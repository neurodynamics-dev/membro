/* ============================================================
   provisionar: o acesso aprovado no SOMA, feito no Google e no GitHub
   NeuroDynamics

   Quem decide quem entra é o SOMA (pedidos, aprovação, prazo,
   retirada). Esta função só leva a decisão até o provedor:

     google   {"alvo":"grupo","grupo":"projetos@neurodynamics.dev"}
              {"alvo":"drive","arquivo":"<id da pasta ou arquivo>"}
     github   {"alvo":"time","time":"firmware"}
              {"alvo":"repositorio","repo":"nome-do-repositorio"}

   Isso mora em itens_de_acesso.provisao_cfg, com o papel de cada
   nível em "papeis" quando o nome do nível não disser sozinho:
     {"alvo":"repositorio","repo":"site","papeis":{"editar":"push"}}

   O ciclo: provisao_proximas reserva um acesso por 5 minutos, a
   função aplica, provisao_registrar guarda o resultado (feito,
   convite, repetir ou manual). A chave de cada ordem vem do banco e
   volta com o resultado: resposta atrasada de uma ordem velha não
   vale para a nova. Aplicar duas vezes dá no mesmo: quem já está
   dentro continua, quem já saiu continua fora.

   O que ela NUNCA faz: dar papel de admin, dono, organizador ou
   mantenedor. Nível alto, credencial que falta, conta que a pessoa
   não informou e recusa do provedor viram tarefa para uma pessoa,
   com o passo escrito.

   Quem chama (POST, corpo { ensaio?, acesso_id?, limite? }):
     o agendamento do banco   cabeçalho x-provisao-segredo
     um admin                 a sessão dele, com a segunda etapa feita
   Com ensaio:true, só descreve o que faria: não fala com provedor
   nenhum e não reserva nada.

   Variáveis de ambiente (LEIAME.md diz como criar cada uma):
     SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY   (o Supabase injeta)
     PROVISAO_SEGREDO              sem ele, só um admin chama
     GITHUB_ORG, GITHUB_APP_ID, GITHUB_APP_INSTALACAO, GITHUB_APP_CHAVE
     GOOGLE_PROVISAO_CONTA         o JSON da conta de serviço

   PUBLICAR com "Enforce JWT verification" DESLIGADO: o agendamento
   chega sem token. A função confere quem chama ela mesma.

   ARQUIVO ÚNICO, como as outras funções: publica-se colando este
   arquivo no editor do painel. O provisionar.test.ts lê daqui.
   ============================================================ */

const env = (nome: string): string =>
  (globalThis as { Deno?: { env: { get(k: string): string | undefined } } })
    .Deno?.env.get(nome) ?? "";

export const VERSAO = "1.0.0";
const TENTATIVAS = 3;          // por chamada; entre execuções, quem espera é o banco
const TEMPO_TOTAL = 100_000;   // a função de borda tem limite de tempo: para antes de ser cortada
const TEMPO_CHAMADA = 15_000;

type Papeis = Record<string, string>;
export interface Item {
  acesso_id: string; operacao: "conceder" | "retirar"; chave: string; tentativa: number;
  provisao: "google" | "github"; cfg: Record<string, unknown> & { alvo?: string; papeis?: Papeis };
  nivel: string | null; vence_em: string | null; referencia?: string | null;
  pessoa: { registro: number; nome: string }; contas: { google: string | null; github: string | null };
  item: { id: string; nome: string; url: string | null };
}
export interface Resultado {
  resultado: "feito" | "convite" | "repetir" | "manual";
  codigo?: string; detalhe?: string; referencia?: string; tarefas?: string[]; proxima_em?: string;
}
/** O que falhou, com o destino: manual (uma pessoa resolve) ou repetir (o provedor está fora). */
class Falha extends Error {
  destino: "manual" | "repetir"; codigo: string; espera: number; tarefa?: string;
  constructor(destino: "manual" | "repetir", codigo: string, texto: string, espera = 0) { super(texto); this.destino = destino; this.codigo = codigo; this.espera = espera; }
}

/* ---------------- a rede ---------------- */

export const relogio = { dormir: (ms: number) => new Promise<void>((f) => setTimeout(f, ms)), agora: () => Date.now() };

