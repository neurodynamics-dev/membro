/* ============================================================
   TRABALHOS
   Um trabalho é um projeto pequeno: um conjunto de atividades, quase
   sempre passado a trainees, citado pelo número ("o trabalho 5"). Não tem
   nome, só uma referência. Pode ser um estudo de viabilidade, o começo de
   um projeto, uma etapa ou uma campanha.

   A equipe é um grupo (NRO_TRABALHO_<número>, dentro de NRO_TRABALHOS) e o
   quadro é o desse grupo em Atividades, desenhado aqui pelo mod-atividades.
   Os responsáveis cuidam da equipe. Gente de fora entra como convidado, com
   um membro efetivo que responde por ela. O plano com prazo, horas e riscos
   mora na plataforma Projects, no endereço com o mesmo código.

     #/projetos/trabalhos[/novo]    os trabalhos
     #/projetos/alocacao            pessoas e trabalhos: quem está em quê
     #/projetos/TRB-5               a ficha
     #/projetos/TRB-5/quadro        o quadro (mod-atividades)
     #/projetos/TRB-5/documentos    os documentos

   O roteador de Projetos (mod-projetos) chama pageTrabalhos. A ficha da
   pessoa (mod-gestao) chama trbHabilidadesHTML e modalHabilidades, depois de
   carregarModulo('trabalhos'). Precisa de db/2.23.0_trabalhos.sql.
   ============================================================ */

const trab = {
  lista:[], tconv:[], docs:[], conv:[], hab:new Map(), catalogo:[], rol:null, erro:null, em:0,
  aloc:{ visao:'trabalhos', q:'', quem:'trainees', so:'abertos', sel:null, arrastando:null },
  ed:null, eq:null
};
const TRB_TIPOS = { viabilidade:'Estudo de viabilidade', desenvolvimento:'Início de projeto', etapa:'Etapa de projeto',
  campanha:'Campanha', outro:'Outro' };
const TRB_STATUS = { a_iniciar:['A iniciar', 'aberto'], em_andamento:['Em andamento', 'andamento'],
  pausado:['Pausado', 'espera'], concluido:['Concluído', 'aprovado'], cancelado:['Cancelado', 'cancelado'] };
const TRB_CENARIO = [['forcas', 'Forças'], ['fraquezas', 'Fraquezas'], ['oportunidades', 'Oportunidades'], ['ameacas', 'Ameaças']];
const TRB_TEXTOS = [['escopo', 'Escopo do trabalho'], ['justificativa', 'Justificativa'], ['entregaveis', 'Entregáveis'],
  ['dependencias', 'Necessidades e dependências'], ['criterios', 'Critérios de sucesso']];
const CONV_MOTIVOS = { integracao:'Integração à equipe', intercambio:'Intercâmbio', convite:'Convite', conveniencia:'Conveniência' };
const TRB_ATIVOS = ['Ativo', 'Em pausa / avaliação'];

const trbEu = () => state.perfil?.registro ?? null;
const trbEuM = () => (state.membros || []).find(m => m.registro === trbEu());
const trbGrupo = t => grupoPorId(t?.grupo_id);
const trbHref = t => '#/projetos/' + t.codigo;
const trbPill = st => { const [t, k] = TRB_STATUS[st] || TRB_STATUS.a_iniciar; return UI.estado(k, t); };
/* o plano no Projects: abre pelo código, e o Projects cria se ainda não houver */
const trbPlano = t => `${PLATAFORMAS.find(p => p.nome === 'Projects').href}/#/p/${encodeURIComponent(t.codigo)}`;
const trbCodigo = c => `<span class="n-cod">${esc(c)}</span>`;
const trbProjeto = t => (state.projetos || []).find(p => p.id === t.projeto_id) || null;
/* a mesma regra de trabalho_pode_editar(): a gestão, os responsáveis e
   quem responde pelo grupo do trabalho ou por um acima dele */
function trbPodeEditar(t){
  if (trabalhoGestor()) return true;
  const eu = trbEu(); if (eu == null) return false;
  return (t.responsaveis || []).includes(eu) || gruposAcima(trbGrupo(t)).some(g => (g.responsaveis || []).includes(eu));
}
const trbDaEquipe = (t, m) => !!trbGrupo(t) && gruposEfetivos(m).has(trbGrupo(t).nome);
const trbPodeDoc = t => trbPodeEditar(t) || trbDaEquipe(t, trbEuM());
const trbPodeConvidar = () => trabalhoGestor() || trab.lista.some(t => (t.responsaveis || []).includes(trbEu()));

/* a equipe: quem está no grupo (contando subgrupos), os responsáveis primeiro */
function trbEquipe(t){
  const g = trbGrupo(t); if (!g) return [];
  const resp = t.responsaveis || [];
  return (state.membros || []).filter(m => TRB_ATIVOS.includes(m.status) && gruposEfetivos(m).has(g.nome))
    .sort((a, b) => (resp.includes(b.registro) - resp.includes(a.registro)) || (resp.indexOf(a.registro) - resp.indexOf(b.registro))
      || a.nome.localeCompare(b.nome, 'pt-BR'));
}
const trbConvidados = t => trab.tconv.filter(x => x.trabalho_id === t.id)
  .map(x => trab.conv.find(c => c.id === x.convidado_id)).filter(c => c && c.ativo);
const trbDoConvidado = c => trab.tconv.filter(x => x.convidado_id === c.id).map(x => trab.lista.find(t => t.id === x.trabalho_id)).filter(Boolean);
const trbHab = reg => trab.hab.get(reg) || { tem:[], quer:[] };
const nomeCurto = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1] : p[0] || ''; };
/* o convidado no lugar de um membro: o avatar lê nome e foto_url */
const convAvatar = (c, px, fs) => avatarFoto({ nome:c.nome, foto_url:c.foto_url }, px, fs);

/* ---------------- carga ---------------- */
async function trbCarregar(forcar){
  if (!forcar && trab.em && Date.now() - trab.em < 15000) return;
  const [t, tc, d, h, c, cat] = await Promise.all([
    sb.from('trabalhos').select('*').order('numero'),
    sb.from('trabalho_convidados').select('*'),
    sb.from('trabalho_documentos').select('*').order('ordem'),
    sb.from('membro_habilidades').select('*'),
    sb.rpc('convidados_lista'),
    sb.from('ps_competencias').select('grupo,nome,ativa,ordem').order('ordem')
  ]);
  if (t.error){ trab.erro = t.error; return; }
  trab.erro = null; trab.em = Date.now();
  trab.lista = (t.data || []).sort((a, b) => a.numero - b.numero);
  trab.tconv = tc.data || [];
  trab.docs = d.data || [];
  trab.hab = new Map((h.data || []).map(x => [x.registro, x]));
  trab.conv = Array.isArray(c.data) ? c.data : [];
  trab.catalogo = cat.error ? [] : (cat.data || []).filter(x => x.ativa !== false);
  /* o menu e a busca leem a lista da casca: fica igual à daqui */
  state.trabalhos = trab.lista.map(x => ({ id:x.id, numero:x.numero, codigo:x.codigo, referencia:x.referencia, tipo:x.tipo,
    status:x.status, grupo_id:x.grupo_id, projeto_id:x.projeto_id, responsaveis:x.responsaveis }));
  desenharMenu();
}
async function trbRecarregarFichas(){
  const r = await sb.from('membros').select('registro,grupos');
  (r.data || []).forEach(x => { const m = (state.membros || []).find(y => y.registro === x.registro); if (m) m.grupos = x.grupos; });
  desenharMenu();
}

/* ---------------- rota ---------------- */
const trbAqui = h => location.hash === h;
async function pageTrabalhos(sub, sub2){
  const h = location.hash;
  if (!trab.em) $('#main').innerHTML = UI.cab({ titulo:sub === 'alocacao' ? 'Pessoas e trabalhos' : 'Trabalhos' }) + `<div class="n-superficie">${UI.esqueleto(5)}</div>`;
  await trbCarregar(true);
  /* quem saiu desta tela enquanto ela carregava não volta para ela */
  if (!trbAqui(h)) return;
  if (trab.erro){
    $('#main').innerHTML = UI.cab({ titulo:'Trabalhos' }) + UI.nota('erro', `<b>Os trabalhos não carregaram.</b><p>${esc(trab.erro.message || '')} Confira a conexão e recarregue a página. Se faltar uma tabela no banco, aplique <code>db/2.23.0_trabalhos.sql</code>.</p>`);
    return;
  }
  if (sub === 'alocacao') return trbAlocacao();
  if (sub === 'trabalhos'){
    trbLista();
    if (sub2 === 'novo' && trabalhoGestor()) trbModal();
    return;
  }
  const cod = String(sub).toUpperCase(), t = trab.lista.find(x => x.codigo === cod);
  if (!t){
    $('#main').innerHTML = UI.cab({ voltar:['Trabalhos', '#/projetos/trabalhos'], titulo:'Trabalho não encontrado' })
      + UI.vazio({ titulo:`Nenhum trabalho com o código ${cod}`, acaoHtml:'<a class="btn ghost" href="#/projetos/trabalhos">Ver os trabalhos</a>' });
    return;
  }
  return trbPagina(t, ['quadro', 'documentos'].includes(sub2) ? sub2 : '');
}

/* ============================================================
   A LISTA
   ============================================================ */
