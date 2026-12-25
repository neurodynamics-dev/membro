/* ---------------- navegação dentro de um espaço ----------------
   Uma regra só, em todo o portal (PADROES § 1):
     nível 1, as seções do espaço (cada uma com endereço): o seletor
       segmentado, a pílula clara no item atual (.nav1);
     nível 2, os recortes de uma seção: abas sublinhadas (.abas);
     filtro, que não muda o endereço: o controle segmentado (.seg).
   Itens: [chave, rótulo, href, extra] — extra é HTML depois do rótulo
   (uma contagem, por exemplo). */
function navNivel1(itens, atual, rotulo){
  return `<nav class="nav1" aria-label="${esc(rotulo || 'Seções')}">${itens.map(([k, l, href, extra]) =>
    `<a href="${href}" class="${k === atual ? 'on' : ''}"${k === atual ? ' aria-current="page"' : ''}>${l}${extra || ''}</a>`).join('')}</nav>`;
}
function navNivel2(itens, atual, rotulo){
  return `<nav class="abas" aria-label="${esc(rotulo || 'Recorte')}">${itens.map(([k, l, href, extra]) =>
    `<a href="${href}" class="${k === atual ? 'on' : ''}"${k === atual ? ' aria-current="page"' : ''}>${l}${extra || ''}</a>`).join('')}</nav>`;
}

/* ---------------- templates de tela ----------------
   PLANO-DESIGN-SYSTEM.md, seção 3. Toda tela é um template, e o topo é
   sempre cabecalho(). O visual mora no design system (ds/neuro.css,
   "Templates de tela"); o catálogo vivo é #/dev/templates.
   - eyebrow: SEMPRE o espaço do menu (Equipe, Arquivos...), nunca
     slogan, trilha ou código;
   - h1: o nome da tela ou do objeto, sem repetir o eyebrow;
   - voltar: só em objeto e subtela; com 3 níveis ou mais, a trilha;
     seção irmã não tem voltar, tem o SectionNav (secoes);
   - código do objeto: Tag em Plex Mono na linha de meta;
   - ações: no máximo um .btn.solid na tela; no celular as outras vão
     para "Mais". */
function cabecalho({ espaco, titulo, h1Attrs, voltar, trilha, codigo, meta, lead, acoes, secoes } = {}){
  const topo = trilha?.length
    ? `<nav class="trilha" aria-label="Trilha">${trilha.map(([l, h]) => h ? `<a href="${h}">${esc(l)}</a>` : `<span aria-current="page">${esc(l)}</span>`).join('')}</nav>`
    : voltar ? `<a class="cab-voltar" href="${voltar[1]}" data-voltar><span class="s" aria-hidden="true">←</span>${esc(voltar[0])}</a>` : '';
  const lista = [].concat(acoes || []).filter(Boolean);
  const acs = lista.length ? `<div class="cab-acoes">${lista.join('')}</div>` : '';
  const linhaMeta = [codigo ? `<span class="cab-cod">${esc(codigo)}</span>` : '', ...[].concat(meta || [])].filter(Boolean);
  return `<header class="cab">${topo}${espaco ? `<span class="eyebrow">${esc(espaco)}</span>` : ''}
    <div class="cab-linha"><h1${h1Attrs ? ' ' + h1Attrs : ''}>${esc(titulo || '')}</h1>${acs}</div>
    ${linhaMeta.length ? `<div class="cab-meta">${linhaMeta.join('')}</div>` : ''}
    ${lead ? `<p class="cab-lead">${lead}</p>` : ''}</header>${secoes || ''}`;
}
/* os módulos antigos passam títulos já escapados; cabecalho() escapa de novo, então desfaz antes */
const desesc = t => String(t ?? '').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
/* Voltar: se a tela anterior é justamente a que o link aponta, volta pelo
   histórico (mantém filtro e rolagem); se não, vai direto para o pai que o
   link diz (de um formulário, nunca passa de novo pela tela de antes). */
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-voltar]'); if (!a || e.metaKey || e.ctrlKey) return;
  const ant = state.telaAnterior || '', alvo = a.getAttribute('href') || '', sem = h => h.split('?')[0].replace(/\/$/, '');
  if (ant && ant !== location.hash && sem(ant) === sem(alvo)){ e.preventDefault(); history.back(); }
});
/* L: busca, filtros (Segmented ou FilterBar), total e ações da lista */
function ferramentas({ busca, filtros, total, acoes } = {}){
  const b = busca ? `<div class="fld busca"><label for="${busca.id}">${esc(busca.rotulo || 'Buscar')}</label>
    <input id="${busca.id}" type="search" value="${esc(busca.valor || '')}" placeholder="${esc(busca.exemplo || '')}" oninput="${busca.oninput || ''}" autocomplete="off"></div>` : '';
  const t = total == null ? '' : `<span class="total" aria-live="polite"><b>${total}</b> ${total === 1 ? 'resultado' : 'resultados'}</span>`;
  return `<div class="ferramentas">${b}${filtros || ''}${t}${acoes || ''}</div>`;
}
/* O: a coluna principal e a lateral (SpecList, relações) */
const layoutObjeto = (principal, lateral) =>
  `<div class="objeto"><div class="objeto-principal">${principal}</div><aside class="objeto-lateral">${lateral || ''}</aside></div>`;
