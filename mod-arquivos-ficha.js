/* ============================================================
   ARQUIVOS · A FICHA
   A tela de um arquivo: em que ponto está, o que ele é, onde é usado, com
   quem se relaciona, tudo o que aconteceu e quem lê. Daqui saem o envio de
   uma versão, a revisão, o obsoleto, o anexo e as relações.

   Usa de mod-arquivos.js: arq, arqCarregar, arqParte e as palavras de lá.
   ============================================================ */
async function arqTela(codigo, modo){
  const vez = arq.vez;
  let r = arq.rol.find(x => x.codigo === codigo);
  if (!r){ await arqCarregar(true); r = arq.rol.find(x => x.codigo === codigo); }
  if (!r){
    $('#main').innerHTML = UI.cab({ voltar:['Arquivos', '#/arquivos'], titulo:codigo })
      + UI.vazio({ titulo:'Nenhum arquivo com este código.', acaoHtml:'<a class="btn ghost" href="#/arquivos">Ver os arquivos</a>' });
    return;
  }
  const [revs, evs, comoPai, comoFilho, ler, editar] = await Promise.all([
    sb.from('doc_revisoes').select('*').eq('arquivo_id', r.id).order('enviado_em'),
    sb.from('doc_eventos').select('*').eq('arquivo_id', r.id).order('criado_em'),
    sb.from('doc_relacoes').select('*').eq('pai_id', r.id),
    sb.from('doc_relacoes').select('*').eq('filho_id', r.id),
    sb.rpc('doc_pode_ler',    { p_arquivo: r.id }),
    sb.rpc('doc_pode_editar', { p_arquivo: r.id })
  ]);
  const t = {
    r, revs: revs.data || [], evs: evs.data || [],
    filhos: (comoPai.data || []).map(x => arq.rol.find(a => a.id === x.filho_id)).filter(Boolean),
    pais:   (comoFilho.data || []).map(x => arq.rol.find(a => a.id === x.pai_id)).filter(Boolean),
    ler: !!ler.data, editar: !!editar.data, irmaos: [], tplRevs: [], podeRevisar: false
  };
  if (t.pais.length){
    const ir = await sb.from('doc_relacoes').select('*').in('pai_id', t.pais.map(p => p.id));
    t.irmaos = [...new Set((ir.data || []).map(x => x.filho_id))].filter(id => id !== r.id)
      .map(id => arq.rol.find(a => a.id === id)).filter(Boolean);
  }
  if (r.template_id){
    const tr = await sb.from('doc_revisoes').select('id,rev,estado,enviado_nome,enviado_em,revisor_nome,revisado_em')
      .eq('arquivo_id', r.template_id);
    t.tplRevs = (tr.data || []).filter(v => ['aprovada', 'substituida'].includes(v.estado));
  }
  t.pend = t.revs.find(v => v.estado === 'pendente') || null;
  if (t.pend){ const pr = await sb.rpc('doc_pode_revisar', { p_revisao: t.pend.id }); t.podeRevisar = !!pr.data; }
  t.vigente = [...t.revs].reverse().find(v => v.estado === 'aprovada') || null;
  if (r.pn != null && arqFormulario(r) && t.editar){
    const rs = await sb.from('doc_formulario_rascunhos').select('atualizado_em,atualizado_nome').eq('arquivo_id', r.id).maybeSingle();
    t.rascunho = rs.error ? null : rs.data;
  }
  if (!arqAqui(vez)) return;
  arq.tela = t;
  if (modo === 'escrever') return arqEscrever();
  arqDesenharTela();
}
/* Escrever o PN no portal: o editor é o mod-formularios, que desce na
   primeira vez. Série sem formulário (ou a cabeça) volta para a tela. */
async function arqEscrever(){
  const t = arq.tela;
  if (t.r.pn == null || !arqFormulario(t.r)){
    history.replaceState(null, '', location.pathname + '#/arquivos/' + t.r.codigo);
    return arqDesenharTela();
  }
  if (typeof frmEscrever !== 'function'){
    try { await carregarModulo('formularios'); }
    catch(e){
      $('#main').innerHTML = UI.cab({ voltar:[t.r.codigo, '#/arquivos/' + t.r.codigo], titulo:'Não carregou' }) + UI.nota('erro', `O formulário não carregou: ${esc(e.message)}. Recarregue a página.`);
      return;
    }
  }
  frmEscrever(t, { depois: () => arqCarregar(true) });
}

