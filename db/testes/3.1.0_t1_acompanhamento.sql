-- Teste da 3.1.0, parte 1: quem gere, as rodadas da PCM e da PERMA, o
-- anonimato, as exceções, o reporte, o recadastro e o inventário.
\ir 3.1.0_gente.sql

do $$
declare x text;
begin
  raise notice 'Quem gere é o grupo do Depto. de Pessoal';
  perform ok(como(17, 'acomp_gere()') = 'true', 'Carla, do grupo, gere');
  perform ok(como(541, 'acomp_gere()') = 'false' and como(4, 'acomp_gere()') = 'false', 'quem só é admin, não');
  perform ok(como(17, 'acomp_gere()', 'um-conector') <> 'true', 'um conector na conta dela, também não');
  foreach x in array array['acomp_painel(''pcm'')', 'acomp_configurar(''{"ferramenta":"pcm","ativa":true}'')', 'acomp_rodada_salvar(''{"ferramenta":"pcm"}'')', 'acomp_rodada_acao(''{}'')', 'acomp_excecao_salvar(''{}'')', 'acomp_excecao_excluir(gen_random_uuid())',
      'acomp_lembrar_agora(''{}'')', 'inventario_acao(''{}'')', 'reporte_semana_salvar(''{}'')', 'reporte_configurar(''{}'')', 'recadastro_campanha_salvar(''{}'')', 'recadastro_campanha_ativar(''a'',''b'',null,true)'] loop
    perform ok(st(como(541, x)) = 'sem_permissao' and st(como(511, x)) = 'sem_permissao', 'fechado a admin e a membro: ' || split_part(x, '(', 1)); end loop;
  perform ok(st(como(511, 'reporte_historico()')) = 'sem_permissao' and st(como(541, 'reporte_historico()')) = 'ok', 'os envios de cada semana: quem consolida, e não a equipe toda');
  perform ok(como(null, 'acomp_inicio()', null, null, 'anon') ->> 'codigo' = '42501', 'sem login, nada');
  foreach x in array array['acomp_respostas', 'acomp_envios', 'acomp_emails', 'acomp_rodadas', 'acomp_excecoes', 'acomp_ferramentas', 'reporte_semanas'] loop
    perform ok(escreve(17, 'select * from ' || x) like 'permission denied%', x || ' não se lê direto'); end loop;
  perform ok(como(511, 'acomp_abrir_rodada(gen_random_uuid())') ->> 'codigo' = '42501' and como(511, 'reporte_lideres()') ->> 'codigo' = '42501', 'as funções de dentro não se chamam de fora');
end $$;

