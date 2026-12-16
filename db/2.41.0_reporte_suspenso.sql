begin;

-- ============================================================
-- 2.41.0: suspender o reporte semanal (férias, recesso)
--
-- reporte_config ganha suspenso_desde e suspenso_ate (semanas, pela
-- segunda-feira; suspenso_ate nulo = até alguém retomar). Numa semana
-- suspensa:
--   - o ciclo continua existindo (as telas e o painel dependem dele),
--     mas nasce fechado e sem o aviso "Reporte semanal disponível";
--   - a cobrança (o aviso do dia do prazo e a tela obrigatória depois
--     dele) não aparece;
--   - um ciclo que já existia continua aberto para quem quiser enviar.
-- reporte_configurar aceita as duas datas; mandar suspenso_desde nulo
-- retoma o reporte.
-- ============================================================

alter table public.reporte_config
  add column if not exists suspenso_desde date,
  add column if not exists suspenso_ate date;
comment on column public.reporte_config.suspenso_desde is
  'Primeira semana (segunda-feira) com o reporte suspenso (2.41.0); nulo = reporte ativo.';
comment on column public.reporte_config.suspenso_ate is
  'Última semana (segunda-feira) suspensa; nulo = suspenso até alguém retomar (2.41.0).';

-- a semana (segunda-feira) está suspensa?
create or replace function public.reporte_suspenso(p_semana date default null)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select c.suspenso_desde is not null
       and d >= date_trunc('week', c.suspenso_desde)::date
       and (c.suspenso_ate is null or d <= date_trunc('week', c.suspenso_ate)::date)
      from reporte_config c
     cross join lateral (select coalesce(p_semana, date_trunc('week', now() at time zone 'America/Sao_Paulo')::date) as d) s
     where c.id), false)
$$;
grant execute on function public.reporte_suspenso(date) to authenticated, service_role;

create or replace function public.reporte_ciclo_materializar()
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare d date := date_trunc('week', now() at time zone 'America/Sao_Paulo')::date;
  c reporte_config; v uuid; novo boolean; lider boolean;
  susp boolean := public.reporte_suspenso(date_trunc('week', now() at time zone 'America/Sao_Paulo')::date);
begin
  select * into c from reporte_config where id;
  lider := c.modelo_lider_desde is not null and d >= c.modelo_lider_desde;
  if lider then
    insert into reporte_ciclos (semana, prazo, reuniao_em, fecha_em, modelo, fechado)
    values (d, (d + c.dia_prazo + c.hora_prazo) at time zone 'America/Sao_Paulo',
               (d + c.dia_reuniao + c.hora_reuniao) at time zone 'America/Sao_Paulo',
               (d + 7)::timestamp at time zone 'America/Sao_Paulo', 'lider', susp)
    on conflict (semana) do nothing;
    novo := found;
    -- um ciclo desta semana criado pela regra antiga e ainda sem reporte vira do modelo novo
    update reporte_ciclos set modelo = 'lider',
           prazo = (d + c.dia_prazo + c.hora_prazo) at time zone 'America/Sao_Paulo',
           reuniao_em = (d + c.dia_reuniao + c.hora_reuniao) at time zone 'America/Sao_Paulo',
           fecha_em = (d + 7)::timestamp at time zone 'America/Sao_Paulo'
     where semana = d and modelo = 'frente' and not exists (select 1 from reportes r where r.ciclo_id = reporte_ciclos.id);
    select id into v from reporte_ciclos where semana = d;
    if novo and not susp then
      perform notificar(array(select l from reporte_lideres() l where not ausencia_em(l, now())),
        'reporte_aberto', 'Reporte semanal disponível',
        'Preencha até sexta, 16h, a hora da reunião da gerência.', '#/servicos/reporte');
    end if;
    return v;
  end if;
  -- regra antiga (por frente), até a ativação
  insert into reporte_ciclos (semana, prazo, reuniao_em, fechado)
  values (d, (d + c.dia_prazo + c.hora_prazo) at time zone 'America/Sao_Paulo',
          ((d + 7) + c.dia_reuniao + c.hora_reuniao) at time zone 'America/Sao_Paulo', susp) on conflict do nothing;
  novo := found;
  select id into v from reporte_ciclos where semana = d;
  insert into reporte_frentes (grupo_id, responsavel)
  select g.id, r from grupos g cross join lateral unnest(g.responsaveis) r
    join membros m on m.registro = r where g.ativo and m.status in ('Ativo', 'Em pausa / avaliação')
     and exists (select 1 from grupo_papeis gp join grupos gl on gl.id = gp.grupo_id
                  where gp.papel = 'lideranca' and gl.ativo and esta_no_grupo(gl.id, r))
  on conflict do nothing;
  if novo and not susp then perform notificar(array(select distinct responsavel from reporte_frentes f join grupos g on g.id = f.grupo_id
      where f.ativo and g.ativo and f.responsavel = any(g.responsaveis)), 'reporte_aberto', 'Reporte semanal disponível',
      'Preencha as três etapas até o prazo do ciclo.', '#/equipe/reporte'); end if;
  return v;
