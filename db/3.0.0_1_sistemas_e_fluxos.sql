-- ============================================================
-- SOMA 3.0.0 (1 de 8): AS PORTAS, OS SISTEMAS, OS FLUXOS E O REGISTRO
--
-- Até a 2.43 um "acesso" era uma linha com nome e categoria: não tinha
-- dono, nível, prazo nem quem aprovasse. Todo pedido caía no Depto. de
-- Pessoal, e ninguém respondia "quem cuida disto?".
--
-- Esta parte dá identidade ao catálogo e escreve o caminho:
--
--   1. AS PORTAS. Funções pequenas que todas as outras chamam: a conta
--      pode?, é gente ou um conector?, a sessão é forte o bastante?
--      Aprovar, conceder e revogar são ATO HUMANO: um token de conector
--      (com client_id, 2.43.0) nunca passa. Os atos críticos podem pedir
--      a segunda etapa do login (aal2); o interruptor nasce desligado.
--   2. O REGISTRO (registro_eventos). O que aconteceu, em português,
--      com autor e hora. Só de acrescentar: nem o dono da tabela muda.
--   3. OS SISTEMAS. itens_de_acesso ganha tipo, dono (pessoa ou grupo),
--      sensibilidade, níveis (do menor ao maior), prazo padrão e
--      máximo, fluxo e a forma de provisão.
--   4. OS FLUXOS (fluxos_aprovacao). As etapas que um pedido percorre,
--      com quem decide em cada uma. O pedido guarda uma foto do fluxo.
--   5. OS SERVIÇOS (servicos_catalogo). O que se pode pedir.
--
-- Nada do que existe muda de lugar: o catálogo continua em
-- itens_de_acesso, com o nome, a categoria e a chave de sempre, e a
-- tela atual de Administração > Catálogo continua gravando nele.
--
-- Pré-requisitos: 2.18.0 (papéis e conta_ativa), 19.0 (grupos_de),
-- 2.19.2_solicitacoes (a triagem com o LABBIO) e 2.43.0 (conectores).
-- Idempotente: pode rodar de novo. Rode as partes 1 a 7 em ordem, na
-- mesma janela: as funções de uma chamam as da outra. A parte 8 fecha
-- as portas antigas e só entra junto com as telas novas.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.conta_ativa()') is null or to_regprocedure('public.papeis_atuais()') is null then
    raise exception using message = 'Falta aplicar a 2.18.0 (db/2.18.0_soma.sql) antes desta migração.';
  end if;
  if to_regprocedure('public.grupos_de(integer)') is null then
    raise exception using message = 'Falta aplicar a 19.0 (db/v19_grupos_hierarquia.sql) antes desta migração.';
  end if;
  if to_regclass('public.labbio_pedidos') is null then
    raise exception using message = 'Falta aplicar a 2.19.1 (db/2.19.1_labbio_acesso.sql) antes desta migração.',
      detail = 'O pedido de biometria do LABBIO tem fluxo próprio, e a 3.0 o mostra junto dos outros.';
  end if;
  if to_regprocedure('public.conector_atual()') is null then
    raise exception using message = 'Falta aplicar a 2.43.0 (db/2.43.0_conectores.sql) antes desta migração.',
      detail = 'É por conector_atual() que o banco sabe se quem chama é gente ou um conector de IA.';
  end if;
end $$;

-- ============================================================
-- 1. AS PORTAS
-- ============================================================

