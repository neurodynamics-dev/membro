/* 2.24.0 a 2.26.0: o banco de imagens, no que ficou no SOMA. Desde a
   2.37.0 a avaliação e o criador moram no Studio (studio.neurodynamics.dev,
   e o teste deles foi junto: studio/testes/soma/fotos.mjs). Aqui: a
   galeria na Marca (busca por texto e por tag, o detalhe, editar, tirar,
   copiar a lista), o menu, e os endereços antigos (#/studio/banco,
   #/studio/curadoria, /curadoria/), que levam ao banco de imagens no
   Studio. Sem banco: stub-supabase.js mais o complemento
   stub-fotos.js.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const STUB = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('./stub-fotos.js', import.meta.url), 'utf8');
/* uma imagem de verdade, com CORS, no lugar das fotos dos bancos */
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAAQABABAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AKp//9k=', 'base64');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0, checks = 0;
function confere(nome, ok, detalhe){
  checks++; console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir(hash, { largura = 1440, altura = 960, caminho = 'index.html' } = {}){
  const ctx = await nav.newContext({ viewport:{ width:largura, height:altura } }); ctx.setDefaultTimeout(10000);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin:'http://localhost:8765' });
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} });
  await p.route('**/*supabase*.js', r => r.fulfill({ contentType:'application/javascript', body:STUB }));
  await p.route(/images\.unsplash\.com|unsplash\.com\/photos\/.*\/download|images\.pexels\.com/, r =>
    r.fulfill({ contentType:'image/jpeg', body:JPG, headers:{ 'Access-Control-Allow-Origin':'*' } }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent|pokeapi|brand\.neurodynamics|api\.unsplash|api\.pexels/, r => r.abort());
  await p.goto('http://localhost:8765/' + caminho + hash, { waitUntil:'domcontentloaded' });
  if (caminho === 'index.html') await p.waitForSelector('#hd:not([hidden])');
  return { ctx, p, erros };
}
async function fechar({ ctx, erros }){ confere('sem erro de página', erros.length === 0, erros); await ctx.close(); }
const ir = async (p, h, ms = 600) => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(ms); };
const rpcs = (p, n) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n), n);
const toastTxt = p => p.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
const metaT = p => p.locator('#ft-meta .ft-meta-t').innerText();
const stub = (p, id) => p.evaluate(id => __stubDados.fotos.find(f => f.banco_id === id)?.status, id);

