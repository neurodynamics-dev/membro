-- Teste da 3.1.0, parte 3: a data, a confirmação, o QR com endereço, a
-- falta, a justificativa e o que a falta vira. E a PCM que segue a reunião.
\ir 3.1.0_gente.sql
create or replace function reu() returns reunioes_gerais language sql as $$ select * from reunioes_gerais where estado <> 'cancelada' order by criada_em desc, id limit 1 $$;
create or replace function falta(p_reg integer) returns reuniao_faltas language sql as $$ select f.* from reuniao_faltas f where f.registro = p_reg and f.reuniao_id = (reu()).id $$;
create or replace function entra(p_reg integer, p_lat double precision, p_lon double precision, p_prec double precision default 20) returns jsonb language sql as $$
  select como(p_reg, format('reuniao_checkin(%L, %L::double precision, %L::double precision, %L::double precision)', (reu()).token, p_lat, p_lon, p_prec)) $$;
do $$ begin
  if grupo_por_nome('NRO_GERAL') is null then insert into grupos (nome, prefixo) values ('NRO_GERAL', 'GER'); end if;
  -- aqui o grupo se enche à mão: a regra dele é da parte 4
  if exists (select 1 from information_schema.columns where table_name = 'grupos' and column_name = 'regra') then update grupos set regra = null; end if;
  update membros set grupos = array_append(array_remove(grupos, 'NRO_GERAL'), 'NRO_GERAL') where status = 'Ativo' and registro <> 551; update membros set grupos = array_remove(grupos, 'NRO_GERAL') where registro = 551;
  update membros set data_ingresso = coalesce(least(data_ingresso, acomp_hoje() - 100), acomp_hoje() - 100);
  if grupo_por_nome('NRO_PMO') is null then insert into grupos (nome, prefixo) values ('NRO_PMO', 'PMO'); end if;
  insert into checkin_local (id, ativo, latitude, longitude, raio_m) values (true, true, -19.8705850, -43.9616994, 150) on conflict (id) do update set ativo = true, latitude = excluded.latitude, longitude = excluded.longitude, raio_m = 150;
  update membros set cargo = 'Head' where registro = 42;
  delete from presencas;
end $$;

do $$
declare r jsonb; v reunioes_gerais; d date := acomp_hoje() + 20; n integer;
begin
  raise notice 'A data e a confirmação';
  perform ok(st(como(511, format('reuniao_salvar(%L)', jsonb_build_object('data', d)))) = 'sem_permissao', 'membro não marca reunião');
  perform ok(st(como(541, format('reuniao_salvar(%L)', jsonb_build_object('data', d, 'hora_inicio', '17:00', 'hora_fim', '16:00')))) = 'invalido', 'o fim vem depois do início');
  perform ok(st(como(541, format('reuniao_salvar(%L)', jsonb_build_object('data', d, 'hora_inicio', '17:00', 'hora_fim', '18:30')))) = 'ok', 'Bia, admin, marca a data prevista');
  v := reu(); perform ok(v.estado = 'prevista' and v.evento_id is null, 'prevista, ainda sem convite');
  perform ok(st(como(541, format('reuniao_salvar(%L)', jsonb_build_object('data', d, 'hora_inicio', '10:00', 'hora_fim', '11:00')))) = 'duplicado', 'uma por dia');
  perform reunioes_rotina(); perform reunioes_rotina(); perform ok((select count(*) from notificacoes where titulo like 'Confirmar a reunião geral%' and registro = 541) = 1, 'a 20 dias, lembra uma vez de confirmar');
  perform ok(st(como(511, format('reuniao_acao(%L)', jsonb_build_object('id', v.id, 'acao', 'confirmar')))) = 'sem_permissao', 'membro não confirma');
  perform liga('pcm');
  r := como(541, format('reuniao_acao(%L)', jsonb_build_object('id', v.id, 'acao', 'confirmar'))); v := reu();
  perform ok(st(r) = 'ok' and v.estado = 'confirmada' and v.conta_falta, 'confirmada com 20 dias: a falta conta ' || coalesce(r ->> 'erro', ''));
  perform ok(exists (select 1 from evento_participantes where evento_id = v.evento_id and registro = 511) and not exists (select 1 from evento_participantes where evento_id = v.evento_id and registro = 551), 'o NRO_GERAL recebe o convite');
  perform ok(exists (select 1 from acomp_rodadas where reuniao_id = v.id and ferramenta = 'pcm' and estado = 'agendada' and (abre_em at time zone 'America/Sao_Paulo')::date = acomp_segunda(d) + 7), 'e a PCM fica marcada para a segunda seguinte');
  update membros set grupos = array_append(grupos, 'NRO_GERAL') where registro = 551; perform reunioes_rotina();
  perform ok(exists (select 1 from evento_participantes where evento_id = v.evento_id and registro = 551), 'quem entra no grupo depois também é convidado');
  r := como(4, format('reuniao_salvar(%L)', jsonb_build_object('id', v.id, 'data', d + 1))); v := reu();
  perform ok(st(r) = 'ok' and v.conta_falta and (select data from eventos where id = v.evento_id) = d + 1, 'remarcada com folga por outra pessoa: o evento acompanha e a falta segue contando');
  perform pcm_agendar(); perform ok((select count(*) from acomp_rodadas where reuniao_id = v.id and estado = 'agendada') = 1 and (select (abre_em at time zone 'America/Sao_Paulo')::date from acomp_rodadas where reuniao_id = v.id) = acomp_segunda(d + 1) + 7, 'a PCM acompanha');
  r := como(541, format('reuniao_salvar(%L)', jsonb_build_object('id', v.id, 'data', acomp_hoje() + 5))); perform ok(not (reu()).conta_falta, 'remarcada para daqui a cinco dias: a falta deixa de contar');
  r := como(541, format('reuniao_acao(%L)', jsonb_build_object('id', v.id, 'acao', 'cancelar'))); perform ok(st(r) = 'ok' and (select status from eventos where id = v.evento_id) = 'Cancelado' and not exists (select 1 from acomp_rodadas where reuniao_id = v.id and estado = 'agendada'), 'cancelada: some da agenda, e a PCM dela também');
