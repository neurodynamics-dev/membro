/* As telas de Gestão, com o portal de verdade e o banco falso de testes/stub-acessos.js: o Painel (as quatro perguntas e
   se cada número bate com o banco), Configurações, Relatórios, o quadro de avisos, links, ouvidoria, solicitações e a
   importação. O desenho dos doze modelos de aviso é conferido em avisos.mjs; quem vê cada relatório, em relatorios-por-papel.mjs.
   Uso: node testes/gestao.mjs [parte]   (portal em localhost:8765) */
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'; import { readFileSync, readdirSync } from 'node:fs';
const M = new URL('.', import.meta.url).pathname, PORTAL = process.env.PORTAL || 'http://localhost:8765', SO = process.argv[2], LER = f => readFileSync(M + f, 'utf8');
const b = await chromium.launch(); let feitas = 0, falhas = 0, p; const erros = [];
const ok = (cond, texto, extra) => { feitas++; if (!cond) falhas++; console.log(cond ? '  ok   ' : 'FALHOU ', texto, cond || extra === undefined ? '' : JSON.stringify(extra).slice(0, 500)); };
async function abrir({ largura = 1280, altura = 900, quem = 4, tema, antes } = {}){
  const ctx = await b.newContext({ viewport:{ width:largura, height:altura }, reducedMotion:'reduce', hasTouch:largura < 700 }); p = await ctx.newPage();
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/supabase-js[@-]/, r => r.fulfill({ contentType:'text/javascript', body:LER('stub-supabase.js') + '\n' + LER('stub-acessos.js') }));
  await p.route(/^https?:\/\/(?!localhost)/, r => r.request().url().includes('supabase-js') ? r.fallback() : r.abort());
  if (tema) await p.addInitScript(t => localStorage.setItem('nd.tema', t), tema); if (antes) await p.addInitScript(antes);
  await p.goto(PORTAL + '/index.html'); await p.waitForFunction(() => typeof state !== 'undefined' && state.perfil && window.__demo, null, { timeout:15000 });
  await p.evaluate(x => window.__demo.entrarComo(x), quem); await p.waitForTimeout(350); return ctx;
}
const pronta = () => p.waitForFunction(() => document.querySelector('#main h1') && !document.querySelector('#main .n-esq, #main .n-esqueleto, #main [aria-busy=true]'), null, { timeout:8000 }).catch(() => {}).then(() => p.waitForTimeout(220));
const ir = async h => { await p.evaluate(x => { if (location.hash === x) return render(route()); location.hash = x; }, h); await p.waitForTimeout(120); await pronta(); };
const t = async (sel = '#main') => ((await p.locator(sel).first().innerText({ timeout:3000 }).catch(() => '')) || '').replace(/\s+/g, ' ').trim();
const n = sel => p.locator(sel).count(), J = 'dialog[open]:last-of-type', h = () => p.evaluate(() => location.hash);
const clica = (sel, x) => p.locator(sel, x ? { hasText:x } : {}).first().click({ timeout:4000 });
const rpc = (nome, args) => p.evaluate(async ([k, a]) => (await sb.rpc(k, a)).data, [nome, args]);
const aviso = () => p.evaluate(() => [...document.querySelectorAll('.toast, .n-aviso, #toast')].map(x => x.textContent.trim()).join(' | '));
const escritas = tab => p.evaluate(k => (window.__escritas || []).filter(e => e.tabela === k), tab);
const cabe = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const parte = async (nome, o, f) => { if (SO && !nome.toLowerCase().includes(SO.toLowerCase())) return; console.log('\n' + nome); const ctx = await abrir(o); try { await f(); } catch(e){ ok(false, `${nome}: parou no meio`, e.message); } await ctx.close(); };
/* os números de uma figura, pela tabela dela */
const serie = (sel, nome) => p.evaluate(([s, nome]) => { const tb = document.querySelector(s + ' table'), k = [...tb.tHead.rows[0].cells].findIndex(c => c.textContent.split(',')[0].trim() === nome); return [...tb.tBodies[0].rows].map(r => { const x = r.cells[k].textContent.trim(); return /\d/.test(x) ? +x.replace('.', '').replace(',', '.').replace(/[^\d.]/g, '') : null; }); }, [sel, nome]);
const soma = l => l.reduce((a, x) => a + (x || 0), 0), DIA = 864e5;