/* o que esta pessoa pode fazer agora: a mais importante fica cheia, uma só */
function arqTelaAcoes(t){
  const r = t.r, p = t.pend, v = t.vigente, a = [], fechado = r.natureza === 'registro' && !!v, vivo = t.editar && r.status !== 'obsoleto' && !p && !fechado, escreve = r.pn != null && !!arqFormulario(r);
  let cheio = !(p && t.podeRevisar);
  const cls = () => { const c = cheio ? 'btn solid' : 'btn ghost'; cheio = false; return c; };
  const enviar = r.natureza === 'registro' ? 'Enviar o registro' : (r.rev_vigente || t.revs.some(x => x.estado === 'aprovada')) ? 'Enviar nova revisão' : 'Enviar a primeira versão';
  if (v?.caminho && t.ler) a.push(`<button type="button" class="${cls()}" onclick="arqBaixar('${v.id}')">${UI.ic('baixar')}Baixar ${v.rev ? 'a Rev. ' + esc(v.rev) : 'o registro'}</button>`);
  if (escreve && vivo) a.unshift(`<a class="${cls()}" href="#/arquivos/${esc(r.codigo)}/escrever">${UI.ic('escrever')}${t.rascunho ? 'Continuar escrevendo' : 'Escrever no portal'}</a>`);
  if (vivo) a.unshift(`<button type="button" class="${cls()}" onclick="arqModalEnviar()">${UI.ic('subir')}${escreve ? (r.natureza === 'registro' ? 'Enviar arquivo pronto' : 'Enviar revisão pronta') : enviar}</button>`);
  if (arqTelaMenuItens(t).length) a.push(`<button type="button" class="n-bic" aria-label="Mais ações" onclick="NRO.menu(this, arqTelaMenuItens(arq.tela))">${UI.ic('opcoes')}</button>`);
  return a;
}
function arqTelaMenuItens(t){
  const r = t.r, souEmissor = gruposEfetivos(arqEu()).has(arqGrupoNome(arqEmissor(r.prefixo)?.grupo_id)), cab = arq.rol.find(x => x.serie_id === r.serie_id && x.pn == null)?.codigo || '';
  return [t.editar && { texto:'Título e template', icone:'editar', fazer:arqModalEditar },
    t.vigente && !t.vigente.caminho && docGestor() && { texto:'Anexar o arquivo desta revisão', icone:'anexo', fazer:() => arqModalAnexar(t.vigente.id) },
    docGestor() && { texto:'Configurar a série', icone:'ajustes', href:'#/arquivos/config/serie-' + cab },
    r.status === 'obsoleto' && docGestor() && { texto:'Reativar', icone:'desfazer', fazer:arqReativar },
    ...(r.status !== 'obsoleto' && (docGestor() || souEmissor) ? ['-', { texto:'Tornar obsoleto', icone:'arquivar', perigo:true, fazer:arqModalObsoleto }] : [])].filter(Boolean);
}
function arqDesenharTela(){
  const t = arq.tela, r = t.r, tpl = r.natureza === 'template', e = arqEmissor(r.prefixo), pj = arqProjeto(r.projeto_id);
  const cabeca = r.pn != null ? arq.rol.find(x => x.serie_id === r.serie_id && x.pn == null) : null;
  $('#main').innerHTML = `<div class="arq-folha${tpl ? ' tpl' : ''}">${UI.cab({ titulo:arqNome(r), acoes:arqTelaAcoes(t),
      trilha:[['Arquivos', '#/arquivos'], [`NRO-${r.prefixo} ${arqCurto(e?.nome || '')}`.trim(), '#/arquivos/' + r.prefixo], ...(cabeca ? [[cabeca.codigo, '#/arquivos/' + cabeca.codigo]] : []), [r.codigo]],
      meta:[`<span class="n-cod">${esc(r.codigo)}</span>`, arqEstado(r.status), `<span class="n-tag">${esc(arqNatureza(r))}</span>`, `<span class="n-tag">${esc(ARQ_SUBTIPOS[r.subtipo] || r.subtipo)}</span>`, arqClasse(r.classe),
        pj ? `<a class="arq-pj" href="#/projetos/${esc(pj.codigo)}">${logoProjeto(pj.logo_semente, 16, pj.nome)}${esc(pj.nome)}</a>` : ''].filter(Boolean) })}
    <div class="n-superficie arq-etapas">${arqEtapasHTML(t)}</div>
    <div class="n-objeto"><div class="arq-main">${arqPendenteHTML(t)}${arqPrincipalHTML(t)}</div>
      <aside class="n-lateral arq-lado">${arqLadoHTML(t)}</aside></div></div>`;
  arqParte('acesso').then(ok => { const el = $('#arq-acesso'); if (ok && el && arq.tela === t) el.innerHTML = arqAcessoLado(r.prefixo, r.sn, r); });
}

/* Rascunho, em revisão, ativo. Um arquivo ativo com revisão nova pendente
   está nos dois lugares ao mesmo tempo, e a barra diz isso: "em revisão" é
   o agora, e "ativo" fica feito com a revisão que segue valendo. O
   obsoleto só aparece quando é o caso. */
function arqEtapasHTML(t){
  const r = t.r, p = t.pend, ultima = [...t.revs].reverse().find(v => v.estado !== 'cancelada');
  const agora = r.status === 'obsoleto' ? 3 : p ? 1 : r.status === 'ativo' ? 2 : 0;
  const texto = [agora === 0 ? (ultima?.estado === 'devolvida' ? 'A última versão voltou para ajuste' : 'Sem versão enviada') : 'Criado em ' + fmtD(r.criado_em),
    p ? `${p.rev ? 'Rev. ' + p.rev : 'O registro'} com ${arqRevisores(r)}` : '',
    r.status === 'obsoleto' ? '' : r.rev_vigente ? `Rev. ${r.rev_vigente} ${p ? 'segue em vigor' : 'em vigor'}` : r.status === 'ativo' ? 'Registro aprovado' : '', r.obsoleto_motivo || ''];
  return UI.caminho(['Rascunho', 'Em revisão', 'Ativo', ...(agora === 3 ? ['Obsoleto'] : [])].map((nome, i) => ({ nome, texto:texto[i],
    situacao:i === agora ? (i === 3 ? 'parou' : i === 2 ? 'feito' : 'agora') : i < agora || (i === 2 && p && r.status === 'ativo') ? 'feito' : 'falta' })), 'Em que ponto está');
}

/* a versão que espera decisão vem antes de tudo */
function arqPendenteHTML(t){
  const r = t.r, p = t.pend; if (!p) return '';
  const f = !!p.rev;
  return `<section class="n-secao arq-pendente"><div class="n-secao-topo"><h2>${f ? 'Rev. ' + esc(p.rev) : 'O registro'} aguarda revisão</h2>${UI.estado('espera', UI.quando(p.enviado_em))}</div>
    <p>${f ? 'Enviada' : 'Enviado'} por ${esc(p.enviado_nome || 'alguém da equipe')} em ${fmtDT(p.enviado_em)}. Revisão: <b>${esc(arqRevisores(r))}</b>.</p>
    ${p.mudancas ? `<div class="n-miolo"><b>Mudanças</b><p>${esc(p.mudancas)}</p></div>` : ''}
    ${t.podeRevisar || p.enviado_por === state.perfil?.registro || docGestor() ? `<div class="n-acoes">
      ${t.podeRevisar ? `<button type="button" class="btn confirma" onclick="arqModalDecidir('aprovar')">Aprovar</button><button type="button" class="btn ghost" onclick="arqModalDecidir('devolver')">Devolver com parecer</button>
        ${p.caminho ? `<button type="button" class="btn ghost" onclick="arqBaixar('${p.id}')">${UI.ic('baixar')}Baixar para revisar</button>` : ''}` : ''}
      ${p.enviado_por === state.perfil?.registro || docGestor() ? '<button type="button" class="btn" onclick="arqCancelarEnvio()">Retirar o envio</button>' : ''}</div>` : ''}</section>`;
}

/* O que é este arquivo, nos três eixos da NRO-PUB-001: template ou
   arquivo real; integrante de uma série (com PN) ou arquivo único; e
   se pode ser alterado (documento revisa, registro não; o template
   de registros, sim). A frase é a da coluna ao lado do título. */
