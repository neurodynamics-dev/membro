/* Grupos dentro de grupos (v19), na tela e no resto do portal.
   Confere, com asserção (sai com código 1 se algo falhar):
     - Diretório Ativo › Grupos (era Administração › Grupos e Pessoas › Grupos;
       os endereços antigos levam ao novo) mostra a árvore: raízes na ordem configurada,
       filhos debaixo do pai, grupo sem quadro e quadro fechado marcados;
     - cada grupo tem endereço (#/diretorio/grupos/<prefixo>), com o caminho
       até a raiz, e separa quem foi incluído direto de quem veio de baixo;
     - incluir várias pessoas de uma vez manda uma chamada só, e a pessoa
       passa a contar no grupo de cima; "marcar todos de um grupo" marca;
     - retirar pede confirmação e retira também do grupo de cima;
     - o pai oferecido ao editar nunca fecha um círculo; o subgrupo novo
       nasce com o pai escolhido e o prefixo sugerido do fim do nome;
     - o resto do portal herda: menu de Atividades (grupo sem quadro não
       entra), filtro do quadro de pessoal, convite de grupo da Agenda;
     - celular sem rolagem horizontal; nenhum erro de página.
   O stub aqui é o banco sem a 3.0.0: prova também que a tela funciona antes
   da parte 9. Com ela, o teste é testes/diretorio.mjs.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stub = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });

let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir({ vp = { width:1440, height:960 }, hash = '#/' } = {}){
  const ctx = await nav.newContext({ viewport: vp });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route('**/fonts.googleapis.com/**', r => r.abort());
  await p.route('**/raw.githubusercontent.com/**', r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} });
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(900);
  return { ctx, p, erros };
}
const ir = async (p, h, espera = 700) => { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(espera); };
const arvore = p => p.evaluate(() => {
  const no = el => ({ nome: el.querySelector(':scope > .org-no .org-p b').firstChild.textContent.trim(),
    filhos: [...el.querySelectorAll(':scope > ul > li')].map(no) });
  return [...document.querySelectorAll('#gr-arvore > ul > li')].map(no);
});
const linhaDe = (p, nome) => p.evaluate(n => {
  const a = [...document.querySelectorAll('#gr-arvore .org-p')].find(x => x.querySelector('b').firstChild.textContent.trim() === n);
  return a ? { n: a.querySelector('.n').textContent.trim(), fechado: /quadro fechado/.test(a.textContent), on: a.getAttribute('aria-current') === 'page' } : null;
}, nome);
const pessoas = p => p.evaluate(() => [...document.querySelectorAll('#gr-corpo tbody tr')].map(r => ({
  nome: r.querySelector('b').textContent.trim(), via: r.cells[1].textContent.trim(),
  tirar: !!r.querySelector('button[data-n-acoes]') })));
/* as contas do grupo: o total na aba Pessoas, e a origem linha a linha */
const contas = async p => { const l = await pessoas(p); return { pessoas:Number(await p.textContent('#gr-detalhe .n-secoes a[aria-current] :is(b,i,span,small)')), ficha:l.filter(x => x.via === 'Inclusão direta').length, sub:l.filter(x => /^Pelo subgrupo/.test(x.via)).length }; };
const fato = (p, nome) => p.evaluate(n => [...document.querySelectorAll('#gr-detalhe .n-pares dt')].find(d => d.textContent.trim() === n)?.nextElementSibling?.textContent.trim() || null, nome);

console.log('\nA árvore');
const { ctx, p, erros } = await abrir({ hash:'#/admin/grupos' });
await p.waitForSelector('#gr-arvore .org-p');
confere('o endereço antigo leva ao novo', (await p.evaluate(() => location.hash)) === '#/diretorio/grupos');
const arv = await arvore(p);
confere('as raízes vêm na ordem configurada, não na alfabética',
  arv.map(x => x.nome).join('|') === 'Depto de Pessoal|Sinais|Órtese|NRO_LEADERSHIP|NRO_PROJECTS', arv.map(x => x.nome));
confere('NRO_LEADERSHIP contém a Gerência e NRO_MANAGERS',
  arv.find(x => x.nome === 'NRO_LEADERSHIP')?.filhos.map(x => x.nome).join('|') === 'Gerência|NRO_MANAGERS', arv);