/** O texto curto do erro, sem token nem endereço com segredo. */
async function motivo(r: Response): Promise<string> {
  let t = "";
  try { const j = await r.clone().json(); t = String(j?.error?.message ?? j?.error_description ?? j?.message ?? ""); } catch { /* sem corpo */ }
  return `${r.status} ${t}`.replace(/(gh[a-z]_|ya29\.|eyJ)[\w.-]+/g, "[segredo]").trim().slice(0, 200);
}
const limiteDoGithub = (r: Response) => r.status === 403 && (r.headers.has("retry-after") || r.headers.get("x-ratelimit-remaining") === "0");

/** Uma chamada ao provedor. Limite e erro do servidor: tenta de novo aqui; se não passar, o banco marca a próxima. */
export async function pedir(url: string, op: RequestInit = {}): Promise<Response> {
  for (let n = 1; ; n++) {
    let r: Response | null = null, erro = "";
    try { r = await fetch(url, { ...op, signal: AbortSignal.timeout(TEMPO_CHAMADA) }); } catch (e) { erro = (e as Error).name; }
    if (r && r.status !== 429 && r.status < 500 && !limiteDoGithub(r)) return r;
    const pedida = Number(r?.headers.get("retry-after")) * 1000 || 0;
    const volta = r?.headers.get("x-ratelimit-remaining") === "0" ? Number(r.headers.get("x-ratelimit-reset")) * 1000 - relogio.agora() : 0;
    const espera = Math.max(pedida, volta, 1000 * 2 ** (n - 1));
    if (n >= TENTATIVAS || espera > 20_000) {
      throw new Falha("repetir", r ? `http_${r.status}` : "sem_resposta", r ? `O provedor respondeu ${await motivo(r)}` : `O provedor não respondeu (${erro}).`, espera);
    }
    await relogio.dormir(espera);
  }
}

/* ---------------- a assinatura (RS256) ---------------- */

const b64url = (b: Uint8Array | string) =>
  btoa(typeof b === "string" ? b : String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const tamanho = (n: number) => n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255];
