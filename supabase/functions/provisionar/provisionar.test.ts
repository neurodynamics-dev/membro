/* ============================================================
   provisionar.test.ts: a provisão no Google e no GitHub, sem rede:
   o fetch é falso, guarda quem está em cada lugar e anota cada
   chamada. Confere que aplicar duas vezes dá no mesmo, que papel alto
   nunca é dado, que o token pedido é o menor possível, que falha vira
   tarefa com passo escrito e que ninguém sem permissão chama. Na
   ligação de um grupo: quem falta entra, só sai quem o SOMA incluiu,
   a trava segura a retirada em massa e leitura pela metade não muda
   nada.
   Rode com Node 22+:  node --experimental-strip-types provisionar.test.ts
   ============================================================ */
import { generateKeyPairSync, verify } from "node:crypto";

const par = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PK1 = par.privateKey.export({ type: "pkcs1", format: "pem" }) as string, PK8 = par.privateKey.export({ type: "pkcs8", format: "pem" }) as string;
const SEGREDO = "segredo-de-teste-com-tamanho", CHEIO: Record<string, string> = {
  SUPABASE_URL: "https://proj.supabase.co", SUPABASE_ANON_KEY: "chave-anon", SUPABASE_SERVICE_ROLE_KEY: "chave-servico", PROVISAO_SEGREDO: SEGREDO,
  GITHUB_ORG: "org-teste", GITHUB_APP_ID: "123", GITHUB_APP_INSTALACAO: "456", GITHUB_APP_CHAVE: PK1.replace(/\n/g, "\\n"),
  GOOGLE_PROVISAO_CONTA: JSON.stringify({ client_email: "conta@teste.iam.gserviceaccount.com", private_key: PK8 }) };
let vars = { ...CHEIO };
(globalThis as Record<string, unknown>).Deno = { env: { get: (k: string) => vars[k] }, serve() { /* os testes chamam servir() direto */ } };
const m = await import("./index.ts");
const esperas: number[] = []; m.relogio.dormir = (ms: number) => { esperas.push(ms); return Promise.resolve(); };

let falhas = 0;
const ok = (n: string, c: boolean, extra: unknown = "") => { console.log((c ? "  ok  " : " FAIL ") + n + (c ? "" : "  << " + JSON.stringify(extra))); if (!c) falhas++; };

/* ---------------- os provedores e o banco falsos ---------------- */

interface Chamada { url: string; metodo: string; corpo: string; cab: Headers; }
let chamadas: Chamada[] = [], fila: unknown[] = [], registros: Record<string, unknown>[] = [], filaLig: unknown[] = [], relatos: Record<string, unknown>[] = [], pessoa: Record<string, unknown> = {};
const mundo = { time: new Map<string, string>(), papelTime: "member", repo: new Map<string, string>(), porTime: new Set<string>(), convites: [] as { id: number; invitee: { login: string } }[], deFora: true,
  grupo: new Set<string>(), drive: [] as Record<string, unknown>[],
  /* para as ligações: a lista inteira do grupo e do time, em páginas de "pagina" */
  papeis: new Map<string, string>(), mantem: new Set<string>(), filhos: new Set<string>(), repoTime: new Map<string, string>(), pagina: 500 };
let falhar: (u: string, metodo: string) => Response | null = () => null;
const zerar = () => { chamadas = []; fila = []; registros = []; esperas.length = 0; vars = { ...CHEIO }; falhar = () => null; mundo.time.clear(); mundo.papelTime = "member"; mundo.repo.clear(); mundo.porTime.clear(); mundo.convites = []; mundo.deFora = false; mundo.grupo.clear(); mundo.drive = []; filaLig = []; relatos = []; mundo.papeis.clear(); mundo.mantem.clear(); mundo.filhos.clear(); mundo.repoTime.clear(); mundo.pagina = 500; };
const j = (c: unknown, s = 200, cab: Record<string, string> = {}) => new Response(s === 204 ? null : JSON.stringify(c), { status: s, headers: cab });
const carga = (t: string) => JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString());

