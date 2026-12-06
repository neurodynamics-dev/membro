begin;

-- ============================================================
-- 2.35.0 · Patrimônio: os locais de guarda (armários, gavetas,
-- prateleiras, escaninhos) e as etiquetas deles.
--
-- O código de um local é a letra da sala, o número do móvel e o número
-- da parte: A10, A11, A12 são as gavetas do móvel 1 da sala A; A20,
-- A21 as prateleiras do móvel 2; B10 o móvel 1 da sala B, inteiro. Um
-- móvel que se divide depois ganha as partes seguintes (A13, A14...),
-- sem mudar as que já existem.
--
-- O campo local do bem continua texto livre: o código é uma forma
-- cômoda de dizer onde guardar ("A21"), não uma obrigação. O SOMA o
-- sugere ao preencher e mostra o que ele quer dizer.
--
-- E o cadastro direto: quem é da coordenação (patrimonio_gestor) e
-- cadastra um bem da equipe não precisa mais da aprovação de outra
-- pessoa; o bem entra ativo, e o histórico registra que foi assim.
--
-- Idempotente. Depende da 2.34.0.
-- ============================================================

create table if not exists public.patrimonio_salas (
  letra      text primary key check (letra ~ '^[A-Z]$'),
  nome       text not null check (btrim(nome) <> ''),
  criado_em  timestamptz not null default now(),
  criado_por integer
);

create table if not exists public.patrimonio_locais (
  codigo     text primary key,
  letra      text not null references public.patrimonio_salas(letra) on update cascade,
  movel      smallint not null check (movel between 1 and 99),
  parte      smallint not null check (parte between 0 and 9),
  descricao  text not null check (btrim(descricao) <> ''),
  criado_em  timestamptz not null default now(),
  criado_por integer,
  unique (letra, movel, parte),
  check (codigo = letra || movel || parte)
);
alter table public.patrimonio_salas  enable row level security;
alter table public.patrimonio_locais enable row level security;
revoke all on public.patrimonio_salas, public.patrimonio_locais from anon, authenticated;

-- Os bens guardados num local: o campo local começa pelo código
-- ("A21", "A21, caixa azul"), sem diferença de maiúsculas.
create or replace function public.patrimonio_local_bens(p_codigo text)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::integer from public.patrimonio_itens
   where estado not in ('recusado','baixado') and upper(btrim(local)) ~ ('^' || p_codigo || '([^0-9A-Z]|$)') $$;
revoke execute on function public.patrimonio_local_bens(text) from public, anon, authenticated;

create or replace function public.patrimonio_locais_listar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  return jsonb_build_object('status','ok','gestor',public.patrimonio_gestor(v_reg),
    'salas',(select coalesce(jsonb_agg(jsonb_build_object('letra',s.letra,'nome',s.nome,
        'locais',(select coalesce(jsonb_agg(jsonb_build_object('codigo',l.codigo,'movel',l.movel,'parte',l.parte,'descricao',l.descricao,
            'bens',public.patrimonio_local_bens(l.codigo)) order by l.movel, l.parte), '[]'::jsonb)
          from public.patrimonio_locais l where l.letra = s.letra)) order by s.letra), '[]'::jsonb)
      from public.patrimonio_salas s));
end $$;

