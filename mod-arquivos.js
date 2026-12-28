/* ============================================================
   MÓDULO · ARQUIVOS
   O controle de documentos e registros da equipe: cada arquivo com código,
   revisão, status e quem mexeu por último, e toda versão nova passando por
   revisão antes de valer. É também onde a pessoa vê quem entra em cada
   pasta, até onde vai, por quê, e como pedir.

     #/arquivos                         as pastas dos emissores, ou a lista (a escolha fica no navegador)
     #/arquivos/<PES>                   a pasta de um emissor, ou a lista já filtrada por ele
     #/arquivos/<PES>/<SN>              a pasta de uma série com PN: o template e os PNs
     #/arquivos/<PES>[/<SN>]/acesso     quem entra na pasta             mod-arquivos-acesso.js
     #/arquivos/pasta/<chave>           uma pasta do Drive              mod-arquivos-acesso.js
     #/arquivos/NRO-PES-007[-2]         a ficha de um arquivo           mod-arquivos-ficha.js
     #/arquivos/NRO-PUB-003-4/escrever  escrever o PN no portal         mod-formularios.js
     #/arquivos/revisoes                o que aguarda revisão
     #/arquivos/templates               os templates e onde cada um é usado
     #/arquivos/visao                   o que aguarda você, os mexidos, os emissores
     #/arquivos/config[/<aba>]          séries, emissores, padrão de projeto (gestor)   mod-arquivos-config.js

   As partes descem quando alguém abre. A lista de arquivos de um projeto
   (#/projetos/<código>/arquivos) sai daqui: mod-projetos carrega este
   módulo antes e chama arqRolDoProjeto.

   Precisa da migração db/v20_projetos_arquivos.sql (e a 21.0 traz a
   planilha como rol inicial). Sem ela, a tela diz isso em vez de quebrar.
   A 25.0 marca as séries cujos PNs não moram no rol (pn_origem: as
   declarações), e a 26.0 dá formulário às séries que se escrevem no portal.
   ============================================================ */

const arq = {
  vez:0, pronto:false, em:0, erro:null, rol:[], emissores:[], padrao:[], pendentes:[], series:[],
  filtro:{ q:'', status:[], natureza:[], estrutura:[], subtipo:[], classe:[], pend:false },
  tela:null, envio:null
};
const ARQ_PARTES = { ficha:['arquivos-ficha', 'arqTela'], acesso:['arquivos-acesso', 'arqQuemEntra'], config:['arquivos-config', 'arqConfig'] };

const ARQ_SUBTIPOS = {
  politica:'Política', procedimento:'Procedimento', manual:'Manual ou guia', template:'Template ou modelo',
  formulario:'Formulário', planilha:'Planilha', checklist:'Lista ou checklist', relatorio:'Relatório',
  ata:'Ata', inventario:'Inventário', declaracao:'Declaração', outro:'Outro'
};
/* o nome, a marca de estado da biblioteca e a ordem em que se lê */
const ARQ_STATUS = { rascunho:['Rascunho', 'rascunho', 0], em_revisao:['Em revisão', 'espera', 1], ativo:['Ativo', 'aprovado', 2], obsoleto:['Obsoleto', 'cancelado', 3] };
const ARQ_CLASSES = {
  publico:      ['Público',      'toda a equipe lê',  'ver'],
  controlado:   ['Controlado',   'lê quem está no grupo do emissor, na equipe do projeto, no grupo revisor ou num grupo de leitura', 'escudo'],
  confidencial: ['Confidencial', 'só os grupos de leitura e o grupo revisor', 'cadeado']
};
const ARQ_ICONE = { template:'modelo', documento:'documento', registro:'registro' };
/* A estrutura de uma série, a coluna ao lado do título na NRO-PUB-001.
   É ela que diz o que a cabeça (o arquivo sem PN) é, e o que cada PN é.
   No banco, tipo + multiplo da série; as frases são as mesmas de
   doc_estrutura_frase() (db/v22_estrutura_das_series.sql). "avulso" é
   o NRO-PUB-002: documento sem PN com subtipo template. */
const ARQ_ESTRUTURAS = {
  unico:      { rot:'Documento único', curto:'Documento único, sem PN',
                frase:'um documento para toda a equipe, sem template e sem filhos', tipo:'documento', multiplo:false,
                ex:'Uma política, um procedimento: existe um só, e revisa (Rev. A, B…).' },
  documentos: { rot:'Template de documentos', curto:'Template, cada PN é um documento',
                frase:'um template, cada pn é um documento filho da série', tipo:'documento', multiplo:true,
                ex:'Um termo de abertura por projeto: cada PN é um documento, e cada um revisa.' },
  registros:  { rot:'Template de registros', curto:'Template, cada PN é um registro',
                frase:'um template, cada pn é um registro filho da série', tipo:'registro', multiplo:true,
                ex:'Uma ata por reunião: cada PN é um registro, que depois de aprovado não muda.' },
  avulso:     { rot:'Template avulso', curto:'Template avulso, sem PN',
                frase:'um template avulso, sem pn', tipo:'documento', multiplo:false,
                ex:'O modelo de base dos outros, como o NRO-PUB-002.' }
};
const arqEstrutura = s => s.multiplo ? (s.tipo === 'registro' ? 'registros' : 'documentos')
  : s.subtipo === 'template' ? 'avulso' : 'unico';
/* O que a linha é, em poucas palavras: o template e o que nasce dele,
   o documento único, ou o PN (documento ou registro). */
const arqComoE = r => r.pn != null
  ? `${r.tipo === 'registro' ? 'Registro' : 'Documento'}, PN ${r.pn}`
  : ARQ_ESTRUTURAS[arqEstrutura(r)].curto;
const RE_CODIGO = /^NRO-[A-Z]{3}-\d{3}(-\d+)?$/;

const arqNatureza = r => r.natureza === 'template'
  ? (r.tipo === 'registro' ? 'Template de registro' : 'Template de documento')
  : r.natureza === 'registro' ? 'Registro' : (r.pn ? 'Documento com PN' : 'Documento');
const arqEu = () => (state.membros || []).find(m => m.registro === state.perfil?.registro);
const arqGrupoNome = id => grupoPorId(id)?.nome || null;
const arqRevisores = r => arqGrupoNome(r.grupo_revisor) || 'PMO';
const arqEmissor = p => arq.emissores.find(e => e.prefixo === p);
const arqPendente = id => arq.pendentes.find(p => p.arquivo_id === id) || null;
const arqProjeto = id => (state.projetos || []).find(p => p.id === id) || null;
/* a série de um arquivo, com o que a 25.0 e a 26.0 acrescentaram: de onde
   vêm os PNs, quando não moram no rol, e o formulário para escrevê-los */