await parte('Painel: as quatro seções', {}, async () => {
  await ir('#/admin');
  ok(await t('#main h1') === 'Painel' && await n('#main h1') === 1, 'abre com um título só');
  ok(JSON.stringify(await p.locator('#adp > section h2').allInnerTexts()) === JSON.stringify(['Pendências', 'Vazão e tempo de resposta', 'Entradas e saídas', 'Acessos']), 'as quatro seções, nesta ordem');
  ok(await n('#adp .luz') === 1 && await n('#main n-pintura') === 1, 'uma luz e uma pintura, e só no primeiro bloco');
  const fig = await p.evaluate(() => [...document.querySelectorAll('#adp .n-widget')].map(w => ({ titulo:w.querySelector('h3')?.textContent.trim(), grafico:!!w.querySelector('.n-g-cols, .n-g-xl'), tabela:!!w.querySelector('table'), nome:[...w.querySelectorAll('figure')].every(f => f.getAttribute('aria-label') || f.querySelector('figcaption')) })));
  ok(fig.every(f => f.titulo) && fig.filter(f => f.grafico).length === 4 && fig.every(f => !/\?$|^(o|a|os|as|que|quem|quant[oa]s?|como) /i.test(f.titulo)) && fig.filter(f => f.grafico).every(f => f.tabela), 'cada bloco tem o nome no título, sem pergunta nem artigo, e cada gráfico a tabela dos números', fig);
  ok(!await p.evaluate(() => (window.__rpcs || []).some(x => x.nome === 'acessos_exportar')) && !(await p.evaluate(() => (window.__escritas || []).length)), 'só lê: não grava nada nem anota que a lista de acessos foi baixada');
  ok(!/undefined|NaN|null|Infinity/.test(await t()), 'nenhum número quebrado na tela');
});

