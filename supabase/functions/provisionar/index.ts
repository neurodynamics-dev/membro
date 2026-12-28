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

   Depois das ordens por pessoa vêm as LIGAÇÕES (_3.0/DIRETORIO.md): um
   grupo do SOMA ligado a um Grupo do Google ou a um time do GitHub.
   ligacoes_proximas entrega o estado desejado inteiro; a função lê o
   real inteiro, compara, corrige (só com modo "aplicar") e responde
   com ligacao_registrar. A pasta e o repositório do grupo são
   compartilhados com o e-mail do grupo ou com o time, uma vez só.
     . só sai quem o SOMA incluiu ou quem alguém mandou retirar;
     . leitura que falha no meio não vira mudança: volta depois;
     . mais de 3 contas e mais de 20% de uma vez: ninguém sai até
       alguém confirmar no SOMA.

   O que ela NUNCA faz: dar papel de admin, dono, organizador ou
   mantenedor. Nível alto, credencial que falta, conta que a pessoa
   não informou e recusa do provedor viram tarefa para uma pessoa,
   com o passo escrito.

   Quem chama (POST, corpo { ensaio?, acesso_id?, ligacao_id?, limite? }):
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

export const VERSAO = "1.1.0";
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
  /** O acesso avulso acaba porque a pessoa passou a receber pelo grupo: continuar entrando pelo time é o certo. */
  pelo_grupo?: boolean;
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
      throw new Falha("repetir", r ? (limiteDoGithub(r) ? "http_429" : `http_${r.status}`) : "sem_resposta", r ? `O provedor respondeu ${await motivo(r)}` : `O provedor não respondeu (${erro}).`, espera);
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
const papelDoNivel = (alvo: string, cfg: Item["cfg"], nivel: string | null) => { const n = String(nivel ?? "").toLowerCase(); return String(cfg?.papeis?.[n] ?? DO_NIVEL[alvo]?.[n] ?? ""); };
const EMAIL_DE_GRUPO = /^[\w.+-]+@[\w.-]+\.\w+$/, NOME_NO_GITHUB = /^[\w.-]+$/, ID_DO_DRIVE = /^[\w-]{10,100}$/;
/** O repositório é sempre da organização da equipe: "outra/coisa" não passa. */
const semOrg = (repo: unknown, org: string) => String(repo ?? "").trim().replace(new RegExp(`^${org.replace(/\./g, "\\.")}/`, "i"), "");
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
    papel = papelDoNivel(alvo, c, i.nivel);
    if (!papel) falta("nivel_sem_papel", `Falta dizer que papel o nível ${i.nivel} tem em ${nome}.`);
    if (!PAPEIS[alvo].includes(papel)) falta("papel_alto", `O papel ${papel} é concedido à mão, pelo responsável por ${nome}.`);
  }
  const feito = (p: Omit<Plano, "conta" | "papel" | "tarefa">, tarefa: string): Plano => ({ ...p, conta, papel, tarefa });
  if (alvo === "grupo") {
    const g = campo(c.grupo, EMAIL_DE_GRUPO, "qual é o grupo");
    return feito({ alvo, onde: g, faria: entra ? `Pôr ${conta} no grupo ${g}` : `Tirar ${conta} do grupo ${g}` }, entra ? `No Google Groups, abra ${g} e adicione ${conta} como membro` : `No Google Groups, abra ${g} e remova ${conta}`);
  }
  if (alvo === "drive") {
    const a = campo(c.arquivo ?? c.pasta_id, ID_DO_DRIVE, "qual é a pasta");
    return feito({ alvo, onde: a, faria: entra ? `Compartilhar ${nome} com ${conta} como ${papel}` : `Parar de compartilhar ${nome} com ${conta}` }, entra ? `No Drive, compartilhe ${nome} com ${conta}` : `No Drive, abra o compartilhamento de ${nome} e remova ${conta}`);
  }
  const o = campo(org, NOME_NO_GITHUB, "qual é a organização do GitHub");
  if (alvo === "time") {
    const t = campo(c.time, NOME_NO_GITHUB, "qual é o time");
    return feito({ alvo, onde: `${o}/${t}`, faria: entra ? `Pôr ${conta} no time ${t}` : `Tirar ${conta} do time ${t}` }, entra ? `No GitHub, abra o time ${t} e adicione ${conta} como membro` : `No GitHub, abra o time ${t} e remova ${conta}`);
  }
  const r = campo(semOrg(c.repo, o), NOME_NO_GITHUB, "qual é o repositório");
  return feito({ alvo: "repositorio", onde: `${o}/${r}`, faria: entra ? `Dar a ${conta} o papel ${papel} em ${r}` : `Tirar ${conta} de ${r}` }, entra ? `No GitHub, abra ${r}, Settings, Collaborators, e adicione ${conta}` : `No GitHub, abra ${r}, Settings, Collaborators, e remova ${conta}`);
}

