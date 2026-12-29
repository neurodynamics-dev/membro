# mcp — o SOMA como conector do Muse (e de outros assistentes)

Um servidor MCP remoto: a pessoa adiciona o SOMA como **conector personalizado**
no Muse, da Meta (ou em qualquer cliente MCP com OAuth: Claude, ChatGPT,
Cursor…), entra com a conta da NeuroDynamics, aprova o acesso, e o assistente
passa a responder com os dados do SOMA que **ela** vê no portal, e a fazer o
que a gestão liberou, com a permissão **dela**. É o **único conector do SOMA**:
um endereço, uma lista de ferramentas. A skill `neurodynamics` usa este mesmo.

```
Muse ──(1) POST /functions/v1/mcp sem token──▶ mcp: 401 + WWW-Authenticate
     ──(2) lê os metadados do recurso ───────▶ mcp: "o login é o Supabase Auth"
     ──(3) registra o cliente e abre o login ─▶ Supabase Auth (OAuth 2.1, DCR)
                                               └▶ membro.neurodynamics.dev/oauth/consent/
                                                  (entra, vê o pedido, Permitir)
     ◀─(4) código → token de acesso (1 h, com refresh) ── Supabase Auth
     ──(5) tools/call com o token ───────────▶ mcp ──▶ PostgREST com o MESMO token
                                                      (RLS e conta_ativa valem)
```

## O que o assistente consegue fazer

São 45 ferramentas, 10 delas só na lista de quem pode usar (Studio, mesa
editorial, quem tem liderados e NRO_LEADERSHIP). A lista é a da gestão: um teste falha se entrar uma
ferramenta que não está nela. Toda escrita chama a **mesma função do banco que o portal
chama**, com o token da pessoa: o assistente não pode nada que ela não possa.

### Ler

| Ferramenta | O que devolve | De onde vem |
| --- | --- | --- |
| `quem_sou_eu` | nome, registro, cargo, papéis, gestor, a data de hoje, se é membro ativo, se pode criar peças e ter rascunho de e-mail | `portal_registro_atual`, `papeis_atuais`, `membros`, `email_rascunho_pode`, `studio_pode_acessar` |
| `minhas_tarefas` | as abertas em que a pessoa é responsável ou incluída, por prazo | `atividades` (o mesmo filtro do card do início) |
| `buscar_tarefas` | tarefas dos quadros visíveis, por texto, status, responsável, prazo | `atividades` |
| `tarefa` | um cartão pelo código (ORT-14), com checklists e os últimos comentários (com ids) | `atividades`, `atividade_checklists`, `atividade_comentarios` |
| `quadros` | os quadros, com a sigla e o nível da pessoa em cada um | `grupos_visiveis` |
| `agenda` | a agenda do portal numa janela de até 62 dias, com `evento_id` | `agenda_itens()` |
| `evento` | um evento: convidados e respostas, a resposta da pessoa, se ela pode editar | `agenda_evento()` |
| `notificacoes` | as notificações da própria pessoa | `notificacoes` (filtrado pelo registro dela) |
| `meus_checkins` | os check-ins da própria pessoa por dia, até 60 dias, e a sequência | `presencas` (filtrado pelo registro dela), `labbio_placar()` |
| `quem_no_labbio` | quem fez check-in no LABBIO nas últimas 4 horas e quem planeja ir (hoje até 14 dias): intervalos marcados e confirmados nos eventos com sala | `presencas`, `status_membro`, `agenda_ausencias` (só `no_lab`, sem a observação), `agenda_itens()`, `evento_participantes` |
| `minhas_reunioes_gerais` | as reuniões gerais, com a presença, a falta e o prazo da justificativa dela | `reunioes_minhas()` (3.2.0) |
| `colegas` | a equipe com cargo, grupos, gestor e **e-mail institucional** | `membros` |

### Escrever

| Ferramenta | O que faz | Função do banco |
| --- | --- | --- |
| `criar_tarefa` | cria um cartão (responsável: a pessoa, ou quem ela disser) | `atividade_criar` |
| `editar_tarefa` | só a **descrição** e o **status** | `atividade_editar` |
| `comentar_tarefa` | comenta, com menções | `atividade_comentar` |
| `criar_evento` | evento, com pessoas, grupos, externos, recorrência | `agenda_evento_salvar` |
| `responder_convite` | vou, talvez, não | `agenda_responder` |
| `justificar_ausencia` | a justificativa da própria pessoa para uma reunião geral | `reuniao_justificar` (3.2.0) |

