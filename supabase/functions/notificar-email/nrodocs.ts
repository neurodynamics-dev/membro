/* E-mails do NRO Docs (2.38.0), o repositório da informação da
   NeuroDynamics em docs.neurodynamics.dev. O Docs não envia e-mail: o
   servidor dele põe o aviso na fila nrodocs_envios pelo registro da
   pessoa no SOMA (nrodocs_email_enfileirar), com o tipo e os dados que o
   aviso precisa. O SOMA resolve o endereço no cadastro; aqui só se
   escreve, na paleta Lúmen (o amarelo da marca, a família do Docs).
   Os termos do PLM ficam em inglês, como na tela do Docs: Change Order,
   Draft, In Review, In Approval, Released, check-out, lock.
   Sem dependência do Deno: o Docs copia este arquivo e o marca.ts para a
   prévia dos modelos e para a caixa de saída da demonstração. */
import { esc, moldura, esp, titulo, texto, botao, MONO, LUMEN } from "./marca.ts";
const P = LUMEN;

export const DOCS_PADRAO = "https://docs.neurodynamics.dev";
/** O nome do remetente dos avisos do Docs. */
export const REMETENTE_NRODOCS = "Docs | NeuroDynamics";

export const TIPOS_NRODOCS = [
  "co_aprovacao", "co_devolvida", "co_aprovada", "co_released",
  "checkout_desfeito", "branch_lock", "branch_unlock",
  "ciencia_pedida", "ciencia_lembrete",
  "revisao_periodica", "copia_recolher",
  "cr_triagem", "capa_prazo",
  "termo_a_vencer", "termo_revogado",
] as const;
export type TipoNroDocs = typeof TIPOS_NRODOCS[number];

export const PROCESSOS_NRODOCS = ["Change Order", "Check-out e lock", "Aviso de revisão", "Acervo", "Qualidade", "Mídia"] as const;
export type ProcessoNroDocs = typeof PROCESSOS_NRODOCS[number];

type Workflow = "editorial" | "padrao" | "critico";
type Funcao = "dona" | "revisor" | "qualidade" | "comite";
type ItemAfetado = { codigo: string; titulo?: string; de?: string; para: string; resumo?: string };

/** Os dados de cada tipo, como o servidor do Docs os põe na fila.
    Datas em AAAA-MM-DD; momentos em ISO (com fuso, ou no horário de Brasília). */
export type DadosNroDocs = {
  co_aprovacao: { ordem: string; titulo: string; workflow: Workflow; funcao: Funcao; tipo: "parecer" | "aprovacao"; dona: string; itens: ItemAfetado[] };
  co_devolvida: { ordem: string; titulo: string; por: string; em: string; motivo: string };
  co_aprovada: { ordem: string; titulo: string; workflow: Workflow; aprovacoes: { funcao: Funcao; nome: string; em?: string }[]; itens: ItemAfetado[] };
  co_released: { ordem: string; titulo: string; workflow: Workflow; por: string; em: string; itens: ItemAfetado[]; pedidos?: string[] };
  checkout_desfeito: { ordem: string; item: string; titulo?: string; letra: string; iteracao?: number; desde?: string; por: string; em: string };
  branch_lock: { ordem: string; titulo: string; por: string; em: string; nota: string; itens?: string[] };
  branch_unlock: { ordem: string; titulo: string; por: string; em: string };
  ciencia_pedida: { aviso: string; item: string; titulo: string; revisao: string; anterior?: string; ordem: string; vigente_desde: string; exige: "ciencia" | "treinamento"; origem?: string; mudancas: { secao: string; texto: string }[] };
  ciencia_lembrete: { aviso: string; item: string; titulo: string; revisao: string; vigente_desde: string; dias: number; lembrete: number };
  revisao_periodica: { item: string; titulo: string; revisao: string; vigente_desde?: string; vence: string; dias: number };
  copia_recolher: { item: string; titulo: string; revisao: string; nova: string; ordem: string; copias: { numero: number; local: string; emitida_em?: string; emitida_por?: string }[] };
  cr_triagem: { pedido: string; titulo: string; item: string; item_titulo?: string; itens_junto?: string[]; origem?: string; workflow: Workflow; aberto_por: string; aberto_em: string; problema: string };
  capa_prazo: { capa: string; titulo: string; origem?: string; estado?: "em-acao" | "verificar" | "eficaz"; prazo: string; dias: number };
  termo_a_vencer: { termos: { codigo: string; pessoa: string; valida_ate: string; pastas?: number }[]; dias_aviso?: number };
  termo_revogado: { codigo: string; pessoa: string; pedido_em: string; registrado_por?: string; pastas: { id: string; titulo: string }[] };
};

export type EnvioNroDocs = {
  id?: number; tipo: string; para_email?: string; para_nome: string;
  dados: Record<string, unknown>; criado_em?: string;
};