confere('NRO_PROJECTS contém NRO_PROJECT_NEBULA',
  arv.find(x => x.nome === 'NRO_PROJECTS')?.filhos.map(x => x.nome).join('|') === 'NRO_PROJECT_NEBULA');
const prj = await linhaDe(p, 'NRO_PROJECTS'), lea = await linhaDe(p, 'NRO_LEADERSHIP');
confere('NRO_PROJECTS conta o Bruno, que está em NEBULA', prj?.n === '1', prj);
confere('NRO_LEADERSHIP conta a Carla (em MANAGERS, em pausa)', lea?.n === '1', lea);
confere('sem prefixo no endereço, abre o primeiro grupo da árvore', (await linhaDe(p, 'Depto de Pessoal'))?.on);

await p.fill('#gr-filtro', 'nebula'); await p.waitForTimeout(150);
const filtrada = await arvore(p);
confere('filtrar a árvore deixa só o que casa, com o caminho até lá',
  JSON.stringify(filtrada) === JSON.stringify([{ nome:'NRO_PROJECTS', filhos:[{ nome:'NRO_PROJECT_NEBULA', filhos:[] }] }]), filtrada);
await p.fill('#gr-filtro', ''); await p.waitForTimeout(150);

console.log('\nUm grupo');
await ir(p, '#/pessoas/grupos/PRJ');
confere('o endereço antigo de um grupo leva ao novo', await p.evaluate(() => location.hash) === '#/diretorio/grupos/PRJ');
confere('e abre NRO_PROJECTS', (await p.textContent('#gr-detalhe h2')).trim() === 'NRO_PROJECTS');
confere('e acende o grupo na árvore', (await linhaDe(p, 'NRO_PROJECTS'))?.on);
confere('o grupo com a chave de projetos se apresenta como tal',
  await fato(p, 'Função') === 'Pai dos projetos', await fato(p, 'Função'));
confere('e diz que não tem quadro', await fato(p, 'Quadro de atividades') === 'Sem quadro', await fato(p, 'Quadro de atividades'));
let m = await contas(p);
confere('1 pessoa, 0 com inclusão direta, 1 por subgrupo', m.pessoas === 1 && m.ficha === 0 && m.sub === 1, m);
let ps = await pessoas(p);
confere('o Bruno aparece "Pelo subgrupo NRO_PROJECT_NEBULA", sem ação de retirar',
  ps.length === 1 && ps[0].nome === 'Bruno Tavares' && ps[0].via === 'Pelo subgrupo NRO_PROJECT_NEBULA' && !ps[0].tirar, ps);
await p.click('#gr-detalhe button[aria-label^="Ações do grupo"]'); await p.waitForTimeout(150);
confere('sem quadro, o menu não oferece "Acesso ao quadro"', await p.locator('[role=menuitem]:has-text("Editar")').count() === 1
  && await p.locator('[role=menuitem]:has-text("Acesso ao quadro")').count() === 0);
await p.keyboard.press('Escape');
await ir(p, '#/diretorio/grupos/PRJ/config');
confere('a Configuração lista o subgrupo, com quantas pessoas', /NRO_PROJECT_NEBULA\s*1 pessoa/.test(await p.textContent('#gr-corpo')), await p.textContent('#gr-corpo'));

await ir(p, '#/diretorio/grupos/NEB');
const caminho = await p.evaluate(() => [...document.querySelectorAll('#gr-detalhe .org-cadeia li')].map(x => x.textContent.trim()));
confere('o caminho mostra de onde o grupo vem', caminho.join(' › ') === 'NRO_PROJECTS › NRO_PROJECT_NEBULA', caminho);
ps = await pessoas(p);
confere('em NEBULA o Bruno tem inclusão direta, e pode ser retirado',
  ps.length === 1 && ps[0].via === 'Inclusão direta' && ps[0].tirar, ps);
confere('o responsável do grupo aparece',
  await fato(p, 'Responsáveis') === 'Bruno Tavares', await fato(p, 'Responsáveis'));

console.log('\nIncluir várias pessoas');
await p.click('#gr-por'); await p.waitForSelector('#gr-cands');
const cands = await p.evaluate(() => [...document.querySelectorAll('#gr-cands b')].map(x => x.textContent.trim()));
confere('a lista oferece quem está ativo ou em pausa e ainda não está no grupo (sem o desligado)',
  cands.join('|') === 'Ana Figueiredo|Carla Mendonça', cands);
