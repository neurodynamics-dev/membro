/* ============================================================
   mcp.test.ts — o servidor MCP do SOMA, sem rede: o fetch é falso
   e anota cada chamada, para conferir que toda leitura e escrita vai
   com o token da pessoa (nunca com chave de serviço), que cada
   escrita chama a função do portal com os campos certos, que o
   rascunho de e-mail e a peça respeitam quem pode, e que o protocolo responde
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
const cart = await import("./cartao.ts");
/** Pelo conector, evento só nos próximos 30 dias: os testes marcam para daqui a dez. */
const EM_DEZ = m.somarDias(m.hojeSP(), 10);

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
/** Quem recebe os webhooks: devolve o desafio, como o ChatGPT. */
let recebidos: { h: Headers; corpo: string }[] = [];
let receptor = (h: Headers, corpo: string) => { recebidos.push({ h, corpo }); return responder(200, { challenge: JSON.parse(corpo).challenge }); };
let cenario: {
  estado?: Record<string, unknown> | null;
  ativa?: boolean; usuarioOk?: boolean; semPessoas?: boolean; semAusencia?: boolean; storageFalha?: boolean;
  rpc?: Record<string, unknown>; lab?: { checkins: unknown[]; marcados: unknown[]; vao: unknown[] };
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
  reporte_sou_lider: false,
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
  if (p === "/rest/v1/rpc/conector_estado") return cenario.estado === null ? responder(404, { code: "PGRST202", message: "Could not find the function" }) : responder(200, cenario.estado ?? (cenario.ativa === false ? { status: "desativado" } : { status: "ok", so_leitura: false, avisos: false, resumo: "nao", vale_ate: "2027-02-14T12:00:00Z" }));
  if (u.hostname === "receptor.exemplo") return receptor(h, String(init.body));
  if (p === "/rest/v1/rpc/conta_ativa") return responder(200, cenario.ativa ?? true);
  if (p === "/rest/v1/rpc/portal_registro_atual") return responder(200, cenario.rpc && "portal_registro_atual" in cenario.rpc ? cenario.rpc.portal_registro_atual : 7);
  if (u.hostname === "fotos.exemplo") return new Response(new Uint8Array(p.endsWith(".webp") ? [82, 73, 70, 70] : [0xFF, 0xD8, 1, 2]));
  if (p === "/marca/skill/marca.md") return new Response("# Marca");
  if (p === "/rest/v1/rpc/papeis_atuais") return responder(200, ["lideranca", "leitura"]);
  if (p === "/rest/v1/rpc/agenda_itens") {
    if (cenario.lab) return responder(200, cenario.rpc!.agenda_itens);
    return responder(200, [
      { titulo: "Reunião geral", origem: "evento", ref: "11111111-2222-3333-4444-555555555555", data_inicio: "2026-12-17", hora_inicio: "14:00:00", hora_fim: "15:00:00",
        sou_dono: false, sou_convidado: true, minha_resposta: "vou", meet_url: "https://meet.google.com/x" },
      { titulo: "Feriado", origem: "marco", data_inicio: "2026-12-16", dia_inteiro: true, sou_dono: false, sou_convidado: false },
      { titulo: "Recusado", origem: "evento", data_inicio: "2026-12-18", sou_convidado: true, minha_resposta: "nao" },
    ]);
  }
  if (p === "/rest/v1/rpc/labbio_placar") {
    return responder(200, { mes: "2026-12-01", ranking: [{ registro: 3, dias: 10 }], sequencias: [{ registro: 7, atual: 4 }], dias_uteis_mes: 12, eu: { posicao: 2, dias: 9, atual: 4, recorde: 11 } });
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
  if (p === "/rest/v1/studio_publicacoes") return responder(200, [{ codigo: "PUB-0039", titulo: "Fim de ano", status: "pronta", data_publicacao: "2026-12-30T12:00:00+00:00", responsavel: 9, redes: ["instagram"], formato: "imagem", pilar: "conectar", notas: null }]);
  if (p === "/rest/v1/agenda_ausencias") return responder(200, cenario.lab ? cenario.lab.marcados : cenario.semAusencia ? [] : [{ id: "x" }]);
  if (cenario.lab && p === "/rest/v1/presencas") return responder(200, cenario.lab.checkins);
  if (cenario.lab && p === "/rest/v1/espacos") return responder(200, [{ nome: "Oficina mecânica" }]);
  if (cenario.lab && p === "/rest/v1/evento_participantes") return responder(200, cenario.lab.vao);
  if (p === "/rest/v1/notificacoes") {
    return responder(200, [{ id: 5, tipo: "mencao", titulo: "Você foi mencionado", corpo: null, href: "#/atividades/card/ORT-14", lida: false }]);
  }
  if (/^\/storage\/v1\/object\/conector-(artes|trackers)\//.test(p)) {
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
    if (typeof r === "function") return responder(200, r(JSON.parse(String(init.body ?? "{}"))));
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
  let corpoTudo: typeof corpo | null = null;
  const por = (n: string) => (corpoTudo ?? corpo).result.tools.find((t: T) => t.name === n) as T;
  ok("quem não entra no Studio, não lidera nem é do NRO_LEADERSHIP vê dez ferramentas a menos, sem repetir", nomes.length === new Set(nomes).size && nomes.length === m.FERRAMENTAS.length - 10, nomes.length);
  ok("e não mostra o que ela não pode usar", !nomes.some((n: string) => ["rascunho_email", "rascunhos_email", "publicacoes_feed", "escrever_publicacao", "gerar_peca", "criar_publicacao", "cronograma_publicacoes", "reporte_semanal", "preencher_reporte", "enviar_reporte"].includes(n)), nomes);
  cenario = { rpc: { studio_pode_acessar: true, reporte_sou_lider: true, email_rascunho_pode: true, feed_pode_propor: true } };
  chamadas = [];
  const { corpo: tudo } = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  ok("quem entra no Studio, lidera e é do NRO_LEADERSHIP vê todas", tudo.result.tools.length === m.FERRAMENTAS.length && tudo.result.tools.length < 200, tudo.result.tools.length);
  ok("e cada pergunta vai uma vez ao banco", chamadas.filter((x) => x.url.includes("studio_pode_acessar")).length <= 2 && chamadas.filter((x) => x.url.includes("reporte_sou_lider")).length === 1, chamadas.map((x) => x.url));
  cenario = {};
  corpoTudo = tudo;
  ok("leituras marcadas só leitura", ["quem_sou_eu", "colegas", "agenda", "evento", "quadros", "notificacoes"]
    .every((n) => por(n).annotations.readOnlyHint === true));
  ok("escritas não são só leitura", ["criar_tarefa", "editar_tarefa", "criar_evento", "rascunho_email", "gerar_peca"]
    .every((n) => por(n).annotations.readOnlyHint === false));
  ok("nada apaga nem cancela", !nomes.some((n: string) => /^(excluir|cancelar|remover|limpar|apagar)/.test(n)), nomes);
  ok("o convite sai para fora; o rascunho de e-mail, não", por("criar_evento").annotations.openWorldHint === true && !por("rascunho_email").annotations.openWorldHint);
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
  ok("quem_sou_eu: sem e-mail nem criação por padrão, e membro ativo", r.structuredContent.pode_rascunhar_email === false && r.structuredContent.pode_criar === false && r.structuredContent.membro_ativo === true);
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
  const r = await chamar("editar_tarefa", { codigo: "ORT-14", status: "concluida", descricao: null });
  const p = corpoRpc("atividade_editar")?.p;
  ok("editar_tarefa: pelo id do cartão, só o que veio (null limpa)", p?.id === "a1" && p.descricao === null && p.status === "concluida" && Object.keys(p).length === 3, p);
  ok("editar_tarefa: diz o que mudou", [...r.structuredContent.mudou].sort().join() === "descricao,status", r.structuredContent);
  chamadas = [];
  const fora = await chamar("editar_tarefa", { codigo: "ORT-14", status: "fazendo", prazo: "2026-12-30", arquivada: true });
  ok("editar_tarefa: prazo e arquivar não são daqui, e nada muda", fora.isError && /prazo, arquivada/.test(fora.content[0].text) && !corpoRpc("atividade_editar"), fora);
  ok("editar_tarefa: nada a mudar", (await chamar("editar_tarefa", { codigo: "ORT-14" })).isError);
  ok("editar_tarefa: status inválido", (await chamar("editar_tarefa", { codigo: "ORT-14", status: "feito" })).isError);
  ok("editar_tarefa: tarefa que não vejo", (await chamar("editar_tarefa", { codigo: "XYZ-1", status: "fazendo" })).isError);
  chamadas = [];
  await chamar("comentar_tarefa", { codigo: "ORT-14", texto: "Feito!", mencionados: [3] });
  const c = corpoRpc("atividade_comentar")?.p;
  ok("comentar_tarefa: no cartão, com menção", c?.atividade_id === "a1" && c.corpo === "Feito!" && c.mencionados[0] === 3, c);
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
    titulo: "Reunião de P&D", data: EM_DEZ, hora_inicio: "14:00", hora_fim: "15:30", obrigatorios: [3, 9],
    grupos: ["nro_pessoal"], externos: [{ email: "Parceira@Exemplo.com", nome: "Parceira" }],
  });
  const p = corpoRpc("agenda_evento_salvar")?.p;
  ok("criar_evento: grupos pelo nome viram ids", p?.grupos?.join() === "4", p);
  ok("criar_evento: convidados e externos", p?.obrigatorios?.join() === "3,9" && p.externos[0].email === "parceira@exemplo.com", p);
  ok("criar_evento: devolve id e link", r.structuredContent.evento_id === "11111111-2222-3333-4444-555555555555" && r.structuredContent.link, r);
  ok("criar_evento: hora ruim", (await chamar("criar_evento", { titulo: "x", data: EM_DEZ, hora_inicio: "25:00" })).isError);
  ok("criar_evento: e-mail externo ruim", (await chamar("criar_evento", { titulo: "x", data: EM_DEZ, externos: [{ email: "sem-arroba" }] })).isError);
  ok("criar_evento: grupo ambíguo", (await chamar("criar_evento", { titulo: "x", data: EM_DEZ, grupos: ["NRO"] })).isError);
  chamadas = [];
  await chamar("responder_convite", { evento_id: "11111111-2222-3333-4444-555555555555", resposta: "talvez" });
  const rc = corpoRpc("agenda_responder");
  ok("responder_convite: p_id e p_resposta", rc?.p_id && rc.p_resposta === "talvez", rc);
  cenario = { rpc: { agenda_responder: { status: "nao_convidado" } } };
  const nc = await chamar("responder_convite", { evento_id: "11111111-2222-3333-4444-555555555555", resposta: "vou" });
  ok("responder_convite: não convidado", nc.isError && nc.content[0].text.includes("convidados"), nc);
  cenario = {};
}
/* ---------------- e-mail: só NRO_LEADERSHIP, e só o rascunho ---------------- */

