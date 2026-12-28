-- Teste da 3.1.1, parte 3: as ferramentas à vista de todos, a gestão por quem
-- administra, o reporte livre e a rodada espontânea da PCM e da PERMA.
\ir 3.1.0_gente.sql
create or replace function ferramenta(p_reg integer, p_f text) returns jsonb language sql as $$ select x from jsonb_array_elements(como(p_reg, 'acomp_inicio()') -> 'ferramentas') x where x ->> 'chave' = p_f $$;

do $$
declare x text; r jsonb;
begin
  raise notice 'Quem gere';
  r := como(541, 'acomp_inicio()');
  perform ok((r ->> 'gere')::boolean and not (r ->> 'pessoal')::boolean, 'Bia administra o portal: gere as ferramentas, fora do Pessoal');
  r := como(17, 'acomp_estado()'); perform ok((r ->> 'gere')::boolean and (r ->> 'pessoal')::boolean, 'Carla, do Pessoal, as duas coisas');
  r := como(511, 'acomp_estado()'); perform ok(not (r ->> 'gere')::boolean and not (r ->> 'pessoal')::boolean, 'Célia, nenhuma');
  perform ok(como(541, 'acomp_painel(''pcm'')', 'um-conector') ->> 'status' <> 'ok', 'um conector na conta de quem administra não gere');
  foreach x in array array['reporte', 'pcm', 'perma', 'recadastro', 'inventario'] loop
    perform ok(st(como(541, format('acomp_painel(%L)', x))) = 'ok', 'Bia abre a gestão: ' || x); end loop;
  r := como(541, 'acomp_configurar(''{"ferramenta":"perma","ativa":true}'')'); perform ok(st(r) = 'ok' and (acomp_ferramenta('perma')).ativa, 'e ativa'); perform liga('perma', false);
  foreach x in array array['disciplina_registrar(''{}'')', 'reuniao_falta_decidir(''{}'')', 'reuniao_presenca_marcar(''{}'')'] loop
    perform ok(st(como(541, x)) = 'sem_permissao' and st(como(17, x)) <> 'sem_permissao', 'o que fala de uma pessoa segue só do Pessoal: ' || split_part(x, '(', 1)); end loop;
  perform ok(st(como(541, 'progresso_ver(511, ''3m'')')) = 'sem_permissao', 'e o Progresso dos outros também');
end $$;

