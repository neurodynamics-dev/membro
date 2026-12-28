/* ============================================================
   mcp.test.ts — o servidor MCP do SOMA, sem rede: o fetch é falso
   e anota cada chamada, para conferir que toda leitura e escrita vai
   com o token da pessoa (nunca com chave de serviço), que cada
   escrita chama a função do portal com os campos certos, que o
   e-mail e a arte respeitam quem pode, e que o protocolo responde
   como os clientes esperam. O motor da arte (resvg) é falso aqui.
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
let cenario: {
  ativa?: boolean; usuarioOk?: boolean; semPessoas?: boolean; semAusencia?: boolean; storageFalha?: boolean;
  rpc?: Record<string, unknown>;
  status?: string;
} = {};
/** O que as funções de escrita do banco respondem, quando o cenário não diz outra coisa. */
const RPC_PADRAO: Record<string, unknown> = {
  atividade_criar: { status: "ok", id: "a9", codigo: "ORT-15" },
  agenda_evento_salvar: { status: "ok", id: "11111111-2222-3333-4444-555555555555", numero: 42, convidados: 3, ocorrencias: 1 },
  agenda_evento: { status: "ok", evento: { id: "11111111-2222-3333-4444-555555555555", titulo: "Reunião geral de dezembro",
    data: "2026-12-18", hora_inicio: "14:00:00", hora_fim: "15:30:00", local: null, espaco: { nome: "LABBIO" } },
    participantes: [{ registro: 7, nome: "Ana Souza", resposta: "vou" }], pode_editar: true },
  email_aviso_pode: false,
  email_aviso_enviar: { status: "ok", id: "e1", destinatarios: 12 },
  studio_pode_acessar: false,
  notificacoes_marcar_lidas: 3,
};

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
  if (p === "/rest/v1/rpc/portal_registro_atual") return responder(200, cenario.rpc && "portal_registro_atual" in cenario.rpc ? cenario.rpc.portal_registro_atual : 7);
  if (u.hostname === "fotos.exemplo") return new Response(new Uint8Array(p.endsWith(".webp") ? [82, 73, 70, 70] : [0xFF, 0xD8, 1, 2]));
  if (p === "/marca/skill/marca.md") return new Response("# Marca");
  if (p === "/rest/v1/rpc/papeis_atuais") return responder(200, ["lideranca", "leitura"]);
  if (p === "/rest/v1/rpc/agenda_itens") {
    return responder(200, [
      { titulo: "Reunião geral", origem: "evento", ref: "11111111-2222-3333-4444-555555555555", data_inicio: "2026-12-17", hora_inicio: "14:00:00", hora_fim: "15:00:00",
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
  if (p === "/rest/v1/atividade_comentarios") return responder(200, [{ id: "c9", registro: 3, corpo: "Olhei.", criado_em: "2026-12-15T10:00:00Z" }]);
  if (p === "/rest/v1/grupos") return responder(200, [{ id: 1, nome: "Operações" }, { id: 4, nome: "NRO_PESSOAL" }, { id: 5, nome: "NRO_PROJECTS" }]);
  if (p === "/rest/v1/grupos_visiveis") {
    return responder(200, [{ id: 1, nome: "Operações", prefixo: "ORT", meu_nivel: "membro" }, { id: 2, nome: "Pessoal", prefixo: "PES", meu_nivel: null }]);
  }
  if (p === "/rest/v1/atividade_checklists") {
    return responder(200, [{ id: "k1", titulo: "Passos", itens: [{ id: "i2", texto: "B", feito: false, ordem: 2 }, { id: "i1", texto: "A", feito: true, ordem: 1 }] }]);
  }
  if (p === "/rest/v1/agenda_ausencias") return responder(200, cenario.semAusencia ? [] : [{ id: "x" }]);
  if (p === "/rest/v1/notificacoes") {
    return responder(200, [{ id: 5, tipo: "mencao", titulo: "Você foi mencionado", corpo: null, href: "#/atividades/card/ORT-14", lida: false }]);
  }
  if (p.startsWith("/storage/v1/object/conector-artes/")) {
    return cenario.storageFalha ? responder(403, { message: "new row violates row-level security policy" }) : responder(200, { Key: p });
  }
  if (p === "/rest/v1/presencas") {
    return responder(200, [{ registro: 7, registrado_em: "2026-12-16T12:00:00Z" }, { registro: 7, registrado_em: "2026-12-16T11:00:00Z" }]);
  }
  if (p === "/rest/v1/status_membro") return responder(200, [{ registro: 7, tipo: "foco", local: "Bancada 2" }, { registro: 9, tipo: "remoto", local: "Casa" }]);
  if (p === "/rest/v1/membros" && cenario.status) return responder(200, [{ ...MEMBROS[0], status: cenario.status }]);
  if (p === "/rest/v1/membros") {
    const reg = u.searchParams.get("registro");
    const lista = reg ? MEMBROS.filter((x) => reg.slice(4, -1).split(",").map(Number).includes(x.registro)) : MEMBROS;
    return responder(200, lista);
  }
  if (p.startsWith("/rest/v1/rpc/")) {
    const nome = p.slice("/rest/v1/rpc/".length);
    const r = cenario.rpc && nome in cenario.rpc ? cenario.rpc[nome] : RPC_PADRAO[nome];
    if (r instanceof Response) return r;
    return responder(200, r !== undefined ? r : { status: "ok", id: "novo-id" });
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
  return corpo.result as { content: { type: string; text: string; data?: string; mimeType?: string }[]; structuredContent: Record<string, any>; isError: boolean };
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
  type T = { name: string; annotations: Record<string, boolean> };
  const por = (n: string) => corpo.result.tools.find((t: T) => t.name === n) as T;
  ok("lista as 32 ferramentas", nomes.length === 32 && new Set(nomes).size === 32, nomes);
  ok("leituras marcadas só leitura", ["quem_sou_eu", "colegas", "agenda", "evento", "quadros", "notificacoes"]
    .every((n) => por(n).annotations.readOnlyHint === true));
  ok("escritas não são só leitura", ["criar_tarefa", "editar_tarefa", "criar_evento", "enviar_email", "gerar_arte"]
    .every((n) => por(n).annotations.readOnlyHint === false));
  ok("apagar e cancelar são destrutivas", ["excluir_comentario", "cancelar_evento", "remover_marco", "remover_ausencia"]
    .every((n) => por(n).annotations.destructiveHint === true));
  ok("e-mail, convite e arte saem para fora", ["enviar_email", "criar_evento", "gerar_arte"]
    .every((n) => por(n).annotations.openWorldHint === true));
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
  ok("tarefa: comentários com id", r.structuredContent.comentarios?.[0]?.id === "c9");
  ok("tarefa: checklist em ordem, com ids", r.structuredContent.checklists?.[0]?.itens.map((i: { id: string }) => i.id).join() === "i1,i2",
     r.structuredContent.checklists);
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
  ok("agenda: evento_id para as escritas", r.structuredContent.itens[1].evento_id === "11111111-2222-3333-4444-555555555555", r.structuredContent.itens[1]);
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

/* ---------------- novas leituras ---------------- */

{
  const r = await chamar("quem_sou_eu");
  ok("quem_sou_eu: sem e-mail nem arte por padrão", r.structuredContent.pode_enviar_email === false && r.structuredContent.pode_gerar_arte === false);
  const q = await chamar("quadros");
  ok("quadros: sigla e se participo", q.structuredContent.quadros[0].sigla === "ORT" && q.structuredContent.quadros[1].participo === false);
  const ev = await chamar("evento", { evento_id: "11111111-2222-3333-4444-555555555555" });
  ok("evento: detalhe e link", ev.structuredContent.evento.titulo === "Reunião geral de dezembro" && ev.structuredContent.link.includes("#/agenda/evento/"),
     ev.structuredContent);
  ok("evento: id fora do formato", (await chamar("evento", { evento_id: "1;drop" })).isError);
  chamadas = [];
  const n = await chamar("notificacoes");
  const q2 = new URL(chamadas.find((c) => c.url.includes("/rest/v1/notificacoes"))!.url).searchParams;
  ok("notificacoes: só as da própria pessoa", q2.get("registro") === "eq.7" && q2.get("lida") === "eq.false", q2.toString());
  ok("notificacoes: link do portal", n.structuredContent.notificacoes[0].link === "https://membro.neurodynamics.dev/#/atividades/card/ORT-14");
}

/* ---------------- escrita ---------------- */

const corpoRpc = (nome: string) => {
  const c = chamadas.filter((x) => x.url.endsWith(`/rpc/${nome}`)).pop();
  return c ? JSON.parse(c.corpo!) : null;
};
{
  chamadas = [];
  const r = await chamar("criar_tarefa", { quadro: "ort", titulo: "Comprar reagentes", prazo: "2026-12-20", pessoas: [9] });
  const p = corpoRpc("atividade_criar")?.p;
  ok("criar_tarefa: quadro pela sigla", p?.grupo_id === 1, p);
  ok("criar_tarefa: responsável é quem pediu", p?.responsavel === 7, p);
  ok("criar_tarefa: devolve código e link", r.structuredContent.codigo === "ORT-15" && r.structuredContent.link.endsWith("/ORT-15"), r);
  const escrita = chamadas.filter((c) => c.metodo === "POST" && c.url.includes("/rest/v1/"));
  ok("toda escrita vai com o token da pessoa", escrita.length > 0 && escrita.every((c) => c.auth === `Bearer ${TOKEN}` && c.apikey === "chave-anon"), escrita);
  chamadas = [];
  await chamar("criar_tarefa", { quadro: "Operações", titulo: "Para o Caio", responsavel: 9 });
  ok("criar_tarefa: atribui a outra pessoa", corpoRpc("atividade_criar")?.p.responsavel === 9);
  const amb = await chamar("criar_tarefa", { quadro: "xyz", titulo: "x" });
  ok("criar_tarefa: quadro desconhecido", amb.isError && amb.content[0].text.includes("quadros"), amb);
  cenario = { rpc: { atividade_criar: { status: "sem_permissao" } } };
  const neg = await chamar("criar_tarefa", { quadro: "ORT", titulo: "x" });
  ok("criar_tarefa: o banco nega e a mensagem diz por quê", neg.isError && neg.content[0].text.includes("permissão"), neg);
  cenario = {};
}
{
  chamadas = [];
  const r = await chamar("editar_tarefa", { codigo: "ORT-14", status: "concluida", prazo: null });
  const p = corpoRpc("atividade_editar")?.p;
  ok("editar_tarefa: pelo id do cartão", p?.id === "a1", p);
  ok("editar_tarefa: só o que veio (null limpa)", p && "prazo" in p && p.prazo === null && p.status === "concluida" && !("titulo" in p), p);
  ok("editar_tarefa: diz o que mudou", r.structuredContent.mudou?.join() === "status,prazo", r.structuredContent);
  ok("editar_tarefa: nada a mudar", (await chamar("editar_tarefa", { codigo: "ORT-14" })).isError);
  ok("editar_tarefa: status inválido", (await chamar("editar_tarefa", { codigo: "ORT-14", status: "feito" })).isError);
  ok("editar_tarefa: tarefa que não vejo", (await chamar("editar_tarefa", { codigo: "XYZ-1", status: "fazendo" })).isError);
  chamadas = [];
  await chamar("comentar_tarefa", { codigo: "ORT-14", texto: "Feito!", mencionados: [3] });
  const c = corpoRpc("atividade_comentar")?.p;
  ok("comentar_tarefa: no cartão, com menção", c?.atividade_id === "a1" && c.corpo === "Feito!" && c.mencionados[0] === 3, c);
  chamadas = [];
  await chamar("checklist_tarefa", { acao: "item_marcar", item_id: "8c3d8f3e-1b2a-4c5d-9e8f-0a1b2c3d4e5f", feito: true });
  const k = corpoRpc("atividade_checklist")?.p;
  ok("checklist_tarefa: marca o item", k?.acao === "item_marcar" && k.feito === true && k.item_id, k);
  ok("checklist_tarefa: criar lista pede o código", (await chamar("checklist_tarefa", { acao: "lista_criar", titulo: "x" })).isError);
}
{
  cenario = { rpc: { atividade_criar: new Response(JSON.stringify({ code: "P0001",
    message: "limite_conector: no máximo 30 cartões por hora pelo conector. Use o portal para mais." }), { status: 400 }) } };
  const r = await chamar("criar_tarefa", { quadro: "ORT", titulo: "a 31ª" });
  ok("limite do conector chega à pessoa", r.isError && r.content[0].text.startsWith("Limite do conector: no máximo 30 cartões"), r);
  cenario = {};
}
{
  chamadas = [];
  const r = await chamar("criar_evento", {
    titulo: "Reunião de P&D", data: "2026-12-18", hora_inicio: "14:00", hora_fim: "15:30", obrigatorios: [3, 9],
    grupos: ["nro_pessoal"], externos: [{ email: "Parceira@Exemplo.com", nome: "Parceira" }],
  });
  const p = corpoRpc("agenda_evento_salvar")?.p;
  ok("criar_evento: grupos pelo nome viram ids", p?.grupos?.join() === "4", p);
  ok("criar_evento: convidados e externos", p?.obrigatorios?.join() === "3,9" && p.externos[0].email === "parceira@exemplo.com", p);
  ok("criar_evento: devolve id e link", r.structuredContent.evento_id === "11111111-2222-3333-4444-555555555555" && r.structuredContent.link, r);
  ok("criar_evento: hora ruim", (await chamar("criar_evento", { titulo: "x", data: "2026-12-18", hora_inicio: "25:00" })).isError);
  ok("criar_evento: e-mail externo ruim", (await chamar("criar_evento", { titulo: "x", data: "2026-12-18", externos: [{ email: "sem-arroba" }] })).isError);
  ok("criar_evento: grupo ambíguo", (await chamar("criar_evento", { titulo: "x", data: "2026-12-18", grupos: ["NRO"] })).isError);
  chamadas = [];
  await chamar("editar_evento", { evento_id: "11111111-2222-3333-4444-555555555555", local: "Sala 2", aplicar: "seguintes" });
  const e = corpoRpc("agenda_evento_salvar")?.p;
  ok("editar_evento: só o local e o alcance", e?.id && e.local === "Sala 2" && e.aplicar === "seguintes" && !("obrigatorios" in e), e);
  chamadas = [];
  await chamar("cancelar_evento", { evento_id: "11111111-2222-3333-4444-555555555555" });
  ok("cancelar_evento: avisa por padrão", corpoRpc("agenda_evento_excluir")?.p.notificar === true);
  chamadas = [];
  await chamar("responder_convite", { evento_id: "11111111-2222-3333-4444-555555555555", resposta: "talvez" });
  const rc = corpoRpc("agenda_responder");
  ok("responder_convite: p_id e p_resposta", rc?.p_id && rc.p_resposta === "talvez", rc);
  cenario = { rpc: { agenda_responder: { status: "nao_convidado" } } };
  const nc = await chamar("responder_convite", { evento_id: "11111111-2222-3333-4444-555555555555", resposta: "vou" });
  ok("responder_convite: não convidado", nc.isError && nc.content[0].text.includes("convidados"), nc);
  cenario = {};
}
{
  chamadas = [];
  await chamar("salvar_ausencia", { tipo: "remoto", data: "2026-12-19", hora_inicio: "13:00", hora_fim: "18:00" });
  const p = corpoRpc("agenda_ausencia_salvar")?.p;
  ok("salvar_ausencia: horário de São Paulo", p?.inicio === "2026-12-19T13:00:00-03:00" && p.fim === "2026-12-19T18:00:00-03:00" && p.dia_inteiro === false, p);
  ok("salvar_ausencia: não manda registro de outra pessoa", p && !("registro" in p), p);
  chamadas = [];
  await chamar("remover_ausencia", { ausencia_id: "8c3d8f3e-1b2a-4c5d-9e8f-0a1b2c3d4e5f" });
  const d = chamadas.find((c) => c.metodo === "DELETE")!;
  ok("remover_ausencia: DELETE pelo id, com o token", d.url.includes("agenda_ausencias?id=eq.8c3d8f3e") && d.auth === `Bearer ${TOKEN}`, d);
  cenario = { semAusencia: true };
  ok("remover_ausencia: nada apagado vira erro", (await chamar("remover_ausencia", { ausencia_id: "8c3d8f3e-1b2a-4c5d-9e8f-0a1b2c3d4e5f" })).isError);
  cenario = {};
  chamadas = [];
  await chamar("salvar_marco", { titulo: "Entrega do relatório", data_inicio: "2026-12-22" });
  ok("salvar_marco: pessoal por padrão", corpoRpc("agenda_marco_salvar")?.p.pessoal === true);
}
{
  chamadas = [];
  await chamar("definir_status_do_dia", { tipo: "find_me_at", local: "Diretoria" });
  const up = chamadas.find((c) => c.url.includes("/rest/v1/status_membro") && c.metodo === "POST")!;
  const b = JSON.parse(up.corpo!);
  ok("status do dia: o próprio registro", b.registro === 7 && b.local === "Diretoria" && up.url.includes("on_conflict=registro"), b);
  chamadas = [];
  await chamar("limpar_status_do_dia");
  ok("limpar status: só o próprio", chamadas.some((c) => c.metodo === "DELETE" && c.url.endsWith("status_membro?registro=eq.7")));
  chamadas = [];
  const r = await chamar("marcar_notificacoes_lidas", {});
  ok("notificações: todas (p_ids nulo)", corpoRpc("notificacoes_marcar_lidas")?.p_ids === null && r.structuredContent.marcadas === 3);
}

/* ---------------- e-mail: só Liderança ---------------- */

{
  chamadas = [];
  const neg = await chamar("enviar_email", { assunto: "Oi", chamada: "Oi", corpo: "Texto", todos: true });
  ok("enviar_email: quem não pode é barrado", neg.isError && neg.content[0].text.includes("Liderança"), neg);
  ok("enviar_email: e nada vai para a fila", !chamadas.some((c) => c.url.endsWith("/rpc/email_aviso_enviar")));
  cenario = { rpc: { email_aviso_pode: true } };
  chamadas = [];
  const r = await chamar("enviar_email", {
    assunto: "Recesso de fim de ano", chamada: "O LABBIO fecha de 24/12 a 4/1",
    corpo: "Olá, {{primeiro_nome}}.\n\nO laboratório fecha no recesso.", grupos: ["NRO_PESSOAL"], registros: [3],
    botao_texto: "Ver agenda", botao_link: "https://membro.neurodynamics.dev/#/agenda",
  });
  const p = corpoRpc("email_aviso_enviar")?.p;
  ok("enviar_email: vai para a fila", !r.isError && r.structuredContent.destinatarios === 12, r);
  ok("enviar_email: assinado pela Leadership por padrão", p?.remetente === "leadership" && p.remetente_nome === "Leadership | NeuroDynamics", p);
  ok("enviar_email: grupos pelo nome viram ids", p?.grupos?.join() === "4" && p.registros.join() === "3", p);
  ok("enviar_email: HTML no modelo da marca", p?.html.includes("O LABBIO fecha de 24/12 a 4/1") && p.html.includes("#00352F") &&
     p.html.includes("logo-imagotipo-cortex-light.png") && p.html.includes("{{primeiro_nome}}"), p?.html?.slice(0, 200));
  ok("enviar_email: texto puro junto", p?.texto.includes("Ver agenda: https://membro.neurodynamics.dev/#/agenda"));
  ok("enviar_email: sem destino", (await chamar("enviar_email", { assunto: "a", chamada: "b", corpo: "c" })).isError);
  ok("enviar_email: link do botão só https", (await chamar("enviar_email", { assunto: "a", chamada: "b", corpo: "c", todos: true,
    botao_texto: "x", botao_link: "javascript:alert(1)" })).isError);
  const html = m.emailHTML({ remetente: "ri", assunto: "<x>", chamada: "<script>", corpo: "a & b" });
  ok("emailHTML: escapa o texto", !html.includes("<script>") && html.includes("&lt;script&gt;") && html.includes("a &amp; b"));
  ok("emailHTML: tema da área", html.includes("#E0E6FC") && html.includes("Relações Institucionais e Parcerias"));
  cenario = {};
}

/* ---------------- arte: só quem entra no Studio ---------------- */

{
  const svgs: string[] = [];
  m.definirMotorArte({
    medir: (t: string, _f: string, _p: number, _e: string, tam: number) => t.length * tam * .5,
    png: (svg: string) => { svgs.push(svg); return new Uint8Array([137, 80, 78, 71, 1, 2, 3]); },
    logos: { nro: "TlJP", labbio: "TEFC" },
  });
  chamadas = [];
  const neg = await chamar("gerar_arte", { titulo: "Oi" });
  ok("gerar_arte: sem Studio é barrado", neg.isError && neg.content[0].text.includes("Studio"), neg);
  ok("gerar_arte: e nada é guardado", !chamadas.some((c) => c.url.includes("/storage/")) && svgs.length === 0);
  cenario = { rpc: { studio_pode_acessar: true } };
  chamadas = [];
  const r = await chamar("gerar_arte", {
    olho: "Comunicado", titulo: "Inventário do LABBIO", cor: "retina", labbio: true,
    linhas: [{ rotulo: "Quando", valor: "3 e 4 de dezembro" }, { rotulo: "Itens fora do lab", valor: "Devolva ao laboratório" }],
    nota: "Nenhum bem pode sair sem autorização.",
  });
  ok("gerar_arte: devolve a imagem PNG", r.content[1]?.type === "image" && r.content[1].mimeType === "image/png" && r.content[1].data === "iVBORwECAw==", r.content);
  const up = chamadas.find((c) => c.url.includes("/storage/v1/object/conector-artes/"))!;
  ok("gerar_arte: guarda na pasta da pessoa, com o token dela", /conector-artes\/u1\/[0-9a-f-]{36}\.png$/.test(up?.url ?? "") && up.auth === `Bearer ${TOKEN}`, up);
  ok("gerar_arte: link público", r.structuredContent.link_da_imagem.startsWith("https://proj.supabase.co/storage/v1/object/public/conector-artes/u1/"));
  const svg = svgs.pop()!;
  ok("gerar_arte: quadrada 1080", svg.includes('width="1080" height="1080"'));
  ok("gerar_arte: fundo da cor pedida", svg.includes('fill="#152B76"'));
  ok("gerar_arte: as duas logos", (svg.match(/<image /g) ?? []).length === 2);
  ok("gerar_arte: olho em itálico, título e tabela", svg.includes('font-style="italic"') && svg.includes(">Comunicado<") &&
     svg.includes(">Inventário do") && svg.includes(">Itens fora do lab<"), svg.slice(0, 300));
  ok("gerar_arte: legenda do WhatsApp", r.structuredContent.legenda_whatsapp.startsWith("*Inventário do LABBIO*\n\nQuando: 3 e 4 de dezembro"));

  const ev = await chamar("gerar_arte", { evento_id: "11111111-2222-3333-4444-555555555555", mais_linhas: [{ rotulo: "Traje", valor: "Livre" }] });
  const sev = svgs.pop()!;
  ok("gerar_arte: do evento, olho Convite e cortex", ev.structuredContent.olho === "Convite" && sev.includes('fill="#00352F"'), ev.structuredContent);
  ok("gerar_arte: linhas do evento", ev.structuredContent.linhas.map((l: { valor: string }) => l.valor).join(" | ") ===
     "Sexta-feira, 18 de dezembro | 14h às 15h30 | LABBIO | Livre", ev.structuredContent.linhas);
  ok("gerar_arte: só a logo NeuroDynamics sem pedir a lab·bio", (sev.match(/<image /g) ?? []).length === 1);
  ok("gerar_arte: legenda com o link do evento", ev.structuredContent.legenda_whatsapp.endsWith("#/agenda/evento/11111111-2222-3333-4444-555555555555"));
  ok("gerar_arte: sem título nem evento", (await chamar("gerar_arte", {})).isError);
  ok("gerar_arte: cor fora da marca", (await chamar("gerar_arte", { titulo: "x", cor: "rosa" })).isError);
  ok("gerar_arte: escapa o texto no SVG", (await chamar("gerar_arte", { titulo: "<b>&" }), svgs.pop()!.includes("&lt;b&gt;&amp;")));
  cenario = { rpc: { studio_pode_acessar: true }, storageFalha: true };
  const semGuardar = await chamar("gerar_arte", { titulo: "Sem bucket" });
  ok("gerar_arte: sem guardar, ainda devolve a imagem", !semGuardar.isError && semGuardar.content[1]?.type === "image" &&
     semGuardar.structuredContent.link_da_imagem === null, semGuardar.structuredContent);
  const longo = m.svgArte({ cor: "cortex", labbio: false, titulo: "palavra ".repeat(40), linhas: [], olho: "Convite" },
    (t: string, _f: string, _p: number, _e: string, tam: number) => t.length * tam * .5, { nro: "", labbio: "" });
  const ys = [...longo.matchAll(/<text x="[\d.]+" y="([\d.]+)"/g)].map((x) => Number(x[1]));
  ok("svgArte: título longo encolhe e não passa do topo", Math.min(...ys) > 150, Math.min(...ys));
  cenario = {};
  m.definirMotorArte(null);
}

/* ---------------- o perfil da skill: /mcp/marca ---------------- */

{
  const BASE = "https://proj.supabase.co/functions/v1/mcp/marca";
  const mandar = (corpo: unknown, token: string | null = TOKEN) => m.servir(new Request(BASE, { method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(corpo) }));
  const usar = async (name: string, args: Record<string, unknown> = {}) =>
    (await (await mandar({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).json()).result;

  const sem = await mandar({ jsonrpc: "2.0", id: 1, method: "tools/list" }, null);
  ok("marca: sem login, 401 com os metadados do perfil", sem.status === 401 &&
     sem.headers.get("WWW-Authenticate")!.includes("/mcp/marca/.well-known/oauth-protected-resource"), sem.headers.get("WWW-Authenticate"));
  const meta = await (await m.servir(new Request(`${BASE}/.well-known/oauth-protected-resource`))).json();
  ok("marca: o recurso é o endereço do perfil", meta.resource === BASE, meta);
  const metaSoma = await (await m.servir(new Request("https://proj.supabase.co/functions/v1/mcp/.well-known/oauth-protected-resource"))).json();
  ok("marca: o perfil completo não mudou de recurso", metaSoma.resource === "https://proj.supabase.co/functions/v1/mcp");

  const lista = (await (await mandar({ jsonrpc: "2.0", id: 1, method: "tools/list" })).json()).result.tools as { name: string; annotations: { readOnlyHint: boolean } }[];
  ok("marca: escreve só na agenda, além de gerar a peça", lista.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name).sort().join() ===
     "cancelar_evento,criar_evento,editar_evento,gerar_peca,responder_convite", lista.map((t) => t.name));
  const fora = await (await mandar({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "criar_tarefa", arguments: { quadro: "ORT", titulo: "x" } } })).json();
  ok("marca: criar_tarefa e enviar_email não existem aqui", fora.error?.code === -32602 && !lista.some((t) => t.name === "enviar_email"), fora);
  ok("marca: o perfil completo segue sem gerar_peca", !m.FERRAMENTAS.some((f: { name: string }) => f.name === "gerar_peca"));

  // o status do membro
  cenario = { ativa: false };
  ok("marca: conta bloqueada, 403", (await mandar({ jsonrpc: "2.0", id: 1, method: "tools/list" })).status === 403);
  cenario = { status: "Egresso", rpc: { studio_pode_acessar: true } };
  let v = await usar("verificar_acesso");
  ok("marca: egresso não é ativo nem cria", v.structuredContent.membro_ativo === false && v.structuredContent.pode_criar === false && !!v.structuredContent.motivo, v);
  chamadas = [];
  for (const [n, a] of [["agenda", {}], ["criar_evento", { titulo: "x", data: "2026-12-30" }], ["gerar_peca", { formato: "feed", titulo: "x" }], ["buscar_fotos", {}], ["guia_da_marca", {}], ["colegas", {}]] as const) {
    ok(`marca: egresso não usa ${n}`, (await usar(n, a)).isError === true);
  }
  ok("marca: e nada foi lido nem escrito", !chamadas.some((c) => /agenda_|fotos_banco|storage/.test(c.url)));
  cenario = { rpc: { portal_registro_atual: null, studio_pode_acessar: true } };
  ok("marca: conta sem registro não passa", (await usar("verificar_acesso")).structuredContent.membro_ativo === false && (await usar("agenda")).isError);
  cenario = {};
  v = await usar("verificar_acesso");
  ok("marca: ativo sem Studio, entra e não cria", v.structuredContent.membro_ativo && !v.structuredContent.pode_criar && /Studio/.test(v.structuredContent.motivo), v);
  ok("marca: ativo usa a agenda", !(await usar("agenda")).isError);
  ok("marca: ativo cria evento", (await usar("criar_evento", { titulo: "Reunião", data: "2026-12-30" })).structuredContent.criado === true);
  ok("marca: guia da marca", (await usar("guia_da_marca")).structuredContent.guia === "# Marca");

  // as peças
  const svgs: string[] = [];
  m.definirMotorArte({ medir: (t: string, _f: string, _p: number, _e: string, tam: number) => t.length * tam * .5,
    png: (svg: string) => { svgs.push(svg); return new Uint8Array([137, 80, 78, 71]); }, logos: { nro: "TlJP", labbio: "TEFC" } });
  ok("gerar_peca: sem Studio é barrado", (await usar("gerar_peca", { formato: "feed", titulo: "Oi" })).isError && !svgs.length);
  const foto = (id: string, mais = {}) => ({ banco: "unsplash", banco_id: id, imagem: `https://fotos.exemplo/${id}`, descricao: "Prótese na bancada",
    tema: "reabilitacao", tema_nome: "Reabilitação", familia: "ion", tags: ["prótese"], autor: "Ana", licenca: "Licença Unsplash", ...mais });
  const fotos = { status: "ok", fotos: [foto("um.jpg"), foto("dois.webp"), foto("tres.jpg", { imagem: null }),
    foto("quatro.jpg", { banco: "link", tags: ["gerada com IA"], descricao: "Bobina" })] };
  cenario = { rpc: { studio_pode_acessar: true, fotos_banco_publico: fotos } };
  chamadas = [];
  let r = await usar("gerar_peca", { formato: "feed", familia: "retina", titulo: "A <b> & o passo", selo: "Pesquisa", destacar_selo: true, foto_id: "um.jpg" });
  let svg = svgs.pop() ?? "";
  ok("gerar_peca: tamanho, cor, foto e crédito", !r.isError && svg.includes('width="1080" height="1350"') && svg.includes("#142A75") &&
     svg.includes("data:image/jpeg") && r.structuredContent.credito === "Foto: Ana / Unsplash" && svg.includes("Unsplash"), r);
  ok("gerar_peca: escapa o texto", svg.includes("&lt;b&gt;") && !svg.includes("<b>"));
  ok("gerar_peca: guarda com o token da pessoa, na pasta dela", chamadas.some((c) => c.url.includes("/conector-artes/u1/") && c.auth === `Bearer ${TOKEN}`));
  ok("gerar_peca: um ponto em Synapse, só no selo", (svg.match(/#CEDC00/g) ?? []).length === 1);
  ok("gerar_peca: foto fora do banco é recusada", (await usar("gerar_peca", { formato: "feed", titulo: "x", foto_id: "https://outro.exemplo/x.jpg" })).isError);
  ok("gerar_peca: foto em formato que o motor não lê", (await usar("gerar_peca", { formato: "feed", titulo: "x", foto_id: "dois.webp" })).isError);
  ok("gerar_peca: formato e família fora da lista", (await usar("gerar_peca", { formato: "outdoor", titulo: "x" })).isError &&
     (await usar("gerar_peca", { formato: "feed", familia: "rosa", titulo: "x" })).isError);
  r = await usar("gerar_peca", { formato: "story", evento_id: "11111111-2222-3333-4444-555555555555" });
  svg = svgs.pop() ?? "";
  ok("gerar_peca: do evento", r.structuredContent.titulo === "Reunião geral de dezembro" && svg.includes("14h às 15h30") && svg.includes("LABBIO"), r);
  ok("gerar_peca: o que não cabe é recusado, não cortado", (await usar("gerar_peca", { formato: "capa_linkedin", titulo: "palavra ".repeat(13),
    linhas: Array(4).fill({ rotulo: "Onde", valor: "um lugar comprido ".repeat(4) }) })).isError);
  r = await usar("buscar_fotos", { texto: "protese" });
  ok("buscar_fotos: sem acento, só com endereço, e a prévia vem como imagem", r.structuredContent.total === 2 && r.content[1]?.mimeType === "image/jpeg" &&
     r.structuredContent.previas.join() === "um.jpg", r.structuredContent);
  ok("buscar_fotos: sem_ia", (await usar("buscar_fotos", { sem_ia: true })).structuredContent.fotos.every((f: { gerada_com_ia: boolean }) => !f.gerada_com_ia));
  for (const [k, f] of Object.entries(m.FAMILIAS) as [string, { base: string; luz: string }][]) {
    ok(`família ${k}: a luz respeita o contraste do branco`, m.forcaDaLuz(f.base, f.luz) > .5);
  }
  cenario = {};
  m.definirMotorArte(null);
}

/* ---------------- utilidades ---------------- */

ok("hojeSP no fuso de São Paulo", m.hojeSP(new Date("2026-12-17T01:30:00Z")) === "2026-12-16");
ok("somarDias vira o mês", m.somarDias("2026-12-30", 3) === "2027-01-02");
ok("textoBusca vazio vira null", m.textoBusca(" ,(). ") === null);
ok("payloadJwt lê o client_id", m.payloadJwt(TOKEN)?.client_id === "cliente-muse");

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
if (falhas) (globalThis as { process?: { exit(c: number): void } }).process?.exit(1);
