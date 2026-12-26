-- Teste da 3.0.0, os pedidos: caminho, quem decide, quem não decide, prazo,
-- liberação e expiração. Rode por testes/3.0.0_rodar.sh.
\ir 3.0.0_gente.sql
do $$
declare r jsonb; v jsonb; v_id text; v_id2 text; v_p text; n integer; e record;
begin
  raise notice 'O catálogo e a prévia';
  r := como(511, 'servicos_lista()');
  perform ok(st(r) = 'ok' and jsonb_array_length(r -> 'servicos') = 12, 'doze serviços para quem é da equipe');
  r := como(511, 'itens_para_pedir(''{"busca":"forja"}'')');
  perform ok(r #>> '{itens,0,chave}' = 'forja', 'procura o que pedir');
  r := como(511, 'itens_para_pedir(''{}'')');
  perform ok(not exists (select 1 from jsonb_array_elements(r -> 'itens') x where x ->> 'chave' = 'repo-a'), 'o repositório de dentro não aparece no primeiro nível');
  r := como(511, 'pedido_previa(''{"servico":"acesso","item_id":"forja","nivel":"leitura"}'')');
  perform ok(st(r) = 'ok' and jsonb_array_length(r -> 'etapas') = 1 and r #>> '{etapas,0,pessoas,0,registro}' = '501', 'sistema interno: uma etapa, o gestor');
  r := como(511, 'pedido_previa(''{"servico":"acesso","item_id":"cofrinho","nivel":"leitura"}'')');
  perform ok(jsonb_array_length(r -> 'etapas') = 2 and r #>> '{etapas,1,pessoas,0,registro}' = '521', 'restrito: o gestor e depois a dona');
  r := como(511, 'pedido_previa(''{"servico":"acesso","item_id":"repo"}'')');
  perform ok(r ->> 'precisa_conta' = 'github', 'falta dizer o usuário do GitHub');
  r := como(511, 'pedido_previa(''{"servico":"biometria"}'')');
  perform ok(st(r) = 'tela_propria' and r ->> 'rota' = '#/servicos/biometria', 'a biometria tem tela própria');

  raise notice 'Abrir';
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"forja","nivel":"edicao","dias":60,"motivo":"Preciso para o ensaio de fevereiro"}'')');
  perform ok(st(r) = 'ok' and r ->> 'estado' = 'em_aprovacao', 'Célia pede a Forja' || coalesce(' ' || (r ->> 'erro'), ''));
  v_id := r ->> 'id'; v_p := r ->> 'protocolo';
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"forja","nivel":"leitura","motivo":"De novo, por engano"}'')');
  perform ok(st(r) = 'ja_pedido' and r ->> 'protocolo' = v_p, 'dois pedidos do mesmo sistema não');
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"cofrinho","nivel":"dono-de-tudo","motivo":"Um nível que não existe"}'')');
  perform ok(st(r) = 'invalido' and r ->> 'campo' = 'nivel', 'nível que não existe');
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"cofrinho","dias":400,"motivo":"Prazo maior que o máximo"}'')');
  perform ok(st(r) = 'invalido' and r ->> 'campo' = 'dias', 'prazo acima do máximo do sistema');
  r := como(990, 'pedido_abrir(''{"servico":"acesso","item_id":"forja","motivo":"Entrei agora"}'')');
  perform ok(st(r) = 'sem_ficha', 'conta sem ficha não abre pedido');
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"mural","motivo":"Ver o mural"}'')');
  perform ok(r ->> 'estado' = 'concluido' and exists (select 1 from acessos_concedidos where registro = 511 and item_id = iid('mural') and ativo), 'aberto e automático: sai na hora');

  raise notice 'Quem lê';
  perform ok(st(como(511, format('pedido_ver(%L)', v_p))) = 'ok' and st(como(501, format('pedido_ver(%L)', v_p))) = 'ok' and st(como(17, format('pedido_ver(%L)', v_p))) = 'ok' and st(como(521, format('pedido_ver(%L)', v_p))) = 'ok', 'quem pediu, o gestor, o Pessoal e a dona leem');
  perform ok(st(como(531, format('pedido_ver(%L)', v_p))) = 'nao_encontrado' and st(como(531, 'pedido_ver(''SOL26-9999'')')) = 'nao_encontrado', 'outra equipe: a mesma resposta de um protocolo que não existe');
  perform ok(como(511, format('pedido_ver(%L)', v_p)) #> '{pedido,contexto}' = 'null'::jsonb and como(501, format('pedido_ver(%L)', v_p)) #>> '{pedido,contexto,gestor,registro}' = '501', 'o contexto só vai para quem decide');
  perform ok(st(como(531, format('pedido_comentar(%L)', jsonb_build_object('id', v_id, 'texto', 'Oi')))) = 'nao_encontrado', 'outra equipe não comenta');
  perform ok(st(como(501, format('pedido_comentar(%L)', jsonb_build_object('id', v_id, 'texto', 'Vou olhar hoje')))) = 'ok', 'o gestor comenta');

  raise notice 'Quem decide';
  perform ok(st(como(511, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar')))) = 'proprio_pedido', 'ninguém decide o próprio pedido');
  perform ok(st(como(531, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar')))) = 'nao_encontrado', 'outra equipe não decide');
  perform ok(st(como(521, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar')))) = 'sem_permissao', 'a dona lê, mas esta etapa não é dela');
  perform ok(st(como(17, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar')))) = 'sem_permissao', 'nem o Pessoal decide a etapa do gestor');
  perform ok(st(como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar')), 'con-1')) = 'so_no_portal', 'o conector do gestor não decide');
  perform ok(st(como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'decisao', 'aprovar')))) = 'invalido', 'sem a etapa, não');
  r := como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar', 'nivel', 'administracao')));
  perform ok(st(r) = 'invalido' and r ->> 'campo' = 'nivel', 'quem decide não aumenta o nível');
  r := como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar', 'dias', 90)));
  perform ok(st(r) = 'invalido' and r ->> 'campo' = 'dias', 'nem o prazo');
  perform ok(st(como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'recusar')))) = 'invalido', 'recusar exige o porquê');
  r := como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar', 'nivel', 'leitura', 'dias', 30, 'nota', 'Só leitura basta')));
  perform ok(st(r) = 'ok' and r ->> 'estado' = 'concedendo', 'o gestor aprova com menos nível e menos prazo' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(exists (select 1 from acessos_concedidos where registro = 511 and item_id = iid('forja') and situacao = 'preparando' and nivel = 'leitura' and dias = 30 and not ativo), 'e o acesso fica preparando: ainda não é "liberado"');
  r := como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'recusar', 'nota', 'Mudei de ideia')));
  perform ok(st(r) = 'ja_decidida' and r #>> '{por,registro}' = '501', 'a mesma etapa não se decide duas vezes');

  raise notice 'Liberar';
  perform ok(st(como(531, format('pedido_conceder(%L)', jsonb_build_object('id', v_id, 'tarefas', '[true,true]'::jsonb)))) in ('nao_encontrado', 'sem_permissao'), 'outra equipe não libera');
  perform ok(st(como(501, format('pedido_conceder(%L)', jsonb_build_object('id', v_id, 'tarefas', '[true,true]'::jsonb)))) = 'sem_permissao', 'nem o gestor, que não cuida do sistema');
  perform ok(st(como(511, format('pedido_conceder(%L)', jsonb_build_object('id', v_id, 'tarefas', '[true,true]'::jsonb)))) in ('proprio_pedido', 'sem_permissao'), 'nem quem vai receber');
  perform ok(st(como(521, format('pedido_conceder(%L)', jsonb_build_object('id', v_id, 'tarefas', '[true,true]'::jsonb)), 'con-1')) = 'so_no_portal', 'nem o conector da dona');
  r := como(521, format('pedido_conceder(%L)', jsonb_build_object('id', v_id, 'tarefas', '[true,false]'::jsonb)));
  perform ok(st(r) = 'invalido' and r ->> 'campo' = 'tarefas', 'falta uma tarefa: não libera');
  r := como(521, format('pedido_conceder(%L)', jsonb_build_object('id', v_id, 'tarefas', '[true,false]'::jsonb, 'parcial', true)));
  perform ok(st(r) = 'ok' and (r ->> 'faltam')::int = 1 and not (select ativo from acessos_concedidos where registro = 511 and item_id = iid('forja')), 'guarda o que já foi feito, sem ativar');
  r := como(521, format('pedido_conceder(%L)', jsonb_build_object('id', v_id, 'tarefas', '[true,true]'::jsonb, 'nota', 'forja.test/entrar')));
  perform ok(st(r) = 'ok' and r ->> 'estado' = 'concluido', 'a última tarefa libera' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(exists (select 1 from acessos_concedidos where registro = 511 and item_id = iid('forja') and ativo and concedido_por = 521 and vence_em > now() + interval '28 days'), 'ativo, com quem liberou e com prazo');
  perform ok((select array_agg(tipo order by id) from solicitacao_eventos where solicitacao_id::text = v_id) @> array['criou', 'comentou', 'aprovou', 'concedeu'], 'a linha do tempo conta tudo');
  perform ok(exists (select 1 from notificacoes where registro = 511 and titulo like 'Acesso liberado%'), 'e a pessoa é avisada');

  raise notice 'Duas pessoas na mesma etapa';
  r := como(512, 'pedido_abrir(''{"servico":"outro","dados":{"descricao":"Preciso de uma carta"}}'')');
  v_id := r ->> 'id';
  perform ok(st(r) = 'ok' and (select aprovadores @> array[17, 40] from solicitacao_etapas where solicitacao_id::text = v_id), 'o pedido vai aos dois do Pessoal');
  perform ok(st(como(17, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'pessoal', 'decisao', 'aprovar', 'nota', 'Feito')))) = 'ok', 'a primeira decide');
  r := como(40, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'pessoal', 'decisao', 'recusar', 'nota', 'Não dá')));
  perform ok(st(r) = 'ja_decidida' and r #>> '{por,registro}' = '17' and (select status from portal_solicitacoes where id::text = v_id) = 'concluida', 'o segundo recebe quem decidiu, e nada muda');

  raise notice 'Crítico: duas pessoas diferentes';
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"nave","dias":20,"motivo":"Rodar a simulação de março"}'')');
  v_id := r ->> 'id';
  perform ok(st(r) = 'ok' and (select count(*) from solicitacao_etapas where solicitacao_id::text = v_id) = 2, 'duas etapas: a dona e o Pessoal');
  perform ok(st(como(521, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'dono', 'decisao', 'aprovar')))) = 'ok', 'a dona aprova');
  update membros set grupos = grupos || '{NRO_PESSOAL}' where registro = 521;   -- a dona agora também é do Pessoal
  r := como(521, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'pessoal', 'decisao', 'aprovar')));
  perform ok(st(r) <> 'ok' and (select status from portal_solicitacoes where id::text = v_id) <> 'aprovada', 'a mesma pessoa não confirma as duas: ' || st(r));
  update membros set grupos = array_remove(grupos, 'NRO_PESSOAL') where registro = 521;
  perform ok(st(como(4, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'pessoal', 'decisao', 'aprovar')))) = 'ok', 'outra pessoa (a admin) confirma');
  perform ok(st(como(17, format('pedidos_decidir(%L)', jsonb_build_object('ids', jsonb_build_array(v_id))))) = 'ok' and como(17, format('pedidos_decidir(%L)', jsonb_build_object('ids', jsonb_build_array(v_id)))) ->> 'aprovados' = '0', 'em lote, o crítico não passa');

  raise notice 'Em lote';
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"repo-a","motivo":"Ler o código do ensaio"}'')'); v_id := r ->> 'id';
  r := como(512, 'pedido_abrir(''{"servico":"acesso","item_id":"forja","motivo":"O mesmo ensaio da Célia"}'')'); v_id2 := r ->> 'id';
  perform ok(v_id is not null and v_id2 is not null, 'dois pedidos com o Gil');
  r := como(531, format('pedidos_decidir(%L)', jsonb_build_object('ids', jsonb_build_array(v_id, v_id2))));
  perform ok(coalesce((r ->> 'aprovados')::int, 0) = 0, 'outra equipe não aprova nenhum');
  r := como(501, format('pedidos_decidir(%L)', jsonb_build_object('ids', jsonb_build_array(v_id, v_id2))));
  perform ok((r ->> 'aprovados')::int = 1 and exists (select 1 from jsonb_array_elements(r -> 'resultados') x where x ->> 'id' = v_id and x ->> 'status' = 'um_por_vez'), 'com alerta (sem usuário do GitHub) fica para olhar sozinho');
  perform ok(st(como(511, 'conta_externa_salvar(''{"provedor":"github","identificador":"celia-prado"}'')')) = 'ok', 'Célia diz o usuário dela');
  r := como(501, format('pedidos_decidir(%L)', jsonb_build_object('ids', jsonb_build_array(v_id, v_id2))));
  perform ok((r ->> 'aprovados')::int = 1 and (select status from portal_solicitacoes where id::text = v_id) = 'aprovada', 'sem alerta, o que faltava vai em lote: ' || coalesce(r ->> 'aprovados', '?'));

  raise notice 'Perguntar, responder, cancelar';
  r := como(511, 'pedido_abrir(''{"servico":"afastamento","dados":{"data_inicio":"2027-02-01","data_fim":"2027-02-10","motivo":"Provas finais"}}'')'); v_id := r ->> 'id';
  perform ok(st(r) = 'ok', 'Célia pede afastamento' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(511, 'pedido_abrir(''{"servico":"afastamento","dados":{"data_inicio":"2027-02-10","data_fim":"2027-02-01","motivo":"Provas finais"}}'')');
  perform ok(st(r) = 'invalido', 'o fim não vem antes do começo');
  perform ok(st(como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'pedir_info', 'nota', 'Quem cobre o ensaio?')))) = 'ok' and como(511, format('pedido_ver(%L)', proto(v_id))) #>> '{pedido,estado}' = 'aguarda_resposta', 'o gestor pergunta');
  perform ok(st(como(501, format('pedido_responder(%L)', jsonb_build_object('id', v_id, 'texto', 'Eu respondo por ela')))) = 'sem_permissao', 'só quem pediu responde');
  perform ok(st(como(511, format('pedido_responder(%L)', jsonb_build_object('id', v_id, 'texto', 'O Nilo cobre')))) = 'ok' and como(511, format('pedido_ver(%L)', proto(v_id))) #>> '{pedido,estado}' = 'em_aprovacao', 'e a resposta devolve a vez');
  perform ok(st(como(501, format('pedido_cancelar(%L)', v_id))) in ('sem_permissao', 'nao_encontrado'), 'o gestor não cancela o pedido dela');
  perform ok(st(como(511, format('pedido_cobrar(%L)', v_id))) = 'ok' and st(como(511, format('pedido_cobrar(%L)', v_id))) = 'cedo', 'cobrar, uma vez por dia');
  perform ok(st(como(531, format('pedido_cobrar(%L)', v_id))) = 'nao_encontrado', 'outra equipe não cobra');
  perform ok(st(como(511, format('pedido_cancelar(%L)', v_id), 'con-1')) = 'so_no_portal' and st(como(511, format('pedido_cancelar(%L)', v_id))) = 'ok', 'ela cancela, o conector dela não');
  perform ok(como(511, format('pedido_ver(%L)', proto(v_id))) #>> '{pedido,estado}' = 'cancelado', 'cancelado');

  raise notice 'Encaminhar e assumir';
  r := como(512, 'pedido_abrir(''{"servico":"acesso","item_id":"cofrinho","motivo":"Guardar a chave do ensaio"}'')'); v_id := r ->> 'id';
  r := como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'encaminhar', 'para', 531, 'nota', 'Veja você')));
  perform ok(st(r) = 'invalido' and r ->> 'campo' = 'para', 'não encaminha a quem não responde por nada disso');
  perform ok(st(como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'encaminhar', 'para', 512, 'nota', 'Decida você mesmo')))) = 'invalido', 'nem a quem pediu');
  r := como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'encaminhar', 'para', 4, 'nota', 'Estou fora')));
  perform ok(st(r) = 'ok' and (select aprovadores from solicitacao_etapas where solicitacao_id::text = v_id and estado = 'aberta') = array[4], 'encaminha à Ana, que passa a decidir');
  perform ok(st(como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar')))) <> 'ok', 'e quem encaminhou já não decide');
  perform ok(st(como(531, format('pedido_assumir(%L)', v_id))) = 'nao_encontrado' and st(como(17, format('pedido_assumir(%L)', v_id))) = 'ok', 'o Pessoal assume, outra equipe não');

  raise notice 'Só os meus, só a minha fila';
  r := como(511, 'pedidos_meus(null)');
  perform ok(st(r) = 'ok' and not exists (select 1 from jsonb_array_elements(r -> 'pedidos') x where x #>> '{de,registro}' <> '511' and x #>> '{para,registro}' <> '511'), 'Meus pedidos: só os meus');
  r := como(531, 'pedidos_atendimento(''{"estado":"todos"}'')');
  perform ok(st(r) = 'ok' and jsonb_array_length(r -> 'pedidos') = 0 and r ->> 'vejo_todos' = 'false', 'a fila de quem não atende é vazia');
  r := como(521, 'pedidos_atendimento(''{"estado":"todos"}'')');
  perform ok(jsonb_array_length(r -> 'pedidos') > 0 and not exists (select 1 from jsonb_array_elements(r -> 'pedidos') x where x -> 'item' = 'null'::jsonb), 'a da dona: só pedidos dos sistemas dela');
  perform ok(como(17, 'pedidos_atendimento(null)') ->> 'vejo_todos' = 'true', 'o Pessoal vê todos');

  raise notice 'Quem está fora, quem saiu, e o prazo';
  insert into agenda_ausencias (registro, tipo, inicio, fim, dia_inteiro) values (501, 'ferias', now() - interval '1 day', now() + interval '5 days', true);
  r := como(511, 'pedido_previa(''{"servico":"acesso","item_id":"cofrinho"}'')');
  perform ok(r #>> '{etapas,0,troca,0,de,registro}' = '501' and r #>> '{etapas,0,pessoas,0,registro}' = '4' and position('ferias' in r::text) = 0 and position('férias' in r::text) = 0, 'gestor de férias: decide o gestor dele, e o motivo não aparece');
  update membros set substituto_registro = 512 where registro = 501;
  r := como(511, 'pedido_previa(''{"servico":"acesso","item_id":"cofrinho"}'')');
  perform ok(r #>> '{etapas,0,pessoas,0,registro}' = '512', 'com substituto, decide ele');
  update membros set substituto_registro = null where registro = 501;
  delete from agenda_ausencias where registro = 501;
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"cofrinho","motivo":"Guardar outra chave"}'')'); v_id := r ->> 'id';
  update solicitacao_etapas set vence_em = now() - interval '1 hour' where solicitacao_id::text = v_id and estado = 'aberta';
  perform pedidos_escalar();
  perform ok(exists (select 1 from solicitacao_etapas where solicitacao_id::text = v_id and lembrada_em is not null and escalada_em is null) and exists (select 1 from notificacoes where registro = 501 and titulo like '%prazo vencido%'), 'venceu o prazo: um lembrete');
  n := (select count(*) from notificacoes where registro = 501);
  perform pedidos_escalar();
  perform ok(n = (select count(*) from notificacoes where registro = 501), 'e um só');
  update solicitacao_etapas set vence_em = now() - interval '20 days' where solicitacao_id::text = v_id and estado = 'aberta';
  perform pedidos_escalar();
  perform ok((select aprovadores @> array[501, 4] from solicitacao_etapas where solicitacao_id::text = v_id and estado = 'aberta'), 'o dobro do prazo: o próximo da linha também decide, e ninguém aprova sozinho');
  perform ok((select status from portal_solicitacoes where id::text = v_id) in ('aberta', 'em_analise'), 'o pedido continua esperando');
  perform como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'pedir_info', 'nota', 'Qual chave?')));
  set local session_replication_role = replica;
  update solicitacao_eventos set criado_em = now() - interval '15 days' where solicitacao_id::text = v_id and tipo = 'pediu_info';
  set local session_replication_role = origin;
  perform pedidos_escalar();
  perform ok(como(511, format('pedido_ver(%L)', proto(v_id))) #>> '{pedido,estado}' = 'expirado', 'quatorze dias sem resposta: expira');
  r := como(511, format('pedido_abrir(%L)', jsonb_build_object('servico', 'acesso', 'item_id', 'cofrinho', 'motivo', 'Agora com a resposta', 'refaz', proto(v_id))));
  perform ok(st(r) = 'ok' and (select refaz from portal_solicitacoes where id::text = r ->> 'id') is not null, 'e dá para refazer');

  raise notice 'Fluxos e serviços';
  r := como(17, 'fluxos_lista()');
  perform ok(st(r) = 'ok' and jsonb_array_length(r -> 'fluxos') >= 5 and r ->> 'pode_editar' = 'true', 'o Pessoal lista os caminhos');
  perform ok(st(como(511, 'fluxo_salvar(''{"nome":"Atalho","etapas":[]}'')')) = 'sem_permissao' and st(como(511, 'servico_salvar(''{"chave":"atalho","nome":"Atalho"}'')')) = 'sem_permissao', 'membro comum não muda caminho nem serviço');
  r := como(17, 'fluxo_salvar(''{"nome":"Só o gestor","etapas":[{"chave":"g","nome":"Gestor","quem":{"tipo":"gestor"},"regra":"um","sla_horas":24}]}'')');
  perform ok(st(r) = 'ok', 'o Pessoal cria um caminho');
  perform ok(st(como(17, 'servico_salvar(''{"chave":"carta","nome":"Carta de apoio","grupo":"Comprovar o que faço aqui"}'')')) = 'ok', 'e um serviço');
end $$;