/** O catálogo: o processo de cada aviso, quando sai e para quem. */
export const MODELOS_NRODOCS: Record<TipoNroDocs, { processo: ProcessoNroDocs; nome: string; quando: string; para: string }> = {
  co_aprovacao: { processo: "Change Order", nome: "Assinatura pendente", quando: "Submissão da CO (parecer) e fim dos pareceres (aprovação)", para: "Quem assina na etapa: Reviewer, Owner, Qualidade ou CCB" },
  co_devolvida: { processo: "Change Order", nome: "CO devolvida para Draft", quando: "Devolução por aprovador ou pela Qualidade", para: "Owner da CO" },
  co_aprovada: { processo: "Change Order", nome: "CO pronta para o release", quando: "Última assinatura do workflow", para: "Qualidade" },
  co_released: { processo: "Change Order", nome: "Release da CO", quando: "Release pela Qualidade", para: "Owner da CO e autores dos Change Requests" },
  checkout_desfeito: { processo: "Check-out e lock", nome: "Check-out desfeito", quando: "Undo check-out forçado pela Qualidade", para: "Pessoa com o check-out" },
  branch_lock: { processo: "Check-out e lock", nome: "Lock no branch", quando: "Lock manual pela Qualidade", para: "Owner da CO e pessoas com check-in no branch" },
  branch_unlock: { processo: "Check-out e lock", nome: "Unlock do branch", quando: "Unlock manual pela Qualidade", para: "Owner da CO e pessoas com check-in no branch" },
  ciencia_pedida: { processo: "Aviso de revisão", nome: "Ciência pendente", quando: "Release de revisão nova (workflows Standard e Critical)", para: "Lista de ciência do documento" },
  ciencia_lembrete: { processo: "Aviso de revisão", nome: "Lembrete de ciência", quando: "3, 7 e 14 dias sem ciência registrada", para: "Pessoas com ciência pendente" },
  revisao_periodica: { processo: "Acervo", nome: "Revisão periódica", quando: "45 dias e 7 dias antes do vencimento; no vencimento", para: "Owner do documento" },
  copia_recolher: { processo: "Acervo", nome: "Cópias controladas a recolher", quando: "Release de revisão com cópias impressas da anterior", para: "Qualidade" },
  cr_triagem: { processo: "Qualidade", nome: "Change Request em triagem", quando: "Abertura de Change Request", para: "Qualidade" },
  capa_prazo: { processo: "Qualidade", nome: "Prazo de CAPA", quando: "7 dias antes do prazo; no prazo; prazo vencido", para: "Responsável pela CAPA" },
  termo_a_vencer: { processo: "Mídia", nome: "Autorizações a vencer", quando: "Resumo semanal: termos a 90 dias ou menos do vencimento", para: "Gestão de mídia" },
  termo_revogado: { processo: "Mídia", nome: "Autorização revogada", quando: "Registro do pedido de revogação", para: "Responsáveis pelas pastas com a pessoa" },
};

const WORKFLOW: Record<string, string> = { editorial: "Editorial", padrao: "Standard", critico: "Critical" };
const FUNCAO: Record<string, string> = { dona: "Owner", revisor: "Reviewer", qualidade: "Qualidade", comite: "CCB" };
const SIGNIFICADO: Record<string, string> = {
  revisor: "revisão técnica do conteúdo, proposta tecnicamente adequada",
  dona: "responsável pelo documento, alteração aprovada",
  qualidade: "conformidade com o procedimento de controle de mudanças, release autorizado",
  comite: "impacto avaliado e alteração aprovada pelo CCB",
};
const ESTADO_CAPA: Record<string, string> = { "em-acao": "Em ação", verificar: "Verificação de eficácia", eficaz: "Eficaz" };

const SANS = "'Instrument Sans',Helvetica,Arial,sans-serif";
const CINZA = "#616C68";
const s = (v: unknown) => (v == null ? "" : String(v)).trim();
const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const lista = <T,>(v: unknown) => (Array.isArray(v) ? v : []) as T[];
const pl = (q: number, um: string, varios: string) => (Math.abs(q) === 1 ? um : varios);
/** "Motivo." e "Motivo" terminam do mesmo jeito na frase */
const semPonto = (t: string) => t.replace(/[.\s]+$/, "");
const primeiro = (nome: string) => s(nome).split(/\s+/)[0] || "";

/** 2026-12-20 -> 20/12/2026 */
export function dataBR(v: unknown): string {
  const m = s(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s(v);
}
/** Data e hora no horário de Brasília. Sem fuso no texto, o momento já é
    de Brasília (o da demonstração); com fuso, converte-se. */
export function momentoBR(v: unknown): string {
  const t = s(v), m = t.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) return dataBR(t);
  if (!/(Z|[+-]\d{2}(:?\d{2})?)$/i.test(t)) return `${m[3]}/${m[2]}/${m[1]}, ${m[4]}h${m[5]}`;
  const ms = Date.parse(t);
  if (isNaN(ms)) return dataBR(t);
  const d = new Date(ms - 3 * 3600e3), z = (x: number) => String(x).padStart(2, "0");
  return `${z(d.getUTCDate())}/${z(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}, ${z(d.getUTCHours())}h${z(d.getUTCMinutes())}`;
}

/* as peças: a caixa de pares no claro da família, a lista com fios no médio */
const caixa = (linhas: string) => linhas ? `<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:separate"><tr><td bgcolor="${P.light}" style="background:${P.light};border-radius:12px;padding:18px 22px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${linhas}</table></td></tr></table></td></tr>` : "";
const par = (rot: string, val: string) => val ? `<tr><td style="padding:4px 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
<td width="150" valign="top" style="width:150px;font-family:${SANS};font-size:14px;line-height:20px;color:${CINZA}">${esc(rot)}</td>
<td valign="top" style="font-family:${SANS};font-weight:500;font-size:14px;line-height:20px;color:#2E3533">${val}</td></tr></table></td></tr>` : "";
const cod = (c: unknown) => s(c) ? `<span style="font-family:${MONO};letter-spacing:.5px">${esc(c)}</span>` : "";
const sub = (t: string) => t ? `<br><span style="font-weight:400;color:${CINZA};font-size:13px">${t}</span>` : "";
/** A lista: um título opcional e as linhas (HTML já escapado), entre fios. */
function listaHtml(linhas: string[], rotulo = ""): string {
  if (!linhas.length) return "";
  const cab = rotulo ? `<tr><td style="padding:0 0 8px;font-family:${SANS};font-size:13px;line-height:18px;color:${CINZA}">${esc(rotulo)}</td></tr>` : "";
  const corpo = linhas.map((l) => `<tr><td style="padding:9px 0;border-top:1px solid ${P.medium};font-family:${SANS};font-size:14px;line-height:20px;color:#2E3533">${l}</td></tr>`).join("");
  return `<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${cab}${corpo}<tr><td style="border-top:1px solid ${P.medium};font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>`;
}
const rev = (i: ItemAfetado) => (s(i.de) ? `Rev. ${s(i.de)} → ${s(i.para)}` : `nova, Rev. ${s(i.para)}`);

