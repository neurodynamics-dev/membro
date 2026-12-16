/* ============================================================
   studio-instagram — Edge Function do Studio
   NeuroDynamics

   A conta do Instagram da equipe, pela API oficial da Meta: conectar
   (o token vai para o Vault), ler os números (a conta, os posts, o
   público) e, desde a 1.2.0, publicar o que foi aprovado, na hora
   marcada. Desde a 1.5.0, também o Figma: o token pessoal no Vault e
   "Puxar do Figma" (PARTE 4).

   Chamadas aceitas (POST, corpo JSON, { "acao": … }):
     estado        o estado da conta conectada            quem entra no Studio
     conectar      { token, caminho, conta_id? }          admin
     desconectar                                          admin
     testar        o perfil e a cota de publicação        a gestão do Studio
     sincronizar   { escopo: tudo | diario | recentes }   a gestão, ou o relógio
     renovar       renova o token de 60 dias              admin, ou o relógio
     publicar      { publicacao_id?, ensaio? }            a gestão, ou o relógio (1.2.0)
     figma_estado  o Figma conectado ou não                quem entra no Studio (1.5.0)
     figma_conectar { token }                              admin
     figma_desconectar                                     admin
     figma_puxar   { publicacao_id }: a arte do frame      quem entra no Studio

   Quem chama: o relógio do banco (pg_cron → pg_net) manda o cabeçalho
   x-studio-cron com a senha do Vault (studio_cron_token); a tela manda
   o JWT de quem está logado, e o banco diz o que essa pessoa pode
   (papeis_atuais, studio_pode_acessar, studio_pode_aprovar).

   Os dois caminhos da Meta (PLANO.md, fase 0):
     instagram_login  graph.instagram.com, o token de 60 dias que o
                      painel do app gera; renovado toda semana
     facebook_login   graph.facebook.com, o token do usuário do sistema
                      do portfólio (não vence) e o id da conta do
                      Instagram (conta_id)

   Variáveis de ambiente (o Supabase já injeta as três primeiras):
     SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
     IG_GRAPH_VERSAO   opcional; a versão da Graph API (padrão v26.0)

   ARQUIVO ÚNICO, como as funções do SOMA: publicar é colar este arquivo
   no editor do painel (ou supabase functions deploy studio-instagram).
   Sem dependências: o banco é o PostgREST, por fetch, com a service
   role; a Meta é a Graph API, por fetch. A lógica pura vem primeiro
   (PARTE 1) e é testada no Node (testes/unidade/instagram.test.ts),
   que também simula a função inteira, com a Meta e o banco de mentira.
   ============================================================ */

/* ============================================================
   PARTE 1 — A LÓGICA (pura, testável)
   ============================================================ */

export type Caminho = "instagram_login" | "facebook_login";
export type Escopo = "tudo" | "diario" | "recentes";

export const VERSAO_PADRAO = "v26.0";
export function baseGraph(caminho: Caminho, versao = VERSAO_PADRAO): string {
  return (caminho === "facebook_login" ? "https://graph.facebook.com/" : "https://graph.instagram.com/") + versao + "/";
}

/* As métricas da conta, por dia (metric_type=total_value), e a coluna de
   cada uma em studio_ig_conta_dia. "views" substituiu "impressions"
   (abril de 2025). Pedidas juntas; a que a Meta recusar sai da lista. */
export const METRICAS_CONTA: Record<string, string> = {
  reach: "alcance",
  views: "visualizacoes",
  accounts_engaged: "contas_engajadas",
  total_interactions: "interacoes",
  likes: "curtidas",
  comments: "comentarios",
  shares: "compartilhamentos",
  saves: "salvos",
  replies: "respostas",
  profile_links_taps: "cliques_link",
  profile_views: "visitas_perfil",
};
/* os totais dos períodos (7, 14 e 30 dias): o que o painel mostra */
export const METRICAS_PERIODO = ["reach", "views", "accounts_engaged", "total_interactions"];

/* As métricas de cada post, pelo tipo. Stories têm as suas (e somem em
   24 horas); Reels ganham o tempo assistido. */
export function metricasDaMidia(produto?: string | null, tipo?: string | null): string[] {
  const p = String(produto || "").toUpperCase(), t = String(tipo || "").toUpperCase();
  if (p === "STORY") return ["reach", "views", "replies", "shares", "total_interactions"];
  if (p === "REELS" || (t === "VIDEO" && p !== "FEED"))
    return ["reach", "views", "likes", "comments", "saved", "shares", "total_interactions", "ig_reels_avg_watch_time"];
  return ["reach", "views", "likes", "comments", "saved", "shares", "total_interactions", "profile_visits", "follows"];
}
const COLUNA_MIDIA: Record<string, string> = {
  reach: "alcance", views: "visualizacoes", likes: "curtidas", comments: "comentarios", saved: "salvos",
  shares: "compartilhamentos", total_interactions: "interacoes", profile_visits: "visitas_perfil",
  follows: "seguiram", replies: "respostas", ig_reels_avg_watch_time: "tempo_medio_ms",
};

interface ItemInsight {
  name: string;
  values?: { value: unknown; end_time?: string }[];
  total_value?: { value?: number; breakdowns?: { dimension_keys?: string[]; results?: { dimension_values?: string[]; value?: number }[] }[] };
}
const numero = (v: unknown): number | null => typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null;

/* {data:[{name, total_value:{value}}]} → { alcance: 12, … } */
export function lerTotais(json: { data?: ItemInsight[] }, mapa: Record<string, string>): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const it of json.data ?? []) {
    const col = mapa[it.name]; if (!col) continue;
    out[col] = numero(it.total_value?.value ?? it.values?.[0]?.value);
  }
  return out;
}
/* follows_and_unfollows, com o recorte follow_type: quem seguiu e quem deixou */
export function lerSeguiram(json: { data?: ItemInsight[] }): { seguidores_novos: number | null; deixaram_de_seguir: number | null } {
  const it = (json.data ?? []).find(x => x.name === "follows_and_unfollows");
  const res = it?.total_value?.breakdowns?.[0]?.results ?? [];
  const de = (k: string) => numero(res.find(r => (r.dimension_values ?? []).some(v => v.toUpperCase() === k))?.value);
  return { seguidores_novos: de("FOLLOWER") ?? de("FOLLOW"), deixaram_de_seguir: de("NON_FOLLOWER") ?? de("UNFOLLOW") };
}
/* follower_count (period=day): a série de seguidores novos por dia */
export function lerSerieSeguidores(json: { data?: ItemInsight[] }, fuso = FUSO): Record<string, number> {
  const it = (json.data ?? []).find(x => x.name === "follower_count");
  const out: Record<string, number> = {};
  for (const v of it?.values ?? []) {
    if (!v.end_time) continue;
    /* o end_time é o fim do dia: o dia é o anterior a ele, no fuso */
    const fim = new Date(v.end_time); const d = diaNoFuso(new Date(fim.getTime() - 3600e3), fuso);
    const n = numero(v.value); if (n != null) out[d] = n;
  }
  return out;
}
/* follower_demographics com breakdown: { "25-34": 120, … } */
export function lerPublico(json: { data?: ItemInsight[] }): Record<string, number> {
  const out: Record<string, number> = {};
  for (const it of json.data ?? []) for (const b of it.total_value?.breakdowns ?? [])
    for (const r of b.results ?? []) { const k = (r.dimension_values ?? []).join(" · "); const n = numero(r.value); if (k && n != null) out[k] = n; }
  return out;
}
export function lerMetricasMidia(json: { data?: ItemInsight[] }): Record<string, number | null> {
  return lerTotais(json, COLUNA_MIDIA);
}

