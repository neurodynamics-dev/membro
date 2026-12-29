-- ============================================================
-- SOMA 3.2.2: O REGISTRO AUTOMÁTICO DO ASSISTENTE
--
--   . Quem conecta um assistente (conector MCP) responde por ele. O registro em
--     agentes_ia nasce sozinho na primeira chamada depois do login, para uso
--     geral, e cada chamada mantém as permissões e o prazo iguais aos da conexão.
--   . Conectar de novo renova o vencido e refaz o que a pessoa revogou. O que
--     quem cuida cortou, e o suspenso, continuam cortados.
--   . Revogar desconecta: a sessão e a autorização saem junto.
--   . No registro de um conector, a pessoa muda só o nome.
-- Pré-requisito: 3.2.0_5. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.conector_estado()') is null or to_regprocedure('public.agente_salvar(jsonb)') is null then
    raise exception using message = 'Falta aplicar as db/3.0.0_6 e 3.2.0_5 antes desta migração.'; end if;
end $$;

-- 1. o que a conexão de quem chama pode, igual à tela de permissão (oauth/consent) -------
create or replace function public.conector_permissoes()
returns text[] language sql stable security definer set search_path = public as $$
  select case when l.so then array['só leitura'] else '{}'::text[] end
      || array['agenda', 'atividades', 'solicitações', 'treinamentos', 'check-ins', 'reuniões gerais', 'presença no LABBIO', 'avisos e resumo', 'marca']
      || case when public.reporte_sou_lider() then array['reporte semanal'] else '{}'::text[] end
      || case when public.studio_pode_acessar() then array['peças e cronograma'] else '{}'::text[] end
      || case when not l.so and public.feed_pode_propor() then array['textos para o feed'] else '{}'::text[] end
      || case when not l.so and public.email_rascunho_pode() then array['rascunho de e-mail'] else '{}'::text[] end
    from (select coalesce((select so_leitura from conector_preferencias where conta = auth.uid() and conector_id = public.conector_atual()), false) as so) l
$$;

-- 2. o registro -----------------------------------------------------------------------------
create or replace function public.conector_registrar()
returns void language plpgsql security definer set search_path = public as $$
declare v_c text := public.conector_atual(); v_reg integer := public.portal_registro_atual(); v_ate timestamptz; v_esc text[]; a agentes_ia;
begin
  -- 'desativado' sem olhar os agentes: conta bloqueada ou fora da equipe
  if v_c is null or v_reg is null or public.conector_barrado(auth.uid(), null) is not null or public.conta_quiosque() or public.conta_externa() or public.conector_vencido() then return; end if;
  if exists (select 1 from agentes_ia where conector_id = v_c and corte_geral) then return; end if;
  select max(s.criada_em) + public.conector_prazo() into v_ate from public.sessoes_de(auth.uid()) s where s.conector_id = v_c;
  select * into a from agentes_ia where conector_id = v_c and dono = v_reg and situacao <> 'revogado';
  if a.id is null then
    -- revogado: só um login novo refaz, não a sessão que já existia
    if exists (select 1 from agentes_ia where conector_id = v_c and dono = v_reg and mudou_em >= public.conector_desde()) then return; end if;
    insert into agentes_ia (nome, dono, para_que, conector_id, conector, vence_em, criado_por)
    values (public.conector_nome(v_c), v_reg, 'Uso geral', v_c, public.conector_nome(v_c), v_ate, v_reg)
    on conflict (conector_id, dono) where situacao <> 'revogado' and conector_id is not null do nothing returning * into a;
    if a.id is null then return; end if;   -- outra chamada da mesma conexão chegou antes
    perform public.registrar_ato('agente', 'registrou', a.nome || ' foi conectado', v_reg, null, null, jsonb_build_object('agente_id', a.id));
  elsif a.situacao <> 'ativo' then return;
  elsif a.vence_em is distinct from v_ate or a.para_que <> 'Uso geral' then
    update agentes_ia set vence_em = v_ate, para_que = 'Uso geral', mudou_em = now() where id = a.id;
  end if;
  -- só depois do registro valer: com ele vencido, a conta conta como cortada e nada é permitido
  v_esc := public.conector_permissoes();
  update agentes_ia set escopos = v_esc, mudou_em = now() where id = a.id and escopos is distinct from v_esc;
end $$;

