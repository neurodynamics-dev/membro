/* ============================================================
   TREINAMENTOS: A GESTÃO
   Quem ainda deve um obrigatório, todos os treinamentos (com rascunhos
   e arquivados), criar do zero ou de um texto, o acompanhamento de cada
   um e as configurações. Chega quando quem gere abre uma dessas telas
   (TRE_PARTES, em mod-treinamentos.js); o formato de texto vem junto.
   ============================================================ */
const TRE_CATEGORIAS = ['Integração', 'Sistemas', 'Laboratório', 'Segurança', 'Projetos', 'Gestão', 'Comunicação'];
const TRE_ST_TREIN = { rascunho:['Rascunho', 'rascunho'], publicado:['Publicado', 'aprovado'], arquivado:['Arquivado', 'cancelado'] };
const treNada = t => `<span class="tre-nada">${t}</span>`;
const treReg = r => String(r).padStart(3, '0');

async function treGestao(){
  const vez = treino.vez;
  treCarregando(treTopo('Gestão de treinamentos', '', [treBotaoNovo('solid')], 'config'));
  const [t, a, c, r] = await Promise.all([
    sb.from('treinamentos').select('id,numero,codigo,titulo,categoria,status,revisao_atual,responsavel,atualizado_em').order('numero'),
    sb.from('treinamento_atribuicoes').select('treinamento_id,grupo_id,obrigatorio'),
    sb.from('treinamento_conclusoes').select('treinamento_id,registro'),
    sb.from('treinamento_revisoes').select('treinamento_id,status,atualizado_em'), treino.lista ? null : treCarregarLista()]);
  if (!treAqui(vez)) return;
  if (t.error) return treFaltaBanco(t.error);
  treino.gestao = { lista:t.data || [], atr:a.data || [], concl:c.data || [], revs:r.data || [], devem:null };
  treGestaoDesenhar();
  /* quem deve sai do acompanhamento de cada obrigatório publicado: só leitura */
  const obrig = treino.gestao.lista.filter(x => x.status === 'publicado' && treino.gestao.atr.some(y => y.treinamento_id === x.id && y.obrigatorio));
  const rs = await Promise.all(obrig.map(x => sb.rpc('treinamento_acompanhamento', { p_id:x.id }).then(y => y, erro => ({ error:erro }))));
  if (!treAqui(vez) || !$('#tre-devem')) return;
  const gente = new Map();
  rs.forEach((y, i) => (y.data || []).filter(l => l.obrigatorio && l.situacao !== 'concluido').forEach(l => {
    if (!gente.has(l.registro)) gente.set(l.registro, { registro:l.registro, nome:l.nome, itens:[] });
    gente.get(l.registro).itens.push({ codigo:obrig[i].codigo, titulo:obrig[i].titulo, situacao:l.situacao, feitos:l.feitos, total:l.total }); }));
  const pior = p => Math.min(...p.itens.map(x => TRE_ORDEM.indexOf(x.situacao)));
  treino.gestao.devem = [...gente.values()].sort((x, y) => pior(x) - pior(y) || y.itens.length - x.itens.length || x.nome.localeCompare(y.nome, 'pt'));
  treino.gestao.falhou = rs.some(y => y.error);
  $('#tre-devem').outerHTML = treDevemHTML();
}
/* quem ainda deve um obrigatório: o vencido na frente */
function treDevemHTML(){
  const G = treino.gestao, L = G.devem, max = 6;
  if (!L) return `<section class="n-secao" id="tre-devem" aria-busy="true"><div class="n-secao-topo"><h2>Obrigatórios pendentes</h2></div>${UI.esqueleto(3)}</section>`;
  const linha = p => { const v = p.itens.filter(x => x.situacao === 'vencido').length, n = p.itens.length, um = p.itens[0];
    return UI.item({ quebra:true, href:n === 1 ? `#/treinamentos/${um.codigo}/acompanhamento` : `#/pessoas/${p.registro}`, iconeHtml:UI.retrato(state.membros?.find(m => m.registro === p.registro) || p), titulo:p.nome,
      detalhe:p.itens.map(x => x.titulo).join(', '),
      fimHtml:n === 1 ? trePill(um.situacao, um.situacao === 'andamento' ? `${um.feitos} de ${treConta(um.total, 'módulo', 'módulos')}` : '') : v ? UI.estado('vencido', `${treConta(v, 'vencido', 'vencidos')}, ${n} ao todo`) : UI.estado('aberto', treConta(n, 'pendente', 'pendentes')) }); };
  return `<section class="n-secao" id="tre-devem"><div class="n-secao-topo"><h2>Obrigatórios pendentes</h2>${L.length ? `<span class="tre-conta">${treConta(L.length, 'pessoa', 'pessoas')}</span>` : ''}</div>
    ${G.falhou ? UI.nota('erro', 'Parte do acompanhamento não abriu: a lista pode estar incompleta. <button type="button" class="btn ghost mini" onclick="treGestao()">Tentar de novo</button>') : ''}
    ${UI.lista((G.tudo ? L : L.slice(0, max)).map(linha), G.falhou ? '' : UI.vazio({ titulo:'Nenhum obrigatório pendente.' }))}
    ${L.length > max && !G.tudo ? `<div class="n-acoes"><button type="button" class="btn ghost" onclick="treino.gestao.tudo=true;$('#tre-devem').outerHTML=treDevemHTML()">Mostrar as ${L.length} pessoas</button></div>` : ''}</section>`;
}
function treGestaoDesenhar(){
  const G = treino.gestao, rasc = t => G.revs.some(r => r.treinamento_id === t.id && r.status === 'rascunho');
  const grupos = t => G.atr.filter(a => a.treinamento_id === t.id).map(a => [a.grupo_id == null ? 'Toda a equipe' : grupoPorId(a.grupo_id)?.nome || 'grupo ' + a.grupo_id, a.obrigatorio]);
  const fez = t => new Set(G.concl.filter(c => c.treinamento_id === t.id).map(c => c.registro)).size;
  const pub = G.lista.filter(t => t.status === 'publicado').length, abertos = G.lista.filter(rasc).length;
  $('#main').innerHTML = treTopo('Gestão de treinamentos', G.lista.length ? `${treConta(pub, 'publicado', 'publicados')}${abertos ? `, ${treConta(abertos, 'rascunho aberto', 'rascunhos abertos')}` : ''}.` : '', [treBotaoNovo('solid')], 'config')
    + treDevemHTML()
    + UI.tabela({ id:'tre-gestao', rotulo:'Treinamentos', linhas:G.lista, chave:t => t.codigo, conta:['treinamento', 'treinamentos'], href:t => `#/treinamentos/${t.codigo}/editar`,
      busca:{ exemplo:'Código, título ou categoria', texto:t => [t.codigo, t.titulo, t.categoria].filter(Boolean).join(' ') },
      filtros:[{ chave:'sit', nome:'Situação', todos:'Todas', opcoes:[['publicado', 'Publicados'], ['com_rascunho', 'Com rascunho'], ['arquivado', 'Arquivados']], valor:t => [t.status, (t.status === 'rascunho' || rasc(t)) && 'com_rascunho'].filter(Boolean) }],
      colunas:[
        { chave:'titulo', nome:'Treinamento', cel:'nome', valor:t => t.titulo, html:t => `<span class="tre-linha">${UI.quadro('treinamento')}<span><b>${esc(t.titulo)}</b><small>${treCod(t.codigo)}${t.revisao_atual ? ` Rev. ${esc(t.revisao_atual)}` : ''}</small></span></span>` },
        { chave:'sit', nome:'Situação', valor:t => (TRE_ST_TREIN[t.status] || [''])[0], html:t => { const [n, k] = TRE_ST_TREIN[t.status] || ['Sem situação', 'rascunho'];
          return `${UI.estado(k, n)}${rasc(t) && t.revisao_atual ? ' <span class="n-tag">Rascunho aberto</span>' : ''}`; } },
        { chave:'grupos', nome:'Atribuído a', valor:t => grupos(t).map(g => g[0]).join(', '), html:t => { const g = grupos(t);
          return g.length ? `<span class="tre-grupos">${g.map(([n, o]) => `<span class="n-tag${o ? ' tre-obr' : ''}" title="${o ? 'Obrigatório' : 'Opcional'}">${esc(n)}</span>`).join('')}</span>` : treNada('Ninguém'); } },
        { chave:'fez', nome:'Concluíram', cel:'num', valor:fez, html:t => t.revisao_atual ? `<a class="tre-a tre-conta-a" href="#/treinamentos/${esc(t.codigo)}/acompanhamento" aria-label="${fez(t)} em ${esc(t.titulo)}, ver o acompanhamento">${fez(t)}</a>` : '0' },
        { chave:'mudou', nome:'Atualizado', cel:'fim', valor:t => t.atualizado_em || '', html:t => esc(UI.dataCurta(t.atualizado_em)) }],
      acoes:t => [{ texto:'Editar', icone:'editar', href:`#/treinamentos/${t.codigo}/editar` }, t.revisao_atual && { texto:'Acompanhamento', icone:'pessoas', href:`#/treinamentos/${t.codigo}/acompanhamento` },
        t.revisao_atual && { texto:'Abrir o treinamento', icone:'ver', href:`#/treinamentos/${t.codigo}` }],
      vazio:{ titulo:'Nenhum treinamento cadastrado.' } });
}

