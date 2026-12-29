-- ============================================================
-- SOMA 3.1.1, parte 4 · ocorrências e ficha falam da mesma coisa
-- ============================================================
-- Depende da 3.1.0_2 e da 3.1.0_6. Idempotente. Rodar uma delas de novo pede
-- rodar esta também.
--
-- A conversa com a pessoa podia estar em três lugares, e só um contava: a
-- tela pedia "Registrar acordo" mesmo na sinalização do reporte, que só é
-- enviada com a conversa confirmada, e na advertência, que só se registra
-- depois de ouvir a pessoa. Aqui:
--
--   1. `disciplina_conversada` diz, para todos, se a conversa já está
--      registrada. Só a falta à reunião geral nasce sem ela;
--   2. a ocorrência diz a situação da conversa, e a de quem saiu da equipe
--      aparece encerrada, em vez de válida;
--   3. `disciplina_da_pessoa` entrega à ficha as mesmas ocorrências, com os
--      acordos e os processos;
--   4. a Caixa e o aviso ao gestor só pedem a conversa que falta.
--
-- Registrar a conversa não tira a ocorrência da conta dos 60 dias.
-- Como voltar: rodar de novo a 3.1.0_2 e a 3.1.0_6 (e, em seguida, a
-- 3.1.1_3) e apagar `disciplina_da_pessoa` e `disciplina_conversada`.
do $$ begin
  if to_regprocedure('public.disciplina_ponto_acao(jsonb)') is null or to_regprocedure('public.acomp_caixa(integer)') is null then
    raise exception using message = 'Falta aplicar a db/3.1.0_2 e a db/3.1.0_6 antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

create or replace function public.disciplina_conversada(q public.disciplina_pontos)
returns boolean language sql stable security definer set search_path = public as $$
  select q.acordo is not null or q.origem = 'advertencia'
      or q.origem = 'sinalizacao' and not exists (select 1 from reporte_sinalizacoes s where s.id::text = q.origem_id and not s.conversa_confirmada) $$;

-- a que ainda pede a conversa: conta, está fora de processo e a pessoa está na equipe
create or replace function public.disciplina_falta_conversa(q public.disciplina_pontos)
returns boolean language sql stable security definer set search_path = public as $$
  select q.estado = 'valendo' and q.processo_id is null and q.fato_em > now() - interval '60 days' and not public.disciplina_conversada(q)
     and public.membro_na_equipe((select status from membros where registro = q.registro)) $$;

create or replace function public.disciplina_ponto_json(q public.disciplina_pontos)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', q.id, 'pessoa', public.pessoa_json(q.registro), 'origem', q.origem, 'nome', public.disciplina_origem(q.origem), 'fato_em', q.fato_em, 'vale_ate', q.fato_em + interval '60 days', 'relato', q.relato, 'resposta', q.resposta,
    'por', public.membro_nome(q.apontado_por),
    'situacao', case when q.estado = 'anulado' then 'anulado' when not k.equipe then 'encerrado' when q.estado <> 'valendo' then q.estado when q.processo_id is not null then 'no_processo' when q.fato_em <= now() - interval '60 days' then 'venceu' else 'valendo' end,
    'conversa', case when not k.conversada then null when q.acordo is not null then jsonb_build_object('em', q.acordo_em, 'por', public.membro_nome(q.acordo_por)) else jsonb_build_object('em', q.fato_em, 'por', public.membro_nome(q.apontado_por)) end,
    'falta_conversa', public.disciplina_falta_conversa(q),
    'contestar_ate', q.contestar_ate, 'contestacao', q.contestacao, 'contestado_em', q.contestado_em, 'decisao', q.decisao, 'decidido_em', q.decidido_em, 'acordo', q.acordo, 'acordo_em', q.acordo_em, 'acordo_por', public.membro_nome(q.acordo_por), 'processo_id', q.processo_id,
    'pode', jsonb_build_object('contestar', q.registro = k.eu and q.estado = 'valendo' and q.contestacao is null and q.processo_id is null and now() <= q.contestar_ate,
                               'decidir', q.estado = 'contestado' and k.equipe and k.gere and q.registro <> k.eu, 'anular', q.estado <> 'anulado' and k.gere and q.registro <> k.eu,
                               'acordo', q.registro <> k.eu and public.disciplina_falta_conversa(q), 'corrigir', q.registro <> k.eu and q.estado <> 'anulado' and q.acordo_por = k.eu and q.acordo is not null))
    from (select public.portal_registro_atual() eu, public.acomp_gere() gere, public.disciplina_conversada(q) conversada, coalesce(public.membro_na_equipe((select status from membros where registro = q.registro)), false) equipe) k $$;