-- Busca sem acento e sem caixa, igual em todo lugar da 3.0.
create or replace function public.texto_norm(p text)
returns text language sql immutable parallel safe as $$
  select translate(lower(coalesce(p, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')
$$;
-- "Drive de projetos" vira "drive-de-projetos": a chave que vai no endereço.
create or replace function public.texto_chave(p text)
returns text language sql immutable parallel safe set search_path = public as $$
  select nullif(trim(both '-' from regexp_replace(public.texto_norm(p), '[^a-z0-9]+', '-', 'g')), '')
$$;
-- Quem está na equipe hoje: a mesma lista que as outras migrações usam.
create or replace function public.membro_na_equipe(p_status text)
returns boolean language sql immutable parallel safe as $$
  select coalesce(p_status, 'Ativo') in ('Ativo', 'Em pausa / avaliação')
$$;

create or replace function public.ato_humano()
returns boolean language sql stable security definer set search_path = public as $$
  select public.conector_atual() is null
$$;
comment on function public.ato_humano() is
  'Verdadeiro quando quem chama é uma pessoa no portal; falso para qualquer token com client_id (conector de IA). '
  'Aprovar, recusar, conceder, revogar e convidar exigem ato humano (3.0.0).';

-- A configuração de segurança: uma linha só.
create table if not exists public.seguranca_config (
  id            boolean primary key default true check (id),
  -- Atos críticos pedem a segunda etapa do login? Nasce desligado: só
  -- faz sentido ligar depois que quem cuida tiver a segunda etapa.
  exigir_aal2   boolean not null default false,
  aal2_minutos  integer not null default 15 check (aal2_minutos between 1 and 720),
  convite_base  text not null default 'https://auth.neurodynamics.dev/entrar/',
  convite_horas integer not null default 168 check (convite_horas between 1 and 720),
  atualizado_em timestamptz not null default now()
);
insert into public.seguranca_config (id) values (true) on conflict (id) do nothing;

-- Há quanto tempo a pessoa provou a segunda etapa nesta sessão. O Supabase
-- escreve em amr cada prova, com a hora: [{"method":"totp","timestamp":…}].
-- Só vale a prova que não é a senha nem o e-mail.
create or replace function public.sessao_segunda_etapa_em()
returns timestamptz language plpgsql stable set search_path = public as $$
declare j jsonb;
begin
  j := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
  if j ->> 'aal' is distinct from 'aal2' or jsonb_typeof(j -> 'amr') is distinct from 'array' then return null; end if;
  return (select max(to_timestamp((x ->> 'timestamp')::double precision)) from jsonb_array_elements(j -> 'amr') x
           where jsonb_typeof(x) = 'object' and x ->> 'timestamp' ~ '^\d+(\.\d+)?$'
             and x ->> 'method' in ('totp', 'phone', 'webauthn', 'mfa/totp', 'mfa/phone', 'mfa/webauthn'));
end $$;

create or replace function public.sessao_nivel_ok(p_minutos integer default 15)
returns boolean language sql stable security definer set search_path = public as $$
  select public.ato_humano() and auth.uid() is not null and (
    not coalesce((select exigir_aal2 from seguranca_config), false)
    or coalesce(public.sessao_segunda_etapa_em() > now() - make_interval(mins => greatest(coalesce(p_minutos, 15), 1)), false))
$$;
comment on function public.sessao_nivel_ok(integer) is
  'A sessão serve para um ato crítico? Conector: nunca. Gente: sempre, com o interruptor desligado; ligado, só com a '
  'segunda etapa provada nos últimos p_minutos. A função do ato devolve {status: precisa_aal2}. 3.0.0.';

-- A pergunta que toda função da 3.0 faz primeiro. Nulo: pode seguir.
-- A conta técnica de admin, sem registro, passa.
create or replace function public.acesso_barrado(p_ato_humano boolean default false, p_critico boolean default false)
returns text language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then return 'sem_sessao'; end if;
  if not public.conta_ativa() then return 'conta_bloqueada'; end if;
  if (p_ato_humano or p_critico) and not public.ato_humano() then return 'so_no_portal'; end if;
  -- conta_ativa() deixa passar a conta sem ficha (as contas técnicas, desde a 2.18.0); a 3.0 não
  if public.portal_registro_atual() is null and public.papel_atual() <> 'admin' then return 'sem_ficha'; end if;
  if p_critico and not public.sessao_nivel_ok((select aal2_minutos from seguranca_config)) then return 'precisa_aal2'; end if;
  return null;
end $$;
comment on function public.acesso_barrado(boolean, boolean) is
  'O motivo de a chamada não seguir (sem_sessao, conta_bloqueada, so_no_portal, sem_ficha, precisa_aal2), ou nulo. 3.0.0.';

create or replace function public.eh_cuidador()
returns boolean language sql stable security definer set search_path = public as $$
  select public.papel_atual() in ('admin', 'pessoal')
$$;
comment on function public.eh_cuidador() is 'Quem cuida dos acessos: admin e Depto. de Pessoal. 3.0.0.';

-- A pessoa, na forma única das respostas da 3.0.
-- (plpgsql de propósito: guarda o plano entre as chamadas. Numa lista de
-- sessenta pedidos, uma função em SQL seria planejada centenas de vezes)
create or replace function public.pessoa_json(p_reg integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if p_reg is null then return null; end if;
  return (select jsonb_build_object('registro', m.registro, 'nome', m.nome, 'cargo', m.cargo, 'foto_url', m.foto_url) from membros m where m.registro = p_reg);
end $$;
create or replace function public.pessoas_json(p_regs integer[])
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('registro', m.registro, 'nome', m.nome, 'cargo', m.cargo, 'foto_url', m.foto_url)
                            order by m.nome), '[]'::jsonb)
    from membros m where m.registro = any(coalesce(p_regs, '{}')));
end $$;
create or replace function public.membro_nome(p_reg integer)
returns text language sql stable security definer set search_path = public as $$
  select nome from membros where registro = p_reg
$$;

-- Quem está num grupo hoje (com os de baixo), e quem tem um papel.
create or replace function public.grupo_ativos(p_grupo integer)
returns integer[] language plpgsql stable security definer set search_path = public as $$
begin
  return (
  select coalesce(array_agg(m.registro order by m.registro), '{}')
    from membros m
   where p_grupo is not null and public.membro_na_equipe(m.status)
     and m.grupos && array(select g.nome from grupos g where g.id in (select public.grupo_descendentes(p_grupo))));
end $$;
create or replace function public.papel_ativos(p_papel text)
returns integer[] language plpgsql stable security definer set search_path = public as $$
begin
  return (
  select coalesce(array_agg(distinct x.registro order by x.registro), '{}') from (
    select m.registro from perfis p join membros m on m.registro = p.registro
     where p.papel = p_papel and public.membro_na_equipe(m.status)
    union
    select unnest(public.grupo_ativos(gp.grupo_id))
      from grupo_papeis gp join grupos g on g.id = gp.grupo_id and g.ativo where gp.papel = p_papel) x);
end $$;

-- O prazo de quem decide conta de segunda a sexta, no relógio de
-- Brasília: 48 horas abertas na sexta às 10h vencem na terça às 10h.
-- Feriado conta: a agenda da equipe não é a do governo.
create or replace function public.horas_uteis(p_de timestamptz, p_horas integer)
returns timestamptz language plpgsql immutable parallel safe as $$
declare t timestamp := p_de at time zone 'America/Sao_Paulo'; v_min integer := greatest(coalesce(p_horas, 0), 0) * 60; v_resto integer;
begin
  loop
    -- no fim de semana o relógio está parado até a segunda à meia-noite
    if extract(isodow from t) in (6, 7) then t := date_trunc('day', t) + make_interval(days => 8 - extract(isodow from t)::integer); end if;
    v_resto := ceil(extract(epoch from (date_trunc('day', t) + interval '1 day' - t)) / 60)::integer;
    if v_min <= v_resto then return (t + make_interval(mins => v_min)) at time zone 'America/Sao_Paulo'; end if;
    v_min := v_min - v_resto; t := date_trunc('day', t) + interval '1 day';
  end loop;
end $$;

-- Um acesso vale até 23h59 do último dia, no relógio de Brasília. Data
-- que cai no fim de semana anda para um dia em que há gente: o útil
-- anterior no sistema crítico, o seguinte nos outros. Nunca para trás de hoje.
create or replace function public.vence_no_dia(p_dias integer, p_critico boolean default false)
returns timestamptz language plpgsql stable set search_path = public as $$
declare v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; d date; w integer;
begin
  if p_dias is null then return null; end if;
  d := v_hoje + p_dias; w := extract(isodow from d)::integer;
  if w > 5 then d := case when coalesce(p_critico, false) then greatest(d - (w - 5), v_hoje) else d + (8 - w) end; end if;
  return ((d + 1)::timestamp - interval '1 second') at time zone 'America/Sao_Paulo';
end $$;

-- ============================================================
-- 2. O REGISTRO: SÓ DE ACRESCENTAR
-- ============================================================
create table if not exists public.registro_eventos (
  id             bigint generated always as identity primary key,
  -- clock_timestamp: vários atos na mesma transação têm ordem
  criado_em      timestamptz not null default clock_timestamp(),
  autor          integer,          -- sem FK: o registro sobrevive à ficha
  autor_nome     text,
  tipo           text not null check (tipo in ('acesso', 'sistema', 'fluxo', 'servico', 'perfil', 'revisao',
                                               'conta', 'jornada', 'agente', 'seguranca', 'grupo')),
  acao           text not null,
  texto          text not null,
  registro       integer,          -- a pessoa a quem o ato diz respeito
  item_id        uuid,
  solicitacao_id uuid,
  dados          jsonb not null default '{}'::jsonb,
  via_conector   text
);
alter table public.registro_eventos add column if not exists conector_id text;   -- qual conector: o nome muda, a identidade não
create index if not exists registro_eventos_quando   on public.registro_eventos (criado_em desc);
create index if not exists registro_eventos_registro on public.registro_eventos (registro, criado_em desc);
create index if not exists registro_eventos_item     on public.registro_eventos (item_id, criado_em desc) where item_id is not null;
comment on table public.registro_eventos is
  'O que aconteceu com acessos, sistemas, contas e pessoas, com autor e hora. Só de acrescentar (3.0.0). '
  'A tabela auditoria continua com o antes e o depois de cada campo; registro_buscar() junta este registro e a linha do tempo dos pedidos.';

-- Uma trava só para todo registro que não se apaga. Vale para qualquer
-- papel, inclusive o dono da tabela. A única saída é a exclusão em
-- cascata do pedido inteiro (que só o SQL Editor faz): aí a linha de
-- cima já não existe quando esta roda.
create or replace function public.so_acrescentar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' and tg_table_name = 'solicitacao_eventos'
     and not exists (select 1 from portal_solicitacoes where id = (to_jsonb(old) ->> 'solicitacao_id')::uuid) then
    return old;
  end if;
  raise exception using errcode = '42501',
    message = format('%s só aceita linha nova: o que aconteceu não se edita nem se apaga.', tg_table_name);
end $$;
drop trigger if exists so_acrescentar on public.registro_eventos;
create trigger so_acrescentar before update or delete on public.registro_eventos
  for each row execute function public.so_acrescentar();
drop trigger if exists so_acrescentar_tudo on public.registro_eventos;
create trigger so_acrescentar_tudo before truncate on public.registro_eventos
  for each statement execute function public.so_acrescentar();

create or replace function public.registrar_ato(
  p_tipo text, p_acao text, p_texto text, p_registro integer default null,
  p_item uuid default null, p_sol uuid default null, p_dados jsonb default '{}'::jsonb)
returns void language sql volatile security definer set search_path = public as $$
  insert into registro_eventos (autor, autor_nome, tipo, acao, texto, registro, item_id, solicitacao_id, dados, via_conector, conector_id)
  values (public.portal_registro_atual(),
          coalesce(public.membro_nome(public.portal_registro_atual()),
                   (select coalesce(p.nome, p.email) from perfis p where p.id = auth.uid()), 'Sistema'),
          p_tipo, p_acao, left(p_texto, 500), p_registro, p_item, p_sol, coalesce(p_dados, '{}'::jsonb), public.conector_rotulo(), public.conector_atual())
$$;

-- O interruptor da segunda etapa. Só admin, e só de uma sessão que já a
-- provou: ligar sem ter trancaria quem ligou, e desligar sem ter seria o
-- primeiro passo de quem roubou uma sessão.
create or replace function public.seguranca_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); c seguranca_config;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if public.papel_atual() <> 'admin' then return jsonb_build_object('status', 'sem_permissao'); end if;
  if p ?| array['exigir_aal2', 'aal2_minutos', 'convite_base']
     and coalesce(public.sessao_segunda_etapa_em() < now() - interval '15 minutes', true) then
    return jsonb_build_object('status', 'precisa_aal2'); end if;
  if p ? 'convite_base' and coalesce(p ->> 'convite_base', '') !~ '^https://([a-z0-9-]+\.)*neurodynamics\.dev/[^\s#?]*$' then
    return jsonb_build_object('status', 'invalido', 'campo', 'convite_base'); end if;
  if coalesce(p ->> 'aal2_minutos', '15') !~ '^\d{1,3}$' or coalesce(p ->> 'aal2_minutos', '15')::integer not between 1 and 720 then
    return jsonb_build_object('status', 'invalido', 'campo', 'aal2_minutos'); end if;
  update seguranca_config set exigir_aal2 = coalesce((p ->> 'exigir_aal2')::boolean, exigir_aal2),
         aal2_minutos = coalesce((p ->> 'aal2_minutos')::integer, aal2_minutos),
         convite_base = coalesce(p ->> 'convite_base', convite_base), atualizado_em = now() returning * into c;
  perform public.registrar_ato('seguranca', 'mudou', case when c.exigir_aal2 then 'Atos críticos pedem a segunda etapa do login'
    else 'Atos críticos não pedem a segunda etapa do login' end, null, null, null, p);
  return jsonb_build_object('status', 'ok', 'exigir_aal2', c.exigir_aal2, 'aal2_minutos', c.aal2_minutos);
