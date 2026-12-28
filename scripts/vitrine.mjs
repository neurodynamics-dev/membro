#!/usr/bin/env node
/* Monta a vitrine navegável do SOMA: o portal inteiro, com o banco falso dos
   testes no lugar do Supabase e uma barra para trocar de pessoa.

     node scripts/vitrine.mjs <pasta de saída>

   A pasta sai pronta para servir ou publicar. Nada nela fala com o banco de
   verdade: o endereço e a chave saem de nucleo/config.js e de sso/nro-sso.js,
   e os nomes de usuário reais que sobraram nos dados de teste são trocados. O
   Sair recarrega a vitrine em vez de levar à entrada única. A saída não entra
   no repositório. */
import { ORDEM } from './folhas.mjs';
import { readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..'), saida = process.argv[2];
if (!saida){ console.error('Diga a pasta de saída: node scripts/vitrine.mjs <pasta>'); process.exit(1); }
if (existsSync(saida) && readdirSync(saida).length && !existsSync(join(saida, 'vitrine'))){ console.error(`${saida} já tem outra coisa dentro. Escolha uma pasta vazia.`); process.exit(1); }
const ler = f => readFileSync(join(raiz, f), 'utf8'), gravar = (f, t) => { mkdirSync(dirname(join(saida, f)), { recursive:true }); writeFileSync(join(saida, f), t); };
const troca = (t, a, b, onde) => { if (!t.includes(a)) throw new Error(`Não achei em ${onde}: ${a}`); return t.replace(a, b); };

/* o que é servido como está */
for (const p of ['ui', 'marca']) cpSync(join(raiz, p), join(saida, p), { recursive:true });
for (const f of ['favicon.png', 'icone-180.png', 'deslizar.js', 'doc-nro.js', 'ds/marca/imagotipo-branco.webp', 'studio/nro-simbolo.png']) if (existsSync(join(raiz, f))) cpSync(join(raiz, f), join(saida, f));

/* sem o endereço e a chave do projeto de verdade */
let cfg = ler('nucleo/config.js');
cfg = cfg.replace(/SUPABASE_URL: '[^']+'/, "SUPABASE_URL: 'https://vitrine.invalid'").replace(/SUPABASE_ANON_KEY: '[^']+'/, "SUPABASE_ANON_KEY: 'vitrine'");
cfg = troca(cfg, "fluxo:'implicit' })", "fluxo:'implicit', navegar:() => { location.hash = ''; location.reload(); } })", 'nucleo/config.js');
cfg = troca(cfg, cfg.match(/const FOTOS_BASE = '[^']+'/)?.[0] || 'const FOTOS_BASE', "const FOTOS_BASE = 'https://vitrine.invalid/fotos/'", 'nucleo/config.js');   /* pessoa inventada não leva foto de pessoa real */
const sso = ler('sso/nro-sso.js').replace(/url: '[^']+'/, "url: 'https://vitrine.invalid'").replace(/chave: 'sb_[^']+'/, "chave: 'vitrine'").replace(/\bsb-[a-z]{20}-auth-token/g, 'sb-vitrine-auth-token');
for (const [f, t] of [['nucleo/config.js', cfg], ['sso/nro-sso.js', sso]]) if (/supabase\.co|sb_publishable|sb-[a-z]{20}-|eyJ[A-Za-z0-9_-]{20}/.test(t)) throw new Error(`O endereço ou a chave do banco ainda está em ${f}`);

/* o banco falso dos testes, só com pessoas inventadas, e a sessão da equipe por cima dele: ele sempre tem alguém dentro */
gravar('vitrine/banco.js', [...['stub-supabase.js', 'stub-acessos.js', 'stub-diretorio.js'].map(f => ler(`testes/${f}`)), sso].join('\n;\n'));
for (const f of ['barra.js', 'barra.css']) cpSync(join(raiz, 'vitrine', f), join(saida, 'vitrine', f));

let html = ler('index.html');
html = html.replace(/<!-- a sessão da equipe[^>]*-->\n<script src=['"]sso\/supabase-js-[^>]+><\/script>\n<script src="sso\/nro-sso\.js[^>]*><\/script>/, '<script src="vitrine/banco.js"></script>');
if (/supabase-js|src=['"]sso\//.test(html)) throw new Error('O Supabase de verdade ainda está no index.html');

/* São mais de cem arquivos, e quem hospeda cobra por arquivo. As folhas vão numa só, na ordem da cascata (scripts/folhas.mjs); os scripts da
   casca, noutro; e os módulos num terceiro, como texto, para cada um continuar entrando só quando a tela dele abre. */
const folhas = [...html.matchAll(/<link rel="stylesheet" href="css\/([\w-]+\.css)[^>]*>\n/g)], scripts = [...html.matchAll(/<script src="nucleo\/([\w-]+\.js)[^>]*><\/script>\n/g)];
gravar('soma.css', ORDEM.map(f => `/* ==== css/${f}.css ==== */\n${ler(`css/${f}.css`).replace(/url\((['"]?)\.\.\//g, 'url($1')}`).join('\n'));
gravar('soma.js', scripts.map(m => `/* ==== nucleo/${m[1]} ==== */\n${m[1] === 'config.js' ? cfg : m[1] === 'modulos.js' ? moduloEmTexto(ler('nucleo/modulos.js')) : ler('nucleo/' + m[1])}`).join('\n;\n'));
function moduloEmTexto(t){
  return troca(t, t.match(/const carregarModulo = nome =>[\s\S]*?\)\]\);/)?.[0] || 'const carregarModulo', `const _postos = new Set();
const carregarModulo = async nome => {
  if (_postos.has(nome)) return;
  await carregarScript('modulos.js'); await Promise.all((NRO_FOLHAS.com[nome] || []).map(carregarModulo));
  if (_postos.has(nome)) return;
  if (!(nome in window.__modulos)) throw new Error('módulo fora da vitrine');
  _postos.add(nome);
  const s = document.createElement('script'); s.textContent = window.__modulos[nome]; document.head.appendChild(s);
};`, 'nucleo/modulos.js');
}
/* os endereços de e-mail de verdade que o portal usa não saem na vitrine */
const semEndereco = t => t.replaceAll('marcondes@neurodynamics.dev', 'gestao@exemplo.org').replaceAll('slog@eng.ufmg.br', 'portaria@exemplo.org');
gravar('modulos.js', 'window.__modulos = {\n' + readdirSync(raiz).filter(f => /^mod-.*\.js$/.test(f)).sort().map(f => `${JSON.stringify(f.slice(4, -3))}: ${JSON.stringify(semEndereco(ler(f)))}`).join(',\n') + '\n};\n');
const primeiro = (l, novo) => l.forEach((m, i) => { html = html.replace(m[0], i ? '' : novo + '\n'); });
primeiro(folhas, '<link rel="stylesheet" href="soma.css">'); primeiro(scripts, '<script src="soma.js"></script>');
html = html.replace(/(ui\/nro-ui\.(?:css|js))\?v=\w+/g, '$1');
html = html.replace(/<link rel="manifest"[^>]*>\n/, '');
/* o que adianta arquivo e conexão não serve aqui: fica só o mapa, que os módulos leem */
html = html.replace(/<!-- o banco: a conexão[^>]*-->\n<link rel="preconnect"[^>]*>\n/, '').replace(/(window\.NRO_FOLHAS = \{.*\};\n)\(function\(F\)[\s\S]*?\}\)\(NRO_FOLHAS\);\n/, '$1');
if (/supabase\.co/.test(html)) throw new Error('O endereço do banco ainda está no index.html');
html = troca(html, '<title>SOMA | NeuroDynamics</title>', '<title>SOMA 3.0</title>\n<meta name="claude:search" content="Vitrine navegável do SOMA 3.0, o portal interno de uma equipe: início com pendências, caixa de aprovações, solicitações, acessos, Diretório Ativo com grupos, pessoas, quadro de atividades, agenda, projetos e gestão. Todas as pessoas e os dados são inventados. Uma barra em cima troca a pessoa por quem se vê o portal.">', 'index.html');
html = troca(html, '</head>', '<link rel="stylesheet" href="vitrine/barra.css">\n</head>', 'index.html');
html = troca(html, '</body>', '<script src="vitrine/barra.js"></script>\n</body>', 'index.html');
gravar('index.html', html.replace('href="tour"', 'href="tour.html"'));

/* o Tour, sempre no ensaio: a pessoa simulada de tour-ensaio.js no lugar da conta */
let tour = ler('tour.html');
tour = troca(tour, tour.match(/<script src=['"]sso\/supabase-js-[^>]+><\/script>\n<script src="sso\/nro-sso\.js[^>]*><\/script>/)?.[0] || 'a sessão da equipe', '<script src="vitrine/banco.js"></script>', 'tour.html');
tour = troca(tour, tour.match(/<script>if \(\/\[\?&\]ensaio[^\n]*<\/script>\n/)?.[0] || 'o ensaio', '<script src="tour-ensaio.js"></script>\n', 'tour.html');
gravar('tour.html', tour.replace(/((?:ui\/nro-ui|tour)\.(?:css|js))\?v=\w+/g, '$1').replace(/<link rel="manifest"[^>]*>\n/, ''));
gravar('tour.js', semEndereco(troca(ler('tour.js'), ler('tour.js').match(/const FOTOS_BASE = '[^']+'/)?.[0] || 'const FOTOS_BASE', "const FOTOS_BASE = 'https://vitrine.invalid/fotos/'", 'tour.js')));
for (const f of ['tour.css', 'tour-ensaio.js']) gravar(f, semEndereco(ler(f)));

/* o tamanho, para conferir com os limites de quem hospeda */
const todos = []; (function anda(d){ for (const f of readdirSync(join(saida, d))){ const c = join(d, f); statSync(join(saida, c)).isDirectory() ? anda(c) : todos.push([c, statSync(join(saida, c)).size]); } })('');
console.log(`${todos.length} arquivos, ${(todos.reduce((a, x) => a + x[1], 0) / 1e6).toFixed(1)} MB em ${saida}`);
