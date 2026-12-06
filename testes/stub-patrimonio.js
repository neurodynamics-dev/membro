/* O patrimônio (2.34.0) no Supabase falso.
   Vem DEPOIS do stub-supabase.js (o teste concatena os dois): guarda os
   itens, as etiquetas, os lotes, as movimentações e as campanhas em
   window.__pat e responde às funções patrimonio_* com as regras do banco
   que as telas mostram (o código com dígito, a família da etiqueta, o
   conjunto, as duas aprovações). As regras completas, com os casos de
   borda, são testadas no banco: db/testes/2.33.0_patrimonio.sql e
   db/testes/2.34.0_patrimonio.sql.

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

  /* com window.__teste.membro, a pessoa não é da coordenação */
  const GESTOR = !(window.__teste || {}).membro;
  const P = window.__pat = { itens:[], etiquetas:[], lotes:[], movs:[], campanhas:[], conferencias:[], alertas:[], eventos:[], emitidos:[],
    salas:[{ letra:'A', nome:'Sala de eletrônica' }, { letra:'B', nome:'Oficina' }],
    locais:[{ letra:'A', movel:1, parte:0, descricao:'Gaveta 1' }, { letra:'A', movel:1, parte:1, descricao:'Gaveta 2' }, { letra:'A', movel:2, parte:0, descricao:'Prateleira de cima' },
      { letra:'B', movel:1, parte:0, descricao:'Caixa de ferramentas' }] };
  const lote = (tipo, tamanho, n) => { const l = { id:uid('10000000'), numero:P.lotes.length + 1, tipo, tamanho, quantidade:n, criado_por:EU, criado_em:agora(), baixado_em:null };
    P.lotes.push(l); for (let i = 0; i < n; i++) P.etiquetas.push({ id:uid('20000000'), codigo:sorteia(), tipo, tamanho, estado:'estoque', item_id:null, lote_id:l.id }); return l; };
  lote('comum', 'grande', 6); lote('custodia', 'grande', 3); lote('comum', 'pequena', 3);
  const livre = tipo => P.etiquetas.find(e => e.estado === 'estoque' && e.tipo === tipo);
  const item = (x) => { const i = { id:uid('30000000'), tipo:'equipe', descricao:'', foto_path:'u1/foto.jpg', danos:false, danos_descricao:null, local:null, origem:null,
      responsavel_registro:null, responsavel_externo:null, responsavel_email:null, responsavel_telefone:null, sme_registro:null, sme_externo:null,
      organizacao_proprietaria:null, numero_patrimonio:null, instrucoes_guarda:null, retorno_em:null, observacoes:null, estado:'ativo',
      criado_por:11, criado_em:'2026-11-20T10:00:00Z', principal_id:null, numero:P.itens.length + 1, calibracao_validade:null, ...x }; P.itens.push(i); return i; };
  const prende = (i, estado = 'ativa', parte = null) => { const e = livre(i.tipo === 'comodato' ? 'custodia' : 'comum'); Object.assign(e, { estado, item_id:i.id, parte, vinculada_em:agora() }); return e; };
  const osc = item({ descricao:'Osciloscópio digital', local:'Bancada 2', origem:'Projeto NEBULA', responsavel_registro:11, sme_registro:23 }); prende(osc);
  const ponta = item({ descricao:'Ponteira 10x', local:'Bancada 2', principal_id:osc.id, responsavel_registro:11 }); prende(ponta);
  const emg = item({ tipo:'comodato', descricao:'Eletromiógrafo', local:'Sala 3', responsavel_registro:4, organizacao_proprietaria:'UFMG, Departamento de Física',
    numero_patrimonio:'UFMG-99812', instrucoes_guarda:'Manter na maleta.', retorno_em:'2027-03-01' }); prende(emg);
  item({ descricao:'Fonte de bancada', local:'Bancada 1', estado:'pendente', criado_por:11, origem:'Doação' });
  const note = item({ tipo:'pessoal', descricao:'Notebook do Bruno', local:'A11, mochila preta', responsavel_registro:11, criado_por:11 });
  const estacao = item({ descricao:'Estação de EEG', local:'Sala 2', responsavel_registro:4 }); prende(estacao, 'ativa', 'Computador'); prende(estacao, 'ativa', 'Amplificador');
  const REF = { latitude:-19.870585008331524, longitude:-43.96169940068524, raio_m:150, precisao_max_m:200 };
  const camp = { id:uid('40000000'), titulo:'Inventário 2026', termina_em:'2099-12-31', instrucoes:'Confira o número de série.', estado:'aberta', criada_em:agora(), encerrada_em:null };
  P.campanhas.push(camp);
  P.conferencias.push({ campanha_id:camp.id, item_id:emg.id, designado:4 }, { campanha_id:camp.id, item_id:osc.id, designado:4 }, { campanha_id:camp.id, item_id:estacao.id, designado:11 });
  P.alertas.push({ id:uid('50000000'), etiqueta_id:P.etiquetas.find(e => e.item_id === emg.id).id, item_id:emg.id, tipo:'comprometida', relato:'O QR está riscado.', contato:'visitante@exemplo.org', criado_em:agora(), resolvido_em:null });

  const ids = i => P.etiquetas.filter(e => e.item_id === i.id && ['ativa', 'reservada'].includes(e.estado));
  const etq = i => ids(i)[0];
  const reg = i => `PAT-${String(i.numero).padStart(4, '0')}`;
  const json = i => { const e = etq(i), p = P.itens.find(x => x.id === i.principal_id);
    const mov = P.movs.find(m => ['pendente', 'aprovada'].includes(m.estado) && m.itens.includes(i.id));
    return { ...i, registro:reg(i), codigo:e?.codigo || null, etiqueta_tipo:e?.tipo || null, etiqueta_tamanho:e?.tamanho || null, etiqueta_estado:e?.estado || null,
      ids:ids(i).map(x => ({ codigo:x.codigo, parte:x.parte || null, estado:x.estado, tamanho:x.tamanho, tipo:x.tipo })),
      responsavel_nome:nome(i.responsavel_registro), sme_nome:nome(i.sme_registro), criado_por_nome:nome(i.criado_por),
      principal: p ? { id:p.id, descricao:p.descricao, registro:reg(p), codigo:etq(p)?.codigo || null } : null,
      acessorios: P.itens.filter(a => a.principal_id === i.id && !['recusado', 'baixado'].includes(a.estado)).map(a => ({ id:a.id, descricao:a.descricao, estado:a.estado, registro:reg(a), codigo:etq(a)?.codigo || null })),
      movimentacao: mov ? { id:mov.id, numero:mov.numero, estado:mov.estado, local_destino:mov.local_destino, prazo_ate:mov.prazo_ate, saida_em:mov.saida_em, manifesto:mov.manifesto_codigo, responsavel:mov.movimentador } : null,
      alertas: P.alertas.filter(a => a.item_id === i.id && !a.resolvido_em).length }; };
  const evento = (id, texto, tipo = 'edicao', publico = true) => P.eventos.push({ item_id:id, tipo, texto, publico, em:agora(), membro:nome(EU) });
  const familia = t => t === 'custodia' ? 'custodia' : 'comum', daTipo = t => t === 'comodato' ? 'custodia' : 'comum';
  const verificar = (cod, tipo) => { const c = normalizar(cod); const e = P.etiquetas.find(x => x.codigo === c || x.codigo === String(cod).toUpperCase());
    if (!e) return { status: c ? 'nao_encontrado' : 'invalido' };
    if (e.estado !== 'estoque') return { status:'em_uso', codigo:e.codigo };
    if (tipo && familia(e.tipo) !== daTipo(tipo)) return { status:'cor_errada', codigo:e.codigo, tipo:e.tipo, tamanho:e.tamanho };
    return { status:'ok', codigo:e.codigo, tipo:e.tipo, tamanho:e.tamanho }; };
  const prender = (i, cod, estado, parte = null) => { const v = verificar(cod, i.tipo); if (v.status !== 'ok') return 'etiqueta_' + v.status;
    Object.assign(P.etiquetas.find(e => e.codigo === v.codigo), { estado, item_id:i.id, parte, vinculada_em:agora() }); evento(i.id, `ID ${v.codigo} agregado`, 'id'); return 'ok'; };
  const conf = c => P.conferencias.filter(x => x.campanha_id === c.id);
  /* o manifesto emitido em doc_emitidos */
  const emitir = m => { const d = { codigo:`7K2M-9QX4-${String(P.emitidos.length + 1).padStart(4, '0')}`.replace(/0/g, 'A'), tipo:'manifesto', documento:`NRO-DIR-012-${m.numero}`,
      revisao:'0', titulo:'Manifesto de movimentação de patrimônio', emissor:'Diretoria', controle:'A1B2C3D4', emitido_em:agora(), url_validacao:'https://auth.neurodynamics.dev' };
    P.emitidos.push(d); return d.codigo; };

  const H = {
    patrimonio_locais_listar: () => ({ status:'ok', gestor:GESTOR, salas:P.salas.map(x => ({ ...x, locais:P.locais.filter(l => l.letra === x.letra)
      .sort((a, b) => a.movel - b.movel || a.parte - b.parte).map(l => { const codigo = l.letra + l.movel + l.parte;
        return { ...l, codigo, bens:P.itens.filter(i => new RegExp(`^${codigo}([^0-9A-Z]|$)`, 'i').test((i.local || '').trim())).length }; }) })) }),
    patrimonio_sala_salvar: ({ p_letra, p_nome }) => { const l = String(p_letra || '').toUpperCase(); if (!/^[A-Z]$/.test(l)) return { status:'letra_invalida' };
      const x = P.salas.find(y => y.letra === l); if (x) x.nome = p_nome; else P.salas.push({ letra:l, nome:p_nome }); P.salas.sort((a, b) => a.letra < b.letra ? -1 : 1); return { status:'ok', letra:l }; },
    patrimonio_local_salvar: ({ p }) => { if (!String(p.descricao || '').trim()) return { status:'sem_descricao' };
      const x = P.locais.find(l => l.letra === p.letra && l.movel === p.movel && l.parte === p.parte);
      if (x) x.descricao = p.descricao; else P.locais.push({ letra:p.letra, movel:p.movel, parte:p.parte, descricao:p.descricao });
      return { status:'ok', codigo:p.letra + p.movel + p.parte }; },
    patrimonio_local_remover: ({ p_codigo }) => { P.locais = P.locais.filter(l => l.letra + l.movel + l.parte !== p_codigo); return { status:'ok' }; },
    patrimonio_listar: () => ({ status:'ok', gestor:GESTOR, eu:EU, membros, alertas:P.alertas.filter(a => !a.resolvido_em).length,
      conferencias:P.conferencias.filter(x => x.designado === EU && !x.situacao && P.campanhas.find(c => c.id === x.campanha_id).estado === 'aberta').length,
      itens:P.itens.filter(i => i.estado !== 'recusado').map(json) }),
    patrimonio_item_historico: a => ({ status:'ok', eventos:P.eventos.filter(e => e.item_id === a.p_item).reverse(),
      ids:P.etiquetas.filter(e => e.item_id === a.p_item), alertas:[] }),
    patrimonio_id_agregar: ({ p_item, p_codigo, p_parte }) => { const i = P.itens.find(x => x.id === p_item); if (ids(i).length && !p_parte) return { status:'sem_parte' };
      const s = prender(i, p_codigo, i.estado === 'pendente' ? 'reservada' : 'ativa', p_parte || null); return s === 'ok' ? { status:'ok', codigo:normalizar(p_codigo) } : { status:s }; },
    patrimonio_id_parte: ({ p_item, p_codigo, p_parte }) => { const e = P.etiquetas.find(x => x.codigo === p_codigo && x.item_id === p_item); if (!e) return { status:'id_de_outro_bem' };
      e.parte = p_parte || null; return { status:'ok' }; },
    patrimonio_id_substituir: ({ p_item, p_antigo, p_codigo, p_motivo }) => { const i = P.itens.find(x => x.id === p_item), old = P.etiquetas.find(e => e.codigo === p_antigo && e.item_id === p_item);
      if (!old) return { status:'id_de_outro_bem' }; const v = verificar(p_codigo, i.tipo); if (v.status !== 'ok') return { status:'etiqueta_' + v.status };
      old.estado = 'substituida'; Object.assign(P.etiquetas.find(e => e.codigo === v.codigo), { estado:'ativa', item_id:i.id, parte:old.parte, vinculada_em:old.vinculada_em });
      P.alertas.filter(a => a.item_id === i.id && a.tipo === 'comprometida').forEach(a => a.resolvido_em = agora());
      evento(i.id, `ID ${old.codigo} substituído por ${v.codigo}: ${p_motivo || ''}`, 'id'); return { status:'ok', codigo:v.codigo }; },
    patrimonio_id_retirar: ({ p_item, p_codigo, p_motivo }) => { if (!p_motivo) return { status:'sem_motivo' }; const e = P.etiquetas.find(x => x.codigo === p_codigo && x.item_id === p_item);
      if (!e) return { status:'id_de_outro_bem' }; e.estado = 'retirada'; evento(p_item, `ID ${p_codigo} retirado: ${p_motivo}`, 'id'); return { status:'ok' }; },
    patrimonio_registrar: ({ p_item, p_tipo, p }) => { const i = P.itens.find(x => x.id === p_item);
      if (p_tipo === 'comentario'){ if (!p.texto) return { status:'sem_texto' }; evento(p_item, p.texto, 'comentario', p.publico !== false); return { status:'ok' }; }
      if (p_tipo === 'dano'){ Object.assign(i, { danos:true, danos_descricao:p.descricao }); evento(p_item, 'Dano registrado: ' + p.descricao, 'dano'); return { status:'ok' }; }
      if (p_tipo === 'manutencao'){ if (p.reparou_danos) Object.assign(i, { danos:false, danos_descricao:null }); if (p.concluida && i.estado === 'manutencao') i.estado = 'ativo';
        evento(p_item, `Manutenção${p.executor ? ' por ' + p.executor : ''}: ${p.descricao}`, 'manutencao'); return { status:'ok' }; }
      if (p_tipo === 'calibracao'){ i.calibracao_validade = p.validade || null; evento(p_item, `Calibração${p.certificado ? ', certificado ' + p.certificado : ''}`, 'calibracao'); return { status:'ok' }; }
      return { status:'invalido' }; },
    patrimonio_incorporar: ({ p_item, p_motivo }) => { if (!p_motivo) return { status:'sem_motivo' }; const i = P.itens.find(x => x.id === p_item); i.tipo = 'equipe';
      evento(p_item, 'Posse transferida: ' + p_motivo, 'posse'); return { status:'ok', trocar_ids:ids(i).map(e => ({ item_id:i.id, codigo:e.codigo, parte:e.parte })) }; },
    patrimonio_etiqueta_verificar: a => verificar(a.p_codigo, a.p_tipo),
    patrimonio_item_salvar: ({ p }) => {
      if (!p.foto_path) return { status:'sem_foto' };
      if (p.tipo === 'pessoal' && !p.responsavel_registro && !p.responsavel_externo) return { status:'sem_proprietario' };
      if (p.etiqueta_codigo){ const v = verificar(p.etiqueta_codigo, p.tipo); if (v.status !== 'ok') return { status:'etiqueta_' + v.status }; }
      const pr = P.itens.find(x => x.id === p.principal_id);
      const i = item({ ...p, responsavel_registro: p.responsavel_registro ? Number(p.responsavel_registro) : null, sme_registro: p.sme_registro ? Number(p.sme_registro) : null,
        origem: p.tipo === 'equipe' ? p.origem || null : null, local: pr ? pr.local : p.local, principal_id: pr ? pr.id : null,
        estado: p.tipo === 'equipe' && !GESTOR ? 'pendente' : 'ativo', criado_por:EU, criado_em:agora() });
      delete i.etiqueta_codigo;
      const direto = p.tipo === 'equipe' && GESTOR;
      evento(i.id, direto ? 'Bem cadastrado pela coordenação (NRO_COORD_OFFICE), sem aprovação separada' : p.tipo === 'equipe' ? 'Cadastro enviado para aprovação' : 'Bem registrado', 'cadastro');
      if (p.etiqueta_codigo) prender(i, p.etiqueta_codigo, i.estado === 'pendente' ? 'reservada' : 'ativa');
      return { status:'ok', id:i.id, aprovacao:i.estado === 'pendente', direto, codigo:etq(i)?.codigo || null };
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
    patrimonio_estado_definir: ({ p_item, p_estado, p_motivo, p_forma }) => { if (!p_motivo) return { status:'sem_motivo' }; if (p_estado === 'baixado' && !p_forma) return { status:'sem_forma' };
      Object.assign(P.itens.find(x => x.id === p_item), { estado:p_estado, desfazimento_forma:p_forma || null, desfazimento_motivo:p_estado === 'baixado' ? p_motivo : null, desfeito_em:p_estado === 'baixado' ? agora() : null });
      evento(p_item, `${p_estado}: ${p_motivo}`, p_estado === 'baixado' ? 'desfazimento' : 'estado'); return { status:'ok' }; },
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
      const m = { id:uid('60000000'), numero:P.movs.length + 1, saida_em:null, manifesto_codigo:null, item_id:i.id, itens:[i.id, ...P.itens.filter(a => a.principal_id === i.id).map(a => a.id)], solicitante:EU, local_origem:i.local,
        local_destino:p.local_destino, responsavel_mov_registro: p.responsavel_registro ? Number(p.responsavel_registro) : null,
        movimentador: nome(p.responsavel_registro) || p.responsavel_externo, prazo_ate:p.prazo_ate, motivo:p.motivo || null, estado:'pendente', criada_em:agora(),
        aprovada_responsavel_em: i.responsavel_registro === EU || !i.responsavel_registro ? agora() : null, aprovada_coordenacao_em:null, extensao_solicitada:null };
      P.movs.push(m); return { status:'ok', id:m.id }; },
    patrimonio_movimentacao_decidir: ({ p_id, p_aprovar }) => { const m = P.movs.find(x => x.id === p_id);
      if (!p_aprovar){ m.estado = 'recusada'; return { status:'ok', etapa:'coordenacao' }; }
      if (m.estado === 'aprovada' && m.extensao_solicitada){ m.prazo_ate = m.extensao_solicitada; m.extensao_solicitada = null; m.manifesto_codigo = emitir(m); return { status:'ok', etapa:'prorrogacao_coordenacao' }; }
      m.aprovada_responsavel_em ||= agora(); m.aprovada_coordenacao_em = agora(); m.estado = 'aprovada'; m.manifesto_codigo = emitir(m);
      return { status:'ok', etapa:'coordenacao' }; },
    patrimonio_movimentacao_saida: ({ p_id }) => { const m = P.movs.find(x => x.id === p_id); if (m.saida_em) return { status:'ja_saiu' }; m.saida_em = agora();
      P.itens.filter(i => m.itens.includes(i.id)).forEach(i => i.local = m.local_destino); evento(m.item_id, 'Saída registrada para ' + m.local_destino, 'movimentacao'); return { status:'ok' }; },
    patrimonio_movimentacao_concluir: ({ p_id, p_local }) => { const m = P.movs.find(x => x.id === p_id); if (!m.saida_em) return { status:'sem_saida' }; m.estado = 'concluida'; m.retornada_em = agora();
      P.itens.filter(i => m.itens.includes(i.id)).forEach(i => i.local = p_local || m.local_origem); return { status:'ok' }; },
    patrimonio_movimentacao_prorrogar: ({ p_id, p_novo_prazo }) => { const m = P.movs.find(x => x.id === p_id); if (!p_novo_prazo || p_novo_prazo <= m.prazo_ate) return { status:'prazo_invalido' };
      m.extensao_solicitada = p_novo_prazo; return { status:'ok' }; },
    patrimonio_movimentacao_cancelar: ({ p_id }) => { P.movs.find(x => x.id === p_id).estado = 'cancelada'; return { status:'ok' }; },
    patrimonio_movimentacoes_listar: () => ({ status:'ok', itens:P.movs.map(m => { const i = P.itens.find(x => x.id === m.item_id);
      return { ...m, item:{ id:i.id, descricao:i.descricao, registro:reg(i), codigo:etq(i)?.codigo, responsavel_registro:i.responsavel_registro }, n_itens:m.itens.length,
        solicitante_nome:nome(m.solicitante), posso_decidir: m.estado === 'pendente' || !!m.extensao_solicitada, posso_mover: m.estado === 'aprovada',
        posso_cancelar: m.estado === 'pendente' || (m.estado === 'aprovada' && !m.saida_em) }; }) }),
    patrimonio_movimentacao_manifesto: ({ p_id }) => { const m = P.movs.find(x => x.id === p_id); if (!m) return { status:'nao_encontrado' };
      if (!['aprovada', 'concluida'].includes(m.estado) || !m.manifesto_codigo) return { status:'nao_aprovada' };
      const i = P.itens.find(x => x.id === m.item_id), d = P.emitidos.find(x => x.codigo === m.manifesto_codigo);
      return { status:'ok', autenticacao:d, situacao:{ estado:m.estado, saida_em:m.saida_em, retornada_em:m.retornada_em || null, vigente:true },
        registros:P.eventos.filter(e => e.item_id === m.item_id && e.tipo === 'movimentacao'),
        mov:{ mov_id:m.id, numero:m.numero, estado:m.estado, criada_em:m.criada_em, codigo:etq(i)?.codigo, registro:reg(i), descricao:i.descricao, tipo_bem:i.tipo,
        origem:m.local_origem, destino:m.local_destino, prazo:m.prazo_ate, motivo:m.motivo, solicitante:nome(m.solicitante), responsavel_item:nome(i.responsavel_registro),
        responsavel_mov:m.movimentador, aprovada_responsavel_em:m.aprovada_responsavel_em, aprovada_responsavel_por:nome(i.responsavel_registro),
        aprovada_coordenacao_em:m.aprovada_coordenacao_em, aprovada_coordenacao_por:m.aprovada_coordenacao_em ? nome(EU) : null,
        itens:m.itens.map(id => { const x = P.itens.find(y => y.id === id); return { codigo:ids(x).map(e => e.codigo + (e.parte ? ` (${e.parte})` : '')).join(', '), registro:reg(x),
          descricao:x.descricao, tipo_bem:x.tipo, organizacao:x.organizacao_proprietaria, numero_patrimonio:x.numero_patrimonio, acessorio:id !== m.item_id }; }) } }; },
    patrimonio_campanhas_listar: () => ({ status:'ok', gestor:true, eu:EU, campanhas:P.campanhas.map(c => { const cs = conf(c);
      return { ...c, total:cs.length, conferidos:cs.filter(x => x.situacao).length, nao_encontrados:cs.filter(x => x.situacao === 'nao_encontrado').length,
        meus_pendentes:cs.filter(x => x.designado === EU && !x.situacao).length, fora_labbio:cs.filter(x => x.modo === 'camera' && !x.no_labbio).length,
        membros:[...new Set(cs.map(x => x.designado))].map(r => ({ registro:r, nome:nome(r), lembretes:r === 11 ? 2 : 0, ultimo_lembrete_em:r === 11 ? agora() : null,
          total:cs.filter(x => x.designado === r).length, pendentes:cs.filter(x => x.designado === r && !x.situacao).length })),
        itens:cs.map(x => { const i = P.itens.find(y => y.id === x.item_id); return { id:i.id, descricao:i.descricao, registro:reg(i), codigo:etq(i)?.codigo, local:i.local, tipo:i.tipo,
          estado:i.estado, principal_id:i.principal_id, designado:x.designado, designado_nome:nome(x.designado), situacao:x.situacao || null, conservacao:x.conservacao || null,
          local_conferido:x.local_conferido || null, comentario:x.comentario || null, conferido_em:x.conferido_em || null, quem:x.situacao ? nome(EU) : null,
          modo:x.modo || 'manual', no_labbio:x.no_labbio ?? null, distancia_m:x.distancia_m ?? null, latitude:x.latitude ?? null, longitude:x.longitude ?? null }; }) }; }) }),
    patrimonio_conferencia_registrar: ({ p_campanha, p_item, p }) => { const c = P.campanhas.find(x => x.id === p_campanha); if (c.estado !== 'aberta') return { status:'campanha_encerrada' };
      const x = P.conferencias.find(y => y.campanha_id === p_campanha && y.item_id === p_item); if (!x) return { status:'fora_da_campanha' };
      if (!p.situacao) return { status:'sem_situacao' }; if (p.situacao !== 'nao_encontrado' && !p.conservacao) return { status:'sem_conservacao' };
      Object.assign(x, { situacao:p.situacao, conservacao:p.conservacao || null, local_conferido:p.local || null, comentario:p.comentario || null, conferido_em:agora(),
        modo:'manual', no_labbio:null, distancia_m:null, latitude:null, longitude:null });
      const i = P.itens.find(y => y.id === p_item); if (p.situacao === 'outro_local') i.local = p.local;
      evento(p_item, `Conferência de inventário (${c.titulo}): ${p.situacao}`, 'inventario'); return { status:'ok', descricao:i.descricao }; },
    patrimonio_conferencia_referencia: () => ({ status:'ok', configurado:true, ...REF }),
    /* a mesma decisão do banco: o ponto do LabBio, o raio e a saída registrada */
    patrimonio_conferencia_camera: (a) => { (P.leituras ||= []).push(a);
      const { p_campanha, p_codigo, p_lat, p_lon, p_precisao, p_conservacao } = a;
      const c = P.campanhas.find(x => x.id === p_campanha); if (c.estado !== 'aberta') return { status:'campanha_encerrada' };
      const e = P.etiquetas.find(x => x.codigo === normalizar(p_codigo)); if (!e) return { status: normalizar(p_codigo) ? 'id_desconhecido' : 'invalido' };
      if (e.estado !== 'ativa') return { status:'etiqueta_' + e.estado, codigo:e.codigo };
      const i = P.itens.find(y => y.id === e.item_id), base = { codigo:e.codigo, id:i.id, descricao:i.descricao, registro:reg(i) };
      const x = P.conferencias.find(y => y.campanha_id === p_campanha && y.item_id === i.id); if (!x) return { ...base, status:'fora_da_campanha' };
      if (x.designado !== EU && !GESTOR) return { ...base, status:'de_outra_pessoa', designado_nome:nome(x.designado) };
      if (x.situacao) return { ...base, status:'ja_conferido', situacao:x.situacao, conferido_em:x.conferido_em };
      if (!['bom', 'desgaste'].includes(p_conservacao)) return { ...base, status:'sem_conservacao' };
      if (p_lat == null) return { ...base, status:'sem_localizacao' };
      if (p_precisao > REF.precisao_max_m) return { ...base, status:'precisao_baixa', precisao_m:Math.round(p_precisao), precisao_max_m:REF.precisao_max_m };
      const rad = v => v * Math.PI / 180, h = Math.sin(rad(p_lat - REF.latitude) / 2) ** 2 + Math.cos(rad(REF.latitude)) * Math.cos(rad(p_lat)) * Math.sin(rad(p_lon - REF.longitude) / 2) ** 2;
      const dist = Math.round(2 * 6371000 * Math.asin(Math.sqrt(h))), dentro = dist - Math.min(p_precisao, 100) <= REF.raio_m;
      const saida = P.movs.some(m => m.estado === 'aprovada' && m.saida_em && m.itens.includes(i.id));
      const sit = dentro && !saida || !dentro && saida ? 'no_local' : 'outro_local';
      const local = sit === 'no_local' ? null : dentro ? 'LabBio' : `Fora do LabBio, a ${dist < 1000 ? dist + ' m' : (dist / 1000).toFixed(1).replace('.', ',') + ' km'}`;
      Object.assign(x, { situacao:sit, conservacao:p_conservacao, local_conferido:local || i.local, conferido_em:agora(), modo:'camera', no_labbio:dentro, distancia_m:dist,
        latitude:dentro ? null : p_lat, longitude:dentro ? null : p_lon });
      evento(i.id, `Conferência de inventário (${c.titulo}): lido pela câmera`, 'inventario');
      return { ...base, status:'ok', situacao:sit, local, no_labbio:dentro, em_saida:saida, distancia_m:dist, conservacao:p_conservacao, aviso:!dentro && !saida }; },
    patrimonio_inventario_conferir: ({ p_campanha, p_codigo }) => { const e = P.etiquetas.find(x => x.codigo === (normalizar(p_codigo) || p_codigo));
      if (!e) return { status: normalizar(p_codigo) ? 'nao_encontrado' : 'invalido' }; if (e.estado !== 'ativa') return { status:'etiqueta_' + e.estado };
      if (!P.conferencias.some(x => x.campanha_id === p_campanha && x.item_id === e.item_id)) return { status:'fora_da_campanha' };
      return { status:'ok', codigo:e.codigo, id:e.item_id }; },
    patrimonio_campanha_criar: ({ p }) => { if (!p.termina_em) return { status:'invalido' }; if (!p.itens?.length) return { status:'sem_itens' };
      const c = { id:uid('40000000'), titulo:p.titulo, termina_em:p.termina_em, instrucoes:p.instrucoes, estado:'aberta', criada_em:agora() }; P.campanhas.unshift(c);
      p.itens.forEach(x => P.conferencias.push({ campanha_id:c.id, item_id:x.item_id, designado:x.designado })); return { status:'ok', id:c.id, itens:p.itens.length }; },
    patrimonio_campanha_designar: ({ p_campanha, p_itens }) => { p_itens.forEach(x => { const y = P.conferencias.find(z => z.campanha_id === p_campanha && z.item_id === x.item_id);
      if (y) y.designado = x.designado; else P.conferencias.push({ campanha_id:p_campanha, item_id:x.item_id, designado:x.designado }); }); return { status:'ok' }; },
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