do $$
declare r jsonb; v uuid; c reporte_ciclos; d date := acomp_segunda(acomp_hoje()); k uuid;
begin
  raise notice 'Toda a equipe vê as cinco';
  perform liga('reporte', false); perform liga('pcm', false); perform liga('perma', false); perform liga('recadastro', false); perform liga('inventario', false);
  r := como(511, 'acomp_inicio()') -> 'ferramentas';
  perform ok(jsonb_array_length(r) = 5 and not exists (select 1 from jsonb_array_elements(r) x where (x ->> 'ativa')::boolean), 'as cinco, inativas');
  perform ok((select string_agg(x ->> 'chave', ',') from jsonb_array_elements(r) x where not (x ->> 'minha')::boolean) = 'reporte', 'só o reporte não é da Célia, que não lidera');
  perform ok(ferramenta(511, 'inventario') ->> 'href' = '#/patrimonio/inventario', 'o inventário leva à tela dele');

  raise notice 'O reporte livre';
  truncate reportes, reporte_cobrancas, reporte_ciclos cascade; delete from reporte_semanas; delete from notificacoes; update reporte_config set suspenso_desde = null, suspenso_ate = null, modelo_lider_desde = d - 70, dia_abre = 0, hora_abre = '00:00';
  r := como(501, 'reporte_meu()'); select * into c from reporte_ciclos where semana = d;
  perform ok(st(r) = 'ok' and (r ->> 'livre')::boolean and r -> 'reporte' ->> 'autor' = '501' and not c.fechado, 'quem lidera abre a semana com a ferramenta inativa');
  perform ok(c.avisado_em is null and not exists (select 1 from notificacoes) and como(501, 'reporte_cobranca_estado()') ->> 'status' = 'nenhuma', 'sem aviso e sem cobrança');
  perform ok(ferramenta(501, 'reporte') ->> 'situacao' = 'nenhuma' and ferramenta(501, 'reporte') ->> 'prazo' is null, 'e sem prazo na galeria');
  update reporte_ciclos set abre_em = now() - interval '5 days', prazo = now() - interval '1 minute', fecha_em = now() + interval '1 day' where id = c.id;
  v := (r -> 'reporte' ->> 'id')::uuid; update reportes set etapa = 3 where id = v;
  r := como(501, format('reporte_enviar(%L, %s)', v, (select versao from reportes where id = v)));
  perform ok(st(r) = 'ok' and not (select atrasado from reportes where id = v), 'envia, e não conta como atraso');
  perform ok(ferramenta(501, 'reporte') ->> 'situacao' = 'enviado', 'a galeria diz enviado');
  perform ok(jsonb_array_length(como(17, 'reporte_historico()') -> 'semanas') = 1, 'e a semana entra no histórico');
  r := como(17, format('reporte_semana_salvar(%L)', jsonb_build_object('semana', d, 'ativa', false)));
  perform ok((select fechado from reporte_ciclos where semana = d) and ferramenta(501, 'reporte') ->> 'situacao' = 'suspensa', 'a semana desligada à mão continua fechada');
  perform ok((select (x ->> 'ativa')::boolean from jsonb_array_elements(como(17, 'acomp_painel(''reporte'')') -> 'semanas') x where x ->> 'semana' = (d + 7)::text), 'na lista, a semana mantém a escolha dela com a ferramenta inativa');
  delete from reporte_semanas; perform reporte_semana_ajustar(d); delete from notificacoes;
  perform liga('reporte'); update reporte_ciclos set prazo = now() + interval '1 day', fecha_em = now() + interval '2 days' where semana = d;
  perform reporte_ciclo_materializar(); perform ok(exists (select 1 from notificacoes where tipo = 'ferramenta_reporte'), 'ao ativar, o aviso sai');
end $$;