/* ============================================================
   NOVO: do zero, ou de um texto
   ============================================================ */
function treNovo(modo){
  treino.ed = null; _treImp = null;
  const texto = modo === 'texto';
  $('#main').innerHTML = `${UI.cab({ voltar:['Gestão de treinamentos', '#/treinamentos/config'], titulo:'Novo treinamento' })}
    <div class="n-coluna tre-novo"><div class="tre-novo-modo">${UI.recorte([['zero', 'Do zero'], ['texto', 'De um texto']], texto ? 'texto' : 'zero', 'treNovo', 'Como começar')}</div>
    ${texto ? `<form class="n-superficie" onsubmit="event.preventDefault();treCriar(true)">${treImpCampos(12)}
        <div class="n-acoes"><button class="btn solid" id="tre-imp-ok" disabled>Criar com este texto</button></div></form>`
      : `<form class="n-superficie" onsubmit="event.preventDefault();treCriar(false)">
        ${UI.campo({ id:'tn-titulo', rotulo:'Título', exemplo:'Agenda no SOMA' })}
        ${UI.campo({ id:'tn-resumo', rotulo:'Resumo', linhas:2, opcional:true, exemplo:'O que a pessoa sabe fazer ao terminar' })}
        <div class="tre-tres">${UI.campo({ id:'tn-cat', rotulo:'Categoria', opcional:true, exemplo:'Sistemas', extra:{ list:'tre-cats' } })}
          ${UI.campo({ id:'tn-carga', rotulo:'Carga horária (min)', tipo:'number', opcional:true, exemplo:'30', extra:{ min:1 } })}
          ${UI.campo({ id:'tn-numero', rotulo:'Número', tipo:'number', opcional:true, exemplo:'Automático', info:'O código segue a sequência. Informe um número só se o treinamento já tinha código fora do portal.', extra:{ min:1 } })}</div>
        <p class="tre-nada tre-novo-cod" hidden>Código <span class="tre-cod">NRO-TRE-<span id="tn-cod"></span></span></p>${treDatalistCats()}
        <div class="n-acoes"><button class="btn solid">Criar e abrir o editor</button></div></form>`}</div>`;
  if (texto) return $('#tre-imp-txt').focus();
  const ult = Math.max(0, ...(treino.gestao?.lista || treino.lista || []).map(t => t.numero || +String(t.codigo || '').slice(8) || 0));
  const cod = n => { const c = n ? +n : ult && ult + 1; $('#tn-cod').textContent = String(c).padStart(3, '0'); document.querySelector('.tre-novo-cod').hidden = !c; };
  cod(); $('#tn-numero').oninput = e => cod(e.target.value);
  $('#tn-titulo').focus();
}
const treDatalistCats = () => `<datalist id="tre-cats">${TRE_CATEGORIAS.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`;
async function treCriar(deTexto){
  const v = id => $(id)?.value.trim() || '';
  const p = {};
  let conteudo = null;
  if (deTexto){
    const r = treImpUltimo();
    if (!r?.conteudo.modulos.length) return UI.erroNoCampo('tre-imp-txt', 'Nenhum módulo no texto. Cada um começa com "# Título do módulo".');
    Object.assign(p, r.meta); delete p.codigo;
    conteudo = r.conteudo;
    if (!p.titulo) return UI.erroNoCampo('tre-imp-txt', 'Falta "titulo:" no cabeçalho, entre as linhas ---.');
  } else {
    UI.erroNoCampo('tn-titulo', '');
    if (!v('#tn-titulo')) return UI.erroNoCampo('tn-titulo', 'Informe o título.');
    Object.assign(p, { titulo:v('#tn-titulo'), categoria:v('#tn-cat'), resumo:v('#tn-resumo'), carga_horaria_min:v('#tn-carga') });
    if (v('#tn-numero')) p.numero = v('#tn-numero');
  }
  if (conteudo) p.conteudo = conteudo;
  const { data, error } = await sb.rpc('treinamento_salvar', { p });
  if (data?.status === 'duplicado' && !deTexto) return UI.erroNoCampo('tn-numero', 'Já existe um treinamento com esse número.');
  if (error || data?.status !== 'ok') return toast(data?.status === 'duplicado' ? 'Já existe um treinamento com esse número.' : motivoRPC(data, error, 'Não foi possível criar'), true);
  toast(`${data.codigo} criado, em rascunho.`);
  treino.gestao = null;
  location.hash = `#/treinamentos/${data.codigo}/editar`;
}

