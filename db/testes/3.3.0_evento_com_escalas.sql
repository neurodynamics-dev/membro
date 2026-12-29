\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste da 3.3.0: evento com escalas. Rode por 3.3.0_rodar.sh.
-- Equipe do esqueleto: 4 Ana (Órtese, Gestão), 11 Bruno (Sinais),
-- 17 Carla (Órtese), 23 Diego (Comunicação), 31 Elis (Depto de Pessoal).
-- ============================================================
create or replace function ok(cond boolean, txt text) returns void language plpgsql as $$
begin if cond then raise notice '  ok   %', txt; else raise exception 'FALHOU: %', txt; end if; end $$;
create or replace function eu(p_reg integer, p_papel text default 'leitura') returns void language plpgsql as $$
begin perform set_config('teste.registro', coalesce(p_reg::text, ''), false); perform set_config('teste.papel', p_papel, false); end $$;
create or replace function gid(p_nome text) returns integer language sql as $$ select id from grupos where nome = p_nome $$;
create or replace function tr(p_posto uuid, p_dia integer, p_de integer, p_ate integer) returns jsonb language sql as $$
  select jsonb_build_object('posto', p_posto, 'data', current_date + p_dia, 'de', p_de * 60, 'ate', p_ate * 60) $$;
create or replace function minutos(p_ev uuid, p_reg integer) returns bigint language sql as $$
  select coalesce(sum(upper(f) - lower(f)), 0) from escala_vale(p_ev) v, unnest(v.faixas) f where v.registro = p_reg $$;
create or replace function resp(p_ev uuid, p_reg integer) returns text language sql as $$ select resposta from evento_participantes where evento_id = p_ev and registro = p_reg $$;

update membros set email_nro = 'p' || registro || '@nro.dev' where email_nro is null;

