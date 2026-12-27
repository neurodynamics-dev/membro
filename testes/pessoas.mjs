/* As telas de Pessoas (3.0.0) no navegador, com o portal de verdade e o banco
   falso de testes/stub-acessos.js: o diretório, a ficha por papel, conceder e
   retirar acesso com motivo, o organograma, os grupos, as entradas e saídas e
   a presença. Cada ato é feito com cliques, por quem pode, e conferido na tela
   e no banco. Os cálculos dos grupos têm o teste deles (grupos-arvore.mjs), e
   a folha de check-in também (presenca.mjs).
   Uso: node testes/pessoas.mjs [parte]   (portal em localhost:8765) */
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'; import { readFileSync } from 'node:fs';
const M = new URL('.', import.meta.url).pathname, PORTAL = process.env.PORTAL || 'http://localhost:8765', SO = process.argv[2];
const b = await chromium.launch(); let feitas = 0, falhas = 0, p;
const ok = (cond, texto, extra) => { feitas++; if (!cond) falhas++; console.log(cond ? '  ok   ' : 'FALHOU ', texto, cond || extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); };
const LER = f => readFileSync(M + f, 'utf8'), erros = [];
async function abrir({ largura = 1440, altura = 900, quem = 4, tema, teste } = {}){
  const ctx = await b.newContext({ viewport:{ width:largura, height:altura }, reducedMotion:'reduce', hasTouch:largura < 700, acceptDownloads:true }); p = await ctx.newPage();
  p.on('pageerror', e => erros.push(e.message));
  await p.route('**/supabase-js@2/**', r => r.fulfill({ contentType:'text/javascript', body:LER('stub-supabase.js') + '\n' + LER('stub-acessos.js') }));
  await p.route(/^https?:\/\/(?!localhost)/, r => r.request().url().includes('supabase-js') ? r.fallback() : r.abort());
  if (tema) await p.addInitScript(t => localStorage.setItem('nd.tema', t), tema);
  if (teste) await p.addInitScript(t => { window.__teste = { ...(window.__teste || {}), ...t }; }, teste);
  await p.goto(PORTAL + '/index.html'); await p.waitForFunction(() => window.__dominio && typeof state !== 'undefined' && state.perfil, null, { timeout:15000 }); await como(quem); return ctx;
}
const como = async r => { await p.evaluate(x => window.__demo.entrarComo(x), r); await p.waitForTimeout(350); };
const pronta = () => p.waitForFunction(() => document.querySelector('#main h1') && !document.querySelector('#main .n-esq, #main .n-esqueleto, #main [aria-busy=true]'), null, { timeout:8000 }).catch(() => {}).then(() => p.waitForTimeout(220));
const ir = async h => { await p.evaluate(x => { if (location.hash === x) return render(route()); location.hash = x; }, h); await p.waitForTimeout(120); await pronta(); };
const t = async (sel = '#main') => ((await p.locator(sel).first().textContent({ timeout:3000 }).catch(() => '')) || '').replace(/\s+/g, ' ').trim();
const n = sel => p.locator(sel).count(), J = 'dialog[open]:last-of-type', ENVIA = `${J} .n-acoes .btn:last-child`;
const clica = (sel, x) => p.locator(sel, x ? { hasText:x } : {}).first().click({ timeout:4000 });
const rpc = (nome, args) => p.evaluate(async ([k, a]) => { const r = await sb.rpc(k, a); return r.error ? { erro:r.error.code } : r.data; }, [nome, args]);
const ultima = nome => p.evaluate(k => (window.__rpcs || []).filter(x => x.nome === k).at(-1)?.p ?? null, nome);
const escritas = tab => p.evaluate(k => (window.__escritas || []).filter(x => x.tabela === k), tab);
const fim = async () => { await p.waitForTimeout(250); await pronta(); };
const menu = async (bt, item) => { await p.locator(bt).first().click(); await p.waitForTimeout(150); await clica('.n-menu [role^=menuitem]', item); await p.waitForTimeout(250); };
const itensMenu = async bt => { await p.locator(bt).first().click(); await p.waitForTimeout(150); const l = await p.locator('.n-menu [role^=menuitem]').allTextContents(); await p.keyboard.press('Escape'); return l.map(x => x.trim()); };
const linha = (tab, x) => p.locator(`#n-tab-${tab} tbody tr`, { hasText:x }).first();
const aviso = () => p.evaluate(() => [...document.querySelectorAll('.toast, .n-aviso, #toast, [role=status]')].map(x => x.textContent.trim()).join(' | '));
const h = () => p.evaluate(() => location.hash);
const partesDaFicha = () => p.locator('nav[aria-label="Ficha"] a').allTextContents().then(l => l.map(x => x.replace(/\s*\d+$/, '').trim()));
const parte = async (nome, o, f) => { if (SO && !nome.toLowerCase().includes(SO.toLowerCase())) return; console.log('\n' + nome); const ctx = await abrir(o); try { await f(); } catch(e){ ok(false, `${nome}: parou no meio`, e.message); } await ctx.close(); };