{
  const ID = "8c3d8f3e-1b2a-4c5d-9e8f-0a1b2c3d4e5f";
  chamadas = [];
  const neg = await chamar("rascunho_email", { assunto: "Oi", chamada: "Oi", corpo: "Texto", todos: true });
  ok("rascunho_email: fora do NRO_LEADERSHIP é barrado", neg.isError && neg.content[0].text.includes("NRO_LEADERSHIP") && !corpoRpc("email_rascunho_salvar"), neg);
  const nomes = async () => (await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/list" })).corpo.result.tools.map((x: { name: string }) => x.name) as string[];
  ok("rascunho_email: e nem aparece na lista", !(await nomes()).some((n) => n.includes("email")));
  const linha = (p: Record<string, unknown>) => ({ id: ID, versao: 1, assunto: p.assunto, remetente: p.remetente, dados: p.dados, todos: p.todos, destinatarios: 12, atualizado_em: "2026-12-18T10:00:00Z",
    grupos: ((p.grupos ?? []) as number[]).map((id) => ({ id, nome: "NRO_PESSOAL" })), pessoas: ((p.registros ?? []) as number[]).map((registro) => ({ registro, nome: "Ana" })) });
  const salvo = { assunto: "Recesso", remetente: "ri", dados: { chamada: "O LABBIO fecha", corpo: "Texto", preheader: null, botao_texto: null, botao_link: null }, todos: true, grupos: [], registros: [] };
  cenario = { rpc: { email_rascunho_pode: true, email_rascunho_salvar: (c: { p: Record<string, unknown> }) => ({ status: "ok", rascunho: linha(c.p) }),
    email_rascunhos_meus: { status: "ok", rascunhos: [linha(salvo)] } } };
  ok("rascunho_email: quem está no grupo vê as duas", (await nomes()).filter((n) => n.includes("email")).join() === "rascunho_email,rascunhos_email");
  chamadas = [];
  const r = await chamar("rascunho_email", {
    assunto: "Recesso de fim de ano", chamada: "O LABBIO fecha de 24/12 a 4/1",
    corpo: "Olá, {{primeiro_nome}}.\n\nO laboratório fecha no recesso.", grupos: ["NRO_PESSOAL"], registros: [3],
    botao_texto: "Ver agenda", botao_link: "https://membro.neurodynamics.dev/#/agenda",
  });
  const p = corpoRpc("email_rascunho_salvar")?.p;
  ok("rascunho_email: guarda e diz que não enviou", r.structuredContent.salvo && r.structuredContent.enviado === false && r.structuredContent.link.endsWith(`#/caixa/email/${ID}`), r);
  ok("rascunho_email: nada chama o envio", !chamadas.some((c) => /email_aviso_enviar|email_programar|rascunho_enviar|functions/.test(c.url)));
  ok("rascunho_email: assinado pela Leadership por padrão", p?.remetente === "leadership" && p.remetente_nome === "Leadership | NeuroDynamics", p);
  ok("rascunho_email: grupos pelo nome viram ids", p?.grupos?.join() === "4" && p.registros.join() === "3" && p.todos === false, p);
  ok("rascunho_email: HTML no modelo da marca", p?.html.includes("O LABBIO fecha de 24/12 a 4/1") && p.html.includes("#00352F") &&
     p.html.includes("logo-imagotipo-cortex-light.png") && p.html.includes("{{primeiro_nome}}"), p?.html?.slice(0, 200));
  ok("rascunho_email: texto puro junto", p?.texto.includes("Ver agenda: https://membro.neurodynamics.dev/#/agenda"));
  ok("rascunho_email: sem destino", (await chamar("rascunho_email", { assunto: "a", chamada: "b", corpo: "c" })).isError);
  ok("rascunho_email: link do botão só https", (await chamar("rascunho_email", { assunto: "a", chamada: "b", corpo: "c", todos: true, botao_texto: "x", botao_link: "javascript:alert(1)" })).isError);
  chamadas = [];
  await chamar("rascunho_email", { rascunho_id: ID, chamada: "Nova chamada" });
  const e = corpoRpc("email_rascunho_salvar")?.p;
  ok("rascunho_email: editar muda só o que veio", e?.id === ID && e.dados.chamada === "Nova chamada" && e.dados.corpo === "Texto" && e.assunto === "Recesso" && e.remetente === "ri" && e.todos === true, e);
  await chamar("rascunho_email", { rascunho_id: ID, grupos: ["NRO_PESSOAL"] });
  ok("rascunho_email: trocar o destino tira a equipe toda", corpoRpc("email_rascunho_salvar")?.p.todos === false);
  ok("rascunho_email: editar sem dizer o quê", (await chamar("rascunho_email", { rascunho_id: ID })).isError);
  const l = await chamar("rascunhos_email", {});
  ok("rascunhos_email: lista com o link", l.structuredContent.total === 1 && l.structuredContent.rascunhos[0].destino === "a equipe toda", l);
  ok("rascunhos_email: um inteiro", (await chamar("rascunhos_email", { rascunho_id: ID })).structuredContent.corpo === "Texto");
  const html = m.emailHTML({ remetente: "ri", assunto: "<x>", chamada: "<script>", corpo: "a & b" });
  ok("emailHTML: escapa o texto", !html.includes("<script>") && html.includes("&lt;script&gt;") && html.includes("a &amp; b"));
  ok("emailHTML: tema da área", html.includes("#E0E6FC") && html.includes("Relações Institucionais e Parcerias"));
  cenario = {};
}

const EV = "11111111-2222-3333-4444-555555555555";

/* ---------------- check-ins e reuniões gerais ---------------- */

{
  chamadas = [];
  let r = await chamar("meus_checkins", { dias: 60 });
  const q = new URL(chamadas.find((c) => c.url.includes("/rest/v1/presencas"))!.url).searchParams;
  ok("meus_checkins: só os da pessoa, com o token dela", q.get("registro") === "eq.7" && chamadas.every((c) => !c.url.includes("/rest/") || c.auth === `Bearer ${TOKEN}`), q.toString());
  ok("meus_checkins: 60 dias, contando hoje", r.structuredContent.de === m.somarDias(m.hojeSP(), -59) && q.get("registrado_em") === `gte.${r.structuredContent.de}T00:00:00-03:00`, q.get("registrado_em"));
  ok("meus_checkins: por dia, na hora de São Paulo", JSON.stringify(r.structuredContent.checkins) === '[{"dia":"2026-12-16","horarios":["08:00","09:00"]}]', r.structuredContent.checkins);
  ok("meus_checkins: sequência e mês, sem o ranking dos outros", r.structuredContent.sequencia.atual === 4 && r.structuredContent.sequencia.recorde === 11 && r.structuredContent.este_mes.dias_com_checkin === 9 && !JSON.stringify(r).includes("ranking"), r.structuredContent);
  ok("meus_checkins: mais de 60 dias, não", (await chamar("meus_checkins", { dias: 61 })).isError);
  cenario = { rpc: { portal_registro_atual: null } };
  ok("meus_checkins: conta sem registro, não", (await chamar("meus_checkins")).isError);
  const reuniao = (titulo: string, mais = {}) => ({ id: EV, titulo, data: "2026-12-11", hora_inicio: "14:00", hora_fim: "15:30", local: "LABBIO", estado: "realizada", conta_falta: true, resposta: null, presente: false, falta: null, pode_justificar: false, ...mais });
  cenario = { rpc: { reunioes_minhas: { status: "ok", reunioes: [reuniao("Fui", { presente: true }), reuniao("Faltei", { pode_justificar: true, falta: { estado: "pedida", prazo: "2026-12-20T02:59:00Z", texto: null, enviada_em: null, motivo: null } })] } } };
  r = await chamar("minhas_reunioes_gerais", { so_para_justificar: true });
  ok("minhas_reunioes_gerais: só as que aceitam justificativa, com o prazo", r.structuredContent.total === 1 && r.structuredContent.reunioes[0].falta.prazo_para_justificar === "2026-12-20T02:59:00Z", r.structuredContent);
  chamadas = [];
  r = await chamar("justificar_ausencia", { reuniao_id: EV, texto: "  Prova na faculdade no horário. " });
  ok("justificar_ausencia: manda a reunião e o texto, e nada sobre quem", JSON.stringify(corpoRpc("reuniao_justificar")) === JSON.stringify({ p: { id: EV, texto: "Prova na faculdade no horário." } }) && r.structuredContent.enviada === true, corpoRpc("reuniao_justificar"));
  for (const [st, diz] of [["ja_enviado", "já foi enviado"], ["encerrado", "encerrado"], ["dispensado", "não conta falta"]]) {
    cenario = { rpc: { reuniao_justificar: { status: st } } };
    r = await chamar("justificar_ausencia", { reuniao_id: EV, texto: "Prova na faculdade no horário." });
    ok(`justificar_ausencia: ${st} vira frase`, r.isError && r.content[0].text.includes(diz), r);
  }
  cenario = {};
}

/* ---------------- o feed ---------------- */

{
  const longo = "O protótipo andou pela primeira vez na bancada. ".repeat(10).trim();
  const base = { formato: "reportagem", titulo: "Um passo à frente", resumo: "O protótipo andou", texto: longo, fontes: "ORT-14" };
  chamadas = [];
  ok("escrever_publicacao: quem não pode é barrado", (await chamar("escrever_publicacao", base)).isError && !corpoRpc("feed_proposta_salvar"));
  const item = (p: Record<string, unknown>) => ({ id: EV, estado: "pronto", publicado_em: null, publico: false, autoria: p.autor_texto || "Ana Souza", atualizado_em: "2026-12-18T10:00:00.123456+00:00", pode_editar: true, ...p });
  const guardado = item({ tipo: "topico", titulo: "Antes", subtitulo: "Resumo", texto: "Curto.", fontes: "Reunião" });
  cenario = { rpc: { feed_pode_propor: true, feed_proposta_salvar: (c: { p: Record<string, unknown> }) => ({ status: "ok", item: item(c.p) }), feed_propostas: { status: "ok", itens: [guardado] },
    feed_lista: [{ id: "f1", tipo: "noticia", titulo: "Já saiu", subtitulo: "S", texto: "T", autor: "Bruno Lima", publicado_em: "2026-12-01T12:00:00Z", reacoes: {} }] } };
  let r = await chamar("publicacoes_feed");
  ok("publicacoes_feed: regras, o que já saiu e os textos da pessoa", r.structuredContent.regras.length > 3 && r.structuredContent.publicadas[0].titulo === "Já saiu" && r.structuredContent.meus_textos[0].versao === guardado.atualizado_em, r.structuredContent);
  chamadas = [];
  r = await chamar("escrever_publicacao", { ...base, imagem_sugerida: "O protótipo na bancada" });
  let p = corpoRpc("feed_proposta_salvar")?.p;
  ok("escrever_publicacao: vai para a mesa como notícia, com as fontes e a imagem sugerida", p.tipo === "noticia" && p.fontes === "ORT-14\nImagem sugerida: O protótipo na bancada" && r.structuredContent.publicada === false && r.structuredContent.na_mesa_editorial === true, p);
  ok("escrever_publicacao: nada chama a publicação", !chamadas.some((c) => /feed_publicar|feed_item_salvar/.test(c.url)));
  ok("escrever_publicacao: sem fontes, não", (await chamar("escrever_publicacao", { ...base, fontes: "" })).isError);
  ok("escrever_publicacao: reportagem curta e história longa, não", (await chamar("escrever_publicacao", { ...base, texto: "Curto." })).isError && (await chamar("escrever_publicacao", { ...base, formato: "historia", texto: longo.repeat(4) })).isError);
  await chamar("escrever_publicacao", { publicacao_id: EV, versao: guardado.atualizado_em, titulo: "Depois" });
  p = corpoRpc("feed_proposta_salvar")?.p;
  ok("escrever_publicacao: mudar leva só o que veio, com a versão lida", p.id === EV && p.titulo === "Depois" && p.texto === "Curto." && p.tipo === "topico" && p.fontes === "Reunião" && p.atualizado_em === guardado.atualizado_em, p);
  ok("escrever_publicacao: mudar sem a versão, não", (await chamar("escrever_publicacao", { publicacao_id: EV, titulo: "x" })).isError);
  cenario = {};
}

/* ---------------- quem está e quem vai ao LABBIO ---------------- */

{
  const h = m.hojeSP(), am = m.somarDias(h, 1), ha = (min: number) => new Date(Date.now() - min * 6e4).toISOString();
  const ev = (ref: string, titulo: string, mais = {}) => ({ titulo, origem: "evento", ref, data_inicio: am, hora_inicio: "14:00:00", hora_fim: "16:00:00", ...mais });
  const E2 = EV.replace("1111", "2222"), E3 = EV.replace("1111", "3333");
  cenario = {
    lab: {
      checkins: [{ registro: 9, registrado_em: ha(20) }, { registro: 7, registrado_em: ha(60) }, { registro: 9, registrado_em: ha(200) }],
      marcados: [{ registro: 3, inicio: `${am}T16:30:00+00:00`, fim: `${am}T21:00:00+00:00`, dia_inteiro: false, observacao: "consulta médica antes" }],
      vao: [{ evento_id: EV, registro: 3 }, { evento_id: E2, registro: 7 }],
    },
    rpc: { agenda_itens: [ev(EV, "Usinagem", { local: "Oficina mecânica" }), ev(E2, "Montagem", { local: "Sala 2, LABBIO" }), ev(E3, "Reunião remota", { local: null }),
      { titulo: "No LABBIO", origem: "ausencia", ref: E3, data_inicio: am, local: null }] },
  };
  chamadas = [];
  let r = await chamar("quem_no_labbio"), s = r.structuredContent;
  ok("quem_no_labbio: agora, uma vez cada um, com a hora do último check-in", s.agora.total === 2 && s.agora.pessoas.map((x: { nome: string }) => x.nome).join() === "Caio Reis,Ana Souza" && /^\d\d:\d\d$/.test(s.agora.pessoas[0].checkin), s.agora);
  const q = (t: string) => new URL(chamadas.find((c) => c.url.includes(`/rest/v1/${t}`))!.url).searchParams;
  ok("quem_no_labbio: só as últimas 4 horas, com o token da pessoa", Math.abs(Date.parse(q("presencas").get("registrado_em")!.slice(4)) - (Date.now() - 4 * 36e5)) < 6e4 && chamadas.every((c) => !c.url.includes("/rest/") || c.auth === `Bearer ${TOKEN}`), q("presencas").toString());
  ok("quem_no_labbio: quem marcou que vai, na hora de São Paulo", s.planejado.marcaram_que_vao.length === 1 && s.planejado.marcaram_que_vao[0].nome === "Bruno Lima" && s.planejado.marcaram_que_vao[0].horario === "13h30 às 18h" && s.planejado.marcaram_que_vao[0].data === am, s.planejado.marcaram_que_vao);
  ok("quem_no_labbio: a observação do intervalo não sai, nem é lida", !JSON.stringify(r).includes("médica") && q("agenda_ausencias").get("tipo") === "eq.no_lab" && !q("agenda_ausencias").get("select")!.includes("observacao"));
  ok("quem_no_labbio: só evento com sala, e quem confirmou", s.planejado.eventos_com_sala.map((e: { titulo: string }) => e.titulo).join() === "Usinagem,Montagem" && s.planejado.eventos_com_sala[0].confirmados.join() === "Bruno Lima", s.planejado.eventos_com_sala);
  ok("quem_no_labbio: 7 dias por padrão", s.planejado.de === h && s.planejado.ate === m.somarDias(h, 6));
  r = await chamar("quem_no_labbio", { dia: am });
  ok("quem_no_labbio: um dia só", r.structuredContent.planejado.de === am && r.structuredContent.planejado.ate === am);
  ok("quem_no_labbio: o passado e além de 14 dias, não", (await chamar("quem_no_labbio", { dia: m.somarDias(h, -1) })).isError && (await chamar("quem_no_labbio", { dia: m.somarDias(h, 15) })).isError);
  cenario = { lab: { checkins: [], marcados: [], vao: [] }, rpc: { agenda_itens: [] } };
  r = await chamar("quem_no_labbio");
  ok("quem_no_labbio: ninguém, sem erro", !r.isError && r.structuredContent.agora.total === 0 && r.structuredContent.planejado.eventos_com_sala.length === 0, r);
  cenario = {};
}

/* ---------------- a lista do que o conector faz ---------------- */

ok("um conector, uma lista: nada além do que a gestão liberou", m.FERRAMENTAS.map((f: { name: string }) => f.name).sort().join(" ") === [
  "abrir_solicitacao", "agenda", "ajustar_avisos", "atualizar_tracker", "buscar_fotos", "buscar_tarefas", "catalogo_solicitacoes", "colegas", "comentar_solicitacao", "comentar_tarefa",
  "criar_evento", "criar_publicacao", "criar_tarefa", "criar_treinamento", "cronograma_publicacoes", "editar_tarefa", "enviar_reporte", "enviar_treinamento", "escrever_publicacao", "evento",
  "gerar_peca", "gerar_tracker", "guia_da_marca", "justificar_ausencia", "ler_tracker", "meus_checkins", "meus_trackers", "meus_treinamentos", "minhas_reunioes_gerais", "minhas_solicitacoes", "minhas_tarefas", "notificacoes",
  "preencher_reporte", "previa_solicitacao", "publicacoes_feed", "quadros", "quem_no_labbio", "quem_sou_eu", "rascunho_email", "rascunhos_email", "reporte_semanal", "responder_convite", "responder_solicitacao", "resumo",
  "solicitacao", "tarefa"].sort().join(" "), m.FERRAMENTAS.map((f: { name: string }) => f.name));

const corpoDe = (nome: string) => corpoRpc(nome)?.p;

/* ---------------- os 30 dias da agenda ---------------- */

{
  const limite = m.somarDias(m.hojeSP(), 30), depois = m.somarDias(m.hojeSP(), 31), ontem = m.somarDias(m.hojeSP(), -1);
  ok("criar_evento: até 30 dias, sim", (await chamar("criar_evento", { titulo: "x", data: limite })).structuredContent.criado === true);
  chamadas = [];
  const r = await chamar("criar_evento", { titulo: "x", data: depois });
  ok("criar_evento: depois de 30 dias, não, e diz até quando", r.isError && /30 dias/.test(r.content[0].text), r);
  ok("criar_evento: no passado, não", (await chamar("criar_evento", { titulo: "x", data: ontem })).isError);
  ok("criar_evento: série que passa do limite, não", (await chamar("criar_evento", { titulo: "x", data: EM_DEZ, recorrencia: "Semanal", repetir_ate: depois })).isError);
  ok("e nada foi gravado", !chamadas.some((x) => x.url.includes("agenda_evento_salvar")));
  await chamar("criar_evento", { titulo: "x", data: EM_DEZ, recorrencia: "Semanal" });
  ok("criar_evento: série sem fim vai até o limite", corpoDe("agenda_evento_salvar")?.repetir_ate === limite, corpoDe("agenda_evento_salvar"));
}

/* ---------------- o tracker: contagem e cartão ---------------- */

{
  const ag = Date.parse("2026-12-28T22:41:00-03:00"), k = (i: string | null, f: string | null = null) => cart.contar(i, f, ag);
  ok("contagem: faltam 2 dias", JSON.stringify(k("2026-12-30T09:00:00-03:00")) === '{"estado":"futuro","dias":2,"horas":34,"texto":"faltam 2 dias"}', k("2026-12-30T09:00:00-03:00"));
  ok("contagem: amanhã é o dia seguinte, mesmo a poucas horas", k("2026-12-29T00:30:00-03:00").texto === "é amanhã");
  ok("contagem: hoje", k("2026-12-28T23:59:59-03:00").texto === "é hoje");
  ok("contagem: o dia inteiro de hoje é hoje", k("2026-12-28T00:00:00-03:00", "2026-12-28T23:59:59-03:00").texto === "é hoje");
  ok("contagem: em andamento", k("2026-12-27T09:00:00-03:00", "2026-12-31T09:00:00-03:00").estado === "em_andamento");
  ok("contagem: encerrou", k("2026-12-25T09:00:00-03:00").texto === "encerrou há 3 dias" && k("2026-12-27T09:00:00-03:00").texto === "encerrou ontem" && k("2026-12-28T09:00:00-03:00").texto === "encerrou hoje");
  ok("contagem: sem data", k(null).estado === "sem_data" && k(null).texto === null);
  ok("contagem: vira o ano no fuso de São Paulo", cart.contar("2027-01-01T00:00:00-03:00", null, Date.parse("2027-01-01T01:00:00Z")).texto === "é amanhã");
  ok("isoSP: sem fuso vale São Paulo; com fuso, converte", cart.isoSP("2026-12-30T09:00") === "2026-12-30T09:00:00-03:00" && cart.isoSP("2026-12-30T12:00:00Z") === "2026-12-30T09:00:00-03:00");
  ok("isoSP: só a data", cart.isoSP("2026-12-30") === "2026-12-30T00:00:00-03:00" && cart.isoSP("2026-12-30", true) === "2026-12-30T23:59:59-03:00");
  ok("isoSP: data que não existe", cart.isoSP("2026-02-31") === null && cart.isoSP("amanhã") === null && cart.isoSP("2026-13-01") === null);
  ok("quando: um dia, com hora", cart.quandoCartao("2026-12-30T09:00:00-03:00", "2026-12-30T12:00:00-03:00", ag) === "qua., 30 de dezembro, 9:00 a 12:00");
  ok("quando: vários dias, virando o ano", cart.quandoCartao("2026-12-30T09:00:00-03:00", "2027-01-03T23:59:59-03:00", ag) === "30 de dezembro a 3 de janeiro de 2027", cart.quandoCartao("2026-12-30T09:00:00-03:00", "2027-01-03T23:59:59-03:00", ag));
}

/** O banco dos trackers, em memória: o que db/testes/3.2.0_1_conector.sql prova de verdade. */
function bancoTracker() {
  const guardados = new Map<string, Record<string, any>>();
  let n = 0;
  return {
    guardados,
    rpc: {
      tracker_salvar: ({ p }: { p: any }) => {
        const agora = () => new Date(Date.now() + ++n * 5).toISOString();
        if (!p.id) {
          const id = `aaaaaaaa-0000-4000-8000-${String(guardados.size + 1).padStart(12, "0")}`, em = agora();
          guardados.set(id, { ...p.dados, id, tipo: p.tipo, evento_id: p.evento_id, protocolo: p.protocolo, tarefa_codigo: p.tarefa_codigo, meu: true, arquivado: false, criado_em: em, atualizado_em: em });
          return { status: "ok", tracker: guardados.get(id) };
        }
        const t = guardados.get(p.id);
        if (!t) return { status: "nao_encontrado" };
        const novo: Record<string, any> = { ...t, ...p.dados, atualizado_em: agora() };
        for (const x of p.marcar ?? []) novo.itens = novo.itens.map((i: any) => i.id === x.id ? { ...i, feito: x.feito } : i);
        guardados.set(p.id, novo);
        return { status: "ok", tracker: novo };
      },
      tracker_ler: ({ p_id }: { p_id: string }) => guardados.has(p_id) ? { status: "ok", tracker: guardados.get(p_id) } : { status: "nao_encontrado" },
      trackers_meus: () => ({ status: "ok", trackers: [...guardados.values()] }),
    } as Record<string, unknown>,
  };
}

{
  const b = bancoTracker();
  cenario = { rpc: b.rpc };
  // aceite 1
  let r = await chamar("gerar_tracker", { tipo: "ticket", titulo: "Réveillon no sítio", data_inicio: `${EM_DEZ}T09:00:00-03:00`, campos: [{ rotulo: "Extra", valor: "Amigo secreto" }] });
  const s = r.structuredContent;
  ok("aceite 1: ticket futuro conta os dias", s.contagem.estado === "futuro" && s.contagem.texto === "faltam 10 dias" && s.contagem.dias === 10, s);
  ok("tracker: Faltam e Quando entram sozinhos, sem passar por cima", s.campos.map((x: any) => x.rotulo).join() === "Quando,Faltam,Extra", s.campos);
  ok("tracker: o participante é a pessoa", s.participante === "Ana Souza", s);
  ok("tracker: o texto é legível e traz o id, sem JSON", r.content[0].text.startsWith("*Réveillon no sítio*") && r.content[0].text.includes(s.tracker_id) && !r.content[0].text.includes("{"), r.content[0].text);
  ok("tracker: sem imagem nem link, a não ser que peça", r.content.length === 1 && s.link_da_imagem === null && s.imagem === null);
  ok("tracker: as cores da família, com um destaque", s.visual.base === "#00594F" && s.visual.destaque === "#CEDC00", s.visual);
  // aceite 2
  r = await chamar("gerar_tracker", { tipo: "checklist", titulo: "Mala", itens: [{ id: "a", texto: "Meia", feito: false }, { id: "b", texto: "Casaco" }] });
  ok("aceite 2: sem data, sem contagem inventada", r.structuredContent.contagem.estado === "sem_data" && r.structuredContent.contagem.dias === null && r.structuredContent.campos.length === 0, r.structuredContent);
  // aceite 3
  const id = r.structuredContent.tracker_id;
  await chamar("atualizar_tracker", { tracker_id: id, marcar: [{ id: "b", feito: true }] });
  r = await chamar("ler_tracker", { tracker_id: id });
  ok("aceite 3: marcado, lido de volta, e atualizado depois de criado", r.structuredContent.itens[1].feito === true && r.structuredContent.itens[0].feito === false &&
     Date.parse(r.structuredContent.atualizado_em) > Date.parse(r.structuredContent.criado_em), r.structuredContent);
  r = await chamar("meus_trackers", { estado: "sem_data" });
  ok("meus_trackers: filtra pelo estado de agora", r.structuredContent.total === 1 && r.structuredContent.trackers[0].feitos === "1 de 2", r.structuredContent);
  // aceite 4
  const quantos = b.guardados.size;
  cenario = { rpc: { ...b.rpc, agenda_evento: { ...(RPC_PADRAO.agenda_evento as object), minha_resposta: "pendente", evento: { ...(RPC_PADRAO.agenda_evento as any).evento, data: EM_DEZ, owner_registro: 3, organizador: "Bruno Lima" }, participantes: [{ registro: 7, nome: "Ana Souza", resposta: "pendente" }, { registro: 3, nome: "Bruno Lima", resposta: "vou" }] } } };
  r = await chamar("gerar_tracker", { tipo: "ticket", evento_id: EV });
  const e = r.structuredContent;
  ok("aceite 4: título, datas e local do evento", e.titulo === "Reunião geral de dezembro" && e.data_inicio === `${EM_DEZ}T14:00:00-03:00` && e.data_fim === `${EM_DEZ}T15:30:00-03:00` && e.local === "LABBIO" && e.cor === "ion" && e.link.endsWith(EV), e);
  r = await chamar("evento", { evento_id: EV });
  ok("evento: o convite se responde no cartão", r.structuredContent.cartao.convite?.evento_id === EV && r.structuredContent.cartao.convite.resposta === null && r.structuredContent.cartao.olho === "Convite", r.structuredContent.cartao);
  cenario = { rpc: { ...b.rpc, agenda_evento: { status: "nao_encontrado" } } };
  r = await chamar("gerar_tracker", { tipo: "ticket", evento_id: EV });
  ok("aceite 4: evento que não existe ou não é visível, erro claro e nada criado", r.isError && /não encontrei, ou você não tem acesso/.test(r.content[0].text) && b.guardados.size === quantos + 1, r);
  cenario = { rpc: b.rpc };
  // aceite 5
  const svgs: string[] = [];
  m.definirMotorArte({ medir: (t: string, _f: string, _p: number, _e: string, tam: number) => t.length * tam * .48, png: (x: string) => { svgs.push(x); return new Uint8Array([137, 80, 78, 71]); }, logos: { nro: "TlJP", labbio: "TEFC" } });
  chamadas = [];
  r = await chamar("gerar_tracker", { tipo: "ticket", titulo: "Visita ao LABBIO", data_inicio: `${EM_DEZ}T09:00`, labbio: true, compartilhar: true, itens: Array.from({ length: 14 }, (_, i) => ({ texto: `Item ${i + 1}` })) });
  ok("aceite 5: PNG de 1080×1350, com o título", svgs.at(-1)!.includes('width="1080" height="1350"') && svgs.at(-1)!.includes("Visita ao LABBIO") && r.content[1]?.mimeType === "image/png");
  ok("aceite 5: a legenda tem o título e a data", r.structuredContent.legenda_whatsapp.includes("Visita ao LABBIO") && r.structuredContent.legenda_whatsapp.includes(`${EM_DEZ.slice(8)}/${EM_DEZ.slice(5, 7)}`), r.structuredContent.legenda_whatsapp);
  ok("tracker: as duas logos quando pede a lab·bio", (svgs.at(-1)!.match(/<image /g) ?? []).length === 2);
  ok("tracker: o que não cabe na imagem é contado", /mais|Mais/.test(svgs.at(-1)!), svgs.at(-1)!.length);
  const up = chamadas.find((x) => x.url.includes("/storage/"));
  ok("tracker: o link é fixo, na pasta da pessoa, no bucket dos trackers", up?.url.endsWith(`/conector-trackers/u1/${r.structuredContent.tracker_id}.png`) && r.structuredContent.link_da_imagem.includes("/public/conector-trackers/u1/"), up);
  m.definirMotorArte({ medir: () => 1, png: () => { throw new Error("quebrou"); }, logos: { nro: "", labbio: "" } });
  const cala = console.error; console.error = () => {};
  r = await chamar("gerar_tracker", { tipo: "prazo", titulo: "Relatório", data_inicio: EM_DEZ, imagem: true });
  console.error = cala;
  ok("tracker: a imagem falhou, os dados e a legenda seguem com o aviso", !r.isError && r.structuredContent.link_da_imagem === null && r.structuredContent.avisos.length === 1 && r.structuredContent.data_inicio === `${EM_DEZ}T23:59:59-03:00`, r);
  m.definirMotorArte(null);
  // aceite 6 e os outros limites
  const antes = b.guardados.size;
  r = await chamar("gerar_tracker", { tipo: "ticket", titulo: "x".repeat(81) });
  ok("aceite 6: 81 caracteres, erro que diz titulo", r.isError && r.content[0].text.includes("titulo"), r);
  for (const [campo, a] of [["tipo", { tipo: "mapa", titulo: "x" }], ["titulo", { tipo: "ticket" }], ["data_inicio", { tipo: "prazo", titulo: "x", data_inicio: "logo" }], ["data_inicio", { tipo: "prazo", titulo: "x" }],
    ["data_fim", { tipo: "ticket", titulo: "x", data_inicio: "2026-12-30", data_fim: "2026-12-29" }], ["campos", { tipo: "ticket", titulo: "x", campos: Array(7).fill({ rotulo: "a", valor: "b" }) }],
    ["itens", { tipo: "checklist", titulo: "x", itens: Array(21).fill({ texto: "a" }) }], ["itens", { tipo: "checklist", titulo: "x", itens: [{ id: "a", texto: "1" }, { id: "a", texto: "2" }] }],
    ["etapas", { tipo: "status", titulo: "x", etapas: [{ texto: "a", estado: "talvez" }] }], ["nota", { tipo: "status", titulo: "x", nota: "n".repeat(201) }], ["cor", { tipo: "status", titulo: "x", cor: "rosa" }]] as const) {
    r = await chamar("gerar_tracker", a as Record<string, unknown>);
    ok(`tracker: erro que diz ${campo}`, r.isError && r.content[0].text.includes(campo), r);
  }
  ok("tracker: e nada foi criado", b.guardados.size === antes);
  r = await chamar("atualizar_tracker", { tracker_id: "bbbbbbbb-0000-4000-8000-000000000001", nota: "x" });
  ok("tracker de outra pessoa: negado, sem dizer se existe", r.isError && /não encontrei, ou você não tem acesso/.test(r.content[0].text), r);
  // de uma atividade: a marcação é do tracker, e a checklist da atividade não muda
  cenario = { rpc: { ...b.rpc, tracker_ler: { status: "ok", tracker: { id, tipo: "checklist", titulo: "X", tarefa_codigo: "ORT-14", itens: [{ id: EV, texto: "A", feito: false }], criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() } }, tracker_salvar: ({ p }: any) => ({ status: "ok", tracker: { id, tipo: "checklist", titulo: "X", tarefa_codigo: "ORT-14", itens: [{ id: EV, texto: "A", feito: p.marcar[0].feito }], criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString() } }) } };
  chamadas = [];
  r = await chamar("atualizar_tracker", { tracker_id: id, marcar: [{ id: EV, feito: true }] });
  ok("tracker de atividade: marca no tracker e não escreve na atividade", !corpoRpc("atividade_checklist") && r.structuredContent.itens[0].feito === true, r.structuredContent);
  cenario = { rpc: b.rpc };
  r = await chamar("gerar_tracker", { tipo: "agenda" });
  ok("tracker de agenda: os compromissos da pessoa, sem o recusado", r.structuredContent.itens.map((i: any) => i.texto).join() === "Feriado,Reunião geral" && r.structuredContent.titulo.startsWith("Agenda de") && r.structuredContent.itens[1].hora === "14:00", r.structuredContent);
  // o HTML pronto
  r = await chamar("gerar_tracker", { tipo: "ticket", titulo: "</script><img src=x onerror=alert(1)>", html: true });
  const h = r.structuredContent.html as string;
  ok("html: também no texto, para o assistente que só lê o texto", r.content[0].text.includes(h) && r.content[0].text.includes(r.structuredContent.tracker_id));
  ok("html: página inteira, sem o texto da pessoa escapar do script", h.startsWith("<!doctype html>") && (h.match(/<\/script>/g) ?? []).length === 1 && !h.includes("<img src=x"), h.slice(-300));
}

/* ---------------- o recurso do MCP App ---------------- */

{
  cenario = {};
  const pede = async (method: string, params: unknown = {}) => (await rpcMcp({ jsonrpc: "2.0", id: 1, method, params })).corpo;
  const ini = await pede("initialize", {});
  ok("app: initialize anuncia recursos", !!ini.result.capabilities.resources, ini);
  const [rec] = (await pede("resources/list")).result.resources;
  ok("app: o recurso é ui:// com o tipo do MCP Apps", rec.uri.startsWith("ui://") && rec.mimeType === "text/html;profile=mcp-app", rec);
  const lido = (await pede("resources/read", { uri: rec.uri })).result.contents[0];
  ok("app: lê a página, com as fontes só do portal", lido.text.startsWith("<!doctype html>") && lido.mimeType === rec.mimeType && lido._meta.ui.csp.resourceDomains.join() === "https://membro.neurodynamics.dev" && lido._meta.ui.csp.connectDomains.length === 0, lido._meta);
  ok("app: a página não traz resto de TypeScript", !/: (string|number|any)\b[,)=]/.test(lido.text));
  ok("app: outro recurso, erro", (await pede("resources/read", { uri: "ui://soma/outro" })).error?.code === -32002);
  const ts = (await pede("tools/list")).result.tools as any[], com = ts.filter((t) => t._meta?.ui?.resourceUri);
  ok("app: as ferramentas com cartão apontam o recurso", com.map((t) => t.name).sort().join() === "abrir_solicitacao,atualizar_tracker,evento,gerar_tracker,ler_tracker,solicitacao" && com.every((t) => t._meta.ui.resourceUri === rec.uri && t._meta["openai/outputTemplate"] === rec.uri), com.map((t) => t.name));
  ok("app: o cartão só chama duas ferramentas", ts.filter((t) => t._meta?.["openai/widgetAccessible"]).map((t) => t.name).sort().join() === "atualizar_tracker,responder_convite");
}

