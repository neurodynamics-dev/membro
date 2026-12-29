/* Os textos da interface contra o contrato (_3.0/TEXTOS.md). Abre as telas com o
   banco falso, como administração e como membro, e acusa:
     título (h1 a h3, legenda, janela, menu, aba) com artigo, pergunta ou frase;
     palavra fora do vocabulário; vazio com mais de uma frase;
     explicação à vista, que devia sair ou ir para o (i).
   Só acusa o que está escrito no código do portal: o que uma pessoa escreveu
   (motivo, comentário, aviso) não aparece lá. Janela que a varredura não abre é
   lida no código. Sai com 1 se houver algo.
   Antes: python3 -m http.server 8765, na raiz do portal.
   Uso: node textos.mjs [--todos] [/rota /outra]   (sem --todos, 12 linhas por tipo) */
import { chromium } from 'playwright';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const RAIZ = new URL('../', import.meta.url), ler = f => readFileSync(new URL(f, RAIZ), 'utf8');
const pedidas = process.argv.slice(2).filter(a => a.startsWith('/')), todos = process.argv.includes('--todos');

/* A tabela "Um nome para cada coisa". É a mesma de brand/scripts/auditoria/regras.json: mudou lá, mude aqui. */
const VOCABULARIO = [
  [String.raw`\btickets?\b|\bchamados?\b(?! de| por| pelo| pela)`, 'solicitação'],
  [String.raw`\bpedid[oa]s?\b|\bpedir(?:am|em|ia|emos)?\b|\bpediu\b|\bpedindo\b|\bpe(?:de|dem|ço)\b(?! (?:atenção|cuidado|decisão|que|para|a (?:segunda|atual|quem)|o código|senha))|\bpeça(?:m)?(?= (?:acesso|o acesso|ao |à |para |permissão|autorização|de novo|outr[oa] ))`, 'solicitar, solicitação (ou exigir, se não é uma pessoa)'],
  [String.raw`\bdon[oa]s? d[oae]s?\b(?! repositório)|\bsem don[oa]\b|\b(?:o|um|os) donos?\b`, 'responsável'],
  [String.raw`\b(?:dar|dá|deu|dado|dando) (?:o |um |esse )?acessos?\b`, 'conceder, liberar'],
  [String.raw`\b(?:tir|remov|retir)(?:ar|er|a|e|ou|eu|ado|ido|ando|endo) (?:o |os |um |esse |este |seu |dele )?acessos?\b`, 'revogar (quem administra), devolver (quem tem)'],
  [String.raw`\bkanban\b|\bcards?\b`, 'atividade, quadro de atividades'],
  [String.raw`\btarefas?\b|\bcart(?:ão|ões)\b(?! (?:de (?:acesso|visita|crédito|ponto|memória|identificação|embarque|natal)|sd|sim|rfid|nfc|corporativo|postal))`, 'atividade, quadro de atividades'],
  [String.raw`(?<!nome de )(?<!nomes de )\busuári[oa]s?\b(?! (?:do|no|da|na) (?:github|google|drive|overleaf|slack|notion)| e senha)`, 'pessoa, membro'],
  [String.raw`\bdelet(?:ar|ado|ada|e|ou)\b|\bapag(?:ar|a|ue|uem|ou|aram|ado|ada|ados|adas|ando)\b(?! (?:a luz|as luzes))`, 'excluir'],
  [String.raw`\b(?:on|off)boarding\b`, 'entrada, saída'],
  [String.raw`\bdá para\b|\bé só\b|\bpor enquanto\b|\ba gente\b|\baqui você\b|\bbom saber\b`, 'o fato, sem conversa'],
];
/* no cofre, na conta do GitHub e nas redes do Studio, "Usuário" é o nome de entrar, não a pessoa; no Studio, cartão é o do site */
const POUPADO = (palavra, onde) => /^usuári/i.test(palavra) && /cofre|mod-conta|studio/.test(onde) || /^cart/i.test(palavra) && /studio/.test(onde);

