-- ============================================================
-- Banco de demonstração da 3.1.0: as mesmas pessoas do portal falso dos
-- testes de navegador (testes/stub-acessos.js), com três rodadas da PCM, a
-- PERMA, reuniões gerais, ocorrências e um processo. Tudo inventado.
--   createdb -T <modelo com a 3.1.0> demo; psql -d demo -f db/testes/3.1.0_demo.sql
-- Quem serve ao navegador é db/testes/ponte-banco.mjs.
-- ============================================================
\ir 3.0.0_gente.sql
set client_min_messages = warning;
do $$
declare p uuid;
begin
  update membros set status = 'Egresso', gestor_registro = null, grupos = '{}' where true;
  update grupos set regra = null, pai_id = null where true;
  insert into grupos (nome, prefixo) select * from (values ('Órtese','ORT'), ('Sinais','SIN'), ('Depto de Pessoal','DEP'), ('Gerência','GER'), ('NRO_LEADERSHIP','LEA'), ('NRO_MANAGERS','MAN'), ('NRO_PROJECTS','PRJ'), ('NRO_PROJECT_NEBULA','NEB'), ('Firmware','FIR'), ('NRO_PMO','PMO'), ('Comunicação','COM'), ('NRO_TRAINEE','TRN'), ('NRO_RELAC','REL')) v(n, p) where not exists (select 1 from grupos g where g.nome = v.n or g.prefixo = v.p);
  insert into grupo_papeis (grupo_id, papel) select id, 'pessoal' from grupos where chave = 'pessoal' on conflict do nothing;
  insert into membros (registro, nome, cargo, departamento, status, grupos, data_ingresso) values
    (4, 'Ana Figueiredo', 'Gerente de projeto', 'Engenharia', 'Ativo', '{"Órtese","Gestão"}', '2024-03-01'),
    (11, 'Bruno Tavares', 'Pesquisador', 'Pesquisa', 'Ativo', '{"Sinais","NRO_PROJECT_NEBULA"}', '2025-02-03'),
    (17, 'Carla Mendonça', 'Desenvolvedora', 'Engenharia', 'Em pausa / avaliação', '{"Firmware","NRO_MANAGERS"}', '2025-02-03'),
    (23, 'Diego Prado', 'Designer', 'Comunicação', 'Desligado', '{"Marca"}', '2025-02-03'),
    (12, 'Fábio Lins', 'Pesquisador', 'Pesquisa', 'Ativo', '{"Sinais"}', '2025-03-10'),
    (13, 'Helena Vaz', 'Coordenadora de comunicação', 'Comunicação', 'Ativo', '{"Comunicação","NRO_MANAGERS"}', '2023-08-01'),
    (14, 'Otávio Reis', 'Engenheiro de software', 'Engenharia', 'Ativo', '{"Órtese"}', '2026-02-21'),
    (15, 'Marina Couto', 'Designer', 'Comunicação', 'Ativo', '{"Comunicação"}', '2026-05-14'),
    (16, 'Tomás Arantes', 'Pesquisador', 'Pesquisa', 'Ativo', '{"Sinais","NRO_PROJECT_NEBULA"}', '2025-03-10'),
    (18, 'Paula Siqueira', 'Relações institucionais', 'Relações', 'Ativo', '{"NRO_RELAC"}', '2025-03-10'),
    (19, 'Vitor Nunes', 'Engenheiro eletricista', 'Engenharia', 'Ativo', '{"Órtese"}', '2025-03-10'),
    (20, 'Joana Barros', 'Analista de projetos', 'PMO', 'Ativo', '{"NRO_PMO"}', '2026-05-16'),
    (21, 'Gabi Rocha', 'Analista de pessoal', 'Pessoal', 'Ativo', '{"Depto de Pessoal"}', '2025-03-10'),
    (22, 'Iara Souza', 'Analista de projetos', 'PMO', 'Ativo', '{"NRO_PMO"}', '2025-03-10'),
    (24, 'Samuel Teles', 'Analista de pessoal', 'Pessoal', 'Ativo', '{"Depto de Pessoal"}', '2025-03-10'),
    (25, 'Luna Cardoso', 'Redatora', 'Comunicação', 'Ativo', '{"Comunicação"}', '2025-03-10'),
    (26, 'Henrique Sales', 'Pesquisador', 'Pesquisa', 'Ativo', '{"Sinais"}', '2026-09-14'),
    (27, 'Nina Fontes', 'Desenvolvedora', 'Engenharia', 'Ativo', '{"Firmware"}', '2025-03-10'),
    (28, 'Igor Bastos', 'Técnico de bancada', 'Engenharia', 'Ativo', '{"Órtese"}', '2026-09-16'),
    (31, 'Elisa Nogueira', 'Trainee de firmware', 'Engenharia', 'Ativo', '{"Firmware"}', '2026-12-08'),
    (32, 'Rafael Moura', 'Trainee', 'Pesquisa', 'Ativo', '{"Sinais","NRO_TRAINEE"}', '2026-12-25'),
    (33, 'Renata Prates', 'Engenheira de hardware', 'Engenharia', 'Ativo', '{"Órtese"}', '2025-03-10'),
    (34, 'Clara Azevedo', 'Pesquisadora', 'Pesquisa', 'Egresso', '{"Sinais"}', '2025-03-10'),
    (35, 'Davi Lopes', 'Consultor de regulação', 'Relações', 'Sob demanda', '{"NRO_RELAC"}', '2025-03-10'),
    (36, 'Teresa Campos', 'Trainee', 'Comunicação', 'Ativo', '{"Comunicação","NRO_TRAINEE"}', '2027-01-01')
  on conflict (registro) do update set nome = excluded.nome, cargo = excluded.cargo, departamento = excluded.departamento, status = excluded.status, grupos = excluded.grupos, data_ingresso = excluded.data_ingresso;
  update membros m set gestor_registro = v.g from (values (11,4), (17,4), (23,4), (12,11), (13,4), (14,17), (15,13), (16,11), (18,4), (19,17), (20,22), (21,4), (22,4), (24,21), (25,13), (26,11), (27,17), (28,17), (31,11), (32,11), (33,17), (34,11), (35,18), (36,13)) v(r, g) where m.registro = v.r;
  update membros set grupos = array_append(grupos, 'NRO_GERAL') where membro_na_equipe(status);
  update membros set grupos = array_append(grupos, 'NRO_COORD_OFFICE') where registro in (13, 18, 22);
  update grupos set regra = '{"tipo":"todos","valores":[],"sai":true}' where nome = 'NRO_GERAL';
  delete from perfis where registro is not null; delete from auth.users where id in (select uid(registro) from membros);
  insert into auth.users (id, email, last_sign_in_at) select uid(registro), registro || '@nro.test', now() from membros where membro_na_equipe(status);
  insert into perfis (id, email, papel, registro, nome) select uid(registro), registro || '@nro.test', case when registro = 4 then 'admin' else 'leitura' end, registro, nome from membros where membro_na_equipe(status);
  delete from presencas; delete from soma_uso; delete from acomp_rodadas; delete from reunioes_gerais; delete from disciplina_processos; delete from disciplina_pontos; delete from notificacoes;
