/* A Caixa e a Conta (3.0.0) no navegador, com o portal de verdade e os bancos
   falsos de testes/stub-acessos.js e testes/stub-caixa.js. Cada ato é feito com
   cliques e conferido na tela e no banco:
     1. decidir: a lista, o detalhe ao lado, aprovar, a tecla A, recusar com motivo;
     2. aprovar vários: só entra o que o banco aceita junto;
     3. as seções em #lugar, o recorte ?tipo=, vazia e com o servidor fora;
     4. a Conta: senha, segunda etapa, aparelhos, assistentes, GitHub, substituto,
        aparência, animações, e as telas sem a 3.0 no banco.
   Os avisos e as preferências deles estão em testes/notificacoes.mjs.
   Uso: node testes/caixa.mjs   (portal em localhost:8765) */
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'; import { readFileSync } from 'node:fs';
const M = new URL('.', import.meta.url).pathname, PORTAL = process.env.PORTAL || 'http://localhost:8765';
const LIB = ['stub-supabase.js', 'stub-acessos.js', 'stub-caixa.js'].map(f => readFileSync(M + f, 'utf8')).join('\n');
const b = await chromium.launch(); let falhas = 0;
const confere = (texto, cond, extra) => { if (!cond) falhas++; console.log(cond ? '  ok   ' : '  FALHA', texto, cond || extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); };
async function abrir(hash, { w = 1440, h = 900, teste = {}, movimento = 'reduce' } = {}){
  const ctx = await b.newContext({ viewport:{ width:w, height:h }, hasTouch:w < 700, isMobile:w < 700, reducedMotion:movimento }), p = await ctx.newPage(), erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/supabase-js[@-]/, r => r.fulfill({ contentType:'text/javascript', body:LIB }));
  await p.route(/^https?:\/\/(?!localhost)/, r => r.request().url().includes('supabase-js') ? r.fallback() : r.abort());
  await p.addInitScript(t => { window.__teste = t; }, teste);
  await p.goto(`${PORTAL}/index.html${hash}`);
  await p.waitForFunction(() => document.querySelector('#main h1') && !document.querySelector('#main [aria-busy=true]'), null, { timeout:15000 }); await p.waitForTimeout(500);
  const fecha = async () => { confere('sem erro na página', !erros.length, erros); confere('sem rolar de lado', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await ctx.close(); };
  return { p, fecha };
}
const J = 'dialog[open]:last-of-type';
const t = async (p, s) => ((await p.locator(s).first().textContent({ timeout:4000 }).catch(() => '')) || '').replace(/\s+/g, ' ').trim();
const n = (p, s) => p.locator(s).count();
const pedido = (p, k) => p.evaluate(async x => (await sb.rpc('pedido_ver', { p_protocolo:x })).data.pedido, k);
const auth = p => p.evaluate(() => (window.__auth || []).map(x => x.nome + (x.p?.scope ? ':' + x.p.scope : '')));
const respira = p => p.waitForTimeout(700);

