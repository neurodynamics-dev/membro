# mcp — o SOMA como conector do Muse (e de outros assistentes)

Um servidor MCP remoto: a pessoa adiciona o SOMA como **conector personalizado**
no Muse, da Meta (ou em qualquer cliente MCP com OAuth: Claude, ChatGPT,
Cursor…), entra com a conta da NeuroDynamics, aprova o acesso, e o assistente
passa a responder com os dados do SOMA que **ela** vê no portal, e a fazer o
que **ela** faz no portal: criar e atribuir tarefas, marcar eventos, responder
convites. A Liderança também manda avisos por e-mail, e quem entra no Studio
gera artes de convite e comunicado para os grupos de WhatsApp.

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

São 32 ferramentas. Toda escrita chama a **mesma função do banco que o portal
chama**, com o token da pessoa: o assistente não pode nada que ela não possa.

### Ler

| Ferramenta | O que devolve | De onde vem |
| --- | --- | --- |
| `quem_sou_eu` | nome, registro, cargo, papéis, gestor, a data de hoje, e se pode mandar e-mail e gerar arte | `portal_registro_atual`, `papeis_atuais`, `membros`, `email_aviso_pode`, `studio_pode_acessar` |
| `minhas_tarefas` | as abertas em que a pessoa é responsável ou incluída, por prazo | `atividades` (o mesmo filtro do card do início) |
| `buscar_tarefas` | tarefas dos quadros visíveis, por texto, status, responsável, prazo | `atividades` |
| `tarefa` | um cartão pelo código (ORT-14), com checklists e os últimos comentários (com ids) | `atividades`, `atividade_checklists`, `atividade_comentarios` |
| `quadros` | os quadros, com a sigla e o nível da pessoa em cada um | `grupos_visiveis` |
| `agenda` | a agenda do portal numa janela de até 62 dias, com `evento_id`, `marco_id` e `ausencia_id` | `agenda_itens()` |
| `evento` | um evento: convidados e respostas, a resposta da pessoa, se ela pode editar | `agenda_evento()` |
| `notificacoes` | as notificações da própria pessoa | `notificacoes` (filtrado pelo registro dela) |
| `quem_esta_no_lab` | check-ins das últimas 4 h e o status do dia | `presencas`, `status_membro` |
| `placar_labbio` | ranking do mês e sequências | `labbio_placar()` |
| `colegas` | a equipe com cargo, grupos, gestor e **e-mail institucional** | `membros` |

### Escrever

| Ferramenta | O que faz | Função do banco |
| --- | --- | --- |
| `criar_tarefa` | cria um cartão (responsável: a pessoa, ou quem ela disser) | `atividade_criar` |
| `editar_tarefa` | status, prazo, responsável, pessoas, etiquetas, arquivar… só o que vier | `atividade_editar` |
| `comentar_tarefa`, `editar_comentario`, `excluir_comentario` | comentários, com menções | `atividade_comentar`, `atividade_comentario_editar`, `atividade_comentario_excluir` |
| `checklist_tarefa` | listas e itens (criar, renomear, marcar, apagar) | `atividade_checklist` |
| `sinalizar_tarefa`, `seguir_tarefa` | bandeira de atenção; seguir o cartão | `atividade_sinalizar`, `atividade_seguir` |
| `criar_evento`, `editar_evento`, `cancelar_evento` | eventos, com pessoas, grupos, externos, recorrência | `agenda_evento_salvar`, `agenda_evento_excluir` |
| `responder_convite` | vou, talvez, não | `agenda_responder` |
| `salvar_marco`, `remover_marco` | marcos (pessoais; os da equipe, só o Pessoal) | `agenda_marco_salvar`, `agenda_marco_remover` |
| `salvar_ausencia`, `remover_ausencia` | ausência, remoto, no LABBIO | `agenda_ausencia_salvar`; `agenda_ausencias` (RLS) |
| `definir_status_do_dia`, `limpar_status_do_dia` | onde a pessoa está, não perturbe | `status_membro` (RLS) |
| `marcar_notificacoes_lidas` | as dadas, ou todas | `notificacoes_marcar_lidas` |

### E-mail: só Liderança

`enviar_email` manda agora um aviso no **modelo do Full mailer** (o mesmo
`construirMailerHTML` do portal, montado aqui), assinado por uma área (P&D,
Clínica, Pessoal, RI, Marketing, Leadership), para a equipe toda, grupos ou
pessoas. Vai para a fila `email_programados`, que a função de envio programado
já despacha, trocando `{{primeiro_nome}}` por pessoa. Quem pode é o banco que
decide: `email_aviso_enviar` exige `email_aviso_pode()`, papel `lideranca` ou
`admin` (o Depto. de Pessoal, de propósito, não).

### Arte: só quem entra no Studio

`gerar_arte` desenha um convite ou comunicado **quadrado (1080×1080)** para os
grupos de WhatsApp, na linha da marca: a NeuroDynamics no topo (e, se pedir, o
divisor e a **lab·bio**), o olho em Instrument Serif itálico (*Convite*,
*Comunicado*…), o título em Instrument Serif, o fio curto, a tabela de
informações (rótulo e valor, até 6 linhas) e a nota. Cor de fundo: `cortex`,
`neuron`, `retina` ou `dendrito`. Com `evento_id`, preenche título, quando,
horário e onde a partir do evento. Devolve a imagem, um link dela e a legenda
pronta para o WhatsApp.

| Comunicado, `retina`, com a lab·bio | Convite, `dendrito` |
| --- | --- |
| ![](exemplos/comunicado-retina-labbio.png) | ![](exemplos/convite-dendrito.png) |

