\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste da 2.33.0, o patrimônio corrigido. Rode num banco com a base
-- (esqueleto, Storage, 15.0 a 24.0), o grupo_por_nome da 2.19.1, a
-- coluna membros.telefone (a do banco real), a 2.32.0 e a 2.33.0
-- aplicadas. Da pasta db/, depois de preparar-base.sh:
--   createdb -T tbase tp
--   psql -d tp -c 'alter table membros add column if not exists telefone text'
--   (crie grupo_por_nome como na 2.19.1_reporte.sql)
--   psql -d tp -f 2.32.0_patrimonio.sql -f 2.33.0_patrimonio_etiquetas_e_conjuntos.sql
--   psql -d tp -f testes/2.33.0_patrimonio.sql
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

-- a coordenação: Diego (23) e Elis (31)
insert into grupos (nome, prefixo, ordem) values ('NRO_COORD_OFFICE', 'NCO', 7) on conflict (nome) do nothing;
update membros set grupos = array_append(grupos, 'NRO_COORD_OFFICE') where registro in (23, 31) and not grupos @> array['NRO_COORD_OFFICE'];
update membros set telefone = '(31) 99999-0000' where registro = 11;

-- 1. o código ---------------------------------------------------------
do $$ declare c text; n integer := 0; i integer; begin
  perform ok(patrimonio_codigo_normalizar('K394TW') is null, 'sem o dígito, não vale');
  for i in 1..300 loop
    c := patrimonio_codigo_novo();
    if c !~ '^[ACEFHJKMNPRTWXY][234679]{3}[ACEFHJKMNPRTWXY]{2}-[234679]$' or patrimonio_codigo_normalizar(c) <> c then n := n + 1; end if;
  end loop;
  perform ok(n = 0, '300 códigos sorteados no formato L000LL-D, com o dígito que confere');
  c := patrimonio_codigo_novo();
  perform ok(patrimonio_codigo_normalizar(lower(replace(c, '-', ' '))) = c, 'minúsculas e espaço se normalizam');
  -- um caractere trocado nunca forma outro código válido
  n := 0;
  for i in 1..7 loop
    if i = 7 or substr(c, i, 1) <> '-' then
      for c2 in 1..36 loop
        declare t text := overlay(replace(c,'-','') placing substr('ACEFHJKMNPRTWXY234679BDGILOQSUVZ0158', c2, 1) from i for 1);
        begin
          if t <> replace(c,'-','') and patrimonio_codigo_normalizar(t) is not null then n := n + 1; end if;
        end;
      end loop;
    end if;
  end loop;
  perform ok(n = 0, 'nenhuma troca de um caractere passa no dígito');
  -- dois vizinhos invertidos também não
  n := 0;
  for i in 1..6 loop
    declare r text := replace(c,'-',''); t text;
    begin
      t := substr(r,1,i-1) || substr(r,i+1,1) || substr(r,i,1) || substr(r,i+2);
      if t <> r and patrimonio_codigo_normalizar(t) is not null then n := n + 1; end if;
    end;
  end loop;
  perform ok(n = 0, 'nenhuma inversão de vizinhos passa no dígito');
end $$;

-- 2. lotes e etiquetas -------------------------------------------------
do $$ declare r jsonb; begin
  perform eu(4);
  perform ok(st(patrimonio_etiquetas_gerar('comum','grande',5)) = 'sem_permissao', 'quem não é da coordenação não gera etiquetas');
  perform eu(23);
  r := patrimonio_etiquetas_gerar('comum','grande',10);
  perform ok(st(r) = 'ok' and jsonb_array_length(r->'etiquetas') = 10, 'lote de 10 etiquetas comuns (azul e amarela, o mesmo arquivo)');
  perform ok(st(patrimonio_etiquetas_gerar('custodia','pequena',4)) = 'ok', 'lote de 4 vermelhas pequenas');
  r := patrimonio_etiquetas_gerar('equipe','pequena',3);
  perform ok(st(r) = 'ok' and (select tipo from patrimonio_lotes order by numero desc limit 1) = 'comum', 'pedir "equipe" gera da família comum');
  perform ok(st(patrimonio_etiquetas_gerar('comum','grande',501)) = 'invalido', 'no máximo 500 por lote');
  r := patrimonio_lotes_listar();
  perform ok(jsonb_array_length(r->'lotes') = 3, 'os lotes aparecem, com os códigos para reimprimir');
