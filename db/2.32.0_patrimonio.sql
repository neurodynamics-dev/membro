begin;

-- Patrimônio da NeuroDynamics. O cadastro e as decisões são RPCs; as tabelas
-- não ficam abertas para escrita direta pelo navegador.
create table if not exists public.patrimonio_itens (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('equipe','pessoal','comodato')),
  descricao text not null,
  foto_path text,
  danos boolean not null default false,
  danos_descricao text,
  local text,
  origem text,
  responsavel_registro integer references public.membros(registro),
  responsavel_externo text,
  responsavel_email text,
  responsavel_telefone text,
  sme_registro integer references public.membros(registro),
  sme_externo text,
  organizacao_proprietaria text,
  numero_patrimonio text,
  instrucoes_guarda text,
  retorno_em date,
  observacoes text,
  estado text not null default 'pendente' check (estado in ('pendente','ativo','perdido','baixado','recusado')),
  criado_por integer not null references public.membros(registro),
  aprovado_por integer references public.membros(registro),
  aprovado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check ((responsavel_registro is null) or (responsavel_externo is null)),
  check (tipo <> 'comodato' or (nullif(btrim(organizacao_proprietaria),'') is not null
        and nullif(btrim(numero_patrimonio),'') is not null
        and nullif(btrim(instrucoes_guarda),'') is not null))
);

create table if not exists public.patrimonio_etiquetas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  tipo text not null check (tipo in ('equipe','pessoal','custodia')),
  tamanho text not null check (tamanho in ('grande','pequena')),
  estado text not null default 'estoque' check (estado in ('estoque','reservada','ativa','comprometida','substituida')),
  item_id uuid references public.patrimonio_itens(id),
  substituida_por uuid references public.patrimonio_etiquetas(id),
  criada_por integer not null references public.membros(registro),
  criada_em timestamptz not null default now(),
  vinculada_em timestamptz,
  unique (id, item_id)
);

-- Códigos públicos iguais ao padrão do Authenticator: sorteio forte de 60
-- bits, alfabeto Crockford e grupos XXXX-XXXX-XXXX. A segunda checagem evita
-- colisão também com códigos de etiqueta, além das verificações de documentos.
create or replace function public.patrimonio_codigo_novo()
returns text language plpgsql volatile security definer set search_path = public as $$
declare v_codigo text;
begin
  loop
    v_codigo := public.doc_novo_verificador();
    exit when not exists(select 1 from public.patrimonio_etiquetas where codigo=v_codigo);
  end loop;
  return v_codigo;
end $$;
revoke execute on function public.patrimonio_codigo_novo() from public, anon, authenticated;
alter table public.patrimonio_etiquetas alter column codigo set default public.patrimonio_codigo_novo();

create unique index if not exists patrimonio_uma_etiqueta_ativa_por_item
  on public.patrimonio_etiquetas(item_id) where estado = 'ativa';
create index if not exists patrimonio_itens_estado on public.patrimonio_itens(estado, criado_em desc);
create index if not exists patrimonio_itens_responsavel on public.patrimonio_itens(responsavel_registro, estado);

create table if not exists public.patrimonio_movimentacoes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.patrimonio_itens(id),
  solicitante integer not null references public.membros(registro),
  local_destino text not null,
  responsavel_destino integer references public.membros(registro),
  responsavel_destino_externo text,
  movimentador text not null,
  prazo_ate date not null,
  estado text not null default 'pendente' check (estado in ('pendente','aprovada','recusada','concluida','expirada')),
  aprovada_responsavel_em timestamptz,
  aprovada_coordenacao_em timestamptz,
  extensao_solicitada date,
  extensao_aprovada_em timestamptz,
  aviso_prazo_enviado_em timestamptz,
  criada_em timestamptz not null default now()
);
create index if not exists patrimonio_mov_abertas on public.patrimonio_movimentacoes(estado, prazo_ate);

