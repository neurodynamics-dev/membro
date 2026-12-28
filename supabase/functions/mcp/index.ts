/* ============================================================
   mcp — o SOMA como conector de assistentes de IA (MCP)
   NeuroDynamics

   Um servidor MCP remoto (Streamable HTTP, sem estado) para o
   Muse, da Meta, ou qualquer outro cliente MCP com OAuth. A pessoa
   adiciona o conector com o endereço desta função, entra com a
   conta da NeuroDynamics e aprova o acesso na página de
   consentimento do portal (oauth/consent/). Daí em diante o
   assistente lê o que ELA lê no portal: as tarefas, a agenda, quem
   está no LABBIO, os colegas e o e-mail institucional deles. E faz
   o que ELA faz no portal: cria e edita tarefas, comenta, marca
   eventos, responde convites, põe ausência e status do dia.
   A Liderança também manda avisos por e-mail (no modelo do Full
   mailer), e quem entra no Studio gera artes de convite e
   comunicado para os grupos de WhatsApp.

   Quem decide o que cada pessoa vê e faz é o banco, não esta
   função: toda leitura e escrita vai ao PostgREST COM O TOKEN DA
   PESSOA, então valem o RLS, a política conta_ativa de cada tabela
   e as regras das funções do portal (atividade_criar,
   agenda_evento_salvar…). Não há chave de serviço aqui. O banco
   marca cada escrita como "via <conector>" e limita quanto o
   conector escreve por hora (db/2.43.0_conectores.sql); o e-mail
   exige email_aviso_pode() e a arte, studio_pode_acessar().

   O login é o servidor OAuth 2.1 do Supabase Auth (Authentication ›
   OAuth Server, com registro dinâmico de clientes). Esta função é o
   "resource server": publica os metadados do recurso (RFC 9728) e
   responde 401 com WWW-Authenticate a quem chega sem token.

   Rotas (o caminho chega como /mcp/...):
     GET  .../.well-known/oauth-protected-resource   metadados (sem login)
     GET  .../oauth-protected-resource               idem
     POST /mcp                                       JSON-RPC do MCP (com login)
     .../mcp/marca  (as mesmas três)                 o perfil da skill: marca, fotos e agenda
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

export const VERSAO = "1.2.0";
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

export const urlRecurso = (perfil: Perfil = "soma") => `${URL_BASE}/functions/v1/mcp${perfil === "marca" ? "/marca" : ""}`;
export const urlMetadados = (perfil: Perfil = "soma") => `${urlRecurso(perfil)}/.well-known/oauth-protected-resource`;

export function metadadosRecurso(perfil: Perfil = "soma") {
  return {
    resource: urlRecurso(perfil),
    authorization_servers: [`${URL_BASE}/auth/v1`],
    bearer_methods_supported: ["header"],
    scopes_supported: ["openid", "email", "profile"],
    resource_name: perfil === "marca" ? "NeuroDynamics, marca e agenda" : "SOMA · NeuroDynamics",
    resource_documentation: "https://membro.neurodynamics.dev/",
  };
}

function json(corpo: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", ...extra },
  });
}

function naoAutorizado(motivo: string, perfil: Perfil = "soma"): Response {
  return json({ error: "invalid_token", error_description: motivo }, 401, {
    "WWW-Authenticate":
      `Bearer resource_metadata="${urlMetadados(perfil)}", error="invalid_token", error_description="${motivo}"`,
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

/** A mensagem de um limite do conector (raise 'limite_conector: …' em db/2.43.0), ou null. */
export function limiteDoConector(corpo: string): string | null {
  let m = corpo;
  try { m = String(JSON.parse(corpo).message ?? corpo); } catch { /* texto puro */ }
  const r = /limite_conector:\s*(.+)/.exec(m);
  return r ? r[1].trim() : null;
}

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

export async function identificar(req: Request, perfil: Perfil = "soma"): Promise<Pessoa | Response> {
  const cabecalho = req.headers.get("Authorization") ?? "";
  const token = cabecalho.replace(/^Bearer\s+/i, "").trim();
  if (!token || token === cabecalho) return naoAutorizado("Entre com a conta da NeuroDynamics.", perfil);
  const carga = payloadJwt(token);
  if (!carga || carga.role !== "authenticated") return naoAutorizado("Token inválido.", perfil);

  const r = await fetch(`${URL_BASE}/auth/v1/user`, {
    headers: { apikey: CHAVE_ANON, Authorization: `Bearer ${token}` },
  });
  if (!r.ok) return naoAutorizado("Sessão expirada ou revogada. Conecte de novo.", perfil);
  const u = await r.json() as { id?: string; email?: string };
  if (!u.id) return naoAutorizado("Token inválido.", perfil);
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
  /** As dicas do MCP (readOnlyHint…). Sem elas, é uma leitura. */
  anotacoes?: Record<string, boolean>;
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

const FERRAMENTAS_LEITURA: Ferramenta[] = [
  {
    name: "quem_sou_eu",
    title: "Quem sou eu no SOMA",
    description:
      "A conta conectada: nome, registro, cargo, departamento, e-mail institucional, papéis no SOMA e gestor. " +
      "Use para saber de quem são 'minhas tarefas' e 'minha agenda', e se a pessoa pode enviar e-mails (Liderança) " +
      "e gerar artes (Studio).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    rodar: async (cx, _a, pessoa) => {
      const [reg, papeis, email, studio] = await Promise.all([
        meuRegistro(cx),
        rpc<string[]>(cx, "papeis_atuais").catch(() => []),
        rpc<boolean>(cx, "email_aviso_pode").catch(() => false),
        rpc<boolean>(cx, "studio_pode_acessar").catch(() => false),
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
        pode_enviar_email: email === true,
        pode_gerar_arte: studio === true,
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
    description:
      "Uma tarefa pelo código (ex.: ORT-14): descrição, status, prazo, responsável, incluídos, as checklists e os " +
      "últimos comentários (com os ids que as ferramentas de checklist e de comentário pedem).",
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
        const cs = await ler<{ id: string; registro: number | null; corpo: string; criado_em: string }>(cx,
          `atividade_comentarios?select=id,registro,corpo,criado_em&atividade_id=eq.${t.id}&order=criado_em.desc&limit=10`);
        const autores = await membrosPorRegistro(cx, cs.map((c) => c.registro ?? NaN));
        comentarios = cs.map((c) => ({ id: c.id, autor: nomeDe(autores, c.registro), em: c.criado_em, texto: c.corpo }));
      } catch { /* sem comentários legíveis: segue sem eles */ }
      let checklists: unknown[] = [];
      try {
        const ls = await ler<{ id: string; titulo: string; itens: { id: string; texto: string; feito: boolean; ordem: number }[] }>(cx,
          `atividade_checklists?select=id,titulo,itens:atividade_checklist_itens(id,texto,feito,ordem)&atividade_id=eq.${t.id}&order=ordem`);
        checklists = ls.map((l) => ({
          id: l.id, titulo: l.titulo,
          itens: (l.itens ?? []).sort((x, y) => x.ordem - y.ordem).map((i) => ({ id: i.id, texto: i.texto, feito: i.feito })),
        }));
      } catch { /* sem a 2.17.0: sem checklists */ }
      return { ...cartao, estimativa_h: t.estimativa_h, criada_em: t.criado_em, checklists, comentarios };
    },
  },
  {
    name: "agenda",
    title: "Agenda",
    description:
      "A agenda do SOMA como a pessoa conectada vê no portal: eventos (com convidados, local e Meet), marcos, ausências, " +
      "entrevistas e prazos. Padrão: de hoje a 7 dias. Datas em AAAA-MM-DD, horários de São Paulo. Cada item traz o id " +
      "para as ferramentas de escrita: evento_id (origem evento), marco_id (marco) ou ausencia_id (ausencia).",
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
          ...(i.ref && ["evento", "marco", "ausencia"].includes(String(i.origem))
            ? { [`${i.origem}_id`]: i.ref } : {}),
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
  {
    name: "quadros",
    title: "Quadros das Atividades",
    description:
      "Os quadros (grupos com quadro de tarefas) que a pessoa vê, com a sigla dos códigos e o nível dela em cada um. " +
      "Para criar uma tarefa, a pessoa precisa participar do quadro.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    rodar: async (cx) => {
      const qs = await ler<Quadro>(cx, "grupos_visiveis?select=id,nome,prefixo,meu_nivel");
      return {
        quadros: qs.map((q) => ({ id: q.id, nome: q.nome, sigla: q.prefixo, meu_nivel: q.meu_nivel, participo: q.meu_nivel != null })),
      };
    },
  },
  {
    name: "evento",
    title: "Detalhe de um evento",
    description:
      "Um evento da agenda pelo evento_id (vem da ferramenta agenda): horário, local, Meet, pauta, organizador, " +
      "convidados com as respostas, a resposta da pessoa e se ela pode editar.",
    inputSchema: { type: "object", properties: { evento_id: { type: "string" } }, required: ["evento_id"], additionalProperties: false },
    rodar: async (cx, a) => {
      const id = uuid(a.evento_id, "evento_id");
      const r = exigirOk(await rpc<Retorno>(cx, "agenda_evento", { p_id: id }), "ler o evento");
      const { status: _s, ...resto } = r;
      return { ...resto, link: linkEvento(id) };
    },
  },
  {
    name: "notificacoes",
    title: "Notificações",
    description: "As notificações do SOMA da pessoa conectada (menções, convites, atribuições…), das mais novas às mais velhas.",
    inputSchema: {
      type: "object",
      properties: {
        so_nao_lidas: { type: "boolean", description: "Padrão: sim." },
        limite: { type: "integer", minimum: 1, maximum: 100, description: "Padrão 20." },
      },
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const eu = await meuRegistro(cx);
      if (eu == null) throw new ErroFerramenta("Esta conta não está ligada a um registro de membro.");
      const ns = await ler<Record<string, unknown>>(cx,
        `notificacoes?select=id,tipo,titulo,corpo,href,lida,criado_em&registro=eq.${eu}` +
        (a.so_nao_lidas === false ? "" : "&lida=eq.false") +
        `&order=criado_em.desc&limit=${inteiro(a.limite, 20, 1, 100)}`);
      return {
        total: ns.length,
        notificacoes: ns.map((n) => ({
          ...n, link: typeof n.href === "string" && n.href.startsWith("#") ? `${PORTAL}/${n.href}` : n.href ?? null,
        })),
      };
    },
  },
];

/* ============================================================
   ESCRITA
   Cada ferramenta chama a MESMA função do banco que o portal chama
   (atividade_criar, agenda_evento_salvar…), com o token da pessoa:
   quem pode o quê continua sendo decidido lá. O banco marca a
   escrita como "via <conector>" e aplica os limites por hora
   (db/2.43.0_conectores.sql).
   ============================================================ */

const ESCREVE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const MUDA = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false };
const APAGA = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };
const AVISA = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };

const MOTIVOS: Record<string, string> = {
  sem_registro: "esta conta não está ligada a um registro de membro",
  sem_vinculo: "esta conta não está ligada a um membro ativo",
  sem_permissao: "você não tem permissão para isso no SOMA",
  nao_encontrado: "não encontrei, ou você não tem acesso",
  nao_encontrada: "não encontrei, ou você não tem acesso",
  nao_convidado: "você não está entre os convidados deste evento",
  sem_destinatarios: "nenhuma pessoa com e-mail nesse destino",
};

type Retorno = Record<string, unknown> & { status?: string };

/** O retorno {status:'ok', …} das funções do banco; qualquer outro vira uma mensagem legível. */
export function exigirOk(r: Retorno | null, acao: string): Retorno {
  if (r && r.status === "ok") return r;
  const st = String(r?.status ?? "sem_resposta");
  if (st === "invalido") throw new ErroFerramenta(`Não deu para ${acao}: o campo ${r?.campo ?? "?"} está inválido.`);
  throw new ErroFerramenta(`Não deu para ${acao}: ${MOTIVOS[st] ?? `o SOMA respondeu "${st}"`}.`);
}

const chamar = async (cx: Conexao, nome: string, p: Record<string, unknown>, acao: string) =>
  exigirOk(await rpc<Retorno>(cx, nome, { p }), acao);

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function uuid(v: unknown, campo: string): string {
  const s = String(v ?? "").trim();
  if (!RE_UUID.test(s)) throw new ErroFerramenta(`${campo} deve ser o id (uuid) que as ferramentas de leitura devolvem.`);
  return s.toLowerCase();
}

function texto(v: unknown, campo: string, max: number, obrigatorio = false): string | undefined {
  if (v == null || (typeof v === "string" && !v.trim())) {
    if (obrigatorio) throw new ErroFerramenta(`Falta ${campo}.`);
    return undefined;
  }
  if (typeof v !== "string") throw new ErroFerramenta(`${campo} deve ser texto.`);
  const t = v.trim();
  if (t.length > max) throw new ErroFerramenta(`${campo} passa de ${max} caracteres.`);
  return t;
}

function registros(v: unknown, campo: string): number[] | undefined {
  if (v == null) return undefined;
  if (!Array.isArray(v)) throw new ErroFerramenta(`${campo} deve ser uma lista de registros (números).`);
  const rs = v.map((x) => typeof x === "string" && x.trim() ? Number(x) : x);
  if (rs.some((r) => typeof r !== "number" || !Number.isInteger(r) || r <= 0)) {
    throw new ErroFerramenta(`${campo} deve ter só registros (números inteiros; veja a ferramenta colegas).`);
  }
  return [...new Set(rs as number[])];
}

function hora(v: unknown, campo: string): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  if (typeof v !== "string" || !/^([01]?\d|2[0-3]):[0-5]\d$/.test(v.trim())) throw new ErroFerramenta(`${campo} no formato HH:MM.`);
  return v.trim().padStart(5, "0");
}

function umDe<T extends string>(v: unknown, campo: string, opcoes: readonly T[]): T | undefined {
  if (v == null || v === "") return undefined;
  if (!opcoes.includes(v as T)) throw new ErroFerramenta(`${campo}: use ${opcoes.join(", ")}.`);
  return v as T;
}

