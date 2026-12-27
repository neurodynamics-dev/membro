/* A presença no LABBIO e a folha de check-in (v28, 2.19.2). Dono: pessoas.
   Era a segunda parte de agenda-e-inicio.mjs (3.0.0). Confere, com
   asserção (sai com código 1 se algo falhar): quem está no LABBIO, o
   placar, gerar a folha de check-in (o PDF sai com o QR, e o QR desenhado
   na folha, lido de volta, é o endereço com o token fixo, F-…); abrir
   esse endereço registra a presença, só no LABBIO; folha revogada não
   vale; quem só lê não vê as folhas; sem erro de página.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const stubDe = papel => stubAdmin.replace("papel:'admin'", `papel:'${papel}'`);
const JSPDF = readFileSync(new URL('./node_modules/jspdf/dist/jspdf.umd.min.js', import.meta.url), 'utf8');
const QR = readFileSync(new URL('./node_modules/qrcode-generator/qrcode.js', import.meta.url), 'utf8');
const JSQR = readFileSync(new URL('./node_modules/jsqr/dist/jsQR.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', env:{ ...process.env, LANG:'C.UTF-8', LC_ALL:'C.UTF-8' } });

let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir({ vp = { width:1440, height:960 }, hash = '#/', stub = stubAdmin, busca = '', geo = null, teste = null, init = null } = {}){
  /* geo: a posição do celular (a 2.19.2 confere o local no check-in pela folha); sem ela, a permissão fica negada */
  const ctx = await nav.newContext({ viewport: vp, acceptDownloads: true, ...(geo ? { geolocation: geo, permissions: ['geolocation'] } : {}) });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route('**/cdnjs.cloudflare.com/**/jspdf.umd.min.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:JSPDF }));
  await p.route('**/cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:QR }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent/, r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} });
  if (init) await p.addInitScript(init);
  if (teste) await p.addInitScript(t => { window.__teste = { ...(window.__teste || {}), ...t }; }, teste);
  await p.goto('http://localhost:8765/index.html' + busca + hash, { waitUntil:'domcontentloaded' });
  if (!busca) await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(1100);
  return { ctx, p, erros };
}
const ir = async (p, h, espera = 1000) => { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(espera); };
const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);
const escritas = (p, tabela) => p.evaluate(t => (window.__escritas || []).filter(x => x.tabela === t), tabela);
const texto = async (p, sel) => { const l = p.locator(sel).first();
  return (await l.count()) ? ((await l.textContent()) || '').replace(/\s+/g, ' ').trim() : ''; };