/** O GitHub entrega a chave em PKCS#1 ("BEGIN RSA PRIVATE KEY"); a Web Crypto só lê PKCS#8. */
export function paraPkcs8(pem: string): Uint8Array {
  const limpo = pem.replace(/\\n/g, "\n"), der = Uint8Array.from(atob(limpo.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  if (!/BEGIN RSA PRIVATE KEY/.test(limpo)) return der;
  const rsa = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const miolo = [0x02, 0x01, 0x00, ...rsa, 0x04, ...tamanho(der.length), ...der];
  return new Uint8Array([0x30, ...tamanho(miolo.length), ...miolo]);
}
async function assinar(carga: Record<string, unknown>, pem: string): Promise<string> {
  const texto = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify(carga))}`;
  const chave = await crypto.subtle.importKey("pkcs8", paraPkcs8(pem) as BufferSource, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  return `${texto}.${b64url(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chave, new TextEncoder().encode(texto))))}`;
}

/* ---------------- o que fazer ---------------- */

/* do menor para o maior; o que não está aqui (admin, maintain, owner, organizer…) é sempre à mão */
const PAPEIS: Record<string, string[]> = { repositorio: ["pull", "triage", "push"], drive: ["reader", "commenter", "writer"] };
const DO_NIVEL: Record<string, Papeis> = {
  repositorio: { leitura: "pull", ler: "pull", triagem: "triage", escrita: "push", edicao: "push", editar: "push" },
  drive: { leitura: "reader", ler: "reader", comentario: "commenter", comentar: "commenter", escrita: "writer", edicao: "writer", editar: "writer" },
};
export interface Plano { alvo: "grupo" | "drive" | "time" | "repositorio"; onde: string; conta: string; papel: string; faria: string; tarefa: string; }

/** Lê a configuração e diz o que será feito, ou por que não dá. Nada aqui vai à rede. */
export function planejar(i: Item, org = env("GITHUB_ORG")): Plano {
  const c = i.cfg ?? {}, alvo = String(c.alvo ?? ""), entra = i.operacao === "conceder", nome = i.item.nome;
  const conta = String(i.contas?.[i.provisao] ?? "").trim(), onde = i.provisao === "google" ? "no Google" : "no GitHub";
  const maos = entra ? `Conceda a ${i.pessoa.nome} o acesso a ${nome} ${onde}` : `Revogue o acesso de ${i.pessoa.nome} a ${nome} ${onde}`;
  const falta = (codigo: string, texto: string, tarefa = maos): never => { throw Object.assign(new Falha("manual", codigo, texto), { tarefa }); };
  const campo = (v: unknown, forma: RegExp, qual: string) => { const t = String(v ?? "").trim(); return forma.test(t) ? t : falta("configuracao", `A configuração de ${nome} não diz ${qual}.`); };
  const certo = i.provisao === "google" ? ["grupo", "drive"] : ["time", "repositorio"];
  if (!certo.includes(alvo)) falta("configuracao", `A configuração de ${nome} não diz onde liberar.`);
  if (!conta) falta("sem_conta", `${i.pessoa.nome} não informou a conta ${i.provisao === "google" ? "do Google" : "do GitHub"}.`, entra ? `Solicite a ${i.pessoa.nome} a conta ${i.provisao === "google" ? "do Google" : "do GitHub"} e ${maos[0].toLowerCase()}${maos.slice(1)}` : maos);
  if (i.provisao === "google" ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(conta) : !/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(conta)) falta("conta_invalida", `A conta ${conta} não tem a forma certa.`);

  let papel = "MEMBER";
  if (entra && PAPEIS[alvo]) {
    const nivel = String(i.nivel ?? "").toLowerCase();
    papel = String(c.papeis?.[nivel] ?? DO_NIVEL[alvo][nivel] ?? "");
    if (!papel) falta("nivel_sem_papel", `Falta dizer que papel o nível ${i.nivel} tem em ${nome}.`);
    if (!PAPEIS[alvo].includes(papel)) falta("papel_alto", `O papel ${papel} é concedido à mão, pelo responsável por ${nome}.`);
  }
  const feito = (p: Omit<Plano, "conta" | "papel" | "tarefa">, tarefa: string): Plano => ({ ...p, conta, papel, tarefa });
  if (alvo === "grupo") {
    const g = campo(c.grupo, /^[\w.+-]+@[\w.-]+\.\w+$/, "qual é o grupo");
    return feito({ alvo, onde: g, faria: entra ? `Pôr ${conta} no grupo ${g}` : `Tirar ${conta} do grupo ${g}` }, entra ? `No Google Groups, abra ${g} e adicione ${conta} como membro` : `No Google Groups, abra ${g} e remova ${conta}`);
  }
  if (alvo === "drive") {
    const a = campo(c.arquivo, /^[\w-]{10,100}$/, "qual é a pasta");
    return feito({ alvo, onde: a, faria: entra ? `Compartilhar ${nome} com ${conta} como ${papel}` : `Parar de compartilhar ${nome} com ${conta}` }, entra ? `No Drive, compartilhe ${nome} com ${conta}` : `No Drive, abra o compartilhamento de ${nome} e remova ${conta}`);
  }
  const o = campo(org, /^[\w.-]+$/, "qual é a organização do GitHub");
  if (alvo === "time") {
    const t = campo(c.time, /^[\w.-]+$/, "qual é o time");
    return feito({ alvo, onde: `${o}/${t}`, faria: entra ? `Pôr ${conta} no time ${t}` : `Tirar ${conta} do time ${t}` }, entra ? `No GitHub, abra o time ${t} e adicione ${conta} como membro` : `No GitHub, abra o time ${t} e remova ${conta}`);
  }
  /* o repositório é sempre da organização da equipe: "outra/coisa" não passa */
  const r = campo(String(c.repo ?? "").replace(new RegExp(`^${o.replace(/\./g, "\\.")}/`, "i"), ""), /^[\w.-]+$/, "qual é o repositório");
  return feito({ alvo: "repositorio", onde: `${o}/${r}`, faria: entra ? `Dar a ${conta} o papel ${papel} em ${r}` : `Tirar ${conta} de ${r}` }, entra ? `No GitHub, abra ${r}, Settings, Collaborators, e adicione ${conta}` : `No GitHub, abra ${r}, Settings, Collaborators, e remova ${conta}`);
}

/* ---------------- GitHub ---------------- */

const GH = "https://api.github.com", e = encodeURIComponent;
const temGithub = () => !!(env("GITHUB_APP_ID") && env("GITHUB_APP_INSTALACAO") && env("GITHUB_APP_CHAVE"));
const cabGh = (t: string) => ({ authorization: `Bearer ${t}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "soma-provisionar", "content-type": "application/json" });
/** Um token por ordem, que só serve para ela: um repositório, uma permissão, uma hora. */
async function tokenGithub(p: Plano): Promise<string> {
  if (!temGithub()) throw new Falha("manual", "sem_credencial", "A credencial do GitHub ainda não foi configurada.");
  const t = Math.floor(relogio.agora() / 1000), jwt = await assinar({ iat: t - 60, exp: t + 540, iss: env("GITHUB_APP_ID") }, env("GITHUB_APP_CHAVE"));
  const r = await pedir(`${GH}/app/installations/${e(env("GITHUB_APP_INSTALACAO"))}/access_tokens`, { method: "POST", headers: cabGh(jwt),
    body: JSON.stringify(p.alvo === "time" ? { permissions: { members: "write" } } : { repositories: [p.onde.split("/")[1]], permissions: { administration: "write", metadata: "read" } }) });
  if (!r.ok) throw new Falha("manual", "credencial_recusada", `O GitHub recusou a credencial: ${await motivo(r)}`);
  return (await r.json()).token;
}
const recusa = async (r: Response, dica: string) => new Falha("manual", `http_${r.status}`, `${dica} (${await motivo(r)})`);
const emSeisHoras = () => new Date(relogio.agora() + 6 * 36e5).toISOString();