const spec = pares => `<dl class="spec">${pares.filter(Boolean).map(([k, v, num]) =>
  `<div><dt>${esc(k)}</dt><dd${num ? ' class="num"' : ''}>${v == null || v === '' ? '—' : v}</dd></div>`).join('')}</dl>`;
/* F: etapas (progresso, nunca SectionNav), corpo e a barra presa embaixo */
function etapas(lista, atual, hrefDe){
  const i = lista.findIndex(([k]) => k === atual);
  return `<ol class="etapas" aria-label="Etapas">${lista.map(([k, l], n) => {
    const c = n < i ? 'feita' : n === i ? 'atual' : '';
    const dentro = `<span class="n">${String(n + 1).padStart(2, '0')}</span><span class="t">${esc(l)}</span>`;
    return `<li class="${c}">${hrefDe ? `<a href="${hrefDe(k)}"${n === i ? ' aria-current="step"' : ''}>${dentro}</a>` : `<span class="r"${n === i ? ' aria-current="step"' : ''}>${dentro}</span>`}</li>`;
  }).join('')}</ol>`;
}
/* FilterBar (.fb do neuro.css): um botão por grupo abre a lista; OU dentro
   do grupo, E entre grupos; o que está ativo aparece embaixo como tag
   removível. Um grupo com unico:true escolhe um valor só (e fecha).
   grupos: [{ k, rot, ops:[[valor, rótulo]], sel:[valores], unico }];
   aoMudar(k, valores) recebe cada mudança; antes vai no começo da linha. */
