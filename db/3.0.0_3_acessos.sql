-- ============================================================
-- SOMA 3.0.0 (3 de 8): OS ACESSOS
--
-- acessos_concedidos dizia só "tem" ou "não tem", e "não tem" era dito na
-- hora em que alguém desmarcava a caixa, com a pessoa ainda entrando no
-- sistema de verdade. Agora cada acesso tem nível, prazo, de onde veio e
-- uma situação que só conta o que é verdade:
--
--   preparando  aprovado, e alguém ainda vai liberar
--   ativo       vale (a coluna ativo é verdadeira só aqui)
--   retirando   já não vale no SOMA; falta tirar do sistema de verdade
--   revogado, vencido   acabou
--
-- Um acesso manual só sai de "retirando" quando uma pessoa confirma, e
-- nunca é a própria. Os automáticos (grupo e link) entram e saem na hora.
--
--   . O QUE VEM DO GRUPO é calculado (pelo_grupo), nunca é linha: cai no
--     instante em que a pessoa sai do grupo.
--   . QUEM CUIDA concede, revoga e renova. Sistema crítico só entra por
--     pedido, com duas confirmações. O titular pode devolver o que é dele.
--   . GRUPO OU SITUAÇÃO DA FICHA MUDOU, por qualquer caminho: o gatilho em
--     membros ajusta. Quem sai da equipe perde tudo na hora.
--   . AS TELAS ANTIGAS, que escrevem direto na tabela, seguem funcionando:
--     um gatilho traduz ativo em situacao. Restrito e crítico não entram
--     por essa porta, nem conector nenhum.
--
-- Pré-requisito: 3.0.0_2. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regclass('public.solicitacao_etapas') is null then
    raise exception using message = 'Falta aplicar a db/3.0.0_2_pedidos.sql antes desta migração.';
  end if;
end $$;
set check_function_bodies = off;

-- ============================================================
-- 1. AS COLUNAS
-- ============================================================
alter table public.acessos_concedidos add column if not exists nivel          text;
alter table public.acessos_concedidos add column if not exists dias           integer;
alter table public.acessos_concedidos add column if not exists vence_em       timestamptz;
alter table public.acessos_concedidos add column if not exists origem         text;
alter table public.acessos_concedidos add column if not exists solicitacao_id uuid references public.portal_solicitacoes(id) on delete set null;
alter table public.acessos_concedidos add column if not exists situacao       text;
alter table public.acessos_concedidos add column if not exists concedido_por  integer references public.membros(registro) on delete set null;
alter table public.acessos_concedidos add column if not exists revisado_em    timestamptz;
alter table public.acessos_concedidos add column if not exists motivo_fim     text;
alter table public.acessos_concedidos add column if not exists tarefas        jsonb;
-- o nível novo que ainda está sendo preparado; o atual continua valendo até lá
alter table public.acessos_concedidos add column if not exists mudanca        jsonb;
alter table public.acessos_concedidos add column if not exists fim            text;          -- em que situação a retirada termina
alter table public.acessos_concedidos add column if not exists encerrado_em   timestamptz;
alter table public.acessos_concedidos add column if not exists retirar_ate    timestamptz;
alter table public.acessos_concedidos add column if not exists ciclo          integer not null default 1;   -- cada nova concessão da mesma linha
alter table public.acessos_concedidos add column if not exists pos_no_grupo   boolean not null default false; -- fomos nós que pusemos no grupo
alter table public.acessos_concedidos add column if not exists aviso_7_em     timestamptz;
alter table public.acessos_concedidos add column if not exists aviso_fim_em   timestamptz;
-- o que a automação já fez: {chave, tentativa, resultado, reservada_ate, proxima_em, referencia, …} (parte 7)
alter table public.acessos_concedidos add column if not exists prov           jsonb not null default '{}'::jsonb;

-- o que já existe: ativo ou revogado. Nível e prazo ficam em branco, porque ninguém os escreveu.
-- Quem já saiu e ainda consta como ativo: ninguém disse que o acesso foi tirado de verdade, então falta tirar.
update public.acessos_concedidos a set situacao = 'retirando', ativo = false, fim = 'revogado', motivo_fim = 'Saiu da equipe', encerrado_em = now(), retirar_ate = public.horas_uteis(now(), 24)
  from public.membros m, public.itens_de_acesso i
 where a.situacao is null and a.ativo and m.registro = a.registro and m.status in ('Desligado', 'Egresso') and i.id = a.item_id and i.chave is distinct from 'labbio_biometria';
update public.acessos_concedidos set situacao = case when ativo then 'ativo' else 'revogado' end where situacao is null;
update public.acessos_concedidos set origem = 'direto' where origem is null;
-- reaplicada depois de uma volta: o que a tela antiga mudou no intervalo vale (com os gatilhos no lugar, nenhuma linha cai aqui)
update public.acessos_concedidos set situacao = case when ativo then 'ativo' else 'revogado' end, encerrado_em = case when not coalesce(ativo, false) then coalesce(encerrado_em, now()) end
 where coalesce(ativo, false) <> (situacao = 'ativo');
do $$
begin
  alter table public.acessos_concedidos drop constraint if exists acessos_concedidos_situacao_ck;
  alter table public.acessos_concedidos add constraint acessos_concedidos_situacao_ck
    check (situacao in ('preparando', 'ativo', 'suspenso', 'retirando', 'revogado', 'vencido') and coalesce(ativo, false) = (situacao = 'ativo'));
  alter table public.acessos_concedidos drop constraint if exists acessos_concedidos_origem_ck;
  alter table public.acessos_concedidos add constraint acessos_concedidos_origem_ck check (origem in ('pedido', 'perfil', 'direto'));
  alter table public.acessos_concedidos drop constraint if exists acessos_concedidos_fim_ck;
  alter table public.acessos_concedidos add constraint acessos_concedidos_fim_ck check (fim is null or fim in ('revogado', 'vencido'));
end $$;
alter table public.acessos_concedidos alter column situacao set not null;
alter table public.acessos_concedidos alter column origem set not null;
create index if not exists acessos_item_ix  on public.acessos_concedidos (item_id, situacao);
create index if not exists acessos_vence_ix on public.acessos_concedidos (vence_em) where situacao = 'ativo' and vence_em is not null;
create index if not exists acessos_sol_ix   on public.acessos_concedidos (solicitacao_id) where solicitacao_id is not null;
create index if not exists acessos_andando  on public.acessos_concedidos (situacao) where situacao in ('preparando', 'retirando');
create index if not exists membros_grupos_ix on public.membros using gin (grupos);
create index if not exists membros_gestor_ix on public.membros (gestor_registro);
create index if not exists perfis_registro_ix on public.perfis (registro);
create index if not exists agenda_ausencias_reg_fim on public.agenda_ausencias (registro, fim);
comment on column public.acessos_concedidos.situacao is
  'preparando, ativo, suspenso, retirando (falta tirar do sistema de verdade), revogado, vencido. A coluna ativo acompanha: verdadeira só em "ativo". 3.0.0.';
comment on column public.acessos_concedidos.origem is
  'pedido, perfil (o que o grupo ou cargo dá e alguém precisou liberar) ou direto. O que vem do grupo sozinho não tem linha: pelo_grupo(). 3.0.0.';

-- ============================================================
-- 2. O QUE VEM DO GRUPO
-- ============================================================
-- Pôr alguém num grupo que dá papel no portal (Pessoal, liderança…) não é
-- "dar acesso a um sistema": nunca acontece sozinho.
create or replace function public.grupo_da_papel(p_grupo integer)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from grupo_papeis gp where p_grupo in (select public.grupo_descendentes(gp.grupo_id)))
$$;
create or replace function public.item_automatico(i public.itens_de_acesso)
returns boolean language sql stable security definer set search_path = public as $$
  select case when i.tipo = 'grupo' then true else case i.provisao when 'link' then true
    when 'grupo' then coalesce(i.provisao_cfg ->> 'grupo_id' ~ '^\d+$' and not public.grupo_da_papel((i.provisao_cfg ->> 'grupo_id')::integer), true) else false end end
$$;
-- Pasta ou repositório de um grupo conectado: o provedor dá ao grupo uma
-- vez, e a pessoa recebe por estar nele. Só quando a conexão aplica.
create or replace function public.item_pela_ligacao(p_grupo integer, i public.itens_de_acesso)
returns boolean language sql stable security definer set search_path = public as $$
  select i.provisao in ('google', 'github') and i.provisao_cfg ->> 'alvo' in ('drive', 'repositorio')
     and exists (select 1 from grupo_ligacoes l where l.grupo_id = p_grupo and l.provedor = i.provisao and l.modo = 'aplicar')
$$;
-- Os nomes do grupo e dos de baixo: é por eles que a ficha se liga ao grupo.
create or replace function public.grupo_nomes(p_grupo integer)
returns text[] language sql stable security definer set search_path = public as $$
  select array(select g.nome from grupos g where g.id in (select public.grupo_descendentes(p_grupo)))
$$;

-- Os perfis que valem para uma pessoa, pelo grupo ou pelo cargo.
create or replace function public.perfis_de(p_reg integer)
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(pf.id), '{}') from perfis_de_acesso pf join membros m on m.registro = p_reg
   where pf.ativo and ((pf.grupo_id is not null and m.grupos && public.grupo_nomes(pf.grupo_id))
                    or (pf.cargo is not null and public.texto_norm(m.cargo) like public.texto_norm(pf.cargo) || '%'))
