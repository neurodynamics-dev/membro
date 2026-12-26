-- Teste da 3.0.0, os acessos: conceder, renovar, devolver, retirar, vencer,
-- o que vem do grupo, o perfil, a conferência e a provisão.
-- Rode por testes/3.0.0_rodar.sh.
\ir 3.0.0_gente.sql
-- atalho: o acesso de uma pessoa num sistema
create or replace function aid(p_reg integer, p_chave text) returns text language sql as $$ select id::text from acessos_concedidos where registro = p_reg and item_id = iid(p_chave) $$;
create or replace function sit(p_reg integer, p_chave text) returns text language sql as $$ select situacao from acessos_concedidos where registro = p_reg and item_id = iid(p_chave) $$;
-- o que chega pelo grupo, sem linha
create or replace function vem(p_reg integer, p_chave text) returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(como(p_reg, 'acessos_meus()') -> 'pelo_grupo') x where x #>> '{item,chave}' = p_chave) $$;
do $$
declare r jsonb; a text; b text; n integer; v record; antes jsonb; d date; s date;
begin
  raise notice 'Conceder direto';
  perform ok(st(como(531, format('acesso_conceder(%L)', jsonb_build_object('registro', 511, 'item_id', 'forja', 'nivel', 'leitura', 'motivo', 'Quero')))) = 'sem_permissao', 'outra equipe não concede');
  perform ok(st(como(501, format('acesso_conceder(%L)', jsonb_build_object('registro', 511, 'item_id', 'forja', 'nivel', 'leitura', 'motivo', 'É da minha equipe')))) = 'sem_permissao', 'nem o gestor, que não cuida do sistema');
  perform ok(st(como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 521, 'item_id', 'forja', 'nivel', 'leitura', 'motivo', 'Para mim')))) = 'proprio_pedido', 'a dona não concede para si');
  perform ok(st(como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 511, 'item_id', 'forja', 'nivel', 'leitura', 'motivo', 'Ensaio')), 'con-1')) = 'so_no_portal', 'o conector da dona não concede');
  perform ok(st(como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 511, 'item_id', 'nave', 'nivel', 'leitura', 'motivo', 'Ensaio')))) = 'usar_fluxo', 'crítico só por pedido');
  perform ok(st(como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 44, 'item_id', 'forja', 'nivel', 'leitura', 'motivo', 'Ensaio')))) = 'invalido', 'para quem já saiu, não');
  r := como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 511, 'item_id', 'forja', 'nivel', 'leitura', 'dias', 30, 'motivo', 'Ensaio de fevereiro')));
  perform ok(st(r) = 'ok' and r ->> 'situacao' = 'preparando', 'a dona concede, e ainda falta fazer' || coalesce(' ' || (r ->> 'erro'), ''));
  a := r ->> 'id';
  perform ok(st(como(531, format('pedido_conceder(%L)', jsonb_build_object('acesso_id', a, 'tarefas', '[true,true]'::jsonb)))) in ('sem_permissao', 'nao_encontrado'), 'outra equipe não marca as tarefas');
  r := como(521, format('pedido_conceder(%L)', jsonb_build_object('acesso_id', a, 'tarefas', '[true,true]'::jsonb)));
  perform ok(st(r) = 'ok' and sit(511, 'forja') = 'ativo', 'feitas as tarefas, ativo' || coalesce(' ' || (r ->> 'erro'), ''));

  raise notice 'O que cada um vê';
  r := como(511, 'acessos_meus()');
  perform ok(st(r) = 'ok' and jsonb_array_length(r -> 'acessos') = 1 and r #> '{acessos,0,tarefas}' = 'null'::jsonb and r #>> '{acessos,0,concedido_por,registro}' = '521' and r #>> '{acessos,0,posso,revogar}' = 'true', 'Célia vê o seu, com quem liberou, sem as tarefas');
  perform ok(st(como(531, 'acessos_da_pessoa(511)')) = 'sem_permissao' and st(como(501, 'acessos_da_pessoa(511)')) = 'ok' and st(como(17, 'acessos_da_pessoa(511)')) = 'ok', 'os de outra pessoa: o gestor e o Pessoal, não outra equipe');
  r := como(511, 'sistema_ver(''forja'')');
  perform ok(st(r) = 'ok' and r ->> 'gere' = 'false' and r -> 'pessoas' = 'null'::jsonb and r -> 'tarefas' = 'null'::jsonb and r -> 'historico' = 'null'::jsonb, 'na página do sistema, quem não cuida não vê as pessoas');
  r := como(521, 'sistema_ver(''forja'')');
  perform ok(r ->> 'gere' = 'true' and jsonb_array_length(r -> 'pessoas') = 1 and jsonb_array_length(r -> 'tarefas') = 2, 'a dona vê');
  perform ok(st(como(511, 'sistemas_lista()')) = 'ok', 'a lista de sistemas é de todos');
  perform ok(st(como(511, 'acessos_exportar()')) = 'sem_permissao' and st(como(521, 'acessos_exportar()', 'con-1')) = 'so_no_portal', 'membro comum e conector não exportam');
  r := como(521, 'acessos_exportar()');
  perform ok(st(r) = 'ok' and not exists (select 1 from jsonb_array_elements(r -> 'linhas') x where not (x ->> 'chave' in ('forja', 'cofrinho', 'nave', 'mural', 'repo', 'repo-a', 'lista'))), 'a dona exporta só os sistemas dela');
  perform ok(jsonb_array_length(como(17, 'acessos_exportar()') -> 'linhas') > jsonb_array_length(r -> 'linhas'), 'o Pessoal, todos');

  raise notice 'Mudar o sistema';
  perform ok(st(como(511, 'sistema_salvar(''{"chave":"forja","descricao":"minha"}'')')) = 'sem_permissao', 'membro comum não muda o sistema');
  r := como(521, format('sistema_salvar(%L)', jsonb_build_object('id', iid('forja'), 'descricao', 'Onde o ensaio roda')));
  perform ok(st(r) = 'ok' and (select descricao from itens_de_acesso where chave = 'forja') = 'Onde o ensaio roda', 'a dona muda a descrição' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(521, format('sistema_salvar(%L)', jsonb_build_object('id', iid('nave'), 'sensibilidade', 'aberto')));
  perform ok((select sensibilidade from itens_de_acesso where chave = 'nave') = 'critico', 'mas não a sensibilidade: ' || st(r));
  perform ok(escreve(17, 'update itens_de_acesso set sensibilidade = ''aberto'' where chave = ''nave''') like '%só mudam em Acessos%', 'nem o Pessoal, direto na tabela');
  perform ok(escreve(17, 'update itens_de_acesso set nome = ''Nave '' where chave = ''nave''') is null, 'o nome, pela tela antiga, ainda muda');
  perform ok(escreve(17, 'update itens_de_acesso set nome = ''Nave'' where chave = ''nave''', 'con-1') like '%so_no_portal%', 'por conector, não');
  perform ok(escreve(511, 'update itens_de_acesso set nome = ''x'' where chave = ''nave''') is not null, 'membro comum, nada');

  raise notice 'Renovar';
  perform ok(st(como(531, format('acesso_renovar(%L)', jsonb_build_object('id', a, 'dias', 30, 'motivo', 'x')))) in ('sem_permissao', 'nao_encontrado'), 'outra equipe não renova');
  update acessos_concedidos set vence_em = now() + interval '4 days' where id::text = a;
  r := como(521, format('acesso_renovar(%L)', jsonb_build_object('id', a, 'dias', 400, 'motivo', 'Mais um ano')));
  perform ok(st(r) = 'invalido', 'nem além do prazo máximo');
  r := como(511, format('acesso_renovar(%L)', jsonb_build_object('id', a, 'dias', 30, 'motivo', 'O ensaio continua')));
  perform ok(st(r) = 'ok' and r ->> 'protocolo' is not null, 'para o titular, renovar vira pedido' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok((select vence_em < now() + interval '5 days' from acessos_concedidos where id::text = a), 'e o prazo não muda antes da aprovação');
  r := como(501, format('pedido_decidir(%L)', jsonb_build_object('id', (select id from portal_solicitacoes where protocolo = r ->> 'protocolo'), 'etapa', 'gestor', 'decisao', 'aprovar')));
  perform ok(st(r) = 'ok', 'o gestor aprova a renovação' || coalesce(' ' || (r ->> 'erro'), ''));
  if (select mudanca is not null from acessos_concedidos where id::text = a) then
    r := como(521, format('pedido_conceder(%L)', jsonb_build_object('acesso_id', a, 'tarefas', (select jsonb_agg(true) from acessos_concedidos x, jsonb_array_elements(x.tarefas) where x.id::text = a))));
  end if;
  perform ok((select vence_em > now() + interval '20 days' and ativo from acessos_concedidos where id::text = a), 'e o prazo anda, sem o acesso cair');

  raise notice 'Devolver: o titular só reduz, e só o seu';
  r := como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 512, 'item_id', 'forja', 'nivel', 'edicao', 'dias', 30, 'motivo', 'Ensaio')));
  b := r ->> 'id'; perform como(521, format('pedido_conceder(%L)', jsonb_build_object('acesso_id', b, 'tarefas', '[true,true]'::jsonb)));
  perform ok(st(como(511, format('acesso_revogar(%L)', jsonb_build_object('id', b, 'motivo', 'Não é meu')))) in ('sem_permissao', 'nao_encontrado') and sit(512, 'forja') = 'ativo', 'Célia não mexe no acesso do Nilo');
  select to_jsonb(x) into antes from acessos_concedidos x where id::text = a;
  perform ok(st(como(511, format('acesso_revogar(%L)', jsonb_build_object('id', a)), 'con-1')) = 'so_no_portal', 'o conector dela não devolve');
  r := como(511, format('acesso_revogar(%L)', jsonb_build_object('id', a, 'nivel', 'administracao', 'dias', 900, 'vence_em', '2030-01-01', 'registro', 512, 'situacao', 'ativo')));
  select * into v from acessos_concedidos where id::text = a;
  perform ok(st(r) = 'ok' and v.situacao = 'retirando' and not v.ativo and v.motivo_fim = 'Devolvido pelo titular', 'ela devolve o seu, sem dizer o motivo');
  perform ok(v.nivel = antes ->> 'nivel' and v.vence_em = (antes ->> 'vence_em')::timestamptz and v.registro = 511, 'nível, prazo e pessoa ficam como estavam, mesmo mandando outros');
  perform ok(exists (select 1 from registro_eventos where registro = 511 and acao = 'devolveu' and item_id = iid('forja')), 'fica no registro como devolvido');
  perform ok(exists (select 1 from notificacoes where registro = 521 and criado_em > now() - interval '1 minute' and (titulo || coalesce(corpo, '')) like '%Forja%' and titulo ~* 'tirar|devolv|retir'), 'e a dona é avisada');

  raise notice 'Só sai quando alguém confirma (E7)';
  perform acessos_vencer(); perform pedidos_escalar();
  perform ok(sit(511, 'forja') = 'retirando', 'a rotina não fecha a retirada à mão');
  perform ok(st(como(511, format('acesso_retirar_feito(%L)', jsonb_build_object('id', a)))) in ('sem_permissao', 'proprio_pedido'), 'nem quem devolveu');
  perform ok(st(como(531, format('acesso_retirar_feito(%L)', jsonb_build_object('id', a)))) in ('sem_permissao', 'nao_encontrado'), 'nem outra equipe');
  r := como(521, format('acesso_retirar_feito(%L)', jsonb_build_object('id', a, 'nota', 'Usuário apagado')));
  perform ok(st(r) = 'ok' and sit(511, 'forja') = 'revogado', 'a dona confirma, e só então acabou' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(st(como(521, format('acesso_revogar(%L)', jsonb_build_object('id', b)))) = 'invalido', 'para tirar de outra pessoa, precisa dizer por quê');
  perform ok(st(como(521, format('acesso_revogar(%L)', jsonb_build_object('id', b, 'motivo', 'Fim do ensaio')))) = 'ok' and sit(512, 'forja') = 'retirando', 'com motivo, sim');
  perform como(521, format('acesso_retirar_feito(%L)', jsonb_build_object('id', b)));

  raise notice 'Vencer (E13)';
  r := como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 511, 'item_id', 'cofrinho', 'dias', 30, 'motivo', 'Chave do ensaio')));
  a := r ->> 'id'; perform como(521, format('pedido_conceder(%L)', jsonb_build_object('acesso_id', a, 'tarefas', '[true]'::jsonb)));
  update acessos_concedidos set vence_em = vence_no_dia(4, false) where id::text = a;
  d := (select (vence_em at time zone 'America/Sao_Paulo')::date from acessos_concedidos where id::text = a);   -- sempre um dia útil
  perform ok(extract(isodow from d) < 6, 'a data que cai no fim de semana anda para um dia útil');
  s := d - case when extract(isodow from d) = 1 then 3 else 1 end;   -- o dia útil anterior
  perform ok(acessos_avisar(s) = 1 and acessos_avisar(s) = 0, 'avisa que vai vencer, uma vez');
  perform ok(acessos_avisar(d) = 1 and acessos_avisar(d) = 0, 'e no último dia, uma vez');
  perform ok(acessos_avisar(d + (6 - extract(isodow from d)::integer)) = 0, 'no sábado, ninguém é avisado');
  perform ok((select count(*) from notificacoes where registro = 511 and titulo in ('Vence logo: Cofrinho', 'Último dia: Cofrinho')) = 2, 'os dois avisos chegam');
  update acessos_concedidos set vence_em = now() - interval '1 minute' where id::text = a;
  perform acessos_vencer();
  perform ok(sit(511, 'cofrinho') in ('retirando', 'vencido') and not (select ativo from acessos_concedidos where id::text = a), 'venceu: já não vale');
  perform como(521, format('acesso_retirar_feito(%L)', jsonb_build_object('id', a)));
  perform ok(sit(511, 'cofrinho') = 'vencido', 'e, tirado de verdade, consta como vencido');

  raise notice 'Pela porta antiga (E4) e por fora';
  perform ok(escreve(17, format('insert into acessos_concedidos (registro, item_id, ativo) values (512, %L, true)', iid('nave'))) is not null and sit(512, 'nave') is null, 'nem o Pessoal põe um acesso crítico direto na tabela');
  perform ok(escreve(17, format('insert into acessos_concedidos (registro, item_id, ativo) values (512, %L, true)', iid('cofrinho'))) is not null, 'nem um restrito');
  perform ok(escreve(17, format('insert into acessos_concedidos (registro, item_id, ativo) values (512, %L, true)', iid('laboratorio-2'))) is null and sit(512, 'laboratorio-2') = 'ativo', 'o comum, até a parte 8, a tela antiga ainda grava');
  perform ok(escreve(17, 'update acessos_concedidos set ativo = true where registro = 511 and item_id = iid(''laboratorio-2'')', 'con-1') is not null, 'o conector do Pessoal, não');
  perform ok(escreve(511, format('insert into acessos_concedidos (registro, item_id, ativo) values (511, %L, true)', iid('laboratorio-2'))) is not null, 'membro comum, nunca');

  raise notice 'O que vem do grupo';
  r := como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 512, 'item_id', 'lista', 'motivo', 'Entrar na lista')));
  perform ok(st(r) = 'ok' and r ->> 'situacao' = 'ativo' and (select 'Lista de teste' = any(grupos) from membros where registro = 512), 'provisão por grupo: conceder é pôr no grupo, na hora' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(521, format('acesso_revogar(%L)', jsonb_build_object('id', r ->> 'id', 'motivo', 'Saiu da lista')));
  perform ok(sit(512, 'lista') = 'revogado' and not (select 'Lista de teste' = any(grupos) from membros where registro = 512), 'e revogar é tirar, também na hora');
  perform ok(st(como(17, format('sistema_salvar(%L)', jsonb_build_object('nome', 'Atalho', 'chave', 'atalho', 'provisao', 'grupo', 'provisao_grupo_id', gid('NRO_PESSOAL'), 'dono_registro', 521)))) is not null, 'um sistema ligado a um grupo que dá papel');
  if iid('atalho') is not null then
    r := como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 512, 'item_id', 'atalho', 'motivo', 'Tentar')));
    perform ok(not (select 'NRO_PESSOAL' = any(grupos) from membros where registro = 512), 'não vira caminho para ganhar papel no portal');
  end if;

  raise notice 'O perfil do grupo';
  perform ok(st(como(511, 'perfil_salvar(''{"nome":"x"}'')')) = 'sem_permissao' and st(como(511, 'perfis_lista()')) = 'sem_permissao', 'membro comum não vê nem muda os perfis');
  r := como(17, format('perfil_salvar(%L)', jsonb_build_object('nome', 'Comunicação', 'grupo_id', gid('Comunicação'), 'ativo', true, 'itens', jsonb_build_array(jsonb_build_object('item_id', iid('forja'), 'nivel', 'leitura', 'dias', null), jsonb_build_object('item_id', iid('mural'), 'nivel', 'leitura', 'dias', null)))));
  perform ok(st(r) = 'ok', 'o Pessoal cria o perfil da Comunicação' || coalesce(' ' || (r ->> 'erro'), ''));
  perform ok(vem(531, 'mural') and sit(531, 'mural') is null and sit(531, 'forja') is null, 'quem já está só ganha o automático, que é calculado e nunca vira linha');
  perform ok(st(como(531, format('pedido_previa(%L)', jsonb_build_object('servico', 'acesso', 'item_id', 'mural')))) in ('ok', 'ja_tem') and como(531, format('pedido_previa(%L)', jsonb_build_object('servico', 'acesso', 'item_id', 'mural'))) -> 'ja_tem' <> 'null'::jsonb, 'e a prévia diz que já tem');
  update membros set grupos = grupos || '{Comunicação}' where registro = 512;
  perform ok(sit(512, 'forja') = 'preparando' and vem(512, 'mural'), 'quem entra no grupo ganha o que o perfil dá, e a dona prepara');
  perform ok(jsonb_array_length(como(17, 'perfis_lista()') -> 'perfis') = 1, 'e a lista mostra');
  update membros set grupos = array_remove(grupos, 'Comunicação') where registro = 512;
  perform ok(sit(512, 'forja') in ('revogado', 'retirando') and not vem(512, 'mural') and not exists (select 1 from acessos_concedidos where registro = 512 and origem = 'perfil' and ativo), 'saiu do grupo, o que o perfil deu cai (E15)');

  raise notice 'A conferência';
  r := como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 511, 'item_id', 'forja', 'nivel', 'leitura', 'motivo', 'De novo')));
  a := r ->> 'id'; perform como(521, format('pedido_conceder(%L)', jsonb_build_object('acesso_id', a, 'tarefas', '[true,true]'::jsonb)));
  perform ok(st(como(511, format('revisao_abrir(%L)', jsonb_build_object('nome', 'Minha', 'itens', jsonb_build_array(iid('forja')))))) = 'sem_permissao', 'membro comum não abre conferência');
  perform ok(st(como(17, format('revisao_abrir(%L)', jsonb_build_object('nome', 'De janeiro', 'itens', jsonb_build_array(iid('forja')))), 'con-1')) = 'so_no_portal', 'conector também não');
  r := como(17, format('revisao_abrir(%L)', jsonb_build_object('nome', 'De janeiro', 'itens', jsonb_build_array(iid('forja')), 'prazo_dias', 7)));
  perform ok(st(r) = 'ok' and (r ->> 'total')::int >= 1, 'o Pessoal abre' || coalesce(' ' || (r ->> 'erro'), ''));
  b := r ->> 'id';
  perform ok(st(como(511, format('revisao_ver(%L)', b))) in ('sem_permissao', 'nao_encontrado') and st(como(531, format('revisao_decidir(%L)', jsonb_build_object('id', b, 'itens', jsonb_build_array(jsonb_build_object('acesso_id', a, 'decisao', 'manter')))))) in ('sem_permissao', 'nao_encontrado'), 'nem o titular nem outra equipe veem ou decidem');
  perform ok(st(como(521, format('revisao_ver(%L)', b))) = 'ok' and st(como(521, 'revisoes_lista()')) = 'ok', 'a dona vê');
  r := como(521, format('revisao_decidir(%L)', jsonb_build_object('id', b, 'itens', jsonb_build_array(jsonb_build_object('acesso_id', a, 'decisao', 'retirar')))));
  perform ok(st(r) = 'invalido', 'retirar exige o porquê');
  r := como(521, format('revisao_decidir(%L)', jsonb_build_object('id', b, 'itens', jsonb_build_array(jsonb_build_object('acesso_id', a, 'decisao', 'retirar', 'nota', 'Não usa mais')))));
  perform ok(st(r) = 'ok' and sit(511, 'forja') = 'retirando', 'com o porquê, começa a retirada' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(17, format('revisao_decidir(%L)', jsonb_build_object('id', b, 'itens', jsonb_build_array(jsonb_build_object('acesso_id', a, 'decisao', 'manter')))));
  perform ok(st(r) in ('ja_decidida', 'encerrado') and sit(511, 'forja') = 'retirando', 'e a decisão de uma pessoa não é trocada pela de outra: ' || st(r));

  raise notice 'Importar a planilha';
  perform ok(st(como(521, format('acessos_importar(%L)', jsonb_build_object('motivo', 'x', 'linhas', jsonb_build_array(jsonb_build_object('registro', 512, 'item_id', iid('nave'))))))) = 'sem_permissao', 'a dona não importa');
  r := como(17, format('acessos_importar(%L)', jsonb_build_object('motivo', 'Planilha de dezembro', 'linhas', jsonb_build_array(jsonb_build_object('registro', 522, 'item_id', iid('forja'), 'nivel', 'leitura'), jsonb_build_object('registro', 44, 'item_id', iid('forja'), 'nivel', 'leitura'), jsonb_build_object('registro', 522, 'item_id', iid('forja'), 'nivel', 'inexistente')))));
  perform ok(st(r) = 'ok' and (r ->> 'importados')::int = 1 and jsonb_array_length(r -> 'recusados') = 2, 'o Pessoal importa, e o que não vale volta com o motivo' || coalesce(' ' || (r ->> 'erro'), ''));
end $$;

-- ============================================================
-- A provisão
-- ============================================================
do $$
declare r jsonb; i jsonb; a text; v_ch text; n integer;
begin
  raise notice 'A provisão é só da chave de serviço';
  perform ok(como(4, 'provisao_proximas(''{}'')') ->> 'codigo' = '42501' and como(4, 'provisao_registrar(''{}'')') ->> 'codigo' = '42501', 'nem o admin chama');
  perform ok(como(null, 'provisao_proximas(''{}'')', null, null, 'anon') ->> 'codigo' = '42501' and como(null, 'rotina_acessos()', null, null, 'anon') ->> 'codigo' = '42501' and como(17, 'rotina_acessos()') ->> 'codigo' = '42501', 'nem sem login, e a rotina também não');
  perform ok(st(como(null, 'provisao_proximas(''{}'')', null, null, 'service_role')) = 'ok', 'a chave de serviço, sim');
  delete from acessos_concedidos where item_id = iid('repo-a');
  perform ok(st(como(511, 'conta_externa_salvar(''{"provedor":"github","identificador":"celia-prado"}'')')) = 'ok', 'Célia tem usuário no GitHub');
  r := como(521, format('acesso_conceder(%L)', jsonb_build_object('registro', 511, 'item_id', 'repo-a', 'nivel', 'leitura', 'dias', 30, 'motivo', 'Ler o código')));
  a := r ->> 'id';
  r := como(null, 'provisao_proximas(''{"ensaio":true}'')', null, null, 'service_role');
  perform ok(jsonb_array_length(r -> 'itens') = 1 and (select prov = '{}' from acessos_concedidos where id::text = a), 'o ensaio só lê');
  r := como(null, 'provisao_proximas(''{}'')', null, null, 'service_role'); i := r #> '{itens,0}'; v_ch := i ->> 'chave';
  perform ok(i ->> 'operacao' = 'conceder' and i ->> 'acesso_id' = a and i #>> '{contas,github}' = 'celia-prado' and (i ->> 'tentativa')::int = 1, 'o que falta fazer, com a conta da pessoa');
  perform ok(jsonb_array_length(como(null, 'provisao_proximas(''{}'')', null, null, 'service_role') -> 'itens') = 0, 'reservado: outra chamada não pega o mesmo');
  r := como(null, format('provisao_registrar(%L)', jsonb_build_object('acesso_id', a, 'operacao', 'conceder', 'chave', v_ch, 'tentativa', 1, 'resultado', 'repetir')), null, null, 'service_role');
  perform ok(st(r) = 'ok' and sit(511, 'repo-a') = 'preparando' and (select (prov ->> 'proxima_em')::timestamptz > now() from acessos_concedidos where id::text = a), 'falhou: volta depois');
  update acessos_concedidos set prov = prov - 'proxima_em' where id::text = a;
  i := como(null, 'provisao_proximas(''{}'')', null, null, 'service_role') #> '{itens,0}';
  perform ok(i ->> 'chave' = v_ch and (i ->> 'tentativa')::int = 2, 'segunda tentativa, a mesma ordem');
  r := como(null, format('provisao_registrar(%L)', jsonb_build_object('acesso_id', a, 'operacao', 'conceder', 'chave', 'velha', 'tentativa', 1, 'resultado', 'feito')), null, null, 'service_role');
  perform ok(st(r) = 'superada' and sit(511, 'repo-a') = 'preparando', 'resposta de uma ordem velha não vale');
  r := como(null, format('provisao_registrar(%L)', jsonb_build_object('acesso_id', a, 'operacao', 'conceder', 'chave', v_ch, 'tentativa', 2, 'resultado', 'feito', 'referencia', 'convite-7')), null, null, 'service_role');
  perform ok(st(r) = 'ok' and r ->> 'situacao' = 'ativo' and r ->> 'repetido' = 'false', 'feito: ativo' || coalesce(' ' || (r ->> 'erro'), ''));
  r := como(null, format('provisao_registrar(%L)', jsonb_build_object('acesso_id', a, 'operacao', 'conceder', 'chave', v_ch, 'tentativa', 2, 'resultado', 'feito', 'referencia', 'convite-7')), null, null, 'service_role');
  perform ok(st(r) = 'ok' and r ->> 'repetido' = 'true', 'a mesma resposta duas vezes não faz nada');
  perform ok(jsonb_array_length(como(null, 'provisao_proximas(''{}'')', null, null, 'service_role') -> 'itens') = 0, 'e não há mais o que fazer');
  perform como(521, format('acesso_revogar(%L)', jsonb_build_object('id', a, 'motivo', 'Fim')));
  i := como(null, 'provisao_proximas(''{}'')', null, null, 'service_role') #> '{itens,0}';
  perform ok(i ->> 'operacao' = 'retirar' and i ->> 'chave' <> v_ch, 'revogar vira a ordem de retirar');
  r := como(null, format('provisao_registrar(%L)', jsonb_build_object('acesso_id', a, 'operacao', 'retirar', 'chave', i ->> 'chave', 'tentativa', 1, 'resultado', 'manual', 'codigo', 'sem_convite', 'tarefas', jsonb_build_array('Tirar no GitHub'))), null, null, 'service_role');
  perform ok(st(r) = 'ok' and sit(511, 'repo-a') = 'retirando' and (select tarefas -> 0 ->> 'texto' = 'Tirar no GitHub' from acessos_concedidos where id::text = a) and exists (select 1 from notificacoes where registro = 521 and titulo like 'Tirar à mão%'), 'não deu: vira tarefa de quem cuida, com aviso');
  perform ok(jsonb_array_length(como(null, 'provisao_proximas(''{}'')', null, null, 'service_role') -> 'itens') = 0, 'e a automação não insiste');
  perform ok(st(como(521, format('acesso_retirar_feito(%L)', jsonb_build_object('id', a)))) = 'ok' and sit(511, 'repo-a') = 'revogado', 'a pessoa termina à mão');
end $$;
