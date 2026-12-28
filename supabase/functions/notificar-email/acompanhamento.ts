/* Os e-mails das ferramentas de acompanhamento (SOMA 3.1.0): reporte de
   liderança, PCM, PERMA e recadastro. O banco põe na fila acomp_emails a
   ferramenta, o momento e os dados; aqui só se escreve. A fila só anda com a
   chave da ferramenta ligada na gestão dela (#/acompanhamento/gestao/<ferramenta>).
   Sem dependência do Deno: gera as amostras de mailer/acompanhamento/ no Node
   (node --experimental-strip-types amostras-acompanhamento.ts). */
import { esc, moldura, esp, titulo, texto, botao, CORTEX, type Paleta } from "./marca.ts";

const logo = (f: string) => `https://brand.neurodynamics.dev/assets/logo-imagotipo-${f}-dark.png`;
/* a cor de cada ferramenta na galeria. O primário destas não lê no branco: link no escuro */
const GLIA: Paleta = { light: "#E9EFEA", medium: "#C3D3C7", primary: "#8AA894", dark: "#2E4636", logo: logo("glia"), link: "#2E4636" };
const DENDRITO: Paleta = { light: "#EEE8FE", medium: "#CDBEFC", primary: "#A78BFA", dark: "#3B2378", logo: logo("dendrito"), link: "#3B2378" };
const NEURON: Paleta = { light: "#E4F2E3", medium: "#B3D9B0", primary: "#5AA65E", dark: "#1F4A22", logo: logo("neuron"), link: "#1F4A22" };

export const FERRAMENTAS = ["reporte", "pcm", "perma", "recadastro"] as const;
export const MOMENTOS = ["abertura", "lembrete", "ultimo_dia", "atraso", "prazo", "resultado"] as const;
export type Ferramenta = (typeof FERRAMENTAS)[number];
export type Momento = (typeof MOMENTOS)[number];
export type EnvioAcompanhamento = {
  id?: number; ferramenta: Ferramenta; tipo: Momento; para_email?: string; para_nome: string; teste?: boolean;
  dados: {
    titulo?: string; semana?: string; prazo?: string | null; fecha_em?: string | null; perguntas?: number; respostas?: number;
    minimo?: number; liderados?: number; bloqueia?: boolean; href?: string;
  };
};
/** Os momentos de cada ferramenta: só PCM e PERMA publicam resultado. */
export const momentosDe = (f: Ferramenta): Momento[] => MOMENTOS.filter((m) => m !== "resultado" || f === "pcm" || f === "perma");

const COR: Record<Ferramenta, Paleta> = { reporte: GLIA, pcm: CORTEX, perma: DENDRITO, recadastro: NEURON };
const CATEGORIA: Record<Ferramenta, string> = { reporte: "Reporte de liderança", pcm: "PCM", perma: "PERMA", recadastro: "Recadastro" };
const SANS = "'Instrument Sans',Helvetica,Arial,sans-serif";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const s = (v: unknown) => (v == null ? "" : String(v)).trim();
const pl = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
/* os relógios em Brasília */
const local = (v: unknown) => { const t = Date.parse(s(v)); return !s(v) || isNaN(t) ? null : new Date(t - 3 * 3600e3); };
const dia = (v: unknown) => { const d = local(v); return d ? `${DIAS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}` : ""; };
const hora = (v: unknown) => { const d = local(v); return d ? `${d.getUTCHours()}h${d.getUTCMinutes() ? String(d.getUTCMinutes()).padStart(2, "0") : ""}` : ""; };
const quando = (v: unknown) => dia(v) ? `${dia(v)}, às ${hora(v)}` : "";
/** 2027-01-04 -> "4 a 10 de janeiro", ou "28 de dezembro a 3 de janeiro" */
function semana(v: unknown): string {
  const m = s(v).match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return "";
  const a = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])), b = new Date(a.getTime() + 6 * 864e5);
  return `${a.getUTCDate()}${a.getUTCMonth() === b.getUTCMonth() ? "" : ` de ${MESES[a.getUTCMonth()]}`} a ${b.getUTCDate()} de ${MESES[b.getUTCMonth()]}`;
}

type Par = [string, string];
type Escrito = { assunto: string; h1: string; frase: string; pares: Par[]; acao: string; nota: string; rodape: string };

