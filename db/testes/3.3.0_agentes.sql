\set ON_ERROR_STOP on
-- Teste da 3.3.0: os agentes com nome. Rode com db/testes/3.2.0_rodar.sh, depois da 3.2.2 (usa pelo() e as contas da parte 5).
select set_config('t.a', (select registro::text from perfis where id = 'aaaaaaaa-0000-0000-0000-000000000001'), false), set_config('t.b', (select registro::text from perfis where id = 'aaaaaaaa-0000-0000-0000-000000000002'), false) \g /dev/null
delete from agentes_ia; delete from auth.sessions; delete from conector_preferencias; delete from contas_bloqueadas; delete from registro_eventos;
insert into auth.oauth_clients (id, client_name) values ('22222222-2222-2222-2222-222222222222', 'Claude'), ('33333333-3333-3333-3333-333333333333', 'Claude'), ('44444444-4444-4444-4444-444444444444', 'Claude'), ('55555555-5555-5555-5555-555555555555', 'ChatGPT') on conflict do nothing;
do $$
declare a integer := current_setting('t.a')::integer; b integer := current_setting('t.b')::integer; ca constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001'; cb constant uuid := 'aaaaaaaa-0000-0000-0000-000000000002';
  C1 constant text := '22222222-2222-2222-2222-222222222222'; C2 constant text := '33333333-3333-3333-3333-333333333333'; C3 constant text := '44444444-4444-4444-4444-444444444444'; G constant text := '55555555-5555-5555-5555-555555555555';
  s1 uuid; s2 uuid; s3 uuid; r jsonb; ed agentes_ia; se agentes_ia; v text; n integer; g_id integer; at uuid;
