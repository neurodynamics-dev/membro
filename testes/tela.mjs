/* Captura uma tela do portal com o stub, sem rede e sem banco. Uso:
   REG=12 STUB=testes/stub-x.js node testes/tela.mjs <hash> <saida.png> [largura] [altura] [tema] [full] [js para avaliar antes]
   REG entra como outra pessoa (se o stub tiver __demo.entrarComo); STUB soma arquivos ao stub. */
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'; import { readFileSync, existsSync } from 'node:fs';
const [,, hash, out, w='1440', h='900', tema='claro', full='', js=''] = process.argv;
const b = await chromium.launch(); const p = await b.newPage({ viewport:{ width:+w, height:+h }, hasTouch:+w<700, reducedMotion:'reduce' });
p.on('pageerror', e=>console.log('ERRO', e.message, (e.stack||'').split('\n').slice(1,3).join(' '))); p.on('console', m=>m.type()==='error'&&!/ERR_FAILED/.test(m.text())&&console.log('console', m.text().slice(0,220)));
const M=new URL('.', import.meta.url).pathname; const extras=['stub-acessos.js',...(process.env.STUB||'').split(',').filter(Boolean).map(f=>f.replace(/^testes\//,''))].filter(f=>existsSync(M+f)).map(f=>readFileSync(M+f,'utf8')).join('\n');
await p.route('**/supabase-js@2/**', r=>r.fulfill({contentType:'text/javascript', body:readFileSync(M+'stub-supabase.js','utf8')+'\n'+extras}));
await p.route(/^https?:\/\/(?!localhost)/, r => { const m=r.request().url().match(/brand\.neurodynamics\.dev\/(.*)$/); if (m){ const f='/home/user/brand/'+decodeURIComponent(m[1].split('?')[0]); return existsSync(f) ? r.fulfill({ path:f }) : r.abort(); } return r.request().url().includes('supabase-js')? r.fallback() : r.abort(); });
await p.addInitScript(t=>{ localStorage.setItem('nd.tema',t); }, tema);
await p.goto('http://localhost:8765/index.html'+hash); await p.waitForTimeout(1800);
if (process.env.REG){ await p.evaluate(r=>window.__demo?.entrarComo?.(+r), process.env.REG); await p.waitForTimeout(1200); await p.evaluate(h=>{ if (h) location.hash=h; }, hash); await p.waitForTimeout(900); }
if (js){ const r = await p.evaluate(js); if (r!==undefined) console.log(JSON.stringify(r)); await p.waitForTimeout(700); }
await p.screenshot({ path: out, fullPage: !!full }); await b.close();
