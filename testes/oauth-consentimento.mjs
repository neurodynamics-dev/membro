/* oauth/consent/: o consentimento dos conectores de IA (o Muse e outros
   clientes MCP). Sem rede e sem Supabase: a supabase-js de verdade contra o
   Auth de mentira de auth-falso.js, com o servidor OAuth respondido aqui.
   O login saiu desta página: quem não tem sessão passa pela entrada única
   (testes/entrar.mjs) e volta para o mesmo pedido, então aqui se confere a
   ida, com o endereço de volta, e o que se vê depois.
   CAPTURAS=<pasta> grava as telas em 1440 e 390. */
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AuthFalso, CORS } from './auth-falso.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..'), M = 'https://membro.neurodynamics.dev', PAG = `${M}/oauth/consent/`;
const CHAVE = 'sb-rxzmkyjttzzpwtodqkve-auth-token', MUSE = 'https://agent.meta.ai/api/hatch/oauth/callback';
const TIPO = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.woff2':'font/woff2' };
const nav = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}

async function abrir(q, { logado = true, totp = false, ativa = true, rpc = {}, largura = 1440, altura = 900, semVolta, volta = MUSE, nome = 'Muse' } = {}){
  const auth = new AuthFalso(), ana = auth.conta({ email:'ana@neurodynamics.dev', totp });
  Object.assign(auth.rpc, { conta_ativa:ativa, email_rascunho_pode:false, studio_pode_acessar:false, conta_situacao:{ status:'ok' }, ...rpc });
  let conectados = [{ client:{ id:'cli-1', name:'Muse' }, scopes:['email'], granted_at:'2026-12-10T12:00:00Z' }];
  const decisao = (corpo) => semVolta ? {} : { redirect_url:`${volta}?${corpo.action === 'approve' ? 'code=c1' : 'error=access_denied'}&state=s` };
  auth.funcoes = { '/oauth/authorizations/velho':({ erro }) => erro(404, 'oauth_authorization_not_found', 'authorization not found'),
    '/oauth/authorizations/ja':() => ({ status:200, corpo:{ redirect_url:`${MUSE}?code=c0&state=s` } }),
    '/oauth/authorizations/a1':() => ({ status:200, corpo:{ authorization_id:'a1', redirect_uri:volta, client:{ id:'cli-1', name:nome }, user:{ id:ana.id, email:ana.email }, scope:'openid email' } }),
    '/oauth/authorizations/a1/consent':({ corpo }) => ({ status:200, corpo:decisao(corpo) }),
    '/user/oauth/grants':({ metodo, q }) => { if (metodo === 'DELETE') { conectados = conectados.filter(g => g.client.id !== q.client_id); return { status:204 }; } return { status:200, corpo:conectados }; } };
  const ctx = await nav.newContext({ viewport:{ width:largura, height:altura }, locale:'pt-BR', reducedMotion:'reduce' }); ctx.setDefaultTimeout(6000);
  await ctx.route('**/*', async r => {
    const req = r.request(), u = new URL(req.url());
    if (u.host.endsWith('supabase.co')) { const x = await auth.responder({ metodo:req.method(), url:req.url(), corpo:req.postData(), cabecalhos:req.headers() }); return r.fulfill({ status:x.status, headers:{ ...CORS }, contentType:'application/json', body:x.corpo === undefined ? '' : JSON.stringify(x.corpo) }); }
    if (u.origin !== M) return r.fulfill({ contentType:'text/html', body:`<title>${u.host}</title>` });
    const f = join(RAIZ, u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname);
    return existsSync(f) ? r.fulfill({ contentType:TIPO[extname(f)] || 'text/plain', body:readFileSync(f) }) : r.fulfill({ status:404, body:'' });
  });
  const p = await ctx.newPage(), erros = [];
  p.on('pageerror', e => erros.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/status of 40[34]/.test(m.text())) erros.push(m.text()); });
  if (logado) await p.addInitScript(([k, v]) => { if (!sessionStorage.posto) { sessionStorage.posto = 1; localStorage.setItem(k, v); } }, [CHAVE, JSON.stringify(auth.abrir(ana))]);
  await p.goto(PAG + q);
  return { ctx, p, erros, auth, ana };
}
const titulo = (p, t) => p.locator('h1', { hasText:t }).waitFor().then(() => true, () => p.locator('h1').innerText());
const bt = (p, n) => p.getByRole('button', { name:n });
const secao = (p, t) => p.locator('h2', { hasText:t }).locator('xpath=following-sibling::ul[1]').locator('li');
async function fechar({ ctx, erros }){ confere('sem erro de página nem de console', erros.length === 0, erros); await ctx.close(); }