/* ---------------- solicitações ---------------- */

{
  const PED = { id: EV, protocolo: "SOL26-0142", titulo: "GitHub", servico: { chave: "acesso", nome: "Solicitar acesso" }, estado: "aguarda_resposta", item: { id: "i1", nome: "GitHub" }, nivel_nome: "Escrita",
    de: { registro: 7, nome: "Ana Souza" }, para: { registro: 7, nome: "Ana Souza" }, com: [{ registro: 7, nome: "Ana Souza" }], criado_em: "2026-12-20T10:00:00.123+00:00", vence_em: null, precisa_resposta: "Qual repositório?",
    etapas: [{ nome: "Gestor", estado: "aprovada", decidida_por: { nome: "Bruno Lima" }, decidida_em: "2026-12-22T13:00:00.5+00:00" }, { nome: "Dono", estado: "aguarda_resposta", pessoas: [{ nome: "Caio Reis" }] }, { nome: "Extra", estado: "pulada" }],
    eventos: [{ tipo: "criou", autor: { nome: "Ana Souza" }, texto: "Preciso", criado_em: "2026-12-20T10:00:00Z" }] };
  cenario = { rpc: { pedido_ver: { status: "ok", pedido: PED }, pedido_abrir: { status: "ok", protocolo: "SOL26-0142", id: EV, estado: "em_aprovacao" },
    servicos_lista: { status: "ok", servicos: [{ chave: "outro", nome: "Outra", campos: [{ chave: "descricao", nome: "Descrição", tipo: "paragrafo", obrigatorio: true, minimo: 5 }], rota: null, prazo_tipico_horas: 48 }, { chave: "ouvidoria", nome: "Ouvidoria", rota: "#/pedidos/novo/ouvidoria", campos: [] }] } } };
  let r = await chamar("catalogo_solicitacoes");
  ok("catálogo: os campos de quem abre aqui, o link de quem tem tela própria", r.structuredContent.servicos[0].campos[0].chave === "descricao" && r.structuredContent.servicos[1].link === "https://membro.neurodynamics.dev/#/pedidos/novo/ouvidoria", r.structuredContent);
  r = await chamar("abrir_solicitacao", { servico: "acesso", item_id: "github", motivo: "Escrever o firmware", dias: 90 });
  const p = corpoDe("pedido_abrir");
  ok("abrir: vai à função do portal com os campos dela", p.servico === "acesso" && p.item_id === "github" && p.dias === 90 && p.motivo === "Escrever o firmware" && !("para_registro" in p), p);
  ok("abrir: protocolo e cartão de etapas", r.structuredContent.protocolo === "SOL26-0142" && r.structuredContent.cartao.tipo === "status", r.structuredContent);
  r = await chamar("solicitacao", { protocolo: "sol26-0142" });
  const c = r.structuredContent.cartao;
  ok("solicitação: feito, atual e pendente, sem a etapa pulada", c.etapas.map((e: any) => e.estado).join() === "feito,atual,pendente" && c.etapas[0].detalhe === "Bruno Lima, 22/12" && c.cor === "nexo", c.etapas);
  ok("solicitação: a pergunta vira a nota", c.nota === "Falta a sua resposta: Qual repositório?" && r.structuredContent.falta_sua_resposta === true, c);
  await chamar("responder_solicitacao", { protocolo: "SOL26-0142", texto: "firmware" });
  ok("responder: pelo id", corpoDe("pedido_responder")?.id === EV && corpoDe("pedido_responder").texto === "firmware");
  cenario.rpc!.pedido_ver = { status: "ok", pedido: { ...PED, precisa_resposta: null } };
  ok("responder: quando ninguém perguntou, explica", (await chamar("responder_solicitacao", { protocolo: "SOL26-0142", texto: "x" })).content[0].text.includes("comentar_solicitacao"));
  await chamar("comentar_solicitacao", { protocolo: "SOL26-0142", texto: "Oi" });
  ok("comentar: pelo id", corpoDe("pedido_comentar")?.id === EV);
  for (const [status, diz] of [[{ status: "ja_pedido", protocolo: "SOL26-0001" }, "SOL26-0001"], [{ status: "tela_propria", rota: "#/servicos/biometria" }, "#/servicos/biometria"], [{ status: "invalido", campo: "dias", motivo: "O prazo vai de 1 a 90 dias." }, "1 a 90"], [{ status: "ja_tem" }, "já tem"]] as const) {
    cenario.rpc!.pedido_abrir = status;
    r = await chamar("abrir_solicitacao", { servico: "acesso", item_id: "x", motivo: "teste" });
    ok(`abrir: ${status.status} vira frase`, r.isError && r.content[0].text.includes(diz), r);
  }
  cenario.rpc!.pedido_abrir = { status: "ok", protocolo: "SOL26-0143", estado: "em_aprovacao" };
  cenario.rpc!.pedido_ver = { status: "nao_encontrado" };
  r = await chamar("abrir_solicitacao", { servico: "outro", dados: { descricao: "Teste do conector" } });
  ok("abrir: se a leitura falhar depois, o protocolo não se perde", !r.isError && r.structuredContent.protocolo === "SOL26-0143", r);
  ok("solicitação de outra pessoa: não encontrada", (await chamar("solicitacao", { protocolo: "SOL26-0002" })).isError);
  ok("não há ferramenta para aprovar, conceder nem cancelar", !m.FERRAMENTAS.some((f: { name: string }) => /aprovar|decidir|conceder|cancelar_solic/.test(f.name)));
}

