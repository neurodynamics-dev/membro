\set ON_ERROR_STOP on
-- Teste da 3.2.0, parte 3: a justificativa pelo conector. Rode com db/testes/3.2.0_rodar.sh, depois das partes 1 e 2.
do $$
declare a integer; b integer; r jsonb; hoje date := (now() at time zone 'America/Sao_Paulo')::date; prox uuid; livre uuid; pas uuid; venc uuid; velha uuid; MUSE constant text := '11111111-1111-1111-1111-111111111111';
begin
  select min(registro), max(registro) into a, b from membros where status = 'Ativo';
  insert into reunioes_gerais (titulo, data, hora_inicio, hora_fim, estado, conta_falta) values ('Reunião geral', hoje + 5, '14:00', '15:00', 'confirmada', true) returning id into prox;
  insert into reunioes_gerais (titulo, data, hora_inicio, hora_fim, estado, conta_falta) values ('Sem contar falta', hoje + 9, '14:00', '15:00', 'confirmada', false) returning id into livre;
  insert into reunioes_gerais (titulo, data, hora_inicio, hora_fim, estado, conta_falta) values ('Passada', hoje - 5, '14:00', '15:00', 'realizada', true) returning id into pas;
  insert into reunioes_gerais (titulo, data, hora_inicio, hora_fim, estado, conta_falta) values ('Vencida', hoje - 20, '14:00', '15:00', 'realizada', true) returning id into venc;
  insert into reunioes_gerais (titulo, data, hora_inicio, hora_fim, estado, conta_falta) values ('Velha', hoje - 200, '14:00', '15:00', 'realizada', true) returning id into velha;
  insert into reuniao_faltas (reuniao_id, registro, estado, prazo) values (pas, a, 'pedida', now() + interval '1 day'), (venc, a, 'pedida', now() - interval '1 day');
  insert into reuniao_faltas (reuniao_id, registro, estado, texto) values (pas, b, 'enviada', 'segredo de saúde');

  raise notice 'Justificativa pelo conector';
  perform eu(a, 'leitura', MUSE);
  r := reunioes_minhas();
  perform ok(jsonb_array_length(r -> 'reunioes') = 4 and r::text not like '%Velha%', 'as dos últimos 120 dias e as próximas');
  perform ok(r::text not like '%segredo%', 'nada da justificativa de outra pessoa');
  perform ok((select jsonb_agg(x ->> 'titulo' order by x ->> 'titulo') from jsonb_array_elements(r -> 'reunioes') x where (x ->> 'pode_justificar')::boolean) = '["Passada", "Reunião geral"]', 'diz quais aceitam justificativa');
  perform ok(reuniao_justificar(jsonb_build_object('id', pas, 'texto', 'curta')) ->> 'campo' = 'texto', 'texto curto, não');
  perform ok(reuniao_justificar(jsonb_build_object('id', pas, 'texto', 'Prova na faculdade no horário')) ->> 'status' = 'ok', 'a falta pedida é justificada');
  perform ok((select estado = 'enviada' and via_conector = 'Muse' from reuniao_faltas where reuniao_id = pas and registro = a), 'com o rastro do conector');
  perform ok((select texto from reuniao_faltas where reuniao_id = pas and registro = b) = 'segredo de saúde', 'a de outra pessoa não muda');
  perform ok(reuniao_justificar(jsonb_build_object('id', pas, 'texto', 'Prova na faculdade, de novo')) ->> 'status' = 'ja_enviado', 'uma vez só depois da reunião');
  perform ok(reuniao_justificar(jsonb_build_object('id', venc, 'texto', 'Prova na faculdade no horário')) ->> 'status' = 'encerrado', 'fora do prazo, não');
  perform ok(reuniao_justificar(jsonb_build_object('id', livre, 'texto', 'Prova na faculdade no horário')) ->> 'status' = 'dispensado', 'a que não conta falta dispensa');
  perform ok(reuniao_justificar(jsonb_build_object('id', prox, 'texto', 'Viagem marcada nesse dia')) ->> 'status' = 'ok', 'avisa antes da reunião');
  perform ok(reuniao_justificar(jsonb_build_object('id', prox, 'texto', 'Viagem marcada, volto dia 10')) ->> 'status' = 'ok', 'e corrige o texto antes dela');
  perform eu(b, 'leitura', MUSE);
  perform ok(reuniao_justificar(jsonb_build_object('id', venc, 'texto', 'Não faltei a esta reunião')) ->> 'status' = 'nao_encontrado', 'sem falta registrada, nada a justificar');
  perform set_config('teste.barrado', 'conta_bloqueada', false);
  perform ok(reunioes_minhas() ->> 'status' = 'conta_bloqueada' and reuniao_justificar(jsonb_build_object('id', prox, 'texto', 'Viagem marcada nesse dia')) ->> 'status' = 'conta_bloqueada', 'conta bloqueada não entra');
  perform set_config('teste.barrado', '', false);
  raise notice '3.2.0, parte 3: todas as asserções passaram';
end $$;
