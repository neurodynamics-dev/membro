begin;

-- ============================================================
-- 2.33.0: patrimônio, as correções da 2.32.0.
--
--  1. O código da etiqueta: letra, três números, duas letras e o dígito
--     verificador (K394TW-9). Sem os caracteres que se confundem: as
--     letras B D G I L O Q S U V Z e os números 0 1 5 8 não entram. O
--     dígito é a soma ponderada (pesos 1 a 6) dos seis primeiros, módulo
--     17; só se emitem os códigos em que a soma cai entre 0 e 5, e o
--     dígito é o número nessa posição de "234679". Assim, um caractere
--     trocado ou dois vizinhos invertidos nunca formam outro código
--     válido. Os códigos da 2.32.0 (ND-000001) continuam valendo.
--  2. A etiqueta se vincula pelo código digitado (a etiqueta física na
--     mão), não por uma lista do estoque. Azul e amarela saem do mesmo
--     arquivo de impressão (a família "comum"): o SOMA não sabe em que
--     rolo cada código foi impresso, então diz a cor a pegar pelo tipo do
--     bem (equipe, azul; pessoal, amarela) e confere só a família. A
--     vermelha (comodato) tem texto próprio e lotes próprios. Etiquetas
--     nascem em lotes, um por família e tamanho, para a Zebra.
--  3. Conjuntos: um item principal e os itens que o acompanham
--     (periféricos, acessórios). Cada um tem a sua etiqueta; o conjunto
--     fica no mesmo local e se movimenta junto.
--  4. Bem pessoal tem proprietário (o próprio membro, outro membro ou
--     alguém de fora), não pede origem do recurso nem aprovação e não
--     passa por movimentação: quem é dono muda o local.
--  5. A movimentação é temporária: tem destino, quem responde por ela e
--     prazo. Aprovada, o conjunto vai para o destino; no retorno, volta
--     ao local de origem. Aprovam o responsável pelo item (se não foi
--     ele quem pediu) e alguém do NRO_COORD_OFFICE que não seja quem
--     pediu.
--  6. Os relatos da consulta pública chegam à coordenação (lista e
--     e-mail); a campanha de inventário confere por código, marca "não
--     encontrado" sem dar o item por perdido, e quem decide a perda é a
--     coordenação. O item perdido continua na consulta pública, para
--     quem o achar avisar a equipe.
--  7. Correções: a baixa dos e-mails com falha (antes nunca contava a
--     tentativa), o histórico de cada item e o desligamento, que só
--     pede repasse de bem da equipe ou em comodato.
-- Depende da 2.32.0. Pode rodar de novo.
-- ============================================================

-- ---------- o código ----------
create or replace function public.patrimonio_codigo_soma(p_corpo text)
returns integer language plpgsql immutable set search_path = public as $$
declare l constant text := 'ACEFHJKMNPRTWXY'; d constant text := '234679'; s integer := 0; i integer; v integer;
begin
  if p_corpo is null or p_corpo !~ '^[ACEFHJKMNPRTWXY][234679]{3}[ACEFHJKMNPRTWXY]{2}$' then return null; end if;
  for i in 1..6 loop
    v := case when i in (1,5,6) then strpos(l, substr(p_corpo,i,1)) else strpos(d, substr(p_corpo,i,1)) end - 1;
    s := s + i * v;
  end loop;
  return s % 17;
end $$;

-- O que se digita, do jeito que se guarda: K394TW-9. Devolve null se o
-- formato ou o dígito não conferem.
create or replace function public.patrimonio_codigo_normalizar(p text)
returns text language plpgsql immutable set search_path = public as $$
declare x text := upper(regexp_replace(coalesce(p,''), '[^0-9A-Za-z]', '', 'g')); s integer;
begin
  if length(x) <> 7 then return null; end if;
  s := public.patrimonio_codigo_soma(substr(x,1,6));
  if s is null or s > 5 or substr('234679', s+1, 1) <> substr(x,7,1) then return null; end if;
  return substr(x,1,6) || '-' || substr(x,7,1);
end $$;

-- Sorteio a partir de gen_random_uuid() (aleatório de verdade, sem
-- depender do schema do pgcrypto), repetido até cair num código válido
-- que ainda não exista.
create or replace function public.patrimonio_codigo_novo()
returns text language plpgsql volatile security definer set search_path = public as $$
declare l constant text := 'ACEFHJKMNPRTWXY'; d constant text := '234679'; b bytea; c text; s integer;
begin
  loop
    b := uuid_send(gen_random_uuid());
    c := substr(l, get_byte(b,0) % 15 + 1, 1) || substr(d, get_byte(b,1) % 6 + 1, 1)
      || substr(d, get_byte(b,2) % 6 + 1, 1) || substr(d, get_byte(b,3) % 6 + 1, 1)
      || substr(l, get_byte(b,4) % 15 + 1, 1) || substr(l, get_byte(b,5) % 15 + 1, 1);
    s := public.patrimonio_codigo_soma(c);
    continue when s > 5;
    c := c || '-' || substr(d, s+1, 1);
    exit when not exists (select 1 from public.patrimonio_etiquetas where codigo = c);
  end loop;
  return c;
end $$;

-- A etiqueta de um código digitado: o formato novo (com o dígito
-- conferido) ou, do jeito que foi impresso, um código da 2.32.0.
create or replace function public.patrimonio_etiqueta_do_codigo(p text)
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.patrimonio_etiquetas
   where codigo = coalesce(public.patrimonio_codigo_normalizar(p), upper(btrim(coalesce(p,''))))
   limit 1 $$;

-- ---------- o esquema ----------
create table if not exists public.patrimonio_lotes (
  id uuid primary key default gen_random_uuid(),
  numero integer generated always as identity,
  tipo text not null check (tipo in ('comum','custodia')),
  tamanho text not null check (tamanho in ('grande','pequena')),
  quantidade integer not null,
  criado_por integer not null references public.membros(registro),
  criado_em timestamptz not null default now(),
  baixado_em timestamptz
);
alter table public.patrimonio_etiquetas add column if not exists lote_id uuid references public.patrimonio_lotes(id);
alter table public.patrimonio_etiquetas drop constraint if exists patrimonio_etiquetas_tipo_check;
-- as etiquetas da 2.32.0 já presas a um item guardam a cor de então; as do estoque viram "comum"
update public.patrimonio_etiquetas set tipo = 'comum' where tipo in ('equipe','pessoal') and estado = 'estoque';
alter table public.patrimonio_etiquetas add constraint patrimonio_etiquetas_tipo_check check (tipo in ('comum','equipe','pessoal','custodia'));
alter table public.patrimonio_etiquetas alter column codigo set default public.patrimonio_codigo_novo();
-- etiquetas em estoque com o código antigo nunca foram para um item: ganham código novo
update public.patrimonio_etiquetas set codigo = public.patrimonio_codigo_novo()
 where estado = 'estoque' and item_id is null and public.patrimonio_codigo_normalizar(codigo) is null;
drop sequence if exists public.patrimonio_etiqueta_seq;

alter table public.patrimonio_itens add column if not exists principal_id uuid references public.patrimonio_itens(id);
alter table public.patrimonio_itens drop constraint if exists patrimonio_itens_principal_check;
alter table public.patrimonio_itens add constraint patrimonio_itens_principal_check check (principal_id is null or principal_id <> id);
create index if not exists patrimonio_itens_principal on public.patrimonio_itens(principal_id) where principal_id is not null;

alter table public.patrimonio_movimentacoes add column if not exists local_origem text;
alter table public.patrimonio_movimentacoes add column if not exists responsavel_mov_registro integer references public.membros(registro);
alter table public.patrimonio_movimentacoes add column if not exists motivo text;
alter table public.patrimonio_movimentacoes add column if not exists itens uuid[] not null default '{}';
alter table public.patrimonio_movimentacoes add column if not exists aprovada_responsavel_por integer references public.membros(registro);
alter table public.patrimonio_movimentacoes add column if not exists aprovada_coordenacao_por integer references public.membros(registro);
alter table public.patrimonio_movimentacoes add column if not exists decisao_motivo text;
alter table public.patrimonio_movimentacoes add column if not exists retornada_em timestamptz;
alter table public.patrimonio_movimentacoes add column if not exists retornada_por integer references public.membros(registro);
-- a prorrogação passa pelo mesmo grupo da movimentação: responsável pelo item e coordenação
alter table public.patrimonio_movimentacoes add column if not exists extensao_pedida_por integer references public.membros(registro);
alter table public.patrimonio_movimentacoes add column if not exists extensao_responsavel_em timestamptz;
alter table public.patrimonio_movimentacoes add column if not exists extensao_coordenacao_em timestamptz;
-- o número que o manifesto e os e-mails mostram (Movimentação nº 12)
alter table public.patrimonio_movimentacoes add column if not exists numero integer generated by default as identity;
alter table public.patrimonio_movimentacoes drop constraint if exists patrimonio_movimentacoes_estado_check;
alter table public.patrimonio_movimentacoes add constraint patrimonio_movimentacoes_estado_check
  check (estado in ('pendente','aprovada','recusada','concluida','expirada','cancelada'));
update public.patrimonio_movimentacoes m set itens = array[m.item_id] where itens = '{}';

alter table public.patrimonio_inventario_respostas drop constraint if exists patrimonio_inventario_respostas_resposta_check;
update public.patrimonio_inventario_respostas set resposta = 'nao_encontrado' where resposta = 'perdido';
alter table public.patrimonio_inventario_respostas add constraint patrimonio_inventario_respostas_resposta_check
  check (resposta in ('presente','nao_encontrado'));
alter table public.patrimonio_campanhas add column if not exists encerrada_em timestamptz;
alter table public.patrimonio_campanhas add column if not exists encerrada_por integer references public.membros(registro);

alter table public.patrimonio_identificacao_alertas add column if not exists tipo text not null default 'comprometida';
alter table public.patrimonio_identificacao_alertas drop constraint if exists patrimonio_identificacao_alertas_tipo_check;
alter table public.patrimonio_identificacao_alertas add constraint patrimonio_identificacao_alertas_tipo_check
  check (tipo in ('comprometida','encontrado','outro'));
alter table public.patrimonio_identificacao_alertas add column if not exists contato text;
alter table public.patrimonio_identificacao_alertas add column if not exists item_id uuid references public.patrimonio_itens(id);
alter table public.patrimonio_identificacao_alertas add column if not exists resolvido_em timestamptz;
alter table public.patrimonio_identificacao_alertas add column if not exists resolvido_por integer references public.membros(registro);
alter table public.patrimonio_identificacao_alertas add column if not exists resolucao text;
update public.patrimonio_identificacao_alertas a set item_id = e.item_id
  from public.patrimonio_etiquetas e where e.id = a.etiqueta_id and a.item_id is null;

-- o histórico de cada item: o que aconteceu, quem fez e quando
create table if not exists public.patrimonio_eventos (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.patrimonio_itens(id),
  tipo text not null,
  texto text not null,
  membro integer references public.membros(registro),
  em timestamptz not null default now()
);
create index if not exists patrimonio_eventos_item on public.patrimonio_eventos(item_id, em desc);

alter table public.patrimonio_lotes enable row level security;
alter table public.patrimonio_eventos enable row level security;
revoke all on public.patrimonio_lotes, public.patrimonio_eventos from anon, authenticated;

