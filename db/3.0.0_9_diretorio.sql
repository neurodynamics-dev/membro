-- ============================================================
-- SOMA 3.0.0 (9): O DIRETÓRIO ATIVO
--
-- Pessoa entra em grupo; grupo recebe recurso; o recurso é aplicado no
-- Google e no GitHub. As partes 1 a 7 já fizeram do grupo um item que se
-- solicita. Aqui ficam:
--
--   1. QUEM INCLUI. A regra de sempre, com duas travas novas: grupo que dá
--      papel no portal só o Depto. de Pessoal inclui direto, e ninguém se
--      inclui sozinho.
--   2. A PARTICIPAÇÃO QUE JÁ EXISTE ganha linha, com a data que o
--      histórico de ocorrências guardou.
--   3. O QUE A TELA LÊ E MUDA: meus grupos, um grupo, recursos, conexões.
--   4. A SINCRONIZAÇÃO: a função de borda recebe o que deve ser, corrige a
--      diferença e responde o que viu. Só a chave de serviço chama.
--
-- O contrato está em _3.0/DIRETORIO.md. Pré-requisito: partes 1 a 7.
-- Idempotente. A volta: excluir as ligações (nada é retirado no provedor)
-- e deixar os itens de grupo inativos; membros.grupos nunca deixou de ser
-- a verdade do portal.
-- ============================================================
set check_function_bodies = off;

