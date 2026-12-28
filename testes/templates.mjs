/* Os templates de tela (PLANO-DESIGN-SYSTEM.md, seção 3), pelo catálogo
   #/dev/templates. Confere, com asserção de verdade (sai 1 se algo falhar):
     1. toda seção do catálogo desenha um cabeçalho único (.n-cab) e as seções, com a atual marcada;
     2. o h1 tem o mesmo tamanho em todas as seções e nos dois temas;
     3. no máximo um botão sólido Synapse por tela (as ações do "Mais" não contam);
     4. as etapas do fluxo não são seções (.n-caminho, não .n-secoes);
     5. a lateral do objeto desce no celular; nenhuma largura cria rolagem lateral;
     6. nenhum estilo solto: o catálogo ensina a composição da biblioteca;
     7. o rodapé da casca está lá.
   Fotos em testes/templates-<tema>-<seção>.png (fora do git).
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stub = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
const SECOES = ['', 'objeto', 'fluxo', 'painel', 'leitura', 'ajustes', 'trabalho', 'estados'];
const tamanhos = new Set();
for (const tema of ['escuro', 'claro']) for (const vp of [{ width:1440, height:960 }, { width:390, height:844 }]){
  const ctx = await nav.newContext({ viewport: vp, reducedMotion:'reduce' });
  const p = await ctx.newPage(); const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/fonts.googleapis.com/**', r => r.abort());
  await p.route('**/raw.githubusercontent.com/**', r => r.abort());
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.addInitScript(t => { try { localStorage.setItem('nd.tema', t); } catch(e){} }, tema);
  await p.goto('http://localhost:8765/index.html#/dev/templates', { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])'); await p.waitForTimeout(800);
  for (const s of SECOES){
    await p.evaluate(h => location.hash = h, '#/dev/templates' + (s ? '/' + s : '')); await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const cab = document.querySelectorAll('#main .n-cab'), h1 = document.querySelector('#main .n-cab h1');
      return { cabs: cab.length, atual: document.querySelector('#main .n-secoes [aria-current="page"]')?.getAttribute('href'), estilos: [...document.querySelectorAll('#main [style]')].filter(e => !e.closest('.n-kan, .n-tab, .n-graf, figure, .n-lista[aria-hidden], .n-retrato, .n-pessoa') && !/^(--|border:0|margin-bottom:6px)/.test(e.getAttribute('style'))).map(e => e.outerHTML.slice(0, 90)),
        h1: h1 && getComputedStyle(h1).fontSize,
        solidos: [...document.querySelectorAll('#main .btn.solid')].filter(b => !b.closest('.cab-mais') && b.offsetParent).length,
        lateral: document.documentElement.scrollWidth > innerWidth + 1,
        etapasNav1: !!document.querySelector('#main .tpl-f :is(.nav1, .n-secoes)'),
        etapas: !!document.querySelector('#main .n-caminho [aria-current="step"]'),
        ladoObjeto: (() => { const a = document.querySelector('#main .n-lateral'), m = document.querySelector('#main .tpl-principal');
          return a && m ? a.getBoundingClientRect().top >= m.getBoundingClientRect().bottom : null; })() };
    });
    const nome = `${tema} ${vp.width} ${s || 'lista'}`;
    confere(`${nome}: um cabeçalho, e a seção atual marcada`, r.cabs === 1 && r.atual === '#/dev/templates' + (s ? '/' + s : ''), r);
    confere(`${nome}: sem estilo solto`, !r.estilos.length, r.estilos);
    if (vp.width === 1440) tamanhos.add(r.h1);
    confere(`${nome}: no máximo um Synapse sólido à vista`, r.solidos <= 1, r.solidos);
    confere(`${nome}: sem rolagem lateral`, !r.lateral);
    if (s === 'fluxo') confere(`${nome}: etapas não são seções`, r.etapas && !r.etapasNav1, r);
    if (s === 'objeto' && vp.width === 390) confere(`${nome}: a lateral desce no celular`, r.ladoObjeto === true, r.ladoObjeto);
    if (vp.width === 1440) await p.screenshot({ path:`testes/templates-${tema}-${s || 'lista'}.png`, fullPage:true });
  }
  const pe = await p.evaluate(() => document.querySelector('footer')?.innerText || '');
  confere(`${tema} ${vp.width}: o rodapé diz a versão do SOMA`, /SOMA \d+\.\d+/.test(pe), pe);
  confere(`${tema} ${vp.width}: sem erro de JS`, !erros.length, erros.slice(0, 3));
  await ctx.close();
}
confere('o h1 tem um tamanho só em todos os templates', tamanhos.size === 1, [...tamanhos]);
await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
