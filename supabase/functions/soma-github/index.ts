/* ============================================================
   soma-github: as ações no GitHub, contadas para a aba Progresso
   NeuroDynamics

   Só lê. Duas portas, no mesmo endereço:

     o GitHub avisa    push, pull_request, pull_request_review e issues,
                       com a assinatura do segredo do webhook
     o banco chama     uma vez por noite, com x-soma-github, para buscar
                       o que algum aviso perdido deixou de fora
                       corpo { dias?, repo? }: 3 dias por padrão, até 400

   O que guarda (public.github_receber): a conta, o tipo da ação, o
   repositório e a hora. O que não guarda: mensagem de commit, título,
   comentário, código, e-mail. A chave de cada ação é a do GitHub, então
   a mesma ação que chega pelas duas portas conta uma vez.

   Conta como a página de perfil do GitHub conta:
     commit        no ramo principal, sem os de junção
     pull request  aberto e mesclado, sempre de quem abriu
     revisão       no pull request de outra pessoa
     issue         aberta, de quem abriu; fechada, de quem fechou
   Robô não entra.

   O aplicativo precisa aceitar instalação em mais de uma conta, e por isso
   qualquer pessoa consegue instalá-lo. GITHUB_LEITURA_CONTAS diz quais
   valem; aviso de outra conta é recusado mesmo com assinatura certa.

   Variáveis de ambiente (LEIAME.md diz como criar cada uma):
     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY     o Supabase injeta
     GITHUB_LEITURA_APP_ID, GITHUB_LEITURA_CHAVE, GITHUB_LEITURA_WEBHOOK
     GITHUB_LEITURA_CONTAS                       separadas por vírgula
     SOMA_GITHUB_SEGREDO                         o mesmo do cofre do banco

   PUBLICAR com "Enforce JWT verification" DESLIGADO: o GitHub não manda
   token. A função confere quem chama ela mesma.
   ============================================================ */

const env = (nome: string): string => (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get(nome) ?? "";
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
/* os testes trocam */
export const relogio = { agora: () => Date.now(), dormir: (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)) };
const TEMPO_CHAMADA = 15_000, TEMPO_TOTAL = 100_000, TENTATIVAS = 3, CORPO_MAXIMO = 5_000_000, GH = "https://api.github.com";

type Dado = Record<string, any>; // auditar: ok, o corpo do GitHub é conferido campo a campo
export interface Evento { chave: string; conta: string; tipo: "commit" | "pr_aberto" | "pr_mesclado" | "revisao" | "issue_aberta" | "issue_fechada"; repo: string; em: string }

/* ---------------- quem chama ---------------- */

