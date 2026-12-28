-- ============================================================
-- SOMA 3.2.0, PARTE 2: O ASSISTENTE ESCREVE O E-MAIL, A PESSOA ENVIA
--
--   . email_rascunhos: o aviso por e-mail que o assistente de IA escreveu para
--     a pessoa. Só para quem está no grupo NRO_LEADERSHIP. É dela: ninguém
--     mais lê. O rascunho aparece na Caixa do SOMA.
--   . email_rascunho_enviar: põe o rascunho na fila do Full mailer. É ato
--     humano: só no portal, só por quem é a pessoa do rascunho, e só a versão
--     que ela viu (se o assistente mudou o texto depois, volta "conflito").
--   . email_programados ganha uma trava: nenhum conector põe nem muda e-mail na
--     fila, por nenhuma função. Isso desliga também o email_aviso_enviar da
--     2.43.0 para os conectores.
-- Pré-requisitos: v30, 2.43.0, 3.0.0_* e 3.1.0_6. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.caixa_minha()') is null or to_regprocedure('public.acomp_caixa(integer)') is null then
    raise exception using message = 'Falta aplicar a db/3.1.0_6 antes desta migração.'; end if;
  if to_regprocedure('public.email_destino_membros(boolean,integer[],integer[])') is null or to_regprocedure('public.conector_atual()') is null then
    raise exception using message = 'Falta aplicar a db/v30_emails.sql e a db/2.43.0 antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

create table if not exists public.email_rascunhos (
  id             uuid primary key default gen_random_uuid(),
  registro       integer not null references public.membros(registro) on update cascade on delete cascade,
  -- o que a pessoa ditou (chamada, corpo, botão…): é daqui que o assistente edita
  dados          jsonb not null default '{}',
  assunto        text not null check (length(btrim(assunto)) between 1 and 200),
  remetente      text not null,
  remetente_nome text not null,
  html           text not null check (length(html) between 1 and 400000),
  texto          text not null default '',
  todos          boolean not null default false,
  grupos         integer[] not null default '{}',
  registros      integer[] not null default '{}',
  versao         integer not null default 1,
  estado         text not null default 'rascunho' check (estado in ('rascunho', 'enviado', 'excluido')),
  email_id       uuid references public.email_programados(id) on delete set null,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default clock_timestamp(),
  via_conector   text,
  via_conector_em timestamptz
);
create index if not exists email_rascunhos_meus on public.email_rascunhos (registro, atualizado_em desc) where estado = 'rascunho';
alter table public.email_rascunhos enable row level security;
revoke all on public.email_rascunhos from public, anon, authenticated;
drop trigger if exists conector_marcar on public.email_rascunhos;
create trigger conector_marcar before insert or update on public.email_rascunhos for each row execute function public.conector_marcar();

create or replace function public.email_rascunho_pode()
returns boolean language sql stable security definer set search_path = public as $$
  select public.acesso_barrado() is null and public.portal_registro_atual() is not null
     and exists (select 1 from grupos g where g.nome = 'NRO_LEADERSHIP' and g.ativo and public.esta_no_grupo(g.id, public.portal_registro_atual()))
$$;
comment on function public.email_rascunho_pode() is 'Quem está no NRO_LEADERSHIP: pode ter rascunho de e-mail escrito pelo assistente. 3.2.0.';

create or replace function public.email_rascunho_json(r public.email_rascunhos)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'versao', r.versao, 'estado', r.estado, 'dados', r.dados, 'assunto', r.assunto, 'remetente', r.remetente, 'remetente_nome', r.remetente_nome,
    'todos', r.todos, 'criado_em', r.criado_em, 'atualizado_em', r.atualizado_em, 'via_conector', r.via_conector,
    'grupos', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome) order by g.nome) from grupos g where g.id = any(r.grupos)), '[]'::jsonb),
    'pessoas', coalesce((select jsonb_agg(jsonb_build_object('registro', m.registro, 'nome', m.nome) order by m.nome) from membros m where m.registro = any(r.registros)), '[]'::jsonb),
    'destinatarios', (select count(*) from public.email_destino_membros(r.todos, r.grupos, r.registros) d where d.email is not null))
$$;

