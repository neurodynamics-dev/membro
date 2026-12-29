-- ============================================================
-- SOMA 3.2.0, PARTE 1: O CONECTOR GANHA TRACKERS E PROPOSTAS DE TREINAMENTO
--
--   . trackers: os cartões de acompanhamento que a pessoa cria pelo assistente
--     de IA (ingresso, prazo, checklist, agenda, etapas). São dela: ninguém
--     mais lê, a não ser a Liderança, e só quando o tracker nasceu de um evento,
--     de uma atividade ou de uma solicitação que ela já vê no portal.
--     A tabela não tem acesso direto; tudo passa pelas três funções.
--   . conector-trackers: o bucket das imagens. O arquivo só nasce quando a
--     pessoa pede um link para compartilhar.
--   . Proposta de treinamento: todo membro ativo cria e edita o próprio
--     rascunho e manda para a revisão. Publicar, atribuir, arquivar e excluir
--     continuam com quem gere os treinamentos.
-- Pré-requisitos: v24, 2.43.0 e 3.0.0_*. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.acesso_barrado(boolean,boolean)') is null or to_regprocedure('public.pedido_ver(text)') is null then
    raise exception using message = 'Falta aplicar as db/3.0.0_* antes desta migração.'; end if;
  if to_regprocedure('public.conector_marcar()') is null then
    raise exception using message = 'Falta aplicar a db/2.43.0 antes desta migração.'; end if;
  if to_regprocedure('public.treinamento_problemas(jsonb)') is null then
    raise exception using message = 'Falta aplicar a db/v24 antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

-- ============================================================
-- 1. TRACKERS
-- ============================================================
create table if not exists public.trackers (
  id              uuid primary key default gen_random_uuid(),
  registro        integer not null references public.membros(registro) on delete cascade,
  tipo            text not null check (tipo in ('ticket', 'prazo', 'checklist', 'agenda', 'status')),
  dados           jsonb not null check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 32768),
  evento_id       uuid references public.eventos(id) on delete set null,
  atividade_id    uuid references public.atividades(id) on delete set null,
  protocolo       text,
  via_conector    text,
  via_conector_em timestamptz,
  arquivado_em    timestamptz,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);
comment on table public.trackers is 'Cartões de acompanhamento criados pelo conector de IA. Só por tracker_salvar, tracker_ler e trackers_meus.';
create index if not exists idx_trackers_registro on public.trackers (registro, atualizado_em desc);
alter table public.trackers enable row level security;
revoke all on public.trackers from public, anon, authenticated;

drop trigger if exists conector_marcar on public.trackers;
create trigger conector_marcar before insert or update on public.trackers for each row execute function public.conector_marcar();

-- de quem é, ou da Liderança que já vê a origem
create or replace function public.tracker_posso(t public.trackers)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(t.registro = public.portal_registro_atual(), false)
      or (public.papel_atual() in ('admin', 'lideranca') and (
            (t.evento_id is not null and public.agenda_pode_ver(t.evento_id))
         or (t.atividade_id is not null and public.posso_ver_atividade(t.atividade_id))
         or (t.protocolo is not null and public.pedido_ver(t.protocolo) ->> 'status' = 'ok')))
$$;
revoke execute on function public.tracker_posso(public.trackers) from public, anon, authenticated;

create or replace function public.tracker_json(t public.trackers)
returns jsonb language sql stable security definer set search_path = public as $$
  select t.dados || jsonb_build_object('id', t.id, 'tipo', t.tipo, 'evento_id', t.evento_id, 'protocolo', t.protocolo,
    'tarefa_codigo', (select codigo from atividades where id = t.atividade_id), 'meu', t.registro = public.portal_registro_atual(),
    'arquivado', t.arquivado_em is not null, 'criado_em', t.criado_em, 'atualizado_em', t.atualizado_em)
$$;
revoke execute on function public.tracker_json(public.trackers) from public, anon, authenticated;

