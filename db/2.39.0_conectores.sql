begin;

drop function if exists public.conector_limite_erro(text, integer);

-- ============================================================
-- 2.39.0: os conectores de IA (o Muse e outros clientes MCP)
--
-- A função mcp (supabase/functions/mcp) lê e escreve no SOMA com o
-- token OAuth da pessoa, que o Supabase Auth emite com o claim
-- client_id. As regras de acesso são as de sempre (RLS e as funções
-- do banco): o conector faz o que a pessoa faria no portal, nada a mais.
-- Esta migração acrescenta duas coisas, que só valem quando o pedido
-- vem de um conector:
--
-- 1. O rastro. via_conector (o nome do conector, ex.: "Muse") e
--    via_conector_em nas tabelas que o conector escreve: o histórico e
--    os comentários dos cartões, os cartões, os eventos, as respostas
--    aos convites, os marcos, as ausências e o status do dia. Quem
--    escreve pelo portal deixa as duas colunas vazias; o portal mostra
--    "via Muse" onde estiverem preenchidas.
--
-- 2. Os limites, contra um assistente em laço ou induzido por um
--    texto que ele leu. Por pessoa e por hora: 30 cartões, 60
--    comentários, 300 linhas de histórico (edições), 20 eventos,
--    20 marcos e ausências; e no máximo 30 convidados da equipe e 10
--    de fora por evento criado ou mudado pelo conector. Estourou, o
--    banco recusa com uma mensagem que começa com "limite_conector:".
--    Evento maior que isso, pelo portal.
--
-- 3. O e-mail (email_aviso_enviar, só Liderança e admin) e o bucket
--    das artes (conector-artes, só quem entra no Studio), seções 4 e 5.
--
-- Pré-requisitos: 15.0 (atividades), 2.17.0 (cartões com pessoas),
-- 28.0 (agenda). As tabelas que faltarem são puladas com um aviso.
-- ============================================================

-- ------------------------------------------------------------
-- 1. QUEM ESTÁ CHAMANDO
-- ------------------------------------------------------------

-- O client_id do token, ou nulo (sessão do portal, service role, cron).
-- Lê o mesmo request.jwt.claims que o auth.jwt() do Supabase lê.
create or replace function public.conector_atual()
returns text language sql stable set search_path = public as $$
  select nullif(coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'client_id', '')
$$;
comment on function public.conector_atual() is
  'O client_id do conector OAuth (Muse, Claude…) que fez o pedido, ou nulo quando é o portal. 2.39.0.';

-- O nome com que o conector se registrou (client_name no Supabase Auth).
-- A tabela do Auth muda de versão para versão: qualquer erro vira "conector".
create or replace function public.conector_rotulo()
returns text language plpgsql stable security definer set search_path = public as $$
declare v_id text := public.conector_atual(); v_nome text;
begin
  if v_id is null then return null; end if;
  begin
    execute 'select c.client_name from auth.oauth_clients c
              where c.id::text = $1 or to_jsonb(c) ->> ''client_id'' = $1 limit 1'
      into v_nome using v_id;
  exception when others then v_nome := null;
  end;
  return left(coalesce(nullif(btrim(v_nome), ''), 'conector'), 60);
end $$;
comment on function public.conector_rotulo() is
  'O nome do conector que fez o pedido (ex.: Muse), para o rastro "via"; nulo quando é o portal. 2.39.0.';

revoke all on function public.conector_rotulo() from public, anon;
grant execute on function public.conector_atual(), public.conector_rotulo() to authenticated;

-- ------------------------------------------------------------
-- 2. O RASTRO
-- ------------------------------------------------------------

