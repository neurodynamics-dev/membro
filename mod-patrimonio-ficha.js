/* ============================================================
   PATRIMÔNIO · A FICHA DE UM BEM
   Primeiro o que se quer saber na frente dele: com quem está, onde está e
   o que está acontecendo. Depois os dados, o conjunto, os IDs e o
   histórico. Usa de mod-patrimonio.js: pat, patRpc, patModal, patAcao.
   ============================================================ */
/* o que esta pessoa pode fazer com o bem; o banco confere de novo */
function patPode(i){
  const editar = patPodeEditar(i), vivo = !['recusado', 'baixado'].includes(i.estado), cuida = pat.gestor || (i.tipo === 'pessoal' && editar);
  return { editar, vivo, cuida, decidir:pat.gestor && i.estado === 'pendente' && i.criado_por !== pat.eu,
    mover:i.estado === 'ativo' && i.tipo !== 'pessoal' && !i.principal_id && !i.movimentacao,
    registrar:vivo && i.estado !== 'pendente', tecnico:editar || Number(i.responsavel_registro) === Number(pat.eu) };
}
function patMenuItens(id){
  const i = pat.itens.find(x => x.id === id), p = patPode(i), est = (texto, icone, e, perigo) => ({ texto, icone, perigo, fazer:() => patModalEstado(id, e) });
  const saida = p.cuida && ['ativo', 'manutencao', 'perdido'].includes(i.estado);
  return [p.editar && p.vivo && { texto:'Editar dados', icone:'editar', href:patHref(i) + '/editar' },
    p.editar && p.vivo && i.tipo !== 'pessoal' && { texto:'Atribuir responsável', icone:'pessoa', fazer:() => patModalResponsavel(id) },
    pat.gestor && p.vivo && i.tipo === 'pessoal' && !i.principal_id && i.estado !== 'pendente' && { texto:'Incorporar à equipe', icone:'trocar', fazer:() => patModalIncorporar(id) },
    p.cuida && i.estado === 'ativo' && est('Inativar para manutenção', 'ajustes', 'manutencao'),
    p.decidir && { texto:'Recusar cadastro', icone:'fechar', perigo:true, fazer:() => patModalDecidir(id, false) },
    ...(saida ? ['-', ['ativo', 'manutencao'].includes(i.estado) && est('Dar como perdido', 'alerta', 'perdido', true), est('Desfazimento', 'arquivar', 'baixado', true)] : [])].filter(Boolean);
}
const patMovSituacao = m => m.estado === 'pendente' ? 'Solicitação aguardando aprovação' : m.saida_em ? 'Fora do lugar' : 'Aprovada, aguarda a saída';

