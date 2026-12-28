/* O portal, o tour, a notícia, o LABBIO e o quiz com a sessão da equipe
   (_3.0/SSO.md, parte 8). A supabase-js e a sso/nro-sso.js são as de verdade,
   contra o Auth de mentira de auth-falso.js; nada sai desta máquina e não
   precisa de servidor. A tela de entrada em si é de entrar.mjs. */
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AuthFalso, CORS } from './auth-falso.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..'), M = 'https://membro.neurodynamics.dev';
const TIPO = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.woff2':'font/woff2' };
let falhas = 0;
const confere = (nome, ok, detalhe) => { console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`); if (!ok) falhas++; };
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });

async function abrir({ semBiblioteca } = {}){
  const auth = new AuthFalso(), ana = auth.conta({ email:'ana@exemplo.org' });
  Object.assign(auth.rpc, { conta_situacao:{ status:'ok' }, conta_ativa:true, papeis_atuais:['admin'], labbio_eu:{ status:'nao_gestor' }, quiz_pode_jogar:false, quiz_pode_gerir:false,
    noticia_publica:{ status:'ok', ref:'n1', slug:'nota', titulo:'Nota', reacoes:{}, imagens:[] } });
  const ctx = await nav.newContext({ reducedMotion:'reduce', serviceWorkers:'block' }); ctx.setDefaultTimeout(12000);
  const idas = [], erros = [];
  await ctx.route('**/*', async r => {
    const q = r.request(), u = new URL(q.url());
    if (q.isNavigationRequest()) idas.push(q.url());
    if (u.host.endsWith('supabase.co')){
      if (/rest\/v1\/perfis/.test(u.pathname)) return r.fulfill({ headers:CORS, contentType:'application/json', body:JSON.stringify({ id:ana.id, nome:'Ana Figueiredo', email:ana.email, papel:'admin', registro:4 }) });
      if (/rest\/v1\/(?!rpc)/.test(u.pathname)) return r.fulfill({ headers:CORS, contentType:'application/json', body:'[]' });
      const x = await auth.responder({ metodo:q.method(), url:q.url(), corpo:q.postData(), cabecalhos:q.headers() });
      return r.fulfill({ status:x.status, headers:CORS, contentType:'application/json', body:x.corpo === undefined ? '' : JSON.stringify(x.corpo) });
    }
    if (u.origin !== M || (semBiblioteca && /supabase-js/.test(u.pathname))) return r.abort();
    const f = join(RAIZ, u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname);
    return existsSync(f) ? r.fulfill({ contentType:TIPO[extname(f)] || 'text/plain', body:readFileSync(f) }) : r.fulfill({ status:404, body:'' });
  });
  const pagina = async () => { const p = await ctx.newPage(); p.on('pageerror', e => erros.push(e.message)); return p; };
  const p = await pagina();
  const entrar = async () => { await p.locator('#email').fill(ana.email); await p.locator('#senha').fill(ana.senha); await p.getByRole('button', { name:/^Entrar$/ }).click(); };
  const dentro = () => p.waitForFunction(() => typeof state !== 'undefined' && state.perfil && !document.getElementById('app').hidden);
  const saidas = () => auth.pedidos.filter(x => /\/logout/.test(x.caminho)).map(x => x.caminho.split('/').pop());
  return { auth, ana, ctx, p, pagina, idas, erros, entrar, dentro, saidas };
}
const fechar = async ({ ctx, erros }) => { confere('sem erro de página', !erros.length, [...new Set(erros)].slice(0, 5)); await ctx.close(); };

try {
  console.log('O portal');
  {
    const t = await abrir(), { p, auth, idas } = t;
    await p.goto(M + '/?t=qr-do-labbio#/agenda'); await p.waitForURL(/auth\/entrar/);
    confere('sem sessão: vai à entrada com a tela e o check-in no endereço', new URL(idas.find(x => /auth\/entrar/.test(x))).searchParams.get('voltar') === M + '/?t=qr-do-labbio#/agenda', idas);
    await t.entrar(); await p.waitForURL(M + '/?t=qr-do-labbio#/agenda'); await p.waitForSelector('#v-checkin:not([hidden])');
    confere('a volta registra o check-in', auth.pedidos.some(x => /checkin/.test(x.caminho) && JSON.stringify(x.corpo).includes('qr-do-labbio')));
    await p.goto(M + '/#/'); await t.dentro();
    confere('com sessão: abre direto', await p.evaluate(() => state.perfil.nome) === 'Ana Figueiredo' && !/auth\/entrar/.test(p.url()));
    confere('a sessão continua na chave de sempre deste endereço', await p.evaluate(() => sso.loja.modo === 'local' && !!localStorage.getItem('sb-rxzmkyjttzzpwtodqkve-auth-token') && !document.cookie));
    confere('o formulário antigo não existe', await p.locator('#v-login, #l-email, #lg-login').count() === 0);

    await p.evaluate(() => sb.auth.resetPasswordForEmail('bruno@exemplo.org', { redirectTo:URL_APP() }));
    const link = auth.ultimo('/auth/v1/recover');
    confere('o link de senha que Contas envia abre em qualquer aparelho', link && !link.corpo.code_challenge && link.busca.redirect_to === M + '/', link);

    await p.evaluate(() => { sair(); }); await p.waitForURL(/auth\/entrar/);
    confere('sair: leva à entrada', idas.some(x => /auth\/entrar\/\?motivo=tchau/.test(x)), idas.at(-1));
    confere('e encerra só este aparelho', t.saidas().join() === 'logout:local', t.saidas());
    await fechar(t);
  }

  console.log('\nLink de e-mail que abre no portal');
  {
    const t = await abrir(), { p, idas } = t, s = t.auth.abrir(t.ana);
    await p.goto(`${M}/#access_token=${s.access_token}&refresh_token=${s.refresh_token}&expires_in=3600&type=recovery`); await p.waitForURL(/auth\/entrar/);
    confere('senha nova: segue para a entrada, com o link inteiro', idas.some(x => x.startsWith(M + '/auth/entrar/')) && !await p.evaluate(() => document.getElementById('app')), idas);
    await p.waitForFunction(e => document.querySelector('#passo')?.textContent.includes(e), t.ana.email);
    confere('e a entrada mostra de quem é o link antes de usar', !await p.evaluate(() => localStorage.getItem('sb-rxzmkyjttzzpwtodqkve-auth-token')));
    await p.goto(M + '/?code=abc123'); await p.waitForURL(/auth\/entrar/);
    confere('código de volta: segue para a entrada', idas.includes(M + '/auth/entrar/?code=abc123'), idas.slice(-3));
    await p.goto(M + '/?error=access_denied&error_code=otp_expired'); await p.waitForURL(/auth\/entrar/); await p.waitForSelector('#passo form');
    confere('link vencido: a entrada diz', /O link venceu/.test(await p.textContent('#passo')), await p.textContent('#passo'));
    await fechar(t);
  }

  console.log('\nConta encerrada e biblioteca que não chega');
  {
    const t = await abrir(), { p, idas } = t; t.auth.rpc.conta_ativa = false;
    await p.goto(M + '/'); await p.waitForURL(/auth\/entrar/); await t.entrar();
    for (let i = 0; i < 60 && !idas.some(x => /motivo=encerrado/.test(x)); i++) await p.waitForTimeout(100);
    await p.waitForSelector('#passo form'); await p.waitForTimeout(300);
    confere('acesso encerrado: a entrada diz por quê', idas.some(x => /motivo=encerrado/.test(x)) && /Acesso encerrado/.test(await p.textContent('#passo')), await p.textContent('#passo'));
    confere('e a sessão termina', t.saidas().join() === 'logout:local' && !await p.evaluate(() => localStorage.getItem('sb-rxzmkyjttzzpwtodqkve-auth-token')), t.saidas());
    await fechar(t);
    const f = await abrir({ semBiblioteca:true }); await f.p.goto(M + '/');
    await f.p.waitForSelector('#v-falha:not([hidden])');
    confere('sem a biblioteca: a frase de sempre, e não a entrada', /Não foi possível carregar a biblioteca do Supabase\. Recarregue a página\./.test(await f.p.textContent('#v-falha')) && !f.idas.some(x => /auth\/entrar/.test(x)));
    await fechar(f);
  }

  console.log('\nTour, notícia, LABBIO e quiz');
  {
    const t = await abrir(), { p, auth } = t;
    await p.goto(M + '/'); await p.waitForURL(/auth\/entrar/); await t.entrar(); await t.dentro();
    const outra = await t.pagina(), n = () => t.saidas().length, renova = auth.vezes('/auth/v1/token:password');
    for (const [nome, onde, ver] of [
      ['tour', '/tour.html#conta', () => T.pronto && !!T.sessao],
      ['notícia', '/noticia.html?n=nota', () => !!st.sessao],
      ['LABBIO', '/labbio/', () => !!lab.sessao],
      ['quiz', '/quiz/', () => !!document.querySelector('#pin, #l-sair')]]){
      await outra.goto(M + onde);
      confere(`${nome}: abre com a sessão do portal, sem pedir senha`, await outra.waitForFunction(ver).then(() => true, () => false) && auth.vezes('/auth/v1/token:password') === renova);
    }
    /* cada um pede o link do jeito que abre em qualquer aparelho */
    for (const onde of ['/tour.html', '/noticia.html?n=nota', '/labbio/']){
      await outra.goto(M + onde); await outra.evaluate(() => sb.auth.resetPasswordForEmail('bruno@exemplo.org'));
      confere(`${onde}: o link de e-mail não fica preso a este navegador`, !auth.ultimo('/auth/v1/recover').corpo.code_challenge);
    }
    /* sair de um deles: só este aparelho, e o portal aberto na outra aba acompanha */
    await outra.goto(M + '/tour.html#conta'); await outra.locator('#b-sair').click(); await p.waitForURL(/auth\/entrar/);
    confere('sair no tour encerra só este aparelho', n() === 1 && t.saidas()[0] === 'logout:local', t.saidas());
    confere('e o portal da outra aba vai para a entrada', t.idas.some(x => /auth\/entrar\/\?.*motivo=saiu/.test(x)), t.idas.at(-1));
    for (const [nome, onde, bt] of [['notícia', '/noticia.html?n=nota', 'button[onclick="sair()"]'], ['LABBIO', '/labbio/', 'button[onclick="labSair()"]'], ['quiz', '/quiz/', '#l-sair']]){
      await p.goto(M + '/auth/entrar/'); await p.waitForSelector('#passo form'); await t.entrar(); await t.dentro(); const antes = n();
      await outra.goto(M + onde); await outra.locator(bt + ':visible').click(); await p.waitForURL(/auth\/entrar/);
      confere(`sair em ${nome}: só este aparelho`, n() === antes + 1 && t.saidas().at(-1) === 'logout:local', t.saidas());
    }
    await fechar(t);
  }
} catch (e) { confere('o roteiro chegou ao fim', false, e.message.split('\n').slice(0, 3)); }
await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.'); process.exit(falhas ? 1 : 0);
