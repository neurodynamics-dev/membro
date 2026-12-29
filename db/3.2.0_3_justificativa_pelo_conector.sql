-- ============================================================
-- SOMA 3.2.0, PARTE 3: A JUSTIFICATIVA DE FALTA PELO CONECTOR
--
-- Tudo de acompanhamento é ato humano (acomp_barrado). Aqui abrem-se ao
-- assistente de IA só dois atos, e só sobre a própria pessoa:
--   . reunioes_minhas: as reuniões gerais dos últimos 120 dias e as próximas, com a
--     presença, a falta e a justificativa de quem pergunta. De mais ninguém.
--   . reuniao_justificar: a mesma da 3.1.0_3, com uma linha trocada: a barreira
--     passa a ser acesso_barrado(), que aceita o conector.
-- Marcar presença, ler a justificativa dos outros e decidir seguem só no portal.
-- Pré-requisitos: 2.43.0 e 3.1.0_3. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.reuniao_justificar(jsonb)') is null or to_regprocedure('public.conector_marcar()') is null then
    raise exception using message = 'Falta aplicar a db/3.1.0_3 e a db/2.43.0 antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

alter table public.reuniao_faltas add column if not exists via_conector text, add column if not exists via_conector_em timestamptz;
drop trigger if exists conector_marcar on public.reuniao_faltas;
create trigger conector_marcar before insert or update on public.reuniao_faltas for each row execute function public.conector_marcar();

create or replace function public.reuniao_justificar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_eu integer := public.portal_registro_atual(); r reunioes_gerais; f reuniao_faltas; v_t text := nullif(btrim(p ->> 'texto'), ''); v_antes boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_eu is null then return jsonb_build_object('status', 'sem_ficha'); end if;
  select * into r from reunioes_gerais where id::text = p ->> 'id' and estado in ('confirmada', 'realizada');
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if v_t is null or length(v_t) < 10 then return jsonb_build_object('status', 'invalido', 'campo', 'texto', 'motivo', 'Escreva pelo menos 10 caracteres.'); end if;
  select * into f from reuniao_faltas where reuniao_id = r.id and registro = v_eu for update;
  v_antes := now() < public.reuniao_inicio(r);
  if f.id is null and not v_antes then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if f.id is null then
    if not r.conta_falta then return jsonb_build_object('status', 'dispensado'); end if;
    insert into reuniao_faltas (reuniao_id, registro, antecipada) values (r.id, v_eu, true) returning * into f; end if;
  if f.estado not in ('aguarda', 'pedida') and not (f.estado = 'enviada' and v_antes) then return jsonb_build_object('status', case when f.estado = 'enviada' then 'ja_enviado' else 'encerrado' end); end if;
  if f.estado = 'pedida' and now() > f.prazo then return jsonb_build_object('status', 'encerrado'); end if;
  update reuniao_faltas set estado = 'enviada', texto = left(v_t, 4000), enviada_em = now(), antecipada = v_antes, decidir_ate = public.horas_uteis(greatest(now(), public.reuniao_inicio(r)), 120) where id = f.id;
  if v_antes then update evento_participantes set resposta = 'nao', respondido_em = now() where evento_id = r.evento_id and registro = v_eu and coalesce(resposta, '') <> 'nao'; end if;
  perform public.notificar(array(select x from unnest(public.acomp_pessoal()) x where x <> v_eu), 'pessoal_acompanhamento', 'Justificativa para decidir: ' || public.membro_nome(v_eu), r.titulo || ' de ' || public.data_por_extenso(r.data) || '.', '#/acompanhamento/reunioes/' || r.id);
  return jsonb_build_object('status', 'ok');
end $$;

-- pode_justificar repete as condições de reuniao_justificar
create or replace function public.reunioes_minhas()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_eu integer := public.portal_registro_atual();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_eu is null then return jsonb_build_object('status', 'sem_ficha'); end if;
  return jsonb_build_object('status', 'ok', 'reunioes', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'titulo', r.titulo, 'data', r.data, 'hora_inicio', to_char(r.hora_inicio, 'HH24:MI'), 'hora_fim', to_char(r.hora_fim, 'HH24:MI'), 'local', coalesce(r.local, case when r.no_labbio then 'LABBIO' end),
      'estado', r.estado, 'conta_falta', r.conta_falta, 'evento_id', r.evento_id,
      'resposta', (select x.resposta from evento_participantes x where x.evento_id = r.evento_id and x.registro = v_eu),
      'presente', exists (select 1 from reuniao_presencas x where x.reuniao_id = r.id and x.registro = v_eu),
      'falta', case when f.id is not null then jsonb_build_object('estado', f.estado, 'prazo', f.prazo, 'texto', f.texto, 'enviada_em', f.enviada_em, 'motivo', f.motivo, 'antecipada', f.antecipada) end,
      'pode_justificar', r.estado in ('confirmada', 'realizada') and case
        when f.id is null then now() < public.reuniao_inicio(r) and r.conta_falta
        when f.estado = 'pedida' then now() <= f.prazo
        when f.estado = 'enviada' then now() < public.reuniao_inicio(r)
        else f.estado = 'aguarda' end) order by r.data desc)
    from reunioes_gerais r left join reuniao_faltas f on f.reuniao_id = r.id and f.registro = v_eu
   where r.estado <> 'cancelada' and r.data >= (now() at time zone 'America/Sao_Paulo')::date - 120), '[]'::jsonb));
end $$;

revoke execute on function public.reuniao_justificar(jsonb), public.reunioes_minhas() from public, anon;
grant execute on function public.reuniao_justificar(jsonb), public.reunioes_minhas() to authenticated;

insert into public.migracoes (id, descricao) values ('3.2.0_3_justificativa_pelo_conector',
  'SOMA 3.2.0: pelo assistente, cada um vê as próprias reuniões gerais e envia a própria justificativa de falta')
on conflict (id) do nothing;
