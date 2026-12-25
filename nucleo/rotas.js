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
  home:        { desenha:'pageHome' },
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
  /* o catálogo vivo dos templates de tela, fora do menu (só admin) */
  dev:         { desenha:'pageDevTemplates', modulo:'templates', permite: () => can() }
};

/* Endereço antigo nunca quebra. Cada alias devolve [rota, sub] — o sub
   importa: #/quadro/4 precisa virar #/equipe/4, não só #/equipe. */
const ALIAS = {
  brand:['marca',null],assinatura:['marca','assinatura'],
  feed:        ()    => ['equipe', 'feed'],
  recursos:    (sub) => ['biblioteca', sub],   /* o primeiro nome da Biblioteca (2.19.2) */
  calendario:  (sub) => ['agenda', sub],
  organizacao: ()    => ['equipe', null],
  quadro:      (sub) => ['equipe', sub || 'quadro'],
  auditoria:   ()    => ['admin', 'auditoria'],
  /* Meus pedidos virou subitem de Serviços (v24): o acompanhamento do
     que se pediu mora ao lado de onde se pede */
  pedidos:     ()    => ['servicos', 'pedidos'],
  /* Informações saiu na revisão 28: Arquivos já tem os documentos */
  informacoes: ()    => ['arquivos', null]
};
/* A agenda da revisão 28 trocou as cinco abas por uma tela só: os
   endereços das abas antigas levam ao lugar novo de cada coisa. */
const ALIAS_AGENDA = { agendar:['agenda','novo'], presenca:['equipe','presenca'], minha:['agenda','config','google'] };

function route(){
  /* o que vem depois de "?" é parâmetro da tela (#/servicos/dados?de=termo) */
  const h = (location.hash || '#/').replace(/^#\//,'').split('?')[0];
  let [r, sub, sub2] = h.split('/');
  if (ALIAS[r]) [r, sub] = ALIAS[r](sub || null);
  if (r === 'agenda' && ALIAS_AGENDA[sub]){
    [r, sub, sub2] = ALIAS_AGENDA[sub];
    history.replaceState(null, '', location.pathname + location.search + '#/' + [r, sub, sub2].filter(Boolean).join('/'));
  }
  /* a curadoria de fotos virou o banco de imagens (2.26.0) */
  /* e a tela das rejeitadas saiu do banco: o endereço dela leva à avaliação */
  if (r === 'studio' && (sub === 'curadoria' || (sub === 'banco' && ['descartadas', 'rejeitadas'].includes(sub2)))){
    [sub, sub2] = ['banco', null];
    history.replaceState(null, '', location.pathname + location.search + '#/' + [r, sub, sub2].filter(Boolean).join('/'));
  }
  return { r: ROTAS[r] ? r : 'home', sub: sub || null, sub2: sub2 || null };
}
window.addEventListener('hashchange', e => {
  /* a tela de onde se veio: quem relata um bug chega das notas de versão,
     e o relato leva junto onde a pessoa estava */
  try { const h = new URL(e.oldURL).hash; if (h && !/^#\/versoes/.test(h)) state.telaAnterior = h; } catch(_){}
  if(state.perfil){ render(route()); window.scrollTo({top:0,behavior:'instant'}); }
});

async function render(rt){
  pararBoard();
  /* o modo restrito (2.22.0) abre o início, o aproveitamento e o feed;
     Serviços leva ao aproveitamento, e o resto volta ao início */
  if (state.restrito && !rotaRestritaOk(rt)){
    const h = rt.r === 'servicos' && !rt.sub ? '#/servicos/aproveitamento' : '#/';
    history.replaceState(null, '', location.pathname + h);
    rt = route();
  }
  const forcar = obrigacaoBloqueia();
  const liberados = forcar === '#/servicos/recadastro' ? ['recadastro', 'dados', 'termo'] : ['reporte'];
  if (forcar && !(rt.r === 'servicos' && liberados.includes(rt.sub)) && rt.r !== 'versoes'){
    history.replaceState(null, '', location.pathname + forcar);
    rt = { r:'servicos', sub:forcar.split('/')[2], sub2:null };
  }
  let def = ROTAS[rt.r];
  if (def.espera) await def.espera();
  if (def.permite && !def.permite()){
    history.replaceState(null, '', location.pathname + '#/');
    rt = { r:'home', sub:null }; def = ROTAS.home;
  }
  marcarMenu(rt);
  fecharMenu();
  if (def.modulo && typeof window[def.desenha] !== 'function'){
    $('#main').innerHTML = `<div class="carregando"><span class="spin"></span> Carregando…</div>`;
    try { await carregarModulo(def.modulo); }
    catch(e){
      $('#main').innerHTML = cabecalho({ titulo:'Não carregou', lead:`Esta parte do portal não pôde ser carregada (${esc(e.message)}). Verifique a conexão e recarregue a página.` });
      return;
    }
  }
  const desenhar = window[def.desenha];
  if (typeof desenhar !== 'function'){
    $('#main').innerHTML = cabecalho({ titulo:'Tela indisponível', lead:`Erro do portal: a rota não tem tela. Informe o Depto. de Pessoal.` });
    return;
  }
  await desenhar(rt.sub, rt.sub2);
  /* a tela pode ter firmado o endereço (Atividades troca #/atividades
     pelo quadro que abriu), e o menu acompanha o que ficou na barra */
  const firme = route();
  marcarMenu(firme);
  registrarRecente(firme);
  atualizarRodape(firme);
}

