/* As telas de Acessos no navegador, com o portal de verdade e o banco falso de
   testes/stub-acessos.js: cada ato é feito com cliques, por quem pode, e
   conferido na tela e no banco. O domínio por baixo tem o teste dele, em
   testes/acessos-dominio.mjs; o cofre, em testes/cofre.mjs.
   Uso: node testes/acessos.mjs [parte]   (portal em localhost:8765) */
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'; import { readFileSync } from 'node:fs';
const M = new URL('.', import.meta.url).pathname, PORTAL = process.env.PORTAL || 'http://localhost:8765', SO = process.argv[2];
const b = await chromium.launch(); let feitas = 0, falhas = 0, p;
const ok = (cond, texto, extra) => { feitas++; if (!cond) falhas++; console.log(cond ? '  ok   ' : 'FALHOU ', texto, cond || extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); };
const LER = f => readFileSync(M + f, 'utf8'), erros = [];
async function abrir({ largura = 1280, altura = 900, quem = 4, tema } = {}){
  const ctx = await b.newContext({ viewport:{ width:largura, height:altura }, reducedMotion:'reduce', hasTouch:largura < 700, acceptDownloads:true }); p = await ctx.newPage(); await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin:PORTAL });
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/supabase-js[@-]/, r => r.fulfill({ contentType:'text/javascript', body:LER('stub-supabase.js') + '\n' + LER('stub-acessos.js') }));
  await p.route(/^https?:\/\/(?!localhost)/, r => r.request().url().includes('supabase-js') ? r.fallback() : r.abort());
  if (tema) await p.addInitScript(t => localStorage.setItem('nd.tema', t), tema);
  await p.goto(PORTAL + '/index.html'); await p.waitForFunction(() => window.__dominio && typeof state !== 'undefined' && state.perfil, null, { timeout:15000 }); await como(quem); return ctx;
}
const como = async r => { await p.evaluate(x => window.__demo.entrarComo(x), r); await p.waitForTimeout(350); };
/* vai e espera a tela terminar de ler */
const pronta = () => p.waitForFunction(() => document.querySelector('#main h1') && !document.querySelector('#main .n-esq, #main .n-esqueleto, #main [aria-busy=true]'), null, { timeout:8000 }).catch(() => {}).then(() => p.waitForTimeout(220));
const ir = async h => { await p.evaluate(x => { if (location.hash === x) return render(route()); location.hash = x; }, h); await p.waitForTimeout(120); await pronta(); };
const t = async (sel = '#main') => ((await p.locator(sel).first().textContent({ timeout:3000 }).catch(() => '')) || '').replace(/\s+/g, ' ').trim();
const n = sel => p.locator(sel).count(), J = 'dialog[open]:last-of-type';
const clica = (sel, x) => p.locator(sel, x ? { hasText:x } : {}).first().click({ timeout:4000 });
const rpc = (nome, args) => p.evaluate(async ([k, a]) => { const r = await sb.rpc(k, a); return r.error ? { erro:r.error.code } : r.data; }, [nome, args]);
const fim = async () => { await p.waitForTimeout(250); await pronta(); };
/* o motivo, na pergunta que confirma um ato */
const confirma = async (motivo, botao) => { if (motivo) await p.fill(`${J} #n-perg`, motivo); await clica(`${J} .btn`, botao); await fim(); };
const menu = async (bt, item) => { await p.locator(bt).first().click(); await p.waitForTimeout(120); await clica('.n-menu [role^=menuitem]', item); await p.waitForTimeout(200); };
const linha = (tab, x) => p.locator(`#n-tab-${tab} tbody tr`, { hasText:x }).first();
const aviso = () => p.evaluate(() => [...document.querySelectorAll('.toast, .n-aviso, #toast, [role=status]')].map(x => x.textContent.trim()).join(' | '));
const h = () => p.evaluate(() => location.hash);
const parte = async (nome, o, f) => { if (SO && !nome.toLowerCase().includes(SO.toLowerCase())) return; console.log('\n' + nome); const ctx = await abrir(o); try { await f(); } catch(e){ ok(false, `${nome}: parou no meio`, e.message); } await ctx.close(); };

