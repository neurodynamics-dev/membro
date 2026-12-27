/* sso/nro-sso.js: a sessão única entre os subdomínios da equipe.
   Sem rede. Um servidor https local (certificado feito na hora) atende
   membro., projects. e docs.neurodynamics.dev e também o endereço do
   Supabase; o Chromium resolve todos esses nomes para ele. A supabase-js é
   a de verdade (sso/supabase-js-2.120.0.js), contra o Auth de mentira de
   auth-falso.js. */
import { chromium } from 'playwright';
import https from 'node:https';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AuthFalso, CORS } from './auth-falso.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SUPA = 'rxzmkyjttzzpwtodqkve.supabase.co';
const M = 'https://membro.neurodynamics.dev', P = 'https://projects.neurodynamics.dev', D = 'https://docs.neurodynamics.dev';
const CHAVE = 'sb-rxzmkyjttzzpwtodqkve-auth-token';

/* o certificado, só deste teste */
const pasta = mkdtempSync(join(tmpdir(), 'nro-sso-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=teste', '-addext',
  `subjectAltName=DNS:*.neurodynamics.dev,DNS:${SUPA}`, '-keyout', join(pasta, 'c.key'), '-out', join(pasta, 'c.crt')], { stdio:'ignore' });

let auth;
const recebidos = [];   // o tamanho do cabeçalho Cookie que cada subdomínio recebeu
/* a página de um aplicativo qualquer: ?op=<json> são as opções de NROSSO.iniciar */
const PAGINA = `<!doctype html><meta charset="utf-8"><title>app</title><script src="/sso/supabase-js-2.120.0.js"></script><script src="/sso/nro-sso.js"></script>
<script>
  const op = JSON.parse(new URLSearchParams(location.search).get('op') || '{}');
  window.idas = []; window.avisos = [];
  if (op.antiga) { window.sb = supabase.createClient('https://${SUPA}', 'k', op.auth ? { auth:op.auth } : {}); }
  else if (!op.vazia) {
    window.sso = NROSSO.iniciar({ ...op, navegar: (h, t) => idas.push({ h, t }),
      ...(op.calado ? {} : { aoSair: x => avisos.push('saiu:' + x.motivo), aoEntrar: s => avisos.push('entrou:' + s.user.email), aoTrocar: s => avisos.push('trocou:' + s.user.email) }) });
    window.sb = sso.sb; window.eventos = []; sb.auth.onAuthStateChange(e => eventos.push(e));
  }
</script>`;
const servidor = https.createServer({ key:readFileSync(join(pasta, 'c.key')), cert:readFileSync(join(pasta, 'c.crt')), maxHeaderSize:131072 }, (q, r) => {
  const pedacos = []; q.on('data', d => pedacos.push(d)); q.on('end', async () => {
    if (q.headers.host.startsWith(SUPA)) {
      const x = await auth.responder({ metodo:q.method, url:`https://${SUPA}${q.url}`, corpo:Buffer.concat(pedacos).toString(), cabecalhos:q.headers });
      r.writeHead(x.status, { ...CORS, 'content-type':'application/json' }); return r.end(x.corpo === undefined ? '' : JSON.stringify(x.corpo));
    }
    const caminho = q.url.split('?')[0];
    if (caminho.startsWith('/sso/')) { r.writeHead(200, { 'content-type':'text/javascript' }); return r.end(readFileSync(join(RAIZ, caminho))); }
    if (caminho === '/favicon.ico') { r.writeHead(204); return r.end(); }
    recebidos.push({ host:q.headers.host, cookie:(q.headers.cookie || '').length });
    r.writeHead(200, { 'content-type':'text/html; charset=utf-8' }); r.end(PAGINA);
  });
});
await new Promise(f => servidor.listen(0, '127.0.0.1', f));
const porta = servidor.address().port;
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', args:[`--host-resolver-rules=MAP * 127.0.0.1:${porta}`, '--no-proxy-server', '--ignore-certificate-errors'] });