create table if not exists public.patrimonio_campanhas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  inicia_em date not null default current_date,
  termina_em date not null,
  estado text not null default 'aberta' check (estado in ('aberta','encerrada')),
  criada_por integer not null references public.membros(registro),
  criada_em timestamptz not null default now()
);
create table if not exists public.patrimonio_inventario_respostas (
  campanha_id uuid not null references public.patrimonio_campanhas(id),
  item_id uuid not null references public.patrimonio_itens(id),
  membro integer not null references public.membros(registro),
  resposta text not null check (resposta in ('presente','perdido')),
  respondida_em timestamptz not null default now(),
  primary key (campanha_id, item_id)
);
create table if not exists public.patrimonio_identificacao_alertas (
  id uuid primary key default gen_random_uuid(),
  etiqueta_id uuid not null references public.patrimonio_etiquetas(id),
  relato text,
  criado_em timestamptz not null default now()
);
create table if not exists public.patrimonio_envios (
  id bigint generated always as identity primary key,
  para_email text not null,
  para_nome text,
  assunto text not null,
  dados jsonb not null default '{}'::jsonb,
  enviado_em timestamptz,
  tentativas integer not null default 0,
  erro text,
  criado_em timestamptz not null default now()
);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('patrimonio','patrimonio',true,8388608,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=8388608,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists patrimonio_foto_enviar on storage.objects;
create policy patrimonio_foto_enviar on storage.objects for insert to authenticated
  with check (bucket_id='patrimonio' and split_part(name,'/',1)=auth.uid()::text);
drop policy if exists patrimonio_foto_apagar on storage.objects;
create policy patrimonio_foto_apagar on storage.objects for delete to authenticated
  using (bucket_id='patrimonio' and split_part(name,'/',1)=auth.uid()::text);

alter table public.patrimonio_itens enable row level security;
alter table public.patrimonio_etiquetas enable row level security;
alter table public.patrimonio_movimentacoes enable row level security;
alter table public.patrimonio_campanhas enable row level security;
alter table public.patrimonio_inventario_respostas enable row level security;
alter table public.patrimonio_identificacao_alertas enable row level security;
alter table public.patrimonio_envios enable row level security;
revoke all on public.patrimonio_itens, public.patrimonio_etiquetas, public.patrimonio_movimentacoes,
  public.patrimonio_campanhas, public.patrimonio_inventario_respostas, public.patrimonio_identificacao_alertas,
  public.patrimonio_envios from anon, authenticated;

create or replace function public.patrimonio_gestor(p_reg integer default public.portal_registro_atual())
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.papel_atual() in ('admin','pessoal'), false)
      or coalesce(public.esta_no_grupo(public.grupo_por_nome('NRO_COORD_OFFICE'), p_reg), false)
$$;

create or replace function public.patrimonio_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_itens jsonb;
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('codigo', e.codigo, 'etiqueta_tipo', e.tipo,
      'etiqueta_tamanho', e.tamanho) order by i.criado_em desc), '[]'::jsonb)
    into v_itens from public.patrimonio_itens i
    left join public.patrimonio_etiquetas e on e.item_id=i.id and e.estado='ativa'
   where i.estado <> 'recusado' and (i.tipo <> 'pessoal' or i.criado_por=v_reg or i.responsavel_registro=v_reg
      or public.patrimonio_gestor(v_reg));
  return jsonb_build_object('status','ok','itens',v_itens,'gestor',public.patrimonio_gestor(v_reg),
    'membros', (select coalesce(jsonb_agg(jsonb_build_object('registro',registro,'nome',nome,'email_nro',email_nro,'telefone',telefone)
       order by nome), '[]'::jsonb) from public.membros where status='Ativo'));
end $$;

