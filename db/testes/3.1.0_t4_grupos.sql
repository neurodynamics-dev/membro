-- Teste da 3.1.0, parte 4: as regras dos grupos.
\ir 3.1.0_gente.sql
create or replace function no(p_reg integer, p_grupo text) returns boolean language sql as $$ select coalesce(grupos, '{}') @> array[p_grupo] from membros where registro = p_reg $$;
create or replace function regra(p_quem integer, p_grupo text, p_regra jsonb, p_salvar boolean) returns jsonb language sql as $$ select como(p_quem, format('grupo_regra_salvar(%L)', jsonb_build_object('grupo_id', gid(p_grupo), 'regra', p_regra, 'salvar', p_salvar))) $$;
do $$
declare r jsonb; g integer; x integer;
begin
  raise notice 'As duas regras de começo';
  perform ok(not exists (select 1 from membros where membro_na_equipe(status) and not esta_no_grupo(gid('NRO_GERAL'), registro)), 'toda a equipe está no NRO_GERAL, por algum caminho');
  perform ok(not exists (select 1 from membros where status = 'Desligado' and no(registro, 'NRO_GERAL')), 'quem saiu, não');
  perform ok(no(501, 'NRO_GESTORES') and not no(511, 'NRO_GESTORES'), 'gestor é quem tem liderado');
  insert into membros (registro, nome, status, cargo, departamento, gestor_registro) values (571, 'Téo Lins', 'Ativo', 'Pesquisador', 'Pesquisa & Desenvolvimento', 511);
  perform ok(no(571, 'NRO_GERAL') and no(511, 'NRO_GESTORES'), 'entrou na equipe: já está no geral, e a gestora dele entre os gestores');
  update membros set gestor_registro = 501 where registro = 571; perform ok(not no(511, 'NRO_GESTORES'), 'sem liderados, ela sai');
  update membros set status = 'Desligado' where registro = 571; update membros set status = 'Ativo' where registro = 571; perform ok(no(571, 'NRO_GERAL'), 'quem volta para a equipe continua no geral');

  raise notice 'Criar uma regra';
  insert into grupos (nome, prefixo) values ('Pesquisa', 'PSQ') returning id into g;
  perform ok(st(regra(501, 'Pesquisa', '{"tipo":"todos"}', true)) = 'sem_permissao', 'gestor não cria regra');
  r := regra(17, 'Pesquisa', '{"tipo":"departamento","valores":["Pesquisa e Desenvolvimento"]}', false);
  perform ok(st(r) = 'ok' and jsonb_array_length(r -> 'entram') = 1 and not no(571, 'Pesquisa'), 'a prévia diz quem entra, e não muda nada; & e "e" são o mesmo');
  perform ok(st(regra(17, 'Pesquisa', '{"tipo":"cargo","valores":[]}', true)) = 'invalido', 'sem cargo escolhido, não vale');
  r := regra(17, 'Pesquisa', '{"tipo":"departamento","valores":["Pesquisa e Desenvolvimento"]}', true); perform ok(no(571, 'Pesquisa') and r ->> 'mudaram' = '1', 'salva, inclui');
  perform como(17, format('grupo_membros_salvar(%L)', jsonb_build_object('grupo_id', g, 'remover', '[571]'::jsonb))); perform grupo_regra_aplicar(); perform ok(not no(571, 'Pesquisa'), 'retirado à mão, não volta');
  perform ok(jsonb_array_length(como(17, format('grupo_regra(%s)', g)) -> 'fora') = 1 and not como(511, format('grupo_regra(%s)', g)) ? 'fora', 'aparece como exceção, só para quem cuida');
  perform como(17, format('grupo_regra_salvar(%L)', jsonb_build_object('grupo_id', g, 'incluir_de_novo', 571))); perform ok(no(571, 'Pesquisa'), 'e pode ser incluído de novo');
  perform como(17, format('grupo_membros_salvar(%L)', jsonb_build_object('grupo_id', g, 'adicionar', '[531]'::jsonb)));
  r := regra(17, 'Pesquisa', '{"tipo":"cargo","valores":["Técnico"]}', true); perform ok(not no(571, 'Pesquisa') and no(551, 'Pesquisa') and no(531, 'Pesquisa'), 'mudou a regra: sai quem ela incluiu, e fica quem foi posto à mão');
  r := regra(17, 'Pesquisa', null, true); perform ok(no(551, 'Pesquisa') and (select regra from grupos where id = g) is null, 'sem regra, ninguém sai');
  perform regra(17, 'Pesquisa', '{"tipo":"novos"}', true); perform ok(not no(511, 'Pesquisa'), 'quem já é da equipe não entra pela regra dos novos');
  insert into membros (registro, nome, status) values (572, 'Uma Reis', 'Ativo'); perform ok(no(572, 'Pesquisa'), 'quem chega, entra');
  select grupo_id into x from grupo_papeis where papel in ('admin', 'pessoal') limit 1;
  if x is null then insert into grupo_papeis (grupo_id, papel) values (g, 'pessoal'); x := g; end if;
  perform ok(st(como(17, format('grupo_regra_salvar(%L)', jsonb_build_object('grupo_id', x, 'regra', '{"tipo":"todos"}'::jsonb, 'salvar', true)))) = 'invalido', 'grupo que dá papel de admin ou de Pessoal não aceita regra');
  perform ok(escreve(17, 'select * from grupo_regra_pessoas') like 'permission denied%' and como(511, 'grupo_regra_aplicar(null, null)') ->> 'codigo' = '42501', 'o resto fica fechado');
end $$;