end $$;

-- 3. cadastro: o tipo decide as perguntas e a etiqueta se digita -------
create temp table ids(nome text primary key, id uuid, codigo text);
grant all on ids to public;
do $$ declare r jsonb; c_comum text; c_verm text; begin
  select codigo into c_comum from patrimonio_etiquetas where estado = 'estoque' and tipo = 'comum' and tamanho = 'grande' order by codigo limit 1;
  select codigo into c_verm from patrimonio_etiquetas where estado = 'estoque' and tipo = 'custodia' order by codigo limit 1;
  perform eu(11);
  perform ok(st(patrimonio_etiqueta_verificar('X','equipe')) = 'invalido', 'código mal digitado: inválido');
  perform ok(st(patrimonio_etiqueta_verificar(c_verm,'equipe')) = 'cor_errada', 'a vermelha não serve para bem da equipe');
  perform ok(st(patrimonio_etiqueta_verificar(c_comum,'pessoal')) = 'ok', 'a comum serve para bem pessoal');
  perform ok(st(patrimonio_etiqueta_verificar(replace(lower(c_comum),'-',''),'equipe')) = 'ok', 'digitada sem traço e em minúsculas');
  -- bem da equipe: foto, danos, origem; fica pendente
  r := patrimonio_item_salvar(jsonb_build_object('tipo','equipe','descricao','Osciloscópio','foto_path','x/1.jpg','danos',false,
    'local','Bancada 2','origem','Projeto NEBULA','responsavel_registro','11','etiqueta_codigo',c_comum));
  perform ok(st(r) = 'ok' and (r->>'aprovacao')::boolean and r->>'codigo' = c_comum, 'bem da equipe registrado, aguardando aprovação');
  insert into ids values ('osc', (r->>'id')::uuid, c_comum);
  perform ok((select estado from patrimonio_etiquetas where codigo = c_comum) = 'reservada', 'a etiqueta fica reservada até a aprovação');
  perform ok(st(patrimonio_etiqueta_verificar(c_comum,'equipe')) = 'em_uso', 'a mesma etiqueta não serve duas vezes');
  perform ok((select count(*) from patrimonio_envios where assunto like 'Cadastro%aguarda%') = 2, 'a coordenação recebe o aviso do cadastro');
  -- bem pessoal: sem origem e sem aprovação, com dono
  perform ok(st(patrimonio_item_salvar(jsonb_build_object('tipo','pessoal','descricao','Notebook','foto_path','x/2.jpg','danos',false))) = 'sem_proprietario',
    'bem pessoal pede o dono');
  r := patrimonio_item_salvar(jsonb_build_object('tipo','pessoal','descricao','Notebook','foto_path','x/2.jpg','danos',false,'origem','Bolsa',
    'responsavel_externo','Fulana de Tal','responsavel_email','fulana@x.org'));
  perform ok(st(r) = 'ok' and not (r->>'aprovacao')::boolean, 'bem pessoal de alguém de fora entra direto');
  insert into ids values ('note', (r->>'id')::uuid, null);
  perform ok((select origem from patrimonio_itens where id = (r->>'id')::uuid) is null and
    (select estado from patrimonio_itens where id = (r->>'id')::uuid) = 'ativo', 'bem pessoal não guarda origem do recurso');
  perform ok(st(patrimonio_item_salvar(jsonb_build_object('tipo','equipe','descricao','Sem danos','foto_path','x/3.jpg'))) = 'sem_danos', 'a pergunta dos danos é obrigatória');
  perform ok(st(patrimonio_item_salvar(jsonb_build_object('tipo','equipe','descricao','Sem foto','danos',false))) = 'sem_foto', 'a foto é obrigatória');
  -- comodato: proprietário, número, guarda; etiqueta vermelha
  perform ok(st(patrimonio_item_salvar(jsonb_build_object('tipo','comodato','descricao','Eletromiógrafo','foto_path','x/4.jpg','danos',false))) = 'comodato_incompleto',
    'comodato pede organização, número e guarda');
  r := patrimonio_item_salvar(jsonb_build_object('tipo','comodato','descricao','Eletromiógrafo','foto_path','x/4.jpg','danos',true,'danos_descricao','Risco na tampa',
    'organizacao_proprietaria','UFMG','numero_patrimonio','123456','instrucoes_guarda','Armário trancado','responsavel_registro','17','local','Sala 3',
    'etiqueta_codigo',c_verm));
  perform ok(st(r) = 'ok' and r->>'codigo' = c_verm, 'comodato com a etiqueta vermelha');
  insert into ids values ('emg', (r->>'id')::uuid, c_verm);
  perform ok((select estado from patrimonio_etiquetas where codigo = c_verm) = 'ativa', 'comodato não passa por aprovação');
