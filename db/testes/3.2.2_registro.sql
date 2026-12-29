\set ON_ERROR_STOP on
-- Teste da 3.2.2: o registro automático. Rode com db/testes/3.2.0_rodar.sh, depois da parte 5 da 3.2.0 (usa pelo() e as contas dela).
select set_config('t.a', (select registro::text from perfis where id = 'aaaaaaaa-0000-0000-0000-000000000001'), false), set_config('t.b', (select registro::text from perfis where id = 'aaaaaaaa-0000-0000-0000-000000000002'), false) \g /dev/null
do $$
declare a integer := current_setting('t.a')::integer; b integer := current_setting('t.b')::integer; ca constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001'; cb constant uuid := 'aaaaaaaa-0000-0000-0000-000000000002';
  M constant text := '11111111-1111-1111-1111-111111111111'; s uuid; s2 uuid; r jsonb; g agentes_ia; v timestamptz; n integer;
begin
  delete from agentes_ia; delete from auth.sessions; delete from conector_preferencias; delete from contas_bloqueadas; delete from registro_eventos;
  perform set_config('teste.lider', '', false); perform set_config('teste.studio', '', false);
  raise notice 'O registro';
  insert into auth.sessions (user_id, oauth_client_id, created_at) values (ca, M::uuid, now() - interval '3 days') returning id into s;
  perform eu(a); perform conector_estado(); perform ok(not exists (select 1 from agentes_ia), 'no portal, nada é registrado');
  perform pelo(a, ca, s); r := conector_estado(); select * into g from agentes_ia;
  perform ok(r ->> 'status' = 'ok' and g.dono = a and g.conector_id = M and g.para_que = 'Uso geral' and g.situacao = 'ativo', 'a primeira chamada registra no nome de quem conectou');
  perform ok(g.vence_em = (r ->> 'vale_ate')::timestamptz, 'com o prazo da conexão');
  perform ok('atividades' = any(g.escopos) and not g.escopos && array['só leitura', 'reporte semanal', 'peças e cronograma', 'textos para o feed', 'rascunho de e-mail'], 'e só o que a pessoa pode');
  n := (select count(*) from registro_eventos); perform conector_estado();
  perform ok((select count(*) from agentes_ia) = 1 and (select mudou_em from agentes_ia) = g.mudou_em and (select count(*) from registro_eventos) = n and n = 1, 'a segunda chamada não grava nada, e o registro tem um evento');
  perform set_config('teste.lider', a::text, false); perform set_config('teste.studio', a::text, false); perform conector_estado();
  perform ok((select escopos @> array['reporte semanal', 'peças e cronograma', 'textos para o feed'] from agentes_ia), 'mudou o que a pessoa pode: as permissões acompanham');
  insert into conector_preferencias (conta, conector_id, so_leitura) values (ca, M, true); perform conector_estado();
  perform ok((select escopos[1] = 'só leitura' and not 'textos para o feed' = any(escopos) from agentes_ia), 'e o modo só leitura também');
  delete from conector_preferencias;
  insert into auth.sessions (user_id, oauth_client_id) values (cb, M::uuid) returning id into s2; perform pelo(b, cb, s2); perform conector_estado();
  perform ok((select count(distinct dono) from agentes_ia) = 2, 'o mesmo conector, em outra pessoa: outro registro');

  raise notice 'O nome é da pessoa';
  perform eu(a); r := agente_salvar(jsonb_build_object('id', g.id, 'nome', 'Meu assistente', 'dono', b, 'para_que', 'Outra coisa', 'escopos', '["ler"]'::jsonb, 'vence_em', now() + interval '300 days'));
  perform ok(r ->> 'status' = 'ok' and (select nome = 'Meu assistente' and dono = a and para_que = 'Uso geral' and vence_em = g.vence_em and cardinality(escopos) > 5 from agentes_ia where id = g.id), 'muda o nome, e só ele');
  perform pelo(a, ca, s); perform conector_estado(); perform ok((select nome = 'Meu assistente' from agentes_ia where id = g.id), 'e a próxima chamada não desfaz');
  perform eu(a); perform ok(agente_salvar(jsonb_build_object('nome', 'À mão', 'para_que', 'Teste', 'conector_id', M)) ->> 'campo' = 'conector_id', 'conector não se registra à mão');
  r := agente_salvar('{"nome":"Sem conector","para_que":"Resumir atas","escopos":["ler"]}'); perform ok(r ->> 'status' = 'ok' and (select conector_id is null and escopos = '{ler}' from agentes_ia where id::text = r ->> 'id'), 'o agente sem conector segue como antes');

  raise notice 'Prazo';
  update agentes_ia set vence_em = now() - interval '1 day' where id = g.id;
  perform pelo(a, ca, s); r := conector_estado(); perform ok(r ->> 'status' = 'ok' and conta_ativa() and (select vence_em = g.vence_em and cardinality(escopos) > 9 from agentes_ia where id = g.id), 'registro vencido com a conexão valendo: volta a valer, com as permissões');
  update auth.sessions set created_at = now() - interval '61 days' where id = s;
  r := conector_estado(); perform ok(r ->> 'status' = 'reconectar', 'conexão vencida: pede para reconectar');
  insert into auth.sessions (user_id, oauth_client_id) values (ca, M::uuid) returning id into s; perform pelo(a, ca, s);
  r := conector_estado(); perform ok(r ->> 'status' = 'ok' and (select vence_em > now() + interval '59 days' from agentes_ia where id = g.id), 'reconectou: o prazo renova sozinho');

  raise notice 'Suspender, revogar e cortar';
  perform eu(a); perform agente_situacao(jsonb_build_object('id', g.id, 'situacao', 'suspenso')); perform pelo(a, ca, s);
  r := conector_estado(); perform ok(r ->> 'status' = 'cortado' and not conta_ativa() and (select situacao = 'suspenso' from agentes_ia where id = g.id), 'suspenso continua suspenso');
  perform eu(a); perform agente_situacao(jsonb_build_object('id', g.id, 'situacao', 'ativo')); perform pelo(a, ca, s); r := conector_estado(); perform ok(r ->> 'status' = 'ok', 'reativado, volta');
  perform eu(a); perform agente_situacao(jsonb_build_object('id', g.id, 'situacao', 'revogado', 'motivo', 'Teste'));
  perform ok(not exists (select 1 from auth.sessions where id = s) and exists (select 1 from auth.sessions where id = s2), 'revogar desconecta, e só a pessoa');
  perform pelo(a, ca, s); r := conector_estado(); perform ok(r ->> 'status' <> 'ok' and not conta_ativa() and not exists (select 1 from agentes_ia where dono = a and conector_id = M and situacao = 'ativo'), 'o token que sobrou não vale nem registra');
  insert into auth.sessions (user_id, oauth_client_id, created_at) values (ca, M::uuid, now() - interval '1 day') returning id into s; perform pelo(a, ca, s);
  r := conector_estado(); perform ok(r ->> 'status' = 'cortado', 'sessão anterior à revogação também não');
  update agentes_ia set mudou_em = now() - interval '2 days' where id = g.id;
  r := conector_estado(); perform ok(r ->> 'status' = 'ok' and (select count(*) from agentes_ia where dono = a and conector_id = M) = 2, 'login depois da revogação: registro novo');
  update agentes_ia set situacao = 'revogado', corte_geral = true, mudou_em = now() - interval '9 days' where dono = b;
  r := conector_estado(); perform ok(r ->> 'status' = 'cortado', 'corte de quem cuida vale para todo mundo');
  delete from agentes_ia; update agentes_ia set corte_geral = false;
  r := conector_estado(); perform ok(r ->> 'status' = 'ok' and exists (select 1 from agentes_ia), 'sem o corte, registra');
  delete from agentes_ia; insert into contas_bloqueadas (conta) values (ca);
  r := conector_estado(); perform ok(r ->> 'status' = 'desativado' and not exists (select 1 from agentes_ia), 'conta bloqueada: nem conecta nem registra');
  delete from contas_bloqueadas;
  perform ok(not has_function_privilege('authenticated', 'conector_registrar()', 'execute') and not has_function_privilege('authenticated', 'conector_permissoes()', 'execute'), 'ninguém chama o registro direto');
end $$;
do $$ begin raise notice '3.2.2: todas as asserções passaram'; end $$;
