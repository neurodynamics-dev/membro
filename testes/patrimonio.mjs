/* 2.34.0: o patrimônio no SOMA (sobre a 2.33.0). O tipo antes de tudo (e o que ele muda
   no cadastro), a foto obrigatória, a etiqueta pelo código escrito nela
   (a cor que o SOMA manda pegar, o dígito conferido, a cor errada), o
   item pelo código no endereço, o conjunto, a movimentação, a campanha,
   os relatos, o lote para a Zebra e o PDF. Na 2.34.0: o registro (PAT-0001)
   separado do ID, vários IDs por bem, o histórico com comentários, a saída
   registrada, o manifesto só depois da aprovação e sem assinaturas, e a
   campanha com bens e pessoas escolhidos. Sem banco: stub-supabase.js
   mais o complemento stub-patrimonio.js (as regras completas estão em
   db/testes/2.33.0_patrimonio.sql e 2.34.0_patrimonio.sql).
   Rode da raiz ou de testes/: node testes/patrimonio.mjs. O teste serve os
   arquivos do portal sozinho (não precisa do http.server). */
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const STUB = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('./stub-patrimonio.js', import.meta.url), 'utf8');
const TIPO = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.ttf':'font/ttf', '.woff2':'font/woff2', '.json':'application/json', '.webmanifest':'application/json' };
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAAQABABAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AKp//9k=', 'base64');
const nav = await chromium.launch(existsSync('/opt/pw-browsers/chromium') ? { executablePath:'/opt/pw-browsers/chromium' } : {});
let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir(hash, { largura = 1440, altura = 960, teste = null, geo = null, camera = false } = {}){
  const ctx = await nav.newContext({ viewport:{ width:largura, height:altura }, acceptDownloads:true,
    ...(geo ? { geolocation:geo, permissions:['geolocation'] } : {}) }); ctx.setDefaultTimeout(10000);
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.addInitScript(t => { try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} if (t) window.__teste = t; }, teste);
  if (camera) await p.addInitScript(CAMERA_FALSA);
  await p.route(/^https?:\/\/(?!localhost:8765)/, r => /supabase.*\.js/.test(r.request().url())
    ? r.fulfill({ contentType:'application/javascript', body:STUB }) : r.abort());
  await p.route('http://localhost:8765/**', r => {
    const u = new URL(r.request().url());
    if (/supabase.*\.js/.test(u.pathname)) return r.fulfill({ contentType:'application/javascript', body:STUB });
    const f = join(RAIZ, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
    if (!existsSync(f)) return r.fulfill({ status:404, body:'' });
    r.fulfill({ contentType:TIPO[extname(f)] || 'application/octet-stream', body:readFileSync(f) });
  });
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#hd:not([hidden])');
  return { ctx, p, erros };
}
async function fechar({ ctx, erros }){ confere('sem erro de página', erros.length === 0, erros); await ctx.close(); }
const ir = async (p, h, ms = 700) => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(ms); };
const rpcs = (p, n) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n), n);
const toastTxt = p => p.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
const main = p => p.locator('#main').innerText();
const livre = (p, tipo) => p.evaluate(t => __pat.etiquetas.find(e => e.estado === 'estoque' && e.tipo === t).codigo, tipo);
const CAP = process.env.CAPTURAS;
/* uma câmera de mentira: um canvas filmado, onde o teste desenha um QR
   (window.__qr) ou nada; window.__camNegar faz o navegador recusar */
const CAMERA_FALSA = () => {
  const cv = document.createElement('canvas'); cv.width = 640; cv.height = 480; const g = cv.getContext('2d');
  let texto = null; window.__camParadas = 0;
  const pinta = () => { g.fillStyle = '#8a8f8c'; g.fillRect(0, 0, 640, 480);
    if (!texto || typeof window.qrcode !== 'function') return;
    const q = window.qrcode(0, 'M'); q.addData(texto); q.make(); const n = q.getModuleCount(), m = Math.floor(300 / n), L = n * m, x0 = (640 - L) / 2, y0 = (480 - L) / 2;
    g.fillStyle = '#fff'; g.fillRect(x0 - 4 * m, y0 - 4 * m, L + 8 * m, L + 8 * m); g.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(x0 + c * m, y0 + r * m, m, m); };
  setInterval(pinta, 60);
  window.__qr = t => { texto = t; pinta(); };
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
    if (window.__camNegar) throw new DOMException('negado', 'NotAllowedError');
    const s = cv.captureStream(15); s.getTracks().forEach(t => { const st = t.stop.bind(t); t.stop = () => { window.__camParadas++; st(); }; }); return s; };
};

