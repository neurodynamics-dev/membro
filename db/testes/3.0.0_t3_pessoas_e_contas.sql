-- Teste da 3.0.0, as pessoas e as contas: ficha, contas externas, chegada,
-- saída, convite, bloqueio, sessões, segunda etapa, agentes e registro.
-- Rode por testes/3.0.0_rodar.sh.
\ir 3.0.0_gente.sql
create or replace function aid(p_reg integer, p_chave text) returns text language sql as $$ select id::text from acessos_concedidos where registro = p_reg and item_id = iid(p_chave) $$;
create or replace function sit(p_reg integer, p_chave text) returns text language sql as $$ select situacao from acessos_concedidos where registro = p_reg and item_id = iid(p_chave) $$;
-- uma saída não pode deixar um motivo escrito em lugar de todos
do $$
declare r jsonb; v_id text; a text; x record; n integer; d date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  raise notice 'O diretório e a ficha';
  r := como(511, 'diretorio(''{"busca":"nilo"}'')');
  perform ok(st(r) = 'ok' and r #>> '{pessoas,0,registro}' = '512' and position('telefone' in r::text) = 0 and position('cpf' in r::text) = 0, 'procura gente, sem dado pessoal');
  perform ok(st(como(990, 'diretorio(''{}'')')) = 'sem_ficha', 'conta sem ficha não vê o diretório');
  r := como(511, 'diretorio(''{"situacao":"fora"}'')');
  perform ok(st(r) = 'sem_permissao' or not exists (select 1 from jsonb_array_elements(r -> 'pessoas') y where y ->> 'situacao' in ('Desligado', 'Egresso')), 'quem saiu não aparece para membro comum');
  perform ok(exists (select 1 from jsonb_array_elements(como(17, 'diretorio(''{"situacao":"fora"}'')') -> 'pessoas') y where y ->> 'situacao' = 'Desligado'), 'para o Pessoal, sim');
  r := como(531, 'pessoa_ver(511)');
  perform ok(st(r) = 'ok' and r -> 'conta' = 'null'::jsonb and r -> 'acessos' = 'null'::jsonb and r -> 'pedidos' = 'null'::jsonb and r -> 'contas_externas' = 'null'::jsonb, 'outra equipe vê só a ficha pública');
  r := como(501, 'pessoa_ver(511)');
  perform ok(jsonb_typeof(r -> 'acessos') = 'array', 'o gestor vê os acessos da equipe dele');
  r := como(17, 'pessoa_ver(511)');
  perform ok(jsonb_typeof(r -> 'conta') = 'object' and r #>> '{posso,jornada}' = 'true', 'o Pessoal vê a conta');

  raise notice 'Contas externas e substituto';
  perform ok(st(como(511, 'conta_externa_salvar(''{"provedor":"github","identificador":"celia-prado"}'')')) = 'ok', 'a pessoa diz o usuário do GitHub');
  perform ok(st(como(511, 'conta_externa_salvar(''{"provedor":"google","identificador":"outra@neurodynamics.dev"}'')')) = 'sem_permissao', 'a do Google só quem cuida escreve');
  perform ok(st(como(511, 'conta_externa_salvar(''{"provedor":"github","identificador":"x-1","registro":512}'')')) = 'sem_permissao', 'nem a de outra pessoa');
  perform ok(st(como(512, 'conta_externa_salvar(''{"provedor":"github","identificador":"Celia-Prado"}'')')) = 'invalido', 'um usuário do GitHub é de uma pessoa só');
  perform ok(st(como(511, 'conta_externa_salvar(''{"provedor":"github","identificador":"celia-2"}'')', 'con-1')) = 'so_no_portal', 'conector não troca a identidade de ninguém');
  perform ok(st(como(501, 'substituto_salvar(''{"registro":512}'')')) = 'ok' and st(como(501, 'substituto_salvar(''{"registro":501}'')')) = 'invalido' and st(como(501, 'substituto_salvar(''{"registro":44}'')')) = 'invalido', 'substituto: alguém da equipe, não a si mesmo nem quem saiu');
  perform como(501, 'substituto_salvar(''{"registro":null}'')');

  raise notice 'O convite';
  insert into membros (registro, nome, status, cargo, grupos, gestor_registro) values (561, 'Nova Pessoa', 'Ativo', 'Pesquisadora', '{Sinais}', 501);
  perform ok(st(como(511, 'convite_criar(''{"registro":561,"email":"nova@fora.test"}'')')) = 'sem_permissao' and st(como(17, 'convite_criar(''{"registro":561,"email":"nova@fora.test"}'')', 'con-1')) = 'so_no_portal', 'só quem cuida convida, e no portal');
  r := como(17, 'convite_criar(''{"registro":561,"email":"nova@fora.test"}'')');
  a := substring(r ->> 'link' from 'convite=([0-9a-f]+)$');
  perform ok(st(r) = 'ok' and length(a) = 64, 'o Pessoal convida e recebe o link uma vez' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok((select to_jsonb(c)::text !~ a and c.token_hash <> a from convites_conta c where registro = 561) and not exists (select 1 from registro_eventos e where to_jsonb(e)::text ~ a) and not exists (select 1 from notificacoes y where to_jsonb(y)::text ~ a) and position(a in como(17, 'convites_lista()')::text) = 0, 'o token não fica guardado em lugar nenhum: só o hash');
  r := como(null, format('convite_ler(%L)', a), null, null, 'anon');
  perform ok(st(r) = 'ok' and r ->> 'email' like 'n***@%', 'sem login, lê o convite com o e-mail mascarado');
  perform ok(st(como(null, 'convite_ler(''nada'')', null, null, 'anon')) = 'invalido' and como(null, format('convite_aceitar(%L)', a), null, null, 'anon') ->> 'codigo' = '42501', 'token errado não diz nada; sem login não aceita');
  perform ok(st(como(991, format('convite_aceitar(%L)', a))) = 'outro_email', 'conta de outro e-mail não usa o convite');
  perform ok(st(como(990, format('convite_aceitar(%L)', a), 'con-1')) = 'so_no_portal', 'conector não aceita convite');
  perform ok(st(como(511, format('convite_aceitar(%L)', a))) = 'ja_vinculada', 'quem já tem ficha também não');
  r := como(990, format('convite_aceitar(%L)', a));
  perform ok(st(r) = 'ok' and (select registro from perfis where id = uid(990)) = 561 and (select papel from perfis where id = uid(990)) = 'leitura', 'a pessoa aceita e entra, sem papel nenhum' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(st(como(990, format('convite_aceitar(%L)', a))) = 'usado' and st(como(null, format('convite_ler(%L)', a), null, null, 'anon')) = 'usado', 'e o convite vale uma vez');
  r := como(17, 'convite_criar(''{"registro":551,"email":"outra@fora.test"}'')'); a := substring(r ->> 'link' from 'convite=([0-9a-f]+)$');
  update convites_conta set vence_em = now() - interval '1 minute' where registro = 551;
  perform ok(st(como(991, format('convite_aceitar(%L)', a))) = 'vencido', 'vencido não vale');
  r := como(17, 'convite_criar(''{"registro":551,"email":"outra@fora.test"}'')'); a := substring(r ->> 'link' from 'convite=([0-9a-f]+)$');
  perform ok(st(como(531, format('convite_cancelar(%L)', r ->> 'id'))) = 'sem_permissao' and st(como(17, format('convite_cancelar(%L)', r ->> 'id'))) = 'ok' and st(como(991, format('convite_aceitar(%L)', a))) = 'cancelado', 'cancelado também não');
  perform ok(st(como(511, 'convites_lista()')) = 'sem_permissao', 'e a lista de convites é de quem cuida');

  raise notice 'Conta sem ficha (E6)';
  r := como(991, 'conta_situacao()');
  perform ok(st(r) = 'sem_ficha' and jsonb_array_length(r -> 'contatos') > 0, 'quem entrou sem ficha sabe com quem falar');
  perform ok(st(como(991, 'conta_pedir_vinculo(''{"nome":"Ivo Serra","mensagem":"Entrei em dezembro"}'')')) = 'ok', 'e diz quem é');
  perform ok(st(como(991, 'caixa_minha()')) = 'sem_ficha' and st(como(991, 'acessos_meus()')) = 'sem_ficha' and st(como(991, 'pedidos_meus(null)')) = 'sem_ficha' and st(como(991, 'sistemas_lista()')) = 'sem_ficha', 'mais nada');
  perform ok(escreve(991, format('insert into acessos_concedidos (registro, item_id, ativo) values (551, %L, true)', iid('forja'))) is not null and escreve(991, 'update membros set status = ''Ativo'' where registro = 44') is not null, 'nem escreve direto nas tabelas');
  r := como(17, 'contas_pendentes()');
  perform ok(exists (select 1 from jsonb_array_elements(r -> 'contas') y where y ->> 'conta' = uid(991)::text and y #>> '{sugestoes,0,registro}' = '551'), 'o Pessoal vê, com a sugestão certa');
  perform ok(st(como(511, 'contas_pendentes()')) = 'sem_permissao' and st(como(511, format('conta_vincular(%L)', jsonb_build_object('conta', uid(991), 'registro', 551)))) = 'sem_permissao' and st(como(511, format('conta_recusar(%L)', jsonb_build_object('conta', uid(991), 'motivo', 'Não é da equipe')))) = 'sem_permissao', 'membro comum não vê, não liga nem recusa');
  perform ok(st(como(17, format('conta_vincular(%L)', jsonb_build_object('conta', uid(991), 'registro', 511)))) = 'ja_vinculada', 'a ficha de quem já tem conta não se liga a outra');
  perform ok(st(como(17, format('conta_vincular(%L)', jsonb_build_object('conta', uid(991), 'registro', 551)))) = 'ok' and st(como(991, 'conta_situacao()')) = 'ok', 'ligada, entra');
  insert into auth.users (id, email) values (uid(992), 'estranho@fora.test'); insert into perfis (id, email, papel) values (uid(992), 'estranho@fora.test', 'leitura') on conflict do nothing;
  r := como(17, format('conta_recusar(%L)', jsonb_build_object('conta', uid(992), 'motivo', 'Não é da equipe')));
  perform ok(st(r) = 'ok', 'quem não é da equipe é recusado, com motivo' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(st(como(992, 'caixa_minha()')) in ('sem_ficha', 'conta_bloqueada') and st(como(992, 'caixa_resolvidos(5)')) in ('sem_ficha', 'conta_bloqueada') and st(como(992, 'itens_para_pedir(''{}'')')) in ('sem_ficha', 'conta_bloqueada') and st(como(992, 'pessoa_ver(511)')) in ('sem_ficha', 'conta_bloqueada') and st(como(992, 'sistema_ver(''forja'')')) in ('sem_ficha', 'conta_bloqueada'), 'e não vê nada');
  perform ok(escreve(17, 'update perfis set papel = ''admin'' where registro = 17', 'con-1') is not null, 'conector não muda papel de conta (gatilho)');

  raise notice 'Bloquear conta e encerrar sessões';
  insert into auth.sessions (user_id) values (uid(531)), (uid(531)), (uid(511));
  perform ok(st(como(511, format('conta_bloquear(%L)', jsonb_build_object('conta', uid(531), 'bloquear', true, 'motivo', 'Teste')))) = 'sem_permissao' and st(como(511, 'contas_lista()')) = 'sem_permissao', 'membro comum não bloqueia nem lista contas');
  perform ok(st(como(17, format('conta_bloquear(%L)', jsonb_build_object('conta', uid(17), 'bloquear', true, 'motivo', 'Teste')))) = 'proprio', 'ninguém bloqueia a si mesmo');
  perform ok(st(como(17, format('conta_bloquear(%L)', jsonb_build_object('conta', uid(4), 'bloquear', true, 'motivo', 'Teste')))) = 'sem_permissao', 'o Pessoal não bloqueia um admin');
  perform ok(st(como(17, format('conta_bloquear(%L)', jsonb_build_object('conta', uid(531), 'bloquear', true, 'motivo', '')))) = 'invalido' and st(como(17, format('conta_bloquear(%L)', jsonb_build_object('conta', uid(531), 'bloquear', true, 'motivo', 'Conta usada por outra pessoa')), 'con-1')) = 'so_no_portal', 'sem motivo ou por conector, não');
  r := como(17, format('conta_sessoes_encerrar(%L)', jsonb_build_object('conta', uid(531), 'motivo', 'Aparelho perdido')));
  perform ok(st(r) = 'ok' and (r ->> 'encerradas')::int = 2 and exists (select 1 from auth.sessions where user_id = uid(511)), 'encerra as duas sessões dele, e só as dele' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(17, format('conta_bloquear(%L)', jsonb_build_object('conta', uid(531), 'bloquear', true, 'motivo', 'Conta usada por outra pessoa')));
  perform ok(st(r) = 'ok' and r ->> 'bloqueada' = 'true', 'o Pessoal bloqueia');
  select string_agg(q || ': ' || coalesce(st(como(531, q)), 'nulo'), ', ') into a from unnest(array['caixa_minha()', 'servicos_lista()', 'acessos_meus()', 'pedidos_meus(null)', 'sistemas_lista()', 'diretorio(''{}'')', 'pedido_abrir(''{"servico":"outro","dados":{"descricao":"Oi, tudo bem?"}}'')', 'sessoes_minhas()', 'agentes_lista()', 'jornadas_lista()', 'revisoes_lista()', 'registro_buscar(''{}'')', 'conta_situacao()', 'pedidos_atendimento(null)', 'fluxos_lista()', 'perfis_lista()']) q where st(como(531, q)) is distinct from 'conta_bloqueada';
  perform ok(a is null, 'conta bloqueada não chama nada: ' || coalesce(a, 'dezesseis funções'));
  perform ok(escreve(531, 'select 1 from membros') is not null, 'e não lê as tabelas');
  perform ok(st(como(17, format('conta_bloquear(%L)', jsonb_build_object('conta', uid(531), 'bloquear', false, 'motivo', 'Resolvido')))) = 'ok' and st(como(531, 'caixa_minha()')) = 'ok', 'desbloqueada, volta');
  update perfis set papel = 'leitura' where id in (uid(541), uid(255)) or (papel = 'admin' and id not in (uid(4)));
  r := como(4, 'jornada_abrir(''{"tipo":"saida","registro":4}'')');
  perform ok(st(r) = 'proprio', 'nem o admin abre a própria saída');
  perform ok(st(como(17, 'jornada_abrir(''{"tipo":"saida","registro":4}'')')) = 'ultimo_admin' and (select status from membros where registro = 4) = 'Ativo', 'o último admin não sai');
  update perfis set papel = 'admin' where id = uid(541);
  r := como(4, 'contas_lista()');
  perform ok(st(r) = 'ok' and exists (select 1 from jsonb_array_elements(r -> 'contas') y where y #>> '{pessoa,registro}' = '531'), 'a lista de contas');

  raise notice 'As minhas sessões e a segunda etapa';
  insert into auth.sessions (id, user_id) values ('11111111-0000-0000-0000-000000000001', uid(512));
  r := como(511, 'sessoes_minhas()');
  perform ok(st(r) = 'ok' and jsonb_array_length(r -> 'sessoes') = 1, 'cada pessoa vê as suas');
  perform ok(st(como(511, 'sessao_encerrar(''11111111-0000-0000-0000-000000000001'')')) = 'nao_encontrado' and exists (select 1 from auth.sessions where user_id = uid(512)), 'e não encerra a de outra');
  perform ok(st(como(512, 'sessao_encerrar(''11111111-0000-0000-0000-000000000001'')', 'con-1')) = 'so_no_portal' and st(como(512, 'sessao_encerrar(''11111111-0000-0000-0000-000000000001'')')) = 'ok', 'a sua, sim, e nunca por conector');
  perform ok(como(511, 'sessao_nivel_ok(15)', 'con-1', 1) = 'false'::jsonb and como(511, 'sessao_nivel_ok(15)') = 'true'::jsonb, 'com o interruptor desligado: gente passa, conector nunca');
  perform ok(st(como(17, 'seguranca_salvar(''{"exigir_aal2":true}'')', null, 1)) = 'sem_permissao' and st(como(4, 'seguranca_salvar(''{"exigir_aal2":true}'')')) = 'precisa_aal2', 'o interruptor é do admin, e pede a segunda etapa dele');
  perform ok(st(como(4, 'seguranca_salvar(''{"exigir_aal2":true}'')', null, 1)) = 'ok', 'ligado');
  perform ok(como(511, 'sessao_nivel_ok(15)', 'con-1', 1) = 'false'::jsonb and como(511, 'sessao_nivel_ok(15)', null, 1) = 'true'::jsonb and como(511, 'sessao_nivel_ok(15)', null, 40) = 'false'::jsonb and como(511, 'sessao_nivel_ok(15)') = 'false'::jsonb, 'segunda etapa: recente vale, velha não, conector nunca');
  perform ok(st(como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 511, 'item_id', 'forja', 'motivo', 'Ensaio')))) = 'precisa_aal2' and st(como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 511, 'item_id', 'forja', 'motivo', 'Ensaio')), null, 2)) = 'ok', 'ligado, conceder pede a segunda etapa');
  perform ok(st(como(4, 'seguranca_salvar(''{"exigir_aal2":false}'')', null, 1)) = 'ok', 'desligado de novo');

  raise notice 'Os agentes';
  insert into auth.oauth_clients values ('22222222-2222-2222-2222-222222222222', 'Leitor de teste') on conflict do nothing;
  r := como(511, 'agente_salvar(''{"nome":"Leitor","para_que":"Ler as atividades","escopos":["Atividades"],"conector_id":"22222222-2222-2222-2222-222222222222"}'')');
  v_id := r ->> 'id';
  perform ok(st(r) = 'ok', 'Célia registra o agente dela' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(st(como(511, 'agente_salvar(''{"nome":"Leitor","para_que":"x para outro","dono":512}'')')) = 'sem_permissao', 'e não um no nome de outra pessoa');
  perform ok(not exists (select 1 from jsonb_array_elements(como(531, 'agentes_lista()') -> 'agentes') y where y ->> 'id' = v_id) and exists (select 1 from jsonb_array_elements(como(17, 'agentes_lista()') -> 'agentes') y where y ->> 'id' = v_id), 'outra pessoa não vê, quem cuida vê');
  perform ok(st(como(531, format('agente_situacao(%L)', jsonb_build_object('id', v_id, 'situacao', 'suspenso')))) = 'nao_encontrado', 'nem suspende');
  perform ok(st(como(511, 'acessos_meus()', '22222222-2222-2222-2222-222222222222')) = 'ok', 'o agente lê por ela');
  perform ok(st(como(17, format('agente_situacao(%L)', jsonb_build_object('id', v_id, 'situacao', 'suspenso', 'motivo', 'Lendo demais')))) = 'ok', 'o Pessoal corta');
  perform ok(st(como(511, 'acessos_meus()', '22222222-2222-2222-2222-222222222222')) = 'conta_bloqueada' and st(como(512, 'acessos_meus()', '22222222-2222-2222-2222-222222222222')) = 'conta_bloqueada' and st(como(511, 'acessos_meus()')) = 'ok', 'na hora, para todos, e o portal dela segue');
  perform ok(st(como(511, format('agente_situacao(%L)', jsonb_build_object('id', v_id, 'situacao', 'ativo')))) = 'sem_permissao', 'e a dona não religa o que quem cuida cortou');
  perform ok(st(como(17, format('agente_situacao(%L)', jsonb_build_object('id', v_id, 'situacao', 'ativo')))) = 'ok' and st(como(511, 'acessos_meus()', '22222222-2222-2222-2222-222222222222')) = 'ok', 'quem cuida religa');

  raise notice 'A chegada';
  perform ok(st(como(511, 'jornada_abrir(''{"tipo":"entrada","registro":561}'')')) = 'sem_permissao' and st(como(17, 'jornada_abrir(''{"tipo":"entrada","registro":561}'')', 'con-1')) = 'so_no_portal', 'membro comum e conector não abrem jornada');
  r := como(17, 'jornada_abrir(''{"tipo":"entrada","registro":561}'')'); v_id := r ->> 'id';
  perform ok(st(r) = 'ok', 'o Pessoal abre' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(17, format('jornada_ver(%L)', v_id));
  perform ok(st(r) = 'ok' and exists (select 1 from jsonb_array_elements(r #> '{jornada,passos}') y where y ->> 'chave' = 'conta' and y ->> 'feito' = 'true'), 'o passo da conta já aparece feito, porque ela já entrou');
  perform ok(st(como(531, format('jornada_ver(%L)', v_id))) = 'nao_encontrado' and st(como(531, format('jornada_passo(%L)', jsonb_build_object('id', v_id, 'passo', 'conversa')))) = 'nao_encontrado', 'outra equipe não vê nem marca');
  perform ok(exists (select 1 from jsonb_array_elements(como(501, 'jornadas_lista()') -> 'jornadas') y where y ->> 'id' = v_id) and st(como(531, 'jornadas_lista()')) = 'ok' and not exists (select 1 from jsonb_array_elements(como(531, 'jornadas_lista()') -> 'jornadas') y where y ->> 'id' = v_id), 'na lista de quem tem passo, e só na dele');
  perform ok(st(como(501, format('jornada_passo(%L)', jsonb_build_object('id', v_id, 'passo', 'google')))) = 'sem_permissao' and st(como(501, format('jornada_passo(%L)', jsonb_build_object('id', v_id, 'passo', 'conversa', 'nota', 'Foi boa')))) = 'ok', 'o gestor marca o passo dele, não o dos outros');
  perform ok(st(como(501, format('jornada_cancelar(%L)', v_id))) = 'sem_permissao' and st(como(17, format('jornada_cancelar(%L)', v_id))) = 'ok', 'só quem cuida cancela');
end $$;

-- ============================================================
-- A saída
-- ============================================================
do $$
declare r jsonb; v_id text; v_ped text; a text; n integer; d date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  raise notice 'A saída marcada (E14)';
  -- Duda é dona dos sistemas, lidera o Rui e tem acessos, pedido, sessão, avisos e agente
  perform como(4, format('acesso_conceder(%L)', jsonb_build_object('registro', 521, 'item_id', 'repo-a', 'motivo', 'Código')));
  perform como(4, format('acesso_conceder(%L)', jsonb_build_object('registro', 521, 'item_id', 'lista', 'motivo', 'Lista')));
  update membros set grupos = grupos || '{Comunicação}' where registro = 521;
  perform como(17, format('perfil_salvar(%L)', jsonb_build_object('nome', 'Comunicação', 'grupo_id', gid('Comunicação'), 'ativo', true, 'itens', jsonb_build_array(jsonb_build_object('item_id', iid('mural'), 'nivel', 'leitura')))));
  perform ok(como(521, 'acessos_meus()') #>> '{pelo_grupo,0,item,chave}' = 'mural', 'ela tem um acesso pelo grupo');
  v_ped := como(521, 'pedido_abrir(''{"servico":"outro","dados":{"descricao":"Uma carta de apoio"}}'')') ->> 'id';
  insert into auth.sessions (user_id) values (uid(521));
  insert into push_inscricoes (registro, endpoint, p256dh, auth) values (521, 'https://exemplo.test/p1', rpad('B', 87, 'x'), rpad('a', 22, 'y'));
  insert into portal_agendas values (521, gen_random_uuid());
  perform como(521, 'agente_salvar(''{"nome":"Robô da Duda","para_que":"Avisar da Forja"}'')');
  -- e responde por uma etapa aberta
  a := como(511, 'pedido_abrir(''{"servico":"acesso","item_id":"nave","motivo":"Simular a missão"}'')') ->> 'id';
  perform ok((select aprovadores from solicitacao_etapas where solicitacao_id::text = a and estado = 'aberta') = array[521], 'e um pedido espera por ela');
  r := como(17, format('jornada_abrir(%L)', jsonb_build_object('tipo', 'saida', 'registro', 521, 'data', d + 10, 'quando', 'fim_do_dia', 'status_final', 'Egresso')));
  v_id := r ->> 'id';
  perform ok(st(r) = 'ok' and r ->> 'estado' = 'marcada' and (select status from membros where registro = 521) = 'Ativo' and sit(521, 'lista') = 'ativo', 'marcada para daqui a dez dias: nada muda hoje' || coalesce(' ' || (r ->> 'erro'), ''));
  perform jornadas_rotina();
  perform ok((select status from membros where registro = 521) = 'Ativo', 'a rotina não adianta a data');
  update jornadas set data = d - 1 where id::text = v_id;
  perform jornadas_rotina();

  raise notice 'Chegou o dia';
  perform ok((select status = 'Egresso' and grupos = '{}' from membros where registro = 521), 'a ficha muda e os grupos saem');
  perform ok(not exists (select 1 from acessos_concedidos where registro = 521 and (ativo or situacao in ('ativo', 'preparando', 'suspenso'))) and sit(521, 'lista') = 'revogado' and sit(521, 'repo-a') in ('retirando', 'revogado'), 'nenhum acesso vale, e o que é à mão fica para tirar');
  perform ok(not exists (select 1 from pelo_grupo_todos(521, null)), 'inclusive o que vinha do grupo');
  perform ok(not exists (select 1 from auth.sessions where user_id = uid(521)) and not exists (select 1 from push_inscricoes where registro = 521) and not exists (select 1 from portal_agendas where registro = 521 and feed_token is not null), 'sessões, avisos no aparelho e link da agenda encerrados');
  perform ok(st(como(521, 'caixa_minha()')) = 'conta_bloqueada' and escreve(521, 'select 1 from membros') is not null, 'a conta não chama nem lê mais nada');
  perform ok((select status from portal_solicitacoes where id::text = v_ped) = 'cancelada', 'o pedido dela foi cancelado');
  perform ok((select not (521 = any(aprovadores)) and cardinality(aprovadores) > 0 from solicitacao_etapas where solicitacao_id::text = a and estado = 'aberta'), 'a etapa que esperava por ela passou adiante');
  r := como(17, format('jornada_ver(%L)', v_id));
  perform ok(st(como(17, format('jornada_passo(%L)', jsonb_build_object('id', v_id, 'passo', 'sistemas')))) = 'invalido' and st(como(17, format('jornada_passo(%L)', jsonb_build_object('id', v_id, 'passo', 'liderados')))) = 'invalido' and st(como(17, format('jornada_passo(%L)', jsonb_build_object('id', v_id, 'passo', 'agentes')))) = 'invalido', 'e não se marca "passar adiante" com sistema, gente e agente ainda no nome dela');
  perform ok((select count(*) from itens_de_acesso where dono_registro = 521) > 0 and exists (select 1 from jsonb_array_elements(como(4, 'caixa_minha()') -> 'itens') y where y ->> 'tipo' = 'sistema_sem_dono'), 'os sistemas sem dono aparecem na Caixa do admin');
  update itens_de_acesso set dono_registro = 522 where dono_registro = 521;
  update membros set gestor_registro = 4 where gestor_registro = 521;
  perform ok(st(como(17, format('jornada_passo(%L)', jsonb_build_object('id', v_id, 'passo', 'sistemas')))) = 'ok' and st(como(17, format('jornada_passo(%L)', jsonb_build_object('id', v_id, 'passo', 'liderados')))) = 'ok', 'passados adiante, marcam');
  perform ok(st(como(17, format('jornada_cancelar(%L)', v_id))) = 'encerrado', 'saída já feita não se cancela');
  perform ok(not exists (select 1 from notificacoes y where y.criado_em > now() - interval '1 minute' and to_jsonb(y)::text ~* 'egress|deslig'), 'nenhum aviso diz o motivo');

  raise notice 'A ficha mudou por fora';
  perform como(4, format('acesso_conceder(%L)', jsonb_build_object('registro', 512, 'item_id', 'lista', 'motivo', 'Lista')));
  perform ok(sit(512, 'lista') = 'ativo', 'Nilo tem a lista');
  perform ok(escreve(17, 'update membros set status = ''Desligado'' where registro = 512', 'con-1') is not null, 'conector não desliga ninguém');
  perform ok(escreve(17, 'update membros set status = ''Desligado'' where registro = 512') is null, 'o Pessoal muda a ficha pela tela antiga');
  perform ok(sit(512, 'lista') = 'revogado' and not exists (select 1 from acessos_concedidos where registro = 512 and ativo) and exists (select 1 from jornadas where registro = 512 and tipo = 'saida' and automatica and executada_em is not null), 'e a saída acontece do mesmo jeito, com a jornada aberta sozinha');

  raise notice 'O registro';
  r := como(17, 'registro_buscar(''{"limite":200}'')');
  perform ok(st(r) = 'ok' and jsonb_array_length(r -> 'eventos') > 20, 'o Pessoal lê tudo');
  r := como(511, 'registro_buscar(''{"limite":200}'')');
  perform ok(st(r) = 'ok' and not exists (select 1 from jsonb_array_elements(r -> 'eventos') y where y #>> '{pessoa,registro}' = '521' and coalesce(y #>> '{autor,registro}', '') <> '511'), 'Célia, só o que lhe diz respeito');
  perform ok(exists (select 1 from jsonb_array_elements(como(17, 'registro_buscar(''{"tipo":"conta","limite":100}'')') -> 'eventos') y where y ->> 'acao' = 'bloqueou'), 'por tipo');
  perform ok(escreve(17, 'delete from registro_eventos') is not null and escreve(4, 'update registro_eventos set texto = ''x''') is not null and escreve(4, 'delete from solicitacao_eventos') is not null and escreve(4, 'update solicitacao_eventos set texto = ''x''') is not null, 'o registro e a linha do tempo só acrescentam: nem o admin apaga ou muda');
  begin update solicitacao_eventos set texto = 'x'; perform ok(false, 'devia recusar'); exception when others then perform ok(sqlerrm not like 'FALHOU%', 'nem o dono da tabela'); end;
end $$;

-- Se o banco não puder apagar sessões do Auth, a saída e o bloqueio não param
do $$ begin create role t_sem_auth; exception when duplicate_object then null; end $$;
grant usage on schema public, auth to t_sem_auth;
grant select on public.perfis to t_sem_auth;
grant create on schema public to t_sem_auth;
alter function public.sessoes_apagar(uuid) owner to t_sem_auth;
do $$
declare r jsonb;
begin
  raise notice 'Sem permissão no Auth';
  insert into auth.sessions (user_id) values (uid(531));
  perform ok(st(como(17, format('conta_sessoes_encerrar(%L)', jsonb_build_object('conta', uid(531), 'motivo', 'Aparelho perdido')))) = 'indisponivel', 'encerrar sessões diz que não conseguiu, em vez de fingir');
  perform ok(st(como(17, format('conta_bloquear(%L)', jsonb_build_object('conta', uid(531), 'bloquear', true, 'motivo', 'Aparelho perdido')))) = 'ok' and st(como(531, 'caixa_minha()')) = 'conta_bloqueada', 'o bloqueio vale do mesmo jeito');
  perform ok(escreve(17, 'update membros set status = ''Desligado'' where registro = 531') is null, 'o Pessoal muda a ficha');
  perform ok((select status from membros where registro = 531) = 'Desligado' and exists (select 1 from jornadas where registro = 531 and tipo = 'saida' and executada_em is not null), 'e a saída acontece');
end $$;
alter function public.sessoes_apagar(uuid) owner to postgres;
drop owned by t_sem_auth;
drop role t_sem_auth;