const arqSerie = id => arq.series.find(s => s.id === id) || null;
const arqPnOrigem = r => arqSerie(r.serie_id)?.pn_origem || null;
const arqFormulario = r => { const s = arqSerie(r.serie_id); return s?.formulario && !s.pn_origem ? s.formulario : null; };
const arqCurto = n => String(n || '').replace(/^Departamento\s+(de|d[oa]s?)\s+/i, '');
const arqConta = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

/* ---------------- carga ---------------- */
async function arqCarregar(forcar){
  if (arq.pronto && !forcar && Date.now() - arq.em < 20000) return;
  const [rol, emi, pad, pend, ser] = await Promise.all([
    sb.from('doc_rol').select('*').order('codigo'),
    sb.from('doc_emissores').select('*').order('ordem').order('prefixo'),
    sb.from('doc_padrao_projeto').select('*').order('ordem'),
    sb.from('doc_revisoes').select('id,arquivo_id,rev,estado,enviado_por,enviado_nome,enviado_em').eq('estado', 'pendente'),
    sb.from('doc_series').select('*').order('prefixo').order('sn')
  ]);
  if (rol.error){ arq.erro = rol.error; arq.pronto = false; return; }
  arq.erro = null;
  arq.rol = rol.data || [];
  arq.emissores = emi.data || [];
  arq.padrao = pad.data || [];
  arq.pendentes = pend.data || [];
  if (!ser.error) arq.series = ser.data || [];
  arq.pronto = true; arq.em = Date.now();
}
function arqSemMigracao(){
  $('#main').innerHTML = UI.cab({ titulo:'Arquivos' }) + UI.nota('erro', `<b>O controle de arquivos não está no banco.</b>
    ${esc(arq.erro?.message || '')} Falta aplicar a migração <code>db/v20_projetos_arquivos.sql</code> e, para trazer a planilha NRO-PUB-001,
    a <code>db/v21_rol_nro_pub_001.sql</code>. Avise a administração.`);
}

/* Posso revisar a versão pendente deste arquivo? A mesma regra de
   doc_pode_revisar(): estar no grupo revisor (ou ser gestor, se a série
   não tem grupo) e não ter sido quem enviou. Aqui só decide o botão. */
function arqPossoRevisar(r){
  const p = arqPendente(r.id); if (!p) return false;
  if (p.enviado_por != null && p.enviado_por === state.perfil?.registro) return false;
  if (!r.grupo_revisor) return docGestor();
  const g = arqGrupoNome(r.grupo_revisor);
  return !!g && gruposEfetivos(arqEu()).has(g);
}

/* ---------------- rota ---------------- */
/* a resposta de uma tela que já saiu da frente não desenha por cima da nova */
const arqAqui = vez => vez === arq.vez && /^#\/arquivos(\/|$|\?)/.test(location.hash);
async function arqParte(p){
  const [modulo, fn] = ARQ_PARTES[p];
  if (typeof window[fn] === 'function') return true;
  try { await carregarModulo(modulo); return true; }
  catch(e){ return toast(`Esta parte de Arquivos não chegou (${e.message}). Confira a conexão e tente de novo.`, true), false; }
}
async function pageArquivos(sub, sub2, sub3){
  const vez = ++arq.vez, codigo = sub && RE_CODIGO.test(String(sub).toUpperCase()) ? String(sub).toUpperCase() : null;
  const pf = /^[A-Za-z]{3}$/.test(sub || '') ? sub.toUpperCase() : null;
  const quem = (pf && (sub2 === 'acesso' || sub3 === 'acesso')) || (sub === 'pasta' && sub2);
  if (!arq.pronto || codigo) $('#main').innerHTML = UI.cab({ titulo:codigo || 'Arquivos' }) + UI.esqueleto(5);
  const parte = codigo ? 'ficha' : quem ? 'acesso' : sub === 'config' ? 'config' : null;
  const [chegou] = await Promise.all([parte ? arqParte(parte) : true, sub === 'pasta' ? null : arqCarregar()]);
  if (!arqAqui(vez)) return;
  if (!chegou){ $('#main').innerHTML = UI.cab({ voltar:['Arquivos', '#/arquivos'], titulo:'Não carregou' }) + UI.nota('erro', 'Esta parte do portal não carregou. Recarregue a página.'); return; }
  if (sub === 'pasta' && sub2) return arqPastaDoDrive(sub2);
  if (arq.erro) return arqSemMigracao();
  if (codigo) return arqTela(codigo, sub2);
  if (!sub) return arqVisaoPref() === 'pastas' ? arqPastas('') : arqLista('');
  if (sub === 'visao')     return arqVisao();
  if (sub === 'revisoes')  return arqRevisoes();
  if (sub === 'templates') return arqTemplates();
  if (sub === 'config' && docGestor()) return arqConfig(sub2);
  if (pf && arqEmissor(pf)){
    if (quem) return arqQuemEntra(pf, /^\d{1,3}$/.test(sub2) ? Number(sub2) : null);
    if (/^\d{1,3}$/.test(sub2 || '')) return arqPastas(pf, Number(sub2));
    return arqVisaoPref() === 'pastas' ? arqPastas(pf) : arqLista(pf);
  }
  history.replaceState(null, '', location.pathname + '#/arquivos');
  arqVisaoPref() === 'pastas' && sub !== 'config' ? arqPastas('') : arqLista('');
}

/* As seções de Arquivos: o que se abre todo dia primeiro, e as
   configurações só para quem administra a documentação. */
const arqSecoes = atual => UI.secoes([['', 'Todos os arquivos', '#/arquivos'], ['revisoes', 'Para revisar', '#/arquivos/revisoes', arq.pendentes.length],
  ['templates', 'Templates', '#/arquivos/templates'], ['visao', 'Visão geral', '#/arquivos/visao'], docGestor() && ['config', 'Configurações', '#/arquivos/config']], atual, 'Arquivos');
const arqAcoes = pref => { const arg = pref ? `'${pref}'` : ''; return [`<button type="button" class="btn ghost" onclick="arqExportar(${arg})">${UI.ic('baixar')}Exportar</button>`,
  arqPossoAdicionar(pref) ? `<button type="button" class="btn solid" onclick="arqModalAdicionar(${arg})">${UI.ic('mais')}Adicionar</button>` : '']; };
const arqEstado = st => { const s = ARQ_STATUS[st] || ARQ_STATUS.rascunho; return UI.estado(s[1], s[0]); };
const arqQuadro = r => UI.quadro(ARQ_ICONE[r.natureza] || 'documento', { tom:familiaDoEmissor(r.prefixo) });
const arqClasse = c => `<span class="arq-cls ${c}" title="${esc(ARQ_CLASSES[c][1])}">${UI.ic(ARQ_CLASSES[c][2], 'p')}${ARQ_CLASSES[c][0]}</span>`;
const arqEnviada = (p, r) => `${p.rev ? `Rev. ${p.rev}, enviada` : 'Registro, enviado'} por ${p.enviado_nome || 'alguém da equipe'} em ${fmtD(p.enviado_em)}`;