end $$;

-- ============================================================
-- 3. OS SISTEMAS: itens_de_acesso ganha dono, níveis e prazo
-- ============================================================
alter table public.itens_de_acesso add column if not exists chave              text;
alter table public.itens_de_acesso add column if not exists tipo               text;
alter table public.itens_de_acesso add column if not exists descricao          text;
alter table public.itens_de_acesso add column if not exists url                text;
alter table public.itens_de_acesso add column if not exists icone              text;
alter table public.itens_de_acesso add column if not exists dono_registro      integer references public.membros(registro) on delete set null;
alter table public.itens_de_acesso add column if not exists dono_grupo_id      integer references public.grupos(id) on delete set null;
alter table public.itens_de_acesso add column if not exists sensibilidade      text not null default 'interno';
alter table public.itens_de_acesso add column if not exists niveis             jsonb not null default '[]'::jsonb;
alter table public.itens_de_acesso add column if not exists prazo_padrao_dias  integer;
alter table public.itens_de_acesso add column if not exists prazo_maximo_dias  integer;
alter table public.itens_de_acesso add column if not exists fluxo_id           uuid;
alter table public.itens_de_acesso add column if not exists provisao           text not null default 'manual';
alter table public.itens_de_acesso add column if not exists provisao_cfg       jsonb not null default '{}'::jsonb;
alter table public.itens_de_acesso add column if not exists instrucoes         text;
alter table public.itens_de_acesso add column if not exists atualizado_em      timestamptz;
-- o repositório aponta para o GitHub, a pasta para o Drive (um nível só)
alter table public.itens_de_acesso add column if not exists pai_id             uuid references public.itens_de_acesso(id) on delete set null;
-- como as pessoas chamam: "touca" acha nebula-firmware
alter table public.itens_de_acesso add column if not exists apelidos           text[] not null default '{}';
create index if not exists itens_de_acesso_pai on public.itens_de_acesso (pai_id) where pai_id is not null;
create unique index if not exists itens_de_acesso_chave on public.itens_de_acesso (chave) where chave is not null;

do $$
begin
  -- "drop + add" deixa rodar de novo com a lista nova
  alter table public.itens_de_acesso drop constraint if exists itens_de_acesso_categoria_check;
  alter table public.itens_de_acesso add constraint itens_de_acesso_categoria_check
    check (categoria in ('sistema', 'local', 'documento', 'grupo'));
  alter table public.itens_de_acesso drop constraint if exists itens_de_acesso_tipo_ck;
  alter table public.itens_de_acesso add constraint itens_de_acesso_tipo_ck
    check (tipo is null or tipo in ('sistema', 'repositorio', 'pasta', 'local', 'documento', 'conta', 'grupo'));
  alter table public.itens_de_acesso drop constraint if exists itens_de_acesso_sens_ck;
  alter table public.itens_de_acesso add constraint itens_de_acesso_sens_ck
    check (sensibilidade in ('aberto', 'interno', 'restrito', 'critico'));
  alter table public.itens_de_acesso drop constraint if exists itens_de_acesso_prov_ck;
  alter table public.itens_de_acesso add constraint itens_de_acesso_prov_ck
    check (provisao in ('manual', 'grupo', 'google', 'github', 'link'));
  alter table public.itens_de_acesso drop constraint if exists itens_de_acesso_prazo_ck;
  alter table public.itens_de_acesso add constraint itens_de_acesso_prazo_ck
    check ((prazo_padrao_dias is null or prazo_padrao_dias between 1 and 3650)
       and (prazo_maximo_dias is null or prazo_maximo_dias between 1 and 3650)
       and (prazo_maximo_dias is null or prazo_padrao_dias is null or prazo_padrao_dias <= prazo_maximo_dias));
  alter table public.itens_de_acesso drop constraint if exists itens_de_acesso_niveis_ck;
  alter table public.itens_de_acesso add constraint itens_de_acesso_niveis_ck check (jsonb_typeof(niveis) = 'array');
end $$;

comment on column public.itens_de_acesso.niveis is
  'Os níveis, do menor para o maior poder: [{chave, nome, descricao}]. A ordem da lista É a hierarquia: '
  'quem decide um pedido só pode baixar para um nível anterior.';
comment on column public.itens_de_acesso.provisao is
  'Como o acesso acontece de verdade. grupo e link: automático. google, github e manual: alguém libera, com os passos de provisao_cfg.passos.';
comment on column public.itens_de_acesso.provisao_cfg is
  'grupo: {"grupo_id": 5, "nivel": "leitura"}. Os outros: {"passos": ["…"], "passos_retirar": ["…"]} e o que a automação precisar '
  '(repositorio, pasta). Todo mundo que entra lê esta coluna: nunca ponha segredo aqui; segredo mora no Cofre.';
comment on column public.itens_de_acesso.instrucoes is
  'O que a pessoa lê depois que o acesso sai: por onde entrar, com que conta. Sem segredo.';

-- Os níveis que cada tipo de sistema tem quando ninguém escreveu outros.
create or replace function public.niveis_padrao(p_tipo text)
returns jsonb language sql immutable parallel safe as $$
  select case p_tipo
    when 'repositorio' then '[{"chave":"leitura","nome":"Ler","descricao":"Ver o código e abrir relatos"},
      {"chave":"escrita","nome":"Escrever","descricao":"Enviar mudanças e abrir revisões"},
      {"chave":"manutencao","nome":"Manter","descricao":"Aprovar mudanças e cuidar das versões"},
      {"chave":"administracao","nome":"Administrar","descricao":"Mudar as regras e quem entra"}]'::jsonb
    when 'pasta' then '[{"chave":"leitura","nome":"Ler","descricao":"Abrir e baixar"},
      {"chave":"comentario","nome":"Comentar","descricao":"Ler e deixar comentários"},
      {"chave":"edicao","nome":"Editar","descricao":"Criar, mudar e apagar arquivos"},
      {"chave":"gestao","nome":"Gerir","descricao":"Editar e escolher quem entra"}]'::jsonb
    when 'documento' then '[{"chave":"leitura","nome":"Ler","descricao":"Abrir o documento"},
      {"chave":"edicao","nome":"Editar","descricao":"Propor e fazer mudanças"}]'::jsonb
    when 'local' then '[{"chave":"acompanhado","nome":"Acompanhado","descricao":"Entrar com alguém que já tem acesso"},
      {"chave":"autonomo","nome":"Sozinho","descricao":"Entrar e trabalhar sem acompanhante"},
      {"chave":"responsavel","nome":"Responsável","descricao":"Abrir, fechar e receber visitas"}]'::jsonb
    when 'conta' then '[{"chave":"uso","nome":"Usar","descricao":"Entrar com a conta da equipe"},
      {"chave":"gestao","nome":"Cuidar","descricao":"Trocar a senha e os dados da conta"}]'::jsonb
    when 'grupo' then '[{"chave":"membro","nome":"Membro"}]'::jsonb
    else '[{"chave":"leitura","nome":"Ver","descricao":"Entrar e consultar"},
      {"chave":"edicao","nome":"Editar","descricao":"Criar e mudar o que é do seu trabalho"},
      {"chave":"administracao","nome":"Administrar","descricao":"Mudar as configurações e quem entra"}]'::jsonb end
$$;

-- A posição de um nível na lista (1 é o menor). Nulo: não existe.
create or replace function public.nivel_ordem(p_niveis jsonb, p_nivel text)
returns integer language sql immutable parallel safe as $$
  select o::integer from jsonb_array_elements(coalesce(p_niveis, '[]'::jsonb)) with ordinality x(n, o) where x.n ->> 'chave' = p_nivel
$$;
create or replace function public.nivel_nome(p_niveis jsonb, p_nivel text)
returns text language plpgsql immutable parallel safe as $$
begin
  return coalesce((select x ->> 'nome' from jsonb_array_elements(coalesce(p_niveis, '[]'::jsonb)) x where x ->> 'chave' = p_nivel), p_nivel);
end $$;

-- "O padrão é vencer": quando ninguém escreveu o prazo do sistema, ele
-- vem da sensibilidade.
create or replace function public.prazo_padrao(p_sensibilidade text)
returns integer language sql immutable parallel safe as $$
  select case p_sensibilidade when 'aberto' then 365 when 'restrito' then 90 when 'critico' then 30 else 180 end
$$;

