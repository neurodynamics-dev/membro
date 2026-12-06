begin;

-- ============================================================
-- 2.36.0 · Patrimônio: a conferência pela câmera, com localização.
--
-- Na campanha de inventário, quem confere abre a câmera no próprio
-- SOMA, aponta para o QR do ID e o bem é conferido na hora. O lugar
-- vem do GPS do celular, comparado aqui (não no navegador) com o ponto
-- do LabBio que a presença já usa (checkin_local: centro e raio,
-- descontada a imprecisão do GPS até 100 m, como na presença):
--
--   no LabBio, sem saída registrada      -> no local informado
--   no LabBio, com saída e sem retorno   -> em outro local ("LabBio")
--   fora, com movimentação aprovada      -> no local informado
--   fora, sem movimentação               -> em outro local; a
--      coordenada fica na conferência e a coordenação recebe um aviso
--
-- A coordenada só é guardada quando o bem está fora do LabBio; dentro,
-- fica só a distância e a precisão do GPS. Ela não vai para o
-- histórico público do bem nem para o campo local: aparece na campanha
-- para a coordenação e para quem conferiu.
--
-- O estado de conservação da leitura é o que a pessoa escolheu na tela
-- (bom ou desgaste de uso); danificado e inoperante pedem comentário e
-- continuam pelo formulário.
--
-- Idempotente. Depende da 2.34.0 (campanhas) e da 2.19.2 (checkin_local,
-- distancia_m).
-- ============================================================