const trbResponsaveis = t => (t.responsaveis || []).map(r => nomeCurto(nomeDe(r)));
function trbLista(){
  const abertos = trab.lista.filter(TRB_ABERTO), eu = trbEuM(), meus = new Set(eu ? trabalhosDe(eu).map(t => t.id) : []), n = abertos.filter(t => meus.has(t.id)).length;
  const semDono = abertos.filter(t => !(t.responsaveis || []).length).length;
  $('#main').innerHTML = UI.cab({ titulo:'Trabalhos',
      guia:trab.lista.length ? [`${abertos.length} ${abertos.length === 1 ? 'aberto' : 'abertos'}.`, n ? `Você está em ${n}.` : '', semDono ? `${semDono === 1 ? 'Um está' : `${semDono} estão`} sem responsável.` : ''].filter(Boolean).join(' ') : '',
      acoes:trabalhoGestor() ? [`<button type="button" class="btn solid" onclick="trbModal()">${UI.ic('mais')}Novo trabalho</button>`] : [] })
    + UI.tabela({ id:'trabalhos', rotulo:'Trabalhos', linhas:trab.lista, chave:t => t.id, conta:['trabalho', 'trabalhos'], href:trbHref, csv:'trabalhos.csv', ordem:['numero', 1],
      inicial:{ filtros:{ situacao:'abertos' } }, apagada:t => !TRB_ABERTO(t),
      busca:{ exemplo:'Número, referência ou pessoa', texto:t => [t.codigo, 'trabalho ' + t.numero, t.referencia, t.alocacao, TRB_TIPOS[t.tipo], t.ciclo, trbProjeto(t)?.nome, ...trbEquipe(t).map(m => m.nome)].filter(Boolean).join(' ') },
      filtros:[{ chave:'situacao', nome:'Situação', todos:'Todas', opcoes:[['abertos', 'Abertos'], ['fechados', 'Concluídos e cancelados']], valor:t => TRB_ABERTO(t) ? 'abertos' : 'fechados' },
        ...(meus.size ? [{ chave:'quem', nome:'Equipe', opcoes:[['eu', 'Com você']], valor:t => meus.has(t.id) ? 'eu' : '' }] : []),
        { chave:'tipo', nome:'Tipo', opcoes:Object.entries(TRB_TIPOS).filter(([k]) => trab.lista.some(t => t.tipo === k)), valor:t => t.tipo }],
      colunas:[
        { chave:'numero', nome:'Trabalho', cel:'nome', largura:'34%', valor:t => t.numero, html:t => `<span class="trb-ref"><span class="trb-num mini" aria-hidden="true">${t.numero}</span><span><b>${esc(t.referencia)}</b><small>${esc([t.codigo, TRB_TIPOS[t.tipo] || 'Outro', trbProjeto(t)?.nome].filter(Boolean).join(', '))}</small></span></span>` },
        { chave:'referencia', nome:'Referência', escondida:true, valor:t => t.referencia }, { chave:'codigo', nome:'Código', escondida:true, valor:t => t.codigo },
        { chave:'situacao', nome:'Situação', cel:'fim', valor:t => (TRB_STATUS[t.status] || TRB_STATUS.a_iniciar)[0], html:t => trbPill(t.status) },
        { chave:'equipe', nome:'Equipe', ordena:false, valor:t => [...trbEquipe(t), ...trbConvidados(t)].map(m => m.nome).join(', '), html:t => trbRostos(t, 5) },
        { chave:'responsavel', nome:'Responsável', cel:'nao', valor:t => trbResponsaveis(t).join(', '), html:t => trbResponsaveis(t).length ? esc(trbResponsaveis(t).join(', ')) : '<span class="trb-falta">Sem responsável</span>' },
        { chave:'alocacao', nome:'Perfil necessário', cel:'rot', valor:t => t.alocacao || '' },
        { chave:'complexidade', nome:'Complexidade', cel:'nao', valor:t => t.complexidade, html:t => trbPontos(t.complexidade) },
        { chave:'esforco', nome:'Esforço', cel:'nao', valor:t => t.esforco, html:t => trbPontos(t.esforco) },
        { chave:'ciclo', nome:'PS de origem', escondida:true, valor:t => t.ciclo }, { chave:'inicio', nome:'Início', escondida:true, valor:t => t.inicio }, { chave:'fim', nome:'Fim', escondida:true, valor:t => t.fim }],
      vazio:{ titulo:'Nenhum trabalho.' } });
}
const trbPontos = n => n ? UI.medida(+n, 5, `${n} de 5`) : '';
/* quem está no trabalho: o convidado vem com o anel tracejado */
function trbRostos(t, max){
  const eq = trbEquipe(t), cv = trbConvidados(t), nomes = [...eq.map(m => m.nome), ...cv.map(c => c.nome + ', de fora')].join(', ');
  const ps = [...eq.map(m => avatarFoto(m, 26, 9)), ...cv.map(c => `<span class="conv-anel">${convAvatar(c, 26, 9)}</span>`)];
  return ps.length ? `<span class="pj-rostos" role="img" aria-label="${esc(nomes)}" title="${esc(nomes)}">${ps.slice(0, max).join('')}${ps.length > max ? `<span class="mais">e mais ${ps.length - max}</span>` : ''}</span>`
    : '<span class="trb-falta">Ninguém</span>';
}

/* ============================================================
   UM TRABALHO
   ============================================================ */
async function trbPagina(t, aba){
  const pj = trbProjeto(t), edito = trbPodeEditar(t), nDocs = trab.docs.filter(d => d.trabalho_id === t.id).length;
  $('#main').innerHTML = UI.cab({ voltar:['Trabalhos', '#/projetos/trabalhos'], titulo:'Trabalho ' + t.numero, guia:t.referencia,
      meta:[trbCodigo(t.codigo), trbPill(t.status), `<span class="n-tag">${esc(TRB_TIPOS[t.tipo] || 'Outro')}</span>`,
        pj ? `<a class="trb-pj" href="#/projetos/${esc(pj.codigo)}">${logoProjeto(pj.logo_semente, 20, pj.nome)}${esc(pj.nome)}</a>` : ''].filter(Boolean),
      acoes:[edito ? `<button type="button" class="btn ghost" onclick="trbModal('${t.id}')">${UI.ic('editar')}Editar</button>` : '',
        edito ? `<button type="button" class="btn ghost" onclick="trbModalEquipe('${t.id}')">${UI.ic('pessoas')}Pessoas</button>` : '',
        `<a class="btn solid" href="${esc(trbPlano(t))}" target="_blank" rel="noopener">Abrir o plano no Projects${UI.ic('externo')}</a>`].filter(Boolean) })
    + UI.secoes([['', 'Ficha', trbHref(t)], ['quadro', 'Quadro', trbHref(t) + '/quadro'], ['documentos', 'Documentos', trbHref(t) + '/documentos', nDocs || '']], aba, 'Trabalho')
    + '<div id="trb-corpo"></div>';
  if (aba === 'quadro') return trbQuadro(t);
  if (aba === 'documentos') return trbDocumentos(t);
  trbFicha(t);
}