/* com quem está, onde está, o que está acontecendo */
function patAgoraHtml(i, p){
  const mov = i.movimentacao, fora = patFora(i), membro = pat.membros.find(m => Number(m.registro) === Number(i.responsavel_registro));
  const nome = patComQuem(i), tel = i.responsavel_telefone || membro?.telefone, mail = i.responsavel_email || membro?.email_nro, resp = patResp(i);
  const contato = [mail ? `<a class="btn ghost mini" href="mailto:${esc(mail)}">${UI.ic('email')}${esc(mail)}</a>` : '',
    tel ? `<a class="btn ghost mini" href="${esc(patWhats(tel))}" target="_blank" rel="noopener">${UI.ic('conversa')}WhatsApp</a>` : ''].filter(Boolean).join('');
  const quem = `<div class="n-miolo"><small>${fora ? 'Com quem está' : i.tipo === 'pessoal' ? 'Proprietário' : 'Responsável'}</small>
      ${nome ? UI.pessoa(patPessoa(fora ? null : i.responsavel_registro, nome), fora ? 'Levou o bem' : i.responsavel_externo ? 'Pessoa de fora' : undefined) : '<b>Sem responsável definido</b>'}
      ${fora && resp && resp !== nome ? `<span>Responde por ele: ${esc(resp)}</span>` : ''}${contato ? `<div class="n-acoes pat-contato">${contato}</div>` : ''}</div>`;
  const onde = `<div class="n-miolo"><small>Onde está</small><b>${esc(patOndeTexto(i) || 'Sem local informado')}</b>
      <span>${fora ? `Saiu em ${esc(fmtDT(mov.saida_em))}. Volta até ${patData(mov.prazo_ate)}.` : i.principal ? `Fica junto de ${esc(i.principal.descricao)}.` : i.estado === 'baixado' ? 'Último local registrado.' : ''}</span></div>`;
  const nota = { perdido:['erro', '<b>Bem dado como perdido.</b>', p.cuida && [['Registrar que foi encontrado', `patModalEstado('${i.id}','ativo')`]]],
    manutencao:['atencao', '<b>Bem inativo, aguardando manutenção.</b>', p.cuida && [['Registrar manutenção', `patModalRegistro('${i.id}','manutencao')`], ['De volta à operação', `patModalEstado('${i.id}','ativo')`]]],
    baixado:['neutra', `<b>Bem desfeito: ${esc((PAT_FORMA[i.desfazimento_forma] || 'sem forma informada').toLowerCase())}, em ${patData(i.desfeito_em)}.</b> ${esc(i.desfazimento_motivo || '')}`],
    pendente:['atencao', `<b>Cadastro aguardando aprovação do NRO_COORD_OFFICE.</b>${i.codigo ? ` O ID ${esc(i.codigo)} está reservado para ele.` : ''}`],
    recusado:['erro', '<b>Cadastro recusado.</b>'] }[i.estado];
  return `<section class="n-secao" id="pat-agora"><div class="n-secao-topo"><h2>Agora</h2>${fora ? UI.estado('andamento2', 'Em movimentação') : ''}</div>
    ${nota ? UI.nota(nota[0], `<p>${nota[1]}</p>${nota[2] ? `<div class="n-acoes">${nota[2].map(([t, f]) => `<button type="button" class="btn ghost mini" onclick="${f}">${t}</button>`).join('')}</div>` : ''}`) : ''}
    <div class="pat-agora">${quem}${onde}</div>
    ${mov ? patMovCaminho(mov) + `<div class="n-acoes">
        <a class="btn ghost mini" href="#/patrimonio/movimentacoes?mov=${mov.id}">Abrir em Movimentações</a>${mov.manifesto ? `<button type="button" class="btn ghost mini" onclick="patManifestoDaFicha('${mov.id}')">${UI.ic('documento')}Manifesto</button>` : ''}</div>` : ''}</section>`;
}
/* as etapas de uma movimentação: do pedido à volta */
const patMovCaminho = m => `<div class="pat-mov-etapas">${UI.caminho([
  { nome:'Solicitação', situacao:'feito', texto:m.numero ? `Nº ${m.numero}, para ${m.local_destino}` : `Para ${m.local_destino}` },
  { nome:'Aprovação', situacao:m.estado === 'pendente' ? 'agora' : 'feito', texto:m.estado === 'pendente' ? 'Responsável pelo bem e coordenação' : '' },
  { nome:'Saída', situacao:m.saida_em ? 'feito' : m.estado === 'aprovada' ? 'agora' : 'falta', texto:m.saida_em ? fmtDT(m.saida_em) : '' },
  { nome:'Volta', situacao:m.saida_em ? 'agora' : 'falta', texto:`Até ${patData(m.prazo_ate)}` }], 'Etapas da movimentação')}</div>`;
async function patManifestoDaFicha(id){ try { await patParte('movimentos'); } catch (e){ return falha(e, 'Não foi possível abrir o manifesto'); } patManifesto(id); }

