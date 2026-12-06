/* E-mails do patrimônio (2.33.0). O banco põe na fila patrimonio_envios o
   tipo do aviso e os dados que ele precisa: a movimentação inteira
   (patrimonio_movimentacao_dados: número, conjunto, trajeto, pessoas e
   aprovações) ou o item (patrimonio_item_email). Aqui só se escreve.
   Sem dependência do Deno, para gerar amostras e testar no Node também. */
import { esc, moldura, esp, titulo, texto, botao, MONO } from "./marca.ts";

export type EnvioPatrimonio = {
  id?: number; para_email?: string; para_nome: string; assunto: string;
  dados: Record<string, unknown>;
};
type Item = { codigo?: string | null; descricao?: string; local?: string | null; acessorio?: boolean; danos?: string | null };

const SANS = "'Instrument Sans',Helvetica,Arial,sans-serif";
const TIPO_BEM: Record<string, string> = { equipe: "Bem da equipe", pessoal: "Bem pessoal", comodato: "Comodato (sob guarda)" };

const s = (v: unknown) => (v == null ? "" : String(v)).trim();
/** 2026-12-20 -> 20/12/2026 */
export function dataBR(v: unknown): string {
  const m = s(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s(v);
}
/** carimbo de data e hora, no horário de Brasília */
export function momentoBR(v: unknown): string {
  const t = Date.parse(s(v));
  if (!s(v) || isNaN(t)) return "";
  const d = new Date(t - 3 * 3600e3), z = (n: number) => String(n).padStart(2, "0");
  return `${z(d.getUTCDate())}/${z(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}, ${z(d.getUTCHours())}h${z(d.getUTCMinutes())}`;
}
const primeiro = (nome: string) => s(nome).split(/\s+/)[0] || "";

/* as peças: a caixa verde de pares, a lista de itens */
const caixa = (linhas: string) => linhas ? `<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:separate"><tr><td bgcolor="#E3EFEC" style="background:#E3EFEC;border-radius:12px;padding:18px 22px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${linhas}</table></td></tr></table></td></tr>` : "";
const par = (rot: string, val: string) => val ? `<tr><td style="padding:4px 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
<td width="150" valign="top" style="width:150px;font-family:${SANS};font-size:14px;line-height:20px;color:#616C68">${esc(rot)}</td>
<td valign="top" style="font-family:${SANS};font-weight:500;font-size:14px;line-height:20px;color:#2E3533">${val}</td></tr></table></td></tr>` : "";
const cod = (c: unknown) => s(c) ? `<span style="font-family:${MONO};letter-spacing:.5px">${esc(c)}</span>` : "";
function listaItens(itens: Item[], consulta: string, comLocal = false): string {
  if (!itens.length) return "";
  const linhas = itens.map((i) => `<tr><td style="padding:9px 0;border-top:1px solid #D5DEDB;font-family:${SANS};font-size:14px;line-height:20px;color:#2E3533">
${i.codigo ? `<a href="${esc(`${consulta}/${i.codigo}`)}" style="color:#00594F;text-decoration:none;font-family:${MONO}">${esc(i.codigo)}</a>&nbsp; ` : `<span style="color:#616C68">sem etiqueta</span>&nbsp; `}${i.acessorio ? `<span style="color:#616C68">acessório:</span> ` : ""}${esc(i.descricao || "Item")}${comLocal && i.local ? `<br><span style="color:#616C68;font-size:13px">${esc(i.local)}</span>` : ""}${i.danos ? `<br><span style="color:#9b4d00;font-size:13px">Danos registrados: ${esc(i.danos === "sim" ? "sim" : i.danos)}</span>` : ""}</td></tr>`).join("");
  return `<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${linhas}<tr><td style="border-top:1px solid #D5DEDB;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>`;
}
const textoItens = (itens: Item[], comLocal = false) =>
  itens.map((i) => `- ${i.codigo || "sem etiqueta"} ${i.acessorio ? "(acessório) " : ""}${i.descricao || "Item"}${comLocal && i.local ? `, ${i.local}` : ""}${i.danos ? ` [danos: ${i.danos}]` : ""}`).join("\n");

/** O e-mail pronto: assunto, HTML e texto. `portal` é o endereço do SOMA. */
export function patrimonioEmail(e: EnvioPatrimonio, portal: string, consulta = "https://patrimonio.neurodynamics.dev"):
  { assunto: string; html: string; texto: string; link: string } {
  const d = e.dados || {};
  const tipo = s(d.tipo);
  const itens = (Array.isArray(d.itens) ? d.itens : []) as Item[];
  const nItens = itens.length;
  const item = `${s(d.codigo) ? `${s(d.codigo)} ` : ""}${s(d.descricao) || "item"}`;
  const conjunto = nItens > 1 ? `${item} e ${nItens - 1 === 1 ? "1 acessório" : `${nItens - 1} acessórios`}` : item;
  const num = s(d.numero) ? `nº ${s(d.numero)}` : "";
  const movLink = `${portal}/#/patrimonio/movimentacoes${s(d.mov_id) ? `?mov=${encodeURIComponent(s(d.mov_id))}` : ""}`;
  const itemLink = `${portal}/#/patrimonio${s(d.codigo) ? `/${encodeURIComponent(s(d.codigo))}` : s(d.id) ? `/${encodeURIComponent(s(d.id))}` : ""}`;
  const ola = primeiro(e.para_nome) ? `Olá, ${primeiro(e.para_nome)}.` : "Olá.";

  /* o bloco da movimentação, igual em todos os avisos dela */
  const aprov = (em: unknown, por: unknown, falta: string) => s(em) ? `${esc(s(por) || "registrada")}, ${esc(momentoBR(em))}` : `<span style="color:#9b4d00">${esc(falta)}</span>`;
  const blocoMov = (prazoRot = "Prazo de retorno") => caixa(
    par("Movimentação", esc(num || "—"))
    + par("Origem", esc(s(d.origem) || "não informada"))
    + par("Destino", esc(s(d.destino)))
    + par(prazoRot, esc(dataBR(d.prazo)))
    + par("Responsável pela movimentação", esc(s(d.responsavel_mov)) + (s(d.responsavel_mov_contato) ? `<br><span style="font-weight:400;color:#616C68">${esc(s(d.responsavel_mov_contato))}</span>` : ""))
    + par("Responsável pelo item", esc(s(d.responsavel_item) || "sem responsável definido"))
    + par("Pedido por", esc(s(d.solicitante)) + (s(d.criada_em) ? `<span style="font-weight:400;color:#616C68">, ${esc(momentoBR(d.criada_em))}</span>` : ""))
    + par("Motivo", esc(s(d.motivo))));
  const blocoAprov = caixa(
    par("Aprovação do responsável", aprov(d.aprovada_responsavel_em, d.aprovada_responsavel_por, "aguardando"))
    + par("Aprovação da coordenação", aprov(d.aprovada_coordenacao_em, d.aprovada_coordenacao_por, "aguardando")));
  const txtMov = [
    `Movimentação ${num}`, `Origem: ${s(d.origem) || "não informada"}`, `Destino: ${s(d.destino)}`, `Prazo de retorno: ${dataBR(d.prazo)}`,
    `Responsável pela movimentação: ${s(d.responsavel_mov)}${s(d.responsavel_mov_contato) ? ` (${s(d.responsavel_mov_contato)})` : ""}`,
    `Responsável pelo item: ${s(d.responsavel_item) || "sem responsável definido"}`, `Pedido por: ${s(d.solicitante)}`,
    s(d.motivo) ? `Motivo: ${s(d.motivo)}` : "",
  ].filter(Boolean).join("\n");
  const blocoItem = caixa(
    par("Etiqueta", cod(d.codigo) || "ainda sem etiqueta")
    + par("Item", esc(s(d.descricao)))
    + par("Tipo", esc(TIPO_BEM[s(d.tipo_bem)] || s(d.tipo_bem)))
    + par("Proprietário", esc(s(d.organizacao)))
    + par("Local", esc(s(d.local)))
    + par("Responsável", esc(s(d.responsavel_item)))
    + par("Cadastrado por", esc(s(d.cadastrado_por))));
  const txtItem = [`Etiqueta: ${s(d.codigo) || "ainda sem etiqueta"}`, `Item: ${s(d.descricao)}`, `Tipo: ${TIPO_BEM[s(d.tipo_bem)] || s(d.tipo_bem)}`,
    s(d.local) ? `Local: ${s(d.local)}` : "", s(d.responsavel_item) ? `Responsável: ${s(d.responsavel_item)}` : "",
    s(d.cadastrado_por) ? `Cadastrado por: ${s(d.cadastrado_por)}` : ""].filter(Boolean).join("\n");

  type Parte = { assunto: string; titulo: string; frase: string; miolo: string; txt: string; acao: [string, string]; nota?: string };
  const papel = s(d.etapa) === "coordenacao" ? "pela coordenação (NRO_COORD_OFFICE)" : "como responsável pelo item";
  const p: Parte = (() => {
    switch (tipo) {
      case "movimentacao": return {
        assunto: `Movimentação ${num} aguarda sua aprovação: ${s(d.descricao)}`,
        titulo: `Pedido de movimentação ${num}`,
        frase: `${s(d.solicitante)} pediu para levar ${conjunto} para ${s(d.destino)}, com retorno até ${dataBR(d.prazo)}. A sua aprovação é necessária ${papel}.`,
        miolo: blocoMov() + esp(16) + listaItens(itens, consulta) + esp(16) + blocoAprov, txt: `${txtMov}\n\nItens:\n${textoItens(itens)}`,
        acao: [movLink, "Analisar o pedido"],
        nota: "A movimentação só vale com as duas aprovações: a do responsável pelo item (quando não é quem pediu) e a da coordenação.",
      };
      case "mov_aprovada": return {
        assunto: `Movimentação ${num} aprovada: ${s(d.descricao)}`,
        titulo: `Movimentação ${num} aprovada`,
        frase: `A movimentação de ${conjunto} para ${s(d.destino)} foi aprovada. O retorno deve ser registrado no SOMA até ${dataBR(d.prazo)}.`,
        miolo: blocoMov() + esp(16) + listaItens(itens, consulta) + esp(16) + blocoAprov, txt: `${txtMov}\n\nItens:\n${textoItens(itens)}`,
        acao: [`${movLink}${s(d.mov_id) ? "&manifesto=1" : ""}`, "Baixar o manifesto"],
        nota: "Imprima o manifesto e leve-o com os itens: ele traz o conjunto, as aprovações e os campos de assinatura da saída e do retorno.",
      };
      case "mov_recusada": return {
        assunto: `Movimentação ${num} recusada: ${s(d.descricao)}`,
        titulo: `Movimentação ${num} recusada`,
        frase: `O pedido para levar ${conjunto} para ${s(d.destino)} foi recusado.${s(d.decisao_motivo) ? ` Motivo: ${s(d.decisao_motivo)}.` : ""} Os itens continuam em ${s(d.origem) || "seu local"}.`,
        miolo: blocoMov(), txt: txtMov, acao: [movLink, "Ver no SOMA"],
      };
      case "prorrogacao": return {
        assunto: `Prorrogação da movimentação ${num} aguarda sua aprovação`,
        titulo: `Pedido de prorrogação, movimentação ${num}`,
        frase: `Foi pedida a prorrogação do retorno de ${conjunto}, hoje em ${s(d.destino)}: de ${dataBR(d.prazo)} para ${dataBR(d.prazo_novo)}. A sua aprovação é necessária ${papel}.`,
        miolo: caixa(par("Prazo atual", esc(dataBR(d.prazo))) + par("Novo prazo pedido", esc(dataBR(d.prazo_novo)))) + esp(16) + blocoMov(),
        txt: `Prazo atual: ${dataBR(d.prazo)}\nNovo prazo pedido: ${dataBR(d.prazo_novo)}\n\n${txtMov}`,
        acao: [movLink, "Analisar a prorrogação"],
        nota: "A prorrogação passa pelas mesmas aprovações da movimentação e pode estender o prazo em até seis meses.",
      };
      case "prorr_aprovada": return {
        assunto: `Prorrogação aprovada: movimentação ${num}`,
        titulo: `Prorrogação aprovada, movimentação ${num}`,
        frase: `O retorno de ${conjunto} agora vence em ${dataBR(d.prazo)}.`,
        miolo: blocoMov("Novo prazo de retorno"), txt: txtMov, acao: [`${movLink}${s(d.mov_id) ? "&manifesto=1" : ""}`, "Baixar o manifesto atualizado"],
      };
      case "prorr_recusada": return {
        assunto: `Prorrogação recusada: movimentação ${num}`,
        titulo: `Prorrogação recusada, movimentação ${num}`,
        frase: `O pedido para estender o retorno de ${conjunto} até ${dataBR(d.prazo_pedido)} foi recusado.${s(d.motivo) ? ` Motivo: ${s(d.motivo)}.` : ""} O prazo continua ${dataBR(d.prazo)}.`,
        miolo: blocoMov(), txt: txtMov, acao: [movLink, "Ver no SOMA"],
      };
      case "prazo": return {
        assunto: `Prazo encerrado: movimentação ${num}, ${s(d.descricao)}`,
        titulo: `O prazo da movimentação ${num} terminou`,
        frase: `${conjunto} deveria ter voltado de ${s(d.destino)} até ${dataBR(d.prazo)}. Registre o retorno no SOMA ou peça uma prorrogação de até seis meses.`,
        miolo: blocoMov() + esp(16) + listaItens(itens, consulta), txt: `${txtMov}\n\nItens:\n${textoItens(itens)}`,
        acao: [movLink, "Registrar o retorno"],
      };
      case "cadastro": return {
        assunto: `Cadastro de patrimônio aguarda aprovação: ${s(d.descricao)}`,
        titulo: "Cadastro aguardando aprovação",
        frase: `${s(d.cadastrado_por) || "Um membro"} cadastrou ${s(d.descricao) || "um item"} como bem da equipe. O item só entra no inventário depois da aprovação da coordenação.`,
        miolo: blocoItem, txt: txtItem, acao: [`${portal}/#/patrimonio/aprovacoes`, "Analisar o cadastro"],
      };
      case "aprovado": return {
        assunto: `Cadastro aprovado: ${s(d.descricao)}`,
        titulo: "Cadastro aprovado",
        frase: `${s(d.descricao) || "O item"} entrou no inventário da NeuroDynamics.${s(d.codigo) ? "" : " Falta vincular a etiqueta: abra o item no SOMA e digite o código escrito nela."}`,
        miolo: blocoItem, txt: txtItem, acao: [itemLink, "Abrir o item"],
      };
      case "recusado": return {
        assunto: `Cadastro recusado: ${s(d.descricao)}`,
        titulo: "Cadastro recusado",
        frase: `O cadastro de ${s(d.descricao) || "item"} foi recusado.${s(d.motivo) ? ` Motivo: ${s(d.motivo)}.` : ""}${s(d.codigo) ? ` A etiqueta ${s(d.codigo)} pode ser retirada e descartada.` : ""}`,
        miolo: blocoItem, txt: txtItem, acao: [itemLink, "Ver no SOMA"],
      };
      case "transferencia": return {
        assunto: nItens === 1 ? `Item sob sua responsabilidade: ${s(itens[0].descricao)}` : `${nItens} itens sob sua responsabilidade`,
        titulo: nItens === 1 ? "Um item passou a ser seu" : `${nItens} itens passaram a ser seus`,
        frase: `Você passou a responder pel${nItens === 1 ? "o item abaixo" : "os itens abaixo"} no inventário da NeuroDynamics. Confira se estão nos locais indicados; o código de cada um abre a consulta pública.`,
        miolo: listaItens(itens, consulta, true), txt: textoItens(itens, true), acao: [`${portal}/#/patrimonio`, "Abrir o inventário"],
        nota: "Se algum item não estiver com você, avise a coordenação respondendo a este e-mail.",
      };
      case "relato": {
        const enc = s(d.relato_tipo) === "encontrado";
        return {
          assunto: enc ? `Item encontrado: ${s(d.descricao) || s(d.codigo)}` : `Relato da consulta pública: etiqueta ${s(d.codigo)}`,
          titulo: enc ? "Alguém encontrou um item" : "Relato sobre uma etiqueta",
          frase: enc ? `Pela consulta pública, alguém informou ter encontrado ${item}.`
            : s(d.descricao) ? `Pela consulta pública, alguém relatou um problema com a etiqueta de ${item}.`
            : `Pela consulta pública, alguém relatou a etiqueta ${s(d.codigo)}, que não está vinculada a nenhum item no SOMA. Se ela estiver colada num objeto, a associação não foi registrada.`,
          miolo: caixa(par("Etiqueta", cod(d.codigo)) + par("Item", esc(s(d.descricao) || "nenhum vinculado"))
            + par("Assunto", esc({ comprometida: "Etiqueta danificada, ilegível ou no objeto errado", encontrado: "Item encontrado", outro: "Outro" }[s(d.relato_tipo)] || ""))
            + par("Relato", esc(s(d.relato) || "sem texto")) + par("Contato", esc(s(d.contato) || "não informado"))),
          txt: `Etiqueta: ${s(d.codigo)}\nItem: ${s(d.descricao) || "nenhum vinculado"}\nRelato: ${s(d.relato) || "sem texto"}\nContato: ${s(d.contato) || "não informado"}`,
          acao: [`${portal}/#/patrimonio/alertas`, "Tratar o relato"],
        };
      }
      default: return {
        assunto: e.assunto || "Patrimônio da NeuroDynamics", titulo: e.assunto || "Patrimônio",
        frase: "Há uma atualização no inventário da NeuroDynamics. Consulte os detalhes no SOMA.", miolo: "", txt: "", acao: [itemLink, "Abrir no SOMA"],
      };
    }
  })();

  const html = moldura({
    assunto: p.assunto, categoria: "Patrimônio", preheader: p.frase,
    miolo: titulo(esc(p.titulo)) + esp(14) + texto(esc(ola)) + esp(8) + texto(esc(p.frase))
      + (p.miolo ? esp(20) + p.miolo : "") + esp(24) + botao(p.acao[0], p.acao[1])
      + (p.nota ? esp(16) + texto(esc(p.nota), "#616C68", 13) : ""),
    rodape: "Aviso automático do SOMA, o sistema de gestão da NeuroDynamics. Se você não esperava este e-mail, procure a coordenação da equipe.",
  });
  const txt = `${p.titulo}\n\n${ola}\n\n${p.frase}\n${p.txt ? `\n${p.txt}\n` : ""}${p.nota ? `\n${p.nota}\n` : ""}\n${p.acao[1]}: ${p.acao[0]}\n`;
  return { assunto: p.assunto, html, texto: txt, link: p.acao[0] };
}