function arqOQueEHTML(r, nasce){
  const est = arqEstrutura(r), E = ARQ_ESTRUTURAS[est];
  const cab = r.pn != null ? arq.rol.find(x => x.serie_id === r.serie_id && x.pn == null) : r;
  const npn = arq.rol.filter(x => x.serie_id === r.serie_id && x.pn != null).length;
  const tpl = r.natureza === 'template', reg = r.natureza === 'registro';
  const eixo = (rot, val, dt) => `<div class="n-miolo eixo"><small>${rot}</small><b>${val}</b>${dt ? `<span>${dt}</span>` : ''}</div>`;
  const oQue = tpl
    ? eixo('Natureza', 'Template', '')
    : eixo('Natureza', 'Arquivo real', r.pn != null ? `Do template ${esc(cab?.codigo || '')}${r.template_rev ? ', Rev. ' + esc(r.template_rev) : ''}.`
        : r.template_id ? `Sobre o modelo ${esc(r.template_codigo || '')}.` : 'Sem template.');
  const naSerie = r.pn != null
    ? eixo('Série', `Integrante, PN ${r.pn}`, `${arqConta(npn, 'PN', 'PNs')} na série ${esc(cab?.codigo || '')}.`)
    : tpl && est !== 'avulso'
      ? eixo('Série', 'Cabeça, sem PN', arqPnOrigem(r) ? 'PNs fora do rol.' : npn ? `${arqConta(npn, est === 'registros' ? 'registro' : 'documento', est === 'registros' ? 'registros' : 'documentos')} na série.` : 'Nenhum PN.')
      : eixo('Série', 'Arquivo único, sem PN', '');
  const muda = reg
    ? eixo('Alteração', 'Sem revisão', 'Registro aprovado não se altera.')
    : tpl ? eixo('Alteração', 'Com revisão', est === 'registros' ? 'Só do template: os registros não se alteram.' : '')
      : eixo('Alteração', 'Com revisão', r.pn != null ? 'Independente dos outros PNs.' : '');
  return UI.secao({ titulo:'Classificação', info:est === 'avulso' ? `${E.rot}: sem estrutura na NRO-PUB-001.` : `Estrutura da série${r.pn != null ? ' ' + (cab?.codigo || '') : ''} na NRO-PUB-001: “${E.frase}”.`,
    corpoHtml:`<div class="arq-oque">${oQue}${naSerie}${muda}</div>${nasce}` });
}

function arqPrincipalHTML(t){
  const r = t.r, tplLinha = r.template_id ? arq.rol.find(x => x.id === r.template_id) : null;
  /* de qual template nasceu */
  let nasce = '';
  if (tplLinha){
    const velho = r.template_rev && tplLinha.rev_vigente && r.template_rev !== tplLinha.rev_vigente;
    nasce = UI.lista([UI.item({ classe:'arq-nasce', href:'#/arquivos/' + tplLinha.codigo, iconeHtml:arqQuadro(tplLinha), fimHtml:UI.ic('ir', 'n-seta'),
      tituloHtml:`Feito sobre o template ${esc(tplLinha.codigo)}${r.template_rev ? `, Rev. ${esc(r.template_rev)}` : ''}`,
      detalheHtml:`${esc(arqNome(tplLinha))}${velho ? `. <span class="arq-velho">Template em vigor: Rev. ${esc(tplLinha.rev_vigente)}.</span>` : ''}` })]);
  }
  let h = arqOQueEHTML(r, nasce);
  /* template: onde é usado. Na série com PN, o uso são os PNs dela, uma
     lista só, com a revisão do template que cada um usou; outro arquivo
     que diga ter sido feito sobre ele vem à parte. */
  if (r.natureza === 'template'){
    const subUso = u => `${u.projeto_codigo ? 'Projeto ' + esc(u.projeto_nome || u.projeto_codigo) + ', ' : ''}${
      u.template_rev ? 'usa a Rev. ' + esc(u.template_rev) : 'revisão do template não informada'}${
      u.template_rev && r.rev_vigente && u.template_rev !== r.rev_vigente ? `, <span class="arq-velho">anterior à ${esc(r.rev_vigente)}</span>` : ''}`;
    const tabela = (id, lista, rotulo) => arqTabela(id, lista, { compacta:true, sub:subUso, rotulo });
    const outros = arq.rol.filter(x => x.template_id === r.id && x.serie_id !== r.serie_id), origem = arqPnOrigem(r), frmDef = arqFormulario(r);
    if (r.multiplo && origem){
      /* as declarações: os PNs não moram no rol, e nenhum se cria aqui */
      const onde = /Declaração de vínculo/i.test(origem) ? ['#/servicos/declaracao', 'Declaração de vínculo']
        : /Eventos/i.test(origem) ? ['#/servicos/eventos', 'Eventos e participações'] : ['#/servicos', 'Serviços'];
      h += UI.secao({ titulo:'PNs da série', corpoHtml:`<div class="n-miolo arq-pn-origem"><p>${esc(origem)}</p><a class="btn ghost mini" href="${onde[0]}">Abrir ${esc(onde[1])}</a></div>` });
    } else if (r.multiplo){
      const pns = arq.rol.filter(x => x.serie_id === r.serie_id && x.pn != null).sort((a, b) => a.pn - b.pn);
      h += UI.secao({ id:'arq-usos', titulo:`PNs da série (${pns.length})`,
        acaoHtml:arqPossoCriar(r) && r.status !== 'obsoleto' ? `<button type="button" class="btn ghost mini" onclick="arqModalNovoPN('${r.serie_id}')">${UI.ic('mais')}Novo PN</button>` : '',
        corpoHtml:`${frmDef ? `<p class="n-ajuda arq-frm-nota">Escritos no portal${r.rev_vigente ? ', na Rev. ' + esc(r.rev_vigente) : ''}.
          ${frmDef.rev && r.rev_vigente && frmDef.rev !== r.rev_vigente ? `<b class="arq-velho">Formulário feito para a Rev. ${esc(frmDef.rev)}: o PMO precisa conferir.</b>` : ''}</p>` : ''}
        ${pns.length ? tabela('pns', pns, 'PNs da série') : UI.vazio({ texto:'Nenhum PN na série.' })}` });
    }
    if (!r.multiplo || outros.length)
      h += UI.secao({ id:r.multiplo ? 'arq-outros' : 'arq-usos', titulo:`${r.multiplo ? 'Outros usos' : 'Usos'} (${outros.length})`,
        corpoHtml:outros.length ? tabela('usos', outros, 'Feitos sobre este template') : UI.vazio({ texto:'Nenhum arquivo feito sobre este template.' }) });
  }
  h += UI.secao({ titulo:'Relações', info:'Ao revisar um arquivo, quem envia confere o pai e os filhos dele.', acaoHtml:t.editar ? `<span class="n-acoes arq-rel-acoes"><button type="button" class="btn ghost mini" onclick="arqModalRelacao('pai')">${UI.ic('mais')}Pai</button>
      <button type="button" class="btn ghost mini" onclick="arqModalRelacao('filho')">${UI.ic('mais')}Filho</button></span>` : '', corpoHtml:arqRelacoesHTML(t) });
  h += UI.secao({ titulo:'Histórico', corpoHtml:t.ler ? arqLogHTML(t)
    : `<p class="n-ajuda">Restrito, classe ${ARQ_CLASSES[r.classe][0].toLowerCase()}: ${ARQ_CLASSES[r.classe][1]}.</p>` });
  return h;
}

