/* A casca (3.0.0): a barra do alto, o menu, a gaveta e o tema.
   Reescrito para a navegação em dez lugares e três blocos. O que o teste
   da 2.x conferia continua conferido, menos o que deixou de existir de
   propósito: as setas de abrir seção, o voo do trilho e o sino em painel.
   Confere, com asserção (sai com código 1 se algo falhar):
     Aberto   — as medidas, os blocos e os lugares na ordem, o ícone de
                cada um; só o lugar aberto mostra o que há dentro dele;
     Aceso    — em cada endereço, novo ou antigo, um item aceso e um só;
     Contagem — o número da Caixa no menu, na barra do alto e no celular;
     Recolher — 68 px, ícones no eixo, o nome em dica, a escolha que fica
                salva e volta ao recarregar, e o que há dentro de cada
                lugar ainda ao alcance;
     Janelas  — 1179 px começa fino; cruzar os 900 px não anima;
     Celular  — a gaveta (inerte fechada, foco, Esc, véu), os atalhos do
                pé e o alvo de toque de 44 px;
     Tema     — claro no começo, a escolha salva e aplicada antes de a
                página aparecer, 4,5:1 no texto da casca nos dois temas;
     Papel    — o que cada papel vê e o que não vê.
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
async function abrir({ vp = { width:1440, height:960 }, hash = '#/', stub = stubAdmin, menu, tema, toque = false } = {}){
  const ctx = await nav.newContext({ viewport:vp, hasTouch:toque, isMobile:toque });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route('**/fonts.googleapis.com/**', r => r.abort());
  await p.route('**/raw.githubusercontent.com/**', r => r.abort());
  /* só na primeira vez: ao recarregar, vale o que o portal guardou */
  await p.addInitScript(([m, t]) => { try { if (sessionStorage.getItem('posto')) return; sessionStorage.setItem('posto', '1');
    if (m) localStorage.setItem('nd.menu', m); if (t) localStorage.setItem('nd.tema', t); localStorage.setItem('nd.arq.visao', 'lista'); } catch(e){} }, [menu, tema]);
  /* o tema no instante em que o <body> nasce: se já está lá, a página não pisca */
  await p.addInitScript(() => new MutationObserver((m, o) => { if (document.body){
    window.__temaAoAbrirBody = document.documentElement.dataset.tema; o.disconnect(); } }).observe(document, { childList:true, subtree:true }));
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(700);
  return { ctx, p, erros };
}
const ir = async (p, hash, espera = 650) => { await p.evaluate(h => location.hash = h, hash); await p.waitForTimeout(espera); };
const onde = p => p.evaluate(() => location.hash);
const aceso = p => p.evaluate(() => [...document.querySelectorAll('#lt-nav [aria-current="page"]')].filter(a => a.getClientRects().length).map(a => (a.querySelector('.rot') || a).firstChild.textContent.trim()));
const abertos = p => p.evaluate(() => [...document.querySelectorAll('#lt-nav .n-filhos')].filter(x => x.getClientRects().length).map(x => x.closest('.lt-sec').dataset.k));
const arvore = p => p.evaluate(() => [...document.querySelectorAll('#lt-nav .n-bloco')].map(b => ({ nome:b.getAttribute('aria-label') || '',
  itens:[...b.querySelectorAll('.lt-sec')].map(s => ({ rot:s.querySelector('.rot').textContent, icone:s.querySelector('.n-espaco svg')?.innerHTML.length || 0,
    filhos:[...s.querySelectorAll('.n-filhos a')].map(a => a.firstChild.textContent.trim()) })) })));
const filhosDe = (arv, rot) => arv.flatMap(b => b.itens).find(i => i.rot === rot)?.filhos ?? null;
const semRolagemLateral = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const caixa = (p, s) => p.evaluate(s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null;
  const r = e.getBoundingClientRect(); return { l:Math.round(r.left), t:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height) }; }, s);
