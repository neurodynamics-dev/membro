-- ============================================================
-- SOMA 3.2.0, PARTE 4: O ASSISTENTE ESCREVE PARA O FEED
--
--   . feed_proposta_salvar e feed_propostas: quem é da mesa editorial, entra no
--     Studio ou tem liderados escreve histórias (tópicos) e reportagens
--     (notícias) pelo assistente. O texto cai na mesa editorial como "Pronta",
--     com as fontes. Cada um só lê e muda o que propôs, até a publicação.
--   . Publicar segue com a mesa editorial, no portal: um gatilho recusa a
--     publicação vinda de conector, por qualquer função.
--   . reporte_sinalizacoes guarda por qual assistente a sinalização chegou. O
--     envio em si é o mesmo do portal, sem mudança.
-- Pré-requisitos: 2.19.1_feed, 2.19.1_reporte e 2.43.0. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.feed_item_salvar(jsonb)') is null or to_regclass('public.reporte_sinalizacoes') is null or to_regprocedure('public.conector_marcar()') is null then
    raise exception using message = 'Falta aplicar as db/2.19.1_feed, 2.19.1_reporte e 2.43.0 antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

alter table public.reporte_sinalizacoes add column if not exists via_conector text, add column if not exists via_conector_em timestamptz;
drop trigger if exists conector_marcar on public.reporte_sinalizacoes;
create trigger conector_marcar before insert on public.reporte_sinalizacoes for each row execute function public.conector_marcar();

-- via_conector aqui não se apaga quando a mesa edita: é a origem do texto
alter table public.feed_itens add column if not exists fontes text, add column if not exists via_conector text;

create or replace function public.feed_pode_propor()
returns boolean language sql stable security definer set search_path = public as $$
  select public.acesso_barrado() is null and public.portal_registro_atual() is not null
     and (public.feed_editor() or public.studio_pode_acessar() or public.reporte_sou_lider())
$$;

create or replace function public.feed_proposta_json(f public.feed_itens)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', f.id, 'tipo', f.tipo, 'titulo', f.titulo, 'subtitulo', f.subtitulo, 'texto', f.texto, 'autoria', coalesce(f.autor_texto, (select nome from membros where registro = f.autor)),
    'fontes', f.fontes, 'estado', f.estado, 'publicado_em', f.publicado_em, 'publico', f.publico, 'atualizado_em', f.atualizado_em, 'pode_editar', f.estado = 'pronto' and f.publicado_em is null)
$$;

