-- Teste da 3.1.0, parte 2: o ponto, a contestação, o processo com a defesa,
-- a decisão, o plano, o recurso, e quem não pode decidir.
\ir 3.1.0_gente.sql
create or replace function ponto(p_reg integer, p_dias integer, p_por integer default 17) returns text language sql as $$
  select disciplina_pontuar('advertencia', gen_random_uuid()::text, p_reg, now() - make_interval(days => p_dias), 'Não entregou o que combinou', p_por) $$;
create or replace function processo(p_reg integer) returns disciplina_processos language sql as $$ select * from disciplina_processos where registro = p_reg order by aberto_em desc, id limit 1 $$;
create or replace function faz(p_reg integer, p_id uuid, p_acao text, p_mais jsonb default '{}') returns jsonb language sql as $$
  select como(p_reg, format('disciplina_processo_acao(%L)', jsonb_build_object('id', p_id, 'acao', p_acao) || p_mais)) $$;
do $$ begin
  -- a Coordenação: Hugo, Duda e Otto. Hugo dirige a equipe
  update membros set cargo = 'Head' where registro = 42;
  update membros set grupos = array_append(array_remove(grupos, 'NRO_COORD_OFFICE'), 'NRO_COORD_OFFICE') where registro in (42, 521, 531);
  insert into auth.users (id, email) values (uid(42), '42@nro.test') on conflict do nothing;
  insert into perfis (id, email, papel, registro, nome) values (uid(42), '42@nro.test', 'leitura', 42, 'Hugo') on conflict do nothing;
  if grupo_por_nome('NRO_PMO') is null then insert into grupos (nome, prefixo) values ('NRO_PMO', 'PMO'); end if;
end $$;

