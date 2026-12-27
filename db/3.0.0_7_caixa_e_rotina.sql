-- ============================================================
-- SOMA 3.0.0 (7 de 8): A CAIXA, A ROTINA, A PROVISÃO E A SEMENTE
--
--   . A CAIXA responde "o que espera por mim?" numa pergunta só, juntando
--     pedidos, liberações, retiradas, conferências, passos, tarefas,
--     arquivos, eventos, senhas, treinamentos, bens, reporte e termo.
--     Uma fonte que falte ou falhe não derruba as outras.
--   . A ROTINA, a cada 15 minutos: faz a saída marcada, vence o que
--     venceu, lembra e escala. Nenhuma pessoa a chama.
--   . A PROVISÃO: o que as funções de borda perguntam (o que falta fazer no
--     Google e no GitHub?) e respondem (feito). Só a chave de serviço.
--   . A SEMENTE: os sete caminhos de aprovação e a lista de serviços. O
--     que já existir com a mesma chave fica como está.
--
-- Pré-requisito: 3.0.0_6. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regclass('public.agentes_ia') is null then raise exception using message = 'Falta aplicar a db/3.0.0_6_contas.sql antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

-- ============================================================
-- 1. A CAIXA
-- ============================================================
create or replace function public.caixa_item(p_id text, p_tipo text, p_verbo text, p_peso integer, p_titulo text, p_detalhe text, p_href text,
  p_de integer default null, p_desde timestamptz default null, p_vence timestamptz default null, p_acao jsonb default null, p_servico jsonb default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p_id, 'tipo', p_tipo, 'verbo', p_verbo, 'titulo', p_titulo, 'detalhe', p_detalhe, 'servico', p_servico, 'de', public.pessoa_json(p_de), 'desde', p_desde, 'vence_em', p_vence,
    'atrasado', coalesce(p_vence < now(), false), 'href', p_href, 'acao', p_acao, 'peso', p_peso)
$$;
create or replace function public.servico_breve(c public.servicos_catalogo)
returns jsonb language sql immutable as $$ select case when c.chave is not null then jsonb_build_object('chave', c.chave, 'nome', c.nome, 'icone', c.icone) end $$;
-- O serviço de um pedido, também do que nasceu à antiga (pelo tipo).
create or replace function public.pedido_servico(p_servico text, p_tipo text)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.servico_breve(c) from servicos_catalogo c where c.chave = coalesce(p_servico, case when p_tipo in ('acesso', 'afastamento', 'desligamento', 'reuniao_1_1') then p_tipo else 'outro' end)
$$;