/* ---------------- importar um texto ---------------- */
let _treImp = null;
const treImpUltimo = () => _treImp;
/* o que baixar para o agente, o campo do texto e o que o portal entendeu */
const treImpCampos = linhas => `<div class="tre-imp-passos">
    <button type="button" class="btn ghost mini" onclick="treBaixarReadme(true)">${UI.ic('baixar')}Baixar README</button>
    <button type="button" class="btn ghost mini" onclick="copiar(TRE_PEDIDO_MODELO)">${UI.ic('copiar')}Copiar modelo para o agente</button>
    <label class="btn ghost mini">${UI.ic('subir')}Abrir arquivo .md<input type="file" class="sr" accept=".md,.markdown,.txt,text/markdown,text/plain" onchange="treImpArquivo(this)"></label></div>
  ${UI.campo({ id:'tre-imp-txt', rotulo:'Texto do treinamento', linhas, info:'Um agente de IA escreve o texto a partir do README e do modelo. O portal lê módulos, vídeos, links e questões.',
    exemplo:'---\ntitulo: …\nresumo: …\n---\n\n# Primeiro módulo\n…', extra:{ class:'tre-imp-txt', oninput:'treImpLer()', spellcheck:'false' } })}
  <div id="tre-imp-previa" aria-live="polite"></div>`;
