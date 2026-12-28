-- As migrações criam as funções com a checagem desligada. Aqui cada uma é
-- recriada com ela ligada: um erro de sintaxe ou de coluna aparece já.
\set ON_ERROR_STOP on
set check_function_bodies = on;
set client_min_messages = warning;
do $$ declare f record; n integer := 0; begin
  for f in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
            and p.proname ~ '^(acomp|pcm|perma|inventario|reporte|recadastro|disciplina|reuniao|reunioes|grupo|progresso|soma_uso|github|caixa|rotina|notificacao|gestores_acima|pessoas_abaixo|eh_gestor)' loop
    begin execute pg_get_functiondef(f.oid); n := n + 1; exception when others then raise exception '%: %', f.proname, sqlerrm; end; end loop;
  if n < 60 then raise exception 'só % funções conferidas', n; end if;
end $$;