await parte('Meus acessos', { quem:12 }, async () => {
  await ir('#/acessos'); const meus = (await rpc('acessos_meus')).acessos.filter(a => a.situacao === 'ativo');
  ok(/Meus acessos/.test(await t('#main h1')) && await n('#main table') >= 1, 'a tela abre com a lista do que a pessoa tem');
  ok(meus.length > 0 && (await Promise.all(meus.map(a => p.locator('#main table', { hasText:a.item.nome }).count()))).every(Boolean), 'cada acesso que vale está na lista', meus.map(a => a.item.nome));
  const falta = (await rpc('acessos_meus')).acessos.filter(a => a.situacao === 'preparando'); ok(falta.length >= 1 && (await Promise.all(falta.map(a => p.locator('#main .n-lateral', { hasText:a.item.nome }).count()))).every(Boolean), 'e o que falta liberar está em andamento');
  ok(await n('#main a[href*="pedidos/novo/acesso"]') >= 1, 'dá para pedir um acesso dali');
  const dela = meus.find(a => a.posso?.revogar && a.situacao === 'ativo'), i = await p.evaluate(id => acsNome(acsAchar(id).item), dela.id);
  await p.evaluate(id => { acsDevolver(id); }, dela.id); await p.waitForTimeout(200); ok(/Um novo acesso exige outra solicitação/.test(await t(J)), 'devolver explica o que acontece antes'); await confirma('Terminei o que ia fazer.', 'Devolver');
  const r = (await rpc('acessos_meus')).acessos.find(a => a.id === dela.id); ok(!r || r.situacao !== 'ativo', 'devolver tira o acesso no banco', r); ok(/Acesso devolvido/.test(await aviso()), 'e avisa', i);
});

await parte('Renovar', { quem:4 }, async () => {
  await ir('#/acessos'); ok(await n('#main button:has-text("Renovar")') >= 1, 'o que vence logo tem Renovar à vista');
  await clica('#main button', 'Renovar'); await clica(`${J} .btn.solid`); ok(await n(`${J} [aria-invalid=true]`) === 1, 'sem motivo, o erro fica no campo');
  await p.fill(`${J} #acs-mot`, 'Sigo cuidando do banco.'); await clica(`${J} .btn.solid`); await fim(); ok(!await n(J) && /renova/i.test(await aviso()), 'com motivo, a renovação sai', await aviso());
});

await parte('Diretório de sistemas', {}, async () => {
  await ir('#/admin/acessos'); ok(await h() === '#/acessos/sistemas', 'o endereço antigo leva ao novo', await h());
  const s = (await rpc('sistemas_lista')).sistemas, linhas = '#main .n-tab tbody tr'; ok(await n(linhas) >= 8, 'o catálogo mostra os sistemas', await n(linhas));
  await p.fill('#main .n-busca input', 'touca'); await p.waitForTimeout(300); ok(await p.locator(linhas, { hasText:'nebula-firmware' }).count() === 1, 'buscar pelo apelido acha o repositório');
  await p.fill('#main .n-busca input', ''); await p.waitForTimeout(200);
  await ir('#/acessos/sistemas/github'); const gh = await t(); ok(/GitHub/.test(await t('#main h1')) && ['nebula-firmware', 'ortese-controle', 'site'].every(x => gh.includes(x)), 'a ficha do GitHub traz os repositórios'); const titulos = (await p.locator('#main .n-secao h2').allTextContents()).map(x => x.trim());
  ok(['Responsável', 'Etapas da solicitação', 'Pessoas com acesso'].every(x => titulos.includes(x)), 'com o responsável, as etapas da solicitação e as pessoas com acesso', titulos);
  ok(s.length >= 10 && await p.evaluate(() => document.querySelectorAll('#acs-caminho li, #acs-caminho [class*=caminho]').length > 0), 'o caminho vem do banco, com as pessoas');
  await ir('#/acessos/sistemas/nao-existe'); ok(/não/i.test(await t()) && await n('#main a[href="#/acessos/sistemas"]') >= 1, 'sistema que não existe diz isso e mostra a volta');
});

