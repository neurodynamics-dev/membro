\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste da 2.38.0: os e-mails do NRO Docs. Rode num banco copiado da
-- tbase (preparar-base.sh); o teste cria o papel service_role, se faltar,
-- e um fila_acordar() de mentira, e aplica a 2.38.0 duas vezes. Da pasta db/:
--   bash testes/preparar-base.sh teste t38 2.38.0_nrodocs_emails.sql
-- ============================================================
create or replace function ok(cond boolean, txt text) returns void language plpgsql as $$
begin
  if cond then raise notice '  ok   %', txt;
  else raise exception 'FALHOU: %', txt; end if;
end $$;
create or replace function st(j jsonb) returns text language sql as $$ select j->>'status' $$;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;
-- a 32.0 acorda a fila a cada aviso novo; aqui, só se anota quem acordou
create table if not exists acordou (em timestamptz default clock_timestamp());
create or replace function public.fila_acordar() returns trigger language plpgsql as $$
begin insert into acordou default values; return null; end $$;

\ir ../2.38.0_nrodocs_emails.sql
-- de novo: nada se duplica
\ir ../2.38.0_nrodocs_emails.sql

-- as pessoas do teste, além das da tbase (4 Ana, 11 Bruno, 17 Carla, 23 Diego, 31 Elis)
insert into membros(registro, nome, status, email_nro, email_pessoal) values
  (40, 'Fábio Pessoal', 'Ativo', null, 'fabio@pessoal.dev'),
  (41, 'Gina Sem Endereço', 'Ativo', '  ', null),
  (42, 'Hugo Desligado', 'Desligado', 'hugo@nro.dev', null),
  (43, 'Íris em Pausa', 'Em pausa / avaliação', 'IRIS@nro.dev', null);

-- 1. a migração ----------------------------------------------------------
do $$ begin
  perform ok((select count(*) from migracoes where id = '2.38.0_nrodocs_emails') = 1, 'a 2.38.0 está registrada uma vez');
  perform ok(array_length(nrodocs_tipos(), 1) = 15, 'os 15 tipos do nrodocs.ts');
  perform ok((select relrowsecurity from pg_class where oid = 'public.nrodocs_envios'::regclass), 'a fila com RLS');
  perform ok(not has_table_privilege('authenticated', 'public.nrodocs_envios', 'select')
         and not has_table_privilege('anon', 'public.nrodocs_envios', 'select'), 'a fila fechada para o navegador');
  perform ok(not has_function_privilege('authenticated', 'public.nrodocs_email_enfileirar(jsonb)', 'execute')
         and not has_function_privilege('anon', 'public.nrodocs_email_enfileirar(jsonb)', 'execute')
         and not has_function_privilege('authenticated', 'public.nrodocs_emails_lote(integer)', 'execute')
         and not has_function_privilege('authenticated', 'public.nrodocs_emails_listar(jsonb)', 'execute'), 'as funções fechadas para o navegador');
  perform ok(has_function_privilege('service_role', 'public.nrodocs_email_enfileirar(jsonb)', 'execute')
         and has_function_privilege('service_role', 'public.nrodocs_emails_lote(integer)', 'execute')
         and has_function_privilege('service_role', 'public.nrodocs_emails_baixa(jsonb)', 'execute')
         and has_function_privilege('service_role', 'public.nrodocs_emails_listar(jsonb)', 'execute'), 'abertas para a service role');
  perform ok(not has_function_privilege('service_role', 'public.nrodocs_email_um(jsonb)', 'execute'), 'o enfileirar de um só fica por dentro');
  perform ok((select count(*) from pg_trigger where tgname = 'fila_acordar_nrodocs_envios') = 1, 'o gatilho que acorda a fila, uma vez');
end $$;

-- 2. enfileirar pelo registro e pelo e-mail ------------------------------
do $$ declare r jsonb; begin
  r := nrodocs_email_enfileirar('{"tipo":"co_aprovacao","registro":17,"dados":{"ordem":"CO-0042"},"chave":"co_aprovacao:CO-0042:17:1"}');
  perform ok(st(r) = 'ok' and (r->>'id') is not null and (r->>'registro')::int = 17, 'pelo registro: ok, com o id');
  perform ok((select para_email = 'carla@nro.dev' and para_nome = 'Carla Mendonça' and tipo = 'co_aprovacao'
               from nrodocs_envios where id = (r->>'id')::bigint), 'o endereço e o nome vêm do cadastro');
  perform ok((select count(*) from acordou) >= 1, 'o aviso novo acorda a fila');
  r := nrodocs_email_enfileirar('{"tipo":"co_aprovacao","registro":17,"dados":{"ordem":"CO-0042"},"chave":"co_aprovacao:CO-0042:17:1"}');
  perform ok(st(r) = 'repetido', 'a mesma chave: repetido, sem segunda linha');
  perform ok((select count(*) from nrodocs_envios where chave = 'co_aprovacao:CO-0042:17:1') = 1, 'uma linha só');
  r := nrodocs_email_enfileirar('{"tipo":"cr_triagem","email":" IRIS@nro.dev ","dados":{"pedido":"CR-0121"}}');
  perform ok(st(r) = 'ok' and (r->>'registro')::int = 43, 'pelo e-mail NRO, sem diferença de caixa: o membro em pausa recebe');
  r := nrodocs_email_enfileirar('{"tipo":"cr_triagem","email":"fabio@pessoal.dev"}');
  perform ok(st(r) = 'ok' and (select para_email from nrodocs_envios where id = (r->>'id')::bigint) = 'fabio@pessoal.dev',
    'sem e-mail NRO: o pessoal');
  perform ok((select dados = '{}'::jsonb from nrodocs_envios where id = (r->>'id')::bigint), 'sem dados: objeto vazio');