end $$;
create or replace function rnd(p text, a integer, b integer) returns integer language sql immutable as $$ select a + (('x' || substr(md5(p), 1, 7))::bit(28)::integer % (b - a + 1)) $$;
create or replace function rodada_passada(p_f text, p_titulo text, p_ref date, p_menos integer, p_reuniao uuid default null) returns void language plpgsql as $$
declare r uuid;
begin
  insert into acomp_rodadas (ferramenta, titulo, referencia, abre_em, prazo, fecha_em, estado, minimo, aberta_em, encerrada_em, reuniao_id) values (p_f, p_titulo, p_ref, acomp_ts(p_ref, '08:00'), acomp_ts(p_ref + 4, '23:59'), acomp_ts(p_ref + 9, '23:59'), 'encerrada', case p_f when 'pcm' then 3 else 10 end, acomp_ts(p_ref, '08:00'), acomp_ts(p_ref + 9, '23:59'), p_reuniao) returning id into r;
  insert into acomp_envios (rodada_id, registro, sobre, enviado_em, atrasado) select r, e.registro, e.sobre, case when rnd(p_ref || 'e' || e.registro, 1, 12) > 1 then p_ref + rnd(p_ref || e.registro::text, 0, 5) end, rnd(p_ref || e.registro::text, 0, 5) = 5 from acomp_elegiveis(p_f) e;
  insert into acomp_respostas (rodada_id, sobre, respostas)
    select r, e.sobre, (select jsonb_object_agg(q.chave, (case p_f when 'pcm' then least(5, greatest(1, rnd(e.registro || q.chave || p_ref, 3, 5) - (e.sobre = 17 and q.chave in ('orientacao', 'escuta'))::integer - (q.chave = 'reuniao_tempo')::integer - p_menos * rnd(e.registro || q.chave, 0, 1)))
         else case when q.dimensao in ('N', 'Lon') then rnd(e.registro || q.chave || p_ref, 2, 6) else rnd(e.registro || q.chave || p_ref, 5, 9) end end)::text) from acomp_perguntas q where q.ferramenta = p_f and q.tipo = 'escala' and q.bloco in ('geral', 'equipe', case when e.sobre is not null then 'gestao' end, case when p_reuniao is not null then 'reuniao' end))
       || case when p_f = 'pcm' and rnd(e.registro || 'c' || p_ref, 1, 3) = 1 then jsonb_build_object('equipe_melhor', (array['Mais tempo juntos fora das entregas.', 'Saber em que os outros grupos trabalham.', 'Uma apresentação da equipe para quem acabou de entrar.'])[rnd(e.registro::text, 1, 3)])
           || case when e.sobre is not null then jsonb_build_object('gestao_ajuda', (array['Mais retorno sobre o que já foi entregue.', 'Combinar as prioridades no começo da semana.', 'Conversar sobre o próximo passo de cada um.'])[rnd(e.registro::text || 'm', 1, 3)]) else '{}'::jsonb end
           || case when p_reuniao is not null then jsonb_build_object('reuniao_mudar', (array['Pauta enviada na véspera.', 'Menos informes, mais demonstração.', 'Terminar no horário.'])[rnd(e.registro::text || 'r', 1, 3)]) else '{}'::jsonb end else '{}'::jsonb end
      from acomp_envios e where e.rodada_id = r and e.enviado_em is not null;
