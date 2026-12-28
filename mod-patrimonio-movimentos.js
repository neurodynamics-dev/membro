/* ============================================================
   PATRIMÔNIO · MOVIMENTAÇÕES E CAMPANHAS
   Quem levou o quê e até quando; e as campanhas de inventário, em que a
   coordenação escolhe os bens e quem confere cada um. Usa de
   mod-patrimonio.js: pat, patRpc, patModal, patAcao.
   ============================================================ */
async function patMovimentacoes(){
  let guia = '';
  const vez = pat.vez, topo = () => patTopo('Movimentações', 'movimentacoes', { guia, info:'Aprovam o responsável pelo bem e alguém do NRO_COORD_OFFICE que não seja quem solicitou. Aprovada, quem leva registra a saída e, na volta, o retorno.' });
  $('#main').innerHTML = topo() + UI.esqueleto(4);
  try { pat.movs = (await patRpc('patrimonio_movimentacoes_listar', {}, 'Não foi possível carregar as movimentações')).itens || []; }
  catch (e){ if (patAqui(vez)) $('#main').innerHTML = topo() + UI.nota('erro', `<p>${esc(e.message)}. Recarregue a página para tentar de novo.</p>`); return; }
  if (!patAqui(vez)) return;
  /* do pedido à volta: o que já foi e o que falta */
  const etapas = m => UI.caminho([
    { nome:'Solicitação', situacao:'feito', texto:`Por ${m.solicitante_nome || 'alguém da equipe'}` },
    { nome:'Aprovação', situacao:m.estado === 'pendente' ? 'agora' : 'feito', texto:m.estado === 'pendente' ? [m.aprovada_responsavel_em ? 'responsável aprovou' : 'aguarda o responsável pelo bem', m.aprovada_coordenacao_em ? 'coordenação aprovou' : 'aguarda a coordenação'].join(', ') : '' },
    { nome:'Saída', situacao:m.saida_em ? 'feito' : m.estado === 'aprovada' ? 'agora' : 'falta', texto:m.saida_em ? fmtDT(m.saida_em) : m.estado === 'aprovada' ? 'aguarda o registro da saída' : '' },
    { nome:'Volta', situacao:m.saida_em ? 'agora' : 'falta', texto:`até ${patData(m.prazo_ate)}` }], `Etapas da movimentação ${m.numero}`);
  const acoes = m => [
    m.posso_decidir ? `<button type="button" class="btn confirma" onclick="patDecidirMov('${m.id}',true)">${m.estado === 'aprovada' ? 'Aprovar prorrogação' : 'Aprovar'}</button><button type="button" class="btn ghost" onclick="patModalRecusarMov('${m.id}')">Recusar</button>` : '',
    m.posso_mover && !m.saida_em ? `<button type="button" class="btn ghost" onclick="patModalSaida('${m.id}')">Registrar saída</button>` : '',
    m.posso_mover && m.saida_em ? `<button type="button" class="btn ghost" onclick="patModalRetorno('${m.id}')">Registrar retorno</button>` : '',
    m.posso_mover && !m.extensao_solicitada ? `<button type="button" class="btn ghost" onclick="patModalProrrogar('${m.id}')">Solicitar prorrogação</button>` : '',
    ['aprovada', 'concluida'].includes(m.estado) && m.manifesto_codigo ? `<button type="button" class="btn ghost" onclick="patManifesto('${m.id}')">${UI.ic('documento')}Manifesto</button>` : '',
    m.posso_cancelar ? `<button type="button" class="btn" onclick="patCancelarMov('${m.id}')">${m.estado === 'pendente' ? 'Cancelar solicitação' : 'Cancelar movimentação'}</button>` : ''].join('');
  const linha = (m, aberta) => { const a = acoes(m), fim = m.estado === 'concluida' && m.retornada_em ? `Voltou em ${fmtDT(m.retornada_em)}.` : '';
    return `<article class="${aberta ? 'n-superficie ' : ''}pat-mov" id="pat-mov-${m.id}">
    <div class="pat-mov-topo">${UI.quadro('trocar', { tom:'ritmo' })}<div><h2><a href="#/patrimonio/${esc(m.item?.registro || m.item_id)}">${esc(m.item?.descricao || 'Bem')}</a></h2>
      <p>${esc([`Nº ${m.numero}`, m.item?.registro, m.n_itens > 1 ? `${m.n_itens} itens no conjunto` : ''].filter(Boolean).join(', '))}</p></div>${patEstadoMov(m)}</div>
    <div class="pat-mov-dados">${UI.pares([['De', esc(m.local_origem || 'sem local')], ['Para', esc(m.local_destino)], ['Com', esc(m.movimentador || 'não informado')], ['Volta até', `${patData(m.prazo_ate)}${m.extensao_solicitada ? `, prorrogação até ${patData(m.extensao_solicitada)} aguarda aprovação` : ''}`], m.motivo && ['Motivo', esc(m.motivo)], m.decisao_motivo && ['Motivo da recusa', esc(m.decisao_motivo)]])}</div>
    ${aberta ? etapas(m) : fim ? `<p class="n-ajuda">${esc(fim)}</p>` : ''}${a ? `<div class="n-acoes">${a}</div>` : ''}</article>`; };
  const abertas = pat.movs.filter(m => ['pendente', 'aprovada'].includes(m.estado)), antigas = pat.movs.filter(m => !['pendente', 'aprovada'].includes(m.estado));
  const decidir = abertas.filter(m => m.posso_decidir).length, fora = abertas.filter(m => m.saida_em).length;
  guia = [abertas.length && `${abertas.length} em curso`, decidir && `${decidir} para você decidir`, fora && `${fora} fora do lugar`].filter(Boolean).join(', '); if (guia) guia += '.';
  $('#main').innerHTML = topo() + (abertas.length ? `<div class="pat-movs">${abertas.map(m => linha(m, true)).join('')}</div>`
      : UI.vazio({ titulo:'Nenhuma movimentação em curso.', acaoHtml:'<a class="btn ghost" href="#/patrimonio">Escolher um bem</a>' }))
    + (antigas.length ? UI.secao({ titulo:`Últimos 90 dias (${antigas.length})`, corpoHtml:`<div class="pat-antigas">${antigas.map(m => linha(m, false)).join('')}</div>` }) : '');
  /* o link dos e-mails: ?mov=<id> destaca a movimentação; &manifesto=1 já baixa o manifesto */
  const q = new URLSearchParams(location.hash.split('?')[1] || ''), alvo = q.get('mov') && document.getElementById(`pat-mov-${q.get('mov')}`);
  if (alvo){ alvo.classList.add('destaque'); alvo.scrollIntoView({ block:'center' }); }
  if (q.get('mov') && !alvo) toast('Esta movimentação não está entre as que você acompanha.', true);
  if (alvo && q.get('manifesto') === '1') patManifesto(q.get('mov'));
}
/* o manifesto: só depois da aprovação, com o código verificador do auth */
async function patManifesto(id){
  try {
    const d = await patRpc('patrimonio_movimentacao_manifesto', { p_id:id }, 'Não foi possível gerar o manifesto');
    await precisaDocNRO();
    const doc = DocNRO.manifestoMovimentacao(d.mov, { autenticacao:d.autenticacao, situacao:d.situacao, registros:d.registros });
    DocNRO.baixar(doc, doc.__nome);
  } catch (e){ falha(e, 'Não foi possível gerar o manifesto'); }
}
async function patDecidirMov(id, aprovar, motivo){
  try {
    const d = await patRpc('patrimonio_movimentacao_decidir', { p_id:id, p_aprovar:aprovar, p_motivo:motivo || null }, 'Não foi possível decidir');
    fechaModal(); toast(aprovar ? (d.etapa?.startsWith('prorrogacao') ? 'Aprovação da prorrogação registrada.' : 'Aprovação registrada.') : 'Recusa registrada.');
    await pagePatrimonio('movimentacoes');
  } catch (e){ falha(e, 'Não foi possível decidir'); }
}
function patModalRecusarMov(id){
  patModal('Recusar', `${UI.campo({ id:'pat-m-motivo', rotulo:'Motivo', linhas:3, ajuda:'Visível para quem solicitou.' })}`,
    `patDecidirMov('${id}',false,$('#pat-m-motivo').value.trim())`, 'Recusar', true);
}
function patModalSaida(id){
  const m = pat.movs.find(x => x.id === id); if (!m) return;
  patModal('Registrar saída', `<p>${esc(m.n_itens > 1 ? `Os ${m.n_itens} itens do conjunto saem` : 'O bem sai')} de ${esc(m.local_origem || 'sem local')} para ${esc(m.local_destino)}, com retorno até ${patData(m.prazo_ate)}.</p>
    <p class="n-ajuda">Leve o manifesto, impresso ou no celular: a portaria confere pelo QR Code.</p>`,
    `patAcao(()=>patRpc('patrimonio_movimentacao_saida',{p_id:'${id}'},'Não foi possível registrar'),'Saída registrada.','movimentacoes')`, 'Registrar saída');
}
function patModalRetorno(id){
  const m = pat.movs.find(x => x.id === id);
  patModal('Registrar retorno', UI.campo({ id:'pat-m-local', rotulo:'Local de retorno', valor:m?.local_origem }),
    `patAcao(()=>patRpc('patrimonio_movimentacao_concluir',{p_id:'${id}',p_local:$('#pat-m-local').value.trim()},'Não foi possível registrar'),'Retorno registrado.','movimentacoes')`, 'Registrar');
}
function patModalProrrogar(id){
  const m = pat.movs.find(x => x.id === id); if (!m) return;
  patModal('Solicitar prorrogação', `<p>Prazo atual: ${patData(m.prazo_ate)}. A prorrogação, de até seis meses, passa pelas mesmas aprovações.</p>
    ${UI.campo({ id:'pat-m-prazo', rotulo:'Novo prazo', tipo:'date', extra:{ min:m.prazo_ate, max:patMesesDepois(m.prazo_ate, 6) } })}`,
    `patAcao(()=>patRpc('patrimonio_movimentacao_prorrogar',{p_id:'${id}',p_novo_prazo:$('#pat-m-prazo').value||null},'Não foi possível enviar'),'Prorrogação enviada para aprovação.','movimentacoes')`, 'Solicitar');
}
async function patCancelarMov(id){
  const m = pat.movs.find(x => x.id === id);
  if (!await confirma(m?.estado === 'aprovada' ? 'Cancelar a movimentação? O manifesto emitido é revogado.' : 'Cancelar a solicitação de movimentação?', 'Cancelar')) return;
  try { await patRpc('patrimonio_movimentacao_cancelar', { p_id:id }, 'Não foi possível cancelar'); toast('Movimentação cancelada.'); await pagePatrimonio('movimentacoes'); }
  catch (e){ falha(e, 'Não foi possível cancelar'); }
}