/* ---------------- relações: pais em cima, o arquivo no meio, filhos embaixo ---------------- */
function arqNo(x, o = {}){
  if (!x) return '';
  const tira = o.tirar ? `<button type="button" class="n-bic" aria-label="Desfazer a relação com ${esc(x.codigo)}" onclick="arqTirarRelacao('${o.tirar[0]}', '${o.tirar[1]}')">${UI.ic('fechar', 'p')}</button>` : '';
  const dentro = `${arqQuadro(x)}<span class="tx"><span class="cd">${esc(x.codigo)}${x.rev_vigente ? ', Rev. ' + esc(x.rev_vigente) : ''}</span><span class="tt">${esc(arqNome(x))}</span></span>`;
  return `<div class="n-miolo arq-no${o.foco ? ' foco' : ''}${x.status === 'obsoleto' ? ' obs' : ''}">${o.foco ? dentro : `<a href="#/arquivos/${esc(x.codigo)}" title="${esc(x.codigo)} ${esc(arqNome(x))}">${dentro}</a>`}${tira}</div>`;
}
function arqRelacoesHTML(t){
  const r = t.r;
  if (!t.pais.length && !t.filhos.length) return `<p class="n-ajuda">Nenhuma relação.</p>`;
  const tira = (pai, filho) => t.editar ? [pai, filho] : null;
  const nivel = (rot, itens) => `<div class="arq-nivel"><small>${rot}</small><div class="fila">${itens.join('')}</div></div>`;
  return `<div class="arq-rel">
    ${t.pais.length ? nivel(t.pais.length > 1 ? 'Pais' : 'Pai', t.pais.map(p => arqNo(p, { tirar: tira(p.id, r.id) }))) : ''}
    ${nivel('Este arquivo', [arqNo(r, { foco:true })])}
    ${t.filhos.length ? nivel(t.filhos.length > 1 ? 'Filhos' : 'Filho', t.filhos.map(f => arqNo(f, { tirar: tira(r.id, f.id) }))) : ''}
    ${t.irmaos.length ? nivel('Irmãos, filhos do mesmo pai', t.irmaos.map(x => arqNo(x))) : ''}</div>`;
}

/* ---------------- o que aconteceu ----------------
   Na ordem em que aconteceu: o template (na revisão usada), a criação
   deste arquivo, cada versão enviada e o que se decidiu sobre ela, e o
   resto (relações, obsoleto, grupo revisor). */
const ROT_EVENTO = {
  relacionou:'Relação criada:', desrelacionou:'Relação desfeita:', obsoletou:'Tornado obsoleto:',
  reativou:'Reativado', anexou:'Arquivo anexado à revisão importada:', revisor:'Grupo revisor passou a ser',
  template:'Passou a dizer que usa o template', importou:'Registrado a partir da planilha', estrutura:'Estrutura:',
  pn_origem:'Mudança na série:', formulario:'Formulário'
};
const ARQ_MARCO = { ok:'visto', bad:'fechar', warn:'relogio', tpl:'modelo', envio:'subir', criou:'mais' };
function arqLogHTML(t){
  const r = t.r, ev = [], quem = n => esc(n || 'alguém da equipe');
  const tr = t.tplRevs.find(v => v.rev === r.template_rev);
  if (tr) ev.push({ q: tr.revisado_em || tr.enviado_em, c:'tpl',
    tx: `Template ${esc(r.template_codigo)} Rev. ${esc(tr.rev)}, redigido por ${quem(tr.enviado_nome)}${tr.revisor_nome ? `, revisado por ${esc(tr.revisor_nome)}` : ''}` });
  ev.push({ q: r.criado_em, c:'criou', tx: `${esc(r.codigo)} criado por ${quem(r.autor_nome)}` });
  t.evs.forEach(e => { if (e.tipo === 'criou') return;
    ev.push({ q: e.criado_em, c: e.tipo === 'obsoletou' ? 'bad' : '',
      tx: `${ROT_EVENTO[e.tipo] || esc(e.tipo)} ${esc(e.detalhe || '')}${e.nome && e.tipo !== 'importou' ? ', por ' + esc(e.nome) : ''}` }); });
  t.revs.forEach(v => {
    /* "a Rev. A foi enviada", "o registro foi enviado" */
    const nome = v.rev ? 'Rev. ' + esc(v.rev) : 'Registro', a = v.rev ? 'a' : 'o';
    ev.push({ q: v.enviado_em, c:'envio', tx: `${nome} ${v.formulario ? 'escrit' + a + ' no portal e enviad' + a : 'enviad' + a} por ${quem(v.enviado_nome)}`, ob: esc(v.mudancas || ''),
      confere: v.relacionados, baixar: v.caminho && v.estado !== 'pendente' ? v.id : null });
    if (['aprovada', 'substituida'].includes(v.estado))
      ev.push({ q: v.revisado_em, c:'ok', tx: `${nome} aprovad${a}${v.revisor_nome ? ' por ' + esc(v.revisor_nome) : ''}${v.importada ? ', na planilha NRO-PUB-001' : ''}`, ob: esc(v.parecer || '') });
    if (v.estado === 'devolvida') ev.push({ q: v.revisado_em, c:'bad', tx: `${nome} devolvid${a} por ${quem(v.revisor_nome)}`, ob: esc(v.parecer || '') });
    if (v.estado === 'cancelada') ev.push({ q: v.enviado_em, c:'', tx: `${nome} retirad${a} por quem enviou, antes da revisão` });
    if (v.estado === 'pendente')  ev.push({ q: null, c:'warn', tx: `${nome} aguarda a revisão de ${esc(arqRevisores(r))}` });
  });
  ev.sort((a, b) => (a.q == null) - (b.q == null) || String(a.q).localeCompare(String(b.q)));
  return `<ol class="n-tempo arq-log">${ev.map(x => `<li class="arq-ev ${x.c}"><span class="n-marco">${UI.ic(ARQ_MARCO[x.c] || 'registro')}</span><div>
      <p><span class="tx">${x.tx}</span> <time${x.q ? ` datetime="${esc(x.q)}" title="${esc(fmtDT(x.q))}"` : ''}>${x.q ? esc(UI.quando(x.q)) : 'agora'}</time></p>
      ${x.ob ? `<div class="fala">${x.ob}</div>` : ''}
      ${(x.confere || []).length ? `<p class="n-ajuda confere">Conferidos no envio: ${x.confere.map(c => `<span>${esc(c.codigo)}, ${c.decisao === 'revisado' ? 'revisado junto' : 'sem mudança'}</span>`).join('; ')}</p>` : ''}
      ${x.baixar ? `<button type="button" class="arq-liga" onclick="arqBaixar('${x.baixar}')">Baixar esta versão</button>` : ''}</div></li>`).join('')}</ol>`;
}