/* os títulos da planilha vêm em maiúsculas: na tela, em caixa de frase, com as siglas */
const ARQ_SIGLAS = new Set(['NRO', 'LABBIO', 'PS', 'CEP', 'USRS', 'DHF', 'DMF', 'ISC', 'UFMG', 'TCLE', 'AACC', 'RI', 'PMO', 'SOMA', 'TI', 'EPI', 'FMEA', 'RH', 'LGPD']);
function arqTitulo(t){
  const x = String(t || '');
  if (x !== x.toUpperCase() || !/[A-ZÀ-Ý]/.test(x)) return x;
  let primeira = true;
  return x.split(/(\s+)/).map(w => {
    if (/^\s+$/.test(w) || !w) return w;
    const nu = w.replace(/[^A-Za-zÀ-ÿ]/g, '');
    if (ARQ_SIGLAS.has(nu) || /^\(.*\)$/.test(w)) return w;
    const lo = w.toLocaleLowerCase('pt-BR');
    if (primeira && nu){ primeira = false; return lo.replace(/[a-zà-ÿ]/, c => c.toLocaleUpperCase('pt-BR')); }
    return lo;
  }).join('');
}
/* o nome do arquivo na tela; o que se guarda e o que se baixa seguem com o título do banco */
const arqNome = r => r.serie_titulo && r.pn != null ? arqTitulo(r.serie_titulo) + (r.complemento ? ', ' + r.complemento : '') : arqTitulo(r.titulo);

/* ============================================================
   VISÃO GERAL
   ============================================================ */
const arqItem = (r, detalheHtml, fimHtml) => UI.item({ href:'#/arquivos/' + r.codigo, iconeHtml:arqQuadro(r), titulo:arqNome(r), detalheHtml:`<span class="cod">${esc(r.codigo)}</span>${detalheHtml ? ', ' + detalheHtml : ''}`, fimHtml:(fimHtml || '') + UI.ic('ir', 'n-seta') });
function arqVisao(){
  const rol = arq.rol, n = st => rol.filter(r => r.status === st).length, paraMim = rol.filter(arqPossoRevisar);
  const meus = arq.pendentes.filter(p => p.enviado_por === state.perfil?.registro).map(p => ({ p, r:rol.find(r => r.id === p.arquivo_id) })).filter(x => x.r);
  const recentes = [...rol].sort((a, b) => String(b.alterado_em).localeCompare(String(a.alterado_em))).slice(0, 8);
  $('#main').innerHTML = UI.cab({ titulo:'Visão geral', acoes:arqAcoes() }) + arqSecoes('visao')
    + UI.metricas([[n('ativo'), 'Ativos'], [arq.pendentes.length, 'Em revisão'], [n('rascunho'), 'Rascunhos'], [paraMim.length, 'Para você revisar']])
    + `<div class="arq-duas"><div>${UI.secao({ titulo:'Para você revisar', corpoHtml:UI.lista(paraMim.map(r => arqItem(r, esc(arqEnviada(arqPendente(r.id), r)))),
        UI.vazio({ texto:'Nenhuma versão para revisar.' })) })}
      ${meus.length ? UI.secao({ titulo:'Seus envios em revisão', corpoHtml:UI.lista(meus.map(({ p, r }) => arqItem(r, `${p.rev ? 'Rev. ' + esc(p.rev) : 'registro'} com ${esc(arqRevisores(r))} desde ${fmtD(p.enviado_em)}`))) }) : ''}</div>
      ${UI.secao({ titulo:'Alterações recentes', corpoHtml:UI.lista(recentes.map(r => arqItem(r, `${fmtD(r.alterado_em)}${r.alterado_nome ? ', ' + esc(r.alterado_nome) : ''}`)), UI.vazio({ texto:'Nenhum arquivo.' })) })}</div>`
    + `<h2 class="arq-titulo">Estrutura das séries</h2>` + arqLegendaHTML(rol.filter(r => r.pn == null))
    + UI.secao({ titulo:'Emissores', corpoHtml:UI.lista(arq.emissores.map(e => {
        const d = rol.filter(r => r.prefixo === e.prefixo), pend = d.filter(r => arqPendente(r.id)).length;
        return UI.item({ classe:'arq-emi', href:'#/arquivos/' + e.prefixo, iconeHtml:UI.quadro('pasta', { tom:familiaDoEmissor(e.prefixo) }), titulo:e.nome,
          detalheHtml:`<span class="cod">NRO-${esc(e.prefixo)}</span>, ${arqConta(d.filter(r => r.pn == null).length, 'série', 'séries')}, ${arqConta(d.filter(r => r.status === 'ativo').length, 'ativo', 'ativos')}`,
          fimHtml:(pend ? UI.estado('espera', `${pend} em revisão`) : '') + UI.ic('ir', 'n-seta') }); }),
        UI.vazio({ texto:'Nenhum emissor cadastrado.' })) });
}

/* ============================================================
   A LISTA
   A tabela da biblioteca, com as séries e os PNs dentro de cada uma. Com
   busca ou filtro, fica plana: o que casa, cabeça ou PN.
   ============================================================ */
const arqRevHtml = r => (r.natureza === 'registro'
    ? (r.template_rev ? `<span title="Registro não se revisa: esta é a revisão do template usado">Rev. ${esc(r.template_rev)}, tpl</span>` : '')
    : r.rev_vigente ? `Rev. ${esc(r.rev_vigente)}` : '')
  + (r.rev_pendente ? `<span class="arq-pend" title="Versão aguardando revisão">${/^[A-Z]+$/.test(r.rev_pendente) ? esc(r.rev_pendente) + ' em revisão' : 'em revisão'}</span>` : '');
