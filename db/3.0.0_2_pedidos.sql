-- ============================================================
-- SOMA 3.0.0 (2 de 8): OS PEDIDOS
--
-- Até a 2.43 o pedido entrava numa caixa do Depto. de Pessoal e a pessoa
-- via "aberta" até ver "aprovada". Não dava para saber quem decide, até
-- quando, nem o que falta. Agora o pedido tem caminho:
--
--   1. ANTES DO ENVIO (pedido_previa): as etapas, os nomes e o prazo.
--   2. AS ETAPAS (solicitacao_etapas): uma linha por etapa, com quem
--      decide, a regra (um ou todos) e o prazo, em horas de segunda a
--      sexta. Quem está fora sai da lista, e a linha de quem decide no
--      lugar é fixa: substituto, gestor, grupo dono, admin.
--   3. A LINHA DO TEMPO (solicitacao_eventos): só de acrescentar.
--   4. A DECISÃO (pedido_decidir): aprovar, recusar, pedir informação ou
--      encaminhar. Quem decide só reduz nível e prazo. Ninguém decide o
--      próprio pedido, a não ser o admin (a regra da 2.19.2). Conector
--      de IA não decide nunca.
--   5. A ENTREGA: aprovado, o acesso é aberto (parte 3) ou as tarefas do
--      serviço vão para quem atende.
--
-- O que já existia continua: portal_abrir_solicitacao abre um pedido "à
-- antiga", com uma etapa só (o Depto. de Pessoal), e ele aparece nas
-- funções novas com etapas sintéticas; o cartão em atividades nasce do
-- mesmo jeito; pessoal_solicitacao_decidir decide os antigos como antes
-- e, num pedido com etapas, recusa com "usar_fluxo": não há segunda
-- porta. A biometria do LABBIO segue o fluxo dela (labbio_pedidos).
--
-- Pré-requisito: 3.0.0_1. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.acesso_barrado(boolean,boolean)') is null or to_regprocedure('public.horas_uteis(timestamptz,integer)') is null then
    raise exception using message = 'Falta aplicar a db/3.0.0_1_sistemas_e_fluxos.sql antes desta migração.';
  end if;
end $$;
-- as partes se chamam entre si: o corpo de uma função pode citar a de uma parte seguinte
set check_function_bodies = off;

-- ============================================================
-- 1. AS TABELAS
-- ============================================================
alter table public.portal_solicitacoes add column if not exists servico       text;
alter table public.portal_solicitacoes add column if not exists item_id       uuid references public.itens_de_acesso(id) on delete set null;
alter table public.portal_solicitacoes add column if not exists nivel         text;
alter table public.portal_solicitacoes add column if not exists dias          integer;
alter table public.portal_solicitacoes add column if not exists motivo        text;
alter table public.portal_solicitacoes add column if not exists para_registro integer references public.membros(registro) on delete cascade;
alter table public.portal_solicitacoes add column if not exists fluxo         jsonb;
alter table public.portal_solicitacoes add column if not exists etapa_atual   text;
alter table public.portal_solicitacoes add column if not exists vence_em      timestamptz;
alter table public.portal_solicitacoes add column if not exists atendente     integer references public.membros(registro) on delete set null;
alter table public.portal_solicitacoes add column if not exists concluida_em  timestamptz;
alter table public.portal_solicitacoes add column if not exists aguarda_info  boolean not null default false;
-- "expirado" é um cancelamento que ninguém pediu: 14 dias sem resposta
alter table public.portal_solicitacoes add column if not exists expirado      boolean not null default false;
alter table public.portal_solicitacoes add column if not exists refaz         text;
alter table public.portal_solicitacoes add column if not exists comprovante   text;
-- as tarefas de um serviço sem sistema (conta nova, desligamento…); as de um acesso moram no acesso
alter table public.portal_solicitacoes add column if not exists tarefas       jsonb not null default '[]'::jsonb;
create index if not exists idx_psol_registro on public.portal_solicitacoes (registro, criado_em desc);
create index if not exists idx_psol_status   on public.portal_solicitacoes (status, criado_em desc);
create index if not exists psol_para_ix      on public.portal_solicitacoes (para_registro, criado_em desc) where para_registro is not null;
create index if not exists psol_item_ix      on public.portal_solicitacoes (item_id, status) where item_id is not null;
create index if not exists psol_atendente_ix on public.portal_solicitacoes (atendente) where atendente is not null;
create index if not exists psol_criado_ix    on public.portal_solicitacoes (criado_em desc);
comment on column public.portal_solicitacoes.servico is
  'O serviço do catálogo. Nulo: pedido aberto à antiga (portal_abrir_solicitacao), decidido só pelo Depto. de Pessoal. 3.0.0.';

create table if not exists public.solicitacao_etapas (
  solicitacao_id uuid not null references public.portal_solicitacoes(id) on delete cascade,
  ordem          smallint not null,
  chave          text not null,
  nome           text not null,
  quem           jsonb not null default '{}'::jsonb,   -- a regra do fluxo: dela se refaz a lista quando alguém sai
  aprovadores    integer[] not null default '{}',
  decididos      integer[] not null default '{}',      -- na regra "todos", quem já aprovou
  troca          jsonb not null default '[]'::jsonb,   -- quem está fora, até quando, e quem decide no lugar
  repetida       boolean not null default false,       -- a pessoa já decidiu numa etapa anterior
  regra          text not null default 'um' check (regra in ('um', 'todos')),
  sla_horas      integer not null default 48,
  estado         text not null default 'espera' check (estado in ('espera', 'aberta', 'aguarda_resposta', 'aprovada', 'recusada', 'pulada')),
  aberta_em      timestamptz,
  vence_em       timestamptz,
  decidida_por   integer,
  decidida_em    timestamptz,
  nota           text,
  lembrada_em    timestamptz,
  escalada_em    timestamptz,
  primary key (solicitacao_id, ordem),
  unique (solicitacao_id, chave)
);
create index if not exists solicitacao_etapas_quem on public.solicitacao_etapas using gin (aprovadores);
create index if not exists solicitacao_etapas_andando on public.solicitacao_etapas (estado, vence_em) where estado in ('aberta', 'aguarda_resposta');
create index if not exists solicitacao_etapas_decidiu on public.solicitacao_etapas (decidida_por, decidida_em desc) where decidida_por is not null;

create table if not exists public.solicitacao_eventos (
  id             bigint generated always as identity primary key,
  solicitacao_id uuid not null references public.portal_solicitacoes(id) on delete cascade,
  tipo           text not null check (tipo in ('criou', 'aprovou', 'recusou', 'pediu_info', 'respondeu', 'comentou', 'assumiu',
                                               'encaminhou', 'cobrou', 'concedeu', 'falhou', 'cancelou', 'venceu')),
  autor          integer,
  texto          text,
  dados          jsonb not null default '{}'::jsonb,
  criado_em      timestamptz not null default clock_timestamp(),
  via_conector   text,
  conector_id    text
);
create index if not exists solicitacao_eventos_sol    on public.solicitacao_eventos (solicitacao_id, id);
create index if not exists solicitacao_eventos_autor  on public.solicitacao_eventos (autor, criado_em desc);
create index if not exists solicitacao_eventos_quando on public.solicitacao_eventos (criado_em desc);
drop trigger if exists so_acrescentar on public.solicitacao_eventos;
create trigger so_acrescentar before update or delete on public.solicitacao_eventos
  for each row execute function public.so_acrescentar();
drop trigger if exists so_acrescentar_tudo on public.solicitacao_eventos;
create trigger so_acrescentar_tudo before truncate on public.solicitacao_eventos
  for each statement execute function public.so_acrescentar();

-- quem decide no lugar da pessoa quando ela está fora
alter table public.membros add column if not exists substituto_registro integer;

-- ============================================================
-- 2. AS PEÇAS
-- ============================================================
create or replace function public.pedido_evento(p_sol uuid, p_tipo text, p_texto text default null, p_dados jsonb default '{}'::jsonb)
returns void language sql volatile security definer set search_path = public as $$
  insert into solicitacao_eventos (solicitacao_id, tipo, autor, texto, dados, via_conector, conector_id)
  values (p_sol, p_tipo, public.portal_registro_atual(), nullif(left(btrim(p_texto), 4000), ''), coalesce(p_dados, '{}'::jsonb),
          public.conector_rotulo(), public.conector_atual())
$$;

-- O estado que a tela mostra. O status da tabela continua o de sempre.
create or replace function public.pedido_estado(s public.portal_solicitacoes)
returns text language sql immutable as $$
  select case s.status when 'cancelada' then case when s.expirado then 'expirado' else 'cancelado' end
    when 'recusada' then 'recusado' when 'concluida' then 'concluido'
    -- no pedido à antiga, "aprovada" é o fim; no novo, falta entregar
    when 'aprovada' then case when s.servico is null then 'concluido' else 'concedendo' end
    else case when s.aguarda_info then 'aguarda_resposta' else 'em_aprovacao' end end
$$;
create or replace function public.pedido_anda(s public.portal_solicitacoes)
returns boolean language sql immutable as $$
  select s.status in ('aberta', 'em_analise') or (s.status = 'aprovada' and s.servico is not null)
$$;
create or replace function public.lista_int(p jsonb)
returns integer[] language sql immutable as $$ select array(select x::integer from jsonb_array_elements_text(coalesce(p, '[]'::jsonb)) x) $$;

create or replace function public.data_por_extenso(p date)
returns text language sql immutable as $$
  select extract(day from p)::text || ' de ' || (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from p)::integer]
$$;
create or replace function public.data_por_extenso(p timestamptz)
returns text language sql stable set search_path = public as $$ select public.data_por_extenso((p at time zone 'America/Sao_Paulo')::date) $$;

-- Até quando a pessoa está fora hoje. O motivo não sai daqui: férias e
-- afastamento são privados na agenda.
create or replace function public.fora_ate(p_reg integer)
returns date language plpgsql stable security definer set search_path = public as $$
begin
  return (
  select max((a.fim at time zone 'America/Sao_Paulo')::date) from agenda_ausencias a
   where a.registro = p_reg and a.inicio <= now() and a.fim >= now()
     and (a.tipo in ('ferias', 'afastamento') or (a.tipo = 'ausente' and coalesce(a.dia_inteiro, false))));
end $$;
-- De uma lista, quem pode decidir hoje: está na equipe, não está fora e não é parte.
create or replace function public.quem_pode_hoje(p_regs integer[], p_menos integer[])
returns integer[] language plpgsql stable security definer set search_path = public as $$
begin
  return (
  select coalesce(array_agg(m.registro order by m.registro), '{}') from membros m
   where m.registro = any(coalesce(p_regs, '{}')) and not m.registro = any(coalesce(p_menos, '{}'))
     and public.membro_na_equipe(m.status) and public.fora_ate(m.registro) is null);
end $$;
-- A pessoa dona, se ainda está na equipe; senão, o grupo dono.
create or replace function public.sistema_dono_da_vez(p_item uuid)
returns integer[] language plpgsql stable security definer set search_path = public as $$
begin
  return (
  select coalesce((select array[m.registro] from itens_de_acesso i join membros m on m.registro = i.dono_registro and public.membro_na_equipe(m.status)
                    where i.id = p_item),
                  (select nullif(public.grupo_responsaveis(public.item_grupo(i), true), '{}') from itens_de_acesso i where i.id = p_item and i.tipo = 'grupo'),
                  public.sistema_donos(p_item)));
end $$;

-- Quem decide uma etapa, a partir da regra do fluxo: {aprovadores, troca,
-- sem_gestor}. Quem pediu e quem recebe nunca entram. Se ninguém da regra
-- pode hoje, a linha é: substituto, gestor de quem decidiria, donos do
-- sistema, admin e, por fim, o Depto. de Pessoal. Nunca aprova sozinho.
-- p_menos: em sistema crítico, quem já confirmou antes.
create or replace function public.etapa_resolver(p_quem jsonb, p_item uuid, p_de integer, p_para integer, p_menos integer[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_nao integer[] := array_remove(array[p_de, coalesce(p_para, p_de)], null) || coalesce(p_menos, '{}');
  v_base integer[] := '{}'; v integer[] := '{}'; v_cand integer[]; v_troca jsonb := '[]'::jsonb; v_sem boolean := false; r integer; g integer; n integer;
begin
  case p_quem ->> 'tipo'
    when 'gestor' then
      select array_remove(array[gestor_registro], null) into v_base from membros where registro = coalesce(p_para, p_de);
      v_sem := coalesce(v_base, '{}') = '{}';
    when 'dono'   then v_base := public.sistema_dono_da_vez(p_item);
    when 'papel'  then v_base := public.papel_ativos(p_quem ->> 'valor');
    when 'grupo'  then v_base := public.grupo_ativos((p_quem ->> 'valor')::integer);
    when 'pessoa' then v_base := array[(p_quem ->> 'valor')::integer];
    else null;
  end case;
  v_base := coalesce(v_base, '{}');
  v := public.quem_pode_hoje(v_base, v_nao);
  -- novato sem gestor na ficha: quem cuida da ficha decide
  if v = '{}' and v_sem then v := public.quem_pode_hoje(public.papel_ativos('pessoal'), v_nao); end if;
  if v = '{}' then
    select array_agg(substituto_registro) into v_cand from membros where registro = any(v_base) and substituto_registro is not null;
    v := public.quem_pode_hoje(v_cand, v_nao);
  end if;
  if v = '{}' then
    v_cand := '{}';
    foreach r in array v_base loop
      g := r; n := 0;
      loop
        select gestor_registro into g from membros where registro = g;
        n := n + 1;
        exit when g is null or n > 8;
        if public.quem_pode_hoje(array[g], v_nao) <> '{}' then v_cand := v_cand || g; exit; end if;
      end loop;
    end loop;
    v := public.quem_pode_hoje(v_cand, v_nao);
  end if;
  if v = '{}' and p_item is not null then v := public.quem_pode_hoje(public.sistema_donos(p_item), v_nao); end if;
  if v = '{}' then v := public.quem_pode_hoje(public.papel_ativos('admin'), v_nao); end if;
  if v = '{}' then v := public.quem_pode_hoje(public.papel_ativos('pessoal'), v_nao); end if;
  -- só sobrou gente fora hoje: melhor uma lista de quem volta do que ninguém
  if v = '{}' then
    v := array(select m.registro from membros m where m.registro = any(public.papel_ativos('admin') || public.papel_ativos('pessoal') || v_base)
                and not m.registro = any(v_nao) and public.membro_na_equipe(m.status) order by 1);
  end if;
  -- equipe de um admin só, pedindo para si: é a exceção da 2.19.2
  if v = '{}' then v := array(select x from unnest(public.papel_ativos('admin')) x where not x = any(coalesce(p_menos, '{}'))); end if;
  if not v_base && v then
    select coalesce(jsonb_agg(jsonb_build_object('de', m.registro, 'ate', public.fora_ate(m.registro), 'por', to_jsonb(v))), '[]'::jsonb) into v_troca
      from membros m where m.registro = any(v_base) and not m.registro = any(v_nao) and public.membro_na_equipe(m.status) and public.fora_ate(m.registro) is not null;
  end if;
  return jsonb_build_object('aprovadores', to_jsonb(v), 'troca', v_troca, 'sem_gestor', v_sem);
end $$;

create or replace function public.troca_json(p jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('de', public.pessoa_json((t ->> 'de')::integer), 'ate', t ->> 'ate',
           'por', public.pessoas_json(public.lista_int(t -> 'por')))), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p, '[]'::jsonb)) t
$$;

