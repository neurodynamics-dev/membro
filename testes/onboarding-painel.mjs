/* T3: a trilha de início (onboarding_painel). Era o painel Onboarding da Administração; desde a 3.0.0 é
   Pessoas › Entradas e saídas › Trilha de início; Gestão › Configurações diz onde ela mora e o endereço antigo leva até lá. Sem banco. */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0, checks = 0;
function confere(nome, ok, detalhe){
  checks++; console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
const ctx = await nav.newContext({ viewport:{ width:1440, height:960 } }); ctx.setDefaultTimeout(10000);
const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
await p.route('**/*supabase*.js', r => r.fulfill({ contentType:'application/javascript', body:stubAdmin.replace("papel:'admin'", "papel:'pessoal'") }));
await p.route(/fonts\.googleapis|raw\.githubusercontent/, r => r.abort());
try{
  await p.goto('http://localhost:8765/index.html#/admin/config', { waitUntil:'domcontentloaded' });
  const liga = p.locator('.adm-config a.n-item', { hasText:'Trilha de início' }); await liga.waitFor();
  confere('Configurações aponta para a trilha', await liga.getAttribute('href') === '#/pessoas/entrada/trilha');
  await p.evaluate(() => location.hash = '#/admin/onboarding');
  const TAB = '[data-n-tab="onb"]';
  await p.waitForSelector(TAB + ' tbody tr');
  confere('e o endereço antigo leva à trilha, em Entradas e saídas', await p.evaluate(() => location.hash) === '#/pessoas/entrada/trilha');
  const sara = p.locator(TAB + ' tbody tr', { hasText:'Sara Lopes' }), t = await sara.innerText();
  confere('Sara Lopes, trainee, com 3 de 7 etapas', /Trainee/.test(t) && /3 de 7/.test(t), t);
  confere('a barra mostra as duas partes: feito e por fazer', await sara.locator('.n-partes i').count() === 2 && await sara.locator('.n-partes i.falta').count() === 1);
  confere('pendências curtas, com "e mais"', /e mais 1/.test(t), t);
  await p.selectOption(TAB + ' [data-n-filtro="quem"]', 'trainee'); await p.waitForTimeout(200);
  confere('"Só trainees" deixa só a Sara', await p.locator(TAB + ' tbody tr').count() === 1);
  confere('dá para testar a trilha sem gravar nada', await p.locator('#onb-ensaio[href="tour.html?ensaio"]').count() === 1);
}catch(e){ console.error(e); falhas++; }
confere('sem erro de página', erros.length === 0, erros);
await nav.close();
if (falhas){ console.log(`\n${falhas} falha(s) em ${checks} verificações.`); process.exit(1); }
console.log(`\nTudo certo. ${checks} verificações passaram.`);