-- O catálogo antigo grava só nome e categoria (Administração > Catálogo).
-- Este gatilho completa: a chave do endereço, o tipo e os níveis.
create or replace function public.sistema_completar()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_base text; v_ch text; n integer := 1;
begin
  if new.tipo is null then
    new.tipo := case when new.categoria in ('sistema', 'repositorio', 'pasta', 'local', 'documento', 'conta') then new.categoria else 'sistema' end;
  end if;
  if new.categoria is null then new.categoria := case when new.tipo in ('local', 'documento', 'grupo') then new.tipo else 'sistema' end; end if;
  if new.chave is null then
    v_base := coalesce(public.texto_chave(new.nome), 'item'); v_ch := v_base;
    while exists (select 1 from itens_de_acesso where chave = v_ch and id is distinct from new.id) loop
      n := n + 1; v_ch := v_base || '-' || n;
    end loop;
    new.chave := v_ch;
  end if;
  if new.niveis is null or new.niveis = '[]'::jsonb then new.niveis := public.niveis_padrao(new.tipo); end if;
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists sistema_completar on public.itens_de_acesso;
create trigger sistema_completar before insert or update on public.itens_de_acesso
  for each row execute function public.sistema_completar();

-- O catálogo antigo segue gravando nome, categoria, ordem e ativo direto
-- na tabela. Dono, sensibilidade, caminho, níveis e provisão, não: mudar
-- um sistema crítico para aberto por ali pularia as aprovações. NÃO é
-- security definer: current_user diz se a escrita veio direto da API.
create or replace function public.sistema_guardar()
returns trigger language plpgsql set search_path = public as $$
declare v_novo jsonb; v_velho jsonb; k text[] := array['chave', 'dono_registro', 'dono_grupo_id', 'sensibilidade', 'fluxo_id', 'niveis', 'provisao', 'provisao_cfg', 'prazo_padrao_dias', 'prazo_maximo_dias', 'pai_id', 'url', 'instrucoes', 'apelidos'];
begin
  if current_user not in ('anon', 'authenticated') then return case when tg_op = 'DELETE' then old else new end; end if;
  if public.conector_atual() is not null then raise exception using errcode = '42501', message = 'so_no_portal: um conector não muda o catálogo.'; end if;
  if tg_op = 'DELETE' then
    if exists (select 1 from public.acessos_concedidos where item_id = old.id) then raise exception using errcode = '42501', message = 'Este sistema tem histórico de acessos: desative em vez de apagar.'; end if;
    return old; end if;
  select coalesce(jsonb_object_agg(e.key, e.value), '{}') into v_novo from jsonb_each(to_jsonb(new)) e where e.key = any(k);
  if tg_op = 'UPDATE' then select coalesce(jsonb_object_agg(e.key, e.value), '{}') into v_velho from jsonb_each(to_jsonb(old)) e where e.key = any(k);
  else v_velho := '{"chave":null,"dono_registro":null,"dono_grupo_id":null,"sensibilidade":"interno","fluxo_id":null,"niveis":[],"provisao":"manual","provisao_cfg":{},"prazo_padrao_dias":null,"prazo_maximo_dias":null,"pai_id":null,"url":null,"instrucoes":null,"apelidos":[]}'::jsonb; end if;
  if v_novo is distinct from v_velho then raise exception using errcode = '42501', message = 'Responsável, níveis, prazo e fluxo de um sistema só mudam em Acessos.'; end if;
  return new;
end $$;
drop trigger if exists aa_sistema_guardar on public.itens_de_acesso;   -- "aa": antes do que completa a chave e os níveis
create trigger aa_sistema_guardar before insert or update or delete on public.itens_de_acesso for each row execute function public.sistema_guardar();

-- o que já está no catálogo ganha chave, tipo e níveis (um a um: a chave olha as anteriores)
do $$
declare r record;
begin
  for r in select id from itens_de_acesso where chave is null or tipo is null or niveis = '[]'::jsonb order by ordem, nome loop
    update itens_de_acesso set tipo = tipo where id = r.id;
  end loop;
end $$;

-- ============================================================
-- 3b. OS GRUPOS: cada um é um item que se solicita
-- ============================================================
-- aberta: entra na hora; aprovacao: gestor e responsável; fechada: só o responsável inclui.
alter table public.grupos add column if not exists entrada text not null default 'aprovacao';
alter table public.grupos add column if not exists item_id uuid references public.itens_de_acesso(id) on delete set null;
do $$
begin
  alter table public.grupos drop constraint if exists grupos_entrada_ck;
  alter table public.grupos add constraint grupos_entrada_ck check (entrada in ('aberta', 'aprovacao', 'fechada'));
end $$;
comment on column public.grupos.entrada is 'Como se entra no grupo: aberta, aprovacao ou fechada. Grupo com papel no portal sempre pede aprovação. 3.0.0.';

-- A ligação de um grupo com um Grupo do Google ou um time do GitHub, e o
-- que a última leitura viu lá. O que se quer é calculado; aqui fica o que há.
create table if not exists public.grupo_ligacoes (
  id              uuid primary key default gen_random_uuid(),
  grupo_id        integer not null references public.grupos(id) on delete cascade,
  provedor        text not null check (provedor in ('google', 'github')),
  alvo            text not null check (length(alvo) between 1 and 200),
  modo            text not null default 'conferir' check (modo in ('conferir', 'aplicar')),
  estado          text not null default 'nova' check (estado in ('nova', 'em_dia', 'diferente', 'travada', 'erro')),
  codigo          text,
  detalhe         text,
  versao          bigint not null default 1,      -- muda com o grupo: resposta de uma leitura velha não vale
  tentativa       integer not null default 0,
  reservada_ate   timestamptz,
  proxima_em      timestamptz not null default now(),
  liberada_ate    timestamptz,                    -- alguém confirmou a retirada em massa
  sincronizada_em timestamptz,
  criada_por      integer references public.membros(registro) on delete set null,
  criada_em       timestamptz not null default now(),
  unique (grupo_id, provedor)
);
create unique index if not exists grupo_ligacoes_alvo on public.grupo_ligacoes (provedor, lower(alvo));
create table if not exists public.grupo_ligacao_pessoas (
  ligacao_id uuid not null references public.grupo_ligacoes(id) on delete cascade,
  conta      text not null,
  registro   integer references public.membros(registro) on delete set null,
  situacao   text not null check (situacao in ('dentro', 'convite', 'falta', 'sobra', 'estranha', 'alta', 'erro')),
  posta      boolean not null default false,      -- foi o SOMA que incluiu: só estas saem sozinhas
  remover    boolean not null default false,      -- alguém mandou retirar uma conta de fora
  papel      text,
  codigo     text,
  visto_em   timestamptz not null default now(),
  primary key (ligacao_id, conta)
);
create table if not exists public.grupo_ligacao_recursos (
  ligacao_id uuid not null references public.grupo_ligacoes(id) on delete cascade,
  item_id    uuid not null references public.itens_de_acesso(id) on delete cascade,
  nivel      text,
  situacao   text not null check (situacao in ('dentro', 'falta', 'alta', 'erro')),
  referencia text,
  codigo     text,
  visto_em   timestamptz not null default now(),
  primary key (ligacao_id, item_id)
);
alter table public.grupo_ligacoes enable row level security;
alter table public.grupo_ligacao_pessoas enable row level security;
alter table public.grupo_ligacao_recursos enable row level security;
revoke all on public.grupo_ligacoes, public.grupo_ligacao_pessoas, public.grupo_ligacao_recursos from public, anon, authenticated;

-- Mudou quem está num grupo: ele e os de cima se conferem de novo.
create or replace function public.ligacoes_tocar(p_nomes text[])
returns void language sql volatile security definer set search_path = public as $$
  update grupo_ligacoes set versao = versao + 1, proxima_em = now()
   where grupo_id in (select a from grupos g, public.grupo_ancestrais(g.id) a where g.nome = any(coalesce(p_nomes, '{}')))
$$;

-- O item acompanha o grupo: nome, descrição, prefixo e se está ativo.
create or replace function public.grupo_item()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if tg_op = 'DELETE' then
    update itens_de_acesso set ativo = false, nome = nome || ' (excluído em ' || to_char(now(), 'DD/MM/YYYY') || ', ' || left(id::text, 8) || ')', chave = left(chave, 40) || '-' || left(id::text, 8) where id = old.item_id;
    return old;
  end if;
  v_id := new.item_id;
  if v_id is null then select id into v_id from itens_de_acesso where tipo = 'grupo' and provisao_cfg ->> 'grupo_id' = new.id::text limit 1; end if;
  if v_id is null then
    insert into itens_de_acesso (nome, tipo, categoria, chave, provisao, provisao_cfg, prazo_padrao_dias, prazo_maximo_dias)
    values (new.nome, 'grupo', 'grupo', 'grupo-' || lower(new.prefixo), 'grupo', jsonb_build_object('grupo_id', new.id), 365, 730) returning id into v_id;
  end if;
  update itens_de_acesso set nome = new.nome, chave = 'grupo-' || lower(new.prefixo), descricao = to_jsonb(new) ->> 'descricao', icone = 'grupo', ordem = coalesce(new.ordem, 0),
         ativo = coalesce(new.ativo, true), sensibilidade = case when new.entrada = 'aberta' then 'aberto' else 'interno' end where id = v_id;
  if new.item_id is distinct from v_id then update grupos set item_id = v_id where id = new.id; end if;
  if tg_op = 'UPDATE' and (new.pai_id, new.ativo) is distinct from (old.pai_id, old.ativo) then
    update grupo_ligacoes set versao = versao + 1, proxima_em = now()
     where grupo_id in (select public.grupo_ancestrais(new.id) union select public.grupo_ancestrais(old.pai_id)); end if;
  return null;
