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
const modalAberto = p => p.evaluate(() => document.getElementById('modal').classList.contains('open'));
/* o confirma() da casca abre um modal com "Confirmar"/rótulo: aceita */
const aceitar = async p => { await p.waitForSelector('#modal.open .btn.solid'); await p.click('#modal.open .acts .btn.solid'); await p.waitForTimeout(500); };

/* ================= Seleção ================= */
console.log('\nSeleção (admin)');
{
  const { ctx, p, erros } = await abrir({ hash:'#/selecao' });
  const geral = await p.evaluate(() => ({
    metricas: [...document.querySelectorAll('.ps-metricas .metrica .val')].map(v => v.textContent),
    funil: [...document.querySelectorAll('.barras .barra .n')].map(v => v.textContent),
    pend: [...document.querySelectorAll('.ps-grade .card:nth-child(2) .ps-linha span:first-child')].map(x => x.textContent.trim()) }));
  confere('visão geral: as seis métricas', geral.metricas.join() === '4,1,1,1,1,0', geral.metricas);
  confere('o funil', geral.funil.join() === '4,3,2,1,0,0', geral.funil);
  confere('e as pendências que existem',
    geral.pend.join('|') === '1 inscrições aguardando deferimento|1 aprovados sem entrevista agendada|1 publicações em rascunho', geral.pend);
  const sec = await secoes(p, 'Seleção');
  /* 2.19.1: Trainees entrou depois de Dinâmica (ficha T2) */
  confere('na tela, as nove seções',
    sec.join('|') === 'Visão geral|Candidatos|Avaliação|Agenda|Dinâmica|Trainees|Publicações|FAQ|Configurações', sec);
  confere('"Visão geral" marcada', await marcada(p) === 'Visão geral', await marcada(p));
  confere('e o menu acende Gestão, Seleção', JSON.stringify(await atual(p)) === '["Seleção"]', await atual(p));

  await p.click('.nav1 a:has-text("Candidatos")'); await p.waitForTimeout(800);
  confere('a seção é endereço: #/selecao/candidatos, e a marca acompanha',
    await hash(p) === '#/selecao/candidatos' && await marcada(p) === 'Candidatos', [await hash(p), await marcada(p)]);
  confere('a lista traz os quatro candidatos', await p.locator('.tabela tbody tr.click').count() === 4);
  await p.selectOption('.filtros select', 'trainee'); await p.waitForTimeout(300);
  confere('o filtro de status recorta', await p.locator('.tabela tbody tr.click').count() === 1);
  await p.selectOption('.filtros select', ''); await p.waitForTimeout(300);
  await p.fill('#ps-busca', 'paula'); await p.waitForTimeout(450);
  confere('a busca recorta sem tirar o foco do campo',
    await p.locator('.tabela tbody tr.click').count() === 1 && await p.evaluate(() => document.activeElement?.id) === 'ps-busca');
  await p.fill('#ps-busca', ''); await p.waitForTimeout(450);
  const exp = await p.evaluate(() => Math.round(document.querySelector('.filtros .btn .n-ic').getBoundingClientRect().width));
  confere('"Exportar CSV" mostra o ícone', exp >= 14, exp);

  const caixas = p.locator('.tabela tbody tr.click input[type=checkbox]');
  await caixas.nth(0).check(); await caixas.nth(1).check(); await p.waitForTimeout(200);
  confere('marcar dois candidatos abre a barra de lote',
    /2 selecionados/.test(await p.locator('.sel-bar .qt').textContent().catch(() => '')));
  await limpaEscritas(p);
  await p.selectOption('#ps-mov', 'deferido'); await p.click('.sel-bar .btn.solid');
  await aceitar(p);
  const mov = await escritas(p, 'ps_candidatos');
  confere('aplicar grava o status novo em ps_candidatos', mov.length === 1 && mov[0].dados.status === 'deferido', mov);

  await ir(p, '#/selecao/candidatos/c1');
  const ficha = await p.evaluate(() => ({ aberto: document.getElementById('modal').classList.contains('open'),
    nome: document.querySelector('#modal [style*="font-size:17px"]')?.textContent }));
  confere('#/selecao/candidatos/c1 abre a ficha por cima da lista', ficha.aberto && ficha.nome === 'Joana Ribeiro', ficha);
  await p.click('#pstab-dados .ps-copiar-email'); await p.waitForTimeout(200);
  confere('a ficha tem o botão de copiar ao lado do e-mail e ele copia', await p.evaluate(() => document.getElementById('modal').classList.contains('open')
    && !!document.querySelector('#pstab-dados dd .ps-copiar-email') && /Copiado/.test(document.body.innerText)));
  await p.click('#modal .nav1 button:text-is("Ações")'); await p.waitForTimeout(200);
  confere('as abas da ficha trocam de conteúdo',
    await p.evaluate(() => !document.getElementById('pstab-acoes').hidden && document.getElementById('pstab-dados').hidden));
  await p.click('#modal .nav1 button:text-is("Dados")');
  await p.click('#modal button:has-text("Editar")'); await p.waitForTimeout(300);
  await p.click('#modal .cch:has-text("Python")'); await p.waitForTimeout(150);
  confere('competência com aspas no nome marca sem quebrar o clique',
    await p.evaluate(() => [...document.querySelectorAll('#modal .cch')].find(b => /Python/.test(b.textContent))?.className) === 'cch tem');
  await limpaEscritas(p);
  await p.click('#modal .acts .btn.solid'); await p.waitForTimeout(500);
  const comp = await escritas(p, 'ps_candidatos');
  confere('salvar grava as competências e volta à ficha',
    comp.length === 1 && comp[0].dados.competencias.includes("Python d'água") && await modalAberto(p), comp);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  await ir(p, '#/selecao/avaliacao');
  const aval = await p.evaluate(() => [...document.querySelectorAll('.aval-cand')].map(a => ({
    nome: a.querySelector('.nm').textContent, nota: a.querySelector('.nota-badge')?.textContent?.trim() })));
  confere('avaliação da dinâmica: os dois candidatos da fase, a média de quem já foi avaliado primeiro',
    aval.length === 2 && /Paula/.test(aval[0].nome) && aval[0].nota === 'Nota 4.5', aval);
  await p.click('.aval-cand:has-text("Marcos") .btn'); await p.waitForTimeout(300);
  await p.click('#modal .crit-row:nth-of-type(1) .seg button:has-text("4")');
  await p.click('#modal .crit-row:nth-of-type(2) .seg button:has-text("5")');
  await p.click('#ps-rec-aprovar');
  await limpaEscritas(p);
  await p.click('#modal .acts .btn.solid'); await p.waitForTimeout(500);
  const av = await escritas(p, 'ps_avaliacoes');
  confere('salvar grava a nota média (4,5) e a recomendação',
    av.length === 1 && av[0].op === 'upsert' && av[0].dados.nota === 4.5 && av[0].dados.recomendacao === 'aprovar', av);

  await ir(p, '#/selecao/agenda');
  confere('agenda: o horário da dinâmica aparece', await p.locator('.slot-chip').count() === 1);
  await p.click('.slot-chip'); await p.waitForTimeout(300);
  confere('e abre com quem está agendado', /Marcos Lima/.test(await p.locator('#modal').textContent()));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  await ir(p, '#/selecao/dinamica/roteiro');
  const rot = await p.evaluate(() => ({ aviso: document.querySelector('#din-corpo .aviso-box')?.textContent || '',
    sub: [...document.querySelectorAll('#sel-corpo .abas a.on')].map(c => c.textContent) }));
  confere('dinâmica › roteiro: soma os blocos contra a janela', /60 min.*75 min/.test(rot.aviso) && rot.sub.join() === 'Roteiro', rot);
  confere('e a tela marca "Dinâmica"', await marcada(p) === 'Dinâmica', await marcada(p));
  await ir(p, '#/selecao/dinamica/janelas');
  await p.click('#din-corpo .pub-row .btn'); await p.waitForTimeout(300);
  confere('a janela mostra o código da sala', await p.locator('.ps-codigo').textContent().catch(() => '') === 'KXQT');
  confere('e a mesa montada pelo quadro', /Bruno Tavares/.test(await p.locator('#din-corpo').textContent()));

  await ir(p, '#/selecao/publicacoes');
  confere('publicações: no ar e rascunho, cada um com o seu selo',
    (await p.locator('.pub-row .badge-pub').allTextContents()).join() === 'No ar,Rascunho');
  await ir(p, '#/selecao/faq');
  confere('FAQ: a pergunta publicada', /Preciso ser aluno/.test(await p.locator('#sel-corpo').textContent()));
  confere('nenhum modal ficou aberto pelo caminho', !(await modalAberto(p)),
    await p.evaluate(() => document.querySelector('#modal h3')?.textContent));
  await ir(p, '#/selecao/config');
  const cfg = await p.evaluate(() => ({ nome: document.getElementById('ps-ed-nome')?.value,
    marcos: document.querySelectorAll('#sel-corpo .tabela tbody tr').length }));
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