async function github(i: Item, p: Plano): Promise<Resultado> {
  const cab = cabGh(await tokenGithub(p)), [org, nome] = p.onde.split("/"), quem = e(p.conta);
  if (p.alvo === "time") {
    const u = `${GH}/orgs/${e(org)}/teams/${e(nome)}/memberships/${quem}`;
    if (i.operacao === "retirar") {
      const r = await pedir(u, { method: "DELETE", headers: cab });
      if (r.ok || r.status === 404) return { resultado: "feito", codigo: r.ok ? "retirado" : "ja_estava_fora" };
      throw await recusa(r, "O GitHub não deixou tirar do time");
    }
    /* quem já é mantenedor continua: pôr como membro o rebaixaria */
    const antes = await pedir(u, { headers: cab });
    if (antes.ok && (await antes.clone().json()).state === "active") return { resultado: "feito", codigo: "ja_estava_dentro" };
    const r = await pedir(u, { method: "PUT", headers: cab, body: JSON.stringify({ role: "member" }) });
    if (!r.ok) throw await recusa(r, r.status === 404 ? "O GitHub não achou o time ou a conta" : "O GitHub não deixou pôr no time");
    return (await r.json()).state === "active" ? { resultado: "feito", codigo: "no_time" }
      : { resultado: "convite", codigo: "convite_enviado", detalhe: "Convite do GitHub enviado por e-mail. O acesso começa quando a pessoa aceitar.", proxima_em: emSeisHoras() };
  }
  const base = `${GH}/repos/${e(org)}/${e(nome)}`, colab = `${base}/collaborators/${quem}`;
  const convite = async (): Promise<number | null> => {
    for (let pag = 1; pag <= 5; pag++) {
      const r = await pedir(`${base}/invitations?per_page=100&page=${pag}`, { headers: cab }); if (!r.ok) throw await recusa(r, "O GitHub não mostrou os convites");
      const l = await r.json() as { id: number; expired?: boolean; invitee?: { login: string } }[];
      const meu = l.find((x) => !x.expired && x.invitee?.login.toLowerCase() === p.conta.toLowerCase());
      if (meu) return meu.id; if (l.length < 100) return null;
    }
    return null;
  };
  if (i.operacao === "retirar") {
    const aberto = await convite();
    if (aberto) { const r = await pedir(`${base}/invitations/${aberto}`, { method: "DELETE", headers: cab }); if (!r.ok && r.status !== 404) throw await recusa(r, "O GitHub não cancelou o convite"); }
    const r = await pedir(colab, { method: "DELETE", headers: cab });
    if (!r.ok && r.status !== 404) throw await recusa(r, "O GitHub não deixou tirar do repositório");
    /* tirar o acesso direto não tira o que vem de um time ou da organização: confere, em vez de supor */
    if ((await pedir(colab, { headers: cab })).status === 204) throw new Falha("manual", "por_outro_caminho", `${p.conta} ainda entra em ${nome} por um time ou pela permissão básica da organização.`);
    return { resultado: "feito", codigo: "retirado" };
  }
  /* a mesma ordem, de novo: o convite já saiu. Só confere, sem mandar outro. */
  if (i.tentativa > 1 && String(i.referencia ?? "").startsWith("convite:")) {
    if ((await pedir(colab, { headers: cab })).status === 204) return { resultado: "feito", codigo: "aceitou_o_convite" };
    if (await convite()) return { resultado: "convite", codigo: "esperando", referencia: String(i.referencia), detalhe: "O convite do GitHub ainda não foi aceito.", proxima_em: emSeisHoras() };
  }
  const hoje = await pedir(`${colab}/permission`, { headers: cab });
  if (hoje.ok && ["admin", "maintain"].includes((await hoje.clone().json()).role_name)) return { resultado: "feito", codigo: "ja_tem_mais" };
  const r = await pedir(colab, { method: "PUT", headers: cab, body: JSON.stringify({ permission: p.papel }) });
  if (r.status === 201) return { resultado: "convite", codigo: "convite_enviado", referencia: `convite:${(await r.json()).id}`, detalhe: "Convite do GitHub enviado por e-mail. O acesso começa quando a pessoa aceitar.", proxima_em: emSeisHoras() };
  if (r.ok) return { resultado: "feito", codigo: "no_repositorio" };
  throw await recusa(r, r.status === 404 ? "O GitHub não achou o repositório ou a conta" : "O GitHub não deixou pôr no repositório");
}