function treImpArquivo(inp){
  const f = inp.files?.[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => { $('#tre-imp-txt').value = String(r.result || ''); treImpLer(); };
  r.readAsText(f, 'utf-8');
}
function treImpLer(){
  const txt = $('#tre-imp-txt')?.value || '';
  const el = $('#tre-imp-previa'), ok = $('#tre-imp-ok');
  UI.erroNoCampo('tre-imp-txt', '', false);
  if (!txt.trim()){ _treImp = null; if (el) el.innerHTML = ''; if (ok) ok.disabled = true; return; }
  _treImp = treLerTexto(txt, treino.ed?.conteudo?.modulos);
  if (el) el.innerHTML = treImpPreviaHTML(_treImp);
  if (ok) ok.disabled = !_treImp.conteudo.modulos.length;
}
function treImpPreviaHTML(r){
  const ms = r.conteudo.modulos;
  const nq = ms.reduce((s, m) => s + (m.verificacao?.questoes?.length || 0), 0);
  const nv = ms.reduce((s, m) => s + treModInfo(m).v, 0);
  const probs = [...new Set([...r.avisos, ...treProblemas(r.conteudo).filter(p => !r.avisos.includes(p))])];
  return `<div class="n-miolo tre-imp-res">
    <div class="tre-imp-cab"><b>${esc(r.meta.titulo || 'Sem título no cabeçalho')}</b>
      <small>${[treConta(ms.length, 'módulo', 'módulos'), treConta(nv, 'vídeo', 'vídeos'), treConta(nq, 'questão', 'questões'), r.meta.carga_horaria_min && esc(treDuracao(r.meta.carga_horaria_min))].filter(Boolean).join(', ')}</small></div>
    ${ms.length ? `<ol class="tre-imp-mods">${ms.map(m => `<li>${esc(m.titulo || 'Sem título')}${m.verificacao ? ` <small>${treConta(m.verificacao.questoes.length, 'questão', 'questões')}</small>` : ''}</li>`).join('')}</ol>` : ''}
    ${probs.length ? UI.nota('atencao', `<b>${treConta(probs.length, 'ponto', 'pontos')} para corrigir antes de publicar</b>
      <ul class="tre-probs">${probs.slice(0, 12).map(x => `<li>${esc(x)}</li>`).join('')}${probs.length > 12 ? `<li>E mais ${probs.length - 12}.</li>` : ''}</ul>`)
      : ms.length ? UI.nota('ok', 'Texto no formato do README.') : ''}</div>`;
}

/* os grupos em árvore, cada um com a profundidade: atribuir a um
   grupo atribui a quem está nos de baixo, e a árvore mostra isso */
function treGruposArvore(){
  const gs = (state.grupos || []).filter(g => g.ativo !== false);
  const filhos = new Map();
  gs.forEach(g => { const p = gs.some(x => x.id === g.pai_id) ? g.pai_id : null; (filhos.get(p) || filhos.set(p, []).get(p)).push(g); });
  const out = [], vistos = new Set();
  const desce = (p, prof) => (filhos.get(p) || []).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).forEach(g => {
    if (vistos.has(g.id)) return; vistos.add(g.id); out.push({ g, prof }); desce(g.id, prof + 1); });
  desce(null, 0);
  return out;
}

