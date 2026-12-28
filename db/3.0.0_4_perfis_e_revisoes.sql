-- ============================================================
-- SOMA 3.0.0 (4 de 8): O QUE O GRUPO DÁ, E A CONFERÊNCIA
--
-- Duas perguntas que ninguém conseguia responder: "o que uma pessoa da
-- Comunicação precisa ter?" e "quem ainda precisa do que tem?".
--
--   . PERFIL DE ACESSO: o que um grupo ou cargo dá de saída. O automático
--     (grupo e link) vale na hora, sem linha; o resto vira tarefa de quem
--     cuida do sistema quando a pessoa entra. Sistema crítico não entra em
--     perfil: só por pedido. (grupo_acessos é outra coisa: quem vê o quadro
--     de um grupo sem ser dele.)
--   . CONFERÊNCIA (revisão): cada dono confirma ou retira os acessos do que
--     é dele, um a um. Ninguém confere o próprio. Quando alguém troca de
--     grupo, uma conferência abre sozinha com o que ele tinha pedido.
--
-- Mudar um perfil não mexe em quem já está, salvo no que é automático.
--
-- Pré-requisito: 3.0.0_3. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.acesso_encerrar(uuid,text,text,boolean)') is null then
    raise exception using message = 'Falta aplicar a db/3.0.0_3_acessos.sql antes desta migração.';
  end if;
end $$;
set check_function_bodies = off;

-- ============================================================
-- 1. OS PERFIS
-- ============================================================
create table if not exists public.perfis_de_acesso (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (length(btrim(nome)) between 2 and 80),
  descricao     text,
  grupo_id      integer references public.grupos(id) on delete cascade,
  cargo         text,          -- começa com: "Trainee" vale para "Trainee de firmware"
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (grupo_id is not null or nullif(btrim(cargo), '') is not null)
);
create table if not exists public.perfil_itens (
  perfil_id uuid not null references public.perfis_de_acesso(id) on delete cascade,
  item_id   uuid not null references public.itens_de_acesso(id) on delete cascade,
  nivel     text,
  dias      integer check (dias is null or dias between 1 and 3650),
  primary key (perfil_id, item_id)
);
create index if not exists perfil_itens_item on public.perfil_itens (item_id);
comment on table public.perfis_de_acesso is 'O que um grupo ou cargo dá de saída a quem entra nele (3.0.0). Não confundir com grupo_acessos, que é quem vê o quadro de um grupo.';

-- Quem recebe um perfil hoje.
create or replace function public.perfil_pessoas(p_grupo integer, p_cargo text)
returns integer language sql stable security definer set search_path = public as $$
  with n as materialized (select case when p_grupo is not null then public.grupo_nomes(p_grupo) else '{}' end as nomes, nullif(public.texto_norm(btrim(p_cargo)), '') as cargo)
  select count(*)::integer from membros m, n where public.membro_na_equipe(m.status) and (m.grupos && n.nomes or (n.cargo is not null and public.texto_norm(m.cargo) like n.cargo || '%'))
$$;

create or replace function public.perfis_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not (public.eh_cuidador() or public.eh_lider()) then return jsonb_build_object('status', 'sem_permissao'); end if;
  return jsonb_build_object('status', 'ok', 'perfis', coalesce((
    select jsonb_agg(jsonb_build_object('id', f.id, 'nome', f.nome, 'descricao', f.descricao, 'cargo', f.cargo, 'ativo', f.ativo,
             'grupo', (select jsonb_build_object('id', g.id, 'nome', g.nome) from grupos g where g.id = f.grupo_id),
             'pessoas', public.perfil_pessoas(f.grupo_id, f.cargo),
             'itens', coalesce((select jsonb_agg(jsonb_build_object('item', public.sistema_breve(i), 'nivel', x.nivel, 'nivel_nome', public.nivel_nome(i.niveis, x.nivel), 'dias', x.dias) order by i.nome)
                                  from perfil_itens x join itens_de_acesso i on i.id = x.item_id where x.perfil_id = f.id), '[]'::jsonb)) order by f.ativo desc, f.nome)
      from perfis_de_acesso f), '[]'::jsonb));