end $$;

-- 3. o que não entra ------------------------------------------------------
do $$ begin
  perform ok(st(nrodocs_email_enfileirar('{"tipo":"phishing","registro":17}')) = 'tipo_invalido', 'tipo fora da lista');
  perform ok(st(nrodocs_email_enfileirar('{"registro":17}')) = 'tipo_invalido', 'sem tipo');
  perform ok(st(nrodocs_email_enfileirar('{"tipo":"cr_triagem","email":"qualquer@fora.com"}')) = 'membro_inexistente',
    'endereço de fora do cadastro: a fila não é relé aberto');
  perform ok(st(nrodocs_email_enfileirar('{"tipo":"cr_triagem","registro":999}')) = 'membro_inexistente', 'registro inexistente');
  perform ok(st(nrodocs_email_enfileirar('{"tipo":"cr_triagem","registro":42}')) = 'membro_inativo', 'membro desligado não recebe');
  perform ok(st(nrodocs_email_enfileirar('{"tipo":"cr_triagem","registro":41}')) = 'sem_endereco', 'cadastro sem endereço');
  perform ok(st(nrodocs_email_enfileirar('{"tipo":"cr_triagem"}')) = 'invalido', 'sem registro nem e-mail');
  perform ok(st(nrodocs_email_enfileirar('{"tipo":"cr_triagem","registro":"17; drop table membros"}')) = 'invalido', 'registro que não é número');
  perform ok(st(nrodocs_email_enfileirar('{"tipo":"cr_triagem","registro":17,"dados":[1,2]}')) = 'invalido', 'dados que não são objeto');
  perform ok(st(nrodocs_email_enfileirar(jsonb_build_object('tipo','cr_triagem','registro',17,'dados',
    jsonb_build_object('x', repeat('a', 40000))))) = 'invalido', 'dados acima de 32 KB');
  perform ok(st(nrodocs_email_enfileirar(jsonb_build_object('tipo','cr_triagem','registro',17,'chave',repeat('c', 201)))) = 'invalido', 'chave longa');
  perform ok(st(nrodocs_email_enfileirar('"texto"')) = 'invalido', 'aviso que não é objeto');
  perform ok(not exists (select 1 from nrodocs_envios where registro in (41, 42) or tipo = 'phishing'), 'nada disso entrou na fila');
end $$;

-- 4. vários de uma vez ----------------------------------------------------
do $$ declare r jsonb; antes integer; begin
  antes := (select count(*) from nrodocs_envios);
  r := nrodocs_email_enfileirar('[
    {"tipo":"ciencia_pedida","registro":4,"dados":{"aviso":"AV-0040"},"chave":"ciencia:AV-0040:4"},
    {"tipo":"ciencia_pedida","registro":11,"dados":{"aviso":"AV-0040"},"chave":"ciencia:AV-0040:11"},
    {"tipo":"ciencia_pedida","registro":42,"dados":{"aviso":"AV-0040"},"chave":"ciencia:AV-0040:42"},
    {"tipo":"ciencia_pedida","registro":4,"dados":{"aviso":"AV-0040"},"chave":"ciencia:AV-0040:4"}]');
  perform ok(jsonb_typeof(r) = 'array' and jsonb_array_length(r) = 4, 'uma lista: um resultado por aviso, na ordem');
  perform ok(r->0->>'status' = 'ok' and r->1->>'status' = 'ok' and r->2->>'status' = 'membro_inativo' and r->3->>'status' = 'repetido',
    'ok, ok, inativo e a repetição dentro da mesma lista');
  perform ok((select count(*) from nrodocs_envios) = antes + 2, 'duas linhas novas');
  perform ok(st(nrodocs_email_enfileirar((select jsonb_agg(jsonb_build_object('tipo','cr_triagem','registro',17)) from generate_series(1, 501))))
    = 'invalido', 'mais de 500 por chamada: recusado inteiro');
  perform ok((select count(*) from nrodocs_envios) = antes + 2, 'e nada entrou');