begin
  raise notice 'Criar';
  perform eu(a);
  r := agente_salvar('{"nome":"Busca de editais","para_que":"Procurar editais de fomento","instrucoes":"Só fontes oficiais."}'); select * into ed from agentes_ia where id::text = r ->> 'id';
  perform ok(r ->> 'status' = 'ok' and ed.chave ~ '^busca-de-editais-[0-9a-f]{6}$' and ed.dono = a and ed.conector_id is null, 'nasce com endereço próprio, no nome de quem cria');
  r := agente_salvar('{"nome":"Secretaria","para_que":"Organizar o meu dia"}'); select * into se from agentes_ia where id::text = r ->> 'id';
  perform ok(agente_salvar('{"nome":"secretaria","para_que":"Outra coisa"}') ->> 'campo' = 'nome', 'nome repetido não: assinariam igual');
  perform ok(agente_salvar('{"nome":"X","para_que":"Outra coisa"}') ->> 'campo' = 'nome' and agente_salvar('{"nome":"Xis","para_que":"a"}') ->> 'campo' = 'para_que' and agente_salvar(jsonb_build_object('nome', 'Xis', 'para_que', 'abc', 'instrucoes', repeat('x', 4001))) ->> 'campo' = 'instrucoes', 'os campos são conferidos');
  perform eu(b); perform ok(agente_salvar(jsonb_build_object('id', ed.id, 'instrucoes', 'Faça outra coisa')) ->> 'status' = 'nao_encontrado', 'outra pessoa não edita');
  perform set_config('teste.cuida', '1', false);
  perform ok(agente_salvar(jsonb_build_object('id', ed.id, 'instrucoes', 'Faça outra coisa')) ->> 'status' = 'sem_permissao' and (select instrucoes = 'Só fontes oficiais.' from agentes_ia where id = ed.id), 'nem quem cuida escreve as instruções de outra pessoa');
  perform ok((select x ->> 'instrucoes' is null and x -> 'posso' ->> 'editar' = 'false' from jsonb_array_elements(agentes_lista() -> 'agentes') x where x ->> 'id' = ed.id::text), 'nem as lê');
  perform set_config('teste.cuida', '', false);

  raise notice 'Conectar';
  insert into auth.oauth_authorizations values ('p1', null, 'https://x/functions/v1/mcp/a/' || ed.chave), ('p2', null, 'https://x/functions/v1/mcp'), ('p3', null, 'https://x/functions/v1/mcp/a/nao-existe');
  perform eu(a); perform ok(conector_pedido('p1') -> 'agente' ->> 'nome' = 'Busca de editais' and conector_pedido('p2') -> 'agente' = 'null'::jsonb and conector_pedido('p3') ->> 'status' = 'agente_nao_encontrado', 'a tela de permissão sabe qual agente é');
  perform eu(b); perform ok(conector_pedido('p1') ->> 'status' = 'agente_de_outra_pessoa', 'e barra o de outra pessoa');
  insert into auth.sessions (user_id, oauth_client_id) values (ca, C1::uuid) returning id into s1; perform pelo(a, ca, s1, C1);
  r := conector_estado(ed.chave); select * into ed from agentes_ia where id = ed.id;
  perform ok(r ->> 'status' = 'ok' and r -> 'agente' ->> 'instrucoes' = 'Só fontes oficiais.' and ed.conector_id = C1 and ed.conector = 'Claude' and ed.para_que = 'Procurar editais de fomento' and cardinality(ed.escopos) >= 9 and ed.vence_em < now() + interval '61 days', 'liga ao agente, com finalidade, permissões e prazo');
  insert into auth.sessions (user_id, oauth_client_id) values (ca, C2::uuid) returning id into s2; perform pelo(a, ca, s2, C2); r := conector_estado(se.chave);
  perform ok(r ->> 'status' = 'ok' and (select count(*) from agentes_ia where conector_id is not null) = 2, 'dois agentes no mesmo aplicativo, cada um com a sua conexão');
  r := conector_estado(ed.chave); perform ok(r ->> 'status' = 'agente_trocado' and exists (select 1 from auth.sessions where id = s2), 'a conexão de um não entra pelo endereço do outro');
  perform ok(conector_estado() ->> 'status' = 'ok' and (select count(*) from agentes_ia) = 2, 'pelo endereço geral, ela segue sendo do agente dela');
  insert into auth.sessions (user_id, oauth_client_id) values (cb, C3::uuid) returning id into s3; perform pelo(b, cb, s3, C3); r := conector_estado(ed.chave);
  perform ok(r ->> 'status' = 'agente_de_outra_pessoa' and not exists (select 1 from auth.sessions where id = s3) and not exists (select 1 from agentes_ia where dono = b), 'outra pessoa não entra pelo endereço, e a sessão dela não fica');

  raise notice 'A assinatura e o que cada um fez';
  g_id := (select min(id) from grupos);
  perform pelo(a, ca, s1, C1); insert into atividades (codigo, grupo_id, seq, titulo, criado_por) values ('TST-901', g_id, 901, 'Edital da FAPEMIG', a) returning id, via_conector into at, v;
  perform ok(v = 'Busca de editais', 'o que ele grava sai assinado com o nome dele');
  perform pelo(a, ca, s2, C2); insert into atividades (codigo, grupo_id, seq, titulo, criado_por) values ('TST-902', g_id, 902, 'Ligar para o fornecedor', a);
  update atividades set titulo = 'Edital da FAPEMIG, 2027' where id = at;
  perform eu(a); insert into atividades (codigo, grupo_id, seq, titulo, criado_por) values ('TST-903', g_id, 903, 'Feita no portal', a);
  r := agente_entregas(jsonb_build_object('id', ed.id));
  perform ok((r ->> 'total')::int = 1 and r -> 'entregas' -> 0 ->> 'titulo' = 'Edital da FAPEMIG' and r -> 'entregas' -> 0 ->> 'acao' = 'criou' and r -> 'entregas' -> 0 ->> 'href' = '#/atividades/card/TST-901', 'a lista de um não mistura com a do outro');
  r := agente_entregas(jsonb_build_object('id', se.id)); perform ok((r ->> 'total')::int = 2 and exists (select 1 from jsonb_array_elements(r -> 'entregas') x where x ->> 'acao' = 'mudou'), 'e o que mudou no trabalho alheio aparece como mudança');
  perform ok(not exists (select 1 from agente_feitos where titulo = 'Feita no portal'), 'o que a pessoa faz no portal não entra');
  perform eu(b); perform ok(agente_entregas(jsonb_build_object('id', ed.id)) ->> 'status' = 'nao_encontrado', 'só a pessoa responsável lê');
  perform pelo(a, ca, s1, C1); perform ok(agente_entregas(jsonb_build_object('id', ed.id)) ->> 'status' = 'so_no_portal', 'e só no portal');

  raise notice 'Reconectar';
  perform eu(a); perform conector_preferencias_salvar(jsonb_build_object('conector_id', C1, 'avisos', false, 'so_leitura', true));
  insert into auth.sessions (user_id, oauth_client_id, created_at) values (ca, G::uuid, now() + interval '1 second') returning id into s3; perform pelo(a, ca, s3, G); r := conector_estado(ed.chave);
  perform ok(r ->> 'status' = 'ok' and not (r ->> 'avisos')::boolean and not (r ->> 'so_leitura')::boolean and (select conector = 'ChatGPT' from agentes_ia where id = ed.id) and not exists (select 1 from auth.sessions where id = s1), 'em outro aplicativo: o agente muda de lugar, com os avisos dele, e a conexão antiga cai');
  perform pelo(a, ca, s1, C1); perform ok(conector_estado(ed.chave) ->> 'status' <> 'ok', 'o token antigo não retoma o agente');
  perform eu(a); perform ok((agente_entregas(jsonb_build_object('id', ed.id)) ->> 'total')::int = 1 and (select count(*) from agente_conexoes where agente_id = ed.id) = 2, 'e o que ele fez continua com ele');
  perform agente_situacao(jsonb_build_object('id', ed.id, 'situacao', 'suspenso')); insert into auth.sessions (user_id, oauth_client_id, created_at) values (ca, C1::uuid, now() + interval '2 seconds') returning id into s1; perform pelo(a, ca, s1, C1);
  r := conector_estado(ed.chave); perform ok(r ->> 'status' = 'cortado', 'suspenso: conectar de novo não contorna');
  perform eu(a); perform agente_situacao(jsonb_build_object('id', ed.id, 'situacao', 'revogado', 'motivo', 'x')); insert into auth.sessions (user_id, oauth_client_id) values (ca, C1::uuid) returning id into s1; perform pelo(a, ca, s1, C1);
  r := conector_estado(ed.chave); perform ok(r ->> 'status' = 'agente_nao_encontrado' and not exists (select 1 from auth.sessions where id = s1), 'revogado: o endereço deixa de valer');

  raise notice 'A conexão geral';
  insert into auth.sessions (user_id, oauth_client_id, created_at) values (ca, C1::uuid, now() + interval '3 seconds') returning id into s1; perform pelo(a, ca, s1, C1); r := conector_estado();
  perform ok(r ->> 'status' = 'ok' and not r ? 'agente' and conector_rotulo() = 'Claude', 'segue como antes, assinada com o aplicativo');
  perform eu(a); perform agente_salvar(jsonb_build_object('id', (select id from agentes_ia where conector_id = C1 and situacao = 'ativo'), 'nome', 'Meu Claude')); delete from auth.sessions where id = s1;
  insert into auth.sessions (user_id, oauth_client_id) values (ca, C3::uuid) returning id into s1; perform pelo(a, ca, s1, C3); perform conector_estado();
  perform ok((select count(*) from agentes_ia where dono = a and chave is null and situacao = 'ativo') = 1 and exists (select 1 from agentes_ia where conector_id = C3 and nome = 'Meu Claude'), 'reconectada com outro client_id, volta ao mesmo registro');
  update agentes_ia set situacao = 'suspenso', corte_geral = true where conector_id = C3; perform eu(null);
  insert into auth.sessions (user_id, oauth_client_id) values (ca, C1::uuid) returning id into s1; perform pelo(a, ca, s1, C1); r := conector_estado();
  perform ok(r ->> 'status' = 'cortado' and not conta_ativa(), 'cortada por quem cuida: outro client_id não contorna');
  perform pelo(a, ca, s2, C2); perform ok(conector_estado(se.chave) ->> 'status' = 'ok' and conta_ativa(), 'e o agente com nome, que não foi cortado, continua');
  perform ok(not has_function_privilege('authenticated', 'conector_registrar(text)', 'execute') and not has_function_privilege('authenticated', 'agente_ligar(uuid,text)', 'execute') and has_function_privilege('authenticated', 'conector_estado(text)', 'execute') and not has_function_privilege('anon', 'conector_estado(text)', 'execute') and not has_table_privilege('authenticated', 'agente_feitos', 'select'), 'cada um chama só o que pode');
end $$;
do $$ begin raise notice '3.3.0: todas as asserções passaram'; end $$;