end $$;
drop trigger if exists grupo_item on public.grupos;
create trigger grupo_item after insert or update of nome, prefixo, descricao, ativo, ordem, entrada, pai_id on public.grupos for each row execute function public.grupo_item();
drop trigger if exists grupo_item_apagado on public.grupos;
create trigger grupo_item_apagado before delete on public.grupos for each row execute function public.grupo_item();
update public.grupos set nome = nome where item_id is null;

-- Quem responde por um grupo: os responsáveis dele e dos grupos de cima.
-- p_perto: só o primeiro nível que tem alguém, que é quem decide.
create or replace function public.grupo_responsaveis(p_grupo integer, p_perto boolean default false)
returns integer[] language sql stable security definer set search_path = public as $$
  with recursive acima(id, pai_id, responsaveis, n) as (
    select g.id, g.pai_id, g.responsaveis, 0 from grupos g where g.id = p_grupo
    union all select g.id, g.pai_id, g.responsaveis, a.n + 1 from grupos g join acima a on g.id = a.pai_id where a.n < 12),
  gente as (select distinct a.n, m.registro from acima a join membros m on m.registro = any(a.responsaveis) and public.membro_na_equipe(m.status))
  select coalesce(array_agg(distinct registro order by registro), '{}') from gente where not p_perto or n = (select min(n) from gente)
$$;
create or replace function public.item_grupo(i public.itens_de_acesso)
returns integer language sql immutable parallel safe as $$ select case when i.tipo = 'grupo' and i.provisao_cfg ->> 'grupo_id' ~ '^\d+$' then (i.provisao_cfg ->> 'grupo_id')::integer end $$;

-- Quem cuida de um sistema: a pessoa dona e quem está no grupo dono. De um
-- grupo, quem responde por ele.
create or replace function public.sistema_donos(p_item uuid)
returns integer[] language plpgsql stable security definer set search_path = public as $$
begin
  return (
  select coalesce((
    select array(select distinct x from unnest(
             coalesce((select array[m.registro] from membros m where m.registro = i.dono_registro and public.membro_na_equipe(m.status)), '{}')
             || public.grupo_ativos(i.dono_grupo_id) || public.grupo_responsaveis(public.item_grupo(i))) x order by x)
      from itens_de_acesso i where i.id = p_item), '{}'));
end $$;
-- O contrário: de quais sistemas a pessoa é dona, ela ou o grupo. A mesma
-- regra de sistema_donos, perguntada uma vez e não sistema por sistema.
create or replace function public.sistemas_da_pessoa(p_reg integer)
returns uuid[] language sql stable security definer set search_path = public as $$
  with eu as materialized (select registro, grupos from membros where registro = p_reg and public.membro_na_equipe(status)),
    meus as materialized (select d.g from (select distinct dono_grupo_id as g from itens_de_acesso where dono_grupo_id is not null) d, eu
                           where eu.grupos && array(select g.nome from grupos g where g.id in (select public.grupo_descendentes(d.g))))
  select coalesce(array_agg(i.id), '{}') from itens_de_acesso i, eu where i.dono_registro = eu.registro or i.dono_grupo_id in (select g from meus)
     or (i.tipo = 'grupo' and eu.registro = any(public.grupo_responsaveis(public.item_grupo(i))))
$$;
-- Quem gere: os donos, mais admin e Depto. de Pessoal.
create or replace function public.sistema_gere(p_item uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.eh_cuidador() or coalesce(public.portal_registro_atual() = any(public.sistema_donos(p_item)), false)
$$;

-- O sistema numa linha de lista, e por inteiro.
create or replace function public.sistema_breve(i public.itens_de_acesso)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  return case when i.id is null then null else jsonb_build_object('id', i.id, 'chave', i.chave, 'nome', i.nome, 'tipo', i.tipo,
    'icone', i.icone, 'sensibilidade', i.sensibilidade, 'niveis', i.niveis, 'provisao', i.provisao, 'url', i.url,
    'pai', (select jsonb_build_object('id', x.id, 'chave', x.chave, 'nome', x.nome) from itens_de_acesso x where x.id = i.pai_id)) end;
end $$;
create or replace function public.sistema_json(i public.itens_de_acesso)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.sistema_breve(i) || jsonb_build_object('categoria', i.categoria, 'descricao', i.descricao, 'apelidos', to_jsonb(i.apelidos),
    'prazo_padrao_dias', coalesce(i.prazo_padrao_dias, least(public.prazo_padrao(i.sensibilidade), i.prazo_maximo_dias)), 'prazo_maximo_dias', i.prazo_maximo_dias,
    'dono', public.pessoa_json(i.dono_registro),
    'dono_grupo', (select jsonb_build_object('id', g.id, 'nome', g.nome) from grupos g where g.id = i.dono_grupo_id),
    'instrucoes', i.instrucoes, 'ativo', coalesce(i.ativo, true),
    'filhos', (select count(*) from itens_de_acesso f where f.pai_id = i.id and coalesce(f.ativo, true)),
    -- o que tem tela própria não se pede pelo formulário comum
    'rota', case when i.chave = 'labbio_biometria' then '#/servicos/biometria'
                 when i.tipo = 'grupo' then (select '#/diretorio/grupos/' || g.prefixo from grupos g where g.id = public.item_grupo(i)) end)
$$;
-- "GitHub, nebula-firmware": o nome que faz sentido fora da lista
create or replace function public.sistema_nome(p_item uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select x.nome || ', ' from itens_de_acesso x where x.id = i.pai_id), '') || i.nome from itens_de_acesso i where i.id = p_item
$$;
-- grupo e link acontecem sozinhos; nos outros, alguém (ou a função de borda) libera e retira
create or replace function public.provisao_automatica(p_provisao text)
returns boolean language sql immutable parallel safe as $$ select coalesce(p_provisao in ('grupo', 'link'), false) $$;
-- O que se faz para liberar e para retirar, uma linha por passo.
create or replace function public.sistema_passos(i public.itens_de_acesso, p_chave text default 'passos')
returns text[] language sql stable set search_path = public as $$
  select case when jsonb_typeof(i.provisao_cfg -> p_chave) = 'array' then
    array(select btrim(x) from jsonb_array_elements_text(i.provisao_cfg -> p_chave) x where btrim(x) <> '') else '{}' end
$$;

