/* O patrimônio (2.33.0) no Supabase falso.
   Vem DEPOIS do stub-supabase.js (o teste concatena os dois): guarda os
   itens, as etiquetas, os lotes, as movimentações e as campanhas em
   window.__pat e responde às funções patrimonio_* com as regras do banco
   que as telas mostram (o código com dígito, a família da etiqueta, o
   conjunto, as duas aprovações). As regras completas, com os casos de
   borda, são testadas no banco: db/testes/2.33.0_patrimonio.sql.

   A pessoa logada é a Ana (4, admin), da coordenação. Cada chamada entra
   em window.__rpcs como { nome, p }. */
(function(){
  const L = 'ACEFHJKMNPRTWXY', DG = '234679';
  const soma = c => [...c].reduce((s, ch, i) => s + (i + 1) * ([0, 4, 5].includes(i) ? L : DG).indexOf(ch), 0) % 17;
  const normalizar = t => { const x = String(t || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (!/^[ACEFHJKMNPRTWXY][234679]{3}[ACEFHJKMNPRTWXY]{2}[234679]$/.test(x)) return null;
    const s = soma(x.slice(0, 6)); return s <= 5 && DG[s] === x[6] ? `${x.slice(0, 6)}-${x[6]}` : null; };
  let semente = 7;
  const sorteia = () => { for (;;){ semente = (semente * 1103515245 + 12345) % 2147483648;
    const r = n => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente % n; };
    const c = L[r(15)] + DG[r(6)] + DG[r(6)] + DG[r(6)] + L[r(15)] + L[r(15)], s = soma(c);
    if (s <= 5) return `${c}-${DG[s]}`; } };
  const uid = (() => { let n = 0; return p => `${p}-0000-4000-8000-${String(++n).padStart(12, '0')}`; })();
  const agora = () => new Date().toISOString(), hoje = () => agora().slice(0, 10);
  const EU = 4;
  const membros = [{ registro:4, nome:'Ana Figueiredo', email_nro:'ana@neurodynamics.dev', telefone:'31988887777' },
    { registro:11, nome:'Bruno Tavares', email_nro:'bruno@neurodynamics.dev', telefone:null },
    { registro:23, nome:'Diego Prado', email_nro:'diego@neurodynamics.dev', telefone:null }];
  const nome = r => membros.find(m => m.registro === Number(r))?.nome || null;

  const P = window.__pat = { itens:[], etiquetas:[], lotes:[], movs:[], campanhas:[], respostas:[], alertas:[], eventos:[] };
  const lote = (tipo, tamanho, n) => { const l = { id:uid('10000000'), numero:P.lotes.length + 1, tipo, tamanho, quantidade:n, criado_por:EU, criado_em:agora(), baixado_em:null };
    P.lotes.push(l); for (let i = 0; i < n; i++) P.etiquetas.push({ id:uid('20000000'), codigo:sorteia(), tipo, tamanho, estado:'estoque', item_id:null, lote_id:l.id }); return l; };
  lote('comum', 'grande', 6); lote('custodia', 'grande', 3); lote('comum', 'pequena', 3);
  const livre = tipo => P.etiquetas.find(e => e.estado === 'estoque' && e.tipo === tipo);
  const item = (x) => { const i = { id:uid('30000000'), tipo:'equipe', descricao:'', foto_path:'u1/foto.jpg', danos:false, danos_descricao:null, local:null, origem:null,
      responsavel_registro:null, responsavel_externo:null, responsavel_email:null, responsavel_telefone:null, sme_registro:null, sme_externo:null,
      organizacao_proprietaria:null, numero_patrimonio:null, instrucoes_guarda:null, retorno_em:null, observacoes:null, estado:'ativo',
      criado_por:11, criado_em:'2026-11-20T10:00:00Z', principal_id:null, ...x }; P.itens.push(i); return i; };
  const prende = (i, estado = 'ativa') => { const e = livre(i.tipo === 'comodato' ? 'custodia' : 'comum'); Object.assign(e, { estado, item_id:i.id }); return e; };
  const osc = item({ descricao:'Osciloscópio digital', local:'Bancada 2', origem:'Projeto NEBULA', responsavel_registro:11, sme_registro:23 }); prende(osc);
  const ponta = item({ descricao:'Ponteira 10x', local:'Bancada 2', principal_id:osc.id, responsavel_registro:11 }); prende(ponta);
  const emg = item({ tipo:'comodato', descricao:'Eletromiógrafo', local:'Sala 3', responsavel_registro:4, organizacao_proprietaria:'UFMG, Departamento de Física',
    numero_patrimonio:'UFMG-99812', instrucoes_guarda:'Manter na maleta.', retorno_em:'2027-03-01' }); prende(emg);
  item({ descricao:'Fonte de bancada', local:'Bancada 1', estado:'pendente', criado_por:11, origem:'Doação' });
  const note = item({ tipo:'pessoal', descricao:'Notebook do Bruno', local:'Mesa 4', responsavel_registro:11, criado_por:11 });
  P.campanhas.push({ id:uid('40000000'), titulo:'Inventário 2026', termina_em:'2026-12-31', estado:'aberta', criada_em:agora(), encerrada_em:null });
  P.alertas.push({ id:uid('50000000'), etiqueta_id:P.etiquetas.find(e => e.item_id === emg.id).id, item_id:emg.id, tipo:'comprometida', relato:'O QR está riscado.', contato:'visitante@exemplo.org', criado_em:agora(), resolvido_em:null });

  const etq = i => P.etiquetas.find(e => e.item_id === i.id && ['ativa', 'reservada'].includes(e.estado));
  const json = i => { const e = etq(i), p = P.itens.find(x => x.id === i.principal_id);
    const mov = P.movs.find(m => ['pendente', 'aprovada'].includes(m.estado) && m.itens.includes(i.id));
    return { ...i, codigo:e?.codigo || null, etiqueta_tipo:e?.tipo || null, etiqueta_tamanho:e?.tamanho || null, etiqueta_estado:e?.estado || null,
      responsavel_nome:nome(i.responsavel_registro), sme_nome:nome(i.sme_registro), criado_por_nome:nome(i.criado_por),
      principal: p ? { id:p.id, descricao:p.descricao, codigo:etq(p)?.codigo || null } : null,
      acessorios: P.itens.filter(a => a.principal_id === i.id && !['recusado', 'baixado'].includes(a.estado)).map(a => ({ id:a.id, descricao:a.descricao, estado:a.estado, codigo:etq(a)?.codigo || null })),
      movimentacao: mov ? { id:mov.id, estado:mov.estado, local_destino:mov.local_destino, prazo_ate:mov.prazo_ate, responsavel:mov.movimentador } : null,
      alertas: P.alertas.filter(a => a.item_id === i.id && !a.resolvido_em).length }; };
  const evento = (id, texto) => P.eventos.push({ item_id:id, texto, em:agora(), membro:nome(EU) });
  const familia = t => t === 'custodia' ? 'custodia' : 'comum', daTipo = t => t === 'comodato' ? 'custodia' : 'comum';
  const verificar = (cod, tipo) => { const c = normalizar(cod); const e = P.etiquetas.find(x => x.codigo === c || x.codigo === String(cod).toUpperCase());
    if (!e) return { status: c ? 'nao_encontrado' : 'invalido' };
    if (e.estado !== 'estoque') return { status:'em_uso', codigo:e.codigo };
    if (tipo && familia(e.tipo) !== daTipo(tipo)) return { status:'cor_errada', codigo:e.codigo, tipo:e.tipo, tamanho:e.tamanho };
    return { status:'ok', codigo:e.codigo, tipo:e.tipo, tamanho:e.tamanho }; };
  const prender = (i, cod, estado) => { const v = verificar(cod, i.tipo); if (v.status !== 'ok') return 'etiqueta_' + v.status;
    Object.assign(P.etiquetas.find(e => e.codigo === v.codigo), { estado, item_id:i.id }); evento(i.id, `Etiqueta ${v.codigo} vinculada`); return 'ok'; };

  const H = {
    patrimonio_listar: () => ({ status:'ok', gestor:true, eu:EU, membros, alertas:P.alertas.filter(a => !a.resolvido_em).length,
      itens:P.itens.filter(i => i.estado !== 'recusado').map(json) }),
    patrimonio_item_historico: a => ({ status:'ok', eventos:P.eventos.filter(e => e.item_id === a.p_item).reverse(),
      etiquetas:P.etiquetas.filter(e => e.item_id === a.p_item), alertas:[] }),
    patrimonio_etiqueta_verificar: a => verificar(a.p_codigo, a.p_tipo),
    patrimonio_item_salvar: ({ p }) => {
      if (!p.foto_path) return { status:'sem_foto' };
      if (p.tipo === 'pessoal' && !p.responsavel_registro && !p.responsavel_externo) return { status:'sem_proprietario' };
      if (p.etiqueta_codigo){ const v = verificar(p.etiqueta_codigo, p.tipo); if (v.status !== 'ok') return { status:'etiqueta_' + v.status }; }
      const pr = P.itens.find(x => x.id === p.principal_id);
      const i = item({ ...p, responsavel_registro: p.responsavel_registro ? Number(p.responsavel_registro) : null, sme_registro: p.sme_registro ? Number(p.sme_registro) : null,
        origem: p.tipo === 'equipe' ? p.origem || null : null, local: pr ? pr.local : p.local, principal_id: pr ? pr.id : null,
        estado: p.tipo === 'equipe' ? 'pendente' : 'ativo', criado_por:EU, criado_em:agora() });
      delete i.etiqueta_codigo;
      evento(i.id, p.tipo === 'equipe' ? 'Cadastro enviado para aprovação' : 'Item registrado');
      if (p.etiqueta_codigo) prender(i, p.etiqueta_codigo, p.tipo === 'equipe' ? 'reservada' : 'ativa');
      return { status:'ok', id:i.id, aprovacao:p.tipo === 'equipe', codigo:etq(i)?.codigo || null };
    },
    patrimonio_item_editar: ({ p_id, p }) => { const i = P.itens.find(x => x.id === p_id); Object.assign(i, { descricao:p.descricao, local:p.local, observacoes:p.observacoes });
      P.itens.filter(a => a.principal_id === i.id).forEach(a => a.local = i.local); evento(i.id, 'Dados do item atualizados'); return { status:'ok' }; },
    patrimonio_etiqueta_vincular: ({ p_item, p_codigo }) => { const i = P.itens.find(x => x.id === p_item); if (etq(i)) return { status:'ja_tem_etiqueta' };
      const s = prender(i, p_codigo, i.estado === 'pendente' ? 'reservada' : 'ativa'); return s === 'ok' ? { status:'ok', codigo:etq(i).codigo } : { status:s }; },
    patrimonio_etiqueta_substituir: ({ p_item, p_codigo }) => { const i = P.itens.find(x => x.id === p_item), old = etq(i);
      const v = verificar(p_codigo, i.tipo); if (v.status !== 'ok') return { status:'etiqueta_' + v.status };
      old.estado = 'substituida'; prender(i, p_codigo, 'ativa'); P.alertas.filter(a => a.item_id === i.id && a.tipo === 'comprometida').forEach(a => a.resolvido_em = agora());
      return { status:'ok', codigo:etq(i).codigo }; },
    patrimonio_decidir: ({ p_id, p_aprovar, p_motivo, p_etiqueta }) => { const i = P.itens.find(x => x.id === p_id);
      if (!p_aprovar && !p_motivo) return { status:'sem_motivo' };
      if (p_aprovar && p_etiqueta && !etq(i)){ const s = prender(i, p_etiqueta, 'reservada'); if (s !== 'ok') return { status:s }; }
      const e = etq(i); if (e) { if (p_aprovar) e.estado = 'ativa'; else Object.assign(e, { estado:'estoque', item_id:null }); }
      i.estado = p_aprovar ? 'ativo' : 'recusado'; return { status:'ok', sem_etiqueta: p_aprovar && !etq(i) }; },
    patrimonio_relacionar: ({ p_principal, p_acessorio }) => { const a = P.itens.find(x => x.id === p_acessorio), p = P.itens.find(x => x.id === p_principal);
      if (a.tipo !== p.tipo) return { status:'conjunto_tipos' }; Object.assign(a, { principal_id:p.id, local:p.local }); return { status:'ok' }; },
    patrimonio_desrelacionar: ({ p_acessorio }) => { P.itens.find(x => x.id === p_acessorio).principal_id = null; return { status:'ok' }; },
    patrimonio_estado_definir: ({ p_item, p_estado, p_motivo }) => { if (!p_motivo) return { status:'sem_motivo' }; P.itens.find(x => x.id === p_item).estado = p_estado; return { status:'ok' }; },
    patrimonio_responsavel_atribuir: a => { Object.assign(P.itens.find(x => x.id === a.p_item), { responsavel_registro:a.p_registro, responsavel_externo:a.p_externo || null }); return { status:'ok' }; },
    patrimonio_etiquetas_gerar: ({ p_tipo, p_tamanho, p_quantidade }) => { const l = lote(p_tipo, p_tamanho, p_quantidade);
      return { status:'ok', lote:l.id, numero:l.numero, etiquetas:P.etiquetas.filter(e => e.lote_id === l.id) }; },
    patrimonio_lotes_listar: () => ({ status:'ok', lotes:[...P.lotes].reverse().map(l => ({ ...l, criado_por:nome(l.criado_por),
        estoque:P.etiquetas.filter(e => e.lote_id === l.id && e.estado === 'estoque').length,
        codigos:P.etiquetas.filter(e => e.lote_id === l.id).map(e => e.codigo).sort(),
        codigos_estoque:P.etiquetas.filter(e => e.lote_id === l.id && e.estado === 'estoque').map(e => e.codigo).sort() })),
      estoque:['comum', 'custodia'].flatMap(t => ['grande', 'pequena'].map(z => ({ tipo:t, tamanho:z, n:P.etiquetas.filter(e => e.estado === 'estoque' && familia(e.tipo) === t && e.tamanho === z).length }))) }),
    patrimonio_lote_baixado: ({ p_lote }) => { P.lotes.find(l => l.id === p_lote).baixado_em = agora(); return { status:'ok' }; },
    patrimonio_movimentacao_pedir: ({ p }) => { const i = P.itens.find(x => x.id === p.item_id);
      if (i.tipo === 'pessoal') return { status:'pessoal' }; if (i.principal_id) return { status:'acessorio' };
      const m = { id:uid('60000000'), item_id:i.id, itens:[i.id, ...P.itens.filter(a => a.principal_id === i.id).map(a => a.id)], solicitante:EU, local_origem:i.local,
        local_destino:p.local_destino, responsavel_mov_registro: p.responsavel_registro ? Number(p.responsavel_registro) : null,
        movimentador: nome(p.responsavel_registro) || p.responsavel_externo, prazo_ate:p.prazo_ate, motivo:p.motivo || null, estado:'pendente', criada_em:agora(),
        aprovada_responsavel_em: i.responsavel_registro === EU || !i.responsavel_registro ? agora() : null, aprovada_coordenacao_em:null, extensao_solicitada:null };
      P.movs.push(m); return { status:'ok', id:m.id }; },
    patrimonio_movimentacao_decidir: ({ p_id, p_aprovar }) => { const m = P.movs.find(x => x.id === p_id);
      if (!p_aprovar){ m.estado = 'recusada'; return { status:'ok', etapa:'coordenacao' }; }
      if (m.estado === 'aprovada' && m.extensao_solicitada){ m.prazo_ate = m.extensao_solicitada; m.extensao_solicitada = null; return { status:'ok', etapa:'prorrogacao_coordenacao' }; }
      m.aprovada_responsavel_em ||= agora(); m.aprovada_coordenacao_em = agora(); m.estado = 'aprovada';
      P.itens.filter(i => m.itens.includes(i.id)).forEach(i => i.local = m.local_destino); return { status:'ok', etapa:'coordenacao' }; },
    patrimonio_movimentacao_concluir: ({ p_id, p_local }) => { const m = P.movs.find(x => x.id === p_id); m.estado = 'concluida';
      P.itens.filter(i => m.itens.includes(i.id)).forEach(i => i.local = p_local || m.local_origem); return { status:'ok' }; },
    patrimonio_movimentacao_prorrogar: ({ p_id, p_novo_prazo }) => { const m = P.movs.find(x => x.id === p_id); if (!p_novo_prazo || p_novo_prazo <= m.prazo_ate) return { status:'prazo_invalido' };
      m.extensao_solicitada = p_novo_prazo; return { status:'ok' }; },
    patrimonio_movimentacao_cancelar: ({ p_id }) => { P.movs.find(x => x.id === p_id).estado = 'cancelada'; return { status:'ok' }; },
    patrimonio_movimentacoes_listar: () => ({ status:'ok', itens:P.movs.map(m => { const i = P.itens.find(x => x.id === m.item_id);
      return { ...m, item:{ id:i.id, descricao:i.descricao, codigo:etq(i)?.codigo, responsavel_registro:i.responsavel_registro }, n_itens:m.itens.length,
        solicitante_nome:nome(m.solicitante), posso_decidir: m.estado === 'pendente' || !!m.extensao_solicitada, posso_concluir: m.estado === 'aprovada' }; }) }),
    patrimonio_movimentacao_manifesto: ({ p_id }) => { const m = P.movs.find(x => x.id === p_id); if (!m) return { status:'nao_encontrado' };
      const i = P.itens.find(x => x.id === m.item_id);
      return { status:'ok', mov:{ mov_id:m.id, numero:P.movs.indexOf(m) + 1, estado:m.estado, criada_em:m.criada_em, codigo:etq(i)?.codigo, descricao:i.descricao, tipo_bem:i.tipo,
        origem:m.local_origem, destino:m.local_destino, prazo:m.prazo_ate, motivo:m.motivo, solicitante:nome(m.solicitante), responsavel_item:nome(i.responsavel_registro),
        responsavel_mov:m.movimentador, aprovada_responsavel_em:m.aprovada_responsavel_em, aprovada_responsavel_por:nome(i.responsavel_registro),
        aprovada_coordenacao_em:m.aprovada_coordenacao_em, aprovada_coordenacao_por:m.aprovada_coordenacao_em ? nome(EU) : null,
        itens:m.itens.map(id => { const x = P.itens.find(y => y.id === id); return { codigo:etq(x)?.codigo, descricao:x.descricao, tipo_bem:x.tipo, acessorio:id !== m.item_id }; }) } }; },
    patrimonio_campanhas_listar: () => ({ status:'ok', gestor:true, campanhas:P.campanhas.map(c => ({ ...c, itens:P.itens.filter(i => ['equipe', 'comodato'].includes(i.tipo) && ['ativo', 'perdido'].includes(i.estado))
      .map(i => { const r = P.respostas.find(x => x.campanha_id === c.id && x.item_id === i.id); return { id:i.id, descricao:i.descricao, codigo:etq(i)?.codigo, local:i.local, tipo:i.tipo,
        estado:i.estado, principal_id:i.principal_id, resposta:r?.resposta || null, respondida_em:r?.em || null, quem:r ? nome(EU) : null }; }) })) }),
    patrimonio_inventario_responder: ({ p_campanha, p_item, p_resposta }) => { const c = P.campanhas.find(x => x.id === p_campanha); if (c.estado !== 'aberta') return { status:'campanha_encerrada' };
      P.respostas = P.respostas.filter(r => !(r.campanha_id === p_campanha && r.item_id === p_item)); P.respostas.push({ campanha_id:p_campanha, item_id:p_item, resposta:p_resposta, em:agora() });
      return { status:'ok', descricao:P.itens.find(x => x.id === p_item).descricao }; },
    patrimonio_inventario_conferir: ({ p_campanha, p_codigo }) => { const e = P.etiquetas.find(x => x.codigo === (normalizar(p_codigo) || p_codigo));
      if (!e) return { status: normalizar(p_codigo) ? 'nao_encontrado' : 'invalido' }; if (e.estado !== 'ativa') return { status:'etiqueta_' + e.estado };
      return { ...H.patrimonio_inventario_responder({ p_campanha, p_item:e.item_id, p_resposta:'presente' }), codigo:e.codigo, id:e.item_id }; },
    patrimonio_campanha_criar: ({ p_titulo, p_termina }) => { if (!p_termina) return { status:'invalido' };
      P.campanhas.unshift({ id:uid('40000000'), titulo:p_titulo, termina_em:p_termina, estado:'aberta', criada_em:agora() }); return { status:'ok' }; },
    patrimonio_campanha_encerrar: ({ p_campanha }) => { Object.assign(P.campanhas.find(x => x.id === p_campanha), { estado:'encerrada', encerrada_em:agora() }); return { status:'ok' }; },
    patrimonio_alertas_listar: () => ({ status:'ok', alertas:P.alertas.filter(a => !a.resolvido_em).map(a => { const e = P.etiquetas.find(x => x.id === a.etiqueta_id), i = P.itens.find(x => x.id === a.item_id);
      return { ...a, codigo:e.codigo, descricao:i?.descricao, item_estado:i?.estado }; }) }),
    patrimonio_alerta_resolver: ({ p_id }) => { P.alertas.find(a => a.id === p_id).resolvido_em = agora(); return { status:'ok' }; },
    patrimonio_responsaveis_membro: ({ p_registro }) => ({ status:'ok',
      itens:P.itens.filter(i => i.responsavel_registro === p_registro && i.tipo !== 'pessoal' && ['ativo', 'perdido', 'pendente'].includes(i.estado))
        .map(i => ({ id:i.id, codigo:etq(i)?.codigo, descricao:i.descricao, tipo:i.tipo, local:i.local, acessorios:P.itens.filter(a => a.principal_id === i.id).length })),
      pessoais:P.itens.filter(i => i.responsavel_registro === p_registro && i.tipo === 'pessoal').map(i => ({ id:i.id, codigo:etq(i)?.codigo, descricao:i.descricao, local:i.local })) }),
    patrimonio_desligamento_transferir: ({ p_transferencias }) => { p_transferencias.forEach(t => Object.assign(P.itens.find(i => i.id === t.item_id),
      { responsavel_registro:t.responsavel_registro, responsavel_externo:t.responsavel_externo })); return { status:'ok', itens:p_transferencias.length }; }
  };

  const base = window.supabase.createClient;
  window.supabase.createClient = (...a) => {
    const c = base(...a), rpc = c.rpc, storage = c.storage.from;
    c.rpc = async (nome, args) => {
      if (H[nome]){ (window.__rpcs ||= []).push({ nome, p:args }); return { data:JSON.parse(JSON.stringify(H[nome](args || {}))), error:null }; }
      return rpc(nome, args);
    };
    c.storage.from = b => ({ ...storage(b), getPublicUrl: caminho => ({ data:{ publicUrl:'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><rect width="120" height="90" fill="#5a6b7a"/><circle cx="60" cy="45" r="22" fill="#cfd8dc"/></svg>') } }) });
    return c;
  };
})();
