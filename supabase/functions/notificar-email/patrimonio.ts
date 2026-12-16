/* E-mails do patrimônio (2.34.0: a paleta Retina, o ID e o registro, a
   saída registrada, as campanhas de inventário e a posse). O banco põe na fila patrimonio_envios o
   tipo do aviso e os dados que ele precisa: a movimentação inteira
   (patrimonio_movimentacao_dados: número, conjunto, trajeto, pessoas e
   aprovações) ou o item (patrimonio_item_email). Aqui só se escreve.
   Sem dependência do Deno, para gerar amostras e testar no Node também. */
import { esc, moldura, esp, titulo, texto, botao, MONO, RETINA } from "./marca.ts";
const P = RETINA;

export type EnvioPatrimonio = {
  id?: number; para_email?: string; para_nome: string; assunto: string;
  dados: Record<string, unknown>;
};
type Item = { codigo?: string | null; registro?: string | null; descricao?: string; local?: string | null; acessorio?: boolean; danos?: string | null };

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
/** "N279FA-7 (gabinete), C999RX-7" -> "N279FA-7" */
const idPrincipal = (c: string) => s(c).split(/[ ,(]/)[0];
const primeiro = (nome: string) => s(nome).split(/\s+/)[0] || "";

/* as peças: a caixa da família de pares, a lista de bens */
const caixa = (linhas: string) => linhas ? `<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:separate"><tr><td bgcolor="${P.light}" style="background:${P.light};border-radius:12px;padding:18px 22px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${linhas}</table></td></tr></table></td></tr>` : "";
const par = (rot: string, val: string) => val ? `<tr><td style="padding:4px 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
<td width="150" valign="top" style="width:150px;font-family:${SANS};font-size:14px;line-height:20px;color:#616C68">${esc(rot)}</td>
<td valign="top" style="font-family:${SANS};font-weight:500;font-size:14px;line-height:20px;color:#2E3533">${val}</td></tr></table></td></tr>` : "";
const cod = (c: unknown) => s(c) ? `<span style="font-family:${MONO};letter-spacing:.5px">${esc(c)}</span>` : "";
function listaItens(itens: Item[], consulta: string, comLocal = false): string {
  if (!itens.length) return "";
  const linhas = itens.map((i) => `<tr><td style="padding:9px 0;border-top:1px solid ${P.medium};font-family:${SANS};font-size:14px;line-height:20px;color:#2E3533">
${i.registro ? `<span style="font-family:${MONO};color:#616C68">${esc(i.registro)}</span>&nbsp; ` : ""}${i.codigo ? `<a href="${esc(`${consulta}/${idPrincipal(i.codigo)}`)}" style="color:${P.primary};text-decoration:none;font-family:${MONO}">${esc(i.codigo)}</a>&nbsp; ` : `<span style="color:#616C68">sem ID</span>&nbsp; `}${i.acessorio ? `<span style="color:#616C68">acessório:</span> ` : ""}${esc(i.descricao || "Item")}${comLocal && i.local ? `<br><span style="color:#616C68;font-size:13px">${esc(i.local)}</span>` : ""}${i.danos ? `<br><span style="color:#9b4d00;font-size:13px">Danos registrados: ${esc(i.danos === "sim" ? "sim" : i.danos)}</span>` : ""}</td></tr>`).join("");
  return `<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${linhas}<tr><td style="border-top:1px solid ${P.medium};font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>`;
}
const textoItens = (itens: Item[], comLocal = false) =>
  itens.map((i) => `- ${i.registro ? `${i.registro} ` : ""}${i.codigo || "sem ID"} ${i.acessorio ? "(acessório) " : ""}${i.descricao || "Item"}${comLocal && i.local ? `, ${i.local}` : ""}${i.danos ? ` [danos: ${i.danos}]` : ""}`).join("\n");

/** O e-mail pronto: assunto, HTML e texto. `portal` é o endereço do SOMA. */
export function patrimonioEmail(e: EnvioPatrimonio, portal: string, consulta = "https://patrimonio.neurodynamics.dev"):
  { assunto: string; html: string; texto: string; link: string } {
  const d = e.dados || {};
  const tipo = s(d.tipo);
  const itens = (Array.isArray(d.itens) ? d.itens : []) as Item[];
  const nItens = itens.length;
  const item = `${s(d.registro) ? `${s(d.registro)} ` : s(d.codigo) ? `${idPrincipal(s(d.codigo))} ` : ""}${s(d.descricao) || "bem"}`;
  const conjunto = nItens > 1 ? `${item} e ${nItens - 1 === 1 ? "1 acessório" : `${nItens - 1} acessórios`}` : item;
  const num = s(d.numero) ? `nº ${s(d.numero)}` : "";
  const movLink = `${portal}/#/patrimonio/movimentacoes${s(d.mov_id) ? `?mov=${encodeURIComponent(s(d.mov_id))}` : ""}`;
  const itemLink = `${portal}/#/patrimonio${s(d.registro) ? `/${encodeURIComponent(s(d.registro))}` : s(d.id) ? `/${encodeURIComponent(s(d.id))}` : ""}`;
  const campLink = `${portal}/#/patrimonio/inventario`;
  const ola = primeiro(e.para_nome) ? `Olá, ${primeiro(e.para_nome)}.` : "Olá.";

  /* o bloco da movimentação, igual em todos os avisos dela */
  const aprov = (em: unknown, por: unknown, falta: string) => s(em) ? `${esc(s(por) || "registrada")}, ${esc(momentoBR(em))}` : `<span style="color:#9b4d00">${esc(falta)}</span>`;
  const blocoMov = (prazoRot = "Prazo de retorno") => caixa(
    par("Movimentação", esc(num || "—"))
    + par("Origem", esc(s(d.origem) || "não informada"))
    + par("Destino", esc(s(d.destino)))
    + par(prazoRot, esc(dataBR(d.prazo)))
    + par("Responsável pela movimentação", esc(s(d.responsavel_mov)) + (s(d.responsavel_mov_contato) ? `<br><span style="font-weight:400;color:#616C68">${esc(s(d.responsavel_mov_contato))}</span>` : ""))
    + par("Responsável pelo bem", esc(s(d.responsavel_item) || "sem responsável definido"))
    + par("Pedido por", esc(s(d.solicitante)) + (s(d.criada_em) ? `<span style="font-weight:400;color:#616C68">, ${esc(momentoBR(d.criada_em))}</span>` : ""))
    + par("Motivo", esc(s(d.motivo))));
  const blocoAprov = caixa(
    par("Aprovação do responsável", aprov(d.aprovada_responsavel_em, d.aprovada_responsavel_por, "aguardando"))
    + par("Aprovação da coordenação", aprov(d.aprovada_coordenacao_em, d.aprovada_coordenacao_por, "aguardando")));
  const txtMov = [
    `Movimentação ${num}`, `Origem: ${s(d.origem) || "não informada"}`, `Destino: ${s(d.destino)}`, `Prazo de retorno: ${dataBR(d.prazo)}`,
    `Responsável pela movimentação: ${s(d.responsavel_mov)}${s(d.responsavel_mov_contato) ? ` (${s(d.responsavel_mov_contato)})` : ""}`,
    `Responsável pelo bem: ${s(d.responsavel_item) || "sem responsável definido"}`, `Pedido por: ${s(d.solicitante)}`,
    s(d.motivo) ? `Motivo: ${s(d.motivo)}` : "",
  ].filter(Boolean).join("\n");
  const blocoItem = caixa(
    par("Registro", cod(d.registro))
    + par(s(d.ids).includes(",") ? "IDs" : "ID", cod(s(d.ids) || s(d.codigo)) || "ainda sem ID")
    + par("Bem", esc(s(d.descricao)))
    + par("Tipo", esc(TIPO_BEM[s(d.tipo_bem)] || s(d.tipo_bem)))
    + par("Proprietário", esc(s(d.organizacao)))
    + par("Local", esc(s(d.local)))
    + par("Responsável", esc(s(d.responsavel_item)))
    + par("Cadastrado por", esc(s(d.cadastrado_por))));
  const txtItem = [s(d.registro) ? `Registro: ${s(d.registro)}` : "", `ID: ${s(d.ids) || s(d.codigo) || "ainda sem ID"}`, `Bem: ${s(d.descricao)}`, `Tipo: ${TIPO_BEM[s(d.tipo_bem)] || s(d.tipo_bem)}`,
    s(d.local) ? `Local: ${s(d.local)}` : "", s(d.responsavel_item) ? `Responsável: ${s(d.responsavel_item)}` : "",
    s(d.cadastrado_por) ? `Cadastrado por: ${s(d.cadastrado_por)}` : ""].filter(Boolean).join("\n");

  type Parte = { assunto: string; titulo: string; frase: string; miolo: string; txt: string; acao: [string, string]; nota?: string };
  const papel = s(d.etapa) === "coordenacao" ? "pela coordenação (NRO_COORD_OFFICE)" : "como responsável pelo bem";
  const p: Parte = (() => {
    switch (tipo) {
      case "movimentacao": return {
        assunto: `Movimentação ${num} aguarda sua aprovação: ${s(d.descricao)}`,
        titulo: `Pedido de movimentação ${num}`,
        frase: `${s(d.solicitante)} pediu para levar ${conjunto} para ${s(d.destino)}, com retorno até ${dataBR(d.prazo)}. A sua aprovação é necessária ${papel}.`,
        miolo: blocoMov() + esp(16) + listaItens(itens, consulta) + esp(16) + blocoAprov, txt: `${txtMov}\n\nItens:\n${textoItens(itens)}`,
        acao: [movLink, "Analisar o pedido"],
        nota: "A movimentação só vale com as duas aprovações: a do responsável pelo bem (quando não é quem pediu) e a da coordenação. Aprovada, sai o manifesto.",
      };
      case "mov_aprovada": return {
        assunto: `Movimentação ${num} aprovada: ${s(d.descricao)}`,
        titulo: `Movimentação ${num} aprovada`,
        frase: `A movimentação de ${conjunto} para ${s(d.destino)} foi aprovada. Ao levar os bens, registre a saída no SOMA; na volta, o retorno, até ${dataBR(d.prazo)}. Sem a saída registrada até o prazo, a movimentação expira.`,
        miolo: blocoMov() + esp(16) + listaItens(itens, consulta) + esp(16) + blocoAprov, txt: `${txtMov}\n\nItens:\n${textoItens(itens)}`,
        acao: [`${movLink}${s(d.mov_id) ? "&manifesto=1" : ""}`, "Baixar o manifesto"],
        nota: `Leve o manifesto${s(d.manifesto) ? ` (${s(d.manifesto)})` : ""}, impresso ou no celular. Ele declara que os bens pertencem à NeuroDynamics, e não à UFMG, e o QR Code dele abre auth.neurodynamics.dev, onde a portaria confere a autorização. Não há o que assinar: tudo fica registrado no SOMA.`,
      };
      case "mov_recusada": return {
        assunto: `Movimentação ${num} recusada: ${s(d.descricao)}`,
        titulo: `Movimentação ${num} recusada`,
        frase: `O pedido para levar ${conjunto} para ${s(d.destino)} foi recusado.${s(d.decisao_motivo) ? ` Motivo: ${s(d.decisao_motivo)}.` : ""} Os bens continuam em ${s(d.origem) || "seu local"}.`,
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
        nota: "Saiu um manifesto novo, com o novo prazo. O anterior foi revogado: quem o consultar em auth.neurodynamics.dev é levado ao atual.",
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
        frase: `${s(d.cadastrado_por) || "Um membro"} cadastrou ${s(d.descricao) || "um bem"} como bem da equipe. O bem só entra no inventário depois da aprovação da coordenação.`,
        miolo: blocoItem, txt: txtItem, acao: [`${portal}/#/patrimonio/aprovacoes`, "Analisar o cadastro"],
      };
      case "aprovado": return {
        assunto: `Cadastro aprovado: ${s(d.descricao)}`,
        titulo: "Cadastro aprovado",
        frase: `${s(d.descricao) || "O bem"} entrou no inventário da NeuroDynamics${s(d.registro) ? ` com o registro ${s(d.registro)}` : ""}.${s(d.codigo) ? "" : " Falta agregar o ID: abra o bem no SOMA e digite o código escrito na etiqueta."}`,
        miolo: blocoItem, txt: txtItem, acao: [itemLink, "Abrir o bem"],
      };
      case "recusado": return {
        assunto: `Cadastro recusado: ${s(d.descricao)}`,
        titulo: "Cadastro recusado",
        frase: `O cadastro de ${s(d.descricao) || "bem"} foi recusado.${s(d.motivo) ? ` Motivo: ${s(d.motivo)}.` : ""}${s(d.codigo) ? ` O ID ${s(d.codigo)} pode ser retirado e descartado.` : ""}`,
        miolo: blocoItem, txt: txtItem, acao: [itemLink, "Ver no SOMA"],
      };
      case "transferencia": return {
        assunto: nItens === 1 ? `Bem sob sua responsabilidade: ${s(itens[0].descricao)}` : `${nItens} bens sob sua responsabilidade`,
        titulo: nItens === 1 ? "Um bem passou a ser seu" : `${nItens} bens passaram a ser seus`,
        frase: `Você passou a responder pel${nItens === 1 ? "o bem abaixo" : "os bens abaixo"} no inventário da NeuroDynamics. Confira se estão nos locais indicados; o ID de cada um abre a consulta pública.`,
        miolo: listaItens(itens, consulta, true), txt: textoItens(itens, true), acao: [`${portal}/#/patrimonio`, "Abrir o inventário"],
        nota: "Se algum bem não estiver com você, avise a coordenação respondendo a este e-mail.",
      };
      case "relato": {
        const enc = s(d.relato_tipo) === "encontrado";
        return {
          assunto: enc ? `Bem encontrado: ${s(d.descricao) || s(d.codigo)}` : `Relato da consulta pública: ID ${s(d.codigo)}`,
          titulo: enc ? "Alguém encontrou um bem" : "Relato sobre um ID",
          frase: enc ? `Pela consulta pública, alguém informou ter encontrado ${item}.`
            : s(d.descricao) ? `Pela consulta pública, alguém relatou um problema com o ID ${s(d.codigo)} de ${item}.`
            : `Pela consulta pública, alguém relatou o ID ${s(d.codigo)}, que não está agregado a nenhum bem no SOMA. Se ele estiver colado num objeto, a associação não foi registrada.`,
          miolo: caixa(par("ID", cod(d.codigo)) + par("Bem", esc(s(d.descricao) || "nenhum agregado"))
            + par("Assunto", esc({ comprometida: "ID danificado, ilegível ou no objeto errado", encontrado: "Bem encontrado", outro: "Outro" }[s(d.relato_tipo)] || ""))
            + par("Relato", esc(s(d.relato) || "sem texto")) + par("Contato", esc(s(d.contato) || "não informado"))),
          txt: `ID: ${s(d.codigo)}\nBem: ${s(d.descricao) || "nenhum agregado"}\nRelato: ${s(d.relato) || "sem texto"}\nContato: ${s(d.contato) || "não informado"}`,
          acao: [`${portal}/#/patrimonio/alertas`, "Tratar o relato"],
        };
      }
      case "posse": return {
        assunto: `Bem pessoal incorporado à equipe: ${s(d.descricao)}`,
        titulo: "Seu bem pessoal passou à equipe",
        frase: `${s(d.descricao) || "O bem"}${s(d.registro) ? ` (${s(d.registro)})` : ""} deixou de ser bem pessoal${s(d.dono) ? ` de ${s(d.dono)}` : ""} e passou a ser bem da equipe NeuroDynamics.${s(d.motivo) ? ` Motivo: ${s(d.motivo)}.` : ""}`,
        miolo: blocoItem, txt: txtItem, acao: [itemLink, "Abrir o bem"],
        nota: "O ID amarelo, de bem pessoal, será trocado por um azul, de bem da equipe. A transferência fica registrada no histórico do bem.",
      };
      case "campanha":
      case "campanha_lembrete": {
        const lemb = tipo === "campanha_lembrete", n = Number(d.lembrete) || 1, faltam = Number(d.faltam);
        const tom = !lemb ? 0 : faltam < 0 ? 3 : faltam <= 2 ? 2 : n >= 3 ? 1 : 0;
        const quando = `até ${dataBR(d.termina_em)}`;
        const frase = !lemb
          ? `Você foi designado para conferir ${nItens === 1 ? "o bem abaixo" : `os ${nItens} bens abaixo`} na campanha ${s(d.titulo)}, ${quando}. Para cada um, confirme no SOMA se está no local informado e registre o estado de conservação.`
          : [`${faltam < 0 ? `A campanha ${s(d.titulo)} terminou em ${dataBR(d.termina_em)}, há ${-faltam} ${faltam === -1 ? "dia" : "dias"}`
              : faltam === 0 ? `Hoje é o último dia da campanha ${s(d.titulo)}` : `Faltam ${faltam} ${faltam === 1 ? "dia" : "dias"} para o fim da campanha ${s(d.titulo)} (${dataBR(d.termina_em)})`}, e ${nItens === 1 ? "você ainda tem 1 bem a conferir" : `você ainda tem ${nItens} bens a conferir`}.`,
             ["Confira-os no SOMA quando puder.", "Reserve um momento para conferi-los: os lembretes ficam mais frequentes até a conferência terminar.",
              "Confira-os hoje: a coordenação acompanha quem ainda não terminou.", "A conferência está atrasada e a coordenação já foi avisada. Confira os bens hoje."][tom]].join(" ");
        return {
          assunto: e.assunto || `Conferência de inventário: ${s(d.titulo)}`,
          titulo: !lemb ? "Conferência de inventário" : tom === 3 ? "Conferência atrasada" : faltam === 0 ? "Último dia da conferência" : `Lembrete: conferência de inventário`,
          frase,
          miolo: caixa(par("Campanha", esc(s(d.titulo))) + par("Prazo", esc(dataBR(d.termina_em))) + par("Bens a conferir", esc(String(nItens)))
              + (lemb ? par("Lembrete", esc(`${n}º`)) : "") + par("Instruções", esc(s(d.instrucoes))))
            + esp(16) + listaItens(itens, consulta, true),
          txt: `Campanha: ${s(d.titulo)}\nPrazo: ${dataBR(d.termina_em)}${s(d.instrucoes) ? `\nInstruções: ${s(d.instrucoes)}` : ""}\n\nBens:\n${textoItens(itens, true)}`,
          acao: [campLink, nItens === 1 ? "Conferir o bem" : "Conferir os bens"],
          nota: "No SOMA, abra Patrimônio › Campanhas e digite o ID de cada bem (ou use Conferir na lista). Registre onde ele está e o estado de conservação; se não o encontrar, registre isso também.",
        };
      }
      case "campanha_atraso": {
        const ms = (Array.isArray(d.membros) ? d.membros : []) as { nome?: string; pendentes?: number; lembretes?: number }[];
        return {
          assunto: e.assunto || `Campanha de inventário atrasada: ${s(d.titulo)}`,
          titulo: "Campanha de inventário atrasada",
          frase: `A campanha ${s(d.titulo)} terminou em ${dataBR(d.termina_em)} e ainda tem ${s(d.pendentes)} de ${s(d.total)} bens sem conferência. Quem ainda não terminou continua recebendo lembretes diários.`,
          miolo: caixa(par("Prazo", esc(dataBR(d.termina_em))) + par("Atraso", esc(`${s(d.atraso)} ${Number(d.atraso) === 1 ? "dia" : "dias"}`))
            + par("Sem conferência", esc(`${s(d.pendentes)} de ${s(d.total)}`))
            + ms.map((m) => par(s(m.nome), esc(`${m.pendentes} ${m.pendentes === 1 ? "bem" : "bens"}, ${m.lembretes || 0} ${m.lembretes === 1 ? "lembrete" : "lembretes"}`))).join("")),
          txt: `Campanha: ${s(d.titulo)}\nPrazo: ${dataBR(d.termina_em)}\nSem conferência: ${s(d.pendentes)} de ${s(d.total)}\n${ms.map((m) => `- ${m.nome}: ${m.pendentes}`).join("\n")}`,
          acao: [campLink, "Acompanhar a campanha"],
          nota: "Você pode redistribuir os bens, conferir no lugar de quem está atrasado ou encerrar a campanha.",
        };
      }
      case "inventario_alerta": {
        const nao = s(d.situacao) === "nao_encontrado";
        return {
          assunto: `${nao ? "Bem não encontrado" : "Bem inoperante"} no inventário: ${s(d.descricao)}`,
          titulo: nao ? "Bem não encontrado na conferência" : "Bem inoperante na conferência",
          frase: `${s(d.quem) || "Quem conferia"} registrou, na campanha ${s(d.campanha)}, que ${item} ${nao ? `não foi encontrado em ${s(d.local) || "seu local"}` : "está inoperante"}.${nao ? " O bem não foi dado como perdido: a coordenação decide." : ""}`,
          miolo: blocoItem + (s(d.comentario) ? esp(12) + caixa(par("Comentário", esc(s(d.comentario)))) : ""),
          txt: `${txtItem}${s(d.comentario) ? `\nComentário: ${s(d.comentario)}` : ""}`, acao: [itemLink, "Abrir o bem"],
        };
      }
      case "inventario_fora": {
        /* lido pela câmera fora do LabBio, sem movimentação registrada */
        const dist = Number(d.distancia_m) || 0;
        const distTxt = dist < 1000 ? `${Math.round(dist)} m` : `${(dist / 1000).toFixed(1).replace(".", ",")} km`;
        const lat = Number(d.latitude), lon = Number(d.longitude), temCoord = Number.isFinite(lat) && Number.isFinite(lon) && s(d.latitude) !== "";
        const mapa = temCoord ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}` : "";
        const coord = temCoord ? `${lat.toFixed(6)}, ${lon.toFixed(6)}` : "";
        return {
          assunto: `Bem fora do LabBio no inventário: ${s(d.descricao)}`,
          titulo: "Bem encontrado fora do LabBio",
          frase: `${s(d.quem) || "Quem conferia"} leu o ID de ${item} pela câmera, na campanha ${s(d.campanha)}, a ${distTxt} do LabBio. Não há movimentação aprovada com saída registrada para este bem.`,
          miolo: blocoItem + esp(12) + caixa(par("Distância do LabBio", esc(distTxt))
            + par("Coordenada", temCoord ? `<a href="${esc(mapa)}" style="color:${P.primary};text-decoration:underline">${esc(coord)}</a>` : "")
            + par("Precisão do GPS", s(d.precisao_m) ? esc(`${s(d.precisao_m)} m`) : "")),
          txt: `${txtItem}\nDistância do LabBio: ${distTxt}${temCoord ? `\nCoordenada: ${coord}\nMapa: ${mapa}` : ""}`,
          acao: [campLink, "Ver a campanha"],
          nota: "O local do bem não foi alterado. Se o bem saiu sem pedido, peça a movimentação ou o retorno.",
        };
      }
      default: return {
        assunto: e.assunto || "Patrimônio da NeuroDynamics", titulo: e.assunto || "Patrimônio",
        frase: "Há uma atualização no inventário da NeuroDynamics. Consulte os detalhes no SOMA.", miolo: "", txt: "", acao: [itemLink, "Abrir no SOMA"],
      };
    }
  })();

  const html = moldura({
    assunto: p.assunto, categoria: "Patrimônio", preheader: p.frase, paleta: P,
    miolo: titulo(esc(p.titulo)) + esp(14) + texto(esc(ola)) + esp(8) + texto(esc(p.frase))
      + (p.miolo ? esp(20) + p.miolo : "") + esp(24) + botao(p.acao[0], p.acao[1], P)
      + (p.nota ? esp(16) + texto(esc(p.nota), "#616C68", 13) : ""),
    rodape: "Aviso automático do SOMA, o sistema de gestão da NeuroDynamics. Se você não esperava este e-mail, procure a coordenação da equipe.",
  });
  const txt = `${p.titulo}\n\n${ola}\n\n${p.frase}\n${p.txt ? `\n${p.txt}\n` : ""}${p.nota ? `\n${p.nota}\n` : ""}\n${p.acao[1]}: ${p.acao[0]}\n`;
  return { assunto: p.assunto, html, texto: txt, link: p.acao[0] };
}