end $$;

create or replace function public.perfil_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); f perfis_de_acesso; v_id uuid; v_novo boolean := false; x jsonb; i itens_de_acesso; v_nivel text; v_dias integer; v_grupo integer; v_cargo text; v_itens jsonb := '[]'::jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if nullif(p ->> 'id', '') is not null then
    select * into f from perfis_de_acesso where id::text = p ->> 'id' for update;
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  else v_novo := true; end if;
  if length(btrim(coalesce(p ->> 'nome', f.nome, ''))) not between 2 and 80 then return jsonb_build_object('status', 'invalido', 'campo', 'nome'); end if;
  v_grupo := case when p ? 'grupo_id' then nullif(p ->> 'grupo_id', '')::integer else f.grupo_id end;
  v_cargo := case when p ? 'cargo' then nullif(btrim(p ->> 'cargo'), '') else f.cargo end;
  if v_grupo is null and v_cargo is null then return jsonb_build_object('status', 'invalido', 'campo', 'grupo_id', 'motivo', 'Diga de que grupo ou de que cargo.'); end if;
  if v_grupo is not null and not exists (select 1 from grupos where id = v_grupo and ativo) then return jsonb_build_object('status', 'invalido', 'campo', 'grupo_id'); end if;
  if length(v_cargo) < 3 then return jsonb_build_object('status', 'invalido', 'campo', 'cargo', 'motivo', 'Um cargo tão curto pegaria a equipe inteira.'); end if;
  if p ? 'itens' then
    if jsonb_typeof(p -> 'itens') <> 'array' or jsonb_array_length(p -> 'itens') > 60 then return jsonb_build_object('status', 'invalido', 'campo', 'itens'); end if;
    for x in select * from jsonb_array_elements(p -> 'itens') loop
      i := public.item_achar(x ->> 'item_id');
      if i.id is null or not coalesce(i.ativo, true) then return jsonb_build_object('status', 'invalido', 'campo', 'itens', 'motivo', 'Um dos sistemas não existe mais.'); end if;
      if i.tipo = 'grupo' then return jsonb_build_object('status', 'invalido', 'campo', 'itens', 'motivo', 'Um grupo não dá outro grupo: use subgrupos.'); end if;
      if i.sensibilidade = 'critico' then return jsonb_build_object('status', 'invalido', 'campo', 'itens', 'motivo', 'Sistema crítico só por solicitação.'); end if;
      if i.chave = 'labbio_biometria' then return jsonb_build_object('status', 'invalido', 'campo', 'itens', 'motivo', 'A biometria é solicitada em Serviços.'); end if;
      v_nivel := coalesce(nullif(x ->> 'nivel', ''), i.niveis -> 0 ->> 'chave'); v_dias := nullif(x ->> 'dias', '')::integer;
      if public.nivel_ordem(i.niveis, v_nivel) is null then return jsonb_build_object('status', 'invalido', 'campo', 'itens', 'motivo', i.nome || ' não tem esse nível.'); end if;
      if v_dias is not null and v_dias not between 1 and coalesce(i.prazo_maximo_dias, 3650) then
        return jsonb_build_object('status', 'invalido', 'campo', 'itens', 'motivo', format('Em %s o prazo vai de 1 a %s dias.', i.nome, coalesce(i.prazo_maximo_dias, 3650))); end if;
      v_itens := v_itens || jsonb_build_object('item_id', i.id, 'nivel', v_nivel, 'dias', v_dias);
    end loop;
  end if;
  if v_novo then insert into perfis_de_acesso (nome, grupo_id, cargo) values (btrim(p ->> 'nome'), v_grupo, v_cargo) returning id into v_id; else v_id := f.id; end if;
  update perfis_de_acesso set nome = coalesce(nullif(btrim(p ->> 'nome'), ''), nome), grupo_id = v_grupo, cargo = v_cargo,
         descricao = case when p ? 'descricao' then nullif(btrim(p ->> 'descricao'), '') else descricao end, ativo = coalesce((p ->> 'ativo')::boolean, ativo), atualizado_em = now()
   where id = v_id returning * into f;
  if p ? 'itens' then
    delete from perfil_itens where perfil_id = v_id;
    insert into perfil_itens (perfil_id, item_id, nivel, dias) select v_id, (y ->> 'item_id')::uuid, y ->> 'nivel', (y ->> 'dias')::integer from jsonb_array_elements(v_itens) y on conflict do nothing;
  end if;
  perform public.registrar_ato('perfil', case when v_novo then 'criou' else 'mudou' end, 'Perfil "' || f.nome || '"', null, null, null, p - 'id');
  return jsonb_build_object('status', 'ok', 'id', f.id);