$$;

-- O acesso calculado: os itens automáticos dos perfis e os sistemas cuja
-- provisão é o próprio grupo. Onde há uma linha viva, vale a linha.
create or replace function public.pelo_grupo_todos(p_reg integer default null, p_item uuid default null)
returns table (registro integer, item_id uuid, nivel text, grupo_id integer, grupo_nome text)
language sql stable security definer set search_path = public as $$
  with fonte as materialized (
    select i.id as item_id, i.niveis, coalesce(pi.nivel, i.niveis -> 0 ->> 'chave') as nivel, pf.grupo_id, coalesce(g.nome, pf.nome) as grupo_nome,
           case when pf.grupo_id is not null then public.grupo_nomes(pf.grupo_id) else '{}' end as nomes, nullif(public.texto_norm(pf.cargo), '') as cargo
      from perfis_de_acesso pf join perfil_itens pi on pi.perfil_id = pf.id join itens_de_acesso i on i.id = pi.item_id left join grupos g on g.id = pf.grupo_id
     where pf.ativo and coalesce(i.ativo, true) and (p_item is null or i.id = p_item) and (public.item_automatico(i) or public.item_pela_ligacao(pf.grupo_id, i))
    union all
    select i.id, i.niveis, coalesce(nullif(i.provisao_cfg ->> 'nivel', ''), i.niveis -> 0 ->> 'chave'), g.id, g.nome, public.grupo_nomes(g.id), null
      from itens_de_acesso i join grupos g on g.id::text = i.provisao_cfg ->> 'grupo_id'
     where i.provisao = 'grupo' and coalesce(i.ativo, true) and (p_item is null or i.id = p_item))
  select distinct on (m.registro, f.item_id) m.registro, f.item_id, f.nivel, f.grupo_id, f.grupo_nome
    from fonte f join membros m on (p_reg is null or m.registro = p_reg) and public.membro_na_equipe(m.status)
         and (m.grupos && f.nomes or (f.cargo is not null and public.texto_norm(m.cargo) like f.cargo || '%'))
   where not exists (select 1 from acessos_concedidos a where a.registro = m.registro and a.item_id = f.item_id and a.situacao in ('preparando', 'ativo', 'suspenso'))
   order by m.registro, f.item_id, public.nivel_ordem(f.niveis, f.nivel) desc nulls last
$$;
create or replace function public.pelo_grupo(p_reg integer)
returns table (item_id uuid, nivel text, grupo_id integer, grupo_nome text)
language sql stable security definer set search_path = public as $$
  select x.item_id, x.nivel, x.grupo_id, x.grupo_nome from public.pelo_grupo_todos(p_reg) x where p_reg is not null
$$;

-- ============================================================
-- 3. O ACESSO NA FORMA DAS RESPOSTAS
-- ============================================================
create or replace function public.origem_nome(p text)
returns text language sql immutable as $$ select case p when 'pedido' then 'Por solicitação' when 'perfil' then 'Pelo perfil do grupo' when 'grupo' then 'Pelo grupo' else 'Direto' end $$;

-- A renovação (ou mudança de nível) que está andando para um acesso.
create or replace function public.acesso_renovacao(p_reg integer, p_item uuid)
returns text language sql stable security definer set search_path = public as $$
  select s.protocolo from portal_solicitacoes s where s.item_id = p_item and coalesce(s.para_registro, s.registro) = p_reg and s.servico is not null
     and s.status in ('aberta', 'em_analise', 'aprovada') limit 1
$$;

-- p_gere, p_admin e p_humano vêm prontos: numa lista de quinhentos, valem para todos.
create or replace function public.acesso_linha(a public.acessos_concedidos, i public.itens_de_acesso, p_gere boolean, p_reg integer, p_admin boolean, p_humano boolean)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_meu boolean := coalesce(a.registro = p_reg, false); v_ren text; v_por jsonb;
begin
  if a.situacao = 'ativo' then v_ren := public.acesso_renovacao(a.registro, a.item_id); end if;
  v_por := case when a.concedido_por is not null then public.pessoa_json(a.concedido_por)
                when a.responsavel is not null and a.situacao <> 'preparando' then (select public.pessoa_json(m.registro) from membros m where m.nome = a.responsavel limit 1) end;
  return jsonb_build_object('id', a.id, 'item', public.sistema_breve(i), 'pessoa', public.pessoa_json(a.registro), 'nivel', a.nivel, 'nivel_nome', public.nivel_nome(i.niveis, a.nivel),
    'situacao', a.situacao, 'origem', a.origem, 'origem_nome', public.origem_nome(a.origem), 'desde', coalesce(a.concedido_em, (a.encerrado_em at time zone 'America/Sao_Paulo')::date),
    'vence_em', a.vence_em, 'url', case when a.situacao = 'ativo' or p_gere then i.url end,
    'pedido', (select protocolo from portal_solicitacoes where id = a.solicitacao_id), 'renovacao', v_ren, 'concedido_por', v_por, 'motivo_fim', a.motivo_fim,
    'tarefas', case when p_gere then a.tarefas end,
    'posso', jsonb_build_object('renovar', p_humano and a.situacao = 'ativo' and a.vence_em is not null and v_ren is null and (v_meu or p_gere),
      'revogar', p_humano and (p_gere or v_meu) and a.situacao in ('ativo', 'preparando', 'suspenso'),
      'conceder', p_humano and p_gere and (a.situacao = 'preparando' or a.mudanca is not null) and (not v_meu or p_admin),
      'retirar', p_humano and p_gere and a.situacao = 'retirando' and (not v_meu or p_admin) and i.chave is distinct from 'labbio_biometria'));
end $$;
create or replace function public.acesso_json(a public.acessos_concedidos)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.acesso_linha(a, i, public.sistema_gere(a.item_id), public.portal_registro_atual(), public.papel_atual() = 'admin', public.ato_humano())
    from itens_de_acesso i where i.id = a.item_id
$$;
create or replace function public.pelo_grupo_json(p_reg integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('item', public.sistema_breve(i), 'nivel', g.nivel, 'nivel_nome', public.nivel_nome(i.niveis, g.nivel),
           'grupo', jsonb_build_object('id', g.grupo_id, 'nome', g.grupo_nome)) order by i.nome), '[]'::jsonb)
    from public.pelo_grupo(p_reg) g join itens_de_acesso i on i.id = g.item_id and i.tipo is distinct from 'grupo'
$$;

-- ============================================================
-- 4. ABRIR, CONCLUIR, ENCERRAR (só as funções chamam)
-- ============================================================
create or replace function public.acesso_tarefas(i public.itens_de_acesso, p_reg integer, p_retirar boolean default false)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.tarefas_novas(public.sistema_passos(i, case when p_retirar then 'passos_retirar' else 'passos' end),
    case when p_retirar then format('Tirar %s de %s', split_part(public.membro_nome(p_reg), ' ', 1), i.nome) else format('Dar o acesso em %s', i.nome) end)
$$;

-- Grupo: pôr e tirar a pessoa. Só tira quem fomos nós que pusemos.
create or replace function public.acesso_no_grupo(p_reg integer, p_grupo integer, p_por boolean)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare v_nome text; n integer;
begin
  select nome into v_nome from grupos where id = p_grupo and ativo;
  if v_nome is null then return false; end if;
  perform set_config('soma.grupo_pelo_acesso', '1', true);   -- a mudança de grupo é nossa: não pede conferência
  if p_por then update membros set grupos = coalesce(grupos, '{}') || v_nome where registro = p_reg and not coalesce(grupos, '{}') @> array[v_nome];
  else update membros set grupos = array_remove(grupos, v_nome) where registro = p_reg and grupos @> array[v_nome]; end if;
  get diagnostics n = row_count;
  perform set_config('soma.grupo_pelo_acesso', '', true);
  return n > 0;
end $$;

