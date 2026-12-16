# mcp — o SOMA como conector do Muse (e de outros assistentes)

Um servidor MCP remoto: a pessoa adiciona o SOMA como **conector personalizado**
no Muse, da Meta (ou em qualquer cliente MCP com OAuth: Claude, ChatGPT,
Cursor…), entra com a conta da NeuroDynamics, aprova o acesso, e o assistente
passa a responder com os dados do SOMA que **ela** vê no portal.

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

Só ler. Nenhuma ferramenta cria, muda ou apaga.

| Ferramenta | O que devolve | De onde vem |
| --- | --- | --- |
| `quem_sou_eu` | nome, registro, cargo, papéis, gestor, a data de hoje | `portal_registro_atual`, `papeis_atuais`, `membros` |
| `minhas_tarefas` | as abertas em que a pessoa é responsável ou incluída, por prazo | `atividades` (o mesmo filtro do card do início) |
| `buscar_tarefas` | tarefas dos quadros visíveis, por texto, status, responsável, prazo | `atividades` |
| `tarefa` | um cartão pelo código (ORT-14), com os últimos comentários | `atividades`, `atividade_comentarios` |
| `agenda` | a agenda do portal numa janela de até 62 dias; `so_meus` opcional | `agenda_itens()` |
| `quem_esta_no_lab` | check-ins das últimas 4 h e o status do dia | `presencas`, `status_membro` |
| `placar_labbio` | ranking do mês e sequências | `labbio_placar()` |
| `colegas` | a equipe com cargo, grupos, gestor e **e-mail institucional** | `membros` |

**O que não sai, de propósito:** e-mail pessoal e telefone dos colegas, mesmo
que a pessoa os veja no portal. O que o conector lê vai para o serviço do
assistente (a Meta, no caso do Muse); o e-mail institucional é de trabalho, o
pessoal e o telefone são dados pessoais de quem não autorizou nada (LGPD).
Para mudar isso, é uma linha em `COLUNAS_MEMBRO` e uma conversa antes.

## Segurança

- **A regra é do banco.** Não há chave de serviço aqui: toda leitura vai ao
  PostgREST com o token da pessoa, e o RLS de cada tabela decide. Quem não vê
  um quadro no portal não vê pelo Muse.
- **Conta bloqueada não entra.** Antes de qualquer coisa a função pergunta
  `conta_ativa()`: desligado, egresso, sob demanda, a conta do quiosque e o
  gestor externo do LABBIO recebem 403. A página de consentimento nem oferece
  o botão de permitir.
- **O token é conferido no Auth** (`/auth/v1/user`) a cada pedido: token
  revogado ou vencido recebe 401 e o cliente refaz o login.
- **Revogar:** em `membro.neurodynamics.dev/oauth/consent/` (sem parâmetros)
  a pessoa vê os conectores que autorizou e revoga cada um. O admin revoga
  qualquer um em Authentication › OAuth Apps.
- **Saber de onde veio a leitura:** o token de um conector traz o claim
  `client_id`. Se um dia uma tabela precisar ficar fora dos conectores, a
  política é `(auth.jwt() ->> 'client_id') is null`.

## Publicar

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
`mcp`, colar o `index.ts` inteiro, Deploy. Depois, em Details, **desligar
"Enforce JWT verification"**: a descoberta do OAuth chega sem token e precisa
do 401 desta função, não do gateway. A função confere o token ela mesma.

Pelo CLI: `supabase functions deploy mcp --no-verify-jwt`.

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

O primeiro é o servidor, sem rede (64 conferências: descoberta, 401, conta
bloqueada, o protocolo e cada ferramenta, incluindo que toda leitura vai com
o token da pessoa). O segundo é a página de consentimento no Chromium, com o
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
- **Ferramenta nova:** uma entrada em `FERRAMENTAS` (nome, descrição, schema
  e `rodar`), lendo com `ler()` ou `rpc()`, que já levam o token da pessoa. Se
  for de escrita, tire o `readOnlyHint` dela (hoje todas herdam
  `SO_LEITURA`), confirme que a escrita passa por uma função do banco com
  validação, e mude o texto da página de consentimento, que promete leitura.