end $function$;

create or replace function public.reporte_cobranca_estado()
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_reg integer := portal_registro_atual(); c reporte_ciclos; v_cid uuid; v_local timestamp := now() at time zone 'America/Sao_Paulo';
  v_aviso timestamptz;
begin
  if not reporte_sou_lider() then return jsonb_build_object('status', 'nenhuma'); end if;
  v_cid := reporte_ciclo_materializar();
  select * into c from reporte_ciclos where id = v_cid;
  if public.reporte_suspenso(c.semana) then
    return jsonb_build_object('status', 'nenhuma', 'motivo', 'suspenso', 'ciclo_id', c.id);
  end if;
  if c.modelo <> 'lider' then return jsonb_build_object('status', 'nenhuma'); end if;
  if exists (select 1 from reporte_cobrancas where ciclo_id = c.id and registro = v_reg)
     or exists (select 1 from reportes where ciclo_id = c.id and autor = v_reg and modelo = 'lider' and enviado_em is not null)
    then return jsonb_build_object('status', 'nenhuma', 'motivo', 'resolvida', 'ciclo_id', c.id); end if;
  if ausencia_em(v_reg, c.prazo) then return jsonb_build_object('status', 'nenhuma', 'motivo', 'ausencia', 'ciclo_id', c.id); end if;
  -- o aviso abre às 7h do dia do prazo
  v_aviso := ((c.prazo at time zone 'America/Sao_Paulo')::date + time '07:00') at time zone 'America/Sao_Paulo';
  return jsonb_build_object('status', case when now() >= c.prazo and now() < c.fecha_em then 'obrigatoria'
                                            when now() >= v_aviso and now() < c.prazo then 'aviso' else 'nenhuma' end,
    'ciclo_id', c.id, 'prazo', c.prazo, 'fecha_em', c.fecha_em, 'agora', now(), 'local', v_local);
end $function$;

create or replace function public.reporte_configurar(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
 if not (conta_ativa() and papel_atual()='admin') then return jsonb_build_object('status','sem_permissao'); end if;
 if p is null or (p->>'dia_prazo') is null or (p->>'hora_prazo') is null or (p->>'dia_reuniao') is null or (p->>'hora_reuniao') is null
 or (p->>'dia_prazo')::integer not between 0 and 6 or (p->>'dia_reuniao')::integer not between 0 and 6
 then return jsonb_build_object('status','invalido'); end if;
 if nullif(p->>'suspenso_desde','') is not null and nullif(p->>'suspenso_ate','') is not null
    and (p->>'suspenso_ate')::date < (p->>'suspenso_desde')::date
 then return jsonb_build_object('status','invalido','campo','suspenso_ate'); end if;
 update reporte_config set dia_prazo=(p->>'dia_prazo')::integer,hora_prazo=(p->>'hora_prazo')::time,
 dia_reuniao=(p->>'dia_reuniao')::integer,hora_reuniao=(p->>'hora_reuniao')::time,
 modelo_lider_desde=coalesce(date_trunc('week',(p->>'modelo_lider_desde')::date)::date,modelo_lider_desde),
 -- a suspensão (2.41.0): só muda quando a tela manda a chave
 suspenso_desde = case when p ? 'suspenso_desde' then date_trunc('week', nullif(p->>'suspenso_desde','')::date)::date else suspenso_desde end,
 suspenso_ate = case when p ? 'suspenso_desde' and nullif(p->>'suspenso_desde','') is null then null
                     when p ? 'suspenso_ate' then date_trunc('week', nullif(p->>'suspenso_ate','')::date)::date else suspenso_ate end
 where id;
 return jsonb_build_object('status','ok');
end $function$;

insert into public.migracoes(id, descricao) values ('2.41.0_reporte_suspenso',
  'Suspender o reporte semanal: reporte_config.suspenso_desde e suspenso_ate; semana suspensa sem aviso, sem cobrança e com o ciclo fechado')
on conflict (id) do nothing;
commit;
