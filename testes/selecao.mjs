/* O processo seletivo, trazido do SOMA · Gestão. Dono: selecao-ri.
   Era a segunda parte de okrs-e-selecao.mjs (3.0.0). Confere, com asserção
   (sai com código 1 se algo falhar): as nove abas têm endereço; visão
   geral, candidatos (filtro, seleção em lote, ficha por endereço),
   competências (nome com aspas não quebra), avaliação (grava a nota),
   agenda, dinâmica (sub-abas e a janela com código), publicações, FAQ,
   configurações; papel "selecao" entra, "leitura" não; ícone de botão
   visível, sem rolagem horizontal, sem erro.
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
async function abrir({ vp = { width:1440, height:960 }, hash = '#/', stub = stubAdmin } = {}){
  const ctx = await nav.newContext({ viewport: vp });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route('**/fonts.googleapis.com/**', r => r.abort());
  await p.route('**/raw.githubusercontent.com/**', r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} });
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(900);
  return { ctx, p, erros };
}
const ir = async (p, hash, espera = 900) => { await p.evaluate(h => location.hash = h, hash); await p.waitForTimeout(espera); };
const hash = p => p.evaluate(() => location.hash);
const atual = p => p.evaluate(() => [...document.querySelectorAll('#lt-nav [aria-current="page"]')]
  .map(a => (a.querySelector('.rot') || a).firstChild.textContent.trim()));
/* as seções dentro da tela: desde a 3.0.0 o menu só mostra o espaço e os lugares dele */
const secoes = (p, nome) => p.evaluate(n => [...document.querySelectorAll(`#main nav[aria-label="${n}"] a, #main nav[aria-label="${n}"] button`)]
  .map(a => a.firstChild.textContent.trim()), nome);
const marcada = p => p.evaluate(() => document.querySelector('#main nav[aria-label="Seleção"] [aria-current="page"]')?.firstChild.textContent.trim());
const escritas = (p, tabela) => p.evaluate(t => (window.__escritas || []).filter(e => e.tabela === t), tabela);
const limpaEscritas = p => p.evaluate(() => { window.__escritas = []; });
const semRolagemLateral = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
/* 3.0: a ficha e o horário são NRO.folha; os formulários, NRO.janela */
const modalAberto = p => p.evaluate(() => !!document.querySelector('dialog[open]'));
const linhas = (p, id) => p.locator(`[data-n-tab="${id}"] tbody tr[data-l]`);
const FOLHA = 'dialog.n-folha[open]', JANELA = 'dialog.n-janela[open]';

