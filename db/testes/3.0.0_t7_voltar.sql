-- Teste da 3.0.0, o plano de volta do _3.0/DOMINIO.md: com pedidos e
-- acessos novos no meio do caminho, volta ao que era, a tela antiga
-- funciona, e as partes 1 a 7 entram de novo. Rode por testes/3.0.0_rodar.sh.
\ir 3.0.0_gente.sql
create temp table guarda (nome text, id text);
do $$
declare r jsonb;
begin
  raise notice 'Com a 3.0 no ar';
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"forja","motivo":"Ver o ensaio"}'')'); insert into guarda values ('aberto', r ->> 'id');
  r := como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 512, 'item_id', 'cofrinho', 'motivo', 'Chave')));
  perform como(521, format('pedido_conceder(%L)', jsonb_build_object('acesso_id', r ->> 'id', 'tarefas', '[true]'::jsonb)));
  perform como(521, format('acesso_revogar(%L)', jsonb_build_object('id', r ->> 'id', 'motivo', 'Fim')));
  perform como(17, format('conta_bloquear(%L)', jsonb_build_object('conta', uid(531), 'bloquear', true, 'motivo', 'Conta usada por outra pessoa')));
  perform ok(st(como(531, 'pedidos_meus(null)')) = 'conta_bloqueada', 'há um pedido aberto, uma retirada e uma conta bloqueada');
end $$;
\ir ../3.0.0_8_fechar_portas.sql
-- ------ o passo 2 do plano, como está no DOMINIO.md ------
grant insert, update, delete on public.acessos_concedidos, public.portal_solicitacoes to authenticated;
delete from public.migracoes where id = '3.0.0_8_fechar_portas';
-- ------ o passo 3 ------
do $$
declare x text;
begin
  if to_regclass('cron.job') is not null then execute 'select cron.unschedule(''soma-acessos'')'; end if;
  foreach x in array array['acessos_concedidos.acesso_anotar', 'acessos_concedidos.acesso_saiu_da_revisao', 'acessos_concedidos.acesso_sincronizar', 'grupo_papeis.so_gente', 'itens_de_acesso.aa_sistema_guardar', 'itens_de_acesso.sistema_completar',
    'labbio_pedidos.labbio_pedido_humano', 'labbio_revogacoes.labbio_revogacao_fecha', 'membros.membro_acessos', 'membros.membro_so_gente', 'perfis.so_gente', 'portal_solicitacoes.pedido_encerrou', 'portal_solicitacoes.pedido_guardar'] loop
    execute format('drop trigger if exists %I on public.%I', split_part(x, '.', 2), split_part(x, '.', 1));
  end loop;
end $$;
alter table public.acessos_concedidos drop constraint if exists acessos_concedidos_situacao_ck, alter column situacao drop not null, alter column origem drop not null;
\i :antes
delete from public.migracoes where id like '3.0.0\_%';
-- ------ fim ------
do $$
declare r jsonb; v uuid;
begin
  raise notice 'De volta';
  perform ok(not exists (select 1 from pg_trigger t join pg_proc p on p.oid = t.tgfoid where not t.tgisinternal and t.tgrelid::regclass::text in ('acessos_concedidos', 'membros', 'perfis', 'grupo_papeis', 'itens_de_acesso', 'portal_solicitacoes', 'labbio_pedidos', 'labbio_revogacoes')
    and p.proname in ('acesso_anotar', 'acesso_sincronizar', 'acesso_saiu_da_revisao', 'so_gente', 'sistema_guardar', 'sistema_completar', 'labbio_pedido_humano', 'labbio_revogacao_fecha', 'membro_acessos', 'membro_so_gente', 'pedido_encerrou', 'pedido_guardar')), 'nenhum gatilho da 3.0 nas tabelas de antes');
  r := como(512, 'portal_abrir_solicitacao(''{"tipo":"acesso","dados":{"item":"Drive da equipe","justificativa":"Guardar os relatórios","tempo_necessario":"6 meses"}}'')'); v := (r ->> 'id')::uuid;
  r := como(17, format('pessoal_solicitacao_decidir(%L)', jsonb_build_object('solicitacao_id', v, 'decisao', 'aprovada', 'resposta', 'Pode', 'conceder', jsonb_build_array(iid('drive-da-equipe')))));
  perform ok(st(r) = 'ok' and exists (select 1 from acessos_concedidos where registro = 512 and item_id = iid('drive-da-equipe') and ativo), 'a tela antiga abre, decide e concede' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(17, format('pessoal_solicitacao_decidir(%L)', jsonb_build_object('solicitacao_id', (select id from guarda where nome = 'aberto'), 'decisao', 'recusada', 'resposta', 'Peça de novo')));
  perform ok(st(r) = 'ok', 'e fecha o pedido que nasceu na 3.0' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(escreve(17, 'update acessos_concedidos set ativo = false where registro = 512 and item_id = iid(''drive-da-equipe'')') is null and escreve(17, format('insert into acessos_concedidos (registro, item_id, ativo) values (501, %L, true)', iid('laboratorio-2'))) is null, 'a matriz antiga grava');
  perform ok(not (select ativo from acessos_concedidos where registro = 512 and item_id = iid('cofrinho')), 'o que a 3.0 revogou continua sem valer');
  perform ok(st(como(531, 'portal_abrir_solicitacao(''{"tipo":"outro","dados":{"descricao":"Oi, sou eu"}}'')')) = 'ok', 'atenção: a conta bloqueada pela 3.0 volta a entrar (está dito no plano)');
end $$;
set client_min_messages = warning;
\o /dev/null
\ir ../3.0.0_1_sistemas_e_fluxos.sql
\ir ../3.0.0_2_pedidos.sql
\ir ../3.0.0_3_acessos.sql
\ir ../3.0.0_4_perfis_e_revisoes.sql
\ir ../3.0.0_5_pessoas.sql
\ir ../3.0.0_6_contas.sql
\ir ../3.0.0_7_caixa_e_rotina.sql
\o
set client_min_messages = notice;
do $$
declare r jsonb;
begin
  raise notice 'E de novo a 3.0';
  perform ok(st(como(531, 'pedidos_meus(null)')) = 'conta_bloqueada', 'a conta bloqueada volta a estar bloqueada');
  perform ok((select situacao = 'ativo' from acessos_concedidos where registro = 501 and item_id = iid('laboratorio-2')) and (select situacao = 'revogado' from acessos_concedidos where registro = 512 and item_id = iid('drive-da-equipe')), 'o que a tela antiga gravou no intervalo ganha a situação certa');
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"forja","motivo":"Ver o ensaio"}'')');
  perform ok(st(r) = 'ok' and st(rotina_acessos()) = 'ok', 'e os pedidos seguem' || coalesce(' ' || (r ->> 'erro'), ''));
end $$;