-- ============================================================
-- 1. QUEM INCLUI
-- ============================================================
create or replace function public.grupo_membros_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_g integer := nullif(p ->> 'grupo_id', '')::integer; v_nome text; v_quem text; v_add integer[]; v_rem integer[]; v_na integer := 0; v_nr integer := 0; v_reg integer := public.portal_registro_atual();
begin
  select nome into v_nome from grupos where id = v_g;
  if v_nome is null then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if not public.posso_gerir_grupo(v_g) then return jsonb_build_object('status', 'sem_permissao'); end if;
  v_add := array(select distinct x::integer from jsonb_array_elements_text(case when jsonb_typeof(p -> 'adicionar') = 'array' then p -> 'adicionar' else '[]'::jsonb end) x where x ~ '^\d{1,9}$');
  v_rem := array(select distinct x::integer from jsonb_array_elements_text(case when jsonb_typeof(p -> 'remover') = 'array' then p -> 'remover' else '[]'::jsonb end) x where x ~ '^\d{1,9}$');
  if v_add <> '{}' and not public.eh_cuidador() then
    if public.grupo_da_papel(v_g) then return jsonb_build_object('status', 'usar_fluxo', 'motivo', 'Este grupo dá papel no portal. A inclusão passa pelo Depto. de Pessoal.'); end if;
    if v_reg = any(v_add) then return jsonb_build_object('status', 'proprio_pedido', 'motivo', 'A própria inclusão é decidida por outra pessoa.'); end if;
  end if;
  -- o nome de quem mexeu, como a ficha já grava em "responsavel"
  v_quem := coalesce(public.membro_nome(v_reg), nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email', 'Portal');
  with feitos as (update membros set grupos = array_append(coalesce(grupos, '{}'), v_nome) where registro = any(v_add) and not coalesce(grupos, '{}') @> array[v_nome] returning registro),
       oc as (insert into ocorrencias (registro, tipo, descricao, data, responsavel) select registro, 'Adição a grupo', v_nome, current_date, v_quem from feitos returning 1)
  select count(*) into v_na from oc;
  with feitos as (update membros set grupos = array_remove(grupos, v_nome) where registro = any(v_rem) and coalesce(grupos, '{}') @> array[v_nome] returning registro),
       oc as (insert into ocorrencias (registro, tipo, descricao, data, responsavel) select registro, 'Remoção de grupo', v_nome, current_date, v_quem from feitos returning 1)
  select count(*) into v_nr from oc;
  return jsonb_build_object('status', 'ok', 'adicionados', v_na, 'removidos', v_nr);
end $$;

-- Incluir com prazo e motivo. Sem prazo, a pessoa fica até alguém retirar.
create or replace function public.grupo_incluir(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_reg integer := public.portal_registro_atual(); g grupos; i itens_de_acesso; r jsonb; s record; v_dias integer := nullif(p ->> 'dias', '')::integer;
  v_regs integer[] := public.lista_int(p -> 'registros'); v_novos integer[]; v_motivo text := nullif(left(btrim(p ->> 'motivo'), 1000), ''); v_max integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into g from grupos where id::text = p ->> 'grupo_id' and ativo;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  select * into i from itens_de_acesso where id = g.item_id;
  v_max := coalesce(i.prazo_maximo_dias, 3650);
  if v_dias is not null and v_dias not between 1 and v_max then return jsonb_build_object('status', 'invalido', 'campo', 'dias', 'motivo', format('Prazo de 1 a %s dias.', v_max)); end if;
  v_novos := array(select m.registro from membros m where m.registro = any(v_regs) and public.membro_na_equipe(m.status) and not coalesce(m.grupos, '{}') @> array[g.nome]);
  if v_novos = '{}' then return jsonb_build_object('status', 'invalido', 'campo', 'registros', 'motivo', 'Escolha quem ainda não está no grupo.'); end if;
  r := public.grupo_membros_salvar(jsonb_build_object('grupo_id', g.id, 'adicionar', to_jsonb(v_novos)));
  if r ->> 'status' <> 'ok' then return r; end if;
  if v_dias is not null then
    update acessos_concedidos set dias = v_dias, vence_em = public.vence_no_dia(v_dias) where item_id = g.item_id and registro = any(v_novos) and situacao = 'ativo'; end if;
  -- quem já esperava uma resposta não precisa mais dela
  for s in select id from portal_solicitacoes where item_id = g.item_id and coalesce(para_registro, registro) = any(v_novos) and servico = 'grupo' and status in ('aberta', 'em_analise') loop
    perform public.pedido_desfazer(s.id, 'Inclusão feita direto no grupo.'); end loop;
  if v_motivo is not null then
    perform public.registrar_ato('grupo', 'incluiu', format('%s em %s: %s', (select string_agg(nome, ', ' order by nome) from membros where registro = any(v_novos)), g.nome, v_motivo), null, g.item_id, null, jsonb_build_object('grupo_id', g.id, 'registros', to_jsonb(v_novos))); end if;
  perform public.notificar(array_remove(v_novos, v_reg), 'pessoal_acesso', 'Inclusão no grupo ' || g.nome, coalesce(v_motivo, case when v_dias is not null then 'Até ' || public.data_por_extenso(public.vence_no_dia(v_dias)) || '.' end), '#/diretorio/grupos/' || g.prefixo);
  return jsonb_build_object('status', 'ok', 'incluidos', cardinality(v_novos));
end $$;

-- Como se entra e por quanto tempo. O responsável decide; em grupo com
-- papel no portal, só o Depto. de Pessoal, e nunca entrada livre.
create or replace function public.grupo_politica_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); g grupos; i itens_de_acesso; v_ent text; v_pad integer; v_max integer; v_papel boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into g from grupos where id::text = p ->> 'grupo_id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  v_papel := public.grupo_da_papel(g.id);
  if not public.posso_gerir_grupo(g.id) or (v_papel and not public.eh_cuidador()) then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into i from itens_de_acesso where id = g.item_id;
  v_ent := coalesce(nullif(p ->> 'entrada', ''), g.entrada);
  if v_ent not in ('aberta', 'aprovacao', 'fechada') then return jsonb_build_object('status', 'invalido', 'campo', 'entrada'); end if;
  if v_papel and v_ent = 'aberta' then return jsonb_build_object('status', 'invalido', 'campo', 'entrada', 'motivo', 'Grupo com papel no portal exige aprovação.'); end if;
  v_max := coalesce(nullif(p ->> 'prazo_maximo_dias', '')::integer, i.prazo_maximo_dias, 730); v_pad := coalesce(nullif(p ->> 'prazo_padrao_dias', '')::integer, least(i.prazo_padrao_dias, v_max), 365);
  if v_max not between 1 and 3650 then return jsonb_build_object('status', 'invalido', 'campo', 'prazo_maximo_dias'); end if;
  if v_pad not between 1 and v_max then return jsonb_build_object('status', 'invalido', 'campo', 'prazo_padrao_dias', 'motivo', 'O prazo sugerido não passa do máximo.'); end if;
  update grupos set entrada = v_ent where id = g.id;
  update itens_de_acesso set prazo_padrao_dias = v_pad, prazo_maximo_dias = v_max where id = g.item_id;
  perform public.registrar_ato('grupo', 'mudou', format('Entrada em %s: %s, %s dias', g.nome, case v_ent when 'aberta' then 'imediata' when 'fechada' then 'só pelo responsável' else 'com aprovação' end, v_pad), null, g.item_id, null,
    jsonb_build_object('grupo_id', g.id, 'antes', jsonb_build_object('entrada', g.entrada, 'padrao', i.prazo_padrao_dias, 'maximo', i.prazo_maximo_dias), 'depois', jsonb_build_object('entrada', v_ent, 'padrao', v_pad, 'maximo', v_max)));
  return jsonb_build_object('status', 'ok');
end $$;

-- Dar um recurso a um grupo, ou tirar: vale para todos os que estão nele
-- hoje e para quem entrar. Decide quem responde pelo recurso.
create or replace function public.grupo_recurso_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); g grupos; i itens_de_acesso; f perfis_de_acesso; v_tirar boolean := coalesce((p ->> 'tirar')::boolean, false); v_nivel text; v_dias integer := nullif(p ->> 'dias', '')::integer; n integer := 0; r record; v_gente integer[];
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into g from grupos where id::text = p ->> 'grupo_id' and ativo for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  i := public.item_achar(p ->> 'item_id');
  if i.id is null or i.tipo = 'grupo' or (not v_tirar and not coalesce(i.ativo, true)) then return jsonb_build_object('status', 'invalido', 'campo', 'item_id'); end if;
  if not public.sistema_gere(i.id) and not (v_tirar and public.posso_gerir_grupo(g.id)) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if i.sensibilidade = 'critico' and not v_tirar then return jsonb_build_object('status', 'invalido', 'campo', 'item_id', 'motivo', 'Recurso crítico é solicitado por pessoa.'); end if;
  if i.chave = 'labbio_biometria' then return jsonb_build_object('status', 'invalido', 'campo', 'item_id', 'motivo', 'A biometria é solicitada em Serviços.'); end if;
  if public.item_grupo(i) is null and i.provisao = 'grupo' and i.provisao_cfg ->> 'grupo_id' = g.id::text then return jsonb_build_object('status', 'invalido', 'campo', 'item_id', 'motivo', 'Este recurso já é o próprio grupo.'); end if;
  v_nivel := coalesce(nullif(p ->> 'nivel', ''), i.niveis -> 0 ->> 'chave');
  if not v_tirar and public.nivel_ordem(i.niveis, v_nivel) is null then return jsonb_build_object('status', 'invalido', 'campo', 'nivel'); end if;
  if v_dias is not null and v_dias not between 1 and coalesce(i.prazo_maximo_dias, 3650) then return jsonb_build_object('status', 'invalido', 'campo', 'dias', 'motivo', format('Prazo de 1 a %s dias.', coalesce(i.prazo_maximo_dias, 3650))); end if;
  select * into f from perfis_de_acesso where grupo_id = g.id and ativo order by cargo nulls first, criado_em limit 1;
  v_gente := public.grupo_ativos(g.id);
  if v_tirar then
    delete from perfil_itens where item_id = i.id and perfil_id in (select id from perfis_de_acesso where grupo_id = g.id);
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
    -- quem recebeu por este grupo, e por nenhum outro, perde
    for r in select a.id, a.registro from acessos_concedidos a where a.item_id = i.id and a.origem = 'perfil' and a.situacao in ('preparando', 'ativo', 'suspenso') and a.registro = any(v_gente)
                and not exists (select 1 from perfil_itens pi where pi.item_id = i.id and pi.perfil_id = any(public.perfis_de(a.registro))) loop
      perform public.acesso_encerrar(r.id, 'revogado', 'O grupo ' || g.nome || ' deixou de dar este recurso');
      perform public.registrar_ato('acesso', 'revogou', format('%s deixa de usar %s: saiu do grupo %s', public.membro_nome(r.registro), public.sistema_nome(i.id), g.nome), r.registro, i.id);
      n := n + 1;
    end loop;
  else
    if f.id is null then insert into perfis_de_acesso (nome, grupo_id) values (left(g.nome, 80), g.id) returning * into f; end if;
    insert into perfil_itens (perfil_id, item_id, nivel, dias) values (f.id, i.id, v_nivel, v_dias) on conflict (perfil_id, item_id) do update set nivel = excluded.nivel, dias = excluded.dias;
    -- conexão que aplica dá ao grupo de uma vez; sem ela, abre um por um
    select coalesce(sum(public.perfil_abrir(x)), 0) into n from unnest(v_gente) x;
  end if;
  perform public.registrar_ato('grupo', case when v_tirar then 'retirou' else 'concedeu' end, format(case when v_tirar then '%s deixa de abrir %s' else '%s abre %s' end, g.nome, public.sistema_nome(i.id)) || case when v_tirar then '' else ' (' || public.nivel_nome(i.niveis, v_nivel) || ')' end, null, g.item_id, null,
    jsonb_build_object('grupo_id', g.id, 'recurso', i.chave, 'nivel', v_nivel, 'pessoas', n));
  return jsonb_build_object('status', 'ok', 'pessoas', cardinality(v_gente), 'abertos', case when not v_tirar then n end, 'encerrados', case when v_tirar then n end, 'pela_ligacao', public.item_pela_ligacao(g.id, i));