create or replace function public.patrimonio_item_salvar(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_id uuid; v_tipo text := p->>'tipo';
begin
  if v_reg is null or not exists (select 1 from public.membros where registro=v_reg and status='Ativo') then
    return jsonb_build_object('status','sem_registro'); end if;
  if v_tipo not in ('equipe','pessoal','comodato') or length(btrim(coalesce(p->>'descricao',''))) < 3 then
    return jsonb_build_object('status','invalido'); end if;
  if nullif(btrim(p->>'foto_path'),'') is null then return jsonb_build_object('status','sem_foto'); end if;
  if p->>'etiqueta_id' is null then return jsonb_build_object('status','sem_etiqueta'); end if;
  if p->>'etiqueta_id' is not null and not exists (select 1 from public.patrimonio_etiquetas
       where id=(p->>'etiqueta_id')::uuid and estado='estoque'
         and tipo=case v_tipo when 'pessoal' then 'pessoal' when 'comodato' then 'custodia' else 'equipe' end) then
    return jsonb_build_object('status','etiqueta_indisponivel'); end if;
  insert into public.patrimonio_itens(tipo,descricao,foto_path,danos,danos_descricao,local,origem,
    responsavel_registro,responsavel_externo,responsavel_email,responsavel_telefone,sme_registro,sme_externo,
    organizacao_proprietaria,numero_patrimonio,instrucoes_guarda,retorno_em,observacoes,estado,criado_por)
  values (v_tipo,btrim(p->>'descricao'),nullif(p->>'foto_path',''),coalesce((p->>'danos')::boolean,false),
    nullif(btrim(p->>'danos_descricao'),''),nullif(btrim(p->>'local'),''),nullif(btrim(p->>'origem'),''),
    nullif(p->>'responsavel_registro','')::integer,nullif(btrim(p->>'responsavel_externo'),''),
    nullif(btrim(p->>'responsavel_email'),''),nullif(regexp_replace(coalesce(p->>'responsavel_telefone',''), '\D','','g'),''),
    nullif(p->>'sme_registro','')::integer,nullif(btrim(p->>'sme_externo'),''),
    nullif(btrim(p->>'organizacao_proprietaria'),''),nullif(btrim(p->>'numero_patrimonio'),''),
    nullif(btrim(p->>'instrucoes_guarda'),''),nullif(p->>'retorno_em','')::date,nullif(btrim(p->>'observacoes'),''),
    case when v_tipo='equipe' then 'pendente' else 'ativo' end,v_reg) returning id into v_id;
  if p->>'etiqueta_id' is not null then
    update public.patrimonio_etiquetas set estado=case when v_tipo='equipe' then 'reservada' else 'ativa' end,
      item_id=v_id,vinculada_em=now()
     where id=(p->>'etiqueta_id')::uuid;
  end if;
  return jsonb_build_object('status','ok','id',v_id,'aprovacao',v_tipo='equipe');
end $$;

create or replace function public.patrimonio_decidir(p_id uuid, p_aprovar boolean, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_item public.patrimonio_itens%rowtype;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  select * into v_item from public.patrimonio_itens where id=p_id for update;
  if not found or v_item.estado <> 'pendente' then return jsonb_build_object('status','fora_de_aprovacao'); end if;
  if p_aprovar and not exists(select 1 from public.patrimonio_etiquetas where item_id=p_id and estado='reservada') then
    return jsonb_build_object('status','sem_etiqueta');
  end if;
  if p_aprovar then update public.patrimonio_etiquetas set estado='ativa' where item_id=p_id and estado='reservada';
  else update public.patrimonio_etiquetas set estado='estoque',item_id=null,vinculada_em=null where item_id=p_id and estado='reservada'; end if;
  update public.patrimonio_itens set estado=case when p_aprovar then 'ativo' else 'recusado' end,
    aprovado_por=v_reg, aprovado_em=case when p_aprovar then now() end,
    observacoes=concat_ws(E'\n',observacoes,case when not p_aprovar then 'Recusado: '||left(coalesce(p_motivo,''),500) end), atualizado_em=now()
   where id=p_id;
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_etiquetas_gerar(p_tipo text, p_tamanho text, p_quantidade integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_rows jsonb;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if p_tipo not in ('equipe','pessoal','custodia') or p_tamanho not in ('grande','pequena') or p_quantidade not between 1 and 250 then
    return jsonb_build_object('status','invalido'); end if;
  with novos as (insert into public.patrimonio_etiquetas(tipo,tamanho,criada_por)
    select p_tipo,p_tamanho,v_reg from generate_series(1,p_quantidade) returning id,codigo,tipo,tamanho)
  select jsonb_agg(to_jsonb(n)) into v_rows from novos n;
  return jsonb_build_object('status','ok','etiquetas',coalesce(v_rows,'[]'::jsonb));
end $$;

create or replace function public.patrimonio_etiquetas_estoque()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  return jsonb_build_object('status','ok','etiquetas',(select coalesce(jsonb_agg(to_jsonb(e) order by e.codigo),'[]'::jsonb)
    from public.patrimonio_etiquetas e where e.estado='estoque'));
end $$;

create or replace function public.patrimonio_pendentes()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  return jsonb_build_object('status','ok','itens',(select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('codigo',e.codigo,
    'etiqueta_tipo',e.tipo,'etiqueta_tamanho',e.tamanho) order by i.criado_em),'[]'::jsonb)
    from public.patrimonio_itens i left join public.patrimonio_etiquetas e on e.item_id=i.id and e.estado='reservada'
    where i.estado='pendente'));
end $$;

create or replace function public.patrimonio_movimentacoes_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  return jsonb_build_object('status','ok','itens',(select coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('item',
    jsonb_build_object('id',i.id,'descricao',i.descricao,'codigo',e.codigo,'responsavel_registro',i.responsavel_registro,
      'responsavel_externo',i.responsavel_externo)) order by m.criada_em desc),'[]'::jsonb)
    from public.patrimonio_movimentacoes m join public.patrimonio_itens i on i.id=m.item_id
    left join public.patrimonio_etiquetas e on e.item_id=i.id and e.estado='ativa'
    where m.estado in ('pendente','aprovada') and (m.solicitante=v_reg or i.responsavel_registro=v_reg or public.patrimonio_gestor(v_reg))));