/* ============================================================
   ACOMPANHAMENTO: quem deve, e quem fez
   ============================================================ */
async function treAcompanhamento(cod){
  const vez = treino.vez;
  treCarregando(UI.cab({ voltar:['Gestão de treinamentos', '#/treinamentos/config'], titulo:'Acompanhamento' }));
  const { data:t, error } = await sb.from('treinamentos').select('id,codigo,titulo,revisao_atual,status,validade_meses').eq('codigo', cod).maybeSingle();
  if (!treAqui(vez)) return;
  if (error) return treFaltaBanco(error);
  if (!t) return treNaoAchou(cod);
  const r = await sb.rpc('treinamento_acompanhamento', { p_id: t.id });
  if (!treAqui(vez)) return;
  if (r.error) return treFaltaBanco(r.error);
  treino.acomp = { t, linhas: r.data || [] };
  treAcompDesenhar();
}
const treAcompFeitos = l => l.situacao === 'concluido' ? l.total : l.feitos;
function treAcompDesenhar(){
  const { t, linhas } = treino.acomp;
  const obr = linhas.filter(l => l.obrigatorio), em = s => linhas.filter(l => l.situacao === s).length;
  const emDia = obr.filter(l => l.situacao === 'concluido').length, refazer = em('vencido') + em('nova_revisao');
  /* quem deve um obrigatório na frente; depois os opcionais; por fim quem já fez */
  const ordem = l => (l.situacao === 'concluido' ? 20 : l.obrigatorio ? 0 : 10) + TRE_ORDEM.indexOf(l.situacao);
  $('#main').innerHTML = UI.cab({ voltar:[t.titulo, `#/treinamentos/${t.codigo}`], titulo:'Acompanhamento', meta:[treCod(t.codigo), `<span>${esc(treRev(t.revisao_atual))}</span>`],
      acoes:[`<a class="btn ghost" href="#/treinamentos/${esc(t.codigo)}/editar">${UI.ic('editar')}Editar</a>`, linhas.length ? `<button type="button" class="btn ghost" onclick="treAcompCSV()">${UI.ic('baixar')}Baixar planilha</button>` : ''] })
    + UI.metricas([[obr.length - emDia, 'Obrigatórios pendentes', { sub:`${treConta(obr.length, 'pessoa', 'pessoas')} com o obrigatório` }],
        [`${obr.length ? Math.round(100 * emDia / obr.length) : 0}%`, 'Em dia', { sub:`${emDia} de ${obr.length}` }], [em('andamento'), 'Em andamento'], [refazer, 'Para refazer', { sub:'Vencido ou revisão nova' }]])
    + UI.tabela({ id:'tre-acomp', rotulo:'Pessoas', lembrar:false, linhas:[...linhas].sort((a, b) => ordem(a) - ordem(b) || a.nome.localeCompare(b.nome, 'pt')), chave:l => String(l.registro), conta:['pessoa', 'pessoas'],
      busca:{ exemplo:'Nome ou registro', texto:l => `${l.nome} ${treReg(l.registro)}` },
      filtros:[{ chave:'rec', nome:'Mostrar', opcoes:[['devem', 'Obrigatórios pendentes'], ['em_dia', 'Em dia'], ['opcional', 'Opcionais']],
        valor:l => [l.obrigatorio && l.situacao !== 'concluido' && 'devem', l.situacao === 'concluido' && 'em_dia', l.obrigatorio === false && 'opcional'].filter(Boolean) }],
      colunas:[
        { chave:'nome', nome:'Pessoa', cel:'nome', valor:l => l.nome, html:l => UI.pessoa(state.membros?.find(m => m.registro === l.registro) || l, treReg(l.registro)) },
        { chave:'atr', nome:'Atribuição', valor:l => l.obrigatorio ? 'Obrigatório' : l.obrigatorio === false ? 'Opcional' : '', html:l => treObrig(l.obrigatorio) || treNada('Não atribuído') },
        { chave:'sit', nome:'Situação', valor:l => TRE_ORDEM.indexOf(l.situacao), html:l => trePill(l.situacao) },
        { chave:'feitos', nome:'Módulos', cel:'num', valor:l => l.total ? treAcompFeitos(l) / l.total : 0, html:l => `${treAcompFeitos(l)} de ${l.total}` },
        { chave:'quando', nome:'Concluído em', valor:l => l.concluido_em || '', html:l => l.concluido_em ? esc(UI.dataCurta(l.concluido_em) + (l.revisao ? `, Rev. ${l.revisao}` : '')) : '' },
        { chave:'nota', nome:'Nota', cel:'num', valor:l => l.nota ?? '', html:l => l.nota != null ? l.nota + '%' : '' },
        { chave:'cert', nome:'Certificado', cel:'fim', ordena:false, valor:l => l.certificado || '', html:l => l.certificado ? `<button type="button" class="btn ghost mini" aria-label="PDF do certificado de ${esc(l.nome)}" onclick="treBaixarCertificado('${esc(l.certificado)}', this)">${UI.ic('baixar')}PDF</button>` : '' }],
      vazio:{ titulo:'Ninguém com este treinamento.', acaoHtml:`<a class="btn ghost" href="#/treinamentos/${esc(t.codigo)}/editar">Atribuir a um grupo</a>` } });
}
function treAcompCSV(){
  const { t, linhas } = treino.acomp;
  const c = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const cab = ['Registro', 'Nome', 'Atribuição', 'Situação', 'Módulos feitos', 'Módulos', 'Concluído em', 'Revisão', 'Nota', 'Certificado'];
  const rows = linhas.map(l => [treReg(l.registro), l.nome, l.obrigatorio ? 'Obrigatório' : l.obrigatorio === false ? 'Opcional' : '',
    TRE_SITUACAO[l.situacao]?.[0] || l.situacao, treAcompFeitos(l), l.total, l.concluido_em ? fmtD(l.concluido_em) : '', l.revisao || '', l.nota ?? '', l.certificado || '']);
  treBaixarTexto(`${t.codigo}-acompanhamento.csv`, '\ufeff' + [cab, ...rows].map(r => r.map(c).join(';')).join('\n'), 'text/csv;charset=utf-8');
}