await p.selectOption('#gr-de', { label:'NRO_MANAGERS' }); await p.waitForTimeout(250);
const marcadas = await p.evaluate(() => [...document.querySelectorAll('#gr-cands li')].filter(l => l.querySelector('input').checked)
  .map(l => l.querySelector('b').textContent.trim()));
confere('"marcar todos de um grupo" marca quem está em MANAGERS', marcadas.join() === 'Carla Mendonça', marcadas);
await p.fill('#gr-busca', 'ana'); await p.waitForTimeout(300);
confere('a busca filtra sem perder o foco', await p.evaluate(() => document.activeElement?.id === 'gr-busca'));
await p.check('#gr-cands li:has-text("Ana Figueiredo") input');
await p.waitForTimeout(100);
confere('o botão conta as marcadas, inclusive as que a busca escondeu',
  (await p.textContent('dialog[open] .n-acoes .btn:last-child')).includes('Incluir 2 pessoas'), await p.textContent('dialog[open] .n-acoes .btn:last-child'));
await p.evaluate(() => { window.__membrosSalvos = []; });
confere('antes de confirmar, a janela diz o que as pessoas ganham', /NRO_PROJECTS|NRO_PROJECT_NEBULA|quadro/i.test(await p.textContent('#gr-ganha')), await p.textContent('#gr-ganha'));
await p.click('dialog[open] .n-acoes .btn:last-child'); await p.waitForTimeout(700);
const chamadas = await p.evaluate(() => window.__membrosSalvos);
confere('uma chamada só, com as duas pessoas',
  chamadas.length === 1 && chamadas[0].grupo_id === 8 && [...chamadas[0].adicionar].sort((a, b) => a - b).join() === '4,17', chamadas);
const toastTxt = await p.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
confere('o aviso diz quantas entraram, e onde', /2 pessoas incluídas em NRO_PROJECT_NEBULA/.test(toastTxt), toastTxt);
ps = await pessoas(p);
confere('as duas aparecem com inclusão direta', ps.filter(x => x.via === 'Inclusão direta' && x.tirar).length === 3, ps);
const menuAtv = await p.evaluate(() => [...document.querySelectorAll('#lt-nav .lt-sec[data-k="atividades"] .n-filhos a')]
  .map(a => a.textContent.trim()));
confere('a Ana, agora em NEBULA, ganha o quadro dele no menu — e não o de PROJECTS, que não tem quadro',
  menuAtv.some(t => t.includes('NRO_PROJECT_NEBULA')) && !menuAtv.some(t => t.includes('NRO_PROJECTS')), menuAtv);

await ir(p, '#/diretorio/grupos/PRJ');
m = await contas(p);
confere('e NRO_PROJECTS passa a contar 3 pessoas, todas por NEBULA', m.pessoas === 3 && m.sub === 3, m);

console.log('\nRetirar');
await ir(p, '#/diretorio/grupos/NEB');
await p.evaluate(() => { window.__membrosSalvos = []; });
await p.locator('#gr-corpo tbody tr', { hasText:'Bruno Tavares' }).locator('button[data-n-acoes]').click(); await p.click('[role=menuitem]:has-text("Retirar do grupo")');
await p.waitForSelector('dialog[open]');
const aviso = await p.textContent('dialog[open]');
confere('retirar pede confirmação e avisa que sai também de cima', /Sai também de NRO_PROJECTS/.test(aviso), aviso);
await p.click('dialog[open] button:has-text("Retirar do grupo")'); await p.waitForTimeout(600);
const tirada = await p.evaluate(() => window.__membrosSalvos);
confere('retira pelo registro', tirada.length === 1 && tirada[0].remover?.[0] === 11, tirada);
ps = await pessoas(p);
confere('o Bruno some de NEBULA', !ps.some(x => x.nome === 'Bruno Tavares'), ps);
await ir(p, '#/diretorio/grupos/PRJ');
confere('e de NRO_PROJECTS', !(await pessoas(p)).some(x => x.nome === 'Bruno Tavares'));

console.log('\nEditar e criar');
await ir(p, '#/diretorio/grupos/LEA');
await p.click('#gr-detalhe button[aria-label^="Ações do grupo"]'); await p.click('[role=menuitem]:has-text("Editar")'); await p.waitForSelector('#gr-pai');
const opcoesPai = await p.evaluate(() => [...document.querySelectorAll('#gr-pai option')].map(o => o.textContent.trim()));
confere('o pai oferecido para LEADERSHIP não inclui ele mesmo nem o que está abaixo dele',
  !opcoesPai.some(t => /NRO_LEADERSHIP|Gerência|NRO_MANAGERS/.test(t)) && opcoesPai.includes('NRO_PROJECTS'), opcoesPai);