function trbFicha(t){
  const textos = TRB_TEXTOS.filter(([k]) => (t[k] || '').trim());
  const cen = t.cenario || {}, temCen = TRB_CENARIO.some(([k]) => (cen[k] || []).length);
  const principal = textos.length || temCen ? `<article class="n-superficie trb-ficha">${textos.map(([k, l]) => `<section class="trb-sec"><h2>${l}</h2><div class="md">${md(t[k])}</div></section>`).join('')}
      ${temCen ? `<section class="trb-sec"><h2>Cenário</h2><div class="trb-swot">${TRB_CENARIO.map(([k, l]) =>
          `<div class="n-miolo q q-${k}"><h3>${l}</h3>${(cen[k] || []).length ? `<ul>${cen[k].map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="pj-nada">Nada escrito</p>'}</div>`).join('')}</div></section>` : ''}</article>`
    : `<div class="n-superficie">${UI.vazio({ titulo:'Ficha em branco.',
        acaoHtml:trbPodeEditar(t) ? `<button type="button" class="btn ghost" onclick="trbModal('${t.id}')">Preencher a ficha</button>` : '' })}</div>`;
  const pares = [t.ciclo && ['PS de origem', esc(t.ciclo)], t.inicio && ['Início', esc(UI.dataCurta(t.inicio))], t.fim && ['Fim', esc(UI.dataCurta(t.fim))], t.alocacao && ['Perfil necessário', esc(t.alocacao)],
    t.complexidade && ['Complexidade', trbPontos(t.complexidade)], t.esforco && ['Esforço', trbPontos(t.esforco)]].filter(Boolean);
  $('#trb-corpo').innerHTML = `<div class="n-objeto"><div>${principal}</div><aside class="n-lateral">${trbEquipeHTML(t)}${pares.length ? UI.secao({ titulo:'Ficha', corpoHtml:UI.pares(pares) }) : ''}</aside></div>`;
}
function trbEquipeHTML(t){
  const eq = trbEquipe(t), cv = trbConvidados(t), resp = t.responsaveis || [], g = trbGrupo(t), fora = resp.filter(r => !eq.some(m => m.registro === r));
  const marca = '<span class="pj-sup">Responsável</span>', linhas = [
    ...eq.map(m => UI.item({ href:'#/pessoas/' + m.registro, classe:'pj-membro', iconeHtml:avatarFoto(m, 36, 12), titulo:m.nome, detalhe:[m.cargo || 'Sem cargo', m.departamento].filter(Boolean).join(', '), fimHtml:resp.includes(m.registro) ? marca : '' })),
    ...fora.map(r => UI.item({ classe:'pj-membro', titulo:nomeDe(r), detalhe:'Fora da equipe', fimHtml:marca })),
    ...cv.map(c => UI.item({ classe:'pj-membro', quebra:true, iconeHtml:`<span class="conv-anel">${convAvatar(c, 36, 12)}</span>`, titulo:c.nome,
      detalhe:`${CONV_MOTIVOS[c.motivo] || 'Convite'}${c.instituicao ? `, ${c.instituicao}` : ''}. ${nomeCurto(nomeDe(c.responsavel))} responde`, fimHtml:'<span class="n-tag">De fora</span>' }))];
  return UI.secao({ titulo:'Equipe', id:'trb-equipe',
    info:g ? `Formada pelo grupo ${g.nome}, dentro de ${gruposAcima(g)[1]?.nome || 'NRO_TRABALHOS'}. Dá edição do quadro de atividades do trabalho.${cv.length ? ' Pessoas de fora não têm conta no SOMA.' : ''}` : '',
    acaoHtml:trbPodeEditar(t) ? `<button type="button" class="btn ghost mini" onclick="trbModalEquipe('${t.id}')">Gerenciar</button>` : '',
    corpoHtml:(resp.length ? '' : UI.nota('atencao', `Trabalho sem responsável.${trabalhoGestor() ? ' Escolha um em Editar.' : ''}`))
      + UI.lista(linhas, '<p class="pj-nada">Ninguém na equipe.</p>') });
}

/* ---------------- o quadro: o do grupo, desenhado por mod-atividades ---------------- */
async function trbQuadro(t){
  const el = $('#trb-corpo'), h = location.hash;
  el.innerHTML = `<div class="n-superficie">${UI.esqueleto(4)}</div>`;
  try { await carregarModulo('atividades'); await atvCarregar(true); }
  catch(e){ if (trbAqui(h)) el.innerHTML = UI.nota('erro', `O quadro não chegou (${esc(e.message)}). Confira a conexão e recarregue a página.`); return; }
  if (!trbAqui(h)) return;
  if (atividades.erro){ el.innerHTML = avisoSemMigracao(); return; }
  const g = atividades.grupos.find(x => x.id === t.grupo_id);
  if (!g){ el.innerHTML = `<div class="n-superficie">${UI.vazio({ titulo:'Trabalho sem quadro de atividades.' })}</div>`; return; }
  if (!posso.ver(g)){ el.innerHTML = `<div class="n-superficie">${UI.vazio({ titulo:'Quadro restrito à equipe do trabalho.' })}</div>`; return; }
  atividades.grupoAtual = g;
  atividades.filtro = { q:'', pessoa:null, so:'', etiqueta:'' };
  el.innerHTML = `<p class="n-ajuda trb-quadro-topo">${atvLead(atvDoQuadro(g.id))}${posso.editar(g) ? '' : ' <span>Edição restrita à equipe.</span>'} <a href="#/atividades/${esc(g.prefixo)}">Abrir em Atividades</a></p><div id="kanban"></div>`;
  desenhaColunas();
}

/* ---------------- os documentos ---------------- */
async function trbRol(){
  if (trab.rol) return trab.rol;
  const [r] = await Promise.all([sb.from('doc_rol').select('*').order('codigo'), carregarModulo('arquivos').catch(() => {})]);
  trab.rol = r.error ? [] : (r.data || []);
  return trab.rol;
}
const TRB_DOC_ESTADO = { rascunho:['rascunho', 'Rascunho'], em_revisao:['andamento', 'Em revisão'], ativo:['aprovado', 'Em vigor'], obsoleto:['cancelado', 'Obsoleto'] };
const trbDocQuadro = r => UI.quadro('documento', { tom:familiaDoEmissor(r.prefixo) });
/* o nome como Arquivos escreve: em caixa de frase, com o complemento do PN */
const trbDocNome = r => typeof arqNome === 'function' ? arqNome(r) : r.titulo;
const trbDocFormato = r => typeof formatoDe === 'function' ? FORMATOS[formatoDe(r)] || '' : '';
async function trbDocumentos(t){
  const el = $('#trb-corpo'), pode = trbPodeDoc(t), h = location.hash;
  el.innerHTML = `<div class="n-superficie">${UI.esqueleto(3)}</div>`;
  const docs = trab.docs.filter(d => d.trabalho_id === t.id), rol = docs.some(d => d.arquivo_id) ? await trbRol() : [];
  if (!trbAqui(h) || !el.isConnected) return;
  const linha = d => {
    const r = d.arquivo_id ? rol.find(x => x.id === d.arquivo_id) : null, nome = r?.codigo || d.titulo || '';
    const tirar = pode ? `<button type="button" class="n-bic trb-doc-tira" aria-label="Tirar ${esc(nome)} do trabalho" data-dica="Tirar do trabalho" onclick="trbDocTirar('${d.id}','${t.id}')">${UI.ic('fechar')}</button>` : '';
    if (r) return UI.item({ href:'#/arquivos/' + r.codigo, classe:'trb-doc', iconeHtml:trbDocQuadro(r), titulo:trbDocNome(r), detalheHtml:`${trbCodigo(r.codigo)}${r.rev_vigente ? ` Rev. ${esc(r.rev_vigente)}` : ''}${trbDocFormato(r) ? `, <span class="trb-fmt">${esc(trbDocFormato(r))}</span>` : ''}`,
      fimHtml:UI.estado(...(TRB_DOC_ESTADO[r.status] || ['rascunho', r.status])) + tirar });
    if (!d.url) return '';
    let host = ''; try { host = new URL(d.url).hostname.replace(/^www\./, ''); } catch(_){}
    return UI.item({ classe:'trb-doc', iconeHtml:UI.quadro('link', { tom:'nexo' }), tituloHtml:`<a class="n-cobre" href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.titulo)}</a>`, detalhe:[host, d.nota].filter(Boolean).join(', '),
      fimHtml:`<span class="trb-fora">${UI.ic('externo')}</span>${tirar}` });
  };
  el.innerHTML = UI.secao({ titulo:'Documentos', id:'trb-docs', info:'A leitura de cada arquivo segue a classe dele em Arquivos.',
    acaoHtml:pode ? `<div class="n-acoes"><button type="button" class="btn ghost mini" onclick="trbModalDocLink('${t.id}')">${UI.ic('link')}Pôr link</button><button type="button" class="btn ghost mini" onclick="trbModalDocRol('${t.id}')">${UI.ic('pasta')}Pôr arquivo</button></div>` : '',
    corpoHtml:UI.lista(docs.map(linha).filter(Boolean), UI.vazio({ titulo:'Nenhum documento.' })) });
}
async function trbModalDocRol(tid){
  abreModal(`<h3>Pôr arquivo no trabalho</h3>
    <div class="trb-campo-q"><input type="search" id="trd-q" placeholder="Código ou título" autocomplete="off" oninput="trbDocRolLista('${tid}')" aria-label="Buscar arquivo"></div>
    <div class="gr-cands trb-achados" id="trd-lista" aria-live="polite">${UI.esqueleto(4)}</div>
    <div class="n-acoes"><a class="btn" href="#/arquivos" onclick="fechaModal()">Criar em Arquivos</a><button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button></div>`, 'largo');
  await trbRol(); trbDocRolLista(tid); $('#trd-q')?.focus();
}
function trbDocRolLista(tid){
  const el = $('#trd-lista'); if (!el) return;
  const ja = new Set(trab.docs.filter(d => d.trabalho_id === tid).map(d => d.arquivo_id)), q = norm($('#trd-q')?.value);
  const lista = (trab.rol || []).filter(r => !ja.has(r.id) && (!q || norm(r.codigo).includes(q) || norm(trbDocNome(r)).includes(q))).slice(0, 60);
  el.innerHTML = lista.map(r => `<button type="button" class="gr-cand trd-op" onclick="trbDocPor('${tid}','${r.id}')">${trbDocQuadro(r)}
      <span class="tx"><span class="nm">${esc(trbDocNome(r))}</span><span class="cg">${esc([r.codigo, trbDocFormato(r)].filter(Boolean).join(', '))}</span></span></button>`).join('') || '<p class="pj-nada">Nenhum arquivo com esta busca.</p>';
}
async function trbDocPor(tid, arquivo){
  const { data, error } = await sb.rpc('trabalho_documento_salvar', { p:{ trabalho_id:tid, arquivo_id:arquivo } });
  if (error || data?.status !== 'ok') return toast(data?.status === 'duplicado' ? 'O arquivo já está no trabalho.' : motivoRPC(data, error, 'Não foi possível pôr o arquivo'), true);
  fechaModal(); toast('Arquivo incluído no trabalho.');
  await trbCarregar(true); const t = trab.lista.find(x => x.id === tid); if (t) trbPagina(t, 'documentos');
}
function trbModalDocLink(tid){
  abreModal(`<h3>Pôr link no trabalho</h3>
    <div class="trb-forma">${UI.campo({ id:'trl-tit', rotulo:'Título', exemplo:'Banco de fotos', extra:{ maxlength:160 } })}
      ${UI.campo({ id:'trl-url', rotulo:'Endereço', tipo:'url', exemplo:'https://' })}${UI.campo({ id:'trl-nota', rotulo:'Nota', opcional:true, extra:{ maxlength:200 } })}</div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button><button type="button" class="btn solid" onclick="trbDocLinkSalvar('${tid}')">Pôr link</button></div>`);
  $('#trl-tit').focus();
}
async function trbDocLinkSalvar(tid){
  const p = { trabalho_id:tid, titulo:$('#trl-tit').value.trim(), url:$('#trl-url').value.trim(), nota:$('#trl-nota').value.trim() };
  UI.erroNoCampo('trl-tit', ''); UI.erroNoCampo('trl-url', '');
  if (!p.titulo) return UI.erroNoCampo('trl-tit', 'Dê um título ao link.');
  if (!/^https?:\/\/\S+$/i.test(p.url)) return UI.erroNoCampo('trl-url', 'O endereço começa com https://.');
  const { data, error } = await sb.rpc('trabalho_documento_salvar', { p });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível pôr o link'), true);
  fechaModal(); toast('Link incluído no trabalho.');
  await trbCarregar(true); const t = trab.lista.find(x => x.id === tid); if (t) trbPagina(t, 'documentos');
}
async function trbDocTirar(id, tid){
  const { data, error } = await sb.rpc('trabalho_documento_tirar', { p_id:id });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível tirar'), true);
  toast('Documento retirado do trabalho. O arquivo original continua no lugar.');
  await trbCarregar(true); const t = trab.lista.find(x => x.id === tid); if (t) trbPagina(t, 'documentos');
}

/* ============================================================
   CRIAR E EDITAR
   A ficha de trabalho, campo a campo; a importação lê o .docx da
   ficha (a tabela do alto, as seções e o cenário) e preenche o
   formulário, que se confere antes de salvar.
   ============================================================ */
function trbModal(id){
  const t = id ? trab.lista.find(x => x.id === id) : null;
  if (t ? !trbPodeEditar(t) : !trabalhoGestor()) return;
  const prox = Math.max(0, ...trab.lista.map(x => x.numero)) + 1;
  trab.ed = { id: t?.id || null, resp: [...(t?.responsaveis || [])] };
  const cen = t?.cenario || {}, notas = [['', 'Sem nota'], ...[1, 2, 3, 4, 5].map(n => [n, `${n} de 5`])];
  abreModal(`<h3>${t ? 'Editar o trabalho ' + t.numero : 'Novo trabalho'}</h3>
    ${!t ? `<label class="trb-importar"><input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onchange="trbImportar(this.files[0])">${UI.ic('subir')}<span><b>Importar a ficha em Word</b> Arquivo .docx</span></label>` : ''}
    <div class="pj-campos">
      ${UI.campo({ id:'te-numero', rotulo:'Número', tipo:'number', valor:t ? t.numero : '', exemplo:String(prox), ajuda:t ? '' : `Em branco, fica o ${prox}.`, extra:{ min:1, max:9999, ...(t ? { disabled:'' } : {}) } })}
      ${UI.campo({ id:'te-tipo', rotulo:'Tipo', valor:t?.tipo || 'outro', opcoes:Object.entries(TRB_TIPOS) })}
      <div class="todo">${UI.campo({ id:'te-ref', rotulo:'Referência', valor:t?.referencia, exemplo:'Projeto Calima (firmware)', extra:{ maxlength:160 } })}</div>
      ${UI.campo({ id:'te-status', rotulo:'Situação', valor:t?.status || 'a_iniciar', opcoes:Object.entries(TRB_STATUS).map(([k, v]) => [k, v[0]]) })}
      ${UI.campo({ id:'te-ciclo', rotulo:'PS de origem', valor:t?.ciclo, exemplo:'2026/2', opcional:true, extra:{ maxlength:20 } })}
      ${UI.campo({ id:'te-inicio', rotulo:'Início', tipo:'date', valor:t?.inicio, opcional:true })}
      ${UI.campo({ id:'te-fim', rotulo:'Fim', tipo:'date', valor:t?.fim, opcional:true })}
      <div class="fld todo"><span class="rot">Responsáveis ${UI.info('Entram na equipe, editam o trabalho e incluem ou retiram pessoas. Só a gestão troca os responsáveis.', 'O que os responsáveis podem fazer')}</span><div id="te-resp"></div></div>
      <div class="todo">${UI.campo({ id:'te-aloc', rotulo:'Perfil necessário', valor:t?.alocacao, exemplo:'2 trainees Dev, 1 trainee RI', opcional:true, extra:{ maxlength:160 } })}</div>
      ${UI.campo({ id:'te-complexidade', rotulo:'Complexidade', valor:t?.complexidade, opcoes:notas })}
      ${UI.campo({ id:'te-esforco', rotulo:'Esforço', valor:t?.esforco, opcoes:notas })}
      <div class="todo">${UI.campo({ id:'te-projeto', rotulo:'Projeto', valor:t?.projeto_id, opcional:true,
        opcoes:[['', 'Nenhum'], ...(state.projetos || []).filter(p => p.status !== 'encerrado' || p.id === t?.projeto_id).map(p => [p.id, p.nome])] })}</div>
      ${TRB_TEXTOS.map(([k, l]) => `<div class="fld todo"><label for="te-${k}">${l} <span class="n-opcional">opcional</span></label>${mdBarra('te-' + k)}
        <textarea id="te-${k}" rows="${k === 'escopo' ? 3 : 4}"${k === 'escopo' ? '' : ' placeholder="Um item por linha, começando com um hífen"'}>${esc(t?.[k] || '')}</textarea></div>`).join('')}
      <fieldset class="todo trb-swot ed"><legend>Cenário <span class="n-opcional">opcional, um item por linha</span></legend>${TRB_CENARIO.map(([k, l]) => `<div class="q q-${k}"><label for="te-c-${k}">${l}</label>
          <textarea id="te-c-${k}" rows="3">${esc((cen[k] || []).join('\n'))}</textarea></div>`).join('')}</fieldset>
    </div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="te-btn" onclick="trbSalvar()">${t ? 'Salvar' : 'Criar trabalho'}</button></div>`, 'largo', true);
  trbRespDesenhar();
  if (!t) $('#te-ref').focus();
}
function trbRespDesenhar(){
  const el = $('#te-resp'); if (!el) return;
  const e = trab.ed, gestor = trabalhoGestor();
  const ativos = (state.membros || []).filter(m => TRB_ATIVOS.includes(m.status) && !e.resp.includes(m.registro))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  el.innerHTML = `<div class="pills-ed${gestor ? '' : ' fixo'}">${e.resp.map((r, i) => `<span class="pill-ed">${esc(nomeDe(r))}${i === 0 && e.resp.length > 1 ? ', principal' : ''}${
      gestor ? `<button type="button" onclick="trab.ed.resp.splice(${i},1);trbRespDesenhar()" aria-label="Tirar ${esc(nomeDe(r))}">${UI.ic('fechar')}</button>` : ''}</span>`).join('')
    || '<span class="pj-nada">A definir</span>'}
    ${gestor ? `<select aria-label="Pôr responsável" onchange="if(this.value){trab.ed.resp.push(+this.value);trbRespDesenhar()}">
      <option value="">Pôr responsável</option>${ativos.map(m => `<option value="${m.registro}">${esc(m.nome)}${ehTrainee(m) ? ', trainee' : ''}</option>`).join('')}</select>` : ''}</div>`;
}
const trbLinhas = v => String(v || '').split('\n').map(x => x.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean);
async function trbSalvar(){
  const e = trab.ed, v = k => $('#te-' + k).value.trim();
  const p = { referencia:v('ref'), tipo:v('tipo'), status:v('status'), ciclo:v('ciclo'), inicio:v('inicio') || null, fim:v('fim') || null,
    alocacao:v('aloc'), complexidade:v('complexidade') || null, esforco:v('esforco') || null, projeto_id:v('projeto') || null,
    cenario:Object.fromEntries(TRB_CENARIO.map(([k]) => [k, trbLinhas($('#te-c-' + k).value)])) };
  TRB_TEXTOS.forEach(([k]) => p[k] = v(k));
  if (trabalhoGestor()) p.responsaveis = e.resp;
  if (e.id) p.id = e.id; else if (v('numero')) p.numero = Number(v('numero'));
  ['te-ref', 'te-fim', 'te-numero'].forEach(id => UI.erroNoCampo(id, ''));
  if (!p.referencia) return UI.erroNoCampo('te-ref', 'Diga do que se trata, como "Projeto Calima (firmware)".');
  if (p.inicio && p.fim && p.fim < p.inicio) return UI.erroNoCampo('te-fim', 'O fim vem depois do início.');
  const b = $('#te-btn'); if (b){ b.disabled = true; b.setAttribute('aria-busy', 'true'); }
  try{
    const { data, error } = await sb.rpc('trabalho_salvar', { p });
    if (error) throw error;
    if (data?.status === 'duplicado') return UI.erroNoCampo('te-numero', data.campo === 'numero' ? `Já existe o trabalho ${p.numero}. Escolha outro número.` : `Já existe um grupo chamado NRO_TRABALHO_${p.numero}. Escolha outro número.`);
    if (data?.status !== 'ok') return toast(motivoRPC(data, null, 'Não foi possível salvar o trabalho'), true);
    fechaModal();
    await Promise.all([carregarGrupos(), trbRecarregarFichas()]);
    await carregarProjetosEArquivos(); await trbCarregar(true);
    toast(e.id ? 'Trabalho salvo.' : `${data.codigo} criado, com o quadro ${data.prefixo || ''} em Atividades.`);
    location.hash = '#/projetos/' + data.codigo;
    if (e.id) pageTrabalhos(data.codigo);
  }catch(x){ falha(x, 'Erro ao salvar o trabalho'); }
  finally{ const x = $('#te-btn'); if (x){ x.disabled = false; x.removeAttribute('aria-busy'); } }
}

/* ---------------- importar a ficha (.docx) ----------------
   A ficha de trabalho: uma tabela com os pares rótulo e valor (Ref.,
   Num. série, PS original, datas, Responsável, Status, Alocação,
   Complexidade / Esforço), as seções em parágrafos e listas, e o
   cenário numa tabela de quatro quadrantes. */
const TRB_IMP_STATUS = { 'a iniciar':'a_iniciar', 'em andamento':'em_andamento', 'andamento':'em_andamento', 'pausado':'pausado',
  'em pausa':'pausado', 'concluido':'concluido', 'concluído':'concluido', 'cancelado':'cancelado' };
const TRB_IMP_SECOES = { 'escopo do trabalho':'escopo', 'escopo':'escopo', 'justificativa':'justificativa', 'entregaveis':'entregaveis',
  'necessidades e dependencias':'dependencias', 'dependencias':'dependencias', 'criterios de sucesso':'criterios', 'cenario':'cenario' };
const TRB_IMP_SWOT = { 'forcas':'forcas', 'fraquezas':'fraquezas', 'oportunidades':'oportunidades', 'ameacas':'ameacas' };
const semAcento = s => norm(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[.:]+$/, '').trim();
/* "trabalhos 5 e 6" vira "trabalhos TRB-5 e TRB-6": o código vira link */
const trbCitacoes = s => String(s || '').replace(/\b(trabalhos?)\s+((?:\d+)(?:\s*(?:,|e)\s*\d+)*)/gi,
  (_, p, ns) => p + ' ' + ns.replace(/\d+/g, n => 'TRB-' + n));
async function trbImportar(arq){
  if (!arq) return;
  try{
    if (!window.JSZip) await carregarLib('vendor/jszip-3.10.1.min.js');
    const zip = await JSZip.loadAsync(arq);
    const xml = await zip.file('word/document.xml')?.async('string');
    if (!xml) throw new Error('não é um .docx');
    const f = trbLerFicha(new DOMParser().parseFromString(xml, 'application/xml'));
    trbPreencher(f);
  }catch(e){ toast(`A ficha não foi lida: ${e.message || 'arquivo inválido'}.`, true); }
}
function trbLerFicha(doc){
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const filhos = (el, nome) => [...el.childNodes].filter(n => n.namespaceURI === W && n.localName === nome);
  const texto = el => [...el.getElementsByTagNameNS(W, 't')].map(x => x.textContent).join('').trim();
  const lista = p => p.getElementsByTagNameNS(W, 'numPr').length > 0;
  const paras = el => [...el.getElementsByTagNameNS(W, 'p')].map(p => ({ t:texto(p), li:lista(p) })).filter(p => p.t);
  const body = doc.getElementsByTagNameNS(W, 'body')[0];
  const f = { campos:{}, secoes:{}, cenario:{} };
  let secao = null, tabelas = 0;
  for (const n of [...(body?.childNodes || [])]){
    if (n.namespaceURI !== W) continue;
    if (n.localName === 'tbl'){
      tabelas++;
      const linhas = filhos(n, 'tr').map(tr => filhos(tr, 'tc'));
      if (secao === 'cenario'){
        /* quadrantes: uma linha de títulos, a de baixo com as listas */
        for (let i = 0; i < linhas.length; i++){
          const tit = linhas[i].map(c => TRB_IMP_SWOT[semAcento(texto(c))]);
          if (tit.some(Boolean) && linhas[i + 1]) tit.forEach((k, j) => { if (k && linhas[i + 1][j]) f.cenario[k] = paras(linhas[i + 1][j]).map(p => p.t); });
        }
      } else if (tabelas === 1){
        linhas.forEach(cs => { for (let j = 0; j + 1 < cs.length; j += 2) f.campos[semAcento(texto(cs[j]))] = texto(cs[j + 1]); });
      }
      continue;
    }
    if (n.localName !== 'p') continue;
    const t = texto(n); if (!t) continue;
    const k = !lista(n) && TRB_IMP_SECOES[semAcento(t)];
    if (k){ secao = k; f.secoes[k] ||= []; continue; }
    if (secao && secao !== 'cenario') f.secoes[secao].push({ t, li:lista(n) });
  }
  return f;
}
/* o membro pelo nome escrito na ficha: nome inteiro, ou o primeiro e o último */
function trbMembroPorNome(txt){
  const q = semAcento(txt); if (!q || /^a definir/.test(q)) return null;
  const ativos = (state.membros || []).filter(m => TRB_ATIVOS.includes(m.status));
  return ativos.find(m => semAcento(m.nome) === q) || ativos.find(m => semAcento(nomeCurto(m.nome)) === q)
    || ativos.find(m => semAcento(m.nome).startsWith(q + ' ')) || (q.split(' ').length === 1 ? ativos.find(m => semAcento(m.nome).split(' ')[0] === q) : null) || null;
}
function trbPreencher(f){
  const c = f.campos, put = (id, v) => { const el = $('#te-' + id); if (el && v != null && v !== '') el.value = v; };
  const dt = v => { const m = String(v || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
  put('ref', c['ref'] || c['referencia']);
  if (/^\d+$/.test(c['num. serie'] || c['num serie'] || c['numero'] || '')) put('numero', c['num. serie'] || c['num serie'] || c['numero']);
  put('ciclo', c['ps original'] || c['ps de origem']);
  put('inicio', dt(c['data inicio'])); put('fim', dt(c['data fim']));
  put('status', TRB_IMP_STATUS[semAcento(c['status'] || '')]);
  put('aloc', c['alocacao']);
  const ce = String(c['complexidade / esforco'] || c['complexidade/esforco'] || '').match(/([1-5])\s*\/\s*([1-5])/);
  if (ce){ put('complexidade', ce[1]); put('esforco', ce[2]); }
  /* o responsável e quem dá suporte: "Gabriel Matos (suporte: Nádia)" */
  const nomes = String(c['responsavel'] || '').replace(/suporte\s*:/i, ',').split(/[(),;]|\se\s/).map(x => x.trim()).filter(Boolean);
  const achados = [], faltou = [];
  nomes.forEach(nm => { const m = trbMembroPorNome(nm); m ? achados.includes(m.registro) || achados.push(m.registro) : /^a definir$/i.test(nm) || faltou.push(nm); });
  if (trabalhoGestor() && achados.length){ trab.ed.resp = achados; trbRespDesenhar(); }
  Object.entries(f.secoes).forEach(([k, ps]) => {
    const txt = ps.map(p => (p.li ? '- ' : '') + p.t).join(ps.some(p => p.li) ? '\n' : '\n\n');
    put(k, trbCitacoes(txt));
  });
  TRB_CENARIO.forEach(([k]) => put('c-' + k, (f.cenario[k] || []).join('\n')));
  /* o tipo pela referência: o que diz campanha, viabilidade… */
  const ref = semAcento(c['ref'] || '');
  if (/viabilidade/.test(ref)) put('tipo', 'viabilidade'); else if (/^projeto\b/.test(ref)) put('tipo', 'etapa');
  const n = Object.keys(c).length + Object.keys(f.secoes).length;
  toast(n ? `Ficha lida.${faltou.length ? ` Não achei na equipe: ${faltou.join(', ')}.` : ''} Confira antes de criar.` : 'O arquivo não tem os campos da ficha de trabalho. Preencha à mão, ou confira se é o modelo certo.', !n);
}

/* ============================================================
   PÔR E TIRAR GENTE DE UM TRABALHO
   ============================================================ */
function trbModalEquipe(id){
  const t = trab.lista.find(x => x.id === id); if (!t || !trbPodeEditar(t)) return;
  trab.eq = { id, marcados:new Set(), busca:'' };
  abreModal(`<h3>Equipe do trabalho ${t.numero}</h3><p>${esc(t.referencia)}${t.alocacao ? `. Perfil necessário: ${esc(t.alocacao)}.` : ''}</p>
    <div id="tq-corpo"></div>`, 'largo', true);
  trbEquipeDesenhar();
}
function trbEquipeDesenhar(){
  const e = trab.eq, t = trab.lista.find(x => x.id === e.id), g = trbGrupo(t);
  const eq = trbEquipe(t), cv = trbConvidados(t), dentro = new Set(eq.map(m => m.registro)), q = norm(e.busca);
  const casa = (...xs) => !q || xs.some(x => norm(x).includes(q));
  const cands = (state.membros || []).filter(m => TRB_ATIVOS.includes(m.status) && !dentro.has(m.registro) && casa(m.nome, m.cargo, m.departamento))
    .sort((a, b) => ehTrainee(b) - ehTrainee(a) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const cconv = trab.conv.filter(c => c.ativo && !cv.includes(c) && casa(c.nome, c.instituicao));
  const via = m => (m.grupos || []).includes(g.nome), tirar = (nome, corpo) => `<button type="button" class="n-bic" aria-label="Tirar ${esc(nome)} do trabalho" data-dica="Tirar" onclick="trbMexer('${t.id}',${corpo})">${UI.ic('fechar')}</button>`;
  $('#tq-corpo').innerHTML = `<h4 class="pj-sub">Na equipe${eq.length + cv.length ? `, ${eq.length + cv.length}` : ''}</h4>
    <div class="gr-pessoas pj-cands">${eq.map(m => `<div class="gr-pessoa">${avatarFoto(m, 28, 10)}
      <div class="tx"><div class="nm">${esc(m.nome)}</div><div class="cg">${esc(m.cargo || 'Sem cargo')}${via(m) ? '' : ', por um subgrupo'}</div></div>
      ${(t.responsaveis || []).includes(m.registro) ? '<span class="pj-sup">Responsável</span>' : ''}${via(m) ? tirar(m.nome, `{remover:[${m.registro}]}`) : ''}</div>`).join('')}
      ${cv.map(c => `<div class="gr-pessoa"><span class="conv-anel">${convAvatar(c, 28, 10)}</span>
        <div class="tx"><div class="nm">${esc(c.nome)}</div><div class="cg">De fora, ${esc(nomeCurto(nomeDe(c.responsavel)))} responde</div></div>${tirar(c.nome, `{convidados_remover:['${c.id}']}`)}</div>`).join('')}
      ${eq.length + cv.length ? '' : '<p class="pj-nada">Ninguém na equipe.</p>'}</div>
    <h4 class="pj-sub"><label for="tq-busca">Pôr na equipe</label></h4>
    <input type="search" id="tq-busca" placeholder="Buscar por nome, cargo ou departamento" autocomplete="off" value="${esc(e.busca)}"
      oninput="trab.eq.busca=this.value;clearTimeout(window._tqT);window._tqT=setTimeout(()=>{trbEquipeDesenhar();const i=$('#tq-busca');i.focus();i.setSelectionRange(i.value.length,i.value.length)},120)">
    <div class="gr-cands pj-cands">${cands.map(m => { const n = trabalhosDe(m).filter(TRB_ABERTO).length; return `<label class="gr-cand">
      <input type="checkbox"${e.marcados.has('m:' + m.registro) ? ' checked' : ''} onchange="trbMarcar('m:${m.registro}', this.checked)">
      ${avatarFoto(m, 24, 9)}<span class="tx"><span class="nm">${esc(m.nome)}</span><span class="cg">${esc([m.cargo || 'Sem cargo', m.departamento].filter(Boolean).join(', '))}</span></span>
      <span class="trb-em">${n ? `Em ${n} ${n === 1 ? 'trabalho' : 'trabalhos'}` : 'Livre'}</span></label>`; }).join('')}
      ${cconv.map(c => `<label class="gr-cand"><input type="checkbox"${e.marcados.has('c:' + c.id) ? ' checked' : ''} onchange="trbMarcar('c:${c.id}', this.checked)">
        <span class="conv-anel">${convAvatar(c, 24, 9)}</span><span class="tx"><span class="nm">${esc(c.nome)}</span>
        <span class="cg">De fora${c.instituicao ? `, ${esc(c.instituicao)}` : ''}</span></span></label>`).join('')}
      ${!cands.length && !cconv.length ? '<p class="pj-nada">Ninguém com esta busca.</p>' : ''}</div>
    <div class="n-acoes">${trbPodeConvidar() ? `<button type="button" class="btn trb-esq" onclick="trbModalConvidado(null,'${t.id}')">${UI.ic('pessoa-mais')}Convidar de fora</button>` : ''}
      <button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button>
      <button type="button" class="btn solid" id="tq-btn"${e.marcados.size ? '' : ' disabled'} onclick="trbPorMarcados()">${trbRotPor()}</button></div>`;
}
const trbRotPor = () => { const n = trab.eq.marcados.size; return n ? `Pôr ${n === 1 ? 'uma pessoa' : `${n} pessoas`}` : 'Pôr na equipe'; };
function trbMarcar(k, sim){
  const e = trab.eq; sim ? e.marcados.add(k) : e.marcados.delete(k);
  const b = $('#tq-btn'); if (b){ b.disabled = !e.marcados.size; b.textContent = trbRotPor(); }
}
async function trbPorMarcados(){
  const e = trab.eq, ks = [...e.marcados]; e.marcados.clear(); e.busca = '';
  await trbMexer(e.id, { adicionar: ks.filter(k => k[0] === 'm').map(k => Number(k.slice(2))),
                         convidados_adicionar: ks.filter(k => k[0] === 'c').map(k => k.slice(2)) });
}
/* a mesma porta para o modal, a alocação e a ficha: trabalho_pessoas */
async function trbMexer(tid, corpo, quieto){
  const { data, error } = await sb.rpc('trabalho_pessoas', { p:{ trabalho_id:tid, ...corpo } });
  if (error){ falha(error, 'Erro ao alterar a equipe'); return false; }
  if (data?.status === 'sem_permissao'){ toast('Só a gestão e os responsáveis do trabalho alteram a equipe.', true); return false; }
  if (data?.status !== 'ok'){ toast(motivoRPC(data, null, 'Não foi possível'), true); return false; }
  await Promise.all([trbRecarregarFichas(), trbCarregar(true)]);
  const n = (data.adicionados || 0) + (data.convidados_adicionados || 0), r = (data.removidos || 0) + (data.convidados_removidos || 0);
  const gente = (k, um, varios) => k === 1 ? `Uma pessoa ${um}` : `${k} pessoas ${varios}`;
  if (!quieto) toast(n ? `${gente(n, 'entrou', 'entraram')} no trabalho.` : r ? `${gente(r, 'saiu', 'saíram')} do trabalho.` : 'Nada mudou.');
  if ($('#tq-corpo')) trbEquipeDesenhar();
  const t = trab.lista.find(x => x.id === tid);
  if (location.hash.startsWith('#/projetos/alocacao')) trbAlocDesenhar();
  else if (t && location.hash === trbHref(t) && $('#trb-corpo')) trbFicha(t);
  return true;
}

/* ============================================================
   CONVIDADOS
   ============================================================ */
function trbModalConvidado(id, incluirEm){
  const c = id ? trab.conv.find(x => x.id === id) : null;
  const efetivos = (state.membros || []).filter(m => m.status === 'Ativo' && !ehTrainee(m)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const eu = trbEu();
  abreModal(`<h3>${c ? esc(c.nome) : 'Convidar pessoa de fora'} ${UI.info('Participa de trabalhos sem conta no SOMA. Um membro efetivo responde por esta pessoa.', 'Como funciona o convite')}</h3>
    <div class="pj-campos">
      <div class="todo">${UI.campo({ id:'cv-nome', rotulo:'Nome', valor:c?.nome, extra:{ maxlength:120, autocomplete:'off' } })}</div>
      ${UI.campo({ id:'cv-email', rotulo:'E-mail', tipo:'email', valor:c?.email, opcional:true, info:'Visível só para a gestão e para o responsável.' })}
      ${UI.campo({ id:'cv-inst', rotulo:'Instituição', valor:c?.instituicao, opcional:true, extra:{ maxlength:120 } })}
      ${UI.campo({ id:'cv-motivo', rotulo:'Motivo', valor:c?.motivo || 'convite', opcoes:Object.entries(CONV_MOTIVOS) })}
      ${UI.campo({ id:'cv-resp', rotulo:'Responsável', valor:c ? c.responsavel : eu, opcoes:[['', 'Escolha'], ...efetivos.map(m => [m.registro, m.nome])] })}
      <div class="todo">${UI.campo({ id:'cv-foto', rotulo:'Endereço da foto', tipo:'url', valor:c?.foto_url, exemplo:'https://', opcional:true })}</div>
      <div class="todo">${UI.campo({ id:'cv-tem', rotulo:'Já sabe', valor:(c?.habilidades || []).join(', '), exemplo:'Python, bancada', ajuda:'Separe por vírgula.', opcional:true })}</div>
      <div class="todo">${UI.campo({ id:'cv-quer', rotulo:'Quer desenvolver', valor:(c?.quer_desenvolver || []).join(', '), exemplo:'Firmware', ajuda:'Separe por vírgula.', opcional:true })}</div>
      <div class="todo">${UI.campo({ id:'cv-obs', rotulo:'Observação', valor:c?.observacao, linhas:2, opcional:true })}</div>
    </div>
    <div class="n-acoes">${c && c.gere ? `<button type="button" class="btn perigo trb-esq" onclick="trbConvidadoSalvar('${c.id}', null, false)">Desativar</button>` : ''}
      <button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="cv-btn" onclick="trbConvidadoSalvar(${c ? `'${c.id}'` : 'null'}, ${incluirEm ? `'${incluirEm}'` : 'null'})">${c ? 'Salvar' : incluirEm ? 'Convidar e pôr no trabalho' : 'Convidar'}</button></div>`, 'largo');
  $('#cv-nome').focus();
}
const trbVirgulas = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
async function trbConvidadoSalvar(id, incluirEm, ativo){
  const p = ativo === false ? { id, ativo:false } : { nome:$('#cv-nome').value.trim(), email:$('#cv-email').value.trim(), instituicao:$('#cv-inst').value.trim(),
    motivo:$('#cv-motivo').value, responsavel:$('#cv-resp').value ? Number($('#cv-resp').value) : null, foto_url:$('#cv-foto').value.trim(),
    habilidades:trbVirgulas($('#cv-tem').value), quer_desenvolver:trbVirgulas($('#cv-quer').value), observacao:$('#cv-obs').value.trim() };
  if (id) p.id = id;
  if (ativo !== false){
    ['cv-nome', 'cv-resp', 'cv-foto', 'cv-email'].forEach(x => UI.erroNoCampo(x, ''));
    if (p.nome.length < 2) return UI.erroNoCampo('cv-nome', 'Escreva o nome da pessoa.');
    if (!p.responsavel) return UI.erroNoCampo('cv-resp', 'Escolha o membro responsável.');
    if (p.foto_url && !/^https:\/\//i.test(p.foto_url)) return UI.erroNoCampo('cv-foto', 'O endereço da foto começa com https://.');
  }
  const { data, error } = await sb.rpc('convidado_salvar', { p });
  if (error) return falha(error, 'Erro ao salvar o convidado');
  if (data?.status !== 'ok'){
    const [campo, texto] = { responsavel:['cv-resp', 'Quem responde precisa ser um membro efetivo: ativo e não trainee.'], email:['cv-email', 'Confira o e-mail.'],
      email_de_membro:['cv-email', 'Este e-mail é de alguém da equipe.'], foto_url:['cv-foto', 'O endereço da foto começa com https://.'], nome:['cv-nome', 'Escreva o nome da pessoa.'] }[data?.campo] || [];
    return texto && $('#' + campo) ? UI.erroNoCampo(campo, texto) : toast(texto || motivoRPC(data, null, 'Não foi possível salvar o convidado'), true);
  }
  fechaModal();
  if (incluirEm){ await trbMexer(incluirEm, { convidados_adicionar:[data.id] }, true); toast(`${p.nome} entrou no trabalho.`); return; }
  toast(ativo === false ? 'Convite desativado. A pessoa saiu das listas.' : id ? 'Mudanças salvas.' : `${p.nome} já pode entrar nos trabalhos.`);
  await trbCarregar(true);
  if (location.hash.startsWith('#/projetos/alocacao')) trbAlocDesenhar();
}

/* ============================================================
   HABILIDADES: o que a pessoa já sabe e o que quer desenvolver
   ============================================================ */
const trbHabEtiquetas = (l, tom) => l.length ? `<span class="trb-tags">${l.map(x => `<span class="n-tag${tom ? ` ${tom}` : ''}">${esc(x)}</span>`).join('')}</span>` : '<span class="pj-nada">Nada escrito</span>';
function trbHabilidadesHTML(reg){
  const h = trbHab(reg);
  return `<dl class="trb-hab"><div><dt>Já sabe</dt><dd>${trbHabEtiquetas(h.tem)}</dd></div><div><dt>Quer desenvolver</dt><dd>${trbHabEtiquetas(h.quer, 'quer')}</dd></div></dl>`;
}
function modalHabilidades(reg, aoSalvar){
  reg = reg ?? trbEu(); if (reg == null) return;
  if (reg !== trbEu() && !can()) return;
  const h = trbHab(reg);
  trab.habEd = { reg, tem:[...h.tem], quer:[...h.quer], aoSalvar };
  abreModal(`<h3>${reg === trbEu() ? 'Minhas habilidades' : 'Habilidades de ' + esc(nomeDe(reg))} ${UI.info('Aparecem na escolha das equipes dos trabalhos.', 'Onde as habilidades aparecem')}</h3>
    <div id="hab-corpo"></div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="hab-btn" onclick="trbHabSalvar()">Salvar</button></div>`, 'largo');
  trbHabDesenhar();
}
function trbHabDesenhar(){
  const e = trab.habEd, el = $('#hab-corpo'); if (!el) return;
  const grupos = [...new Set(trab.catalogo.map(c => c.grupo || 'Outras'))];
  const lado = (k, rot) => `<div class="fld"><label for="hab-${k}">${rot}</label>
    <div class="pills-ed">${e[k].map((x, i) => `<span class="pill-ed">${esc(x)}<button type="button" onclick="trab.habEd.${k}.splice(${i},1);trbHabDesenhar()"
      aria-label="Tirar ${esc(x)}">${UI.ic('fechar')}</button></span>`).join('')}
      <input id="hab-${k}" list="hab-dl" placeholder="Escreva e tecle Enter" autocomplete="off" onkeydown="if(event.key==='Enter'||event.key===','){event.preventDefault();trbHabPor('${k}',this.value)}"></div>
    ${trab.catalogo.length ? `<div class="hab-cat">${grupos.map(g => `<div role="group" aria-label="${esc(g)}"><span class="n-rot">${esc(g)}</span><div class="n-escolhas varias">${trab.catalogo.filter(c => (c.grupo || 'Outras') === g).map(c =>
      `<button type="button" class="n-escolha hab-op" aria-pressed="${e[k].includes(c.nome)}" onclick="trbHabAlternar('${k}', this.dataset.n)" data-n="${esc(c.nome)}">${esc(c.nome)}</button>`).join('')}</div></div>`).join('')}</div>` : ''}</div>`;
  el.innerHTML = `${lado('tem', 'Já sabe')}${lado('quer', 'Quer desenvolver')}
    <datalist id="hab-dl">${trab.catalogo.map(c => `<option value="${esc(c.nome)}">`).join('')}</datalist>`;
}
function trbHabPor(k, v){
  const e = trab.habEd; trbVirgulas(v).forEach(x => { if (!e[k].some(y => norm(y) === norm(x)) && e[k].length < 30) e[k].push(x.slice(0, 80)); });
  trbHabDesenhar(); $('#hab-' + k)?.focus();
}
function trbHabAlternar(k, n){ const e = trab.habEd; e[k] = e[k].includes(n) ? e[k].filter(x => x !== n) : [...e[k], n]; trbHabDesenhar(); }
async function trbHabSalvar(){
  const e = trab.habEd;
  ['tem', 'quer'].forEach(k => { const i = $('#hab-' + k); if (i?.value.trim()) trbHabPor(k, i.value); });
  const { data, error } = await sb.rpc('habilidades_salvar', { p:{ registro:e.reg, tem:e.tem, quer:e.quer } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível salvar as habilidades'), true);
  trab.hab.set(e.reg, { registro:e.reg, tem:e.tem, quer:e.quer });
  fechaModal(); toast('Habilidades salvas.');
  if (typeof e.aoSalvar === 'function') e.aoSalvar();
  else if (location.hash.startsWith('#/projetos/alocacao')) trbAlocDesenhar();
}

/* ============================================================
   PESSOAS E TRABALHOS: #/projetos/alocacao
   Uma superfície por trabalho; à esquerda, os rostos. Arrastar um rosto
   até um trabalho põe a pessoa nele. Sem mouse, escolher o rosto e usar o
   botão que aparece em cada trabalho. O rosto escolhido conta o que a
   pessoa já sabe e o que quer desenvolver, para casar com o trabalho.
   ============================================================ */
function trbAlocacao(){
  const a = trab.aloc, abertos = trab.lista.filter(TRB_ABERTO), tr = (state.membros || []).filter(m => TRB_ATIVOS.includes(m.status) && ehTrainee(m)), livres = tr.filter(m => !trabalhosDe(m).some(TRB_ABERTO)).length;
  const so = abertos.filter(t => !trbEquipe(t).length && !trbConvidados(t).length).length;
  $('#main').innerHTML = UI.cab({ titulo:'Pessoas e trabalhos',
      guia:[tr.length ? livres ? `${livres === 1 ? 'Um trainee está' : `${livres} trainees estão`} sem trabalho aberto.` : 'Todos os trainees em algum trabalho.' : '', so ? `${so === 1 ? 'Um trabalho está' : `${so} trabalhos estão`} sem ninguém.` : ''].filter(Boolean).join(' '),
      acoes:[trbEu() != null ? `<button type="button" class="btn ghost" onclick="modalHabilidades()">${UI.ic('editar')}Minhas habilidades</button>` : '',
        trbPodeConvidar() ? `<button type="button" class="btn ghost" onclick="trbModalConvidado()">${UI.ic('pessoa-mais')}Convidar de fora</button>` : ''].filter(Boolean) })
    + `<div class="aloc-barra">${UI.recorte([['trabalhos', 'Por trabalho'], ['pessoas', 'Por pessoa']], a.visao, 'trbAlocVer', 'Visão')}
        ${UI.recorte([['abertos', 'Trabalhos abertos'], ['todos', 'Todos']], a.so, 'trbAlocSo', 'Quais trabalhos')}</div>
      <div id="aloc-corpo"></div>`;
  trbAlocDesenhar();
}
function trbAlocVer(v){ trab.aloc.visao = v; trbAlocacao(); $('.aloc-barra [aria-pressed="true"]')?.focus(); }
function trbAlocSo(v){ trab.aloc.so = v; trbAlocacao(); $('.aloc-barra .n-recorte:last-child [aria-pressed="true"]')?.focus(); }
function trbAlocQuem(v){ trab.aloc.quem = v; trbAlocDesenhar(); }
/* as pessoas: membros ativos e gente de fora, como "m:<reg>" e "c:<id>" */
function trbPessoas(todas){
  const a = trab.aloc, q = todas ? '' : norm(a.q), quem = todas ? 'membros' : a.quem;
  const casa = (...xs) => !q || xs.flat().some(x => norm(x).includes(q)), vale = t => a.so === 'todos' || TRB_ABERTO(t);
  const ms = quem === 'convidados' ? [] : (state.membros || []).filter(m => TRB_ATIVOS.includes(m.status) && (quem !== 'trainees' || ehTrainee(m)))
    .filter(m => casa(m.nome, m.cargo, m.departamento, trbHab(m.registro).tem, trbHab(m.registro).quer))
    .map(m => ({ k:'m:' + m.registro, m, nome:m.nome, trabalhos:trabalhosDe(m).filter(vale) }));
  const cs = quem === 'trainees' ? [] : trab.conv.filter(c => c.ativo && casa(c.nome, c.instituicao, c.habilidades, c.quer_desenvolver))
    .map(c => ({ k:'c:' + c.id, c, nome:c.nome, trabalhos:trbDoConvidado(c).filter(vale) }));
  return [...ms, ...cs].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
}
const trbSabe = p => p.m ? trbHab(p.m.registro) : { tem:p.c.habilidades || [], quer:p.c.quer_desenvolver || [] };
const trbFoto = (p, px, fs) => p.m ? avatarFoto(p.m, px, fs) : `<span class="conv-anel">${convAvatar(p.c, px, fs)}</span>`;
function trbAlocDesenhar(){
  const el = $('#aloc-corpo'); if (!el) return;
  const a = trab.aloc;
  if (a.visao === 'pessoas') return trbPorPessoa(el);
  const ps = trbPessoas(), ts = trab.lista.filter(t => a.so === 'todos' || TRB_ABERTO(t)), algum = ts.some(trbPodeEditar);
  if (a.sel && !ps.some(p => p.k === a.sel)) a.sel = null;
  /* a busca fica de pé enquanto se escreve: só a galeria e as linhas mudam */
  if (!$('#aloc-gal')) el.innerHTML = `<div class="aloc">
    <aside class="n-superficie aloc-gente" aria-labelledby="aloc-t">
      <h2 id="aloc-t">Pessoas</h2><div id="aloc-quem"></div>
      <div class="n-busca">${UI.ic('buscar')}<input id="al-q" type="search" value="${esc(a.q)}" placeholder="Nome, cargo ou habilidade" aria-label="Buscar pessoa" autocomplete="off"
        oninput="trab.aloc.q=this.value;clearTimeout(window._alQ);window._alQ=setTimeout(trbAlocDesenhar,120)"></div>
      <div id="aloc-sel" aria-live="polite"></div><div class="aloc-galeria" id="aloc-gal"></div></aside>
    <div class="aloc-linhas" id="aloc-linhas"></div></div>`;
  $('#aloc-quem').innerHTML = UI.recorte([['trainees', 'Trainees'], ['membros', 'Todos'], ['convidados', 'De fora']], a.quem, 'trbAlocQuem', 'Quais pessoas');
  $('#aloc-sel').innerHTML = trbEscolhido(algum);
  $('#aloc-gal').innerHTML = ps.map(p => trbBloco(p, algum)).join('') || `<p class="pj-nada">${a.quem === 'convidados' && !a.q ? 'Nenhuma pessoa de fora.' : 'Ninguém com esta busca.'}</p>`;
  $('#aloc-linhas').innerHTML = ts.map(trbLinha).join('') || `<div class="n-superficie">${UI.vazio({ titulo:'Nenhum trabalho aberto.', acaoHtml:trabalhoGestor() ? '<a class="btn ghost" href="#/projetos/trabalhos/novo">Criar um trabalho</a>' : '' })}</div>`;
}
/* quem está na mão: o que sabe, o que quer e como pôr num trabalho */
function trbEscolhido(algum){
  const p = trab.aloc.sel && trbPessoaDe(trab.aloc.sel);
  if (!p) return algum ? `<p class="n-ajuda"><span class="aloc-com-mouse">Arraste a pessoa até o trabalho, ou selecione para ver as habilidades.</span><span class="aloc-sem-mouse">Selecione a pessoa para ver as habilidades e pôr num trabalho.</span></p>` : '';
  const h = trbSabe(p);
  return `<div class="n-miolo aloc-escolhido"><b>${esc(p.nome)}</b><button type="button" class="n-bic p" aria-label="Deixar de escolher ${esc(p.nome)}" onclick="trbEscolher('${p.k}')">${UI.ic('fechar')}</button>
    <dl class="trb-hab"><div><dt>Já sabe</dt><dd>${trbHabEtiquetas(h.tem)}</dd></div><div><dt>Quer desenvolver</dt><dd>${trbHabEtiquetas(h.quer, 'quer')}</dd></div></dl></div>`;
}
const trbEmQuantos = n => n ? `${n} ${n === 1 ? 'trabalho' : 'trabalhos'}` : 'Livre';
function trbBloco(p, arrasta){
  const sel = trab.aloc.sel === p.k, n = p.trabalhos.length;
  return `<button type="button" class="aloc-pessoa${p.c ? ' conv' : ''}${n ? '' : ' livre'}" data-k="${p.k}" aria-pressed="${sel}"
      ${arrasta ? `draggable="true" ondragstart="trbArrastar(event,'${p.k}')" ondragend="trbArrasteFim()"` : ''}
      onclick="trbEscolher('${p.k}')" onmouseenter="trbCartaoPessoa(this,'${p.k}')" onmouseleave="trbCartaoFechar()">
    <span class="foto">${trbFoto(p, 52, 16)}</span><span class="nm">${esc(nomeCurto(p.nome))}</span><span class="cg">${trbEmQuantos(n)}</span></button>`;
}
/* o cartão de passar o mouse: quem é, o que já sabe, o que quer e onde está */
function trbCartaoPessoa(el, k){
  const p = trbPessoaDe(k); if (!p || !matchMedia('(hover:hover)').matches || trab.aloc.sel === k) return;
  let pop = document.getElementById('aloc-pop');
  if (!pop){ pop = document.createElement('div'); pop.id = 'aloc-pop'; pop.setAttribute('role', 'tooltip'); document.body.appendChild(pop); }
  const h = trbSabe(p);
  pop.innerHTML = `<div class="n-pessoa">${trbFoto(p, 40, 13)}<span><b>${esc(p.nome)}</b><small>${esc(p.m ? [p.m.cargo, p.m.departamento].filter(Boolean).join(', ') || 'Sem cargo'
        : `De fora${p.c.instituicao ? `, ${p.c.instituicao}` : ''}. ${nomeCurto(nomeDe(p.c.responsavel))} responde`)}</small></span></div>
    <dl class="trb-hab"><div><dt>Já sabe</dt><dd>${trbHabEtiquetas(h.tem)}</dd></div><div><dt>Quer desenvolver</dt><dd>${trbHabEtiquetas(h.quer, 'quer')}</dd></div>
      <div><dt>Trabalhos</dt><dd>${p.trabalhos.length ? p.trabalhos.map(t => trbCodigo(t.codigo)).join(', ') : '<span class="pj-nada">Nenhum</span>'}</dd></div></dl>`;
  pop.hidden = false;
  const r = el.getBoundingClientRect(), w = Math.min(320, innerWidth - 32);
  pop.style.width = w + 'px';
  let x = r.right + 10; if (x + w > innerWidth - 16) x = Math.max(16, r.left - w - 10);
  const y = Math.max(16, Math.min(r.top, innerHeight - pop.offsetHeight - 16));
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
}
function trbCartaoFechar(){ const pop = document.getElementById('aloc-pop'); if (pop) pop.hidden = true; }
function trbPessoaDe(k){
  if (k.startsWith('m:')){ const m = (state.membros || []).find(x => x.registro === Number(k.slice(2)));
    return m && { k, m, nome:m.nome, trabalhos:trabalhosDe(m) }; }
  const c = trab.conv.find(x => x.id === k.slice(2));
  return c && { k, c, nome:c.nome, trabalhos:trbDoConvidado(c) };
}
function trbLinha(t){
  const a = trab.aloc, edito = trbPodeEditar(t), eq = trbEquipe(t), cv = trbConvidados(t), resp = t.responsaveis || [], g = trbGrupo(t);
  const selP = a.sel ? trbPessoaDe(a.sel) : null, jaSel = selP && selP.trabalhos.some(x => x.id === t.id);
  const rosto = (k, av, nome, papel, tirar) => `<span class="aloc-rosto${papel ? ' resp' : ''}">${av}<span class="nm">${esc(nomeCurto(nome))}</span>${papel ? `<span class="cg">${papel}</span>` : ''}${
    edito && tirar ? `<button type="button" class="x" aria-label="Tirar ${esc(nome)} do trabalho ${t.numero}" onclick="trbTirar('${t.id}','${k}')">${UI.ic('fechar')}</button>` : ''}</span>`;
  return `<section class="n-superficie aloc-linha${edito ? ' edita' : ''}" data-t="${t.id}" aria-label="Trabalho ${t.numero}, ${esc(t.referencia)}"
      ${edito ? `ondragover="trbSobre(event,this)" ondragleave="this.classList.remove('sobre')" ondrop="trbSoltar(event,'${t.id}')"` : ''}>
    <header><span class="trb-num" aria-hidden="true">${t.numero}</span>
      <div><h2><a href="${trbHref(t)}">${esc(t.referencia)}</a></h2><p>${esc(TRB_TIPOS[t.tipo] || 'Outro')}${t.alocacao ? `. Perfil necessário: ${esc(t.alocacao)}` : ''}</p></div>
      ${trbPill(t.status)}</header>
    <div class="n-miolo aloc-grade">
      ${eq.map(m => rosto('m:' + m.registro, avatarFoto(m, 44, 14), m.nome, resp.includes(m.registro) ? 'Responsável' : '', (m.grupos || []).includes(g?.nome))).join('')}
      ${cv.map(c => rosto('c:' + c.id, `<span class="conv-anel">${convAvatar(c, 44, 14)}</span>`, c.nome, 'De fora', true)).join('')}
      ${!eq.length && !cv.length ? `<p class="aloc-vazio">Ninguém na equipe.</p>` : ''}
      ${edito && selP && !jaSel ? `<button type="button" class="btn ghost aloc-por" onclick="trbPor('${t.id}','${a.sel}')">${UI.ic('pessoa-mais')}Pôr ${esc(primeiroNome(selP.nome))} aqui</button>` : ''}
    </div></section>`;
}
function trbEscolher(k){ trab.aloc.sel = trab.aloc.sel === k ? null : k; trbCartaoFechar(); trbAlocDesenhar();
  document.querySelector(`.aloc-pessoa[data-k="${k}"]`)?.focus({ preventScroll:true }); }
function trbArrastar(ev, k){
  trab.aloc.arrastando = k; trbCartaoFechar();
  ev.dataTransfer.effectAllowed = 'copy'; ev.dataTransfer.setData('text/plain', k);
  ev.currentTarget.classList.add('mov'); document.querySelector('.aloc')?.classList.add('arrastando');
}
function trbArrasteFim(){
  trab.aloc.arrastando = null;
  document.querySelectorAll('.aloc-pessoa.mov, .aloc-linha.sobre').forEach(x => x.classList.remove('mov', 'sobre'));
  document.querySelector('.aloc')?.classList.remove('arrastando');
}
function trbSobre(ev, el){ ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; el.classList.add('sobre'); }
async function trbSoltar(ev, tid){
  ev.preventDefault();
  const k = trab.aloc.arrastando || ev.dataTransfer.getData('text/plain');
  trbArrasteFim();
  if (k) await trbPor(tid, k);
}
async function trbPor(tid, k){
  const p = trbPessoaDe(k), t = trab.lista.find(x => x.id === tid); if (!p || !t) return;
  if (p.trabalhos.some(x => x.id === tid)) return toast(`${nomeCurto(p.nome)} já está no trabalho ${t.numero}.`);
  const ok = await trbMexer(tid, p.m ? { adicionar:[p.m.registro] } : { convidados_adicionar:[p.c.id] }, true);
  if (ok) toast(`${nomeCurto(p.nome)} entrou no trabalho ${t.numero}.`, false, { rotulo:'Desfazer', fazer:() => trbTirar(tid, k, true) });
}
async function trbTirar(tid, k, quieto){
  const p = trbPessoaDe(k), t = trab.lista.find(x => x.id === tid); if (!p || !t) return;
  const ok = await trbMexer(tid, p.m ? { remover:[p.m.registro] } : { convidados_remover:[p.c.id] }, true);
  if (ok && !quieto) toast(`${nomeCurto(p.nome)} saiu do trabalho ${t.numero}.`, false, { rotulo:'Desfazer', fazer:() => trbPor(tid, k) });
}
/* a outra visão: cada pessoa, os trabalhos e os projetos com ela */
function trbPorPessoa(el){
  const quem = p => p.c ? 'convidados' : ehTrainee(p.m) ? 'trainees' : 'efetivos', pjs = p => p.m ? projetosDe(p.m).filter(x => x.status !== 'encerrado') : [];
  const nada = t => `<span class="pj-nada">${t}</span>`;
  el.innerHTML = UI.tabela({ id:'aloc', rotulo:'Pessoas e os trabalhos delas', linhas:trbPessoas(true), chave:p => p.k, conta:['pessoa', 'pessoas'], ordem:['pessoa', 1], csv:'pessoas-e-trabalhos.csv',
    href:p => p.m ? '#/pessoas/' + p.m.registro : null, inicial:{ filtros:{ quem:'trainees' } },
    acoes:p => p.c?.gere ? [{ texto:'Editar', icone:'editar', fazer:() => trbModalConvidado(p.c.id) }] : [],
    busca:{ exemplo:'Nome, cargo ou habilidade', texto:p => { const h = trbSabe(p); return [p.nome, p.m?.cargo, p.m?.departamento, p.c?.instituicao, ...h.tem, ...h.quer, ...p.trabalhos.map(t => t.codigo + ' ' + t.referencia)].filter(Boolean).join(' '); } },
    filtros:[{ chave:'quem', nome:'Pessoas', opcoes:[['trainees', 'Trainees'], ['efetivos', 'Efetivos'], ['convidados', 'De fora']], valor:quem },
      { chave:'livre', nome:'Trabalhos', opcoes:[['livre', 'Sem trabalho'], ['com', 'Com trabalho']], valor:p => p.trabalhos.length ? 'com' : 'livre' }],
    colunas:[
      { chave:'pessoa', nome:'Pessoa', cel:'nome', valor:p => p.nome, html:p => `<span class="n-pessoa">${trbFoto(p, 36, 12)}<span><b>${esc(p.nome)}</b><small>${esc(p.m ? p.m.cargo || 'Sem cargo' : `De fora, ${nomeCurto(nomeDe(p.c.responsavel))} responde`)}</small></span></span>` },
      { chave:'trabalhos', nome:'Trabalhos', valor:p => p.trabalhos.map(t => t.codigo).join(', '), html:p => p.trabalhos.length ? `<ul class="aloc-lista">${p.trabalhos.map(t => `<li><a href="${trbHref(t)}"><b>${t.numero}</b> ${esc(t.referencia)}</a>${
            p.m && (t.responsaveis || []).includes(p.m.registro) ? ' <span class="pj-sup">Responsável</span>' : ''}</li>`).join('')}</ul>` : nada('Livre') },
      { chave:'projetos', nome:'Projetos', cel:'rot', valor:p => pjs(p).map(x => x.nome).join(', '), html:p => pjs(p).length ? `<ul class="aloc-lista">${pjs(p).map(x => `<li><a href="#/projetos/${esc(x.codigo)}">${esc(x.nome)}</a></li>`).join('')}</ul>` : nada('Nenhum') },
      { chave:'tem', nome:'Já sabe', ordena:false, cel:'rot', valor:p => trbSabe(p).tem.join(', '), html:p => trbHabEtiquetas(trbSabe(p).tem) },
      { chave:'quer', nome:'Quer desenvolver', ordena:false, cel:'rot', valor:p => trbSabe(p).quer.join(', '), html:p => trbHabEtiquetas(trbSabe(p).quer, 'quer') }],
    vazio:{ titulo:'Nenhuma pessoa.' } });
}