end $$;

-- ============================================================
-- 2. A PARTICIPAÇÃO QUE JÁ EXISTE
-- ============================================================
insert into public.acessos_concedidos (registro, item_id, ativo, situacao, origem, nivel, concedido_em, responsavel, ciclo, pos_no_grupo)
select m.registro, g.item_id, true, 'ativo', 'direto', 'membro',
       (select max(o.data) from public.ocorrencias o where o.registro = m.registro and o.tipo = 'Adição a grupo' and o.descricao = g.nome),
       (select o.responsavel from public.ocorrencias o where o.registro = m.registro and o.tipo = 'Adição a grupo' and o.descricao = g.nome order by o.data desc limit 1), 1, true
  from public.membros m join public.grupos g on m.grupos @> array[g.nome]
 where g.item_id is not null and public.membro_na_equipe(m.status)
on conflict (registro, item_id) do nothing;

-- ============================================================
-- 3. O QUE A TELA LÊ
-- ============================================================
create or replace function public.grupo_breve(g public.grupos)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', g.id, 'nome', g.nome, 'prefixo', g.prefixo, 'cor', g.cor, 'entrada', g.entrada) $$;
create or replace function public.conta_no_provedor(p_reg integer, p_provedor text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select lower(btrim(identificador)) from contas_externas where registro = p_reg and provedor = p_provedor),
                  case when p_provedor = 'google' then (select lower(btrim(email_nro)) from membros where registro = p_reg and btrim(coalesce(email_nro, '')) <> '') end)
$$;
create or replace function public.ligacao_json(l public.grupo_ligacoes)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', l.id, 'grupo', (select public.grupo_breve(g) from grupos g where g.id = l.grupo_id), 'provedor', l.provedor, 'alvo', l.alvo, 'modo', l.modo, 'estado', l.estado,
    'codigo', l.codigo, 'detalhe', l.detalhe, 'sincronizada_em', l.sincronizada_em, 'proxima_em', l.proxima_em, 'liberada', coalesce(l.liberada_ate > now(), false),
    'contagem', (select jsonb_object_agg(k, (select count(*) from grupo_ligacao_pessoas x where x.ligacao_id = l.id and x.situacao = k)) from unnest(array['dentro', 'convite', 'falta', 'sobra', 'estranha', 'alta', 'erro']) k)
      || jsonb_build_object('sem_conta', (select count(*) from unnest(public.grupo_ativos(l.grupo_id)) r where public.conta_no_provedor(r, l.provedor) is null)))
$$;

create or replace function public.diretorio_meu()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); v_adm boolean := public.papel_atual() = 'admin'; v_hum boolean := public.ato_humano(); v_g jsonb; v_r jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select coalesce(jsonb_agg(jsonb_build_object('grupo', public.grupo_breve(g)) || x.j order by g.ordem, g.nome), '[]'::jsonb) into v_g from (
    select public.item_grupo(i) as gid, public.acesso_linha(a, i, false, v_reg, v_adm, v_hum) || jsonb_build_object('acesso_id', a.id, 'via', null) as j
      from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id and i.tipo = 'grupo' where a.registro = v_reg and a.situacao in ('ativo', 'suspenso')
    union all   -- os de cima, por estar num de baixo
    select t.id, jsonb_build_object('acesso_id', null, 'situacao', 'ativo', 'origem', 'grupo', 'desde', null, 'vence_em', null, 'renovacao', null, 'posso', '{}'::jsonb,
             'via', (select public.grupo_breve(d) from grupos d join membros m on m.registro = v_reg and m.grupos @> array[d.nome] where d.id in (select public.grupo_descendentes(t.id)) order by d.nome limit 1))
      from unnest(public.grupos_de(v_reg)) t(id) where not exists (select 1 from acessos_concedidos a join grupos g on g.item_id = a.item_id where g.id = t.id and a.registro = v_reg and a.situacao in ('ativo', 'suspenso'))
  ) x join grupos g on g.id = x.gid and g.ativo;
  select coalesce(jsonb_agg(jsonb_build_object('grupo', public.grupo_breve(g), 'pessoas', cardinality(public.grupo_ativos(g.id)),
           'abertas', (select count(*) from portal_solicitacoes s where s.item_id = g.item_id and s.status in ('aberta', 'em_analise'))) order by g.ordem, g.nome), '[]'::jsonb) into v_r
    from grupos g where g.ativo and v_reg = any(g.responsaveis);
  return jsonb_build_object('status', 'ok', 'grupos', v_g, 'respondo', v_r);
