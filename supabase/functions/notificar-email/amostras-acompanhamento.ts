/* Regrava as amostras dos e-mails das ferramentas, que a gestão de cada uma
   mostra (mailer/acompanhamento/<ferramenta>-<momento>.html):
     node --experimental-strip-types amostras-acompanhamento.ts
   Rode a cada mudança em acompanhamento.ts ou em marca.ts. Não vai à função. */
import { mkdirSync, writeFileSync } from "node:fs";
import { acompanhamentoEmail, exemploAcompanhamento, FERRAMENTAS, momentosDe } from "./acompanhamento.ts";
export const PORTAL_AMOSTRA = "https://membro.neurodynamics.dev", AGORA_AMOSTRA = Date.UTC(2027, 0, 11, 11, 0);
export const pastaAmostras = new URL("../../../mailer/acompanhamento/", import.meta.url);
export const amostras = (): [string, string][] => [
  ...FERRAMENTAS.flatMap((f) => momentosDe(f).map((t): [string, string] => [`${f}-${t}.html`, acompanhamentoEmail(exemploAcompanhamento(f, t), PORTAL_AMOSTRA, AGORA_AMOSTRA).html + "\n"])),
  ["assuntos.json", JSON.stringify(Object.fromEntries(FERRAMENTAS.map((f) => [f, Object.fromEntries(momentosDe(f).map((t) => [t, acompanhamentoEmail(exemploAcompanhamento(f, t), PORTAL_AMOSTRA).assunto]))])), null, 1) + "\n"],
];
if (process.argv[1]?.endsWith("amostras-acompanhamento.ts")) {
  mkdirSync(pastaAmostras, { recursive: true });
  for (const [n, c] of amostras()) writeFileSync(new URL(n, pastaAmostras), c);
  console.log(`${amostras().length} arquivos`);
}
