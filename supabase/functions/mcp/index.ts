/* ============================================================
   mcp — o SOMA como conector de assistentes de IA (MCP)
   NeuroDynamics

   Um servidor MCP remoto (Streamable HTTP, sem estado) para o
   Muse, da Meta, ou qualquer outro cliente MCP com OAuth. A pessoa
   adiciona o conector com o endereço desta função, entra com a
   conta da NeuroDynamics e aprova o acesso na página de
   consentimento do portal (oauth/consent/). Daí em diante o
   assistente lê o que ELA lê no portal: as tarefas, a agenda, quem
   está no LABBIO, os colegas e o e-mail institucional deles.

   Quem decide o que cada pessoa vê é o banco, não esta função:
   toda leitura vai ao PostgREST COM O TOKEN DA PESSOA, então valem
   o RLS e a política conta_ativa de cada tabela. Não há chave de
   serviço aqui. As ferramentas só leem.

   O login é o servidor OAuth 2.1 do Supabase Auth (Authentication ›
   OAuth Server, com registro dinâmico de clientes). Esta função é o
   "resource server": publica os metadados do recurso (RFC 9728) e
   responde 401 com WWW-Authenticate a quem chega sem token.

   Rotas (o caminho chega como /mcp/...):
     GET  .../.well-known/oauth-protected-resource   metadados (sem login)
     GET  .../oauth-protected-resource               idem
     POST /mcp                                       JSON-RPC do MCP (com login)
     GET  /mcp, DELETE /mcp                          405: não há stream nem sessão

   Variáveis de ambiente (o Supabase injeta as duas):
     SUPABASE_URL, SUPABASE_ANON_KEY

   PUBLICAR com "Enforce JWT verification" DESLIGADO (verify_jwt =
   false): a descoberta do OAuth chega sem token e precisa receber o
   401 desta função, não o do gateway. A função confere o token ela
   mesma, no /auth/v1/user.

   ARQUIVO ÚNICO, como as outras funções: publica-se colando este
   arquivo no editor do painel. O mcp.test.ts lê as funções daqui.
   ============================================================ */

const env = (nome: string): string =>
  (globalThis as { Deno?: { env: { get(k: string): string | undefined } } })
    .Deno?.env.get(nome) ?? "";

const URL_BASE = env("SUPABASE_URL").replace(/\/+$/, "");
const CHAVE_ANON = env("SUPABASE_ANON_KEY");

export const VERSAO = "1.0.0";
/** As versões do protocolo MCP que este servidor fala, da mais nova à mais velha. */
export const PROTOCOLOS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
/** Status de membro que contam como "da equipe hoje" (o mesmo corte do banco). */
const STATUS_ATIVOS = ["Ativo", "Em pausa / avaliação"];
/** Quanto tempo depois do check-in a pessoa ainda conta como "no LABBIO" (o mesmo do portal). */
const HORAS_PRESENCA = 4;
const MAX_DIAS_AGENDA = 62;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Expose-Headers": "www-authenticate, mcp-protocol-version",
};

/* ---------------- endereços ---------------- */

export const urlRecurso = () => `${URL_BASE}/functions/v1/mcp`;
export const urlMetadados = () => `${urlRecurso()}/.well-known/oauth-protected-resource`;

export function metadadosRecurso() {
  return {
    resource: urlRecurso(),
    authorization_servers: [`${URL_BASE}/auth/v1`],
    bearer_methods_supported: ["header"],
    scopes_supported: ["openid", "email", "profile"],
    resource_name: "SOMA · NeuroDynamics",
    resource_documentation: "https://membro.neurodynamics.dev/",
  };
}

function json(corpo: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", ...extra },
  });
}

function naoAutorizado(motivo: string): Response {
  return json({ error: "invalid_token", error_description: motivo }, 401, {
    "WWW-Authenticate":
      `Bearer resource_metadata="${urlMetadados()}", error="invalid_token", error_description="${motivo}"`,
  });
}

/* ---------------- o banco, com o token da pessoa ---------------- */

