/* A ponte entre o portal falso dos testes e as funções de verdade da 3.1.0:
   recebe { reg, nome, args } do navegador e chama a função num PostgreSQL
   local, com o papel e a conta da pessoa, como a API faria.
     createdb -T <modelo> demo; psql -d demo -f db/testes/3.1.0_demo.sql
     PGDATABASE=demo node db/testes/ponte-banco.mjs     (porta 8766)
   Só para teste, só em localhost. */
import { createServer } from 'node:http'; import { execFile } from 'node:child_process';
const lit = v => v == null ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${(typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/'/g, "''")}'`;
const arg = v => Array.isArray(v) && v.every(x => typeof x === 'number') ? `'{${v}}'` : lit(v);
export const chamar = (reg, nome, args = {}, aal2 = 1, db) => new Promise(ok => {
  if (!/^[a-z_0-9]+$/.test(nome)) return ok({ erro:'nome' });
  const f = `${nome}(${Object.entries(args || {}).map(([k, v]) => `${k.replace(/\W/g, '')} => ${arg(v)}`).join(', ')})`;
  execFile('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-c', `select como(${+reg}, ${lit(f)}, null, ${aal2})`], { maxBuffer:3e7, env:{ ...process.env, ...(/^demo\w*$/.test(db || '') ? { PGDATABASE:db } : {}) } }, (e, so, se) => { try { ok(JSON.parse(so.trim() || 'null')); } catch (_){ ok({ status:'ERRO', codigo:'ponte', erro:se || String(e || so) }); } }); });
if (process.argv[1]?.endsWith('ponte-banco.mjs')) createServer((q, r) => {
  const cab = { 'access-control-allow-origin':'http://localhost:8765', 'access-control-allow-headers':'content-type', 'content-type':'application/json' };
  if (q.method === 'OPTIONS'){ r.writeHead(204, cab); return r.end(); }
  let c = ''; q.on('data', d => c += d); q.on('end', async () => { const p = JSON.parse(c || '{}'); r.writeHead(200, cab); r.end(JSON.stringify(await chamar(p.reg, p.nome, p.args, p.aal2, p.db))); });
}).listen(8766, '127.0.0.1');
