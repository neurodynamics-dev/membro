\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste da 3.2.0, parte 1: trackers e propostas de treinamento.
-- Rode com db/testes/3.2.0_rodar.sh: ele monta o banco da 2.43.0,
-- cria os substitutos do que vem da 3.0 (acesso_barrado, pedido_ver,
-- papel_ativos, membro_na_equipe), aplica a migração duas vezes e
-- chama este arquivo.
-- ============================================================
create or replace function ok(cond boolean, txt text) returns void language plpgsql as $$
begin if cond is true then raise notice '  ok   %', txt; else raise exception 'FALHOU: %', txt; end if; end $$;
create or replace function eu(p_reg integer, p_papel text default 'leitura', p_conector text default null) returns void language plpgsql as $$
begin
  perform set_config('teste.registro', coalesce(p_reg::text, ''), false);
  perform set_config('teste.papel', p_papel, false);
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', 'u' || p_reg, 'role', 'authenticated')
    || case when p_conector is null then '{}'::jsonb else jsonb_build_object('client_id', p_conector) end)::text, false);
end $$;
create schema if not exists auth;
create table if not exists auth.oauth_clients (id uuid primary key, client_name text);
insert into auth.oauth_clients values ('11111111-1111-1111-1111-111111111111', 'Muse') on conflict do nothing;

do $$
declare r jsonb; v_id uuid; v_id2 uuid; v_ev uuid; v_cod text; a integer; b integer; v_tre uuid; v_n integer;
  v_cont jsonb := '{"modulos":[{"id":"m1","titulo":"Um","corpo":"Texto","verificacao":{"questoes":[{"id":"q1","enunciado":"?","tipo":"unica","opcoes":[{"id":"a","texto":"A","correta":true},{"id":"b","texto":"B"}]}]}}]}';