end $$;

create or replace function public.patrimonio_campanhas_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  return jsonb_build_object('status','ok','gestor',public.patrimonio_gestor(v_reg),'campanhas',
    (select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('itens',
      (select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'descricao',i.descricao,'codigo',e.codigo,'local',i.local,
        'responsavel_registro',i.responsavel_registro,'resposta',r.resposta) order by i.descricao),'[]'::jsonb)
       from public.patrimonio_itens i left join public.patrimonio_etiquetas e on e.item_id=i.id and e.estado='ativa'
       left join public.patrimonio_inventario_respostas r on r.campanha_id=c.id and r.item_id=i.id
       where i.estado='ativo' and i.tipo='equipe')) order by c.criada_em desc),'[]'::jsonb)
     from public.patrimonio_campanhas c where c.estado='aberta'));
end $$;

create or replace function public.patrimonio_etiqueta_substituir(p_item uuid, p_tamanho text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_old uuid; v_tipo text; v_new public.patrimonio_etiquetas%rowtype;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  select id into v_old from public.patrimonio_etiquetas where item_id=p_item and estado='ativa' for update;
  select case tipo when 'pessoal' then 'pessoal' when 'comodato' then 'custodia' else 'equipe' end into v_tipo from public.patrimonio_itens where id=p_item;
  if v_tipo is null or v_old is null then return jsonb_build_object('status','nao_encontrado'); end if;
  select * into v_new from public.patrimonio_etiquetas where estado='estoque' and tipo=v_tipo and tamanho=p_tamanho order by criada_em limit 1 for update;
  if not found then insert into public.patrimonio_etiquetas(tipo,tamanho,criada_por) values(v_tipo,p_tamanho,v_reg) returning * into v_new; end if;
  update public.patrimonio_etiquetas set estado='comprometida',substituida_por=v_new.id where id=v_old;
  update public.patrimonio_etiquetas set estado='ativa',item_id=p_item,vinculada_em=now() where id=v_new.id;
  return jsonb_build_object('status','ok','codigo',v_new.codigo);
end $$;

create or replace function public.patrimonio_consultar(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_e public.patrimonio_etiquetas%rowtype; v_i public.patrimonio_itens%rowtype;
        v_codigo text := public.doc_normalizar_verificador(p_codigo);
begin
  if v_codigo is null then return jsonb_build_object('status','invalido'); end if;
  select * into v_e from public.patrimonio_etiquetas where codigo=v_codigo;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if v_e.estado='comprometida' or v_e.estado='substituida' then
    return jsonb_build_object('status','identificacao_comprometida'); end if;
  if v_e.estado='estoque' or v_e.item_id is null then return jsonb_build_object('status','nao_vinculada'); end if;
  select * into v_i from public.patrimonio_itens where id=v_e.item_id and estado='ativo';
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  return jsonb_build_object('status','ok','item',jsonb_build_object('codigo',v_e.codigo,'tipo',case when v_e.tipo='custodia' then 'custodia' else 'nao_ufmg' end,
    'tamanho',v_e.tamanho,'descricao',v_i.descricao,'foto_path',v_i.foto_path,'local',v_i.local,
    'responsavel',coalesce((select nome from public.membros where registro=v_i.responsavel_registro),v_i.responsavel_externo),
    'email',v_i.responsavel_email,'telefone',v_i.responsavel_telefone,'sme',coalesce((select nome from public.membros where registro=v_i.sme_registro),v_i.sme_externo),
    'origem',v_i.origem,'danos',v_i.danos,'organizacao',v_i.organizacao_proprietaria,'numero_patrimonio',v_i.numero_patrimonio,
    'instrucoes_guarda',v_i.instrucoes_guarda,'retorno_em',v_i.retorno_em,'observacoes',v_i.observacoes));
end $$;

create or replace function public.patrimonio_identificacao_sinalizar(p_codigo text, p_relato text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_codigo text := public.doc_normalizar_verificador(p_codigo);
begin
  if v_codigo is null then return jsonb_build_object('status','invalido'); end if;
  select id into v_id from public.patrimonio_etiquetas where codigo=v_codigo;
  if v_id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  insert into public.patrimonio_identificacao_alertas(etiqueta_id,relato) values(v_id,left(nullif(btrim(p_relato),''),1000));
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_movimentacao_pedir(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_item public.patrimonio_itens%rowtype; v_id uuid;
begin
  select * into v_item from public.patrimonio_itens where id=(p->>'item_id')::uuid and estado='ativo';
  if v_reg is null or v_item.id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  if coalesce(nullif(p->>'prazo_ate','')::date,current_date) < current_date
     or nullif(btrim(p->>'local_destino'),'') is null or nullif(btrim(p->>'movimentador'),'') is null then
    return jsonb_build_object('status','invalido'); end if;
  insert into public.patrimonio_movimentacoes(item_id,solicitante,local_destino,responsavel_destino,responsavel_destino_externo,movimentador,prazo_ate)
  values(v_item.id,v_reg,btrim(p->>'local_destino'),nullif(p->>'responsavel_destino','')::integer,
    nullif(btrim(p->>'responsavel_destino_externo'),''),btrim(p->>'movimentador'),(p->>'prazo_ate')::date) returning id into v_id;
  if v_item.responsavel_registro is null or v_item.responsavel_registro=v_reg then
    update public.patrimonio_movimentacoes set aprovada_responsavel_em=now() where id=v_id;
  end if;
  insert into public.patrimonio_envios(para_email,para_nome,assunto,dados)
    select m.email_nro,m.nome,'Aprovação de movimentação de patrimônio',jsonb_build_object('tipo','movimentacao','id',v_id,'descricao',v_item.descricao,'prazo',p->>'prazo_ate')
      from public.membros m where m.status='Ativo' and m.email_nro is not null
       and public.esta_no_grupo(public.grupo_por_nome('NRO_COORD_OFFICE'),m.registro);
  if v_item.responsavel_registro is not null and v_item.responsavel_registro<>v_reg then
    insert into public.patrimonio_envios(para_email,para_nome,assunto,dados)
    select email_nro,nome,'Aprovação de movimentação de patrimônio',jsonb_build_object('tipo','movimentacao','id',v_id,'descricao',v_item.descricao,'prazo',p->>'prazo_ate')
      from public.membros where registro=v_item.responsavel_registro and email_nro is not null;
  end if;
  return jsonb_build_object('status','ok','id',v_id);
end $$;

create or replace function public.patrimonio_movimentacao_decidir(p_id uuid, p_aprovar boolean, p_etapa text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_mov public.patrimonio_movimentacoes%rowtype;
begin
  select * into v_mov from public.patrimonio_movimentacoes where id=p_id for update;
  if v_mov.id is null or v_mov.estado<>'pendente' then return jsonb_build_object('status','fora_de_aprovacao'); end if;
  if p_etapa='responsavel' then
    if not exists(select 1 from public.patrimonio_itens where id=v_mov.item_id and responsavel_registro=v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
    update public.patrimonio_movimentacoes set aprovada_responsavel_em=case when p_aprovar then now() end,
      estado=case when p_aprovar then estado else 'recusada' end where id=p_id;
  elsif p_etapa='coordenacao' and public.patrimonio_gestor(v_reg) then
    update public.patrimonio_movimentacoes set aprovada_coordenacao_em=case when p_aprovar then now() end,
      estado=case when not p_aprovar then 'recusada' when aprovada_responsavel_em is not null then 'aprovada' else estado end where id=p_id;
  elsif p_etapa='prorrogacao' and public.patrimonio_gestor(v_reg) and v_mov.extensao_solicitada is not null then
    update public.patrimonio_movimentacoes set prazo_ate=case when p_aprovar then extensao_solicitada else prazo_ate end,
      extensao_aprovada_em=case when p_aprovar then now() else null end,
      aviso_prazo_enviado_em=case when p_aprovar then null else aviso_prazo_enviado_em end,
      extensao_solicitada=null where id=p_id;
  else return jsonb_build_object('status','sem_permissao'); end if;
  update public.patrimonio_movimentacoes set estado='aprovada' where id=p_id and aprovada_coordenacao_em is not null and aprovada_responsavel_em is not null;
  update public.patrimonio_itens i set local=m.local_destino,
    responsavel_registro=m.responsavel_destino,responsavel_externo=m.responsavel_destino_externo,atualizado_em=now()
    from public.patrimonio_movimentacoes m where m.item_id=i.id and m.id=p_id and m.estado='aprovada';
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_movimentacao_prorrogar(p_id uuid, p_novo_prazo date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_mov public.patrimonio_movimentacoes%rowtype;
begin
  select * into v_mov from public.patrimonio_movimentacoes where id=p_id for update;
  if v_mov.id is null or v_mov.estado<>'aprovada' then return jsonb_build_object('status','fora_do_prazo'); end if;
  if v_mov.solicitante<>v_reg and not exists(select 1 from public.patrimonio_itens where id=v_mov.item_id and responsavel_registro=v_reg)
     and not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if v_mov.extensao_solicitada is not null then return jsonb_build_object('status','ja_solicitada'); end if;
  if p_novo_prazo<=v_mov.prazo_ate or p_novo_prazo>(v_mov.prazo_ate+interval '6 months')::date then return jsonb_build_object('status','prazo_invalido'); end if;
  update public.patrimonio_movimentacoes set extensao_solicitada=p_novo_prazo where id=p_id;
  insert into public.patrimonio_envios(para_email,para_nome,assunto,dados)
    select m.email_nro,m.nome,'Aprovação de prorrogação de movimentação',jsonb_build_object('tipo','prorrogacao','id',p_id,'prazo',p_novo_prazo)
      from public.membros m where m.status='Ativo' and m.email_nro is not null
       and public.esta_no_grupo(public.grupo_por_nome('NRO_COORD_OFFICE'),m.registro);
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_responsaveis_membro(p_registro integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer:=public.portal_registro_atual();
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  return jsonb_build_object('status','ok','itens',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'codigo',e.codigo,'descricao',i.descricao,'tipo',i.tipo,'local',i.local) order by i.descricao),'[]'::jsonb)
    from public.patrimonio_itens i left join public.patrimonio_etiquetas e on e.item_id=i.id and e.estado='ativa'
    where i.responsavel_registro=p_registro and i.estado='ativo'));
end $$;

create or replace function public.patrimonio_desligamento_transferir(p_registro integer,p_transferencias jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer:=public.portal_registro_atual(); r record; v_count integer:=0; v_esperado integer;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  v_esperado:=jsonb_array_length(coalesce(p_transferencias,'[]'::jsonb));
  if v_esperado=0 then return jsonb_build_object('status','invalido'); end if;
  if exists(select 1 from jsonb_to_recordset(p_transferencias) as x(item_id uuid,responsavel_registro integer,responsavel_externo text,email text)
      where x.responsavel_registro=p_registro or (x.responsavel_registro is null and nullif(btrim(x.responsavel_externo),'') is null)
        or nullif(btrim(x.email),'') is null
        or (x.responsavel_registro is not null and not exists(select 1 from public.membros m where m.registro=x.responsavel_registro and m.status='Ativo'))) then
    return jsonb_build_object('status','responsavel_invalido');
  end if;
  perform i.id from public.patrimonio_itens i join jsonb_to_recordset(p_transferencias) as x(item_id uuid) on x.item_id=i.id
    where i.responsavel_registro=p_registro and i.estado='ativo' for update of i;
  select count(distinct i.id) into v_count from public.patrimonio_itens i join jsonb_to_recordset(p_transferencias) as x(item_id uuid) on x.item_id=i.id
    where i.responsavel_registro=p_registro and i.estado='ativo';
  if v_count<>v_esperado then return jsonb_build_object('status','item_alterado'); end if;
  v_count:=0;
  for r in select * from jsonb_to_recordset(coalesce(p_transferencias,'[]'::jsonb)) as x(item_id uuid,responsavel_registro integer,responsavel_externo text,email text,telefone text) loop
    update public.patrimonio_itens set responsavel_registro=r.responsavel_registro,responsavel_externo=nullif(btrim(r.responsavel_externo),''),
      responsavel_email=nullif(btrim(r.email),''),responsavel_telefone=nullif(regexp_replace(coalesce(r.telefone,''),'\D','','g'),''),atualizado_em=now()
      where id=r.item_id and responsavel_registro=p_registro and estado='ativo';
    if not found then raise exception 'item_alterado'; end if;
    v_count:=v_count+1;
  end loop;
  insert into public.patrimonio_envios(para_email,para_nome,assunto,dados)
  with transferencias as (select * from jsonb_to_recordset(p_transferencias) as x(item_id uuid,responsavel_registro integer,responsavel_externo text,email text,telefone text))
  select coalesce(nullif(btrim(t.email),''),m.email_nro),coalesce(m.nome,nullif(btrim(t.responsavel_externo),'')),
    'Itens sob sua responsabilidade',jsonb_build_object('tipo','transferencia','itens',jsonb_agg(jsonb_build_object('codigo',e.codigo,'descricao',i.descricao,'local',i.local) order by i.descricao))
    from transferencias t join public.patrimonio_itens i on i.id=t.item_id
    left join public.patrimonio_etiquetas e on e.item_id=i.id and e.estado='ativa'
    left join public.membros m on m.registro=t.responsavel_registro
   group by coalesce(nullif(btrim(t.email),''),m.email_nro),coalesce(m.nome,nullif(btrim(t.responsavel_externo),''))
   having coalesce(nullif(btrim(t.email),''),m.email_nro) is not null;
  return jsonb_build_object('status','ok','itens',v_count);
end $$;

create or replace function public.patrimonio_campanha_criar(p_titulo text, p_termina date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_id uuid;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if p_termina < current_date or nullif(btrim(p_titulo),'') is null then return jsonb_build_object('status','invalido'); end if;
  insert into public.patrimonio_campanhas(titulo,termina_em,criada_por) values(btrim(p_titulo),p_termina,v_reg) returning id into v_id;
  return jsonb_build_object('status','ok','id',v_id);
end $$;

create or replace function public.patrimonio_inventario_responder(p_campanha uuid, p_item uuid, p_resposta text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if v_reg is null or p_resposta not in ('presente','perdido') then return jsonb_build_object('status','invalido'); end if;
  if not exists(select 1 from public.patrimonio_campanhas c join public.patrimonio_itens i on i.estado='ativo'
    where c.id=p_campanha and c.estado='aberta' and c.termina_em>=current_date and i.id=p_item) then
    return jsonb_build_object('status','campanha_ou_item_indisponivel');
  end if;
  insert into public.patrimonio_inventario_respostas(campanha_id,item_id,membro,resposta)
  values(p_campanha,p_item,v_reg,p_resposta) on conflict(campanha_id,item_id) do update
   set membro=excluded.membro,resposta=excluded.resposta,respondida_em=now();
  if p_resposta='perdido' then update public.patrimonio_itens set estado='perdido',atualizado_em=now() where id=p_item; end if;
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_responsavel_atribuir(p_item uuid, p_registro integer, p_externo text, p_email text, p_telefone text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_ant public.patrimonio_itens%rowtype; v_novo public.membros%rowtype; v_qtd integer; v_codigo text;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  update public.patrimonio_itens set responsavel_registro=p_registro,responsavel_externo=nullif(btrim(p_externo),''),
    responsavel_email=nullif(btrim(p_email),''),responsavel_telefone=nullif(regexp_replace(coalesce(p_telefone,''),'\D','','g'),''),atualizado_em=now()
   where id=p_item and estado='ativo' returning * into strict v_ant;
  select e.codigo into v_codigo from public.patrimonio_etiquetas e where e.item_id=p_item and e.estado='ativa';
  select count(*) into v_qtd from public.patrimonio_itens where responsavel_registro=p_registro and estado='ativo';
  if p_registro is not null then select * into v_novo from public.membros where registro=p_registro; end if;
  if coalesce(v_novo.email_nro,p_email) is not null then
    insert into public.patrimonio_envios(para_email,para_nome,assunto,dados)
    values(coalesce(v_novo.email_nro,p_email),coalesce(v_novo.nome,p_externo),'Itens sob sua responsabilidade',
      jsonb_build_object('tipo','transferencia','itens',jsonb_build_array(jsonb_build_object('codigo',v_codigo,'descricao',v_ant.descricao,'local',v_ant.local))));
  end if;
  return jsonb_build_object('status','ok','itens',v_qtd);
exception when no_data_found then return jsonb_build_object('status','nao_encontrado');
end $$;

create or replace function public.patrimonio_emails_lote(p_limite integer default 30)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  with vencidos as (
    select m.id,m.solicitante,i.responsavel_registro,i.responsavel_email,i.descricao,m.prazo_ate
      from public.patrimonio_movimentacoes m join public.patrimonio_itens i on i.id=m.item_id
     where m.estado='aprovada' and m.prazo_ate<=current_date and m.aviso_prazo_enviado_em is null
     for update of m skip locked
  )
  insert into public.patrimonio_envios(para_email,para_nome,assunto,dados)
  select p.email_nro,p.nome,'Prazo de movimentação de patrimônio encerrado',jsonb_build_object('tipo','prazo','id',v.id,'descricao',v.descricao,'prazo',v.prazo_ate)
    from vencidos v join public.membros p on p.registro=v.solicitante where p.email_nro is not null
  union all
  select coalesce(r.email_nro,v.responsavel_email),r.nome,'Prazo de movimentação de patrimônio encerrado',jsonb_build_object('tipo','prazo','id',v.id,'descricao',v.descricao,'prazo',v.prazo_ate)
    from vencidos v left join public.membros r on r.registro=v.responsavel_registro
   where coalesce(r.email_nro,v.responsavel_email) is not null and v.responsavel_registro is distinct from v.solicitante;
  update public.patrimonio_movimentacoes set aviso_prazo_enviado_em=now()
   where id in (select id from public.patrimonio_movimentacoes where estado='aprovada' and prazo_ate<=current_date and aviso_prazo_enviado_em is null);
  with lote as (select id from public.patrimonio_envios where enviado_em is null and tentativas<5 order by criado_em for update skip locked limit greatest(1,least(p_limite,100))),
  rows as (select e.* from public.patrimonio_envios e join lote using(id))
  select coalesce(jsonb_agg(to_jsonb(rows)),'[]'::jsonb) into v from rows;
  return v;
end $$;
create or replace function public.patrimonio_emails_baixa(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.patrimonio_envios set enviado_em=now(),tentativas=tentativas+1,erro=null where id in
    (select (x->>'id')::bigint from jsonb_array_elements(coalesce(p->'enviados','[]'::jsonb)) x);
  update public.patrimonio_envios set tentativas=tentativas+1,erro=left(x->>'erro',500) from jsonb_array_elements(coalesce(p->'falhas','[]'::jsonb)) x where patrimonio_envios.id=(x->>'id')::bigint;
  return jsonb_build_object('status','ok');
end $$;

-- A consulta pública só expõe campos selecionados por patrimonio_consultar.
do $$ declare f text; begin
  foreach f in array array['patrimonio_gestor(integer)','patrimonio_listar()','patrimonio_item_salvar(jsonb)',
    'patrimonio_decidir(uuid,boolean,text)','patrimonio_etiquetas_gerar(text,text,integer)','patrimonio_etiquetas_estoque()',
    'patrimonio_pendentes()','patrimonio_movimentacoes_listar()','patrimonio_campanhas_listar()',
    'patrimonio_etiqueta_substituir(uuid,text)','patrimonio_consultar(text)','patrimonio_identificacao_sinalizar(text,text)',
    'patrimonio_movimentacao_pedir(jsonb)','patrimonio_movimentacao_decidir(uuid,boolean,text)',
    'patrimonio_movimentacao_prorrogar(uuid,date)','patrimonio_responsaveis_membro(integer)','patrimonio_desligamento_transferir(integer,jsonb)',
    'patrimonio_campanha_criar(text,date)','patrimonio_inventario_responder(uuid,uuid,text)',
    'patrimonio_responsavel_atribuir(uuid,integer,text,text,text)','patrimonio_emails_lote(integer)','patrimonio_emails_baixa(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated',f);
  end loop;
end $$;
grant execute on function public.patrimonio_listar(), public.patrimonio_item_salvar(jsonb), public.patrimonio_decidir(uuid,boolean,text),
  public.patrimonio_etiquetas_gerar(text,text,integer), public.patrimonio_etiquetas_estoque(), public.patrimonio_etiqueta_substituir(uuid,text),
  public.patrimonio_pendentes(), public.patrimonio_movimentacoes_listar(), public.patrimonio_campanhas_listar(),
  public.patrimonio_movimentacao_pedir(jsonb), public.patrimonio_movimentacao_decidir(uuid,boolean,text),
  public.patrimonio_movimentacao_prorrogar(uuid,date), public.patrimonio_responsaveis_membro(integer), public.patrimonio_desligamento_transferir(integer,jsonb),
  public.patrimonio_campanha_criar(text,date), public.patrimonio_inventario_responder(uuid,uuid,text),
  public.patrimonio_responsavel_atribuir(uuid,integer,text,text,text) to authenticated;
grant execute on function public.patrimonio_consultar(text), public.patrimonio_identificacao_sinalizar(text,text) to anon, authenticated;
grant execute on function public.patrimonio_emails_lote(integer), public.patrimonio_emails_baixa(jsonb) to service_role;

insert into public.migracoes(id, descricao) values ('2.32.0_patrimonio', 'Inventário da equipe, etiquetas, consulta pública, movimentação e campanhas')
on conflict(id) do nothing;
commit;