end $$;

-- 4. aprovação ------------------------------------------------------------
do $$ declare v uuid := (select id from ids where nome = 'osc'); begin
  perform eu(11);
  perform ok(st(patrimonio_decidir(v, true)) = 'sem_permissao', 'quem cadastrou não aprova');
  perform eu(23);
  perform ok(st(patrimonio_decidir(v, false)) = 'sem_motivo', 'recusa pede motivo');
  perform ok(st(patrimonio_decidir(v, true)) = 'ok', 'a coordenação aprova');
  perform ok((select estado from patrimonio_itens where id = v) = 'ativo'
    and (select estado from patrimonio_etiquetas where item_id = v) = 'ativa', 'aprovado, a etiqueta passa a valer');
end $$;

-- 5. conjuntos -------------------------------------------------------------
do $$ declare r jsonb; v uuid := (select id from ids where nome = 'osc'); c text; begin
  select codigo into c from patrimonio_etiquetas where estado = 'estoque' and tipo = 'comum' order by codigo limit 1;
  perform eu(23);
  -- um periférico já nasce no conjunto: herda o local do principal
  r := patrimonio_item_salvar(jsonb_build_object('tipo','equipe','descricao','Ponteira 10x','foto_path','x/5.jpg','danos',false,
    'local','Outro lugar','principal_id',v,'etiqueta_codigo',c));
  perform ok(st(r) = 'ok' and (select local from patrimonio_itens where id = (r->>'id')::uuid) = 'Bancada 2', 'o acessório herda o local do principal');
  insert into ids values ('ponta', (r->>'id')::uuid, c);
  perform eu(31);
  perform ok(st(patrimonio_decidir((r->>'id')::uuid, true)) = 'ok', 'acessório aprovado');
  perform ok(st(patrimonio_relacionar(v, (select id from ids where nome = 'emg'))) = 'conjunto_tipos', 'conjunto só com bens do mesmo tipo');
  perform ok(st(patrimonio_relacionar((r->>'id')::uuid, v)) = 'principal_e_acessorio', 'acessório não tem acessório');
  perform ok(jsonb_array_length(patrimonio_item_json((select i from patrimonio_itens i where id = v))->'acessorios') = 1, 'o principal lista o acessório');
  perform eu(23);
  perform ok(st(patrimonio_item_editar(v, jsonb_build_object('descricao','Osciloscópio','local','Bancada 5','origem','Projeto NEBULA','responsavel_registro','11'))) = 'ok', 'editar o local do principal');
  perform ok((select local from patrimonio_itens where id = (r->>'id')::uuid) = 'Bancada 5', 'o conjunto muda de lugar junto');
end $$;