end $$;

-- O que um grupo abre: o que é dele e o que vem dos de cima.
create or replace function public.grupo_recursos_json(p_grupo integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('item', public.sistema_breve(i), 'nivel', pi.nivel, 'nivel_nome', public.nivel_nome(i.niveis, pi.nivel), 'dias', pi.dias,
           'de', case when pf.grupo_id <> p_grupo then public.grupo_breve(g) end, 'perfil_id', pf.id, 'pela_ligacao', public.item_pela_ligacao(pf.grupo_id, i),
           'situacao', (select r.situacao from grupo_ligacao_recursos r join grupo_ligacoes l on l.id = r.ligacao_id where l.grupo_id = pf.grupo_id and l.provedor = i.provisao and r.item_id = i.id)) order by pf.grupo_id <> p_grupo, i.nome), '[]'::jsonb)
    from perfis_de_acesso pf join perfil_itens pi on pi.perfil_id = pf.id join itens_de_acesso i on i.id = pi.item_id and coalesce(i.ativo, true) join grupos g on g.id = pf.grupo_id
   where pf.ativo and pf.grupo_id in (select public.grupo_ancestrais(p_grupo))
$$;

create or replace function public.diretorio_grupo(p_grupo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); g grupos; i itens_de_acesso; f fluxos_aprovacao; s servicos_catalogo; v_gere boolean; v_cuida boolean := public.eh_cuidador(); v_adm boolean := public.papel_atual() = 'admin'; v_hum boolean := public.ato_humano(); v_p jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into g from grupos where id::text = p_grupo or prefixo = upper(p_grupo);
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  select * into i from itens_de_acesso where id = g.item_id;
  v_gere := public.posso_gerir_grupo(g.id);
  f := public.fluxo_do_pedido(s, i);
  select coalesce(jsonb_agg(x.j order by x.nome), '[]'::jsonb) into v_p from (
    select m.nome, public.acesso_linha(a, i, v_gere, v_reg, v_adm, v_hum) || jsonb_build_object('acesso_id', a.id, 'via', null, 'por', case when v_gere then coalesce(public.membro_nome(a.concedido_por), a.responsavel) end) as j
      from acessos_concedidos a join membros m on m.registro = a.registro where a.item_id = g.item_id and a.situacao in ('ativo', 'suspenso')
    union all
    select m.nome, jsonb_build_object('pessoa', public.pessoa_json(m.registro), 'acesso_id', null, 'situacao', 'ativo', 'origem', 'grupo', 'via', (select public.grupo_breve(d) from grupos d where d.id = x.via_grupo_id), 'posso', '{}'::jsonb)
      from public.grupo_pessoas(g.id) x join membros m on m.registro = x.registro and public.membro_na_equipe(m.status) where not x.direto) x;
  return jsonb_build_object('status', 'ok', 'gere', v_gere, 'cuida', v_cuida,
    'grupo', public.grupo_breve(g) || jsonb_build_object('item', i.chave, 'prazo_padrao_dias', i.prazo_padrao_dias, 'prazo_maximo_dias', i.prazo_maximo_dias, 'da_papel', public.grupo_da_papel(g.id)),
    'estou', coalesce(v_reg = any(public.grupo_ativos(g.id)), false), 'aberta', public.acesso_renovacao(v_reg, i.id),
    'responsaveis', public.pessoas_json(public.grupo_responsaveis(g.id, true)),
    'fluxo', coalesce((select jsonb_agg(e ->> 'nome' order by o) from jsonb_array_elements(coalesce(f.etapas, '[]'::jsonb)) with ordinality x(e, o)), '[]'::jsonb),
    'pessoas', v_p, 'recursos', public.grupo_recursos_json(g.id),
    'solicitacoes', case when v_gere then coalesce((select jsonb_agg(public.pedido_resumo(q, v_reg, public.papel_atual(), v_hum) order by q.criado_em) from portal_solicitacoes q where q.item_id = g.item_id and q.status in ('aberta', 'em_analise')), '[]'::jsonb) else '[]'::jsonb end,
    'ligacoes', case when v_gere then coalesce((select jsonb_agg(public.ligacao_json(l) order by l.provedor) from grupo_ligacoes l where l.grupo_id = g.id), '[]'::jsonb)
                     else coalesce((select jsonb_agg(jsonb_build_object('provedor', l.provedor, 'alvo', l.alvo) order by l.provedor) from grupo_ligacoes l where l.grupo_id = g.id), '[]'::jsonb) end,
    'historico', case when v_gere then coalesce((select jsonb_agg(jsonb_build_object('em', h.criado_em, 'autor', h.autor_nome, 'texto', h.texto, 'acao', h.acao) order by h.id desc)
                   from (select * from registro_eventos where item_id = g.item_id order by id desc limit 40) h), '[]'::jsonb) else '[]'::jsonb end);
end $$;