await parte('Criar e editar um sistema', {}, async () => {
  await ir('#/acessos/sistemas/novo'); await clica('#ed-salvar'); ok(await p.locator('#ed-nome').getAttribute('aria-invalid') === 'true', 'sem nome não cria');
  await p.fill('#ed-nome', 'Osciloscópio de bancada'); await p.fill('#ed-descricao', 'Ver o sinal da placa'); await clica('#ed-salvar'); await fim();
  ok(/^#\/acessos\/sistemas\/osciloscopio/.test(await h()) && /Osciloscópio de bancada/.test(await t('#main h1')), 'criado, abre a ficha dele', [await h(), await aviso()]);
  await clica('#main a[href$="/editar"]'); await pronta(); await p.fill('#ed-descricao', 'Ver o sinal da placa, na bancada 2'); await clica('#ed-salvar'); await fim(); ok(/na bancada 2/.test(await t()), 'editar grava');
  await menu('#main button[aria-label="Mais ações"]', 'Desativar'); await confirma(null, 'Desativar'); ok(await p.locator('#main .n-cab .n-estado', { hasText:'Desativado' }).count() === 1, 'desativar marca a ficha', await aviso());
});

await parte('Conceder, ver o motivo e revogar', { quem:11 }, async () => {
  await ir('#/acessos/sistemas/github'); await clica('#main button', 'Conceder acesso'); await clica(`${J} .btn.confirma`); ok(await n(`${J} [aria-invalid=true]`) === 1, 'sem pessoa não concede');
  await p.selectOption(`${J} #acs-quem-c`, '26'); await clica(`${J} .btn.confirma`); ok(await p.locator('#acs-mot').getAttribute('aria-invalid') === 'true', 'sem motivo também não');
  await p.fill(`${J} #acs-mot`, 'Vai revisar o firmware da touca.'); await clica(`${J} .btn.confirma`); await fim();
  let v = await rpc('sistema_ver', { p_chave:'github' }), a = v.pessoas.find(x => x.pessoa.registro === 26); ok(!!a, 'o acesso existe no banco', await aviso());
  if (a.situacao === 'preparando'){
    ok(/Pendências/.test(await t()), 'o que é manual pede para liberar no sistema');
    await clica('#main button', 'Liberar'); await p.waitForTimeout(300); const m = p.locator(`${J} [data-t]`); for (let k = 0; k < await m.count(); k++) await m.nth(k).check(); await clica(`${J} .btn.confirma`); await fim();
    a = (await rpc('sistema_ver', { p_chave:'github' })).pessoas.find(x => x.pessoa.registro === 26); ok(a?.situacao === 'ativo', 'conferidos os passos, a pessoa entra', a?.situacao); }
  await linha('acs-quem', a.pessoa.nome).locator('td').first().click(); await p.waitForTimeout(500); const f = await t(J); ok(/Motivo ?(Vai revisar o firmware|Concessão direta, sem solicitação)/.test(f) && /Concedido por ?Bruno/.test(f), 'a folha diz o motivo e quem concedeu', f.slice(0, 300));
  await clica(`${J} .btn`, 'Revogar'); await p.waitForTimeout(200); await clica(`${J} .btn`, 'Revogar'); ok(await n(`${J} [aria-invalid=true]`) === 1, 'revogar exige o motivo: a pessoa vai ler');
  await confirma('A revisão terminou.', 'Revogar'); v = await rpc('sistema_ver', { p_chave:'github' }); const sai = v.retirando.find(x => x.pessoa.registro === 26);
  ok(!v.pessoas.some(x => x.pessoa.registro === 26 && x.situacao === 'ativo'), 'revogado, sai da lista');
  if (sai){ await clica('#main button', 'Confirmar revogação'); await p.waitForTimeout(200); await confirma(null, 'Confirmar revogação'); ok(!(await rpc('sistema_ver', { p_chave:'github' })).retirando.some(x => x.pessoa.registro === 26), 'e a revogação se confirma quando alguém a faz no sistema'); }
  const g = await rpc('registro_buscar', { p:{ pessoa:26, limite:20 } }); ok(g.eventos.filter(e => e.tipo === 'acesso').length >= 2, 'conceder e revogar ficam no registro', g.eventos.map(e => e.acao));
});

await parte('Matriz de acessos', {}, async () => {
  await ir('#/acessos/sistemas/matriz'); ok(await n('#main .n-cruza') === 1 && await n('#main .n-cruza tbody tr') > 10, 'a matriz cruza pessoas e sistemas');
  const antes = await n('#main .n-cruza tbody tr'); await clica('#acs-mat-g'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => { const r = s => parseFloat(getComputedStyle(document.querySelector(s)).borderTopLeftRadius); return r('#acs-mat-gs .n-escolha') > 100 && r('#acs-mat-g') < 20; }), 'os grupos são pílulas de escolha múltipla, e só eles');
  await p.locator('#acs-mat-gs .n-escolha').nth(0).click(); await p.waitForTimeout(150); const um = await n('#main .n-cruza tbody tr'); await p.locator('#acs-mat-gs .n-escolha').nth(1).click(); await p.waitForTimeout(150); const dois = await n('#main .n-cruza tbody tr');
  ok(um < antes && dois > um, 'dois grupos somam as pessoas dos dois', [antes, um, dois]);
  await p.locator('#main .n-cruza tbody td button, #main .n-cruza tbody td a').first().click(); await p.waitForTimeout(500); ok(/Motivo/.test(await t(J)), 'um cruzamento abre o motivo'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  await clica('#main .n-recorte button', 'Lista'); await p.waitForTimeout(200); ok(!await n('#main .n-cruza') || await p.locator('#main .n-cruza').isHidden(), 'a mesma leitura em lista');
  const [d] = await Promise.all([p.waitForEvent('download', { timeout:4000 }).catch(() => null), clica('#main button', 'Baixar planilha')]); ok(d && /\.csv$/.test(d.suggestedFilename()), 'e em planilha', d?.suggestedFilename());
});

await parte('Contas', {}, async () => {
  await ir('#/admin/contas'); ok(await h() === '#/acessos/contas' && await n('#n-tab-acs-contas tbody tr') > 15, 'as contas do banco, pelo endereço antigo', await h());
  const c0 = await rpc('contas_lista'), esp = c0.esperando || c0.pendentes || [];
  /* conta nova: o convite */
  await clica('#main .n-cab-acoes button', 'Convidar'); await clica(`${J} .btn.solid`); ok(await n(`${J} [aria-invalid=true]`) === 1, 'o convite pede uma pessoa com ficha');
  await p.evaluate(() => { state.membros.find(m => m.registro === 17).email_nro = 'carla@neurodynamics.dev'; });
  await p.selectOption(`${J} #acs-cv-r`, '17'); ok(await p.inputValue(`${J} #acs-cv-e`) === 'carla@neurodynamics.dev', 'escolhida, o e-mail da ficha já vem'); await clica(`${J} .btn.solid`); await p.waitForTimeout(400);
  ok(/convite/.test(await t(`${J} .acs-link`)) && /só agora/.test(await t(J)), 'o link aparece uma vez, com o aviso', await t(J)); await clica(`${J} #acs-cp`); ok(/^http/.test(await p.evaluate(() => navigator.clipboard.readText())), 'e se copia'); await clica(`${J} .btn`, 'Fechar'); await fim();
  ok(/Carla Mendonça/.test(await t('#main .n-lateral')), 'o convite entra na lista dos abertos');
  /* quem criou a conta sozinho espera uma ficha */
  ok(/Sugestão: Teresa/.test(await t()), 'a conta sem ficha vem com a sugestão'); await clica('#main button', 'Vincular'); await fim(); ok(/Conta vinculada/.test(await aviso()) && !/Sugestão: Teresa/.test(await t()), 'vincular a ficha sugerida resolve na hora', [esp.length, await aviso()]);
  ok(/Contas sem ficha/.test(await t()), 'a outra continua à espera'); await clica('#main button', 'Recusar'); await p.waitForTimeout(200); await confirma('Não é da equipe.', 'Recusar'); ok(!/Contas sem ficha/.test(await t()), 'recusar com motivo esvazia a espera', await aviso());
  /* uma conta por dentro */
  await linha('acs-contas', 'Fábio Lins').locator('td').first().click(); await p.waitForTimeout(400); ok(/Papéis/.test(await t(J)) && /Papel e ficha/.test(await t(J)), 'a conta abre com o que pode e de onde vem');
  await clica(`${J} .btn`, 'Bloquear'); await p.waitForTimeout(200); await confirma('Aparelho perdido.', 'Bloquear'); ok(/Bloqueada/.test(await linha('acs-contas', 'Fábio Lins').textContent()), 'bloquear marca a conta');
  await linha('acs-contas', 'Fábio Lins').locator('td').first().click(); await p.waitForTimeout(400); ok(/Aparelho perdido/.test(await t(J)), 'e diz o motivo a quem abre'); await clica(`${J} .btn`, 'Desbloquear'); await p.waitForTimeout(200); await confirma('Aparelho achado.', 'Desbloquear'); ok(!/Bloqueada/.test(await linha('acs-contas', 'Fábio Lins').textContent()), 'desbloquear devolve');
  await linha('acs-contas', 'Ana Figueiredo').locator('td').first().click(); await p.waitForTimeout(300); ok(!/Bloquear/.test(await t(J)) && await p.locator(`${J} #acs-pf-p`).isDisabled(), 'ninguém bloqueia nem muda o papel da própria conta');
});

await parte('Agentes de IA', {}, async () => {
  await ir('#/acessos/agentes'); const antes = await n('#main .acs-ag'); ok(antes >= 3 && /Ações não permitidas/.test(await t()), 'os agentes, com o responsável e as ações não permitidas');
  ok(await n('#main .n-cab-acoes .btn.solid') === 1 && /Recursos/.test(await t()) && /Rascunho de e-mail/.test(await t()), 'a página diz o que a integração faz e o que não faz');
  await clica('#main .n-objeto button', 'Copiar endereço'); ok((await p.evaluate(() => navigator.clipboard.readText())).endsWith('/functions/v1/mcp'), 'o endereço do conector vai para a área de transferência');
  await clica('#acs-ia-qual button', 'Dot'); ok(/Create as a plugin/.test(await t('#acs-ia-passos')) && /No ChatGPT/.test(await t('#acs-ia-passos')) && !/Duet/.test(await t('#acs-ia-passos')), 'cada assistente tem o próprio passo a passo');
  ok(/Canais/.test(await t()) && /WhatsApp/.test(await t()) && /Slack, Teams/.test(await t()), 'a página diz em quais canais cada assistente conversa');
  if (process.env.CAPTURAS) for (const [l, a, tema] of [[1440, 900, 'claro'], [390, 844, 'claro'], [1440, 900, 'escuro']]){ await p.setViewportSize({ width:l, height:a }); await p.evaluate(x => { document.documentElement.dataset.tema = x; }, tema); await p.waitForTimeout(250); await p.screenshot({ path:`${process.env.CAPTURAS}/agentes-${l}-${tema}.png`, fullPage:true }); }
  await p.setViewportSize({ width:1280, height:900 }); await p.evaluate(() => { document.documentElement.dataset.tema = 'claro'; });
  ok(/Permissões/.test(await t('#main .acs-ag:has-text("Assistente da Ana")')) && /Uso geral/.test(await t('#main .acs-ag:has-text("Assistente da Ana")')) && /em conta sem ficha/.test(await t()) && !await p.locator('#main button', { hasText:/^Registrar$/ }).count(), 'o conector vem registrado, com as permissões, e não se registra à mão');
  await menu('#main .acs-ag:has-text("Assistente da Ana") .n-bic', 'Editar'); ok(await n(`${J} .fld`) === 1 && await n(`${J} #acs-ag-n`) === 1, 'no conector, só o nome se edita'); await p.fill(`${J} #acs-ag-n`, 'Claude da Ana'); await clica(`${J} .btn.solid`); await fim(); ok(/Claude da Ana/.test(await t()), 'e o nome novo aparece', await aviso());
  await clica('#main .n-cab-acoes button', 'Criar agente'); ok(await p.locator(`${J} #acs-ag-m option`).count() === 8, 'os modelos');
  await p.selectOption(`${J} #acs-ag-m`, 'editais'); ok(/página oficial/.test(await p.inputValue(`${J} #acs-ag-i`)), 'o modelo preenche as instruções'); await clica(`${J} .btn.solid`); await p.waitForTimeout(300); ok(await n(`${J} [aria-invalid=true]`) === 1, 'dois agentes com o mesmo nome assinariam igual');
  await p.fill(`${J} #acs-ag-n`, 'Leitor de atas'); await p.selectOption(`${J} #acs-ag-m`, 'atas'); ok(await p.inputValue(`${J} #acs-ag-n`) === 'Leitor de atas' && /transcrição/.test(await p.inputValue(`${J} #acs-ag-i`)), 'trocar de modelo não apaga o nome escrito'); await clica(`${J} .btn.solid`); await p.waitForTimeout(500);
  ok(/Conectar Leitor de atas/.test(await t(J)) && /mcp\/a\/leitor-de-atas-/.test(await t(J)), 'criado, mostra como conectar, com o endereço dele'); await clica(`${J} button`, 'Copiar endereço'); ok(/\/a\/leitor-de-atas-7c1e90$/.test(await p.evaluate(() => navigator.clipboard.readText())), 'e o copia');
  await p.selectOption(`${J} #acs-con-ia`, 'dot'); ok(/Create as a plugin/.test(await t(`${J} #acs-con-passos`)) && /só este conector/.test(await t(`${J} #acs-con-passos`)), 'com o passo a passo de cada assistente'); await clica(`${J} button`, 'Fechar'); await fim();
  ok(await n('#main .acs-ag') === antes + 1 && /Sem conexão/.test(await t('#main .acs-ag:has-text("Leitor de atas")')), 'o agente entra na lista, sem conexão');
  await clica('#main .acs-ag:has(b:text-is("Editais")) button', 'Histórico'); await p.waitForTimeout(400); ok(/FAPEMIG/.test(await p.locator('dialog[open]').last().innerText()) && await p.locator('dialog[open] a[href="#/atividades/card/ORT-14"]').count() === 1, 'o histórico mostra o que o agente fez'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await clica('#main .acs-ag:has-text("Leitor de atas") button', 'Suspender'); await p.waitForTimeout(200); await confirma(null, 'Suspender'); ok(/Suspenso/.test(await t('#main .acs-ag:has-text("Leitor de atas")')), 'suspender para o agente');
  await menu('#main .acs-ag:has-text("Leitor de atas") .n-bic', 'Revogar'); await clica(`${J} .btn`, 'Revogar'); ok(await n(`${J} [aria-invalid=true]`) === 1, 'revogar exige o motivo'); await confirma('Não uso mais.', 'Revogar'); ok(/Revogado/.test(await t('#main .acs-ag:has-text("Leitor de atas")')), 'e é de vez');
  await p.evaluate(() => { window.__demo.conector = true; }); const g = await rpc('acesso_conceder', { p:{ registro:26, item_id:'github', nivel:'leitura', dias:30, motivo:'Tentativa do agente.' } }); ok(g.status !== 'ok', 'com a sessão de um agente, o banco não concede', g.status);
  await ir('#/acessos/sistemas/github'); await clica('#main button', 'Conceder acesso'); await p.selectOption(`${J} #acs-quem-c`, '26'); await p.fill(`${J} #acs-mot`, 'Tentativa do agente.'); await clica(`${J} .btn.confirma`); await p.waitForTimeout(400); ok(await n(J) === 1 && /pessoa|agente/i.test(await aviso()), 'e a tela diz que quem decide é gente', await aviso());
});

await parte('Revisões', {}, async () => {
  await ir('#/acessos/revisoes'); ok(/Abertas/.test(await t()) && /com você/.test(await t()) && /\d+ acessos? para conferir/.test(await t('#main .n-cab')), 'as revisões, com o que espera por mim');
  await clica('#main .acs-rv', 'com você'); await pronta(); const feitos = () => t('#main .acs-rev-p b'), a = await feitos(); await clica('#main button[aria-label^="Manter "]'); await fim(); const c = await feitos(); ok(a !== c, 'manter conta como conferido', [a, c]);
  await ir('#/acessos/revisoes'); await clica('#main button', 'Nova revisão'); await p.fill(`${J} #acs-rv-n`, 'Conferência dos críticos'); await clica(`${J} .n-escolha`, 'Restrito'); await clica(`${J} .btn.solid`); await fim(); ok(/^#\/acessos\/revisoes\/.+/.test(await h()) && /Conferência dos críticos/.test(await t('#main h1')), 'abrir uma revisão leva até ela', await aviso());
  await clica('#main .n-recorte button', 'Todos'); await p.waitForTimeout(150); const l = p.locator('#n-tab-acs-revt tbody input[type=checkbox]'); const q = await l.count(); ok(q >= 1, 'há o que marcar', q);
  await l.first().check(); await p.waitForTimeout(150); if (q > 1) await l.nth(1).check(); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(100);
  ok(await p.evaluate(() => document.querySelector('.n-decisao').getBoundingClientRect().bottom <= innerHeight), 'a barra do lote fica à vista enquanto se marca'); await clica('.n-decisao .btn', 'Revogar'); await p.waitForTimeout(200); await clica(`${J} .btn`, 'Revogar'); ok(await n(`${J} [aria-invalid=true]`) === 1, 'revogar em lote exige o motivo'); await confirma('Não usa há meses.', 'Revogar'); ok(/Revogado/.test(await t('#acs-rev')) || /sai/.test(await t('.acs-rev-p')), 'e os marcados saem', await aviso());
});

await parte('Registro', {}, async () => {
  await ir('#/auditoria'); ok(await h() === '#/acessos/registro' && await n('#main .acs-reg li') >= 5, 'o registro, por dia, pelo endereço antigo', await h());
  const antes = await n('#main .acs-reg li'); await p.locator('#main select').first().selectOption('conta'); await p.waitForTimeout(500); ok(/tipo=conta/.test(await h()) && await n('#main .acs-reg li') < antes, 'filtrar por assunto muda a lista e o endereço', await h());
  await ir('#/acessos/registro?item=figma'); const fi = await p.locator('#main .acs-reg li').allTextContents(); ok(fi.length >= 1 && fi.length < antes && fi.every(x => /Figma/.test(x)), 'o endereço com filtro abre filtrado', fi);
  const [d] = await Promise.all([p.waitForEvent('download', { timeout:6000 }).catch(() => null), clica('#main button', 'Baixar planilha')]); ok(d && /\.csv$/.test(d.suggestedFilename()), 'baixa o que está filtrado', d?.suggestedFilename());
  await clica('#main .n-recorte button', 'Fichas'); await p.waitForTimeout(500); const fx = await t('#acs-rg'); ok(/Cargo/.test(fx) && !/undefined|\btrue\b/.test(fx), 'as mudanças de ficha ficam ao lado, em palavras', fx.slice(0, 300));
});

await parte('Quem não gere', { quem:31 }, async () => {
  /* a tela fechada mostra o aviso e nada mais: nem linha, nem cruzamento, nem formulário, nem ato */
  for (const r of ['contas', 'sistemas/matriz', 'sistemas/novo']){ await ir('#/acessos/' + r); const x = await t();
    ok(/Acesso restrito à administração\./.test(x) && !await n('#main :is(table, form, input, select, .n-item, .n-cruza, .n-metrica, .n-guia)') && await p.locator('#main .n-cab button, #main .n-cab .btn').count() === 0, `${r}: diz que é restrito e não mostra mais nada`, x.slice(0, 220)); }
  /* revisões e registro abrem para todos, com o que o banco devolve para a pessoa */
  await ir('#/acessos/revisoes'); const rv = (await rpc('revisoes_lista')).revisoes; ok(rv.length === 0 && /Nenhuma revisão\./.test(await t()) && !await n('#main .acs-rv') && !await n('#main button:has-text("Nova revisão")'), 'revisões: nenhuma é dela, e não abre outra', (await t()).slice(0, 220));
  await ir('#/acessos/registro'); const ev = (await rpc('registro_buscar', { p:{ limite:100 } })).eventos, tela = await p.locator('#main .acs-reg li').allTextContents(), todos = await p.evaluate(async () => { window.__demo.entrarComo(4); const x = (await sb.rpc('registro_buscar', { p:{ limite:100 } })).data.eventos.length; window.__demo.entrarComo(31); return x; });
  ok(ev.length < todos && ev.every(e => [e.autor?.registro, e.pessoa?.registro].includes(31)) && tela.length === ev.length && !/\bFichas\b/.test(await t('#main .n-recorte')), 'registro: só os eventos dela, sem as alterações de ficha', [ev.length, todos, tela]);
  await ir('#/acessos/registro'); ok(!await n('#main .n-secoes'), 'sem as abas da administração de acessos');
  await ir('#/acessos/sistemas/github'); ok(!await n('#main button:has-text("Conceder acesso")') && !await n('#n-tab-acs-quem') && !/Pessoas com acesso|Solicitações para decidir/.test(await t()), 'na ficha, sem conceder e sem a lista de pessoas com acesso');
});

await parte('Banco antigo e segunda etapa', {}, async () => {
  await p.evaluate(() => { window.__teste = Object.assign(window.__teste || {}, { sem3:true }); });
  for (const r of ['', '/sistemas', '/sistemas/matriz', '/contas', '/agentes', '/revisoes', '/registro']){ await ir('#/acessos' + r); const x = await t(); ok(x.length > 40 && !/undefined|\[object|NaN/.test(x) && await n('#main h1') === 1, `sem as funções novas, ${r || 'Meus acessos'} continua de pé`, x.slice(0, 200)); }
  await p.evaluate(() => { window.__teste.sem3 = false; window.__demo.aal2 = true; }); await ir('#/acessos/contas'); await linha('acs-contas', 'Fábio Lins').locator('td').first().click(); await p.waitForTimeout(400); await clica(`${J} .btn`, 'Bloquear'); await p.waitForTimeout(200); await confirma('Teste.', 'Bloquear'); ok(/segunda etapa|duas etapas|código/i.test(await aviso() + await t(J)), 'quando o banco pede a segunda etapa, a tela diz', await aviso());
});

for (const [largura, tema, quem] of [[390, 'escuro', 4], [390, 'claro', 11], [1440, 'escuro', 4]]) await parte(`Largura ${largura}, ${tema}, registro ${quem}`, { largura, altura:844, tema, quem }, async () => {
  /* as iniciais dentro do retrato são desenho (o nome vem ao lado), e o tamanho é da biblioteca */
  const largo = [], menores = [];
  for (const r of ['', '/sistemas', '/sistemas/github', '/sistemas/matriz', '/sistemas/novo', '/sistemas/github/editar', '/contas', '/agentes', '/revisoes', '/registro', '/cofre']){ await ir('#/acessos' + r);
    const m = await p.evaluate(() => ({ sobra:(scrollTo(400, 0), scrollX), pequeno:[...document.querySelectorAll('#main *')].filter(e => !e.closest('.n-retrato, .sr, svg') && e.childNodes.length && [...e.childNodes].some(k => k.nodeType === 3 && k.textContent.trim()) && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.className + ':' + e.textContent.trim().slice(0, 20)).slice(0, 3) })); if (m.sobra > 0) largo.push([r, m.sobra]); if (m.pequeno.length) menores.push([r, m.pequeno]); }
  ok(!largo.length, 'nenhuma tela rola para o lado', largo); ok(!menores.length, 'nenhum texto abaixo de 12 px', menores);
});

ok(!erros.length, 'nenhum erro de página', erros);
await b.close(); console.log(falhas ? `\n${falhas} de ${feitas} falharam.` : `\n${feitas} conferências, tudo certo.`); process.exit(falhas ? 1 : 0);
