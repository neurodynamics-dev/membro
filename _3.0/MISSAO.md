# SOMA 3.0: a missão

Este arquivo é o contrato entre todos os agentes que constroem a 3.0. Leia inteiro antes de mexer em qualquer coisa. Quando o código e este arquivo discordarem, avise o líder; não escolha sozinho.

## O que estamos fazendo

O SOMA vira o centro do ecossistema da NeuroDynamics: um lugar só para pessoas, acessos, contas, senhas, pedidos, trabalho, bens e agentes. Trabalhos longos moram em plataformas próprias (Projetos, Documentos, Studio, LABBIO), com o mesmo banco, a mesma entrada (SSO), a mesma casca e os mesmos blocos de interface.

Três pessoas guiam toda decisão:

1. **Quem pede.** Entra de vez em quando, no celular, para pedir um acesso. Precisa achar o que quer escrevendo o nome, pedir em menos de um minuto, saber **quem decide e quando**, e voltar só quando estiver pronto.
2. **Quem decide** (gestor, dono do sistema, Depto. de Pessoal). Precisa ver tudo o que pesa na decisão numa tela só, decidir sem abrir outra, e nunca ter de lembrar o próximo passo.
3. **Quem cuida** (admin, DP). Precisa saber quem tem acesso a quê, por quê, desde quando e até quando, e que quem sai perde tudo no mesmo dia.

O sistema move a equipe: cada tela responde "o que espera por mim?", "o que acontece agora?" e "quem está com isto?". Nada termina em "enviado"; termina com o próximo passo.

## Princípios de produto

- **Uma caixa só.** Tudo que espera uma pessoa aparece em `#/caixa`: aprovações, tarefas, revisões, obrigações, senhas a trocar. Cada item diz o verbo ("Decidir", "Revisar", "Trocar") e se resolve ali quando dá.
- **O caminho antes do envio.** Antes de mandar um pedido, a pessoa vê as etapas, os nomes de quem decide e o prazo típico.
- **Acesso tem dono, motivo e fim.** Todo acesso concedido guarda de onde veio (pedido, grupo, perfil, direto), quem aprovou e quando vence. O padrão é vencer.
- **Menor privilégio com pouca fricção.** O que o grupo da pessoa já dá é automático; o que é de baixo risco tem uma etapa; o crítico tem duas e prazo curto.
- **Tudo deixa registro.** Cada mudança tem autor, hora e motivo. O registro é só de acrescentar.
- **Degradar, não sumir.** Quem não pode gerir vê menos, não uma tela vazia.
- **Conta só o que é verdade.** Se uma concessão ainda é manual, a tela diz "alguém precisa liberar" e lista o que fazer. Nunca mostre automático o que não é.

## Navegação

Trilho escuro à esquerda, igual em todas as plataformas. Só o espaço aberto mostra os filhos.

| Bloco | Espaço | Filhos |
|---|---|---|
| Meu dia | **Início** | |
| | **Caixa** (com contador) | Para decidir, Para fazer, Avisos, Resolvidos |
| | **Agenda** | Calendário, Configurações |
| | **Atividades** | Minhas, os quadros da pessoa, Carga da equipe |
| A equipe | **Pedidos** | Pedir, Meus pedidos, Atendimento (quem atende), Fluxos (admin e DP) |
| | **Pessoas** | Diretório, Organograma, Grupos, Presença, Treinamentos, Publicações |
| | **Acessos** | Meus acessos, Sistemas, Cofre, Contas, Agentes, Revisões, Registro |
| | **Recursos** | Arquivos, Patrimônio, Biblioteca, Marca |
| | **Projetos** | Carteira, Trabalhos, Pessoas e trabalhos, Objetivos |
| Gestão (por papel) | **Gestão** | Painel, Seleção, Relações institucionais, Comunicação, Relatórios, Configurações |
| Rodapé do trilho | Plataformas | Projetos, Documentos, Studio, LABBIO, Marca, Site |
| | Conta | `#/conta`: perfil, segurança, aparelhos, avisos, aparência |

### Rotas canônicas

```
#/                              Início
#/caixa[/fazer|avisos|resolvidos]
#/pedidos                       Pedir: o catálogo de serviços e sistemas
#/pedidos/novo/<servico>[/<item>]   o pedido (ex.: #/pedidos/novo/acesso/github)
#/pedidos/meus
#/pedidos/<PROTOCOLO>           um pedido, para quem pediu e para quem decide
#/pedidos/atendimento           a fila de quem atende
#/pedidos/fluxos[/<id>]         os fluxos de aprovação
#/pessoas                       Diretório
#/pessoas/<registro>[/acessos|trabalho|historico]
#/pessoas/organograma|presenca|publicacoes
#/pessoas/grupos[/<prefixo>]
#/pessoas/entrada[/<id>]        admissão, mudança e saída
#/acessos                       Meus acessos
#/acessos/sistemas[/<chave>]
#/acessos/cofre[/...]  #/acessos/contas  #/acessos/agentes
#/acessos/revisoes[/<id>]  #/acessos/registro
#/conta[/seguranca|aparelhos|avisos|dados]
#/projetos[/...]  #/projetos/objetivos[/<codigo>]
#/arquivos  #/patrimonio  #/biblioteca  #/marca  #/treinamentos  #/agenda  #/atividades  (como hoje)
#/gestao[/<painel>]
```

