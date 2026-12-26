#!/usr/bin/env node
/* Monta a vitrine navegável do SOMA: o portal inteiro, com o banco falso dos
   testes no lugar do Supabase e uma barra para trocar de pessoa.

     node scripts/vitrine.mjs <pasta de saída>

   A pasta sai pronta para servir ou publicar. Nada nela fala com o banco de
   verdade: o endereço e a chave saem de nucleo/config.js, e os nomes de
   usuário reais que sobraram nos dados de teste são trocados. A saída não
   entra no repositório. */
import { readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..'), saida = process.argv[2];
if (!saida){ console.error('Diga a pasta de saída: node scripts/vitrine.mjs <pasta>'); process.exit(1); }
if (existsSync(saida) && readdirSync(saida).length && !existsSync(join(saida, 'vitrine'))){ console.error(`${saida} já tem outra coisa dentro. Escolha uma pasta vazia.`); process.exit(1); }
const ler = f => readFileSync(join(raiz, f), 'utf8'), gravar = (f, t) => { mkdirSync(dirname(join(saida, f)), { recursive:true }); writeFileSync(join(saida, f), t); };
const troca = (t, a, b, onde) => { if (!t.includes(a)) throw new Error(`Não achei em ${onde}: ${a}`); return t.replace(a, b); };

/* o portal como ele é */
for (const p of ['ui', 'css', 'nucleo', 'marca']) cpSync(join(raiz, p), join(saida, p), { recursive:true });
for (const f of readdirSync(raiz).filter(f => /^mod-.*\.js$/.test(f))) cpSync(join(raiz, f), join(saida, f));
for (const f of ['favicon.png', 'icone-180.png', 'ds/marca/imagotipo-branco.webp', 'studio/nro-simbolo.png']) if (existsSync(join(raiz, f))) cpSync(join(raiz, f), join(saida, f));

/* sem o endereço e a chave do projeto de verdade */
let cfg = ler('nucleo/config.js');
cfg = cfg.replace(/SUPABASE_URL: '[^']+'/, "SUPABASE_URL: 'https://vitrine.invalid'").replace(/SUPABASE_ANON_KEY: '[^']+'/, "SUPABASE_ANON_KEY: 'vitrine'");
if (/supabase\.co|sb_publishable|eyJ[A-Za-z0-9_-]{20}/.test(cfg)) throw new Error('A chave do banco ainda está em nucleo/config.js');
gravar('nucleo/config.js', cfg);

/* o banco falso, com os nomes de usuário reais trocados */
gravar('vitrine/banco.js', (ler('testes/stub-supabase.js') + '\n' + ler('testes/stub-acessos.js')).replaceAll('MMARCONDES', 'BRUNO.TAVARES').replaceAll('ANA ALICE GOMES', 'CARLA MENDONÇA'));
for (const f of ['barra.js', 'barra.css']) cpSync(join(raiz, 'vitrine', f), join(saida, 'vitrine', f));

let html = ler('index.html');
html = html.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^>]+><\/script>/, '<script src="vitrine/banco.js"></script>');
if (/@supabase/.test(html)) throw new Error('O Supabase de verdade ainda está no index.html');
html = html.replace(/<link rel="manifest"[^>]*>\n/, '');
html = troca(html, '<title>SOMA | NeuroDynamics</title>', '<title>SOMA 3.0</title>\n<meta name="claude:search" content="Vitrine navegável do SOMA 3.0, o portal interno de uma equipe: início com pendências, caixa de aprovações, pedidos, acessos, pessoas, quadro de atividades, agenda, projetos e gestão. Todas as pessoas e os dados são inventados. Uma barra em cima troca a pessoa por quem se vê o portal.">', 'index.html');
html = troca(html, '</head>', '<link rel="stylesheet" href="vitrine/barra.css">\n</head>', 'index.html');
html = troca(html, '</body>', '<script src="vitrine/barra.js"></script>\n</body>', 'index.html');
gravar('index.html', html);

/* o tamanho, para conferir com os limites de quem hospeda */
const todos = []; (function anda(d){ for (const f of readdirSync(join(saida, d))){ const c = join(d, f); statSync(join(saida, c)).isDirectory() ? anda(c) : todos.push([c, statSync(join(saida, c)).size]); } })('');
console.log(`${todos.length} arquivos, ${(todos.reduce((a, x) => a + x[1], 0) / 1e6).toFixed(1)} MB em ${saida}`);