function patConjuntoHtml(i, p){
  if (i.principal) return `<p>Acompanha <a href="#/patrimonio/${esc(i.principal.registro || i.principal_id)}">${esc(`${i.principal.registro || ''} ${i.principal.descricao}`.trim())}</a>: fica no mesmo local e se movimenta com ele.</p>
    ${p.editar && p.vivo ? `<div class="n-acoes"><button type="button" class="btn ghost mini" onclick="patDesrelacionar('${i.id}')">Separar do conjunto</button></div>` : ''}`;
  return UI.lista((i.acessorios || []).map(a => UI.item({ href:`#/patrimonio/${a.registro || a.id}`, iconeHtml:UI.quadro('patrimonio'), titulo:a.descricao, detalheHtml:`<span class="pat-codigo">${esc(a.registro || '')}</span>, ${esc(a.codigo ? `ID ${a.codigo}` : 'sem ID')}`, fimHtml:patStatus(a.estado) + UI.ic('ir', 'n-seta') })),
      '<p class="n-ajuda">Nenhum acessório.</p>')
    + (p.vivo ? `<div class="n-acoes"><a class="btn ghost mini" href="#/patrimonio/novo?principal=${i.id}">${UI.ic('mais')}Cadastrar acessório</a>
        ${p.editar ? `<button type="button" class="btn ghost mini" onclick="patModalRelacionar('${i.id}')">${UI.ic('link')}Agregar bem existente</button>` : ''}</div>` : '');
}
function patIdsHtml(i, p){
  const ids = i.ids || [], linha = x => `<li><span class="pat-id-tx"><span class="pat-codigo">${esc(x.codigo)}</span><small>${esc(x.parte || (ids.length > 1 ? 'Parte não informada' : 'Bem inteiro'))}${x.estado === 'reservada' ? ', reservado' : ''}</small></span>
      ${p.editar && p.vivo ? `<span class="pat-id-acoes"><button type="button" class="n-bic" aria-label="Nome da parte de ${esc(x.codigo)}" data-dica="Nome da parte" onclick="patModalParte('${i.id}','${x.codigo}')">${UI.ic('editar')}</button>
        <button type="button" class="btn ghost mini" onclick="patModalSubstituir('${i.id}','${x.codigo}')">Trocar</button>
        <button type="button" class="btn ghost mini" onclick="patModalRetirar('${i.id}','${x.codigo}')">Retirar</button></span>` : ''}</li>`;
  return (ids.length ? `<ul class="pat-ids">${ids.map(linha).join('')}</ul>
      <p class="n-ajuda">${patCorTag(i.tipo)} ${ids.length === 1 ? 'Etiqueta' : 'Etiquetas'} ${esc({ azul:ids.length === 1 ? 'azul' : 'azuis', amarelo:ids.length === 1 ? 'amarela' : 'amarelas', vermelho:ids.length === 1 ? 'vermelha' : 'vermelhas' }[PAT_COR[i.tipo].nome])}.</p>`
      : '<p class="n-ajuda">Sem ID.</p>')
    + `<div class="n-acoes">${ids.length ? `<a class="btn ghost mini" target="_blank" rel="noopener" href="${PAT_CONSULTA}/${esc(ids[0].codigo)}">${UI.ic('abrir-fora')}Consulta pública</a>` : ''}
      ${ids.length && p.editar && p.vivo ? `<button type="button" class="btn ghost mini" onclick="patModalAgregar('${i.id}')">${UI.ic('mais')}Agregar ID</button>` : ''}</div>`;
}
function patItem(i){
  const p = patPode(i), ids = i.ids || [], mais = patMenuItens(i.id);
  const principal = !ids.length && p.vivo && p.editar ? `<button type="button" class="btn solid" onclick="patModalAgregar('${i.id}')">${UI.ic('etiqueta')}Agregar ID</button>`
    : p.decidir ? `<button type="button" class="btn solid" onclick="patModalDecidir('${i.id}',true)">Aprovar cadastro</button>`
    : p.mover ? `<button type="button" class="btn solid" onclick="patModalMovimentar('${i.id}')">${UI.ic('trocar')}Solicitar movimentação</button>` : '';
  const vencida = i.calibracao_validade && i.calibracao_validade < hojeISO();
  const dados = UI.pares([
    ['Registro', `<span class="pat-codigo">${esc(i.registro || '')}</span>`],
    ['Tipo', `${patCorTag(i.tipo)} ${esc(PAT_TIPO[i.tipo])}`],
    [i.tipo === 'pessoal' ? 'Proprietário' : 'Responsável', esc(patResp(i) || 'Sem responsável definido')],
    ['Especialista (SME)', esc(i.sme_nome || i.sme_externo || '')],
    i.tipo === 'equipe' ? ['Origem do recurso', esc(i.origem || '')] : null,
    ['Danos', i.danos ? esc(i.danos_descricao || 'Com danos') : 'Sem danos'],
    i.calibracao_validade ? ['Calibração', `válida até ${patData(i.calibracao_validade)}${vencida ? ' ' + UI.estado('vencido', 'Vencida') : ''}`] : null,
    i.tipo === 'comodato' ? ['Organização proprietária', esc(i.organizacao_proprietaria || '')] : null,
    i.tipo === 'comodato' ? ['Número patrimonial', esc(i.numero_patrimonio || '')] : null,
    i.tipo === 'comodato' ? ['Devolução', i.retorno_em ? patData(i.retorno_em) : 'Prazo indeterminado'] : null,
    ['Registrado por', esc(`${i.criado_por_nome || patNome(i.criado_por) || 'Alguém da equipe'}, ${patData(i.criado_em)}`)],
    ['Observações', esc(i.observacoes || '')]
  ]);
  $('#main').innerHTML = UI.cab({ trilha:[['Inventário', '#/patrimonio'], [i.registro || i.descricao]], titulo:i.descricao,
      meta:[`<span class="n-cod">${esc(i.registro || '')}</span>`, patStatus(i.estado), `<span class="n-tag">${esc(PAT_TIPO[i.tipo])}</span>`, i.alertas && pat.gestor ? `<a href="#/patrimonio/alertas">${UI.estado('espera', 'Relato aberto')}</a>` : ''].filter(Boolean),
      acoes:[`<button type="button" class="btn ghost" onclick="patPdf('${i.id}')">${UI.ic('baixar')}PDF</button>`, principal, mais.length ? `<button type="button" class="n-bic" id="pat-mais" aria-label="Mais ações" onclick="NRO.menu(this, patMenuItens('${i.id}'))">${UI.ic('opcoes')}</button>` : ''] })
    + `<div class="n-objeto"><div>${patAgoraHtml(i, p)}
      ${i.tipo === 'comodato' && i.instrucoes_guarda ? UI.nota('atencao', `<p><b>Instruções de guarda.</b> ${esc(i.instrucoes_guarda)}</p>`) : ''}
      ${UI.secao({ titulo:'Dados do bem', corpoHtml:dados })}
      ${UI.secao({ titulo:'Histórico', corpoHtml:`${i.estado !== 'recusado' ? `<div class="pat-comentar"><textarea id="pat-coment" aria-label="Comentário" rows="2" placeholder="Comentário sobre o bem"></textarea>
          <div class="pat-comentar-pe">${patCheck('pat-coment-pub', 'Mostrar na consulta pública', true)}<button type="button" class="btn ghost" onclick="patComentar('${i.id}')">Comentar</button></div></div>` : ''}
        ${p.registrar ? `<div class="n-acoes pat-registrar"><button type="button" class="btn ghost mini" onclick="patModalRegistro('${i.id}','dano')">Registrar dano</button>
          ${p.tecnico ? `${i.estado === 'manutencao' && p.cuida ? '' : `<button type="button" class="btn ghost mini" onclick="patModalRegistro('${i.id}','manutencao')">Registrar manutenção</button>`}
          <button type="button" class="btn ghost mini" onclick="patModalRegistro('${i.id}','calibracao')">Registrar calibração</button>` : ''}</div>` : ''}
        <div id="pat-historico">${UI.esqueleto(3)}</div>` })}</div>
      <aside class="n-lateral">${i.foto_path ? `<figure class="n-superficie pat-foto"><img src="${esc(patFoto(i.foto_path))}" alt="Foto de ${esc(i.descricao)}"></figure>` : ''}
        ${UI.secao({ id:'pat-ids', titulo:ids.length > 1 ? `IDs (${ids.length})` : 'ID', corpoHtml:patIdsHtml(i, p) })}
        ${UI.secao({ id:'pat-conjunto', titulo:'Conjunto', info:'Acessórios com registro próprio, como cabos, ponteiras e fontes. Ficam no mesmo local do bem e se movimentam com ele.', corpoHtml:patConjuntoHtml(i, p) })}</aside></div>`;
  patHistorico(i.id);
}