await parte('Diretório', { quem:4 }, async () => {
  await ir('#/pessoas'); const L = '#n-tab-pessoas tbody tr', eq = await p.evaluate(() => pesEquipe().length);
  ok(await n(L) === eq && eq > 15, 'a lista traz a equipe toda', [await n(L), eq]);
  ok(await p.locator(L, { hasText:'Diego Prado' }).count() === 0, 'e deixa de fora quem saiu');
  ok(/No LABBIO agora/.test(await t('#pes-topo')) && await n('#pes-topo .pes-rosto') >= 1, 'no alto, quem está no LABBIO', await t('#pes-topo'));
  await p.fill('#n-tab-pessoas [data-n-busca]', 'gabi'); await p.waitForTimeout(300); ok(await n(L) === 1 && /Gabi Rocha/.test(await t(L)), 'a busca acha pelo nome');
  await p.fill('#n-tab-pessoas [data-n-busca]', ''); await p.waitForTimeout(250);
  await p.selectOption('#n-tab-pessoas [data-n-filtro="departamento"]', 'Comunicação'); await p.waitForTimeout(200);
  const com = await n(L); ok(com === await p.evaluate(() => pesEquipe().filter(m => m.departamento === 'Comunicação').length), 'o filtro de departamento', com);
  await p.selectOption('#n-tab-pessoas [data-n-filtro="grupo"]', 'NRO_TRAINEE'); await p.waitForTimeout(200); ok(await n(L) === 1 && /Teresa/.test(await t(L)), 'com o de grupo, os dois valem juntos', await t('#n-tab-pessoas tbody'));
  await p.selectOption('#n-tab-pessoas [data-n-filtro="departamento"]', ''); await p.selectOption('#n-tab-pessoas [data-n-filtro="grupo"]', ''); await p.waitForTimeout(200);
  await clica('.n-recorte[aria-label="Exibição"] button', 'Grade'); await p.waitForTimeout(250);
  ok(await n('#n-tab-pessoas .pes-cartoes > *, .pes-cartao') === eq, 'em grade, a mesma gente', await n('.pes-cartao'));
  await clica('.n-recorte[aria-label="Exibição"] button', 'Lista'); await p.waitForTimeout(200);
  /* espiar sem perder a lista */
  await p.evaluate(() => window.scrollTo({ top:500, behavior:'instant' })); const y = await p.evaluate(() => scrollY);
  await linha('pessoas', 'Fábio Lins').locator('.n-cobre').click(); await p.waitForTimeout(500);
  ok(await n('dialog[open]') === 1 && /Fábio Lins/.test(await t(J)) && await h() === '#/pessoas', 'clicar abre a pessoa ao lado, sem sair da lista', await h());
  await clica(`${J} a`, 'ficha'); await fim(); ok(/^#\/pessoas\/12/.test(await h()), 'dali se abre a ficha inteira', await h());
  await p.goBack(); await fim(); ok(await h() === '#/pessoas' && Math.abs(await p.evaluate(() => scrollY) - y) < 60, 'e voltar deixa a lista onde estava', [y, await p.evaluate(() => scrollY)]);
  await ir('#/pessoas?quem=fora'); ok(await p.locator(L, { hasText:'Diego Prado' }).count() === 1 && await p.locator(L, { hasText:'Clara Azevedo' }).count() === 1, 'quem cuida vê também quem saiu');
});

await parte('Diretório, membro', { quem:12 }, async () => {
  await ir('#/pessoas'); ok(await n('#n-tab-pessoas tbody tr') > 15, 'todo mundo acha qualquer pessoa da equipe');
  ok(!await n('button:has-text("Nova pessoa")') && !await n('button:has-text("Baixar planilha")') && !await n('#n-tab-pessoas .n-cod'), 'sem cadastrar, baixar planilha ou ver o registro');
  await ir('#/pessoas?quem=fora'); ok(!await p.locator('#n-tab-pessoas tbody tr', { hasText:'Diego Prado' }).count(), 'e sem ver quem saiu');
});

await parte('Ficha por papel', { quem:21 }, async () => {
  await ir('#/pessoas/12'); const dp = await partesDaFicha();
  ok(['Dados', 'Dados pessoais', 'Acessos', 'Treinamentos', 'Avaliações', 'Ocorrências'].every(x => dp.some(y => y === x)), 'o Depto. de Pessoal vê todas as partes', dp);
  ok(await n('#main button:has-text("Editar dados")') === 1, 'e edita');
  for (const r of ['dados', 'pessoais', 'acessos', 'trabalho', 'treinamentos', 'avaliacoes', 'ocorrencias', 'historico']){ await ir('#/pessoas/12/' + r); ok(await h() === '#/pessoas/12/' + r && (await t('#ficha-body')).length > 15 && !await n('#ficha-body .n-nota.erro'), `a parte ${r} abre pelo endereço`, await t('#ficha-body')); }
  await como(11); await ir('#/pessoas/12'); const ge = await partesDaFicha();
  ok(!ge.includes('Ocorrências') && !await n('#main button:has-text("Editar dados")'), 'o gestor abre a ficha de quem lidera, sem ocorrências e sem editar', ge);
  await como(12); await ir('#/pessoas/12'); const eu = await partesDaFicha();
  ok(/Fábio Lins/.test(await t('#main')) && !eu.includes('Ocorrências'), 'cada um abre a própria ficha', eu);
  await ir('#/pessoas/13'); ok(!(await partesDaFicha()).some(x => /pessoais|Ocorr|Avalia/.test(x)) && !/CPF|Endereço/.test(await t('#main')), 'e, da ficha dos outros, nada pessoal', [await h(), await partesDaFicha()]);
  await ir('#/pessoas/12/ocorrencias'); ok(!/Registrar ocorrência/.test(await t('#main')), 'pedir as ocorrências pelo endereço não mostra nada a mais');
});

await parte('Acessos na ficha', { quem:4 }, async () => {
  await ir('#/pessoas/12/acessos'); const antes = await n('#n-tab-fic-acessos tbody tr'), tem = (await rpc('acessos_da_pessoa', { p_registro:12 })).acessos.map(a => a.item.id);
  await clica('#main button', 'Conceder acesso'); await p.waitForTimeout(500); await clica(ENVIA); ok(await n(`${J} [aria-invalid=true]`) === 1, 'sem escolher o sistema, o erro fica no campo');
  const livre = (await rpc('sistemas_lista')).sistemas.find(i => !tem.includes(i.id) && i.sensibilidade !== 'critico' && i.ativo !== false);
  await p.selectOption('#fic-it', String(livre.id)); await clica(ENVIA); await p.waitForTimeout(200);
  ok(await p.locator('#fic-mot').getAttribute('aria-invalid') === 'true' && !await ultima('acesso_conceder'), 'sem motivo, não concede');
  await p.fill('#fic-mot', 'Vai cuidar da coleta de janeiro.'); await clica(ENVIA); await fim();
  const u = (await ultima('acesso_conceder')); ok(u?.registro === 12 && u?.item_id === livre.id && /janeiro/.test(u?.motivo), 'concede pela função do domínio, com o motivo', u);
  ok(await linha('fic-acessos', livre.nome).count() === 1 && await n('#n-tab-fic-acessos tbody tr') === antes + 1, 'e o acesso aparece na ficha', livre.nome);
  await linha('fic-acessos', livre.nome).locator('[data-n-acoes]').click(); await p.waitForTimeout(150); await clica('.n-menu [role^=menuitem]', 'Revogar'); await p.waitForTimeout(250);
  await clica(ENVIA); ok(await p.locator('#fic-mot').getAttribute('aria-invalid') === 'true', 'revogar também pede o motivo');
  await p.fill('#fic-mot', 'A coleta terminou.'); await clica(ENVIA); await fim(); ok(/coleta terminou/.test((await ultima('acesso_revogar'))?.motivo || ''), 'e revoga pela função do domínio');
  ok(!(await escritas('acessos_concedidos')).length, 'nada é escrito direto na tabela de acessos');
  await ir('#/pessoas/34/acessos'); ok(!await n('#main button:has-text("Conceder acesso")'), 'a quem saiu não se concede acesso');
});

await parte('Editar a ficha', { quem:21 }, async () => {
  await ir('#/pessoas/12'); await clica('#main button', 'Editar dados'); await p.waitForSelector('.pills-ed');
  ok(await h() === '#/pessoas/12/dados', 'editar abre a parte de dados', await h());
  await p.fill('#pe-in', 'Firmware'); await p.press('#pe-in', 'Enter'); await p.waitForTimeout(500);
  ok(/Firmware/.test(await t('#grp-efeito')), 'pôr num grupo mostra antes o que a pessoa ganha', await t('#grp-efeito'));
  await p.locator('.pill-ed button').first().click(); await p.waitForTimeout(400); ok(/perde|Deixa/i.test(await t('#grp-efeito')), 'e tirar mostra o que ela perde', await t('#grp-efeito'));
  await clica('.n-decisao .btn', 'Cancelar'); await p.waitForTimeout(200); ok(!(await escritas('membros')).length && !await n('.pills-ed'), 'cancelar não grava nada');
  await clica('#main button', 'Editar dados'); await p.fill('#f-cargo', 'Pesquisador sênior'); await clica('.n-decisao .btn:last-child'); await fim();
  ok((await escritas('membros')).some(x => x.dados?.cargo === 'Pesquisador sênior'), 'salvar grava o cargo', await escritas('membros')); /* o banco falso anota a escrita e não a aplica: aqui basta a ficha sair da edição */ ok(!await n('.pills-ed') && !await n('#main .n-decisao'), 'e a ficha volta a ser lida');
});

await parte('Organograma', { quem:12 }, async () => {
  await ir('#/equipe'); ok(await h() === '#/pessoas/organograma', 'o endereço antigo leva ao novo', await h());
  ok(await n('#org-arv .org-p') > 3 && /Fábio Lins/.test(await t('.org-foco')), 'abre na própria pessoa, com a árvore ao lado', await t('.org-foco'));
  ok(await n('.org-foco .fic-foto .fic-camera') === 1, 'com a câmera no próprio cartão');
  await p.evaluate(() => focarOrg(11)); await p.waitForTimeout(250); ok(await h() === '#/pessoas/organograma/11' && /Bruno Tavares/.test(await t('.org-foco')) && !await n('.org-foco .fic-foto .fic-camera'), 'escolher outra pessoa troca o endereço, sem câmera', await h());
  ok(await p.evaluate(() => [...document.querySelectorAll('.org-gente a, .org-gente button')].length) >= 3, 'e mostra quem ela lidera');
  await p.fill('#org-q', 'nina'); await p.waitForTimeout(250); ok(/Nina Fontes/.test(await t('#org-arv')) && !/Marina/.test(await t('#org-arv')), 'a busca filtra a árvore');
  await p.press('#org-q', 'ArrowDown'); ok(await p.evaluate(() => !!document.activeElement.closest('#org-arv')), 'a seta desce da busca para a árvore');
  await p.keyboard.press('End'); await p.keyboard.press('ArrowUp'); ok(await p.evaluate(() => !!document.activeElement.closest('#org-arv')), 'e as setas andam por ela');
});

await parte('Entradas e saídas', { quem:4 }, async () => {
  await ir('#/pessoas/entrada'); const L = '#n-tab-jornadas tbody tr';
  ok(await n(L) === 3 && /Rafael Moura/.test(await t('#n-tab-jornadas')) && /Nina Fontes/.test(await t('#n-tab-jornadas')) && /Tomás Arantes/.test(await t('#n-tab-jornadas')), 'as três que estão andando', await t('#n-tab-jornadas'));
  ok((await p.locator(L).allTextContents()).every(x => /vence|venceu|hoje|amanhã|sem responsável/i.test(x)), 'cada uma diz o passo de agora, com quem está e o prazo');
  await linha('jornadas', 'Rafael').locator('.n-cobre').click(); await fim();
  ok(await h() === '#/pessoas/entrada/jo-1' && /^Entrada de Rafael Moura$/.test(await t('#main h1')), 'a jornada abre pelo endereço');
  const j = (await rpc('jornada_ver', { p_id:'jo-1' })).jornada; ok(await n('.jor-passo') === j.passos.length && await n('.jor-passo.feito') === j.passos.filter(x => x.feito).length, 'todos os passos, com os feitos marcados');
  ok(await n('.jor-passo[aria-current="step"]') === 1 && await n('n-pintura') <= 1, 'um passo é o de agora, e a tela tem uma pintura só');
  const falta = j.passos.find(x => !x.feito && x.posso && x.chave !== 'conta'); await p.locator('.jor-passo', { hasText:falta.nome }).locator('button', { hasText:'Concluir' }).first().click(); await fim();
  let u = (await ultima('jornada_passo')); ok(u?.id === 'jo-1' && u?.passo === falta.chave && u?.feito === true, 'concluir um passo grava no banco', u); ok(await n('.jor-passo.feito') === j.passos.filter(x => x.feito).length + 1, 'e a tela acompanha');
  await p.locator('.jor-passo.feito', { hasText:falta.nome }).locator('button', { hasText:'Reabrir' }).click(); await fim(); u = (await ultima('jornada_passo')); ok(u?.feito === false && await n('.jor-passo.feito') === j.passos.filter(x => x.feito).length, 'e dá para reabrir');
  await p.locator('.jor-passo', { hasText:falta.nome }).locator('button[aria-label*="observação"]').click(); await p.waitForTimeout(200); await p.fill(`${J} #n-perg`, 'Conversa feita na bancada 2.'); await clica(`${J} .btn`, 'Concluir'); await fim();
  ok((await ultima('jornada_passo'))?.nota === 'Conversa feita na bancada 2.' && /bancada 2/.test(await t('.jor-fases')), 'concluir com observação guarda o que foi dito');
  /* a saída não termina com algo no nome da pessoa */
  await ir('#/pessoas/entrada/jo-2'); ok(/Marcada para/.test(await t('.jor-topo')) && /Acessos válidos até lá/.test(await t('.jor-topo')), 'a saída marcada diz até quando os acessos valem', await t('.jor-topo'));
  ok((await p.locator('.jor-fases h2').allTextContents()).map(x => x.trim()).join() === 'Transferência,Acessos,Bens,Fechar',  'com as fases: transferência, acessos, bens e fechar');
  /* abrir uma saída */
  await ir('#/pessoas/entrada/nova?tipo=saida&para=11'); await p.waitForTimeout(500);
  ok(await h() === '#/pessoas/entrada' && await p.inputValue('#jo-p') === '11', 'o link da ficha abre o formulário preenchido');
  ok(/lidera/.test(await t('#jo-antes')) && /A saída só termina com tudo transferido/.test(await t('#jo-antes')), 'antes de confirmar, diz o que está no nome da pessoa', await t('#jo-antes'));
  await p.selectOption('#jo-p', '33'); await p.selectOption('#jo-f', 'Egresso'); await clica(ENVIA); await fim();
  u = (await ultima('jornada_abrir')); ok(u?.tipo === 'saida' && u?.registro === 33 && u?.quando === 'fim_do_dia' && u?.status_final === 'Egresso', 'a saída abre para o fim do dia, com a situação final', u);
  ok(/^#\/pessoas\/entrada\/jo-/.test(await h()) && /Saída de Renata Prates/.test(await t('#main h1')), 'e leva à lista de passos', await h());
  await menu('#main button[aria-label="Mais ações"]', 'Cancelar saída'); ok(/continua na equipe/.test(await t(J)), 'cancelar explica o que fica'); await clica(`${J} .btn`, 'Cancelar saída'); await fim(); ok(/Cancelada/.test(await t('.jor-topo')) && !await n('.jor-passo button'), 'e a jornada para', await t('.jor-topo'));
  await ir('#/pessoas/entrada/nova?tipo=entrada&para=32'); await p.waitForTimeout(400); await clica(ENVIA); await fim(); ok(await h() === '#/pessoas/entrada/jo-1' && /Já existe/.test(await aviso()), 'abrir de novo a mesma chegada leva à que existe', await h());
  await ir('#/pessoas/entrada/jo-999'); ok(/Jornada não encontrada/.test(await t()) && await n('#main .n-vazio a') === 1, 'um endereço que não existe diz para onde ir');
});

await parte('Jornada para quem não cuida', { quem:32 }, async () => {
  await ir('#/pessoas/entrada'); ok(await n('#n-tab-jornadas tbody tr') === 1 && !await n('#main .n-cab button'), 'quem entra vê só a própria entrada, sem registrar outras', await t('#n-tab-jornadas'));
  await ir('#/pessoas/entrada/jo-1'); ok(/^Entrada de Rafael/.test(await t('#main h1')) && !await n('button[aria-label="Mais ações"]'), 'e acompanha os passos, sem cancelar');
  await como(27); await ir('#/pessoas/entrada/jo-2'); ok(/Jornada não encontrada/.test(await t()) && !await n('#main .jor-passo') && !/Nina/.test(await t('#main .n-cab')), 'a própria saída não aparece para quem sai');
});

await parte('Grupos', { quem:21 }, async () => {
  await ir('#/diretorio/grupos/DEP/recursos'); ok(/Depto/.test(await t('#gr-detalhe h2')) && await n('#gr-da li') >= 1, 'o grupo mostra o que concede', await t('#gr-detalhe'));
  await ir('#/diretorio/grupos/DEP'); ok(await n('#gr-corpo tbody tr') >= 2, 'e quem está', await t('#gr-detalhe'));
  await clica('#gr-por'); await p.waitForTimeout(250); await p.locator('#gr-cands li', { hasText:'Vitor Nunes' }).locator('input').check(); await p.waitForTimeout(150);
  ok(/Passa a ter/.test(await t('#gr-ganha')), 'antes de incluir, diz o que a pessoa ganha', await t('#gr-ganha')); ok(!(await ultima('grupo_membros_salvar')), 'e nada foi gravado ainda');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await como(12); await ir('#/diretorio/grupos/SIN'); ok(await n('#gr-corpo tbody tr') >= 1 && !await n('#gr-por') && !await n('#gr-detalhe button[aria-label^="Ações do grupo"]') && !await n('#gr-corpo button[data-n-acoes]'), 'quem só está no grupo olha, sem mexer');
});

await parte('Presença', { quem:12 }, async () => {
  await ir('#/pessoas/presenca'); ok(await n('#pres-agora .n') === 1 && !await n('#pres-folhas') && !await n('#pres-local'), 'todo mundo vê quem está no LABBIO; folhas e local são de quem cuida');
  await clica('#pres-meu .n-recorte button', 'Não perturbe'); await fim(); ok((await escritas('status_membro')).some(x => x.dados?.tipo === 'nao_perturbe') || await p.locator('#pres-meu .n-recorte [aria-pressed="true"]').textContent() === 'Não perturbe', 'o aviso do dia grava com um clique');
  await menu('#pres-meu button[aria-haspopup="menu"]', 'Trabalho remoto'); await p.fill('#iv-h1', '14:00'); await p.fill('#iv-h2', '13:00'); await clica(ENVIA); ok(/depois do início/.test(await t(J)), 'o fim antes do início fica no campo'); await p.fill('#iv-h2', '16:00'); await p.fill('#iv-obs', 'Revisando o artigo'); await clica(ENVIA); await fim();
  const u = (await ultima('agenda_ausencia_salvar')); ok(u?.tipo === 'remoto' && u?.observacao === 'Revisando o artigo' && u?.dia_inteiro === false, 'o intervalo grava', u);
});

await parte('Sem a 3.0.0 no banco', { quem:4, teste:{ sem3:true } }, async () => {
  for (const [r, x] of [['', /\d+ pessoas na equipe/], ['/12', /Fábio Lins/], ['/12/acessos', /Concessão e revogação indisponíveis até a atualização do banco/], ['/grupos', /Grupos/], ['/organograma', /Organograma/], ['/entrada', /Indisponível até a atualização do banco/], ['/presenca', /Presença/]]){ await ir('#/pessoas' + r); ok(x.test(await t()), `#/pessoas${r} abre, e diz o que falta`, (await t()).slice(0, 200)); }
});

const ROTAS = ['', '/12', '/12/dados', '/12/pessoais', '/12/acessos', '/12/trabalho', '/12/treinamentos', '/12/avaliacoes', '/12/ocorrencias', '/12/historico', '/organograma', '/organograma/11', '/grupos', '/grupos/DEP', '/presenca', '/entrada', '/entrada/jo-1', '/entrada/jo-2', '/entrada/trilha'];
for (const [largura, tema] of [[390, 'escuro'], [1440, 'claro']]) await parte(`Medidas em ${largura}, ${tema}`, { quem:4, largura, tema }, async () => {
  const largo = [], menores = [], alvos = [], semNome = [], pinturas = [];
  for (const r of ROTAS){ await ir('#/pessoas' + r);
    const m = await p.evaluate(cel => { const vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', nome = e => (e.getAttribute('aria-label') || e.textContent || e.title || e.placeholder || '').trim() || (e.labels?.[0]?.textContent || '').trim();
      const contr = [...document.querySelectorAll('#main :is(a[href],button,input:not([type=hidden]),select,textarea)')].filter(vis);
      return { sobra:(scrollTo(400, 0), scrollX), pequeno:[...document.querySelectorAll('#main *')].filter(e => !e.closest('.n-retrato, .avx, .sr, svg') && [...e.childNodes].some(k => k.nodeType === 3 && k.textContent.trim()) && vis(e) && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.className + ':' + e.textContent.trim().slice(0, 24)),
        mudo:contr.filter(e => !nome(e)).map(e => e.outerHTML.slice(0, 90)), pintura:document.querySelectorAll('#main n-pintura').length,
        alvo:!cel ? [] : contr.filter(e => e.matches('button, select, .btn') && !e.closest('.sr, thead, .n-recorte')).filter(e => { const a = e.getBoundingClientRect(), d = getComputedStyle(e, '::after'), h = Math.max(a.height, d.position === 'absolute' ? a.height - 2 * (parseFloat(d.top) || 0) : 0); return h < 40; }).map(e => `${e.className}:${nome(e).slice(0, 24)}:${Math.round(e.getBoundingClientRect().height)}`) }; }, largura < 700);
    if (m.sobra) largo.push(r); m.pequeno.length && menores.push([r, m.pequeno.slice(0, 3)]); m.mudo.length && semNome.push([r, m.mudo.slice(0, 2)]); m.alvo.length && alvos.push([r, m.alvo.slice(0, 4)]); m.pintura > 1 && pinturas.push([r, m.pintura]); }
  ok(!largo.length, 'nenhuma tela rola para o lado', largo); ok(!menores.length, 'nenhum texto abaixo de 12 px', menores); ok(!semNome.length, 'todo controle tem nome', semNome); ok(!pinturas.length, 'no máximo uma pintura por tela', pinturas);
  /* fora da conta: o cabeçalho da tabela, que no celular só existe para o leitor de tela, e o recorte, cuja altura é da biblioteca */
  if (largura < 700) ok(!alvos.length, 'os botões têm altura para o dedo', alvos);
});

ok(!erros.length, 'nenhum erro de página', erros);
await b.close(); console.log(falhas ? `\n${falhas} de ${feitas} falharam.` : `\n${feitas} conferências, tudo certo.`); process.exit(falhas ? 1 : 0);
