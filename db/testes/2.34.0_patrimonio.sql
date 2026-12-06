\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste da 2.34.0: registro do bem e IDs, histórico, desfazimento,
-- posse, campanhas de inventário e o manifesto autenticado. Rode no
-- banco do teste da 2.33.0 (a base, a v25, a 2.32.0, a 2.33.0 e o
-- teste dela), depois de aplicar a 2.34.0:
--   psql -d tp -f 2.34.0_patrimonio_ids_historico_campanhas.sql
--   psql -d tp -f testes/2.34.0_patrimonio.sql
-- ============================================================
create or replace function ok(cond boolean, txt text) returns void language plpgsql as $$
begin
  if cond then raise notice '  ok   %', txt;
  else raise exception 'FALHOU: %', txt; end if;
end $$;
create or replace function eu(p_reg integer, p_papel text default 'leitura') returns void language plpgsql as $$
begin
  perform set_config('teste.registro', coalesce(p_reg::text, ''), false);
  perform set_config('teste.papel', p_papel, false);
end $$;
create or replace function st(j jsonb) returns text language sql as $$ select j->>'status' $$;
create temporary table t34 (nome text primary key, v text);
create or replace function pega(p text) returns text language sql as $$ select v from t34 where nome = p $$;
create or replace function guarda(p text, v text) returns void language sql as $$
  insert into t34 values (p, v) on conflict (nome) do update set v = excluded.v $$;

-- 1. a migração ----------------------------------------------------------
do $$ begin
  perform ok(not exists (select 1 from patrimonio_itens where numero is null), 'todo bem tem número de registro');
  perform ok(patrimonio_registro_fmt(42) = 'PAT-0042', 'o registro se escreve PAT-0042');
  perform ok(not exists (select 1 from patrimonio_eventos where tipo = 'etiqueta'), 'os eventos de etiqueta viram eventos de ID');
  perform ok(not exists (select 1 from patrimonio_eventos where tipo = 'relato' and publico), 'relato nunca é público');
  perform ok(exists (select 1 from doc_series where prefixo = 'DIR' and titulo = 'MANIFESTO DE MOVIMENTAÇÃO DE PATRIMÔNIO'), 'a série do manifesto existe');
  perform ok((select count(*) from patrimonio_campanha_itens) >= (select count(*) from patrimonio_inventario_respostas),
    'as respostas da 2.33.0 viram conferências');
end $$;

