/* ---------------- dica ----------------
   A instrução que precisa existir mora num ícone de informação, não no
   corpo da tela. O texto abre num balão só (#dica-pop), posicionado
   pela casca para nunca sair da janela. */
function dica(texto, rotulo){
  return `<button type="button" class="dica" aria-label="${esc(rotulo || 'Informação')}"
    data-dica="${esc(texto)}">${ic('info')}</button>`;
}
const _dica = { alvo:null, fixo:false };
function mostrarDica(bt, fixo){
  let pop = document.getElementById('dica-pop');
  if (!pop){ pop = document.createElement('div'); pop.id = 'dica-pop'; pop.setAttribute('role', 'tooltip'); document.body.appendChild(pop); }
  pop.textContent = bt.dataset.dica || '';
  pop.hidden = false; _dica.alvo = bt; _dica.fixo = !!fixo;
  bt.setAttribute('aria-describedby', 'dica-pop');
  const r = bt.getBoundingClientRect(), w = Math.min(300, innerWidth - 32);
  pop.style.maxWidth = w + 'px';
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let x = r.left + r.width / 2 - pw / 2; x = Math.max(16, Math.min(x, innerWidth - pw - 16));
  let y = r.bottom + 8; if (y + ph > innerHeight - 12) y = Math.max(12, r.top - ph - 8);
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
}
function esconderDica(){
  const pop = document.getElementById('dica-pop'); if (pop) pop.hidden = true;
  if (_dica.alvo) _dica.alvo.removeAttribute('aria-describedby');
  _dica.alvo = null; _dica.fixo = false;
}
document.addEventListener('mouseover', e => { const b = e.target.closest?.('.dica'); if (b && !_dica.fixo) mostrarDica(b); });
document.addEventListener('mouseout',  e => { const b = e.target.closest?.('.dica'); if (b && !_dica.fixo && !b.contains(e.relatedTarget)) esconderDica(); });
document.addEventListener('focusin',   e => { const b = e.target.closest?.('.dica'); if (b) mostrarDica(b); });
document.addEventListener('focusout',  e => { if (e.target.closest?.('.dica')) esconderDica(); });
document.addEventListener('click', e => {
  const b = e.target.closest?.('.dica');
  if (b){ e.preventDefault(); e.stopPropagation(); (_dica.alvo === b && _dica.fixo) ? esconderDica() : mostrarDica(b, true); return; }
  if (_dica.fixo) esconderDica();
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && _dica.alvo) esconderDica(); });

/* ---------------- Markdown (2.17.0) ----------------
   O texto de trabalho (a descrição e os comentários de um cartão, um
   relato de bug, as notas de versão) se escreve em Markdown e se lê
   desenhado. Seguro por construção: tudo é escapado, e só vira marcação
   o que está aqui. Os treinamentos têm o leitor deles (treMd, em
   mod-treinamentos), porque o formato de lá tem dono próprio, com vídeo e
   caixas de dica; este é o do dia a dia:
     títulos (#, ##, ###) · parágrafos, em que a quebra de linha vale ·
     **negrito** · *itálico* · ~~riscado~~ · `código` e blocos ``` ·
     listas (-, 1.), aninhadas, e de tarefas (- [ ], - [x]) · > citação ·
     --- · tabelas · links (https, mailto e as telas do portal, #/…) e o
     endereço solto · os códigos do SOMA viram link (ORT-14, NRO-PES-007,
     NRO-TRE-003, POST-14, EXT-14, BUG-12, TRB-5) · @Nome vira a menção, com
     op.mencoes = [{ registro, nome }] */
