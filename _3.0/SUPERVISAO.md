# Supervisão da 3.0

Rodada 1, 25/12/2026. O que o líder precisa decidir ou corrigir vem primeiro, em ordem de importância. As emendas ao contrato (E1 a E18) estão na parte 2, prontas para o `banco`.

## 1. Decidir ou corrigir

### Antes de o banco fechar a migração

1. **Há quatro portas dos fundos para conceder acesso sem fluxo.** O `DOMINIO.md` diz que as funções antigas "continuam funcionando". Isso deixa o DP conceder um acesso crítico sem o gestor nem o dono:
   - `pessoal_solicitacao_decidir` aprova e concede direto;
   - a ficha grava em `acessos_concedidos` (`mod-gestao.js`, `concederAcesso`, `revogarAcesso`, `revogarTodos`);
   - a importação de planilha faz `upsert` em `acessos_concedidos` (`mod-admin.js:946`);
   - a triagem muda `portal_solicitacoes` direto (`mod-admin.js:551` e `561`), porque a política `psol_gestao` permite.

   Correção: E4.
2. **Um agente de IA consegue aprovar pedido.** O conector usa a conta da pessoa, e o contrato não proíbe `pedido_decidir` por ele. `conector_atual()` já existe; falta usá-lo. Correção: E5.
3. **`conta_ativa()` responde verdadeiro para conta sem ficha.** É de propósito desde a 2.18.0 (contas técnicas), mas o contrato a usa como a barreira de toda escrita. Quem se cadastra com um e-mail qualquer passaria por ela. Correção: E6.
4. **Retirar acesso não tem o par de `preparando`.** Um acesso manual revogado vira `revogado` na tela enquanto a pessoa ainda entra no sistema de verdade. Contraria "conta só o que é verdade" e "quem sai perde tudo no mesmo dia". Correção: E7.
5. **`pedido.estado` não tem lista de valores**, e "pedir informação" é beco sem saída: a etapa não tem estado para isso e a Caixa não tem o item "Responder". Sem isso, banco, stub e telas vão inventar três respostas. Correção: E1.
6. **Etapa sem ninguém para decidir.** Novato sem gestor na ficha, dono que saiu, gestor de férias, ou a pessoa é a própria dona do sistema: em todos, o pedido para. Correção: E2.

### Antes de abrir a onda 2

7. **A navegação nova deixa 15 telas sem lugar**: reporte semanal, declaração, eventos, aproveitamento de AACC, biometria, ouvidoria, reunião 1:1, indicar, recadastro, termo, newsletters, notas de versão, sala, Studio e Relações institucionais. A tabela da parte 3 propõe o destino de cada uma. Duas têm endereço fixo na casca: `obrigacaoBloqueia()` e `ROTAS_RESTRITAS` (`nucleo/conta.js`). Mudar o endereço sem mudá-las prende a pessoa ou tranca o egresso.
8. **O roteador não alcança as rotas do contrato.** `route()` lê três segmentos e `#/pedidos/novo/acesso/github` tem quatro. `ALIAS` devolve só dois, então não consegue mandar `#/servicos/acesso` para `#/pedidos/novo/acesso`. Sugestão: `ALIAS` devolve `[r, sub, sub2]` e o módulo recebe um terceiro argumento com o resto.
9. **`PADROES.md` ainda manda fazer o visual antigo** (rótulo acima do título, pílula, `.btn.solid` em Synapse, menu de doze espaços) e abre dizendo que, se ele e o código discordarem, o código está errado. Dez agentes vão lê-lo. Reescreva as seções 1 e 2 e as de visual, ou ponha no topo "na 3.0 vale `_3.0/MISSAO.md`".
10. **Três arquivos de CSS misturam donos.** Dividir antes, na mesma ordem de carga:
    - `fotos.css`, linhas 133 em diante, é Patrimônio;
    - `ri.css`, linhas 226 a 232, é o termo, e da 233 em diante, Aproveitamento;
    - `recadastro.css` tem biometria, sala, reporte, feed, presença, a ficha e regras globais do menu e do celular (linhas 91 a 101 e 113 a 137). As globais são do líder.