do $$
declare r jsonb; v uuid; q disciplina_pontos; p disciplina_processos; x text;
begin
  raise notice 'Um ponto';
  r := como(17, format('disciplina_registrar(%L)', jsonb_build_object('registro', 511, 'fato_em', acomp_hoje(), 'relato', 'Usou a bancada sem reservar, duas vezes.')));
  perform ok(st(r) = 'invalido' and r ->> 'campo' = 'ouvida', 'a advertência pede que a pessoa tenha sido ouvida');
  perform ok(st(como(541, 'disciplina_registrar(''{}'')')) = 'sem_permissao' and st(como(501, 'disciplina_registrar(''{}'')')) = 'sem_permissao', 'só o Pessoal registra');
  r := como(17, format('disciplina_registrar(%L)', jsonb_build_object('registro', 511, 'fato_em', acomp_hoje(), 'relato', 'Usou a bancada sem reservar, duas vezes.', 'ouvida', true, 'resposta', 'Não vi o aviso.')));
  perform ok(st(r) = 'ok' and r ->> 'efeito' = 'pmo', 'Carla registra: um ponto e um cartão no PMO');
  select * into q from disciplina_pontos where registro = 511;
  perform ok((processo(511)).id is null and (select count(*) from notificacoes where registro = 511 and tipo = 'acomp_ocorrencia') = 1, 'um ponto só não abre processo, e a pessoa é avisada');
  perform ok((q.contestar_ate at time zone 'America/Sao_Paulo')::date >= acomp_hoje() + 7 and extract(isodow from q.contestar_ate at time zone 'America/Sao_Paulo') < 6, 'cinco dias úteis para contestar');
  perform ok(not (select descricao || titulo from atividades where id = q.cartao) like '%bancada%', 'o cartão não conta o que houve');
  perform ok(jsonb_array_length(como(511, 'disciplina_painel()') -> 'meus') = 1 and como(511, 'disciplina_painel()') -> 'pontos' = 'null', 'Célia vê só o que é dela');
  perform ok(jsonb_array_length(como(501, 'disciplina_painel()') -> 'equipe') = 1 and jsonb_array_length(como(522, 'disciplina_painel()') -> 'equipe') = 0, 'o gestor dela vê; outro gestor, não');
  perform ok(st(como(501, format('disciplina_ponto_acao(%L)', jsonb_build_object('id', q.id, 'acao', 'acordo', 'texto', 'Reservar antes de usar')))) = 'encerrado', 'a advertência já nasce com a conversa: o gestor não registra outra');
  perform ok(st(como(522, format('disciplina_ponto_acao(%L)', jsonb_build_object('id', q.id, 'acao', 'acordo', 'texto', 'x')))) = 'nao_encontrado', 'outra pessoa, não');

  raise notice 'A contestação';
  perform ok(st(como(511, format('disciplina_ponto_acao(%L)', jsonb_build_object('id', q.id, 'acao', 'contestar', 'texto', 'Havia reserva')))) = 'ok', 'Célia contesta');
  perform ok(st(como(511, format('disciplina_ponto_acao(%L)', jsonb_build_object('id', q.id, 'acao', 'anular', 'texto', 'x')))) = 'sem_permissao', 'e não decide a própria contestação');
  perform ponto(511, 1); perform ok((processo(511)).id is null, 'enquanto há contestação, o segundo ponto não abre processo');
  perform ok(st(como(17, format('disciplina_ponto_acao(%L)', jsonb_build_object('id', q.id, 'acao', 'manter', 'texto', 'x')))) = 'proprio', 'quem apontou não mantém o próprio ponto');
  update disciplina_pontos set apontado_por = 31 where id = q.id;
  perform ok(st(como(17, format('disciplina_ponto_acao(%L)', jsonb_build_object('id', q.id, 'acao', 'manter', 'texto', 'Não havia reserva no dia')))) = 'ok' and (processo(511)).estado = 'defesa', 'mantido, os dois abrem o processo');
  p := processo(511);
  perform ok((select count(*) from disciplina_pontos where processo_id = p.id) = 2 and cardinality(p.cartoes) = 2, 'com os dois pontos e dois cartões');
  perform disciplina_anular(q.id, 'Reserva encontrada'); p := processo(511);
  perform ok(p.estado = 'arquivado' and (select processo_id is null from disciplina_pontos where registro = 511 and estado = 'valendo'), 'anulado um, o processo é arquivado e o outro volta a contar sozinho');

  raise notice 'A janela de 60 dias';
  perform ponto(512, 61); perform ponto(512, 0); perform ok((processo(512)).id is null, '61 dias entre os fatos: não abre');
  perform ponto(512, 5); perform ok((processo(512)).estado = 'defesa' and (select count(*) from disciplina_pontos where processo_id = (processo(512)).id) = 2, 'cinco dias: abre, e o mais antigo fica fora');
end $$;