-- Abre, renova ou muda de nível. Devolve a linha: "ativo" com mudanca
-- nula quer dizer que já vale; o resto espera alguém.
create or replace function public.acesso_abrir(p_reg integer, p_item uuid, p_nivel text, p_dias integer, p_origem text, p_sol uuid default null)
returns public.acessos_concedidos language plpgsql volatile security definer set search_path = public as $$
declare a acessos_concedidos; i itens_de_acesso; v_vence timestamptz; v_auto boolean; v_nivel text; v_por integer := public.portal_registro_atual(); v_dias integer; v_tar jsonb; v_pos boolean := false; v_tinha boolean; v_era jsonb;
begin
  select * into strict i from itens_de_acesso where id = p_item;
  v_auto := public.item_automatico(i);
  v_nivel := coalesce(p_nivel, i.niveis -> 0 ->> 'chave');
  v_dias := least(coalesce(p_dias, i.prazo_padrao_dias, public.prazo_padrao(i.sensibilidade)), coalesce(i.prazo_maximo_dias, 3650));
  v_vence := public.vence_no_dia(v_dias, i.sensibilidade = 'critico');
  if p_origem = 'perfil' then v_por := null; end if;
  -- quem decidiu por último, quando o acesso sai sozinho de um pedido
  if p_sol is not null then
    v_por := (select decidida_por from solicitacao_etapas where solicitacao_id = p_sol and decidida_por is not null order by decidida_em desc, ordem desc limit 1); end if;
  insert into acessos_concedidos (registro, item_id, ativo, situacao, origem, concedido_em, ciclo) values (p_reg, p_item, false, 'revogado', p_origem, null, 0)
  on conflict (registro, item_id) do nothing;
  select * into a from acessos_concedidos where registro = p_reg and item_id = p_item for update;
  v_tinha := a.situacao = 'ativo'; v_era := jsonb_build_object('nivel', a.nivel, 'vence_em', a.vence_em);

  if a.situacao = 'ativo' and (v_auto or coalesce(a.nivel, v_nivel) = v_nivel) then   -- a pessoa já está dentro: renovar não depende de ninguém
    update acessos_concedidos set nivel = v_nivel, dias = v_dias, vence_em = v_vence, solicitacao_id = coalesce(p_sol, solicitacao_id), origem = p_origem, revisado_em = now(),
           concedido_por = coalesce(v_por, concedido_por), mudanca = null, aviso_7_em = null, aviso_fim_em = null, motivo_fim = null where id = a.id returning * into a;
  elsif a.situacao = 'ativo' then   -- mudar de nível não tira o que ela já tem enquanto o novo não sai
    update acessos_concedidos set mudanca = jsonb_build_object('nivel', v_nivel, 'dias', v_dias, 'vence_em', v_vence, 'origem', p_origem, 'solicitacao_id', p_sol),
           tarefas = public.acesso_tarefas(i, p_reg) where id = a.id returning * into a;
  else
    v_tar := case when not v_auto then public.acesso_tarefas(i, p_reg) end;
    if v_auto and i.provisao = 'grupo' and i.provisao_cfg ->> 'grupo_id' ~ '^\d+$' then v_pos := public.acesso_no_grupo(p_reg, (i.provisao_cfg ->> 'grupo_id')::integer, true); end if;
    update acessos_concedidos set situacao = case when v_auto then 'ativo' else 'preparando' end, nivel = v_nivel, dias = v_dias, vence_em = v_vence, origem = p_origem, solicitacao_id = p_sol,
           concedido_em = case when v_auto then current_date end, revogado_em = null, concedido_por = case when v_auto then v_por end, responsavel = case when v_auto then coalesce(public.membro_nome(v_por), 'SOMA') end,
           tarefas = v_tar, mudanca = null, motivo_fim = null, fim = null, encerrado_em = null, retirar_ate = null, revisado_em = null, aviso_7_em = null, aviso_fim_em = null,
           ciclo = a.ciclo + case when a.situacao = 'preparando' then 0 else 1 end, pos_no_grupo = v_pos or i.tipo = 'grupo' or (a.pos_no_grupo and a.situacao = 'preparando'),
           prov = case when a.situacao in ('preparando', 'retirando') then a.prov - 'reservada_ate' - 'proxima_em' else '{}'::jsonb end
     where id = a.id returning * into a;
  end if;
  if a.situacao = 'ativo' and a.mudanca is null then
    perform public.registrar_ato('acesso', case when v_tinha then 'renovou' else 'concedeu' end, format(case when v_tinha then '%s continua em %s' else '%s agora entra em %s' end, public.membro_nome(p_reg), public.sistema_nome(p_item)),
      p_reg, p_item, p_sol, jsonb_strip_nulls(jsonb_build_object('acesso_id', a.id, 'antes', case when v_tinha then v_era end, 'depois', jsonb_build_object('nivel', a.nivel, 'vence_em', a.vence_em))));
  end if;
  return a;
end $$;

-- A última tarefa foi marcada (ou a automação respondeu): passa a valer.
create or replace function public.acesso_concluir(p_id uuid, p_nota text default null)
returns public.acessos_concedidos language plpgsql volatile security definer set search_path = public as $$
declare a acessos_concedidos; s portal_solicitacoes; v_reg integer := public.portal_registro_atual(); v_por integer; v_nome text; v_era jsonb;
begin
  select * into a from acessos_concedidos where id = p_id for update;
  v_era := jsonb_build_object('nivel', a.nivel, 'situacao', a.situacao);
  select * into s from portal_solicitacoes where id = coalesce((a.mudanca ->> 'solicitacao_id')::uuid, case when a.situacao = 'preparando' then a.solicitacao_id end) and status = 'aprovada' for update;
  -- quem marcou a última tarefa; na provisão automática, quem decidiu o pedido
  v_por := coalesce(v_reg, (select decidida_por from solicitacao_etapas where solicitacao_id = s.id and decidida_por is not null order by decidida_em desc, ordem desc limit 1));
  update acessos_concedidos set situacao = 'ativo', nivel = coalesce(a.mudanca ->> 'nivel', nivel), dias = coalesce((a.mudanca ->> 'dias')::integer, dias),
         vence_em = coalesce((a.mudanca ->> 'vence_em')::timestamptz, vence_em), origem = coalesce(a.mudanca ->> 'origem', origem), solicitacao_id = coalesce(s.id, solicitacao_id),
         concedido_em = current_date, revogado_em = null, concedido_por = v_por, responsavel = coalesce(public.membro_nome(v_por), 'SOMA'), mudanca = null,
         tarefas = public.tarefas_marcar(tarefas, (select jsonb_agg(true) from jsonb_array_elements(coalesce(tarefas, '[]'::jsonb)))), aviso_7_em = null, aviso_fim_em = null
   where id = p_id returning * into a;
  v_nome := public.sistema_nome(a.item_id);
  perform public.registrar_ato('acesso', 'concedeu', format('%s agora tem "%s" em %s', public.membro_nome(a.registro), (select public.nivel_nome(niveis, a.nivel) from itens_de_acesso where id = a.item_id), v_nome),
    a.registro, a.item_id, s.id, jsonb_strip_nulls(jsonb_build_object('acesso_id', a.id, 'antes', v_era, 'depois', jsonb_build_object('nivel', a.nivel, 'situacao', 'ativo', 'vence_em', a.vence_em), 'nota', p_nota)));
  if s.id is not null then
    perform public.pedido_evento(s.id, 'concedeu', p_nota, jsonb_build_object('acesso_id', a.id, 'nivel', a.nivel, 'vence_em', a.vence_em));
    update portal_solicitacoes set comprovante = coalesce(p_nota, comprovante) where id = s.id;
    perform public.pedido_fechar(s.id, 'concluida', null);
  end if;
  perform public.notificar(array[a.registro, s.registro], 'pessoal_acesso', 'Acesso liberado: ' || v_nome,
    case when a.vence_em is not null then 'Já pode entrar. Vale até ' || public.data_por_extenso(a.vence_em) || '.' else 'Já pode entrar.' end, '#/acessos');
  return a;
end $$;

-- Encerra. O que é automático sai na hora; o que é manual (ou que alguém
-- já começou a liberar) vira "retirando", com a tarefa de tirar.
create or replace function public.acesso_encerrar(p_id uuid, p_fim text, p_motivo text, p_cancela_pedido boolean default true)
returns public.acessos_concedidos language plpgsql volatile security definer set search_path = public as $$
declare a acessos_concedidos; i itens_de_acesso; v_direto boolean; r record; v_labbio boolean; v_pos boolean;
begin
  select * into a from acessos_concedidos where id = p_id for update;
  if a.situacao not in ('preparando', 'ativo', 'suspenso') then return a; end if;
  select * into i from itens_de_acesso where id = a.item_id;
  v_labbio := i.chave is not distinct from 'labbio_biometria';
  v_pos := a.pos_no_grupo and i.provisao = 'grupo' and i.provisao_cfg ->> 'grupo_id' ~ '^\d+$';
  v_direto := public.item_automatico(i)
    or (a.situacao = 'preparando' and not a.prov ? 'referencia' and coalesce(a.prov ->> 'resultado', '') <> 'convite'
        and not exists (select 1 from jsonb_array_elements(coalesce(a.tarefas, '[]'::jsonb)) t where (t ->> 'feito')::boolean));
  -- a digital sai na controladora do LABBIO: quem confirma é ele, na tela dele
  if v_labbio and a.situacao <> 'preparando' then
    insert into labbio_revogacoes (registro, status_de, status_para)
    select a.registro, m.status, coalesce(m.status, 'Ativo') from membros m where m.registro = a.registro
    on conflict (registro) where confirmada_em is null do nothing;
  end if;
  update acessos_concedidos set situacao = case when v_direto then p_fim else 'retirando' end, fim = p_fim, motivo_fim = nullif(btrim(p_motivo), ''), mudanca = null, encerrado_em = now(),
         revogado_em = current_date, retirar_ate = case when not v_direto then public.horas_uteis(now(), 24) end, pos_no_grupo = false,
         tarefas = case when not v_direto then public.acesso_tarefas(i, a.registro, true) end, prov = a.prov - 'reservada_ate' - 'proxima_em'
   where id = a.id returning * into a;
  if v_pos then perform public.acesso_no_grupo(a.registro, (i.provisao_cfg ->> 'grupo_id')::integer, false); end if;
  if p_cancela_pedido then
    for r in select s.id from portal_solicitacoes s where s.item_id = a.item_id and coalesce(s.para_registro, s.registro) = a.registro and s.servico is not null and s.status in ('aberta', 'em_analise', 'aprovada') loop
      perform public.pedido_desfazer(r.id, coalesce(nullif(btrim(p_motivo), ''), 'O acesso foi encerrado.'));
    end loop;
  end if;
  return a;
end $$;

