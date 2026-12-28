-- Teste da 3.1.1, parte 2: a tolerância nas sequências e a reunião prevista no calendário.
\ir 3.1.0_gente.sql
-- o dia útil k para trás (0 é hoje, se for útil), sem olhar o calendário
create or replace function du(k integer) returns date language sql as $$
  select dia from (select d::date as dia, row_number() over (order by d desc) - 1 as i from generate_series(acomp_hoje() - 90, acomp_hoje(), interval '1 day') d where extract(isodow from d) < 6) x where i = k $$;
create or replace function marca(p_reg integer, variadic p_k integer[]) returns void language sql as $$
  insert into presencas (registro, registrado_em) select p_reg, (du(k) + time '10:00') at time zone 'America/Sao_Paulo' from unnest(p_k) k $$;
create or replace function dia_marcado(p_tipo text, p_k integer) returns void language sql as $$
  insert into calendario_itens (titulo, tipo, data_inicio, data_fim) values ('Teste ' || p_tipo, p_tipo, du(p_k), du(p_k)) $$;
-- a sequência de agora e o recorde
create or replace function seq(p_reg integer) returns text language sql as $$
  select coalesce(max(tam) filter (where viva), 0) || '/' || coalesce(max(tam), 0) from checkin_sequencias(acomp_hoje() - 89, acomp_hoje(), p_reg) $$;
