/* ============================================================
   provisionar.test.ts: a provisão no Google e no GitHub, sem rede:
   o fetch é falso, guarda quem está em cada lugar e anota cada
   chamada. Confere que aplicar duas vezes dá no mesmo, que papel alto
   nunca é dado, que o token pedido é o menor possível, que falha vira
   tarefa com passo escrito e que ninguém sem permissão chama.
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
let chamadas: Chamada[] = [], fila: unknown[] = [], registros: Record<string, unknown>[] = [], pessoa: Record<string, unknown> = {};
const mundo = { time: new Map<string, string>(), papelTime: "member", repo: new Map<string, string>(), porTime: new Set<string>(), convites: [] as { id: number; invitee: { login: string } }[], deFora: true,
  grupo: new Set<string>(), drive: [] as Record<string, unknown>[] };
let falhar: (u: string, metodo: string) => Response | null = () => null;
const zerar = () => { chamadas = []; fila = []; registros = []; esperas.length = 0; vars = { ...CHEIO }; falhar = () => null; mundo.time.clear(); mundo.papelTime = "member"; mundo.repo.clear(); mundo.porTime.clear(); mundo.convites = []; mundo.deFora = false; mundo.grupo.clear(); mundo.drive = []; };
const j = (c: unknown, s = 200, cab: Record<string, string> = {}) => new Response(s === 204 ? null : JSON.stringify(c), { status: s, headers: cab });
const carga = (t: string) => JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString());

globalThis.fetch = (async (alvo: string, op: RequestInit = {}) => {
  const u = new URL(String(alvo)), metodo = op.method ?? "GET", corpo = String(op.body ?? ""), k = u.pathname; chamadas.push({ url: u.href, metodo, corpo, cab: new Headers(op.headers) });
  const f = falhar(u.href, metodo); if (f) return f;
  if (u.host === "proj.supabase.co") {
    if (k === "/auth/v1/user") return pessoa.valida ? j({ id: "u1" }) : j({ message: "sessão não existe" }, 403);
    if (k.endsWith("/conta_ativa")) return j(true); if (k.endsWith("/papel_atual")) return j(pessoa.papel);
    if (k.endsWith("/provisao_proximas")) { const p = JSON.parse(corpo).p; return j({ status: "ok", itens: p.ensaio ? fila : fila.splice(0, p.limite) }); }
    if (k.endsWith("/provisao_registrar")) { registros.push(JSON.parse(corpo).p); return j({ status: "ok" }); }
  }
  if (u.host === "api.github.com") {
    if (k.endsWith("/access_tokens")) return j({ token: "ghs_token" }, 201);
    const t = /\/orgs\/org-teste\/teams\/firmware\/memberships\/(.+)$/.exec(k);
    if (t) {
      if (metodo === "GET") return mundo.time.has(t[1]) ? j({ state: mundo.time.get(t[1]), role: mundo.papelTime }) : j({ message: "Not Found" }, 404);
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

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
