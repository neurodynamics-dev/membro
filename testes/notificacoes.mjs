/* As notificações (32.0): os avisos que não empilham, o aviso no aparelho,
   o empurrão da fila e o painel da fila em Administração › E-mails.
   Na 3.0, a lista que abria no sino virou a seção Avisos da Caixa
   (#/caixa/avisos), e a janela de preferências, a página #/conta/avisos.
   As regras conferidas aqui são as mesmas; o que mudou é onde se olha, e
   que cada preferência se salva na hora, sem o botão Salvar.
   Confere, com asserção de verdade (sai com código 1 se algo falhar):
     1. os avisos: cada um tem o seu ×, "apagar os lidos" apaga, e a
        conta do sino volta certa;
     2. o aparelho: ativar (a permissão, a inscrição com as chaves e o nome
        do aparelho), testar, desativar; o bloqueado e o iPhone fora do app.
        A lista não convida: ligar é na Conta, para quem procurar (2.17.1);
     3. sair da conta desliga o aparelho antes de sair;
     4. o empurrão: o portal pergunta à fila e, com o "sim", chama a
        função como portal; com o "não", não chama;
     5. o teste de e-mail entra na fila como teste, e a fila ocupada não é erro;
     6. o painel da fila diz se o agendamento chega, o que espera, e roda;
     7. o manifesto, os ícones e o service worker (o carteiro) respondem.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });

let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}

/* um navegador com o serviço de push de mentira: a permissão que se quiser
   e uma inscrição que o teste enxerga (o Chromium sem tela não tem o
   serviço de push de verdade) */
async function abrir({ hash = '#/', vp = { width:1366, height:900 }, teste = {}, permissao = 'default', ua, semPush } = {}){
  const ctx = await nav.newContext({ viewport: vp, ...(ua ? { userAgent: ua } : {}) });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stubAdmin }));
  await p.route('**/fonts.googleapis.com/**', r => r.abort());
  await p.route('**/raw.githubusercontent.com/**', r => r.abort());
  await p.addInitScript(({ teste, permissao, semPush }) => {
    window.__teste = teste;
    if (semPush){ delete window.PushManager; return; }
    window.__perm = permissao;
    Object.defineProperty(Notification, 'permission', { get: () => window.__perm, configurable: true });
    Notification.requestPermission = async () => { window.__pediu = true; if (window.__perm === 'default') window.__perm = 'granted'; return window.__perm; };
    const falsa = (opts) => ({
      endpoint: 'https://fcm.googleapis.com/fcm/send/aparelho-de-teste-123456',
      options: { applicationServerKey: opts?.applicationServerKey?.buffer || null },
      toJSON(){ return { endpoint: this.endpoint, keys: { p256dh: 'B' + 'x'.repeat(86), auth: 'a'.repeat(22) } }; },
      unsubscribe: async () => { window.__desinscreveu = true; try { localStorage.removeItem('teste.sub'); } catch(e){} window.__sub = null; return true; }
    });
    PushManager.prototype.subscribe = async function(opts){ window.__subOpts = { chave: opts.applicationServerKey?.length, visivel: opts.userVisibleOnly };
      window.__sub = falsa(opts); localStorage.setItem('teste.sub', '1'); return window.__sub; };
    PushManager.prototype.getSubscription = async function(){
      if (!window.__sub && localStorage.getItem('teste.sub')) window.__sub = falsa(null);
      return window.__sub || null; };
  }, { teste, permissao, semPush });
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(800);
  return { ctx, p, erros };
}
const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(r => r.nome === n), nome);
const invocacoes = p => p.evaluate(() => window.__invocacoes || []);
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toast .toast')].map(t => t.textContent));