globalThis.fetch = (async (alvo: string, op: RequestInit = {}) => {
  const u = new URL(String(alvo)), metodo = op.method ?? "GET", corpo = String(op.body ?? ""), k = u.pathname; chamadas.push({ url: u.href, metodo, corpo, cab: new Headers(op.headers) });
  const f = falhar(u.href, metodo); if (f) return f;
  if (u.host === "proj.supabase.co") {
    if (k === "/auth/v1/user") return pessoa.valida ? j({ id: "u1" }) : j({ message: "sessão não existe" }, 403);
    if (k.endsWith("/conta_ativa")) return j(true); if (k.endsWith("/papel_atual")) return j(pessoa.papel);
    if (k.endsWith("/provisao_proximas")) { const p = JSON.parse(corpo).p; return j({ status: "ok", itens: p.ensaio ? fila : fila.splice(0, p.limite) }); }
    if (k.endsWith("/ligacoes_proximas")) { const p = JSON.parse(corpo).p; return j({ status: "ok", itens: p.ensaio ? filaLig : filaLig.splice(0, p.limite) }); }
    if (k.endsWith("/ligacao_registrar")) { relatos.push(JSON.parse(corpo).p); return j({ status: "ok", estado: "em_dia" }); }
    if (k.endsWith("/provisao_registrar")) { registros.push(JSON.parse(corpo).p); return j({ status: "ok" }); }
  }
  if (u.host === "api.github.com") {
    if (k.endsWith("/access_tokens")) return j({ token: "ghs_token" }, 201);
    const pag = (l: unknown[]) => { const n = Number(u.searchParams.get("per_page")), a = (Number(u.searchParams.get("page")) - 1) * n; return j(l.slice(a, a + n)); };
    if (k === "/orgs/org-teste/teams/firmware/members") { const alto = u.searchParams.get("role") === "maintainer"; return pag([...mundo.time].filter(([c, s]) => s === "active" && mundo.mantem.has(c) === alto).map(([c]) => ({ login: c, inherited: mundo.filhos.has(c) }))); }
    if (k === "/orgs/org-teste/teams/firmware/invitations") return pag([...[...mundo.time].filter(([, s]) => s === "pending").map(([c]) => ({ login: c })), { login: null, email: "fora@exemplo.com" }]);
    const tr = /\/orgs\/org-teste\/teams\/firmware\/repos\/org-teste\/(.+)$/.exec(k);
    if (tr) {
      const ordem = ["pull", "triage", "push", "maintain", "admin"], tem = mundo.repoTime.get(tr[1]);
      if (metodo === "GET") return tem ? j({ permissions: Object.fromEntries(ordem.map((x, n) => [x, n <= ordem.indexOf(tem)])) }) : j({ message: "Not Found" }, 404);
      if (metodo === "PUT") mundo.repoTime.set(tr[1], JSON.parse(corpo).permission); else mundo.repoTime.delete(tr[1]);
      return j(null, 204);
    }
    const t = /\/orgs\/org-teste\/teams\/firmware\/memberships\/(.+)$/.exec(k);
    if (t) {
      if (metodo === "GET") return mundo.time.has(t[1]) ? j({ state: mundo.time.get(t[1]), role: mundo.mantem.has(t[1]) ? "maintainer" : mundo.papelTime }) : j({ message: "Not Found" }, 404);
      if (metodo === "PUT") { mundo.papelTime = JSON.parse(corpo).role; mundo.time.set(t[1], mundo.deFora ? "pending" : "active"); return j({ state: mundo.time.get(t[1]) }); }
      return mundo.time.delete(t[1]) ? j(null, 204) : j({ message: "Not Found" }, 404);
    }
    if (k === "/repos/org-teste/site/invitations") return j(mundo.convites);
    const inv = /\/invitations\/(\d+)$/.exec(k); if (inv) { mundo.convites = mundo.convites.filter((x) => x.id !== +inv[1]); return j(null, 204); }
    const c = /\/repos\/org-teste\/site\/collaborators\/([^/]+)(\/permission)?$/.exec(k);
    if (c?.[2]) return j({ role_name: mundo.repo.get(c[1]) ?? "none" });
    if (c) {
      if (metodo === "GET") return mundo.repo.has(c[1]) || mundo.porTime.has(c[1]) ? j(null, 204) : j({ message: "Not Found" }, 404);
      if (metodo === "DELETE") { mundo.repo.delete(c[1]); return j(null, 204); }
      if (mundo.deFora) { mundo.convites.push({ id: 7, invitee: { login: c[1] } }); return j({ id: 7 }, 201); }
      mundo.repo.set(c[1], JSON.parse(corpo).permission); return j(null, 204);
    }
  }
  if (u.host === "oauth2.googleapis.com") return j({ access_token: "ya29.token" });
  if (u.host === "cloudidentity.googleapis.com") {
    if (k.endsWith("groups:lookup")) return u.searchParams.get("groupKey.id") === "projetos@exemplo.com" ? j({ name: "groups/g1" }) : j({ error: { message: "not found" } }, 403);
    if (k.endsWith("memberships:lookup")) { const q = u.searchParams.get("memberKey.id")!; return mundo.grupo.has(q) ? j({ name: `groups/g1/memberships/${q}` }) : j({ error: { message: "nf" } }, 404); }
    if (metodo === "GET" && k.endsWith("/memberships")) {
      const l = [...mundo.grupo], a = Number(u.searchParams.get("pageToken") ?? 0), b = a + mundo.pagina;
      return j({ memberships: l.slice(a, b).map((c) => ({ name: `groups/g1/memberships/${c}`, type: "USER", preferredMemberKey: { id: c }, roles: [{ name: "MEMBER" }, ...(mundo.papeis.has(c) ? [{ name: mundo.papeis.get(c) }] : [])] })), ...(b < l.length ? { nextPageToken: String(b) } : {}) });
    }
    if (metodo === "POST") { const q = JSON.parse(corpo).preferredMemberKey.id; if (mundo.grupo.has(q)) return j({ error: { message: "exists" } }, 409); mundo.grupo.add(q); return j({ done: true }); }
    mundo.grupo.delete(decodeURIComponent(k.split("/").pop()!)); return j({});
  }
  if (u.host === "www.googleapis.com") {
    const id = /permissions\/(.+)$/.exec(k)?.[1];
    if (metodo === "GET") return j({ permissions: mundo.drive });
    if (metodo === "POST") { const p = { id: `p${mundo.drive.length + 1}`, ...JSON.parse(corpo) }; mundo.drive.push(p); return j({ id: p.id }); }
    if (metodo === "PATCH") { mundo.drive.find((x) => x.id === id)!.role = JSON.parse(corpo).role; return j({ id }); }
    mundo.drive = mundo.drive.filter((x) => x.id !== id); return j(null, 204);
  }
  return j({ message: `sem resposta para ${u.href}` }, 500);
}) as typeof fetch;

