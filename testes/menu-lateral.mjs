/* O menu lateral: a navegação saiu da barra de cima e foi para uma barra
   vertical à esquerda, recolhível, com os subitens de cada espaço.
   Confere, com asserção de verdade (sai com código 1 se algo falhar):
     1. aberto por padrão em tela larga, recolhido em tela estreita;
     2. a árvore: ordem dos espaços, ícone em cada um, subitens por papel;
     3. o item atual acende — inclusive quando a tela firma o endereço
        (#/atividades vira #/atividades/<quadro>) e na ficha (#/equipe/4);
     4. a seta abre e fecha uma seção sem sair da página;
     5. recolher: vira trilho, o conteúdo acompanha, a escolha sobrevive
        ao recarregar; o voo abre ao lado pelo mouse e pelo Tab, e cabe
        na tela mesmo quando o espaço é o último da lista;
     6. celular: barra de topo, gaveta inerte quando fechada, Esc fecha,
        navegar fecha;
     7. nenhuma largura cria rolagem horizontal;
     8. Equipe › Presença (o check-in e o placar) acende o subitem.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const stubDe = papel => stubAdmin.replace("papel:'admin'", `papel:'${papel}'`);
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });

let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}

async function abrir({ vp = { width:1440, height:960 }, hash = '#/', stub = stubAdmin, menu } = {}){
  const ctx = await nav.newContext({ viewport: vp });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route('**/fonts.googleapis.com/**', r => r.abort());
  await p.route('**/raw.githubusercontent.com/**', r => r.abort());
  if (menu) await p.addInitScript(v => { try { localStorage.setItem('nd.menu', v); } catch(e){} }, menu);
  /* 2.23.0: as pastas são o padrão de Arquivos; este teste confere a lista (trabalhos.mjs confere as pastas) */
  await p.addInitScript(() => { try { localStorage.setItem('nd.arq.visao', 'lista'); } catch(e){} });
  /* o tema no instante em que o <body> nasce: se já está lá, a página não pisca */
  await p.addInitScript(() => new MutationObserver((m, o) => { if (document.body){
    window.__temaAoAbrirBody = document.documentElement.dataset.tema || 'escuro'; o.disconnect(); } })
    .observe(document, { childList:true, subtree:true }));
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#hd:not([hidden])');
  await p.waitForTimeout(700);
  return { ctx, p, erros };
}
const ir = async (p, hash, espera = 700) => { await p.evaluate(h => location.hash = h, hash); await p.waitForTimeout(espera); };
const atual = p => p.evaluate(() =>
  [...document.querySelectorAll('#lt-nav [aria-current="page"]')]
    .map(a => (a.querySelector('.nm, .lt-rot') || a).textContent.trim()));
const secao = (p, r) => p.evaluate(r => {
  const s = document.querySelector(`#lt-nav .lt-sec[data-r="${r}"]`);
  return s && { ativa: s.classList.contains('ativa'), aberta: s.classList.contains('aberta'),
    seta: s.querySelector('.lt-seta')?.getAttribute('aria-expanded'),
    filhos: [...s.querySelectorAll('.lt-filho')].map(a => a.querySelector('.nm').textContent),
    rotulos: [...s.querySelectorAll('.lt-rotulo')].map(x => x.textContent),
    visiveis: [...s.querySelectorAll('.lt-filho')].filter(a => a.offsetParent).length };
}, r);
const semRolagemLateral = p => p.evaluate(() =>
  document.documentElement.scrollWidth <= window.innerWidth);
/* Espera as transições terminarem. No Chromium sem tela a animação às
   vezes demora a partir, e medir num tempo fixo mediria o meio dela.
   (As animações dos blobs do fundo são infinitas; não são transição.) */
const quieto = p => p.waitForFunction(() =>
  !document.getAnimations().some(a => a instanceof CSSTransition), null, { timeout:4000 }).catch(() => {});

