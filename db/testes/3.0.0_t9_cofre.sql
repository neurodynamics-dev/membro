-- Teste da 3.0.0, a trava do cofre: agente não vê nem grava segredo, e a
-- segunda etapa é pedida quando o interruptor está ligado.
-- A parte 10 entra aqui, duas vezes. Rode por testes/3.0.0_rodar.sh.
\ir 3.0.0_gente.sql
set client_min_messages = warning;
\o /dev/null
\ir ../3.0.0_10_cofre.sql
\ir ../3.0.0_10_cofre.sql
\o
set client_min_messages = notice;

-- as chamadas que devolvem ou gravam segredo, para uma conta do cofre
create or replace function atos(p_id text) returns table (nome text, chamada text) language sql as $$
  values ('ver a senha', format('cofre_revelar(%L, ''senha'', ''ver'')', p_id)),
         ('copiar a senha', format('cofre_revelar(%L)', p_id)),
         ('ver a senha anterior', format('cofre_revelar(%L, ''anterior'', ''ver'')', p_id)),
         ('ver as notas', format('cofre_revelar(%L, ''notas'', ''ver'')', p_id)),
         ('código de duas etapas', format('cofre_codigo(%L)', p_id)),
         ('mudar a conta', format('cofre_salvar(%L)', jsonb_build_object('id', p_id, 'notas', 'Outra nota'))),
         ('trocar a senha', format('cofre_trocar_senha(%L, ''Senha-inventada-9'')', p_id)),
         ('excluir a conta', format('cofre_excluir(%L)', p_id))
$$;
create or replace function retrato(p_id uuid) returns text language sql as $$
  select md5(c::text) || (select count(*) from cofre_log where credencial_id = p_id)::text || (select count(*) from vault.secrets)::text from cofre_credenciais c where id = p_id
$$;