-- As etapas de um fluxo para um pedido. As que não entram (a condição
-- não vale) ficam de fora. A mesma pessoa em duas etapas decide uma vez
-- ("repetida"); em sistema crítico, a segunda etapa é de outra pessoa.
create or replace function public.fluxo_resolver(p_etapas jsonb, p_item public.itens_de_acesso, p_nivel text, p_dias integer, p_de integer, p_para integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare e jsonb; r jsonb; v jsonb := '[]'::jsonb; v_se jsonb; v_antes integer[] := '{}'; v_ap integer[]; v_critico boolean := coalesce(p_item.sensibilidade = 'critico', false);
begin
  for e in select x from jsonb_array_elements(coalesce(p_etapas, '[]'::jsonb)) with ordinality y(x, o) order by o loop
    v_se := case when jsonb_typeof(e -> 'se') = 'object' then e -> 'se' else '{}'::jsonb end;
    continue when v_se ? 'sensibilidade' and not coalesce(v_se -> 'sensibilidade' ? p_item.sensibilidade, false);
    continue when v_se ? 'nivel' and not coalesce(v_se -> 'nivel' ? p_nivel, false);
    continue when v_se ? 'dias_acima' and not coalesce(p_dias > (v_se ->> 'dias_acima')::integer, true);
    r := public.etapa_resolver(e -> 'quem', p_item.id, p_de, p_para, case when v_critico then v_antes else '{}' end);
    v_ap := public.lista_int(r -> 'aprovadores');
    v := v || jsonb_build_object('chave', e ->> 'chave', 'nome', e ->> 'nome', 'quem', e -> 'quem', 'regra', coalesce(e ->> 'regra', 'um'),
      'sla_horas', coalesce((e ->> 'sla_horas')::integer, 48), 'aprovadores', r -> 'aprovadores', 'troca', r -> 'troca', 'sem_gestor', r -> 'sem_gestor',
      'repetida', not v_critico and cardinality(v_ap) = 1 and v_ap <@ v_antes);
    if cardinality(v_ap) = 1 then v_antes := v_antes || v_ap; end if;
  end loop;
  return v;
end $$;

-- O fluxo de um pedido: o do sistema, o do serviço, ou o da
-- sensibilidade. Sistema aberto, sem fluxo escrito, é automático.
create or replace function public.fluxo_do_pedido(s public.servicos_catalogo, i public.itens_de_acesso)
returns public.fluxos_aprovacao language plpgsql stable security definer set search_path = public as $$
declare f fluxos_aprovacao; v_papel boolean := i.tipo = 'grupo' and public.grupo_da_papel(public.item_grupo(i));
begin
  if i.id is not null then
    -- grupo que dá papel no portal: sempre o responsável e o Depto. de Pessoal
    if v_papel then select * into f from fluxos_aprovacao where chave = 'grupo_papel' and ativo;
    else select * into f from fluxos_aprovacao where id = i.fluxo_id and ativo; end if;
    if f.id is not null then return f; end if;
    if i.sensibilidade = 'aberto' and not coalesce(v_papel, false) then return null; end if;
    select * into f from fluxos_aprovacao
     where chave = case when i.tipo = 'grupo' then 'grupo' else case i.sensibilidade when 'critico' then 'critico' when 'restrito' then 'dono' else 'gestor' end end;
  else
    select * into f from fluxos_aprovacao where id = s.fluxo_id and ativo;
  end if;
  -- sem fluxo nenhum, o Depto. de Pessoal decide: pedido não anda sozinho por falta de cadastro
  if f.id is null then
    f.nome := 'Depto. de Pessoal'; f.versao := 0;
    f.etapas := '[{"chave":"pessoal","nome":"Depto. de Pessoal","quem":{"tipo":"papel","valor":"pessoal"},"regra":"um","sla_horas":48}]'::jsonb;
  end if;
  return f;
end $$;

-- Que campo do formulário não vale; nulo: todos valem.
create or replace function public.pedido_problema_dados(p_campos jsonb, p_dados jsonb)
returns text language plpgsql stable security definer set search_path = public as $$
declare c jsonb; v text;
begin
  for c in select * from jsonb_array_elements(coalesce(p_campos, '[]'::jsonb)) loop
    v := nullif(btrim(coalesce(p_dados ->> (c ->> 'chave'), '')), '');
    if v is null then
      if (c ->> 'obrigatorio')::boolean is true then return c ->> 'chave'; end if;
      continue;
    end if;
    if length(v) < coalesce((c ->> 'minimo')::integer, 0) or length(v) > 4000 then return c ->> 'chave'; end if;
    case c ->> 'tipo'
      when 'numero' then if v !~ '^-?\d+([.,]\d+)?$' then return c ->> 'chave'; end if;
      when 'pessoa' then if not exists (select 1 from membros where registro::text = v) then return c ->> 'chave'; end if;
      when 'email' then if v !~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then return c ->> 'chave'; end if;
      -- uma confirmação obrigatória é um "sim", não um "não"
      when 'sim_nao' then if v not in ('true', 'false') or (v = 'false' and (c ->> 'obrigatorio')::boolean is true) then return c ->> 'chave'; end if;
      when 'escolha' then
        if jsonb_typeof(c -> 'opcoes') = 'array'
           and not exists (select 1 from jsonb_array_elements(c -> 'opcoes') o where coalesce(o ->> 'chave', o #>> '{}') = v) then return c ->> 'chave'; end if;
      when 'data' then
        begin perform v::date; exception when others then return c ->> 'chave'; end;
        -- "depois de" outro campo de data: o fim não vem antes do começo
        if c ? 'depois_de' and nullif(p_dados ->> (c ->> 'depois_de'), '') is not null then
          begin if v::date < (p_dados ->> (c ->> 'depois_de'))::date then return c ->> 'chave'; end if;
          exception when others then return c ->> 'depois_de'; end;
        end if;
      else null;
    end case;
  end loop;
  return null;
end $$;

-- O sistema pelo id ou pela chave.
create or replace function public.item_achar(p text)
returns public.itens_de_acesso language sql stable security definer set search_path = public as $$
  select i from itens_de_acesso i where i.id::text = lower(p) or i.chave = p order by (i.id::text = lower(p)) desc limit 1
$$;

-- O pedido conferido e com o caminho resolvido: a prévia mostra, e o
-- envio grava, exatamente a mesma coisa.
create or replace function public.pedido_montar(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_reg integer := public.portal_registro_atual(); v_para integer := coalesce(nullif(p ->> 'para_registro', '')::integer, v_reg);
  s servicos_catalogo; i itens_de_acesso; f fluxos_aprovacao; v_nivel text := nullif(p ->> 'nivel', ''); v_dias integer; v_max integer; v_padrao integer;
  v_etapas jsonb; v_ja jsonb; v_ordem integer; v_ja_ordem integer; v_ja_vence timestamptz; a record; v_avisos text[] := '{}'; v_prot text; e jsonb; t jsonb;
  m membros; v_tu boolean; v_conta text; v_critico boolean; v_menor text;
begin
  select * into s from servicos_catalogo where chave = coalesce(nullif(p ->> 'servico', ''), 'acesso');
  if not found or not s.ativo then return jsonb_build_object('status', 'invalido', 'campo', 'servico'); end if;
  if s.rota is not null then return jsonb_build_object('status', 'tela_propria', 'rota', s.rota); end if;
  if not public.servico_posso_pedir(s) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if v_reg is null then return jsonb_build_object('status', 'sem_ficha'); end if;   -- a conta técnica de admin não pede
  v_tu := v_para = v_reg;
  select * into m from membros where registro = v_para;
  if not found or not public.membro_na_equipe(m.status) then return jsonb_build_object('status', 'invalido', 'campo', 'para_registro'); end if;

  if s.tipo = 'acesso' then
    i := public.item_achar(p ->> 'item_id');
    if i.id is null or not coalesce(i.ativo, true) then return jsonb_build_object('status', 'invalido', 'campo', 'item_id'); end if;
    if i.chave = 'labbio_biometria' then return jsonb_build_object('status', 'tela_propria', 'rota', '#/servicos/biometria'); end if;
    -- cada serviço com o seu catálogo: grupo entra pelo Diretório, o resto por Acessos
    if (s.chave = 'grupo') is distinct from (i.tipo = 'grupo') then return jsonb_build_object('status', 'invalido', 'campo', 'item_id'); end if;
    if i.tipo = 'grupo' and (select g.entrada from grupos g where g.id = public.item_grupo(i)) = 'fechada' then
      return jsonb_build_object('status', 'fechado', 'campo', 'item_id', 'responsaveis', public.pessoas_json(public.grupo_responsaveis(public.item_grupo(i), true))); end if;
    v_nivel := coalesce(v_nivel, i.niveis -> 0 ->> 'chave');
    v_ordem := public.nivel_ordem(i.niveis, v_nivel);
    if v_ordem is null then return jsonb_build_object('status', 'invalido', 'campo', 'nivel'); end if;
    v_critico := i.sensibilidade = 'critico';
    v_max := coalesce(i.prazo_maximo_dias, 3650); v_padrao := least(coalesce(i.prazo_padrao_dias, public.prazo_padrao(i.sensibilidade)), v_max);
    v_dias := coalesce(nullif(p ->> 'dias', '')::integer, v_padrao);
    if v_dias < 1 or v_dias > v_max then
      return jsonb_build_object('status', 'invalido', 'campo', 'dias', 'motivo', format('O prazo vai de 1 a %s dias.', v_max)); end if;
  else
    v_nivel := null; v_dias := null;
  end if;
  -- pedir para outra pessoa: quem a lidera, quem cuida do sistema, ou quem cuida de todos
  if not v_tu and not (public.eh_cuidador() or m.gestor_registro is not distinct from v_reg or (i.id is not null and v_reg = any(public.sistema_donos(i.id)))) then
    return jsonb_build_object('status', 'sem_permissao', 'campo', 'para_registro'); end if;

  if i.id is not null then
    select ac.nivel, ac.vence_em, ac.situacao into a from acessos_concedidos ac
     where ac.registro = v_para and ac.item_id = i.id and ac.situacao in ('ativo', 'preparando', 'suspenso');
    if found then
      v_ja := jsonb_build_object('nivel', a.nivel, 'nivel_nome', public.nivel_nome(i.niveis, a.nivel), 'vence_em', a.vence_em, 'situacao', a.situacao);
      -- numa linha antiga ninguém escreveu o nível: vale como o menor
      v_ja_ordem := case when a.situacao = 'ativo' then coalesce(public.nivel_ordem(i.niveis, a.nivel), 1) end; v_ja_vence := a.vence_em;
    else
      select g.nivel into a from public.pelo_grupo(v_para) g where g.item_id = i.id order by public.nivel_ordem(i.niveis, g.nivel) desc nulls last limit 1;
      if found then
        v_ja := jsonb_build_object('nivel', a.nivel, 'nivel_nome', public.nivel_nome(i.niveis, a.nivel), 'vence_em', null, 'situacao', 'ativo');
        v_ja_ordem := coalesce(public.nivel_ordem(i.niveis, a.nivel), 1);
      end if;
    end if;
    select protocolo into v_prot from portal_solicitacoes
     where item_id = i.id and coalesce(para_registro, registro) = v_para and status in ('aberta', 'em_analise', 'aprovada') and servico is not null limit 1;
  end if;

  f := public.fluxo_do_pedido(s, i);
  v_etapas := public.fluxo_resolver(f.etapas, i, v_nivel, v_dias, v_reg, v_para);

  for e in select * from jsonb_array_elements(v_etapas) loop
    if (e ->> 'sem_gestor')::boolean then
      v_avisos := v_avisos || case when v_tu then 'Sua ficha ainda não diz quem é o seu gestor; quem decide é o Depto. de Pessoal.'
                                   else 'A ficha não diz quem é o gestor; quem decide é o Depto. de Pessoal.' end; end if;
    for t in select * from jsonb_array_elements(e -> 'troca') loop
      v_avisos := v_avisos || format('%s está fora até %s; quem decide é %s.', public.membro_nome((t ->> 'de')::integer), public.data_por_extenso((t ->> 'ate')::date),
        (select string_agg(x.nome, ' ou ') from (select nome from membros where registro = any(public.lista_int(t -> 'por')) order by nome limit 3) x));
    end loop;
  end loop;
  if i.id is not null then
    if v_critico then v_avisos := v_avisos || 'Sistema crítico: duas pessoas confirmam, e o prazo é menor.'::text; end if;
    v_menor := i.niveis -> 0 ->> 'nome';
    if v_ordem > 1 and v_ordem = jsonb_array_length(i.niveis) then
      v_avisos := v_avisos || format('"%s" é o maior nível. Se "%s" basta, solicite "%s".', public.nivel_nome(i.niveis, v_nivel), v_menor, v_menor); end if;
    v_conta := case when (i.provisao = 'github' or (i.tipo = 'grupo' and exists (select 1 from grupo_ligacoes l where l.provedor = 'github' and l.grupo_id in (select public.grupo_ancestrais(public.item_grupo(i)))))) and not exists (select 1 from contas_externas where registro = v_para and provedor = 'github') then 'github'
                    when i.provisao = 'google' and i.tipo <> 'conta' and m.email_nro is null
                         and not exists (select 1 from contas_externas where registro = v_para and provedor = 'google') then 'google' end;
  end if;

  return jsonb_build_object('status', 'ok', 'servico', s.chave, 'item_id', i.id, 'nivel', v_nivel, 'dias', v_dias, 'para', v_para,
    'fluxo', case when f.nome is not null then jsonb_build_object('id', f.id, 'nome', f.nome, 'versao', f.versao) end, 'etapas', v_etapas,
    'automatico', jsonb_array_length(v_etapas) = 0, 'avisos', (select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from unnest(v_avisos) x), 'ja_tem', v_ja, 'aberto', v_prot,
    'precisa_conta', v_conta, 'provisao', i.provisao, 'manual', i.id is not null and not public.provisao_automatica(i.provisao),
    'vence_em', case when i.id is not null then public.vence_no_dia(v_dias, v_critico) end,
    -- o mesmo nível ou menor, por igual prazo ou menos, não é um pedido
    'cobre', coalesce(v_ja_ordem >= v_ordem and (v_ja_vence is null or v_ja_vence >= public.vence_no_dia(v_dias, v_critico)), false));
end $$;

-- ============================================================
-- 3. ANTES DO ENVIO
-- ============================================================
create or replace function public.servicos_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  return jsonb_build_object('status', 'ok', 'servicos', coalesce((
    select jsonb_agg(jsonb_build_object('chave', s.chave, 'nome', s.nome, 'grupo', s.grupo, 'resumo', s.resumo, 'tipo', s.tipo, 'campos', s.campos,
             'prazo_tipico_horas', case when s.rota is null then s.prazo_tipico_horas end, 'icone', s.icone, 'ordem', s.ordem, 'rota', s.rota, 'quem_pede', s.quem_pede) order by s.ordem, s.nome)
      from servicos_catalogo s where public.servico_posso_pedir(s)), '[]'::jsonb));
end $$;

-- O catálogo que se procura: primeiro o que a equipe da pessoa já usa.
create or replace function public.itens_para_pedir(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); v_busca text := nullif(public.texto_norm(btrim(p ->> 'busca')), '');
  v_pai uuid := (public.item_achar(nullif(p ->> 'pai', ''))).id; m membros; v_perto integer[]; r jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if nullif(p ->> 'pai', '') is not null and v_pai is null then return jsonb_build_object('status', 'nao_encontrado'); end if;
  select * into m from membros where registro = v_reg;
  -- a equipe da pessoa: quem a lidera, quem tem o mesmo gestor, quem divide um grupo
  v_perto := array(select x.registro from membros x where x.registro <> coalesce(v_reg, -1) and public.membro_na_equipe(x.status)
                    and (x.registro = m.gestor_registro or x.gestor_registro = m.gestor_registro or x.gestor_registro = v_reg or x.grupos && m.grupos));
  with itens as materialized (
      select i.* from itens_de_acesso i left join itens_de_acesso pai on pai.id = i.pai_id
       where coalesce(i.ativo, true) and i.tipo is distinct from 'grupo' and case when v_pai is not null then i.pai_id = v_pai when v_busca is not null then true else i.pai_id is null end
         and (v_busca is null or public.texto_norm(concat_ws(' ', i.nome, i.descricao, pai.nome, array_to_string(i.apelidos, ' '))) like '%' || replace(replace(v_busca, '%', '\%'), '_', '\_') || '%')
    ), uso as (
      select a.item_id, count(*) as n, array_agg(a.registro order by a.registro = any(v_perto) desc, a.concedido_em desc nulls last) as quem, bool_or(a.registro = any(v_perto)) as perto
        from acessos_concedidos a where a.situacao = 'ativo' and a.registro <> coalesce(v_reg, -1) group by a.item_id
    ), linha as (
      select i.nome, coalesce(u.n, 0) as n, coalesce(u.perto, false) as perto,
          public.sistema_json(x) || jsonb_build_object('usam', coalesce(u.n, 0), 'colegas', public.pessoas_json(u.quem[1:4]), 'da_equipe', coalesce(u.perto, false),
          'tenho', coalesce((select jsonb_build_object('situacao', a.situacao, 'nivel', a.nivel, 'nivel_nome', public.nivel_nome(i.niveis, a.nivel), 'vence_em', a.vence_em)
                      from acessos_concedidos a where a.registro = v_reg and a.item_id = i.id and a.situacao in ('preparando', 'ativo', 'suspenso')),
                    (select jsonb_build_object('situacao', 'ativo', 'nivel', g.nivel, 'nivel_nome', public.nivel_nome(i.niveis, g.nivel), 'vence_em', null)
                      from public.pelo_grupo(v_reg) g where g.item_id = i.id limit 1)),
          'pedido_aberto', (select s.protocolo from portal_solicitacoes s where s.item_id = i.id and coalesce(s.para_registro, s.registro) = v_reg
                              and s.servico is not null and s.status in ('aberta', 'em_analise', 'aprovada') limit 1)) as j
        from itens i join itens_de_acesso x on x.id = i.id left join uso u on u.item_id = i.id)
  select coalesce(jsonb_agg(j order by perto desc, n desc, nome), '[]'::jsonb) into r from linha;
  return jsonb_build_object('status', 'ok', 'itens', r);
end $$;

create or replace function public.pedido_previa(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); r jsonb; v_h integer := 0; v_tip integer; e jsonb; v_et jsonb := '[]'::jsonb; v_em timestamptz := now(); v_man boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  r := public.pedido_montar(p);
  if r ->> 'status' <> 'ok' then return r; end if;
  for e in select x from jsonb_array_elements(r -> 'etapas') with ordinality y(x, o) order by o loop
    if not (e ->> 'repetida')::boolean then v_em := public.horas_uteis(v_em, (e ->> 'sla_horas')::integer); v_h := v_h + (e ->> 'sla_horas')::integer; end if;
    v_et := v_et || jsonb_build_object('chave', e ->> 'chave', 'nome', e ->> 'nome', 'regra', e ->> 'regra', 'sla_horas', (e ->> 'sla_horas')::integer, 'vence_em', v_em,
      'pessoas', public.pessoas_json(public.lista_int(e -> 'aprovadores')), 'troca', public.troca_json(e -> 'troca'), 'repetida', (e ->> 'repetida')::boolean);
  end loop;
  select prazo_tipico_horas into v_tip from servicos_catalogo where chave = r ->> 'servico';
  v_man := (r ->> 'manual')::boolean;
  return jsonb_build_object('status', 'ok', 'etapas', v_et,
    -- o típico do serviço, sem passar da soma dos prazos das etapas (mais um dia, se alguém libera à mão)
    'prazo_tipico_horas', least(v_h, coalesce(v_tip, v_h)) + case when v_man then 24 else 0 end,
    'automatico', r -> 'automatico', 'manual', v_man, 'provisao', r -> 'provisao', 'avisos', r -> 'avisos', 'ja_tem', r -> 'ja_tem', 'pedido_aberto', r -> 'aberto',
    'precisa_conta', r -> 'precisa_conta', 'nivel', r -> 'nivel', 'dias', r -> 'dias', 'vence_em', r -> 'vence_em', 'fluxo', r -> 'fluxo');
end $$;

-- ============================================================
-- 4. QUEM PODE O QUÊ NUM PEDIDO
-- ============================================================

-- Quem libera (ou retira) de verdade: a pessoa dona; sem ela hoje, os
-- donos; sem eles, o Depto. de Pessoal; por fim, o admin. Nunca para si.
create or replace function public.sistema_liberam(p_item uuid, p_menos integer default null)
returns integer[] language plpgsql stable security definer set search_path = public as $$
declare v integer[] := '{}'; v_nao integer[] := array_remove(array[p_menos], null);
begin
  if p_item is not null then
    v := public.quem_pode_hoje(public.sistema_dono_da_vez(p_item), v_nao);
    if v = '{}' then v := public.quem_pode_hoje(public.sistema_donos(p_item), v_nao); end if;
  end if;
  if v = '{}' then v := public.quem_pode_hoje(public.papel_ativos('pessoal'), v_nao); end if;
  if v = '{}' then v := public.quem_pode_hoje(public.papel_ativos('admin'), v_nao); end if;
  if v = '{}' then v := public.papel_ativos('admin'); end if;
  return v;
end $$;
create or replace function public.pedido_atendentes(s public.portal_solicitacoes)
returns integer[] language plpgsql stable security definer set search_path = public as $$
begin
  return (
  select case when s.atendente is not null then array[s.atendente] else public.sistema_liberam(s.item_id, coalesce(s.para_registro, s.registro)) end);
end $$;

-- "Próprio": de quem pediu ou de quem vai receber.
create or replace function public.pedido_proprio(s public.portal_solicitacoes, p_reg integer)
returns boolean language sql immutable as $$
  select coalesce(p_reg = s.registro or p_reg = s.para_registro, false)
$$;

-- Quem é parte do pedido (e por isso o lê): quem pediu, quem recebe, quem
-- decide ou decidiu em qualquer etapa, quem libera, e quem cuida de todos.
create or replace function public.pedido_parte(s public.portal_solicitacoes, p_reg integer)
returns boolean language sql stable security definer set search_path = public as $$
  select public.eh_cuidador() or (p_reg is not null and coalesce(
       public.pedido_proprio(s, p_reg) or coalesce(p_reg = s.atendente, false)
    or exists (select 1 from solicitacao_etapas e where e.solicitacao_id = s.id and (p_reg = any(e.aprovadores) or p_reg = e.decidida_por))
    or (s.item_id is not null and p_reg = any(public.sistema_donos(s.item_id))), false))
$$;

-- Tudo o que a pessoa pode fazer num pedido, de uma vez. p_papel e
-- p_humano vêm prontos: numa lista de cem pedidos, valem para todos.
create or replace function public.pedido_posso(s public.portal_solicitacoes, p_reg integer, p_papel text, p_humano boolean)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_admin boolean := p_papel = 'admin'; v_cuida boolean := p_papel in ('admin', 'pessoal'); v_meu boolean := public.pedido_proprio(s, p_reg);
  v_anda boolean := public.pedido_anda(s); e solicitacao_etapas; v_dec boolean := false; v_lib boolean := false; v_labbio boolean := false; v_ult timestamptz; v_atende boolean := false;
  v_ren boolean := false;
begin
  if v_anda and s.servico is null then
    v_labbio := exists (select 1 from labbio_pedidos l where l.solicitacao_id = s.id);
    v_dec := p_humano and v_cuida and not s.aguarda_info and (not v_meu or v_admin)
             and not exists (select 1 from labbio_pedidos l where l.solicitacao_id = s.id and l.etapa <> 'pessoal');
  elsif v_anda and s.status <> 'aprovada' and p_humano and not s.aguarda_info then
    select * into e from solicitacao_etapas where solicitacao_id = s.id and estado = 'aberta';
    v_dec := e.ordem is not null and (v_admin or (not v_meu and coalesce(p_reg = any(e.aprovadores) and not p_reg = any(e.decididos), false)));
  elsif v_anda and s.status = 'aprovada' then
    v_atende := coalesce(p_reg = s.atendente, false) or (s.item_id is not null and coalesce(p_reg = any(public.sistema_donos(s.item_id)), false));
    v_lib := p_humano and (v_cuida or v_atende) and (not v_meu or v_admin);
  end if;
  if v_meu and v_anda and not s.aguarda_info then select max(criado_em) into v_ult from solicitacao_eventos where solicitacao_id = s.id and tipo = 'cobrou'; end if;
  if v_meu and s.status = 'concluida' and s.item_id is not null then
    v_ren := exists (select 1 from acessos_concedidos a where a.solicitacao_id = s.id and a.registro = p_reg and a.situacao = 'ativo' and a.vence_em is not null)
      and not exists (select 1 from portal_solicitacoes x where x.item_id = s.item_id and coalesce(x.para_registro, x.registro) = p_reg and x.servico is not null and x.status in ('aberta', 'em_analise', 'aprovada')); end if;
  return jsonb_build_object('decidir', v_dec, 'conceder', v_lib, 'responder', v_meu and v_anda and s.aguarda_info, 'comentar', v_anda,
    'cancelar', p_humano and v_meu and v_anda and not v_labbio,
    'cobrar', p_humano and v_meu and v_anda and not s.aguarda_info and coalesce(v_ult < now() - interval '24 hours', true),
    'assumir', p_humano and p_reg is not null and v_anda and s.atendente is null and not v_meu and (v_dec or v_lib or v_cuida),
    'refazer', v_meu and s.servico is not null and s.status in ('recusada', 'cancelada'), 'renovar', v_ren);
end $$;

-- O que pesa na decisão, em frases. Só para quem decide ou cuida.
create or replace function public.pedido_alertas(s public.portal_solicitacoes, i public.itens_de_acesso)
returns text[] language plpgsql stable security definer set search_path = public as $$
declare v_para integer := coalesce(s.para_registro, s.registro); m membros; v text[] := '{}'; r record; v_padrao integer;
begin
  if not public.pedido_anda(s) then return v; end if;
  select * into m from membros where registro = v_para;
  if not public.membro_na_equipe(m.status) then v := v || 'A pessoa não está na equipe.'::text;
  elsif m.status <> 'Ativo' then v := v || 'A pessoa está em pausa ou avaliação.'::text; end if;
  if i.id is null then return v; end if;
  if coalesce(s.dados ->> 'nao_sei', '') = 'true' then v := v || 'A pessoa não sabe qual: escolha antes de aprovar.'::text; end if;
  select x.respondido_em into r from portal_solicitacoes x where x.item_id = i.id and coalesce(x.para_registro, x.registro) = v_para and x.status = 'recusada' and x.id <> s.id
   order by x.respondido_em desc nulls last limit 1;
  if found then v := v || format('Uma solicitação igual foi recusada em %s.', public.data_por_extenso(r.respondido_em)); end if;
  if i.sensibilidade = 'critico' then v := v || 'Sistema crítico: quem confirmar depois precisa ser outra pessoa.'::text; end if;
  if i.provisao = 'github' and not exists (select 1 from contas_externas c where c.registro = v_para and c.provedor = 'github') then
    v := v || 'A pessoa ainda não disse o usuário dela no GitHub.'::text; end if;
  v_padrao := coalesce(i.prazo_padrao_dias, public.prazo_padrao(i.sensibilidade));
  if s.dias > v_padrao then v := v || format('%s dias solicitados; o padrão deste sistema é %s.', s.dias, v_padrao); end if;
  select a.motivo_fim, a.encerrado_em, a.situacao into r from acessos_concedidos a
   where a.registro = v_para and a.item_id = i.id and a.situacao in ('revogado', 'vencido') and a.encerrado_em is not null;
  if found then v := v || format('Já teve este acesso: %s em %s%s.', case r.situacao when 'vencido' then 'venceu' else 'foi retirado' end,
    public.data_por_extenso(r.encerrado_em), coalesce(' (' || r.motivo_fim || ')', '')); end if;
  return v;
end $$;

-- ============================================================
-- 5. O PEDIDO, NUMA LINHA E POR INTEIRO
-- ============================================================
-- quem decidiu um pedido antigo está gravado pelo nome
create or replace function public.pessoa_pelo_nome(p_nome text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when p_nome is null then null else coalesce(
    (select public.pessoa_json(registro) from membros where nome = p_nome order by public.membro_na_equipe(status) desc limit 1),
    jsonb_build_object('registro', null, 'nome', p_nome, 'cargo', null, 'foto_url', null)) end
$$;

create or replace function public.pedido_etapas(s public.portal_solicitacoes)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare l labbio_pedidos; v_est text;
begin
  if s.servico is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('ordem', e.ordem, 'chave', e.chave, 'nome', e.nome, 'regra', e.regra, 'estado', e.estado,
        'sla_horas', e.sla_horas, 'aberta_em', e.aberta_em, 'vence_em', e.vence_em, 'atrasada', coalesce(e.estado = 'aberta' and e.vence_em < now(), false),
        'pessoas', public.pessoas_json(e.aprovadores), 'troca', public.troca_json(e.troca), 'repetida', e.repetida, 'decididos', public.pessoas_json(e.decididos),
        'decidida_por', public.pessoa_json(e.decidida_por), 'decidida_em', e.decidida_em, 'nota', e.nota) order by e.ordem)
        from solicitacao_etapas e where e.solicitacao_id = s.id), '[]'::jsonb);
  end if;
  -- sintéticas: o pedido à antiga tem uma etapa; o da biometria, duas
  select * into l from labbio_pedidos where solicitacao_id = s.id;
  v_est := case when l.id is not null then
             case when l.etapa in ('rascunho', 'pessoal') then 'aberta' when l.etapa = 'devolvido' and l.encaminhado_em is null then 'aguarda_resposta'
                  when l.etapa = 'negado_pessoal' then 'recusada'
                  when l.etapa = 'cancelado' and l.encaminhado_em is null then 'pulada' else 'aprovada' end
           else case when s.status in ('aberta', 'em_analise') then case when s.aguarda_info then 'aguarda_resposta' else 'aberta' end
                     when s.status = 'recusada' then 'recusada' when s.status = 'cancelada' then 'pulada' else 'aprovada' end end;
  return jsonb_build_array(jsonb_build_object('ordem', 1, 'chave', 'pessoal', 'nome', 'Depto. de Pessoal', 'regra', 'um', 'estado', v_est,
      'sla_horas', 48, 'aberta_em', s.criado_em, 'vence_em', public.horas_uteis(s.criado_em, 48),
      'atrasada', v_est = 'aberta' and public.horas_uteis(s.criado_em, 48) < now(), 'troca', '[]'::jsonb, 'repetida', false,
      'pessoas', public.pessoas_json(array_remove(public.papel_ativos('pessoal'), s.registro)), 'decididos', '[]'::jsonb,
      'decidida_por', case when l.id is null and v_est in ('aprovada', 'recusada') then public.pessoa_pelo_nome(s.respondido_por) end,
      'decidida_em', case when l.id is null and v_est in ('aprovada', 'recusada') then s.respondido_em else l.encaminhado_em end,
      'nota', case when v_est in ('aprovada', 'recusada') and l.id is null then s.resposta end))
    || case when l.id is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('ordem', 2, 'chave', 'labbio', 'nome', 'LABBIO', 'regra', 'um',
      'estado', case l.etapa when 'concedido' then 'aprovada' when 'negado_labbio' then 'recusada' when 'labbio' then 'aberta'
                             when 'negado_pessoal' then 'pulada' when 'cancelado' then 'pulada'
                             when 'devolvido' then case when l.encaminhado_em is null then 'espera' else 'aguarda_resposta' end else 'espera' end,
      'sla_horas', 72, 'aberta_em', l.encaminhado_em, 'vence_em', case when l.encaminhado_em is not null then public.horas_uteis(l.encaminhado_em, 72) end,
      'atrasada', coalesce(l.etapa = 'labbio' and public.horas_uteis(l.encaminhado_em, 72) < now(), false), 'troca', '[]'::jsonb, 'repetida', false,
      'pessoas', '[]'::jsonb, 'decididos', '[]'::jsonb, 'decidida_por', null, 'decidida_em', null, 'nota', null)) end;
end $$;

create or replace function public.pedido_eventos(s public.portal_solicitacoes)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.j order by x.quando, x.ord), '[]'::jsonb) from (
    select e.criado_em as quando, e.id as ord, jsonb_build_object('id', e.id, 'tipo', e.tipo, 'autor', public.pessoa_json(e.autor), 'texto', e.texto,
             'dados', e.dados, 'criado_em', e.criado_em, 'via_conector', e.via_conector) as j
      from solicitacao_eventos e where e.solicitacao_id = s.id
    union all   -- o pedido à antiga conta a própria história
    select s.criado_em, 0, jsonb_build_object('id', null, 'tipo', 'criou', 'autor', public.pessoa_json(s.registro), 'texto', null, 'dados', '{}'::jsonb,
             'criado_em', s.criado_em, 'via_conector', null) where s.servico is null
    union all
    select s.respondido_em, 0, jsonb_build_object('id', null, 'tipo', case when s.status = 'recusada' then 'recusou' when s.status = 'cancelada' then 'cancelou'
             when s.status = 'em_analise' then 'assumiu' else 'aprovou' end, 'autor', public.pessoa_pelo_nome(s.respondido_por), 'texto', s.resposta,
             'dados', '{}'::jsonb, 'criado_em', s.respondido_em, 'via_conector', null)
     where s.servico is null and s.respondido_em is not null and not s.aguarda_info) x
