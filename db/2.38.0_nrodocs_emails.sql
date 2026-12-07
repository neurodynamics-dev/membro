begin;

-- ============================================================
-- 2.38.0: os e-mails do NRO Docs (docs.neurodynamics.dev)
--
-- O Docs não guarda endereço nem envia e-mail. O servidor dele, com a
-- service role, põe cada aviso na fila pelo registro da pessoa no SOMA
-- (ou pelo e-mail NRO, o login do Docs) com nrodocs_email_enfileirar();
-- o SOMA confere a pessoa e resolve o endereço no cadastro; a função
-- notificar-email escreve (nrodocs.ts, a paleta Lúmen) e envia com o
-- remetente "Docs | NeuroDynamics".
--
-- Só membros ativos recebem, no endereço do cadastro: a fila não é um
-- relé de e-mail aberto. A chave, opcional, torna o pedido idempotente:
-- o mesmo aviso pedido duas vezes (um reenvio do servidor, o lembrete do
-- mesmo dia) sai uma vez só.
-- ============================================================

create table if not exists public.nrodocs_envios (
  id bigint generated always as identity primary key,
  tipo text not null,
  registro integer references public.membros(registro) on delete set null,
  para_email text not null,
  para_nome text,
  dados jsonb not null default '{}'::jsonb,
  chave text unique,
  enviado_em timestamptz,
  tentativas integer not null default 0,
  erro text,
  criado_em timestamptz not null default now()
);
create index if not exists nrodocs_envios_pendentes on public.nrodocs_envios (criado_em, id) where enviado_em is null;
create index if not exists nrodocs_envios_registro on public.nrodocs_envios (registro, criado_em desc);
comment on table public.nrodocs_envios is
  'Fila dos e-mails do NRO Docs (2.38.0): o Docs enfileira pelo registro; a função notificar-email escreve e envia.';

alter table public.nrodocs_envios enable row level security;
revoke all on public.nrodocs_envios from anon, authenticated;

-- os tipos que o nrodocs.ts escreve; um tipo novo entra nos dois lugares
create or replace function public.nrodocs_tipos()
returns text[] language sql immutable set search_path = public as $$
  select array['co_aprovacao','co_devolvida','co_aprovada','co_released',
               'checkout_desfeito','branch_lock','branch_unlock',
               'ciencia_pedida','ciencia_lembrete',
               'revisao_periodica','copia_recolher',
               'cr_triagem','capa_prazo',
               'termo_a_vencer','termo_revogado']::text[]
$$;

-- um aviso: {tipo, registro | email, dados, chave}
create or replace function public.nrodocs_email_um(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_tipo  text;
  v_chave text;
  v_email text;
  v_reg   integer;
  m       public.membros;
  v_para  text;
  v_id    bigint;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return jsonb_build_object('status','invalido','detalhe','aviso: objeto JSON');
  end if;
  v_tipo  := nullif(trim(p->>'tipo'), '');
  v_chave := nullif(trim(p->>'chave'), '');
  v_email := lower(nullif(trim(p->>'email'), ''));
  if v_tipo is null or not (v_tipo = any(public.nrodocs_tipos())) then
    return jsonb_build_object('status','tipo_invalido','tipo',v_tipo);
  end if;
  if p ? 'dados' and jsonb_typeof(p->'dados') <> 'object' then
    return jsonb_build_object('status','invalido','detalhe','dados: objeto JSON');
  end if;
  if octet_length(coalesce(p->'dados','{}'::jsonb)::text) > 32768 then
    return jsonb_build_object('status','invalido','detalhe','dados: máximo de 32 KB');
  end if;
  if length(v_chave) > 200 then
    return jsonb_build_object('status','invalido','detalhe','chave: máximo de 200 caracteres');
  end if;

  if nullif(trim(p->>'registro'), '') is not null then
    if (p->>'registro') !~ '^\s*\d{1,9}\s*$' then
      return jsonb_build_object('status','invalido','detalhe','registro: número inteiro');
    end if;
    v_reg := (p->>'registro')::integer;
    select * into m from public.membros where registro = v_reg;
  elsif v_email is not null then
    -- o e-mail NRO primeiro: é o login do Docs
    select * into m from public.membros
     where lower(trim(email_nro)) = v_email or lower(trim(email_pessoal)) = v_email
     order by (lower(trim(email_nro)) = v_email) desc nulls last, registro
     limit 1;
  else
    return jsonb_build_object('status','invalido','detalhe','registro ou email obrigatório');
  end if;
  if not found then
    return jsonb_build_object('status','membro_inexistente');
  end if;
  if m.status is null or m.status not in ('Ativo','Em pausa / avaliação') then
    return jsonb_build_object('status','membro_inativo','registro',m.registro);
  end if;
  v_para := coalesce(nullif(trim(m.email_nro),''), nullif(trim(m.email_pessoal),''));
  if v_para is null then
    return jsonb_build_object('status','sem_endereco','registro',m.registro);
  end if;

  insert into public.nrodocs_envios(tipo, registro, para_email, para_nome, dados, chave)
  values (v_tipo, m.registro, v_para, m.nome, coalesce(p->'dados','{}'::jsonb), v_chave)
  on conflict (chave) do nothing
  returning id into v_id;
  if v_id is null then
    return jsonb_build_object('status','repetido','chave',v_chave);
  end if;
  return jsonb_build_object('status','ok','id',v_id,'registro',m.registro);
end $$;

-- a porta do Docs: um aviso (objeto) ou vários (lista, até 500), cada um
-- com o seu resultado: ok, repetido, sem_endereco, membro_inativo,
-- membro_inexistente, tipo_invalido ou invalido
create or replace function public.nrodocs_email_enfileirar(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r jsonb := '[]'::jsonb;
  x jsonb;
begin
  if jsonb_typeof(p) = 'array' then
    if jsonb_array_length(p) > 500 then
      return jsonb_build_object('status','invalido','detalhe','máximo de 500 avisos por chamada');
    end if;
    for x in select value from jsonb_array_elements(p) loop
      r := r || jsonb_build_array(public.nrodocs_email_um(x));
    end loop;
    return r;
  end if;
  return public.nrodocs_email_um(p);
end $$;

-- o lote da função notificar-email: os pendentes, mais antigos primeiro;
-- cinco tentativas no máximo
create or replace function public.nrodocs_emails_lote(p_limite integer default 50)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  with lote as (
    select id from public.nrodocs_envios
     where enviado_em is null and tentativas < 5
     order by criado_em, id
     for update skip locked
     limit greatest(1, least(coalesce(p_limite, 50), 200))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', e.id, 'tipo', e.tipo, 'registro', e.registro, 'para_email', e.para_email,
           'para_nome', e.para_nome, 'dados', e.dados, 'criado_em', e.criado_em)
         order by e.criado_em, e.id), '[]'::jsonb)
    into v
    from public.nrodocs_envios e join lote using (id);
  return v;