create or replace function public.patrimonio_evento(p_item uuid, p_tipo text, p_texto text, p_membro integer default public.portal_registro_atual())
returns void language sql security definer set search_path = public as $$
  insert into public.patrimonio_eventos(item_id, tipo, texto, membro) values (p_item, p_tipo, left(p_texto, 500), p_membro) $$;

-- a família da etiqueta que serve para o tipo do bem
create or replace function public.patrimonio_tipo_etiqueta(p_tipo text)
returns text language sql immutable as $$
  select case p_tipo when 'comodato' then 'custodia' else 'comum' end $$;
-- a família de uma etiqueta (as da 2.32.0 tinham a cor no tipo)
create or replace function public.patrimonio_familia(p_tipo_etiqueta text)
returns text language sql immutable as $$
  select case p_tipo_etiqueta when 'custodia' then 'custodia' else 'comum' end $$;

-- Quem cuida do item no dia a dia: a coordenação sempre; o bem pessoal,
-- também quem é dono e quem o registrou.
create or replace function public.patrimonio_pode_editar(p_item public.patrimonio_itens, p_reg integer)
returns boolean language sql stable security definer set search_path = public as $$
  select p_reg is not null and (public.patrimonio_gestor(p_reg)
    or (p_item.tipo = 'pessoal' and (p_item.criado_por = p_reg or p_item.responsavel_registro = p_reg))
    or (p_item.estado = 'pendente' and p_item.criado_por = p_reg)) $$;

create or replace function public.patrimonio_emails_coordenacao(p_assunto text, p_dados jsonb, p_exceto integer default null)
returns void language sql security definer set search_path = public as $$
  insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
  select m.email_nro, m.nome, p_assunto, p_dados from public.membros m
   where m.status = 'Ativo' and m.email_nro is not null and m.registro is distinct from p_exceto
     and public.esta_no_grupo(public.grupo_por_nome('NRO_COORD_OFFICE'), m.registro) $$;

-- O item, como as telas o recebem: a etiqueta (ativa, ou reservada no
-- cadastro que aguarda aprovação), o conjunto e a movimentação em curso.
create or replace function public.patrimonio_item_json(i public.patrimonio_itens)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(i) || jsonb_build_object(
    'codigo', e.codigo, 'etiqueta_tipo', e.tipo, 'etiqueta_tamanho', e.tamanho, 'etiqueta_estado', e.estado,
    'responsavel_nome', (select nome from public.membros where registro = i.responsavel_registro),
    'sme_nome', (select nome from public.membros where registro = i.sme_registro),
    'criado_por_nome', (select nome from public.membros where registro = i.criado_por),
    'principal', (select jsonb_build_object('id', p.id, 'descricao', p.descricao,
        'codigo', (select codigo from public.patrimonio_etiquetas where item_id = p.id and estado in ('ativa','reservada') limit 1))
      from public.patrimonio_itens p where p.id = i.principal_id),
    'acessorios', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'descricao', a.descricao, 'estado', a.estado,
        'codigo', (select codigo from public.patrimonio_etiquetas where item_id = a.id and estado in ('ativa','reservada') limit 1))
        order by a.descricao), '[]'::jsonb)
      from public.patrimonio_itens a where a.principal_id = i.id and a.estado not in ('recusado','baixado')),
    'movimentacao', (select jsonb_build_object('id', m.id, 'estado', m.estado, 'local_destino', m.local_destino, 'prazo_ate', m.prazo_ate,
        'responsavel', coalesce((select nome from public.membros where registro = m.responsavel_mov_registro), m.movimentador))
      from public.patrimonio_movimentacoes m where m.estado in ('pendente','aprovada')
        and (m.item_id = i.id or i.id = any(m.itens)) order by m.criada_em desc limit 1),
    'alertas', (select count(*) from public.patrimonio_identificacao_alertas a where a.item_id = i.id and a.resolvido_em is null))
  from (select 1) x
  left join lateral (select * from public.patrimonio_etiquetas where item_id = i.id and estado in ('ativa','reservada')
    order by (estado = 'ativa') desc limit 1) e on true $$;

-- ---------- listar ----------
create or replace function public.patrimonio_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_gestor boolean;
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  v_gestor := public.patrimonio_gestor(v_reg);
  return jsonb_build_object('status','ok','gestor',v_gestor,'eu',v_reg,
    'itens', (select coalesce(jsonb_agg(public.patrimonio_item_json(i) order by i.criado_em desc), '[]'::jsonb)
      from public.patrimonio_itens i
     where i.estado <> 'recusado' and (i.tipo <> 'pessoal' or i.criado_por = v_reg or i.responsavel_registro = v_reg or v_gestor)),
    'membros', (select coalesce(jsonb_agg(jsonb_build_object('registro',registro,'nome',nome,'email_nro',email_nro,'telefone',telefone)
       order by nome), '[]'::jsonb) from public.membros where status = 'Ativo'),
    'alertas', case when v_gestor then (select count(*) from public.patrimonio_identificacao_alertas where resolvido_em is null) else 0 end);
end $$;