export class ErroBanco extends Error {
  status: number;
  corpo: string;
  constructor(status: number, corpo: string) {
    super(`banco (${status}): ${corpo.slice(0, 300)}`);
    this.status = status;
    this.corpo = corpo;
  }
}

export interface Conexao { token: string; }

async function rest<T>(cx: Conexao, caminho: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${URL_BASE}/rest/v1/${caminho}`, {
    ...init,
    headers: {
      apikey: CHAVE_ANON,
      Authorization: `Bearer ${cx.token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers ?? {}),
    },
  });
  const texto = await r.text();
  if (!r.ok) throw new ErroBanco(r.status, texto);
  return (texto ? JSON.parse(texto) : null) as T;
}

const ler = <T>(cx: Conexao, caminho: string) => rest<T[]>(cx, caminho);
const rpc = <T>(cx: Conexao, nome: string, args: Record<string, unknown> = {}) =>
  rest<T>(cx, `rpc/${nome}`, { method: "POST", body: JSON.stringify(args) });

/** A função ou a coluna não existe no banco (migração que falta). */
const faltaNoBanco = (e: unknown) =>
  e instanceof ErroBanco && (e.status === 404 || /PGRST202|PGRST204|42703|42883/.test(e.corpo));

/* ---------------- quem está chamando ---------------- */

export interface Pessoa {
  token: string;
  usuario: string;        // auth.users.id
  email: string | null;
  cliente: string | null; // client_id do OAuth, quando o token veio de um conector
}