-- 3. a chamada que abre cada conversa registra antes de conferir ----------------------------
create or replace function public.conector_estado()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_c text := public.conector_atual(); v_b text; p conector_preferencias; v_d timestamptz;
begin
  if auth.uid() is null then return jsonb_build_object('status', 'sem_sessao'); end if;
  if v_c is null then return jsonb_build_object('status', case when public.conta_ativa() then 'ok' else 'desativado' end, 'so_leitura', false); end if;
  -- o registro não pode derrubar a conexão: se falhar, fica no log e a conferência abaixo decide
  begin perform public.conector_registrar(); exception when others then raise warning 'conector_registrar: %', sqlerrm; end;
  v_b := public.conector_barrado(auth.uid(), v_c);
  if v_b is null and (public.conta_quiosque() or public.conta_externa()) then v_b := 'desativado'; end if;
  if v_b is not null then
    if v_b = 'desativado' then perform public.conector_encerrar(auth.uid(), v_c); end if;
    return jsonb_build_object('status', v_b); end if;
  if public.conector_vencido() then
    perform public.conector_encerrar(auth.uid(), v_c, now() - public.conector_prazo());
    return jsonb_build_object('status', 'reconectar'); end if;
  v_d := public.conector_desde();
  select * into p from conector_preferencias where conta = auth.uid() and conector_id = v_c;
  return jsonb_build_object('status', 'ok', 'so_leitura', coalesce(p.so_leitura, false), 'avisos', coalesce(p.avisos, true), 'resumo', coalesce(p.resumo, 'nao'), 'vale_ate', v_d + public.conector_prazo());
end $$;

-- 4. a tela -----------------------------------------------------------------------------------
-- no conector, só o nome muda; o resto vem da conexão. O agente sem conector segue como antes
create or replace function public.agente_salvar(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); v_eu integer := public.portal_registro_atual(); v_cuida boolean; a agentes_ia; v_dono integer; v_vence timestamptz; v_esc text[]; v_novo boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  v_novo := nullif(p ->> 'id', '') is null;
  if not v_novo then
    select * into a from agentes_ia where id::text = p ->> 'id' for update;
    if not found or not public.agente_vejo(a) then return jsonb_build_object('status', 'nao_encontrado'); end if;
    if a.situacao = 'revogado' then return jsonb_build_object('status', 'encerrado'); end if;
  end if;
  if nullif(btrim(p ->> 'conector_id'), '') is distinct from a.conector_id and nullif(btrim(p ->> 'conector_id'), '') is not null then
    return jsonb_build_object('status', 'invalido', 'campo', 'conector_id', 'motivo', 'O registro de um conector é automático, no nome de quem conectou.'); end if;
  if length(btrim(coalesce(p ->> 'nome', a.nome, ''))) not between 2 and 80 then return jsonb_build_object('status', 'invalido', 'campo', 'nome'); end if;
  if a.conector_id is not null then
    update agentes_ia set nome = btrim(coalesce(p ->> 'nome', nome)), mudou_em = now() where id = a.id returning * into a;
    perform public.registrar_ato('agente', 'mudou', a.nome || ' mudou', a.dono, null, null, jsonb_build_object('agente_id', a.id, 'depois', jsonb_build_object('nome', a.nome)));
    return jsonb_build_object('status', 'ok', 'id', a.id);
  end if;
  v_dono := coalesce(nullif(p ->> 'dono', '')::integer, a.dono, v_eu);
  if v_dono is distinct from v_eu and not v_cuida then return jsonb_build_object('status', 'sem_permissao'); end if;
  if not exists (select 1 from membros where registro = v_dono and public.membro_na_equipe(status)) then return jsonb_build_object('status', 'invalido', 'campo', 'dono'); end if;
  if length(btrim(coalesce(p ->> 'para_que', a.para_que, ''))) not between 3 and 500 then return jsonb_build_object('status', 'invalido', 'campo', 'para_que'); end if;
  if p ? 'escopos' and jsonb_typeof(p -> 'escopos') <> 'array' then return jsonb_build_object('status', 'invalido', 'campo', 'escopos'); end if;
  v_esc := case when p ? 'escopos' then array(select btrim(x) from jsonb_array_elements_text(p -> 'escopos') x where btrim(x) <> '' limit 20) else coalesce(a.escopos, '{}') end;
  v_vence := coalesce(nullif(p ->> 'vence_em', '')::timestamptz, a.vence_em, public.vence_no_dia(90));
  if v_vence > now() + interval '366 days' or (v_vence < now() and v_vence is distinct from a.vence_em) then return jsonb_build_object('status', 'invalido', 'campo', 'vence_em', 'motivo', 'Um agente vale até um ano; depois, alguém confirma que ainda precisa dele.'); end if;
  if v_novo then
    insert into agentes_ia (nome, dono, para_que, escopos, vence_em, criado_por) values (btrim(p ->> 'nome'), v_dono, btrim(p ->> 'para_que'), v_esc, v_vence, v_eu) returning * into a;
  else
    update agentes_ia set nome = btrim(coalesce(p ->> 'nome', nome)), dono = v_dono, para_que = btrim(coalesce(p ->> 'para_que', para_que)), escopos = v_esc, vence_em = v_vence, mudou_em = now() where id = a.id returning * into a;
  end if;
  perform public.registrar_ato('agente', case when v_novo then 'registrou' else 'mudou' end, a.nome || case when v_novo then ' foi registrado' else ' mudou' end, a.dono, null, null, jsonb_build_object('agente_id', a.id, 'depois', p - 'id'));
  return jsonb_build_object('status', 'ok', 'id', a.id);
end $$;

