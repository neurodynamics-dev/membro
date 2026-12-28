-- ============================================================
-- SOMA 3.1.0 (4 de 6): REGRAS DOS GRUPOS
--
-- Um grupo pode ter uma regra que põe gente nele:
--   todos          toda a equipe, e quem entrar
--   novos          só quem entrar daqui em diante
--   gestores       quem tem pelo menos um liderado
--   cargo          quem tem um dos cargos escolhidos
--   departamento   quem é de um dos departamentos escolhidos
--
--   . A regra só inclui quem ainda não está no grupo por nenhum caminho, e
--     só retira quem ela mesma incluiu.
--   . Quem for retirado à mão não volta: fica como exceção da regra.
--   . Só o Depto. de Pessoal e admin mudam regra, com prévia de quem entra
--     e sai. Grupo que dá papel de admin ou de Pessoal não aceita regra.
--
-- Já liga duas: NRO_GERAL com toda a equipe, e o grupo novo NRO_GESTORES.
-- Pré-requisito: 3.1.0_3. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.reunioes_rotina()') is null then raise exception using message = 'Falta aplicar a db/3.1.0_3_reunioes_gerais.sql antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

alter table public.grupos add column if not exists regra jsonb;
create table if not exists public.grupo_regra_pessoas (
  grupo_id integer not null references public.grupos(id) on delete cascade,
  registro integer not null references public.membros(registro) on delete cascade,
  em       timestamptz not null default now(),
  primary key (grupo_id, registro)
);
comment on table public.grupo_regra_pessoas is 'Quem entrou no grupo pela regra (3.1.0). Linha sem o grupo na ficha = retirado à mão: a regra não inclui de novo.';
alter table public.grupo_regra_pessoas enable row level security;
revoke all on public.grupo_regra_pessoas from public, anon, authenticated;

-- "Pesquisa & Desenvolvimento" e "Pesquisa e Desenvolvimento" são o mesmo
create or replace function public.regra_norm(p text)
returns text language sql stable set search_path = public as $$ select public.texto_norm(replace(coalesce(p, ''), '&', 'e')) $$;
-- a regra em ordem, ou null se não serve
create or replace function public.grupo_regra_limpar(p jsonb)
returns jsonb language sql stable set search_path = public as $$
  select case when p ->> 'tipo' in ('todos', 'gestores') then jsonb_build_object('tipo', p ->> 'tipo', 'sai', coalesce((p ->> 'sai')::boolean, true))
              when p ->> 'tipo' = 'novos' then '{"tipo":"novos","sai":false}'::jsonb
              when p ->> 'tipo' in ('cargo', 'departamento') and jsonb_typeof(p -> 'valores') = 'array' and jsonb_array_length(p -> 'valores') between 1 and 40
                then jsonb_build_object('tipo', p ->> 'tipo', 'sai', coalesce((p ->> 'sai')::boolean, true), 'valores', (select jsonb_agg(left(btrim(x), 120)) from jsonb_array_elements_text(p -> 'valores') x where btrim(x) <> '')) end $$;
create or replace function public.grupo_regra_vale(p_regra jsonb, m public.membros)
returns boolean language sql stable security definer set search_path = public as $$
  select public.membro_na_equipe(m.status) and case p_regra ->> 'tipo'
    when 'todos' then true
    when 'gestores' then public.eh_gestor(m.registro)
    when 'cargo' then exists (select 1 from jsonb_array_elements_text(p_regra -> 'valores') x where public.regra_norm(x) = public.regra_norm(m.cargo))
    when 'departamento' then exists (select 1 from jsonb_array_elements_text(p_regra -> 'valores') x where public.regra_norm(x) = public.regra_norm(m.departamento))
    else false end $$;
create or replace function public.grupo_regra_efeito(g public.grupos, p_regra jsonb, p_regs integer[] default null)
returns table (registro integer, entra boolean) language sql stable security definer set search_path = public as $$
  select m.registro, true from membros m where (p_regs is null or m.registro = any(p_regs)) and public.grupo_regra_vale(p_regra, m) and not public.esta_no_grupo(g.id, m.registro)
     and not exists (select 1 from grupo_regra_pessoas x where x.grupo_id = g.id and x.registro = m.registro)
  union all
  select m.registro, false from grupo_regra_pessoas x join membros m on m.registro = x.registro where x.grupo_id = g.id and (p_regs is null or m.registro = any(p_regs))
     and coalesce((p_regra ->> 'sai')::boolean, true) and public.membro_na_equipe(m.status) and not public.grupo_regra_vale(p_regra, m) and m.grupos @> array[g.nome] $$;