end $$;

-- ============================================================
-- 2. A CONFERÊNCIA
-- ============================================================
create table if not exists public.revisoes_acesso (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null,
  estado       text not null default 'aberta' check (estado in ('aberta', 'concluida', 'cancelada')),
  prazo        date not null,
  automatica   boolean not null default false,
  registro     integer references public.membros(registro) on delete cascade,   -- de quem mudou de grupo
  aberta_por   integer references public.membros(registro) on delete set null,
  aberta_em    timestamptz not null default now(),
  encerrada_em timestamptz
);
create table if not exists public.revisao_itens (
  revisao_id   uuid not null references public.revisoes_acesso(id) on delete cascade,
  acesso_id    uuid not null references public.acessos_concedidos(id) on delete cascade,
  decisao      text check (decisao in ('manter', 'retirar')),
  nota         text,
  decidido_por integer references public.membros(registro) on delete set null,
  decidido_em  timestamptz,
  primary key (revisao_id, acesso_id)
);
create index if not exists revisao_itens_acesso on public.revisao_itens (acesso_id) where decisao is null;
create unique index if not exists revisoes_automatica_aberta on public.revisoes_acesso (registro) where automatica and estado = 'aberta';

-- Quem confere um acesso é quem cuida do sistema hoje, nunca o titular.
-- É calculado: se o dono sair no meio, a conferência passa a quem ficou.
create or replace function public.revisao_linhas(p_revisao uuid default null, p_so_abertas boolean default false)
returns table (revisao_id uuid, acesso_id uuid, registro integer, item_id uuid, revisores integer[], decisao text, nota text, decidido_por integer, decidido_em timestamptz)
language sql stable security definer set search_path = public as $$
  select ri.revisao_id, ri.acesso_id, a.registro, a.item_id, public.sistema_liberam(a.item_id, a.registro), ri.decisao, ri.nota, ri.decidido_por, ri.decidido_em
    from revisao_itens ri join revisoes_acesso v on v.id = ri.revisao_id join acessos_concedidos a on a.id = ri.acesso_id
   where (p_revisao is null or ri.revisao_id = p_revisao) and (not p_so_abertas or (v.estado = 'aberta' and ri.decisao is null))
$$;
create or replace function public.revisao_resumo(v public.revisoes_acesso, p_reg integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', v.id, 'nome', v.nome, 'estado', v.estado, 'prazo', v.prazo, 'atrasada', v.estado = 'aberta' and v.prazo < (now() at time zone 'America/Sao_Paulo')::date,
    'automatica', v.automatica, 'aberta_em', v.aberta_em, 'aberta_por', public.pessoa_json(v.aberta_por), 'total', count(l.acesso_id), 'feitos', count(l.decisao),
    'minhas', count(*) filter (where v.estado = 'aberta' and l.acesso_id is not null and l.decisao is null and p_reg = any(l.revisores)))
    from (select 1) um left join public.revisao_linhas(v.id) l on true
$$;
create or replace function public.revisoes_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); v_cuida boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  return jsonb_build_object('status', 'ok', 'revisoes', coalesce((
    select jsonb_agg(public.revisao_resumo(v, v_reg) order by v.estado, v.prazo, v.aberta_em) from revisoes_acesso v
     where v_cuida or exists (select 1 from public.revisao_linhas(v.id) l where v_reg = any(l.revisores) or l.decidido_por = v_reg)), '[]'::jsonb));
end $$;