/** O e-mail pronto: assunto, HTML, texto, o link da ação e o processo.
    `docs` é o endereço do Docs; `agora`, o instante da data do cabeçalho. */
export function nroDocsEmail(e: EnvioNroDocs, docs: string = DOCS_PADRAO, agora?: number):
  { assunto: string; html: string; texto: string; link: string; processo: string } {
  const d = e.dados || {};
  const tipo = s(e.tipo || d.tipo);
  const base = s(docs).replace(/\/+$/, "") || DOCS_PADRAO;
  const url = (caminho: string) => `${base}${caminho}`;
  const co = s(d.ordem), titulo_ = s(d.titulo), item = s(d.item);
  const wf = WORKFLOW[s(d.workflow)] || s(d.workflow);
  const coLink = url(`/mudancas/ordens/${encodeURIComponent(co)}`);
  const itemLink = url(`/acervo/${encodeURIComponent(item)}`);
  const ola = primeiro(e.para_nome) ? `Olá, ${primeiro(e.para_nome)}.` : "Olá.";

  const itens = lista<ItemAfetado>(d.itens);
  const linhasItens = itens.map((i) => `<a href="${esc(url(`/acervo/${encodeURIComponent(s(i.codigo))}`))}" style="color:${P.dark};text-decoration:none;font-family:${MONO}">${esc(i.codigo)}</a>&nbsp; ${esc(rev(i))}${sub(esc(s(i.titulo) || s(i.resumo)))}`);
  const txtItens = itens.map((i) => `- ${s(i.codigo)}, ${rev(i)}${s(i.titulo) || s(i.resumo) ? `: ${s(i.titulo) || s(i.resumo)}` : ""}`).join("\n");
  const blocoCo = (extra = "") => caixa(par("Change Order", cod(co)) + par("Título", esc(titulo_)) + (wf ? par("Workflow", esc(wf)) : "") + extra);

  type Parte = { assunto: string; titulo: string; frase: string; miolo: string; txt: string; acao: [string, string]; nota?: string };
  const p: Parte = (() => {
    switch (tipo) {
      case "co_aprovacao": {
        const parecer = s(d.tipo) === "parecer", fn = FUNCAO[s(d.funcao)] || s(d.funcao);
        const etapa = parecer ? "In Review" : "In Approval";
        const sig = SIGNIFICADO[s(d.funcao)];
        return {
          assunto: `${parecer ? "Parecer" : "Aprovação"} pendente na ${co}: ${titulo_}`,
          titulo: `${co} aguarda ${parecer ? "o seu parecer" : "a sua aprovação"}`,
          frase: `A Change Order ${co}, de ${s(d.dona)}, está em ${etapa}${wf ? ` (workflow ${wf})` : ""}. ${parecer ? "Parecer pendente" : "Aprovação pendente"} como ${fn}.`,
          miolo: blocoCo(par("Etapa", esc(etapa)) + par("Owner", esc(s(d.dona))) + par("Sua função", esc(`${fn} (${parecer ? "parecer" : "aprovação"})`)))
            + esp(16) + listaHtml(linhasItens, `Itens afetados (${itens.length})`),
          txt: `Change Order: ${co}\nTítulo: ${titulo_}\nWorkflow: ${wf}\nEtapa: ${etapa}\nOwner: ${s(d.dona)}\nSua função: ${fn}\n\nItens afetados (${itens.length}):\n${txtItens}`,
          acao: [coLink, "Analisar a Change Order"],
          nota: `A assinatura pede a senha do SOMA e grava o significado${sig ? `: ${sig}` : ""}. Devolução para Draft com motivo, quando cabível.`,
        };
      }
      case "co_devolvida": {
        const motivo = semPonto(s(d.motivo));
        return {
          assunto: `${co} devolvida para Draft: ${titulo_}`,
          titulo: `${co} devolvida para Draft`,
          frase: `${s(d.por)} devolveu a Change Order em ${momentoBR(d.em)}.${motivo ? ` Motivo: ${motivo}.` : ""} Assinaturas anteriores canceladas; branch aberto para check-out.`,
          miolo: blocoCo(par("Devolvida por", esc(s(d.por))) + par("Em", esc(momentoBR(d.em))) + par("Motivo", esc(motivo))),
          txt: `Change Order: ${co}\nTítulo: ${titulo_}\nDevolvida por: ${s(d.por)}, ${momentoBR(d.em)}\nMotivo: ${motivo}`,
          acao: [coLink, "Abrir a Change Order"],
          nota: "Depois das correções, a nova submissão aplica lock no branch e reinicia o workflow.",
        };
      }
      case "co_aprovada": {
        const aps = lista<{ funcao?: string; nome?: string; em?: string }>(d.aprovacoes);
        const editorial = s(d.workflow) === "editorial";
        return {
          assunto: `${co} pronta para o release: ${titulo_}`,
          titulo: `${co} pronta para o release`,
          frase: `Assinaturas do workflow ${wf} completas (${aps.length}). Release pendente pela Qualidade.`,
          miolo: caixa(par("Change Order", cod(co)) + par("Título", esc(titulo_))
              + aps.map((a) => par(FUNCAO[s(a.funcao)] || s(a.funcao), esc(s(a.nome)) + sub(esc(momentoBR(a.em))))).join(""))
            + esp(16) + listaHtml(linhasItens, `Itens afetados (${itens.length})`),
          txt: `Change Order: ${co}\nTítulo: ${titulo_}\n${aps.map((a) => `${FUNCAO[s(a.funcao)] || s(a.funcao)}: ${s(a.nome)}${s(a.em) ? `, ${momentoBR(a.em)}` : ""}`).join("\n")}\n\nItens afetados (${itens.length}):\n${txtItens}`,
          acao: [coLink, "Fazer o release"],
          nota: `No release: revisões novas em Released, anteriores em Superseded${editorial ? "" : ", aviso de revisão para a lista de ciência"} e cópias controladas da revisão anterior na lista de recolhimento.`,
        };
      }
      case "co_released": {
        const pedidos = lista<string>(d.pedidos).map(s).filter(Boolean);
        const editorial = s(d.workflow) === "editorial";
        return {
          assunto: `Release da ${co}: ${titulo_}`,
          titulo: `${co} em Released`,
          frase: `${s(d.por)} fez o release em ${momentoBR(d.em)}. Revisões novas em Released; anteriores em Superseded.`,
          miolo: listaHtml(linhasItens, `Revisões em Released (${itens.length})`)
            + (pedidos.length ? esp(16) + caixa(par(pedidos.length === 1 ? "Change Request aceito" : `Change Requests aceitos (${pedidos.length})`, pedidos.map(cod).join(", "))) : ""),
          txt: `Change Order: ${co}\nTítulo: ${titulo_}\nRelease: ${s(d.por)}, ${momentoBR(d.em)}\n\nRevisões em Released (${itens.length}):\n${txtItens}${pedidos.length ? `\n\nChange Requests aceitos: ${pedidos.join(", ")}` : ""}`,
          acao: [coLink, "Abrir a Change Order"],
          nota: editorial ? "Workflow Editorial: release sem aviso de revisão." : "Aviso de revisão enviado à lista de ciência de cada documento.",
        };
      }
      case "checkout_desfeito": {
        const letra = s(d.letra), it = n(d.iteracao);
        return {
          assunto: `Check-out desfeito: ${item}, ${co}`,
          titulo: `Check-out desfeito na ${item}`,
          frase: `${s(d.por)} (Qualidade) desfez o seu check-out da ${item}, Rev. ${letra} proposta, na ${co} (undo check-out forçado). Alterações sem check-in fora da cópia de trabalho.`,
          miolo: caixa(par("Item", cod(item)) + par("Título", esc(titulo_)) + par("Change Order", cod(co))
            + par("Cópia de trabalho", esc(it ? `iteração ${letra}.${it}` : `Rev. ${letra} proposta, sem iterações`))
            + par("Check-out desde", esc(momentoBR(d.desde))) + par("Desfeito em", esc(`${momentoBR(d.em)}, por ${s(d.por)}`))),
          txt: `Item: ${item}\nTítulo: ${titulo_}\nChange Order: ${co}\nCópia de trabalho: ${it ? `iteração ${letra}.${it}` : `Rev. ${letra} proposta, sem iterações`}\nDesfeito em: ${momentoBR(d.em)}, por ${s(d.por)}`,
          acao: [coLink, "Abrir a Change Order"],
          nota: "Edição retomada somente com novo check-out, com o branch sem lock.",
        };
      }
      case "branch_lock": {
        const nota = semPonto(s(d.nota)), cods = lista<string>(d.itens).map(s).filter(Boolean);
        return {
          assunto: `Lock no branch da ${co}: ${titulo_}`,
          titulo: `Branch da ${co} em lock`,
          frase: `${s(d.por)} (Qualidade) aplicou lock no branch em ${momentoBR(d.em)}. Check-out bloqueado nos itens afetados até o unlock.`,
          miolo: blocoCo(par("Lock por", esc(s(d.por))) + par("Motivo", esc(nota)) + (cods.length ? par(`Itens afetados (${cods.length})`, cods.map(cod).join(", ")) : "")),
          txt: `Change Order: ${co}\nTítulo: ${titulo_}\nLock por: ${s(d.por)}, ${momentoBR(d.em)}\nMotivo: ${nota}${cods.length ? `\nItens afetados: ${cods.join(", ")}` : ""}`,
          acao: [coLink, "Abrir a Change Order"],
          nota: "Lock manual: somente a Qualidade faz o unlock. Check-ins feitos antes do lock continuam no branch.",
        };
      }
      case "branch_unlock": return {
        assunto: `Unlock do branch da ${co}: ${titulo_}`,
        titulo: `Branch da ${co} sem lock`,
        frase: `${s(d.por)} (Qualidade) removeu o lock do branch em ${momentoBR(d.em)}. Check-out liberado nos itens afetados.`,
        miolo: blocoCo(par("Unlock por", esc(s(d.por)))),
        txt: `Change Order: ${co}\nTítulo: ${titulo_}\nUnlock por: ${s(d.por)}, ${momentoBR(d.em)}`,
        acao: [coLink, "Abrir a Change Order"],
      };
      case "ciencia_pedida": {
        const treino = s(d.exige) === "treinamento", r = s(d.revisao), ant = s(d.anterior);
        const muds = lista<{ secao?: string; texto?: string }>(d.mudancas);
        return {
          assunto: `${treino ? "Treinamento" : "Ciência"} pendente: ${item} Rev. ${r}, ${titulo_}`,
          titulo: `Revisão nova: ${item} Rev. ${r}`,
          frase: `A Rev. ${r} da ${item}, ${titulo_}, está em vigor desde ${dataBR(d.vigente_desde)}, pela ${co}${ant ? `, e substitui a Rev. ${ant}` : ""}. ${treino ? "Treinamento obrigatório: atribuição em SOMA › Treinamentos." : "Ciência pendente."}`,
          miolo: caixa(par("Documento", cod(item)) + par("Título", esc(titulo_)) + par("Revisão", esc(`Rev. ${r}${ant ? ` (substitui a Rev. ${ant})` : ""}`))
              + par("Change Order", cod(co)) + par("Origem", cod(d.origem)) + par("Em vigor desde", esc(dataBR(d.vigente_desde))))
            + esp(16) + listaHtml(muds.map((m) => `<b style="font-weight:500">${esc(s(m.secao))}</b>${sub(esc(s(m.texto)))}`), `Mudanças (${muds.length})`),
          txt: `Documento: ${item}\nTítulo: ${titulo_}\nRevisão: Rev. ${r}${ant ? ` (substitui a Rev. ${ant})` : ""}\nChange Order: ${co}\nEm vigor desde: ${dataBR(d.vigente_desde)}\n\nMudanças:\n${muds.map((m) => `- ${s(m.secao)}: ${s(m.texto)}`).join("\n")}`,
          acao: [url(`/avisos?id=${encodeURIComponent(s(d.aviso))}`), treino ? "Abrir o aviso de revisão" : "Registrar a ciência"],
          nota: `A ciência registra a leitura da revisão nova.${ant ? ` A Rev. ${ant} fica em Superseded, fora de uso.` : ""}`,
        };
      }
      case "ciencia_lembrete": {
        const r = s(d.revisao), dias = n(d.dias), vez = n(d.lembrete) || 1;
        return {
          assunto: `Lembrete: ciência pendente de ${item} Rev. ${r}`,
          titulo: `Ciência pendente há ${dias} ${pl(dias, "dia", "dias")}`,
          frase: `A Rev. ${r} da ${item}, ${titulo_}, está em vigor desde ${dataBR(d.vigente_desde)}, sem registro da sua ciência.${vez >= 3 ? " Pendência visível no painel da Qualidade." : ""}`,
          miolo: caixa(par("Documento", cod(item)) + par("Título", esc(titulo_)) + par("Revisão", esc(`Rev. ${r}`))
            + par("Em vigor desde", esc(dataBR(d.vigente_desde))) + par("Lembrete", esc(`${vez}º`))),
          txt: `Documento: ${item}\nTítulo: ${titulo_}\nRevisão: Rev. ${r}\nEm vigor desde: ${dataBR(d.vigente_desde)}\nLembrete: ${vez}º`,
          acao: [url(`/avisos?id=${encodeURIComponent(s(d.aviso))}`), "Registrar a ciência"],
        };
      }
      case "revisao_periodica": {
        const dias = n(d.dias), vence = dataBR(d.vence);
        const quando = dias < 0 ? `vencida em ${vence}, há ${-dias} ${pl(dias, "dia", "dias")}` : dias === 0 ? "com vencimento hoje" : `até ${vence} (${dias} ${pl(dias, "dia", "dias")})`;
        return {
          assunto: dias < 0 ? `Revisão periódica vencida: ${item}, ${titulo_}` : dias === 0 ? `Revisão periódica vence hoje: ${item}, ${titulo_}` : `Revisão periódica em ${dias} ${pl(dias, "dia", "dias")}: ${item}, ${titulo_}`,
          titulo: dias < 0 ? "Revisão periódica vencida" : "Revisão periódica a vencer",
          frase: `${item}, ${titulo_}: revisão periódica ${quando}. Confirmação do conteúdo pelo Owner ou Change Request.${dias < 0 ? " A revisão Released mantém a validade." : ""}`,
          miolo: caixa(par("Documento", cod(item)) + par("Título", esc(titulo_)) + par("Revisão", esc(s(d.revisao) ? `Rev. ${s(d.revisao)}` : ""))
            + par("Em vigor desde", esc(dataBR(d.vigente_desde))) + par("Vencimento", esc(vence))),
          txt: `Documento: ${item}\nTítulo: ${titulo_}\nRevisão: Rev. ${s(d.revisao)}\nVencimento: ${vence}`,
          acao: [itemLink, "Abrir o documento"],
          nota: "Revisão periódica: confirmação do conteúdo pelo Owner a cada 24 meses, ou Change Request.",
        };
      }
      case "copia_recolher": {
        const cs = lista<{ numero?: number; local?: string; emitida_em?: string; emitida_por?: string }>(d.copias), q = cs.length;
        const r = s(d.revisao), nova = s(d.nova);
        return {
          assunto: q === 1 ? `Cópia controlada a recolher: ${item} Rev. ${r}` : `Cópias controladas a recolher (${q}): ${item} Rev. ${r}`,
          titulo: q === 1 ? "Cópia controlada a recolher" : `Cópias controladas a recolher (${q})`,
          frase: `Release da Rev. ${nova} da ${item}, ${titulo_}, pela ${co}: Rev. ${r} em Superseded. Recolha ${q === 1 ? "a cópia impressa" : "as cópias impressas"} da Rev. ${r} e registre o recolhimento no Docs.`,
          miolo: caixa(par("Documento", cod(item)) + par("Título", esc(titulo_)) + par("Em Superseded", esc(`Rev. ${r}`)) + par("Em vigor", esc(`Rev. ${nova}`)) + par("Change Order", cod(co)))
            + esp(16) + listaHtml(cs.map((c) => `<span style="font-family:${MONO}">Nº ${esc(s(c.numero))}</span>&nbsp; ${esc(s(c.local))}${sub(esc([s(c.emitida_em) ? `emitida em ${dataBR(c.emitida_em)}` : "", s(c.emitida_por) ? `por ${s(c.emitida_por)}` : ""].filter(Boolean).join(" ")))}`), `Cópias da Rev. ${r} (${q})`),
          txt: `Documento: ${item}\nTítulo: ${titulo_}\nEm Superseded: Rev. ${r}\nEm vigor: Rev. ${nova}\nChange Order: ${co}\n\nCópias (${q}):\n${cs.map((c) => `- Nº ${s(c.numero)}, ${s(c.local)}`).join("\n")}`,
          acao: [url("/qualidade?aba=copias"), "Registrar o recolhimento"],
          nota: "Cópia controlada: cópia física numerada, num local definido. Recolhimento obrigatório no release da revisão seguinte.",
        };
      }
      case "cr_triagem": {
        const cr = s(d.pedido), junto = lista<string>(d.itens_junto).map(s).filter(Boolean), problema = s(d.problema);
        return {
          assunto: `${cr} aguarda triagem: ${titulo_}`,
          titulo: `Change Request ${cr} em triagem`,
          frase: `${s(d.aberto_por)} abriu o ${cr} sobre ${item}${s(d.item_titulo) ? ` (${s(d.item_titulo)})` : ""}. Workflow sugerido pela análise de impacto: ${wf}.`,
          miolo: caixa(par("Change Request", cod(cr)) + par("Título", esc(titulo_)) + par("Item", cod(item) + sub(esc(s(d.item_titulo))))
              + (junto.length ? par(`Itens junto (${junto.length})`, junto.map(cod).join(", ")) : "") + par("Origem", esc(s(d.origem)))
              + par("Workflow sugerido", esc(wf)) + par("Aberto por", esc(s(d.aberto_por)) + sub(esc(momentoBR(d.aberto_em)))))
            + (problema ? esp(16) + caixa(par("Problema", esc(problema))) : ""),
          txt: `Change Request: ${cr}\nTítulo: ${titulo_}\nItem: ${item}\nOrigem: ${s(d.origem)}\nWorkflow sugerido: ${wf}\nAberto por: ${s(d.aberto_por)}, ${momentoBR(d.aberto_em)}\n\nProblema: ${problema}`,
          acao: [url(`/mudancas/pedidos?sel=${encodeURIComponent(cr)}`), "Fazer a triagem"],
          nota: "Triagem: Change Order nova, junção a Change Request existente ou recusa com motivo.",
        };
      }
      case "capa_prazo": {
        const capa = s(d.capa), dias = n(d.dias), prazo = dataBR(d.prazo);
        const quando = dias < 0 ? `prazo vencido em ${prazo}, há ${-dias} ${pl(dias, "dia", "dias")}` : dias === 0 ? "prazo hoje" : `prazo em ${prazo} (${dias} ${pl(dias, "dia", "dias")})`;
        return {
          assunto: dias < 0 ? `${capa} com prazo vencido: ${titulo_}` : dias === 0 ? `Prazo da ${capa} vence hoje: ${titulo_}` : `Prazo da ${capa} em ${dias} ${pl(dias, "dia", "dias")}: ${titulo_}`,
          titulo: dias < 0 ? `${capa} com prazo vencido` : `Prazo da ${capa}`,
          frase: `Ação corretiva sob a sua responsabilidade${s(d.origem) ? `, com origem na ${s(d.origem)}` : ""}: ${quando}.${dias < 0 ? " Ações com prazo vencido aparecem no painel da Qualidade." : ""}`,
          miolo: caixa(par("CAPA", cod(capa)) + par("Título", esc(titulo_)) + par("Origem", cod(d.origem))
            + par("Estado", esc(ESTADO_CAPA[s(d.estado)] || s(d.estado))) + par("Prazo", esc(prazo))),
          txt: `CAPA: ${capa}\nTítulo: ${titulo_}\nOrigem: ${s(d.origem)}\nPrazo: ${prazo}`,
          acao: [url("/qualidade?aba=capa"), "Abrir a CAPA"],
        };
      }
      case "termo_a_vencer": {
        const ts = lista<{ codigo?: string; pessoa?: string; valida_ate?: string; pastas?: number }>(d.termos), q = ts.length;
        const aviso = n(d.dias_aviso) || 90;
        const um = ts[0];
        return {
          assunto: q === 1 && um ? `Autorização de uso de imagem a vencer: ${s(um.pessoa)}` : `Autorizações de uso de imagem a vencer (${q})`,
          titulo: q === 1 ? "Autorização a vencer" : `Autorizações a vencer (${q})`,
          frase: `${q === 1 ? "Autorização" : "Autorizações"} de uso de imagem com vencimento em ${aviso} dias ou menos. Após o vencimento, uso bloqueado até a assinatura de termo novo.`,
          miolo: listaHtml(ts.map((t) => `<span style="font-family:${MONO};color:${CINZA}">${esc(s(t.codigo))}</span>&nbsp; ${esc(s(t.pessoa))}${sub(esc(`válida até ${dataBR(t.valida_ate)}${t.pastas ? `, ${t.pastas} ${pl(n(t.pastas), "pasta", "pastas")}` : ""}`))}`), `Termos (${q})`),
          txt: `Termos (${q}):\n${ts.map((t) => `- ${s(t.codigo)}, ${s(t.pessoa)}: válida até ${dataBR(t.valida_ate)}`).join("\n")}`,
          acao: [url("/midia/autorizacoes"), q === 1 ? "Emitir o termo novo" : "Emitir os termos novos"],
          nota: `Termo novo a partir de ${aviso} dias do vencimento: um por pessoa, válido por 5 anos, em qualquer pasta.`,
        };
      }
      case "termo_revogado": {
        const pessoa = s(d.pessoa), pastas = lista<{ id?: string; titulo?: string }>(d.pastas);
        return {
          assunto: `Autorização de uso de imagem revogada: ${pessoa}`,
          titulo: `Autorização revogada: ${pessoa}`,
          frase: `Pedido de revogação de ${pessoa}, de ${dataBR(d.pedido_em)}, registrado no termo ${s(d.codigo)}. Uso da imagem bloqueado a partir do registro; usos anteriores preservados.`,
          miolo: caixa(par("Termo", cod(d.codigo)) + par("Pessoa", esc(pessoa)) + par("Pedido em", esc(dataBR(d.pedido_em))) + par("Registrado por", esc(s(d.registrado_por))))
            + esp(16) + listaHtml(pastas.map((x) => `<a href="${esc(url(`/midia/${encodeURIComponent(s(x.id))}`))}" style="color:${P.dark};text-decoration:none;font-family:${MONO}">${esc(s(x.id))}</a>&nbsp; ${esc(s(x.titulo))}`), `Pastas com a pessoa (${pastas.length})`),
          txt: `Termo: ${s(d.codigo)}\nPessoa: ${pessoa}\nPedido em: ${dataBR(d.pedido_em)}\n\nPastas com a pessoa (${pastas.length}):\n${pastas.map((x) => `- ${s(x.id)}, ${s(x.titulo)}`).join("\n")}`,
          acao: [url(`/midia/autorizacoes?q=${encodeURIComponent(pessoa)}`), "Abrir o cadastro"],
          nota: "Lei nº 13.709/2018, art. 8º, § 5º. Termo novo somente a pedido da pessoa.",
        };
      }
      default: return {
        assunto: "Aviso do Docs", titulo: "Aviso do Docs",
        frase: "Atualização no Docs com ação ou leitura pendente.", miolo: "", txt: "", acao: [url("/"), "Abrir o Docs"],
      };
    }
  })();

  const processo = (MODELOS_NRODOCS as Record<string, { processo: string } | undefined>)[tipo]?.processo ?? "Docs";
  const html = moldura({
    assunto: p.assunto, categoria: "Docs", preheader: p.frase, paleta: P, ...(agora !== undefined ? { agora } : {}),
    miolo: titulo(esc(p.titulo)) + esp(14) + texto(esc(ola)) + esp(8) + texto(esc(p.frase))
      + (p.miolo ? esp(20) + p.miolo : "") + esp(24) + botao(p.acao[0], p.acao[1], P)
      + (p.nota ? esp(16) + texto(esc(p.nota), CINZA, 13) : ""),
    rodape: `Aviso automático do Docs, o repositório da informação da NeuroDynamics (${esc(base.replace(/^https?:\/\//, ""))}), enviado pelo SOMA. Se você não esperava este e-mail, procure a Qualidade.`,
  });
  const txt = `${p.titulo}\n\n${ola}\n\n${p.frase}\n${p.txt ? `\n${p.txt}\n` : ""}${p.nota ? `\n${p.nota}\n` : ""}\n${p.acao[1]}: ${p.acao[0]}\n`;
  return { assunto: p.assunto, html, texto: txt, link: p.acao[0], processo };
}