/* espera as transições pararem: medir no meio delas dá um número por rodada */
const quieto = p => p.waitForFunction(() => document.getAnimations().filter(a => a instanceof CSSTransition).length === 0, null, { timeout:4000 }).catch(() => {});
/* o contraste do texto à vista dentro de um seletor, sobre o que está de fato atrás dele: o texto fica
   transparente, a tela é fotografada, e o fundo é a média dos pixels da caixa de cada texto. */
async function contraste(p, raizes){
  await p.evaluate(raizes => { window.__txt = raizes.flatMap(s => [...document.querySelectorAll(s + ',' + s + ' *')]).filter(el => {
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      return [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && r.width > 2 && r.height > 2 && r.top >= 0 && r.bottom <= innerHeight && cs.visibility === 'visible' && +cs.opacity > 0 && !el.closest('.sr,[aria-hidden="true"]'); })
      .map(el => { const r = el.getBoundingClientRect(); return { t:el.textContent.trim().slice(0, 28), cor:getComputedStyle(el).color, x:r.left, y:r.top, w:r.width, h:r.height }; });
    const st = document.createElement('style'); st.id = 'sem-texto'; st.textContent = '*{color:transparent!important;-webkit-text-fill-color:transparent!important;transition:none!important}svg{visibility:hidden!important}'; document.head.append(st); }, raizes);
  await p.waitForTimeout(80);
  const foto = (await p.screenshot()).toString('base64');
  return p.evaluate(async foto => { document.getElementById('sem-texto').remove();
    const img = new Image(); img.src = 'data:image/png;base64,' + foto; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently:true }); g.drawImage(img, 0, 0); const k = img.width / innerWidth;
    const lum = c => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
    const l = window.__txt.map(e => { const d = g.getImageData(e.x * k, e.y * k, Math.max(1, e.w * k), Math.max(1, e.h * k)).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) m[q] += d[i + q];
      const f = m.map(v => v / (d.length / 4)), cor = e.cor.match(/[\d.]+/g).map(Number), a = cor[3] ?? 1, tx = f.map((v, i) => v * (1 - a) + cor[i] * a), [x, y] = [lum(tx), lum(f)].sort((x, y) => y - x);
      return { t:e.t, r:Math.round((x + .05) / (y + .05) * 100) / 100 }; }).sort((a, b) => a.r - b.r);
    return { n:l.length, piores:l.filter(a => a.r < 4.5).slice(0, 6) }; }, foto);
}