-- As ocorrências de uma pessoa, para a ficha. A própria pessoa e o Depto. de
-- Pessoal leem todas; o gestor direto, as que valem agora e as que ele mesmo
-- registrou ou conversou; a Coordenação, os processos.
create or replace function public.disciplina_da_pessoa(p_registro integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); v_g boolean; v_c boolean; v_todas boolean; v_gestor boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_g := public.acomp_gere(); v_c := v_eu = any(public.disciplina_coordenacao() || public.disciplina_direcao()); v_todas := v_g or v_eu = p_registro;
  v_gestor := exists (select 1 from membros where registro = p_registro and gestor_registro = v_eu);
  if not (v_todas or v_c or v_gestor) then return jsonb_build_object('status', 'sem_permissao'); end if;
  return jsonb_build_object('status', 'ok',
    'registra', v_g and v_eu <> p_registro and coalesce(public.membro_na_equipe((select status from membros where registro = p_registro)), false),
    'pontos', case when v_todas or v_gestor then coalesce((select jsonb_agg(public.disciplina_ponto_json(q) order by q.fato_em desc) from disciplina_pontos q where q.registro = p_registro
        and (v_todas or q.estado <> 'anulado' and (q.fato_em > now() - interval '60 days' or q.processo_id is not null or v_eu in (q.apontado_por, q.acordo_por)))), '[]'::jsonb) else '[]'::jsonb end,
    'processos', case when v_todas or v_c then coalesce((select jsonb_agg(public.disciplina_resumo(v) order by v.aberto_em desc) from disciplina_processos v where v.registro = p_registro), '[]'::jsonb) else '[]'::jsonb end);
end $$;

-- As trocas pontuais nas funções que continuam valendo. Param se o trecho
-- não estiver lá: a função mudou e este arquivo precisa mudar junto.
do $$
declare x record; d text;
begin
  for x in select * from (values
    -- a conversa que falta se registra uma vez; depois, só quem escreveu corrige
    ('disciplina_ponto_acao(jsonb)', 'if q.registro = v_eu then return jsonb_build_object(''status'', ''sem_permissao''); end if;
    update disciplina_pontos set acordo', 'if q.registro = v_eu then return jsonb_build_object(''status'', ''sem_permissao''); end if;
    if q.estado = ''anulado'' or not public.disciplina_falta_conversa(q) and (q.acordo is null or q.acordo_por is distinct from v_eu) then return jsonb_build_object(''status'', ''encerrado''); end if;
    perform public.registrar_ato(''ocorrencia'', case when q.acordo is null then ''conversou'' else ''corrigiu'' end, format(''Conversa registrada: %s'', public.membro_nome(q.registro)), q.registro, null, null, jsonb_build_object(''ponto_id'', q.id));
    update disciplina_pontos set acordo'),
    ('disciplina_ponto_acao(jsonb)', '''Acordo registrado'', ''Veja o que ficou', '''Conversa registrada'', ''Veja o que ficou'),
    -- o gestor que já conversou não recebe o aviso para conversar
    ('disciplina_pontuar(text,text,integer,timestamptz,text,integer,text)', 'if g is not null and public.membro_na_equipe', 'if g is distinct from p_por and g is not null and public.membro_na_equipe'),
    ('disciplina_pontuar(text,text,integer,timestamptz,text,integer,text)', '''Converse com a pessoa e registre o que vocês combinaram.''', 'case when p_origem = ''falta_reuniao'' then ''Converse com a pessoa e registre a conversa.'' else ''A conversa já está registrada.'' end'),
    ('acomp_caixa(integer)', '''Registre o que vocês combinaram''', '''Registre a conversa'''),
    ('acomp_caixa(integer)', 'where q.acordo is null and q.estado = ''valendo'' and q.fato_em > now() - interval ''60 days''', 'where public.disciplina_falta_conversa(q)'),
    ('acomp_caixa(integer)', 'from disciplina_pontos where estado = ''contestado'' and registro <> p_reg;', 'from disciplina_pontos where estado = ''contestado'' and registro <> p_reg and public.membro_na_equipe((select m.status from membros m where m.registro = disciplina_pontos.registro));')
  ) v(funcao, de, para) loop
    d := replace(pg_get_functiondef(('public.' || x.funcao)::regprocedure), chr(13), '');
    if position(x.para in d) > 0 then continue; end if;
    if position(x.de in d) = 0 then raise exception 'A função % mudou: não achei "%".', x.funcao, x.de; end if;
    execute replace(d, x.de, x.para);
  end loop;
end $$;

do $$ declare n text; begin
  foreach n in array array['disciplina_conversada(public.disciplina_pontos)', 'disciplina_falta_conversa(public.disciplina_pontos)', 'disciplina_ponto_json(public.disciplina_pontos)', 'disciplina_da_pessoa(integer)'] loop execute format('revoke all on function public.%s from public, anon, authenticated', n); end loop;
  grant execute on function public.disciplina_da_pessoa(integer) to authenticated;
end $$;

insert into public.migracoes (id, descricao) values ('3.1.1_4_ocorrencias_e_ficha',
  'SOMA 3.1.1: a conversa registrada na sinalização, na advertência ou na ocorrência vale em todas as telas, e a ficha mostra as ocorrências, os acordos e os processos')
on conflict (id) do nothing;
