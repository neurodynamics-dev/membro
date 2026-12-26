-- Teste da 3.0.0: quem pede e também decide, duas pessoas ao mesmo tempo
-- (conexões de verdade, por dblink) e a carga: 500 pessoas, 5.000 acessos,
-- 2.000 pedidos. Rode por testes/3.0.0_rodar.sh.
\ir 3.0.0_gente.sql
create extension if not exists dblink;
do $$
declare r jsonb; v_id text; a integer[];
begin
  raise notice 'O próprio pedido, por papel';
  r := como(40, 'pedido_abrir(''{"servico":"outro","dados":{"descricao":"Uma carta para mim"}}'')'); v_id := r ->> 'id';
  perform ok((select aprovadores from solicitacao_etapas where solicitacao_id::text = v_id) = array[17], 'pedido de quem é do Pessoal vai a outra pessoa do Pessoal');
  perform ok(st(como(40, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'pessoal', 'decisao', 'aprovar')))) = 'proprio_pedido' and st(como(40, format('pessoal_solicitacao_decidir(%L)', jsonb_build_object('solicitacao_id', v_id, 'decisao', 'aprovada')))) in ('proprio_pedido', 'usar_fluxo'), 'e ele não decide, nem pela função antiga');
  r := como(521, 'pedido_abrir(''{"servico":"acesso","item_id":"cofrinho","motivo":"Também preciso"}'')'); v_id := r ->> 'id';
  perform ok(not exists (select 1 from solicitacao_etapas where solicitacao_id::text = v_id and 521 = any(aprovadores)), 'a dona que pede o próprio sistema não está em nenhuma etapa');
  perform ok(st(como(521, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar')))) = 'proprio_pedido', 'nem decide');
  r := como(501, 'pedido_abrir(''{"servico":"acesso","item_id":"forja","motivo":"Para a Célia","para_registro":511}'')'); v_id := r ->> 'id';
  if v_id is not null then
    perform ok(st(como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar')))) = 'proprio_pedido' and st(como(511, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar')))) = 'proprio_pedido', 'pedido para outra pessoa: nem quem pediu nem quem recebe decide');
  else perform ok(false, 'o gestor pede por alguém da equipe: ' || r::text); end if;
  r := como(4, 'pedido_abrir(''{"servico":"acesso","item_id":"nave","motivo":"Teste da missão"}'')'); v_id := r ->> 'id';
  perform ok(st(como(4, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'dono', 'decisao', 'aprovar')))) = 'ok', 'só o admin decide o próprio');
  r := como(4, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'pessoal', 'decisao', 'aprovar')));
  perform ok(st(r) <> 'ok' and (select status from portal_solicitacoes where id::text = v_id) in ('aberta', 'em_analise'), 'mas, em sistema crítico, nem ele confirma as duas etapas: ' || st(r));
  perform ok(st(como(255, 'caixa_minha()')) in ('ok', 'sem_ficha', 'conta_bloqueada'), 'a conta técnica sem ficha não quebra');
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"nave","motivo":"Teste da missão"}'')'); v_id := r ->> 'id';
  perform ok(coalesce(st(como(255, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'dono', 'decisao', 'aprovar')))), '') <> 'ok', 'e não confirma um crítico');
end $$;