/* ---------- 1. o sino ---------- */
console.log('\nOs avisos');
{
  const { ctx, p, erros } = await abrir();
  confere('o sino mostra quantos são novos', await p.textContent('#topo-avisos [data-n-avisos]') === '1');
  await p.click('#topo-avisos');
  await p.waitForSelector('#cx-avisos');
  confere('o sino abre os Avisos da Caixa', await p.evaluate(() => location.hash) === '#/caixa/avisos');
  confere('cada aviso tem o seu ×', await p.locator('#cx-avisos [data-aviso] button[aria-label="Excluir o aviso"]').count() === 2);
  confere('"Excluir lidos" aparece, porque há um lido', await p.locator('#cx-limpar').isVisible());
  confere('e a regra dos 30 dias está no (i)', /30 dias/.test(await p.locator('#cx-avisos .n-info').getAttribute('data-dica')));
  await p.locator('#cx-avisos [data-aviso="1"] button[aria-label="Excluir o aviso"]').click();
  await p.waitForTimeout(400);
  const r = await rpcs(p, 'notificacoes_limpar');
  confere('o × apaga pelo id, só aquele', r.length === 1 && JSON.stringify(r[0].p.p_ids) === '[1]', r);
  confere('e a lista continua aberta, sem o aviso', await p.locator('#cx-avisos [data-aviso]').count() === 1 && await p.evaluate(() => location.hash) === '#/caixa/avisos');
  confere('o número do sino acompanha (o não lido saiu)', await p.locator('#topo-avisos [data-n-avisos]').isHidden());
  await p.click('#cx-limpar');
  await p.waitForTimeout(400);
  const r2 = await rpcs(p, 'notificacoes_limpar');
  confere('"Excluir lidos" chama sem ids (o banco apaga os lidos da pessoa)', r2.length === 2 && !r2[1].p?.p_ids && !r2[1].p?.p_todas);
  confere('e a lista fica vazia, com o recado de sempre', await p.locator('#cx-avisos .n-vazio').count() === 1);
  confere('diz quantos saíram', (await toasts(p)).some(t => /1 aviso lido excluído/.test(t)), await toasts(p));
  confere('sem erro na página', erros.length === 0, erros);
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ hash:'#/caixa/avisos', teste: { v32: 'falta' } });
  await p.locator('#cx-avisos button[aria-label="Excluir o aviso"]').first().click();
  await p.waitForTimeout(300);
  confere('sem a 32.0, o × diz qual migração falta', (await toasts(p)).some(t => /v32_fila_e_notificacoes/.test(t)), await toasts(p));
  await ctx.close();
}

/* ---------- 2. o aparelho ---------- */
console.log('\nO aparelho');
{
  const { ctx, p, erros } = await abrir();
  confere('o carteiro (sw.js) se registra ao abrir', await p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())));
  await p.click('#topo-avisos'); await p.waitForSelector('#cx-avisos');
  confere('a lista não convida a receber no aparelho', await p.locator('#cx-avisos #pn-ativar').count() === 0
    && !(await p.textContent('#main')).includes('Notificações desligadas'));
  await p.click('#cx-avisos a[href="#/conta/avisos"]');
  await p.waitForSelector('#pn-ativar');
  confere('as preferências abrem com o aparelho e os assuntos', (await p.textContent('#main')).includes('Neste aparelho')
    && (await p.textContent('#main')).includes('Por assunto'));
  await p.click('#pn-ativar');
  await p.waitForFunction(() => document.querySelector('#pn-push')?.textContent.includes('Ligadas neste aparelho'), null, { timeout:8000 });
  confere('ativar pede a permissão do navegador', await p.evaluate(() => window.__pediu === true));
  const opts = await p.evaluate(() => window.__subOpts);
  confere('e se inscreve com a chave do servidor (65 bytes) e visível ao usuário', opts?.chave === 65 && opts?.visivel === true, opts);
  const ins = await rpcs(p, 'push_inscrever');
  confere('a inscrição vai ao banco, com as chaves e o nome do aparelho', ins.length === 1 && ins[0].p.p.endpoint.includes('fcm.googleapis.com')
    && ins[0].p.p.p256dh.length === 87 && ins[0].p.p.auth.length === 22 && /Chrome no Linux|Chrome/.test(ins[0].p.p.aparelho), ins);
  confere('e a tela diz que está ativo, e o (i) que sair da conta para os avisos', (await p.textContent('#pn-push')).includes('Ligadas neste aparelho')
    && (await p.locator('#main .n-info').evaluateAll(l => l.map(x => x.dataset.dica).join(' '))).includes('param quando você sai da conta'));
  await p.locator('#pn-push button', { hasText:'Enviar teste' }).click();
  await p.waitForTimeout(500);
  confere('o teste cria o aviso do aparelho', (await rpcs(p, 'push_teste')).length === 1);
  const inv = await invocacoes(p);
  confere('e acorda a fila como teste', inv.some(i => i.nome === 'notificar-email' && i.corpo?.origem === 'teste'), inv);
  await p.locator('#pn-push button', { hasText:'Desligar' }).click();
  await p.waitForFunction(() => document.querySelector('#pn-push')?.textContent.includes('Notificações desligadas'), null, { timeout:5000 });
  const can = await rpcs(p, 'push_cancelar');
  confere('desativar tira a inscrição do banco, pelo endereço', can.length === 1 && can[0].p.p_endpoint.includes('aparelho-de-teste'), can);
  confere('e do navegador', await p.evaluate(() => window.__desinscreveu === true));
  confere('sem erro na página', erros.length === 0, erros);
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ hash:'#/conta/avisos', permissao:'denied' });
  await p.waitForFunction(() => /bloqueadas/.test(document.querySelector('#pn-push')?.textContent || ''), null, { timeout:5000 });
  confere('permissão negada: a tela explica onde liberar', (await p.textContent('#pn-push')).includes('cadeado'));
  confere('e não oferece um botão que não vai funcionar', await p.locator('#pn-ativar').count() === 0);
  await ctx.close();
}
{
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  const { ctx, p } = await abrir({ hash:'#/conta/avisos', ua, semPush:true, vp:{ width:390, height:844 } });
  await p.waitForFunction(() => /tela de início/.test(document.querySelector('#pn-push')?.textContent || ''), null, { timeout:5000 });
  confere('no Safari do iPhone, a tela manda instalar o SOMA primeiro', (await p.textContent('#pn-push')).includes('Adicionar à Tela de Início'));
  confere('com o passo a passo do tour', await p.locator('#pn-push a[href="tour#celular"]').count() === 1);
  await ctx.close();
}