-- p: {id?, atualizado_em?, tipo, titulo, subtitulo, texto, autor_texto?, fontes}. Com id, atualizado_em é o que a pessoa leu.
create or replace function public.feed_proposta_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_eu integer := public.portal_registro_atual(); f feed_itens; v_tipo text := p ->> 'tipo'; v_base text; v_slug text; n integer := 1;
  v_t text := btrim(coalesce(p ->> 'titulo', '')); v_s text := btrim(coalesce(p ->> 'subtitulo', '')); v_x text := btrim(coalesce(p ->> 'texto', '')); v_f text := btrim(coalesce(p ->> 'fontes', ''));
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.feed_pode_propor() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if v_tipo is null or v_tipo not in ('topico', 'noticia') then return jsonb_build_object('status', 'invalido', 'campo', 'tipo'); end if;
  if length(v_t) not between 1 and 200 then return jsonb_build_object('status', 'invalido', 'campo', 'titulo'); end if;
  if length(v_s) not between 1 and 400 then return jsonb_build_object('status', 'invalido', 'campo', 'subtitulo'); end if;
  if v_x = '' or (v_tipo = 'topico' and length(v_x) > 1200) or (v_tipo = 'noticia' and length(v_x) not between 300 and 20000) then return jsonb_build_object('status', 'invalido', 'campo', 'texto'); end if;
  if length(v_f) not between 3 and 4000 then return jsonb_build_object('status', 'invalido', 'campo', 'fontes'); end if;

  if nullif(p ->> 'id', '') is not null then
    select * into f from feed_itens where id = (p ->> 'id')::uuid and autor = v_eu and reporte_id is null for update;
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
    if f.estado <> 'pronto' or f.publicado_em is not null then return jsonb_build_object('status', 'encerrado'); end if;
    if f.atualizado_em is distinct from (p ->> 'atualizado_em')::timestamptz then return jsonb_build_object('status', 'conflito'); end if;
  elsif (select count(*) from feed_itens where autor = v_eu and reporte_id is null and criado_em > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('status', 'muitos');
  end if;

  if v_tipo = 'noticia' then
    v_slug := f.slug;
    if v_slug is null then
      v_base := coalesce(nullif(public.feed_slugificar(v_t), ''), 'noticia'); v_slug := v_base;
      while exists (select 1 from feed_itens where slug = v_slug and id is distinct from f.id) or exists (select 1 from feed_slugs where slug = v_slug and item_id is distinct from f.id) loop
        n := n + 1; v_slug := btrim(left(v_base, 74), '-') || '-' || n; end loop;
    end if;
  end if;

  if f.id is null then
    insert into feed_itens (autor, titulo, subtitulo, texto, tipo, estado, slug, autor_texto, fontes, via_conector)
    values (v_eu, v_t, v_s, v_x, v_tipo, 'pronto', v_slug, nullif(btrim(coalesce(p ->> 'autor_texto', '')), ''), v_f, public.conector_rotulo()) returning * into f;
    perform public.notificar(array(select m.registro from membros m where public.membro_na_equipe(m.status) and public.esta_no_grupo(public.grupo_por_nome('NRO_MANAGERS'), m.registro)),
      'newsletter_aprovacao', case v_tipo when 'noticia' then 'Reportagem para revisar' else 'História para revisar' end, v_t || ', de ' || (select nome from membros where registro = v_eu), '#/servicos/feed/editorial');
  else
    update feed_itens set titulo = v_t, subtitulo = v_s, texto = v_x, tipo = v_tipo, slug = v_slug, autor_texto = nullif(btrim(coalesce(p ->> 'autor_texto', '')), ''), fontes = v_f,
           via_conector = coalesce(public.conector_rotulo(), via_conector), atualizado_em = clock_timestamp() where id = f.id returning * into f;
  end if;
  return jsonb_build_object('status', 'ok', 'item', public.feed_proposta_json(f));
end $$;

create or replace function public.feed_propostas(p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.feed_pode_propor() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select coalesce(jsonb_agg(public.feed_proposta_json(f) order by f.atualizado_em desc), '[]'::jsonb) into v from (select * from feed_itens x
    where x.autor = public.portal_registro_atual() and x.reporte_id is null and (p_id is null or x.id = p_id) order by x.atualizado_em desc limit 30) f;
  if p_id is not null and v = '[]'::jsonb then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'itens', v);
end $$;

-- conector não publica, por função nenhuma
create or replace function public.feed_publica_no_portal()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.conector_atual() is not null and new.estado in ('publicando', 'publicado') and (tg_op = 'INSERT' or new.estado is distinct from old.estado) then
    raise exception using errcode = '42501', message = 'A publicação no feed é feita pela mesa editorial, no portal.'; end if;
  return new;
end $$;
revoke all on function public.feed_publica_no_portal() from public, anon, authenticated;
drop trigger if exists feed_publica_no_portal on public.feed_itens;
create trigger feed_publica_no_portal before insert or update of estado on public.feed_itens for each row execute function public.feed_publica_no_portal();

-- a mesma da 2.19.1, com as fontes e o assistente
create or replace function public.feed_editorial(p_estado text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.feed_editor() then jsonb_build_object('status', 'sem_permissao')
    else jsonb_build_object('status', 'ok', 'itens', coalesce((select jsonb_agg(public.feed_item_json(f, true)
        || jsonb_build_object('estado', f.estado, 'reporte_id', f.reporte_id, 'criado_em', f.criado_em, 'atualizado_em', f.atualizado_em,
                              'publicado_por', (select nome from membros where registro = f.publicado_por),
                              'retirado_em', f.retirado_em, 'fontes', f.fontes, 'via_conector', f.via_conector) order by f.atualizado_em desc)
      from feed_itens f
     where (p_estado is null or f.estado = p_estado)
       and (f.estado <> 'rascunho' or f.reporte_id is null)), '[]')) end $$;

revoke execute on function public.feed_proposta_json(public.feed_itens) from public, anon, authenticated;
revoke execute on function public.feed_pode_propor(), public.feed_proposta_salvar(jsonb), public.feed_propostas(uuid), public.feed_editorial(text) from public, anon;
grant execute on function public.feed_pode_propor(), public.feed_proposta_salvar(jsonb), public.feed_propostas(uuid), public.feed_editorial(text) to authenticated;

insert into public.migracoes (id, descricao) values ('3.2.0_4_feed_e_sinalizacao_pelo_conector',
  'SOMA 3.2.0: pelo assistente, histórias e reportagens vão para a mesa editorial do feed, e a sinalização do reporte guarda por onde chegou')
on conflict (id) do nothing;