/* ============================================================
   CAMPANHAS DE INVENTÁRIO
   Quem foi designado recebe lembretes cada vez mais próximos até
   registrar a situação de cada bem.
   ============================================================ */
const PAT_SITUACAO = { no_local:['No local informado', 'aprovado'], outro_local:['Em outro local', 'espera'], nao_encontrado:['Não encontrado', 'recusado'] };
const PAT_CONSERVACAO = { bom:'Bom estado', desgaste:'Desgaste de uso', danificado:'Danificado', inoperante:'Inoperante' };
async function patCampanhas(){
  const vez = pat.vez, topo = extra => patTopo('Campanhas de inventário', 'inventario', extra);
  $('#main').innerHTML = topo() + UI.esqueleto(4);
  try { const d = await patRpc('patrimonio_campanhas_listar', {}, 'Não foi possível carregar as campanhas'); pat.campanhas = d.campanhas || []; }
  catch (e){ if (patAqui(vez)) $('#main').innerHTML = topo() + UI.nota('erro', `<p>${esc(e.message)}. Recarregue a página para tentar de novo.</p>`); return; }
  if (!patAqui(vez)) return;
  const linha = (c, aberta) => i => { const conferido = i.situacao ? [PAT_CONSERVACAO[i.conservacao], i.situacao === 'outro_local' ? `encontrado em ${i.local_conferido}` : '', i.comentario].filter(Boolean).join('. ') : '';
    return `<div class="n-item quebra pat-linha${i.situacao ? '' : ' pendente'}">${UI.quadro('patrimonio')}<span class="n-item-tx"><b><a href="#/patrimonio/${esc(i.registro || i.id)}">${esc(i.descricao)}</a></b>
        <small>${esc([i.registro, i.codigo ? `ID ${i.codigo}` : 'sem ID', `local informado: ${i.local || 'nenhum'}`, pat.gestor && i.designado_nome ? `confere: ${i.designado_nome}` : ''].filter(Boolean).join(', '))}</small>
        ${i.situacao ? `<small>${esc(`${i.quem || 'Alguém da equipe'}, ${fmtDT(i.conferido_em)}${conferido ? `. ${conferido}` : ''}`)}</small>` : ''}</span>
      <span class="n-item-fim">${i.situacao ? patEstadoHtml(PAT_SITUACAO, i.situacao) : UI.estado('aberto', 'A conferir')}
        ${aberta && (i.designado === pat.eu || pat.gestor) ? `<button type="button" class="btn ghost mini" onclick="patModalConferir('${c.id}','${i.id}')">${i.situacao ? 'Corrigir' : 'Conferir'}</button>` : ''}</span></div>`; };
  const card = c => {
    const itens = c.itens || [], aberta = c.estado === 'aberta', meus = itens.filter(i => i.designado === pat.eu), atrasada = aberta && c.termina_em < hojeISO(), falta = Math.max(0, c.total - c.conferidos);
    return `<section class="n-secao pat-campanha"><div class="n-secao-topo"><h2>${esc(c.titulo)}</h2>${aberta ? atrasada ? UI.estado('vencido', 'Atrasada') : UI.estado('andamento2', 'Aberta') : UI.estado('aprovado', 'Encerrada')}</div>
      <p>${c.conferidos} de ${c.total} conferidos${c.nao_encontrados ? `, ${c.nao_encontrados} não encontrados` : ''}. ${aberta ? `Prazo: ${patData(c.termina_em)}` : `Encerrada em ${patData(c.encerrada_em)}`}.</p>
      <div class="pat-progresso">${UI.partes([[c.conferidos - (c.nao_encontrados || 0), 'ok', 'conferidos'], [c.nao_encontrados || 0, 'erro', 'não encontrados'], [falta, 'falta', 'a conferir']])}</div>
      ${c.instrucoes ? `<div class="n-miolo"><b>Instruções</b><p>${esc(c.instrucoes)}</p></div>` : ''}
      ${aberta && meus.some(i => !i.situacao) ? `<div class="pat-conferir"><label for="pat-conf-${c.id}">Conferir pelo ID</label><input id="pat-conf-${c.id}" class="pat-etq-input" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false"
        onkeydown="if(event.key==='Enter')patConferirCodigo('${c.id}')" oninput="this.value=patCodigoMascara(this.value)"><button type="button" class="btn solid" onclick="patConferirCodigo('${c.id}')">Abrir</button></div>` : ''}
      <details${aberta ? ' open' : ''}><summary>${pat.gestor ? `Bens (${itens.length})` : `Bens que você confere (${itens.length})`}</summary><div class="n-lista">${itens.map(linha(c, aberta)).join('')}</div></details>
      ${pat.gestor && (c.membros || []).length ? `<details><summary>Pessoas designadas (${c.membros.length})</summary>${UI.lista(c.membros.map(m => UI.item({ iconeHtml:UI.retrato(patPessoa(m.registro, m.nome)), titulo:m.nome,
          detalhe:`${m.pendentes ? `${m.pendentes} de ${m.total} a conferir` : `${m.total} conferidos`}${m.lembretes ? `, ${m.lembretes} ${m.lembretes === 1 ? 'lembrete' : 'lembretes'}, o último em ${fmtDT(m.ultimo_lembrete_em)}` : ''}`,
          fimHtml:m.pendentes ? UI.estado('aberto', 'Pendente') : UI.estado('aprovado', 'Concluído') })))}</details>` : ''}
      ${aberta && pat.gestor ? `<div class="n-acoes"><a class="btn ghost" href="#/patrimonio/inventario/nova?campanha=${c.id}">${UI.ic('mais')}Incluir bens</a>
        <button type="button" class="btn ghost" onclick="patEncerrarCampanha('${c.id}')">Encerrar campanha</button></div>` : ''}
    </section>`;
  };
  $('#main').innerHTML = topo({ info:'Quem foi designado recebe um e-mail e, até registrar a situação de todos os seus bens, lembretes cada vez mais próximos do prazo.',
      acoes:pat.gestor ? [`<a class="btn ${pat.campanhas.some(c => c.estado === 'aberta' && (c.itens || []).some(i => i.designado === pat.eu && !i.situacao)) ? 'ghost' : 'solid'}" href="#/patrimonio/inventario/nova">${UI.ic('mais')}Nova campanha</a>`] : [] })
    + (pat.campanhas.length ? pat.campanhas.map(card).join('') : pat.gestor ? UI.vazio({ titulo:'Nenhuma campanha de inventário.', acaoHtml:'<a class="btn ghost" href="#/patrimonio/inventario/nova">Nova campanha</a>' })
      : UI.vazio({ titulo:'Nenhuma conferência com você.' }));
}
async function patConferirCodigo(campanha){
  const inp = $(`#pat-conf-${campanha}`), cod = patCodigoNormalizar(inp.value);
  if (!cod) return toast('Código de ID inválido.', true);
  try { const d = await patRpc('patrimonio_inventario_conferir', { p_campanha:campanha, p_codigo:cod }, 'Não foi possível abrir');
    patModalConferir(campanha, d.id); }
  catch (e){ falha(e, cod); inp.select(); }
}
function patModalConferir(campanha, item){
  const c = pat.campanhas.find(x => x.id === campanha), i = c?.itens.find(x => x.id === item); if (!i) return toast('Este bem não está entre os seus nesta campanha.', true);
  const op = (nome, rotulo, mapa, sel, id) => `<fieldset class="fld pat-opcoes"${id ? ` id="${id}" hidden` : ''}><legend class="n-rot">${rotulo}</legend>${UI.escolhas({ nome, rotulo, valor:sel, aoMudar:'patConferirMostra()', itens:Object.entries(mapa).map(([v, l]) => [v, Array.isArray(l) ? l[0] : l]) })}</fieldset>`;
  patModal(`Conferir ${esc(i.registro || 'o bem')}`, `<p><b>${esc(i.descricao)}</b>${i.codigo ? `, ID ${esc(i.codigo)}` : ''}. Local informado: <b>${esc(i.local || 'sem local')}</b>.</p>
    ${op('pat-sit', 'Situação', PAT_SITUACAO, i.situacao)}
    <div id="pat-conf-local" hidden>${UI.campo({ id:'pat-c-local', rotulo:'Local encontrado', valor:i.local_conferido && i.situacao === 'outro_local' ? i.local_conferido : '' })}</div>
    ${op('pat-cons', 'Estado de conservação', PAT_CONSERVACAO, i.conservacao, 'pat-conf-cons')}
    ${UI.campo({ id:'pat-c-com', rotulo:'Comentário', valor:i.comentario, linhas:2, ajuda:'Obrigatório se o bem estiver danificado ou inoperante.' })}`,
    `patConferir('${campanha}','${item}')`, 'Registrar');
  patConferirMostra();
}
function patConferirMostra(){
  const sit = document.querySelector('input[name="pat-sit"]:checked')?.value;
  $('#pat-conf-local').hidden = sit !== 'outro_local'; $('#pat-conf-cons').hidden = !sit || sit === 'nao_encontrado';
}
async function patConferir(campanha, item){
  const p = { situacao:document.querySelector('input[name="pat-sit"]:checked')?.value, conservacao:document.querySelector('input[name="pat-cons"]:checked')?.value,
    local:$('#pat-c-local').value.trim(), comentario:$('#pat-c-com').value.trim() };
  if (!p.situacao) return toast(PAT_MSG.sem_situacao, true);
  if (p.situacao !== 'nao_encontrado' && !p.conservacao) return toast(PAT_MSG.sem_conservacao, true);
  if (p.situacao === 'outro_local' && !p.local) return toast(PAT_MSG.sem_local, true);
  if (['danificado', 'inoperante'].includes(p.conservacao) && !p.comentario) return toast(PAT_MSG.sem_comentario, true);
  await patAcao(() => patRpc('patrimonio_conferencia_registrar', { p_campanha:campanha, p_item:item, p }, 'Não foi possível registrar'),
    p.situacao === 'nao_encontrado' ? 'Registrado como não encontrado. A coordenação foi avisada.' : 'Conferência registrada.', 'inventario');
}
async function patEncerrarCampanha(id){
  const c = pat.campanhas.find(x => x.id === id), falta = c ? c.total - c.conferidos : 0;
  if (!await confirma(`Encerrar a campanha? Ela deixa de receber conferências${falta ? ` e ${falta} ${falta === 1 ? 'bem fica' : 'bens ficam'} sem conferência` : ''}.`, 'Encerrar')) return;
  try { await patRpc('patrimonio_campanha_encerrar', { p_campanha:id }, 'Não foi possível encerrar'); toast('Campanha encerrada.'); await patCampanhas(); }
  catch (e){ falha(e, 'Não foi possível encerrar'); }
}