console.log('\nDecidir');
{
  const { p, fecha } = await abrir('#/caixa');
  const antes = await n(p, '#cx-lista [data-id]');
  confere('a lista tem o que espera decisão, e a conta bate com o menu', antes > 3 && await t(p, '#cx-lista h2 .q') === String(antes));
  confere('o primeiro já abre ao lado, com os botões de decidir', await n(p, '#cx-lado [data-dec="aprovar"]') === 1 && await n(p, '#cx-lista [aria-current="true"]') === 1);
  const pedidos = p.locator('#cx-lista [data-tipo="pedido"]'), id = await pedidos.nth(1).getAttribute('data-id');
  await pedidos.nth(1).click(); await respira(p);
  confere('clicar mostra o detalhe sem sair da Caixa', await p.evaluate(() => location.hash) === '#/caixa' && await n(p, `#cx-lista [data-id="${id}"][aria-current="true"]`) === 1);
  const prot = await p.evaluate(x => cxProtocolo(state.caixa.find(i => i.id === x)), id);
  await p.keyboard.press('a'); await p.waitForSelector(J);
  confere('a tecla A pergunta antes de aprovar', /Aprovar/.test(await t(p, J)) && (await pedido(p, prot)).etapas[0].estado === 'aberta', prot);
  await p.keyboard.press('Escape'); await respira(p);
  confere('Esc desiste e nada muda', await n(p, `#cx-lista [data-id="${id}"]`) === 1 && (await pedido(p, prot)).etapas[0].estado === 'aberta');
  await p.keyboard.press('a'); await p.waitForSelector(J); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  confere('A e Enter aprovam, e o item sai da lista', await n(p, `#cx-lista [data-id="${id}"]`) === 0 && await n(p, '#cx-lista [data-id]') === antes - 1);
  confere('e a etapa fica decidida por quem aprovou', (await pedido(p, prot)).etapas[0].decidida_por?.registro === 4, (await pedido(p, prot)).etapas[0]);
  confere('o painel fica com o que acabou de acontecer', (await t(p, '#cx-lado')).length > 10);

  const alvo = p.locator('#cx-lista [data-tipo="pedido"]').first(), id2 = await alvo.getAttribute('data-id');
  await alvo.click(); await respira(p);
  const prot2 = await p.evaluate(x => cxProtocolo(state.caixa.find(i => i.id === x)), id2);
  await p.locator('#cx-lado [data-dec="recusar"]').click(); await respira(p);
  await p.locator('#cx-lado [data-dec="recusar-ok"]').click(); await respira(p);
  const meio = await pedido(p, prot2);
  confere('recusar sem motivo não vai adiante, e diz no campo', meio.estado === 'em_aprovacao' && (await t(p, '#dec-nota-er')).length > 3, [meio.estado, await t(p, '#dec-nota-er')]);
  await p.fill('#dec-nota', 'Falta dizer em qual bancada. Refaça com o local.'); await p.locator('#cx-lado [data-dec="recusar-ok"]').click(); await p.waitForTimeout(1200);
  const fim = await pedido(p, prot2);
  confere('com o motivo, o pedido fica recusado e guarda o que foi escrito', /^(recusad|negad)/.test(fim.estado) && JSON.stringify(fim.etapas).includes('Falta dizer em qual bancada'), [fim.estado, fim.etapas]);
  confere('e sai da lista', await n(p, `#cx-lista [data-id="${id2}"]`) === 0);
  await fecha();
}