/* ---------------- histórico ---------------- */
const PAT_EVENTO = { cadastro:['Cadastro', 'mais'], aprovacao:['Aprovação', 'visto'], id:['ID', 'etiqueta'], etiqueta:['ID', 'etiqueta'], conjunto:['Conjunto', 'link'], movimentacao:['Movimentação', 'trocar'], responsavel:['Responsável', 'pessoa'],
  posse:['Posse', 'trocar'], local:['Local', 'local'], edicao:['Edição', 'editar'], estado:['Situação', 'info'], dano:['Dano', 'alerta'], manutencao:['Manutenção', 'ajustes'], calibracao:['Calibração', 'alvo'],
  inventario:['Inventário', 'checklist'], relato:['Relato', 'megafone'], comentario:['Comentário', 'conversa'], desfazimento:['Desfazimento', 'arquivar'] };
const patTimeline = eventos => eventos.length ? `<ol class="n-tempo pat-historico">${eventos.map(e => { const [nome, icone] = PAT_EVENTO[e.tipo] || [e.tipo, 'registro'];
    return `<li class="ev-${esc(e.tipo)}"><span class="n-marco">${UI.ic(icone)}</span><div><p><b>${esc(nome)}</b> <time datetime="${esc(e.em)}" title="${esc(fmtDT(e.em))}">${esc(UI.quando(e.em))}${e.membro ? `, ${esc(e.membro)}` : ''}</time>${e.publico === false ? ' <span class="n-tag">Só no SOMA</span>' : ''}</p><div class="pat-ev-tx">${esc(e.texto)}</div></div></li>`; }).join('')}</ol>`
  : '<p class="n-ajuda">Nenhum registro.</p>';