await parte('Painel: os números batem', {}, async () => {
  const ab = await rpc('pedidos_atendimento', { p:{ limite:200 } }), fim = await rpc('pedidos_atendimento', { p:{ estado:'encerrados', limite:200 } }), jor = (await rpc('jornadas_lista')).jornadas.filter(j => ['aberta', 'marcada'].includes(j.estado) && j.proximo), rev = (await rpc('revisoes_lista')).revisoes.filter(r => r.estado === 'aberta' && r.feitos < r.total);
  await ir('#/admin');
  const tarde = ab.pedidos.filter(x => x.atrasado).length + jor.filter(j => j.atrasados > 0 || (j.proximo.vence_em && new Date(j.proximo.vence_em) < Date.now())).length + rev.filter(r => r.atrasada).length, aberto = ab.pedidos.length + jor.length + rev.length;
  ok((await t('.adp-luz .n-mz-n')).startsWith(`${tarde} de ${aberto}`) || (await t('.adp-luz .n-mz-n')).startsWith(`${tarde}de ${aberto}`), 'fora do prazo e em aberto, como no banco', [await t('.adp-luz .n-mz-n'), tarde, aberto]);
  ok(await n('#n-tab-adp-espera tbody tr') === Math.min(8, tarde), 'a lista abre no que passou do prazo');
  await p.selectOption('#n-tab-adp-espera [data-n-filtro="prazo"]', ''); await p.waitForTimeout(200); ok(await n('#n-tab-adp-espera tbody tr') === Math.min(8, aberto), 'e mostra tudo quando se tira o filtro');
  const com = {}; [...ab.pedidos.map(x => x.com || []), ...jor.map(j => j.proximo.pessoas || [])].forEach(l => l.forEach(q => com[q.nome] = (com[q.nome] || 0) + 1));
  const maior = Object.entries(com).sort((a, b) => b[1] - a[1])[0], bloco = await t('#adp-parado .n-widget:nth-child(2)'); ok(bloco.includes(maior[0]) && new RegExp(`${maior[1]} em aberto`).test(bloco), 'quem tem mais coisa esperando aparece, com a conta certa', maior);
  /* as semanas: a soma do gráfico é o que o banco devolve no período */
  const S = '#adp-resolve .n-widget:nth-child(1)', ent = await serie(S, 'Recebidas'), res = await serie(S, 'Resolvidas'), seg = new Date(); seg.setHours(0, 0, 0, 0); seg.setDate(seg.getDate() - (seg.getDay() + 6) % 7 - (ent.length - 1) * 7);
  const todos = [...ab.pedidos, ...fim.pedidos], dec = fim.pedidos.filter(x => ['concluido', 'recusado'].includes(x.estado) && x.concluida_em && new Date(x.concluida_em) >= seg);
  ok(soma(ent) === todos.filter(x => new Date(x.criado_em) >= seg).length && soma(res) === dec.length, 'recebidas e resolvidas somam o que há no banco', [soma(ent), soma(res), dec.length]);
  const dias = dec.map(x => (new Date(x.concluida_em) - new Date(x.criado_em)) / DIA).sort((a, b) => a - b), k = dias.length >> 1, med = dias.length % 2 ? dias[k] : (dias[k - 1] + dias[k]) / 2, dito = (await t('#adp-tempo .adp-frase')).match(/até ([\d,]+) (dia|h)/);
  ok(dito && Math.abs(+dito[1].replace(',', '.') / (dito[2] === 'h' ? 24 : 1) - med) < .06, 'a mediana do tempo é a mediana', [dito && dito[0], med]);
  const fat = await t('#adp-resolve .n-widget:nth-child(4)'); ok(['Atendidas', 'Recusadas', 'Canceladas pelo solicitante', 'Encerradas sem resposta'].every(x => fat.includes(x)), 'e diz o resultado das solicitações');
  /* gente, pelas datas da ficha */
  const G = '#adp-gente .n-widget:nth-child(1)', mb = await p.evaluate(async () => (await sb.from('membros').select('*')).data), h0 = new Date(), ini = new Date(h0.getFullYear(), h0.getMonth() - 11, 1), dentro = v => v && new Date(v + 'T00:00') >= ini && new Date(v + 'T00:00') <= h0;
  ok(soma(await serie(G, 'Entradas')) === mb.filter(m => dentro(m.data_ingresso)).length && soma(await serie(G, 'Saídas')) === mb.filter(m => dentro(m.data_desligamento)).length, 'quem entrou e quem saiu em doze meses');
  ok(await n('#adp-gente .n-item') === Math.min(5, (await rpc('jornadas_lista')).jornadas.filter(j => ['aberta', 'marcada'].includes(j.estado)).length), 'e quem está entrando ou saindo agora');
  /* acessos */
  const c = await t('#adp-acessos .n-widget:nth-child(1)'), sis = (await rpc('sistemas_lista')).sistemas.filter(s => s.ativo !== false && s.sem_dono);
  ok(sis.length > 0 && sis.every(s => c.includes(`${s.nome} sem responsável`)) && /prazo vencido/.test(c) && /sem ficha/.test(c), 'sistema sem responsável, agente vencido e conta sem ficha pedem cuidado', c);
  const ac = await p.evaluate(async () => (await sb.from('acessos_concedidos').select('*')).data.filter(a => a.situacao === 'ativo' && a.vence_em)), s0 = new Date(seg); s0.setDate(s0.getDate() + (ent.length - 1) * 7); const s8 = new Date(s0); s8.setDate(s8.getDate() + 56);
  ok(soma(await serie('#adp-acessos .n-widget:nth-child(2)', 'Vencem')) === ac.filter(a => new Date(a.vence_em) >= Date.now() - 6e4 && new Date(a.vence_em) < s8).length, 'e os vencimentos das próximas oito semanas');
});

await parte('Painel: sem dado, diz o que falta', { antes:() => { window.__teste = { sem3:true }; } }, async () => {
  await ir('#/admin'); const x = await t('#adp');
  ok(await n('#adp > section') === 4 && !/undefined|NaN/.test(x), 'antes da 3.0 no banco, as quatro seções continuam');
  ok(/Prazos indisponíveis até a atualização do banco/.test(x) && /^Em aberto \d+ ?solicitaç(ão|ões)/.test(await t('.adp-luz')) && !/Fora do prazo/.test(await t('.adp-luz')) && (x.match(/ndisponíve(l|is) até a atualização do banco/g) || []).length >= 3, 'e cada bloco sem dado diz o que falta para ele existir', x.slice(0, 900));
  ok(/Indisponível até a atualização do banco/.test(await t('#adp-acessos')) && !await n('#adp-acessos .n-g-cols') && !/Nenhum acesso vence|0 fora do prazo|Nenhuma pendência fora do prazo/.test(x), 'sem inventar número: a falta de prazo não vira zero', await t('#adp-acessos'));
});
await parte('Painel: a leitura falha', {}, async () => {
  await p.evaluate(() => { const de = sb.rpc.bind(sb); sb.rpc = (k, a) => /pedidos_atendimento|jornadas_lista|revisoes_lista|sistemas_lista/.test(k) ? Promise.resolve({ data:null, error:{ code:'500', message:'rede' } }) : de(k, a); });
  await ir('#/admin'); ok(/Não foi possível carregar/.test(await t('#adp-parado')) && /Não foi possível carregar/.test(await t('#adp-resolve')), 'diz que não leu, em vez de mostrar zero', (await t('#adp')).slice(0, 400));
  ok(/na equipe hoje/.test(await t('#adp-gente')), 'e o que dá para ler continua na tela');
});

