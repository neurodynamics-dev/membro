/* ============================================================
   mcp.test.ts — o servidor MCP do SOMA, sem rede: o fetch é falso
   e anota cada chamada, para conferir que toda leitura vai com o
   token da pessoa (nunca com chave de serviço) e que o protocolo
   responde como os clientes esperam.
   Rode com Node 22+:  node --experimental-strip-types mcp.test.ts
   ============================================================ */
(globalThis as Record<string, unknown>).Deno = {
  env: { get: (k: string) => ({
    SUPABASE_URL: "https://proj.supabase.co", SUPABASE_ANON_KEY: "chave-anon",
  } as Record<string, string>)[k] },
  serve() { /* os testes chamam servir() direto */ },
};
const m = await import("./index.ts");

let falhas = 0;
const ok = (n: string, c: boolean, extra: unknown = "") => {
  console.log((c ? "  ok  " : " FAIL ") + n + (c ? "" : "  << " + JSON.stringify(extra)));
  if (!c) falhas++;
};

/* ---------------- o banco falso ---------------- */

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const jwt = (carga: Record<string, unknown>) => `${b64({ alg: "ES256" })}.${b64(carga)}.assinatura`;
const TOKEN = jwt({ sub: "u1", role: "authenticated", client_id: "cliente-muse" });

interface Chamada { url: string; metodo: string; auth: string | null; apikey: string | null; corpo: string | null; }
let chamadas: Chamada[] = [];
let cenario: { ativa?: boolean; usuarioOk?: boolean; semPessoas?: boolean } = {};

const MEMBROS = [
  { registro: 7, nome: "Ana Souza", cargo: "Pesquisadora", departamento: "P&D", status: "Ativo",
    grupos: ["P&D", "NRO_PROJECTS"], gestor_registro: 3, email_nro: "ana@neurodynamics.dev" },
  { registro: 3, nome: "Bruno Lima", cargo: "Coordenador", departamento: "P&D", status: "Ativo",
    grupos: ["P&D"], gestor_registro: null, email_nro: "bruno@neurodynamics.dev" },
  { registro: 9, nome: "Caio Reis", cargo: "Trainee", departamento: "Pessoal", status: "Ativo",
    grupos: ["NRO_PESSOAL"], gestor_registro: 3, email_nro: "caio@neurodynamics.dev" },
];

function responder(status: number, corpo: unknown) {
  return new Response(corpo === undefined ? "" : JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });
}

(globalThis as { fetch: typeof fetch }).fetch = (async (entrada: string | URL | Request, init: RequestInit = {}) => {
  const url = String(entrada);
  const h = new Headers(init.headers);
  chamadas.push({ url, metodo: init.method ?? "GET", auth: h.get("Authorization"), apikey: h.get("apikey"), corpo: (init.body as string) ?? null });
  const u = new URL(url);
  const p = u.pathname;
  if (p === "/auth/v1/user") {
    return cenario.usuarioOk === false ? responder(401, { msg: "expirado" }) : responder(200, { id: "u1", email: "ana@neurodynamics.dev" });
  }
  if (p === "/rest/v1/rpc/conta_ativa") return responder(200, cenario.ativa ?? true);
  if (p === "/rest/v1/rpc/portal_registro_atual") return responder(200, 7);
  if (p === "/rest/v1/rpc/papeis_atuais") return responder(200, ["lideranca", "leitura"]);
  if (p === "/rest/v1/rpc/agenda_itens") {
    return responder(200, [
      { titulo: "Reunião geral", origem: "evento", data_inicio: "2026-12-17", hora_inicio: "14:00:00", hora_fim: "15:00:00",
        sou_dono: false, sou_convidado: true, minha_resposta: "vou", meet_url: "https://meet.google.com/x" },
      { titulo: "Feriado", origem: "marco", data_inicio: "2026-12-16", dia_inteiro: true, sou_dono: false, sou_convidado: false },
      { titulo: "Recusado", origem: "evento", data_inicio: "2026-12-18", sou_convidado: true, minha_resposta: "nao" },
    ]);
  }
  if (p === "/rest/v1/rpc/labbio_placar") {
    return responder(200, { mes: "2026-12-01", ranking: [{ registro: 3, dias: 10 }], sequencias: [{ registro: 7, atual: 4 }], eu: { posicao: 2 } });
  }
  if (p === "/rest/v1/atividades") {
    const sel = u.searchParams.get("select") ?? "";
    if (cenario.semPessoas && sel.includes("pessoas")) return responder(400, { code: "42703", message: "column atividades.pessoas does not exist" });
    if (u.searchParams.get("codigo") === "eq.ORT-14") {
      return responder(200, [{ id: "a1", codigo: "ORT-14", titulo: "Revisar protocolo", status: "fazendo", prioridade: "alta",
        prazo: "2026-12-10", responsavel: 7, grupo_id: 1, sinalizada: false, descricao: "Detalhes", pessoas: [9] }]);
    }
    if (u.searchParams.get("codigo")) return responder(200, []);
    return responder(200, [
      { codigo: "ORT-2", titulo: "Sem prazo", status: "a_fazer", prioridade: "media", prazo: null, responsavel: 7, grupo_id: 1, sinalizada: false },
      { codigo: "ORT-1", titulo: "Com prazo", status: "fazendo", prioridade: "alta", prazo: "2026-12-20", responsavel: 9, grupo_id: 1, sinalizada: true },
    ]);
  }
  if (p === "/rest/v1/atividade_comentarios") return responder(200, [{ registro: 3, corpo: "Olhei.", criado_em: "2026-12-15T10:00:00Z" }]);
  if (p === "/rest/v1/grupos") return responder(200, [{ id: 1, nome: "Operações" }]);
  if (p === "/rest/v1/presencas") {
    return responder(200, [{ registro: 7, registrado_em: "2026-12-16T12:00:00Z" }, { registro: 7, registrado_em: "2026-12-16T11:00:00Z" }]);
  }
  if (p === "/rest/v1/status_membro") return responder(200, [{ registro: 7, tipo: "foco", local: "Bancada 2" }, { registro: 9, tipo: "remoto", local: "Casa" }]);
  if (p === "/rest/v1/membros") {
    const reg = u.searchParams.get("registro");
    const lista = reg ? MEMBROS.filter((x) => reg.slice(4, -1).split(",").map(Number).includes(x.registro)) : MEMBROS;
    return responder(200, lista);
  }
  return responder(404, { message: "rota falsa desconhecida: " + p });
}) as typeof fetch;