begin
  select min(registro), max(registro) into a, b from membros where status = 'Ativo';

  raise notice 'Criar e ler';
  perform eu(a, 'leitura', '11111111-1111-1111-1111-111111111111');
  r := tracker_salvar('{"tipo":"checklist","dados":{"titulo":"Mala","itens":[{"id":"x","texto":"Meia","feito":false},{"id":"y","texto":"Casaco","feito":false}]}}');
  perform ok(r ->> 'status' = 'ok', 'qualquer membro cria');
  v_id := (r -> 'tracker' ->> 'id')::uuid;
  perform ok((select via_conector from trackers where id = v_id) = 'Muse', 'e fica o rastro do conector');
  perform ok(tracker_salvar('{"tipo":"mapa","dados":{"titulo":"X"}}') ->> 'campo' = 'tipo', 'tipo que não existe: não cria');
  perform ok(tracker_salvar('{"tipo":"prazo","dados":{}}') ->> 'campo' = 'titulo', 'sem título: não cria');
  perform ok(tracker_salvar(jsonb_build_object('tipo', 'ticket', 'evento_id', gen_random_uuid(), 'dados', '{"titulo":"X"}'::jsonb)) ->> 'status' = 'nao_encontrado', 'evento que não existe: não cria');
  perform ok((select count(*) from trackers) = 1, 'e nada sobrou das tentativas');

  raise notice 'Mudar';
  r := tracker_salvar(jsonb_build_object('id', v_id, 'marcar', '[{"id":"y","feito":true}]'::jsonb));
  perform ok(r -> 'tracker' -> 'itens' -> 1 ->> 'feito' = 'true' and r -> 'tracker' -> 'itens' -> 0 ->> 'feito' = 'false', 'marca só o item pedido, na mesma ordem');
  perform ok((r -> 'tracker' ->> 'atualizado_em')::timestamptz > (r -> 'tracker' ->> 'criado_em')::timestamptz, 'atualizado_em anda');
  perform ok(tracker_ler(v_id) -> 'tracker' -> 'itens' -> 1 ->> 'feito' = 'true', 'e a leitura vê');
  perform ok(tracker_salvar(jsonb_build_object('id', v_id, 'marcar', '[{"id":"z","feito":true}]'::jsonb)) ->> 'campo' = 'marcar', 'item que não existe: recusa');
  r := tracker_salvar(jsonb_build_object('id', v_id, 'dados', '{"nota":"Frio"}'::jsonb));
  perform ok(r -> 'tracker' ->> 'nota' = 'Frio' and r -> 'tracker' ->> 'titulo' = 'Mala', 'só muda o que veio');
  perform ok(tracker_salvar(jsonb_build_object('id', v_id, 'dados', '{"titulo":" "}'::jsonb)) ->> 'campo' = 'titulo', 'título não pode ficar vazio');

  raise notice 'De outra pessoa';
  perform eu(b);
  perform ok(tracker_ler(v_id) ->> 'status' = 'nao_encontrado', 'não lê');
  perform ok(tracker_salvar(jsonb_build_object('id', v_id, 'dados', '{"nota":"X"}'::jsonb)) ->> 'status' = 'nao_encontrado', 'não muda');
  perform ok(jsonb_array_length(trackers_meus() -> 'trackers') = 0, 'não lista');
  perform eu(b, 'lideranca');
  perform ok(tracker_ler(v_id) ->> 'status' = 'nao_encontrado', 'nem a Liderança, quando é pessoal');

  raise notice 'Com origem';
  perform eu(a);
  r := agenda_evento_salvar(jsonb_build_object('titulo', 'Reunião', 'data', current_date + 3, 'hora_inicio', '10:00', 'visibilidade', 'equipe'));
  v_ev := (r ->> 'id')::uuid;
  r := tracker_salvar(jsonb_build_object('tipo', 'ticket', 'evento_id', v_ev, 'dados', '{"titulo":"Reunião"}'::jsonb));
  v_id2 := (r -> 'tracker' ->> 'id')::uuid;
  perform ok(r -> 'tracker' ->> 'evento_id' = v_ev::text, 'nasce do evento');
  perform eu(b);
  perform ok(tracker_ler(v_id2) ->> 'status' = 'nao_encontrado', 'colega que vê o evento não lê o tracker');
  perform eu(b, 'lideranca');
  perform ok(tracker_salvar(jsonb_build_object('id', v_id2, 'dados', '{"nota":"Trazer crachá"}'::jsonb)) ->> 'status' = 'ok', 'a Liderança que vê o evento muda');
  perform ok(tracker_ler(v_id2) -> 'tracker' ->> 'meu' = 'false', 'e sabe que não é dela');

  raise notice 'Listar, arquivar, limite';
  perform eu(a);
  perform ok(jsonb_array_length(trackers_meus() -> 'trackers') = 2, 'lista os dois');
  perform ok(jsonb_array_length(trackers_meus('ticket') -> 'trackers') = 1, 'filtra por tipo');
  perform tracker_salvar(jsonb_build_object('id', v_id, 'arquivar', true));
  perform ok(jsonb_array_length(trackers_meus() -> 'trackers') = 1 and jsonb_array_length(trackers_meus(null, true) -> 'trackers') = 1, 'o arquivado sai da lista e aparece na outra');
  perform tracker_salvar(jsonb_build_object('id', v_id, 'arquivar', false));
  perform ok(jsonb_array_length(trackers_meus() -> 'trackers') = 2, 'e volta');
  for v_n in 1..58 loop perform tracker_salvar('{"tipo":"prazo","dados":{"titulo":"T"}}'); end loop;
  perform ok(tracker_salvar('{"tipo":"prazo","dados":{"titulo":"T"}}') ->> 'status' = 'muitos', 'o 61º na mesma hora: recusa');

  raise notice 'Proposta de treinamento';
  perform ok(treinamento_salvar('{"titulo":"X"}') ->> 'status' = 'sem_permissao', 'membro continua fora da gestão');
  r := treinamento_proposta_salvar('{"titulo":"Encoder","carga_horaria_min":"40"}');
  v_tre := (r ->> 'id')::uuid; v_cod := r ->> 'codigo';
  perform ok(r ->> 'status' = 'ok' and jsonb_array_length(r -> 'problemas') = 1, 'membro cria o rascunho, com o que falta');
  perform ok(treinamento_proposta_enviar(v_tre) ->> 'status' = 'incompleto', 'incompleto não vai para a revisão');
  r := treinamento_proposta_salvar(jsonb_build_object('id', v_tre, 'conteudo', v_cont, 'resumo', 'Leitura'));
  perform ok(jsonb_array_length(r -> 'problemas') = 0 and (select titulo from treinamentos where id = v_tre) = 'Encoder', 'edita só o que veio');
  perform ok(treinamento_propostas(v_tre) -> 'propostas' -> 0 -> 'conteudo' = v_cont, 'e lê de volta, com o gabarito');
  perform ok(treinamento_proposta_salvar('{"titulo":"X","carga_horaria_min":"-1"}') ->> 'campo' = 'carga_horaria_min', 'carga inválida');
  perform eu(b);
  perform ok(treinamento_propostas(v_tre) ->> 'status' = 'nao_encontrado' and treinamento_proposta_salvar(jsonb_build_object('id', v_tre, 'titulo', 'Y')) ->> 'status' = 'nao_encontrado'
         and treinamento_proposta_enviar(v_tre) ->> 'status' = 'nao_encontrado', 'colega não lê, não muda, não envia');
  perform eu(a);
  r := treinamento_proposta_enviar(v_tre);
  perform ok(r ->> 'status' = 'ok' and (r ->> 'avisados')::integer > 0, 'envia e avisa quem gere');
  select count(*) into v_n from notificacoes where href = '#/treinamentos/' || v_cod || '/editar';
  perform ok(v_n = (r ->> 'avisados')::integer, 'um aviso por pessoa');
  perform treinamento_proposta_enviar(v_tre);
  perform ok((select count(*) from notificacoes where href = '#/treinamentos/' || v_cod || '/editar') = v_n, 'de novo no mesmo dia não repete o aviso');
  update treinamentos set status = 'publicado', revisao_atual = 'A' where id = v_tre;
  perform ok(treinamento_proposta_salvar(jsonb_build_object('id', v_tre, 'titulo', 'Y')) ->> 'status' = 'nao_encontrado', 'publicado, sai da mão de quem propôs');

  raise notice 'Conta bloqueada';
  perform set_config('teste.barrado', 'conta_bloqueada', false);
  perform ok(tracker_salvar('{"tipo":"prazo","dados":{"titulo":"T"}}') ->> 'status' = 'conta_bloqueada' and tracker_ler(v_id) ->> 'status' = 'conta_bloqueada'
         and trackers_meus() ->> 'status' = 'conta_bloqueada' and treinamento_proposta_salvar('{"titulo":"T"}') ->> 'status' = 'conta_bloqueada', 'nada');
  perform set_config('teste.barrado', '', false);

  raise notice 'Sem atalho';
  perform ok(not has_table_privilege('authenticated', 'trackers', 'select') and not has_table_privilege('anon', 'trackers', 'select') and not has_table_privilege('authenticated', 'trackers', 'insert'), 'a tabela não abre');
  perform ok(not has_function_privilege('anon', 'tracker_salvar(jsonb)', 'execute') and not has_function_privilege('authenticated', 'tracker_posso(trackers)', 'execute')
         and has_function_privilege('authenticated', 'tracker_ler(uuid)', 'execute'), 'só as funções, e só com login');
  raise notice '3.2.0: todas as asserções passaram';
end $$;
