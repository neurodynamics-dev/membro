/* Relatórios (#/admin/relatorios): quais cada papel alcança, na lista E na
   busca, e o que cada um gera. Confere, com asserção:
     papel    a gestão vê os sete; quem só lê não vê o quadro nem os
              autorizados, nem na busca, nem chamando a função direto;
     gerar    o gerador de PDF e o de planilha descem na hora (sem eles a
              tela dizia "não foi possível gerar"), a lista sai com quem o
              recorte pede, e o que falta preencher aparece no campo;
     e-mails  a lista da equipe e a dos candidatos, com a fase e o Cco.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(process.argv[2] || new URL('./stub-supabase.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
/* o autotable e o xlsx vêm da internet: aqui, só o que a tela usa deles, guardando o que recebeu */
const TABELA = `(function(){ var A = window.jspdf.jsPDF.API; A.autoTable = function(o){ (window.__desenho = window.__desenho || []).push({ head:o.head, body:o.body }); this.lastAutoTable = { finalY:(o.startY || 0) + 40 }; return this; }; })();`;
const XLSX = `window.XLSX = { utils:{ json_to_sheet:r => (window.__planilha = r, {}), book_new:() => ({}), book_append_sheet(){} }, writeFile:(b, n) => { window.__xlsx = n; } };`;
let falhas = 0;
const confere = (nome, ok, detalhe) => { console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`); if (!ok) falhas++; };
async function abrir({ stub = stubAdmin, vp = { width:1340, height:1000 } } = {}){
  const ctx = await nav.newContext({ viewport:vp, acceptDownloads:true }), p = await ctx.newPage(), erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route('**/jspdf.plugin.autotable.min.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:TABELA }));
  await p.route('**/xlsx.full.min.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:XLSX }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent/, r => r.abort());
  await p.goto('http://localhost:8765/index.html#/admin/relatorios', { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])'); await p.waitForTimeout(1400);
  return { ctx, p, erros };
}
const itens = p => p.evaluate(() => [...document.querySelectorAll('#sec-relatorios .n-item b, #sec-relatorios .n-item .t')].map(x => x.textContent.trim()).filter(Boolean));
const acha = (p, q) => p.evaluate(q => FONTES_BUSCA.flatMap(f => f.buscar(q)).map(i => i.titulo), q);
const janela = p => p.evaluate(() => document.querySelector('dialog[open] h2, dialog[open] h3')?.textContent || '');
const ultima = p => p.evaluate(() => (window.__desenho || []).at(-1));

{
  console.log('\nA gestão');
  const { ctx, p, erros } = await abrir();
  confere('os sete relatórios', await p.locator('#sec-relatorios .n-item').count() === 7, await itens(p));
  confere('a busca acha o quadro e os autorizados', (await acha(p, 'quadro completo')).includes('Quadro completo') && (await acha(p, 'autorizados')).includes('Lista de autorizados'));

  await p.click('#sec-relatorios .n-item:has-text("Lista para a portaria")'); await p.waitForSelector('dialog[open]');
  await p.click('#rel-gerar'); await p.waitForTimeout(900);
  confere('portaria sem local não gera, e diz o que falta', /Escolha um local de acesso/.test(await p.textContent('#rel-erro')) && !await ultima(p));
  await p.click('.n-escolha:has([name=l-port])'); await p.click('#rel-gerar'); await p.waitForTimeout(300);
  confere('sem telefone, o erro fica no campo', /telefone/.test(await p.textContent('#rp-tel-er')) && await p.evaluate(() => document.activeElement?.id) === 'rp-tel');
  await p.fill('#rp-tel', '(31) 90000-0000');
  const [d] = await Promise.all([p.waitForEvent('download', { timeout:15000 }), p.click('#rel-gerar')]);
  const ativos = await p.evaluate(() => state.membros.filter(m => m.status === 'Ativo').map(m => m.nome).sort((a, b) => a.localeCompare(b, 'pt-BR')));
  confere('a lista sai em PDF, com os ativos em ordem', /^NRO-PES_lista_portaria_.*\.pdf$/.test(d.suggestedFilename()) && JSON.stringify((await ultima(p)).body.map(l => l[0])) === JSON.stringify(ativos), (await ultima(p)).body.length);
  await p.waitForTimeout(300);
  confere('e a janela leva ao e-mail da Seção de Logística', await janela(p) === 'Lista gerada' && await p.locator('dialog[open] a[href*="slog%40eng.ufmg.br"]').count() === 1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  await p.evaluate(() => modalQuadro()); await p.waitForSelector('dialog[open]');
  await p.click('.n-folha-pe .btn.ghost'); await p.waitForTimeout(900);
  confere('o quadro sai em planilha, com todas as fichas', /^NRO-PES_quadro_.*\.xlsx$/.test(await p.evaluate(() => window.__xlsx || '')) && await p.evaluate(() => window.__planilha.length === state.membros.length));
  confere('sem CPF nem endereço', await p.evaluate(() => !Object.keys(window.__planilha[0]).some(k => /cpf|endere/i.test(k))));

  await p.evaluate(() => modalEmails()); await p.waitForSelector('dialog[open]');
  await p.click('#rel-gerar'); await p.waitForTimeout(300);
  confere('a lista de e-mails traz os endereços e o Cco', /@/.test(await p.inputValue('#eml-texto')) && /bcc=/.test(await p.getAttribute('#eml-mailto', 'href')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  await p.evaluate(() => modalEmailsCandidatos()); await p.waitForSelector('dialog[open] #emlc-ed', { timeout:9000 });
  await p.click('.rel-atalhos button:has-text("Trainees")');
  confere('o conjunto pronto marca a situação', await p.evaluate(() => [...document.querySelectorAll('[name=s-emlc]:checked')].map(x => x.value).join()) === 'trainee');
  await p.click('#rel-gerar'); await p.waitForTimeout(700);
  confere('e a lista sai só com quem está nela', (await p.inputValue('#emlc-texto')).split(',').length === 1 && /Trainee: 1/.test(await p.textContent('#emlc-result')));
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}
{
  console.log('\nQuem só lê');
  const { ctx, p, erros } = await abrir({ stub:stubAdmin.replace("papel:'admin'", "papel:'leitura'") });
  confere('não vê o quadro nem os autorizados', !(await itens(p)).some(t => /Quadro completo|autorizados/i.test(t)), await itens(p));
  confere('nem na busca', !(await acha(p, 'quadro completo')).includes('Quadro completo') && !(await acha(p, 'autorizados')).includes('Lista de autorizados'));
  await p.evaluate(() => carregarModulo('relatorios')); await p.waitForTimeout(300);
  await p.evaluate(() => { modalQuadro(); modalAutorizados(); }); await p.waitForTimeout(300);
  confere('nem chamando a função direto', await janela(p) === '' && await p.evaluate(() => [...document.querySelectorAll('.toast')].some(t => /Sem permissão/.test(t.textContent))));
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}
await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