async function patHistorico(id){
  const cx = () => $('#pat-historico');
  try {
    const d = await patRpc('patrimonio_item_historico', { p_item:id }, 'Histórico indisponível');
    if (!cx()) return;
    cx().innerHTML = patTimeline(d.eventos || []);
    const antigos = (d.ids || []).filter(e => !['ativa', 'reservada'].includes(e.estado));
    if (antigos.length) cx().insertAdjacentHTML('beforeend', `<p class="n-ajuda">IDs que já foram deste bem: ${antigos.map(e => `${esc(e.codigo)} (${e.estado === 'retirada' ? 'retirado' : 'substituído'})`).join(', ')}.</p>`);
  } catch (e){ if (cx()) cx().innerHTML = UI.nota('erro', `<p>${esc(e.message)}. Recarregue a página para tentar de novo.</p>`); }
}
async function patComentar(id){
  const t = $('#pat-coment').value.trim(); if (t.length < 2) return toast('Escreva o comentário.', true);
  try { await patRpc('patrimonio_registrar', { p_item:id, p_tipo:'comentario', p:{ texto:t, publico:$('#pat-coment-pub').checked } }, 'Não foi possível comentar');
    $('#pat-coment').value = ''; toast('Comentário registrado.'); patHistorico(id); }
  catch (e){ falha(e, 'Não foi possível comentar'); }
}
function patModalRegistro(id, tipo){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const data = UI.campo({ id:'pat-r-data', rotulo:'Data', tipo:'date', valor:hojeISO(), extra:{ max:hojeISO() } }), exec = UI.campo({ id:'pat-r-exec', rotulo:'Executor', exemplo:'Pessoa, oficina ou laboratório' });
  const corpo = tipo === 'dano' ? UI.campo({ id:'pat-r-desc', rotulo:'Dano', linhas:3 })
    : tipo === 'manutencao' ? `<div class="pat-dupla">${data}${exec}</div>${UI.campo({ id:'pat-r-desc', rotulo:'Serviço feito', linhas:3 })}
        ${i.danos ? patCheck('pat-r-reparou', 'Os danos registrados foram reparados', false) : ''}${i.estado === 'manutencao' ? patCheck('pat-r-concluida', 'O bem volta à operação', true) : ''}`
    : `<div class="pat-dupla">${data}${UI.campo({ id:'pat-r-val', rotulo:'Válida até', tipo:'date', extra:{ min:hojeISO() } })}${exec}${UI.campo({ id:'pat-r-cert', rotulo:'Certificado', exemplo:'Número do certificado' })}</div>${UI.campo({ id:'pat-r-desc', rotulo:'Observações', opcional:true, linhas:2 })}`;
  patModal({ dano:'Registrar dano', manutencao:'Registrar manutenção', calibracao:'Registrar calibração' }[tipo],
    `<p>${esc(i.descricao)}. O registro entra no histórico do bem e na consulta pública.</p>${corpo}`, `patRegistrar('${id}','${tipo}')`, 'Registrar');
}
async function patRegistrar(id, tipo){
  const v = s => $(s)?.value?.trim() || '';
  const p = { descricao:v('#pat-r-desc'), data:v('#pat-r-data'), executor:v('#pat-r-exec'), validade:v('#pat-r-val'), certificado:v('#pat-r-cert'),
    reparou_danos:!!$('#pat-r-reparou')?.checked, concluida:$('#pat-r-concluida') ? $('#pat-r-concluida').checked : false };
  if (tipo !== 'calibracao' && !p.descricao) return toast('Descreva o registro.', true);
  const i = pat.itens.find(x => x.id === id);
  await patAcao(() => patRpc('patrimonio_registrar', { p_item:id, p_tipo:tipo, p }, 'Não foi possível registrar'), 'Registro incluído no histórico.', patRota(i));
}

/* ---------------- os IDs do bem ---------------- */
function patModalAgregar(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const tem = (i.ids || []).length;
  patModal(tem ? 'Agregar mais um ID' : 'Agregar ID', `${tem ? '<p>Use um ID por peça de um bem de várias peças. Um acessório, com registro próprio, é outro bem: cadastre-o em Conjunto.</p>' : ''}
    ${patEtiquetaInstrucao(i.tipo)}${patCampoId()}${UI.campo({ id:'pat-m-parte', rotulo:'Parte do bem', opcional:!tem, exemplo:'Gabinete, monitor, fonte', extra:{ maxlength:80 } })}`,
    `patAgregar('${id}')`, 'Agregar');
  patEtiquetaCampo($('#pat-m-etq'), i.tipo, '#pat-m-st'); $('#pat-m-etq').focus();
}
async function patAgregar(id){
  const inp = $('#pat-m-etq'); if (inp.dataset.ok !== '1') return toast('Confira o código do ID.', true);
  const i = pat.itens.find(x => x.id === id), parte = $('#pat-m-parte').value.trim();
  if ((i.ids || []).length && !parte) return toast(PAT_MSG.sem_parte, true);
  await patAcao(() => patRpc('patrimonio_id_agregar', { p_item:id, p_codigo:patCodigoNormalizar(inp.value), p_parte:parte || null }, 'Não foi possível agregar'),
    x => `ID ${x.codigo} agregado.`, patRota(i));
}
function patModalParte(id, codigo){
  const i = pat.itens.find(x => x.id === id), x = (i?.ids || []).find(e => e.codigo === codigo); if (!x) return;
  patModal(`Parte do ID ${esc(codigo)}`, UI.campo({ id:'pat-m-parte', rotulo:'Parte do bem', valor:x.parte, exemplo:'Gabinete, monitor, fonte', extra:{ maxlength:80 } }),
    `patAcao(()=>patRpc('patrimonio_id_parte',{p_item:'${id}',p_codigo:'${codigo}',p_parte:$('#pat-m-parte').value},'Não foi possível salvar'),'Parte salva.',patRota(pat.itens.find(x=>x.id==='${id}')))`, 'Salvar');
}
function patModalSubstituir(id, codigo){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const ids = i.ids || [], antigo = codigo || (ids.length === 1 ? ids[0].codigo : '');
  patModal('Trocar ID', `${antigo ? `<p>O ID ${esc(antigo)} deixa de valer: quem o consultar verá que foi trocado e qual é o novo. O novo fica na mesma parte.</p>`
      : UI.campo({ id:'pat-m-antigo', rotulo:'ID a trocar', opcoes:ids.map(x => x.codigo) })}
    ${patEtiquetaInstrucao(i.tipo)}${patCampoId('Código do novo ID')}${UI.campo({ id:'pat-m-motivo', rotulo:'Motivo', exemplo:'Etiqueta rasgada, QR ilegível, cor errada' })}`, `patSubstituir('${id}','${antigo}')`, 'Trocar');
  patEtiquetaCampo($('#pat-m-etq'), i.tipo, '#pat-m-st');
}
async function patSubstituir(id, antigo){
  const inp = $('#pat-m-etq'); if (inp.dataset.ok !== '1') return toast('Confira o código do novo ID.', true);
  const i = pat.itens.find(x => x.id === id);
  await patAcao(() => patRpc('patrimonio_id_substituir', { p_item:id, p_antigo:antigo || $('#pat-m-antigo').value, p_codigo:patCodigoNormalizar(inp.value),
    p_motivo:$('#pat-m-motivo').value }, 'Não foi possível trocar'), x => `Novo ID ${x.codigo} agregado.`, location.hash.includes('alertas') ? 'alertas' : patRota(i));
}
const patMotivo = (rotulo = 'Motivo', exemplo, linhas = 3) => UI.campo({ id:'pat-m-motivo', rotulo, exemplo, linhas });
function patModalRetirar(id, codigo){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  patModal(`Retirar o ID ${esc(codigo)}`, `<p>O ID deixa de identificar ${esc(i.descricao)}. Para pôr outro no lugar, use Trocar.</p>${patMotivo('Motivo', 'A peça foi separada do bem', 2)}`,
    `patAcao(()=>patRpc('patrimonio_id_retirar',{p_item:'${id}',p_codigo:'${codigo}',p_motivo:$('#pat-m-motivo').value},'Não foi possível retirar'),'ID retirado.',patRota(pat.itens.find(x=>x.id==='${id}')))`, 'Retirar');
}