const FB = {};
function filtroBarra({ id, grupos, aoMudar, antes = '', total }){
  FB[id] = { grupos: grupos.map(g => ({ ...g, sel: [...(g.sel || [])] })), aoMudar };
  return `<div class="fb" id="${id}"><div class="fb-grupos">${antes}${FB[id].grupos.map((g, i) => `<div class="fb-grupo" data-g="${i}">
      <button type="button" class="fb-btn" aria-haspopup="listbox" aria-expanded="false" onclick="fbAbrir('${id}',${i})"></button>
      <div class="fb-pop" role="listbox" aria-label="${esc(g.rot)}" aria-multiselectable="${!g.unico}" hidden onkeydown="fbTecla(event,'${id}',${i})">
        ${g.ops.map(([v, l]) => `<button type="button" role="option" data-v="${esc(v)}" onclick="fbAlternar('${id}',${i},this.dataset.v)">${esc(l)}</button>`).join('')}
        <hr><div class="acts"><button type="button" class="limpar" onclick="fbLimpar('${id}',${i})">Limpar</button>
          <button type="button" class="aplicar" onclick="fbFechar()">Aplicar</button></div></div></div>`).join('')}
    <span class="fb-total"${total == null ? ' hidden' : ''}><b>${total ?? ''}</b> resultados</span></div>
    <div class="fb-ativos" aria-live="polite"></div></div>`;
}
/* depois de pôr o HTML na tela: botões, opções marcadas e tags */
function fbDesenhar(id){
  const fb = FB[id], el = document.getElementById(id); if (!fb || !el) return;
  fb.grupos.forEach((g, i) => {
    const gr = el.querySelector(`.fb-grupo[data-g="${i}"]`), bt = gr.querySelector('.fb-btn'), n = g.sel.length;
    bt.classList.toggle('ativo', n > 0);
    bt.innerHTML = esc(g.rot) + (n && !g.unico ? ` <span class="n">${n}</span>` : '');
    bt.setAttribute('aria-label', g.rot + (n ? ': ' + g.sel.map(v => (g.ops.find(o => o[0] === v) || [, v])[1]).join(', ') : ''));
    gr.querySelectorAll('[role=option]').forEach(o => o.setAttribute('aria-selected', g.sel.includes(o.dataset.v)));
  });
  const tags = fb.grupos.flatMap((g, i) => g.sel.map(v => [g, i, v]));
  el.querySelector('.fb-ativos').innerHTML = tags.length ? tags.map(([g, i, v]) => {
    const l = (g.ops.find(o => o[0] === v) || [, v])[1];
    return `<span class="fb-tag"><span class="k">${esc(g.rot)}:</span>${esc(l)}<button type="button" data-v="${esc(v)}"
      aria-label="Tirar ${esc(g.rot)}: ${esc(l)}" onclick="fbAlternar('${id}',${i},this.dataset.v)">×</button></span>`;
  }).join('') + (tags.length ? `<button type="button" class="fb-limpa" onclick="fbLimparTudo('${id}')">Limpar filtros</button>` : '') : '';
}
let _fbAberto = null;
function fbFechar(){
  if (!_fbAberto) return;
  const { gr } = _fbAberto; _fbAberto = null;
  gr.querySelector('.fb-pop').hidden = true; gr.querySelector('.fb-btn').setAttribute('aria-expanded', 'false');
}
function fbAbrir(id, i){
  const gr = document.querySelector(`#${id} .fb-grupo[data-g="${i}"]`), era = _fbAberto?.gr === gr;
  fbFechar(); if (era) return;
  _fbAberto = { id, i, gr };
  gr.querySelector('.fb-pop').hidden = false; gr.querySelector('.fb-btn').setAttribute('aria-expanded', 'true');
  (gr.querySelector('[role=option][aria-selected=true]') || gr.querySelector('[role=option]'))?.focus();
}
function fbMudou(id, i){
  const fb = FB[id], g = fb.grupos[i]; fbDesenhar(id); fb.aoMudar(g.k, [...g.sel]);
}
function fbAlternar(id, i, v){
  const g = FB[id].grupos[i];
  if (g.unico){ g.sel = g.sel[0] === v ? [] : [v]; fbFechar(); }
  else g.sel = g.sel.includes(v) ? g.sel.filter(x => x !== v) : [...g.sel, v];
  fbMudou(id, i);
}
function fbLimpar(id, i){ FB[id].grupos[i].sel = []; fbMudou(id, i); }
function fbLimparTudo(id){ FB[id].grupos.forEach((g, i) => { if (g.sel.length){ g.sel = []; fbMudou(id, i); } }); }
function fbTecla(e, id, i){
  const ops = [...e.currentTarget.querySelectorAll('button')], at = ops.indexOf(document.activeElement);
  if (e.key === 'Escape'){ e.preventDefault(); const bt = _fbAberto?.gr.querySelector('.fb-btn'); fbFechar(); bt?.focus(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); ops[(at + (e.key === 'ArrowDown' ? 1 : -1) + ops.length) % ops.length].focus(); }
}
document.addEventListener('mousedown', e => { if (_fbAberto && !_fbAberto.gr.contains(e.target)) fbFechar(); });
/* Sem zoom por gesto (2.19.2). O iOS ignora user-scalable=no no Safari, mas respeita estes eventos; o zoom ao focar
   um campo é tratado no CSS (campos de 16 px) e o do toque duplo, com touch-action. Quem precisa ampliar usa o zoom do sistema. */
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive:false }));
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, { passive:false });