-- 2. vários IDs num bem --------------------------------------------------
do $$ declare r jsonb; v_id uuid; c text[]; begin
  perform eu(23);
  r := patrimonio_etiquetas_gerar('comum','grande',12);
  select array_agg(e->>'codigo' order by e->>'codigo') into c from jsonb_array_elements(r->'etiquetas') e;
  perform guarda('c' || i, c[i]) from generate_series(1, 12) i;
  perform eu(11);
  r := patrimonio_item_salvar(jsonb_build_object('tipo','equipe','descricao','Estação de EEG','foto_path','x/eeg.jpg','danos',false,
    'local','Sala 2','responsavel_registro',11,'etiqueta_codigo',pega('c1')));
  v_id := (r->>'id')::uuid; perform guarda('eeg', v_id::text);
  perform eu(31); perform ok(st(patrimonio_decidir(v_id, true)) = 'ok', 'a coordenação aprova a estação');
  perform eu(23);
  perform ok(st(patrimonio_id_agregar(v_id, pega('c2'))) = 'sem_parte', 'do segundo ID em diante, diga a parte');
  perform ok(st(patrimonio_id_agregar(v_id, pega('c2'), 'Amplificador')) = 'ok', 'segundo ID, no amplificador');
  perform ok(st(patrimonio_id_agregar(v_id, pega('c3'), 'Touca e cabos')) = 'ok', 'terceiro ID, na touca');
  perform ok(st(patrimonio_id_parte(v_id, pega('c1'), 'Computador')) = 'ok', 'o primeiro ID ganha nome de parte');
  perform ok(jsonb_array_length(patrimonio_item_json((select i from patrimonio_itens i where id = v_id))->'ids') = 3, 'o bem tem três IDs');
  perform ok(patrimonio_item_json((select i from patrimonio_itens i where id = v_id))->>'codigo' = pega('c1'), 'o ID das listas é o mais antigo');
  -- qualquer um dos IDs leva ao mesmo bem
  r := patrimonio_consultar(pega('c2'));
  perform ok(st(r) = 'ok' and r->'item'->>'parte' = 'Amplificador' and r->'item'->>'registro' like 'PAT-%'
    and jsonb_array_length(r->'item'->'ids') = 3, 'a consulta por um ID mostra a parte, o registro e os outros IDs');
  perform ok(st(patrimonio_etiqueta_substituir(v_id, pega('c4'), 'teste')) = 'varios_ids', 'o nome antigo recusa quando há mais de um ID');
  perform ok(st(patrimonio_id_substituir(v_id, pega('c2'), pega('c4'), 'Etiqueta rasgada')) = 'ok', 'troca o ID do amplificador');
  perform ok((select parte from patrimonio_etiquetas where codigo = pega('c4')) = 'Amplificador', 'o novo ID fica na mesma parte');
  r := patrimonio_consultar(pega('c2'));
  perform ok(st(r) = 'identificacao_comprometida' and r->>'nova' = pega('c4'), 'o ID antigo aponta o novo');
  perform ok(st(patrimonio_id_substituir(v_id, pega('c5'), pega('c6'), null)) = 'id_de_outro_bem', 'só troca ID deste bem');
  perform ok(st(patrimonio_id_retirar(v_id, pega('c3'), '')) = 'sem_motivo', 'retirar pede motivo');
  perform ok(st(patrimonio_id_retirar(v_id, pega('c3'), 'A touca foi para o descarte')) = 'ok', 'retira o ID da touca');
  perform ok(st(patrimonio_consultar(pega('c3'))) = 'id_retirado', 'a consulta do ID retirado diz que ele não identifica mais o bem');
  perform eu(4);
  perform ok(st(patrimonio_id_agregar(v_id, pega('c7'), 'Outra')) = 'sem_permissao', 'quem não cuida do bem não agrega ID');
  -- as listas não quebram com vários IDs
  perform eu(23);
  perform ok(st(patrimonio_listar()) = 'ok', 'a lista sai com bens de vários IDs');
  perform ok(patrimonio_item_email(v_id)->>'ids' like '%(Amplificador)%', 'o e-mail mostra os IDs com as partes');
  perform ok(st(patrimonio_responsaveis_membro(11)) = 'ok', 'o desligamento lista sem repetir o bem');
  perform ok(jsonb_array_length(patrimonio_responsaveis_membro(11)->'itens') =
    (select count(*) from patrimonio_itens where responsavel_registro = 11 and tipo <> 'pessoal' and estado in ('ativo','manutencao','perdido','pendente')),
    'um bem por linha no desligamento');
end $$;