/* ---------------- o cadastro, a situação e a posse ---------------- */
function patModalDecidir(id, aprovar){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  if (!aprovar) return patModal('Recusar cadastro', `<p>${esc(i.descricao)}. Quem enviou lê o motivo.</p>${patMotivo()}`, `patDecidir('${id}',false)`, 'Recusar', true);
  if (i.codigo) return patDecidir(id, true);
  patModal('Aprovar cadastro', `<p>${esc(i.descricao)} não tem ID. Informe o código ou aprove sem ID.</p>${patEtiquetaInstrucao(i.tipo)}${patCampoId()}`, `patDecidir('${id}',true)`, 'Aprovar');
  patEtiquetaCampo($('#pat-m-etq'), i.tipo, '#pat-m-st');
}
async function patDecidir(id, aprovar){
  const etq = $('#pat-m-etq'), motivo = $('#pat-m-motivo')?.value?.trim() || null;
  if (!aprovar && !motivo) return toast('Informe o motivo.', true);
  if (etq?.value && etq.dataset.ok !== '1') return toast('Confira o código do ID ou deixe o campo vazio.', true);
  const volta = location.hash.includes('aprovacoes') ? 'aprovacoes' : '';
  await patAcao(() => patRpc('patrimonio_decidir', { p_id:id, p_aprovar:aprovar, p_motivo:motivo, p_etiqueta: etq?.value ? patCodigoNormalizar(etq.value) : null }, 'Não foi possível decidir'),
    d => aprovar ? (d.sem_etiqueta ? 'Cadastro aprovado, sem ID.' : 'Cadastro aprovado.') : 'Cadastro recusado.', volta);
}
function patModalEstado(id, estado){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const t = { perdido:['Dar como perdido', 'O bem continua na consulta pública, que orienta quem o encontrar a avisar a equipe.', 'Motivo'],
    manutencao:['Inativar para manutenção', 'O bem fica inativo e não se movimenta até a manutenção ser registrada.', 'Manutenção necessária'],
    ativo: i.estado === 'perdido' ? ['Registrar que foi encontrado', '', 'Local e circunstância'] : ['De volta à operação', '', 'Solução'],
    baixado:['Desfazimento', 'O bem sai do inventário. Os IDs dele continuam levando à consulta pública, que informa o desfazimento e o motivo.', 'Motivo'] }[estado];
  patModal(t[0], `<p>${esc(i.descricao)}${t[1] ? `. ${t[1]}` : '.'}</p>
    ${estado === 'baixado' ? UI.campo({ id:'pat-m-forma', rotulo:'Forma', valor:i.tipo === 'comodato' ? 'devolucao' : '', opcoes:[['', 'Escolha'], ...Object.entries(PAT_FORMA)] }) : ''}${patMotivo(t[2])}`,
    `patEstado('${id}','${estado}')`, t[0], ['perdido', 'baixado'].includes(estado));
}
async function patEstado(id, estado){
  const motivo = $('#pat-m-motivo').value.trim(); if (!motivo) return toast('Informe o motivo.', true);
  const forma = $('#pat-m-forma')?.value || null; if (estado === 'baixado' && !forma) return toast(PAT_MSG.sem_forma, true);
  const i = pat.itens.find(x => x.id === id);
  await patAcao(() => patRpc('patrimonio_estado_definir', { p_item:id, p_estado:estado, p_motivo:motivo, p_forma:forma }, 'Não foi possível alterar'),
    { perdido:'Bem dado como perdido.', ativo:'Bem de volta à operação.', manutencao:'Bem inativo, aguardando manutenção.', baixado:'Desfazimento registrado.' }[estado], patRota(i));
}
function patModalIncorporar(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  patModal('Incorporar à equipe', `<p>${esc(i.descricao)} deixa de ser bem pessoal de ${esc(patResp(i) || 'quem o registrou')} e passa a ser bem da equipe${(i.acessorios || []).length ? ', com os acessórios' : ''}.
    A transferência de posse entra no histórico e quem era proprietário recebe um e-mail.</p>${patMotivo('Motivo', 'Doado pelo proprietário à equipe', 2)}`, `patIncorporar('${id}')`, 'Incorporar');
}
async function patIncorporar(id){
  const i = pat.itens.find(x => x.id === id), motivo = $('#pat-m-motivo').value.trim(); if (!motivo) return toast('Informe o motivo.', true);
  const d = await patAcao(() => patRpc('patrimonio_incorporar', { p_item:id, p_motivo:motivo }, 'Não foi possível incorporar'), 'Bem incorporado à equipe.', patRota(i));
  /* o ID amarelo continua valendo, mas a cor diz "pessoal" */
  if (d?.trocar_ids?.length) abreModal(`<h3>Troque os IDs amarelos</h3><p>O bem agora é da equipe: troque ${d.trocar_ids.length === 1 ? 'o ID amarelo' : 'os IDs amarelos'} por ${d.trocar_ids.length === 1 ? 'um azul' : 'azuis'}.</p>
    <ul class="pat-ids">${d.trocar_ids.map(x => `<li><span class="pat-id-tx"><span class="pat-codigo">${esc(x.codigo)}</span><small>${esc(x.parte || '')}</small></span>
      <button type="button" class="btn ghost mini" onclick="fechaModal();patModalSubstituir('${x.item_id}','${x.codigo}')">Trocar</button></li>`).join('')}</ul>
    <div class="n-acoes"><button type="button" class="btn solid" onclick="fechaModal()">Depois</button></div>`);
}
function patModalResponsavel(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  patModal('Atribuir responsável', `<p>O novo responsável recebe um e-mail.</p>
    ${UI.campo({ id:'pat-m-reg', rotulo:'Membro', valor:i.responsavel_registro, opcoes:patOpcoesMembro('Nenhum membro'), extra:{ onchange:"if(this.value)$('#pat-m-ext').value=''" } })}
    ${UI.campo({ id:'pat-m-ext', rotulo:'Ou pessoa de fora', valor:i.responsavel_externo, exemplo:'Nome completo', extra:{ oninput:"if(this.value)$('#pat-m-reg').value=''" } })}
    <div class="pat-dupla">${UI.campo({ id:'pat-m-email', rotulo:'E-mail', tipo:'email', valor:i.responsavel_email, exemplo:'O e-mail NRO, se membro' })}${UI.campo({ id:'pat-m-tel', rotulo:'WhatsApp', tipo:'tel', valor:i.responsavel_telefone })}</div>`, `patResponsavel('${id}')`, 'Atribuir');
}
async function patResponsavel(id){
  const i = pat.itens.find(x => x.id === id), reg = $('#pat-m-reg').value, ext = $('#pat-m-ext').value.trim();
  if (ext && !$('#pat-m-email').value.trim() && !$('#pat-m-tel').value.trim()) return toast('Informe um contato da pessoa de fora.', true);
  await patAcao(() => patRpc('patrimonio_responsavel_atribuir', { p_item:id, p_registro: reg ? Number(reg) : null, p_externo:ext,
    p_email:$('#pat-m-email').value.trim(), p_telefone:$('#pat-m-tel').value.trim() }, 'Não foi possível atribuir'), 'Responsável atualizado. O novo responsável recebe um e-mail.', patRota(i));
}
function patModalRelacionar(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const cand = pat.itens.filter(a => a.id !== id && a.tipo === i.tipo && !a.principal_id && !(a.acessorios || []).length && !['recusado', 'baixado'].includes(a.estado));
  if (!cand.length) return toast('Nenhum bem do mesmo tipo disponível para o conjunto.', true);
  patModal('Agregar bem existente', `<p>O bem escolhido passa a acompanhar ${esc(i.descricao)} como acessório e vai para o mesmo local.</p>
    ${UI.campo({ id:'pat-m-acc', rotulo:'Bem', opcoes:cand.map(a => [a.id, `${a.registro || ''} ${a.descricao}${a.codigo ? ` (ID ${a.codigo})` : ''}`]) })}`, `patRelacionar('${id}')`, 'Agregar');
}
async function patRelacionar(id){
  const i = pat.itens.find(x => x.id === id);
  await patAcao(() => patRpc('patrimonio_relacionar', { p_principal:id, p_acessorio:$('#pat-m-acc').value }, 'Não foi possível agregar'), 'Acessório agregado ao conjunto.', patRota(i));
}
async function patDesrelacionar(id){
  const i = pat.itens.find(x => x.id === id);
  if (!await confirma(`Separar ${esc(i.descricao)} do conjunto? Ele deixa de acompanhar ${esc(i.principal?.descricao || 'o item principal')}.`, 'Separar')) return;
  try { await patRpc('patrimonio_desrelacionar', { p_acessorio:id }, 'Não foi possível separar'); toast('Bem separado do conjunto.'); await pagePatrimonio(...patRota(i)); }
  catch (e){ falha(e, 'Não foi possível separar'); }
}