type Cfg = Record<string, unknown>;
const ordem = (provisao: "google" | "github", cfg: Cfg, x: Record<string, unknown> = {}) => ({ acesso_id: "a1", operacao: "conceder", chave: "k1", tentativa: 1, provisao, cfg, nivel: "leitura", vence_em: null, referencia: null,
  pessoa: { registro: 7, nome: "Ana Lima" }, contas: { google: "ana@exemplo.com", github: "ana-lima" }, item: { id: "i1", nome: "Site", url: null }, ...x }) as Parameters<typeof m.aplicar>[0];
const TIME = { alvo: "time", time: "firmware" }, REPO = { alvo: "repositorio", repo: "site" }, GRUPO = { alvo: "grupo", grupo: "projetos@exemplo.com" }, PASTA = { alvo: "drive", arquivo: "pasta-de-teste-01" };
const mudou = () => chamadas.filter((c) => c.metodo !== "GET" && !/access_tokens|\/token$|rpc/.test(c.url));

/* ---------------- os casos ---------------- */

console.log("GitHub, time");
{
  zerar(); let r = await m.aplicar(ordem("github", TIME));
  ok("põe no time, como membro", r.resultado === "feito" && mundo.time.get("ana-lima") === "active" && JSON.parse(mudou()[0].corpo).role === "member", r);
  const t = chamadas.find((c) => c.url.endsWith("/access_tokens"))!, jwt = t.cab.get("authorization")!.slice(7), [a, b, s] = jwt.split(".");
  ok("o token pedido só mexe em membros", JSON.stringify(JSON.parse(t.corpo)) === '{"permissions":{"members":"write"}}', t.corpo);
  ok("a assinatura confere, com a chave como o GitHub entrega", verify("sha256", Buffer.from(`${a}.${b}`), par.publicKey, Buffer.from(s, "base64url")) && carga(jwt).iss === "123" && carga(jwt).exp - carga(jwt).iat <= 600);
  chamadas = []; r = await m.aplicar(ordem("github", TIME)); ok("de novo: nada muda", r.resultado === "feito" && mudou().length === 0, r);
  mundo.papelTime = "maintainer"; r = await m.aplicar(ordem("github", TIME)); ok("quem é mantenedor não é rebaixado", mundo.papelTime === "maintainer");
  r = await m.aplicar(ordem("github", TIME, { operacao: "retirar" })); ok("tira do time", r.resultado === "feito" && !mundo.time.has("ana-lima"), r);
  r = await m.aplicar(ordem("github", TIME, { operacao: "retirar" })); ok("tirar de novo: já estava fora", r.codigo === "ja_estava_fora", r);
  mundo.deFora = true; r = await m.aplicar(ordem("github", TIME)); ok("fora da organização: fica esperando o convite, sem dizer que entrou", r.resultado === "convite" && !!r.proxima_em, r);
}

console.log("GitHub, repositório");
{
  zerar(); let r = await m.aplicar(ordem("github", { ...REPO, repo: "org-teste/site" }, { nivel: "escrita" }));
  ok("dá o papel do nível", r.resultado === "feito" && mundo.repo.get("ana-lima") === "push", r);
  ok("o token pedido vale para um repositório só", JSON.stringify(JSON.parse(chamadas[0].corpo).repositories) === '["site"]');
  r = await m.aplicar(ordem("github", REPO)); ok("nível menor: baixa o papel", mundo.repo.get("ana-lima") === "pull");
  mundo.repo.set("ana-lima", "admin"); r = await m.aplicar(ordem("github", REPO)); ok("quem já é admin não é rebaixado", r.codigo === "ja_tem_mais" && mundo.repo.get("ana-lima") === "admin", r);
  mundo.porTime.add("ana-lima"); r = await m.aplicar(ordem("github", REPO, { operacao: "retirar" })); ok("ainda entra por um time: avisa, em vez de dizer que tirou", r.resultado === "manual" && r.codigo === "por_outro_caminho" && /remova ana-lima/.test(r.tarefas![0]), r);
  zerar(); mundo.deFora = true; r = await m.aplicar(ordem("github", REPO)); ok("de fora: convite, com a referência", r.resultado === "convite" && r.referencia === "convite:7", r);
  chamadas = []; r = await m.aplicar(ordem("github", REPO, { tentativa: 2, referencia: "convite:7" })); ok("seis horas depois: confere, sem mandar outro convite", r.resultado === "convite" && mudou().length === 0, r);
  mundo.convites = []; mundo.repo.set("ana-lima", "pull"); r = await m.aplicar(ordem("github", REPO, { tentativa: 3, referencia: "convite:7" })); ok("aceitou: feito", r.resultado === "feito" && r.codigo === "aceitou_o_convite", r);
  mundo.convites = [{ id: 9, invitee: { login: "Ana-Lima" } }]; mundo.repo.clear(); r = await m.aplicar(ordem("github", REPO, { operacao: "retirar" })); ok("retirar cancela o convite aberto", r.resultado === "feito" && mundo.convites.length === 0, r);
}