create or replace function public.patrimonio_sala_salvar(p_letra text, p_nome text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_l text := upper(btrim(coalesce(p_letra,'')));
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if v_l !~ '^[A-Z]$' then return jsonb_build_object('status','letra_invalida'); end if;
  if nullif(btrim(p_nome),'') is null then return jsonb_build_object('status','sem_nome'); end if;
  insert into public.patrimonio_salas(letra, nome, criado_por) values (v_l, left(btrim(p_nome),80), v_reg)
  on conflict (letra) do update set nome = excluded.nome;
  return jsonb_build_object('status','ok','letra',v_l);
end $$;

create or replace function public.patrimonio_sala_remover(p_letra text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if exists (select 1 from public.patrimonio_locais where letra = upper(p_letra)) then return jsonb_build_object('status','tem_locais'); end if;
  delete from public.patrimonio_salas where letra = upper(p_letra);
  return jsonb_build_object('status', case when found then 'ok' else 'nao_encontrado' end);
end $$;

-- p: {letra, movel, parte, descricao}. Sem movel, o próximo móvel livre
-- da sala (parte 0); com movel e sem parte, a próxima parte livre dele.
create or replace function public.patrimonio_local_salvar(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_l text := upper(btrim(coalesce(p->>'letra','')));
  v_m integer := nullif(p->>'movel','')::integer; v_p integer := nullif(p->>'parte','')::integer; v_d text := nullif(btrim(p->>'descricao'),''); v_cod text;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if not exists (select 1 from public.patrimonio_salas where letra = v_l) then return jsonb_build_object('status','sem_sala'); end if;
  if v_d is null then return jsonb_build_object('status','sem_descricao'); end if;
  if v_m is null then
    v_m := coalesce((select max(movel) from public.patrimonio_locais where letra = v_l), 0) + 1; v_p := 0;
  elsif v_p is null then
    v_p := coalesce((select max(parte) from public.patrimonio_locais where letra = v_l and movel = v_m) + 1, 0);
  end if;
  if v_m not between 1 and 99 then return jsonb_build_object('status','movel_invalido'); end if;
  if v_p not between 0 and 9 then return jsonb_build_object('status','sem_parte_livre'); end if;
  v_cod := v_l || v_m || v_p;
  insert into public.patrimonio_locais(codigo, letra, movel, parte, descricao, criado_por)
  values (v_cod, v_l, v_m, v_p, left(v_d,120), v_reg)
  on conflict (codigo) do update set descricao = excluded.descricao;
  return jsonb_build_object('status','ok','codigo',v_cod);
end $$;

create or replace function public.patrimonio_local_remover(p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual();
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  delete from public.patrimonio_locais where codigo = upper(btrim(p_codigo));
  return jsonb_build_object('status', case when found then 'ok' else 'nao_encontrado' end);
end $$;

revoke execute on function public.patrimonio_locais_listar(), public.patrimonio_sala_salvar(text,text), public.patrimonio_sala_remover(text),
  public.patrimonio_local_salvar(jsonb), public.patrimonio_local_remover(text) from public, anon;
grant execute on function public.patrimonio_locais_listar(), public.patrimonio_sala_salvar(text,text), public.patrimonio_sala_remover(text),
  public.patrimonio_local_salvar(jsonb), public.patrimonio_local_remover(text) to authenticated;

-- ---------- cadastro direto pela coordenação ----------
create or replace function public.patrimonio_item_salvar(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_id uuid; v_tipo text := p->>'tipo'; v_st text;
        v_resp integer := nullif(p->>'responsavel_registro','')::integer; v_ext text := nullif(btrim(p->>'responsavel_externo'),'');
        v_principal public.patrimonio_itens%rowtype; v_local text := nullif(btrim(p->>'local'),'');
        v_direto boolean;
begin
  if v_reg is null or not exists (select 1 from public.membros where registro = v_reg and status = 'Ativo') then
    return jsonb_build_object('status','sem_registro'); end if;
  -- a coordenação cadastra bem da equipe direto, sem a aprovação de outra pessoa
  v_direto := v_tipo = 'equipe' and public.patrimonio_gestor(v_reg);
  if v_tipo not in ('equipe','pessoal','comodato') or length(btrim(coalesce(p->>'descricao',''))) < 3 then
    return jsonb_build_object('status','invalido'); end if;
  if nullif(btrim(p->>'foto_path'),'') is null then return jsonb_build_object('status','sem_foto'); end if;
  if (p ? 'danos') is false then return jsonb_build_object('status','sem_danos'); end if;
  if v_resp is not null and v_ext is not null then return jsonb_build_object('status','responsavel_duplo'); end if;
  -- o bem pessoal tem dono: o membro que registra, outro membro ou alguém de fora
  if v_tipo = 'pessoal' and v_resp is null and v_ext is null then return jsonb_build_object('status','sem_proprietario'); end if;
  if v_tipo = 'comodato' and (nullif(btrim(p->>'organizacao_proprietaria'),'') is null or nullif(btrim(p->>'numero_patrimonio'),'') is null
     or nullif(btrim(p->>'instrucoes_guarda'),'') is null) then return jsonb_build_object('status','comodato_incompleto'); end if;
  if nullif(p->>'principal_id','') is not null then
    select * into v_principal from public.patrimonio_itens where id = (p->>'principal_id')::uuid;
    if v_principal.id is null or v_principal.estado in ('recusado','baixado') or v_principal.principal_id is not null then
      return jsonb_build_object('status','principal_invalido'); end if;
    if v_principal.tipo <> v_tipo then return jsonb_build_object('status','conjunto_tipos'); end if;
    v_local := coalesce(v_principal.local, v_local);
  end if;
  if nullif(btrim(p->>'etiqueta_codigo'),'') is not null then
    v_st := (public.patrimonio_etiqueta_verificar(p->>'etiqueta_codigo', v_tipo))->>'status';
    if v_st <> 'ok' then return jsonb_build_object('status','etiqueta_' || v_st); end if;
  end if;
  insert into public.patrimonio_itens(tipo,descricao,foto_path,danos,danos_descricao,local,origem,
    responsavel_registro,responsavel_externo,responsavel_email,responsavel_telefone,sme_registro,sme_externo,
    organizacao_proprietaria,numero_patrimonio,instrucoes_guarda,retorno_em,observacoes,estado,criado_por,principal_id,aprovado_por,aprovado_em)
  values (v_tipo, btrim(p->>'descricao'), p->>'foto_path', coalesce((p->>'danos')::boolean,false),
    case when coalesce((p->>'danos')::boolean,false) then nullif(btrim(p->>'danos_descricao'),'') end, v_local,
    case when v_tipo = 'equipe' then nullif(btrim(p->>'origem'),'') end,
    v_resp, v_ext, nullif(btrim(p->>'responsavel_email'),''), nullif(regexp_replace(coalesce(p->>'responsavel_telefone',''), '\D','','g'),''),
    nullif(p->>'sme_registro','')::integer, nullif(btrim(p->>'sme_externo'),''),
    case when v_tipo = 'comodato' then nullif(btrim(p->>'organizacao_proprietaria'),'') end,
    case when v_tipo = 'comodato' then nullif(btrim(p->>'numero_patrimonio'),'') end,
    case when v_tipo = 'comodato' then nullif(btrim(p->>'instrucoes_guarda'),'') end,
    case when v_tipo = 'comodato' then nullif(p->>'retorno_em','')::date end,
    nullif(btrim(p->>'observacoes'),''),
    case when v_tipo = 'equipe' and not v_direto then 'pendente' else 'ativo' end, v_reg, v_principal.id,
    case when v_direto then v_reg end, case when v_direto then now() end) returning id into v_id;
  perform public.patrimonio_evento(v_id, 'cadastro', case when v_direto then 'Bem cadastrado pela coordenação (NRO_COORD_OFFICE), sem aprovação separada'
    when v_tipo = 'equipe' then 'Cadastro enviado para aprovação' else 'Bem registrado' end);
  if v_principal.id is not null then
    perform public.patrimonio_evento(v_id, 'conjunto', 'Acompanha ' || v_principal.descricao);
    perform public.patrimonio_evento(v_principal.id, 'conjunto', 'Passa a acompanhar: ' || btrim(p->>'descricao'));
  end if;
  if nullif(btrim(p->>'etiqueta_codigo'),'') is not null then
    perform public.patrimonio_etiqueta_prender(v_id, p->>'etiqueta_codigo', case when v_tipo = 'equipe' and not v_direto then 'reservada' else 'ativa' end);
  end if;
  if v_tipo = 'equipe' and not v_direto then
    perform public.patrimonio_emails_coordenacao('Cadastro de patrimônio aguarda aprovação',
      public.patrimonio_item_email(v_id) || jsonb_build_object('tipo','cadastro'), v_reg);
  end if;
  return jsonb_build_object('status','ok','id',v_id,'aprovacao',v_tipo = 'equipe' and not v_direto,'direto',v_direto,
    'codigo',(select codigo from public.patrimonio_etiquetas where item_id = v_id and estado in ('ativa','reservada') limit 1));
end $$;

insert into public.migracoes(id, descricao) values ('2.35.0_patrimonio_locais',
  'Patrimônio: locais de guarda por sala, móvel e parte (A10, A21...), com etiquetas próprias; o campo local do bem continua livre; a coordenação cadastra bem da equipe direto')
on conflict (id) do nothing;
commit;