/* ---------------- o PDF do bem ---------------- */
async function patPdf(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  try {
    await precisaDocNRO();
    let foto = null;
    if (i.foto_path){ try { const b = await (await fetch(patFoto(i.foto_path))).blob(); foto = await patImagemDados(b); } catch {} }
    const doc = DocNRO.fichaPatrimonio({ ...i, responsavel:patResp(i), sme:i.sme_nome || i.sme_externo,
      email:i.responsavel_email || pat.membros.find(m => Number(m.registro) === Number(i.responsavel_registro))?.email_nro,
      telefone:i.responsavel_telefone || pat.membros.find(m => Number(m.registro) === Number(i.responsavel_registro))?.telefone,
      criado_por_nome:i.criado_por_nome || patNome(i.criado_por) }, { foto, url: i.codigo ? `${PAT_CONSULTA}/${i.codigo}` : '', interno:true });
    DocNRO.baixar(doc, doc.__nome);
  } catch (e){ falha(e, 'Não foi possível gerar o PDF'); }
}
async function patImagemDados(blob){
  const img = await createImageBitmap(blob), k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return { dados:c.toDataURL('image/jpeg', .85), w:c.width, h:c.height };
}

/* ---------------- pedir a movimentação ---------------- */
function patModalMovimentar(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const max = patMesesDepois(hojeISO(), 6), n = (i.acessorios || []).length;
  patModal('Solicitar movimentação', `<p>${esc((i.codigo ? i.codigo + ' ' : '') + i.descricao)}${n ? `, com ${n} ${n === 1 ? 'acessório' : 'acessórios'}` : ''}. Sai de ${esc(i.local || 'onde está, sem local informado')}.</p>
    ${UI.campo({ id:'pat-mv-destino', rotulo:'Destino', exemplo:'Local, evento ou instituição' })}
    ${UI.campo({ id:'pat-mv-reg', rotulo:'Quem leva', valor:pat.eu, opcoes:patOpcoesMembro('Pessoa de fora'), extra:{ onchange:"$('#pat-mv-ext-campos').hidden=!!this.value" }, info:'Responde pelo bem até a volta.' })}
    <div id="pat-mv-ext-campos" class="pat-dupla" hidden>${UI.campo({ id:'pat-mv-ext', rotulo:'Nome completo' })}${UI.campo({ id:'pat-mv-ext-email', rotulo:'E-mail', tipo:'email' })}</div>
    ${UI.campo({ id:'pat-mv-prazo', rotulo:'Volta até', tipo:'date', extra:{ min:hojeISO(), max }, ajuda:'Até seis meses.' })}
    ${UI.campo({ id:'pat-mv-motivo', rotulo:'Motivo', linhas:2 })}`, `patMovimentar('${id}')`, 'Enviar solicitação');
}
async function patMovimentar(id){
  const p = { item_id:id, local_destino:$('#pat-mv-destino').value.trim(), responsavel_registro:$('#pat-mv-reg').value,
    responsavel_externo: $('#pat-mv-reg').value ? '' : $('#pat-mv-ext').value.trim(), prazo_ate:$('#pat-mv-prazo').value, motivo:$('#pat-mv-motivo').value.trim() };
  if (!p.local_destino || !p.prazo_ate) return toast('Informe o destino e o prazo.', true);
  if (!p.responsavel_registro && !p.responsavel_externo) return toast('Informe quem responde pela movimentação.', true);
  if (p.prazo_ate > patMesesDepois(hojeISO(), 6)) return toast('O prazo é de no máximo seis meses.', true);
  if (p.responsavel_externo && $('#pat-mv-ext-email').value.trim()) p.motivo = [p.motivo, `Contato de ${p.responsavel_externo}: ${$('#pat-mv-ext-email').value.trim()}`].filter(Boolean).join('\n');
  await patAcao(() => patRpc('patrimonio_movimentacao_pedir', { p }, 'Não foi possível enviar'), 'Solicitação enviada para aprovação.', 'movimentacoes');
}
