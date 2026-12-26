-- Teste da 3.0.0, a Caixa, os pedidos à antiga, as portas e quem lê o quê.
-- Rode por testes/3.0.0_rodar.sh.
\ir 3.0.0_gente.sql
create or replace function sit(p_reg integer, p_chave text) returns text language sql as $$ select situacao from acessos_concedidos where registro = p_reg and item_id = iid(p_chave) $$;
-- um item da Caixa de alguém, pelo tipo e pelo endereço
create or replace function na_caixa(p_reg integer, p_tipo text, p_href text default null) returns jsonb language sql as $$
  select y from jsonb_array_elements(como(p_reg, 'caixa_minha()') -> 'itens') y where y ->> 'tipo' = p_tipo and (p_href is null or y ->> 'href' = p_href) limit 1 $$;
create or replace function como_sql(p_reg integer, p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform sessao_da_conta(case when p_reg is not null then uid(p_reg) end); execute format('set local role %I', case when p_reg is null then 'anon' else 'authenticated' end);
  begin execute p_sql into n; exception when others then n := -1; end;
  reset role; perform sessao_da_conta(null); return n;
end $$;
do $$
declare r jsonb; i jsonb; v_id text; v_p text; v_f text; a text; n integer; x record; v_ant uuid;
begin
  raise notice 'A Caixa: o pedido';
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"forja","nivel":"leitura","motivo":"Ver o ensaio"}'')'); v_id := r ->> 'id'; v_p := '#/pedidos/' || (r ->> 'protocolo');
  i := na_caixa(501, 'pedido', v_p);
  perform ok(i ->> 'verbo' = 'Decidir' and i #>> '{acao,tipo}' = 'decidir' and i #>> '{acao,etapa}' = 'gestor' and i #>> '{acao,lote}' = 'true' and i #>> '{de,registro}' = '511', 'o gestor tem o que decidir, e dá para decidir dali');
  perform ok(i -> 'servico' = '{"chave":"acesso","nome":"Solicitar acesso","icone":"acessos"}'::jsonb, 'com o serviço do pedido: chave, nome e ícone');
  perform ok(position('solicita o nível' in i ->> 'detalhe') > 0 and (select array_agg(k order by k) from jsonb_object_keys(i) k) = array['acao', 'atrasado', 'de', 'desde', 'detalhe', 'href', 'id', 'peso', 'servico', 'tipo', 'titulo', 'vence_em', 'verbo'], 'a forma do contrato');
  perform ok(na_caixa(511, 'pedido', v_p) is null and na_caixa(521, 'pedido', v_p) is null and na_caixa(531, 'pedido', v_p) is null and na_caixa(17, 'pedido', v_p) is null, 'quem pediu, a dona, outra equipe e o Pessoal não têm nada ali');
  perform como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'pedir_info', 'nota', 'Qual ensaio?')));
  i := na_caixa(511, 'responder', v_p);
  perform ok(i ->> 'verbo' = 'Responder' and i ->> 'detalhe' = 'Qual ensaio?' and i #>> '{servico,chave}' = 'acesso' and i #>> '{de,registro}' = '501' and na_caixa(501, 'pedido', v_p) is null, 'pergunta feita: a vez é de quem pediu');
  perform como(511, format('pedido_responder(%L)', jsonb_build_object('id', v_id, 'texto', 'O de fevereiro')));
  perform como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_id, 'etapa', 'gestor', 'decisao', 'aprovar')));
  i := na_caixa(521, 'concessao', v_p);
  perform ok(i #>> '{acao,tipo}' = 'conceder' and i #>> '{servico,icone}' = 'acessos' and na_caixa(501, 'pedido', v_p) is null and na_caixa(531, 'concessao', v_p) is null, 'aprovado: a vez é da dona, e sai da Caixa do gestor');
  r := como(501, 'caixa_resolvidos(10)');
  perform ok(st(r) = 'ok' and exists (select 1 from jsonb_array_elements(r -> 'itens') y where y ->> 'href' = v_p and y ->> 'resultado' = 'Aprovado' and y #>> '{servico,chave}' = 'acesso' and y ->> 'resolvido_em' is not null), 'e aparece nos resolvidos dele');
  perform como(521, format('pedido_conceder(%L)', jsonb_build_object('id', v_id, 'tarefas', '[true,true]'::jsonb)));
  perform ok(na_caixa(521, 'concessao', v_p) is null and exists (select 1 from jsonb_array_elements(como(521, 'caixa_resolvidos(10)') -> 'itens') y where y ->> 'resultado' = 'Liberado'), 'liberado, sai da dela');

  raise notice 'A Caixa: o resto';
  update acessos_concedidos set vence_em = now() + interval '3 days' where registro = 511 and item_id = iid('forja');
  perform ok(na_caixa(511, 'acesso_vencendo') ->> 'verbo' = 'Renovar', 'acesso a vencer');
  perform como(511, format('acesso_revogar(%L)', jsonb_build_object('id', (select id from acessos_concedidos where registro = 511 and item_id = iid('forja')))));
  perform ok(na_caixa(521, 'retirada', '#/acessos/sistemas/forja') ->> 'verbo' = 'Retirar' and na_caixa(531, 'retirada') is null, 'retirada: de quem cuida do sistema');
  perform como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 512, 'item_id', 'forja', 'motivo', 'Direto')));
  i := na_caixa(521, 'concessao', '#/acessos/sistemas/forja');
  perform ok(i is not null and i -> 'acao' = 'null'::jsonb and i -> 'servico' = 'null'::jsonb, 'concessão sem pedido: leva à página do sistema');
  perform como(17, format('revisao_abrir(%L)', jsonb_build_object('nome', 'De janeiro', 'sensibilidade', '["interno"]'::jsonb)));
  perform ok(na_caixa(521, 'revisao_acesso') is not null or not exists (select 1 from revisao_itens ri join acessos_concedidos c on c.id = ri.acesso_id where c.item_id = iid('forja')), 'conferência: de quem cuida');
  insert into atividades (titulo, codigo, seq, status, responsavel, prazo, criado_por, grupo_id) select 'Medir o eixo', 'TST-9001', 9001, 'a_fazer', 511, (now() at time zone 'America/Sao_Paulo')::date - 2, 501, gid('Sinais') where not exists (select 1 from atividades where codigo = 'TST-9001');
  i := na_caixa(511, 'tarefa');
  perform ok(i ->> 'atrasado' = 'true' and i ->> 'titulo' = 'Medir o eixo' and na_caixa(512, 'tarefa') is null, 'tarefa atrasada, só de quem é responsável');
  perform ok(na_caixa(17, 'conta_pendente') is not null and na_caixa(511, 'conta_pendente') is null, 'contas sem ficha: um item, para o Pessoal');
  perform como(17, 'jornada_abrir(''{"tipo":"entrada","registro":551}'')');
  perform ok(na_caixa(42, 'jornada') is not null and na_caixa(531, 'jornada') is null, 'jornada: o passo do gestor');
  r := como(501, 'caixa_minha()');
  perform ok((select bool_and(x1 >= x2) from (select (y ->> 'atrasado')::boolean x1, lead((y ->> 'atrasado')::boolean) over (order by o) x2 from jsonb_array_elements(como(511, 'caixa_minha()') -> 'itens') with ordinality z(y, o)) q where x2 is not null) is not false, 'o atrasado vem primeiro');
  perform ok(st(como(511, 'caixa_minha()', 'con-1')) = 'ok' and not exists (select 1 from jsonb_array_elements(como(501, 'caixa_minha()', 'con-1') -> 'itens') y where y #>> '{acao,lote}' = 'true'), 'um conector lê a Caixa, mas nada vai em lote para ele');
  perform ok(como(null, 'caixa_minha()', null, null, 'anon') ->> 'codigo' = '42501' and st(como(990, 'caixa_minha()')) = 'sem_ficha', 'sem login ou sem ficha, não');
  -- uma fonte que falha não derruba as outras
  alter table doc_revisoes rename to doc_revisoes_x;
  perform ok(st(como(501, 'caixa_minha()')) = 'ok', 'faltou uma fonte: as outras continuam');
  alter table doc_revisoes_x rename to doc_revisoes;

  raise notice 'O pedido à antiga';
  perform ok(not exists (select 1 from portal_solicitacoes where protocolo is null), 'nenhum pedido sem protocolo, nem os da biometria, que nasciam assim');
  r := como(512, 'portal_abrir_solicitacao(''{"tipo":"acesso","dados":{"item":"Drive da equipe","justificativa":"Guardar os relatórios","tempo_necessario":"6 meses"}}'')');
  perform ok(st(r) = 'ok', 'a tela antiga ainda abre' || coalesce(' ' || (r ->> 'erro'), '')); v_ant := (r ->> 'id')::uuid; v_p := r ->> 'protocolo';
  r := como(512, format('pedido_ver(%L)', v_p));
  perform ok(st(r) = 'ok' and r #>> '{pedido,antigo}' = 'true' and jsonb_array_length(r #> '{pedido,etapas}') >= 1, 'nas telas novas ele aparece com etapa');
  i := na_caixa(17, 'pedido', '#/pedidos/' || v_p);
  perform ok(i #>> '{acao,etapa}' = 'pessoal' and i #>> '{acao,lote}' = 'false' and i #>> '{servico,chave}' = 'acesso' and na_caixa(511, 'pedido', '#/pedidos/' || v_p) is null, 'e na Caixa do Pessoal');
  perform ok(st(como(531, format('pedido_ver(%L)', v_p))) = 'nao_encontrado' and st(como(531, format('pedido_decidir(%L)', jsonb_build_object('id', v_ant, 'etapa', 'pessoal', 'decisao', 'aprovar')))) = 'nao_encontrado', 'outra equipe, não');
  perform ok(st(como(512, format('pedido_decidir(%L)', jsonb_build_object('id', v_ant, 'etapa', 'pessoal', 'decisao', 'aprovar')))) in ('proprio_pedido', 'sem_permissao'), 'nem quem pediu');
  r := como(17, format('pedido_decidir(%L)', jsonb_build_object('id', v_ant, 'etapa', 'pessoal', 'decisao', 'aprovar', 'nota', 'Pode')));
  perform ok(st(r) = 'ok' and (select status from portal_solicitacoes where id = v_ant) in ('aprovada', 'concluida'), 'o Pessoal decide pela tela nova' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(40, format('pedido_decidir(%L)', jsonb_build_object('id', v_ant, 'etapa', 'pessoal', 'decisao', 'recusar', 'nota', 'Não')));
  perform ok(st(r) = 'ja_decidida', 'e o segundo não desfaz');
  r := como(512, 'portal_abrir_solicitacao(''{"tipo":"outro","dados":{"descricao":"Preciso falar com vocês"}}'')'); v_ant := (r ->> 'id')::uuid;
  r := como(17, format('pessoal_solicitacao_decidir(%L)', jsonb_build_object('solicitacao_id', v_ant, 'decisao', 'aprovada', 'resposta', 'Feito')));
  perform ok(st(r) = 'ok', 'a função antiga ainda decide o pedido antigo' || coalesce(' ' || (r ->> 'erro'), ''));

  raise notice 'A porta antiga não pula as etapas (E4, E5)';
  r := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"nave","motivo":"Simular a missão"}'')'); v_id := r ->> 'id'; v_p := r ->> 'protocolo';
  perform ok(st(como(17, format('pessoal_solicitacao_decidir(%L)', jsonb_build_object('solicitacao_id', v_id, 'decisao', 'aprovada', 'resposta', 'Ok', 'conceder', jsonb_build_array(iid('nave')))))) = 'usar_fluxo' and sit(511, 'nave') is null, 'o Pessoal, pela função antiga: recusado');
  perform ok(escreve(17, format('update portal_solicitacoes set status = ''aprovada'' where id = %L', v_id)) is not null and (select status from portal_solicitacoes where id::text = v_id) not in ('aprovada', 'concluida'), 'direto na tabela: recusado');
  perform ok(escreve(17, format('update portal_solicitacoes set nivel = ''administracao'' where id = %L', v_id)) is not null, 'nem o nível muda por ali');
  perform ok(escreve(17, format('update solicitacao_etapas set estado = ''aprovada'' where solicitacao_id = %L', v_id)) is not null and escreve(4, format('insert into solicitacao_etapas (solicitacao_id, ordem, chave, nome, quem, aprovadores) values (%L, 9, ''x'', ''x'', ''{}'', ''{4}'')', v_id)) is not null, 'nem a etapa, nem o admin');
  perform ok(escreve(521, format('insert into solicitacao_eventos (solicitacao_id, tipo, autor, texto) values (%L, ''aprovou'', 521, ''x'')', v_id)) is not null, 'ninguém escreve na linha do tempo por fora');
  perform ok(escreve(511, format('update portal_solicitacoes set status = ''aprovada'' where id = %L', v_id)) is not null and escreve(null, format('update portal_solicitacoes set status = ''aprovada'' where id = %L', v_id)) is not null, 'quem pediu e quem não entrou, menos ainda');

  raise notice 'Quem lê as tabelas direto';
  perform ok(como_sql(531, format('select count(*) from portal_solicitacoes where id = %L', v_id)) = 0 and como_sql(511, format('select count(*) from portal_solicitacoes where id = %L', v_id)) = 1, 'o pedido: quem pediu, não outra equipe');
  a := null;
  for x in select t from unnest(array['solicitacao_etapas', 'solicitacao_eventos', 'acessos_concedidos', 'registro_eventos', 'convites_conta', 'contas_bloqueadas', 'contas_pedidos', 'agentes_ia', 'jornadas', 'jornada_passos', 'revisoes_acesso', 'revisao_itens', 'contas_externas', 'seguranca_config']) t loop
    n := como_sql(531, format('select count(*) from %I', x.t));
    if n > 0 then a := concat_ws(', ', a, x.t || ' (' || n || ')'); end if;
  end loop;
  perform ok(a is null, 'outra equipe não lê as tabelas da 3.0: ' || coalesce(a, 'quatorze conferidas'));
  a := null;
  for x in select c.relname t, c.relrowsecurity rls from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('fluxos_aprovacao', 'servicos_catalogo', 'solicitacao_etapas', 'solicitacao_eventos', 'acessos_concedidos', 'portal_solicitacoes', 'registro_eventos', 'convites_conta', 'contas_bloqueadas', 'contas_pedidos', 'agentes_ia', 'jornadas', 'jornada_passos', 'revisoes_acesso', 'revisao_itens', 'contas_externas', 'seguranca_config', 'perfis_de_acesso', 'perfil_itens') loop
    if not x.rls or como_sql(null, format('select count(*) from %I', x.t)) > 0 then a := concat_ws(', ', a, x.t); end if;
  end loop;
  perform ok(a is null, 'todas com RLS, e sem login nenhuma linha: ' || coalesce(a, 'dezenove tabelas'));
  perform ok((select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname in ('solicitacao_etapas', 'solicitacao_eventos', 'registro_eventos', 'agentes_ia', 'jornadas', 'contas_externas', 'perfis_de_acesso') and not exists (select 1 from pg_policies p where p.tablename = c.relname and p.policyname = 'conta_ativa')) = 0, 'e com a trava da conta ativa');

  raise notice 'Sem login, só convite_ler';
  select string_agg(p.proname, ', ') into a from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prorettype = 'jsonb'::regtype and has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute')
    and p.proname ~ '^(pedido|pedidos|acesso|acessos|sistema|sistemas|servico|servicos|fluxo|fluxos|itens|perfil|perfis|revisao|revisoes|jornada|jornadas|conta|contas|convite|convites|sessao|sessoes|agente|agentes|registro|caixa|diretorio|pessoa|substituto|provisao|rotina|seguranca)(_|$)' and p.proname <> 'convite_ler';
  perform ok(a is null, 'nenhuma outra função da 3.0 atende sem login: ' || coalesce(a, 'conferido'));
  a := null;
  for x in select q from unnest(array['servicos_lista()', 'itens_para_pedir(''{}'')', 'pedido_previa(''{}'')', 'pedido_abrir(''{}'')', 'pedido_ver(''x'')', 'pedidos_meus(null)', 'pedidos_atendimento(null)', 'pedido_decidir(''{}'')', 'pedidos_decidir(''{}'')', 'pedido_responder(''{}'')', 'pedido_comentar(''{}'')', 'pedido_cancelar(gen_random_uuid())', 'pedido_cobrar(gen_random_uuid())',
      'pedido_assumir(gen_random_uuid())', 'pedido_conceder(''{}'')', 'fluxos_lista()', 'fluxo_salvar(''{}'')', 'servico_salvar(''{}'')', 'acessos_meus()', 'acessos_da_pessoa(511)', 'sistemas_lista()', 'sistema_ver(''forja'')', 'sistema_salvar(''{}'')', 'acesso_conceder(''{}'')', 'acesso_revogar(''{}'')', 'acesso_retirar_feito(''{}'')', 'acesso_renovar(''{}'')', 'acessos_exportar()',
      'acessos_importar(''{}'')', 'perfis_lista()', 'perfil_salvar(''{}'')', 'revisoes_lista()', 'revisao_abrir(''{}'')', 'revisao_ver(gen_random_uuid())', 'revisao_decidir(''{}'')', 'agentes_lista()', 'agente_salvar(''{}'')', 'agente_situacao(''{}'')', 'registro_buscar(''{}'')', 'diretorio(''{}'')', 'pessoa_ver(511)', 'conta_externa_salvar(''{}'')', 'substituto_salvar(''{}'')',
      'jornada_abrir(''{}'')', 'jornadas_lista()', 'jornada_ver(gen_random_uuid())', 'jornada_passo(''{}'')', 'jornada_cancelar(gen_random_uuid())', 'contas_lista()', 'conta_bloquear(''{}'')', 'conta_sessoes_encerrar(''{}'')', 'convite_criar(''{}'')', 'convites_lista()', 'convite_cancelar(gen_random_uuid())', 'convite_aceitar(''x'')', 'conta_situacao()', 'conta_pedir_vinculo(''{}'')',
      'contas_pendentes()', 'conta_vincular(''{}'')', 'conta_recusar(''{}'')', 'sessoes_minhas()', 'sessao_encerrar(gen_random_uuid())', 'seguranca_salvar(''{}'')', 'caixa_minha()', 'caixa_resolvidos(10)']) q loop
    r := como(null, x.q, null, null, 'anon');
    if r ->> 'codigo' is distinct from '42501' then a := concat_ws(', ', a, x.q || ' ' || r::text); end if;
    r := como(null, x.q);   -- papel authenticated, mas sem conta no token
    if st(r) is distinct from 'sem_sessao' then a := concat_ws(', ', a, x.q || ' sem conta: ' || r::text); end if;
  end loop;
  perform ok(a is null, 'as 65 funções, chamadas uma a uma sem login e com token sem conta: ' || coalesce(a, 'todas recusam'));

  raise notice 'O que um conector nunca faz (E5)';
  a := null;
  for x in select q from unnest(array['pedido_decidir(''{}'')', 'pedidos_decidir(''{}'')', 'pedido_cancelar(gen_random_uuid())', 'pedido_cobrar(gen_random_uuid())', 'pedido_assumir(gen_random_uuid())', 'pedido_conceder(''{}'')', 'fluxo_salvar(''{}'')', 'servico_salvar(''{}'')', 'sistema_salvar(''{}'')', 'acesso_conceder(''{}'')', 'acesso_revogar(''{}'')',
      'acesso_retirar_feito(''{}'')', 'acesso_renovar(''{}'')', 'acessos_exportar()', 'acessos_importar(''{}'')', 'perfil_salvar(''{}'')', 'revisao_abrir(''{}'')', 'revisao_decidir(''{}'')', 'agente_salvar(''{}'')', 'agente_situacao(''{}'')', 'substituto_salvar(''{}'')', 'conta_externa_salvar(''{}'')', 'jornada_abrir(''{}'')', 'jornada_passo(''{}'')', 'jornada_cancelar(gen_random_uuid())',
      'conta_bloquear(''{}'')', 'conta_sessoes_encerrar(''{}'')', 'convite_criar(''{}'')', 'convite_cancelar(gen_random_uuid())', 'convite_aceitar(''x'')', 'conta_pedir_vinculo(''{}'')', 'conta_vincular(''{}'')', 'conta_recusar(''{}'')', 'sessao_encerrar(gen_random_uuid())', 'seguranca_salvar(''{}'')']) q loop
    if st(como(4, x.q, 'con-1')) is distinct from 'so_no_portal' then a := concat_ws(', ', a, x.q || ' ' || coalesce(st(como(4, x.q, 'con-1')), 'nulo')); end if;
  end loop;
  perform ok(a is null, 'as 35 funções de ato humano, pelo conector de um admin: ' || coalesce(a, 'todas recusam'));

  a := null;
  for x in select p.registro, p.registro in (select reporte_lideres()) as era from perfis p join membros m on m.registro = p.registro and membro_na_equipe(m.status) where p.id = uid(p.registro) loop
    if (como(x.registro, 'reporte_sou_lider()') = 'true'::jsonb) is distinct from x.era then a := concat_ws(', ', a, x.registro::text); end if;
  end loop;
  perform ok(a is null and exists (select 1 from reporte_lideres()), 'quem lidera, para o reporte: a mesma resposta da função antiga' || coalesce(' ' || a, ''));

  raise notice 'A rotina';
  r := como(null, 'rotina_acessos()', null, null, 'service_role');
  perform ok(st(r) = 'ok' and r #>> '{jornadas_rotina,status}' = 'ok' and r #>> '{acessos_vencer,status}' = 'ok' and r #>> '{pedidos_escalar,status}' = 'ok', 'as três partes rodam: ' || r::text);
end $$;

-- ============================================================
-- A parte 8: as portas antigas fechadas
-- ============================================================
\ir ../3.0.0_8_fechar_portas.sql
\ir ../3.0.0_8_fechar_portas.sql
do $$
declare r jsonb; v text; q text;
begin
  raise notice 'Com a parte 8';
  foreach q in array array[format('insert into acessos_concedidos (registro, item_id, ativo) values (531, %L, true)', iid('laboratorio-2')), 'update acessos_concedidos set ativo = false', 'delete from acessos_concedidos', 'update portal_solicitacoes set resposta = ''x''', 'delete from portal_solicitacoes', 'insert into portal_solicitacoes (registro, tipo, titulo, dados) values (17, ''outro'', ''x'', ''{}'')'] loop
    perform ok(escreve(17, q) like '%permission denied%' and escreve(4, q) like '%permission denied%' and escreve(null, q) like '%permission denied%', 'nem o Pessoal, nem o admin, nem sem login: ' || left(q, 34));
  end loop;
  r := como(17, format('acesso_conceder(%L)', jsonb_build_object('registro', 531, 'item_id', 'laboratorio-2', 'motivo', 'Medir')));
  perform ok(st(r) = 'ok', 'as funções continuam escrevendo' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(531, 'portal_abrir_solicitacao(''{"tipo":"outro","dados":{"descricao":"Preciso falar com vocês"}}'')');
  perform ok(st(r) = 'ok' and st(como(17, format('pessoal_solicitacao_decidir(%L)', jsonb_build_object('solicitacao_id', r ->> 'id', 'decisao', 'aprovada', 'resposta', 'Feito')))) = 'ok', 'e as funções antigas também');
end $$;
