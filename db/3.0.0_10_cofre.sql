-- ============================================================
-- SOMA 3.0.0 (10): A TRAVA DO COFRE
--
--   . Ver, copiar, gravar, trocar e excluir senha, código de duas etapas
--     e notas passam a ser ato de pessoa no portal: agente de IA recebe
--     so_no_portal, mesmo com o token de quem gere o cofre.
--   . Com seguranca_config.exigir_aal2 ligado, os cinco atos pedem a
--     segunda etapa recente (precisa_aal2). Desligado, nada muda para
--     quem usa o portal.
--   . Mudar quem gere o cofre (cofre_config) também só pelo portal. E as
--     configurações voltam a salvar: a 27.0 deixou o gatilho sem poder
--     chamar a função que carimba o nome.
--
-- As cinco funções são as da 27.0, letra por letra, com a pergunta
-- acesso_barrado(true, true) antes de tudo. A lista, as pendências e o
-- registro de uso não devolvem segredo e ficam como estão.
--
-- PARA VOLTAR: está no fim deste arquivo, comentado.
--
-- Pré-requisito: 27.0 (cofre) e 3.0.0_1. Não depende da 8 nem da 9, e
-- pode entrar antes das telas novas. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.cofre_revelar(uuid,text,text)') is null then raise exception using message = 'Falta aplicar a 27.0 (db/v27_cofre.sql) antes desta migração.'; end if;
  if to_regprocedure('public.acesso_barrado(boolean,boolean)') is null then raise exception using message = 'Falta aplicar a db/3.0.0_1_sistemas_e_fluxos.sql antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

-- ============================================================
-- 1. LER O SEGREDO
-- ============================================================
create or replace function public.cofre_revelar(p_id uuid, p_campo text default 'senha', p_acao text default 'copiar')
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  c     public.cofre_credenciais;
  v_seg uuid;
  v_val text;
  v_b   text;
begin
  v_b := public.acesso_barrado(true, true);
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if p_campo not in ('senha','anterior','notas') or p_acao not in ('ver','copiar') then
    return jsonb_build_object('status','invalido');
  end if;
  select * into c from cofre_credenciais where id = p_id;
  if not found or public.cofre_via(c) is null then return jsonb_build_object('status','nao_encontrado'); end if;
  if p_campo = 'anterior' then
    if not public.cofre_mantem(c) then return jsonb_build_object('status','sem_permissao'); end if;
    if c.senha_anterior_ate is null or c.senha_anterior_ate <= now() then return jsonb_build_object('status','vazio'); end if;
  end if;
  v_seg := case p_campo when 'senha' then c.senha_id when 'anterior' then c.senha_anterior_id else c.notas_id end;
  if v_seg is null then return jsonb_build_object('status','vazio'); end if;
  v_val := public.cofre_segredo(v_seg);
  if v_val is null then return jsonb_build_object('status','vazio'); end if;
  perform public.cofre_registrar(c.id, public.cofre_conta_nome(c),
    case when p_acao = 'ver' then 'viu_' else 'copiou_' end || p_campo, null);
  return jsonb_build_object('status','ok','valor',v_val);
end $$;

create or replace function public.cofre_codigo(p_id uuid)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  c     public.cofre_credenciais;
  v_k   bytea;
  v_t   bigint := floor(extract(epoch from clock_timestamp()))::bigint;
  v_b   text;
begin
  v_b := public.acesso_barrado(true, true);
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into c from cofre_credenciais where id = p_id;
  if not found or public.cofre_via(c) is null then return jsonb_build_object('status','nao_encontrado'); end if;
  if c.totp_id is null then return jsonb_build_object('status','sem_totp'); end if;
  v_k := public.cofre_base32(public.cofre_segredo(c.totp_id));
  if v_k is null then return jsonb_build_object('status','totp_invalido'); end if;
  perform public.cofre_registrar(c.id, public.cofre_conta_nome(c), 'codigo', null);
  return jsonb_build_object('status','ok',
    'codigo', public.cofre_totp_calc(v_k, v_t / c.totp_periodo, c.totp_digitos, c.totp_algoritmo),
    'restante', c.totp_periodo - (v_t % c.totp_periodo), 'periodo', c.totp_periodo, 'digitos', c.totp_digitos);