Saíram na 1.3.0, por não estarem na lista da gestão: ausências, marcos, status do
dia, placar, editar e cancelar evento, checklist, bandeira e
seguir atividade, editar e excluir comentário, marcar notificação como lida, a arte
antiga e o envio de e-mail. O código está no histórico do git (1.1.0).

Pelo conector, evento novo fica nos **próximos 30 dias**, a série
também (`conferirJanela`). É regra desta função, não do banco: no portal nada muda.

### Trackers: o cartão na conversa

`gerar_tracker`, `atualizar_tracker`, `ler_tracker` e `meus_trackers`. Cinco tipos
(ticket, prazo, checklist, agenda, status), preenchidos à mão ou a partir de um
`evento_id`, de um `tarefa_codigo` ou de um `protocolo`. `evento`, `solicitacao` e
`abrir_solicitacao` também respondem com o cartão.

O desenho e os dados moram em `cartao.ts`, um renderizador só, com três saídas:

| Assistente | O que recebe |
| --- | --- |
| Com **MCP Apps** (Claude, ChatGPT) | o recurso `ui://soma/cartao-1.html`, com botões que chamam `atualizar_tracker` e `responder_convite` |
| Que mostra HTML no chat | os dados e as cores em `structuredContent` (`visual`), para desenhar, ou a página pronta com `html: true` |
| Só texto | a legenda, com título, data e link |

Mudou o desenho de um jeito que a página em cache não serve mais? Suba o número em
`URI_CARTAO`. O tracker é da pessoa e fica privado. Só `compartilhar: true` guarda
o PNG no bucket público `conector-trackers`, na pasta dela, e devolve o link.

### Solicitações, treinamentos, reporte e publicações

| Ferramenta | O que faz | Função do banco |
| --- | --- | --- |
| `catalogo_solicitacoes` | os serviços e os campos; com `buscar`, sistemas, repositórios, pastas e grupos | `servicos_lista`, `sistemas_lista`, `itens_de_acesso` |
| `previa_solicitacao`, `abrir_solicitacao` | quem decide e o prazo; abre e devolve o protocolo | `pedido_previa`, `pedido_abrir` |
| `minhas_solicitacoes`, `solicitacao` | a lista e o acompanhamento por etapas | `pedidos_meus`, `pedido_ver` |
| `comentar_solicitacao`, `responder_solicitacao` | escreve na solicitação | `pedido_comentar`, `pedido_responder` |
| `meus_treinamentos`, `criar_treinamento`, `enviar_treinamento` | o rascunho e o envio para a revisão; publicar é de quem gere | `treinamento_proposta_*` (3.2.0) |
| `reporte_semanal`, `preencher_reporte`, `enviar_reporte` | só quem tem liderados | `reporte_meu`, `reporte_salvar`, `reporte_enviar` |
| `cronograma_publicacoes`, `criar_publicacao` | só quem entra no Studio | `studio_publicacoes` (RLS), `studio_publicacao_salvar` |
| `publicacoes_feed`, `escrever_publicacao` | histórias e reportagens, com as fontes, para a mesa editorial; mesa, Studio e quem tem liderados | `feed_propostas`, `feed_proposta_salvar` (3.2.0) |
| `guia_da_marca`, `buscar_fotos` | o guia em vigor (`marca/skill/marca.md`) e as fotos aprovadas, com crédito | `fotos_banco_publico` |
| `gerar_peca` | PNG na marca de dezembro, em 7 formatos; só quem entra no Studio | bucket `conector-artes` |

- **Aprovar, conceder e cancelar solicitação não têm ferramenta.** O banco só
  aceita esses atos de uma pessoa no portal (`ato_humano()`, `acesso_barrado()`).
- **Ouvidoria** só devolve o link: pelo conector ela deixaria de ser anônima.
- **Reporte com sinalização** só vai com `sinalizados`, a lista exata das pessoas
  que quem lidera confirmou. Sem ela, a ferramenta recusa e diz o que a sinalização
  causa: ocorrência na ficha, aviso à pessoa, talvez acompanhamento ou desligamento.
- **Feed: o assistente escreve, a mesa publica.** Um gatilho em `feed_itens` recusa
  publicação vinda de conector, por qualquer função.
