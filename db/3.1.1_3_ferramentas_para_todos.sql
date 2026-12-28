-- ============================================================
-- SOMA 3.1.1: FERRAMENTAS DE ACOMPANHAMENTO PARA TODOS
--
--   . Toda a equipe vê as cinco ferramentas, ativas ou não. Só o reporte de
--     liderança tem público próprio: quem tem ao menos um liderado.
--   . Ferramenta inativa não agenda, não avisa, não cobra e não bloqueia,
--     mas abre e recebe resposta. O reporte da semana fica livre, sem prazo.
--     Na PCM e na PERMA, a primeira resposta cria a rodada espontânea do mês
--     ou do semestre; nela só entra quem respondeu.
--   . Quem administra o portal também ativa, agenda e configura. O que fala
--     de uma pessoa continua só do Depto. de Pessoal: justificativa de falta,
--     ocorrência, comentários da PCM e a aba Progresso.
-- Pré-requisito: 3.1.0_1, 3.1.0_2 e 3.1.0_3. Idempotente. Rodar uma delas
-- de novo pede rodar esta também.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.reuniao_falta_decidir(jsonb)') is null or to_regprocedure('public.disciplina_registrar(jsonb)') is null then
    raise exception using message = 'Falta aplicar a db/3.1.0_1, a db/3.1.0_2 e a db/3.1.0_3 antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

-- ============================================================
-- 1. QUEM GERE AS FERRAMENTAS
-- ============================================================
-- acomp_gere continua sendo o Depto. de Pessoal. Esta soma quem administra
create or replace function public.acomp_administra()
returns boolean language sql stable security definer set search_path = public as $$
  select public.acomp_gere() or coalesce(public.conta_ativa() and public.ato_humano() and public.papel_atual() = 'admin', false) $$;
create or replace function public.acomp_barrado(p_gere boolean default false)
returns text language plpgsql stable security definer set search_path = public as $$
declare v text := public.acesso_barrado(true);
begin
  if v is not null then return v; end if;
  if public.portal_registro_atual() is null then return 'sem_ficha'; end if;
  if p_gere and not public.acomp_administra() then return 'sem_permissao'; end if;
  return null;
end $$;
-- o que é só do Depto. de Pessoal
create or replace function public.acomp_barrado_pessoal()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(public.acomp_barrado(), case when not public.acomp_gere() then 'sem_permissao' end) $$;

-- ============================================================
-- 2. O REPORTE COM A FERRAMENTA INATIVA
-- ============================================================
-- a semana desligada à mão, ou dentro de uma suspensão: esta não recebe reporte
create or replace function public.reporte_semana_suspensa(p_semana date)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    -- a semana escolhida à mão vale mais do que a suspensão
    (select not s.ativa from reporte_semanas s where s.semana = p_semana),
    (select c.suspenso_desde is not null and p_semana >= date_trunc('week', c.suspenso_desde)::date and (c.suspenso_ate is null or p_semana <= date_trunc('week', c.suspenso_ate)::date) from reporte_config c where c.id), false) $$;
-- sem aviso e sem cobrança: a ferramenta inativa ou a semana suspensa
create or replace function public.reporte_suspenso(p_semana date default null)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select not t.ativa from acomp_ferramentas t where t.chave = 'reporte'), false) or public.reporte_semana_suspensa(coalesce(p_semana, public.acomp_segunda(public.acomp_hoje()))) $$;

create or replace function public.reporte_ciclo_materializar()
returns uuid language plpgsql security definer set search_path = public as $$
declare d date := public.acomp_segunda(public.acomp_hoje()); v reporte_ciclos; t record;
begin
  select * into t from public.reporte_datas(d);
  insert into reporte_ciclos (semana, abre_em, prazo, reuniao_em, fecha_em, modelo, fechado) values (d, t.abre_em, t.prazo, t.reuniao_em, t.fecha_em, 'lider', public.reporte_semana_suspensa(d)) on conflict (semana) do nothing;
  -- um ciclo desta semana criado pela regra antiga e ainda sem reporte vira do modelo novo
  update reporte_ciclos c set modelo = 'lider', abre_em = t.abre_em, prazo = t.prazo, reuniao_em = t.reuniao_em, fecha_em = t.fecha_em
   where c.semana = d and c.modelo = 'frente' and not exists (select 1 from reportes r where r.ciclo_id = c.id);
  select * into v from reporte_ciclos where semana = d;
  if v.modelo = 'lider' and not v.fechado and not public.reporte_suspenso(d) and v.avisado_em is null and now() >= coalesce(v.abre_em, '-infinity') and now() < v.prazo then
    update reporte_ciclos set avisado_em = now() where id = v.id and avisado_em is null;
    if found then perform public.acomp_avisar('reporte', 'abertura', array(select l from public.reporte_lideres() l where not public.ausencia_em(l, now())), 'Reporte de liderança disponível', 'Envie até ' || public.acomp_quando(v.prazo) || '.', '#/acompanhamento/reporte', jsonb_build_object('semana', v.semana, 'prazo', v.prazo, 'fecha_em', v.fecha_em)); end if;
  end if;
  return v.id;