end $$;
-- uma reunião geral que já aconteceu, com a presença de quase todos
create or replace function reuniao_passada(p_titulo text, p_data date) returns uuid language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into eventos (titulo, data, hora_inicio, hora_fim, local, categoria, owner_registro, espaco_id) values (p_titulo, p_data, '14:00', '16:00', 'LABBIO', 'reuniao', 13, (select id from espacos where labbio order by id limit 1)) returning id into e;
  insert into reunioes_gerais (titulo, data, hora_inicio, hora_fim, local, no_labbio, estado, evento_id, apurada_em, criada_por) values (p_titulo, p_data, '14:00', '16:00', 'LABBIO', true, 'realizada', e, acomp_ts(p_data, '18:00'), 21) returning id into v;
  insert into evento_participantes (evento_id, registro, resposta) select e, registro, case when rnd(registro || p_titulo, 1, 9) > 1 then 'vou' else 'pendente' end from membros where membro_na_equipe(status) on conflict do nothing;
  insert into reuniao_presencas (reuniao_id, registro, como, em) select v, registro, 'qr', acomp_ts(p_data, '13:55') + make_interval(mins => rnd(registro::text || p_titulo, 0, 20)) from membros where membro_na_equipe(status) and rnd(registro || p_titulo, 1, 9) > 1;
  insert into presencas (registro, registrado_em, origem) select registro, em, 'reuniao' from reuniao_presencas where reuniao_id = v;
  return v;