console.log('\nRascunho de e-mail');
for (const w of [1440, 390]){
  const { p, fecha } = await abrir('#/caixa/fazer', { w, teste:{ emails:true } });
  await p.locator('#cx-lista [data-tipo="email"]').click(); await respira(p);
  if (w > 1080) await p.locator('#cx-lado .cx-ir a').click();
  await p.waitForSelector('.cx-email'); await respira(p);
  confere('a Caixa leva à revisão', /^#\/caixa\/email\//.test(await p.evaluate(() => location.hash)));
  const para = await t(p, '#main .n-pares');
  confere('mostra assunto, destino, quantos recebem e de onde veio', /Recesso de fim de ano/.test(para) && /NRO_LEADERSHIP, Dora Alves, 9 pessoas/.test(para) && /via Claude/.test(para), para);
  confere('a prévia traz o nome da pessoa', /Olá, Ana\./.test(await p.frameLocator('.cx-email').locator('body').innerText()));
  confere('e script no e-mail não roda no portal', await p.evaluate(() => window.__invadiu === undefined));
  confere('um botão principal só', await n(p, '#main .btn.solid') === 1);
  await p.locator('#cx-email-enviar').click(); await p.waitForSelector(J);
  confere('enviar pergunta antes, e diz para quantos', /9 pessoas/.test(await t(p, J)) && !(await auth(p)).includes('email_rascunho_enviar'));
  await p.keyboard.press('Escape'); await respira(p);
  confere('Esc desiste e nada é enviado', !(await auth(p)).includes('email_rascunho_enviar'));
  if (w > 1080){
    await p.locator('#cx-email-enviar').click(); await p.locator(J).getByRole('button', { name:'Enviar' }).click(); await p.waitForTimeout(1200);
    confere('confirmado, envia a versão que estava na tela', await p.evaluate(() => { const x = window.__auth.find(y => y.nome === 'email_rascunho_enviar'); return x?.p.p_versao === 2; }));
  } else {
    await p.getByRole('button', { name:'Excluir' }).click(); await p.locator(J).getByRole('button', { name:'Excluir' }).click(); await p.waitForTimeout(1200);
    confere('excluir tira o rascunho sem enviar', (await auth(p)).includes('email_rascunho_excluir') && !(await auth(p)).includes('email_rascunho_enviar'));
  }
  confere('e ele sai da Caixa', await p.evaluate(() => location.hash) === '#/caixa/fazer' && await n(p, '#cx-lista [data-tipo="email"]') === 0);
  await p.evaluate(() => { location.hash = '#/caixa/email/8c3d8f3e-1b2a-4c5d-9e8f-0a1b2c3d4e5f'; }); await respira(p);
  confere('o endereço de um rascunho que não existe mais diz isso', /Rascunho não encontrado/.test(await t(p, '#main')));
  await fecha();
}

console.log('\nAprovar em lote');
{
  const { p, fecha } = await abrir('#/caixa'), antes = await n(p, '#cx-lista [data-id]');
  await p.getByRole('button', { name:'Aprovar em lote' }).click();
  const livres = p.locator('#cx-lista input:not(:disabled)'), q = await livres.count();
  confere('só dá para marcar o que o banco aceita junto', q > 1 && await n(p, '#cx-lista input:disabled') > 0 && /decisão individual/.test(await t(p, '#cx-lista .cx-marca:has(input:disabled)')));
  confere('sem marcar nada, o botão não aprova', await p.locator('#cx-ok').isDisabled());
  await livres.nth(0).check(); await livres.nth(1).check(); await respira(p);
  confere('o botão diz quantos, e cada um mostra o motivo', await t(p, '#cx-ok') === 'Aprovar 2' && (await p.locator('#cx-lado .cx-mot').allTextContents()).every(x => x.trim().length > 3));
  await p.click('#cx-ok'); await p.waitForSelector(J);
  confere('a pergunta lista os dois', await n(p, `${J} .cx-conf li`) === 2);
  await p.locator(`${J} .btn.confirma`).click(); await p.waitForTimeout(1200);
  confere('os dois saem da lista', await n(p, '#cx-lista [data-id]') === antes - 2, [antes, await n(p, '#cx-lista [data-id]')]);
  await p.evaluate(() => { location.hash = '#/caixa/resolvidos'; }); await respira(p); await respira(p);
  confere('e aparecem em Resolvidos', await n(p, '#cx[data-sec="resolvidos"] #cx-lista [data-id]') >= 2);
  await fecha();
}

console.log('\nSeções, recorte e estados');
{
  const { p, fecha } = await abrir('#/caixa', { w:390, h:844 });
  confere('no celular, as seções vêm da casca, em #lugar', await p.locator('#lugar a[href="#/caixa/avisos"]').isVisible() && await n(p, '#main .cx-secoes') === 0);
  confere('e a lista ocupa a tela, sem o detalhe ao lado', await n(p, '#cx-lado > *') === 0);
  await p.locator('#cx-lista [data-tipo="pedido"]').first().click(); await respira(p);
  confere('tocar abre a tela do pedido', /^#\/pedidos\//.test(await p.evaluate(() => location.hash)), await p.evaluate(() => location.hash));
  await fecha();
}
{
  const { p, fecha } = await abrir('#/caixa?tipo=revisao_arquivo');
  const l = await p.$$eval('#cx-lista [data-id]', x => x.map(i => i.dataset.tipo));
  confere('?tipo= mostra só aquele tipo, e diz de quantos', l.length > 0 && l.every(x => x === 'revisao_arquivo') && /Só documentos? para revisar: \d+ de \d+/.test(await t(p, '#cx .cx-recorte')), [l, await t(p, '#cx .cx-recorte')]);
  await p.evaluate(() => { location.hash = '#/caixa?tipo=tarefa'; }); await respira(p);
  confere('um tipo de fazer cai em Fazer', await n(p, '#cx[data-sec="fazer"]') === 1 && /^#\/caixa\/fazer/.test(await p.evaluate(() => location.hash)));
  await fecha();
}
{
  const { p, fecha } = await abrir('#/caixa', { teste:{ caixa:'vazia' } });
  confere('vazia diz que não há decisão pendente', /Nenhuma decisão pendente/.test(await t(p, '#cx'))); await fecha();
}
{
  const { p, fecha } = await abrir('#/caixa', { teste:{ caixa:'erro' } });
  confere('com o servidor fora, avisa que pode faltar coisa e não diz que está vazia', /Caixa incompleta/.test(await t(p, '#cx')) && !/Nenhuma (decisão pendente|pendência)/.test(await t(p, '#cx')));
  confere('e oferece tentar de novo', await p.getByRole('button', { name:'Tentar de novo' }).isVisible()); await fecha();
}

console.log('\nConta');
{
  const { p, fecha } = await abrir('#/conta');
  await p.locator('#cta-ext .n-item button').first().click(); await p.fill('#cta-gh-u', 'nome com espaço'); await p.locator(`${J} .solid`).click();
  confere('um usuário do GitHub impossível é recusado no campo', /letras, números e hífen/.test(await t(p, '#cta-gh-u-er')));
  await p.fill('#cta-gh-u', 'https://github.com/ana-teste'); await p.locator(`${J} .solid`).click(); await respira(p);
  confere('o endereço inteiro vira só o usuário', /@ana-teste/.test(await t(p, '#cta-ext')), await t(p, '#cta-ext'));
  const outro = await p.$eval('#cta-subst option:nth-child(2)', o => o.value);
  await p.selectOption('#cta-subst', outro); await respira(p);
  await p.evaluate(() => { location.hash = '#/conta/aparencia'; }); await respira(p); await p.evaluate(() => { location.hash = '#/conta'; }); await p.waitForSelector('#cta-subst');
  confere('quem decide no meu lugar fica guardado', await p.inputValue('#cta-subst') === outro);
  await fecha();
}
{
  const { p, fecha } = await abrir('#/conta/seguranca', { teste:{ mfa:true } });
  await p.locator('#cta .n-item button', { hasText:'Trocar' }).click(); await p.fill('#cta-s1', 'curta'); await p.locator(`${J} .solid`).click();
  confere('senha curta diz quanto falta e não vai ao servidor', /Faltam 7 caracteres/.test(await t(p, '#cta-s1-er')) && !(await auth(p)).includes('updateUser'), await t(p, '#cta-s1-er'));
  await p.fill('#cta-s1', 'uma frase de teste'); await p.locator(`${J} .solid`).click(); await respira(p);
  confere('trocar a senha sai dos outros aparelhos, porque veio marcado', (await auth(p)).join() === 'updateUser,signOut:others', await auth(p));
  const ses = await n(p, '#cta-ses .n-item'); await p.locator('#cta-ses .n-item button').first().click(); await respira(p);
  confere('encerrar tira o aparelho; o atual não tem o botão', await n(p, '#cta-ses .n-item') === ses - 1 && await n(p, '#cta-ses .n-item:has(.n-tag) button') === 0);
  confere('só o assistente com conexão viva se ajusta, e ela diz até quando vale', await n(p, '#cta-ia button[aria-label^="Ajustar"]') === 1 && /vale até/.test(await t(p, '#cta-ia')), await t(p, '#cta-ia'));
  await p.locator('#cta-ia button[aria-label^="Ajustar"]').click(); await p.check('#cta-as-so_leitura'); await p.selectOption('#cta-as-resumo', 'diario');
  if (process.env.CAPTURAS) await p.screenshot({ path:`${process.env.CAPTURAS}/ajustar.png` });
  await p.locator(`${J} .solid`).click(); await respira(p);
  confere('o ajuste vai com os três valores e aparece na lista', JSON.stringify(await p.evaluate(() => window.__auth.find(x => x.nome === 'conector_preferencias_salvar')?.p)) === '{"conector_id":"cli-claude","so_leitura":true,"avisos":true,"resumo":"diario"}' && /só leitura/.test(await t(p, '#cta-ia')), await t(p, '#cta-ia'));
  const ia = await n(p, '#cta-ia [data-cliente]'); await p.locator('#cta-ia [data-cliente]').first().click(); await p.waitForSelector(J); await p.keyboard.press('Escape'); await respira(p);
  confere('revogar um assistente pergunta antes', await n(p, '#cta-ia [data-cliente]') === ia && !(await auth(p)).includes('revokeGrant'));
  await p.locator('#cta-ia [data-cliente]').first().click(); await p.locator(`${J} .btn`, { hasText:'Revogar' }).click(); await respira(p);
  confere('e, confirmado, ele sai', await n(p, '#cta-ia [data-cliente]') === ia - 1 && (await auth(p)).includes('revokeGrant'));
  await p.locator('#cta .n-item button', { hasText:'Desligar' }).click(); await p.locator(`${J} .btn`, { hasText:'Desligar' }).click(); await respira(p);
  confere('desligar a segunda etapa volta a oferecer Ligar', (await auth(p)).includes('unenroll') && await n(p, '#cta a[href*="nivel=aal2"]') === 1);
  await fecha();
}
{
  const { p, fecha } = await abrir('#/conta/aparencia', { w:390, h:844 });
  await p.locator('#cta label', { hasText:'Escuro' }).click(); await respira(p);
  confere('escolher o tema muda na hora e fica neste aparelho', await p.evaluate(() => localStorage.getItem('nd.tema') === 'escuro' && document.documentElement.dataset.tema === 'escuro'), await p.evaluate(() => [localStorage.getItem('nd.tema'), { ...document.documentElement.dataset }]));
  await fecha();
}
{
  /* as animações: a escolha é da biblioteca (nd.movimento), e a pintura do Início para de verdade.
     forcar() liga o movimento em máquina sem placa de vídeo, que é o caso daqui */
  const { p, fecha } = await abrir('#/conta/aparencia', { movimento:'no-preference' });
  const guarda = () => p.evaluate(() => [NRO.pinturas.movimento, localStorage.getItem('nd.movimento')]);
  const anda = async () => { await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('#main n-pintura.pronta canvas'); await p.evaluate(() => NRO.pinturas.forcar()); await respira(p);
    const quadro = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => r([...document.querySelectorAll('#main n-pintura canvas')].map(c => c.toDataURL()).join()))));
    const um = await quadro(); await p.waitForTimeout(900); const dois = await quadro(); await p.evaluate(() => { location.hash = '#/conta/aparencia'; }); await p.waitForSelector('[name="cta-anim"]'); return um !== dois; };
  confere('as animações vêm ligadas', await p.isChecked('[name="cta-anim"][value="sim"]') && JSON.stringify(await guarda()) === '[true,null]', await guarda());
  confere('e a pintura do Início se move', await anda());
  await p.locator('.cta-anim label', { hasText:'Desligadas' }).click();
  confere('desligar vale na hora e fica neste aparelho', JSON.stringify(await guarda()) === '[false,"0"]', await guarda());
  confere('e a pintura do Início fica parada', !(await anda()));
  await p.reload(); await p.waitForSelector('[name="cta-anim"]');
  confere('depois de recarregar, continua desligada', await p.isChecked('[name="cta-anim"][value="nao"]') && (await guarda())[0] === false);
  await p.locator('.cta-anim label', { hasText:'Ligadas' }).first().click();
  confere('ligar de novo apaga a escolha guardada', JSON.stringify(await guarda()) === '[true,null]', await guarda());
  await fecha();
}
{
  const { p, fecha } = await abrir('#/conta', { teste:{ sem3:true, semOauth:true } });
  confere('sem a 3.0 no banco, a Conta abre e diz o que ainda chega', /até a atualização do banco/.test(await t(p, '#cta-sub')) && /Ana Figueiredo/.test(await t(p, '#cta')));
  await p.evaluate(() => { location.hash = '#/conta/seguranca'; }); await p.waitForSelector('#cta-ses');
  confere('e a segurança mantém sair dos outros aparelhos', await p.locator('#cta-ses button', { hasText:'Sair dos outros aparelhos' }).isEnabled() && /até a atualização do banco/.test(await t(p, '#cta-ses')) && /Lista indisponível/.test(await t(p, '#cta-ia')));
  await fecha();
}
await b.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.'); process.exit(falhas ? 1 : 0);
