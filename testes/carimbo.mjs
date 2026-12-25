/* O carimbo dos arquivos (scripts/carimbar.mjs) precisa estar em dia: senão um
   deploy pode servir o JS novo com o CSS velho em cache. */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const ler = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
try {
  console.log(execFileSync('node', [new URL('../scripts/carimbar.mjs', import.meta.url).pathname, '--conferir'], { encoding:'utf8' }).trim());
} catch (e) { console.error(e.stderr || e.message); console.log('1 falha(s).'); process.exit(2); }
/* os mod-*.js descem com o CARIMBO da casca (nucleo/config.js, desde a 3.0.0):
   se ele não anda junto com o do index.html, o deploy serve módulo velho */
const daCasca = ler('nucleo/config.js').match(/const CARIMBO = '([^']*)'/)?.[1];
const doIndex = ler('index.html').match(/nucleo\/config\.js\?v=([0-9a-f]+)/)?.[1];
if (!daCasca || daCasca !== doIndex) {
  console.error(`O CARIMBO de nucleo/config.js (${daCasca}) não é o do index.html (${doIndex}): os módulos sairiam do cache velho.`);
  console.log('1 falha(s).'); process.exit(2);
}
console.log('Tudo certo.');