-- ============================================================
-- 5. LER
-- ============================================================
create or replace function public.acessos_de(p_reg integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'acessos', coalesce((select jsonb_agg(public.acesso_json(a) order by a.vence_em nulls last, a.concedido_em) from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id and i.tipo is distinct from 'grupo' where a.registro = p_reg and a.situacao in ('preparando', 'ativo', 'suspenso', 'retirando')), '[]'::jsonb),
    'pelo_grupo', public.pelo_grupo_json(p_reg),
    'encerrados', coalesce((select jsonb_agg(public.acesso_json(x.a) order by x.quando desc nulls last) from (select a, coalesce(a.encerrado_em, a.revogado_em::timestamptz) as quando from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id and i.tipo is distinct from 'grupo'
         where a.registro = p_reg and a.situacao in ('revogado', 'vencido') order by 2 desc nulls last limit 50) x), '[]'::jsonb))
$$;
create or replace function public.acessos_meus()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  return '{"status":"ok"}'::jsonb || public.acessos_de(public.portal_registro_atual());
end $$;
-- A própria pessoa, quem a lidera e quem cuida.
create or replace function public.acessos_da_pessoa(p_registro integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); m membros;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into m from membros where registro = p_registro;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if not (public.eh_cuidador() or coalesce(v_reg = m.registro or v_reg = m.gestor_registro, false)) then return jsonb_build_object('status', 'sem_permissao'); end if;
  return jsonb_build_object('status', 'ok', 'pessoa', public.pessoa_json(m.registro)) || public.acessos_de(m.registro);
end $$;

create or replace function public.sistemas_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); v_cuida boolean; v_meus uuid[]; r jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador(); v_meus := public.sistemas_da_pessoa(v_reg);
  with gente as (select a.item_id, count(*) as n from acessos_concedidos a where a.situacao = 'ativo' group by 1),
       doGrupo as materialized (select g.item_id, count(*) as n from public.pelo_grupo_todos() g group by 1),
       meuGrupo as materialized (select * from public.pelo_grupo(v_reg)),
       fila as (select s.item_id, count(*) as n from portal_solicitacoes s where s.servico is not null and s.status in ('aberta', 'em_analise', 'aprovada') and s.item_id is not null group by 1),
       sis as (select i.id, i.nome, i.ordem, v_cuida or i.id = any(v_meus) as gere,
                      not exists (select 1 from membros m where m.registro = i.dono_registro and public.membro_na_equipe(m.status)) as sem_dono
                 from itens_de_acesso i where (coalesce(i.ativo, true) or v_cuida) and i.tipo is distinct from 'grupo')
  select coalesce(jsonb_agg(public.sistema_json(i) || jsonb_build_object('gere', x.gere, 'sem_dono', x.sem_dono,
      'tenho', coalesce((select jsonb_build_object('situacao', a.situacao, 'nivel', a.nivel, 'nivel_nome', public.nivel_nome(i.niveis, a.nivel), 'vence_em', a.vence_em)
                  from acessos_concedidos a where a.registro = v_reg and a.item_id = i.id and a.situacao in ('preparando', 'ativo', 'suspenso')),
                (select jsonb_build_object('situacao', 'ativo', 'nivel', g.nivel, 'nivel_nome', public.nivel_nome(i.niveis, g.nivel), 'vence_em', null) from meuGrupo g where g.item_id = i.id)),
      'pessoas', case when x.gere then coalesce(gente.n, 0) + coalesce(dg.n, 0) end, 'pedidos_abertos', case when x.gere then coalesce(fila.n, 0) end) order by x.ordem, x.nome), '[]'::jsonb) into r
    from sis x join itens_de_acesso i on i.id = x.id left join gente on gente.item_id = x.id left join doGrupo dg on dg.item_id = x.id left join fila on fila.item_id = x.id;
  return jsonb_build_object('status', 'ok', 'sistemas', r);
end $$;

create or replace function public.sistema_ver(p_chave text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); i itens_de_acesso; v_gere boolean; v_adm boolean; v_hum boolean := public.ato_humano(); v_papel text; r jsonb; v_tenho jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  i := public.item_achar(p_chave);
  if i.id is null or not (coalesce(i.ativo, true) or public.sistema_gere(i.id)) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  v_gere := public.sistema_gere(i.id); v_papel := public.papel_atual(); v_adm := v_papel = 'admin';
  select public.acesso_linha(a, i, v_gere, v_reg, v_adm, v_hum) into v_tenho from acessos_concedidos a where a.registro = v_reg and a.item_id = i.id and a.situacao in ('preparando', 'ativo', 'suspenso');
  r := jsonb_build_object('status', 'ok', 'item', public.sistema_json(i), 'dono', coalesce(v_reg = i.dono_registro, false), 'gere', v_gere, 'tenho', v_tenho,
    'pedido_aberto', public.acesso_renovacao(v_reg, i.id),
    'filhos', coalesce((select jsonb_agg(public.sistema_json(f) order by f.ordem, f.nome) from itens_de_acesso f where f.pai_id = i.id and coalesce(f.ativo, true)), '[]'::jsonb));
  -- a lista de gente é só para quem cuida
  if not v_gere then
    return r || '{"pessoas":null,"pelo_grupo":null,"pedidos_abertos":null,"proximos_vencimentos":null,"retirando":null,"historico":null,"tarefas":null,"tarefas_retirar":null,"fluxo":null,"provisao_grupo":null}'::jsonb; end if;
  return r || (with linhas as materialized (
      select a.situacao, a.vence_em, m.nome, public.acesso_linha(a, i, true, v_reg, v_adm, v_hum) as j
        from acessos_concedidos a join membros m on m.registro = a.registro where a.item_id = i.id and a.situacao in ('preparando', 'ativo', 'suspenso', 'retirando'))
    select jsonb_build_object(
      'pessoas', coalesce((select jsonb_agg(j order by nome) from linhas where situacao <> 'retirando'), '[]'::jsonb),
      'proximos_vencimentos', coalesce((select jsonb_agg(j order by vence_em) from linhas where situacao = 'ativo' and vence_em < now() + interval '30 days'), '[]'::jsonb),
      'retirando', coalesce((select jsonb_agg(j order by nome) from linhas where situacao = 'retirando'), '[]'::jsonb)))
    || jsonb_build_object(
    'pelo_grupo', coalesce((select jsonb_agg(jsonb_build_object('pessoa', public.pessoa_json(g.registro), 'grupo', jsonb_build_object('id', g.grupo_id, 'nome', g.grupo_nome), 'nivel', g.nivel, 'nivel_nome', public.nivel_nome(i.niveis, g.nivel)) order by m.nome)
         from public.pelo_grupo_todos(null, i.id) g join membros m on m.registro = g.registro), '[]'::jsonb),
    'pedidos_abertos', coalesce((select jsonb_agg(public.pedido_resumo(s, v_reg, v_papel, v_hum) order by s.criado_em) from portal_solicitacoes s
         where s.item_id = i.id and s.servico is not null and s.status in ('aberta', 'em_analise', 'aprovada')), '[]'::jsonb),
    'historico', coalesce((select jsonb_agg(public.registro_linha(e) order by e.id desc) from (select * from registro_eventos where item_id = i.id order by id desc limit 50) e), '[]'::jsonb),
    'tarefas', to_jsonb(public.sistema_passos(i)), 'tarefas_retirar', to_jsonb(public.sistema_passos(i, 'passos_retirar')),
    'fluxo', (select jsonb_build_object('id', f.id, 'nome', f.nome) from fluxos_aprovacao f where f.id = i.fluxo_id),
    'provisao_grupo', (select jsonb_build_object('id', g.id, 'nome', g.nome) from grupos g where i.provisao = 'grupo' and g.id::text = i.provisao_cfg ->> 'grupo_id'));
end $$;

-- A matriz de auditoria: uma linha por pessoa e item, com o que vem do grupo.
create or replace function public.acessos_exportar()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); v_reg integer := public.portal_registro_atual(); v_cuida boolean; v_itens uuid[]; r jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  v_itens := array(select i.id from itens_de_acesso i where i.tipo is distinct from 'grupo' and (v_cuida or i.id = any(public.sistemas_da_pessoa(v_reg))));
  if v_itens = '{}' then return jsonb_build_object('status', case when v_cuida then 'ok' else 'sem_permissao' end); end if;
  select coalesce(jsonb_agg(jsonb_build_object('registro', x.registro, 'nome', m.nome, 'item_id', i.id, 'item', public.sistema_nome(i.id), 'chave', i.chave, 'nivel', x.nivel, 'nivel_nome', public.nivel_nome(i.niveis, x.nivel),
           'situacao', x.situacao, 'origem', x.origem, 'origem_nome', x.origem_nome, 'desde', x.desde, 'vence_em', x.vence_em) order by m.nome, i.nome), '[]'::jsonb) into r
    from (select a.registro, a.item_id, a.nivel, a.situacao, a.origem, public.origem_nome(a.origem) as origem_nome, a.concedido_em as desde, a.vence_em
            from acessos_concedidos a where a.item_id = any(v_itens) and a.situacao in ('preparando', 'ativo', 'suspenso', 'retirando')
          union all
          select g.registro, g.item_id, g.nivel, 'ativo', 'grupo', g.grupo_nome, null, null from public.pelo_grupo_todos() g where g.item_id = any(v_itens)) x
    join membros m on m.registro = x.registro join itens_de_acesso i on i.id = x.item_id;
  perform public.registrar_ato('acesso', 'exportou', format('Exportou a matriz de acessos (%s linhas)', jsonb_array_length(r)), null, null, null, '{}'::jsonb);
  return jsonb_build_object('status', 'ok', 'linhas', r);