function escrever(e: EnvioAcompanhamento): Escrito {
  const d = e.dados || {}, t = e.tipo, f = e.ferramenta, prazo = s(d.prazo), ate = quando(prazo);
  const mes = /^[A-ZÇ][a-zç]+ de \d{4}$/.test(s(d.titulo));
  const nome = f === "reporte" ? "Reporte de liderança" : f === "recadastro" ? s(d.titulo) || "Recadastro"
    : `${f === "pcm" ? "PCM" : "PERMA"}${s(d.titulo) ? (mes ? ` de ${s(d.titulo).toLowerCase()}` : ` ${s(d.titulo)}`) : ""}`;
  const verbo = { reporte: "Envie", pcm: "Responda", perma: "Responda", recadastro: "Confirme" }[f];
  const falta = { reporte: "Falta o envio do seu reporte.", pcm: "Falta a sua resposta.", perma: "Falta a sua resposta.", recadastro: "Falta a confirmação dos seus dados." }[f];
  const oque = { reporte: "o reporte", pcm: "a resposta", perma: "a resposta", recadastro: "a confirmação" }[f];
  const rodape = "E-mail automático do SOMA, enviado pelo Depto. de Pessoal ";

  if (t === "resultado") {
    const n = Number(d.respostas) || 0, pcm = f === "pcm";
    return {
      assunto: `${nome}: resultado da ${pcm ? "sua equipe" : "equipe"}`, h1: pcm ? "Resultado da sua equipe" : "Resultado da equipe",
      frase: pcm ? "As respostas dos seus liderados sobre a gestão, a equipe e a última reunião geral estão disponíveis." : "O resultado da pesquisa de bem-estar está disponível para toda a equipe.",
      pares: [["Rodada", s(d.titulo)], ["Respostas", n ? String(n) : ""]], acao: "Ver resultado",
      nota: "O resultado reúne as respostas, sem identificar quem respondeu.",
      rodape: `${rodape}${pcm ? "a quem tem liderados" : "a toda a equipe"}.`,
    };
  }

  /* o que há para responder, e quem lê */
  const conteudo: Par[] = f === "reporte"
    ? [["Semana", semana(d.semana)], ["Conteúdo", "Entregas e assiduidade de cada liderado, escalonamentos e publicações no feed"], ["Liderados", d.liderados ? String(d.liderados) : ""]]
    : f === "pcm" ? [["Assuntos", "Equipe, gestão e última reunião geral"], ["Perguntas", d.perguntas ? `Até ${d.perguntas}` : ""]]
    : f === "perma" ? [["Assunto", "Bem-estar"], ["Perguntas", d.perguntas ? String(d.perguntas) : ""]]
    : [["Conteúdo", "Identificação, contato, endereço e curso"]];
  const sigilo = f === "pcm" || f === "perma"
    ? `A resposta é guardada sem o seu nome.${d.minimo ? ` O resultado só aparece com ${pl(d.minimo, "resposta", "respostas")} ou mais.` : ""}` : "";
  const bloqueio = d.bloqueia ? `Depois do prazo, o portal exige ${oque} antes de abrir as outras telas.` : "";
  const nota = [sigilo, bloqueio].filter(Boolean).join(" ");
  const comum = { acao: { reporte: "Abrir reporte", pcm: "Responder", perma: "Responder", recadastro: "Conferir dados" }[f], rodape: `${rodape}${f === "reporte" ? "a quem tem liderados" : "a toda a equipe"}.` };
  const linhaPrazo: Par = ["Prazo", ate];

  switch (t) {
    case "abertura":
      return { ...comum, assunto: f === "reporte" ? `${nome}: semana de ${semana(d.semana)}` : `${nome}${prazo ? `: ${verbo.toLowerCase()} até ${dia(prazo)}` : ""}`,
        h1: { reporte: "Reporte da semana", pcm: "Pesquisa do mês", perma: "Pesquisa do semestre", recadastro: "Recadastro" }[f],
        frase: { reporte: "O reporte da semana está aberto.", pcm: "A pesquisa deste mês está aberta. São poucas perguntas, para responder com calma.", perma: "A pesquisa de bem-estar do semestre está aberta.", recadastro: "Confira os dados da sua ficha, corrija o que mudou e confirme." }[f],
        pares: [linhaPrazo, ...conteudo], nota };
    case "ultimo_dia":
      return { ...comum, assunto: `${nome}: último dia, até ${hora(prazo)}`, h1: "Último dia", frase: `${falta} O prazo termina hoje, às ${hora(prazo)}.`, pares: [linhaPrazo, ...conteudo], nota };
    case "atraso":
      return { ...comum, assunto: `${nome}: prazo encerrado`, h1: "Prazo encerrado", frase: falta,
        pares: [["Prazo", ate], ["Aceito até", Date.parse(s(d.fecha_em)) > Date.parse(prazo) ? quando(d.fecha_em) : ""], ...conteudo.filter(([r]) => r === "Semana" || r === "Liderados")],
        nota: [d.bloqueia ? `O portal exige ${oque} antes de abrir as outras telas.` : "", sigilo].filter(Boolean).join(" ") };
    case "prazo":
      return { ...comum, assunto: `${nome}: novo prazo, ${dia(prazo)}`, h1: "Novo prazo", frase: `O Depto. de Pessoal definiu um prazo só para você: ${ate}. O link abaixo abre apenas na sua conta.`, pares: [linhaPrazo, ...conteudo], nota };
    default:
      return { ...comum, assunto: `${nome}${prazo ? `: ${verbo.toLowerCase()} até ${dia(prazo)}` : ""}`, h1: "Lembrete", frase: falta, pares: [linhaPrazo, ...conteudo], nota };
  }
}

