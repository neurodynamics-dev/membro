-- ============================================================
-- A gente e os sistemas dos testes da 3.0.0. Tudo inventado.
-- Entra por \ir no começo de cada teste. Cada chamada roda como a API
-- roda: papel authenticated, com o JWT da conta.
--   4 Ana, admin          17 Carla, Depto. de Pessoal (pela conta)
--   501 Gil, gestor       511 Célia, membro comum (gestor: Gil)   512 Nilo, idem
--   521 Duda, dona dos sistemas, no grupo dono   522 Rui, no grupo dono
--   531 Otto, outra equipe                       541 Bia, segunda admin
-- ============================================================
\set ON_ERROR_STOP on
\set QUIET on
\pset pager off
set client_min_messages = notice;
create or replace function ok(cond boolean, txt text) returns void language plpgsql as $$
begin if cond then raise notice '  ok   %', txt; else raise exception 'FALHOU: %', txt; end if; end $$;
create or replace function uid(p_reg integer) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-' || lpad(p_reg::text, 12, '0'))::uuid $$;
create or replace function gid(p_nome text) returns integer language sql as $$ select id from grupos where nome = p_nome $$;
create or replace function iid(p_chave text) returns uuid language sql as $$ select id from itens_de_acesso where chave = p_chave $$;
-- quem é a sessão: p_con é o client_id de um conector; p_aal2, há quantos minutos foi a segunda etapa
create or replace function sessao_da_conta(p_conta uuid, p_con text default null, p_aal2 integer default null) returns void language plpgsql as $$
begin
  perform set_config('teste.uid', coalesce(p_conta::text, ''), false);
  perform set_config('request.jwt.claims', (jsonb_strip_nulls(jsonb_build_object('sub', p_conta, 'role', 'authenticated', 'client_id', p_con)) || case when p_aal2 is not null then
    jsonb_build_object('aal', 'aal2', 'amr', jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now() - make_interval(mins => p_aal2))::bigint))) else '{}'::jsonb end)::text, false);
end $$;
-- chama como a API: a função roda com o papel authenticated (ou anon)
create or replace function como(p_reg integer, p_sql text, p_con text default null, p_aal2 integer default null, p_papel text default 'authenticated') returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform sessao_da_conta(case when p_reg is not null then uid(p_reg) end, p_con, p_aal2);
  execute format('set local role %I', p_papel);
  begin execute 'select to_jsonb(x) from (select ' || p_sql || ') y(x)' into r; exception when others then reset role; r := jsonb_build_object('status', 'ERRO', 'codigo', sqlstate, 'erro', sqlerrm); end;
  reset role;
  perform sessao_da_conta(null);
  return r;
end $$;
-- escreve na tabela como a API: null se passou, a mensagem se não
create or replace function escreve(p_reg integer, p_sql text, p_con text default null) returns text language plpgsql as $$
declare v text; n integer;
begin
  perform sessao_da_conta(case when p_reg is not null then uid(p_reg) end, p_con);
  execute format('set local role %I', case when p_reg is null then 'anon' else 'authenticated' end);
  begin execute p_sql; get diagnostics n = row_count; v := case when n = 0 then 'nenhuma linha' end; exception when others then reset role; v := sqlerrm; end;
  reset role;
  perform sessao_da_conta(null);
  return v;
end $$;
create or replace function st(r jsonb) returns text language sql immutable as $$ select r ->> 'status' $$;
create or replace function proto(p_id text) returns text language sql as $$ select protocolo from portal_solicitacoes where id::text = p_id $$;