/* ---------------- ao lado: quem entra, os dados e os avisos ---------------- */
function arqLadoHTML(t){
  const r = t.r, p = t.pend, v = t.vigente, avisos = [], emi = arqEmissor(r.prefixo);
  if (v && !v.caminho) avisos.push(`${v.rev ? 'A Rev. ' + esc(v.rev) : 'Esta versão'} foi aprovada na planilha NRO-PUB-001. O original está no Drive CTA.
      ${docGestor() ? `<button type="button" class="btn ghost mini" onclick="arqModalAnexar('${v.id}')">${UI.ic('anexo')}Anexar o arquivo desta revisão</button>` : ''}`);
  if (t.rascunho) avisos.push(`Rascunho salvo ${fmtDT(t.rascunho.atualizado_em)}${t.rascunho.atualizado_nome ? ' por ' + esc(t.rascunho.atualizado_nome) : ''}.`);
  if (!t.editar && r.status !== 'obsoleto' && !p) avisos.push(`Enviam versões: ${r.projeto_id ? 'a equipe do projeto, ' : ''}o grupo do emissor${emi?.grupo_id && arqGrupoNome(emi.grupo_id) ? ` (${esc(arqGrupoNome(emi.grupo_id))})` : ''} e quem o criou.`);
  const pj = arqProjeto(r.projeto_id), tplLinha = r.template_id ? arq.rol.find(x => x.id === r.template_id) : null, fraco = x => `<span class="dim">${x}</span>`;
  return `${avisos.length ? `<div class="n-superficie arq-avisos">${avisos.map(x => `<p>${x}</p>`).join('')}</div>` : ''}
    <div id="arq-acesso">${UI.secao({ titulo:'Acesso', corpoHtml:UI.esqueleto(2) })}</div>
    ${UI.secao({ titulo:'Dados', corpoHtml:`<div class="arq-meta">${UI.pares([
      ['Código', `<span class="cod">${esc(r.codigo)}</span>${r.pn != null ? fraco(`, PN ${r.pn}`) : ''}`],
      ['Natureza', `${esc(arqNatureza(r))}, ${esc(ARQ_SUBTIPOS[r.subtipo] || r.subtipo)}`],
      ['Classe', `${ARQ_CLASSES[r.classe][0]}: ${fraco(ARQ_CLASSES[r.classe][1])}`],
      ['Emissor', `<a href="#/arquivos/${esc(r.prefixo)}">${esc(emi?.nome || r.prefixo)}</a>`],
      pj && ['Projeto', `<a href="#/projetos/${esc(pj.codigo)}">${esc(pj.nome)}</a>`],
      ['Autor', `${esc(r.autor_nome || 'Não informado')}${fraco(`, criou em ${fmtD(r.criado_em)}`)}`],
      r.natureza === 'registro' ? ['Revisão', r.template_rev ? `Rev. ${esc(r.template_rev)} ${fraco('do template')}` : fraco('não informada')]
        : ['Em vigor', r.rev_vigente ? `Rev. ${esc(r.rev_vigente)}${v?.revisado_em ? fraco(`, aprovada em ${fmtD(v.revisado_em)}`) : ''}` : fraco('nenhuma revisão')],
      v?.revisor_nome && ['Aprovou', esc(v.revisor_nome)],
      ['Grupo revisor', `${esc(arqRevisores(r))}${r.grupo_revisor ? '' : fraco(', na falta de grupo próprio')}`],
      tplLinha && ['Template', `<a href="#/arquivos/${esc(tplLinha.codigo)}">${esc(tplLinha.codigo)}</a>${r.template_rev ? fraco(`, Rev. ${esc(r.template_rev)}`) : ''}`],
      ['Última alteração', `${fmtD(r.alterado_em)}${r.alterado_nome ? fraco(`, ${esc(r.alterado_nome)}`) : ''}`]])}</div>` })}`;
}

/* ---------------- baixar ---------------- */
/* O nome que o arquivo ganha ao baixar segue o NRO-PUB-002:
   "NRO-XXX-000 TITULO DOCUMENTO REV. B". */
function arqNomeBaixado(r, v){
  const ext = String(v.nome_original || v.caminho || '').includes('.') ? '.' + String(v.nome_original || v.caminho).split('.').pop() : '';
  return `${r.codigo} ${String(r.titulo).replace(/[\\/:*?"<>|]+/g, '-')}${v.rev ? ' REV. ' + v.rev : ''}${ext}`;
}
async function arqBaixar(id){
  const t = arq.tela, v = t?.revs.find(x => x.id === id);
  if (!v?.caminho) return toast('Esta versão não tem arquivo no portal.', true);
  try{
    const { data, error } = await sb.storage.from('arquivos').createSignedUrl(v.caminho, 120, { download: arqNomeBaixado(t.r, v) });
    if (error) throw error;
    const a = document.createElement('a'); a.href = data.signedUrl; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    sb.rpc('doc_aberto', { p_arquivo:t.r.id }).then(() => {}, () => {});   /* conta como aberto no Progresso (3.1.0) */
  }catch(e){
    toast(/not found|row-level|permission|policy/i.test(e?.message || '')
      ? 'Você não tem acesso a esta versão.' : 'Não foi possível baixar: ' + (e?.message || 'erro'), true);
  }
}

/* ---------------- enviar uma versão ---------------- */
const arqProximaRev = r => { const v = String(r || '').toUpperCase(); if (!v) return 'A';
  for (let i = v.length - 1; i >= 0; i--) if (v[i] !== 'Z')
    return v.slice(0, i) + String.fromCharCode(v.charCodeAt(i) + 1) + 'A'.repeat(v.length - 1 - i);
  return 'A'.repeat(v.length + 1); };