const semRolagem = p => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const dia = d => { const x = new Date(); x.setDate(x.getDate() + d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

/* ================= Agenda ================= */
/* ================= Presença e a folha de check-in ================= */
{
  console.log('\nPresença');
  const { ctx, p, erros } = await abrir({ hash:'#/pessoas/presenca' });
  confere('quem está no LABBIO agora', await texto(p, '.pres-hero .n') === '3');
  confere('o placar: o Bruno na frente, a Ana em 2º', /Bruno Tavares/.test(await texto(p, '.plc-l li:first-child')) && /2º/.test(await texto(p, '.plc-eu')));
  confere('as folhas geradas', /CHK-001/.test(await texto(p, '#pres-folhas')));

  /* o QR da folha, lido de volta do que foi desenhado no PDF */
  await p.evaluate(() => precisaDocNRO());
  /* cada documento novo anota os retângulos cheios que desenha */
  await p.evaluate(() => { const J = window.jspdf.jsPDF; window.__rects = [];
    const Espiao = function(...a){ const d = new J(...a), rect = d.rect.bind(d);
      d.rect = (x, y, w, h, st) => { if (st === 'F') window.__rects.push([x, y, w, h]); return rect(x, y, w, h, st); }; return d; };
    Object.assign(Espiao, J); Espiao.API = J.API; window.jspdf.jsPDF = Espiao; });
  confere('a folha ativa não tem botão de baixar o PDF de novo', await p.locator('#pres-folhas button:has-text("PDF")').count() === 0);
  await p.click('button:has-text("Gerar nova folha")'); await p.waitForTimeout(300);
  confere('antes de gerar, avisa que a folha anterior é revogada', /CHK-001 será revogada/.test(await texto(p, 'dialog[open]')));
  await p.click('dialog[open] button:has-text("Gerar nova folha")'); await p.waitForTimeout(300);
  await p.fill('#fl-rot', 'Recepção');
  const [d] = await Promise.all([p.waitForEvent('download', { timeout:15000 }), p.click('#fl-ok')]);
  confere('gerar a folha grava quem e onde', JSON.stringify((await rpcs(p, 'checkin_folha_criar')).pop()) === '{"p_rotulo":"Recepção"}');
  confere('o PDF: CHK-002 FOLHA DE CHECK-IN DO LABBIO.pdf', d.suggestedFilename() === 'CHK-002 FOLHA DE CHECK-IN DO LABBIO.pdf', d.suggestedFilename());
  const doc = await p.evaluate(() => window.__docnro);
  confere('a folha diz o que é e de onde vem', /Check-in no LABBIO/.test(doc.textos.join(' ')) && /Folha CHK-002/.test(doc.textos.join(' '))
    && /Recepção, gerada em .* por Ana Figueiredo/.test(doc.textos.join(' ')), doc.textos);
  await p.addScriptTag({ content: JSQR });
  const lido = await p.evaluate(() => {
    /* o quadrado do QR: 128 mm centrados, a partir de y = 80 mm */
    const q = window.__rects.filter(([x, y, w, h]) => x >= 40 && x <= 170 && y >= 79 && y <= 210 && h < 6);
    const esc = 6, pad = 120, c = document.createElement('canvas');
    c.width = c.height = 128 * esc + pad * 2;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    /* alinhado ao pixel: borda fracionária vira fresta cinza e confunde a leitura */
    const px = v => Math.round(pad + v * esc);
    q.forEach(([x, y, w, h]) => { const x0 = px(x - 41), y0 = px(y - 80); g.fillRect(x0, y0, px(x - 41 + w) - x0, px(y - 80 + h) - y0); });
    const img = g.getImageData(0, 0, c.width, c.height);
    return { n: q.length, texto: window.jsQR(img.data, img.width, img.height)?.data || null };
  });
  confere('o QR desenhado na folha lê o endereço com o token fixo', lido.texto === doc.url
    && /^http:\/\/localhost:8765\/(index\.html)?\?t=F-0c9d8e7f-6a5b-4c3d-8e2f-1a0b9c8d7e6f$/.test(lido.texto), { lido, url: doc.url });

  confere('gerar invalida a anterior: só a nova fica ativa, sem botão de PDF', await p.evaluate(() => {
    const fs = [...document.querySelectorAll('#pres-folhas .pres-folha')];
    return fs.length === 2 && fs.filter(f => !f.classList.contains('off')).length === 1 && !document.querySelector('#pres-folhas button:not(.perigo)'); }));
  await p.click('#pres-folhas .pres-folha:has-text("CHK-002") button:has-text("Revogar")'); await p.waitForTimeout(300);
  await p.click('dialog[open] button:has-text("Revogar")'); await p.waitForTimeout(500);
  confere('revogar a folha', JSON.stringify((await rpcs(p, 'checkin_folha_revogar')).pop()) === '{"p_id":"f2"}');
  confere('nenhum erro de página (presença)', !erros.length, erros);
  await ctx.close();
}
{
  const { ctx, p, erros } = await abrir({ busca:'?t=F-7b1f3c1e-2a4d-4c55-9d7e-0a1b2c3d4e5f', hash:'', geo:{ latitude:-19.870585, longitude:-43.961699, accuracy:20 } });
  await p.waitForTimeout(800);
  const r = (await rpcs(p, 'registrar_checkin_folha')).pop();
  confere('abrir o QR da folha registra pela folha, com o token sem o F-', r?.p_token === '7b1f3c1e-2a4d-4c55-9d7e-0a1b2c3d4e5f', r);
  confere('e manda a posição do celular, com a imprecisão (2.19.2)', Math.abs(r?.p_lat + 19.870585) < 1e-6 && Math.abs(r?.p_lon + 43.961699) < 1e-6 && r?.p_precisao === 20, r);
  confere('e confirma a presença na tela', /Ana/.test(await texto(p, '.ck-nome')), await texto(p, '#v-checkin'));
  confere('nenhum erro de página (check-in pela folha)', !erros.length, erros);
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ busca:'?t=F-00000000-0000-4000-8000-000000000000', hash:'', geo:{ latitude:-19.870585, longitude:-43.961699, accuracy:20 } });
  await p.waitForTimeout(800);
  confere('folha que não existe ou foi revogada não vale', (await rpcs(p, 'registrar_checkin_folha')).length === 1
    && /folha/i.test(await texto(p, '#v-checkin')) && !/Ana/.test(await texto(p, '.ck-nome')), await texto(p, '#v-checkin'));
  await ctx.close();
}
/* ---- 2.19.2: a folha só vale no LABBIO ---- */
const FOLHA = '?t=F-7b1f3c1e-2a4d-4c55-9d7e-0a1b2c3d4e5f';
{
  const { ctx, p } = await abrir({ busca:FOLHA, hash:'', geo:{ latitude:-19.8796, longitude:-43.9617, accuracy:15 } });  // uns 1 km ao sul
  await p.waitForTimeout(800);
  const t = await texto(p, '#v-checkin');
  confere('longe do LABBIO: recusa, com a distância e o raio', /Fora do LABBIO/.test(t) && /\b1,0 km|\b9\d\d m/.test(t) && /150 m/.test(t), t);
  confere('e não registra a presença', !/Boas-vindas|registrado/.test(t) && await p.locator('#v-checkin button:has-text("Tentar de novo")').count() === 1);
  await p.context().setGeolocation({ latitude:-19.870585, longitude:-43.961699, accuracy:20 });
  await p.click('#v-checkin button:has-text("Tentar de novo")'); await p.waitForTimeout(800);
  confere('chegando ao LABBIO, "Tentar de novo" registra', /Boas-vindas, Ana.*Check-in registrado/.test(await texto(p, '#v-checkin')), await texto(p, '#v-checkin'));
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ busca:FOLHA, hash:'', geo:{ latitude:-19.870585, longitude:-43.961699, accuracy:500 } });
  await p.waitForTimeout(800);
  confere('GPS com erro de 500 m: pede um sinal melhor', /Sinal de localização fraco/.test(await texto(p, '#v-checkin')) && /200 m/.test(await texto(p, '#v-checkin')), await texto(p, '#v-checkin'));
  await ctx.close();
}
{
  /* o navegador de teste deixa o pedido pendente; aqui a pessoa nega (código 1) */
  const negada = () => { navigator.geolocation.getCurrentPosition = (_ok, no) => setTimeout(() => no({ code:1, message:'negada' }), 50); };
  const { ctx, p } = await abrir({ busca:FOLHA, hash:'', init:negada });
  await p.waitForTimeout(800);
  confere('sem liberar a localização: explica e não chama o banco', /Libere a localização/.test(await texto(p, '#v-checkin'))
    && (await rpcs(p, 'registrar_checkin_folha')).length === 0, await texto(p, '#v-checkin'));
  confere('e oferece tentar de novo', await p.locator('#v-checkin button:has-text("Tentar de novo")').count() === 1);
  await ctx.close();
}
{
  const semSinal = () => { navigator.geolocation.getCurrentPosition = (_ok, no) => setTimeout(() => no({ code:2, message:'sem sinal' }), 50); };
  const { ctx, p } = await abrir({ busca:FOLHA, hash:'', init:semSinal });
  await p.waitForTimeout(800);
  confere('sem sinal de GPS: orienta a ligar o GPS e tentar de novo', /Sem sinal de localização/.test(await texto(p, '#v-checkin'))
    && /GPS/.test(await texto(p, '#v-checkin')) && (await rpcs(p, 'registrar_checkin_folha')).length === 0, await texto(p, '#v-checkin'));
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ busca:FOLHA, hash:'', geo:{ latitude:-19.8796, longitude:-43.9617, accuracy:15 }, teste:{ checkinLocal:{ ativo:false } } });
  await p.waitForTimeout(800);
  confere('conferência desligada pelo admin: a folha vale em qualquer lugar', /Boas-vindas, Ana.*Check-in registrado/.test(await texto(p, '#v-checkin')), await texto(p, '#v-checkin'));
  await ctx.close();
}
{
  const { ctx, p, erros } = await abrir({ hash:'#/pessoas/presenca' });
  await p.waitForSelector('#pres-local-corpo .pres-local');
  confere('o admin vê o local: ligado, 150 m e as coordenadas do LABBIO', /Conferência ligada/.test(await texto(p, '#pres-local-corpo'))
    && /150 m/.test(await texto(p, '#pres-local-corpo')) && /-19,87059|-19\.87059/.test(await texto(p, '#pres-local-corpo')), await texto(p, '#pres-local-corpo'));
  await p.click('#pres-local-corpo button:has-text("Editar local")'); await p.waitForTimeout(300);
  await p.fill('#lc-raio', '10'); await p.click('#lc-ok');
  confere('raio fora do limite: o formulário recusa', /20 a 5000/.test(await texto(p, '#lc-erro')) && (await rpcs(p, 'checkin_local_salvar')).length === 0);
  await p.fill('#lc-lat', '-19,8706'); await p.fill('#lc-raio', '200'); await p.click('#lc-ok'); await p.waitForTimeout(500);
  const sv = (await rpcs(p, 'checkin_local_salvar')).pop();
  confere('salvar manda os números (vírgula vira ponto) e o raio novo', sv?.p_lat === -19.8706 && sv?.p_raio === 200 && sv?.p_ativo === true, sv);
  confere('e a tela mostra o novo raio', /200 m/.test(await texto(p, '#pres-local-corpo')), await texto(p, '#pres-local-corpo'));
  confere('nenhum erro de página (local do check-in)', !erros.length, erros);
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ hash:'#/pessoas/presenca', stub: stubDe('leitura') });
  confere('quem só lê não vê as folhas de check-in', await p.locator('#pres-folhas').count() === 0 && await p.locator('.pres-hero').count() === 1);
  await ctx.close();
}


{
  console.log('\nCelular');
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/pessoas/presenca' });
  confere('celular: a presença, sem rolagem horizontal', await semRolagem(p));
  confere('nenhum erro de página (celular)', !erros.length, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