/* Ordenar qualquer tabela (.tabela) por coluna, clicando no cabeçalho (2.19.2): crescente, decrescente e de volta à ordem
   de origem. Números, datas (dd/mm/aaaa) e textos; vazio ("—") vai sempre para o fim. Quem tem ordem própria (th.ord, como o
   Arquivo) ou data-sem-ord fica de fora, assim como tabela com linha de colspan (estado vazio, linhas aninhadas). A escolha
   fica lembrada ao redesenhar a tela (filtros, recarga). Em tabelas cortadas em 200 linhas, ordena as que estão na tela. */
(function(){
  const estados = new Map(), cmp = new Intl.Collator('pt', { numeric:true, sensitivity:'base' });
  const vazio = t => t === '' || t === '—' || t === '-';
  const num = t => { const x = t.replace(/\s/g, '').replace(/^R\$/, '').replace(/%$/, '');
    return /^-?\d{1,3}(\.\d{3})+(,\d+)?$|^-?\d+(,\d+)?$/.test(x) ? parseFloat(x.replace(/\./g, '').replace(',', '.')) : NaN; };
  const data = t => { const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\D+(\d{2}):(\d{2}))?/);
    return m ? Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)) : NaN; };
  const texto = (r, c) => (r.cells[c]?.dataset.ord ?? r.cells[c]?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const chaveDe = tab => { const cont = tab.closest('[id]'), irmas = cont ? [...cont.querySelectorAll('table.tabela')] : [tab];
    return location.hash.split('?')[0] + '|' + (cont?.id || '') + '|' + irmas.indexOf(tab); };
  const elegivel = tab => {
    if (tab.hasAttribute('data-sem-ord') || tab.querySelector('th.ord') || !tab.tHead || !tab.tBodies[0]) return false;
    const linhas = [...tab.tBodies[0].rows], ths = tab.tHead.rows[0]?.cells;
    return !!ths && linhas.length >= 2 && linhas.every(r => r.cells.length === ths.length && ![...r.cells].some(c => c.colSpan > 1));
  };
  function ordena(tab, col, dir){
    const tb = tab.tBodies[0], rows = [...tb.rows];
    if (!dir){ rows.sort((a, b) => a.dataset.i0 - b.dataset.i0); tb.append(...rows); return; }
    const ts = rows.map(r => texto(r, col)), cheios = ts.filter(t => !vazio(t));
    const tipo = cheios.length && cheios.every(t => !isNaN(num(t))) ? 'num' : cheios.length && cheios.every(t => !isNaN(data(t))) ? 'data' : 'txt';
    const chave = t => tipo === 'num' ? num(t) : tipo === 'data' ? data(t) : t;
    const idx = rows.map((_, i) => i).sort((a, b) => {
      const va = vazio(ts[a]), vb = vazio(ts[b]); if (va || vb) return va === vb ? a - b : va ? 1 : -1;
      const c = tipo === 'txt' ? cmp.compare(ts[a], ts[b]) : chave(ts[a]) - chave(ts[b]); return c ? c * dir : a - b; });
    tb.append(...idx.map(i => rows[i]));
  }
  function marca(tab, st){
    [...tab.tHead.rows[0].cells].forEach((th, i) => { if (th.classList.contains('ord-auto')) th.setAttribute('aria-sort', st && st.col === i ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'); });
  }
  function liga(tab){
    tab.dataset.ordem = '1'; [...tab.tBodies[0].rows].forEach((r, i) => { r.dataset.i0 = i; });
    [...tab.tHead.rows[0].cells].forEach(th => { if (th.textContent.trim()){ th.classList.add('ord-auto'); th.tabIndex = 0; th.setAttribute('aria-sort', 'none'); } });
    const st = estados.get(chaveDe(tab));
    if (st){ ordena(tab, st.col, st.dir); marca(tab, st); }
  }
  function alterna(th){
    const tab = th.closest('table'), col = th.cellIndex, chave = chaveDe(tab), at = estados.get(chave);
    const dir = at && at.col === col ? (at.dir === 1 ? -1 : 0) : 1, st = dir ? { col, dir } : null;
    st ? estados.set(chave, st) : estados.delete(chave);
    ordena(tab, col, dir); marca(tab, st);
  }
  document.addEventListener('click', e => { const th = e.target.closest?.('th.ord-auto'); if (th && !e.target.closest('button,a,input,select')) alterna(th); });
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('th.ord-auto')){ e.preventDefault(); alterna(e.target); } });
  let tick = 0;
  const varre = () => { tick = 0; document.querySelectorAll('table.tabela:not([data-ordem])').forEach(t => { if (elegivel(t)) liga(t); }); };
  new MutationObserver(() => { if (!tick) tick = requestAnimationFrame(varre); }).observe(document.documentElement, { childList:true, subtree:true });
})();