const URL_MCP = "https://proj.supabase.co/functions/v1/mcp";
async function rpcMcp(corpo: unknown, token: string | null = TOKEN) {
  const r = await m.servir(new Request(URL_MCP, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(corpo),
  }));
  const texto = await r.text();
  return { r, corpo: texto ? JSON.parse(texto) : null };
}
const chamar = async (name: string, args: Record<string, unknown> = {}) => {
  const { corpo } = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  return corpo.result as { content: { text: string }[]; structuredContent: Record<string, any>; isError: boolean };
};

/* ---------------- descoberta e login ---------------- */

{
  const r = await m.servir(new Request(URL_MCP + "/.well-known/oauth-protected-resource"));
  const md = await r.json();
  ok("metadados do recurso sem login", r.status === 200);
  ok("recurso é o endereço da função", md.resource === URL_MCP, md);
  ok("servidor de autorização é o Supabase Auth", md.authorization_servers?.[0] === "https://proj.supabase.co/auth/v1", md);
}
{
  chamadas = [];
  const { r } = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, null);
  const www = r.headers.get("WWW-Authenticate") ?? "";
  ok("sem token: 401", r.status === 401);
  ok("401 aponta os metadados", www.includes(`resource_metadata="${URL_MCP}/.well-known/oauth-protected-resource"`), www);
  ok("sem token: nada vai ao banco", chamadas.length === 0, chamadas);
}
{
  const { r } = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "ping" }, "nao-e-jwt");
  ok("token que não é JWT: 401", r.status === 401);
  const { r: r2 } = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "ping" }, jwt({ role: "anon" }));
  ok("chave anônima: 401", r2.status === 401);
  cenario = { usuarioOk: false };
  const { r: r3 } = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "ping" });
  ok("token revogado (o Auth recusa): 401", r3.status === 401);
  cenario = { ativa: false };
  const { r: r4, corpo } = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  ok("conta bloqueada: 403", r4.status === 403, corpo);
  cenario = {};
}
{
  const r = await m.servir(new Request(URL_MCP, { method: "GET" }));
  ok("GET no endpoint: 405 (sem stream)", r.status === 405);
  const o = await m.servir(new Request(URL_MCP, { method: "OPTIONS" }));
  ok("OPTIONS: CORS", o.status === 204 && (o.headers.get("Access-Control-Allow-Headers") ?? "").includes("mcp-protocol-version"));
}

/* ---------------- o protocolo ---------------- */