Endereço antigo nunca quebra: a tabela `ALIAS` em `nucleo/rotas.js` leva ao novo e corrige a barra. O módulo continua recebendo `(sub, sub2)` como sempre.

## Linguagem visual

Papel, tinta e fotografia. A referência é o Manual da marca (visual Índice) e o neurodynamics.dev.

1. **Dois temas**: Papel (padrão, `#F7F4EE`) e Noite (`#050807`). O trilho é escuro nos dois.
2. **Linhas, não caixas.** Separe com espaço e uma linha de 1 px. Superfície branca (`--folha`) só para o que flutua ou se arrasta: janela, menu, cartão do quadro, campo. Nunca caixa dentro de caixa.
3. **Escala grande no título, calma no resto.** Título de tela em Archivo 400, grande, entreletra negativa. Texto 15 px. Nada abaixo de 12 px.
4. **NRO Serif só em título humano**: saudação, nome de pessoa no perfil, resultado de uma decisão ("Acesso concedido"), estado vazio que conversa. Nunca em rótulo, botão, tabela ou texto corrido.
5. **Plex Mono só em código e protocolo.**
6. **Synapse (`#CEDC00`) só no ato que confirma**: aprovar, conceder, assinar, concluir. Um por tela, no máximo. A ação principal comum é tinta cheia. Seleção, foco, contador e destaque são em tinta.
7. **Estado = marca + palavra.** A marca de estado é um círculo que se enche (`estado()`): nunca só cor.
8. **Raio 4 px** em controle, 6 px em camada, 0 em foto e capa. Retrato de pessoa é quadrado com raio 4.
9. **Sem** gradiente, brilho, vidro, sombra em repouso, eyebrow, emoji, ponto médio, travessão separador, caixa alta com tracking.
10. **Alinhado à esquerda**, sempre. Nada centralizado.
11. **Movimento curto** (120 a 220 ms), só para mostrar de onde algo veio ou que algo mudou; `prefers-reduced-motion` desliga.
12. **Alvo de toque** de 44 px no celular, 32 px no computador. Foco sempre visível, em tinta, 2 px.

Escrita: português do Brasil, frase normal (só a primeira maiúscula), verbo no botão, sem jargão ("Pedir acesso", não "Abrir ticket"). O mesmo nome do começo ao fim: o botão "Conceder acesso" gera o aviso "Acesso concedido". Erro diz o que houve e o que fazer.

## Arquitetura

- **Sem build** no portal: script clássico, global, `onclick` nos templates. Continua assim.
- `nucleo/*.js`: a casca, na ordem do `index.html`. Era um arquivo só; cada um tem um assunto.
- `mod-*.js`: módulos sob demanda. Módulo não depende de módulo. Nome global novo leva o prefixo do módulo.
- `ui/`: a **biblioteca** (`nro-ui.css`, `nro-ui.js`), cópia gerada de `brand/_biblioteca/`. **Nunca edite `ui/` à mão**: edite na origem e rode `node scripts/distribuir-biblioteca.mjs` no brand.
- `css/<modulo>.css`: o que é próprio de um módulo. Encolhe a cada tela migrada. Só token, nunca valor solto; se um bloco existe na biblioteca, use o dela.
- `db/3.0.0_*.sql`: migrações. **Ninguém aplica nada em produção.** Teste no PostgreSQL local.
- `testes/`: stub do Supabase. Função de banco nova entra no stub com o mesmo comportamento.

## Regras de trabalho em paralelo

- Uma máquina, quatro CPUs, uma cópia de trabalho para todos. Servidores já no ar: portal em `localhost:8765`, brand em `localhost:8766`. Não suba outro nas mesmas portas, não mate os que existem.
- **Cada arquivo tem um dono** (tabela em `ESTADO.md`). Precisa mudar arquivo de outro? Mande mensagem ao dono ou ao líder. Editar por cima apaga trabalho.
- **Não faça commit, push, checkout, stash nem reset.** O líder faz.
- Rode só os testes da sua área (`node testes/<nome>.mjs`), nunca `rodar-tudo.sh`.
- Capturas e rascunhos em `/tmp/claude-0/s/218801798164/scratchpad/<seu-nome>/`.
- Confira no navegador antes de dizer que está pronto: 1440 e 390 px, Papel e Noite, teclado, sem erro no console. Diga o que não conferiu.
- Não pule, apague nem afrouxe teste para passar. Se o comportamento mudou de propósito, atualize o teste e diga por quê.
- Nada de segredo, dado real de pessoa ou identificador de modelo no repositório.
- Dados de exemplo: só os nomes fictícios do stub.
