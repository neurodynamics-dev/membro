/* ============================================================
   RELAÇÕES INSTITUCIONAIS: O MAPA · #/ri/conexoes
   A rede de contatos em pontos que se arrastam, ampliam e ligam. A cor é a
   função, a opacidade é a proximidade, o tamanho é o número de conexões.
   Os filtros esmaecem quem fica de fora: a nuvem continua inteira.

   Desce pela rota (mod-ri.js) e usa de lá: RI, riCarregar, riConexoesTopo,
   riRot, riCor, riBola, riQuando, riRelacaoModal, riInteracaoModal.
   ============================================================ */
const riOpac = p => [0, .3, .48, .66, .84, 1][p || 1];

async function riConexoesMapa(){
  RI.vista = 'mapa';
  const aqui = riEspera(riConexoesTopo());
  try { await riCarregar(true); } catch(e){ return aqui() && riFalhou(e); }
  if (!aqui()) return;
  $('#main').innerHTML = riConexoesTopo() + `<section class="n-superficie ri-mapa" aria-label="Mapa das conexões">
      <div class="ri-mapa-barra"><label class="n-busca"><span class="sr">Buscar</span>${UI.ic('buscar')}<input id="ri-q" type="search" placeholder="Nome, organização ou tema" autocomplete="off" value="${esc(RI.f.q)}"></label>
        <button type="button" class="btn ghost" id="ri-abre-f" aria-expanded="${RI.painel}" aria-controls="ri-filtros">${UI.ic('filtrar')} Filtros<span id="ri-nf"></span></button>
        <span class="n-ajuda" id="ri-total" aria-live="polite"></span></div>
      <div id="ri-filtros"${RI.painel ? '' : ' hidden'}></div>
      <div id="ri-vista"></div></section>`;
  $('#ri-q').addEventListener('input', e => { RI.f.q = e.target.value; riAplicar(); });
  $('#ri-abre-f').addEventListener('click', () => { RI.painel = !RI.painel; $('#ri-filtros').hidden = !RI.painel; $('#ri-abre-f').setAttribute('aria-expanded', RI.painel); });
  riDesenharFiltros(); riMapa();
}

function riDesenharFiltros(){
  const f = RI.f, d = RI.d, el = $('#ri-filtros'); if (!el) return;
  const tags = [...new Set(d.relacoes.flatMap(r => r.tags))].sort((a, b) => a.localeCompare(b, 'pt'));
  const sel = (id, rotulo, opcoes, valor) => UI.campo({ id, rotulo, opcoes, valor });
  el.innerHTML = `<fieldset class="ri-funcoes"><legend class="n-rot">Função</legend><div class="n-escolhas varias">${RI_FUNCOES.map(([k, l]) => {
      const n = d.contatos.filter(c => c.funcao === k).length;
      return n ? `<label class="n-escolha"><input type="checkbox" value="${k}" data-ri-fn${f.funcoes.includes(k) ? ' checked' : ''}><span class="ri-bola" style="background:${riCor(k)}"></span>${esc(l)} ${n}</label>` : ''; }).join('')}</div></fieldset>
    <div class="ri-filtros-grade">
      ${sel('ri-f-natureza', 'Natureza', [['', 'Todas'], ['pessoa', 'Pessoas'], ['organizacao', 'Organizações']], f.natureza)}
      ${sel('ri-f-org', 'Organização', [['', 'Todas'], ...riPorNome(d.contatos.filter(c => c.natureza === 'organizacao')).map(o => [o.id, o.nome])], f.org)}
      ${sel('ri-f-estagio', 'Estágio', [['', 'Todos'], ...RI_ESTAGIOS.map(([k, l]) => [k, l])], f.estagio)}
      ${sel('ri-f-prox', 'Proximidade mínima', [1, 2, 3, 4, 5].map(n => [n, RI_PROX[n]]), f.prox)}
      ${sel('ri-f-conex', 'Conexões', [[0, 'Qualquer número'], [1, '1 ou mais'], [2, '2 ou mais'], [3, '3 ou mais'], [5, '5 ou mais']], f.conex)}
      ${sel('ri-f-tag', 'Tipo de relação', [['', 'Todos'], ...tags.map(t => [t, t])], f.tag)}
      ${sel('ri-f-sinal', 'Sinal da relação', [['', 'Todos'], ['positiva', 'Positiva'], ['neutra', 'Neutra'], ['negativa', 'Negativa']], f.sinal)}
      ${sel('ri-f-resp', 'Responsável', [['', 'Todos'], ...d.equipe.map(m => [m.registro, m.nome])], f.resp)}
    </div>
    <div class="ri-filtros-pe"><label class="check"><input type="checkbox" id="ri-f-inativos"${f.inativos ? ' checked' : ''}> Mostrar inativos</label>
      <button type="button" class="btn ghost" id="ri-limpar">Limpar filtros</button></div>`;
  el.onchange = () => {
    f.natureza = $('#ri-f-natureza').value; f.org = $('#ri-f-org').value; f.estagio = $('#ri-f-estagio').value;
    f.prox = +$('#ri-f-prox').value; f.conex = +$('#ri-f-conex').value; f.tag = $('#ri-f-tag').value; f.sinal = $('#ri-f-sinal').value;
    f.resp = $('#ri-f-resp').value; f.inativos = $('#ri-f-inativos').checked;
    f.funcoes = [...el.querySelectorAll('[data-ri-fn]:checked')].map(x => x.value);
    riAplicar();
  };
  $('#ri-limpar').onclick = () => { const q = RI.f.q; RI.f = { ...riFiltroVazio(), q }; riDesenharFiltros(); riAplicar(); };
}