11. **Synapse na Caixa.** "No máximo um por tela" não convive com um "Aprovar" por linha. Sugestão: na lista, "Aprovar" é botão comum; Synapse só no pedido aberto ou na barra do lote.
12. **O portal impede ampliar a tela** (`user-scalable=no`, gestos barrados em `nucleo/telas.js`), e `tabelas-e-zoom.mjs` cobra isso. O inventário apontou como barreira a baixa visão; a MISSAO não decide. Sugestão: liberar o gesto e manter os campos com 16 px, que já evitam o zoom automático do iPhone.
13. **Arquivos sem dono em `ESTADO.md`**: `scripts/`, `testes/stub-supabase.js`, os testes transversais, `PADROES.md`, `README.md`, `mod-templates.js` e os CSS de módulo. Dois agentes já vão querer escrever no stub.

### Defeito que já existe hoje

- **O aviso de resposta não abre o pedido.** O banco manda `#/servicos/solicitacoes`, que não existe; a pessoa cai na lista de serviços. O endereço está em avisos e e-mails já enviados: precisa virar alias para `#/pedidos/meus`.

## 2. Revisão do contrato

### Os dez caminhos

| Caminho | Já resolve | Falta | Emenda |
|---|---|---|---|
| **a.** Novato, no celular, quer o GitHub e não sabe o repositório | Catálogo, prévia do caminho, provisão manual honesta | Repositório não se liga ao GitHub; nenhuma função lista o que se pode pedir; `item_id` é obrigatório; ninguém pergunta o usuário do GitHub, sem o qual não há como liberar; novato costuma não ter gestor na ficha | E8, E9, E2 |
| **b.** Gestor de férias | Escala depois do dobro do prazo | Espera à toa, embora `agenda_ausencias` já saiba das férias; "o próximo da linha" não está definido | E2 |
| **c.** DP com 14 pedidos na segunda | Fila, filtros, "assumir" | Decide um por vez; o resumo não tem forma definida; dois do DP decidem o mesmo pedido; prazo em horas corridas faz tudo chegar vencido na segunda | E11, E12 |
| **d.** Conta com e-mail pessoal, sem ficha | `contas_pendentes()`, `conta_vincular()` | A pessoa não sabe o que esperar nem tem como dizer quem é; o DP não é avisado; não há como recusar | E6, E16 |
| **e.** Alguém sai hoje | `jornada_abrir('saida')` revoga, cobra senhas e bens | Acesso manual não sai sozinho; sessão aberta e token da agenda não são citados; ninguém herda o que era dela (sistemas, agentes, decisões, liderados); "hoje" não diz a hora | E7, E14 |
| **f.** Crítico vence no domingo | Avisa 7 e 1 dia antes | O último aviso cai no sábado; se é manual, ninguém retira; não diz o fuso nem a hora; não diz quem pode renovar | E13 |
| **g.** Troca de projeto | `jornada` de mudança | O grupo muda por quatro caminhos (grupo, projeto, ficha, importação) e nenhum abre jornada; o acesso pedido por causa do projeto antigo fica até vencer | E15 |
| **h.** Agente de IA aprova | Nada | Tudo | E5 |
| **i.** Dono do sistema saiu | `dono_grupo_id` | Não é obrigatório; nada avisa que o sistema ficou sem dono | E2, E17 |
| **j.** Recusado quer entender e tentar de novo | Recusar exige nota | O aviso leva ao lugar errado; pedir de novo recomeça do zero; quem decide não vê a recusa anterior | E10 |

### Emendas ao DOMINIO.md

Cada uma é a menor mudança que fecha o buraco.

