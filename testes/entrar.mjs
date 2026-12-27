/* auth/entrar/: a entrada única da equipe. Sem rede e sem servidor: o
   Playwright responde por membro., projects. e pelo Supabase, com os
   arquivos daqui, a supabase-js de verdade e o Auth de mentira de
   auth-falso.js. A sessão compartilhada (modo cookie) é ligada na hora de
   servir a biblioteca; o modo de fábrica (local) tem o seu caso.
   CAPTURAS=<pasta> grava as telas em 1440 e 390. */
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AuthFalso, CORS } from './auth-falso.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = 'https://membro.neurodynamics.dev', P = 'https://projects.neurodynamics.dev', ENTRADA = `${M}/auth/entrar/`;
const TIPO = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.woff2':'font/woff2' };
const CONVITE = 'a'.repeat(64);
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });

let falhas = 0, auth;
const confere = (nome, ok, detalhe) => { console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`); if (!ok) falhas++; };
const erros = [];

function novo(op = {}) {
  auth = new AuthFalso(op);
  const ana = auth.conta({ email:'ana@neurodynamics.dev', meta:{ nome:'Ana Lima' } }), bruno = auth.conta({ email:'bruno@neurodynamics.dev', totp:true });
  Object.assign(auth.rpc, { conta_situacao:{ status:'ok', pedido:null, recusa:null, contatos:[] },
    convite_ler:({ p_token }) => p_token === CONVITE ? { status:'ok', nome:'Caio Reis', email:'c***@neurodynamics.dev', vence_em:'2027-01-01' } : { status:p_token === 'velho' ? 'vencido' : 'invalido' },
    convite_aceitar:(b, c) => c?.email === 'caio@neurodynamics.dev' ? { status:'ok', registro:12 } : { status:'outro_email' } });
  return { ana, bruno };
}
async function navegador({ largura = 1440, altura = 900, modo = 'cookie', ...op } = {}) {
  const c = await nav.newContext({ viewport:{ width:largura, height:altura }, locale:'pt-BR', reducedMotion:'reduce', ...op }); c.setDefaultTimeout(6000);
  await c.route('**/*', async r => {
    const q = r.request(), u = new URL(q.url());
    if (u.host.endsWith('supabase.co')) {
      const x = await auth.responder({ metodo:q.method(), url:q.url(), corpo:q.postData(), cabecalhos:q.headers() });
      return r.fulfill({ status:x.status, headers:{ ...CORS, ...(x.cabecalhos || {}) }, contentType:'application/json', body:x.corpo === undefined ? '' : JSON.stringify(x.corpo) });
    }
    if (u.origin !== M) return r.fulfill({ contentType:'text/html', body:`<title>${u.host}</title>` });
    const f = join(RAIZ, u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname);
    if (u.pathname === '/') return r.fulfill({ contentType:'text/html', body:'<title>SOMA</title>' });
    if (!existsSync(f)) return r.fulfill({ status:404, body:'' });
    let corpo = readFileSync(f); if (f.endsWith('nro-sso.js')) corpo = corpo.toString().replace("modo: 'local'", `modo: '${modo}'`);
    return r.fulfill({ contentType:TIPO[extname(f)] || 'text/plain', body:corpo });
  });
  return c;
}
async function abrir(ctx, busca = '') { const p = ctx.pages()[0] || await ctx.newPage(); if (!p.ouvindo) { p.ouvindo = true; p.on('pageerror', e => erros.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d|status of 503/.test(m.text())) erros.push(m.text()); }); } await p.goto(ENTRADA + busca); return p; }
const titulo = p => p.locator('h1').innerText();
const passo = (p, t) => p.locator('h1', { hasText:t }).waitFor().then(() => true, async () => titulo(p));
const bt = (p, n) => p.getByRole('button', { name:n });
const entrar = async (p, e, s = 'senha-de-teste') => { await p.getByLabel('E-mail').fill(e); await p.getByLabel('Senha', { exact:true }).fill(s); await bt(p, /^Entrar$/).click(); };
const cookies = async c => (await c.cookies(M)).filter(x => /^__Secure-nro-sso\.\d$/.test(x.name));
const chegou = (p, u) => p.waitForURL(u).then(() => true, () => p.url());
const esconde = b => new URLSearchParams(b).toString();
async function caso(nome, fn, op) { console.log(nome); const g = novo(op?.auth); const ctx = await navegador(op); try { await fn(ctx, g); } catch (e) { confere(`${nome}: ${e.message.split('\n')[0]}`, false); } finally { await ctx.close(); } }

try {
  await caso('Vindo do Studio', async ctx => {
    const p = await abrir(ctx, `?voltar=${encodeURIComponent('https://studio.neurodynamics.dev/')}`);
    confere('a entrada reconhece o Studio', await p.locator('.hint').innerText() === 'Para continuar no Studio.' && /ui\/marca\/studio\.svg$/.test(await p.locator('#marca').getAttribute('src')));
  });
  await caso('Senha', async (ctx, { ana }) => {
    const p = await abrir(ctx, `?voltar=${encodeURIComponent(P + '/#/t/EQU-7')}`);
    confere('diz para onde a pessoa volta, com a assinatura de lá', await p.locator('.hint').innerText() === 'Para continuar no Projects.' && await p.locator('#marca').getAttribute('alt') === 'NeuroDynamics Projects');
    confere('o foco começa no e-mail', await p.evaluate(() => document.activeElement.id) === 'email');
    confere('o gerenciador de senhas reconhece os campos', await p.evaluate(() => [email.autocomplete, senha.autocomplete, email.form === senha.form].join()) === 'username webauthn,current-password,true');
    await bt(p, /^Entrar$/).click();
    confere('vazio: diz o que falta e leva ao campo', await p.locator('#email-er').innerText() === 'Informe o e-mail.' && await p.locator('#email').getAttribute('aria-invalid') === 'true');
    await p.getByLabel('E-mail').fill('ana'); await bt(p, /^Entrar$/).click();
    confere('e-mail pela metade: dá o exemplo', /Falta uma parte/.test(await p.locator('#email-er').innerText()));
    await entrar(p, ana.email, 'errada'); await p.locator('#senha-er:not(:empty)').waitFor();
    confere('senha errada: não diz qual dos dois está errado', /^E-mail ou senha não conferem/.test(await p.locator('#senha-er').innerText()));
    await bt(p, 'Mostrar a senha').click(); confere('mostrar a senha', await p.locator('#senha').getAttribute('type') === 'text');
    auth.fora = true; await entrar(p, ana.email); await p.locator('#aviso-pe .n-nota').waitFor();
    confere('servidor fora: diz isso, e não que a senha está errada', /não respondeu/.test(await p.locator('#aviso-pe').innerText()) && await p.locator('#senha-er').innerText() === ''); auth.fora = false;
    await p.locator('#senha').press('Enter');
    confere('certa, com Enter: volta à tarefa no Projects', await chegou(p, `${P}/#/t/EQU-7`) === true);
    confere('com a sessão no cookie do domínio', (await cookies(ctx)).length === 1);
  });

  await caso('Destino que não é da equipe', async (ctx, { ana }) => {
    const p = await abrir(ctx, `?voltar=${encodeURIComponent('https://neurodynamics.dev.evil.com/')}`);
    confere('é ignorado, e some do endereço', !p.url().includes('evil')); await entrar(p, ana.email);
    confere('vai ao SOMA', await chegou(p, `${M}/`) === true);
  });

  await caso('Aparelho de uso comum', async (ctx, { ana }) => {
    const p = await abrir(ctx); await p.getByLabel('Manter conectado').uncheck(); await entrar(p, ana.email); await chegou(p, `${M}/`);
    confere('o cookie termina com o navegador', (await cookies(ctx))[0]?.expires === -1);
  });

  await caso('Segunda etapa', async (ctx, { bruno }) => {
    const p = await abrir(ctx); await entrar(p, bruno.email);
    confere('pede o código', await passo(p, 'Código de verificação') === true);
    confere('até lá, nenhuma plataforma vê a sessão', (await cookies(ctx)).length === 0);
    confere('campo de código para o teclado e o celular', await p.evaluate(() => [codigo.inputMode, codigo.autocomplete, document.activeElement.id].join()) === 'numeric,one-time-code,codigo');
    await p.locator('#codigo').fill('111111'); await p.locator('#codigo-er:not(:empty)').waitFor();
    confere('código errado: ensina', /hora do celular/.test(await p.locator('#codigo-er').innerText()));
    await bt(p, 'Perdi o aparelho').click(); confere('sem o aparelho: diz quem resolve', await passo(p, 'Aparelho perdido') === true && /Depto\. de Pessoal/.test(await p.locator('.hint').innerText()));
    await bt(p, 'Voltar').click(); await p.locator('#codigo').fill('246810');
    confere('seis números certos bastam, sem apertar o botão', await chegou(p, `${M}/`) === true && (await cookies(ctx)).length === 1);
  });

  await caso('Recarregar no meio da segunda etapa', async (ctx, { bruno }) => {
    const p = await abrir(ctx); await entrar(p, bruno.email); await passo(p, 'Código de verificação'); await p.reload();
    confere('começa de novo: a senha sozinha não deixa rastro', await passo(p, 'Entrar') === true && await p.evaluate(() => !Object.values(localStorage).join().includes('access_token')));
  });

  await caso('Ato crítico: a plataforma pede o nível', async (ctx, { ana, bruno }) => {
    const p = await abrir(ctx); await entrar(p, ana.email); await chegou(p, `${M}/`);
    const v = `?nivel=aal2&voltar=${encodeURIComponent(M + '/#/conta/seguranca')}`; await abrir(ctx, v);
    confere('sem segunda etapa: ensina a ligar', await passo(p, 'Ligar segunda etapa') === true && await p.locator('.ent-qr').evaluate(async i => { await i.decode(); return i.naturalWidth > 0; }));
    confere('a chave por escrito, para quem não tem câmera', (await p.locator('.ent-chave').innerText()) === 'JBSW Y3DP EHPK 3PXP');
    await bt(p, /^Ligar segunda etapa$/).click(); confere('sem código: avisa', /6 números/.test(await p.locator('#codigo-er').innerText()));
    await p.locator('#codigo').fill('246810'); await bt(p, /^Ligar segunda etapa$/).click();
    confere('ligada, volta para onde estava', await chegou(p, `${M}/#/conta/seguranca`) === true && ana.factors.filter(f => f.status === 'verified').length === 1);
    await ctx.clearCookies(); await abrir(ctx); await entrar(p, bruno.email); await p.locator('#codigo').fill('246810'); await chegou(p, `${M}/`);
    await abrir(ctx, v); confere('o código recente ainda vale', await chegou(p, `${M}/#/conta/seguranca`) === true);
    await abrir(ctx, v); confere('a plataforma recusou assim mesmo: pede um código novo', await passo(p, 'Código de verificação') === true);
    await bt(p, 'Voltar sem confirmar').click(); confere('dá para desistir', await chegou(p, `${M}/#/conta/seguranca`) === true);
    await ctx.clearCookies(); auth.atraso = 2000; await abrir(ctx, '?x=9'); await entrar(p, bruno.email); await p.locator('#codigo').fill('246810'); await chegou(p, `${M}/`); auth.atraso = 0;
    await abrir(ctx, v); confere('o código de meia hora atrás não vale', await passo(p, 'Código de verificação') === true); await p.locator('#codigo').fill('246810'); confere('o novo, sim', await chegou(p, `${M}/#/conta/seguranca`) === true);
  });

  await caso('Já entrou', async (ctx, { ana, bruno }) => {
    const p = await abrir(ctx); await entrar(p, ana.email); await chegou(p, `${M}/`); await abrir(ctx);
    confere('mostra quem é e oferece continuar', await passo(p, 'Conta conectada') === true && /Ana Lima.*ana@/.test(await p.locator('.hint').innerText()) && await bt(p, 'Continuar no SOMA').count() === 1);
    await abrir(ctx, `?voltar=${encodeURIComponent(P + '/')}`); confere('com destino, vai direto', await chegou(p, `${P}/`) === true);
    await abrir(ctx, `?voltar=${encodeURIComponent(P + '/')}`);
    confere('a plataforma devolveu em seguida: para, em vez de girar', await passo(p, 'Conta conectada') === true && /logo em seguida/.test(await p.locator('.n-nota').innerText()));
    await bt(p, 'Usar outra conta').click(); await passo(p, 'Entrar');
    confere('outra conta: a primeira sai de verdade', auth.sessoes.size === 0 && (await cookies(ctx)).length === 0); await entrar(p, bruno.email); await passo(p, 'Código de verificação');
  });

  await caso('Sessão encerrada no servidor', async (ctx, { ana }) => {
    const p = await abrir(ctx); await entrar(p, ana.email); await chegou(p, `${M}/`); auth.sessoes.clear(); await abrir(ctx, `?voltar=${encodeURIComponent(P + '/')}`);
    confere('confere antes de mandar de volta, e pede para entrar', await passo(p, 'Entrar') === true && /Sessão expirada/.test(await p.locator('.n-nota').innerText()) && (await cookies(ctx)).length === 0);
  });

  await caso('Convite', async (ctx) => {
    auth.semConfirmar = true; const p = await abrir(ctx, `#convite=${CONVITE}`);
    confere('chama pelo nome, com o e-mail mascarado', await passo(p, 'Criar conta') === true && /Caio.*c\*\*\*@neurodynamics\.dev/.test(await p.locator('.hint').innerText()));
    confere('o convite não vai ao servidor da página', !p.url().split('#')[0].includes(CONVITE));
    await p.getByLabel('E-mail').fill('zeca@neurodynamics.dev'); await p.getByLabel('Senha', { exact:true }).fill('uma frase bem curta'); await bt(p, 'Criar conta').click();
    confere('outro e-mail: avisa antes de criar a conta', /O convite foi para c\*\*\*/.test(await p.locator('#email-er').innerText()) && auth.vezes('/auth/v1/signup') === 0);
    await p.getByLabel('E-mail').fill('caio@neurodynamics.dev'); await p.getByLabel('Senha', { exact:true }).fill('curta'); await bt(p, 'Criar conta').click();
    confere('senha curta: diz quanto falta', /Faltam 7 caracteres/.test(await p.locator('#nova-er').innerText()));
    await p.getByLabel('Senha', { exact:true }).fill('uma frase bem curta'); await bt(p, 'Criar conta').click();
    confere('cria, liga à ficha e abre', await chegou(p, `${M}/`) === true && auth.vezes('/rest/v1/rpc/convite_aceitar') === 1);
  });
  await caso('Convite com confirmação do e-mail e com conta que já existe', async (ctx, { ana }) => {
    const p = await abrir(ctx, `#convite=${CONVITE}`); await p.getByLabel('E-mail').fill('caio@neurodynamics.dev'); await p.getByLabel('Senha', { exact:true }).fill('uma frase bem curta'); await bt(p, 'Criar conta').click();
    confere('pede para confirmar o e-mail', await passo(p, 'Confirmação do e-mail') === true); await p.locator('#codigo').fill('123456'); await bt(p, 'Continuar').click();
    confere('com o código, liga o convite', await chegou(p, `${M}/`) === true && auth.vezes('/rest/v1/rpc/convite_aceitar') === 1);
    await ctx.clearCookies(); await abrir(ctx, `?x=1#convite=${CONVITE}`); await passo(p, 'Criar conta'); await bt(p, 'Já tenho conta').click(); await entrar(p, ana.email);
    confere('convite de outra pessoa: explica, sem ligar', await passo(p, 'Convite não vinculado') === true && /outro e-mail, c\*\*\*/.test(await p.locator('.hint').innerText()));
    await ctx.clearCookies(); await abrir(ctx, '?x=2#convite=velho'); confere('convite vencido: diz a quem pedir', await passo(p, 'Entrar') === true && /venceu/.test(await p.locator('.n-nota').innerText()) && !p.url().includes('convite'));
  });

  await caso('Primeiro acesso sem convite', async (ctx) => {
    auth.config.disable_signup = false; const p = await abrir(ctx); await bt(p, 'Primeiro acesso').click();
    confere('cria com o e-mail da ficha', await passo(p, 'Criar conta') === true && await p.locator('.fld .n-info').getAttribute('data-dica').then(t => /ficha/.test(t))); await p.getByRole('textbox', { name:'E-mail da ficha' }).fill('ana@neurodynamics.dev'); await p.getByLabel('Senha', { exact:true }).fill('uma frase bem curta'); await bt(p, 'Criar conta').click();
    confere('e-mail com conta: manda entrar', await passo(p, 'Entrar') === true && /já tem conta/.test(await p.locator('.n-nota').innerText()));
    auth.config.disable_signup = true; await abrir(ctx, '?x=1'); await p.waitForTimeout(150); await bt(p, 'Primeiro acesso').click();
    confere('com o cadastro fechado: explica o convite', await passo(p, 'Primeiro acesso por convite') === true);
  });

  await caso('Conta sem ficha', async (ctx, { ana }) => {
    auth.rpc.conta_situacao = { status:'sem_ficha', pedido:null, recusa:null, contatos:[{ registro:2, nome:'Dora Alves' }] }; auth.rpc.conta_pedir_vinculo = { status:'ok' };
    const p = await abrir(ctx); await entrar(p, ana.email);
    confere('diz o que falta e com quem está', await passo(p, 'Conta sem ficha') === true && /Dora Alves/.test(await p.locator('.hint').innerText()));
    await bt(p, 'Solicitar vínculo').click(); confere('sem nome: avisa', /nome completo/.test(await p.locator('#nome-er').innerText()));
    await p.getByLabel('Nome completo').fill('Ana Lima'); await bt(p, 'Solicitar vínculo').click();
    confere('solicitação enviada: diz com quem está agora', await passo(p, 'Solicitação enviada') === true && /Dora Alves/.test(await p.locator('.hint').innerText()) && auth.ultimo('/rest/v1/rpc/conta_pedir').corpo.p.nome === 'Ana Lima');
  });
  await caso('Banco ainda sem a 3.0', async (ctx, { ana }) => {
    delete auth.rpc.conta_situacao; const p = await abrir(ctx); await entrar(p, ana.email);
    confere('não prende ninguém na entrada', await chegou(p, `${M}/`) === true);
  });

  await caso('Senha esquecida', async (ctx, { ana, bruno }) => {
    const p = await abrir(ctx); await p.getByLabel('E-mail').fill('ninguem@neurodynamics.dev'); await bt(p, 'Esqueci minha senha').click(); await passo(p, 'Redefinir senha'); await p.getByLabel('E-mail').fill('ninguem@neurodynamics.dev'); await bt(p, 'Enviar link').click();
    confere('não conta quem tem conta', await passo(p, 'Link enviado') === true && /ninguem@neurodynamics\.dev, se houver conta/.test(await p.locator('.hint').innerText()));
    confere('enviar de novo espera um minuto', await bt(p, /Enviar de novo em/).getAttribute('aria-disabled') === 'true');
    await abrir(ctx, `?token_hash=hash-${ana.email}&type=recovery`);
    confere('o link do e-mail espera um clique', await passo(p, 'Redefinir senha') === true && auth.vezes('/auth/v1/verify') === 0 && !p.url().includes('token_hash'));
    await bt(p, 'Continuar').click(); confere('escolhe a senha', await passo(p, 'Nova senha') === true && await p.locator('#nova').getAttribute('autocomplete') === 'new-password');
    await p.getByRole('textbox', { name:'Nova senha' }).fill('outra frase bem curta'); await bt(p, /^Salvar$/).click();
    confere('salva e entra', await chegou(p, `${M}/`) === true && ana.senha === 'outra frase bem curta');
    await ctx.clearCookies(); await abrir(ctx, `?token_hash=hash-${bruno.email}&type=recovery`); await bt(p, 'Continuar').click();
    confere('com segunda etapa, o código vem antes da senha', await passo(p, 'Código de verificação') === true); await p.locator('#codigo').fill('246810'); confere('e depois a senha', await passo(p, 'Nova senha') === true);
    await abrir(ctx, '?token_hash=hash-vencido&type=recovery'); await bt(p, 'Continuar').click(); confere('link vencido: diz o que fazer', await passo(p, 'Entrar') === true && /venceu/.test(await p.locator('.n-nota').innerText()));
  });

  await caso('Link por e-mail', async (ctx, { ana, bruno }) => {
    const p = await abrir(ctx, `?voltar=${encodeURIComponent(P + '/')}`); await p.getByLabel('E-mail').fill(ana.email); await bt(p, 'Receber link por e-mail').click(); await passo(p, 'Receber link'); await p.getByLabel('E-mail').fill(ana.email); await bt(p, 'Enviar link').click();
    await passo(p, 'Link enviado'); confere('não cria conta nova', auth.ultimo('/auth/v1/otp').corpo.create_user === false);
    await p.locator('#codigo').fill('000000'); await bt(p, 'Continuar').click(); await p.locator('#codigo-er:not(:empty)').waitFor(); confere('código errado: ensina', /envie outro/.test(await p.locator('#codigo-er').innerText()));
    await abrir(ctx, `?token_hash=hash-${ana.email}&type=email`); await bt(p, 'Continuar').click(); confere('o link leva ao destino do começo', await chegou(p, `${P}/`) === true);
    await ctx.clearCookies(); await abrir(ctx, `?token_hash=hash-${bruno.email}&type=email`); await bt(p, 'Continuar').click();
    confere('link que ninguém pediu aqui: mostra de quem é antes de entrar', await passo(p, 'Conta conectada') === true && /bruno@/.test(await p.locator('.hint').innerText()) && (await cookies(ctx)).length === 0);
  });

  await caso('Google', async (ctx, { ana }) => {
    let ida; await ctx.route('**/auth/v1/authorize**', r => { ida = new URL(r.request().url()).searchParams; return r.fulfill({ contentType:'text/html', body:'<title>Google</title>' }); });
    const p = await abrir(ctx, `?voltar=${encodeURIComponent(P + '/q/1')}`); await bt(p, 'Entrar com Google').click(); await p.waitForURL(/authorize/);
    confere('vai com PKCE e volta para a entrada', ida.get('code_challenge_method') === 's256' && ida.get('redirect_to').startsWith(ENTRADA));
    await abrir(ctx, `?code=${auth.codigoPara(ana, ida.get('code_challenge'))}`); confere('volta para onde estava', await chegou(p, `${P}/q/1`) === true);
    confere('o token do Google não fica guardado', !Buffer.from((await cookies(ctx))[0].value.split('.')[2], 'base64url').toString().includes('google'));
    await ctx.clearCookies(); await abrir(ctx, '?error=access_denied&error_description=user+denied'); confere('cancelou: diz isso', await passo(p, 'Entrar') === true && /cancelada/.test(await p.locator('.n-nota').innerText()));
    await abrir(ctx, `?${esconde({ error:'server_error', error_code:'hook_payload_invalid', error_description:'sem_ficha' })}`); confere('sem ficha: diz a quem pedir', /Depto\. de Pessoal/.test(await p.locator('.n-nota').innerText()));
    await abrir(ctx, '?code=de-outro-navegador'); confere('link aberto em outro navegador: explica', /navegador em que foi solicitado/.test(await p.locator('.n-nota').innerText()), await p.locator('.n-nota').innerText());
  });

  await caso('Chave de acesso', async (ctx, { bruno }) => {
    const p = await abrir(ctx); const cdp = await ctx.newCDPSession(p); await cdp.send('WebAuthn.enable');
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options:{ protocol:'ctap2', transport:'internal', hasResidentKey:true, hasUserVerification:true, isUserVerified:true, automaticPresenceSimulation:true } });
    const { privateKey } = await crypto.subtle.generateKey({ name:'ECDSA', namedCurve:'P-256' }, true, ['sign']), pk = Buffer.from(await crypto.subtle.exportKey('pkcs8', privateKey)).toString('base64');
    await cdp.send('WebAuthn.addCredential', { authenticatorId, credential:{ credentialId:Buffer.from('chave-do-bruno').toString('base64'), isResidentCredential:true, rpId:'neurodynamics.dev', privateKey:pk, userHandle:Buffer.from('u').toString('base64'), signCount:1 } });
    auth.chaves.push({ credencial:Buffer.from('chave-do-bruno').toString('base64url'), conta:bruno }); await p.reload();
    await Promise.race([chegou(p, `${M}/`), bt(p, 'Usar chave de acesso').click().catch(() => {})]);
    confere('entra sem senha e sem código', await chegou(p, `${M}/`) === true && [...auth.sessoes.values()].at(-1)?.amr[0].method === 'passkey');
  });
  await caso('Servidor sem Google e sem chave', async (ctx) => {
    auth.config = { external:{ email:true }, passkeys_enabled:false }; const p = await abrir(ctx); await p.waitForTimeout(200);
    confere('só oferece o que funciona', await bt(p, 'Entrar com Google').count() === 0 && await bt(p, 'Usar chave de acesso').count() === 0 && await bt(p, 'Receber link por e-mail').count() === 1);
  });

  await caso('De fábrica (modo local): a entrada serve o SOMA de hoje', async (ctx, { ana }) => {
    const p = await abrir(ctx); confere('sem "Manter conectado", que só vale com o cookie', await p.getByLabel('Manter conectado').count() === 0);
    await entrar(p, ana.email); await chegou(p, `${M}/`);
    confere('a sessão fica onde o SOMA já procura', await p.evaluate(() => JSON.parse(localStorage['sb-rxzmkyjttzzpwtodqkve-auth-token']).user.email) === ana.email && (await cookies(ctx)).length === 0);
  }, { modo:'local' });

  console.log('Dentro de um quadro de outro site');
  { novo(); const ctx = await navegador(), p = await ctx.newPage(); await p.goto(`${P}/`); await p.evaluate(u => { const f = document.createElement('iframe'); f.src = u; document.body.append(f); }, ENTRADA);
    await p.waitForTimeout(600); confere('não abre', /aba própria/.test(await p.frames()[1].evaluate(() => document.body.innerText)) && await p.frames()[1].locator('input').count() === 0); await ctx.close(); }

  console.log('Celular, teclado e telas');
  for (const [largura, altura] of [[1440, 900], [390, 844]]) {
    const { ana, bruno } = novo(); const ctx = await navegador({ largura, altura, hasTouch:largura < 500, isMobile:largura < 500 }), n = largura, pasta = process.env.CAPTURAS;
    const foto = async (p, k) => { await p.evaluate(() => document.fonts.ready); const x = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (x > 0) confere(`${k} ${n}: sem rolagem lateral`, false, x); if (pasta) await p.screenshot({ path:join(pasta, `${k}-${n}.png`), fullPage:true }); };
    let p = await abrir(ctx, `?voltar=${encodeURIComponent(P + '/')}`); await bt(p, 'Entrar com Google').waitFor(); await foto(p, '1-entrar');
    const baixos = await p.evaluate(toque => [...document.querySelectorAll('#passo :is(button,input:not([type=checkbox]))')].filter(b => b.getBoundingClientRect().height < (toque ? 40 : 30)).map(b => b.textContent || b.id), n < 500);
    confere(`${n}: alvos do tamanho certo`, baixos.length === 0, baixos);
    if (n > 500) { const ordem = []; await p.locator('#email').focus(); for (let i = 0; i < 9; i++) { ordem.push(await p.evaluate(() => document.activeElement.id || document.activeElement.innerText)); await p.keyboard.press('Tab'); }
      confere('o Tab segue a leitura', ordem.join() === 'email,senha,Mostrar,manter,Entrar,Primeiro acesso,Esqueci minha senha,Entrar com Google,Usar chave de acesso', ordem); }
    await entrar(p, ana.email, 'errada'); await p.locator('#senha-er:not(:empty)').waitFor(); await foto(p, '2-senha-errada');
    await entrar(p, bruno.email); await passo(p, 'Código de verificação'); await foto(p, '3-segunda-etapa');
    p = await abrir(ctx, `?x=1#convite=${CONVITE}`); await passo(p, 'Criar conta'); await foto(p, '4-convite');
    p = await abrir(ctx, '?x=2'); await entrar(p, ana.email); await chegou(p, `${M}/`); p = await abrir(ctx, '?nivel=aal2'); await passo(p, 'Ligar segunda etapa'); await p.locator('.ent-qr').waitFor(); await foto(p, '5-ligar');
    p = await abrir(ctx); await passo(p, 'Conta conectada'); await foto(p, '6-ja-entrou'); await bt(p, 'Usar outra conta').click(); await passo(p, 'Entrar'); await bt(p, 'Esqueci minha senha').click(); await passo(p, 'Redefinir senha'); await p.getByLabel('E-mail').fill(ana.email); await bt(p, 'Enviar link').click(); await passo(p, 'Link enviado'); await foto(p, '7-confira');
    auth.rpc.conta_situacao = { status:'sem_ficha', pedido:null, recusa:null, contatos:[{ registro:2, nome:'Dora Alves' }] }; p = await abrir(ctx, '?x=3'); await entrar(p, ana.email); await passo(p, 'Conta sem ficha'); await foto(p, '8-sem-ficha');
    await ctx.close();
  }
  confere('sem erro na página nem no console', erros.length === 0, [...new Set(erros)]);
} finally { await nav.close(); }
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo certo');
process.exit(falhas ? 1 : 0);