$$;

-- O pedido numa linha de lista. Os alertas só vão para quem decide.
create or replace function public.pedido_resumo(s public.portal_solicitacoes, p_reg integer, p_papel text, p_humano boolean)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  c servicos_catalogo; i itens_de_acesso; e solicitacao_etapas; v_total integer; v_estado text := public.pedido_estado(s); v_posso jsonb; v_al text[] := '{}'; v_com jsonb; v_vence timestamptz;
  v_dp integer[];
begin
  select * into c from servicos_catalogo where chave = coalesce(s.servico, case when s.tipo in ('acesso', 'afastamento', 'desligamento', 'reuniao_1_1') then s.tipo else 'outro' end);
  select * into i from itens_de_acesso where id = coalesce(s.item_id, case when s.dados ->> 'item_id' ~ '^[0-9a-fA-F-]{36}$' then (s.dados ->> 'item_id')::uuid end);
  v_posso := public.pedido_posso(s, p_reg, p_papel, p_humano);
  if s.servico is not null and v_estado in ('em_aprovacao', 'aguarda_resposta') then
    select * into e from solicitacao_etapas where solicitacao_id = s.id and estado in ('aberta', 'aguarda_resposta');
    select count(*) into v_total from solicitacao_etapas where solicitacao_id = s.id;
  end if;
  if (v_posso ->> 'decidir')::boolean or (v_posso ->> 'conceder')::boolean or (p_papel in ('admin', 'pessoal') and not public.pedido_proprio(s, p_reg)) then
    v_al := public.pedido_alertas(s, case when s.servico is not null then i end); end if;
  if s.servico is null and v_estado = 'em_aprovacao' then v_dp := array_remove(public.papel_ativos('pessoal'), s.registro); end if;
  v_com := case v_estado when 'aguarda_resposta' then jsonb_build_array(public.pessoa_json(s.registro))
                         when 'concedendo' then public.pessoas_json(public.pedido_atendentes(s))
                         when 'em_aprovacao' then public.pessoas_json(coalesce(v_dp, array(select x from unnest(e.aprovadores) x where not x = any(e.decididos))))
                         else '[]'::jsonb end;
  v_vence := case when v_estado = 'em_aprovacao' and s.servico is null then public.horas_uteis(s.criado_em, 48) when v_estado in ('em_aprovacao', 'concedendo') then s.vence_em end;
  return jsonb_build_object('id', s.id, 'protocolo', s.protocolo, 'servico', jsonb_build_object('chave', coalesce(s.servico, c.chave, s.tipo), 'nome', coalesce(c.nome, s.titulo), 'icone', c.icone),
    'titulo', s.titulo, 'motivo', coalesce(s.motivo, s.dados ->> 'justificativa', s.dados ->> 'motivo', s.dados ->> 'descricao', s.dados ->> 'tema'),
    'estado', v_estado, 'item', public.sistema_breve(i), 'nivel', s.nivel, 'nivel_nome', public.nivel_nome(i.niveis, s.nivel), 'dias', s.dias,
    'de', public.pessoa_json(s.registro), 'para', public.pessoa_json(coalesce(s.para_registro, s.registro)), 'com', v_com,
    'criado_em', s.criado_em, 'vence_em', v_vence, 'atrasado', coalesce(v_vence < now(), false),
    'concluida_em', coalesce(s.concluida_em, case when s.servico is null and v_estado in ('concluido', 'recusado') then s.respondido_em end),
    'etapa', case when e.ordem is not null then jsonb_build_object('chave', e.chave, 'nome', e.nome, 'ordem', e.ordem, 'total', v_total)
                  when s.servico is null and v_estado in ('em_aprovacao', 'aguarda_resposta') then '{"chave":"pessoal","nome":"Depto. de Pessoal","ordem":1,"total":1}'::jsonb end,
    'atendente', public.pessoa_json(s.atendente), 'alertas', to_jsonb(v_al),
    -- dá para aprovar junto com outros: sistema comum, nada pedindo atenção
    'lote', (v_posso ->> 'decidir')::boolean and s.servico is not null and coalesce(i.sensibilidade in ('aberto', 'interno'), false) and v_al = '{}',
    'posso', v_posso, 'antigo', s.servico is null,
    'href', case when s.servico is null and s.registro = p_reg and exists (select 1 from labbio_pedidos l where l.solicitacao_id = s.id)
                 then '#/servicos/biometria' else '#/pedidos/' || s.protocolo end);