end $$;

-- ============================================================
-- 2. GRAVAR, TROCAR E EXCLUIR O SEGREDO
--    Quem escreve em cofre_salvar também escolhe quem usa a conta: por
--    isso a trava vale para a função inteira, e não só para a senha.
-- ============================================================
create or replace function public.cofre_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_id     uuid := nullif(p->>'id', '')::uuid;
  c        public.cofre_credenciais;
  v_gest   boolean := public.cofre_gestor();
  v_nova   boolean := v_id is null;
  v_item   uuid := nullif(p->>'item_id', '')::uuid;
  v_url    text := nullif(trim(coalesce(p->>'url', '')), '');
  v_senha  text := p->>'senha';
  v_notas  text := p->>'notas';
  v_totp   jsonb := p->'totp';
  v_seg    text;
  v_desc   text;
  v_mud    text[] := '{}';
  r        jsonb := jsonb_build_object('status','invalido');
  v_grupos integer[];
  v_resp   integer[];
  v_b   text;
begin
  v_b := public.acesso_barrado(true, true);
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_nova then
    if not v_gest then return jsonb_build_object('status','sem_permissao'); end if;
    if v_item is null or not exists (select 1 from itens_de_acesso where id = v_item) then
      return r || '{"campo":"item_id"}';
    end if;
  else
    select * into c from cofre_credenciais where id = v_id for update;
    if not found then return jsonb_build_object('status','nao_encontrado'); end if;
    if not public.cofre_mantem(c) then return jsonb_build_object('status','sem_permissao'); end if;
    -- quem só mantém não mexe em quem usa, em quem mantém, no prazo nem no acesso do catálogo
    if not v_gest and (p ? 'grupos' or p ? 'responsaveis' or p ? 'rotacao_dias' or p ? 'item_id' or p ? 'ativo') then
      return jsonb_build_object('status','sem_permissao','campo','gestao');
    end if;
  end if;

  if p ? 'url' and v_url is not null and v_url !~* '^https?://[^\s]+$' then return r || '{"campo":"url"}'; end if;
  if length(coalesce(p->>'rotulo', '')) > 80 then return r || '{"campo":"rotulo"}'; end if;
  if length(coalesce(p->>'usuario', '')) > 200 then return r || '{"campo":"usuario"}'; end if;
  if length(coalesce(p->>'instrucoes', '')) > 2000 then return r || '{"campo":"instrucoes"}'; end if;
  if v_senha is not null and (length(v_senha) = 0 or length(v_senha) > 500) then return r || '{"campo":"senha"}'; end if;
  if v_senha is not null and not v_nova then
    return jsonb_build_object('status','invalido','campo','senha','motivo','use cofre_trocar_senha');
  end if;
  if length(coalesce(v_notas, '')) > 5000 then return r || '{"campo":"notas"}'; end if;
  if p ? 'rotacao_dias' and jsonb_typeof(p->'rotacao_dias') <> 'null'
     and ((p->>'rotacao_dias') !~ '^\d+$' or (p->>'rotacao_dias')::integer > 3650) then
    return r || '{"campo":"rotacao_dias"}';
  end if;
  if jsonb_typeof(v_totp) = 'object' then
    v_seg := upper(regexp_replace(coalesce(v_totp->>'segredo', ''), '[\s=-]', '', 'g'));
    if public.cofre_base32(v_seg) is null or length(v_seg) < 16 then return r || '{"campo":"totp"}'; end if;
    if coalesce(v_totp->>'digitos', '6') not in ('6','7','8')
       or coalesce(v_totp->>'periodo', '30') not in ('15','30','60')
       or upper(coalesce(v_totp->>'algoritmo', 'SHA1')) not in ('SHA1','SHA256','SHA512') then
      return r || '{"campo":"totp"}';
    end if;
  end if;
  if p ? 'grupos' then
    select coalesce(array_agg(distinct x::integer order by x::integer), '{}') into v_grupos
      from jsonb_array_elements_text(case when jsonb_typeof(p->'grupos') = 'array' then p->'grupos' else '[]'::jsonb end) x
     where x ~ '^\d+$' and exists (select 1 from grupos where id = x::integer);
  end if;
  if p ? 'responsaveis' then
    select coalesce(array_agg(distinct x::integer order by x::integer), '{}') into v_resp
      from jsonb_array_elements_text(case when jsonb_typeof(p->'responsaveis') = 'array' then p->'responsaveis' else '[]'::jsonb end) x
     where x ~ '^\d+$' and exists (select 1 from membros where registro = x::integer);
  end if;

  if v_nova then
    insert into cofre_credenciais (item_id, rotulo, url, usuario, instrucoes, grupos, responsaveis, rotacao_dias,
                                   criado_por, criado_nome)
    values (v_item, nullif(trim(coalesce(p->>'rotulo', '')), ''), v_url, nullif(trim(coalesce(p->>'usuario', '')), ''),
            nullif(trim(coalesce(p->>'instrucoes', '')), ''), coalesce(v_grupos, '{}'), coalesce(v_resp, '{}'),
            case when p ? 'rotacao_dias' and jsonb_typeof(p->'rotacao_dias') <> 'null' then (p->>'rotacao_dias')::integer end,
            public.portal_registro_atual(), public.cofre_meu_nome())
    returning * into c;
  else
    if p ? 'rotulo'     and nullif(trim(coalesce(p->>'rotulo', '')), '') is distinct from c.rotulo         then v_mud := v_mud || 'rótulo'::text; end if;
    if p ? 'url'        and v_url is distinct from c.url                                                   then v_mud := v_mud || 'endereço'::text; end if;
    if p ? 'usuario'    and nullif(trim(coalesce(p->>'usuario', '')), '') is distinct from c.usuario       then v_mud := v_mud || 'usuário'::text; end if;
    if p ? 'instrucoes' and nullif(trim(coalesce(p->>'instrucoes', '')), '') is distinct from c.instrucoes then v_mud := v_mud || 'instruções'::text; end if;
    if p ? 'grupos'       and v_grupos is distinct from c.grupos             then v_mud := v_mud || 'grupos'::text; end if;
    if p ? 'responsaveis' and v_resp is distinct from c.responsaveis         then v_mud := v_mud || 'responsáveis'::text; end if;
    if p ? 'item_id'      and v_item is not null and v_item <> c.item_id     then v_mud := v_mud || 'acesso do catálogo'::text; end if;
    if p ? 'rotacao_dias' and (case when jsonb_typeof(p->'rotacao_dias') = 'null' then null
                                    else (p->>'rotacao_dias')::integer end) is distinct from c.rotacao_dias then
      v_mud := v_mud || 'prazo de troca'::text;
    end if;
    if p ? 'ativo' and (p->>'ativo')::boolean is distinct from c.ativo then
      v_mud := v_mud || case when (p->>'ativo')::boolean then 'reativada' else 'desativada' end;
    end if;
    update cofre_credenciais
       set rotulo       = case when p ? 'rotulo' then nullif(trim(coalesce(p->>'rotulo', '')), '') else rotulo end,
           url          = case when p ? 'url' then v_url else url end,
           usuario      = case when p ? 'usuario' then nullif(trim(coalesce(p->>'usuario', '')), '') else usuario end,
           instrucoes   = case when p ? 'instrucoes' then nullif(trim(coalesce(p->>'instrucoes', '')), '') else instrucoes end,
           grupos       = case when p ? 'grupos' then v_grupos else grupos end,
           responsaveis = case when p ? 'responsaveis' then v_resp else responsaveis end,
           rotacao_dias = case when p ? 'rotacao_dias' then
                            case when jsonb_typeof(p->'rotacao_dias') = 'null' then null else (p->>'rotacao_dias')::integer end
                          else rotacao_dias end,
           item_id      = case when p ? 'item_id' and v_item is not null
                                and exists (select 1 from itens_de_acesso where id = v_item) then v_item else item_id end,
           ativo        = case when p ? 'ativo' then coalesce((p->>'ativo')::boolean, ativo) else ativo end,
           atualizado_em = now()
     where id = c.id
    returning * into c;
  end if;

  v_desc := 'cofre: ' || public.cofre_conta_nome(c);
  -- a senha inicial (a troca de uma senha que existe é cofre_trocar_senha)
  if v_senha is not null then
    update cofre_credenciais
       set senha_id = public.cofre_guardar(null, v_senha, v_desc || ' (senha)'),
           trocada_em = now(), trocada_nome = public.cofre_meu_nome()
     where id = c.id;
  end if;
  -- o 2FA: objeto grava, nulo explícito tira
  if jsonb_typeof(v_totp) = 'object' then
    update cofre_credenciais
       set totp_id = public.cofre_guardar(totp_id, v_seg, v_desc || ' (2FA)'),
           totp_digitos = coalesce(v_totp->>'digitos', '6')::smallint,
           totp_periodo = coalesce(v_totp->>'periodo', '30')::smallint,
           totp_algoritmo = upper(coalesce(v_totp->>'algoritmo', 'SHA1'))
     where id = c.id;
    if not v_nova then v_mud := v_mud || 'código de duas etapas'::text; end if;
  elsif p ? 'totp' and jsonb_typeof(v_totp) = 'null' and c.totp_id is not null then
    perform public.cofre_apagar(c.totp_id);
    update cofre_credenciais set totp_id = null where id = c.id;
    v_mud := v_mud || 'código de duas etapas retirado'::text;
  end if;
  -- as notas secretas: texto grava, vazio tira
  if v_notas is not null then
    if trim(v_notas) = '' then
      if c.notas_id is not null then
        perform public.cofre_apagar(c.notas_id);
        update cofre_credenciais set notas_id = null where id = c.id;
        v_mud := v_mud || 'notas retiradas'::text;
      end if;
    else
      update cofre_credenciais set notas_id = public.cofre_guardar(notas_id, v_notas, v_desc || ' (notas)') where id = c.id;
      if not v_nova then v_mud := v_mud || 'notas'::text; end if;
    end if;
  end if;

  perform public.cofre_registrar(c.id, public.cofre_conta_nome(c),
    case when v_nova then 'criou' else 'editou' end,
    case when v_nova then null else nullif(array_to_string(v_mud, ', '), '') end);
  return jsonb_build_object('status','ok','id',c.id);
