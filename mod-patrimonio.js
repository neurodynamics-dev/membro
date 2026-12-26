/* ============================================================
   MÓDULO · PATRIMÔNIO
   Bens da equipe (ID azul), bens pessoais (amarelo) e bens de outras
   organizações sob guarda da equipe (vermelho). O banco decide o que
   cada pessoa lê e grava: este módulo só chama as RPCs patrimonio_*
   (db/2.33.0_patrimonio_etiquetas_e_conjuntos.sql e
   db/2.34.0_patrimonio_ids_historico_campanhas.sql).

     #/patrimonio                         o inventário
     #/patrimonio/novo[?principal=]       o cadastro           mod-patrimonio-cadastro.js
     #/patrimonio/PAT-0042[/editar]       a ficha do bem       mod-patrimonio-ficha.js
     #/patrimonio/K394TW-9                a mesma ficha, pelo ID
     #/patrimonio/movimentacoes[?mov=]    quem levou o quê     mod-patrimonio-movimentos.js
     #/patrimonio/inventario[/nova]       as campanhas         mod-patrimonio-movimentos.js
     #/patrimonio/aprovacoes, alertas, etiquetas  a coordenação  mod-patrimonio-coordenacao.js

   O bem é o registro (PAT-0042). O ID é a etiqueta com código
   (K394TW-9): pode ser trocado, e um bem de várias peças leva um ID em
   cada uma. O cadastro pergunta o tipo antes de tudo, porque o tipo
   decide o resto: que campos pedir, quem aprova e a cor do ID. O ID se
   agrega pelo código escrito nele: azul e amarelo saem do mesmo arquivo
   de impressão, então o SOMA diz qual rolo pegar e confere o código
   digitado. Os arquivos para a Zebra saem de patrimonio-etiquetas.js,
   que só desce na tela de impressão de IDs.
   ============================================================ */

const pat = { vez:0, itens:[], membros:[], gestor:false, eu:null, alertas:0, estoque:[],
  ver:'inventario', form:null, campanhas:[], lotes:[], movs:[], conferencias:0, camp:null };
const PAT_PARTES = { cadastro:['patrimonio-cadastro', 'patForm'], ficha:['patrimonio-ficha', 'patItem'],
  movimentos:['patrimonio-movimentos', 'patMovimentacoes'], coordenacao:['patrimonio-coordenacao', 'patAprovacoes'] };

const PAT_TIPO = { equipe:'Bem da equipe', pessoal:'Bem pessoal', comodato:'Comodato' };
const PAT_COR = {
  equipe:   { nome:'azul',     rolo:'comum',    hex:'#10C0E0' },
  pessoal:  { nome:'amarelo',  rolo:'comum',    hex:'#FFD500' },
  comodato: { nome:'vermelho', rolo:'custodia', hex:'#FF2A1F' }
};
/* a palavra e a marca de estado da biblioteca */
const PAT_ESTADO = { ativo:['Ativo', 'aprovado'], pendente:['Aguardando aprovação', 'espera'], manutencao:['Em manutenção', 'andamento2'], perdido:['Perdido', 'vencido'],
  baixado:['Desfeito', 'cancelado'], recusado:['Recusado', 'recusado'] };
const PAT_MOV = { pendente:['Aguardando aprovação', 'espera'], aprovada:['Em andamento', 'andamento2'], recusada:['Recusada', 'recusado'],
  concluida:['Concluída', 'aprovado'], expirada:['Expirada', 'vencido'], cancelada:['Cancelada', 'cancelado'] };
const PAT_FORMA = { descarte:'Descarte', doacao:'Doação', devolucao:'Devolução ao proprietário', venda:'Venda', outro:'Outro' };
const PAT_TAMANHO = { grande:'10 × 6 cm', pequena:'2,5 × 1,5 cm' };
const PAT_CONSULTA = 'https://patrimonio.neurodynamics.dev';