/* ---------- 1: aberto ---------- */
console.log('\nAberto (admin, 1440 px)');
{
  const { ctx, p, erros } = await abrir();
  const hd = await caixa(p, '#hd'), topo = await caixa(p, '#topo'), main = await caixa(p, '#main'), ft = await caixa(p, '#ft');
  confere('a barra do alto tem 64 px e ocupa a largura', topo.t === 0 && topo.h === 64 && topo.w >= 1425, topo);
  confere('o menu começa embaixo dela, com 236 px', hd.t === 64 && hd.l === 0 && hd.w === 236, hd);
  confere('o conteúdo e o rodapé começam depois do menu, alinhados', main.l >= 236 && main.l === ft.l, { main, ft });
  confere('sem rolagem horizontal', await semRolagemLateral(p));
  confere('na barra: recolher, a marca, a busca, os avisos, o tema e a conta; o botão da gaveta não',
    (await Promise.all(['#lt-recolher', '#lt-marca', '#busca-abre', '#topo-avisos', '#topo-tema', '#lt-conta'].map(s => caixa(p, s)))).every(Boolean) && !(await caixa(p, '#burger')));
  confere('cada botão da barra tem nome', await p.evaluate(() => [...document.querySelectorAll('#topo button, #topo a')].every(b => (b.getAttribute('aria-label') || b.textContent).trim().length > 2)));
  const arv = await arvore(p);
  confere('três blocos, com os lugares na ordem', JSON.stringify(arv.map(b => [b.nome, b.itens.map(i => i.rot).join('|')])) === JSON.stringify([
    ['Meu dia', 'Início|Caixa|Agenda|Atividades|Acompanhamento'], ['Equipe', 'Solicitações|Pessoas|Acessos|Diretório Ativo|Recursos|Projetos'], ['Gestão', 'Gestão']]), arv);
  confere('todo lugar tem ícone', arv.flatMap(b => b.itens).every(i => i.icone > 20), arv);
  confere('Atividades lista as da pessoa, os quadros dos grupos dela e a carga', filhosDe(arv, 'Atividades').join('|') === 'Minhas|Órtese|Carga da equipe', filhosDe(arv, 'Atividades'));
  confere('no Início, nenhum lugar aberto', (await abertos(p)).length === 0, await abertos(p));
  await p.click('#lt-nav [data-k="agenda"] .n-espaco'); await p.waitForTimeout(700);
  confere('clicar num lugar vai para ele e mostra o que há dentro', await onde(p) === '#/agenda' && (await abertos(p)).join() === 'agenda', await abertos(p));
  await p.click('#lt-nav [data-k="agenda"] .n-filhos a[href="#/agenda/config"]'); await p.waitForTimeout(700);
  confere('o de dentro leva à tela', await onde(p) === '#/agenda/config');
  await ir(p, '#/atividades/ORT');
  confere('ao sair, a Agenda fecha e Atividades abre', (await abertos(p)).join() === 'atividades', await abertos(p));
  await p.click('#lt-marca'); await p.waitForTimeout(250);
  const plat = await p.evaluate(() => [...document.querySelectorAll('.n-menu [role^="menuitem"]')].map(x => x.textContent.trim()));
  confere('a marca abre as plataformas, com o Studio para quem pode', ['SOMA', 'Studio', 'Brand', 'Auth'].every(n => plat.some(t => t.startsWith(n))), plat);
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  confere('Esc fecha e devolve o foco à marca', await p.evaluate(() => document.activeElement.id) === 'lt-marca');

  /* cada endereço acende um item, e um só. O antigo leva ao novo. */
  const errados = [];
  for (const [h, firma, item] of [
    ['', '#/', 'Início'], ['caixa', '#/caixa', 'Para decidir'], ['caixa/avisos', '#/caixa/avisos', 'Avisos'],
    ['agenda/mes', '#/agenda/mes', 'Calendário'], ['calendario', '#/agenda', 'Calendário'], ['atividades/ORT', '#/atividades/ORT', 'Órtese'], ['atividades/carga', '#/atividades/carga', 'Carga da equipe'],
    ['pedidos', '#/pedidos', 'Nova solicitação'], ['servicos', '#/pedidos', 'Nova solicitação'], ['servicos/declaracao', '#/servicos/declaracao', 'Nova solicitação'], ['servicos/ouvidoria', '#/pedidos/novo/ouvidoria', 'Nova solicitação'], ['servicos/solicitacoes', '#/pedidos/meus', 'Minhas solicitações'],
    ['pessoas', '#/pessoas', 'Diretório'], ['equipe/4', '#/pessoas/4', 'Diretório'], ['quadro', '#/pessoas', 'Diretório'], ['equipe', '#/pessoas/organograma', 'Organograma'], ['organizacao', '#/pessoas/organograma', 'Organograma'],
    ['equipe/presenca', '#/pessoas/presenca', 'Presença'], ['agenda/presenca', '#/pessoas/presenca', 'Presença'], ['treinamentos', '#/treinamentos', 'Treinamentos'], ['feed', '#/pessoas/publicacoes', 'Publicações'],
    ['acessos', '#/acessos', 'Meus acessos'], ['servicos/cofre', '#/acessos/cofre', 'Cofre de senhas'],
    ['arquivos', '#/arquivos', 'Arquivos'], ['informacoes', '#/arquivos', 'Arquivos'], ['patrimonio', '#/patrimonio', 'Patrimônio'], ['recursos', '#/biblioteca', 'Biblioteca'], ['brand', '#/marca', 'Marca'], ['assinatura', '#/marca/assinatura', 'Marca'],
    ['projetos', '#/projetos', 'Carteira'], ['projetos/NEBULA', '#/projetos/NEBULA', 'Carteira'], ['projetos/trabalhos', '#/projetos/trabalhos', 'Trabalhos'], ['okrs/OE1', '#/projetos/objetivos/OE1', 'Objetivos'],
    ['admin', '#/admin', 'Painel'], ['admin/contas', '#/acessos/contas', 'Contas'], ['auditoria', '#/acessos/registro', 'Registro'], ['admin/relatorios', '#/admin/relatorios', 'Relatórios'], ['selecao/candidatos', '#/selecao/candidatos', 'Seleção'],
    ['servicos/newsletter', '#/servicos/newsletter', 'Comunicação'], ['servicos/reporte', '#/acompanhamento/reporte', 'Ferramentas'], ['acompanhamento/gestao/reporte', '#/acompanhamento/gestao/reporte', 'Ferramentas']]){
    await ir(p, '#/' + h);
    const a = await aceso(p), o = await onde(p), ab = await abertos(p);
    if (o !== firma || a.join() !== item || ab.length > 1) errados.push({ h, o, a, ab }); }
  confere('em cada endereço, novo ou antigo, um item aceso e um só', !errados.length, errados);
  await ir(p, '#/pedidos/meus');
  await p.focus('#lt-nav a[href="#/pedidos/meus"]'); await p.evaluate(() => contar({ decidir:3, fazer:2, avisos:7 }));
  confere('redesenhar o menu não tira o foco de quem anda pelo teclado', await p.evaluate(() => document.activeElement.getAttribute('href')) === '#/pedidos/meus');
  confere('a Caixa conta o que decidir e o que fazer, não os avisos', (await p.textContent('#lt-nav [data-k="caixa"] .n-espaco .n-n')).trim() === '5');
  /* carregado sem a 3.0.0 no banco, o portal segue: nenhuma tela pode parar com erro */
  confere('sem erro de página em nenhum endereço', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 2: recolhido ---------- */
console.log('\nRecolher');
{
  const { ctx, p, erros } = await abrir();
  await p.click('#lt-recolher'); await p.waitForTimeout(350); await quieto(p);
  confere('vira trilho de 68 px, e a escolha fica salva', (await caixa(p, '#hd')).w === 68 && await p.evaluate(() => localStorage.getItem('nd.menu')) === 'recolhido', await caixa(p, '#hd'));
  confere('o botão passa a dizer "Abrir o menu"', await p.evaluate(() => { const b = document.getElementById('lt-recolher'); return b.getAttribute('aria-label') === 'Abrir o menu' && b.getAttribute('aria-expanded') === 'false'; }));
  confere('o conteúdo ocupa o espaço que sobrou', (await caixa(p, '#main')).l < 100, await caixa(p, '#main'));
  const itens = await p.evaluate(() => [...document.querySelectorAll('#lt-nav .n-espaco')].map(a => { const r = a.getBoundingClientRect(), i = a.querySelector('svg').getBoundingClientRect(); return { w:Math.round(r.width), eixo:Math.round(i.left + i.width / 2) }; }));
  confere('todo item cabe no trilho, com os ícones no mesmo eixo', itens.every(i => i.w <= 48 && i.eixo === itens[0].eixo), itens);
  confere('sem rolagem horizontal', await semRolagemLateral(p));
  /* o nome que o leitor de tela recebe, do próprio navegador: o rótulo escondido com display:none não conta, a dica também não */
  const nomes = await p.locator('#lt-nav').ariaSnapshot();
  confere('o nome continua lido por quem não vê', ['Início', 'Caixa', 'Agenda', 'Projetos'].every(n => new RegExp(`link "${n}`).test(nomes)), nomes.split('\n').filter(l => /link/.test(l)).slice(0, 4));
  await p.hover('#lt-nav [data-k="agenda"] .n-espaco'); await p.waitForTimeout(600);
  confere('o mouse mostra o nome do lugar ao lado', await p.evaluate(() => { const d = document.querySelector('.n-dica'); return d?.textContent === 'Agenda' && d.getBoundingClientRect().left >= 60; }));
  await p.mouse.move(900, 500);
  await ir(p, '#/pessoas');
  confere('recolhido, quem acende é o lugar', (await aceso(p)).join() === 'Pessoas', await aceso(p));
  /* na 2.x o voo do trilho mostrava os subitens. Sem ele, o que há dentro de um lugar precisa de outro caminho à vista. */
  const semCaminho = [];
  for (const [h, dentro] of [['pessoas', ['#/pessoas/organograma', '#/pessoas/presenca', '#/treinamentos']], ['acessos', ['#/acessos/cofre', '#/acessos/sistemas']],
    ['arquivos', ['#/patrimonio', '#/biblioteca', '#/marca']], ['projetos', ['#/projetos/trabalhos', '#/projetos/objetivos']], ['pedidos', ['#/pedidos/meus']], ['admin', ['#/selecao', '#/admin/relatorios']]]){
    await ir(p, '#/' + h, 800); await p.hover(`#lt-nav [data-casa] >> nth=0`); await p.hover(`#lt-nav .n-espaco.aberto`).catch(() => {}); await p.waitForTimeout(450);
    const faltam = await p.evaluate(d => d.filter(x => ![...document.querySelectorAll(`a[href="${x}"]`)].some(a => a.getClientRects().length && getComputedStyle(a).visibility === 'visible')), dentro);
    if (faltam.length) semCaminho.push([h, ...faltam]); await p.mouse.move(900, 500); }
  confere('recolhido, o que há dentro de cada lugar continua ao alcance', !semCaminho.length, semCaminho);
  await p.reload({ waitUntil:'domcontentloaded' }); await p.waitForSelector('#topo:not([hidden])'); await p.waitForTimeout(700);
  confere('continua recolhido depois de recarregar', (await caixa(p, '#hd')).w === 68, await caixa(p, '#hd'));
  if ((await caixa(p, '#hd')).w === 68){ await p.click('#lt-recolher'); await p.waitForTimeout(350); await quieto(p); }
  confere('abrir de novo volta aos 236 px', (await caixa(p, '#hd')).w === 236);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 3: janelas ---------- */
console.log('\nJanelas');
{
  const { ctx, p } = await abrir({ vp:{ width:1179, height:800 }, hash:'#/atividades/ORT' });
  confere('1179 px sem escolha salva: começa recolhido', (await caixa(p, '#hd')).w === 68, await caixa(p, '#hd'));
  confere('o quadro cabe sem rolagem horizontal da página', await semRolagemLateral(p));
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ vp:{ width:1179, height:800 }, menu:'aberto' });
  confere('mas respeita quem escolheu aberto', (await caixa(p, '#hd')).w === 236);
  await ctx.close();
}
{
  /* a largura do menu só anima no clique: se animasse ao cruzar os 900 px, o conteúdo transbordaria no caminho */
  const { ctx, p } = await abrir({ hash:'#/atividades/ORT', menu:'aberto' });
  await p.setViewportSize({ width:390, height:844 });
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const r = await p.evaluate(() => ({ rola:document.documentElement.scrollWidth - innerWidth, l:Math.round(document.getElementById('main').getBoundingClientRect().left),
    anima:document.getAnimations().filter(a => a instanceof CSSTransition && ['margin-left', 'width', 'grid-template-columns'].includes(a.transitionProperty)).length }));
  confere('cruzar os 900 px não anima a largura nem cria rolagem lateral', r.rola <= 0 && r.l <= 16 && r.anima === 0, r);
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ vp:{ width:1440, height:420 }, hash:'#/admin' });
  const u = await p.evaluate(() => { const a = document.querySelector('#lt-nav [aria-current="page"]').getBoundingClientRect(), n = document.getElementById('lt-nav').getBoundingClientRect(); return { a:Math.round(a.bottom), n:Math.round(n.bottom) }; });
  confere('em janela baixa, a lista do menu rola até o item aceso', u.a <= u.n + 1, u);
  await ctx.close();
}

