-- ============================================================
-- SOMA 3.0.0 (6 de 8): AS CONTAS, OS AGENTES E O REGISTRO
--
--   . CONTA BLOQUEADA: admin e Pessoal fecham uma conta na hora, com
--     motivo. Fechada, ela não lê nem escreve nada: as três perguntas que
--     o banco inteiro faz (conta_ativa, portal_registro_atual e
--     papeis_atuais) passam a responder "não". Ninguém bloqueia a si, nem
--     o último admin.
--   . CONVITE: a conta nova já nasce ligada à ficha certa. O endereço leva
--     um código que vale uma vez e tem prazo; o banco guarda só o resumo
--     (sha256) dele, nunca o código.
--   . CONTA SEM FICHA: a pessoa diz quem é, e o Pessoal liga ou recusa.
--   . SESSÕES: cada pessoa vê e encerra as suas.
--   . AGENTES: todo conector de IA tem uma pessoa que responde por ele.
--     Suspender corta na hora. O dono corta o dele; quem cuida corta o
--     conector inteiro.
--   . REGISTRO: o que aconteceu, com quem e por quem, num lugar só.
--
-- As tabelas de sessão são do Supabase (esquema auth). Quando alguma não
-- existe, a parte dela responde vazio, e o resto funciona.
--
-- Pré-requisito: 3.0.0_5. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regclass('public.jornada_passos') is null then raise exception using message = 'Falta aplicar a db/3.0.0_5_pessoas.sql antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

-- ============================================================
-- 1. AS TABELAS
-- ============================================================
create table if not exists public.contas_bloqueadas (
  conta  uuid primary key,          -- o id da conta (perfis.id)
  motivo text not null,
  em     timestamptz not null default now(),
  por    integer references public.membros(registro) on delete set null
);
create table if not exists public.convites_conta (
  id           uuid primary key default gen_random_uuid(),
  registro     integer not null references public.membros(registro) on delete cascade,
  email        text not null,
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),   -- só o resumo: quem lê a tabela não entra
  criado_por   integer references public.membros(registro) on delete set null,
  criado_em    timestamptz not null default now(),
  vence_em     timestamptz not null,
  usado_em     timestamptz,
  usado_por    uuid,
  cancelado_em timestamptz
);
create unique index if not exists convites_um_aberto on public.convites_conta (registro) where usado_em is null and cancelado_em is null;
create table if not exists public.contas_pedidos (
  conta        uuid primary key,
  nome         text not null,
  mensagem     text,
  pediu_em     timestamptz not null default now(),
  recusado_em  timestamptz,
  recusado_por integer references public.membros(registro) on delete set null,
  motivo       text
);
create table if not exists public.agentes_ia (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  dono        integer references public.membros(registro) on delete set null,
  para_que    text not null,
  escopos     text[] not null default '{}',
  conector_id text,                 -- o client_id do conector (OAuth da 2.43.0)
  conector    text,
  situacao    text not null default 'ativo' check (situacao in ('ativo', 'suspenso', 'revogado')),
  -- quem cuida cortou: o conector para para todo mundo, e só quem cuida religa
  corte_geral boolean not null default false,
  motivo      text,
  vence_em    timestamptz not null,
  criado_por  integer references public.membros(registro) on delete set null,
  criado_em   timestamptz not null default now(),
  mudou_em    timestamptz not null default now()
);
create unique index if not exists agentes_um_por_pessoa on public.agentes_ia (conector_id, dono) where situacao <> 'revogado' and conector_id is not null;
create index if not exists agentes_conector on public.agentes_ia (conector_id) where conector_id is not null;
create index if not exists registro_eventos_autor on public.registro_eventos (autor, criado_em desc);

-- ============================================================
-- 2. AS TRÊS PERGUNTAS, COM A CONTA BLOQUEADA E O AGENTE CORTADO
-- ============================================================
-- O conector desta sessão foi cortado? Pelo dono (vale para a conta dele)
-- ou por quem cuida (vale para todas).
create or replace function public.conector_cortado()
returns boolean language sql stable security definer set search_path = public as $$
  select public.conector_atual() is not null and exists (
    select 1 from agentes_ia a where a.conector_id = public.conector_atual()
       and (a.corte_geral or (a.dono = (select registro from perfis where id = auth.uid())
              and (a.situacao <> 'ativo' or a.vence_em < now())
              and not exists (select 1 from agentes_ia b where b.conector_id = a.conector_id and b.dono = a.dono and b.situacao = 'ativo' and b.vence_em >= now()))))
$$;
create or replace function public.conta_impedida(p_conta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from contas_bloqueadas where conta = p_conta) or (p_conta = auth.uid() and public.conector_cortado())
$$;
-- A mesma de antes (2.18.0, 2.19.0 e 2.19.1), com mais uma linha.
create or replace function public.conta_ativa()
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from perfis p join membros m on m.registro = p.registro
     where p.id = auth.uid() and public.status_bloqueado(m.status))
  and not public.conta_quiosque()
  and not public.conta_externa()
  and not public.conta_impedida(auth.uid());
$$;
create or replace function public.portal_registro_atual()
returns integer language sql stable security definer set search_path = public as $$
  select p.registro
    from perfis p left join membros m on m.registro = p.registro
   where p.id = auth.uid() and not public.status_bloqueado(m.status) and not public.conta_impedida(p.id);
$$;
create or replace function public.papeis_atuais()
returns text[] language plpgsql stable security definer set search_path = public as $$
declare v_papel text; v_reg integer; v text[] := '{}'; v_gs integer[];
begin
  if public.conta_externa() or public.conta_impedida(auth.uid()) then return '{}'; end if;
  select p.papel, p.registro into v_papel, v_reg
    from perfis p left join membros m on m.registro = p.registro
   where p.id = auth.uid() and not public.status_bloqueado(m.status);
  if not found then return '{}'; end if;
  if v_papel in ('admin','pessoal','selecao') then v := array[v_papel]; end if;
  if v_reg is not null then
    v_gs := public.grupos_de(v_reg);   -- uma vez, fora da consulta
    v := v || array(select gp.papel from grupo_papeis gp join grupos g on g.id = gp.grupo_id and g.ativo
                     where gp.grupo_id = any(v_gs));
  end if;
  v := v || 'leitura'::text;
  return array(select o.p from unnest(array['admin','pessoal','lideranca','selecao','leitura']) with ordinality o(p, n)
                where o.p = any(v) order by o.n);