end $$;

-- ============================================================
-- 6. CONCEDER, DEVOLVER, RETIRAR, RENOVAR
-- ============================================================
create or replace function public.acesso_conceder(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); v_reg integer := public.portal_registro_atual(); i itens_de_acesso; a acessos_concedidos; v_para integer := nullif(p ->> 'registro', '')::integer;
  v_nivel text; v_dias integer := nullif(p ->> 'dias', '')::integer; v_motivo text := nullif(btrim(p ->> 'motivo'), ''); v_adm boolean; v_max integer; v_prot text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_adm := public.papel_atual() = 'admin';
  i := public.item_achar(p ->> 'item_id');
  if i.id is null or not coalesce(i.ativo, true) then return jsonb_build_object('status', 'invalido', 'campo', 'item_id'); end if;
  if not public.sistema_gere(i.id) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if i.chave = 'labbio_biometria' then return jsonb_build_object('status', 'tela_propria', 'rota', '#/servicos/biometria'); end if;
  -- grupo se inclui no Diretório, que confere se ele dá papel no portal
  if i.tipo = 'grupo' then return jsonb_build_object('status', 'tela_propria', 'rota', '#/diretorio/grupos'); end if;
  if not exists (select 1 from membros where registro = v_para and public.membro_na_equipe(status)) then return jsonb_build_object('status', 'invalido', 'campo', 'registro'); end if;
  if v_para = v_reg and not v_adm then return jsonb_build_object('status', 'proprio_pedido'); end if;
  if i.sensibilidade = 'critico' and not v_adm then
    return jsonb_build_object('status', 'usar_fluxo', 'protocolo', public.acesso_renovacao(v_para, i.id), 'motivo', 'Sistema crítico só por solicitação, com duas confirmações.'); end if;
  if length(coalesce(v_motivo, '')) < 3 then return jsonb_build_object('status', 'invalido', 'campo', 'motivo', 'motivo', 'Diga por que, em uma frase.'); end if;
  v_nivel := coalesce(nullif(p ->> 'nivel', ''), i.niveis -> 0 ->> 'chave');
  if public.nivel_ordem(i.niveis, v_nivel) is null then return jsonb_build_object('status', 'invalido', 'campo', 'nivel'); end if;
  v_max := coalesce(i.prazo_maximo_dias, 3650);
  if v_dias is not null and v_dias not between 1 and v_max then return jsonb_build_object('status', 'invalido', 'campo', 'dias', 'motivo', format('O prazo vai de 1 a %s dias.', v_max)); end if;
  perform pg_advisory_xact_lock(hashtext('pedido_abrir'), v_para);
  v_prot := public.acesso_renovacao(v_para, i.id);
  if v_prot is not null then return jsonb_build_object('status', 'ja_pedido', 'protocolo', v_prot); end if;
  select * into a from acessos_concedidos where registro = v_para and item_id = i.id;
  if a.situacao = 'ativo' and a.nivel = v_nivel then
    return jsonb_build_object('status', 'ja_tem', 'ja_tem', jsonb_build_object('nivel', a.nivel, 'nivel_nome', public.nivel_nome(i.niveis, a.nivel), 'vence_em', a.vence_em, 'situacao', a.situacao)); end if;
  a := public.acesso_abrir(v_para, i.id, v_nivel, v_dias, 'direto');
  if a.situacao = 'ativo' and a.mudanca is null then
    update acessos_concedidos set concedido_por = v_reg, responsavel = coalesce(public.membro_nome(v_reg), responsavel) where id = a.id;
  end if;
  perform public.registrar_ato('acesso', 'abriu', format('%s vai ter "%s" em %s: %s', public.membro_nome(v_para), public.nivel_nome(i.niveis, v_nivel), public.sistema_nome(i.id), v_motivo), v_para, i.id, null,
    jsonb_build_object('acesso_id', a.id, 'nivel', v_nivel, 'motivo', v_motivo));
  perform public.notificar(array[v_para], 'pessoal_acesso', case when a.situacao = 'ativo' and a.mudanca is null then 'Acesso liberado: ' else 'Acesso a caminho: ' end || public.sistema_nome(i.id), v_motivo, '#/acessos');
  if a.tarefas is not null then
    perform public.notificar(public.sistema_liberam(i.id, v_para), 'pessoal_acesso', 'Falta liberar: ' || public.sistema_nome(i.id), 'Para ' || public.membro_nome(v_para) || '.', '#/acessos/sistemas/' || i.chave); end if;
  return jsonb_build_object('status', 'ok', 'id', a.id, 'situacao', case when a.mudanca is not null then 'preparando' else a.situacao end, 'vence_em', coalesce((a.mudanca ->> 'vence_em')::timestamptz, a.vence_em));
end $$;

-- Quem cuida revoga; o titular devolve. Lê só id e motivo: nível, prazo e
-- pessoa não mudam por aqui.
create or replace function public.acesso_revogar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_reg integer := public.portal_registro_atual(); a acessos_concedidos; v_motivo text := nullif(btrim(p ->> 'motivo'), ''); v_meu boolean; v_nome text; v_era text; v_quem integer[];
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into a from acessos_concedidos where id::text = p ->> 'id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  v_meu := coalesce(a.registro = v_reg, false);
  if not v_meu and not public.sistema_gere(a.item_id) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if a.situacao not in ('preparando', 'ativo', 'suspenso') then return jsonb_build_object('status', 'encerrado'); end if;
  if not v_meu and length(coalesce(v_motivo, '')) < 3 then return jsonb_build_object('status', 'invalido', 'campo', 'motivo', 'motivo', 'Diga por que, em uma frase.'); end if;
  if length(v_motivo) > 1000 then return jsonb_build_object('status', 'invalido', 'campo', 'motivo'); end if;
  v_nome := public.sistema_nome(a.item_id); v_era := a.situacao;
  v_quem := public.sistema_liberam(a.item_id, a.registro);
  a := public.acesso_encerrar(a.id, 'revogado', case when v_meu then 'Devolvido pelo titular' || coalesce(': ' || v_motivo, '') else v_motivo end);
  perform public.registrar_ato('acesso', case when v_meu then 'devolveu' else 'revogou' end,
    format(case when (select tipo from itens_de_acesso where id = a.item_id) = 'grupo' then '%s saiu de %s' when v_meu then '%s devolveu o acesso a %s' else '%s deixa de usar %s' end, public.membro_nome(a.registro), v_nome) || case when not v_meu then ': ' || v_motivo else '' end,
    a.registro, a.item_id, null, jsonb_build_object('acesso_id', a.id, 'antes', jsonb_build_object('nivel', a.nivel, 'situacao', v_era), 'depois', jsonb_build_object('situacao', a.situacao), 'motivo', v_motivo));
  if v_meu then
    perform public.notificar(v_quem, 'pessoal_acesso', public.membro_nome(a.registro) || ' devolveu o acesso a ' || v_nome,
      case when a.situacao = 'retirando' then 'Falta tirar do sistema de verdade.' else 'Não falta nada.' end || coalesce(' ' || v_motivo, ''), '#/acessos/sistemas/' || (select chave from itens_de_acesso where id = a.item_id));
  else
    perform public.notificar(array[a.registro], 'pessoal_acesso', 'Acesso encerrado: ' || v_nome, v_motivo, '#/acessos');
    if a.situacao = 'retirando' then
      perform public.notificar(v_quem, 'pessoal_acesso', 'Falta tirar: ' || v_nome, public.membro_nome(a.registro) || ' ainda está no sistema de verdade.', '#/acessos/sistemas/' || (select chave from itens_de_acesso where id = a.item_id)); end if;
  end if;
  return jsonb_build_object('status', 'ok', 'situacao', a.situacao);
end $$;