/* ---------- 4: celular ---------- */
console.log('\nCelular (390 px)');
{
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/agenda', toque:true });
  const estado = () => p.evaluate(() => { const h = document.getElementById('hd'), b = document.getElementById('burger'); return { dentro:h.getBoundingClientRect().left >= 0, inerte:h.inert,
    aria:b.getAttribute('aria-expanded'), nome:b.getAttribute('aria-label'), foco:!!document.activeElement.closest('#hd'), noBotao:document.activeElement === b }; });
  const f = await estado();
  confere('fechada, a gaveta fica fora da tela e inerte', !f.dentro && f.inerte && f.aria === 'false', f);
  confere('sem rolagem horizontal', await semRolagemLateral(p));
  confere('na barra: o menu, a marca, a busca e a conta', (await Promise.all(['#burger', '#lt-marca', '#busca-abre', '#lt-conta'].map(s => caixa(p, s)))).every(Boolean) && !(await caixa(p, '#lt-recolher')));
  const pe = await p.evaluate(() => [...document.querySelectorAll('#pe-m a')].map(a => a.firstChild.nextSibling.textContent.trim()));
  confere('no pé, os cinco atalhos, com a Agenda acesa', pe.join('|') === 'Início|Caixa|Solicitar|Agenda|Pessoas'
    && await p.evaluate(() => document.querySelector('#pe-m [aria-current="page"]')?.getAttribute('href')) === '#/agenda', pe);
  confere('o último conteúdo não fica embaixo do pé', await p.evaluate(() => { window.scrollTo(0, 1e6); const f = document.getElementById('ft').getBoundingClientRect(), b = document.getElementById('pe-m').getBoundingClientRect(); window.scrollTo(0, 0); return f.bottom <= b.top + 1; }));
  const baixos = () => p.evaluate(() => [...document.querySelectorAll('#topo button, #topo a, #pe-m a, #lt-nav a, .n-menu [role^="menuitem"]')].filter(a => a.getClientRects().length && getComputedStyle(a).visibility === 'visible')
    .map(a => ({ n:(a.getAttribute('aria-label') || a.textContent).trim().slice(0, 22), h:Math.round(a.getBoundingClientRect().height), w:Math.round(a.getBoundingClientRect().width) })).filter(a => a.h < 44 || a.w < 44));
  await p.click('#burger'); await p.waitForTimeout(400); await quieto(p);
  const a = await estado();
  confere('o botão abre a gaveta, com o foco dentro dela', a.dentro && !a.inerte && a.aria === 'true' && a.nome === 'Fechar o menu' && a.foco, a);
  confere('alvo de toque de 44 px na barra, no pé e na gaveta', !(await baixos()).length, await baixos());
  await p.keyboard.press('Escape'); await p.waitForTimeout(350);
  const e = await estado();
  confere('Esc fecha e devolve o foco ao botão', !e.dentro && e.inerte && e.noBotao, e);
  await p.click('#burger'); await p.waitForTimeout(400);
  await p.click('#lt-nav a[href="#/agenda/config"]'); await p.waitForTimeout(700);
  confere('escolher um lugar navega e fecha a gaveta', await onde(p) === '#/agenda/config' && !(await estado()).dentro);
  await p.click('#burger'); await p.waitForTimeout(400); await p.mouse.click(372, 500); await p.waitForTimeout(350);
  confere('tocar fora da gaveta fecha', !(await estado()).dentro);
  await p.click('#lt-conta'); await p.waitForTimeout(350);
  const m = await caixa(p, '.n-menu');
  confere('o menu da conta abre dentro da tela', m && m.l >= 0 && m.l + m.w <= 390, m);
  confere('e com alvo de toque de 44 px', !(await baixos()).length, await baixos());
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 5: tema ---------- */
console.log('\nTema');
{
  const { ctx, p, erros } = await abrir();
  const le = () => p.evaluate(() => ({ tema:document.documentElement.dataset.tema, salvo:localStorage.getItem('nd.tema'), fundo:getComputedStyle(document.body).backgroundColor,
    nome:document.getElementById('topo-tema').getAttribute('aria-label'), meta:document.querySelector('meta[name="theme-color"]').content, marca:getComputedStyle(document.querySelector('#lt-marca img')).filter }));
  const claro = await le();
  confere('começa no claro, a mesa em Pia, com a marca escura', claro.tema === 'claro' && claro.fundo === 'rgb(232, 237, 235)' && /brightness\(0\)/.test(claro.marca), claro);
  await quieto(p);
  const c1 = await contraste(p, ['#topo', '#hd', '#ft', '#main .n-cab', '#main .luz']);
  confere(`no claro, o texto da casca lê a 4,5:1 ou mais (${c1.n} textos)`, c1.n > 20 && !c1.piores.length, c1.piores);
  await p.click('#topo-tema'); await p.waitForTimeout(300); await quieto(p);
  const escuro = await le();
  confere('o botão troca para o escuro, guarda, e a barra do navegador acompanha', escuro.tema === 'escuro' && escuro.salvo === 'escuro' && escuro.fundo === 'rgb(5, 8, 7)'
    && escuro.nome === 'Mudar para o tema claro' && escuro.meta !== claro.meta && escuro.marca === 'none', escuro);
  const c2 = await contraste(p, ['#topo', '#hd', '#ft', '#main .n-cab', '#main .luz']);
  confere(`no escuro também (${c2.n} textos)`, c2.n > 20 && !c2.piores.length, c2.piores);
  await p.reload({ waitUntil:'domcontentloaded' }); await p.waitForSelector('#topo:not([hidden])'); await p.waitForTimeout(500);
  confere('recarregar mantém o escuro, e o <head> o aplica antes de a página aparecer', await p.evaluate(() => window.__temaAoAbrirBody) === 'escuro', await p.evaluate(() => window.__temaAoAbrirBody));
  await p.click('#lt-conta'); await p.waitForTimeout(300);
  const marcada = () => p.evaluate(() => [...document.querySelectorAll('.n-menu [role="menuitemradio"]')].filter(x => x.getAttribute('aria-checked') === 'true').map(x => x.textContent.trim()).join());
  confere('no menu da conta, a aparência na própria linha, com a escolha marcada', await marcada() === 'Escuro', await marcada());
  await p.locator('.n-menu [role="menuitemradio"]', { hasText:'Claro' }).click(); await p.waitForTimeout(300);
  confere('e volta ao claro por ali', (await le()).tema === 'claro' && (await le()).salvo === 'claro', await le());
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 6: por papel ---------- */
console.log('\nPor papel');
const DE_GESTOR = { 'Solicitações':['Atendimento', 'Fluxos de aprovação'], Pessoas:['Entradas e saídas'], Acessos:['Contas', 'Agentes', 'Revisões', 'Registro'] };
for (const [papel, gestao, gere] of [['leitura', null, false], /* 3.0.0: o Painel com os números é de quem administra; os ajustes viraram Configurações */ ['selecao', 'Seleção|Configurações', false], ['pessoal', 'Painel|Seleção|Relatórios|Configurações', true], ['lideranca', 'Seleção|Comunicação|Relatórios|Configurações', true]]){
  const { ctx, p } = await abrir({ stub:stubDe(papel) });
  const arv = await arvore(p), g = filhosDe(arv, 'Gestão');
  confere(`${papel}: Gestão ${gestao ? 'mostra só o que o papel abre' : 'não aparece'}`, gestao ? g?.join('|') === gestao : g === null && arv.length === 2, g);
  /* 3.1.0: o reporte é de toda pessoa com liderado, junto das ferramentas; a gestão não vai ao menu */
  confere(`${papel}: Acompanhamento traz as ferramentas, as reuniões e as ocorrências`, filhosDe(arv, 'Acompanhamento').join('|') === 'Ferramentas|Reuniões gerais|Ocorrências', filhosDe(arv, 'Acompanhamento'));
  const vistos = Object.entries(DE_GESTOR).flatMap(([l, fs]) => fs.filter(f => filhosDe(arv, l).includes(f)));
  /* contas_lista() só responde a admin e Depto. de Pessoal: a liderança não vê a porta que o banco fecha */
  const espera = Object.values(DE_GESTOR).flat().filter(f => gere && (f !== 'Contas' || papel === 'pessoal'));
  confere(`${papel}: o que é de quem gere ${gere ? 'aparece' : 'não aparece'} em Solicitações, Pessoas e Acessos`, vistos.join('|') === espera.join('|'), vistos);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exitCode = falhas ? 1 : 0;
