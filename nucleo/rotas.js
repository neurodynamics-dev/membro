/* ---------------- roteador ---------------- */
/* Cada rota diz qual função a desenha e, quando vem de fora deste
   arquivo, de qual módulo. O par rota→módulo precisa morar aqui: é
   preciso saber qual arquivo buscar antes de ele existir. A função em
   si o módulo define ao carregar — por isso `desenha` é o nome dela,
   procurado em window na hora de desenhar.

   `permite` é a mesma barreira do NAV: rota sem permissão devolve
   para o início, em vez de desenhar uma tela vazia. */
const ROTAS = {
  marca: {desenha:'pageMarca',modulo:'marca'},
  home:        { desenha:'pageHome', modulo:'inicio' },
  /* 3.0.0: os espaços novos. Cada um mora no seu módulo. */
  caixa:       { desenha:'pageCaixa', modulo:'caixa' },
  pedidos:     { desenha:'pagePedidos', modulo:'pedidos' },
  pessoas:     { desenha:'pagePessoas', modulo:'pessoas' },
  acessos:     { desenha:'pageAcessos', modulo:'acessos' },
  diretorio:   { desenha:'pageDiretorio', modulo:'diretorio' },
  conta:       { desenha:'pageConta', modulo:'conta' },
  /* 3.1.0: PCM, PERMA, reuniões gerais e ocorrências. O módulo usa as peças de Pessoas */
  acompanhamento:{ desenha:'pageAcompanhamento', modulo:'acompanhamento', com:['pessoas'] },
  agenda:      { desenha:'pageAgenda', modulo:'agenda' },
  /* Biblioteca (2.19.2): o catálogo colaborativo de ferramentas da equipe (o módulo e o banco se chamam recursos) */
  biblioteca:  { desenha:'pageRecursos', modulo:'recursos' },
  /* 2.19.2: Relações institucionais, só NRO_RELAC e NRO_COORD_OFFICE */
  ri:          { desenha:'pageRI', modulo:'ri', permite: () => podeRI() },
  /* a sala do LABBIO no celular: o QR do tablet da porta abre aqui (fora do menu) */
  sala:        { desenha:'pageSala', modulo:'sala' },
  atividades:  { desenha:'pageAtividades', modulo:'atividades' },
  equipe:      { desenha:'pageEquipe' },   /* carrega mod-gestao por dentro, conforme a aba */
  servicos:    { desenha:'pageServicos' },
  okrs:        { desenha:'pageOkrs', modulo:'okrs' },
  /* as notas de cada versão e os bugs e sugestões da equipe: fora do
     menu, a porta é o rodapé (e a versão escrita nele) */
  versoes:     { desenha:'pageVersoes', modulo:'versoes' },
  projetos:    { desenha:'pageProjetos', modulo:'projetos' },
  patrimonio:  { desenha:'pagePatrimonio', modulo:'patrimonio' },
  arquivos:    { desenha:'pageArquivos', modulo:'arquivos' },
  /* todos veem; quem gere (gereTreinamentos) edita, publica e atribui —
     a própria tela devolve para "Para você" quem abre uma rota de gestão */
  treinamentos:{ desenha:'pageTreinamentos', modulo:'treinamentos' },
  /* quem entra no Studio sai dos grupos escolhidos nas configurações
     dele — e isso só se sabe depois que os grupos e a configuração
     chegam. "espera" segura a decisão até lá, em vez de mandar para o
     início quem abriu um link #/studio/POST-14 direto. */
  studio:      { desenha:'pageStudio', modulo:'studio', permite: () => podeStudio(),
                 espera: () => state.studioPronto },
  selecao:     { desenha:'pageSelecao', modulo:'selecao', permite: () => podeSelecao() },
  /* O Comitê de Seleção entra em Administração só pelos Relatórios e pelos E-mails —
     a galeria mostra apenas os painéis que o papel permite. */
  admin:       { desenha:'pageAdmin', modulo:'admin', permite: () => can() || podeSelecao() },
  /* a biblioteca de interface, viva: só para quem entrou */
  interface:   { desenha:'pageInterface', modulo:'interface' },
  /* o catálogo vivo dos templates de tela, fora do menu (só admin) */
  dev:         { desenha:'pageDevTemplates', modulo:'templates', permite: () => can() }
};