do $$
declare r jsonb; v_id text; v_antes text; a record; v_item uuid := (select id from itens_de_acesso order by nome limit 1); n integer;
  v_nova jsonb := jsonb_build_object('item_id', v_item, 'rotulo', 'Conta de teste', 'usuario', 'equipe', 'senha', 'Senha-inventada-1', 'notas', 'Resposta inventada', 'grupos', jsonb_build_array(gid('Sinais')), 'totp', jsonb_build_object('segredo', 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP'));
begin
  raise notice 'Pessoa no portal: nada muda com o interruptor desligado';
  r := como(4, format('cofre_salvar(%L)', v_nova)); v_id := r ->> 'id';
  perform ok(st(r) = 'ok' and v_id is not null, 'Ana cadastra uma conta' || case when st(r) = 'ok' then '' else r::text end);
  perform ok(como(511, format('cofre_revelar(%L)', v_id)) ->> 'valor' = 'Senha-inventada-1', 'Célia, do grupo que usa, copia a senha');
  r := como(511, format('cofre_codigo(%L)', v_id));
  perform ok(st(r) = 'ok' and r ->> 'codigo' ~ '^\d{6}$', 'e o código de duas etapas');
  perform ok(como(4, format('cofre_revelar(%L, ''notas'', ''ver'')', v_id)) ->> 'valor' = 'Resposta inventada', 'Ana vê as notas');
  perform ok(st(como(4, format('cofre_trocar_senha(%L, ''Senha-inventada-2'')', v_id))) = 'ok', 'e troca a senha');
  perform ok(como(4, format('cofre_revelar(%L, ''anterior'', ''ver'')', v_id)) ->> 'valor' = 'Senha-inventada-1', 'a anterior continua guardada');
  perform ok(st(como(531, format('cofre_revelar(%L)', v_id))) = 'nao_encontrado', 'quem não usa a conta continua sem encontrá-la');
  perform ok(st(como(511, format('cofre_trocar_senha(%L, ''x'')', v_id))) = 'sem_permissao', 'quem só usa continua sem trocar');

  raise notice 'Agente: nenhum segredo sai nem entra';
  v_antes := retrato(v_id::uuid);
  for a in select * from atos(v_id) loop
    r := como(4, a.chamada, 'conector-de-teste');
    perform ok(st(r) = 'so_no_portal' and r = '{"status":"so_no_portal"}', a.nome || ': só no portal' || case when st(r) = 'so_no_portal' then '' else r::text end);
  end loop;
  perform ok(st(como(4, format('cofre_salvar(%L)', v_nova), 'conector-de-teste')) = 'so_no_portal', 'cadastrar: só no portal');
  perform ok(st(como(4, format('cofre_revelar(%L)', v_id), 'conector-de-teste', 1)) = 'so_no_portal', 'com segunda etapa também não');
  perform ok(retrato(v_id::uuid) = v_antes, 'a conta, o Vault e o registro de uso ficaram iguais');
  perform ok(escreve(4, 'update cofre_config set aviso_dias = 20', 'conector-de-teste') ~ 'row-level security', 'agente não muda a gestão do cofre');
  perform ok((select aviso_dias from cofre_config) = 14, 'e a configuração ficou como estava');
  perform ok(escreve(4, 'update cofre_config set aviso_dias = 20') is null, 'Ana, pelo portal, muda');
  perform ok((select aviso_dias = 20 and atualizado_por = (select nome from membros where registro = 4) from cofre_config), 'com o nome dela no carimbo');
  perform ok(escreve(511, 'update cofre_config set aviso_dias = 9') = 'nenhuma linha', 'quem não gere o cofre não muda');
  perform ok(escreve(4, format('update cofre_config set grupos_gestores = array[%s]', gid('Sinais'))) is null, 'Ana inclui um grupo na gestão');
  perform ok(escreve(511, 'update cofre_config set aviso_dias = 21') is null and escreve(511, 'update cofre_config set grupos_gestores = ''{}''') = 'cofre_so_admin', 'grupo gestor muda os prazos, e não quem gere');
  perform ok(escreve(511, 'update cofre_config set aviso_dias = 9', 'conector-de-teste') ~ 'row-level security', 'o agente de quem gere também não muda');
  perform ok(escreve(4, 'update cofre_config set grupos_gestores = ''{}''') is null, 'e o retira');
  perform ok(jsonb_typeof(como(4, 'count(*) from cofre_lista()', 'conector-de-teste')) = 'number', 'a lista, sem segredo, continua respondendo');

  raise notice 'Com a segunda etapa exigida';
  update seguranca_config set exigir_aal2 = true;
  v_antes := retrato(v_id::uuid);
  for a in select * from atos(v_id) loop
    perform ok(st(como(4, a.chamada)) = 'precisa_aal2', a.nome || ': pede a segunda etapa');
  end loop;
  perform ok(st(como(4, format('cofre_revelar(%L)', v_id), null, 40)) = 'precisa_aal2', 'a segunda etapa de 40 minutos atrás não vale');
  perform ok(st(como(4, format('cofre_revelar(%L)', v_id), 'conector-de-teste', 1)) = 'so_no_portal', 'agente continua recebendo so_no_portal');
  perform ok(retrato(v_id::uuid) = v_antes, 'nada mudou');
  perform ok(como(4, format('cofre_revelar(%L)', v_id), null, 1) ->> 'valor' = 'Senha-inventada-2', 'com a segunda etapa recente, Ana copia');
  perform ok(st(como(511, format('cofre_codigo(%L)', v_id), null, 1)) = 'ok', 'e Célia usa o código');
  perform ok(st(como(4, format('cofre_trocar_senha(%L, ''Senha-inventada-3'')', v_id), null, 1)) = 'ok', 'a troca passa');
  perform ok(st(como(4, format('cofre_excluir(%L)', v_id), null, 1)) = 'ok', 'e a exclusão');
  perform ok(not exists (select 1 from cofre_credenciais where id = v_id::uuid), 'a conta saiu do cofre');
  update seguranca_config set exigir_aal2 = false;

  raise notice 'Sem sessão, conta bloqueada, permissões';
  perform ok(st(como(null, format('cofre_revelar(%L)', v_id))) = 'sem_sessao', 'sem pessoa no token: sem_sessao');
  perform ok(como(null, format('cofre_revelar(%L)', v_id), null, null, 'anon') ->> 'codigo' = '42501', 'sem login: nem chama');
  update membros set status = 'Desligado' where registro = 512;
  perform ok(st(como(512, format('cofre_revelar(%L)', v_id))) = 'conta_bloqueada', 'quem saiu da equipe não passa da porta');
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cofre_segredo', 'cofre_guardar', 'cofre_apagar', 'cofre_registrar', 'cofre_base32', 'cofre_totp_calc') and has_function_privilege('authenticated', p.oid, 'execute');
  perform ok(n = 0, 'as funções internas do cofre continuam fechadas');
  -- outra função que alcance o segredo teria de passar por cofre_segredo ou pelo Vault. Duas leem dele, cada
  -- uma por um nome fixo que não é do cofre: a chave pública do push e a da foto. retrato() é deste teste.
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
     and (p.prosrc ~ 'cofre_(segredo|guardar|apagar)\s*\(' or p.prosrc ~ 'vault\.') and p.prosrc !~ 'acesso_barrado\(true, true\)' and p.proname not in ('push_chave_publica', 'membro_foto_url', 'retrato');
  perform ok(n = 0, 'nenhuma outra função aberta ao portal lê ou grava no Vault');
  perform ok((select count(*) from migracoes where id = '3.0.0_10_cofre') = 1, 'a migração está registrada, uma vez');
end $$;