create or replace function public.agente_situacao(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); a agentes_ia; v_s text := p ->> 'situacao'; v_cuida boolean; v_meu boolean; v_motivo text := nullif(btrim(left(p ->> 'motivo', 500)), '');
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  select * into a from agentes_ia where id::text = p ->> 'id' for update;
  if not found or not public.agente_vejo(a) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if coalesce(v_s, '') not in ('ativo', 'suspenso', 'revogado') then return jsonb_build_object('status', 'invalido', 'campo', 'situacao'); end if;
  if a.situacao = 'revogado' then return jsonb_build_object('status', 'encerrado'); end if;
  v_meu := coalesce(a.dono = public.portal_registro_atual(), false);
  -- quem cuida cortou: o dono não religa
  if a.corte_geral and not v_cuida then return jsonb_build_object('status', 'sem_permissao'); end if;
  if v_s = 'ativo' and (a.dono is null or not exists (select 1 from membros where registro = a.dono and public.membro_na_equipe(status))) then
    return jsonb_build_object('status', 'invalido', 'campo', 'dono', 'motivo', 'Escolha antes quem responde por este agente.'); end if;
  update agentes_ia set situacao = v_s, motivo = v_motivo, corte_geral = v_s <> 'ativo' and v_cuida and not v_meu, mudou_em = now(),
         vence_em = case when v_s = 'ativo' and vence_em < now() then public.vence_no_dia(90) else vence_em end where id = a.id returning * into a;
  -- revogar desconecta: para voltar, só com outro login
  if v_s = 'revogado' and a.conector_id is not null then perform public.conector_encerrar(c.id, a.conector_id) from perfis c where c.registro = a.dono; end if;
  perform public.registrar_ato('agente', case v_s when 'ativo' then 'reativou' when 'suspenso' then 'suspendeu' else 'revogou' end, a.nome || coalesce(': ' || v_motivo, ''), a.dono, null, null, jsonb_build_object('agente_id', a.id, 'corte_geral', a.corte_geral));
  if not v_meu then perform public.notificar(array[a.dono], 'pessoal_acesso', a.nome || case v_s when 'ativo' then ' voltou' when 'suspenso' then ' foi suspenso' else ' foi encerrado' end, v_motivo, '#/acessos/agentes'); end if;
  return jsonb_build_object('status', 'ok', 'situacao', a.situacao);
end $$;

-- sem cadastro fica só quem não pode ter: a conta sem ficha na equipe
create or replace function public.agentes_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_cuida boolean; v_hum boolean := public.ato_humano();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  return jsonb_build_object('status', 'ok',
    'agentes', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'dono', public.pessoa_json(a.dono), 'para_que', a.para_que, 'escopos', to_jsonb(a.escopos), 'conector', a.conector, 'conector_id', a.conector_id, 'situacao', s.s, 'motivo', a.motivo,
        'ultimo_uso', public.agente_uso(a), 'vence_em', a.vence_em, 'posso', jsonb_build_object('editar', v_hum and s.s <> 'revogado', 'suspender', v_hum and s.s = 'ativo', 'reativar', v_hum and s.s = 'suspenso' and (v_cuida or not a.corte_geral), 'revogar', v_hum and s.s <> 'revogado'))
        order by array_position(array['ativo', 'suspenso', 'vencido', 'revogado'], s.s), a.nome) from agentes_ia a, lateral (select public.agente_situacao_hoje(a) as s) s where public.agente_vejo(a)), '[]'::jsonb),
    'sem_cadastro', case when v_cuida then coalesce((select jsonb_agg(jsonb_build_object('conector_id', x.conector_id, 'conector', public.conector_nome(x.conector_id), 'pessoas', x.n) order by x.n desc)
        from (select s.conector_id, count(distinct s.conta) as n from public.sessoes_de() s left join perfis p on p.id = s.conta where s.conector_id is not null and p.registro is null group by 1) x), '[]'::jsonb) else '[]'::jsonb end);
end $$;

-- 5. quem chama o quê ---------------------------------------------------------------------------
revoke execute on function public.conector_permissoes(), public.conector_registrar() from public, anon, authenticated;

-- 6. quem já está conectado: o mesmo registro, uma vez, em nome de cada pessoa --------------------
do $$ declare s record; begin
  for s in select distinct on (x.conta, x.conector_id) x.id, x.conta, x.conector_id from public.sessoes_de() x where x.conector_id is not null order by x.conta, x.conector_id, x.criada_em desc loop
    perform set_config('request.jwt.claims', jsonb_build_object('sub', s.conta, 'role', 'authenticated', 'client_id', s.conector_id, 'session_id', s.id)::text, true);
    perform public.conector_registrar();
  end loop;
  perform set_config('request.jwt.claims', '', true);
end $$;

insert into public.migracoes (id, descricao) values ('3.2.2_registro_automatico_do_conector',
  'SOMA 3.2.2: o assistente é registrado sozinho no nome de quem conectou, para uso geral, com as permissões e o prazo da conexão')
on conflict (id) do nothing;