/* quem passa nos filtros (o mapa esmaece o resto em vez de esconder: a nuvem continua inteira) */
function riPassa(c){
  const f = RI.f;
  if (!f.inativos && !c.ativo) return false;
  if (f.natureza && c.natureza !== f.natureza) return false;
  if (f.org && String(c.organizacao_id) !== f.org && String(c.id) !== f.org) return false;
  if (f.estagio && c.estagio !== f.estagio) return false;
  if ((c.proximidade || 1) < f.prox) return false;
  if ((RI.grau.get(c.id) || 0) < f.conex) return false;
  if (f.resp && String(c.responsavel) !== f.resp) return false;
  if (f.funcoes.length && !f.funcoes.includes(c.funcao)) return false;
  if (f.tag || f.sinal){
    const ok = RI.d.relacoes.some(r => (r.a === c.id || r.b === c.id) && (!f.tag || r.tags.includes(f.tag)) && (!f.sinal || r.sinal === f.sinal));
    if (!ok) return false;
  }
  if (f.q){
    const q = norm(f.q);
    if (![c.nome, c.organizacao, c.cargo, c.cidade, ...(c.tags || [])].some(x => norm(x).includes(q))) return false;
  }
  return true;
}
const riRelPassa = r => (!RI.f.tag || r.tags.includes(RI.f.tag)) && (!RI.f.sinal || r.sinal === RI.f.sinal);
function riNumFiltros(){
  const f = RI.f;
  return [f.natureza, f.org, f.estagio, f.prox > 1, f.conex, f.tag, f.sinal, f.resp, f.inativos, f.funcoes.length].filter(Boolean).length;
}
function riAplicar(){ riTotal(); riMapaFiltrar(); }
function riTotal(){
  const n = riNumFiltros(), nf = $('#ri-nf'), t = $('#ri-total'); if (!nf) return;
  nf.textContent = n ? ` ${n}` : ''; t.innerHTML = `<b>${RI.d.contatos.filter(riPassa).length}</b> de ${riConta(RI.d.contatos.length, 'contato', 'contatos')}`;
}

