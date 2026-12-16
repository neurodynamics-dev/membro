\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste da 2.39.0 — os conectores de IA: o rastro via_conector e os
-- limites. Rode num banco com a cadeia da 2.31.1 (esqueleto, Storage,
-- 15.0 a 24.0 pelo testes/preparar-base.sh, esqueleto da agenda, 28.0,
-- 2.31.1), a 2.17.0, a 30.0 e a 2.39.0.
-- O pedido "do conector" é o request.jwt.claims com client_id, como o
-- PostgREST põe quando chega um token OAuth do Supabase Auth.
-- ============================================================
create or replace function ok(cond boolean, txt text) returns void language plpgsql as $$
begin
  if cond then raise notice '  ok   %', txt;
  else raise exception 'FALHOU: %', txt; end if;
end $$;
create or replace function eu(p_reg integer, p_conector text default null) returns void language plpgsql as $$
begin
  perform set_config('teste.registro', coalesce(p_reg::text, ''), false);
  perform set_config('teste.papel', 'leitura', false);
  perform set_config('request.jwt.claims',
    case when p_conector is null then json_build_object('sub', 'u' || p_reg, 'role', 'authenticated')::text
         else json_build_object('sub', 'u' || p_reg, 'role', 'authenticated', 'client_id', p_conector)::text end, false);
