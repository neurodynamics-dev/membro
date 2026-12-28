# Diretório Ativo

O menu dos grupos. Pessoa entra em grupo; grupo recebe recurso; o recurso é aplicado no Google e no GitHub. Ninguém recebe pasta ou repositório por fora quando existe um grupo para isso.

## Como os sistemas de mercado funcionam

| Prática | Onde | No SOMA |
|---|---|---|
| Pessoa solicita a entrada; o responsável pelo grupo aprova | Microsoft Entra, My Groups [1] | Serviço **Inclusão em grupo**, com as etapas do fluxo `grupo` |
| Pacote de recursos com política: quem solicita, quem aprova e quando vence | Microsoft Entra, access packages [2] | Recursos do grupo + política de entrada + prazo |
| Etapa sem responsável segue para outra pessoa; uma aprovação basta | Okta, group owners [3] | `etapa_resolver`: substituto, gestor acima, administração |
| Ninguém aprova a própria entrada | Okta, access requests [3] | Regra do motor de solicitações |
| Revisão periódica de quem está no grupo | Microsoft Entra, access reviews [4] | Revisões de acesso incluem grupos |
| Grupo compartilhado na pasta, no lugar de pessoa por pessoa | Google Drive, `permissions` tipo `group` [5] | Conexão do grupo com um Grupo do Google |
| Subpasta que não herda de cima | Google Drive, acesso limitado [6] | `inheritedPermissionsDisabled`, na pasta com acesso só do grupo |
| Repositório dado ao time, e a pessoa ao time | GitHub Teams [7] | Conexão do grupo com um time |
| Grupo travado contra mudança fora do sistema | Google, locked groups [8] | Opcional, no Admin do Google |

O que **não** serve aqui: a sincronização de times do próprio GitHub exige GitHub Enterprise Cloud [9], e grupos dinâmicos e vencimento de participação no Google exigem planos Enterprise [8][10]. Por isso o prazo e a sincronização são do SOMA, e valem em qualquer plano.

A API de grupos do Google só aceita grupo do domínio (Google Groups for Business) [8]. Grupo `@googlegroups.com` não serve; Cloud Identity Free já serve para o domínio.

## Modelo

**Grupo é item de acesso.** Cada grupo tem um item `tipo = 'grupo'` em `itens_de_acesso`, criado por gatilho. Solicitação, etapas, prazo, renovação, revisão, histórico e saída são os mesmos dos sistemas.

**Participação.** `membros.grupos` continua a verdade do portal. Toda participação direta tem uma linha em `acessos_concedidos` com origem, desde e vencimento. Quem chega por subgrupo é calculado.

**Política de entrada** (`grupos.entrada`):

| Valor | Efeito |
|---|---|
| `aberta` | Entrada imediata |
| `aprovacao` | Gestor da pessoa, depois responsável pelo grupo |
| `fechada` | Só inclusão pelo responsável |

Grupo com papel no portal (Pessoal, Liderança, Seleção) sempre passa pelo responsável **e** pelo Depto. de Pessoal, e só o Pessoal inclui direto.

**Conexão** (`grupo_ligacoes`): um grupo do SOMA com um Grupo do Google (`google`, e-mail) ou um time do GitHub (`github`, nome do time). Vale a lista completa, com subgrupos.

**Recursos**: `perfil_itens` do perfil do grupo. Pasta e repositório de grupo conectado são dados uma vez ao grupo, no provedor.

## Sincronização

O SOMA manda o estado desejado inteiro; a função `provisionar` lê o real, corrige a diferença e responde o que viu. Repetir não muda nada.

- **Conferir**: só relata diferenças. Toda conexão começa assim.
- **Aplicar**: inclui quem falta e retira quem o próprio SOMA incluiu.
- Conta que o SOMA não incluiu aparece como **Fora do SOMA** e só sai por decisão de uma pessoa.
- Proprietário, administrador e mantenedor nunca são retirados nem rebaixados.
- **Trava**: retirada de mais de 3 contas e mais de 20% do grupo de uma vez para e espera confirmação.
- Mudança no grupo agenda na hora; conferência completa a cada 6 horas.

### Entre banco e função (`service_role`)

`ligacoes_proximas(p {limite, ligacao_id, ensaio})` → `{status, itens:[{ligacao_id, versao, tentativa, provedor, alvo, modo, liberada, grupo:{id,nome}, pessoas:[{registro, nome, conta}], sobras:[conta], remover:[conta], recursos:[{item_id, nome, cfg, nivel, acao:'dar'|'tirar', referencia}]}]}`

- `pessoas`: quem deve estar. `sobras`: contas incluídas pelo SOMA que devem sair. `remover`: contas de fora do SOMA que alguém mandou retirar.