console.log("Google, grupo e pasta");
{
  zerar(); let r = await m.aplicar(ordem("google", GRUPO)); ok("põe no grupo", r.resultado === "feito" && mundo.grupo.has("ana@exemplo.com"), r);
  const jwt = new URLSearchParams(chamadas[0].corpo).get("assertion")!; ok("só o escopo de grupos, e sem agir por ninguém", carga(jwt).scope === "https://www.googleapis.com/auth/cloud-identity.groups" && !("sub" in carga(jwt)));
  r = await m.aplicar(ordem("google", GRUPO)); ok("de novo: já estava", r.codigo === "ja_estava_dentro", r);
  r = await m.aplicar(ordem("google", GRUPO, { operacao: "retirar" })); ok("tira", r.resultado === "feito" && mundo.grupo.size === 0, r);
  r = await m.aplicar(ordem("google", GRUPO, { operacao: "retirar" })); ok("tirar de novo: já estava fora", r.codigo === "ja_estava_fora", r);
  r = await m.aplicar(ordem("google", { alvo: "grupo", grupo: "outro@exemplo.com" })); ok("grupo que a conta não cuida: à mão, com o passo", r.resultado === "manual" && /outro@exemplo\.com e adicione ana@exemplo\.com/.test(r.tarefas![0]), r);

  zerar(); r = await m.aplicar(ordem("google", PASTA)); ok("compartilha a pasta, sem e-mail do Google", r.resultado === "feito" && mundo.drive[0].role === "reader" && mudou()[0].url.includes("sendNotificationEmail=false"), r);
  r = await m.aplicar(ordem("google", PASTA, { nivel: "edicao" })); ok("nível novo: muda o papel, sem duplicar", mundo.drive.length === 1 && mundo.drive[0].role === "writer", mundo.drive);
  chamadas = []; r = await m.aplicar(ordem("google", PASTA, { nivel: "edicao" })); ok("de novo: nada muda", mudou().length === 0 && r.codigo === "ja_estava_dentro", r);
  r = await m.aplicar(ordem("google", PASTA, { operacao: "retirar" })); ok("para de compartilhar", mundo.drive.length === 0 && r.resultado === "feito", r);
  mundo.drive = [{ id: "p1", type: "user", role: "reader", emailAddress: "Ana@exemplo.com", permissionDetails: [{ inherited: true }] }];
  r = await m.aplicar(ordem("google", PASTA, { operacao: "retirar" })); ok("herdado de outra pasta: à mão", r.resultado === "manual" && r.codigo === "por_outro_caminho", r);
}

console.log("O que nunca é automático");
{
  for (const [n, o, c] of [["admin do repositório", ordem("github", { ...REPO, papeis: { admin: "admin" } }, { nivel: "admin" }), "papel_alto"], ["maintain", ordem("github", { ...REPO, papeis: { leitura: "maintain" } }), "papel_alto"], ["dono da pasta", ordem("google", { ...PASTA, papeis: { leitura: "owner" } }), "papel_alto"],
    ["nível que ninguém explicou", ordem("google", PASTA, { nivel: "mestre" }), "nivel_sem_papel"], ["conta que a pessoa não informou", ordem("github", TIME, { contas: { google: null, github: null } }), "sem_conta"],
    ["repositório de outra organização", ordem("github", { alvo: "repositorio", repo: "outra/site" }), "configuracao"], ["caminho no lugar do nome", ordem("github", { alvo: "time", time: "../../user" }), "configuracao"], ["sem configuração", ordem("github", {}), "configuracao"]] as [string, Parameters<typeof m.aplicar>[0], string][]) {
    zerar(); const r = await m.aplicar(o); ok(`${n}: vai para uma pessoa, sem tocar no provedor`, r.resultado === "manual" && r.codigo === c && r.tarefas!.length === 1 && chamadas.length === 0, r);
  }
  zerar(); vars.GITHUB_APP_CHAVE = ""; vars.GOOGLE_PROVISAO_CONTA = "";
  for (const o of [ordem("github", TIME), ordem("google", GRUPO)]) { const r = await m.aplicar(o); ok(`sem credencial (${o.provisao}): vira tarefa`, r.resultado === "manual" && r.codigo === "sem_credencial" && /adicione/.test(r.tarefas![0]) && chamadas.length === 0, r); }
}

console.log("Provedor com problema");
{
  zerar(); let n = 0; falhar = (u) => u.includes("memberships") && n++ < 1 ? j({ message: "calma" }, 429, { "retry-after": "3" }) : null;
  let r = await m.aplicar(ordem("github", TIME)); ok("limite: espera o que o provedor pediu e termina", r.resultado === "feito" && esperas[0] === 3000, [r, esperas]);
  zerar(); falhar = (u) => u.includes("memberships") ? j({ message: "caiu" }, 502) : null; r = await m.aplicar(ordem("github", TIME));
  ok("fora do ar: três vezes, espera crescente, e volta depois", r.resultado === "repetir" && r.codigo === "http_502" && esperas.join() === "1000,2000", [r, esperas]);
  zerar(); falhar = (u) => u.includes("memberships") ? j({ message: "limit" }, 403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 3000) }) : null;
  r = await m.aplicar(ordem("github", TIME)); ok("limite por hora: não fica esperando, marca a hora", r.resultado === "repetir" && esperas.length === 0 && Date.parse(r.proxima_em!) > Date.now() + 2.9e6, r);
  zerar(); falhar = (u) => u.includes("memberships") ? j({ message: "Bad ghs_abcDEF123 token" }, 403) : null; r = await m.aplicar(ordem("github", TIME));
  ok("recusa: à mão, sem segredo no texto", r.resultado === "manual" && !JSON.stringify(r).includes("ghs_abc") && r.detalhe!.includes("[segredo]"), r);
}