/* Os dias são os de Brasília: o painel fala do "dia" da equipe. */
export const FUSO = "America/Sao_Paulo";
export function diaNoFuso(d: Date, fuso = FUSO): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const g = (t: string) => p.find(x => x.type === t)?.value;
  return `${g("year")}-${g("month")}-${g("day")}`;
}
export function somarDias(dia: string, n: number): string {
  const d = new Date(dia + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
/* o começo de um dia de Brasília, em segundos (since/until da Graph API) */
export function inicioDoDia(dia: string): number {
  return Math.floor(new Date(dia + "T03:00:00Z").getTime() / 1000);   /* Brasília: UTC-3, sem horário de verão desde 2019 */
}

/* Quais posts têm as métricas coletadas agora:
     recentes  publicados nas últimas 48 horas (e os stories no ar, de 24 h)
     diario    os dos últimos 30 dias
     tudo      todos os que vieram (a primeira conexão) */
export interface MidiaIG { id: string; timestamp?: string; media_product_type?: string; media_type?: string }
export function escolherMidias(midias: MidiaIG[], agora: Date, escopo: Escopo): MidiaIG[] {
  const idade = (m: MidiaIG) => m.timestamp ? (agora.getTime() - new Date(m.timestamp).getTime()) / 3600e3 : Infinity;
  if (escopo === "tudo") return midias;
  if (escopo === "recentes") return midias.filter(m => idade(m) <= (String(m.media_product_type).toUpperCase() === "STORY" ? 24 : 48));
  return midias.filter(m => idade(m) <= 30 * 24);
}

/* O que um erro da Graph API quer dizer, para quem vai ler a tela. */
export interface ErroGraph { tipo: "token" | "limite" | "metrica" | "permissao" | "midia" | "outro"; codigo?: number; mensagem: string }
export function classificarErro(json: unknown, status = 400): ErroGraph {
  const e = (json as { error?: { code?: number; error_subcode?: number; message?: string } })?.error ?? {};
  const c = Number(e.code), msg = String(e.message || `HTTP ${status}`);
  if (c === 190 || status === 401) return { tipo: "token", codigo: c, mensagem: "O token da Meta não vale mais: conecte a conta de novo em Configurações › Integrações. (" + msg + ")" };
  if ([4, 17, 32, 613].includes(c) || status === 429) return { tipo: "limite", codigo: c, mensagem: "A Meta pediu uma pausa (limite de chamadas). A próxima coleta tenta de novo. (" + msg + ")" };
  if (c === 100 && /metric/i.test(msg)) return { tipo: "metrica", codigo: c, mensagem: msg };
  if (c === 10 || (c >= 200 && c < 300)) return { tipo: "permissao", codigo: c, mensagem: "O app da Meta não tem a permissão para isso: confira as permissões do token (PLANO.md, fase 0). (" + msg + ")" };
  if (c === 9004 || c === 36003 || c === 2207026 || /media|image|aspect|format/i.test(msg)) return { tipo: "midia", codigo: c, mensagem: msg };
  return { tipo: "outro", codigo: Number.isFinite(c) ? c : undefined, mensagem: msg };
}

/* ---------------- a publicação (1.2.0) ----------------
   As regras do Instagram para o que a API aceita, conferidas antes de
   criar o contêiner: o Studio recusa aqui o que a Meta recusaria lá,
   com o porquê em português. */
export interface ImagemPub { caminho: string; largura?: number; altura?: number; tipo?: string; publicar?: string; alt?: string }
export interface PublicacaoPub {
  id: string; codigo?: string; titulo?: string; status: string; formato?: string | null; redes?: string[] | null;
  legenda?: string | null; primeiro_comentario?: string | null; texto_alt?: string | null; colaboradores?: string | null;
  imagens?: ImagemPub[] | null; video?: { caminho: string; capa?: string } | null; versao?: number;
}
export const LIMITES_IG = { legenda: 2200, hashtags: 30, mencoes: 20, carrossel: 10, colaboradores: 3, proporcaoMin: 4 / 5, proporcaoMax: 1.91 };
export function conferirParaPublicar(p: PublicacaoPub): string[] {
  const erros: string[] = [];
  const leg = p.legenda || "";
  if (leg.length > LIMITES_IG.legenda) erros.push(`A legenda tem ${leg.length} caracteres; o Instagram aceita ${LIMITES_IG.legenda}.`);
  const tags = leg.match(/(^|\s)#[\p{L}\p{N}_]+/gu) || [];
  if (tags.length > LIMITES_IG.hashtags) erros.push(`A legenda tem ${tags.length} hashtags; o Instagram aceita ${LIMITES_IG.hashtags}.`);
  const men = leg.match(/(^|\s)@[\w.]+/g) || [];
  if (men.length > LIMITES_IG.mencoes) erros.push(`A legenda marca ${men.length} contas; o Instagram aceita ${LIMITES_IG.mencoes}.`);
  const formato = p.formato || "imagem";
  const imgs = (p.imagens || []).filter(i => i && i.caminho);
  if (formato === "reels"){
    if (!p.video?.caminho) erros.push("Reels precisa do vídeo final (mp4): suba em Subir artes prontas, na publicação.");
  } else if (!imgs.length) erros.push("A publicação não tem arte.");
  if (formato === "carrossel" && imgs.length < 2) erros.push("Um carrossel precisa de pelo menos 2 imagens.");
  if (imgs.length > LIMITES_IG.carrossel) erros.push(`São ${imgs.length} imagens; pela API, o carrossel do Instagram aceita até ${LIMITES_IG.carrossel}.`);
  /* a API só aceita JPEG: o PNG precisa do JPEG de publicação, que o Studio gera ao salvar */
  for (const [k, i] of imgs.entries())
    if (!i.publicar && (i.tipo === "image/png" || /\.png$/i.test(i.caminho)))
      erros.push(`A imagem ${k + 1} é PNG e o Instagram só aceita JPEG: salve a arte de novo, no criador ou em Trocar as artes, e o Studio gera o JPEG.`);
  if (formato !== "stories" && formato !== "reels") for (const [k, i] of imgs.entries()){
    if (!i.largura || !i.altura) continue;
    const r = i.largura / i.altura;
    if (r < LIMITES_IG.proporcaoMin - 0.01 || r > LIMITES_IG.proporcaoMax + 0.01)
      erros.push(`A imagem ${k + 1} tem ${i.largura} × ${i.altura}: no feed, o Instagram aceita de 4:5 a 1,91:1.`);
  }
  if (formato === "stories" && imgs.length > 1) erros.push("Um story é uma imagem só: use uma publicação por story.");
  const colab = colaboradoresDe(p.colaboradores);
  if (colab.length > LIMITES_IG.colaboradores) erros.push(`São ${colab.length} colaboradores; o Instagram aceita convidar até ${LIMITES_IG.colaboradores}.`);
  return erros;
}
export function colaboradoresDe(txt?: string | null): string[] {
  return [...new Set(String(txt || "").split(/[\s,;]+/).map(x => x.trim().replace(/^@/, "")).filter(x => /^[\w.]{1,30}$/.test(x)))];
}
/* o arquivo que vai para a Meta: o JPEG de publicação, quando há (a API só aceita JPEG) */
export function arquivoParaPublicar(i: ImagemPub): string { return i.publicar || i.caminho; }
export function textoAlt(p: PublicacaoPub, i: ImagemPub, k: number): string | undefined {
  const t = (i.alt || (k === 0 ? p.texto_alt : "") || "").trim();
  return t ? t.slice(0, 1000) : undefined;
}

/* ============================================================
   PARTE 2 — A FUNÇÃO
   ============================================================ */

interface Config { url: string; anon: string; servico: string; versao: string; fetch: typeof fetch; agora: () => Date; esperar: (ms: number) => Promise<void> }
const env = (k: string): string => {
  const d = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno;
  return d?.env.get(k) ?? "";
};
let CFG: Config = {
  url: env("SUPABASE_URL"), anon: env("SUPABASE_ANON_KEY"), servico: env("SUPABASE_SERVICE_ROLE_KEY"),
  versao: env("IG_GRAPH_VERSAO") || VERSAO_PADRAO, fetch: (...a) => fetch(...a), agora: () => new Date(),
  esperar: ms => new Promise(ok => setTimeout(ok, ms)),
};
/* os testes trocam o banco, a Meta e o relógio */
export function configurar(c: Partial<Config>): void { CFG = { ...CFG, ...c }; }

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-studio-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function resposta(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

/* ---------------- o banco (PostgREST, service role) ---------------- */
async function rest(caminho: string, init: RequestInit = {}): Promise<Response> {
  return await CFG.fetch(`${CFG.url}/rest/v1/${caminho}`, {
    ...init,
    headers: { apikey: CFG.servico, Authorization: `Bearer ${CFG.servico}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}
async function ler<T>(caminho: string): Promise<T[]> {
  const r = await rest(caminho);
  if (!r.ok) throw new Error(`banco (${r.status}): ${(await r.text()).slice(0, 200)}`);
  return await r.json() as T[];
}
async function rpc<T>(nome: string, args: Record<string, unknown> = {}, token?: string): Promise<T> {
  const r = await CFG.fetch(`${CFG.url}/rest/v1/rpc/${nome}`, {
    method: "POST",
    headers: { apikey: token ? (CFG.anon || CFG.servico) : CFG.servico, Authorization: `Bearer ${token ?? CFG.servico}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`banco: ${nome} (${r.status}): ${txt.slice(0, 200)}`);
  return (txt ? JSON.parse(txt) : null) as T;
}
async function gravar(tabela: string, linhas: unknown, conflito?: string): Promise<void> {
  const lista = Array.isArray(linhas) ? linhas : [linhas];
  if (!lista.length) return;
  const r = await rest(tabela + (conflito ? `?on_conflict=${conflito}` : ""), {
    method: "POST", body: JSON.stringify(lista),
    headers: { Prefer: conflito ? "resolution=merge-duplicates,return=minimal" : "return=minimal" },
  });
  if (!r.ok) throw new Error(`banco: ${tabela} (${r.status}): ${(await r.text()).slice(0, 200)}`);
}
async function mudar(tabela: string, filtro: string, dados: Record<string, unknown>): Promise<void> {
  const r = await rest(`${tabela}?${filtro}`, { method: "PATCH", body: JSON.stringify(dados), headers: { Prefer: "return=minimal" } });
  if (!r.ok) throw new Error(`banco: ${tabela} (${r.status}): ${(await r.text()).slice(0, 200)}`);
}

/* ---------------- quem chama ---------------- */
export interface Chamador { relogio: boolean; registro: number | null; nome: string; admin: boolean; acessa: boolean; aprova: boolean; token?: string }
async function identificar(req: Request): Promise<Chamador | null> {
  const senha = req.headers.get("x-studio-cron");
  if (senha) {
    const certa = await rpc<string | null>("studio_cron_token").catch(() => null);
    if (certa && senha === certa) return { relogio: true, registro: null, nome: "o relógio", admin: true, acessa: true, aprova: true };
    return null;
  }
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token || token === CFG.anon) return null;
  const u = await CFG.fetch(`${CFG.url}/auth/v1/user`, { headers: { apikey: CFG.anon || CFG.servico, Authorization: `Bearer ${token}` } });
  if (!u.ok) return null;
  const usuario = await u.json() as { id?: string };
  if (!usuario.id) return null;
  const [papeis, acessa, aprova] = await Promise.all([
    rpc<string[]>("papeis_atuais", {}, token).catch(() => [] as string[]),
    rpc<boolean>("studio_pode_acessar", {}, token).catch(() => false),
    rpc<boolean>("studio_pode_aprovar", {}, token).catch(() => false)]);
  const perfis = await ler<{ registro: number | null; nome: string | null; email: string | null }>(
    `perfis?id=eq.${encodeURIComponent(usuario.id)}&select=registro,nome,email&limit=1`).catch(() => []);
  const membro = perfis[0]?.registro != null
    ? (await ler<{ nome: string }>(`membros?registro=eq.${perfis[0].registro}&select=nome&limit=1`).catch(() => []))[0] : null;
  return { relogio: false, registro: perfis[0]?.registro ?? null, nome: membro?.nome || perfis[0]?.nome || perfis[0]?.email || "alguém",
    admin: (papeis || []).includes("admin"), acessa: !!acessa, aprova: !!aprova, token };
}

/* ---------------- a Meta ---------------- */
interface Integracao { rede: string; caminho: Caminho; conta_id: string | null; usuario: string | null; token_expira_em: string | null }
class FalhaGraph extends Error { constructor(public erro: ErroGraph) { super(erro.mensagem); } }
async function graph<T>(caminho: Caminho, token: string, metodo: "GET" | "POST", rota: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const u = new URL(rota.startsWith("http") ? rota : baseGraph(caminho, CFG.versao) + rota);
  const corpo = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") (metodo === "GET" ? u.searchParams : corpo).set(k, String(v));
  if (!u.searchParams.has("access_token")) (metodo === "GET" ? u.searchParams : corpo).set("access_token", token);
  const r = await CFG.fetch(u.toString(), metodo === "GET" ? {} : { method: "POST", body: corpo });
  const json = await r.json().catch(() => ({}));
  if (!r.ok || (json as { error?: unknown }).error) throw new FalhaGraph(classificarErro(json, r.status));
  return json as T;
}
/* Uma lista de métricas: se a Meta recusar alguma, pede uma por uma, fica
   com as que vierem e lembra das recusadas até o fim da coleta (grupo é a
   conta ou o tipo do post: a mesma métrica vale para um e não para outro).
   Assim a primeira coleta, de 30 dias, não repete o pedido que não passa. */
const RECUSADAS = new Set<string>();
async function insights(caminho: Caminho, token: string, rota: string, metricas: string[], params: Record<string, string | number | undefined>, grupo = "conta"): Promise<{ data: ItemInsight[] }> {
  const pedir = metricas.filter(m => !RECUSADAS.has(grupo + ":" + m));
  if (!pedir.length) return { data: [] };
  try { return await graph(caminho, token, "GET", rota, { ...params, metric: pedir.join(",") }); }
  catch (e) {
    if (!(e instanceof FalhaGraph) || e.erro.tipo !== "metrica") throw e;
    if (pedir.length === 1) { RECUSADAS.add(grupo + ":" + pedir[0]); return { data: [] }; }
    const data: ItemInsight[] = [];
    for (const m of pedir) {
      try { data.push(...(await graph<{ data: ItemInsight[] }>(caminho, token, "GET", rota, { ...params, metric: m })).data ?? []); }
      catch (e2) { if (!(e2 instanceof FalhaGraph) || e2.erro.tipo !== "metrica") throw e2; RECUSADAS.add(grupo + ":" + m); }
    }
    return { data };
  }
}
export const metricasRecusadas = (): string[] => [...RECUSADAS];
interface Perfil { id?: string; user_id?: string; username?: string; name?: string; profile_picture_url?: string; followers_count?: number; media_count?: number }
async function perfil(caminho: Caminho, token: string, contaId?: string | null): Promise<Perfil & { conta: string }> {
  const campos = "username,name,profile_picture_url,followers_count,media_count";
  const p = caminho === "facebook_login"
    ? await graph<Perfil>(caminho, token, "GET", String(contaId || ""), { fields: "id," + campos })
    : await graph<Perfil>(caminho, token, "GET", "me", { fields: "user_id," + campos });
  return { ...p, conta: String(caminho === "facebook_login" ? p.id : (p.user_id || p.id)) };
}

/* ---------------- as ações ---------------- */
async function integracao(): Promise<Integracao | null> {
  return (await ler<Integracao>("studio_integracoes?rede=eq.instagram&select=*&limit=1"))[0] ?? null;
}
async function anotarErro(e: unknown): Promise<string> {
  const msg = e instanceof Error ? e.message : String(e);
  await mudar("studio_integracoes", "rede=eq.instagram", { ultimo_erro: msg.slice(0, 500), ultimo_erro_em: CFG.agora().toISOString() }).catch(() => {});
  return msg;
}

async function conectar(quem: Chamador, corpo: { token?: string; caminho?: Caminho; conta_id?: string }) {
  const token = String(corpo.token || "").trim();
  const caminho: Caminho = corpo.caminho === "facebook_login" ? "facebook_login" : "instagram_login";
  if (token.length < 20) return { status: "invalido", campo: "token" };
  if (caminho === "facebook_login" && !/^\d{5,}$/.test(String(corpo.conta_id || ""))) return { status: "invalido", campo: "conta_id" };
  let p;
  try { p = await perfil(caminho, token, corpo.conta_id); }
  catch (e) { return { status: "token_invalido", detalhe: e instanceof Error ? e.message : String(e) }; }
  await rpc("studio_ig_token_definir", { p_token: token });
  const agora = CFG.agora();
  await gravar("studio_integracoes", {
    rede: "instagram", caminho, conta_id: p.conta, usuario: p.username ?? null, nome: p.name ?? null, foto: p.profile_picture_url ?? null,
    seguidores: p.followers_count ?? null, publicacoes: p.media_count ?? null, conectado_em: agora.toISOString(), conectado_por: quem.nome,
    /* o token do painel do app vale 60 dias; o do usuário do sistema não vence */
    token_expira_em: caminho === "instagram_login" ? new Date(agora.getTime() + 60 * 86400e3).toISOString() : null,
    ultimo_erro: null, ultimo_erro_em: null, atualizado_em: agora.toISOString(),
  }, "rede");
  return { status: "ok", usuario: p.username, seguidores: p.followers_count ?? null };
}

async function desconectar() {
  await rpc("studio_ig_token_definir", { p_token: null });
  const r = await rest("studio_integracoes?rede=eq.instagram", { method: "DELETE" });
  if (!r.ok) throw new Error(`banco: studio_integracoes (${r.status})`);
  return { status: "ok" };
}

async function testar() {
  const i = await integracao(); const token = await rpc<string | null>("studio_ig_token");
  if (!i || !token) return { status: "nao_conectada" };
  try {
    const p = await perfil(i.caminho, token, i.conta_id);
    const cota = await graph<{ data?: { quota_usage?: number; config?: { quota_total?: number } }[] }>(i.caminho, token, "GET",
      `${p.conta}/content_publishing_limit`, { fields: "quota_usage,config" }).catch(() => null);
    return { status: "ok", usuario: p.username, seguidores: p.followers_count ?? null,
      cota: cota?.data?.[0] ? { usadas: cota.data[0].quota_usage ?? 0, total: cota.data[0].config?.quota_total ?? 50 } : null };
  } catch (e) { return { status: "erro", detalhe: await anotarErro(e) }; }
}

async function renovar() {
  const i = await integracao(); const token = await rpc<string | null>("studio_ig_token");
  if (!i || !token) return { status: "nao_conectada" };
  if (i.caminho !== "instagram_login") return { status: "ok", detalhe: "o token do usuário do sistema não vence" };
  try {
    const r = await graph<{ access_token: string; expires_in?: number }>("instagram_login", token, "GET",
      "https://graph.instagram.com/refresh_access_token", { grant_type: "ig_refresh_token" });
    await rpc("studio_ig_token_definir", { p_token: r.access_token });
    const expira = new Date(CFG.agora().getTime() + (r.expires_in ?? 60 * 86400) * 1000).toISOString();
    await mudar("studio_integracoes", "rede=eq.instagram", { token_expira_em: expira, atualizado_em: CFG.agora().toISOString() });
    return { status: "ok", token_expira_em: expira };
  } catch (e) { return { status: "erro", detalhe: await anotarErro(e) }; }
}

interface MidiaCompleta extends MidiaIG { caption?: string; permalink?: string; thumbnail_url?: string; media_url?: string; like_count?: number; comments_count?: number; children?: { data?: unknown[] } }
async function listarMidias(i: Integracao, token: string, conta: string, maximo: number): Promise<MidiaCompleta[]> {
  const campos = "id,caption,media_type,media_product_type,permalink,timestamp,thumbnail_url,media_url,like_count,comments_count,children{id}";
  const out: MidiaCompleta[] = [];
  let pagina: { data?: MidiaCompleta[]; paging?: { next?: string } } | null =
    await graph(i.caminho, token, "GET", `${conta}/media`, { fields: campos, limit: Math.min(50, maximo) });
  while (pagina) {
    out.push(...(pagina.data ?? []));
    if (out.length >= maximo || !pagina.paging?.next) break;
    pagina = await graph(i.caminho, token, "GET", pagina.paging.next);
  }
  /* os stories no ar (não vêm em /media) */
  const st = await graph<{ data?: MidiaCompleta[] }>(i.caminho, token, "GET", `${conta}/stories`, { fields: campos }).catch(() => ({ data: [] }));
  for (const s of st.data ?? []) out.push({ ...s, media_product_type: "STORY" });
  return out.slice(0, maximo + (st.data?.length ?? 0));
}

export async function sincronizar(escopo: Escopo, origem: string) {
  const exec = await rpc<number | null>("studio_ig_execucao_inicio", { p_acao: "sincronizar", p_origem: origem });
  if (exec == null) return { status: "ocupada" };
  RECUSADAS.clear();
  const resumo: Record<string, number> = { dias: 0, periodos: 0, posts: 0, metricas: 0, publico: 0 };
  try {
    const i = await integracao(); const token = await rpc<string | null>("studio_ig_token");
    if (!i || !token) { await rpc("studio_ig_execucao_fim", { p_id: exec, p_status: "nao_conectada" }); return { status: "nao_conectada" }; }
    const agora = CFG.agora(), hoje = diaNoFuso(agora), ontem = somarDias(hoje, -1);
    const p = await perfil(i.caminho, token, i.conta_id);
    await mudar("studio_integracoes", "rede=eq.instagram", { usuario: p.username ?? i.usuario, nome: p.name ?? null, foto: p.profile_picture_url ?? null,
      seguidores: p.followers_count ?? null, publicacoes: p.media_count ?? null, conta_id: p.conta });

    if (escopo !== "recentes") {
      /* os dias: ontem e anteontem (a Meta ajusta o dia depois); na primeira vez, 30 */
      const dias = escopo === "tudo" ? 30 : 2;
      const serie = await insights(i.caminho, token, `${p.conta}/insights`, ["follower_count"],
        { period: "day", since: inicioDoDia(somarDias(ontem, -dias + 1)), until: inicioDoDia(hoje) }).then(lerSerieSeguidores).catch(() => ({} as Record<string, number>));
      const linhas: Record<string, unknown>[] = [];
      for (let k = 0; k < dias; k++) {
        const dia = somarDias(ontem, -k);
        const t = await insights(i.caminho, token, `${p.conta}/insights`, Object.keys(METRICAS_CONTA),
          { period: "day", metric_type: "total_value", since: inicioDoDia(dia), until: inicioDoDia(somarDias(dia, 1)) });
        const s = await insights(i.caminho, token, `${p.conta}/insights`, ["follows_and_unfollows"],
          { period: "day", metric_type: "total_value", breakdown: "follow_type", since: inicioDoDia(dia), until: inicioDoDia(somarDias(dia, 1)) })
          .then(lerSeguiram).catch(() => ({ seguidores_novos: null, deixaram_de_seguir: null }));
        linhas.push({ dia, ...lerTotais(t, METRICAS_CONTA), seguidores_novos: s.seguidores_novos ?? serie[dia] ?? null,
          deixaram_de_seguir: s.deixaram_de_seguir, ...(k === 0 ? { seguidores: p.followers_count ?? null } : {}), coletado_em: agora.toISOString() });
      }
      await gravar("studio_ig_conta_dia", linhas, "dia"); resumo.dias = linhas.length;
      /* os totais de 7, 14 e 30 dias, terminando ontem */
      const periodos = [];
      for (const n of [7, 14, 30]) {
        const t = await insights(i.caminho, token, `${p.conta}/insights`, METRICAS_PERIODO,
          { period: "day", metric_type: "total_value", since: inicioDoDia(somarDias(ontem, -n + 1)), until: inicioDoDia(hoje) });
        periodos.push({ dias: n, ate: ontem, ...lerTotais(t, { reach: "alcance", views: "visualizacoes", accounts_engaged: "contas_engajadas", total_interactions: "interacoes" }), coletado_em: agora.toISOString() });
      }
      await gravar("studio_ig_conta_periodos", periodos, "dias,ate"); resumo.periodos = periodos.length;
    }

    /* os posts, e as métricas dos escolhidos */
    const midias = await listarMidias(i, token, p.conta, escopo === "tudo" ? 100 : escopo === "diario" ? 60 : 20);
    await gravar("studio_ig_midias", midias.map(m => ({
      media_id: m.id, tipo: m.media_type ?? null, produto: m.media_product_type ?? null, link: m.permalink ?? null,
      legenda: m.caption ?? null, publicado_em: m.timestamp ?? null, miniatura: m.thumbnail_url ?? null, media_url: m.media_url ?? null,
      filhos: m.children?.data?.length ?? null, curtidas: m.like_count ?? null, comentarios: m.comments_count ?? null, atualizado_em: agora.toISOString(),
    })), "media_id");
    resumo.posts = midias.length;
    const snaps = [];
    for (const m of escolherMidias(midias, agora, escopo)) {
      try {
        const t = await insights(i.caminho, token, `${m.id}/insights`, metricasDaMidia(m.media_product_type, m.media_type), {},
          "midia:" + String(m.media_product_type || m.media_type || "FEED").toUpperCase());
        const horas = m.timestamp ? Math.max(0, Math.round((agora.getTime() - new Date(m.timestamp).getTime()) / 3600e3)) : null;
        snaps.push({ media_id: m.id, coletado_em: agora.toISOString(), horas, ...lerMetricasMidia(t) });
      } catch (e) {
        /* um post sem métricas (antigo demais, ou de antes de a conta ser profissional) não derruba a coleta */
        if (e instanceof FalhaGraph && ["token", "limite"].includes(e.erro.tipo)) throw e;
      }
    }
    await gravar("studio_ig_midia_metricas", snaps, "media_id,coletado_em"); resumo.metricas = snaps.length;

    /* o público: na primeira vez e às segundas */
    if (escopo === "tudo" || (escopo === "diario" && new Date(hoje + "T12:00:00Z").getUTCDay() === 1)) {
      const recortes: [string, string][] = [["idade", "age"], ["genero", "gender"], ["cidade", "city"], ["pais", "country"]];
      const linhas = [];
      for (const [recorte, breakdown] of recortes) {
        const t = await insights(i.caminho, token, `${p.conta}/insights`, ["follower_demographics"],
          { period: "lifetime", metric_type: "total_value", timeframe: "this_month", breakdown }).catch(() => null);
        if (t) { linhas.push({ recorte, dados: lerPublico(t), coletado_em: agora.toISOString() }); }
      }
      await gravar("studio_ig_publico", linhas, "recorte"); resumo.publico = linhas.length;
    }

    await rpc("studio_ig_ligar_midias");
    await mudar("studio_integracoes", "rede=eq.instagram", { ultima_sincronizacao: agora.toISOString(), ultimo_erro: null, ultimo_erro_em: null });
    await rpc("studio_ig_execucao_fim", { p_id: exec, p_status: "ok", p_detalhe: { escopo, ...resumo, recusadas: [...RECUSADAS] } });
    return { status: "ok", ...resumo };
  } catch (e) {
    const msg = await anotarErro(e);
    await rpc("studio_ig_execucao_fim", { p_id: exec, p_status: "erro", p_detalhe: { escopo, erro: msg, ...resumo } }).catch(() => {});
    return { status: "erro", detalhe: msg, tipo: e instanceof FalhaGraph ? e.erro.tipo : "outro" };
  }
}

/* ---------------- o pedido ---------------- */
type Acao = "estado" | "conectar" | "desconectar" | "testar" | "sincronizar" | "renovar" | "publicar"
  | "figma_estado" | "figma_conectar" | "figma_desconectar" | "figma_puxar";
const QUEM_PODE: Record<Acao, (q: Chamador) => boolean> = {
  estado: q => q.acessa || q.relogio,
  conectar: q => q.admin && !q.relogio,
  desconectar: q => q.admin && !q.relogio,
  testar: q => q.aprova || q.relogio,
  sincronizar: q => q.aprova || q.relogio,
  renovar: q => q.admin || q.relogio,
  publicar: q => q.aprova || q.relogio,
  /* 1.5.0: o Figma */
  figma_estado: q => q.acessa && !q.relogio,
  figma_conectar: q => q.admin && !q.relogio,
  figma_desconectar: q => q.admin && !q.relogio,
  figma_puxar: q => q.acessa && !q.relogio,
};

/* a publicação é a 1.2.0 (PARTE 3, abaixo): quem a liga é publicarAgendadas */
type Publicar = (quem: Chamador, corpo: Record<string, unknown>) => Promise<unknown>;
let publicarAcao: Publicar = async () => ({ status: "indisponivel" });
export function registrarPublicar(f: Publicar): void { publicarAcao = f; }

export async function servir(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta({ status: "metodo" }, 405);
  const corpo = await req.json().catch(() => ({})) as Record<string, unknown>;
  const acao = String(corpo.acao || "") as Acao;
  if (!(acao in QUEM_PODE)) return resposta({ status: "acao_desconhecida" }, 400);
  const quem = await identificar(req);
  if (!quem) return resposta({ status: "sem_sessao" }, 401);
  if (!QUEM_PODE[acao](quem)) return resposta({ status: "sem_permissao" }, 403);
  switch (acao) {
    case "estado": {
      const i = await integracao();
      const ex = await ler<Record<string, unknown>>("studio_ig_execucoes?select=acao,origem,inicio,fim,status,detalhe&order=inicio.desc&limit=5").catch(() => []);
      return resposta({ status: "ok", integracao: i, execucoes: ex });
    }
    case "conectar": return resposta(await conectar(quem, corpo as { token?: string; caminho?: Caminho; conta_id?: string }));
    case "desconectar": return resposta(await desconectar());
    case "testar": return resposta(await testar());
    case "renovar": return resposta(await renovar());
    case "sincronizar": {
      const escopo: Escopo = (["tudo", "diario", "recentes"] as const).includes(corpo.escopo as Escopo) ? corpo.escopo as Escopo : "diario";
      return resposta(await sincronizar(escopo, quem.relogio ? "relogio" : "tela"));
    }
    case "publicar": return resposta(await publicarAcao(quem, corpo));
    case "figma_estado": return resposta(await figmaEstado());
    case "figma_conectar": return resposta(await figmaConectar(quem, String(corpo.token || "")));
    case "figma_desconectar": return resposta(await figmaDesconectar());
    case "figma_puxar": return resposta(await figmaPuxar(quem, String(corpo.publicacao_id || "")));
  }
}

/* ============================================================
   PARTE 3 — A PUBLICAÇÃO (1.2.0)
   ============================================================ */
/* o link assinado de um arquivo do bucket "studio", para a Meta baixar
   (uma hora; a Meta baixa na hora de criar o contêiner) */
async function urlAssinada(caminho: string): Promise<string> {
  const r = await CFG.fetch(`${CFG.url}/storage/v1/object/sign/studio/${caminho.split("/").map(encodeURIComponent).join("/")}`, {
    method: "POST", headers: { apikey: CFG.servico, Authorization: `Bearer ${CFG.servico}`, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 3600 }),
  });
  if (!r.ok) throw new FalhaGraph({ tipo: "midia", mensagem: `O arquivo ${caminho} não está no Storage (${r.status}): suba a arte de novo.` });
  const j = await r.json() as { signedURL?: string; signedUrl?: string };
  const u = j.signedURL || j.signedUrl || "";
  return u.startsWith("http") ? u : `${CFG.url}/storage/v1${u}`;
}

/* a Meta prepara o contêiner (baixa e confere a imagem ou o vídeo) */
async function aguardar(i: Integracao, token: string, id: string, vezes: number, intervalo: number): Promise<"FINISHED" | "IN_PROGRESS"> {
  for (let k = 0; k < vezes; k++) {
    const s = await graph<{ status_code?: string; status?: string }>(i.caminho, token, "GET", id, { fields: "status_code,status" });
    if (s.status_code === "FINISHED" || s.status_code === "PUBLISHED") return "FINISHED";
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED")
      throw new FalhaGraph({ tipo: "midia", mensagem: "A Meta recusou o arquivo" + (s.status ? `: ${s.status}` : ".") + " Confira o formato e o tamanho da arte." });
    if (k < vezes - 1) await CFG.esperar(intervalo);
  }
  return "IN_PROGRESS";
}

interface Resultado { id: string; resultado: "publicada" | "processando" | "ensaio" | "falhou"; media_id?: string; link?: string; container?: string; erro?: string; definitivo?: boolean; aviso?: string }

export async function publicarUma(i: Integracao, token: string, p: PublicacaoPub & { ig_container_id?: string | null }, ensaio: boolean): Promise<Resultado> {
  const erros = conferirParaPublicar(p);
  if (erros.length) return { id: p.id, resultado: "falhou", definitivo: true, erro: erros.join(" ") };
  const conta = String(i.conta_id);
  const colab = colaboradoresDe(p.colaboradores);
  const colaboradores = colab.length && p.formato !== "stories" ? JSON.stringify(colab) : undefined;
  const imgs = (p.imagens || []).filter(x => x && x.caminho);
  const criar = (params: Record<string, string | undefined>) => graph<{ id: string }>(i.caminho, token, "POST", `${conta}/media`, params).then(r => r.id);
  let container = p.ig_container_id || null;
  if (!container) {
    if (p.formato === "reels") {
      container = await criar({ media_type: "REELS", video_url: await urlAssinada(p.video!.caminho), caption: p.legenda || "", share_to_feed: "true",
        collaborators: colaboradores, cover_url: p.video?.capa ? await urlAssinada(p.video.capa) : undefined });
    } else if (p.formato === "stories") {
      container = await criar({ media_type: "STORIES", image_url: await urlAssinada(arquivoParaPublicar(imgs[0])) });
    } else if (imgs.length > 1 || p.formato === "carrossel") {
      const filhos: string[] = [];
      for (const [k, im] of imgs.entries())
        filhos.push(await criar({ image_url: await urlAssinada(arquivoParaPublicar(im)), is_carousel_item: "true", alt_text: textoAlt(p, im, k) }));
      for (const f of filhos)
        if (await aguardar(i, token, f, 10, 2000) !== "FINISHED") throw new Error("A Meta demorou demais para preparar as imagens do carrossel. A próxima volta tenta de novo.");
      container = await criar({ media_type: "CAROUSEL", children: filhos.join(","), caption: p.legenda || "", collaborators: colaboradores });
    } else {
      container = await criar({ image_url: await urlAssinada(arquivoParaPublicar(imgs[0])), caption: p.legenda || "", alt_text: textoAlt(p, imgs[0], 0), collaborators: colaboradores });
    }
  }
  /* o Reels pode levar minutos: se a Meta ainda prepara, o contêiner fica guardado para a próxima volta */
  const pronto = await aguardar(i, token, container, p.formato === "reels" ? 12 : 10, p.formato === "reels" ? 5000 : 2000);
  if (pronto !== "FINISHED") return { id: p.id, resultado: "processando", container };
  if (ensaio) return { id: p.id, resultado: "ensaio" };
  const pub = await graph<{ id: string }>(i.caminho, token, "POST", `${conta}/media_publish`, { creation_id: container });
  const info = await graph<{ permalink?: string }>(i.caminho, token, "GET", pub.id, { fields: "permalink" }).catch(() => ({} as { permalink?: string }));
  let aviso: string | undefined;
  if (p.primeiro_comentario?.trim()) {
    try { await graph(i.caminho, token, "POST", `${pub.id}/comments`, { message: p.primeiro_comentario.trim().slice(0, 2200) }); }
    catch (e) { aviso = "O primeiro comentário não entrou (" + (e instanceof Error ? e.message : String(e)) + "): ponha à mão."; }
  }
  return { id: p.id, resultado: "publicada", media_id: pub.id, link: info.permalink, aviso };
}

export async function publicar(quem: Chamador, corpo: Record<string, unknown>) {
  const exec = await rpc<number | null>("studio_ig_execucao_inicio", { p_acao: "publicar", p_origem: quem.relogio ? "relogio" : "tela" });
  if (exec == null) return { status: "ocupada" };
  const resumo: { codigo?: string; resultado: string; erro?: string }[] = [];
  try {
    const i = await integracao(); const token = await rpc<string | null>("studio_ig_token");
    if (!i || !token || !i.conta_id) { await rpc("studio_ig_execucao_fim", { p_id: exec, p_status: "nao_conectada" }); return { status: "nao_conectada" }; }
    const um = typeof corpo.publicacao_id === "string" && /^[0-9a-f-]{36}$/.test(corpo.publicacao_id) ? corpo.publicacao_id : null;
    const vez = await rpc<{ status: string; ensaio?: boolean; publicacoes: (PublicacaoPub & { ig_container_id?: string | null })[] }>(
      "studio_pub_pegar", { p_id: um, p_limite: 3 });
    if (vez.status === "desligada" || !vez.publicacoes?.length) {
      await rpc("studio_ig_execucao_fim", { p_id: exec, p_status: "ok", p_detalhe: { publicacoes: 0, desligada: vez.status === "desligada" } });
      return { status: um ? "nada" : "ok", publicacoes: [], desligada: vez.status === "desligada" };
    }
    const ensaio = !!vez.ensaio || corpo.ensaio === true;
    /* a cota da Meta: 50 posts por API a cada 24 horas */
    const cota = await graph<{ data?: { quota_usage?: number; config?: { quota_total?: number } }[] }>(i.caminho, token, "GET",
      `${i.conta_id}/content_publishing_limit`, { fields: "quota_usage,config" }).catch(() => null);
    const usadas = cota?.data?.[0]?.quota_usage ?? 0, total = cota?.data?.[0]?.config?.quota_total ?? 50;
    let parar: string | null = usadas >= total ? `A cota da Meta (${total} publicações por API em 24 horas) acabou. A próxima volta tenta de novo.` : null;
    for (const p of vez.publicacoes) {
      let r: Resultado;
      if (parar) r = { id: p.id, resultado: "falhou", erro: parar };
      else {
        try { r = await publicarUma(i, token, p, ensaio); }
        catch (e) {
          const ge = e instanceof FalhaGraph ? e.erro : null;
          r = { id: p.id, resultado: "falhou", definitivo: ge?.tipo === "midia" || ge?.tipo === "permissao", erro: e instanceof Error ? e.message : String(e) };
          /* o token que não vale ou a pausa pedida pela Meta valem para todas: as outras esperam a próxima volta */
          if (ge?.tipo === "token" || ge?.tipo === "limite") { parar = r.erro!; if (ge.tipo === "token") await anotarErro(e); }
        }
      }
      await rpc("studio_pub_resultado", { p: r });
      resumo.push({ codigo: p.codigo, resultado: r.resultado, erro: r.erro });
    }
    await rpc("studio_ig_execucao_fim", { p_id: exec, p_status: "ok", p_detalhe: { ensaio, publicacoes: resumo } });
    if (um) {
      const r = resumo[0];
      return r.resultado === "falhou" ? { status: "falhou", detalhe: r.erro, publicacoes: resumo } : { status: r.resultado, publicacoes: resumo };
    }
    return { status: "ok", ensaio, publicacoes: resumo };
  } catch (e) {
    const msg = await anotarErro(e);
    await rpc("studio_ig_execucao_fim", { p_id: exec, p_status: "erro", p_detalhe: { erro: msg, publicacoes: resumo } }).catch(() => {});
    return { status: "erro", detalhe: msg };
  }
}
registrarPublicar(publicar);

/* ============================================================
   PARTE 4 — O FIGMA (1.5.0)
   Puxar do Figma: a publicação guarda o link do frame (com o node-id);
   a função pede ao Figma a imagem do frame (ou de cada frame de uma
   seção, para o carrossel, da esquerda para a direita), em PNG e em
   JPEG, sobe para a pasta da publicação e grava como a arte nova, em
   nome de quem pediu (a versão sobe e, se estava aprovada, volta para
   aprovação). O token pessoal do Figma fica no Vault, como o da Meta.
   ============================================================ */
export const FIGMA_API = "https://api.figma.com/v1/";
/* o link de um frame: figma.com/design/<chave>/<nome>?node-id=12-345 (ou 12%3A345, ou 12:345) */
export function lerLinkFigma(link: string): { chave: string; no: string } | null {
  try {
    const u = new URL(String(link).trim());
    if (!/^(www\.)?figma\.com$/.test(u.hostname)) return null;
    const m = u.pathname.match(/^\/(design|file|proto|board)\/([A-Za-z0-9]{10,})(\/|$)/);
    const no = (u.searchParams.get("node-id") || "").replace(/-/g, ":");
    if (!m || !/^\d+:\d+$/.test(no)) return null;
    return { chave: m[2], no };
  } catch { return null; }
}
interface NoFigma { id: string; name?: string; type: string; visible?: boolean; absoluteBoundingBox?: { x: number; y: number; width: number; height: number }; children?: NoFigma[] }
const QUADROS = ["FRAME", "COMPONENT", "INSTANCE"];
/* o que exportar: o próprio frame; numa seção, num grupo ou numa página, os frames de dentro, em ordem de leitura */
export function quadrosParaExportar(no: NoFigma, limite = 10): NoFigma[] {
  if (QUADROS.includes(no.type)) return [no];
  const filhos = (no.children || []).filter(f => QUADROS.includes(f.type) && f.visible !== false && f.absoluteBoundingBox);
  return filhos.sort((a, b) => {
    const A = a.absoluteBoundingBox!, B = b.absoluteBoundingBox!;
    return Math.abs(A.y - B.y) > Math.min(A.height, B.height) / 2 ? A.y - B.y : A.x - B.x;
  }).slice(0, limite);
}
/* a escala do PNG: o Instagram guarda até 1440 de largura */
export const escalaFigma = (largura: number) => Math.max(1, Math.min(4, Math.round(1440 / Math.max(1, largura) * 100) / 100));

async function figmaToken(): Promise<string | null> { return await rpc<string | null>("studio_figma_token").catch(() => null); }
async function figma<T>(token: string, rota: string): Promise<T> {
  const r = await CFG.fetch(FIGMA_API + rota, { headers: { "X-Figma-Token": token } });
  const j = await r.json().catch(() => ({})) as T & { err?: string; message?: string; status?: number };
  if (!r.ok || (j as { err?: string }).err) {
    const msg = (j as { err?: string }).err || (j as { message?: string }).message || `o Figma respondeu ${r.status}`;
    throw new Error(r.status === 403 || r.status === 401 ? "O Figma recusou o token: conecte de novo em Configurações › Integrações." :
      r.status === 404 ? "O Figma não achou o arquivo ou o frame: confira o link (e se o token tem acesso a ele)." : "Figma: " + msg);
  }
  return j;
}
async function figmaEstado() {
  const cfg = (await ler<{ figma_usuario: string | null; figma_conectado_em: string | null; figma_conectado_por: string | null }>(
    "studio_config?select=figma_usuario,figma_conectado_em,figma_conectado_por&limit=1").catch(() => []))[0];
  return { status: "ok", conectado: !!cfg?.figma_usuario, usuario: cfg?.figma_usuario ?? null, conectado_em: cfg?.figma_conectado_em ?? null, conectado_por: cfg?.figma_conectado_por ?? null };
}
async function figmaConectar(quem: Chamador, token: string) {
  if (token.length < 20) return { status: "invalido", detalhe: "Cole o token pessoal do Figma." };
  let eu: { handle?: string; email?: string };
  try { eu = await figma<{ handle?: string; email?: string }>(token, "me"); }
  catch (e) { return { status: "token_invalido", detalhe: e instanceof Error ? e.message : String(e) }; }
  await rpc("studio_figma_token_definir", { p_token: token });
  await mudar("studio_config", "id=eq.true", { figma_usuario: eu.handle || eu.email || "conta do Figma", figma_conectado_em: CFG.agora().toISOString(), figma_conectado_por: quem.nome });
  return { status: "ok", usuario: eu.handle || eu.email };
}
async function figmaDesconectar() {
  await rpc("studio_figma_token_definir", { p_token: null });
  await mudar("studio_config", "id=eq.true", { figma_usuario: null, figma_conectado_em: null, figma_conectado_por: null });
  return { status: "ok" };
}
async function subir(caminho: string, dados: ArrayBuffer, tipo: string): Promise<void> {
  const r = await CFG.fetch(`${CFG.url}/storage/v1/object/studio/${caminho.split("/").map(encodeURIComponent).join("/")}`, {
    method: "POST", headers: { apikey: CFG.servico, Authorization: `Bearer ${CFG.servico}`, "Content-Type": tipo, "x-upsert": "false" }, body: dados,
  });
  if (!r.ok) throw new Error(`O Storage recusou ${caminho} (${r.status}).`);
}
export async function figmaPuxar(quem: Chamador, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { status: "invalido", campo: "publicacao_id" };
  const pub = (await ler<{ id: string; codigo: string; status: string; figma: string | null; publicacao_estado: string | null }>(
    `studio_publicacoes?id=eq.${id}&select=id,codigo,status,figma,publicacao_estado&limit=1`))[0];
  if (!pub) return { status: "nao_encontrada" };
  if (["publicada", "arquivada"].includes(pub.status)) return { status: "publicada" };
  if (["publicando", "processando"].includes(pub.publicacao_estado || "")) return { status: "publicando" };
  const link = lerLinkFigma(pub.figma || "");
  if (!link) return { status: "sem_link", detalhe: "Ligue um frame do Figma a esta publicação (o link com o node-id)." };
  const token = await figmaToken();
  if (!token) return { status: "sem_figma", detalhe: "O Figma não está conectado: o admin conecta em Configurações › Integrações." };
  try {
    const nos = await figma<{ nodes: Record<string, { document: NoFigma } | null> }>(token, `files/${link.chave}/nodes?ids=${encodeURIComponent(link.no)}&depth=1`);
    const no = nos.nodes?.[link.no]?.document;
    if (!no) return { status: "erro", detalhe: "O Figma não achou o frame: confira o link." };
    const quadros = quadrosParaExportar(no);
    if (!quadros.length) return { status: "erro", detalhe: "No ponto do link não há frame: ligue um frame, ou uma seção com os frames do carrossel." };
    const escala = escalaFigma(quadros[0].absoluteBoundingBox?.width || 1080);
    const ids = quadros.map(q => q.id).join(",");
    const [png, jpg] = await Promise.all(["png", "jpg"].map(f =>
      figma<{ images: Record<string, string | null> }>(token, `images/${link.chave}?ids=${encodeURIComponent(ids)}&format=${f}&scale=${escala}`)));
    const marca = CFG.agora().getTime().toString(36);
    const imagens: { caminho: string; publicar: string; largura: number; altura: number; tipo: string }[] = [];
    for (const [k, q] of quadros.entries()) {
      const up = png.images?.[q.id], uj = jpg.images?.[q.id];
      if (!up || !uj) throw new Error(`O Figma não gerou a imagem do frame ${q.name || q.id}.`);
      const [bp, bj] = await Promise.all([up, uj].map(async u => { const r = await CFG.fetch(u); if (!r.ok) throw new Error(`Não baixou a imagem do Figma (${r.status}).`); return await r.arrayBuffer(); }));
      const nn = String(k + 1).padStart(2, "0"), cam = `${pub.id}/figma-${marca}-${nn}.png`, camJ = `${pub.id}/figma-${marca}-${nn}.pub.jpg`;
      await subir(cam, bp, "image/png"); await subir(camJ, bj, "image/jpeg");
      const bb = q.absoluteBoundingBox!;
      imagens.push({ caminho: cam, publicar: camJ, largura: Math.round(bb.width * escala), altura: Math.round(bb.height * escala), tipo: "image/png" });
    }
    /* em nome de quem pediu: as regras da versão e da aprovação são as do banco */
    const r = await rpc<{ status: string; versao?: number; situacao?: string }>("studio_publicacao_salvar", { p: { id: pub.id, imagens, peca: null } }, quem.token);
    if (r?.status !== "ok") return { status: r?.status || "erro", detalhe: "O banco recusou a arte nova." };
    return { status: "ok", versao: r.versao, situacao: r.situacao, imagens };
  } catch (e) { return { status: "erro", detalhe: e instanceof Error ? e.message : String(e) }; }
}

const servidor = (globalThis as { Deno?: { serve(h: (r: Request) => Promise<Response>): unknown } }).Deno;
servidor?.serve(async (req: Request) => {
  try { return await servir(req); }
  catch (e) { return resposta({ status: "erro", detalhe: e instanceof Error ? e.message : String(e) }, 500); }
});