/* A barra de ações (.barra-acoes) é transparente em repouso e vira vidro (.flutua) só quando está presa ao rodapé da
   tela, flutuando sobre o conteúdo. Um ponto logo depois dela marca onde ela ficaria: se ele está abaixo da tela, ela flutua. */
(function(){
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(es => es.forEach(e => {
    e.target.previousElementSibling?.classList.toggle('flutua', !e.isIntersecting && e.boundingClientRect.top > 0);
  }));
  let tick = 0;
  const varre = () => { tick = 0; document.querySelectorAll('.barra-acoes:not([data-obs])').forEach(b => {
    b.dataset.obs = '1'; const ponto = document.createElement('div'); ponto.className = 'barra-ponto'; ponto.setAttribute('aria-hidden', 'true');
    b.after(ponto); io.observe(ponto); }); };
  new MutationObserver(() => { if (!tick) tick = requestAnimationFrame(varre); }).observe(document.documentElement, { childList:true, subtree:true });
})();
const layoutFluxo = ({ passos = '', corpo = '', salvo = '', acoes = '' } = {}) =>
  `<div class="tpl-f">${passos}<div class="fluxo-corpo">${corpo}</div>
    <div class="barra-acoes">${salvo}<div class="dir">${acoes}</div></div></div>`;
/* E: a coluna de leitura */
const layoutLeitura = corpo => `<div class="tpl-e">${corpo}</div>`;
/* A: uma linha de ajuste (rótulo e dica à esquerda, controle à direita) */
const ajuste = ({ titulo, dica: d, controle }) =>
  `<div class="ajuste"><div><h3>${esc(titulo)}</h3>${d ? `<p>${d}</p>` : ''}</div><div class="controle">${controle}</div></div>`;
/* Os quatro estados, sempre os mesmos (PADROES §6) */
const estado = {
  carregando: forma => forma === 'lista'
    ? `<div class="skel-linhas aparece" aria-busy="true" aria-label="Carregando">${'<div class="skel skel-linha"></div>'.repeat(6)}</div>`
    : `<div class="carregando aparece" aria-busy="true"><span class="spin"></span> Carregando…</div>`,
  vazio: ({ texto, acao }) => `<div class="vazio"><p>${esc(texto)}</p>${acao || ''}</div>`,
  erro: ({ texto, acao }) => `<div class="aviso-box err estado-erro" role="alert"><span>${esc(texto)}</span>${acao || ''}</div>`
};

