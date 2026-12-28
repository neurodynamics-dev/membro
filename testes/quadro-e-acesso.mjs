/* Atividades 3.0: o quadro (o bloco da biblioteca), o nível de acesso de
   cada grupo, mover com o mouse, com o teclado e pelo menu, criar em uma
   linha, as minhas, a equipe, a carga e o cartão aberto em folha. */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const ler = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const stub = ler('./stub-supabase.js') + '\n' + ler('./stub-acessos.js') + '\n' + ler('./stub-atividades.js');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0, n = 0; const erros = [];
const ok = (nome, v, visto) => { n++; if (!v) falhas++; console.log((v ? 'ok     ' : 'FALHOU ') + nome + (v || visto === undefined ? '' : ', veio ' + JSON.stringify(visto))); };
async function abrir(viewport, extra = {}){
  const c = await nav.newContext({ viewport, reducedMotion:'reduce', ...extra }), p = await c.newPage();
  p.on('pageerror', e => erros.push('PAGEERROR: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/net::|Failed to load resource/.test(m.text())) erros.push('CONSOLE: ' + m.text()); });
  await p.route('**/*supabase*.js', r => /stub/.test(r.request().url()) ? r.continue() : r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route(/^https?:\/\/(?!localhost)(?!.*supabase.*\.js)/, r => r.abort());
  await p.goto('http://localhost:8765/index.html', { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])', { timeout:9000 });
  return p;
}
const ir = async (p, h, espera) => { await p.evaluate(h => { location.hash = h; }, h); if (espera) await p.waitForSelector(espera, { timeout:9000 }); await p.waitForTimeout(250); };
const colunas = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.n-kan-col[data-col]')].map(c => [c.dataset.col, [...c.querySelectorAll('.n-cod')].map(x => x.textContent).filter(Boolean)])));
const rpc = (p, nome) => p.evaluate(nome => (window.__rpcs || []).filter(r => r.nome === nome).map(r => r.p?.p || r.p), nome);
const meio = async (p, s) => { const r = await p.locator(s).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
const cartao = c => `.n-kan-cartao:has(.n-cod:text-is("${c}"))`;
const p = await abrir({ width:1440, height:900 });

/* ---------- 1. o quadro ---------- */
await ir(p, '#/atividades/ORT', '.n-kan-cartao');
ok('o título é o quadro', (await p.textContent('#main h1')).trim() === 'Órtese');
ok('sem abas de grupo', await p.locator('nav.abas').count() === 0);
await p.click('#atv-trocar'); await p.waitForSelector('#n-menu-aberto');
const menu = await p.locator('#n-menu-aberto [role^=menuitem]').allTextContents();
ok('trocar de quadro lista todos, na ordem da Administração', menu.map(t => t.replace(/\s+/g, ' ')).join('|').match(/Gerência.*Depto de Pessoal.*Sinais.*Órtese/), menu);
ok('o quadro fechado diz que é fechado', menu.some(t => /Gerência/.test(t) && /fechado/.test(t)), menu);
ok('o de leitura diz que é só leitura', menu.some(t => /Sinais/.test(t) && /só leitura/.test(t)), menu);
await p.mouse.click(700, 140); await p.waitForTimeout(100);
ok('o menu fecha clicando fora', await p.locator('#n-menu-aberto').count() === 0);
let m = await p.evaluate(() => { const k = document.getElementById('kanban'), cs = [...document.querySelectorAll('.n-kan-col[data-col]')]; return { colunas:cs.length, q:k.scrollWidth - k.clientWidth, pg:document.documentElement.scrollWidth - document.documentElement.clientWidth, larguras:cs.map(c => Math.round(c.getBoundingClientRect().width)), rola:getComputedStyle(document.querySelector('.n-kan-cartoes')).overflowY }; });
ok('cinco colunas, sem rolagem lateral', m.colunas === 5 && m.q <= 0 && m.pg <= 0, m);
ok('a coluna comprida rola por dentro', m.rola === 'auto', m);
ok('a concluída nasce recolhida e estreita', m.larguras[4] < m.larguras[1] && await p.locator('.n-kan-col.fechada[data-col="concluida"]').count() === 1, m.larguras);
ok('coluna acima do limite avisa', /4 de 3/.test(await p.textContent('.n-kan-col[data-col="fazendo"] .n-kan-cab')));
const c1 = await p.locator(cartao('ORT-1')).textContent();
ok('o cartão diz o que trava, a prioridade, a checklist e o prazo', /Bloqueada pelo fornecedor/.test(c1) && /Alta/.test(c1) && /1\/3/.test(c1) && /venceu/.test(c1), c1);
ok('prioridade normal não aparece', !/Média/.test(await p.textContent('#kanban')));
ok('o espelhado aparece no outro quadro, com o código dele', (await colunas(p)).a_fazer.includes('DEP-2'));

/* ---------- 2. mover com o mouse ---------- */
let [x, y] = await meio(p, cartao('ORT-2')), [x2, y2] = await meio(p, cartao('ORT-14'));
await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 30, y + 6, { steps:3 }); await p.mouse.move(x2, y2 - 30, { steps:10 });
ok('na mão, a coluna de destino acende', await p.locator('.n-kan-col.alvo[data-col="revisao"]').count() === 1);
await p.mouse.up(); await p.waitForTimeout(350);
let ult = (await rpc(p, 'atividade_editar')).at(-1);
ok('soltou antes do ORT-14, em revisão', (await colunas(p)).revisao.join() === 'ORT-2,ORT-14', await colunas(p));
ok('gravou a etapa, a ordem e o quadro', ult?.id === 't2' && ult.status === 'revisao' && ult.quadro === 1 && ult.ordem < 14000, ult);
ok('arrastar não abre o cartão', await p.evaluate(() => location.hash) === '#/atividades/ORT' && await p.locator('.cd-folha').count() === 0);
[x, y] = await meio(p, cartao('DEP-2')); [x2, y2] = await meio(p, '.n-kan-col[data-col="fazendo"] .n-kan-cab');
await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x2, y2 + 10, { steps:10 }); await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(150);
ok('Esc desiste no meio do arraste', (await colunas(p)).a_fazer.includes('DEP-2') && (await rpc(p, 'atividade_editar')).at(-1).id === 't2');

/* ---------- 3. mover pelo teclado ---------- */
await p.locator(`${cartao('ORT-15')} .n-cobre`).focus(); await p.keyboard.press('Space'); await p.waitForTimeout(60);
ok('espaço pega e avisa quem ouve', /na mão/.test(await p.textContent('[data-n-voz]')), await p.textContent('[data-n-voz]'));
await p.keyboard.press('ArrowRight'); await p.keyboard.press('Home'); await p.keyboard.press('Space'); await p.waitForTimeout(350);
ult = (await rpc(p, 'atividade_editar')).at(-1);
ok('setas levam, espaço solta no topo da outra coluna', (await colunas(p)).fazendo[0] === 'ORT-15' && ult.id === 'qORT15' && ult.status === 'fazendo', [await colunas(p), ult]);
ok('o foco fica no cartão', await p.evaluate(() => document.activeElement.closest('[data-id]')?.dataset.id) === 'qORT15');
await p.keyboard.press('Space'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
ok('Esc devolve ao lugar', (await colunas(p)).fazendo[0] === 'ORT-15');

/* ---------- 4. pelo menu do cartão, e o que não salvou volta ---------- */
await p.locator(cartao('ORT-17')).hover(); await p.locator(`${cartao('ORT-17')} [data-n-menu]`).click();
await p.click('#n-menu-aberto button:has-text("A fazer")'); await p.waitForTimeout(300);
ok('"Mover para" no menu', (await colunas(p)).a_fazer.at(-1) === 'ORT-17', await colunas(p));
await p.evaluate(() => { const a = window.__stubDados.grupos_visiveis.find(g => g.id === 1); a.meu_nivel = 'leitura'; });
await p.locator(cartao('ORT-17')).hover(); await p.locator(`${cartao('ORT-17')} [data-n-menu]`).click(); await p.click('#n-menu-aberto button:has-text("Backlog")'); await p.waitForTimeout(300);
ok('o banco recusou: o cartão volta e o recado diz por quê', (await colunas(p)).a_fazer.includes('ORT-17') && /Só quem está no grupo/.test(await p.textContent('body')));
await p.evaluate(() => { window.__stubDados.grupos_visiveis.find(g => g.id === 1).meu_nivel = 'edicao'; });

/* ---------- 5. criar em uma linha ---------- */
await p.click('#main .cab-acoes .btn.solid'); await p.waitForSelector('[data-n-compor] textarea');
await p.keyboard.type('Comprar pasta condutiva @bruno #ensaio !alta amanhã');
const pv = await p.textContent('.n-kan-previa');
ok('a prévia diz o que entendeu', /Bruno Tavares/.test(pv) && /vence amanhã/.test(pv) && /alta/.test(pv) && /Ensaio/.test(pv), pv);
await p.keyboard.press('Enter'); await p.waitForTimeout(400);
let cr = (await rpc(p, 'atividade_criar')).at(-1);
ok('Enter cria com tudo o que foi escrito', cr?.titulo === 'Comprar pasta condutiva' && cr.responsavel === 11 && cr.prioridade === 'alta' && cr.etiquetas?.[0] === 'Ensaio' && !!cr.prazo && cr.status === 'a_fazer', cr);
ok('e a linha continua aberta para a próxima', await p.evaluate(() => document.activeElement.matches('[data-n-compor] textarea')));
await p.keyboard.type('Reunião de segunda com o fornecedor'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
cr = (await rpc(p, 'atividade_criar')).at(-1); ok('data no meio da frase é título', cr.titulo === 'Reunião de segunda com o fornecedor' && !cr.prazo, cr);
await p.keyboard.type('Com mais campos'); await p.click('[data-n-mais-campos]'); await p.waitForSelector('#na-tit');
await p.waitForFunction(() => document.activeElement?.id === 'na-tit', null, { timeout:3000 });   /* a janela abre com o foco no título */
ok('"Mais campos" leva o que já estava escrito', await p.inputValue('#na-tit') === 'Com mais campos');
await p.fill('#na-ets-in', 'firmware'); await p.press('#na-ets-in', 'Enter'); await p.check('#na-pes input[value="17"]', { force:true }); await p.click('#na-btn'); await p.waitForTimeout(400);
cr = (await rpc(p, 'atividade_criar')).at(-1); ok('o formulário grava pessoas e a etiqueta com a grafia do quadro', cr.pessoas?.join() === '17' && cr.etiquetas?.join() === 'Firmware', cr);

/* ---------- 6. busca, filtros e lista ---------- */
await p.fill('[data-n-busca]', 'joelho'); await p.waitForTimeout(150);
ok('a busca acha pela etiqueta', Object.values(await colunas(p)).flat().sort().join() === 'ORT-11,ORT-14', await colunas(p));
await p.fill('[data-n-busca]', ''); await p.waitForTimeout(100); await p.click('[data-n-atalho="sinalizadas"]');
ok('Sinalizadas mostra só elas', Object.values(await colunas(p)).flat().join() === 'ORT-1', await colunas(p)); await p.click('[data-n-atalho="sinalizadas"]');
await p.selectOption('[data-n-filtro="pessoa"]', '17'); await p.waitForTimeout(100);
ok('o filtro de pessoa vale para quem é incluído', Object.values(await colunas(p)).flat().includes('ORT-12'), await colunas(p)); await p.selectOption('[data-n-filtro="pessoa"]', '');
await p.click('[data-n-modo="lista"]'); await p.waitForTimeout(100);
ok('a lista mostra os mesmos cartões', await p.locator('.n-kan-linha').count() >= 12 && await p.locator('.n-kan-cartao').count() === 0); await p.click('[data-n-modo="quadro"]');

/* ---------- 7. o cartão em folha ---------- */
await p.evaluate(() => window.scrollTo(0, 120)); await p.locator(`${cartao('ORT-1')} .n-cobre`).click(); await p.waitForSelector('#cd-sec-conversa');
ok('abre em folha, com endereço próprio', await p.evaluate(() => location.hash) === '#/atividades/card/ORT-1' && await p.locator('dialog.cd-folha[open]').count() === 1);
ok('o quadro continua por baixo', await p.locator('#kanban .n-kan-cartao').count() > 5);
ok('diz com quem está, o prazo e o que falta', /Com Bruno Tavares/.test(await p.textContent('#cd-agora')) && /Faltam 2 itens/.test(await p.textContent('#cd-agora')), await p.textContent('#cd-agora'));
ok('o próximo passo é enviar para revisão', (await p.textContent('#cd-proximo')).trim() === 'Enviar para revisão');
await p.click('#cd-proximo'); await p.waitForTimeout(350);
ok('o passo anda, e o quadro de baixo acompanha', (await colunas(p)).revisao.includes('ORT-1') && (await p.textContent('#cd-proximo')).trim() === 'Concluir', await colunas(p));
await p.fill('#cd-coment', 'Rascunho que não foi enviado'); await p.click('.cd-etapas button:has-text("Em andamento")'); await p.waitForTimeout(300);
ok('a etapa também é botão, e o comentário escrito fica', await p.inputValue('#cd-coment') === 'Rascunho que não foi enviado' && (await colunas(p)).fazendo.includes('ORT-1'));
await p.click('#cd-mais'); const acs = (await p.locator('#n-menu-aberto [role^=menuitem]').allTextContents()).join('|');
ok('o menu guarda seguir, sinalizar, link, espelhar e arquivar', ['seguir', 'sinalização', 'Copiar link', 'Espelhar', 'Arquivar'].every(t => acs.includes(t)), acs); await p.keyboard.press('Escape');
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
ok('Esc fecha a folha e devolve o quadro', await p.locator('.cd-folha').count() === 0 && await p.evaluate(() => location.hash) === '#/atividades/ORT');
await ir(p, '#/atividades/card/ORT-1', '#cd-sec-conversa'); ok('o rascunho volta quando o cartão reabre', await p.inputValue('#cd-coment') === 'Rascunho que não foi enviado');
await p.goBack(); await p.waitForTimeout(350); ok('voltar do navegador também fecha', await p.locator('.cd-folha').count() === 0 && await p.locator('.n-kan-cartao').count() > 5);

/* ---------- 8. as minhas, a equipe e a carga ---------- */
await ir(p, '#/atividades', '.n-kan-linha');
ok('Minhas abre em lista, pelo prazo', (await p.locator('.n-kan-grupo>header b').first().textContent()) === 'Atrasadas' && await p.evaluate(() => [...document.querySelectorAll('.n-kan-linha')].length) >= 5);
const minhas = await p.evaluate(() => atividades.quadro.itens().every(a => a.responsavel === 4 || a.pessoas.includes(4))); ok('só o que está comigo', minhas);
await ir(p, '#/atividades/carga', '.atv-carga li'); ok('a carga soma por pessoa', /Ana Figueiredo/.test(await p.textContent('.atv-carga')) && /atrasada/.test(await p.textContent('.atv-carga')));
await p.click('.atv-carga li:has-text("Bruno") .n-cobre'); await p.waitForSelector('.n-kan-linha'); await p.waitForTimeout(200);
ok('da carga vai para o que está com a pessoa', await p.inputValue('[data-n-filtro="pessoa"]') === '11' && await p.evaluate(() => location.hash) === '#/atividades/equipe');

/* ---------- 9. fechado e só leitura ---------- */
await ir(p, '#/atividades/GER', '.atv-fechado');
ok('o fechado diz que é fechado e como solicitar', /Quadro fechado/.test(await p.textContent('.atv-fechado')) && await p.locator('.atv-fechado a:has-text("Solicitar acesso")').count() === 1);
ok('nada vaza dele', await p.locator('.n-kan-cartao').count() === 0 && await p.locator('button:has-text("Nova atividade")').count() === 0);
ok('ele continua na troca de quadro', /GER/.test(await p.textContent('#atv-trocar')));
await ir(p, '#/atividades/SIN', '.n-kan-cartao');
ok('leitura: avisa, não cria e não arrasta', await p.locator('.atv-leitura').count() === 1 && await p.locator('button:has-text("Nova atividade")').count() === 0 && await p.locator('[data-n-cria]').count() === 0 && await p.locator('.n-kan-cartao.move').count() === 0);
await p.locator(`${cartao('SIN-1')} .n-cobre`).focus(); await p.keyboard.press('Space'); await p.waitForTimeout(60); ok('nem pelo teclado', await p.locator('.na-mao').count() === 0);
await p.keyboard.press('Enter'); await p.waitForSelector('.cd-ficha'); ok('o cartão de leitura não tem campo de editar', await p.locator('.cd-campos').count() === 0 && await p.locator('#cd-proximo').count() === 0); await p.keyboard.press('Escape');

/* ---------- 10. arquivadas ---------- */
await ir(p, '#/atividades/ORT/arquivadas', '.arq'); ok('o arquivado aparece na lista', /Trocar o cabo do sensor/.test(await p.textContent('#arq-lista')));
await p.click('.arq button:has-text("Restaurar")'); await p.waitForTimeout(400); ok('e volta ao quadro', /Nenhuma atividade arquivada/.test(await p.textContent('#arq-lista')) && await p.evaluate(() => window.__stubDados.atividades_quadro.find(a => a.codigo === 'ORT-4').arquivada === false));

/* ---------- 11. celular: uma coluna por vez ---------- */
const c = await abrir({ width:390, height:844 }, { hasTouch:true, isMobile:true });
await ir(c, '#/atividades/ORT', '.n-kan-cartao'); await c.waitForTimeout(300);
const vista = () => c.evaluate(() => { const g = document.querySelector('.n-kan-grade'), r = g.getBoundingClientRect(); return { etapa:document.querySelector('.n-kan-etapas [aria-pressed=true]')?.dataset.nEtapa, inteiras:[...g.children].filter(k => { const q = k.getBoundingClientRect(); return q.left >= r.left - 2 && q.right <= r.right + 2; }).map(k => k.dataset.col), lateral:document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
let v = await vista(); ok('abre no que está em andamento, uma coluna só', v.etapa === 'fazendo' && v.inteiras.join() === 'fazendo' && v.lateral <= 0, v);
await c.click('[data-n-etapa="a_fazer"]'); await c.waitForTimeout(400); v = await vista(); ok('tocar na etapa troca a coluna', v.etapa === 'a_fazer' && v.inteiras.join() === 'a_fazer', v);
await c.locator(`${cartao('ORT-2')} [data-n-menu]`).tap(); await c.click('#n-menu-aberto button:has-text("Em revisão")'); await c.waitForTimeout(400); ok('mover pelo menu, no toque', (await colunas(c)).revisao.includes('ORT-2'), await colunas(c));
await c.locator(`${cartao('ORT-16')} .n-cobre`).tap(); await c.waitForSelector('#cd-sec-conversa'); const f = await c.evaluate(() => { const r = document.querySelector('.cd-folha').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), document.querySelector('.cd-folha .n-folha-corpo').scrollWidth - document.querySelector('.cd-folha .n-folha-corpo').clientWidth]; });
ok('o cartão ocupa a tela e não rola de lado', f[0] === 390 && f[1] === 844 && f[2] <= 0, f);

/* ---------- 12. o painel de grupos: quem enxerga o quadro ---------- */
/* fica por último: é tela do Diretório, e uma quebra lá não pode esconder as conferências do quadro.
   Na 3.0 a árvore é a do Diretório Ativo, o código do grupo está no endereço dele e "Acesso ao quadro" entrou no menu. */
await ir(p, '#/admin/grupos/ORT', '#gr-arvore .org-p');
ok('a árvore de grupos abre no escolhido', await p.locator('#gr-arvore .org-p').count() > 3 && await p.locator('#gr-arvore .org-p[aria-current="page"]').count() === 1 && await p.evaluate(() => location.hash) === '#/diretorio/grupos/ORT');
ok('e marca os quadros fechados', await p.locator('#gr-arvore .org-p .sr', { hasText:'quadro fechado' }).count() > 0);
await p.click('.gru-topo [aria-haspopup="menu"]'); await p.click('#n-menu-aberto button:has-text("Acesso ao quadro")'); await p.waitForSelector('#ac-quem', { timeout:5000 });
ok('há pessoas para dar acesso', await p.locator('#ac-quem option').count() > 1);
await p.selectOption('#ac-quem', { index:1 }); await p.selectOption('#ac-nivel', 'leitura'); await p.click('#ac-btn'); await p.waitForTimeout(500);
const ac = await p.evaluate(() => window.__acessoSalvo ?? null); ok('o acesso vai com pessoa e nível', !!ac && /leitura/.test(JSON.stringify(ac)), ac);

ok('nenhum erro na página', erros.length === 0, erros);
console.log(falhas ? `\n${falhas} de ${n} falharam` : `\n${n} verificações passaram`);
await nav.close(); process.exit(falhas ? 1 : 0);