const bytes = (t: string) => new TextEncoder().encode(t);
async function hmac(segredo: string, texto: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", bytes(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(texto)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** Compara sem parar na primeira diferença: o tempo não conta onde errou. */
async function igual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([hmac("comparar", a), hmac("comparar", b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
const contas = () => env("GITHUB_LEITURA_CONTAS").toLowerCase().split(",").map((c) => c.trim()).filter(Boolean);
const daEquipe = (repo: unknown) => contas().includes(String(repo ?? "").split("/")[0].toLowerCase());

/* ---------------- o que cada ação vira ---------------- */

const robo = (u: Dado | null | undefined) => !u?.login || u.type === "Bot" || /\[bot\]$/i.test(u.login);
/** Data de fora não anda no futuro: o relógio do computador de quem fez o commit pode estar errado. */
const hora = (v: unknown) => { const t = Date.parse(String(v ?? "")); return Number.isNaN(t) ? null : new Date(Math.min(t, relogio.agora())).toISOString(); };
const um = (chave: string, u: Dado | null | undefined, tipo: Evento["tipo"], repo: string, em: unknown): Evento[] => {
  const h = hora(em); return robo(u) || !h ? [] : [{ chave, conta: String(u!.login).toLowerCase(), tipo, repo, em: h }]; };
const doPr = (p: Dado, repo: string): Evento[] => [...um(`pa:${p.id}`, p.user, "pr_aberto", repo, p.created_at), ...(p.merged_at ? um(`pm:${p.id}`, p.user, "pr_mesclado", repo, p.merged_at) : [])];
const daRevisao = (r: Dado, p: Dado, repo: string): Evento[] => r.user?.login === p.user?.login || !r.submitted_at ? [] : um(`rv:${r.id}`, r.user, "revisao", repo, r.submitted_at);

/** O aviso do GitHub em eventos. Aviso que não interessa vira lista vazia. */
export function doAviso(tipo: string, d: Dado): Evento[] {
  const repo = String(d.repository?.full_name ?? "");
  if (!repo) return [];
  if (tipo === "push") {
    if (d.ref !== `refs/heads/${d.repository.default_branch}`) return [];
    return (d.commits ?? []).filter((c: Dado) => !/^Merge (pull request|branch|remote-tracking|commit|tag)/.test(String(c.message ?? "")))
      .flatMap((c: Dado) => um(`c:${c.id}`, c.author?.username ? { login: c.author.username } : null, "commit", repo, c.timestamp));
  }
  if (tipo === "pull_request") return ["opened", "closed", "reopened"].includes(d.action) ? doPr(d.pull_request ?? {}, repo) : [];
  if (tipo === "pull_request_review") return d.action === "submitted" ? daRevisao(d.review ?? {}, d.pull_request ?? {}, repo) : [];
  if (tipo === "issues") {
    if (d.action === "opened") return um(`ia:${d.issue?.id}`, d.issue?.user, "issue_aberta", repo, d.issue?.created_at);
    if (d.action === "closed") return um(`if:${d.issue?.id}`, d.sender, "issue_fechada", repo, d.issue?.closed_at);
  }
  return [];
}

/* ---------------- o GitHub ---------------- */

const semSegredo = (t: string) => t.replace(/(gh[a-z]_|eyJ)[\w.-]+/g, "[segredo]").slice(0, 200);
async function pedir(url: string, op: RequestInit = {}): Promise<Response> {
  for (let n = 1; ; n++) {
    let r: Response | null = null;
    try { r = await fetch(url, { ...op, signal: AbortSignal.timeout(TEMPO_CHAMADA) }); } catch { /* sem resposta: tenta de novo */ }
    const limite = !!r && (r.status === 429 || (r.status === 403 && (r.headers.has("retry-after") || r.headers.get("x-ratelimit-remaining") === "0")));
    if (r && r.status < 500 && !limite) return r;
    const espera = Math.max(Number(r?.headers.get("retry-after")) * 1000 || 0, 1000 * 2 ** (n - 1));
    if (n >= TENTATIVAS || espera > 20_000) throw new Error(r ? `GitHub respondeu ${r.status}` : "GitHub não respondeu");
    await relogio.dormir(espera);
  }
}
const cab = (t: string) => ({ authorization: `Bearer ${t}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "soma-github" });
const b64url = (b: Uint8Array | string) => btoa(typeof b === "string" ? b : String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const tamanho = (n: number) => n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255];
/** O GitHub entrega a chave em PKCS#1; a Web Crypto só lê PKCS#8. */
function paraPkcs8(pem: string): Uint8Array {
  const limpo = pem.replace(/\\n/g, "\n"), der = Uint8Array.from(atob(limpo.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  if (!/BEGIN RSA PRIVATE KEY/.test(limpo)) return der;
  const miolo = [0x02, 0x01, 0x00, 0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00, 0x04, ...tamanho(der.length), ...der];
  return new Uint8Array([0x30, ...tamanho(miolo.length), ...miolo]);
}
async function jwt(): Promise<string> {
  const t = Math.floor(relogio.agora() / 1000), texto = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify({ iat: t - 60, exp: t + 540, iss: env("GITHUB_LEITURA_APP_ID") }))}`;
  const k = await crypto.subtle.importKey("pkcs8", paraPkcs8(env("GITHUB_LEITURA_CHAVE")) as BufferSource, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  return `${texto}.${b64url(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", k, bytes(texto))))}`;
}
async function ler(url: string, t: string): Promise<any> { // auditar: ok, idem
  const r = await pedir(url, { headers: cab(t) });
  if (r.status === 409) return [];   /* repositório vazio */
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`);
  return r.json();
}
/** Página a página, até a lista acabar ou `chega` dizer que já passou do período. */
async function* paginas(url: string, t: string, chega: (x: Dado) => boolean = () => false): AsyncGenerator<Dado> {
  for (let n = 1; n <= 30; n++) {
    const l: Dado[] = await ler(`${url}${url.includes("?") ? "&" : "?"}per_page=100&page=${n}`, t);
    for (const x of l) { if (chega(x)) return; yield x; }
    if (l.length < 100) return;
  }
}
/** Um repositório, do começo do período até agora. */
export async function doRepositorio(repo: string, desde: string, t: string): Promise<Evento[]> {
  const base = `${GH}/repos/${repo}`, ev: Evento[] = [], dentro = (e: Evento) => e.em >= desde;
  for await (const c of paginas(`${base}/commits?since=${desde}`, t)) if ((c.parents ?? []).length < 2) ev.push(...um(`c:${c.sha}`, c.author, "commit", repo, c.commit?.author?.date));
  for await (const p of paginas(`${base}/pulls?state=all&sort=updated&direction=desc`, t, (x) => x.updated_at < desde)) {
    ev.push(...doPr(p, repo)); for await (const r of paginas(`${base}/pulls/${p.number}/reviews`, t)) ev.push(...daRevisao(r, p, repo));
  }
  for await (const i of paginas(`${base}/issues?state=all&sort=updated&direction=desc&since=${desde}`, t)) if (!i.pull_request) {
    ev.push(...um(`ia:${i.id}`, i.user, "issue_aberta", repo, i.created_at)); if (i.closed_at && i.closed_by) ev.push(...um(`if:${i.id}`, i.closed_by, "issue_fechada", repo, i.closed_at)); }
  return ev.filter(dentro);
}

/* ---------------- o banco ---------------- */

async function guardar(ev: Evento[]): Promise<number> {
  let n = 0;
  for (let i = 0; i < ev.length; i += 500) {
    const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/github_receber`, { method: "POST", headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`, "content-type": "application/json" }, body: JSON.stringify({ p: ev.slice(i, i + 500) }) });
    if (!r.ok) throw new Error(`banco respondeu ${r.status}`);
    n += Number(await r.json()) || 0;
  }
  return n;
}
async function conciliar(p: { dias?: number; repo?: string }) {
  const comeco = relogio.agora(), dias = Math.min(Math.max(Math.trunc(Number(p.dias)) || 3, 1), 400), desde = new Date(comeco - dias * 864e5).toISOString().slice(0, 19) + "Z";
  const app = await jwt(), feitos: unknown[] = [], faltam: string[] = [];
  for (const i of await ler(`${GH}/app/installations?per_page=100`, app)) {
    if (!contas().includes(String(i.account?.login).toLowerCase()) || i.suspended_at) continue;
    /* o token pede só leitura, mesmo que alguém dê mais ao aplicativo */
    const r = await pedir(`${GH}/app/installations/${Number(i.id)}/access_tokens`, { method: "POST", headers: { ...cab(app), "content-type": "application/json" }, body: JSON.stringify({ permissions: { contents: "read", pull_requests: "read", issues: "read", metadata: "read" } }) });
    if (!r.ok) throw new Error(`GitHub recusou a credencial (${r.status})`);
    const t = (await r.json()).token as string, repos: string[] = [];
    for (let n = 1; n <= 10; n++) { const l = (await ler(`${GH}/installation/repositories?per_page=100&page=${n}`, t)).repositories ?? []; repos.push(...l.map((x: Dado) => String(x.full_name))); if (l.length < 100) break; }
    for (const repo of repos.filter((x) => !p.repo || x.toLowerCase() === p.repo.toLowerCase())) {
      if (relogio.agora() - comeco > TEMPO_TOTAL) { faltam.push(repo); continue; }
      /* um repositório com problema não para os outros */
      try { const ev = await doRepositorio(repo, desde, t); feitos.push({ repo, lidos: ev.length, novos: await guardar(ev) }); } catch (x) { console.error("soma-github", repo, semSegredo((x as Error).message)); faltam.push(repo); }
    }
  }
  return { status: faltam.length ? "parcial" : "ok", dias, feitos, faltam };
}

/* ---------------- a porta ---------------- */

export async function servir(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ status: "metodo" }, 405);
  if (Number(req.headers.get("content-length")) > CORPO_MAXIMO) return json({ status: "grande" }, 413);
  const texto = await req.text(), aviso = req.headers.get("x-github-event");
  try {
    if (aviso) {
      const segredo = env("GITHUB_LEITURA_WEBHOOK"), veio = req.headers.get("x-hub-signature-256") ?? "";
      if (!segredo || !(await igual(veio, `sha256=${await hmac(segredo, texto)}`))) return json({ status: "assinatura" }, 401);
      if (aviso === "ping") return json({ status: "ok" });
      const d = JSON.parse(texto) as Dado;
      if (!daEquipe(d.repository?.full_name)) return json({ status: "outra_conta" }, 202);
      const ev = doAviso(aviso, d);
      return json({ status: "ok", novos: ev.length ? await guardar(ev) : 0 });
    }
    const segredo = env("SOMA_GITHUB_SEGREDO");
    if (!segredo || !(await igual(req.headers.get("x-soma-github") ?? "", segredo))) return json({ status: "sem_permissao" }, 403);
    if (!env("GITHUB_LEITURA_APP_ID") || !env("GITHUB_LEITURA_CHAVE") || !contas().length) return json({ status: "sem_credencial" }, 503);
    return json(await conciliar(texto ? JSON.parse(texto) : {}));
  } catch (x) {
    console.error("soma-github", semSegredo((x as Error).message));
    return json({ status: "erro" }, x instanceof SyntaxError ? 400 : 502);
  }
}
(globalThis as { Deno?: { serve(f: (r: Request) => Promise<Response>): void } }).Deno?.serve(servir);