/* ---------- a nuvem de pontos ---------- */
function riPosCarregar(){
  if (RI.pos) return;
  try { RI.pos = JSON.parse(localStorage.getItem('ri.pos') || '{}'); } catch(e){ RI.pos = {}; }
}
function riPosGuardar(){ try { localStorage.setItem('ri.pos', JSON.stringify(RI.pos)); } catch(e){} }
/* o arranjo: Fruchterman-Reingold, com os pontos já arranjados presos no lugar */
function riArranjar(todos){
  riPosCarregar();
  const cs = RI.d.contatos, n = cs.length; if (!n) return;
  const lado = Math.max(400, Math.sqrt(n) * 150), k = lado / Math.sqrt(n) * .9;
  const soltos = new Set(cs.filter(c => todos || !RI.pos[c.id]).map(c => c.id));
  cs.forEach(c => {
    if (!soltos.has(c.id)) return;
    const org = c.organizacao_id && RI.pos[c.organizacao_id];
    RI.pos[c.id] = org && !soltos.has(c.organizacao_id) ? { x:org.x + (Math.random() - .5) * 80, y:org.y + (Math.random() - .5) * 80 }
      : { x:(Math.random() - .5) * lado, y:(Math.random() - .5) * lado };
  });
  if (!soltos.size) return;
  const arestas = RI.d.relacoes.map(r => [r.a, r.b, .6 + r.forca / 5])
    .concat(cs.filter(c => c.organizacao_id && RI.porId.has(c.organizacao_id)).map(c => [c.id, c.organizacao_id, 1.4]));
  let t = lado / 8;
  for (let it = 0; it < 260; it++){
    const desl = new Map(cs.map(c => [c.id, { x:0, y:0 }]));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++){
      const a = RI.pos[cs[i].id], b = RI.pos[cs[j].id];
      let dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || .01;
      const f = k * k / d; dx /= d; dy /= d;
      desl.get(cs[i].id).x += dx * f; desl.get(cs[i].id).y += dy * f;
      desl.get(cs[j].id).x -= dx * f; desl.get(cs[j].id).y -= dy * f;
    }
    arestas.forEach(([u, v, w]) => {
      const a = RI.pos[u], b = RI.pos[v]; if (!a || !b) return;
      let dx = a.x - b.x, dy = a.y - b.y; const d = Math.hypot(dx, dy) || .01, f = d * d / k * w;
      dx /= d; dy /= d;
      desl.get(u).x -= dx * f; desl.get(u).y -= dy * f; desl.get(v).x += dx * f; desl.get(v).y += dy * f;
    });
    cs.forEach(c => {
      if (!soltos.has(c.id)) return;
      const p = RI.pos[c.id], dd = desl.get(c.id);
      dd.x -= p.x * .02 * k / 10; dd.y -= p.y * .02 * k / 10;      // um pouco de gravidade: a nuvem não se espalha
      const m = Math.hypot(dd.x, dd.y) || .01;
      p.x += dd.x / m * Math.min(m, t); p.y += dd.y / m * Math.min(m, t);
    });
    t *= .975;
  }
  cs.forEach(c => { const p = RI.pos[c.id]; p.x = Math.round(p.x); p.y = Math.round(p.y); });
  riPosGuardar();
}
const riRaio = c => (c.natureza === 'organizacao' ? 13 : 8) + Math.min(14, Math.sqrt(RI.grau.get(c.id) || 0) * 3);