/* ============================================================
   ENDEREÇOS
   Endereço antigo nunca quebra. Duas tabelas, as duas sobre o caminho
   sem o "#/":

   LEVA    o endereço mudou de nome: corrige a barra e segue.
   ABRE    o endereço novo que ainda é desenhado pela tela de antes: a
           barra fica com o novo, e a tela recebe a rota que conhece.
           Encolhe a cada tela migrada.
   ============================================================ */
const LEVA = [
  [/^home$/, ''], [/^calendario(\/|$)/, 'agenda$1'], [/^organizacao$/, 'pessoas/organograma'],
  [/^quadro$/, 'equipe/quadro'], [/^quadro\/(.+)$/, 'equipe/$1'],
  [/^informacoes$/, 'arquivos'], [/^brand$/, 'marca'], [/^assinatura$/, 'marca/assinatura'], [/^recursos(\/|$)/, 'biblioteca$1'],
  [/^feed$/, 'pessoas/publicacoes'], [/^servicos\/feed$/, 'pessoas/publicacoes'],
  [/^agenda\/agendar$/, 'agenda/novo'], [/^agenda\/minha$/, 'agenda/config/google'], [/^(agenda|equipe)\/presenca$/, 'pessoas/presenca'],
  [/^studio\/(curadoria|banco\/(descartadas|rejeitadas))$/, 'studio/banco'],
  [/^equipe$/, 'pessoas/organograma'], [/^okrs(\/|$)/, 'projetos/objetivos$1'],
  [/^servicos$/, 'pedidos'], [/^servicos\/(pedidos|solicitacoes)$/, 'pedidos/meus'],
  [/^servicos\/(acesso|afastamento|reuniao_1_1|desligamento|outro|ouvidoria)(\/|$)/, 'pedidos/novo/$1$2'],
  [/^servicos\/(dados|recadastro|termo)(\/|$)/, 'conta/$1$2'], [/^conta\/aparelhos$/, 'conta/seguranca'],
  [/^equipe\/quadro$/, 'pessoas'], [/^equipe\/(\d+)$/, 'pessoas/$1'],
  [/^(admin|pessoas)\/grupos(\/|$)/, 'diretorio/grupos$2'], [/^pedidos\/novo\/grupo(\/|$)/, 'diretorio/solicitar$1'], [/^admin\/onboarding$/, 'pessoas/entrada/trilha'],
  [/^servicos\/cofre(\/|$)/, 'acessos/cofre$1'], [/^admin\/acessos(\/|$)/, 'acessos/sistemas$1'], [/^admin\/contas$/, 'acessos/contas'],
  [/^(admin\/)?auditoria$/, 'acessos/registro'],
  [/^servicos\/reporte\/config$/, 'acompanhamento/gestao/reporte'], [/^(servicos\/)?reporte(\/|$)/, 'acompanhamento/reporte$2'], [/^admin\/recadastro$/, 'acompanhamento/gestao/recadastro'],
  [/^patrimonio\/campanhas$/, 'patrimonio/inventario']
];
const ABRE = [
  [/^pessoas\/publicacoes$/, 'servicos/feed'], [/^conta\/(dados|recadastro|termo)(\/|$)/, 'servicos/$1$2'],
  [/^projetos\/objetivos(\/|$)/, 'okrs$1'], [/^acompanhamento\/reporte(\/|$)/, 'servicos/reporte$1']
];
const trocar = (tabela, c) => { for (const [de, para] of tabela) if (de.test(c)) return c.replace(de, para).replace(/\/$/, ''); return null; };
function route(){
  /* o que vem depois de "?" é parâmetro da tela (#/servicos/dados?de=termo) */
  const [bruto, q] = (location.hash || '#/').replace(/^#\/?/, '').split('?');
  let c = bruto.replace(/\/$/, '');
  /* no modo restrito os endereços ficam como estão: só dois deles abrem */
  let novo = null; if (!state.restrito) for (let x; (x = trocar(LEVA, novo ?? c)) != null;) novo = x;
  if (novo != null){ c = novo; history.replaceState(null, '', location.pathname + location.search + '#/' + c + (q ? '?' + q : '')); }
  const partes = (trocar(ABRE, c) ?? c).split('/').map(x => { try { return decodeURIComponent(x); } catch(_){ return x; } });
  const [r, sub, sub2, ...mais] = partes;
  return { r: Object.hasOwn(ROTAS, r) ? r : 'home', sub: sub || null, sub2: sub2 || null, mais };
}
window.addEventListener('hashchange', e => {
  /* a tela de onde se veio: quem relata um bug chega das notas de versão,
     e o relato leva junto onde a pessoa estava */
  try { const h = new URL(e.oldURL).hash; if (h && !/^#\/versoes/.test(h)) state.telaAnterior = h; } catch(_){}
  if(state.perfil){ render(route()); window.scrollTo({top:0,behavior:'instant'}); }
});

/* o nome da tela na aba do navegador. Telas que chegam aos poucos trocam o
   título sozinhas: o observador espera o h1 mudar e copia */
let abaVista = null;
function tituloDaAba(){
  const main = $('#main');
  if (!abaVista && main){ let q = 0; abaVista = new MutationObserver(() => { q ||= setTimeout(() => { q = 0; tituloDaAba(); }, 120); }); abaVista.observe(main, { childList:true, subtree:true, characterData:true }); }
  /* a mesma ferramenta em abas: a aba entra no nome */
  const h = main?.querySelector('h1'), aba = main?.querySelector('[data-aba]')?.dataset.aba, nome = !location.hash || location.hash === '#/' ? 'Início' : [aba, h?.innerText.replace(/\s+/g, ' ').trim()].filter(Boolean).join(', '), t = nome ? `${nome} | SOMA` : 'SOMA | NeuroDynamics';
  if (document.title !== t) document.title = t;
}
async function render(rt){
  try { await desenharTela(rt); }
  finally { $('#ft')?.classList.add('posto'); }   /* o rodapé só aparece depois da primeira tela: antes, ela o empurrava */
}
async function desenharTela(rt){
  pararBoard();
  /* o modo restrito (2.22.0) abre o início, o aproveitamento e o feed;
     Serviços leva ao aproveitamento, e o resto volta ao início */
  if (state.restrito && !rotaRestritaOk(rt)){
    const h = rt.r === 'servicos' && !rt.sub ? '#/servicos/aproveitamento' : '#/';
    history.replaceState(null, '', location.pathname + h);
    rt = route();
  }
  const forcar = obrigacaoBloqueia();
  if (forcar && !rotaLiberada(rt, forcar)){
    history.replaceState(null, '', location.pathname + forcar);
    rt = route();
  }
  let def = ROTAS[rt.r];
  if (def.espera) await def.espera();
  if (def.permite && !def.permite()){
    history.replaceState(null, '', location.pathname + '#/');
    rt = { r:'home', sub:null }; def = ROTAS.home;
  }
  marcarMenu();
  fecharMenu();
  if (def.modulo && typeof window[def.desenha] !== 'function'){
    $('#main').innerHTML = `<div class="carregando"><span class="spin"></span> Carregando…</div>`;
    try { await Promise.all([...(def.com || []), def.modulo].map(carregarModulo)); }
    catch(e){
      $('#main').innerHTML = UI.vazio({ titulo:'Tela não carregada', texto:'Verifique a conexão e recarregue a página.', acaoHtml:'<button type="button" class="btn solid" onclick="location.reload()">Recarregar</button>' });
      return;
    }
  }
  const desenhar = window[def.desenha];
  if (typeof desenhar !== 'function'){
    $('#main').innerHTML = UI.vazio({ titulo:'Tela indisponível', texto:'O endereço existe, mas a tela não respondeu.', acaoHtml:'<a class="btn solid" href="#/versoes/comentarios/bug">Relatar o problema</a>' });
    return;
  }
  await desenhar(rt.sub, rt.sub2, ...(rt.mais || []));
  /* a tela pode ter firmado o endereço (Atividades troca #/atividades
     pelo quadro que abriu), e o menu acompanha o que ficou na barra */
  const firme = route();
  marcarMenu();
  document.querySelectorAll('.n-secoes').forEach(centrarAtual);
  registrarRecente(firme);
  tituloDaAba();
}