/** Lê o payload do JWT sem conferir a assinatura (quem confere é o /auth/v1/user). */
export function payloadJwt(token: string): Record<string, unknown> | null {
  const partes = token.split(".");
  if (partes.length !== 3) return null;
  try {
    const b64 = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export async function identificar(req: Request): Promise<Pessoa | Response> {
  const cabecalho = req.headers.get("Authorization") ?? "";
  const token = cabecalho.replace(/^Bearer\s+/i, "").trim();
  if (!token || token === cabecalho) return naoAutorizado("Entre com a conta da NeuroDynamics.");
  const carga = payloadJwt(token);
  if (!carga || carga.role !== "authenticated") return naoAutorizado("Token inválido.");

  const r = await fetch(`${URL_BASE}/auth/v1/user`, {
    headers: { apikey: CHAVE_ANON, Authorization: `Bearer ${token}` },
  });
  if (!r.ok) return naoAutorizado("Sessão expirada ou revogada. Conecte de novo.");
  const u = await r.json() as { id?: string; email?: string };
  if (!u.id) return naoAutorizado("Token inválido.");
  return {
    token,
    usuario: u.id,
    email: u.email ?? null,
    cliente: typeof carga.client_id === "string" ? carga.client_id : null,
  };
}

/* ---------------- utilidades das ferramentas ---------------- */

export class ErroFerramenta extends Error {}

/** A data de hoje em São Paulo, AAAA-MM-DD. */
export function hojeSP(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(agora);
}

export function somarDias(iso: string, dias: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function dataValida(v: unknown, campo: string): string | null {
  if (v == null || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v + "T00:00:00Z"))) {
    throw new ErroFerramenta(`${campo} deve ser uma data AAAA-MM-DD.`);
  }
  return v;
}

function inteiro(v: unknown, padrao: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  if (!Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/** Texto seguro para um filtro ilike do PostgREST (sem os caracteres da sintaxe). */
export function textoBusca(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/[%*,()."\\:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return t || null;
}

const enc = encodeURIComponent;

interface Membro {
  registro: number;
  nome: string;
  cargo: string | null;
  departamento: string | null;
  status: string | null;
  grupos: string[] | null;
  gestor_registro: number | null;
  email_nro: string | null;
}

const COLUNAS_MEMBRO = "registro,nome,cargo,departamento,status,grupos,gestor_registro,email_nro";

async function membrosPorRegistro(cx: Conexao, registros: number[]): Promise<Map<number, Membro>> {
  const unicos = [...new Set(registros.filter((r) => Number.isInteger(r)))];
  if (!unicos.length) return new Map();
  const linhas = await ler<Membro>(cx, `membros?select=${COLUNAS_MEMBRO}&registro=in.(${unicos.join(",")})`);
  return new Map(linhas.map((m) => [m.registro, m]));
}

const nomeDe = (mapa: Map<number, Membro>, reg: number | null) =>
  reg == null ? null : mapa.get(reg)?.nome ?? `Registro ${reg}`;

async function meuRegistro(cx: Conexao): Promise<number | null> {
  const r = await rpc<number | null>(cx, "portal_registro_atual");
  return typeof r === "number" ? r : null;
}

/* ---------------- as ferramentas ---------------- */

type Args = Record<string, unknown>;

interface Ferramenta {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  rodar: (cx: Conexao, args: Args, pessoa: Pessoa) => Promise<unknown>;
}

const SO_LEITURA = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const STATUS_TAREFA = ["backlog", "a_fazer", "fazendo", "revisao", "concluida"];
const COLUNAS_TAREFA = "codigo,titulo,status,prioridade,prazo,responsavel,grupo_id,sinalizada,atualizado_em";

interface Tarefa {
  codigo: string; titulo: string; status: string; prioridade: string; prazo: string | null;
  responsavel: number | null; grupo_id: number; sinalizada: boolean; atualizado_em: string;
  descricao?: string | null; pessoas?: number[] | null; [k: string]: unknown;
}

async function nomesDosGrupos(cx: Conexao, ids: number[]): Promise<Map<number, string>> {
  const unicos = [...new Set(ids.filter((i) => Number.isInteger(i)))];
  if (!unicos.length) return new Map();
  try {
    const gs = await ler<{ id: number; nome: string }>(cx, `grupos?select=id,nome&id=in.(${unicos.join(",")})`);
    return new Map(gs.map((g) => [g.id, g.nome]));
  } catch {
    return new Map();
  }
}

async function enfeitarTarefas(cx: Conexao, ts: Tarefa[]) {
  const [pessoas, grupos] = await Promise.all([
    membrosPorRegistro(cx, ts.flatMap((t) => [t.responsavel ?? NaN, ...(t.pessoas ?? [])])),
    nomesDosGrupos(cx, ts.map((t) => t.grupo_id)),
  ]);
  const hoje = hojeSP();
  return ts.map((t) => ({
    codigo: t.codigo,
    titulo: t.titulo,
    status: t.status,
    prioridade: t.prioridade,
    prazo: t.prazo,
    atrasada: !!t.prazo && t.status !== "concluida" && String(t.prazo).slice(0, 10) < hoje,
    responsavel: nomeDe(pessoas, t.responsavel),
    ...(t.pessoas?.length ? { incluidos: t.pessoas.map((r) => nomeDe(pessoas, r)) } : {}),
    quadro: grupos.get(t.grupo_id) ?? null,
    sinalizada: t.sinalizada,
    ...(t.descricao !== undefined ? { descricao: t.descricao } : {}),
    link: `https://membro.neurodynamics.dev/#/atividades/card/${enc(t.codigo)}`,
  }));
}

const ordenarPorPrazo = (a: Tarefa, b: Tarefa) =>
  (a.prazo ? 0 : 1) - (b.prazo ? 0 : 1) || String(a.prazo ?? "").localeCompare(String(b.prazo ?? "")) ||
  String(a.codigo).localeCompare(String(b.codigo));

export const FERRAMENTAS: Ferramenta[] = [
  {
    name: "quem_sou_eu",
    title: "Quem sou eu no SOMA",
    description:
      "A conta conectada: nome, registro, cargo, departamento, e-mail institucional, papéis no SOMA e gestor. " +
      "Use para saber de quem são 'minhas tarefas' e 'minha agenda'.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    rodar: async (cx, _a, pessoa) => {
      const [reg, papeis] = await Promise.all([
        meuRegistro(cx),
        rpc<string[]>(cx, "papeis_atuais").catch(() => []),
      ]);
      const mapa = reg != null ? await membrosPorRegistro(cx, [reg]) : new Map<number, Membro>();
      const eu = reg != null ? mapa.get(reg) : undefined;
      const gestor = eu?.gestor_registro != null ? await membrosPorRegistro(cx, [eu.gestor_registro]) : new Map();
      return {
        email_da_conta: pessoa.email,
        registro: reg,
        nome: eu?.nome ?? null,
        cargo: eu?.cargo ?? null,
        departamento: eu?.departamento ?? null,
        status: eu?.status ?? null,
        email_nro: eu?.email_nro ?? null,
        gestor: eu?.gestor_registro != null ? nomeDe(gestor, eu.gestor_registro) : null,
        papeis: Array.isArray(papeis) ? papeis : [],
        hoje: hojeSP(),
        fuso: "America/Sao_Paulo",
      };
    },
  },
  {
    name: "minhas_tarefas",
    title: "Minhas tarefas",
    description:
      "As tarefas abertas em que a pessoa conectada é responsável ou foi incluída, das que vencem primeiro às sem prazo. " +
      "Status: backlog, a_fazer, fazendo, revisao. Inclui o link de cada cartão no portal.",
    inputSchema: {
      type: "object",
      properties: {
        incluir_backlog: { type: "boolean", description: "Inclui as do backlog (padrão: não)." },
        limite: { type: "integer", minimum: 1, maximum: 100, description: "Padrão 30." },
      },
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const eu = await meuRegistro(cx);
      if (eu == null) throw new ErroFerramenta("Esta conta não está ligada a um registro de membro.");
      const limite = inteiro(a.limite, 30, 1, 100);
      const base = `atividades?select=${COLUNAS_TAREFA},pessoas&status=neq.concluida&arquivada=eq.false` +
        (a.incluir_backlog ? "" : "&status=neq.backlog") + "&limit=200";
      let ts: Tarefa[];
      try {
        ts = await ler<Tarefa>(cx, `${base}&or=(responsavel.eq.${eu},pessoas.cs.%7B${eu}%7D)`);
      } catch (e) {
        if (!faltaNoBanco(e)) throw e;
        // sem a 2.17.0 não há a coluna das pessoas: só as de responsável
        ts = await ler<Tarefa>(cx, base.replace(",pessoas", "") + `&responsavel=eq.${eu}`);
      }
      ts.sort(ordenarPorPrazo);
      return { total: ts.length, tarefas: await enfeitarTarefas(cx, ts.slice(0, limite)) };
    },
  },
  {
    name: "buscar_tarefas",
    title: "Buscar tarefas",
    description:
      "Busca tarefas nos quadros que a pessoa conectada pode ver, por texto no título ou no código (ex.: ORT-14), " +
      "status, responsável (registro) ou prazo até uma data.",
    inputSchema: {
      type: "object",
      properties: {
        texto: { type: "string", description: "Parte do título ou do código." },
        status: { type: "string", enum: STATUS_TAREFA },
        responsavel: { type: "integer", description: "Registro do responsável (veja a ferramenta colegas)." },
        prazo_ate: { type: "string", description: "Só as com prazo até esta data (AAAA-MM-DD)." },
        incluir_concluidas: { type: "boolean", description: "Padrão: não." },
        limite: { type: "integer", minimum: 1, maximum: 100, description: "Padrão 30." },
      },
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const limite = inteiro(a.limite, 30, 1, 100);
      const filtros = ["arquivada=eq.false"];
      const texto = textoBusca(a.texto);
      if (texto) filtros.push(`or=(titulo.ilike.*${enc(texto)}*,codigo.ilike.*${enc(texto)}*)`);
      if (a.status != null) {
        if (!STATUS_TAREFA.includes(String(a.status))) throw new ErroFerramenta("status inválido.");
        filtros.push(`status=eq.${a.status}`);
      } else if (!a.incluir_concluidas) filtros.push("status=neq.concluida");
      if (a.responsavel != null) filtros.push(`responsavel=eq.${inteiro(a.responsavel, 0, 0, 1e9)}`);
      const ate = dataValida(a.prazo_ate, "prazo_ate");
      if (ate) filtros.push(`prazo=lte.${ate}`);
      const ts = await ler<Tarefa>(cx,
        `atividades?select=${COLUNAS_TAREFA}&${filtros.join("&")}&order=prazo.asc.nullslast,codigo.asc&limit=${limite}`);
      return { total: ts.length, tarefas: await enfeitarTarefas(cx, ts) };
    },
  },
  {
    name: "tarefa",
    title: "Detalhe de uma tarefa",
    description: "Uma tarefa pelo código (ex.: ORT-14): descrição, status, prazo, responsável, incluídos e os últimos comentários.",
    inputSchema: {
      type: "object",
      properties: { codigo: { type: "string", description: "O código do cartão, ex.: ORT-14." } },
      required: ["codigo"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const codigo = String(a.codigo ?? "").trim().toUpperCase();
      if (!/^[A-Z0-9_]+-\d+$/.test(codigo)) throw new ErroFerramenta("Código no formato SIGLA-NÚMERO, ex.: ORT-14.");
      let ts: (Tarefa & { id: string; estimativa_h: number | null; criado_em: string })[];
      const sel = `id,${COLUNAS_TAREFA},descricao,estimativa_h,criado_em,concluida_em`;
      try {
        ts = await ler(cx, `atividades?select=${sel},pessoas&codigo=eq.${enc(codigo)}&limit=1`);
      } catch (e) {
        if (!faltaNoBanco(e)) throw e;
        ts = await ler(cx, `atividades?select=${sel}&codigo=eq.${enc(codigo)}&limit=1`);
      }
      if (!ts.length) throw new ErroFerramenta(`Não achei a tarefa ${codigo}, ou ela está num quadro que você não vê.`);
      const t = ts[0];
      const [cartao] = await enfeitarTarefas(cx, [t]);
      let comentarios: unknown[] = [];
      try {
        const cs = await ler<{ registro: number | null; corpo: string; criado_em: string }>(cx,
          `atividade_comentarios?select=registro,corpo,criado_em&atividade_id=eq.${t.id}&order=criado_em.desc&limit=10`);
        const autores = await membrosPorRegistro(cx, cs.map((c) => c.registro ?? NaN));
        comentarios = cs.map((c) => ({ autor: nomeDe(autores, c.registro), em: c.criado_em, texto: c.corpo }));
      } catch { /* sem comentários legíveis: segue sem eles */ }
      return { ...cartao, estimativa_h: t.estimativa_h, criada_em: t.criado_em, comentarios };
    },
  },
  {
    name: "agenda",
    title: "Agenda",
    description:
      "A agenda do SOMA como a pessoa conectada vê no portal: eventos (com convidados, local e Meet), marcos, ausências, " +
      "entrevistas e prazos. Padrão: de hoje a 7 dias. Datas em AAAA-MM-DD, horários de São Paulo.",
    inputSchema: {
      type: "object",
      properties: {
        de: { type: "string", description: "Primeiro dia (AAAA-MM-DD). Padrão: hoje." },
        ate: { type: "string", description: "Último dia (AAAA-MM-DD). Padrão: de + 7 dias. No máximo 62 dias." },
        so_meus: { type: "boolean", description: "Só os eventos de que a pessoa é dona ou convidada." },
      },
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const de = dataValida(a.de, "de") ?? hojeSP();
      const ate = dataValida(a.ate, "ate") ?? somarDias(de, 7);
      if (ate < de) throw new ErroFerramenta("ate vem antes de de.");
      if (ate > somarDias(de, MAX_DIAS_AGENDA)) throw new ErroFerramenta(`No máximo ${MAX_DIAS_AGENDA} dias por consulta.`);
      const itens = await rpc<Record<string, unknown>[]>(cx, "agenda_itens", { p_de: de, p_ate: ate }) ?? [];
      const meus = (i: Record<string, unknown>) => i.sou_dono === true || i.sou_convidado === true;
      const lista = itens
        .filter((i) => !a.so_meus || meus(i))
        .filter((i) => i.minha_resposta !== "nao" || !a.so_meus)
        .sort((x, y) => String(x.data_inicio).localeCompare(String(y.data_inicio)) ||
          String(x.hora_inicio ?? "").localeCompare(String(y.hora_inicio ?? "")));
      return {
        de, ate, total: lista.length,
        itens: lista.map((i) => ({
          titulo: i.titulo,
          origem: i.origem,
          tipo: i.tipo ?? null,
          data_inicio: i.data_inicio,
          data_fim: i.data_fim ?? null,
          hora_inicio: i.hora_inicio ? String(i.hora_inicio).slice(0, 5) : null,
          hora_fim: i.hora_fim ? String(i.hora_fim).slice(0, 5) : null,
          dia_inteiro: !!i.dia_inteiro,
          local: i.local ?? null,
          meet_url: i.meet_url ?? null,
          grupo: i.grupo ?? null,
          sou_dono: !!i.sou_dono,
          sou_convidado: !!i.sou_convidado,
          minha_resposta: i.minha_resposta ?? null,
          confirmados: i.confirmados ?? null,
          convidados: i.convidados ?? null,
        })),
      };
    },
  },
  {
    name: "quem_esta_no_lab",
    title: "Quem está no LABBIO",
    description:
      `Quem fez check-in no LABBIO nas últimas ${HORAS_PRESENCA} horas (o mesmo critério do portal), com o horário, ` +
      "e o status do dia que cada um deixou (onde está, não perturbe).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    rodar: async (cx) => {
      const desde = new Date(Date.now() - HORAS_PRESENCA * 36e5).toISOString();
      const [checkins, status] = await Promise.all([
        ler<{ registro: number; registrado_em: string }>(cx,
          `presencas?select=registro,registrado_em&registrado_em=gte.${enc(desde)}&order=registrado_em.desc&limit=200`),
        ler<{ registro: number; tipo: string | null; local: string | null; definido_em: string | null }>(cx,
          "status_membro?select=registro,tipo,local,definido_em").catch(() => []),
      ]);
      const ultimo = new Map<number, string>();
      for (const c of checkins) if (!ultimo.has(c.registro)) ultimo.set(c.registro, c.registrado_em);
      const regs = [...ultimo.keys()];
      const mapa = await membrosPorRegistro(cx, [...regs, ...status.map((s) => s.registro)]);
      const st = new Map(status.map((s) => [s.registro, s]));
      return {
        agora: new Date().toISOString(),
        no_labbio: regs.length,
        pessoas: regs.map((r) => ({
          nome: nomeDe(mapa, r),
          registro: r,
          checkin_em: ultimo.get(r),
          ...(st.get(r) ? { status: st.get(r)!.tipo, local: st.get(r)!.local } : {}),
        })),
        status_do_dia: status.filter((s) => !ultimo.has(s.registro)).map((s) => ({
          nome: nomeDe(mapa, s.registro), registro: s.registro, status: s.tipo, local: s.local, definido_em: s.definido_em,
        })),
      };
    },
  },
  {
    name: "placar_labbio",
    title: "Placar do LABBIO",
    description:
      "O ranking do mês (dias com check-in no LABBIO) e as sequências em dias úteis, com a posição da pessoa conectada.",
    inputSchema: {
      type: "object",
      properties: { limite: { type: "integer", minimum: 1, maximum: 50, description: "Padrão 10." } },
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const p = await rpc<Record<string, unknown> | null>(cx, "labbio_placar", { p_limite: inteiro(a.limite, 10, 1, 50) });
      if (!p) return { ranking: [], sequencias: [] };
      const linhas = [...((p.ranking as { registro: number }[]) ?? []), ...((p.sequencias as { registro: number }[]) ?? [])];
      const mapa = await membrosPorRegistro(cx, linhas.map((l) => l.registro));
      const comNome = (l: Record<string, unknown>) => ({ ...l, nome: l.nome ?? nomeDe(mapa, l.registro as number) });
      return {
        ...p,
        ranking: ((p.ranking as Record<string, unknown>[]) ?? []).map(comNome),
        sequencias: ((p.sequencias as Record<string, unknown>[]) ?? []).map(comNome),
      };
    },
  },
  {
    name: "colegas",
    title: "Colegas e e-mails",
    description:
      "A equipe da NeuroDynamics que a pessoa conectada vê no portal: nome, registro, cargo, departamento, grupos, gestor " +
      "e e-mail institucional (@neurodynamics). Filtre por nome, cargo, departamento ou grupo. Só e-mail institucional: " +
      "e-mail pessoal e telefone não saem por aqui.",
    inputSchema: {
      type: "object",
      properties: {
        busca: { type: "string", description: "Parte do nome, cargo, departamento ou e-mail." },
        grupo: { type: "string", description: "Só quem está neste grupo (parte do nome do grupo)." },
        incluir_inativos: { type: "boolean", description: "Inclui desligados, egressos e sob demanda (padrão: não)." },
        limite: { type: "integer", minimum: 1, maximum: 300, description: "Padrão 100." },
      },
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const limite = inteiro(a.limite, 100, 1, 300);
      const filtros: string[] = [];
      if (!a.incluir_inativos) filtros.push(`status=in.(${STATUS_ATIVOS.map((s) => `"${s}"`).map(enc).join(",")})`);
      const busca = textoBusca(a.busca);
      if (busca) {
        const b = enc(busca);
        filtros.push(`or=(nome.ilike.*${b}*,cargo.ilike.*${b}*,departamento.ilike.*${b}*,email_nro.ilike.*${b}*)`);
      }
      let ms = await ler<Membro>(cx,
        `membros?select=${COLUNAS_MEMBRO}${filtros.length ? "&" + filtros.join("&") : ""}&order=nome.asc&limit=500`);
      const grupo = textoBusca(a.grupo)?.toLowerCase();
      if (grupo) {
        ms = ms.filter((m) => (Array.isArray(m.grupos) ? m.grupos : []).some((g) => String(g).toLowerCase().includes(grupo)));
      }
      const conhecidos = new Map(ms.map((m) => [m.registro, m] as [number, Membro]));
      const faltam = ms.map((m) => m.gestor_registro ?? NaN).filter((r) => !conhecidos.has(r));
      const todos = new Map([...conhecidos, ...await membrosPorRegistro(cx, faltam)]);
      return {
        total: ms.length,
        colegas: ms.slice(0, limite).map((m) => ({
          nome: m.nome,
          registro: m.registro,
          cargo: m.cargo,
          departamento: m.departamento,
          status: m.status,
          grupos: m.grupos,
          gestor: nomeDe(todos, m.gestor_registro),
          email_nro: m.email_nro,
        })),
      };
    },
  },
];

/* ---------------- o protocolo (JSON-RPC 2.0) ---------------- */

interface Pedido { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown>; }

const INSTRUCOES =
  "SOMA é a plataforma interna da NeuroDynamics. Estas ferramentas leem, com a permissão da pessoa conectada, " +
  "as tarefas (Atividades), a agenda, quem está no LABBIO e a equipe com o e-mail institucional. Datas em " +
  "AAAA-MM-DD, fuso America/Sao_Paulo. Use quem_sou_eu para saber quem é a pessoa e qual é o dia de hoje. " +
  "São dados internos: não os repasse para fora da conversa sem a pessoa pedir.";

export function negociarProtocolo(pedida: unknown): string {
  return typeof pedida === "string" && PROTOCOLOS.includes(pedida) ? pedida : PROTOCOLOS[0];
}

function erro(id: Pedido["id"], code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

/** Responde um pedido JSON-RPC. Notificação (sem id) devolve null. */
export async function atender(p: Pedido, pessoa: Pessoa): Promise<Record<string, unknown> | null> {
  if (!p || typeof p !== "object" || p.jsonrpc !== "2.0" || typeof p.method !== "string") {
    return erro(p?.id, -32600, "Pedido JSON-RPC inválido.");
  }
  const notificacao = p.id === undefined;
  if (notificacao) return null; // notifications/initialized, cancelled… nada a responder

  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: p.id, result });
  switch (p.method) {
    case "initialize":
      return ok({
        protocolVersion: negociarProtocolo(p.params?.protocolVersion),
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "soma", title: "SOMA · NeuroDynamics", version: VERSAO },
        instructions: INSTRUCOES,
      });
    case "ping":
      return ok({});
    case "tools/list":
      return ok({
        tools: FERRAMENTAS.map(({ name, title, description, inputSchema }) =>
          ({ name, title, description, inputSchema, annotations: { title, ...SO_LEITURA } })),
      });
    case "tools/call": {
      const nome = p.params?.name;
      const f = FERRAMENTAS.find((x) => x.name === nome);
      if (!f) return erro(p.id, -32602, `Ferramenta desconhecida: ${String(nome)}`);
      const args = (p.params?.arguments ?? {}) as Args;
      if (typeof args !== "object" || Array.isArray(args)) return erro(p.id, -32602, "arguments deve ser um objeto.");
      try {
        const dados = await f.rodar({ token: pessoa.token }, args, pessoa);
        return ok({
          content: [{ type: "text", text: JSON.stringify(dados, null, 1) }],
          structuredContent: dados && typeof dados === "object" && !Array.isArray(dados) ? dados : { dados },
          isError: false,
        });
      } catch (e) {
        const msg = e instanceof ErroFerramenta ? e.message
          : e instanceof ErroBanco && (e.status === 401 || e.status === 403)
          ? "O SOMA recusou a leitura para esta conta."
          : e instanceof ErroBanco && faltaNoBanco(e)
          ? "Esta parte do SOMA ainda não existe neste banco (migração pendente)."
          : "Falha ao ler o SOMA. Tente de novo em instantes.";
        if (!(e instanceof ErroFerramenta)) console.error(`[mcp] ${f.name}:`, e);
        return ok({ content: [{ type: "text", text: msg }], isError: true });
      }
    }
    case "resources/list":
      return ok({ resources: [] });
    case "prompts/list":
      return ok({ prompts: [] });
    default:
      return erro(p.id, -32601, `Método não suportado: ${p.method}`);
  }
}

/* ---------------- a porta HTTP ---------------- */

export async function servir(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const caminho = url.pathname.replace(/\/+$/, "");

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  if (/\/(\.well-known\/)?oauth-protected-resource(\/.*)?$/.test(caminho)) {
    if (req.method !== "GET") return json({ error: "método não permitido" }, 405, { Allow: "GET" });
    return json(metadadosRecurso(), 200, { "Cache-Control": "public, max-age=3600" });
  }

  if (req.method !== "POST") {
    // sem stream do servidor (GET) e sem sessão para encerrar (DELETE)
    return json({ error: "Use POST com JSON-RPC." }, 405, { Allow: "POST, OPTIONS" });
  }

  const pessoa = await identificar(req);
  if (pessoa instanceof Response) return pessoa;

  // conta bloqueada (desligado, egresso, sob demanda), quiosque ou gestor externo do LABBIO: nada
  try {
    const ativa = await rpc<boolean>({ token: pessoa.token }, "conta_ativa");
    if (ativa === false) {
      return json(erro(null, -32001, "Esta conta não tem acesso ao SOMA pelo conector."), 403);
    }
  } catch (e) {
    if (!faltaNoBanco(e)) {
      console.error("[mcp] conta_ativa:", e);
      return json(erro(null, -32603, "Não foi possível conferir a conta."), 502);
    }
  }

  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return json(erro(null, -32700, "JSON inválido."), 400);
  }

  const lote = Array.isArray(corpo);
  const pedidos = (lote ? corpo : [corpo]) as Pedido[];
  if (!pedidos.length) return json(erro(null, -32600, "Lote vazio."), 400);
  const respostas = (await Promise.all(pedidos.map((p) => atender(p, pessoa)))).filter((r) => r !== null);
  if (!respostas.length) return new Response(null, { status: 202, headers: CORS });

  const iniciou = pedidos.find((p) => p?.method === "initialize");
  const extra: Record<string, string> = iniciou
    ? { "MCP-Protocol-Version": negociarProtocolo(iniciou.params?.protocolVersion) } : {};
  return json(lote ? respostas : respostas[0], 200, extra);
}

(globalThis as { Deno?: { serve?: (h: (r: Request) => Promise<Response>) => void } }).Deno?.serve?.(servir);
