\set ON_ERROR_STOP on
-- Teste da 3.2.0, parte 2: o rascunho de e-mail. Rode com db/testes/3.2.0_rodar.sh, depois da parte 1 (que cria ok() e eu()).
do $$
declare a integer; b integer; g integer; r jsonb; v uuid; v2 uuid; MUSE constant text := '11111111-1111-1111-1111-111111111111';
  p jsonb := '{"assunto":"Reunião","remetente":"leadership","remetente_nome":"Leadership | NeuroDynamics","html":"<p>Oi</p>","texto":"Oi","todos":true,"dados":{"chamada":"Oi"}}';
begin
  select min(registro), max(registro) into a, b from membros where status = 'Ativo';
  update membros set email_nro = 'm' || registro || '@exemplo.dev' where status = 'Ativo';
  insert into grupos (nome, prefixo) select 'NRO_LEADERSHIP', 'LID' where not exists (select 1 from grupos where nome = 'NRO_LEADERSHIP');
  select id into g from grupos where nome = 'NRO_LEADERSHIP';
  update membros set grupos = array_append(grupos, 'NRO_LEADERSHIP') where registro = a;

  raise notice 'Quem pode';
  perform eu(b, 'admin', MUSE);
  perform ok(not email_rascunho_pode() and email_rascunho_salvar(p) ->> 'status' = 'sem_permissao', 'fora do NRO_LEADERSHIP, não, nem com papel de admin');
  perform eu(a, 'leitura', MUSE);
  r := email_rascunho_salvar(p); v := (r -> 'rascunho' ->> 'id')::uuid;
  perform ok(r ->> 'status' = 'ok' and (r -> 'rascunho' ->> 'destinatarios')::int > 0, 'quem está no grupo cria pelo assistente');
  perform ok((select via_conector from email_rascunhos where id = v) = 'Muse', 'com o rastro do conector');
  perform ok((select count(*) from email_programados) = 0, 'e nada vai para a fila');

  raise notice 'O conector não envia';
  perform ok(email_rascunho_enviar(v, 1) ->> 'status' = 'so_no_portal', 'o envio do rascunho é recusado');
  perform ok(email_rascunho_excluir(v) ->> 'status' = 'so_no_portal', 'excluir também é da pessoa');
  begin perform eu(a, 'lideranca', MUSE); perform email_aviso_enviar(p); perform ok(false, 'email_aviso_enviar'); exception when insufficient_privilege then perform ok(true, 'o caminho da 2.43.0 está fechado'); end;
  begin perform eu(a, 'admin', MUSE); perform email_programar(p || jsonb_build_object('enviar_em', now() + interval '1 day')); perform ok(false, 'email_programar'); exception when insufficient_privilege then perform ok(true, 'e o do Full mailer também'); end;

  raise notice 'Editar e enviar';
  r := email_rascunho_salvar(p || jsonb_build_object('id', v, 'assunto', 'Reunião geral'));
  perform ok(r -> 'rascunho' ->> 'versao' = '2' and r -> 'rascunho' ->> 'assunto' = 'Reunião geral', 'o assistente edita, e a versão sobe');
  perform ok(email_rascunho_salvar(p || '{"todos":false}') ->> 'campo' = 'destino', 'sem destino, não');
  perform ok(email_rascunho_salvar(p || '{"assunto":" "}') ->> 'campo' = 'assunto', 'sem assunto, não');
  perform eu(a, 'leitura');
  perform ok(caixa_minha() -> 'itens' -> 0 ->> 'href' = '#/caixa/email/' || v, 'aparece na Caixa de quem pediu');
  perform ok(email_rascunhos_meus(v) -> 'rascunhos' -> 0 ->> 'html' = '<p>Oi</p>', 'a pessoa lê inteiro no portal');
  perform ok(email_rascunho_enviar(v, 1) ->> 'status' = 'conflito', 'versão que não é a que ela viu: não envia');
  update membros set grupos = array_append(grupos, 'NRO_LEADERSHIP') where registro = b;
  perform eu(b, 'leitura');
  perform ok(email_rascunhos_meus(v) ->> 'status' = 'nao_encontrado' and email_rascunho_enviar(v, 2) ->> 'status' = 'nao_encontrado' and jsonb_array_length(caixa_minha() -> 'itens') = 0, 'outra pessoa do grupo não vê nem envia');
  perform eu(a, 'leitura');
  r := email_rascunho_enviar(v, 2);
  perform ok(r ->> 'status' = 'ok' and (select count(*) from email_programados where assunto = 'Reunião geral' and status = 'programado') = 1, 'no portal, a pessoa envia: entra na fila');
  perform ok(email_rascunho_enviar(v, 2) ->> 'status' = 'ja_enviado' and (select count(*) from email_programados) = 1, 'dois toques, um envio');
  perform ok(jsonb_array_length(caixa_minha() -> 'itens') = 0, 'e sai da Caixa');
  v2 := (email_rascunho_salvar(p) -> 'rascunho' ->> 'id')::uuid;
  perform ok(email_rascunho_excluir(v2) ->> 'status' = 'ok' and email_rascunho_enviar(v2, 1) ->> 'status' = 'nao_encontrado', 'excluído não se envia');
  update membros set grupos = array_remove(grupos, 'NRO_LEADERSHIP') where registro = a;
  perform ok(email_rascunhos_meus() ->> 'status' = 'sem_permissao', 'saiu do grupo, perde a ferramenta');
  perform ok(not has_table_privilege('authenticated', 'email_rascunhos', 'select') and not has_function_privilege('anon', 'email_rascunho_enviar(uuid,integer)', 'execute'), 'a tabela é fechada');
  raise notice '3.2.0, parte 2: todas as asserções passaram';
end $$;