/** Copia para p só as chaves que vieram nos argumentos (no banco, chave presente com nulo limpa o campo). */
function soAsQueVieram(a: Args, chaves: string[], p: Record<string, unknown>) {
  for (const k of chaves) if (Object.prototype.hasOwnProperty.call(a, k)) p[k] = a[k];
}

const RE_CODIGO = /^[A-Z0-9_]+-\d+$/;
async function tarefaPorCodigo(cx: Conexao, v: unknown): Promise<{ id: string; codigo: string; titulo: string }> {
  const codigo = String(v ?? "").trim().toUpperCase();
  if (!RE_CODIGO.test(codigo)) throw new ErroFerramenta("Código no formato SIGLA-NÚMERO, ex.: ORT-14.");
  const ts = await ler<{ id: string; codigo: string; titulo: string }>(cx,
    `atividades?select=id,codigo,titulo&codigo=eq.${enc(codigo)}&limit=1`);
  if (!ts.length) throw new ErroFerramenta(`Não achei a tarefa ${codigo}, ou ela está num quadro que você não vê.`);
  return ts[0];
}

interface Quadro { id: number; nome: string; prefixo: string | null; meu_nivel: string | null }
async function quadroPorNome(cx: Conexao, v: unknown): Promise<Quadro> {
  const t = String(v ?? "").trim().toLowerCase();
  if (!t) throw new ErroFerramenta("Falta o quadro (nome, sigla ou id; veja a ferramenta quadros).");
  const qs = await ler<Quadro>(cx, "grupos_visiveis?select=id,nome,prefixo,meu_nivel");
  const n = Number(t);
  let achados = Number.isInteger(n) && n > 0 ? qs.filter((q) => q.id === n)
    : qs.filter((q) => q.prefixo?.toLowerCase() === t || q.nome.toLowerCase() === t);
  if (!achados.length) achados = qs.filter((q) => q.nome.toLowerCase().includes(t));
  if (achados.length === 1) return achados[0];
  if (!achados.length) throw new ErroFerramenta(`Não achei o quadro "${v}". Veja a ferramenta quadros.`);
  throw new ErroFerramenta(`"${v}" bate com mais de um quadro: ${achados.map((q) => q.nome).join(", ")}. Diga qual.`);
}

/** Grupos por nome ou id (para convidar um grupo para um evento ou mandar e-mail a ele). */
async function gruposPorNome(cx: Conexao, v: unknown, campo: string): Promise<{ id: number; nome: string }[] | undefined> {
  if (v == null) return undefined;
  if (!Array.isArray(v)) throw new ErroFerramenta(`${campo} deve ser uma lista de grupos (nome ou id).`);
  if (!v.length) return [];
  const gs = await ler<{ id: number; nome: string }>(cx, "grupos?select=id,nome&ativo=eq.true");
  return v.map((x) => {
    const t = String(x ?? "").trim().toLowerCase();
    const n = Number(t);
    let ach = Number.isInteger(n) && n > 0 ? gs.filter((g) => g.id === n) : gs.filter((g) => g.nome.toLowerCase() === t);
    if (!ach.length) ach = gs.filter((g) => g.nome.toLowerCase().includes(t));
    if (ach.length !== 1) {
      throw new ErroFerramenta(ach.length ? `O grupo "${x}" bate com: ${ach.map((g) => g.nome).join(", ")}. Diga qual.`
        : `Não achei o grupo "${x}".`);
    }
    return ach[0];
  });
}

const PORTAL = "https://membro.neurodynamics.dev";
const linkTarefa = (codigo: string) => `${PORTAL}/#/atividades/card/${enc(codigo)}`;
const linkEvento = (id: string) => `${PORTAL}/#/agenda/evento/${id}`;
const PRIORIDADES = ["baixa", "media", "alta", "urgente"] as const;
const RECORRENCIAS = ["Única", "Diária", "Dias úteis", "Semanal", "Quinzenal", "Mensal", "Anual"] as const;
const VISIBILIDADES = ["equipe", "convidados", "privado"] as const;
const APLICAR = ["este", "seguintes"] as const;

const PROPS_TAREFA = {
  titulo: { type: "string", maxLength: 200 },
  descricao: { type: "string", description: "Texto do cartão (markdown simples)." },
  status: { type: "string", enum: STATUS_TAREFA },
  prioridade: { type: "string", enum: PRIORIDADES },
  responsavel: { type: ["integer", "null"], description: "Registro do responsável (veja colegas)." },
  pessoas: { type: "array", items: { type: "integer" }, description: "Registros de quem mais participa." },
  etiquetas: { type: "array", items: { type: "string" } },
  prazo: { type: ["string", "null"], description: "AAAA-MM-DD." },
  estimativa_h: { type: ["number", "null"], minimum: 0 },
};

function camposTarefa(a: Args, p: Record<string, unknown>) {
  soAsQueVieram(a, ["titulo", "descricao", "etiquetas", "estimativa_h"], p);
  if (a.titulo !== undefined) p.titulo = texto(a.titulo, "titulo", 200, true);
  if (a.status !== undefined) p.status = umDe(a.status, "status", STATUS_TAREFA);
  if (a.prioridade !== undefined) p.prioridade = umDe(a.prioridade, "prioridade", PRIORIDADES);
  if (a.responsavel !== undefined) p.responsavel = a.responsavel === null ? null : registros([a.responsavel], "responsavel")![0];
  if (a.pessoas !== undefined) p.pessoas = registros(a.pessoas, "pessoas") ?? [];
  if (a.prazo !== undefined) p.prazo = dataValida(a.prazo, "prazo");
  if (a.etiquetas !== undefined && !Array.isArray(a.etiquetas)) throw new ErroFerramenta("etiquetas deve ser uma lista.");
}

const PROPS_EVENTO = {
  titulo: { type: "string", maxLength: 160 },
  data: { type: "string", description: "AAAA-MM-DD." },
  data_fim: { type: ["string", "null"], description: "Último dia, se durar mais de um (AAAA-MM-DD)." },
  hora_inicio: { type: ["string", "null"], description: "HH:MM, horário de São Paulo." },
  hora_fim: { type: ["string", "null"], description: "HH:MM." },
  dia_inteiro: { type: "boolean" },
  local: { type: ["string", "null"] },
  meet_url: { type: ["string", "null"], description: "Link da chamada, se houver." },
  descricao: { type: ["string", "null"], description: "Pauta ou descrição." },
  obrigatorios: { type: "array", items: { type: "integer" }, description: "Registros dos convidados." },
  opcionais: { type: "array", items: { type: "integer" }, description: "Registros dos convidados opcionais." },
  grupos: { type: "array", items: { type: "string" }, description: "Grupos convidados (nome ou id): quem está neles recebe o convite." },
  todos: { type: "boolean", description: "Convida a equipe toda (o banco limita a 30 convidados pelo conector)." },
  externos: {
    type: "array", maxItems: 10, description: "Convidados de fora, por e-mail.",
    items: { type: "object", properties: { email: { type: "string" }, nome: { type: "string" } }, required: ["email"] },
  },
  recorrencia: { type: "string", enum: RECORRENCIAS },
  repetir_ate: { type: ["string", "null"], description: "Até quando a série se repete (AAAA-MM-DD)." },
  visibilidade: { type: "string", enum: VISIBILIDADES, description: "Quem vê o evento na agenda. Padrão: convidados." },
  lembretes: { type: "array", items: { type: "integer" }, description: "Minutos antes, ex.: [15, 1440]." },
  notificar: { type: "boolean", description: "Avisa os convidados (padrão: sim)." },
};