/* ============================================================
   CONFIGURAÇÕES: quem gere, a nota, o certificado e o README
   ============================================================ */
async function treConfig(aba){
  const vez = treino.vez, readme = aba === 'readme';
  treCarregando(readme ? UI.cab({ voltar:['Configurações', '#/treinamentos/config/geral'], titulo:'README de conteúdo' }) : treTopo('Configurações de treinamentos', '', [], 'geral'));
  const [cfg] = await Promise.all([treConfigCarregar(), readme || treino.lista ? null : treCarregarLista()]);
  if (!treAqui(vez)) return;
  if (!cfg || cfg.id == null) return treFaltaBanco({ message:'treinamento_config não respondeu' });
  if (readme) return treConfigReadme(cfg);
  const gestores = new Set(cfg.grupos_gestores || []);
  treino.cfgGestores = new Set(gestores);
  const grupos = treGruposArvore();
  $('#main').innerHTML = `${treTopo('Configurações de treinamentos', '', ['<button type="button" class="btn solid" id="tc-salvar" onclick="treCfgSalvar()">Salvar</button>'], 'geral')}
    <div class="n-objeto tre-cfg"><div>
      ${UI.secao({ titulo:'Grupos gestores', info:`Criam, editam, publicam e atribuem, junto com a administração e o Departamento de Pessoal. Vale também para os grupos abaixo deles.${can() ? '' : ' Só a administração e o Departamento de Pessoal mudam esta lista.'}`,
        corpoHtml:grupos.length ? `<div class="n-escolhas varias" id="tc-gestores" role="group" aria-label="Grupos gestores">${grupos.map(({ g }) => `<button type="button" class="n-escolha" aria-pressed="${gestores.has(g.id)}"${can() ? '' : ' disabled'} onclick="treCfgGestor(${g.id}, this)">${esc(g.nome)}</button>`).join('')}</div>` : UI.vazio({ titulo:'Nenhum grupo cadastrado.' }) })}
      ${UI.secao({ titulo:'Certificado', acaoHtml:`<button type="button" class="btn ghost mini" onclick="treCertExemplo()">${UI.ic('baixar')}Baixar exemplo</button>`,
        corpoHtml:`<div class="tre-dois">${UI.campo({ id:'tc-ass', rotulo:'Assinatura', valor:cfg.assinatura_nome || '', exemplo:'Departamento de Pessoal', extra:{ oninput:'treCfgPrevia()' } })}
          ${UI.campo({ id:'tc-cargo', rotulo:'Cargo ou área', valor:cfg.assinatura_cargo || '', exemplo:'NeuroDynamics', extra:{ oninput:'treCfgPrevia()' } })}</div>
          <div id="tc-previa" class="tre-cert-previa" aria-busy="true"></div>` })}</div>
      <aside class="n-lateral">
        ${UI.secao({ titulo:'Aprovação', corpoHtml:UI.campo({ id:'tc-nota', rotulo:'Nota mínima (%)', tipo:'number', valor:cfg.nota_minima ?? 70, info:'Vale nos treinamentos sem nota própria.', extra:{ min:0, max:100 } }) })}
        ${UI.secao({ titulo:'Conteúdo', corpoHtml:UI.lista([UI.item({ href:'#/treinamentos/config/readme', iconeHtml:UI.quadro('documento'), titulo:'README de conteúdo', detalhe:cfg.readme ? `Da equipe, de ${UI.dataCurta(cfg.readme_atualizado_em)}` : 'Padrão do portal', fimHtml:UI.ic('ir') })]) })}</aside></div>`;
  treCfgPrevia();
}
function treCfgGestor(id, bt){ const s = treino.cfgGestores; s.has(id) ? s.delete(id) : s.add(id); bt.setAttribute('aria-pressed', s.has(id)); }
async function treCfgSalvar(){
  const nota = parseInt($('#tc-nota').value, 10), bt = $('#tc-salvar');
  UI.erroNoCampo('tc-nota', '');
  if (!(nota >= 0 && nota <= 100)) return UI.erroNoCampo('tc-nota', 'Informe uma nota de 0 a 100.');
  const d = { nota_minima: nota, assinatura_nome: $('#tc-ass').value.trim() || null, assinatura_cargo: $('#tc-cargo').value.trim() || null };
  if (can()) d.grupos_gestores = [...treino.cfgGestores];
  if (bt) bt.disabled = true;
  const { error } = await sb.from('treinamento_config').update(d).eq('id', true);
  if (bt) bt.disabled = false;
  if (error) return toast('Não foi possível salvar: ' + (/tre_so_admin/.test(error.message) ? 'só a administração e o Departamento de Pessoal mudam os grupos gestores.' : error.message), true);
  Object.assign(treino.cfg, d);
  if (d.grupos_gestores) carregarTreinamentoConfig();
  toast('Configurações salvas.');
}
function treCertAmostra(){
  return { certificado:'CERT-0000-0000', nome: state.perfil?.nome || 'Nome da Pessoa', codigo:'NRO-TRE-001', titulo:'Agenda no SOMA',
    revisao:'A', carga_horaria_min:45, nota:92, modulos:['Visões da agenda', 'Compromissos e respostas', 'Presença e check-in'], concluido_em:new Date().toISOString() };
}
const treCfgAssinatura = () => ({ assinatura_nome: $('#tc-ass')?.value.trim(), assinatura_cargo: $('#tc-cargo')?.value.trim() });
async function treCfgPrevia(){
  clearTimeout(treino._pv);
  treino._pv = setTimeout(async () => {
    const el = $('#tc-previa'); if (!el) return;
    try {
      await treParte('certificado');
      const cv = await treCertificadoCanvas(treCertAmostra(), treCfgAssinatura(), .3);
      cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Prévia do certificado');
      el.replaceChildren(cv);
    } catch(e){ el.innerHTML = UI.nota('erro', 'A prévia não abriu. <button type="button" class="btn ghost mini" onclick="treCfgPrevia()">Tentar de novo</button>'); }
    el.removeAttribute('aria-busy');
  }, 200);
}
async function treCertExemplo(){
  try { await treParte('certificado'); await treCertificadoPDF(treCertAmostra(), treCfgAssinatura()); }
  catch(e){ falha(e, 'Não foi possível gerar o certificado'); }
}