do $$
declare r jsonb; p disciplina_processos := processo(512); v integer[];
begin
  raise notice 'A defesa e a decisão';
  perform ok(st(como(501, format('disciplina_processo(%L)', p.id))) = 'nao_encontrado' and st(como(541, format('disciplina_processo(%L)', p.id))) = 'nao_encontrado', 'gestor e admin não abrem o processo');
  perform ok(st(como(512, format('disciplina_processo(%L)', p.id))) = 'ok' and st(como(17, format('disciplina_processo(%L)', p.id))) = 'ok' and st(como(521, format('disciplina_processo(%L)', p.id))) = 'ok', 'a pessoa, o Pessoal e a Coordenação abrem');
  perform ok(st(faz(521, p.id, 'decidir', '{"decisao":"desligar","texto":"Motivo escrito com mais de vinte letras"}')) = 'encerrado', 'ninguém decide antes da defesa');
  perform ok(st(faz(512, p.id, 'defender', '{"texto":"Foi por doença","conversa":true}')) = 'ok' and (processo(512)).estado = 'defesa', 'Nilo se defende e pede a conversa: o processo espera');
  update disciplina_processos set defesa_ate = now() - interval '1 minute' where id = p.id; perform disciplina_rotina(); perform ok((processo(512)).estado = 'defesa', 'mesmo com o prazo vencido');
  perform ok(st(faz(17, p.id, 'conversa', '{"texto":"Conversa feita, com o Gil presente"}')) = 'ok' and (processo(512)).estado = 'decisao', 'feita a conversa, vai à decisão');
  p := processo(512); perform ok(disciplina_decisores(p) = array[521, 531] or disciplina_decisores(p) = array[531, 521], 'decidem Duda e Otto; quem dirige fica para o recurso');
  perform ok(st(faz(42, p.id, 'decidir', '{"decisao":"arquivar","texto":"Motivo escrito com mais de vinte letras"}')) = 'sem_permissao' and st(faz(17, p.id, 'decidir', '{"decisao":"arquivar","texto":"Motivo escrito com mais de vinte letras"}')) = 'sem_permissao', 'nem o Head nem o Pessoal decidem');
  update disciplina_pontos set apontado_por = 521 where processo_id = p.id; perform ok(disciplina_decisores(p) = array[531], 'quem apontou também não'); update disciplina_pontos set apontado_por = 17 where processo_id = p.id;
  perform ok(st(faz(521, p.id, 'decidir', '{"decisao":"plano","texto":"Motivo escrito com mais de vinte letras"}')) = 'invalido' and st(faz(521, p.id, 'decidir', '{"decisao":"desligar","texto":"curto"}')) = 'invalido', 'o plano diz o quê, e a decisão diz por quê');
  update disciplina_processos set decidir_ate = now() - interval '1 day' where id = p.id; perform disciplina_rotina(); perform disciplina_rotina();
  perform ok((processo(512)).estado = 'decisao' and (select count(*) from notificacoes where registro = 42 and titulo like 'Decisão atrasada%') = 1, 'atraso só avisa, uma vez, e não decide');
  perform ok(st(faz(521, p.id, 'decidir', '{"decisao":"plano","texto":"Motivo escrito com mais de vinte letras","plano":"Avisar antes de faltar"}')) = 'ok' and (processo(512)).estado = 'plano', 'Duda decide por um plano');
  perform ok(((processo(512)).plano_ate at time zone 'America/Sao_Paulo')::date = acomp_hoje() + 30, 'de 30 dias');
  perform ponto(512, 0); perform ok((processo(512)).estado = 'decisao' and (processo(512)).decisao is null, 'nova ocorrência durante o plano volta direto à decisão');

  raise notice 'O recurso';
  perform ok(st(faz(531, p.id, 'decidir', '{"decisao":"desligar","texto":"Motivo escrito com mais de vinte letras"}')) = 'ok' and (processo(512)).estado = 'recurso', 'Otto decide pelo desligamento: abre o prazo do recurso');
  perform ok(st(faz(42, p.id, 'julgar', '{"decisao":"arquivar","texto":"Motivo escrito com mais de vinte letras"}')) = 'encerrado', 'sem recurso, não há o que julgar');
  perform ok(st(faz(512, p.id, 'recorrer', '{"texto":"Peço nova análise"}')) = 'ok' and st(faz(531, p.id, 'julgar', '{"decisao":"desligar","texto":"Motivo escrito com mais de vinte letras"}')) = 'sem_permissao', 'Nilo recorre, e quem decidiu não julga');
  update disciplina_processos set recurso_ate = now() - interval '1 day' where id = p.id; perform disciplina_rotina(); perform ok((processo(512)).estado = 'recurso', 'com recurso enviado, o prazo não corre contra ele');
  perform ok(st(faz(42, p.id, 'julgar', '{"decisao":"desligar","texto":"Motivo escrito com mais de vinte letras"}')) = 'ok' and (processo(512)).estado = 'desligamento', 'Hugo mantém: vira passo do Pessoal');
  perform ok((select status from membros where registro = 512) = 'Ativo' and not exists (select 1 from jornadas where registro = 512 and tipo = 'saida'), 'e nada desligou o Nilo: quem abre a saída é gente');
  perform ok((como(17, format('disciplina_processo(%L)', p.id)) -> 'pode' ->> 'saida')::boolean, 'Carla vê o botão da saída');
  update membros set status = 'Desligado' where registro = 512; perform disciplina_rotina(); perform ok((processo(512)).estado = 'encerrado', 'depois da saída, o processo se encerra');
