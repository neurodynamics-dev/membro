-- Teste da 3.1.0, partes 5 e 6: quem vê o Progresso, as contas, o uso do
-- SOMA, o GitHub, a caixa de entrada, os avisos e a rotina.
\ir 3.1.0_gente.sql
create or replace function ha(p_dias integer, p_hora time default '14:10') returns timestamptz language sql as $$ select acomp_ts(acomp_hoje() - p_dias, p_hora) $$;
do $$
declare r jsonb; j jsonb; x integer; s uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); g integer := gid('Sinais'); c uuid; t0 timestamptz;
begin
  raise notice 'Quem vê';
  delete from presencas; delete from atividades where responsavel = 511;
  perform ok(st(como(511, 'progresso_ver(null, ''3m'')')) = 'ok' and st(como(501, 'progresso_ver(511, ''3m'')')) = 'ok' and st(como(4, 'progresso_ver(511, ''3m'')')) = 'ok', 'Célia, o gestor dela e a gestora dele');
  perform ok(st(como(17, 'progresso_ver(511, ''3m'')')) = 'sem_permissao' and st(como(541, 'progresso_ver(511, ''3m'')')) = 'sem_permissao' and st(como(512, 'progresso_ver(511, ''3m'')')) = 'sem_permissao' and st(como(511, 'progresso_ver(501, ''3m'')')) = 'sem_permissao', 'nem o Pessoal, nem admin, nem colega, nem de baixo para cima');
  perform ok(st(como(511, 'progresso_ver(511, ''3m'')', 'um-conector')) <> 'ok', 'um conector também não');
  perform ok(como(511, 'progresso_labio(511, current_date, current_date)') ->> 'codigo' = '42501' and escreve(511, 'select * from soma_uso') like 'permission denied%' and escreve(511, 'select * from github_eventos') like 'permission denied%', 'as contas e as tabelas ficam fechadas');
  update membros set gestor_registro = 511 where registro = 501; perform ok(st(como(501, 'progresso_ver(511, ''1m'')')) = 'ok', 'um laço na cadeia não prende a consulta'); update membros set gestor_registro = 4 where registro = 501;

  raise notice 'As contas';
  insert into presencas (registro, registrado_em, origem) select 511, ha(d), 'folha' from unnest(array[1, 2, 8, 9, 15, 100, 101]) d; insert into presencas (registro, registrado_em, origem) values (511, ha(1, '19:00'), 'folha');
  r := como(511, 'progresso_ver(null, ''1m'')'); j := r -> 'laboratorio';
  perform ok((j -> 'agora' ->> 'dias')::integer = 5 and (j -> 'antes' ->> 'dias')::integer = 0, 'cinco dias no mês, e dois check-ins no mesmo dia contam um');
  perform ok((r -> 'horas' ->> 14)::integer = 5 and (r -> 'horas' ->> 19)::integer = 1 and jsonb_array_length(r -> 'horas') = 24, 'a hora mais frequente é 14h');
  perform ok((r ->> 'sequencia_atual')::integer >= 2 and (r -> 'calendario' ->> (acomp_hoje() - 1)::text)::integer = 2, 'sequência de semanas e calendário');
  perform ok((como(511, 'progresso_ver(null, ''6m'')') -> 'laboratorio' -> 'agora' ->> 'dias')::integer = 7 and st(como(511, 'progresso_ver(null, ''x'')')) = 'invalido', 'seis meses soma os mais antigos');
  insert into atividades (codigo, grupo_id, seq, titulo, status, responsavel, prazo, criado_em, concluida_em) values
    ('PRG-1', g, 9001, 'A', 'concluida', 511, acomp_hoje() - 5, ha(12), ha(6)), ('PRG-2', g, 9002, 'B', 'concluida', 511, acomp_hoje() - 10, ha(12), ha(6)), ('PRG-3', g, 9003, 'C', 'concluida', 511, null, ha(12), ha(6)),
    ('PRG-4', g, 9004, 'D', 'fazendo', 511, acomp_hoje() - 1, ha(12), null), ('PRG-5', g, 9005, 'E', 'a_fazer', 511, acomp_hoje() + 5, ha(12), null);
  insert into atividade_log (atividade_id, registro, tipo, campo, de, para) select id, 511, 'prazo', 'prazo', x2.de, '2026-01-01' from atividades, (values (null), ('2025-12-01'), ('2025-12-10')) x2(de) where codigo = 'PRG-1';
  r := como(511, 'progresso_ver(null, ''1m'')'); j := r -> 'atividades' -> 'agora';
  perform ok((j ->> 'concluidas')::integer = 3 and (j ->> 'no_prazo')::integer = 1 and (j ->> 'fora')::integer = 1 and (j ->> 'sem_prazo')::integer = 1, 'concluídas: no prazo, fora e sem prazo');
  perform ok((j ->> 'mudancas_de_prazo')::numeric = 0.7 and (j ->> 'ciclo_dias')::numeric = 6, 'a primeira data não é mudança; o ciclo é a mediana');
  perform ok((r -> 'pendentes' ->> 'total')::integer = 2 and (r -> 'pendentes' ->> 'atrasadas')::integer = 1, 'pendentes e atrasadas');
  perform ok(jsonb_array_length(r -> 'meses') = 12, 'doze meses de histórico');

  raise notice 'Uso do SOMA, documentos e GitHub';
  perform ok(st(como(511, format('soma_batida(%L, 1)', s))) = 'ok', 'a sessão começa');
  update soma_uso set inicio = now() - interval '20 minutes', ultimo = now() - interval '1 minute' where sessao = s; perform como(511, format('soma_batida(%L, 7)', s));
  perform ok((select telas from soma_uso where sessao = s) = 7 and (como(511, 'progresso_ver(null, ''1m'')') -> 'soma' -> 'agora' ->> 'minutos')::integer = 20, 'a batida estende: 20 minutos');
  perform ok(st(como(512, format('soma_batida(%L, 7)', s))) = 'outra', 'a sessão de outra pessoa não se estende');
  update soma_uso set ultimo = now() - interval '31 minutes' where sessao = s; perform ok(st(como(511, format('soma_batida(%L, 8)', s))) = 'outra', 'parada meia hora, começa outra');
  perform ok(st(como(511, format('soma_batida(%L, 1)', s2), 'um-conector')) = 'nada' and not exists (select 1 from soma_uso where sessao = s2), 'conector não conta como uso');
  perform ok(como(511, 'github_receber(''[]'')') ->> 'codigo' = '42501', 'só a função de borda grava o GitHub');
  perform ok(como(511, 'github_chamar(3)') ->> 'codigo' = '42501' and github_chamar(3) is null, 'a busca da noite: ninguém chama pela API e, sem o segredo no cofre, ela não faz nada');
  execute 'create schema if not exists vault'; execute 'create schema if not exists net'; create table net.pedidos (url text, corpo jsonb, cab jsonb);
  execute 'create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds integer) returns bigint language sql as ''insert into net.pedidos values ($1, $2, $3); select 7::bigint''';
  delete from vault.decrypted_secrets; insert into vault.decrypted_secrets (name, decrypted_secret) values ('soma_github_segredo', 'segredo-de-teste');
  perform github_chamar(365, 'org/a'); perform ok((select url like '%/functions/v1/soma-github' and corpo = '{"dias":365,"repo":"org/a"}' and cab ->> 'x-soma-github' = 'segredo-de-teste' from net.pedidos), 'com o segredo, chama a função de borda');
  x := github_receber(jsonb_build_array(jsonb_build_object('chave', 'c1', 'conta', 'CeliaP', 'tipo', 'commit', 'repo', 'org/a', 'em', now()), jsonb_build_object('chave', 'c1', 'conta', 'CeliaP', 'tipo', 'commit', 'repo', 'org/a', 'em', now()), jsonb_build_object('chave', 'c2', 'conta', 'robo[bot]', 'tipo', 'commit', 'repo', 'org/a', 'em', now()), jsonb_build_object('chave', 'c3', 'conta', 'celiap', 'tipo', 'revisao', 'repo', 'org/b', 'em', now())));
  perform ok(x = 2, 'repetido conta um, e robô não conta');
  perform ok((como(511, 'progresso_ver(null, ''1m'')') -> 'github' -> 'agora' ->> 'commits')::integer = 0, 'sem conta ligada, nada aparece');
  insert into contas_externas (registro, provedor, identificador) values (511, 'github', 'CeliaP') on conflict do nothing; r := como(511, 'progresso_ver(null, ''1m'')');
  perform ok((r -> 'github' -> 'agora' ->> 'commits')::integer = 1 and (r -> 'github' -> 'agora' ->> 'revisoes')::integer = 1 and jsonb_array_length(r -> 'repos') = 2, 'ligada a conta, vale o que já tinha chegado');
  perform ok(not exists (select 1 from information_schema.columns where table_name = 'github_eventos' and column_name not in ('chave', 'conta', 'tipo', 'repo', 'em')), 'sem o texto do commit');

  raise notice 'Avisos, caixa e rotina';
  perform ok(notificacao_categoria('acomp_prazo') is null and notificacao_categoria('atividade_moveu') = 'atividades' and notificacao_categoria('pessoal_ocorrencia') = 'pessoal', 'o aviso com prazo não espera o resumo da semana');
  perform liga('pcm'); perform como(17, format('acomp_rodada_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'referencia', acomp_hoje(), 'abre_em', now() - interval '1 minute')));
  r := rotina_acessos(); perform ok(not r::text like '%"erro"%' and r ? 'disciplina_rotina', 'a rotina passa por todas as partes: ' || left(r::text, 60));
  perform ok(exists (select 1 from jsonb_array_elements(como(511, 'caixa_minha()') -> 'itens') i where i ->> 'tipo' = 'pcm'), 'a PCM aparece na caixa de entrada da Célia');
  perform disciplina_pontuar('advertencia', 'a', 511, now(), 'Um fato qualquer', 31); perform disciplina_pontuar('advertencia', 'b', 511, now(), 'Outro fato qualquer', 31);
  perform ok(exists (select 1 from jsonb_array_elements(como(511, 'caixa_minha()') -> 'itens') i where i ->> 'tipo' = 'ocorrencia' and i ->> 'verbo' = 'Responder'), 'e a defesa do processo também');
  perform ok(not exists (select 1 from jsonb_array_elements(como(512, 'caixa_minha()') -> 'itens') i where i ->> 'tipo' = 'ocorrencia'), 'a de mais ninguém');
  t0 := clock_timestamp(); for x in 1..10 loop perform como(511, 'progresso_ver(null, ''ano'')'); end loop; raise notice 'progresso: % ms', round(extract(epoch from clock_timestamp() - t0) * 100);
  t0 := clock_timestamp(); for x in 1..10 loop perform como(17, 'caixa_minha()'); end loop; raise notice 'caixa: % ms', round(extract(epoch from clock_timestamp() - t0) * 100);
end $$;
