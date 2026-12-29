\set ON_ERROR_STOP on
-- Teste da 3.2.0, parte 4: o feed pelo conector. Rode com db/testes/3.2.0_rodar.sh, depois das outras partes.
do $$
declare a integer; b integer; g integer; r jsonb; v uuid; v2 uuid; q text; MUSE constant text := '11111111-1111-1111-1111-111111111111';
  p jsonb := jsonb_build_object('tipo', 'noticia', 'titulo', 'Um passo à frente', 'subtitulo', 'O protótipo andou', 'texto', repeat('Texto da reportagem. ', 20), 'fontes', 'ORT-14 e a reunião de 10/12');
begin
  select min(registro), max(registro) into a, b from membros where status = 'Ativo';
  perform set_config('teste.lider', '', false); perform set_config('teste.studio', '', false);
  insert into grupos (nome, prefixo) values ('NRO_MANAGERS', 'MNG') on conflict do nothing;

  raise notice 'Escrever para o feed';
  perform eu(a, 'leitura', MUSE);
  perform ok(feed_proposta_salvar(p) ->> 'status' = 'sem_permissao' and feed_propostas() ->> 'status' = 'sem_permissao', 'quem não é da mesa, do Studio nem líder, não');
  perform set_config('teste.studio', a::text, false);
  r := feed_proposta_salvar(p); v := (r -> 'item' ->> 'id')::uuid;
  perform ok(r ->> 'status' = 'ok' and (select estado = 'pronto' and publicado_em is null and via_conector = 'Muse' and slug = 'um-passo-a-frente' from feed_itens where id = v), 'quem entra no Studio escreve, e o texto cai na mesa, sem publicar');
  r := feed_proposta_salvar(p); v2 := (r -> 'item' ->> 'id')::uuid;
  perform ok((select slug from feed_itens where id = v2) = 'um-passo-a-frente-2', 'título repetido ganha outro endereço');
  foreach q in array array['titulo', 'subtitulo', 'texto', 'fontes'] loop perform ok(feed_proposta_salvar(p - q) ->> 'campo' = q, 'sem ' || q || ', não'); end loop;
  perform ok(feed_proposta_salvar(p || '{"tipo":"topico"}'::jsonb || jsonb_build_object('texto', repeat('x', 1201))) ->> 'campo' = 'texto', 'história passa de 1.200 caracteres, não');
  perform ok(feed_proposta_salvar(p || '{"texto":"curto"}') ->> 'campo' = 'texto', 'reportagem curta, não');

  raise notice 'Mudar';
  r := feed_propostas(v) -> 'itens' -> 0;
  perform ok(feed_proposta_salvar(p || jsonb_build_object('id', v, 'atualizado_em', now() - interval '1 day')) ->> 'status' = 'conflito', 'a mesa mexeu depois: conflito, não apaga a edição dela');
  perform ok(feed_proposta_salvar(p || jsonb_build_object('id', v, 'titulo', 'Outro título', 'atualizado_em', r ->> 'atualizado_em')) -> 'item' ->> 'titulo' = 'Outro título', 'muda o próprio texto');
  perform ok((select slug from feed_itens where id = v) = 'um-passo-a-frente', 'e o endereço fica');
  perform set_config('teste.lider', b::text, false); perform eu(b, 'leitura', MUSE);
  perform ok(feed_propostas(v) ->> 'status' = 'nao_encontrado' and feed_proposta_salvar(p || jsonb_build_object('id', v, 'atualizado_em', now())) ->> 'status' = 'nao_encontrado', 'outra pessoa não lê nem muda');

  raise notice 'Publicar é da mesa, no portal';
  perform eu(a, 'admin', MUSE);
  begin update feed_itens set estado = 'publicado' where id = v; perform ok(false, 'publicar'); exception when insufficient_privilege then perform ok(true, 'conector não publica, nem com papel de admin'); end;
  perform ok(feed_editorial('pronto') -> 'itens' @> jsonb_build_array(jsonb_build_object('id', v, 'fontes', 'ORT-14 e a reunião de 10/12', 'via_conector', 'Muse')), 'a mesa vê as fontes e o assistente');
  perform eu(a, 'admin');
  update feed_itens set estado = 'publicado', publicado_em = now() where id = v;
  perform ok((select via_conector from feed_itens where id = v) = 'Muse', 'no portal, publica, e a origem fica');
  perform eu(a, 'leitura', MUSE);
  perform ok(feed_proposta_salvar(p || jsonb_build_object('id', v, 'atualizado_em', (select atualizado_em from feed_itens where id = v))) ->> 'status' = 'encerrado', 'publicada, o assistente não muda mais');
  for i in 1..8 loop perform feed_proposta_salvar(p); end loop;
  perform ok(feed_proposta_salvar(p) ->> 'status' = 'muitos', 'até dez por hora');
  insert into reporte_sinalizacoes (registro, relato) values (b, 'x');
  perform ok((select via_conector from reporte_sinalizacoes where registro = b) = 'Muse', 'a sinalização guarda por onde chegou');
  raise notice '3.2.0, parte 4: todas as asserções passaram';
end $$;