-- 3. o histórico -----------------------------------------------------------
do $$ declare v_id uuid := pega('eeg')::uuid; h jsonb; p jsonb; begin
  perform eu(4);
  perform ok(st(patrimonio_registrar(v_id, 'comentario', '{"texto":"Cabo de rede trocado pelo laboratório","publico":true}')) = 'ok', 'comentário público');
  perform ok(st(patrimonio_registrar(v_id, 'comentario', '{"texto":"Senha do computador com a coordenação","publico":false}')) = 'ok', 'comentário só no SOMA');
  perform ok(st(patrimonio_registrar(v_id, 'comentario', '{"texto":" "}')) = 'sem_texto', 'comentário vazio não entra');
  perform ok(st(patrimonio_registrar(v_id, 'dano', '{"descricao":"Trinca na carcaça do amplificador"}')) = 'ok', 'qualquer membro registra dano');
  perform ok((select danos from patrimonio_itens where id = v_id), 'o dano marca o bem');
  perform ok(st(patrimonio_registrar(v_id, 'manutencao', '{"descricao":"Troca da carcaça"}')) = 'sem_permissao', 'manutenção é de quem cuida do bem');
  perform eu(11);
  perform ok(st(patrimonio_registrar(v_id, 'calibracao', jsonb_build_object('data',current_date,'validade',current_date - 1))) = 'validade_invalida',
    'a validade da calibração vem depois dela');
  perform ok(st(patrimonio_registrar(v_id, 'calibracao', jsonb_build_object('data',current_date,'executor','Lab. de Metrologia','certificado','CAL-221',
    'validade',current_date + 365))) = 'ok', 'o responsável registra a calibração');
  perform ok((select calibracao_validade from patrimonio_itens where id = v_id) = current_date + 365, 'a validade da calibração fica no bem');
  perform eu(23);
  perform ok(st(patrimonio_estado_definir(v_id, 'manutencao', 'Aguardando a carcaça nova')) = 'ok', 'inativo, aguardando manutenção');
  perform ok(st(patrimonio_movimentacao_pedir(jsonb_build_object('item_id',v_id,'local_destino','Feira','responsavel_registro',23,
    'prazo_ate',current_date + 5))) = 'nao_encontrado', 'bem em manutenção não se movimenta');
  perform ok(st(patrimonio_registrar(v_id, 'manutencao', jsonb_build_object('descricao','Carcaça trocada','executor','Oficina do DELT',
    'reparou_danos',true,'concluida',true))) = 'ok', 'a manutenção concluída');
  perform ok((select estado = 'ativo' and not danos from patrimonio_itens where id = v_id), 'o bem volta à operação, sem danos');
  h := patrimonio_item_historico(v_id);
  perform ok(exists (select 1 from jsonb_array_elements(h->'eventos') e where e->>'tipo' = 'comentario' and not (e->>'publico')::boolean),
    'o SOMA mostra o comentário interno');
  p := patrimonio_consultar(pega('c1'));
  perform ok(not exists (select 1 from jsonb_array_elements(p->'item'->'historico') e where e->>'texto' like 'Senha%'),
    'a consulta pública não mostra o comentário interno');
  perform ok(exists (select 1 from jsonb_array_elements(p->'item'->'historico') e where e->>'tipo' = 'calibracao'),
    'a consulta pública mostra a calibração');
  perform ok(exists (select 1 from jsonb_array_elements(p->'item'->'historico') e where e->>'texto' like 'ID % substituído por %'),
    'e a troca de ID');
  perform ok(not exists (select 1 from jsonb_array_elements(p->'item'->'historico') e where e ? 'membro'), 'a consulta pública não diz quem registrou');
  -- o relato da consulta fica só no SOMA
  perform ok(st(patrimonio_identificacao_sinalizar(pega('c1'), 'Achei no corredor', 'encontrado', null)) = 'ok', 'um relato');
  p := patrimonio_consultar(pega('c1'));
  perform ok(not exists (select 1 from jsonb_array_elements(p->'item'->'historico') e where e->>'tipo' = 'relato'), 'o relato não aparece na consulta');
end $$;

-- 4. acessórios, desfazimento e posse ---------------------------------------
do $$ declare r jsonb; v_p uuid; v_a uuid; v_pes uuid; begin
  perform eu(23);
  r := patrimonio_item_salvar(jsonb_build_object('tipo','equipe','descricao','Fonte de bancada','foto_path','x/f.jpg','danos',false,'local','Sala 4'));
  v_p := (r->>'id')::uuid; perform eu(31); perform patrimonio_decidir(v_p, true, null, pega('c8'));
  perform eu(23);
  r := patrimonio_item_salvar(jsonb_build_object('tipo','equipe','descricao','Cabos da fonte','foto_path','x/fc.jpg','danos',false,'principal_id',v_p));
  v_a := (r->>'id')::uuid; perform eu(31); perform patrimonio_decidir(v_a, true);
  perform eu(23);
  perform ok(st(patrimonio_estado_definir(v_a, 'manutencao', 'Conector solto')) = 'ok', 'o acessório fica inativo');
  perform ok(exists (select 1 from patrimonio_eventos where item_id = v_p and texto like 'Acessório Cabos da fonte: inativo%'),
    'o principal registra que o acessório ficou inativo');
  perform ok(st(patrimonio_estado_definir(v_p, 'baixado', 'Queimou')) = 'sem_forma', 'o desfazimento pede a forma');
  perform ok(st(patrimonio_estado_definir(v_p, 'baixado', 'Queimou sem conserto', 'descarte')) = 'ok', 'desfazimento por descarte');
  perform ok((select principal_id is null from patrimonio_itens where id = v_a), 'o acessório se separa do bem desfeito');
  perform ok(exists (select 1 from patrimonio_eventos where item_id = v_a and texto like 'Separado de Fonte de bancada%'), 'e o histórico dele diz por quê');
  r := patrimonio_consultar(pega('c8'));
  perform ok(st(r) = 'desfeito' and r->'item'->>'forma_txt' = 'Descarte' and r->'item'->>'motivo' = 'Queimou sem conserto',
    'a consulta do bem desfeito mostra a forma e o motivo');
  perform ok(st(patrimonio_estado_definir(v_p, 'ativo', 'volta')) = 'nao_encontrado', 'o desfazimento é definitivo');
  perform ok(st(patrimonio_registrar(v_p, 'dano', '{"descricao":"x"}')) = 'desfeito', 'o bem desfeito só recebe comentário');
  -- posse: o bem pessoal passa a ser da equipe
  perform eu(17);
  r := patrimonio_item_salvar(jsonb_build_object('tipo','pessoal','descricao','Multímetro','foto_path','x/m.jpg','danos',false,
    'responsavel_registro',17,'etiqueta_codigo',pega('c9')));
  v_pes := (r->>'id')::uuid;
  perform ok(st(patrimonio_incorporar(v_pes, 'Doado à equipe')) = 'sem_permissao', 'só a coordenação incorpora');
  perform eu(23);
  perform ok(st(patrimonio_incorporar(v_pes, '')) = 'sem_motivo', 'a incorporação pede o motivo');
  r := patrimonio_incorporar(v_pes, 'Doado pela Carla à equipe');
  perform ok(st(r) = 'ok' and r->'trocar_ids'->0->>'codigo' = pega('c9'), 'incorporado; o ID amarelo vem para ser trocado por azul');
  perform ok((select tipo from patrimonio_itens where id = v_pes) = 'equipe', 'o bem passa a ser da equipe');
  perform ok(exists (select 1 from patrimonio_eventos where item_id = v_pes and tipo = 'posse' and publico), 'a transferência de posse está no histórico público');
  perform ok(exists (select 1 from patrimonio_envios where dados->>'tipo' = 'posse' and dados->>'id' = v_pes::text), 'quem era dono recebe um e-mail');