create or replace function public.patrimonio_item_historico(p_item uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_i public.patrimonio_itens%rowtype;
begin
  select * into v_i from public.patrimonio_itens where id = p_item;
  if v_reg is null or v_i.id is null or (v_i.tipo = 'pessoal' and not public.patrimonio_pode_editar(v_i, v_reg)) then
    return jsonb_build_object('status','nao_encontrado'); end if;
  return jsonb_build_object('status','ok',
    'eventos', (select coalesce(jsonb_agg(jsonb_build_object('tipo',ev.tipo,'texto',ev.texto,'em',ev.em,
        'membro',(select nome from public.membros where registro = ev.membro)) order by ev.em desc), '[]'::jsonb)
      from public.patrimonio_eventos ev where ev.item_id = p_item),
    'etiquetas', (select coalesce(jsonb_agg(jsonb_build_object('codigo',e.codigo,'estado',e.estado,'tamanho',e.tamanho,
        'vinculada_em',e.vinculada_em) order by e.vinculada_em desc nulls last), '[]'::jsonb)
      from public.patrimonio_etiquetas e where e.item_id = p_item),
    'alertas', case when public.patrimonio_gestor(v_reg) then (select coalesce(jsonb_agg(to_jsonb(a) order by a.criado_em desc), '[]'::jsonb)
      from public.patrimonio_identificacao_alertas a where a.item_id = p_item) else '[]'::jsonb end);
end $$;

-- ---------- a etiqueta digitada ----------
-- Confere uma etiqueta antes de vincular: o formato, se existe, se está
-- livre e se a cor serve para o tipo do bem.
create or replace function public.patrimonio_etiqueta_verificar(p_codigo text, p_tipo text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_e public.patrimonio_etiquetas%rowtype; v_cod text := public.patrimonio_codigo_normalizar(p_codigo);
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  select * into v_e from public.patrimonio_etiquetas where id = public.patrimonio_etiqueta_do_codigo(p_codigo);
  if v_e.id is null then return jsonb_build_object('status', case when v_cod is null then 'invalido' else 'nao_encontrado' end); end if;
  if v_e.estado <> 'estoque' then return jsonb_build_object('status','em_uso','codigo',v_e.codigo,'estado',v_e.estado); end if;
  if p_tipo is not null and public.patrimonio_familia(v_e.tipo) <> public.patrimonio_tipo_etiqueta(p_tipo) then
    return jsonb_build_object('status','cor_errada','codigo',v_e.codigo,'tipo',v_e.tipo,'tamanho',v_e.tamanho); end if;
  return jsonb_build_object('status','ok','codigo',v_e.codigo,'tipo',v_e.tipo,'tamanho',v_e.tamanho);
end $$;

-- Prende a etiqueta ao item (uso interno das funções abaixo).
create or replace function public.patrimonio_etiqueta_prender(p_item uuid, p_codigo text, p_estado text)
returns text language plpgsql security definer set search_path = public as $$
declare v_i public.patrimonio_itens%rowtype; v_e public.patrimonio_etiquetas%rowtype;
begin
  select * into v_i from public.patrimonio_itens where id = p_item;
  select * into v_e from public.patrimonio_etiquetas where id = public.patrimonio_etiqueta_do_codigo(p_codigo) for update;
  if v_e.id is null then return case when public.patrimonio_codigo_normalizar(p_codigo) is null then 'etiqueta_invalida' else 'etiqueta_inexistente' end; end if;
  if v_e.estado <> 'estoque' then return 'etiqueta_em_uso'; end if;
  if public.patrimonio_familia(v_e.tipo) <> public.patrimonio_tipo_etiqueta(v_i.tipo) then return 'etiqueta_cor_errada'; end if;
  update public.patrimonio_etiquetas set estado = p_estado, item_id = p_item, vinculada_em = now() where id = v_e.id;
  perform public.patrimonio_evento(p_item, 'etiqueta', 'Etiqueta ' || v_e.codigo || ' vinculada');
  return 'ok';
end $$;

-- ---------- cadastro ----------
drop function if exists public.patrimonio_item_salvar(jsonb);
create or replace function public.patrimonio_item_salvar(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_id uuid; v_tipo text := p->>'tipo'; v_st text;
        v_resp integer := nullif(p->>'responsavel_registro','')::integer; v_ext text := nullif(btrim(p->>'responsavel_externo'),'');
        v_principal public.patrimonio_itens%rowtype; v_local text := nullif(btrim(p->>'local'),'');
begin
  if v_reg is null or not exists (select 1 from public.membros where registro = v_reg and status = 'Ativo') then
    return jsonb_build_object('status','sem_registro'); end if;
  if v_tipo not in ('equipe','pessoal','comodato') or length(btrim(coalesce(p->>'descricao',''))) < 3 then
    return jsonb_build_object('status','invalido'); end if;
  if nullif(btrim(p->>'foto_path'),'') is null then return jsonb_build_object('status','sem_foto'); end if;
  if (p ? 'danos') is false then return jsonb_build_object('status','sem_danos'); end if;
  if v_resp is not null and v_ext is not null then return jsonb_build_object('status','responsavel_duplo'); end if;
  -- o bem pessoal tem dono: o membro que registra, outro membro ou alguém de fora
  if v_tipo = 'pessoal' and v_resp is null and v_ext is null then return jsonb_build_object('status','sem_proprietario'); end if;
  if v_tipo = 'comodato' and (nullif(btrim(p->>'organizacao_proprietaria'),'') is null or nullif(btrim(p->>'numero_patrimonio'),'') is null
     or nullif(btrim(p->>'instrucoes_guarda'),'') is null) then return jsonb_build_object('status','comodato_incompleto'); end if;
  if nullif(p->>'principal_id','') is not null then
    select * into v_principal from public.patrimonio_itens where id = (p->>'principal_id')::uuid;
    if v_principal.id is null or v_principal.estado in ('recusado','baixado') or v_principal.principal_id is not null then
      return jsonb_build_object('status','principal_invalido'); end if;
    if v_principal.tipo <> v_tipo then return jsonb_build_object('status','conjunto_tipos'); end if;
    v_local := coalesce(v_principal.local, v_local);
  end if;
  if nullif(btrim(p->>'etiqueta_codigo'),'') is not null then
    v_st := (public.patrimonio_etiqueta_verificar(p->>'etiqueta_codigo', v_tipo))->>'status';
    if v_st <> 'ok' then return jsonb_build_object('status','etiqueta_' || v_st); end if;
  end if;
  insert into public.patrimonio_itens(tipo,descricao,foto_path,danos,danos_descricao,local,origem,
    responsavel_registro,responsavel_externo,responsavel_email,responsavel_telefone,sme_registro,sme_externo,
    organizacao_proprietaria,numero_patrimonio,instrucoes_guarda,retorno_em,observacoes,estado,criado_por,principal_id)
  values (v_tipo, btrim(p->>'descricao'), p->>'foto_path', coalesce((p->>'danos')::boolean,false),
    case when coalesce((p->>'danos')::boolean,false) then nullif(btrim(p->>'danos_descricao'),'') end, v_local,
    case when v_tipo = 'equipe' then nullif(btrim(p->>'origem'),'') end,
    v_resp, v_ext, nullif(btrim(p->>'responsavel_email'),''), nullif(regexp_replace(coalesce(p->>'responsavel_telefone',''), '\D','','g'),''),
    nullif(p->>'sme_registro','')::integer, nullif(btrim(p->>'sme_externo'),''),
    case when v_tipo = 'comodato' then nullif(btrim(p->>'organizacao_proprietaria'),'') end,
    case when v_tipo = 'comodato' then nullif(btrim(p->>'numero_patrimonio'),'') end,
    case when v_tipo = 'comodato' then nullif(btrim(p->>'instrucoes_guarda'),'') end,
    case when v_tipo = 'comodato' then nullif(p->>'retorno_em','')::date end,
    nullif(btrim(p->>'observacoes'),''),
    case when v_tipo = 'equipe' then 'pendente' else 'ativo' end, v_reg, v_principal.id) returning id into v_id;
  perform public.patrimonio_evento(v_id, 'cadastro', case when v_tipo = 'equipe' then 'Cadastro enviado para aprovação' else 'Item registrado' end);
  if v_principal.id is not null then
    perform public.patrimonio_evento(v_id, 'conjunto', 'Acompanha ' || v_principal.descricao);
    perform public.patrimonio_evento(v_principal.id, 'conjunto', 'Passa a acompanhar: ' || btrim(p->>'descricao'));
  end if;
  if nullif(btrim(p->>'etiqueta_codigo'),'') is not null then
    perform public.patrimonio_etiqueta_prender(v_id, p->>'etiqueta_codigo', case when v_tipo = 'equipe' then 'reservada' else 'ativa' end);
  end if;
  if v_tipo = 'equipe' then
    perform public.patrimonio_emails_coordenacao('Cadastro de patrimônio aguarda aprovação',
      public.patrimonio_item_email(v_id) || jsonb_build_object('tipo','cadastro'), v_reg);
  end if;
  return jsonb_build_object('status','ok','id',v_id,'aprovacao',v_tipo = 'equipe',
    'codigo',(select codigo from public.patrimonio_etiquetas where item_id = v_id and estado in ('ativa','reservada') limit 1));
end $$;

-- Editar os dados de um item. O tipo não muda (a cor da etiqueta segue o tipo).
create or replace function public.patrimonio_item_editar(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_i public.patrimonio_itens%rowtype;
        v_resp integer := nullif(p->>'responsavel_registro','')::integer; v_ext text := nullif(btrim(p->>'responsavel_externo'),'');
begin
  select * into v_i from public.patrimonio_itens where id = p_id for update;
  if v_i.id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.patrimonio_pode_editar(v_i, v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if length(btrim(coalesce(p->>'descricao',''))) < 3 then return jsonb_build_object('status','invalido'); end if;
  if v_resp is not null and v_ext is not null then return jsonb_build_object('status','responsavel_duplo'); end if;
  if v_i.tipo = 'pessoal' and v_resp is null and v_ext is null then return jsonb_build_object('status','sem_proprietario'); end if;
  if v_i.tipo = 'comodato' and (nullif(btrim(p->>'organizacao_proprietaria'),'') is null or nullif(btrim(p->>'numero_patrimonio'),'') is null
     or nullif(btrim(p->>'instrucoes_guarda'),'') is null) then return jsonb_build_object('status','comodato_incompleto'); end if;
  -- o local do item em movimentação é o da movimentação; o do acessório, o do principal
  if v_i.principal_id is null and nullif(btrim(p->>'local'),'') is distinct from v_i.local and exists (select 1 from public.patrimonio_movimentacoes
       where estado = 'aprovada' and p_id = any(itens)) then return jsonb_build_object('status','em_movimentacao'); end if;
  update public.patrimonio_itens set descricao = btrim(p->>'descricao'),
    foto_path = coalesce(nullif(p->>'foto_path',''), foto_path),
    danos = coalesce((p->>'danos')::boolean, danos),
    danos_descricao = case when coalesce((p->>'danos')::boolean, danos) then nullif(btrim(p->>'danos_descricao'),'') end,
    local = case when principal_id is null then nullif(btrim(p->>'local'),'') else local end,
    origem = case when tipo = 'equipe' then nullif(btrim(p->>'origem'),'') end,
    responsavel_registro = v_resp, responsavel_externo = v_ext,
    responsavel_email = nullif(btrim(p->>'responsavel_email'),''),
    responsavel_telefone = nullif(regexp_replace(coalesce(p->>'responsavel_telefone',''), '\D','','g'),''),
    sme_registro = nullif(p->>'sme_registro','')::integer, sme_externo = nullif(btrim(p->>'sme_externo'),''),
    organizacao_proprietaria = case when tipo = 'comodato' then nullif(btrim(p->>'organizacao_proprietaria'),'') end,
    numero_patrimonio = case when tipo = 'comodato' then nullif(btrim(p->>'numero_patrimonio'),'') end,
    instrucoes_guarda = case when tipo = 'comodato' then nullif(btrim(p->>'instrucoes_guarda'),'') end,
    retorno_em = case when tipo = 'comodato' then nullif(p->>'retorno_em','')::date end,
    observacoes = nullif(btrim(p->>'observacoes'),''), atualizado_em = now()
   where id = p_id;
  -- o conjunto fica no mesmo lugar
  update public.patrimonio_itens a set local = i.local, atualizado_em = now()
    from public.patrimonio_itens i where i.id = p_id and a.principal_id = p_id and a.local is distinct from i.local;
  if v_resp is distinct from v_i.responsavel_registro or v_ext is distinct from v_i.responsavel_externo then
    perform public.patrimonio_evento(p_id, 'responsavel', 'Responsável: ' || coalesce((select nome from public.membros where registro = v_resp), v_ext, 'sem responsável definido'));
  end if;
  if nullif(btrim(p->>'local'),'') is distinct from v_i.local and v_i.principal_id is null then
    perform public.patrimonio_evento(p_id, 'local', 'Local: ' || coalesce(nullif(btrim(p->>'local'),''), 'sem local'));
  end if;
  perform public.patrimonio_evento(p_id, 'edicao', 'Dados do item atualizados');
  return jsonb_build_object('status','ok');
end $$;

-- Vincular uma etiqueta a um item que ainda não tem.
create or replace function public.patrimonio_etiqueta_vincular(p_item uuid, p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_i public.patrimonio_itens%rowtype; v_st text;
begin
  select * into v_i from public.patrimonio_itens where id = p_item for update;
  if v_i.id is null or v_i.estado in ('recusado','baixado') then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.patrimonio_pode_editar(v_i, v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if exists (select 1 from public.patrimonio_etiquetas where item_id = p_item and estado in ('ativa','reservada')) then
    return jsonb_build_object('status','ja_tem_etiqueta'); end if;
  v_st := public.patrimonio_etiqueta_prender(p_item, p_codigo, case when v_i.estado = 'pendente' then 'reservada' else 'ativa' end);
  if v_st <> 'ok' then return jsonb_build_object('status', v_st); end if;
  return jsonb_build_object('status','ok','codigo',(select codigo from public.patrimonio_etiquetas where item_id = p_item and estado in ('ativa','reservada') limit 1));
end $$;

-- Outra etiqueta (com outro código) para o mesmo item: a antiga deixa de
-- valer e a consulta pública dela avisa que foi substituída.
drop function if exists public.patrimonio_etiqueta_substituir(uuid, text);
create or replace function public.patrimonio_etiqueta_substituir(p_item uuid, p_codigo text, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_i public.patrimonio_itens%rowtype; v_old public.patrimonio_etiquetas%rowtype; v_st text; v_novo uuid;
begin
  select * into v_i from public.patrimonio_itens where id = p_item for update;
  if v_i.id is null or v_i.estado in ('recusado','baixado') then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.patrimonio_pode_editar(v_i, v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  select * into v_old from public.patrimonio_etiquetas where item_id = p_item and estado in ('ativa','reservada') for update;
  if v_old.id is null then return jsonb_build_object('status','sem_etiqueta'); end if;
  -- solta a antiga primeiro (o índice único só admite uma ativa por item)
  update public.patrimonio_etiquetas set estado = 'substituida' where id = v_old.id;
  v_st := public.patrimonio_etiqueta_prender(p_item, p_codigo, v_old.estado);
  if v_st <> 'ok' then raise exception using message = v_st; end if;
  select id into v_novo from public.patrimonio_etiquetas where item_id = p_item and estado = v_old.estado;
  update public.patrimonio_etiquetas set substituida_por = v_novo where id = v_old.id;
  update public.patrimonio_identificacao_alertas set resolvido_em = now(), resolvido_por = v_reg,
    resolucao = 'Etiqueta substituída' where item_id = p_item and resolvido_em is null and tipo = 'comprometida';
  perform public.patrimonio_evento(p_item, 'etiqueta', 'Etiqueta ' || v_old.codigo || ' substituída' || coalesce(': ' || nullif(btrim(p_motivo),''), ''));
  return jsonb_build_object('status','ok','codigo',(select codigo from public.patrimonio_etiquetas where id = v_novo));
exception when raise_exception then
  return jsonb_build_object('status', sqlerrm);
end $$;

-- Aprovação do bem da equipe: a coordenação, nunca quem cadastrou (o admin pode).
drop function if exists public.patrimonio_decidir(uuid, boolean, text);
create or replace function public.patrimonio_decidir(p_id uuid, p_aprovar boolean, p_motivo text default null, p_etiqueta text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_item public.patrimonio_itens%rowtype; v_st text;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  select * into v_item from public.patrimonio_itens where id = p_id for update;
  if not found or v_item.estado <> 'pendente' then return jsonb_build_object('status','fora_de_aprovacao'); end if;
  if v_item.criado_por = v_reg and coalesce(public.papel_atual(),'') <> 'admin' then return jsonb_build_object('status','proprio_cadastro'); end if;
  if not p_aprovar and nullif(btrim(p_motivo),'') is null then return jsonb_build_object('status','sem_motivo'); end if;
  if p_aprovar and nullif(btrim(p_etiqueta),'') is not null
     and not exists (select 1 from public.patrimonio_etiquetas where item_id = p_id and estado = 'reservada') then
    v_st := public.patrimonio_etiqueta_prender(p_id, p_etiqueta, 'reservada');
    if v_st <> 'ok' then return jsonb_build_object('status', v_st); end if;
  end if;
  if p_aprovar then update public.patrimonio_etiquetas set estado = 'ativa' where item_id = p_id and estado = 'reservada';
  else update public.patrimonio_etiquetas set estado = 'estoque', item_id = null, vinculada_em = null where item_id = p_id and estado = 'reservada'; end if;
  update public.patrimonio_itens set estado = case when p_aprovar then 'ativo' else 'recusado' end,
    aprovado_por = v_reg, aprovado_em = case when p_aprovar then now() end, atualizado_em = now()
   where id = p_id;
  -- recusado, os acessórios que dependiam dele ficam soltos
  if not p_aprovar then update public.patrimonio_itens set principal_id = null where principal_id = p_id; end if;
  perform public.patrimonio_evento(p_id, 'aprovacao', case when p_aprovar then 'Cadastro aprovado' else 'Cadastro recusado: ' || btrim(p_motivo) end);
  insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
  select email_nro, nome, case when p_aprovar then 'Cadastro de patrimônio aprovado' else 'Cadastro de patrimônio recusado' end,
    public.patrimonio_item_email(p_id) || jsonb_build_object('tipo', case when p_aprovar then 'aprovado' else 'recusado' end, 'motivo', p_motivo)
    from public.membros where registro = v_item.criado_por and email_nro is not null and registro <> v_reg;
  return jsonb_build_object('status','ok','sem_etiqueta', p_aprovar and not exists (select 1 from public.patrimonio_etiquetas where item_id = p_id and estado = 'ativa'));
end $$;

create or replace function public.patrimonio_pendentes()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  return jsonb_build_object('status','ok','itens',(select coalesce(jsonb_agg(public.patrimonio_item_json(i) order by i.criado_em), '[]'::jsonb)
    from public.patrimonio_itens i where i.estado = 'pendente'));
end $$;

-- ---------- conjuntos ----------
create or replace function public.patrimonio_relacionar(p_principal uuid, p_acessorio uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_p public.patrimonio_itens%rowtype; v_a public.patrimonio_itens%rowtype;
begin
  select * into v_p from public.patrimonio_itens where id = p_principal for update;
  select * into v_a from public.patrimonio_itens where id = p_acessorio for update;
  if v_p.id is null or v_a.id is null or v_p.id = v_a.id or v_p.estado in ('recusado','baixado') or v_a.estado in ('recusado','baixado') then
    return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.patrimonio_pode_editar(v_p, v_reg) or not public.patrimonio_pode_editar(v_a, v_reg) then
    return jsonb_build_object('status','sem_permissao'); end if;
  if v_p.tipo <> v_a.tipo then return jsonb_build_object('status','conjunto_tipos'); end if;
  if v_p.principal_id is not null then return jsonb_build_object('status','principal_e_acessorio'); end if;
  if exists (select 1 from public.patrimonio_itens where principal_id = p_acessorio) then return jsonb_build_object('status','acessorio_tem_conjunto'); end if;
  if v_a.principal_id is not null and v_a.principal_id <> p_principal then return jsonb_build_object('status','acessorio_em_outro_conjunto'); end if;
  if exists (select 1 from public.patrimonio_movimentacoes where estado in ('pendente','aprovada')
             and (p_principal = any(itens) or p_acessorio = any(itens))) then return jsonb_build_object('status','em_movimentacao'); end if;
  update public.patrimonio_itens set principal_id = p_principal, local = v_p.local, atualizado_em = now() where id = p_acessorio;
  perform public.patrimonio_evento(p_acessorio, 'conjunto', 'Acompanha ' || v_p.descricao);
  perform public.patrimonio_evento(p_principal, 'conjunto', 'Passa a acompanhar: ' || v_a.descricao);
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_desrelacionar(p_acessorio uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_a public.patrimonio_itens%rowtype; v_p public.patrimonio_itens%rowtype;
begin
  select * into v_a from public.patrimonio_itens where id = p_acessorio for update;
  if v_a.id is null or v_a.principal_id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  select * into v_p from public.patrimonio_itens where id = v_a.principal_id;
  if not public.patrimonio_pode_editar(v_a, v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if exists (select 1 from public.patrimonio_movimentacoes where estado in ('pendente','aprovada') and p_acessorio = any(itens)) then
    return jsonb_build_object('status','em_movimentacao'); end if;
  update public.patrimonio_itens set principal_id = null, atualizado_em = now() where id = p_acessorio;
  perform public.patrimonio_evento(p_acessorio, 'conjunto', 'Deixa de acompanhar ' || v_p.descricao);
  perform public.patrimonio_evento(v_p.id, 'conjunto', 'Deixa de acompanhar: ' || v_a.descricao);
  return jsonb_build_object('status','ok');
end $$;

-- ---------- etiquetas: lotes para a Zebra ----------
drop function if exists public.patrimonio_etiquetas_gerar(text, text, integer);
create or replace function public.patrimonio_etiquetas_gerar(p_tipo text, p_tamanho text, p_quantidade integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_lote uuid; v_rows jsonb;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if p_tipo in ('equipe','pessoal') then p_tipo := 'comum'; end if;
  if p_tipo not in ('comum','custodia') or p_tamanho not in ('grande','pequena') or coalesce(p_quantidade,0) not between 1 and 500 then
    return jsonb_build_object('status','invalido'); end if;
  insert into public.patrimonio_lotes(tipo, tamanho, quantidade, criado_por) values (p_tipo, p_tamanho, p_quantidade, v_reg) returning id into v_lote;
  -- um por vez: cada código sorteado já enxerga os anteriores
  for i in 1..p_quantidade loop
    insert into public.patrimonio_etiquetas(codigo, tipo, tamanho, criada_por, lote_id) values (public.patrimonio_codigo_novo(), p_tipo, p_tamanho, v_reg, v_lote);
  end loop;
  select jsonb_agg(jsonb_build_object('id',id,'codigo',codigo,'tipo',tipo,'tamanho',tamanho) order by codigo) into v_rows
    from public.patrimonio_etiquetas where lote_id = v_lote;
  return jsonb_build_object('status','ok','lote',v_lote,'numero',(select numero from public.patrimonio_lotes where id = v_lote),'etiquetas',v_rows);
end $$;

create or replace function public.patrimonio_lotes_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  return jsonb_build_object('status','ok','lotes',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'numero',l.numero,'tipo',l.tipo,
      'tamanho',l.tamanho,'quantidade',l.quantidade,'criado_em',l.criado_em,'baixado_em',l.baixado_em,
      'criado_por',(select nome from public.membros where registro = l.criado_por),
      'estoque',(select count(*) from public.patrimonio_etiquetas e where e.lote_id = l.id and e.estado = 'estoque'),
      'codigos',(select coalesce(jsonb_agg(e.codigo order by e.codigo), '[]'::jsonb) from public.patrimonio_etiquetas e where e.lote_id = l.id),
      'codigos_estoque',(select coalesce(jsonb_agg(e.codigo order by e.codigo), '[]'::jsonb) from public.patrimonio_etiquetas e where e.lote_id = l.id and e.estado = 'estoque'))
      order by l.criado_em desc), '[]'::jsonb) from public.patrimonio_lotes l),
    'estoque',(select coalesce(jsonb_agg(jsonb_build_object('tipo',tipo,'tamanho',tamanho,'n',n)), '[]'::jsonb)
      from (select public.patrimonio_familia(tipo) tipo, tamanho, count(*) n from public.patrimonio_etiquetas where estado = 'estoque' group by 1,2) s));
end $$;

create or replace function public.patrimonio_lote_baixado(p_lote uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.patrimonio_gestor(public.portal_registro_atual()) then return jsonb_build_object('status','sem_permissao'); end if;
  update public.patrimonio_lotes set baixado_em = coalesce(baixado_em, now()) where id = p_lote;
  return jsonb_build_object('status','ok');
end $$;

-- o estoque não desce mais inteiro para cada tela: só a contagem por rolo
create or replace function public.patrimonio_etiquetas_estoque()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  return jsonb_build_object('status','ok','etiquetas','[]'::jsonb,'estoque',(select coalesce(jsonb_agg(jsonb_build_object('tipo',tipo,'tamanho',tamanho,'n',n)), '[]'::jsonb)
      from (select public.patrimonio_familia(tipo) tipo, tamanho, count(*) n from public.patrimonio_etiquetas where estado = 'estoque' group by 1,2) s));
end $$;

-- ---------- consulta pública ----------
create or replace function public.patrimonio_consultar(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_e public.patrimonio_etiquetas%rowtype; v_i public.patrimonio_itens%rowtype; v_nova text; v_mov public.patrimonio_movimentacoes%rowtype;
begin
  select * into v_e from public.patrimonio_etiquetas where id = public.patrimonio_etiqueta_do_codigo(p_codigo);
  -- um código válido (o dígito confere) que não está preso a nenhum item:
  -- a consulta diz que ainda não foi atribuído; se a etiqueta estiver
  -- colada num objeto, a associação não foi registrada no SOMA
  if v_e.id is null then
    return jsonb_build_object('status', case when public.patrimonio_codigo_normalizar(p_codigo) is not null then 'nao_vinculada'
      when upper(btrim(coalesce(p_codigo,''))) ~ '^ND-\d{6}$' then 'nao_encontrado' else 'invalido' end,
      'codigo', public.patrimonio_codigo_normalizar(p_codigo));
  end if;
  if v_e.estado in ('comprometida','substituida') then
    select codigo into v_nova from public.patrimonio_etiquetas where id = v_e.substituida_por and estado = 'ativa';
    return jsonb_build_object('status','identificacao_comprometida','codigo',v_e.codigo,'nova',v_nova);
  end if;
  if v_e.estado = 'estoque' or v_e.item_id is null then return jsonb_build_object('status','nao_vinculada','codigo',v_e.codigo); end if;
  select * into v_i from public.patrimonio_itens where id = v_e.item_id;
  if v_i.id is null or v_i.estado in ('recusado','baixado') then return jsonb_build_object('status','nao_encontrado','codigo',v_e.codigo); end if;
  select * into v_mov from public.patrimonio_movimentacoes where estado = 'aprovada' and v_i.id = any(itens) order by criada_em desc limit 1;
  return jsonb_build_object('status','ok','item',jsonb_build_object(
    'codigo',v_e.codigo,'tipo',v_i.tipo,'etiqueta',v_e.tipo,'tamanho',v_e.tamanho,'estado',v_i.estado,
    'descricao',v_i.descricao,'foto_path',v_i.foto_path,'local',v_i.local,
    'responsavel',coalesce((select nome from public.membros where registro = v_i.responsavel_registro), v_i.responsavel_externo),
    'email',coalesce(v_i.responsavel_email,(select email_nro from public.membros where registro = v_i.responsavel_registro)),
    'telefone',coalesce(v_i.responsavel_telefone,(select regexp_replace(telefone,'\D','','g') from public.membros where registro = v_i.responsavel_registro)),
    'sme',coalesce((select nome from public.membros where registro = v_i.sme_registro), v_i.sme_externo),
    'origem',v_i.origem,'danos',v_i.danos,'organizacao',v_i.organizacao_proprietaria,'numero_patrimonio',v_i.numero_patrimonio,
    'instrucoes_guarda',v_i.instrucoes_guarda,'retorno_em',v_i.retorno_em,'observacoes',v_i.observacoes,'desde',coalesce(v_i.aprovado_em, v_i.criado_em),
    'principal',(select jsonb_build_object('descricao',p.descricao,'codigo',(select codigo from public.patrimonio_etiquetas where item_id = p.id and estado = 'ativa'))
       from public.patrimonio_itens p where p.id = v_i.principal_id),
    'acessorios',(select coalesce(jsonb_agg(jsonb_build_object('descricao',a.descricao,'codigo',(select codigo from public.patrimonio_etiquetas where item_id = a.id and estado = 'ativa')) order by a.descricao), '[]'::jsonb)
       from public.patrimonio_itens a where a.principal_id = v_i.id and a.estado in ('ativo','perdido','pendente')),
    'movimentacao',case when v_mov.id is null then null else jsonb_build_object('local',v_mov.local_destino,'prazo',v_mov.prazo_ate,
       'responsavel',coalesce((select nome from public.membros where registro = v_mov.responsavel_mov_registro), v_mov.movimentador)) end));
end $$;

-- O relato da consulta pública (etiqueta comprometida ou item achado):
-- a coordenação recebe a lista e um e-mail. No máximo 5 por etiqueta
-- em 24 h e 60 no total por hora, para ninguém lotar a caixa.
drop function if exists public.patrimonio_identificacao_sinalizar(text, text);
create or replace function public.patrimonio_identificacao_sinalizar(p_codigo text, p_relato text default null, p_tipo text default 'comprometida', p_contato text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_e public.patrimonio_etiquetas%rowtype; v_id uuid; v_tipo text := coalesce(nullif(p_tipo,''),'comprometida');
begin
  if v_tipo not in ('comprometida','encontrado','outro') then return jsonb_build_object('status','invalido'); end if;
  select * into v_e from public.patrimonio_etiquetas where id = public.patrimonio_etiqueta_do_codigo(p_codigo);
  if v_e.id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  if (select count(*) from public.patrimonio_identificacao_alertas where etiqueta_id = v_e.id and criado_em > now() - interval '24 hours') >= 5
     or (select count(*) from public.patrimonio_identificacao_alertas where criado_em > now() - interval '1 hour') >= 60 then
    return jsonb_build_object('status','limite'); end if;
  insert into public.patrimonio_identificacao_alertas(etiqueta_id, item_id, tipo, relato, contato)
  values (v_e.id, v_e.item_id, v_tipo, left(nullif(btrim(p_relato),''),1000), left(nullif(btrim(p_contato),''),200)) returning id into v_id;
  if v_e.item_id is not null then
    perform public.patrimonio_evento(v_e.item_id, 'relato', case v_tipo when 'encontrado' then 'Relato da consulta pública: item encontrado'
      when 'comprometida' then 'Relato da consulta pública: etiqueta comprometida' else 'Relato da consulta pública' end, null);
  end if;
  perform public.patrimonio_emails_coordenacao(case v_tipo when 'encontrado' then 'Item do patrimônio encontrado'
      else 'Relato sobre etiqueta do patrimônio' end,
    jsonb_build_object('tipo','relato','relato_tipo',v_tipo,'id',v_e.item_id,'codigo',v_e.codigo,
      'descricao',(select descricao from public.patrimonio_itens where id = v_e.item_id),'relato',left(nullif(btrim(p_relato),''),1000),'contato',p_contato));
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_alertas_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.patrimonio_gestor(public.portal_registro_atual()) then return jsonb_build_object('status','sem_permissao'); end if;
  return jsonb_build_object('status','ok','alertas',(select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('codigo',e.codigo,
      'descricao',i.descricao,'item_estado',i.estado) order by a.criado_em desc), '[]'::jsonb)
    from public.patrimonio_identificacao_alertas a join public.patrimonio_etiquetas e on e.id = a.etiqueta_id
    left join public.patrimonio_itens i on i.id = a.item_id where a.resolvido_em is null));
end $$;

create or replace function public.patrimonio_alerta_resolver(p_id uuid, p_resolucao text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_a public.patrimonio_identificacao_alertas%rowtype;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  update public.patrimonio_identificacao_alertas set resolvido_em = now(), resolvido_por = v_reg, resolucao = left(nullif(btrim(p_resolucao),''),500)
   where id = p_id and resolvido_em is null returning * into v_a;
  if v_a.id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  if v_a.item_id is not null then perform public.patrimonio_evento(v_a.item_id, 'relato', 'Relato tratado' || coalesce(': ' || nullif(btrim(p_resolucao),''), '')); end if;
  return jsonb_build_object('status','ok');
end $$;

-- ---------- estado: perdido, encontrado, baixa ----------
create or replace function public.patrimonio_estado_definir(p_item uuid, p_estado text, p_motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_i public.patrimonio_itens%rowtype;
begin
  select * into v_i from public.patrimonio_itens where id = p_item for update;
  if v_i.id is null or v_i.estado in ('pendente','recusado') then return jsonb_build_object('status','nao_encontrado'); end if;
  if p_estado not in ('ativo','perdido','baixado') or p_estado = v_i.estado then return jsonb_build_object('status','invalido'); end if;
  if nullif(btrim(p_motivo),'') is null then return jsonb_build_object('status','sem_motivo'); end if;
  if not (public.patrimonio_gestor(v_reg) or (v_i.tipo = 'pessoal' and public.patrimonio_pode_editar(v_i, v_reg))) then
    return jsonb_build_object('status','sem_permissao'); end if;
  update public.patrimonio_itens set estado = p_estado, atualizado_em = now() where id = p_item;
  if p_estado = 'baixado' then
    update public.patrimonio_etiquetas set estado = 'substituida' where item_id = p_item and estado = 'ativa';
    update public.patrimonio_itens set principal_id = null where principal_id = p_item;
  end if;
  perform public.patrimonio_evento(p_item, 'estado', case p_estado when 'perdido' then 'Dado como perdido' when 'ativo' then 'Encontrado'
    else 'Baixa do inventário' end || ': ' || btrim(p_motivo));
  return jsonb_build_object('status','ok');
end $$;

-- ---------- movimentação ----------
-- O que o e-mail e o manifesto contam de uma movimentação: o conjunto, o
-- trajeto, as pessoas (pelo nome) e as aprovações. Interna: quem lê de
-- fora passa por patrimonio_movimentacao_manifesto().
create or replace function public.patrimonio_movimentacao_dados(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'mov_id', m.id, 'numero', m.numero, 'estado', m.estado, 'criada_em', m.criada_em,
    'codigo', (select codigo from public.patrimonio_etiquetas where item_id = i.id and estado = 'ativa'),
    'descricao', i.descricao, 'tipo_bem', i.tipo,
    'origem', m.local_origem, 'destino', m.local_destino, 'prazo', m.prazo_ate, 'prazo_novo', m.extensao_solicitada,
    'motivo', m.motivo, 'decisao_motivo', m.decisao_motivo,
    'solicitante', (select nome from public.membros where registro = m.solicitante),
    'responsavel_item', coalesce((select nome from public.membros where registro = i.responsavel_registro), i.responsavel_externo),
    'responsavel_mov', m.movimentador,
    'responsavel_mov_contato', (select nullif(concat_ws(', ', email_nro, nullif(regexp_replace(coalesce(telefone,''),'\D','','g'),'')),'')
       from public.membros where registro = m.responsavel_mov_registro),
    'aprovada_responsavel_em', m.aprovada_responsavel_em,
    'aprovada_responsavel_por', (select nome from public.membros where registro = m.aprovada_responsavel_por),
    'aprovada_coordenacao_em', m.aprovada_coordenacao_em,
    'aprovada_coordenacao_por', (select nome from public.membros where registro = m.aprovada_coordenacao_por),
    'extensao_aprovada_em', m.extensao_aprovada_em,
    'retornada_em', m.retornada_em, 'retornada_por', (select nome from public.membros where registro = m.retornada_por),
    'itens', (select coalesce(jsonb_agg(jsonb_build_object(
        'codigo', (select codigo from public.patrimonio_etiquetas where item_id = x.id and estado = 'ativa'),
        'descricao', x.descricao, 'tipo_bem', x.tipo, 'acessorio', x.id <> m.item_id,
        'danos', case when x.danos then coalesce(x.danos_descricao, 'sim') end)
        order by x.id <> m.item_id, x.descricao), '[]'::jsonb)
       from public.patrimonio_itens x
      where x.id = any(case when cardinality(m.itens) > 0 then m.itens else array[m.item_id] end)))
  from public.patrimonio_movimentacoes m join public.patrimonio_itens i on i.id = m.item_id where m.id = p_id $$;

-- O manifesto: quem vê a movimentação na lista pode baixá-lo.
create or replace function public.patrimonio_movimentacao_manifesto(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_mov public.patrimonio_movimentacoes%rowtype; v_resp integer;
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  select * into v_mov from public.patrimonio_movimentacoes where id = p_id;
  if v_mov.id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  select responsavel_registro into v_resp from public.patrimonio_itens where id = v_mov.item_id;
  if not (public.patrimonio_gestor(v_reg) or v_reg = v_mov.solicitante or v_reg is not distinct from v_mov.responsavel_mov_registro
          or v_reg is not distinct from v_resp) then
    return jsonb_build_object('status','sem_permissao'); end if;
  return jsonb_build_object('status','ok','mov',public.patrimonio_movimentacao_dados(p_id));
end $$;

-- O item, como o e-mail o apresenta.
create or replace function public.patrimonio_item_email(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', i.id, 'descricao', i.descricao, 'tipo_bem', i.tipo, 'local', i.local,
    'codigo', (select codigo from public.patrimonio_etiquetas where item_id = i.id and estado in ('ativa','reservada') order by estado limit 1),
    'responsavel_item', coalesce((select nome from public.membros where registro = i.responsavel_registro), i.responsavel_externo),
    'cadastrado_por', (select nome from public.membros where registro = i.criado_por),
    'organizacao', i.organizacao_proprietaria)
  from public.patrimonio_itens i where i.id = p_id $$;
drop function if exists public.patrimonio_movimentacao_pedir(jsonb);
create or replace function public.patrimonio_movimentacao_pedir(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_item public.patrimonio_itens%rowtype; v_id uuid; v_itens uuid[];
        v_resp integer := nullif(p->>'responsavel_registro','')::integer; v_resp_ext text := nullif(btrim(p->>'responsavel_externo'),'');
begin
  select * into v_item from public.patrimonio_itens where id = (p->>'item_id')::uuid and estado = 'ativo';
  if v_reg is null or v_item.id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  if v_item.tipo = 'pessoal' then return jsonb_build_object('status','pessoal'); end if;
  if v_item.principal_id is not null then return jsonb_build_object('status','acessorio'); end if;
  if nullif(btrim(p->>'local_destino'),'') is null or (v_resp is null and v_resp_ext is null) or nullif(p->>'prazo_ate','') is null
     or (p->>'prazo_ate')::date < current_date or (p->>'prazo_ate')::date > current_date + interval '6 months' then
    return jsonb_build_object('status','invalido'); end if;
  select array_agg(id) into v_itens from public.patrimonio_itens where (id = v_item.id or principal_id = v_item.id) and estado = 'ativo';
  if exists (select 1 from public.patrimonio_movimentacoes where estado in ('pendente','aprovada') and itens && v_itens) then
    return jsonb_build_object('status','ja_em_movimentacao'); end if;
  insert into public.patrimonio_movimentacoes(item_id, itens, solicitante, local_origem, local_destino, responsavel_mov_registro,
    movimentador, prazo_ate, motivo)
  values (v_item.id, v_itens, v_reg, v_item.local, btrim(p->>'local_destino'), v_resp,
    coalesce((select nome from public.membros where registro = v_resp), v_resp_ext), (p->>'prazo_ate')::date, nullif(btrim(p->>'motivo'),''))
  returning id into v_id;
  -- quem é o responsável e pediu já aprova a sua parte; item sem responsável membro não tem essa etapa
  if v_item.responsavel_registro is null or v_item.responsavel_registro = v_reg then
    update public.patrimonio_movimentacoes set aprovada_responsavel_em = now(), aprovada_responsavel_por = v_item.responsavel_registro where id = v_id;
  else
    insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
    select email_nro, nome, 'Movimentação de patrimônio aguarda sua aprovação',
      public.patrimonio_movimentacao_dados(v_id) || jsonb_build_object('tipo','movimentacao','id',v_item.id,'etapa','responsavel')
      from public.membros where registro = v_item.responsavel_registro and email_nro is not null;
  end if;
  perform public.patrimonio_emails_coordenacao('Movimentação de patrimônio aguarda aprovação',
    public.patrimonio_movimentacao_dados(v_id) || jsonb_build_object('tipo','movimentacao','id',v_item.id,'etapa','coordenacao'), v_reg);
  perform public.patrimonio_evento(v_item.id, 'movimentacao', 'Movimentação pedida para ' || btrim(p->>'local_destino') || ' até ' || to_char((p->>'prazo_ate')::date,'DD/MM/YYYY'));
  return jsonb_build_object('status','ok','id',v_id);
end $$;

-- Uma decisão por vez. O banco sabe em que papel a pessoa decide: como
-- responsável pelo item, se essa etapa espera por ela; senão, como
-- coordenação (nunca quem pediu); prorrogação pedida, a prorrogação.
drop function if exists public.patrimonio_movimentacao_decidir(uuid, boolean, text);
create or replace function public.patrimonio_movimentacao_decidir(p_id uuid, p_aprovar boolean, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_mov public.patrimonio_movimentacoes%rowtype; v_item public.patrimonio_itens%rowtype;
        v_coord boolean := public.patrimonio_gestor(public.portal_registro_atual()); v_etapa text;
begin
  select * into v_mov from public.patrimonio_movimentacoes where id = p_id for update;
  if v_mov.id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  select * into v_item from public.patrimonio_itens where id = v_mov.item_id;
  if v_mov.estado = 'aprovada' and v_mov.extensao_solicitada is not null then
    if v_mov.extensao_responsavel_em is null and v_item.responsavel_registro = v_reg then v_etapa := 'prorrogacao_responsavel';
    elsif v_mov.extensao_coordenacao_em is null and v_coord
      and (coalesce(v_mov.extensao_pedida_por, v_mov.solicitante) <> v_reg or coalesce(public.papel_atual(),'') = 'admin') then v_etapa := 'prorrogacao_coordenacao';
    else return jsonb_build_object('status','sem_permissao'); end if;
    if not p_aprovar then
      update public.patrimonio_movimentacoes set extensao_solicitada = null, extensao_pedida_por = null,
        extensao_responsavel_em = null, extensao_coordenacao_em = null where id = p_id;
      perform public.patrimonio_evento(v_mov.item_id, 'movimentacao', 'Prorrogação recusada' || coalesce(': ' || nullif(btrim(p_motivo),''),''));
      insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
      select email_nro, nome, 'Prorrogação de movimentação recusada', public.patrimonio_movimentacao_dados(p_id)
          || jsonb_build_object('tipo','prorr_recusada','id',v_mov.item_id,'prazo_pedido',v_mov.extensao_solicitada,'motivo',nullif(btrim(p_motivo),''))
        from public.membros where registro in (coalesce(v_mov.extensao_pedida_por, v_mov.solicitante), v_mov.responsavel_mov_registro) and email_nro is not null;
      return jsonb_build_object('status','ok','etapa',v_etapa);
    end if;
    if v_etapa = 'prorrogacao_responsavel' then update public.patrimonio_movimentacoes set extensao_responsavel_em = now() where id = p_id;
    else update public.patrimonio_movimentacoes set extensao_coordenacao_em = now() where id = p_id; end if;
    select * into v_mov from public.patrimonio_movimentacoes where id = p_id;
    if v_mov.extensao_responsavel_em is not null and v_mov.extensao_coordenacao_em is not null then
      update public.patrimonio_movimentacoes set prazo_ate = extensao_solicitada, extensao_aprovada_em = now(), aviso_prazo_enviado_em = null,
        extensao_solicitada = null, extensao_pedida_por = null, extensao_responsavel_em = null, extensao_coordenacao_em = null where id = p_id;
      perform public.patrimonio_evento(v_mov.item_id, 'movimentacao', 'Prorrogação aprovada até ' || to_char(v_mov.extensao_solicitada,'DD/MM/YYYY'));
      insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
      select email_nro, nome, 'Prorrogação de movimentação aprovada', public.patrimonio_movimentacao_dados(p_id)
          || jsonb_build_object('tipo','prorr_aprovada','id',v_mov.item_id)
        from public.membros where registro in (coalesce(v_mov.extensao_pedida_por, v_mov.solicitante), v_mov.responsavel_mov_registro) and email_nro is not null;
    else
      perform public.patrimonio_evento(v_mov.item_id, 'movimentacao', case v_etapa when 'prorrogacao_responsavel'
        then 'Prorrogação aprovada pelo responsável' else 'Prorrogação aprovada pela coordenação' end);
    end if;
    return jsonb_build_object('status','ok','etapa',v_etapa);
  end if;
  if v_mov.estado <> 'pendente' then return jsonb_build_object('status','fora_de_aprovacao'); end if;
  if v_mov.aprovada_responsavel_em is null and v_item.responsavel_registro = v_reg then v_etapa := 'responsavel';
  elsif v_mov.aprovada_coordenacao_em is null and v_coord and (v_mov.solicitante <> v_reg or coalesce(public.papel_atual(),'') = 'admin') then v_etapa := 'coordenacao';
  else return jsonb_build_object('status','sem_permissao'); end if;
  if not p_aprovar then
    update public.patrimonio_movimentacoes set estado = 'recusada', decisao_motivo = left(nullif(btrim(p_motivo),''),500) where id = p_id;
    perform public.patrimonio_evento(v_mov.item_id, 'movimentacao', 'Movimentação recusada' || coalesce(': ' || nullif(btrim(p_motivo),''),''));
    insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
    select email_nro, nome, 'Movimentação de patrimônio recusada', public.patrimonio_movimentacao_dados(p_id) || jsonb_build_object('tipo','mov_recusada','id',v_mov.item_id)
      from public.membros where registro = v_mov.solicitante and email_nro is not null;
    return jsonb_build_object('status','ok','etapa',v_etapa);
  end if;
  if v_etapa = 'responsavel' then update public.patrimonio_movimentacoes set aprovada_responsavel_em = now(), aprovada_responsavel_por = v_reg where id = p_id;
  else update public.patrimonio_movimentacoes set aprovada_coordenacao_em = now(), aprovada_coordenacao_por = v_reg where id = p_id; end if;
  select * into v_mov from public.patrimonio_movimentacoes where id = p_id;
  if v_mov.aprovada_responsavel_em is not null and v_mov.aprovada_coordenacao_em is not null then
    update public.patrimonio_movimentacoes set estado = 'aprovada' where id = p_id;
    update public.patrimonio_itens set local = v_mov.local_destino, atualizado_em = now() where id = any(v_mov.itens);
    perform public.patrimonio_evento(v_mov.item_id, 'movimentacao', 'Movimentação aprovada: ' || v_mov.local_destino || ', sob responsabilidade de '
      || coalesce(v_mov.movimentador,'—') || ', até ' || to_char(v_mov.prazo_ate,'DD/MM/YYYY'));
    insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
    select email_nro, nome, 'Movimentação de patrimônio aprovada', public.patrimonio_movimentacao_dados(p_id) || jsonb_build_object('tipo','mov_aprovada','id',v_mov.item_id)
      from public.membros where registro in (v_mov.solicitante, v_mov.responsavel_mov_registro) and email_nro is not null;
  else
    perform public.patrimonio_evento(v_mov.item_id, 'movimentacao', case v_etapa when 'responsavel' then 'Movimentação aprovada pelo responsável'
      else 'Movimentação aprovada pela coordenação' end);
  end if;
  return jsonb_build_object('status','ok','etapa',v_etapa);
end $$;

-- O retorno: o conjunto volta ao local de origem.
create or replace function public.patrimonio_movimentacao_concluir(p_id uuid, p_local text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_mov public.patrimonio_movimentacoes%rowtype; v_item public.patrimonio_itens%rowtype; v_local text;
begin
  select * into v_mov from public.patrimonio_movimentacoes where id = p_id for update;
  if v_mov.id is null or v_mov.estado <> 'aprovada' then return jsonb_build_object('status','fora_de_aprovacao'); end if;
  select * into v_item from public.patrimonio_itens where id = v_mov.item_id;
  if not (public.patrimonio_gestor(v_reg) or v_reg in (v_mov.solicitante, v_mov.responsavel_mov_registro) or v_reg = v_item.responsavel_registro) then
    return jsonb_build_object('status','sem_permissao'); end if;
  v_local := coalesce(nullif(btrim(p_local),''), v_mov.local_origem);
  update public.patrimonio_movimentacoes set estado = 'concluida', retornada_em = now(), retornada_por = v_reg, extensao_solicitada = null, extensao_pedida_por = null where id = p_id;
  update public.patrimonio_itens set local = v_local, atualizado_em = now() where id = any(v_mov.itens);
  perform public.patrimonio_evento(v_mov.item_id, 'movimentacao', 'Retorno registrado: ' || coalesce(v_local,'sem local'));
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_movimentacao_cancelar(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_mov public.patrimonio_movimentacoes%rowtype;
begin
  select * into v_mov from public.patrimonio_movimentacoes where id = p_id for update;
  if v_mov.id is null or v_mov.estado <> 'pendente' then return jsonb_build_object('status','fora_de_aprovacao'); end if;
  if v_mov.solicitante <> v_reg and not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  update public.patrimonio_movimentacoes set estado = 'cancelada' where id = p_id;
  perform public.patrimonio_evento(v_mov.item_id, 'movimentacao', 'Pedido de movimentação cancelado');
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_movimentacao_prorrogar(p_id uuid, p_novo_prazo date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_mov public.patrimonio_movimentacoes%rowtype; v_item public.patrimonio_itens%rowtype;
begin
  select * into v_mov from public.patrimonio_movimentacoes where id = p_id for update;
  if v_mov.id is null or v_mov.estado <> 'aprovada' then return jsonb_build_object('status','fora_do_prazo'); end if;
  select * into v_item from public.patrimonio_itens where id = v_mov.item_id;
  if v_reg is null or not (v_reg in (v_mov.solicitante, v_mov.responsavel_mov_registro) or v_reg = v_item.responsavel_registro or public.patrimonio_gestor(v_reg)) then
    return jsonb_build_object('status','sem_permissao'); end if;
  if v_mov.extensao_solicitada is not null then return jsonb_build_object('status','ja_solicitada'); end if;
  if p_novo_prazo is null or p_novo_prazo <= v_mov.prazo_ate or p_novo_prazo > (v_mov.prazo_ate + interval '6 months')::date then
    return jsonb_build_object('status','prazo_invalido'); end if;
  update public.patrimonio_movimentacoes set extensao_solicitada = p_novo_prazo, extensao_pedida_por = v_reg, extensao_coordenacao_em = null,
    extensao_responsavel_em = case when v_item.responsavel_registro is null or v_item.responsavel_registro = v_reg then now() end where id = p_id;
  if v_item.responsavel_registro is not null and v_item.responsavel_registro <> v_reg then
    insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
    select email_nro, nome, 'Prorrogação de movimentação aguarda a sua aprovação',
      public.patrimonio_movimentacao_dados(p_id) || jsonb_build_object('tipo','prorrogacao','id',v_mov.item_id,'etapa','responsavel')
      from public.membros where registro = v_item.responsavel_registro and email_nro is not null;
  end if;
  perform public.patrimonio_emails_coordenacao('Prorrogação de movimentação aguarda aprovação',
    public.patrimonio_movimentacao_dados(p_id) || jsonb_build_object('tipo','prorrogacao','id',v_mov.item_id,'etapa','coordenacao'), v_reg);
  perform public.patrimonio_evento(v_mov.item_id, 'movimentacao', 'Prorrogação pedida até ' || to_char(p_novo_prazo,'DD/MM/YYYY'));
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_movimentacoes_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_coord boolean := public.patrimonio_gestor(public.portal_registro_atual());
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  return jsonb_build_object('status','ok','itens',(select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object(
      'item', jsonb_build_object('id',i.id,'descricao',i.descricao,'tipo',i.tipo,'responsavel_registro',i.responsavel_registro,
        'codigo',(select codigo from public.patrimonio_etiquetas where item_id = i.id and estado = 'ativa'),
        'responsavel_nome',(select nome from public.membros where registro = i.responsavel_registro)),
      'n_itens', coalesce(array_length(m.itens,1),1),
      'solicitante_nome',(select nome from public.membros where registro = m.solicitante),
      'posso_decidir', case
        when m.estado = 'pendente' then (m.aprovada_responsavel_em is null and i.responsavel_registro = v_reg)
          or (m.aprovada_coordenacao_em is null and v_coord and (m.solicitante <> v_reg or coalesce(public.papel_atual(),'') = 'admin'))
        when m.estado = 'aprovada' and m.extensao_solicitada is not null then (m.extensao_responsavel_em is null and i.responsavel_registro = v_reg)
          or (m.extensao_coordenacao_em is null and v_coord and (coalesce(m.extensao_pedida_por, m.solicitante) <> v_reg or coalesce(public.papel_atual(),'') = 'admin'))
        else false end,
      'posso_concluir', m.estado = 'aprovada' and (v_coord or v_reg in (m.solicitante, m.responsavel_mov_registro) or v_reg = i.responsavel_registro))
      order by (m.estado = 'pendente') desc, m.prazo_ate), '[]'::jsonb)
    from public.patrimonio_movimentacoes m join public.patrimonio_itens i on i.id = m.item_id
    where (m.estado in ('pendente','aprovada') or m.criada_em > now() - interval '90 days')
      and (m.solicitante = v_reg or m.responsavel_mov_registro = v_reg or i.responsavel_registro = v_reg or v_coord)));
end $$;

-- ---------- campanhas de inventário ----------
-- Entram os bens da equipe e em comodato (o pessoal é do dono). Qualquer
-- membro confere; "não encontrado" é um aviso para a coordenação, não a
-- perda: quem dá o item por perdido é ela (patrimonio_estado_definir).
create or replace function public.patrimonio_campanhas_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  return jsonb_build_object('status','ok','gestor',public.patrimonio_gestor(v_reg),'campanhas',
    (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('itens',
      (select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'descricao',i.descricao,'codigo',e.codigo,'local',i.local,'tipo',i.tipo,
        'estado',i.estado,'principal_id',i.principal_id,'resposta',r.resposta,'respondida_em',r.respondida_em,
        'quem',(select nome from public.membros where registro = r.membro)) order by i.local nulls last, i.descricao), '[]'::jsonb)
       from public.patrimonio_itens i left join public.patrimonio_etiquetas e on e.item_id = i.id and e.estado = 'ativa'
       left join public.patrimonio_inventario_respostas r on r.campanha_id = c.id and r.item_id = i.id
       where i.tipo in ('equipe','comodato') and (i.estado = 'ativo' or r.item_id is not null))) order by c.criada_em desc), '[]'::jsonb)
     from public.patrimonio_campanhas c where c.estado = 'aberta' or c.encerrada_em > now() - interval '180 days'));
end $$;

drop function if exists public.patrimonio_inventario_responder(uuid, uuid, text);
create or replace function public.patrimonio_inventario_responder(p_campanha uuid, p_item uuid, p_resposta text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_desc text;
begin
  if v_reg is null or p_resposta not in ('presente','nao_encontrado') then return jsonb_build_object('status','invalido'); end if;
  if not exists (select 1 from public.patrimonio_campanhas c where c.id = p_campanha and c.estado = 'aberta') then
    return jsonb_build_object('status','campanha_encerrada'); end if;
  select descricao into v_desc from public.patrimonio_itens where id = p_item and tipo in ('equipe','comodato') and estado in ('ativo','perdido');
  if v_desc is null then return jsonb_build_object('status','nao_encontrado'); end if;
  insert into public.patrimonio_inventario_respostas(campanha_id, item_id, membro, resposta)
  values (p_campanha, p_item, v_reg, p_resposta) on conflict (campanha_id, item_id) do update
   set membro = excluded.membro, resposta = excluded.resposta, respondida_em = now();
  -- achar na conferência um item dado por perdido o traz de volta
  if p_resposta = 'presente' and exists (select 1 from public.patrimonio_itens where id = p_item and estado = 'perdido') then
    update public.patrimonio_itens set estado = 'ativo', atualizado_em = now() where id = p_item;
    perform public.patrimonio_evento(p_item, 'estado', 'Encontrado na campanha de inventário');
  else
    perform public.patrimonio_evento(p_item, 'inventario', case p_resposta when 'presente' then 'Conferido no inventário' else 'Não encontrado no inventário' end);
  end if;
  return jsonb_build_object('status','ok','descricao',v_desc);
end $$;

-- Conferir pelo código da etiqueta (lido ou digitado na bancada).
create or replace function public.patrimonio_inventario_conferir(p_campanha uuid, p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_e public.patrimonio_etiquetas%rowtype; v_r jsonb;
begin
  select * into v_e from public.patrimonio_etiquetas where id = public.patrimonio_etiqueta_do_codigo(p_codigo);
  if v_e.id is null then return jsonb_build_object('status', case when public.patrimonio_codigo_normalizar(p_codigo) is null then 'invalido' else 'nao_encontrado' end); end if;
  if v_e.estado <> 'ativa' then return jsonb_build_object('status','etiqueta_' || v_e.estado, 'codigo', v_e.codigo); end if;
  v_r := public.patrimonio_inventario_responder(p_campanha, v_e.item_id, 'presente');
  return v_r || jsonb_build_object('codigo', v_e.codigo, 'id', v_e.item_id);
end $$;

create or replace function public.patrimonio_campanha_encerrar(p_campanha uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  update public.patrimonio_campanhas set estado = 'encerrada', encerrada_em = now(), encerrada_por = v_reg where id = p_campanha and estado = 'aberta';
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  return jsonb_build_object('status','ok');
end $$;

-- ---------- desligamento ----------
-- Pede repasse só do que é da equipe ou está sob guarda dela; os bens
-- pessoais em que a pessoa é dona vão juntos, só para conferir.
create or replace function public.patrimonio_responsaveis_membro(p_registro integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  return jsonb_build_object('status','ok',
    'itens',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'codigo',e.codigo,'descricao',i.descricao,'tipo',i.tipo,'local',i.local,
        'acessorios',(select count(*) from public.patrimonio_itens a where a.principal_id = i.id and a.estado = 'ativo')) order by i.descricao), '[]'::jsonb)
      from public.patrimonio_itens i left join public.patrimonio_etiquetas e on e.item_id = i.id and e.estado = 'ativa'
      where i.responsavel_registro = p_registro and i.estado in ('ativo','perdido','pendente') and i.tipo <> 'pessoal'),
    'pessoais',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'codigo',e.codigo,'descricao',i.descricao,'local',i.local) order by i.descricao), '[]'::jsonb)
      from public.patrimonio_itens i left join public.patrimonio_etiquetas e on e.item_id = i.id and e.estado = 'ativa'
      where i.responsavel_registro = p_registro and i.estado = 'ativo' and i.tipo = 'pessoal'));
end $$;

create or replace function public.patrimonio_desligamento_transferir(p_registro integer, p_transferencias jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); r record; v_count integer := 0; v_esperado integer; v_ext text;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  v_esperado := jsonb_array_length(coalesce(p_transferencias,'[]'::jsonb));
  if v_esperado = 0 then return jsonb_build_object('status','invalido'); end if;
  if exists (select 1 from jsonb_to_recordset(p_transferencias) as x(item_id uuid, responsavel_registro integer, responsavel_externo text, email text)
      where x.responsavel_registro = p_registro or (x.responsavel_registro is null and nullif(btrim(x.responsavel_externo),'') is null)
        or (x.responsavel_registro is null and nullif(btrim(x.email),'') is null)
        or (x.responsavel_registro is not null and not exists (select 1 from public.membros m where m.registro = x.responsavel_registro and m.status = 'Ativo'))) then
    return jsonb_build_object('status','responsavel_invalido');
  end if;
  if (select count(*) from public.patrimonio_itens where responsavel_registro = p_registro and estado in ('ativo','perdido','pendente') and tipo <> 'pessoal')
     <> (select count(distinct i.id) from public.patrimonio_itens i join jsonb_to_recordset(p_transferencias) as x(item_id uuid) on x.item_id = i.id
          where i.responsavel_registro = p_registro and i.estado in ('ativo','perdido','pendente') and i.tipo <> 'pessoal') then
    return jsonb_build_object('status','item_alterado'); end if;
  for r in select * from jsonb_to_recordset(p_transferencias) as x(item_id uuid, responsavel_registro integer, responsavel_externo text, email text, telefone text) loop
    v_ext := case when r.responsavel_registro is null then nullif(btrim(r.responsavel_externo),'') end;
    update public.patrimonio_itens set responsavel_registro = r.responsavel_registro, responsavel_externo = v_ext,
      responsavel_email = nullif(btrim(r.email),''), responsavel_telefone = nullif(regexp_replace(coalesce(r.telefone,''),'\D','','g'),''), atualizado_em = now()
      where id = r.item_id and responsavel_registro = p_registro;
    if not found then raise exception 'item_alterado'; end if;
    perform public.patrimonio_evento(r.item_id, 'responsavel', 'Desligamento: responsável passa a ser '
      || coalesce((select nome from public.membros where registro = r.responsavel_registro), v_ext));
    v_count := v_count + 1;
  end loop;
  -- um e-mail por novo responsável, com todos os itens dele
  insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
  with t as (select * from jsonb_to_recordset(p_transferencias) as x(item_id uuid, responsavel_registro integer, responsavel_externo text, email text))
  select coalesce(nullif(btrim(t.email),''), m.email_nro), coalesce(m.nome, nullif(btrim(t.responsavel_externo),'')),
    'Itens sob sua responsabilidade', jsonb_build_object('tipo','transferencia','itens',jsonb_agg(jsonb_build_object('codigo',e.codigo,'descricao',i.descricao,'local',i.local) order by i.descricao))
    from t join public.patrimonio_itens i on i.id = t.item_id
    left join public.patrimonio_etiquetas e on e.item_id = i.id and e.estado = 'ativa'
    left join public.membros m on m.registro = t.responsavel_registro
   group by 1, 2 having coalesce(nullif(btrim(min(t.email)),''), min(m.email_nro)) is not null;
  return jsonb_build_object('status','ok','itens',v_count);
end $$;

drop function if exists public.patrimonio_responsavel_atribuir(uuid, integer, text, text, text);
create or replace function public.patrimonio_responsavel_atribuir(p_item uuid, p_registro integer, p_externo text, p_email text, p_telefone text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_i public.patrimonio_itens%rowtype; v_novo public.membros%rowtype; v_codigo text;
begin
  select * into v_i from public.patrimonio_itens where id = p_item for update;
  if v_i.id is null or v_i.estado in ('recusado','baixado') then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.patrimonio_pode_editar(v_i, v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if p_registro is not null and nullif(btrim(p_externo),'') is not null then return jsonb_build_object('status','responsavel_duplo'); end if;
  if v_i.tipo = 'pessoal' and p_registro is null and nullif(btrim(p_externo),'') is null then return jsonb_build_object('status','sem_proprietario'); end if;
  if p_registro is not null then select * into v_novo from public.membros where registro = p_registro and status = 'Ativo';
    if v_novo.registro is null then return jsonb_build_object('status','responsavel_invalido'); end if; end if;
  update public.patrimonio_itens set responsavel_registro = p_registro, responsavel_externo = nullif(btrim(p_externo),''),
    responsavel_email = nullif(btrim(p_email),''), responsavel_telefone = nullif(regexp_replace(coalesce(p_telefone,''),'\D','','g'),''), atualizado_em = now()
   where id = p_item;
  select codigo into v_codigo from public.patrimonio_etiquetas where item_id = p_item and estado = 'ativa';
  perform public.patrimonio_evento(p_item, 'responsavel', 'Responsável: ' || coalesce(v_novo.nome, nullif(btrim(p_externo),''), 'sem responsável definido'));
  if coalesce(nullif(btrim(p_email),''), v_novo.email_nro) is not null and p_registro is distinct from v_reg then
    insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
    values (coalesce(nullif(btrim(p_email),''), v_novo.email_nro), coalesce(v_novo.nome, p_externo), 'Itens sob sua responsabilidade',
      jsonb_build_object('tipo','transferencia','itens',jsonb_build_array(jsonb_build_object('codigo',v_codigo,'descricao',v_i.descricao,'local',v_i.local))));
  end if;
  return jsonb_build_object('status','ok');
end $$;

-- ---------- e-mails ----------
-- A baixa aceita a falha como número (o que a função notificar-email
-- manda) ou como {id, erro}; antes a tentativa da falha nunca contava.
create or replace function public.patrimonio_emails_baixa(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.patrimonio_envios set enviado_em = now(), tentativas = tentativas + 1, erro = null where id in
    (select (case jsonb_typeof(x) when 'object' then x->>'id' else x #>> '{}' end)::bigint from jsonb_array_elements(coalesce(p->'enviados','[]'::jsonb)) x);
  update public.patrimonio_envios e set tentativas = e.tentativas + 1,
    erro = left(coalesce(case jsonb_typeof(x) when 'object' then x->>'erro' end, p->>'erro', 'falha no envio'), 500)
    from jsonb_array_elements(coalesce(p->'falhas','[]'::jsonb)) x
   where e.id = (case jsonb_typeof(x) when 'object' then x->>'id' else x #>> '{}' end)::bigint;
  return jsonb_build_object('status','ok');
end $$;

create or replace function public.patrimonio_emails_lote(p_limite integer default 30)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  -- o fim do prazo de uma movimentação: um aviso a quem pediu, a quem responde por ela e ao responsável pelo item
  with vencidos as (
    select m.id, m.item_id, m.solicitante, m.responsavel_mov_registro, i.responsavel_registro, i.responsavel_email, i.descricao, m.prazo_ate, m.local_destino
      from public.patrimonio_movimentacoes m join public.patrimonio_itens i on i.id = m.item_id
     where m.estado = 'aprovada' and m.prazo_ate <= current_date and m.aviso_prazo_enviado_em is null
     for update of m skip locked
  ), destinos as (
    select v.*, x.reg from vencidos v cross join lateral (values (v.solicitante), (v.responsavel_mov_registro), (v.responsavel_registro)) x(reg)
  )
  insert into public.patrimonio_envios(para_email, para_nome, assunto, dados)
  select distinct on (d.id, p.email_nro) p.email_nro, p.nome, 'Prazo de movimentação de patrimônio encerrado',
    public.patrimonio_movimentacao_dados(d.id) || jsonb_build_object('tipo','prazo','id',d.item_id)
    from destinos d join public.membros p on p.registro = d.reg where p.email_nro is not null;
  update public.patrimonio_movimentacoes set aviso_prazo_enviado_em = now()
   where estado = 'aprovada' and prazo_ate <= current_date and aviso_prazo_enviado_em is null;
  with lote as (select id from public.patrimonio_envios where enviado_em is null and tentativas < 5 order by criado_em
                for update skip locked limit greatest(1, least(p_limite, 100))),
  linhas as (select e.* from public.patrimonio_envios e join lote using (id))
  select coalesce(jsonb_agg(to_jsonb(linhas)), '[]'::jsonb) into v from linhas;
  return v;
end $$;

-- ---------- permissões ----------
do $$ declare f text; begin
  foreach f in array array['patrimonio_codigo_soma(text)','patrimonio_codigo_normalizar(text)','patrimonio_codigo_novo()',
    'patrimonio_etiqueta_do_codigo(text)','patrimonio_evento(uuid,text,text,integer)','patrimonio_tipo_etiqueta(text)','patrimonio_familia(text)',
    'patrimonio_pode_editar(public.patrimonio_itens,integer)','patrimonio_emails_coordenacao(text,jsonb,integer)',
    'patrimonio_item_json(public.patrimonio_itens)','patrimonio_listar()','patrimonio_item_historico(uuid)',
    'patrimonio_etiqueta_verificar(text,text)','patrimonio_etiqueta_prender(uuid,text,text)','patrimonio_item_salvar(jsonb)',
    'patrimonio_item_editar(uuid,jsonb)','patrimonio_etiqueta_vincular(uuid,text)','patrimonio_etiqueta_substituir(uuid,text,text)',
    'patrimonio_decidir(uuid,boolean,text,text)','patrimonio_pendentes()','patrimonio_relacionar(uuid,uuid)','patrimonio_desrelacionar(uuid)',
    'patrimonio_etiquetas_gerar(text,text,integer)','patrimonio_lotes_listar()','patrimonio_lote_baixado(uuid)','patrimonio_etiquetas_estoque()',
    'patrimonio_consultar(text)','patrimonio_identificacao_sinalizar(text,text,text,text)','patrimonio_alertas_listar()',
    'patrimonio_alerta_resolver(uuid,text)','patrimonio_estado_definir(uuid,text,text)','patrimonio_movimentacao_pedir(jsonb)',
    'patrimonio_movimentacao_decidir(uuid,boolean,text)','patrimonio_movimentacao_concluir(uuid,text)','patrimonio_movimentacao_cancelar(uuid)',
    'patrimonio_movimentacao_prorrogar(uuid,date)','patrimonio_movimentacoes_listar()','patrimonio_movimentacao_dados(uuid)',
    'patrimonio_movimentacao_manifesto(uuid)','patrimonio_item_email(uuid)','patrimonio_campanhas_listar()',
    'patrimonio_inventario_responder(uuid,uuid,text)','patrimonio_inventario_conferir(uuid,text)','patrimonio_campanha_encerrar(uuid)',
    'patrimonio_responsaveis_membro(integer)','patrimonio_desligamento_transferir(integer,jsonb)',
    'patrimonio_responsavel_atribuir(uuid,integer,text,text,text)','patrimonio_emails_baixa(jsonb)','patrimonio_emails_lote(integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function public.patrimonio_codigo_normalizar(text) to anon, authenticated;
grant execute on function public.patrimonio_listar(), public.patrimonio_item_historico(uuid), public.patrimonio_etiqueta_verificar(text,text),
  public.patrimonio_item_salvar(jsonb), public.patrimonio_item_editar(uuid,jsonb), public.patrimonio_etiqueta_vincular(uuid,text),
  public.patrimonio_etiqueta_substituir(uuid,text,text), public.patrimonio_decidir(uuid,boolean,text,text), public.patrimonio_pendentes(),
  public.patrimonio_relacionar(uuid,uuid), public.patrimonio_desrelacionar(uuid), public.patrimonio_etiquetas_gerar(text,text,integer),
  public.patrimonio_lotes_listar(), public.patrimonio_lote_baixado(uuid), public.patrimonio_etiquetas_estoque(),
  public.patrimonio_alertas_listar(), public.patrimonio_alerta_resolver(uuid,text), public.patrimonio_estado_definir(uuid,text,text),
  public.patrimonio_movimentacao_pedir(jsonb), public.patrimonio_movimentacao_decidir(uuid,boolean,text), public.patrimonio_movimentacao_concluir(uuid,text),
  public.patrimonio_movimentacao_cancelar(uuid), public.patrimonio_movimentacao_prorrogar(uuid,date), public.patrimonio_movimentacoes_listar(), public.patrimonio_movimentacao_manifesto(uuid),
  public.patrimonio_campanhas_listar(), public.patrimonio_inventario_responder(uuid,uuid,text), public.patrimonio_inventario_conferir(uuid,text),
  public.patrimonio_campanha_encerrar(uuid), public.patrimonio_responsaveis_membro(integer), public.patrimonio_desligamento_transferir(integer,jsonb),
  public.patrimonio_responsavel_atribuir(uuid,integer,text,text,text) to authenticated;
grant execute on function public.patrimonio_consultar(text), public.patrimonio_identificacao_sinalizar(text,text,text,text) to anon, authenticated;
grant execute on function public.patrimonio_emails_lote(integer), public.patrimonio_emails_baixa(jsonb) to service_role;

insert into public.migracoes(id, descricao) values ('2.33.0_patrimonio_etiquetas_e_conjuntos',
  'Patrimônio: código L000LL-D com dígito verificador, lotes de etiquetas para a Zebra, vínculo pelo código digitado, conjuntos de itens, movimentação com retorno, relatos e inventário por código')
on conflict (id) do nothing;
commit;
