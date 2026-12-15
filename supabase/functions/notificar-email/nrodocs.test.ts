/* ============================================================
   nrodocs.test.ts: conferência dos e-mails do NRO Docs (2.38.0)
   Rode com Node 22+:  node --experimental-strip-types nrodocs.test.ts
   ============================================================ */
import { nroDocsEmail, momentoBR, dataBR, EXEMPLOS_NRODOCS, MODELOS_NRODOCS, PROCESSOS_NRODOCS,
         TIPOS_NRODOCS, REMETENTE_NRODOCS, type EnvioNroDocs } from "./nrodocs.ts";
import { LUMEN, CORTEX, moldura } from "./marca.ts";

let falhas = 0;
const ok = (n: string, c: boolean, extra = "") => {
  console.log((c ? "  ok  " : " FAIL ") + n + (c ? "" : "  << " + extra));
  if (!c) falhas++;
};
const AGORA = Date.UTC(2026, 11, 4, 12, 10);
const DOCS = "https://docs.neurodynamics.dev";
const exemplo = (t: (typeof TIPOS_NRODOCS)[number]): EnvioNroDocs =>
  ({ tipo: t, para_nome: EXEMPLOS_NRODOCS[t].para_nome, dados: EXEMPLOS_NRODOCS[t].dados as unknown as Record<string, unknown> });

/* --- o catálogo: 15 modelos em 6 processos, com exemplo de cada um --- */
{
  ok("15 tipos", TIPOS_NRODOCS.length === 15);
  ok("cada tipo tem modelo e exemplo", TIPOS_NRODOCS.every((t) => MODELOS_NRODOCS[t] && EXEMPLOS_NRODOCS[t]));
  ok("6 processos, todos com modelo", PROCESSOS_NRODOCS.length === 6
     && PROCESSOS_NRODOCS.every((p) => TIPOS_NRODOCS.some((t) => MODELOS_NRODOCS[t].processo === p)));
  ok("o remetente é o Docs", REMETENTE_NRODOCS === "Docs | NeuroDynamics");
}

/* --- a paleta Lúmen: o amarelo da marca, com links e botão no escuro --- */
{
  const m = nroDocsEmail(exemplo("co_aprovacao"), DOCS, AGORA);
  ok("o cabeçalho no claro do Lúmen", m.html.includes(`background:${LUMEN.light}`));
  ok("o botão no escuro do Lúmen", m.html.includes(`background:${LUMEN.dark};border-radius:8px`));
  ok("o imagotipo do Lúmen", m.html.includes("logo-imagotipo-lumen-dark.png"));
  ok("links no escuro: o primário não lê no branco", m.html.includes(`a{color:${LUMEN.dark}}`) && !m.html.includes(`a{color:${LUMEN.primary}}`));
  ok("nada do Cortex", !m.html.includes(CORTEX.light) && !m.html.includes("logo-imagotipo-cortex"));
  ok("a data do cabeçalho vem de `agora`", m.html.includes("4 de dezembro de 2026"));
  ok("a categoria é o Docs", m.html.includes(">Docs</td>"));
  const outro = moldura({ assunto: "x", categoria: "y", miolo: "" });
  ok("o resto do SOMA continua no Cortex", outro.includes(`a{color:${CORTEX.primary}}`) && outro.includes("logo-imagotipo-cortex-dark.png"));
}