/* As respostas das RPCs, em texto para quem usa. */
const PAT_MSG = {
  sem_foto:'Anexe uma foto do bem.', sem_danos:'Informe se o bem tem danos.',
  sem_proprietario:'Informe de quem é o bem pessoal.', comodato_incompleto:'Informe a organização proprietária, o número patrimonial e as instruções de guarda.',
  responsavel_duplo:'Escolha um responsável membro ou um externo, não os dois.', responsavel_invalido:'Responsável inválido.',
  principal_invalido:'O item principal não pode receber acessórios.', conjunto_tipos:'Um conjunto reúne bens do mesmo tipo.',
  principal_e_acessorio:'Este item já acompanha outro e não pode ser o principal.', acessorio_tem_conjunto:'Este item já tem acessórios e não pode acompanhar outro.',
  acessorio_em_outro_conjunto:'Este item já acompanha outro conjunto.', em_movimentacao:'O conjunto está em movimentação.',
  etiqueta_invalido:'Código de ID inválido.', etiqueta_invalida:'Código de ID inválido.',
  etiqueta_nao_encontrado:'Este código não foi gerado pelo SOMA.', etiqueta_inexistente:'Este código não foi gerado pelo SOMA.',
  etiqueta_em_uso:'Este ID já está em outro bem.', etiqueta_cor_errada:'A cor do ID não corresponde ao tipo do bem.',
  ja_tem_etiqueta:'O bem já tem ID.', sem_etiqueta:'O bem não tem ID.', sem_parte:'Informe a parte do bem que leva este ID.',
  id_de_outro_bem:'Este ID não é deste bem.', varios_ids:'O bem tem mais de um ID: escolha qual trocar.', sem_forma:'Escolha a forma do desfazimento.',
  desfeito:'O bem foi desfeito: só recebe comentários.', data_futura:'A data não pode ser futura.', validade_invalida:'A validade vem depois da calibração.',
  sem_texto:'Escreva o registro.', nao_aprovada:'O manifesto sai depois que a movimentação é aprovada.', ja_saiu:'A saída já foi registrada.',
  sem_saida:'Registre a saída antes do retorno.', sem_itens:'Escolha ao menos um bem.', item_ou_membro_invalido:'Confira os bens e as pessoas designadas.',
  fora_da_campanha:'Este bem não está nesta campanha.', sem_situacao:'Informe onde o bem está.', sem_conservacao:'Informe o estado de conservação.',
  sem_local:'Informe onde o bem foi encontrado.', sem_comentario:'Descreva o problema no comentário.',
  fora_de_aprovacao:'Esta solicitação já foi decidida.', proprio_cadastro:'O próprio cadastro é aprovado por outra pessoa da coordenação.',
  sem_motivo:'Informe o motivo.', pessoal:'Bem pessoal não passa por movimentação: o proprietário altera o local.',
  acessorio:'O acessório segue o bem principal.', ja_em_movimentacao:'O conjunto já tem uma movimentação em curso.',
  prazo_invalido:'O novo prazo deve ser posterior ao atual e de no máximo seis meses depois dele.', ja_solicitada:'Já há uma prorrogação aguardando aprovação.',
  fora_do_prazo:'A movimentação não está em andamento.', campanha_encerrada:'A campanha está encerrada.', item_alterado:'Os itens mudaram. Abra a lista de novo.',
  limite:'Muitos relatos recentes. Tente mais tarde.', etiqueta_estoque:'Este ID não está agregado a um bem.',
  etiqueta_comprometida:'Este ID foi dado como comprometido.', etiqueta_substituida:'Este ID foi trocado por outro.', etiqueta_retirada:'Este ID foi retirado do bem.',
  etiqueta_reservada:'O bem deste ID aguarda aprovação.'
};
const patErro = (data, error, padrao) => error ? new Error(`${padrao}: ${error.message}`)
  : new Error(PAT_MSG[data?.status] || (typeof motivoRPC === 'function' ? motivoRPC(data, null, padrao) : `${padrao} (${data?.status}).`));