end $$;

-- Papel e ligação com a ficha são de gente: conector não promove ninguém.
create or replace function public.so_gente()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.conector_atual() is not null then raise exception using errcode = '42501', message = 'so_no_portal: um conector não muda contas nem papéis.'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists so_gente on public.perfis;
create trigger so_gente before update or delete on public.perfis for each row execute function public.so_gente();
drop trigger if exists so_gente on public.grupo_papeis;
create trigger so_gente before insert or update or delete on public.grupo_papeis for each row execute function public.so_gente();

-- ============================================================
-- 3. PEÇAS
-- ============================================================
-- Os papéis de uma conta, do maior ao menor, e de onde vem cada um.
create or replace function public.conta_papeis(p_conta uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('papel', x.papel, 'via', x.via) order by array_position(array['admin','pessoal','lideranca','selecao','leitura'], x.papel)), '[]'::jsonb)
    from (select distinct on (y.papel) y.papel, y.via from (
        select p.papel, 'conta' as via, 0 as o from perfis p where p.id = p_conta and p.papel in ('admin', 'pessoal', 'selecao')
        union all select gp.papel, g.nome, 1 from perfis p join grupo_papeis gp on gp.grupo_id = any(public.grupos_de(p.registro)) join grupos g on g.id = gp.grupo_id and g.ativo where p.id = p_conta and p.registro is not null
        union all select 'leitura', null, 2) y order by y.papel, y.o, y.via) x
$$;
create or replace function public.conta_fechada(p_conta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from contas_bloqueadas where conta = p_conta)
      or exists (select 1 from perfis p join membros m on m.registro = p.registro where p.id = p_conta and public.status_bloqueado(m.status))
$$;
-- Tirar esta conta deixaria a equipe sem admin? Só contam as contas de
-- gente da equipe: é a elas que os pedidos críticos chegam.
create or replace function public.admin_unico(p_conta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = p_conta and papel = 'admin')
     and not exists (select 1 from perfis p join membros m on m.registro = p.registro where p.papel = 'admin' and p.id <> p_conta and public.membro_na_equipe(m.status)
                       and not exists (select 1 from contas_bloqueadas b where b.conta = p.id))
$$;

-- O que o Supabase sabe: quem entrou, quando, de onde. Lido por
-- to_jsonb, para uma coluna que falte virar vazio em vez de erro.
create or replace function public.sessoes_de(p_conta uuid default null)
returns table (id uuid, conta uuid, criada_em timestamptz, vista_em timestamptz, aal text, agente text, ip text, conector_id text)
language plpgsql stable security definer set search_path = public as $$
begin
  if to_regclass('auth.sessions') is null then return; end if;
  return query execute $q$
    select s.id, s.user_id, s.created_at, coalesce((j ->> 'refreshed_at')::timestamp at time zone 'UTC', (j ->> 'updated_at')::timestamptz, s.created_at), j ->> 'aal', j ->> 'user_agent', split_part(j ->> 'ip', '/', 1), nullif(j ->> 'oauth_client_id', '')
      from auth.sessions s, lateral (select to_jsonb(s) as j) x
     where ($1 is null or s.user_id = $1) and coalesce((j ->> 'not_after')::timestamptz, 'infinity') > now() $q$ using p_conta;