const MD_ITEM = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const MD_SEP  = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const MD_COD  = /\b(NRO-[A-Z]{3}-\d{3}(?:-\d+)?|POST-\d+|EXT-\d+|(?:BUG|SUG)-\d+|[A-Z][A-Z0-9]{1,5}-\d+)\b/g;
const mdIndent = l => l.match(/^\s*/)[0].replace(/\t/g, '    ').length;
const mdInicioDeBloco = l => /^\s*(```|~~~)/.test(l) || /^\s{0,3}#{1,6}\s/.test(l) || /^\s{0,3}>/.test(l)
  || MD_ITEM.test(l) || /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l);
/* o nome curto de quem se menciona: o primeiro e o último */
const rotuloMencao = m => { const ps = String(m?.nome || '').split(/\s+/).filter(Boolean);
  return ps.length > 1 ? ps[0] + ' ' + ps[ps.length - 1] : (ps[0] || ''); };
const mdHref = u => { u = String(u || '').trim();
  return /^#\/[\w\-/.%]*$/.test(u) || /^https?:\/\/[^\s<>"]+$/i.test(u) || /^mailto:[^\s<>"]+$/i.test(u) ? u : null; };
const mdEnfase = t => t
  .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
  .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
  .replace(/(^|[^*\w])\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/g, '$1<em>$2</em>')
  .replace(/(^|[^_\w])_(?=[^\s_])([^_]*?[^\s_])_(?![\w_])/g, '$1<em>$2</em>')
  .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
function mdLink(texto, url){
  const h = mdHref(url);
  /* link que o portal não abre (javascript:, data:…) fica como texto */
  if (!h) return esc(texto) + (url && url !== texto ? ` (${esc(url)})` : '');
  const fora = !h.startsWith('#/');
  return `<a href="${esc(h)}"${fora ? ' target="_blank" rel="noopener"' : ''}>${mdEnfase(esc(texto))}</a>`;
}
/* os códigos que o SOMA dá às coisas (PADROES § 5), como link. Os de
   quadro (ORT-14) só com prefixo que existe: COVID-19 continua texto. */
function mdCodigo(x){
  const a = (href, t) => `<a class="md-cod" href="${href}">${t || x}</a>`;
  let m;
  if ((m = x.match(/^NRO-TRE-(\d{3,})$/))) return a('#/treinamentos/' + x);
  if (/^NRO-/.test(x)) return a('#/arquivos/' + x);
  if (/^POST-/.test(x)) return a('#/studio/' + x);
  if (/^EXT-/.test(x)) return a('#/servicos/eventos/' + x);
  if ((m = x.match(/^(?:BUG|SUG)-(\d+)$/))) return a('#/versoes/comentarios/' + m[1]);
  if (/^TRB-\d+$/.test(x)) return a('#/projetos/' + x);
  const pf = x.split('-')[0];
  return (state.grupos || []).some(g => g.prefixo === pf) ? a('#/atividades/card/' + x) : x;
}
function mdMencoes(t, mencoes){
  const lista = (mencoes || []).filter(m => m?.nome);
  if (!lista.length) return t;
  const eu = state.perfil?.registro;
  const alvos = lista.flatMap(m => [...new Set([m.nome, rotuloMencao(m)])].map(r => ({ r: esc(r), m })))
    .sort((a, b) => b.r.length - a.r.length);
  const rx = new RegExp('@(' + alvos.map(a => a.r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\p{L}\\p{N}])', 'gu');
  return t.replace(rx, (x, nome) => {
    const m = alvos.find(y => y.r === nome).m;
    return `<a class="mencao${m.registro === eu ? ' eu' : ''}" href="#/pessoas/${m.registro}">@${nome}</a>`;
  });
}
function mdInline(s, op){
  const ph = [], guarda = h => { ph.push(h); return `\u0000${ph.length - 1}\u0000`; };
  let t = String(s || '');
  t = t.replace(/``\s?(.+?)\s?``|`([^`]+)`/g, (_, d, c) => guarda(`<code>${esc(d ?? c)}</code>`));
  t = t.replace(/\[([^\]]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (_, tx, url) => guarda(mdLink(tx, url)));
  t = t.replace(/<(https?:\/\/[^>\s]+)>/g, (_, u) => guarda(mdLink(u, u)));
  t = t.replace(/(^|[\s(])(https?:\/\/[^\s<)]*[^\s<).,;:!?'"])/g, (_, pre, u) => pre + guarda(mdLink(u, u)));
  t = mdMencoes(mdEnfase(esc(t)), op?.mencoes);
  t = t.replace(MD_COD, mdCodigo);
  return t.replace(/\u0000(\d+)\u0000/g, (_, n) => ph[+n]);
}
function md(src, op){
  const L = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;
  while (i < L.length){
    const l = L[i];
    let m;
    if (!l.trim()){ i++; continue; }
    if ((m = l.match(/^\s*(```+|~~~+)\s*([\w-]*)\s*$/))){
      const cerca = m[1], corpo = [];
      const fecha = x => { const f = x.trim().match(/^(`{3,}|~{3,})\s*$/); return f && f[1][0] === cerca[0] && f[1].length >= cerca.length; };
      i++;
      while (i < L.length && !fecha(L[i])){ corpo.push(L[i]); i++; }
      i++;
      out.push(`<pre><code>${esc(corpo.join('\n'))}</code></pre>`);
      continue;
    }
    if ((m = l.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/))){
      const n = Math.min(5, m[1].length + 2);   /* # vira h3: o h1 e o h2 são da tela */
      out.push(`<h${n}>${mdInline(m[2], op)}</h${n}>`); i++; continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l)){ out.push('<hr>'); i++; continue; }
    if (/^\s{0,3}>/.test(l)){
      const q = [];
      while (i < L.length && /^\s{0,3}>/.test(L[i])){ q.push(L[i].replace(/^\s{0,3}>\s?/, '')); i++; }
      out.push(`<blockquote>${md(q.join('\n'), op)}</blockquote>`);
      continue;
    }
    if (l.includes('|') && L[i + 1] != null && MD_SEP.test(L[i + 1])){
      const cel = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
      const cab = cel(l), alin = cel(L[i + 1]).map(c => /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : '');
      i += 2;
      const linhas = [];
      while (i < L.length && L[i].includes('|') && L[i].trim()){ linhas.push(cel(L[i])); i++; }
      const td = (tag, c, k) => `<${tag}${alin[k] ? ` style="text-align:${alin[k]}"` : ''}>${mdInline(c, op)}</${tag}>`;
      out.push(`<div class="md-tabela"><table><thead><tr>${cab.map((c, k) => td('th', c, k)).join('')}</tr></thead>
        <tbody>${linhas.map(r => `<tr>${cab.map((_, k) => td('td', r[k] || '', k)).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (MD_ITEM.test(l)){ const r = mdLista(L, i, op); out.push(r.html); i = r.fim; continue; }
    const p = [];
    while (i < L.length && L[i].trim() && (!p.length || !mdInicioDeBloco(L[i]))){ p.push(L[i]); i++; }
    out.push(`<p>${p.map(x => mdInline(x.trim(), op)).join('<br>')}</p>`);
  }
  return out.join('\n');
}
function mdLista(L, i, op){
  const m0 = L[i].match(MD_ITEM), ind0 = mdIndent(m0[1]), ord = /\d/.test(m0[2]);
  const desloc = ind0 + m0[2].length + 1;
  const itens = [];
  let atual = null;
  while (i < L.length){
    const l = L[i], m = l.match(MD_ITEM);
    if (m && mdIndent(m[1]) === ind0 && /\d/.test(m[2]) === ord){ atual = [m[3]]; itens.push(atual); i++; continue; }
    if (!l.trim()){
      const prox = L[i + 1], mp = prox != null ? prox.match(MD_ITEM) : null;
      if (prox != null && prox.trim() && (mdIndent(prox) > ind0 || (mp && mdIndent(mp[1]) === ind0 && /\d/.test(mp[2]) === ord))){
        atual.push(''); i++; continue;
      }
      break;
    }
    if (mdIndent(l) > ind0){ atual.push(l.replace(/\t/g, '    ').slice(Math.min(mdIndent(l), desloc))); i++; continue; }
    if (!mdInicioDeBloco(l) && atual[atual.length - 1].trim()){ atual.push(l.trim()); i++; continue; }
    break;
  }
  const lis = itens.map(it => {
    let cls = '';
    const t0 = it[0].match(/^\[( |x|X)\]\s+(.*)$/);
    if (t0){ cls = t0[1] === ' ' ? 'tarefa' : 'tarefa feita'; it[0] = t0[2]; }
    let h = md(it.join('\n'), op);
    const soUm = h.match(/^<p>([\s\S]*?)<\/p>/);
    if (soUm && !it.some(x => !x.trim())) h = soUm[1] + h.slice(soUm[0].length);
    return `<li${cls ? ` class="${cls}"` : ''}>${h}</li>`;
  }).join('');
  const inicio = ord ? parseInt(m0[2], 10) : 1;
  return { html: ord ? `<ol${inicio !== 1 ? ` start="${inicio}"` : ''}>${lis}</ol>` : `<ul>${lis}</ul>`, fim:i };
}
/* A barra de um campo de Markdown: negrito, itálico, lista, tarefa,
   link e código, sobre a seleção do textarea. */
function mdBarra(idCampo){
  const b = (rot, titulo, antes, depois, linha) => `<button type="button" class="md-bt" title="${titulo}" aria-label="${titulo}"
    onmousedown="event.preventDefault()" onclick="mdAplicar('${idCampo}','${antes}','${depois}',${linha ? 'true' : 'false'})">${rot}</button>`;
  return `<div class="md-barra" role="toolbar" aria-label="Formatação">
    ${b('<b>B</b>', 'Negrito', '**', '**')}${b('<i>I</i>', 'Itálico', '*', '*')}${b('<s>S</s>', 'Riscado', '~~', '~~')}
    ${b(ic('texto'), 'Lista', '- ', '', true)}${b(ic('checklist'), 'Tarefa', '- [ ] ', '', true)}
    ${b(ic('link'), 'Link', '[', '](https://)')}${b('&lt;/&gt;', 'Código', '`', '`')}
    <span class="md-dica">Markdown</span></div>`;
}
function mdAplicar(id, antes, depois, linha){
  const ta = document.getElementById(id); if (!ta) return;
  const { selectionStart:a, selectionEnd:b, value:v } = ta;
  if (linha){
    /* no começo de cada linha selecionada */
    const ini = v.lastIndexOf('\n', a - 1) + 1;
    const bloco = v.slice(ini, b).split('\n').map(x => antes + x).join('\n');
    ta.value = v.slice(0, ini) + bloco + v.slice(b);
    ta.setSelectionRange(ini + bloco.length, ini + bloco.length);
  } else {
    const sel = v.slice(a, b);
    ta.value = v.slice(0, a) + antes + sel + depois + v.slice(b);
    const fim = sel ? a + antes.length + sel.length + depois.length : a + antes.length;
    ta.setSelectionRange(sel ? fim : a + antes.length, sel ? fim : a + antes.length);
  }
  ta.focus(); ta.dispatchEvent(new Event('input', { bubbles:true }));
}


/* As categorias do catálogo de acessos: a ficha e o catálogo usam as duas. */
