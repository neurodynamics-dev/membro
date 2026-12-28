-- Teste da 3.1.1: o ano, as datas de uma vez, a apresentação e as respostas.
\ir 3.1.0_gente.sql
do $$
declare r jsonb; n bigint; v uuid; y integer := extract(year from acomp_hoje())::integer + 1; e uuid; h date := acomp_hoje();
  itens jsonb := (select jsonb_agg(jsonb_build_object('data', make_date(y, m, 13), 'titulo', 'Reunião geral ' || m)) from unnest(array[2, 3, 4, 5, 6, 8, 9, 10, 11, 12]) m);
begin
  raise notice 'As datas do ano';
  delete from reunioes_gerais; delete from eventos where titulo ~* 'geral' or tipo = 'Reunião geral';
  perform ok(st(como(511, format('reunioes_marcar(%L)', jsonb_build_object('itens', itens, 'hora_inicio', '10:00', 'hora_fim', '12:00')))) = 'sem_permissao', 'membro não marca o ano');
  perform ok(st(como(541, format('reunioes_marcar(%L)', jsonb_build_object('itens', '[]'::jsonb, 'hora_inicio', '10:00', 'hora_fim', '12:00')))) = 'invalido', 'sem data nenhuma, recusa');
  r := como(541, format('reunioes_marcar(%L)', jsonb_build_object('itens', itens || jsonb_build_object('data', make_date(y, 2, 13), 'titulo', 'x'), 'hora_inicio', '10:00', 'hora_fim', '12:00')));
  perform ok(st(r) = 'duplicado' and r ->> 'data' = make_date(y, 2, 13)::text and not exists (select 1 from reunioes_gerais), 'uma data repetida desfaz todas e diz qual foi ' || r::text);
  r := como(541, format('reunioes_marcar(%L)', jsonb_build_object('itens', itens, 'hora_inicio', '10:00', 'hora_fim', '12:00', 'no_labbio', false, 'local', 'Auditório 3')));
  perform ok(st(r) = 'ok' and (r ->> 'criadas')::integer = 10 and (select count(*) from reunioes_gerais where estado = 'prevista' and local = 'Auditório 3') = 10, 'as dez entram previstas ' || r::text);
  raise notice 'A leitura por ano';
  r := como(511, 'reunioes_inicio(0)'); perform ok((r ->> 'ano')::integer = y and jsonb_array_length(r -> 'reunioes') = 10, 'sem escolher, abre no ano da próxima reunião');
  perform ok(r -> 'anos' @> to_jsonb(array[y, y - 1]) and (r ->> 'gere')::boolean = false and not (r -> 'reunioes' -> 0) ? 'presentes', 'com os anos para escolher; a presença dos outros é de quem marca');
  r := como(511, format('reunioes_inicio(%s)', y - 1)); perform ok(jsonb_array_length(r -> 'reunioes') = 0, 'outro ano, outras reuniões');
  perform ok(not (como(511, 'reunioes_inicio()')) ? 'ano' and jsonb_array_length(como(511, 'reunioes_inicio()') -> 'reunioes') = 10, 'sem ano, a leitura antiga continua');
  select id into v from reunioes_gerais where extract(month from data) = 3;
  perform ok(st(como(541, format('reuniao_acao(%L)', jsonb_build_object('id', v, 'acao', 'cancelar')))) = 'ok', 'a de março é cancelada');
  r := como(511, format('reunioes_inicio(%s)', y)); perform ok(exists (select 1 from jsonb_array_elements(r -> 'reunioes') x where x ->> 'estado' = 'cancelada'), 'e todos veem que foi cancelada');
  perform ok(jsonb_array_length(como(511, 'reunioes_inicio()') -> 'reunioes') = 9, 'na leitura antiga, a cancelada segue só para quem marca');

  raise notice 'A apresentação, a pauta e a ata';
  select id into v from reunioes_gerais where extract(month from data) = 2;
  perform ok(st(como(511, format('reuniao_material(%L)', jsonb_build_object('id', v, 'pauta', 'x')))) = 'sem_permissao', 'membro não muda a apresentação');
  perform ok(st(como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'apresentacao_url', 'http://canva.com/x')))) = 'invalido', 'só endereço com https');
  perform ok(st(como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'apresentacao_url', 'https://canva.com/a b')))) = 'invalido' and st(como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'ata_url', 'javascript:alert(1)')))) = 'invalido', 'espaço e script não passam');
  r := como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'apresentacao_url', 'https://www.canva.com/design/DAF123/abc/view?utm=1'))); perform ok(st(r) = 'invalido' and r ->> 'motivo' ~ 'edição', 'o link do Canva que só permite ver é recusado antes da reunião');
  perform ok(st(como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'apresentacao_url', ' https://www.canva.com/design/DAF123/abc/edit ', 'pauta', 'Abertura do ano')))) = 'ok', 'o de edição entra');
  perform ok(st(como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'ata_url', 'https://docs.google.com/document/d/1')))) = 'ok', 'a ata entra');
  perform ok((select (apresentacao_url, pauta, ata_url) = ('https://www.canva.com/design/DAF123/abc/edit', 'Abertura do ano', 'https://docs.google.com/document/d/1') from reunioes_gerais where id = v), 'mudar a ata não apaga o resto');
  perform ok(st(como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'pauta', '')))) = 'ok', 'a pauta vazia é aceita');
  perform ok((select pauta is null and ata_url is not null from reunioes_gerais where id = v), 'e um campo vazio sai');
  perform ok(st(como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'observacoes', '  Confraternização logo após, no CEU  ')))) = 'ok', 'as observações entram');
  perform ok((select observacoes = 'Confraternização logo após, no CEU' and ata_url is not null from reunioes_gerais where id = v), 'sem espaço sobrando e sem mexer no resto');
  r := como(511, format('reunioes_inicio(%s)', y)); perform ok(exists (select 1 from jsonb_array_elements(r -> 'reunioes') x where x ->> 'observacoes' ~ 'CEU'), 'e todos leem');
  r := como(511, format('reunioes_inicio(%s)', y)); perform ok(exists (select 1 from jsonb_array_elements(r -> 'reunioes') x where x ->> 'apresentacao_url' like '%/edit' and x -> 'respostas' = 'null'::jsonb), 'todos abrem a apresentação; sem convite, sem respostas');
  update reunioes_gerais set data = h - 3, estado = 'realizada' where id = v;
  perform ok(st(como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'apresentacao_url', 'https://www.canva.com/design/DAF123/abc/view')))) = 'ok', 'depois da reunião, o link pode ser só para ver');

  raise notice 'As respostas do convite e o que veio da agenda';
  insert into eventos (titulo, tipo, data, hora_inicio, hora_fim, owner_registro, visibilidade) values ('Reunião Geral', 'Reunião geral', h - 40, '10:00', '12:00', 541, 'equipe') returning id into e;
  insert into evento_participantes (evento_id, registro, resposta) values (e, 511, 'vou'), (e, 551, 'nao'), (e, 42, 'pendente');
  insert into eventos (titulo, tipo, data, hora_inicio, hora_fim, owner_registro, visibilidade) values ('Reunião Geral', 'Evento', h - 40, '10:00', '12:00', 541, 'equipe'), ('Reunião Geral LabBio', 'Outro', h - 41, '10:00', '12:00', 541, 'equipe'), ('PATOLOGIA GERAL', 'Evento', h - 42, '10:00', '12:00', 541, 'equipe');
  r := como(511, format('reunioes_inicio(%s)', extract(year from h - 40)));
  perform ok(jsonb_array_length(r -> 'da_agenda') = 1 and r -> 'da_agenda' -> 0 -> 'respostas' = '{"vou":1,"talvez":0,"nao":1,"pendente":1}'::jsonb and r -> 'da_agenda' -> 0 ->> 'resposta' = 'vou', 'a da agenda aparece uma vez, com as respostas ' || (r -> 'da_agenda')::text);
  update reunioes_gerais set evento_id = e where id = v; select count(*) into n from notificacoes;
  perform ok(st(como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'observacoes', 'Coffee break às 11h')))) = 'ok', 'as observações de uma reunião com convite entram');
  perform ok((select pauta like E'Coffee break às 11h\n\nA presença é pelo QR%' from eventos where id = e) and (select count(*) from notificacoes) = n, 'as observações mudam o texto do convite, sem avisar de novo');
  perform como(541, format('reuniao_material(%L)', jsonb_build_object('id', v, 'pauta', 'Outra'))); perform ok((select observacoes = 'Coffee break às 11h' from reunioes_gerais where id = v), 'salvar a pauta não apaga as observações');
  r := como(511, format('reunioes_inicio(%s)', extract(year from h - 40))); perform ok(jsonb_array_length(r -> 'da_agenda') = 0 or r -> 'da_agenda' -> 0 ->> 'evento_id' <> e::text, 'ligada a uma reunião, sai da lista da agenda');
  perform ok(not has_function_privilege('anon', 'public.reunioes_inicio(integer)', 'execute') and not has_function_privilege('authenticated', 'public.reunioes_da_agenda()', 'execute') and not has_function_privilege('authenticated', 'public.reuniao_respostas(uuid)', 'execute'), 'as de dentro não abrem para fora');
end $$;
