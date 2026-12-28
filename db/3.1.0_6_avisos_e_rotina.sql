-- ============================================================
-- SOMA 3.1.0 (6 de 6): AVISOS, CAIXA DE ENTRADA E ROTINA
--
--   . Aviso com prazo de reunião geral e de processo (acomp_*) sai na hora,
--     no e-mail e no aparelho, seja qual for a preferência: perder o prazo
--     vira ocorrência. O das ferramentas (ferramenta_*) sai no portal e no
--     aparelho; o e-mail delas depende da chave de cada uma, desligada até
--     o Depto. de Pessoal ligar.
--   . A caixa de entrada ganha a fonte "acompanhamento".
--   . A rotina que já roda a cada 15 minutos chama as partes novas. DAQUI EM
--     DIANTE os avisos saem sozinhos: é a última a aplicar.
-- Pré-requisito: 3.1.0_5. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.progresso_ver(integer,text)') is null then raise exception using message = 'Falta aplicar a db/3.1.0_5_progresso.sql antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

create or replace function public.notificacao_categoria(p_tipo text)
returns text language sql immutable as $$
  select case
    when p_tipo in ('teste_email','teste_push') or p_tipo like 'acomp\_%' or p_tipo like 'ferramenta\_%' then null   -- sem categoria: sai sempre, na hora
    when p_tipo like 'atividade\_%' or p_tipo in ('quadro_liberado','projeto_equipe') then 'atividades'
    when p_tipo like 'feedback\_%' then 'bugs_melhorias'
    when p_tipo like 'doc\_%' then 'documentos'
    when p_tipo like 'studio\_%' then 'studio'
    when p_tipo like 'reporte\_%' or p_tipo like 'newsletter%' then 'reporte'
    when p_tipo like 'agenda\_%' or p_tipo like 'evento\_%' then 'agenda'
    when p_tipo like 'pessoal\_%' or p_tipo = 'solicitacao_respondida' then 'pessoal'
    when p_tipo like 'treinamento%' then 'treinamentos'
    else 'sistema' end;
$$;