await parte('Quem vê o quê', {}, async () => {
  const lista = async () => p.locator('.adm-config a.n-item b').allInnerTexts();
  await ir('#/admin/config'); const adm = await lista();
  ok(['Quadro de avisos', 'Links úteis', 'E-mails', 'Ouvidoria', 'Site institucional', 'Termo de sigilo', 'Google Agenda da equipe', 'Importar planilha', 'Painel do LABBIO', 'Contas', 'Sistemas', 'Grupos', 'Trilha de início', 'Fluxos de aprovação', 'Registro'].every(x => adm.includes(x)), 'Configurações reúne cada ajuste, também os que moram em outro espaço', adm);
  /* 3.1.0: o recadastro virou ferramenta de acompanhamento */
  ok(!adm.includes('Recadastro') && await p.evaluate(() => acoesDaCasca().some(a => a.titulo === 'Ferramentas de acompanhamento' && /recadastro/.test(a.sub))), 'e o recadastro fica nas Ferramentas de acompanhamento', adm);
  const ruins = []; for (const [x, href] of await p.evaluate(() => [...document.querySelectorAll('.adm-config a.n-item')].map(a => [a.querySelector('b').textContent, a.getAttribute('href')]))){ await ir(href); if (await n('#main h1') !== 1 || /Sem permissão|não existe/i.test(await t()) || !await cabe()) ruins.push([x, href, await t('#main h1')]); }
  ok(!ruins.length, 'e cada linha abre uma tela', ruins);
  await p.evaluate(() => window.__demo.entrarComo(21)); await ir('#/admin/config'); const dp = await lista(); ok(dp.includes('Ouvidoria') && !dp.includes('Painel do LABBIO'), 'o Depto. de Pessoal não vê o Painel do LABBIO', dp);
  await p.evaluate(() => window.__demo.entrarComo(11)); await p.waitForTimeout(350); await p.evaluate(() => { state.perfil.papeis = ['lideranca', 'leitura']; }); await ir('#/admin'); ok(await n('#adp-parado') === 1 && !/sem ficha/.test(await t('#adp-acessos')), 'a liderança tem o Painel, sem a parte de contas', [await p.evaluate(() => [state.perfil, location.hash]), (await t()).slice(0, 200)]);
  await ir('#/admin/config'); ok(JSON.stringify(await lista()) === JSON.stringify(['Quadro de avisos', 'Links úteis', 'E-mails', 'Site institucional']), 'e só os quatro ajustes dela', await lista());
  await ir('#/admin/ouvidoria'); ok(await t('#main h1') === 'Configurações', 'um endereço que não é dela volta para Configurações');
  await p.evaluate(() => { state.perfil.papeis = ['selecao', 'leitura']; }); await ir('#/admin'); ok(await t('#main h1') === 'Configurações' && !await n('#adp') && JSON.stringify(await lista()) === '["E-mails"]', 'o Comitê de Seleção não vê o Painel', await lista());
});

await parte('Relatórios', {}, async () => {
  await ir('#/admin/relatorios'); ok(await n('#sec-relatorios .n-item') === 7 && await n('#sec-relatorios h2') === 3, 'os sete, em três grupos: imprimir, enviar e planilha');
  await p.locator('#sec-relatorios button.n-item').first().focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(400); ok(await p.evaluate(() => !!document.querySelector('#modal.open, dialog[open]')), 'o teclado abre a janela do relatório');
});