-- 6. movimentação temporária ------------------------------------------------
do $$ declare r jsonb; v uuid := (select id from ids where nome = 'osc'); m uuid; begin
  perform eu(4);
  perform ok(st(patrimonio_movimentacao_pedir(jsonb_build_object('item_id',(select id from ids where nome = 'ponta'),'local_destino','X',
    'responsavel_registro','4','prazo_ate',current_date + 10))) = 'acessorio', 'o acessório se move pelo principal');
  perform ok(st(patrimonio_movimentacao_pedir(jsonb_build_object('item_id',(select id from ids where nome = 'note'),'local_destino','X',
    'responsavel_registro','4','prazo_ate',current_date + 10))) in ('pessoal','nao_encontrado'), 'bem pessoal não passa por movimentação');
  perform ok(st(patrimonio_movimentacao_pedir(jsonb_build_object('item_id',v,'local_destino','Congresso','responsavel_registro','4',
    'prazo_ate',current_date + 250))) = 'invalido', 'prazo de no máximo seis meses');
  r := patrimonio_movimentacao_pedir(jsonb_build_object('item_id',v,'local_destino','Congresso SBEB','responsavel_registro','4','prazo_ate',current_date + 10));
  perform ok(st(r) = 'ok', 'Ana pede a movimentação do conjunto');
  m := (r->>'id')::uuid;
  perform ok((select array_length(itens,1) from patrimonio_movimentacoes where id = m) = 2, 'o conjunto inteiro vai na movimentação');
  perform ok(st(patrimonio_movimentacao_decidir(m, true)) = 'sem_permissao', 'quem pediu não aprova');
  perform eu(23);
  perform ok(patrimonio_movimentacao_decidir(m, true)->>'etapa' = 'coordenacao', 'a coordenação aprova a sua parte');
  perform ok((select estado from patrimonio_movimentacoes where id = m) = 'pendente', 'falta o responsável pelo item');
  perform eu(11);
  perform ok(patrimonio_movimentacao_decidir(m, true)->>'etapa' = 'responsavel', 'o responsável (Bruno) aprova');
  perform ok((select estado from patrimonio_movimentacoes where id = m) = 'aprovada'
    and (select count(*) from patrimonio_itens where local = 'Congresso SBEB') = 2, 'aprovada, o conjunto vai para o destino');
  perform ok((patrimonio_consultar((select codigo from ids where nome = 'osc'))->'item'->'movimentacao'->>'local') = 'Congresso SBEB',
    'a consulta pública mostra a movimentação');
  r := (select dados from patrimonio_envios where dados->>'tipo' = 'mov_aprovada' order by id desc limit 1);
  perform ok(r->>'origem' = 'Bancada 5' and r->>'destino' = 'Congresso SBEB' and r->>'solicitante' = 'Ana Figueiredo'
    and r->>'aprovada_coordenacao_por' = 'Diego Prado' and jsonb_array_length(r->'itens') = 2 and (r->>'numero') is not null,
    'o e-mail da aprovação leva o conjunto, o trajeto, as pessoas e o número');
  perform ok((select count(*) from patrimonio_envios where dados->>'tipo' = 'movimentacao' and dados->>'mov_id' = m::text) >= 2,
    'o pedido chega ao responsável e à coordenação com os dados da movimentação');
  perform ok(st(patrimonio_movimentacao_manifesto(m)) = 'ok', 'o responsável pelo item baixa o manifesto');
  perform eu(17);
  perform ok(st(patrimonio_movimentacao_manifesto(m)) = 'sem_permissao', 'quem não tem a ver com a movimentação não baixa');
  perform eu(4);
  r := patrimonio_movimentacao_manifesto(m);
  perform ok(r->'mov'->>'responsavel_mov' = 'Ana Figueiredo' and (r->'mov'->'itens'->1->>'acessorio')::boolean
    and r->'mov'->>'aprovada_responsavel_por' = 'Bruno Tavares', 'o manifesto: principal antes, acessório depois, aprovações pelo nome');
  perform eu(4);
  perform ok(st(patrimonio_movimentacao_prorrogar(m, current_date + 10 + 200)) = 'prazo_invalido', 'prorrogação de até seis meses');
  perform ok(st(patrimonio_movimentacao_prorrogar(m, current_date + 40)) = 'ok', 'pede prorrogação');
  perform eu(31);
  perform ok(patrimonio_movimentacao_decidir(m, true)->>'etapa' = 'prorrogacao_coordenacao', 'a coordenação aprova a prorrogação');
  perform ok((select prazo_ate from patrimonio_movimentacoes where id = m) = current_date + 10, 'falta o responsável pelo item aprovar a prorrogação');
  perform eu(11);
  perform ok(patrimonio_movimentacao_decidir(m, true)->>'etapa' = 'prorrogacao_responsavel', 'o responsável aprova a prorrogação');
  perform ok((select prazo_ate from patrimonio_movimentacoes where id = m) = current_date + 40, 'com o grupo todo, o prazo é estendido');
  perform ok((select count(*) from patrimonio_envios where dados->>'tipo' = 'prorr_aprovada' and para_nome = 'Ana Figueiredo') = 1,
    'quem pediu a prorrogação recebe a aprovação');
  perform eu(4);
  r := patrimonio_movimentacao_concluir(m);
  perform ok(st(r) = 'ok' and (select count(*) from patrimonio_itens where local = 'Bancada 5') = 2,
    'no retorno, o conjunto volta ao local de origem');