/* ---------- 1–4: aberto, árvore, item atual, seta ---------- */
console.log('\nAberto (admin, 1440px)');
{
  const { ctx, p, erros } = await abrir({ hash:'#/agenda/mes' });
  confere('abre aberto em tela larga, sem escolha salva',
    !(await p.evaluate(() => document.body.classList.contains('lt-recolhida'))));
  confere('largura do menu aberto é 252px',
    (await p.evaluate(() => Math.round(document.getElementById('hd').getBoundingClientRect().width))) === 252);
  const arvore = await p.evaluate(() => [...document.querySelectorAll('#lt-nav .lt-sec')].map(s => ({
    r: s.dataset.r, rot: s.querySelector('.lt-rot').textContent,
    icone: s.querySelector('.lt-item svg.ic')?.innerHTML.length || 0 })));
  /* o Studio (v23) é o décimo espaço: aparece para admin e para quem
     está nos grupos dele (Studio › Configurações). Os Treinamentos (v24)
     tomaram o lugar de Meus pedidos, que virou subitem de Serviços; o
     Patrimônio (2.32.0) vem depois de Projetos; o Studio, desde a 2.37.0,
     é um link para studio.neurodynamics.dev */
  confere('os espaços, na ordem (admin vê também Studio, Seleção e Administração)',
    arvore.map(s => s.rot).join('|') ===
      'Agenda|Atividades|Equipe|OKRs|Projetos|Patrimônio|Arquivos|Studio|Treinamentos|Biblioteca|Serviços|Seleção|Administração',
    arvore.map(s => s.rot));
  confere('todo espaço tem ícone', arvore.every(s => s.icone > 20), arvore);
  confere('Seleção e Administração vêm depois do divisor "Gestão"',
    await p.evaluate(() => { const d = document.querySelector('.lt-divisor');
      return d?.nextElementSibling?.dataset.r === 'selecao'
        && d.nextElementSibling.nextElementSibling?.dataset.r === 'admin'; }));

  let ag = await secao(p, 'agenda');
  confere('Agenda: ativa e aberta', ag.ativa && ag.aberta && ag.seta === 'true', ag);
  confere('Agenda: o calendário e as configurações',
    ag.filhos.join('|') === 'Calendário|Configurações', ag.filhos);
  confere('a visão do mês marca "Calendário"', JSON.stringify(await atual(p)) === '["Calendário"]', await atual(p));
  const outra = await secao(p, 'servicos');
  confere('as outras seções começam fechadas', !outra.aberta && outra.visiveis === 0, outra);

  await ir(p, '#/atividades', 1000);
  confere('#/atividades firma o endereço no quadro que abriu',
    await p.evaluate(() => location.hash) === '#/atividades/DEP', await p.evaluate(() => location.hash));
  const atv = await secao(p, 'atividades');
  confere('Atividades: os quadros dos grupos da pessoa, e a carga',
    atv.rotulos.join() === 'Meus quadros' && atv.filhos.join('|') === 'Órtese|Carga da equipe', atv);
  confere('a Agenda fechou ao sair dela', !(await secao(p, 'agenda')).aberta);
  await ir(p, '#/atividades/ORT', 900);
  confere('#/atividades/ORT marca "Órtese"', JSON.stringify(await atual(p)) === '["Órtese"]', await atual(p));
  await ir(p, '#/atividades/carga', 900);
  confere('a carga marca "Carga da equipe"',
    JSON.stringify(await atual(p)) === '["Carga da equipe"]', await atual(p));

  await ir(p, '#/equipe/4', 1200);
  confere('a ficha (#/equipe/4) acende "Quadro de pessoal"',
    JSON.stringify(await atual(p)) === '["Quadro de pessoal"]', await atual(p));

  await ir(p, '#/equipe/presenca', 1200);
  confere('Equipe › Presença marca o subitem', JSON.stringify(await atual(p)) === '["Presença"]', await atual(p));
  await ir(p, '#/agenda/presenca', 1200);
  confere('o endereço antigo da presença leva a Equipe › Presença',
    await p.evaluate(() => location.hash) === '#/equipe/presenca' && JSON.stringify(await atual(p)) === '["Presença"]', await atual(p));
  await ir(p, '#/informacoes', 900);
  confere('Informações saiu: o endereço antigo leva a Arquivos', await p.evaluate(() => location.hash.startsWith('#/arquivos')
    || document.querySelector('main h1')?.textContent === 'Todos os arquivos'), await p.evaluate(() => location.hash));

  await ir(p, '#/admin/contas', 1200);
  const adm = await secao(p, 'admin');
  /* 18 desde a 2.19.1: os painéis Onboarding (ficha T3) e LABBIO (só admin, ficha L2) */
  confere('Administração: todos os painéis, em quatro grupos',
    adm.filhos.length === 18 && adm.rotulos.join() === 'Portal,Pessoas,Registro,Conteúdo', adm);
  confere('#/admin/contas marca "Contas e perfis"',
    JSON.stringify(await atual(p)) === '["Contas e perfis"]', await atual(p));
  await ir(p, '#/admin/site', 1200);
  confere('o último painel é rolado para dentro da lista',
    await p.evaluate(() => {
      const a = document.querySelector('#lt-nav [aria-current="page"]').getBoundingClientRect();
      const n = document.getElementById('lt-nav').getBoundingClientRect();
      return a.top >= n.top && a.bottom <= n.bottom;
    }));

  await ir(p, '#/', 700);
  confere('sem "Início" no menu: no início, quem fica marcada é a logo',
    JSON.stringify(await atual(p)) === '[]'
    && await p.getAttribute('#lt-marca', 'aria-current') === 'page', await atual(p));
  await ir(p, '#/agenda/mes', 600);
  confere('e sai dela quando se sai do início', await p.getAttribute('#lt-marca', 'aria-current') === null);
  await p.click('#lt-marca'); await p.waitForTimeout(500);
  confere('a logo leva ao início, e não há uma casinha repetindo o caminho', await p.evaluate(() => location.hash) === '#/'
    && await p.locator('#lt-casa').count() === 0);
  await p.click('#lt-nav .lt-sec[data-r="servicos"] .lt-seta');
  await p.waitForTimeout(200);
  let srv = await secao(p, 'servicos');
  /* 2.19.1: o reporte saiu de Equipe e entrou em Serviços, só para liderança.
     Treze: todos os serviços, Meus pedidos (desde a v24), Reporte semanal, o que o SOMA faz
     sozinho — a declaração, os eventos, o cofre (v25–v27), o aproveitamento de AACC (2.20.0)
     e Meus dados (2.19.1) — e os seis pedidos ao Depto. de Pessoal, cada bloco com o
     seu rótulo */
    /* 14 desde a 2.19.1: "Acesso ao LABBIO" em Documentos e acessos (ficha L6) */
  confere('a seta abre Serviços sem navegar',
    /* 2.19.2: Comunicação (o feed e as newsletters) e a Marca entram em Serviços */
    /* 2.19.2: "Indicar contato ou evento" em Comunicação */
    /* 2.24.0: a Galeria de fotos entra na Marca, depois de Modelos */
    /* 2.27.0: as Capas do LinkedIn, depois da Galeria de fotos */
    srv.aberta && srv.seta === 'true' && srv.visiveis === 24 && srv.filhos[1] === 'Meus pedidos'
      && srv.filhos[2] === 'Reporte semanal'
      && srv.filhos.slice(3, 12).join('|') === 'Feed da equipe|Indicar contato ou evento|Newsletters|Modelos|Galeria de fotos|Capas do LinkedIn|Assinatura de e-mail|Configurações da marca|Manual da marca'
      && srv.filhos.slice(12, 18).join('|') === 'Declaração de vínculo|Acesso ao LABBIO|Eventos e participações|Cofre de senhas|Aproveitamento de AACC|Meus dados'
      && srv.rotulos.join('|') === 'Comunicação|Marca|Documentos e acessos|Ao Depto. de Pessoal'
      && await p.evaluate(() => location.hash) === '#/', srv);
  const equipe = await secao(p, 'equipe');
  confere('Equipe fica com Organograma, Quadro e Presença: o feed e as newsletters foram para Serviços (2.19.2)',
    equipe.filhos.join('|') === 'Organograma|Quadro de pessoal|Presença', equipe);
  await p.click('#lt-nav .lt-sec[data-r="servicos"] .lt-filho[data-sub="ouvidoria"]');
  await p.waitForTimeout(700);
  confere('o subitem leva à tela', await p.evaluate(() => location.hash) === '#/servicos/ouvidoria');
  await p.click('#lt-nav .lt-sec[data-r="servicos"] .lt-seta');
  await p.waitForTimeout(200);
  confere('a seta fecha até a seção atual', !(await secao(p, 'servicos')).aberta);
  await ir(p, '#/agenda', 700); await ir(p, '#/servicos', 700);
  confere('e ela reabre ao voltar para Serviços', (await secao(p, 'servicos')).aberta);

  confere('sem rolagem horizontal (aberto, 1440px)', await semRolagemLateral(p));
  const col = await p.evaluate(() => ({ main: Math.round(document.getElementById('main').getBoundingClientRect().left),
    ft: Math.round(document.getElementById('ft').getBoundingClientRect().left) }));
  confere('o conteúdo e o rodapé começam depois do menu', col.main >= 252 && col.ft === 252, col);

  await p.click('#sino'); await p.waitForTimeout(250);
  const sino = await p.evaluate(() => { const r = document.getElementById('sino-painel').getBoundingClientRect();
    return { left: Math.round(r.left), bottom: Math.round(r.bottom), alto: innerHeight }; });
  confere('as notificações abrem ao lado do menu, dentro da tela',
    sino.left >= 252 && sino.bottom <= sino.alto, sino);
  await p.keyboard.press('Escape');

  /* ---------- 5: recolher ---------- */
  console.log('\nRecolher');
  await p.click('#lt-recolher'); await quieto(p);
  const rec = await p.evaluate(() => ({
    classe: document.body.classList.contains('lt-recolhida'),
    largura: Math.round(document.getElementById('hd').getBoundingClientRect().width),
    main: Math.round(document.getElementById('main').getBoundingClientRect().left),
    salvo: localStorage.getItem('nd.menu'),
    aria: document.getElementById('lt-recolher').getAttribute('aria-expanded') }));
  confere('vira trilho de 68px e a escolha fica salva',
    rec.classe && rec.largura === 68 && rec.salvo === 'recolhido' && rec.aria === 'false', rec);
  confere('o conteúdo ocupa o espaço que sobrou', rec.main < 252, rec);
  const itens = await p.evaluate(() => [...document.querySelectorAll('#lt-nav .lt-item, #hd .lt-pe .lt-item:not([hidden])')]
    .map(a => { const r = a.getBoundingClientRect(),
      i = [...a.querySelectorAll('.ic, .avx')].map(e => e.getBoundingClientRect()).find(b => b.width > 0);
      return { l: Math.round(r.left), w: Math.round(r.width), ic: i ? Math.round(i.left + i.width / 2) : null }; }));
  confere('no trilho, todo item cabe nos 48px e o ícone fica no eixo (x=34)',
    itens.every(t => t.l === 10 && t.w <= 48 && t.ic === 34), itens);
  confere('sem rolagem horizontal (trilho)', await semRolagemLateral(p));
  const bus = await p.evaluate(() => { const b = document.getElementById('busca-abre'), cs = getComputedStyle(b),
      r = b.getBoundingClientRect(), i = b.querySelector('svg').getBoundingClientRect();
    return { borda: cs.borderTopColor, fundo: cs.backgroundColor, legenda: getComputedStyle(b.querySelector('span')).opacity,
      atalho: getComputedStyle(b.querySelector('kbd')).opacity, w: Math.round(r.width), ic: Math.round(i.left + i.width / 2),
      marca: getComputedStyle(document.getElementById('lt-marca')).display,
      simbolo: getComputedStyle(document.querySelector('#lt-marca .lt-simbolo')).display,
      simboloBt: getComputedStyle(document.querySelector('#lt-recolher .lt-simbolo')).display,
      imagotipo: getComputedStyle(document.querySelector('#lt-marca .lt-imagotipo')).display,
      expande: getComputedStyle(document.querySelector('#lt-recolher .ic.expande')).display }; });
  confere('no trilho, a busca é só o ícone — sem caixa nem legenda —, no eixo dos outros ícones',
    bus.borda === 'rgba(0, 0, 0, 0)' && bus.fundo === 'rgba(0, 0, 0, 0)' && bus.legenda === '0' && bus.atalho === '0'
    && bus.w <= 48 && bus.ic === 34, bus);
  confere('no trilho (2.19.2), o símbolo é a logo e leva ao Início; abrir o menu é um botão à parte',
    bus.marca === 'flex' && bus.simbolo === 'block' && bus.imagotipo === 'none' && bus.simboloBt === 'none' && bus.expande === 'block', bus);

  await p.reload({ waitUntil:'domcontentloaded' });
  await p.waitForSelector('#hd:not([hidden])'); await p.waitForTimeout(700);
  confere('continua recolhido depois de recarregar',
    await p.evaluate(() => document.body.classList.contains('lt-recolhida')));

  const vooVisivel = async (r) => { await quieto(p); return p.evaluate(r => {
    const s = document.querySelector(`#lt-nav .lt-sec[data-r="${r}"] > .lt-sub`);
    const cs = getComputedStyle(s), b = s.getBoundingClientRect(), v = s.firstElementChild.getBoundingClientRect();
    const i = document.querySelector(`#lt-nav .lt-sec[data-r="${r}"] .lt-item`).getBoundingClientRect();
    return { visivel: cs.visibility === 'visible' && +cs.opacity > .9,
             left: Math.round(b.left), top: Math.round(v.top), bottom: Math.round(v.bottom),
             topoDoIcone: Math.round(i.top), alto: innerHeight };
  }, r); };
  await p.hover('#lt-nav .lt-sec[data-r="agenda"] .lt-item');
  let v = await vooVisivel('agenda');
  confere('mouse no ícone da Agenda abre o voo ao lado do trilho, na altura dele',
    v.visivel && v.left >= 68 && Math.abs(v.top - v.topoDoIcone) <= 6, v);
  await p.hover('#lt-nav .lt-sec[data-r="agenda"] .lt-filho[data-sub="config"]');
  await p.click('#lt-nav .lt-sec[data-r="agenda"] .lt-filho[data-sub="config"]');
  await p.waitForTimeout(700);
  confere('o subitem do voo navega', await p.evaluate(() => location.hash) === '#/agenda/config');
  await p.mouse.move(900, 500);
  confere('tirar o mouse fecha o voo (o clique não o prende aberto)', !(await vooVisivel('agenda')).visivel);

  await p.hover('#lt-nav .lt-sec[data-r="admin"] .lt-item');
  v = await vooVisivel('admin');
  confere('o voo do último espaço sobe para caber na tela', v.visivel && v.bottom <= v.alto && v.top >= 0, v);
  await p.mouse.move(900, 500); await quieto(p);

  /* janela baixa: a lista do trilho rola, e o último espaço continua ao
     alcance — antes ele ficava escondido atrás do pé do menu */
  await p.setViewportSize({ width:1440, height:520 });
  await p.hover('#lt-nav .lt-sec[data-r="admin"] .lt-item', { timeout:5000 });
  v = await vooVisivel('admin');
  const baixa = await p.evaluate(() => {
    const voo = document.querySelector('#lt-nav .lt-sec[data-r="admin"] .lt-voo'), b = voo.getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), alto: innerHeight,
             rola: voo.scrollHeight > voo.clientHeight };
  });
  confere('em janela baixa o último espaço é alcançável e o voo rola por dentro',
    v.visivel && baixa.top >= 0 && baixa.bottom <= baixa.alto && baixa.rola, { v, baixa });
  await p.mouse.move(900, 300);
  await p.setViewportSize({ width:1440, height:960 }); await quieto(p);

  /* pelo teclado: Tab a partir da busca chega à Agenda, o primeiro espaço */
  await p.focus('#busca-abre');
  await p.keyboard.press('Tab');
  const foco = await p.evaluate(() => document.activeElement.closest('.lt-sec')?.dataset.r);
  v = await vooVisivel('agenda');
  confere('Tab no trilho abre o voo da seção focada', foco === 'agenda' && v.visivel, { foco, v });
  await p.keyboard.press('Tab');
  confere('e o Tab seguinte entra nos subitens',
    await p.evaluate(() => document.activeElement.classList.contains('lt-filho')));

  await p.click('#lt-recolher'); await quieto(p);
  confere('expandir de novo volta aos 252px',
    await p.evaluate(() => Math.round(document.getElementById('hd').getBoundingClientRect().width)) === 252);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- tela estreita sem escolha salva ---------- */
{
  console.log('\nTela estreita (1180px)');
  const { ctx, p } = await abrir({ vp:{ width:1180, height:800 } });
  confere('sem escolha salva, começa recolhido',
    await p.evaluate(() => document.body.classList.contains('lt-recolhida')));
  confere('sem rolagem horizontal (1180px)', await semRolagemLateral(p));
  await ir(p, '#/atividades', 1000);
  confere('o quadro cabe sem rolagem horizontal (1180px, trilho)', await semRolagemLateral(p));
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ vp:{ width:1180, height:800 }, menu:'aberto' });
  confere('mas respeita quem escolheu aberto',
    !(await p.evaluate(() => document.body.classList.contains('lt-recolhida'))));
  await ctx.close();
}