end $$;

create or replace function public.cofre_trocar_senha(p_id uuid, p_nova text)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  c     public.cofre_credenciais;
  v_dias integer := (select anterior_dias from cofre_config);
  v_ant uuid;
  v_b   text;
begin
  v_b := public.acesso_barrado(true, true);
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into c from cofre_credenciais where id = p_id for update;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.cofre_mantem(c) then return jsonb_build_object('status','sem_permissao'); end if;
  if p_nova is null or length(p_nova) = 0 or length(p_nova) > 500 then
    return jsonb_build_object('status','invalido','campo','senha');
  end if;
  if c.senha_id is not null and public.cofre_segredo(c.senha_id) = p_nova then
    return jsonb_build_object('status','invalido','campo','senha','motivo','igual');
  end if;
  perform public.cofre_apagar(c.senha_anterior_id);
  if c.senha_id is not null and v_dias > 0 then
    v_ant := c.senha_id;                              -- a atual vira a anterior
  else
    perform public.cofre_apagar(c.senha_id);
  end if;
  update cofre_credenciais
     set senha_anterior_id = v_ant,
         senha_anterior_ate = case when v_ant is not null then now() + make_interval(days => v_dias) end,
         senha_id = public.cofre_guardar(null, p_nova, 'cofre: ' || public.cofre_conta_nome(c) || ' (senha)'),
         trocada_em = now(), trocada_nome = public.cofre_meu_nome(), lembrado_em = null, atualizado_em = now()
   where id = p_id
  returning * into c;
  perform public.cofre_registrar(c.id, public.cofre_conta_nome(c), 'trocou', null);
  return jsonb_build_object('status','ok','vence_em',public.cofre_vence_em(c));