-- Pastas, repositórios e sistemas, com os grupos que os abrem.
create or replace function public.diretorio_recursos()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_cuida boolean := public.eh_cuidador();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  return jsonb_build_object('status', 'ok', 'cuida', v_cuida, 'recursos', coalesce((
    select jsonb_agg(public.sistema_breve(i) || jsonb_build_object('grupos', x.gs, 'alvo', case when v_cuida then i.provisao_cfg ->> 'alvo' end) order by x.gs = '[]'::jsonb, i.nome)
      from itens_de_acesso i cross join lateral (
        select coalesce(jsonb_agg(jsonb_build_object('grupo', public.grupo_breve(g), 'nivel', pi.nivel, 'nivel_nome', public.nivel_nome(i.niveis, pi.nivel), 'pela_ligacao', public.item_pela_ligacao(g.id, i),
                 'situacao', (select r.situacao from grupo_ligacao_recursos r join grupo_ligacoes l on l.id = r.ligacao_id where l.grupo_id = g.id and l.provedor = i.provisao and r.item_id = i.id)) order by g.nome), '[]'::jsonb) as gs
          from perfil_itens pi join perfis_de_acesso pf on pf.id = pi.perfil_id and pf.ativo join grupos g on g.id = pf.grupo_id and g.ativo where pi.item_id = i.id) x
     where coalesce(i.ativo, true) and i.tipo is distinct from 'grupo' and (i.tipo in ('pasta', 'repositorio') or x.gs <> '[]'::jsonb)), '[]'::jsonb));
end $$;

create or replace function public.diretorio_conexoes()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  return jsonb_build_object('status', 'ok',
    'ligacoes', coalesce((select jsonb_agg(public.ligacao_json(l) || jsonb_build_object(
        'pessoas', coalesce((select jsonb_agg(jsonb_build_object('conta', p.conta, 'pessoa', public.pessoa_json(p.registro), 'situacao', p.situacao, 'papel', p.papel, 'codigo', p.codigo, 'remover', p.remover) order by p.situacao = 'dentro', p.conta)
                               from grupo_ligacao_pessoas p where p.ligacao_id = l.id), '[]'::jsonb),
        'recursos', coalesce((select jsonb_agg(jsonb_build_object('item', public.sistema_breve(i), 'nivel_nome', public.nivel_nome(i.niveis, r.nivel), 'situacao', r.situacao, 'codigo', r.codigo) order by i.nome)
                                from grupo_ligacao_recursos r join itens_de_acesso i on i.id = r.item_id where r.ligacao_id = l.id), '[]'::jsonb)) order by l.estado not in ('travada', 'erro'), g.nome, l.provedor)
      from grupo_ligacoes l join grupos g on g.id = l.grupo_id), '[]'::jsonb),
    'sem_conta', coalesce((select jsonb_agg(jsonb_build_object('pessoa', public.pessoa_json(y.r), 'provedores', y.ps) order by public.membro_nome(y.r)) from (
        select z.r, jsonb_agg(distinct z.provedor) as ps from (select unnest(public.grupo_ativos(l.grupo_id)) as r, l.provedor from grupo_ligacoes l) z where public.conta_no_provedor(z.r, z.provedor) is null group by z.r) y), '[]'::jsonb));
end $$;

-- ============================================================
-- 4. AS CONEXÕES: admin e Depto. de Pessoal
-- ============================================================
create or replace function public.ligacao_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); l grupo_ligacoes; g grupos; v_prov text; v_alvo text; v_modo text; v_era text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if nullif(p ->> 'id', '') is not null then
    select * into l from grupo_ligacoes where id::text = p ->> 'id' for update;
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  end if;
  select * into g from grupos where id = coalesce(l.grupo_id, nullif(p ->> 'grupo_id', '')::integer) and ativo;
  if not found then return jsonb_build_object('status', 'invalido', 'campo', 'grupo_id'); end if;
  v_prov := coalesce(l.provedor, p ->> 'provedor'); v_alvo := lower(btrim(coalesce(nullif(p ->> 'alvo', ''), l.alvo, ''))); v_modo := coalesce(nullif(p ->> 'modo', ''), l.modo, 'conferir');
  if coalesce(v_prov, '') not in ('google', 'github') then return jsonb_build_object('status', 'invalido', 'campo', 'provedor'); end if;
  if v_modo not in ('conferir', 'aplicar') then return jsonb_build_object('status', 'invalido', 'campo', 'modo'); end if;
  if v_prov = 'google' and (v_alvo !~ '^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$' or v_alvo ~ '@(googlegroups|gmail)\.com$') then
    return jsonb_build_object('status', 'invalido', 'campo', 'alvo', 'motivo', 'Use o e-mail de um Grupo do Google do domínio da equipe.'); end if;
  if v_prov = 'github' and v_alvo !~ '^[a-z0-9][a-z0-9_-]{0,99}$' then
    return jsonb_build_object('status', 'invalido', 'campo', 'alvo', 'motivo', 'Use o nome do time como aparece no endereço do GitHub.'); end if;
  if exists (select 1 from grupo_ligacoes x where x.provedor = v_prov and x.id is distinct from l.id and (lower(x.alvo) = v_alvo or x.grupo_id = g.id)) then
    return jsonb_build_object('status', 'duplicado', 'campo', case when exists (select 1 from grupo_ligacoes x where x.provedor = v_prov and x.id is distinct from l.id and x.grupo_id = g.id) then 'grupo_id' else 'alvo' end); end if;
  -- aplicar sem nunca ter lido é aplicar às cegas
  if v_modo = 'aplicar' and l.sincronizada_em is null then return jsonb_build_object('status', 'invalido', 'campo', 'modo', 'motivo', 'Sincronize em Conferir antes de aplicar.'); end if;
  if l.id is null then insert into grupo_ligacoes (grupo_id, provedor, alvo, modo, criada_por) values (g.id, v_prov, v_alvo, v_modo, public.portal_registro_atual()) returning * into l;
  else
    v_era := l.modo;
    if l.alvo <> v_alvo then delete from grupo_ligacao_pessoas where ligacao_id = l.id; delete from grupo_ligacao_recursos where ligacao_id = l.id; end if;
    update grupo_ligacoes set alvo = v_alvo, modo = case when l.alvo <> v_alvo then 'conferir' else v_modo end, estado = case when l.alvo <> v_alvo then 'nova' else estado end, sincronizada_em = case when l.alvo <> v_alvo then null else sincronizada_em end,
           versao = versao + 1, tentativa = 0, reservada_ate = null, proxima_em = now(), liberada_ate = null where id = l.id returning * into l;
  end if;
  perform public.registrar_ato('grupo', case when v_era is null then 'conectou' else 'mudou' end, format('%s: %s %s, %s', g.nome, case v_prov when 'google' then 'Grupo do Google' else 'time do GitHub' end, l.alvo, case l.modo when 'aplicar' then 'aplicando' else 'só conferindo' end), null, g.item_id, null,
    jsonb_build_object('grupo_id', g.id, 'ligacao_id', l.id, 'provedor', v_prov, 'alvo', l.alvo, 'antes', v_era, 'depois', l.modo));
  return jsonb_build_object('status', 'ok', 'id', l.id, 'modo', l.modo);