do $$
declare r jsonb; q acomp_rodadas; v uuid; n integer; antes uuid[]; j jsonb;
begin
  raise notice 'PCM: a rodada';
  r := como(17, format('acomp_rodada_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'referencia', acomp_hoje(), 'abre_em', now() - interval '1 minute')));
  perform ok(st(r) = 'ok' and (rodada('pcm')).estado = 'agendada', 'com a ferramenta desligada, a rodada fica agendada');
  perform acomp_rodadas_rotina(); perform ok((rodada('pcm')).estado = 'agendada', 'e a rotina não abre');
  perform ok(st(como(17, format('acomp_rodada_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'referencia', acomp_hoje(), 'abre_em', now() + interval '1 day')))) = 'duplicado', 'uma rodada por mês');
  perform ok(st(como(17, 'acomp_configurar(''{"ferramenta":"pcm","ativa":true,"cfg":{"minimo":2}}'')')) = 'invalido', 'o mínimo de respostas não desce de 3');
  perform ok(st(como(17, 'acomp_configurar(''{"ferramenta":"pcm","ativa":true,"cfg":{"dias_fecha":5}}'')')) = 'ok', 'Carla liga a PCM');
  perform acomp_rodadas_rotina(); q := rodada('pcm');
  perform ok(q.estado = 'aberta' and q.titulo ~ '^[A-ZÇ][a-zç]+ de \d{4}$', 'a rotina abre: ' || q.titulo);
  perform ok(exists (select 1 from acomp_envios where rodada_id = q.id and registro = 511 and sobre = 501) and not exists (select 1 from acomp_envios e join membros m on m.registro = e.registro where e.rodada_id = q.id and not membro_na_equipe(m.status)) and exists (select 1 from acomp_envios e join membros m on m.registro = e.registro where e.rodada_id = q.id and m.gestor_registro is null and e.sobre is null), 'entra toda a equipe, com ou sem gestor');
  perform ok(exists (select 1 from notificacoes where registro = 511 and tipo = 'ferramenta_pcm'), 'e recebe o aviso');
  perform ok(not exists (select 1 from acomp_emails) and jsonb_array_length(acomp_emails_lote()) = 0, 'com a chave desligada, nenhum e-mail');

  raise notice 'PCM: a resposta';
  r := como(511, 'acomp_formulario(''pcm'')');
  perform ok(st(r) = 'ok' and r ->> 'situacao' = 'pendente' and (r -> 'sobre' ->> 'registro')::integer = 501 and jsonb_array_length(r -> 'perguntas') = 9 and r -> 'reuniao' = 'null', 'Célia recebe os blocos da equipe e da gestão, sem o da reunião');
  perform ok(not exists (select 1 from jsonb_array_elements(como((select e.registro from acomp_envios e where e.rodada_id = q.id and e.sobre is null order by 1 limit 1), 'acomp_formulario(''pcm'')') -> 'perguntas') p where p ->> 'bloco' <> 'equipe'), 'quem não tem gestor responde só sobre a equipe');
  r := como(511, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', '{"cuidado":5}'::jsonb)));
  perform ok(st(r) = 'incompleto' and jsonb_array_length(r -> 'faltam') = 6, 'falta resposta: diz quais');
  perform ok(st(como(511, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', resposta('pcm', '9'))))) = 'incompleto', 'nota fora da escala não passa');
  perform ok(st(como(511, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', resposta('pcm', '5', '{"gestao_ajuda":"As conversas de sexta","equipe_melhor":"Um café por semana","reuniao":"5"}'))))) = 'ok', 'Célia envia');
  perform ok(st(como(511, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', resposta('pcm', '1'))))) = 'ja_enviado', 'uma vez só');
  perform ok(st(como(512, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', resposta('pcm', '4', '{"escuta":"na"}'))))) = 'ok', 'Nilo envia, com um "prefiro não responder"');
  perform ok(not exists (select 1 from acomp_respostas where rodada_id = q.id and respostas ? 'reuniao'), 'a nota de um bloco que não é dela não entra');
  perform ok(st(como(23, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', resposta('pcm', '4'))))) <> 'ok', 'quem não está na rodada não responde');

  raise notice 'PCM: a exceção';
  update acomp_rodadas set prazo = now() - interval '1 hour', abre_em = now() - interval '4 days', fecha_em = now() + interval '3 days' where id = q.id;
  j := como(561, 'acomp_estado()') -> 'pendencias' -> 0;
  perform ok((j ->> 'bloqueia')::boolean and j ->> 'ferramenta' = 'pcm', 'passado o prazo, a pendência da Lara bloqueia');
  r := como(17, format('acomp_excecao_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'referencia', q.id, 'registros', '[561]'::jsonb, 'prazo', now() + interval '5 days')));
  v := (r -> 'links' -> 0 ->> 'id')::uuid;
  perform ok(st(r) = 'ok' and v is not null, 'Carla dá outro prazo e recebe o link');
  perform ok((select fecha_em from acomp_rodadas where id = q.id) = now() + interval '5 days', 'a rodada espera por esse prazo');
  perform ok(not (como(561, 'acomp_estado()') -> 'pendencias' -> 0 ->> 'bloqueia')::boolean, 'e a Lara deixa de estar bloqueada');
  perform ok(como(561, format('acomp_link(%L)', v)) ->> 'href' = '#/acompanhamento/pcm', 'o link leva ao formulário');
  perform ok(st(como(511, format('acomp_link(%L)', v))) = 'outra_pessoa' and st(como(511, 'acomp_link(''nada'')')) = 'nao_encontrado', 'na conta de outra pessoa, não abre');
  r := como(17, format('acomp_excecao_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'referencia', q.id, 'registros', '[562]'::jsonb, 'tipo', 'dispensa', 'motivo', 'Prova')));
  perform ok(st(r) = 'ok' and como(562, 'acomp_estado()') -> 'pendencias' = '[]', 'a dispensa tira a pendência');
  r := como(17, 'acomp_painel(''pcm'')');
  perform ok(r -> 'rodada' ->> 'enviados' = '2' and exists (select 1 from jsonb_array_elements(r -> 'pessoas') p where p ->> 'registro' = '562' and p ->> 'situacao' = 'dispensado'), 'o painel mostra a situação de cada um');
  perform ok(r::text not like '%conversas de sexta%', 'e nunca o que foi respondido');
  perform ok(st(como(561, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', resposta('pcm', '3'))))) = 'ok' and not (select atrasado from acomp_envios where rodada_id = q.id and registro = 561), 'dentro do prazo dela, não conta atraso');

  raise notice 'PCM: o resultado';
  perform ok(como(501, 'pcm_resultados()') -> 'eu' = '[]', 'com a rodada aberta, o Gil não vê nada');
  antes := array(select id from acomp_respostas where rodada_id = q.id);
  perform ok(st(como(17, format('acomp_rodada_acao(%L)', jsonb_build_object('id', q.id, 'acao', 'encerrar')))) = 'ok', 'Carla encerra');
  perform ok(not exists (select 1 from acomp_respostas where id = any(antes)) and (select count(*) from acomp_respostas where rodada_id = q.id) = 3, 'as respostas são regravadas, com outro id');
  perform ok(not exists (select 1 from information_schema.columns where table_name = 'acomp_respostas' and column_name not in ('id', 'rodada_id', 'sobre', 'respostas')), 'e não guardam autor nem hora');
  perform ok(not exists (select 1 from pg_trigger where tgrelid = 'acomp_respostas'::regclass and not tgisinternal), 'nem há gatilho que guarde');
  r := como(501, 'pcm_resultados(501)');
  perform ok((r -> 'rodadas' -> 0 ->> 'suficiente')::boolean and r -> 'rodadas' -> 0 -> 'comentarios' ->> 0 = 'As conversas de sexta' and r::text not like '%café por semana%', 'três respostas: o Gil vê o resultado e os comentários');
  perform ok(exists (select 1 from jsonb_array_elements(r -> 'rodadas' -> 0 -> 'perguntas') p where p ->> 'chave' = 'escuta' and p -> 'media' = 'null') and exists (select 1 from jsonb_array_elements(r -> 'rodadas' -> 0 -> 'perguntas') p where p ->> 'chave' = 'cuidado' and (p ->> 'media')::numeric = 4), 'a pergunta com duas respostas fica sem média');
  perform ok(exists (select 1 from jsonb_array_elements(como(4, 'pcm_resultados()') -> 'gestores') g where g -> 'pessoa' ->> 'registro' = '501'), 'Ana, acima dele, vê o cartão do Gil');
  perform ok(st(como(4, 'pcm_resultados(501)')) = 'ok' and st(como(511, 'pcm_resultados(501)')) = 'sem_permissao' and st(como(17, 'pcm_resultados(501)')) = 'sem_permissao', 'Célia e o Pessoal, não');
  r := como(511, 'pcm_resultados()'); perform ok(r -> 'eu' = 'null' and r -> 'gestores' = '[]' and r -> 'equipe' = 'null' and r -> 'reuniao' = 'null', 'quem não tem liderados não vê resultado nenhum');
  r := como(501, 'pcm_resultados()'); perform ok((r -> 'equipe' -> 0 ->> 'n')::integer = 3 and not (r -> 'equipe' -> 0) ? 'comentarios', 'quem lidera vê o resultado da equipe, sem os comentários');
  r := como(17, 'pcm_resultados()'); perform ok(r -> 'equipe' -> 0 -> 'comentarios' ->> 0 = 'Um café por semana' and r -> 'eu' = 'null' and r -> 'gestores' = '[]', 'o Pessoal lê os comentários sobre a equipe, e nada sobre um gestor');
  r := como(521, 'pcm_resultados()'); perform ok(r -> 'eu' -> 0 ->> 'suficiente' = 'false' and not (r -> 'eu' -> 0) ? 'n', 'com um liderado só, o resultado não aparece, nem a contagem');
  perform ok((select j2 ->> 'situacao' from jsonb_array_elements(como(511, 'acomp_inicio()') -> 'ferramentas') j2 where j2 ->> 'chave' = 'pcm') = 'enviado', 'Célia vê que enviou');
  perform ok(st(como(17, format('acomp_excecao_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'referencia', q.id, 'registros', '[562]'::jsonb, 'prazo', now() + interval '5 days')))) = 'encerrado', 'encerrada, não se reabre para uma pessoa');

  raise notice 'PCM: a reunião geral e a marca dos gestores';
  delete from acomp_rodadas; insert into reunioes_gerais (data, hora_inicio, hora_fim, estado) values (acomp_hoje() - 3, '14:00', '16:00', 'realizada') returning id into v;
  insert into acomp_rodadas (ferramenta, titulo, referencia, abre_em, prazo, fecha_em, estado, reuniao_id) values ('pcm', 'Com reunião', acomp_hoje(), now() - interval '1 hour', now() + interval '2 days', now() + interval '5 days', 'aberta', v) returning * into q;
  insert into acomp_envios (rodada_id, registro, sobre) select q.id, e.registro, e.sobre from acomp_elegiveis('pcm') e;
  r := como(512, 'acomp_formulario(''pcm'')'); perform ok(jsonb_array_length(r -> 'perguntas') = 12 and r -> 'reuniao' ->> 'data' = (acomp_hoje() - 3)::text, 'sem presença registrada, a reunião é perguntada a todos');
  insert into reuniao_presencas (reuniao_id, registro, como) select v, x, 'qr' from unnest(array[511, 561, 562]) x;
  perform ok(jsonb_array_length(como(511, 'acomp_formulario(''pcm'')') -> 'perguntas') = 12 and jsonb_array_length(como(512, 'acomp_formulario(''pcm'')') -> 'perguntas') = 9, 'com presença registrada, só a quem esteve nela');
  foreach n in array array[511, 561, 562, 512] loop perform como(n, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', resposta('pcm', '4')))); end loop;
  perform como(17, format('acomp_rodada_acao(%L)', jsonb_build_object('id', q.id, 'acao', 'encerrar'))); r := como(501, 'pcm_resultados()');
  perform ok((r -> 'reuniao' -> 0 ->> 'n')::integer = 3 and (r -> 'reuniao' -> 0 ->> 'media')::numeric = 4 and (r -> 'equipe' -> 0 ->> 'n')::integer = 4 and r -> 'reuniao' -> 0 -> 'reuniao' ->> 'data' is not null, 'o resultado da reunião conta só quem esteve nela');
  perform ok(r -> 'meta' = 'null', 'com um gestor com resultado, não há marca dos melhores');
  delete from acomp_respostas; for n in 1..5 loop
    with g as (select registro from membros where membro_na_equipe(status) and registro <> 501 order by registro offset n - 1 limit 1), x as (insert into membros (registro, nome, status, gestor_registro) select 900 + n, 'Pessoa ' || n, 'Ativo', registro from g returning gestor_registro)
    insert into acomp_respostas (rodada_id, sobre, respostas) select q.id, x.gestor_registro, jsonb_build_object('cuidado', (case when n = 5 then '5' else '3' end), 'orientacao', '4', 'escuta', (case when n > 2 then '4' else '2' end)) from x, generate_series(1, 3); end loop;
  r := como(501, 'pcm_resultados()'); perform ok((r -> 'meta' ->> 'gestores')::integer = 5 and (r -> 'meta' ->> 'favoravel')::numeric between 67 and 100, 'com cinco, a marca dos melhores 10% aparece: ' || (r -> 'meta')::text);
  perform ok(como(511, 'pcm_resultados()') -> 'meta' = 'null', 'e quem não lidera não a recebe');
end $$;

do $$
declare r jsonb; q acomp_rodadas; x integer; m integer[]; k integer := 0;
begin
  raise notice 'PERMA';
  perform liga('perma');
  r := como(17, format('acomp_rodada_salvar(%L)', jsonb_build_object('ferramenta', 'perma', 'referencia', acomp_hoje() + 3)));
  q := rodada('perma');
  perform ok(st(r) = 'ok' and extract(isodow from q.abre_em at time zone 'America/Sao_Paulo') < 6 and (q.abre_em at time zone 'America/Sao_Paulo')::date > acomp_hoje() + 3, 'basta o fim do período: abre no dia útil seguinte');
  perform ok(st(como(17, format('acomp_rodada_acao(%L)', jsonb_build_object('id', q.id, 'acao', 'abrir')))) = 'ok', 'Carla abre antes');
  r := como(511, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', resposta('perma', '8', '{"N1":"na","N2":"na","P1":"6"}'))));
  perform ok(st(r) = 'ok' and (r -> 'perfil' ->> 'P')::numeric = 7.3 and r -> 'perfil' -> 'N' = 'null' and (r -> 'perfil' ->> 'Lon')::numeric = 8, 'Célia recebe o próprio perfil; com dois "prefiro não responder", a dimensão fica vazia');
  perform ok(st(como(512, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', resposta('perma', '8', '{"E1":"na"}'))))) = 'incompleto', 'o que não é opcional não se pula');
  for x in select registro from acomp_envios where rodada_id = q.id and enviado_em is null and exists (select 1 from perfis p where p.registro = acomp_envios.registro) limit 9 loop
    perform como(x, format('acomp_responder(%L)', jsonb_build_object('rodada_id', q.id, 'respostas', resposta('perma', '6')))); end loop;
  select count(*) into k from acomp_respostas where rodada_id = q.id;
  perform ok(k >= 9, 'mais gente responde: ' || k);
  perform ok(como(511, 'perma_resultados()') -> 'rodadas' = '[]', 'com a rodada aberta, nenhum resultado');
  delete from acomp_respostas where id in (select id from acomp_respostas where rodada_id = q.id limit greatest(k - 9, 0));
  perform acomp_fechar_rodada(q.id);
  r := como(511, 'perma_resultados()') -> 'rodadas' -> 0;
  perform ok(r ->> 'suficiente' = 'false' and r -> 'dimensoes' = 'null' and r -> 'n' = 'null', 'com nove respostas, nada aparece');
  insert into acomp_respostas (rodada_id, respostas) values (q.id, resposta('perma', '6'));
  r := como(511, 'perma_resultados()') -> 'rodadas' -> 0;
  perform ok(r ->> 'suficiente' = 'true' and (r -> 'dimensoes' ->> 'A')::numeric between 6 and 7, 'com dez, todos veem a média da equipe');
end $$;

do $$
declare r jsonb; c reporte_ciclos; d date := acomp_segunda(acomp_hoje()); v uuid;
begin
  raise notice 'Reporte: quem lidera, a semana e as datas';
  update membros set grupos = array_remove(grupos, 'NRO_LEADERSHIP');
  update reporte_config set suspenso_desde = null, suspenso_ate = null, modelo_lider_desde = d - 70;
  truncate reporte_ciclos cascade;
  perform ok(como(501, 'reporte_sou_lider()') = 'true' and como(511, 'reporte_sou_lider()') = 'false', 'lidera quem tem liderado, sem depender de grupo');
  r := como(17, 'reporte_configurar(''{"dia_abre":0,"hora_abre":"00:00","dia_prazo":6,"hora_prazo":"23:58"}'')'); perform ok(st(r) = 'ok', 'Carla define início e prazo');
  perform ok(st(como(17, 'reporte_configurar(''{"dia_abre":4,"dia_prazo":2}'')')) = 'invalido', 'o prazo não vem antes do início');
  perform ok(st(como(501, 'reporte_cobranca_estado()')) in ('nenhuma', 'aviso'), 'antes do prazo, não bloqueia');
  select * into c from reporte_ciclos where semana = d; perform ok(c.modelo = 'lider' and (c.prazo at time zone 'America/Sao_Paulo')::time = '23:58', 'o ciclo nasce com as datas da configuração');
  r := como(17, format('reporte_semana_salvar(%L)', jsonb_build_object('semana', d, 'ativa', false, 'motivo', 'Recesso')));
  perform ok(st(r) = 'ok' and como(501, 'reporte_cobranca_estado()') ->> 'motivo' = 'suspenso', 'a semana desligada não cobra');
  r := como(17, 'reporte_configurar(' || quote_literal(jsonb_build_object('suspenso_desde', d - 7, 'suspenso_ate', null)) || ')');
  r := como(17, format('reporte_semana_salvar(%L)', jsonb_build_object('semana', d, 'ativa', true)));
  perform ok(not reporte_suspenso(d) and reporte_suspenso(d + 7), 'a semana ligada à mão vale mais que a suspensão');
  perform ok(st(como(17, format('reporte_semana_salvar(%L)', jsonb_build_object('semana', d, 'abre_em', acomp_ts(d + 3, '10:00'), 'prazo', acomp_ts(d + 2, '10:00'))))) = 'invalido', 'data fora de ordem não passa');
  -- passado o prazo
  update reporte_ciclos set abre_em = now() - interval '3 days', prazo = now() - interval '1 hour', fecha_em = now() + interval '2 days' where semana = d;
  perform ok(st(como(501, 'reporte_cobranca_estado()')) = 'obrigatoria', 'passado o prazo, bloqueia');
  r := como(17, format('acomp_excecao_salvar(%L)', jsonb_build_object('ferramenta', 'reporte', 'referencia', d, 'registros', '[501]'::jsonb, 'prazo', now() + interval '3 days'))); v := (r -> 'links' -> 0 ->> 'id')::uuid;
  perform ok(st(r) = 'ok' and st(como(501, 'reporte_cobranca_estado()')) <> 'obrigatoria', 'com outro prazo, não');
  update reporte_ciclos set fecha_em = now() - interval '1 minute', fechado = true where semana = d;
  r := como(501, 'reporte_meu(null)'); perform ok(r -> 'reporte' <> 'null' and como(521, 'reporte_meu(null)') -> 'reporte' = 'null', 'fechada a semana, só o link separado abre o reporte');
  perform ok(como(501, format('acomp_link(%L)', v)) ->> 'href' = '#/acompanhamento/reporte', 'e o link leva a ele');
  r := como(17, 'acomp_painel(''reporte'')');
  perform ok((select bool_and((w ->> 'no_prazo')::integer <= (w ->> 'enviados')::integer) and count(*) >= 1 from jsonb_array_elements(como(17, 'reporte_historico()') -> 'semanas') w), 'o Pessoal lê os envios de cada semana');
  perform ok(jsonb_array_length(r -> 'semanas') >= 13 and exists (select 1 from jsonb_array_elements(r -> 'pessoas') p where p ->> 'registro' = '501'), 'o painel lista os líderes e as próximas semanas');
  update reporte_ciclos set abre_em = now() - interval '1 day', prazo = now() + interval '1 minute', fecha_em = now() + interval '2 days', fechado = false, avisado_em = null, lembrete_em = null where semana = d;
  delete from notificacoes; perform reporte_rotina(); perform ok(exists (select 1 from notificacoes where registro = 521 and tipo = 'ferramenta_reporte'), 'a rotina avisa quem lidera');
  perform reporte_rotina(); perform ok((select count(*) from notificacoes where registro = 521 and tipo = 'ferramenta_reporte') = 1, 'uma vez só');
  perform liga('reporte', false); perform ok(reporte_suspenso(), 'a ferramenta desligada para tudo'); perform liga('reporte');
end $$;

do $$
declare r jsonb; v text;
begin
  raise notice 'Recadastro';
  update recadastro_campanhas set ativa = false; delete from cadastro_confirmacoes;
  perform ok(st(como(561, 'recadastro_estado()')) = 'nenhum', 'sem campanha e sem período, nada a fazer');
  perform ok(st(como(17, 'acomp_configurar(''{"ferramenta":"recadastro","cfg":{"periodo_meses":6,"prazo_dias":10}}'')')) = 'ok', 'Carla pede o recadastro a cada 6 meses de equipe');
  update membros set data_ingresso = acomp_hoje() - interval '14 months' where registro = 561; update membros set data_ingresso = acomp_hoje() - interval '12 months' where registro = 562; update membros set data_ingresso = acomp_hoje() - interval '3 months' where registro = 511;
  perform ok(st(como(561, 'recadastro_estado()')) = 'nenhum', 'a volta de antes de ligar não se cobra');
  r := como(562, 'recadastro_estado()'); perform ok(st(r) = 'pendente' and not (r ->> 'bloqueia')::boolean and (r ->> 'dispensa_disponivel')::boolean, 'Davi faz 12 meses hoje: pendente, com prazo');
  perform ok(st(como(511, 'recadastro_estado()')) = 'nenhum', 'Célia, com 3 meses, ainda não');
  delete from notificacoes; perform recadastro_rotina(); perform recadastro_rotina(); perform ok((select count(*) from notificacoes where registro = 562 and tipo = 'ferramenta_recadastro') <= 1, 'a rotina avisa uma vez');
  update membros set data_ingresso = acomp_hoje() - interval '12 months' - interval '11 days' where registro = 562; update acomp_ferramentas set cfg = cfg || jsonb_build_object('desde', acomp_hoje() - 30) where chave = 'recadastro';
  perform ok((como(562, 'recadastro_estado()') ->> 'bloqueia')::boolean, 'passados os dez dias, bloqueia');
  insert into cadastro_confirmacoes (registro, confirmado_em, dados) values (562, now(), '{}'); perform ok(st(como(562, 'recadastro_estado()')) = 'concluido', 'confirmou os dados: concluído');
  update membros set data_ingresso = acomp_hoje() - interval '18 months' where registro = 562; update cadastro_confirmacoes set confirmado_em = now() - interval '5 months' where registro = 562;
  perform ok(st(como(562, 'recadastro_estado()')) = 'pendente', 'na volta seguinte, recomeça');
  r := como(17, format('recadastro_campanha_salvar(%L)', jsonb_build_object('titulo', 'Recadastro 2027', 'comeca_em', now() + interval '3 days', 'prazo', now() + interval '10 days'))); v := r ->> 'id';
  perform ok(st(r) = 'ok' and not (select ativa from recadastro_campanhas where id = v), 'Carla agenda uma campanha');
  update recadastro_campanhas set comeca_em = now() - interval '1 minute' where id = v; perform recadastro_rotina();
  perform ok(recadastro_campanha_atual() = v and como(511, 'recadastro_estado()') ->> 'campanha' = v, 'no dia, a rotina ativa, e vale para todos');
  update recadastro_campanhas set prazo = now() - interval '1 minute', ativada_em = now() - interval '1 day' where id = v; perform ok((como(511, 'recadastro_estado()') ->> 'bloqueia')::boolean, 'passado o prazo da campanha, bloqueia');
  r := como(17, 'acomp_painel(''recadastro'')'); perform ok(exists (select 1 from jsonb_array_elements(r -> 'pessoas') p where p ->> 'registro' = '511' and p ->> 'situacao' = 'vencido'), 'o painel mostra quem falta');
  perform ok(st(como(17, format('acomp_lembrar_agora(%L)', jsonb_build_object('ferramenta', 'recadastro', 'registro', 511)))) = 'ok', 'e lembra uma pessoa');
  update recadastro_campanhas set termina_em = now() where id = v; perform recadastro_rotina(); perform ok(recadastro_campanha_atual() is distinct from v, 'a campanha termina sozinha');
end $$;

do $$
declare r jsonb; v uuid; i uuid;
begin
  raise notice 'Inventário';
  insert into patrimonio_campanhas (titulo, inicia_em, termina_em, criada_por, estado) values ('Bancadas', acomp_hoje() + 2, acomp_hoje() + 9, 17, 'agendada') returning id into v;
  r := como(17, format('inventario_acao(%L)', jsonb_build_object('id', v, 'acao', 'reagendar', 'termina_em', acomp_hoje() + 20))); perform ok(st(r) = 'ok' and (select termina_em from patrimonio_campanhas where id = v) = acomp_hoje() + 20, 'Carla muda a data');
  perform ok(st(como(17, format('inventario_acao(%L)', jsonb_build_object('id', v, 'acao', 'reagendar', 'termina_em', acomp_hoje() - 2)))) = 'invalido', 'não para o passado');
  update patrimonio_campanhas set inicia_em = acomp_hoje() where id = v; perform inventario_rotina(); perform ok((select estado from patrimonio_campanhas where id = v) = 'aberta', 'a rotina abre no dia');
  perform ok(jsonb_array_length(como(17, 'acomp_painel(''inventario'')') -> 'campanhas') >= 1, 'aparece no painel');
  perform ok(st(como(17, format('inventario_acao(%L)', jsonb_build_object('id', v, 'acao', 'encerrar')))) = 'ok' and st(como(17, format('inventario_acao(%L)', jsonb_build_object('id', v, 'acao', 'lembrar')))) = 'encerrado', 'encerrada, não se mexe mais');
end $$;

do $$
declare r jsonb; q acomp_rodadas; n integer; d date := acomp_segunda(acomp_hoje()); c reporte_ciclos;
  lote text := 'select count(*) from jsonb_array_elements(acomp_emails_lote(200)) x where x ->> ''ferramenta'' = $1 and ($2 is null or x ->> ''tipo'' = $2)';
begin
  raise notice 'Os e-mails de cada ferramenta';
  delete from notificacoes; delete from acomp_emails; delete from acomp_rodadas;
  update acomp_ferramentas set emails = false; update acomp_ferramentas set ativa = false where chave = 'pcm';
  perform ok(st(como(17, 'acomp_configurar(''{"ferramenta":"pcm","emails":true}'')')) = 'inativa', 'com a ferramenta desligada, os e-mails não ligam');
  perform ok(st(como(17, 'acomp_configurar(''{"ferramenta":"inventario","emails":true}'')')) = 'inativa', 'o inventário usa os do patrimônio');
  r := como(17, 'acomp_configurar(''{"ferramenta":"pcm","ativa":true}'')'); perform ok(st(r) = 'ok' and (select ativa from acomp_ferramentas where chave = 'pcm') and not (select emails from acomp_ferramentas where chave = 'pcm'), 'ligar a ferramenta não liga os e-mails');

  -- desligados: o aviso fica no portal, e nada entra na fila nem no e-mail do sino
  perform como(17, format('acomp_rodada_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'referencia', acomp_hoje(), 'abre_em', now() - interval '1 minute'))); q := rodada('pcm');
  perform ok(q.estado = 'aberta' and exists (select 1 from notificacoes where registro = 511 and tipo = 'ferramenta_pcm') and not exists (select 1 from acomp_emails), 'desligados: só o aviso no portal');
  perform ok(notificacao_canal_email(511, 'ferramenta_pcm') = 'nunca' and notificacao_canal_push(511, 'ferramenta_pcm') and not notificacoes_email_lote(200)::text like '%PCM%', 'e o aviso do portal não vira e-mail');

  perform ok(st(como(17, 'acomp_configurar(''{"ferramenta":"pcm","emails":true}'')')) = 'ok' and (como(17, 'acomp_painel(''pcm'')') -> 'ferramenta' ->> 'emails')::boolean, 'Carla liga os e-mails da PCM');
  execute lote into n using 'pcm', null::text; perform ok(n = 0, 'o que já passou não sai');
  perform como(17, format('acomp_rodada_acao(%L)', jsonb_build_object('id', q.id, 'acao', 'lembrar'))); execute lote into n using 'pcm', 'lembrete';
  perform ok(n > 0 and n = (select count(*) from acomp_emails) and exists (select 1 from acomp_emails where registro = 511 and dados ->> 'titulo' = q.titulo and dados ? 'prazo' and (dados ->> 'perguntas')::integer = 12 and dados ? 'bloqueia'), 'o lembrete entra na fila, com o que o e-mail precisa');
  perform ok(not exists (select 1 from acomp_emails e join membros m using (registro) where not membro_na_equipe(m.status)), 'só para quem está na equipe');
  r := acomp_emails_lote(1); r := acomp_emails_baixa(jsonb_build_object('enviados', jsonb_build_array(r -> 0 -> 'id'), 'falhas', '[]'::jsonb)); perform ok((r ->> 'enviados')::integer = 1 and (select count(*) from acomp_emails where enviado_em is not null) = 1, 'a baixa marca o que saiu');
  r := acomp_emails_baixa(jsonb_build_object('falhas', (select jsonb_agg(jsonb_build_object('id', id, 'erro', 'recusado')) from acomp_emails where enviado_em is null))); perform ok((select bool_and(tentativas = 1 and erro = 'recusado') from acomp_emails where enviado_em is null), 'e conta a tentativa que falhou');
  r := como(17, format('acomp_excecao_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'referencia', q.id, 'registros', '[511]'::jsonb, 'prazo', now() + interval '9 days')));
  perform ok(exists (select 1 from acomp_emails where registro = 511 and tipo = 'prazo' and dados ->> 'href' like '#/acompanhamento/link/%'), 'o prazo próprio leva o link separado');
  delete from acomp_emails; update acomp_rodadas set prazo = now() - interval '1 hour', abre_em = now() - interval '4 days' where id = q.id; perform acomp_lembrar(q.id);
  perform ok(exists (select 1 from acomp_emails where tipo = 'atraso') and not exists (select 1 from acomp_emails where registro = 511 and tipo = 'atraso'), 'passado o prazo, é o e-mail de atraso, menos para quem tem outro prazo');
  r := como(17, 'acomp_configurar(''{"ferramenta":"pcm","ativa":false}'')'); perform ok(st(r) = 'ok' and not (select emails from acomp_ferramentas where chave = 'pcm') and not exists (select 1 from acomp_emails where enviado_em is null), 'desligar a ferramenta desliga os e-mails e esvazia a fila');

  -- o reporte: um e-mail por momento, com o número de liderados
  perform liga('reporte'); update acomp_ferramentas set emails = true where chave = 'reporte'; delete from acomp_emails; delete from acomp_excecoes where ferramenta = 'reporte'; delete from reporte_semanas; update reporte_config set suspenso_desde = null, suspenso_ate = null; delete from reporte_cobrancas;
  update reportes set enviado_em = null;
  update reporte_ciclos set abre_em = now() - interval '4 days', prazo = now() - interval '26 hours', fecha_em = now() + interval '2 days', fechado = false, avisado_em = now(), lembrete_em = now(), atraso_em = null where semana = d returning * into c;
  update reporte_semanas set ativa = true; insert into reporte_semanas (semana, abre_em, prazo, fecha_em) values (d, c.abre_em, c.prazo, c.fecha_em) on conflict (semana) do update set abre_em = excluded.abre_em, prazo = excluded.prazo, fecha_em = excluded.fecha_em;
  perform reporte_rotina(); perform reporte_rotina(); select count(*) into n from acomp_emails where ferramenta = 'reporte' and tipo = 'atraso' and registro = 521;
  perform ok(n = 1 and (select (dados ->> 'liderados')::integer >= 1 and dados ? 'semana' from acomp_emails where registro = 521 limit 1), 'reporte atrasado: um e-mail na manhã seguinte');
  perform ok(jsonb_array_length(acomp_emails_lote(200)) = (select count(*) from acomp_emails), 'e o lote o entrega');
  update acomp_ferramentas set emails = false where chave = 'reporte'; perform ok(acomp_emails_lote(200) = '[]', 'a chave vale também para o que está na fila');

  -- o exemplo: só para quem pede, com qualquer chave
  delete from acomp_emails; r := como(17, 'acomp_email_teste(''perma'', ''resultado'')'); perform ok(st(r) = 'ok' and (select count(*) = 1 and bool_and(registro = 17 and teste) from acomp_emails) and jsonb_array_length(acomp_emails_lote()) = 1, 'Carla recebe um exemplo, e só ela');
  perform ok(st(como(17, 'acomp_email_teste(''inventario'', ''abertura'')')) = 'invalido' and st(como(541, 'acomp_email_teste(''pcm'', ''abertura'')')) = 'sem_permissao', 'só dos modelos que existem, e só o grupo');
  perform ok(como(511, 'acomp_emails_lote()') ->> 'codigo' = '42501' and como(511, 'acomp_email_por(''pcm'', ''abertura'', array[511], ''{}'')') ->> 'codigo' = '42501' and como(17, 'acomp_emails_baixa(''{}'')') ->> 'codigo' = '42501', 'a fila não se chama de fora');
end $$;