let falhas = 0;
const confere = (nome, ok, detalhe) => { console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`); if (!ok) falhas++; };
const erros = [];
async function navegador() { const c = await nav.newContext({ ignoreHTTPSErrors:true }); c.setDefaultTimeout(8000); return c; }
/* o interruptor nasce em 'local'; aqui se testa ligado */
async function app(ctx, origem, opcoes = {}, caminho = '/') {
  const op = { modo:'cookie', ...opcoes };
  const p = await ctx.newPage(); p.on('pageerror', e => erros.push(e.message));
  await p.goto(`${origem}${caminho}?op=${encodeURIComponent(JSON.stringify(op))}`); return p;
}
const email = p => p.evaluate(async () => (await sb.auth.getSession()).data.session?.user?.email || null);
const entrar = (p, e, s = 'senha-de-teste') => p.evaluate(async ([email, password]) => (await sb.auth.signInWithPassword({ email, password })).error?.code || 'ok', [e, s]);
const cookies = async ctx => (await ctx.cookies(M)).filter(c => /^__Secure-nro-sso\.\d$/.test(c.name));
const ate = async (f, ms = 6000) => { const fim = Date.now() + ms; let v; do { v = await f(); if (v) return v; await new Promise(x => setTimeout(x, 60)); } while (Date.now() < fim); return v; };
const novo = op => { auth = new AuthFalso(op); return { ana:auth.conta({ email:'ana@neurodynamics.dev', meta:{ nome:'Ana Lima' } }), bruno:auth.conta({ email:'bruno@neurodynamics.dev', totp:true }) }; };

try {
  console.log('Entrar num aplicativo é entrar em todos');
  {
    const { ana } = novo(), ctx = await navegador();
    const m = await app(ctx, M), p = await app(ctx, P);
    confere('sem sessão, ninguém', await email(m) === null && await email(p) === null);
    confere('entra no SOMA', await entrar(m, ana.email) === 'ok');
    confere('o Projetos, já aberto, percebe sozinho', await ate(() => p.evaluate(() => avisos.includes('entrou:ana@neurodynamics.dev'))), await p.evaluate(() => avisos));
    confere('e tem a sessão', await email(p) === ana.email);
    const d = await app(ctx, D);
    confere('Documentos, aberto depois, já está dentro', await email(d) === ana.email);
    const c = await cookies(ctx);
    confere('o cookie é do domínio pai, seguro e Lax', c.length > 0 && c.every(x => x.domain === '.neurodynamics.dev' && x.secure && x.sameSite === 'Lax' && x.path === '/'), c);
    confere('dura 30 dias', Math.abs(c[0].expires - Date.now() / 1000 - 30 * 86400) < 120, c[0].expires);
    confere('nada da sessão no localStorage', await m.evaluate(() => !Object.values(localStorage).some(v => v.includes('access_token'))));
    confere('quem entrou não avisa a si mesmo', await m.evaluate(() => avisos.length) === 0);
    const u = await d.evaluate(async () => (await sb.auth.getSession()).data.session.user);
    confere('o nome vem do próprio token', u.user_metadata.nome === 'Ana Lima' && u.id === ana.id, u);
    await ctx.close();
  }

  console.log('Renovar: uma vez, para todos');
  {
    const { ana } = novo(), ctx = await navegador();
    const m = await app(ctx, M), p = await app(ctx, P);
    await entrar(m, ana.email); await ate(() => email(p));
    const antes = await p.evaluate(async () => (await sb.auth.getSession()).data.session.access_token);
    await m.evaluate(() => sb.auth.refreshSession());
    const depois = await p.evaluate(async () => (await sb.auth.getSession()).data.session.access_token);
    confere('o outro aplicativo já usa o token novo', antes !== depois);
    confere('sem renovar de novo', auth.vezes('/auth/v1/token:refresh_token') === 1);
    await Promise.all([m.evaluate(() => sb.auth.refreshSession()), p.evaluate(() => sb.auth.refreshSession())]);
    confere('os dois ao mesmo tempo: ninguém cai', await email(m) === ana.email && await email(p) === ana.email && auth.sessoes.size === 1);
    await ctx.close();
  }
  {
    novo(); const ctx = await navegador(), g = auth.conta({ email:'gil@neurodynamics.dev', meta:{ nota:'x'.repeat(5000) } });
    const m = await app(ctx, M), p = await app(ctx, P), d = await app(ctx, D); await entrar(m, g.email); await ate(async () => await email(p) && await email(d));
    for (let i = 0; i < 12; i++) await Promise.all([m, p, d].map(x => x.evaluate(() => sb.auth.refreshSession())));
    const c = (await cookies(ctx)).map(x => x.value.split('.')[0]);
    confere('três aplicativos gravando partes ao mesmo tempo, doze vezes: o cookie termina inteiro', c.length > 1 && new Set(c).size === 1 && await email(m) === g.email && await email(d) === g.email, c);
    confere('renovar não é novidade para ninguém', (await m.evaluate(() => avisos.length)) + (await p.evaluate(() => avisos.filter(a => !a.startsWith('entrou')).length)) === 0);
    await ctx.close();
  }

  console.log('Sessão grande: o cookie em partes');
  {
    novo(); const ctx = await navegador();
    const g = auth.conta({ email:'gil@neurodynamics.dev', meta:{ nome:'Gil', nota:'á'.repeat(2600) } });
    const m = await app(ctx, M); await entrar(m, g.email);
    const c = await cookies(ctx);
    confere('mais de uma parte, cada uma abaixo de 4 KB', c.length > 1 && c.every(x => x.name.length + x.value.length < 4096), c.map(x => x.value.length));
    const p = await app(ctx, P);
    confere('o outro aplicativo junta as partes, com acento e tudo', await p.evaluate(async () => (await sb.auth.getSession()).data.session.user.user_metadata.nota.length) === 2600);
    confere('o servidor recebeu as partes', recebidos.at(-1).cookie > 6000, recebidos.at(-1));
    /* uma escrita pela metade: a parte 1 é de outro jogo */
    const boa = c.find(x => x.name.endsWith('.1'));
    await ctx.addCookies([{ ...boa, value:'zzz.' + boa.value.split('.').slice(1).join('.') }]);
    const espera = p.evaluate(async () => (await sb.auth.getSession()).data.session?.user.email || null);
    await new Promise(f => setTimeout(f, 60)); await ctx.addCookies([boa]);
    confere('leitura no meio de uma escrita: espera e lê inteiro', await espera === g.email);
    g.meta = { nome:'Gil' }; await m.evaluate(() => sb.auth.refreshSession());
    confere('ao encolher, as partes que sobram somem', (await cookies(ctx)).length === 1);
    await ctx.close();
  }
  {
    novo(); const ctx = await navegador();
    const g = auth.conta({ email:'eva@neurodynamics.dev', meta:{ nota:'x'.repeat(16000) } });
    const m = await app(ctx, M); await entrar(m, g.email);
    confere('não cabe em cookie: fica no localStorage, e o aplicativo segue', (await cookies(ctx)).length === 0 && await email(m) === g.email && await m.evaluate(() => sso.loja.modo) === 'local');
    await m.reload();
    confere('e continua dentro depois de recarregar', await email(m) === g.email);
    await ctx.close();
  }

  console.log('Mudança de casa: ninguém é deslogado');
  for (const [nome, origem, chave] of [['SOMA', M, CHAVE], ['Projetos', P, 'nd.projects.auth']]) {
    const { ana } = novo({ reuso:0 }), ctx = await navegador();
    const velha = await app(ctx, origem, { antiga:true, auth:{ storageKey:chave } });
    await entrar(velha, ana.email);
    const antes = await velha.evaluate(k => JSON.parse(localStorage[k]), chave);
    const nova = await app(ctx, origem);
    confere(`${nome}: continua dentro, sem pedir nada`, await email(nova) === ana.email && (await cookies(ctx)).length === 1);
    const ficou = await nova.evaluate(k => JSON.parse(localStorage[k]), chave);
    confere(`${nome}: o token de renovação mudou, não foi copiado`, ficou.refresh_token === '' && ficou.access_token === antes.access_token, ficou);
    confere(`${nome}: a aba aberta com a versão antiga segue funcionando`, await email(velha) === ana.email);
    await new Promise(f => setTimeout(f, 1100));
    await nova.evaluate(() => sb.auth.refreshSession()); await new Promise(f => setTimeout(f, 1100)); await nova.evaluate(() => sb.auth.refreshSession());
    confere(`${nome}: a sessão sobrevive às renovações`, auth.sessoes.size === 1 && await email(nova) === ana.email);
    const outro = await app(ctx, origem === M ? P : M);
    confere(`${nome}: e vale no outro aplicativo`, await email(outro) === ana.email);
    await ctx.close();
  }
  {
    const { ana, bruno } = novo(), ctx = await navegador();
    const a = await app(ctx, M, { antiga:true }), b = await app(ctx, P, { antiga:true, auth:{ storageKey:'nd.projects.auth' } });
    await entrar(a, ana.email); await entrar(b, bruno.email); await a.close(); await b.close();
    const m = await app(ctx, M), p = await app(ctx, P);
    confere('duas contas diferentes: vale a do aplicativo aberto primeiro', await email(m) === ana.email && await email(p) === ana.email);
    await m.evaluate(() => sso.sair({ ir:false }));
    await p.reload();
    confere('depois de sair, a conta antiga do outro aplicativo não volta sozinha', await email(p) === null);
    await ctx.close();
  }
  {
    const { ana, bruno } = novo(), ctx = await navegador();
    const b = await app(ctx, P, { antiga:true, auth:{ storageKey:'nd.projects.auth' } }); await entrar(b, bruno.email); await b.close();
    await new Promise(f => setTimeout(f, 1100));
    const m = await app(ctx, M); await entrar(m, ana.email); await m.evaluate(() => sso.sair({ ir:false }));
    const p = await app(ctx, P);
    confere('sair vale também para a sessão antiga que ainda não tinha mudado', await email(p) === null, await email(p));
    await ctx.close();
  }
  {
    novo(); const ctx = await navegador(), q = auth.conta({ email:'quiosque@neurodynamics.dev' });
    const a = await app(ctx, M, { antiga:true, auth:{ storageKey:'nd.quiosque' } }); await entrar(a, q.email);
    const m = await app(ctx, M);
    confere('a conta do quiosque fica no aparelho dela', await email(m) === null && await email(a) === q.email);
    await ctx.close();
  }

  console.log('A volta: modo local, sem deslogar');
  {
    const { ana } = novo(), ctx = await navegador();
    const m = await app(ctx, M); await entrar(m, ana.email); await m.close();
    const v = await app(ctx, M, { modo:'local' });
    confere('a sessão volta para o localStorage', await email(v) === ana.email && (await cookies(ctx)).length === 0 && await v.evaluate(k => !!JSON.parse(localStorage[k]).refresh_token, CHAVE));
    await v.close(); const antiga = await app(ctx, M, { antiga:true });
    confere('a versão anterior do portal a encontra', await email(antiga) === ana.email);
    await ctx.close();
  }

  {
    const { ana } = novo(), ctx = await navegador();
    const a = await app(ctx, M, { antiga:true }); await entrar(a, ana.email);
    const m = await ctx.newPage(); await m.goto(`${M}/?op=%7B%7D`);
    confere('como vem de fábrica (local), usa a sessão do portal no lugar dela, sem mexer', await email(m) === ana.email && (await cookies(ctx)).length === 0 && await a.evaluate(k => !!JSON.parse(localStorage[k]).refresh_token, CHAVE));
    confere('cliente(): só o cliente, com a mesma sessão', await m.evaluate(async () => (await NROSSO.cliente({}).auth.getSession()).data.session.user.email) === ana.email);
    await ctx.close();
  }

  console.log('Sair');
  {
    const { ana } = novo(), ctx = await navegador(), outro = await navegador();
    const m = await app(ctx, M), m2 = await app(ctx, M, {}, '/labbio/'), p = await app(ctx, P); await entrar(m, ana.email);
    const longe = await app(outro, M); await entrar(longe, ana.email);
    await ate(() => email(p));
    await m.evaluate(() => sso.sair());
    confere('os outros aplicativos saem', await ate(() => p.evaluate(() => avisos.includes('saiu:saiu'))) && await email(p) === null, await p.evaluate(() => avisos));
    confere('com o SIGNED_OUT que a tela já espera', await p.evaluate(() => eventos.includes('SIGNED_OUT')));
    confere('a outra aba também', await ate(() => m2.evaluate(() => avisos.includes('saiu:saiu'))));
    confere('uma vez só', await p.evaluate(() => avisos.filter(a => a.startsWith('saiu')).length) === 1, await p.evaluate(() => avisos));
    confere('o servidor encerra só esta sessão', auth.vezes('/auth/v1/logout:local') === 1 && auth.sessoes.size === 1);
    confere('o outro aparelho continua dentro', await longe.evaluate(async () => (await sb.auth.refreshSession()).error) === null);
    const ida = await m.evaluate(() => idas.at(-1));
    confere('vai para a entrada', ida.h === `${M}/auth/entrar/?motivo=tchau`, ida);
    await entrar(m, ana.email); await m.evaluate(() => sso.sair({ onde:'todos', ir:false }));
    confere('sair de todos os aparelhos encerra tudo', auth.sessoes.size === 0);
    await entrar(m, ana.email); auth.fora = true; await ate(() => email(p));
    const r = await m.evaluate(() => sso.sair({ onde:'todos', ir:false }));
    confere('sem servidor: sai daqui e avisa que faltou o resto', r.ok === false && await email(m) === null && (await cookies(ctx)).length === 0, r);
    await ctx.close(); await outro.close();
  }
  {
    const { ana, bruno } = novo(), ctx = await navegador();
    const m = await app(ctx, M), p = await app(ctx, P); await entrar(m, ana.email); await ate(() => p.evaluate(() => avisos.length));
    await entrar(m, bruno.email);
    confere('outra pessoa entra: o outro aplicativo sabe', await ate(() => p.evaluate(() => avisos.includes('trocou:bruno@neurodynamics.dev'))), await p.evaluate(() => avisos));
    await ctx.close();
  }
  {
    /* o token de acesso vale até vencer (uma hora em produção; aqui, dois segundos) */
    const { ana } = novo({ dura:2 }), ctx = await navegador();
    const s = await app(ctx, D, { calado:true }); await entrar(s, ana.email); auth.sessoes.clear();
    await new Promise(f => setTimeout(f, 2100)); await s.evaluate(() => sb.auth.getSession());
    confere('sessão encerrada no servidor: vai para a entrada e volta para a tela', await ate(() => s.evaluate(() => idas.some(i => i.h.includes('voltar=https%3A%2F%2Fdocs.neurodynamics.dev') && /motivo=(expirou|saiu)/.test(i.h)))), await s.evaluate(() => idas));
    await ctx.close();
  }
  {
    const { ana } = novo(), ctx = await navegador(), m = await app(ctx, M); await entrar(m, ana.email);
    await m.evaluate(() => sso.loja.usoComum(true));
    confere('aparelho de uso comum: o cookie morre com o navegador', (await cookies(ctx)).every(c => c.expires === -1));
    await m.evaluate(() => sb.auth.refreshSession());
    confere('e a renovação não o ressuscita', (await cookies(ctx)).every(c => c.expires === -1));
    await ctx.close();
  }

  console.log('O que não pode estar no cookie');
  {
    const { ana } = novo(), ctx = await navegador(), m = await app(ctx, M);
    const url = await m.evaluate(async () => (await sb.auth.signInWithOAuth({ provider:'google', options:{ skipBrowserRedirect:true, redirectTo:location.origin + '/' } })).data.url);
    const k = auth.codigoPara(ana, new URL(url).searchParams.get('code_challenge'));
    await m.goto(`${M}/?code=${k}&op=${encodeURIComponent('{"modo":"cookie"}')}`);
    confere('volta do Google com PKCE', await email(m) === ana.email);
    const texto = await m.evaluate(() => document.cookie + JSON.stringify({ ...localStorage }) + JSON.stringify(sso.loja.agora()));
    const claro = (await cookies(ctx)).map(c => Buffer.from(c.value.split('.')[2], 'base64url').toString()).join('');
    confere('o token do Google não é guardado', !/token-do-google|renovacao-do-google/.test(texto + claro) && claro.includes('"r":'));
    confere('o endereço fica limpo', !m.url().includes('code='), m.url());
    await ctx.close();
  }

  console.log('Cookie plantado por outro subdomínio');
  {
    const { ana, bruno } = novo(), ctx = await navegador(), m = await app(ctx, M); await entrar(m, ana.email);
    const falso = (await cookies(ctx))[0];
    const outro = await navegador(), x = await app(outro, M); await entrar(x, bruno.email); const dele = (await cookies(outro))[0]; await outro.close();
    await ctx.addCookies([{ name:falso.name, value:dele.value, domain:'membro.neurodynamics.dev', path:'/', secure:true, sameSite:'Lax' }]);
    await m.goto(`${M}/?op=${encodeURIComponent('{"modo":"cookie"}')}`);
    confere('dois cookies com o mesmo nome: não escolhe, sai', await email(m) === null && (await cookies(ctx)).length === 0, await email(m));
    await ctx.close();
  }

  console.log('Nível: a segunda etapa antes do ato crítico');
  {
    const { ana, bruno } = novo(), ctx = await navegador(), m = await app(ctx, M);
    confere('sem sessão: vai para a entrada', (await m.evaluate(() => sso.exigirNivel())).motivo === 'sem_sessao' && await m.evaluate(() => idas.length) === 1);
    await entrar(m, ana.email);
    confere('sem segunda etapa cadastrada', (await m.evaluate(() => sso.exigirNivel('aal2', { ir:false }))).motivo === 'sem_segunda_etapa');
    await entrar(m, bruno.email);
    confere('cadastrada, mas não usada', (await m.evaluate(() => sso.exigirNivel('aal2', { ir:false }))).motivo === 'falta_codigo');
    await m.evaluate(() => sso.exigirNivel('aal2'));
    confere('por padrão, leva à entrada pedindo o nível', (await m.evaluate(() => idas.at(-1).h)).includes('nivel=aal2'));
    confere('código incompleto e código errado', (await m.evaluate(() => sso.confirmarCodigo('12'))).motivo === 'incompleto' && (await m.evaluate(() => sso.confirmarCodigo('111111'))).motivo === 'codigo_errado');
    confere('código certo, com espaço', (await m.evaluate(() => sso.confirmarCodigo('246 810'))).ok);
    const n = await m.evaluate(() => sso.exigirNivel('aal2', { ir:false }));
    confere('liberado por 15 minutos', n.ok && n.vale_por > 890 && n.vale_por <= 900, n);
    const p = await app(ctx, P);
    confere('e vale nos outros aplicativos', (await p.evaluate(() => sso.exigirNivel('aal2', { ir:false }))).ok);
    [...auth.sessoes.values()].at(-1).amr[0].timestamp -= 1000; await m.evaluate(() => sb.auth.refreshSession());
    confere('passou do tempo: pede de novo', (await m.evaluate(() => sso.exigirNivel('aal2', { ir:false }))).motivo === 'codigo_antigo');
    confere('com outro prazo, passa', (await m.evaluate(() => sso.exigirNivel('aal2', { ir:false, minutos:60 }))).ok);
    await ctx.close();
  }

  console.log('Para onde a entrada pode devolver');
  {
    novo(); const ctx = await navegador(), m = await app(ctx, M);
    const d = v => m.evaluate(x => NROSSO.destino(x), v);
    for (const [v, nome] of [[`${P}/q/12?x=1#a`, 'Projects'], [`${M}/#/pedidos/7`, 'SOMA'], [`${M}/labbio/#/agenda`, 'LABBIO'], [`${D}/`, 'Docs'], ['https://studio.neurodynamics.dev/#/calendario', 'Studio'], [`${M}/oauth/consent/?authorization_id=1`, 'solicitação de conexão']]) {
      const r = await d(v); confere(`${nome}`, r?.nome === nome && r.href === v, r);
    }
    const maus = ['https://evil.com/', 'http://projects.neurodynamics.dev/', 'https://projects.neurodynamics.dev.evil.com/', 'https://evil.neurodynamics.dev/', 'https://membro.neurodynamics.dev@evil.com/', 'https://a:b@membro.neurodynamics.dev/',
      '//evil.com', '/\\evil.com', 'https:\\\\evil.com', 'javascript:alert(1)', 'data:text/html,x', 'https://membro.neurodynamics.dev:8443/', 'https://membro.neurodynamics.dev\n.evil.com/', ' https://projects.neurodynamics.dev/', '', null, 5, `${M}/auth/entrar/?voltar=x`, 'https://evilneurodynamics.dev/'];
    const passou = []; for (const v of maus) if (await d(v)) passou.push(v);
    confere(`${maus.length} endereços ruins, nenhum passa`, passou.length === 0, passou);
    confere('segredo no endereço não viaja', (await d(`${P}/?code=abc&t=9#access_token=zzz`)).href === `${P}/?t=9`);
    confere('a entrada recebe o destino, ou nada', await m.evaluate(() => NROSSO.enderecoDaEntrada('https://evil.com/', { nivel:'aal2' })) === `${M}/auth/entrar/?nivel=aal2`);
    await ctx.close();
  }

  console.log('Sem o domínio: localhost e http');
  {
    const { ana } = novo(), ctx = await navegador(), l = await app(ctx, 'https://localhost');
    await entrar(l, ana.email);
    confere('em localhost, a sessão fica no localStorage', await l.evaluate(k => sso.loja.modo === 'local' && !!localStorage[k] && !document.cookie, CHAVE));
    await l.reload(); confere('e sobrevive à recarga', await email(l) === ana.email);
    confere('a entrada também é a local', await l.evaluate(() => NROSSO.enderecoDaEntrada(location.origin + '/x')) === 'https://localhost/auth/entrar/?voltar=https%3A%2F%2Flocalhost%2Fx');
    const m = await import('../sso/nro-sso.mjs');
    confere('importa como módulo', typeof m.iniciar === 'function' && m.default.VERSAO === m.VERSAO);
    await ctx.close();
  }
  /* o Projects leva uma cópia: se este arquivo mudar, copie de novo */
  const copia = join(RAIZ, '../projects/src/sso');
  if (existsSync(copia)) for (const f of ['nro-sso.js', 'nro-sso.mjs']) confere(`a cópia do Projects é igual: ${f}`, readFileSync(join(copia, f), 'utf8') === readFileSync(join(RAIZ, 'sso', f), 'utf8'));
  confere('sem erro de página', erros.length === 0, erros);
} finally { await nav.close(); servidor.close(); rmSync(pasta, { recursive:true, force:true }); }
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo certo');
process.exit(falhas ? 1 : 0);