- O reporte leva avaliações de pessoas para o serviço do assistente. Só quem as
  escreve chega a elas, e a descrição da ferramenta pede para não repeti-las.

### E-mail: só o rascunho, só NRO_LEADERSHIP

`rascunho_email` cria e edita; `rascunhos_email` lê. O rascunho, no modelo do Full
mailer, fica em `email_rascunhos` e aparece na **Caixa** da pessoa, em
`#/caixa/email/<id>`. Só ela envia, lá. Quem garante é o banco, não esta função:

- `email_rascunho_enviar` é ato humano: recusa qualquer token de conector e a versão
  que não é a que a pessoa viu na tela;
- um gatilho em `email_programados` recusa conector por qualquer outro caminho,
  inclusive o `email_aviso_enviar` da 2.43.0.

### Check-ins e reuniões gerais: só os próprios

`presencas` é aberta à equipe no portal, então o filtro pelo registro da pessoa é
desta função. A justificativa pode falar de saúde: só o Pessoal lê e decide, e o
assistente não recebe a de mais ninguém. O texto passa pelo serviço do assistente.

### Avisos e resumo

O que chega é o importante: tudo, menos mudança de etapa, comentário de atividade,
resposta a convite e retorno de bugs (`conector_aviso_importante`). Acompanhamento e
ocorrência chegam sem o conteúdo, só com o link (`conector_aviso_reservado`).

| Assistente | Como chega |
| --- | --- |
| Com **MCP Events** por webhook (ChatGPT) | sozinho: a pessoa pede para acompanhar `aviso.novo` ou `resumo.pronto`; `events/subscribe` verifica o endereço, e a fila da `notificar-email` manda, assinado, com até seis tentativas |
| Os outros (Claude na web e no computador, Muse) | junto da próxima resposta (`conector_avisos_colher`), até cinco por vez, uma vez cada |

O **resumo** vem desligado. A pessoa liga em Conta, Segurança, por `ajustar_avisos`
ou ao acompanhar `resumo.pronto`. `resumo` monta um na hora, e serve a uma tarefa
agendada no próprio assistente. O endereço do webhook tem de ser https, com nome e
IP públicos; `gancho.ts` é igual aqui e na `notificar-email`, e o teste confere.

### Marca: o que a skill usa

`quem_sou_eu`, `guia_da_marca`, `buscar_fotos`, `gerar_peca` e a agenda. As três da
marca exigem membro com registro e status "Ativo" ou "Em pausa / avaliação", mais
estreito que `conta_ativa()`. O que roda no assistente (apresentação, documento e
vídeo) não passa por aqui: ali a checagem é instrução da skill, não trava do servidor.

`marca/skill/` é gerado no `brand`, com `python3 scripts/empacotar-skill.py`. Não
edite aqui. **Publique o portal antes da função:** ela lê o guia e as letras de lá.

### O que não sai, de propósito

E-mail pessoal e telefone dos colegas, mesmo que a pessoa os veja no portal. O
que o conector lê vai para o serviço do assistente (a Meta, no caso do Muse); o
e-mail institucional é de trabalho, o pessoal e o telefone são dados pessoais
de quem não autorizou nada (LGPD). Para mudar isso, é uma linha em
`COLUNAS_MEMBRO` e uma conversa antes. Também não há ferramenta genérica de
tabela: o assistente só chega ao que uma ferramenta expõe, e cada uma lê com o
RLS da pessoa (ocorrências, solicitações e avaliações de outras pessoas ficam
fechadas como no portal).

## Segurança

- **A regra é do banco.** Não há chave de serviço aqui: toda leitura e escrita
  vai ao PostgREST com o token da pessoa, e o RLS de cada tabela e as regras de
  cada função decidem. Quem não vê um quadro no portal não vê pelo Muse; quem
  não pode criar evento no portal não cria pelo Muse.
- **Fica o rastro.** A migração 2.43.0 marca cada linha escrita pelo conector
  com `via_conector` (o nome do cliente OAuth, ex.: *Muse*) e a hora. O portal
  mostra "via Muse" no histórico e nos comentários do cartão e no rodapé do
  evento. Uma edição depois, no portal, limpa a marca.
- **Limites por pessoa, por hora, só pelo conector:** 30 cartões, 60
  comentários, 300 mudanças de cartão, 20 eventos (uma série conta uma vez),
  20 rascunhos de e-mail; até 30 convidados da equipe e 10 de fora
  por evento. Passou, o banco recusa e a mensagem chega à pessoa. Pelo portal
  nada muda.