const AVISOS = [{ id:'g1', titulo:'Bem-vindos ao *novo* portal', corpo:'Tudo no mesmo lugar.', layout:'hero', familia:null, ordem:1, publicado:true }, { id:'g2', titulo:'Defesa da Ana', corpo:'Auditório.', layout:'evento', data_evento:'2030-03-10', ordem:2, publicado:true }, { id:'g3', titulo:'Rascunho', corpo:'', layout:'padrao', ordem:3, publicado:false }];
const poeAvisos = () => p.evaluate(a => { window.__agenda.portal_avisos.splice(0, 99, ...a); }, AVISOS);
await parte('Quadro de avisos', { largura:1440 }, async () => {
  await poeAvisos(); await ir('#/'); await p.evaluate(() => carregarBoard()); await p.waitForSelector('#board .slide.on');
  const ini = await p.evaluate(() => ({ html:document.querySelector('#board .slide .sl-base').outerHTML, larg:Math.round(document.querySelector('#board').getBoundingClientRect().width) }));
  await ir('#/admin/avisos'); const ver = await p.evaluate(() => ({ html:document.querySelector('#a-preview .sl-base').outerHTML, larg:Math.round(document.querySelector('#a-preview .board').getBoundingClientRect().width) }));
  const limpa = x => x.replace(/ (style|class|data-[\w-]+|semente|id)="[^"]*"/g, '').replace(/<canvas[^>]*><\/canvas>/g, ''); ok(limpa(ver.html) === limpa(ini.html), 'a prévia é o mesmo aviso do Início', [ver.html.slice(0, 200), ini.html.slice(0, 200)]);
  ok(Math.abs(ver.larg - ini.larg) <= 2, 'na mesma largura', [ver.larg, ini.larg]);
  await p.waitForTimeout(400); const mini = await p.evaluate(() => [...document.querySelectorAll('#av-form .lay')].map(b => ({ k:b.dataset.lay, pinta:!!b.querySelector('n-pintura'), texto:/novo|mesmo lugar/.test(b.querySelector('.lay-tela').textContent), oculto:b.querySelector('.lay-arte').getAttribute('aria-hidden') === 'true', cabe:b.querySelector('.lay-tela').getBoundingClientRect().width <= b.getBoundingClientRect().width + 1 })));
  ok(mini.length === 12 && mini.filter(m => m.pinta).length >= 11 && mini.every(m => m.texto && m.oculto && m.cabe), 'os doze modelos aparecem pintados, com o texto do aviso', mini);
  await p.fill('#a-titulo', 'Outro *título*'); await p.waitForTimeout(400); ok(/Outro título/.test(await t('#a-preview')) && /Outro título/.test(await t('#av-form .lay[data-lay="urgente"] .lay-tela')), 'escrever muda a prévia e os modelos na hora');
  await clica('#av-lista .n-item', 'Defesa da Ana'); await p.waitForTimeout(200); ok(/Descartar as alterações/.test(await t(J)), 'trocar de aviso com mudança não salva pergunta antes'); await clica(`${J} .btn`, 'Cancelar'); await p.waitForTimeout(250); ok(await p.inputValue('#a-titulo') === 'Outro *título*', 'e cancelar guarda o que foi escrito');
  await p.fill('#a-dini', '2030-05-10'); await p.fill('#a-dfim', '2030-05-01'); await clica('#a-salvar'); await p.waitForTimeout(200); ok(/Informe um fim depois do início/.test(await t('#a-dfim-er')) && !(await escritas('portal_avisos')).length, 'fim antes do início: o erro fica no campo e nada é gravado');
  await p.fill('#a-dfim', '2030-05-20'); await clica('#a-salvar'); await p.waitForTimeout(500); const w = (await escritas('portal_avisos')).at(-1); ok(w?.op === 'update' && w.dados.titulo === 'Outro *título*' && w.dados.data_fim === '2030-05-20', 'salvar grava', w); ok(/Entra em 10 mai/.test(await aviso()), 'e o aviso diz quando ele entra', await aviso());
  await p.evaluate(() => avTela('celular')); await p.waitForTimeout(900); const cel = await p.evaluate(() => { const q = document.querySelector('#a-preview iframe'), d = q.contentDocument, s = d.querySelector('.sl-base'); return { larg:q.getBoundingClientRect().width, slide:Math.round(s.getBoundingClientRect().width), alt:q.getBoundingClientRect().height, conteudo:Math.ceil(d.querySelector('#sec-board').getBoundingClientRect().height), fundo:d.defaultView.getComputedStyle(s).backgroundColor }; });
  ok(cel.larg === 390 && cel.slide === 370 && Math.abs(cel.alt - cel.conteudo) <= 1 && cel.fundo !== 'rgba(0, 0, 0, 0)', 'a prévia do celular tem 390 px, com a margem da página, a altura do aviso e o CSS do portal', cel);
  await clica('.av-lista .btn', 'Novo aviso'); await p.waitForTimeout(200); await clica(`${J} .btn.solid`); ok(/Informe o título/.test(await t(J)), 'aviso novo sem título: o erro diz o que falta'); await p.fill('#av-novo-t', 'Aviso novo'); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  const i = (await escritas('portal_avisos')).at(-1); ok(i?.op === 'insert' && i.dados.publicado === false && i.dados.titulo === 'Aviso novo', 'nasce oculto', i);
  await p.evaluate(() => { excluirAviso(adminP.sel); }); await p.waitForTimeout(200); ok(/sai do Início de todos/.test(await t(J)), 'excluir explica o que acontece'); await clica(`${J} .btn`, 'Excluir'); await p.waitForTimeout(400); ok((await escritas('portal_avisos')).at(-1)?.op === 'delete', 'e exclui');
});
await parte('Quadro de avisos no teclado', {}, async () => {
  await poeAvisos(); await ir('#/admin/avisos'); await p.focus('#av-form .lay[data-lay="padrao"]'); await p.keyboard.press('Tab'); await p.keyboard.press('Space'); await p.waitForTimeout(150);
  ok(await p.inputValue('#a-layout') === 'destaque' && await p.getAttribute('#av-form .lay[data-lay="destaque"]', 'aria-pressed') === 'true' && await n('#av-form .lay[aria-pressed="true"]') === 1, 'Tab e espaço escolhem o modelo');
  ok(await p.evaluate(() => { const f = getComputedStyle(document.activeElement); return f.outlineStyle !== 'none' && parseFloat(f.outlineWidth) >= 2; }), 'e o foco aparece');
});