exception when undefined_table or undefined_column or insufficient_privilege then return;
end $$;
create or replace function public.conta_auth(p_conta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare j jsonb;
begin
  execute 'select to_jsonb(u) from auth.users u where u.id = $1' into j using p_conta;
  return jsonb_build_object('email', j ->> 'email', 'criada_em', j ->> 'created_at', 'ultima_entrada', j ->> 'last_sign_in_at');
exception when others then return '{}'::jsonb;
end $$;
create or replace function public.sessoes_apagar(p_conta uuid)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare n integer := 0;
begin
  if to_regclass('auth.sessions') is null then return 0; end if;
  execute 'delete from auth.sessions where user_id = $1' using p_conta;
  get diagnostics n = row_count;
  return n;
exception when insufficient_privilege then   -- a conta já não chama nada; a saída e o bloqueio não podem parar por isto
  raise warning 'sessoes_apagar: o banco não pode apagar em auth.sessions';
  return null;
end $$;
-- Quem saiu: nada continua aberto em nome dela.
create or replace function public.conta_desligar(p_reg integer)
returns void language plpgsql volatile security definer set search_path = public as $$
declare c uuid;
begin
  for c in select id from perfis where registro = p_reg loop perform public.sessoes_apagar(c); end loop;
  if to_regclass('public.push_inscricoes') is not null then delete from push_inscricoes where registro = p_reg; end if;
  if to_regclass('public.portal_agendas') is not null then execute 'update public.portal_agendas set feed_token = null where registro = $1 and feed_token is not null' using p_reg; end if;
  update agentes_ia set situacao = 'suspenso', motivo = 'Quem respondia por ele saiu da equipe', mudou_em = now() where dono = p_reg and situacao = 'ativo';
  update convites_conta set cancelado_em = now() where registro = p_reg and usado_em is null and cancelado_em is null;
end $$;

create or replace function public.aparelho_nome(p_ua text)
returns text language sql immutable as $$
  select case when nullif(p_ua, '') is null then 'Aparelho sem nome' else
    case when p_ua ~* 'edg/' then 'Edge' when p_ua ~* 'firefox|fxios' then 'Firefox' when p_ua ~* 'chrome|crios' then 'Chrome' when p_ua ~* 'safari' then 'Safari' else 'Navegador' end ||
    case when p_ua ~* 'iphone' then ' no iPhone' when p_ua ~* 'ipad' then ' no iPad' when p_ua ~* 'android' then ' no Android' when p_ua ~* 'windows' then ' no Windows' when p_ua ~* 'mac os' then ' no Mac' when p_ua ~* 'linux' then ' no Linux' else '' end end
$$;
create or replace function public.conector_nome(p_id text)
returns text language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  if p_id is null then return null; end if;
  begin execute 'select c.client_name from auth.oauth_clients c where c.id::text = $1 or to_jsonb(c) ->> ''client_id'' = $1 limit 1' into v using p_id; exception when others then v := null; end;
  return left(coalesce(nullif(btrim(v), ''), (select conector from agentes_ia where conector_id = p_id and conector is not null limit 1), 'Conector sem nome'), 60);
end $$;

-- ============================================================
-- 4. AS CONTAS
-- ============================================================
create or replace function public.contas_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  return jsonb_build_object('status', 'ok', 'contas', coalesce((
    with ses as materialized (select conta, count(*) as n from public.sessoes_de() group by conta)
    select jsonb_agg(jsonb_build_object('conta', p.id, 'email', p.email, 'nome', coalesce(m.nome, p.nome), 'papel', pp.l -> 0 ->> 'papel', 'papeis', pp.l, 'pessoa', public.pessoa_json(p.registro),
             'ultima_entrada', public.conta_auth(p.id) -> 'ultima_entrada', 'bloqueada', b.conta is not null or public.status_bloqueado(m.status) and p.registro is not null,
             'bloqueio', case when b.conta is not null then jsonb_build_object('motivo', b.motivo, 'em', b.em, 'por', public.pessoa_json(b.por))
                              when p.registro is not null and public.status_bloqueado(m.status) then jsonb_build_object('motivo', 'Fora da equipe: ' || m.status, 'em', null, 'por', null) end,
             'sessoes', coalesce(ses.n, 0)) order by coalesce(m.nome, p.nome, p.email))
      from perfis p left join membros m on m.registro = p.registro left join contas_bloqueadas b on b.conta = p.id left join ses on ses.conta = p.id, lateral (select public.conta_papeis(p.id) as l) pp
     where not exists (select 1 from quiosque_conta q where q.user_id = p.id) and not exists (select 1 from labbio_gestores g where g.user_id = p.id)), '[]'::jsonb));
end $$;

-- As duas perguntas de quem mexe na conta de outra pessoa.
create or replace function public.conta_mexer(p_conta text, p_motivo text)
returns text language plpgsql stable security definer set search_path = public as $$
declare pf perfis;
begin
  if not public.eh_cuidador() then return 'sem_permissao'; end if;
  select * into pf from perfis where id::text = p_conta;
  if not found then return 'nao_encontrado'; end if;
  if pf.id = auth.uid() then return 'proprio'; end if;
  if (pf.papel = 'admin' or public.conta_papeis(pf.id) -> 0 ->> 'papel' = 'admin') and public.papel_atual() <> 'admin' then return 'sem_permissao'; end if;
  if length(btrim(coalesce(p_motivo, ''))) < 3 then return 'invalido'; end if;
  return null;
end $$;
create or replace function public.conta_bloquear(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); v_m text; pf perfis; v_fecha boolean := coalesce((p ->> 'bloquear')::boolean, true); v_motivo text := btrim(p ->> 'motivo'); n integer := 0;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  perform pg_advisory_xact_lock(hashtext('conta_bloquear'));   -- dois admins não se bloqueiam ao mesmo tempo
  v_m := public.conta_mexer(p ->> 'conta', v_motivo);
  if v_m is not null then return jsonb_strip_nulls(jsonb_build_object('status', v_m, 'campo', case when v_m = 'invalido' then 'motivo' end)); end if;
  select * into pf from perfis where id::text = p ->> 'conta';
  if v_fecha then
    if public.admin_unico(pf.id) then return jsonb_build_object('status', 'ultimo_admin'); end if;
    insert into contas_bloqueadas (conta, motivo, por) values (pf.id, left(v_motivo, 500), public.portal_registro_atual()) on conflict (conta) do update set motivo = excluded.motivo, em = now(), por = excluded.por;
    n := public.sessoes_apagar(pf.id);
  else
    if pf.registro is not null and exists (select 1 from membros where registro = pf.registro and public.status_bloqueado(status)) then
      return jsonb_build_object('status', 'invalido', 'campo', 'conta', 'motivo', 'A ficha diz que a pessoa está fora da equipe: mude a situação na ficha.'); end if;
    delete from contas_bloqueadas where conta = pf.id;
    update contas_pedidos set recusado_em = null, recusado_por = null, motivo = null where conta = pf.id;
  end if;
  perform public.registrar_ato('conta', case when v_fecha then 'bloqueou' else 'desbloqueou' end, format('%s: %s', coalesce(public.membro_nome(pf.registro), pf.nome, pf.email), v_motivo), pf.registro, null, null, jsonb_build_object('conta', pf.id, 'sessoes', n));
  return jsonb_build_object('status', 'ok', 'bloqueada', v_fecha);
end $$;
create or replace function public.conta_sessoes_encerrar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_m text; pf perfis; n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_m := public.conta_mexer(p ->> 'conta', p ->> 'motivo');
  if v_m is not null then return jsonb_strip_nulls(jsonb_build_object('status', v_m, 'campo', case when v_m = 'invalido' then 'motivo' end)); end if;
  select * into pf from perfis where id::text = p ->> 'conta';
  n := public.sessoes_apagar(pf.id);
  if n is null then return jsonb_build_object('status', 'indisponivel', 'motivo', 'O SOMA não consegue encerrar sessões aqui. Bloqueie a conta: isso corta tudo na hora.'); end if;
  perform public.registrar_ato('conta', 'encerrou_sessoes', format('%s: %s', coalesce(public.membro_nome(pf.registro), pf.nome, pf.email), btrim(p ->> 'motivo')), pf.registro, null, null, jsonb_build_object('conta', pf.id, 'sessoes', n));
  return jsonb_build_object('status', 'ok', 'encerradas', n);
end $$;

-- ============================================================
-- 5. O CONVITE
-- ============================================================
create or replace function public.convite_resumo(p_token text)
returns text language sql immutable set search_path = public as $$ select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') $$;
create or replace function public.convite_situacao(c public.convites_conta)
returns text language sql stable set search_path = public as $$
  select case when c.usado_em is not null then 'usado' when c.cancelado_em is not null then 'cancelado' when c.vence_em < now() then 'vencido' else 'aberto' end
$$;
create or replace function public.convite_criar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); v_reg integer := nullif(p ->> 'registro', '')::integer; v_email text := lower(btrim(coalesce(p ->> 'email', ''))); v_token text; c convites_conta; cfg seguranca_config;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if not exists (select 1 from membros where registro = v_reg and public.membro_na_equipe(status)) then return jsonb_build_object('status', 'invalido', 'campo', 'registro'); end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then return jsonb_build_object('status', 'invalido', 'campo', 'email'); end if;
  if exists (select 1 from perfis where registro = v_reg) or exists (select 1 from perfis where lower(email) = v_email and registro is not null) then return jsonb_build_object('status', 'ja_vinculada'); end if;
  select * into cfg from seguranca_config;
  perform pg_advisory_xact_lock(hashtext('convite_criar'), v_reg);
  update convites_conta set cancelado_em = now() where registro = v_reg and usado_em is null and cancelado_em is null;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into convites_conta (registro, email, token_hash, criado_por, vence_em) values (v_reg, v_email, public.convite_resumo(v_token), public.portal_registro_atual(), now() + make_interval(hours => cfg.convite_horas)) returning * into c;
  perform public.registrar_ato('conta', 'convidou', 'Convite para ' || public.membro_nome(v_reg), v_reg, null, null, jsonb_build_object('convite_id', c.id, 'vence_em', c.vence_em));
  return jsonb_build_object('status', 'ok', 'id', c.id, 'link', cfg.convite_base || '#convite=' || v_token, 'vence_em', c.vence_em);