-- o que espera pela pessoa nas ferramentas, nas reuniões e nos processos
create or replace function public.acomp_caixa(p_reg integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb := '[]'::jsonb; v_p boolean := public.acomp_gere(); v_c boolean := p_reg = any(public.disciplina_coordenacao() || public.disciplina_direcao()); n integer;
begin
  r := r || coalesce((select jsonb_agg(public.caixa_item('ac-' || x.rodada_id, x.ferramenta, 'Responder', 74, public.acomp_nome(x.ferramenta) || ', ' || x.titulo, null, '#/acompanhamento/' || x.ferramenta, null, x.desde, x.prazo)) from public.acomp_pendencias(p_reg) x), '[]'::jsonb);
  r := r || coalesce((select jsonb_agg(public.caixa_item('falta-' || f.id, 'reuniao', 'Justificar', 85, 'Falta à ' || lower(left(g.titulo, 1)) || substr(g.titulo, 2) || ' de ' || public.data_por_extenso(g.data), 'Sem justificativa, vira ocorrência', '#/acompanhamento/reunioes/' || g.id, null, g.pedidos_em, f.prazo)) from reuniao_faltas f join reunioes_gerais g on g.id = f.reuniao_id where f.registro = p_reg and f.estado = 'pedida'), '[]'::jsonb);
  r := r || coalesce((select jsonb_agg(public.caixa_item('proc-' || v.id, 'ocorrencia', case v.estado when 'defesa' then 'Responder' else 'Ver' end, 95, case v.estado when 'defesa' then 'Enviar a sua defesa' else 'Decisão com prazo de recurso' end, 'Processo disciplinar', '#/acompanhamento/processo/' || v.id, null, v.aberto_em, case v.estado when 'defesa' then v.defesa_ate else v.recurso_ate end))
     from disciplina_processos v where v.registro = p_reg and (v.estado = 'defesa' and v.defesa is null or v.estado = 'recurso' and v.recurso is null)), '[]'::jsonb);
  r := r || coalesce((select jsonb_agg(public.caixa_item('acordo-' || q.id, 'ocorrencia', 'Conversar', 58, 'Ocorrência de ' || public.membro_nome(q.registro), 'Registre o que vocês combinaram', '#/acompanhamento/ocorrencias', q.registro, q.criado_em)) from disciplina_pontos q join membros m on m.registro = q.registro and m.gestor_registro = p_reg and public.membro_na_equipe(m.status)
     where q.acordo is null and q.estado = 'valendo' and q.fato_em > now() - interval '60 days'), '[]'::jsonb);
  if v_p then
    select count(*) into n from reuniao_faltas where estado = 'enviada' and registro <> p_reg;
    if n > 0 then r := r || public.caixa_item('justificativas', 'reuniao', 'Decidir', 78, case when n = 1 then 'Uma justificativa de falta' else n || ' justificativas de falta' end, 'Sem resposta em cinco dias úteis, valem', '#/acompanhamento/reunioes', null, null, (select min(decidir_ate) from reuniao_faltas where estado = 'enviada' and registro <> p_reg)); end if;
    select count(*) into n from disciplina_pontos where estado = 'contestado' and registro <> p_reg;
    if n > 0 then r := r || public.caixa_item('contestacoes', 'ocorrencia', 'Decidir', 78, case when n = 1 then 'Uma ocorrência contestada' else n || ' ocorrências contestadas' end, null, '#/acompanhamento/ocorrencias'); end if;
    r := r || coalesce((select jsonb_agg(public.caixa_item('saida-' || v.id, 'ocorrencia', 'Abrir', 82, 'Abrir a saída de ' || public.membro_nome(v.registro), 'Desligamento confirmado', '#/acompanhamento/processo/' || v.id, v.registro)) from disciplina_processos v where v.estado = 'desligamento' and v.registro <> p_reg), '[]'::jsonb);
    r := r || coalesce((select jsonb_agg(public.caixa_item('conversa-' || v.id, 'ocorrencia', 'Marcar', 82, 'Conversa solicitada por ' || public.membro_nome(v.registro), 'Processo disciplinar', '#/acompanhamento/processo/' || v.id, v.registro, v.defesa_em, v.defesa_ate)) from disciplina_processos v where v.estado = 'defesa' and v.conversa_pedida and v.conversa is null and v.registro <> p_reg), '[]'::jsonb);
  end if;
  if v_c then
    r := r || coalesce((select jsonb_agg(public.caixa_item('proc-' || v.id, 'ocorrencia', 'Decidir', 88, 'Processo disciplinar de ' || public.membro_nome(v.registro), case when v.estado = 'recurso' then 'Recurso para julgar' end, '#/acompanhamento/processo/' || v.id, v.registro, v.aberto_em, case when v.estado = 'decisao' then v.decidir_ate end)) from disciplina_processos v
       where v.registro <> p_reg and (v.estado = 'decisao' and p_reg = any(public.disciplina_decisores(v)) or v.estado = 'recurso' and v.recurso is not null and p_reg = any(public.disciplina_julgadores(v)))), '[]'::jsonb);
    r := r || coalesce((select jsonb_agg(public.caixa_item('reuniao-' || g.id, 'reuniao', 'Confirmar', 66, 'Confirmar a reunião geral de ' || public.data_por_extenso(g.data), 'Depois do prazo, a falta não conta', '#/acompanhamento/reunioes/' || g.id, null, null, public.acomp_ts(g.data - 14, '23:59'))) from reunioes_gerais g where g.estado = 'prevista' and g.data - public.acomp_hoje() between 14 and 21), '[]'::jsonb);
  end if;
  return r;
exception when others then
  raise warning 'caixa: o acompanhamento falhou: %', sqlerrm;
  return '[]'::jsonb;
end $$;
revoke all on function public.acomp_caixa(integer) from public, anon, authenticated;

create or replace function public.caixa_minha()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); r jsonb := '[]'::jsonb; f text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_reg is not null then
    r := public.caixa_acessos(v_reg, public.papel_atual());
    foreach f in array array['tarefa', 'revisao_arquivo', 'evento', 'aacc', 'cofre', 'treinamento', 'patrimonio', 'reporte', 'recadastro'] loop r := r || public.caixa_fonte(f, v_reg); end loop;
    r := r || public.acomp_caixa(v_reg);
  end if;
  return jsonb_build_object('status', 'ok', 'itens', coalesce((select jsonb_agg(x order by (x ->> 'atrasado')::boolean desc, (x ->> 'peso')::integer desc, (x ->> 'vence_em')::timestamptz nulls last, (x ->> 'desde')::timestamptz nulls last, x ->> 'id') from jsonb_array_elements(r) x), '[]'::jsonb));
end $$;

create or replace function public.rotina_acessos()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r jsonb := '{"status":"ok"}'::jsonb; f text; j jsonb;
begin
  if not pg_try_advisory_xact_lock(hashtext('rotina_acessos')) then return jsonb_build_object('status', 'ocupada'); end if;
  -- uma parte que falhe não leva as outras. As regras dos grupos vêm antes das reuniões: quem entra já recebe o convite
  foreach f in array array['jornadas_rotina', 'acessos_vencer', 'pedidos_escalar', 'grupo_regra_aplicar', 'reunioes_rotina', 'pcm_agendar', 'acomp_rodadas_rotina', 'reporte_rotina', 'recadastro_rotina', 'inventario_rotina', 'disciplina_rotina', 'progresso_rotina'] loop
    begin execute format('select to_jsonb(public.%I())', f) into j;
    exception when others then j := jsonb_build_object('status', 'erro', 'erro', sqlerrm); raise warning 'rotina_acessos: % falhou: %', f, sqlerrm; end;
    r := r || jsonb_build_object(f, j);
  end loop;
  return r;
end $$;
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values ('3.1.0_6_avisos_e_rotina',
  'SOMA 3.1.0: aviso com prazo sai na hora, caixa de entrada com o acompanhamento e a rotina de 15 minutos com as partes novas')
on conflict (id) do nothing;
