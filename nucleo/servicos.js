/* ============================================================
   SERVIÇOS COM TELA PRÓPRIA (#/servicos/<nome>)
   Cada um mora no seu módulo e desce na primeira visita. O catálogo e
   os pedidos são de mod-pedidos.js (#/pedidos): quem chega a um
   #/servicos que não está nesta lista vai para lá.
   ============================================================ */
const SERVICOS_MODULO = {
  reporte:        ['reporte',        'pageReporte'],
  declaracao:     ['documentos',     'pageDeclaracao'],
  eventos:        ['documentos',     'pageEventosExt'],
  cofre:          ['cofre',          'pageCofre'],
  aproveitamento: ['aproveitamento', 'pageAproveitamento'],
  dados:          ['cadastro',       'pageDados'],
  recadastro:     ['cadastro',       'pageRecadastro'],
  termo:          ['termo',          'pageTermo'],
  biometria:      ['biometria',      'pageBiometria'],
  feed:           ['feed',           'pageFeed'],
  newsletter:     ['feed',           'pageNewsletter'],
  indicar:        ['indicar',        'pageIndicar']
};
async function pageServicos(sub, sub2){
  if (sub === 'newsletter' && !(tenhoPapel('lideranca') || state.feedEditor)){ location.hash = '#/'; return; }
  const mod = Object.hasOwn(SERVICOS_MODULO, sub || '') && SERVICOS_MODULO[sub];
  if (!mod){ location.replace('#/pedidos'); return; }
  if (typeof window[mod[1]] !== 'function'){
    $('#main').innerHTML = UI.esqueleto(5);
    try { await carregarModulo(mod[0]); }
    catch(e){
      $('#main').innerHTML = UI.vazio({ titulo:'Esta parte não carregou', texto:'Confira a conexão e tente de novo.', acaoHtml:'<button type="button" class="btn solid" onclick="location.reload()">Recarregar a página</button>' });
      return;
    }
  }
  return window[mod[1]](sub2);
}
