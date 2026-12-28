/* ============================================================
   APARÊNCIA E CASCA
   O tema e o tipo do texto corrido são da biblioteca (NRO.tema,
   NRO.texto); aqui fica o que é do trilho: largo, fino ou gaveta.
   ============================================================ */
const temaAtual = () => document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro';
function aplicarTema(t){ if (t) NRO.tema(t); else NRO.aplicarTema(); corDaBarra(); }
function alternarTema(){ aplicarTema(temaAtual() === 'claro' ? 'escuro' : 'claro'); }
/* a barra do navegador acompanha a mesa; o botão do alto diz o que faz */
function corDaBarra(){
  const e = temaAtual() === 'escuro', b = $('#topo-tema'), nome = `Mudar para o tema ${e ? 'claro' : 'escuro'}`;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--fundo').trim());
  if (b){ b.innerHTML = UI.ic(e ? 'sol' : 'lua'); b.setAttribute('aria-label', nome); b.dataset.dica = nome; }
}
document.addEventListener('nro:tema', corDaBarra);

/* Largo ou fino é escolha de cada pessoa e fica no navegador. */
const CHAVE_MENU = 'nd.menu';
function menuComecaFino(){
  try { const v = localStorage.getItem(CHAVE_MENU); if (v) return v === 'recolhido'; } catch(e){ /* navegação privada: vale o padrão */ }
  return window.innerWidth < 1180 && window.innerWidth > 900;
}
function alternarLateral(fino){
  const escolha = typeof fino !== 'boolean', rec = escolha ? !$('#app').classList.contains('fino') : fino;
  $('#app').classList.toggle('fino', rec);
  if (escolha) try { localStorage.setItem(CHAVE_MENU, rec ? 'recolhido' : 'aberto'); } catch(e){}
  const b = $('#lt-recolher'), nome = rec ? 'Abrir o menu' : 'Recolher o menu';
  b.setAttribute('aria-expanded', String(!rec)); b.setAttribute('aria-label', nome); b.dataset.dica = nome;
  marcarMenu();
  /* os quadros se medem pela janela: avisa quando a largura parar de mudar */
  setTimeout(() => window.dispatchEvent(new Event('resize')), 260);
}

/* Celular: o trilho é gaveta. Fechada, fica inerte, senão o Tab entraria
   em links que estão fora da tela. */
const MQ_MOVEL = window.matchMedia('(max-width:900px)');
const gavetaAberta = () => $('#app').classList.contains('gaveta');
function sincronizarGaveta(){ $('#hd').inert = MQ_MOVEL.matches && !gavetaAberta(); }
function alternarGaveta(){
  const aberta = $('#app').classList.toggle('gaveta'), b = $('#burger');
  b.setAttribute('aria-expanded', String(aberta)); b.setAttribute('aria-label', aberta ? 'Fechar o menu' : 'Abrir o menu');
  sincronizarGaveta();
  if (aberta) ($('#lt-nav [aria-current="page"]') || $('#lt-nav .n-espaco'))?.focus({ preventScroll:true });
}
function fecharMenu(){
  if (!gavetaAberta()) return sincronizarGaveta();
  $('#app').classList.remove('gaveta'); const b = $('#burger');
  b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'Abrir o menu');
  sincronizarGaveta(); if (MQ_MOVEL.matches) b.focus({ preventScroll:true });
}
MQ_MOVEL.addEventListener('change', () => { fecharMenu(); sincronizarGaveta(); });

/* O que aparece com a sessão aberta, e sai de cena no check-in. */
function mostrarCasca(sim){
  ['#app', '#hd', '#topo', '#pe-m', '#main', '#ft', '#av-vinculo'].forEach(s => { const e = $(s); if (e) e.hidden = !sim; });
  sincronizarGaveta(); if (sim) corDaBarra();
}