-- p: {id?, tipo, dados, evento_id?, tarefa_codigo?, protocolo?, marcar?: [{id, feito}], arquivar?}
-- Na edição, dados entra por cima do que há (só as chaves que vieram), e marcar
-- mexe item a item: dois toques ao mesmo tempo não desfazem um ao outro.
create or replace function public.tracker_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); t trackers; m jsonb;
  v_ev uuid := nullif(p ->> 'evento_id', '')::uuid; v_atv uuid; v_prot text := upper(nullif(btrim(p ->> 'protocolo'), ''));
  v_dados jsonb := coalesce(p -> 'dados', '{}'::jsonb); v_itens jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_reg is null then return jsonb_build_object('status', 'sem_ficha'); end if;
  if jsonb_typeof(v_dados) is distinct from 'object' or pg_column_size(v_dados) > 32768 then return jsonb_build_object('status', 'invalido', 'campo', 'dados'); end if;

  if nullif(p ->> 'id', '') is null then
    if coalesce(p ->> 'tipo', '') not in ('ticket', 'prazo', 'checklist', 'agenda', 'status') then return jsonb_build_object('status', 'invalido', 'campo', 'tipo'); end if;
    if nullif(btrim(v_dados ->> 'titulo'), '') is null then return jsonb_build_object('status', 'invalido', 'campo', 'titulo'); end if;
    -- a origem só entra se a pessoa a vê; o que não existe e o que é de outro respondem igual
    if v_ev is not null and not coalesce(public.agenda_pode_ver(v_ev), false) then return jsonb_build_object('status', 'nao_encontrado', 'campo', 'evento_id'); end if;
    if nullif(p ->> 'tarefa_codigo', '') is not null then
      select id into v_atv from atividades where codigo = upper(btrim(p ->> 'tarefa_codigo'));
      if v_atv is null or not public.posso_ver_atividade(v_atv) then return jsonb_build_object('status', 'nao_encontrado', 'campo', 'tarefa_codigo'); end if;
    end if;
    if v_prot is not null and public.pedido_ver(v_prot) ->> 'status' <> 'ok' then return jsonb_build_object('status', 'nao_encontrado', 'campo', 'protocolo'); end if;
    if (select count(*) from trackers where registro = v_reg and criado_em > now() - interval '1 hour') >= 60 then return jsonb_build_object('status', 'muitos'); end if;
    insert into trackers (registro, tipo, dados, evento_id, atividade_id, protocolo)
    values (v_reg, p ->> 'tipo', v_dados, v_ev, v_atv, v_prot) returning * into t;
    return jsonb_build_object('status', 'ok', 'tracker', public.tracker_json(t));
  end if;

  select * into t from trackers where id = (p ->> 'id')::uuid for update;
  if not found or not public.tracker_posso(t) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if v_dados ? 'titulo' and nullif(btrim(v_dados ->> 'titulo'), '') is null then return jsonb_build_object('status', 'invalido', 'campo', 'titulo'); end if;
  if coalesce(p ->> 'tipo', t.tipo) not in ('ticket', 'prazo', 'checklist', 'agenda', 'status') then return jsonb_build_object('status', 'invalido', 'campo', 'tipo'); end if;
  v_dados := t.dados || v_dados;
  if jsonb_typeof(p -> 'marcar') = 'array' then
    v_itens := case when jsonb_typeof(v_dados -> 'itens') = 'array' then v_dados -> 'itens' else '[]'::jsonb end;
    for m in select * from jsonb_array_elements(p -> 'marcar') loop
      if not exists (select 1 from jsonb_array_elements(v_itens) i where i ->> 'id' = m ->> 'id') then return jsonb_build_object('status', 'invalido', 'campo', 'marcar'); end if;
      select jsonb_agg(case when i ->> 'id' = m ->> 'id' then i || jsonb_build_object('feito', coalesce((m ->> 'feito')::boolean, true)) else i end order by o)
        into v_itens from jsonb_array_elements(v_itens) with ordinality x(i, o);
    end loop;
    v_dados := v_dados || jsonb_build_object('itens', v_itens);
  end if;
  if pg_column_size(v_dados) > 32768 then return jsonb_build_object('status', 'invalido', 'campo', 'dados'); end if;
  update trackers set dados = v_dados, tipo = coalesce(p ->> 'tipo', tipo), atualizado_em = clock_timestamp(),
         arquivado_em = case when p ? 'arquivar' then case when (p ->> 'arquivar')::boolean then coalesce(arquivado_em, now()) end else arquivado_em end
   where id = t.id returning * into t;
  return jsonb_build_object('status', 'ok', 'tracker', public.tracker_json(t));
end $$;

create or replace function public.tracker_ler(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); t trackers;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into t from trackers where id = p_id;
  if not found or not public.tracker_posso(t) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'tracker', public.tracker_json(t));
end $$;