end $$;
create or replace function public.reporte_semana_ajustar(p_semana date)
returns void language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from public.reporte_datas(p_semana);
  update reporte_ciclos set abre_em = t.abre_em, prazo = t.prazo, fecha_em = t.fecha_em, reuniao_em = t.reuniao_em, fechado = public.reporte_semana_suspensa(p_semana) where semana = p_semana and modelo = 'lider' and t.fecha_em > now();
end $$;
-- a semana em que ninguém foi cobrado só entra no histórico se alguém enviou
create or replace function public.reporte_historico()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.reporte_consolidado_pode() or public.acomp_administra()) then return jsonb_build_object('status', 'sem_permissao'); end if;
  return jsonb_build_object('status', 'ok', 'semanas', coalesce((select jsonb_agg(to_jsonb(x) order by x.semana) from (
    select c.semana, now() <= c.prazo as aberta, count(r.id) as enviados, count(r.id) filter (where not r.atrasado) as no_prazo
      from reporte_ciclos c left join reportes r on r.ciclo_id = c.id and r.modelo = 'lider' and r.enviado_em is not null
     where now() >= c.abre_em group by c.id, c.semana, c.prazo having count(r.id) > 0 or not public.reporte_suspenso(c.semana) order by c.semana desc limit 12) x), '[]'::jsonb));
end $$;

-- ============================================================
-- 3. PCM E PERMA: A RODADA ESPONTÂNEA
-- ============================================================
alter table public.acomp_rodadas add column if not exists espontanea boolean not null default false;

-- a rodada espontânea do período. Sem id, ainda não existe: nasce na primeira
-- resposta. A referência é o último dia do mês (PCM) ou do semestre (PERMA), e
-- por isso ela convive com a rodada do calendário, que nunca usa esse dia
create or replace function public.acomp_espontanea(p_ferramenta text)
returns public.acomp_rodadas language plpgsql stable security definer set search_path = public as $$
declare f acomp_ferramentas := public.acomp_ferramenta(p_ferramenta); r acomp_rodadas; h date := public.acomp_hoje(); v_fim date;
begin
  if f.chave is null or f.chave not in ('pcm', 'perma') or f.ativa then return null; end if;
  v_fim := case f.chave when 'pcm' then (date_trunc('month', h) + interval '1 month - 1 day')::date else make_date(extract(year from h)::integer, case when extract(month from h) <= 7 then 7 else 12 end, 31) end;
  select * into r from acomp_rodadas where ferramenta = f.chave and referencia = v_fim and espontanea and estado <> 'cancelada';
  if found then return r; end if;
  r := null;
  if now() >= public.acomp_ts(v_fim, '23:59') then return r; end if;
  r.ferramenta := f.chave; r.titulo := public.acomp_titulo(f.chave, v_fim) || ', espontânea'; r.referencia := v_fim; r.abre_em := now(); r.prazo := public.acomp_ts(v_fim, '23:59'); r.fecha_em := r.prazo;
  r.estado := 'aberta'; r.minimo := greatest(coalesce((f.cfg ->> 'minimo')::integer, 3), case f.chave when 'pcm' then 3 else 10 end); r.espontanea := true;
  return r;
end $$;

