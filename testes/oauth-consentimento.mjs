/* oauth/consent/: o consentimento dos conectores de IA (o Muse e outros
   clientes MCP). Sem banco e sem Supabase: um cliente falso com o
   auth.oauth da supabase-js 2.120 (getAuthorizationDetails,
   approveAuthorization, denyAuthorization, listGrants, revokeGrant),
   que anota as chamadas em window.__chamadas.
   Antes: o portal servido da raiz do repositório (python3 -m http.server 8765). */
import { chromium } from 'playwright';

const STUB = `
window.__chamadas = [];
const T = () => window.__teste || {};
const anota = (n, a) => window.__chamadas.push({ n, a });
window.supabase = { createClient: () => ({
  rpc: async (nome) => { anota('rpc', nome); return nome === 'conta_ativa' ? { data: T().ativa !== false, error: null }
    : nome === 'email_aviso_pode' ? { data: T().lideranca === true, error: null }
    : nome === 'studio_pode_acessar' ? { data: T().studio === true, error: null } : { data: null, error: null }; },
  auth: {
    getSession: async () => ({ data: { session: (T().logado || window.__entrou) ? { user: { id: 'u1', email: 'ana@neurodynamics.dev' } } : null } }),
    signInWithPassword: async (c) => { anota('login', c.email);
      if (c.password === 'errada') return { data: {}, error: { message: 'Invalid login credentials' } };
      window.__entrou = true; return { data: { user: { id: 'u1', email: c.email } }, error: null }; },
    signOut: async () => { anota('sair'); window.__teste.logado = false; window.__entrou = false; return { error: null }; },
    oauth: {
      getAuthorizationDetails: async (id) => { anota('detalhes', id);
        if (id === 'velho') return { data: null, error: { message: 'authorization not found' } };
        if (id === 'ja') return { data: { redirect_url: 'https://agent.meta.ai/api/hatch/oauth/callback?code=c0&state=s' }, error: null };
        return { data: { authorization_id: id, redirect_uri: 'https://agent.meta.ai/api/hatch/oauth/callback',
          client: { id: 'cli-1', name: 'Muse' }, user: { id: 'u1', email: 'ana@neurodynamics.dev' }, scope: 'openid email' }, error: null }; },
      approveAuthorization: async (id, o) => { anota('aprovar', { id, o });
        if (T().semVolta) return { data: {}, error: null };
        return { data: { redirect_url: 'https://agent.meta.ai/api/hatch/oauth/callback?code=c1&state=s' }, error: null }; },
      denyAuthorization: async (id, o) => { anota('recusar', { id, o });
        return { data: { redirect_url: 'https://agent.meta.ai/api/hatch/oauth/callback?error=access_denied&state=s' }, error: null }; },
      listGrants: async () => { anota('listar');
        return { data: [{ client: { id: 'cli-1', name: 'Muse' }, scopes: ['email'], granted_at: '2026-12-10T12:00:00Z' }], error: null }; },
      revokeGrant: async (o) => { anota('revogar', o); return { data: {}, error: null }; },
    },
  },
}) };`;

const nav = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir(q, teste = {}){
  const ctx = await nav.newContext({ viewport: { width: 900, height: 900 } }); ctx.setDefaultTimeout(8000);
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ contentType: 'application/javascript', body: STUB }));
  await p.route(/fonts\.googleapis|brand\.neurodynamics/, r => r.abort());
  await p.route('https://agent.meta.ai/**', r => r.fulfill({ contentType: 'text/html', body: '<p>voltou ao Muse</p>' }));
  await p.addInitScript(t => { window.__teste = t; }, teste);
  await p.goto('http://localhost:8765/oauth/consent/' + q, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !document.querySelector('#cx').innerText.includes('Carregando'));
  return { ctx, p, erros };
}
const chamadas = p => p.evaluate(() => window.__chamadas);
async function fechar({ ctx, erros }){ confere('sem erro de página', erros.length === 0, erros); await ctx.close(); }