await p.keyboard.press('Escape'); await p.waitForTimeout(200);

await ir(p, '#/diretorio/grupos/PRJ/config');
await p.click('#gr-detalhe button:has-text("Novo subgrupo")'); await p.waitForSelector('#gr-nome');
confere('o subgrupo novo já vem com o pai escolhido', await p.inputValue('#gr-pai') === '7');
await p.fill('#gr-nome', 'NRO_PROJECT_ORION');
confere('o prefixo é sugerido do fim do nome, sem o NRO', await p.inputValue('#gr-pref') === 'ORI', await p.inputValue('#gr-pref'));
await p.evaluate(() => { window.__estruturas = []; });
await p.click('dialog[open] .n-acoes .btn:last-child'); await p.waitForTimeout(900);
const est = await p.evaluate(() => window.__estruturas);
confere('salvar grava o pai e o quadro na mesma ida', est.length === 1 && est[0].pai_id === 7 && est[0].quadro === true, est);
confere('e o endereço vai para o grupo novo', await p.evaluate(() => location.hash) === '#/diretorio/grupos/ORI');
const arv2 = await arvore(p);
confere('ORION aparece debaixo de NRO_PROJECTS',
  arv2.find(x => x.nome === 'NRO_PROJECTS')?.filhos.map(x => x.nome).includes('NRO_PROJECT_ORION'), arv2);

console.log('\nO resto do portal herda');
const herda = await p.evaluate(() => ({
  carla: [...gruposEfetivos(state.membros.find(m => m.registro === 17))].sort(),
  convite: membrosDoGrupo('NRO_LEADERSHIP').map(m => m.nome),
  lista: gruposDaEquipe().includes('NRO_LEADERSHIP')
}));
/* a Carla entrou em NEBULA acima (marcada por estar em MANAGERS) */
confere('os grupos da Carla incluem os de cima dos dois lados da árvore',
  herda.carla.join() === 'Firmware,NRO_LEADERSHIP,NRO_MANAGERS,NRO_PROJECTS,NRO_PROJECT_NEBULA', herda.carla);
confere('convidar NRO_LEADERSHIP na Agenda convida quem está em MANAGERS', herda.convite.join() === 'Carla Mendonça', herda.convite);
confere('e o grupo guarda-chuva aparece na lista de grupos, mesmo sem ninguém direto', herda.lista);
/* o diretório é o quadro de pessoal desde a 3.0.0; o filtro Grupo é o da tabela */
await ir(p, '#/equipe/quadro', 1100);
confere('o quadro antigo leva ao diretório', await p.evaluate(() => location.hash) === '#/pessoas');
const opcoesGrupo = await p.evaluate(() => [...document.querySelectorAll('[data-n-tab="pessoas"] [data-n-filtro="grupo"] option')].map(o => o.textContent.trim()));
confere('o filtro de grupo do diretório oferece o grupo guarda-chuva', opcoesGrupo.includes('NRO_LEADERSHIP'), opcoesGrupo);
await p.selectOption('[data-n-tab="pessoas"] [data-n-filtro="grupo"]', { label:'NRO_LEADERSHIP' }); await p.waitForTimeout(300);
const noQuadro = await p.evaluate(() => [...document.querySelectorAll('[data-n-tab="pessoas"] tbody tr')].map(r => r.textContent));
confere('filtrar por NRO_LEADERSHIP acha a Carla, que está lá por MANAGERS',
  noQuadro.length === 1 && /Carla/.test(noQuadro[0]), noQuadro);
confere('nenhum erro de página', erros.length === 0, erros);
await ctx.close();

console.log('\nCelular');
{
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/diretorio/grupos/NEB' });
  await p.waitForSelector('#gr-detalhe h2');
  confere('sem rolagem horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  confere('com o endereço do grupo, abre o grupo, e "Grupos" volta à árvore', await p.isVisible('#gr-detalhe h2') && !await p.isVisible('#gr-arvore')
    && await p.click('.org-volta').then(() => p.isVisible('#gr-arvore')));
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