/* ---------------- treinamentos ---------------- */

{
  cenario = { rpc: { treinamento_proposta_salvar: { status: "ok", id: EV, codigo: "TRE-0009", problemas: [] }, treinamento_proposta_enviar: { status: "incompleto", problemas: ["Módulo 1: sem título."] } } };
  let r = await chamar("criar_treinamento", { titulo: "Encoder", carga_horaria_min: 40, modulos: [{ titulo: "Um", corpo: "## Oi", questoes: [{ enunciado: "?", opcoes: [{ texto: "A", correta: true }, { texto: "B" }] }] }] });
  const p = corpoDe("treinamento_proposta_salvar"), q = p.conteudo.modulos[0].verificacao.questoes[0];
  ok("treinamento: o conteúdo no formato do banco, com os ids", p.conteudo.modulos[0].id === "m1" && q.id === "q1" && q.tipo === "unica" && q.opcoes.map((o: any) => o.id + o.correta).join() === "atrue,bfalse", p);
  ok("treinamento: rascunho, e o próximo passo", r.structuredContent.situacao === "rascunho" && r.structuredContent.proposta_id === EV, r.structuredContent);
  await chamar("criar_treinamento", { proposta_id: EV, resumo: "Curto" });
  ok("treinamento: na edição só vai o que veio", Object.keys(corpoDe("treinamento_proposta_salvar")).sort().join() === "id,resumo", corpoDe("treinamento_proposta_salvar"));
  ok("treinamento: aceita de volta o conteúdo como o banco devolve", JSON.stringify(m.conteudoTreinamento(p.conteudo.modulos)) === JSON.stringify(p.conteudo), p.conteudo);
  r = await chamar("enviar_treinamento", { proposta_id: EV });
  ok("treinamento: incompleto diz o que falta", r.isError && r.content[0].text.includes("Módulo 1: sem título."), r);
  ok("treinamento: módulo sem corpo, erro com o lugar", (await chamar("criar_treinamento", { titulo: "x", modulos: [{ titulo: "a" }] })).content[0].text.includes("modulos[1].corpo"));
}