function riMapa(){
  riArranjar(false); riTotal();
  $('#ri-vista').innerHTML = `
    <div class="ri-tela" id="ri-tela" tabindex="0" role="group" aria-label="Mapa de contatos. Arraste o fundo para mover e use a roda ou as teclas mais e menos para ampliar.">
      <svg class="ri-svg" id="ri-svg"><g id="ri-mundo"><g class="ri-arestas" id="ri-arestas"></g><line id="ri-fio" class="ri-fio" hidden></line><g class="ri-nos" id="ri-nos"></g></g></svg>
      <div class="okr-ferr ri-ferr-topo" role="group" aria-label="Ferramentas do mapa">
        <button type="button" class="btn mini" id="ri-ligar" aria-pressed="${RI.ligar}" data-dica="Arraste de um ponto a outro para criar a relação. Com Shift, sem este botão.">${UI.ic('ligar')} Ligar pontos</button>
        <button type="button" class="btn mini" id="ri-rearranjar" data-dica="Distribui de novo todos os pontos">Reorganizar</button>
      </div>
      <div class="okr-ferr okr-ferr-zoom" role="group" aria-label="Zoom">
        ${ibtn('menos_zoom', 'Menos zoom', 'riZoom(1/1.2)', 'sm')}
        <button type="button" class="okr-pct" id="ri-pct" aria-label="Tamanho real" onclick="riZoom(null)">100%</button>
        ${ibtn('mais_zoom', 'Mais zoom', 'riZoom(1.2)', 'sm')}
        ${ibtn('enquadrar', 'Enquadrar tudo', 'riEnquadrar(true)', 'sm')}
      </div>
      <div class="ri-legenda" aria-hidden="true">
        <span><svg width="12" height="12"><circle cx="6" cy="6" r="5"/></svg> Pessoa</span>
        <span><svg width="12" height="12"><rect x="1" y="1" width="10" height="10" rx="2.5"/></svg> Organização</span>
        <span><i class="l pos"></i> Positiva</span><span><i class="l neg"></i> Negativa</span>
        <span>Mais opaco, mais próximo</span><span>Maior, mais conexões</span>
      </div>
      <div class="ri-pop" id="ri-pop" role="group" aria-label="Contato" hidden></div>
      ${RI.d.contatos.length ? '' : '<div class="ri-tela-vazia">Nenhum contato registrado.</div>'}
    </div>`;
  riDesenharMapa();
  if (RI.vistaMapa) riAplicarVista(); else riEnquadrar(false);
  riLigarMapa();
  $('#ri-ligar').addEventListener('click', e => { RI.ligar = !RI.ligar; e.currentTarget.setAttribute('aria-pressed', RI.ligar); $('#ri-tela').classList.toggle('ligando', RI.ligar); });
  $('#ri-rearranjar').addEventListener('click', () => { riArranjar(true); riDesenharMapa(); riEnquadrar(true); });
}
function riDesenharMapa(){
  const P = RI.pos, d = RI.d;
  const orgLinks = d.contatos.filter(c => c.organizacao_id && P[c.organizacao_id]).map(c => {
    const a = P[c.id], b = P[c.organizacao_id];
    return `<line class="ri-a-org" data-de="${c.id}" data-para="${c.organizacao_id}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`; }).join('');
  const rels = d.relacoes.map(r => {
    const a = P[r.a], b = P[r.b]; if (!a || !b) return '';
    const nome = x => RI.porId.get(x)?.nome || '';
    return `<g class="ri-a ${r.sinal}" data-rel="${r.id}" data-de="${r.a}" data-para="${r.b}" tabindex="0" role="button"
        aria-label="Relação ${r.sinal} entre ${esc(nome(r.a))} e ${esc(nome(r.b))}${r.tags.length ? ': ' + esc(r.tags.join(', ')) : ''}">
      <line class="toque" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>
      <line class="traco" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" style="stroke-width:${.8 + r.forca * .55}"/></g>`; }).join('');
  $('#ri-arestas').innerHTML = orgLinks + rels;
  $('#ri-nos').innerHTML = d.contatos.map(c => {
    const p = P[c.id], r = riRaio(c), cor = riCor(c.funcao), op = riOpac(c.proximidade);
    const forma = c.natureza === 'organizacao'
      ? `<rect x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" rx="${r * .3}" style="fill:${cor};fill-opacity:${op};stroke:${cor}"/>`
      : `<circle r="${r}" style="fill:${cor};fill-opacity:${op};stroke:${cor}"/>`;
    return `<g class="ri-no${c.ativo ? '' : ' inativo'}" data-id="${c.id}" transform="translate(${p.x},${p.y})" tabindex="0" role="button"
        aria-label="${esc(c.nome)}, ${esc(riRot(RI_FUNCOES, c.funcao))}, proximidade ${c.proximidade}">${forma}
      <text y="${r}" dy="1.15em">${esc(c.nome.length > 26 ? c.nome.slice(0, 25) + '…' : c.nome)}</text></g>`; }).join('');
  riMapaFiltrar();
}
function riMapaFiltrar(){
  const svg = $('#ri-svg'); if (!svg) return;
  const passa = new Set(RI.d.contatos.filter(riPassa).map(c => c.id)), filtrando = riNumFiltros() || RI.f.q;
  svg.querySelectorAll('.ri-no').forEach(g => g.classList.toggle('fora', !passa.has(+g.dataset.id)));
  svg.querySelectorAll('.ri-a').forEach(g => {
    const r = RI.d.relacoes.find(x => x.id === +g.dataset.rel);
    g.classList.toggle('fora', !(passa.has(+g.dataset.de) && passa.has(+g.dataset.para) && (!filtrando || riRelPassa(r))));
  });
  svg.querySelectorAll('.ri-a-org').forEach(l => l.classList.toggle('fora', !(passa.has(+l.dataset.de) && passa.has(+l.dataset.para))));
}