/* as preferências por assunto (2.18.0): assunto × (aparelho, e-mail) */
console.log('\nPor assunto');
{
  const { ctx, p, erros } = await abrir({ hash:'#/conta/avisos' });
  await p.waitForSelector('#pn-canais [data-cat]');
  const linhas = await p.$$eval('#pn-canais [data-cat]', l => l.map(x => ({ tipo: x.querySelector('b').textContent.trim(), push: x.querySelector('.n-chave').checked, email: x.querySelector('select').value })));
  confere('uma linha por assunto, na ordem', linhas.map(l => l.tipo).join('|')
    === 'Atividades|Bugs e melhorias|Documentos|Studio|Reporte|Agenda|Pessoal|Treinamentos|Sistema', linhas.map(l => l.tipo));
  confere('as colunas: no aparelho e por e-mail', (await p.$$eval('#pn-canais .cta-canal-t span', s => s.map(t => t.textContent.trim()).filter(Boolean))).join('|') === 'No aparelho|Por e-mail');
  confere('cada controle diz o assunto e o canal a quem não enxerga', await p.locator('#pn-canais [data-cat="agenda"] .n-chave').getAttribute('aria-label') === 'Agenda, no aparelho'
    && await p.locator('#pn-canais [data-cat="agenda"] select').getAttribute('aria-label') === 'Agenda, por e-mail');
  confere('sem escolha, o aparelho ligado e o resumo da semana', linhas.filter(l => !['Atividades','Studio'].includes(l.tipo)).every(l => l.push && l.email === 'semanal'), linhas);
  confere('a escolha salva aparece', linhas[0].email === 'instantaneo' && linhas[3].email === 'nunca' && !linhas[3].push, linhas);
  confere('o e-mail tem as quatro frequências', (await p.$$eval('#pn-canais [data-cat]:nth-child(2) option', os => os.map(o => o.value))).join('|') === 'nunca|instantaneo|diario|semanal',
    await p.$$eval('#pn-canais [data-cat]:nth-child(2) option', os => os.map(o => o.value)));
  const t = [await p.textContent('#pn-canais'), await p.locator('#main .n-info').evaluateAll(l => l.map(x => x.dataset.dica).join(' '))].join(' ');
  confere('convites e pílulas não são configuráveis: só o (i) informa', !/Convites|Pílulas/.test(linhas.map(l => l.tipo).join(' '))
    && /Convites de evento e pílulas de conhecimento chegam sempre por e-mail/.test(t));
  confere('sem travessão nem ponto médio no texto', !/ — |·/.test(t), t);
  await p.selectOption('#pn-canais [data-cat="documentos"] select', 'diario');
  await p.click('#pn-canais [data-cat="agenda"] .n-chave');
  await p.waitForFunction(() => document.querySelector('#cta-salvo')?.textContent === 'Salvo' && window.__canais?.canais?.find(c => c.categoria === 'agenda')?.push === false, null, { timeout:5000 });
  const salvo = await p.evaluate(() => window.__canais);
  const por = Object.fromEntries((salvo?.canais || []).map(c => [c.categoria, c]));
  confere('cada mudança salva na hora, e manda os nove assuntos por RPC', salvo?.canais?.length === 9, salvo);
  confere('com a frequência e o aparelho escolhidos', por.documentos?.email === 'diario' && por.agenda?.push === false
    && por.atividades?.email === 'instantaneo' && por.sistema?.email === 'semanal' && por.sistema?.push === true, por);
  await p.evaluate(() => { location.hash = '#/conta'; }); await p.waitForSelector('#cta a[href="#/conta/dados"]');
  await p.evaluate(() => { location.hash = '#/conta/avisos'; }); await p.waitForSelector('#pn-canais [data-cat]');
  confere('ao reabrir, a escolha nova está lá', await p.inputValue('#pn-canais [data-cat="documentos"] select') === 'diario'
    && !(await p.isChecked('#pn-canais [data-cat="agenda"] .n-chave')));
  await p.setViewportSize({ width:390, height:844 });
  await p.waitForTimeout(200);
  confere('no celular, cabe sem rolar de lado', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  confere('e cada controle leva o seu nome à vista', await p.locator('#pn-canais [data-cat="agenda"] .cta-rot').first().isVisible());
  confere('sem erro na página', erros.length === 0, erros);
  /* o banco recusou: a tela volta ao que está guardado e diz */
  await p.evaluate(() => { const r = sb.rpc; sb.rpc = (n, a) => n === 'notificacao_canais_salvar' ? Promise.resolve({ data:null, error:{ message:'fora do ar' } }) : r(n, a); });
  await p.selectOption('#pn-canais [data-cat="documentos"] select', 'nunca'); await p.waitForTimeout(400);
  confere('se não salvou, a escolha volta e a tela avisa', await p.inputValue('#pn-canais [data-cat="documentos"] select') === 'diario' && (await toasts(p)).length > 0, await toasts(p));
  await ctx.close();
}

/* os outros aparelhos da mesma conta: aparecem e saem pelo Remover */
{
  const { ctx, p, erros } = await abrir({ hash:'#/conta/avisos', teste:{ outroAparelho:true } });
  await p.waitForSelector('#pn-ativar');
  await p.click('#pn-ativar');
  await p.waitForFunction(() => document.querySelector('#pn-aps')?.textContent.includes('Safari no iPhone'), null, { timeout:8000 });
  const t = await p.textContent('#pn-aps');
  confere('os outros aparelhos da conta aparecem, sem o deste', t.includes('Outros aparelhos') && t.includes('Safari no iPhone')
    && await p.locator('#pn-aps .n-item').count() === 1, t);
  await p.locator('#pn-aps .n-item button', { hasText:'Remover' }).click();
  await p.waitForTimeout(700);
  const can = await rpcs(p, 'push_cancelar');
  confere('remover cancela aquele aparelho, pelo id', can.length === 1 && can[0].p.p_id === 'ap-velho' && can[0].p.p_endpoint === null, can);
  confere('e ele sai da lista', await p.locator('#pn-aps .n-item').count() === 0);
  confere('sem erro na página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 3. sair desliga o aparelho ---------- */
console.log('\nSair');
{
  const { ctx, p } = await abrir();
  /* sair recarrega a página: o que aconteceu antes fica anotado no localStorage */
  await p.evaluate(() => {
    localStorage.setItem('teste.sub', '1');
    const rpc = sb.rpc;
    sb.rpc = async (n, a) => { if (n === 'push_cancelar') localStorage.setItem('teste.cancelou', JSON.stringify(a)); return rpc(n, a); };
    sb.auth.signOut = async () => { localStorage.setItem('teste.saiu', localStorage.getItem('teste.sub') ? 'antes' : 'depois'); };
  });
  await p.evaluate(() => { setTimeout(() => sair(), 0); });
  await p.waitForTimeout(1500);
  await p.waitForLoadState('domcontentloaded');
  const r = await p.evaluate(() => ({ cancelou: JSON.parse(localStorage.getItem('teste.cancelou') || 'null'),
    sub: localStorage.getItem('teste.sub'), saiu: localStorage.getItem('teste.saiu') }));
  confere('sair tira a inscrição deste aparelho do banco', r.cancelou?.p_endpoint?.includes('aparelho-de-teste'), r);
  confere('desinscreve o navegador', r.sub === null);
  confere('e só então sai da conta', r.saiu === 'depois', r);
  await ctx.close();
}

/* ---------- 4. o empurrão da fila ---------- */
console.log('\nO empurrão');
{
  const { ctx, p, erros } = await abrir();
  await p.waitForTimeout(6800);
  confere('o portal aberto pergunta à fila se ela está parada', (await rpcs(p, 'fila_empurrar')).length >= 1);
  const inv = await invocacoes(p);
  confere('com o "sim", chama a função como portal', inv.some(i => i.nome === 'notificar-email' && i.corpo?.origem === 'portal'), inv);
  confere('sem erro na página', erros.length === 0, erros);
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ teste: { empurrar:false } });
  await p.waitForTimeout(6800);
  confere('com o "não" (o agendamento em dia), ninguém chama a função',
    (await rpcs(p, 'fila_empurrar')).length >= 1 && !(await invocacoes(p)).some(i => i.corpo?.origem === 'portal'));
  await ctx.close();
}

/* ---------- 5. o teste de e-mail ---------- */
console.log('\nO teste de e-mail');
{
  const { ctx, p } = await abrir({ hash:'#/conta/avisos', teste: { fn:'ocupada' } });
  await p.waitForSelector('#pn-tbtn');
  await p.click('#pn-tbtn');
  await p.waitForFunction(() => /passando agora/.test(document.querySelector('#pn-teste')?.textContent || ''), null, { timeout:5000 });
  confere('com outra passada rodando, o teste avisa que entra nela (não é erro)',
    !(await p.locator('#pn-teste .n-nota.erro').count()), await p.textContent('#pn-teste'));
  const inv = await invocacoes(p);
  confere('e a função é chamada como teste', inv.some(i => i.corpo?.origem === 'teste'), inv);
  await ctx.close();
}

/* ---------- 6. o painel da fila ---------- */
console.log('\nO painel da fila');
for (const [fila, espera, nome] of [
  [undefined, 'Última passada do agendamento', 'com o agendamento em dia, diz quando foi a última passada'],
  ['parada', 'As passadas do agendamento não chegam à função', 'agendado mas sem chegar: aponta a verificação de JWT'],
  ['sem_cron', 'Agendamento automático desligado', 'sem o Cron: diz como ligar']]){
  const { ctx, p, erros } = await abrir({ hash:'#/admin/emails/programados', teste: fila ? { fila } : {} });
  await p.waitForFunction(() => !document.querySelector('#ml-fila .carregando'), null, { timeout:8000 });
  const t = await p.textContent('#ml-fila');
  confere(nome, t.includes(espera), t.slice(0, 200));
  if (!fila){
    confere('conta o que espera em cada fila', /3\s*avisos do sino/.test(t) && /2\s*programados vencidos/.test(t), t);
    await p.click('#ml-rodar');
    await p.waitForTimeout(600);
    confere('"Processar a fila agora" chama a função e diz o que saiu', (await invocacoes(p)).some(i => i.corpo?.origem === 'teste')
      && (await toasts(p)).some(x => /Fila processada/.test(x)), await toasts(p));
  }
  if (fila === 'parada') confere('com o último erro', t.includes('401 Invalid JWT'));
  confere('sem erro na página', erros.length === 0, erros);
  await ctx.close();
}


/* ---------- 7. o app instalável ---------- */
console.log('\nO app');
{
  const { ctx, p } = await abrir();
  const m = await p.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href');
    const j = await (await fetch(href)).json();
    const icones = await Promise.all(j.icons.map(async i => [i.src, (await fetch(i.src)).status]));
    return { href, j, icones, titulo: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content,
      toque: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'),
      toqueOk: (await fetch(document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'))).status,
      selo: (await fetch('icone-badge.png')).status, sw: (await fetch('sw.js')).status };
  });
  confere('o portal aponta o manifesto', m.href === 'manifest.webmanifest');
  confere('o app se chama SOMA e abre em tela cheia, no início', m.j.short_name === 'SOMA' && m.j.display === 'standalone' && m.j.start_url === './');
  confere('os ícones de 192 e 512 (e o de máscara) existem', m.icones.length === 3 && m.icones.every(([, s]) => s === 200)
    && m.j.icons.some(i => i.purpose === 'maskable'), m.icones);
  confere('no iPhone, o nome e o ícone da tela de início', m.titulo === 'SOMA' && m.toque === 'icone-180.png' && m.toqueOk === 200);
  confere('o selo das notificações e o carteiro respondem', m.selo === 200 && m.sw === 200);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.');
process.exitCode = falhas ? 1 : 0;
