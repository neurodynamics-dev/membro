-- ============================================================
-- SOMA 3.0.0 (8 de 8): FECHAR AS PORTAS ANTIGAS
--
-- NÃO APLIQUE JUNTO COM AS OUTRAS SETE. Esta fecha a escrita direta em
-- acessos_concedidos e portal_solicitacoes: a partir dela, só as funções
-- da 3.0 escrevem. A matriz antiga, a importação antiga e a ficha antiga
-- param de gravar acesso. Aplique na mesma publicação das telas novas.
--
-- Ler continua como antes. A escrita das funções security definer não
-- passa por estas permissões.
--
-- PARA VOLTAR: está no fim deste arquivo, comentado.
--
-- Pré-requisito: 3.0.0_7 e as telas da 3.0.0. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.caixa_minha()') is null then raise exception using message = 'Falta aplicar a db/3.0.0_7_caixa_e_rotina.sql antes desta migração.'; end if;
end $$;

revoke insert, update, delete, truncate on public.acessos_concedidos from anon, authenticated;
revoke insert, update, delete, truncate on public.portal_solicitacoes from anon, authenticated;
-- a permissão por coluna, se alguém a tiver dado, também sai
do $$
declare r record;
begin
  for r in select distinct table_name, column_name, privilege_type, grantee from information_schema.column_privileges
            where table_schema = 'public' and table_name in ('acessos_concedidos', 'portal_solicitacoes') and privilege_type in ('INSERT', 'UPDATE') and grantee in ('anon', 'authenticated') loop
    execute format('revoke %s (%I) on public.%I from %I', r.privilege_type, r.column_name, r.table_name, r.grantee);
  end loop;
end $$;

insert into public.migracoes (id, descricao) values
  ('3.0.0_8_fechar_portas', 'SOMA 3.0.0: acessos e pedidos só mudam pelas funções; a escrita direta nas duas tabelas acaba')
on conflict (id) do nothing;

-- CONFERIR: as duas linhas devem dizer "não" nas duas colunas
select t as tabela, case when has_table_privilege('authenticated', 'public.' || t, 'insert, update, delete') then 'sim' else 'não' end as "escreve direto (deve ser não)",
       case when has_table_privilege('anon', 'public.' || t, 'insert, update, delete') then 'sim' else 'não' end as "sem login (deve ser não)"
  from unnest(array['acessos_concedidos', 'portal_solicitacoes']) t;

-- PARA VOLTAR (as telas antigas de novo no ar):
--   grant insert, update, delete on public.acessos_concedidos, public.portal_solicitacoes to authenticated;
--   delete from public.migracoes where id = '3.0.0_8_fechar_portas';