create or replace function public.trackers_meus(p_tipo text default null, p_arquivados boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  return jsonb_build_object('status', 'ok', 'trackers', coalesce((select jsonb_agg(public.tracker_json(x) order by x.atualizado_em desc) from (
    select * from trackers t where t.registro = public.portal_registro_atual() and (p_tipo is null or t.tipo = p_tipo)
       and (t.arquivado_em is not null) = coalesce(p_arquivados, false) order by t.atualizado_em desc limit 200) x), '[]'::jsonb));
end $$;

revoke execute on function public.tracker_salvar(jsonb), public.tracker_ler(uuid), public.trackers_meus(text, boolean) from public, anon;
grant execute on function public.tracker_salvar(jsonb), public.tracker_ler(uuid), public.trackers_meus(text, boolean) to authenticated;

-- ============================================================
-- 2. AS IMAGENS, QUANDO A PESSOA PEDE UM LINK
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('conector-trackers', 'conector-trackers', true, 5242880, array['image/png'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- cada um só na própria pasta; ler e trocar também (o PNG do tracker é regravado no mesmo lugar)
drop policy if exists conector_trackers_gravar on storage.objects;
create policy conector_trackers_gravar on storage.objects for insert to authenticated
  with check (bucket_id = 'conector-trackers' and (storage.foldername(name))[1] = (select auth.uid())::text and public.acesso_barrado() is null);
drop policy if exists conector_trackers_ler on storage.objects;
create policy conector_trackers_ler on storage.objects for select to authenticated
  using (bucket_id = 'conector-trackers' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists conector_trackers_trocar on storage.objects;
create policy conector_trackers_trocar on storage.objects for update to authenticated
  using (bucket_id = 'conector-trackers' and (storage.foldername(name))[1] = (select auth.uid())::text and public.acesso_barrado() is null)
  with check (bucket_id = 'conector-trackers' and (storage.foldername(name))[1] = (select auth.uid())::text and public.acesso_barrado() is null);
drop policy if exists conector_trackers_apagar on storage.objects;
create policy conector_trackers_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'conector-trackers' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ============================================================
-- 3. PROPOSTA DE TREINAMENTO
-- ============================================================
alter table public.treinamentos add column if not exists proposto_em timestamptz;
comment on column public.treinamentos.proposto_em is 'Quando quem criou mandou o rascunho para a revisão (treinamento_proposta_enviar).';

-- o rascunho é de quem criou enquanto nunca foi publicado
create or replace function public.treinamento_proposta_minha(t public.treinamentos)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(t.criado_por = public.portal_registro_atual() and t.status = 'rascunho' and t.revisao_atual is null, false) $$;
revoke execute on function public.treinamento_proposta_minha(public.treinamentos) from public, anon, authenticated;

-- p: {id?, titulo, resumo, categoria, carga_horaria_min, conteudo: {modulos}, notas}
create or replace function public.treinamento_proposta_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); v_id uuid := nullif(p ->> 'id', '')::uuid;
  t treinamentos; v_num integer; v_rev treinamento_revisoes; v_min integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_reg is null then return jsonb_build_object('status', 'sem_ficha'); end if;
  if (v_id is null or p ? 'titulo') and nullif(btrim(p ->> 'titulo'), '') is null then return jsonb_build_object('status', 'invalido', 'campo', 'titulo'); end if;
  if coalesce(p ->> 'carga_horaria_min', '') !~ '^\d{0,5}$' then return jsonb_build_object('status', 'invalido', 'campo', 'carga_horaria_min'); end if;
  v_min := nullif(p ->> 'carga_horaria_min', '')::integer;
  if v_min is not null and v_min not between 1 and 60000 then return jsonb_build_object('status', 'invalido', 'campo', 'carga_horaria_min'); end if;
  if p ? 'conteudo' and (jsonb_typeof(p -> 'conteudo' -> 'modulos') is distinct from 'array' or pg_column_size(p -> 'conteudo') > 1048576) then
    return jsonb_build_object('status', 'invalido', 'campo', 'conteudo'); end if;

  if v_id is null then
    if (select count(*) from treinamentos where criado_por = v_reg and criado_em > now() - interval '1 hour') >= 10 then return jsonb_build_object('status', 'muitos'); end if;
    perform pg_advisory_xact_lock(hashtext('treinamentos_numero'));
    select coalesce(max(numero), 0) + 1 into v_num from treinamentos;
    insert into treinamentos (numero, titulo, resumo, categoria, carga_horaria_min, responsavel, criado_por)
    values (v_num, btrim(p ->> 'titulo'), nullif(btrim(p ->> 'resumo'), ''), nullif(btrim(p ->> 'categoria'), ''), v_min, v_reg, v_reg) returning * into t;
    insert into treinamento_revisoes (treinamento_id, conteudo, notas, criado_por)
    values (t.id, coalesce(p -> 'conteudo', '{"modulos":[]}'::jsonb), nullif(p ->> 'notas', ''), v_reg) returning * into v_rev;
  else
    select * into t from treinamentos where id = v_id for update;
    if not found or not public.treinamento_proposta_minha(t) then return jsonb_build_object('status', 'nao_encontrado'); end if;
    update treinamentos set
      titulo = case when p ? 'titulo' then btrim(p ->> 'titulo') else titulo end,
      resumo = case when p ? 'resumo' then nullif(btrim(p ->> 'resumo'), '') else resumo end,
      categoria = case when p ? 'categoria' then nullif(btrim(p ->> 'categoria'), '') else categoria end,
      carga_horaria_min = case when p ? 'carga_horaria_min' then v_min else carga_horaria_min end
     where id = v_id returning * into t;
    update treinamento_revisoes set conteudo = coalesce(p -> 'conteudo', conteudo), notas = case when p ? 'notas' then nullif(p ->> 'notas', '') else notas end
     where treinamento_id = v_id and status = 'rascunho' returning * into v_rev;
    if not found then
      insert into treinamento_revisoes (treinamento_id, conteudo, notas, criado_por)
      values (v_id, coalesce(p -> 'conteudo', '{"modulos":[]}'::jsonb), nullif(p ->> 'notas', ''), v_reg) returning * into v_rev;
    end if;
  end if;
  return jsonb_build_object('status', 'ok', 'id', t.id, 'codigo', t.codigo, 'proposto_em', t.proposto_em, 'problemas', to_jsonb(public.treinamento_problemas(v_rev.conteudo)));
end $$;

-- sem p_id, a lista das propostas da pessoa; com ele, uma inteira
create or replace function public.treinamento_propostas(p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if p_id is not null and not exists (select 1 from treinamentos t where t.id = p_id and public.treinamento_proposta_minha(t)) then
    return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'propostas', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'codigo', t.codigo, 'titulo', t.titulo,
      'resumo', t.resumo, 'categoria', t.categoria, 'carga_horaria_min', t.carga_horaria_min, 'proposto_em', t.proposto_em, 'criado_em', t.criado_em, 'atualizado_em', t.atualizado_em,
      'problemas', to_jsonb(public.treinamento_problemas(r.conteudo)))
      || case when p_id is null then '{}'::jsonb else jsonb_build_object('conteudo', r.conteudo, 'notas', r.notas) end order by t.criado_em desc)
    from treinamentos t left join treinamento_revisoes r on r.treinamento_id = t.id and r.status = 'rascunho'
   where (p_id is null or t.id = p_id) and public.treinamento_proposta_minha(t)), '[]'::jsonb));