end $$;

-- 5. movimentação e manifesto -------------------------------------------------
do $$ declare r jsonb; v_id uuid := pega('eeg')::uuid; v_mov uuid; v_cod text; v_cod2 text; v jsonb; begin
  perform eu(4);
  r := patrimonio_movimentacao_pedir(jsonb_build_object('item_id',v_id,'local_destino','Escola de Engenharia, bloco 1','responsavel_registro',4,
    'prazo_ate',current_date + 10,'motivo','Demonstração'));
  v_mov := (r->>'id')::uuid; perform guarda('mov', v_mov::text);
  perform ok(st(patrimonio_movimentacao_manifesto(v_mov)) = 'nao_aprovada', 'sem aprovação, não há manifesto');
  perform eu(11); perform ok(st(patrimonio_movimentacao_decidir(v_mov, true)) = 'ok', 'o responsável aprova');
  perform ok(st(patrimonio_movimentacao_manifesto(v_mov)) = 'nao_aprovada', 'com uma aprovação só, ainda não');
  perform eu(23); perform ok(st(patrimonio_movimentacao_decidir(v_mov, true)) = 'ok', 'a coordenação aprova');
  v_cod := (select manifesto_codigo from patrimonio_movimentacoes where id = v_mov);
  perform ok(v_cod is not null and exists (select 1 from doc_emitidos where codigo = v_cod and tipo = 'manifesto' and documento like 'NRO-DIR-%'),
    'aprovada, o manifesto é emitido em doc_emitidos');
  perform ok((select local from patrimonio_itens where id = v_id) = 'Sala 2', 'aprovar não leva o bem: ele espera a saída');
  perform ok(not ((select dados from doc_emitidos where codigo = v_cod) ? 'responsavel_mov_contato'), 'o manifesto não guarda contatos');
  perform eu(4);
  r := patrimonio_movimentacao_manifesto(v_mov);
  perform ok(st(r) = 'ok' and r->'autenticacao'->>'codigo' = v_cod and r->'mov'->>'destino' = 'Escola de Engenharia, bloco 1',
    'quem leva baixa o manifesto, com o código verificador');
  perform eu(17); perform ok(st(patrimonio_movimentacao_manifesto(v_mov)) = 'sem_permissao', 'quem não participa não baixa');
  perform eu(null);
  v := doc_validar(v_cod);
  perform ok(st(v) = 'ok' and v->>'tipo' = 'manifesto' and v->>'situacao' = 'autentico' and v->'movimentacao'->>'estado' = 'aprovada'
    and v->'movimentacao'->>'saida_em' is null, 'o auth valida o manifesto e mostra que ainda não saiu');
  perform eu(17); perform ok(st(patrimonio_movimentacao_saida(v_mov)) = 'sem_permissao', 'quem não participa não registra a saída');
  perform ok(st(patrimonio_movimentacao_concluir(v_mov, null)) <> 'ok', 'não volta sem ter saído');
  perform eu(4);
  perform ok(st(patrimonio_movimentacao_concluir(v_mov, null)) = 'sem_saida', 'o retorno pede a saída antes');
  perform ok(st(patrimonio_movimentacao_saida(v_mov)) = 'ok', 'quem leva registra a saída');
  perform ok(st(patrimonio_movimentacao_saida(v_mov)) = 'ja_saiu', 'uma saída só');
  perform ok((select local from patrimonio_itens where id = v_id) = 'Escola de Engenharia, bloco 1', 'na saída o bem vai para o destino');
  perform ok(st(patrimonio_movimentacao_cancelar(v_mov)) = 'fora_de_aprovacao', 'depois da saída não se cancela: registra-se o retorno');
  -- prorrogação: sai um manifesto novo e o antigo aponta para ele
  perform ok(st(patrimonio_movimentacao_prorrogar(v_mov, current_date + 20)) = 'ok', 'pede prorrogação');
  perform eu(11); perform patrimonio_movimentacao_decidir(v_mov, true);
  perform eu(31); perform ok(st(patrimonio_movimentacao_decidir(v_mov, true)) = 'ok', 'prorrogação aprovada');
  v_cod2 := (select manifesto_codigo from patrimonio_movimentacoes where id = v_mov);
  perform ok(v_cod2 <> v_cod, 'novo manifesto com o novo prazo');
  perform eu(null);
  v := doc_validar(v_cod);
  perform ok(v->>'situacao' = 'revogado' and v->>'revogado_motivo' like '%' || v_cod2 || '%' and v->'movimentacao'->>'substituto' = v_cod2,
    'o manifesto antigo diz qual vale');
  perform eu(4);
  perform ok(st(patrimonio_movimentacao_concluir(v_mov, null)) = 'ok', 'retorno registrado');
  perform ok((select local from patrimonio_itens where id = v_id) = 'Sala 2', 'o bem volta à origem');
  perform eu(null);
  v := doc_validar(v_cod2);
  perform ok(v->>'situacao' = 'autentico' and v->'movimentacao'->>'estado' = 'concluida' and v->'movimentacao'->>'retornada_em' is not null,
    'o manifesto vigente continua autêntico e mostra o retorno');
  perform eu(4);
  perform ok(jsonb_array_length(patrimonio_movimentacao_manifesto(v_mov)->'registros') >= 5, 'o manifesto traz os registros no SOMA');
  -- cancelar a aprovada que não saiu revoga o manifesto
  r := patrimonio_movimentacao_pedir(jsonb_build_object('item_id',v_id,'local_destino','Congresso','responsavel_registro',4,'prazo_ate',current_date + 3));
  v_mov := (r->>'id')::uuid;
  perform eu(11); perform patrimonio_movimentacao_decidir(v_mov, true);
  perform eu(31); perform patrimonio_movimentacao_decidir(v_mov, true);
  v_cod := (select manifesto_codigo from patrimonio_movimentacoes where id = v_mov);
  perform eu(4); perform ok(st(patrimonio_movimentacao_cancelar(v_mov)) = 'ok', 'cancela antes da saída');
  perform ok((select revogado_em is not null from doc_emitidos where codigo = v_cod), 'o manifesto da cancelada é revogado');
  -- aprovada que não saiu até o prazo expira
  r := patrimonio_movimentacao_pedir(jsonb_build_object('item_id',v_id,'local_destino','Oficina','responsavel_registro',4,'prazo_ate',current_date + 1));
  v_mov := (r->>'id')::uuid;
  perform eu(11); perform patrimonio_movimentacao_decidir(v_mov, true);
  perform eu(31); perform patrimonio_movimentacao_decidir(v_mov, true);
  update patrimonio_movimentacoes set prazo_ate = current_date - 1 where id = v_mov;
  perform eu(null); perform patrimonio_emails_lote(1);
  perform ok((select estado from patrimonio_movimentacoes where id = v_mov) = 'expirada', 'sem saída até o prazo, expira');
  perform ok((select d.revogado_em is not null from doc_emitidos d join patrimonio_movimentacoes m on m.manifesto_codigo = d.codigo where m.id = v_mov),
    'e o manifesto deixa de valer');
