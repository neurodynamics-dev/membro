/* Os objetivos (OKRs), trazidos do SOMA · Gestão. Dono: projetos-treinamentos.
   Era a primeira parte de okrs-e-selecao.mjs (3.0.0). Confere, com
   asserção (sai com código 1 se algo falhar): o endereço firma no objetivo
   em foco; a tela infinita (só os desdobramentos, abrir mantém o que
   estava aberto, fios entre pai e filhos, recolher, zoom, arrastar, a
   busca da tela abre o caminho); o progresso, o detalhe com comentários, o
   comentar grava; quem é só leitura não cria nem desdobra; ícone de botão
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
const escritas = (p, tabela) => p.evaluate(t => (window.__escritas || []).filter(e => e.tabela === t), tabela);
const limpaEscritas = p => p.evaluate(() => { window.__escritas = []; });
const semRolagemLateral = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const modalAberto = p => p.evaluate(() => document.getElementById('modal').classList.contains('open'));
/* o confirma() da casca abre um modal com "Confirmar"/rótulo: aceita */
const aceitar = async p => { await p.waitForSelector('#modal.open .btn.solid'); await p.click('#modal.open .acts .btn.solid'); await p.waitForTimeout(500); };

/* ================= OKRs ================= */
console.log('\nOKRs (admin)');
{
  const { ctx, p, erros } = await abrir({ hash:'#/okrs' });
  confere('#/okrs leva a Projetos, Objetivos, e firma o endereço no primeiro estratégico', await hash(p) === '#/projetos/objetivos/OE1', await hash(p));
  const nos = () => p.evaluate(() => [...document.querySelectorAll('#okr-mundo .okr-no .okr-cod')].map(x => x.textContent));
  const fios = () => p.evaluate(() => document.querySelectorAll('#okr-mundo .okr-fios path').length);
  confere('a tela mostra só os dois estratégicos, com o OE1 em foco',
    (await nos()).join() === 'OE1,OE2' && await p.evaluate(() => document.querySelector('.okr-no.foco .okr-cod').textContent) === 'OE1', await nos());
  confere('sem a lista "no mesmo nível"', await p.locator('.org-sec, .org-bottom').count() === 0);
  confere('o menu acende Projetos, Objetivos', JSON.stringify(await atual(p)) === '["Objetivos"]', await atual(p));
  confere('o OE1 traz o progresso das folhas (1 de 2)',
    await p.evaluate(() => document.querySelector('.okr-no[data-id="k1"] .okr-prog .pc')?.textContent) === '1 de 2');
  const icones = await p.evaluate(() => [...document.querySelectorAll('main .btn .n-ic, main .icon-btn .n-ic')].map(s => Math.round(s.getBoundingClientRect().width)));
  confere('ícone dentro de botão aparece (tinha largura zero)', icones.length > 0 && icones.every(w => w >= 12), icones);

  await p.click('.okr-no[data-id="k1"] .okr-abre'); await p.waitForTimeout(300);
  confere('abrir o OE1 mostra os desdobramentos embaixo, ligados por fios',
    (await nos()).join() === 'OE1,OT1.1,OT1.2,OE2' && await fios() === 2, [await nos(), await fios()]);
  const y = await p.evaluate(() => Object.fromEntries(['k1', 'k3', 'k4'].map(id => [id, parseFloat(document.querySelector(`.okr-no[data-id="${id}"]`).style.top)])));
  confere('um nível abaixo do outro, como no organograma', y.k3 > y.k1 && y.k3 === y.k4, y);
  await p.click('.okr-no[data-id="k4"] .okr-abre'); await p.waitForTimeout(300);
  confere('abrir o OT1.2 mantém o OE1 aberto', (await nos()).join() === 'OE1,OT1.1,OT1.2,OP1.2.1,OE2' && await fios() === 3, await nos());
  confere('e fica guardado', await p.evaluate(() => JSON.parse(localStorage.getItem('nd.okr.abertos')).sort().join()) === 'k1,k4');
  await p.click('.okr-no[data-id="k1"] .okr-abre'); await p.waitForTimeout(300);
  confere('recolher o OE1 recolhe o que está embaixo', (await nos()).join() === 'OE1,OE2'
    && await p.evaluate(() => JSON.parse(localStorage.getItem('nd.okr.abertos')).length) === 0, await nos());

  const pct0 = await p.textContent('#okr-pct');
  await p.click('.okr-ferr button:is([title="Mais zoom"],[aria-label="Mais zoom"])'); await p.waitForTimeout(400);
  const pct1 = await p.textContent('#okr-pct');
  confere('o zoom aumenta', parseInt(pct1) > parseInt(pct0), [pct0, pct1]);
  const t0 = await p.evaluate(() => document.getElementById('okr-mundo').style.transform);
  const cx = await p.evaluate(() => { const r = document.getElementById('okr-tela').getBoundingClientRect(); return { x: r.left + r.width - 60, y: r.top + r.height / 2 }; });
  await p.mouse.move(cx.x, cx.y); await p.mouse.down(); await p.mouse.move(cx.x - 180, cx.y + 90, { steps:6 }); await p.mouse.up();
  const t1 = await p.evaluate(() => document.getElementById('okr-mundo').style.transform);
  confere('arrastar o fundo move a tela', t0 !== t1 && /translate/.test(t1), [t0, t1]);
  await p.mouse.move(cx.x, cx.y); await p.keyboard.down('Control'); await p.mouse.wheel(0, -300); await p.keyboard.up('Control'); await p.waitForTimeout(200);
  confere('Ctrl e a roda dão zoom', parseInt(await p.textContent('#okr-pct')) > parseInt(pct1), await p.textContent('#okr-pct'));

  await p.fill('#okr-q', 'trainees'); await p.waitForTimeout(200);
  await p.click('#okr-achados .op'); await p.waitForTimeout(800);
  confere('a busca da tela leva ao objetivo', await hash(p) === '#/projetos/objetivos/OT1.2', await hash(p));
  confere('e abre o caminho até ele, em foco', await p.evaluate(() => document.querySelector('.okr-no.foco .okr-cod').textContent) === 'OT1.2'
    && (await nos()).includes('OP1.2.1'), await nos());
  confere('no menu continua aceso o OE1, de quem ele desdobra',
    JSON.stringify(await atual(p)) === '["Objetivos"]', await atual(p));
  const foco = await p.evaluate(() => { const t = document.getElementById('okr-tela').getBoundingClientRect(), n = document.querySelector('.okr-no.foco').getBoundingClientRect();
    return n.left >= t.left && n.right <= t.right && n.top >= t.top && n.bottom <= t.bottom; });
  confere('o objetivo em foco fica à vista', foco);
  await p.goBack(); await p.waitForTimeout(800);
  confere('o voltar do navegador volta ao objetivo anterior', await hash(p) === '#/projetos/objetivos/OE1', await hash(p));

  await p.click('.okr-no[data-id="k1"] .nm'); await p.waitForTimeout(600);
  const det = await p.evaluate(() => ({
    coms: document.querySelectorAll('#okr-coms .okr-com').length,
    sistema: document.querySelectorAll('#okr-coms .okr-com.sistema').length,
    status: [...document.querySelectorAll('#modal .chips .chip')].map(b => b.textContent) }));
  confere('o título abre o detalhe com os comentários, o automático marcado à parte', det.coms === 2 && det.sistema === 1, det);
  confere('e o admin pode mover o status', det.status.length === 5, det);
  await limpaEscritas(p);
  await p.fill('#okr-novo-com', 'Duas vagas preenchidas.'); await p.click('#okr-com-btn'); await p.waitForTimeout(500);
  const com = await escritas(p, 'okr_comentarios');
  confere('comentar grava em okr_comentarios, com o autor',
    com.length === 1 && com[0].dados.texto === 'Duas vagas preenchidas.' && com[0].dados.autor === 'Ana Figueiredo', com);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  await p.click('.n-cab .btn.solid'); await p.waitForTimeout(400);
  confere('"Novo objetivo estratégico" sugere o próximo código (OE3)',
    await p.inputValue('#okr-f-codigo') === 'OE3');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  await p.keyboard.press('/'); await p.waitForTimeout(200);
  await p.fill('#pl-q', 'trainees'); await p.waitForTimeout(300);
  const achou = await p.evaluate(() => [...document.querySelectorAll('#pl-res .pl-item')].map(x => x.textContent.replace(/\s+/g,' ').trim()));
  confere('a busca global acha o objetivo pelo título', achou.some(t => /Treinar os trainees/.test(t) && /OT1\.2/.test(t)), achou);
  await p.keyboard.press('Escape');
  confere('sem rolagem horizontal', await semRolagemLateral(p));
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}
console.log('\nOKRs (leitura)');
{
  const { ctx, p, erros } = await abrir({ hash:'#/projetos/objetivos/OE2', stub: stubDe('leitura') });
  const t = await p.evaluate(() => ({
    novo: !!document.querySelector('.n-cab .btn.solid'),
    desdobrar: !!document.querySelector('.okr-no button:is([title="Desdobrar"],[aria-label="Desdobrar"])') }));
  confere('quem é só leitura não cria nem desdobra', !t.novo && !t.desdobrar, t);
  await p.click('.okr-no.foco .nm'); await p.waitForTimeout(500);
  confere('e não move o status de objetivo que não é seu',
    await p.evaluate(() => document.querySelectorAll('#modal .chips .chip').length) === 0);
  await p.keyboard.press('Escape');
  await ir(p, '#/projetos/objetivos/OE1');
  await p.click('.okr-no.foco .nm'); await p.waitForTimeout(500);
  confere('mas move o de que é responsável (a Ana responde pelo OE1)',
    await p.evaluate(() => document.querySelectorAll('#modal .chips .chip').length) === 5);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}


{
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/projetos/objetivos/OE1' });
  confere('celular: Objetivos sem rolagem horizontal da página', await semRolagemLateral(p));
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