/** Um exemplo de cada modelo, na história da demonstração do Docs
    (dados fictícios): a prévia dos modelos e os testes usam os mesmos. */
export const EXEMPLOS_NRODOCS: { [T in TipoNroDocs]: { para_nome: string; dados: DadosNroDocs[T] } } = {
  co_aprovacao: { para_nome: "Elisa Rocha", dados: {
    ordem: "CO-0042", titulo: "Confirmação da intenção em duas janelas antes do disparo", workflow: "critico", funcao: "comite", tipo: "aprovacao", dona: "Carla Mendes",
    itens: [
      { codigo: "NRO-PRO-004-2", titulo: "USRS do Nebula", de: "C", para: "D" },
      { codigo: "NRO-PRO-006-2", titulo: "Matriz de riscos do Nebula", de: "B", para: "C" },
      { codigo: "NRO-PRO-005-2", titulo: "Plano de validação do Nebula", de: "A", para: "B" },
    ] } },
  co_devolvida: { para_nome: "Carla Mendes", dados: {
    ordem: "CO-0042", titulo: "Confirmação da intenção em duas janelas antes do disparo", por: "Ana Ribeiro", em: "2026-12-04T15:20",
    motivo: "Caso de teste CT-022 sem o critério de aceitação da segunda janela." } },
  co_aprovada: { para_nome: "Ana Ribeiro", dados: {
    ordem: "CO-0042", titulo: "Confirmação da intenção em duas janelas antes do disparo", workflow: "critico",
    aprovacoes: [
      { funcao: "revisor", nome: "Diego Santos", em: "2026-12-01T16:40" },
      { funcao: "dona", nome: "Carla Mendes", em: "2026-12-02T10:05" },
      { funcao: "qualidade", nome: "Ana Ribeiro", em: "2026-12-04T09:00" },
      { funcao: "comite", nome: "Elisa Rocha", em: "2026-12-04T09:10" },
    ],
    itens: [
      { codigo: "NRO-PRO-004-2", titulo: "USRS do Nebula", de: "C", para: "D" },
      { codigo: "NRO-PRO-006-2", titulo: "Matriz de riscos do Nebula", de: "B", para: "C" },
      { codigo: "NRO-PRO-005-2", titulo: "Plano de validação do Nebula", de: "A", para: "B" },
    ] } },
  co_released: { para_nome: "Bruno Carvalho", dados: {
    ordem: "CO-0042", titulo: "Confirmação da intenção em duas janelas antes do disparo", workflow: "critico", por: "Ana Ribeiro", em: "2026-12-04T11:30",
    itens: [
      { codigo: "NRO-PRO-004-2", titulo: "USRS do Nebula", de: "C", para: "D" },
      { codigo: "NRO-PRO-006-2", titulo: "Matriz de riscos do Nebula", de: "B", para: "C" },
      { codigo: "NRO-PRO-005-2", titulo: "Plano de validação do Nebula", de: "A", para: "B" },
    ], pedidos: ["CR-0117"] } },
  checkout_desfeito: { para_nome: "Bruno Carvalho", dados: {
    ordem: "CO-0042", item: "NRO-PRO-004-2", titulo: "USRS do Nebula", letra: "D", iteracao: 3,
    desde: "2026-11-27T14:00", por: "Ana Ribeiro", em: "2026-11-28T10:15" } },
  branch_lock: { para_nome: "Carla Mendes", dados: {
    ordem: "CO-0045", titulo: "Escala de severidade da matriz de riscos", por: "Ana Ribeiro", em: "2026-12-01T14:00",
    nota: "Release da CO-0042 pendente: mesmo item afetado (NRO-PRO-006-2)", itens: ["NRO-PRO-006-2"] } },
  branch_unlock: { para_nome: "Carla Mendes", dados: {
    ordem: "CO-0045", titulo: "Escala de severidade da matriz de riscos", por: "Ana Ribeiro", em: "2026-12-04T11:35" } },
  ciencia_pedida: { para_nome: "Felipe Araújo", dados: {
    aviso: "AV-0040", item: "NRO-PRO-015", titulo: "Procedimento de uso da bancada de estimulação", revisao: "F", anterior: "E",
    ordem: "CO-0040", vigente_desde: "2026-12-03", exige: "ciencia", origem: "NCR-0012",
    mudancas: [
      { secao: "5.2", texto: "Verificação da calibração do amplificador antes de cada sessão." },
      { secao: "7.1", texto: "Disparo inesperado: interrupção da sessão e abertura de NCR." },
      { secao: "Anexo B", texto: "Contato da Qualidade atualizado." },
    ] } },
  ciencia_lembrete: { para_nome: "Isabela Nunes", dados: {
    aviso: "AV-0040", item: "NRO-PRO-015", titulo: "Procedimento de uso da bancada de estimulação", revisao: "F",
    vigente_desde: "2026-12-03", dias: 7, lembrete: 2 } },
  revisao_periodica: { para_nome: "Diego Santos", dados: {
    item: "NRO-PRO-016", titulo: "Procedimento de calibração do amplificador", revisao: "C", vigente_desde: "2025-12-20", vence: "2026-12-20", dias: 16 } },
  copia_recolher: { para_nome: "Ana Ribeiro", dados: {
    item: "NRO-PRO-015", titulo: "Procedimento de uso da bancada de estimulação", revisao: "E", nova: "F", ordem: "CO-0040",
    copias: [
      { numero: 1, local: "Bancada 1 do LABBIO", emitida_em: "2026-08-12", emitida_por: "Ana Ribeiro" },
      { numero: 2, local: "Bancada 2 do LABBIO", emitida_em: "2026-08-12", emitida_por: "Ana Ribeiro" },
    ] } },
  cr_triagem: { para_nome: "Ana Ribeiro", dados: {
    pedido: "CR-0121", titulo: "Incluir a calibração do amplificador no checklist", item: "NRO-PRO-021-2",
    item_titulo: "Checklist de preparação da sessão de bancada", itens_junto: ["NRO-PRO-016"], origem: "Mudança de outro documento", workflow: "padrao",
    aberto_por: "Gabriela Lima", aberto_em: "2026-12-03T18:30",
    problema: "A Rev. F do uso da bancada pede calibração antes de cada sessão, mas o checklist ainda não tem esse passo." } },
  capa_prazo: { para_nome: "Carla Mendes", dados: {
    capa: "CAPA-0005", titulo: "Confirmação em duas janelas antes do disparo", origem: "NCR-0012", estado: "em-acao", prazo: "2026-12-18", dias: 7 } },
  termo_a_vencer: { para_nome: "Larissa Costa", dados: {
    termos: [{ codigo: "NRO-MKT-006-2", pessoa: "Bruno Carvalho", valida_ate: "2027-02-14", pastas: 1 }], dias_aviso: 90 } },
  termo_revogado: { para_nome: "Larissa Costa", dados: {
    codigo: "NRO-MKT-006-13", pessoa: "Lucas Fernandes", pedido_em: "2026-11-10", registrado_por: "Larissa Costa",
    pastas: [{ id: "PAS-2026-0011", titulo: "Feira de inovação, estande NeuroDynamics" }] } },
};
