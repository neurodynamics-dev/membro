/* 2.19.2: tabelas no celular, ordenar por coluna e sem zoom por gesto.
   - no celular o diretório de Pessoas (era o Quadro de pessoal) vira uma lista que cabe na tela, e a Auditoria rola na horizontal;
   - clicar no cabeçalho ordena: crescente, decrescente e volta à ordem de origem; números e datas por valor; a escolha
     fica ao filtrar; o Arquivo (com ordem própria) segue com a dele;
   - nada de zoom: viewport sem escala, gestos do iOS barrados, campos de 16 px no toque. */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stub = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0, checks = 0;
function confere(nome, ok, detalhe){
  checks++; console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir(hash, { celular = false } = {}){
  const ctx = await nav.newContext(celular ? { viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, deviceScaleFactor:3 } : { viewport:{ width:1280, height:900 } });
  ctx.setDefaultTimeout(10000);
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ contentType:'application/javascript', body:stub }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent/, r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem('nd.menu', 'recolhido'); } catch(e){} });
  /* 2.23.0: as pastas são o padrão de Arquivos; este teste confere a lista (trabalhos.mjs confere as pastas) */
  await p.addInitScript(() => { try { localStorage.setItem('nd.arq.visao', 'lista'); } catch(e){} });
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  return { ctx, p, erros };
}
const fim = async ({ ctx, erros }) => { confere('sem erro de página', erros.length === 0, erros); await ctx.close(); };
const col = (p, sel, i) => p.evaluate(([s, i]) => [...document.querySelectorAll(s + ' tbody tr')].map(r => r.cells[i].textContent.replace(/\s+/g, ' ').trim()), [sel, i]);
/* o diretório, que é uma UI.tabela */
const PES = '[data-n-tab="pessoas"]', nomesDe = p => p.locator(PES + ' tbody .c-nome .n-cobre').evaluateAll(l => l.map(x => (x.querySelector('b') || x).textContent.trim()));
/* #/admin/auditoria leva a Acessos › Registro desde a 3.0.0, que é uma UI.tabela, e a trilha saiu do módulo gestao. O
   ordenador da casca (o que age em tabela sem ordem própria) e a rolagem de tabela larga continuam valendo para as telas que
   ainda usam .tabela.trabalho: aqui a mesma marcação, com os dados da tabela auditoria do banco falso. */
const abrirTrilha = async o => { const t = await abrir('#/conta', o); await t.p.evaluate(async () => {
  const { data } = await sb.from('auditoria').select('*').order('ocorrido_em', { ascending:false }).limit(400), c = v => `<td>${esc(v == null || v === '' ? '—' : v)}</td>`;
  $('#main').innerHTML = `<div class="card"><div id="tb-aud"><div class="wrap"><table class="tabela trabalho fixa" style="--tab-min:1100px"><thead><tr>${['Quando', 'Responsável', 'Tabela', 'Registro', 'Ação', 'Campo', 'De', 'Para'].map(h => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${data.map(r => `<tr>${[fmtDT(r.ocorrido_em), r.responsavel_email || 'sistema', r.tabela, r.registro_ref, r.operacao, r.campo, r.valor_anterior, r.valor_novo].map(c).join('')}</tr>`).join('')}</tbody></table></div></div></div>`; }); return t; };
const COL = new Intl.Collator('pt', { numeric:true, sensitivity:'base' });