- **E1. Estados.** `pedido.estado`: `em_aprovacao`, `aguarda_resposta`, `concedendo`, `concluido`, `recusado`, `cancelado`, `expirado`. A coluna `status` mantém os valores de hoje (há um `check`), e a função traduz. A etapa ganha `aguarda_resposta`, com o relógio parado. A Caixa ganha o tipo `responder`. Todo `status` de erro vem de uma lista única no documento, com pelo menos `sem_permissao`, `nao_encontrado`, `ja_decidida`, `proprio_pedido`, `so_no_portal`, `usar_fluxo`, `invalido`.
- **E2. Quem decide quando a pessoa não pode.** Ao abrir a etapa e a cada rotina, tire de `aprovadores` quem saiu, quem é o próprio pedinte e quem está fora hoje (`agenda_ausencias`: `ferias`, `afastamento`, `ausente` de dia inteiro). Ficou vazio, siga a linha: substituto indicado, gestor do aprovador, grupo dono do sistema, admin. Nunca aprove sozinho. A tela diz "Bruno está fora até 8 de janeiro; quem decide é a Ana", sem dizer por quê: férias e afastamento são privados na agenda. Coluna nova: `membros.substituto_registro`.
- **E3. A mesma pessoa em duas etapas** decide uma vez só. Em sistema `critico`, têm de ser duas pessoas diferentes.
- **E4. Uma porta só.** `pessoal_solicitacao_decidir` devolve `usar_fluxo` quando o pedido tem fluxo. Escrita direta em `acessos_concedidos` e `portal_solicitacoes` fecha na RLS quando as telas novas entrarem, na mesma publicação. A importação cria acesso com `origem = 'direto'` e motivo.
- **E5. Só no portal.** Com `conector_atual()` preenchido, devolvem `so_no_portal`: decidir, conceder, revogar, renovar, revisar, salvar fluxo, serviço, sistema ou agente, convite, vínculo e jornada. Ler, abrir pedido, comentar e responder continuam. O gatilho vale também na tabela, não só na função.
- **E6. Barreira certa.** Função nova usa `portal_registro_atual() is not null` (ou papel admin), não `conta_ativa()`. Exceções: `convite_aceitar` e `conta_pedir_vinculo`.
- **E7. Retirada.** `situacao` ganha `retirando`. `acesso_retirar_feito(p {id, nota})` fecha. A Caixa ganha o tipo `retirada`. Vencer, revogar e sair passam por ele sempre que a provisão não for automática.
- **E8. Catálogo que se procura.** `itens_de_acesso` ganha `pai_id` (o repositório aponta para o GitHub) e `apelidos text[]`. Função `itens_para_pedir(p {busca, pai})`, que traz primeiro o que a equipe da pessoa já usa. Vale pedir o pai com "não sei qual" e uma descrição; quem decide escolhe o filho.
- **E9. A conta da pessoa lá fora.** `conta_externa_salvar(p {provedor, identificador})`, e `pedido_previa` devolve `precisa_conta: 'github'` quando faltar.
- **E10. Tentar de novo.** `pedido_abrir` aceita `refaz` (o protocolo anterior) e a tela volta preenchida. `posso` ganha `responder`, `refazer`, `renovar`. Quem decide vê a recusa anterior em `contexto`.
- **E11. Vários de uma vez.** `pedidos_decidir(p {ids, nota})` só aprova, até 20, só `aberto` e `interno`, com um evento e uma resposta por pedido. O resumo da fila traz pessoa, item, nível, prazo, motivo, vencimento e alertas. `ja_decidida` diz quem decidiu.
- **E12. Prazo em horas úteis**, segunda a sexta, no fuso `America/Sao_Paulo`.
- **E13. Vencimento.** Vale até 23h59 do dia, no mesmo fuso. Ao conceder, data que cai em fim de semana anda para o dia útil anterior (crítico) ou seguinte (os outros). Avisos em dia útil: 7 dias antes e no último dia útil. O titular renova abrindo pedido; o dono renova direto, nunca o próprio. Renovação pedida a tempo segura o acesso comum por até 5 dias; o crítico fecha.
- **E14. Saída.** Duas formas: agora, ou no fim do dia marcado. Encerra sessões do portal, conectores, avisos no aparelho e o link da agenda. Cancela os pedidos dela. Passa adiante sistemas, agentes, etapas em que decidiria e liderados; a jornada não conclui com algo sem dono. O aviso vai só a quem tem tarefa, sem o motivo.
- **E15. Mudança de grupo.** O gatilho fica no banco, em `membros.grupos`, porque são quatro caminhos. O que vinha do grupo cai na hora; o que foi pedido vira `revisao_acesso` para o dono, com 7 dias. Acesso por grupo é calculado, nunca linha: `acessos_concedidos` tem uma linha por pessoa e item, e duas origens não cabem nela.
- **E16. Conta sem ficha.** `conta_pedir_vinculo(p {nome, mensagem})`, `conta_recusar(p {conta, motivo})` e um item só na Caixa do DP ("3 contas esperando ficha"). A tela da pessoa diz o que acontece agora e com quem falar. Atenção: `fn_novo_usuario` liga a conta à ficha pelo e-mail já no cadastro, antes da confirmação. Só é seguro com a confirmação de e-mail ligada no Supabase; confira em produção antes de abrir.
- **E17. Todo sistema tem dono.** `restrito` e `critico` exigem `dono_grupo_id` além da pessoa. Sem dono ativo, a Caixa do admin recebe `sistema_sem_dono`.
- **E18. Nome que engana.** `grupo_acessos` já existe e quer dizer "acesso a um quadro para quem não é do grupo". O que o grupo dá é `perfil_itens`. Diga isso no documento.

