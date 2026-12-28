/* ============================================================
   acompanhamento.test.ts: conferência dos e-mails das ferramentas (3.1.0)
   Rode com Node 22+:  node --experimental-strip-types acompanhamento.test.ts
   ============================================================ */
import { readFileSync } from "node:fs";
import { acompanhamentoEmail, exemploAcompanhamento, FERRAMENTAS, MOMENTOS, momentosDe, type EnvioAcompanhamento } from "./acompanhamento.ts";
import { amostras, pastaAmostras, AGORA_AMOSTRA, PORTAL_AMOSTRA } from "./amostras-acompanhamento.ts";

import { PESSOAL } from "./marca.ts";

let falhas = 0;
const ok = (n: string, c: boolean, extra = "") => { console.log((c ? "  ok  " : " FAIL ") + n + (c ? "" : "  << " + extra)); if (!c) falhas++; };
const email = (e: EnvioAcompanhamento) => acompanhamentoEmail(e, PORTAL_AMOSTRA, AGORA_AMOSTRA);
const TITULO = { reporte: "Reporte da liderança", pcm: "PCM", perma: "PERMA", recadastro: "Recadastro" };
const ex = exemploAcompanhamento, com = (e: EnvioAcompanhamento, dados: EnvioAcompanhamento["dados"]): EnvioAcompanhamento => ({ ...e, dados: { ...e.dados, ...dados } });

ok("só PCM e PERMA têm resultado", momentosDe("pcm").length === 6 && momentosDe("perma").length === 6 && momentosDe("reporte").length === 5 && momentosDe("recadastro").length === 5);

for (const f of FERRAMENTAS) for (const t of momentosDe(f)) {
  const m = email(ex(f, t)), visivel = m.html.replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<[^>]+>/g, " "), tudo = `${m.assunto}\n${visivel}\n${m.texto}`, n = `${f}, ${t}`;
  ok(`${n}: assunto curto`, m.assunto.length > 10 && m.assunto.length <= 80, m.assunto);
  ok(`${n}: o link abre o portal`, m.link.startsWith(`${PORTAL_AMOSTRA}/#/`) && m.html.includes(`href="${m.link}"`) && m.texto.includes(m.link), m.link);
  ok(`${n}: saudação pelo primeiro nome`, m.texto.includes("Olá, Ana."));
  ok(`${n}: sem travessão, ponto médio nem exclamação`, !/[—–·→!]/.test(tudo), (tudo.match(/.{0,20}[—–·→!].{0,20}/) || [""])[0]);
  ok(`${n}: vocabulário do portal`, !/\b(dá para|é só|por enquanto|a gente|pedir|pedido|usuário)\b/i.test(tudo));
  ok(`${n}: sem undefined, null nem NaN`, !/undefined|null|NaN|\[object/.test(tudo), (tudo.match(/.{30}(undefined|null|NaN).{10}/) || [""])[0]);
  ok(`${n}: cabeçalho amarelo e assinatura do Depto. de Pessoal`, m.html.includes(`background:${PESSOAL.paleta.light};border-radius:16px`) && m.html.includes("logo-imagotipo-lumen-dark") && m.html.includes(">Departamento de Pessoal</b>") && m.texto.includes("\nDepartamento de Pessoal\n") && !/#00352F|#00594F/.test(m.html));
  ok(`${n}: o departamento no cabeçalho e o nome da ferramenta no título`, m.html.includes(">Departamento de Pessoal</td>") && m.html.includes(`>${TITULO[f]}</td>`) && m.texto.startsWith(`${TITULO[f]}\n`) && m.html.indexOf(">Departamento de Pessoal</td>") < m.html.indexOf(`>${TITULO[f]}</td>`));
  ok(`${n}: texto puro sem HTML`, !/<[a-z]/i.test(m.texto));
  if (t !== "resultado") ok(`${n}: o prazo por extenso, em Brasília`, /Prazo: [a-zç-]+(-feira)?, \d{1,2} de [a-zç]+, às 23h59/.test(m.texto), m.texto);
}

{ /* o que cada um precisa dizer */
  ok("reporte: a semana e os liderados", /Semana: 11 a 17 de janeiro/.test(email(ex("reporte", "abertura")).texto) && /Liderados: 4/.test(email(ex("reporte", "abertura")).texto));
  ok("a semana que vira o mês", email(com(ex("reporte", "abertura"), { semana: "2026-12-28" })).assunto.endsWith("semana de 28 de dezembro a 3 de janeiro"));
  for (const f of ["pcm", "perma"] as const) for (const t of ["abertura", "lembrete", "ultimo_dia", "prazo"] as const)
    ok(`${f}, ${t}: a garantia de anonimato`, email(ex(f, t)).texto.includes("guardada sem o seu nome") && email(ex(f, t)).texto.includes(`${f === "pcm" ? 3 : 10} respostas ou mais`));
  ok("resultado: sem nota nem comentário no e-mail", !/média|nota|%/.test(email(ex("pcm", "resultado")).texto) && email(ex("pcm", "resultado")).texto.includes("sem identificar quem respondeu"));
  ok("resultado da PCM: de quem é a equipe", email(ex("pcm", "resultado")).assunto === "PCM de dezembro de 2026: resultado da sua equipe");
  ok("o bloqueio só é dito quando vale", email(ex("pcm", "abertura")).texto.includes("exige a resposta") && !email(com(ex("pcm", "abertura"), { bloqueia: false })).texto.includes("exige"));
  ok("atraso: a frase diz que o prazo terminou", email(ex("reporte", "atraso")).texto.includes("O prazo terminou. Falta o envio do seu reporte."));
  ok("atraso: até quando ainda é aceito", email(ex("pcm", "atraso")).texto.includes("Aceito até: domingo, 17 de janeiro, às 23h59"));
  ok("atraso sem fim do período: a linha sai", !email(com(ex("pcm", "atraso"), { fecha_em: null })).texto.includes("Aceito até"));
  ok("último dia: a hora no assunto", email(ex("perma", "ultimo_dia")).assunto === "PERMA 2026/2: último dia, até 23h59");
  ok("prazo próprio: o link separado", email(ex("reporte", "prazo")).link.endsWith("#/acompanhamento/link/exemplo"));
  ok("recadastro sem prazo: sem linha vazia", !email(com(ex("recadastro", "abertura"), { prazo: null })).texto.includes("Prazo:"));
  ok("título próprio da rodada", email(com(ex("pcm", "abertura"), { titulo: "Especial" })).assunto.startsWith("PCM Especial: responda até"));
  ok("o teste se identifica", email({ ...ex("pcm", "abertura"), teste: true }).assunto.startsWith("[Teste] "));
  ok("o que a pessoa digitou é escapado", !email(com(ex("pcm", "abertura"), { titulo: "<b>x</b>" })).html.includes("<b>x</b>"));
  ok("sem nome, ainda cumprimenta", email({ ...ex("pcm", "abertura"), para_nome: "" }).texto.includes("Olá."));
}
{ /* as amostras que a gestão mostra são as de agora */
  let velhas = ""; for (const [n, c] of amostras()) { try { if (readFileSync(new URL(n, pastaAmostras), "utf8") !== c) velhas += n + " "; } catch { velhas += n + " "; } }
  ok("mailer/acompanhamento em dia", !velhas, `${velhas}: rode node --experimental-strip-types amostras-acompanhamento.ts`);
}
ok("momentos sem repetição", new Set(MOMENTOS).size === MOMENTOS.length);
console.log(falhas ? `\n${falhas} FALHAS` : "\ntudo certo"); process.exit(falhas ? 1 : 0);