end $$;

-- avisa quem gere os treinamentos. De novo no mesmo dia, só atualiza a data
create or replace function public.treinamento_proposta_enviar(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); t treinamentos; v_prob text[]; v_quem integer[];
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into t from treinamentos where id = p_id for update;
  if not found or not public.treinamento_proposta_minha(t) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  select public.treinamento_problemas(conteudo) into v_prob from treinamento_revisoes where treinamento_id = p_id and status = 'rascunho';
  if v_prob is null or cardinality(v_prob) > 0 then return jsonb_build_object('status', 'incompleto', 'problemas', to_jsonb(coalesce(v_prob, array['O treinamento não tem nenhum módulo.']))); end if;
  select coalesce(array_agg(distinct m.registro), '{}') into v_quem from membros m
   where m.registro <> v_reg and public.membro_na_equipe(m.status)
     and (m.registro = any(public.papel_ativos('pessoal')) or public.grupos_de(m.registro) && (select grupos_gestores from treinamento_config));
  if t.proposto_em is null or t.proposto_em < now() - interval '1 day' then
    perform public.notificar(v_quem, 'treinamento', 'Treinamento para revisar: ' || t.codigo, t.titulo || ', de ' || public.treinamento_meu_nome(), '#/treinamentos/' || t.codigo || '/editar');
  end if;
  update treinamentos set proposto_em = now() where id = p_id;
  return jsonb_build_object('status', 'ok', 'id', t.id, 'codigo', t.codigo, 'avisados', cardinality(v_quem));
end $$;

revoke execute on function public.treinamento_proposta_salvar(jsonb), public.treinamento_propostas(uuid), public.treinamento_proposta_enviar(uuid) from public, anon;
grant execute on function public.treinamento_proposta_salvar(jsonb), public.treinamento_propostas(uuid), public.treinamento_proposta_enviar(uuid) to authenticated;

insert into public.migracoes (id, descricao) values ('3.2.0_1_conector_trackers_e_treinamentos',
  'SOMA 3.2.0: os trackers do conector de IA, com o bucket das imagens, e a proposta de treinamento de qualquer membro')
on conflict (id) do nothing;
