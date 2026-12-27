/* Relações institucionais (#/ri) e a indicação pelas Solicitações (#/servicos/indicar).
   Visão geral, mapa (pontos, relações desenhadas arrastando, resumo, filtros), tabela, quadro,
   ficha, formulário, missões, indicações, editais e o acesso só para NRO_RELAC e NRO_COORD_OFFICE. */
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
const stub = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0, checks = 0;
function confere(nome, ok, detalhe){ checks++; console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`); if (!ok) falhas++; }
async function abrir(hash, { celular = false, teste = { ri:true } } = {}){
  const ctx = await nav.newContext(celular ? { viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, deviceScaleFactor:2 } : { viewport:{ width:1280, height:900 } });
  ctx.setDefaultTimeout(10000);
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ contentType:'application/javascript', body:stub }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent|github\.com\/.*\.png|google\.com\/s2/, r => r.abort());
  /* o mapa sorteia onde cada ponto começa: com o sorteio fixo, o teste vê sempre o mesmo mapa */
  await p.addInitScript(() => { let n = 7; Math.random = () => (n = n * 16807 % 2147483647) / 2147483647; });
  await p.addInitScript(({ teste }) => { try { localStorage.setItem('nd.menu', 'recolhido'); localStorage.removeItem('ri.pos'); } catch(e){} if (teste) window.__teste = teste; }, { teste });
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  return { ctx, p, erros };
}
const fim = async ({ ctx, p, erros }) => {
  confere('sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  confere('sem erro de página', !erros.length, erros); await ctx.close();
};
const db = p => p.evaluate(() => window.__riDB);
const centro = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return { x:b.x + b.width / 2, y:b.y + b.height / 2 }; };

const texto = (p, sel) => p.locator(sel).first().innerText();
const pontos = p => p.locator('.ri-no:not(.fora)').evaluateAll(l => l.map(g => +g.dataset.id).sort().join());

try {
  console.log('Acesso');
  {
    const t = await abrir('#/ri', { teste:null }), { p } = t;
    await p.waitForTimeout(400);
    confere('quem não é de RI não vê Relações institucionais no menu', await p.locator('a[href="#/ri"]').count() === 0);
    confere('e o endereço volta ao início', !(await p.evaluate(() => location.hash)).startsWith('#/ri'));
    /* Serviços virou o catálogo de Solicitações: a indicação é um dos itens dele */
    await p.evaluate(() => { location.hash = '#/pedidos'; }); await p.waitForSelector('a[href="#/servicos/indicar"]');
    confere('no catálogo, qualquer membro vê "Indicar contato ou evento"', (await texto(p, 'a[href="#/servicos/indicar"]')).includes('Indicar contato ou evento'));
    await p.click('a[href="#/servicos/indicar"]'); await p.waitForSelector('#ind-form');
    await p.click('#ind-enviar');
    confere('pede o nome, no campo', (await texto(p, '#ind-nome-er')).includes('nome') && await p.evaluate(() => document.activeElement.id) === 'ind-nome');
    await p.fill('#ind-nome', 'Tio Joaquim'); await p.click('#ind-enviar');
    confere('pede o motivo, no campo', (await texto(p, '#ind-pq-er')).includes('motivo') && await texto(p, '#ind-nome-er') === '');
    await p.fill('#ind-pq', 'Investidor-anjo em saúde.'); await p.selectOption('#ind-funcao', 'investidor'); await p.check('#ind-sabe');
    await p.click('#ind-enviar'); await p.waitForSelector('#ind-minhas .n-item');
    const ult = (await db(p)).indicacoes[0];
    confere('a indicação vai com os dados', ult.dados.nome === 'Tio Joaquim' && ult.dados.funcao === 'investidor' && ult.dados.sabe === true);
    confere('e aparece em "Suas indicações"', (await texto(p, '#ind-minhas')).includes('Tio Joaquim') && (await texto(p, '#ind-minhas')).includes('Enviada'));
    await p.click('.n-escolha:has([name="ind-tipo"][value="evento"])'); await p.waitForSelector('#ind-data');
    await p.fill('#ind-nome', 'Demo Day'); await p.fill('#ind-pq', 'Investidores.'); await p.fill('#ind-link', 'javascript:x'); await p.click('#ind-enviar');
    confere('evento: a página precisa ser https', (await texto(p, '#ind-link-er')).includes('https'));
    await fim(t);
  }

  console.log('A visão geral');
  {
    const t = await abrir('#/ri'), { p } = t;
    await p.waitForSelector('#ri-passos');
    confere('o menu tem Relações institucionais', await p.locator('nav a[href="#/ri"]').count() >= 1);
    confere('as partes têm endereço próprio', (await p.locator('#main .n-secoes a').evaluateAll(l => l.map(a => a.getAttribute('href')).join())) === '#/ri,#/ri/conexoes,#/ri/missoes,#/ri/financiamento,#/ri/indicacoes', await p.locator('.n-secoes a').evaluateAll(l => l.map(a => a.getAttribute('href'))));
    const num = await p.locator('.n-metrica').evaluateAll(l => l.map(m => `${m.querySelector('span').textContent}: ${m.querySelector('b').textContent.trim()}`));
    confere('com os números de cada área', num.join() === 'Contatos ativos: 4,Indicações a analisar: 1,Missões por vir: 1,Editais em aberto: 1', num);
    const passos = await p.locator('#ri-passos .n-item').allInnerTexts();
    confere('os próximos passos vêm do mais atrasado para o mais distante', passos.length === 2 && passos[0].includes('Enviar a proposta') && passos[0].includes('venceu') && passos[1].includes('Marcar a visita'), passos);
    confere('indicações a analisar no número da parte', (await texto(p, '.n-secoes a[href="#/ri/indicacoes"] .n')) === '1');
    await p.click('.n-secoes a[href="#/ri/conexoes"]'); await p.waitForSelector('.ri-no');
    confere('Conexões abre o mapa', (await p.evaluate(() => location.hash)) === '#/ri/conexoes');
    await p.goBack(); await p.waitForSelector('#ri-passos');
    confere('e o voltar do navegador traz a visão geral', (await p.evaluate(() => location.hash)) === '#/ri');
    await p.click('#ri-passos .n-item'); await p.waitForSelector('#ri-ficha');
    confere('o próximo passo leva à ficha', (await texto(p, '#main h1')) === 'Bruno Lima');
    await fim(t);
  }

  console.log('O mapa');
  {
    const t = await abrir('#/ri/conexoes'), { p } = t;
    await p.waitForSelector('.ri-no');
    confere('um ponto por contato', await p.locator('.ri-no').count() === 5);
    confere('organização é quadrado, pessoa é círculo', await p.locator('.ri-no[data-id="1"] rect').count() === 1 && await p.locator('.ri-no[data-id="2"] circle').count() === 1);
    const op = await p.evaluate(() => [2, 4].map(i => +document.querySelector(`.ri-no[data-id="${i}"] circle, .ri-no[data-id="${i}"] rect`).style.fillOpacity));
    confere('a opacidade segue a proximidade', op[0] > op[1], op);
    /* a cor sai de um token que existe: antes era --lumen-primary, que saiu do sistema, e o mapa ficava preto */
    const cores = await p.evaluate(() => [2, 3].map(i => getComputedStyle(document.querySelector(`.ri-no[data-id="${i}"] circle`)).fill));
    confere('a cor segue a função', (await p.locator('.ri-no[data-id="3"] circle').getAttribute('style')).includes('var(--lumen)') && cores[0] !== cores[1] && !cores.includes('rgb(0, 0, 0)'), cores);
    confere('a relação e o vínculo com a organização são linhas', await p.locator('.ri-a').count() === 1 && await p.locator('.ri-a-org').count() === 1);
    confere('o inativo fica esmaecido', await p.locator('.ri-no[data-id="5"].fora').count() === 1);
    // o pop-up
    const c2 = await centro(p, '.ri-no[data-id="2"] circle');
    await p.mouse.click(c2.x, c2.y); await p.waitForSelector('#ri-pop:not([hidden])');
    const pop = await texto(p, '#ri-pop');
    confere('clicar abre o resumo, com o próximo passo', pop.includes('Ana Souza') && pop.includes('Parceiro') && pop.includes('Colaborando') && pop.includes('Marcar a visita'), pop);
    confere('e o caminho para a ficha', await p.locator('#ri-pop a[href="#/ri/2"]').count() === 1);
    await p.keyboard.press('Escape');
    confere('Esc fecha e devolve o foco ao ponto', await p.locator('#ri-pop').isHidden() && await p.evaluate(() => document.activeElement.dataset.id) === '2');
    // arrastar um ponto o move e guarda o lugar
    const antes = await p.evaluate(() => JSON.parse(localStorage.getItem('ri.pos'))['3']);
    const c3 = await centro(p, '.ri-no[data-id="3"] circle');
    /* para o meio do mapa: para fora, o ponto podia parar embaixo das ferramentas e o passo seguinte errava o alvo */
    const tela = await p.locator('#ri-tela').boundingBox(), rumo = (c, ini, tam) => c < ini + tam / 2 ? 1 : -1;
    await p.mouse.move(c3.x, c3.y); await p.mouse.down(); await p.mouse.move(c3.x + 50 * rumo(c3.x, tela.x, tela.width), c3.y + 30 * rumo(c3.y, tela.y, tela.height), { steps:6 }); await p.mouse.up();
    const depois = await p.evaluate(() => JSON.parse(localStorage.getItem('ri.pos'))['3']);
    confere('arrastar move o ponto e guarda o lugar', depois.x !== antes.x || depois.y !== antes.y, [antes, depois]);
    // ligar dois pontos
    await p.click('#ri-ligar');
    confere('"Ligar pontos" fica ligado', await p.locator('#ri-ligar[aria-pressed="true"]').count() === 1);
    const a = await centro(p, '.ri-no[data-id="3"] circle'), b = await centro(p, '.ri-no[data-id="4"] rect');
    await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(b.x, b.y, { steps:8 });
    confere('o fio acompanha o arrasto', await p.locator('#ri-fio').evaluate(f => !f.hasAttribute('hidden')));
    await p.mouse.up();
    await p.waitForSelector('dialog[open] #ri-rel-forca');
    confere('arrastar de um ponto a outro abre a relação', (await texto(p, 'dialog[open]')).includes('Bruno Lima e Fundação Apoio'));
    await p.click('.n-escolha:has([name="ri-rel-tag"][value="Investimento"])'); await p.fill('#ri-rel-outro', 'Edital 2027');
    await p.click('.n-escolha:has([name="ri-rel-sinal"][value="negativa"])'); await p.selectOption('#ri-rel-forca', '2');
    await p.click('#ri-ok'); await p.waitForSelector('dialog[open]', { state:'detached' });
    const rel = (await db(p)).relacoes.find(r => r.a === 3 && r.b === 4);
    confere('a relação é salva com tipos, sinal e força', rel && rel.tags.join() === 'Investimento,Edital 2027' && rel.sinal === 'negativa' && rel.forca === 2, rel);
    confere('e aparece no mapa, tracejada', await p.locator('.ri-a.negativa').count() === 1);
    // filtros
    await p.click('#ri-abre-f'); await p.click('.n-escolha:has([data-ri-fn][value="investidor"])');
    confere('filtrar por função esmaece os outros', await pontos(p) === '3' && await texto(p, '#ri-total b') === '1');
    await p.click('#ri-limpar'); await p.selectOption('#ri-f-sinal', 'negativa');
    confere('filtrar pelo sinal da relação', await pontos(p) === '3,4');
    await p.click('#ri-limpar'); await p.selectOption('#ri-f-org', '1');
    confere('filtrar pela organização (ela e as pessoas dela)', await pontos(p) === '1,2');
    await p.click('#ri-limpar');
    await p.fill('#ri-q', 'reabilit');
    confere('a busca acha por tema', await pontos(p) === '2');
    await fim(t);
  }

  console.log('Tabela e quadro');
  {
    const t = await abrir('#/ri/tabela'), { p } = t, L = '[data-n-tab="ri-contatos"] tbody tr[data-l]';
    await p.waitForSelector(L);
    confere('a tabela lista os ativos', await p.locator(L).count() === 4);
    await p.click('[data-n-tab="ri-contatos"] [data-n-ordem="passo"]');
    confere('ordena pelo próximo passo (o atrasado primeiro)', (await texto(p, L)).includes('Bruno Lima') && (await texto(p, L)).includes('venceu'));
    await p.click('[data-n-tab="ri-contatos"] [data-n-ordem="proximidade"]');
    if (!(await texto(p, L)).includes('Ana Souza')) await p.click('[data-n-tab="ri-contatos"] [data-n-ordem="proximidade"]');
    confere('ordena por proximidade (maior primeiro)', (await texto(p, L)).includes('Ana Souza'));
    await p.selectOption('[data-n-tab="ri-contatos"] [data-n-filtro="ativo"]', '');
    confere('"Situação: Todas" traz o inativo', await p.locator(L).count() === 5);
    await p.selectOption('[data-n-tab="ri-contatos"] [data-n-filtro="ativo"]', 'sim'); await p.selectOption('[data-n-tab="ri-contatos"] [data-n-filtro="funcao"]', 'parceiro');
    const [arq] = await Promise.all([p.waitForEvent('download'), p.click('[data-n-tab="ri-contatos"] [data-n-csv]')]);
    const csv = readFileSync(await arq.path(), 'utf8');
    confere('a planilha leva o que está filtrado, com temas e prazo', csv.trim().split('\r\n').length === 2 && csv.includes('Temas') && csv.includes('Reabilitação') && csv.includes('Marcar a visita'), csv);
    await p.click('.n-recorte button:has-text("Quadro")'); await p.waitForSelector('.n-kan-cartao');
    confere('o quadro tem uma coluna por estágio', await p.locator('.n-kan-col').count() === 7 && (await p.evaluate(() => location.hash)) === '#/ri/kanban');
    const na = (id, col) => p.locator(`.n-kan-col[data-col="${col}"] .n-kan-cartao[data-id="${id}"]`).count();
    confere('cada contato na coluna do seu estágio', await na(3, 'primeiro_contato') === 1);
    confere('o passo atrasado aparece no contato', (await texto(p, '.n-kan-cartao[data-id="3"]')).includes('Atrasado: Enviar a proposta'));
    await p.hover('.n-kan-cartao[data-id="3"]'); await p.click('.n-kan-cartao[data-id="3"] [data-n-menu]');
    await p.locator('[role^="menuitem"]', { hasText:'Interesses definidos' }).first().click(); await p.waitForTimeout(250);
    confere('mover pelo menu muda o estágio', (await db(p)).contatos.find(c => c.id === 3).estagio === 'interesses_definidos' && await na(3, 'interesses_definidos') === 1);
    await p.locator('.n-kan-cartao[data-id="3"] .n-cobre').focus();
    await p.keyboard.press('Space'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Space'); await p.waitForTimeout(250);
    confere('e pelo teclado também', (await db(p)).contatos.find(c => c.id === 3).estagio === 'conhecendo' && await na(3, 'conhecendo') === 1);
    await fim(t);
  }

  console.log('A ficha');
  {
    const t = await abrir('#/ri/2'), { p } = t;
    await p.waitForSelector('#ri-ficha');
    confere('a ficha mostra nome, histórico e relações', (await texto(p, '#main h1')) === 'Ana Souza' && await p.locator('#ri-historico .n-tempo > li').count() === 1 && await p.locator('#ri-relacoes .n-item').count() === 1);
    confere('o próximo passo é a primeira coisa', (await p.locator('#ri-ficha h2').first().innerText()) === 'Próximo passo' && (await texto(p, '#ri-passo-atual')).includes('Marcar a visita'));
    confere('os canais têm copiar', await p.locator('.n-lateral [data-copiar="ana@hc.br"]').count() === 1 && await p.locator('.n-lateral a[href="mailto:ana@hc.br"]').count() === 1);
    await p.click('#ri-f-inter'); await p.waitForSelector('#ri-i-resumo');
    await p.click('#ri-ok');
    confere('a interação sem resumo avisa no campo e continua aberta', (await texto(p, '#ri-i-resumo-er')).includes('resumo') && await p.locator('dialog[open]').count() === 1);
    await p.fill('#ri-i-resumo', 'Almoço; topou apresentar o diretor.'); await p.fill('#ri-i-passo', 'Marcar com o diretor'); await p.fill('#ri-i-em', '2026-11-01');
    await p.click('#ri-ok'); await p.waitForSelector('dialog[open]', { state:'detached' });
    confere('registrar interação entra no histórico e traz o próximo passo', await p.locator('#ri-historico .n-tempo > li').count() === 2 && (await texto(p, '#ri-passo-atual')).includes('Marcar com o diretor'));
    /* editar não pode soltar a interação da missão em que ela aconteceu */
    await p.evaluate(() => { window.__riDB.interacoes[0].missao_id = 1; riFicha(2); }); await p.waitForTimeout(150);
    await p.click('[data-inter="1"]'); await p.waitForSelector('#ri-i-resumo'); await p.fill('#ri-i-resumo', 'Apresentação da NRO.'); await p.click('#ri-ok'); await p.waitForSelector('dialog[open]', { state:'detached' });
    const it = (await db(p)).interacoes.find(i => i.id === 1);
    confere('editar a interação mantém a missão dela', it.resumo === 'Apresentação da NRO.' && it.missao_id === 1, it);
    await p.click('#ri-f-rel'); await p.fill('#ri-par', 'Ninguém'); await p.click('#ri-ok');
    confere('nova relação só com nome da lista', (await texto(p, '#ri-par-er')).includes('lista'));
    await p.fill('#ri-par', 'Fundação Apoio'); await p.click('#ri-ok'); await p.waitForSelector('#ri-rel-forca'); await p.click('#ri-ok'); await p.waitForSelector('dialog[open]', { state:'detached' });
    confere('e a relação aparece na ficha', await p.locator('#ri-relacoes .n-item').count() === 2);
    await p.click('#ri-editar'); await p.waitForSelector('#ri-form');
    await p.fill('#ri-cidade', 'Belo Horizonte'); await p.click('#ri-salvar'); await p.waitForSelector('#ri-ficha');
    confere('editar salva e volta à ficha', (await p.evaluate(() => location.hash)) === '#/ri/2' && (await db(p)).contatos.find(c => c.id === 2).cidade === 'Belo Horizonte');
    await p.click('#main a[data-voltar]'); await p.waitForSelector('.ri-no');
    confere('o voltar da ficha vai ao mapa, sem passar pelo formulário', (await p.evaluate(() => location.hash)) === '#/ri/conexoes');
    await p.evaluate(() => { location.hash = '#/ri/999'; }); await p.waitForSelector('#main .n-vazio');
    confere('contato que não existe diz o que houve', (await texto(p, '#main')).includes('Contato não encontrado'));
    await fim(t);
  }
  {
    const t = await abrir('#/ri/novo'), { p } = t;
    await p.waitForSelector('#ri-form');
    await p.click('#ri-salvar');
    confere('novo contato pede o nome, no campo', (await texto(p, '#ri-nome-er')).includes('nome') && await p.evaluate(() => document.activeElement.id) === 'ri-nome');
    await p.click('.n-escolha:has([name="ri-nat"][value="organizacao"])');
    confere('organização não tem "Organização"', await p.locator('#ri-org-fld').isHidden() && (await texto(p, 'label[for="ri-cargo"]')).startsWith('Tipo'));
    await p.fill('#ri-nome', 'UFMG'); await p.selectOption('#ri-funcao', 'academia'); await p.fill('#ri-tag', 'Pesquisa'); await p.press('#ri-tag', 'Enter');
    await p.click('#ri-canal-mais'); await p.fill('#ri-canais input', 'https://ufmg.br');
    await p.click('#ri-salvar'); await p.waitForSelector('#ri-ficha');
    const novo = (await db(p)).contatos.find(c => c.nome === 'UFMG');
    confere('cria a organização com função, temas e canal', novo && novo.natureza === 'organizacao' && novo.funcao === 'academia' && novo.tags.join() === 'Pesquisa' && novo.canais.length === 1, novo);
    await p.click('#ri-editar'); await p.waitForSelector('#ri-excluir'); await p.click('#ri-excluir'); await p.waitForSelector('#n-perg-ok');
    confere('excluir explica o que some', (await texto(p, 'dialog[open]')).includes('somem de vez'));
    await p.click('#n-perg-ok'); await p.waitForSelector('.ri-no');
    confere('e exclui', !(await db(p)).contatos.some(c => c.nome === 'UFMG') && (await p.evaluate(() => location.hash)) === '#/ri/conexoes');
    await fim(t);
  }

  {
    const t = await abrir('#/ri/novo'), { p } = t;
    await p.waitForSelector('#ri-eq');
    await p.fill('#ri-eq', 'Bruno Tavares (011)'); await p.waitForTimeout(80);
    confere('buscar um membro preenche nome, cargo, função, proximidade e e-mail', await p.inputValue('#ri-nome') === 'Bruno Tavares' && await p.inputValue('#ri-cargo') === 'Pesquisador'
      && await p.inputValue('#ri-funcao') === 'membro' && await p.inputValue('#ri-prox') === '5' && await p.inputValue('#ri-estagio') === 'parceria'
      && await p.inputValue('#ri-canais input') === 'bruno@neurodynamics.dev' && (await p.inputValue('#ri-origem')).includes('registro 011'));
    await p.fill('#ri-eq', ''); await p.fill('#ri-eq', '23'); await p.waitForTimeout(80);
    confere('pelo registro também; quem saiu vira ex-membro', await p.inputValue('#ri-nome') === 'Diego Prado' && await p.inputValue('#ri-funcao') === 'ex_membro'
      && (await texto(p, '#ri-eq-msg')).includes('saiu da equipe'));
    await p.click('.n-escolha:has([name="ri-nat"][value="organizacao"])');
    confere('organização não tem a busca de membro', await p.locator('#ri-eq-fld').isHidden());
    await p.click('.n-escolha:has([name="ri-nat"][value="pessoa"])'); await p.click('#ri-salvar'); await p.waitForSelector('#ri-ficha');
    confere('e o contato é salvo com os dados da ficha', (await db(p)).contatos.some(c => c.nome === 'Diego Prado' && c.funcao === 'ex_membro'));
    await fim(t);
  }
  {
    const t = await abrir('#/ri/2/editar'), { p } = t;
    await p.waitForSelector('#ri-form');
    confere('editar não mostra a busca de membro', await p.locator('#ri-eq').count() === 0);
    await fim(t);
  }

  console.log('Missões e indicações');
  {
    const t = await abrir('#/ri/missoes'), { p } = t, M = '[data-n-tab="ri-missoes"]';
    await p.waitForSelector(`${M} tr[data-l]`);
    confere('a missão confirmada aparece em "Por vir"', (await texto(p, `${M} tbody`)).includes('Por vir') && (await texto(p, `${M} tr[data-l]`)).includes('Feira Hospitalar'));
    await p.click('a[href="#/ri/missoes/novo"]'); await p.waitForSelector('#ri-ev-form');
    await p.fill('#ri-ev-nome', 'Rodada de investimento'); await p.selectOption('#ri-ev-tipo', 'rodada');
    await p.fill('#ri-ev-ini', '2099-05-10'); await p.fill('#ri-ev-fim', '2099-05-01'); await p.click('#ri-ev-salvar');
    confere('o fim não vem antes do início', (await texto(p, '#ri-ev-fim-er')).includes('fim'));
    await p.fill('#ri-ev-fim', '2099-05-11'); await p.click('.n-escolha:has([name="ri-ev-obj"][value="Captar recursos"])');
    await p.fill('#ri-ev-c', 'Bruno Lima'); await p.dispatchEvent('#ri-ev-c', 'change');
    await p.click('#ri-ev-salvar'); await p.waitForSelector(`${M} tr[data-l]`);
    const ev = (await db(p)).missoes.find(e => e.nome === 'Rodada de investimento');
    confere('cria a missão com objetivo e contato', ev && ev.objetivos.includes('Captar recursos') && ev.contatos.join() === '3', ev);
    confere('e as por vir ficam da mais próxima para a mais distante', (await p.locator(`${M} tr[data-l] .c-nome`).allInnerTexts()).map(x => x.split('\n')[0]).join() === 'Rodada de investimento,Feira Hospitalar');
    await p.evaluate(() => { location.hash = '#/ri/indicacoes'; }); await p.waitForSelector('#ri-ind-f');
    confere('a indicação aberta já vem com os dados ao lado', (await texto(p, '#ri-ind-det')).includes('Tio Carlos') && (await texto(p, '#ri-ind-det')).includes('Potencial investidor'));
    await p.click('[data-acao="recusar"]');
    confere('recusar pede resposta, no campo', (await texto(p, '#ri-ind-r-er')).includes('resposta') && (await db(p)).indicacoes[0].status === 'nova');
    await p.click('[data-acao="em_analise"]'); await p.waitForSelector('[data-acao="em_analise"]', { state:'detached' });
    confere('iniciar análise mantém a indicação aberta', (await db(p)).indicacoes[0].status === 'em_analise' && (await texto(p, '#ri-ind-det')).includes('Em análise'));
    await p.click('[data-acao="aceitar"]'); await p.waitForSelector('#ri-form');
    confere('aceitar cria o contato e abre a edição dele', (await p.locator('#ri-nome').inputValue()) === 'Tio Carlos');
    await p.evaluate(() => { location.hash = '#/ri/indicacoes'; }); await p.waitForSelector('#ri-ind-det h2');
    confere('a analisada fica só para leitura, com o caminho do contato', await p.locator('#ri-ind-f').count() === 0 && await p.locator('#ri-ind-det a[href^="#/ri/"]').count() === 1);
    await fim(t);
  }

  console.log('Financiamento');
  {
    const t = await abrir('#/ri/financiamento'), { p } = t, E = '[data-n-tab="ri-editais"]';
    await p.waitForSelector(`${E} tr[data-l]`);
    const linha = await texto(p, `${E} tr[data-l]`);
    confere('o edital aparece em "Em aberto" com prazo, valor, quem submete e checklist', (await texto(p, `${E} tbody`)).includes('Em aberto')
      && linha.includes('Centelha MG') && linha.includes('Faltam') && linha.includes('80.000') && linha.includes('FUNDEP') && linha.includes('1 de 2'), linha);
    await p.click(`${E} tr[data-l] .c-nome`); await p.waitForSelector('#fin-status');
    confere('o edital mostra cronograma, checklist, arranjo e descrição', await p.locator('#fin-cronograma li').count() === 2 && await p.locator('#fin-checklist li').count() === 2
      && (await texto(p, '#main')).includes('TRL mínimo') && (await texto(p, '.fin-corpo')).includes('Startups'));
    await p.check('[data-marca="checklist"][data-i="0"]'); await p.waitForFunction(() => document.querySelector('#fin-checklist').innerText.includes('2 de 2'));
    confere('marcar um item do checklist salva, e o foco fica nele', (await db(p)).editais[0].checklist[0].feito === true && await p.evaluate(() => document.activeElement.dataset.i) === '0');
    await p.selectOption('#fin-status', 'submetido'); await p.waitForTimeout(250);
    confere('mudar a situação salva', (await db(p)).editais[0].status === 'submetido' && (await texto(p, '.n-cab-meta')).includes('Submetido'));
    await p.click('#fin-editar'); await p.waitForSelector('#fin-ed-txt');
    const txt = await p.locator('#fin-ed-txt').inputValue();
    confere('"Editar texto" devolve o formato, com o que foi marcado', txt.startsWith('---') && txt.includes('- [x] Carta de anuência') && txt.includes('situacao: submetido') && txt.includes('prazo: 30/11/2099'));
    await p.fill('#fin-ed-txt', txt.replace(/^titulo:.*\n/m, '')); await p.click('#ri-ok');
    confere('sem título, avisa no campo e não salva', (await texto(p, '#fin-ed-txt-er')).includes('título') && await p.locator('dialog[open]').count() === 1);
    await p.fill('#fin-ed-txt', txt.replace('- [x] Carta de anuência', '- [x] Carta de anuência\n- [ ] Orçamento'));
    await p.click('#ri-ok'); await p.waitForSelector('dialog[open]', { state:'detached' }); await p.waitForTimeout(150);
    confere('e salvar refaz a página', (await db(p)).editais[0].checklist.length === 3 && await p.locator('#fin-checklist li').count() === 3);
    await fim(t);
  }
  {
    const t = await abrir('#/ri/financiamento/importar'), { p } = t;
    await p.waitForSelector('#fin-texto');
    confere('sem texto, não há o que criar', await p.locator('#fin-criar').isDisabled());
    const md = ['---', 'titulo: Programa Startups Saúde', 'financiador: Fundação X', 'chamada: 02/2027', 'link: https://x.org/edital', 'tipo: subvencao',
      'valor_maximo: R$ 150.000,00', 'contrapartida: 10%', 'prazo: 15/03/2099', 'proponente: Fundação de apoio (FUNDEP)', 'responsavel_submissao: FUNDEP',
      'pela_ufmg: sim', 'outro_grupo: não', 'empresa: Bioengenharia S.A.', 'temas: Saúde; Dispositivos', 'cnpj: obrigatório', '---', '', 'Financia dispositivos médicos.', '',
      '## Cronograma', '- 15/03/2099: Submissão', '- 01/02/2099: Anuência da UFMG', '- Resultado (30/06/2099)', '', '## Checklist', '- [ ] Carta de anuência', '- [x] Cadastro',
      '', '## Arranjo', '- TRL mínimo: 4', '', '## Elegibilidade', 'Grupos da UFMG.'].join('\n');
    await p.fill('#fin-texto', md); await p.waitForTimeout(100);
    const prev = await texto(p, '#fin-prev');
    confere('a prévia mostra o edital e o aviso do campo desconhecido', prev.includes('Programa Startups Saúde') && prev.includes('cnpj') && prev.includes('150.000'));
    await p.click('#fin-criar'); await p.waitForSelector('#fin-status');
    const e = (await db(p)).editais.find(x => x.titulo === 'Programa Startups Saúde');
    confere('cria com os campos lidos (valor, data, proponente, sim/não, empresa)', e && e.valor_maximo === 150000 && e.prazo === '2099-03-15' && e.proponente === 'fundacao'
      && e.pela_ufmg === true && !e.outro_grupo && e.empresa === 'Bioengenharia S.A.' && e.temas.join() === 'Saúde,Dispositivos', e);
    confere('cronograma em ordem de data, checklist, arranjo e o campo extra no arranjo', e.cronograma.map(c => c.etapa).join('|') === 'Anuência da UFMG|Submissão|Resultado'
      && e.checklist.length === 2 && e.checklist[1].feito && e.arranjo.some(a => a.rotulo === 'TRL mínimo') && e.arranjo.some(a => a.rotulo === 'cnpj'));
    confere('o resumo e a descrição', e.resumo === 'Financia dispositivos médicos.' && e.corpo.startsWith('## Elegibilidade'));
    confere('o README para agentes está à mão', await p.evaluate(() => typeof FIN_README === 'string' && FIN_README.includes('## Cronograma')));
    await fim(t);
  }

  console.log('No celular');
  {
    const t = await abrir('#/ri/conexoes', { celular:true }), { p } = t;
    await p.waitForSelector('.ri-no');
    confere('o mapa cabe na tela', await p.locator('#ri-tela').boundingBox().then(b => b.width <= 390));
    await p.evaluate(() => { location.hash = '#/ri/2'; }); await p.waitForSelector('#ri-ficha');
    confere('a ficha numa coluna', await p.evaluate(() => document.querySelector('.n-lateral').getBoundingClientRect().top > document.querySelector('#ri-ficha > div').getBoundingClientRect().bottom - 1));
    await p.evaluate(() => { location.hash = '#/ri/indicacoes'; }); await p.waitForSelector('#ri-inds');
    confere('as indicações começam pela fila', await p.locator('#ri-ind-det').isHidden());
    await p.click('#ri-inds .n-item'); await p.waitForSelector('#ri-ind-det', { state:'visible' });
    confere('tocar abre a indicação, e o voltar devolve a fila', await p.locator('.ri-ind-volta').isVisible());
    await p.click('.ri-ind-volta'); confere('de volta à fila', await p.locator('#ri-ind-det').isHidden());
    await fim(t);
  }
  if (process.env.RI_CAPTURAS){
    mkdirSync(process.env.RI_CAPTURAS, { recursive:true });
    for (const [n, h, c] of [['galeria', '#/ri', false], ['mapa', '#/ri/conexoes', false], ['financiamento', '#/ri/financiamento', false], ['edital', '#/ri/financiamento/1', false], ['importar', '#/ri/financiamento/importar', false], ['tabela', '#/ri/tabela', false], ['kanban', '#/ri/kanban', false], ['ficha', '#/ri/2', false],
                             ['missoes', '#/ri/missoes', false], ['indicacoes', '#/ri/indicacoes', false], ['indicar', '#/servicos/indicar', false], ['mapa-cel', '#/ri/conexoes', true]]){
      const t = await abrir(h, { celular:c }); await t.p.waitForTimeout(800);
      if (n === 'mapa'){ const c2 = await centro(t.p, '.ri-no[data-id="2"] circle'); await t.p.mouse.click(c2.x, c2.y); await t.p.waitForTimeout(200); }
      await t.p.screenshot({ path:`${process.env.RI_CAPTURAS}/ri-${n}.png`, fullPage:n !== 'mapa' && n !== 'mapa-cel' }); await t.ctx.close();
    }
  }
} finally { await nav.close(); }
console.log(falhas ? `\n${falhas} falha(s) em ${checks} verificações.` : `\nTudo certo. ${checks} verificações passaram.`); process.exitCode = falhas ? 1 : 0;