end $$;
create or replace function public.convites_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  return jsonb_build_object('status', 'ok', 'convites', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'pessoa', public.pessoa_json(c.registro), 'email', c.email, 'criado_por', public.pessoa_json(c.criado_por), 'criado_em', c.criado_em,
    'vence_em', c.vence_em, 'situacao', public.convite_situacao(c)) order by c.criado_em desc) from (select * from convites_conta order by criado_em desc limit 200) c), '[]'::jsonb));
end $$;
create or replace function public.convite_cancelar(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); c convites_conta;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into c from convites_conta where id = p_id for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if public.convite_situacao(c) <> 'aberto' then return jsonb_build_object('status', 'encerrado'); end if;
  update convites_conta set cancelado_em = now() where id = c.id;
  perform public.registrar_ato('conta', 'cancelou_convite', 'Convite para ' || public.membro_nome(c.registro) || ' cancelado', c.registro);
  return jsonb_build_object('status', 'ok');
end $$;
-- Sem login: só o bastante para a pessoa saber que o convite é dela.
create or replace function public.convite_ler(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c convites_conta; v text;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status', 'invalido'); end if;
  select * into c from convites_conta where token_hash = public.convite_resumo(p_token);
  if not found then return jsonb_build_object('status', 'invalido'); end if;
  v := public.convite_situacao(c);
  if v <> 'aberto' then return jsonb_build_object('status', v); end if;
  return jsonb_build_object('status', 'ok', 'nome', public.membro_nome(c.registro), 'email', left(c.email, 1) || '***@' || split_part(c.email, '@', 2), 'vence_em', c.vence_em);
end $$;
create or replace function public.convite_aceitar(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c convites_conta; v text; v_email text; v_conta uuid := auth.uid();
begin
  if v_conta is null then return jsonb_build_object('status', 'sem_sessao'); end if;
  if not public.ato_humano() then return jsonb_build_object('status', 'so_no_portal'); end if;
  if not public.conta_ativa() then return jsonb_build_object('status', 'conta_bloqueada'); end if;
  if coalesce(p_token, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('status', 'invalido'); end if;
  select * into c from convites_conta where token_hash = public.convite_resumo(p_token) for update;   -- vale uma vez, mesmo com dois cliques
  if not found then return jsonb_build_object('status', 'invalido'); end if;
  v := public.convite_situacao(c);
  if v <> 'aberto' then return jsonb_build_object('status', v); end if;
  if not exists (select 1 from membros where registro = c.registro and public.membro_na_equipe(status)) then return jsonb_build_object('status', 'cancelado'); end if;
  if exists (select 1 from perfis where (id = v_conta and registro is not null and registro <> c.registro) or (registro = c.registro and id <> v_conta)) then return jsonb_build_object('status', 'ja_vinculada'); end if;
  v_email := lower(coalesce(public.conta_auth(v_conta) ->> 'email', (select email from perfis where id = v_conta)));
  if v_email is distinct from c.email then return jsonb_build_object('status', 'outro_email'); end if;
  insert into perfis (id, email, papel) values (v_conta, v_email, 'leitura') on conflict (id) do nothing;
  update perfis set registro = c.registro, nome = public.membro_nome(c.registro) where id = v_conta;
  update convites_conta set usado_em = now(), usado_por = v_conta where id = c.id;
  delete from contas_pedidos where conta = v_conta;
  perform public.registrar_ato('conta', 'aceitou', public.membro_nome(c.registro) || ' aceitou o convite', c.registro, null, null, jsonb_build_object('convite_id', c.id, 'conta', v_conta));
  perform public.jornada_conferir(j.id) from jornadas j where j.registro = c.registro and j.tipo = 'entrada' and j.estado = 'aberta';
  return jsonb_build_object('status', 'ok', 'registro', c.registro);
end $$;

-- ============================================================
-- 6. A CONTA SEM FICHA
-- ============================================================
create or replace function public.conta_situacao()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_st text; q contas_pedidos;
begin
  if auth.uid() is null then return jsonb_build_object('status', 'sem_sessao'); end if;
  v_st := case when not public.conta_ativa() then 'conta_bloqueada' when public.portal_registro_atual() is null and public.papel_atual() <> 'admin' then 'sem_ficha' else 'ok' end;
  select * into q from contas_pedidos where conta = auth.uid();
  return jsonb_build_object('status', v_st, 'pedido', case when q.conta is not null and q.recusado_em is null then jsonb_build_object('nome', q.nome, 'mensagem', q.mensagem, 'em', q.pediu_em) end,
    'recusa', case when q.recusado_em is not null then jsonb_build_object('motivo', q.motivo, 'em', q.recusado_em) end,
    'contatos', case when v_st = 'sem_ficha' then public.pessoas_json((public.papel_ativos('pessoal'))[1:4]) else '[]'::jsonb end);
end $$;
create or replace function public.conta_pedir_vinculo(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_nome text := btrim(coalesce(p ->> 'nome', '')); v_novo boolean;
begin
  if auth.uid() is null then return jsonb_build_object('status', 'sem_sessao'); end if;
  if not public.ato_humano() then return jsonb_build_object('status', 'so_no_portal'); end if;
  if not public.conta_ativa() then return jsonb_build_object('status', 'conta_bloqueada'); end if;
  if public.portal_registro_atual() is not null then return jsonb_build_object('status', 'ja_vinculada'); end if;
  if length(v_nome) not between 3 and 120 then return jsonb_build_object('status', 'invalido', 'campo', 'nome'); end if;
  if length(p ->> 'mensagem') > 1000 then return jsonb_build_object('status', 'invalido', 'campo', 'mensagem'); end if;
  v_novo := not exists (select 1 from contas_pedidos where conta = auth.uid());
  insert into contas_pedidos (conta, nome, mensagem) values (auth.uid(), v_nome, nullif(btrim(p ->> 'mensagem'), ''))
  on conflict (conta) do update set nome = excluded.nome, mensagem = excluded.mensagem, pediu_em = now();
  -- um aviso só: escrever de novo não toca a campainha de novo
  if v_novo then perform public.notificar(public.papel_ativos('pessoal'), 'pessoal_acesso', 'Uma conta espera a ficha', v_nome || ' entrou e disse quem é.', '#/acessos/contas'); end if;
  return jsonb_build_object('status', 'ok');
end $$;
create or replace function public.contas_sem_ficha()
returns table (conta uuid, email text, nome text, mensagem text, criada_em timestamptz, pediu_em timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.email, q.nome, q.mensagem, (public.conta_auth(p.id) ->> 'criada_em')::timestamptz, q.pediu_em
    from perfis p left join contas_pedidos q on q.conta = p.id
   where p.registro is null and p.papel = 'leitura' and q.recusado_em is null and not exists (select 1 from contas_bloqueadas b where b.conta = p.id)
     and not exists (select 1 from quiosque_conta k where k.user_id = p.id) and not exists (select 1 from labbio_gestores g where g.user_id = p.id)
$$;
create or replace function public.contas_pendentes()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  return jsonb_build_object('status', 'ok', 'contas', coalesce((select jsonb_agg(jsonb_build_object('conta', c.conta, 'email', c.email, 'nome', c.nome, 'mensagem', c.mensagem, 'criada_em', c.criada_em, 'pediu_em', c.pediu_em,
      -- quem é da equipe, ainda não tem conta, e parece ser ela: pelo e-mail ou pelo primeiro e o último nome
      'sugestoes', coalesce((select jsonb_agg(public.pessoa_json(s.registro)) from (select m.registro from membros m where public.membro_na_equipe(m.status) and not exists (select 1 from perfis x where x.registro = m.registro)
          and (lower(c.email) in (lower(m.email_nro), lower(m.email_pessoal))
               or (public.texto_norm(split_part(btrim(c.nome), ' ', 1)) = public.texto_norm(split_part(m.nome, ' ', 1)) and (btrim(c.nome) !~ ' ' or public.texto_norm(m.nome) like '% ' || public.texto_norm(regexp_replace(btrim(c.nome), '^.*\s', '')))))
          order by m.nome limit 5) s), '[]'::jsonb)) order by c.pediu_em nulls last, c.criada_em) from public.contas_sem_ficha() c), '[]'::jsonb));
end $$;
create or replace function public.conta_vincular(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); pf perfis; v_reg integer := nullif(p ->> 'registro', '')::integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into pf from perfis where id::text = p ->> 'conta' for update;
  if not found or pf.id not in (select conta from public.contas_sem_ficha()) then return jsonb_build_object('status', case when pf.registro is not null then 'ja_vinculada' else 'nao_encontrado' end); end if;
  if not exists (select 1 from membros where registro = v_reg and public.membro_na_equipe(status)) then return jsonb_build_object('status', 'invalido', 'campo', 'registro'); end if;
  perform pg_advisory_xact_lock(hashtext('convite_criar'), v_reg);
  if exists (select 1 from perfis where registro = v_reg) then return jsonb_build_object('status', 'ja_vinculada'); end if;
  update perfis set registro = v_reg, nome = public.membro_nome(v_reg) where id = pf.id;
  delete from contas_pedidos where conta = pf.id;
  update convites_conta set cancelado_em = now() where registro = v_reg and usado_em is null and cancelado_em is null;
  perform public.registrar_ato('conta', 'ligou', format('Conta %s ligada à ficha de %s', pf.email, public.membro_nome(v_reg)), v_reg, null, null, jsonb_build_object('conta', pf.id));
  perform public.notificar(array[v_reg], 'pessoal_acesso', 'A sua conta está pronta', 'O Depto. de Pessoal ligou a conta à sua ficha.', '#/');
  perform public.jornada_conferir(j.id) from jornadas j where j.registro = v_reg and j.tipo = 'entrada' and j.estado = 'aberta';
  return jsonb_build_object('status', 'ok');
end $$;
create or replace function public.conta_recusar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); pf perfis; v_motivo text := btrim(coalesce(p ->> 'motivo', ''));
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into pf from perfis where id::text = p ->> 'conta';
  if not found or pf.id not in (select conta from public.contas_sem_ficha()) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if length(v_motivo) < 3 then return jsonb_build_object('status', 'invalido', 'campo', 'motivo'); end if;
  insert into contas_pedidos (conta, nome, recusado_em, recusado_por, motivo) values (pf.id, coalesce(pf.nome, pf.email, 'Sem nome'), now(), public.portal_registro_atual(), left(v_motivo, 500))
  on conflict (conta) do update set recusado_em = now(), recusado_por = excluded.recusado_por, motivo = excluded.motivo;
  insert into contas_bloqueadas (conta, motivo, por) values (pf.id, left(v_motivo, 500), public.portal_registro_atual()) on conflict (conta) do nothing;
  perform public.sessoes_apagar(pf.id);
  perform public.registrar_ato('conta', 'recusou', format('Conta %s recusada: %s', pf.email, v_motivo), null, null, null, jsonb_build_object('conta', pf.id));
  return jsonb_build_object('status', 'ok');
end $$;

-- ============================================================
-- 7. AS MINHAS SESSÕES
-- ============================================================
create or replace function public.sessoes_minhas()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_esta text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id';
begin
  if auth.uid() is null then return jsonb_build_object('status', 'sem_sessao'); end if;
  if not public.conta_ativa() then return jsonb_build_object('status', 'conta_bloqueada'); end if;
  return jsonb_build_object('status', 'ok', 'sessoes', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'aparelho', case when s.conector_id is not null then 'Conector' else public.aparelho_nome(s.agente) end, 'ip', s.ip, 'criada_em', s.criada_em, 'vista_em', s.vista_em,
      'atual', coalesce(s.id::text = v_esta, false), 'segunda_etapa', coalesce(s.aal = 'aal2', false), 'conector', public.conector_nome(s.conector_id)) order by coalesce(s.id::text = v_esta, false) desc, s.vista_em desc) from public.sessoes_de(auth.uid()) s), '[]'::jsonb),
    'nivel', jsonb_build_object('exigido', coalesce((select exigir_aal2 from seguranca_config), false), 'ok', public.sessao_nivel_ok((select aal2_minutos from seguranca_config))));