-- ============================================================
-- 4. OS FLUXOS DE APROVAÇÃO
-- ============================================================
create table if not exists public.fluxos_aprovacao (
  id            uuid primary key default gen_random_uuid(),
  chave         text unique,        -- só os que o sistema precisa achar sozinho
  nome          text not null,
  descricao     text,
  etapas        jsonb not null default '[]'::jsonb check (jsonb_typeof(etapas) = 'array'),
  versao        integer not null default 1,
  ativo         boolean not null default true,
  criado_por    integer,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.fluxos_aprovacao is
  'O caminho de um pedido: [{chave, nome, quem:{tipo,valor}, regra, sla_horas, se}]. O pedido guarda uma foto '
  'da versão em que foi enviado: mudar o fluxo não muda o que já está andando. '
  'se: {sensibilidade:[…], nivel:[…], dias_acima:n}; a etapa entra quando todas as condições valem.';

-- O que está errado nas etapas de um fluxo, em português; nulo: nada.
create or replace function public.fluxo_problema(p_etapas jsonb)
returns text language plpgsql stable security definer set search_path = public as $$
declare e jsonb; v_tipo text; v_valor text; v_chaves text[] := '{}'; k text;
begin
  if jsonb_typeof(p_etapas) is distinct from 'array' then return 'As etapas precisam ser uma lista.'; end if;
  if jsonb_array_length(p_etapas) > 6 then return 'Um fluxo tem no máximo 6 etapas.'; end if;
  for e in select * from jsonb_array_elements(p_etapas) loop
    if coalesce(btrim(e ->> 'nome'), '') = '' then return 'Toda etapa precisa de um nome.'; end if;
    if coalesce(e ->> 'chave', '') !~ '^[a-z0-9_-]{1,40}$' then return 'A chave da etapa "' || (e ->> 'nome') || '" não vale.'; end if;
    if e ->> 'chave' = any(v_chaves) then return 'Duas etapas com a mesma chave: ' || (e ->> 'chave') || '.'; end if;
    v_chaves := v_chaves || (e ->> 'chave');
    v_tipo := e -> 'quem' ->> 'tipo'; v_valor := e -> 'quem' ->> 'valor';
    if v_tipo is null or v_tipo not in ('gestor', 'dono', 'papel', 'grupo', 'pessoa') then
      return 'Diga quem decide na etapa "' || (e ->> 'nome') || '".'; end if;
    if v_tipo = 'papel' and coalesce(v_valor, '') not in ('admin', 'pessoal', 'lideranca', 'selecao') then
      return 'O papel da etapa "' || (e ->> 'nome') || '" não existe.'; end if;
    if v_tipo = 'grupo' and not exists (select 1 from grupos where id::text = v_valor) then
      return 'O grupo da etapa "' || (e ->> 'nome') || '" não existe.'; end if;
    if v_tipo = 'pessoa' and not exists (select 1 from membros where registro::text = v_valor) then
      return 'A pessoa da etapa "' || (e ->> 'nome') || '" não existe.'; end if;
    if coalesce(e ->> 'regra', 'um') not in ('um', 'todos') then return 'A regra da etapa é "um" ou "todos".'; end if;
    if coalesce(e ->> 'sla_horas', '48') !~ '^\d{1,3}$' or coalesce(e ->> 'sla_horas', '48')::integer not between 1 and 720 then
      return 'O prazo da etapa "' || (e ->> 'nome') || '" fica entre 1 e 720 horas.'; end if;
    if e ? 'se' and jsonb_typeof(e -> 'se') not in ('object', 'null') then return 'A condição da etapa não vale.'; end if;
    if jsonb_typeof(e -> 'se') = 'object' then
      for k in select jsonb_object_keys(e -> 'se') loop
        if k not in ('sensibilidade', 'nivel', 'dias_acima') then return 'Condição desconhecida: ' || k || '.'; end if;
        if k in ('sensibilidade', 'nivel') and jsonb_typeof(e -> 'se' -> k) <> 'array' then return 'A condição "' || k || '" é uma lista.'; end if;
        if k = 'dias_acima' and jsonb_typeof(e -> 'se' -> k) <> 'number' then return 'A condição "dias_acima" é um número.'; end if;
      end loop;
    end if;
  end loop;
  return null;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'itens_de_acesso_fluxo_fk') then
    alter table public.itens_de_acesso add constraint itens_de_acesso_fluxo_fk
      foreign key (fluxo_id) references public.fluxos_aprovacao(id) on delete set null;
  end if;
end $$;

-- ============================================================
-- 5. OS SERVIÇOS: o que se pode pedir
-- ============================================================
create table if not exists public.servicos_catalogo (
  chave              text primary key check (chave ~ '^[a-z0-9_-]{2,40}$'),
  nome               text not null,
  grupo              text not null default 'Outros',
  resumo             text,
  -- o tipo da solicitação de sempre (portal_solicitacoes.tipo): é o que
  -- as telas antigas sabem mostrar
  tipo               text not null default 'outro' check (tipo in ('acesso', 'afastamento', 'desligamento', 'reuniao_1_1', 'outro')),
  campos             jsonb not null default '[]'::jsonb check (jsonb_typeof(campos) = 'array'),
  fluxo_id           uuid references public.fluxos_aprovacao(id) on delete set null,
  prazo_tipico_horas integer not null default 48,
  -- o que alguém faz depois da aprovação; vazio: aprovou, está pronto
  tarefas            jsonb not null default '[]'::jsonb check (jsonb_typeof(tarefas) = 'array'),
  quem_pede          text not null default 'todos' check (quem_pede in ('todos', 'lideres', 'pessoal')),
  icone              text,
  ordem              integer not null default 100,
  ativo              boolean not null default true,
  rota               text,
  atualizado_em      timestamptz not null default now()
);
comment on table public.servicos_catalogo is
  'O que se pode pedir em #/pedidos. rota: o serviço é uma tela própria (declaração, evento, biometria…) e não passa por pedido_abrir. '
  'campos: [{chave, nome, tipo, obrigatorio, minimo, opcoes, ajuda}]; tipo: texto, paragrafo, data, numero, escolha, pessoa, email, sim_nao.';

-- quem lidera: gestor de alguém, liderança, admin ou Pessoal
create or replace function public.eh_lider()
returns boolean language sql stable security definer set search_path = public as $$
  select public.eh_cuidador() or public.tenho_papel('lideranca')
      or exists (select 1 from membros where gestor_registro = public.portal_registro_atual() and public.membro_na_equipe(status))
$$;
create or replace function public.servico_posso_pedir(s public.servicos_catalogo)
returns boolean language sql stable security definer set search_path = public as $$
  select s.ativo and case s.quem_pede when 'pessoal' then public.eh_cuidador() when 'lideres' then public.eh_lider() else true end
$$;

-- ------------------------------------------------------------
-- 5a. As telas de configuração (admin e Depto. de Pessoal)
-- ------------------------------------------------------------
create or replace function public.fluxos_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  -- o caminho de um pedido não é segredo: todo mundo vê, só quem cuida muda
  return jsonb_build_object('status', 'ok', 'pode_editar', public.eh_cuidador() and public.ato_humano(), 'fluxos', coalesce((
    select jsonb_agg(jsonb_build_object('id', f.id, 'chave', f.chave, 'nome', f.nome, 'descricao', f.descricao, 'etapas', f.etapas,
             'versao', f.versao, 'ativo', f.ativo, 'atualizado_em', f.atualizado_em,
             'sistemas', (select count(*) from itens_de_acesso i where i.fluxo_id = f.id and coalesce(i.ativo, true)),
             'servicos', (select count(*) from servicos_catalogo s where s.fluxo_id = f.id and s.ativo),
             'em_andamento', (select count(*) from portal_solicitacoes p where p.fluxo ->> 'id' = f.id::text and p.status in ('aberta', 'em_analise')))
             order by f.ativo desc, f.nome) from fluxos_aprovacao f), '[]'::jsonb));
end $$;

create or replace function public.fluxo_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(true, true); v_id uuid := nullif(p ->> 'id', '')::uuid;
  f fluxos_aprovacao; v_nome text := nullif(btrim(p ->> 'nome'), ''); v_erro text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if v_id is not null then
    select * into f from fluxos_aprovacao where id = v_id for update;
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  end if;
  if coalesce(v_nome, f.nome) is null then return jsonb_build_object('status', 'invalido', 'campo', 'nome'); end if;
  if p ? 'etapas' or v_id is null then
    v_erro := public.fluxo_problema(p -> 'etapas');
    if v_erro is not null then return jsonb_build_object('status', 'invalido', 'campo', 'etapas', 'motivo', v_erro); end if;
  end if;
  -- o fluxo que alguém usa não some: o pedido novo ficaria sem caminho
  if v_id is not null and (p ->> 'ativo')::boolean is false
     and (f.chave is not null or exists (select 1 from itens_de_acesso where fluxo_id = v_id)
          or exists (select 1 from servicos_catalogo where fluxo_id = v_id and ativo)) then
    return jsonb_build_object('status', 'em_uso'); end if;
  if v_id is null then
    insert into fluxos_aprovacao (nome, descricao, etapas, criado_por)
    values (v_nome, nullif(btrim(p ->> 'descricao'), ''), p -> 'etapas', public.portal_registro_atual()) returning * into f;
  else
    update fluxos_aprovacao set nome = coalesce(v_nome, nome),
           descricao = case when p ? 'descricao' then nullif(btrim(p ->> 'descricao'), '') else descricao end,
           versao = versao + case when p ? 'etapas' and p -> 'etapas' is distinct from etapas then 1 else 0 end,
           etapas = coalesce(p -> 'etapas', etapas), ativo = coalesce((p ->> 'ativo')::boolean, ativo), atualizado_em = now()
     where id = v_id returning * into f;
  end if;
  perform public.registrar_ato('fluxo', case when v_id is null then 'criou' else 'mudou' end,
    'Fluxo "' || f.nome || '", versão ' || f.versao, null, null, null, jsonb_build_object('fluxo_id', f.id, 'versao', f.versao, 'etapas', f.etapas));
  return jsonb_build_object('status', 'ok', 'id', f.id, 'versao', f.versao);
end $$;