const arqArrasta = aviso => `<input type="file" id="ae-arq" hidden onchange="arqEscolheu(this.files[0])">
    <div class="arq-arrasta" id="ae-zona" tabindex="0" role="button" onclick="document.getElementById('ae-arq').click()"
      onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}"
      ondragover="event.preventDefault();this.classList.add('sobre')" ondragleave="this.classList.remove('sobre')"
      ondrop="event.preventDefault();this.classList.remove('sobre');arqEscolheu(event.dataTransfer.files[0])">
      <b>Escolha o arquivo</b> ou solte aqui${aviso ? `<small>${aviso}</small>` : ''}</div>`;
const arqFecha = '<button type="button" class="btn" onclick="fechaModal()">Cancelar</button>';
function arqModalEnviar(){
  const t = arq.tela, r = t.r, registro = r.natureza === 'registro', primeira = !registro && !r.rev_vigente, rev = registro ? null : arqProximaRev(r.rev_vigente);
  const rels = [...t.pais.map(x => ({ x, lado:'pai' })), ...t.filhos.map(x => ({ x, lado:'filho' }))].filter(({ x }) => x.status !== 'obsoleto');
  const tpl = r.template_id ? arq.rol.find(x => x.id === r.template_id) : null;
  arq.envio = { arquivo:null, decisoes:{}, rels };
  const titulo = registro ? `Enviar o registro ${r.codigo}` : primeira ? `Enviar a primeira versão de ${r.codigo}` : `Submeter a Rev. ${rev} de ${r.codigo}`;
  abreModal(`<h3>${esc(titulo)}</h3>
    <p>${registro ? 'O registro' : `A Rev. ${rev}`} fica pendente até a aprovação de ${esc(arqRevisores(r))}.
      ${registro ? 'Aprovado, o registro não se altera.' : primeira ? '' : `Até lá, vale a Rev. ${esc(r.rev_vigente)}.`}</p>
    ${arqArrasta('Word, Excel, PDF, PowerPoint, até 50 MB')}
    ${registro ? '' : UI.campo({ id:'ae-mud', rotulo:'Mudanças', opcional:primeira, linhas:3, exemplo:primeira ? 'Versão inicial.' : 'Inclui a devolução de crachá na etapa 4.' })}
    ${tpl ? UI.campo({ id:'ae-tpl', rotulo:`Feito sobre o template ${tpl.codigo}`, valor:tpl.rev_vigente || '', opcoes:(l => l.length ? l.map(x => [x, 'Rev. ' + x]) : [['', 'Sem revisão aprovada']])(t.tplRevs.length ? t.tplRevs.map(v => v.rev) : [tpl.rev_vigente].filter(Boolean)) }) : ''}
    ${rels.length ? `<h4 class="n-rot">Arquivos relacionados${UI.info('A resposta de cada um fica no histórico da revisão.', 'Sobre arquivos relacionados')}</h4>
      <div class="arq-conf" id="ae-conf">${arqConfHTML()}</div>` : ''}
    <div class="n-acoes">${arqFecha}<button type="button" class="btn solid" id="ae-btn" onclick="arqEnviar()">Enviar para revisão</button></div>`, 'largo', true);
}
function arqConfHTML(){
  const e = arq.envio, bt = (x, d, k, t) => `<button type="button" aria-pressed="${d === k}" onclick="arqDecide('${x.id}','${k}')">${t}</button>`;
  return e.rels.map(({ x, lado }) => {
    const d = e.decisoes[x.id], pend = arqPendente(x.id);
    return `<div class="n-miolo arq-conf-l${e.faltou && !d ? ' falta' : ''}">
      <span class="tx"><b><span class="cd">${esc(x.codigo)}</span>, ${lado}</b>
        <small>${esc(arqNome(x))}, ${x.rev_vigente ? 'Rev. ' + esc(x.rev_vigente) : 'sem revisão em vigor'}${pend ? `, ${pend.rev ? 'Rev. ' + esc(pend.rev) : 'versão'} em revisão` : ''}</small></span>
      <div class="n-recorte" role="group" aria-label="Conferência de ${esc(x.codigo)}">${bt(x, d, 'revisado', 'Revisado junto')}${bt(x, d, 'sem_mudanca', 'Sem mudança')}</div></div>`;
  }).join('');
}
function arqDecide(id, d){ arq.envio.decisoes[id] = d; const c = $('#ae-conf'); if (c){ c.innerHTML = arqConfHTML(); c.querySelector(`[onclick="arqDecide('${id}','${d}')"]`)?.focus(); } }
function arqEscolheu(f){
  if (!f) return;
  if (f.size > 50 * 1024 * 1024) return toast('O arquivo passa de 50 MB, o limite do portal.', true);
  arq.envio.arquivo = f;
  const z = $('#ae-zona');
  if (z){ z.classList.add('tem'); z.innerHTML = `<b>${esc(f.name)}</b><small>${(f.size / 1024).toLocaleString('pt-BR', { maximumFractionDigits:0 })} KB, clique para trocar</small>`; }
}
/* O nome guardado no Storage: sem acento e sem caractere que atrapalhe
   um caminho. O nome original, com acento, fica na revisão. */
