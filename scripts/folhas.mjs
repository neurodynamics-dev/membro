#!/usr/bin/env node
/* Que folha de estilo cada módulo usa.
   Antes, as 47 folhas de css/ desciam em toda tela. Agora o index.html liga só
   as do NUCLEO, e cada mod-*.js traz as suas (carregarModulo, em
   nucleo/modulos.js). Este script lê as classes de cada folha e de cada módulo
   e escreve o mapa dentro do index.html, junto com o que a rota aberta precisa,
   para o navegador começar a baixar antes de a casca rodar.

   Quem chama é o scripts/carimbar.mjs. Sozinho, mostra o mapa:
     node scripts/folhas.mjs

   Uma folha entra num módulo quando alguma regra dela casa com as classes que
   o módulo escreve. A classe montada com ${} vale pelo começo ("tom-${cor}").
   Regra que casa só com o que o núcleo desenha não pode morar em folha de
   módulo: o script para e diz qual é. Vai para css/comum.css. */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
/* a ordem da cascata: vale a mesma, não importa quando a folha chega */
export const ORDEM = ['00-antigo', 'entrada', 'atividades', 'markdown', 'comum', 'agenda', 'inicio', 'pecas', 'presenca', 'agenda-pessoal', 'servicos', 'versoes', 'trabalho', 'gestao', 'okrs',
  'selecao', 'projetos', 'arquivos', 'admin', 'gestao-ferramentas', 'studio', 'criador', 'treinamentos', 'documentos', 'formularios', 'cofre', 'reporte', 'avisos-layouts', 'termo', 'recadastro', 'biometria',
  'biblioteca', 'ri', 'aproveitamento', 'trabalhos', 'arquivos-pastas', 'fotos', 'patrimonio', 'caixa', 'conta', 'pedidos', 'acessos', 'pessoas', 'interface', 'acompanhamento'];
export const NUCLEO = ['00-antigo', 'entrada', 'markdown', 'comum', 'pecas', 'presenca', 'servicos', 'trabalho'];
/* o módulo que usa peças de outro sem carregá-lo por conta própria */
const COM = { caixa:['decidir'], pedidos:['decidir'], acessos:['decidir'], 'acessos-sistemas':['decidir'], diretorio:['decidir'], 'diretorio-grupos':['decidir'], 'admin-avisos':['inicio'] };
/* a parte da rota que tem módulo próprio: o começo do endereço, e o que desce junto */
const PARTES = { 'pessoas/\\d':['gestao'], 'pessoas/organograma':['pessoas-organograma'], 'pessoas/presenca':['presenca'], 'pessoas/entrada':['pessoas-entrada'],
  'acompanhamento/(ocorrencias|reunioes|processo)':['acompanhamento-casos'], 'acompanhamento/gestao':['acompanhamento-gestao'], 'acompanhamento/reporte':['reporte'], 'diretorio':['pessoas'], 'diretorio/grupos':['diretorio-grupos'],
  'acessos/sistemas':['acessos-sistemas'], 'acessos/cofre':['cofre'], 'acessos/(contas|agentes)':['acessos-contas'], 'projetos/objetivos':['okrs'], 'conta/recadastro':['cadastro'] };