end $$;

do $$
declare r jsonb; p disciplina_processos; rep uuid; c uuid; x text;
begin
  raise notice 'Conduta grave, prazos e sinalização';
  r := como(17, format('disciplina_registrar(%L)', jsonb_build_object('registro', 561, 'fato_em', acomp_hoje(), 'relato', 'Publicou dado de participante fora do sistema.', 'grave', true)));
  perform ok(r ->> 'campo' = 'categoria', 'a conduta grave diz qual');
  r := como(17, format('disciplina_registrar(%L)', jsonb_build_object('registro', 561, 'fato_em', acomp_hoje(), 'relato', 'Publicou dado de participante fora do sistema.', 'grave', true, 'categoria', 'sigilo')));
  p := processo(561); perform ok(st(r) = 'ok' and p.estado = 'defesa' and not exists (select 1 from disciplina_pontos where registro = 561), 'abre o processo sem ponto');
  update disciplina_processos set defesa_ate = now() - interval '1 minute' where id = p.id;
  insert into agenda_ausencias (registro, tipo, inicio, fim) values (561, 'afastamento', now() - interval '2 days', now() + interval '3 days');
  perform disciplina_rotina(); perform ok((processo(561)).estado = 'defesa' and (processo(561)).defesa_ate > now() + interval '3 days', 'afastada, o prazo da defesa espera a volta');
  delete from agenda_ausencias where registro = 561; update disciplina_processos set defesa_ate = now() - interval '1 minute' where id = p.id; perform disciplina_rotina(); perform ok((processo(561)).estado = 'decisao', 'sem resposta, decide-se com o que houver');
  perform faz(521, p.id, 'decidir', '{"decisao":"desligar","texto":"Motivo escrito com mais de vinte letras"}'); update disciplina_processos set recurso_ate = now() - interval '1 minute' where id = p.id; perform disciplina_rotina();
  perform ok((processo(561)).estado = 'desligamento' and (select status from membros where registro = 561) = 'Ativo', 'sem recurso no prazo, a decisão fica firme, e a pessoa segue ativa até alguém abrir a saída');

  select id into c from reporte_ciclos order by semana desc limit 1;
  if c is null then insert into reporte_ciclos (semana, prazo, reuniao_em, modelo) values (acomp_segunda(acomp_hoje()), now() + interval '1 day', now() + interval '1 day', 'lider') returning id into c; end if;
  delete from reportes where ciclo_id = c and autor = 501; insert into reportes (ciclo_id, autor, modelo, pessoas, apontamentos) values (c, 501, 'lider', '[]', '[]') returning id into rep;
  x := reporte_sinalizacao_processar(rep, 562, 'Não cumpriu o combinado'); perform ok(x = 'pmo' and exists (select 1 from disciplina_pontos where registro = 562 and origem = 'sinalizacao'), 'a sinalização do reporte vale um ponto');
  perform ok(reporte_sinalizacao_processar(rep, 562, 'De novo') = 'repetido' and (select count(*) from disciplina_pontos where registro = 562) = 1, 'o mesmo envio não vale dois');
  perform ok(ponto(562, 2) = 'abriu', 'com outra ocorrência em 60 dias, abre o processo');
  foreach x in array array['disciplina_pontos', 'disciplina_processos', 'disciplina_eventos'] loop perform ok(escreve(17, 'select * from ' || x) like 'permission denied%', x || ' não se lê direto'); end loop;
  perform ok(como(511, 'disciplina_pontuar(''advertencia'',''x'',562,now(),''x'',1)') ->> 'codigo' = '42501' and como(511, format('disciplina_firmar(%L)', p.id)) ->> 'codigo' = '42501', 'as funções de dentro não se chamam de fora');
end $$;