try {
  console.log('Sem sessão: passa pela entrada e volta para o pedido');
  {
    const t = await abrir('?authorization_id=a1', { logado:false }), { p, auth, ana } = t;
    await p.waitForURL(/\/auth\/entrar\//);
    confere('vai para a entrada antes de mostrar o pedido', auth.vezes('/auth/v1/oauth') === 0);
    confere('com o pedido no endereço de volta', new URL(p.url()).searchParams.get('voltar') === `${PAG}?authorization_id=a1`, p.url());
    await p.getByLabel('E-mail').fill(ana.email); await p.getByLabel('Senha', { exact:true }).fill(ana.senha); await bt(p, /^Entrar$/).click();
    confere('depois de entrar, vê o pedido', await titulo(p, 'Conectar Muse ao SOMA') === true && p.url().endsWith('?authorization_id=a1'));
    confere('mostra o que ele vai ler', await secao(p, 'Leitura').count() === 13 && (await secao(p, 'Leitura').allTextContents()).some(x => /Quem está no LABBIO agora/.test(x)));
    confere('mostra o que ele vai fazer', await secao(p, 'Ações em seu nome').count() === 7);
    confere('e o que ele não pode', /Enviar e-mails[\s\S]*Aprovar ou recusar solicitações/.test((await secao(p, 'Não incluído no conector').allInnerTexts()).join('\n')));
    confere('sem e-mail nem peças para quem não é do NRO_LEADERSHIP nem do Studio', !/e-mail|peças/.test((await secao(p, 'Ações em seu nome').allInnerTexts()).join()));
    const tudo = await p.locator('#passo').innerText();
    confere('diz para onde volta, e que o nome não é prova', /agent\.meta\.ai/.test(await p.locator('.hint').innerText()) && /nome é o que o aplicativo informou/.test(tudo));
    confere('diz que fica marcado via o conector', /via Muse/.test(tudo));
    confere('diz como desfazer', /Aplicativos conectados/.test(tudo));
    await fechar(t);
  }

  console.log('Agente com nome');
  {
    const t = await abrir('?authorization_id=a1', { rpc:{ conector_pedido:{ status:'ok', agente:{ nome:'Editais', para_que:'Encontrar editais' } } } }), { p } = t;
    confere('o título diz qual agente', await titulo(p, 'Conectar Muse como Editais') === true); confere('e a marca é a dele', /via Editais/.test(await p.locator('#passo').innerText()));
    await fechar(t);
    const u = await abrir('?authorization_id=a1', { rpc:{ conector_pedido:{ status:'agente_de_outra_pessoa' } } });
    confere('agente de outra pessoa: não permite', await titulo(u.p, 'Agente indisponível') === true && await u.p.getByRole('button', { name:'Permitir' }).count() === 0);
    await fechar(u);
  }

  console.log('Liderança com Studio, e o responsável');
  {
    const t = await abrir('?authorization_id=a1', { rpc:{ email_rascunho_pode:true, studio_pode_acessar:true, feed_pode_propor:true } }), { p } = t;
    await titulo(p, 'Conectar Muse');
    const faz = (await secao(p, 'Ações em seu nome').allInnerTexts()).join();
    confere('lista o e-mail e a arte', await secao(p, 'Ações em seu nome').count() === 10 && faz.includes('sem enviar') && faz.includes('Studio') && faz.includes('mesa editorial'), faz);
    confere('diz quem responde por ele', /registrado em seu nome, para uso geral\. Quem permite responde/.test(await p.locator('#passo').innerText()));
    await fechar(t);
  }

  console.log('Com sessão: permitir');
  {
    const t = await abrir('?authorization_id=a1'), { p, auth } = t; await titulo(p, 'Conectar Muse');
    confere('quem entrou', /ana@neurodynamics\.dev/.test(await p.locator('.nota').innerText()));
    await bt(p, 'Permitir').click(); await p.waitForURL(/agent\.meta\.ai/);
    confere('voltou ao aplicativo com o código', p.url().includes('code=c1'), p.url());
    confere('sem a migração, nem oferece o modo só leitura', auth.vezes('/rest/v1/rpc/conector_preferencias_salvar') === 0);
    confere('aprovou o pedido certo, uma vez', auth.vezes('/auth/v1/oauth/authorizations/a1/consent') === 1 && auth.ultimo('/auth/v1/oauth/authorizations/a1/consent').corpo.action === 'approve');
    await t.ctx.close();
  }
  {
    const t = await abrir('?authorization_id=a1', { semVolta:true }), { p } = t; await titulo(p, 'Conectar Muse'); await bt(p, 'Permitir').click();
    await p.locator('#aviso-pe .n-nota').waitFor(); confere('sem endereço de volta: diz que acabou', /Pode fechar esta aba/.test(await p.locator('#aviso-pe').innerText())); await fechar(t);
  }

  console.log('Só leitura');
  for (const falha of [false, true]) {
    const t = await abrir('?authorization_id=a1', { rpc:{ conector_preferencias_minhas:{ status:'ok', conectores:[] }, conector_preferencias_salvar:{ status:falha ? 'so_no_portal' : 'ok' } } }), { p, auth } = t; await titulo(p, 'Conectar Muse');
    await p.locator('#so-leitura').check();
    if (process.env.CAPTURAS && !falha) await p.screenshot({ path:`${process.env.CAPTURAS}/consentimento.png`, fullPage:true });
    await bt(p, 'Permitir').click();
    if (falha) { await p.locator('#aviso-pe .n-nota').waitFor(); confere('não salvou o modo: não permite', auth.vezes('/auth/v1/oauth/authorizations/a1/consent') === 0 && /não foi salvo/.test(await p.locator('#aviso-pe').innerText())); }
    else { await p.waitForURL(/code=c1/); confere('salva o modo antes de permitir', JSON.stringify(auth.ultimo('/rest/v1/rpc/conector_preferencias_salvar').corpo.p) === '{"conector_id":"cli-1","so_leitura":true}', auth.ultimo('/rest/v1/rpc/conector_preferencias_salvar')?.corpo); }
    await t.ctx.close();
  }

  console.log('Segunda etapa ligada, sessão só com a senha');
  {
    const t = await abrir('?authorization_id=a1', { totp:true }), { p, auth } = t; await titulo(p, 'Conectar Muse'); await bt(p, 'Permitir').click();
    await p.waitForURL(/\/auth\/entrar\//); confere('pede o código antes de permitir', auth.vezes('/auth/v1/oauth/authorizations/a1/consent') === 0 && await titulo(p, 'Código de verificação') === true);
    await p.locator('#codigo').fill('246810'); await titulo(p, 'Conectar Muse'); await bt(p, 'Permitir').click();
    confere('com o código, permite', await p.waitForURL(/code=c1/).then(() => true, () => p.url()) === true); await t.ctx.close();
  }

  console.log('Recusar');
  {
    const t = await abrir('?authorization_id=a1', { totp:true }), { p } = t; await titulo(p, 'Conectar Muse'); await bt(p, 'Recusar').click(); await p.waitForURL(/agent\.meta\.ai/);
    confere('volta com access_denied, sem pedir código', p.url().includes('error=access_denied'), p.url()); await t.ctx.close();
  }

  console.log('Endereço de volta que é código, e nome com marcação');
  {
    const t = await abrir('?authorization_id=a1', { volta:'javascript:window.mau=1//', nome:'<img src=x onerror=mau=1>' }), { p } = t; await titulo(p, 'ao SOMA');
    confere('o nome aparece como texto', await p.locator('h1 img').count() === 0); await bt(p, 'Recusar').click();
    confere('não abre', await titulo(p, 'Endereço de volta inseguro') === true && await p.evaluate(() => window.mau) === undefined); await fechar(t);
  }

  console.log('Conta bloqueada');
  {
    const t = await abrir('?authorization_id=a1', { ativa:false }), { p } = t; await titulo(p, 'Conectar Muse');
    confere('não oferece permitir', await bt(p, 'Permitir').count() === 0);
    confere('explica', /não pode conectar aplicativos/.test(await p.locator('.n-nota').innerText()));
    confere('só recusar', await bt(p, 'Recusar').count() === 1);
    await fechar(t);
  }

  console.log('Pedido vencido e pedido já aprovado');
  {
    const t = await abrir('?authorization_id=velho'), { p } = t;
    confere('pedido vencido: diz o que fazer', await titulo(p, 'Solicitação vencida') === true && /comece a conexão de novo/.test(await p.locator('.hint').innerText())); await fechar(t);
    const t2 = await abrir('?authorization_id=ja'); confere('já aprovado: volta direto', await t2.p.waitForURL(/code=c0/).then(() => true, () => t2.p.url()) === true); await t2.ctx.close();
  }

  console.log('Aplicativos conectados (sem authorization_id)');
  {
    const t = await abrir(''), { p, auth } = t; await titulo(p, 'Aplicativos conectados');
    confere('lista o Muse, com a data', /Muse[\s\S]*10\/12\/2026/.test(await p.locator('.cs-linha').innerText()));
    await bt(p, 'Revogar Muse').click(); await p.getByText('Aplicativo desconectado.').first().waitFor();
    confere('revoga pelo client id', auth.pedidos.find(x => x.metodo === 'DELETE')?.busca.client_id === 'cli-1');
    confere('some da lista, e o vazio cabe numa linha', await p.locator('.cs-linha').count() === 0 && await p.locator('.hint').innerText() === 'Nenhum aplicativo conectado.');
    await fechar(t);
  }

  console.log('Trocar de conta');
  {
    const t = await abrir('?authorization_id=a1'), { p, auth, ana } = t; await titulo(p, 'Conectar Muse'); auth.abrir(ana); await bt(p, 'Usar outra conta').click(); await p.waitForURL(/\/auth\/entrar\//);
    confere('sai daqui e volta à entrada, com o pedido', new URL(p.url()).searchParams.get('voltar')?.includes('authorization_id=a1'));
    confere('os outros aparelhos e conectores continuam', auth.sessoes.size === 1); await t.ctx.close();
  }

  console.log('As telas');
  for (const [largura, altura] of [[1440, 900], [390, 844]]) for (const [k, q] of [['pedido', '?authorization_id=a1'], ['conectados', '']]) {
    const t = await abrir(q, { largura, altura }), { p } = t; await titulo(p, q ? 'Conectar Muse' : 'Aplicativos'); await p.evaluate(() => document.fonts.ready);
    confere(`${k} em ${largura}: sem rolagem lateral`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.CAPTURAS) await p.screenshot({ path:join(process.env.CAPTURAS, `consent-${k}-${largura}.png`), fullPage:true });
    await fechar(t);
  }
} finally {
  await nav.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo certo');
process.exit(falhas ? 1 : 0);