console.log("Quem chama");
{
  const chamar = async (cab: Record<string, string>, corpo: unknown = { ensaio: true }) => (await m.servir(new Request("https://f/", { method: "POST", headers: cab, body: JSON.stringify(corpo) }))).status;
  const token = (x: Record<string, unknown>) => ({ authorization: `Bearer ${Buffer.from("{}").toString("base64url")}.${Buffer.from(JSON.stringify({ sub: "u1", aal: "aal2", ...x })).toString("base64url")}.s` });
  zerar(); pessoa = { valida: true, papel: "admin" };
  ok("sem nada: não", await chamar({}) === 403); ok("segredo errado: não", await chamar({ "x-provisao-segredo": "outro" }) === 403); ok("segredo errado com sessão de admin: não", await chamar({ "x-provisao-segredo": "outro", ...token({}) }) === 403);
  ok("segredo certo: sim", await chamar({ "x-provisao-segredo": SEGREDO }) === 200); ok("chave pública: não", await chamar({ authorization: "Bearer chave-anon" }) === 403);
  ok("admin com a segunda etapa: sim", await chamar(token({})) === 200); ok("admin só com a senha: não", await chamar(token({ aal: "aal1" })) === 403); ok("conector de IA de um admin: não", await chamar(token({ client_id: "muse" })) === 403);
  pessoa.papel = "pessoal"; ok("quem não é admin: não", await chamar(token({})) === 403); pessoa = { valida: false, papel: "admin" }; ok("sessão encerrada: não", await chamar(token({})) === 403);
  vars.PROVISAO_SEGREDO = ""; ok("segredo não configurado: o cabeçalho não abre", await chamar({ "x-provisao-segredo": "x" }) === 403); vars.PROVISAO_SEGREDO = "curto"; ok("segredo curto não vale", await chamar({ "x-provisao-segredo": "curto" }) === 403);
}

console.log("A fila e o ensaio");
{
  const chamar = async (corpo: unknown) => await (await m.servir(new Request("https://f/", { method: "POST", headers: { "x-provisao-segredo": SEGREDO }, body: JSON.stringify(corpo) }))).json();
  zerar(); fila = [ordem("github", TIME), ordem("google", PASTA, { acesso_id: "a2", nivel: "mestre" })]; let r = await chamar({ ensaio: true });
  ok("ensaio: diz o que faria e o que iria para uma pessoa", r.itens[0].faria === "Pôr ana-lima no time firmware" && r.itens[0].automatico && r.itens[1].codigo === "nivel_sem_papel", r);
  ok("ensaio: não fala com provedor nem registra", chamadas.every((c) => c.url.startsWith("https://proj.supabase.co")) && registros.length === 0 && mundo.time.size === 0);
  r = await chamar({}); ok("de verdade: uma por vez, até acabar", r.itens.length === 2 && chamadas.filter((c) => c.url.endsWith("provisao_proximas")).slice(1).every((c) => JSON.parse(c.corpo).p.limite === 1), r);
  ok("registra com a chave e a tentativa da ordem", registros[0].chave === "k1" && registros[0].tentativa === 1 && registros[0].resultado === "feito" && registros[1].resultado === "manual", registros);
  zerar(); falhar = (u) => u.endsWith("provisao_proximas") ? j({ message: "função não existe" }, 404) : null; r = await chamar({}); ok("banco sem a 3.0: diz isso, sem quebrar", r.status === "erro", r);
}