-- Pedidos, liberações e retiradas: o que as funções da 3.0 sabem.
create or replace function public.caixa_acessos(p_reg integer, p_papel text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_dp boolean := p_reg = any(public.papel_ativos('pessoal')); v_adm boolean := p_papel = 'admin'; v_hum boolean := public.ato_humano(); r jsonb;
begin
  with quem as materialized (   -- quem libera cada sistema, uma vez por sistema
      select i.id, public.sistema_liberam(i.id) as l from itens_de_acesso i
       where i.id in (select item_id from acessos_concedidos where situacao in ('preparando', 'retirando') or mudanca is not null union select item_id from portal_solicitacoes where status = 'aprovada' and servico is not null
                      union select a.item_id from revisao_itens ri join revisoes_acesso v on v.id = ri.revisao_id and v.estado = 'aberta' join acessos_concedidos a on a.id = ri.acesso_id where ri.decisao is null)),
    sem_item as materialized (select public.sistema_liberam(null) as l),
    decido as (
      select s, e from solicitacao_etapas e join portal_solicitacoes s on s.id = e.solicitacao_id and s.status in ('aberta', 'em_analise')
       where e.estado = 'aberta' and e.aprovadores @> array[p_reg] and not e.decididos @> array[p_reg]),
    linhas as (
      select public.caixa_item('ped-' || (s).id, 'pedido', 'Decidir', 80, (s).titulo, coalesce(public.membro_nome(coalesce((s).para_registro, (s).registro)) || case when i.tipo = 'grupo' then ' solicita inclusão no grupo' else ' solicita o nível ' || public.nivel_nome(i.niveis, (s).nivel) end, 'Solicitação de ' || public.membro_nome(coalesce((s).para_registro, (s).registro))),
               '#/pedidos/' || (s).protocolo, coalesce((s).para_registro, (s).registro), (s).criado_em, (e).vence_em,
               jsonb_build_object('tipo', 'decidir', 'solicitacao_id', (s).id, 'protocolo', (s).protocolo, 'etapa', (e).chave,
                 'lote', v_hum and coalesce(i.sensibilidade in ('aberto', 'interno'), false) and coalesce(p_reg <> (s).registro and p_reg <> (s).para_registro, true) and public.pedido_alertas(s, i) = '{}'), public.servico_breve(c)) as j
        from decido left join itens_de_acesso i on i.id = (s).item_id left join servicos_catalogo c on c.chave = (s).servico
      union all   -- o pedido à antiga espera pelo Depto. de Pessoal
      select public.caixa_item('ped-' || s.id, 'pedido', 'Decidir', 80, s.titulo, 'Solicitação de ' || public.membro_nome(s.registro), '#/pedidos/' || s.protocolo, s.registro, s.criado_em, public.horas_uteis(s.criado_em, 48),
               jsonb_build_object('tipo', 'decidir', 'solicitacao_id', s.id, 'protocolo', s.protocolo, 'etapa', 'pessoal', 'lote', false), public.pedido_servico(null, s.tipo))
        from portal_solicitacoes s where v_dp and s.servico is null and s.status in ('aberta', 'em_analise') and not s.aguarda_info and s.registro <> p_reg
         and not exists (select 1 from labbio_pedidos l where l.solicitacao_id = s.id and l.etapa <> 'pessoal')
      union all
      select public.caixa_item('con-' || s.id, 'concessao', 'Liberar', 75, s.titulo, 'Aprovado para ' || public.membro_nome(coalesce(s.para_registro, s.registro)), '#/pedidos/' || s.protocolo, coalesce(s.para_registro, s.registro), s.criado_em, s.vence_em,
               jsonb_build_object('tipo', 'conceder', 'solicitacao_id', s.id, 'protocolo', s.protocolo, 'etapa', null, 'lote', false), public.servico_breve(c))
        from portal_solicitacoes s left join quem q on q.id = s.item_id left join servicos_catalogo c on c.chave = s.servico, sem_item
       where s.status = 'aprovada' and s.servico is not null and case when s.atendente is not null then s.atendente = p_reg
               when coalesce(s.para_registro, s.registro) = any(coalesce(q.l, sem_item.l)) then p_reg = any(public.pedido_atendentes(s)) else p_reg = any(coalesce(q.l, sem_item.l)) end
      union all   -- o que foi dado direto, ou pelo perfil, e ainda não foi liberado
      select public.caixa_item('dar-' || a.id, 'concessao', 'Liberar', 74, public.sistema_nome(i.id), 'Para ' || public.membro_nome(a.registro) || case when a.origem = 'perfil' then ', pelo perfil do grupo' else '' end, '#/acessos/sistemas/' || i.chave, a.registro)
        from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id join quem q on q.id = a.item_id
       where ((a.situacao = 'preparando' and a.solicitacao_id is null) or (a.mudanca is not null and a.mudanca ->> 'solicitacao_id' is null))
         and p_reg = any(case when a.registro = any(q.l) then public.sistema_liberam(a.item_id, a.registro) else q.l end)
      union all
      select public.caixa_item('ret-' || a.id, 'retirada', 'Retirar', 78, 'Tirar ' || public.membro_nome(a.registro) || ' de ' || i.nome, a.motivo_fim, '#/acessos/sistemas/' || i.chave, a.registro, a.encerrado_em, a.retirar_ate)
        from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id join quem q on q.id = a.item_id
       where a.situacao = 'retirando' and i.chave is distinct from 'labbio_biometria' and p_reg = any(case when a.registro = any(q.l) then public.sistema_liberam(a.item_id, a.registro) else q.l end)
      union all
      select public.caixa_item('resp-' || s.id, 'responder', 'Responder', 85, s.titulo, coalesce(e.texto, s.resposta), '#/pedidos/' || s.protocolo, e.autor, coalesce(e.criado_em, s.respondido_em), null, null, public.pedido_servico(s.servico, s.tipo))
        from portal_solicitacoes s left join lateral (select x.texto, x.autor, x.criado_em from solicitacao_eventos x where x.solicitacao_id = s.id and x.tipo = 'pediu_info' order by x.id desc limit 1) e on true
       where s.aguarda_info and s.status in ('aberta', 'em_analise') and p_reg in (s.registro, s.para_registro)
      union all
      select public.caixa_item('ven-' || a.id, 'acesso_vencendo', 'Renovar', 50, i.nome, case when i.tipo = 'grupo' then 'Participação no grupo' else 'Acesso' end || ' a renovar', case when i.tipo = 'grupo' then '#/diretorio' else '#/acessos' end, null, null, a.vence_em)
        from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id
       where a.registro = p_reg and a.situacao = 'ativo' and a.vence_em < now() + interval '8 days' and public.acesso_renovacao(a.registro, a.item_id) is null
      union all
      select public.caixa_item('rev-' || v.id, 'revisao_acesso', 'Conferir', 60, v.nome, case when x.n = 1 then 'Um acesso para conferir' else x.n || ' acessos para conferir' end, '#/acessos/revisoes/' || v.id, null, v.aberta_em, ((v.prazo + 1)::timestamp - interval '1 minute') at time zone 'America/Sao_Paulo')
        from revisoes_acesso v join lateral (select count(*) as n from revisao_itens ri join acessos_concedidos a on a.id = ri.acesso_id join quem q on q.id = a.item_id
               where ri.revisao_id = v.id and ri.decisao is null and p_reg = any(case when a.registro = any(q.l) then public.sistema_liberam(a.item_id, a.registro) else q.l end)) x on x.n > 0
       where v.estado = 'aberta'
      union all
      select public.caixa_item('jor-' || j.id || '-' || x.chave, 'jornada', 'Fazer', 58, x.nome, case when j.registro = p_reg then 'Sua entrada' else case j.tipo when 'entrada' then 'Entrada' when 'saida' then 'Transição' else 'Mudança' end || ' de ' || public.membro_nome(j.registro) end,
               case when x.quem = 'pessoa' or j.registro = p_reg then coalesce(x.href, '#/pessoas/entrada/' || j.id) else '#/pessoas/entrada/' || j.id end, j.registro, j.criado_em, x.vence_em)
        from jornadas j join jornada_passos x on x.jornada_id = j.id where j.estado in ('aberta', 'marcada') and x.feito_em is null and not x.automatico and p_reg = any(public.jornada_quem(j.registro, x.quem)) and (j.tipo <> 'saida' or j.registro <> p_reg)
      union all
      select public.caixa_item('dono-' || i.id, 'sistema_sem_dono', 'Escolher', 52, i.nome || ' está sem responsável', public.membro_nome(i.dono_registro) || ' saiu da equipe', '#/acessos/sistemas/' || i.chave)
        from itens_de_acesso i where v_adm and coalesce(i.ativo, true) and i.tipo is distinct from 'grupo' and not exists (select 1 from membros m where m.registro = i.dono_registro and public.membro_na_equipe(m.status))
      union all
      select public.caixa_item('lig-' || l.id, 'conexao', 'Revisar', case l.estado when 'travada' then 64 else 54 end, g.nome || case l.provedor when 'google' then ' no Google' else ' no GitHub' end,
               case l.estado when 'travada' then 'Retirada em massa a confirmar' else coalesce(l.detalhe, 'A sincronização falhou') end, '#/diretorio/conexoes/' || l.id, null, l.sincronizada_em)
        from grupo_ligacoes l join grupos g on g.id = l.grupo_id where v_dp and l.estado in ('travada', 'erro'))
  select coalesce(jsonb_agg(j), '[]'::jsonb) into r from linhas;
  if v_dp then
    select r || case when count(*) = 0 then '[]'::jsonb else jsonb_build_array(public.caixa_item('contas', 'conta_pendente', 'Ver', 65, case when count(*) = 1 then 'Uma conta sem ficha' else count(*) || ' contas sem ficha' end, 'Alguém entrou e ainda não dissemos quem é', '#/acessos/contas', null, min(c.criada_em))) end into r from public.contas_sem_ficha() c;
  end if;
  return r;
end $$;

-- O resto da casa, uma fonte por vez. Cada módulo tem a sua regra; aqui só
-- se pergunta a ela. Falhou uma, as outras aparecem do mesmo jeito.
create or replace function public.caixa_fonte(p_fonte text, p_reg integer)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare n integer; j jsonb; r jsonb := '[]'::jsonb; v_fim timestamptz := ((now() at time zone 'America/Sao_Paulo')::date + 1)::timestamp at time zone 'America/Sao_Paulo';
begin
  case p_fonte
    when 'tarefa' then
      select coalesce(jsonb_agg(public.caixa_item('atv-' || a.id, 'tarefa', 'Abrir', case when a.prazo < (now() at time zone 'America/Sao_Paulo')::date then 45 else 30 end, a.titulo,
               a.codigo || ', ' || case a.status when 'backlog' then 'na fila' when 'a_fazer' then 'a fazer' when 'fazendo' then 'em andamento' else 'em revisão' end, '#/atividades/card/' || a.codigo, null, a.criado_em, ((a.prazo + 1)::timestamp - interval '1 minute') at time zone 'America/Sao_Paulo')), '[]'::jsonb) into r
        from (select * from atividades where responsavel = p_reg and status <> 'concluida' and not coalesce(arquivada, false) and origem_tipo is distinct from 'solicitacao'
                and prazo <= (now() at time zone 'America/Sao_Paulo')::date + 7 order by prazo limit 30) a;
    when 'revisao_arquivo' then
      select coalesce(jsonb_agg(public.caixa_item('arq-' || d.id, 'revisao_arquivo', 'Revisar', 62, f.titulo, coalesce(d.enviado_nome, public.membro_nome(d.enviado_por)) || ' pediu a sua revisão', '#/arquivos/' || f.codigo, d.enviado_por, d.enviado_em)), '[]'::jsonb) into r
        from doc_revisoes d join doc_arquivos f on f.id = d.arquivo_id where d.estado = 'pendente' and d.revisor = p_reg;
    when 'evento' then
      n := public.eventos_ext_pendentes();
      if n > 0 then r := jsonb_build_array(public.caixa_item('eventos', 'evento', 'Decidir', 60, case when n = 1 then 'Uma participação em evento' else n || ' participações em evento' end, 'Esperam a sua aprovação', '#/servicos/eventos/aprovar')); end if;
    when 'aacc' then
      n := public.aacc_pendentes();
      if n > 0 then r := jsonb_build_array(public.caixa_item('aacc', 'aacc', 'Decidir', 60, case when n = 1 then 'Um aproveitamento de AACC' else n || ' aproveitamentos de AACC' end, 'Esperam a sua análise', '#/servicos/aproveitamento/aprovar')); end if;
    when 'cofre' then
      n := public.cofre_pendencias();
      if n > 0 then r := jsonb_build_array(public.caixa_item('cofre', 'cofre', 'Trocar', 70, case when n = 1 then 'Uma senha do cofre para trocar' else n || ' senhas do cofre para trocar' end, 'Prazo vencido, a vencer ou conhecidas por quem saiu', '#/acessos/cofre')); end if;
    when 'treinamento' then
      select coalesce(jsonb_agg(public.caixa_item('tre-' || t.id, 'treinamento', 'Começar', 40, t.titulo, 'Treinamento obrigatório', '#/treinamentos/' || t.codigo)), '[]'::jsonb) into r
        from (select * from public.treinamentos_de(p_reg) x where x.obrigatorio and x.situacao is distinct from 'concluido' limit 10) t;
    when 'patrimonio' then
      if public.patrimonio_gestor(p_reg) then
        select count(*) into n from patrimonio_itens where estado = 'pendente' and criado_por is distinct from p_reg;
        if n > 0 then r := jsonb_build_array(public.caixa_item('patrimonio', 'patrimonio', 'Conferir', 48, case when n = 1 then 'Um bem para aprovar' else n || ' bens para aprovar' end, 'Cadastrados e ainda sem conferência', '#/patrimonio')); end if;
      end if;
    when 'reporte' then
      j := public.reporte_cobranca_estado();
      if j ->> 'status' in ('aviso', 'obrigatoria') then r := jsonb_build_array(public.caixa_item('reporte', 'reporte', 'Escrever', 72, 'Reporte da semana', null, '#/reporte', null, null, (j ->> 'prazo')::timestamptz)); end if;
    when 'recadastro' then
      j := public.recadastro_estado();
      if j ->> 'status' = 'pendente' and not coalesce((j ->> 'pausado')::boolean, false) then r := jsonb_build_array(public.caixa_item('recadastro', 'recadastro', 'Confirmar', 68, coalesce(j ->> 'titulo', 'Confirmar os seus dados'), 'Confira o que temos sobre você', '#/conta/recadastro'));
      elsif j ->> 'status' = 'nenhum' then   -- o termo faz parte do recadastro; sem campanha, cobra sozinho
        if public.termo_estado() ->> 'status' <> 'nenhum' and public.termo_situacao(p_reg, public.termo_campanha_atual()) in ('pendente', 'devolvido') then
          r := jsonb_build_array(public.caixa_item('termo', 'termo', 'Assinar', 68, 'Termo de confidencialidade', null, '#/conta/termo')); end if;
      end if;
    else null;
  end case;
  return r;
exception when others then
  raise warning 'caixa: a fonte % falhou: %', p_fonte, sqlerrm;
  return '[]'::jsonb;
end $$;

-- A Caixa pergunta do reporte a cada visita. A 2.19.1 conferia a equipe
-- inteira para saber de uma pessoa só; a resposta é a mesma, sem isso.
create or replace function public.reporte_sou_lider()
returns boolean language sql stable security definer set search_path = public as $$
  select public.conta_ativa() and exists (select 1 from membros m where m.registro = public.portal_registro_atual() and m.status in ('Ativo', 'Em pausa / avaliação')
     and exists (select 1 from grupo_papeis gp join grupos g on g.id = gp.grupo_id where gp.papel = 'lideranca' and g.ativo and public.esta_no_grupo(g.id, m.registro)))
$$;

-- Volátil: o reporte e o recadastro gravam ao responder (e o PostgREST só
-- abre transação de leitura para função estável).
create or replace function public.caixa_minha()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); r jsonb := '[]'::jsonb; f text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_reg is not null then
    r := public.caixa_acessos(v_reg, public.papel_atual());
    foreach f in array array['tarefa', 'revisao_arquivo', 'evento', 'aacc', 'cofre', 'treinamento', 'patrimonio', 'reporte', 'recadastro'] loop r := r || public.caixa_fonte(f, v_reg); end loop;
  end if;
  return jsonb_build_object('status', 'ok', 'itens', coalesce((select jsonb_agg(x order by (x ->> 'atrasado')::boolean desc, (x ->> 'peso')::integer desc, (x ->> 'vence_em')::timestamptz nulls last, (x ->> 'desde')::timestamptz nulls last, x ->> 'id') from jsonb_array_elements(r) x), '[]'::jsonb));
