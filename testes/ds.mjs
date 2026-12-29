/* A cópia do design system em ds/ (gerada no brand por scripts/distribuir.mjs).
   Confere que cada arquivo está lá, com o cabeçalho de origem, e, se o
   repositório brand estiver ao lado (../../brand), que a cópia bate com ele.
   Sai 1 se algo falhar. Não precisa de servidor. */
import { montar } from '../scripts/folhas.mjs';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const raiz = new URL('../', import.meta.url);
let falhas = 0;
const confere = (nome, ok, d) => { console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || d === undefined ? '' : '  → ' + d}`); if (!ok) falhas++; };
for (const f of ['tokens.css', 'neuro.css', 'casca.css', 'casca.js', 'select.css', 'select.js', 'marca/imagotipo-branco.webp', 'VERSAO']){
  const u = new URL('ds/' + f, raiz);
  confere(`ds/${f} existe`, existsSync(u));
  if (/\.(css|js)$/.test(f) && existsSync(u)) confere(`ds/${f} veio do brand`, readFileSync(u, 'utf8').startsWith('/* NRO DS '));
}
const index = readFileSync(new URL('index.html', raiz), 'utf8');
/* desde a 3.0.0 o CSS do SOMA mora em css/*.css, um arquivo por assunto (era o soma.css) */
const doSoma = [...index.matchAll(/href="(css\/[\w-]+\.css)\?v=/g)].map(m => m[1]);
/* e a base é a biblioteca NRO UI (ui/). ds/ segue só para as páginas avulsas que ainda não passaram para ela */
const ordem = ['ui/nro-ui.css', doSoma[0]].map(f => index.indexOf(`href="${f}?v=`));
confere('index.html carrega a biblioteca e só depois o CSS do SOMA, e nada de ds/', !/(href|src)="ds\//.test(index));
confere('a biblioteca vem antes do CSS do SOMA', ordem.every(i => i > 0) && ordem.every((v, i) => !i || v > ordem[i - 1]), ordem.join(','));
const naPasta = readdirSync(new URL('css/', raiz)).filter(f => f.endsWith('.css')).map(f => 'css/' + f);
/* o index.html liga só o que toda tela usa; o resto desce com o módulo (scripts/folhas.mjs) */
const mapa = montar(index), deModulo = new Set(Object.values(mapa.de).flat().map(f => `css/${f}.css`));
const soltos = naPasta.filter(f => !doSoma.includes(f) && !deModulo.has(f)), sumidos = [...doSoma, ...deModulo].filter(f => !naPasta.includes(f)), dobro = doSoma.filter(f => deModulo.has(f));
confere('todo arquivo de css/ desce com o index.html ou com um módulo, uma vez só', !soltos.length && !sumidos.length && !dobro.length, 'ninguém traz: ' + soltos.join(', ') + '; não existe: ' + sumidos.join(', ') + '; duas vezes: ' + dobro.join(', '));
confere('o que o núcleo desenha está nas folhas dele', !mapa.erros.length, mapa.erros.slice(0, 5).join('; '));
/* url() relativo parte da pasta do CSS: em css/, o que mora na raiz leva ../ */
const quebrados = naPasta.flatMap(f => [...readFileSync(new URL(f, raiz), 'utf8').matchAll(/url\(\s*['"]?([^'")]+)/g)]
  .map(m => m[1].split(/[?#]/)[0]).filter(u => u && !/^(data:|https?:|\/\/)/.test(u) && !existsSync(new URL(u, new URL(f, raiz)))).map(u => `${f}: ${u}`));
confere('toda imagem citada em css/ existe no endereço citado', !quebrados.length, [...new Set(quebrados)].join(', '));
confere('index.html não tem mais <style> de componentes', !/<style>[\s\S]{2000,}<\/style>/.test(index));
const brand = new URL('../../brand/scripts/distribuir.mjs', import.meta.url);
if (existsSync(brand)){
  try { execFileSync('node', [brand.pathname, '../membro', '--check'], { cwd: new URL('../../brand/', import.meta.url).pathname, stdio: 'pipe' });
    confere('ds/ em sincronia com o brand', true); }
  catch (e){ confere('ds/ em sincronia com o brand', false, String(e.stdout || e.stderr).trim().split('\n').slice(-1)[0]); }
  try { execFileSync('node', ['scripts/distribuir-biblioteca.mjs', '--check', '../membro'], { cwd: new URL('../../brand/', import.meta.url).pathname, stdio: 'pipe' });
    confere('ui/ em sincronia com a biblioteca do brand', true); }
  catch (e){ confere('ui/ em sincronia com a biblioteca do brand', false, String(e.stdout || e.stderr).trim().split('\n').slice(-1)[0]); }
} else console.log('  --   brand não está ao lado: a sincronia não foi conferida');
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