create or replace function public.revisao_avisar(p_revisao uuid)
returns void language sql volatile security definer set search_path = public as $$
  select public.notificar((select array_agg(distinct x) from public.revisao_linhas(p_revisao, true) l, unnest(l.revisores) x), 'pessoal_acesso', 'Conferir acessos: ' || v.nome,
    'Confirme ou retire cada um até ' || public.data_por_extenso(v.prazo) || '.', '#/acessos/revisoes/' || v.id) from revisoes_acesso v where v.id = p_revisao
$$;
create or replace function public.revisao_abrir(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_nome text := nullif(btrim(p ->> 'nome'), ''); v_itens uuid[]; v_sens text[]; v_dias integer := coalesce(nullif(p ->> 'prazo_dias', '')::integer, 14); v_id uuid; n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if length(coalesce(v_nome, '')) not between 3 and 120 then return jsonb_build_object('status', 'invalido', 'campo', 'nome'); end if;
  if v_dias not between 1 and 90 then return jsonb_build_object('status', 'invalido', 'campo', 'prazo_dias'); end if;
  if jsonb_typeof(p -> 'itens') = 'array' and jsonb_array_length(p -> 'itens') > 0 then
    v_itens := array(select (public.item_achar(x)).id from jsonb_array_elements_text(p -> 'itens') x);
  else
    v_sens := coalesce(case when jsonb_typeof(p -> 'sensibilidade') = 'array' then array(select jsonb_array_elements_text(p -> 'sensibilidade')) end, array['restrito', 'critico']);
    -- grupo só entra quando se pede: são todas as participações da equipe
    v_itens := array(select id from itens_de_acesso where sensibilidade = any(v_sens) and (tipo is distinct from 'grupo' or coalesce((p ->> 'grupos')::boolean, false)));
  end if;
  if not exists (select 1 from acessos_concedidos where item_id = any(v_itens) and situacao in ('ativo', 'suspenso')) then
    return jsonb_build_object('status', 'invalido', 'campo', 'itens', 'motivo', 'Ninguém tem acesso ativo ao que você escolheu.'); end if;
  insert into revisoes_acesso (nome, prazo, aberta_por) values (v_nome, (now() at time zone 'America/Sao_Paulo')::date + v_dias, public.portal_registro_atual()) returning id into v_id;
  insert into revisao_itens (revisao_id, acesso_id) select v_id, id from acessos_concedidos where item_id = any(v_itens) and situacao in ('ativo', 'suspenso');
  get diagnostics n = row_count;
  perform public.registrar_ato('revisao', 'abriu', format('%s: %s acessos para conferir', v_nome, n), null, null, null, jsonb_build_object('revisao_id', v_id, 'total', n));
  perform public.revisao_avisar(v_id);
  return jsonb_build_object('status', 'ok', 'id', v_id, 'total', n);
end $$;

-- A pessoa saiu de um grupo: o que ela pediu, os donos conferem em 7 dias.
create or replace function public.revisao_automatica(p_reg integer, p_perdeu text[])
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v_id uuid; n integer;
begin
  if not exists (select 1 from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id where a.registro = p_reg and a.situacao in ('ativo', 'suspenso') and a.origem in ('pedido', 'direto') and i.tipo is distinct from 'grupo' and i.chave is distinct from 'labbio_biometria') then return null; end if;
  insert into revisoes_acesso (nome, prazo, automatica, registro) values (split_part(public.membro_nome(p_reg), ' ', 1) || ' mudou de grupo', (now() at time zone 'America/Sao_Paulo')::date + 7, true, p_reg)
  on conflict (registro) where automatica and estado = 'aberta' do nothing returning id into v_id;
  if v_id is null then select id into v_id from revisoes_acesso where registro = p_reg and automatica and estado = 'aberta'; end if;
  insert into revisao_itens (revisao_id, acesso_id)
  select v_id, a.id from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id
   where a.registro = p_reg and a.situacao in ('ativo', 'suspenso') and a.origem in ('pedido', 'direto') and i.tipo is distinct from 'grupo' and i.chave is distinct from 'labbio_biometria' on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then
    perform public.registrar_ato('revisao', 'abriu', format('%s saiu de %s: %s acessos para conferir', public.membro_nome(p_reg), array_to_string(p_perdeu, ', '), n), p_reg, null, null, jsonb_build_object('revisao_id', v_id, 'saiu_de', p_perdeu));
    perform public.revisao_avisar(v_id);
  end if;
  return v_id;
end $$;

create or replace function public.revisao_ver(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); v_cuida boolean; v revisoes_acesso; v_hum boolean := public.ato_humano(); r jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  select * into v from revisoes_acesso where id = p_id;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  select jsonb_agg(jsonb_build_object('acesso_id', a.id, 'pessoa', public.pessoa_json(a.registro), 'item', public.sistema_breve(i), 'nivel', a.nivel, 'nivel_nome', public.nivel_nome(i.niveis, a.nivel),
           'situacao', a.situacao, 'desde', a.concedido_em, 'vence_em', a.vence_em, 'origem', a.origem, 'revisores', public.pessoas_json(l.revisores), 'decisao', l.decisao, 'nota', l.nota,
           'decidido_por', public.pessoa_json(l.decidido_por), 'decidido_em', l.decidido_em,
           'posso', v_hum and v.estado = 'aberta' and l.decisao is null and a.registro is distinct from v_reg and (v_cuida or coalesce(v_reg = any(l.revisores), false))) order by i.nome, m.nome) into r
    from public.revisao_linhas(p_id) l join acessos_concedidos a on a.id = l.acesso_id join itens_de_acesso i on i.id = a.item_id join membros m on m.registro = a.registro
   where v_cuida or v_reg = any(l.revisores) or l.decidido_por = v_reg;
  if r is null and not v_cuida then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'revisao', public.revisao_resumo(v, v_reg), 'itens', coalesce(r, '[]'::jsonb));