end $$;

-- 7. prazo vencido: o e-mail ------------------------------------------------
do $$ declare r jsonb; v uuid := (select id from ids where nome = 'emg'); m uuid; n integer; begin
  perform eu(17);
  r := patrimonio_movimentacao_pedir(jsonb_build_object('item_id',v,'local_destino','Sala 9','responsavel_registro','17','prazo_ate',current_date));
  m := (r->>'id')::uuid;
  perform eu(23); perform patrimonio_movimentacao_decidir(m, true);
  perform ok((select estado from patrimonio_movimentacoes where id = m) = 'aprovada', 'responsável pediu, a coordenação aprovou: vale');
  n := (select count(*) from patrimonio_envios where assunto like 'Prazo%');
  perform patrimonio_emails_lote(5);
  perform ok((select count(*) from patrimonio_envios where assunto like 'Prazo%') = n + 1, 'no fim do prazo, um aviso (sem repetir para a mesma pessoa)');
  perform patrimonio_emails_lote(5);
  perform ok((select count(*) from patrimonio_envios where assunto like 'Prazo%') = n + 1, 'o aviso sai uma vez só');
  perform patrimonio_emails_baixa(jsonb_build_object('enviados', jsonb_build_array(1), 'falhas', jsonb_build_array(2), 'erro', 'smtp'));
  perform ok((select tentativas from patrimonio_envios where id = 2) = 1 and (select erro from patrimonio_envios where id = 2) = 'smtp',
    'a falha do envio conta a tentativa');
end $$;

-- 8. consulta pública e relatos ----------------------------------------------
do $$ declare r jsonb; c text; livre text; begin
  perform eu(null);
  c := (select codigo from ids where nome = 'osc');
  r := patrimonio_consultar(c);
  perform ok(st(r) = 'ok' and r->'item'->>'responsavel' = 'Bruno Tavares' and r->'item'->>'telefone' = '31999990000',
    'a consulta mostra o responsável e o telefone para o WhatsApp');
  perform ok(jsonb_array_length(r->'item'->'acessorios') = 1, 'e o que acompanha o item');
  select codigo into livre from patrimonio_etiquetas where estado = 'estoque' limit 1;
  perform ok(st(patrimonio_consultar(livre)) = 'nao_vinculada', 'etiqueta em estoque: ainda não atribuída');
  perform ok(st(patrimonio_consultar(patrimonio_codigo_novo())) = 'nao_vinculada', 'código válido que nunca saiu: ainda não atribuído');
  perform ok(st(patrimonio_consultar('K394TW-8')) = 'invalido', 'o código com o dígito errado não passa');
  perform ok(st(patrimonio_consultar('AAAAAAA')) = 'invalido', 'formato errado: inválido');
  perform ok(st(patrimonio_identificacao_sinalizar(c, 'Etiqueta rasgada', 'comprometida')) = 'ok', 'o relato sai sem login');
  perform ok((select count(*) from patrimonio_envios where assunto = 'Relato sobre etiqueta do patrimônio') = 2, 'e chega à coordenação por e-mail');
  perform patrimonio_identificacao_sinalizar(c, 'x'); perform patrimonio_identificacao_sinalizar(c, 'x');
  perform patrimonio_identificacao_sinalizar(c, 'x'); perform patrimonio_identificacao_sinalizar(c, 'x');
  perform ok(st(patrimonio_identificacao_sinalizar(c, 'x')) = 'limite', 'no máximo cinco relatos por etiqueta em 24 h');
end $$;