{
  const { r, corpo } = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "muse", version: "1" } } });
  ok("initialize ecoa a versão que o cliente pediu", corpo.result.protocolVersion === "2025-06-18", corpo);
  ok("initialize anuncia ferramentas", !!corpo.result.capabilities.tools);
  ok("cabeçalho MCP-Protocol-Version", r.headers.get("MCP-Protocol-Version") === "2025-06-18");
  const { corpo: c2 } = await rpcMcp({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999-01-01" } });
  ok("versão desconhecida: oferece a mais nova", c2.result.protocolVersion === m.PROTOCOLOS[0]);
}
{
  const { r } = await rpcMcp({ jsonrpc: "2.0", method: "notifications/initialized" });
  ok("notificação: 202 sem corpo", r.status === 202);
  const { corpo } = await rpcMcp([{ jsonrpc: "2.0", id: 1, method: "ping" }, { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "nao/existe" }]);
  ok("lote: responde só os pedidos com id", Array.isArray(corpo) && corpo.length === 2, corpo);
  ok("método desconhecido: -32601", corpo[1].error?.code === -32601, corpo);
  const { corpo: inval } = await rpcMcp({ id: 1, method: "ping" });
  ok("sem jsonrpc 2.0: -32600", inval.error?.code === -32600, inval);
}
{
  const { corpo } = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  const nomes = corpo.result.tools.map((t: { name: string }) => t.name);
  ok("lista as 8 ferramentas", nomes.length === 8, nomes);
  ok("todas só leitura", corpo.result.tools.every((t: { annotations: { readOnlyHint: boolean } }) => t.annotations.readOnlyHint));
  ok("todas com schema de objeto", corpo.result.tools.every((t: { inputSchema: { type: string } }) => t.inputSchema.type === "object"));
  const { corpo: c2 } = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "apagar_tudo" } });
  ok("ferramenta desconhecida: -32602", c2.error?.code === -32602);
}

/* ---------------- as ferramentas ---------------- */