/* ---------------- Google ---------------- */

const CI = "https://cloudidentity.googleapis.com/v1", DR = "https://www.googleapis.com/drive/v3";
const temGoogle = () => { try { const c = JSON.parse(env("GOOGLE_PROVISAO_CONTA")); return !!(c.client_email && c.private_key); } catch { return false; } };
async function tokenGoogle(p: Plano): Promise<string> {
  if (!temGoogle()) throw new Falha("manual", "sem_credencial", "A credencial do Google ainda não foi configurada.");
  const c = JSON.parse(env("GOOGLE_PROVISAO_CONTA")), t = Math.floor(relogio.agora() / 1000);
  /* sem "sub": a conta de serviço age como ela mesma, nunca no lugar de uma pessoa */
  const jwt = await assinar({ iss: c.client_email, aud: "https://oauth2.googleapis.com/token", iat: t, exp: t + 600,
    scope: p.alvo === "grupo" ? "https://www.googleapis.com/auth/cloud-identity.groups" : "https://www.googleapis.com/auth/drive" }, c.private_key);
  const r = await pedir("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) });
  if (!r.ok) throw new Falha("manual", "credencial_recusada", `O Google recusou a credencial: ${await motivo(r)}`);
  return (await r.json()).access_token;
}

async function google(i: Item, p: Plano): Promise<Resultado> {
  const cab = { authorization: `Bearer ${await tokenGoogle(p)}`, "content-type": "application/json" }, entra = i.operacao === "conceder";
  if (p.alvo === "grupo") {
    const g = await pedir(`${CI}/groups:lookup?groupKey.id=${e(p.onde)}`, { headers: cab });
    if (!g.ok) throw await recusa(g, `O Google não achou o grupo ${p.onde}, ou a conta de serviço não cuida dele`);
    const grupo = (await g.json()).name as string;
    if (entra) {
      const r = await pedir(`${CI}/${grupo}/memberships`, { method: "POST", headers: cab, body: JSON.stringify({ preferredMemberKey: { id: p.conta }, roles: [{ name: "MEMBER" }] }) });
      if (r.ok || r.status === 409) return { resultado: "feito", codigo: r.ok ? "no_grupo" : "ja_estava_dentro" };
      throw await recusa(r, "O Google não deixou pôr no grupo");
    }
    const m = await pedir(`${CI}/${grupo}/memberships:lookup?memberKey.id=${e(p.conta)}`, { headers: cab });
    if (m.status === 404) return { resultado: "feito", codigo: "ja_estava_fora" };
    if (!m.ok) throw await recusa(m, "O Google não disse se a pessoa está no grupo");
    const r = await pedir(`${CI}/${(await m.json()).name}`, { method: "DELETE", headers: cab });
    if (r.ok || r.status === 404) return { resultado: "feito", codigo: "retirado" };
    throw await recusa(r, "O Google não deixou tirar do grupo");
  }
  const perm = `${DR}/files/${e(p.onde)}/permissions`, todos = "supportsAllDrives=true";
  interface Perm { id: string; type: string; role: string; emailAddress?: string; deleted?: boolean; permissionDetails?: { inherited?: boolean }[]; }
  let minha: Perm | undefined, pagina = "";
  do {
    const r = await pedir(`${perm}?${todos}&pageSize=100&fields=${e("nextPageToken,permissions(id,type,role,emailAddress,deleted,permissionDetails(inherited))")}${pagina && `&pageToken=${e(pagina)}`}`, { headers: cab });
    if (!r.ok) throw await recusa(r, "A conta de serviço não cuida desta pasta");
    const j = await r.json() as { nextPageToken?: string; permissions?: Perm[] };
    minha = j.permissions?.find((x) => x.type === "user" && !x.deleted && x.emailAddress?.toLowerCase() === p.conta.toLowerCase()); pagina = j.nextPageToken ?? "";
  } while (!minha && pagina);
  const herdada = !!minha?.permissionDetails?.length && minha.permissionDetails.every((d) => d.inherited), alto = !!minha && !PAPEIS.drive.includes(minha.role);
  if (!entra) {
    if (!minha) return { resultado: "feito", codigo: "ja_estava_fora" };
    if (herdada || alto) throw new Falha("manual", herdada ? "por_outro_caminho" : "papel_alto", herdada ? `${p.conta} entra por uma pasta acima desta.` : `${p.conta} tem o papel ${minha.role}, que só se revoga à mão.`);
    const r = await pedir(`${perm}/${e(minha.id)}?${todos}`, { method: "DELETE", headers: cab });
    if (r.ok || r.status === 404) return { resultado: "feito", codigo: "retirado" };
    throw await recusa(r, "O Google não deixou parar de compartilhar");
  }
  if (minha && (alto || minha.role === p.papel)) return { resultado: "feito", codigo: alto ? "ja_tem_mais" : "ja_estava_dentro", referencia: minha.id };
  if (minha && !herdada) {
    const r = await pedir(`${perm}/${e(minha.id)}?${todos}`, { method: "PATCH", headers: cab, body: JSON.stringify({ role: p.papel }) });
    if (r.ok) return { resultado: "feito", codigo: "mudou_o_papel", referencia: minha.id };
    throw await recusa(r, "O Google não deixou mudar o papel");
  }
  const r = await pedir(`${perm}?${todos}&sendNotificationEmail=false&fields=id`, { method: "POST", headers: cab, body: JSON.stringify({ type: "user", role: p.papel, emailAddress: p.conta }) });
  if (r.ok) return { resultado: "feito", codigo: "compartilhado", referencia: (await r.json()).id };
  throw await recusa(r, "O Google não deixou compartilhar");
}

/** Faz uma ordem e diz o que aconteceu. Nunca lança: falha também é resultado. */
export async function aplicar(i: Item): Promise<Resultado> {
  let plano: Plano | null = null;
  try {
    plano = planejar(i);
    return i.provisao === "github" ? await github(i, plano) : await google(i, plano);
  } catch (x) {
    if (!(x instanceof Falha)) return { resultado: "repetir", codigo: "erro_interno", detalhe: "A automação parou no meio. Ela tenta de novo sozinha." };
    if (x.destino === "repetir") return { resultado: "repetir", codigo: x.codigo, detalhe: x.message, ...(x.espera > 9e5 ? { proxima_em: new Date(relogio.agora() + x.espera).toISOString() } : {}) };
    return { resultado: "manual", codigo: x.codigo, detalhe: x.message, tarefas: [x.tarefa ?? plano?.tarefa ?? "Faça a mudança no provedor"] };
  }
}

/* ---------------- o banco e quem chama ---------------- */

const base = () => env("SUPABASE_URL").replace(/\/+$/, "");
async function rpc(nome: string, corpo: unknown, token = env("SUPABASE_SERVICE_ROLE_KEY"), chave = token): Promise<unknown> {
  const r = await fetch(`${base()}/rest/v1/rpc/${nome}`, { method: "POST", headers: { apikey: chave, authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(TEMPO_CHAMADA) });
  if (!r.ok) throw new Error(`${nome}: ${await motivo(r)}`);
  return await r.json();
}
async function mesmoSegredo(a: string, b: string): Promise<boolean> {
  const h = async (t: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
  const [x, y] = await Promise.all([h(a), h(b)]); let d = 0; x.forEach((v, k) => { d |= v ^ y[k]; }); return d === 0;
}
/** O agendamento, com o segredo; ou um admin, com a segunda etapa e sem conector no meio. */
export async function quemChama(req: Request): Promise<"rotina" | "admin" | null> {
  const segredo = env("PROVISAO_SEGREDO"), veio = req.headers.get("x-provisao-segredo") ?? "";
  if (veio) return segredo.length >= 24 && await mesmoSegredo(veio, segredo) ? "rotina" : null;
  const token = /^Bearer (.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!token || token === env("SUPABASE_ANON_KEY")) return null;
  try {
    /* o Auth confere a assinatura e se a sessão ainda existe; só depois o conteúdo do token vale */
    const u = await fetch(`${base()}/auth/v1/user`, { headers: { apikey: env("SUPABASE_ANON_KEY"), authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(TEMPO_CHAMADA) });
    if (!u.ok) return null;
    const c = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (c.client_id || c.aal !== "aal2") return null;
    return await rpc("conta_ativa", {}, token, env("SUPABASE_ANON_KEY")) === true && await rpc("papel_atual", {}, token, env("SUPABASE_ANON_KEY")) === "admin" ? "admin" : null;
  } catch { return null; }
}

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export async function servir(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ status: "metodo" }, 405);
  if (!(await quemChama(req))) return json({ status: "sem_permissao" }, 403);
  let p: { ensaio?: boolean; acesso_id?: string; limite?: number } = {};
  try { p = await req.json() ?? {}; } catch { /* sem corpo: a fila inteira */ }
  const limite = Math.min(Math.max(Number(p.limite) || 20, 1), 50), so = p.acesso_id ? { acesso_id: String(p.acesso_id) } : {};
  const proximas = async (q: Record<string, unknown>) => ((await rpc("provisao_proximas", { p: q })) as { itens?: Item[] }).itens ?? [];
  const resumo = (i: Item) => ({ acesso_id: i.acesso_id, operacao: i.operacao, registro: i.pessoa.registro, item: i.item.nome });
  try {
    if (p.ensaio) {
      const itens = await proximas({ limite, ensaio: true, ...so });
      return json({ status: "ok", ensaio: true, credenciais: { github: temGithub(), google: temGoogle() }, itens: itens.map((i) => {
        try { return { ...resumo(i), faria: planejar(i).faria, automatico: i.provisao === "github" ? temGithub() : temGoogle() }; }
        catch (x) { return { ...resumo(i), faria: "Passar para uma pessoa", automatico: false, codigo: (x as Falha).codigo, porque: (x as Error).message }; }
      }) });
    }
    const feitos: unknown[] = [], comeco = relogio.agora();
    /* uma por vez: o Drive não aceita mudanças ao mesmo tempo no mesmo arquivo, e o que não couber no tempo não fica reservado */
    while (feitos.length < limite && relogio.agora() - comeco < TEMPO_TOTAL) {
      const [i] = await proximas({ limite: 1, ...so }); if (!i) break;
      const r = await aplicar(i);
      const g = await rpc("provisao_registrar", { p: { acesso_id: i.acesso_id, operacao: i.operacao, chave: i.chave, tentativa: i.tentativa, ...r } }) as { status: string };
      feitos.push({ ...resumo(i), resultado: r.resultado, codigo: r.codigo, registrado: g.status });
      if (p.acesso_id) break;
    }
    return json({ status: "ok", itens: feitos });
  } catch (x) {
    console.error("provisionar:", (x as Error).message);
    return json({ status: "erro", detalhe: (x as Error).message.slice(0, 200) }, 502);
  }
}

(globalThis as { Deno?: { serve?: (f: (r: Request) => Promise<Response>) => void } }).Deno?.serve?.(servir);
