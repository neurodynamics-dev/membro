/* ============================================================
   A BUSCA QUE TAMBÉM PEDE
   Escrever o nome do que se quer é o caminho mais curto para tudo:
   abrir uma tela, achar uma pessoa ou pedir um acesso. Cada resultado
   diz, à direita, o que a tecla Enter vai fazer.
   ============================================================ */
let plSel = 0, plItens = [];
function abrirPaleta(){
  if (state.restrito) return;
  const d = $('#paleta'), q = $('#pl-q'); fecharMenu();
  if (!d.open) d.showModal();
  q.value = ''; q.focus(); buscarNaPaleta();
}
function fecharPaleta(){ const d = $('#paleta'); if (d.open) d.close(); }
$('#paleta').addEventListener('click', e => { if (e.target.id === 'paleta') fecharPaleta(); });

function buscarNaPaleta(){
  const termo = $('#pl-q').value.trim(), grupos = [];
  const junta = (rotulo, itens) => { if (itens.length) grupos.push({ rotulo, itens }); };
  if (termo){
    for (const f of FONTES_BUSCA){
      let itens = [];
      try { itens = f.buscar(termo) || []; } catch(e){ console.error('busca em ' + f.fonte, e); }
      if (itens.length) grupos.push({ rotulo:f.rotulo || f.fonte, itens:itens.slice(0, f.max || 6), ordem:f.ordem || 5 });
    }
    junta('Ir para', filtrarSimples(acoesDaCasca(), termo, 6)); grupos.at(-1) && (grupos.at(-1).ordem ??= 3);
    grupos.sort((a, b) => (a.ordem ?? 5) - (b.ordem ?? 5));
  } else {
    junta('Abertos por último', lerRecentes().filter(x => x && /^#\//.test(x.h)).slice(0, 5).map(x => ({ titulo:x.t, sub:x.s, href:x.h, ic:'historico' })));
    junta('Fazer', [
      { titulo:'Pedir um acesso', sub:'Sistema, pasta, repositório ou sala', href:'#/pedidos', ic:'pedido', faz:'Pedir' },
      { titulo:'Ver o que espera por mim', href:'#/caixa', ic:'caixa' },
      { titulo:'Marcar um compromisso', href:'#/agenda/novo', ic:'agenda', faz:'Criar' },
      { titulo:'Achar uma pessoa', href:'#/pessoas', ic:'pessoas' }]);
  }
  plItens = grupos.flatMap(g => g.itens); plSel = 0;
  const el = $('#pl-res');
  if (!plItens.length){
    el.innerHTML = `<div style="padding:18px 12px">${UI.vazio({ titulo:'Nada com esse nome', texto:`Não achei “${termo}”. Tente o nome do sistema, da pessoa ou do que você quer fazer.`,
      acaoHtml:'<a class="btn ghost" href="#/pedidos" onclick="fecharPaleta()">Ver tudo o que dá para pedir</a>' })}</div>`;
    $('#pl-q').removeAttribute('aria-activedescendant'); return;
  }
  let i = 0;
  el.innerHTML = grupos.map(g => `<div role="group" aria-label="${esc(g.rotulo)}"><p class="grupo" aria-hidden="true">${esc(g.rotulo)}</p>${g.itens.map(it => {
    const ix = i++;
    return `<div role="option" id="pl-o${ix}" class="pl-item" aria-selected="${ix === 0}" data-ix="${ix}" onclick="abrirDaPaleta(${ix})" onpointermove="plSel===${ix}||(plSel=${ix},marcarPaleta())">
      ${it.pessoa ? UI.retrato(it.pessoa, 'p') : UI.ic(it.ic || 'ir')}<span><b>${esc(it.titulo)}</b>${it.sub || it.codigo ? `<small>${esc([it.codigo, it.sub].filter(Boolean).join(', '))}</small>` : ''}</span><span class="faz">${esc(it.faz || 'Abrir')}</span></div>`;
  }).join('')}</div>`).join('');
  marcarPaleta();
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
  document.querySelectorAll('#pl-res [role=option]').forEach(b => b.setAttribute('aria-selected', String(+b.dataset.ix === plSel)));
  $('#pl-q').setAttribute('aria-activedescendant', 'pl-o' + plSel);
  $('#pl-o' + plSel)?.scrollIntoView({ block:'nearest' });
}
function teclaPaleta(e){
  const n = plItens.length; if (!n && e.key !== 'Escape') return;
  if (e.key === 'ArrowDown'){ e.preventDefault(); plSel = (plSel + 1) % n; marcarPaleta(); }
  else if (e.key === 'ArrowUp'){ e.preventDefault(); plSel = (plSel - 1 + n) % n; marcarPaleta(); }
  else if (e.key === 'Enter'){ e.preventDefault(); abrirDaPaleta(plSel); }
}
function abrirDaPaleta(ix){
  const it = plItens[ix]; if (!it) return;
  fecharPaleta();
  if (it.acao) it.acao(); else if (it.href) location.hash = it.href.replace(/^#/,'');
}

/* As fontes da própria casca. */
registrarBusca({
  fonte:'pessoas', rotulo:'Pessoas', ordem:2,
  buscar: (t) => filtrarSimples((state.membros||[]).map(m => ({
    titulo: m.nome,
    sub: [m.cargo, m.departamento, (m.grupos||[]).join(', ')].filter(Boolean).join(', '),
    pessoa: m, codigo: pad3(m.registro), href: '#/pessoas/' + m.registro, faz:'Ver perfil'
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
    ic:'treinamento', href: '#/treinamentos/' + x.codigo })), t, 6)
});
/* os trabalhos (2.23.0) a casca lê no login, para o menu: a fonte mora aqui */
registrarBusca({
  fonte:'trabalhos', rotulo:'Trabalhos',
  buscar: (t) => filtrarSimples((state.trabalhos || []).map(x => ({
    titulo: x.referencia, codigo: x.codigo,
    sub: 'Trabalho ' + x.numero + (TRB_ABERTO(x) ? '' : x.status === 'concluido' ? ', concluído' : ', cancelado'),
    ic:'projetos', href: '#/projetos/' + x.codigo })), t, 6)
});
registrarBusca({
  fonte:'agenda', rotulo:'Na agenda',
  buscar: (t) => filtrarSimples(Object.values(state.itensMes || {}).map(it => ({
    titulo: it.titulo || 'Compromisso',
    sub: fmtD(it.data_inicio) + (it.local ? ', ' + it.local : ''),
    ic:'agenda', href: '#/agenda/mes'
  })), t, 5)
});

/* os sistemas que se pedem: achar pelo nome já abre o pedido preenchido */
registrarBusca({
  fonte:'acessos', rotulo:'Pedir acesso', ordem:1,
  buscar: (t) => filtrarSimples((state.itensAcesso || []).map(i => ({
    titulo: i.nome, sub: i.descricao || i.categoria, ic:'acessos', faz:'Pedir',
    href: '#/pedidos/novo/acesso/' + encodeURIComponent(i.chave || i.id) })), t, 6)
});