create or replace function public.grupo_regra_incluir(g public.grupos, p_reg integer)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  insert into grupo_regra_pessoas (grupo_id, registro) values (g.id, p_reg) on conflict do nothing;
  update membros set grupos = array_append(coalesce(grupos, '{}'), g.nome) where registro = p_reg and not coalesce(grupos, '{}') @> array[g.nome];
  if not found then return; end if;
  insert into ocorrencias (registro, tipo, descricao, data, responsavel) values (p_reg, 'Adição a grupo', g.nome, public.acomp_hoje(), 'Regra do grupo');
  perform public.registrar_ato('grupo', 'incluiu', format('%s em %s: regra do grupo', public.membro_nome(p_reg), g.nome), p_reg, g.item_id, null, jsonb_build_object('grupo_id', g.id, 'regra', g.regra));
end $$;
create or replace function public.grupo_regra_aplicar(p_grupo integer default null, p_regs integer[] default null)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare g grupos; e record; n integer := 0;
begin
  for g in select * from grupos where ativo and regra is not null and (p_grupo is null or id = p_grupo) order by id loop
    for e in select * from public.grupo_regra_efeito(g, g.regra, p_regs) loop
      if e.entra then perform public.grupo_regra_incluir(g, e.registro);
      else
        delete from grupo_regra_pessoas where grupo_id = g.id and registro = e.registro;
        update membros set grupos = array_remove(grupos, g.nome) where registro = e.registro;
        insert into ocorrencias (registro, tipo, descricao, data, responsavel) values (e.registro, 'Remoção de grupo', g.nome, public.acomp_hoje(), 'Regra do grupo');
        perform public.registrar_ato('grupo', 'retirou', format('%s de %s: a regra do grupo não vale mais', public.membro_nome(e.registro), g.nome), e.registro, g.item_id, null, jsonb_build_object('grupo_id', g.id));
      end if;
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

-- na hora: quem entrou na equipe, mudou de cargo, de departamento ou de gestor
create or replace function public.membro_regras()
returns trigger language plpgsql security definer set search_path = public as $$
declare g grupos; v_regs integer[];
begin
  if tg_op = 'UPDATE' and (new.status, new.cargo, new.departamento, new.gestor_registro) is not distinct from (old.status, old.cargo, old.departamento, old.gestor_registro) then return null; end if;
  if public.membro_na_equipe(new.status) and (tg_op = 'INSERT' or not public.membro_na_equipe(old.status)) then
    for g in select * from grupos where ativo and regra ->> 'tipo' = 'novos' loop
      if not public.esta_no_grupo(g.id, new.registro) then perform public.grupo_regra_incluir(g, new.registro); end if; end loop;
  end if;
  v_regs := array_remove(array[new.registro, new.gestor_registro, case when tg_op = 'UPDATE' then old.gestor_registro end], null);
  perform public.grupo_regra_aplicar(null, v_regs);
  return null;
end $$;
drop trigger if exists zz_membro_regras on public.membros;
create trigger zz_membro_regras after insert or update of status, cargo, departamento, gestor_registro on public.membros for each row execute function public.membro_regras();

create or replace function public.grupo_regra_texto(p jsonb)
returns text language sql stable set search_path = public as $$
  select case p ->> 'tipo' when 'todos' then 'Toda a equipe' when 'novos' then 'Quem entrar na equipe' when 'gestores' then 'Quem tem pelo menos um liderado'
    when 'cargo' then 'Cargo: ' || (select string_agg(x, ', ') from jsonb_array_elements_text(p -> 'valores') x) when 'departamento' then 'Departamento: ' || (select string_agg(x, ', ') from jsonb_array_elements_text(p -> 'valores') x) end $$;
create or replace function public.grupo_regra_pode(p_grupo integer)
returns boolean language sql stable security definer set search_path = public as $$ select not exists (select 1 from grupo_papeis where grupo_id in (select public.grupo_ancestrais(p_grupo)) and papel in ('admin', 'pessoal')) $$;

create or replace function public.grupo_regra(p_grupo integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); g grupos; v_c boolean := public.eh_cuidador();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into g from grupos where id = p_grupo; if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'regra', g.regra, 'texto', public.grupo_regra_texto(g.regra), 'pode', v_c and public.ato_humano(), 'aceita', public.grupo_regra_pode(g.id)) || case when v_c then jsonb_build_object(
    'pela_regra', (select count(*) from grupo_regra_pessoas x join membros m on m.registro = x.registro where x.grupo_id = g.id and m.grupos @> array[g.nome]),
    'fora', public.pessoas_json(array(select x.registro from grupo_regra_pessoas x join membros m on m.registro = x.registro where x.grupo_id = g.id and public.membro_na_equipe(m.status) and not coalesce(m.grupos, '{}') @> array[g.nome])),
    -- uma grafia por cargo e por departamento
    'cargos', (select coalesce(jsonb_agg(z.c order by z.c), '[]'::jsonb) from (select min(btrim(cargo)) as c from membros where public.membro_na_equipe(status) and nullif(btrim(cargo), '') is not null group by public.regra_norm(cargo)) z),
    'departamentos', (select coalesce(jsonb_agg(z.c order by z.c), '[]'::jsonb) from (select min(btrim(departamento)) as c from membros where public.membro_na_equipe(status) and nullif(btrim(departamento), '') is not null group by public.regra_norm(departamento)) z)) else '{}'::jsonb end;