create or replace function public.servico_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(true, true); v_ch text := nullif(btrim(p ->> 'chave'), ''); s servicos_catalogo; novo boolean; c jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if v_ch is null then v_ch := public.texto_chave(p ->> 'nome'); end if;
  if v_ch is null or v_ch !~ '^[a-z0-9_-]{2,40}$' then return jsonb_build_object('status', 'invalido', 'campo', 'chave'); end if;
  select * into s from servicos_catalogo where chave = v_ch for update;
  novo := not found;
  if novo and nullif(btrim(p ->> 'nome'), '') is null then return jsonb_build_object('status', 'invalido', 'campo', 'nome'); end if;
  if nullif(p ->> 'fluxo_id', '') is not null and not exists (select 1 from fluxos_aprovacao where id = (p ->> 'fluxo_id')::uuid and ativo) then
    return jsonb_build_object('status', 'invalido', 'campo', 'fluxo_id'); end if;
  if p ? 'campos' then
    if jsonb_typeof(p -> 'campos') <> 'array' then return jsonb_build_object('status', 'invalido', 'campo', 'campos'); end if;
    for c in select * from jsonb_array_elements(p -> 'campos') loop
      if coalesce(c ->> 'chave', '') !~ '^[a-z0-9_]{1,40}$' or coalesce(btrim(c ->> 'nome'), '') = ''
         or coalesce(c ->> 'tipo', 'texto') not in ('texto', 'paragrafo', 'data', 'numero', 'escolha', 'pessoa', 'email', 'sim_nao') then
        return jsonb_build_object('status', 'invalido', 'campo', 'campos', 'qual', c ->> 'chave'); end if;
    end loop;
  end if;
  if p ? 'tarefas' and jsonb_typeof(p -> 'tarefas') <> 'array' then return jsonb_build_object('status', 'invalido', 'campo', 'tarefas'); end if;
  if novo then insert into servicos_catalogo (chave, nome) values (v_ch, btrim(p ->> 'nome')); end if;
  update servicos_catalogo set
    nome = coalesce(nullif(btrim(p ->> 'nome'), ''), nome),
    grupo = coalesce(nullif(btrim(p ->> 'grupo'), ''), grupo),
    resumo = case when p ? 'resumo' then nullif(btrim(p ->> 'resumo'), '') else resumo end,
    campos = coalesce(p -> 'campos', campos), tarefas = coalesce(p -> 'tarefas', tarefas),
    fluxo_id = case when p ? 'fluxo_id' then nullif(p ->> 'fluxo_id', '')::uuid else fluxo_id end,
    prazo_tipico_horas = coalesce(nullif(p ->> 'prazo_tipico_horas', '')::integer, prazo_tipico_horas),
    quem_pede = case when p ->> 'quem_pede' in ('todos', 'lideres', 'pessoal') then p ->> 'quem_pede' else quem_pede end,
    icone = case when p ? 'icone' then nullif(p ->> 'icone', '') else icone end,
    ordem = coalesce(nullif(p ->> 'ordem', '')::integer, ordem),
    ativo = coalesce((p ->> 'ativo')::boolean, ativo), atualizado_em = now()
   where chave = v_ch returning * into s;
  perform public.registrar_ato('servico', case when novo then 'criou' else 'mudou' end, 'Serviço "' || s.nome || '"', null, null, null, p);
  return jsonb_build_object('status', 'ok', 'chave', s.chave);
end $$;

