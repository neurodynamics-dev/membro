-- Teste da 3.0.0, a biometria do LABBIO de ponta a ponta: o caminho antigo
-- continua valendo, e os acessos dele aparecem direito nas telas novas.
-- Rode por testes/3.0.0_rodar.sh.
\ir 3.0.0_gente.sql
create or replace function bio(p_reg integer) returns acessos_concedidos language sql as $$ select a from acessos_concedidos a where registro = p_reg and item_id = labbio_item_biometria() $$;
create or replace function como_conta(p_conta uuid, p_sql text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform sessao_da_conta(p_conta); set local role authenticated;
  begin execute 'select to_jsonb(x) from (select ' || p_sql || ') y(x)' into r; exception when others then reset role; r := jsonb_build_object('status', 'ERRO', 'erro', sqlerrm); end;
  reset role; perform sessao_da_conta(null); return r;
end $$;
do $$
declare r jsonb; p text; v_sol text; v_p text; g uuid := 'aaaaaaaa-0000-0000-0000-000000000001'; j jsonb;
begin
  raise notice 'O pedido da biometria';
  -- os dados confirmados (inventados) de outra ficha do teste
  insert into cadastro_confirmacoes select (jsonb_populate_record(c, jsonb_build_object('id', case when jsonb_typeof(to_jsonb(c) -> 'id') = 'string' then to_jsonb(gen_random_uuid()) else to_jsonb(990001) end, 'registro', 511, 'confirmado_em', now()))).* from cadastro_confirmacoes c where c.registro = 47 order by c.confirmado_em desc limit 1;
  r := como(511, 'labbio_pedido_criar(''Bancada do ensaio de fevereiro'', ''Até junho'')');
  perform ok(st(r) = 'ok', 'Célia abre o pedido pela tela do LABBIO' || coalesce(' ' || r::text, '')); p := r #>> '{pedido,id}';
  insert into storage.objects (bucket_id, name) values ('biometria', '511/' || p || '/1.jpg');
  r := como(511, format('labbio_pedido_enviar(%L, 1, %L)', p, '511/' || p || '/1.jpg'));
  perform ok(r #>> '{pedido,etapa}' = 'pessoal', 'e envia ao Pessoal' || case when st(r) = 'ok' then '' else r::text end);
  select solicitacao_id::text into v_sol from labbio_pedidos where id::text = p; select protocolo into v_p from portal_solicitacoes where id::text = v_sol;
  r := como(17, 'caixa_minha()');
  perform ok(exists (select 1 from jsonb_array_elements(r -> 'itens') y where y ->> 'tipo' = 'pedido' and y #>> '{acao,solicitacao_id}' = v_sol), 'ele está na Caixa do Pessoal');
  r := como(17, format('pedido_decidir(%L)', jsonb_build_object('id', v_sol, 'etapa', 'pessoal', 'decisao', 'aprovar', 'nota', 'Pode')));
  perform ok(st(r) = 'ok' and (select etapa from labbio_pedidos where id::text = p) = 'labbio' and (bio(511)).id is null, 'aprovar pela tela nova encaminha ao LABBIO, e não concede' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(not exists (select 1 from jsonb_array_elements(como(17, 'caixa_minha()') -> 'itens') y where y #>> '{acao,solicitacao_id}' = v_sol), 'e sai da Caixa do Pessoal');
  r := como(511, 'pedidos_meus(null)');
  perform ok(exists (select 1 from jsonb_array_elements(r -> 'pedidos') y where y ->> 'protocolo' = v_p and y ->> 'estado' = 'em_aprovacao'), 'para Célia, o pedido segue andando' || case when st(r) = 'ok' then coalesce(v_p, ' sem protocolo') else '' end);
  perform ok(st(como(531, format('labbio_pedido_decidir(%L, 1, ''implantado'')', p))) = 'sem_permissao', 'outra equipe não implanta');
  r := como_conta(g, format('labbio_pedido_decidir(%L, 1, ''implantado'')', p));
  perform ok(r #>> '{pedido,etapa}' = 'concedido', 'o LABBIO confirma a digital' || case when st(r) = 'ok' then '' else r::text end);
  perform ok((bio(511)).ativo and (bio(511)).situacao = 'ativo', 'o acesso nasce ativo e a situação acompanha');
  perform ok(exists (select 1 from jsonb_array_elements(como(511, 'acessos_meus()') -> 'acessos') y where y #>> '{item,chave}' = 'labbio_biometria' and y ->> 'situacao' = 'ativo'), 'e aparece nos acessos dela');

  raise notice 'As funções novas não atropelam o LABBIO';
  perform ok(st(como(17, format('acesso_conceder(%L)', jsonb_build_object('registro', 512, 'item_id', 'labbio_biometria', 'motivo', 'Atalho')))) = 'tela_propria', 'conceder biometria é lá');
  perform ok(st(como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"labbio_biometria","motivo":"Entrar no laboratório"}'')')) = 'tela_propria', 'pedir também');

  raise notice 'A saída';
  perform ok(escreve(17, 'update membros set status = ''Desligado'' where registro = 511') is null, 'Célia sai');
  perform ok(not (bio(511)).ativo and (bio(511)).situacao = 'retirando' and (select count(*) from labbio_revogacoes where registro = 511 and confirmada_em is null) = 1, 'a digital vira pendência do LABBIO, uma só, e o acesso já não vale');
  perform ok(not exists (select 1 from jsonb_array_elements(como(17, 'caixa_minha()') -> 'itens') y where y ->> 'tipo' = 'retirada' and y #>> '{de,registro}' = '511' and y ->> 'titulo' ilike '%biom%'), 'sem duplicar a tarefa na Caixa do Pessoal');
  perform ok(not exists (select 1 from notificacoes n where n.criado_em > now() - interval '1 minute' and to_jsonb(n)::text ilike '%biom%' and n.titulo ilike '%tirar%'), 'nem no sino');
  r := como_conta(g, format('labbio_revogacao_confirmar(%L, ''Apagada'')', (select id from labbio_revogacoes where registro = 511 and confirmada_em is null)));
  perform ok(st(r) = 'ok' and (bio(511)).situacao = 'revogado', 'o LABBIO apaga a digital, e só então consta revogado' || coalesce(' ' || (r ->> 'erro'), ''));
end $$;