/* ================= Seleção ================= */
console.log('\nSeleção (admin)');
{
  const { ctx, p, erros } = await abrir({ hash:'#/selecao' });
  const geral = await p.evaluate(() => { const l = s => [...document.querySelectorAll(s)].map(v => v.textContent.trim()); return {
    metricas:l('.ps-metricas .n-metrica b'), funil:l('#ps-funil .n-gb b'), fila:l('#ps-fila .n-item b'), pend:l('#ps-pend .n-item b') }; });
  confere('visão geral: as seis métricas', geral.metricas.join() === '4,1,1,1,1,0', geral.metricas);
  confere('o funil', geral.funil.join() === '4,3,2,1,0,0', geral.funil);
  /* 3.0: quem espera análise virou a fila, com o nome da pessoa */
  confere('a fila de análise traz quem espera a decisão', geral.fila.join() === 'Joana Ribeiro', geral.fila);
  confere('e as pendências que existem',
    geral.pend.join('|') === '1 aprovado sem entrevista agendada|1 publicação em rascunho', geral.pend);
  const sec = await secoes(p, 'Seleção');
  /* 2.19.1: Trainees entrou depois de Dinâmica (ficha T2) */
  confere('na tela, as nove seções',
    sec.join('|') === 'Visão geral|Candidatos|Avaliação|Agenda|Dinâmica|Trainees|Publicações|FAQ|Configurações', sec);
  confere('"Visão geral" marcada', await marcada(p) === 'Visão geral', await marcada(p));
  confere('e o menu acende Gestão, Seleção', JSON.stringify(await atual(p)) === '["Seleção"]', await atual(p));

  await p.click('#main nav[aria-label="Seleção"] a:has-text("Candidatos")'); await p.waitForTimeout(800);
  confere('a seção é endereço: #/selecao/candidatos, e a marca acompanha',
    await hash(p) === '#/selecao/candidatos' && await marcada(p) === 'Candidatos', [await hash(p), await marcada(p)]);
  const T = '[data-n-tab="ps-cand"]';
  confere('a lista traz os quatro candidatos', await linhas(p, 'ps-cand').count() === 4);
  await p.selectOption(`${T} [data-n-filtro="sit"]`, 'trainee'); await p.waitForTimeout(300);
  confere('o filtro de situação recorta', await linhas(p, 'ps-cand').count() === 1);
  await p.selectOption(`${T} [data-n-filtro="sit"]`, ''); await p.waitForTimeout(300);
  await p.fill(`${T} [data-n-busca]`, 'paula'); await p.waitForTimeout(450);
  confere('a busca recorta sem tirar o foco do campo',
    await linhas(p, 'ps-cand').count() === 1 && await p.evaluate(() => document.activeElement?.hasAttribute('data-n-busca')));
  await p.fill(`${T} [data-n-busca]`, ''); await p.waitForTimeout(450);
  const exp = await p.evaluate(() => Math.round(document.querySelector('[data-n-tab="ps-cand"] [data-n-csv] .n-ic').getBoundingClientRect().width));
  confere('"Baixar planilha" mostra o ícone', exp >= 14, exp);

  const caixas = p.locator(`${T} tbody [data-n-marca]`);
  await caixas.nth(0).check(); await caixas.nth(1).check(); await p.waitForTimeout(200);
  confere('marcar dois candidatos abre a barra de lote', /2 marcad/.test(await p.locator(T).textContent()));
  await limpaEscritas(p);
  await p.click(`${T} [data-n-lote="0"]`); await p.waitForSelector(`${JANELA} #ps-mov`);
  await p.click('#ps-ok'); await p.waitForTimeout(200);
  confere('sem escolher a situação, nada é gravado e o campo diz por quê',
    (await escritas(p, 'ps_candidatos')).length === 0 && (await p.locator('#ps-mov-er').textContent()).trim() !== '');
  await p.selectOption('#ps-mov', 'deferido'); await p.click('#ps-ok'); await p.waitForTimeout(700);
  const mov = await escritas(p, 'ps_candidatos');
  confere('aplicar grava a situação nova em ps_candidatos', mov.length === 1 && mov[0].dados.status === 'deferido', mov);

  await ir(p, '#/selecao/candidatos/c1');
  const ficha = await p.evaluate(() => ({ aberto:!!document.querySelector('dialog.n-folha[open]'), nome:document.querySelector('dialog.n-folha[open] .n-folha-topo h2')?.textContent.trim() }));
  confere('#/selecao/candidatos/c1 abre a ficha por cima da lista', ficha.aberto && ficha.nome === 'Joana Ribeiro', ficha);
  await p.click(`${FOLHA} .n-recorte button:has-text("Dados pessoais")`); await p.waitForTimeout(200);
  confere('as partes da ficha trocam de conteúdo', /joana@/.test(await p.locator('#ps-ficha-parte').textContent()) && !/Já tem experiência/.test(await p.locator('#ps-ficha-parte').textContent()));
  await p.click('#ps-ficha-parte .ps-copiar-email'); await p.waitForTimeout(200);
  confere('a ficha tem o botão de copiar ao lado do e-mail e ele copia', await modalAberto(p) && /Copiado/.test(await p.evaluate(() => document.body.innerText)));
  await p.click(`${FOLHA} .n-folha-pe button:has-text("Mais ações")`); await p.click('#n-menu-aberto [role=menuitem]:has-text("ompetências")');
  await p.waitForSelector(`${JANELA} #comp-corpo`);
  await p.click('#comp-corpo .n-escolha:has-text("Python")'); await p.waitForTimeout(150);
  confere('competência com aspas no nome marca sem quebrar o clique', await p.locator('#comp-corpo .n-escolha:has-text("Python") input').isChecked());
  await limpaEscritas(p);
  await p.click('#ps-ok'); await p.waitForTimeout(700);
  const comp = await escritas(p, 'ps_candidatos');
  confere('salvar grava as competências e volta à ficha',
    comp.length === 1 && comp[0].dados.competencias.includes("Python d'água") && await p.locator(FOLHA).count() === 1, comp);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  confere('fechar a ficha devolve o endereço da lista', await hash(p) === '#/selecao/candidatos', await hash(p));

  /* 3.0: a decisão é um clique no pé da ficha, com "Desfazer" ao alcance, dentro da própria ficha */
  await p.evaluate(() => { PS.candidatos.find(c => c.id === 'c1').status = 'inscrito'; psAbrirFicha('c1'); }); await p.waitForSelector(`${FOLHA} [data-decide="deferido"]`);
  await limpaEscritas(p); await p.click(`${FOLHA} [data-decide="deferido"]`); await p.waitForTimeout(600);
  const dec = await escritas(p, 'ps_candidatos');
  confere('Deferir grava na hora, uma vez só', dec.length === 1 && dec[0].dados.status === 'deferido', dec);
  await p.click(`${FOLHA} .ps-feito button:has-text("Desfazer")`); await p.waitForTimeout(600);
  const desf = await escritas(p, 'ps_candidatos');
  confere('"Desfazer" devolve a situação de antes', desf.length === 2 && desf[1].dados.status === 'inscrito', desf);
  while (await modalAberto(p)){ await p.keyboard.press('Escape'); await p.waitForTimeout(300); }

  await ir(p, '#/selecao/avaliacao');
  const aval = await p.evaluate(() => [...document.querySelectorAll('[data-n-tab="ps-aval-dinamica"] tbody tr[data-l]')].map(a => ({
    nome:a.querySelector('.c-nome').textContent, nota:a.querySelector('.ps-nota')?.textContent.trim() })));
  confere('avaliação da dinâmica: os dois candidatos da fase, a média de quem já foi avaliado primeiro',
    aval.length === 2 && /Paula/.test(aval[0].nome) && aval[0].nota === '4,5', aval);
  await p.click('[data-n-tab="ps-aval-dinamica"] tr[data-l]:has-text("Marcos") .c-nome'); await p.waitForSelector(`${JANELA} .ps-crits`);
  await p.click('.ps-crit:nth-of-type(1) .n-escolha:has-text("4")');
  await p.click('.ps-crit:nth-of-type(2) .n-escolha:has-text("5")');
  await p.click('.ps-rec .n-escolha:has-text("Aprovar")');
  confere('a nota geral aparece enquanto se avalia', (await p.locator('#ps-av-nota').textContent()).trim() === '4,5');
  await limpaEscritas(p);
  await p.click('#ps-ok'); await p.waitForTimeout(700);
  const av = await escritas(p, 'ps_avaliacoes');
  confere('salvar grava a nota média (4,5) e a recomendação',
    av.length === 1 && av[0].op === 'upsert' && av[0].dados.nota === 4.5 && av[0].dados.recomendacao === 'aprovar', av);

  await ir(p, '#/selecao/agenda');
  confere('agenda: o horário da dinâmica aparece', await linhas(p, 'ps-slots-dinamica').count() === 1);
  await p.click('[data-n-tab="ps-slots-dinamica"] .c-nome'); await p.waitForSelector(FOLHA);
  confere('e abre com quem está agendado', /Marcos Lima/.test(await p.locator(FOLHA).textContent()));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  await ir(p, '#/selecao/dinamica/roteiro');
  const rot = await p.evaluate(() => ({ aviso: document.querySelector('#din-tempo')?.textContent || '',
    sub: [...document.querySelectorAll('#sel-corpo .ps-barra [aria-pressed="true"], #sel-corpo .n-recorte [aria-pressed="true"], #sel-corpo .n-recorte [aria-current="page"]')].map(c => c.textContent.trim()).filter((x, i, l) => l.indexOf(x) === i) }));
  confere('dinâmica › roteiro: soma os blocos contra a janela', /60 min.*75 min/.test(rot.aviso) && rot.sub.join() === 'Roteiro', rot);
  confere('e a tela marca "Dinâmica"', await marcada(p) === 'Dinâmica', await marcada(p));
  await ir(p, '#/selecao/dinamica/janelas');
  await p.click('[data-n-tab="ps-din-janelas"] .c-nome'); await p.waitForTimeout(400);
  confere('a janela mostra o código da sala', await p.locator('.ps-codigo').textContent().catch(() => '') === 'KXQT');
  confere('e a mesa montada pelo quadro', /Bruno Tavares/.test(await p.locator('#sel-corpo').textContent()));

  await ir(p, '#/selecao/publicacoes');
  confere('publicações: no ar e rascunho, cada um com o seu selo',
    (await p.locator('[data-n-tab="ps-pubs"] tbody .n-estado').allTextContents()).map(x => x.trim()).join() === 'No ar,Rascunho');
  await ir(p, '#/selecao/faq');
  confere('FAQ: a pergunta publicada', /Preciso ser aluno/.test(await p.locator('#sel-corpo').textContent()));
  confere('nenhum modal ficou aberto pelo caminho', !(await modalAberto(p)),
    await p.evaluate(() => document.querySelector('dialog[open]')?.textContent.slice(0, 80)));
  await ir(p, '#/selecao/config');
  const cfg = await p.evaluate(() => ({ nome: document.getElementById('ps-ed-nome')?.value,
    marcos: document.querySelectorAll('[data-n-tab="ps-etapas"] tbody tr[data-l]').length }));
  confere('configurações: a edição e o cronograma', cfg.nome === 'Processo Seletivo 2026' && cfg.marcos === 2, cfg);
  confere('sem rolagem horizontal', await semRolagemLateral(p));
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}
console.log('\nSeleção por papel e no celular');
{
  const { ctx, p, erros } = await abrir({ hash:'#/selecao/config', stub: stubDe('selecao') });
  confere('o Comitê (papel selecao) entra', await hash(p) === '#/selecao/config' && await p.locator('#ps-ed-nome').count() === 1);
  /* o comitê vem dos grupos (2.18.0); as contas com o papel legado são
     de admin e pessoal */
  const corpoSel = await p.locator('#sel-corpo').textContent();
  confere('e vê o comitê pelos grupos, sem a lista de contas (de admin e pessoal)',
    /Comitê de Seleção/.test(corpoSel) && !/Papel na conta/.test(corpoSel), corpoSel.slice(-300));
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ hash:'#/selecao', stub: stubDe('leitura') });
  confere('papel leitura em #/selecao volta para o início', await hash(p) === '#/', await hash(p));
  await ctx.close();
}
{
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/selecao/candidatos' });
  confere('celular: candidatos sem rolagem horizontal da página', await semRolagemLateral(p));
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
