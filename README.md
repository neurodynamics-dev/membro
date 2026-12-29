# Portal do Membro — membro.neurodynamics.dev

Portal restrito aos membros da NeuroDynamics, com o **mesmo login do SOMA**
e a linguagem visual do site institucional (paleta escura, vidro, fundo
animado, Archivo + IBM Plex Mono).

Uma casca (`index.html`) e módulos carregados sob demanda — é para aqui que o
SOMA · Gestão está sendo trazido, conforme o
[plano de unificação](PLANO-UNIFICACAO.md).

## Antes de publicar: o carimbo dos arquivos

Todo CSS e JS do portal é carregado com `?v=<carimbo>`, um hash do conteúdo de
todos eles. Sem isso, o navegador podia juntar o JS novo de um deploy com o CSS
antigo em cache (telas sem estilo). Depois de mexer em qualquer CSS ou JS, rode:

```
node scripts/carimbar.mjs
```

e inclua os `.html` alterados no commit. `node testes/carimbo.mjs` acusa o carimbo velho.

## O que o portal faz

- **Início** — o quadro de avisos (quando há aviso publicado), o que espera
  a sua ação, os treinamentos obrigatórios, **a sua semana** (sete dias, com
  a carga de eventos e entrevistas de cada dia no expediente, as entrevistas
  do PS que você conduz, as tarefas, as publicações e os treinamentos que
  vencem, e os convites sem resposta, respondidos ali mesmo), o **placar do
  LABBIO** (ranking do mês, sequências em dias úteis e quem está lá agora),
  **as suas tarefas** e, na coluna da direita, os
  **links úteis** (Administração › Links úteis) e os **abertos por último**.