-- "Já tirei": só daqui um acesso manual sai de "retirando".
create or replace function public.acesso_retirar_feito(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_reg integer := public.portal_registro_atual(); a acessos_concedidos; v_nota text := nullif(btrim(p ->> 'nota'), '');
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into a from acessos_concedidos where id::text = p ->> 'id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if not public.sistema_gere(a.item_id) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if a.situacao <> 'retirando' then return jsonb_build_object('status', 'encerrado'); end if;
  if (select chave from itens_de_acesso where id = a.item_id) = 'labbio_biometria' then return jsonb_build_object('status', 'tela_propria', 'rota', '#/servicos/biometria'); end if;
  -- quem perdeu o acesso não confirma que ele saiu
  if a.registro = v_reg and public.papel_atual() <> 'admin' then return jsonb_build_object('status', 'proprio_pedido'); end if;
  a := public.acesso_retirado(a.id, v_nota);
  return jsonb_build_object('status', 'ok', 'situacao', a.situacao);
end $$;
create or replace function public.acesso_retirado(p_id uuid, p_nota text)
returns public.acessos_concedidos language plpgsql volatile security definer set search_path = public as $$
declare a acessos_concedidos;
begin
  update acessos_concedidos set situacao = coalesce(fim, 'revogado'), tarefas = null, retirar_ate = null, encerrado_em = now() where id = p_id and situacao = 'retirando' returning * into a;
  if a.id is not null then
    perform public.registrar_ato('acesso', 'retirou', format('%s saiu de %s', public.membro_nome(a.registro), public.sistema_nome(a.item_id)), a.registro, a.item_id, null, jsonb_strip_nulls(jsonb_build_object('acesso_id', a.id, 'nota', p_nota)));
  end if;
  return a;
end $$;

-- O titular renova abrindo pedido; quem cuida renova na hora, nunca o próprio.
create or replace function public.acesso_renovar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); v_reg integer := public.portal_registro_atual(); a acessos_concedidos; i itens_de_acesso; v_dias integer := nullif(p ->> 'dias', '')::integer; v_motivo text := nullif(btrim(p ->> 'motivo'), ''); r jsonb; v_max integer; v_prot text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into a from acessos_concedidos where id::text = p ->> 'id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  select * into i from itens_de_acesso where id = a.item_id;
  if a.registro is distinct from v_reg and not public.sistema_gere(a.item_id) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if a.situacao <> 'ativo' then return jsonb_build_object('status', 'encerrado'); end if;
  if i.chave = 'labbio_biometria' then return jsonb_build_object('status', 'tela_propria', 'rota', '#/servicos/biometria'); end if;
  v_prot := public.acesso_renovacao(a.registro, a.item_id);
  if v_prot is not null then return jsonb_build_object('status', 'ja_pedido', 'protocolo', v_prot); end if;
  v_max := coalesce(i.prazo_maximo_dias, 3650);
  if v_dias is not null and v_dias not between 1 and v_max then return jsonb_build_object('status', 'invalido', 'campo', 'dias', 'motivo', format('O prazo vai de 1 a %s dias.', v_max)); end if;
  if a.registro = v_reg then
    r := public.pedido_abrir(jsonb_strip_nulls(jsonb_build_object('servico', case when i.tipo = 'grupo' then 'grupo' else 'acesso' end, 'item_id', i.id, 'nivel', a.nivel, 'dias', coalesce(v_dias, a.dias), 'motivo', v_motivo)));
    return case when r ->> 'status' = 'ok' then jsonb_build_object('status', 'ok', 'protocolo', r ->> 'protocolo') else r end;
  end if;
  if i.tipo = 'grupo' and public.grupo_da_papel(public.item_grupo(i)) and not public.eh_cuidador() then
    return jsonb_build_object('status', 'usar_fluxo', 'motivo', 'Este grupo dá papel no portal. A renovação passa pelo Depto. de Pessoal.'); end if;
  a := public.acesso_abrir(a.registro, a.item_id, a.nivel, coalesce(v_dias, a.dias), a.origem);
  update acessos_concedidos set concedido_por = v_reg where id = a.id;
  perform public.notificar(array[a.registro], 'pessoal_acesso', 'Acesso renovado: ' || public.sistema_nome(i.id), 'Vale até ' || public.data_por_extenso(a.vence_em) || '.', '#/acessos');
  return jsonb_build_object('status', 'ok', 'vence_em', a.vence_em);
end $$;

-- A planilha: o que já existe lá fora entra como direto, com motivo. O
-- que não vale volta com o porquê, linha a linha.
create or replace function public.acessos_importar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); v_reg integer := public.portal_registro_atual(); v_motivo text := nullif(btrim(p ->> 'motivo'), ''); l jsonb; i itens_de_acesso; a acessos_concedidos; v_para integer; v_nivel text; v_por text;
  v_rec jsonb := '[]'::jsonb; n integer := 0; v_adm boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if length(coalesce(v_motivo, '')) < 3 then return jsonb_build_object('status', 'invalido', 'campo', 'motivo'); end if;
  if jsonb_typeof(p -> 'linhas') is distinct from 'array' or jsonb_array_length(p -> 'linhas') not between 1 and 2000 then return jsonb_build_object('status', 'invalido', 'campo', 'linhas'); end if;
  v_adm := public.papel_atual() = 'admin';
  for l in select * from jsonb_array_elements(p -> 'linhas') loop
    v_por := null; i := public.item_achar(l ->> 'item_id'); v_para := case when l ->> 'registro' ~ '^\d{1,9}$' then (l ->> 'registro')::integer end;
    v_nivel := coalesce(nullif(l ->> 'nivel', ''), i.niveis -> 0 ->> 'chave');
    select * into a from acessos_concedidos where registro = v_para and item_id = i.id;
    v_por := case when i.id is null or not coalesce(i.ativo, true) or not exists (select 1 from membros where registro = v_para and public.membro_na_equipe(status)) then 'nao_encontrado'
      when i.chave = 'labbio_biometria' or i.tipo = 'grupo' then 'tela_propria' when i.sensibilidade = 'critico' and not v_adm then 'usar_fluxo' when v_para = v_reg and not v_adm then 'proprio_pedido'
      when a.situacao in ('preparando', 'ativo', 'suspenso') then 'ja_tem' when public.nivel_ordem(i.niveis, v_nivel) is null then 'invalido' end;
    if v_por is not null then v_rec := v_rec || jsonb_build_object('registro', l -> 'registro', 'item_id', l -> 'item_id', 'motivo', v_por); continue; end if;
    a := public.acesso_abrir(v_para, i.id, v_nivel, null, 'direto');
    -- já existe lá fora: não há o que liberar
    update acessos_concedidos set situacao = 'ativo', tarefas = null, concedido_em = current_date, concedido_por = v_reg, responsavel = coalesce(public.membro_nome(v_reg), 'SOMA') where id = a.id and situacao = 'preparando';
    n := n + 1;
  end loop;
  perform public.registrar_ato('acesso', 'importou', format('Importou %s acessos: %s', n, v_motivo), null, null, null, jsonb_build_object('importados', n, 'recusados', jsonb_array_length(v_rec), 'motivo', v_motivo));
  return jsonb_build_object('status', 'ok', 'importados', n, 'recusados', v_rec);
end $$;

-- ============================================================
-- 7. A ROTINA: avisar e encerrar o que venceu
-- ============================================================
-- Renovação pedida a tempo segura o acesso comum por até 5 dias; o
-- crítico fecha na hora marcada.
-- Os avisos, em dia útil: sete dias antes, e no último dia útil. O dia vem
-- de fora para o teste não depender do dia em que roda.
create or replace function public.acessos_avisar(p_hoje date)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare r record; v_av integer := 0; v_ate date; v_ult date;
begin
  if extract(isodow from p_hoje) > 5 then return 0; end if;
  for r in select a2.id, a2.registro, a2.vence_em, a2.item_id, a2.aviso_7_em, a2.aviso_fim_em from acessos_concedidos a2
            where a2.situacao = 'ativo' and a2.vence_em between now() and now() + interval '7 days' and (a2.aviso_7_em is null or a2.aviso_fim_em is null)
              and public.acesso_renovacao(a2.registro, a2.item_id) is null loop
    v_ate := (r.vence_em at time zone 'America/Sao_Paulo')::date;
    v_ult := v_ate - greatest(extract(isodow from v_ate)::integer - 5, 0);
    if r.aviso_fim_em is null and p_hoje >= v_ult then
      update acessos_concedidos set aviso_fim_em = now(), aviso_7_em = coalesce(aviso_7_em, now()) where id = r.id;
      perform public.notificar(array[r.registro], 'pessoal_acesso', 'Último dia: ' || public.sistema_nome(r.item_id), 'O seu acesso vale até ' || public.data_por_extenso(v_ate) || '. Renove agora se ainda precisa.', '#/acessos');
      v_av := v_av + 1;
    elsif r.aviso_7_em is null then
      update acessos_concedidos set aviso_7_em = now() where id = r.id;
      perform public.notificar(array[r.registro], 'pessoal_acesso', 'Vence logo: ' || public.sistema_nome(r.item_id), 'O seu acesso vale até ' || public.data_por_extenso(v_ate) || '. Se ainda precisa, solicite a renovação.', '#/acessos');
      v_av := v_av + 1;
    end if;
  end loop;
  return v_av;
end $$;
create or replace function public.acessos_vencer()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r record; v_n integer := 0; v_av integer; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; a acessos_concedidos;
begin
  for r in select a2.id, a2.registro, a2.vence_em, a2.item_id, i.sensibilidade, i.chave, public.acesso_renovacao(a2.registro, a2.item_id) as ren
             from acessos_concedidos a2 join itens_de_acesso i on i.id = a2.item_id where a2.situacao in ('ativo', 'suspenso') and a2.vence_em < now() for update of a2 skip locked loop
    continue when r.ren is not null and r.sensibilidade <> 'critico' and r.vence_em > now() - interval '5 days';
    a := public.acesso_encerrar(r.id, 'vencido', 'O prazo terminou', false);
    perform public.registrar_ato('acesso', 'venceu', format('O acesso de %s a %s venceu', public.membro_nome(r.registro), public.sistema_nome(r.item_id)), r.registro, r.item_id, null, jsonb_build_object('acesso_id', r.id, 'depois', jsonb_build_object('situacao', a.situacao)));
    perform public.notificar(array[r.registro], 'pessoal_acesso', 'Acesso vencido: ' || public.sistema_nome(r.item_id), 'O prazo terminou. Se ainda precisa, solicite de novo.', '#/acessos');
    if a.situacao = 'retirando' then
      perform public.notificar(public.sistema_liberam(r.item_id, r.registro), 'pessoal_acesso', 'Falta tirar: ' || public.sistema_nome(r.item_id), 'O acesso de ' || public.membro_nome(r.registro) || ' venceu.', '#/acessos/sistemas/' || r.chave); end if;
    v_n := v_n + 1;
  end loop;
  v_av := public.acessos_avisar(v_hoje);
  return jsonb_build_object('status', 'ok', 'vencidos', v_n, 'avisados', v_av);
