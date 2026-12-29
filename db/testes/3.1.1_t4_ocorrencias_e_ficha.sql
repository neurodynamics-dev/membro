-- Teste da 3.1.1, parte 4: a conversa registrada vale em todas as telas, e a
-- ficha lê as mesmas ocorrências do Acompanhamento.
\ir 3.1.0_gente.sql
create or replace function acao(p_reg integer, p_id uuid, p_acao text, p_texto text) returns text language sql as $$
  select st(como(p_reg, format('disciplina_ponto_acao(%L)', jsonb_build_object('id', p_id, 'acao', p_acao, 'texto', p_texto)))) $$;
create or replace function da_ficha(p_quem integer, p_de integer) returns jsonb language sql as $$ select como(p_quem, format('disciplina_da_pessoa(%s)', p_de)) $$;
create or replace function contestada(p_reg integer) returns boolean language plpgsql as $$ begin
  perform set_config('teste.uid', uid(p_reg)::text, true); return exists (select 1 from jsonb_array_elements(acomp_caixa(p_reg)) i where i ->> 'id' = 'contestacoes'); end $$;
create or replace function pede(p_reg integer) returns integer language sql as $$ select count(*)::integer from jsonb_array_elements(acomp_caixa(p_reg)) i where i ->> 'verbo' = 'Conversar' $$;
do $$
declare j jsonb; adv uuid; fal uuid; sin uuid; v_rep uuid; v_ciclo uuid; g integer; n integer;
begin
  g := (select gestor_registro from membros where registro = 511);
  raise notice 'Falta à reunião: a única que nasce sem conversa';
  perform disciplina_pontuar('falta_reuniao', 'teste-falta', 511, now() - interval '3 days', 'Falta à reunião geral', null);
  select id into fal from disciplina_pontos where origem_id = 'teste-falta';
  j := da_ficha(g, 511) -> 'pontos' -> 0;
  perform ok(j ->> 'situacao' = 'valendo' and (j ->> 'falta_conversa')::boolean and j -> 'conversa' = 'null', 'falta a conversa');
  perform ok((j -> 'pode' ->> 'acordo')::boolean and not (j -> 'pode' ->> 'corrigir')::boolean, 'o gestor pode registrar');
  perform ok(pede(g) = 1, 'e a Caixa dele pede');
  perform ok(exists (select 1 from notificacoes where registro = g and tipo = 'pessoal_ocorrencia' and corpo = 'Converse com a pessoa e registre a conversa.'), 'com o aviso para conversar');
  perform ok(acao(g, fal, 'acordo', 'Combinamos avisar antes') = 'ok', 'registra');
  perform ok(pede(g) = 0, 'a Caixa não pede mais');
  j := da_ficha(g, 511) -> 'pontos' -> 0;
  perform ok(j ->> 'situacao' = 'valendo' and not (j ->> 'falta_conversa')::boolean and j -> 'conversa' ->> 'por' = membro_nome(g) and j ->> 'acordo' = 'Combinamos avisar antes', 'a ficha mostra a conversa e o acordo, e a ocorrência continua contando');
  perform ok(not (j -> 'pode' ->> 'acordo')::boolean and (j -> 'pode' ->> 'corrigir')::boolean, 'ninguém registra de novo; quem escreveu corrige');
  perform ok(acao(g, fal, 'acordo', 'Combinamos avisar um dia antes') = 'ok' and acao(17, fal, 'acordo', 'Outro texto') = 'encerrado', 'o Pessoal não escreve por cima');
  perform ok((select acordo from disciplina_pontos where id = fal) = 'Combinamos avisar um dia antes', 'fica a correção de quem conversou');
  perform ok((select array_agg(acao order by id) from registro_eventos where tipo = 'ocorrencia' and registro = 511) = array['registrou', 'conversou', 'corrigiu'], 'e tudo entra na linha do tempo');
  perform ok(not exists (select 1 from registro_eventos where tipo = 'ocorrencia' and texto like '%avisar%'), 'sem o que foi dito');

  raise notice 'Sinalização e advertência já nascem com a conversa';
  insert into reporte_ciclos (semana, abre_em, prazo, reuniao_em, modelo) values (acomp_segunda(acomp_hoje()) - 700, now(), now(), now(), 'lider') returning id into v_ciclo;
  insert into reportes (ciclo_id, autor, modelo) values (v_ciclo, (select gestor_registro from membros where registro = 512), 'lider') returning id into v_rep;
  g := (select gestor_registro from membros where registro = 512);
  delete from notificacoes where registro = g;
  perform reporte_sinalizacao_processar(v_rep, 512, 'Conversamos e ele vai retomar as entregas');
  select id into sin from disciplina_pontos where registro = 512 and origem = 'sinalizacao';
  j := da_ficha(17, 512) -> 'pontos' -> 0;
  perform ok(not (j ->> 'falta_conversa')::boolean and j -> 'conversa' ->> 'por' = membro_nome(g), 'a sinalização conta como conversa, de quem sinalizou');
  perform ok(not (j -> 'pode' ->> 'acordo')::boolean and acao(17, sin, 'acordo', 'De novo') = 'encerrado' and acao(g, sin, 'acordo', 'De novo') = 'encerrado', 'e ninguém registra outra');
  perform ok(pede(g) = 0 and not exists (select 1 from notificacoes where registro = g and tipo = 'pessoal_ocorrencia' and titulo like 'Ocorrência de%'), 'quem sinalizou não recebe pedido para conversar');
  perform disciplina_pontuar('advertencia', 'teste-adv', 531, now(), 'Usou a bancada sem reservar', 17, 'Não vi o aviso');
  g := (select gestor_registro from membros where registro = 531);
  j := da_ficha(17, 531) -> 'pontos' -> 0;
  perform ok(not (j ->> 'falta_conversa')::boolean and not (j -> 'pode' ->> 'acordo')::boolean, 'a advertência também');
  if g is not null and g <> 17 then perform ok(exists (select 1 from notificacoes where registro = g and corpo = 'A conversa já está registrada.'), 'o gestor é avisado sem pedido'); end if;

  raise notice 'Quem lê a ficha';
  perform ok(st(da_ficha(511, 511)) = 'ok' and jsonb_array_length(da_ficha(511, 511) -> 'pontos') = 1 and not (da_ficha(511, 511) ->> 'registra')::boolean, 'a própria pessoa');
  perform ok((da_ficha(17, 511) ->> 'registra')::boolean, 'o Depto. de Pessoal, e registra');
  select registro into n from membros m where membro_na_equipe(status) and registro not in (511, 17) and registro <> (select gestor_registro from membros where registro = 511) and not eh_gestor(registro)
     and exists (select 1 from perfis p where p.registro = m.registro and p.papel = 'leitura') and registro <> all(disciplina_coordenacao() || disciplina_direcao()) and registro <> all(acomp_pessoal()) limit 1;
  perform ok(st(da_ficha(n, 511)) = 'sem_permissao' and st(da_ficha(541, 511)) = 'sem_permissao', 'outra pessoa e quem só administra, não');
  update disciplina_pontos set fato_em = now() - interval '70 days' where id = fal; g := (select gestor_registro from membros where registro = 511);
  perform ok(jsonb_array_length(da_ficha(g, 511) -> 'pontos') = 1 and da_ficha(g, 511) -> 'pontos' -> 0 ->> 'situacao' = 'venceu', 'expirada, o gestor ainda acha a que ele conversou');
  update disciplina_pontos set acordo_por = 17 where id = fal;
  perform ok(jsonb_array_length(da_ficha(g, 511) -> 'pontos') = 0 and jsonb_array_length(da_ficha(17, 511) -> 'pontos') = 1, 'a de outra pessoa, só o Pessoal');
  update disciplina_pontos set acordo = null, acordo_por = null where id = fal;
  perform ok(not (da_ficha(17, 511) -> 'pontos' -> 0 ->> 'falta_conversa')::boolean and acao(17, fal, 'acordo', 'Tarde') = 'encerrado', 'expirada sem conversa não pede mais nada');

  raise notice 'Quem saiu da equipe';
  update disciplina_pontos set fato_em = now(), estado = 'contestado' where id = fal;
  perform ok(contestada(17), 'a contestação espera o Pessoal');
  update membros set status = 'Desligado' where registro in (511, 512);
  j := da_ficha(17, 511) -> 'pontos' -> 0;
  perform ok(j ->> 'situacao' = 'encerrado' and not (j -> 'pode' ->> 'decidir')::boolean and not (j -> 'pode' ->> 'acordo')::boolean, 'a ocorrência aparece encerrada');
  perform ok(not contestada(17), 'e sai da Caixa');
  perform ok(da_ficha(17, 512) -> 'pontos' -> 0 ->> 'situacao' = 'encerrado' and not (da_ficha(17, 512) ->> 'registra')::boolean, 'ninguém registra outra para quem saiu');
  perform ok((select bool_and(p ->> 'situacao' = 'encerrado') from jsonb_array_elements(como(17, 'disciplina_painel()') -> 'pontos') p where (p -> 'pessoa' ->> 'registro')::integer in (511, 512)), 'e o painel diz o mesmo');
end $$;