console.log("A ligação de um grupo");
{
  type L = Parameters<typeof m.sincronizar>[0]; type R = Awaited<ReturnType<typeof m.sincronizar>>;
  const conta = (c: string, n: number) => ({ registro: n, nome: c, conta: c }), g = (n: string) => `${n}@exemplo.com`;
  const lig = (provedor: "google" | "github", x: Partial<L> = {}): L => ({ ligacao_id: "l1", versao: 3, tentativa: 1, provedor, alvo: provedor === "google" ? "projetos@exemplo.com" : "firmware", modo: "aplicar", liberada: false, grupo: { id: 5, nome: "Projetos" }, pessoas: [], sobras: [], remover: [], recursos: [], ...x });
  const sit = (r: R) => Object.fromEntries((r.pessoas ?? []).map((x) => [x.conta.replace("@exemplo.com", ""), x.situacao])), posta = (r: R) => (r.pessoas ?? []).filter((x) => x.posta).map((x) => x.conta).join();
  const igual = (a: unknown, b: unknown) => JSON.stringify(Object.entries(a as object).sort()) === JSON.stringify(Object.entries(b as object).sort());
  const PASTA_G = { item_id: "r1", nome: "Pasta", cfg: PASTA, nivel: "edicao", acao: "dar" as const }, REPO_G = { item_id: "r2", nome: "Site", cfg: REPO, nivel: "escrita", acao: "dar" as const };
  const escopos = () => chamadas.filter((c) => c.url.endsWith("/token")).map((c) => carga(new URLSearchParams(c.corpo).get("assertion")!).scope.split("/").pop()).join();
  const permissoes = () => chamadas.filter((c) => c.url.endsWith("/access_tokens")).map((c) => JSON.stringify(JSON.parse(c.corpo))).join(" ");

  // Google
  zerar(); for (const c of ["bia", "chefe", "fora", "saiu"]) mundo.grupo.add(g(c)); mundo.papeis.set(g("chefe"), "OWNER");
  const quer = lig("google", { pessoas: [conta(g("ana"), 7), conta(g("bia"), 8)], sobras: [g("saiu")], recursos: [PASTA_G] });
  let r = await m.sincronizar({ ...quer, modo: "conferir" });
  ok("conferir: diz quem falta, quem sobra, quem é de fora e quem tem papel alto", r.resultado === "feito" && igual(sit(r), { ana: "falta", bia: "dentro", chefe: "alta", fora: "estranha", saiu: "sobra" }) && r.recursos![0].situacao === "falta", r);
  ok("conferir: não escreve nada, e a credencial pedida só lê", mudou().length === 0 && escopos() === "cloud-identity.groups.readonly,drive.metadata.readonly", [mudou(), escopos()]);
  chamadas = []; r = await m.sincronizar(quer);
  ok("aplicar: inclui quem falta e retira só quem o SOMA incluiu", igual(sit(r), { ana: "dentro", bia: "dentro", chefe: "alta", fora: "estranha" }) && !mundo.grupo.has(g("saiu")) && mundo.grupo.has(g("fora")) && mundo.grupo.has(g("chefe")) && posta(r) === g("ana"), r);
  ok("a pasta vai para o e-mail do grupo, com o papel do nível e sem e-mail do Google", mundo.drive.length === 1 && mundo.drive[0].type === "group" && mundo.drive[0].role === "writer" && mundo.drive[0].emailAddress === "projetos@exemplo.com" && r.recursos![0].referencia === "p1" && mudou().some((c) => c.url.includes("sendNotificationEmail=false")), r.recursos);
  chamadas = []; r = await m.sincronizar({ ...quer, sobras: [] }); ok("segunda rodada: nenhuma mudança", mudou().length === 0 && r.resultado === "feito" && posta(r) === "" && r.recursos![0].situacao === "dentro" && !r.recursos![0].referencia, [mudou(), r]);
  r = await m.sincronizar({ ...quer, sobras: [], remover: [g("fora"), g("chefe")] }); ok("conta de fora sai quando alguém manda; proprietário, nem assim", !mundo.grupo.has(g("fora")) && mundo.grupo.has(g("chefe")) && sit(r).chefe === "alta", r);
  mundo.papeis.set(g("bia"), "MANAGER"); r = await m.sincronizar({ ...quer, pessoas: [conta(g("ana"), 7)], sobras: [g("bia")] }); ok("quem o SOMA incluiu e virou administrador do grupo não sai sozinho", mundo.grupo.has(g("bia")) && sit(r).bia === "alta", r);
  const tira = { ...PASTA_G, acao: "tirar" as const };
  r = await m.sincronizar(lig("google", { recursos: [{ ...tira, referencia: null }] })); ok("pasta que já era do grupo antes do SOMA: fica, e avisa", mundo.drive.length === 1 && r.recursos![0].situacao === "alta" && r.recursos![0].codigo === "fora_do_soma", r);
  r = await m.sincronizar(lig("google", { modo: "conferir", recursos: [{ ...tira, referencia: "p1" }] })); ok("conferir não deixa de compartilhar", mundo.drive.length === 1 && r.recursos![0].codigo === "a_retirar", r);
  r = await m.sincronizar(lig("google", { recursos: [{ ...tira, referencia: "p1" }] })); ok("a que o SOMA compartilhou sai", mundo.drive.length === 0 && r.recursos![0].situacao === "tirado", r);
  mundo.drive = [{ id: "p1", type: "group", role: "organizer", emailAddress: "Projetos@exemplo.com" }]; chamadas = []; r = await m.sincronizar(lig("google", { recursos: [PASTA_G, { ...PASTA_G, item_id: "r9", nivel: "mestre" }] }));
  ok("papel alto na pasta não é rebaixado, e nível sem papel não vira palpite", mudou().length === 0 && r.recursos![0].situacao === "alta" && r.recursos![1].codigo === "nivel_sem_papel", r);

  // a trava
  const nove = "abcdefghi".split(""), cheio = () => { zerar(); nove.forEach((c) => mundo.grupo.add(g(c))); }, cinco = nove.slice(0, 5).map(g);
  cheio(); r = await m.sincronizar(lig("google", { pessoas: [conta(g("nova"), 9)], sobras: cinco, recursos: [{ ...tira, referencia: "p1" }] }));
  ok("trava: 5 de 9 não saem, e quem falta entra", r.resultado === "travada" && r.detalhe === "5 de 9 contas sairiam de uma vez." && mundo.grupo.size === 10 && sit(r).nova === "dentro" && Object.values(sit(r)).filter((x) => x === "sobra").length === 5, r);
  r = await m.sincronizar(lig("google", { sobras: cinco, liberada: true })); ok("liberada: saem", r.resultado === "feito" && mundo.grupo.size === 5, r);
  cheio(); r = await m.sincronizar(lig("google", { sobras: cinco.slice(0, 3) })); ok("três contas nunca travam", r.resultado === "feito" && mundo.grupo.size === 6, r);
  zerar(); for (let n = 0; n < 30; n++) mundo.grupo.add(g(`p${n}`)); r = await m.sincronizar(lig("google", { sobras: [0, 1, 2, 3, 4].map((n) => g(`p${n}`)) })); ok("cinco de trinta também não", r.resultado === "feito" && mundo.grupo.size === 25, r);

  // a leitura
  cheio(); mundo.pagina = 4; r = await m.sincronizar(lig("google", { pessoas: nove.map((c, n) => conta(g(c), n)) })); ok("lê todas as páginas antes de comparar", r.pessoas!.length === 9 && mudou().length === 0, r);
  falhar = (u) => u.includes("pageToken=8") ? j({ error: { message: "caiu" } }, 503) : null; chamadas = []; r = await m.sincronizar(lig("google", { pessoas: [conta(g("nova"), 9)], sobras: cinco.slice(0, 2) }));
  ok("a última página falha: volta depois, sem mexer em nada", r.resultado === "repetir" && r.codigo === "indisponivel" && !r.pessoas && mudou().length === 0 && mundo.grupo.size === 9, r);
  cheio(); falhar = (u, k) => u.includes("/files/") && k === "GET" ? j({ error: { message: "caiu" } }, 500) : null; r = await m.sincronizar(lig("google", { pessoas: [conta(g("nova"), 9)], recursos: [PASTA_G] })); ok("a leitura da pasta falha: idem", r.resultado === "repetir" && mudou().length === 0, r);
  falhar = (u) => u.includes("/files/") ? j({ error: { message: "sem acesso" } }, 404) : null; r = await m.sincronizar(lig("google", { pessoas: [conta(g("nova"), 9)], recursos: [PASTA_G] })); ok("pasta que a conta de serviço não alcança: erro só nela", r.resultado === "feito" && r.recursos![0].codigo === "nao_encontrado" && mundo.grupo.has(g("nova")), r);
  r = await m.sincronizar(lig("google", { alvo: "outro@exemplo.com" })); ok("grupo que a conta não administra: uma pessoa resolve", r.resultado === "manual" && r.codigo === "sem_permissao" && r.detalhe!.includes("403"), r);
  zerar(); vars.GOOGLE_PROVISAO_CONTA = ""; r = await m.sincronizar(lig("google")); ok("sem credencial: diz isso", r.resultado === "manual" && r.codigo === "sem_credencial" && chamadas.length === 0, r);

  // a escrita que falha no meio
  zerar(); falhar = (u, k) => k === "POST" && u.endsWith("/memberships") && mundo.grupo.size === 1 ? j({ error: { message: "caiu" } }, 503) : null;
  r = await m.sincronizar(lig("google", { pessoas: ["ana", "bia", "caio"].map((c, n) => conta(g(c), n)) }));
  ok("provedor cai no meio: guarda quem já entrou, marca o incerto e volta logo", r.resultado === "feito" && igual(sit(r), { ana: "dentro", bia: "erro", caio: "falta" }) && posta(r) === [g("ana"), g("bia")].join() && Date.parse(r.proxima_em!) < Date.now() + 6e5, r);
  zerar(); falhar = (u, k) => k === "POST" && u.endsWith("/memberships") ? j({ done: true, error: { code: 9, message: "fora do domínio" } }) : null; r = await m.sincronizar(lig("google", { pessoas: [conta(g("ana"), 1)] }));
  ok("200 com erro dentro não conta como feito", sit(r).ana === "erro" && r.pessoas![0].codigo === "operacao_9" && posta(r) === "", r);
  zerar(); r = await m.sincronizar(lig("google", { pessoas: [conta(g("ana"), 1), conta(g("bia"), 2)] }), Date.now() - 1); ok("sem tempo: fica para a próxima passagem", r.codigo === "continua" && !!r.proxima_em && mundo.grupo.size === 0 && sit(r).ana === "falta", r);

  // GitHub
  zerar(); for (const c of ["bia", "chefe", "fora", "saiu", "filho"]) mundo.time.set(c, "active"); mundo.time.set("espera", "pending"); mundo.mantem.add("chefe"); mundo.filhos.add("filho");
  const time = lig("github", { pessoas: [conta("ana-lima", 7), conta("bia", 8), conta("espera", 9)], sobras: ["saiu", "filho"], recursos: [REPO_G] });
  r = await m.sincronizar({ ...time, modo: "conferir" }); ok("time, conferir: compara, com o convite aberto, e só lê", igual(sit(r), { "ana-lima": "falta", bia: "dentro", espera: "convite", chefe: "alta", fora: "estranha", saiu: "sobra", filho: "estranha" }) && mudou().length === 0, r);
  ok("os tokens de conferir não escrevem", permissoes() === '{"permissions":{"members":"read"}} {"repositories":["site"],"permissions":{"members":"read","metadata":"read"}}', permissoes());
  mundo.deFora = true; chamadas = []; esperas.length = 0; r = await m.sincronizar(time);
  ok("aplicar: quem é de fora da organização recebe convite", sit(r)["ana-lima"] === "convite" && posta(r) === "ana-lima" && JSON.parse(mudou().find((c) => c.metodo === "PUT")!.corpo).role === "member", r);
  ok("retira só quem o SOMA incluiu; quem vem de um time filho fica", !mundo.time.has("saiu") && mundo.time.has("filho") && mundo.time.has("fora") && r.pessoas!.find((x) => x.conta === "filho")!.codigo === "por_outro_time", r);
  ok("o repositório vai para o time, com o papel do nível", mundo.repoTime.get("site") === "push" && r.recursos![0].referencia === "time:push" && permissoes().includes('"administration":"write"'), r.recursos);
  ok("um segundo entre uma mudança e outra", esperas.filter((x) => x === 1000).length === mudou().length - 1, esperas);
  chamadas = []; r = await m.sincronizar({ ...time, sobras: [] }); ok("segunda rodada: nenhuma mudança, nem outro convite", mudou().length === 0 && sit(r)["ana-lima"] === "convite", mudou());
  r = await m.sincronizar({ ...time, pessoas: [conta("bia", 8)], sobras: ["ana-lima"] }); ok("saiu antes de aceitar: o convite do time cai", !mundo.time.has("ana-lima"), r);
  r = await m.sincronizar(lig("github", { recursos: [{ ...REPO_G, acao: "tirar", referencia: "time:push" }] })); ok("o repositório sai do time", mundo.repoTime.size === 0 && r.recursos![0].situacao === "tirado", r);
  mundo.repoTime.set("site", "maintain"); r = await m.sincronizar(lig("github", { recursos: [REPO_G, { ...REPO_G, item_id: "r3", cfg: { alvo: "repositorio", repo: "outra/site" } }] })); ok("time que mantém o repositório não é rebaixado, e o de outra organização não é tocado", mundo.repoTime.get("site") === "maintain" && r.recursos![0].situacao === "alta" && r.recursos![1].codigo === "configuracao", r);
  zerar(); mundo.time.set("bia", "active"); falhar = (u) => u.includes("/invitations") ? (mundo.mantem.add("bia"), null) : null; r = await m.sincronizar(lig("github", { sobras: ["bia"] })); ok("promovida depois da leitura: não sai", mundo.time.has("bia") && sit(r).bia === "alta" && mudou().length === 0, r);
  zerar(); for (let n = 0; n < 250; n++) mundo.time.set(`p${n}`, "active"); r = await m.sincronizar(lig("github")); ok("time de 250: três páginas, ninguém perdido", r.pessoas!.length === 250 && mudou().length === 0, r.pessoas!.length);
  zerar(); falhar = (u, k) => k === "PUT" ? j({ message: "Must have admin rights" }, 403) : null; r = await m.sincronizar(lig("github", { pessoas: ["a1", "a2", "a3", "a4", "a5"].map((c, n) => conta(c, n)) })); ok("três recusas seguidas: para, porque o problema é a credencial", mudou().length === 3 && sit(r).a5 === "falta" && r.codigo === "sem_permissao" && !r.proxima_em, r);

  // a chamada
  const chamar = async (corpo: unknown) => await (await m.servir(new Request("https://f/", { method: "POST", headers: { "x-provisao-segredo": SEGREDO }, body: JSON.stringify(corpo) }))).json();
  zerar(); fila = [ordem("github", TIME)]; filaLig = [lig("google", { pessoas: [conta(g("ana"), 7)], sobras: [g("x")], recursos: [PASTA_G] })]; let c = await chamar({ ensaio: true });
  ok("ensaio: descreve a ligação sem falar com o provedor", c.itens.length === 1 && c.ligacoes[0].devem_estar[0] === g("ana") && c.ligacoes[0].retiraria[0] === g("x") && c.ligacoes[0].recursos[0].papel === "writer" && chamadas.every((x) => x.url.startsWith("https://proj.supabase.co")) && relatos.length === 0, c);
  c = await chamar({}); ok("de verdade: primeiro as pessoas, depois as ligações", registros.length === 1 && relatos.length === 1 && chamadas.findIndex((x) => x.url.endsWith("provisao_registrar")) < chamadas.findIndex((x) => x.url.endsWith("ligacoes_proximas") && !x.corpo.includes("ensaio")) && c.ligacoes[0].contas.dentro === 1, c);
  ok("responde com a versão e a tentativa da ligação", relatos[0].ligacao_id === "l1" && relatos[0].versao === 3 && relatos[0].tentativa === 1 && relatos[0].resultado === "feito", relatos);
  zerar(); fila = [ordem("github", TIME)]; filaLig = [lig("google")]; await chamar({ ligacao_id: "l1" }); ok("com ligacao_id, só ela", registros.length === 0 && relatos.length === 1 && JSON.parse(chamadas.find((x) => x.url.endsWith("ligacoes_proximas"))!.corpo).p.ligacao_id === "l1");
  zerar(); fila = [ordem("github", TIME)]; filaLig = [lig("google")]; await chamar({ acesso_id: "a1" }); ok("com acesso_id, nenhuma ligação", registros.length === 1 && relatos.length === 0);
  zerar(); filaLig = [lig("google", { pessoas: [conta(g("ana"), 7)] })]; let n = 0; falhar = (u) => u.endsWith("ligacao_registrar") && n++ < 2 ? j({ message: "caiu" }, 500) : null; c = await chamar({}); ok("o registro falha: insiste, para não perder quem incluiu", relatos.length === 1 && c.status === "ok", c);
  zerar(); fila = [ordem("github", TIME)]; falhar = (u) => u.endsWith("ligacoes_proximas") ? j({ message: "função não existe" }, 404) : null; c = await chamar({}); ok("banco sem a parte 9: os acessos por pessoa continuam, e a resposta diz o que faltou", c.status === "parcial" && registros.length === 1 && c.itens.length === 1, c);
  zerar(); mundo.porTime.add("ana-lima"); const a = await m.aplicar(ordem("github", REPO, { operacao: "retirar", pelo_grupo: true })); ok("o acesso avulso que virou do grupo sai sem abrir tarefa", a.resultado === "feito" && a.codigo === "retirado", a);
}

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