end $$;

-- p: {grupo_id, regra, salvar, incluir_de_novo: registro}. Sem salvar, é a prévia.
create or replace function public.grupo_regra_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); g grupos; v_r jsonb; v_e integer[]; v_s integer[]; n integer := 0; v_um integer := nullif(p ->> 'incluir_de_novo', '')::integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into g from grupos where id::text = p ->> 'grupo_id' and ativo for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if v_um is not null then
    delete from grupo_regra_pessoas where grupo_id = g.id and registro = v_um; return jsonb_build_object('status', 'ok', 'mudaram', public.grupo_regra_aplicar(g.id, array[v_um])); end if;
  if jsonb_typeof(p -> 'regra') = 'object' then
    if not public.grupo_regra_pode(g.id) then return jsonb_build_object('status', 'invalido', 'campo', 'regra', 'motivo', 'Este grupo dá acesso de administração. A inclusão é de pessoa a pessoa.'); end if;
    v_r := public.grupo_regra_limpar(p -> 'regra');
    if v_r is null or v_r ? 'valores' and v_r -> 'valores' = 'null'::jsonb then return jsonb_build_object('status', 'invalido', 'campo', 'regra', 'motivo', 'Escolha pelo menos uma opção.'); end if;
  end if;
  if v_r is not null then
    v_e := array(select registro from public.grupo_regra_efeito(g, v_r) where entra); v_s := array(select registro from public.grupo_regra_efeito(g, v_r) where not entra); end if;
  if not coalesce((p ->> 'salvar')::boolean, false) then return jsonb_build_object('status', 'ok', 'previa', true, 'texto', public.grupo_regra_texto(v_r), 'entram', public.pessoas_json(coalesce(v_e, '{}')), 'saem', public.pessoas_json(coalesce(v_s, '{}'))); end if;
  update grupos set regra = v_r where id = g.id;
  -- desligar a regra não tira ninguém
  if v_r is null then delete from grupo_regra_pessoas where grupo_id = g.id; else n := public.grupo_regra_aplicar(g.id); end if;
  perform public.registrar_ato('grupo', 'mudou', format('Regra de %s: %s', g.nome, coalesce(public.grupo_regra_texto(v_r), 'nenhuma')), null, g.item_id, null, jsonb_build_object('grupo_id', g.id, 'antes', g.regra, 'depois', v_r));
  return jsonb_build_object('status', 'ok', 'mudaram', n);
end $$;

-- ---------- as duas regras de começo ----------
do $$
declare v integer;
begin
  if exists (select 1 from public.migracoes where id = '3.1.0_4_grupos_regras') then return; end if;
  if public.grupo_por_nome('NRO_GERAL') is null then
    insert into grupos (nome, prefixo, quadro, descricao, entrada) values ('NRO_GERAL', (select x from unnest(array['GERAL', 'GERA', 'GER1', 'GER2']) x where not exists (select 1 from grupos where prefixo = x) limit 1), false, 'Toda a equipe', 'fechada'); end if;
  if public.grupo_por_nome('NRO_GESTORES') is null then
    insert into grupos (nome, prefixo, quadro, descricao, entrada) values ('NRO_GESTORES', (select x from unnest(array['GEST', 'GESTO', 'GES1', 'GES2']) x where not exists (select 1 from grupos where prefixo = x) limit 1), false, 'Quem tem pelo menos um liderado', 'fechada'); end if;
  update grupos set regra = '{"tipo":"todos","sai":true}' where id = public.grupo_por_nome('NRO_GERAL') and regra is null;
  update grupos set regra = '{"tipo":"gestores","sai":true}' where id = public.grupo_por_nome('NRO_GESTORES') and regra is null;
  v := public.grupo_regra_aplicar();
end $$;

do $$ declare n text; begin
  for n in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'grupo\_regra%' or p.proname in ('membro_regras', 'regra_norm')) loop execute format('revoke all on function %s from public, anon, authenticated', n); end loop;
  grant execute on function public.grupo_regra(integer), public.grupo_regra_salvar(jsonb) to authenticated;
end $$;
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values ('3.1.0_4_grupos_regras',
  'SOMA 3.1.0: regras dos grupos (toda a equipe, quem entrar, gestores, cargo, departamento), com prévia e exceção; NRO_GERAL e NRO_GESTORES')
on conflict (id) do nothing;