const ROTAS = ['/', '/caixa', '/caixa/fazer', '/caixa/avisos', '/agenda', '/agenda/config', '/atividades', '/atividades/ORT', '/atividades/ORT/config', '/atividades/carga', '/pedidos', '/pedidos/novo', '/pedidos/novo/acesso',
  '/pedidos/novo/acesso/github', '/pedidos/novo/afastamento', '/pedidos/novo/ouvidoria', '/pedidos/meus', '/pedidos/atendimento', '/pedidos/fluxos', '/pessoas', '/pessoas/11', '/pessoas/organograma', '/pessoas/presenca',
  '/pessoas/entrada', '/pessoas/saida', '/diretorio', '/diretorio/solicitar', '/diretorio/solicitar/SIN', '/diretorio/grupos', '/diretorio/grupos/ORT/recursos', '/diretorio/grupos/ORT/config', '/diretorio/recursos', '/diretorio/conexoes', '/pessoas/publicacoes', '/acessos', '/acessos/contas', '/acessos/sistemas', '/acessos/pessoas', '/acessos/registro', '/acessos/revisoes', '/acessos/regras', '/acessos/agentes',
  '/acessos/cofre', '/recursos', '/arquivos', '/arquivos/config', '/patrimonio', '/biblioteca', '/marca', '/marca/skill', '/projetos', '/projetos/trabalhos', '/projetos/objetivos', '/treinamentos', '/treinamentos/config', '/servicos/feed', '/servicos/newsletter',
  '/acompanhamento/reporte', '/servicos/documentos', '/servicos/declaracao', '/servicos/eventos', '/servicos/formularios', '/servicos/biometria', '/conta', '/conta/seguranca', '/conta/aparencia', '/conta/notificacoes', '/admin', '/admin/config',
  '/admin/relatorios', '/admin/avisos', '/admin/importar', '/selecao', '/selecao/config', '/ri', '/versoes'];
const DE_MEMBRO = ['/', '/caixa', '/atividades', '/pedidos', '/pedidos/novo', '/acessos', '/pessoas', '/treinamentos', '/conta', '/projetos'];