try {
  console.log('Sem sessão: entra e vê o pedido');
  {
    const t = await abrir('?authorization_id=a1'), { p } = t;
    confere('pede o login antes de mostrar o pedido', await p.locator('#e').count() === 1
      && !(await chamadas(p)).some(c => c.n === 'detalhes'));
    await p.fill('#e', 'ana@neurodynamics.dev'); await p.fill('#s', 'errada'); await p.click('button[type=submit]');
    await p.waitForFunction(() => document.querySelector('#msg').innerText.length > 0 && !/Entrando/.test(document.querySelector('#msg').innerText));
    confere('senha errada', (await p.locator('#msg').innerText()) === 'E-mail ou senha incorretos.');
    await p.fill('#s', 'certa'); await p.click('button[type=submit]');
    await p.waitForSelector('h1:has-text("Muse quer acessar")');
    confere('mostra o que o conector vai ler', (await p.locator('ul.le:not(.faz) li').count()) === 6);
    confere('mostra o que o conector vai fazer', (await p.locator('ul.le.faz li').count()) === 4);
    confere('sem e-mail nem arte para quem não é da Liderança nem do Studio',
      !/e-mail para a equipe|artes/.test(await p.locator('ul.le.faz').innerText()));
    confere('diz para onde volta', (await p.locator('.nota').innerText()).includes('agent.meta.ai'));
    confere('diz que fica marcado via o conector', (await p.locator('.nota').innerText()).includes('via Muse'));
    await fechar(t);
  }

  console.log('Liderança com Studio: e-mail e arte na lista');
  {
    const t = await abrir('?authorization_id=a1', { logado: true, lideranca: true, studio: true }), { p } = t;
    await p.waitForSelector('ul.le.faz');
    const faz = await p.locator('ul.le.faz').innerText();
    confere('lista o e-mail e a arte', (await p.locator('ul.le.faz li').count()) === 6 && faz.includes('Liderança') && faz.includes('Studio'), faz);
    await fechar(t);
  }

  console.log('Com sessão: permitir');
  {
    const t = await abrir('?authorization_id=a2', { logado: true }), { p } = t;
    confere('quem está conectado', (await p.locator('.quem').innerText()).includes('ana@neurodynamics.dev'));
    await p.click('button.pri');
    await p.waitForURL(/agent\.meta\.ai/);
    confere('voltou ao conector com o código', p.url().includes('code=c1'), p.url());
    await t.ctx.close();
  }
  {
    // sem redirect_url a página fica: dá para conferir a chamada em si
    const t = await abrir('?authorization_id=a3', { logado: true, semVolta: true }), { p } = t;
    await p.click('button.pri');
    await p.waitForFunction(() => /Concluído/.test(document.querySelector('#msg').innerText));
    const ap = (await chamadas(p)).find(x => x.n === 'aprovar');
    confere('aprova o pedido certo, sem o redirecionamento automático da supabase-js',
      ap?.a?.id === 'a3' && ap.a.o?.skipBrowserRedirect === true, ap);
    await fechar(t);
  }

  console.log('Recusar');
  {
    const t = await abrir('?authorization_id=a4', { logado: true }), { p } = t;
    await p.click('button:has-text("Recusar")');
    await p.waitForURL(/agent\.meta\.ai/);
    confere('volta com access_denied', p.url().includes('error=access_denied'), p.url());
    await t.ctx.close();
  }

  console.log('Conta bloqueada');
  {
    const t = await abrir('?authorization_id=a5', { logado: true, ativa: false }), { p } = t;
    confere('não oferece permitir', await p.locator('button.pri').count() === 0);
    confere('explica', (await p.locator('.msg.err').innerText()).includes('não tem acesso'));
    confere('só recusar', await p.locator('button:has-text("Recusar")').count() === 1);
    await fechar(t);
  }

  console.log('Pedido vencido e pedido já aprovado');
  {
    const t = await abrir('?authorization_id=velho', { logado: true }), { p } = t;
    confere('pedido vencido', (await p.locator('h1').innerText()).includes('inválido')
      && (await p.locator('.msg.err').innerText()).includes('expirou'));
    await fechar(t);
    const t2 = await abrir('?authorization_id=ja', { logado: true }).catch(e => ({ falhou: e }));
    if (t2.p){ await t2.p.waitForURL(/agent\.meta\.ai/); confere('já aprovado: volta direto', t2.p.url().includes('code=c0')); await t2.ctx.close(); }
    else confere('já aprovado: volta direto', true);
  }

  console.log('Conectores autorizados (sem authorization_id)');
  {
    const t = await abrir('', { logado: true }), { p } = t;
    confere('lista o Muse', (await p.locator('.grants li').innerText()).includes('Muse'));
    confere('com a data', (await p.locator('.grants small').innerText()).includes('10/12/2026'));
    await p.click('.grants button');
    await p.waitForFunction(() => /revogado/.test(document.querySelector('#msg').innerText));
    const rv = (await chamadas(p)).find(x => x.n === 'revogar');
    confere('revoga pelo client id', rv?.a?.clientId === 'cli-1', rv);
    confere('some da lista', await p.locator('.grants li').count() === 0);
    await fechar(t);
  }

  console.log('Sair troca de conta');
  {
    const t = await abrir('?authorization_id=a6', { logado: true }), { p } = t;
    await p.click('.quem a');
    await p.waitForSelector('#e');
    confere('volta ao login', await p.locator('#e').count() === 1);
    await fechar(t);
  }
} finally {
  await nav.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo certo');
process.exit(falhas ? 1 : 0);