-- p: {id?, dados, assunto, remetente, remetente_nome, html, texto, todos, grupos[], registros[]}. Com id, troca o rascunho inteiro.
create or replace function public.email_rascunho_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); r email_rascunhos; v_grupos integer[]; v_regs integer[]; k text;
  v_todos boolean := coalesce((p ->> 'todos')::boolean, false);
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.email_rascunho_pode() then return jsonb_build_object('status', 'sem_permissao'); end if;
  foreach k in array array['assunto', 'remetente', 'remetente_nome', 'html'] loop
    if coalesce(btrim(p ->> k), '') = '' then return jsonb_build_object('status', 'invalido', 'campo', k); end if; end loop;
  if length(btrim(p ->> 'assunto')) > 200 then return jsonb_build_object('status', 'invalido', 'campo', 'assunto'); end if;
  if length(p ->> 'html') > 400000 or pg_column_size(coalesce(p -> 'dados', '{}'::jsonb)) > 131072 then return jsonb_build_object('status', 'invalido', 'campo', 'corpo'); end if;
  select coalesce(array_agg(distinct g.id), '{}') into v_grupos from grupos g
   where g.ativo and to_jsonb(g.id) in (select x from jsonb_array_elements(case when jsonb_typeof(p -> 'grupos') = 'array' then p -> 'grupos' else '[]' end) x);
  select coalesce(array_agg(distinct m.registro), '{}') into v_regs from membros m
   where to_jsonb(m.registro) in (select x from jsonb_array_elements(case when jsonb_typeof(p -> 'registros') = 'array' then p -> 'registros' else '[]' end) x);
  if not v_todos and cardinality(v_grupos) = 0 and cardinality(v_regs) = 0 then return jsonb_build_object('status', 'invalido', 'campo', 'destino'); end if;
  if not exists (select 1 from public.email_destino_membros(v_todos, v_grupos, v_regs) d where d.email is not null) then return jsonb_build_object('status', 'sem_destinatarios'); end if;

  if nullif(p ->> 'id', '') is null then
    if (select count(*) from email_rascunhos where registro = v_reg and criado_em > now() - interval '1 hour') >= 20 then return jsonb_build_object('status', 'muitos'); end if;
    insert into email_rascunhos (registro, dados, assunto, remetente, remetente_nome, html, texto, todos, grupos, registros)
    values (v_reg, coalesce(p -> 'dados', '{}'::jsonb), btrim(p ->> 'assunto'), p ->> 'remetente', left(btrim(p ->> 'remetente_nome'), 80), p ->> 'html', coalesce(p ->> 'texto', ''), v_todos, v_grupos, v_regs)
    returning * into r;
  else
    update email_rascunhos set dados = coalesce(p -> 'dados', '{}'::jsonb), assunto = btrim(p ->> 'assunto'), remetente = p ->> 'remetente', remetente_nome = left(btrim(p ->> 'remetente_nome'), 80),
           html = p ->> 'html', texto = coalesce(p ->> 'texto', ''), todos = v_todos, grupos = v_grupos, registros = v_regs, versao = versao + 1, atualizado_em = clock_timestamp()
     where id = (p ->> 'id')::uuid and registro = v_reg and estado = 'rascunho' returning * into r;
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  end if;
  return jsonb_build_object('status', 'ok', 'rascunho', public.email_rascunho_json(r));
end $$;

-- sem p_id, os rascunhos da pessoa; com ele, um inteiro, com o html
create or replace function public.email_rascunhos_meus(p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); v jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.email_rascunho_pode() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select coalesce(jsonb_agg(public.email_rascunho_json(r) || case when p_id is null then '{}'::jsonb else jsonb_build_object('html', r.html) end order by r.atualizado_em desc), '[]'::jsonb) into v
    from email_rascunhos r where r.registro = v_reg and r.estado = 'rascunho' and (p_id is null or r.id = p_id);
  if p_id is not null and v = '[]'::jsonb then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'rascunhos', v);
end $$;