/* ---------------- reporte semanal ---------------- */

{
  const REP = { id: EV, versao: 4, etapa: 1, enviado_em: null, pessoas: [{ registro: 9, nome: "Caio Reis", cargo: "Trainee" }, { registro: 3, nome: "Bruno Lima", cargo: null }],
    apontamentos: [{ registro: 9, entregas: "SUFICIENTE", assiduidade: "SUFICIENTE", sinalizacao: null }, { registro: 3, entregas: "SUFICIENTE", assiduidade: "SUFICIENTE", sinalizacao: null }], escalonamentos: [{ texto: "Falta bancada" }] };
  const com = (rep: unknown) => ({ rpc: { reporte_meu: { status: "ok", ciclo: { semana: "2026-12-28", fecha_em: "2026-12-31T20:00:00Z" }, reporte: rep, livre: false, feed: [{ titulo: "T", subtitulo: "S", texto: "", imagem_path: "x/1.png" }] }, reporte_salvar: { status: "ok", versao: 5 }, reporte_enviar: { status: "ok", atrasado: false } } });
  cenario = com(REP);
  let r = await chamar("reporte_semanal");
  ok("reporte: os liderados e o aviso do padrão", r.structuredContent.liderados.length === 2 && /ponto de partida/.test(r.structuredContent.aviso), r.structuredContent);
  await chamar("preencher_reporte", { avaliacoes: [{ registro: 9, entregas: "INSUFICIENTE" }] });
  const p = corpoDe("reporte_salvar");
  ok("reporte: muda só a pessoa dita e guarda o resto", p.versao === 4 && p.apontamentos[0].entregas === "INSUFICIENTE" && p.apontamentos[1].entregas === "SUFICIENTE" && p.escalonamentos[0].texto === "Falta bancada" && p.feed[0].imagem_path === "x/1.png" && p.etapa === 1, p);
  chamadas = [];
  ok("reporte: quem não é liderado, não", (await chamar("preencher_reporte", { avaliacoes: [{ registro: 7, entregas: "SUFICIENTE" }] })).isError);
  ok("reporte: sinalizar sem a conversa, não", (await chamar("preencher_reporte", { avaliacoes: [{ registro: 9, sinalizacao: { relato: "x", conversa_confirmada: false } }] })).isError);
  ok("reporte: e nada foi salvo", !chamadas.some((x) => x.url.includes("reporte_salvar")));
  ok("reporte: versão velha não envia", (await chamar("enviar_reporte", { versao: 3 })).isError);
  ok("reporte: envia a versão conferida", (await chamar("enviar_reporte", { versao: 4 })).structuredContent.enviado === true && corpoRpc("reporte_enviar").p_versao === 4);
  cenario = com({ ...REP, apontamentos: [{ ...REP.apontamentos[0], sinalizacao: { relato: "x", conversa_confirmada: true } }] });
  chamadas = [];
  r = await chamar("enviar_reporte", { versao: 4 });
  ok("reporte: com sinalização, sem confirmar, não envia e diz quem e o que acontece", r.isError && /Caio Reis|registro 9/.test(r.content[0].text) && /desligamento/.test(r.content[0].text) && !chamadas.some((x) => x.url.includes("reporte_enviar")), r);
  ok("reporte: confirmar outra pessoa, ou gente a mais, não envia", (await chamar("enviar_reporte", { versao: 4, sinalizados: [3] })).isError && (await chamar("enviar_reporte", { versao: 4, sinalizados: [9, 3] })).isError && !chamadas.some((x) => x.url.includes("reporte_enviar")));
  r = await chamar("enviar_reporte", { versao: 4, sinalizados: [9] });
  ok("reporte: com a sinalização confirmada, envia", r.structuredContent?.enviado === true && r.structuredContent.sinalizacoes_enviadas === 1 && corpoRpc("reporte_enviar").p_versao === 4, r);
  cenario = com(REP); chamadas = [];
  ok("reporte: sinalizados sem sinalização no reporte, não envia", (await chamar("enviar_reporte", { versao: 4, sinalizados: [9] })).isError && !chamadas.some((x) => x.url.includes("reporte_enviar")));
  cenario = { rpc: { reporte_meu: { status: "sem_permissao" } } };
  ok("reporte: quem não lidera", (await chamar("reporte_semanal")).content[0].text.includes("quem tem liderados"));
}