/* ---------------- o código: o que é nosso, e onde está ---------------- */
const semTags = s => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\\(['"`])/g, '$1').replace(/\s+/g, ' ');
const arquivos = [...readdirSync(new URL('nucleo/', RAIZ)).filter(n => n.endsWith('.js')).map(n => `nucleo/${n}`), ...readdirSync(RAIZ).filter(n => /^mod-(?!interface).*\.js$/.test(n)), 'index.html'];
const semComentario = s => s.replace(/(^|[\s;{}(),])\/\*[\s\S]*?\*\//g, (m, a) => a + m.slice(a.length).replace(/[^\n]/g, ' ')).replace(/^\s*\/\/.*$/gm, '');
/* a página da biblioteca (mod-interface) mostra exemplos; e a linha com `auditar: ok, motivo` fica de fora, como nos auditores */
const linhas = arquivos.flatMap(f => { const cru = ler(f).split('\n'); return semComentario(ler(f)).split('\n').map((l, i) => /auditar: ok, \S/.test(cru[i]) ? '' : l).map((l, i) => ({ onde: `${f}:${i + 1}`, cru: l, texto: semTags(l).toLowerCase() })).filter(l => l.texto.trim()); });
const escapar = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* texto curto só vale inteiro, entre aspas ou tags: "Pedido" solto aparece em todo lugar */
const achar = t => { const k = t.toLowerCase().replace(/\s+/g, ' ').trim(); if (!k) return; const r = new RegExp(`['"\`>}]\\s*${escapar(k)}\\s*['"\`<$:]`); return (linhas.find(l => r.test(l.cru.toLowerCase())) || (palavras(k) > 2 ? linhas.find(l => l.texto.includes(k)) : null))?.onde; };
/* o exemplo de um campo não conta: o mesmo texto na tela é o que alguém escreveu */
const acharFrase = t => { const k = t.toLowerCase().replace(/\s+/g, ' ').trim(), ex = new RegExp(`(?:placeholder|exemplo)\\s*[:=]\\s*['"\`]${escapar(k)}`); return linhas.find(l => l.texto.includes(k) && !ex.test(l.cru.toLowerCase()))?.onde; };
/* um título montado com um valor (`Tempo de ${x}`) se reconhece pelo começo, logo depois de aspas ou de uma tag */
const comeco = t => { const k = t.split(/\s+/).slice(0, 3).join(' ').toLowerCase(), r = new RegExp(`(?:['"\`>]|^)\\s*${escapar(k)}`); return linhas.find(l => r.test(l.cru.toLowerCase()))?.onde; };

const ARTIGO = /^(?:os?|as?|uma?|uns|umas)\s+(?!partir\b|\p{L}+(?:ar|er|ir)\b)/iu, FRASE = /^(?:quem|como|quando|quantos?|quantas?|onde|qual|quais|que|por que)\b/iu;
/* erro conta o que houve, numa frase, e pode dizer o que fazer */
const ERRO = /\bnão (?:abriu|carregou|chegou|respondeu|existe|foi|pôde|deu)(?=[\s.,]|$)|^(?:erro|falha|sem permissão)(?=[\s.,]|$)/iu;
const defeitoDoTitulo = (t, confirma) => ERRO.test(t) ? null : ARTIGO.test(t) ? 'começa com artigo' : /\?$/.test(t) && !confirma ? 'é uma pergunta' : FRASE.test(t) && !confirma ? 'é uma frase, não o nome da coisa' : null;
const frases = t => t.split(/(?<=[.!?])\s+(?=\p{Lu}|\d)/u).map(x => x.trim()).filter(Boolean);
const palavras = t => t.split(/\s+/).filter(x => /\p{L}/u.test(x)).length;

const TIPOS = { titulo:'título fora do contrato', vocabulario:'palavra fora do vocabulário', vazio:'vazio com mais de uma frase', explicacao:'explicação à vista' }, achados = new Map();
const acusar = (tipo, rota, texto, onde, porque) => { const k = `${tipo}|${texto}|${porque}`, a = achados.get(k); if (a) a.rotas.add(rota); else achados.set(k, { tipo, texto, onde, porque, rotas: new Set([rota]) }); };

function julgar({ rota, titulos, vazios, paragrafos, textos }) {
  for (const { t, confirma } of titulos) { const d = defeitoDoTitulo(t, confirma), onde = d && (achar(t) || comeco(t)); if (onde) acusar('titulo', rota, t, onde, d); }
  for (const t of vazios) { const n = frases(t).length; if (n > 1 && !ERRO.test(frases(t)[0])) acusar('vazio', rota, t, achar(frases(t)[0]) || comeco(t) || 'texto do banco', `${n} frases`); }
  for (const t of paragrafos) for (const f of frases(t)) {
    /* ficam à vista o formato que o campo aceita e o estado ("Nada vence…"); o resto, se é igual todo dia, descreve a tela */
    if (palavras(f) < 5 || /^(?:nenhum|nada|ninguém|tudo|sem)\p{L}*\b/iu.test(f) || /\b(?:PDF|JPG|PNG|CSV|XLSX?|MB|KB)\b/.test(f)) continue;
    const onde = acharFrase(f); if (onde) acusar('explicacao', rota, f, onde, 'apague, diga no rótulo ou leve para o (i)');
  }
  for (const t of textos) for (const [re, use] of VOCABULARIO) for (const m of t.matchAll(new RegExp(re, 'giu'))) {
    /* é do portal se a palavra, com as vizinhas, está no código */
    const antes = t.slice(0, m.index).split(/\s+/).filter(Boolean).slice(-2), depois = t.slice(m.index + m[0].length).split(/\s+/).filter(Boolean).slice(0, 2);
    const onde = achar(t) || achar([...antes, m[0], ...depois].join(' ')) ;
    if (onde && !POUPADO(m[0], onde)) acusar('vocabulario', rota, t.length > 90 ? `…${t.slice(Math.max(0, m.index - 30), m.index + 50)}…` : t, onde, `"${m[0]}": ${use}`);
  }
}

/* ---------------- a tela: roda na página ---------------- */
function colher() {
  const limpo = e => (e.innerText || '').replace(/\s+/g, ' ').trim(), visto = e => e.checkVisibility?.({ visibilityProperty:true, opacityProperty:true }) ?? !!e.offsetParent;
  /* .cta-amostra é a prévia da fonte escolhida: o texto dela é amostra, não explicação */
  const DE_GENTE = '.md,.n-fala,.fala,blockquote,q,[contenteditable],textarea,.sl-base,.cta-amostra', aqui = [...document.querySelectorAll('#main,dialog[open],[role=menu]')], q = s => aqui.flatMap(r => [...r.querySelectorAll(s)]).filter(e => visto(e) && !e.closest(DE_GENTE));
  /* o contador e o (i) moram dentro do título, mas não são o título */
  const nome = e => { const c = e.cloneNode(true); c.querySelectorAll('.n-info,.dica,.n-n,.sr,svg').forEach(x => x.remove()); return (c.textContent || '').replace(/\s+/g, ' ').trim(); };
  const confirma = e => !!e.closest('.n-pergunta,[role=alertdialog]') || !!e.closest('dialog')?.querySelector('.btn.perigo,.btn.confirma');
  const titulos = [...q('h1,h2,h3,legend,[role=tab],[role^=menuitem],.n-secoes a'), ...document.querySelectorAll('.nd-lateral a,.n-trilho a,#menu a,nav a')].map(e => ({ t: nome(e), confirma: confirma(e) })).filter(x => x.t);
  const vazios = q('.n-vazio,.empty,.vazio').map(e => [...(e.children.length ? e.querySelectorAll('b,strong,p,h2,h3') : [e])].filter(x => !x.closest('.n-acoes')).map(x => limpo(x)).filter(Boolean).filter((t, i, l) => !l.some((o, k) => k !== i && o.includes(t) && (o !== t || k < i))).map(t => /[.!?]$/.test(t) ? t : `${t}.`).join(' ')).filter(Boolean);
  const paragrafos = q('p,.n-ajuda,.n-lead,.hint,.sub').filter(e => !e.querySelector('p') && !e.closest('[role=alert],.erro,.n-vazio,.empty,.vazio,.n-pergunta,[role=alertdialog],li,td,.n-item')).map(limpo).filter(Boolean);
  const textos = []; for (const r of [...aqui, ...document.querySelectorAll('nav')]) { const w = document.createTreeWalker(r, 4); while (w.nextNode()) { const e = w.currentNode.parentElement, t = w.currentNode.data.replace(/\s+/g, ' ').trim(); if (t.length > 2 && !e.closest(`script,style,${DE_GENTE}`) && visto(e)) textos.push(t); } }
  q('[aria-label],[placeholder],[data-dica]').forEach(e => { for (const a of ['aria-label', 'placeholder', 'data-dica']) if (e.getAttribute(a)) textos.push(e.getAttribute(a)); });
  return { titulos, vazios:[...new Set(vazios)], paragrafos:[...new Set(paragrafos)], textos:[...new Set(textos)] };
}

/* ---------------- a varredura ---------------- */
const stub = ler('testes/stub-supabase.js') + '\n' + ler('testes/stub-acessos.js');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' }), naoAbriu = [];
const fila = [...(pedidas.length ? pedidas : ROTAS).map(r => [4, r]), ...(pedidas.length ? pedidas : DE_MEMBRO).map(r => [12, r])];
const lotes = Array.from({ length: Math.min(4, fila.length) }, (_, i) => [i < 3 ? 4 : 12, []]);
fila.forEach(([quem, r], i) => (quem === 12 && lotes.length === 4 ? lotes[3] : lotes.length < 4 ? lotes[i % lotes.length] : lotes[i % 3])[1].push([quem, r]));
let abertas = 0;
await Promise.all(lotes.map(async ([, l]) => {
  const p = await (await nav.newContext({ viewport:{ width:1440, height:900 }, reducedMotion:'reduce', locale:'pt-BR', timezoneId:'America/Sao_Paulo' })).newPage(); let sou = 4;
  await p.route(/supabase-js[@-]|^https?:\/\/(?!localhost)/, r => /supabase-js[@-]/.test(r.request().url()) ? r.fulfill({ contentType:'text/javascript', body:stub }) : r.abort());
  await p.goto('http://localhost:8765/index.html'); await p.waitForFunction(() => typeof state !== 'undefined' && state.perfil);
  for (const [quem, rota] of l) {
    try {
      if (quem !== sou) { await p.evaluate(q => __demo.entrarComo(q), quem); sou = quem; }
      await p.evaluate(h => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); location.hash = h; }, '#' + rota); await p.waitForTimeout(250);
      await p.waitForFunction(() => document.querySelector('#main h1,#main h2') && !document.querySelector('#main .n-esq,#main .skel,#main .carregando'), null, { timeout: 2500 }).catch(() => {}); await p.waitForTimeout(150);
      julgar({ rota, ...await p.evaluate(colher) }); abertas++;
      /* os menus da tela, um de cada tipo */
      const menus = await p.evaluate(() => { const v = new Set(); return [...document.querySelectorAll('#main [aria-haspopup=menu]')].filter(e => { const k = e.className + (e.getAttribute('aria-label') || '').split(' ')[0]; return e.offsetParent && !v.has(k) && v.add(k); }).slice(0, 3).map((e, i) => (e.dataset.textosMenu = i)); });
      for (const i of menus) { await p.locator(`[data-textos-menu="${i}"]`).click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(80); const x = await p.evaluate(colher); julgar({ rota, titulos: x.titulos, vazios: [], paragrafos: [], textos: x.textos }); await p.keyboard.press('Escape'); }
    } catch (e) { naoAbriu.push(`${rota}: ${String(e.message).split('\n')[0]}`); }
  }
}));
await nav.close();
/* as janelas e as folhas, pelo título escrito no código */
if (!pedidas.length) for (const { onde, cru } of linhas) {
  for (const m of cru.matchAll(/NRO\.(janela|folha|perguntar)\(\s*(?:`<h\d[^>]*>([^<]+)<|\{[^}]*?\btitulo\s*:\s*(?:'((?:[^'\\]|\\.)*)'|"([^"]*)"|`([^`]*)`))/g)) {
    const t = (m[2] ?? m[3] ?? m[4] ?? m[5] ?? '').replace(/\$\{[^}]*\}/g, '…').trim(), d = t && !t.startsWith('…') && defeitoDoTitulo(t, m[1] === 'perguntar'); if (d) acusar('titulo', 'janela', t, onde, d);
  }
}

const REGRAS = new URL('../../brand/scripts/auditoria/regras.json', import.meta.url); let diferente = false;
if (existsSync(REGRAS)) { const la = new Set(JSON.parse(readFileSync(REGRAS, 'utf8')).vocabulario.map(v => v.re)); const so = VOCABULARIO.filter(([re]) => !la.has(re)).map(v => v[1]); if ((diferente = so.length > 0)) console.log(`FALHA  o vocabulário daqui difere do auditor (brand/scripts/auditoria/regras.json) em: ${so.join('; ')}`); }
for (const [tipo, nome] of Object.entries(TIPOS)) {
  const l = [...achados.values()].filter(a => a.tipo === tipo).sort((a, b) => a.onde.localeCompare(b.onde, 'pt', { numeric:true })); if (!l.length) { console.log(`  ok   ${nome}: nada`); continue; }
  console.log(`\nFALHA  ${nome}: ${l.length}`);
  for (const a of todos || pedidas.length ? l : l.slice(0, 12)) console.log(`  ${a.onde}  ${a.texto.slice(0, 120)}  [${a.porque}]  ${[...a.rotas].slice(0, 2).join(' ')}`);
  if (!todos && !pedidas.length && l.length > 12) console.log(`  e mais ${l.length - 12} (--todos)`);
}
if (naoAbriu.length) console.log(`\nFALHA  não abriu:\n  ${naoAbriu.join('\n  ')}`);
const total = achados.size + naoAbriu.length + diferente;
console.log(total ? `\n${total} falha(s), em ${abertas} telas.` : `\nTudo certo, em ${abertas} telas.`);
process.exit(total ? 1 : 0);