end $$;
create or replace function public.sessao_encerrar(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare n integer := 0;
begin
  if auth.uid() is null then return jsonb_build_object('status', 'sem_sessao'); end if;
  if not public.ato_humano() then return jsonb_build_object('status', 'so_no_portal'); end if;
  if not public.conta_ativa() then return jsonb_build_object('status', 'conta_bloqueada'); end if;
  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where id = $1 and user_id = $2' using p_id, auth.uid();
    get diagnostics n = row_count; end if;
  if n = 0 then return jsonb_build_object('status', 'nao_encontrado'); end if;
  perform public.registrar_ato('conta', 'encerrou_sessoes', 'Encerrou uma sessão sua', public.portal_registro_atual());
  return jsonb_build_object('status', 'ok');
end $$;

-- ============================================================
-- 8. OS AGENTES
-- ============================================================
create or replace function public.agente_vejo(a public.agentes_ia)
returns boolean language sql stable security definer set search_path = public as $$ select public.eh_cuidador() or coalesce(a.dono = public.portal_registro_atual(), false) $$;
create or replace function public.agente_situacao_hoje(a public.agentes_ia)
returns text language sql stable as $$ select case when a.situacao = 'ativo' and a.vence_em < now() then 'vencido' else a.situacao end $$;
create or replace function public.agente_uso(a public.agentes_ia)
returns timestamptz language sql stable security definer set search_path = public as $$
  select greatest((select max(e.criado_em) from registro_eventos e where e.conector_id = a.conector_id and e.autor = a.dono), (select max(e.criado_em) from solicitacao_eventos e where e.conector_id = a.conector_id and e.autor = a.dono),
    (select max(s.vista_em) from perfis p, lateral public.sessoes_de(p.id) s where p.registro = a.dono and s.conector_id = a.conector_id)) where a.conector_id is not null
$$;
create or replace function public.agentes_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_cuida boolean; v_hum boolean := public.ato_humano();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  return jsonb_build_object('status', 'ok',
    'agentes', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'dono', public.pessoa_json(a.dono), 'para_que', a.para_que, 'escopos', to_jsonb(a.escopos), 'conector', a.conector, 'conector_id', a.conector_id, 'situacao', s.s, 'motivo', a.motivo,
        'ultimo_uso', public.agente_uso(a), 'vence_em', a.vence_em, 'posso', jsonb_build_object('editar', v_hum and s.s <> 'revogado', 'suspender', v_hum and s.s = 'ativo', 'reativar', v_hum and s.s = 'suspenso' and (v_cuida or not a.corte_geral), 'revogar', v_hum and s.s <> 'revogado'))
        order by array_position(array['ativo', 'suspenso', 'vencido', 'revogado'], s.s), a.nome) from agentes_ia a, lateral (select public.agente_situacao_hoje(a) as s) s where public.agente_vejo(a)), '[]'::jsonb),
    'sem_cadastro', case when v_cuida then coalesce((select jsonb_agg(jsonb_build_object('conector_id', x.conector_id, 'conector', public.conector_nome(x.conector_id), 'pessoas', x.n) order by x.n desc)
        from (select s.conector_id, count(distinct s.conta) as n from public.sessoes_de() s left join perfis p on p.id = s.conta where s.conector_id is not null
                and not exists (select 1 from agentes_ia a where a.conector_id = s.conector_id and a.dono is not distinct from p.registro and a.situacao <> 'revogado') group by 1) x), '[]'::jsonb) else '[]'::jsonb end);