Na MISSAO, defina o contador da Caixa: decidir mais fazer. Avisos vêm de `notificacoes` e não contam.

## 3. Destino de cada endereço de hoje

| Hoje | Na 3.0 |
|---|---|
| `servicos` | `pedidos` |
| `servicos/pedidos`, `servicos/solicitacoes` | `pedidos/meus` |
| `servicos/acesso`, `afastamento`, `reuniao_1_1`, `desligamento`, `outro`, `ouvidoria` | `pedidos/novo/<serviço>` |
| `servicos/declaracao`, `eventos`, `aproveitamento`, `biometria`, `indicar` | Ficam onde estão, abertos pelo catálogo (`rota` do serviço), com Pedidos aceso no menu |
| `servicos/cofre/…` | `acessos/cofre/…` |
| `servicos/dados`, `recadastro`, `termo` | `conta/dados`, `conta/recadastro`, `conta/termo` |
| `servicos/reporte/…` | `pessoas/reporte/…`, no menu só para a liderança |
| `servicos/feed`, `newsletter` | `pessoas/publicacoes/…` |
| `equipe` | `pessoas/organograma` |
| `equipe/quadro`, `equipe/<registro>`, `equipe/presenca` | `pessoas`, `pessoas/<registro>`, `pessoas/presenca` |
| `okrs/…` | `projetos/objetivos/…` |
| `admin/acessos`, `contas`, `auditoria` | `acessos/sistemas`, `acessos/contas`, `acessos/registro` |
| `admin/solicitacoes`, `grupos`, `onboarding` | `pedidos/atendimento`, `diretorio/grupos`, `pessoas/entrada` |
| os outros `admin/…` | `gestao/…` |
| `selecao`, `ri` | Ficam; só o menu os põe em Gestão. São de comitê, não de admin |
| `studio`, `marca`, `sala`, `versoes`, `dev` | Ficam até a plataforma própria existir |

## 4. A divisão da casca

RESULTADO_CASCA

## 5. Donos para a onda 2

Dez agentes. Os nomes e as linhas (JS e CSS) são os do commit `cb64ca4`; "novas" é estimativa minha.