end $$;

create or replace function public.revisao_decidir(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_reg integer := public.portal_registro_atual(); v_cuida boolean; v revisoes_acesso; x jsonb; l record; ri revisao_itens; ja revisao_itens; n integer := 0; v_nota text; v_dono boolean := false; r jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  select * into v from revisoes_acesso where id::text = p ->> 'id' for update;   -- uma decisão por vez na mesma conferência
  if not found or not (v_cuida or exists (select 1 from public.revisao_linhas(v.id) z where v_reg = any(z.revisores) or z.decidido_por = v_reg)) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if v.estado <> 'aberta' then return jsonb_build_object('status', 'encerrado'); end if;
  if jsonb_typeof(p -> 'itens') is distinct from 'array' or jsonb_array_length(p -> 'itens') not between 1 and 500 then return jsonb_build_object('status', 'invalido', 'campo', 'itens'); end if;
  -- confere tudo antes de mexer em qualquer coisa
  for x in select * from jsonb_array_elements(p -> 'itens') loop
    if coalesce(x ->> 'decisao', '') not in ('manter', 'retirar') then return jsonb_build_object('status', 'invalido', 'campo', 'decisao'); end if;
    if x ->> 'decisao' = 'retirar' and length(btrim(coalesce(x ->> 'nota', ''))) < 3 then return jsonb_build_object('status', 'invalido', 'campo', 'nota', 'motivo', 'Diga por que o acesso sai.'); end if;
  end loop;
  for x in select * from jsonb_array_elements(p -> 'itens') loop
    select * into l from public.revisao_linhas(v.id) z where z.acesso_id::text = x ->> 'acesso_id';
    continue when not found or l.registro = v_reg or not (v_cuida or coalesce(v_reg = any(l.revisores), false));
    v_nota := nullif(btrim(x ->> 'nota'), '');
    update revisao_itens set decisao = x ->> 'decisao', nota = v_nota, decidido_por = v_reg, decidido_em = now() where revisao_id = v.id and acesso_id = l.acesso_id and decisao is null returning * into ri;
    if not found then select * into ja from revisao_itens where revisao_id = v.id and acesso_id = l.acesso_id; continue; end if;
    n := n + 1;
    if ri.decisao = 'manter' then
      update acessos_concedidos set revisado_em = now() where id = l.acesso_id;
      perform public.registrar_ato('revisao', 'manteve', format('%s continua em %s', public.membro_nome(l.registro), public.sistema_nome(l.item_id)), l.registro, l.item_id, null, jsonb_strip_nulls(jsonb_build_object('revisao_id', v.id, 'acesso_id', l.acesso_id, 'nota', v_nota)));
    else
      perform public.acesso_encerrar(l.acesso_id, 'revogado', v_nota);
      perform public.registrar_ato('revisao', 'retirou', format('%s deixa de usar %s: %s', public.membro_nome(l.registro), public.sistema_nome(l.item_id), v_nota), l.registro, l.item_id, null, jsonb_build_object('revisao_id', v.id, 'acesso_id', l.acesso_id));
      perform public.notificar(array[l.registro], 'pessoal_acesso', 'Acesso encerrado: ' || public.sistema_nome(l.item_id), v_nota, '#/acessos');
    end if;
  end loop;
  if n = 0 then
    if ja.acesso_id is not null then return jsonb_build_object('status', 'ja_decidida', 'por', public.pessoa_json(ja.decidido_por), 'em', ja.decidido_em); end if;
    return jsonb_build_object('status', 'sem_permissao'); end if;
  perform public.revisao_concluir(v.id);
  select public.revisao_resumo(z, v_reg) into r from revisoes_acesso z where z.id = v.id;
  return jsonb_build_object('status', 'ok', 'feitos', r -> 'feitos', 'total', r -> 'total', 'estado', r -> 'estado');
end $$;
create or replace function public.revisao_concluir(p_id uuid)
returns void language sql volatile security definer set search_path = public as $$
  update revisoes_acesso v set estado = 'concluida', encerrada_em = now() where v.id = p_id and v.estado = 'aberta' and not exists (select 1 from revisao_itens where revisao_id = v.id and decisao is null)
$$;

-- O acesso acabou por outro caminho: na conferência não há mais o que decidir.
create or replace function public.acesso_saiu_da_revisao()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in update revisao_itens set decisao = 'retirar', nota = 'Já tinha saído', decidido_em = now() where acesso_id = new.id and decisao is null returning revisao_id loop
    perform public.revisao_concluir(r.revisao_id);
  end loop;
  return null;
end $$;
drop trigger if exists acesso_saiu_da_revisao on public.acessos_concedidos;
create trigger acesso_saiu_da_revisao after update of situacao, ativo on public.acessos_concedidos for each row
  when (new.situacao in ('retirando', 'revogado', 'vencido') and old.situacao is distinct from new.situacao) execute function public.acesso_saiu_da_revisao();

-- ============================================================
-- 3. PERMISSÕES
-- ============================================================
do $$
declare f text;
begin
  foreach f in array array['perfis_de_acesso', 'perfil_itens', 'revisoes_acesso', 'revisao_itens'] loop
    execute format('alter table public.%I enable row level security', f);
    execute format('revoke all on public.%I from anon, authenticated', f);
  end loop;
  foreach f in array array['perfil_pessoas(integer,text)', 'revisao_linhas(uuid,boolean)', 'revisao_resumo(public.revisoes_acesso,integer)', 'revisao_avisar(uuid)', 'revisao_automatica(integer,text[])',
    'revisao_concluir(uuid)', 'acesso_saiu_da_revisao()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['perfis_lista()', 'perfil_salvar(jsonb)', 'revisoes_lista()', 'revisao_abrir(jsonb)', 'revisao_ver(uuid)', 'revisao_decidir(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

reset check_function_bodies;
select public.conta_ativa_travar();
insert into public.migracoes (id, descricao) values
  ('3.0.0_4_perfis_e_revisoes', 'SOMA 3.0.0: o que um grupo ou cargo dá de saída, e a conferência em que cada dono confirma ou retira os acessos do que é dele')
on conflict (id) do nothing;

-- CONFERIR: perfis e conferências (nascem vazios)
select (select count(*) from public.perfis_de_acesso) as perfis, (select count(*) from public.revisoes_acesso) as "conferências";
