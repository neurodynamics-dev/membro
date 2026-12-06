\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste da 2.35.0: os locais de guarda (sala, móvel e parte). Rode no
-- banco do teste da 2.34.0, depois de aplicar a 2.35.0:
--   psql -d tp -f 2.35.0_patrimonio_locais.sql
--   psql -d tp -f testes/2.35.0_patrimonio_locais.sql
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

do $$ declare r jsonb; v_item uuid; begin
  delete from patrimonio_locais; delete from patrimonio_salas;
  perform eu(4);
  perform ok(st(patrimonio_sala_salvar('A', 'Sala de eletrônica')) = 'sem_permissao', 'só a coordenação cria salas');
  perform ok(st(patrimonio_locais_listar()) = 'ok', 'qualquer membro vê os locais');
  perform eu(23);
  perform ok(st(patrimonio_sala_salvar('a', 'Sala de eletrônica')) = 'ok', 'cria a sala A (a letra vira maiúscula)');
  perform ok(st(patrimonio_sala_salvar('AB', 'x')) = 'letra_invalida', 'uma letra por sala');
  perform ok(st(patrimonio_local_salvar('{"letra":"Z","descricao":"x"}')) = 'sem_sala', 'o local precisa da sala');
  perform ok(patrimonio_local_salvar('{"letra":"A","descricao":"Gaveteiro"}')->>'codigo' = 'A10', 'o primeiro móvel é A10');
  perform ok(patrimonio_local_salvar('{"letra":"A","movel":1,"descricao":"Gaveta 2"}')->>'codigo' = 'A11', 'dividir: a próxima parte é A11');
  perform ok(patrimonio_local_salvar('{"letra":"A","movel":1,"descricao":"Gaveta 3"}')->>'codigo' = 'A12', 'e A12');
  perform ok(patrimonio_local_salvar('{"letra":"A","descricao":"Estante"}')->>'codigo' = 'A20', 'o próximo móvel é A20');
  perform ok(patrimonio_local_salvar('{"letra":"A","movel":1,"parte":0,"descricao":"Gaveta 1"}')->>'codigo' = 'A10', 'renomeia A10');
  perform ok((select descricao from patrimonio_locais where codigo = 'A10') = 'Gaveta 1', 'a descrição nova vale');
  perform ok(st(patrimonio_local_salvar('{"letra":"A","descricao":"  "}')) = 'sem_descricao', 'descrição obrigatória');
  for i in 3..9 loop perform patrimonio_local_salvar('{"letra":"A","movel":1,"descricao":"g"}'); end loop;
  perform ok(st(patrimonio_local_salvar('{"letra":"A","movel":1,"descricao":"g"}')) = 'sem_parte_livre', 'até dez partes por móvel');
  -- os bens guardados
  select id into v_item from patrimonio_itens where estado = 'ativo' limit 1;
  update patrimonio_itens set local = 'a21, caixa azul' where id = v_item;
  perform patrimonio_local_salvar('{"letra":"A","movel":2,"descricao":"Prateleira 2"}');
  r := patrimonio_locais_listar();
  perform ok((select (l->>'bens')::integer from jsonb_array_elements(r->'salas'->0->'locais') l where l->>'codigo' = 'A21') = 1, 'conta os bens com local A21');
  perform ok((select (l->>'bens')::integer from jsonb_array_elements(r->'salas'->0->'locais') l where l->>'codigo' = 'A20') = 0, 'A21 não conta em A20 nem A2');
  perform ok(st(patrimonio_sala_remover('A')) = 'tem_locais', 'sala com locais não sai');
  perform ok(st(patrimonio_local_remover('a21')) = 'ok', 'remove o local');
  perform ok((select local from patrimonio_itens where id = v_item) = 'a21, caixa azul', 'o local do bem continua como estava');
  perform ok(has_function_privilege('anon', 'public.patrimonio_locais_listar()', 'execute') = false, 'anônimo não vê');
end $$;

-- cadastro direto pela coordenação
do $$ declare r jsonb; v uuid; c text; begin
  select codigo into c from patrimonio_etiquetas where estado = 'estoque' and tipo = 'comum' limit 1;
  perform eu(23);
  r := patrimonio_item_salvar(jsonb_build_object('tipo','equipe','descricao','Multímetro Fluke','foto_path','x.jpg','danos',false,'local','A10','etiqueta_codigo',c));
  v := (r->>'id')::uuid;
  perform ok(st(r) = 'ok' and (r->>'direto')::boolean and not (r->>'aprovacao')::boolean, 'a coordenação cadastra bem da equipe direto');
  perform ok((select estado from patrimonio_itens where id = v) = 'ativo' and (select aprovado_por from patrimonio_itens where id = v) = 23, 'entra ativo, aprovado por quem cadastrou');
  perform ok((select estado from patrimonio_etiquetas where codigo = c) = 'ativa', 'o ID já vale');
  perform ok(exists (select 1 from patrimonio_eventos where item_id = v and texto like 'Bem cadastrado pela coordenação%'), 'o histórico diz que foi direto');
  perform ok(not exists (select 1 from patrimonio_envios where dados->>'tipo' = 'cadastro' and dados->>'id' = v::text), 'sem e-mail de aprovação');
  perform eu(4);
  r := patrimonio_item_salvar(jsonb_build_object('tipo','equipe','descricao','Osciloscópio novo','foto_path','y.jpg','danos',false));
  perform ok(st(r) = 'ok' and (r->>'aprovacao')::boolean and (select estado from patrimonio_itens where id = (r->>'id')::uuid) = 'pendente',
    'quem não é da coordenação continua passando pela aprovação');
end $$;

\echo '2.35.0: todas as asserções passaram'