end $$;

do $$
declare r jsonb; v reunioes_gerais; h timestamp := now() at time zone 'America/Sao_Paulo';
begin
  raise notice 'O QR';
  perform como(541, format('reuniao_salvar(%L)', jsonb_build_object('data', acomp_hoje() + 16, 'hora_inicio', '17:00', 'hora_fim', '18:30')));
  perform como(541, format('reuniao_acao(%L)', jsonb_build_object('id', (reu()).id, 'acao', 'confirmar'))); v := reu();
  perform ok(st(como(531, format('reuniao_justificar(%L)', jsonb_build_object('id', v.id, 'texto', 'Prova no mesmo horário')))) = 'ok', 'Otto avisa antes que não vai');
  perform ok((falta(531)).antecipada and (select resposta from evento_participantes where evento_id = v.evento_id and registro = 531) = 'nao', 'e o convite passa a "não"');
  perform ok(st(como(511, format('reuniao_qr(%L)', v.id))) = 'sem_permissao' and como(17, format('reuniao_qr(%L)', v.id)) ->> 'codigo' = 'R-' || v.token, 'só quem gere mostra o QR');
  perform ok(st(entra(511, -19.870585, -43.961699)) = 'cedo', 'antes da hora, não entra');
  -- a reunião é agora
  update reunioes_gerais set data = h::date, hora_inicio = '00:00', hora_fim = '23:59:59', confirmada_em = now() - interval '16 days' where id = v.id; update eventos set data = h::date where id = v.evento_id;
  update evento_participantes set convidado_em = now() - interval '16 days' where evento_id = v.evento_id;
  perform ok(st(entra(511, -19.90, -43.96)) = 'fora_do_local', 'fora do endereço, não vale');
  perform ok(st(entra(511, -19.870585, -43.961699, 5000)) = 'localizacao_imprecisa' and st(entra(511, null, null)) = 'sem_localizacao', 'sem posição boa, também não');
  perform ok(st(entra(511, -19.870585, -43.961699)) = 'ok', 'Célia entra');
  perform ok(exists (select 1 from presencas where registro = 511 and origem = 'reuniao'), 'e conta como visita ao LABBIO');
  perform ok(st(entra(511, -19.870585, -43.961699)) = 'repetido', 'uma vez só');
  perform ok(st(como(511, 'reuniao_checkin(''qualquer'')')) = 'qr_invalido' and st(como(511, format('reuniao_checkin(%L, -19.870585, -43.961699, 20)', v.token), 'um-conector')) <> 'ok', 'QR errado ou conector, não');
  insert into presencas (registro, registrado_em, origem) values (512, now(), 'folha');
  perform ok(st(como(4, format('reuniao_presenca_marcar(%L)', jsonb_build_object('id', v.id, 'registro', 521)))) = 'sem_permissao' and st(como(17, format('reuniao_presenca_marcar(%L)', jsonb_build_object('id', v.id, 'registro', 521)))) = 'ok', 'presença à mão é do Pessoal, e fica escrito quem marcou');
  perform ok(st(como(17, format('reuniao_presenca_marcar(%L)', jsonb_build_object('id', v.id, 'registro', 17)))) = 'proprio', 'e ninguém marca a própria');