/* --- cada modelo: assunto, link para o Docs, texto puro e a linguagem do SOMA --- */
for (const t of TIPOS_NRODOCS) {
  const m = nroDocsEmail(exemplo(t), DOCS, AGORA);
  const tudo = `${m.assunto}\n${m.html}\n${m.texto}`;
  ok(`${t}: assunto`, m.assunto.length > 10 && m.assunto.length <= 120, m.assunto);
  ok(`${t}: o link abre o Docs`, m.link.startsWith(`${DOCS}/`) && m.html.includes(`href="${m.link.replace(/&/g, "&amp;")}"`) && m.texto.includes(m.link), m.link);
  ok(`${t}: o processo do catálogo`, m.processo === MODELOS_NRODOCS[t].processo);
  ok(`${t}: saudação pelo primeiro nome`, m.texto.includes(`Olá, ${EXEMPLOS_NRODOCS[t].para_nome.split(" ")[0]}.`));
  ok(`${t}: sem travessão nem ponto médio`, !/[—–·]/.test(tudo), (tudo.match(/.{20}[—–·].{20}/) || [""])[0]);
  ok(`${t}: sem linguagem de conversa`, !/\b(dá para|é só|por enquanto|a gente)\b/i.test(tudo));
  ok(`${t}: sem undefined, null nem NaN`, !/undefined|null|NaN|\[object/.test(tudo), (tudo.match(/.{30}(undefined|null|NaN).{10}/) || [""])[0]);
  ok(`${t}: texto puro sem HTML`, !/<[a-z]/i.test(m.texto));
}

/* --- o que cada um precisa dizer --- */
{
  const ap = nroDocsEmail(exemplo("co_aprovacao"), DOCS, AGORA);
  ok("aprovação: etapa, função e significado da assinatura", ap.texto.includes("In Approval") && ap.texto.includes("Aprovação pendente como CCB")
     && ap.texto.includes("impacto avaliado e alteração aprovada pelo CCB"));
  ok("aprovação: os itens afetados com a troca de revisão", ap.texto.includes("NRO-PRO-004-2, Rev. C → D") && ap.texto.includes("Itens afetados (3)"));
  const par = nroDocsEmail({ ...exemplo("co_aprovacao"), dados: { ...exemplo("co_aprovacao").dados, funcao: "revisor", tipo: "parecer" } }, DOCS, AGORA);
  ok("parecer: In Review e Reviewer", par.assunto.startsWith("Parecer pendente na CO-0042") && par.texto.includes("In Review") && par.texto.includes("Parecer pendente como Reviewer"));
  const rel = nroDocsEmail(exemplo("co_released"), DOCS, AGORA);
  ok("release: o CR aceito e o aviso de revisão", rel.texto.includes("CR-0117") && rel.texto.includes("Aviso de revisão enviado"));
  const ed = nroDocsEmail({ ...exemplo("co_released"), dados: { ...exemplo("co_released").dados, workflow: "editorial" } }, DOCS, AGORA);
  ok("release Editorial: sem aviso de revisão", ed.texto.includes("Workflow Editorial: release sem aviso de revisão"));
  const dev = nroDocsEmail(exemplo("co_devolvida"), DOCS, AGORA);
  ok("devolução: o motivo sem ponto duplicado", dev.texto.includes("Motivo: Caso de teste CT-022 sem o critério de aceitação da segunda janela.") && !dev.texto.includes(".."));
  const co = nroDocsEmail(exemplo("checkout_desfeito"), DOCS, AGORA);
  ok("undo check-out: a iteração que fica", co.texto.includes("iteração D.3") && co.texto.includes("undo check-out forçado"));
  const ci = nroDocsEmail(exemplo("ciencia_pedida"), DOCS, AGORA);
  ok("ciência: o aviso, a revisão anterior e as mudanças", ci.link === `${DOCS}/avisos?id=AV-0040` && ci.texto.includes("substitui a Rev. E") && ci.texto.includes("- 7.1: Disparo inesperado"));
  const tr = nroDocsEmail({ ...exemplo("ciencia_pedida"), dados: { ...exemplo("ciencia_pedida").dados, exige: "treinamento" } }, DOCS, AGORA);
  ok("treinamento: assunto e SOMA › Treinamentos", tr.assunto.startsWith("Treinamento pendente") && tr.texto.includes("SOMA › Treinamentos"));
  const l3 = nroDocsEmail({ ...exemplo("ciencia_lembrete"), dados: { ...exemplo("ciencia_lembrete").dados, lembrete: 3, dias: 14 } }, DOCS, AGORA);
  ok("3º lembrete: a Qualidade acompanha", l3.texto.includes("painel da Qualidade") && l3.texto.includes("há 14 dias"));
  const um = nroDocsEmail({ ...exemplo("ciencia_lembrete"), dados: { ...exemplo("ciencia_lembrete").dados, dias: 1 } }, DOCS, AGORA);
  ok("1 dia, no singular", um.texto.includes("há 1 dia\n") || um.texto.startsWith("Ciência pendente há 1 dia\n"));
  const rv = (dias: number) => nroDocsEmail({ ...exemplo("revisao_periodica"), dados: { ...exemplo("revisao_periodica").dados, dias } }, DOCS, AGORA);
  ok("revisão periódica: a vencer, hoje e vencida", rv(16).assunto.startsWith("Revisão periódica em 16 dias") && rv(0).assunto.startsWith("Revisão periódica vence hoje")
     && rv(-3).assunto.startsWith("Revisão periódica vencida") && rv(-3).texto.includes("há 3 dias") && rv(-3).texto.includes("mantém a validade"));
  const cp = nroDocsEmail(exemplo("copia_recolher"), DOCS, AGORA);
  ok("cópias: contagem entre parênteses e os locais", cp.assunto.startsWith("Cópias controladas a recolher (2)") && cp.texto.includes("Nº 2, Bancada 2 do LABBIO"));
  const cp1 = nroDocsEmail({ ...exemplo("copia_recolher"), dados: { ...exemplo("copia_recolher").dados, copias: [EXEMPLOS_NRODOCS.copia_recolher.dados.copias[0]] } }, DOCS, AGORA);
  ok("uma cópia, no singular", cp1.assunto.startsWith("Cópia controlada a recolher:") && cp1.texto.includes("Recolha a cópia impressa"));
  const cr = nroDocsEmail(exemplo("cr_triagem"), DOCS, AGORA);
  ok("triagem: o CR, o workflow sugerido e o link de seleção", cr.link === `${DOCS}/mudancas/pedidos?sel=CR-0121` && cr.texto.includes("Workflow sugerido: Standard"));
  const cv = nroDocsEmail({ ...exemplo("capa_prazo"), dados: { ...exemplo("capa_prazo").dados, dias: -2 } }, DOCS, AGORA);
  ok("CAPA vencida", cv.assunto.startsWith("CAPA-0005 com prazo vencido") && cv.texto.includes("há 2 dias"));
  const tv = nroDocsEmail(exemplo("termo_a_vencer"), DOCS, AGORA);
  ok("um termo a vencer: nome no assunto", tv.assunto === "Autorização de uso de imagem a vencer: Bruno Carvalho" && tv.texto.includes("Emitir o termo novo"));
  const tvs = nroDocsEmail({ ...exemplo("termo_a_vencer"), dados: { termos: [
    { codigo: "NRO-MKT-006-2", pessoa: "Bruno Carvalho", valida_ate: "2027-02-14" },
    { codigo: "NRO-MKT-006-3", pessoa: "Carla Mendes", valida_ate: "2027-02-20" }] } }, DOCS, AGORA);
  ok("vários termos: a contagem", tvs.assunto === "Autorizações de uso de imagem a vencer (2)" && tvs.texto.includes("Emitir os termos novos"));
  const rg = nroDocsEmail(exemplo("termo_revogado"), DOCS, AGORA);
  ok("revogação: a lei, as pastas e a busca pela pessoa", rg.texto.includes("art. 8º, § 5º") && rg.texto.includes("PAS-2026-0011")
     && rg.link === `${DOCS}/midia/autorizacoes?q=Lucas%20Fernandes`);
}

/* --- dados de fora são texto, nunca HTML; o endereço do Docs vem de fora --- */
{
  const mal = nroDocsEmail({ tipo: "co_devolvida", para_nome: "<b>Eva</b>", dados: {
    ordem: 'CO-1"><script>x()</script>', titulo: "<img src=x onerror=alert(1)>", por: "Ana & Bia", em: "2026-12-04T10:00", motivo: "<i>oi</i>" } }, DOCS, AGORA);
  ok("sem tag injetada", !mal.html.includes("<script>") && !mal.html.includes("<img src=x") && !mal.html.includes("<i>oi</i>"));
  ok("escapado", mal.html.includes("&lt;img src=x onerror=alert(1)&gt;") && mal.html.includes("Ana &amp; Bia"));
  ok("o código vai codificado no link", mal.link.includes(encodeURIComponent('CO-1"><script>x()</script>')));
  const outro = nroDocsEmail(exemplo("cr_triagem"), "https://docs.exemplo.test/", AGORA);
  ok("o endereço do Docs configurável, sem barra dupla", outro.link === "https://docs.exemplo.test/mudancas/pedidos?sel=CR-0121"
     && outro.html.includes("(docs.exemplo.test)"));
  const vazio = nroDocsEmail({ tipo: "desconhecido", para_nome: "", dados: {} }, DOCS, AGORA);
  ok("tipo desconhecido: aviso genérico, sem quebrar", vazio.assunto === "Aviso do Docs" && vazio.link === `${DOCS}/` && vazio.texto.startsWith("Aviso do Docs\n\nOlá."));
  const pelaFila = nroDocsEmail({ tipo: "", para_nome: "Ana", dados: { ...exemplo("cr_triagem").dados, tipo: "cr_triagem" } }, DOCS, AGORA);
  ok("o tipo também vale dentro dos dados", pelaFila.assunto.startsWith("CR-0121"));
}

/* --- datas: AAAA-MM-DD, momentos com e sem fuso --- */
{
  ok("data", dataBR("2026-12-20") === "20/12/2026");
  ok("momento sem fuso: já é de Brasília", momentoBR("2026-12-04T09:10") === "04/12/2026, 09h10");
  ok("momento com fuso: convertido", momentoBR("2026-12-04T12:10:00Z") === "04/12/2026, 09h10" && momentoBR("2026-12-04T12:10:00+00:00") === "04/12/2026, 09h10");
  ok("momento vazio", momentoBR("") === "" && momentoBR(undefined) === "");
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo verde.");
if (falhas) (globalThis as { process?: { exitCode: number } }).process!.exitCode = 1;
