/* 2.33.0: o patrimônio no SOMA. O tipo antes de tudo (e o que ele muda
   no cadastro), a foto obrigatória, a etiqueta pelo código escrito nela
   (a cor que o SOMA manda pegar, o dígito conferido, a cor errada), o
   item pelo código no endereço, o conjunto, a movimentação, a campanha,
   os relatos, o lote para a Zebra e o PDF. Sem banco: stub-supabase.js
   mais o complemento stub-patrimonio.js (as regras completas estão em
   db/testes/2.33.0_patrimonio.sql).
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
async function abrir(hash, { largura = 1440, altura = 960 } = {}){
  const ctx = await nav.newContext({ viewport:{ width:largura, height:altura }, acceptDownloads:true }); ctx.setDefaultTimeout(10000);
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} });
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
    confere('as seções da coordenação', (await p.locator('.nav1').innerText()).match(/Aprovações.*Relatos.*Etiquetas/s) !== null);
    await p.click('.seg button:has-text("Sem etiqueta")'); await p.waitForTimeout(150);
    confere('filtro Sem etiqueta', (await main(p)).includes('Notebook do Bruno') && !(await main(p)).includes('Osciloscópio'));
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
    confere('o SOMA diz para pegar uma etiqueta amarela', (await p.locator('.pat-rolo').innerText()).includes('Pegue uma etiqueta amarela'));
    await p.fill('#pat-etq', 'k394tw9'); await p.waitForTimeout(400);
    confere('o campo formata o código', (await p.inputValue('#pat-etq')) === 'K394TW-9');
    await p.fill('#pat-etq', 'K394TW-8'); await p.waitForTimeout(400);
    confere('dígito errado: código inválido', (await p.locator('#pat-etq-st').innerText()).includes('inválido'));
    await p.fill('#pat-etq', await livre(p, 'custodia')); await p.waitForTimeout(400);
    confere('etiqueta vermelha num bem pessoal: cor errada', (await p.locator('#pat-etq-st').innerText()).includes('vermelha'));
    await p.fill('#pat-etq', await p.evaluate(() => __pat.etiquetas.find(e => e.estado === 'ativa').codigo)); await p.waitForTimeout(400);
    confere('etiqueta já usada', (await p.locator('#pat-etq-st').innerText()).includes('já está vinculada'));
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
    confere('e avisa que entra após aprovação', (await p.locator('.barra-acoes').innerText()).includes('aprovação'));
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
    confere('o item abre pelo código, mesmo em minúsculas', (await p.locator('.cab-cod').innerText()) === cod);
    confere('mostra o conjunto, o responsável e o SME', (await main(p)).includes('Ponteira 10x') && (await main(p)).includes('Bruno Tavares') && (await main(p)).includes('Diego Prado'));
    confere('um só botão sólido', (await p.locator('#main .btn.solid').count()) === 1);
    confere('link da consulta pública pelo código', (await p.locator('a:has-text("Consulta pública")').getAttribute('href')) === `https://patrimonio.neurodynamics.dev/${cod}`);
    await p.waitForSelector('#pat-historico :is(ol, p)');
    if (CAP) await p.screenshot({ path:`${CAP}/item.png`, fullPage:true });
    const dl = p.waitForEvent('download');
    await p.click('button:has-text("PDF")');
    const d = await dl;
    const info = await p.evaluate(() => window.__docnro);
    confere('o PDF do item sai pelo modelo da NRO, com o código e o conjunto', info.nome.includes(cod) && info.textos.join(' ').includes('Ponteira 10x')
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
    await p.click('.pat-mov button:has-text("Aprovar")'); await p.waitForTimeout(800);
    confere('aprovada, aparece em andamento com retorno e prorrogação', /em andamento/i.test(await main(p)) && (await p.locator('button:has-text("Registrar retorno")').count()) === 1);
    await p.click('.pat-mov button:has-text("Manifesto")'); await p.waitForTimeout(900);
    const man = await p.evaluate(() => window.__docnro);
    confere('o manifesto sai com o número, o conjunto e as assinaturas', /^Manifesto de movimentação \d+ /.test(man?.nome || '')
      && man.textos.join(' ').includes('Ponteira 10x') && man.textos.join(' ').includes('Recebido por'.toUpperCase()), man?.nome);
    const idMov = await p.evaluate(() => __pat.movs.at(-1).id);
    await ir(p, `#/patrimonio/movimentacoes?mov=${idMov}&manifesto=1`, 1200);
    confere('o link do e-mail destaca a movimentação e baixa o manifesto', (await p.locator(`#pat-mov-${idMov}.destaque`).count()) === 1
      && (await rpcs(p, 'patrimonio_movimentacao_manifesto')).length === 2);
    await p.click('button:has-text("Registrar retorno")');
    confere('o retorno sugere o local de origem', (await p.inputValue('#pat-m-local')) === 'Bancada 2');
    await p.click('#pat-modal-ok'); await p.waitForTimeout(800);
    confere('no retorno, o conjunto volta', await p.evaluate(() => __pat.itens.filter(i => i.local === 'Bancada 2').length === 2));
    /* substituir a etiqueta, a partir de um relato */
    await ir(p, '#/patrimonio/alertas');
    await p.waitForSelector('.pat-mov');
    confere('o relato da consulta aparece para a coordenação', (await main(p)).includes('O QR está riscado') && (await main(p)).includes('visitante@exemplo.org'));
    await p.click('button:has-text("Substituir etiqueta")');
    confere('substituir diz qual rolo pegar (vermelha, comodato)', (await p.locator('#modal .pat-rolo').innerText()).includes('vermelha'));
    const nova = await livre(p, 'custodia');
    await p.fill('#pat-m-etq', nova); await p.waitForTimeout(400); await p.fill('#pat-m-motivo', 'QR riscado');
    await p.click('#pat-modal-ok'); await p.waitForTimeout(900);
    confere('a nova etiqueta vale e o relato some', await p.evaluate(c => __pat.etiquetas.find(e => e.codigo === c).estado === 'ativa' && !__pat.alertas.some(a => !a.resolvido_em), nova));
    confere('e o endereço passa a ser o do código novo', (await p.evaluate(() => location.hash)).endsWith(nova));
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
    await p.click('.seg button:has-text("Sem etiqueta")'); await p.waitForTimeout(150);
    await p.click('.pat-linha:has-text("Notebook do Bruno")'); await p.waitForTimeout(600);
    confere('item sem etiqueta: o botão principal é vincular', (await p.locator('#main .btn.solid').innerText()).includes('Vincular etiqueta'));
    confere('bem pessoal não tem movimentação', (await p.locator('button:has-text("Solicitar movimentação")').count()) === 0);
    await fechar(t);
  }

  console.log('Campanha de inventário');
  {
    const t = await abrir('#/patrimonio/inventario'), { p } = t;
    await p.waitForSelector('.pat-campanha');
    confere('bem pessoal fica fora da campanha', !(await main(p)).includes('Notebook do Bruno'));
    const cod = await p.evaluate(() => { const i = __pat.itens.find(x => x.descricao === 'Eletromiógrafo'); return __pat.etiquetas.find(e => e.item_id === i.id).codigo; });
    await p.fill('.pat-conferir input', cod.replace('-', '').toLowerCase()); await p.press('.pat-conferir input', 'Enter'); await p.waitForTimeout(800);
    confere('confere pelo código digitado', (await toastTxt(p)).includes('conferido') && (await main(p)).includes('1 de'));
    await p.click('.pat-linha:has-text("Osciloscópio") button:has-text("Não encontrado")'); await p.waitForTimeout(700);
    confere('não encontrado avisa sem dar por perdido', (await toastTxt(p)).includes('coordenação decide') && await p.evaluate(() => __pat.itens.find(i => i.descricao === 'Osciloscópio digital').estado === 'ativo'));
    await fechar(t);
  }

  console.log('Etiquetas: o lote para a Zebra');
  {
    const t = await abrir('#/patrimonio/etiquetas'), { p } = t;
    await p.waitForSelector('#pat-previa canvas');
    confere('a prévia mostra azul e amarela juntas', (await p.locator('#pat-previa canvas').count()) === 2);
    await p.selectOption('#pat-lote-tipo', 'custodia'); await p.waitForTimeout(600);
    confere('e a vermelha sozinha', (await p.locator('#pat-previa canvas').count()) === 1);
    if (CAP) await p.screenshot({ path:`${CAP}/etiquetas.png`, fullPage:true });
    await p.selectOption('#pat-lote-tipo', 'comum'); await p.fill('#pat-lote-qtd', '4');
    const dl = p.waitForEvent('download', { timeout:15000 });
    await p.click('button:has-text("Gerar lote")');
    const d = await dl, zpl = readFileSync(await d.path(), 'utf8');
    confere('sem a Zebra local, o lote desce como .zpl', d.suggestedFilename() === 'etiquetas-lote-4-azul-amarela-grande.zpl', d.suggestedFilename());
    confere('a arte fixa vai uma vez e cada etiqueta a chama', (zpl.match(/~DG/g) || []).length === 1 && (zpl.match(/\^XG/g) || []).length === 4);
    const cods = await p.evaluate(() => __pat.etiquetas.filter(e => e.lote_id === __pat.lotes.at(-1).id).map(e => e.codigo));
    confere('cada etiqueta tem o QR da consulta e o código vazado', cods.every(c => zpl.includes(`A HTTPS://PATRIMONIO.NEURODYNAMICS.DEV/${c}`.replace(' ', '')) && zpl.includes(`^FR^FD${c}^FS`)));
    confere('203 dpi: 100 × 60 mm são 800 × 480 pontos', zpl.includes('^PW800') && zpl.includes('^LL480'));
    confere('o lote fica marcado como baixado', await p.evaluate(() => !!__pat.lotes.at(-1).baixado_em));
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