/* o que uma linha mostra embaixo do nome */
const arqSub = r => `${esc(arqComoE(r))}, ${esc(ARQ_SUBTIPOS[r.subtipo] || r.subtipo)}${r.classe !== 'publico' ? ', ' + arqClasse(r.classe) : ''}`;
function arqTabela(id, linhas, o = {}){
  const sub = o.sub || arqSub;
  return UI.tabela({ id:'arq-' + id, rotulo:o.rotulo || 'Arquivos', linhas, chave:r => r.chave || r.codigo, nomeDe:r => r.codigo, porVez:100, ordem:o.ordem === undefined ? ['codigo', 1] : o.ordem, lembrar:!!o.lembrar, fechados:o.fechados, pai:o.pai, grupo:o.grupo,
    href:r => r.previsto ? null : '#/arquivos/' + r.codigo, apagada:r => r.status === 'obsoleto' || r.previsto,
    colunas:[
      { chave:'titulo', nome:'Arquivo', cel:'nome', valor:arqNome, html:r => `<span class="arq-onde">${arqQuadro(r)}<span><b>${esc(arqNome(r))}</b><small class="sub">${sub(r)}</small></span></span>` },
      { chave:'codigo', nome:'Código', largura:'146px', valor:r => r.codigo, html:r => `<span class="cod">${esc(r.codigo)}</span>${r.pn == null && Number(r.n_pns) > 0 ? ` <span class="arq-npn">${r.n_pns} PN</span>` : ''}` },
      { chave:'rev', nome:'Revisão', largura:'150px', cel:'rot', valor:r => r.rev_vigente || r.template_rev || '', html:r => (h => h ? `<span class="arq-rev">${h}</span>` : '')(arqRevHtml(r)) },
      ...(o.compacta ? [] : [{ chave:'alterado_em', nome:'Última alteração', largura:'170px', cel:'nao', valor:r => r.alterado_em, html:r => r.previsto ? '' : `${fmtD(r.alterado_em)}${r.alterado_nome ? `<small class="arq-quem">${esc(r.alterado_nome)}</small>` : ''}` }]),
      { chave:'status', nome:'Status', largura:'140px', cel:'fim', valor:r => r.previsto ? 9 : (ARQ_STATUS[r.status] || [0, 0, 0])[2],
        html:r => r.previsto ? (o.criar ? o.criar(r) : '<span class="dim">A criar</span>') : arqEstado(r.status) }],
    vazio:{ titulo:o.vazio || 'Nenhum arquivo', texto:o.vazioTexto || '' } });
}
function arqFiltra(r){
  const f = arq.filtro, q = norm(f.q);
  return (!q || norm(r.codigo).includes(q) || norm(r.titulo).includes(q))
    && (!f.status.length || f.status.includes(r.status)) && (!f.natureza.length || f.natureza.includes(r.natureza))
    && (!f.estrutura.length || f.estrutura.includes(arqEstrutura(r)))
    && (!f.subtipo.length || f.subtipo.includes(r.subtipo)) && (!f.classe.length || f.classe.includes(r.classe))
    && (!f.pend || !!arqPendente(r.id));
}
const ARQ_FILTROS = ['status', 'estrutura', 'natureza', 'subtipo', 'classe'];
const arqFiltroAtivo = () => { const f = arq.filtro; return !!(f.q || f.pend || ARQ_FILTROS.some(k => f[k].length)); };

const arqTrilha = (e, cab, fim) => [['Arquivos', '#/arquivos'], [`NRO-${e.prefixo} ${arqCurto(e.nome)}`, cab || fim ? '#/arquivos/' + e.prefixo : null],
  ...(cab ? [[`${cab.codigo} ${arqTitulo(cab.serie_titulo)}`, fim ? `#/arquivos/${e.prefixo}/${arqSnPasta(cab.sn)}` : null]] : []), ...(fim ? [[fim]] : [])];
function arqLista(pref){
  const e = pref ? arqEmissor(pref) : null;
  arq.rolAtual = pref || '';
  $('#main').innerHTML = UI.cab({ trilha:e ? arqTrilha(e) : null, titulo:e ? e.nome : 'Todos os arquivos', acoes:arqAcoes(pref),
      guia:e?.grupo_id ? `Grupo responsável: ${arqGrupoNome(e.grupo_id) || 'não definido'}.` : '' })
    + (e ? '' : arqSecoes(''))
    + arqLegendaHTML(arq.rol.filter(r => r.pn == null && (!pref || r.prefixo === pref)), true)
    + `<div class="n-superficie arq-lista">${arqFiltrosHTML()}<div id="arq-rol"></div></div>`;
  fbDesenhar('arq-fb');
  arqRedesenharRol();
}
/* As estruturas, com quantas séries há de cada. Na lista, cada uma filtra;
   um segundo clique tira o filtro. */
function arqLegendaHTML(cabecas, filtra){
  const n = k => cabecas.filter(r => arqEstrutura(r) === k).length;
  return `<div class="n-metricas arq-legenda">${Object.entries(ARQ_ESTRUTURAS).filter(([k]) => k !== 'avulso' || n(k)).map(([k, e]) => {
    const on = !!filtra && arq.filtro.estrutura.includes(k), tag = filtra ? 'button' : 'div';
    return `<${tag} class="n-metrica arq-leg" data-est="${k}"${filtra ? ` type="button" aria-pressed="${on}" onclick="arqAlternarEstrutura('${k}')"` : ''}>
      <b class="n">${n(k)}</b><span>${e.rot}</span></${tag}>`;
  }).join('')}</div>`;
}
function arqAlternarEstrutura(k){
  const e = arq.filtro.estrutura;
  arq.filtro.estrutura = e.includes(k) ? e.filter(x => x !== k) : [...e, k];
  arqLista(arq.rolAtual);
  document.querySelector(`.arq-leg[data-est="${k}"]`)?.focus({ preventScroll:true });
}
/* os filtros da lista: vários valores no mesmo grupo somam, e o emissor muda o endereço */
function arqFiltrosHTML(){
  const f = arq.filtro, g = (k, rot, ops) => ({ k, rot, ops, sel: f[k] });
  return filtroBarra({ id:'arq-fb', aoMudar: arqFiltroMudou,
    antes: `<div class="n-busca">${UI.ic('buscar')}<input id="arq-q" type="search" value="${esc(f.q)}" placeholder="Código ou título"
      aria-label="Buscar por código ou título" oninput="arq.filtro.q=this.value;arqRedesenharRol(true)"></div>${arqVisaoSeg('lista')}`,
    grupos: [
      { k:'emissor', rot:'Emissor', unico:true, sel: arq.rolAtual ? [arq.rolAtual] : [], ops: arq.emissores.map(e => [e.prefixo, `NRO-${e.prefixo} ${arqCurto(e.nome)}`]) },
      g('status', 'Status', Object.entries(ARQ_STATUS).map(([k, v]) => [k, v[0]])),
      g('estrutura', 'Estrutura da série', Object.entries(ARQ_ESTRUTURAS).map(([k, v]) => [k, v.rot])),
      g('natureza', 'Natureza', [['template', 'Template'], ['documento', 'Documento'], ['registro', 'Registro']]),
      g('subtipo', 'Subtipo', Object.entries(ARQ_SUBTIPOS)),
      g('classe', 'Classe', Object.entries(ARQ_CLASSES).map(([k, v]) => [k, v[0]])),
      { k:'pend', rot:'Revisão', unico:true, sel: f.pend ? ['sim'] : [], ops: [['sim', 'Com versão em revisão']] },
    ] });
}
function arqFiltroMudou(k, vals){
  if (k === 'emissor'){ location.hash = vals[0] ? '#/arquivos/' + vals[0] : '#/arquivos'; return; }
  if (k === 'pend') arq.filtro.pend = vals[0] === 'sim';
  else arq.filtro[k] = vals;
  /* a legenda das estruturas também filtra: acompanha a barra */
  if (k === 'estrutura') document.querySelectorAll('.arq-legenda .arq-leg').forEach(b => b.setAttribute('aria-pressed', vals.includes(b.dataset.est)));
  arqRedesenharRol();
}
let _arqQ = null;
function arqRedesenharRol(digitando){
  if (digitando){ clearTimeout(_arqQ); _arqQ = setTimeout(() => arqRedesenharRol(), 120); return; }
  const box = $('#arq-rol'); if (!box) return;
  const todos = arq.rol.filter(r => !arq.rolAtual || r.prefixo === arq.rolAtual), filtrando = arqFiltroAtivo();
  const cabecas = new Map(todos.filter(r => r.pn == null).map(r => [r.serie_id, r.codigo])), achados = filtrando ? todos.filter(arqFiltra) : todos;
  box.innerHTML = arqTabela('rol', achados, { lembrar:true, fechados:[...cabecas.values()], pai:filtrando ? null : r => r.pn != null ? cabecas.get(r.serie_id) : null,
    sub:r => r.pn != null && r.projeto_codigo && !filtrando ? 'Projeto ' + esc(r.projeto_nome || r.projeto_codigo) : arqSub(r),
    vazio:filtrando ? 'Nenhum arquivo com esta busca e estes filtros.' : 'Nenhum arquivo.' });
  const tot = document.querySelector('#arq-fb .fb-total');
  if (tot){ tot.hidden = !filtrando; tot.innerHTML = `<b>${achados.length}</b> ${achados.length === 1 ? 'resultado' : 'resultados'}`; }
}

