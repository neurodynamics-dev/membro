-- ============================================================
-- Esqueleto da 3.0.0: o que a produção tem e a cadeia de testes não
-- criava. Rode ANTES das migrações 3.0.0, num banco com a cadeia até a
-- 2.43.0 (a 2.19.2 inteira e, depois, 2.20.0 a 2.43.0).
-- Tudo inventado: nenhum dado real.
-- ============================================================
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- o Supabase dá acesso às tabelas e funções novas do esquema public a estes três
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
grant usage on schema public, auth to anon, authenticated, service_role;
grant select, insert, update, delete on portal_solicitacoes, acessos_concedidos, itens_de_acesso, perfis, membros, grupo_papeis to anon, authenticated;

-- o Auth, com as colunas que a 3.0 lê
alter table auth.users add column if not exists created_at timestamptz default now();
alter table auth.users add column if not exists last_sign_in_at timestamptz;
create table if not exists auth.oauth_clients (id uuid primary key, client_name text);
create table if not exists auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null, created_at timestamptz default now(), updated_at timestamptz default now(),
  refreshed_at timestamp, not_after timestamptz, aal text default 'aal1', user_agent text, ip inet, oauth_client_id uuid);

-- aplicadas/soma_v10: auditoria, atualizado_em, as políticas do pedido e do perfil
create table if not exists public.auditoria (id bigint generated always as identity primary key, tabela text, acao text, registro_id text, antes jsonb, depois jsonb, criado_em timestamptz default now());
create or replace function public.fn_auditoria() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into auditoria (tabela, acao, registro_id, antes, depois) values (tg_table_name, tg_op, coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id'), case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
alter table public.portal_solicitacoes add column if not exists atualizado_em timestamptz default now();
create or replace function public.fn_atualizado() returns trigger language plpgsql as $$ begin new.atualizado_em := now(); return new; end $$;
drop trigger if exists tg_upd_psol on public.portal_solicitacoes;
create trigger tg_upd_psol before update on public.portal_solicitacoes for each row execute function public.fn_atualizado();
drop trigger if exists tg_aud_psol on public.portal_solicitacoes;
create trigger tg_aud_psol after insert or update or delete on public.portal_solicitacoes for each row execute function public.fn_auditoria();
alter table public.portal_solicitacoes enable row level security;
drop policy if exists psol_select on public.portal_solicitacoes;
create policy psol_select on public.portal_solicitacoes for select to authenticated using (public.papel_atual() in ('admin','pessoal') or registro = public.portal_registro_atual());
drop policy if exists psol_gestao on public.portal_solicitacoes;
create policy psol_gestao on public.portal_solicitacoes for update to authenticated using (public.papel_atual() in ('admin','pessoal')) with check (public.papel_atual() in ('admin','pessoal'));
alter table public.itens_de_acesso enable row level security;
drop policy if exists itens_ler on public.itens_de_acesso;
create policy itens_ler on public.itens_de_acesso for select to authenticated using (true);
drop policy if exists itens_write on public.itens_de_acesso;
create policy itens_write on public.itens_de_acesso for all to authenticated using (public.papel_atual() in ('admin','pessoal')) with check (public.papel_atual() in ('admin','pessoal'));
drop policy if exists membros_gestao on public.membros;
create policy membros_gestao on public.membros for update to authenticated using (public.papel_atual() in ('admin','pessoal')) with check (public.papel_atual() in ('admin','pessoal'));

create table if not exists public.portal_agendas (registro integer primary key, feed_token uuid);

-- aplicadas/soma_v10_portal.sql: abrir pedido à antiga (a forma que as telas usam)
create or replace function public.portal_abrir_solicitacao(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_tipo text := coalesce(p->>'tipo',''); v_dados jsonb := coalesce(p->'dados','{}'::jsonb); v_titulo text; v_id uuid; v_num integer; v_prot text;
begin
  if v_reg is null then return jsonb_build_object('status','sem_vinculo'); end if;
  v_titulo := case v_tipo when 'acesso' then 'Acesso: ' || left(trim(v_dados->>'item'), 120) when 'afastamento' then 'Afastamento temporário' when 'desligamento' then 'Pedido de desligamento'
    when 'reuniao_1_1' then 'Reunião 1:1 com o gestor' when 'outro' then coalesce(nullif(left(trim(v_dados->>'titulo'),120),''), 'Solicitação geral') end;
  if v_titulo is null then return jsonb_build_object('status','invalido','campo','tipo'); end if;
  insert into portal_solicitacoes (registro, tipo, titulo, dados) values (v_reg, v_tipo, v_titulo, v_dados) returning id, numero into v_id, v_num;
  v_prot := 'SOL' || to_char((now() at time zone 'America/Sao_Paulo')::date,'YY') || '-' || lpad(v_num::text, 4, '0');
  update portal_solicitacoes set protocolo = v_prot where id = v_id;
  return jsonb_build_object('status','ok','protocolo',v_prot,'id',v_id);
end $$;
