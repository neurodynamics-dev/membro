/* As folhas por tela (scripts/folhas.mjs, carregarModulo em nucleo/modulos.js):
     a abertura liga só as do núcleo; cada tela traz as suas; e a cascata fica
     na mesma ordem, não importa por onde a pessoa andou. Folha que falha não
     segura a tela, e volta a ser tentada.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { ORDEM, NUCLEO, montar } from '../scripts/folhas.mjs';
const stub = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8'), mapa = montar();
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0; const confere = (nome, ok, detalhe) => { console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`); if (!ok) falhas++; };
async function pagina(rota, antes){
  const p = await (await nav.newContext({ viewport:{ width:1280, height:800 } })).newPage(); p.erros = []; p.on('pageerror', e => p.erros.push(e.message)); p.pedidos = [];
  p.on('request', r => { const m = /\/(css\/[\w-]+\.css|mod-[\w-]+\.js)/.exec(r.url()); if (m) p.pedidos.push(m[1]); });
  await p.route(/^https?:\/\/(?!localhost)/, r => r.abort()); await p.route(/supabase-js[@-]/, r => r.fulfill({ contentType:'text/javascript', body:stub })); await antes?.(p);
  await p.goto(`http://localhost:8765/index.html#${rota}`); await p.waitForFunction(() => document.querySelector('#main h1')); return p;
}
const folhas = p => p.evaluate(() => [...document.querySelectorAll('link[rel=stylesheet][href*="css/"]')].map(l => l.getAttribute('href').match(/css\/([\w-]+)/)[1]));
const emOrdem = l => l.every((f, i) => !i || ORDEM.indexOf(f) > ORDEM.indexOf(l[i - 1]));
const ir = async (p, r) => { await p.evaluate(r => { $('#main').innerHTML = ''; location.hash = r; }, r); await p.waitForFunction(() => document.querySelector('#main h1')); await p.waitForTimeout(250); };

let p = await pagina('/arquivos/templates'), l = await folhas(p);
confere('a abertura traz o núcleo e as folhas da tela, na ordem', NUCLEO.every(f => l.includes(f)) && emOrdem(l) && l.length < ORDEM.length / 2, l);
confere('o que a tela usa é adiantado no começo da página, uma vez só', p.pedidos.length === new Set(p.pedidos).size && p.pedidos.some(x => x.startsWith('mod-')), p.pedidos);
for (const r of ['#/projetos', '#/pessoas/12', '#/', '#/agenda', '#/patrimonio', '#/caixa', '#/acompanhamento']) await ir(p, r);
l = await folhas(p); confere('depois de oito telas, a cascata segue na ordem, sem folha repetida', emOrdem(l) && new Set(l).size === l.length, l);
const faltam = await p.evaluate(m => [...document.querySelectorAll('script[src^="mod-"]')].map(s => s.getAttribute('src').match(/mod-([\w-]+)\.js/)[1]).flatMap(n => m[n] || []).filter(f => !document.querySelector(`link[rel=stylesheet][href^="css/${f}.css"]`)), mapa.de);
confere('todo módulo aberto tem as folhas dele', !faltam.length, faltam);
confere('sem erro de página', !p.erros.length, p.erros); await p.context().close();

let corta = true; p = await pagina('/', p => p.route(/css\/pessoas\.css/, r => corta ? r.abort() : r.fallback()));
await ir(p, '#/pessoas'); l = await folhas(p); confere('folha que falha não segura a tela', !l.includes('pessoas') && await p.locator('#main h1').innerText() === 'Pessoas', l);
corta = false; await p.evaluate(() => carregarModulo('pessoas')); l = await folhas(p); confere('e a próxima tentativa a traz, no lugar dela', l.includes('pessoas') && emOrdem(l), l);
await nav.close(); console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.'); process.exit(falhas ? 1 : 0);