end $$;

-- O que quem decide precisa saber para decidir em vinte segundos.
create or replace function public.pedido_contexto(s public.portal_solicitacoes, p_alertas jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_para integer := coalesce(s.para_registro, s.registro); m membros; i itens_de_acesso; v_n integer := 0; v_usam integer := 0;
begin
  select * into m from membros where registro = v_para;
  select * into i from itens_de_acesso where id = s.item_id;
  if i.id is not null then
    select count(*) filter (where a.registro <> v_para and o.grupos && m.grupos), count(*) into v_n, v_usam
      from acessos_concedidos a join membros o on o.registro = a.registro where a.item_id = i.id and a.situacao = 'ativo';
  end if;
  return jsonb_build_object(
    'acessos_atuais', coalesce((select jsonb_agg(public.acesso_json(a) order by a.vence_em nulls last)
         from acessos_concedidos a where a.registro = v_para and a.situacao in ('ativo', 'preparando', 'suspenso', 'retirando') and a.item_id is distinct from i.id), '[]'::jsonb),
    'perfis', coalesce((select jsonb_agg(jsonb_build_object('id', pf.id, 'nome', pf.nome, 'da_este', exists (select 1 from perfil_itens pi where pi.perfil_id = pf.id and pi.item_id = i.id)) order by pf.nome)
         from perfis_de_acesso pf where pf.id = any(public.perfis_de(v_para))), '[]'::jsonb),
    'grupos', to_jsonb(coalesce(m.grupos, '{}')), 'gestor', public.pessoa_json(m.gestor_registro), 'na_equipe_desde', m.data_ingresso,
    'outros_do_grupo', v_n, 'usam', v_usam,
    'anteriores', coalesce((select jsonb_agg(jsonb_build_object('protocolo', x.protocolo, 'titulo', x.titulo, 'estado', public.pedido_estado(x.y), 'criado_em', x.criado_em,
          'nota', x.resposta, 'por', case when x.status = 'recusada' then public.pessoa_pelo_nome(x.respondido_por) end) order by x.criado_em desc)
          from (select y, y.protocolo, y.titulo, y.criado_em, y.resposta, y.status, y.respondido_por from portal_solicitacoes y
                 where y.item_id = i.id and coalesce(y.para_registro, y.registro) = v_para and y.id <> s.id order by y.criado_em desc limit 5) x), '[]'::jsonb),
    'conta_externa', case when i.provisao in ('github', 'google') then coalesce(
          (select jsonb_build_object('provedor', c.provedor, 'identificador', c.identificador, 'verificada', c.verificada_em is not null) from contas_externas c where c.registro = v_para and c.provedor = i.provisao),
          jsonb_build_object('provedor', i.provisao, 'identificador', case when i.provisao = 'google' then m.email_nro end, 'verificada', false)) end,
    'filhos', case when coalesce(s.dados ->> 'nao_sei', '') = 'true' then coalesce((select jsonb_agg(public.sistema_breve(f) order by f.nome) from itens_de_acesso f
          where f.pai_id = i.id and coalesce(f.ativo, true)), '[]'::jsonb) else '[]'::jsonb end,
    'alertas', p_alertas);
end $$;

create or replace function public.pedido_ver(p_protocolo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); s portal_solicitacoes; v_reg integer := public.portal_registro_atual(); v_papel text; v_res jsonb; v_posso jsonb;
  v_conc jsonb; a acessos_concedidos; v_ult timestamptz;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into s from portal_solicitacoes where protocolo = upper(btrim(p_protocolo));
  -- quem não é parte recebe a mesma resposta de um protocolo que não existe
  if not found or not public.pedido_parte(s, v_reg) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  v_papel := public.papel_atual();
  v_res := public.pedido_resumo(s, v_reg, v_papel, public.ato_humano()); v_posso := v_res -> 'posso';
  select * into a from acessos_concedidos ac where s.item_id is not null and ac.item_id = s.item_id and (ac.solicitacao_id = s.id or ac.mudanca ->> 'solicitacao_id' = s.id::text) limit 1;
  if a.id is not null then
    v_conc := jsonb_build_object('acesso_id', a.id, 'situacao', case when a.mudanca is not null then 'preparando' else a.situacao end, 'tarefas', coalesce(a.tarefas, '[]'::jsonb),
      'vence_em', coalesce((a.mudanca ->> 'vence_em')::timestamptz, a.vence_em), 'nivel', coalesce(a.mudanca ->> 'nivel', a.nivel),
      'pessoas', public.pessoas_json(public.pedido_atendentes(s)), 'comprovante', s.comprovante);
  elsif s.servico is not null and s.tarefas <> '[]'::jsonb and s.status in ('aprovada', 'concluida') then
    v_conc := jsonb_build_object('acesso_id', null, 'situacao', case when s.status = 'concluida' then 'ativo' else 'preparando' end, 'tarefas', s.tarefas,
      'vence_em', null, 'nivel', null, 'pessoas', public.pessoas_json(public.pedido_atendentes(s)), 'comprovante', s.comprovante);
  end if;
  select max(criado_em) into v_ult from solicitacao_eventos where solicitacao_id = s.id and tipo = 'cobrou';
  return jsonb_build_object('status', 'ok', 'pedido', v_res || jsonb_build_object('dados', s.dados, 'resposta', s.resposta,
    'campos', coalesce((select campos from servicos_catalogo where chave = s.servico), '[]'::jsonb),
    'fluxo', s.fluxo - 'etapas', 'etapas', public.pedido_etapas(s), 'eventos', public.pedido_eventos(s), 'concessao', v_conc, 'refaz', s.refaz,
    'precisa_resposta', case when s.aguarda_info then coalesce((select texto from solicitacao_eventos where solicitacao_id = s.id and tipo = 'pediu_info' order by id desc limit 1), s.resposta) end,
    'instrucoes', case when s.status = 'concluida' and a.situacao = 'ativo' and v_reg = a.registro then (select instrucoes from itens_de_acesso where id = s.item_id) end,
    'cobrar_em', case when v_ult > now() - interval '24 hours' then v_ult + interval '24 hours' end,
    'contexto', case when (v_posso ->> 'decidir')::boolean or (v_posso ->> 'conceder')::boolean or (v_papel in ('admin', 'pessoal') and not public.pedido_proprio(s, v_reg))
                     then public.pedido_contexto(s, v_res -> 'alertas') end));
end $$;

-- ============================================================
-- 6. ANDAR: abrir, avançar, entregar
-- ============================================================
-- a frase curta de um pedido, para avisos: "SOL26-0012, GitHub, nebula-firmware"
create or replace function public.pedido_rotulo(s public.portal_solicitacoes)
returns text language sql immutable as $$ select coalesce(s.protocolo, 'Solicitação') || ', ' || left(s.titulo, 140) $$;

create or replace function public.pedido_fechar(p_sol uuid, p_status text, p_resposta text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  update portal_solicitacoes set status = p_status, resposta = coalesce(nullif(btrim(p_resposta), ''), resposta), aguarda_info = false,
         respondido_por = coalesce(public.membro_nome(public.portal_registro_atual()), respondido_por, 'SOMA'), respondido_em = now()
   where id = p_sol;
end $$;

create or replace function public.tarefas_novas(p text[], p_se_vazio text default null)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object('texto', t, 'feito', false) order by o), '[]'::jsonb)
    from unnest(case when coalesce(cardinality(p), 0) = 0 then array_remove(array[p_se_vazio], null) else p end) with ordinality x(t, o)
$$;

