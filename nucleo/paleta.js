/* ============================================================
   PALETA DE BUSCA
   ============================================================ */
let plSel = 0, plItens = [];

function abrirPaleta(){
  if (state.restrito) return;
  $('#paleta').hidden = false;
  const q = $('#pl-q'); q.value = ''; q.focus();
  buscarNaPaleta();
}
function fecharPaleta(){ $('#paleta').hidden = true; }
$('#paleta').addEventListener('click', e => { if (e.target.id === 'paleta') fecharPaleta(); });

function buscarNaPaleta(){
  const termo = $('#pl-q').value.trim();
  const grupos = [];
  /* Ações primeiro, sempre: quem digita "novo" quer criar, não ler. */
  const acoes = filtrarSimples(acoesDaCasca(), termo, 6);
  if (acoes.length) grupos.push({ rotulo:'Ir para', itens:acoes });
  for (const f of FONTES_BUSCA){
    if (!termo) continue;
    let itens = [];
    try { itens = f.buscar(termo) || []; }
    catch(e){ console.error('busca em ' + f.fonte, e); }
    if (itens.length) grupos.push({ rotulo:f.rotulo || f.fonte, itens:itens.slice(0,8) });
  }
  plItens = grupos.flatMap(g => g.itens);
  plSel = 0;
  const el = $('#pl-res');
  if (!plItens.length){
    el.innerHTML = `<div class="pl-vazio">${termo
      ? 'Nada encontrado para <b>' + esc(termo) + '</b>.'
      : 'Digite para buscar telas, pessoas, atividades e compromissos.'}</div>`;
    return;
  }
  let i = 0;
  el.innerHTML = grupos.map(g => `<div class="pl-grp">${esc(g.rotulo)}</div>` + g.itens.map(it => {
    const ix = i++;
    return `<button class="pl-item${ix===0?' sel':''}" data-ix="${ix}" onclick="abrirDaPaleta(${ix})">
      ${it.codigo ? `<span class="cod">${esc(it.codigo)}</span>` : ''}
      <span class="tx"><span class="tt">${esc(it.titulo)}</span>
      ${it.sub ? `<span class="sb">${esc(it.sub)}</span>` : ''}</span></button>`;
  }).join('')).join('');
}
/* Busca simples por prefixo de palavra — o suficiente para uma lista curta. */
function filtrarSimples(lista, termo, max){
  if (!termo) return lista.slice(0, max);
  const q = norm(termo);
  return lista
    .map(x => ({ x, p: pontuar(norm([x.codigo, x.titulo, x.sub].filter(Boolean).join(' ')), q) }))
    .filter(r => r.p > 0)
    .sort((a,b) => b.p - a.p)
    .slice(0, max).map(r => r.x);
}
function pontuar(alvo, q){
  if (alvo.startsWith(q)) return 100;
  if (alvo.includes(' ' + q)) return 60;   // começo de palavra
  if (alvo.includes(q)) return 30;
  return 0;
}
function marcarPaleta(){
  document.querySelectorAll('.pl-item').forEach(b =>
    b.classList.toggle('sel', +b.dataset.ix === plSel));
  document.querySelector('.pl-item.sel')?.scrollIntoView({ block:'nearest' });
}
function teclaPaleta(e){
  if (e.key === 'ArrowDown'){ e.preventDefault(); plSel = Math.min(plSel+1, plItens.length-1); marcarPaleta(); }
  else if (e.key === 'ArrowUp'){ e.preventDefault(); plSel = Math.max(plSel-1, 0); marcarPaleta(); }
  else if (e.key === 'Enter'){ e.preventDefault(); abrirDaPaleta(plSel); }
  else if (e.key === 'Escape'){ e.preventDefault(); fecharPaleta(); }
}
function abrirDaPaleta(ix){
  const it = plItens[ix]; if (!it) return;
  fecharPaleta();
  if (it.acao) it.acao(); else if (it.href) location.hash = it.href.replace(/^#/,'');
}

/* As fontes da própria casca. */
registrarBusca({
  fonte:'pessoas', rotulo:'Pessoas',
  buscar: (t) => filtrarSimples((state.membros||[]).map(m => ({
    titulo: m.nome,
    sub: [m.cargo, m.departamento, (m.grupos||[]).join(', ')].filter(Boolean).join(', '),
    codigo: pad3(m.registro),
    href: podeQuadro() ? '#/equipe/' + m.registro : '#/equipe'
  })), t, 6)
});
/* os treinamentos publicados, do ponto de vista de quem busca — a casca
   os lê no login (o início precisa deles), e mod-treinamentos mantém a
   lista em dia quando a pessoa passa por lá */
registrarBusca({
  fonte:'treinamentos', rotulo:'Treinamentos',
  buscar: (t) => filtrarSimples((state.treMeus || []).map(x => ({
    titulo: x.titulo, codigo: x.codigo,
    sub: [x.revisao ? 'Rev. ' + x.revisao : null, x.obrigatorio ? 'obrigatório' : x.obrigatorio === false ? 'opcional' : null,
      x.situacao === 'concluido' ? 'concluído' : x.situacao === 'andamento' ? 'em andamento' : null].filter(Boolean).join(', '),
    href: '#/treinamentos/' + x.codigo })), t, 6)
});
/* os trabalhos (2.23.0) a casca lê no login, para o menu: a fonte mora aqui */
registrarBusca({
  fonte:'trabalhos', rotulo:'Trabalhos',
  buscar: (t) => filtrarSimples((state.trabalhos || []).map(x => ({
    titulo: x.referencia, codigo: x.codigo,
    sub: 'Trabalho ' + x.numero + (TRB_ABERTO(x) ? '' : x.status === 'concluido' ? ', concluído' : ', cancelado'),
    href: '#/projetos/' + x.codigo })), t, 6)
});
registrarBusca({
  fonte:'agenda', rotulo:'Na agenda',
  buscar: (t) => filtrarSimples(Object.values(state.itensMes || {}).map(it => ({
    titulo: it.titulo || 'Compromisso',
    sub: fmtD(it.data_inicio) + (it.local ? ', ' + it.local : ''),
    href: '#/agenda/mes'
  })), t, 5)
});

