-- Teste da 3.0.0, o Diretório Ativo: solicitar inclusão, política do grupo,
-- incluir com prazo, sair, recursos do grupo e a sincronização.
-- Rode por testes/3.0.0_rodar.sh.
\ir 3.0.0_gente.sql
create or replace function sitg(p_reg integer, p_grupo text) returns text language sql as $$ select situacao from acessos_concedidos a join grupos g on g.item_id = a.item_id where a.registro = p_reg and g.nome = p_grupo $$;
create or replace function aidg(p_reg integer, p_grupo text) returns uuid language sql as $$ select a.id from acessos_concedidos a join grupos g on g.item_id = a.item_id where a.registro = p_reg and g.nome = p_grupo $$;
create or replace function em(p_reg integer, p_grupo text) returns boolean language sql as $$ select coalesce(grupos, '{}') @> array[p_grupo] from membros where registro = p_reg $$;
-- a função de borda: chave de serviço
create or replace function borda(p_sql text) returns jsonb language sql as $$ select como(null, p_sql, null, null, 'service_role') $$;

do $$
declare r jsonb; q jsonb; v_p text; v_id uuid; g integer; n integer; v_l uuid; it jsonb; v_t integer; x text; v_ps jsonb;
begin
  raise notice 'O grupo como item';
  insert into grupos (nome, prefixo, responsaveis) values ('Aurora', 'AUR', '{521}'), ('Aurora Solo', 'AURS', '{}'), ('Mesa', 'MES', '{521}'), ('Cofre de papéis', 'CDP', '{521}');
  update grupos set pai_id = gid('Aurora') where nome = 'Aurora Solo';
  insert into grupo_papeis (grupo_id, papel) values (gid('Cofre de papéis'), 'pessoal');
  perform ok(not exists (select 1 from grupos where item_id is null), 'todo grupo tem item');
  perform ok((select tipo || provisao || chave from itens_de_acesso where id = (select item_id from grupos where nome = 'Aurora')) = 'grupogrupogrupo-aur', 'com chave do prefixo');
  perform ok(sitg(501, 'Sinais') = 'ativo' and (select vence_em is null from acessos_concedidos where id = aidg(501, 'Sinais')), 'quem já estava no grupo tem linha, sem prazo');
  perform ok(jsonb_array_length(como(511, 'acessos_meus()') -> 'acessos') = 0 and not exists (select 1 from jsonb_array_elements(como(17, 'sistemas_lista()') -> 'sistemas') y where y ->> 'tipo' = 'grupo'), 'grupo não aparece em Acessos nem em Sistemas');
  perform ok(not exists (select 1 from jsonb_array_elements(como(17, 'acessos_exportar()') -> 'linhas') y where y ->> 'chave' like 'grupo-%'), 'nem na planilha');
  r := como(521, format('sistema_salvar(%L)', jsonb_build_object('chave', 'grupo-aur', 'descricao', 'x')));
  perform ok(st(r) = 'tela_propria', 'o item do grupo não se muda em Sistemas');
  perform ok(not exists (select 1 from jsonb_array_elements(como(4, 'caixa_minha()') -> 'itens') y where y ->> 'tipo' = 'sistema_sem_dono' and y ->> 'titulo' like 'Aurora%'), 'nem vira pendência de sistema sem responsável');

  raise notice 'Solicitar inclusão: gestor, depois responsável';
  r := como(511, format('pedido_previa(%L)', jsonb_build_object('servico', 'grupo', 'item_id', 'grupo-aur')));
  perform ok(st(r) = 'ok' and jsonb_array_length(r -> 'etapas') = 2 and r #>> '{etapas,0,chave}' = 'gestor' and r #>> '{etapas,1,chave}' = 'responsavel', 'a prévia mostra as duas etapas' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(st(como(511, format('pedido_previa(%L)', jsonb_build_object('servico', 'acesso', 'item_id', 'grupo-aur')))) = 'invalido' and st(como(511, format('pedido_previa(%L)', jsonb_build_object('servico', 'grupo', 'item_id', 'forja')))) = 'invalido', 'cada serviço só com o seu catálogo');
  r := como(511, format('pedido_abrir(%L)', jsonb_build_object('servico', 'grupo', 'item_id', 'grupo-aur', 'dias', 60, 'motivo', 'Entrei no projeto Aurora')));
  v_p := r ->> 'id'; perform ok(st(r) = 'ok', 'Célia solicita' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(not em(511, 'Aurora'), 'e ainda não entrou');
  perform ok(st(como(511, format('pedido_abrir(%L)', jsonb_build_object('servico', 'grupo', 'item_id', 'grupo-aur', 'motivo', 'De novo, por engano')))) = 'ja_pedido', 'não solicita duas vezes');
  perform ok(exists (select 1 from jsonb_array_elements(como(501, 'caixa_minha()') -> 'itens') y where y::text like '%Aurora%'), 'aparece na Caixa do gestor');
  perform ok(st(como(531, format('pedido_decidir(%L)', jsonb_build_object('id', v_p, 'etapa', 'gestor', 'decisao', 'aprovar')))) in ('sem_permissao', 'nao_encontrado', 'nao_e_sua_vez'), 'outra pessoa não decide');
  r := como(501, format('pedido_decidir(%L)', jsonb_build_object('id', v_p, 'etapa', 'gestor', 'decisao', 'aprovar')));
  perform ok(st(r) = 'ok' and not em(511, 'Aurora'), 'o gestor aprova, falta o responsável' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(jsonb_array_length(como(521, 'diretorio_grupo(''AUR'')') -> 'solicitacoes') = 1, 'a responsável vê a solicitação na página do grupo');
  r := como(521, format('pedido_decidir(%L)', jsonb_build_object('id', v_p, 'etapa', 'responsavel', 'decisao', 'aprovar')));
  perform ok(st(r) = 'ok' and em(511, 'Aurora') and sitg(511, 'Aurora') = 'ativo', 'a responsável aprova e ela entra' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok((select vence_em between now() + interval '58 days' and now() + interval '62 days' from acessos_concedidos where id = aidg(511, 'Aurora')), 'com o prazo solicitado');
  perform ok((select status from portal_solicitacoes where id::text = v_p) = 'concluida', 'e a solicitação se encerra');
  r := como(511, 'diretorio_meu()');
  perform ok(st(r) = 'ok' and exists (select 1 from jsonb_array_elements(r -> 'grupos') y where y #>> '{grupo,prefixo}' = 'AUR' and y ->> 'vence_em' is not null), 'Aurora está em Meus grupos' || coalesce(' ' || (r ->> 'erro'), ''));

  raise notice 'Vencer, sair, renovar';
  r := como(511, format('acesso_renovar(%L)', jsonb_build_object('id', aidg(511, 'Aurora'), 'dias', 90, 'motivo', 'O projeto continua')));
  perform ok(st(r) = 'ok' and r ->> 'protocolo' is not null and (select servico from portal_solicitacoes where protocolo = r ->> 'protocolo') = 'grupo', 'renovar abre solicitação de grupo' || coalesce(' ' || (r ->> 'erro'), ''));
  perform como(511, format('pedido_cancelar(%L)', jsonb_build_object('id', (select id from portal_solicitacoes where protocolo = r ->> 'protocolo'))));
  update portal_solicitacoes set status = 'cancelada' where protocolo = r ->> 'protocolo' and status in ('aberta', 'em_analise');
  update acessos_concedidos set vence_em = now() - interval '1 minute' where id = aidg(511, 'Aurora');
  perform acessos_vencer();
  perform ok(not em(511, 'Aurora') and sitg(511, 'Aurora') = 'vencido', 'venceu: sai do grupo sozinha');
  r := como(521, format('grupo_incluir(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'registros', '[511,512]'::jsonb, 'dias', 30, 'motivo', 'Reforço de janeiro')));
  perform ok(st(r) = 'ok' and em(511, 'Aurora') and em(512, 'Aurora') and (select count(*) from acessos_concedidos where item_id = (select item_id from grupos where nome = 'Aurora') and vence_em is not null and situacao = 'ativo') = 2, 'a responsável inclui duas pessoas com prazo' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(512, format('acesso_revogar(%L)', jsonb_build_object('id', aidg(512, 'Aurora'))));
  perform ok(st(r) = 'ok' and not em(512, 'Aurora') and sitg(512, 'Aurora') = 'revogado', 'Nilo sai por conta própria');
  perform ok(st(como(531, format('grupo_incluir(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'registros', '[531]'::jsonb)))) = 'sem_permissao', 'quem não responde pelo grupo não inclui');
  perform ok(st(como(521, format('grupo_incluir(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'registros', '[521]'::jsonb)))) = 'proprio_pedido', 'a responsável não se inclui');
  perform ok(st(como(521, format('grupo_incluir(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'registros', '[512]'::jsonb)), 'con-1')) = 'so_no_portal', 'nem por conector');
  update membros set grupos = array_append(grupos, 'Mesa') where registro = 512;
  perform ok(sitg(512, 'Mesa') = 'ativo', 'entrou pela ficha: a linha nasce junto');
  update membros set grupos = array_remove(grupos, 'Mesa') where registro = 512;
  perform ok(sitg(512, 'Mesa') = 'revogado', 'e fecha quando sai');
  perform como(17, format('grupo_salvar(%L)', jsonb_build_object('id', gid('Mesa'), 'nome', 'Mesa redonda', 'prefixo', 'MES')));
  perform ok((select nome from itens_de_acesso where chave = 'grupo-mes') = 'Mesa redonda', 'o item segue o nome do grupo');
  n := (select count(*) from acessos_concedidos where situacao = 'ativo' and item_id = (select item_id from grupos where nome = 'Sinais'));
  r := como(17, format('grupo_salvar(%L)', jsonb_build_object('id', gid('Sinais'), 'nome', 'Sinais vitais', 'prefixo', (select prefixo from grupos where nome = 'Sinais'))));
  perform ok(st(r) = 'ok' and (select count(*) from acessos_concedidos where situacao = 'ativo' and item_id = (select item_id from grupos where nome = 'Sinais vitais')) = n and em(501, 'Sinais vitais'), 'renomear não encerra a participação de ninguém');
  perform como(17, format('grupo_salvar(%L)', jsonb_build_object('id', gid('Sinais vitais'), 'nome', 'Sinais', 'prefixo', (select prefixo from grupos where nome = 'Sinais vitais'))));

  raise notice 'A política';
  perform ok(st(como(531, format('grupo_politica_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'entrada', 'aberta')))) = 'sem_permissao', 'quem não responde não muda a política');
  r := como(521, format('grupo_politica_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'entrada', 'aberta', 'prazo_padrao_dias', 90, 'prazo_maximo_dias', 180)));
  perform ok(st(r) = 'ok', 'a responsável abre a entrada' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(531, format('pedido_abrir(%L)', jsonb_build_object('servico', 'grupo', 'item_id', 'grupo-aur', 'motivo', 'Cobertura do lançamento')));
  perform ok(st(r) = 'ok' and em(531, 'Aurora'), 'entrada aberta: entra na hora' || coalesce(' ' || (r ->> 'erro'), ''));
  perform como(521, format('grupo_politica_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'entrada', 'fechada')));
  r := como(512, format('pedido_previa(%L)', jsonb_build_object('servico', 'grupo', 'item_id', 'grupo-aur')));
  perform ok(st(r) = 'fechado' and r #>> '{responsaveis,0,registro}' = '521', 'fechada: diz com quem falar');
  perform ok(st(como(512, format('pedido_abrir(%L)', jsonb_build_object('servico', 'grupo', 'item_id', 'grupo-aur', 'motivo', 'Quero entrar')))) = 'fechado', 'e não abre solicitação');
  perform como(521, format('grupo_politica_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'entrada', 'aprovacao')));
  perform ok(st(como(521, format('grupo_politica_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'prazo_padrao_dias', 300, 'prazo_maximo_dias', 90)))) = 'invalido', 'o prazo sugerido não passa do máximo');

  raise notice 'Grupo com papel no portal';
  perform ok(st(como(521, format('grupo_politica_salvar(%L)', jsonb_build_object('grupo_id', gid('Cofre de papéis'), 'entrada', 'aberta')))) = 'sem_permissao', 'a responsável não muda a política');
  perform ok(st(como(17, format('grupo_politica_salvar(%L)', jsonb_build_object('grupo_id', gid('Cofre de papéis'), 'entrada', 'aberta')))) = 'invalido', 'e nem o Pessoal abre a entrada');
  update grupos set entrada = 'aberta' where nome = 'Cofre de papéis';   -- mesmo que alguém force na tabela
  r := como(512, format('pedido_previa(%L)', jsonb_build_object('servico', 'grupo', 'item_id', 'grupo-cdp')));
  perform ok(jsonb_array_length(r -> 'etapas') = 2 and r #>> '{etapas,1,chave}' = 'pessoal', 'continua com duas pessoas: responsável e Depto. de Pessoal');
  update grupos set entrada = 'aprovacao' where nome = 'Cofre de papéis';
  perform ok(st(como(521, format('grupo_incluir(%L)', jsonb_build_object('grupo_id', gid('Cofre de papéis'), 'registros', '[512]'::jsonb)))) = 'usar_fluxo', 'a responsável não inclui direto');
  perform ok(st(como(521, format('grupo_membros_salvar(%L)', jsonb_build_object('grupo_id', gid('Cofre de papéis'), 'adicionar', '[512]'::jsonb)))) = 'usar_fluxo', 'nem pela função antiga');
  perform ok(st(como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 512, 'item_id', 'grupo-cdp', 'motivo', 'Atalho')))) = 'tela_propria' and not em(512, 'Cofre de papéis'), 'nem por Acessos');
  r := como(512, format('pedido_abrir(%L)', jsonb_build_object('servico', 'grupo', 'item_id', 'grupo-cdp', 'motivo', 'Vou ajudar o Pessoal')));
  v_p := r ->> 'id';
  r := como(521, format('pedido_decidir(%L)', jsonb_build_object('id', v_p, 'etapa', 'responsavel', 'decisao', 'aprovar')));
  perform ok(st(r) = 'ok' and not em(512, 'Cofre de papéis'), 'uma aprovação não basta' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(17, format('pedido_decidir(%L)', jsonb_build_object('id', v_p, 'etapa', 'pessoal', 'decisao', 'aprovar')));
  perform ok(st(r) = 'ok' and em(512, 'Cofre de papéis'), 'com a segunda, entra' || coalesce(' ' || (r ->> 'erro'), ''));
  perform como(17, format('acesso_revogar(%L)', jsonb_build_object('id', aidg(512, 'Cofre de papéis'), 'motivo', 'Fim do teste')));
  perform ok(not em(512, 'Cofre de papéis'), 'e o Pessoal retira');

  raise notice 'Os recursos do grupo';
  r := como(17, format('sistema_salvar(%L)', jsonb_build_object('nome', 'Pasta Aurora', 'chave', 'pasta-aur', 'tipo', 'pasta', 'sensibilidade', 'interno', 'provisao', 'google', 'provisao_cfg', jsonb_build_object('alvo', 'drive', 'pasta_id', 'abc'), 'dono_registro', 521)));
  perform ok(st(r) = 'ok', 'uma pasta do Drive no catálogo' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(st(como(531, format('grupo_recurso_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'item_id', 'pasta-aur')))) = 'sem_permissao', 'quem não responde pela pasta não a dá ao grupo');
  perform ok(st(como(521, format('grupo_recurso_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'item_id', 'nave')))) = 'invalido', 'recurso crítico não vai por grupo');
  r := como(521, format('grupo_recurso_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'item_id', 'pasta-aur', 'nivel', 'edicao')));
  perform ok(st(r) = 'ok' and r ->> 'abertos' = '2', 'a responsável dá a pasta ao grupo, e quem já está nele recebe' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(521, format('grupo_recurso_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'item_id', 'forja', 'nivel', 'leitura')));
  r := como(521, format('grupo_recurso_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'item_id', 'forja', 'tirar', true)));
  perform ok(st(r) = 'ok' and r ->> 'encerrados' = '2' and not exists (select 1 from acessos_concedidos where item_id = iid('forja') and origem = 'perfil' and situacao in ('preparando', 'ativo')), 'tirar do grupo tira de todos' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(st(como(17, format('perfil_salvar(%L)', jsonb_build_object('nome', 'Errado', 'grupo_id', gid('Aurora'), 'itens', jsonb_build_array(jsonb_build_object('item_id', 'grupo-mes')))))) = 'invalido', 'um grupo não dá outro grupo');
  r := como(511, 'diretorio_recursos()');
  perform ok(st(r) = 'ok' and exists (select 1 from jsonb_array_elements(r -> 'recursos') y where y ->> 'chave' = 'pasta-aur' and y #>> '{grupos,0,grupo,prefixo}' = 'AUR' and y ->> 'alvo' is null), 'a pasta aparece em Recursos com o grupo, sem o endereço interno' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(511, 'diretorio_grupo(''AURS'')');
  perform ok(r #>> '{recursos,0,de,prefixo}' = 'AUR' and r -> 'historico' = '[]'::jsonb, 'o subgrupo herda, e membro comum não vê o histórico' || coalesce(' ' || (r ->> 'erro'), ''));

  raise notice 'A conexão';
  perform ok(st(como(521, 'diretorio_conexoes()')) = 'sem_permissao' and st(como(521, format('ligacao_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'provedor', 'google', 'alvo', 'aurora@nro.test')))) = 'sem_permissao', 'só admin e Pessoal conectam');
  perform ok(st(como(17, format('ligacao_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'provedor', 'google', 'alvo', 'aurora@googlegroups.com')))) = 'invalido', 'grupo fora do domínio não serve');
  perform ok(st(como(17, format('ligacao_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'provedor', 'google', 'alvo', 'aurora@nro.test', 'modo', 'aplicar')))) = 'invalido', 'não aplica sem ter conferido');
  r := como(17, format('ligacao_salvar(%L)', jsonb_build_object('grupo_id', gid('Aurora'), 'provedor', 'google', 'alvo', 'Aurora@nro.test')));
  v_l := (r ->> 'id')::uuid; perform ok(st(r) = 'ok' and r ->> 'modo' = 'conferir', 'conecta, só conferindo' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(st(como(17, 'ligacoes_proximas(''{}'')')) = 'ERRO' and st(como(17, 'ligacao_registrar(''{}'')')) = 'ERRO', 'nem o Pessoal fala pela função de borda');
  r := borda('ligacoes_proximas(''{}'')'); it := r #> '{itens,0}'; v_t := (it ->> 'tentativa')::integer;
  perform ok(st(r) = 'ok' and it ->> 'alvo' = 'aurora@nro.test' and it ->> 'modo' = 'conferir', 'a função recebe a conexão' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok((select jsonb_agg(y ->> 'conta' order by y ->> 'conta') from jsonb_array_elements(it -> 'pessoas') y) = '["celia@nro.test","otto@nro.test"]'::jsonb, 'com quem deve estar: ' || (it -> 'pessoas')::text);
  perform ok(it #>> '{recursos,0,acao}' = 'dar' and it #>> '{recursos,0,nivel}' = 'edicao' and it #>> '{recursos,0,cfg,pasta_id}' = 'abc', 'e a pasta que o grupo recebe');
  perform ok(jsonb_array_length(borda('ligacoes_proximas(''{}'')') -> 'itens') = 0, 'reservada: outra rodada não pega a mesma');
  r := borda(format('ligacao_registrar(%L)', jsonb_build_object('ligacao_id', v_l, 'versao', it -> 'versao', 'tentativa', v_t, 'resultado', 'feito', 'pessoas', '[{"conta":"celia@nro.test","registro":511,"situacao":"falta"},{"conta":"otto@nro.test","registro":531,"situacao":"falta"},{"conta":"fora@gmail.com","situacao":"estranha","papel":"MEMBER"},{"conta":"chefe@nro.test","situacao":"alta","papel":"OWNER"}]'::jsonb,
    'recursos', jsonb_build_array(jsonb_build_object('item_id', iid('pasta-aur'), 'nivel', 'edicao', 'situacao', 'falta')))));
  perform ok(st(r) = 'ok' and r ->> 'estado' = 'diferente', 'a leitura mostra a diferença' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(st(borda(format('ligacao_registrar(%L)', jsonb_build_object('ligacao_id', v_l, 'versao', it -> 'versao', 'tentativa', v_t, 'resultado', 'feito')))) = 'superada', 'a mesma resposta duas vezes não apaga nada');
  r := como(17, 'diretorio_conexoes()');
  perform ok(st(r) = 'ok' and r #>> '{ligacoes,0,contagem,falta}' = '2' and r #>> '{ligacoes,0,contagem,estranha}' = '1', 'e a tela conta' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(not exists (select 1 from acessos_concedidos where item_id = iid('pasta-aur') and situacao = 'ativo') and exists (select 1 from acessos_concedidos where item_id = iid('pasta-aur') and registro = 531), 'enquanto só confere, a pasta é liberada por pessoa');

  raise notice 'Aplicar';
  r := como(17, format('ligacao_salvar(%L)', jsonb_build_object('id', v_l, 'modo', 'aplicar')));
  perform ok(st(r) = 'ok' and r ->> 'modo' = 'aplicar', 'depois de conferir, aplica' || coalesce(' ' || (r ->> 'erro'), ''));
  it := borda('ligacoes_proximas(''{}'')') #> '{itens,0}'; perform ok(it ->> 'modo' = 'aplicar' and it -> 'sobras' = '[]'::jsonb and it -> 'remover' = '[]'::jsonb, 'conta de fora não entra em sobras');
  r := borda(format('ligacao_registrar(%L)', jsonb_build_object('ligacao_id', v_l, 'versao', it -> 'versao', 'tentativa', it -> 'tentativa', 'resultado', 'feito', 'pessoas', '[{"conta":"celia@nro.test","registro":511,"situacao":"dentro","posta":true},{"conta":"otto@nro.test","registro":531,"situacao":"dentro","posta":true},{"conta":"fora@gmail.com","situacao":"estranha"},{"conta":"chefe@nro.test","situacao":"alta"}]'::jsonb,
    'recursos', jsonb_build_array(jsonb_build_object('item_id', iid('pasta-aur'), 'nivel', 'edicao', 'situacao', 'dentro', 'referencia', 'perm-1')))));
  perform ok(st(r) = 'ok', 'incluídas pelo SOMA');
  perform ok(exists (select 1 from public.pelo_grupo(511) y where y.item_id = iid('pasta-aur')) and not exists (select 1 from acessos_concedidos where item_id = iid('pasta-aur') and situacao in ('preparando', 'ativo')), 'a pasta chega pelo grupo, sem linha por pessoa');
  r := como(17, format('ligacao_retirar(%L)', jsonb_build_object('ligacao_id', v_l, 'conta', 'chefe@nro.test')));
  perform ok(st(r) = 'nao_encontrado', 'proprietário não se retira por aqui');
  r := como(17, format('ligacao_retirar(%L)', jsonb_build_object('ligacao_id', v_l, 'conta', 'fora@gmail.com')));
  perform ok(st(r) = 'ok', 'a conta de fora, sim');
  n := (select versao from grupo_ligacoes where id = v_l);
  perform como(521, format('acesso_revogar(%L)', jsonb_build_object('id', aidg(531, 'Aurora'), 'motivo', 'Acabou a cobertura')));
  perform ok((select versao > n and proxima_em <= now() from grupo_ligacoes where id = v_l), 'saiu do grupo: a conexão roda já');
  it := borda('ligacoes_proximas(''{}'')') #> '{itens,0}';
  perform ok(it -> 'sobras' = '["otto@nro.test"]'::jsonb and it -> 'remover' = '["fora@gmail.com"]'::jsonb, 'e sai do Google também');
  update membros set grupos = array_append(grupos, 'Aurora Solo') where registro = 512;
  r := borda(format('ligacao_registrar(%L)', jsonb_build_object('ligacao_id', v_l, 'versao', it -> 'versao', 'tentativa', it -> 'tentativa', 'resultado', 'feito', 'pessoas', '[{"conta":"celia@nro.test","registro":511,"situacao":"dentro"},{"conta":"chefe@nro.test","situacao":"alta"}]'::jsonb)));
  perform ok((select proxima_em <= now() from grupo_ligacoes where id = v_l), 'o grupo mudou durante a rodada: volta logo');
  perform ok((select posta from grupo_ligacao_pessoas where ligacao_id = v_l and conta = 'celia@nro.test'), 'e o SOMA não esquece quem ele incluiu');
  it := borda('ligacoes_proximas(''{}'')') #> '{itens,0}';
  perform ok(exists (select 1 from jsonb_array_elements(it -> 'pessoas') y where y ->> 'conta' = 'nilo@nro.test'), 'quem entrou no subgrupo conta no grupo de cima');

  raise notice 'Trava, erro e saída da equipe';
  r := borda(format('ligacao_registrar(%L)', jsonb_build_object('ligacao_id', v_l, 'versao', it -> 'versao', 'tentativa', it -> 'tentativa', 'resultado', 'travada', 'detalhe', '5 de 9 contas sairiam', 'pessoas', '[{"conta":"celia@nro.test","registro":511,"situacao":"dentro"},{"conta":"a@nro.test","situacao":"sobra","posta":true},{"conta":"b@nro.test","situacao":"sobra","posta":true}]'::jsonb)));
  perform ok(r ->> 'estado' = 'travada' and exists (select 1 from jsonb_array_elements(como(17, 'caixa_minha()') -> 'itens') y where y ->> 'id' = 'lig-' || v_l), 'retirada em massa espera na Caixa do Pessoal' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok((select proxima_em > now() + interval '1 hour' from grupo_ligacoes where id = v_l), 'sem insistir');
  r := como(17, format('ligacao_liberar(%L)', v_l)); perform ok(st(r) = 'ok' and r ->> 'contas' = '2', 'o Pessoal confirma' || coalesce(' ' || (r ->> 'erro'), ''));
  it := borda('ligacoes_proximas(''{}'')') #> '{itens,0}'; perform ok(it ->> 'liberada' = 'true' and it -> 'sobras' = '["a@nro.test","b@nro.test"]'::jsonb, 'e a função recebe a liberação');
  r := borda(format('ligacao_registrar(%L)', jsonb_build_object('ligacao_id', v_l, 'versao', it -> 'versao', 'tentativa', it -> 'tentativa', 'resultado', 'feito', 'pessoas', '[{"conta":"celia@nro.test","registro":511,"situacao":"dentro"}]'::jsonb)));
  perform ok((select liberada_ate is null from grupo_ligacoes where id = v_l), 'que vale uma vez só');
  perform como(17, format('ligacao_sincronizar(%L)', v_l));
  it := borda('ligacoes_proximas(''{}'')') #> '{itens,0}';
  r := borda(format('ligacao_registrar(%L)', jsonb_build_object('ligacao_id', v_l, 'versao', it -> 'versao', 'tentativa', it -> 'tentativa', 'resultado', 'manual', 'codigo', 'sem_permissao', 'detalhe', 'A conta de serviço não administra o grupo')));
  perform ok(r ->> 'estado' = 'erro' and (select count(*) from grupo_ligacao_pessoas where ligacao_id = v_l) = 1, 'erro não apaga o que se sabia');
  update membros set status = 'Desligado' where registro = 511;
  it := borda('ligacoes_proximas(''{}'')') #> '{itens,0}';
  perform ok(it -> 'sobras' ? 'celia@nro.test', 'saiu da equipe: sai do Google' || ' ' || coalesce(it::text, 'nada'));
  perform ok(sitg(511, 'Aurora') in ('revogado', 'vencido') and em(511, 'Aurora'), 'e a ficha guarda em que grupos ela esteve');
  r := como(17, format('ligacao_excluir(%L)', v_l)); perform ok(st(r) = 'ok' and not exists (select 1 from grupo_ligacao_pessoas where ligacao_id = v_l), 'desconectar');
  delete from grupos where nome = 'Aurora Solo';
  perform ok((select not ativo and chave <> 'grupo-aurs' from itens_de_acesso where chave like 'grupo-aurs%'), 'grupo excluído: o item fica, inativo, com o histórico');
end $$;