-- Aprovado: abre o acesso, ou entrega as tarefas a quem atende.
create or replace function public.pedido_entregar(p_sol uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare s portal_solicitacoes; a acessos_concedidos; v_para integer; v_tar jsonb; v_nome text; v_tinha boolean;
begin
  update portal_solicitacoes set status = 'aprovada', etapa_atual = null, vence_em = public.horas_uteis(now(), 24), aguarda_info = false where id = p_sol returning * into s;
  v_para := coalesce(s.para_registro, s.registro);
  if s.item_id is not null then
    v_nome := public.sistema_nome(s.item_id);
    v_tinha := exists (select 1 from acessos_concedidos where registro = v_para and item_id = s.item_id and situacao = 'ativo');
    a := public.acesso_abrir(v_para, s.item_id, s.nivel, s.dias, 'pedido', s.id);
    if a.situacao = 'ativo' and a.mudanca is null then
      perform public.pedido_evento(p_sol, 'concedeu', case when v_tinha then 'Renovado.' else 'Entrou na hora: não depende de ninguém.' end, jsonb_build_object('automatico', true, 'acesso_id', a.id, 'vence_em', a.vence_em));
      perform public.pedido_fechar(p_sol, 'concluida', null);
      perform public.notificar(array[v_para, s.registro], 'pessoal_pedido', case when v_tinha then 'Acesso renovado: ' else 'Acesso liberado: ' end || v_nome, case when v_tinha then 'Vale por mais tempo.' else 'Já pode entrar.' end, '#/acessos');
      return;
    end if;
    v_tar := a.tarefas;
  else
    v_tar := public.tarefas_novas((select array(select coalesce(t ->> 'texto', t #>> '{}') from jsonb_array_elements(c.tarefas) t) from servicos_catalogo c where c.chave = s.servico));
    if v_tar = '[]'::jsonb then
      perform public.pedido_fechar(p_sol, 'concluida', null);
      perform public.notificar(array[v_para, s.registro], 'pessoal_pedido', public.pedido_rotulo(s) || ': aprovado', 'A solicitação foi aprovada.', '#/pedidos/' || s.protocolo);
      return;
    end if;
    update portal_solicitacoes set tarefas = v_tar where id = p_sol;
  end if;
  perform public.notificar(public.pedido_atendentes(s), 'pessoal_pedido', public.pedido_rotulo(s) || ': falta liberar',
    coalesce((select string_agg(t ->> 'texto', '; ') from jsonb_array_elements(v_tar) t), 'Conferir e concluir') || '.', '#/pedidos/' || s.protocolo);
  perform public.notificar(array[v_para, s.registro], 'pessoal_pedido', public.pedido_rotulo(s) || ': aprovado',
    'Aprovada. O acesso está em preparação.', '#/pedidos/' || s.protocolo);
end $$;

-- Quem já aprovou este pedido, para o "duas pessoas diferentes" do crítico.
create or replace function public.pedido_ja_aprovaram(p_sol uuid)
returns integer[] language sql stable security definer set search_path = public as $$
  select array(select decidida_por from solicitacao_etapas where solicitacao_id = p_sol and estado = 'aprovada' and decidida_por is not null)
$$;
create or replace function public.pedido_critico(p_sol uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from portal_solicitacoes s join itens_de_acesso i on i.id = s.item_id where s.id = p_sol and i.sensibilidade = 'critico')
$$;

-- Abre a próxima etapa em espera; sem nenhuma, entrega.
create or replace function public.pedido_avancar(p_sol uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare e solicitacao_etapas; s portal_solicitacoes; r jsonb; v_ap integer[]; v_antes integer[]; v_critico boolean := public.pedido_critico(p_sol); v_quem integer;
begin
  select * into s from portal_solicitacoes where id = p_sol;
  loop
    select * into e from solicitacao_etapas where solicitacao_id = p_sol and estado = 'espera' order by ordem limit 1;
    if not found then
      perform public.pedido_entregar(p_sol);
      return null;
    end if;
    -- quem decide é resolvido de novo na hora de abrir: a equipe pode ter mudado desde o envio
    v_antes := public.pedido_ja_aprovaram(p_sol);
    r := public.etapa_resolver(e.quem, s.item_id, s.registro, s.para_registro, case when v_critico then v_antes else '{}' end);
    v_ap := public.lista_int(r -> 'aprovadores');
    -- a mesma pessoa em duas etapas decide uma vez só (no crítico ela já saiu da lista)
    v_quem := null;
    if not v_critico and e.regra = 'um' then select x into v_quem from unnest(v_antes) x where x = any(v_ap) limit 1; end if;
    exit when v_quem is null;
    update solicitacao_etapas set estado = 'aprovada', repetida = true, aprovadores = v_ap, troca = r -> 'troca', aberta_em = now(), decidida_por = v_quem, decidida_em = now()
     where solicitacao_id = p_sol and ordem = e.ordem;
  end loop;
  update solicitacao_etapas set estado = 'aberta', aberta_em = now(), vence_em = public.horas_uteis(now(), sla_horas), aprovadores = v_ap, troca = r -> 'troca', repetida = false,
         decididos = case when e.regra = 'todos' and not v_critico and not v_ap <@ v_antes then array(select x from unnest(v_antes) x where x = any(v_ap)) else '{}' end
   where solicitacao_id = p_sol and ordem = e.ordem returning * into e;
  update portal_solicitacoes set etapa_atual = e.chave, vence_em = e.vence_em, status = case when e.ordem > 1 then 'em_analise' else status end where id = p_sol;
  perform public.notificar(e.aprovadores, 'pessoal_pedido', public.pedido_rotulo(s),
    public.membro_nome(s.registro) || case when s.para_registro is not null and s.para_registro <> s.registro then ', para ' || public.membro_nome(s.para_registro) else '' end
      || coalesce(': ' || left(s.motivo, 200), '') || ' Espera a sua decisão.', '#/pedidos/' || s.protocolo);
  return jsonb_build_object('chave', e.chave, 'nome', e.nome, 'pessoas', public.pessoas_json(e.aprovadores));
end $$;

create or replace function public.pedido_abrir(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(); r jsonb; s servicos_catalogo; i itens_de_acesso; v_reg integer := public.portal_registro_atual();
  v_motivo text := nullif(btrim(p ->> 'motivo'), ''); v_dados jsonb := case when jsonb_typeof(p -> 'dados') = 'object' then p -> 'dados' else '{}'::jsonb end;
  v_num integer; v_prot text; v_id uuid; v_campo text; v_titulo text; e jsonb; n integer := 0; v_refaz text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  -- duas abas, ou um clique dobrado, não abrem dois pedidos iguais
  perform pg_advisory_xact_lock(hashtext('pedido_abrir'), coalesce(nullif(p ->> 'para_registro', '')::integer, v_reg, 0));
  r := public.pedido_montar(p);
  if r ->> 'status' <> 'ok' then return r; end if;
  select * into s from servicos_catalogo where chave = r ->> 'servico';
  select * into i from itens_de_acesso where id = (r ->> 'item_id')::uuid;
  if r ->> 'aberto' is not null then return jsonb_build_object('status', 'ja_pedido', 'protocolo', r ->> 'aberto'); end if;
  if coalesce(v_dados ->> 'nao_sei', '') = 'true' then
    if i.id is null or not exists (select 1 from itens_de_acesso where pai_id = i.id and coalesce(ativo, true)) then return jsonb_build_object('status', 'invalido', 'campo', 'item_id'); end if;
    if length(coalesce(btrim(v_dados ->> 'descricao'), '')) < 5 then
      return jsonb_build_object('status', 'invalido', 'campo', 'dados.descricao', 'motivo', 'Descreva como você sabe: um nome, um projeto, quem falou.'); end if;
    v_motivo := coalesce(v_motivo, btrim(v_dados ->> 'descricao'));
  elsif (r ->> 'cobre')::boolean then return jsonb_build_object('status', 'ja_tem', 'ja_tem', r -> 'ja_tem');
  end if;
  if s.tipo = 'acesso' and length(coalesce(v_motivo, '')) < 5 then
    return jsonb_build_object('status', 'invalido', 'campo', 'motivo', 'motivo', 'Diga em uma frase para que você precisa.'); end if;
  if length(v_motivo) > 4000 or pg_column_size(v_dados) > 32768 then return jsonb_build_object('status', 'invalido', 'campo', 'motivo'); end if;
  v_campo := public.pedido_problema_dados(s.campos, v_dados);
  if v_campo is not null then return jsonb_build_object('status', 'invalido', 'campo', v_campo); end if;
  if (select count(*) from portal_solicitacoes where registro = v_reg and criado_em > now() - interval '1 hour') >= (case when public.ato_humano() then 30 else 10 end) then
    return jsonb_build_object('status', 'muitos'); end if;
  -- só se refaz um pedido que é da própria pessoa
  select protocolo into v_refaz from portal_solicitacoes where protocolo = upper(btrim(p ->> 'refaz')) and (registro = v_reg or para_registro = v_reg);

  v_titulo := case when i.id is not null then public.sistema_nome(i.id) else coalesce(nullif(left(btrim(v_dados ->> 'titulo'), 140), ''), s.nome) end;
  if i.id is not null then   -- as telas antigas leem estes campos
    v_dados := v_dados || jsonb_build_object('item', v_titulo, 'item_id', i.id, 'categoria', i.categoria, 'justificativa', v_motivo,
      'tempo_necessario', (r ->> 'dias') || ' dias', 'nivel', public.nivel_nome(i.niveis, r ->> 'nivel'));
  elsif v_motivo is not null and not v_dados ? 'motivo' then v_dados := v_dados || jsonb_build_object('motivo', v_motivo);
  end if;
  -- o número sai antes, para o cartão do quadro já nascer com o protocolo
  v_num := nextval(pg_get_serial_sequence('public.portal_solicitacoes', 'numero'));
  v_prot := 'SOL' || to_char((now() at time zone 'America/Sao_Paulo')::date, 'YY') || '-' || lpad(v_num::text, 4, '0');
  insert into portal_solicitacoes (numero, protocolo, registro, tipo, titulo, dados, servico, item_id, nivel, dias, motivo, para_registro, fluxo, refaz)
  overriding system value
  values (v_num, v_prot, v_reg, s.tipo, left(v_titulo, 200), v_dados, s.chave, i.id, r ->> 'nivel', (r ->> 'dias')::integer, v_motivo, (r ->> 'para')::integer,
          case when jsonb_typeof(r -> 'fluxo') = 'object' then (r -> 'fluxo') || jsonb_build_object('etapas', r -> 'etapas') end, v_refaz) returning id into v_id;
  perform public.pedido_evento(v_id, 'criou', v_motivo, jsonb_strip_nulls(jsonb_build_object('nivel', r ->> 'nivel', 'dias', (r ->> 'dias')::integer, 'refaz', v_refaz)));
  for e in select x from jsonb_array_elements(r -> 'etapas') with ordinality y(x, o) order by o loop
    n := n + 1;
    insert into solicitacao_etapas (solicitacao_id, ordem, chave, nome, quem, aprovadores, troca, repetida, regra, sla_horas)
    values (v_id, n, e ->> 'chave', e ->> 'nome', e -> 'quem', public.lista_int(e -> 'aprovadores'), e -> 'troca', (e ->> 'repetida')::boolean, e ->> 'regra', (e ->> 'sla_horas')::integer);
  end loop;
  perform public.pedido_avancar(v_id);
  return jsonb_build_object('status', 'ok', 'protocolo', v_prot, 'id', v_id, 'estado', (select public.pedido_estado(x) from portal_solicitacoes x where x.id = v_id));
end $$;

-- ============================================================
-- 7. A DECISÃO
-- ============================================================
-- "Outra pessoa decidiu antes, ou o pedido acabou": quem, quando e o quê.
create or replace function public.pedido_ja_decidida(s public.portal_solicitacoes)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('status', 'ja_decidida', 'estado', public.pedido_estado(s), 'por', coalesce(public.pessoa_json(e.decidida_por), public.pessoa_pelo_nome(s.respondido_por)),
           'em', coalesce(e.decidida_em, s.respondido_em, s.concluida_em), 'etapa', e.chave)
    from (select 1) z left join lateral (select x.chave, x.decidida_por, x.decidida_em from solicitacao_etapas x
           where x.solicitacao_id = s.id and x.decidida_em is not null order by x.decidida_em desc, x.ordem desc limit 1) e on true
$$;

create or replace function public.pedido_decidir(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(true); v_reg integer := public.portal_registro_atual(); v_admin boolean; s portal_solicitacoes; e solicitacao_etapas; i itens_de_acesso; k itens_de_acesso;
  v_dec text := p ->> 'decisao'; v_nota text := nullif(btrim(p ->> 'nota'), ''); v_nivel text := nullif(p ->> 'nivel', ''); v_dias integer := nullif(p ->> 'dias', '')::integer;
  v_para integer := nullif(p ->> 'para', '')::integer; v_dados jsonb := '{}'::jsonb; v_prox jsonb; r jsonb; v_item uuid; l labbio_pedidos; v_ordem integer; v_n integer; x jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_admin := public.papel_atual() = 'admin';
  select * into s from portal_solicitacoes where id = nullif(p ->> 'id', '')::uuid for update;
  if not found or not public.pedido_parte(s, v_reg) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if v_dec is null or v_dec not in ('aprovar', 'recusar', 'pedir_info', 'encaminhar') then return jsonb_build_object('status', 'invalido', 'campo', 'decisao'); end if;
  -- a etapa vem da tela: se outra pessoa decidiu antes, esta decisão era sobre a anterior
  if nullif(p ->> 'etapa', '') is null then return jsonb_build_object('status', 'invalido', 'campo', 'etapa'); end if;
  if s.status not in ('aberta', 'em_analise') then return public.pedido_ja_decidida(s); end if;
  if public.pedido_proprio(s, v_reg) and not v_admin then return jsonb_build_object('status', 'proprio_pedido'); end if;
  if v_dec in ('recusar', 'pedir_info') and length(coalesce(v_nota, '')) < 3 then
    return jsonb_build_object('status', 'invalido', 'campo', 'nota', 'motivo', case v_dec when 'recusar' then 'Diga por que, e o que mudaria a resposta.' else 'Escreva a pergunta.' end); end if;
  if length(v_nota) > 4000 then return jsonb_build_object('status', 'invalido', 'campo', 'nota', 'motivo', 'O texto passou de 4.000 caracteres.'); end if;

  -- o pedido à antiga decide pela função de sempre (que também leva a biometria ao LABBIO)
  if s.servico is null then
    if p ->> 'etapa' <> 'pessoal' or s.aguarda_info then return public.pedido_ja_decidida(s); end if;
    if not (public.pedido_posso(s, v_reg, public.papel_atual(), true) ->> 'decidir')::boolean then return jsonb_build_object('status', 'sem_permissao'); end if;
    if v_dec = 'encaminhar' then return jsonb_build_object('status', 'invalido', 'campo', 'decisao', 'motivo', 'Esta solicitação é do Depto. de Pessoal e não se encaminha.'); end if;
    if v_dec = 'pedir_info' then
      select * into l from labbio_pedidos where solicitacao_id = s.id;
      if found then r := public.labbio_pedido_pessoal(l.id, l.versao, 'devolver', v_nota);
      else
        r := public.pessoal_solicitacao_decidir(jsonb_build_object('solicitacao_id', s.id, 'resposta', v_nota, 'decisao', 'em_analise'));
        if r ->> 'status' = 'ok' then
          update portal_solicitacoes set aguarda_info = true where id = s.id;
          perform public.pedido_evento(s.id, 'pediu_info', v_nota, '{"etapa":"pessoal"}'::jsonb);
        end if;
      end if;
    else
      v_item := case when v_dec = 'aprovar' and s.tipo = 'acesso' and s.dados ->> 'item_id' ~ '^[0-9a-f-]{36}$' then (s.dados ->> 'item_id')::uuid end;
      if not exists (select 1 from itens_de_acesso where id = v_item and chave is distinct from 'labbio_biometria') then v_item := null; end if;
      r := public.pessoal_solicitacao_decidir(jsonb_strip_nulls(jsonb_build_object('solicitacao_id', s.id, 'resposta', v_nota,
             'decisao', case v_dec when 'aprovar' then 'aprovada' else 'recusada' end, 'conceder', case when v_item is not null then jsonb_build_array(v_item) end)));
    end if;
    if r ->> 'status' <> 'ok' then return r; end if;
    select * into s from portal_solicitacoes where id = s.id;
    return jsonb_build_object('status', 'ok', 'estado', public.pedido_estado(s),
      'proxima', case when (r ->> 'labbio')::boolean and s.status = 'em_analise' then '{"chave":"labbio","nome":"LABBIO","pessoas":[]}'::jsonb end);
  end if;

  select * into e from solicitacao_etapas where solicitacao_id = s.id and estado in ('aberta', 'aguarda_resposta') for update;
  if e.chave is distinct from p ->> 'etapa' or e.estado = 'aguarda_resposta' then return public.pedido_ja_decidida(s); end if;
  if not v_admin and not coalesce(v_reg = any(e.aprovadores), false) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if not v_admin and v_reg = any(e.decididos) then return public.pedido_ja_decidida(s); end if;
  if v_admin and not coalesce(v_reg = any(e.aprovadores), false) then v_dados := v_dados || '{"como_admin":true}'::jsonb; end if;
  v_dados := v_dados || jsonb_build_object('etapa', e.chave, 'etapa_nome', e.nome);

  if v_dec = 'aprovar' then
    select * into i from itens_de_acesso where id = s.item_id;
    if not exists (select 1 from membros where registro = coalesce(s.para_registro, s.registro) and public.membro_na_equipe(status)) then
      return jsonb_build_object('status', 'invalido', 'campo', 'para_registro', 'motivo', 'A pessoa não está mais na equipe.'); end if;
    if i.id is not null then
      k := i;
      -- "não sei qual": quem decide escolhe um dos filhos, e o caminho dele se soma ao que falta
      if coalesce(s.dados ->> 'nao_sei', '') = 'true' then
        k := public.item_achar(nullif(p ->> 'item_id', ''));
        if k.id is null or k.pai_id is distinct from i.id or not coalesce(k.ativo, true) then
          return jsonb_build_object('status', 'invalido', 'campo', 'item_id', 'motivo', format('Escolha qual, dentro de %s.', i.nome)); end if;
        select a.nivel into r from (select jsonb_build_object('nivel', nivel, 'nivel_nome', public.nivel_nome(k.niveis, nivel), 'vence_em', vence_em, 'situacao', situacao) as nivel
           from acessos_concedidos where registro = coalesce(s.para_registro, s.registro) and item_id = k.id and situacao in ('ativo', 'preparando', 'suspenso')) a;
        if found then return jsonb_build_object('status', 'ja_tem', 'ja_tem', r); end if;
        select jsonb_build_object('status', 'ja_pedido', 'protocolo', y.protocolo) into r from portal_solicitacoes y
         where y.item_id = k.id and y.id <> s.id and coalesce(y.para_registro, y.registro) = coalesce(s.para_registro, s.registro) and y.servico is not null and y.status in ('aberta', 'em_analise', 'aprovada');
        if found then return r; end if;
      elsif not coalesce(i.ativo, true) then return jsonb_build_object('status', 'invalido', 'campo', 'item_id', 'motivo', 'O sistema foi desligado do catálogo.');
      end if;
      if k.sensibilidade in ('restrito', 'critico') and not public.sessao_nivel_ok((select aal2_minutos from seguranca_config)) then
        return jsonb_build_object('status', 'precisa_aal2'); end if;
      -- crítico: duas pessoas diferentes, com nome. Nem o admin confirma duas vezes.
      if k.sensibilidade = 'critico' then
        if v_reg is null then return jsonb_build_object('status', 'sem_ficha'); end if;
        if v_reg = any(public.pedido_ja_aprovaram(s.id)) then
          return jsonb_build_object('status', 'sem_permissao', 'motivo', 'Você já confirmou esta solicitação. Em sistema crítico, a segunda confirmação é de outra pessoa.'); end if;
      end if;
      -- só reduz
      v_ordem := least(coalesce(public.nivel_ordem(i.niveis, s.nivel), 1), jsonb_array_length(k.niveis));
      if v_nivel is null then v_nivel := case when k.id = i.id then s.nivel when public.nivel_ordem(k.niveis, s.nivel) <= v_ordem then s.nivel else k.niveis -> (v_ordem - 1) ->> 'chave' end; end if;
      if public.nivel_ordem(k.niveis, v_nivel) is null or public.nivel_ordem(k.niveis, v_nivel) > v_ordem then
        return jsonb_build_object('status', 'invalido', 'campo', 'nivel', 'motivo', 'A decisão só reduz o nível ou o prazo solicitado.'); end if;
      if v_dias is not null and (v_dias < 1 or v_dias > s.dias) then
        return jsonb_build_object('status', 'invalido', 'campo', 'dias', 'motivo', 'A decisão só reduz o nível ou o prazo solicitado.'); end if;
      v_dias := least(coalesce(v_dias, s.dias), coalesce(k.prazo_maximo_dias, 3650));
      if v_nivel is distinct from s.nivel or v_dias is distinct from s.dias or k.id <> i.id then
        v_dados := v_dados || jsonb_build_object('antes', jsonb_build_object('nivel', s.nivel, 'nivel_nome', public.nivel_nome(i.niveis, s.nivel), 'dias', s.dias, 'item', i.nome),
                                                 'depois', jsonb_build_object('nivel', v_nivel, 'nivel_nome', public.nivel_nome(k.niveis, v_nivel), 'dias', v_dias, 'item', k.nome));
        update portal_solicitacoes set nivel = v_nivel, dias = v_dias where id = s.id returning * into s;
      end if;
      if k.id <> i.id then
        update portal_solicitacoes set item_id = k.id, titulo = left(public.sistema_nome(k.id), 200),
               dados = dados || jsonb_build_object('nao_sei', false, 'item', public.sistema_nome(k.id), 'item_id', k.id) where id = s.id returning * into s;
        select coalesce(max(ordem), 0) into v_n from solicitacao_etapas where solicitacao_id = s.id;
        for x in select y from jsonb_array_elements(public.fluxo_resolver((public.fluxo_do_pedido(null, k)).etapas, k, v_nivel, v_dias, s.registro, s.para_registro)) y loop
          if not exists (select 1 from solicitacao_etapas where solicitacao_id = s.id and chave = x ->> 'chave') then
            v_n := v_n + 1;
            insert into solicitacao_etapas (solicitacao_id, ordem, chave, nome, quem, aprovadores, troca, regra, sla_horas)
            values (s.id, v_n, x ->> 'chave', x ->> 'nome', x -> 'quem', public.lista_int(x -> 'aprovadores'), x -> 'troca', x ->> 'regra', (x ->> 'sla_horas')::integer);
          end if;
        end loop;
      end if;
    elsif v_nivel is not null or v_dias is not null then return jsonb_build_object('status', 'invalido', 'campo', case when v_nivel is not null then 'nivel' else 'dias' end);
    end if;
    perform public.pedido_evento(s.id, 'aprovou', v_nota, v_dados);
    -- regra "todos": a etapa só fecha quando cada um aprovou; o admin de fora fecha sozinho
    if e.regra = 'todos' and v_reg = any(e.aprovadores) and not e.aprovadores <@ (e.decididos || v_reg) then
      update solicitacao_etapas set decididos = decididos || v_reg where solicitacao_id = s.id and ordem = e.ordem returning * into e;
      update portal_solicitacoes set status = 'em_analise' where id = s.id returning * into s;
      return jsonb_build_object('status', 'ok', 'estado', public.pedido_estado(s), 'proxima', jsonb_build_object('chave', e.chave, 'nome', e.nome,
        'pessoas', public.pessoas_json(array(select y from unnest(e.aprovadores) y where not y = any(e.decididos)))));
    end if;
    update solicitacao_etapas set estado = 'aprovada', decidida_por = v_reg, decidida_em = now(), nota = v_nota,
           decididos = case when v_reg is null then decididos else array_append(decididos, v_reg) end
     where solicitacao_id = s.id and ordem = e.ordem;
    v_prox := public.pedido_avancar(s.id);

  elsif v_dec = 'recusar' then
    update solicitacao_etapas set estado = 'recusada', decidida_por = v_reg, decidida_em = now(), nota = v_nota where solicitacao_id = s.id and ordem = e.ordem;
    perform public.pedido_evento(s.id, 'recusou', v_nota, v_dados);
    perform public.pedido_fechar(s.id, 'recusada', v_nota);
    perform public.notificar(array[s.registro, coalesce(s.para_registro, s.registro)], 'pessoal_pedido', public.pedido_rotulo(s) || ': recusado', v_nota, '#/pedidos/' || s.protocolo);

  elsif v_dec = 'pedir_info' then   -- o relógio para até a resposta
    update solicitacao_etapas set estado = 'aguarda_resposta', vence_em = null, lembrada_em = null, escalada_em = null where solicitacao_id = s.id and ordem = e.ordem;
    update portal_solicitacoes set aguarda_info = true, status = 'em_analise', vence_em = null where id = s.id;
    perform public.pedido_evento(s.id, 'pediu_info', v_nota, v_dados);
    perform public.notificar(array[s.registro], 'pessoal_pedido', public.pedido_rotulo(s) || ': falta uma informação', v_nota, '#/pedidos/' || s.protocolo);

  else   -- encaminhar: a decisão passa para outra pessoa que decide por aqui
    if v_para is null or v_para = v_reg or public.pedido_proprio(s, v_para)
       or not exists (select 1 from membros where registro = v_para and public.membro_na_equipe(status))
       or (public.pedido_critico(s.id) and v_para = any(public.pedido_ja_aprovaram(s.id))) then
      return jsonb_build_object('status', 'invalido', 'campo', 'para'); end if;
    if not (v_para = any(public.papel_ativos('admin') || public.papel_ativos('pessoal') || public.papel_ativos('lideranca') || public.sistema_donos(s.item_id))
            or exists (select 1 from membros where gestor_registro = v_para and public.membro_na_equipe(status))) then
      return jsonb_build_object('status', 'invalido', 'campo', 'para', 'motivo', 'Escolha alguém que lidera pessoas, cuida do sistema ou é do Depto. de Pessoal.'); end if;
    -- a regra da etapa passa a ser essa pessoa: se ela ficar fora, a linha continua a partir dela
    update solicitacao_etapas set quem = jsonb_build_object('tipo', 'pessoa', 'valor', v_para), regra = 'um', decididos = '{}',
           aprovadores = array[v_para], troca = '[]'::jsonb, vence_em = public.horas_uteis(now(), sla_horas), lembrada_em = null, escalada_em = null
     where solicitacao_id = s.id and ordem = e.ordem returning * into e;
    update portal_solicitacoes set vence_em = e.vence_em where id = s.id;
    perform public.pedido_evento(s.id, 'encaminhou', v_nota, v_dados || jsonb_build_object('para', public.pessoa_json(v_para)));
    perform public.notificar(array[v_para], 'pessoal_pedido', public.pedido_rotulo(s), coalesce(public.membro_nome(v_reg), 'O admin') || ' passou esta decisão para você.' || coalesce(' ' || v_nota, ''),
      '#/pedidos/' || s.protocolo);
    v_prox := jsonb_build_object('chave', e.chave, 'nome', e.nome, 'pessoas', public.pessoas_json(e.aprovadores));
  end if;
  select * into s from portal_solicitacoes where id = s.id;
  return jsonb_build_object('status', 'ok', 'estado', public.pedido_estado(s), 'proxima', v_prox);
end $$;

-- Vários de uma vez: só aprova, até 20, só o que é comum e não tem alerta.
create or replace function public.pedidos_decidir(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_reg integer := public.portal_registro_atual(); v_papel text; v_id text; s portal_solicitacoes; r jsonb; v_res jsonb := '[]'::jsonb; n integer := 0;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if jsonb_typeof(p -> 'ids') is distinct from 'array' or jsonb_array_length(p -> 'ids') not between 1 and 20 then
    return jsonb_build_object('status', 'invalido', 'campo', 'ids', 'motivo', 'Escolha de 1 a 20 solicitações.'); end if;
  v_papel := public.papel_atual();
  for v_id in select distinct on (x) x from jsonb_array_elements_text(p -> 'ids') with ordinality y(x, o) loop
    select * into s from portal_solicitacoes where id::text = v_id;
    if not found or not public.pedido_parte(s, v_reg) then
      v_res := v_res || jsonb_build_object('id', v_id, 'protocolo', null, 'status', 'nao_encontrado', 'estado', null); continue; end if;
    r := public.pedido_resumo(s, v_reg, v_papel, true);
    if not (r -> 'posso' ->> 'decidir')::boolean then r := jsonb_build_object('status', case when public.pedido_proprio(s, v_reg) then 'proprio_pedido' when public.pedido_estado(s) <> 'em_aprovacao' then 'ja_decidida' else 'sem_permissao' end);
    elsif not (r ->> 'lote')::boolean then r := '{"status":"um_por_vez"}'::jsonb;
    else r := public.pedido_decidir(jsonb_build_object('id', s.id, 'etapa', s.etapa_atual, 'decisao', 'aprovar', 'nota', p ->> 'nota'));
    end if;
    if r ->> 'status' = 'ok' then n := n + 1; end if;
    select * into s from portal_solicitacoes where id = s.id;
    v_res := v_res || jsonb_build_object('id', s.id, 'protocolo', s.protocolo, 'status', r ->> 'status', 'estado', public.pedido_estado(s));
  end loop;
  return jsonb_build_object('status', 'ok', 'aprovados', n, 'resultados', v_res);
end $$;

-- ------------------------------------------------------------
-- 7a. Conversa: responder, comentar, cobrar, assumir, cancelar
-- ------------------------------------------------------------
create or replace function public.pedido_responder(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); s portal_solicitacoes; v_txt text := nullif(btrim(p ->> 'texto'), ''); e solicitacao_etapas;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into s from portal_solicitacoes where id = nullif(p ->> 'id', '')::uuid for update;
  if not found or not public.pedido_parte(s, v_reg) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if not public.pedido_proprio(s, v_reg) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if not s.aguarda_info then return jsonb_build_object('status', 'encerrado'); end if;
  if v_txt is null or length(v_txt) > 4000 then return jsonb_build_object('status', 'invalido', 'campo', 'texto'); end if;
  -- o relógio de quem decide recomeça quando a resposta chega
  update solicitacao_etapas set estado = 'aberta', vence_em = public.horas_uteis(now(), sla_horas), lembrada_em = null, escalada_em = null
   where solicitacao_id = s.id and estado = 'aguarda_resposta' returning * into e;
  update portal_solicitacoes set aguarda_info = false, vence_em = e.vence_em where id = s.id returning * into s;
  perform public.pedido_evento(s.id, 'respondeu', v_txt);
  if e.ordem is not null then perform public.etapa_refazer(s.id, e.ordem); select * into e from solicitacao_etapas where solicitacao_id = s.id and ordem = e.ordem; end if;
  perform public.notificar(coalesce(e.aprovadores, public.papel_ativos('pessoal')), 'pessoal_pedido', public.pedido_rotulo(s) || ': resposta', left(v_txt, 300), '#/pedidos/' || s.protocolo);
  return jsonb_build_object('status', 'ok', 'estado', public.pedido_estado(s));
end $$;

create or replace function public.pedido_comentar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); s portal_solicitacoes; v_txt text := nullif(btrim(p ->> 'texto'), '');
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into s from portal_solicitacoes where id = nullif(p ->> 'id', '')::uuid;
  if not found or not public.pedido_parte(s, v_reg) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if not public.pedido_anda(s) then return jsonb_build_object('status', 'encerrado'); end if;
  if v_txt is null or length(v_txt) > 4000 then return jsonb_build_object('status', 'invalido', 'campo', 'texto'); end if;
  if (select count(*) from solicitacao_eventos where autor is not distinct from v_reg and tipo = 'comentou' and criado_em > now() - interval '1 hour') >= (case when public.ato_humano() then 60 else 20 end) then
    return jsonb_build_object('status', 'muitos'); end if;
  perform public.pedido_evento(s.id, 'comentou', v_txt);
  perform public.notificar(array[s.registro, s.para_registro, s.atendente] || coalesce((select aprovadores from solicitacao_etapas where solicitacao_id = s.id and estado in ('aberta', 'aguarda_resposta')), '{}'),
    'pessoal_pedido', public.pedido_rotulo(s), coalesce(split_part(public.membro_nome(v_reg), ' ', 1), 'Alguém') || ': ' || left(v_txt, 300), '#/pedidos/' || s.protocolo);
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.pedido_cobrar(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_reg integer := public.portal_registro_atual(); s portal_solicitacoes; v_ult timestamptz; v_quem integer[];
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into s from portal_solicitacoes where id = p_id for update;
  if not found or not public.pedido_parte(s, v_reg) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if not public.pedido_proprio(s, v_reg) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if not public.pedido_anda(s) or s.aguarda_info then return jsonb_build_object('status', 'encerrado'); end if;
  select max(criado_em) into v_ult from solicitacao_eventos where solicitacao_id = s.id and tipo = 'cobrou';
  if v_ult > now() - interval '24 hours' then return jsonb_build_object('status', 'cedo', 'pode_em', v_ult + interval '24 hours'); end if;
  v_quem := case when s.status = 'aprovada' then public.pedido_atendentes(s)
                 when s.servico is null then public.papel_ativos('pessoal')
                 else (select array(select x from unnest(aprovadores) x where not x = any(decididos)) from solicitacao_etapas where solicitacao_id = s.id and estado = 'aberta') end;
  perform public.pedido_evento(s.id, 'cobrou', null, jsonb_build_object('quem', to_jsonb(v_quem)));
  perform public.notificar(v_quem, 'pessoal_pedido', public.pedido_rotulo(s) || ': esperando você', public.membro_nome(v_reg) || ' pergunta como está esta solicitação.', '#/pedidos/' || s.protocolo);
  return jsonb_build_object('status', 'ok', 'pessoas', public.pessoas_json(v_quem));
end $$;

create or replace function public.pedido_assumir(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_reg integer := public.portal_registro_atual(); s portal_solicitacoes; w jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_reg is null then return jsonb_build_object('status', 'sem_ficha'); end if;
  select * into s from portal_solicitacoes where id = p_id for update;
  if not found or not public.pedido_parte(s, v_reg) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if public.pedido_proprio(s, v_reg) then return jsonb_build_object('status', 'proprio_pedido'); end if;
  if not public.pedido_anda(s) then return jsonb_build_object('status', 'encerrado'); end if;
  if s.atendente = v_reg then return jsonb_build_object('status', 'ok'); end if;
  if s.atendente is not null and exists (select 1 from membros where registro = s.atendente and public.membro_na_equipe(status)) then
    return jsonb_build_object('status', 'ja_decidida', 'estado', public.pedido_estado(s), 'por', public.pessoa_json(s.atendente),
      'em', (select max(criado_em) from solicitacao_eventos where solicitacao_id = s.id and tipo = 'assumiu'), 'etapa', null); end if;
  w := public.pedido_posso(s, v_reg, public.papel_atual(), true);
  if not (public.eh_cuidador() or (w ->> 'decidir')::boolean or (w ->> 'conceder')::boolean) then return jsonb_build_object('status', 'sem_permissao'); end if;
  update portal_solicitacoes set atendente = v_reg, status = case when status = 'aberta' then 'em_analise' else status end where id = s.id;
  update atividades set responsavel = v_reg, status = case when status in ('backlog', 'a_fazer') then 'fazendo' else status end, atualizado_em = now()
   where origem_tipo = 'solicitacao' and origem_id = s.id::text and status <> 'concluida';
  perform public.pedido_evento(s.id, 'assumiu', null, jsonb_strip_nulls(jsonb_build_object('de', s.atendente)));
  return jsonb_build_object('status', 'ok');
end $$;

-- Tira um pedido de circulação: o que estava sendo preparado não chega a
-- existir. Usada por quem cancela, por quem devolve o acesso e pela saída.
create or replace function public.pedido_desfazer(p_sol uuid, p_texto text, p_expirou boolean default false)
returns void language plpgsql volatile security definer set search_path = public as $$
declare s portal_solicitacoes; a record; v_quem integer[];
begin
  select * into s from portal_solicitacoes where id = p_sol for update;
  if not found or not public.pedido_anda(s) then return; end if;
  v_quem := array_remove(array[s.atendente], null) || case when s.status = 'aprovada' then public.pedido_atendentes(s)
    else coalesce((select aprovadores from solicitacao_etapas where solicitacao_id = s.id and estado in ('aberta', 'aguarda_resposta')), '{}') end;
  perform public.pedido_evento(s.id, case when p_expirou then 'venceu' else 'cancelou' end, p_texto, case when p_expirou then '{"expirou":true}'::jsonb else '{}'::jsonb end);
  update portal_solicitacoes set status = 'cancelada', aguarda_info = false, expirado = p_expirou where id = s.id;
  if s.status = 'aprovada' and s.item_id is not null then
    for a in select id, mudanca from acessos_concedidos where item_id = s.item_id and ((solicitacao_id = s.id and situacao = 'preparando') or mudanca ->> 'solicitacao_id' = s.id::text) for update loop
      if a.mudanca is not null then update acessos_concedidos set mudanca = null, tarefas = null where id = a.id;
      else perform public.acesso_encerrar(a.id, 'revogado', case when p_expirou then 'Solicitação expirada' else 'Solicitação cancelada' end); end if;
    end loop;
  end if;
  if not p_expirou then perform public.notificar(v_quem, 'pessoal_pedido', public.pedido_rotulo(s) || ': cancelado', 'Não precisa mais atender.', '#/pedidos/' || s.protocolo); end if;
end $$;

create or replace function public.pedido_cancelar(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_reg integer := public.portal_registro_atual(); s portal_solicitacoes;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into s from portal_solicitacoes where id = p_id for update;
  if not found or not public.pedido_parte(s, v_reg) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if not public.pedido_proprio(s, v_reg) and public.papel_atual() <> 'admin' then return jsonb_build_object('status', 'sem_permissao'); end if;
  if not public.pedido_anda(s) then return jsonb_build_object('status', 'encerrado'); end if;
  if exists (select 1 from labbio_pedidos where solicitacao_id = s.id) then return jsonb_build_object('status', 'tela_propria', 'rota', '#/servicos/biometria'); end if;
  perform public.pedido_desfazer(s.id, null);
  return jsonb_build_object('status', 'ok');
end $$;

-- a função de sempre, no pedido novo, passa pela nova (com a linha do tempo)
create or replace function public.portal_cancelar_solicitacao(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_ok integer; r jsonb;
begin
  if v_reg is null then return jsonb_build_object('status','sem_vinculo'); end if;
  if not public.ato_humano() then return jsonb_build_object('status','so_no_portal'); end if;
  if exists (select 1 from portal_solicitacoes where id = p_id and servico is not null) then
    r := public.pedido_cancelar(p_id);
    return case when r ->> 'status' = 'ok' then r else jsonb_build_object('status', 'nao_cancelavel') end;
  end if;
  update portal_solicitacoes set status = 'cancelada'
   where id = p_id and registro = v_reg and status in ('aberta','em_analise');
  get diagnostics v_ok = row_count;
  if v_ok = 0 then return jsonb_build_object('status','nao_cancelavel'); end if;
  return jsonb_build_object('status','ok');
end $$;
revoke execute on function public.portal_cancelar_solicitacao(uuid) from public, anon;
grant  execute on function public.portal_cancelar_solicitacao(uuid) to authenticated;

-- ============================================================
-- 8. A ENTREGA À MÃO
-- ============================================================
-- As tarefas marcadas: a lista inteira, na ordem ([{texto, feito}] ou
-- [true, false, …]). O acesso só fica ativo quando a última é marcada.
create or replace function public.tarefas_marcar(p_atual jsonb, p_nova jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(t || jsonb_build_object('feito',
           coalesce(case jsonb_typeof(p_nova -> (o - 1)::integer) when 'boolean' then (p_nova -> (o - 1)::integer)::boolean
                         when 'object' then (p_nova -> (o - 1)::integer ->> 'feito')::boolean end, false)) order by o), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_atual, '[]'::jsonb)) with ordinality x(t, o)
$$;

create or replace function public.pedido_conceder(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(true, true); v_reg integer := public.portal_registro_atual(); s portal_solicitacoes; a acessos_concedidos;
  v_nota text := nullif(btrim(p ->> 'nota'), ''); v_tar jsonb; v_faltam integer; v_para integer; v_admin boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_admin := public.papel_atual() = 'admin';
  if length(v_nota) > 4000 then return jsonb_build_object('status', 'invalido', 'campo', 'nota'); end if;
  if nullif(p ->> 'id', '') is not null then
    select * into s from portal_solicitacoes where id = (p ->> 'id')::uuid for update;
    if not found or not public.pedido_parte(s, v_reg) then return jsonb_build_object('status', 'nao_encontrado'); end if;
    if s.servico is null or s.status <> 'aprovada' then return public.pedido_ja_decidida(s); end if;
    if public.pedido_proprio(s, v_reg) and not v_admin then return jsonb_build_object('status', 'proprio_pedido'); end if;
    if not (public.pedido_posso(s, v_reg, public.papel_atual(), true) ->> 'conceder')::boolean then return jsonb_build_object('status', 'sem_permissao'); end if;
    if s.item_id is not null then
      select * into a from acessos_concedidos where item_id = s.item_id and ((solicitacao_id = s.id and situacao = 'preparando') or mudanca ->> 'solicitacao_id' = s.id::text) limit 1 for update;
      if not found then return jsonb_build_object('status', 'encerrado'); end if;
    end if;
  else   -- o acesso aberto direto (sem pedido) também tem tarefas
    select * into a from acessos_concedidos where id::text = p ->> 'acesso_id' for update;
    if not found or not (public.sistema_gere(a.item_id) or a.registro = v_reg) then return jsonb_build_object('status', 'nao_encontrado'); end if;
    if a.registro = v_reg and not v_admin then return jsonb_build_object('status', 'proprio_pedido'); end if;
    if a.situacao <> 'preparando' and a.mudanca is null then return jsonb_build_object('status', 'encerrado'); end if;
    select * into s from portal_solicitacoes where id = coalesce((a.mudanca ->> 'solicitacao_id')::uuid, a.solicitacao_id) and status = 'aprovada' for update;
  end if;
  if jsonb_typeof(p -> 'tarefas') is distinct from 'array' then return jsonb_build_object('status', 'invalido', 'campo', 'tarefas', 'motivo', 'Marque o que foi feito.'); end if;
  v_tar := public.tarefas_marcar(case when a.id is null then s.tarefas else a.tarefas end, p -> 'tarefas');
  select count(*) into v_faltam from jsonb_array_elements(v_tar) t where not (t ->> 'feito')::boolean;
  if v_faltam > 0 and coalesce((p ->> 'parcial')::boolean, false) is false then
    return jsonb_build_object('status', 'invalido', 'campo', 'tarefas', 'motivo', case when v_faltam = 1 then 'Falta marcar uma tarefa.' else format('Faltam %s tarefas.', v_faltam) end); end if;
  if a.id is null then update portal_solicitacoes set tarefas = v_tar where id = s.id; else update acessos_concedidos set tarefas = v_tar where id = a.id; end if;
  if s.id is not null then update portal_solicitacoes set atendente = coalesce(atendente, v_reg), comprovante = coalesce(v_nota, comprovante) where id = s.id; end if;
  if v_faltam > 0 then
    return jsonb_build_object('status', 'ok', 'estado', case when s.id is not null then 'concedendo' end, 'situacao', 'preparando', 'faltam', v_faltam, 'tarefas', v_tar,
      'vence_em', coalesce((a.mudanca ->> 'vence_em')::timestamptz, a.vence_em));
  end if;
  if a.id is not null then a := public.acesso_concluir(a.id, v_nota);   -- fecha também o pedido
  else
    v_para := coalesce(s.para_registro, s.registro);
    perform public.pedido_evento(s.id, 'concedeu', v_nota);
    perform public.pedido_fechar(s.id, 'concluida', null);
    perform public.notificar(array[s.registro, v_para], 'pessoal_pedido', public.pedido_rotulo(s) || ': pronto', coalesce(v_nota, 'A solicitação foi atendida.'), '#/pedidos/' || s.protocolo);
  end if;
  return jsonb_build_object('status', 'ok', 'estado', case when s.id is not null then 'concluido' end, 'situacao', 'ativo', 'faltam', 0, 'tarefas', v_tar, 'vence_em', a.vence_em);
end $$;

-- ============================================================
-- 9. AS LISTAS
-- ============================================================
create or replace function public.pedidos_meus(p_estado text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); v_papel text; v_hum boolean := public.ato_humano();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_papel := public.papel_atual();
  return (with meus as materialized (
      select s.id, public.pedido_estado(s) as est, public.pedido_anda(s) as anda, s.criado_em from portal_solicitacoes s where s.registro = v_reg
      union
      select s.id, public.pedido_estado(s), public.pedido_anda(s), s.criado_em from portal_solicitacoes s where s.para_registro = v_reg)
    select jsonb_build_object('status', 'ok',
      'pedidos', coalesce((select jsonb_agg(public.pedido_resumo(s, v_reg, v_papel, v_hum) order by s.criado_em desc) from (
         select m.id from meus m where case coalesce(nullif(p_estado, ''), 'todos') when 'todos' then true
             when 'andamento' then m.anda when 'encerrados' then not m.anda else m.est = p_estado end
          order by m.criado_em desc limit 200) x join portal_solicitacoes s on s.id = x.id), '[]'::jsonb),
      'contagem', (select jsonb_build_object('todos', count(*), 'andamento', count(*) filter (where anda),
         'aguarda_resposta', count(*) filter (where est = 'aguarda_resposta'), 'encerrados', count(*) filter (where not anda)) from meus)));
end $$;

-- A fila de quem atende. Admin e Depto. de Pessoal veem todos; os outros,
-- só os pedidos que decidem ou liberam. O próprio pedido não entra na
-- fila de quem pediu: o lugar dele é em "Meus pedidos".
create or replace function public.pedidos_atendimento(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(); v_reg integer := coalesce(public.portal_registro_atual(), -1); v_papel text; v_cuida boolean; v_dp boolean; v_hum boolean := public.ato_humano();
  v_est text := nullif(p ->> 'estado', ''); v_at text := nullif(p ->> 'atendente', ''); v_serv text := nullif(p ->> 'servico', '');
  v_busca text := nullif(public.texto_norm(btrim(p ->> 'busca')), ''); v_lim integer := least(greatest(coalesce(nullif(p ->> 'limite', '')::integer, 60), 1), 200);
  v_itens uuid[]; r jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_papel := public.papel_atual(); v_cuida := v_papel in ('admin', 'pessoal'); v_dp := v_reg = any(public.papel_ativos('pessoal'));
  -- os sistemas de que cuido (uma vez, fora da consulta)
  v_itens := public.sistemas_da_pessoa(v_reg);
  with decido as materialized (   -- a etapa aberta espera por mim
      select e.solicitacao_id from solicitacao_etapas e where e.estado = 'aberta' and e.aprovadores @> array[v_reg] and not e.decididos @> array[v_reg]
    ), participo as materialized (   -- ou já passou por mim
      select e.solicitacao_id from solicitacao_etapas e where e.decidida_por = v_reg or (e.estado in ('aberta', 'aguarda_resposta') and e.aprovadores @> array[v_reg])
    ), marcado as materialized (
      select s.id, s.status, s.servico, s.tipo, s.criado_em, s.vence_em, s.atendente, s.registro, s.para_registro, s.protocolo, s.titulo, s.motivo,
             public.pedido_estado(s) as est, public.pedido_anda(s) as anda,
             case when s.servico is null and s.status in ('aberta', 'em_analise') then public.horas_uteis(s.criado_em, 48) else s.vence_em end as prazo,
             s.status in ('aberta', 'em_analise') and not s.aguarda_info and (d.solicitacao_id is not null
               or (s.servico is null and v_dp and not exists (select 1 from labbio_pedidos l where l.solicitacao_id = s.id and l.etapa <> 'pessoal'))) as decidir,
             s.status = 'aprovada' and s.servico is not null and (v_cuida or coalesce(s.atendente = v_reg, false) or coalesce(s.item_id = any(v_itens), false)) as conceder
        from portal_solicitacoes s left join decido d on d.solicitacao_id = s.id
       where (v_cuida or d.solicitacao_id is not null or s.item_id = any(v_itens) or s.atendente = v_reg or s.id in (select solicitacao_id from participo))
         and (d.solicitacao_id is not null or not (s.registro = v_reg or coalesce(s.para_registro = v_reg, false)))
    ), escolhido as (
      select m.id, m.prazo, m.criado_em from marcado m left join membros q on q.registro = m.registro left join membros b on b.registro = m.para_registro
       where case when v_est is null then m.anda when v_est = 'todos' then true when v_est = 'decidir' then m.decidir when v_est = 'conceder' then m.conceder
                  when v_est = 'outros' then m.anda and not m.decidir and not m.conceder when v_est = 'encerrados' then not m.anda
                  when v_est = 'atrasados' then m.anda and m.prazo < now() else m.est = v_est end
         and (v_at is null or case v_at when 'eu' then m.atendente = v_reg when 'ninguem' then m.atendente is null else m.atendente::text = v_at end)
         and (v_serv is null or coalesce(m.servico, m.tipo) = v_serv)
         and (v_busca is null or public.texto_norm(concat_ws(' ', m.protocolo, m.titulo, m.motivo, q.nome, b.nome)) like '%' || replace(replace(v_busca, '%', '\%'), '_', '\_') || '%')
       order by m.anda desc, coalesce(m.anda and m.prazo < now(), false) desc, case when m.anda then m.prazo end nulls last, m.criado_em desc
       limit v_lim)
  select jsonb_build_object('status', 'ok',
      'pedidos', coalesce((select jsonb_agg(public.pedido_resumo(s, v_reg, v_papel, v_hum) order by public.pedido_anda(s) desc,
                             coalesce(public.pedido_anda(s) and e.prazo < now(), false) desc, case when public.pedido_anda(s) then e.prazo end nulls last, s.criado_em desc)
                    from escolhido e join portal_solicitacoes s on s.id = e.id), '[]'::jsonb),
      'contagem', (select jsonb_build_object('decidir', count(*) filter (where decidir), 'conceder', count(*) filter (where conceder),
          'outros', count(*) filter (where anda and not decidir and not conceder), 'encerrados', count(*) filter (where not anda),
          'atrasados', count(*) filter (where anda and prazo < now()), 'todos', count(*)) from marcado),
      'vejo_todos', v_cuida)
    into r;
  return r;
end $$;

-- ============================================================
-- 10. OS GATILHOS: a coerência, venha a escrita de onde vier
-- ============================================================

-- O pedido novo só nasce e só muda pelas funções: uma escrita direta da
-- tela antiga (ou de um conector) pularia as etapas. O gatilho NÃO é
-- security definer: current_user diz se a escrita veio direto da API.
create or replace function public.pedido_guardar()
returns trigger language plpgsql set search_path = public as $$
declare v_direto boolean := current_user in ('anon', 'authenticated');
begin
  if tg_op = 'DELETE' then
    if v_direto and old.servico is not null then raise exception using errcode = '42501', message = 'Uma solicitação com etapas não se exclui: cancele em Solicitações.'; end if;
    return old;
  end if;
  if v_direto and (new.servico is not null or (tg_op = 'UPDATE' and old.servico is not null)) then
    raise exception using errcode = '42501', message = 'Esta solicitação tem etapas de aprovação. Decida em Solicitações, Atendimento.', hint = 'usar_fluxo'; end if;
  if tg_op = 'INSERT' then
    if v_direto and public.conector_atual() is not null and new.status <> 'aberta' then
      raise exception using errcode = '42501', message = 'so_no_portal: um conector não abre solicitação já decidida.'; end if;
    -- a biometria do LABBIO grava o pedido sem protocolo, e as telas novas abrem o pedido por ele
    if new.protocolo is null and new.numero is not null then
      new.protocolo := 'SOL' || to_char(coalesce(new.criado_em, now()) at time zone 'America/Sao_Paulo', 'YY') || '-' || lpad(new.numero::text, 4, '0'); end if;
    return new;
  end if;
  if new.status is distinct from old.status then
    if public.conector_atual() is not null and new.status in ('aprovada', 'recusada', 'concluida', 'cancelada')
       and not (new.servico is not null and coalesce(new.fluxo -> 'etapas', '[]'::jsonb) = '[]'::jsonb) then   -- sistema aberto entra sozinho
      raise exception using errcode = '42501', message = 'so_no_portal: um conector não decide, não conclui nem cancela solicitações.'; end if;
    if new.status in ('recusada', 'concluida', 'cancelada') then
      new.concluida_em := now(); new.etapa_atual := null; new.vence_em := null; new.aguarda_info := false; end if;
  end if;
  new.atualizado_em := now();
  return new;
end $$;
-- os que já existem sem protocolo ganham o seu, pelo número e pelo ano em que nasceram
update public.portal_solicitacoes set protocolo = 'SOL' || to_char(criado_em at time zone 'America/Sao_Paulo', 'YY') || '-' || lpad(numero::text, 4, '0') where protocolo is null and numero is not null;
drop trigger if exists pedido_guardar on public.portal_solicitacoes;
create trigger pedido_guardar before insert or update or delete on public.portal_solicitacoes for each row execute function public.pedido_guardar();

-- Acabou: as etapas que sobraram ficam como "pulada" e o cartão fecha.
create or replace function public.pedido_encerrou()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.servico is null or new.status is not distinct from old.status or new.status not in ('recusada', 'concluida', 'cancelada') then return null; end if;
  update solicitacao_etapas set estado = 'pulada', vence_em = null where solicitacao_id = new.id and estado in ('espera', 'aberta', 'aguarda_resposta');
  update atividades set status = 'concluida', concluida_em = now(), atualizado_em = now()
   where origem_tipo = 'solicitacao' and origem_id = new.id::text and status <> 'concluida';
  return null;
end $$;
drop trigger if exists pedido_encerrou on public.portal_solicitacoes;
create trigger pedido_encerrou after update of status on public.portal_solicitacoes for each row execute function public.pedido_encerrou();

-- O cartão do quadro do Pessoal, como na 16.0. No pedido novo ele não
-- apita: quem decide já recebe o aviso da etapa.
create or replace function public.tg_card_solicitacao()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_nome text; v_prio text;
begin
  select nome into v_nome from membros where registro = new.registro;
  v_prio := case when new.tipo in ('desligamento','afastamento') then 'alta' else 'media' end;
  perform public.atividade_de_origem(
    'solicitacao', new.id::text,
    coalesce(new.protocolo, 'Solicitação') || ' — ' || new.titulo,
    coalesce(v_nome,'Registro '||new.registro) || ' abriu uma solicitação de '
      || replace(new.tipo,'_',' ') || '.' || case when new.servico is not null then ' Acompanhe em Solicitações, Atendimento.' else '' end,
    v_prio, new.servico is null);
  return null;
end $$;

-- A biometria do LABBIO: quem decide também é gente.
create or replace function public.labbio_pedido_humano()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.conector_atual() is not null and new.etapa is distinct from old.etapa
     and (new.etapa in ('concedido', 'negado_pessoal', 'negado_labbio', 'devolvido') or (new.etapa = 'labbio' and old.etapa = 'pessoal')) then
    raise exception using errcode = '42501', message = 'so_no_portal: um conector não decide solicitações do LABBIO.'; end if;
  return new;
end $$;
drop trigger if exists labbio_pedido_humano on public.labbio_pedidos;
create trigger labbio_pedido_humano before update of etapa on public.labbio_pedidos for each row execute function public.labbio_pedido_humano();

-- ============================================================
-- 11. A TRIAGEM DE SEMPRE (o cartão em Atividades)
--     A da 2.19.2, com duas portas a mais no começo: conector não
--     decide, e o pedido com etapas só anda por elas (usar_fluxo).
-- ============================================================
create or replace function public.pessoal_solicitacao_decidir(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_reg    integer := public.portal_registro_atual();
  v_quem   text;
  v_sol    portal_solicitacoes%rowtype;
  v_dec    text := nullif(p->>'decisao','');
  v_resp   text := nullif(trim(p->>'resposta'),'');
  v_conc   uuid[] := coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(
                                coalesce(p->'conceder','[]'::jsonb)) x), '{}');
  v_revo   uuid[] := coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(
                                coalesce(p->'revogar','[]'::jsonb)) x), '{}');
  v_card   atividades%rowtype;
  v_nomes  text;
  v_n      integer := 0;
begin
  if public.papel_atual() not in ('admin','pessoal') then
    return jsonb_build_object('status','sem_permissao');
  end if;
  if not public.conta_ativa() then return jsonb_build_object('status','conta_bloqueada'); end if;
  if not public.ato_humano() then return jsonb_build_object('status','so_no_portal'); end if;
  if v_dec not in ('em_analise','aprovada','recusada','concluida','cancelada') then
    return jsonb_build_object('status','invalido','campo','decisao');
  end if;

  select * into v_sol from portal_solicitacoes
   where id = (p->>'solicitacao_id')::uuid for update;
  if not found then return jsonb_build_object('status','nao_encontrada'); end if;

  -- 2.19.2: ninguém decide o próprio pedido, a não ser o admin (nem quem é do Pessoal)
  if v_sol.registro = v_reg and public.papel_atual() <> 'admin' then
    return jsonb_build_object('status','proprio_pedido');
  end if;

  -- 3.0.0: o pedido com etapas só anda pelas etapas; não há segunda porta
  if v_sol.servico is not null then
    return jsonb_build_object('status','usar_fluxo','protocolo',v_sol.protocolo);
  end if;

  -- 2.19.1: o pedido de biometria do LABBIO segue o fluxo dele (aprovar
  -- encaminha ao LABBIO; não concede nada aqui)
  if exists (select 1 from labbio_pedidos where solicitacao_id = v_sol.id) then
    return public.labbio_pedido_pela_triagem(v_sol.id, v_dec, v_resp);
  end if;

  -- 2.19.2: o acesso biométrico ao LABBIO só nasce pelo pedido próprio (com foto, cadastrado pelo LABBIO);
  -- a triagem comum não o concede, nem por engano
  if exists (select 1 from itens_de_acesso where id = any(v_conc) and chave = 'labbio_biometria') then
    return jsonb_build_object('status','biometria_pelo_labbio');
  end if;

  select nome into v_quem from membros where registro = v_reg;
  v_quem := coalesce(v_quem, 'Depto de Pessoal');

  -- a resposta é obrigatória quando se recusa: ninguém merece um
  -- "recusada" sem uma linha de explicação
  if v_dec = 'recusada' and v_resp is null then
    return jsonb_build_object('status','invalido','campo','resposta');
  end if;

  update portal_solicitacoes
     set status         = v_dec,
         resposta       = coalesce(v_resp, resposta),
         respondido_por = v_quem,
         respondido_em  = now()
   where id = v_sol.id;

  -- 3.0.0: sistema crítico não entra por aqui: são duas confirmações, no fluxo dele
  if exists (select 1 from itens_de_acesso where id = any(v_conc) and sensibilidade = 'critico') and public.papel_atual() <> 'admin' then
    raise exception using errcode = '42501', message = 'Sistema crítico só por solicitação, com duas confirmações.', hint = 'usar_fluxo';
  end if;

  -- concede o que foi marcado, com a mesma forma que a ficha usa
  if array_length(v_conc,1) is not null then
    insert into acessos_concedidos (registro, item_id, ativo, concedido_em, revogado_em, responsavel)
    select v_sol.registro, i, true, current_date, null, v_quem from unnest(v_conc) i
    on conflict (registro, item_id) do update
      set ativo = true, concedido_em = current_date,
          revogado_em = null, responsavel = excluded.responsavel;
    -- 3.0.0: de onde veio
    update acessos_concedidos set origem = 'pedido', solicitacao_id = v_sol.id
     where registro = v_sol.registro and item_id = any(v_conc);
    v_n := v_n + array_length(v_conc,1);
  end if;

  if array_length(v_revo,1) is not null then
    update acessos_concedidos
       set ativo = false, revogado_em = current_date, responsavel = v_quem
     where registro = v_sol.registro and item_id = any(v_revo) and ativo;
  end if;

  select string_agg(nome, ', ' order by nome) into v_nomes
    from itens_de_acesso where id = any(v_conc);

  -- o cartão: histórico, fecho e aviso
  select * into v_card from atividades
   where origem_tipo = 'solicitacao' and origem_id = v_sol.id::text;

  if found then
    insert into atividade_log (atividade_id, registro, tipo, campo, de, para)
    values (v_card.id, v_reg, 'decidiu', 'solicitacao', v_sol.status, v_dec);

    if v_nomes is not null then
      insert into atividade_log (atividade_id, registro, tipo, campo, para)
      values (v_card.id, v_reg, 'concedeu', 'acesso', v_nomes);
    end if;

    if v_resp is not null then
      insert into atividade_comentarios (atividade_id, registro, corpo)
      values (v_card.id, v_reg, v_resp);
    end if;

    if v_dec in ('aprovada','recusada','concluida','cancelada') then
      update atividades
         set status = 'concluida', concluida_em = now(), atualizado_em = now()
       where id = v_card.id;
    end if;
  end if;

  perform public.notificar(array[v_sol.registro], 'solicitacao_respondida',
    coalesce(v_sol.protocolo,'Sua solicitação') || ' — ' ||
      case v_dec when 'aprovada' then 'aprovada' when 'recusada' then 'recusada'
                 when 'em_analise' then 'em análise' else v_dec end,
    coalesce(v_resp, 'O Depto de Pessoal respondeu a sua solicitação.')
      || case when v_nomes is not null then ' Acesso liberado: ' || v_nomes || '.' else '' end,
    '#/servicos/solicitacoes');

  return jsonb_build_object('status','ok','decisao',v_dec,'concedidos',v_n,
                            'codigo', v_card.codigo);
end $$;
revoke execute on function public.pessoal_solicitacao_decidir(jsonb) from public, anon;
grant  execute on function public.pessoal_solicitacao_decidir(jsonb) to authenticated;

-- ============================================================
-- 12. A ROTINA
-- ============================================================

-- Refaz a lista de quem decide uma etapa aberta: alguém saiu, entrou de
-- férias, voltou, ou o dono do sistema mudou. Quem foi chamado porque a
-- decisão atrasou (escalada) continua na lista enquanto puder.
create or replace function public.etapa_refazer(p_sol uuid, p_ordem integer)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare s portal_solicitacoes; e solicitacao_etapas; r jsonb; v integer[]; v_novos integer[]; v_nao integer[];
begin
  select * into s from portal_solicitacoes where id = p_sol;
  select * into e from solicitacao_etapas where solicitacao_id = p_sol and ordem = p_ordem and estado in ('aberta', 'aguarda_resposta') for update;
  if e.ordem is null then return false; end if;
  v_nao := case when public.pedido_critico(p_sol) then public.pedido_ja_aprovaram(p_sol) else '{}' end;
  r := public.etapa_resolver(e.quem, s.item_id, s.registro, s.para_registro, v_nao);
  v := public.lista_int(r -> 'aprovadores');
  if e.escalada_em is not null then
    v := array(select distinct x from unnest(v || public.quem_pode_hoje(e.aprovadores, v_nao || s.registro || coalesce(s.para_registro, s.registro))) x order by x); end if;
  if v is not distinct from array(select x from unnest(e.aprovadores) x order by x) then return false; end if;
  v_novos := array(select x from unnest(v) x where not x = any(e.aprovadores));
  update solicitacao_etapas set aprovadores = v, troca = r -> 'troca' where solicitacao_id = p_sol and ordem = p_ordem;
  if v_novos <> '{}' then
    perform public.pedido_evento(p_sol, 'encaminhou', null, jsonb_build_object('automatico', true, 'etapa', e.chave, 'etapa_nome', e.nome, 'pessoas', public.pessoas_json(v_novos)));
    if e.estado = 'aberta' then
      perform public.notificar(v_novos, 'pessoal_pedido', public.pedido_rotulo(s), 'Esta decisão passou para você.', '#/pedidos/' || s.protocolo); end if;
  end if;
  -- "todos": quem faltava saiu, e os outros já aprovaram
  if e.regra = 'todos' and e.estado = 'aberta' and e.decididos <> '{}' and v <@ e.decididos then
    update solicitacao_etapas set estado = 'aprovada', decidida_por = e.decididos[cardinality(e.decididos)], decidida_em = now() where solicitacao_id = p_sol and ordem = p_ordem;
    perform public.pedido_avancar(p_sol);
  end if;
  return true;
end $$;

-- As etapas abertas de um sistema, de uma pessoa, ou todas.
create or replace function public.pedidos_reatribuir(p_item uuid default null, p_saiu integer default null)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  for r in select e.solicitacao_id, e.ordem from solicitacao_etapas e join portal_solicitacoes s on s.id = e.solicitacao_id
            where e.estado in ('aberta', 'aguarda_resposta') and s.status in ('aberta', 'em_analise')
              and (p_item is null or s.item_id = p_item) and (p_saiu is null or p_saiu = any(e.aprovadores)) loop
    if public.etapa_refazer(r.solicitacao_id, r.ordem) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Etapa vencida: avisa quem decide. Passado mais uma vez o prazo, chama o
-- próximo da linha (o gestor de quem decide; sem ele, o Depto. de
-- Pessoal; sem ele, o admin), que passa a poder decidir também. Quatorze
-- dias sem a resposta de quem pediu, a solicitação expira.
create or replace function public.pedidos_escalar()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r record; v_novo integer[]; v_fora integer[]; v_av integer := 0; v_es integer := 0; v_ex integer := 0; v_re integer; v_ult timestamptz;
begin
  v_re := public.pedidos_reatribuir();
  for r in select e.*, s.registro as de, s.para_registro as para, s.protocolo, s.titulo, s.item_id
             from solicitacao_etapas e join portal_solicitacoes s on s.id = e.solicitacao_id
            where e.estado = 'aberta' and e.vence_em < now() and s.status in ('aberta', 'em_analise') and (e.lembrada_em is null or e.escalada_em is null)
            for update of e skip locked loop
    if r.lembrada_em is null then
      update solicitacao_etapas set lembrada_em = now() where solicitacao_id = r.solicitacao_id and ordem = r.ordem;
      perform public.pedido_evento(r.solicitacao_id, 'venceu', null, jsonb_build_object('etapa', r.chave, 'etapa_nome', r.nome));
      perform public.notificar(array(select x from unnest(r.aprovadores) x where not x = any(r.decididos)), 'pessoal_pedido', r.protocolo || ', ' || left(r.titulo, 140) || ': prazo vencido',
        'O prazo da etapa "' || r.nome || '" passou. A decisão é sua.', '#/pedidos/' || r.protocolo);
      v_av := v_av + 1;
    end if;
    if r.escalada_em is null and public.horas_uteis(r.vence_em, r.sla_horas) < now() then
      v_fora := r.aprovadores || r.de || coalesce(r.para, r.de) || case when public.pedido_critico(r.solicitacao_id) then public.pedido_ja_aprovaram(r.solicitacao_id) else '{}' end;
      v_novo := public.quem_pode_hoje(array(select gestor_registro from membros where registro = any(r.aprovadores) and gestor_registro is not null), v_fora);
      if v_novo = '{}' then v_novo := public.quem_pode_hoje(public.papel_ativos('pessoal'), v_fora); end if;
      if v_novo = '{}' then v_novo := public.quem_pode_hoje(public.papel_ativos('admin'), v_fora); end if;
      -- na regra "todos", mais gente não decide no lugar de ninguém: só avisa
      update solicitacao_etapas set escalada_em = now(), aprovadores = case when regra = 'um' then array(select distinct x from unnest(aprovadores || v_novo) x order by x) else aprovadores end
       where solicitacao_id = r.solicitacao_id and ordem = r.ordem;
      if v_novo <> '{}' then
        perform public.pedido_evento(r.solicitacao_id, 'encaminhou', null, jsonb_build_object('automatico', true, 'etapa', r.chave, 'etapa_nome', r.nome, 'pessoas', public.pessoas_json(v_novo)));
        perform public.notificar(v_novo, 'pessoal_pedido', r.protocolo || ', ' || left(r.titulo, 140) || ': parado', 'Está sem decisão há mais que o dobro do prazo'
          || case when r.regra = 'um' then '. Agora você também pode decidir.' else '. Cobre quem falta.' end, '#/pedidos/' || r.protocolo);
      end if;
      v_es := v_es + 1;
    end if;
  end loop;
  -- esperando resposta de quem pediu: um lembrete no sétimo dia, e o fim no décimo quarto
  for r in select e.solicitacao_id, e.ordem, e.lembrada_em, s.registro as de, s.protocolo, s.titulo from solicitacao_etapas e join portal_solicitacoes s on s.id = e.solicitacao_id
            where e.estado = 'aguarda_resposta' and s.status in ('aberta', 'em_analise') loop
    select max(criado_em) into v_ult from solicitacao_eventos where solicitacao_id = r.solicitacao_id and tipo = 'pediu_info';
    if v_ult < now() - interval '14 days' then
      perform public.pedido_desfazer(r.solicitacao_id, 'Quatorze dias sem resposta.', true);
      perform public.notificar(array[r.de], 'pessoal_pedido', r.protocolo || ', ' || left(r.titulo, 140) || ': expirou', 'Passaram 14 dias sem a sua resposta. Se ainda precisa, refaça a solicitação.', '#/pedidos/' || r.protocolo);
      v_ex := v_ex + 1;
    elsif v_ult < now() - interval '7 days' and r.lembrada_em is null then
      update solicitacao_etapas set lembrada_em = now() where solicitacao_id = r.solicitacao_id and ordem = r.ordem;
      perform public.notificar(array[r.de], 'pessoal_pedido', r.protocolo || ', ' || left(r.titulo, 140) || ': falta a sua resposta', 'Sem resposta em mais 7 dias, a solicitação expira.', '#/pedidos/' || r.protocolo);
      v_av := v_av + 1;
    end if;
  end loop;
  -- aprovado e não entregue no prazo: um lembrete a quem libera
  for r in select s.id, s.protocolo, s.titulo, public.pedido_atendentes(s) as quem from portal_solicitacoes s where s.status = 'aprovada' and s.servico is not null and s.vence_em < now()
             and not exists (select 1 from solicitacao_eventos v where v.solicitacao_id = s.id and v.tipo = 'venceu' and v.dados ->> 'etapa' = 'concessao') loop
    perform public.pedido_evento(r.id, 'venceu', null, '{"etapa":"concessao","etapa_nome":"Liberação"}'::jsonb);
    perform public.notificar(r.quem, 'pessoal_pedido', r.protocolo || ', ' || left(r.titulo, 140) || ': falta liberar', 'Foi aprovado e o prazo para liberar passou.', '#/pedidos/' || r.protocolo);
    v_av := v_av + 1;
  end loop;
  return jsonb_build_object('status', 'ok', 'avisados', v_av, 'escalados', v_es, 'expirados', v_ex, 'refeitos', v_re);
end $$;

-- ============================================================
-- 13. PERMISSÕES
-- ============================================================
do $$
declare t text; f text;
begin
  -- quem lê um pedido passa por pedido_ver, que confere se é parte
  foreach t in array array['solicitacao_etapas', 'solicitacao_eventos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  foreach f in array array['pedido_evento(uuid,text,text,jsonb)', 'pedido_estado(public.portal_solicitacoes)', 'pedido_anda(public.portal_solicitacoes)', 'lista_int(jsonb)',
    'data_por_extenso(date)', 'data_por_extenso(timestamptz)', 'fora_ate(integer)', 'quem_pode_hoje(integer[],integer[])', 'sistema_dono_da_vez(uuid)',
    'etapa_resolver(jsonb,uuid,integer,integer,integer[])', 'troca_json(jsonb)', 'fluxo_resolver(jsonb,public.itens_de_acesso,text,integer,integer,integer)',
    'fluxo_do_pedido(public.servicos_catalogo,public.itens_de_acesso)', 'pedido_problema_dados(jsonb,jsonb)', 'item_achar(text)', 'pedido_montar(jsonb)',
    'sistema_liberam(uuid,integer)', 'pedido_atendentes(public.portal_solicitacoes)', 'pedido_proprio(public.portal_solicitacoes,integer)', 'pedido_parte(public.portal_solicitacoes,integer)',
    'pedido_posso(public.portal_solicitacoes,integer,text,boolean)', 'pedido_alertas(public.portal_solicitacoes,public.itens_de_acesso)', 'pessoa_pelo_nome(text)',
    'pedido_etapas(public.portal_solicitacoes)', 'pedido_eventos(public.portal_solicitacoes)', 'pedido_resumo(public.portal_solicitacoes,integer,text,boolean)',
    'pedido_contexto(public.portal_solicitacoes,jsonb)', 'pedido_rotulo(public.portal_solicitacoes)', 'pedido_fechar(uuid,text,text)', 'tarefas_novas(text[],text)', 'pedido_entregar(uuid)',
    'pedido_ja_aprovaram(uuid)', 'pedido_critico(uuid)', 'pedido_avancar(uuid)', 'pedido_ja_decidida(public.portal_solicitacoes)', 'pedido_desfazer(uuid,text,boolean)',
    'tarefas_marcar(jsonb,jsonb)', 'pedido_guardar()', 'pedido_encerrou()', 'labbio_pedido_humano()', 'tg_card_solicitacao()',
    'etapa_refazer(uuid,integer)', 'pedidos_reatribuir(uuid,integer)', 'pedidos_escalar()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['servicos_lista()', 'itens_para_pedir(jsonb)', 'pedido_previa(jsonb)', 'pedido_abrir(jsonb)', 'pedido_ver(text)', 'pedido_decidir(jsonb)', 'pedidos_decidir(jsonb)',
    'pedido_responder(jsonb)', 'pedido_comentar(jsonb)', 'pedido_cobrar(uuid)', 'pedido_assumir(uuid)', 'pedido_cancelar(uuid)', 'pedido_conceder(jsonb)', 'pedidos_meus(text)', 'pedidos_atendimento(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

reset check_function_bodies;
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values
  ('3.0.0_2_pedidos', 'SOMA 3.0.0: pedidos com etapas, prazo, linha do tempo só de acrescentar e decisão que só reduz; o pedido antigo aparece com etapas sintéticas; a triagem de sempre não decide pedido com etapas')
on conflict (id) do nothing;

-- CONFERIR: os pedidos por estado e quantos são à antiga
select status, count(*) as pedidos, count(*) filter (where servico is null) as "à antiga" from public.portal_solicitacoes group by 1 order by 1;