/* ---------- redimensionar ---------- */
/* A margem do conteúdo só anima no clique de recolher. Se animasse ao
   cruzar os 900px, no meio do caminho o conteúdo ficaria estreito
   demais e transbordaria para o lado. */
console.log('\nRedimensionar');
{
  const { ctx, p } = await abrir({ hash:'#/atividades/ORT', menu:'aberto' });
  await p.setViewportSize({ width:390, height:844 });
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const r = await p.evaluate(() => ({
    rola: document.documentElement.scrollWidth - window.innerWidth,
    margem: Math.round(document.getElementById('main').getBoundingClientRect().left),
    anima: document.getAnimations().filter(a => a instanceof CSSTransition
      && ['margin-left', 'width'].includes(a.transitionProperty)).length }));
  confere('cruzar os 900px não anima a margem nem cria rolagem lateral',
    r.rola <= 0 && r.margem === 0 && r.anima === 0, r);
  await ctx.close();
}

/* ---------- 6: celular ---------- */
console.log('\nCelular (390px)');
{
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/agenda' });
  const fechado = await p.evaluate(() => ({
    topo: getComputedStyle(document.getElementById('topo-m')).display,
    fora: document.getElementById('hd').getBoundingClientRect().right <= 0,
    inerte: document.getElementById('hd').inert,
    sino: !document.getElementById('sino-m').hidden }));
  confere('barra de topo à mostra, gaveta fora da tela e inerte, sino no topo',
    fechado.topo === 'flex' && fechado.fora && fechado.inerte && fechado.sino, fechado);
  confere('sem rolagem horizontal (celular)', await semRolagemLateral(p));
  await p.click('#burger'); await quieto(p);
  const aberta = await p.evaluate(() => ({
    classe: document.body.classList.contains('menu-open'),
    dentro: document.getElementById('hd').getBoundingClientRect().left >= 0,
    inerte: document.getElementById('hd').inert,
    aria: document.getElementById('burger').getAttribute('aria-expanded'),
    foco: document.activeElement.closest('#hd') !== null,
    recolher: getComputedStyle(document.getElementById('lt-recolher')).display }));
  confere('o botão abre a gaveta, com o foco dentro dela',
    aberta.classe && aberta.dentro && !aberta.inerte && aberta.aria === 'true' && aberta.foco, aberta);
  confere('na gaveta não existe "recolher"', aberta.recolher === 'none', aberta);
  await p.keyboard.press('Escape'); await quieto(p);
  confere('Esc fecha e devolve o foco ao botão',
    await p.evaluate(() => !document.body.classList.contains('menu-open')
      && document.getElementById('hd').inert && document.activeElement.id === 'burger'));
  await p.click('#burger'); await p.waitForTimeout(400);
  await p.click('#lt-nav .lt-sec[data-r="agenda"] .lt-filho[data-sub="config"]');
  await p.waitForTimeout(700);
  confere('escolher um subitem navega e fecha a gaveta',
    await p.evaluate(() => location.hash === '#/agenda/config' && !document.body.classList.contains('menu-open')));
  await p.click('#lt-veu', { force:true }).catch(() => {});
  await p.click('#burger'); await p.waitForTimeout(400);
  await p.mouse.click(370, 500); await p.waitForTimeout(350);
  confere('tocar fora da gaveta fecha', !(await p.evaluate(() => document.body.classList.contains('menu-open'))));
  await p.click('#sino-m'); await p.waitForTimeout(250);
  const sn = await p.evaluate(() => { const r = document.getElementById('sino-painel').getBoundingClientRect();
    return { visivel: !document.getElementById('sino-painel').hidden, dentro: r.left >= 0 && r.right <= innerWidth }; });
  confere('o sino do topo abre as notificações dentro da tela', sn.visivel && sn.dentro, sn);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- tema: claro ou escuro ---------- */
console.log('\nTema');
{
  const { ctx, p, erros } = await abrir({ hash:'#/arquivos' });
  await p.waitForSelector('.arq-tab');
  const t0 = await p.evaluate(() => ({ tema: document.documentElement.dataset.tema || 'escuro',
    fundo: getComputedStyle(document.body).backgroundColor, rot: document.getElementById('lt-tema').getAttribute('aria-label') }));
  confere('começa no escuro, o da marca, e o seletor oferece o claro',
    t0.tema === 'escuro' && t0.fundo === 'rgb(5, 8, 7)' && t0.rot === 'Usar o tema claro', t0);
  await p.click('#lt-tema'); await p.waitForTimeout(250);
  const t1 = await p.evaluate(() => ({ tema: document.documentElement.dataset.tema, salvo: localStorage.getItem('nd.tema'),
    fundo: getComputedStyle(document.body).backgroundColor, rot: document.getElementById('lt-tema').getAttribute('aria-label'),
    meta: document.querySelector('meta[name="theme-color"]').content }));
  confere('o seletor troca para o claro e guarda a escolha',
    t1.tema === 'claro' && t1.salvo === 'claro' && t1.fundo === 'rgb(232, 237, 235)' && t1.rot === 'Usar o tema escuro'
    && t1.meta === '#E8EDEB', t1);
  /* legível: o texto de cada token, sobre o fundo que ele tem de fato.
     Trocar o tema dispara as transições de cor (o item do menu tem
     color .15s): medir no meio delas leria o texto do escuro, #9AA5A1,
     sobre o papel — 2,4:1 —, e o número mudaria a cada rodada. */
  await quieto(p);
  const cont = await p.evaluate(() => {
    const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
    const lum = c => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
      return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
    const sobre = (c, base) => { const a = c.length === 4 ? c[3] : 1; return base.map((v, i) => v * (1 - a) + c[i] * a); };
    const fundo = el => { const camadas = [];
      for (let e = el; e; e = e.parentElement){ const c = rgb(getComputedStyle(e).backgroundColor);
        if (c.length === 3 || c[3] > 0){ camadas.push(c); if (c.length === 3 || c[3] >= 1) break; } }
      return camadas.reverse().reduce((b, c) => sobre(c, b), rgb(getComputedStyle(document.body).backgroundColor).slice(0, 3)); };
    const amostras = { 'título': 'main h1', 'texto de apoio': '.cab .cab-lead', 'rótulo (dim)': '.cab .eyebrow',
      'item do menu': '#lt-nav .lt-item .lt-rot', 'código': '.arq-tab .cod', 'subtítulo da linha': '.arq-tab .sub',
      'quem mexeu': '.arq-tab .arq-quem', 'classe controlado': '.arq-cls.controlado', 'status ativo': '.pill.p-ok',
      'link secundário': '.nav1 a:not(.on)', 'frase da estrutura': '.arq-leg .fr',
      'rótulo de campo': '.fld label' };
    return Object.entries(amostras).map(([nome, sel]) => { const el = document.querySelector(sel); if (!el) return { nome, falta: true };
      const f = fundo(el), t = sobre(rgb(getComputedStyle(el).color), f), [a, b] = [lum(t), lum(f)].sort((x, y) => y - x);
      return { nome, r: Math.round((a + .05) / (b + .05) * 100) / 100 }; });
  });
  confere('no claro, o texto de cada token lê — 4,5:1 ou mais sobre o fundo real',
    cont.every(c => !c.falta && c.r >= 4.5), cont);
  /* a banda de destaque continua escura: dentro dela, cada token que o
     bloco claro troca tem de voltar ao valor exato do escuro */
  const ilha = await p.evaluate(() => {
    const nomes = [...document.styleSheets].flatMap(f => { try { return [...f.cssRules]; } catch(e){ return []; } })
      .filter(r => r.selectorText === ':root[data-tema="claro"]')
      .flatMap(r => [...r.style].filter(k => k.startsWith('--'))).concat('--line', '--line2');
    const el = document.createElement('div'); el.className = 'sl-destaque'; document.body.append(el);
    const cs = getComputedStyle(el), naIlha = Object.fromEntries(nomes.map(k => [k, cs.getPropertyValue(k).trim()]));
    const cor = cs.color; el.remove();
    delete document.documentElement.dataset.tema;
    const cr = getComputedStyle(document.documentElement);
    const dif = nomes.filter(k => naIlha[k] !== cr.getPropertyValue(k).trim()).map(k => [k, naIlha[k], cr.getPropertyValue(k).trim()]);
    document.documentElement.dataset.tema = 'claro';
    return { n: nomes.length, cor, dif };
  });
  confere(`no claro, a banda de destaque volta os ${ilha.n} tokens de tema aos do escuro`,
    ilha.n > 40 && !ilha.dif.length && ilha.cor === 'rgb(232, 237, 235)', ilha);
  /* logo em <img> é pintada de branco no escuro — no papel, some; no claro vira tinta */
  const logos = await p.evaluate(() => {
    const d = document.createElement('div');
    d.innerHTML = '<div class="login"><div class="lg"><img class="lt-imagotipo" alt=""></div></div><div class="ft-grid"><img class="lt-imagotipo" alt=""></div>';
    document.body.append(d);
    aplicarTema('claro'); const f = [...d.querySelectorAll('img')].map(i => ({filtro:getComputedStyle(i).filter,src:i.src})); d.remove(); return f;
  });
  confere('as logos usam o desenho preto no claro, sem inversão',
    logos.every(x => x.filtro==='none' && x.src.endsWith('/logo-imagotipo-black.png')), logos);
  await p.reload({ waitUntil:'domcontentloaded' });
  await p.waitForSelector('#hd:not([hidden])'); await p.waitForTimeout(500);
  confere('recarregar mantém o claro — e o <head> o aplica antes de a página aparecer',
    await p.evaluate(() => window.__temaAoAbrirBody) === 'claro', await p.evaluate(() => window.__temaAoAbrirBody));
  await p.click('#lt-recolher'); await quieto(p);
  await p.hover('#hd .lt-conta .lt-item'); await p.waitForTimeout(250);
  confere('com o menu recolhido, o tema está no voo da conta', (await p.textContent('#lt-tema-voo')).trim() === 'Tema escuro');
  await p.click('#lt-tema-voo'); await p.waitForTimeout(250);
  confere('e volta ao escuro por ali', await p.evaluate(() => !document.documentElement.dataset.tema
    && localStorage.getItem('nd.tema') === 'escuro' && getComputedStyle(document.body).backgroundColor === 'rgb(5, 8, 7)'));
  await p.click('#lt-recolher'); await quieto(p);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 2: por papel ---------- */
console.log('\nPor papel');
for (const [papel, esperado] of [
  ['leitura', { admin:null, quadroPessoal:false, selecao:false }],
  ['selecao', { admin:'Todos os painéis|E-mails|Relatórios', quadroPessoal:false, selecao:true }],
  ['pessoal', { admin:17, quadroPessoal:true, selecao:true }]   // 17 com o Onboarding (2.19.1, T3)
]){
  const { ctx, p } = await abrir({ stub: stubDe(papel) });
  const adm = await secao(p, 'admin'), eq = await secao(p, 'equipe'), sel = await secao(p, 'selecao');
  /* nove abas desde a 2.19.1 (Trainees, ficha T2) */
  confere(`${papel}: Seleção ${esperado.selecao ? 'aparece, com as nove abas' : 'não aparece'}`,
    esperado.selecao ? sel?.filhos.length === 9 : sel === null, sel?.filhos ?? null);
  const okAdm = esperado.admin === null ? adm === null
    : typeof esperado.admin === 'number' ? adm?.filhos.length === esperado.admin
    : adm?.filhos.join('|') === esperado.admin;
  confere(`${papel}: Administração ${esperado.admin === null ? 'não aparece' : 'mostra só o que o papel abre'}`,
    okAdm, adm?.filhos ?? null);
  confere(`${papel}: "Quadro de pessoal" ${esperado.quadroPessoal ? 'aparece' : 'não aparece'} em Equipe`,
    eq.filhos.includes('Quadro de pessoal') === esperado.quadroPessoal, eq.filhos);
  const servicos = await secao(p, 'servicos');
  confere(`${papel}: reporte não aparece sem liderança`,
    !servicos.filhos.includes('Reporte semanal') && !eq.filhos.includes('Reporte semanal'), servicos);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exitCode = falhas ? 1 : 0;