- **Agenda** — refeita no modelo do Google Agenda (revisão 28), em
  `mod-agenda.js`: dia, semana e mês numa tela só, criar clicando ou
  arrastando na grade, arrastar para reagendar, e a **página de cada
  evento** (`#/agenda/evento/<id>`) com convidados (pessoas, grupos e
  e-mails de fora), disponibilidade, notificações por e-mail, repetição,
  Meet, local, cor e visibilidade. Os convidados respondem pelo portal ou
  **pelo próprio e-mail** (`rsvp.html`). Nas configurações, os **eventos
  predefinidos** (reunião geral, de gerência, com stakeholder…), com
  duração, local, convidados e notificações, ficam no banco, fora do
  código. As camadas da coluna esquerda juntam à agenda as entrevistas do
  processo seletivo que você conduz (comitê de seleção), as suas tarefas
  com prazo, as suas publicações do Studio e os treinamentos que vencem.
  Atalhos de teclado do Google Agenda: T, D, S, M, J/K, C.
  O predefinido **Evento com escalas** (3.3.0, `mod-escala.js`) troca a
  data por dias e horários e por colunas (estandes, salas ou grupos), cada
  uma com quantas pessoas precisa e de quais grupos. A página do evento
  vira a grade de quem está em cada horário: clicar ou arrastar escolhe, e
  a pessoa confirma a própria presença ou a de um colega, com quem está
  livre na agenda compartilhada em primeiro. Nada é bloqueado nem cobrado:
  a escala muda à vontade, e cada mudança de horário vira um e-mail só,
  com as seguidas reunidas (`escala_avisos`). **Registrar participação**
  leva a `#/servicos/eventos/novo/<id>`, já preenchido.
  Ver [Agenda](#agenda).
- **Equipe** — o Org Explorer (estilo Microsoft Teams): cadeia de gestão,
  colegas de equipe e liderados, com busca; o quadro de pessoal; o
  apontamento semanal; e **Presença** (`#/equipe/presenca`, `mod-presenca.js`):
  quem está no LABBIO agora, o placar, o status do dia (*não perturbe*,
  *onde estou*), os intervalos e, para a gestão, as **folhas de check-in**:
  o QR Code fixo impresso em A4, que vale como o do quiosque até ser
  revogado.
- **Serviços** — o que o SOMA faz na hora, sem pedido a ninguém, e as
  solicitações ao Depto. de Pessoal. Na hora:
  - **Declaração de vínculo** — em PDF, no modelo da NRO, com os dados da
    ficha, os treinamentos concluídos e os eventos; sem assinatura, com
    **código verificador** e QR Code, conferível em
    `auth.neurodynamics.dev`. Ver [Documentos emitidos](#documentos-emitidos-e-a-validação);
  - **Eventos e participações** — o registro da participação da equipe num
    evento (quem foi, membros e externos, onde, quando, quantas horas);
    aprovado por duas pessoas dos grupos escolhidos, cada participante
    recebe por e-mail a **declaração de participação**, autenticável;
  - **Cofre de senhas** — o usuário, a senha (gerada no SOMA) e o **código
    de duas etapas** das contas de cada acesso do catálogo, para quem tem o
    acesso; a troca periódica com lembrete. Ver [Cofre de senhas](#cofre-de-senhas);
  - **Aproveitamento de AACC** — para membros e egressos: a participação na
    equipe como Atividade Acadêmica Curricular Complementar do curso, pela
    Resolução nº 02/2019 da Congregação da Escola de Engenharia. A ficha, o
    enquadramento, o template LaTeX com os dados do SOMA, o envio do PDF, as
    aprovações da equipe e do professor orientador e a folha de aprovação,
    autenticável. Ver [Aproveitamento de AACC](#aproveitamento-de-aacc).

  E os pedidos ao Depto. de Pessoal, com protocolo:
  - **Solicitação de acesso** a documento, sistema/plataforma ou local,
    com catálogo do SOMA, **justificativa** e **tempo necessário**;
  - afastamento temporário (período + motivo);
  - pedido de desligamento;
  - reunião 1:1 com o gestor imediato;
  - **ouvidoria anônima** para a Gestão de Pessoas (sem vínculo com a
    conta, por projeto de banco — ver `db/aplicadas/soma_v10_portal.sql`);
  - outras solicitações.
- **Meus pedidos** (em Serviços) — acompanhamento das solicitações, com
  status e resposta do Depto. de Pessoal, e cancelamento enquanto pendente.
- **Treinamentos** — a formação da equipe: treinamentos com código e revisão
  (`NRO-TRE-003 Rev. B`), módulos em Markdown com vídeos do YouTube no player
  do site institucional, verificação de conhecimento corrigida no banco,
  atribuição a grupos (obrigatório ou opcional), a conclusão no perfil e o
  certificado em PDF. O texto vem, quase sempre, de um agente de IA que segue
  o README de conteúdo. Ver [Treinamentos](#treinamentos).
- **Projetos** — cada projeto com código, um **Pokémon**, supervisor, equipe
  (um grupo dentro de `NRO_PROJECTS`) e o rol de arquivos que todo projeto
  deve ter. E os **trabalhos** (2.23.0): projetos pequenos, citados pelo
  número (`TRB-5`), com a ficha de trabalho, o quadro, os documentos, os
  responsáveis e convidados de fora; em **Pessoas e trabalhos**, a equipe de
  cada um se monta arrastando os rostos. Ver [Trabalhos](#trabalhos).
- **Patrimônio** (`#/patrimonio`) — inventário da equipe, itens pessoais e
  bens em comodato. Cadastro de bens da equipe exige aprovação; cada item
  tem foto, código/etiqueta, localização, responsável, SME e origem do recurso.
  Movimentações têm prazo e aprovações; campanhas permitem confirmar presença
  ou sinalizar perda. Ao desligar alguém, o SOMA lista os bens sob a
  responsabilidade dela e agrupa os e-mails de transferência. A tela de
  Etiquetas gera lotes em dois tamanhos para impressão pelo navegador. A
  consulta sem login mora no repositório Patrimônio.
- **Arquivos** — o controle de documentos e registros que era a planilha
  NRO-PUB-001: código `NRO-XXX-YYY-Z`, revisão, status, template, relações
  entre arquivos, e nenhuma versão valendo antes de alguém revisar. A ata de
  reunião, o relatório de execução de teste — e toda série que o PMO quiser —
  **se escrevem no próprio portal**, sem baixar o template. Ver
  [Escrever o registro no portal](#escrever-o-registro-no-portal).
- **Studio** — a comunicação: um criador de peças para as redes, no tamanho
  exato de cada uma, e o planejamento das publicações — quadro, calendário,
  ideias, aprovação e o lembrete da véspera por e-mail. Ver [Studio](#studio).
- **Rodapé** — fora do início, o próximo compromisso, quem está no LABBIO
  e a sua sequência; e sempre a ajuda (o tour do SOMA, atalhos do teclado,
  as notas de versão, os bugs e sugestões, pedidos, ouvidoria) e a conta
  (a foto de perfil, preferências de avisos, Google Agenda, tema, sair). A
  versão escrita no rodapé (`SOMA 2.17.0`) leva às notas.
- **Notas de versão** (`#/versoes`, `mod-versoes.js`) — o que mudou em cada
  versão, da mais nova à mais antiga, e **Bugs e sugestões**
  (`#/versoes/comentarios`): a equipe relata um bug ou sugere uma melhoria,
  vota no que já foi relatado e acompanha o andamento. Ver [Versões](#versões).
- **A foto de perfil** — enviada pelo próprio portal, sem publicar a imagem
  em outro lugar e colar o link. Ver [A foto de perfil](#a-foto-de-perfil).
- **Tour do SOMA** (`tour.html`) — a porta de entrada de quem chega: explica
  o que é o SOMA, cria a conta ali mesmo e, depois de entrar, mostra cada
  espaço com os dados da própria pessoa. Ver [O tour do SOMA](#o-tour-do-soma).
- **No celular** — o SOMA se instala na tela de início (iPhone e Android) e
  abre como app, e os avisos do sino chegam como notificação do aparelho,
  mesmo com o SOMA fechado. Ver [Avisos](#avisos-no-sino-por-e-mail-e-no-aparelho).

## Como o sistema se organiza

A navegação é por **espaços** — o que você está fazendo —, não por qual app
a tela veio: **Agenda · Atividades · OKRs · Projetos · Arquivos · Studio · Marca ·
Equipe · Treinamentos · Serviços** (o Studio, para quem está
nos grupos dele), e, para quem tem o papel, **Seleção** e **Administração**. Eles ficam num **menu lateral** à esquerda,
cada um com ícone e com os seus subitens logo abaixo — o calendário e as
configurações da Agenda, os quadros dos seus grupos, cada serviço, cada
painel da Administração. O **início** não é item da lista: a logo no alto do
menu leva a ele, e a casinha ao lado dela diz que leva. O menu **recolhe**
para um trilho de ícones (o botão fica no pé dele; passar o mouse num ícone
mostra os subitens ao lado), e no celular vira uma gaveta, aberta pelo botão
da barra de topo. Os detalhes e o porquê estão em [`PADROES.md`](PADROES.md).

Há uma **busca global** no topo do menu (atalho `/` ou `Ctrl/⌘ K`; no
trilho, é só a lupa) que acha telas e ações, pessoas, atividades por código
ou título, e compromissos da agenda. Cada módulo registra o que sabe achar —
quem adiciona um módulo novo adiciona uma fonte de busca junto.

**Tema claro ou escuro.** O escuro é o da marca e o padrão; o claro é
escolha de cada pessoa, no botão ao lado do *sair*, na linha da sua conta
(com o menu recolhido, pelo voo da conta). A escolha fica no navegador e vale
desde o primeiro quadro da página — sem piscar escuro antes.

Dentro de uma tela, os seletores seguem uma regra só: o **nível 1** (as
seções do espaço) é o seletor segmentado, o **nível 2** são as abas
sublinhadas e o **filtro** é o botão segmentado de cor. Explicação que não é
óbvia fica num ícone de informação, não em parágrafo.

Endereço antigo não quebra: `#/organizacao`, `#/quadro`, `#/calendario`,
`#/auditoria`, `#/pedidos` (que desde a v24 é `#/servicos/pedidos`),
`#/informacoes` (hoje Arquivos), `#/agenda/presenca` (hoje
`#/equipe/presenca`), `#/agenda/agendar` (hoje `#/agenda/novo`) e
`#/agenda/minha` (hoje `#/agenda/config/google`) continuam levando ao lugar
certo.

## Versões

Desde a **2.17.0** o SOMA se numera em **major.minor.patch**:

| Parte | Sobe quando | Exemplo |
|---|---|---|
| **patch** | a versão só corrige, sem acrescentar nada | 2.17.0 → 2.17.1 |
| **minor** | a versão acrescenta, e o que existia continua funcionando como antes | 2.17.1 → 2.18.0 |
| **major** | algo deixa de funcionar como antes: uma tela sai, um endereço muda de sentido, um dado muda de forma | 2.18.0 → 3.0.0 |

A numeração antiga (14.0, 15.0 … 32.0) contava cada entrega como um número
inteiro, mesmo as que só acrescentavam. As versões de antes ganharam o número
novo pela regra **`N.p` = `2.(N-16).p`**: a 16.0, o primeiro portal único no
ar, é a 2.0.0; a 17.1 é a 2.1.1; a **32.0 é a 2.16.0**. O que veio antes da
16.0 (os dois apps separados) é a 1.x.

| Antes | Agora | | Antes | Agora |
|---|---|---|---|---|
| 16.0 | 2.0.0 | | 22.0 | 2.6.0 |
| 17.0, 17.1 | 2.1.0, 2.1.1 | | 22.1 | 2.6.1 |
| 18.0 a 18.3 | 2.2.0 a 2.2.3 | | 23.0 | 2.7.0 |
| 19.0 | 2.3.0 | | 24.0 | 2.8.0 |
| 20.0 | 2.4.0 | | 27.0 (com a 25.0 e a 26.0) | 2.11.0 |
| 21.0 | 2.5.0 | | 29.0 (com a 28.0) | 2.13.0 |
| | | | 30.0, 31.0, 32.0 | 2.14.0, 2.15.0, 2.16.0 |

**Subir a versão é um commit só**, com três coisas:

1. `VERSAO`, no alto do `<script>` da casca (`index.html`) — vai também na
   query dos módulos, para o deploy não deixar módulo velho em cache;
2. a entrada nova no alto de `NOTAS_VERSAO`, em `mod-versoes.js`: a versão, a
   data, um título e os itens, cada um com o tipo (*novo*, *melhoria*,
   *correção* ou *aviso*, para o que sai ou muda de sentido) e o texto em
   Markdown. É o que aparece em `#/versoes`, pelo rodapé. O portal não
   anuncia a versão nova com aviso na tela: as notas ficam para quem
   procurar (2.17.1);
3. se houver migração, ela leva o número da versão no nome
   (`db/2.17.0_notas_fotos_e_cartoes.sql`) e na linha de `migracoes`.

### Bugs e sugestões

Em `#/versoes/comentarios` (e no rodapé, *Ajuda › Bugs e sugestões*):

- **relatar** um bug ou **sugerir** uma melhoria: título e descrição em
  Markdown; vão junto a versão aberta, a tela em que a pessoa estava antes de
  abrir o relato e o aparelho. Enquanto se digita o título, os relatos
  parecidos aparecem, para votar no que já existe em vez de abrir outro;
- cada relato tem código, `BUG-12` ou `SUG-13` (um número só, o prefixo diz o
  tipo), e página própria (`#/versoes/comentarios/12`), com os **votos**
  (*também acontece comigo*, *também quero*), a conversa e o **andamento**:
  aberto, em análise, planejado, feito (na versão tal), recusado ou duplicado
  de outro;
- todo mundo lê todos os relatos; relata, vota e comenta quem tem registro;
  o andamento é de `admin`, que recebe o aviso de cada relato novo. Quem
  relatou e quem votou são avisados quando o andamento muda, e quem relatou,
  quando alguém comenta.

## A foto de perfil

A foto se envia pelo portal (2.17.0): escolher a imagem, enquadrar (arrastar
move, a barra e a roda dão zoom) e salvar. O portal a reduz a 512 px, em JPEG,
e ela vai para o bucket público `fotos` do Supabase, na pasta do registro
(`fotos/17/1759100000000.jpg`); a ficha passa a apontar para ela, e a foto
anterior sai do bucket. Público de propósito: a foto aparece em toda tela,
para toda a equipe, e um link assinado venceria.

- **Onde**: o avatar na linha da conta, no menu; *Sua conta › Foto de perfil*,
  no rodapé; a câmera no cartão do organograma e na ficha; e o aviso do
  início, para quem ainda não tem foto nenhuma (nem na ficha, nem no
  repositório de fotos).
- **Quem**: cada pessoa, a sua; `admin` e o Depto. de Pessoal, a de qualquer
  um — a regra mora no banco (`membro_foto_definir` e as políticas do bucket).
- **O link continua valendo**: colar o endereço de uma imagem na ficha (clicar
  no avatar, editando os dados) funciona como antes, e sem nada na ficha o
  portal continua procurando `fotos/<registro>.jpg` no repositório
  `nro-pessoal`.

## O tour do SOMA

`tour.html` (no rodapé, *Ajuda › Tour do SOMA*; no ar, `membro.neurodynamics.dev/tour`)
é para quem nunca abriu o SOMA. Ele parte do zero, sem supor que a pessoa
saiba o que é o sistema, e vai em treze etapas: boas-vindas, conta, seu SOMA,
início e caixa, atividades, placar do LABBIO, agenda, treinamentos, Studio,
solicitações e acessos, pessoas e arquivos, no celular e ajuda. A página é
`tour.html`, com `tour.css` e `tour.js`; `tour.html?ensaio` mostra a jornada
com uma pessoa simulada, sem tocar no banco (`tour-ensaio.js`).

- **Conduz a criar a conta ali mesmo.** Criar, entrar e *esqueci a senha*
  são do próprio tour, com os erros traduzidos (senha errada, e-mail ainda
  não confirmado, link vencido), a espera pelo e-mail de confirmação (com o
  reenviar) e o endereço lembrado no navegador. O link de confirmação volta
  para o tour; o de nova senha vai ao portal, que tem a tela de criar a senha.
- **Mostra o que é da pessoa.** Depois de entrar, cada etapa lê o banco com a
  sessão dela (o mesmo projeto e o mesmo endereço do portal, então a sessão é
  a mesma): o menu com o que o papel e os grupos alcançam, as tarefas e os
  quadros dela, a posição no placar do mês, os treinamentos obrigatórios que
  faltam, a agenda dos próximos dias, os colegas dos grupos. O Studio aparece
  como é para ela: o passo a passo do criador para quem é dos grupos do
  Studio, e como pedir o acesso para quem não é. Sem conta, as mesmas
  etapas mostram exemplos e convidam a entrar.
- **Leva ao SOMA.** Cada espaço tem o botão que abre a tela dele no portal
  (no computador, numa aba do SOMA que se reaproveita; no celular, na mesma
  aba).
- **Os primeiros passos** riscam sozinhos: criar a conta, a conta ligada ao
  quadro de pessoal, o primeiro check-in, o SOMA na tela do celular, como
  receber os avisos e os treinamentos obrigatórios em dia.
- **O celular**: o passo a passo do iPhone (Safari, Compartilhar, Adicionar à
  Tela de Início) e do Android (os três pontinhos, Adicionar à tela inicial
  ou Instalar app), o botão de instalar quando o navegador oferece e, no
  computador, um QR Code que abre essa etapa no celular. A mesma etapa ensina
  a ligar as notificações no aparelho.

No celular, o tour tem a barra de baixo (voltar, continuar) e a gaveta das
etapas; ele lembra onde a pessoa parou e segue o tema escolhido no SOMA.

> O link de confirmação volta para o endereço do tour, e esse endereço
> precisa estar em **Authentication → URL Configuration → Redirect URLs** do
> Supabase (por exemplo, `https://membro.neurodynamics.dev/**`). Sem ele, o
> Supabase manda para a *Site URL*: a pessoa entra no portal do mesmo jeito,
> só não volta ao tour.

## Atividades

O quadro de trabalho de cada grupo, em `#/atividades`:

- **cinco colunas** — Backlog, A fazer, Em andamento, Em revisão, Concluída —
  com arrastar e soltar;
- **cada cartão tem código** (`ORT-14`): prefixo do grupo mais sequência,
  gravado na criação. É por ele que a equipe se refere à atividade, e é por ele
  que a busca acha;
- responsável, prazo, prioridade, estimativa e **comentários com menção** —
  mencionar alguém é como se escala um problema: a pessoa é notificada.
  Desde a 2.17.0, marca-se **digitando @** no comentário: a lista de quem
  pode ser marcado abre ali (num quadro reservado, só quem está no grupo), e a
  menção aparece destacada no comentário, com link para a pessoa;
- **outras pessoas**, além do responsável (2.17.0): são avisadas, seguem o
  cartão, o veem em *Suas tarefas* e na agenda e entram na carga da equipe;
- a **descrição e os comentários em Markdown** (negrito, listas, tarefas,
  links, código), com a barra de formatação e o *Ver* antes de salvar; um
  código do SOMA escrito no texto (`ORT-2`, `NRO-PES-007`, `BUG-12`) vira link;
- **checklists** — uma ou mais por cartão, com a conta no quadro (`3/5`).
  Colar uma lista cria um item por linha (`- [x]` já entra marcado), e
  arrastar reordena, inclusive de uma lista para outra do mesmo cartão;
- **etiquetas** — as do quadro são as opções para escolher, e uma nova se cria
  digitando; a cor sai do nome, igual em todo quadro. O quadro filtra por
  etiqueta, e a busca acha por ela;
- **copiar para outro quadro** (ou duplicar no mesmo): com a descrição, as
  checklists, as pessoas, as etiquetas e o prazo, cada um opcional, e a opção
  de arquivar o original — é assim que se move um cartão, já que o código leva
  o prefixo do quadro. A cópia diz de onde veio, e o original, para onde foi;
- os **arquivados** têm lista própria (`#/atividades/ORT/arquivadas`) e voltam
  ao quadro com *Restaurar*; o cartão arquivado continua abrindo pelo código;
- o **próprio comentário** se corrige (a menção nova avisa quem entrou) e se
  apaga; `admin` e o Depto. de Pessoal moderam;
- **sinalizar** uma atividade avisa quem a segue e o gestor de quem responde
  por ela;
- o quadro mostra de saída quantas estão **atrasadas**, **sinalizadas** e
  **sem responsável**, e filtra por pessoa ou por recorte;
- **Carga da equipe** mostra quanto cada pessoa está carregando;
- **cada quadro tem o seu público**: aberto, que toda a equipe lê, ou fechado,
  que só abre para quem está no grupo (contando quem está num subgrupo dele)
  mais quem receber acesso em *Administração → Grupos*. Quadro fechado continua **aparecendo** para todo
  mundo, com cadeado — quem não entra sabe que ele existe e a quem pedir;
- **todo movimento vira histórico** no cartão: quem moveu, quem atribuiu, quem
  mudou o prazo, quem sinalizou.

As notificações aparecem no sino do pé do menu (no celular, no topo), no
e-mail e, para quem ativar, no próprio aparelho. Ver
[Avisos](#avisos-no-sino-por-e-mail-e-no-aparelho).

## Avisos: no sino, por e-mail e no aparelho

Uma menção, uma atividade atribuída, um convite da agenda: tudo vira um aviso
no **sino**, e o aviso sai do portal por dois caminhos, cada um escolhido pela
pessoa em **sininho → Preferências de avisos** (ou no rodapé, em *Sua conta*):

- **por e-mail**: um e-mail por pessoa com tudo o que está pendente (cinco
  avisos na mesma hora chegam juntos, não cinco vezes), a cada aviso, num
  resumo por dia ou nunca (*só no portal*);
- **no aparelho** (32.0): **Ativar neste aparelho** liga as notificações do
  navegador ou do celular, que chegam mesmo com o SOMA fechado. Vale para
  cada aparelho em separado; a mesma tela lista os outros aparelhos que
  recebem e remove os que ficaram para trás, e sair da conta desliga o
  aparelho de onde se saiu. **No iPhone**, só o SOMA instalado na tela de
  início recebe (o tour ensina: `tour#celular`).

**O sino não empilha** (32.0): cada aviso tem o **×**, o alto do sino tem
**limpar as lidas**, e o banco apaga sozinho o que foi lido há mais de 30
dias, qualquer aviso com mais de 120 e os de teste depois de um dia. O aviso
do e-mail de teste substitui o anterior e já nasce lido.

**A fila anda sozinha** (32.0). Quem entrega o e-mail e a notificação do
aparelho é a Edge Function `notificar-email`, e quem a acorda é o próprio
banco: a cada minuto e logo depois de cada aviso novo, com uma senha guardada
no Vault. Até a 31.0, o agendamento dependia de uma chave em formato JWT que a
verificação da função aceitasse; sem ela, a fila só andava quando alguém
apertava o teste de e-mail do portal, que vai com a sessão da pessoa. Em
**Administração › E-mails › Programados**, o card *A fila
de envio* diz se o agendamento está chegando, o que espera em cada fila e o
último erro, e tem o **Rodar a fila agora**. Sem o agendamento, o portal
aberto dá o empurrão, no máximo um a cada dois minutos para a equipe toda.

Ligar o envio é [uma configuração do
projeto](supabase/functions/notificar-email/README.md); enquanto ela não
existir, os avisos continuam no sino, intactos.

### O SOMA na tela de início

O portal tem manifesto (`manifest.webmanifest`), ícones (`icone-180.png` para
o iPhone, `icone-192.png` e `icone-512.png`, também em máscara, para o
Android, e `icone-badge.png`, o selo monocromático da barra de notificações) e
um *service worker* (`sw.js`, na raiz, para valer para o portal inteiro). O
`sw.js` só entrega as notificações e abre o SOMA na tela do aviso: não guarda
nada em cache, e o portal continua sempre na versão publicada.

## O plano de gestão

Para quem tem papel de gestão (`admin` ou `pessoal`), o menu ganha
**Administração**, e **Equipe** ganha a aba do quadro — as telas que até aqui
só existiam no `pessoal.neurodynamics.dev`:

- **Quadro de pessoal** (`#/equipe/quadro`) — quantos estão ativos, em pausa, sob
  demanda e desligados; ativos por departamento; a lista inteira com busca e
  filtros por status, departamento e grupo; e as ocorrências recentes.
- **Ficha do membro** (`#/equipe/<registro>`) — dados institucionais (com
  edição, que gera ocorrência e entra na auditoria), linha do tempo de
  ocorrências, acessos concedidos e revogados, avaliações periódicas com os
  apontamentos semanais, e dados pessoais sob a LGPD.
- **Apontamento semanal** (`#/equipe/apontamento`) — a avaliação de assiduidade
  e entregas do seu grupo, com sinalização ao Depto. de Pessoal. Não é papel de
  gestão: é de quem lidera um grupo.
- **Administração** (`#/admin`) — doze painéis, em galeria e não em abas, cada
  um com endereço próprio:

  | Grupo | Painéis |
  |---|---|
  | **Portal** | Quadro de avisos · Documentos · Solicitações · Ouvidoria · Agendas |
  | **Pessoas** | Contas e perfis · Catálogo de acessos · Grupos e quadros · Importar planilha |
  | **Registro** | Relatórios · Auditoria |
  | **Conteúdo** | Site institucional |

  Os dois `admin.html` que existiam (deste repositório e do `website`) deixam
  de ser páginas: eram duas telas de login a mais para a mesma conta. E o
  Comitê de Seleção chega aos e-mails dos candidatos por Relatórios, que é o
  único painel aberto a ele.

## Grupos

Os grupos formam uma **árvore**: um grupo pode estar dentro de outro, e quem
está num grupo está também em todos os de cima. `NRO_LEADERSHIP` contém
`NRO_MANAGERS` e `NRO_SUPERVISORS`; `NRO_PROJECTS` contém um grupo por
projeto. Pôr alguém em `NRO_PROJECT_NEBULA` põe essa pessoa em
`NRO_PROJECTS`, sem ninguém escrever `NRO_PROJECTS` na ficha dela — e tirar
de um tira do outro.

A pertença herdada é **calculada, não copiada**: a ficha guarda só o que
alguém decidiu, e a regra mora num lugar só, `esta_no_grupo()` no banco
(`gruposEfetivos()` na casca, para a tela). O quadro de atividades, o convite
de grupo na Agenda, os filtros do quadro de pessoal e dos relatórios e o
acesso aos arquivos perguntam todos para ela.

Em *Administração → Grupos e quadros* (`#/admin/grupos/<prefixo>`):

- a árvore à esquerda, com filtro; à direita o grupo escolhido, com o caminho
  até a raiz, os subgrupos e quem está nele — **pela ficha** ou **por um
  subgrupo**, e por qual;
- **pôr várias pessoas de uma vez**: marque na lista (ou marque todos de outro
  grupo) e um clique põe todas, com a mesma ocorrência na ficha que a edição
  da ficha deixaria;
- um grupo pode **não ter quadro** em Atividades — grupo guarda-chuva, que
  existe para dar acesso, não para ter trabalho;
- um grupo pode ter **responsáveis**: além de admin e Depto de Pessoal, põem e
  tiram gente dele e dos grupos abaixo dele (o supervisor de um projeto é
  responsável pelo grupo do projeto);
- um grupo desativado para de passar gente para cima — quando um projeto
  termina, a equipe dele deixa de contar como gente de `NRO_PROJECTS`.

Um pai só por grupo, de propósito: é o modelo das equipes aninhadas do
GitHub. O dia em que isto controlar acesso a repositório, cada grupo vira uma
equipe, o pai continua sendo o pai e os responsáveis viram os *maintainers*.

## Projetos

Em `#/projetos` (`mod-projetos.js`). Um projeto é **uma equipe e um rol de
arquivos**:

- a equipe é um grupo, `NRO_PROJECT_<CÓDIGO>`, criado junto com o projeto
  dentro de `NRO_PROJECTS` — por isso quem entra na equipe entra também em
  `NRO_PROJECTS`. Dá para criar o projeto sobre um grupo que já existe;
- um membro da equipe é o **supervisor**, e ele vira responsável pelo grupo:
  ele mesmo põe e tira gente da equipe e edita o projeto;
- o projeto tem código (`NEBULA`), nome, descrição, status (ativo, pausado,
  encerrado) e um **Pokémon**, escolhido na criação (as artes vêm da
  PokeAPI): a página do projeto mostra a linha evolutiva, e o projeto pode
  evoluir o Pokémon quando quiser. Fica em `projetos.logo_semente`, como
  `pkm:<número>`;
- o **rol** do projeto (`#/projetos/<código>/arquivos`) é o **padrão de
  projeto** aplicado a ele: as séries que todo projeto tem (termo de
  abertura, USRS, relatórios de teste…). O PMO põe uma série no padrão e
  **todo projeto passa a tê-la**, com um botão *Criar* onde o PN do projeto
  ainda não existe;
- criar projeto é do PMO (e de `admin`); quem está na equipe quando o
  projeto nasce é avisado.
- quando o projeto tem página no site institucional (vínculo feito em
  **Administração › Site institucional**), a página do projeto no portal mostra
  o cartão **No site**: os números de impacto e a produção (artigos,
  apresentações, estudos, parcerias…) que estão no ar e os rascunhos. O
  supervisor acrescenta números e produção como rascunho; a gestão do site
  revisa e publica. Ver [O site institucional](#o-site-institucional).

### Trabalhos

Em `#/projetos/trabalhos` (`mod-trabalhos.js`, 2.23.0). Um trabalho é um
projeto pequeno: um conjunto de atividades, quase sempre passado a trainees.
Pode ser um estudo de viabilidade, o começo de um projeto, uma etapa de um
projeto que já existe ou uma campanha (estruturar os treinamentos, montar o
banco de fotos e ideias). Não tem nome: tem um **número**, que é o código
(`TRB-5`), e uma **referência** ("Projeto Calima (firmware)").

| Endereço | O que é |
|---|---|
| `#/projetos/trabalhos[/novo]` | os trabalhos, como cartões com o número em destaque |
| `#/projetos/TRB-5` | a ficha: PS de origem, datas, alocação, complexidade e esforço, escopo, justificativa, entregáveis, dependências, critérios de sucesso, o cenário (forças, fraquezas, oportunidades, ameaças), a equipe e o projeto, se houver |
| `#/projetos/TRB-5/quadro` | o quadro: é o quadro de Atividades do grupo do trabalho (`T5-1`, `T5-2`…), desenhado dentro da página |
| `#/projetos/TRB-5/documentos` | os documentos e registros do trabalho: arquivos do rol (sem padrão, como nos projetos) e links para o que mora fora |
| `#/projetos/alocacao` | **Pessoas e trabalhos**: uma linha por trabalho e, à esquerda, a galeria dos rostos. Arrastar um rosto para a linha põe a pessoa no trabalho; sem mouse, escolher o rosto e usar *Pôr aqui*. Passar o mouse mostra o que a pessoa já sabe e o que quer desenvolver. A outra visão lista cada pessoa com os trabalhos e projetos dela |

- a **equipe** é um grupo, `NRO_TRABALHO_<N>`, dentro de `NRO_TRABALHOS`;
  os **responsáveis** entram nele e cuidam dele (põem e tiram gente, editam
  o trabalho). Criar trabalho e trocar responsáveis é da gestão: admin,
  Depto. de Pessoal, liderança e PMO;
- **convidados** são gente de fora (integração, intercâmbio, convite,
  conveniência): entram nos trabalhos sem conta no SOMA, sempre com um
  **membro efetivo** (ativo e não trainee) que responde por eles. O e-mail
  só a gestão e o responsável veem;
- as **habilidades** de cada pessoa (o que já sabe, o que quer desenvolver)
  começam com as competências da inscrição no processo seletivo; cada um
  edita as suas em *Minhas habilidades*. A ficha do membro tem a aba
  **Projetos e trabalhos**, e o organograma mostra os de quem está em foco;
- **Importar a ficha (.docx)**: a ficha de trabalho em Word (a tabela do
  alto, as seções e o cenário) preenche o formulário do trabalho novo. Os
  responsáveis são achados pelo nome; "trabalho 1" vira `TRB-1`, que é link.

Migração: `db/2.23.0_trabalhos.sql`.

### O site institucional

Em **Administração › Site institucional** (`#/admin/site`, `mod-site.js`),
para `admin` e `pessoal`, em três abas:

| Aba | Endereço | O que se edita |
|---|---|---|
| **Páginas** | `#/admin/site` | cada projeto do site: nome, slug, fase, ordem, a **família** de cor (as secundárias da marca, uma por projeto), a **animação** da página, o projeto do SOMA vinculado, os textos em PT, EN e FR (frase, resumo e "por que existe"), áreas, imagem e publicação |
| **Números** | `#/admin/site/numeros` | os números de impacto: valor ou faixa, unidade, prefixo, rótulo nos três idiomas e a origem. Da **literatura**, fonte e link são obrigatórios; do **projeto**, é dado nosso. A prévia mostra como o site escreve |
| **Produção** | `#/admin/site/producao` | artigos, apresentações, estudos, parcerias, prêmios, patentes e software, com situação, data, link e, nas parcerias, a logo |

Número sem fonte verificável não entra. O site mostra pouco texto de
propósito: a animação, os números e a produção. Como cada parte aparece na
página está no README do repositório `website` ("Páginas de projeto").
Migração: `db/2.21.0_site_projetos.sql`.

## Arquivos

O controle de documentos e registros, em `#/arquivos` (`mod-arquivos.js`) — o
que a planilha NRO-PUB-001 fazia, com as regras do NRO-PUB-002, agora vivo. É
um PLM pequeno: cada arquivo tem código, revisão, status e quem mexeu por
último, e **nenhuma versão vale antes de alguém revisar**.

O código é `NRO-XXX-YYY-Z`:

| Parte | O que é |
|---|---|
| `XXX` | o **emissor** — departamento ou grupo que emitiu (`PES`, `PRO`, `PUB`…) |
| `YYY` | o **número de série** (SN): um por espécie de arquivo |
| `Z`   | o **part number** (PN): um por exemplar, quando existe mais de um — um relatório de teste por teste, um termo de abertura por projeto. Política não tem PN: existe uma só |

Toda série tem uma **cabeça**, o arquivo sem PN. O que a cabeça é — e o que
cada PN é — sai da **estrutura** da série: a coluna ao lado do título na
NRO-PUB-001. São três:

| Estrutura — a frase da coluna | A cabeça, sem PN | Cada PN | Exemplo |
|---|---|---|---|
| **Documento único** — "um documento para toda a equipe, sem template e sem filhos" | o próprio documento; revisa | — | `NRO-PES-015`, política de acesso ao LABBIO |
| **Template → documentos** — "um template, cada pn é um documento filho da série" | o template; revisa | um documento; revisa, por conta própria | `NRO-PRO-001` e o `NRO-PRO-001-3`, o termo de abertura de um projeto |
| **Template → registros** — "um template, cada pn é um registro filho da série" | o template; revisa | um registro; **não** muda depois de aprovado — a "Rev." dele é a do template usado | `NRO-PUB-003` e a `NRO-PUB-003-12`, uma ata |

Daí as três perguntas que todo arquivo responde — e que a tela dele mostra no
alto, em *O que é este arquivo*:

- **template ou arquivo real?** A cabeça de uma série com PN é template; todo
  o resto é arquivo real;
- **integrante de uma série (tem PN) ou arquivo único (não tem)?**
- **pode ser alterado?** Documento, sim (Rev. A, B, C…); registro, não; o
  template, sim — inclusive o de registros.

O `NRO-PUB-002` é o caso à parte: documento sem PN com subtipo template — o
modelo de base dos outros —, e a coluna de estrutura dele veio vazia.

**As pastas** (2.23.0). A primeira tela (`#/arquivos`) mostra o rol como o
Finder: cada **emissor** é uma pasta, na cor dele (uma família secundária da
marca, escolhida em *Configurações › Emissores*; sem escolha, a da ordem);
dentro, cada **série com PN** é uma pasta (`#/arquivos/PUB/003`) e o
documento único é um arquivo; dentro da série, o **template** e os **PNs**.
O ícone diz o formato (DOCX, XLSX, PPTX, MD, PDF), tirado do arquivo em vigor
ou, sem arquivo, da série; o template é de **vidro fosco**, com luz atrás. A
busca da pasta acha em qualquer nível abaixo dela. A estrutura técnica é a
mesma: só a tela muda. O botão *Pastas, Lista* troca a visão, e a escolha
fica no navegador.

**A lista** (a outra visão de `#/arquivos`) é a de todos os arquivos, como
uma lista do Drive: código, título, revisão, última alteração e quem a fez,
status. Filtra por **emissor** — escolher um leva ao rol dele
(`#/arquivos/PES`), que é a aba daquela planilha —, por status, natureza,
subtipo e classe; ordena por coluna; as séries com PN abrem os PNs logo
abaixo. No alto, quantas séries há de cada estrutura — clicar numa filtra.
*Exportar* devolve a planilha no mesmo formato da NRO-PUB-001, com a coluna
de estrutura.

O resto do módulo fica numa barra secundária, logo abaixo do título:
*Para revisar* (com a contagem, acesa quando há revisão esperando por você),
*Templates*, *Visão geral* (`#/arquivos/visao`, os números de cada emissor)
e, para o PMO e `admin`, *Configurações*.

**Adicionar** pergunta o que é antes de criar: um arquivo real numa série que
já existe — um PN, que nasce do template, e a tela diz antes se vai ser
documento ou registro — ou uma série nova, do PMO, já com a estrutura
escolhida. Revisão nova de um arquivo que já existe não é adicionar: é
*Enviar revisão*, na tela dele — mesmo código, letra seguinte.

**A tela de um arquivo** (`#/arquivos/NRO-PES-007`):

- a **barra de status** — rascunho, em revisão, ativo, obsoleto;
- **nasce de**: o template e a revisão dele que foi usada, com aviso quando
  o template já mudou;
- as **relações** num desenho: pais em cima, irmãos ao lado, filhos embaixo.
  O checklist de offboarding é filho do procedimento de desligamento: quem
  revisa o procedimento vê que o checklist precisa de conferência;
- o **registro de alterações**: quem criou o template (na revisão usada),
  quem criou o arquivo, quem enviou e quem revisou cada revisão, com o
  parecer;
- à direita, os **metadados** (o autor é quem criou *este* exemplar, não o
  template), o grupo revisor, *Baixar* e *Enviar revisão*.

A tela de um **template** tem outro fundo — papel de planta — e mostra **onde
ele é usado**: numa série com PN, os PNs dela, com a revisão do template que
cada um usou.

**Revisar.** *Enviar revisão* sobe o arquivo novo, que fica no mesmo código
com a letra seguinte e **pendente**: o grupo revisor da série é avisado no
sino e por e-mail (conforme a preferência de cada um), e até alguém dele —
que não seja quem enviou — aprovar, a versão em vigor continua sendo a
anterior. Quem envia diz o que mudou e **confere os pais e os filhos** do
arquivo: sem essa conferência o envio não sai. Revisão devolvida não gasta
letra. Registro aprovado não recebe revisão — erro num registro se corrige
com outro registro.

**Acesso.** O rol — código, título, revisão, status — é da equipe toda, como
a planilha era. O conteúdo segue a **classe** da série:

- **público** — toda a equipe lê;
- **controlado** — lê quem está no grupo do emissor, na equipe do projeto,
  no grupo revisor ou num dos grupos de leitura da série;
- **confidencial** — só os grupos de leitura e o grupo revisor.

Tudo pela pertença efetiva dos grupos. Os arquivos ficam no bucket privado
`arquivos` do Supabase Storage (até 50 MB cada), e a mesma regra vale lá: a
versão pendente só desce para quem enviou e para quem revisa.

**Configurações** (`#/arquivos/config`, do PMO e de `admin`): as séries —
título, natureza, subtipo, classe, grupo revisor, grupos de leitura —, os
emissores e o grupo de cada um, o padrão de projeto e qual grupo é o PMO e
qual é o pai dos projetos.

**Para começar**, depois de aplicar as migrações 19.0 a 22.0 (a 21.0 traz a
planilha como rol inicial; a 22.0, a estrutura de cada série pela coluna nova
dela):

1. em *Arquivos → Configurações → PMO e projetos*, escolha o grupo do PMO —
   sem ele, só `admin` administra a documentação;
2. escolha o grupo revisor de cada série (sem grupo revisor, quem revisa é o
   PMO);
3. ligue cada emissor ao grupo dele — é o que abre os arquivos controlados
   para o departamento;
4. anexe o arquivo das revisões A que vieram da planilha: elas entram
   aprovadas, mas sem arquivo (*Anexar o arquivo desta revisão*, na tela de
   cada um).

### Escrever o registro no portal

Uma ata, um relatório de teste: até a 25.0, era baixar o template, preencher
no Word e subir de volta. Desde a 26.0 a série pode ter um **formulário** — os
campos que o template pede —, e o PN se escreve na tela do arquivo
(`#/arquivos/NRO-PUB-003-12/escrever`, `mod-formularios.js`):

- criar um PN de uma série com formulário leva direto a escrever; na tela do
  PN, *Escrever no portal* (ou *Continuar escrevendo*, se há rascunho);
- os campos vêm nas seções do template, com o que já dá para preencher —
  quem redige, hoje, agora, o projeto do PN — e o que falta, à direita;
- o **rascunho grava sozinho** (`doc_formulario_rascunhos`), um por PN: quem
  mais mexe no arquivo continua de onde parou; a versão devolvida volta com
  o parecer, para corrigir;
- *Ver o PDF* desenha o documento no **modelo da NRO**, com a revisão **em
  vigor** do template — a ata em prosa e com as linhas numeradas, o relatório
  com a ficha, o roteiro em tabela e a legenda do status;
- *Mandar para revisão* gera o PDF, sobe para o bucket e cria a revisão
  pendente pelo mesmo caminho de quem sobe um arquivo — conferência dos pais
  e filhos, grupo revisor, sino e e-mail. A revisão guarda a definição e os
  dados que a geraram, e o título do PN ganha o complemento (a ata "de
  abril", o teste "da bancada 2"). O Word continua valendo: *Ou suba o
  arquivo pronto*.

Vêm dois formulários prontos, dos templates em uso: a **ata de reunião**
(`NRO-PUB-003`) e o **relatório de execução de teste** (`NRO-PRO-003`). Os
outros o PMO escreve em *Arquivos → Configurações → Formulários*: uma
definição em JSON (os campos — texto, parágrafo, data, hora, número, escolha,
pessoa, projeto, lista de pessoas, lista, tabela, redação — e, se quiser,
como se imprimem), conferida na hora pela tela e de novo pelo banco. Quando
o template muda de letra e o formulário não acompanha, a tela avisa.

**As declarações não moram no rol.** A `NRO-DIR-004` (declaração de vínculo)
e a `NRO-DIR-006` (declaração de participação em evento) são séries cujos PNs
são gerados sob demanda — o PN da de vínculo é o **registro do membro**; o da
de participação, o **número do evento** — e o arquivo não fica guardado. A
tela da cabeça diz isso no lugar da lista de PNs, sem *Novo PN*, e o banco
não aceita PN novo nelas (`doc_series.pn_origem`).

## Studio

O espaço da comunicação, em `#/studio` (`mod-studio.js`, o planejamento, e
`mod-criador.js`, a arte). Entra quem está num dos **grupos de acesso** ou num
dos **grupos aprovadores** escolhidos em *Studio › Configurações* (contando
subgrupos, como sempre), e `admin`.

### O criador

Em `#/studio/criar` — o mesmo caminho do gerador de assets do brand e do
gerador de publicações do processo seletivo, com mais liberdade. Tudo é
desenhado no navegador, em canvas, no **tamanho exato de cada rede**: feed
4:5, quadrado, stories, capa de reels, documento do LinkedIn (sai em PDF),
paisagem, thumbnail do YouTube e vídeo 16:9 e 9:16.

- **23 modelos**, em `#/studio/modelos`, cada um com prévia: *na mídia*,
  *projeto em foco* (carrossel de seis lâminas), *aniversário*, *parabéns a
  parceiros* (a logo do parceiro ao lado da nossa), *boas-vindas*,
  *conquista*, *evento*, *aviso*, *frase*, *dado*, *bastidores*, *carrossel
  educativo*, *vaga e processo seletivo*, *artigo publicado*, *agradecimento*,
  *data comemorativa*, *depoimento*, *enquete*, e os de vídeo — *thumbnail*
  (e capa de reels), *tela de encerramento* (com os espaços dos elementos do
  YouTube), *barra de nome* (PNG transparente, para ir sobre o vídeo) e
  *cartela de título* —, mais uma peça em branco;
- a peça é uma ou mais **lâminas** (o carrossel), cada uma com um de 17
  **leiautes** (capa, texto, lista numerada, número, citação, pessoa, evento,
  na mídia, parceiro, chamada final, foto, artigo, enquete, thumbnail,
  encerramento, barra de nome, cartela). Acrescentar, duplicar, reordenar e
  trocar o leiaute de uma lâmina não perde o texto;
- o **estilo** é da peça: dez temas da paleta oficial e da auxiliar (Void,
  Cortex, Soma, Íon, Plasma, Dendrito, Synapse, Aura, Papel, Mielina), nove
  acentos (e uma cor livre), decoração (rede neural, ondas, formas, confete),
  grade técnica, marcas de corte, destaque (`*palavra*` pinta, marca ou
  sublinha), alinhamento, tamanho do título, caixa alta, a posição e o
  tamanho da logo, **a logo do LABBIO ao lado da nossa**, rodapé e contador
  do carrossel. Nos temas claros, o acento de texto escurece para ler;
- **fotos**: a peça nova já vem com **fotos do banco** nas lâminas que pedem
  foto (na família da peça, sem repetir; *Do banco* troca por outra a cada
  clique). Também: enviar, da **galeria** (o banco de imagens, com a busca por
  tag e o crédito), do **Unsplash** (com a chave em *Configurações*, a busca
  acontece ali mesmo e o crédito entra sozinho), **da equipe** (o nome, o
  cargo e a foto da ficha, para aniversário e boas-vindas) ou por link. Cada
  uma com enquadramento, zoom e filtro (natural, preto e branco, duotone da
  marca, véu verde);
- **baixar** em três resoluções (a Alta é a de 1440 px, o máximo que o
  Instagram guarda), uma lâmina, todas num ZIP ou em PDF;
- **salvar no quadro** pede o plano — quando, onde, formato, pilar, quem
  responde, a legenda (o modelo sugere uma), o primeiro comentário, o texto
  alternativo, as contas para convidar como collab e as **notas para quem for
  publicar** — e sobe as artes na resolução Alta para o bucket privado
  `studio`. A peça inteira vai junto: a arte reabre para editar
  (`#/studio/POST-14/arte`). Uma peça que ainda não foi salva fica guardada
  no navegador, para continuar depois.

### Artes prontas

Para a arte feita fora do criador (Figma, Canva, um carrossel gerado por
código), **Subir artes prontas** (2.31.0) põe as imagens no Studio **como
estão**, sem redesenhar: PNG ou JPG, até 25 MB cada (o limite do bucket
`studio`), na ordem do nome do arquivo (01, 02… 10), com a prévia de cada uma
para reordenar ou tirar antes de salvar. Avisa quando os tamanhos não batem e
quando passam das 20 imagens de um carrossel do Instagram.

- No **topo do Studio**, ao lado de *Criar publicação*, o botão cria a
  publicação: o plano e as imagens na mesma janela. Entra em produção, ou
  direto em aprovação com *Salvar e mandar para aprovação*;
- na **página de uma publicação**, *Subir artes prontas* (sem arte) ou
  *Trocar as artes* troca as imagens. A arte nova é uma **versão nova**, pelo
  mesmo caminho do criador (`studio_publicacao_salvar` com as `imagens`):
  aprovada volta para aprovação, e as aprovações em curso eram da anterior.
  As imagens antigas saem do bucket. A peça do criador, se havia, sai junto
  (`peca` vazia): a arte passa a ser as imagens, e *Fazer no criador* começa
  uma peça nova. Uma ideia que ganha arte vai para produção.

Não há migração: as imagens vão para o mesmo lugar e o mesmo campo que as do
criador.

### O planejamento

Cada publicação tem código (`POST-14`) e anda por cinco colunas no **quadro**
(`#/studio`):

| Coluna | O que é |
|---|---|
| **Ideias** | esboços sem data — às vezes só uma frase e o tipo de publicação (`#/studio/ideias`, com pontos de partida por pilar) |
| **Em produção** | a arte e a legenda sendo feitas |
| **Em aprovação** | esperando o grupo aprovador |
| **Pronta para publicar** | aprovada: é só publicar na data |
| **Publicada** | no ar, com o link |

- **"Pronta" só se alcança pela aprovação.** Quem aprova é alguém de um grupo
  aprovador que **não** mandou a publicação para aprovação — a mesma regra das
  revisões de arquivo. Dá para exigir duas ou três aprovações. Devolver pede o
  porquê, e quem responde é avisado;
- **mexer na arte ou na legenda de uma publicação aprovada devolve para
  aprovação**: o que foi aprovado era a versão anterior. Notas, data e o resto
  do plano não contam;
- o **calendário** (`#/studio/calendario`) mostra o mês, com a cor do status;
  arrastar muda a data, e o que não tem data fica ao lado, para ser arrastado;
- na **véspera** da data, quem responde pela publicação (e quem aprova, se ela
  ainda não foi aprovada) recebe um lembrete no sino e **por e-mail** — o
  único aviso do Studio que sai por e-mail mesmo para quem escolheu resumo ou
  "só no portal": é compromisso com dia marcado. O `pg_cron` roda o lembrete
  de hora em hora, das 8h às 20h; sem ele, quem abre o Studio dispara;
- a página da publicação (`#/studio/POST-14`) tem a arte para baixar (uma a
  uma ou num ZIP), o plano, a aprovação, o histórico e, para quem publica, o
  passo a passo de cada rede (como convidar um colaborador no Instagram, onde
  vai o link no LinkedIn…).

A classificação vem dos blogs de conteúdo: o **pilar** diz por que publicar
(educar, inspirar, conectar, entreter, institucional, convidar), o **tipo** diz
o que é (aniversário, na mídia…), o **formato** diz o que ela é na rede
(imagem única, carrossel, stories, reels, documento, vídeo, só texto) e as
**redes** dizem onde.

### O banco de imagens

Em `#/studio/banco` (`mod-fotos.js`, 2.24.0; o nome e a avaliação de agora,
2.26.0): é por aqui que as fotos entram no banco de imagens da marca, a
galeria da Marca. Uma decisão basta, sem votação:

- **Para avaliar**: uma foto de cada vez, dentro de uma peça da NRO (Feed
  4:5, Story 9:16, Banda 1:1, Site 4:5), na paleta escolhida ou na família do
  tema (*Auto*), com o tema, as tags, o autor, a origem e o link do banco.
  *Aprovar* põe no banco na hora, e a foto guarda a peça e a paleta em que foi
  vista; *Rejeitar* tira a foto de vista (não há tela de rejeitadas); *Pular*
  deixa para o fim da fila. Arrastar o cartão para a direita aprova, para a esquerda rejeita e
  para cima pula; as setas fazem o mesmo, **Z** desfaz a última decisão e
  **E** (ou tocar na foto) troca a peça. Os temas filtram;
- **fotos novas, só o admin**: *Pôr por link* lê endereços do Unsplash e do
  Pexels colados (um por linha ou todos juntos, também os em português);
  *Buscar nos bancos* busca no Unsplash e no Pexels, com as chaves de
  *Configurações*. As fotos vão para a avaliação, com o tema e as tags; uma
  rejeitada posta de novo (a foto continua no banco de dados, só fora de vista)
  volta para a avaliação;
- **o endereço da imagem**: com a chave do banco, a página pergunta à API pela
  imagem e a guarda no banco de imagens (`fotos.imagem`). É ela que o criador
  usa no canvas; sem ela, a foto aparece na galeria, mas não entra numa peça.

Aprova e rejeita a gestão do Studio (quem aprova as publicações, e `admin`);
fotos novas, só `admin`. Quem só entra no Studio vê a avaliação, sem decidir.
Os endereços antigos, `#/studio/curadoria` e `#/studio/banco/rejeitadas`, levam ao banco de imagens. O banco
também se lê sem conta, pela função `fotos_banco_publico` (as aprovadas, só
os campos públicos): é por ela que o Claude busca fotos para peças,
wallpapers e banners.

### Configurações

Em `#/studio/config`: os **grupos de acesso** e os **grupos aprovadores**,
quantas aprovações bastam e o lembrete; as **contas** da equipe em cada rede,
com o usuário (entra no rodapé das artes e na tela de encerramento) e o
**link** (entra no rodapé dos e-mails do Full mailer; sem link, o e-mail monta
o endereço pelo usuário quando a rede permite), e as chaves do Unsplash e do
Pexels (2.24.0);
a **imprensa do site** — os vídeos e as matérias da seção *Quem somos* do site
institucional e da página *A NeuroDynamics* do site do processo seletivo, que
os dois leem na hora por `site_imprensa_publico()`; e os **recursos de
imagem** — pastas do Drive, álbuns compartilhados, repositórios com fotos da
equipe.

Acesso e contas são da gestão do Studio (admin e quem aprova); a imprensa,
dela e de `admin`/`pessoal`, como o painel do site; os recursos, de quem
entra no Studio.

## Treinamentos

A formação da equipe, em `#/treinamentos` (`mod-treinamentos.js`). Todo mundo
faz; **gere** — cria, edita, publica, atribui e acompanha — quem é `admin`, do
Depto. de Pessoal ou de um dos **grupos gestores** escolhidos em *Treinamentos ›
Configurações* (contando subgrupos, como sempre).

### O que é um treinamento

| Parte | O que é |
|---|---|
| **Código** | `NRO-TRE-003`, dado pelo portal (o seguinte ao último, ou um número escolhido ao criar). O prefixo `TRE` fica reservado: Arquivos não aceita um emissor com ele |
| **Revisão** | `Rev. A`, `B`, `C`… fora do código, como nos arquivos. Uma revisão por vez é rascunho; publicar dá a letra seguinte |
| **Módulos** | o corpo de cada um em Markdown — texto, vídeos do YouTube, links para os arquivos (`arquivo:NRO-PES-015`), outros treinamentos e as telas do portal — mais os links relacionados |
| **Verificação de conhecimento** | opcional por módulo: questões de uma correta, de várias corretas ou de verdadeiro e falso, cada uma com a explicação |
| **Atribuição** | a grupos (ou à equipe inteira), obrigatório ou opcional. Atribuir a `NRO_PROJECTS` atribui a quem está em cada projeto |
| **Dados** | resumo, categoria, carga horária, nota mínima (a padrão é 70%), validade em meses (segurança, por exemplo) e o responsável |

### Fazer

- **Para você** (`#/treinamentos`) é o que os grupos da pessoa pedem: os
  obrigatórios primeiro, depois os que estão em andamento e os recomendados.
  **Todos** é o catálogo — qualquer um faz qualquer treinamento publicado; a
  atribuição só diz o que é obrigatório para quem. O **início** mostra os
  obrigatórios por fazer, e a busca acha os treinamentos pelo código e pelo nome;
- a página do treinamento (`#/treinamentos/NRO-TRE-003`) tem o programa e onde a
  pessoa está; cada módulo tem endereço (`#/treinamentos/NRO-TRE-003/2`);
- os **vídeos** aparecem no mesmo player da seção *Quem somos* do site
  institucional — o palco 16:9, o botão de vidro, a barra Synapse e a linha com
  o número, o título e a fonte —, e o player do YouTube (youtube-nocookie) só
  desce quando a pessoa aperta o play;
- módulo sem verificação se conclui lendo; com verificação, passando nela. A
  correção é **no banco** (`treinamento_responder`): o gabarito nunca desce para
  quem faz o treinamento. Cada questão vale um ponto, tudo ou nada; reprovado, a
  pessoa sabe quais errou, não qual era a certa; aprovado, recebe as explicações.
  Dá para tentar de novo quantas vezes precisar, e vale a melhor nota;
- o último módulo **fecha o treinamento**: a conclusão fica no perfil da pessoa
  com um código de certificado (`CERT-XXXX-XXXX`) e uma fotografia do que foi
  concluído — nome, título, revisão, carga horária, nota e os módulos. O
  **certificado** sai em PDF (A4 deitado, com a faixa Cortex, a rede neural
  sorteada do código, as marcas da NRO e do LABBIO e quem assina), com uma
  camada de texto por baixo, para o PDF se buscar e se copiar;
- **Meus certificados** junta os de cada um, e qualquer membro confere um
  certificado pelo código (`#/treinamentos/certificado/CERT-…`);
- a **ficha** do membro, em Equipe, ganha a aba **Treinamentos**: o que é
  obrigatório para a pessoa, onde ela está e os certificados.

### Revisar sem perder quem já fez

Publicar uma revisão pergunta se ela **pede que todos refaçam**. Sem isso (uma
correção de texto, um vídeo trocado), quem concluiu a anterior continua em dia,
e quem estava no meio leva para a revisão nova os módulos que **não mudaram
nada**. Com isso, quem concluiu volta a dever o treinamento e é avisado — o
certificado da revisão anterior continua no perfil. Um treinamento com
**validade** vence depois dos meses dela, e refazer é recomeçar do zero.

Quem deve um treinamento obrigatório (na primeira publicação, quando uma
revisão pede que refaçam e quando passa a ser de um grupo seu) recebe o aviso no
sino e por e-mail, conforme a preferência de cada um.

### Escrever com um agente de IA

O texto de um treinamento é **um arquivo Markdown**: um cabeçalho (título,
resumo, categoria, carga horária) e os módulos, cada um começando por `# `, com
as seções `## Links relacionados` e `## Verificação de conhecimento` no fim. O
**README de conteúdo** explica o formato inteiro, o tom da equipe, como pôr
vídeos e links, como escrever boas questões e como transformar um link ou um
documento num treinamento nosso — é o arquivo que vai junto do pedido ao agente.

1. Em *Treinamentos › Configurações › README de conteúdo*, baixe o README
   **com as referências**: ele desce com a lista dos arquivos e dos treinamentos
   que existem, para o agente não inventar código nenhum;
2. copie o **pedido-modelo** e complete o tema, o público, as fontes e os
   vídeos;
3. o que o agente devolver, cole em *Novo treinamento › De um texto* (ou, num
   treinamento que já existe, em *Importar texto*, no editor). O portal lê o
   texto, mostra o que precisa de conserto — link que o portal não abre, questão
   sem a certa marcada, vídeo sem link do YouTube, marca `[VÍDEO A GRAVAR]` — e
   cria o rascunho;
4. revise no editor, veja a **pré-visualização** (com o gabarito marcado) e
   publique.

O README é da equipe: dá para editá-lo ali mesmo e baixá-lo; sem edição, vale
o padrão do portal, que mora em `mod-treinamentos.js` ao lado do leitor do
formato que ele descreve. **Exportar**, no editor, devolve o treinamento no
mesmo formato — é assim que se pede a um agente a Rev. B de um treinamento que
já existe.

### O editor

Em `#/treinamentos/NRO-TRE-003/editar`: os módulos (título, corpo com barra de
atalhos para negrito, subtítulo, passo a passo, link, arquivo, vídeo e caixa de
dica, e a alternância escrever/ver), os links relacionados e as questões, um
painel com **o que impede publicar**, a atribuição, o "o que mudou" da revisão,
as revisões anteriores e arquivar ou excluir (excluir só o que nunca foi
publicado). Os dados valem na hora; o conteúdo mora no rascunho, grava sozinho
e só vale ao publicar. *Acompanhamento* mostra quem deve, quem está em dia e
quem começou, e baixa a planilha.

## Documentos emitidos e a validação

O SOMA **emite** documentos: a declaração de vínculo e a declaração de
participação em evento. Nenhum arquivo fica guardado — cada emissão ganha um
**código verificador** (12 caracteres, `Q8RT-5WZN-2KDH`), um **código de
controle** (o SHA-256 do que foi impresso) e a fotografia do que o documento
diz, em `doc_emitidos`. A segunda via sai igual, com o mesmo código.

Todo documento emitido sai no **modelo da NRO** (`doc-nro.js`, o desenho do
NRO-PUB-002) e leva no rodapé de cada folha a **legenda de autenticação**: o
QR Code, a certidão de emissão ("documento emitido pelo SOMA… dispensa
assinatura"), o código verificador, o de controle e o endereço de validação.
Sem assinatura, e sem finalidade escrita à mão: a declaração só afirma o que o
SOMA registra.

**Declaração de vínculo** (`#/servicos/declaracao`, `mod-documentos.js`). A
primeira folha: nome, CPF, cargo e desde quando — ou de quando a quando, para
quem saiu —, e o parágrafo que apresenta a NeuroDynamics. A segunda: o
**registro de formação e de participação em eventos** — os treinamentos
concluídos e os eventos aprovados. A tela mostra antes o que vai sair e avisa
o que falta na ficha. O Depto. de Pessoal emite a de qualquer pessoa
(`#/servicos/declaracao/<registro>`). O PN é o registro: a do 17 é
`NRO-DIR-004-17`.

**Eventos e participações** (`#/servicos/eventos`). O registro da
participação da equipe num evento externo — um congresso, uma feira, uma
palestra — vira o `EXT-14`: nome, como a equipe participou, modalidade,
local, data (e até quando), horário, horas dedicadas e os participantes —
membros, e externos só com nome e e-mail, cada um com a sua função e, se
diferentes, as suas horas. Depois de o evento acontecer, vai para
**aprovação**, como uma publicação do Studio: aprova quem está nos grupos
escolhidos (e `admin`), nunca quem mandou, e são necessárias **duas** aprovações
(o número é configurável). Mexer num evento em aprovação cria a versão
seguinte, e as aprovações recomeçam. Aprovado, cada participante ganha a sua
**declaração de participação** (`NRO-DIR-006-14`) e um **e-mail** com o link
— o externo também. Reabrir para corrigir revoga as declarações emitidas; a
validação passa a dizer isso.

**A validação** mora em [`auth.neurodynamics.dev`](auth/README.md): uma
página pública, sóbria de propósito, em que quem recebeu o papel digita o
código (ou lê o QR Code) e vê o que foi impresso — com o CPF mascarado —, se o
código de controle confere e se o documento foi revogado. A segunda via da
declaração de participação sai de lá também, porque o externo não tem conta
no portal. É a única porta aberta à chave anônima: `doc_validar()`.

## Cofre de senhas

As contas da equipe num lugar só (`#/servicos/cofre`, `mod-cofre.js`). Cada
acesso do **catálogo de acessos** pode ter uma ou mais contas: o endereço, o
usuário, a **senha** — gerada no SOMA, com o tamanho e os caracteres que o
serviço aceitar —, o segredo do **código de duas etapas** e as **notas
secretas** (códigos de recuperação). O que é segredo mora no **Vault** do
Supabase, cifrado com uma chave que fica fora do banco: a tabela guarda só o
identificador, e um backup não traz senha nenhuma.

- **Quem usa** uma conta: os grupos dela (contando os subgrupos) e quem tem o
  acesso do catálogo **concedido na ficha** — o mesmo que *Solicitação de
  acesso* concede. Saiu do grupo, perdeu o acesso: perdeu a conta.
- **Entrar e copiar**: o usuário, a senha e o código em um clique cada. A
  senha vista some sozinha em 20 segundos, e a área de transferência é limpa
  em 60. **Tudo o que sai fica registrado** — quem viu, quem copiou, quem
  gerou código, e quando.
- **O código de duas etapas** (TOTP, RFC 6238) é calculado **no banco**, a
  cada pedido: o segredo do 2FA não volta ao navegador depois de guardado, e a
  equipe não depende do celular de uma pessoa só. Para ligar, cola-se a chave
  que o serviço mostra — ou um print do QR Code —, e a tela dá o código de
  agora, para terminar a configuração no serviço.
- **A troca periódica**: cada conta tem prazo (o padrão é 180 dias). A partir
  de 14 dias antes, quem mantém recebe o aviso no sino e por e-mail, toda
  semana; a senha de quem viu e depois saiu da equipe fica marcada como
  **exposta**. A troca gera a senha nova e guarda a anterior por 30 dias —
  se o serviço não aceitou a nova, ninguém fica trancado do lado de fora.
- **Quem mantém**: os responsáveis de cada conta e a **gestão do cofre** —
  `admin` e os grupos que `admin` escolhe. A gestão cadastra, vê as contas de
  todos, os acessos ainda sem conta, o registro de uso inteiro e exporta o
  **registro de contas digitais** (`NRO-DIR-003`) no modelo da NRO — sem
  segredo nenhum.

## Aproveitamento de AACC

Membros e egressos pedem ao colegiado do curso o aproveitamento da
participação na equipe como **Atividade Acadêmica Curricular Complementar**,
nos termos da Resolução nº 02/2019 da Congregação da Escola de Engenharia da
UFMG (`#/servicos/aproveitamento`, `mod-aproveitamento.js`;
`membro.neurodynamics.dev/aproveitamento` leva até lá). O relatório é escrito
no template LaTeX do brand (`templates/aacc`, em
[brand.neurodynamics.dev](https://brand.neurodynamics.dev)); o SOMA conduz o
resto, em quatro passos e duas aprovações. O alto da página mostra os passos
com o mesmo contador do Arquivos (`arq-etapas`): ficha, enquadramento,
relatório, envio e aprovação.

1. **A ficha.** Os campos do recadastro (os de *Dados pessoais* da ficha,
   com os **pronomes**: ela, ele ou elu, com que o relatório concorda) e os
   dados acadêmicos: o **curso**, de uma lista (as engenharias da UFMG e os
   cursos da EEFFTO, da Faculdade de Medicina, da Escola de Enfermagem, do
   ICEx e da FACE, ou *Outro curso*, escrito), a matrícula e o semestre de
   ingresso. O curso escolhe as competências das DCN que o relatório mostra;
   a lista (`AAC_CURSOS`) espelha a de `nro/competencias.tex`, no brand. A
   entrada e a saída da equipe são do Depto. de Pessoal, e é por elas que se
   contam os semestres; se estiverem erradas, a tela abre a *Outra
   solicitação* já escrita.
2. **O enquadramento.** O painel mostra os semestres letivos de participação
   pela regra da classe LaTeX (conta o semestre com ao menos quatro meses,
   sem os afastamentos aprovados, e posterior ao ingresso, art. 5º) e o que
   a resolução permite: equipe de competição estudantil (EQC, art. 11, 3
   créditos por semestre; a participação no Cybathlon está no SIEX como a
   ação *Competição Cybathlon 2024*, nº 205234), extensão com registro no
   SIEX (EXT) e vivência profissional (VPC, 1 crédito a cada 300 h), com a
   estimativa de cada um. Iniciação científica não entra: não é o que a
   equipe oferece a todos. Para quem é de curso que não segue a Resolução
   02/2019, há o **OUT**: o nome do enquadramento e a norma do Colegiado,
   que o `soma.tex` põe no lugar da norma da Escola de Engenharia; os
   créditos ficam a definir pelo Colegiado, e não há alternativas. A pessoa
   escolhe o principal e as alternativas para o colegiado que não acolher o
   principal. Guardar cria o pedido, `AAC-7`, cujo relatório é o
   `NRO-PES-020-7`.
3. **O relatório.** O ZIP do template, com o `soma.tex` do pedido: o que o
   SOMA sabe da pessoa (a ficha, o supervisor, os projetos, os afastamentos e
   os treinamentos concluídos), o PN e o enquadramento. Escreve-se no
   Overleaf; há um botão para baixar só o `soma.tex` de novo.
4. **O envio.** O PDF final. A tela lê os metadados que a classe grava
   (documento, modo, pendências, enquadramento, a folha reservada), confere o
   que o banco vai conferir, calcula o SHA-256 e sobe o arquivo para o bucket
   privado `aproveitamento`, na pasta da pessoa.

**As aprovações.** Uma pessoa de cada etapa, na ordem da configuração
(`NRO_PMO`, `NRO_PESSOAL` e `NRO_COORD_OFFICE`, a Diretoria, na semente),
nunca quem pediu e nunca a mesma pessoa em duas etapas da mesma versão. Cada
etapa é avisada no sino; quem pediu, por e-mail, a cada passo. Qualquer etapa
devolve, com o motivo, e o envio seguinte recomeça da primeira. Na última, a
Diretoria **indica o professor orientador** (título, nome, e-mail
institucional, departamento e unidade acadêmica; os títulos com a abreviatura
certa: Prof.ª, Dr.ª, Ma., Me.): ele
recebe um **link pessoal** por e-mail (`aproveitamento/?p=…`, válido pelo
prazo da configuração) e, sem conta no portal, lê o relatório, dá a nota pelo
barema (de meio em meio ponto; mínima de 60, art. 3º, II) e aprova ou
devolve. A aprovação dele é a que vale para a UFMG.

**A folha de aprovação.** Aprovado pelo professor, o banco emite a folha
(`doc_emitidos`, tipo `aproveitamento`), com código verificador, conferível em
`auth.neurodynamics.dev`. Ela leva a logo original no cabeçalho
(`marca/logo-imagotipo-black.png`, como os outros documentos), o **selo solene**
(`selo-solene.png`, do design system, só para atos de chancelaria), as
aprovações de cada etapa, a declaração e a nota do professor com o barema, o
e-mail, o departamento e a unidade dele, e a legenda de autenticação. O
**PDF final** é o relatório com a folha desenhada sobre a folha reservada (a
página 2): o número de páginas não muda, e os marcadores e links do relatório
continuam valendo. Na capa, o *Pendente* da avaliação da equipe vira
*Aprovada em* e a data, na posição que a classe grava na palavra-chave
`avaliacao`. Quem pediu entrega o PDF ao colegiado. Se o colegiado apontar
algo, a pessoa **reabre**: a folha é revogada (a validação passa a dizer
isso) e o relatório corrigido passa pelas aprovações outra vez.

**As configurações** (`admin` e Depto. de Pessoal): as etapas (o grupo e o
nome de cada uma na folha), o domínio do e-mail do professor, a validade do
link e o endereço do template.

### O modo restrito: quem saiu da equipe

Desde a 2.18.0, a conta ligada a um membro Desligado, Egresso ou Sob demanda
não lê nada do banco (`conta_ativa()` falsa, e a política restritiva
`conta_ativa` em toda tabela). Na **2.22.0**, Desligado e Egresso voltam a
entrar, no **modo restrito**, para pedir o aproveitamento; Sob demanda
continua com "Acesso encerrado.".

- **A entrada.** `abrirPortal()` pergunta `inicio_restrito()` quando a conta
  não está ativa: com `status: ok`, o portal abre no modo restrito
  (`abrirModoRestrito`, `body.modo-restrito`), com "Modo restrito" no lugar
  do papel. Sem a migração, ou para Sob demanda, a sessão termina como antes.
- **O que abre.** O início, `#/servicos/aproveitamento` e `#/servicos/feed`.
  As outras rotas voltam ao início (`#/servicos` leva ao aproveitamento). O
  menu é só Serviços, com esses dois itens. Sem busca, sino, push, rodapé
  vivo, obrigações de entrada nem troca de foto; o rodapé esconde a Ajuda,
  as preferências de avisos e o Google Agenda (`.so-equipe`).
- **O início.** O quadro de avisos e os links úteis vêm de
  `inicio_restrito()` (o link do portal que a conta não abre fica de fora);
  o calendário da semana, de `agenda_itens()`, que para essa conta devolve
  só os eventos abertos à equipe e os marcos da equipe, sem ausências, sem
  link de reunião e sem pauta, e se lê sem abrir a Agenda; as últimas
  publicações, de `feed_lista()`, só as que estão no site. O placar, as
  tarefas e os abertos por último ficam no lugar, sob um **vidro**
  (`cardVidro`, `.ini-vidro`): o título nítido, a forma do widget fosca e o
  selo "Só para quem está na equipe". Embaixo do vidro não há dado nenhum:
  o banco não manda.
- **O aproveitamento.** As funções de quem pede reconhecem a pessoa por
  `aacc_registro_atual()`, que aceita Desligado e Egresso; as de quem aprova
  continuam com `portal_registro_atual()`, e `aacc_aprovador` e
  `aacc_decide_etapa` recusam quem saiu, mesmo com os grupos de antes na
  ficha. Sem a data de saída na ficha, "Pedir a correção" abre a
  solicitação ao Pessoal por `aacc_pedir_correcao()` (o mesmo protocolo e o
  mesmo card), uma de cada vez.

Migração: `db/2.22.0_modo_restrito.sql` (rode de novo depois de qualquer
nova execução da 2.20.0, que reescreve as funções do aproveitamento).

## E-mails

O Full mailer e os envios programados, em `#/admin/emails` (`mod-mailer.js`).
É tela inteira, com três seções:

- **Escrever**: o comunicado no padrão visual da NeuroDynamics, com a prévia
  ao lado (computador ou celular). O **remetente** é a área que assina: P&D,
  Clínica, Depto. de Pessoal, Relações Institucionais, Marketing ou
  **Leadership**, a liderança institucional. Cada uma assina com o próprio
  nome (`Leadership | NeuroDynamics`) e as próprias cores: os departamentos em
  tons claros e distintos entre si; a Leadership no verde profundo com a logo
  lima. Os ícones das redes vêm dos links de Studio › Configurações ›
  Contas. `{{primeiro_nome}}` vira o primeiro nome de cada pessoa no envio
  programado; ao copiar ou baixar, a marca sai. O botão aceita uma tela do
  portal (`#/agenda`), que vira o endereço completo no e-mail.
- **Programados**: a fila e o histórico. Programar leva o e-mail pronto à
  fila, para a equipe toda, para grupos (com os de baixo) ou só para quem
  programa, como teste; a janela diz quantos recebem e quem está sem e-mail
  na ficha. A Edge Function `notificar-email` passa a cada minuto (desde a
  32.0; ver [Avisos](#avisos-no-sino-por-e-mail-e-no-aparelho)) e envia o que
  venceu. Na fila, dá para ver, reagendar e cancelar; no alto, o card *A fila
  de envio* diz se ela está andando sozinha e tem o **Rodar a fila agora**.
- **Pílulas de conhecimento**: e-mails curtos que apresentam e relembram o
  que o SOMA faz, cada um assinado pela área a que interessa e endereçado aos
  grupos certos. Vinte e sete vêm prontas (do placar do LABBIO aos avisos do
  NRO Docs; as onze últimas, da 2.40.0, sobre o que chegou depois de
  setembro). **Programar série** põe as marcadas na fila, uma a cada quatro
  dias, sem cair em fim de semana e sem repetir o que já está na fila; pílula
  de grupo que não existe mais fica de fora, com aviso.
- **Datas comemorativas** (2.40.0), na mesma tela, abaixo das pílulas: o
  roteiro com `data_anual` (`12-24`) sai uma vez por ano, na data e na hora
  dele, e fica fora da série. Vêm o Natal (24/12, 9h) e o Ano Novo (31/12,
  10h), da Leadership para a equipe toda. **Programar as datas do ano** põe
  na fila as que ainda não têm envio; a tela avisa quando uma data ativa está
  a menos de 30 dias sem envio. `{{ano}}` e `{{ano_seguinte}}` viram o ano da
  data do envio, e a data no cabeçalho do e-mail programado é a do envio.

Escrever e copiar: gestão e Comitê de Seleção. Programar e mexer nas
pílulas: `admin` e `pessoal`, a mesma regra das funções do banco.

## OKRs

O planejamento estratégico da equipe, em `#/okrs` — veio do SOMA · Gestão
(`mod-okrs.js`). É uma árvore de objetivos, do **estratégico** ao **tático**
e ao **operacional**, desenhada numa **tela infinita**, como um quadro do
Miro: os estratégicos em cima e, abaixo de cada objetivo aberto, só os
**desdobramentos** dele, ligados por fios como num organograma. Abrir um
objetivo não fecha o outro; o que está aberto fica guardado no navegador.
Arrastar o fundo move a tela; **a roda do mouse dá zoom** onde o cursor está
(e o pinçar também); `Shift` e a roda, ou o trackpad de lado, movem; os
botões no canto dão zoom, enquadram tudo e recolhem. Os cartões mostram o
**título inteiro** (2.17.0): a altura acompanha o texto, e cada nível do mapa
fica com a altura do maior cartão dele, para os fios continuarem retos.

- cada objetivo tem **código** (`OE1`, `OT1.2`, `OP1.2.1`), responsáveis,
  eixo, prazo com o trimestre, status e **comentários** — mudar status ou
  prazo deixa um registro automático;
- o **progresso** de um objetivo é a fração dos objetivos-ponta do
  desdobramento que já foram concluídos (os cancelados ficam de fora);
- cada objetivo tem endereço (`#/okrs/OT1.2`), e os estratégicos são os
  subitens de OKRs no menu lateral;
- todos veem; **criar e excluir** é de `admin` e `pessoal`; **editar e mover
  o status** é deles e dos responsáveis do objetivo.

## Processo seletivo

Os bastidores do processo seletivo, para o Comitê de Seleção (`admin`,
`pessoal` e `selecao`), em `#/selecao` — também veio do SOMA · Gestão
(`mod-selecao.js`). O site público, `selecao.neurodynamics.dev`, é o outro
lado: inscrição, acompanhamento, agendamento e as páginas da dinâmica leem
daqui o que foi publicado. Cada aba tem endereço e é subitem de Seleção no
menu:

| Aba | O que tem |
|---|---|
| **Visão geral** | métricas, funil, pendências e os próximos horários |
| **Candidatos** | a lista com busca e filtro, movimentação em lote, exportação CSV e a ficha (`#/selecao/candidatos/<id>`): dados, competências, avaliações, e-mail de confirmação e a integração ao quadro |
| **Avaliação** | por fase, cada membro do comitê dá nota por critério; a nota do candidato é a média |
| **Agenda** | as janelas de dinâmica e entrevista que o candidato escolhe no site, com presença. A entrevista é online: no lugar do local vai o link da chamada (o botão "Criar no Meet" abre uma sala, e o link é colado ali), e quem abre a janela fica registrado como responsável: as entrevistas reservadas entram na agenda dele (camada *Entrevistas do PS*). A entrevista é individual: cada horário tem uma vaga, e o campo "Vagas por horário" só aparece na dinâmica. No horário: reagendar o candidato, mudar dia, hora ou link, excluir, sempre avisando por e-mail |
| **Dinâmica** | painel, roteiro, desafio, critérios e janelas — tudo o que as três páginas da dinâmica mostram no dia |
| **Publicações** | edital, avisos e resultados: o site só mostra o que estiver publicado |
| **FAQ** | as perguntas frequentes do site |
| **Configurações** | a edição, o cronograma público e quem está no comitê |

Duas coisas que a unificação trouxe de graça:

- **cada ficha tem endereço.** No SOMA a navegação era por `showView()`, sem
  URL — não dava para mandar "olha a ficha da fulana" por mensagem;
- **quem não tem o papel não baixa o código.** O `mod-gestao.js` só desce
  para quem abre a rota, e a rota só abre para quem pode. A barreira de
  verdade continua sendo a RLS do banco — isto é só não oferecer porta
  fechada, e não pesar no celular de quem nunca vai usar.

### Os e-mails das entrevistas (31.0)

A entrevista individual é online. Os e-mails saem pela Edge Function
`notificar-email`, com o remetente "Processo Seletivo | NeuroDynamics":

- **ao candidato**, quando ele reserva o horário no site: dia, hora, quem
  conduz e o link da chamada, com o botão para entrar e o atalho para o
  Google Agenda. A página de acompanhamento mostra o mesmo link;
- **ao candidato**, quando a equipe reagenda (move para outro horário ou muda
  o dia e a hora do horário), com o horário antigo riscado, o novo, o link e o
  motivo; quando só o link muda; e quando o horário é excluído, com o botão
  para escolher outro;
- **a quem abriu os horários**, na véspera, a partir das 18h: as entrevistas
  do dia seguinte, cada uma com o perfil do candidato (curso, áreas,
  motivação, a nota da dinâmica, os links do Lattes, GitHub, LinkedIn e
  portfólio), o link da chamada e a ficha no portal. Se a lista mudar depois
  disso, sai um resumo atualizado.

O link do Meet não é gerado pelo portal: criar a sala pede a API do Google
Agenda com a conta de cada membro. "Criar no Meet" abre uma sala nova no
navegador; o membro copia o endereço e cola na janela de horários.

## Conteúdo

| Arquivo        | O que é |
|----------------|---------|
| `index.html`   | A casca e o plano do membro (`#/`, `#/equipe`, `#/servicos`, `#/servicos/pedidos`), o rodapé e o que as telas dividem |
| `mod-agenda.js` | A agenda no modelo do Google: dia, semana, mês, a página do evento e as configurações (`#/agenda`, `#/agenda/evento/<id>`, `#/agenda/config`) |
| `mod-escala.js` | O evento com escalas: a grade de quem está em cada horário, a cobertura, a confirmação própria e de colegas, e os dias e as colunas no formulário. Carregado pela agenda |
| `mod-presenca.js` | Equipe › Presença: no LABBIO agora, placar, status do dia, intervalos e folhas de check-in (`#/equipe/presenca`) |
| `rsvp.html` | A resposta a um convite pelo link do e-mail, sem login |
| `mod-atividades.js` | O quadro de trabalho de cada grupo (`#/atividades`) |
| `mod-gestao.js`| Quadro de pessoal, ficha e auditoria (`#/equipe/quadro`, `#/equipe/<registro>`) |
| `mod-admin.js` | Os painéis da gestão (`#/admin`, `#/admin/<painel>`), inclusive Links úteis |
| `mod-relatorios.js` | Portaria, assinatura, e-mails, autorizados e quadro completo |
| `mod-mailer.js` | O Full mailer em tela inteira, os envios programados e as pílulas de conhecimento (`#/admin/emails`, `/programados`, `/pilulas`) |
| `mod-okrs.js`  | O planejamento estratégico: a árvore de objetivos numa tela infinita (`#/okrs`, `#/okrs/<codigo>`) |
| `mod-versoes.js` | As notas de cada versão (`NOTAS_VERSAO`) e os bugs e sugestões da equipe (`#/versoes`, `#/versoes/comentarios`) |
| `mod-selecao.js` | O processo seletivo, por dentro: as oito abas do Comitê de Seleção (`#/selecao`, `#/selecao/<aba>`) |
| `mod-projetos.js` | Os projetos: equipe, supervisor, Pokémon e rol (`#/projetos`, `#/projetos/<código>`) |
| `mod-arquivos.js` | O controle de arquivos: a lista de todos os arquivos (filtra por emissor), tela do arquivo, revisões, templates, visão geral e configurações (`#/arquivos`, `#/arquivos/<código>`) |
| `mod-studio.js` | O planejamento do Studio: quadro, calendário, ideias, a publicação e as configurações (`#/studio`, `#/studio/POST-14`) |
| `mod-treinamentos.js` | A formação da equipe: para você, o catálogo, o módulo com a verificação, os certificados em PDF, o editor com a importação do texto dos agentes de IA, o acompanhamento e o README de conteúdo (`#/treinamentos`, `#/treinamentos/NRO-TRE-003`) |
| `mod-criador.js` | O criador do Studio: o motor de desenho, os 23 modelos, o editor, a galeria, baixar e salvar no quadro (`#/studio/criar`, `#/studio/modelos`) |
| `studio/` | As marcas que o criador desenha: o imagotipo da NRO, o símbolo e a logo do LABBIO (do repositório do site), servidas daqui para o canvas poder exportar |
| `admin.html`   | Encaminhamento — o painel virou `#/admin` |
| `quiosque.html`, `quiosque.css`, `quiosque.js` | O quiosque do check-in do LABBIO, para a tela da entrada: entra uma vez com a conta do quiosque (sem segredo no código), widgets que giram, a chegada e a hora do dia; `?layout=b` para a composição de faixa e palco. Ver `PUBLICACAO-2.19.md` |
| `mailer/`      | Ícones e logos recoloridas que os e-mails do Full mailer mostram por link ([detalhes](mailer/README.md)) |
| `tour.html`, `tour.css`, `tour.js` | O tour do SOMA: conduz quem chega a criar a conta e mostra cada espaço com os dados da própria pessoa ([detalhes](#o-tour-do-soma)) |
| `manifest.webmanifest`, `icone-*.png` | O SOMA instalável: nome, cores e ícones da tela de início (iPhone e Android) e o selo das notificações |
| `sw.js`        | O *service worker*: recebe as notificações do aparelho e abre o SOMA na tela do aviso. Sem cache |
| [`PADROES.md`](PADROES.md) | Os padrões do sistema: navegação, rotas, busca, módulos, identidade |
| `db/`          | As migrações, em uma linha só ([LEIAME](db/LEIAME.md)) |
| `supabase/functions/notificar-email/` | Edge Function (arquivo único) que esvazia as filas: os avisos por e-mail e no aparelho, a agenda, as declarações, os e-mails programados e o processo seletivo ([detalhes](supabase/functions/notificar-email/README.md)) |
| `supabase/functions/agenda-sync/` | Edge Function (arquivo único) que lê o `.ics` de cada um e grava os horários ocupados ([detalhes](supabase/functions/agenda-sync/README.md)) |
| `supabase/functions/agenda-ics/`  | Edge Function (arquivo único) que serve o feed da agenda para assinar no Google ([detalhes](supabase/functions/agenda-ics/README.md)) |
| `supabase/functions/mcp/` | Edge Function (arquivo único): o SOMA como conector MCP do Muse e de outros assistentes de IA: lê e escreve com o token da pessoa, manda avisos por e-mail (Liderança) e gera artes de convite e comunicado (Studio) ([detalhes](supabase/functions/mcp/README.md)) |
| `oauth/consent/` | A página em que a pessoa autoriza um conector de IA a usar o SOMA em seu nome, e revoga os que autorizou ([detalhes](supabase/functions/mcp/README.md)) |
| `CNAME`        | Domínio do GitHub Pages (`membro.neurodynamics.dev`) |
| [`PLANO-UNIFICACAO.md`](PLANO-UNIFICACAO.md) | O plano de fusão com o SOMA · Gestão |

## Arquitetura

O `index.html` é a **casca**: tokens da marca, menu lateral, login,
roteador, modal e toast — mais as telas do plano do membro (início,
organização, serviços e pedidos) e o que mais de uma tela lê: a leitura da
agenda (`carregarItens`, `carregarAgendaPessoal`), o calendário do mês que a
Agenda e o Studio dividem (`calMesHTML`, `calMesLigar`) e o placar do LABBIO
(`placarLABBIO`, `placarHTML`).

O resto desce sob demanda. Quando alguém abre uma rota de outro plano, o
roteador injeta o `mod-<nome>.js` correspondente, uma vez por sessão, e só
então desenha. O mesmo vale para as bibliotecas pesadas (planilha, PDF): quem
as pede é o módulo que precisa delas, não todo mundo em todo login.

São scripts clássicos, não módulos ES, de propósito — o código usa
`onclick="…"` em toda parte e isso depende de escopo global.

**Módulo não depende de módulo.** O que mais de um usa (`ic`, `ibtn`,
`quemSouEu`, `CAT_LABEL`, `fmtD`, `fmtDT`, `confirma`, `copiar`) mora na
casca — senão abrir uma tela quebraria porque outra ainda não foi carregada.
É o caso do leitor de Markdown do texto de trabalho, `md()` (2.17.0), que o
quadro de Atividades e as notas de versão usam, com a barra de formatação
(`mdBarra`), e da foto de perfil (`modalFoto`), que o menu, o rodapé, o
organograma e a ficha abrem. Os treinamentos continuam com o leitor deles
(`treMd`): o formato de lá tem dono próprio.

As bibliotecas pesadas descem com quem precisa delas: jsPDF e autotable com
os relatórios, xlsx com a importação e com a exportação do quadro. No SOMA as
três vinham no `<head>`, quase 1,3 MB em todo login, para todo papel.

**O modelo de documento** é uma biblioteca, não um módulo: `doc-nro.js`
desenha o NRO-PUB-002 — a logo, o departamento, o título, o código com a
revisão, as tabelas de cabeçalho cinza, a legenda de autenticação com o QR
Code vetorial — e tudo o que o SOMA emite ou exporta sai dele: a declaração
de vínculo, a de participação, o registro escrito no portal, o registro de
contas do cofre. Um nome só no escopo global (`window.DocNRO`); o módulo que
precisa chama `precisaDocNRO()`, e o jsPDF e o gerador de QR descem na
primeira vez. O `auth.neurodynamics.dev` carrega o mesmo arquivo, de
`membro.neurodynamics.dev` — não existe uma segunda cópia do modelo.

Declarar uma rota nova é uma linha em `ROTAS`:

```js
quadro: { desenha:'pageQuadro', modulo:'gestao', permite: podeQuadro }
```

`desenha` é o nome da função que o módulo define; `modulo`, o arquivo a
buscar antes; `permite`, a mesma barreira de papel do menu — rota sem
permissão devolve para o início, em vez de desenhar uma tela vazia.

O layout segue o design system da marca
([brand.neurodynamics.dev](https://brand.neurodynamics.dev)). Os componentes
de tela densa — tabela de trabalho, barra de filtros, galeria de tiles,
métricas — são o card *Telas de trabalho* do `design-system/neuro.css`,
copiados para o `<style>` da casca. **Ao mexer neles, mexa lá primeiro:**
aqui é cópia, não fonte.

## Pré-requisitos

Aplicar as migrações de [`db/`](db/LEIAME.md) no SQL Editor do Supabase, em
ordem de versão (a `v14` à `v32`, e depois as de número novo, `2.17.0` em
diante), com a SOMA 9.0 já aplicada. Depois da 14.0, o banco responde
sozinho o que já rodou:

```sql
select id, aplicada_em from public.migracoes order by aplicada_em;
```

Sem as migrações do portal o app entra, mas o que depende delas mostra o
aviso de qual falta. A agenda nova precisa da **28.0** (`v28_agenda.sql`); o
placar, as folhas de check-in e os links úteis, da **29.0**
(`v29_presenca_e_inicio.sql`); os e-mails programados e as pílulas de
conhecimento, da **30.0** (`v30_emails.sql`); as entrevistas online do
processo seletivo e os e-mails delas, da **31.0** (`v31_ps_entrevistas.sql`);
a fila que anda sozinha, o sino que não empilha e as notificações no
aparelho, da **32.0** (`v32_fila_e_notificacoes.sql`); os bugs e sugestões,
a foto enviada pelo portal e os cartões com outras pessoas, etiquetas,
checklists e cópia, da **2.17.0** (`2.17.0_notas_fotos_e_cartoes.sql`, a
primeira com o número novo); o aproveitamento de AACC, da **2.20.0**
(`2.20.0_aproveitamento.sql`). As notas de versão não dependem de migração.
Depois da 28.0, da 30.0, da 31.0, da 32.0 e da 2.20.0,
**publique de novo** a Edge Function `notificar-email`: é ela que manda os
convites, as mudanças e os lembretes da agenda, os e-mails programados, as
notificações do aparelho e os e-mails do aproveitamento de AACC (ao estudante
e ao professor orientador). **Depois da 32.0, desligue nela a verificação de
JWT** (Edge Functions › `notificar-email` › Details › *Enforce JWT
verification*): a função passa a conferir sozinha quem chama, e é com ela
desligada que o agendamento do banco consegue acordá-la.

A 27.0 (o cofre) precisa do **Vault** do Supabase ligado (*Database →
Extensions → supabase_vault* — em geral já vem); sem ele, a migração para e
diz isso. Depois da 25.0, **publique de novo** a Edge Function
`notificar-email`: é ela que manda o e-mail das declarações de participação.

Duas Edge Functions completam o par com o Google (as duas dá para colar
pelo painel, sem CLI):

- **`agenda-sync`** — lê o Google Agenda de cada um e grava os horários
  ocupados ([como publicar](supabase/functions/agenda-sync/README.md)). Sem
  ela o assistente continua funcionando, só que a disponibilidade vem apenas
  da agenda da equipe e das ausências;
- **`agenda-ics`** — serve o feed para assinar no Google
  ([como publicar](supabase/functions/agenda-ics/README.md)). **Precisa ser
  publicada com a verificação de JWT desligada**, porque quem busca o arquivo
  é o Google, sem sessão.

Uma terceira, à parte do Google, abre o SOMA para assistentes de IA:

- **`mcp`** — o SOMA como conector do Muse, da Meta (ou do Claude, do
  ChatGPT…): a pessoa conecta a conta pelo assistente e ele lê as tarefas, a
  agenda, quem está no LABBIO e os colegas com o e-mail institucional, e faz o
  que ela faz no portal (cria e atribui tarefas, marca eventos, responde
  convites), sempre com o token dela, então o RLS e as funções do banco
  decidem. O que ele escreve aparece como "via Muse", com limite por hora
  (2.43.0). A Liderança também manda avisos por e-mail pela fila do mailer, e
  quem entra no Studio gera artes quadradas para o WhatsApp. Pede o servidor OAuth
  do Supabase Auth ligado e a página `oauth/consent/` como *Authorization
  Path*. **Também é publicada com a verificação de JWT desligada**
  ([como publicar](supabase/functions/mcp/README.md)).

Os e-mails que o próprio Supabase manda — a confirmação de cadastro, a
redefinição de senha, o convite e os outros três — têm modelos em português,
no mesmo padrão dos avisos do portal, em
[`supabase/templates/`](supabase/templates/LEIAME.md). Lá está o passo a
passo para colá-los no painel e para enviá-los pelo mesmo remetente da
Cloudflare.

O repositório `nro-pessoal` deixa de ser um app: `pessoal.neurodynamics.dev`
passa a só encaminhar, e continua servindo duas pastas que não podem sumir —
`mailer/` (as imagens dos e-mails já enviados apontam para lá) e `fotos/` (as
fotos do quadro, buscadas por `raw.githubusercontent.com`).

## Agenda

Uma **leitura só** — a função `agenda_itens` — junta as fontes da agenda da
equipe:

| Fonte | O que é | Quem vê |
|---|---|---|
| `eventos` | reuniões, testes, trabalho no LABBIO | conforme a **visibilidade** do evento |
| `calendario_itens` | marcos do semestre, feriados, calendário da UFMG, prazos | todo mundo (os pessoais, só a pessoa e admin/pessoal) |
| `agenda_ausencias` | férias, afastamento, fora do escritório | privados: aparecem como indisponível |

E a Agenda junta, por pessoa, o que tem data sem ser da agenda: as tarefas
do quadro de Atividades com prazo, as publicações do Studio e os
treinamentos que vencem (`carregarAgendaPessoal`, na casca — o início lê a
mesma coisa).

**As entrevistas do processo seletivo** (2.17.1) entram na agenda de quem
as conduz, na camada *Entrevistas do PS*: o horário de entrevista aberto em
Seleção › Agenda (`ps_slots.criado_por_registro`, 31.0) com candidato
reservado, sem os desistentes. O horário livre não aparece. Clicar abre a
entrevista com o candidato, a hora, o link da chamada (*Entrar na chamada*)
e a ficha; mudar horário, link ou candidato continua em Seleção › Agenda,
que avisa o candidato por e-mail. As tabelas do PS são do comitê (`admin`,
`pessoal` e `selecao`), então a camada só existe para ele. As entrevistas
não vão para o feed do Google Agenda (`agenda-ics`), como as tarefas e as
publicações; quem conduz recebe, na véspera, o resumo por e-mail.

**Visibilidade de cada evento**: `equipe` (todo mundo vê), `convidados` (o
dono, os convidados e o Depto. de Pessoal) ou `privado`.

**Eventos predefinidos** (`agenda_predefinidos`, 28.0): nome, título,
duração, horário sugerido, local ou espaço, Meet, descrição, visibilidade,
cor, convidados (a equipe toda, grupos, pessoas), notificações e repetição.
São mantidos em *Agenda › Configurações › Eventos predefinidos* por `admin` e
`pessoal`; escolher um na criação preenche o evento.

**Recorrência é recorrência.** Uma série cria as ocorrências futuras de
verdade, cada uma com os seus convidados e respostas. Editar, reagendar ou
excluir pergunta: **este evento** ou **este e os seguintes**.

**Grupos convidados** (2.31.1). Convidar um grupo liga o grupo ao evento
(`eventos.grupo_ids`), além de convidar as pessoas dele e dos grupos abaixo.
O grupo aparece na lista de convidados; tirar sozinha uma pessoa que está
nele pede para desvincular o grupo antes, e desvincular deixa as pessoas
convidadas. Num evento que se repete, **quem entra no grupo** (pela ficha,
por um subgrupo ou voltando a Ativo) passa a ser convidado das ocorrências
de hoje em diante, com um convite só por série; as ocorrências que a série
gera depois copiam a lista do último encontro e já nascem com quem está no
grupo. Sair do grupo não tira ninguém das reuniões.

**Desligamento.** Quando a ficha passa a Desligado ou Egresso, a pessoa sai
dos convidados de todo evento que ainda não terminou, e os e-mails da agenda
que ainda não saíram para ela são descartados, sem aviso de cancelamento. As
reuniões que já passaram ficam como estavam. Quem está desligado também não
entra em convite novo. Tudo isso roda no banco, pelo gatilho
`agenda_membro_mudou` em `membros`, valha a mudança da ficha, de Grupos ou de
Trabalhos.

**Reagendar sem apagar.** Mudar data ou horário (na página ou arrastando na
grade) mantém o evento, os convidados e as respostas, e pergunta se avisa os
convidados por e-mail.

**E-mail.** As mudanças entram numa fila (`agenda_envios`) que a Edge
Function `notificar-email` esvazia: convite, mudança, cancelamento e os
**lembretes** configurados em cada evento. Cada convite tem um token próprio;
o e-mail traz *Sim*, *Talvez* e *Não*, que respondem em `rsvp.html` sem
login (`agenda_rsvp_token`). O aviso também aparece nas notificações do
portal, sem duplicar o resumo diário.

O que o sistema antigo fazia além do Google Agenda saiu: checklist por tipo,
dossiê, presença por evento e cerimônias de scrum. As tabelas ficam no banco
(comentadas como legado na 28.0); o bloco comentado no fim da migração as
remove, quando a equipe decidir.

## Papéis e permissões

- **Qualquer conta do SOMA** entra no portal, vê avisos publicados,
  agenda, presença, calendário e organograma. A de membro Desligado ou
  Egresso entra no **modo restrito** (2.22.0; ver
  [Aproveitamento de AACC](#o-modo-restrito-quem-saiu-da-equipe)); a de Sob
  demanda não entra.
- **Solicitações** exigem conta **vinculada a um registro de membro
  ativo** (vínculo feito pelo Depto. de Pessoal no SOMA · Gestão).
- **Criar eventos** exige conta vinculada a um registro: o evento é criado em
  nome de quem agendou.
- **Editar, reagendar e excluir** é de quem organiza o evento (ou de
  `admin`/`pessoal`); **eventos predefinidos**, de `admin`/`pessoal`.
- **Folhas de check-in** são geradas e revogadas por `admin`/`pessoal`;
  **links úteis**, também.
- **Ausências** são de cada um: só a própria pessoa (ou o Depto. de Pessoal)
  cria e remove as suas.
- **Administração** (`#/admin`) é liberada só para os papéis `admin` e `pessoal`
  (o Comitê de Seleção entra só em Relatórios e no Full mailer, sem programar
  envio).
- **E-mails programados e pílulas** são de `admin`/`pessoal`.
- **Seleção** (`#/selecao`) é de `admin`, `pessoal` e `selecao`.
- **OKRs** (`#/okrs`) todos veem; criar e excluir é de `admin`/`pessoal`, e
  editar é deles e dos responsáveis de cada objetivo.
- **Bugs e sugestões** (`#/versoes/comentarios`): todos leem; relata, vota e
  comenta quem tem registro; o autor corrige e exclui o próprio relato
  enquanto ninguém decidiu; o andamento é de `admin`. A escrita é só pelas
  funções `feedback_*`.
- **Foto de perfil**: cada um envia a sua; `admin` e `pessoal`, a de qualquer
  pessoa (`membro_foto_definir` e as políticas do bucket `fotos`).
- **Cartões de Atividades**: as outras pessoas, as etiquetas e a checklist
  seguem a regra do quadro (edita quem tem edição no grupo). Copiar pede
  leitura no quadro de origem e edição no de destino; arquivar o original, edição
  nos dois. O comentário se corrige só pelo autor; apagam o autor, `admin` e
  `pessoal`.
- **Projetos** (`#/projetos`) todos veem; criar é do PMO e de `admin`, e
  editar e cuidar da equipe é deles e do supervisor do projeto.
- **Patrimônio** (`#/patrimonio`): todos os membros ativos consultam e
  registram itens; aprovar bens da equipe, gerar etiquetas, gerir campanhas,
  movimentações e atribuições de responsáveis é de `admin`, Pessoal e
  NRO_COORD_OFFICE. A consulta sem login só recebe os campos públicos da RPC;
  nenhuma tabela do inventário fica legível ou gravável diretamente pela API.
- **Trabalhos** (`#/projetos/trabalhos`) todos veem; criar e trocar os
  responsáveis é de `admin`, do Depto. de Pessoal, da liderança e do PMO;
  editar e pôr e tirar gente é deles e dos responsáveis; pôr e tirar
  documentos, também de quem está na equipe. Convidar alguém de fora é da
  gestão e de quem responde por algum trabalho, e o convidado tem sempre
  um membro efetivo responsável. As habilidades, cada um as suas (`admin` e
  Depto. de Pessoal, as de todos). A escrita é só pelas funções do banco.
- **Arquivos** (`#/arquivos`): o rol é de todos; o conteúdo segue a classe
  da série; revisar é do grupo revisor da série (sem ele, do PMO), nunca de
  quem enviou; configurar é do PMO e de `admin`.
- **Studio** (`#/studio`): entra quem está num grupo de acesso ou num grupo
  aprovador, e `admin`; aprovar é do grupo aprovador (sem ele, de `admin`),
  nunca de quem mandou para aprovação; configurar é de quem aprova e de
  `admin`. A escrita das publicações passa por funções do banco — é nelas, e
  num gatilho, que mora a regra de "pronta só com aprovação".
- **Treinamentos** (`#/treinamentos`): todos fazem; gerir é de `admin`, do
  Depto. de Pessoal e dos grupos gestores; quem entra na gestão, só `admin` e o
  Depto. de Pessoal escolhem. O conteúdo com o gabarito só quem gere lê; quem faz
  o treinamento recebe o conteúdo sem as respostas, e a correção, a conclusão e o
  certificado saem de funções do banco — nenhuma escrita direta nas tabelas.
- **Declaração de vínculo**: cada um emite a sua; o Depto. de Pessoal, a de
  qualquer pessoa. Revogar é do titular (a própria) e do Depto. de Pessoal.
- **Eventos**: registra quem tem registro; vê o evento aprovado toda a equipe
  — antes, quem registrou, quem participa, quem aprova e o Depto. de Pessoal;
  os e-mails dos externos, só quem registrou, quem aprova e o Depto. de
  Pessoal. Aprovar é dos grupos escolhidos (e `admin`), nunca de quem mandou.
- **Cofre**: usa quem está num grupo da conta ou tem o acesso concedido na
  ficha; mantém quem é responsável e a gestão do cofre (`admin` e os grupos
  que `admin` escolhe). O Depto. de Pessoal não gere o cofre por ser
  Depto. de Pessoal: senha não é dado pessoal. Nenhuma tabela se lê direto.
- **Escrever no portal**: quem envia versões do arquivo (o grupo do emissor,
  a equipe do projeto, quem criou o PN); definir o formulário é do PMO e de
  `admin`.
- **Ouvidoria**: a mensagem é gravada por função `security definer`
  sem nenhuma referência à conta, sem gatilho de auditoria e com a data
  truncada para o dia. Anonimato por projeto, não por promessa.

## Como operar (Depto. de Pessoal)

1. **Avisos**: crie e publique em *Administração → Quadro de avisos*.
   O layout tem pré-visualização ao vivo; a ordem define o rodízio.
2. **Solicitações**: cada solicitação nova vira **um cartão** no quadro
   de Atividades do Depto de Pessoal, e é lá que ela se resolve — o
   cartão tem responsável, coluna e histórico, como qualquer outro.
   No cartão, o bloco *De onde veio* mostra o pedido e decide: ao
   **aprovar um acesso**, marque os itens do catálogo e a concessão
   entra no quadro de acessos da pessoa **na mesma ação**. Não há mais
   um segundo passo na ficha.
   A triagem antiga em *Administração → Solicitações* continua no ar
   para consulta.
3. **Ouvidoria**: leia e marque como tratada. Sem como responder
   individualmente — é anônima.
4. **Calendário da UFMG**: datas acadêmicas entram como marcos do
   calendário no SOMA · Gestão (tipo "outro", ou o que couber) e
   aparecem automaticamente no portal.
5. **Agendas**: em *Administração → Agendas* você vê quem já conectou o
   Google Agenda, o horário da última sincronização e o erro de quem
   falhou, e pode forçar uma sincronização geral. O link `.ics` em si
   **não** aparece ali — a RLS só o devolve ao próprio dono.
6. **Eventos predefinidos**: em *Agenda › Configurações › Eventos
   predefinidos*. Nenhum deploy é necessário.
7. **Folha de check-in**: em *Equipe › Presença › Folhas de check-in*, gere
   a folha (A4, com o QR fixo), imprima e guarde. Se ela se perder, revogue:
   o QR deixa de registrar presença na hora.
8. **Links úteis**: em *Administração › Links úteis*, os links da coluna
   direita do início (endereços `https://` ou do próprio portal, `#/…`).

## Como publicar

O GitHub Pages atende **um domínio por repositório** — mesmo esquema dos
demais sites:

1. Ative o Pages neste repositório (branch `main`, raiz).
2. No Cloudflare, aponte `membro.neurodynamics.dev` → `CNAME` para
   `neurodynamics-dev.github.io`.

A validação dos documentos, `auth.neurodynamics.dev`, é outro domínio — e,
portanto, outro repositório (`neurodynamics-dev/auth`), com o conteúdo da
pasta [`auth/`](auth/README.md). O passo a passo está no README dela.

## Segurança

### Agenda e Google Calendar

A visibilidade dos eventos (`equipe` / `convidados` / `privado`) é aplicada
na leitura da agenda, em `agenda_itens`. A tabela `eventos` continua com as
políticas de RLS que o SOMA já tinha: a migração não as toca, porque
políticas permissivas só somam acesso e apagar as antigas às cegas quebraria
a Gestão. O rodapé do `db/aplicadas/soma_v13_agenda_unificada.sql` traz a consulta para conferir os nomes
das políticas atuais, caso a equipe queira fechar também a leitura direta da
tabela num passo à parte.


O link `.ics` é uma credencial: quem o tem lê o calendário inteiro. Por
isso ele mora em `portal_agenda_segredo`, uma tabela separada cuja política
de RLS devolve **só a linha do próprio dono** — nem `admin` nem `pessoal`
leem o link de ninguém. Quem lê é a Edge Function, com a service role key.

Do calendário, o banco guarda apenas início e fim de cada compromisso. O
**título** só é gravado se a pessoa marcar *"mostrar também o título"*; ao
desmarcar, os títulos já gravados são apagados na hora. A disponibilidade
sai pela função `portal_agenda_ocupacao`, que aplica essa regra — as
tabelas de blocos não são lidas direto por ninguém além do dono.

Férias e marcos individuais entram no assistente como *indisponível*, sem
título e sem motivo: o portal continua não expondo por que a pessoa está
fora, como já era no calendário geral.

### Autenticação

O portal usa apenas a chave `anon` do Supabase; tudo depende de sessão
autenticada. As tabelas novas têm RLS: avisos publicados para qualquer
autenticado (rascunhos só para `admin`/`pessoal`); cada membro lê apenas
as próprias solicitações; a escrita passa pelas funções
`portal_abrir_solicitacao` / `portal_cancelar_solicitacao` (validação e
protocolo no banco); a ouvidoria só é lida por `admin`/`pessoal`. O
A tela de Administração é só interface — a regra mora no banco.

## SOMA 2.18.0

A migração única é [`db/2.18.0_soma.sql`](db/2.18.0_soma.sql), depois da 2.17.0. Leia o [checklist de publicação](PUBLICACAO-2.18.md) antes de aplicar em produção.

| Arquivo | Responsabilidade |
|---|---|
| `mod-reporte.js` | Reporte semanal, feed paginado, painel/PDF, aprovação de newsletters e importação da comunidade |
| `mod-marca.js` | Materiais, assinatura, guias de interfaces e vínculos com séries controladas |
| `ds/` | Cópia do design system (tokens, componentes, casca, select). Gerada pelo brand com `scripts/distribuir.mjs`; não edite aqui |
| `soma.css` | O CSS próprio do SOMA, carregado depois de `ds/` |
| `fontes-pdf.js`, `fontes/` | Fontes Archivo locais, métricas e licença OFL para PDFs |
| `descadastrar.html` | Confirmação pública de descadastro da comunidade |

Reporte fica em `#/equipe/reporte` (a frente aberta e o passo têm endereço: `#/equipe/reporte/<frente>/<1-4>`), feed em `#/equipe/feed` (`#/feed` é só o endereço antigo) e newsletters em `#/equipe/newsletter`. O ciclo usa America/Sao_Paulo; a configuração afeta os próximos ciclos. A passagem da fila materializa o ciclo e os boletins dos períodos anteriores. Rascunhos usam controle de versão; envio de reporte é idempotente. Cada sinalização abre um card para o Pessoal, sem gravar ocorrência diretamente.

O envio de newsletter exige três votos distintos de integrantes ativos da liderança sobre a mesma versão. Editar o conteúdo zera os votos. A fila só inclui membros elegíveis e inscritos não descadastrados. Importar de novo não reativa descadastros. Entrega depende da fila/provedor; como nos demais e-mails, uma falha entre envio e baixa exige conferir o provedor antes de repetir manualmente.

Tipos de evento com ata usam a série NRO-PUB-003 por padrão. O botão cria e salva o rascunho antes de abrir Arquivos, respeitando a permissão de criação da série. Reabrir o evento reutiliza o PN.

Marca guarda só o que exige login: os modelos e templates (miniaturas do `brand.neurodynamics.dev`, documentos controlados resolvidos pelo rol e por `doc_pode_ler`), a **galeria de fotos** (`#/marca/fotos`, 2.24.0: as fotos aprovadas no banco de imagens do Studio, com busca por texto, por tag e por tema, o detalhe de cada uma com autor, licença e a peça da aprovação, e *Copiar a lista*, que leva as fotos filtradas em JSON para colar numa conversa com o Claude ou em outra ferramenta), as **capas do LinkedIn** (`#/marca/linkedin`, 2.27.0: lidas do manifesto `downloads/linkedin/index.json` do manual, com filtro por idioma e estilo (cada um só aparece quando o manifesto tem mais de uma opção; desde a 2.27.1, as capas são todas em inglês), e o download de cada uma no tamanho do perfil ou da página da empresa, com o nome do arquivo certo; os arquivos não têm cópia no portal), a assinatura de e-mail e o vínculo de cada modelo com uma série. Logos, wallpapers, kit de interface e prompts ficam no manual público. Configure a série de cada peça em `#/marca/config`. O importador do Studio aceita JSON ou Markdown com bloco JSON, validado contra o README gerado no próprio editor; fotos são adicionadas na interface.