/* ============================================================
   AS PASTAS
   A mesma estrutura técnica (emissor, série, PN), desenhada como pastas:
   cada emissor na cor dele; dentro, cada série com PN é uma pasta e o
   documento único é um arquivo; dentro da série, o template e os PNs.
   Ao lado, quem entra nela. A lista continua a um clique, e a escolha
   fica no navegador.
   ============================================================ */
function arqVisaoPref(){
  try { return localStorage.getItem('nd.arq.visao') === 'lista' ? 'lista' : 'pastas'; } catch(_){ return 'pastas'; }
}
function arqTrocarVisao(v){
  try { localStorage.setItem('nd.arq.visao', v); } catch(_){}
  const r = route();
  if (v === 'lista' && r.sub && /^\d{1,3}$/.test(r.sub2 || '')){ location.hash = '#/arquivos/' + r.sub; return; }
  v === 'pastas' ? arqPastas(arq.rolAtual || '') : arqLista(arq.rolAtual || '');
}
const arqVisaoSeg = atual => UI.recorte([['pastas', 'Pastas'], ['lista', 'Lista']], atual, 'arqTrocarVisao', 'Como ver os arquivos');
const arqSnPasta = sn => String(sn).padStart(3, '0');
function arqPastaHTML({ href, nome, sub, codigo, prefixo, pend }){
  return `<a class="pasta-it" href="${href}">
    <span class="pasta" style="${estiloFamilia(familiaDoEmissor(prefixo))}" aria-hidden="true">
      <span class="fundo"></span><span class="papel"><b></b><b></b><b></b></span><span class="frente"></span></span>
    ${pend ? `<span class="pend" role="img" aria-label="${pend} em revisão" title="${pend} em revisão">${pend}</span>` : ''}
    <span class="nm">${codigo ? `<span class="cd">${esc(codigo)}</span>` : ''}<span class="tt">${esc(nome)}</span></span>
    <span class="sub">${sub}</span></a>`;
}
function arqItemHTML(r){
  const st = ARQ_STATUS[r.status] || ARQ_STATUS.rascunho;
  const rev = r.natureza === 'registro' ? (r.template_rev ? 'tpl Rev. ' + esc(r.template_rev) : '') : (r.rev_vigente ? 'Rev. ' + esc(r.rev_vigente) : '');
  const tit = r.pn != null ? (r.complemento || r.projeto_nome || arqTitulo(r.serie_titulo)) : arqTitulo(r.serie_titulo || r.titulo);
  return `<a class="arq-item${r.natureza === 'template' ? ' tpl' : ''}" href="#/arquivos/${esc(r.codigo)}"
      title="${esc(r.codigo + ' ' + arqNome(r))}">${iconeArquivo(r, 78)}
    <span class="nm"><span class="cd">${esc(r.codigo)}</span><span class="tt">${esc(tit)}</span></span>
    <span class="st">${r.classe === 'confidencial' ? UI.ic('cadeado', 'p') + '<span class="sr">Confidencial, </span>' : ''}${r.natureza === 'template' ? 'Template' : st[0]}${rev ? ', ' + rev : ''}</span>
    ${r.rev_pendente ? UI.estado('espera', 'Em revisão') : ''}</a>`;
}
function arqPastas(pref, sn){
  arq.rolAtual = pref || '';
  /* a busca é da pasta: trocar de pasta a limpa */
  const chave = (pref || '') + '/' + (sn || '');
  if (arq.pastaChave !== chave){ arq.pq = ''; arq.pastaChave = chave; }
  const e = pref ? arqEmissor(pref) : null;
  const cab = sn ? arq.rol.find(r => r.prefixo === pref && r.sn === sn && r.pn == null) : null;
  if (sn && !cab){ history.replaceState(null, '', location.pathname + '#/arquivos/' + pref); return arqPastas(pref); }
  const barra = `<div class="n-barra arq-barra"><div class="n-busca">${UI.ic('buscar')}<input type="search" id="arq-pq" placeholder="Buscar ${cab ? 'nesta pasta' : e ? 'em NRO-' + esc(pref) : 'em todas as pastas'}"
        aria-label="Buscar arquivos" value="${esc(arq.pq || '')}" oninput="arq.pq=this.value;clearTimeout(_arqQ);_arqQ=setTimeout(arqPastasDesenhar,120)"></div>${arqVisaoSeg('pastas')}</div>`;
  const grade = `<div class="n-superficie">${barra}<div id="arq-pastas"></div></div>`;
  $('#main').innerHTML = UI.cab({ trilha:e ? arqTrilha(e, cab) : null, titulo:cab ? arqTitulo(cab.serie_titulo) : e ? e.nome : 'Todos os arquivos', acoes:arqAcoes(pref),
      meta:cab ? [`<span class="n-tag">${esc(ARQ_ESTRUTURAS[arqEstrutura(cab)].rot)}</span>`, `<span class="n-tag">${esc(ARQ_CLASSES[cab.classe][0])}</span>`] : null })
    + (e ? `<div class="n-objeto"><div>${grade}</div><aside class="n-lateral" id="arq-acesso">${UI.secao({ titulo:'Acesso', corpoHtml:UI.esqueleto(2) })}</aside></div>` : arqSecoes('') + grade + '<div id="arq-drive"></div>');
  arq.pastaAtual = { pref, sn: cab ? sn : null };
  arqPastasDesenhar();
  /* quem entra, e as pastas do Drive, chegam depois: a tela não espera por elas */
  const vez = arq.vez;
  arqParte('acesso').then(ok => { if (!ok || !arqAqui(vez)) return;
    if (e){ const el = $('#arq-acesso'); if (el) el.innerHTML = arqAcessoLado(pref, cab ? sn : null); } else arqPastasDoDrive(vez); });
}
function arqPastasDesenhar(){
  const el = $('#arq-pastas'); if (!el) return;
  const { pref, sn } = arq.pastaAtual || {}, q = norm(arq.pq);
  const pendDe = rs => rs.filter(r => arqPendente(r.id)).length;
  const escopo = arq.rol.filter(r => (!pref || r.prefixo === pref) && (!sn || r.sn === sn));
  const ordena = (a, b) => (a.natureza === 'template' ? -1 : 0) - (b.natureza === 'template' ? -1 : 0) || a.sn - b.sn || (a.pn || 0) - (b.pn || 0);
  /* com busca, a pasta fica plana: os arquivos que casam, de qualquer nível abaixo */
  if (q){
    const achados = escopo.filter(r => norm(r.codigo).includes(q) || norm(r.titulo).includes(q)).sort(ordena);
    el.innerHTML = achados.length ? `<p class="n-ajuda" role="status">${arqConta(achados.length, 'arquivo', 'arquivos')}</p><div class="arq-grade">${achados.map(arqItemHTML).join('')}</div>`
      : UI.vazio({ titulo:'Nenhum arquivo com esta busca.', acaoHtml:`<button type="button" class="btn ghost" onclick="arq.pq='';$('#arq-pq').value='';arqPastasDesenhar();$('#arq-pq').focus()">Limpar a busca</button>` });
    return;
  }
  let itens;
  if (!pref){
    itens = arq.emissores.map(e => { const d = arq.rol.filter(r => r.prefixo === e.prefixo), ns = d.filter(r => r.pn == null).length;
      return arqPastaHTML({ href:'#/arquivos/' + e.prefixo, prefixo:e.prefixo, codigo:'NRO-' + e.prefixo, nome:arqCurto(e.nome), pend:pendDe(d),
        sub:`${arqConta(ns, 'série', 'séries')}, ${arqConta(d.length, 'arquivo', 'arquivos')}` }); });
  } else if (!sn){
    const cabs = escopo.filter(r => r.pn == null).sort((a, b) => a.sn - b.sn);
    itens = cabs.map(c => {
      if (!c.multiplo) return arqItemHTML(c);
      const pns = escopo.filter(r => r.serie_id === c.serie_id && r.pn != null), reg = c.tipo === 'registro';
      return arqPastaHTML({ href:`#/arquivos/${pref}/${arqSnPasta(c.sn)}`, prefixo:pref, codigo:c.codigo, nome:arqTitulo(c.serie_titulo), pend:pendDe([c, ...pns]),
        sub:`template, ${reg ? arqConta(pns.length, 'registro', 'registros') : arqConta(pns.length, 'documento', 'documentos')}` });
    });
  } else {
    itens = escopo.sort(ordena).map(arqItemHTML);
  }
  el.innerHTML = itens.length ? `<div class="arq-grade">${itens.join('')}</div>`
    : UI.vazio({ titulo:!pref ? 'Nenhum emissor cadastrado.' : sn ? 'Nenhum PN nesta série.' : 'Nenhuma série neste emissor.',
        acaoHtml:sn && arqPossoAdicionar(pref) ? `<button type="button" class="btn ghost" onclick="arqModalAdicionar('${pref}')">Adicionar</button>` : '' });
}