end $$;

-- Desfaz a ligação. No Google e no GitHub, tudo fica como está.
create or replace function public.ligacao_excluir(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); l grupo_ligacoes;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  delete from grupo_ligacoes where id = p_id returning * into l;
  if l.id is null then return jsonb_build_object('status', 'nao_encontrado'); end if;
  perform public.registrar_ato('grupo', 'desconectou', format('%s: %s', (select nome from grupos where id = l.grupo_id), l.alvo), null, (select item_id from grupos where id = l.grupo_id), null, jsonb_build_object('grupo_id', l.grupo_id, 'provedor', l.provedor, 'alvo', l.alvo));
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.ligacao_sincronizar(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true);
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  update grupo_ligacoes set proxima_em = now(), tentativa = 0 where id = p_id;
  return jsonb_build_object('status', case when found then 'ok' else 'nao_encontrado' end);
end $$;

-- Confirma a retirada em massa: vale por uma hora e para uma leitura.
create or replace function public.ligacao_liberar(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); l grupo_ligacoes; n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into l from grupo_ligacoes where id = p_id for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if l.estado <> 'travada' then return jsonb_build_object('status', 'encerrado'); end if;
  select count(*) into n from grupo_ligacao_pessoas where ligacao_id = l.id and (situacao = 'sobra' or remover);
  update grupo_ligacoes set liberada_ate = now() + interval '1 hour', proxima_em = now(), tentativa = 0 where id = l.id;
  perform public.registrar_ato('grupo', 'liberou', format('Retirada de %s contas em %s', n, l.alvo), null, (select item_id from grupos where id = l.grupo_id), null, jsonb_build_object('grupo_id', l.grupo_id, 'ligacao_id', l.id, 'contas', n));
  return jsonb_build_object('status', 'ok', 'contas', n);
end $$;

-- Uma conta que está lá e não veio do SOMA: retirar.
create or replace function public.ligacao_retirar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); l grupo_ligacoes;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into l from grupo_ligacoes where id::text = p ->> 'ligacao_id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if l.modo <> 'aplicar' then return jsonb_build_object('status', 'invalido', 'campo', 'modo', 'motivo', 'A conexão está em Conferir. Passe para Aplicar antes.'); end if;
  update grupo_ligacao_pessoas set remover = true where ligacao_id = l.id and conta = lower(btrim(p ->> 'conta')) and situacao = 'estranha';
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  update grupo_ligacoes set proxima_em = now(), tentativa = 0 where id = l.id;
  perform public.registrar_ato('grupo', 'retirou', format('%s de %s', lower(btrim(p ->> 'conta')), l.alvo), null, (select item_id from grupos where id = l.grupo_id), null, jsonb_build_object('grupo_id', l.grupo_id, 'ligacao_id', l.id));
  return jsonb_build_object('status', 'ok');
end $$;