end $$;

-- ============================================================
-- 8. OS GATILHOS
-- ============================================================

-- A tabela, venha a escrita de onde vier. As telas antigas marcam e
-- desmarcam ativo; aqui isso vira a situação certa. NÃO é security
-- definer: current_user diz se a escrita veio direto da API.
create or replace function public.acesso_sincronizar()
returns trigger language plpgsql set search_path = public as $$
declare v_direto boolean := current_user in ('anon', 'authenticated'); r record; v_liga boolean;
begin
  if tg_op = 'DELETE' then
    if v_direto then raise exception using errcode = '42501', message = 'Um acesso não se apaga: revogue. O registro de quem entrou fica.'; end if;
    return old;
  end if;
  if v_direto and not public.ato_humano() then raise exception using errcode = '42501', message = 'so_no_portal: um conector não concede nem revoga acessos.'; end if;
  if tg_op = 'INSERT' then
    new.origem := coalesce(new.origem, 'direto');
    if new.situacao is null then new.situacao := case when coalesce(new.ativo, false) then 'ativo' else 'revogado' end; end if;
    v_liga := new.situacao = 'ativo';
  elsif new.situacao is distinct from old.situacao then v_liga := new.situacao = 'ativo';
  elsif new.ativo is distinct from old.ativo then   -- escrita à antiga
    v_liga := coalesce(new.ativo, false);
    select public.item_automatico_id(new.item_id) as auto, public.item_labbio(new.item_id) as labbio into r;
    if v_liga then
      new.situacao := 'ativo'; new.motivo_fim := null; new.fim := null; new.encerrado_em := null; new.retirar_ate := null; new.tarefas := null; new.mudanca := null;
      if old.situacao <> 'preparando' then new.ciclo := old.ciclo + 1; new.nivel := null; new.dias := null; new.vence_em := null; new.concedido_por := null; end if;
    else   -- o LABBIO já confirmou quando desmarca; nos outros, falta tirar
      new.situacao := case when r.auto or r.labbio then 'revogado' else 'retirando' end;
      new.fim := 'revogado'; new.encerrado_em := now(); new.mudanca := null;
      if new.situacao = 'retirando' then new.tarefas := public.acesso_tarefas_id(new.item_id, new.registro); new.retirar_ate := public.horas_uteis(now(), 24); end if;
    end if;
  end if;
  new.ativo := new.situacao = 'ativo';
  if v_direto then
    if tg_op = 'UPDATE' and (new.registro, new.item_id) is distinct from (old.registro, old.item_id) then raise exception using errcode = '42501', message = 'O acesso é de uma pessoa a um sistema: isso não muda.'; end if;
    if (tg_op = 'INSERT' and (new.nivel is not null or new.vence_em is not null or new.solicitacao_id is not null or new.origem <> 'direto' or new.concedido_por is not null or new.situacao not in ('ativo', 'revogado')))
       or (tg_op = 'UPDATE' and new.ativo is not distinct from old.ativo and (new.situacao is distinct from old.situacao or new.nivel is distinct from old.nivel or new.vence_em is distinct from old.vence_em
            or new.origem is distinct from old.origem or new.solicitacao_id is distinct from old.solicitacao_id or new.concedido_por is distinct from old.concedido_por or new.mudanca is distinct from old.mudanca
            or new.tarefas is distinct from old.tarefas or new.prov is distinct from old.prov or new.ciclo is distinct from old.ciclo)) then
      raise exception using errcode = '42501', message = 'Nível, prazo e situação só mudam em Acessos.'; end if;
    if v_liga then
      if new.registro = public.portal_registro_atual() and public.papel_atual() <> 'admin' then raise exception using errcode = '42501', message = 'O próprio acesso é decidido por outra pessoa: solicite em Solicitações.', hint = 'proprio_pedido'; end if;
      if public.item_restrito(new.item_id) then
        raise exception using errcode = '42501', message = 'Este sistema é restrito: o acesso é liberado por solicitação ou em Acessos.', hint = 'usar_fluxo'; end if;
    end if;
  end if;
  return new;
end $$;
-- o gatilho roda como quem escreve; estas três olham o catálogo por ele
create or replace function public.item_automatico_id(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select public.item_automatico(i) from itens_de_acesso i where i.id = p), false) $$;
create or replace function public.item_labbio(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select chave = 'labbio_biometria' from itens_de_acesso where id = p), false) $$;
create or replace function public.item_restrito(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select sensibilidade in ('restrito', 'critico') from itens_de_acesso where id = p), false) $$;
create or replace function public.acesso_tarefas_id(p uuid, p_reg integer) returns jsonb language sql stable security definer set search_path = public as $$
  select public.acesso_tarefas(i, p_reg, true) from itens_de_acesso i where i.id = p $$;
drop trigger if exists acesso_sincronizar on public.acessos_concedidos;
create trigger acesso_sincronizar before insert or update or delete on public.acessos_concedidos for each row execute function public.acesso_sincronizar();

-- A escrita à antiga também entra no registro.
create or replace function public.acesso_anotar()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then return null; end if;
  if tg_op = 'INSERT' and new.situacao = 'ativo' then perform public.acesso_anotar_direto(new.id, 'concedeu');
  elsif tg_op = 'UPDATE' and new.situacao is distinct from old.situacao then perform public.acesso_anotar_direto(new.id, case when new.situacao = 'ativo' then 'concedeu' else 'revogou' end); end if;
  return null;