try{
  console.log('O diretório no celular');
  {
    /* 3.0.0: o quadro de pessoal virou o diretório; no celular cada linha vira um cartão, em vez de rolar de lado */
    const t = await abrir('#/equipe/quadro', { celular:true }), { p } = t;
    await p.waitForSelector(PES + ' tbody tr');
    const m = await p.evaluate(s => { const w = document.querySelector(s), l = [...w.querySelectorAll('tbody tr')].map(r => r.getBoundingClientRect()), n = [...w.querySelectorAll('.c-nome .n-cobre')].map(x => x.getBoundingClientRect().width);
      return { cabe:w.scrollWidth <= w.clientWidth + 1, alvo:Math.min(...l.map(r => r.height)), nome:Math.min(...n), pagina:document.documentElement.scrollWidth <= innerWidth + 1 }; }, PES);
    confere('a lista cabe na tela, sem rolar de lado', m.cabe && m.pagina, m);
    confere('cada pessoa é um alvo de toque inteiro, com largura para o nome', m.alvo >= 44 && m.nome >= 110, m);
    const nomes = await nomesDe(p);
    confere('e mostra os nomes', nomes.length > 0 && nomes.every(n => n.length > 3), nomes);
    await fim(t);
  }
  console.log('Auditoria no celular');
  {
    const t = await abrirTrilha({ celular:true }), { p } = t;
    await p.waitForSelector('#tb-aud tbody tr');
    const m = await p.evaluate(() => { const w = document.querySelector('#tb-aud .wrap'); return { rola:w.scrollWidth > w.clientWidth + 1, tabela:Math.round(w.querySelector('table').getBoundingClientRect().width) }; });
    confere('a auditoria também rola na horizontal, com as oito colunas largas', m.rola && m.tabela >= 1100, m);
    await fim(t);
  }

  console.log('Ordenar por coluna');
  {
    const t = await abrir('#/equipe/quadro'), { p } = t;
    await p.waitForSelector(PES + ' tbody tr');
    const cab = nome => p.locator(PES + ' th', { hasText:nome }), regs = async () => (await p.locator(PES + ' tbody .n-cod').allTextContents()).map(Number);
    confere('os cabeçalhos são botões de ordenar', await p.locator(PES + ' th button').count() >= 4);
    const asc = await nomesDe(p);
    confere('o diretório abre de A a Z', JSON.stringify(asc) === JSON.stringify([...asc].sort((a, b) => COL.compare(a, b))) && await cab('Pessoa').getAttribute('aria-sort') === 'ascending', asc);
    await cab('Pessoa').locator('button').click();
    confere('um clique inverte: de Z a A', JSON.stringify(await nomesDe(p)) === JSON.stringify([...asc].sort((a, b) => COL.compare(b, a))) && await cab('Pessoa').getAttribute('aria-sort') === 'descending');
    await cab('Registro').locator('button').click();
    const r1 = await regs();
    confere('número ordena por valor (Registro)', r1.length === asc.length && r1.every((v, i) => i === 0 || r1[i - 1] <= v), r1);
    await cab('Registro').locator('button').click();
    await p.fill(PES + ' [data-n-busca]', 'a'); await p.waitForTimeout(400);
    const r2 = await regs();
    confere('buscar redesenha a tabela e a ordem escolhida continua', r2.length > 0 && r2.every((v, i) => i === 0 || r2[i - 1] >= v) && await p.locator(PES + ' th[aria-sort="descending"]').count() === 1, r2);
    await fim(t);
  }
  {
    const t = await abrirTrilha(), { p } = t;
    await p.waitForSelector('#tb-aud tbody tr');
    const q0 = await col(p, '#tb-aud', 0);
    await p.locator('#tb-aud th', { hasText:'Quando' }).click();
    const q1 = await col(p, '#tb-aud', 0), ms = q => q.map(x => { const m = x.match(/(\d{2})\/(\d{2})\/(\d{4})\D+(\d{2}):(\d{2})/); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) : 0; });
    confere('datas ordenam pelo tempo (e não pelo texto)', ms(q1).every((v, i, a) => i === 0 || a[i - 1] <= v) && q1.length === q0.length, q1.slice(0, 4));
    await p.locator('#tb-aud th', { hasText:'Quando' }).focus(); await p.keyboard.press('Enter');
    confere('o teclado também ordena (Enter no cabeçalho)', ms(await col(p, '#tb-aud', 0)).every((v, i, a) => i === 0 || a[i - 1] >= v));
    await p.locator('#tb-aud th', { hasText:'Quando' }).click();
    confere('três vezes: volta à ordem de origem (a tabela sem ordem própria)', JSON.stringify(await col(p, '#tb-aud', 0)) === JSON.stringify(q0) && await p.locator('#tb-aud th', { hasText:'Quando' }).getAttribute('aria-sort') === 'none');
    await fim(t);
  }
  {
    const t = await abrir('#/arquivos'), { p } = t;
    await p.waitForSelector('#n-tab-arq-rol tbody tr');
    confere('o Arquivo ordena pela tabela da biblioteca (sem o ordenador genérico)', await p.locator('#n-tab-arq-rol th [data-n-ordem]').count() === 5 && await p.locator('#n-tab-arq-rol th.ord-auto').count() === 0);
    await fim(t);
  }

  console.log('Barra de topo do celular');
  {
    const t = await abrir('#/equipe/quadro', { celular:true }), { p } = t;
    await p.waitForSelector(PES + ' tbody tr');
    const topo = () => p.evaluate(() => Math.round(document.getElementById('topo').getBoundingClientRect().bottom));
    confere('aparece no topo', await topo() > 40);
    await p.evaluate(() => { document.body.style.minHeight = '3000px'; });
    const espera = f => p.waitForFunction(f, null, { timeout:3000 }).catch(() => {});
    for (let y = 100; y <= 700; y += 100){ await p.evaluate(v => window.scrollTo({ top:v, behavior:'instant' }), y); await p.waitForTimeout(30); }
    await espera(() => document.documentElement.classList.contains('topo-oculto') && document.getElementById('topo').getBoundingClientRect().bottom <= 0);
    confere('rolando para baixo, ela some', await topo() <= 0 && await p.evaluate(() => document.documentElement.classList.contains('topo-oculto')));
    for (let y = 650; y >= 550; y -= 25){ await p.evaluate(v => window.scrollTo({ top:v, behavior:'instant' }), y); await p.waitForTimeout(30); }
    await espera(() => document.getElementById('topo').getBoundingClientRect().bottom > 40);
    confere('rolando para cima, ela volta', await topo() > 40, await p.evaluate(() => [scrollY, document.body.className, document.activeElement?.id, location.hash]));
    await p.click('#burger'); await p.waitForTimeout(400);
    const marca = await p.evaluate(() => [...document.querySelectorAll('#lt-marca img')].filter(i => getComputedStyle(i).display !== 'none').map(i => i.getAttribute('src')));
    confere('com a gaveta aberta, só a logo inteira (sem o símbolo ao lado)', JSON.stringify(marca) === '["ui/marca/soma.svg"]', marca);
    await fim(t);
  }

  console.log('Zoom');
  {
    const t = await abrir('#/', { celular:true }), { p } = t;
    const v = await p.evaluate(() => document.querySelector('meta[name=viewport]').content);
    /* 3.0.0: ampliar deixou de ser barrado, porque quem enxerga pouco depende disso; o que evita o zoom sem querer continua cobrado abaixo */
    confere('o viewport deixa ampliar', !/maximum-scale|user-scalable\s*=\s*no/.test(v) && /width=device-width/.test(v), v);
    const solto = await p.evaluate(() => ['gesturestart', 'gesturechange', 'gestureend'].map(n => { const e = new Event(n, { cancelable:true, bubbles:true }); document.body.dispatchEvent(e); return e.defaultPrevented; }));
    confere('a pinça do iOS funciona', !solto.some(Boolean), solto);
    const tm = await p.evaluate(() => { const e = new Event('touchmove', { cancelable:true, bubbles:true }); e.touches = [{}, {}]; document.body.dispatchEvent(e); return e.defaultPrevented; });
    confere('e o movimento com dois dedos também', !tm);
    confere('toque duplo sem zoom (touch-action: manipulation)', await p.evaluate(() => getComputedStyle(document.documentElement).touchAction) === 'manipulation');
    await p.evaluate(() => { location.hash = '#/servicos/dados'; }); await p.waitForSelector('#t-nome_civil');
    const fs = await p.evaluate(() => [...document.querySelectorAll('#main input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]), textarea')].filter(e => e.offsetParent).map(e => parseFloat(getComputedStyle(e).fontSize)));
    confere('no toque, os campos têm 16 px (o iOS não dá zoom ao focar)', fs.length > 3 && fs.every(x => x >= 16), fs);
    await fim(t);
  }
  {
    const t = await abrir('#/servicos/dados'), { p } = t;
    await p.waitForSelector('#t-nome_civil');
    const fs = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#t-nome_civil')).fontSize));
    confere('no computador os campos seguem com o tamanho de sempre', fs < 16, fs);
    await fim(t);
  }
}catch(e){ console.error(e); falhas++; }
await nav.close();
if (falhas){ console.log(`\n${falhas} falha(s) em ${checks} verificações.`); process.exit(1); }
console.log(`\nTudo certo. ${checks} verificações passaram.`);