/** O e-mail pronto: assunto, HTML e texto. `portal` é o endereço do SOMA. */
export function acompanhamentoEmail(e: EnvioAcompanhamento, portal: string, agora?: number): { assunto: string; html: string; texto: string; link: string } {
  const P = COR[e.ferramenta] ?? CORTEX, x = escrever(e), pares = x.pares.filter(([, v]) => v);
  const link = `${portal}/${s(e.dados?.href) || "#/acompanhamento"}`, primeiro = s(e.para_nome).split(/\s+/)[0], ola = primeiro ? `Olá, ${primeiro}.` : "Olá.";
  const assunto = `${e.teste ? "[Teste] " : ""}${x.assunto}`;
  const caixa = `<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:separate"><tr><td bgcolor="${P.light}" style="background:${P.light};border-radius:12px;padding:16px 20px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${
    pares.map(([r, v]) => `<tr><td width="96" valign="top" style="width:96px;padding:5px 12px 5px 0;font-family:${SANS};font-size:14px;line-height:20px;color:#616C68">${esc(r)}</td><td valign="top" style="padding:5px 0;font-family:${SANS};font-weight:500;font-size:14px;line-height:20px;color:#2E3533">${esc(v)}</td></tr>`).join("")}</table></td></tr></table></td></tr>`;
  const html = moldura({
    assunto, categoria: CATEGORIA[e.ferramenta], paleta: P, agora, preheader: x.frase, rodape: esc(x.rodape),
    miolo: titulo(esc(x.h1)) + esp(14) + texto(esc(ola)) + esp(8) + texto(esc(x.frase)) + esp(22) + caixa + esp(24) + botao(link, x.acao, P) + (x.nota ? esp(22) + texto(esc(x.nota), "#616C68", 13) : ""),
  });
  const txt = [x.h1, "", ola, x.frase, "", ...pares.map(([r, v]) => `${r}: ${v}`), "", `${x.acao}: ${link}`, ...(x.nota ? ["", x.nota] : []), "", x.rodape, "SOMA, NeuroDynamics", portal, ""].join("\n");
  return { assunto, html, texto: txt, link };
}

/** Dados de exemplo, para as amostras da gestão e para os testes. */
export function exemploAcompanhamento(f: Ferramenta, t: Momento): EnvioAcompanhamento {
  const prazo = "2027-01-15T02:59:00Z", extra = {
    reporte: { semana: "2027-01-11", prazo: "2027-01-16T02:59:00Z", fecha_em: "2027-01-18T03:00:00Z", liderados: 4, href: "#/acompanhamento/reporte" },
    pcm: { titulo: "Dezembro de 2026", prazo: "2027-01-09T02:59:00Z", fecha_em: "2027-01-18T02:59:00Z", perguntas: 12, respostas: 5, minimo: 3, href: "#/acompanhamento/pcm" },
    perma: { titulo: "2026/2", prazo, fecha_em: "2027-01-24T02:59:00Z", perguntas: 23, respostas: 31, minimo: 10, href: "#/acompanhamento/perma" },
    recadastro: { titulo: "Recadastro 2027/1", prazo: "2027-02-27T02:59:00Z", href: "#/conta/recadastro" },
  }[f];
  return { ferramenta: f, tipo: t, para_nome: "Ana Figueiredo", dados: { bloqueia: true, ...extra, ...(t === "resultado" ? { href: `${extra.href}/resultados` } : {}), ...(t === "prazo" ? { prazo: "2027-01-21T02:59:00Z", href: "#/acompanhamento/link/exemplo" } : {}) } };
}