- **E-mail e peças:** o banco confere `email_rascunho_pode()` e
  `studio_pode_acessar()`; a função só pergunta antes para dar uma mensagem
  clara. O bucket `conector-artes` tem leitura pública (o link precisa abrir
  no WhatsApp); cada arquivo tem nome aleatório e é só a arte, feita para
  circular.
- **60 dias por conexão** (`conector_prazo()`), contados da sessão do Supabase.
  Depois, `conta_ativa()` e `api_pre_request()` recusam o token no banco inteiro,
  a sessão e a autorização são apagadas e esta função responde 401. Um aviso sai
  sete dias antes. O prazo vale também para as conexões que já existem.
- **Só leitura, por assistente.** `api_pre_request()` abre a transação como read
  only: nenhuma função do banco grava, e o Storage recusa. As ferramentas de
  escrita somem da lista. Só a pessoa muda, no portal.
- **Saiu da equipe, saiu do assistente.** Mudar o status ou bloquear a conta apaga a
  sessão, a autorização e os avisos (`sessoes_apagar`), e `conector_rotina()`
  confere a cada 15 minutos.
- **Conta bloqueada não entra.** Antes de qualquer coisa a função pergunta
  `conector_estado()`: desligado, egresso, sob demanda, a conta do quiosque e o
  gestor externo do LABBIO recebem 403. A página de consentimento nem oferece
  o botão de permitir.
- **O token é conferido no Auth** (`/auth/v1/user`) a cada pedido: token
  revogado ou vencido recebe 401 e o cliente refaz o login.
- **Revogar:** em `membro.neurodynamics.dev/oauth/consent/` (sem parâmetros)
  a pessoa vê os conectores que autorizou e revoga cada um. O admin revoga
  qualquer um em Authentication › OAuth Apps.
- **Saber de onde veio o pedido:** o token de um conector traz o claim
  `client_id` (`conector_atual()` no banco). Se um dia uma tabela precisar
  ficar fora dos conectores, a política é `public.conector_atual() is null`.

## Publicar

### 0. Aplicar a migração

`db/2.43.0_conectores.sql` no SQL Editor: o rastro, os limites, o
`email_aviso_enviar` e o bucket das artes. Depois da 3.1.0,
`db/3.2.0_1_conector_trackers_e_treinamentos.sql`: a tabela `trackers`, o bucket
`conector-trackers` e as propostas de treinamento; a `_2`, o rascunho de e-mail; a
`_3`, a justificativa; a `_4`, o feed; e a `_5`, a conexão e os avisos, que pede também
a nova publicação da `notificar-email`. Sem elas, só essas ferramentas falham. Sem a 2.43.0, as leituras funcionam, as
escritas funcionam sem rastro nem limite, e as peças ficam desligadas.

### 1. Ligar o servidor OAuth do Supabase Auth (uma vez)

No painel do projeto `rxzmkyjttzzpwtodqkve`:

1. **Authentication › OAuth Server**: ligar o servidor OAuth 2.1.
2. No mesmo lugar, **Allow Dynamic OAuth Apps** (registro dinâmico): é assim
   que o Muse se registra sozinho. (O Muse volta por
   `https://agent.meta.ai/api/hatch/oauth/callback`.)
3. **Authorization Path**: `/oauth/consent/`. O Supabase junta esse caminho à
   **Site URL** (Authentication › URL Configuration). A página mora no portal,
   então a Site URL precisa ser `https://membro.neurodynamics.dev`. Se ela
   for outro domínio, confira antes de trocar: a Site URL também é o destino
   padrão dos e-mails de confirmação e de senha.

O servidor OAuth do Supabase está em beta (todos os planos, sem custo à parte).

### 2. Publicar a função

Pelo painel: Edge Functions › *Deploy a new function* › **via editor**, nome
`mcp`, com **três arquivos**, `index.ts`, `cartao.ts` e `gancho.ts`, Deploy. Depois, em Details, **desligar
"Enforce JWT verification"**: a descoberta do OAuth chega sem token e precisa
do 401 desta função, não do gateway. A função confere o token ela mesma.

Pelo CLI: `supabase functions deploy mcp --no-verify-jwt`.