async function camposEvento(cx: Conexao, a: Args, p: Record<string, unknown>) {
  soAsQueVieram(a, ["dia_inteiro", "todos", "lembretes", "notificar"], p);
  if (a.titulo !== undefined) p.titulo = texto(a.titulo, "titulo", 160, true);
  if (a.data !== undefined) p.data = dataValida(a.data, "data");
  if (a.data_fim !== undefined) p.data_fim = dataValida(a.data_fim, "data_fim");
  if (a.repetir_ate !== undefined) p.repetir_ate = dataValida(a.repetir_ate, "repetir_ate");
  if (a.hora_inicio !== undefined) p.hora_inicio = hora(a.hora_inicio, "hora_inicio");
  if (a.hora_fim !== undefined) p.hora_fim = hora(a.hora_fim, "hora_fim");
  for (const k of ["local", "descricao"]) if (a[k] !== undefined) p[k] = texto(a[k], k, k === "local" ? 200 : 8000) ?? null;
  if (a.meet_url !== undefined) {
    const u = texto(a.meet_url, "meet_url", 500);
    if (u && !/^https:\/\//i.test(u)) throw new ErroFerramenta("meet_url deve começar com https://.");
    p.meet_url = u ?? null;
  }
  if (a.obrigatorios !== undefined) p.obrigatorios = registros(a.obrigatorios, "obrigatorios") ?? [];
  if (a.opcionais !== undefined) p.opcionais = registros(a.opcionais, "opcionais") ?? [];
  if (a.grupos !== undefined) p.grupos = (await gruposPorNome(cx, a.grupos, "grupos"))!.map((g) => g.id);
  if (a.externos !== undefined) {
    if (!Array.isArray(a.externos)) throw new ErroFerramenta("externos deve ser uma lista de {email, nome}.");
    p.externos = a.externos.map((e: { email?: unknown; nome?: unknown }) => {
      const email = String(e?.email ?? "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroFerramenta(`E-mail inválido: ${email || "(vazio)"}.`);
      return { email, nome: texto(e?.nome, "nome", 120) ?? null };
    });
  }
  if (a.recorrencia !== undefined) p.recorrencia = umDe(a.recorrencia, "recorrencia", RECORRENCIAS);
  if (a.visibilidade !== undefined) p.visibilidade = umDe(a.visibilidade, "visibilidade", VISIBILIDADES);
  if (a.lembretes !== undefined && !Array.isArray(a.lembretes)) throw new ErroFerramenta("lembretes deve ser uma lista de minutos.");
}

const STATUS_DO_DIA = ["find_me_at", "nao_perturbe"] as const;
const LOCAIS_STATUS = ["LABBIO", "Lanchonete de dentro", "Lanchonete de fora", "Diretoria"];
const TIPOS_AUSENCIA = ["ausente", "remoto", "no_lab"] as const;

const FERRAMENTAS_ESCRITA: Ferramenta[] = [
  /* ---------- tarefas ---------- */
  {
    name: "criar_tarefa",
    title: "Criar tarefa",
    description:
      "Cria um cartão num quadro das Atividades em que a pessoa conectada participa. O responsável, se não vier, é a " +
      "própria pessoa. Para atribuir a alguém, passe o registro (ferramenta colegas). Devolve o código e o link.",
    anotacoes: ESCREVE,
    inputSchema: {
      type: "object",
      properties: {
        quadro: { type: "string", description: "Nome, sigla (ex.: ORT) ou id do quadro (ferramenta quadros)." },
        ...PROPS_TAREFA,
        sem_responsavel: { type: "boolean", description: "Cria sem responsável (padrão: a pessoa conectada)." },
      },
      required: ["quadro", "titulo"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const q = await quadroPorNome(cx, a.quadro);
      const p: Record<string, unknown> = { grupo_id: q.id };
      camposTarefa(a, p);
      if (p.responsavel === undefined && !a.sem_responsavel) p.responsavel = await meuRegistro(cx);
      const r = await chamar(cx, "atividade_criar", p, "criar a tarefa");
      const codigo = String(r.codigo ?? "");
      return { criada: true, codigo, quadro: q.nome, titulo: p.titulo, link: codigo ? linkTarefa(codigo) : null };
    },
  },
  {
    name: "editar_tarefa",
    title: "Editar tarefa",
    description:
      "Muda uma tarefa pelo código: título, descrição, status (mover de coluna, concluir), prioridade, responsável " +
      "(atribuir), pessoas, etiquetas, prazo, estimativa, ou arquivar. Só muda o que vier; null limpa o campo.",
    anotacoes: MUDA,
    inputSchema: {
      type: "object",
      properties: {
        codigo: { type: "string", description: "Ex.: ORT-14." },
        ...PROPS_TAREFA,
        arquivada: { type: "boolean", description: "true arquiva o cartão; false desarquiva." },
      },
      required: ["codigo"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const t = await tarefaPorCodigo(cx, a.codigo);
      const p: Record<string, unknown> = { id: t.id };
      camposTarefa(a, p);
      if (typeof a.arquivada === "boolean") p.arquivada = a.arquivada;
      if (Object.keys(p).length === 1) throw new ErroFerramenta("Nada a mudar: diga o que muda na tarefa.");
      await chamar(cx, "atividade_editar", p, `editar ${t.codigo}`);
      return { editada: true, codigo: t.codigo, mudou: Object.keys(p).filter((k) => k !== "id"), link: linkTarefa(t.codigo) };
    },
  },
  {
    name: "comentar_tarefa",
    title: "Comentar numa tarefa",
    description: "Escreve um comentário numa tarefa. mencionados (registros) recebem notificação.",
    anotacoes: ESCREVE,
    inputSchema: {
      type: "object",
      properties: {
        codigo: { type: "string" },
        texto: { type: "string", maxLength: 8000 },
        mencionados: { type: "array", items: { type: "integer" } },
      },
      required: ["codigo", "texto"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const t = await tarefaPorCodigo(cx, a.codigo);
      const r = await chamar(cx, "atividade_comentar", {
        atividade_id: t.id, corpo: texto(a.texto, "texto", 8000, true), mencionados: registros(a.mencionados, "mencionados") ?? [],
      }, `comentar em ${t.codigo}`);
      return { comentado: true, codigo: t.codigo, comentario_id: r.id ?? null, link: linkTarefa(t.codigo) };
    },
  },
  {
    name: "editar_comentario",
    title: "Editar comentário",
    description: "Reescreve um comentário seu (o id vem da ferramenta tarefa).",
    anotacoes: MUDA,
    inputSchema: {
      type: "object",
      properties: { comentario_id: { type: "string" }, texto: { type: "string", maxLength: 8000 }, mencionados: { type: "array", items: { type: "integer" } } },
      required: ["comentario_id", "texto"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const p: Record<string, unknown> = { id: uuid(a.comentario_id, "comentario_id"), corpo: texto(a.texto, "texto", 8000, true) };
      if (a.mencionados !== undefined) p.mencionados = registros(a.mencionados, "mencionados");
      await chamar(cx, "atividade_comentario_editar", p, "editar o comentário");
      return { editado: true, comentario_id: p.id };
    },
  },
  {
    name: "excluir_comentario",
    title: "Excluir comentário",
    description: "Apaga um comentário seu (o id vem da ferramenta tarefa).",
    anotacoes: APAGA,
    inputSchema: { type: "object", properties: { comentario_id: { type: "string" } }, required: ["comentario_id"], additionalProperties: false },
    rodar: async (cx, a) => {
      const id = uuid(a.comentario_id, "comentario_id");
      await chamar(cx, "atividade_comentario_excluir", { id }, "excluir o comentário");
      return { excluido: true, comentario_id: id };
    },
  },
  {
    name: "checklist_tarefa",
    title: "Checklist de uma tarefa",
    description:
      "Mexe nas checklists de um cartão. acao: lista_criar (titulo), lista_renomear (checklist_id, titulo), " +
      "lista_excluir (checklist_id), item_criar (checklist_id, texto), item_editar (item_id, texto), item_marcar " +
      "(item_id, feito: true/false), item_excluir (item_id). Os ids vêm da ferramenta tarefa.",
    anotacoes: MUDA,
    inputSchema: {
      type: "object",
      properties: {
        codigo: { type: "string", description: "Obrigatório em lista_criar." },
        acao: { type: "string", enum: ["lista_criar", "lista_renomear", "lista_excluir", "item_criar", "item_editar", "item_marcar", "item_excluir"] },
        checklist_id: { type: "string" },
        item_id: { type: "string" },
        titulo: { type: "string", maxLength: 200 },
        texto: { type: "string", maxLength: 500 },
        feito: { type: "boolean" },
      },
      required: ["acao"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const acao = umDe(a.acao, "acao", ["lista_criar", "lista_renomear", "lista_excluir", "item_criar", "item_editar", "item_marcar", "item_excluir"] as const)!;
      const p: Record<string, unknown> = { acao };
      if (acao === "lista_criar") p.atividade_id = (await tarefaPorCodigo(cx, a.codigo)).id;
      if (["lista_renomear", "lista_excluir", "item_criar"].includes(acao)) p.checklist_id = uuid(a.checklist_id, "checklist_id");
      if (acao.startsWith("item_") && acao !== "item_criar") p.item_id = uuid(a.item_id, "item_id");
      if (acao === "lista_criar" || acao === "lista_renomear") p.titulo = texto(a.titulo, "titulo", 200, true);
      if (acao === "item_criar" || acao === "item_editar") p.texto = texto(a.texto, "texto", 500, true);
      if (acao === "item_marcar" && typeof a.feito === "boolean") p.feito = a.feito;
      const r = await chamar(cx, "atividade_checklist", p, "mexer na checklist");
      return { feito: true, acao, id: r.id ?? p.item_id ?? p.checklist_id ?? null };
    },
  },
  {
    name: "sinalizar_tarefa",
    title: "Sinalizar tarefa",
    description: "Põe (ou tira) a bandeira de atenção num cartão, com o motivo.",
    anotacoes: MUDA,
    inputSchema: {
      type: "object",
      properties: { codigo: { type: "string" }, sinalizada: { type: "boolean" }, motivo: { type: "string", maxLength: 300 } },
      required: ["codigo", "sinalizada"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const t = await tarefaPorCodigo(cx, a.codigo);
      await chamar(cx, "atividade_sinalizar", { id: t.id, sinalizada: a.sinalizada === true, motivo: texto(a.motivo, "motivo", 300) ?? null },
        `sinalizar ${t.codigo}`);
      return { codigo: t.codigo, sinalizada: a.sinalizada === true };
    },
  },
  {
    name: "seguir_tarefa",
    title: "Seguir tarefa",
    description: "Passa a seguir (ou deixa de seguir) um cartão, para receber as notificações dele.",
    anotacoes: { ...MUDA, destructiveHint: false, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: { codigo: { type: "string" }, seguir: { type: "boolean" } },
      required: ["codigo", "seguir"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const t = await tarefaPorCodigo(cx, a.codigo);
      await chamar(cx, "atividade_seguir", { id: t.id, seguir: a.seguir === true }, `seguir ${t.codigo}`);
      return { codigo: t.codigo, seguindo: a.seguir === true };
    },
  },

  /* ---------- agenda ---------- */
  {
    name: "criar_evento",
    title: "Criar evento",
    description:
      "Cria um evento na agenda do SOMA, com a pessoa conectada como organizadora, e convida pessoas (registros), " +
      "grupos ou a equipe toda. Os convidados recebem o convite (notificação e e-mail), como no portal. Pelo conector, " +
      "no máximo 30 convidados da equipe e 10 de fora por evento.",
    anotacoes: AVISA,
    inputSchema: { type: "object", properties: PROPS_EVENTO, required: ["titulo", "data"], additionalProperties: false },
    rodar: async (cx, a) => {
      const p: Record<string, unknown> = {};
      await camposEvento(cx, a, p);
      const r = await chamar(cx, "agenda_evento_salvar", p, "criar o evento");
      const id = String(r.id ?? "");
      return { criado: true, evento_id: id, numero: r.numero ?? null, convidados: r.convidados ?? null,
        ocorrencias: r.ocorrencias ?? null, link: id ? linkEvento(id) : null };
    },
  },
  {
    name: "editar_evento",
    title: "Editar evento",
    description:
      "Muda um evento que a pessoa organiza (o evento_id vem da agenda). Só muda o que vier. Em série, aplicar: este " +
      "(só esta ocorrência) ou seguintes. Mudar convidados substitui a lista inteira de pessoas e grupos.",
    anotacoes: { ...MUDA, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: { evento_id: { type: "string" }, aplicar: { type: "string", enum: APLICAR }, ...PROPS_EVENTO },
      required: ["evento_id"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const p: Record<string, unknown> = { id: uuid(a.evento_id, "evento_id") };
      if (a.aplicar !== undefined) p.aplicar = umDe(a.aplicar, "aplicar", APLICAR);
      await camposEvento(cx, a, p);
      if (Object.keys(p).filter((k) => k !== "id" && k !== "aplicar" && k !== "notificar").length === 0) {
        throw new ErroFerramenta("Nada a mudar: diga o que muda no evento.");
      }
      const r = await chamar(cx, "agenda_evento_salvar", p, "editar o evento");
      return { editado: true, evento_id: p.id, convidados: r.convidados ?? null, link: linkEvento(String(p.id)) };
    },
  },
  {
    name: "cancelar_evento",
    title: "Cancelar evento",
    description: "Cancela um evento que a pessoa organiza (ou uma série: aplicar = seguintes). Os convidados são avisados.",
    anotacoes: { ...APAGA, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: { evento_id: { type: "string" }, aplicar: { type: "string", enum: APLICAR }, notificar: { type: "boolean", description: "Padrão: sim." } },
      required: ["evento_id"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const id = uuid(a.evento_id, "evento_id");
      await chamar(cx, "agenda_evento_excluir", { id, aplicar: umDe(a.aplicar, "aplicar", APLICAR) ?? "este", notificar: a.notificar !== false },
        "cancelar o evento");
      return { cancelado: true, evento_id: id };
    },
  },
  {
    name: "responder_convite",
    title: "Responder convite",
    description: "Responde a um convite da agenda: vou, talvez ou nao.",
    anotacoes: { ...MUDA, destructiveHint: false, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: { evento_id: { type: "string" }, resposta: { type: "string", enum: ["vou", "talvez", "nao"] } },
      required: ["evento_id", "resposta"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const id = uuid(a.evento_id, "evento_id");
      const resposta = umDe(a.resposta, "resposta", ["vou", "talvez", "nao"] as const);
      if (!resposta) throw new ErroFerramenta("Falta a resposta: vou, talvez ou nao.");
      exigirOk(await rpc<Retorno>(cx, "agenda_responder", { p_id: id, p_resposta: resposta }), "responder o convite");
      return { evento_id: id, resposta };
    },
  },
  {
    name: "salvar_marco",
    title: "Marco na agenda",
    description:
      "Cria ou muda um marco (um dia ou período marcado na agenda, como entrega ou prova). pessoal: true é só da " +
      "pessoa; os da equipe só o Depto. de Pessoal cria. Para mudar, passe o marco_id (vem da agenda).",
    anotacoes: ESCREVE,
    inputSchema: {
      type: "object",
      properties: {
        marco_id: { type: "string" },
        titulo: { type: "string", maxLength: 160 },
        data_inicio: { type: "string" },
        data_fim: { type: ["string", "null"] },
        tipo: { type: "string", description: "Ex.: prazo, prova, feriado, outro." },
        observacao: { type: ["string", "null"] },
        pessoal: { type: "boolean", description: "Padrão: sim." },
      },
      required: ["titulo", "data_inicio"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const p: Record<string, unknown> = {
        titulo: texto(a.titulo, "titulo", 160, true), data_inicio: dataValida(a.data_inicio, "data_inicio"),
        pessoal: a.pessoal !== false,
      };
      if (a.marco_id != null) p.id = uuid(a.marco_id, "marco_id");
      if (a.data_fim !== undefined) p.data_fim = dataValida(a.data_fim, "data_fim");
      if (a.tipo !== undefined) p.tipo = texto(a.tipo, "tipo", 40);
      if (a.observacao !== undefined) p.observacao = texto(a.observacao, "observacao", 1000) ?? null;
      const r = await chamar(cx, "agenda_marco_salvar", p, "salvar o marco");
      return { salvo: true, marco_id: r.id ?? p.id ?? null };
    },
  },
  {
    name: "remover_marco",
    title: "Remover marco",
    description: "Apaga um marco da agenda (o marco_id vem da agenda).",
    anotacoes: APAGA,
    inputSchema: { type: "object", properties: { marco_id: { type: "string" } }, required: ["marco_id"], additionalProperties: false },
    rodar: async (cx, a) => {
      const id = uuid(a.marco_id, "marco_id");
      await chamar(cx, "agenda_marco_remover", { id }, "remover o marco");
      return { removido: true, marco_id: id };
    },
  },
  {
    name: "salvar_ausencia",
    title: "Ausência ou trabalho remoto",
    description:
      "Marca na agenda que a pessoa estará fora (ausente), em trabalho remoto (remoto) ou no LABBIO (no_lab), num " +
      "intervalo. Horários de São Paulo. Para mudar, passe o ausencia_id (vem da agenda).",
    anotacoes: ESCREVE,
    inputSchema: {
      type: "object",
      properties: {
        ausencia_id: { type: "string" },
        tipo: { type: "string", enum: TIPOS_AUSENCIA },
        data: { type: "string", description: "Primeiro dia (AAAA-MM-DD)." },
        data_fim: { type: "string", description: "Último dia (padrão: o mesmo)." },
        hora_inicio: { type: "string", description: "HH:MM; sem horário é o dia inteiro." },
        hora_fim: { type: "string", description: "HH:MM." },
        observacao: { type: ["string", "null"] },
      },
      required: ["tipo", "data"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const tipo = umDe(a.tipo, "tipo", TIPOS_AUSENCIA)!;
      const d1 = dataValida(a.data, "data")!;
      const d2 = dataValida(a.data_fim, "data_fim") ?? d1;
      if (d2 < d1) throw new ErroFerramenta("data_fim vem antes de data.");
      const h1 = hora(a.hora_inicio, "hora_inicio"), h2 = hora(a.hora_fim, "hora_fim");
      const dia = !h1;
      const inicio = `${d1}T${dia ? "00:00" : h1}:00-03:00`;
      const fim = `${d2}T${dia ? "23:59" : (h2 ?? "23:59")}:00-03:00`;
      if (fim <= inicio) throw new ErroFerramenta("O fim vem antes do início.");
      const p: Record<string, unknown> = { tipo, inicio, fim, dia_inteiro: dia, observacao: texto(a.observacao, "observacao", 500) ?? null };
      if (a.ausencia_id != null) p.id = uuid(a.ausencia_id, "ausencia_id");
      const r = await chamar(cx, "agenda_ausencia_salvar", p, "salvar a ausência");
      return { salvo: true, ausencia_id: r.id ?? p.id ?? null, tipo, inicio, fim };
    },
  },
  {
    name: "remover_ausencia",
    title: "Remover ausência",
    description: "Apaga uma ausência ou trabalho remoto da agenda (o ausencia_id vem da agenda).",
    anotacoes: APAGA,
    inputSchema: { type: "object", properties: { ausencia_id: { type: "string" } }, required: ["ausencia_id"], additionalProperties: false },
    rodar: async (cx, a) => {
      const id = uuid(a.ausencia_id, "ausencia_id");
      const linhas = await rest<unknown[]>(cx, `agenda_ausencias?id=eq.${id}`, {
        method: "DELETE", headers: { Prefer: "return=representation" },
      });
      if (!linhas?.length) throw new ErroFerramenta("Não achei essa ausência, ou ela não é sua.");
      return { removido: true, ausencia_id: id };
    },
  },

  /* ---------- presença e notificações ---------- */
  {
    name: "definir_status_do_dia",
    title: "Status do dia",
    description:
      "O status do dia que aparece em Presença: find_me_at (onde a pessoa está; local: LABBIO, Lanchonete de dentro, " +
      "Lanchonete de fora, Diretoria ou outro texto) ou nao_perturbe.",
    anotacoes: { ...MUDA, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: { tipo: { type: "string", enum: STATUS_DO_DIA }, local: { type: "string", maxLength: 80 } },
      required: ["tipo"],
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const tipo = umDe(a.tipo, "tipo", STATUS_DO_DIA)!;
      const eu = await meuRegistro(cx);
      if (eu == null) throw new ErroFerramenta("Esta conta não está ligada a um registro de membro.");
      const local = tipo === "find_me_at" ? texto(a.local, "local", 80) ?? LOCAIS_STATUS[0] : null;
      await rest(cx, "status_membro?on_conflict=registro", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ registro: eu, tipo, local, definido_em: new Date().toISOString() }),
      });
      return { status: tipo, local };
    },
  },
  {
    name: "limpar_status_do_dia",
    title: "Limpar status do dia",
    description: "Tira o status do dia da pessoa conectada.",
    anotacoes: APAGA,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    rodar: async (cx) => {
      const eu = await meuRegistro(cx);
      if (eu == null) throw new ErroFerramenta("Esta conta não está ligada a um registro de membro.");
      await rest(cx, `status_membro?registro=eq.${eu}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
      return { limpo: true };
    },
  },
  {
    name: "marcar_notificacoes_lidas",
    title: "Marcar notificações como lidas",
    description: "Marca como lidas as notificações do SOMA da pessoa: as dos ids dados, ou todas.",
    anotacoes: { ...MUDA, destructiveHint: false, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: { ids: { type: "array", items: { type: "integer" }, description: "Sem ids, marca todas." } },
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const ids = registros(a.ids, "ids");
      const r = await rpc<unknown>(cx, "notificacoes_marcar_lidas", { p_ids: ids?.length ? ids : null });
      return { marcadas: typeof r === "number" ? r : ids?.length ?? "todas" };
    },
  },
];

/* ============================================================
   E-MAIL (só Liderança e admin)
   O mesmo modelo do Full mailer do portal (mod-mailer.js,
   construirMailerHTML), montado aqui. Vai para a fila
   email_programados, que a função de envio programado já despacha,
   trocando {{primeiro_nome}} e {{nome}} por pessoa. Quem pode é
   decidido no banco (email_aviso_pode), não aqui.
   ============================================================ */

interface TemaEmail { band: string; onBand: string; bandRule: string; bodyAccent: string; btnBg: string; familia: string; dark?: boolean }
const TEMAS_EMAIL: Record<string, TemaEmail> = {
  cortex: { band: "#E3EFEC", onBand: "#00352F", bandRule: "#00594F", bodyAccent: "#00352F", btnBg: "#00352F", familia: "cortex" },
  ion: { band: "#D9F7F2", onBand: "#0B4F48", bandRule: "#5BBFB0", bodyAccent: "#0B4F48", btnBg: "#0B4F48", familia: "ion" },
  lumen: { band: "#FFF9D6", onBand: "#594A00", bandRule: "#FFD91A", bodyAccent: "#594A00", btnBg: "#594A00", familia: "lumen" },
  retina: { band: "#E0E6FC", onBand: "#142A75", bandRule: "#3456E3", bodyAccent: "#142A75", btnBg: "#142A75", familia: "retina" },
  neuron: { band: "#E4F2E3", onBand: "#1F4A22", bandRule: "#5AA65E", bodyAccent: "#1F4A22", btnBg: "#1F4A22", familia: "neuron" },
  "cortex-escuro": { band: "#00352F", onBand: "#E8EDEB", bandRule: "#CEDC00", bodyAccent: "#00352F", btnBg: "#00352F", familia: "cortex", dark: true },
};
/** As áreas que assinam, como no seletor do Full mailer. */
export const REMETENTES_EMAIL: Record<string, { titulo: string; de: string; tema: string }> = {
  pd: { titulo: "Pesquisa & Desenvolvimento", de: "P&D", tema: "cortex" },
  clinica: { titulo: "Clínica", de: "Clínica", tema: "ion" },
  pessoal: { titulo: "Departamento de Pessoal", de: "Depto. de Pessoal", tema: "lumen" },
  ri: { titulo: "Relações Institucionais e Parcerias", de: "Relações Institucionais", tema: "retina" },
  marketing: { titulo: "Marketing e Comunicação", de: "Marketing", tema: "neuron" },
  leadership: { titulo: "Leadership", de: "Leadership", tema: "cortex-escuro" },
};

const escHtml = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS_SEMANA = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

export interface Email { remetente: string; assunto: string; chamada: string; corpo: string; preheader?: string; botao_texto?: string; botao_link?: string; data?: string }

export function emailHTML(e: Email): string {
  const rem = REMETENTES_EMAIL[e.remetente] ?? REMETENTES_EMAIL.leadership;
  const th = TEMAS_EMAIL[rem.tema];
  const SANS = "'Instrument Sans',Helvetica,Arial,sans-serif", SERIF = "Archivo,Arial,Helvetica,sans-serif";
  const esp = (h: number) => `<tr><td height="${h}" style="height:${h}px;font-size:0;line-height:0;mso-line-height-rule:exactly">&nbsp;</td></tr>`;
  const fio = (cor: string) => `<tr><td height="1" style="height:1px;font-size:0;line-height:0;background:${cor};mso-line-height-rule:exactly">&nbsp;</td></tr>`;
  const br = (s: string) => escHtml(s).replace(/\n/g, "<br>");
  const paras = e.corpo.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<tr><td style="font-family:${SANS};font-weight:400;font-size:15px;line-height:23px;mso-line-height-rule:exactly;color:#2E3533">${br(p)}</td></tr>${esp(14)}`).join("");
  const cta = e.botao_texto && e.botao_link
    ? `${esp(10)}<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${th.btnBg}" style="background:${th.btnBg};border-radius:8px"><a href="${escHtml(e.botao_link)}" target="_blank" style="display:block;padding:13px 24px;font-family:${SANS};font-weight:500;font-size:14px;line-height:18px;color:#FFFFFF;text-decoration:none">${escHtml(e.botao_texto)}</a></td></tr></table></td></tr>`
    : "";
  const logo = `https://brand.neurodynamics.dev/assets/logo-imagotipo-${th.familia}-${th.dark ? "light" : "dark"}.png`;
  const d = new Date(Date.now() - 3 * 36e5);
  const data = e.data ?? `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
  const f = (tam: number, cor: string, t: string) => `<tr><td style="font-family:${SANS};font-weight:400;font-size:${tam}px;line-height:${tam + 7}px;mso-line-height-rule:exactly;color:${cor}">${t}</td></tr>`;
  const fine = `Você recebeu este e-mail porque faz parte da equipe da NeuroDynamics.<br>© ${d.getUTCFullYear()} NeuroDynamics. Todos os direitos reservados.`;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><meta name="x-apple-disable-message-reformatting">
<title>${escHtml(e.assunto)}</title><link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400&family=Instrument+Sans:wght@400;500&family=IBM+Plex+Mono&display=swap" rel="stylesheet"><!--[if mso]><style>td,a,span{font-family:Arial,sans-serif!important}</style><![endif]--><style>a{color:${th.bodyAccent}}@media (max-width:620px){.wrap{width:100%!important}}</style></head>
<body style="margin:0;padding:0;background:#E8EDEB;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%">
<span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;mso-hide:all">${escHtml(e.preheader ?? "")}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#E8EDEB" style="background:#E8EDEB"><tr><td align="center" style="padding:24px 0">
<table role="presentation" class="wrap" cellpadding="0" cellspacing="0" border="0" width="600" bgcolor="#FFFFFF" style="width:600px;max-width:600px;background:#FFFFFF"><tr><td style="padding:45px 28px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:separate">
<tr><td bgcolor="${th.band}" style="background:${th.band};border-radius:16px;padding:30px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:separate">
  <tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td width="50%" valign="middle"><img src="${logo}" width="152" height="26" alt="NeuroDynamics" style="display:block;width:152px;height:26px;border:0"></td><td width="50%" align="right" valign="middle" style="font-family:${SANS};font-size:13px;line-height:18px;color:${th.onBand}">${escHtml(data)}</td></tr></table></td></tr>
  ${esp(32)}${fio(th.bandRule)}${esp(14)}
  <tr><td style="font-family:${SANS};font-weight:400;font-size:19px;line-height:24px;mso-line-height-rule:exactly;color:${th.onBand}">${escHtml(rem.titulo)}</td></tr>
</table></td></tr>
${esp(30)}
<tr><td style="font-family:${SERIF};font-weight:400;letter-spacing:-.3px;font-size:26px;line-height:32px;mso-line-height-rule:exactly;color:#2E3533">${escHtml(e.chamada)}</td></tr>${esp(14)}
${paras}${cta}
${esp(46)}${fio("#2E3533")}${esp(14)}
${f(13, "#2E3533", `<a href="${PORTAL}" target="_blank" style="color:#2E3533;text-decoration:none">Portal do membro</a>`)}${esp(14)}${fio("#2E3533")}${esp(18)}
${f(13, "#2E3533", "NeuroDynamics, Escola de Engenharia da UFMG, Belo Horizonte/MG")}${esp(18)}${fio("#2E3533")}${esp(14)}
${f(11, "#616C68", fine)}
</table></td></tr></table></td></tr></table></body></html>`;
}

export const emailTexto = (e: Email) =>
  [e.chamada, e.corpo, e.botao_texto && e.botao_link ? `${e.botao_texto}: ${e.botao_link}` : "",
    "NeuroDynamics, Escola de Engenharia da UFMG, Belo Horizonte/MG", `Portal do membro: ${PORTAL}`]
    .map((s) => String(s || "").trim()).filter(Boolean).join("\n\n");

const FERRAMENTA_EMAIL: Ferramenta = {
  name: "enviar_email",
  title: "Enviar aviso por e-mail",
  description:
    "SÓ LIDERANÇA (e admin). Manda agora um aviso por e-mail no modelo da marca (o mesmo do Full mailer), assinado por " +
    "uma área, para a equipe toda, grupos ou pessoas. {{primeiro_nome}} no corpo vira o nome de cada um. Confirme o " +
    "texto e o destino com a pessoa antes de mandar: não dá para desfazer. Limite: 5 por hora pelo conector.",
  anotacoes: AVISA,
  inputSchema: {
    type: "object",
    properties: {
      assunto: { type: "string", maxLength: 200 },
      remetente: { type: "string", enum: Object.keys(REMETENTES_EMAIL), description: "A área que assina. Padrão: leadership." },
      chamada: { type: "string", maxLength: 160, description: "A manchete, em destaque no topo." },
      corpo: { type: "string", maxLength: 20000, description: "O texto. Parágrafos separados por linha em branco." },
      preheader: { type: "string", maxLength: 200, description: "A linha que aparece ao lado do assunto na caixa de entrada." },
      botao_texto: { type: "string", maxLength: 60 },
      botao_link: { type: "string", description: "https://…" },
      todos: { type: "boolean", description: "A equipe toda (ativos)." },
      grupos: { type: "array", items: { type: "string" }, description: "Nomes ou ids dos grupos." },
      registros: { type: "array", items: { type: "integer" }, description: "Pessoas, por registro." },
    },
    required: ["assunto", "chamada", "corpo"],
    additionalProperties: false,
  },
  rodar: async (cx, a) => {
    const pode = await rpc<boolean>(cx, "email_aviso_pode").catch((e) => {
      if (faltaNoBanco(e)) throw new ErroFerramenta("O envio de e-mail pelo conector ainda não foi ativado (migração 2.43.0).");
      throw e;
    });
    if (pode !== true) throw new ErroFerramenta("Só a Liderança envia e-mails pelo conector.");
    const remetente = umDe(a.remetente, "remetente", Object.keys(REMETENTES_EMAIL)) ?? "leadership";
    const e: Email = {
      remetente,
      assunto: texto(a.assunto, "assunto", 200, true)!,
      chamada: texto(a.chamada, "chamada", 160, true)!,
      corpo: texto(a.corpo, "corpo", 20000, true)!,
      preheader: texto(a.preheader, "preheader", 200),
      botao_texto: texto(a.botao_texto, "botao_texto", 60),
      botao_link: texto(a.botao_link, "botao_link", 500),
    };
    if (e.botao_link && !/^https:\/\//i.test(e.botao_link)) throw new ErroFerramenta("botao_link deve começar com https://.");
    if (!!e.botao_texto !== !!e.botao_link) throw new ErroFerramenta("O botão precisa de botao_texto e botao_link.");
    const grupos = await gruposPorNome(cx, a.grupos, "grupos") ?? [];
    const regs = registros(a.registros, "registros") ?? [];
    if (a.todos !== true && !grupos.length && !regs.length) throw new ErroFerramenta("Diga para quem: todos, grupos ou registros.");
    const r = await chamar(cx, "email_aviso_enviar", {
      assunto: e.assunto, html: emailHTML(e), texto: emailTexto(e), remetente,
      remetente_nome: `${REMETENTES_EMAIL[remetente].de} | NeuroDynamics`,
      todos: a.todos === true, grupos: grupos.map((g) => g.id), registros: regs,
    }, "enviar o e-mail");
    return {
      na_fila: true, id: r.id ?? null, destinatarios: r.destinatarios ?? null, assinado_por: REMETENTES_EMAIL[remetente].titulo,
      destino: a.todos === true ? "a equipe toda" : [...grupos.map((g) => g.nome), ...regs.map((x) => `registro ${x}`)].join(", "),
      aviso: "Sai em instantes pela fila do mailer. Acompanhe em Admin › E-mails › Programados.",
    };
  },
};

/* ============================================================
   ARTE (só quem entra no Studio)
   Convites e comunicados quadrados (1080×1080) para os grupos de
   WhatsApp, na linha da marca: a NeuroDynamics (e, se pedir, a
   lab·bio) no topo; o olho em Instrument Serif itálico, o título
   em Instrument Serif, o fio curto, a tabela de informações e a
   nota. O SVG é desenhado aqui e vira PNG no resvg (WebAssembly);
   o arquivo vai para o bucket conector-artes, na pasta da pessoa,
   com o token dela: a política do bucket exige studio_pode_acessar().
   ============================================================ */

export const CORES_ARTE: Record<string, { fundo: string; acento: string; claro: string }> = {
  cortex: { fundo: "#00352F", acento: "#A9CCC4", claro: "#E3EFEC" },
  neuron: { fundo: "#1F4A22", acento: "#B3D9B0", claro: "#E4F2E3" },
  retina: { fundo: "#152B76", acento: "#A9B9F6", claro: "#E0E6FC" },
  dendrito: { fundo: "#3B2378", acento: "#CDBEFC", claro: "#EEE8FE" },
};

export interface Arte { cor: string; labbio: boolean; olho?: string; titulo: string; linhas: { rotulo: string; valor: string }[]; nota?: string }
type Medir = (t: string, familia: string, peso: number, estilo: string, tam: number) => number;
export interface MotorArte { medir: Medir; png: (svg: string) => Uint8Array; logos: { nro: string; labbio: string } }

const escXml = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]!));

/** O SVG da arte, 1080×1080. medir dá a largura de um texto na fonte (o resvg mede de verdade). */
export function svgArte(c: Arte, medir: Medir, logos: { nro: string; labbio: string }): string {
  const W = 1080, M = 92, larg = W - 2 * M;
  const f = CORES_ARTE[c.cor] ?? CORES_ARTE.cortex;
  const SERIF = "Instrument Serif", SANS = "Archivo";
  const quebrar = (txt: string, fam: string, peso: number, tam: number, max: number) => {
    const linhas: string[] = [];
    for (const par of String(txt).split("\n")) {
      let atual = "";
      for (const p of par.split(/\s+/).filter(Boolean)) {
        const t = atual ? atual + " " + p : p;
        if (!atual || medir(t, fam, peso, "normal", tam) <= max) atual = t;
        else { linhas.push(atual); atual = p; }
      }
      if (atual) linhas.push(atual);
    }
    return linhas;
  };
  const txt = (t: string, x: number, base: number, tam: number, fam: string, peso: number, italico: boolean, cor: string) =>
    `<text x="${x.toFixed(1)}" y="${base.toFixed(1)}" font-family="${fam}" font-weight="${peso}"${italico ? ' font-style="italic"' : ""} font-size="${+tam.toFixed(1)}" fill="${cor}">${escXml(t)}</text>`;
  const ret = (x: number, y: number, w: number, h: number, cor: string, op = 1) =>
    `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w}" height="${h}" fill="${cor}"${op < 1 ? ` fill-opacity="${op}"` : ""}/>`;
  const img = (b64: string, x: number, y: number, w: number, h: number) =>
    `<image href="data:image/png;base64,${b64}" x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h}"/>`;

  // o topo: a NeuroDynamics e, se pedir, o divisor e a lab·bio
  const wNro = 32 * 1253 / 214;
  const topo = [img(logos.nro, M, M, wNro, 32)];
  if (c.labbio) {
    const xd = M + wNro + 33;
    topo.push(ret(xd, M - 5, 2, 43, f.acento, .55));
    topo.push(img(logos.labbio, xd + 35, M - 8, 49 * 493 / 200, 49));
  }

  // o bloco fica embaixo; se não couber, o título e depois a tabela encolhem
  const linhas = c.linhas.slice(0, 6);
  const colV = M + 204, largV = W - M - colV;
  let titTam = 98, tabTam = 25.6, notaTam = 21;
  const partes: string[] = [];
  for (let tentativa = 0; ; tentativa++) {
    const lhNota = notaTam * 1.52, lhV = tabTam * 1.4, pad = 19 * tabTam / 25.6, rTam = tabTam * .78;
    const nota = c.nota ? quebrar(c.nota, SANS, 500, notaTam, 540) : [];
    const tab = linhas.map((l) => [quebrar(l.rotulo, SANS, 400, rTam, 190), quebrar(l.valor, SANS, 400, tabTam, largV)]);
    const tit = quebrar(c.titulo, SERIF, 400, titTam, larg);
    // sem palavra sozinha na última linha do título (o text-wrap: pretty do modelo)
    const ult = tit.length > 1 ? tit[tit.length - 1].split(" ") : [];
    const pen = tit.length > 1 ? tit[tit.length - 2].split(" ") : [];
    if (ult.length === 1 && pen.length >= 3) {
      const desce = pen.pop()!;
      const nova = `${desce} ${ult[0]}`;
      if (medir(nova, SERIF, 400, "normal", titTam) <= larg) { tit[tit.length - 2] = pen.join(" "); tit[tit.length - 1] = nova; }
    }
    const altLinha = (r: string[], v: string[]) => pad * 2 + Math.max(v.length * lhV, r.length * rTam * 1.3);
    const hTab = tab.length ? 2 + tab.reduce((s, [r, v]) => s + altLinha(r, v) + 1, 0) : 0;
    const alt = (c.olho ? titTam * .43 + 40 : 0) + tit.length * titTam - titTam * .24 + 39 + 2 + (tab.length ? 30 + hTab : 0) +
      (nota.length ? (tab.length ? 34 : 20) + (nota.length - 1) * lhNota + notaTam * .95 : 0);
    if (alt > W - M - 200 && tentativa < 12) {
      titTam = Math.max(56, titTam * .9);
      if (tentativa > 3) { tabTam = Math.max(20, tabTam * .94); notaTam = Math.max(17, notaTam * .95); }
      continue;
    }
    let y = W - M - alt;
    if (c.olho) {
      partes.push(txt(c.olho, M, y + titTam * .43, titTam * .43, SERIF, 400, true, f.acento));
      y += titTam * .43 + 40;
    }
    tit.forEach((l, i) => partes.push(txt(l, M - titTam * .01, y + titTam * (i + .76), titTam, SERIF, 400, false, "#FFFFFF")));
    y += tit.length * titTam - titTam * .24 + 39;
    partes.push(ret(M, y, 64, 2, f.acento));
    y += 2;
    if (tab.length) {
      y += 30;
      partes.push(ret(M, y, larg, 2, f.claro, .85));
      y += 2;
      for (const [r, v] of tab) {
        r.forEach((l, i) => partes.push(txt(l, M, y + pad + tabTam - 4 + rTam * 1.3 * i, rTam, SANS, 400, false, f.acento)));
        v.forEach((l, i) => partes.push(txt(l, colV, y + pad + lhV * i + tabTam, tabTam, SANS, 400, false, "#F4F6FB")));
        y += altLinha(r, v);
        partes.push(ret(M, y, larg, 1, f.acento, .4));
        y += 1;
      }
    }
    if (nota.length) {
      y += tab.length ? 34 : 20;
      nota.forEach((l, i) => partes.push(txt(l, M, y + lhNota * i + notaTam * .95, notaTam, SANS, 500, false, "#FFFFFF")));
    }
    break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">` +
    `<rect width="${W}" height="${W}" fill="${f.fundo}"/>${topo.join("")}${partes.join("")}</svg>`;
}

export function base64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const RESVG = "@resvg/resvg-wasm@2.6.2";
let motorArte: Promise<MotorArte> | null = null;
/** Os testes trocam o motor (resvg, fontes e logos da rede) por um falso. */
export function definirMotorArte(m: MotorArte | null) { motorArte = m ? Promise.resolve(m) : null; }

async function baixar(url: string, init?: RequestInit): Promise<Uint8Array> {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

/** O resvg, as fontes da marca (Archivo e Instrument Serif) e as logos, uma vez por instância da função. */
function carregarMotor(): Promise<MotorArte> {
  if (motorArte) return motorArte;
  motorArte = (async () => {
    const rv = await import("npm:@resvg/resvg-wasm@2.6.2") as {
      initWasm(m: ArrayBuffer): Promise<void>;
      Resvg: new (svg: string, op: unknown) => { getBBox(): { width: number } | undefined; render(): { asPng(): Uint8Array }; free(): void };
    };
    const css = await (await fetch("https://fonts.googleapis.com/css2?family=Archivo:wght@400;500&family=Instrument+Serif:ital@0;1",
      { headers: { "User-Agent": "Mozilla/4.0" } })).text(); // esse agente recebe TTF, que o resvg lê
    const [wasm, nro, labbio, ...fontes] = await Promise.all([
      baixar(`https://cdn.jsdelivr.net/npm/${RESVG}/index_bg.wasm`),
      baixar(`${PORTAL}/studio/nro-imagotipo-branco.png`),
      baixar(`${PORTAL}/studio/labbio-curto.png`),
      ...[...css.matchAll(/url\((https:[^)]+\.ttf)\)/g)].map((m) => baixar(m[1])),
    ]);
    if (fontes.length < 4) throw new Error("fontes da arte: o Google Fonts não devolveu os TTF");
    // as letras de gerar_peca, com os pesos exatos da marca; sem elas, a peça sai com a Archivo acima
    const daPeca = await Promise.all(["archivo-400", "archivo-450", "instrument-sans-400", "instrument-sans-500"].map((n) =>
      baixar(`${PORTAL}/marca/skill/fontes/${n}.ttf`).catch((e) => { console.error("[mcp] fonte:", e); return null; })));
    fontes.push(...daPeca.filter((f) => f !== null));
    await rv.initWasm(wasm.buffer as ArrayBuffer);
    const op = { font: { fontBuffers: fontes, loadSystemFonts: false, defaultFontFamily: "Archivo" } };
    const cache = new Map<string, number>();
    const medir: Medir = (t, fam, peso, estilo, tam) => {
      const k = `${t}|${fam}|${peso}|${estilo}|${tam}`;
      const c = cache.get(k);
      if (c !== undefined) return c;
      const r = new rv.Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="6000" height="400"><text x="0" y="300" font-family="${fam}" font-weight="${peso}" font-style="${estilo}" font-size="${tam}">${escXml(t)}</text></svg>`, op);
      const w = r.getBBox()?.width ?? 0;
      r.free();
      if (cache.size > 5000) cache.clear();
      cache.set(k, w);
      return w;
    };
    const png = (svg: string) => {
      const r = new rv.Resvg(svg, op);
      const out = r.render().asPng();
      r.free();
      return out;
    };
    return { medir, png, logos: { nro: base64(nro), labbio: base64(labbio) } };
  })();
  motorArte.catch(() => { motorArte = null; }); // falhou: a próxima chamada tenta de novo
  return motorArte;
}

async function guardarArte(pessoa: Pessoa, png: Uint8Array): Promise<string | null> {
  const nome = `${pessoa.usuario}/${crypto.randomUUID()}.png`;
  try {
    const r = await fetch(`${URL_BASE}/storage/v1/object/conector-artes/${nome}`, {
      method: "POST",
      headers: { apikey: CHAVE_ANON, Authorization: `Bearer ${pessoa.token}`, "Content-Type": "image/png", "x-upsert": "false" },
      body: png,
    });
    if (!r.ok) {
      console.error("[mcp] arte: storage", r.status, (await r.text()).slice(0, 200));
      return null;
    }
    return `${URL_BASE}/storage/v1/object/public/conector-artes/${nome}`;
  } catch (e) {
    console.error("[mcp] arte: storage", e);
    return null;
  }
}

export function dataPorExtenso(iso: string, comAno = false): string {
  const d = new Date(iso + "T12:00:00Z");
  return `${DIAS_SEMANA[d.getUTCDay()]}, ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}${comAno ? ` de ${d.getUTCFullYear()}` : ""}`;
}
const hh = (h: string) => { const [H, M] = String(h).split(":"); return `${Number(H)}h${M && M !== "00" ? M : ""}`; };
export const horario = (ini?: string | null, fim?: string | null) => ini ? (fim ? `${hh(ini)} às ${hh(fim)}` : hh(ini)) : null;

/** As linhas da tabela a partir de um evento da agenda: quando, horário, onde. */
export function linhasDoEvento(ev: Record<string, unknown>): { rotulo: string; valor: string }[] {
  const data = String(ev.data ?? "");
  const fim = ev.data_fim ? String(ev.data_fim) : null;
  const quando = !data ? null : fim && fim !== data
    ? `${dataPorExtenso(data)} a ${dataPorExtenso(fim)}` : dataPorExtenso(data);
  const hora = horario(ev.hora_inicio ? String(ev.hora_inicio).slice(0, 5) : null, ev.hora_fim ? String(ev.hora_fim).slice(0, 5) : null);
  const esp = ev.espaco && typeof ev.espaco === "object" ? (ev.espaco as { nome?: string }).nome : ev.espaco;
  const onde = (ev.local as string) || (esp as string) || (ev.meet_url ? "On-line" : null);
  return [
    quando && { rotulo: "Quando", valor: quando },
    hora && { rotulo: "Horário", valor: hora },
    onde && { rotulo: "Onde", valor: onde },
  ].filter(Boolean) as { rotulo: string; valor: string }[];
}

/** O texto que acompanha a imagem no WhatsApp (negrito com *). */
export function legendaWhatsApp(c: Arte, link?: string | null): string {
  return [
    `*${c.titulo}*`,
    c.linhas.map((l) => `${l.rotulo}: ${l.valor}`).join("\n"),
    c.nota ?? "",
    link ?? "",
  ].filter(Boolean).join("\n\n");
}

/** Resultado com imagem: o protocolo devolve o texto e a imagem como conteúdos separados. */
export class ComImagem {
  dados: Record<string, unknown>;
  imagens: { bytes: Uint8Array; mime: string }[];
  constructor(dados: Record<string, unknown>, imagens: Uint8Array | { bytes: Uint8Array; mime: string }[]) {
    this.dados = dados;
    this.imagens = imagens instanceof Uint8Array ? [{ bytes: imagens, mime: "image/png" }] : imagens;
  }
}

const FERRAMENTA_ARTE: Ferramenta = {
  name: "gerar_arte",
  title: "Gerar arte de convite ou comunicado",
  description:
    "SÓ QUEM TEM ACESSO AO STUDIO. Gera uma arte quadrada (1080×1080, PNG) para grupos de WhatsApp, na linha da marca: " +
    "olho (ex.: Convite, Comunicado), título, uma tabela de informações (rótulo e valor) e uma nota. Escolha a cor de " +
    "fundo (cortex, neuron, retina, dendrito) e se a logo da lab·bio aparece ao lado da NeuroDynamics. Com evento_id " +
    "(da agenda), preenche título, quando, horário e onde a partir do evento. Devolve a imagem, um link público dela " +
    "e uma legenda pronta para o WhatsApp. Título curto funciona melhor; até 6 linhas na tabela.",
  anotacoes: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  inputSchema: {
    type: "object",
    properties: {
      evento_id: { type: "string", description: "Preenche a partir deste evento da agenda." },
      olho: { type: "string", maxLength: 40, description: "Ex.: Convite, Comunicado, Save the date. Padrão: Convite com evento, Comunicado sem." },
      titulo: { type: "string", maxLength: 140 },
      linhas: {
        type: "array", maxItems: 6, description: "A tabela. Com evento_id, substitui as linhas do evento; use mais_linhas para acrescentar.",
        items: { type: "object", properties: { rotulo: { type: "string", maxLength: 30 }, valor: { type: "string", maxLength: 200 } }, required: ["rotulo", "valor"] },
      },
      mais_linhas: {
        type: "array", maxItems: 6, description: "Linhas acrescentadas depois das do evento.",
        items: { type: "object", properties: { rotulo: { type: "string" }, valor: { type: "string" } }, required: ["rotulo", "valor"] },
      },
      nota: { type: "string", maxLength: 300, description: "O recado final, em destaque, embaixo." },
      cor: { type: "string", enum: Object.keys(CORES_ARTE), description: "Cor de fundo. Padrão: cortex." },
      labbio: { type: "boolean", description: "Mostra a logo da lab·bio ao lado da NeuroDynamics (padrão: não)." },
    },
    additionalProperties: false,
  },
  rodar: async (cx, a, pessoa) => {
    const pode = await rpc<boolean>(cx, "studio_pode_acessar").catch((e) => {
      if (faltaNoBanco(e)) return false;
      throw e;
    });
    if (pode !== true) throw new ErroFerramenta("Só quem tem acesso ao Studio gera artes pelo conector.");

    const lerLinhas = (v: unknown, campo: string) => {
      if (v == null) return undefined;
      if (!Array.isArray(v)) throw new ErroFerramenta(`${campo} deve ser uma lista de {rotulo, valor}.`);
      return v.map((l: { rotulo?: unknown; valor?: unknown }) => ({
        rotulo: texto(l?.rotulo, "rotulo", 30, true)!, valor: texto(l?.valor, "valor", 200, true)!,
      }));
    };
    let titulo = texto(a.titulo, "titulo", 140);
    let linhas = lerLinhas(a.linhas, "linhas");
    let link: string | null = null;
    if (a.evento_id != null) {
      const id = uuid(a.evento_id, "evento_id");
      const r = await rpc<Retorno>(cx, "agenda_evento", { p_id: id });
      const ev = exigirOk(r, "ler o evento").evento as Record<string, unknown> | undefined;
      if (!ev) throw new ErroFerramenta("Não achei esse evento, ou você não tem acesso.");
      titulo ??= String(ev.titulo ?? "");
      linhas ??= linhasDoEvento(ev);
      link = linkEvento(id);
    }
    if (!titulo) throw new ErroFerramenta("Falta o título (ou um evento_id).");
    linhas = [...(linhas ?? []), ...(lerLinhas(a.mais_linhas, "mais_linhas") ?? [])];
    if (linhas.length > 6) throw new ErroFerramenta("No máximo 6 linhas na tabela.");
    const arte: Arte = {
      cor: umDe(a.cor, "cor", Object.keys(CORES_ARTE)) ?? "cortex",
      labbio: a.labbio === true,
      olho: texto(a.olho, "olho", 40) ?? (a.evento_id != null ? "Convite" : "Comunicado"),
      titulo,
      linhas,
      nota: texto(a.nota, "nota", 300),
    };
    const motor = await carregarMotor();
    const png = motor.png(svgArte(arte, motor.medir, motor.logos));
    const url = await guardarArte(pessoa, png);
    return new ComImagem({
      arte: "1080×1080 PNG",
      link_da_imagem: url,
      ...(url ? {} : { aviso: "A imagem não foi guardada no SOMA (veja os logs); ela segue anexa aqui." }),
      legenda_whatsapp: legendaWhatsApp(arte, link),
      titulo: arte.titulo, olho: arte.olho, cor: arte.cor, labbio: arte.labbio, linhas: arte.linhas, nota: arte.nota ?? null,
    }, png);
  },
};


/* ============================================================
   O PERFIL MARCA: .../functions/v1/mcp/marca
   O conector da skill da NeuroDynamics (repositório brand,
   _skill/). O mesmo login, com menos ferramentas: criar peças,
   buscar fotos, ler o guia da marca e cuidar da agenda. Nenhuma
   outra escrita aparece aqui: nem atividades, nem e-mail, nem
   notificações. Toda ferramenta, menos verificar_acesso, exige
   membro com registro e status em STATUS_ATIVOS; gerar_peca exige
   também studio_pode_acessar(), conferido outra vez pela política
   do bucket.

   O perfil limita as FERRAMENTAS, não o token: o token é o do
   Supabase Auth, o mesmo do perfil completo, e quem o limita é o
   banco (_3.0/SSO.md, parte 6).
   ============================================================ */

export type Perfil = "soma" | "marca";
const URL_KIT = `${PORTAL}/marca/skill`;

async function situacaoMembro(cx: Conexao) {
  const reg = await meuRegistro(cx);
  const eu = reg != null ? (await membrosPorRegistro(cx, [reg])).get(reg) : undefined;
  const ativo = !!eu?.status && STATUS_ATIVOS.includes(eu.status);
  return { reg, eu, ativo };
}

/** Só membro ativo passa. Na dúvida (sem registro, sem ficha legível), não passa. */
async function exigirMembroAtivo(cx: Conexao) {
  const { reg, eu, ativo } = await situacaoMembro(cx);
  if (ativo) return;
  throw new ErroFerramenta(reg == null || !eu
    ? "Esta conta não está ligada a um membro da NeuroDynamics. Fale com o Depto. de Pessoal."
    : `Só membros ativos usam esta skill. Status atual: ${eu.status ?? "não informado"}.`);
}

const podeCriar = (cx: Conexao) => rpc<boolean>(cx, "studio_pode_acessar").then((v) => v === true).catch((e) => {
  if (faltaNoBanco(e)) return false;
  throw e;
});

/* ---------------- a peça ---------------- */

/** Os campos de cor de _biblioteca/proposta-marca (brand): a base, a luz no canto e a sombra. */
export const FAMILIAS: Record<string, { base: string; luz: string; sombra: string; assunto: string }> = {
  cortex: { base: "#00594F", luz: "#2C9384", sombra: "#00352F", assunto: "a instituição" },
  void: { base: "#050807", luz: "#00594F", sombra: "#00352F", assunto: "a instituição, em fundo escuro" },
  ion: { base: "#0E5750", luz: "#2B9C90", sombra: "#073833", assunto: "agenda e projetos" },
  retina: { base: "#142A75", luz: "#3456E3", sombra: "#0D1C52", assunto: "pesquisa" },
  neuron: { base: "#1F4A22", luz: "#5AA65E", sombra: "#102E13", assunto: "pessoas e processo seletivo" },
  nexo: { base: "#251C66", luz: "#5A4ED4", sombra: "#17104A", assunto: "acessos" },
  dendrito: { base: "#3B2A7A", luz: "#7C67D9", sombra: "#21164D", assunto: "treinamentos" },
  ritmo: { base: "#6B2E08", luz: "#D9712F", sombra: "#451B02", assunto: "LABBIO e patrimônio" },
  lumen: { base: "#5C4300", luz: "#A8830A", sombra: "#3A2A00", assunto: "prazos" },
  glia: { base: "#38483F", luz: "#6E8577", sombra: "#222D27", assunto: "documentos" },
  plexo: { base: "#7A1C48", luz: "#CE4C86", sombra: "#4C0E2B", assunto: "publicações e marca" },
  iris: { base: "#5C2168", luz: "#A855B9", sombra: "#381041", assunto: "agentes de IA" },
  impulso: { base: "#7F1722", luz: "#D23F4C", sombra: "#520C14", assunto: "alerta" },
};

/** seguro: o que a interface da rede cobre em cima e embaixo; coluna: onde o texto fica na peça deitada. */
export const FORMATOS: Record<string, { w: number; h: number; uso: string; seguro?: [number, number]; coluna?: [number, number] }> = {
  feed: { w: 1080, h: 1350, uso: "Instagram e LinkedIn" },
  quadrado: { w: 1080, h: 1080, uso: "WhatsApp e feed" },
  story: { w: 1080, h: 1920, uso: "Stories e capa de Reels", seguro: [250, 320] },
  paisagem: { w: 1200, h: 628, uso: "link no LinkedIn e no X" },
  thumb: { w: 1280, h: 720, uso: "YouTube" },
  slide: { w: 1920, h: 1080, uso: "apresentação e TV" },
  capa_linkedin: { w: 1584, h: 396, uso: "capa do perfil no LinkedIn", coluna: [.42, .96] },
};

export interface Peca {
  formato: string; familia: string; titulo: string; selo?: string; destacar_selo?: boolean; apoio?: string;
  numero?: string; linhas: { rotulo: string; valor: string }[]; credito?: string; semente: number;
  foto?: { bytes: Uint8Array; mime: string; posicao: string };
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const luminancia = (c: number[]) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
};
/** O quanto a luz pode entrar sobre a base sem o branco cair de 4,5:1 (o selo fica em cima dela). */
export function forcaDaLuz(base: string, luz: string): number {
  const b = rgb(base), l = rgb(luz);
  let f = 1;
  while (f > 0 && 1.05 / (luminancia(b.map((v, i) => v + (l[i] - v) * f)) + .05) < 4.5) f -= .05;
  return Math.max(0, +f.toFixed(2));
}

/** O sinal em pontos. calmo(x, y) de 0 a 1 diz quanto o ponto cede ao texto que passa por cima. */
export function pontosDoSinal(w: number, h: number, semente: number, centro: number, calmo: (x: number, y: number) => number): string {
  const passo = .0245 * Math.sqrt(w * h), s = semente * 7.3;
  let d = "";
  for (let y = passo / 2; y < h; y += passo) {
    for (let x = passo / 2; x < w; x += passo) {
      const u = x / w, v = y / h;
      const c = centro + .16 * Math.sin(u * 5.2 + s) + .07 * Math.sin(u * 11 + s * 2.1);
      const k = Math.max(0, 1 - Math.abs(v - c) / (.2 + .12 * Math.sin(u * 3 + s)));
      const r = (Math.pow(k, 1.6) * .42 + .045) * passo;
      const op = (.16 + .62 * k * (.35 + .65 * u)) * (1 - .85 * calmo(x, y));
      if (op > .02) d += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" opacity="${op.toFixed(2)}"/>`;
    }
  }
  return `<g fill="#fff">${d}</g>`;
}

/** Quebra em linhas; palavra maior que a linha é partida, para nunca sair da peça. */
function quebrarTexto(t: string, max: number, larg: (s: string) => number): string[] {
  const saida: string[] = [];
  for (const par of t.split("\n")) {
    let atual = "";
    for (let p of par.split(/\s+/).filter(Boolean)) {
      const junto = atual ? `${atual} ${p}` : p;
      if (larg(junto) <= max) { atual = junto; continue; }
      if (atual) saida.push(atual);
      while (larg(p) > max && p.length > 1) {
        let n = p.length - 1;
        while (n > 1 && larg(p.slice(0, n)) > max) n--;
        saida.push(p.slice(0, n));
        p = p.slice(n);
      }
      atual = p;
    }
    if (atual) saida.push(atual);
    // sem palavra sozinha na última linha
    const pen = saida[saida.length - 2]?.split(" ") ?? [];
    if (saida.length > 1 && atual && !atual.includes(" ") && pen.length >= 3) {
      const nova = `${pen.pop()} ${atual}`;
      if (larg(nova) <= max) saida.splice(-2, 2, pen.join(" "), nova);
    }
  }
  return saida;
}

/** O SVG da peça. De pé: o alto, a foto ou o sinal, e o texto embaixo. Deitada: o texto numa coluna. */
export function svgPeca(p: Peca, medir: Medir, logo: string): { svg: string; cabe: boolean } {
  const { w, h, seguro = [0, 0], coluna } = FORMATOS[p.formato], f = FAMILIAS[p.familia];
  const deitada = w > h * 1.2;
  const u = deitada ? Math.min(w, h * (coluna ? 1.75 : 1.3)) : w; // a medida de que saem as letras
  const M = u * .065;
  const x0 = coluna ? w * coluna[0] : M;
  const x1 = coluna ? w * coluna[1] : deitada ? (p.foto ? w * .56 : w * .7) : w - M;
  const xSelo = deitada && !p.foto ? w - M : x1; // sem foto, o selo vai até a borda
  const larg = x1 - x0, topo = seguro[0] + M, chao = h - seguro[1] - M;
  const TIT = "Archivo", TXT = "Instrument Sans";
  const med = (t: string, fam: string, peso: number, tam: number, esp: number) =>
    medir(t, fam, peso, "normal", tam) + esp * tam * Math.max(0, [...t].length - 1);
  const txt = (t: string, x: number, y: number, tam: number, fam: string, peso: number, esp = 0, op = 1, fim = false) =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${fam}" font-weight="${peso}" font-size="${tam.toFixed(1)}"` +
    `${esp ? ` letter-spacing="${(esp * tam).toFixed(2)}"` : ""}${op < 1 ? ` fill-opacity="${op}"` : ""}${fim ? ' text-anchor="end"' : ""} fill="#fff">${escXml(t)}</text>`;

  // o alto: a marca e o selo
  const partes: string[] = [];
  const hLogo = u * (deitada ? .27 : .34) * 214 / 1253, wLogo = hLogo * 1253 / 214;
  partes.push(`<image href="data:image/png;base64,${logo}" x="${x0.toFixed(1)}" y="${topo.toFixed(1)}" width="${wLogo.toFixed(1)}" height="${hLogo.toFixed(1)}"/>`);
  let cabe = true;
  if (p.selo) {
    let tam = u * .028;
    const livre = xSelo - x0 - wLogo - u * .1;
    const lg = med(p.selo, TXT, 500, tam, 0);
    if (lg > livre) tam = Math.max(tam * .72, tam * livre / lg);
    const real = med(p.selo, TXT, 500, tam, 0);
    if (real > livre) cabe = false;
    const base = topo + hLogo / 2 + tam * .35;
    partes.push(txt(p.selo, xSelo, base, tam, TXT, 500, 0, 1, true));
    if (p.destacar_selo) partes.push(`<circle cx="${(xSelo - real - tam * .75).toFixed(1)}" cy="${(base - tam * .35).toFixed(1)}" r="${(tam * .32).toFixed(1)}" fill="#CEDC00"/>`);
  }
  const abaixoDoAlto = topo + hLogo + M * .8;

  // o texto, medido de baixo para cima; o título encolhe até caber
  const fotoMin = p.foto && !deitada ? h * .34 : 0;
  let tamTit = u * (p.numero ? .075 : .114), k = 1;
  let blocos: { alt: number; des: (y: number) => string }[] = [], alt = 0;
  for (let n = 0; n < 16; n++) {
    blocos = [];
    if (p.numero) {
      let t = u * .25 * k;
      const l = med(p.numero, TIT, 400, t, -.05);
      if (l > larg) t *= larg / l;
      blocos.push({ alt: t * .8 + u * .035, des: (y) => txt(p.numero!, x0 - t * .03, y + t * .74, t, TIT, 400, -.05) });
    }
    const tit = quebrarTexto(p.titulo, larg, (s) => med(s, TIT, 450, tamTit, -.04));
    blocos.push({ alt: tit.length * tamTit * 1.0 - tamTit * .1, des: (y) => tit.map((l, i) => txt(l, x0 - tamTit * .03, y + tamTit * (i + .78), tamTit, TIT, 450, -.04)).join("") });
    if (p.apoio) {
      const t = u * .036 * Math.max(.8, k), ls = quebrarTexto(p.apoio, larg, (s) => med(s, TXT, 400, t, 0));
      blocos.push({ alt: u * .035 + ls.length * t * 1.4, des: (y) => ls.map((l, i) => txt(l, x0, y + u * .035 + t * (1.4 * i + 1), t, TXT, 400, 0, .9)).join("") });
    }
    if (p.linhas.length) {
      const t = u * .031 * Math.max(.8, k), pad = t * .75, cr = larg * .28;
      const ls = p.linhas.map((l) => [
        quebrarTexto(l.rotulo, cr - pad * 2, (s) => med(s, TXT, 400, t, 0)), quebrarTexto(l.valor, larg - cr - pad * 2, (s) => med(s, TXT, 500, t, 0)),
      ]);
      const alts = ls.map(([a, b]) => Math.max(a.length, b.length) * t * 1.3 + pad * 1.1);
      const total = alts.reduce((a, b) => a + b, 0) + pad * .8;
      blocos.push({ alt: u * .045 + total, des: (y) => {
        let yy = y + u * .045;
        let s = `<rect x="${x0.toFixed(1)}" y="${yy.toFixed(1)}" width="${larg.toFixed(1)}" height="${total.toFixed(1)}" rx="${(u * .022).toFixed(1)}" fill="#fff" fill-opacity=".12"/>`;
        yy += pad * .4;
        ls.forEach(([a, b], i) => {
          a.forEach((l, j) => { s += txt(l, x0 + pad * 1.2, yy + pad * .55 + t * (1.3 * j + 1), t, TXT, 400, 0, .85); });
          b.forEach((l, j) => { s += txt(l, x0 + cr, yy + pad * .55 + t * (1.3 * j + 1), t, TXT, 500); });
          yy += alts[i];
        });
        return s;
      } });
    }
    if (p.credito) {
      const t = Math.max(u * .02, 13), ls = quebrarTexto(p.credito, larg, (s) => med(s, TXT, 400, t, 0));
      blocos.push({ alt: u * .03 + ls.length * t * 1.35, des: (y) => ls.map((l, i) => txt(l, x0, y + u * .03 + t * (1.35 * i + 1), t, TXT, 400, 0, .85)).join("") });
    }
    alt = blocos.reduce((s, b) => s + b.alt, 0);
    if (alt <= chao - abaixoDoAlto - fotoMin - (fotoMin ? M * .7 : 0)) break;
    if (n === 15) cabe = false;
    k *= .93; tamTit *= .93;
  }
  const yTexto = chao - alt;
  let y = yTexto;
  for (const b of blocos) { partes.push(b.des(y)); y += b.alt; }

  // atrás do texto: o campo de cor, e a foto ou o sinal
  const luz = forcaDaLuz(f.base, f.luz);
  let fundo = `<rect width="${w}" height="${h}" fill="${f.base}"/><rect width="${w}" height="${h}" fill="url(#s)"/><rect width="${w}" height="${h}" fill="url(#l)"/>`;
  let defs = `<radialGradient id="l" cx="0" cy="0" r="1" gradientTransform="translate(.92 0) scale(.95 .7)"><stop offset="0" stop-color="${f.luz}" stop-opacity="${luz}"/><stop offset=".7" stop-color="${f.luz}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="s" cx="0" cy="0" r="1" gradientTransform="translate(0 1) scale(.9 .7)"><stop offset="0" stop-color="${f.sombra}"/><stop offset=".72" stop-color="${f.sombra}" stop-opacity="0"/></radialGradient>`;
  if (p.foto) {
    const r = coluna ? { x: M, y: M, w: x0 - M * 2.2, h: h - 2 * M }
      : deitada ? { x: x1 + M, y: M, w: w - x1 - 2 * M, h: h - 2 * M }
      : { x: M, y: abaixoDoAlto, w: w - 2 * M, h: yTexto - abaixoDoAlto - M * .7 };
    const corte = { centro: "xMidYMid", topo: "xMidYMin", base: "xMidYMax", esquerda: "xMinYMid", direita: "xMaxYMid" }[p.foto.posicao] ?? "xMidYMid";
    const box = `x="${r.x.toFixed(1)}" y="${r.y.toFixed(1)}" width="${r.w.toFixed(1)}" height="${r.h.toFixed(1)}"`;
    defs += `<clipPath id="f"><rect ${box} rx="${(u * .03).toFixed(1)}"/></clipPath>`;
    fundo += `<g clip-path="url(#f)"><image href="data:${p.foto.mime};base64,${base64(p.foto.bytes)}" ${box} preserveAspectRatio="${corte} slice"/></g>`;
  } else {
    const centro = deitada ? .5 : Math.min(.5, Math.max(.24, (abaixoDoAlto + yTexto) / 2 / h));
    const folga = u * .05, ramo = u * .12;
    fundo += pontosDoSinal(w, h, p.semente, centro, (x, yy) => {
      const alto = Math.min(1, Math.max(0, (topo + hLogo + folga + ramo - yy) / ramo)); // a marca e o selo
      const emY = Math.min(1, Math.max(0, (yy - (yTexto - folga - ramo * .4)) / ramo));
      const emX = !deitada ? 1 : coluna ? Math.min(1, Math.max(0, (x - (x0 - ramo)) / ramo)) : Math.min(1, Math.max(0, (x1 + ramo - x) / ramo));
      return Math.max(alto * (deitada && !p.selo ? emX : 1), emY * emX);
    });
  }
  return { cabe, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${fundo}${partes.join("")}</svg>` };
}

/* ---------------- o banco de imagens ---------------- */

interface Foto {
  banco: string; banco_id: string; pagina: string | null; imagem: string | null; descricao: string | null; tema: string | null;
  tema_nome: string | null; familia: string | null; tags: string[] | null; autor: string | null; licenca: string | null; enquadramento: string | null;
}
const bancoDeFotos = async (cx: Conexao) =>
  ((await rpc<{ fotos?: Foto[] }>(cx, "fotos_banco_publico", {}))?.fotos ?? []).filter((f) => f.imagem && /^https:\/\//.test(f.imagem));
const ehIA = (f: Foto) => /gerad[ao] com IA/i.test(`${(f.tags ?? []).join(" ")} ${f.licenca ?? ""}`);
const creditoFoto = (f: Foto) => ehIA(f) ? "Imagem gerada com IA, NeuroDynamics"
  : `Foto: ${f.autor ?? "autoria não informada"}${({ unsplash: " / Unsplash", pexels: " / Pexels" } as Record<string, string>)[f.banco] ?? ""}`;

/** O endereço na largura pedida: o Unsplash e o Pexels redimensionam; os outros vêm como estão. */
export function fotoNaLargura(url: string, largura: number): string {
  const u = new URL(url);
  if (u.hostname === "images.unsplash.com") {
    for (const [k, v] of Object.entries({ w: String(largura), fm: "jpg", q: "82", fit: "max" })) u.searchParams.set(k, v);
  } else if (u.hostname === "images.pexels.com") {
    u.search = `?auto=compress&cs=tinysrgb&w=${largura}`;
  }
  return u.toString();
}

const MAX_FOTO = 12 * 1024 * 1024;
async function baixarFoto(url: string): Promise<{ bytes: Uint8Array; mime: string }> {
  const r = await fetch(url);
  if (!r.ok) throw new ErroFerramenta(`A foto não abriu (${r.status}). Escolha outra em buscar_fotos.`);
  if (Number(r.headers.get("content-length") ?? 0) > MAX_FOTO) throw new ErroFerramenta("A foto passa de 12 MB. Escolha outra em buscar_fotos.");
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > MAX_FOTO) throw new ErroFerramenta("A foto passa de 12 MB. Escolha outra em buscar_fotos.");
  const mime = bytes[0] === 0xFF && bytes[1] === 0xD8 ? "image/jpeg" : bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : null;
  if (!mime) throw new ErroFerramenta("A foto não está em JPG nem em PNG. Escolha outra em buscar_fotos.");
  return { bytes, mime };
}

/* ---------------- as ferramentas do perfil ---------------- */

const FERRAMENTAS_MARCA: Ferramenta[] = [
  {
    name: "verificar_acesso",
    title: "Verificar acesso",
    description:
      "CHAME PRIMEIRO, em toda conversa. Diz quem é a pessoa conectada, o status dela como membro da NeuroDynamics e se ela " +
      "pode criar peças (acesso ao Studio). Com membro_ativo falso, não crie nada e não use as outras ferramentas. Com " +
      "pode_criar falso, não crie publicações, documentos, apresentações nem vídeos: só agenda, fotos, guia e revisão.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    rodar: async (cx) => {
      const { reg, eu, ativo } = await situacaoMembro(cx);
      const criar = ativo && await podeCriar(cx);
      return {
        membro_ativo: ativo, pode_criar: criar, nome: eu?.nome ?? null, registro: reg, cargo: eu?.cargo ?? null, status: eu?.status ?? null,
        ...(!ativo ? { motivo: reg == null || !eu ? "A conta não está ligada a um membro." : "O status não é de membro ativo." }
          : !criar ? { motivo: "Sem acesso ao Studio. Quem libera é a gestão do Studio, em Studio, Configurações, Acesso e aprovação." } : {}),
        hoje: hojeSP(), fuso: "America/Sao_Paulo",
      };
    },
  },
  {
    name: "guia_da_marca",
    title: "Guia da marca",
    description:
      "As regras da marca em vigor: cor, letra, composição, texto, fotos, formatos e a lista de revisão de layout. Leia antes de criar ou " +
      "revisar qualquer peça. Vale mais que a cópia que veio na skill.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    rodar: async () => {
      const r = await fetch(`${URL_KIT}/marca.md`);
      if (!r.ok) throw new ErroFerramenta("O guia da marca não abriu agora. Use a cópia que veio na skill.");
      return { guia: await r.text() };
    },
  },
  {
    name: "buscar_fotos",
    title: "Buscar fotos",
    description:
      "Busca no banco de imagens da marca, só com as fotos aprovadas. Devolve o foto_id (para gerar_peca), a descrição, o tema, " +
      "a família de cor, o crédito e o link para baixar. As primeiras vêm também como imagem, para escolher olhando. Use só " +
      "fotos daqui, a menos que a pessoa envie as dela. Temas: dispositivos, eletronica, reabilitacao, neuro, digital, " +
      "laboratorio, equipe, sinais, hospital, cuidado, abstrato.",
    inputSchema: {
      type: "object",
      properties: {
        texto: { type: "string", description: "Na descrição, nas tags ou no autor. As descrições estão em português ou inglês: tente os dois." },
        tema: { type: "string" },
        familia: { type: "string", enum: Object.keys(FAMILIAS) },
        sem_ia: { type: "boolean", description: "Deixa de fora as imagens geradas com IA. Use em peça que mostra resultado, paciente ou equipe." },
        limite: { type: "integer", minimum: 1, maximum: 40, description: "Padrão 12." },
        previas: { type: "integer", minimum: 0, maximum: 4, description: "Quantas vêm como imagem. Padrão 3." },
      },
      additionalProperties: false,
    },
    rodar: async (cx, a) => {
      const simples = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const termos = simples(texto(a.texto, "texto", 80) ?? "").split(/\s+/).filter(Boolean);
      const todas = await bancoDeFotos(cx);
      const tema = texto(a.tema, "tema", 40)?.toLowerCase(), familia = umDe(a.familia, "familia", Object.keys(FAMILIAS));
      const achadas = todas.filter((f) => {
        const onde = simples([f.descricao, f.autor, f.tema_nome, ...(f.tags ?? [])].filter(Boolean).join(" "));
        return (!tema || f.tema === tema) && (!familia || f.familia === familia) && (!a.sem_ia || !ehIA(f)) && termos.every((t) => onde.includes(t));
      });
      const lista = achadas.slice(0, inteiro(a.limite, 12, 1, 40));
      const imagens = (await Promise.all(lista.slice(0, inteiro(a.previas, 3, 0, 4)).map(async (f) => {
        try {
          const b = await baixarFoto(fotoNaLargura(f.imagem!, 480));
          return b.bytes.length < 600_000 ? { ...b, id: f.banco_id } : null;
        } catch { return null; }
      }))).filter((x) => x !== null);
      return new ComImagem({
        total: achadas.length,
        ...(achadas.length ? {} : { temas: [...new Set(todas.map((f) => f.tema).filter(Boolean))] }),
        fotos: lista.map((f) => ({
          foto_id: f.banco_id, descricao: f.descricao, tema: f.tema, familia: f.familia, tags: f.tags ?? [], gerada_com_ia: ehIA(f),
          credito: creditoFoto(f), licenca: f.licenca, enquadramento: f.enquadramento, pagina: f.pagina, link: fotoNaLargura(f.imagem!, 1920),
        })),
        previas: imagens.map((i) => i.id),
      }, imagens);
    },
  },
  {
    name: "gerar_peca",
    title: "Gerar peça",
    description:
      "SÓ PARA QUEM TEM ACESSO AO STUDIO. Desenha uma peça pronta em PNG na marca da NeuroDynamics: campo de cor com luz e o sinal " +
      "em pontos, ou uma foto do banco, com a logo, o título e o apoio. Formatos: " +
      Object.entries(FORMATOS).map(([k, f]) => `${k} (${f.w}×${f.h}, ${f.uso})`).join(", ") + ". Famílias por assunto: " +
      Object.entries(FAMILIAS).map(([k, f]) => `${k} (${f.assunto})`).join(", ") + ". Carrossel: uma chamada por lâmina, com a mesma família e " +
      "sementes seguidas. Devolve a imagem e um link público com nome aleatório: não ponha dado sigiloso na peça. Não publica " +
      "nada: a publicação passa pela aprovação no Studio.",
    anotacoes: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        formato: { type: "string", enum: Object.keys(FORMATOS) },
        familia: { type: "string", enum: Object.keys(FAMILIAS), description: "Uma por peça, pelo assunto. Padrão: cortex." },
        titulo: { type: "string", maxLength: 110, description: "Curto, até umas 8 palavras. Caixa de frase, sem ponto final. Enter quebra a linha." },
        selo: { type: "string", maxLength: 36, description: "O assunto ou o evento, no alto à direita. Ex.: Pesquisa, Simpósio 2026." },
        destacar_selo: { type: "boolean", description: "O ponto em Synapse ao lado do selo. Só quando o selo é o que a peça chama: uma data, um agora." },
        apoio: { type: "string", maxLength: 180, description: "Uma frase embaixo do título." },
        numero: { type: "string", maxLength: 9, description: "Um dado em destaque, ex.: 3,2° ou 412. O título vira a explicação dele." },
        linhas: {
          type: "array", maxItems: 4, description: "Informações em pares. Ex.: Quando, Horário, Onde.",
          items: { type: "object", properties: { rotulo: { type: "string", maxLength: 20 }, valor: { type: "string", maxLength: 90 } }, required: ["rotulo", "valor"] },
        },
        evento_id: { type: "string", description: "Preenche título e linhas a partir de um evento da agenda." },
        foto_id: { type: "string", description: "Uma foto do banco (buscar_fotos). O crédito entra sozinho." },
        foto_posicao: { type: "string", enum: ["centro", "topo", "base", "esquerda", "direita"], description: "O lado da foto que fica ao recortar." },
        semente: { type: "integer", minimum: 1, maximum: 99, description: "Outro desenho do sinal. Padrão 1." },
      },
      required: ["formato"],
      additionalProperties: false,
    },
    rodar: async (cx, a, pessoa) => {
      if (!await podeCriar(cx)) throw new ErroFerramenta("Só quem tem acesso ao Studio cria peças. Quem libera é a gestão do Studio.");
      const formato = umDe(a.formato, "formato", Object.keys(FORMATOS));
      if (!formato) throw new ErroFerramenta(`Falta o formato: ${Object.keys(FORMATOS).join(", ")}.`);
      if (a.linhas != null && !Array.isArray(a.linhas)) throw new ErroFerramenta("linhas deve ser uma lista de {rotulo, valor}.");
      let titulo = texto(a.titulo, "titulo", 110);
      let linhas = (a.linhas as { rotulo?: unknown; valor?: unknown }[] | undefined)?.map((l) => ({
        rotulo: texto(l?.rotulo, "rotulo", 20, true)!, valor: texto(l?.valor, "valor", 90, true)!,
      }));
      if (a.evento_id != null) {
        const ev = exigirOk(await rpc<Retorno>(cx, "agenda_evento", { p_id: uuid(a.evento_id, "evento_id") }), "ler o evento").evento as Record<string, unknown> | undefined;
        if (!ev) throw new ErroFerramenta("Não achei esse evento, ou você não tem acesso.");
        titulo ??= String(ev.titulo ?? "").slice(0, 110);
        linhas ??= linhasDoEvento(ev);
      }
      if (!titulo) throw new ErroFerramenta("Falta o título (ou um evento_id).");
      if (linhas && linhas.length > 4) throw new ErroFerramenta("No máximo 4 linhas.");

      let foto: Peca["foto"], ficha: Foto | undefined;
      if (a.foto_id != null) {
        ficha = (await bancoDeFotos(cx)).find((f) => f.banco_id === a.foto_id);
        if (!ficha) throw new ErroFerramenta("Essa foto não está no banco de imagens aprovado. Use um foto_id de buscar_fotos.");
        const posicao = umDe(a.foto_posicao, "foto_posicao", ["centro", "topo", "base", "esquerda", "direita"]) ?? "centro";
        foto = { ...await baixarFoto(fotoNaLargura(ficha.imagem!, FORMATOS[formato].w)), posicao };
      }
      const peca: Peca = {
        formato, familia: umDe(a.familia, "familia", Object.keys(FAMILIAS)) ?? "cortex", titulo, linhas: linhas ?? [],
        selo: texto(a.selo, "selo", 36), destacar_selo: a.destacar_selo === true, apoio: texto(a.apoio, "apoio", 180), numero: texto(a.numero, "numero", 9),
        credito: ficha ? creditoFoto(ficha) : undefined, semente: inteiro(a.semente, 1, 1, 99), foto,
      };
      const motor = await carregarMotor();
      const { svg, cabe } = svgPeca(peca, motor.medir, motor.logos.nro);
      if (!cabe) throw new ErroFerramenta(`O texto não cabe no formato ${formato}. Encurte o título, o selo ou as linhas, ou use um formato mais alto.`);
      const png = motor.png(svg);
      const url = await guardarArte(pessoa, png);
      const { w, h } = FORMATOS[formato];
      return new ComImagem({
        peca: `${w}×${h} PNG`, link_da_imagem: url,
        ...(url ? {} : { aviso: "A imagem não foi guardada. Ela segue anexa aqui." }),
        formato, familia: peca.familia, titulo, ...(ficha ? { credito: peca.credito } : {}),
        texto_alternativo: [peca.numero, titulo, peca.apoio, ...peca.linhas.map((l) => `${l.rotulo}: ${l.valor}`)].filter(Boolean).join(". "),
        proximo_passo: "Olhe a imagem com a lista de revisão do guia_da_marca antes de entregar. Para publicar, a pessoa leva ao Studio (https://studio.neurodynamics.dev), que cuida da aprovação.",
      }, png);
    },
  },
];

/** Do perfil completo, o que a skill também usa: a agenda, e os colegas para convidar. */
const DA_AGENDA = ["agenda", "evento", "criar_evento", "editar_evento", "cancelar_evento", "responder_convite", "colegas"];

export const FERRAMENTAS: Ferramenta[] = [...FERRAMENTAS_LEITURA, ...FERRAMENTAS_ESCRITA, FERRAMENTA_EMAIL, FERRAMENTA_ARTE];
export const POR_PERFIL: Record<Perfil, Ferramenta[]> = {
  soma: FERRAMENTAS,
  marca: [...FERRAMENTAS_MARCA, ...FERRAMENTAS.filter((f) => DA_AGENDA.includes(f.name))],
};

/* ---------------- o protocolo (JSON-RPC 2.0) ---------------- */

interface Pedido { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown>; }

const INSTRUCOES =
  "SOMA é a plataforma interna da NeuroDynamics. Estas ferramentas leem e escrevem, com a permissão da pessoa " +
  "conectada, as tarefas (Atividades), a agenda, a presença no LABBIO e as notificações, e mostram a equipe com o " +
  "e-mail institucional. Tudo o que é escrito fica marcado no SOMA como feito pelo conector, e vale o que a pessoa " +
  "pode fazer no portal. Datas em AAAA-MM-DD, fuso America/Sao_Paulo. Use quem_sou_eu para saber quem é a pessoa, " +
  "qual é o dia de hoje e se ela pode enviar e-mails (Liderança) e gerar artes (Studio). Pessoas entram por registro " +
  "(ferramenta colegas). Antes de criar evento com convidados, enviar e-mail ou apagar algo, confirme com a pessoa. " +
  "São dados internos: não os repasse para fora da conversa sem a pessoa pedir.";

const INSTRUCOES_MARCA =
  "O conector de criação da NeuroDynamics: peças na marca, banco de imagens e agenda da equipe. Comece sempre por " +
  "verificar_acesso. Sem membro_ativo, pare e diga o motivo. Sem pode_criar, não crie publicações, documentos, apresentações " +
  "nem vídeos. Leia guia_da_marca antes de criar ou revisar. Peças prontas saem de gerar_peca; não desenhe a logo nem imite a " +
  "marca com gerador de imagem. Este conector só escreve na agenda. Antes de criar, mudar ou cancelar evento, mostre título, data, " +
  "horário, lugar e convidados e espere a confirmação: os convidados recebem aviso. Datas em AAAA-MM-DD, fuso America/Sao_Paulo. " +
  "São dados internos: não os repasse para fora da conversa sem a pessoa pedir.";

export function negociarProtocolo(pedida: unknown): string {
  return typeof pedida === "string" && PROTOCOLOS.includes(pedida) ? pedida : PROTOCOLOS[0];
}

function erro(id: Pedido["id"], code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

/** Responde um pedido JSON-RPC. Notificação (sem id) devolve null. */
export async function atender(p: Pedido, pessoa: Pessoa, perfil: Perfil = "soma"): Promise<Record<string, unknown> | null> {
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
        serverInfo: perfil === "marca" ? { name: "neurodynamics-marca", title: "NeuroDynamics, marca e agenda", version: VERSAO }
          : { name: "soma", title: "SOMA · NeuroDynamics", version: VERSAO },
        instructions: perfil === "marca" ? INSTRUCOES_MARCA : INSTRUCOES,
      });
    case "ping":
      return ok({});
    case "tools/list":
      return ok({
        tools: POR_PERFIL[perfil].map(({ name, title, description, inputSchema, anotacoes }) =>
          ({ name, title, description, inputSchema, annotations: { title, ...(anotacoes ?? SO_LEITURA) } })),
      });
    case "tools/call": {
      const nome = p.params?.name;
      const f = POR_PERFIL[perfil].find((x) => x.name === nome);
      if (!f) return erro(p.id, -32602, `Ferramenta desconhecida: ${String(nome)}`);
      const args = (p.params?.arguments ?? {}) as Args;
      if (typeof args !== "object" || Array.isArray(args)) return erro(p.id, -32602, "arguments deve ser um objeto.");
      try {
        if (perfil === "marca" && f.name !== "verificar_acesso") await exigirMembroAtivo({ token: pessoa.token });
        const saida = await f.rodar({ token: pessoa.token }, args, pessoa);
        const dados = saida instanceof ComImagem ? saida.dados : saida;
        const content: Record<string, unknown>[] = [{ type: "text", text: JSON.stringify(dados, null, 1) }];
        if (saida instanceof ComImagem) for (const i of saida.imagens) content.push({ type: "image", data: base64(i.bytes), mimeType: i.mime });
        return ok({
          content,
          structuredContent: dados && typeof dados === "object" && !Array.isArray(dados) ? dados : { dados },
          isError: false,
        });
      } catch (e) {
        const leitura = !f.anotacoes || f.anotacoes.readOnlyHint;
        const limite = e instanceof ErroBanco ? limiteDoConector(e.corpo) : null;
        const msg = e instanceof ErroFerramenta ? e.message
          : limite ? `Limite do conector: ${limite}`
          : e instanceof ErroBanco && (e.status === 401 || e.status === 403 || /42501/.test(e.corpo))
          ? `O SOMA recusou ${leitura ? "a leitura" : "o pedido"} para esta conta.`
          : e instanceof ErroBanco && faltaNoBanco(e)
          ? "Esta parte do SOMA ainda não existe neste banco (migração pendente)."
          : leitura ? "Falha ao ler o SOMA. Tente de novo em instantes."
          : "Falha ao gravar no SOMA. Confira na tela do portal se a mudança entrou antes de tentar de novo.";
        if (!(e instanceof ErroFerramenta) && !limite) console.error(`[mcp] ${f.name}:`, e);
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

  const perfil: Perfil = /\/mcp\/marca(\/|$)/.test(caminho) ? "marca" : "soma";

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  if (/\/(\.well-known\/)?oauth-protected-resource(\/.*)?$/.test(caminho)) {
    if (req.method !== "GET") return json({ error: "método não permitido" }, 405, { Allow: "GET" });
    return json(metadadosRecurso(perfil), 200, { "Cache-Control": "public, max-age=3600" });
  }

  if (req.method !== "POST") {
    // sem stream do servidor (GET) e sem sessão para encerrar (DELETE)
    return json({ error: "Use POST com JSON-RPC." }, 405, { Allow: "POST, OPTIONS" });
  }

  const pessoa = await identificar(req, perfil);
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
  const respostas = (await Promise.all(pedidos.map((p) => atender(p, pessoa, perfil)))).filter((r) => r !== null);
  if (!respostas.length) return new Response(null, { status: 202, headers: CORS });

  const iniciou = pedidos.find((p) => p?.method === "initialize");
  const extra: Record<string, string> = iniciou
    ? { "MCP-Protocol-Version": negociarProtocolo(iniciou.params?.protocolVersion) } : {};
  return json(lote ? respostas : respostas[0], 200, extra);
}

(globalThis as { Deno?: { serve?: (h: (r: Request) => Promise<Response>) => void } }).Deno?.serve?.(servir);