-- ============================================================
-- Ao mesmo tempo
-- ============================================================
create table t_juntos (rodada integer, id text, a jsonb, b jsonb);
insert into t_juntos (rodada, id) select n, como(512, format('pedido_abrir(%L)', jsonb_build_object('servico', 'outro', 'dados', jsonb_build_object('descricao', 'Pedido de teste ' || n)))) ->> 'id' from generate_series(1, 12) n;
insert into t_juntos (rodada, id) select 100, como(17, 'convite_criar(''{"registro":551,"email":"outra@fora.test"}'')') ->> 'link';
do $$
declare x record; q text; v_ok integer := 0; v_ja integer := 0; c text := format('dbname=%s host=%s port=%s user=%s', current_database(), split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_user); r1 jsonb; r2 jsonb;
begin
  raise notice 'Duas pessoas, duas conexões, a mesma etapa';
  perform dblink_connect('um', c); perform dblink_connect('dois', c);
  for x in select * from t_juntos where rodada < 100 order by rodada loop
    q := format('select como(%%s, %L)', format('pedido_decidir(%L)', jsonb_build_object('id', x.id, 'etapa', 'pessoal', 'decisao', case when x.rodada % 2 = 0 then 'aprovar' else 'recusar' end, 'nota', 'Rodada ' || x.rodada)));
    perform dblink_send_query('um', format(q, 17)); perform dblink_send_query('dois', format(q, 40));
    select t.j into r1 from dblink_get_result('um') t(j jsonb); perform * from dblink_get_result('um') t(j jsonb);
    select t.j into r2 from dblink_get_result('dois') t(j jsonb); perform * from dblink_get_result('dois') t(j jsonb);
    v_ok := v_ok + (st(r1) = 'ok')::int + (st(r2) = 'ok')::int; v_ja := v_ja + (st(r1) = 'ja_decidida')::int + (st(r2) = 'ja_decidida')::int;
  end loop;
  perform ok(v_ok = 12 and v_ja = 12, format('doze rodadas: %s decidiram, %s receberam "já decidida"', v_ok, v_ja));
  perform ok((select max(n) from (select count(*) n from solicitacao_eventos v join t_juntos t on t.id = v.solicitacao_id::text where v.tipo in ('aprovou', 'recusou') group by t.id) z) = 1, 'uma decisão por pedido na linha do tempo');
  select substring(id from 'convite=([0-9a-f]+)$') as t into x from t_juntos where rodada = 100;
  q := format('select como(991, %L)', format('convite_aceitar(%L)', x.t));
  perform dblink_send_query('um', q); perform dblink_send_query('dois', q);
  select t.j into r1 from dblink_get_result('um') t(j jsonb); perform * from dblink_get_result('um') t(j jsonb);
  select t.j into r2 from dblink_get_result('dois') t(j jsonb); perform * from dblink_get_result('dois') t(j jsonb);
  perform ok(array[st(r1), st(r2)] <@ array['ok', 'usado'] and st(r1) <> st(r2), 'dois cliques no mesmo convite: um entra, o outro recebe "usado"');
  perform dblink_disconnect('um'); perform dblink_disconnect('dois');
end $$;

-- ============================================================
-- A carga
-- ============================================================
\o /dev/null
set client_min_messages = warning;
insert into membros (registro, nome, status, cargo, grupos, gestor_registro, email_nro, data_ingresso)
select 1000 + n, 'Pessoa ' || n, 'Ativo', 'Pesquisadora', array[(array['Sinais', 'Órtese', 'Comunicação', 'NRO_PROJECTS'])[1 + n % 4]], case when n <= 25 then 4 else 1000 + 1 + n % 25 end, 'p' || n || '@nro.test', '2025-01-01' from generate_series(1, 500) n;
insert into perfis (id, email, papel, registro, nome) select uid(1000 + n), 'p' || n || '@nro.test', 'leitura', 1000 + n, 'Pessoa ' || n from generate_series(1, 500) n;
insert into itens_de_acesso (nome, chave, tipo, categoria, sensibilidade, provisao, dono_registro, dono_grupo_id, niveis)
select 'Sistema ' || n, 'sistema-' || n, 'sistema', 'sistema', (array['aberto', 'interno', 'restrito'])[1 + n % 3], 'manual', 1000 + 1 + n % 25, gid('NRO_PROJECTS'), (select niveis from itens_de_acesso where chave = 'forja') from generate_series(1, 60) n;
insert into acessos_concedidos (registro, item_id, ativo, situacao, nivel, vence_em, origem, concedido_em)
select 1000 + n, s.id, true, 'ativo', 'leitura', now() + make_interval(days => 5 + (n * 7 + s.o) % 200), 'direto', current_date - 30
  from generate_series(1, 500) n cross join lateral (select id, row_number() over (order by chave)::int o from itens_de_acesso where chave like 'sistema-%') s where (s.o + n) % 6 = 0;
update acessos_concedidos set situacao = 'retirando', ativo = false, encerrado_em = now(), retirar_ate = now() + interval '1 day' where registro > 1000 and registro % 25 = 0;
insert into portal_solicitacoes (numero, protocolo, registro, tipo, titulo, dados, servico, item_id, nivel, motivo, status, etapa_atual, criado_em, fluxo) overriding system value
select 50000 + n, 'SOL26-' || (50000 + n), 1001 + n % 500, 'acesso', 'Sistema ' || (1 + n % 60), '{}', 'acesso', iid('sistema-' || (1 + n % 60)), 'leitura', 'Preciso para o trabalho', case when n % 4 = 0 then 'aberta' when n % 4 = 1 and n % 8 = 1 then 'aprovada' else 'concluida' end, case when n % 4 = 0 then 'gestor' end, now() - make_interval(hours => n % 900), '{"id":null,"nome":"Gestor","etapas":[]}'
  from generate_series(1, 2000) n;
