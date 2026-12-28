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
  perform ok(st(como(17, 'progresso_ver(511, ''3m'')')) = 'ok' and st(como(541, 'progresso_ver(511, ''3m'')')) = 'sem_permissao' and st(como(512, 'progresso_ver(511, ''3m'')')) = 'sem_permissao' and st(como(511, 'progresso_ver(501, ''3m'')')) = 'sem_permissao', 'o Depto. de Pessoal vê; admin, colega e de baixo para cima, não');
  perform ok(st(como(511, 'progresso_ver(511, ''3m'')', 'um-conector')) <> 'ok', 'um conector também não');
  perform ok(como(511, 'progresso_labio(511, current_date, current_date)') ->> 'codigo' = '42501' and escreve(511, 'select * from soma_uso') like 'permission denied%' and escreve(511, 'select * from github_eventos') like 'permission denied%', 'as contas e as tabelas ficam fechadas');
  update membros set gestor_registro = 511 where registro = 501; perform ok(st(como(501, 'progresso_ver(511, ''1m'')')) = 'ok', 'um laço na cadeia não prende a consulta'); update membros set gestor_registro = 4 where registro = 501;

  raise notice 'As contas';
  insert into presencas (registro, registrado_em, origem) select 511, ha(d), 'folha' from unnest(array[1, 2, 8, 9, 15, 100, 101]) d; insert into presencas (registro, registrado_em, origem) values (511, ha(1, '19:00'), 'folha');
  r := como(511, 'progresso_ver(null, ''1m'')'); j := r -> 'laboratorio';
  perform ok((j -> 'agora' ->> 'dias')::integer = 5 and (j -> 'antes' ->> 'dias')::integer = 0, 'cinco dias no mês, e dois check-ins no mesmo dia contam um');
  perform ok((r -> 'horas' ->> 14)::integer = 5 and (r -> 'horas' ->> 19)::integer = 1 and jsonb_array_length(r -> 'horas') = 24, 'a hora mais frequente é 14h');
  perform ok((r ->> 'sequencia_atual')::integer >= 2 and (r -> 'calendario' -> (acomp_hoje() - 1)::text ->> 'n')::integer = 2, 'sequência de semanas e calendário');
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

  raise notice 'O dia, cruzado com a agenda';
  delete from evento_participantes; delete from eventos where id not in (select evento_id from reunioes_gerais where evento_id is not null);
  insert into espacos (nome, labbio) values ('Sala do LABBIO', true) returning id into x;
  insert into eventos (titulo, data, hora_inicio, hora_fim, espaco_id, owner_registro, visibilidade) values ('Coleta de sinais', acomp_hoje() - 1, '14:30', '16:00', x, 512, 'convidados') returning id into c;
  insert into evento_participantes (evento_id, registro, resposta) values (c, 511, 'vou');
  r := como(511, format('progresso_dia(null, %L)', acomp_hoje() - 1));
  perform ok(jsonb_array_length(r -> 'checkins') = 2 and (r -> 'checkins' -> 0 ->> 'reservado')::boolean and r -> 'checkins' -> 0 ->> 'compromisso' = 'Coleta de sinais' and not (r -> 'checkins' -> 1 ->> 'reservado')::boolean and r -> 'checkins' -> 1 -> 'compromisso' = 'null', 'às 14h10 havia compromisso às 14h30: reservado; às 19h, espontâneo');
  perform ok(r -> 'checkins' -> 0 ->> 'origem' = 'folha' and (r -> 'agenda' -> 0 ->> 'checkin')::boolean and r -> 'agenda' -> 0 ->> 'sala' = 'Sala do LABBIO', 'com a forma, a sala e a presença no compromisso');
  r := como(501, format('progresso_dia(511, %L)', acomp_hoje() - 1)); perform ok(st(r) = 'ok' and (r -> 'checkins' -> 0 ->> 'reservado')::boolean and r -> 'checkins' -> 0 -> 'compromisso' = 'null' and r -> 'agenda' -> 0 -> 'titulo' = 'null', 'o gestor sabe que estava reservado, sem o nome de um compromisso que não é dele');
  perform ok(st(como(512, format('progresso_dia(511, %L)', acomp_hoje() - 1))) = 'sem_permissao' and st(como(17, format('progresso_dia(511, %L)', acomp_hoje() - 1))) = 'ok' and st(como(511, format('progresso_dia(null, %L)', acomp_hoje() + 1))) = 'invalido', 'colega não abre, o Pessoal abre, e dia futuro não existe');
  insert into eventos (titulo, data, hora_inicio, hora_fim, espaco_id, owner_registro) values ('Ensaio', acomp_hoje() - 3, '10:00', '11:00', x, 511);
  update evento_participantes set resposta = 'nao' where evento_id = c; r := como(511, 'progresso_ver(null, ''1m'')');
  perform ok((r -> 'calendario' -> (acomp_hoje() - 3)::text ->> 'f')::integer = 1 and not (r -> 'calendario' -> (acomp_hoje() - 1)::text) ? 'r', 'compromisso no LABBIO sem check-in marca o dia; convite recusado não reserva');
  update evento_participantes set resposta = 'vou' where evento_id = c; r := como(511, 'progresso_ver(null, ''1m'')');
  perform ok((r -> 'calendario' -> (acomp_hoje() - 1)::text ->> 'r')::integer = 1 and (r -> 'laboratorio' -> 'agora' ->> 'checkins')::integer = 6 and (r -> 'laboratorio' -> 'agora' ->> 'reservados')::integer = 1, 'um reservado em seis');
  update eventos set espaco_id = null, local = null where id = c; perform ok((select count(evento_id) from progresso_checkins(511, acomp_hoje() - 1, acomp_hoje() - 1)) = 1, 'compromisso sem lugar informado reserva');
  update eventos set meet_url = 'https://meet.google.com/abc' where id = c; perform ok((select count(evento_id) from progresso_checkins(511, acomp_hoje() - 1, acomp_hoje() - 1)) = 0, 'só com link de vídeo, é online: não reserva');
  update eventos set local = 'Sala do labbio' where id = c; perform ok((select count(evento_id) from progresso_checkins(511, acomp_hoje() - 1, acomp_hoje() - 1)) = 1, 'com vídeo e no LABBIO, reserva');
  update eventos set local = 'Auditório 3' where id = c; perform ok((select count(evento_id) from progresso_checkins(511, acomp_hoje() - 1, acomp_hoje() - 1)) = 0, 'em outro lugar, não reserva');
  update presencas set origem = 'reuniao' where registro = 511 and registrado_em::date >= acomp_hoje() - 1; perform ok((select count(evento_id) from progresso_checkins(511, acomp_hoje() - 1, acomp_hoje() - 1)) = 1, 'o QR da reunião geral vale onde ela for');
  update presencas set origem = 'folha' where registro = 511 and origem = 'reuniao'; update eventos set espaco_id = x, local = null, meet_url = null where id = c;

  raise notice 'As metas';
  delete from progresso_equipe; j := como(511, 'progresso_ver(null, ''1m'')') -> 'indicadores';
  perform ok((select count(*) from jsonb_object_keys(j)) = 14 and j -> 'labio_semana' -> 'equipe' = 'null' and (j -> 'no_prazo' ->> 'valor')::numeric = 50 and j -> 'mudancas' ->> 'sentido' = 'menos', 'catorze indicadores, sem a marca da equipe enquanto ela não é calculada');
  insert into presencas (registro, registrado_em, origem) select m.registro, ha(d), 'folha' from (select registro from membros where membro_na_equipe(status) and registro <> 511 order by registro limit 6) m, generate_series(1, 20) d;
  t0 := clock_timestamp(); perform progresso_equipe_calcular(); raise notice 'metas da equipe: % ms', round(extract(epoch from clock_timestamp() - t0) * 1000);
  j := como(511, 'progresso_ver(null, ''1m'')') -> 'indicadores';
  perform ok((j -> 'labio_semana' ->> 'pessoas')::integer >= 5 and j -> 'labio_semana' ->> 'meta_de' = 'equipe' and (j -> 'labio_semana' ->> 'equipe') is not null, 'a presença se compara com os melhores 10%: ' || (j -> 'labio_semana' ->> 'equipe'));
  perform ok(j -> 'no_prazo' -> 'equipe' = 'null' and not exists (select 1 from progresso_equipe where pessoas < 5), 'com menos de cinco pessoas com leitura, não há marca');
  insert into presencas (registro, registrado_em, origem) select 511, ha(d), 'folha' from unnest(array[35, 36, 42, 43, 70, 71, 72, 73, 74, 400]) d; update atividades set criado_em = ha(230) where codigo = 'PRG-5'; insert into atividades (codigo, grupo_id, seq, titulo, status, responsavel, prazo, criado_em, concluida_em) values ('PRG-6', g, 9006, 'F', 'concluida', 511, null, ha(80), ha(40)), ('PRG-7', g, 9007, 'G', 'concluida', 511, null, ha(80), ha(41)), ('PRG-8', g, 9008, 'H', 'concluida', 511, null, ha(90), ha(70));
  insert into atividades (codigo, grupo_id, seq, titulo, status, responsavel, criado_em, concluida_em) select 'PRG-H' || d, g, 9100 + d, 'H', 'concluida', 511, ha(d + 5), ha(d) from unnest(array[105, 135, 165]) d;
  update membros set data_ingresso = acomp_hoje() - 400 where registro = 511; j := como(511, 'progresso_ver(null, ''1m'')') -> 'indicadores';
  perform ok(jsonb_array_length(j -> 'concluidas' -> 'serie') = 6 and (j -> 'concluidas' ->> 'antes')::numeric = 2 and j -> 'concluidas' ->> 'meta_de' = 'historico' and (j -> 'concluidas' ->> 'historico') is not null, 'o volume se compara com o histórico da pessoa: ' || (j -> 'concluidas' ->> 'historico'));
  update membros set data_ingresso = acomp_hoje() - 40 where registro = 511; perform ok(como(511, 'progresso_ver(null, ''1m'')') -> 'indicadores' -> 'concluidas' -> 'serie' = '[]', 'período anterior à entrada na equipe não conta');
  perform ok(como(511, 'progresso_equipe_calcular()') ->> 'codigo' = '42501' and escreve(511, 'select * from progresso_equipe') like 'permission denied%', 'a tabela das metas e o cálculo ficam fechados');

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
  delete from progresso_equipe; r := rotina_acessos(); perform ok(exists (select 1 from progresso_equipe), 'a rotina refaz as metas da equipe');
  r := rotina_acessos(); perform ok(not r::text like '%"erro"%' and r ? 'disciplina_rotina', 'a rotina passa por todas as partes: ' || left(r::text, 60));
  perform ok(exists (select 1 from jsonb_array_elements(como(511, 'caixa_minha()') -> 'itens') i where i ->> 'tipo' = 'pcm'), 'a PCM aparece na caixa de entrada da Célia');
  perform disciplina_pontuar('advertencia', 'a', 511, now(), 'Um fato qualquer', 31); perform disciplina_pontuar('advertencia', 'b', 511, now(), 'Outro fato qualquer', 31);
  perform ok(exists (select 1 from jsonb_array_elements(como(511, 'caixa_minha()') -> 'itens') i where i ->> 'tipo' = 'ocorrencia' and i ->> 'verbo' = 'Responder'), 'e a defesa do processo também');
  perform ok(not exists (select 1 from jsonb_array_elements(como(512, 'caixa_minha()') -> 'itens') i where i ->> 'tipo' = 'ocorrencia'), 'a de mais ninguém');
  t0 := clock_timestamp(); for x in 1..10 loop perform como(511, 'progresso_ver(null, ''ano'')'); end loop; raise notice 'progresso: % ms', round(extract(epoch from clock_timestamp() - t0) * 100);
  t0 := clock_timestamp(); for x in 1..10 loop perform como(17, 'caixa_minha()'); end loop; raise notice 'caixa: % ms', round(extract(epoch from clock_timestamp() - t0) * 100);
end $$;