async function patRpc(nome, args, padrao){
  const { data, error } = await sb.rpc(nome, args || {});
  if (error || data?.status !== 'ok') throw patErro(data, error, padrao || 'Não foi possível concluir');
  return data;
}

/* ---------------- o código do ID ----------------
   Letra, três números, duas letras e o dígito (K394TW-9), sem os
   caracteres que se confundem. A mesma conta do banco
   (patrimonio_codigo_normalizar) e do site de consulta. */
const PAT_L = 'ACEFHJKMNPRTWXY', PAT_D = '234679';
function patCodigoNormalizar(txt){
  const x = String(txt || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (!/^[ACEFHJKMNPRTWXY][234679]{3}[ACEFHJKMNPRTWXY]{2}[234679]$/.test(x)) return null;
  let s = 0;
  for (let i = 0; i < 6; i++) s += (i + 1) * ([0, 4, 5].includes(i) ? PAT_L : PAT_D).indexOf(x[i]);
  s %= 17;
  return s <= 5 && PAT_D[s] === x[6] ? `${x.slice(0, 6)}-${x[6]}` : null;
}
/* o que a pessoa digitou, já no formato (para o campo mostrar enquanto digita) */
const patCodigoMascara = txt => { const x = String(txt || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 7);
  return x.length > 6 ? `${x.slice(0, 6)}-${x[6]}` : x; };
const patCodigoNaRota = s => !!s && (/^[A-Z][0-9]{3}[A-Z]{2}-[0-9]$/i.test(s) || /^ND-\d{6}$/i.test(s));

/* ---------------- pequenos desenhos ---------------- */
const patEstadoHtml = (mapa, s) => { const x = mapa[s] || [s || 'Sem situação', 'rascunho']; return UI.estado(x[1], x[0]); };
const patStatus = s => patEstadoHtml(PAT_ESTADO, s);
const patData = d => d ? fmtD(d) : 'sem data';
const patNome = reg => pat.membros.find(x => Number(x.registro) === Number(reg))?.nome || '';
const patResp = i => i.responsavel_nome || patNome(i.responsavel_registro) || i.responsavel_externo || '';
/* a pessoa com foto, quando é da equipe */
const patPessoa = (reg, nome) => (reg && (state.membros || []).find(m => Number(m.registro) === Number(reg))) || (nome ? { nome } : null);
const patHref = i => `#/patrimonio/${i.registro || i.id}`;
const patPodeEditar = i => pat.gestor || (i.tipo === 'pessoal' && (i.criado_por === pat.eu || i.responsavel_registro === pat.eu)) || (i.estado === 'pendente' && i.criado_por === pat.eu);
/* a movimentação aprovada que ainda não saiu aguarda a saída */
const patEstadoMov = m => m.estado === 'aprovada' && !m.saida_em ? UI.estado('andamento1', 'Aprovada, aguarda a saída') : patEstadoHtml(PAT_MOV, m.estado);
const patFora = i => i.movimentacao?.estado === 'aprovada' && !!i.movimentacao.saida_em;
const patFoto = path => path ? sb.storage.from('patrimonio').getPublicUrl(path).data.publicUrl : '';
/* a cor física da etiqueta: não é cor de assunto, é a do rolo */
const patCorTag = tipo => `<span class="pat-cor" style="--c:${(PAT_COR[tipo] || PAT_COR.equipe).hex}" aria-hidden="true"></span>`;
const patMini = i => i.foto_path ? `<img class="pat-mini" src="${esc(patFoto(i.foto_path))}" alt="" loading="lazy">` : UI.quadro('patrimonio');
const patOpcoesMembro = vazio => [...(vazio ? [['', vazio]] : []), ...pat.membros.map(m => [m.registro, m.nome])];
const patIds = i => i.codigo ? `ID ${i.codigo}${(i.ids || []).length > 1 ? ` e mais ${i.ids.length - 1}` : ''}` : 'Sem ID';
const patMesesDepois = (iso, n) => { const [a, m, d] = iso.split('-').map(Number); const x = new Date(a, m - 1 + n, d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const patWhats = tel => { const d = String(tel || '').replace(/\D/g, ''); return d ? `https://wa.me/${d.length <= 11 ? '55' + d : d}` : ''; };

/* ---------------- o ID digitado: qual rolo pegar e a conferência ---------------- */
function patEtiquetaInstrucao(tipo){
  const c = PAT_COR[tipo];
  return `<div class="n-miolo pat-rolo" style="--c:${c.hex}"><span class="pat-rolo-amostra" aria-hidden="true"></span><div>
    <b>Pegue um ID ${c.nome}.</b>
    <small>${PAT_TAMANHO.grande}, ou ${PAT_TAMANHO.pequena} em objeto pequeno.</small></div></div>`;
}
const PAT_AJUDA_ID = 'Uma letra, três números, duas letras, hífen e dígito. As letras B, D, G, I, L, O, Q, S, U, V e Z e os números 0, 1, 5 e 8 não são usados.';
const patCampoId = (rotulo = 'Código escrito no ID', id = 'pat-m-etq', st = 'pat-m-st', op = {}) => `<div class="fld"><div class="n-tit"><label for="${id}">${rotulo}</label>${UI.info(PAT_AJUDA_ID, 'Formato do código')}</div>
    <input id="${id}" class="pat-etq-input" value="${esc(op.valor || '')}" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" aria-describedby="${st}"${op.parado ? ' disabled' : ''}>
    <p class="pat-etq-st" id="${st}" aria-live="polite"></p></div>`;
/* O campo de código: formata enquanto digita, confere o dígito aqui e,
   com o dígito certo, pergunta ao banco se o ID existe, está livre
   e é da cor certa. */
function patEtiquetaCampo(inp, tipo, stSel){
  if (!inp) return;
  let tempo = null, seq = 0;
  const st = document.querySelector(stSel);
  const mostra = (cls, txt) => { st.className = `pat-etq-st ${cls}`; st.textContent = txt; inp.dataset.ok = cls === 'ok' ? '1' : ''; };
  const confere = async () => {
    const bruto = inp.value.replace(/[^0-9A-Z]/gi, '');
    if (!bruto) return mostra('', '');
    if (bruto.length < 7) return mostra('', `${7 - bruto.length} ${7 - bruto.length === 1 ? 'caractere' : 'caracteres'} a mais.`);
    const cod = patCodigoNormalizar(bruto);
    if (!cod) return mostra('err', 'Código inválido: confira cada caractere.');
    const n = ++seq; mostra('', 'Conferindo…');
    const { data, error } = await sb.rpc('patrimonio_etiqueta_verificar', { p_codigo:cod, p_tipo:tipo });
    if (n !== seq) return;
    if (error) return mostra('err', `Não foi possível conferir: ${error.message}`);
    const s = data?.status;
    if (s === 'ok') return mostra('ok', `ID ${cod} livre${data.tamanho ? `, ${PAT_TAMANHO[data.tamanho]}` : ''}.`);
    if (s === 'cor_errada') return mostra('err', tipo === 'comodato' ? 'Este código é de ID azul ou amarelo. Pegue um vermelho.' : 'Este código é de ID vermelho. Pegue um do rolo comum.');
    if (s === 'em_uso') return mostra('err', 'Este ID já está em outro bem.');
    if (s === 'nao_encontrado') return mostra('err', 'O dígito confere, mas este código não foi gerado pelo SOMA. Confira o ID.');
    mostra('err', PAT_MSG['etiqueta_' + s] || 'Código inválido.');
  };
  inp.addEventListener('input', () => { const p = inp.selectionStart === inp.value.length; inp.value = patCodigoMascara(inp.value);
    if (p) inp.setSelectionRange(inp.value.length, inp.value.length); clearTimeout(tempo); tempo = setTimeout(confere, 250); });
  confere();
}

/* ---------------- a janela de uma ação e o que vem depois dela ---------------- */
const patModal = (titulo, corpo, acao, rotulo, perigo) => abreModal(`<h3>${titulo}</h3>${corpo}<div class="n-acoes"><button type="button" class="btn" onclick="fechaModal()">Cancelar</button>
  <button type="button" class="btn ${perigo ? 'perigo solid' : 'solid'}" id="pat-modal-ok" onclick="${acao}">${rotulo}</button></div>`, false, true);
const patCheck = (id, texto, marcado, extra = '') => `<label class="pat-check"><input id="${id}" type="checkbox"${marcado ? ' checked' : ''}${extra}> ${texto}</label>`;
async function patAcao(fn, ok, destino){
  const bt = $('#pat-modal-ok'); if (bt) bt.disabled = true;
  try { const d = await fn(); fechaModal(); if (ok) toast(typeof ok === 'function' ? ok(d) : ok); if (destino !== null) await pagePatrimonio(...[].concat(destino ?? '')); return d; }
  catch (e){ falha(e, 'Não foi possível concluir'); if (bt) bt.disabled = false; }
}
const patRota = i => [i.registro || i.id];

/* ---------------- carregar e abrir ---------------- */
async function patCarregar(){
  const d = await patRpc('patrimonio_listar', {}, 'Não foi possível carregar o inventário');
  pat.itens = d.itens || []; pat.membros = d.membros || []; pat.gestor = !!d.gestor; pat.eu = d.eu; pat.alertas = d.alertas || 0; pat.conferencias = d.conferencias || 0;
}
async function patParte(p){
  const [modulo, fn] = PAT_PARTES[p];
  if (typeof window[fn] !== 'function') await carregarModulo(modulo);
}
const patSecoes = atual => UI.secoes([
  ['', 'Inventário', '#/patrimonio'],
  ['movimentacoes', 'Movimentações', '#/patrimonio/movimentacoes'],
  ['inventario', 'Campanhas', '#/patrimonio/inventario', pat.conferencias],
  ...(pat.gestor ? [
    ['aprovacoes', 'Aprovações', '#/patrimonio/aprovacoes', pat.itens.filter(i => i.estado === 'pendente').length],
    ['alertas', 'Relatos', '#/patrimonio/alertas', pat.alertas],
    ['etiquetas', 'Impressão de IDs', '#/patrimonio/etiquetas']] : [])
], atual, 'Patrimônio');
const patTopo = (titulo, atual, extra = {}) => UI.cab({ titulo, ...extra }) + patSecoes(atual);

const patAqui = vez => vez === pat.vez && /^#\/patrimonio(\/|$|\?)/.test(location.hash);
async function pagePatrimonio(sub, sub2){
  const vez = ++pat.vez, lista = !sub, ficha = sub && !['novo', 'movimentacoes', 'inventario', 'aprovacoes', 'alertas', 'etiquetas'].includes(sub);
  if (!pat.itens.length || ficha || lista && !$('#n-tab-pat-itens')) $('#main').innerHTML = UI.cab({ titulo:'Patrimônio' }) + UI.esqueleto(5);
  const partes = sub === 'novo' || sub2 === 'editar' ? ['cadastro'] : sub === 'movimentacoes' || sub === 'inventario' ? ['movimentos'] : ['aprovacoes', 'alertas', 'etiquetas'].includes(sub) ? ['coordenacao', 'ficha'] : ficha ? ['ficha'] : [];
  try { await Promise.all([patCarregar(), ...partes.map(patParte)]); }
  catch (e){
    if (!patAqui(vez)) return;
    $('#main').innerHTML = UI.cab({ titulo:'Patrimônio' }) + UI.nota('erro', `<p><b>O patrimônio não carregou.</b> ${esc(e.message)}</p><p><button type="button" class="btn ghost mini" onclick="pagePatrimonio(${esc(JSON.stringify(sub || ''))}${sub2 ? `, ${esc(JSON.stringify(sub2))}` : ''})">Tentar de novo</button></p>`);
    return;
  }
  if (!patAqui(vez)) return;
  if (!sub) return patLista();
  if (sub === 'novo') return patNovo();
  if (sub === 'movimentacoes') return patMovimentacoes();
  if (sub === 'inventario') return sub2 === 'nova' && pat.gestor ? patCampanhaNova() : patCampanhas();
  if (!ficha && !pat.gestor){
    $('#main').innerHTML = patTopo('Patrimônio', '') + UI.vazio({ titulo:'Página exclusiva do NRO_COORD_OFFICE.', acaoHtml:'<a class="btn ghost" href="#/patrimonio">Ver o inventário</a>' }); return;
  }
  if (sub === 'aprovacoes') return patAprovacoes();
  if (sub === 'alertas') return patAlertas();
  if (sub === 'etiquetas') return patEtiquetas();
  const cod = patCodigoNaRota(sub) ? (patCodigoNormalizar(sub) || sub.toUpperCase()) : null;
  const reg = /^PAT-\d+$/i.test(sub) ? sub.toUpperCase() : null;
  const item = pat.itens.find(x => x.id === sub || (reg && x.registro === reg) || (cod && (x.codigo === cod || (x.ids || []).some(e => e.codigo === cod))));
  if (!item){
    $('#main').innerHTML = UI.cab({ voltar:['Inventário', '#/patrimonio'], titulo:'Bem não encontrado' }) +
      UI.vazio({ titulo: cod ? `Nenhum bem com o ID ${cod}` : reg ? `Nenhum bem com o registro ${reg}` : 'Nenhum bem com este endereço', acaoHtml:'<a class="btn ghost" href="#/patrimonio">Ver o inventário</a>' });
    return;
  }
  if (sub2 === 'editar') return patEditar(item);
  return patItem(item);
}

/* ============================================================
   INVENTÁRIO
   Uma linha por bem: o que é, com quem está e onde. O acessório vem
   logo abaixo do principal. O que foi desfeito sai da lista e fica no
   seu próprio recorte.
   ============================================================ */
const patOndeTexto = i => patFora(i) ? i.movimentacao.local_destino : i.local || '';
const patComQuem = i => patFora(i) ? i.movimentacao.responsavel || patResp(i) : patResp(i);
function patTrocarVer(v){ pat.ver = v; patLista(); document.querySelector('#pat-ver [aria-pressed="true"]')?.focus({ preventScroll:true }); }
function patLista(){
  const desfeitos = pat.itens.filter(i => i.estado === 'baixado'), dentro = pat.itens.filter(i => i.estado !== 'baixado');
  if (!desfeitos.length) pat.ver = 'inventario';
  const linhas = pat.ver === 'desfeitos' ? desfeitos : dentro, ids = new Set(linhas.map(i => i.id)), pend = dentro.filter(i => i.estado === 'pendente').length;
  const avisos = pat.gestor ? [pend && `${pend} ${pend === 1 ? 'cadastro aguarda' : 'cadastros aguardam'} aprovação. <a href="#/patrimonio/aprovacoes">Revisar</a>`,
    pat.alertas && `${pat.alertas} ${pat.alertas === 1 ? 'relato da consulta pública aguarda' : 'relatos da consulta pública aguardam'} tratamento. <a href="#/patrimonio/alertas">Abrir</a>`].filter(Boolean) : [];
  $('#main').innerHTML = patTopo('Patrimônio', '', { acoes:[`<a class="btn solid" href="#/patrimonio/novo">${UI.ic('mais')}Registrar bem</a>`] })
    + (avisos.length ? UI.nota('atencao', avisos.map(a => `<p>${a}</p>`).join('')) : '')
    + UI.tabela({ id:'pat-itens', rotulo:'Inventário', linhas, chave:i => i.id, nomeDe:i => i.descricao, conta:['bem', 'bens'], porVez:80, href:patHref, ordem:['descricao', 1],
      pai:i => i.principal_id && ids.has(i.principal_id) ? i.principal_id : null, apagada:i => i.estado === 'baixado' || i.estado === 'recusado',
      busca:{ exemplo:'Descrição, registro, ID, local ou pessoa', texto:i => [i.descricao, i.registro, ...(i.ids || []).map(x => x.codigo), i.local, patOndeTexto(i), patResp(i), patComQuem(i), i.organizacao_proprietaria, i.numero_patrimonio].join(' ') },
      filtros:[{ chave:'tipo', nome:'Tipo', opcoes:Object.entries(PAT_TIPO), valor:i => i.tipo },
        ...(pat.ver === 'desfeitos' ? [] : [{ chave:'situacao', nome:'Situação', opcoes:[['ativo', 'Ativos'], ['fora', 'Fora do lugar'], ['pendente', 'Aguardando aprovação'], ['manutencao', 'Em manutenção'], ['perdido', 'Perdidos'], ['sem_etiqueta', 'Sem ID'], ['meus', 'Comigo']],
          passa:(i, v) => v === 'sem_etiqueta' ? !i.codigo : v === 'fora' ? patFora(i) : v === 'meus' ? Number(i.responsavel_registro) === Number(pat.eu) : i.estado === v }])],
      extraHtml:desfeitos.length ? `<div id="pat-ver">${UI.recorte([['inventario', 'No inventário'], ['desfeitos', `Desfeitos (${desfeitos.length})`]], pat.ver, 'patTrocarVer', 'O que mostrar')}</div>` : '',
      colunas:[
        { chave:'descricao', nome:'Bem', cel:'nome', valor:i => i.descricao, html:i => `<span class="pat-bem">${patMini(i)}<span><b>${esc(i.descricao)}</b><small>${patCorTag(i.tipo)}${esc([PAT_TIPO[i.tipo], i.acessorios?.length ? `${i.acessorios.length} ${i.acessorios.length === 1 ? 'acessório' : 'acessórios'}` : '', i.principal && !ids.has(i.principal_id) ? `acompanha ${i.principal.descricao}` : ''].filter(Boolean).join(', '))}</small></span></span>` },
        { chave:'registro', nome:'Registro', largura:'180px', valor:i => i.registro || '', html:i => `<span class="pat-codigo">${esc(i.registro || '')}</span><small class="pat-sub">${esc(patIds(i))}</small>` },
        { chave:'quem', nome:'Com quem está', cel:'rot', valor:patComQuem, html:i => { const n = patComQuem(i); return n ? UI.pessoa(patPessoa(patFora(i) ? null : i.responsavel_registro, n), false, 'p') : '<span class="dim">Sem responsável</span>'; } },
        { chave:'onde', nome:'Onde está', cel:'rot', valor:patOndeTexto, html:i => patFora(i) ? `${esc(patOndeTexto(i))}<small class="pat-sub">volta até ${patData(i.movimentacao.prazo_ate)}</small>` : i.local ? esc(i.local) : '<span class="dim">Sem local</span>' },
        { chave:'estado', nome:'Situação', largura:'190px', cel:'fim', valor:i => (PAT_ESTADO[i.estado] || [i.estado])[0], html:i => (patFora(i) ? UI.estado('andamento2', 'Em movimentação') : patStatus(i.estado)) + (i.alertas ? ` ${UI.estado('espera', 'Relato')}` : '') }],
      vazio:pat.itens.length ? { titulo:'Nenhum bem com esta busca.' } : { titulo:'Nenhum bem registrado.', acaoHtml:'<a class="btn ghost" href="#/patrimonio/novo">Registrar bem</a>' } });
}

/* ============================================================
   BUSCA GLOBAL
   ============================================================ */
registrarBusca({ fonte:'patrimonio', rotulo:'Patrimônio', buscar: termo => {
  const q = norm(termo);
  return pat.itens.filter(i => [i.registro, ...(i.ids || []).map(x => x.codigo), i.descricao, i.local].some(x => norm(x).includes(q))).slice(0, 8)
    .map(i => ({ titulo:`${i.registro ? i.registro + ' ' : ''}${i.descricao}`, sub:`${PAT_TIPO[i.tipo]}, ${i.codigo ? `ID ${i.codigo}, ` : ''}${i.local || 'sem local'}`, href:patHref(i), peso:10 }));
} });
