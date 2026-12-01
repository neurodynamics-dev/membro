/* 2.32.0: a imprensa do site (os vídeos e as matérias da seção Quem
   somos) em Administração › Site institucional › Imprensa. Morava em
   Studio › Configurações › Imprensa até o Studio sair do SOMA; a tabela
   (site_imprensa) e a regra (site_imprensa_editor, da v23) são as
   mesmas. O teste é o que studio.mjs fazia com a imprensa, mais quem
   chega lá: a gestão, a gestão do Studio (só a aba Imprensa) e quem
   não edita. Sem banco. */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
/* a Ana sem papel de gestão, mas no grupo aprovador do Studio (NRO_MANAGERS, id 6) */
const stubAprovaStudio = stubAdmin.replace("papel:'admin'", "papel:'leitura'")
  .replace("grupos:['Órtese','Gestão'], gestor_registro:null", "grupos:['NRO_MANAGERS'], gestor_registro:null");
/* e sem grupo nenhum do Studio */
const stubFora = stubAdmin.replace("papel:'admin'", "papel:'leitura'");
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0, checks = 0;
function confere(nome, ok, detalhe){
  checks++; console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir(hash, stub = stubAdmin){
  const ctx = await nav.newContext({ viewport:{ width:1440, height:960 } }); ctx.setDefaultTimeout(10000);
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ contentType:'application/javascript', body:stub }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent|pokeapi|img\.youtube\.com/, r => r.abort());
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#hd:not([hidden])');
  await p.waitForTimeout(900);
  return { ctx, p, erros };
}
async function fechar({ ctx, erros }){ confere('sem erro de página', erros.length === 0, erros); await ctx.close(); }
const escritas = (p, t) => p.evaluate(t => (window.__escritas || []).filter(x => x.tabela === t), t);

try {
  console.log('A gestão: Site institucional › Imprensa');
  {
    const t = await abrir('#/admin/site/imprensa'), { p } = t;
    await p.waitForSelector('.st-imp');
    confere('as abas do painel: Projetos e Imprensa, com a Imprensa acesa',
      (await p.locator('#sec-site .abas a').allInnerTexts()).join('|') === 'Projetos|Imprensa' && (await p.locator('#sec-site .abas a.on').innerText()) === 'Imprensa');
    confere('os vídeos e as matérias do site', await p.locator('.st-imp').count() === 3);
    await p.click('#main button:has-text("Vídeo")'); await p.waitForTimeout(200);
    await p.fill('#im-yt', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s');
    await p.fill('#im-vei', 'TV UFMG'); await p.fill('#im-ano', '2026');
    await p.click('#modal .btn.solid'); await p.waitForTimeout(700);
    const imp = (await escritas(p, 'site_imprensa')).pop();
    confere('o link do YouTube vira o id, e o vídeo entra', imp?.op === 'insert' && imp.dados.youtube === 'dQw4w9WgXcQ' && imp.dados.veiculo === 'TV UFMG', imp);
    await p.evaluate(() => { location.hash = '#/admin/site'; }); await p.waitForTimeout(900);
    confere('a aba Projetos continua sendo a primeira tela', await p.locator('#site-painel').count() === 1
      && /aba Imprensa/.test(await p.locator('#sec-site').innerText()));
    await fechar(t);
  }

  console.log('A gestão do Studio, sem ser da gestão da equipe');
  {
    const t = await abrir('#/admin/site', stubAprovaStudio), { p } = t;
    await p.waitForSelector('.st-imp');
    confere('entra no painel e vê só a imprensa', await p.locator('#site-painel').count() === 0
      && (await p.locator('#sec-site .abas a').allInnerTexts()).join('|') === 'Imprensa');
    confere('e pode editar', await p.locator('#main button:has-text("Vídeo")').count() === 1);
    const paineis = await p.evaluate(() => PAINEIS.filter(painelPermitido).map(x => x[0]));
    confere('a Administração mostra só o Site institucional', paineis.join() === 'site', paineis);
    await fechar(t);
  }

  console.log('Quem não edita a imprensa');
  {
    const t = await abrir('#/admin/site/imprensa', stubFora), { p } = t;
    confere('a Administração não abre', await p.evaluate(() => location.hash === '#/'));
    await fechar(t);
  }

  console.log('O endereço antigo da imprensa no Studio');
  {
    const t = await abrir('#/', stubAdmin), { p } = t;
    await p.evaluate(() => { location.hash = '#/studio/config/imprensa'; });
    await p.waitForSelector('.st-imp');
    confere('#/studio/config/imprensa leva à imprensa aqui', await p.evaluate(() => location.hash === '#/admin/site/imprensa'));
    await fechar(t);
  }
} finally {
  await nav.close();
}
console.log(`\n${checks - falhas}/${checks} ok`);
process.exitCode = falhas ? 1 : 0;