/* ============================================================
   REVISÕES E TEMPLATES
   ============================================================ */
function arqRevisoes(){
  const itens = arq.pendentes.map(p => ({ p, r: arq.rol.find(r => r.id === p.arquivo_id) })).filter(x => x.r)
    .sort((a, b) => String(a.p.enviado_em).localeCompare(String(b.p.enviado_em)));
  const minhas = itens.filter(x => arqPossoRevisar(x.r)), outras = itens.filter(x => !arqPossoRevisar(x.r));
  const linha = ({ p, r }) => arqItem(r, esc(`${arqEnviada(p, r)}, revisa ${arqRevisores(r)}`), UI.estado('espera', UI.quando(p.enviado_em)));
  $('#main').innerHTML = UI.cab({ titulo:'Para revisar', info:'Quem aprova é o grupo revisor da série. Ninguém aprova a própria versão.' }) + arqSecoes('revisoes')
    + UI.secao({ titulo:`Com você (${minhas.length})`, corpoHtml:UI.lista(minhas.map(linha), UI.vazio({ texto:'Nenhuma versão para você revisar.' })) })
    + UI.secao({ titulo:`Com outras pessoas (${outras.length})`, corpoHtml:UI.lista(outras.map(linha), UI.vazio({ texto:'Nenhuma versão com outras pessoas.' })) });
}

function arqTemplates(){
  const tpls = arq.rol.filter(r => r.natureza === 'template');
  $('#main').innerHTML = UI.cab({ titulo:'Templates', acoes:arqAcoes() }) + arqSecoes('templates')
    + arqTabela('tpl', tpls, { rotulo:'Templates', vazio:'Nenhum template.', sub:t => {
        const usos = arq.rol.filter(r => r.template_id === t.id), velhos = usos.filter(r => r.template_rev && t.rev_vigente && r.template_rev !== t.rev_vigente).length;
        return `${esc(arqComoE(t))}, usado por ${arqConta(usos.length, 'arquivo', 'arquivos')}${velhos ? `, <span class="arq-velho">${velhos} numa revisão anterior</span>` : ''}`; } });
}

/* ---------------- adicionar ----------------
   "Adicionar um arquivo" pode ser coisas bem diferentes, e a tela
   pergunta qual antes de criar: um arquivo real numa série que já
   existe (um PN, que nasce do template da série) ou uma série nova —
   um documento único, ou um template com os PNs que vão nascer dele.
   Revisão nova de um arquivo que já existe não é adicionar: é "Enviar
   revisão", na tela dele.
   Quem pode criar PN: a mesma regra de doc_pode_criar() no banco. */
function arqPossoCriar(r){
  if (docGestor()) return true;
  const meus = gruposEfetivos(arqEu());
  const tem = id => id != null && meus.has(arqGrupoNome(id));
  if (r.classe === 'confidencial') return (r.grupos_leitura || []).some(tem) || tem(r.grupo_revisor);
  return tem(arqEmissor(r.prefixo)?.grupo_id);
}
const arqTemplatesDe = pref => arq.rol.filter(r => r.pn == null && r.multiplo && r.status !== 'obsoleto' && !arqPnOrigem(r)
  && (!pref || r.prefixo === pref) && arqPossoCriar(r)).sort((a, b) => a.codigo.localeCompare(b.codigo));