create or replace function public.acomp_formulario(p_ferramenta text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := public.portal_registro_atual(); r acomp_rodadas; l acomp_rodadas; e acomp_envios; v_sit text; v_bl text[] := '{geral}'; v_reu jsonb; v_livre boolean := false;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if coalesce(p_ferramenta, '') not in ('pcm', 'perma') then return jsonb_build_object('status', 'nao_encontrado'); end if;
  -- a que falta responder vem antes da já respondida
  select q.* into r from acomp_rodadas q join acomp_envios x on x.rodada_id = q.id and x.registro = v_reg where q.ferramenta = p_ferramenta and q.estado = 'aberta' order by x.enviado_em is not null, q.abre_em limit 1;
  select * into e from acomp_envios where rodada_id = r.id and registro = v_reg;
  -- com a ferramenta inativa e nada pendente, a resposta espontânea do período
  if r.id is null or e.enviado_em is not null then
    l := public.acomp_espontanea(p_ferramenta);
    if l.estado = 'aberta' and not exists (select 1 from acomp_envios where rodada_id = l.id and registro = v_reg and enviado_em is not null) then
      select null::uuid, x.registro, x.sobre into e.rodada_id, e.registro, e.sobre from public.acomp_elegiveis(p_ferramenta) x where x.registro = v_reg;
      if found then r := l; v_livre := true; e.enviado_em := null; end if;
    end if;
  end if;
  if r.ferramenta is null then
    return jsonb_build_object('status', 'sem_rodada', 'proxima', (select min(abre_em) from acomp_rodadas q join acomp_ferramentas t on t.chave = q.ferramenta and t.ativa where q.ferramenta = p_ferramenta and q.estado = 'agendada')); end if;
  v_sit := case when v_livre then 'pendente' else public.acomp_situacao(r, e) end;
  if p_ferramenta = 'pcm' then
    v_bl := public.pcm_blocos(r, v_reg, e.sobre);
    if 'reuniao' = any(v_bl) then select jsonb_build_object('titulo', q.titulo, 'data', q.data) into v_reu from reunioes_gerais q where q.id = r.reuniao_id; end if;
  end if;
  return jsonb_build_object('status', 'ok', 'livre', v_livre, 'reuniao', v_reu, 'rodada', jsonb_build_object('id', r.id, 'titulo', r.titulo, 'prazo', case when v_livre then r.prazo else public.acomp_prazo_de(r.ferramenta, r.id::text, v_reg, r.prazo) end, 'fecha_em', r.fecha_em, 'minimo', r.minimo),
    'situacao', v_sit, 'sobre', public.pessoa_json(e.sobre),
    'poucos', case when p_ferramenta = 'pcm' then case when v_livre then (select count(*) from public.acomp_elegiveis('pcm') x where x.sobre = e.sobre) else (select count(*) from acomp_envios where rodada_id = r.id and sobre = e.sobre) end < r.minimo end,
    'perguntas', case when v_sit in ('pendente', 'vencido', 'ausente') then (select jsonb_agg(to_jsonb(p) - 'ferramenta' order by p.ordem) from acomp_perguntas p where p.ferramenta = p_ferramenta and p.bloco = any(v_bl)) end);
end $$;

create or replace function public.acomp_responder(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := public.portal_registro_atual(); r acomp_rodadas; n acomp_rodadas; e acomp_envios; q acomp_perguntas; v text; v_r jsonb := '{}'::jsonb; v_falta text[] := '{}'; v_bl text[] := '{geral}'; v_livre boolean := coalesce((p ->> 'livre')::boolean, false);
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_livre then
    r := public.acomp_espontanea(p ->> 'ferramenta');
    if r.estado is distinct from 'aberta' then return jsonb_build_object('status', 'encerrado'); end if;
    if exists (select 1 from acomp_envios where rodada_id = r.id and registro = v_reg and enviado_em is not null) then return jsonb_build_object('status', 'ja_enviado'); end if;
    select x.registro, x.sobre into e.registro, e.sobre from public.acomp_elegiveis(r.ferramenta) x where x.registro = v_reg;
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  else
    select * into r from acomp_rodadas where id::text = p ->> 'rodada_id';
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
    select * into e from acomp_envios where rodada_id = r.id and registro = v_reg for update;
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
    if e.enviado_em is not null then return jsonb_build_object('status', 'ja_enviado'); end if;
    if r.estado <> 'aberta' then return jsonb_build_object('status', 'encerrado'); end if;
    if public.acomp_dispensado(r.ferramenta, r.id::text, v_reg) then return jsonb_build_object('status', 'dispensado'); end if;
  end if;
  if r.ferramenta = 'pcm' then v_bl := public.pcm_blocos(r, v_reg, e.sobre); end if;
  for q in select * from acomp_perguntas where ferramenta = r.ferramenta and bloco = any(v_bl) order by ordem loop
    v := p -> 'respostas' ->> q.chave;
    if q.tipo = 'aberta' then
      if nullif(btrim(coalesce(v, '')), '') is not null then v_r := v_r || jsonb_build_object(q.chave, left(btrim(v), 2000)); end if;
    elsif v ~ '^\d{1,2}$' and v::integer between q.minimo and q.maximo then v_r := v_r || jsonb_build_object(q.chave, v::integer);
    elsif q.opcional and v = 'na' then null;             -- "não sei avaliar": não entra na conta
    else v_falta := v_falta || q.chave; end if;
  end loop;
  if v_falta <> '{}' then return jsonb_build_object('status', 'incompleto', 'faltam', to_jsonb(v_falta)); end if;
  if v_livre then
    -- a primeira resposta do período cria a rodada; duas ao mesmo tempo ficam na mesma
    if r.id is null then
      insert into acomp_rodadas (ferramenta, titulo, referencia, abre_em, prazo, fecha_em, estado, minimo, espontanea, aberta_em) values (r.ferramenta, r.titulo, r.referencia, r.abre_em, r.prazo, r.fecha_em, 'aberta', r.minimo, true, now()) on conflict do nothing returning * into n;
      if n.id is null then select * into n from acomp_rodadas where ferramenta = r.ferramenta and referencia = r.referencia and espontanea and estado = 'aberta'; end if;
      if n.id is null then return jsonb_build_object('status', 'encerrado'); end if;
      r := n;
    end if;
    insert into acomp_envios (rodada_id, registro, sobre, enviado_em) values (r.id, v_reg, e.sobre, public.acomp_hoje()) on conflict do nothing returning * into e;
    if e.rodada_id is null then return jsonb_build_object('status', 'ja_enviado'); end if;
  else
    update acomp_envios set enviado_em = public.acomp_hoje(), atrasado = now() > public.acomp_prazo_de(r.ferramenta, r.id::text, v_reg, r.prazo) where rodada_id = r.id and registro = v_reg returning * into e;
  end if;
  insert into acomp_respostas (rodada_id, sobre, respostas) values (r.id, e.sobre, v_r);
  -- a PERMA devolve o perfil da pessoa agora, e só agora: o banco não sabe mais de quem é
  return jsonb_build_object('status', 'ok', 'atrasado', e.atrasado) || case when r.ferramenta = 'perma' then jsonb_build_object('perfil', public.perma_perfil(v_r)) else '{}'::jsonb end;
end $$;

-- ============================================================
-- 4. O QUE MUDA NUMA LINHA SÓ
-- ============================================================
do $$
declare x record; d text;
begin
  for x in select * from (values
    -- o que fala de uma pessoa segue só do Depto. de Pessoal
    ('disciplina_registrar(jsonb)', 'public.acomp_barrado(true)', 'public.acomp_barrado_pessoal()'),
    ('reuniao_falta_decidir(jsonb)', 'public.acomp_barrado(true)', 'public.acomp_barrado_pessoal()'),
    ('reuniao_presenca_marcar(jsonb)', 'public.acomp_barrado(true)', 'public.acomp_barrado_pessoal()'),
    -- sem cobrança, não há atraso
    ('reporte_lider_enviar(uuid,integer)', 'atrasado = now() > c.prazo', 'atrasado = (now() > c.prazo and not public.reporte_suspenso(c.semana))'),
    ('reporte_lider_enviar(uuid,integer)', '''atrasado'', now() > c.prazo', '''atrasado'', now() > c.prazo and not public.reporte_suspenso(c.semana)'),
    -- a tela do reporte diz que o envio é livre
    ('reporte_meu(uuid)', '''feed'', coalesce(', '''livre'', (select not t.ativa from acomp_ferramentas t where t.chave = ''reporte''), ''feed'', coalesce('),
    ('reporte_lider_painel(uuid)', '''ciclo'', to_jsonb(c), ''config''', '''ciclo'', to_jsonb(c), ''livre'', (select not t.ativa from acomp_ferramentas t where t.chave = ''reporte''), ''config'''),
    -- na lista de semanas, o que foi escolhido para cada uma, mesmo com a ferramenta inativa
    ('acomp_painel(text,text)', '''ativa'', not public.reporte_suspenso(d.d)', '''ativa'', not public.reporte_semana_suspensa(d.d)'),
    -- inativa, nem o lembrete nem o resultado de uma rodada aberta avisam sozinhos
    ('acomp_rodadas_rotina()', 'if r.lembrete_em is null and', 'if not (select ativa from acomp_ferramentas where chave = r.ferramenta) then null; elsif r.lembrete_em is null and'),
    ('acomp_fechar_rodada(uuid)', 'if r.ferramenta = ''pcm'' then', 'if not (select ativa from acomp_ferramentas where chave = r.ferramenta) then return r; elsif r.ferramenta = ''pcm'' then'),
    -- os avisos do inventário levavam a um endereço que não existe
    ('inventario_acao(jsonb)', '#/patrimonio/campanhas', '#/patrimonio/inventario'),
    ('inventario_rotina()', '#/patrimonio/campanhas', '#/patrimonio/inventario')
  ) v(funcao, de, para) loop
    d := pg_get_functiondef(('public.' || x.funcao)::regprocedure);
    if position(x.para in d) > 0 then continue; end if;
    if position(x.de in d) = 0 then raise exception 'A função % mudou: não achei "%".', x.funcao, x.de; end if;
    execute replace(d, x.de, x.para);
  end loop;
end $$;

-- ============================================================
-- 5. O QUE É DE CADA UM
-- ============================================================
-- "gere" abre a gestão das ferramentas; "pessoal", o que é só do departamento
create or replace function public.acomp_estado()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := public.portal_registro_atual();
begin
  if v_b is not null then return jsonb_build_object('status', v_b, 'pendencias', '[]'::jsonb); end if;
  return jsonb_build_object('status', 'ok', 'gere', public.acomp_administra(), 'pessoal', public.acomp_gere(), 'pendencias', coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object('nome', public.acomp_nome(p.ferramenta), 'href', '#/acompanhamento/' || p.ferramenta) order by p.bloqueia desc, p.prazo) from public.acomp_pendencias(v_reg) p), '[]'::jsonb));
end $$;

create or replace function public.acomp_inicio()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := public.portal_registro_atual(); v jsonb := '[]'::jsonb; f acomp_ferramentas; r acomp_rodadas; e acomp_envios; j jsonb; v_lid boolean; v_seg date := public.acomp_segunda(public.acomp_hoje()); d record; n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_lid := public.reporte_sou_lider();
  for f in select * from acomp_ferramentas order by array_position(array['reporte', 'pcm', 'perma', 'recadastro', 'inventario'], chave) loop
    j := jsonb_build_object('chave', f.chave, 'nome', public.acomp_nome(f.chave), 'ativa', f.ativa, 'situacao', 'nenhuma');
    if f.chave = 'reporte' then
      j := j || jsonb_build_object('minha', v_lid, 'href', '#/acompanhamento/reporte', 'painel', v_lid and public.reporte_consolidado_pode());
      if v_lid and public.reporte_semana_suspensa(v_seg) then j := j || '{"situacao":"suspensa"}'::jsonb;
      elsif v_lid then
        perform public.reporte_ciclo_materializar();
        j := j || coalesce((select jsonb_build_object('situacao', case when q.enviado_em is not null then 'enviado' when not f.ativa then 'nenhuma' when b.registro is not null then 'ausente' when now() < c.abre_em then 'agendada' when now() > c.prazo then 'vencido' else 'pendente' end)
               || case when f.ativa then jsonb_build_object('prazo', c.prazo, 'abre_em', c.abre_em) else '{}'::jsonb end
             from reporte_ciclos c left join reportes q on q.ciclo_id = c.id and q.autor = v_reg and q.modelo = 'lider' left join reporte_cobrancas b on b.ciclo_id = c.id and b.registro = v_reg and b.como = 'ausente' where c.semana = v_seg), '{}'::jsonb);
      end if;
    elsif f.chave in ('pcm', 'perma') then
      j := j || jsonb_build_object('minha', true, 'href', '#/acompanhamento/' || f.chave);
      if f.ativa then
        select q.* into r from acomp_rodadas q join acomp_envios x on x.rodada_id = q.id and x.registro = v_reg where q.ferramenta = f.chave and q.estado in ('aberta', 'encerrada') order by q.estado = 'aberta' desc, x.enviado_em is not null, q.referencia desc limit 1;
        if found then select * into e from acomp_envios where rodada_id = r.id and registro = v_reg;
          j := j || jsonb_build_object('situacao', public.acomp_situacao(r, e), 'titulo', r.titulo, 'prazo', public.acomp_prazo_de(f.chave, r.id::text, v_reg, r.prazo), 'enviado_em', e.enviado_em); end if;
        j := j || jsonb_build_object('proxima', (select min(abre_em) from acomp_rodadas where ferramenta = f.chave and estado = 'agendada'));
      else
        -- inativa: dá para responder uma vez no período
        r := public.acomp_espontanea(f.chave);
        select x.* into e from acomp_envios x where x.rodada_id = r.id and x.registro = v_reg and x.enviado_em is not null;
        j := j || jsonb_build_object('livre', e.rodada_id is null and coalesce(r.estado = 'aberta', false) or exists (select 1 from acomp_rodadas q join acomp_envios x on x.rodada_id = q.id and x.registro = v_reg and x.enviado_em is null where q.ferramenta = f.chave and q.estado = 'aberta'));
        if e.rodada_id is not null then j := j || jsonb_build_object('situacao', 'enviado', 'titulo', r.titulo, 'enviado_em', e.enviado_em); end if;
      end if;
      j := j || jsonb_build_object('envios', coalesce((select jsonb_agg(jsonb_build_object('titulo', q.titulo, 'situacao', public.acomp_situacao(q, x), 'enviado_em', x.enviado_em) order by q.referencia desc) from acomp_envios x join acomp_rodadas q on q.id = x.rodada_id and q.estado in ('aberta', 'encerrada') where x.registro = v_reg and q.ferramenta = f.chave), '[]'::jsonb));
    elsif f.chave = 'recadastro' then
      j := j || jsonb_build_object('minha', true, 'href', '#/conta/recadastro', 'enviado_em', (public.cadastro_ultima(v_reg)).confirmado_em);
      select * into d from public.recadastro_devido(v_reg);
      if found then j := j || jsonb_build_object('titulo', d.titulo, 'prazo', d.prazo, 'situacao', case when public.recadastro_concluir(v_reg) then 'enviado' when public.acomp_dispensado('recadastro', d.campanha, v_reg) then 'dispensado' when now() > d.prazo then 'vencido' else 'pendente' end); end if;
    else
      select count(*) into n from patrimonio_campanha_itens i join patrimonio_campanhas c on c.id = i.campanha_id and c.estado = 'aberta' where i.designado = v_reg and i.situacao is null;
      j := j || jsonb_build_object('minha', true, 'href', '#/patrimonio/inventario', 'faltam', n, 'situacao', case when n > 0 then 'pendente' else 'nenhuma' end,
        'prazo', (select min(c.termina_em) from patrimonio_campanhas c join patrimonio_campanha_itens i on i.campanha_id = c.id where c.estado = 'aberta' and i.designado = v_reg and i.situacao is null));
    end if;
    v := v || j;
  end loop;
  return jsonb_build_object('status', 'ok', 'gere', public.acomp_administra(), 'pessoal', public.acomp_gere(), 'sou_gestor', v_lid, 'ferramentas', v);
end $$;

-- ============================================================
-- 6. PERMISSÕES
-- ============================================================
do $$ declare n text; begin
  foreach n in array array['acomp_administra()', 'acomp_barrado(boolean)', 'acomp_barrado_pessoal()', 'acomp_espontanea(text)', 'reporte_semana_suspensa(date)'] loop execute format('revoke all on function public.%s from public, anon, authenticated', n); end loop;
end $$;
-- a semana corrente pode ter sido fechada só porque a ferramenta estava inativa
select public.reporte_semana_ajustar(public.acomp_segunda(public.acomp_hoje()));
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values ('3.1.1_3_ferramentas_para_todos',
  'SOMA 3.1.1: ferramentas de acompanhamento visíveis a toda a equipe, abertas mesmo inativas, com rodada espontânea da PCM e da PERMA, e gestão também por quem administra o portal')
on conflict (id) do nothing;