end $$;
do $$
declare h date := acomp_hoje(); s date := acomp_segunda(acomp_hoje()); r jsonb; v uuid; v2 uuid; x integer; d integer; e uuid; k record;
begin
  update acomp_ferramentas set ativa = true;
  perform rodada_passada('pcm', 'Setembro de 2026', s - 91, 1, reuniao_passada('Reunião geral de setembro', s - 93)); perform rodada_passada('pcm', 'Outubro de 2026', s - 56, 1, reuniao_passada('Reunião geral de outubro', s - 58)); perform rodada_passada('pcm', 'Novembro de 2026', s - 28, 0, reuniao_passada('Reunião geral de novembro', s - 30));
  perform rodada_passada('perma', '2025/2', s - 340, 1); perform rodada_passada('perma', '2026/1', s - 150, 0);
  -- a PCM do mês, aberta ontem, com parte da equipe em dia
  r := como(21, format('acomp_rodada_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'titulo', 'Dezembro de 2026', 'referencia', h, 'abre_em', now() - interval '1 minute', 'prazo', acomp_ts(h + 4, '23:59')))); perform acomp_rodadas_rotina();
  update acomp_envios set enviado_em = h where rodada_id = (select id from acomp_rodadas where titulo = 'Dezembro de 2026') and registro in (13, 15, 19, 22, 25, 33);
  perform como(21, format('acomp_excecao_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'referencia', (select id from acomp_rodadas where titulo = 'Dezembro de 2026'), 'registros', '[16]'::jsonb, 'tipo', 'prazo', 'prazo', acomp_ts(h + 6, '18:00'), 'motivo', 'Viagem de campo')));
  perform como(21, format('acomp_rodada_salvar(%L)', jsonb_build_object('ferramenta', 'perma', 'titulo', '2026/2', 'referencia', h + 20, 'abre_em', acomp_ts(h + 20, '08:00'), 'prazo', acomp_ts(h + 24, '23:59'))));
  -- as reuniões gerais
  r := como(21, format('reuniao_salvar(%L)', jsonb_build_object('titulo', 'Reunião geral de janeiro', 'data', h + 20, 'hora_inicio', '14:00', 'hora_fim', '16:00', 'local', 'Auditório 3', 'no_labbio', false)));
  r := como(21, format('reuniao_salvar(%L)', jsonb_build_object('titulo', 'Reunião geral de dezembro', 'data', h + 15, 'hora_inicio', '14:00', 'hora_fim', '16:00', 'local', 'LABBIO', 'no_labbio', true))); v := (r ->> 'id')::uuid;
  perform como(21, format('reuniao_acao(%L)', jsonb_build_object('id', v, 'acao', 'confirmar')));
  update reunioes_gerais set data = h - 5, estado = 'realizada', apurada_em = now() - interval '5 days', pedidos_em = now() - interval '5 days' where id = v; update eventos set data = h - 5 where id = (select evento_id from reunioes_gerais where id = v);
  update acomp_rodadas set reuniao_id = v where titulo = 'Dezembro de 2026';
  insert into reuniao_presencas (reuniao_id, registro, como, em) select v, registro, 'qr', acomp_ts(h - 5, '14:03') + make_interval(mins => rnd(registro::text, 0, 18)) from evento_participantes where evento_id = (select evento_id from reunioes_gerais where id = v) and registro not in (12, 28, 31, 20);
  update reunioes_gerais set apresentacao_url = 'https://www.canva.com/design/DAFdemo/abcdef/edit', pauta = E'Resultados do ano por projeto\nPrestação de contas\nCalendário de 2027', observacoes = 'Coffee break às 15h30, organizado por Helena Vaz.', ata_url = 'https://docs.google.com/document/d/demo/edit' where id = v;
  update evento_participantes set resposta = case when registro in (12, 28) then 'pendente' when registro in (20, 31) then 'nao' when registro in (15, 33) then 'talvez' else 'vou' end where evento_id = (select evento_id from reunioes_gerais where id = v);
  insert into reuniao_faltas (reuniao_id, registro, estado, texto, enviada_em, prazo, decidir_ate) values (v, 12, 'pedida', null, null, acomp_ts(h + 2, '23:59'), null), (v, 31, 'enviada', 'Prova final de Circuitos no mesmo horário, com comprovante da secretaria.', now() - interval '1 day', acomp_ts(h + 2, '23:59'), now() + interval '4 days'),
    (v, 20, 'aceita', 'Consulta médica marcada antes da confirmação.', now() - interval '3 days', acomp_ts(h + 2, '23:59'), now() + interval '2 days'), (v, 28, 'recusada', 'Esqueci.', now() - interval '3 days', acomp_ts(h + 2, '23:59'), now() + interval '2 days');
  r := como(21, format('reuniao_salvar(%L)', jsonb_build_object('titulo', 'Reunião geral extraordinária', 'data', h + 14, 'hora_inicio', '10:00', 'hora_fim', '11:30', 'local', 'LABBIO', 'no_labbio', true))); v2 := (r ->> 'id')::uuid;
  perform como(21, format('reuniao_acao(%L)', jsonb_build_object('id', v2, 'acao', 'confirmar')));
  -- ocorrências e processos
  perform disciplina_pontuar('advertencia', 'd1', 19, now() - interval '20 days', 'Uso da bancada de solda sem os óculos de proteção, já orientado antes.', 21);
  perform disciplina_pontuar('sinalizacao', 'd2', 28, now() - interval '30 days', 'Três semanas sem entregar o relatório da bancada, já conversado.', 17); perform disciplina_pontuar('falta_reuniao', 'd3', 28, now() - interval '5 days', 'Falta à reunião geral de dezembro.', 21);
  perform disciplina_pontuar('sinalizacao', 'd4', 16, now() - interval '40 days', 'Dados do ensaio de março entregues sem o registro combinado.', 11); perform disciplina_pontuar('sinalizacao', 'd5', 16, now() - interval '9 days', 'Coleta de EMG remarcada duas vezes sem avisar a equipe.', 11);
  update disciplina_processos set estado = 'decisao', aberto_em = now() - interval '9 days', defesa = 'Os dados estavam no meu computador e subi no dia seguinte. A coleta foi remarcada porque o voluntário pediu.', defesa_em = now() - interval '4 days', decidir_ate = now() + interval '3 days' where registro = 16;
  perform disciplina_pontuar('advertencia', 'd6', 12, now() - interval '3 days', 'Amostras deixadas fora do refrigerador depois do ensaio.', 21);
  -- a vida do Fábio, para o Progresso, e o bastante dos outros para haver com o que comparar
  for d in 0..200 loop
    if extract(isodow from h - d) < 6 and rnd('f' || d, 1, 10) <= 7 then insert into presencas (registro, registrado_em, origem) values (12, acomp_ts(h - d, '09:00') + make_interval(mins => rnd('fh' || d, 0, 380)), case when rnd('fo' || d, 1, 4) = 1 then 'quiosque' else 'folha' end);
      if rnd('f2' || d, 1, 4) = 1 then insert into presencas (registro, registrado_em, origem) values (12, acomp_ts(h - d, '16:30') + make_interval(mins => rnd('fi' || d, 0, 90)), 'quiosque'); end if; end if;
    for k in select registro as r from membros where membro_na_equipe(status) and registro not in (12, 32, 36) loop
      if extract(isodow from h - d) < 6 and rnd(k.r || 'x' || d, 1, 100) <= rnd(k.r::text, 15, 85) then insert into presencas (registro, registrado_em, origem) values (k.r, acomp_ts(h - d, '08:30') + make_interval(mins => rnd(k.r || 'y' || d, 0, 480)), 'folha'); end if;
      if rnd(k.r || 's' || d, 1, 100) <= rnd(k.r || 'w', 10, 70) then insert into soma_uso (sessao, registro, inicio, ultimo, telas) values (gen_random_uuid(), k.r, acomp_ts(h - d, '08:30'), acomp_ts(h - d, '08:30') + make_interval(mins => rnd(k.r || 'm' || d, 2, 25)), rnd(k.r || 't' || d, 1, 14)); end if;
    end loop;
    if rnd('s' || d, 1, 10) <= 6 then insert into soma_uso (sessao, registro, inicio, ultimo, telas) values (gen_random_uuid(), 12, acomp_ts(h - d, '08:30'), acomp_ts(h - d, '08:30') + make_interval(mins => rnd('m' || d, 2, 25)), rnd('t' || d, 1, 14)); end if;
    if rnd('g' || d, 1, 10) <= 4 then insert into github_eventos (chave, conta, tipo, repo, em) select 'g' || d || '-' || n, 'fabiolins', (array['commit', 'commit', 'commit', 'pr_aberto', 'pr_mesclado', 'revisao'])[rnd('k' || d || n, 1, 6)], (array['nro/ortese-controle', 'nro/sinais-emg', 'nro/docs'])[rnd('r' || d || n, 1, 3)], acomp_ts(h - d, '17:00') from generate_series(1, rnd('q' || d, 1, 5)) n on conflict do nothing; end if;
  end loop;
  -- compromissos: ensaio às terças no LABBIO, conversa do grupo às quintas
  for d in 1..200 loop
    continue when extract(isodow from h - d) not in (2, 4);
    insert into eventos (titulo, data, hora_inicio, hora_fim, local, espaco_id, owner_registro, visibilidade) values (case extract(isodow from h - d) when 2 then 'Ensaio de EMG' else 'Conversa do grupo Sinais' end, h - d, case extract(isodow from h - d) when 2 then time '09:00' else time '11:00' end, case extract(isodow from h - d) when 2 then time '12:30' else time '11:45' end,
      case extract(isodow from h - d) when 4 then 'Google Meet' end, case extract(isodow from h - d) when 2 then (select id from espacos where labbio order by id limit 1) end, 11, 'convidados') returning id into e;
    insert into evento_participantes (evento_id, registro, resposta, respondido_em) select e, z, case rnd(z || 'v' || d, 1, 8) when 1 then 'pendente' when 2 then 'talvez' when 3 then 'nao' else 'vou' end, now() - make_interval(days => d + 2) from unnest(array[12, 16, 26, 31, 14, 19, 27]) z;
  end loop;
  insert into contas_externas (registro, provedor, identificador) values (12, 'github', 'fabiolins') on conflict do nothing;
  for d in 1..34 loop
    insert into atividades (codigo, grupo_id, seq, titulo, status, responsavel, prazo, criado_em, concluida_em) values ('DEM-' || d, (select id from grupos where nome = 'Sinais'), 8000 + d, 'Atividade ' || d, case when d <= 26 then 'concluida' when d <= 29 then 'fazendo' when d = 30 then 'revisao' else 'a_fazer' end, 12, h - d * 5 + rnd('p' || d, 2, 12) + case when d > 26 then d * 5 - 3 else 0 end, now() - make_interval(days => d * 5 + 4), case when d <= 26 then now() - make_interval(days => greatest(0, d * 5 - rnd('c' || d, 0, 9))) end);
  end loop;
  insert into reporte_ciclos (semana, prazo, abre_em, reuniao_em) select w, acomp_ts(w + 4, '23:59'), acomp_ts(w, '08:00'), acomp_ts(w + 7, '16:00') from generate_series(s - 84, s - 7, interval '7 days') g(t) cross join lateral (select t::date as w) q on conflict (semana) do nothing;
  insert into reportes (ciclo_id, autor, modelo, enviado_em) select id, 11, 'lider', prazo - interval '8 hours' from reporte_ciclos where semana between s - 84 and s - 7 on conflict do nothing;
  insert into membro_reporte_avaliacoes (registro, ciclo_id, reporte_id, autor, origem, entregas, assiduidade) select 12, c.id, q.id, 11, 'direto', case when rnd('en' || c.id, 1, 8) = 1 then 'INSUFICIENTE' else 'SUFICIENTE' end, 'SUFICIENTE' from reporte_ciclos c join reportes q on q.ciclo_id = c.id and q.autor = 11 on conflict do nothing;
  -- as atividades dos outros, para os melhores 10%
  insert into atividades (codigo, grupo_id, seq, titulo, status, responsavel, prazo, criado_em, concluida_em)
    select 'EQP-' || m.registro || '-' || n, (select id from grupos where nome = 'Sinais'), 9000 + m.registro * 40 + n, 'Atividade ' || n, 'concluida', m.registro, h - n * 9 + rnd(m.registro || 'a' || n, 0, 9), now() - make_interval(days => n * 9 + 12), now() - make_interval(days => n * 9 - 4 + rnd(m.registro || 'b' || n, 0, 4))
      from membros m cross join generate_series(1, 14) n where membro_na_equipe(m.status) and m.registro in (11, 14, 15, 16, 19, 22, 25, 26, 27, 33);
  perform progresso_equipe_calcular();
end $$;