end $$;

-- 5. o lote e a baixa ----------------------------------------------------
do $$ declare l jsonb; v_ok bigint; v_falha bigint; r jsonb; begin
  l := nrodocs_emails_lote(2);
  perform ok(jsonb_array_length(l) = 2, 'o lote respeita o limite');
  perform ok((l->0->>'id')::bigint < (l->1->>'id')::bigint, 'mais antigos primeiro');
  perform ok(l->0 ? 'para_email' and l->0 ? 'para_nome' and l->0 ? 'dados' and l->0->>'tipo' = 'co_aprovacao', 'com o que o nrodocs.ts precisa');
  v_ok := (l->0->>'id')::bigint; v_falha := (l->1->>'id')::bigint;
  r := nrodocs_emails_baixa(jsonb_build_object('enviados', jsonb_build_array(v_ok),
         'falhas', jsonb_build_array(jsonb_build_object('id', v_falha, 'erro', 'HTTP 422: endereço recusado')), 'erro', 'HTTP 422: endereço recusado'));
  perform ok(st(r) = 'ok' and (r->>'enviados')::int = 1 and (r->>'falhas')::int = 1, 'a baixa conta o que mudou');
  perform ok((select enviado_em is not null and tentativas = 1 and erro is null from nrodocs_envios where id = v_ok), 'o enviado: data, uma tentativa');
  perform ok((select enviado_em is null and tentativas = 1 and erro = 'HTTP 422: endereço recusado' from nrodocs_envios where id = v_falha),
    'a falha: o motivo dela e uma tentativa');
  r := nrodocs_emails_baixa(jsonb_build_object('enviados', jsonb_build_array(v_ok)));
  perform ok((r->>'enviados')::int = 0 and (select tentativas from nrodocs_envios where id = v_ok) = 1, 'baixa repetida não conta de novo');
  perform ok(not exists (select 1 from jsonb_array_elements(nrodocs_emails_lote(200)) x where (x->>'id')::bigint = v_ok), 'o enviado sai do lote');
  -- a falha como número, como a função notificar-email do patrimônio manda
  r := nrodocs_emails_baixa(jsonb_build_object('falhas', jsonb_build_array(v_falha), 'erro', 'tempo esgotado'));
  perform ok((select tentativas = 2 and erro = 'tempo esgotado' from nrodocs_envios where id = v_falha), 'a falha como número também conta');
  update nrodocs_envios set tentativas = 5 where id = v_falha;
  perform ok(not exists (select 1 from jsonb_array_elements(nrodocs_emails_lote(200)) x where (x->>'id')::bigint = v_falha), 'cinco tentativas: sai do lote');
  perform ok(st(nrodocs_emails_baixa('{}')) = 'ok' and st(nrodocs_emails_baixa('{"enviados":"x","falhas":7}')) = 'ok', 'baixa vazia ou torta não quebra');
end $$;

-- 6. a caixa de saída ----------------------------------------------------
do $$ declare l jsonb; begin
  l := nrodocs_emails_listar('{}');
  perform ok(jsonb_array_length(l) = (select count(*) from nrodocs_envios), 'a lista inteira');
  perform ok((l->0->>'id')::bigint > (l->-1->>'id')::bigint, 'mais novos primeiro');
  perform ok(not (l->0 ? 'para_email'), 'sem o endereço');
  perform ok(exists (select 1 from jsonb_array_elements(l) x where x->>'situacao' = 'enviado')
         and exists (select 1 from jsonb_array_elements(l) x where x->>'situacao' = 'falhou')
         and exists (select 1 from jsonb_array_elements(l) x where x->>'situacao' = 'na_fila'), 'enviado, falhou e na fila');
  perform ok(jsonb_array_length(nrodocs_emails_listar('{"registro":17}')) = 1, 'pela pessoa');
  perform ok(jsonb_array_length(nrodocs_emails_listar('{"tipo":"ciencia_pedida"}')) = 2, 'pelo tipo');
  perform ok(jsonb_array_length(nrodocs_emails_listar('{"limite":1}')) = 1, 'com limite');
  perform ok(jsonb_array_length(nrodocs_emails_listar(jsonb_build_object('desde', now() + interval '1 day'))) = 0, 'desde amanhã: nada');
  perform ok(jsonb_array_length(nrodocs_emails_listar('{"registro":"x","limite":"muito"}')) = (select count(*) from nrodocs_envios),
    'filtros tortos são ignorados');
end $$;

-- 7. quem sai do cadastro ------------------------------------------------
do $$ begin
  delete from membros where registro = 43;
  perform ok(exists (select 1 from nrodocs_envios where registro is null and para_email = 'IRIS@nro.dev'), 'o histórico fica, sem o registro');
end $$;

\echo '2.38.0: tudo certo.'