{
  chamadas = [];
  const r = await chamar("quem_sou_eu");
  ok("quem_sou_eu: nome e registro", r.structuredContent.nome === "Ana Souza" && r.structuredContent.registro === 7, r);
  ok("quem_sou_eu: gestor pelo nome", r.structuredContent.gestor === "Bruno Lima", r.structuredContent);
  ok("quem_sou_eu: papéis", r.structuredContent.papeis.includes("lideranca"));
  const banco = chamadas.filter((c) => c.url.includes("/rest/v1/"));
  ok("toda leitura vai com o token da pessoa", banco.length > 0 && banco.every((c) => c.auth === `Bearer ${TOKEN}`), banco);
  ok("e com a chave anônima como apikey", banco.every((c) => c.apikey === "chave-anon"));
}
{
  chamadas = [];
  const r = await chamar("minhas_tarefas");
  const q = new URL(chamadas.find((c) => c.url.includes("/rest/v1/atividades"))!.url).searchParams;
  ok("minhas_tarefas: responsável ou incluída", q.get("or") === "(responsavel.eq.7,pessoas.cs.{7})", q.get("or"));
  ok("minhas_tarefas: sem concluídas nem backlog", q.getAll("status").join() === "neq.concluida,neq.backlog", q.getAll("status"));
  ok("minhas_tarefas: com prazo antes das sem prazo", r.structuredContent.tarefas[0].codigo === "ORT-1", r.structuredContent);
  ok("minhas_tarefas: nome do quadro", r.structuredContent.tarefas[0].quadro === "Operações");
  ok("minhas_tarefas: link do cartão", r.structuredContent.tarefas[0].link.endsWith("#/atividades/card/ORT-1"));
  cenario = { semPessoas: true };
  const r2 = await chamar("minhas_tarefas");
  ok("sem a coluna pessoas (antes da 2.17.0): cai para só responsável", !r2.isError && r2.structuredContent.total === 2, r2);
  cenario = {};
}
{
  chamadas = [];
  await chamar("buscar_tarefas", { texto: "proto,(x).*", responsavel: 7, prazo_ate: "2026-12-31" });
  const q = new URL(chamadas.find((c) => c.url.includes("/rest/v1/atividades"))!.url).searchParams;
  ok("buscar_tarefas: texto sem a sintaxe do filtro", q.get("or") === "(titulo.ilike.*proto x*,codigo.ilike.*proto x*)", q.get("or"));
  ok("buscar_tarefas: responsável e prazo", q.get("responsavel") === "eq.7" && q.get("prazo") === "lte.2026-12-31");
  const ruim = await chamar("buscar_tarefas", { prazo_ate: "amanhã" });
  ok("buscar_tarefas: data ruim vira erro da ferramenta", ruim.isError && ruim.content[0].text.includes("AAAA-MM-DD"), ruim);
  const st = await chamar("buscar_tarefas", { status: "x" });
  ok("buscar_tarefas: status inválido", st.isError);
}
{
  const r = await chamar("tarefa", { codigo: "ort-14" });
  ok("tarefa: acha pelo código em minúsculas", r.structuredContent.codigo === "ORT-14", r);
  ok("tarefa: atrasada", r.structuredContent.atrasada === true);
  ok("tarefa: incluídos pelo nome", r.structuredContent.incluidos?.[0] === "Caio Reis", r.structuredContent);
  ok("tarefa: comentários com autor", r.structuredContent.comentarios?.[0]?.autor === "Bruno Lima", r.structuredContent.comentarios);
  const nao = await chamar("tarefa", { codigo: "XYZ-1" });
  ok("tarefa: não achada", nao.isError && nao.content[0].text.includes("XYZ-1"));
  const inj = await chamar("tarefa", { codigo: "ORT-1&select=*" });
  ok("tarefa: código fora do formato", inj.isError);
}
{
  chamadas = [];
  const r = await chamar("agenda", { de: "2026-12-16", ate: "2026-12-20" });
  const corpo = JSON.parse(chamadas.find((c) => c.url.endsWith("/rpc/agenda_itens"))!.corpo!);
  ok("agenda: janela pedida", corpo.p_de === "2026-12-16" && corpo.p_ate === "2026-12-20", corpo);
  ok("agenda: em ordem de data", r.structuredContent.itens[0].titulo === "Feriado", r.structuredContent.itens);
  ok("agenda: hora curta", r.structuredContent.itens[1].hora_inicio === "14:00");
  const meus = await chamar("agenda", { de: "2026-12-16", so_meus: true });
  ok("agenda: só os meus, sem os recusados", meus.structuredContent.itens.map((i: { titulo: string }) => i.titulo).join() === "Reunião geral",
     meus.structuredContent.itens);
  const longe = await chamar("agenda", { de: "2026-01-01", ate: "2026-12-31" });
  ok("agenda: no máximo 62 dias", longe.isError);
  const pad = await chamar("agenda");
  ok("agenda: padrão de hoje a 7 dias", pad.structuredContent.ate === m.somarDias(pad.structuredContent.de, 7), pad.structuredContent);
}
{
  const r = await chamar("quem_esta_no_lab");
  ok("lab: uma pessoa, sem repetir check-in", r.structuredContent.no_labbio === 1, r.structuredContent);
  ok("lab: com nome e status", r.structuredContent.pessoas[0].nome === "Ana Souza" && r.structuredContent.pessoas[0].local === "Bancada 2");
  ok("lab: status de quem não está", r.structuredContent.status_do_dia[0]?.nome === "Caio Reis", r.structuredContent.status_do_dia);
}
{
  const r = await chamar("placar_labbio");
  ok("placar: nomes no ranking", r.structuredContent.ranking[0].nome === "Bruno Lima", r.structuredContent);
}
{
  chamadas = [];
  const r = await chamar("colegas", { busca: "P&D" });
  const q = new URL(chamadas.find((c) => c.url.includes("/rest/v1/membros?select="))!.url).searchParams;
  ok("colegas: só ativos por padrão", q.get("status") === 'in.("Ativo","Em pausa / avaliação")', q.get("status"));
  ok("colegas: nunca pede e-mail pessoal nem telefone", !/email_pessoal|telefone/.test(q.get("select") ?? ""), q.get("select"));
  ok("colegas: e-mail institucional", r.structuredContent.colegas.some((c: { email_nro: string }) => c.email_nro === "ana@neurodynamics.dev"));
  ok("colegas: gestor pelo nome", r.structuredContent.colegas.find((c: { registro: number }) => c.registro === 7).gestor === "Bruno Lima");
  const g = await chamar("colegas", { grupo: "pessoal" });
  ok("colegas: filtro por grupo", g.structuredContent.colegas.map((c: { nome: string }) => c.nome).join() === "Caio Reis", g.structuredContent);
}

/* ---------------- utilidades ---------------- */

ok("hojeSP no fuso de São Paulo", m.hojeSP(new Date("2026-12-17T01:30:00Z")) === "2026-12-16");
ok("somarDias vira o mês", m.somarDias("2026-12-30", 3) === "2027-01-02");
ok("textoBusca vazio vira null", m.textoBusca(" ,(). ") === null);
ok("payloadJwt lê o client_id", m.payloadJwt(TOKEN)?.client_id === "cliente-muse");

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
if (falhas) (globalThis as { process?: { exit(c: number): void } }).process?.exit(1);