-- ============================================================
-- 5. A SINCRONIZAÇÃO: só a chave de serviço
-- ============================================================
create or replace function public.ligacoes_proximas(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare l grupo_ligacoes; v_r jsonb := '[]'::jsonb; v_lim integer := least(greatest(coalesce(nullif(p ->> 'limite', '')::integer, 5), 1), 20); v_so text := nullif(p ->> 'ligacao_id', ''); v_ensaio boolean := coalesce((p ->> 'ensaio')::boolean, false);
  v_deve jsonb; v_contas text[]; v_ativo boolean;
begin
  for l in select x.* from grupo_ligacoes x where case when v_so is null then x.proxima_em <= now() else x.id::text = v_so end and coalesce(x.reservada_ate, '-infinity') < now()
            order by x.proxima_em, x.id limit v_lim for update of x skip locked loop
    if not v_ensaio then update grupo_ligacoes set reservada_ate = now() + interval '5 minutes', tentativa = tentativa + 1 where id = l.id returning * into l; end if;
    v_ativo := coalesce((select ativo from grupos where id = l.grupo_id), false);   -- grupo desligado: a lista desejada é vazia
    select coalesce(jsonb_agg(jsonb_build_object('registro', y.r, 'nome', public.membro_nome(y.r), 'conta', y.c) order by y.c), '[]'::jsonb), coalesce(array_agg(y.c), '{}') into v_deve, v_contas
      from (select distinct on (c) r, c from (select r, public.conta_no_provedor(r, l.provedor) as c from unnest(case when v_ativo then public.grupo_ativos(l.grupo_id) else '{}' end) r) z where c is not null order by c, r) y;
    v_r := v_r || jsonb_build_object('ligacao_id', l.id, 'versao', l.versao, 'tentativa', l.tentativa, 'provedor', l.provedor, 'alvo', l.alvo, 'modo', l.modo, 'liberada', coalesce(l.liberada_ate > now(), false),
      'grupo', (select jsonb_build_object('id', g.id, 'nome', g.nome) from grupos g where g.id = l.grupo_id), 'pessoas', v_deve,
      'sobras', coalesce((select jsonb_agg(x.conta order by x.conta) from grupo_ligacao_pessoas x where x.ligacao_id = l.id and x.posta and not x.conta = any(v_contas)), '[]'::jsonb),
      'remover', coalesce((select jsonb_agg(x.conta order by x.conta) from grupo_ligacao_pessoas x where x.ligacao_id = l.id and x.remover and not x.posta and not x.conta = any(v_contas)), '[]'::jsonb),
      'recursos', coalesce((
        with deve as (select distinct on (i.id) i.id, i.nome, i.provisao_cfg as cfg, pi.nivel from perfis_de_acesso pf join perfil_itens pi on pi.perfil_id = pf.id join itens_de_acesso i on i.id = pi.item_id
                       where v_ativo and pf.ativo and pf.grupo_id = l.grupo_id and coalesce(i.ativo, true) and i.sensibilidade <> 'critico' and i.provisao = l.provedor and i.provisao_cfg ->> 'alvo' in ('drive', 'repositorio')
                       order by i.id, public.nivel_ordem(i.niveis, pi.nivel) desc nulls last)
        select jsonb_agg(z.j order by z.nome) from (
          select d.nome, jsonb_build_object('item_id', d.id, 'nome', d.nome, 'cfg', d.cfg, 'nivel', d.nivel, 'acao', 'dar', 'referencia', (select referencia from grupo_ligacao_recursos where ligacao_id = l.id and item_id = d.id)) as j from deve d
          union all
          select i.nome, jsonb_build_object('item_id', i.id, 'nome', i.nome, 'cfg', i.provisao_cfg, 'nivel', x.nivel, 'acao', 'tirar', 'referencia', x.referencia)
            from grupo_ligacao_recursos x join itens_de_acesso i on i.id = x.item_id where x.ligacao_id = l.id and x.situacao = 'dentro' and not exists (select 1 from deve d where d.id = x.item_id)) z), '[]'::jsonb));
  end loop;
  return jsonb_build_object('status', 'ok', 'itens', v_r);
end $$;

create or replace function public.ligacao_registrar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare l grupo_ligacoes; v_res text := p ->> 'resultado'; v_estado text; v_prox timestamptz := nullif(p ->> 'proxima_em', '')::timestamptz; v_velha boolean; x jsonb; v_era text;
begin
  if coalesce(v_res, '') not in ('feito', 'travada', 'repetir', 'manual') then return jsonb_build_object('status', 'invalido', 'campo', 'resultado'); end if;
  select * into l from grupo_ligacoes where id::text = p ->> 'ligacao_id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if coalesce(nullif(p ->> 'tentativa', '')::integer, -1) <> l.tentativa or l.reservada_ate is null then return jsonb_build_object('status', 'superada', 'estado', l.estado); end if;
  v_velha := coalesce(nullif(p ->> 'versao', '')::bigint, -1) <> l.versao;   -- o grupo mudou no meio: o que se viu vale, e volta já
  v_era := l.estado;
  if v_res in ('feito', 'travada') then
    -- a lista é inteira: o que não veio não está mais lá
    delete from grupo_ligacao_pessoas y where y.ligacao_id = l.id and not exists (select 1 from jsonb_array_elements(coalesce(p -> 'pessoas', '[]'::jsonb)) z where lower(btrim(z ->> 'conta')) = y.conta);
    for x in select * from jsonb_array_elements(coalesce(p -> 'pessoas', '[]'::jsonb)) loop
      insert into grupo_ligacao_pessoas as y (ligacao_id, conta, registro, situacao, posta, papel, codigo)
      values (l.id, lower(btrim(x ->> 'conta')), coalesce(nullif(x ->> 'registro', '')::integer, (select registro from contas_externas where provedor = l.provedor and lower(btrim(identificador)) = lower(btrim(x ->> 'conta')) limit 1)),
              x ->> 'situacao', coalesce((x ->> 'posta')::boolean, false), x ->> 'papel', x ->> 'codigo')
      on conflict (ligacao_id, conta) do update set registro = excluded.registro, situacao = excluded.situacao, posta = y.posta or excluded.posta, papel = excluded.papel, codigo = excluded.codigo, visto_em = now();
    end loop;
    for x in select * from jsonb_array_elements(coalesce(p -> 'recursos', '[]'::jsonb)) loop
      if x ->> 'situacao' = 'tirado' then delete from grupo_ligacao_recursos where ligacao_id = l.id and item_id::text = x ->> 'item_id'; continue; end if;
      insert into grupo_ligacao_recursos as y (ligacao_id, item_id, nivel, situacao, referencia, codigo) values (l.id, (x ->> 'item_id')::uuid, x ->> 'nivel', x ->> 'situacao', x ->> 'referencia', x ->> 'codigo')
      on conflict (ligacao_id, item_id) do update set nivel = excluded.nivel, situacao = excluded.situacao, referencia = coalesce(excluded.referencia, y.referencia), codigo = excluded.codigo, visto_em = now();
    end loop;
    -- a pasta chegou pelo grupo: a permissão avulsa de quem já está nele sai
    if l.modo = 'aplicar' and v_res = 'feito' then
      for x in select jsonb_build_object('id', a.id, 'registro', a.registro, 'item', a.item_id) from grupo_ligacao_recursos y join acessos_concedidos a on a.item_id = y.item_id and a.origem = 'perfil' and a.situacao in ('preparando', 'ativo')
                 join grupo_ligacao_pessoas q on q.ligacao_id = l.id and q.registro = a.registro and q.situacao = 'dentro' where y.ligacao_id = l.id and y.situacao = 'dentro' loop
        perform public.acesso_encerrar((x ->> 'id')::uuid, 'revogado', 'Passou a vir pelo grupo');
        perform public.registrar_ato('acesso', 'mudou', format('%s recebe %s pelo grupo %s', public.membro_nome((x ->> 'registro')::integer), public.sistema_nome((x ->> 'item')::uuid), (select nome from grupos where id = l.grupo_id)), (x ->> 'registro')::integer, (x ->> 'item')::uuid);
      end loop;
    end if;
    v_estado := case when v_res = 'travada' then 'travada'
      when exists (select 1 from grupo_ligacao_pessoas where ligacao_id = l.id and situacao in ('falta', 'sobra', 'estranha', 'erro')) or exists (select 1 from grupo_ligacao_recursos where ligacao_id = l.id and situacao in ('falta', 'erro')) then 'diferente' else 'em_dia' end;
  elsif v_res = 'manual' or l.tentativa >= 8 then v_estado := 'erro';
  else v_estado := l.estado; end if;
  update grupo_ligacoes set estado = v_estado, codigo = p ->> 'codigo', detalhe = nullif(left(coalesce(p ->> 'detalhe', ''), 500), ''), reservada_ate = null, tentativa = case when v_res in ('feito', 'travada') then 0 else tentativa end,
         sincronizada_em = case when v_res in ('feito', 'travada') then now() else sincronizada_em end, liberada_ate = case when v_res = 'feito' then null else liberada_ate end,
         proxima_em = case when v_velha then now() when v_res = 'repetir' and v_estado <> 'erro' then coalesce(v_prox, now() + make_interval(mins => least(5 * power(2, l.tentativa), 720)::integer)) else coalesce(v_prox, now() + interval '6 hours') end
   where id = l.id;
  if v_estado in ('travada', 'erro') and v_era is distinct from v_estado then
    perform public.registrar_ato('grupo', 'falhou', format('%s: %s', l.alvo, case v_estado when 'travada' then 'retirada em massa à espera de confirmação' else coalesce(p ->> 'detalhe', 'a sincronização falhou') end), null, (select item_id from grupos where id = l.grupo_id), null, jsonb_build_object('grupo_id', l.grupo_id, 'ligacao_id', l.id, 'codigo', p ->> 'codigo'));
    perform public.notificar(public.papel_ativos('pessoal') || public.papel_ativos('admin'), 'pessoal_acesso', case v_estado when 'travada' then 'Retirada em massa: ' else 'Conexão com erro: ' end || l.alvo, nullif(left(coalesce(p ->> 'detalhe', ''), 300), ''), '#/diretorio/conexoes/' || l.id);
  end if;
  return jsonb_build_object('status', 'ok', 'estado', v_estado);
end $$;

-- A conta mudou, ou o que o grupo dá mudou: conferir de novo.
create or replace function public.ligacoes_tocar_conta()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.ligacoes_tocar((select grupos from membros where registro = coalesce(new.registro, old.registro)));
  return null;
end $$;
drop trigger if exists ligacoes_tocar_conta on public.contas_externas;
create trigger ligacoes_tocar_conta after insert or update of identificador or delete on public.contas_externas for each row execute function public.ligacoes_tocar_conta();
create or replace function public.ligacoes_tocar_recurso()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update grupo_ligacoes set versao = versao + 1, proxima_em = now() where grupo_id in (select grupo_id from perfis_de_acesso where id = coalesce(new.perfil_id, old.perfil_id));
  return null;
end $$;
drop trigger if exists ligacoes_tocar_recurso on public.perfil_itens;
create trigger ligacoes_tocar_recurso after insert or update or delete on public.perfil_itens for each row execute function public.ligacoes_tocar_recurso();

-- ============================================================
-- 6. PERMISSÕES
-- ============================================================
do $$
declare f text;
begin
  foreach f in array array['grupo_breve(public.grupos)', 'conta_no_provedor(integer,text)', 'ligacao_json(public.grupo_ligacoes)', 'grupo_recursos_json(integer)', 'ligacoes_tocar_conta()', 'ligacoes_tocar_recurso()', 'ligacoes_proximas(jsonb)', 'ligacao_registrar(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['ligacoes_proximas(jsonb)', 'ligacao_registrar(jsonb)'] loop execute format('grant execute on function public.%s to service_role', f); end loop;
  foreach f in array array['grupo_membros_salvar(jsonb)', 'grupo_incluir(jsonb)', 'grupo_politica_salvar(jsonb)', 'grupo_recurso_salvar(jsonb)', 'diretorio_meu()', 'diretorio_grupo(text)', 'diretorio_recursos()', 'diretorio_conexoes()',
    'ligacao_salvar(jsonb)', 'ligacao_excluir(uuid)', 'ligacao_sincronizar(uuid)', 'ligacao_liberar(uuid)', 'ligacao_retirar(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

reset check_function_bodies;
select public.conta_ativa_travar();
insert into public.migracoes (id, descricao) values
  ('3.0.0_9_diretorio', 'SOMA 3.0.0: o Diretório Ativo. Entrada em grupo por solicitação, com prazo; recursos do grupo; e a conexão com Grupos do Google e times do GitHub')
on conflict (id) do nothing;

-- CONFERIR: todo grupo com item, e toda participação direta com linha
select (select count(*) from public.grupos where item_id is null) as "grupos sem item (deve ser 0)",
       (select count(*) from public.membros m join public.grupos g on m.grupos @> array[g.nome] where public.membro_na_equipe(m.status)
          and not exists (select 1 from public.acessos_concedidos a where a.registro = m.registro and a.item_id = g.item_id and a.situacao in ('ativo', 'suspenso'))) as "participações sem linha (deve ser 0)";