O SVG é montado em `svgArte()` e vira PNG no
[resvg](https://github.com/thx/resvg-js) (WebAssembly), com as fontes da marca
(Archivo e Instrument Serif, do Google Fonts) e as logos do portal
(`studio/nro-imagotipo-branco.png`, `studio/labbio-curto.png`). A primeira arte
de uma instância leva ~1 s (carrega o motor); as seguintes, ~60 ms. O PNG vai
para o bucket `conector-artes`, na pasta da pessoa, **com o token dela**: a
política do bucket exige `studio_pode_acessar()`, então quem não entra no
Studio não grava arte nem pela API.

### O que não sai, de propósito

E-mail pessoal e telefone dos colegas, mesmo que a pessoa os veja no portal. O
que o conector lê vai para o serviço do assistente (a Meta, no caso do Muse); o
e-mail institucional é de trabalho, o pessoal e o telefone são dados pessoais
de quem não autorizou nada (LGPD). Para mudar isso, é uma linha em
`COLUNAS_MEMBRO` e uma conversa antes. Também não há ferramenta genérica de
tabela: o assistente só chega ao que uma ferramenta expõe, e cada uma lê com o
RLS da pessoa (ocorrências, solicitações e avaliações de outras pessoas ficam
fechadas como no portal).

## O perfil marca: o conector da skill de IA

```
https://rxzmkyjttzzpwtodqkve.supabase.co/functions/v1/mcp/marca
```

A mesma função e o mesmo login, com 11 ferramentas em vez de 32. É o conector
da skill `neurodynamics` (repositório `brand`, `_skill/`), que a pessoa baixa em
Marca › Skill de IA.

| Ferramenta | O que faz | Quem |
| --- | --- | --- |
| `verificar_acesso` | diz se a conta é de membro ativo e se pode criar | qualquer conta |
| `guia_da_marca` | o guia em vigor, lido de `marca/skill/marca.md` | membro ativo |
| `buscar_fotos` | o banco de imagens aprovado, com crédito e prévia | membro ativo |
| `gerar_peca` | PNG na marca, em 7 formatos, com ou sem foto do banco | membro ativo com acesso ao Studio |
| `agenda`, `evento`, `criar_evento`, `editar_evento`, `cancelar_evento`, `responder_convite`, `colegas` | as mesmas do perfil completo | membro ativo |

- **Membro ativo** é ter registro e status "Ativo" ou "Em pausa / avaliação". É
  mais estreito que `conta_ativa()`, que deixa passar conta sem registro.
- **O perfil limita as ferramentas, não o token.** O token é o mesmo do perfil
  completo, e a página de consentimento lista o que um conector alcança em geral,
  porque ela não sabe qual endereço foi pedido.
- **A única escrita no SOMA é a agenda.** `gerar_peca` guarda o PNG em
  `conector-artes`, com link público, como `gerar_arte`.
- **O que roda no assistente** (apresentação, documento e vídeo) não passa por
  aqui: ali a checagem de membro é instrução da skill, não trava do servidor.

`marca/skill/` é gerado no `brand`, com `python3 scripts/empacotar-skill.py`. Não
edite aqui. **Publique o portal antes da função:** ela lê o guia e as letras de lá.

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
  20 marcos e ausências, 5 e-mails; até 30 convidados da equipe e 10 de fora
  por evento. Passou, o banco recusa e a mensagem chega à pessoa. Pelo portal
  nada muda.
- **E-mail e arte:** o banco confere `email_aviso_pode()` e
  `studio_pode_acessar()`; a função só pergunta antes para dar uma mensagem
  clara. O bucket `conector-artes` tem leitura pública (o link precisa abrir
  no WhatsApp); cada arquivo tem nome aleatório e é só a arte, feita para
  circular.
- **Conta bloqueada não entra.** Antes de qualquer coisa a função pergunta
  `conta_ativa()`: desligado, egresso, sob demanda, a conta do quiosque e o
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
`email_aviso_enviar` e o bucket das artes. Sem ela, as leituras funcionam, as
escritas funcionam sem rastro nem limite, e o e-mail e a arte ficam desligados.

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

A primeira publicação (16/12/2026) foi feita de outro jeito: um `index.ts`
de uma linha que importa este arquivo do GitHub **fixado num commit**
(`raw.githubusercontent.com/neurodynamics-dev/membro/<commit>/supabase/functions/mcp/index.ts`).
O Supabase empacota o import no deploy, então nada é buscado depois e o
código não muda sozinho. Para atualizar, troque o commit ou cole o arquivo
inteiro, como acima.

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

O primeiro é o servidor, sem rede (186 conferências, com o perfil marca: descoberta, 401, conta
bloqueada, o protocolo, cada ferramenta com os campos que manda ao banco, que
toda leitura e escrita vai com o token da pessoa, os limites, o e-mail barrado
para quem não é da Liderança e a arte para quem não tem Studio). O segundo é a página de consentimento no Chromium, com o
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
- **Ferramenta nova:** uma entrada em `FERRAMENTAS_LEITURA` ou
  `FERRAMENTAS_ESCRITA` (nome, descrição, schema, `anotacoes` e `rodar`),
  com `ler()`, `rpc()` ou `chamar()`, que já levam o token da pessoa;
  `chamar()` transforma o `{status: …}` das funções do banco em mensagem.
  Escrita passa por uma função do banco com validação (ou por uma tabela com
  RLS), com `readOnlyHint: false`, e a tabela ganha o gatilho
  `conector_marcar` (e `conector_limite`, se precisar) na migração. Mude também
  a lista da página de consentimento.
- **A arte no Deno:** `import("npm:@resvg/resvg-wasm@2.6.2")` dentro da
  função, com o `.wasm` do jsDelivr. Os testes trocam o motor por um falso
  (`definirMotorArte`).