do $$
declare r jsonb; l jsonb; ev uuid; pd uuid; a uuid; b uuid; v_esc jsonb; n integer;
begin
  raise notice 'Predefinido e remendos';
  perform ok((select count(*) from agenda_predefinidos where nome = 'Evento com escalas' and escala) = 1, 'o predefinido nasce uma vez, com escala');
  perform ok((select count(*) from pg_proc where proname in ('agenda_evento','agenda_evento_salvar','agenda_envios_lote','portal_agenda_ocupacao') and prosrc like '%escala%' and prosrc not like '%' || chr(13) || '%') = 4, 'as quatro funções da agenda foram remendadas');
  perform ok((select length(prosrc) - length(replace(prosrc, 'escala_avisos_gerar', '')) = length('escala_avisos_gerar') from pg_proc where proname = 'agenda_envios_lote'), 'rodar de novo não remenda duas vezes');
  select id into pd from agenda_predefinidos where escala;

  raise notice 'Criar';
  perform eu(17);
  v_esc := jsonb_build_object('passo', 60, 'janelas', jsonb_build_array(
      jsonb_build_object('data', current_date + 11, 'inicio', '09:00', 'fim', '12:00'),
      jsonb_build_object('data', current_date + 10, 'inicio', '14:00', 'fim', '18:00')),
    'postos', jsonb_build_array(
      jsonb_build_object('nome', 'Estande A', 'minimo', 1, 'regras', jsonb_build_array(jsonb_build_object('grupo', gid('Órtese'), 'minimo', 1))),
      jsonb_build_object('nome', 'Estande B', 'minimo', 2, 'regras', '[]'::jsonb)));
  r := escala_evento_salvar(jsonb_build_object('evento', jsonb_build_object('titulo', 'Feira', 'predefinido_id', pd), 'escala', v_esc));
  perform ok(r->>'status' = 'ok', 'cria o evento com a escala: ' || r::text);
  ev := (r->>'id')::uuid;
  perform ok((select data = current_date + 10 and data_fim = current_date + 11 and hora_inicio = '14:00' and hora_fim = '12:00' and recorrencia = 'Única' from eventos where id = ev),
    'a agenda guarda o primeiro início e o último término');
  perform ok((agenda_evento(ev)->>'escala')::boolean, 'agenda_evento diz que tem escala');
  l := escala_ler(ev);
  perform ok(jsonb_array_length(l->'janelas') = 2 and l->'postos'->0->>'nome' = 'Estande A' and (l->>'pode_editar')::boolean, 'lê dias e colunas, na ordem');
  perform ok(l->'grupos'->0->'pessoas' @> '[4, 17]' and not l->'grupos'->0->'pessoas' @> '[23]', 'o grupo da regra vem com as pessoas');
  a := (l->'postos'->0->>'id')::uuid; b := (l->'postos'->1->>'id')::uuid;

  raise notice 'O que não passa';
  perform ok(escala_evento_salvar(jsonb_build_object('evento', '{}'::jsonb, 'escala', v_esc || '{"janelas":[]}'))->>'campo' = 'dias', 'sem dias');
  perform ok(escala_evento_salvar(jsonb_build_object('evento', '{}'::jsonb, 'escala', v_esc || '{"janelas":[{"data":"2030-01-01","inicio":"10:00","fim":"09:00"}]}'))->>'campo' = 'dias', 'término antes do início');
  perform ok(escala_evento_salvar(jsonb_build_object('evento', '{}'::jsonb, 'escala', v_esc || '{"janelas":[{"data":"2030-01-01","inicio":"10:00","fim":"13:00"},{"data":"2030-01-01","inicio":"12:00","fim":"14:00"}]}'))->>'campo' = 'dias_repetidos', 'períodos que se cruzam');
  perform ok(escala_evento_salvar(jsonb_build_object('evento', '{}'::jsonb, 'escala', v_esc || '{"postos":[]}'))->>'campo' = 'colunas', 'sem coluna');
  perform ok((select count(*) from eventos where titulo is distinct from 'Feira' and predefinido_id = pd) = 0, 'recusado não cria evento');

  raise notice 'Confirmar';
  perform eu(11);
  r := escala_confirmar(jsonb_build_object('evento', ev, 'faixas', jsonb_build_array(tr(a, 10, 14, 15), tr(a, 10, 15, 16))));
  perform ok(r->>'status' = 'ok' and minutos(ev, 11) = 120, 'a própria pessoa, dois horários');
  perform ok(resp(ev, 11) = 'vou', 'quem confirma entra no evento como vou');
  r := escala_confirmar(jsonb_build_object('evento', ev, 'registros', jsonb_build_array(23, 4), 'faixas', jsonb_build_array(tr(b, 11, 8, 13))));
  perform ok((r->>'pessoas')::int = 2 and minutos(ev, 23) = 180 and minutos(ev, 4) = 180, 'dois colegas de uma vez, só dentro do horário do dia');
  r := escala_confirmar(jsonb_build_object('evento', ev, 'faixas', jsonb_build_array(tr(a, 10, 14, 16))));
  perform ok((r->>'pessoas')::int = 0, 'confirmar de novo não muda nada');
  perform ok(escala_confirmar(jsonb_build_object('evento', ev, 'faixas', '[{"posto":"x","data":"ontem"}]'::jsonb))->>'campo' = 'horarios', 'trecho inválido é recusado');
  perform ok(jsonb_array_length(escala_ler(ev)->'presencas') = 3, 'a leitura traz um trecho por pessoa');

  raise notice 'E-mail';
  perform ok((select count(*) from escala_avisos) = 3 and not exists (select 1 from agenda_envios where tipo = 'escala'), 'espera a pessoa terminar');
  perform agenda_envios_lote(1);
  perform ok(not exists (select 1 from agenda_envios where tipo = 'escala'), 'antes de dois minutos não sai');
  update escala_avisos set mudou_em = now() - interval '3 minutes';
  perform agenda_envios_lote(1);
  perform ok((select count(*) from agenda_envios where tipo = 'escala') = 3 and not exists (select 1 from escala_avisos), 'depois sai um por pessoa');
  select dados into l from agenda_envios where tipo = 'escala' and para_registro = 11;
  perform ok(l->'dias'->0->'postos'->0->'horarios' = '["14:00 às 16:00"]' and l->>'minutos' = '120' and l->>'por' is null, 'horários seguidos viram um só: ' || (l->'dias')::text);
  select dados into l from agenda_envios where tipo = 'escala' and para_registro = 23;
  perform ok(l->>'por' = 'Bruno Tavares', 'diz qual colega confirmou');

  raise notice 'Retirar';
  perform eu(23);
  r := escala_retirar(jsonb_build_object('evento', ev, 'registros', jsonb_build_array(11), 'faixas', jsonb_build_array(tr(a, 10, 14, 15))));
  perform ok(r->>'status' = 'sem_permissao' and minutos(ev, 11) = 120, 'um colega qualquer não retira');
  perform eu(11);
  r := escala_retirar(jsonb_build_object('evento', ev, 'registros', jsonb_build_array(4), 'faixas', jsonb_build_array(tr(b, 11, 9, 10))));
  perform ok(r->>'status' = 'ok' and minutos(ev, 4) = 120, 'quem confirmou o colega desfaz');
  r := escala_retirar(jsonb_build_object('evento', ev, 'faixas', jsonb_build_array(tr(a, 10, 14, 18))));
  perform ok(minutos(ev, 11) = 0 and resp(ev, 11) = 'pendente', 'sem horário nenhum, a resposta volta a ficar em aberto');
  update escala_avisos set mudou_em = now() - interval '3 minutes';
  perform ok(escala_avisos_gerar() = 2, 'avisa quem mudou');
  perform ok((select assunto from agenda_envios where tipo = 'escala' and para_registro = 11 order by id desc limit 1) = 'Você ficou sem horários em Feira', 'inclusive quem ficou sem horários');
  perform eu(31);
  perform escala_confirmar(jsonb_build_object('evento', ev, 'faixas', jsonb_build_array(tr(a, 10, 14, 15))));
  perform escala_retirar(jsonb_build_object('evento', ev, 'faixas', jsonb_build_array(tr(a, 10, 14, 15))));
  update escala_avisos set mudou_em = now() - interval '3 minutes';
  perform ok(escala_avisos_gerar() = 0, 'confirmou e desistiu em seguida: sem e-mail');

  raise notice 'Não vou';
  perform eu(23); perform agenda_responder(ev, 'nao');
  perform ok(minutos(ev, 23) = 0, 'responder que não vai libera os horários');
  perform escala_confirmar(jsonb_build_object('evento', ev, 'faixas', jsonb_build_array(tr(b, 11, 9, 11))));
  perform ok(resp(ev, 23) = 'vou', 'e confirmar de novo volta atrás');

  raise notice 'Mudar a tabela';
  perform eu(17);
  l := escala_ler(ev);
  r := agenda_evento_salvar(jsonb_build_object('id', ev, 'data', current_date + 5));
  perform ok(r->>'status' = 'tem_escala', 'a data não muda por fora da escala: ' || r::text);
  r := agenda_evento_salvar(jsonb_build_object('id', ev, 'descricao', 'Levar cartões', 'obrigatorios', '[31]'::jsonb));
  perform ok(r->>'status' = 'ok' and resp(ev, 23) = 'vou' and resp(ev, 4) = 'vou', 'salvar com a lista antiga não tira quem confirmou');
  r := escala_evento_salvar(jsonb_build_object('evento', jsonb_build_object('id', ev), 'escala', jsonb_build_object('passo', 30,
    'janelas', jsonb_build_array(jsonb_build_object('data', current_date + 11, 'inicio', '10:00', 'fim', '24:00')),
    'postos', jsonb_build_array(jsonb_build_object('id', b, 'nome', 'Estande único', 'minimo', 2)))));
  perform ok(r->>'status' = 'ok' and (r->>'fora')::int = 1, 'diz quantas confirmações ficaram fora: ' || r::text);
  perform ok(minutos(ev, 23) = 60 and (select hora_fim = '23:59' and data_fim is null from eventos where id = ev), 'conta só o que ainda cabe');
  perform ok(not exists (select 1 from escala_postos where id = a), 'coluna sem ninguém some de vez');
  r := escala_evento_salvar(jsonb_build_object('evento', jsonb_build_object('id', ev), 'escala', jsonb_build_object('passo', 60, 'janelas', v_esc->'janelas',
    'postos', jsonb_build_array(jsonb_build_object('id', b, 'nome', 'Estande B', 'minimo', 2)))));
  perform ok(minutos(ev, 23) = 120 and (r->>'fora')::int = 0, 'voltar o horário traz a confirmação de volta');

  raise notice 'Outra necessidade num horário';
  r := escala_necessidade(jsonb_build_object('evento', ev, 'minimo', 0, 'faixas', jsonb_build_array(tr(b, 10, 14, 16))));
  r := escala_necessidade(jsonb_build_object('evento', ev, 'minimo', 3, 'faixas', jsonb_build_array(tr(b, 10, 15, 17))));
  l := escala_ler(ev)->'ajustes';
  perform ok(jsonb_array_length(l) = 2 and l @> '[{"de":840,"ate":900,"minimo":0},{"de":900,"ate":1020,"minimo":3}]', 'o último ajuste vale: ' || l::text);
  perform escala_necessidade(jsonb_build_object('evento', ev, 'minimo', null, 'faixas', jsonb_build_array(tr(b, 10, 14, 18))));
  perform ok(not exists (select 1 from escala_ajustes), 'sem número, volta ao da coluna');
  perform eu(23);
  perform ok(escala_necessidade(jsonb_build_object('evento', ev, 'minimo', 0, 'faixas', jsonb_build_array(tr(b, 10, 14, 16))))->>'status' = 'sem_permissao', 'só quem organiza muda');

  raise notice 'Agenda compartilhada';
  select count(*) into n from portal_agenda_ocupacao(array[23, 17], now(), now() + interval '30 days');
  perform ok(n = 1, 'ocupa só os horários da pessoa, não o evento inteiro (' || n || ')');
  perform ok((select inicio = (current_date + 11 + time '09:00') at time zone 'America/Sao_Paulo' and fim = inicio + interval '2 hours' from portal_agenda_ocupacao(array[23], now(), now() + interval '30 days')), 'na hora certa');

  raise notice 'Desligamento, cancelamento e portas';
  update membros set status = 'Desligado' where registro = 23;
  perform ok(minutos(ev, 23) = 0, 'quem saiu da equipe some da escala');
  update membros set status = 'Ativo' where registro = 23;
  perform eu(17); perform agenda_evento_excluir(jsonb_build_object('id', ev));
  perform ok(escala_confirmar(jsonb_build_object('evento', ev, 'faixas', jsonb_build_array(tr(b, 11, 9, 11))))->>'status' = 'evento_cancelado', 'evento cancelado não recebe confirmação');
  r := escala_evento_salvar(jsonb_build_object('evento', jsonb_build_object('titulo', 'Fechado', 'visibilidade', 'convidados'), 'escala', v_esc));
  perform eu(31);
  perform ok(escala_ler((r->>'id')::uuid)->>'status' = 'nao_encontrado', 'quem não vê o evento não vê a escala');
  perform ok(escala_confirmar(jsonb_build_object('evento', r->>'id', 'faixas', '[]'::jsonb))->>'status' = 'nao_encontrado', 'nem confirma');
  perform ok(has_function_privilege('authenticated', 'escala_ler(uuid)', 'execute') and not has_function_privilege('anon', 'escala_ler(uuid)', 'execute')
    and not has_function_privilege('authenticated', 'escala_mudar(jsonb,boolean)', 'execute') and not has_function_privilege('authenticated', 'escala_avisos_gerar()', 'execute')
    and not has_table_privilege('authenticated', 'escala_presencas', 'select'), 'só as portas certas estão abertas');
  perform ok((select count(*) from migracoes where id = '3.3.0_evento_com_escalas') = 1, 'a migração se registra');
end $$;