end $$;

-- a baixa: {enviados: [id], falhas: [id | {id, erro}], erro}
create or replace function public.nrodocs_emails_baixa(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_env jsonb := case jsonb_typeof(p->'enviados') when 'array' then p->'enviados' else '[]'::jsonb end;
  v_fal jsonb := case jsonb_typeof(p->'falhas') when 'array' then p->'falhas' else '[]'::jsonb end;
  n_env integer;
  n_fal integer;
begin
  update public.nrodocs_envios set enviado_em = now(), tentativas = tentativas + 1, erro = null
   where enviado_em is null and id in
     (select (case jsonb_typeof(x) when 'object' then x->>'id' else x #>> '{}' end)::bigint from jsonb_array_elements(v_env) x);
  get diagnostics n_env = row_count;
  update public.nrodocs_envios e set tentativas = e.tentativas + 1,
         erro = left(coalesce(case jsonb_typeof(x) when 'object' then x->>'erro' end, p->>'erro', 'falha no envio'), 500)
    from jsonb_array_elements(v_fal) x
   where e.enviado_em is null
     and e.id = (case jsonb_typeof(x) when 'object' then x->>'id' else x #>> '{}' end)::bigint;
  get diagnostics n_fal = row_count;
  return jsonb_build_object('status','ok','enviados',n_env,'falhas',n_fal);
end $$;

-- a caixa de saída do Docs: os avisos mais novos primeiro, sem o endereço;
-- filtros opcionais {registro, tipo, desde, limite (até 500)}
create or replace function public.nrodocs_emails_listar(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
  v_lim integer := 100;
begin
  if coalesce(p->>'limite','') ~ '^\d{1,4}$' then v_lim := greatest(1, least((p->>'limite')::integer, 500)); end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.criado_em desc, x.id desc), '[]'::jsonb) into v from (
    select e.id, e.tipo, e.registro, e.para_nome, e.dados, e.chave, e.criado_em, e.enviado_em, e.tentativas, e.erro,
           case when e.enviado_em is not null then 'enviado' when e.tentativas >= 5 then 'falhou' else 'na_fila' end as situacao
      from public.nrodocs_envios e
     where (coalesce(p->>'registro','') !~ '^\d{1,9}$' or e.registro = (p->>'registro')::integer)
       and (nullif(p->>'tipo','') is null or e.tipo = p->>'tipo')
       and (nullif(p->>'desde','') is null or e.criado_em >= (p->>'desde')::timestamptz)
     order by e.criado_em desc, e.id desc
     limit v_lim) x;
  return v;
end $$;

-- um aviso novo acorda a fila na hora, como a agenda e as declarações (32.0)
do $$ begin
  if to_regprocedure('public.fila_acordar()') is not null then
    drop trigger if exists fila_acordar_nrodocs_envios on public.nrodocs_envios;
    create trigger fila_acordar_nrodocs_envios after insert on public.nrodocs_envios
      for each statement execute function public.fila_acordar();
  end if;
end $$;

-- só a service role: o servidor do Docs e a função notificar-email
do $$ declare f text; begin
  foreach f in array array['nrodocs_tipos()','nrodocs_email_um(jsonb)','nrodocs_email_enfileirar(jsonb)',
    'nrodocs_emails_lote(integer)','nrodocs_emails_baixa(jsonb)','nrodocs_emails_listar(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function public.nrodocs_tipos(), public.nrodocs_email_enfileirar(jsonb), public.nrodocs_emails_lote(integer),
  public.nrodocs_emails_baixa(jsonb), public.nrodocs_emails_listar(jsonb) to service_role;

insert into public.migracoes(id, descricao) values ('2.38.0_nrodocs_emails',
  'E-mails do NRO Docs: a fila, o enfileiramento pelo registro, a baixa e a caixa de saída')
on conflict (id) do nothing;
commit;