const arqNomeSeguro = n => String(n || 'arquivo').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'arquivo';
const MOTIVO_ENVIO = {
  ja_pendente: 'Já há uma versão aguardando revisão. Aguarde a decisão ou retire o envio.',
  registro_fechado: 'Registro aprovado não se revisa.',
  obsoleto: 'O arquivo está obsoleto.',
  arquivo_nao_enviado: 'O arquivo não chegou ao Storage. Tente de novo.',
  sem_registro: MOTIVO_RPC.sem_registro,
  sem_permissao: 'Você não envia versões deste arquivo.'
};
async function arqSubir(r, f){
  const caminho = `${r.id}/${crypto.randomUUID()}/${arqNomeSeguro(f.name)}`;
  const { error } = await sb.storage.from('arquivos').upload(caminho, f,
    { contentType: f.type || 'application/octet-stream', upsert:false });
  if (error){
    const m = error.message || '';
    throw new Error(/bucket not found/i.test(m) ? 'o bucket "arquivos" não existe: falta aplicar a migração v20'
      : /row-level|policy|unauthorized|403/i.test(m) ? 'você não envia arquivos para este código'
      : /too large|exceeded|413/i.test(m) ? 'o arquivo passa do limite do Storage' : m);
  }
  return caminho;
}
async function arqEnviar(){
  const t = arq.tela, r = t.r, e = arq.envio;
  const mud = $('#ae-mud')?.value.trim() || '';
  if (!e.arquivo) return toast('Escolha o arquivo.', true);
  if (r.natureza !== 'registro' && r.rev_vigente && !mud) return toast('Informe as mudanças desta revisão.', true);
  const faltam = e.rels.filter(({ x }) => !e.decisoes[x.id]);
  if (faltam.length){ e.faltou = true; $('#ae-conf').innerHTML = arqConfHTML();
    return toast(`Falta conferir ${faltam.map(({ x }) => x.codigo).join(', ')}.`, true); }
  const b = $('#ae-btn'); if (b){ b.disabled = true; b.textContent = 'Enviando…'; }
  let caminho = null;
  try{
    caminho = await arqSubir(r, e.arquivo);
    const { data, error } = await sb.rpc('doc_revisao_enviar', { p: {
      arquivo_id: r.id, caminho, nome_original: e.arquivo.name, mime: e.arquivo.type || null, tamanho: e.arquivo.size,
      mudancas: mud || null, template_rev: $('#ae-tpl')?.value || null,
      relacionados: e.rels.map(({ x }) => ({ arquivo_id: x.id, decisao: e.decisoes[x.id] })) } });
    if (error) throw error;
    if (data?.status !== 'ok'){
      await sb.storage.from('arquivos').remove([caminho]).catch(() => {});
      if (data?.status === 'conferir_relacionados')
        return toast('Confira também: ' + (data.faltam || []).join(', ') + '.', true);
      if (data?.status === 'invalido' && data.campo === 'mudancas') return toast('Informe as mudanças desta revisão.', true);
      return toast(MOTIVO_ENVIO[data?.status] || motivoRPC(data, null, 'Não foi possível enviar'), true);
    }
    fechaModal();
    toast(`${data.rev ? 'Rev. ' + data.rev : 'Registro'} enviado. ${arqRevisores(r)} recebeu o aviso para revisar.`);
    await arqCarregar(true);
    arqTela(r.codigo);
  }catch(err){
    if (caminho) sb.storage.from('arquivos').remove([caminho]).catch(() => {});
    falha(err, 'Erro ao enviar');
  }finally{ const x = $('#ae-btn'); if (x){ x.disabled = false; x.textContent = 'Enviar para revisão'; } }
}

