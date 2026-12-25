/* ============================================================
   TEMA — claro ou escuro. O escuro é o da marca e vale até a pessoa
   escolher; a escolha fica no navegador (nd.tema) e o <head> a aplica
   antes de pintar. As cores são todas tokens (:root e [data-tema=claro]),
   então trocar o tema é trocar um atributo.
   ============================================================ */
const CHAVE_TEMA = 'nd.tema';
const temaAtual = () => document.documentElement.dataset.tema === 'claro' ? 'claro' : 'escuro';
function aplicarTema(t){
  document.querySelectorAll('#logo-login,#logo-ft,.lt-imagotipo').forEach(img=>img.src=t==='claro'?LOGO_URL:LOGO_BRANCO_URL);
  document.querySelectorAll('.lt-simbolo').forEach(img=>img.src='https://brand.neurodynamics.dev/assets/icon-square-solid-'+(t==='claro'?'black':'white')+'.png');
  if (t === 'claro') document.documentElement.dataset.tema = 'claro';
  else delete document.documentElement.dataset.tema;
  const outro = t === 'claro' ? 'escuro' : 'claro';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'claro' ? '#E8EDEB' : '#050807'); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  const b = $('#lt-tema');
  if (b){ b.setAttribute('aria-label', `Usar o tema ${outro}`); b.title = `Tema ${outro}`; }
  const v = $('#lt-tema-voo .nm'); if (v) v.textContent = `Tema ${outro}`;
  const f = $('#ft-tema'); if (f) f.textContent = `Tema ${outro}`;
}
function alternarTema(){
  const t = temaAtual() === 'claro' ? 'escuro' : 'claro';
  aplicarTema(t);
  try { localStorage.setItem(CHAVE_TEMA, t); } catch(e){ /* navegação privada: vale até fechar */ }
}
aplicarTema(temaAtual());

/* Aberto ou recolhido é escolha de cada pessoa e fica no navegador. Sem
   escolha feita, tela estreita começa recolhida — é o que deixa as cinco
   colunas do quadro respirarem num notebook. */
const CHAVE_MENU = 'nd.menu';
function menuComecaRecolhido(){
  try { const v = localStorage.getItem(CHAVE_MENU); if (v) return v === 'recolhido'; }
  catch(e){ /* navegação privada: vale o padrão */ }
  return window.innerWidth < 1280;
}
let tMenuLateral = null;
function alternarLateral(recolher){
  const escolha = typeof recolher !== 'boolean';
  const rec = escolha ? !document.body.classList.contains('lt-recolhida') : recolher;
  if (escolha) document.body.classList.add('lt-animando');
  document.body.classList.toggle('lt-recolhida', rec);
  if (escolha) try { localStorage.setItem(CHAVE_MENU, rec ? 'recolhido' : 'aberto'); } catch(e){}
  const b = $('#lt-recolher');
  if (b){ b.setAttribute('aria-expanded', String(!rec));
          b.setAttribute('aria-label', rec ? 'Expandir o menu' : 'Recolher o menu');
          b.title = rec ? 'Expandir o menu' : 'Recolher o menu'; }
  /* o voo ajustado no trilho não pode sobrar na lista aberta */
  document.querySelectorAll('#hd .lt-sub').forEach(s => {
    s.style.top = ''; if (s.firstElementChild) s.firstElementChild.style.maxHeight = ''; });
  /* o quadro de Atividades se mede pela janela: avisa quando a
     animação da largura terminar */
  clearTimeout(tMenuLateral);
  tMenuLateral = setTimeout(() => {
    document.body.classList.remove('lt-animando');
    window.dispatchEvent(new Event('resize'));
  }, 260);
}
alternarLateral(menuComecaRecolhido());

/* O voo do trilho abre ao lado do ícone, alinhado com ele. Perto do pé
   da tela sobe o quanto precisar para caber — e, se nem assim couber,
   rola por dentro. O menu começa no topo da janela, então a conta em
   coordenadas da janela vale para o posicionamento fixo. */
function ajustarVoo(sec){
  const sub = sec.querySelector(':scope > .lt-sub'), voo = sub?.firstElementChild;
  if (!voo) return;
  voo.style.maxHeight = '';
  const folga = 10, cabe = window.innerHeight - 2 * folga;
  if (voo.offsetHeight > cabe) voo.style.maxHeight = cabe + 'px';
  const linha = sec.querySelector('.lt-linha').getBoundingClientRect();
  sub.style.top = Math.max(folga,
    Math.min(linha.top - 4, window.innerHeight - folga - voo.offsetHeight)) + 'px';
}
['mouseover', 'focusin'].forEach(ev => document.addEventListener(ev, e => {
  if (!document.body.classList.contains('lt-recolhida')) return;
  const sec = e.target.closest?.('#hd .lt-sec');
  if (sec && !sec.contains(e.relatedTarget)) ajustarVoo(sec);
}));

/* Celular: o menu é gaveta. Fechada, fica inerte — senão o Tab entraria
   em links que estão fora da tela. */
const MQ_MOVEL = window.matchMedia('(max-width:900px)');
function sincronizarGaveta(){
  const hd = $('#hd'); if (!hd) return;
  hd.inert = MQ_MOVEL.matches && !document.body.classList.contains('menu-open');
}
function alternarGaveta(){
  const aberta = document.body.classList.toggle('menu-open');
  const b = $('#burger');
  b?.setAttribute('aria-expanded', String(aberta));
  b?.setAttribute('aria-label', aberta ? 'Fechar o menu' : 'Abrir o menu');
  sincronizarGaveta();
  if (aberta) ($('#lt-nav [aria-current="page"]') || $('#lt-nav .lt-item'))?.focus({ preventScroll:true });
}
function fecharMenu(){
  const estava = document.body.classList.contains('menu-open');
  document.body.classList.remove('menu-open');
  const b = $('#burger');
  b?.setAttribute('aria-expanded', 'false'); b?.setAttribute('aria-label', 'Abrir o menu');
  sincronizarGaveta();
  if (estava && MQ_MOVEL.matches) b?.focus({ preventScroll:true });
}
MQ_MOVEL.addEventListener('change', () => { fecharMenu(); sincronizarGaveta(); });
/* a barra de topo do celular some ao rolar para baixo e volta ao rolar para cima (2.19.2). Ela sempre aparece perto do
   topo, com a gaveta aberta e ao trocar de tela; os 12 px de folga evitam piscar com o tremor do dedo. */
(function(){
  let y0 = window.scrollY, acc = 0;
  const mostra = () => { document.body.classList.remove('topo-oculto'); acc = 0; };
  addEventListener('scroll', () => {
    const y = Math.max(0, window.scrollY), d = y - y0; y0 = y;
    if (!MQ_MOVEL.matches || document.body.classList.contains('menu-open') || y < 60) return mostra();
    acc = Math.sign(d) === Math.sign(acc) ? acc + d : d;
    if (acc > 12) document.body.classList.add('topo-oculto');
    else if (acc < -12) document.body.classList.remove('topo-oculto');
  }, { passive:true });
  addEventListener('hashchange', mostra);
  document.addEventListener('focusin', e => { if (e.target.closest?.('#topo-m')) mostra(); });
})();

/* O que aparece com a sessão aberta — e sai de cena no check-in. */
function mostrarCasca(sim){
  ['#hd', '#topo-m', '#main', '#ft', '#av-vinculo'].forEach(s => { const e = $(s); if (e) e.hidden = !sim; });
  sincronizarGaveta();
}