/* ---------------- o README ---------------- */
function treConfigReadme(cfg){
  const proprio = !!cfg.readme;
  $('#main').innerHTML = `${UI.cab({ voltar:['Configurações', '#/treinamentos/config/geral'], titulo:'README de conteúdo', info:'Entregue ao agente de IA que escreve um treinamento. Descreve o formato que o portal lê.',
      guia:proprio ? `Versão da equipe, mudada em ${fmtDT(cfg.readme_atualizado_em)}${cfg.readme_atualizado_por ? ` por ${cfg.readme_atualizado_por}` : ''}.` : 'Versão padrão do portal.',
      acoes:[`<button type="button" class="btn ghost" onclick="treBaixarReadme(false)">${UI.ic('baixar')}Baixar</button>`,
        `<button type="button" class="btn ghost" data-dica="Inclui os códigos dos arquivos e dos treinamentos que o texto pode citar" onclick="treBaixarReadme(true)">${UI.ic('baixar')}Baixar com as referências</button>`,
        '<button type="button" class="btn solid" id="tr-salvar" disabled onclick="treReadmeSalvar()">Salvar</button>'] })}
    <div class="n-objeto tre-readme"><div><section class="n-superficie tre-readme-ed">
        <div class="tre-ed-barra"><div class="n-recorte" role="group" aria-label="Modo"><button type="button" aria-pressed="true" data-m="ed" onclick="treReadmeVer(false,this)">Escrever</button>
          <button type="button" aria-pressed="false" data-m="ver" onclick="treReadmeVer(true,this)">Ver</button></div>
          ${proprio ? `<button type="button" class="btn ghost mini" onclick="treReadmeRestaurar()">${UI.ic('desfazer')}Restaurar o padrão</button>` : ''}</div>
        <textarea id="tr-readme" class="tre-readme-txt" rows="30" aria-label="README de conteúdo, em Markdown" spellcheck="false" oninput="$('#tr-salvar').disabled=false">${esc(treReadme())}</textarea>
        <div id="tr-readme-ver" class="tre-md tre-readme-ver" hidden></div></section></div>
      <aside class="n-lateral">${UI.secao({ titulo:'Modelo para o agente', acaoHtml:`<button type="button" class="btn ghost mini" onclick="copiar(TRE_PEDIDO_MODELO)">${UI.ic('copiar')}Copiar</button>`, corpoHtml:`<pre class="tre-code tre-pedido">${esc(TRE_PEDIDO_MODELO)}</pre>` })}</aside></div>`;
}
function treReadmeVer(ver, bt){
  bt.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === bt));
  const ta = $('#tr-readme'), v = $('#tr-readme-ver');
  if (ver) v.innerHTML = treMd(ta.value);
  ta.hidden = ver; v.hidden = !ver;
}
async function treReadmeSalvar(){
  const txt = $('#tr-readme').value;
  const igual = txt.trim() === TRE_README_PADRAO.trim();
  const { error } = await sb.from('treinamento_config').update({ readme: igual ? null : txt }).eq('id', true);
  if (error) return toast('Não foi possível salvar o README: ' + error.message, true);
  toast(igual ? 'Texto igual ao padrão: vale o do portal.' : 'README salvo.');
  treConfig('readme');
}
async function treReadmeRestaurar(){
  if (!await NRO.perguntar({ titulo:'Restaurar o README padrão?', texto:'O texto da equipe é substituído pelo do portal.', botao:'Restaurar', perigo:true })) return;
  const { error } = await sb.from('treinamento_config').update({ readme: null }).eq('id', true);
  if (error) return toast('Não foi possível restaurar: ' + error.message, true);
  toast('README padrão restaurado.'); treConfig('readme');
}