/* ---------------- GitHub ---------------- */

const GH = "https://api.github.com", e = encodeURIComponent;
const temGithub = () => !!(env("GITHUB_APP_ID") && env("GITHUB_APP_INSTALACAO") && env("GITHUB_APP_CHAVE"));
const cabGh = (t: string) => ({ authorization: `Bearer ${t}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "soma-provisionar", "content-type": "application/json" });
/** Um token por ordem, que só serve para ela: um repositório, uma permissão, uma hora. */
async function tokenGithub(pede: { repositories?: string[]; permissions: Record<string, "read" | "write"> }): Promise<string> {
  if (!temGithub()) throw new Falha("manual", "sem_credencial", "A credencial do GitHub ainda não foi configurada.");
  const t = Math.floor(relogio.agora() / 1000), jwt = await assinar({ iat: t - 60, exp: t + 540, iss: env("GITHUB_APP_ID") }, env("GITHUB_APP_CHAVE"));
  const r = await pedir(`${GH}/app/installations/${e(env("GITHUB_APP_INSTALACAO"))}/access_tokens`, { method: "POST", headers: cabGh(jwt),
    body: JSON.stringify(pede) });
  if (!r.ok) throw new Falha("manual", "credencial_recusada", `O GitHub recusou a credencial: ${await motivo(r)}`);
  return (await r.json()).token;
}
const recusa = async (r: Response, dica: string) => new Falha("manual", `http_${r.status}`, `${dica} (${await motivo(r)})`);
const emSeisHoras = () => new Date(relogio.agora() + 6 * 36e5).toISOString();

async function github(i: Item, p: Plano): Promise<Resultado> {
  const [org, nome] = p.onde.split("/"), quem = e(p.conta);
  const cab = cabGh(await tokenGithub(p.alvo === "time" ? { permissions: { members: "write" } } : { repositories: [nome], permissions: { administration: "write", metadata: "read" } }));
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
    if (!i.pelo_grupo && (await pedir(colab, { headers: cab })).status === 204) throw new Falha("manual", "por_outro_caminho", `${p.conta} ainda entra em ${nome} por um time ou pela permissão básica da organização.`);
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
async function tokenGoogle(escopo: "cloud-identity.groups" | "cloud-identity.groups.readonly" | "drive" | "drive.metadata.readonly"): Promise<string> {
  if (!temGoogle()) throw new Falha("manual", "sem_credencial", "A credencial do Google ainda não foi configurada.");
  const c = JSON.parse(env("GOOGLE_PROVISAO_CONTA")), t = Math.floor(relogio.agora() / 1000);
  /* sem "sub": a conta de serviço age como ela mesma, nunca no lugar de uma pessoa */
  const jwt = await assinar({ iss: c.client_email, aud: "https://oauth2.googleapis.com/token", iat: t, exp: t + 600,
    scope: `https://www.googleapis.com/auth/${escopo}` }, c.private_key);
  const r = await pedir("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) });
  if (!r.ok) throw new Falha("manual", "credencial_recusada", `O Google recusou a credencial: ${await motivo(r)}`);
  return (await r.json()).access_token;
}

interface Perm { id: string; type: string; role: string; emailAddress?: string; deleted?: boolean; permissionDetails?: { inherited?: boolean }[]; }
const TODOS = "supportsAllDrives=true", vemDeCima = (x?: Perm) => !!x?.permissionDetails?.length && x.permissionDetails.every((d) => d.inherited);
/** A permissão de uma conta ou de um grupo numa pasta, lendo todas as páginas até achar. */
async function permissao(arquivo: string, cab: HeadersInit, tipo: "user" | "group", conta: string): Promise<Perm | undefined> {
  let minha: Perm | undefined, pagina = "";
  do {
    const r = await pedir(`${DR}/files/${e(arquivo)}/permissions?${TODOS}&pageSize=100&fields=${e("nextPageToken,permissions(id,type,role,emailAddress,deleted,permissionDetails(inherited))")}${pagina && `&pageToken=${e(pagina)}`}`, { headers: cab });
    if (!r.ok) throw await recusa(r, "A conta de serviço não cuida desta pasta");
    const j = await r.json() as { nextPageToken?: string; permissions?: Perm[] };
    minha = j.permissions?.find((x) => x.type === tipo && !x.deleted && x.emailAddress?.toLowerCase() === conta.toLowerCase()); pagina = j.nextPageToken ?? "";
  } while (!minha && pagina);
  return minha;
}

async function google(i: Item, p: Plano): Promise<Resultado> {
  const cab = { authorization: `Bearer ${await tokenGoogle(p.alvo === "grupo" ? "cloud-identity.groups" : "drive")}`, "content-type": "application/json" }, entra = i.operacao === "conceder";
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
  const perm = `${DR}/files/${e(p.onde)}/permissions`, todos = TODOS;
  const minha = await permissao(p.onde, cab, "user", p.conta);
  const herdada = vemDeCima(minha), alto = !!minha && !PAPEIS.drive.includes(minha.role);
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

/* ---------------- a ligação de um grupo ---------------- */

export interface Recurso { item_id: string; nome: string; cfg: Item["cfg"]; nivel: string | null; acao: "dar" | "tirar"; referencia?: string | null; }
export interface Ligacao {
  ligacao_id: string; versao: number; tentativa: number; provedor: "google" | "github"; alvo: string; modo: "conferir" | "aplicar"; liberada: boolean;
  grupo: { id: number; nome: string }; pessoas: { registro: number; nome: string; conta: string }[]; sobras: string[]; remover: string[]; recursos: Recurso[];
}
type Situacao = "dentro" | "convite" | "falta" | "sobra" | "estranha" | "alta" | "erro";
export interface Relato {
  resultado: "feito" | "travada" | "repetir" | "manual"; codigo?: string; detalhe?: string; proxima_em?: string;
  pessoas?: { conta: string; registro?: number; situacao: Situacao; posta?: true; papel?: string; codigo?: string }[];
  recursos?: { item_id: string; nivel: string | null; situacao: "dentro" | "falta" | "tirado" | "alta" | "erro"; referencia?: string; codigo?: string }[];
}
/** Quem está lá. alto: não se toca. fixa: vem de um time filho, não sai por aqui. */
interface La { papel: string; alto?: boolean; fixa?: boolean; convite?: boolean; nome?: string; }
/** O que o grupo tem num recurso. fixo: vem de uma pasta acima. */
interface Tem { papel: string; alto: boolean; fixo?: boolean; id?: string; }
interface Provedor {
  pausa: number;
  pessoas(): Promise<Map<string, La>>;
  incluir(conta: string): Promise<{ situacao: Situacao; papel: string; posta: boolean; codigo?: string }>;
  /** false: na hora de retirar, a conta tinha papel alto, e ficou. */
  retirar(conta: string, la: La): Promise<boolean>;
  onde(cfg: Item["cfg"]): string;
  tem(onde: string): Promise<Tem | null>;
  dar(onde: string, papel: string, tem: Tem | null): Promise<string>;
  tirar(onde: string, tem: Tem): Promise<boolean>;
}
const PAGINAS = 100;
const falhaDeConfig = (texto: string) => new Falha("manual", "configuracao", texto);

function noGithub(l: Ligacao): Provedor {
  const aplica = l.modo === "aplicar", org = env("GITHUB_ORG"), time = `${GH}/orgs/${e(org)}/teams/${e(l.alvo)}`, tokens = new Map<string, HeadersInit>();
  /* conferir pede token que só lê; e cada repositório tem o seu, para um que falte não derrubar os outros */
  const cab = async (repo = ""): Promise<HeadersInit> => {
    if (!tokens.has(repo)) tokens.set(repo, cabGh(await tokenGithub(repo ? { repositories: [repo], permissions: { members: "read", metadata: "read", ...(aplica ? { administration: "write" as const } : {}) } } : { permissions: { members: aplica ? "write" : "read" } })));
    return tokens.get(repo)!;
  };
  const lista = async <T>(u: string, dica: string): Promise<T[]> => {
    const tudo: T[] = [];
    for (let pag = 1; pag <= PAGINAS; pag++) {
      const r = await pedir(`${u}${u.includes("?") ? "&" : "?"}per_page=100&page=${pag}`, { headers: await cab() }); if (!r.ok) throw await recusa(r, dica);
      const l = await r.json() as T[]; tudo.push(...l);
      if (l.length < 100 && !/rel="next"/.test(r.headers.get("link") ?? "")) return tudo;
    }
    throw new Falha("manual", "lista_grande", "A lista do GitHub não coube em uma leitura.");
  };
  const participa = async (conta: string) => { const r = await pedir(`${time}/memberships/${e(conta)}`, { headers: await cab() }); if (r.status === 404) return null; if (!r.ok) throw await recusa(r, "O GitHub não disse se a conta está no time"); return await r.json() as { state: string; role: string }; };
  return {
    pausa: 1000,   // o GitHub pede um segundo entre uma mudança e outra
    async pessoas() {
      if (!NOME_NO_GITHUB.test(org) || !NOME_NO_GITHUB.test(l.alvo)) throw falhaDeConfig("A conexão não diz qual é o time do GitHub.");
      const la = new Map<string, La>(), dica = `O GitHub não mostrou o time ${l.alvo}`;
      for (const papel of ["maintainer", "member"]) for (const x of await lista<{ login: string; inherited?: boolean }>(`${time}/members?role=${papel}`, dica)) {
        const c = x.login.toLowerCase(); if (!la.has(c)) la.set(c, { papel, alto: papel === "maintainer", fixa: x.inherited === true });
      }
      /* convite por e-mail vem sem login: não há conta para comparar */
      for (const x of await lista<{ login: string | null }>(`${time}/invitations`, dica)) if (x.login && !la.has(x.login.toLowerCase())) la.set(x.login.toLowerCase(), { papel: "", convite: true });
      return la;
    },
    async incluir(conta) {
      /* pergunta antes: pôr como membro quem é mantenedor o rebaixaria */
      const antes = await participa(conta); if (antes) return { situacao: antes.state === "active" ? "dentro" : "convite", papel: antes.role, posta: false };
      const r = await pedir(`${time}/memberships/${e(conta)}`, { method: "PUT", headers: await cab(), body: JSON.stringify({ role: "member" }) });
      if (!r.ok) throw await recusa(r, r.status === 404 ? "O GitHub não achou a conta" : "O GitHub não deixou incluir no time");
      return { situacao: (await r.json()).state === "active" ? "dentro" : "convite", papel: "member", posta: true };
    },
    async retirar(conta) {
      const antes = await participa(conta); if (!antes) return true; if (antes.role !== "member") return false;
      const r = await pedir(`${time}/memberships/${e(conta)}`, { method: "DELETE", headers: await cab() });
      if (!r.ok && r.status !== 404) throw await recusa(r, "O GitHub não deixou retirar do time"); return true;
    },
    onde(cfg) { const r = semOrg(cfg?.repo, org); if (!NOME_NO_GITHUB.test(r)) throw falhaDeConfig("Falta dizer qual é o repositório."); return r; },
    async tem(repo) {
      const r = await pedir(`${time}/repos/${e(org)}/${e(repo)}`, { headers: { ...await cab(repo), accept: "application/vnd.github.v3.repository+json" } });
      if (r.status === 404) return null; if (!r.ok) throw await recusa(r, `O GitHub não mostrou o repositório ${repo}`);
      const j = await r.json() as { permissions?: Record<string, boolean> }, papel = ["admin", "maintain", "push", "triage", "pull"].find((x) => j.permissions?.[x]);
      if (!papel) throw new Falha("manual", "papel_desconhecido", `O GitHub não disse o papel do time em ${repo}.`);
      return { papel, alto: papel === "admin" || papel === "maintain" };
    },
    async dar(repo, papel) {
      const r = await pedir(`${time}/repos/${e(org)}/${e(repo)}`, { method: "PUT", headers: await cab(repo), body: JSON.stringify({ permission: papel }) });
      if (!r.ok) throw await recusa(r, `O GitHub não deixou dar ${repo} ao time`); return `time:${papel}`;
    },
    async tirar(repo) {
      const r = await pedir(`${time}/repos/${e(org)}/${e(repo)}`, { method: "DELETE", headers: await cab(repo) });
      if (!r.ok && r.status !== 404) throw await recusa(r, `O GitHub não deixou retirar ${repo} do time`);
      return !(await this.tem(repo));   // o que vem do time de cima continua
    },
  };
}

function noGoogle(l: Ligacao): Provedor {
  const aplica = l.modo === "aplicar", cabs: Record<string, HeadersInit> = {}; let grupo = "";
  const cab = async (onde: "grupo" | "drive") => cabs[onde] ??= { authorization: `Bearer ${await tokenGoogle(onde === "grupo" ? (aplica ? "cloud-identity.groups" : "cloud-identity.groups.readonly") : (aplica ? "drive" : "drive.metadata.readonly"))}`, "content-type": "application/json" };
  /* a resposta é uma operação: 200 também pode trazer erro dentro */
  const deuCerto = async (r: Response, dica: string) => { if (!r.ok) throw await recusa(r, dica); const x = (await r.json().catch(() => ({}))) as { error?: { code?: number; message?: string } }; if (x.error) throw new Falha("manual", `operacao_${x.error.code ?? "erro"}`, `${dica} (${String(x.error.message ?? "").slice(0, 200)})`); };
  return {
    pausa: 0,
    async pessoas() {
      if (!EMAIL_DE_GRUPO.test(l.alvo)) throw falhaDeConfig("A conexão não diz qual é o Grupo do Google.");
      const g = await pedir(`${CI}/groups:lookup?groupKey.id=${e(l.alvo)}`, { headers: await cab("grupo") });
      if (!g.ok) throw await recusa(g, `O Google não achou o grupo ${l.alvo}, ou a conta de serviço não o administra`);
      grupo = (await g.json()).name;
      const la = new Map<string, La>(); let pagina = "";
      for (let pag = 0; ; pag++) {
        if (pag >= PAGINAS) throw new Falha("manual", "lista_grande", "A lista do Google não coube em uma leitura.");
        const r = await pedir(`${CI}/${grupo}/memberships?view=FULL&pageSize=500${pagina && `&pageToken=${e(pagina)}`}`, { headers: await cab("grupo") });
        if (!r.ok) throw await recusa(r, `O Google não mostrou quem está em ${l.alvo}`);
        const j = await r.json() as { nextPageToken?: string; memberships?: { name: string; type?: string; preferredMemberKey?: { id?: string }; roles?: { name: string }[] }[] };
        for (const x of j.memberships ?? []) {
          const papeis = (x.roles ?? []).map((y) => y.name), papel = ["OWNER", "MANAGER"].find((y) => papeis.includes(y)) ?? (papeis.includes("MEMBER") ? (x.type === "GROUP" ? "GROUP" : "MEMBER") : "");
          /* sem papel na resposta, não há como saber se é proprietário: conta como papel alto */
          la.set((x.preferredMemberKey?.id ?? x.name).toLowerCase(), { papel, alto: !["MEMBER", "GROUP"].includes(papel), nome: x.name });
        }
        if (!(pagina = j.nextPageToken ?? "")) return la;
      }
    },
    async incluir(conta) {
      const r = await pedir(`${CI}/${grupo}/memberships`, { method: "POST", headers: await cab("grupo"), body: JSON.stringify({ preferredMemberKey: { id: conta }, roles: [{ name: "MEMBER" }] }) });
      if (r.status === 409) return { situacao: "dentro", papel: "MEMBER", posta: true, codigo: "outro_endereco" };   // a mesma conta, listada por outro e-mail
      await deuCerto(r, "O Google não deixou incluir no grupo"); return { situacao: "dentro", papel: "MEMBER", posta: true };
    },
    async retirar(_conta, la) {
      const r = await pedir(`${CI}/${la.nome}`, { method: "DELETE", headers: await cab("grupo") }); if (r.status === 404) return true;
      await deuCerto(r, "O Google não deixou retirar do grupo"); return true;
    },
    onde(cfg) { const a = String(cfg?.arquivo ?? cfg?.pasta_id ?? "").trim(); if (!ID_DO_DRIVE.test(a)) throw falhaDeConfig("Falta dizer qual é a pasta."); return a; },
    async tem(pasta) { const x = await permissao(pasta, await cab("drive"), "group", l.alvo); return x ? { papel: x.role, alto: !PAPEIS.drive.includes(x.role), fixo: vemDeCima(x), id: x.id } : null; },
    async dar(pasta, papel, tem) {
      const u = `${DR}/files/${e(pasta)}/permissions`, muda = tem && !tem.fixo;
      const r = await pedir(muda ? `${u}/${e(tem.id!)}?${TODOS}&fields=id` : `${u}?${TODOS}&sendNotificationEmail=false&fields=id`, { method: muda ? "PATCH" : "POST", headers: await cab("drive"), body: JSON.stringify(muda ? { role: papel } : { type: "group", role: papel, emailAddress: l.alvo }) });
      if (!r.ok) throw await recusa(r, "O Google não deixou compartilhar a pasta com o grupo"); return (await r.json()).id;
    },
    async tirar(pasta, tem) {
      const r = await pedir(`${DR}/files/${e(pasta)}/permissions/${e(tem.id!)}?${TODOS}`, { method: "DELETE", headers: await cab("drive") });
      if (!r.ok && r.status !== 404) throw await recusa(r, "O Google não deixou parar de compartilhar a pasta"); return true;
    },
  };
}

const daqui = (ms: number) => new Date(relogio.agora() + ms).toISOString();
const semFalha = (x: unknown) => x instanceof Falha ? x : new Falha("repetir", "erro_interno", "A automação parou no meio. Ela tenta de novo sozinha.");

/** O código que a tela de conexões conhece; o número do provedor continua no detalhe. */
const codigoDe = (f: Falha) => ({ http_401: "sem_permissao", http_403: "sem_permissao", credencial_recusada: "sem_permissao", http_404: "nao_encontrado", http_429: "limite", sem_resposta: "indisponivel" } as Papeis)[f.codigo] ?? (/^http_5/.test(f.codigo) ? "indisponivel" : f.codigo);

/** Lê o que há, compara com o que deve haver e corrige. Nunca lança. Primeiro toda a leitura; só depois a primeira mudança. */
export async function sincronizar(l: Ligacao, ate = Infinity): Promise<Relato> {
  const pv = l.provedor === "github" ? noGithub(l) : noGoogle(l), aplica = l.modo === "aplicar", alvo = l.provedor === "github" ? "repositorio" : "drive";
  let la: Map<string, La>; const vistos: { r: Recurso; onde: string; papel: string; tem: Tem | null; falha?: Falha }[] = [];
  try {
    la = await pv.pessoas();
    for (const r of l.recursos ?? []) {
      const v = { r, onde: "", papel: papelDoNivel(alvo, r.cfg, r.nivel), tem: null } as (typeof vistos)[number]; vistos.push(v);
      try {
        v.onde = pv.onde(r.cfg);
        if (r.acao === "dar" && !v.papel) throw new Falha("manual", "nivel_sem_papel", `Falta dizer que papel o nível ${r.nivel} tem em ${r.nome}.`);
        if (r.acao === "dar" && !PAPEIS[alvo].includes(v.papel)) throw new Falha("manual", "papel_alto", `O papel ${v.papel} é concedido à mão.`);
        v.tem = await pv.tem(v.onde);
      } catch (x) { v.falha = semFalha(x); if (v.falha.destino === "repetir") throw v.falha; }
    }
  } catch (x) {
    const f = semFalha(x);
    return { resultado: f.destino, codigo: codigoDe(f), detalhe: f.message, ...(f.espera > 9e5 ? { proxima_em: daqui(f.espera) } : {}) };
  }

  const deve = new Map(l.pessoas.map((x) => [x.conta.toLowerCase(), x.registro])), postas = new Set(l.sobras.map((x) => x.toLowerCase())), total = la.size;
  const saem = [...new Set([...postas, ...l.remover.map((x) => x.toLowerCase())])].filter((c) => { const x = la.get(c); return x && !deve.has(c) && !x.alto && !x.fixa; });
  const trava = aplica && !l.liberada && saem.length > 3 && saem.length > total * 0.2;
  const pessoas: NonNullable<Relato["pessoas"]> = [], recursos: NonNullable<Relato["recursos"]> = [], erros = new Map<string, string>();
  let parou: Falha | null = null, feitas = 0, recusas = 0, adiadas = 0;
  /* uma mudança. null: não tentou (conferir, sem tempo, provedor fora). Três recusas seguidas também param: é a credencial, não a conta. */
  const agir = async <T>(f: () => Promise<T>): Promise<T | Falha | null> => {
    if (!aplica) return null;
    if (!parou && relogio.agora() > ate) parou = new Falha("repetir", "continua", "", 6e4);
    if (parou) { adiadas++; return null; }
    if (feitas++ && pv.pausa) await relogio.dormir(pv.pausa);
    try { const r = await f(); recusas = 0; return r; }
    catch (x) { const q = semFalha(x); if (q.destino === "repetir" || ++recusas >= 3) parou = q; return q; }
  };

  if (!trava) for (const c of saem) {
    const r = await agir(() => pv.retirar(c, la.get(c)!));
    if (r === true) la.delete(c); else if (r === false) la.get(c)!.alto = true; else if (r) erros.set(c, codigoDe(r));
  }
  for (const [conta, registro] of deve) if (!la.has(conta)) {
    const r = await agir(() => pv.incluir(conta));
    /* resposta perdida no caminho: pode ter entrado. Fica marcada como incluída pelo SOMA, para poder sair depois. */
    if (r instanceof Falha) pessoas.push({ conta, registro, situacao: "erro", codigo: codigoDe(r), ...(r.destino === "repetir" ? { posta: true as const } : {}) });
    else if (r) pessoas.push({ conta, registro, situacao: r.situacao, papel: r.papel, codigo: r.codigo, ...(r.posta ? { posta: true as const } : {}) });
    else pessoas.push({ conta, registro, situacao: "falta" });
  }
  for (const [conta, x] of la) pessoas.push({ conta, registro: deve.get(conta), papel: x.papel || undefined,
    situacao: deve.has(conta) ? (x.convite ? "convite" : "dentro") : x.alto ? "alta" : postas.has(conta) && !x.fixa ? "sobra" : "estranha",
    codigo: erros.get(conta) ?? (x.fixa ? "por_outro_time" : x.convite && !deve.has(conta) ? "convite_aberto" : undefined) });

  for (const { r, onde, papel, tem, falha } of vistos) {
    const diz = (situacao: NonNullable<Relato["recursos"]>[number]["situacao"], codigo?: string, referencia?: string) => recursos.push({ item_id: r.item_id, nivel: r.nivel, situacao, codigo, referencia });
    if (falha) { diz("erro", codigoDe(falha)); continue; }
    if (r.acao === "dar") {
      if (tem?.alto) { diz("alta", "ja_tem_mais"); continue; }
      if (tem?.papel === papel) { diz("dentro"); continue; }
      if (tem?.fixo && PAPEIS[alvo].indexOf(tem.papel) > PAPEIS[alvo].indexOf(papel)) { diz("dentro", "por_outro_caminho"); continue; }
      const x = await agir(() => pv.dar(onde, papel, tem));
      if (x instanceof Falha) diz("erro", codigoDe(x)); else if (x) diz("dentro", undefined, x); else diz("falta");
      continue;
    }
    /* a referência só existe quando foi o SOMA que compartilhou: sem ela, já estava lá, e fica */
    if (!tem) diz("tirado"); else if (tem.alto || !r.referencia) diz("alta", tem.alto ? "papel_alto" : "fora_do_soma");
    else if (tem.fixo) diz("erro", "por_outro_caminho");
    else if (trava || !aplica) diz("dentro", "a_retirar");
    else { const x = await agir(() => pv.tirar(onde, tem)); if (x === true) diz("tirado"); else diz("erro", x instanceof Falha ? codigoDe(x) : x === false ? "por_outro_caminho" : "a_retirar"); }
  }

  const fim = parou as Falha | null, volta = fim?.destino === "repetir" ? { proxima_em: daqui(fim.codigo === "continua" ? 6e4 : Math.max(fim.espera, 3e5)) } : {};
  if (trava) return { resultado: "travada", codigo: "retirada_em_massa", detalhe: `${saem.length} de ${total} contas sairiam de uma vez.`, pessoas, recursos, ...volta };
  return { resultado: "feito", ...(fim ? { codigo: codigoDe(fim), detalhe: fim.codigo === "continua" ? `Mudanças à espera da próxima passagem: ${adiadas}.` : fim.message } : {}), pessoas, recursos, ...volta };
}

/* ---------------- o banco e quem chama ---------------- */

const base = () => env("SUPABASE_URL").replace(/\/+$/, "");
async function rpc(nome: string, corpo: unknown, token = env("SUPABASE_SERVICE_ROLE_KEY"), chave = token): Promise<unknown> {
  const r = await fetch(`${base()}/rest/v1/rpc/${nome}`, { method: "POST", headers: { apikey: chave, authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(TEMPO_CHAMADA) });
  if (!r.ok) throw new Error(`${nome}: ${await motivo(r)}`);
  return await r.json();
}
/** O registro diz quem o SOMA incluiu: perdê-lo impediria a saída depois. Por isso insiste; a repetida volta como superada. */
async function registrarLigacao(p: Record<string, unknown>): Promise<{ status: string; estado?: string }> {
  for (let n = 1; ; n++) try { return await rpc("ligacao_registrar", { p }) as { status: string; estado?: string }; } catch (x) { if (n >= TENTATIVAS) throw x; await relogio.dormir(1000 * n); }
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
  let p: { ensaio?: boolean; acesso_id?: string; ligacao_id?: string; limite?: number } = {};
  try { p = await req.json() ?? {}; } catch { /* sem corpo: a fila inteira */ }
  const limite = Math.min(Math.max(Number(p.limite) || 20, 1), 50), so = p.acesso_id ? { acesso_id: String(p.acesso_id) } : {};
  const proximas = async (q: Record<string, unknown>) => ((await rpc("provisao_proximas", { p: q })) as { itens?: Item[] }).itens ?? [];
  const resumo = (i: Item) => ({ acesso_id: i.acesso_id, operacao: i.operacao, registro: i.pessoa.registro, item: i.item.nome });
  const soLigacao = p.ligacao_id ? { ligacao_id: String(p.ligacao_id) } : {};
  const ligacoes = async (q: Record<string, unknown>) => ((await rpc("ligacoes_proximas", { p: q })) as { itens?: Ligacao[] }).itens ?? [];
  const qual = (l: Ligacao) => ({ ligacao_id: l.ligacao_id, grupo: l.grupo.nome, provedor: l.provedor, alvo: l.alvo, modo: l.modo });
  /* com acesso_id, só o acesso; com ligacao_id, só a ligação */
  const querAcessos = !p.ligacao_id, querLigacoes = !p.acesso_id;
  try {
    if (p.ensaio) {
      const itens = querAcessos ? await proximas({ limite, ensaio: true, ...so }) : [], ls: Ligacao[] = []; let falta = "";
      if (querLigacoes) try { ls.push(...await ligacoes({ limite: 20, ensaio: true, ...soLigacao })); } catch (x) { if (p.ligacao_id) throw x; falta = (x as Error).message.slice(0, 200); }
      return json({ status: falta ? "parcial" : "ok", ...(falta ? { detalhe: falta } : {}), ensaio: true, credenciais: { github: temGithub(), google: temGoogle() }, itens: itens.map((i) => {
        try { return { ...resumo(i), faria: planejar(i).faria, automatico: i.provisao === "github" ? temGithub() : temGoogle() }; }
        catch (x) { return { ...resumo(i), faria: "Passar para uma pessoa", automatico: false, codigo: (x as Falha).codigo, porque: (x as Error).message }; }
      }), ligacoes: ls.map((l) => ({ ...qual(l), automatico: l.provedor === "github" ? temGithub() : temGoogle(), devem_estar: l.pessoas.map((x) => x.conta), retiraria: [...l.sobras, ...l.remover],
        recursos: l.recursos.map((r) => ({ nome: r.nome, acao: r.acao, papel: papelDoNivel(l.provedor === "github" ? "repositorio" : "drive", r.cfg, r.nivel) || null })) })) });
    }
    const feitos: unknown[] = [], comeco = relogio.agora();
    /* uma por vez: o Drive não aceita mudanças ao mesmo tempo no mesmo arquivo, e o que não couber no tempo não fica reservado */
    while (querAcessos && feitos.length < limite && relogio.agora() - comeco < TEMPO_TOTAL) {
      const [i] = await proximas({ limite: 1, ...so }); if (!i) break;
      const r = await aplicar(i);
      const g = await rpc("provisao_registrar", { p: { acesso_id: i.acesso_id, operacao: i.operacao, chave: i.chave, tentativa: i.tentativa, ...r } }) as { status: string };
      feitos.push({ ...resumo(i), resultado: r.resultado, codigo: r.codigo, registrado: g.status });
      if (p.acesso_id) break;
    }
    /* as ligações, com o tempo que sobrou. Uma falha aqui não desfaz nem esconde o que já foi feito acima. */
    const ligadas: unknown[] = [];
    try {
      while (querLigacoes && ligadas.length < limite && relogio.agora() - comeco < TEMPO_TOTAL * 0.7) {
        const [l] = await ligacoes({ limite: 1, ...soLigacao }); if (!l) break;
        const r = await sincronizar(l, comeco + TEMPO_TOTAL), conta = (s: Situacao) => r.pessoas?.filter((x) => x.situacao === s).length || undefined;
        const g = await registrarLigacao({ ligacao_id: l.ligacao_id, versao: l.versao, tentativa: l.tentativa, ...r });
        ligadas.push({ ...qual(l), resultado: r.resultado, codigo: r.codigo, detalhe: r.detalhe, registrado: g.status, estado: g.estado, contas: { dentro: conta("dentro"), convite: conta("convite"), falta: conta("falta"), sobra: conta("sobra"), estranha: conta("estranha"), alta: conta("alta"), erro: conta("erro") } });
        if (p.ligacao_id) break;
      }
    } catch (x) {
      if (p.ligacao_id) throw x;
      console.error("provisionar, ligações:", (x as Error).message);
      return json({ status: "parcial", itens: feitos, ligacoes: ligadas, detalhe: (x as Error).message.slice(0, 200) });
    }
    return json({ status: "ok", itens: feitos, ligacoes: ligadas });
  } catch (x) {
    console.error("provisionar:", (x as Error).message);
    return json({ status: "erro", detalhe: (x as Error).message.slice(0, 200) }, 502);
  }
}

(globalThis as { Deno?: { serve?: (f: (r: Request) => Promise<Response>) => void } }).Deno?.serve?.(servir);