/* ---------------- revisar ---------------- */
function arqModalDecidir(dec){
  const t = arq.tela, p = t.pend, ok = dec === 'aprovar';
  abreModal(`<h3>${ok ? 'Aprovar' : 'Devolver'} ${p.rev ? 'a Rev. ' + esc(p.rev) : 'o registro'} de ${esc(t.r.codigo)}</h3>
    <p>${ok ? `Aprovada, ${p.rev ? `a Rev. ${esc(p.rev)} passa a valer${t.r.rev_vigente ? ` no lugar da ${esc(t.r.rev_vigente)}` : ''}` : 'o registro fica disponível e fechado'}, e ${esc(p.enviado_nome || 'quem enviou')} é avisado.`
      : `A versão volta para ${esc(p.enviado_nome || 'quem enviou')}, com o seu parecer. ${t.r.rev_vigente ? `A Rev. ${esc(t.r.rev_vigente)} continua valendo.` : ''}`}</p>
    ${UI.campo({ id:'ad-par', rotulo:'Parecer', opcional:ok, linhas:4, exemplo:ok ? 'Conferido com o procedimento de admissão.' : 'Ajustar a etapa 4: falta a devolução do crachá.' })}
    <div class="n-acoes">${arqFecha}<button type="button" class="btn ${ok ? 'confirma' : 'perigo solid'}" id="ad-btn" onclick="arqDecidir('${dec}')">${ok ? 'Aprovar' : 'Devolver'}</button></div>`);
}
async function arqDecidir(dec){
  const t = arq.tela, par = $('#ad-par').value.trim();
  if (dec === 'devolver' && !par) return toast('Informe o parecer para devolver.', true);
  const b = $('#ad-btn'); if (b) b.disabled = true;
  try{
    const { data, error } = await sb.rpc('doc_revisao_decidir', { p: { revisao_id: t.pend.id, decisao: dec, parecer: par || null } });
    if (error) throw error;
    if (data?.status === 'mesma_pessoa') return toast('Quem enviou não revisa a própria versão.', true);
    if (data?.status !== 'ok') return toast(motivoRPC(data, null, 'Não foi possível registrar a revisão'), true);
    fechaModal();
    toast(dec === 'aprovar' ? 'Aprovada. A versão já está em vigor.' : 'Devolvida, com o seu parecer.');
    await arqCarregar(true); arqTela(t.r.codigo);
  }catch(e){ falha(e, 'Erro ao revisar'); }
  finally{ const x = $('#ad-btn'); if (x) x.disabled = false; }
}
async function arqCancelarEnvio(){
  const t = arq.tela;
  if (!await confirma(`Retirar ${t.pend.rev ? 'a Rev. ' + esc(t.pend.rev) : 'o envio'} de ${esc(t.r.codigo)}? A versão sai da revisão.`, 'Retirar')) return;
  const { data, error } = await sb.rpc('doc_revisao_cancelar', { p: { revisao_id: t.pend.id } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível retirar'), true);
  toast('Envio retirado.'); await arqCarregar(true); arqTela(t.r.codigo);
}

/* ---------------- obsoleto, anexar, editar ---------------- */
function arqModalObsoleto(){
  const r = arq.tela.r;
  abreModal(`<h3>Tornar ${esc(r.codigo)} obsoleto</h3>
    <p>Sai de vigor e deixa de aceitar versões. A administração da documentação pode reativar.</p>
    ${UI.campo({ id:'ao-mot', rotulo:'Motivo', linhas:3, exemplo:'Incorporado ao procedimento NRO-PES-007 Rev. C.' })}
    <div class="n-acoes">${arqFecha}<button type="button" class="btn perigo solid" onclick="arqObsoletar()">Tornar obsoleto</button></div>`);
}
async function arqObsoletar(){
  const r = arq.tela.r, motivo = $('#ao-mot').value.trim();
  if (!motivo) return toast('Informe o motivo.', true);
  const { data, error } = await sb.rpc('doc_arquivo_obsoletar', { p: { arquivo_id: r.id, motivo } });
  if (error || data?.status !== 'ok') return toast(data?.status === 'ja_pendente'
    ? 'Há uma versão aguardando revisão: decida sobre ela antes.' : motivoRPC(data, error, 'Não foi possível'), true);
  fechaModal(); toast(`${r.codigo} está obsoleto.`); await arqCarregar(true); arqTela(r.codigo);
}
async function arqReativar(){
  const r = arq.tela.r;
  if (!await confirma(`Reativar ${esc(r.codigo)}?`, 'Reativar')) return;
  const { data, error } = await sb.rpc('doc_arquivo_obsoletar', { p: { arquivo_id: r.id, reativar: true } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível reativar'), true);
  toast('Reativado.'); await arqCarregar(true); arqTela(r.codigo);
}
function arqModalAnexar(revId){
  const t = arq.tela, v = t.revs.find(x => x.id === revId);
  arq.envio = { arquivo:null, decisoes:{}, rels:[] };
  abreModal(`<h3>Anexar o arquivo da ${v.rev ? 'Rev. ' + esc(v.rev) : 'versão'} de ${esc(t.r.codigo)}</h3>
    <p>Versão já aprovada na planilha NRO-PUB-001: não gera nova revisão.</p>
    ${arqArrasta()}
    <div class="n-acoes">${arqFecha}<button type="button" class="btn solid" id="ae-btn" onclick="arqAnexar('${revId}')">Anexar</button></div>`, 'largo', true);
}
async function arqAnexar(revId){
  const t = arq.tela, f = arq.envio.arquivo;
  if (!f) return toast('Escolha o arquivo.', true);
  const b = $('#ae-btn'); if (b){ b.disabled = true; b.textContent = 'Anexando…'; }
  let caminho = null;
  try{
    caminho = await arqSubir(t.r, f);
    const { data, error } = await sb.rpc('doc_revisao_anexar', { p: { revisao_id: revId, caminho,
      nome_original: f.name, mime: f.type || null, tamanho: f.size } });
    if (error) throw error;
    if (data?.status !== 'ok'){ sb.storage.from('arquivos').remove([caminho]).catch(() => {});
      return toast(data?.status === 'ja_tem_arquivo' ? 'Esta revisão já tem arquivo.' : motivoRPC(data, null, 'Não foi possível anexar'), true); }
    fechaModal(); toast('Arquivo anexado.'); await arqCarregar(true); arqTela(t.r.codigo);
  }catch(e){ if (caminho) sb.storage.from('arquivos').remove([caminho]).catch(() => {}); falha(e, 'Erro ao anexar'); }
  finally{ const x = $('#ae-btn'); if (x){ x.disabled = false; x.textContent = 'Anexar'; } }
}
function arqModalEditar(){
  const r = arq.tela.r;
  const tpls = arq.rol.filter(x => x.natureza === 'template' && x.id !== r.id).sort((a, b) => a.codigo.localeCompare(b.codigo));
  abreModal(`<h3>Título e template de ${esc(r.codigo)}</h3>
    ${r.pn != null ? UI.campo({ id:'aed-tit', rotulo:'Complemento do título', valor:r.complemento || '', exemplo:r.projeto_nome || 'Bancada 2', ajuda:`Depois de “${arqTitulo(r.serie_titulo)}”.` }) : ''}
    ${UI.campo({ id:'aed-tpl', rotulo:'Feito sobre o template', valor:r.template_id || '', opcoes:[['', 'Nenhum'], ...tpls.map(x => [x.id, `${x.codigo} ${arqTitulo(x.titulo)}`])] })}
    <div class="n-acoes">${arqFecha}<button type="button" class="btn solid" onclick="arqSalvarEdicao()">Salvar</button></div>`);
}
async function arqSalvarEdicao(){
  const r = arq.tela.r, p = { id: r.id };
  const tit = $('#aed-tit'); if (tit) p.titulo = tit.value.trim();
  const tpl = $('#aed-tpl').value || null; if (tpl !== (r.template_id || null)) p.template_id = tpl;
  const { data, error } = await sb.rpc('doc_arquivo_editar', { p });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível salvar'), true);
  fechaModal(); toast('Salvo.'); await arqCarregar(true); arqTela(r.codigo);
}

/* ---------------- relações ---------------- */
function arqModalRelacao(lado){
  arq.relLado = lado; arq.relBusca = '';
  const r = arq.tela.r;
  abreModal(`<h3>${lado === 'pai' ? 'Pai' : 'Filho'} de ${esc(r.codigo)}</h3>
    <div class="n-busca">${UI.ic('buscar')}<input id="ar-q" type="search" placeholder="Código ou título" aria-label="Buscar um arquivo" oninput="arq.relBusca=this.value;arqListaRelacao()"></div>
    <div class="arq-achados" id="ar-lista"></div>
    <div class="n-acoes"><button type="button" class="btn" onclick="fechaModal()">Fechar</button></div>`, 'largo');
  arqListaRelacao(); $('#ar-q').focus();
}
function arqListaRelacao(){
  const t = arq.tela, r = t.r, q = norm(arq.relBusca);
  const ja = new Set([r.id, ...t.pais.map(x => x.id), ...t.filhos.map(x => x.id)]);
  const lista = arq.rol.filter(x => !ja.has(x.id) && x.status !== 'obsoleto' && (!q || norm(x.codigo).includes(q) || norm(x.titulo).includes(q))).slice(0, 40);
  $('#ar-lista').innerHTML = UI.lista(lista.map(x => UI.item({ onclick:`arqRelacionar('${x.id}')`, iconeHtml:arqQuadro(x), titulo:arqNome(x), detalheHtml:`<span class="cod">${esc(x.codigo)}</span>`, fimHtml:UI.ic('mais') })),
    UI.vazio({ texto:'Nenhum arquivo com esta busca.' }));
}
async function arqRelacionar(outro){
  const r = arq.tela.r;
  const p = arq.relLado === 'pai' ? { pai_id: outro, filho_id: r.id } : { pai_id: r.id, filho_id: outro };
  const { data, error } = await sb.rpc('doc_relacao_salvar', { p });
  if (error) return falha(error, 'Erro ao relacionar');
  if (data?.status === 'ciclo') return toast('Essa relação fecharia um círculo: um já está acima do outro.', true);
  if (data?.status !== 'ok') return toast(motivoRPC(data, null, 'Não foi possível relacionar'), true);
  fechaModal(); toast('Relação criada.'); arqTela(r.codigo);
}
async function arqTirarRelacao(pai, filho){
  if (!await confirma('Desfazer a relação? Um deixa de ser conferido na revisão do outro.', 'Desfazer')) return;
  const { data, error } = await sb.rpc('doc_relacao_salvar', { p: { pai_id: pai, filho_id: filho, remover: true } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível desfazer'), true);
  toast('Relação desfeita.'); arqTela(arq.tela.r.codigo);
}