end $$;
create or replace function public.agente_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); v_eu integer := public.portal_registro_atual(); v_cuida boolean; a agentes_ia; v_dono integer; v_vence timestamptz; v_con text; v_esc text[]; v_novo boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  v_novo := nullif(p ->> 'id', '') is null;
  if not v_novo then
    select * into a from agentes_ia where id::text = p ->> 'id' for update;
    if not found or not public.agente_vejo(a) then return jsonb_build_object('status', 'nao_encontrado'); end if;
    if a.situacao = 'revogado' then return jsonb_build_object('status', 'encerrado'); end if;
  end if;
  v_dono := coalesce(nullif(p ->> 'dono', '')::integer, a.dono, v_eu);
  if v_dono is distinct from v_eu and not v_cuida then return jsonb_build_object('status', 'sem_permissao'); end if;
  if not exists (select 1 from membros where registro = v_dono and public.membro_na_equipe(status)) then return jsonb_build_object('status', 'invalido', 'campo', 'dono'); end if;
  if length(btrim(coalesce(p ->> 'nome', a.nome, ''))) not between 2 and 80 then return jsonb_build_object('status', 'invalido', 'campo', 'nome'); end if;
  if length(btrim(coalesce(p ->> 'para_que', a.para_que, ''))) not between 3 and 500 then return jsonb_build_object('status', 'invalido', 'campo', 'para_que'); end if;
  if p ? 'escopos' and jsonb_typeof(p -> 'escopos') <> 'array' then return jsonb_build_object('status', 'invalido', 'campo', 'escopos'); end if;
  v_esc := case when p ? 'escopos' then array(select btrim(x) from jsonb_array_elements_text(p -> 'escopos') x where btrim(x) <> '' limit 20) else coalesce(a.escopos, '{}') end;
  v_vence := coalesce(nullif(p ->> 'vence_em', '')::timestamptz, a.vence_em, public.vence_no_dia(90));
  if v_vence > now() + interval '366 days' or (v_vence < now() and v_vence is distinct from a.vence_em) then return jsonb_build_object('status', 'invalido', 'campo', 'vence_em', 'motivo', 'Um agente vale até um ano; depois, alguém confirma que ainda precisa dele.'); end if;
  v_con := case when p ? 'conector_id' then nullif(btrim(p ->> 'conector_id'), '') else a.conector_id end;
  if v_con is not null and exists (select 1 from agentes_ia where conector_id = v_con and dono = v_dono and situacao <> 'revogado' and id is distinct from a.id) then
    return jsonb_build_object('status', 'invalido', 'campo', 'conector_id', 'motivo', 'Este conector já está registrado no nome da pessoa.'); end if;
  if v_novo then
    insert into agentes_ia (nome, dono, para_que, escopos, conector_id, conector, vence_em, criado_por) values (btrim(p ->> 'nome'), v_dono, btrim(p ->> 'para_que'), v_esc, v_con, public.conector_nome(v_con), v_vence, v_eu) returning * into a;
  else
    update agentes_ia set nome = btrim(coalesce(p ->> 'nome', nome)), dono = v_dono, para_que = btrim(coalesce(p ->> 'para_que', para_que)), escopos = v_esc, conector_id = v_con,
           conector = case when v_con is distinct from conector_id then public.conector_nome(v_con) else conector end, vence_em = v_vence, mudou_em = now() where id = a.id returning * into a;
  end if;
  perform public.registrar_ato('agente', case when v_novo then 'registrou' else 'mudou' end, a.nome || case when v_novo then ' foi registrado' else ' mudou' end, a.dono, null, null, jsonb_build_object('agente_id', a.id, 'depois', p - 'id'));
  return jsonb_build_object('status', 'ok', 'id', a.id);