-- O dono cuida do que as pessoas leem e dos níveis. Dono, fluxo,
-- sensibilidade, prazo e provisão são de quem cuida (admin e Pessoal):
-- senão o dono de um sistema crítico tirava a segunda aprovação dele.
create or replace function public.sistema_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_b text := public.acesso_barrado(true, true); v_id uuid := nullif(p ->> 'id', '')::uuid; i itens_de_acesso; novo boolean := false;
  v_cuida boolean; n jsonb; v_chaves text[] := '{}'; v_cfg jsonb; v_donos integer[]; v_sens text; v_grupo integer; v_pai uuid; v_apelidos text[]; k text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  if v_id is null and nullif(p ->> 'chave', '') is not null then select id into v_id from itens_de_acesso where chave = p ->> 'chave'; end if;
  if v_id is null then
    if not v_cuida then return jsonb_build_object('status', 'sem_permissao'); end if;
    if nullif(btrim(p ->> 'nome'), '') is null then return jsonb_build_object('status', 'invalido', 'campo', 'nome'); end if;
    novo := true;
  else
    select * into i from itens_de_acesso where id = v_id for update;
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
    if not public.sistema_gere(v_id) then return jsonb_build_object('status', 'sem_permissao'); end if;
    if i.tipo = 'grupo' then return jsonb_build_object('status', 'tela_propria', 'rota', '#/diretorio/grupos'); end if;
    if not v_cuida and p ?| array['tipo', 'dono_registro', 'dono_grupo_id', 'sensibilidade', 'fluxo_id', 'provisao', 'provisao_cfg',
                                  'provisao_grupo_id', 'prazo_padrao_dias', 'prazo_maximo_dias', 'ativo', 'nome', 'pai_id'] then
      return jsonb_build_object('status', 'sem_permissao', 'motivo', 'Responsável, prazo, sensibilidade e fluxo são do Depto. de Pessoal.'); end if;
  end if;
  if p ? 'niveis' then
    if jsonb_typeof(p -> 'niveis') <> 'array' or jsonb_array_length(p -> 'niveis') not between 1 and 8 then
      return jsonb_build_object('status', 'invalido', 'campo', 'niveis'); end if;
    for n in select * from jsonb_array_elements(p -> 'niveis') loop
      if coalesce(n ->> 'chave', '') !~ '^[a-z0-9_-]{1,40}$' or coalesce(btrim(n ->> 'nome'), '') = '' or n ->> 'chave' = any(v_chaves) then
        return jsonb_build_object('status', 'invalido', 'campo', 'niveis', 'qual', n ->> 'chave'); end if;
      v_chaves := v_chaves || (n ->> 'chave');
    end loop;
    -- nível em uso não some: o acesso de alguém ficaria sem nome
    if v_id is not null and exists (select 1 from acessos_concedidos a where a.item_id = v_id and a.situacao in ('preparando', 'ativo', 'suspenso')
                                      and a.nivel is not null and not a.nivel = any(v_chaves)) then
      return jsonb_build_object('status', 'em_uso', 'campo', 'niveis'); end if;
  end if;
  if nullif(p ->> 'tipo', '') is not null and p ->> 'tipo' not in ('sistema', 'repositorio', 'pasta', 'local', 'documento', 'conta') then
    return jsonb_build_object('status', 'invalido', 'campo', 'tipo'); end if;
  if nullif(p ->> 'sensibilidade', '') is not null and p ->> 'sensibilidade' not in ('aberto', 'interno', 'restrito', 'critico') then
    return jsonb_build_object('status', 'invalido', 'campo', 'sensibilidade'); end if;
  if nullif(p ->> 'provisao', '') is not null and p ->> 'provisao' not in ('manual', 'grupo', 'google', 'github', 'link') then
    return jsonb_build_object('status', 'invalido', 'campo', 'provisao'); end if;
  if nullif(btrim(p ->> 'url'), '') is not null and btrim(p ->> 'url') !~* '^https?://[^\s]+$' then
    return jsonb_build_object('status', 'invalido', 'campo', 'url'); end if;
  v_cfg := coalesce(p -> 'provisao_cfg', i.provisao_cfg, '{}'::jsonb);
  foreach k in array array['tarefas', 'tarefas_retirar'] loop
    continue when not p ? k;
    if jsonb_typeof(p -> k) <> 'array' or jsonb_array_length(p -> k) > 12 then return jsonb_build_object('status', 'invalido', 'campo', k); end if;
    v_cfg := v_cfg || jsonb_build_object(case k when 'tarefas' then 'passos' else 'passos_retirar' end, p -> k);
  end loop;
  if p ? 'provisao_grupo_id' then v_cfg := (v_cfg - 'grupo_id') || case when nullif(p ->> 'provisao_grupo_id', '') is null then '{}'::jsonb else jsonb_build_object('grupo_id', p ->> 'provisao_grupo_id') end; end if;
  if coalesce(nullif(p ->> 'provisao', ''), i.provisao, 'manual') = 'grupo'
     and not exists (select 1 from grupos where id::text = v_cfg ->> 'grupo_id') then
    return jsonb_build_object('status', 'invalido', 'campo', 'provisao_grupo_id', 'motivo', 'Escolha o grupo que dá este acesso.'); end if;
  if nullif(p ->> 'dono_registro', '') is not null and not exists (select 1 from membros where registro = (p ->> 'dono_registro')::integer
       and public.membro_na_equipe(status)) then return jsonb_build_object('status', 'invalido', 'campo', 'dono_registro'); end if;
  if nullif(p ->> 'dono_grupo_id', '') is not null and not exists (select 1 from grupos where id = (p ->> 'dono_grupo_id')::integer) then
    return jsonb_build_object('status', 'invalido', 'campo', 'dono_grupo_id'); end if;
  if nullif(p ->> 'fluxo_id', '') is not null and not exists (select 1 from fluxos_aprovacao where id = (p ->> 'fluxo_id')::uuid and ativo) then
    return jsonb_build_object('status', 'invalido', 'campo', 'fluxo_id'); end if;
  -- restrito e crítico têm um grupo por trás da pessoa: quando ela sai, alguém continua respondendo
  v_sens := coalesce(nullif(p ->> 'sensibilidade', ''), i.sensibilidade, 'interno');
  v_grupo := case when p ? 'dono_grupo_id' then nullif(p ->> 'dono_grupo_id', '')::integer else i.dono_grupo_id end;
  if v_cuida and v_sens in ('restrito', 'critico') and v_grupo is null then
    return jsonb_build_object('status', 'invalido', 'campo', 'dono_grupo_id', 'motivo', 'Sistema restrito ou crítico precisa também de um grupo responsável.'); end if;
  if nullif(p ->> 'pai_id', '') is not null then
    select id into v_pai from itens_de_acesso where id::text = p ->> 'pai_id' or chave = p ->> 'pai_id';
    if v_pai is null or v_pai = v_id or exists (select 1 from itens_de_acesso where id = v_pai and pai_id is not null)
       or exists (select 1 from itens_de_acesso where pai_id = v_id) then
      return jsonb_build_object('status', 'invalido', 'campo', 'pai_id', 'motivo', 'Um sistema fica dentro de outro num nível só.'); end if;
  end if;
  if p ? 'apelidos' then
    if jsonb_typeof(p -> 'apelidos') <> 'array' then return jsonb_build_object('status', 'invalido', 'campo', 'apelidos'); end if;
    v_apelidos := array(select distinct lower(btrim(x)) from jsonb_array_elements_text(p -> 'apelidos') x where btrim(x) <> '' limit 20);
  end if;
  if (p ->> 'ativo')::boolean is false and v_id is not null
     and exists (select 1 from acessos_concedidos where item_id = v_id and situacao in ('preparando', 'ativo', 'suspenso', 'retirando')) then
    return jsonb_build_object('status', 'em_uso', 'campo', 'ativo'); end if;
  if coalesce(case when p ? 'prazo_padrao_dias' then nullif(p ->> 'prazo_padrao_dias', '')::integer else i.prazo_padrao_dias end, 1)
     > coalesce(case when p ? 'prazo_maximo_dias' then nullif(p ->> 'prazo_maximo_dias', '')::integer else i.prazo_maximo_dias end, 3650) then
    return jsonb_build_object('status', 'invalido', 'campo', 'prazo_maximo_dias'); end if;

  if novo then
    insert into itens_de_acesso (nome, tipo, chave) values (btrim(p ->> 'nome'), coalesce(nullif(p ->> 'tipo', ''), 'sistema'),
      public.texto_chave(p ->> 'chave')) returning * into i;
    v_id := i.id;
  end if;
  v_donos := public.sistema_donos(v_id);
  update itens_de_acesso set
    nome = coalesce(nullif(btrim(p ->> 'nome'), ''), nome),
    tipo = coalesce(nullif(p ->> 'tipo', ''), tipo),
    descricao = case when p ? 'descricao' then nullif(btrim(p ->> 'descricao'), '') else descricao end,
    url = case when p ? 'url' then nullif(btrim(p ->> 'url'), '') else url end,
    icone = case when p ? 'icone' then nullif(p ->> 'icone', '') else icone end,
    instrucoes = case when p ? 'instrucoes' then nullif(btrim(p ->> 'instrucoes'), '') else instrucoes end,
    niveis = coalesce(p -> 'niveis', niveis),
    dono_registro = case when p ? 'dono_registro' then nullif(p ->> 'dono_registro', '')::integer else dono_registro end,
    dono_grupo_id = case when p ? 'dono_grupo_id' then nullif(p ->> 'dono_grupo_id', '')::integer else dono_grupo_id end,
    sensibilidade = coalesce(nullif(p ->> 'sensibilidade', ''), sensibilidade),
    fluxo_id = case when p ? 'fluxo_id' then nullif(p ->> 'fluxo_id', '')::uuid else fluxo_id end,
    provisao = coalesce(nullif(p ->> 'provisao', ''), provisao),
    provisao_cfg = v_cfg,
    prazo_padrao_dias = case when p ? 'prazo_padrao_dias' then nullif(p ->> 'prazo_padrao_dias', '')::integer else prazo_padrao_dias end,
    prazo_maximo_dias = case when p ? 'prazo_maximo_dias' then nullif(p ->> 'prazo_maximo_dias', '')::integer else prazo_maximo_dias end,
    pai_id = case when p ? 'pai_id' then v_pai else pai_id end,
    apelidos = coalesce(v_apelidos, apelidos),
    ativo = coalesce((p ->> 'ativo')::boolean, ativo)
   where id = v_id returning * into i;
  perform public.registrar_ato('sistema', case when novo then 'criou' else 'mudou' end, i.nome, null, i.id, null, p - 'id');
  -- trocou o dono: o que está aberto passa para quem cuida agora
  if not novo and v_donos is distinct from public.sistema_donos(v_id) then
    perform public.pedidos_reatribuir(v_id, null);
  end if;
  return jsonb_build_object('status', 'ok', 'id', i.id, 'chave', i.chave);
end $$;

-- ============================================================
-- 6. PERMISSÕES
-- ============================================================
do $$ declare t text; begin
  foreach t in array array['registro_eventos', 'fluxos_aprovacao', 'servicos_catalogo', 'seguranca_config'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
-- os serviços ativos são lista pública da equipe; fluxos, registro e configuração, só pelas funções
grant select on public.servicos_catalogo to authenticated;
drop policy if exists servicos_ler on public.servicos_catalogo;
create policy servicos_ler on public.servicos_catalogo for select to authenticated
  using ((ativo and public.portal_registro_atual() is not null) or public.eh_cuidador());

do $$
declare f text;
begin
  -- as peças: só as outras funções chamam
  foreach f in array array['pessoa_json(integer)', 'pessoas_json(integer[])', 'membro_nome(integer)', 'grupo_ativos(integer)',
    'papel_ativos(text)', 'so_acrescentar()', 'sistema_guardar()', 'registrar_ato(text,text,text,integer,uuid,uuid,jsonb)', 'sistema_completar()',
    'sistema_donos(uuid)', 'grupo_responsaveis(integer,boolean)', 'item_grupo(public.itens_de_acesso)', 'ligacoes_tocar(text[])', 'grupo_item()', 'sistemas_da_pessoa(integer)', 'sistema_gere(uuid)', 'sistema_json(public.itens_de_acesso)', 'sistema_breve(public.itens_de_acesso)', 'sistema_nome(uuid)',
    'sistema_passos(public.itens_de_acesso,text)',
    'fluxo_problema(jsonb)', 'servico_posso_pedir(public.servicos_catalogo)', 'acesso_barrado(boolean,boolean)',
    'sessao_segunda_etapa_em()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  -- as que a tela e as políticas usam
  foreach f in array array['ato_humano()', 'eh_cuidador()', 'eh_lider()', 'texto_norm(text)', 'texto_chave(text)',
    'membro_na_equipe(text)', 'niveis_padrao(text)', 'nivel_ordem(jsonb,text)', 'nivel_nome(jsonb,text)', 'horas_uteis(timestamptz,integer)',
    'vence_no_dia(integer,boolean)', 'provisao_automatica(text)', 'prazo_padrao(text)', 'sessao_nivel_ok(integer)', 'seguranca_salvar(jsonb)',
    'fluxos_lista()', 'fluxo_salvar(jsonb)', 'servico_salvar(jsonb)', 'sistema_salvar(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values
  ('3.0.0_1_sistemas_e_fluxos', 'SOMA 3.0.0: o catálogo de acessos com dono, níveis, sensibilidade, prazo e provisão; os fluxos de aprovação; os serviços; o registro só de acrescentar; e as portas (ato humano e segunda etapa do login)')
on conflict (id) do nothing;

-- CONFERIR: o catálogo com chave, tipo e níveis; nenhuma linha sem chave
select count(*) as "itens no catálogo", count(*) filter (where chave is null or tipo is null) as "sem chave ou tipo (deve ser 0)",
       count(*) filter (where dono_registro is null and dono_grupo_id is null) as "ainda sem dono"
  from public.itens_de_acesso where coalesce(ativo, true);
