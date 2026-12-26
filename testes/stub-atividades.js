/* Atividades (3.0.0): um quadro cheio, para ver colunas, filtros, limite e
   carga com gente de verdade em volta. Carregue depois do stub-supabase.js.
   Só gente e dado inventado; os prazos andam com o dia de hoje. */
(function(){
  const D = window.__stubDados, dia = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const nome = r => D.membros.find(m => m.registro === r)?.nome || null;
  const G = { ORT:[1, 'Órtese'], DEP:[3, 'Depto de Pessoal'], SIN:[2, 'Sinais'] };
  D.grupos_visiveis.find(g => g.prefixo === 'ORT').limites = { fazendo:3 };
  const novo = (pf, seq, titulo, status, resp, x = {}) => D.atividades_quadro.push({ id:`q${pf}${seq}`, codigo:`${pf}-${seq}`, grupo_id:G[pf][0], grupo:G[pf][1], grupo_prefixo:pf, seq, titulo, descricao:null, status,
    prioridade:'media', responsavel:resp, responsavel_nome:nome(resp), criado_por:4, criado_por_nome:nome(4), prazo:null, estimativa_h:null, sinalizada:false, sinalizada_motivo:null, ordem:seq * 1000, arquivada:false,
    comentarios:0, atrasada:!!x.prazo && x.prazo < dia(0) && status !== 'concluida', criado_em:'2026-11-20T10:00:00Z', atualizado_em:'2026-12-10T10:00:00Z', pessoas:[], etiquetas:[], check_total:0, check_feitos:0, ...x });
  novo('ORT', 11, 'Trocar o encoder da junta do joelho pelo de 14 bits', 'fazendo', 4, { prazo:dia(0), prioridade:'urgente', etiquetas:['Firmware', 'Joelho'], check_total:5, check_feitos:3, comentarios:4 });
  novo('ORT', 12, 'Escrever o protocolo de ensaio com sujeitos', 'fazendo', 4, { prazo:dia(3), etiquetas:['Ensaio'], pessoas:[17], comentarios:1 });
  novo('ORT', 13, 'Imprimir a carcaça em PETG', 'fazendo', 11, { etiquetas:['Mecânica'] });
  novo('ORT', 14, 'Comparar o torque medido com o do modelo', 'revisao', 11, { prazo:dia(1), etiquetas:['Ensaio', 'Joelho'], pessoas:[4], comentarios:2 });
  novo('ORT', 15, 'Comprar eletrodos de EMG', 'a_fazer', null, { prazo:dia(9) });
  novo('ORT', 16, 'Desenhar o suporte da bateria', 'a_fazer', 4, { etiquetas:['Mecânica'], prazo:dia(5) });
  novo('ORT', 17, 'Migrar o log para cartão SD', 'backlog', null, { etiquetas:['Firmware'], prioridade:'baixa' });
  novo('ORT', 18, 'Estudar o controle por impedância', 'backlog', 17);
  novo('ORT', 19, 'Medir o consumo em marcha contínua', 'concluida', 4, { etiquetas:['Ensaio'] });
  novo('ORT', 20, 'Publicar a lista de peças', 'concluida', 17);
  novo('DEP', 2, 'Conferir as horas de dezembro', 'a_fazer', 4, { prazo:dia(-2), prioridade:'alta', espelhos:[1], espelhos_ordem:{ 1:2500 } });
  D.atividades_carga = D.membros.filter(m => m.status !== 'Desligado').map(m => { const l = D.atividades_quadro.filter(a => !a.arquivada && a.status !== 'concluida' && (a.responsavel === m.registro || a.pessoas.includes(m.registro)));
    return { registro:m.registro, nome:m.nome, abertas:l.length, fazendo:l.filter(a => a.status === 'fazendo').length, atrasadas:l.filter(a => a.atrasada).length, sinalizadas:l.filter(a => a.sinalizada).length, horas_abertas:l.reduce((n, a) => n + (a.estimativa_h || 0), 0) }; });
  /* o pedido que abriu o DEP-1: a decisão é a do domínio (stub-acessos.js), e o cartão passa a contar como ficou */
  const T = window.__dominio?.pedidos; if (!T) return;
  const m = JSON.parse(JSON.stringify(T.find(q => q.estado === 'em_aprovacao' && q.etapas.length === 1)));
  Object.assign(m, { id:'s1', protocolo:'SOL26-0001', de:17, para:17, motivo:'Montagem da bancada <b>nova</b>' }); m.etapas[0].l = [4];
  /* o protocolo é o do cartão no stub da casca; se o do domínio numerou outro pedido igual, vale este */
  T.splice(0, T.length, m, ...T.filter(q => q.protocolo !== m.protocolo));
  const criar = window.supabase.createClient;
  window.supabase.createClient = function(){
    const k = criar.apply(this, arguments), rpc = k.rpc;
    k.rpc = async function(nome){ const r = await rpc.apply(this, arguments);
      if (nome === 'atividade_origem_detalhe' && r.data?.protocolo === 'SOL26-0001'){ const e = m.etapas[0];
        if (m.estado === 'recusado') Object.assign(r.data, { status:'recusada', resposta:e.nota, respondido_por:'Ana Figueiredo', respondido_em:e.decidida_em });
        else if (m.estado !== 'em_aprovacao') Object.assign(r.data, { status:'aprovada', respondido_por:'Ana Figueiredo', respondido_em:e.decidida_em }); }
      return r; };
    return k; };
})();
