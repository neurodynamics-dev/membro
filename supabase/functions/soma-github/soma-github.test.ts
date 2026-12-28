/* soma-github.test.ts: sem rede; o fetch é falso e responde como o GitHub.
   Rode com Node 22+:  node --experimental-strip-types soma-github.test.ts */
import { createHmac, generateKeyPairSync } from "node:crypto";
const par = generateKeyPairSync("rsa", { modulusLength: 2048 });
const CHEIO: Record<string, string> = { SUPABASE_URL: "https://proj.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "chave-servico", GITHUB_LEITURA_APP_ID: "123", GITHUB_LEITURA_CHAVE: par.privateKey.export({ type: "pkcs1", format: "pem" }).toString().replace(/\n/g, "\\n"), GITHUB_LEITURA_WEBHOOK: "segredo-do-aviso", GITHUB_LEITURA_CONTAS: "Org-Teste, pessoa", SOMA_GITHUB_SEGREDO: "segredo-do-banco" };
let vars = { ...CHEIO }; (globalThis as any).Deno = { env: { get: (k: string) => vars[k] }, serve() {} };
const m = await import("./index.ts"); m.relogio.agora = () => Date.parse("2026-12-20T12:00:00Z"); m.relogio.dormir = () => Promise.resolve();
let falhas = 0; const ok = (n: string, c: boolean, extra: unknown = "") => { console.log((c ? "  ok  " : " FAIL ") + n + (c ? "" : "  << " + JSON.stringify(extra))); if (!c) falhas++; };

/* o banco e o GitHub falsos */
const banco = new Map<string, any>(), chamadas: { url: string; corpo: string }[] = []; let quebra = 0;
const u = (login: string, type = "User") => ({ login, type }), J = (v: unknown, status = 200, headers = {}) => new Response(JSON.stringify(v), { status, headers });
const commits = Array.from({ length: 130 }, (_, i) => ({ sha: `s${i}`, author: i === 5 ? null : i === 6 ? u("dependabot[bot]", "Bot") : u("Fulana"), parents: i === 7 ? [1, 2] : [1], commit: { message: "texto secreto", author: { date: "2026-12-19T10:00:00Z", email: "x@y" } } }));
const prs = [{ id: 1, number: 1, user: u("fulana"), created_at: "2026-12-18T10:00:00Z", merged_at: "2026-12-19T10:00:00Z", updated_at: "2026-12-19T10:00:00Z", title: "texto secreto" }, { id: 2, number: 2, user: u("beltrano"), created_at: "2026-11-01T10:00:00Z", merged_at: null, updated_at: "2026-12-18T10:00:00Z" }, { id: 3, number: 3, user: u("beltrano"), created_at: "2026-01-01T10:00:00Z", merged_at: null, updated_at: "2026-01-02T10:00:00Z" }];
globalThis.fetch = (async (alvo: string, op: RequestInit = {}) => {
  const url = String(alvo), q = new URL(url); chamadas.push({ url, corpo: String(op.body ?? "") });
  if (url.endsWith("/rpc/github_receber")) { let n = 0; for (const e of JSON.parse(String(op.body)).p) if (!banco.has(e.chave)) { banco.set(e.chave, e); n++; } return J(n); }
  if (quebra > 0) { quebra--; return J({}, 502); }
  if (q.pathname === "/app/installations") return J([{ id: 9, account: u("org-teste") }, { id: 10, account: u("estranha") }]);
  if (q.pathname.endsWith("/access_tokens")) return J({ token: "t" });
  if (q.pathname === "/installation/repositories") return J({ repositories: [{ full_name: "org-teste/site" }, { full_name: "org-teste/vazio" }, { full_name: "org-teste/quebrado" }] });
  if (q.pathname.includes("/vazio/")) return q.pathname.endsWith("/commits") ? J({ message: "Git Repository is empty." }, 409) : J([]);
  if (q.pathname.includes("/quebrado/")) return J({}, 404);
  const pg = Number(q.searchParams.get("page")), corta = (l: unknown[]) => J(l.slice((pg - 1) * 100, pg * 100));
  if (q.pathname.endsWith("/commits")) return corta(commits); if (q.pathname.endsWith("/pulls")) return corta(prs);
  if (q.pathname.endsWith("/1/reviews")) return J([{ id: 71, user: u("beltrano"), submitted_at: "2026-12-19T09:00:00Z", body: "texto secreto" }, { id: 72, user: u("fulana"), submitted_at: "2026-12-19T09:10:00Z" }]);
  if (q.pathname.endsWith("/reviews")) return J([]);
  if (q.pathname.endsWith("/issues")) return J([{ id: 5, user: u("fulana"), created_at: "2026-12-19T08:00:00Z" }, { id: 6, user: u("fulana"), created_at: "2026-12-19T08:00:00Z", pull_request: {} }]);
  return J({}, 404);
}) as typeof fetch;
const avisa = (tipo: string, d: unknown, assinatura?: string) => { const c = JSON.stringify(d); return m.servir(new Request("https://x/", { method: "POST", body: c, headers: { "x-github-event": tipo, "x-hub-signature-256": assinatura ?? "sha256=" + createHmac("sha256", "segredo-do-aviso").update(c).digest("hex") } })); };
const chama = (corpo: unknown, segredo = "segredo-do-banco") => m.servir(new Request("https://x/", { method: "POST", body: JSON.stringify(corpo), headers: { "x-soma-github": segredo } }));
const repo = { full_name: "Org-Teste/site", default_branch: "main" };

console.log("\nQuem chama");
ok("assinatura errada é recusada, sem gravar", (await avisa("push", { repository: repo }, "sha256=00")).status === 401 && !banco.size);
ok("assinatura ausente é recusada", (await avisa("push", { repository: repo }, "")).status === 401);
ok("sem o segredo configurado, ninguém entra", await (async () => { vars = { ...CHEIO, GITHUB_LEITURA_WEBHOOK: "", SOMA_GITHUB_SEGREDO: "" }; const a = (await avisa("ping", {}, "sha256=" + createHmac("sha256", "").update("{}").digest("hex"))).status, b = (await chama({}, "")).status; vars = { ...CHEIO }; return a === 401 && b === 403; })());
ok("segredo do banco errado é recusado", (await chama({}, "outro")).status === 403);
ok("conta de fora é recusada mesmo com assinatura certa", (await avisa("pull_request", { action: "opened", repository: { full_name: "estranha/site" }, pull_request: prs[0] })).status === 202 && !banco.size);
ok("só POST", (await m.servir(new Request("https://x/"))).status === 405); ok("ping responde", (await avisa("ping", {})).status === 200); ok("corpo que não é JSON vira 400", (await m.servir(new Request("https://x/", { method: "POST", body: "{", headers: { "x-soma-github": "segredo-do-banco" } }))).status === 400);

console.log("\nOs avisos");
const push = (ref: string) => ({ ref, repository: repo, commits: [{ id: "a1", message: "texto secreto", timestamp: "2026-12-20T09:00:00-03:00", author: { username: "Fulana", email: "x@y" } }, { id: "a2", message: "Merge pull request #3", timestamp: "2026-12-20T09:00:00-03:00", author: { username: "Fulana" } }, { id: "a3", message: "x", timestamp: "2030-01-01T00:00:00Z", author: { username: "Fulana" } }, { id: "a4", message: "x", timestamp: "2026-12-20T09:00:00-03:00", author: { name: "sem conta" } }] });
await avisa("push", push("refs/heads/teste")); ok("push fora do ramo principal não conta", !banco.size);
await avisa("push", push("refs/heads/main")); ok("push conta os commits, menos junção e sem conta", [...banco.keys()].join() === "c:a1,c:a3", [...banco.keys()]);
ok("a conta vai em minúsculas e a hora não passa de agora", banco.get("c:a1").conta === "fulana" && banco.get("c:a3").em === "2026-12-20T12:00:00.000Z", [...banco.values()]);
await avisa("pull_request", { action: "closed", repository: repo, sender: u("beltrano"), pull_request: prs[0] }); ok("mesclado conta para quem abriu", banco.get("pm:1")?.conta === "fulana");
await avisa("pull_request_review", { action: "submitted", repository: repo, pull_request: prs[0], review: { id: 71, user: u("beltrano"), submitted_at: "2026-12-19T09:00:00Z" } }); await avisa("pull_request_review", { action: "submitted", repository: repo, pull_request: prs[0], review: { id: 72, user: u("fulana"), submitted_at: "2026-12-19T09:00:00Z" } });
ok("revisão conta; a do próprio pull request, não", banco.get("rv:71")?.conta === "beltrano" && !banco.has("rv:72"));
await avisa("issues", { action: "closed", repository: repo, sender: u("beltrano"), issue: { id: 5, user: u("fulana"), closed_at: "2026-12-19T09:00:00Z" } }); ok("issue fechada conta para quem fechou", banco.get("if:5")?.conta === "beltrano");
const antes = banco.size; await avisa("push", push("refs/heads/main")); ok("o mesmo aviso duas vezes conta uma", banco.size === antes); ok("aviso que não interessa é aceito e ignorado", (await avisa("star", { repository: repo })).status === 200 && banco.size === antes);

console.log("\nA busca da noite");
banco.clear(); chamadas.length = 0; quebra = 1; const r = await (await chama({})).json();
ok("lê todas as páginas, sem robô, junção nem commit sem conta", [...banco.keys()].filter((k) => k.startsWith("c:")).length === 127, banco.size);
ok("para nos pull requests antigos e não conta o que veio antes do período", banco.has("pa:1") && !banco.has("pa:2") && !banco.has("pa:3"), [...banco.keys()].filter((k) => !k.startsWith("c:")));
ok("revisão e issue entram; o pull request não entra como issue", banco.has("rv:71") && banco.has("ia:5") && !banco.has("ia:6"));
ok("um repositório com erro não para os outros, e fica dito", r.status === "parcial" && r.faltam.join() === "org-teste/quebrado" && r.feitos.length === 2, r);
ok("instalação de fora não recebe pedido", !chamadas.some((c) => c.url.includes("/installations/10/")));
ok("o token pede só leitura", /"contents":"read"/.test(chamadas.find((c) => c.url.includes("access_tokens"))!.corpo) && !/write/.test(chamadas.find((c) => c.url.includes("access_tokens"))!.corpo));
ok("nenhum texto do GitHub vai ao banco", !chamadas.filter((c) => c.url.includes("github_receber")).some((c) => /secreto|x@y/.test(c.corpo)));
const de = banco.size; await chama({ dias: 9999, repo: "org-teste/site" }); ok("repetir não duplica, e o período vai até 400 dias", banco.size > de && chamadas.some((c) => c.url.includes("since=2025-11-15")), banco.size - de);
vars = { ...CHEIO, GITHUB_LEITURA_CHAVE: "" }; ok("sem a chave, diz que falta", (await (await chama({})).json()).status === "sem_credencial");
console.log(falhas ? `\n${falhas} falhas` : "\nTudo certo."); process.exit(falhas ? 1 : 0);