end $$;

create or replace function public.cofre_excluir(p_id uuid)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  c   public.cofre_credenciais;
  v_b text;
begin
  v_b := public.acesso_barrado(true, true);
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.cofre_gestor() then return jsonb_build_object('status','sem_permissao'); end if;
  select * into c from cofre_credenciais where id = p_id for update;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  perform public.cofre_registrar(c.id, public.cofre_conta_nome(c), 'excluiu', null);
  perform public.cofre_apagar(c.senha_id);
  perform public.cofre_apagar(c.senha_anterior_id);
  perform public.cofre_apagar(c.totp_id);
  perform public.cofre_apagar(c.notas_id);
  delete from cofre_credenciais where id = p_id;
  return jsonb_build_object('status','ok');
end $$;

-- ============================================================
-- 3. QUEM GERE O COFRE
--    A tela escreve direto em cofre_config. A regra da 27.0 continua (quem
--    gere muda os prazos; os grupos gestores, só admin) e a escrita passa a
--    exigir pessoa no portal: sem isto, um agente com o token de admin
--    incluiria um grupo na gestão do cofre.
-- ============================================================
drop policy if exists cofre_cfg_update on public.cofre_config;
create policy cofre_cfg_update on public.cofre_config for update to authenticated
  using (public.cofre_gestor()) with check (public.cofre_gestor() and public.ato_humano());