do $$
declare r jsonb; v uuid; h date := acomp_hoje(); s0 date := acomp_segunda(acomp_hoje()); d integer; n integer;
begin
  delete from presencas; delete from calendario_itens; delete from reunioes_gerais;
  raise notice 'Dias úteis seguidos';
  perform marca(511, 1, 2, 4, 5); perform marca(551, 1, 2, 3, 4, 5);
  perform ok(seq(511) = '2/2' and seq(551) = '5/5', 'sem nada no calendário, a falta quebra ' || seq(511) || ' ' || seq(551));
  perform dia_marcado('emenda', 3);
  perform ok(seq(511) = '4/4', 'perto de feriado, a falta não quebra ' || seq(511));
  perform ok(seq(551) = '5/5', 'e o check-in conta ' || seq(551));
  update calendario_itens set tipo = 'facultativo'; perform ok(seq(511) = '4/4' and seq(551) = '5/5', 'o ponto facultativo vale igual');
  update calendario_itens set tipo = 'feriado'; perform ok(seq(511) = '4/4' and seq(551) = '4/4', 'o feriado segue como antes: não conta nem quebra ' || seq(551));
  insert into calendario_itens (titulo, tipo, data_inicio, data_fim) values ('Mais', 'emenda', du(3), du(3)); perform ok(seq(551) = '4/4', 'feriado e emenda no mesmo dia: vale o feriado');
  delete from calendario_itens;
  foreach d in array array[0, 1] loop perform dia_marcado('ufmg', 3); perform dia_marcado('prazo', 3); end loop;
  insert into calendario_itens (titulo, tipo, data_inicio, data_fim, registro) values ('Só meu', 'feriado', du(3), du(3), 511);
  perform ok(seq(511) = '2/2', 'outro tipo de marco, ou o marco pessoal, não dá tolerância');
  delete from calendario_itens; delete from presencas;
  perform marca(511, 3, 4); perform ok(seq(511) = '0/2', 'parada, a sequência de agora é zero e o recorde fica ' || seq(511));
  perform dia_marcado('emenda', 1); perform dia_marcado('feriado', 2); perform dia_marcado('emenda', 0);
  perform ok(seq(511) = '2/2', 'só com dias de tolerância depois do último check-in, continua viva ' || seq(511));
  delete from calendario_itens; insert into calendario_itens (titulo, tipo, data_inicio, data_fim) values ('Emenda longa', 'emenda', h - 400, h + 30); delete from presencas;
  perform marca(511, 1, 20, 40); perform ok(seq(511) = '3/3', 'uma emenda que cobre o período todo não estoura ' || seq(511));
  delete from calendario_itens;

  raise notice 'O placar e o Progresso contam igual';
  delete from presencas; perform marca(511, 1, 2, 4, 5); perform dia_marcado('emenda', 3);
  r := como(511, 'labbio_placar(5)'); perform ok((r -> 'eu' ->> 'atual')::integer = 4 and (r -> 'eu' ->> 'recorde')::integer = 4, 'o placar ' || (r -> 'eu')::text);
  r := progresso_labio(511, h - 60, h); perform ok((r ->> 'dias_maior')::integer = 4, 'o Progresso ' || r::text);
  delete from calendario_itens; n := (como(511, 'labbio_placar(5)') ->> 'dias_uteis_mes')::integer;
  insert into calendario_itens (titulo, tipo, data_inicio, data_fim) values ('Mês', 'emenda', date_trunc('month', h), h); perform ok((como(511, 'labbio_placar(5)') ->> 'dias_uteis_mes')::integer = 0 and n > 0 or extract(day from h) < 4, 'os dias úteis do mês são os em que se espera a pessoa');
  delete from calendario_itens;

  raise notice 'Semanas seguidas';
  delete from presencas; insert into presencas (registro, registrado_em) select 511, (s0 - 7 * k + 2 + time '10:00') at time zone 'America/Sao_Paulo' from unnest(array[1, 2, 4, 5, 6]) k;
  perform ok((select max(tam) filter (where viva) || '/' || max(tam) from checkin_semanas(511, h - 200, h)) = '2/3', 'a semana sem check-in quebra');
  insert into calendario_itens (titulo, tipo, data_inicio, data_fim) values ('Véspera', 'emenda', s0 - 21 + 4, s0 - 21 + 4);
  perform ok((select max(tam) filter (where viva) || '/' || max(tam) from checkin_semanas(511, h - 200, h)) = '5/5', 'com um dia perto de feriado, não conta nem quebra');
  perform ok((como(511, 'progresso_ver(511)') ->> 'sequencia_atual')::integer = 5, 'o Progresso mostra a mesma');
  update calendario_itens set data_inicio = s0 - 21 + 5, data_fim = s0 - 21 + 6; perform ok((select max(tam) from checkin_semanas(511, h - 200, h)) = 3, 'só no fim de semana, não vale');
  delete from presencas where registro = 511; perform ok(not exists (select 1 from checkin_semanas(511, h - 200, h)) and (como(511, 'progresso_ver(511)') ->> 'sequencia_atual')::integer = 0, 'sem check-in nenhum, zero');

  raise notice 'A reunião prevista no calendário';
  delete from calendario_itens;
  r := como(541, format('reuniao_salvar(%L)', jsonb_build_object('titulo', 'Reunião geral de abertura', 'data', h + 60, 'hora_inicio', '10:00', 'hora_fim', '13:00'))); v := (r ->> 'id')::uuid;
  perform ok((select (titulo, tipo, data_inicio, observacao) = ('Reunião geral de abertura (prevista)', 'reuniao_geral', h + 60, 'Das 10:00 às 13:00, a confirmar.') from calendario_itens where chave = 'reuniao:' || v), 'criada, entra como prevista');
  perform ok(exists (select 1 from agenda_itens_para(511, false, h + 60, h + 60) where tipo = 'reuniao_geral'), 'e todos veem');
  perform como(541, format('reuniao_salvar(%L)', jsonb_build_object('id', v, 'data', h + 61))); perform ok((select count(*) = 1 and min(data_inicio) = h + 61 from calendario_itens), 'mudou a data, muda no calendário');
  r := como(541, format('reuniao_acao(%L)', jsonb_build_object('id', v, 'acao', 'confirmar'))); perform ok(st(r) = 'ok' and not exists (select 1 from calendario_itens) and exists (select 1 from eventos e join reunioes_gerais g on g.evento_id = e.id where g.id = v), 'confirmada, dá lugar ao evento ' || r::text);
  r := como(541, format('reuniao_salvar(%L)', jsonb_build_object('titulo', 'Outra', 'data', h + 90, 'hora_inicio', '10:00', 'hora_fim', '13:00'))); perform ok(exists (select 1 from calendario_itens), 'outra prevista entra');
  perform como(541, format('reuniao_acao(%L)', jsonb_build_object('id', r ->> 'id', 'acao', 'cancelar'))); perform ok(not exists (select 1 from calendario_itens), 'cancelada, sai');
  insert into reunioes_gerais (titulo, data, hora_inicio, hora_fim, estado) values ('Já feita', h - 5, '10:00', '12:00', 'realizada'); perform ok(not exists (select 1 from calendario_itens), 'a que já aconteceu não entra');
  insert into reunioes_gerais (titulo, data, hora_inicio, hora_fim) values ('Apagada', h + 95, '10:00', '12:00'); delete from reunioes_gerais where titulo = 'Apagada'; perform ok(not exists (select 1 from calendario_itens), 'apagada, sai');

  raise notice 'O que não se abre';
  perform ok(not has_function_privilege('authenticated', 'public.checkin_sequencias(date,date,integer)', 'execute') and not has_function_privilege('authenticated', 'public.checkin_semanas(integer,date,date)', 'execute') and not has_function_privilege('anon', 'public.calendario_folgas(date,date)', 'execute'), 'as funções de dentro ficam fechadas');
  perform ok(has_function_privilege('authenticated', 'public.labbio_placar(integer)', 'execute') and not has_function_privilege('anon', 'public.agenda_itens_para(integer,boolean,date,date)', 'execute'), 'e as de antes seguem como estavam');
end $$;