end $$;
create or replace function public.agente_situacao(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); a agentes_ia; v_s text := p ->> 'situacao'; v_cuida boolean; v_meu boolean; v_motivo text := nullif(btrim(left(p ->> 'motivo', 500)), '');
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  select * into a from agentes_ia where id::text = p ->> 'id' for update;
  if not found or not public.agente_vejo(a) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if coalesce(v_s, '') not in ('ativo', 'suspenso', 'revogado') then return jsonb_build_object('status', 'invalido', 'campo', 'situacao'); end if;
  if a.situacao = 'revogado' then return jsonb_build_object('status', 'encerrado'); end if;
  v_meu := coalesce(a.dono = public.portal_registro_atual(), false);
  -- quem cuida cortou: o dono não religa
  if a.corte_geral and not v_cuida then return jsonb_build_object('status', 'sem_permissao'); end if;
  if v_s = 'ativo' and (a.dono is null or not exists (select 1 from membros where registro = a.dono and public.membro_na_equipe(status))) then
    return jsonb_build_object('status', 'invalido', 'campo', 'dono', 'motivo', 'Escolha antes quem responde por este agente.'); end if;
  update agentes_ia set situacao = v_s, motivo = v_motivo, corte_geral = v_s <> 'ativo' and v_cuida and not v_meu, mudou_em = now(),
         vence_em = case when v_s = 'ativo' and vence_em < now() then public.vence_no_dia(90) else vence_em end where id = a.id returning * into a;
  perform public.registrar_ato('agente', case v_s when 'ativo' then 'reativou' when 'suspenso' then 'suspendeu' else 'revogou' end, a.nome || coalesce(': ' || v_motivo, ''), a.dono, null, null, jsonb_build_object('agente_id', a.id, 'corte_geral', a.corte_geral));
  if not v_meu then perform public.notificar(array[a.dono], 'pessoal_acesso', a.nome || case v_s when 'ativo' then ' voltou' when 'suspenso' then ' foi suspenso' else ' foi encerrado' end, v_motivo, '#/acessos/agentes'); end if;
  return jsonb_build_object('status', 'ok', 'situacao', a.situacao);
end $$;

-- ============================================================
-- 9. O REGISTRO
-- ============================================================
create or replace function public.registro_linha(e public.registro_eventos)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', e.id, 'quando', e.criado_em, 'autor', coalesce(public.pessoa_json(e.autor), case when e.autor is null and e.autor_nome is not null and e.autor_nome <> 'Sistema' then jsonb_build_object('registro', null, 'nome', e.autor_nome, 'cargo', null, 'foto_url', null) end),
    'tipo', e.tipo, 'acao', e.acao, 'texto', e.texto, 'pessoa', public.pessoa_json(e.registro), 'item', (select public.sistema_breve(i) from itens_de_acesso i where i.id = e.item_id), 'pedido', (select protocolo from portal_solicitacoes where id = e.solicitacao_id),
    'antes', e.dados -> 'antes', 'depois', e.dados -> 'depois', 'via_conector', e.via_conector)