-- O gatilho da 27.0 chama cofre_meu_nome(), que a própria 27.0 fechou para
-- authenticated: salvar as configurações do cofre falhava para todos, com
-- "permission denied for function cofre_meu_nome". O gatilho passa a rodar
-- com o poder de quem o criou, e a função continua fechada. Corpo igual.
create or replace function public.cofre_config_carimbo()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  if new.grupos_gestores is distinct from old.grupos_gestores
     and coalesce(public.papel_atual(), '') <> 'admin' then
    raise exception using errcode = 'P0001', message = 'cofre_so_admin',
      detail = 'Só admin escolhe os grupos que gerem o cofre.';
  end if;
  new.id := true;
  new.atualizado_em := now();
  new.atualizado_por := public.cofre_meu_nome();
  select coalesce(array_agg(distinct g order by g), '{}') into new.grupos_gestores
    from unnest(new.grupos_gestores) g where exists (select 1 from grupos where id = g);
  return new;
end $$;
revoke execute on function public.cofre_config_carimbo() from public, anon, authenticated;

-- ============================================================
-- 4. PERMISSÕES E REGISTRO
-- ============================================================
do $$
declare f text;
begin
  foreach f in array array['cofre_revelar(uuid,text,text)', 'cofre_codigo(uuid)', 'cofre_salvar(jsonb)', 'cofre_trocar_senha(uuid,text)', 'cofre_excluir(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

reset check_function_bodies;
insert into public.migracoes (id, descricao) values
  ('3.0.0_10_cofre', 'SOMA 3.0.0: ver, gravar e excluir segredo do cofre só por pessoa no portal, com a segunda etapa quando ela for exigida')
on conflict (id) do nothing;

-- CONFERIR: as cinco linhas devem dizer "sim", "sim" e "não"
select p.proname as funcao,
       case when p.prosrc like '%acesso_barrado(true, true)%' then 'sim' else 'não' end as "com a trava (deve ser sim)",
       case when has_function_privilege('authenticated', p.oid, 'execute') then 'sim' else 'não' end as "o portal chama (deve ser sim)",
       case when has_function_privilege('anon', p.oid, 'execute') then 'sim' else 'não' end as "sem login (deve ser não)"
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.proname in ('cofre_revelar', 'cofre_codigo', 'cofre_salvar', 'cofre_trocar_senha', 'cofre_excluir')
 order by 1;

-- PARA VOLTAR: rode de novo os trechos 7 e 8 da db/v27_cofre.sql (as cinco
-- funções), a política cofre_cfg_update e a função cofre_config_carimbo do
-- mesmo arquivo, e depois:
--   delete from public.migracoes where id = '3.0.0_10_cofre';