do $$
begin
  if exists (select 1 from membros where registro = 511) then return; end if;
  insert into membros (registro, nome, status, cargo, grupos, gestor_registro, email_nro, data_ingresso) values
    (501, 'Gil Moura', 'Ativo', 'Líder de pesquisa', '{Sinais}', 4, 'gil@nro.test', '2024-01-10'), (511, 'Célia Prado', 'Ativo', 'Pesquisadora', '{Sinais}', 501, 'celia@nro.test', '2026-01-10'),
    (512, 'Nilo Vaz', 'Ativo', 'Pesquisador', '{Sinais}', 501, 'nilo@nro.test', '2026-02-10'), (521, 'Duda Reis', 'Ativo', 'Engenheira', '{NRO_PROJECTS}', 4, 'duda@nro.test', '2024-01-10'),
    (522, 'Rui Alves', 'Ativo', 'Engenheiro', '{NRO_PROJECTS}', 521, 'rui@nro.test', '2024-01-10'), (531, 'Otto Lima', 'Ativo', 'Redator', '{Comunicação}', 42, 'otto@nro.test', '2025-01-10'), (541, 'Bia Nunes', 'Ativo', 'Diretora', '{}', 4, 'bia@nro.test', '2023-01-10'),
    (551, 'Ivo Serra', 'Ativo', 'Técnico', '{Comunicação}', 42, null, '2026-12-01');
  insert into auth.users (id, email, last_sign_in_at) select uid(registro), email_nro, now() from membros where registro in (501, 511, 512, 521, 522, 531, 541) on conflict do nothing;
  insert into perfis (id, email, papel, registro, nome) select uid(registro), email_nro, case when registro = 541 then 'admin' else 'leitura' end, registro, nome from membros where registro in (501, 511, 512, 521, 522, 531, 541) on conflict do nothing;
  insert into auth.users (id, email) values (uid(990), 'nova@fora.test'), (uid(991), 'outra@fora.test') on conflict do nothing;
  insert into perfis (id, email, papel) values (uid(990), 'nova@fora.test', 'leitura'), (uid(991), 'outra@fora.test', 'leitura') on conflict do nothing;
  insert into grupos (nome, prefixo) values ('Lista de teste', 'LDT');
  delete from agenda_ausencias;   -- os testes anteriores deixaram gente de férias
end $$;

do $$
declare r jsonb; g integer := (select id from grupos where nome = 'NRO_PROJECTS'); x text[];
begin
  if iid('forja') is not null then return; end if;
  foreach x slice 1 in array array[
    ['forja', 'Forja', 'interno', 'manual', '["Criar o usuário","Mandar o endereço"]'], ['cofrinho', 'Cofrinho', 'restrito', 'manual', '["Convidar a pessoa"]'], ['nave', 'Nave', 'critico', 'manual', '["Instalar a chave"]'],
    ['mural', 'Mural', 'aberto', 'link', '[]'], ['repo', 'Repo', 'interno', 'github', '["Convidar no GitHub"]']] loop
    r := como(17, format('sistema_salvar(%L)', jsonb_build_object('nome', x[2], 'chave', x[1], 'sensibilidade', x[3], 'provisao', x[4], 'tarefas', x[5]::jsonb, 'dono_registro', 521, 'dono_grupo_id', g, 'prazo_padrao_dias', 30, 'prazo_maximo_dias', 90)));
    perform ok(st(r) = 'ok', 'o Pessoal cria o sistema ' || x[2] || coalesce(' ' || (r ->> 'erro'), ''));
  end loop;
  r := como(17, format('sistema_salvar(%L)', jsonb_build_object('nome', 'Lista', 'chave', 'lista', 'sensibilidade', 'aberto', 'provisao', 'grupo', 'provisao_grupo_id', gid('Lista de teste'), 'dono_registro', 521, 'dono_grupo_id', g)));
  perform ok(st(r) = 'ok', 'e a Lista, que é um grupo');
  r := como(17, format('sistema_salvar(%L)', jsonb_build_object('nome', 'Repo A', 'chave', 'repo-a', 'pai_id', 'repo', 'sensibilidade', 'interno', 'provisao', 'github', 'dono_registro', 521, 'dono_grupo_id', g)));
  perform ok(st(r) = 'ok', 'e um repositório dentro do Repo');
end $$;