end $$;

create or replace function public.caixa_resolvidos(p_limite integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_reg integer := public.portal_registro_atual(); v_lim integer := least(greatest(coalesce(p_limite, 30), 1), 100);
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  return jsonb_build_object('status', 'ok', 'itens', coalesce((select jsonb_agg(y.j || jsonb_build_object('resolvido_em', y.em, 'resultado', y.res, 'peso', 0) order by y.em desc) from (
    select * from (
      (select e.decidida_em as em, case when e.estado = 'recusada' then 'Recusado' else 'Aprovado' end as res, public.caixa_item('res-' || s.id || '-' || e.chave, 'pedido', 'Ver', 0, s.titulo,
           coalesce(public.membro_nome(coalesce(s.para_registro, s.registro)) || ' solicitou o nível ' || public.nivel_nome(i.niveis, s.nivel), 'Solicitação de ' || public.membro_nome(coalesce(s.para_registro, s.registro))), '#/pedidos/' || s.protocolo, coalesce(s.para_registro, s.registro), s.criado_em, null, null, public.pedido_servico(s.servico, s.tipo)) as j
         from solicitacao_etapas e join portal_solicitacoes s on s.id = e.solicitacao_id left join itens_de_acesso i on i.id = s.item_id where e.decidida_por = v_reg and e.estado in ('aprovada', 'recusada') and not e.repetida order by e.decidida_em desc limit v_lim)
      union all
      (select v.criado_em, 'Liberado', public.caixa_item('lib-' || v.id, 'concessao', 'Ver', 0, s.titulo, 'Liberado para ' || public.membro_nome(coalesce(s.para_registro, s.registro)), '#/pedidos/' || s.protocolo, coalesce(s.para_registro, s.registro), s.criado_em, null, null, public.pedido_servico(s.servico, s.tipo))
         from solicitacao_eventos v join portal_solicitacoes s on s.id = v.solicitacao_id where v.autor = v_reg and v.tipo = 'concedeu' order by v.criado_em desc limit v_lim)
      union all
      (select v.criado_em, 'Retirado', public.caixa_item('tir-' || v.id, 'retirada', 'Ver', 0, v.texto, null, '#/acessos/sistemas/' || i.chave, v.registro)
         from registro_eventos v join itens_de_acesso i on i.id = v.item_id where v.autor = v_reg and v.acao = 'retirou' and v.tipo = 'acesso' order by v.criado_em desc limit v_lim)) z order by z.em desc limit v_lim) y), '[]'::jsonb));
end $$;

-- ============================================================
-- 2. A PROVISÃO: só a chave de serviço chama
-- ============================================================
create or replace function public.provisao_operacao(a public.acessos_concedidos)
returns text language sql immutable as $$ select case when a.situacao = 'retirando' then 'retirar' when a.situacao in ('preparando', 'ativo') then 'conceder' end $$;
-- Muda com a operação, o nível, o prazo e a cada nova concessão: resposta
-- atrasada de uma ordem velha não vale para a nova.
create or replace function public.provisao_chave(a public.acessos_concedidos)
returns text language sql stable set search_path = public as $$
  select encode(sha256(convert_to(concat_ws('|', a.id, public.provisao_operacao(a), coalesce(a.mudanca ->> 'nivel', a.nivel), extract(epoch from coalesce((a.mudanca ->> 'vence_em')::timestamptz, a.vence_em))::bigint, a.ciclo), 'UTF8')), 'hex')
$$;
create or replace function public.provisao_proximas(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare a acessos_concedidos; i itens_de_acesso; v_ch text; v_tent integer; r jsonb := '[]'::jsonb; v_lim integer := least(greatest(coalesce(nullif(p ->> 'limite', '')::integer, 10), 1), 50); v_so text := nullif(p ->> 'acesso_id', ''); v_ensaio boolean := coalesce((p ->> 'ensaio')::boolean, false);
begin
  for a in select x.* from acessos_concedidos x join itens_de_acesso y on y.id = x.item_id
            where y.provisao in ('google', 'github') and (v_so is null or x.id::text = v_so)
              -- o acesso ativo só volta se foi a automação que o fez (mudou o prazo) ou se há nível novo
              and (x.situacao in ('preparando', 'retirando') or (x.situacao = 'ativo' and (x.mudanca is not null or x.prov ? 'feita')))
              and coalesce((x.prov ->> 'reservada_ate')::timestamptz, '-infinity') < now() and coalesce((x.prov ->> 'proxima_em')::timestamptz, '-infinity') <= now()
              and x.prov ->> 'feita' is distinct from public.provisao_chave(x) and x.prov ->> 'manual' is distinct from public.provisao_chave(x)
            order by x.situacao = 'retirando' desc, x.concedido_em nulls first, x.id limit v_lim for update of x skip locked loop
    select * into i from itens_de_acesso where id = a.item_id;
    v_ch := public.provisao_chave(a);
    v_tent := case when a.prov ->> 'chave' = v_ch then coalesce((a.prov ->> 'tentativa')::integer, 0) else 0 end + 1;
    if not v_ensaio then
      update acessos_concedidos set prov = (prov - 'proxima_em') || jsonb_build_object('chave', v_ch, 'tentativa', v_tent, 'reservada_ate', now() + interval '5 minutes') where id = a.id; end if;
    r := r || jsonb_build_object('acesso_id', a.id, 'operacao', public.provisao_operacao(a), 'chave', v_ch, 'tentativa', v_tent, 'provisao', i.provisao, 'cfg', i.provisao_cfg, 'nivel', coalesce(a.mudanca ->> 'nivel', a.nivel),
      'vence_em', coalesce((a.mudanca ->> 'vence_em')::timestamptz, a.vence_em), 'referencia', a.prov -> 'referencia', 'pelo_grupo', a.situacao = 'retirando' and a.motivo_fim is not distinct from 'Passou a vir pelo grupo', 'pessoa', jsonb_build_object('registro', a.registro, 'nome', public.membro_nome(a.registro)),
      'contas', jsonb_build_object('google', (select identificador from contas_externas where registro = a.registro and provedor = 'google'), 'github', (select identificador from contas_externas where registro = a.registro and provedor = 'github')),
      'item', jsonb_build_object('id', i.id, 'nome', i.nome, 'url', i.url));
  end loop;
  return jsonb_build_object('status', 'ok', 'itens', r);
end $$;

create or replace function public.provisao_registrar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare a acessos_concedidos; i itens_de_acesso; v_res text := p ->> 'resultado'; v_ch text := p ->> 'chave'; v_marca text; v_tent integer := coalesce(nullif(p ->> 'tentativa', '')::integer, 1); v_sol uuid; v_prox timestamptz := nullif(p ->> 'proxima_em', '')::timestamptz; v_tar text[]; v_nota text;
begin
  if coalesce(v_res, '') not in ('feito', 'convite', 'repetir', 'manual') then return jsonb_build_object('status', 'invalido', 'campo', 'resultado'); end if;
  select * into a from acessos_concedidos where id::text = p ->> 'acesso_id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  v_marca := concat_ws('|', v_ch, v_tent, v_res);
  if a.prov ->> 'ultimo' = v_marca then return jsonb_build_object('status', 'ok', 'situacao', a.situacao, 'repetido', true); end if;
  if v_ch is distinct from public.provisao_chave(a) or p ->> 'operacao' is distinct from public.provisao_operacao(a) or v_tent > coalesce((a.prov ->> 'tentativa')::integer, 0) then
    return jsonb_build_object('status', 'superada', 'situacao', a.situacao, 'repetido', false); end if;
  select * into i from itens_de_acesso where id = a.item_id;
  v_sol := coalesce((a.mudanca ->> 'solicitacao_id')::uuid, case when a.situacao = 'preparando' then a.solicitacao_id end);
  v_nota := nullif(left(coalesce(p ->> 'detalhe', p ->> 'codigo', ''), 500), '');
  -- oito tentativas sem sucesso: quem cuida faz à mão
  if v_res = 'repetir' and v_tent >= 8 then v_res := 'manual'; v_nota := coalesce(v_nota, 'Oito tentativas sem sucesso.'); end if;
  update acessos_concedidos set prov = (prov - 'reservada_ate' - 'proxima_em') || jsonb_strip_nulls(jsonb_build_object('ultimo', v_marca, 'resultado', v_res, 'codigo', p ->> 'codigo', 'referencia', p ->> 'referencia', 'em', now(),
           'feita', case when v_res = 'feito' then v_ch end, 'manual', case when v_res = 'manual' then v_ch end,
           'proxima_em', case v_res when 'convite' then coalesce(v_prox, now() + interval '6 hours') when 'repetir' then coalesce(v_prox, now() + make_interval(mins => least(15 * power(2, v_tent - 1), 720)::integer)) end)) where id = a.id returning * into a;
  if v_res = 'feito' then
    if a.situacao = 'retirando' then a := public.acesso_retirado(a.id, 'Feito pela automação');
    else
      update contas_externas set verificada_em = coalesce(verificada_em, now()) where registro = a.registro and provedor = i.provisao;
      if a.situacao = 'preparando' or a.mudanca is not null then a := public.acesso_concluir(a.id, coalesce(p ->> 'referencia', 'Feito pela automação')); end if;
    end if;
  elsif v_res = 'manual' then
    v_tar := case when jsonb_typeof(p -> 'tarefas') = 'array' then array(select left(btrim(x), 300) from jsonb_array_elements_text(p -> 'tarefas') x where btrim(x) <> '' limit 12) else '{}' end;
    if a.situacao in ('preparando', 'retirando') or a.mudanca is not null then
      update acessos_concedidos set tarefas = case when v_tar <> '{}' then public.tarefas_novas(v_tar, null) else coalesce(tarefas, public.acesso_tarefas(i, registro, situacao = 'retirando')) end where id = a.id returning * into a; end if;
    if v_sol is not null then perform public.pedido_evento(v_sol, 'falhou', v_nota, jsonb_build_object('acesso_id', a.id, 'codigo', p ->> 'codigo')); end if;
    perform public.registrar_ato('acesso', 'falhou', format('A automação não conseguiu %s %s em %s', case when a.situacao = 'retirando' then 'tirar' else 'pôr' end, public.membro_nome(a.registro), public.sistema_nome(i.id)), a.registro, i.id, v_sol, jsonb_strip_nulls(jsonb_build_object('acesso_id', a.id, 'codigo', p ->> 'codigo')));
    perform public.notificar(public.sistema_liberam(i.id, a.registro), 'pessoal_acesso', case when a.situacao = 'retirando' then 'Tirar à mão: ' else 'Liberar à mão: ' end || public.sistema_nome(i.id), coalesce(v_nota, 'A automação não conseguiu.'), coalesce('#/pedidos/' || (select protocolo from portal_solicitacoes where id = v_sol), '#/acessos/sistemas/' || i.chave));
  end if;
  return jsonb_build_object('status', 'ok', 'situacao', a.situacao, 'repetido', false);
end $$;

-- ============================================================
-- 3. A ROTINA
-- ============================================================
create or replace function public.rotina_acessos()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r jsonb := '{"status":"ok"}'::jsonb; f text; j jsonb;
begin
  if not pg_try_advisory_xact_lock(hashtext('rotina_acessos')) then return jsonb_build_object('status', 'ocupada'); end if;
  -- uma parte que falhe não leva as outras
  foreach f in array array['jornadas_rotina', 'acessos_vencer', 'pedidos_escalar'] loop
    begin execute format('select public.%I()', f) into j;
    exception when others then j := jsonb_build_object('status', 'erro', 'erro', sqlerrm); raise warning 'rotina_acessos: % falhou: %', f, sqlerrm; end;
    r := r || jsonb_build_object(f, j);
  end loop;
  return r;
end $$;
do $$
begin
  if to_regclass('cron.job') is null then raise notice 'Sem o pg_cron: ligue-o e rode esta migração de novo para agendar a rotina.'; return; end if;
  execute 'select cron.schedule(''soma-acessos'', ''*/15 * * * *'', ''select public.rotina_acessos()'')';
exception when others then raise notice 'Não consegui agendar a rotina (%).', sqlerrm;
end $$;

-- ============================================================
-- 4. A SEMENTE
-- ============================================================
insert into public.fluxos_aprovacao (chave, nome, descricao, etapas) values
  ('gestor', 'Gestor', 'Decisão do gestor da pessoa', '[{"chave":"gestor","nome":"Gestor","quem":{"tipo":"gestor"},"regra":"um","sla_horas":48}]'),
  ('dono', 'Responsável pelo sistema', 'Gestor, depois responsável pelo sistema', '[{"chave":"gestor","nome":"Gestor","quem":{"tipo":"gestor"},"regra":"um","sla_horas":48},{"chave":"dono","nome":"Responsável pelo sistema","quem":{"tipo":"dono"},"regra":"um","sla_horas":48}]'),
  ('critico', 'Crítico: responsável e DP', 'Duas confirmações, de pessoas diferentes', '[{"chave":"dono","nome":"Responsável pelo sistema","quem":{"tipo":"dono"},"regra":"um","sla_horas":24},{"chave":"pessoal","nome":"Depto. de Pessoal","quem":{"tipo":"papel","valor":"pessoal"},"regra":"um","sla_horas":24}]'),
  ('grupo', 'Inclusão em grupo', 'Gestor, depois responsável pelo grupo', '[{"chave":"gestor","nome":"Gestor","quem":{"tipo":"gestor"},"regra":"um","sla_horas":48},{"chave":"responsavel","nome":"Responsável pelo grupo","quem":{"tipo":"dono"},"regra":"um","sla_horas":48}]'),
  ('grupo_papel', 'Inclusão em grupo com papel no portal', 'Responsável pelo grupo, depois Depto. de Pessoal', '[{"chave":"responsavel","nome":"Responsável pelo grupo","quem":{"tipo":"dono"},"regra":"um","sla_horas":48},{"chave":"pessoal","nome":"Depto. de Pessoal","quem":{"tipo":"papel","valor":"pessoal"},"regra":"um","sla_horas":48}]'),
  ('gestor_pessoal', 'Gestor e DP', 'Gestor, depois Depto. de Pessoal', '[{"chave":"gestor","nome":"Gestor","quem":{"tipo":"gestor"},"regra":"um","sla_horas":48},{"chave":"pessoal","nome":"Depto. de Pessoal","quem":{"tipo":"papel","valor":"pessoal"},"regra":"um","sla_horas":48}]'),
  ('pessoal', 'Depto. de Pessoal', 'Decisão do Depto. de Pessoal', '[{"chave":"pessoal","nome":"Depto. de Pessoal","quem":{"tipo":"papel","valor":"pessoal"},"regra":"um","sla_horas":48}]')
on conflict (chave) do nothing;

insert into public.servicos_catalogo (chave, nome, grupo, resumo, tipo, icone, prazo_tipico_horas, ordem, rota, fluxo_id, campos)
select x.chave, x.nome, x.grupo, x.resumo, x.tipo, x.icone, x.prazo, x.ordem, x.rota, (select id from public.fluxos_aprovacao where chave = x.fluxo), x.campos::jsonb from (values
  ('acesso', 'Solicitar acesso', 'Acessos', 'Sistema, repositório, pasta, conta ou sala', 'acesso', 'acessos', 48, 10, null, null, '[]'),
  ('grupo', 'Inclusão em grupo', 'Acessos', 'Equipe, projeto ou departamento', 'acesso', 'grupo', 48, 15, null, null, '[]'),
  ('biometria', 'Biometria do LABBIO', 'Acessos', 'Entrada no laboratório', 'outro', 'biometria', 48, 20, '#/servicos/biometria', null, '[]'),
  ('cofre', 'Senha de conta da equipe', 'Acessos', 'Usuário, senha e código de duas etapas', 'outro', 'cofre', 48, 30, '#/acessos/cofre', null, '[]'),
  ('declaracao', 'Declaração de vínculo', 'Declarações e participação', 'PDF com código verificador', 'outro', 'certificado', 48, 40, '#/servicos/declaracao', null, '[]'),
  ('eventos', 'Participação em evento', 'Declarações e participação', 'Congresso, feira ou palestra, com declaração', 'outro', 'evento', 48, 50, '#/servicos/eventos/novo', null, '[]'),
  ('aproveitamento', 'Aproveitamento de AACC', 'Declarações e participação', 'Atividade complementar do curso', 'outro', 'capelo', 48, 60, '#/servicos/aproveitamento', null, '[]'),
  ('afastamento', 'Afastamento temporário', 'Vínculo', 'Provas, viagem ou saúde', 'afastamento', 'pausar', 96, 70, null, 'gestor_pessoal',
    '[{"chave":"data_inicio","nome":"De","tipo":"data","obrigatorio":true},{"chave":"data_fim","nome":"Até","tipo":"data","obrigatorio":true,"depois_de":"data_inicio"},{"chave":"motivo","nome":"Motivo","tipo":"paragrafo","obrigatorio":true,"minimo":5,"ajuda":"Visível só para quem decide."},{"chave":"observacoes","nome":"Atividades a cobrir no período","tipo":"paragrafo","obrigatorio":false}]'),
  ('reuniao_1_1', 'Reunião com o gestor', 'Vínculo', 'Conversa individual', 'reuniao_1_1', 'conversa', 48, 80, null, 'pessoal',
    '[{"chave":"tema","nome":"Assunto","tipo":"paragrafo","obrigatorio":true,"minimo":5},{"chave":"urgencia","nome":"Prazo","tipo":"escolha","obrigatorio":false,"opcoes":["Esta semana","Próximas 2 semanas","Sem pressa"]},{"chave":"preferencia","nome":"Horários","tipo":"texto","obrigatorio":false,"ajuda":"Exemplo: terças e quintas à tarde."}]'),
  ('desligamento', 'Desligamento', 'Vínculo', 'Saída da equipe', 'desligamento', 'sair', 48, 90, null, 'gestor_pessoal',
    '[{"chave":"data_prevista","nome":"Último dia","tipo":"data","obrigatorio":true},{"chave":"motivo","nome":"Motivo","tipo":"paragrafo","obrigatorio":true,"minimo":5},{"chave":"confirmo","nome":"Confirmo a saída da equipe na data informada","tipo":"sim_nao","obrigatorio":true}]'),
  ('outro', 'Outra solicitação', 'Contato', 'Assunto fora desta lista', 'outro', 'pedido', 48, 100, null, 'pessoal',
    '[{"chave":"titulo","nome":"Assunto","tipo":"texto","obrigatorio":false},{"chave":"descricao","nome":"Descrição","tipo":"paragrafo","obrigatorio":true,"minimo":5}]'),
  ('ouvidoria', 'Ouvidoria anônima', 'Contato', 'Mensagem sem identificação', 'outro', 'ocultar', 48, 110, '#/pedidos/novo/ouvidoria', null, '[]'),
  ('indicar', 'Indicar contato ou evento', 'Contato', 'Parceiro, patrocinador ou evento', 'outro', 'rede', 48, 120, '#/servicos/indicar', null, '[]')
) x(chave, nome, grupo, resumo, tipo, icone, prazo, ordem, rota, fluxo, campos)
on conflict (chave) do nothing;

-- ============================================================
-- 5. PERMISSÕES
-- ============================================================
do $$
declare f text;
begin
  foreach f in array array['caixa_item(text,text,text,integer,text,text,text,integer,timestamptz,timestamptz,jsonb,jsonb)', 'servico_breve(public.servicos_catalogo)', 'pedido_servico(text,text)', 'caixa_acessos(integer,text)', 'caixa_fonte(text,integer)',
    'provisao_operacao(public.acessos_concedidos)', 'provisao_chave(public.acessos_concedidos)', 'provisao_proximas(jsonb)', 'provisao_registrar(jsonb)', 'rotina_acessos()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['provisao_proximas(jsonb)', 'provisao_registrar(jsonb)', 'rotina_acessos()'] loop execute format('grant execute on function public.%s to service_role', f); end loop;
  foreach f in array array['caixa_minha()', 'caixa_resolvidos(integer)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

reset check_function_bodies;
select public.conta_ativa_travar();
insert into public.migracoes (id, descricao) values
  ('3.0.0_7_caixa_e_rotina', 'SOMA 3.0.0: a Caixa que junta tudo o que espera por alguém, a rotina de prazos, a provisão só para a chave de serviço, e os caminhos e serviços de saída')
on conflict (id) do nothing;

-- CONFERIR: sete caminhos, treze serviços, e nenhum serviço com formulário sem caminho
select (select count(*) from public.fluxos_aprovacao) as caminhos, (select count(*) from public.servicos_catalogo) as "serviços",
       (select count(*) from public.servicos_catalogo where rota is null and fluxo_id is null and chave not in ('acesso', 'grupo')) as "sem caminho (deve ser 0)";