`ligacao_registrar(p {ligacao_id, versao, tentativa, resultado:'feito'|'travada'|'repetir'|'manual', codigo, detalhe, pessoas:[{conta, registro, situacao:'dentro'|'convite'|'falta'|'sobra'|'estranha'|'alta'|'erro', posta, papel, codigo}], recursos:[{item_id, nivel, situacao:'dentro'|'falta'|'tirado'|'alta'|'erro', referencia, codigo}], proxima_em})` → `{status:'ok'|'superada'|'nao_encontrado'|'invalido', estado}`

## Funções do portal

- `diretorio_meu()` → `{status, grupos:[{grupo, acesso_id, desde, vence_em, origem, origem_nome, via, renovacao, posso:{renovar,sair}}], respondo:[{grupo, pessoas, abertas}]}`
- `diretorio_grupo(p_grupo)` → `{status, grupo:{id,nome,prefixo,entrada,prazo_padrao_dias,prazo_maximo_dias,papel,item}, gere, cuida, estou, aberta, fluxo:[nome da etapa], pessoas:[{pessoa, acesso_id, desde, vence_em, origem, origem_nome, por, via, posso}], solicitacoes:[resumo], recursos:[{item, nivel, nivel_nome, dias, de, pela_ligacao, situacao}], ligacoes:[ligação], historico:[…]}`
- `diretorio_recursos()` → `{status, recursos:[{item, grupos:[{grupo, nivel, nivel_nome, pela_ligacao, situacao}]}]}`
- `diretorio_conexoes()` → `{status, ligacoes:[ligação + pessoas + recursos], sem_conta:[{pessoa, provedores:[…]}]}` (admin e DP)
- `grupo_politica_salvar(p {grupo_id, entrada, prazo_padrao_dias, prazo_maximo_dias})`. `null` mantém o valor: não existe grupo sem prazo máximo.
- `grupo_recurso_salvar(p {grupo_id, item_id, nivel, dias, tirar})`: inclui ou retira um recurso para todos, inclusive quem já está no grupo. Item crítico não entra em grupo.
- `grupo_incluir(p {grupo_id, registros:[…], dias, motivo})` → `{status, incluidos}`; sair e retirar: `acesso_revogar(p {id, motivo})`; renovar: `acesso_renovar`
- `ligacao_salvar(p {id, grupo_id, provedor, alvo, modo})`, `ligacao_excluir(p_id)`, `ligacao_sincronizar(p_id)`, `ligacao_liberar(p_id)`, `ligacao_retirar(p {ligacao_id, conta})` (admin e DP)

**ligação**: `{id, grupo, provedor, alvo, modo, estado:'nova'|'em_dia'|'diferente'|'travada'|'erro', codigo, detalhe, sincronizada_em, proxima_em, contagem:{dentro, convite, falta, sobra, estranha, sem_conta}}`

## Rotas

`#/diretorio` (Meus grupos), `#/diretorio/grupos[/PREFIXO[/recursos|conexoes|config|historico]]`, `#/diretorio/solicitar[/PREFIXO]`, `#/diretorio/recursos`, `#/diretorio/conexoes[/ID]`. `#/pessoas/grupos` e `#/admin/grupos` levam para cá.

## Arquivos

| Parte | Onde |
|---|---|
| Meus grupos, solicitar, recursos | `mod-diretorio.js` |
| Grupo: pessoas, recursos, configuração, histórico | `mod-diretorio-grupos.js` |
| Conexões | `mod-diretorio-conexoes.js` |
| Banco | `db/3.0.0_9_diretorio.sql` (teste `db/testes/3.0.0_t8_diretorio.sql`) |
| Quem fala com o Google e o GitHub | `supabase/functions/provisionar` |
| Banco de demonstração e teste das telas | `testes/stub-diretorio.js`, `testes/diretorio.mjs` |

Sem a parte 9 no banco, as telas mostram os grupos da ficha e escondem solicitação, prazo e conexões.

## Para ligar de verdade

1. Domínio `neurodynamics.dev` com Google Workspace ou Cloud Identity (o Free basta para grupos).
2. Organização no GitHub com times (o plano gratuito tem times).
3. Credenciais e publicação da função: `supabase/functions/provisionar/LEIAME.md`.
4. Criar a conexão em **Conferir**, revisar as diferenças, passar para **Aplicar**.

## Fontes

[1] https://learn.microsoft.com/en-us/entra/identity/users/groups-self-service-management
[2] https://learn.microsoft.com/en-us/entra/id-governance/entitlement-management-overview
[3] https://help.okta.com/oie/en-us/content/topics/identity-governance/group-owner.htm
[4] https://learn.microsoft.com/en-us/entra/id-governance/entitlement-management-access-reviews-create
[5] https://developers.google.com/workspace/drive/api/guides/manage-sharing
[6] https://developers.google.com/workspace/drive/api/guides/limited-expansive-access
[7] https://docs.github.com/en/organizations/organizing-members-into-teams/about-teams
[8] https://docs.cloud.google.com/identity/docs/groups
[9] https://docs.github.com/en/organizations/organizing-members-into-teams/synchronizing-a-team-with-an-identity-provider-group
[10] https://docs.cloud.google.com/identity/docs/how-to/manage-expirations