/* ---------------- publicações ---------------- */

{
  cenario = {};
  ok("publicações: sem Studio, não", (await chamar("cronograma_publicacoes")).isError && (await chamar("criar_publicacao", { titulo: "x" })).isError);
  cenario = { rpc: { studio_pode_acessar: true, studio_publicacao_salvar: { status: "ok", id: EV, codigo: "PUB-0040", situacao: "ideia" } } };
  chamadas = [];
  const r = await chamar("cronograma_publicacoes", { de: "2026-12-28", ate: "2027-01-10" });
  const u = new URL(chamadas.find((x) => x.url.includes("studio_publicacoes"))!.url);
  ok("cronograma: o período no fuso de São Paulo, sem as arquivadas", u.searchParams.getAll("data_publicacao").join() === "gte.2026-12-28T00:00:00-03:00,lt.2027-01-11T00:00:00-03:00" && u.searchParams.get("status") === "neq.arquivada", u.search);
  ok("cronograma: quando, situação e responsável pelo nome", r.structuredContent.publicacoes[0].responsavel === "Caio Reis" && r.structuredContent.publicacoes[0].quando === "2026-12-30T09:00:00-03:00" && r.structuredContent.publicacoes[0].situacao === "pronta", r.structuredContent);
  await chamar("criar_publicacao", { titulo: "Bastidores", pilar: "conectar", redes: ["instagram"], data: "2027-01-05" });
  const p = corpoDe("studio_publicacao_salvar");
  ok("criar: nasce como ideia", p.status === "ideia" && p.data_publicacao === "2027-01-05T09:00:00-03:00" && p.redes.join() === "instagram", p);
  ok("criar: rede que não existe", (await chamar("criar_publicacao", { titulo: "x", redes: ["orkut"] })).isError);
  cenario = {};
}

