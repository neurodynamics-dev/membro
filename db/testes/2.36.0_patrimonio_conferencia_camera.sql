\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste da 2.36.0: a conferência pela câmera, com a localização. Rode
-- no banco do teste da 2.35.0 (que precisa da checkin_local, da 2.19.2),
-- depois de aplicar a 2.36.0:
--   psql -d tp -f 2.36.0_patrimonio_conferencia_camera.sql
--   psql -d tp -f testes/2.36.0_patrimonio_conferencia_camera.sql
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
-- o ID ativo de um bem, pela descrição dele
create or replace function id_de(p_item uuid) returns text language sql as $$
  select codigo from patrimonio_etiquetas where item_id = p_item and estado = 'ativa' order by codigo limit 1 $$;

do $$ declare r jsonb; v_c uuid; a uuid; b uuid; s uuid; v uuid; o uuid;
  lat0 constant double precision := -19.870585008331524; lon0 constant double precision := -43.96169940068524;
begin
  update checkin_local set latitude = lat0, longitude = lon0, raio_m = 150, precisao_max_m = 200;
  -- cinco bens com ID ativo: a, b, v com quem confere (4); s em saída; o de outra pessoa
  select item into a from (select distinct e.item_id item, i.numero from patrimonio_etiquetas e join patrimonio_itens i on i.id = e.item_id
    where e.estado = 'ativa' and i.estado = 'ativo' and i.principal_id is null and i.tipo = 'equipe' order by i.numero) x limit 1;
  select item into b from (select distinct e.item_id item, i.numero from patrimonio_etiquetas e join patrimonio_itens i on i.id = e.item_id
    where e.estado = 'ativa' and i.estado = 'ativo' and i.principal_id is null and i.tipo = 'equipe' and i.id <> a order by i.numero) x limit 1;
  select item into v from (select distinct e.item_id item, i.numero from patrimonio_etiquetas e join patrimonio_itens i on i.id = e.item_id
    where e.estado = 'ativa' and i.estado = 'ativo' and i.principal_id is null and i.id not in (a, b) and i.tipo = 'equipe' order by i.numero) x limit 1;
  select item into o from (select distinct e.item_id item, i.numero from patrimonio_etiquetas e join patrimonio_itens i on i.id = e.item_id
    where e.estado = 'ativa' and i.estado = 'ativo' and i.id not in (a, b, v) and i.tipo = 'equipe' order by i.numero) x limit 1;
  select itens[1] into s from patrimonio_movimentacoes where estado = 'aprovada' and saida_em is not null limit 1;
  perform ok(a is not null and b is not null and v is not null and o is not null and s is not null, 'há bens para o teste');
  -- v: voltou ao LabBio sem o retorno registrado
  update patrimonio_movimentacoes set itens = array[s, v] where estado = 'aprovada' and saida_em is not null and s = any(itens);
  update patrimonio_itens set local = 'A21, caixa azul' where id = b;

  perform eu(23);
  r := patrimonio_campanha_criar(jsonb_build_object('titulo','Inventário com câmera','termina_em',current_date + 10,
    'itens',jsonb_build_array(jsonb_build_object('item_id',a,'designado',4), jsonb_build_object('item_id',b,'designado',4),
      jsonb_build_object('item_id',s,'designado',4), jsonb_build_object('item_id',v,'designado',4), jsonb_build_object('item_id',o,'designado',17))));
  v_c := (r->>'id')::uuid;
  perform ok(st(r) = 'ok', 'campanha aberta');

  perform eu(null); perform ok(st(patrimonio_conferencia_referencia()) = 'sem_registro', 'a referência pede login');
  perform eu(4);
  r := patrimonio_conferencia_referencia();
  perform ok((r->>'configurado')::boolean and (r->>'raio_m')::integer = 150 and (r->>'latitude')::float = lat0, 'a referência é o ponto do LabBio');

  -- o que a leitura recusa
  perform ok(st(patrimonio_conferencia_camera(v_c, 'NAO-E-ID', lat0, lon0, 10)) = 'invalido', 'texto que não é ID');
  perform ok(st(patrimonio_conferencia_camera(v_c, id_de(o), lat0, lon0, 10)) = 'de_outra_pessoa', 'bem de outra pessoa');
  perform ok(patrimonio_conferencia_camera(v_c, id_de(o), lat0, lon0, 10)->>'designado_nome' is not null, 'e diz de quem é');
  perform ok(st(patrimonio_conferencia_camera(v_c, id_de(a), null, null, null)) = 'sem_localizacao', 'sem GPS, não confere sozinho');
  perform ok(st(patrimonio_conferencia_camera(v_c, id_de(a), lat0, lon0, 500)) = 'precisao_baixa', 'GPS impreciso demais');
  perform ok(st(patrimonio_conferencia_camera(v_c, id_de(a), lat0, lon0, 10, 'danificado')) = 'sem_conservacao', 'dano vai pelo formulário, com comentário');
  perform ok((select situacao from patrimonio_campanha_itens where campanha_id = v_c and item_id = a) is null, 'nada disso registra');

  -- no LabBio
  r := patrimonio_conferencia_camera(v_c, id_de(a), lat0 + 0.0005, lon0, 12);
  perform ok(st(r) = 'ok' and r->>'situacao' = 'no_local' and (r->>'no_labbio')::boolean and not (r->>'aviso')::boolean, 'no LabBio: no local informado');
  perform ok((select modo = 'camera' and no_labbio and latitude is null and distancia_m between 50 and 60 and precisao_m = 12 and conservacao = 'bom'
    from patrimonio_campanha_itens where campanha_id = v_c and item_id = a), 'guarda a distância e a precisão, não a coordenada');
  perform ok(exists (select 1 from patrimonio_eventos where item_id = a and tipo = 'inventario' and texto like '%no LabBio, lido pela câmera, em bom estado'),
    'o histórico conta como foi');
  perform ok(st(patrimonio_conferencia_camera(v_c, id_de(a), lat0, lon0, 12)) = 'ja_conferido', 'ler de novo não registra outra vez');

  perform ok(public.distancia_m(lat0, lon0, lat0 - 0.0018, lon0) between 190 and 210, '(a 200 m do centro)');
  r := patrimonio_conferencia_camera(v_c, id_de(b), lat0 - 0.0018, lon0, 30);
  perform ok(st(r) = 'ok' and r->>'situacao' = 'outro_local' and not (r->>'no_labbio')::boolean, 'a 200 m com ±30 m: fora');
  update patrimonio_campanha_itens set situacao = null, modo = 'manual', no_labbio = null, latitude = null, longitude = null where campanha_id = v_c and item_id = b;
  perform ok((patrimonio_conferencia_camera(v_c, id_de(b), lat0 - 0.0018, lon0, 60)->>'no_labbio')::boolean, 'a 200 m com ±60 m: conta como no LabBio (desconta a imprecisão)');
  update patrimonio_campanha_itens set situacao = null, modo = 'manual', no_labbio = null, latitude = null, longitude = null where campanha_id = v_c and item_id = b;
  update patrimonio_itens set local = 'A21, caixa azul' where id = b;
  -- fora do LabBio, sem movimentação
  delete from patrimonio_envios;
  r := patrimonio_conferencia_camera(v_c, id_de(b), lat0 - 0.02, lon0, 25, 'desgaste');
  perform ok(st(r) = 'ok' and r->>'situacao' = 'outro_local' and not (r->>'no_labbio')::boolean and (r->>'aviso')::boolean
    and r->>'local' = 'Fora do LabBio, a 2,2 km', 'fora: em outro local, com a distância');
  perform ok((select latitude = lat0 - 0.02 and longitude = lon0 and conservacao = 'desgaste' from patrimonio_campanha_itens where campanha_id = v_c and item_id = b),
    'a coordenada fica na conferência');
  perform ok((select local from patrimonio_itens where id = b) = 'A21, caixa azul', 'o local do bem não vira coordenada');
  perform ok((select count(*) from patrimonio_envios where dados->>'tipo' = 'inventario_fora' and (dados->>'distancia_m')::integer between 2200 and 2250) > 0,
    'a coordenação é avisada, com a distância');
  perform ok(not exists (select 1 from patrimonio_eventos where item_id = b and (texto like '%-19.89%' or texto like '%-19,89%' or dados::text like '%19.89%')),
    'a coordenada não vai para o histórico');
  perform ok(not (patrimonio_historico_publico(b)::text like '%19.89%'), 'nem para a consulta pública');

  -- fora, em movimentação aprovada com saída
  delete from patrimonio_envios;
  r := patrimonio_conferencia_camera(v_c, id_de(s), lat0 - 0.05, lon0, 30);
  perform ok(st(r) = 'ok' and r->>'situacao' = 'no_local' and (r->>'em_saida')::boolean and not (r->>'aviso')::boolean, 'fora com saída registrada: no local');
  perform ok(not exists (select 1 from patrimonio_envios where dados->>'tipo' = 'inventario_fora'), 'sem aviso');
  -- no LabBio, mas com saída e sem retorno
  r := patrimonio_conferencia_camera(v_c, id_de(v), lat0, lon0, 8);
  perform ok(st(r) = 'ok' and r->>'situacao' = 'outro_local' and r->>'local' = 'LabBio', 'no LabBio com a saída aberta: em outro local');

  -- quem vê a coordenada
  r := patrimonio_campanhas_listar();
  perform ok((select (x->>'latitude')::float from jsonb_array_elements(r->'campanhas'->0->'itens') x where x->>'id' = b::text) = lat0 - 0.02,
    'quem conferiu vê a coordenada');
  perform ok((r->'campanhas'->0->>'fora_labbio')::integer = 2, 'a campanha conta as leituras fora do LabBio');
  perform eu(23);
  r := patrimonio_campanhas_listar();
  perform ok((select x->>'modo' = 'camera' and x ? 'latitude' from jsonb_array_elements((select c from jsonb_array_elements(r->'campanhas') c where c->>'id' = v_c::text)->'itens') x
    where x->>'id' = b::text), 'a coordenação também');

  -- a chamada direta não finge ser a câmera, e corrigir à mão apaga a coordenada
  perform eu(4);
  perform ok(st(patrimonio_conferencia_registrar(v_c, b, '{"situacao":"no_local","conservacao":"bom","no_labbio":false,"latitude":1,"longitude":1}')) = 'ok', 'corrige à mão');
  perform ok((select modo = 'manual' and latitude is null and no_labbio is null from patrimonio_campanha_itens where campanha_id = v_c and item_id = b),
    'à mão: modo manual, sem coordenada');
  perform ok(coalesce(current_setting('patrimonio.conferencia_camera', true), '') = '', 'a marca da câmera não fica ligada');

  perform ok(has_function_privilege('anon', 'public.patrimonio_conferencia_camera(uuid,text,double precision,double precision,double precision,text)', 'execute') = false,
    'anônimo não confere');
  perform ok(has_function_privilege('anon', 'public.patrimonio_conferencia_referencia()', 'execute') = false, 'nem vê a referência');
end $$;

\echo '2.36.0: todas as asserções passaram'
