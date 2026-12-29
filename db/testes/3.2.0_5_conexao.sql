\set ON_ERROR_STOP on
-- Teste da 3.2.0, parte 5: prazo, corte, só leitura, avisos e entregas. Rode com db/testes/3.2.0_rodar.sh, depois das outras partes.
create or replace function pelo(p_reg integer, p_conta uuid, p_sessao uuid, p_conector text default '11111111-1111-1111-1111-111111111111') returns void language plpgsql as $$
begin
  perform eu(p_reg, 'leitura', p_conector); perform set_config('teste.uid', coalesce(p_conta::text, ''), false);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb || jsonb_strip_nulls(jsonb_build_object('session_id', p_sessao)))::text, false);
end $$;
-- em que modo a transação fica depois da porta da API
create or replace function porta(p_path text) returns text language plpgsql as $$
begin perform set_config('request.path', p_path, true); perform api_pre_request(); return current_setting('transaction_read_only'); exception when insufficient_privilege then return 'recusa'; end $$;

select min(registro) as a, max(registro) as b from membros where status = 'Ativo' \gset
insert into perfis (id, papel, registro) values ('aaaaaaaa-0000-0000-0000-000000000001', 'leitura', :a), ('aaaaaaaa-0000-0000-0000-000000000002', 'leitura', :b) on conflict (id) do update set registro = excluded.registro, papel = excluded.papel;
select set_config('t.a', :'a', false), set_config('t.b', :'b', false) \g /dev/null

do $$
declare a integer := current_setting('t.a')::integer; b integer := current_setting('t.b')::integer; ca constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001'; cb constant uuid := 'aaaaaaaa-0000-0000-0000-000000000002';
  M constant text := '11111111-1111-1111-1111-111111111111'; s uuid; s2 uuid; r jsonb; q jsonb; v text; URLX constant text := 'https://receptor.exemplo/1'; SEG constant text := 'whsec_' || encode(repeat('k', 32)::bytea, 'base64'); n integer; e1 text;
