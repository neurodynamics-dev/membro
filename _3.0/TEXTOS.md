# Textos da interface

O contrato de escrita da 3.0. Detalha o §9 do PADROES.md e `brand/fundamentos/redacao/`; quando houver dúvida, vale o mais curto.

## Título
- **O nome da coisa ou o ato, e nada mais.** Sem artigo, sem pergunta, sem frase.

| Errado | Certo |
|---|---|
| Pedir um acesso | Solicitar acesso |
| O quadro de atividades | Quadro de atividades |
| O que está parado, e com quem | Pendências |
| Que pedido demora mais? | Tempo por tipo de solicitação |
| Quem entra e quem sai | Entradas e saídas |
| A sua equipe usa, e você ainda não tem | Usados pela equipe |

- Vale para tela, janela, seção, widget, item de menu, aba e nome de caminho.
- Pergunta só na janela que confirma um ato: "Excluir o aviso?".

## Linha embaixo do título
- **Só com um fato que muda:** número, prazo, com quem está. "7 para decidir, 1 fora do prazo."
- Se a frase seria a mesma amanhã, ela está descrevendo a tela: sai.

## Explicação
Para cada frase, nesta ordem:
1. **A pessoa faz algo diferente por ter lido?** Não: apague. "O código sai depois que a atividade é criada", "Aqui a equipe registra o que fez", "Nada aqui se apaga" saem.
2. **Dá para dizer no rótulo, no botão ou no exemplo do campo?** Diga lá.
3. **Sobrou uma regra ou uma consequência que não se vê?** Vai no (i): `UI.cab({ info })`, `UI.secao({ info })`, `UI.campo({ info })`, `UI.opcoes({ info })` ou `UI.info(texto, rotulo)` ao lado do título. Uma ou duas frases.

Ficam à vista, sem (i), só: o erro; o prazo; a consequência de um ato que não se desfaz, na janela que confirma; e o formato que o campo aceita ("PDF, até 20 MB").

## Itens de lista e de catálogo
- O detalhe só existe se distingue um item do outro, ou traz estado e prazo. Repetir o nome com outras palavras não é detalhe.

## Estado vazio
- Uma linha: "Nenhuma atividade aberta." Se houver um próximo passo, ele é o botão, não uma segunda frase.

## Tom
- Impessoal ou imperativo: "Informe o motivo.". Sem "dá para", "é só", "por enquanto", "a gente", "aqui você", "bom saber".
- Sem travessão, ponto médio, seta, emoji ou exclamação.

## Um nome para cada coisa

| Escreva | E não |
|---|---|
| solicitar, solicitação, Solicitações | pedir, pedido, ticket, chamado |
| conceder, liberar | dar acesso |
| revogar (quem administra), devolver (quem tem) | tirar, remover acesso |
| atividade, quadro de atividades | tarefa, card, cartão, kanban |
| entrada, saída | onboarding, offboarding |
| pessoa, membro | usuário |
| responsável (de um sistema) | dono |
| excluir | deletar, apagar |

- "Pedido" some também do texto corrido e muda a concordância: "Solicitação enviada", "3 solicitações abertas".
- Só muda o que a pessoa lê. Rotas (`#/pedidos`), nomes de função, de arquivo, de classe, de tabela e de coluna ficam como estão.
- Texto escrito por alguém (motivo, comentário, aviso) não se altera.

## Conferência
`node testes/textos.mjs` abre as telas e acusa título com artigo ou pergunta, vocabulário fora da tabela, vazio com mais de uma frase e parágrafo de explicação à vista.