A primeira publicação (16/12/2026) foi feita de outro jeito: um `index.ts`
de uma linha que importa este arquivo do GitHub **fixado num commit**
(`raw.githubusercontent.com/neurodynamics-dev/membro/<commit>/supabase/functions/mcp/index.ts`).
O Supabase empacota o import no deploy, então nada é buscado depois e o
código não muda sozinho (os outros dois arquivos vêm do mesmo commit). Para atualizar,
troque o commit ou suba os três arquivos, como acima.

`SUPABASE_URL` e `SUPABASE_ANON_KEY` já vêm do Supabase; não há segredo para
configurar.

### 3. Conectar no Muse

Settings › Connectors › **Add custom connector**, endereço:

```
https://rxzmkyjttzzpwtodqkve.supabase.co/functions/v1/mcp
```

O Muse abre o login do SOMA; depois de *Permitir acesso*, as ferramentas
aparecem no conector. Vale o mesmo endereço no Claude (Settings › Connectors),
no ChatGPT e em outros clientes MCP.

**Agente com nome** (db/3.3.0): cada pessoa cria os seus em Acessos, Agentes, e
cada um tem o próprio endereço, `.../functions/v1/mcp/a/<chave>`. Quem entra por
ele recebe o nome, a finalidade e as instruções do agente, e o que grava sai
assinado com o nome dele. A chave não é segredo: só entra quem criou o agente.

> O suporte do Muse a conectores MCP personalizados com OAuth vem de relatos
> de quem já integrou; a Meta ainda não documentou o recurso. Se o Muse mudar
> o fluxo, a função continua servindo os outros clientes.

## Testar

```bash
node --experimental-strip-types supabase/functions/mcp/mcp.test.ts
```

```bash
node testes/oauth-consentimento.mjs
```

O primeiro é o servidor, sem rede (299 conferências: descoberta, 401, conta
bloqueada, o protocolo, cada ferramenta com os campos que manda ao banco, que
toda leitura e escrita vai com o token da pessoa, os limites, a lista
fechada de ferramentas e o rascunho de e-mail que nunca vira envio). O segundo é a página de consentimento no Chromium, com o
portal servido em `localhost:8765`.

Para ver na mão, depois de publicar:

```bash
curl -i https://rxzmkyjttzzpwtodqkve.supabase.co/functions/v1/mcp/.well-known/oauth-protected-resource
```

```bash
npx @modelcontextprotocol/inspector
```

(no Inspector: Transport *Streamable HTTP*, o endereço acima, e *Open Auth
Settings* › *Quick OAuth Flow*).

## Como funciona por dentro

- **Protocolo:** MCP sobre Streamable HTTP, sem estado e sem sessão: cada
  `POST` é um JSON-RPC (ou um lote) e a resposta é JSON. `GET` e `DELETE`
  respondem 405, como a especificação prevê para quem não abre stream.
  Versões aceitas: 2025-11-25, 2025-06-18, 2025-03-26 e 2024-11-05.
- **Descoberta (RFC 9728):** os metadados ficam em
  `/functions/v1/mcp/.well-known/oauth-protected-resource`, e o 401 aponta
  para eles no `WWW-Authenticate`. O servidor de autorização é
  `https://rxzmkyjttzzpwtodqkve.supabase.co/auth/v1`, que o próprio Supabase
  descreve em `/.well-known/oauth-authorization-server/auth/v1`.
- **Ferramenta nova:** uma entrada em `FERRAMENTAS_LEITURA`,
  `FERRAMENTAS_ESCRITA` ou na lista do assunto (nome, descrição, schema, `anotacoes` e `rodar`),
  com `ler()`, `rpc()` ou `chamar()`, que já levam o token da pessoa;
  `chamar()` transforma o `{status: …}` das funções do banco em mensagem.
  Escrita passa por uma função do banco com validação (ou por uma tabela com
  RLS), com `readOnlyHint: false`, e a tabela ganha o gatilho
  `conector_marcar` (e `conector_limite`, se precisar) na migração. Mude também
  a lista da página de consentimento. `quando` esconde da lista de quem não pode
  usar (o banco continua decidindo); `cartao: true` faz o resultado aparecer como
  cartão, com `ComCartao`.
- **A arte no Deno:** `import("npm:@resvg/resvg-wasm@2.6.2")` dentro da
  função, com o `.wasm` do jsDelivr. Os testes trocam o motor por um falso
  (`definirMotorArte`).
