# studio-instagram

A Edge Function do Studio: a conta do Instagram da equipe pela API da Meta
(conectar, ler os números, publicar na hora marcada) e o Figma ("Puxar do
Figma"). O cabeçalho de `index.ts` descreve as ações e quem pode chamar cada uma.

## Origem deste arquivo

Esta função estava publicada no projeto do SOMA (versão 1, de 1º de dezembro
de 2026) sem o código em nenhum repositório. O `index.ts` daqui foi
**recuperado do que estava no ar**, sem mudança, em 16 de dezembro de 2026,
para que a próxima publicação parta do mesmo texto. As migrações que ela
usa (`studio-1.1.0` a `studio-1.6.0`) foram aplicadas no banco, mas os
arquivos delas também não estão neste repositório. Se o Studio passar a
ter repositório próprio, a função e as migrações vão para lá.

## Publicar

- Verificação de JWT **ligada** (`verify_jwt = true`). O relógio do banco
  (`studio_ig_chamar()`, nas tarefas `studio-ig-diario`,
  `studio-ig-recentes`, `studio-ig-token` e `studio-ig-publicar`) manda o
  cabeçalho `x-studio-cron` junto com um JWT de serviço. A tela manda o
  JWT de quem está logado.
- Arquivo único: cole `index.ts` no editor do painel ou publique com
  `supabase functions deploy studio-instagram`.
- Segredos: nenhum além dos que o Supabase injeta. `IG_GRAPH_VERSAO` é
  opcional (padrão `v26.0`). Os tokens da Meta e do Figma ficam no Vault.