const arqPossoAdicionar = pref => docGestor() || arqTemplatesDe(pref).length > 0;

const arqAbrirSerie = async (id, pref, est) => { if (await arqParte('config')) arqModalSerie(id, pref, est); };
function arqModalAdicionar(pref){
  const tpls = arqTemplatesDe(pref);
  const op = (icone, titulo, texto, corpo) => `<section class="n-miolo arq-add-op"><div class="n-item">${UI.quadro(icone, pref ? { tom:familiaDoEmissor(pref) } : {})}<span class="n-item-tx"><b>${titulo}</b><small>${texto}</small></span></div>${corpo}</section>`;
  abreModal(`<h3>Adicionar ${pref ? 'em NRO-' + esc(pref) : 'arquivo'}</h3>
    <div class="arq-add">
      ${op('documento', 'Arquivo de uma série', 'PN novo a partir do template: ata, relatório de teste, termo de abertura.',
        tpls.length ? UI.campo({ id:'aa-tpl', rotulo:'Série', opcoes:tpls.map(r => [r.serie_id, `${r.codigo} ${arqTitulo(r.titulo)} (${r.tipo === 'registro' ? 'cada PN é um registro' : 'cada PN é um documento'})`]) })
          + `<div class="n-acoes"><button type="button" class="btn solid" onclick="arqModalNovoPN(document.getElementById('aa-tpl').value)">Continuar</button></div>`
        : `<p class="n-ajuda">Nenhuma série com PN em que você possa criar${pref ? ' neste emissor' : ''}.</p>`)}
      ${docGestor() ? op('modelo', 'Série nova', 'Tipo de arquivo que não existe: o documento único ou o template dos PNs.',
        `<div class="n-acoes">${['unico', 'documentos', 'registros'].map(k => `<button type="button" class="btn ghost" onclick="arqAbrirSerie(null, '${pref || ''}', '${k}')" title="${esc(ARQ_ESTRUTURAS[k].frase)}">${ARQ_ESTRUTURAS[k].rot}</button>`).join('')}</div>`)
        : '<p class="n-ajuda">Série nova: solicite ao PMO.</p>'}
    </div>
    <div class="n-acoes"><button type="button" class="btn" onclick="fechaModal()">Cancelar</button></div>`, 'largo');
}

/* ---------------- PN novo ---------------- */
function arqModalNovoPN(serieId, projetoId){
  const cab = arq.rol.find(x => x.serie_id === serieId && x.pn == null);
  if (!cab) return;
  const projs = (state.projetos || []).filter(p => p.status !== 'encerrado');
  const reg = cab.tipo === 'registro';
  const prox = Math.max(0, ...arq.rol.filter(x => x.serie_id === serieId && x.pn != null).map(x => x.pn)) + 1;
  abreModal(`<h3>Novo PN de ${esc(cab.codigo)}</h3>
    <div class="n-miolo arq-nasce-pn">
      <p><b>${esc(cab.codigo)}-${prox}</b>, ${reg ? '<strong>registro</strong>' : '<strong>documento</strong>'} da série ${esc(arqTitulo(cab.titulo))}.</p>
      <p class="n-ajuda">Template ${esc(cab.codigo)}${cab.rev_vigente ? ' Rev. ' + esc(cab.rev_vigente) : ''}.${reg ? ' Aprovado, o registro não se altera.' : ''}</p></div>
    ${UI.campo({ id:'apn-tit', rotulo:'Complemento do título', opcional:true, exemplo:'Bancada 2, reunião geral de setembro' })}
    ${UI.campo({ id:'apn-pj', rotulo:'Projeto', valor:projetoId || '', opcoes:[['', 'Nenhum'], ...projs.map(p => [p.id, `${p.nome} (${p.codigo})`])], extra:projetoId ? { disabled:true } : {} })}
    <div class="n-acoes"><button type="button" class="btn" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="apn-btn" onclick="arqCriarPN('${serieId}')">Criar PN</button></div>`);
}
async function arqCriarPN(serieId, projetoId, titulo){
  const p = { serie_id: serieId, projeto_id: projetoId ?? ($('#apn-pj')?.value || null), titulo: titulo ?? ($('#apn-tit')?.value.trim() || null) };
  const { data, error } = await sb.rpc('doc_arquivo_criar', { p });
  if (error) return falha(error, 'Erro ao criar');
  if (data?.status === 'ja_existe'){ fechaModal(); toast(`Este projeto já tem o seu: ${data.codigo}.`); location.hash = '#/arquivos/' + data.codigo; return; }
  if (data?.status !== 'ok') return toast(motivoRPC(data, null, 'Não foi possível criar'), true);
  const escreve = !!arqFormulario({ serie_id: serieId });
  fechaModal(); toast(`${data.codigo} criado. ${escreve ? 'O rascunho é salvo automaticamente.' : 'Envie a primeira versão.'}`);
  await arqCarregar(true);
  location.hash = '#/arquivos/' + data.codigo + (escreve ? '/escrever' : '');
}

/* ============================================================
   O ROL DE UM PROJETO
   O padrão de projeto aplicado a ele: cada série do padrão vira uma
   linha — o PN do projeto, se existe, ou uma linha "a criar". As
   séries de "vários" listam todos os PNs do projeto. PN do projeto
   fora do padrão aparece no fim, em "outros".
   ============================================================ */
async function arqRolDoProjeto(pj, podeCriar){
  await arqCarregar(true);
  if (arq.erro) return { html: UI.nota('erro', 'O controle de arquivos não está no banco: falta a migração <code>db/v20_projetos_arquivos.sql</code>. Avise a administração.'), resumo: null };
  const doProjeto = arq.rol.filter(r => r.projeto_id === pj.id), noPadrao = new Set(), linhas = [];
  const resumo = { ativos:0, revisao:0, rascunho:0, criar:0 };
  arq.padrao.forEach(pd => {
    const cab = arq.rol.find(r => r.serie_id === pd.serie_id && r.pn == null); if (!cab) return;
    noPadrao.add(pd.serie_id);
    const pns = doProjeto.filter(r => r.serie_id === pd.serie_id).sort((a, b) => a.pn - b.pn);
    pns.forEach(r => { linhas.push({ ...r, nota: `${esc(arqComoE(r))}, ${esc(ARQ_SUBTIPOS[r.subtipo])}${pd.quantidade === 'varios' ? ', um de vários' : ''}` });
      resumo[r.status === 'ativo' ? 'ativos' : arqPendente(r.id) || r.status === 'em_revisao' ? 'revisao' : 'rascunho']++; });
    if (!pns.length || pd.quantidade === 'varios'){
      if (!pns.length) resumo.criar++;
      linhas.push({ chave:'novo-' + pd.serie_id, previsto:true, codigo:cab.codigo + '-?', prefixo:cab.prefixo, titulo:cab.titulo, natureza:cab.tipo === 'registro' ? 'registro' : 'documento', serie_id:pd.serie_id,
        nota:`${pns.length ? 'Mais um' : 'A criar'}, ${cab.tipo === 'registro' ? 'um registro' : 'um documento'} do template ${esc(cab.codigo)}${cab.rev_vigente ? ' Rev. ' + esc(cab.rev_vigente) : ''}` });
    }
  });
  const outros = doProjeto.filter(r => !noPadrao.has(r.serie_id));
  if (outros.length && linhas.length) linhas.forEach(l => { l.faixa = 'Padrão de projeto'; });
  outros.forEach(r => linhas.push({ ...r, faixa:'Fora do padrão' }));
  return { html: arqTabela('projeto', linhas, { rotulo:'Arquivos do projeto', ordem:null, grupo:outros.length ? r => r.faixa : null, sub:r => r.nota || arqSub(r),
    criar:r => podeCriar ? `<button type="button" class="btn ghost mini" onclick="arqCriarPN('${r.serie_id}', '${pj.id}', null)">${UI.ic('mais')}Criar</button>` : '<span class="dim">A criar</span>',
    vazio:'Nenhuma série no padrão de projeto.' }), resumo };
}