insert into solicitacao_etapas (solicitacao_id, ordem, chave, nome, quem, aprovadores, regra, sla_horas, estado, aberta_em, vence_em, decidida_por, decidida_em)
select s.id, 1, 'gestor', 'Gestor', '{"tipo":"gestor"}', array[coalesce(m.gestor_registro, 4)], 'um', 48, case when s.status = 'aberta' then 'aberta' else 'aprovada' end, s.criado_em, horas_uteis(s.criado_em, 48), case when s.status <> 'aberta' then m.gestor_registro end, case when s.status <> 'aberta' then s.criado_em + interval '3 hours' end
  from portal_solicitacoes s join membros m on m.registro = s.registro where s.numero > 50000;
insert into solicitacao_eventos (solicitacao_id, tipo, autor, texto) select id, 'criou', registro, 'x' from portal_solicitacoes where numero > 50000;
analyze;
\o
set client_min_messages = notice;
do $$
declare x record; t0 timestamptz; v double precision[]; m double precision; r jsonb; k integer;
begin
  raise notice 'A carga: % pessoas, % acessos, % pedidos', (select count(*) from membros), (select count(*) from acessos_concedidos), (select count(*) from portal_solicitacoes);
  perform ok((select count(*) from membros) >= 500 and (select count(*) from acessos_concedidos) >= 5000 and (select count(*) from portal_solicitacoes) >= 2000, 'o tamanho combinado');
  perform ok(not exists (select 1 from membros p cross join itens_de_acesso i where p.registro in (4, 17, 44, 501, 511, 521, 522, 531, 1002, 1003, 1300) and (p.registro = any(sistema_donos(i.id))) is distinct from (i.id = any(sistemas_da_pessoa(p.registro)))), 'de quem é cada sistema: as duas perguntas dão a mesma resposta');
  for x in select * from (values ('caixa_minha, membro', 1300, 'caixa_minha()'), ('caixa_minha, gestor e dono de sistemas', 1002, 'caixa_minha()'), ('caixa_minha, Pessoal', 17, 'caixa_minha()'), ('caixa_minha, admin', 4, 'caixa_minha()'), ('caixa_minha, liderança', 42, 'caixa_minha()'),
      ('pedidos_atendimento, Pessoal', 17, 'pedidos_atendimento(null)'), ('pedidos_atendimento, gestor', 1002, 'pedidos_atendimento(null)'), ('pedidos_atendimento, todos', 17, 'pedidos_atendimento(''{"estado":"todos"}'')'), ('pedidos_meus', 1300, 'pedidos_meus(null)'),
      ('diretorio', 1300, 'diretorio(''{}'')'), ('diretorio, busca', 1300, 'diretorio(''{"busca":"pessoa 4"}'')'), ('sistema_ver, dono', 1002, 'sistema_ver(''sistema-1'')'), ('sistema_ver, Pessoal', 17, 'sistema_ver(''sistema-1'')'),
      ('sistemas_lista', 17, 'sistemas_lista()'), ('acessos_meus', 1300, 'acessos_meus()'), ('pessoa_ver, Pessoal', 17, 'pessoa_ver(1300)')) y(nome, reg, q) loop
    v := '{}';
    for k in 1..7 loop t0 := clock_timestamp(); r := como(x.reg, x.q); v := v || extract(epoch from clock_timestamp() - t0) * 1000; end loop;
    select percentile_cont(0.5) within group (order by z) into m from unnest(v) z;
    raise notice 'tempo % ms  %', round(m::numeric, 1), x.nome;
    if st(r) <> 'ok' then perform ok(false, x.nome || ' ' || r::text); end if;
    perform ok(m < 50, x.nome || ' em menos de 50 ms');
  end loop;
  t0 := clock_timestamp(); r := rotina_acessos(); raise notice 'tempo % ms  a rotina inteira', round((extract(epoch from clock_timestamp() - t0) * 1000)::numeric, 1);
  perform ok(st(r) = 'ok', 'a rotina com a carga');
end $$;