create or replace function public.email_rascunho_enviar(p_id uuid, p_versao integer)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_reg integer := public.portal_registro_atual(); r email_rascunhos; v_id uuid; v_n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.email_rascunho_pode() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into r from email_rascunhos where id = p_id and registro = v_reg for update;
  if not found or r.estado = 'excluido' then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if r.estado = 'enviado' then return jsonb_build_object('status', 'ja_enviado'); end if;
  if r.versao is distinct from p_versao then return jsonb_build_object('status', 'conflito'); end if;
  select count(*) into v_n from public.email_destino_membros(r.todos, r.grupos, r.registros) d where d.email is not null;
  if v_n = 0 then return jsonb_build_object('status', 'sem_destinatarios'); end if;
  insert into email_programados (assunto, remetente, remetente_nome, html, texto, todos, grupos, registros, enviar_em, criado_por)
  values (r.assunto, r.remetente, r.remetente_nome, r.html, r.texto, r.todos, r.grupos, r.registros, now(), (select nome from membros where registro = v_reg)) returning id into v_id;
  update email_rascunhos set estado = 'enviado', email_id = v_id, atualizado_em = clock_timestamp() where id = r.id;
  return jsonb_build_object('status', 'ok', 'id', v_id, 'destinatarios', v_n);
end $$;

create or replace function public.email_rascunho_excluir(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true);
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  update email_rascunhos set estado = 'excluido', atualizado_em = clock_timestamp() where id = p_id and registro = public.portal_registro_atual() and estado = 'rascunho';
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok');
end $$;

-- a trava: conector não põe e-mail na fila, por caminho nenhum
create or replace function public.email_so_no_portal()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.conector_atual() is not null then
    raise exception using errcode = '42501', message = 'O envio de e-mail só é confirmado no portal.'; end if;
  return new;
end $$;
revoke all on function public.email_so_no_portal() from public, anon, authenticated;
drop trigger if exists a_so_no_portal on public.email_programados;
create trigger a_so_no_portal before insert or update on public.email_programados for each row execute function public.email_so_no_portal();

-- a Caixa
create or replace function public.email_caixa(p_reg integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.email_rascunho_pode() then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(public.caixa_item('email-' || r.id, 'email', 'Revisar', 64, r.assunto, 'Rascunho de e-mail, falta confirmar o envio', '#/caixa/email/' || r.id, null, r.atualizado_em))
    from email_rascunhos r where r.registro = p_reg and r.estado = 'rascunho'), '[]'::jsonb);
exception when others then
  raise warning 'caixa: os rascunhos de e-mail falharam: %', sqlerrm;
  return '[]'::jsonb;
end $$;

-- a mesma da 3.1.0_6, com os rascunhos no fim
create or replace function public.caixa_minha()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); r jsonb := '[]'::jsonb; f text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_reg is not null then
    r := public.caixa_acessos(v_reg, public.papel_atual());
    foreach f in array array['tarefa', 'revisao_arquivo', 'evento', 'aacc', 'cofre', 'treinamento', 'patrimonio', 'reporte', 'recadastro'] loop r := r || public.caixa_fonte(f, v_reg); end loop;
    r := r || public.acomp_caixa(v_reg) || public.email_caixa(v_reg);
  end if;
  return jsonb_build_object('status', 'ok', 'itens', coalesce((select jsonb_agg(x order by (x ->> 'atrasado')::boolean desc, (x ->> 'peso')::integer desc, (x ->> 'vence_em')::timestamptz nulls last, (x ->> 'desde')::timestamptz nulls last, x ->> 'id') from jsonb_array_elements(r) x), '[]'::jsonb));
end $$;

revoke execute on function public.email_rascunho_json(public.email_rascunhos), public.email_caixa(integer) from public, anon, authenticated;
revoke execute on function public.email_rascunho_pode(), public.email_rascunho_salvar(jsonb), public.email_rascunhos_meus(uuid), public.email_rascunho_enviar(uuid, integer), public.email_rascunho_excluir(uuid) from public, anon;
grant execute on function public.email_rascunho_pode(), public.email_rascunho_salvar(jsonb), public.email_rascunhos_meus(uuid), public.email_rascunho_enviar(uuid, integer), public.email_rascunho_excluir(uuid) to authenticated;

insert into public.migracoes (id, descricao) values ('3.2.0_2_rascunho_de_email',
  'SOMA 3.2.0: o assistente deixa o rascunho de e-mail na Caixa de quem está no NRO_LEADERSHIP, e só a pessoa envia, no portal')
on conflict (id) do nothing;