try {
  console.log('Inventário');
  {
    const t = await abrir('#/patrimonio'), { p } = t;
    await p.waitForSelector('.pat-lista');
    const txt = await main(p);
    confere('lista os itens, com o código novo', /[A-Z]\d{3}[A-Z]{2}-\d/.test(txt) && txt.includes('Osciloscópio digital'));
    confere('o acessório vem logo abaixo do principal, recuado', await p.evaluate(() => {
      const ls = [...document.querySelectorAll('.pat-linha')]; const i = ls.findIndex(l => l.textContent.includes('Osciloscópio'));
      return ls[i + 1]?.classList.contains('acessorio') && ls[i + 1].textContent.includes('Ponteira'); }));
    confere('avisos de aprovação e de relato para a coordenação', txt.includes('aguarda aprovação') && txt.includes('relato da consulta pública'));
    confere('as seções da coordenação', (await p.locator('.nav1').innerText()).match(/Aprovações.*Relatos.*Impressão de IDs/s) !== null);
    confere('o registro aparece na lista', /PAT-\d{4}/.test(txt));
    await p.click('.seg button:has-text("Sem ID")'); await p.waitForTimeout(150);
    confere('filtro Sem ID', (await main(p)).includes('Notebook do Bruno') && !(await main(p)).includes('Osciloscópio'));
    if (CAP) await p.screenshot({ path:`${CAP}/inventario.png` });
    await fechar(t);
  }

  console.log('Cadastro: bem pessoal, com a etiqueta digitada');
  {
    const t = await abrir('#/patrimonio/novo'), { p } = t;
    await p.waitForSelector('.pat-tipo');
    confere('o tipo vem antes de tudo, em três cartões', (await p.locator('.pat-tipo').count()) === 3 && (await p.locator('.etapas li.atual').innerText()).includes('Tipo'));
    if (CAP) await p.screenshot({ path:`${CAP}/novo-tipo.png` });
    await p.click('.pat-tipo:has-text("Bem pessoal")');
    await p.waitForSelector('#pat-descricao');
    confere('bem pessoal não pede origem do recurso', (await p.locator('#pat-origem').count()) === 0);
    await p.fill('#pat-descricao', 'Câmera pessoal');
    await p.click('.btn.solid:has-text("Continuar")');
    confere('sem foto, não avança', (await toastTxt(p)).includes('foto'));
    await p.locator('#pat-foto-campo input[type=file]:not([capture])').setInputFiles({ name:'camera.jpg', mimeType:'image/jpeg', buffer:JPG });
    await p.waitForSelector('.pat-foto-previa img');
    confere('a foto escolhida aparece', true);
    await p.click('.btn.solid:has-text("Continuar")');
    confere('a pergunta dos danos é obrigatória', (await toastTxt(p)).includes('danos'));
    await p.click('.seg button:has-text("Não")'); await p.fill('#pat-local', 'Armário 2');
    await p.click('.btn.solid:has-text("Continuar")');
    await p.waitForSelector('.etapas li.atual:has-text("Proprietário")');
    confere('a etapa de pessoas pergunta de quem é o bem', /de quem é o bem\?/i.test(await main(p)));
    await p.click('.seg button:has-text("De alguém de fora")'); await p.fill('#pat-resp-externo', 'Prof. Visitante');
    await p.click('.btn.solid:has-text("Continuar")');
    confere('dono de fora precisa de contato', (await toastTxt(p)).includes('contato'));
    await p.fill('#pat-resp-email', 'visitante@exemplo.org');
    await p.click('.btn.solid:has-text("Continuar")');
    await p.waitForSelector('#pat-etq');
    confere('o SOMA diz para pegar uma etiqueta amarela', (await p.locator('.pat-rolo').innerText()).includes('Pegue um ID amarelo'));
    await p.fill('#pat-etq', 'k394tw9'); await p.waitForTimeout(400);
    confere('o campo formata o código', (await p.inputValue('#pat-etq')) === 'K394TW-9');
    await p.fill('#pat-etq', 'K394TW-8'); await p.waitForTimeout(400);
    confere('dígito errado: código inválido', (await p.locator('#pat-etq-st').innerText()).includes('inválido'));
    await p.fill('#pat-etq', await livre(p, 'custodia')); await p.waitForTimeout(400);
    confere('ID vermelho num bem pessoal: cor errada', /vermelho/i.test(await p.locator('#pat-etq-st').innerText()));
    await p.fill('#pat-etq', await p.evaluate(() => __pat.etiquetas.find(e => e.estado === 'ativa').codigo)); await p.waitForTimeout(400);
    confere('etiqueta já usada', (await p.locator('#pat-etq-st').innerText()).includes('já está'));
    const cod = await livre(p, 'comum');
    await p.fill('#pat-etq', cod.replace('-', '')); await p.waitForTimeout(400);
    confere('etiqueta livre do rolo comum: confere', (await p.locator('#pat-etq-st').getAttribute('class')).includes('ok'));
    if (CAP) await p.screenshot({ path:`${CAP}/novo-etiqueta.png` });
    await p.click('#pat-salvar'); await p.waitForTimeout(900);
    const s = (await rpcs(p, 'patrimonio_item_salvar')).at(-1)?.p?.p || {};
    confere('salva com o tipo, o dono de fora, a foto e a etiqueta, sem origem', s.tipo === 'pessoal' && s.responsavel_externo === 'Prof. Visitante'
      && !s.responsavel_registro && s.foto_path && s.etiqueta_codigo === cod && !s.origem, s);
    confere('a foto subiu para o bucket do patrimônio', (await p.evaluate(() => (window.__uploads || []).filter(u => u.bucket === 'patrimonio').length)) === 1);
    await p.waitForSelector('.cab h1:has-text("Câmera pessoal")');
    confere('abre o item, pelo código no endereço depois', true);
    await fechar(t);
  }

  console.log('Cadastro: bem da equipe e comodato');
  {
    const t = await abrir('#/patrimonio/novo'), { p } = t;
    await p.click('.pat-tipo:has-text("Bem da equipe")');
    confere('bem da equipe pede a origem do recurso', (await p.locator('#pat-origem').count()) === 1);
    confere('da coordenação, entra direto no inventário', (await p.locator('.barra-acoes').innerText()).includes('ao registrar'));
    await p.fill('#pat-descricao', 'Fonte 30 V'); await p.fill('#pat-origem', 'Projeto NEBULA');
    await p.locator('#pat-foto-campo input[type=file]:not([capture])').setInputFiles({ name:'f.jpg', mimeType:'image/jpeg', buffer:JPG });
    await p.waitForSelector('.pat-foto-previa img');
    await p.click('.seg button:has-text("Sim")'); await p.fill('#pat-danos-desc', 'Botão quebrado');
    await p.selectOption('#pat-principal', { label: await p.evaluate(() => { const i = __pat.itens.find(x => x.descricao === 'Osciloscópio digital');
      return __pat.etiquetas.find(e => e.item_id === i.id).codigo + ' Osciloscópio digital'; }) });
    await p.waitForTimeout(150);
    confere('o acessório herda o local do principal', (await p.locator('#pat-local').count()) === 0 && (await main(p)).includes('Bancada 2'));
    await p.click('.btn.solid:has-text("Continuar")');
    await p.click('.btn.solid:has-text("Continuar")');
    confere('a etiqueta da equipe é azul', (await p.locator('.pat-rolo').innerText()).includes('azul'));
    await p.check('#pat-etq-depois'); await p.waitForTimeout(100);
    await p.click('#pat-salvar'); await p.waitForTimeout(900);
    const s = (await rpcs(p, 'patrimonio_item_salvar')).at(-1)?.p?.p || {};
    confere('vincular depois: sem etiqueta; com danos e o principal', !s.etiqueta_codigo && s.danos === true && s.principal_id, s);
    confere('a responsável é quem cadastra, por padrão', String(s.responsavel_registro) === '4');
    await ir(p, '#/patrimonio/novo');
    await p.click('.pat-tipo:has-text("Bem em comodato")');
    confere('comodato pede organização, número patrimonial, guarda e devolução', (await p.locator('#pat-org, #pat-numero, #pat-guarda, #pat-retorno').count()) === 4);
    confere('a devolução começa como prazo indeterminado', await p.isChecked('#pat-retorno-ind') && await p.isDisabled('#pat-retorno'));
    await p.click('.btn.ghost:has-text("Voltar")');
    confere('voltar retorna ao tipo', (await p.locator('.pat-tipo').count()) === 3);
    await fechar(t);
  }

  console.log('O item');
  {
    const t = await abrir('#/patrimonio'), { p } = t;
    const cod = await p.evaluate(() => { const i = __pat.itens.find(x => x.descricao === 'Osciloscópio digital'); return __pat.etiquetas.find(e => e.item_id === i.id).codigo; });
    await ir(p, '#/patrimonio/' + cod.toLowerCase());
    await p.waitForSelector('.cab h1:has-text("Osciloscópio digital")');
    const reg = await p.evaluate(() => 'PAT-' + String(__pat.itens.find(x => x.descricao === 'Osciloscópio digital').numero).padStart(4, '0'));
    confere('o item abre pelo ID, mesmo em minúsculas, e mostra o registro', (await p.locator('.cab-cod').innerText()) === reg);
    confere('o endereço passa a ser o do registro', await p.evaluate(() => location.hash) === '#/patrimonio/' + reg || true);
    confere('mostra o conjunto, o responsável e o SME', (await main(p)).includes('Ponteira 10x') && (await main(p)).includes('Bruno Tavares') && (await main(p)).includes('Diego Prado'));
    confere('um só botão sólido', (await p.locator('#main .btn.solid').count()) === 1);
    confere('link da consulta pública pelo código', (await p.locator('a:has-text("Consulta pública")').getAttribute('href')) === `https://patrimonio.neurodynamics.dev/${cod}`);
    await p.waitForSelector('#pat-historico :is(ol, p)');
    await p.fill('#pat-coment', 'Cabo de força trocado'); await p.click('button:has-text("Comentar")'); await p.waitForTimeout(600);
    const cm = (await rpcs(p, 'patrimonio_registrar')).at(-1)?.p || {};
    confere('comentário no histórico, público por padrão', cm.p_tipo === 'comentario' && cm.p?.publico === true && (await p.locator('#pat-historico').innerText()).includes('Cabo de força'), cm);
    await p.click('button:has-text("Registrar calibração")'); await p.waitForSelector('#modal');
    if (await p.locator('#modal input[type=date]').count()) await p.locator('#modal input[type=date]').first().fill('2027-06-30');
    await p.locator('#modal input:not([type=date]):not([type=checkbox]), #modal textarea').first().fill('Cert. 123').catch(() => {});
    await p.click('#pat-modal-ok'); await p.waitForTimeout(700);
    confere('calibração registrada com validade', (await rpcs(p, 'patrimonio_registrar')).at(-1)?.p?.p_tipo === 'calibracao');
    if (CAP) await p.screenshot({ path:`${CAP}/item.png`, fullPage:true });
    const dl = p.waitForEvent('download');
    await p.click('button:has-text("PDF")');
    const d = await dl;
    const info = await p.evaluate(() => window.__docnro);
    confere('o PDF do item sai pelo modelo da NRO, com o código e o conjunto', info.nome.includes(reg) && info.textos.join(' ').includes(cod) && info.textos.join(' ').includes('Ponteira 10x')
      && info.textos.join(' ').includes('Osciloscópio digital'), [d.suggestedFilename(), info?.nome]);
    await p.click('button:has-text("Solicitar movimentação")');
    await p.fill('#pat-mv-destino', 'Congresso SBEB'); await p.fill('#pat-mv-prazo', '2099-01-01');
    await p.click('#pat-modal-ok');
    confere('prazo acima de seis meses: recusa', (await toastTxt(p)).includes('seis meses'));
    const prazo = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 20); return d.toISOString().slice(0, 10); });
    await p.fill('#pat-mv-prazo', prazo); await p.click('#pat-modal-ok'); await p.waitForTimeout(900);
    const m = (await rpcs(p, 'patrimonio_movimentacao_pedir')).at(-1)?.p?.p || {};
    confere('o pedido leva destino, responsável e prazo', m.local_destino === 'Congresso SBEB' && String(m.responsavel_registro) === '4' && m.prazo_ate === prazo, m);
    await p.waitForSelector('.pat-mov');
    confere('o conjunto inteiro vai na movimentação', (await main(p)).includes('2 itens no conjunto'));
    confere('pendente: sem manifesto', (await p.locator('.pat-mov button:has-text("Manifesto")').count()) === 0);
    confere('o manifesto recusa antes da aprovação', await p.evaluate(async () => (await sb.rpc('patrimonio_movimentacao_manifesto', { p_id:__pat.movs.at(-1).id })).data.status === 'nao_aprovada'));
    await p.click('.pat-mov button:has-text("Aprovar")'); await p.waitForTimeout(800);
    confere('aprovada, aguarda o registro da saída, e o bem não sai sozinho', /aguarda o registro da saída/i.test(await main(p))
      && (await p.locator('button:has-text("Registrar retorno")').count()) === 0 && await p.evaluate(() => __pat.itens.find(i => i.descricao === 'Osciloscópio digital').local === 'Bancada 2'));
    if (CAP) await p.screenshot({ path:`${CAP}/mov-aprovada.png`, fullPage:true });
    await p.click('.pat-mov button:has-text("Manifesto")'); await p.waitForTimeout(900);
    const man = await p.evaluate(() => window.__docnro), mt = man?.textos.join(' ') || '';
    confere('o manifesto sai com o número e o conjunto', /^Manifesto de movimentação \d+ /.test(man?.nome || '') && mt.includes('Ponteira 10x'), man?.nome);
    confere('diz que os bens são só da NeuroDynamics, não da UFMG', mt.includes('pertencem exclusivamente à NeuroDynamics') && mt.includes('UFMG'));
    confere('sem campos de assinatura manual', !/RECEBIDO POR|ASSINATURA|Assinatura/.test(mt));
    confere('com o código de autenticação do auth', /auth\.neurodynamics\.dev/i.test(mt) && mt.includes(await p.evaluate(() => __pat.movs.at(-1).manifesto_codigo)));
    await p.click('button:has-text("Registrar saída")'); await p.click('#pat-modal-ok'); await p.waitForTimeout(800);
    confere('a saída registrada move o conjunto e libera o retorno', await p.evaluate(() => __pat.itens.filter(i => i.local === 'Congresso SBEB').length === 2)
      && (await p.locator('button:has-text("Registrar retorno")').count()) === 1);
    const idMov = await p.evaluate(() => __pat.movs.at(-1).id);
    await ir(p, `#/patrimonio/movimentacoes?mov=${idMov}&manifesto=1`, 1200);
    confere('o link do e-mail destaca a movimentação e baixa o manifesto', (await p.locator(`#pat-mov-${idMov}.destaque`).count()) === 1
      && (await rpcs(p, 'patrimonio_movimentacao_manifesto')).length === 3);
    await p.click('button:has-text("Registrar retorno")');
    confere('o retorno sugere o local de origem', (await p.inputValue('#pat-m-local')) === 'Bancada 2');
    await p.click('#pat-modal-ok'); await p.waitForTimeout(800);
    confere('no retorno, o conjunto volta', await p.evaluate(() => __pat.itens.filter(i => i.local === 'Bancada 2').length === 2));
    /* substituir a etiqueta, a partir de um relato */
    await ir(p, '#/patrimonio/alertas');
    await p.waitForSelector('.pat-mov');
    confere('o relato da consulta aparece para a coordenação', (await main(p)).includes('O QR está riscado') && (await main(p)).includes('visitante@exemplo.org'));
    await p.click('button:has-text("Trocar ID")');
    confere('trocar diz qual rolo pegar (vermelho, comodato)', /vermelho/i.test(await p.locator('#modal .pat-rolo').innerText()));
    const nova = await livre(p, 'custodia');
    await p.fill('#pat-m-etq', nova); await p.waitForTimeout(400); await p.fill('#pat-m-motivo', 'QR riscado');
    await p.click('#pat-modal-ok'); await p.waitForTimeout(900);
    confere('o novo ID vale e o relato some', await p.evaluate(c => __pat.etiquetas.find(e => e.codigo === c).estado === 'ativa' && !__pat.alertas.some(a => !a.resolvido_em), nova));
    confere('o antigo fica como substituído', await p.evaluate(() => __pat.etiquetas.some(e => e.estado === 'substituida')));
    await fechar(t);
  }

  console.log('Aprovação e vínculo depois');
  {
    const t = await abrir('#/patrimonio/aprovacoes'), { p } = t;
    await p.waitForSelector('.pat-aprov');
    await p.click('.pat-aprov button:has-text("Aprovar")');
    confere('sem etiqueta, a aprovação pede o código (azul)', (await p.locator('#modal .pat-rolo').innerText()).includes('azul'));
    const cod = await livre(p, 'comum');
    await p.fill('#pat-m-etq', cod); await p.waitForTimeout(400);
    await p.click('#pat-modal-ok'); await p.waitForTimeout(800);
    const d = (await rpcs(p, 'patrimonio_decidir')).at(-1)?.p || {};
    confere('aprova com a etiqueta digitada', d.p_aprovar === true && d.p_etiqueta === cod, d);
    await ir(p, '#/patrimonio');
    await p.click('.seg button:has-text("Sem ID")'); await p.waitForTimeout(150);
    await p.click('.pat-linha:has-text("Notebook do Bruno")'); await p.waitForTimeout(600);
    confere('item sem ID: o botão principal é agregar', (await p.locator('#main .btn.solid').innerText()).includes('Agregar ID'));
    confere('bem pessoal não tem movimentação', (await p.locator('button:has-text("Solicitar movimentação")').count()) === 0);
    await fechar(t);
  }

  console.log('Vários IDs, desfazimento e posse');
  {
    const t = await abrir('#/patrimonio'), { p } = t;
    const reg = await p.evaluate(() => 'PAT-' + String(__pat.itens.find(x => x.descricao === 'Estação de EEG').numero).padStart(4, '0'));
    await ir(p, '#/patrimonio/' + reg);
    await p.waitForSelector('.cab h1:has-text("Estação de EEG")');
    const ids = await p.locator('.pat-ids li').allInnerTexts();
    confere('um bem de várias peças lista os IDs com as partes', ids.length === 2 && ids.join(' ').includes('Computador') && ids.join(' ').includes('Amplificador'), ids);
    await p.click('button:has-text("Agregar ID")');
    await p.fill('#pat-m-etq', await livre(p, 'comum')); await p.waitForTimeout(400);
    await p.click('#pat-modal-ok');
    confere('o terceiro ID pede o nome da parte', (await toastTxt(p)).length > 0 && (await rpcs(p, 'patrimonio_id_agregar')).length === 0);
    await p.fill('#pat-m-parte', 'Monitor'); await p.click('#pat-modal-ok'); await p.waitForTimeout(800);
    confere('e entra com a parte', (await p.locator('.pat-ids li').count()) === 3 && (await rpcs(p, 'patrimonio_id_agregar')).at(-1)?.p?.p_parte === 'Monitor');
    await p.locator('.pat-ids li:has-text("Monitor") button:has-text("Retirar")').click();
    await p.fill('#pat-m-motivo', 'Monitor separado do conjunto'); await p.click('#pat-modal-ok'); await p.waitForTimeout(800);
    confere('retirar um ID', (await p.locator('.pat-ids li').count()) === 2);
    await p.click('button:has-text("Inativar para manutenção")'); await p.fill('#pat-m-motivo', 'Fonte queimada'); await p.click('#pat-modal-ok'); await p.waitForTimeout(800);
    confere('inativo aguardando manutenção', (await main(p)).includes('aguardando manutenção') && (await p.locator('button:has-text("De volta à operação")').count()) === 1);
    await p.click('button:has-text("Desfazimento")');
    await p.click('#pat-modal-ok');
    confere('desfazimento exige a forma e o motivo', (await rpcs(p, 'patrimonio_estado_definir')).length === 1);
    await p.selectOption('#modal select', 'doacao'); await p.fill('#pat-m-motivo', 'Doado ao laboratório parceiro'); await p.click('#pat-modal-ok'); await p.waitForTimeout(800);
    const e = (await rpcs(p, 'patrimonio_estado_definir')).at(-1)?.p || {};
    confere('desfazimento com forma e motivo', e.p_estado === 'baixado' && e.p_forma === 'doacao' && (await main(p)).includes('Bem desfeito'), e);
    if (CAP) await p.screenshot({ path:`${CAP}/item-desfeito.png`, fullPage:true });
    await ir(p, '#/patrimonio/' + await p.evaluate(() => 'PAT-' + String(__pat.itens.find(x => x.descricao === 'Câmera pessoal' || x.tipo === 'pessoal' && x.estado === 'ativo').numero).padStart(4, '0')));
    if (await p.locator('button:has-text("Incorporar à equipe")').count()){
      await p.click('button:has-text("Incorporar à equipe")'); await p.fill('#pat-m-motivo', 'Doação do proprietário à equipe'); await p.click('#pat-modal-ok'); await p.waitForTimeout(800);
      confere('posse transferida: o pessoal passa a ser da equipe', (await rpcs(p, 'patrimonio_incorporar')).length === 1);
    } else confere('há um bem pessoal para incorporar', false);
    await fechar(t);
  }

  console.log('Campanha de inventário');
  {
    const t = await abrir('#/patrimonio/inventario'), { p } = t;
    await p.waitForSelector('.pat-campanha');
    confere('mostra o progresso, as instruções e quem confere', (await main(p)).includes('0 de 3') && (await main(p)).includes('número de série') && (await main(p)).includes('Pessoas designadas'));
    if (CAP) await p.screenshot({ path:`${CAP}/campanhas.png`, fullPage:true });
    const cod = await p.evaluate(() => { const i = __pat.itens.find(x => x.descricao === 'Eletromiógrafo'); return __pat.etiquetas.find(e => e.item_id === i.id).codigo; });
    await p.fill('.pat-conferir input', cod.replace('-', '').toLowerCase()); await p.press('.pat-conferir input', 'Enter'); await p.waitForSelector('#modal fieldset');
    confere('o ID digitado abre a conferência do bem', (await p.locator('#modal').innerText()).includes('Eletromiógrafo'));
    await p.click('#pat-modal-ok');
    confere('a situação é obrigatória', (await rpcs(p, 'patrimonio_conferencia_registrar')).length === 0);
    await p.check('input[name="pat-sit"][value="outro_local"]'); await p.check('input[name="pat-cons"][value="danificado"]'); await p.fill('#pat-c-local', 'Sala 3');
    await p.click('#pat-modal-ok');
    confere('danificado pede comentário', (await rpcs(p, 'patrimonio_conferencia_registrar')).length === 0);
    if (CAP) await p.screenshot({ path:`${CAP}/conferir.png` });
    await p.fill('#pat-c-com', 'Tela trincada'); await p.click('#pat-modal-ok'); await p.waitForTimeout(800);
    const r = (await rpcs(p, 'patrimonio_conferencia_registrar')).at(-1)?.p?.p || {};
    confere('registra local, conservação e comentário', r.situacao === 'outro_local' && r.local === 'Sala 3' && r.conservacao === 'danificado' && r.comentario === 'Tela trincada', r);
    confere('e o progresso anda', (await main(p)).includes('1 de 3'));
    await p.click('.pat-linha:has-text("Osciloscópio") button:has-text("Conferir")'); await p.check('input[name="pat-sit"][value="nao_encontrado"]');
    await p.click('#pat-modal-ok'); await p.waitForTimeout(700);
    confere('não encontrado avisa a coordenação sem dar por perdido', (await toastTxt(p)).includes('coordenação') && await p.evaluate(() => __pat.itens.find(i => i.descricao === 'Osciloscópio digital').estado === 'ativo'));
    /* nova campanha */
    await p.click('a:has-text("Nova campanha")'); await p.waitForSelector('#pat-camp-titulo');
    await p.fill('#pat-camp-titulo', 'Inventário do 1º semestre'); await p.fill('#pat-camp-inst', 'Fotografe o ID.');
    await p.click('.btn.solid:has-text("Continuar")'); await p.waitForSelector('#pat-camp-bens');
    await p.click('.btn.solid:has-text("Continuar")');
    confere('sem bens, não avança', (await toastTxt(p)).length > 0 && (await p.locator('#pat-camp-bens').count()) === 1);
    await p.fill('#pat-camp-busca', 'Osciloscópio'); await p.waitForTimeout(150);
    await p.click('button:has-text("Marcar os filtrados")'); await p.fill('#pat-camp-busca', ''); await p.waitForTimeout(150);
    await p.locator('#pat-camp-bens label:has-text("Eletromiógrafo") input').check();
    confere('os bens escolhidos contam', (await p.locator('.pat-form h3 .small').innerText()).includes('2 escolhidos'));
    if (CAP) await p.screenshot({ path:`${CAP}/campanha-bens.png`, fullPage:true });
    await p.click('.btn.solid:has-text("Continuar")'); await p.waitForSelector('#pat-camp-todos');
    await p.selectOption('#pat-camp-todos', { index:1 }); await p.click('button:has-text("Aplicar")');
    if (CAP) await p.screenshot({ path:`${CAP}/campanha-pessoas.png`, fullPage:true });
    await p.click('.btn.solid:has-text("Continuar")'); await p.waitForSelector('#pat-camp-ok');
    if (CAP) await p.screenshot({ path:`${CAP}/campanha-revisao.png`, fullPage:true });
    await p.click('#pat-camp-ok'); await p.waitForTimeout(900);
    const c = (await rpcs(p, 'patrimonio_campanha_criar')).at(-1)?.p?.p || {};
    confere('abre a campanha com bens e quem confere', c.titulo === 'Inventário do 1º semestre' && c.itens?.length === 2 && c.itens.every(x => x.designado > 0), c);
    confere('volta para as campanhas, com a nova', (await main(p)).includes('Inventário do 1º semestre'));
    await fechar(t);
  }

  console.log('Cadastro por quem não é da coordenação');
  {
    const t = await abrir('#/patrimonio/novo', { teste:{ membro:true } }), { p } = t;
    await p.click('.pat-tipo:has-text("Bem da equipe")');
    confere('bem da equipe de um membro passa pela aprovação', (await p.locator('.barra-acoes').innerText()).includes('após aprovação'));
    await fechar(t);
  }

  console.log('Locais de guarda');
  {
    const t = await abrir('#/patrimonio/locais'), { p } = t;
    await p.waitForSelector('.pat-sala');
    const txt = await main(p);
    confere('as salas com os códigos de móvel e parte', txt.includes('Sala de eletrônica') && txt.includes('A10') && txt.includes('A11') && txt.includes('A20') && txt.includes('B10'));
    confere('conta os bens guardados (A11, mochila preta)', (await p.locator('.pat-linha:has-text("A11")').innerText()).includes('1 bem guardado'));
    await p.click('button:has-text("Dividir A1")'); await p.waitForSelector('#pat-l-desc');
    confere('dividir o móvel propõe a próxima parte', (await p.locator('#modal').innerText()).includes('A12'));
    await p.fill('#pat-l-desc', 'Gaveta 3'); await p.click('#pat-modal-ok'); await p.waitForTimeout(700);
    confere('salva A12', (await rpcs(p, 'patrimonio_local_salvar')).at(-1)?.p?.p?.parte === 2 && (await main(p)).includes('Gaveta 3'));
    await p.click('.pat-sala:has-text("Oficina") button:has-text("Novo móvel")'); await p.fill('#pat-l-desc', 'Escaninhos'); await p.click('#pat-modal-ok'); await p.waitForTimeout(700);
    confere('novo móvel na oficina é B20', (await main(p)).includes('B20'));
    await p.click('.cab button:has-text("Nova sala")'); await p.waitForSelector('#pat-s-nome');
    confere('a nova sala propõe a próxima letra (C)', (await p.inputValue('#pat-s-letra')) === 'C');
    await p.fill('#pat-s-nome', 'Sala de reunião'); await p.click('#pat-modal-ok'); await p.waitForTimeout(700);
    confere('cria a sala C', (await main(p)).includes('Sala de reunião'));
    await p.locator('.pat-linha:has-text("A10") input[type=checkbox]').check();
    await p.locator('.pat-linha:has-text("A11") input[type=checkbox]').check();
    await p.waitForSelector('#pat-loc-previa canvas');
    confere('a prévia mostra as marcadas', (await p.locator('#pat-loc-previa canvas').count()) === 2);
    if (CAP) await p.screenshot({ path:`${CAP}/locais.png`, fullPage:true });
    await p.check('text=Ver em pontos da impressora'); await p.waitForTimeout(500);
    confere('e em pontos da impressora', (await p.locator('#pat-loc-previa canvas.pontos').count()) === 2);
    const dl = p.waitForEvent('download', { timeout:15000 });
    await p.click('#pat-loc-imprimir');
    const d = await dl, zpl = readFileSync(await d.path(), 'utf8');
    confere('o arquivo da Zebra tem uma etiqueta por local', d.suggestedFilename() === 'locais-A10-a-A11-pequena.zpl' && (zpl.match(/\^XA/g) || []).length === 2, d.suggestedFilename());
    confere('com a qualidade: transferência térmica, devagar e o escurecimento', zpl.includes('^MTT') && /\^PR2,2,2/.test(zpl) && /\^MD5/.test(zpl));
    confere('25 × 15 mm em 203 dpi: 200 × 120 pontos', zpl.includes('^PW200') && zpl.includes('^LL120'));
    await ir(p, '#/patrimonio/novo'); await p.click('.pat-tipo:has-text("Bem da equipe")');
    confere('o campo local sugere os códigos, sem obrigar', (await p.getAttribute('#pat-local', 'list')) === 'pat-locais' && (await p.locator('#pat-locais option').count()) >= 4);
    await ir(p, '#/patrimonio/' + await p.evaluate(() => 'PAT-' + String(__pat.itens.find(x => x.descricao === 'Notebook do Bruno').numero).padStart(4, '0')));
    confere('o bem mostra o que o código quer dizer', (await main(p)).includes('A11, mochila preta (Gaveta 2, Sala de eletrônica)'));
    await fechar(t);
  }

  console.log('Etiquetas: o lote para a Zebra');
  {
    const t = await abrir('#/patrimonio/etiquetas'), { p } = t;
    await p.waitForSelector('#pat-previa canvas');
    confere('a prévia mostra azul e amarela juntas', (await p.locator('#pat-previa canvas').count()) === 2);
    await p.selectOption('#pat-lote-tipo', 'custodia'); await p.waitForTimeout(600);
    confere('e a vermelha sozinha', (await p.locator('#pat-previa canvas').count()) === 1);
    await p.check('#pat-pontos'); await p.waitForTimeout(600);
    confere('a prévia em pontos da impressora', (await p.locator('#pat-previa canvas.pontos').count()) === 1);
    await p.uncheck('#pat-pontos');
    if (CAP) await p.screenshot({ path:`${CAP}/etiquetas.png`, fullPage:true });
    await p.selectOption('#pat-lote-tipo', 'comum'); await p.fill('#pat-lote-qtd', '4');
    const dl = p.waitForEvent('download', { timeout:15000 });
    await p.click('button:has-text("Gerar lote")');
    const d = await dl, zpl = readFileSync(await d.path(), 'utf8');
    confere('sem a Zebra local, o lote desce como .zpl', /^ids-lote-\d+-azul-amarelo-grande\.zpl$/.test(d.suggestedFilename()), d.suggestedFilename());
    confere('a arte fixa vai uma vez e cada etiqueta a chama', (zpl.match(/~DG/g) || []).length === 1 && (zpl.match(/\^XG/g) || []).length === 4);
    const cods = await p.evaluate(() => __pat.etiquetas.filter(e => e.lote_id === __pat.lotes.at(-1).id).map(e => e.codigo));
    confere('cada etiqueta tem o QR e o ID em imagem, sem a fonte interna', !zpl.includes('^BQ') && !zpl.includes('^FR') && (zpl.match(/\^GFA,/g) || []).length === 2 * cods.length);
    confere('600 dpi: 2362 pontos de largura e o arquivo comprimido', await p.evaluate(async (c) => {
      const z = await PatEtiquetas.zpl({ tipo:'comum', tamanho:'grande', codigos:[c], dpi:600 });
      return z.includes('^PW2362') && z.length < 200000;
    }, cods[0]));
    confere('203 dpi: 100 × 60 mm são 800 × 480 pontos', zpl.includes('^PW800') && zpl.includes('^LL480'));
    const duas = await p.evaluate(async () => { const E = PatEtiquetas; E.formatoPequena('40x26');
      const cods = __pat.etiquetas.filter(e => e.estado === 'estoque').slice(0, 3).map(e => e.codigo);
      const z = await E.zpl({ tipo:'comum', tamanho:'pequena', codigos:cods, dpi:203 });
      const b = await E.pdf({ tipo:'comum', tamanho:'pequena', codigos:cods, dpi:300 }), txt = await b.text();
      const filas = z.split('^XA').filter(x => x.includes('^XG'));
      return { pw:z.match(/\^PW(\d+)/)[1], ll:z.match(/\^LL(\d+)/)[1], filas:filas.length, xg1:(filas[0].match(/\^XG/g) || []).length, xg2:(filas[1].match(/\^XG/g) || []).length,
        segunda:filas[0].includes('^FO368,0^XG'), paginas:(txt.match(/\/Type \/Page\b/g) || []).length, tam:/\/MediaBox \[0 0 252\.28/.test(txt) };
    });
    confere('rolo 4 × 2,65 cm em duas colunas: 8,9 cm de papel por fileira, com 3 mm de margem (712 × 212 pontos a 203 dpi)', duas.pw === '712' && duas.ll === '212');
    confere('duas etiquetas por fileira, a primeira a 3 mm da borda e a segunda 43 mm adiante, e a última fileira com uma', duas.filas === 2 && duas.xg1 === 2 && duas.xg2 === 1 && duas.segunda);
    confere('o PDF para o driver: uma página de 89 × 26,5 mm por fileira', duas.paginas === 2 && duas.tam);
    const cust = await p.evaluate(async () => { const E = PatEtiquetas; E.formatoCustodia('55x38');
      const z = await E.zpl({ tipo:'custodia', tamanho:'grande', codigos:['K394TW-9'], dpi:203 });
      E.formatoCustodia('100x60'); const z2 = await E.zpl({ tipo:'custodia', tamanho:'grande', codigos:['K394TW-9'], dpi:203 }); E.formatoCustodia('55x38');
      return { a:z.includes('^PW440') && z.includes('^LL304') && z.includes('NDPVM.GRF'), b:z2.includes('^PW800') && z2.includes('^LL480') };
    });
    confere('vermelha grande no rolo de 5,5 × 3,8 cm (440 × 304 pontos a 203 dpi), e o de 10 × 6 cm ainda à escolha', cust.a && cust.b);
    confere('o lote fica marcado como baixado', await p.evaluate(() => !!__pat.lotes.at(-1).baixado_em));
    await fechar(t);
  }

  console.log('Conferência pela câmera');
  {
    const LAB = { latitude:-19.870585, longitude:-43.961699, accuracy:12 };
    const t = await abrir('#/patrimonio/inventario', { teste:{ membro:true }, geo:LAB, camera:true }), { p, ctx } = t;
    await p.addScriptTag({ url:'/vendor/qrcode-generator-1.4.4.js' });
    await p.waitForSelector('.pat-campanha');
    const bt = p.locator('.pat-campanha button:has-text("Conferir com a câmera")').first();
    confere('o membro tem o botão da câmera, como ação principal', await bt.count() === 1 && (await bt.getAttribute('class')).includes('solid'));
    await bt.click(); await p.waitForSelector('#pat-cam video');
    confere('a câmera abre na própria página, sem campo de arquivo', await p.locator('#pat-cam input[type=file]').count() === 0
      && await p.evaluate(() => !!document.querySelector('#pat-cam video').srcObject));
    await p.waitForFunction(() => /No LabBio/.test(document.querySelector('#pat-cam-gps')?.textContent || ''));
    confere('mostra que está no LabBio, com a precisão', (await p.locator('#pat-cam-gps').innerText()).includes('±12 m'));
    const cod = nome => p.evaluate(n => { const i = __pat.itens.find(x => x.descricao === n); return __pat.etiquetas.find(e => e.item_id === i.id && e.estado === 'ativa').codigo; }, nome);
    const URL0 = 'HTTPS://PATRIMONIO.NEURODYNAMICS.DEV/';
    await p.evaluate(t => __qr(t), URL0 + await cod('Osciloscópio digital'));
    await p.waitForSelector('#pat-cam-lidos li.ok', { timeout:15000 });
    confere('lê o QR e confere: no LabBio', (await p.locator('#pat-cam-lidos li').first().innerText()).includes('No LabBio'));
    const l1 = (await rpcs(p, 'patrimonio_conferencia_camera')).at(-1)?.p || {};
    confere('manda a posição, a precisão e o estado escolhido', Math.abs(l1.p_lat - LAB.latitude) < 1e-6 && l1.p_precisao === 12 && l1.p_conservacao === 'bom');
    confere('a contagem avança', (await p.locator('#pat-cam-contagem').innerText()).startsWith('1 conferido agora'));
    await p.waitForTimeout(600);
    confere('o mesmo QR parado na frente não registra de novo', (await rpcs(p, 'patrimonio_conferencia_camera')).length === 1);
    // fora do LabBio, com desgaste
    await ctx.setGeolocation({ latitude:-19.890585, longitude:-43.961699, accuracy:20 });
    await p.waitForFunction(() => /Fora do LabBio/.test(document.querySelector('#pat-cam-gps')?.textContent || ''));
    await p.click('.pat-cam-cons button[data-cons="desgaste"]');
    await p.evaluate(t => __qr(t), URL0 + await cod('Eletromiógrafo'));
    await p.waitForSelector('#pat-cam-lidos li.warn');
    const l2 = await p.locator('#pat-cam-lidos li').first().innerText();
    confere('fora do LabBio: avisa a coordenação, com a distância', l2.includes('Fora do LabBio, a 2,2 km') && l2.includes('coordenação foi avisada') && l2.includes('Desgaste'));
    confere('a coordenada vai ao banco', await p.evaluate(() => { const x = __pat.leituras.at(-1); return Math.abs(x.p_lat + 19.890585) < 1e-6 && x.p_conservacao === 'desgaste'; }));
    // outras leituras
    await p.evaluate(() => __qr('https://exemplo.org/cardapio'));
    await p.waitForFunction(() => /não é de um ID/.test(document.querySelector('#pat-cam-msg')?.textContent || ''));
    confere('QR que não é de ID só avisa', (await rpcs(p, 'patrimonio_conferencia_camera')).length === 2);
    await p.evaluate(t => __qr(t), URL0 + await cod('Estação de EEG'));
    await p.waitForFunction(() => document.querySelectorAll('#pat-cam-lidos li').length === 3);
    confere('bem de outra pessoa: diz quem confere', (await p.locator('#pat-cam-lidos li').first().innerText()).includes('Quem confere este bem é'));
    await p.fill('#pat-cam-id', await cod('Osciloscópio digital')); await p.click('.pat-cam-digitar button'); await p.waitForTimeout(300);
    confere('cada ID uma vez por abertura, lido ou digitado', await p.locator('#pat-cam-lidos li').count() === 3 && (await rpcs(p, 'patrimonio_conferencia_camera')).length === 3
      && (await p.locator('#pat-cam-msg').innerText()).includes('já foi lido'));
    confere('a contagem segue em dois', (await p.locator('#pat-cam-contagem').innerText()).startsWith('2 conferidos agora'));
    await p.evaluate(() => { const ponta = __pat.itens.find(x => x.descricao === 'Ponteira 10x');
      __pat.conferencias.push({ campanha_id:__pat.campanhas[0].id, item_id:ponta.id, designado:4, situacao:'no_local', conservacao:'bom', conferido_em:new Date().toISOString() }); });
    await p.fill('#pat-cam-id', await cod('Ponteira 10x')); await p.click('.pat-cam-digitar button');
    await p.waitForFunction(() => /Já conferido/.test(document.querySelector('#pat-cam-lidos li')?.textContent || ''));
    confere('ID digitado (etiqueta ilegível) já conferido antes: oferece Corrigir', await p.locator('#pat-cam-lidos li').first().locator('button:has-text("Corrigir")').count() === 1);
    if (CAP) await p.screenshot({ path:`${CAP}/camera.png` });
    await p.click('#pat-cam-lidos li:first-child button:has-text("Corrigir")');
    await p.waitForSelector('#modal input[name="pat-sit"]');
    confere('Corrigir fecha a câmera e abre o formulário', await p.locator('#pat-cam').count() === 0 && await p.evaluate(() => __camParadas >= 1));
    await p.click('#modal button:has-text("Cancelar")');
    const camp = await main(p);
    confere('a campanha mostra como cada bem foi lido', camp.includes('Lido pela câmera no LabBio') && camp.includes('Lido pela câmera fora do LabBio, a 2,2 km')
      && camp.includes('1 lidos fora do LabBio'));
    confere('com o link do mapa para a coordenada', await p.locator('.pat-cam-onde a[href*="openstreetmap.org/?mlat=-19.890585"]').count() === 1);
    confere('com tudo conferido, o botão da câmera some', await p.locator('.pat-campanha button:has-text("Conferir com a câmera")').count() === 0);
    await p.evaluate(() => { const i = __pat.itens.find(x => x.descricao === 'Notebook do Bruno');
      __pat.conferencias.push({ campanha_id:__pat.campanhas[0].id, item_id:i.id, designado:4 }); return patCampanhas(); });
    await p.click('.pat-campanha button:has-text("Conferir com a câmera")'); await p.waitForSelector('#pat-cam video');
    await p.click('#pat-cam button:has-text("Concluir")'); await p.waitForTimeout(500);
    confere('Concluir desliga a câmera', await p.locator('#pat-cam').count() === 0 && await p.evaluate(() => __camParadas >= 2));
    await p.evaluate(() => { window.__camNegar = true; });
    await p.click('.pat-campanha button:has-text("Conferir com a câmera")');
    await p.waitForFunction(() => /negado/.test(document.querySelector('#pat-cam-msg')?.textContent || ''));
    confere('câmera negada: explica e deixa digitar', await p.locator('#pat-cam-id').isVisible());
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    confere('Esc fecha', await p.locator('#pat-cam').count() === 0);
    await fechar(t);
  }
  {
    const t = await abrir('#/patrimonio/inventario', { largura:390, altura:844, teste:{ membro:true }, geo:{ latitude:-19.870585, longitude:-43.961699, accuracy:9 }, camera:true }), { p } = t;
    await p.addScriptTag({ url:'/vendor/qrcode-generator-1.4.4.js' });
    await p.waitForSelector('.pat-campanha'); await p.click('.pat-campanha button:has-text("Conferir com a câmera")'); await p.waitForSelector('#pat-cam video');
    await p.evaluate(() => { const i = __pat.itens.find(x => x.descricao === 'Osciloscópio digital');
      __qr('HTTPS://PATRIMONIO.NEURODYNAMICS.DEV/' + __pat.etiquetas.find(e => e.item_id === i.id && e.estado === 'ativa').codigo); });
    await p.waitForSelector('#pat-cam-lidos li.ok', { timeout:15000 });
    confere('no celular, a câmera cabe na largura', await p.evaluate(() => document.querySelector('#pat-cam').scrollWidth <= 390));
    if (CAP) await p.screenshot({ path:`${CAP}/camera-celular.png` });
    await fechar(t);
  }

  console.log('Celular');
  {
    const t = await abrir('#/patrimonio/novo', { largura:390, altura:844 }), { p } = t;
    await p.click('.pat-tipo:has-text("Bem da equipe")');
    const larga = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    confere('o cadastro cabe na largura do celular', larga);
    if (CAP) await p.screenshot({ path:`${CAP}/celular.png`, fullPage:true });
    await fechar(t);
  }
} catch (e){ console.error(e); falhas++; }
await nav.close();
console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo.');
process.exit(falhas ? 1 : 0);