do $$
declare r jsonb; q acomp_rodadas; o acomp_rodadas; x integer; n integer;
begin
  raise notice 'PCM espontânea';
  delete from notificacoes;
  r := como(511, 'acomp_formulario(''pcm'')');
  perform ok(st(r) = 'ok' and (r ->> 'livre')::boolean and r -> 'rodada' ->> 'id' is null and jsonb_array_length(r -> 'perguntas') = 9 and (r -> 'sobre' ->> 'registro')::integer = 501, 'inativa, o formulário abre com as perguntas');
  perform ok(not exists (select 1 from acomp_rodadas), 'abrir não cria rodada');
  perform ok((ferramenta(511, 'pcm') ->> 'livre')::boolean and como(511, 'acomp_estado()') -> 'pendencias' = '[]', 'pode responder, e nada fica pendente');
  perform ok(st(como(511, 'acomp_responder(''{"livre":true,"ferramenta":"pcm","respostas":{"cuidado":5}}'')')) = 'incompleto' and not exists (select 1 from acomp_rodadas), 'resposta incompleta também não cria');
  perform ok(st(como(511, format('acomp_responder(%L)', jsonb_build_object('livre', true, 'ferramenta', 'pcm', 'respostas', resposta('pcm', '4'))))) = 'ok', 'Célia envia');
  q := rodada('pcm');
  perform ok(q.espontanea and q.estado = 'aberta' and q.titulo ~ ', espontânea$' and (select count(*) from acomp_envios where rodada_id = q.id) = 1, 'nasce a rodada, só com quem respondeu: ' || q.titulo);
  perform ok(st(como(511, format('acomp_responder(%L)', jsonb_build_object('livre', true, 'ferramenta', 'pcm', 'respostas', resposta('pcm', '1'))))) = 'ja_enviado', 'uma vez por mês');
  r := como(511, 'acomp_formulario(''pcm'')'); perform ok(st(r) = 'sem_rodada' or r -> 'perguntas' = 'null', 'o formulário não abre de novo');
  perform ok(ferramenta(511, 'pcm') ->> 'situacao' = 'enviado' and not (ferramenta(511, 'pcm') ->> 'livre')::boolean and jsonb_array_length(ferramenta(511, 'pcm') -> 'envios') = 1, 'e o envio fica na lista dela');
  foreach x in array array[512, 561, 562] loop perform ok(st(como(x, format('acomp_responder(%L)', jsonb_build_object('livre', true, 'ferramenta', 'pcm', 'respostas', resposta('pcm', '5'))))) = 'ok', x || ' envia na mesma rodada'); end loop;
  perform ok((select count(*) from acomp_rodadas) = 1 and (select count(*) from acomp_respostas where rodada_id = q.id) = 4, 'uma rodada, quatro respostas');
  perform ok(st(como(23, format('acomp_responder(%L)', jsonb_build_object('livre', true, 'ferramenta', 'pcm', 'respostas', resposta('pcm', '4'))))) <> 'ok', 'quem saiu da equipe não responde');

  raise notice 'A rodada do calendário convive com ela';
  perform liga('pcm');
  perform ok(st(como(541, format('acomp_rodada_salvar(%L)', jsonb_build_object('ferramenta', 'pcm', 'referencia', acomp_hoje(), 'abre_em', now() - interval '1 minute')))) = 'ok', 'Bia ativa e agenda a do mês');
  select * into o from acomp_rodadas where not espontanea; perform acomp_rodadas_rotina(); select * into o from acomp_rodadas where id = o.id;
  perform ok(o.estado = 'aberta', 'ela abre');
  r := como(511, 'acomp_formulario(''pcm'')'); perform ok((r -> 'rodada' ->> 'id')::uuid = o.id and r ->> 'situacao' = 'pendente' and not (r ->> 'livre')::boolean, 'a pendente vem antes da já respondida');
  perform ok(ferramenta(511, 'pcm') ->> 'titulo' = o.titulo, 'e também na galeria');
  perform ok(st(como(511, format('acomp_responder(%L)', jsonb_build_object('livre', true, 'ferramenta', 'pcm', 'respostas', resposta('pcm', '1'))))) = 'encerrado', 'ativa, não há resposta espontânea');

  raise notice 'Inativa com rodada aberta';
  perform liga('pcm', false); delete from notificacoes;
  update acomp_rodadas set abre_em = now() - interval '5 days', prazo = now() + interval '1 minute', lembrete_em = null where id = o.id;
  update acomp_rodadas set abre_em = now() - interval '9 days', prazo = now() - interval '1 minute', fecha_em = now() - interval '1 minute' where id = q.id;
  perform acomp_rodadas_rotina();
  perform ok((select estado from acomp_rodadas where id = q.id) = 'encerrada' and not exists (select 1 from notificacoes), 'a espontânea encerra no prazo, sem aviso a ninguém');
  perform ok((como(501, 'pcm_resultados(501)') -> 'rodadas' -> 0 ->> 'suficiente')::boolean, 'com três respostas ou mais, o resultado aparece a quem lidera');
  r := como(562, 'acomp_formulario(''pcm'')'); perform ok((r -> 'rodada' ->> 'id')::uuid = o.id, 'a rodada que ficou aberta ainda recebe resposta');

  raise notice 'PERMA espontânea';
  r := como(511, 'acomp_formulario(''perma'')'); perform ok((r ->> 'livre')::boolean and r -> 'rodada' ->> 'titulo' ~ '^\d{4}/[12], espontânea$', 'a do semestre: ' || (r -> 'rodada' ->> 'titulo'));
  r := como(511, format('acomp_responder(%L)', jsonb_build_object('livre', true, 'ferramenta', 'perma', 'respostas', resposta('perma', '7')))); perform ok(st(r) = 'ok' and r -> 'perfil' is not null, 'Célia envia e recebe o perfil');
  perform ok((rodada('perma')).minimo >= 10, 'com o mínimo de dez');
  perform ok(st(como(511, 'acomp_responder(''{"livre":true,"ferramenta":"recadastro"}'')')) = 'encerrado', 'só PCM e PERMA têm rodada');
end $$;