-- 9. outra etiqueta para o mesmo item -------------------------------------------
do $$ declare v uuid := (select id from ids where nome = 'osc'); velho text := (select codigo from ids where nome = 'osc'); novo text; r jsonb; begin
  select codigo into novo from patrimonio_etiquetas where estado = 'estoque' and tipo = 'comum' order by codigo limit 1;
  perform eu(23);
  perform ok(jsonb_array_length((patrimonio_alertas_listar())->'alertas') = 5, 'a coordenação vê os relatos');
  perform ok(st(patrimonio_etiqueta_substituir(v, (select codigo from patrimonio_etiquetas where estado='estoque' and tipo='custodia' limit 1))) = 'etiqueta_cor_errada'
    and (select estado from patrimonio_etiquetas where codigo = velho) = 'ativa', 'troca recusada não mexe na etiqueta antiga');
  r := patrimonio_etiqueta_substituir(v, novo, 'rasgada');
  perform ok(st(r) = 'ok' and r->>'codigo' = novo, 'nova etiqueta, outro código, mesmo item');
  perform ok(patrimonio_consultar(velho)->>'nova' = novo and st(patrimonio_consultar(novo)) = 'ok', 'a antiga avisa que foi substituída');
  perform ok(jsonb_array_length((patrimonio_alertas_listar())->'alertas') = 0, 'os relatos de etiqueta comprometida se resolvem com a troca');
  update ids set codigo = novo where nome = 'osc';
end $$;

-- 10. inventário e perda ----------------------------------------------------------
do $$ declare r jsonb; c uuid; v uuid := (select id from ids where nome = 'osc'); begin
  perform eu(23);
  r := patrimonio_campanha_criar('Inventário 2026', current_date + 30); c := (r->>'id')::uuid;
  perform eu(4);
  perform ok(st(patrimonio_inventario_conferir(c, (select codigo from ids where nome = 'osc'))) = 'ok', 'confere pelo código da etiqueta');
  perform ok(st(patrimonio_inventario_responder(c, (select id from ids where nome = 'emg'), 'nao_encontrado')) = 'ok'
    and (select estado from patrimonio_itens where id = (select id from ids where nome = 'emg')) = 'ativo', '"não encontrado" não dá o item por perdido');
  perform ok(st(patrimonio_estado_definir((select id from ids where nome = 'emg'), 'perdido', 'Não achado')) = 'sem_permissao', 'só a coordenação dá por perdido');
  perform eu(31);
  perform ok(st(patrimonio_estado_definir((select id from ids where nome = 'emg'), 'perdido', 'Não achado no inventário')) = 'ok', 'a coordenação dá por perdido');
  perform ok(patrimonio_consultar((select codigo from ids where nome = 'emg'))->'item'->>'estado' = 'perdido', 'o perdido segue na consulta pública, para quem achar avisar');
  perform eu(17);
  perform patrimonio_inventario_responder(c, (select id from ids where nome = 'emg'), 'presente');
  perform ok((select estado from patrimonio_itens where id = (select id from ids where nome = 'emg')) = 'ativo', 'achado na conferência, volta a ativo');
  perform eu(23);
  perform ok(st(patrimonio_campanha_encerrar(c)) = 'ok', 'encerrar a campanha');
  perform ok(st(patrimonio_inventario_responder(c, v, 'presente')) = 'campanha_encerrada', 'campanha encerrada não recebe resposta');
end $$;

-- 11. desligamento ---------------------------------------------------------------
do $$ declare r jsonb; begin
  perform eu(23);
  r := patrimonio_responsaveis_membro(11);
  perform ok(jsonb_array_length(r->'itens') = 1 and (r->'itens'->0->>'acessorios')::int = 1, 'o desligamento acusa o bem sob responsabilidade, com o acessório');
  perform ok(st(patrimonio_desligamento_transferir(11, jsonb_build_array(jsonb_build_object('item_id',(select id from ids where nome = 'osc'),
    'responsavel_externo','Prof. Externo','email','')))) = 'responsavel_invalido', 'externo precisa de e-mail');
  perform ok(st(patrimonio_desligamento_transferir(11, jsonb_build_array(jsonb_build_object('item_id',(select id from ids where nome = 'osc'),
    'responsavel_registro',17)))) = 'ok', 'repassa para a Carla');
  perform ok((select count(*) from patrimonio_envios where para_email = 'carla@nro.dev' and assunto = 'Itens sob sua responsabilidade') = 1, 'um e-mail para a nova responsável');
  perform ok(jsonb_array_length(patrimonio_item_historico((select id from ids where nome = 'osc'))->'eventos') >= 8, 'o histórico conta a vida do item');
end $$;

\echo '2.33.0: todas as asserções passaram'