end $$;

-- 6. campanhas de inventário --------------------------------------------------
do $$ declare r jsonb; v_c uuid; v_eeg uuid := pega('eeg')::uuid; v_osc uuid; v_n integer; begin
  select id into v_osc from patrimonio_itens where tipo = 'equipe' and estado = 'ativo' and id <> v_eeg and principal_id is null order by numero limit 1;
  perform eu(4);
  perform ok(st(patrimonio_campanha_criar('{"titulo":"x","termina_em":"2099-01-01","itens":[]}')) = 'sem_permissao', 'só a coordenação abre campanha');
  perform eu(23);
  perform ok(st(patrimonio_campanha_criar(jsonb_build_object('titulo','Inventário','termina_em',current_date + 20,'itens','[]'::jsonb))) = 'sem_itens',
    'a campanha precisa de bens');
  perform ok(st(patrimonio_campanha_criar(jsonb_build_object('titulo','Inventário','termina_em',current_date + 20,
    'itens',jsonb_build_array(jsonb_build_object('item_id',v_eeg,'designado',99999))))) = 'item_ou_membro_invalido', 'designado precisa ser membro ativo');
  delete from patrimonio_envios;
  r := patrimonio_campanha_criar(jsonb_build_object('titulo','Inventário do 2º semestre','termina_em',current_date + 20,'instrucoes','Confira o número de série',
    'itens',jsonb_build_array(jsonb_build_object('item_id',v_eeg,'designado',4), jsonb_build_object('item_id',v_osc,'designado',17))));
  v_c := (r->>'id')::uuid; perform guarda('camp', v_c::text);
  perform ok(st(r) = 'ok' and (r->>'itens')::integer = 2, 'campanha aberta com dois bens');
  perform ok((select count(*) from patrimonio_envios where dados->>'tipo' = 'campanha') = 2, 'cada pessoa designada recebe um e-mail');
  perform ok(jsonb_array_length((select dados->'itens' from patrimonio_envios where dados->>'tipo' = 'campanha' and para_nome like 'Ana%')) = 1,
    'com os bens dela');
  -- quem vê o quê
  perform eu(4);
  r := patrimonio_campanhas_listar();
  perform ok(jsonb_array_length(r->'campanhas'->0->'itens') = 1 and (r->'campanhas'->0->>'meus_pendentes')::integer = 1, 'o membro vê só os bens dele');
  perform ok((select (patrimonio_listar()->>'conferencias')::integer) = 1, 'e a conferência que espera por ele');
  perform eu(11); perform ok(jsonb_array_length(patrimonio_campanhas_listar()->'campanhas') = 0, 'quem não foi designado não vê a campanha');
  perform ok(st(patrimonio_conferencia_registrar(v_c, v_eeg, '{"situacao":"no_local","conservacao":"bom"}')) = 'sem_permissao',
    'só confere quem foi designado');
  perform eu(4);
  perform ok(st(patrimonio_inventario_conferir(v_c, pega('c4'))) = 'ok' and patrimonio_inventario_conferir(v_c, pega('c4'))->>'id' = v_eeg::text,
    'qualquer ID do bem o encontra na campanha');
  perform ok(st(patrimonio_conferencia_registrar(v_c, v_eeg, '{"situacao":"no_local"}')) = 'sem_conservacao', 'a situação pede o estado de conservação');
  perform ok(st(patrimonio_conferencia_registrar(v_c, v_eeg, '{"situacao":"outro_local","conservacao":"bom"}')) = 'sem_local', 'fora do lugar, diga onde');
  perform ok(st(patrimonio_conferencia_registrar(v_c, v_eeg, '{"situacao":"no_local","conservacao":"danificado"}')) = 'sem_comentario',
    'danificado pede a descrição');
  perform ok(st(patrimonio_conferencia_registrar(v_c, v_eeg, '{"situacao":"outro_local","conservacao":"desgaste","local":"Sala 5","comentario":"Na bancada"}')) = 'ok',
    'conferido em outro local');
  perform ok((select local from patrimonio_itens where id = v_eeg) = 'Sala 5', 'o bem passa a constar onde foi achado');
  perform ok(exists (select 1 from patrimonio_eventos where item_id = v_eeg and tipo = 'inventario' and publico and texto like '%Sala 5%'),
    'a conferência entra no histórico');
  -- lembretes progressivos para quem não conferiu
  perform eu(null);
  delete from patrimonio_envios;
  perform patrimonio_emails_lote(1);
  perform ok(not exists (select 1 from patrimonio_envios where dados->>'tipo' = 'campanha_lembrete'), 'acabou de ser avisada: sem lembrete hoje');
  update patrimonio_campanha_membros set designado_em = now() - interval '7 days' where campanha_id = v_c;
  perform patrimonio_emails_lote(1);
  perform ok((select count(*) from patrimonio_envios where dados->>'tipo' = 'campanha_lembrete') = 1, 'uma semana depois, um lembrete a quem falta');
  perform ok((select para_nome from patrimonio_envios where dados->>'tipo' = 'campanha_lembrete') like 'Carla%', 'só para quem ainda deve');
  perform patrimonio_emails_lote(1);
  perform ok((select count(*) from patrimonio_envios where dados->>'tipo' = 'campanha_lembrete') = 1, 'no mesmo dia, não repete');
  perform ok(patrimonio_lembrete_intervalo(20) = 7 and patrimonio_lembrete_intervalo(10) = 3 and patrimonio_lembrete_intervalo(5) = 2
    and patrimonio_lembrete_intervalo(1) = 1 and patrimonio_lembrete_intervalo(-3) = 1, 'o intervalo encurta com o prazo');
  -- passado o prazo: todo dia, e a coordenação também
  update patrimonio_campanhas set termina_em = current_date - 2 where id = v_c;
  update patrimonio_campanha_membros set ultimo_lembrete_em = now() - interval '1 day' where campanha_id = v_c;
  delete from patrimonio_envios;
  perform patrimonio_emails_lote(1);
  perform ok((select assunto from patrimonio_envios where dados->>'tipo' = 'campanha_lembrete') like 'Conferência de inventário atrasada%', 'lembrete de atraso');
  perform ok((select count(*) from patrimonio_envios where dados->>'tipo' = 'campanha_atraso') >= 1, 'a coordenação é avisada do atraso');
  v_n := (select count(*) from patrimonio_envios where dados->>'tipo' = 'campanha_atraso');
  perform patrimonio_emails_lote(1);
  perform ok((select count(*) from patrimonio_envios where dados->>'tipo' = 'campanha_atraso') = v_n, 'uma vez por dia');
  -- não encontrado avisa a coordenação
  perform eu(17);
  perform ok(st(patrimonio_conferencia_registrar(v_c, v_osc, '{"situacao":"nao_encontrado","comentario":"Não está no armário"}')) = 'ok', 'não encontrado');
  perform ok(exists (select 1 from patrimonio_envios where dados->>'tipo' = 'inventario_alerta' and dados->>'situacao' = 'nao_encontrado'),
    'a coordenação é avisada do bem não encontrado');
  perform eu(23);
  r := patrimonio_campanhas_listar();
  perform ok((r->'campanhas'->0->>'conferidos')::integer = 2 and (r->'campanhas'->0->>'nao_encontrados')::integer = 1, 'o progresso da campanha');
  perform ok(jsonb_array_length(r->'campanhas'->0->'membros') = 2, 'a coordenação vê cada pessoa, com os lembretes');
  perform ok(st(patrimonio_campanha_encerrar(v_c)) = 'ok', 'encerra');
  perform eu(4);
  perform ok(st(patrimonio_conferencia_registrar(v_c, v_eeg, '{"situacao":"no_local","conservacao":"bom"}')) = 'campanha_encerrada', 'encerrada, não recebe mais');
end $$;

-- 7. permissões ---------------------------------------------------------------
do $$ begin
  perform ok(not has_function_privilege('anon', 'public.patrimonio_registrar(uuid,text,jsonb)', 'execute'), 'anônimo não registra');
  perform ok(not has_function_privilege('authenticated', 'public.patrimonio_manifesto_emitir(uuid,text)', 'execute'), 'ninguém emite manifesto direto');
  perform ok(has_function_privilege('anon', 'public.doc_validar(text)', 'execute'), 'o auth valida sem conta');
  perform ok(has_function_privilege('anon', 'public.patrimonio_consultar(text)', 'execute'), 'a consulta pública segue aberta');
end $$;

\echo '2.34.0: todas as asserções passaram'