/* A nova campanha (ou mais bens numa aberta): dados, bens, quem confere, revisão. */
function patCampanhaNova(){
  const q = new URLSearchParams(location.hash.split('?')[1] || ''), existente = q.get('campanha');
  if (!pat.camp || pat.camp.existente !== existente){
    pat.camp = { existente, etapa: existente ? 'bens' : 'dados', titulo:`Inventário ${new Date().getFullYear()}`, termina_em:patMesesDepois(hojeISO(), 1),
      instrucoes:'', sel:{}, busca:'', tipo:'todos', local:'' };
  }
  patCampanhaForm();
}
function patCampanhaPassos(c){ return c.existente ? [['bens', 'Bens'], ['pessoas', 'Pessoas'], ['revisao', 'Revisão']]
  : [['dados', 'Campanha'], ['bens', 'Bens'], ['pessoas', 'Pessoas'], ['revisao', 'Revisão']]; }
const patCampanhaCandidatos = () => pat.itens.filter(i => !['pendente', 'recusado', 'baixado'].includes(i.estado));
function patCampanhaForm(){
  const c = pat.camp, passos = patCampanhaPassos(c), ix = passos.findIndex(([k]) => k === c.etapa), ultimo = ix === passos.length - 1;
  const sel = Object.keys(c.sel), cand = patCampanhaCandidatos(), item = id => pat.itens.find(x => x.id === id);
  let corpo;
  if (c.etapa === 'dados') corpo = `<h2 class="pat-h">Campanha</h2>${UI.campo({ id:'pat-camp-titulo', rotulo:'Nome', valor:c.titulo, extra:{ maxlength:120 } })}
      ${UI.campo({ id:'pat-camp-fim', rotulo:'Prazo', tipo:'date', valor:c.termina_em, extra:{ min:hojeISO() } })}
      ${UI.campo({ id:'pat-camp-inst', rotulo:'Instruções para quem confere', opcional:true, valor:c.instrucoes, linhas:3, exemplo:'Confira o número de série e fotografe o ID' })}`;
  else if (c.etapa === 'bens'){
    const locais = [...new Set(cand.map(i => i.local).filter(Boolean))].sort();
    corpo = `<h2 class="pat-h">Bens a conferir <span class="pat-n">${sel.length} escolhidos</span></h2>
      <div class="n-barra"><div class="n-busca">${UI.ic('buscar')}<input id="pat-camp-busca" type="search" placeholder="Descrição, registro ou ID" value="${esc(c.busca)}" oninput="pat.camp.busca=this.value;patCampanhaBens()" aria-label="Buscar bens"></div>
        ${UI.filtro({ nome:'Tipo', valor:c.tipo === 'todos' ? '' : c.tipo, opcoes:[['', 'Todos'], ...Object.entries(PAT_TIPO)], dados:`onchange="pat.camp.tipo=this.value||'todos';patCampanhaBens()"` })}
        ${UI.filtro({ nome:'Local', valor:c.local, opcoes:[['', 'Todos'], ...locais.map(l => [l, l])], dados:'onchange="pat.camp.local=this.value;patCampanhaBens()"' })}
        <button type="button" class="btn ghost mini" onclick="patCampanhaMarcar(true)">Marcar os filtrados</button><button type="button" class="btn mini" onclick="patCampanhaMarcar(false)">Desmarcar</button></div>
      <div id="pat-camp-bens"></div>`;
  } else if (c.etapa === 'pessoas'){
    corpo = `<h2 class="pat-h">Pessoas designadas${UI.info('Cada pessoa recebe um e-mail com os bens dela e lembretes até conferir todos.', 'Sobre pessoas designadas')}</h2>
      <div class="pat-conferir"><label for="pat-camp-todos">Designar todos a</label><select id="pat-camp-todos">${patOpcoesMembro('Escolha').map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>
        <button type="button" class="btn ghost" onclick="patCampanhaTodos()">Aplicar</button></div>
      <div class="n-lista">${sel.map(id => { const i = item(id); return i ? `<div class="n-item pat-linha">${UI.quadro('patrimonio')}<span class="n-item-tx"><b>${esc(i.descricao)}</b><small>${esc([i.registro, i.local || 'sem local'].filter(Boolean).join(', '))}</small></span>
        <select aria-label="Quem confere ${esc(i.descricao)}" onchange="pat.camp.sel['${id}']=this.value">${patOpcoesMembro('Escolha quem confere').map(([v, t]) => `<option value="${esc(v)}"${String(c.sel[id]) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>` : ''; }).join('')}</div>`;
  } else {
    const por = {}; sel.forEach(id => { const k = c.sel[id]; (por[k] = por[k] || []).push(id); });
    corpo = `<h2 class="pat-h">Revisão</h2>${c.existente ? '' : UI.pares([['Nome', esc(c.titulo)], ['Prazo', patData(c.termina_em)], c.instrucoes ? ['Instruções', esc(c.instrucoes)] : null])}
      <p>${sel.length} ${sel.length === 1 ? 'bem' : 'bens'}, ${Object.keys(por).length} ${Object.keys(por).length === 1 ? 'pessoa' : 'pessoas'}. Ao confirmar, cada uma recebe um e-mail com os bens dela.</p>
      ${UI.lista(Object.entries(por).map(([reg, ids]) => UI.item({ iconeHtml:UI.retrato(patPessoa(reg, patNome(reg))), titulo:patNome(reg), detalhe:ids.map(id => item(id)?.descricao).join(', '), fimHtml:`${ids.length} ${ids.length === 1 ? 'bem' : 'bens'}` })))}`;
  }
  $('#main').innerHTML = UI.cab({ voltar:['Campanhas', '#/patrimonio/inventario'], titulo:c.existente ? 'Incluir bens na campanha' : 'Nova campanha de inventário' })
    + `<div class="pat-form${c.etapa === 'dados' ? ' n-coluna' : ''}"><div class="pat-etapas">${UI.caminho(passos.map(([, nome], k) => ({ nome, situacao:k < ix ? 'feito' : k === ix ? 'agora' : 'falta' })), 'Etapas da campanha')}</div><section class="n-superficie">${corpo}
      <div class="n-acoes pat-pe">${ix > 0 ? '<button type="button" class="btn ghost" onclick="patCampanhaVoltar()">Voltar</button>' : '<a class="btn ghost" href="#/patrimonio/inventario">Cancelar</a>'}
        ${ultimo ? `<button type="button" class="btn solid" id="pat-camp-ok" onclick="patCampanhaSalvar()">${c.existente ? 'Incluir e avisar' : 'Abrir campanha'}</button>` : '<button type="button" class="btn solid" onclick="patCampanhaAvancar()">Continuar</button>'}</div></section></div>`;
  if (c.etapa === 'bens') patCampanhaBens();
}
function patCampanhaFiltrados(){
  const c = pat.camp, qs = norm(c.busca.trim());
  return patCampanhaCandidatos().filter(i => (c.tipo === 'todos' || i.tipo === c.tipo) && (!c.local || i.local === c.local)
    && (!qs || [i.descricao, i.registro, i.local, ...(i.ids || []).map(x => x.codigo)].some(x => norm(x).includes(qs))));
}
function patCampanhaBens(){
  const c = pat.camp, lista = patCampanhaFiltrados(), cx = $('#pat-camp-bens'); if (!cx) return;
  const foco = document.activeElement?.closest?.('#pat-camp-bens') && document.activeElement.value;
  cx.innerHTML = lista.length ? `<div class="n-lista">${lista.map(i => `<label class="n-item pat-linha pat-marca"><input type="checkbox" value="${esc(i.id)}"${c.sel[i.id] !== undefined ? ' checked' : ''} onchange="patCampanhaToggle('${i.id}',this.checked)">
    <span class="n-item-tx"><b>${esc(i.descricao)}</b><small>${patCorTag(i.tipo)}${esc([i.registro, i.codigo ? `ID ${i.codigo}` : 'sem ID', i.local || 'sem local', patResp(i)].filter(Boolean).join(', '))}</small></span>
    <span class="n-item-fim">${patStatus(i.estado)}</span></label>`).join('')}</div>` : UI.vazio({ titulo:'Nenhum bem com estes filtros.' });
  if (foco) cx.querySelector(`input[value="${CSS.escape(foco)}"]`)?.focus({ preventScroll:true });
  const t = document.querySelector('.pat-form .pat-n'); if (t) t.textContent = `${Object.keys(c.sel).length} escolhidos`;
}
const patCampanhaPadrao = i => i && i.responsavel_registro && pat.membros.some(m => Number(m.registro) === Number(i.responsavel_registro)) ? String(i.responsavel_registro) : '';
function patCampanhaToggle(id, on){ if (on) pat.camp.sel[id] = patCampanhaPadrao(pat.itens.find(x => x.id === id)); else delete pat.camp.sel[id]; patCampanhaBens(); }
function patCampanhaMarcar(on){ patCampanhaFiltrados().forEach(i => { if (on){ if (pat.camp.sel[i.id] === undefined) pat.camp.sel[i.id] = patCampanhaPadrao(i); } else delete pat.camp.sel[i.id]; }); patCampanhaBens(); }
function patCampanhaTodos(){ const v = $('#pat-camp-todos').value; if (!v) return toast('Escolha a pessoa.', true);
  Object.keys(pat.camp.sel).forEach(id => { pat.camp.sel[id] = v; }); patCampanhaForm(); }
function patCampanhaLer(){
  const c = pat.camp;
  if (c.etapa === 'dados' && $('#pat-camp-titulo')){ c.titulo = $('#pat-camp-titulo').value.trim(); c.termina_em = $('#pat-camp-fim').value; c.instrucoes = $('#pat-camp-inst').value.trim(); }
}
function patCampanhaVoltar(){ const c = pat.camp; patCampanhaLer(); const p = patCampanhaPassos(c); c.etapa = p[Math.max(0, p.findIndex(([k]) => k === c.etapa) - 1)][0]; patCampanhaForm(); }
function patCampanhaAvancar(){
  const c = pat.camp; patCampanhaLer();
  if (c.etapa === 'dados' && (!c.titulo || !c.termina_em)) return toast('Informe o nome e o prazo.', true);
  if (c.etapa === 'dados' && c.termina_em < hojeISO()) return toast('O prazo não pode ter passado.', true);
  if (c.etapa === 'bens' && !Object.keys(c.sel).length) return toast(PAT_MSG.sem_itens, true);
  if (c.etapa === 'pessoas' && Object.values(c.sel).some(v => !v)) return toast('Escolha quem confere cada bem.', true);
  const p = patCampanhaPassos(c); c.etapa = p[p.findIndex(([k]) => k === c.etapa) + 1][0]; patCampanhaForm();
}
async function patCampanhaSalvar(){
  const c = pat.camp, itens = Object.entries(c.sel).map(([item_id, designado]) => ({ item_id, designado:Number(designado) }));
  const bt = $('#pat-camp-ok'); if (bt) bt.disabled = true;
  try {
    if (c.existente) await patRpc('patrimonio_campanha_designar', { p_campanha:c.existente, p_itens:itens }, 'Não foi possível incluir');
    else await patRpc('patrimonio_campanha_criar', { p:{ titulo:c.titulo, termina_em:c.termina_em, instrucoes:c.instrucoes, itens } }, 'Não foi possível abrir a campanha');
    pat.camp = null; toast(c.existente ? 'Bens incluídos. Quem foi designado recebe um e-mail.' : 'Campanha aberta. Cada pessoa designada recebe um e-mail.');
    location.hash = '#/patrimonio/inventario';
  } catch (e){ falha(e, 'Não foi possível salvar'); if (bt) bt.disabled = false; }
}