await parte('Links', {}, async () => {
  await ir('#/admin/links'); const L = '#n-tab-adm-links tbody tr'; ok(await n(L) === 4, 'a lista traz os quatro links'); const u = await n('#main .btn.solid'); ok(u === 1, 'um botão principal só', u);
  await clica('#sec-links .btn', 'Novo link'); await p.fill('#lk-tit', 'Truque'); await p.fill('#lk-url', 'javascript:alert(1)'); await clica('#modal.open button, dialog[open] button', 'Salvar'); await p.waitForTimeout(200); ok(/https:\/\/ ou #\//.test(await t('#lk-erro')) && !(await escritas('portal_links')).length, 'endereço que não é http nem do portal não passa');
  await p.fill('#lk-url', '#/agenda'); await clica('#modal.open button, dialog[open] button', 'Salvar'); await p.waitForTimeout(400); const w = (await escritas('portal_links')).at(-1); ok(w?.op === 'insert' && w.dados.url === '#/agenda' && w.dados.ordem > 0 && w.dados.ativo === true, 'com o endereço certo, grava no fim da lista', w);
  await p.locator(L).nth(1).locator('button').last().click(); await p.waitForTimeout(200); await clica('.n-menu [role^=menuitem]', 'Subir'); await p.waitForTimeout(400); ok((await escritas('portal_links')).filter(e => e.op === 'update' && e.dados.ordem).length >= 1, 'o menu da linha muda a ordem');
});

await parte('Ouvidoria', {}, async () => {
  await p.evaluate(() => { (window.__agenda.portal_ouvidoria ||= []).push({ id:'o1', categoria:'sugestao', mensagem:'Mais uma bancada\n<b>no laboratório</b>', dia:'2026-10-01', tratado:false }); });
  await ir('#/admin/config'); await p.waitForTimeout(300); ok(/1/.test(await t('.adm-config a[href="#/admin/ouvidoria"] .n-n')), 'Configurações conta o que há para ler');
  await ir('#/admin/ouvidoria'); ok(/<b>no laboratório<\/b>/.test(await t('.adm-msg')) && !await n('.adm-msg b b'), 'a mensagem aparece como foi escrita, sem virar HTML');
  await clica('.adm-msg .btn', 'Marcar como tratada'); await p.waitForTimeout(400); const w = (await escritas('portal_ouvidoria')).at(-1); ok(w?.dados.tratado === true && /Desfazer/.test(await aviso()), 'marcar grava e dá para desfazer', w);
});

await parte('Solicitações', {}, async () => {
  await ir('#/admin/solicitacoes'); await p.waitForTimeout(300); ok(await h() === '#/pedidos/atendimento', 'com a 3.0 no banco, o endereço antigo leva ao Atendimento', await h());
  await ir('#/admin/auditoria'); ok(await h() === '#/acessos/registro' && await t('#main h1') === 'Registro', 'e a Auditoria, ao Registro'); await ir('#/admin/contas'); ok(await h() === '#/acessos/contas', 'e Contas, a Acessos');
});
await parte('Solicitações antes da 3.0', { antes:() => { window.__teste = { sem3:true }; } }, async () => {
  await p.evaluate(() => { const de = sb.from.bind(sb), l = [{ id:'s1', protocolo:'SOL26-0100', registro:14, tipo:'outro', titulo:'Crachá novo', status:'aberta', dados:{ descricao:'O meu quebrou.' }, criado_em:new Date().toISOString() }];
    sb.from = k => k !== 'portal_solicitacoes' ? de(k) : { select:() => ({ order:async () => ({ data:l, error:null }), then:f => Promise.resolve({ data:l, error:null }).then(f) }), update:d => ({ eq:async () => { (window.__escritas ||= []).push({ tabela:k, op:'update', dados:d }); Object.assign(l[0], d); return { error:null }; } }) }; });
  await ir('#/admin/solicitacoes'); ok(await h() === '#/admin/solicitacoes' && /Crachá novo/.test(await t('#sec-solicitacoes')), 'o painel antigo continua, enquanto o Atendimento não existe');
  await p.locator('#n-tab-adm-sols tbody tr').first().click(); await p.waitForTimeout(300); ok(/O meu quebrou/.test(await t(J)), 'a linha abre o pedido inteiro'); await p.fill(`${J} textarea`, 'Pronto na portaria.'); await clica(`${J} .btn.solid`, 'Aprovar'); await p.waitForTimeout(400);
  const w = (await escritas('portal_solicitacoes')).at(-1); ok(w?.dados.status === 'aprovada' && w.dados.resposta === 'Pronto na portaria.' && w.dados.respondido_por, 'e decidir grava a situação e a resposta', w);
});

await parte('Importar', {}, async () => {
  await ir('#/admin/importar'); await p.focus('#imp-file'); ok(await p.evaluate(() => { const f = getComputedStyle(document.querySelector('.imp-solta .btn')); return f.outlineStyle !== 'none'; }), 'o teclado chega ao botão da planilha, e o foco aparece');
  /* o leitor de planilha vem da rede: aqui, um falso com as mesmas três funções que a tela usa */
  await p.evaluate(() => { const abas = { INSTITUCIONAL:[{ 'REGISTRO':14, 'NOME':state.membros.find(m => m.registro === 14).nome, 'CARGO':'Bolsista' }, { 'REGISTRO':990, 'NOME':'Pessoa de Teste', 'CARGO':'Voluntária' }] }; window.XLSX = { read:() => ({ SheetNames:Object.keys(abas), Sheets:abas }), utils:{ sheet_to_json:s => s } }; });
  await p.setInputFiles('#imp-file', { name:'nada.xlsx', mimeType:'application/octet-stream', buffer:Buffer.from('x') }); await p.waitForTimeout(500);
  const x = await t('#imp-resumo'); ok(/Conteúdo de nada\.xlsx/.test(x) && /2 pessoas/.test(x) && /1 nova/.test(x), 'antes de gravar, diz o que veio e quem é novo', x); ok(await p.isDisabled('#ck-a') && await p.isChecked('#ck-m') && !(await escritas('membros')).length, 'só marca o que veio, e ainda não gravou');
  await clica('#imp-go'); await p.waitForTimeout(1200); ok(/Importação concluída/.test(await t('#imp-log')) && (await escritas('membros')).length >= 1, 'importar grava e conta o que fez', await t('#imp-log'));
  /* os acessos entram pela função do domínio, com motivo, e a tela conta o que ficou de fora e por quê */
  await ir('#/admin'); await ir('#/admin/importar');
  await p.evaluate(() => { const eu = state.membros.find(m => m.registro === 14).nome, abas = { INSTITUCIONAL:[{ 'REGISTRO':14, 'NOME':eu, 'CARGO':'Bolsista' }], ACESSOS:[{ 'NOME':eu, 'ACESSO AO TIME CANVA':'TRUE', 'ACESSO BIOMÉTRICO AO LABBIO':'TRUE' }] };
    window.XLSX = { read:() => ({ SheetNames:Object.keys(abas), Sheets:abas }), utils:{ sheet_to_json:s => s } };
    window.__imp = null; const de = sb.rpc.bind(sb); sb.rpc = (n, a) => n === 'acessos_importar' ? (window.__imp = a.p, Promise.resolve({ data:{ status:'ok', importados:1, recusados:[{ registro:14, item_id:'x', motivo:'tela_propria' }] }, error:null })) : de(n, a); });
  await p.setInputFiles('#imp-file', { name:'acessos.xlsx', mimeType:'application/octet-stream', buffer:Buffer.from('x') }); await p.waitForTimeout(500);
  ok(await p.isChecked('#ck-a'), 'a planilha com acessos marca os acessos', await t('#imp-resumo'));
  await clica('#imp-go'); await p.waitForTimeout(1200); const imp = await p.evaluate(() => window.__imp), log = await t('#imp-log');
  ok(imp?.motivo === 'Importação da planilha acessos.xlsx' && imp.linhas.length >= 1 && imp.linhas.every(l => l.registro === 14 && l.item_id) && !(await escritas('acessos_concedidos')).length, 'os acessos vão pela função, com o motivo, e nada é gravado direto', imp);
  ok(/1 acesso importado/.test(log) && /1 ficou de fora: biometria do LABBIO tem tela própria/.test(log), 'e a tela diz o que ficou de fora e por quê', log);
});

for (const tema of ['claro', 'escuro']) await parte(`Celular, ${tema}`, { largura:390, altura:844, tema }, async () => {
  await poeAvisos(); const ruins = [];
  for (const r of ['', '/config', '/relatorios', '/avisos', '/links', '/ouvidoria', '/agendas', '/labbio', '/importar', '/emails']){ await ir('#/admin' + r); await p.waitForTimeout(150); const v = await p.evaluate(() => ({ larg:document.documentElement.scrollWidth - innerWidth, h1:document.querySelectorAll('#main h1').length,
      curto:[...document.querySelectorAll('#main :is(.btn,.n-item,.lay,.fam-bt)')].filter(e => { const k = e.getBoundingClientRect(); return k.width && (k.height < 40 || k.right > innerWidth + 1); }).map(e => e.textContent.trim().slice(0, 30)) })); if (v.larg > 1 || v.h1 !== 1 || v.curto.length) ruins.push([r, v]); }
  ok(!ruins.length, 'dez telas sem rolar de lado, com um título e alvos de toque inteiros', ruins);
});

if (!SO){ console.log('\nCSS da área');
  const RAIZ = M + '../', css = ['gestao', 'admin', 'gestao-ferramentas'].map(f => [f, readFileSync(`${RAIZ}css/${f}.css`, 'utf8')]), def = new Set([...['ui/nro-ui.css', ...readdirSync(RAIZ + 'css').map(f => 'css/' + f)].map(f => readFileSync(RAIZ + f, 'utf8')).join('\n').matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
  const sem = css.flatMap(([f, s]) => [...s.matchAll(/var\((--[\w-]+)(,)?/g)].filter(m => !m[2] && !def.has(m[1])).map(m => `${f}: ${m[1]}`)), velhos = css.flatMap(([f, s]) => [...s.matchAll(/var\((--(?:paper|panel|card|ink|muted|dim|line2?|syn[\w-]*|bad[\w-]*|warn[\w-]*|tom|r|r-sm|fd|fm))\b\)/g)].map(m => `${f}: ${m[1]}`));
  ok(!sem.length, 'nenhum token usado sem definição', sem); ok(!velhos.length, 'e nenhum token antigo', velhos); }
ok(!erros.length, 'sem erro de página', erros);
await b.close(); console.log(falhas ? `\n${falhas} de ${feitas} falharam.` : `\nTudo certo: ${feitas} conferências.`); process.exitCode = falhas ? 1 : 0;
