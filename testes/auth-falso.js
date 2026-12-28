/* Um Supabase Auth de mentira, em memória, para os testes da entrada única
   (sso.mjs e entrar.mjs). Responde o que a supabase-js de verdade pergunta:
   senha, renovação com rotação e detecção de reuso, PKCE, link e código por
   e-mail, segunda etapa, chave de acesso, saída por alcance e as funções do
   banco. Nenhuma assinatura é conferida: aqui se testa o navegador, não a
   criptografia do servidor. Dados fictícios. */
import { randomBytes, createHash } from 'node:crypto';

const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const agora = () => Math.floor(Date.now() / 1000);
const id = () => { const h = randomBytes(16).toString('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20)}`; };

export class AuthFalso {
  constructor({ dura = 3600, reuso = 10, config = {} } = {}) {
    Object.assign(this, { dura, reuso, contas: [], sessoes: new Map(), renovacoes: new Map(), codigos: new Map(), chaves: [], pedidos: [], rpc: {}, funcoes: {}, fora: false,
      config: { external: { google:true, email:true }, disable_signup: false, passkeys_enabled: true, ...config } });
  }
  /** Cria uma conta e a devolve. */
  conta({ email, senha = 'senha-de-teste', totp = false, meta = {} }) {
    const c = { id: id(), email, senha, meta, factors: totp ? [{ id: id(), factor_type:'totp', status:'verified', friendly_name:'App', created_at:new Date().toISOString() }] : [] };
    this.contas.push(c); return c;
  }
  usuario(c) {
    return { id:c.id, aud:'authenticated', role:'authenticated', email:c.email, email_confirmed_at:new Date().toISOString(), phone:'', app_metadata:{ provider:'email', providers:['email'] },
      user_metadata:c.meta, identities:[{ id:c.id, provider:'email', identity_data:{ email:c.email } }], factors:c.factors, created_at:new Date().toISOString() };
  }
  /** Abre uma sessão e devolve os tokens, como o servidor faria. */
  abrir(c, metodo = 'password') {
    const s = { id: id(), conta:c, aal:'aal1', amr:[{ method:metodo, timestamp:agora() }] };
    this.sessoes.set(s.id, s); return this.tokens(s);
  }
  tokens(s, extra = {}) {
    const t = agora(), r = randomBytes(9).toString('base64url');
    this.renovacoes.set(r, { sessao:s.id, usada:0 });
    const access_token = [b64({ alg:'ES256', typ:'JWT' }), b64({ sub:s.conta.id, aud:'authenticated', role:'authenticated', email:s.conta.email, session_id:s.id, aal:s.aal, amr:s.amr,
      iat:t, exp:t + this.dura, app_metadata:{ provider:'email' }, user_metadata:s.conta.meta, jti:randomBytes(6).toString('hex') }), b64('assinatura')].join('.');
    return { access_token, token_type:'bearer', expires_in:this.dura, expires_at:t + this.dura, refresh_token:r, user:this.usuario(s.conta), ...extra };
  }
  /** Um código de volta (PKCE), como o que chega depois do Google. */
  codigoPara(c, desafio, metodo = 'oauth') { const k = randomBytes(8).toString('hex'); this.codigos.set(k, { conta:c, desafio, metodo }); return k; }
  daPessoa(cab) {
    const t = /^Bearer (.+)$/.exec(cab.authorization || '')?.[1];
    try { const c = JSON.parse(Buffer.from(t.split('.')[1], 'base64url')); return this.sessoes.get(c.session_id) || null; } catch { return null; }
  }
  vezes(caminho) { return this.pedidos.filter(p => p.caminho.startsWith(caminho)).length; }
  ultimo(caminho) { return this.pedidos.filter(p => p.caminho.startsWith(caminho)).at(-1); }

  /** { metodo, url, corpo, cabecalhos } → { status, corpo } */
  async responder({ metodo, url, corpo, cabecalhos }) {
    const u = new URL(url), q = Object.fromEntries(u.searchParams), b = corpo ? JSON.parse(corpo) : {};
    const caminho = u.pathname;
    if (metodo === 'OPTIONS') return { status:204 };
    this.pedidos.push({ metodo, caminho: caminho + (q.grant_type ? `:${q.grant_type}` : '') + (q.scope && caminho.endsWith('logout') ? `:${q.scope}` : ''), corpo:b, busca:q });
    const erro = (status, error_code, msg) => ({ status, corpo:{ code:status, error_code, msg: msg || error_code } });
    if (this.fora) return erro(503, 'unexpected_failure', 'fora do ar');
    const rpc = /^\/rest\/v1\/rpc\/(\w+)$/.exec(caminho);
    if (rpc) {
      const f = this.rpc[rpc[1]];
      if (f === undefined) return { status:404, corpo:{ code:'PGRST202', message:`função ${rpc[1]} não existe` } };
      const r = await (typeof f === 'function' ? f(b, this.daPessoa(cabecalhos)?.conta) : f);
      return { status:200, corpo:r === undefined ? null : r };
    }
    const rota = caminho.replace('/auth/v1', '');
    if (this.funcoes[rota]) return this.funcoes[rota]({ metodo, corpo:b, q, erro });
    if (rota === '/settings') return { status:200, corpo:this.config };
    if (rota === '/token') {
      if (q.grant_type === 'password') {
        const c = this.contas.find(x => x.email === b.email);
        return c && c.senha === b.password ? { status:200, corpo:this.abrir(c) } : erro(400, 'invalid_credentials', 'Invalid login credentials');
      }
      if (q.grant_type === 'pkce') {
        const k = this.codigos.get(b.auth_code); this.codigos.delete(b.auth_code);
        if (!k) return erro(404, 'flow_state_not_found');
        const conf = createHash('sha256').update(b.code_verifier || '').digest('base64url');
        if (k.desafio && k.desafio !== conf && k.desafio !== b.code_verifier) return erro(400, 'bad_code_verifier');
        const s = this.abrir(k.conta, k.metodo);
        return { status:200, corpo:k.metodo === 'oauth' ? { ...s, provider_token:'token-do-google', provider_refresh_token:'renovacao-do-google' } : s };
      }
      const r = this.renovacoes.get(b.refresh_token), s = r && this.sessoes.get(r.sessao);
      if (!s) return erro(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      if (r.usada && agora() - r.usada > this.reuso) { this.sessoes.delete(s.id); return erro(400, 'refresh_token_already_used', 'Invalid Refresh Token: Already Used'); }
      r.usada ||= agora();
      return { status:200, corpo:this.tokens(s) };
    }
    if (rota === '/otp' || rota === '/recover' || rota === '/resend' || rota === '/signup') {
      if (rota !== '/signup') return { status:200, corpo:{} };
      if (this.contas.some(c => c.email === b.email)) return { status:200, corpo:{ ...this.usuario({ id:id(), email:b.email, meta:{}, factors:[] }), identities:[] } };
      const c = this.conta({ email:b.email, senha:b.password, meta:b.data || {} });
      return { status:200, corpo:this.semConfirmar ? this.abrir(c) : this.usuario(c) };
    }
    if (rota === '/verify') {
      const c = b.token_hash ? this.contas.find(x => 'hash-' + x.email === b.token_hash) : b.token === '123456' && this.contas.find(x => x.email === b.email);
      return c ? { status:200, corpo:this.abrir(c, 'otp') } : erro(403, 'otp_expired', 'Token has expired or is invalid');
    }
    if (rota === '/passkeys/authentication/options') return { status:200, corpo:{ challenge_id:'desafio-1', options:{ challenge:b64('desafio'), rpId:'neurodynamics.dev', allowCredentials:[], userVerification:'preferred', timeout:60000 } } };
    if (rota === '/passkeys/authentication/verify') {
      const c = this.chaves.find(k => k.credencial === b.credential?.id)?.conta;
      return c ? { status:200, corpo:this.abrir(c, 'passkey') } : erro(400, 'webauthn_verification_failed');
    }
    const s = this.daPessoa(cabecalhos);
    if (rota === '/logout') {
      if (s) for (const x of [...this.sessoes.values()])
        if (x.conta === s.conta && (q.scope === 'global' || (q.scope === 'others' ? x.id !== s.id : x.id === s.id))) this.sessoes.delete(x.id);
      return { status:204 };
    }
    if (!s) return erro(403, 'session_not_found', 'Session from session_id claim in JWT does not exist');
    if (rota === '/user' && metodo === 'PUT') {
      if (b.password && s.conta.factors.some(f => f.status === 'verified') && s.aal !== 'aal2') return erro(401, 'insufficient_aal', 'AAL2 session is required');
      if (b.password && b.password.length < 8) return erro(422, 'weak_password', 'Password should be at least 8 characters');
      if (b.password && b.password === s.conta.senha) return erro(422, 'same_password', 'New password should be different');
      if (b.password) s.conta.senha = b.password;
      return { status:200, corpo:this.usuario(s.conta) };
    }
    if (rota === '/user') return { status:200, corpo:this.usuario(s.conta) };
    if (rota === '/factors') {
      const f = { id:id(), factor_type:'totp', status:'unverified', friendly_name:b.friendly_name, created_at:new Date().toISOString() }; s.conta.factors.push(f);
      return { status:200, corpo:{ id:f.id, type:'totp', friendly_name:f.friendly_name, totp:{ secret:'JBSWY3DPEHPK3PXP', uri:'otpauth://totp/NRO?secret=JBSWY3DPEHPK3PXP', qr_code:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path fill="#fff" d="M0 0h10v10H0z"/><path d="M1 1h3v3H1zM6 1h3v3H6zM1 6h3v3H1zM5 5h2v2H5z"/></svg>' } } };
    }
    const fator = /^\/factors\/([\w-]+)(?:\/(challenge|verify))?$/.exec(rota), f = fator && s.conta.factors.find(x => x.id === fator[1]);
    if (fator && !f) return erro(404, 'mfa_factor_not_found');
    if (fator?.[2] === 'challenge') return { status:200, corpo:{ id:id(), type:'totp', expires_at:agora() + 300 } };
    if (fator?.[2] === 'verify') {
      if (b.code !== '246810') return erro(422, 'mfa_verification_failed', 'Invalid TOTP code entered');
      f.status = 'verified'; s.aal = 'aal2';
      s.amr = [{ method:'totp', timestamp:agora() - (this.atraso || 0) }, ...s.amr.filter(a => a.method !== 'totp')];
      return { status:200, corpo:this.tokens(s) };
    }
    if (fator && metodo === 'DELETE') { s.conta.factors = s.conta.factors.filter(x => x !== f); return { status:200, corpo:{ id:f.id } }; }
    return erro(404, 'not_found', `${metodo} ${rota}`);
  }
}

export const CORS = { 'access-control-allow-origin':'*', 'access-control-allow-headers':'*, authorization, apikey, content-type, x-client-info, x-supabase-api-version', 'access-control-allow-methods':'*, PUT, DELETE, PATCH', 'access-control-expose-headers':'*' };