/* classe com nome de palavra comum: só conta escrita num class="" ou classe:'' */
const PALAVRAS = ['ate', 'cm', 'editavel', 'if', 'log', 'msg', 'on', 'pasta', 'riscado'];
/* no núcleo, estes começos são id de item, não classe */
const IDS_DO_NUCLEO = ['atv-', 'c-', 'conv-', 'f-', 'mz-', 'n-tab-', 'ped-', 'sb-', 'serie-', 'sl-', 'tre-', 'x-'];
/* conferidas uma a uma: quem desenha é o módulo, com peças que o núcleo também tem */
const DO_MODULO = [/^#modal /, /^#cta /, /acsFichaMenu/, /^:is\(#ped-tab/, /atividades\/equipe/];

const ler = f => readFileSync(join(RAIZ, f), 'utf8');
/* as palavras de um arquivo que podem ser classe, e os começos montados com ${} ou + */
function palavras(t, nucleo){
  const c = new Set([...t.matchAll(/([A-Za-z_][\w-]*-)(?:\$\{|['"`]\s*\+)/g)].map(m => m[1]).filter(x => !nucleo || !IDS_DO_NUCLEO.includes(x))), p = new Set();
  for (const m of t.matchAll(/[A-Za-z_][\w-]*/g)){
    const antes = t[m.index - 1] || ' ', depois = t[m.index + m[0].length] || ' ';
    if (depois === '(' || depois === ':' && antes !== '.' && antes !== '#' || antes === '.' && /[\w$)\]?]/.test(t[m.index - 2] || ' ')) continue;   /* função, chave de objeto, propriedade */
    p.add(m[0]);
  }
  for (const k of PALAVRAS) if (!new RegExp(`class(?:e|Name|List\\.\\w+)?["']?\\s*[=:(]\\s*\\\\?["'\`][^"'\`]*(?<![\\w-])${k}(?![\\w-])`).test(t)) p.delete(k);
  return { p, c };
}
const junta = l => ({ p:new Set(l.flatMap(x => [...x.p])), c:new Set(l.flatMap(x => [...x.c])) });
const tem = (x, k) => x.p.has(k) || [...x.c].some(c => k.startsWith(c));
const fecha = (s, i) => { let n = 1; while (n && ++i < s.length) n += (s[i] === '(') - (s[i] === ')'); return i; };
const virgulas = s => { const l = ['']; let n = 0; for (const x of s){ n += (x === '(' || x === '[') - (x === ')' || x === ']'); if (x === ',' && !n) l.push(''); else l[l.length - 1] += x; } return l.map(x => x.trim()); };
/* :is(a,b) são duas regras; :not() não exige classe nenhuma */
function abre(sel){
  const m = /:(is|where|has|not)\(/.exec(sel); if (!m) return [sel];
  const f = fecha(sel, m.index + m[0].length - 1), dentro = sel.slice(m.index + m[0].length, f), antes = sel.slice(0, m.index), depois = sel.slice(f + 1);
  return m[1] === 'not' ? abre(antes + depois) : virgulas(dentro).flatMap(x => abre(antes + ' ' + x + ' ' + depois));
}
export function regras(css){
  const l = [], s = css.replace(/\/\*[\s\S]*?\*\//g, m => ' '.repeat(m.length));
  (function anda(de, ate){
    for (let i = de; i < ate;){
      const a = s.indexOf('{', i); if (a < 0 || a >= ate) return;
      const pv = s.slice(i, a).lastIndexOf(';'), ini = pv < 0 ? i : i + pv + 1, sel = s.slice(ini, a).trim(); let n = 1, f = a; while (n && ++f < ate) n += (s[f] === '{') - (s[f] === '}');
      if (/^@(media|supports|container|layer)/.test(sel)) anda(a + 1, f);
      else if (!sel.startsWith('@')) l.push({ de:ini, ate:f + 1, seletores:virgulas(sel).map(x => ({ x, ks:abre(x).map(y => (y.replace(/\[[^\]]*\]/g, '').match(/[.#]-?[A-Za-z_][\w-]*/g) || []).map(k => k.slice(1))) })) });
      i = f + 1;
    }
  })(0, s.length);
  return l;
}

export function ler_tudo(html = ler('index.html')){
  const nucleo = junta([html.replace(/<script>[\s\S]*?<\/script>/g, ''), 'modo-restrito', ...[...html.matchAll(/<script src=["']((?:ui|sso|nucleo)\/[^"'?]+)/g)].map(m => ler(m[1]))].map(t => palavras(t, true)));
  const modulos = Object.fromEntries(readdirSync(RAIZ).filter(f => /^mod-.*\.js$/.test(f)).sort().map(f => [f.slice(4, -3), palavras(ler(f))]));
  return { nucleo, modulos, folhas:Object.fromEntries(ORDEM.map(f => [f, regras(ler(`css/${f}.css`))])) };
}
export function montar(html = ler('index.html')){
  const erros = [], { nucleo, modulos, folhas } = ler_tudo(html);
  for (const f of readdirSync(join(RAIZ, 'css'))) if (!ORDEM.includes(f.replace('.css', ''))) erros.push(`css/${f} não está na ORDEM de scripts/folhas.mjs`);
  const ligadas = [...html.matchAll(/<link rel="stylesheet" href="css\/([\w-]+)\.css/g)].map(m => m[1]);
  if (ligadas.join() !== NUCLEO.join()) erros.push(`o index.html liga ${ligadas.join(', ')}, e o NUCLEO é ${NUCLEO.join(', ')}`);
  const de = {};
  for (const f of ORDEM.filter(f => !NUCLEO.includes(f))) for (const { x, ks } of folhas[f].flatMap(r => r.seletores)) for (const k of ks){
    const fora = k.filter(c => !tem(nucleo, c));
    if (!fora.length && !DO_MODULO.some(r => r.test(x))) erros.push(`css/${f}.css: "${x}" casa com o que o núcleo desenha. Leve para css/comum.css`);
    for (const [m, t] of Object.entries(modulos)) if (fora.length && fora.every(c => tem(t, c))) (de[m] ||= new Set()).add(f);
  }
  const usadas = new Set(Object.values(de).flatMap(x => [...x])), soltas = ORDEM.filter(f => !NUCLEO.includes(f) && !usadas.has(f)); if (soltas.length) erros.push(`ninguém usa css/${soltas.join('.css, css/')}.css`);
  const rotas = {}; for (const [, r, resto] of ler('nucleo/rotas.js').match(/const ROTAS = \{([\s\S]*?)\n\};/)[1].matchAll(/^\s*(\w+)\s*:\s*\{([^\n]*)/gm)){
    const m = /modulo:'([\w-]+)'/.exec(resto)?.[1], com = [.../com:\[([^\]]*)\]/.exec(resto)?.[1].matchAll(/'([\w-]+)'/g) || []].map(x => x[1]); if (m) rotas[r] = [...com, m]; }
  for (const m of [...Object.values(rotas), ...Object.values(PARTES), ...Object.entries(COM).flat()].flat()) if (!modulos[m]) erros.push(`mod-${m}.js não existe`);
  return { erros:[...new Set(erros)], ordem:ORDEM, de:Object.fromEntries(Object.entries(de).map(([m, s]) => [m, ORDEM.filter(f => s.has(f))])), com:COM, rotas, partes:PARTES };
}
/* o trecho do index.html, sem o carimbo, que é de quem carimba */
export const trecho = m => `window.NRO_FOLHAS = ${JSON.stringify({ v:'', ordem:m.ordem, de:m.de, com:m.com, rotas:m.rotas, partes:m.partes })};`;

if (process.argv[1] === fileURLToPath(import.meta.url)){
  const m = montar(); const tam = f => ler(`css/${f}.css`).length;
  console.log(`Núcleo: ${NUCLEO.join(', ')}`); for (const [k, l] of Object.entries(m.de)) console.log(`${k.padEnd(26)} ${l.join(', ')}  (${Math.round(l.reduce((a, f) => a + tam(f), 0) / 1024)} KB)`);
  if (m.erros.length){ console.error('\n' + m.erros.join('\n')); process.exit(1); }
}