alter table public.patrimonio_campanha_itens add column if not exists modo text not null default 'manual';
alter table public.patrimonio_campanha_itens add column if not exists no_labbio boolean;
alter table public.patrimonio_campanha_itens add column if not exists distancia_m integer;
alter table public.patrimonio_campanha_itens add column if not exists precisao_m integer;
alter table public.patrimonio_campanha_itens add column if not exists latitude double precision;
alter table public.patrimonio_campanha_itens add column if not exists longitude double precision;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'patrimonio_campanha_itens_modo_check') then
    alter table public.patrimonio_campanha_itens add constraint patrimonio_campanha_itens_modo_check check (modo in ('manual','camera'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'patrimonio_campanha_itens_coord_check') then
    alter table public.patrimonio_campanha_itens add constraint patrimonio_campanha_itens_coord_check
      check ((latitude is null) = (longitude is null) and (latitude is null or latitude between -90 and 90 and longitude between -180 and 180));
  end if;
end $$;

-- O ponto de referência, para a tela mostrar se a pessoa está no LabBio
-- antes de ler (a decisão é sempre do banco).
create or replace function public.patrimonio_conferencia_referencia()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.checkin_local%rowtype;
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  select * into c from public.checkin_local where id;
  if c.id is null then return jsonb_build_object('status','ok','configurado',false); end if;
  return jsonb_build_object('status','ok','configurado',true,'latitude',c.latitude,'longitude',c.longitude,
    'raio_m',c.raio_m,'precisao_max_m',c.precisao_max_m);
end $$;

-- A conferência: igual à da 2.34.0, mais o modo e o lugar. Os campos de
-- localização só valem quando quem chama é a conferência pela câmera
-- (a marca patrimonio.conferencia_camera, desta transação): pela chamada
-- direta, o modo é sempre manual e a localização some.
create or replace function public.patrimonio_conferencia_registrar(p_campanha uuid, p_item uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_ci public.patrimonio_campanha_itens%rowtype; v_i public.patrimonio_itens%rowtype;
        v_c public.patrimonio_campanhas%rowtype; v_sit text := p->>'situacao'; v_cons text := nullif(p->>'conservacao','');
        v_local text := nullif(btrim(p->>'local'),''); v_com text := nullif(btrim(p->>'comentario'),''); v_txt text;
        v_cam boolean := coalesce(current_setting('patrimonio.conferencia_camera', true), '') = '1';
        v_dentro boolean := case when v_cam then (p->>'no_labbio')::boolean end;
begin
  select * into v_c from public.patrimonio_campanhas where id = p_campanha;
  if v_c.id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  if v_c.estado <> 'aberta' then return jsonb_build_object('status','campanha_encerrada'); end if;
  select * into v_ci from public.patrimonio_campanha_itens where campanha_id = p_campanha and item_id = p_item for update;
  if v_ci.item_id is null then return jsonb_build_object('status','fora_da_campanha'); end if;
  if v_ci.designado is distinct from v_reg and not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if v_sit is null or v_sit not in ('no_local','outro_local','nao_encontrado') then return jsonb_build_object('status','sem_situacao'); end if;
  if v_sit <> 'nao_encontrado' and (v_cons is null or v_cons not in ('bom','desgaste','danificado','inoperante')) then
    return jsonb_build_object('status','sem_conservacao'); end if;
  if v_sit = 'outro_local' and v_local is null then return jsonb_build_object('status','sem_local'); end if;
  if v_cons in ('danificado','inoperante') and v_com is null then return jsonb_build_object('status','sem_comentario'); end if;
  select * into v_i from public.patrimonio_itens where id = p_item for update;
  update public.patrimonio_campanha_itens set situacao = v_sit, conservacao = case when v_sit <> 'nao_encontrado' then v_cons end,
    local_conferido = case when v_sit = 'outro_local' then left(v_local,200) else v_i.local end, comentario = left(v_com,1000),
    conferido_em = now(), conferido_por = v_reg,
    modo = case when v_cam then 'camera' else 'manual' end, no_labbio = v_dentro,
    distancia_m = case when v_cam then (p->>'distancia_m')::integer end, precisao_m = case when v_cam then (p->>'precisao_m')::integer end,
    latitude = case when v_cam and not v_dentro then (p->>'latitude')::double precision end,
    longitude = case when v_cam and not v_dentro then (p->>'longitude')::double precision end
   where campanha_id = p_campanha and item_id = p_item;
  v_txt := 'Conferência de inventário (' || v_c.titulo || '): ' || case
      when v_cam then p->>'texto'
      when v_sit = 'no_local' then 'no local informado'
      when v_sit = 'outro_local' then 'encontrado em ' || v_local || ', fora do local informado (' || coalesce(v_i.local,'sem local') || ')'
      else 'não encontrado' end
    || case v_cons when 'bom' then ', em bom estado' when 'desgaste' then ', com desgaste de uso' when 'danificado' then ', danificado'
       when 'inoperante' then ', inoperante' else '' end || coalesce('. ' || v_com, '');
  perform public.patrimonio_evento(p_item, 'inventario', v_txt, v_reg,
    jsonb_build_object('campanha', v_c.titulo, 'situacao', v_sit, 'conservacao', v_cons, 'local', v_local, 'comentario', v_com,
      'modo', case when v_cam then 'camera' else 'manual' end, 'no_labbio', v_dentro));
  -- o bem em outro lugar passa a constar onde foi achado (o acessório
  -- segue o principal); pela câmera fora do LabBio, não: a coordenada
  -- não é um local, e a coordenação decide
  if v_sit = 'outro_local' and v_i.principal_id is null and not (v_cam and not v_dentro) and not exists (select 1 from public.patrimonio_movimentacoes
       where estado = 'aprovada' and saida_em is not null and p_item = any(itens)) then
    update public.patrimonio_itens set local = left(v_local,200), atualizado_em = now() where id = p_item or principal_id = p_item;
    perform public.patrimonio_evento(p_item, 'local', 'Local: ' || v_local || ' (conferência de inventário)', v_reg);
  end if;
  if v_cons in ('danificado','inoperante') then
    update public.patrimonio_itens set danos = true, danos_descricao = left(v_com,500), atualizado_em = now() where id = p_item;
  end if;
  if v_sit <> 'nao_encontrado' and v_i.estado = 'perdido' then
    update public.patrimonio_itens set estado = 'ativo', atualizado_em = now() where id = p_item;
    perform public.patrimonio_evento(p_item, 'estado', 'Encontrado na conferência de inventário', v_reg);
  end if;
  if v_sit = 'nao_encontrado' or v_cons = 'inoperante' then
    perform public.patrimonio_emails_coordenacao(case when v_sit = 'nao_encontrado' then 'Bem não encontrado no inventário'
        else 'Bem inoperante no inventário' end,
      public.patrimonio_item_email(p_item) || jsonb_build_object('tipo','inventario_alerta','situacao',v_sit,'conservacao',v_cons,
        'campanha',v_c.titulo,'comentario',v_com,'quem',(select nome from public.membros where registro = v_reg)), v_reg);
  end if;
  return jsonb_build_object('status','ok','descricao',v_i.descricao);
end $$;

-- A leitura pela câmera: o ID lido, a posição do GPS e o estado de
-- conservação escolhido. Devolve o que foi registrado, para a tela.
create or replace function public.patrimonio_conferencia_camera(p_campanha uuid, p_codigo text,
  p_lat double precision, p_lon double precision, p_precisao double precision, p_conservacao text default 'bom')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_e public.patrimonio_etiquetas%rowtype; v_ci public.patrimonio_campanha_itens%rowtype;
        v_i public.patrimonio_itens%rowtype; v_c public.patrimonio_campanhas%rowtype; ref public.checkin_local%rowtype;
        v_dist double precision; v_dentro boolean; v_saida boolean; v_sit text; v_local text; v_txt text; r jsonb;
        v_base jsonb;
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  select * into v_c from public.patrimonio_campanhas where id = p_campanha;
  if v_c.id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  if v_c.estado <> 'aberta' then return jsonb_build_object('status','campanha_encerrada'); end if;
  select * into v_e from public.patrimonio_etiquetas where id = public.patrimonio_etiqueta_do_codigo(p_codigo);
  if v_e.id is null then return jsonb_build_object('status', case when public.patrimonio_codigo_normalizar(p_codigo) is null then 'invalido' else 'id_desconhecido' end); end if;
  if v_e.estado not in ('ativa','reservada') then return jsonb_build_object('status','etiqueta_' || v_e.estado, 'codigo', v_e.codigo); end if;
  select * into v_i from public.patrimonio_itens where id = v_e.item_id;
  v_base := jsonb_build_object('codigo',v_e.codigo,'id',v_i.id,'descricao',v_i.descricao,'registro',public.patrimonio_registro_fmt(v_i.numero));
  select * into v_ci from public.patrimonio_campanha_itens where campanha_id = p_campanha and item_id = v_i.id;
  if v_ci.item_id is null then return v_base || jsonb_build_object('status','fora_da_campanha'); end if;
  if v_ci.designado is distinct from v_reg and not public.patrimonio_gestor(v_reg) then
    return v_base || jsonb_build_object('status','de_outra_pessoa','designado_nome',(select nome from public.membros where registro = v_ci.designado)); end if;
  if v_ci.situacao is not null then
    return v_base || jsonb_build_object('status','ja_conferido','situacao',v_ci.situacao,'conferido_em',v_ci.conferido_em); end if;
  if coalesce(p_conservacao,'') not in ('bom','desgaste') then return v_base || jsonb_build_object('status','sem_conservacao'); end if;

  select * into ref from public.checkin_local where id;
  if ref.id is null then return v_base || jsonb_build_object('status','sem_referencia'); end if;
  if p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 then
    return v_base || jsonb_build_object('status','sem_localizacao'); end if;
  if p_precisao is null or p_precisao < 0 or p_precisao > ref.precisao_max_m then
    return v_base || jsonb_build_object('status','precisao_baixa','precisao_m',round(p_precisao),'precisao_max_m',ref.precisao_max_m); end if;

  v_dist := public.distancia_m(ref.latitude, ref.longitude, p_lat, p_lon);
  -- como na presença: desconta a imprecisão do GPS, até 100 m
  v_dentro := v_dist - least(p_precisao, 100) <= ref.raio_m;
  v_saida := exists (select 1 from public.patrimonio_movimentacoes where estado = 'aprovada' and saida_em is not null
                      and (v_i.id = any(itens) or v_i.principal_id = any(itens)));
  if v_dentro and not v_saida then
    v_sit := 'no_local'; v_txt := 'no LabBio, lido pela câmera';
  elsif v_dentro then
    v_sit := 'outro_local'; v_local := 'LabBio'; v_txt := 'no LabBio, lido pela câmera, embora a saída esteja registrada e o retorno não';
  elsif v_saida then
    v_sit := 'no_local'; v_txt := 'fora do LabBio, em movimentação aprovada, lido pela câmera';
  else
    v_sit := 'outro_local';
    v_local := 'Fora do LabBio, a ' || case when v_dist < 1000 then round(v_dist)::text || ' m'
      else replace(to_char(v_dist / 1000, 'FM9999990.0'), '.', ',') || ' km' end;
    v_txt := 'encontrado fora do LabBio e sem movimentação registrada, lido pela câmera';
  end if;

  perform set_config('patrimonio.conferencia_camera', '1', true);
  r := public.patrimonio_conferencia_registrar(p_campanha, v_i.id, jsonb_build_object('situacao',v_sit,'conservacao',p_conservacao,
    'local',v_local,'texto',v_txt,'no_labbio',v_dentro,'distancia_m',round(v_dist),'precisao_m',round(p_precisao),
    'latitude',p_lat,'longitude',p_lon));
  perform set_config('patrimonio.conferencia_camera', '', true);
  if r->>'status' <> 'ok' then return v_base || r; end if;

  if not v_dentro and not v_saida then
    perform public.patrimonio_emails_coordenacao('Bem fora do LabBio no inventário',
      public.patrimonio_item_email(v_i.id) || jsonb_build_object('tipo','inventario_fora','campanha',v_c.titulo,
        'distancia_m',round(v_dist),'latitude',round(p_lat::numeric, 6),'longitude',round(p_lon::numeric, 6),'precisao_m',round(p_precisao),
        'conservacao',p_conservacao,'quem',(select nome from public.membros where registro = v_reg)), v_reg);
  end if;
  return v_base || jsonb_build_object('status','ok','situacao',v_sit,'local',v_local,'no_labbio',v_dentro,'em_saida',v_saida,
    'distancia_m',round(v_dist),'conservacao',p_conservacao,'aviso',not v_dentro and not v_saida);
end $$;

-- A lista das campanhas: igual à da 2.34.0, com o modo e o lugar de
-- cada conferência (a coordenada só para a coordenação e quem conferiu).
create or replace function public.patrimonio_campanhas_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_gestor boolean := public.patrimonio_gestor(public.portal_registro_atual());
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  return jsonb_build_object('status','ok','gestor',v_gestor,'eu',v_reg,'campanhas',
    (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object(
      'criada_por_nome', (select nome from public.membros where registro = c.criada_por),
      'total', (select count(*) from public.patrimonio_campanha_itens where campanha_id = c.id),
      'conferidos', (select count(*) from public.patrimonio_campanha_itens where campanha_id = c.id and situacao is not null),
      'nao_encontrados', (select count(*) from public.patrimonio_campanha_itens where campanha_id = c.id and situacao = 'nao_encontrado'),
      'fora_labbio', (select count(*) from public.patrimonio_campanha_itens where campanha_id = c.id and modo = 'camera' and not no_labbio),
      'meus_pendentes', (select count(*) from public.patrimonio_campanha_itens where campanha_id = c.id and designado = v_reg and situacao is null),
      'membros', case when v_gestor then (select coalesce(jsonb_agg(jsonb_build_object('registro',cm.registro,'nome',m.nome,'lembretes',cm.lembretes,
          'ultimo_lembrete_em',cm.ultimo_lembrete_em,
          'total',(select count(*) from public.patrimonio_campanha_itens where campanha_id = c.id and designado = cm.registro),
          'pendentes',(select count(*) from public.patrimonio_campanha_itens where campanha_id = c.id and designado = cm.registro and situacao is null))
          order by m.nome), '[]'::jsonb)
        from public.patrimonio_campanha_membros cm join public.membros m on m.registro = cm.registro where cm.campanha_id = c.id) end,
      'itens', (select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'descricao',i.descricao,'codigo',public.patrimonio_id_principal(i.id),
          'registro',public.patrimonio_registro_fmt(i.numero),'local',i.local,'tipo',i.tipo,'estado',i.estado,'principal_id',i.principal_id,
          'designado',ci.designado,'designado_nome',(select nome from public.membros where registro = ci.designado),
          'situacao',ci.situacao,'conservacao',ci.conservacao,'local_conferido',ci.local_conferido,'comentario',ci.comentario,
          'conferido_em',ci.conferido_em,'quem',(select nome from public.membros where registro = ci.conferido_por),
          'modo',ci.modo,'no_labbio',ci.no_labbio,'distancia_m',ci.distancia_m,'precisao_m',ci.precisao_m)
          || case when v_gestor or ci.conferido_por = v_reg then jsonb_build_object('latitude',ci.latitude,'longitude',ci.longitude) else '{}'::jsonb end
          order by (ci.designado = v_reg and ci.situacao is null) desc, i.local nulls last, i.descricao), '[]'::jsonb)
        from public.patrimonio_campanha_itens ci join public.patrimonio_itens i on i.id = ci.item_id
       where ci.campanha_id = c.id and (v_gestor or ci.designado = v_reg)))
      order by (c.estado = 'aberta') desc, c.criada_em desc), '[]'::jsonb)
     from public.patrimonio_campanhas c
    where (c.estado = 'aberta' or c.encerrada_em > now() - interval '365 days')
      and (v_gestor or exists (select 1 from public.patrimonio_campanha_itens ci where ci.campanha_id = c.id and ci.designado = v_reg))));
end $$;

revoke execute on function public.patrimonio_conferencia_referencia(),
  public.patrimonio_conferencia_camera(uuid,text,double precision,double precision,double precision,text) from public, anon;
grant execute on function public.patrimonio_conferencia_referencia(),
  public.patrimonio_conferencia_camera(uuid,text,double precision,double precision,double precision,text) to authenticated;

insert into public.migracoes(id, descricao) values ('2.36.0_patrimonio_conferencia_camera',
  'Patrimônio: conferência de inventário pela câmera, lendo o QR do ID, com a localização comparada ao LabBio; a coordenada só é guardada fora dele')
on conflict (id) do nothing;
commit;