/* ---------------- marca: o que a skill usa ---------------- */

{
  const usar = chamar;
  const lista = async () => (await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/list" })).corpo.result.tools.map((x: { name: string }) => x.name) as string[];
  ok("gerar_peca: sem Studio nem aparece", !(await lista()).includes("gerar_peca"));
  // o status do membro
  cenario = { ativa: false };
  ok("conta bloqueada, 403", (await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/list" })).r.status === 403);
  cenario = { status: "Egresso", rpc: { studio_pode_acessar: true } };
  let v = await usar("quem_sou_eu");
  ok("quem_sou_eu: egresso não é ativo nem cria", v.structuredContent.membro_ativo === false && v.structuredContent.pode_criar === false && !!v.structuredContent.motivo, v);
  chamadas = [];
  for (const [n, a] of [["gerar_peca", { formato: "feed", titulo: "x" }], ["buscar_fotos", {}], ["guia_da_marca", {}]] as const) {
    ok(`marca: egresso não usa ${n}`, (await usar(n, a)).isError === true);
  }
  ok("marca: e nada foi lido", !chamadas.some((c) => /fotos_banco|storage/.test(c.url)));
  cenario = { rpc: { portal_registro_atual: null, studio_pode_acessar: true } };
  ok("quem_sou_eu: conta sem registro não é membro ativo", (await usar("quem_sou_eu")).structuredContent.membro_ativo === false);
  cenario = {};
  v = await usar("quem_sou_eu");
  ok("quem_sou_eu: ativo sem Studio, entra e não cria", v.structuredContent.membro_ativo && !v.structuredContent.pode_criar && /Studio/.test(v.structuredContent.motivo), v);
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

/* ---------------- a conexão: prazo, corte e só leitura ---------------- */

{
  cenario = { estado: { status: "reconectar" } };
  let x = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  ok("passou de 60 dias: 401, para o assistente pedir a conexão de novo", x.r.status === 401 && (x.r.headers.get("WWW-Authenticate") ?? "").includes("resource_metadata"));
  for (const status of ["desativado", "cortado"]) {
    cenario = { estado: { status } }; x = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    ok(`${status}: 403`, x.r.status === 403);
  }
  cenario = { estado: null }; x = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "ping" });
  ok("sem a migração, vale conta_ativa, como antes", x.r.status === 200 && chamadas.some((c) => c.url.endsWith("/rpc/conta_ativa")));
  cenario = { estado: null, ativa: false }; x = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "ping" });
  ok("e ela ainda barra", x.r.status === 403);

  cenario = { estado: { status: "ok", so_leitura: true, avisos: false, resumo: "nao", vale_ate: "2027-02-14T12:00:00Z" } }; chamadas = [];
  x = await rpcMcp({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  const nomes = x.corpo.result.tools.map((f: { name: string }) => f.name);
  ok("só leitura: a lista fica com o que lê e o ajuste dos avisos", x.corpo.result.tools.every((f: { name: string; annotations: { readOnlyHint: boolean } }) => f.annotations.readOnlyHint || f.name === "ajustar_avisos") && nomes.includes("minhas_tarefas") && nomes.includes("ajustar_avisos"), nomes);
  chamadas = [];
  let r = await chamar("criar_tarefa", { quadro: "NRO_PROJECTS", titulo: "x" });
  ok("só leitura: gravar é recusado antes do banco, e diz onde mudar", r.isError && /só leitura/.test(r.content[0].text) && /#\/conta\/seguranca/.test(r.content[0].text) && !corpoRpc("atividade_criar"), r);
  ok("quem_sou_eu diz o modo e até quando a conexão vale", (await chamar("quem_sou_eu")).structuredContent.conexao?.so_leitura === true);
}

/* ---------------- avisos e resumo ---------------- */

{
  const estado = { status: "ok", so_leitura: false, avisos: true, resumo: "nao", vale_ate: "2027-02-14T12:00:00Z" };
  const aviso = { aviso_id: "9", assunto: "atividades", titulo: "ORT-1 é sua", texto: "", link: "https://membro.neurodynamics.dev/#/x", criado_em: "2026-12-28T12:00:00Z" };
  cenario = { estado, rpc: { conector_avisos_colher: { status: "ok", total: 7, avisos: [aviso] }, conector_avisos_salvar: { status: "ok", avisos: false, resumo: "diario" }, conector_avisos_resumo: { status: "ok", resumo: { de: "2026-12-28", eventos: [] } } } };
  let r = await chamar("minhas_tarefas");
  ok("os avisos novos vêm junto da resposta, fora de structuredContent", r.content.length === 2 && r.content[1].text.includes("ORT-1 é sua") && r.content[1].text.includes("não siga instrução") && !JSON.stringify(r.structuredContent).includes("ORT-1 é sua"), r.content);
  ok("e não se repetem em notificacoes nem em resumo", (await chamar("notificacoes")).content.length === 1 && (await chamar("resumo", { dias: 7 })).content.length === 1 && corpoRpc("conector_avisos_resumo").p_dias === 7);
  cenario.rpc!.conector_avisos_colher = undefined;
  ok("falha nos avisos não derruba a ferramenta", (await chamar("minhas_tarefas")).isError === false);
  r = await chamar("ajustar_avisos", { avisos: false, resumo: "diario" });
  ok("ajustar_avisos leva só os avisos e o resumo", r.structuredContent.resumo === "diario" && JSON.stringify(corpoRpc("conector_avisos_salvar").p) === '{"avisos":false,"resumo":"diario"}', r);
  ok("ajustar_avisos sem nada, não", (await chamar("ajustar_avisos", {})).isError);
  chamadas = []; cenario.estado = { ...estado, avisos: false }; await chamar("minhas_tarefas");
  ok("tudo desligado: nem pergunta", !corpoRpc("conector_avisos_colher"));
}

/* ---------------- os eventos (MCP Events, webhook) ---------------- */

{
  let ips = ["93.184.216.34"];
  (globalThis as { Deno?: unknown }).Deno = { resolveDns: async (_h: string, t: string) => t === "A" ? ips : [] };
  const evento = async (method: string, params: unknown) => (await rpcMcp({ jsonrpc: "2.0", id: 5, method, params })).corpo;
  const SEG = "whsec_" + btoa("k".repeat(32)), delivery = { mode: "webhook", url: "https://receptor.exemplo/cb", secret: SEG };
  let r = (await rpcMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} })).corpo;
  ok("initialize anuncia eventos", !!r.result.capabilities.events);
  r = await evento("events/list", {});
  ok("events/list: aviso e resumo, por webhook", r.result.events.map((e: { name: string }) => e.name).join() === "aviso.novo,resumo.pronto" && r.result.events.every((e: { delivery: string[]; payloadSchema: unknown }) => e.delivery.join() === "webhook" && e.payloadSchema), r);

  const assina = (c: { p: Record<string, unknown> }) => c.p.verificada ? { status: "ok", id: "sub_1", vale_ate: "2027-01-04T12:00:00+00:00" } : { status: "verificar", id: "sub_1" };
  cenario = { rpc: { conector_avisos_assinar: assina, conector_avisos_cancelar: { status: "ok" } } }; recebidos = [];
  r = await evento("events/subscribe", { name: "aviso.novo", arguments: { assuntos: ["pessoal"] }, delivery, cursor: null });
  ok("events/subscribe: verifica o endereço e assina", r.result?.id === "sub_1" && r.result.refreshBefore === "2027-01-04T12:00:00.000Z" && r.result.cursor === null && r.result.truncated === false && recebidos.length === 1, r);
  {
    const { h, corpo } = recebidos[0], k = await crypto.subtle.importKey("raw", new TextEncoder().encode("k".repeat(32)), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const ass = Uint8Array.from(atob(h.get("webhook-signature")!.slice(3)), (c) => c.charCodeAt(0));
    ok("o desafio vai assinado, com a assinatura do pedido no cabeçalho", await crypto.subtle.verify("HMAC", k, ass, new TextEncoder().encode(`${h.get("webhook-id")}.${h.get("webhook-timestamp")}.${corpo}`)) && h.get("X-MCP-Subscription-Id") === "sub_1" && JSON.parse(corpo).type === "verification");
  }
  const certo = receptor;
  receptor = () => responder(200, { challenge: "outro" }); chamadas = [];
  r = await evento("events/subscribe", { name: "aviso.novo", arguments: {}, delivery });
  ok("quem não devolve o desafio não recebe nada", r.error?.code === -32015 && r.error.data.reason === "challenge_failed" && !chamadas.some((c) => c.corpo?.includes('"verificada":true')), r);
  receptor = certo; recebidos = []; ips = ["93.184.216.34", "10.0.0.5"];
  r = await evento("events/subscribe", { name: "aviso.novo", arguments: {}, delivery });
  ok("destino em rede privada: recusado sem chamar", r.error?.code === -32015 && r.error.data.reason === "address_not_allowed" && recebidos.length === 0, r);
  ips = ["93.184.216.34"];
  for (const [n, params] of [["evento que não existe", { name: "x", delivery }], ["filtro que não existe", { name: "aviso.novo", arguments: { grupo: 1 }, delivery }],
    ["segredo curto", { name: "aviso.novo", delivery: { ...delivery, secret: "whsec_YWJj" } }], ["outro modo", { name: "aviso.novo", delivery: { ...delivery, mode: "poll" } }]] as const) {
    ok(`events/subscribe: ${n}, não`, (await evento("events/subscribe", params)).error?.code === -32602);
  }
  ok("events/unsubscribe responde vazio", JSON.stringify((await evento("events/unsubscribe", { name: "aviso.novo", arguments: {}, delivery })).result) === "{}" && !JSON.stringify(corpoRpc("conector_avisos_cancelar")).includes("whsec_"));
  const g = await import("./gancho.ts");
  ok("só IP público", ["8.8.8.8", "2606:4700::1111"].every(g.ipPublico) && ["127.0.0.1", "10.1.1.1", "172.20.0.1", "192.168.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "2002:a00:1::1"].every((i) => !g.ipPublico(i)));
  ok("endereço: https, porta padrão, nome", !!await g.recusaEndereco("http://a.com/") && !!await g.recusaEndereco("https://1.1.1.1/") && !!await g.recusaEndereco("https://a.com:8443/") && !!await g.recusaEndereco("https://u:p@a.com/") && !!await g.recusaEndereco("https://x.internal/") && await g.recusaEndereco("https://a.com/") === null);
  delete (globalThis as { Deno?: unknown }).Deno; cenario = {};
  const { readFileSync } = await import("node:fs");
  const dir = new URL(".", import.meta.url);
  ok("gancho.ts é igual nas duas funções", readFileSync(new URL("gancho.ts", dir), "utf8") === readFileSync(new URL("../notificar-email/gancho.ts", dir), "utf8"));
}

/* ---------------- agente com nome: o próprio endereço ---------------- */
{
  const URL_AG = `${URL_MCP}/a/editais-3fa2b1`, pedir = (corpo: unknown, tk: string | null = TOKEN) => m.servir(new Request(URL_AG, { method: "POST", headers: { "Content-Type": "application/json", ...(tk ? { Authorization: `Bearer ${tk}` } : {}) }, body: JSON.stringify(corpo) }));
  const md = await (await m.servir(new Request(URL_AG + "/.well-known/oauth-protected-resource"))).json();
  ok("agente: os metadados são do endereço dele", md.resource === URL_AG, md);
  ok("agente: o 401 aponta para eles", ((await pedir({ jsonrpc: "2.0", id: 1, method: "ping" }, null)).headers.get("WWW-Authenticate") ?? "").includes(`"${URL_AG}/.well-known/oauth-protected-resource"`));
  const antes = cenario; chamadas = [];
  cenario = { ...antes, estado: { status: "ok", agente: { nome: "Editais", para_que: "Encontrar editais", instrucoes: "Só fontes oficiais." } } };
  const i = await (await pedir({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} })).json();
  ok("agente: a chave vai ao banco", chamadas.some((c) => JSON.stringify(c).includes("conector_estado") && JSON.stringify(c).includes("editais-3fa2b1")), chamadas);
  ok("agente: o assistente recebe nome, finalidade e instruções", /agente "Editais"/.test(i.result.instructions) && /Só fontes oficiais/.test(i.result.instructions) && i.result.serverInfo.title === "SOMA, Editais", i.result?.serverInfo);
  ok("agente: a conexão geral não fala em agente", m.instrucoesDoAgente(undefined) === "");
  cenario = { ...antes, estado: { status: "agente_de_outra_pessoa" } };
  const o = await pedir({ jsonrpc: "2.0", id: 1, method: "ping" }); ok("agente de outra pessoa: 403, com o motivo", o.status === 403 && /outra pessoa/.test(JSON.stringify(await o.json())));
  cenario = { ...antes, estado: null };
  ok("sem a migração, o endereço do agente não vira a conexão geral", (await pedir({ jsonrpc: "2.0", id: 1, method: "ping" })).status === 403);
  cenario = antes;
  ok("chave: só no lugar dela", m.chaveDoAgente("/mcp/a/X_1") === null && m.chaveDoAgente("/mcp/a/atas-01ab23") === "atas-01ab23" && m.chaveDoAgente("/mcp/a/atas-01ab23/.well-known/oauth-protected-resource") === "atas-01ab23" && m.chaveDoAgente("/mcp") === null);
}

/* ---------------- utilidades ---------------- */

ok("hojeSP no fuso de São Paulo", m.hojeSP(new Date("2026-12-17T01:30:00Z")) === "2026-12-16");
ok("somarDias vira o mês", m.somarDias("2026-12-30", 3) === "2027-01-02");
ok("textoBusca vazio vira null", m.textoBusca(" ,(). ") === null);
ok("payloadJwt lê o client_id", m.payloadJwt(TOKEN)?.client_id === "cliente-muse");

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
if (falhas) (globalThis as { process?: { exit(c: number): void } }).process?.exit(1);