| # | Agente | Arquivos | Rotas | Testes | Linhas | Risco |
|---|---|---|---|---|---:|---|
| 1 | inicio-caixa-conta | `nucleo/inicio.js`, `nucleo/avisos.js`, `mod-cadastro`, `mod-termo`, `mod-biometria`, `mod-biometria-rosto`, `mod-sala`; novos `mod-caixa`, `mod-conta`; `css/inicio, avisos, avisos-layouts, rodape, recadastro, termo` | `/`, `caixa`, `conta`, `sala`, `servicos/biometria` | avisos, notificacoes, recadastro, biometria, biometria-rosto, sala-celular | 2.840 + 1.200 novas | O recadastro e o termo bloqueiam a entrada: erro ali tranca a equipe |
| 2 | pedidos | `nucleo/servicos.js`, `nucleo/pedidos.js`, `mod-documentos`, `mod-aproveitamento`; novo `mod-pedidos`; `css/servicos, documentos, aproveitamento` | `pedidos`, `servicos/{declaracao,eventos,aproveitamento}` | documentos-e-eventos, aproveitamento, validacao | 2.350 + 1.500 novas | O caminho principal da missão; o egresso usa o aproveitamento em modo restrito |
| 3 | acessos | `mod-cofre`; novo `mod-acessos` (meus, sistemas, contas, agentes, revisões, registro); `css/cofre` | `acessos` | cofre, e um novo | 880 + 1.800 novas | Quase tudo é novo; depende de E4, E5 e E7 prontas |
| 4 | pessoas | `mod-gestao`, `mod-presenca`, `mod-relatorios`, `mod-feed`, `mod-reporte`, `nucleo/organizacao.js`, `nucleo/checkin.js`; novo `mod-pessoas`; `css/gestao, trabalho, organizacao, presenca, reporte` | `pessoas`, `gestao/relatorios` | feed, reporte (5), relatorios-por-papel, trainees, grupos-arvore, onboarding-painel | 3.210 + 1.200 novas | `css/gestao.css` veste telas de outros; o reporte bloqueia a entrada da liderança |
| 5 | atividades-agenda | `mod-atividades`, `mod-agenda`, `nucleo/agenda-comum.js`; `css/atividades, agenda, agenda-pessoal` | `atividades`, `agenda` | agenda-e-inicio, quadro-e-acesso, origem-e-pills, labbio-agenda | 3.540 | O cartão do pedido decide pela função antiga (E4); `mod-trabalhos` usa o quadro por dentro |
| 6 | projetos-treinamentos | `mod-projetos`, `mod-trabalhos`, `mod-okrs`, `mod-treinamentos`; `css/projetos, trabalhos, okrs, treinamentos` | `projetos`, `treinamentos` | trabalhos, treinamentos, okrs-e-selecao | 4.820 | `treinamentos.mjs` já falha hoje |
| 7 | recursos | `mod-arquivos`, `mod-formularios`, `mod-patrimonio`, `patrimonio-etiquetas.js`, `mod-recursos`, `nucleo/acervo.js`; `css/arquivos, arquivos-pastas, formularios, markdown, patrimonio, biblioteca` | `arquivos`, `patrimonio`, `biblioteca` | arquivos-e-projetos, formularios, patrimonio, biblioteca | 5.020 | Etiqueta da Zebra e documento em PDF não podem mudar |
| 8 | studio-marca | `mod-studio`, `mod-criador`, `mod-fotos`, `mod-marca`; `css/studio, criador, fotos` | `studio`, `marca` | studio, studio-artes, studio-laminas, select-e-studio-ia, fotos, marca | 5.210 | A arte gerada não muda: só a moldura em volta. Por isso cabe, apesar do tamanho |
| 9 | gestao | `mod-admin`, `mod-mailer`, `mod-site`, `mod-versoes`; `css/admin, gestao-ferramentas, versoes` | `gestao`, `versoes` | emails, teste-de-email, site-projetos, labbio-casca | 4.480 | Perde contas, catálogo, grupos, solicitações e auditoria, mas só apaga quando 2, 3 e 4 entregarem |
| 10 | selecao-ri | `mod-selecao`, `mod-ri`, `mod-ri-financiamento`, `mod-indicar`; `css/selecao, ri` | `selecao`, `ri`, `servicos/indicar` | ps-entrevistas, ri | 3.880 | `ps-entrevistas.mjs` já falha hoje |

**Do líder, congelados durante a onda:** `index.html`, o resto de `nucleo/`, `ui/`, `css/{base,menu,layout,login,janela,comum,pecas}`, `mod-templates.js`.

**Do supervisor:** `stub-supabase.js`, `versoes-fotos-e-cartoes.mjs` (cruza quatro áreas) e os transversais: menu-lateral, tabelas-e-zoom, ajustes-de-tela, carga-por-papel, modo-restrito, papeis-por-grupo, colisoes, ds, carimbo. Posso dividir `agenda-e-inicio`, `arquivos-e-projetos` e `okrs-e-selecao` antes da onda, para cada teste ter um dono.

### Como fazer sem colisão

1. **O líder monta o andaime antes**: rotas, alias, menu, os cinco módulos novos vazios (`mod-caixa`, `mod-conta`, `mod-pedidos`, `mod-acessos`, `mod-pessoas`), os CSS já divididos e um `stub-<area>.js` por agente. Depois ninguém precisa abrir `nucleo/` nem `index.html`.
2. **A peça de decidir é uma só**, em `nucleo/`: a Caixa (1) e o pedido (2) usam a mesma. Se cada um fizer a sua, serão duas.
3. **No máximo cinco por vez.** Com dois testes simultâneos a máquina já passa de 4 de carga. Primeiro 1, 2, 3, 4 e 9, que são o que as três pessoas da missão usam; depois 5, 6, 7, 8 e 10.
4. **Módulo depende de módulo, sim**, apesar da regra: projetos usa trabalhos e arquivos, studio usa criador e fotos, relatórios usa gestão. A divisão acima mantém juntos quase todos. Os que cruzam agentes: `mod-gestao` usa trabalhos e treinamentos; `mod-projetos` usa arquivos e site; `mod-trabalhos` usa atividades. Quem é dono da função usada não a renomeia sem avisar.
5. **`node --check` antes de salvar por cima.** Todos testam na mesma árvore: um erro de sintaxe quebra os dez.