-- Toda escrita marca de onde veio: pelo conector, o nome e a hora;
-- pelo portal, vazio (a última mudança foi de gente, no portal).
create or replace function public.conector_marcar()
returns trigger language plpgsql set search_path = public as $$
begin
  new.via_conector := public.conector_rotulo();
  new.via_conector_em := case when new.via_conector is null then null else now() end;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['atividades','atividade_log','atividade_comentarios','eventos',
                           'evento_participantes','calendario_itens','agenda_ausencias','status_membro'] loop
    if to_regclass('public.' || t) is null then
      raise notice 'Sem a tabela %: fica sem o rastro do conector.', t;
      continue;
    end if;
    execute format('alter table public.%I add column if not exists via_conector text', t);
    execute format('alter table public.%I add column if not exists via_conector_em timestamptz', t);
    execute format('comment on column public.%I.via_conector is %L', t,
      'O conector de IA (ex.: Muse) que fez a última escrita desta linha; nulo quando foi pelo portal. 2.39.0.');
    execute format('drop trigger if exists conector_marcar on public.%I', t);
    execute format('create trigger conector_marcar before insert or update on public.%I
                    for each row execute function public.conector_marcar()', t);
  end loop;
end $$;

-- ------------------------------------------------------------
-- 3. OS LIMITES
-- ------------------------------------------------------------

create or replace function public.conector_limite_erro(p_oque text, p_limite integer, p_por_hora boolean default true)
returns void language plpgsql as $$
begin
  raise exception using errcode = 'P0001',
    message = format('limite_conector: no máximo %s %s%s pelo conector. %s', p_limite, p_oque,
      case when p_por_hora then ' por hora' else '' end,
      case when p_por_hora then 'Espere um pouco ou use o portal.' else 'Para mais que isso, use o portal.' end);
end $$;

-- Quantas linhas a pessoa escreveu pelo conector na última hora, numa tabela.
create or replace function public.conector_limite()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_reg integer := public.portal_registro_atual();
  v_n   integer;
begin
  if public.conector_atual() is null then return new; end if;
  if tg_table_name = 'atividades' then
    select count(*) into v_n from atividades
     where criado_por = v_reg and via_conector is not null and criado_em > now() - interval '1 hour';
    if v_n >= 30 then perform public.conector_limite_erro('cartões criados', 30); end if;
  elsif tg_table_name = 'atividade_comentarios' then
    select count(*) into v_n from atividade_comentarios
     where registro = v_reg and via_conector is not null and criado_em > now() - interval '1 hour';
    if v_n >= 60 then perform public.conector_limite_erro('comentários', 60); end if;
  elsif tg_table_name = 'atividade_log' then
    select count(*) into v_n from atividade_log
     where registro = v_reg and via_conector_em > now() - interval '1 hour';
    if v_n >= 300 then perform public.conector_limite_erro('mudanças em cartões', 300); end if;
  elsif tg_table_name = 'eventos' then
    -- as ocorrências de uma série nascem com serie_id de outro evento: contam como um
    if new.serie_id is null or new.serie_id = new.id then
      select count(*) into v_n from eventos
       where owner_registro = v_reg and via_conector_em > now() - interval '1 hour'
         and (serie_id is null or serie_id = id);
      if v_n >= 20 then perform public.conector_limite_erro('eventos', 20); end if;
    end if;
  elsif tg_table_name = 'email_programados' then
    select count(*) into v_n from email_programados
     where criado_por = (select nome from membros where registro = v_reg) and via_conector_em > now() - interval '1 hour';
    if v_n >= 5 then perform public.conector_limite_erro('e-mails', 5); end if;
  elsif tg_table_name in ('calendario_itens', 'agenda_ausencias') then
    select (select count(*) from calendario_itens where via_conector_em > now() - interval '1 hour' and registro = v_reg)
         + (select count(*) from agenda_ausencias where via_conector_em > now() - interval '1 hour' and registro = v_reg)
      into v_n;
    if v_n >= 20 then perform public.conector_limite_erro('marcos e ausências', 20); end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['atividades','atividade_comentarios','atividade_log','eventos',
                           'calendario_itens','agenda_ausencias'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists conector_limite on public.%I', t);
    -- antes do conector_marcar não importa: a contagem é das linhas que já estão lá
    execute format('create trigger conector_limite before insert on public.%I
                    for each row execute function public.conector_limite()', t);
  end loop;
end $$;

-- Convidados por evento: confere depois do comando, com todos os
-- convidados já inseridos (o insert ... select da agenda põe todos de uma vez).
create or replace function public.conector_convidados()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ev uuid; v_n integer;
begin
  if public.conector_atual() is null then return null; end if;
  if tg_table_name = 'evento_participantes' then
    for v_ev, v_n in
      select p.evento_id, count(*) from evento_participantes p
       where p.evento_id in (select distinct evento_id from novos) group by p.evento_id
    loop
      if v_n > 31 then -- 30 convidados e quem organiza
        perform public.conector_limite_erro('convidados da equipe por evento (o pedido tinha ' || (v_n - 1) || ')', 30, false);
      end if;
    end loop;
  else
    for v_ev, v_n in
      select x.evento_id, count(*) from evento_externos x
       where x.evento_id in (select distinct evento_id from novos) group by x.evento_id
    loop
      if v_n > 10 then perform public.conector_limite_erro('convidados de fora por evento', 10, false); end if;
    end loop;
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['evento_participantes','evento_externos'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists conector_convidados on public.%I', t);
    execute format('create trigger conector_convidados after insert on public.%I
                    referencing new table as novos for each statement
                    execute function public.conector_convidados()', t);
  end loop;
end $$;

-- ------------------------------------------------------------
-- 4. E-MAIL: SÓ A LIDERANÇA
--    Um aviso por e-mail, agora, para pessoas, grupos ou a equipe
--    toda, pela mesma fila do Full mailer (email_programados, que a
--    notificar-email esvazia a cada minuto). Quem manda: papel
--    Liderança (pelo grupo) ou admin. A regra é daqui, do banco: o
--    conector não consegue mandar e-mail por quem não é da Liderança,
--    nem chamando a API direto. Pelo conector, até 5 por hora.
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.email_programados') is null then
    raise notice 'Sem a 30.0 (email_programados): o e-mail pelo conector fica para depois.';
    return;
  end if;
  execute $f$
    create or replace function public.email_aviso_pode()
    returns boolean language plpgsql stable security definer set search_path = public as $g$
    declare v text[];
    begin
      begin
        v := public.papeis_atuais();
      exception when undefined_function then
        v := array[public.papel_atual()];
      end;
      return coalesce(v && array['admin','lideranca'], false);
    end $g$
  $f$;
  execute $f$
    create or replace function public.email_aviso_enviar(p jsonb)
    returns jsonb language plpgsql volatile security definer set search_path = public as $g$
    declare
      v_quem    text := (select nome from membros where registro = public.portal_registro_atual());
      v_todos   boolean := coalesce((p->>'todos')::boolean, false);
      v_grupos  integer[] := '{}';
      v_regs    integer[] := '{}';
      v_id      uuid;
      v_n       integer;
    begin
      if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
      if not public.email_aviso_pode() then return jsonb_build_object('status','sem_permissao'); end if;
      if coalesce(btrim(p->>'assunto'), '') = '' then return jsonb_build_object('status','invalido','campo','assunto'); end if;
      if coalesce(p->>'html', '') = '' then return jsonb_build_object('status','invalido','campo','html'); end if;
      if coalesce(btrim(p->>'remetente_nome'), '') = '' then return jsonb_build_object('status','invalido','campo','remetente'); end if;
      select coalesce(array_agg(distinct v::integer), '{}') into v_grupos
        from jsonb_array_elements_text(case when jsonb_typeof(p->'grupos') = 'array' then p->'grupos' else '[]' end) t(v)
       where v ~ '^\d+$';
      select coalesce(array_agg(distinct v::integer), '{}') into v_regs
        from jsonb_array_elements_text(case when jsonb_typeof(p->'registros') = 'array' then p->'registros' else '[]' end) t(v)
       where v ~ '^\d+$';
      if not v_todos and cardinality(v_grupos) = 0 and cardinality(v_regs) = 0 then
        return jsonb_build_object('status','invalido','campo','destino');
      end if;
      select count(*) into v_n from public.email_destino_membros(v_todos, v_grupos, v_regs) d where d.email is not null;
      if v_n = 0 then return jsonb_build_object('status','sem_destinatarios'); end if;
      insert into email_programados (assunto, remetente, remetente_nome, html, texto, todos, grupos, registros, enviar_em, criado_por)
      values (left(btrim(p->>'assunto'), 200), coalesce(nullif(p->>'remetente',''), 'outro'), left(btrim(p->>'remetente_nome'), 80),
              p->>'html', coalesce(p->>'texto', ''), v_todos, v_grupos, v_regs, now(), v_quem)
      returning id into v_id;
      return jsonb_build_object('status','ok','id',v_id,'destinatarios',v_n);
    end $g$
  $f$;
  execute 'revoke all on function public.email_aviso_enviar(jsonb) from public, anon';
  execute 'revoke all on function public.email_aviso_pode() from public, anon';
  execute 'grant execute on function public.email_aviso_enviar(jsonb), public.email_aviso_pode() to authenticated';
  execute 'comment on function public.email_aviso_enviar(jsonb) is ' || quote_literal(
    'Um aviso por e-mail, agora, pela fila do Full mailer. Só Liderança e admin. 2.39.0.');

  -- o rastro e o limite também no e-mail
  execute 'alter table public.email_programados add column if not exists via_conector text';
  execute 'alter table public.email_programados add column if not exists via_conector_em timestamptz';
  execute 'drop trigger if exists conector_marcar on public.email_programados';
  execute 'create trigger conector_marcar before insert or update on public.email_programados
           for each row execute function public.conector_marcar()';
  execute 'drop trigger if exists conector_limite on public.email_programados';
  execute 'create trigger conector_limite before insert on public.email_programados
           for each row execute function public.conector_limite()';
end $$;

-- ------------------------------------------------------------
-- 5. ARTES: SÓ QUEM ENTRA NO STUDIO
--    A função mcp desenha a arte (convite ou comunicado quadrado, na
--    linha da marca)
--    e guarda o PNG no bucket conector-artes, na pasta da pessoa
--    (<id da conta>/...). Gravar ali exige studio_pode_acessar() (23.0):
--    quem não entra no Studio não gera arte, nem pela API. A leitura é
--    pública, para o link funcionar no WhatsApp: o arquivo tem nome
--    aleatório e é só a arte, feita para circular.
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Sem o Storage: o bucket conector-artes fica para depois.';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('conector-artes', 'conector-artes', true, 5242880, array['image/png'])
  on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/png'];

  if to_regprocedure('public.studio_pode_acessar()') is null then
    raise notice 'Sem a 23.0 (studio_pode_acessar): ninguém grava no bucket conector-artes até ela existir.';
    return;
  end if;
  execute 'drop policy if exists conector_artes_gravar on storage.objects';
  execute $f$
    create policy conector_artes_gravar on storage.objects for insert to authenticated
      with check (bucket_id = 'conector-artes'
                  and (storage.foldername(name))[1] = auth.uid()::text
                  and public.studio_pode_acessar())
  $f$;
  execute 'drop policy if exists conector_artes_ler on storage.objects';
  execute $f$
    create policy conector_artes_ler on storage.objects for select to authenticated
      using (bucket_id = 'conector-artes' and (storage.foldername(name))[1] = auth.uid()::text)
  $f$;
  execute 'drop policy if exists conector_artes_apagar on storage.objects';
  execute $f$
    create policy conector_artes_apagar on storage.objects for delete to authenticated
      using (bucket_id = 'conector-artes' and (storage.foldername(name))[1] = auth.uid()::text)
  $f$;
end $$;

insert into public.migracoes(id, descricao) values ('2.39.0_conectores',
  'Conectores de IA (MCP): o rastro via_conector, os limites, o e-mail da Liderança e o bucket das artes do Studio')
on conflict (id) do nothing;
commit;