$$;
-- O que os pedidos contam já está na linha do tempo deles: aqui entram
-- juntos, sem gravar duas vezes. O texto é o ato, não o que se escreveu.
create or replace function public.registro_buscar(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_eu integer := public.portal_registro_atual(); v_cuida boolean; v_q text := nullif(public.texto_norm(btrim(p ->> 'texto')), ''); v_tipo text := nullif(p ->> 'tipo', ''); v_pes integer := nullif(p ->> 'pessoa', '')::integer;
  v_item uuid; v_ag agentes_ia; v_meus uuid[]; v_de timestamptz; v_ate timestamptz; v_ant timestamptz := nullif(p ->> 'antes_de', '')::timestamptz; v_lim integer := least(greatest(coalesce(nullif(p ->> 'limite', '')::integer, 50), 1), 200); r jsonb; v_prox timestamptz;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  if nullif(p ->> 'item', '') is not null then v_item := (public.item_achar(p ->> 'item')).id; if v_item is null then return jsonb_build_object('status', 'ok', 'eventos', '[]'::jsonb, 'proximo', null); end if; end if;
  if nullif(p ->> 'agente', '') is not null then
    select * into v_ag from agentes_ia where id::text = p ->> 'agente';
    if not found or not public.agente_vejo(v_ag) then return jsonb_build_object('status', 'nao_encontrado'); end if; end if;
  v_de := (nullif(p ->> 'de', '')::date)::timestamp at time zone 'America/Sao_Paulo'; v_ate := ((nullif(p ->> 'ate', '')::date + 1)::timestamp) at time zone 'America/Sao_Paulo';
  if not v_cuida then v_meus := public.sistemas_da_pessoa(v_eu); end if;
  with tudo as (
    (select e.criado_em, public.registro_linha(e) as j from registro_eventos e
      where (v_cuida or e.autor = v_eu or e.registro = v_eu or e.item_id = any(v_meus) or exists (select 1 from agentes_ia a where a.id::text = e.dados ->> 'agente_id' and a.dono = v_eu))
        -- a saída de alguém só quem cuida lê, e a própria pessoa não recebe o aviso dela por aqui
        and (v_cuida or e.tipo <> 'jornada' or e.autor = v_eu or not exists (select 1 from jornadas x where x.id::text = e.dados ->> 'jornada_id' and x.tipo = 'saida'))
        and (v_tipo is null or e.tipo = v_tipo) and (v_pes is null or v_pes in (e.registro, e.autor)) and (v_item is null or e.item_id = v_item)
        and (v_ag.id is null or e.dados ->> 'agente_id' = v_ag.id::text or (e.conector_id = v_ag.conector_id and e.autor = v_ag.dono))
        and (v_de is null or e.criado_em >= v_de) and (v_ate is null or e.criado_em < v_ate) and (v_ant is null or e.criado_em < v_ant)
        and (v_q is null or public.texto_norm(concat_ws(' ', e.texto, e.autor_nome, public.membro_nome(e.registro))) like '%' || v_q || '%')
      order by e.criado_em desc limit v_lim + 1)
    union all
    (select e.criado_em, jsonb_build_object('id', 'p' || e.id, 'quando', e.criado_em, 'autor', public.pessoa_json(e.autor), 'tipo', 'pedido', 'acao', e.tipo, 'texto', public.pedido_ato(e.tipo) || ' ' || s.protocolo || coalesce(': ' || s.titulo, ''),
              'pessoa', public.pessoa_json(coalesce(s.para_registro, s.registro)), 'item', (select public.sistema_breve(i) from itens_de_acesso i where i.id = s.item_id), 'pedido', s.protocolo, 'antes', null, 'depois', null, 'via_conector', e.via_conector)
       from solicitacao_eventos e join portal_solicitacoes s on s.id = e.solicitacao_id
      where coalesce(v_tipo, 'pedido') = 'pedido' and (v_cuida or e.autor = v_eu or v_eu in (s.registro, s.para_registro) or s.item_id = any(v_meus))
        and (v_pes is null or v_pes in (e.autor, s.registro, s.para_registro)) and (v_item is null or s.item_id = v_item) and (v_ag.id is null or (e.conector_id = v_ag.conector_id and e.autor = v_ag.dono))
        and (v_de is null or e.criado_em >= v_de) and (v_ate is null or e.criado_em < v_ate) and (v_ant is null or e.criado_em < v_ant)
        and (v_q is null or public.texto_norm(concat_ws(' ', s.protocolo, s.titulo, public.membro_nome(e.autor), public.membro_nome(coalesce(s.para_registro, s.registro)))) like '%' || v_q || '%')
      order by e.criado_em desc limit v_lim + 1)),
    corte as (select * from tudo order by criado_em desc limit v_lim + 1), num as (select *, row_number() over (order by criado_em desc) as n from corte)
  select coalesce(jsonb_agg(j order by criado_em desc) filter (where n <= v_lim), '[]'::jsonb), case when count(*) > v_lim then min(criado_em) filter (where n <= v_lim) end into r, v_prox from num;
  return jsonb_build_object('status', 'ok', 'eventos', r, 'proximo', v_prox);
end $$;
create or replace function public.pedido_ato(p text)
returns text language sql immutable as $$
  select coalesce((jsonb_build_object('criou', 'Abriu', 'aprovou', 'Aprovou', 'recusou', 'Recusou', 'pediu_info', 'Pediu informação em', 'respondeu', 'Respondeu em', 'comentou', 'Comentou em', 'assumiu', 'Assumiu', 'encaminhou', 'Encaminhou',
    'cobrou', 'Cobrou', 'concedeu', 'Liberou', 'falhou', 'A liberação falhou em', 'cancelou', 'Cancelou', 'venceu', 'Venceu')) ->> p, initcap(p) || ' em')
$$;

-- ============================================================
-- 10. PERMISSÕES
-- ============================================================
do $$
declare f text;
begin
  foreach f in array array['contas_bloqueadas', 'convites_conta', 'contas_pedidos', 'agentes_ia'] loop
    execute format('alter table public.%I enable row level security', f);
    execute format('revoke all on public.%I from anon, authenticated', f);
  end loop;
  foreach f in array array['conector_cortado()', 'conta_impedida(uuid)', 'so_gente()', 'conta_papeis(uuid)', 'conta_fechada(uuid)', 'admin_unico(uuid)', 'sessoes_de(uuid)', 'conta_auth(uuid)', 'sessoes_apagar(uuid)', 'conta_desligar(integer)', 'aparelho_nome(text)',
    'conector_nome(text)', 'conta_mexer(text,text)', 'convite_resumo(text)', 'convite_situacao(public.convites_conta)', 'contas_sem_ficha()', 'agente_vejo(public.agentes_ia)', 'agente_situacao_hoje(public.agentes_ia)', 'agente_uso(public.agentes_ia)',
    'registro_linha(public.registro_eventos)', 'pedido_ato(text)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['contas_lista()', 'conta_bloquear(jsonb)', 'conta_sessoes_encerrar(jsonb)', 'convite_criar(jsonb)', 'convites_lista()', 'convite_cancelar(uuid)', 'convite_aceitar(text)', 'conta_situacao()', 'conta_pedir_vinculo(jsonb)', 'contas_pendentes()',
    'conta_vincular(jsonb)', 'conta_recusar(jsonb)', 'sessoes_minhas()', 'sessao_encerrar(uuid)', 'agentes_lista()', 'agente_salvar(jsonb)', 'agente_situacao(jsonb)', 'registro_buscar(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
-- a única da 3.0 que abre sem login: quem recebeu o convite ainda não tem conta
revoke execute on function public.convite_ler(text) from public;
grant execute on function public.convite_ler(text) to anon, authenticated;

reset check_function_bodies;
select public.conta_ativa_travar();
insert into public.migracoes (id, descricao) values
  ('3.0.0_6_contas', 'SOMA 3.0.0: contas bloqueadas, convite que guarda só o resumo do código, conta sem ficha, sessões, agentes de IA com dono, e o registro num lugar só')
on conflict (id) do nothing;

-- CONFERIR: contas sem ficha (vão para a Caixa do Pessoal) e o que o Supabase deixa ler
select (select count(*) from public.contas_sem_ficha()) as "contas sem ficha", to_regclass('auth.sessions') is not null as "lê sessões", to_regclass('auth.oauth_clients') is not null as "lê conectores";
