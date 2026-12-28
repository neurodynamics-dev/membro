-- A gente da 3.0.0, com o que a 3.1.0 pede a mais: Carla entra no grupo do
-- Depto. de Pessoal; Bia, admin, fica fora dele. Tudo inventado.
\ir 3.0.0_gente.sql
create or replace function liga(p_f text, p_ativa boolean default true) returns void language sql as $$ update acomp_ferramentas set ativa = p_ativa where chave = p_f $$;
-- a resposta de uma pessoa: a mesma nota em tudo
create or replace function resposta(p_f text, p_nota text, p_mais jsonb default '{}') returns jsonb language sql as $$
  select jsonb_object_agg(chave, p_nota) || p_mais from acomp_perguntas where ferramenta = p_f and tipo = 'escala' $$;
create or replace function rodada(p_f text) returns acomp_rodadas language sql as $$ select * from acomp_rodadas where ferramenta = p_f order by criada_em desc, id limit 1 $$;
do $$
begin
  update membros set grupos = grupos || array[(select nome from grupos where id = grupo_pessoal())] where registro = 17 and not esta_no_grupo(grupo_pessoal(), 17);
  if not exists (select 1 from membros where registro = 561) then
    insert into membros (registro, nome, status, cargo, grupos, gestor_registro, data_ingresso) values
      (561, 'Lara Pinto', 'Ativo', 'Pesquisadora', '{Sinais}', 501, '2025-03-10'), (562, 'Davi Rocha', 'Ativo', 'Pesquisador', '{Sinais}', 501, '2025-08-10');
    insert into auth.users (id, email) select uid(r), r || '@nro.test' from unnest(array[561, 562]) r;
    insert into perfis (id, email, papel, registro, nome) select uid(registro), registro || '@nro.test', 'leitura', registro, nome from membros where registro in (561, 562);
  end if;
end $$;