begin
  delete from notificacoes; delete from auth.sessions;
  raise notice 'O prazo de 60 dias';
  insert into auth.sessions (user_id, oauth_client_id, created_at) values (ca, M::uuid, now() - interval '59 days') returning id into s;
  insert into auth.sessions (user_id) values (ca);   -- a sessão do portal
  insert into auth.oauth_consents (user_id, client_id, granted_at) values (ca, M::uuid, now() - interval '59 days');
  perform pelo(a, ca, s);
  r := conector_estado();
  perform ok(r ->> 'status' = 'ok' and conta_ativa() and (r ->> 'vale_ate')::timestamptz between now() + interval '23 hours' and now() + interval '25 hours', 'com 59 dias, vale, e diz até quando');
  perform eu(null); perform set_config('teste.uid', '', false);
  r := conector_rotina();
  perform ok((r ->> 'avisadas')::int = 1 and (select count(*) from notificacoes where registro = a and tipo = 'sistema_conector') = 1 and (conector_rotina() ->> 'avisadas')::int = 0, 'e a pessoa é avisada antes, uma vez');
  update auth.sessions set created_at = now() - interval '61 days' where id = s; update auth.oauth_consents set granted_at = now() - interval '61 days';
  perform pelo(a, ca, s);
  perform ok(not conta_ativa() and porta('/atividades') = 'recusa', 'com 61, o banco recusa tudo');
  perform ok(conector_estado() ->> 'status' = 'reconectar', 'o conector é mandado reconectar');
  perform ok(not exists (select 1 from auth.sessions where id = s) and (select revoked_at is not null from auth.oauth_consents) and (select count(*) from auth.sessions where user_id = ca) = 1, 'a sessão e a autorização saem, e a do portal fica');
  perform ok(not conta_ativa(), 'token que sobrou, de sessão apagada, também não vale');
  insert into auth.sessions (user_id, oauth_client_id, created_at) values (ca, M::uuid, now() - interval '61 days');
  perform eu(null); perform ok((conector_rotina() ->> 'vencidas')::int = 1, 'e a rotina apaga a vencida que ninguém usou');
  insert into auth.sessions (user_id, oauth_client_id) values (ca, M::uuid) returning id into s;
  update auth.oauth_consents set granted_at = now(), revoked_at = null;
  perform pelo(a, ca, s); perform ok(conector_estado() ->> 'status' = 'ok' and conta_ativa(), 'conectou de novo: vale');
  perform eu(a); perform ok(porta('/atividades') = 'off' and conta_ativa(), 'no portal, nada muda');

  raise notice 'Só leitura';
  perform pelo(a, ca, s); perform ok(conector_preferencias_salvar(jsonb_build_object('conector_id', M, 'so_leitura', false)) ->> 'status' = 'so_no_portal', 'o assistente não mexe no modo');
  perform conector_avisos_salvar('{"so_leitura":true}'); perform ok(not conector_so_leitura(), 'nem de lado');
  perform eu(a); perform ok(conector_preferencias_salvar(jsonb_build_object('conector_id', M, 'so_leitura', true)) ->> 'so_leitura' = 'true', 'a pessoa liga no portal');
  perform ok(conector_preferencias_minhas() -> 'conectores' -> 0 ->> 'so_leitura' = 'true', 'e vê ligado');
  perform pelo(a, ca, s); perform ok((conector_estado() ->> 'so_leitura')::boolean and not conector_grava_arquivo(), 'o conector sabe, e o Storage não grava');

  raise notice 'Os avisos numa resposta';
  delete from notificacoes; perform eu(null);
  perform notificar(array[a], 'atividade_atribuida', 'ORT-1 é sua', 'Prazo sexta', '#/atividades/card/ORT-1');
  perform notificar(array[a], 'atividade_moveu', 'ORT-2 andou', '', '#/x');
  perform notificar(array[a], 'acomp_ocorrencia', 'Ocorrência: falta', 'Detalhe reservado', '#/acompanhamento');
  perform notificar(array[b], 'atividade_atribuida', 'De outra pessoa', '', '#/x');
  perform pelo(a, ca, s); r := conector_avisos_colher();
  perform ok((r ->> 'total')::int = 2 and r::text like '%ORT-1%' and r::text not like '%ORT-2%' and r::text not like '%outra pessoa%', 'vêm os importantes, só os da pessoa');
  perform ok(r::text not like '%reservado%' and r::text not like '%falta%' and r::text like '%Novidade no acompanhamento%', 'o acompanhamento não sai do SOMA');
  perform ok(not r ? 'resumo' and (conector_avisos_colher() ->> 'total')::int = 0, 'cada um vem uma vez, e o resumo está desligado');
  perform ok(conector_avisos_salvar('{"avisos":false,"resumo":"diario"}') ->> 'resumo' = 'diario', 'desliga os avisos e liga o resumo');
  perform eu(null); perform notificar(array[a], 'atividade_mencao', 'Menção', '', '#/x'); perform pelo(a, ca, s);
  perform ok((conector_avisos_colher() ->> 'total')::int = 0, 'desligado, não vem');
  perform ok(conector_resumo_na_hora('nao', null) = false and conector_resumo_na_hora('diario', current_date + 1) = false, 'o resumo só na vez dele');
  r := conector_avisos_resumo(1) -> 'resumo'; perform ok(r ? 'eventos' and r ? 'atividades' and (r ->> 'avisos_nao_lidos')::int = 4, 'o resumo, quando a pessoa pede');

  raise notice 'Assinar';
  q := jsonb_build_object('evento', 'aviso.novo', 'argumentos', '{"assuntos":["atividades"]}'::jsonb, 'url', URLX, 'segredo', SEG);
  perform ok(conector_avisos_assinar(q || '{"url":"http://x"}') ->> 'campo' = 'url' and conector_avisos_assinar(q || '{"segredo":"x"}') ->> 'campo' = 'segredo' and conector_avisos_assinar(q || '{"argumentos":{"assuntos":["x"]}}') ->> 'campo' = 'assuntos', 'sem https, sem segredo ou assunto que não existe: não');
  perform ok(conector_avisos_assinar(q) ->> 'status' = 'verificar' and not exists (select 1 from conector_assinaturas), 'endereço não verificado: nada guardado');
  r := conector_avisos_assinar(q || '{"verificada":true}'); e1 := r ->> 'id';
  perform ok(r ->> 'status' = 'ok' and (r ->> 'vale_ate')::timestamptz <= now() + interval '7 days' and (conector_estado() ->> 'avisos')::boolean, 'verificado: assina por uma semana e liga os avisos');
  perform ok(conector_avisos_assinar(q) ->> 'id' = e1 and (select count(*) from conector_assinaturas) = 1, 'renovar não duplica nem verifica de novo');
  perform conector_avisos_assinar(q || jsonb_build_object('segredo', 'whsec_' || encode(repeat('z', 32)::bytea, 'base64')));
  perform ok((select segredo_antigo = SEG and segredo_antigo_ate > now() from conector_assinaturas), 'segredo novo: o antigo ainda assina por dez minutos');

  raise notice 'Entregar';
  perform eu(null); perform set_config('teste.uid', '', false);
  perform ok(conector_entregas_lote() = '[]'::jsonb, 'o que é de antes da assinatura não vai');
  perform notificar(array[a], 'atividade_atribuida', 'ORT-9 é sua', '', '#/x'); perform notificar(array[a], 'agenda_convite', 'Convite', '', '#/x');
  r := conector_entregas_lote();
  perform ok(jsonb_array_length(r) = 1 and r -> 0 -> 'dados' ->> 'titulo' = 'ORT-9 é sua' and r -> 0 ->> 'segredo_antigo' = SEG, 'vai só o assunto assinado');
  perform ok(conector_entregas_lote() = '[]'::jsonb, 'e não de novo enquanto espera');
  perform conector_entregas_baixa(jsonb_build_object('falhas', jsonb_build_array(jsonb_build_object('id', r -> 0 ->> 'id', 'erro', '500'))));
  update conector_entregas set proxima_em = now() - interval '1 second';
  perform ok(conector_entregas_lote() -> 0 ->> 'id' = r -> 0 ->> 'id', 'falhou: volta com o mesmo id');
  perform conector_entregas_baixa(jsonb_build_object('ok', jsonb_build_array(r -> 0 ->> 'id'))); update conector_entregas set proxima_em = now() - interval '1 second';
  perform ok(conector_entregas_lote() = '[]'::jsonb, 'entregue: acabou');
  perform pelo(a, ca, s); perform ok((conector_avisos_colher() ->> 'total')::int = 0, 'quem recebe por webhook não ouve de novo na resposta');
  perform pelo(b, cb, s); perform conector_avisos_cancelar(q); perform ok((select count(*) from conector_assinaturas) = 1, 'outra pessoa não cancela');
  perform pelo(a, ca, s); perform conector_avisos_cancelar(q); perform ok((select count(*) from conector_assinaturas) = 0, 'a pessoa cancela');

  raise notice 'O corte';
  perform conector_avisos_assinar(q || '{"verificada":true}');
  update membros set status = 'Desligado' where registro = a;
  perform ok(not conta_ativa() and conector_avisos_colher() ->> 'status' is not null, 'fora da equipe, o conector para na mesma hora');
  r := conector_estado();
  perform ok(r ->> 'status' = 'desativado' and not exists (select 1 from auth.sessions where oauth_client_id is not null) and (select revoked_at is not null from auth.oauth_consents) and not exists (select 1 from conector_assinaturas), 'sessão, autorização e avisos saem');
  update membros set status = 'Ativo' where registro = a;
  insert into auth.sessions (user_id, oauth_client_id) values (cb, M::uuid) returning id into s2;
  update membros set status = 'Egresso' where registro = b; perform eu(null);
  perform ok((conector_rotina() ->> 'cortadas')::int = 1, 'e a rotina corta o que alguém deixou aberto');
  update membros set status = 'Ativo' where registro = b;
  insert into auth.sessions (user_id, oauth_client_id) values (cb, M::uuid) returning id into s2; perform sessoes_apagar(cb);
  perform ok(not exists (select 1 from auth.sessions where user_id = cb), 'bloquear a conta (sessoes_apagar) leva o assistente junto');
end $$;

-- a transação inteira vira só leitura, e a próxima não
insert into auth.sessions (id, user_id, oauth_client_id) values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111') \g /dev/null
begin; select pelo(:a, 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001') \g /dev/null
-- chamada direta, como o PostgREST faz: um bloco exception em volta desfaria o read only
select set_config('request.path', '/rpc/atividade_criar', true), api_pre_request() \g /dev/null
select current_setting('transaction_read_only') as modo \gset
\set ON_ERROR_STOP off
update membros set nome = nome;
\set estado :SQLSTATE
\set ON_ERROR_STOP on
rollback;
begin; select pelo(:a, 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001') \g /dev/null
select set_config('request.path', '/rpc/conector_avisos_colher', true), api_pre_request() \g /dev/null
select current_setting('transaction_read_only') as livre \gset
rollback;
select ok(:'modo' = 'on' and :'estado' = '25006', 'só leitura: nenhuma função grava'), ok(:'livre' = 'off', 'e os avisos do próprio conector passam') \g /dev/null
do $$ begin raise notice '3.2.0, parte 5: todas as asserções passaram'; end $$;