try {
  console.log('Galeria, na Marca');
  {
    const t = await abrir('#/marca/fotos'), { p } = t;
    await p.waitForSelector('.ft-galeria .ft-tile');
    confere('a galeria é da Marca, com a seção acesa', (await p.locator('.cab h1').innerText()) === 'Galeria de fotos' && (await p.locator('.nav1 a.on').innerText()) === 'Galeria de fotos');
    confere('só as aprovadas', (await p.locator('.ft-tile').count()) === 3);
    await p.fill('#ft-gq', 'uti'); await p.waitForTimeout(450);
    confere('busca por texto acha pela tag, sem acento nem maiúscula', (await p.locator('.ft-tile').count()) === 1
      && (await p.locator('.ft-tile h3').innerText()) === 'Monitor com sinais vitais em verde');
    await p.fill('#ft-gq', ''); await p.waitForTimeout(450);
    await p.click('.ft-tags .chip[data-t="microscópio"]'); await p.waitForTimeout(200);
    confere('a tag filtra', (await p.locator('.ft-tile').count()) === 1 && (await p.locator('.ft-tile h3').innerText()).includes('microscópio'));
    await p.selectOption('#ft-gtema', 'equipe'); await p.waitForTimeout(200);
    confere('tag e tema juntos: nada, e o vazio oferece limpar', (await p.locator('.ft-tile').count()) === 0 && (await p.locator('.vazio button:has-text("Limpar filtros")').count()) === 1);
    await p.click('.vazio button:has-text("Limpar filtros")'); await p.waitForTimeout(200);
    confere('limpar volta às três', (await p.locator('.ft-tile').count()) === 3);
    /* Studio 1.3.0: o banco guarda também vídeos, ícones e as fotos da equipe; aqui, só as fotos (e as da equipe que foram para fora) */
    await p.evaluate(() => {
      const base = __stubDados.fotos.find(f => f.status === 'aprovada');
      __stubDados.fotos.push({ ...base, id: 'v-1', banco: 'pixabay', banco_id: 'v-1', tipo: 'video', descricao: 'Um vídeo de b-roll' },
        { ...base, id: 'e-1', banco: 'propria', banco_id: 'equipe/a/1.jpg', tipo: 'foto', publica: false, imagem: null, descricao: 'Da equipe, só no Studio' },
        { ...base, id: 'e-2', banco: 'propria', banco_id: 'equipe/a/2.jpg', tipo: 'foto', publica: true,
          imagem: 'https://images.unsplash.com/photo-equipe', descricao: 'Da equipe, levada para fora' });
      fotosM.galeria = null;
    });
    await ir(p, '#/'); await ir(p, '#/marca/fotos', 900);
    const titulos = await p.locator('.ft-tile h3').allInnerTexts();
    confere('a galeria da Marca mostra só as fotos: sem vídeo, e sem as da equipe que não foram para fora',
      titulos.length === 4 && titulos.includes('Da equipe, levada para fora') && !titulos.some(x => /vídeo|só no Studio/.test(x)), titulos);
    await p.evaluate(() => { __stubDados.fotos = __stubDados.fotos.filter(f => !['v-1', 'e-1', 'e-2'].includes(f.id)); fotosM.galeria = null; });
    await ir(p, '#/'); await ir(p, '#/marca/fotos', 900);

    await p.click('.ft-tile-foto[aria-label="Pessoas programando em monitores"]'); await p.waitForTimeout(200);
    const det = await p.locator('#modal').innerText();
    confere('o detalhe: tema, tags, autor, licença e a peça da aprovação', /Equipe e desenvolvimento/.test(det) && /Compagnons/.test(det)
      && /Licença Unsplash/.test(det) && /Feed 4:5, Impulso/.test(det), det.slice(0, 200));
    await p.click('#modal button:has-text("Editar")'); await p.waitForTimeout(150);
    await p.fill('#ft-e-tags', 'equipe, código, monitores'); await p.click('#modal button:has-text("Salvar")'); await p.waitForTimeout(400);
    confere('editar salva as tags', JSON.stringify((await rpcs(p, 'foto_salvar')).at(-1)?.p?.tags) === '["equipe","código","monitores"]');
    await p.click('button:has-text("Copiar a lista")'); await p.waitForTimeout(300);
    const lista = JSON.parse(await p.evaluate(() => navigator.clipboard.readText()));
    confere('copiar a lista leva as fotos em JSON, com os links', lista.fotos.length === 3 && lista.fotos.every(f => f.pagina && f.tags)
      && lista.fotos.some(f => /images\.unsplash\.com\/photo-1/.test(f.imagem || '')), lista.fotos[0]);
    await p.click('.ft-tile-foto[aria-label="Corredor vazio entre paredes brancas"]').catch(() => {});
    confere('a descartada não aparece', (await p.locator('.ft-tile-foto[aria-label="Corredor vazio entre paredes brancas"]').count()) === 0);
    await p.click('.ft-tile-foto[aria-label="Monitor com sinais vitais em verde"]'); await p.waitForTimeout(150);
    await p.click('#modal button:has-text("Tirar da galeria")'); await p.waitForTimeout(150);
    await p.click('#modal button.solid:has-text("Tirar da galeria")'); await p.waitForTimeout(400);
    confere('a gestão tira da galeria', (await rpcs(p, 'foto_status_definir')).at(-1)?.p?.p_status === 'descartada' && (await p.locator('.ft-tile').count()) === 2);
    await fechar(t);
  }

  console.log('Menus e os endereços antigos, que levam ao Studio');
  {
    const t = await abrir('#/marca/fotos'), { p } = t;
    const menu = await p.evaluate(() => arvoreDoMenu().map(e => ({ r:e.r, fora:e.fora || null, filhos:(e.filhos || []).map(f => [f.r || e.r, f.sub, f.rot]) })));
    const filho = (r, sub, rot) => menu.some(e => e.filhos.some(([fr, fs, fl]) => fr === r && fs === sub && fl === rot));
    confere('o Studio é um link para studio.neurodynamics.dev', menu.some(e => e.r === 'studio' && e.fora === 'https://studio.neurodynamics.dev/'));
    confere('e Serviços, Marca, a Galeria de fotos', filho('marca', 'fotos', 'Galeria de fotos'));
    confere('na galeria, o subitem dela acende (e não o de Modelos)', await p.evaluate(() =>
      [...document.querySelectorAll('[aria-current="page"], .on')].some(a => /Galeria de fotos/.test(a.textContent))
      && ![...document.querySelectorAll('.menu-lat a.on, #menu a.on, nav a.on')].some(a => a.textContent.trim() === 'Modelos')));
    await fechar(t);
    /* o Studio de mentira: só para ver para onde o SOMA levou */
    for (const [de, para] of [['#/studio/banco', '#/banco'], ['#/studio/curadoria', '#/banco'], ['#/studio/banco/rejeitadas', '#/banco']]){
      const t2 = await abrir('#/marca/fotos'), { p:p2 } = t2;
      await p2.route('https://studio.neurodynamics.dev/**', r => r.fulfill({ contentType:'text/html', body:'<p>Studio</p>' }));
      await p2.evaluate(h => { location.hash = h; }, de);
      await p2.waitForURL(/studio\.neurodynamics\.dev/, { timeout:8000 }).catch(() => {});
      confere(`${de} leva ao banco de imagens no Studio`, p2.url() === 'https://studio.neurodynamics.dev/' + para, p2.url());
      await t2.ctx.close();
    }
    const ctx = await nav.newContext(); const p3 = await ctx.newPage();
    await p3.route('**/*supabase*.js', r => r.fulfill({ contentType:'application/javascript', body:STUB }));
    await p3.route(/fonts\.googleapis|raw\.githubusercontent|pokeapi|brand\.neurodynamics/, r => r.abort());
    await p3.route('https://studio.neurodynamics.dev/**', r => r.fulfill({ contentType:'text/html', body:'<p>Studio</p>' }));
    await p3.goto('http://localhost:8765/curadoria/'); await p3.waitForURL(/studio\.neurodynamics\.dev/, { timeout:8000 }).catch(() => {});
    confere('/curadoria/ leva ao banco de imagens no Studio', p3.url() === 'https://studio.neurodynamics.dev/#/banco', p3.url());
    await ctx.close();
  }
} finally {
  await nav.close();
}
console.log(`\n${checks - falhas}/${checks} ok`);
process.exitCode = falhas ? 1 : 0;