function riAplicarVista(){
  const v = RI.vistaMapa, m = $('#ri-mundo'); if (!m || !v) return;
  m.setAttribute('transform', `translate(${v.x},${v.y}) scale(${v.k})`);
  m.style.setProperty('--k', v.k);      // os nomes mantêm o tamanho na tela, com qualquer zoom
  const pc = $('#ri-pct'); if (pc) pc.textContent = Math.round(v.k * 100) + '%';
  $('#ri-tela')?.classList.toggle('longe', v.k < .55);      // longe, os nomes somem (menos os em foco)
}
function riZoom(f, cx, cy){
  const t = $('#ri-tela'); if (!t || !RI.vistaMapa) return;
  const r = t.getBoundingClientRect(), v = RI.vistaMapa;
  const k = f == null ? 1 : Math.min(3, Math.max(.12, v.k * f));
  const px = cx ?? r.width / 2, py = cy ?? r.height / 2;
  v.x = px - (px - v.x) * (k / v.k); v.y = py - (py - v.y) * (k / v.k); v.k = k;
  riAplicarVista();
}
function riEnquadrar(){
  const t = $('#ri-tela'); if (!t) return;
  const r = t.getBoundingClientRect(), ps = RI.d.contatos.map(c => RI.pos[c.id]).filter(Boolean);
  if (!ps.length){ RI.vistaMapa = { x:r.width / 2, y:r.height / 2, k:1 }; return riAplicarVista(); }
  const minX = Math.min(...ps.map(p => p.x)) - 40, maxX = Math.max(...ps.map(p => p.x)) + 40;
  const minY = Math.min(...ps.map(p => p.y)) - 40, maxY = Math.max(...ps.map(p => p.y)) + 50;
  const k = Math.min(1.4, Math.max(.12, Math.min((r.width - 40) / (maxX - minX), (r.height - 110) / (maxY - minY))));
  RI.vistaMapa = { k, x:r.width / 2 - (minX + maxX) / 2 * k, y:(r.height + 30) / 2 - (minY + maxY) / 2 * k };
  riAplicarVista();
}
const riMundoXY = (t, e) => { const r = t.getBoundingClientRect(), v = RI.vistaMapa; return { x:(e.clientX - r.left - v.x) / v.k, y:(e.clientY - r.top - v.y) / v.k }; };
function riLigarMapa(){
  const t = $('#ri-tela'); if (!t) return;
  const toques = new Map(); let acao = null, pinca = null;
  t.addEventListener('pointerdown', e => {
    if (e.target.closest('button, input, a, select, .okr-ferr, .ri-pop')) return;
    t.setPointerCapture(e.pointerId);
    toques.set(e.pointerId, { x:e.clientX, y:e.clientY });
    if (toques.size === 2){ const [a, b] = [...toques.values()]; pinca = { d:Math.hypot(a.x - b.x, a.y - b.y), k:RI.vistaMapa.k }; acao = null; return; }
    const no = e.target.closest('.ri-no'), ar = e.target.closest('.ri-a');
    if (no){
      const id = +no.dataset.id;
      acao = (RI.ligar || e.shiftKey) ? { tipo:'ligar', id } : { tipo:'mover', id, x0:e.clientX, y0:e.clientY, el:no, moveu:false };
      if (acao.tipo === 'ligar'){ const p = RI.pos[id], fio = $('#ri-fio'); fio.removeAttribute('hidden');
        ['x1', 'x2'].forEach(a => fio.setAttribute(a, p.x)); ['y1', 'y2'].forEach(a => fio.setAttribute(a, p.y)); }
    } else if (ar) acao = { tipo:'aresta', id:+ar.dataset.rel, x0:e.clientX, y0:e.clientY };
    else { acao = { tipo:'pan', x:e.clientX, y:e.clientY, vx:RI.vistaMapa.x, vy:RI.vistaMapa.y, x0:e.clientX, y0:e.clientY }; t.classList.add('arrastando'); }
  });
  t.addEventListener('pointermove', e => {
    if (!toques.has(e.pointerId)) return;
    toques.set(e.pointerId, { x:e.clientX, y:e.clientY });
    if (pinca && toques.size === 2){
      const [a, b] = [...toques.values()], r = t.getBoundingClientRect();
      return riZoom((pinca.k * Math.hypot(a.x - b.x, a.y - b.y) / pinca.d) / RI.vistaMapa.k, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
    }
    if (!acao) return;
    if (acao.tipo === 'pan'){ RI.vistaMapa.x = acao.vx + e.clientX - acao.x; RI.vistaMapa.y = acao.vy + e.clientY - acao.y; riAplicarVista(); }
    else if (acao.tipo === 'ligar'){ const p = riMundoXY(t, e), fio = $('#ri-fio'); fio.setAttribute('x2', p.x); fio.setAttribute('y2', p.y); }
    else if (acao.tipo === 'mover'){
      if (!acao.moveu && Math.hypot(e.clientX - acao.x0, e.clientY - acao.y0) < 5) return;
      acao.moveu = true; riFecharPop();
      const p = riMundoXY(t, e); RI.pos[acao.id] = { x:Math.round(p.x), y:Math.round(p.y) };
      acao.el.setAttribute('transform', `translate(${RI.pos[acao.id].x},${RI.pos[acao.id].y})`);
      riMoverArestas(acao.id);
    }
  });
  const soltar = e => {
    toques.delete(e.pointerId); if (toques.size < 2) pinca = null;
    if (toques.size) return;
    t.classList.remove('arrastando');
    const a = acao; acao = null; if (!a) return;
    if (a.tipo === 'ligar'){
      $('#ri-fio').setAttribute('hidden', '');
      const alvo = document.elementFromPoint(e.clientX, e.clientY)?.closest('.ri-no');
      if (alvo && +alvo.dataset.id !== a.id) riRelacaoModal(a.id, +alvo.dataset.id);
    } else if (a.tipo === 'mover'){ if (a.moveu) riPosGuardar(); else riAbrirPop(a.id); }
    else if (a.tipo === 'aresta'){ if (Math.hypot(e.clientX - a.x0, e.clientY - a.y0) < 5) riRelacaoModal(null, null, a.id); }
    else if (a.tipo === 'pan' && Math.hypot(e.clientX - a.x0, e.clientY - a.y0) < 5) riFecharPop();
  };
  t.addEventListener('pointerup', soltar); t.addEventListener('pointercancel', soltar);
  t.addEventListener('wheel', e => {
    if (e.target.closest('.okr-ferr, .ri-pop')) return;
    e.preventDefault(); riFecharPop();
    const r = t.getBoundingClientRect(), passo = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    const dx = e.deltaX * passo, dy = e.deltaY * passo;
    if (e.shiftKey || (!e.ctrlKey && !e.metaKey && Math.abs(dx) > Math.abs(dy))){ RI.vistaMapa.x -= dx || dy; RI.vistaMapa.y -= dx ? dy : 0; return riAplicarVista(); }
    const pin = (e.ctrlKey || e.metaKey) && Math.abs(dy) < 40;
    riZoom(Math.exp(-Math.max(-240, Math.min(240, dy)) * (pin ? .012 : .0022)), e.clientX - r.left, e.clientY - r.top);
  }, { passive:false });
  t.addEventListener('keydown', e => {
    const no = e.target.closest?.('.ri-no'), ar = e.target.closest?.('.ri-a');
    if ((e.key === 'Enter' || e.key === ' ') && no){ e.preventDefault(); return riAbrirPop(+no.dataset.id); }
    if ((e.key === 'Enter' || e.key === ' ') && ar){ e.preventDefault(); return riRelacaoModal(null, null, +ar.dataset.rel); }
    if (e.key === 'Escape') return riFecharPop(true);
    if (e.target.closest('input, select')) return;
    if (e.key === '+' || e.key === '='){ e.preventDefault(); riZoom(1.2); }
    else if (e.key === '-'){ e.preventDefault(); riZoom(1 / 1.2); }
    else if (e.key === '0'){ e.preventDefault(); riEnquadrar(); }
  });
}
function riMoverArestas(id){
  const p = RI.pos[id];
  document.querySelectorAll(`#ri-arestas [data-de="${id}"], #ri-arestas [data-para="${id}"]`).forEach(g => {
    const ponta = +g.dataset.de === id ? '1' : '2';
    (g.tagName === 'line' ? [g] : g.querySelectorAll('line')).forEach(l => { l.setAttribute('x' + ponta, p.x); l.setAttribute('y' + ponta, p.y); });
  });
}
/* o cartão de um ponto: o próximo passo e o caminho para a ficha */
function riAbrirPop(id){
  const c = RI.porId.get(id), pop = $('#ri-pop'), t = $('#ri-tela'); if (!c || !pop) return;
  const v = RI.vistaMapa, p = RI.pos[id], r = t.getBoundingClientRect();
  pop.innerHTML = `
    <div class="ri-pop-cab">${riBola(c)}<div><b>${esc(c.nome)}</b><small>${esc([c.cargo, c.organizacao].filter(Boolean).join(', ') || (c.natureza === 'organizacao' ? 'Organização' : 'Pessoa'))}</small></div>
      <button type="button" class="n-bic ri-pop-x" aria-label="Fechar" onclick="riFecharPop(true)">${UI.ic('fechar')}</button></div>
    ${c.proximo_passo ? `<p class="ri-pop-passo">${esc(c.proximo_passo)} ${riQuando(c.proximo_em)}</p>` : ''}
    ${c.resumo ? `<p class="n-ajuda">${esc(c.resumo)}</p>` : ''}
    ${UI.pares([['Função', esc(riRot(RI_FUNCOES, c.funcao))], ['Estágio', esc(riRot(RI_ESTAGIOS, c.estagio))], ['Proximidade', UI.medida(c.proximidade, 5, RI_PROX[c.proximidade])], ['Conexões', String(RI.grau.get(id) || 0)],
      ['Última conversa', c.ultima_interacao ? esc(UI.quando(c.ultima_interacao)) : '']])}
    <div class="n-acoes"><button type="button" class="btn ghost mini" onclick="riInteracaoModal([${id}])">Registrar interação</button><a class="btn solid mini" href="#/ri/${id}">Abrir ficha</a></div>`;
  pop.hidden = false; RI.pop = id;
  const sx = v.x + p.x * v.k, sy = v.y + p.y * v.k, w = Math.min(330, r.width - 24);
  pop.style.width = w + 'px';
  pop.style.left = Math.max(12, Math.min(r.width - w - 12, sx + 18)) + 'px';
  pop.style.top = Math.max(12, Math.min(r.height - pop.offsetHeight - 12, sy - 30)) + 'px';
  $('#ri-svg').querySelectorAll('.ri-no.sel').forEach(g => g.classList.remove('sel'));
  $(`#ri-nos [data-id="${id}"]`)?.classList.add('sel');
  pop.querySelector('.ri-pop-x').focus({ preventScroll:true });
}
/* fecha; com o teclado, o foco volta para o ponto */
function riFecharPop(volta){ const p = $('#ri-pop'); if (!p || p.hidden) return; p.hidden = true; $('#ri-svg')?.querySelectorAll('.ri-no.sel').forEach(g => g.classList.remove('sel')); if (volta === true) $(`#ri-nos [data-id="${RI.pop}"]`)?.focus({ preventScroll:true }); }