/* ============================================================
   EXPORTAR — a planilha no formato da NRO-PUB-001
   Uma aba por emissor, as mesmas colunas: código, nome, a estrutura
   (a coluna sem cabeçalho ao lado do nome, com as mesmas frases),
   status, tipo, subtipo, classe, redigido/revisado/aprovado por, e
   Rev. B a P com responsável, data e change log. Para quem ainda
   precisa do .xlsx (uma auditoria, o Drive CTA).
   ============================================================ */
const XLSX_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const PARA_PLANILHA = {
  status: { ativo:'EM VIGÊNCIA', rascunho:'RASCUNHO', em_revisao:'EM REVISÃO', obsoleto:'SUBSTITUÍDO' },
  subtipo: { politica:'POLÍTICA', procedimento:'PROCEDIMENTO', manual:'MANUAL/GUIA', template:'TEMPLATE/MODELO',
    formulario:'FORMULÁRIO', planilha:'PLANILHA', checklist:'LISTA/CHECKLIST', relatorio:'RELATÓRIO', ata:'ATA',
    inventario:'INVENTÁRIO', declaracao:'DECLARAÇÃO', outro:'OUTROS' },
  classe: { publico:'PÚBLICO', controlado:'CONTROLADO', confidencial:'CONFIDENCIAL' }
};
async function arqExportar(soPrefixo){
  try{
    if (!window.XLSX) await carregarLib(XLSX_CDN);
    await arqCarregar(true);
    const rv = await sb.from('doc_revisoes').select('arquivo_id,rev,estado,enviado_nome,enviado_em,revisor_nome,revisado_em,mudancas')
      .in('estado', ['aprovada', 'substituida']);
    const revs = rv.data || [];
    const d = x => x ? String(x).slice(0, 10).split('-').reverse().join('/') : '';
    const wb = XLSX.utils.book_new();
    const letras = 'BCDEFGHIJKLMNOP'.split('');
    const cab1 = ['CÓDIGO', 'NOME DO ARQUIVO', '', 'STATUS', 'TIPO', 'SUBTIPO', 'CLASSE', 'REDIGIDO POR', '', 'REVISADO POR', '', 'APROVADO POR', '',
      ...letras.flatMap(l => ['Rev. ' + l, '', ''])];
    const cab2 = ['', '', '', '', '', '', '', 'AUTOR', 'DATA', 'REVISADOR', 'DATA', 'APROVADOR', 'DATA',
      ...letras.flatMap(() => ['RESPONSÁVEL', 'DATA', 'CHANGE LOG'])];
    /* a coluna de estrutura: a frase da série na cabeça (o avulso fica
       em branco, como na planilha); no PN, de qual série ele é filho */
    const estrutura = r => r.pn != null
      ? `um ${r.tipo === 'registro' ? 'registro' : 'documento'}, pn da série ${arq.rol.find(x => x.serie_id === r.serie_id && x.pn == null)?.codigo || ''}`
      : arqEstrutura(r) === 'avulso' ? '' : ARQ_ESTRUTURAS[arqEstrutura(r)].frase;
    arq.emissores.filter(e => !soPrefixo || e.prefixo === soPrefixo).forEach(e => {
      const linhas = arq.rol.filter(r => r.prefixo === e.prefixo).sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric:true }));
      const dados = linhas.map(r => {
        const doArq = revs.filter(v => v.arquivo_id === r.id);
        const a = doArq.find(v => v.rev === 'A' || v.rev == null);
        const lin = [r.codigo, r.titulo, estrutura(r), PARA_PLANILHA.status[r.status], r.tipo === 'registro' ? 'REGISTRO' : 'DOCUMENTO',
          PARA_PLANILHA.subtipo[r.subtipo] || '', PARA_PLANILHA.classe[r.classe] || '',
          a?.enviado_nome || r.autor_nome || '', d(a?.enviado_em), a?.revisor_nome || '', d(a?.revisado_em), '', ''];
        letras.forEach(l => { const v = doArq.find(x => x.rev === l); lin.push(v?.enviado_nome || '', d(v?.revisado_em), v?.mudancas || ''); });
        return lin;
      });
      const ws = XLSX.utils.aoa_to_sheet([cab1, cab2, ...dados]);
      ws['!merges'] = [0, 1, 3, 4, 5, 6].map(c => ({ s:{ r:0, c }, e:{ r:1, c } }))
        .concat([7, 9, 11].map(c => ({ s:{ r:0, c }, e:{ r:0, c: c + 1 } })))
        .concat(letras.map((_, i) => ({ s:{ r:0, c: 13 + i * 3 }, e:{ r:0, c: 15 + i * 3 } })));
      ws['!cols'] = [{ wch:14 }, { wch:48 }, { wch:46 }, { wch:14 }, { wch:12 }, { wch:18 }, { wch:14 }];
      XLSX.utils.book_append_sheet(wb, ws, 'NRO-' + e.prefixo);
    });
    XLSX.writeFile(wb, `NRO-PUB-001 CONTROLE DE DOCUMENTOS E REGISTROS (portal ${new Date().toISOString().slice(0, 10)}).xlsx`);
  }catch(e){ falha(e, 'Erro ao exportar'); }
}

registrarBusca({
  fonte:'arquivos', rotulo:'Arquivos',
  buscar: (t) => filtrarSimples(arq.rol.map(r => ({
    codigo: r.codigo, titulo: arqNome(r),
    sub: [arqNatureza(r), (ARQ_STATUS[r.status] || [])[0], r.rev_vigente ? 'Rev. ' + r.rev_vigente : ''].filter(Boolean).join(', '),
    href: '#/arquivos/' + r.codigo })), t, 6)
});