end $$;
create or replace function public.acesso_anotar_direto(p uuid, p_acao text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare a acessos_concedidos; v_pode boolean := public.eh_cuidador();
begin
  select * into a from acessos_concedidos where id = p;
  if a.id is null or not v_pode or p_acao not in ('concedeu', 'revogou') then return; end if;
  perform public.registrar_ato('acesso', p_acao, format(case p_acao when 'concedeu' then '%s agora entra em %s' else '%s deixa de usar %s' end, public.membro_nome(a.registro), public.sistema_nome(a.item_id)), a.registro, a.item_id, null,
    jsonb_build_object('acesso_id', a.id, 'pela_ficha', true));
end $$;
drop trigger if exists acesso_anotar on public.acessos_concedidos;
create trigger acesso_anotar after insert or update on public.acessos_concedidos for each row execute function public.acesso_anotar();

-- O LABBIO confirmou que tirou a digital: a retirada acabou.
create or replace function public.labbio_revogacao_fecha()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.confirmada_em is not null and old.confirmada_em is null then
    perform public.acesso_retirado(a.id, 'Confirmado pelo LABBIO') from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id
     where a.registro = new.registro and i.chave = 'labbio_biometria' and a.situacao = 'retirando';
  end if;
  return null;
end $$;
drop trigger if exists labbio_revogacao_fecha on public.labbio_revogacoes;
create trigger labbio_revogacao_fecha after update of confirmada_em on public.labbio_revogacoes for each row execute function public.labbio_revogacao_fecha();

-- Conector não muda grupo, situação, cargo nem gestor de ninguém.
create or replace function public.membro_so_gente()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.conector_atual() is not null and current_setting('soma.grupo_pelo_acesso', true) is distinct from '1'
     and (new.grupos, new.status, new.cargo, new.gestor_registro, new.substituto_registro) is distinct from (old.grupos, old.status, old.cargo, old.gestor_registro, old.substituto_registro) then
    raise exception using errcode = '42501', message = 'so_no_portal: um conector não muda grupo, situação, cargo nem gestor.'; end if;
  return new;
end $$;
drop trigger if exists membro_so_gente on public.membros;
create trigger membro_so_gente before update on public.membros for each row execute function public.membro_so_gente();

-- O que os perfis da pessoa dão e alguém precisa liberar (o automático é
-- calculado; crítico, só por pedido).
create or replace function public.perfil_abrir(p_reg integer)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare r record; n integer := 0; v_nome text := public.membro_nome(p_reg);
begin
  for r in select distinct on (i.id) i.id, i.chave, pi.nivel, pi.dias from perfil_itens pi join itens_de_acesso i on i.id = pi.item_id join perfis_de_acesso pf on pf.id = pi.perfil_id
            where pi.perfil_id = any(public.perfis_de(p_reg)) and not public.item_pela_ligacao(pf.grupo_id, i) and coalesce(i.ativo, true) and i.sensibilidade <> 'critico' and i.chave is distinct from 'labbio_biometria' and not public.item_automatico(i)
              and not exists (select 1 from acessos_concedidos a where a.registro = p_reg and a.item_id = i.id and a.situacao in ('preparando', 'ativo', 'suspenso'))
              and public.acesso_renovacao(p_reg, i.id) is null
            order by i.id, public.nivel_ordem(i.niveis, pi.nivel) desc nulls last loop
    perform public.acesso_abrir(p_reg, r.id, r.nivel, r.dias, 'perfil');
    perform public.registrar_ato('acesso', 'abriu', format('%s vai entrar em %s pelo perfil do grupo', v_nome, public.sistema_nome(r.id)), p_reg, r.id);
    perform public.notificar(public.sistema_liberam(r.id, p_reg), 'pessoal_acesso', 'Falta liberar: ' || public.sistema_nome(r.id), 'Para ' || v_nome || ', pelo perfil do grupo.', '#/acessos/sistemas/' || r.chave);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Quem entra num grupo pela ficha, por projeto ou pela tela ganha a linha da
-- participação: desde quando, por quem e, se houver, até quando.
create or replace function public.grupo_participacao(p_reg integer, p_ganhou text[])
returns void language plpgsql volatile security definer set search_path = public as $$
declare r record; v_por integer := public.portal_registro_atual(); n integer;
begin
  if coalesce(p_ganhou, '{}') = '{}' or coalesce(current_setting('soma.grupo_pelo_acesso', true), '') = '1' then return; end if;
  for r in select i.id, g.nome from grupos g join itens_de_acesso i on i.id = g.item_id where g.nome = any(p_ganhou) loop
    insert into acessos_concedidos as x (registro, item_id, ativo, situacao, origem, nivel, concedido_em, concedido_por, responsavel, ciclo, pos_no_grupo)
    values (p_reg, r.id, true, 'ativo', 'direto', 'membro', current_date, v_por, coalesce(public.membro_nome(v_por), 'SOMA'), 1, true)
    on conflict (registro, item_id) do update set situacao = 'ativo', origem = 'direto', nivel = 'membro', dias = null, vence_em = null, solicitacao_id = null, concedido_em = current_date, revogado_em = null,
      concedido_por = v_por, responsavel = excluded.responsavel, motivo_fim = null, fim = null, encerrado_em = null, retirar_ate = null, revisado_em = null, aviso_7_em = null, aviso_fim_em = null,
      ciclo = x.ciclo + 1, pos_no_grupo = true
      where x.situacao not in ('ativo', 'preparando', 'suspenso');
    get diagnostics n = row_count;
    if n > 0 then perform public.registrar_ato('acesso', 'concedeu', format('%s agora está em %s', public.membro_nome(p_reg), r.nome), p_reg, r.id); end if;
  end loop;
end $$;

-- A ficha mudou (tela de grupos, projeto, ficha, importação, dispensa…).
create or replace function public.membro_acessos()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_era boolean; v_esta boolean := public.membro_na_equipe(new.status); r record; v_perdeu text[]; v_ganhou text[]; v_perfis uuid[];
begin
  v_era := tg_op = 'UPDATE' and public.membro_na_equipe(old.status);
  if v_era and not v_esta then   -- saiu da equipe, por qualquer caminho
    -- a ficha guarda em que grupos a pessoa esteve; quem saiu já não conta em nenhum
    update acessos_concedidos a set pos_no_grupo = false from itens_de_acesso i where i.id = a.item_id and i.tipo = 'grupo' and a.registro = new.registro and a.pos_no_grupo;
    for r in select id, item_id from acessos_concedidos where registro = new.registro and situacao in ('preparando', 'ativo', 'suspenso') loop
      perform public.acesso_encerrar(r.id, 'revogado', 'Saiu da equipe');
      perform public.registrar_ato('acesso', 'revogou', format('%s deixa de usar %s: saiu da equipe', new.nome, public.sistema_nome(r.item_id)), new.registro, r.item_id, null, jsonb_build_object('acesso_id', r.id));
    end loop;
    for r in select s.id from portal_solicitacoes s where (s.registro = new.registro or s.para_registro = new.registro) and s.servico is not null and s.status in ('aberta', 'em_analise', 'aprovada') loop
      perform public.pedido_desfazer(r.id, 'A pessoa saiu da equipe.');
    end loop;
    perform public.pedidos_reatribuir(null, new.registro);
    perform public.ligacoes_tocar(coalesce(old.grupos, '{}') || coalesce(new.grupos, '{}'));   -- e sai dos grupos do Google e do GitHub
    perform public.conta_desligar(new.registro);            -- sessões, avisos no aparelho, link da agenda, agentes
    perform public.saida_acompanhar(new.registro, new.status);  -- e o que precisa passar adiante
    return null;
  end if;
  if not v_esta then return null; end if;
  -- nome que não existe mais é grupo renomeado: ninguém saiu
  v_perdeu := case when tg_op = 'UPDATE' then array(select x from unnest(coalesce(old.grupos, '{}')) x where not x = any(coalesce(new.grupos, '{}')) and exists (select 1 from grupos where nome = x)) else '{}' end;
  v_ganhou := array(select x from unnest(coalesce(new.grupos, '{}')) x where tg_op = 'INSERT' or not v_era or not x = any(coalesce(old.grupos, '{}')));
  if v_perdeu = '{}' and v_ganhou = '{}' and tg_op = 'UPDATE' and v_era and new.cargo is not distinct from old.cargo then return null; end if;
  v_perfis := public.perfis_de(new.registro);
  -- o que o perfil dava cai junto com o grupo; e quem saiu do grupo não está mais no sistema que é o grupo
  for r in select a.id, a.item_id, a.origem, i.tipo from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id
            where a.registro = new.registro and a.situacao in ('preparando', 'ativo', 'suspenso')
              and ((a.origem = 'perfil' and not exists (select 1 from perfil_itens pi where pi.item_id = a.item_id and pi.perfil_id = any(v_perfis)))
                or (i.provisao = 'grupo' and a.situacao = 'ativo' and exists (select 1 from grupos g where g.id::text = i.provisao_cfg ->> 'grupo_id' and g.nome = any(v_perdeu)
                      and (i.tipo = 'grupo' or not new.grupos && public.grupo_nomes(g.id))))) loop
    perform public.acesso_encerrar(r.id, 'revogado', 'Mudou de grupo');
    perform public.registrar_ato('acesso', 'revogou', format(case when r.tipo = 'grupo' then '%s saiu de %s' else '%s deixa de usar %s: mudou de grupo' end, new.nome, public.sistema_nome(r.item_id)), new.registro, r.item_id, null, jsonb_build_object('acesso_id', r.id));
  end loop;
  perform public.grupo_participacao(new.registro, v_ganhou);
  perform public.ligacoes_tocar(v_perdeu || v_ganhou);
  perform public.perfil_abrir(new.registro);
  -- o que a pessoa pediu por conta própria: os donos conferem em 7 dias
  if v_perdeu <> '{}' and coalesce(current_setting('soma.grupo_pelo_acesso', true), '') <> '1' then
    perform public.revisao_automatica(new.registro, v_perdeu); end if;
  return null;
end $$;
drop trigger if exists membro_acessos on public.membros;
create trigger membro_acessos after insert or update of grupos, cargo, status on public.membros for each row execute function public.membro_acessos();

-- ============================================================
-- 9. PERMISSÕES
-- ============================================================
do $$
declare f text;
begin
  foreach f in array array['grupo_da_papel(integer)', 'item_automatico(public.itens_de_acesso)', 'item_pela_ligacao(integer,public.itens_de_acesso)', 'grupo_nomes(integer)', 'perfis_de(integer)', 'pelo_grupo_todos(integer,uuid)', 'pelo_grupo(integer)', 'origem_nome(text)',
    'acesso_renovacao(integer,uuid)', 'acesso_linha(public.acessos_concedidos,public.itens_de_acesso,boolean,integer,boolean,boolean)', 'acesso_json(public.acessos_concedidos)', 'pelo_grupo_json(integer)',
    'acesso_tarefas(public.itens_de_acesso,integer,boolean)', 'acesso_no_grupo(integer,integer,boolean)', 'acesso_abrir(integer,uuid,text,integer,text,uuid)', 'acesso_concluir(uuid,text)',
    'acesso_encerrar(uuid,text,text,boolean)', 'acessos_de(integer)', 'acesso_retirado(uuid,text)', 'acessos_vencer()', 'acessos_avisar(date)', 'acesso_sincronizar()', 'acesso_anotar()', 'labbio_revogacao_fecha()', 'membro_so_gente()', 'membro_acessos()', 'perfil_abrir(integer)', 'grupo_participacao(integer,text[])'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  -- as que o gatilho da tabela chama rodam como quem escreve: precisam do grant, e não dizem nada além de sim ou não
  foreach f in array array['item_automatico_id(uuid)', 'item_labbio(uuid)', 'item_restrito(uuid)', 'acesso_tarefas_id(uuid,integer)', 'acesso_anotar_direto(uuid,text)', 'horas_uteis(timestamptz,integer)', 'ato_humano()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['acessos_meus()', 'acessos_da_pessoa(integer)', 'sistemas_lista()', 'sistema_ver(text)', 'acessos_exportar()', 'acesso_conceder(jsonb)', 'acesso_revogar(jsonb)',
    'acesso_retirar_feito(jsonb)', 'acesso_renovar(jsonb)', 'acessos_importar(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

reset check_function_bodies;
select public.conta_ativa_travar();
insert into public.migracoes (id, descricao) values
  ('3.0.0_3_acessos', 'SOMA 3.0.0: acesso com nível, prazo, origem e situação que só conta o que é verdade; o que vem do grupo é calculado; quem sai perde tudo na hora')
on conflict (id) do nothing;

-- CONFERIR: os acessos por situação (os que já existiam ficam ativo ou revogado, sem nível nem prazo)
select situacao, origem, count(*) as acessos, count(*) filter (where nivel is null) as "sem nível escrito" from public.acessos_concedidos group by 1, 2 order by 1, 2;
