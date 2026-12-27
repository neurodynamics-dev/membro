/* O que cada papel baixa e abre (3.0.0: com asserção; antes só imprimia).
   Confere (sai com código 1 se algo falhar), para cada papel:
     o menu só oferece o que ele abre; a rota de gestão pedida na marra
     volta ao Início, e o código dela nem é baixado; os endereços antigos
     de gestão levam ao lugar novo; e, na entrada, nenhum módulo de tela
     é baixado antes de alguém abrir a tela.
   Papel avulso: node carga-por-papel.mjs leitura
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const STUB = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
/* papel: [vê Gestão, vê Seleção, lê a trilha das fichas (era a Auditoria), abre Relatórios]
   O Comitê de Seleção abre Relatórios pelo endereço, com o que PAINEIS lhe dá: os e-mails dos candidatos e o Full mailer
   (relatorios-por-papel.mjs confere o que some para ele). */
const PAPEIS = { admin:[true, true, true, true], pessoal:[true, true, true, true], lideranca:[true, true, false, true], selecao:[true, true, false, true], leitura:[false, false, false, false] };
for (const [papel, [gestao, selecao, auditoria, relatorios]] of Object.entries(PAPEIS).filter(([k]) => !process.argv[2] || k === process.argv[2])){
  console.log('\n' + papel);
  const p = await nav.newPage();
  const erros = [], modulos = []; p.on('pageerror', e => erros.push(e.message));
  p.on('request', r => { const m = r.url().match(/\/mod-([\w-]+)\.js/); if (m) modulos.push(m[1]); });
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:STUB.replace("papel:'admin'", `papel:'${papel}'`) }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent/, r => r.abort());
  await p.goto('http://localhost:8765/index.html', { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])'); await p.waitForTimeout(900);
  const ir = async (h, ms = 800) => { await p.evaluate(h => location.hash = h, h); await p.waitForTimeout(ms); return p.evaluate(() => location.hash); };
  confere('entrou com este papel', await p.evaluate(() => state.perfil.papel) === papel);
  confere('na entrada, nenhum módulo de gestão é baixado', !modulos.some(m => /^(admin|gestao|selecao|ri|studio|relatorios)$/.test(m)), modulos);
  const hrefs = await p.evaluate(() => [...document.querySelectorAll('#lt-nav a')].map(a => a.getAttribute('href')));
  /* 3.0.0: quem não tem o Painel entra na administração por Configurações */
  confere(`o menu ${gestao ? 'oferece' : 'não oferece'} a Administração`, hrefs.some(h => /^#\/admin(\/config)?$/.test(h)) === gestao, hrefs);
  confere(`${auditoria ? 'com' : 'sem'} o Painel`, hrefs.includes('#/admin') === auditoria, hrefs);
  confere(`${selecao ? 'e' : 'nem'} a Seleção`, hrefs.includes('#/selecao') === selecao, hrefs);
  confere('o quadro de pessoal antigo leva ao diretório', await ir('#/quadro') === '#/pessoas');
  confere('o organograma antigo leva ao novo, e abre', await ir('#/organizacao') === '#/pessoas/organograma' && await p.locator('.org-foco').count() > 0);
  /* 3.0.0: a Auditoria virou Acessos › Registro, que abre para todos com o que é de cada um; a trilha das fichas, que era a tela antiga, só para admin e Depto. de Pessoal */
  confere('a auditoria antiga leva ao Registro', await ir('#/auditoria', 1000) === '#/acessos/registro');
  confere(`e ${auditoria ? 'oferece' : 'não oferece'} a trilha das fichas`, (await p.locator('#acs-rg button', { hasText:/^Fichas$/ }).count() === 1) === auditoria);
  await ir('#/acessos/registro?ver=fichas', 1000);
  confere(auditoria ? 'e abre pelo endereço' : 'nem abre pelo endereço', (await p.locator('#acs-rg button[aria-pressed="true"], #acs-rg button[aria-selected="true"], #acs-rg button[aria-current="true"]').filter({ hasText:/^Fichas$/ }).count() === 1) === auditoria);
  for (const [nome, h, pode, modulo] of [['a seleção', '#/selecao', selecao, 'selecao'], ['os relatórios', '#/admin/relatorios', relatorios, null]]){
    const antes = modulos.length, f = await ir(h, 1000), abriu = f !== '#/' && !/Início/.test(await p.evaluate(() => document.querySelector('#lt-nav [aria-current="page"] .rot')?.textContent || ''))
      && !/[Ss]em permissão|não abre/.test(await p.innerText('#main'));
    confere(`${pode ? 'abre' : 'não abre'} ${nome} pedindo pelo endereço`, abriu === pode, { f, tela:(await p.innerText('#main')).slice(0, 80) });
    if (!pode && !gestao && modulo) confere('e o código dela não é baixado', !modulos.slice(antes).includes(modulo), modulos.slice(antes)); }
  confere('sem erro de página', erros.length === 0, erros);
  await p.close();
}
await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exitCode = falhas ? 1 : 0;