end $$;
create or replace function gid(p_nome text) returns integer language sql as $$ select id from grupos where nome = p_nome $$;
-- o "erro esperado": devolve a mensagem, ou null se não houve erro
create or replace function erro_de(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return null; exception when others then return sqlerrm; end $$;

-- O Auth do Supabase, só o pedaço que o rótulo lê
create schema if not exists auth;
create table if not exists auth.oauth_clients (id uuid primary key, client_name text);
insert into auth.oauth_clients values ('11111111-1111-1111-1111-111111111111', 'Muse') on conflict do nothing;

do $$
declare r jsonb; v_cod text; v_id uuid; v_ev uuid; v_msg text;
begin
  raise notice 'Quem está chamando';
  perform eu(17);
  perform ok(conector_atual() is null, 'sessão do portal: sem conector');
  perform ok(conector_rotulo() is null, 'e sem rótulo');
  perform eu(17, '11111111-1111-1111-1111-111111111111');
  perform ok(conector_atual() = '11111111-1111-1111-1111-111111111111', 'token do conector: o client_id');
  perform ok(conector_rotulo() = 'Muse', 'e o nome com que ele se registrou');
  perform eu(17, 'desconhecido');
  perform ok(conector_rotulo() = 'conector', 'cliente que não está no Auth: "conector"');
  perform set_config('request.jwt.claims', '', false);
  perform ok(conector_atual() is null, 'sem claims (cron, service role por fora): nulo');

  raise notice 'O rastro nos cartões';
  perform eu(17, '11111111-1111-1111-1111-111111111111');
  r := atividade_criar(jsonb_build_object('grupo_id', gid('Órtese'), 'titulo', 'Cartão pelo Muse', 'responsavel', 4));
  perform ok(r->>'status' = 'ok', 'o conector cria o cartão pela função de sempre');
  v_cod := r->>'codigo'; v_id := (r->>'id')::uuid;
  perform ok((select via_conector from atividades where id = v_id) = 'Muse', 'o cartão guarda via Muse');
  perform ok((select bool_and(via_conector = 'Muse') from atividade_log where atividade_id = v_id),
             'e cada linha do histórico também ("criou", "atribuiu")');
  r := atividade_comentar(jsonb_build_object('atividade_id', v_id, 'corpo', 'Comentário do assistente'));
  perform ok((select via_conector from atividade_comentarios where id = (r->>'id')::uuid) = 'Muse', 'o comentário também');

  perform eu(17);
  r := atividade_editar(jsonb_build_object('id', v_id, 'status', 'fazendo'));
  perform ok((select via_conector from atividades where id = v_id) is null, 'a pessoa mexeu pelo portal: a última escrita é dela');
  perform ok((select via_conector from atividade_log where atividade_id = v_id and tipo = 'moveu') is null,
             'e a linha do histórico dessa mudança fica sem "via"');
  perform ok((select count(*) from atividade_log where atividade_id = v_id and via_conector = 'Muse') = 3,
             'as linhas antigas (criou, atribuiu, comentou) continuam dizendo que foram do Muse');

  raise notice 'As regras continuam as do banco';
  perform eu(23, '11111111-1111-1111-1111-111111111111');   -- Diego, da Comunicação
  r := atividade_criar(jsonb_build_object('grupo_id', gid('Órtese'), 'titulo', 'Não devia'));
  perform ok(r->>'status' = 'sem_permissao', 'pelo conector, quem não é do grupo também não cria cartão nele');

  raise notice 'O rastro na agenda';
  perform eu(17, '11111111-1111-1111-1111-111111111111');
  r := agenda_evento_salvar(jsonb_build_object('titulo', 'Reunião marcada pelo Muse', 'data', current_date + 3,
         'hora_inicio', '10:00', 'hora_fim', '11:00', 'obrigatorios', jsonb_build_array(4, 11)));
  perform ok(r->>'status' = 'ok', 'o conector cria o evento');
  v_ev := (r->>'id')::uuid;
  perform ok((select via_conector from eventos where id = v_ev) = 'Muse', 'o evento guarda via Muse');
  perform eu(4, '11111111-1111-1111-1111-111111111111');
  r := agenda_responder(v_ev, 'vou');
  perform ok((select via_conector from evento_participantes where evento_id = v_ev and registro = 4) = 'Muse',
             'a resposta ao convite pelo conector também');
  r := agenda_marco_salvar(jsonb_build_object('titulo', 'Entrega', 'data_inicio', current_date + 5, 'pessoal', true));
  perform ok((select via_conector from calendario_itens where id = (r->>'id')::uuid) = 'Muse', 'o marco pessoal');
  r := agenda_ausencia_salvar(jsonb_build_object('inicio', now() + interval '1 day', 'fim', now() + interval '1 day 2 hours'));
  perform ok((select via_conector from agenda_ausencias where id = (r->>'id')::uuid) = 'Muse', 'a ausência');

  raise notice 'Convidados por evento';
  perform eu(17, '11111111-1111-1111-1111-111111111111');
  insert into membros (registro, nome, grupos, status)
    select 100 + g, 'Pessoa ' || g, '{Multidão}', 'Ativo' from generate_series(1, 40) g;
  v_msg := erro_de($q$select agenda_evento_salvar(jsonb_build_object('titulo', 'Todo mundo', 'data', current_date + 4,
             'obrigatorios', (select jsonb_agg(registro) from membros where registro between 101 and 140)))$q$);
  perform ok(v_msg like 'limite_conector:%30 convidados%', 'pelo conector, evento com 40 convidados é recusado: ' || coalesce(v_msg, '(sem erro)'));
  perform ok(not exists (select 1 from eventos where titulo = 'Todo mundo'), 'e nada fica gravado');
  v_msg := erro_de($q$select agenda_evento_salvar(jsonb_build_object('titulo', 'Equipe toda', 'data', current_date + 4, 'todos', true))$q$);
  perform ok(v_msg like 'limite_conector:%', '"a equipe toda" também passa do limite');
  r := agenda_evento_salvar(jsonb_build_object('titulo', 'Trinta', 'data', current_date + 4,
         'obrigatorios', (select jsonb_agg(registro) from membros where registro between 101 and 130)));
  perform ok(r->>'status' = 'ok', '30 convidados (mais quem organiza) passam');
  v_msg := erro_de($q$select agenda_evento_salvar(jsonb_build_object('titulo', 'Externos', 'data', current_date + 4,
             'externos', (select jsonb_agg(jsonb_build_object('email', 'p' || g || '@fora.dev')) from generate_series(1, 11) g)))$q$);
  perform ok(v_msg like 'limite_conector:%de fora%', 'e no máximo 10 convidados de fora');

  perform eu(17);
  r := agenda_evento_salvar(jsonb_build_object('titulo', 'Todo mundo pelo portal', 'data', current_date + 4,
         'obrigatorios', (select jsonb_agg(registro) from membros where registro between 101 and 140)));
  perform ok(r->>'status' = 'ok', 'pelo portal, o mesmo evento grande passa (o limite é só do conector)');
end $$;

do $$
declare r jsonb; v_msg text; i integer;
begin
  raise notice 'Cartões por hora';
  perform eu(11, '11111111-1111-1111-1111-111111111111');   -- Bruno, de Sinais
  for i in 1..30 loop
    r := atividade_criar(jsonb_build_object('grupo_id', gid('Sinais'), 'titulo', 'Laço ' || i));
  end loop;
  perform ok((select count(*) from atividades where criado_por = 11 and via_conector is not null) = 30, '30 cartões numa hora passam');
  v_msg := erro_de($q$select atividade_criar(jsonb_build_object('grupo_id', gid('Sinais'), 'titulo', 'O 31º'))$q$);
  perform ok(v_msg like 'limite_conector:%30 cartões%', 'o 31º é recusado: ' || coalesce(v_msg, '(sem erro)'));
  perform eu(11);
  r := atividade_criar(jsonb_build_object('grupo_id', gid('Sinais'), 'titulo', 'Pelo portal'));
  perform ok(r->>'status' = 'ok', 'pelo portal a pessoa continua criando');
  perform eu(4, '11111111-1111-1111-1111-111111111111');
  r := atividade_criar(jsonb_build_object('grupo_id', gid('Órtese'), 'titulo', 'De outra pessoa'));
  perform ok(r->>'status' = 'ok', 'o limite é por pessoa: a Ana, pelo conector, cria');
  update atividades set criado_em = now() - interval '2 hours' where criado_por = 11 and via_conector is not null;
  perform eu(11, '11111111-1111-1111-1111-111111111111');
  r := atividade_criar(jsonb_build_object('grupo_id', gid('Sinais'), 'titulo', 'Uma hora depois'));
  perform ok(r->>'status' = 'ok', 'passada a hora, volta a criar');
end $$;

do $$
declare r jsonb; v_msg text; i integer;
begin
  raise notice 'Eventos por hora (série conta como um)';
  perform eu(23, '11111111-1111-1111-1111-111111111111');
  r := agenda_evento_salvar(jsonb_build_object('titulo', 'Semanal', 'data', current_date + 1,
         'recorrencia', 'Semanal', 'repetir_ate', current_date + 120));
  perform ok((r->>'ocorrencias')::integer > 10, 'uma série semanal de ' || (r->>'ocorrencias') || ' encontros');
  for i in 1..19 loop
    r := agenda_evento_salvar(jsonb_build_object('titulo', 'Evento ' || i, 'data', current_date + 2));
  end loop;
  perform ok(r->>'status' = 'ok', 'a série e mais 19 eventos: 20 numa hora');
  v_msg := erro_de($q$select agenda_evento_salvar(jsonb_build_object('titulo', 'O 21º', 'data', current_date + 2))$q$);
  perform ok(v_msg like 'limite_conector:%20 eventos%', 'o 21º é recusado');
end $$;

do $$
declare r jsonb; v_msg text; i integer; v_html text := '<p>Olá</p>';
begin
  raise notice 'E-mail: só a Liderança';
  if to_regprocedure('public.email_aviso_enviar(jsonb)') is null then
    raise notice '  (sem a 30.0 neste banco: pulado)'; return;
  end if;
  perform eu(17, '11111111-1111-1111-1111-111111111111');
  r := email_aviso_enviar(jsonb_build_object('assunto', 'Teste', 'html', v_html, 'remetente_nome', 'P&D | NeuroDynamics', 'registros', jsonb_build_array(4)));
  perform ok(r->>'status' = 'sem_permissao', 'membro comum, pelo conector: não manda e-mail');
  perform set_config('teste.papel', 'pessoal', false);
  r := email_aviso_enviar(jsonb_build_object('assunto', 'Teste', 'html', v_html, 'remetente_nome', 'P&D | NeuroDynamics', 'registros', jsonb_build_array(4)));
  perform ok(r->>'status' = 'sem_permissao', 'nem o Depto. de Pessoal: o aviso por e-mail é da Liderança');
  perform set_config('teste.papel', 'lideranca', false);
  r := email_aviso_enviar(jsonb_build_object('assunto', 'Reunião amanhã', 'html', v_html, 'remetente_nome', 'P&D | NeuroDynamics',
         'grupos', jsonb_build_array(gid('Órtese'))));
  perform ok(r->>'status' = 'ok' and (r->>'destinatarios')::integer = 2, 'Liderança manda para um grupo (2 pessoas na Órtese): ' || r::text);
  perform ok((select via_conector from email_programados where id = (r->>'id')::uuid) = 'Muse', 'e o e-mail guarda via Muse');
  perform ok((select enviar_em <= now() and status = 'programado' from email_programados where id = (r->>'id')::uuid), 'na fila, para agora');
  r := email_aviso_enviar(jsonb_build_object('assunto', 'Sem destino', 'html', v_html, 'remetente_nome', 'X'));
  perform ok(r->>'status' = 'invalido' and r->>'campo' = 'destino', 'sem destino: recusado');
  for i in 2..5 loop
    r := email_aviso_enviar(jsonb_build_object('assunto', 'Aviso ' || i, 'html', v_html, 'remetente_nome', 'X', 'registros', jsonb_build_array(4)));
  end loop;
  v_msg := erro_de($q$select email_aviso_enviar(jsonb_build_object('assunto', 'O sexto', 'html', '<p>x</p>', 'remetente_nome', 'X', 'registros', jsonb_build_array(4)))$q$);
  perform ok(v_msg like 'limite_conector:%5 e-mails%', 'pelo conector, até 5 e-mails por hora');
  perform eu(17); perform set_config('teste.papel', 'lideranca', false);
  r := email_aviso_enviar(jsonb_build_object('assunto', 'Pelo portal', 'html', v_html, 'remetente_nome', 'X', 'registros', jsonb_build_array(4)));
  perform ok(r->>'status' = 'ok', 'pelo portal, sem esse limite');
end $$;

do $$
declare v_msg text; v_ana uuid; v_diego uuid;
begin
  raise notice 'Artes: só quem entra no Studio';
  if to_regprocedure('public.studio_pode_acessar()') is null then
    raise notice '  (sem a 23.0 neste banco: pulado)'; return;
  end if;
  perform ok((select public from storage.buckets where id = 'conector-artes'), 'o bucket existe e é de leitura pública (o link vai para o WhatsApp)');
  update studio_config set grupos_acesso = array[gid('Comunicação')], grupos_aprovadores = '{}';
  select id into v_ana from perfis where registro = 17;
  select id into v_diego from perfis where registro = 23;
  if v_ana is null then v_ana := gen_random_uuid(); insert into perfis (id, registro) values (v_ana, 17); end if;
  if v_diego is null then v_diego := gen_random_uuid(); insert into perfis (id, registro) values (v_diego, 23); end if;
end $$;

-- as políticas do Storage só valem para quem não é dono da tabela: troca de papel
grant execute on all functions in schema public to authenticated;
grant select on all tables in schema public to authenticated;
do $$
declare v_ana uuid := (select id from perfis where registro = 17); v_diego uuid := (select id from perfis where registro = 23);
begin
  perform set_config('teste.v_ana', v_ana::text, false);
  perform set_config('teste.v_diego', v_diego::text, false);
end $$;
set role authenticated;
do $$
declare v_msg text; v_ana text := current_setting('teste.v_ana'); v_diego text := current_setting('teste.v_diego');
begin
  -- Carla (17), da Órtese, não entra no Studio
  perform eu(17, '11111111-1111-1111-1111-111111111111'); perform set_config('teste.uid', v_ana, false);
  perform ok(not studio_pode_acessar(), 'Carla não entra no Studio');
  v_msg := erro_de(format($q$insert into storage.objects (bucket_id, name) values ('conector-artes', '%s/convite.png')$q$, v_ana));
  perform ok(v_msg is not null, 'e não grava arte no bucket, nem na própria pasta: ' || coalesce(v_msg, '(gravou!)'));
  -- Diego (23), da Comunicação, entra
  perform eu(23, '11111111-1111-1111-1111-111111111111'); perform set_config('teste.uid', v_diego, false);
  perform ok(studio_pode_acessar(), 'Diego entra no Studio');
  v_msg := erro_de(format($q$insert into storage.objects (bucket_id, name) values ('conector-artes', '%s/convite.png')$q$, v_diego));
  perform ok(v_msg is null, 'e grava a arte na pasta dele: ' || coalesce(v_msg, 'ok'));
  v_msg := erro_de(format($q$insert into storage.objects (bucket_id, name) values ('conector-artes', '%s/outra.png')$q$, v_ana));
  perform ok(v_msg is not null, 'mas não na pasta de outra pessoa');
end $$;
reset role;

do $$ begin
  raise notice 'A migração roda de novo';
end $$;
\i 2.39.0_conectores.sql
do $$ begin
  perform ok((select count(*) from pg_trigger where tgname = 'conector_marcar') >= 7, 'os gatilhos do rastro continuam, um por tabela');
  perform ok((select count(*) from migracoes where id = '2.39.0_conectores') = 1, 'e a migração está registrada uma vez');
end $$;