end $$;

do $$
declare r jsonb; v reunioes_gerais := reu(); d date; x integer; f reuniao_faltas;
begin
  raise notice 'A falta';
  -- a reunião foi no sábado passado
  d := acomp_segunda(acomp_hoje()) - 2; update reunioes_gerais set data = d, hora_inicio = '17:00', hora_fim = '18:30' where id = v.id; update eventos set data = d where id = v.evento_id;
  update presencas set registrado_em = acomp_ts(d, '17:05') where registro = 512;
  update membros set data_ingresso = d - 3 where registro = 561; update membros set status = 'Em pausa / avaliação' where registro = 522;
  insert into agenda_ausencias (registro, tipo, inicio, fim) values (562, 'ferias', acomp_ts(d - 3, '00:00'), acomp_ts(d + 3, '00:00'));
  update evento_participantes set convidado_em = now() - interval '20 days' where evento_id = v.evento_id;
  update reunioes_gerais set confirmada_em = acomp_ts(d - 16, '10:00') where id = v.id;
  perform reuniao_apurar(v.id);
  perform ok((falta(501)).estado = 'aguarda' and (reu()).estado = 'realizada', 'Gil, que não foi, tem falta');
  perform ok((falta(511)).id is null and (falta(512)).id is null and (falta(521)).id is null, 'quem leu o QR, fez check-in no LABBIO ou foi marcado, não');
  perform ok((falta(561)).id is null and (falta(522)).id is null and (falta(562)).id is null, 'nem quem entrou depois do convite, está em pausa ou de férias');
  perform ok((falta(531)).estado = 'enviada', 'Otto já tinha justificado');
  delete from notificacoes where tipo = 'acomp_falta';
  if now() >= acomp_ts(d + 2, '08:00') then perform reunioes_rotina(); else update reunioes_gerais set pedidos_em = now() where id = v.id; update reuniao_faltas set estado = 'pedida', prazo = acomp_ts(d + 6, '23:59') where estado = 'aguarda'; insert into notificacoes (registro, tipo, titulo) values (501, 'acomp_falta', 'x'); end if;
  perform reunioes_rotina();
  perform ok((falta(501)).estado = 'pedida' and extract(isodow from (falta(501)).prazo at time zone 'America/Sao_Paulo') = 5 and (select count(*) from notificacoes where registro = 501 and tipo = 'acomp_falta') = 1, 'na segunda, o pedido, com prazo até sexta');
  perform ok(st(como(511, format('reuniao_justificar(%L)', jsonb_build_object('id', v.id, 'texto', 'Não faltei à reunião')))) = 'nao_encontrado', 'quem não faltou não justifica');
  perform ok(st(como(501, format('reuniao_justificar(%L)', jsonb_build_object('id', v.id, 'texto', 'Consulta médica marcada')))) = 'ok', 'Gil justifica');
  perform ok(not exists (select 1 from jsonb_array_elements(como(541, format('reuniao_ver(%L)', v.id)) -> 'pessoas') p where p -> 'falta' ? 'texto') and exists (select 1 from jsonb_array_elements(como(17, format('reuniao_ver(%L)', v.id)) -> 'pessoas') p where p -> 'falta' ->> 'texto' like 'Consulta%'), 'o texto da justificativa só o Pessoal lê');
  perform ok(como(511, format('reuniao_ver(%L)', v.id)) -> 'pessoas' = 'null', 'e a lista não é de todos');
  perform ok(st(como(541, format('reuniao_falta_decidir(%L)', jsonb_build_object('id', (falta(501)).id, 'acao', 'aceitar')))) = 'sem_permissao', 'admin fora do Pessoal não decide');
  perform ok(st(como(17, format('reuniao_falta_decidir(%L)', jsonb_build_object('id', (falta(501)).id, 'acao', 'recusar')))) = 'invalido', 'recusar pede o motivo');
  perform ok(st(como(17, format('reuniao_falta_decidir(%L)', jsonb_build_object('id', (falta(501)).id, 'acao', 'aceitar')))) = 'ok' and not exists (select 1 from disciplina_pontos where registro = 501), 'aceita: nenhuma ocorrência');
  perform ok(st(como(17, format('reuniao_falta_decidir(%L)', jsonb_build_object('id', (falta(531)).id, 'acao', 'recusar', 'motivo', 'A prova era em outro dia')))) = 'ok', 'a do Otto é recusada');
  perform ok((select fato_em from disciplina_pontos where registro = 531 and origem = 'falta_reuniao') = reuniao_inicio(reu()), 'recusada: uma ocorrência, com a data da reunião');
  -- o prazo passa
  update reuniao_faltas set prazo = now() - interval '1 minute' where registro = 551 and estado = 'pedida'; perform reunioes_rotina(); perform reunioes_rotina();
  perform ok((falta(551)).estado = 'nao_enviada' and (select count(*) from disciplina_pontos where registro = 551) = 1, 'sem justificativa no prazo: uma ocorrência, uma vez');
  perform ok(st(como(17, format('reuniao_falta_decidir(%L)', jsonb_build_object('id', (falta(551)).id, 'acao', 'prazo', 'prazo', now() + interval '2 days')))) = 'ok', 'o Pessoal reabre o prazo do Ivo');
  perform ok(not exists (select 1 from disciplina_pontos where registro = 551) and (falta(551)).estado = 'pedida', 'e a ocorrência sai');
  update reuniao_faltas set prazo = now() - interval '1 minute' where registro = 551; perform reunioes_rotina(); perform ok((select count(*) from disciplina_pontos where registro = 551) = 1, 'vencido de novo, volta');
  perform ok(st(como(17, format('reuniao_presenca_marcar(%L)', jsonb_build_object('id', v.id, 'registro', 551)))) = 'ok', 'a presença do Ivo é reconhecida depois');
  perform ok((select estado from disciplina_pontos where registro = 551) = 'anulado', 'e a ocorrência é anulada');
  -- o Pessoal perde o prazo
  select * into f from reuniao_faltas where reuniao_id = v.id and estado = 'pedida' limit 1;
  update reuniao_faltas set estado = 'enviada', texto = 'Estava doente', decidir_ate = now() - interval '1 minute' where id = f.id; perform reunioes_rotina();
  perform ok((select estado from reuniao_faltas where id = f.id) = 'aceita', 'sem resposta do Pessoal no prazo, vale a justificativa');
end $$;

do $$
declare v date := (date_trunc('month', acomp_hoje()) - interval '1 month')::date; n integer;
begin
  raise notice 'A PCM sem reunião';
  delete from acomp_rodadas; update reunioes_gerais set estado = 'cancelada', data = data - 200;
  perform pcm_agendar();
  n := (select count(*) from acomp_rodadas where ferramenta = 'pcm' and referencia = v);
  perform ok(case when acomp_hoje() <= (select min(d)::date from generate_series(date_trunc('month', acomp_hoje()), date_trunc('month', acomp_hoje()) + interval '6 days', interval '1 day') d where extract(isodow from d) = 1) then n = 1 else n = 0 end, 'mês sem reunião: até a primeira segunda, marca; depois dela, não inventa');
  perform liga('pcm', false); delete from acomp_rodadas; perform pcm_agendar(); perform ok(not exists (select 1 from acomp_rodadas), 'desligada, não marca nada');
  perform ok(escreve(17, 'select * from reuniao_faltas') like 'permission denied%' and escreve(17, 'select token from reunioes_gerais') like 'permission denied%', 'nada disso se lê direto');
end $$;
