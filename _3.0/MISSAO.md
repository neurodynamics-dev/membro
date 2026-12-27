# SOMA 3.0: a missão

Este arquivo é o contrato entre todos os agentes que constroem a 3.0. Leia inteiro antes de mexer em qualquer coisa. Quando o código e este arquivo discordarem, avise o líder; não escolha sozinho.

## O que estamos fazendo

O SOMA vira o centro do ecossistema da NeuroDynamics: um lugar só para pessoas, acessos, contas, senhas, solicitações, trabalho, bens e agentes. Trabalhos longos moram em plataformas próprias (Projetos, Documentos, Studio, LABBIO), com o mesmo banco, a mesma entrada (SSO), a mesma casca e os mesmos blocos de interface.

Três pessoas guiam toda decisão:

1. **Quem pede.** Entra de vez em quando, no celular, para pedir um acesso. Precisa achar o que quer escrevendo o nome, pedir em menos de um minuto, saber **quem decide e quando**, e voltar só quando estiver pronto.
2. **Quem decide** (gestor, dono do sistema, Depto. de Pessoal). Precisa ver tudo o que pesa na decisão numa tela só, decidir sem abrir outra, e nunca ter de lembrar o próximo passo.
3. **Quem cuida** (admin, DP). Precisa saber quem tem acesso a quê, por quê, desde quando e até quando, e que quem sai perde tudo no mesmo dia.

O sistema move a equipe: cada tela responde "o que espera por mim?", "o que acontece agora?" e "quem está com isto?". Nada termina em "enviado"; termina com o próximo passo.

## Princípios de produto

- **Uma caixa só.** Tudo que espera uma pessoa aparece em `#/caixa`: aprovações, tarefas, revisões, obrigações, senhas a trocar. Cada item diz o verbo ("Decidir", "Revisar", "Trocar") e se resolve ali quando dá.
- **O caminho antes do envio.** Antes de enviar uma solicitação, a pessoa vê as etapas, os nomes de quem decide e o prazo típico.
- **Acesso tem dono, motivo e fim.** Todo acesso concedido guarda de onde veio (solicitação, grupo, perfil, direto), quem aprovou e quando vence. O padrão é vencer.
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
| A equipe | **Solicitações** | Nova solicitação, Minhas solicitações, Atendimento (quem atende), Fluxos (admin e DP) |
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
#/pedidos                       Nova solicitação: o catálogo de serviços e sistemas
#/pedidos/novo/<servico>[/<item>]   a solicitação (ex.: #/pedidos/novo/acesso/github)
#/pedidos/meus
#/pedidos/<PROTOCOLO>           uma solicitação, para quem a abriu e para quem decide
#/pedidos/atendimento           a fila de quem atende
#/pedidos/fluxos[/<id>]         os fluxos de aprovação
#/pessoas                       Diretório
#/pessoas/<registro>[/acessos|trabalho|historico]
#/pessoas/organograma|presenca|publicacoes
#/diretorio, #/diretorio/solicitar[/<prefixo>], #/diretorio/grupos[/<prefixo>[/<parte>]], #/diretorio/recursos, #/diretorio/conexoes[/<id>]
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

**A marca que já existe, reorganizada.** Quem usa o SOMA de hoje precisa reconhecer o de amanhã: a mesa em Pia, os cartões claros, os verdes de Cortex, a luz no canto, o Void no escuro, as famílias de cor, o Synapse nas marcas pequenas. O que muda é a ordem: cada informação tem começo e fim.

1. **Um assunto, uma superfície.** Três planos e só três: `--fundo` (a mesa), `--superficie` (a folha: um assunto) e `--miolo` (o recorte dentro dela: um grupo do mesmo assunto). Nunca uma superfície dentro de outra. O cabeçalho da tela é o único conteúdo que fica direto na mesa.
2. **O mesmo espaço entre superfícies**, sempre `--vao`. Cantos concêntricos: superfície `--raio-g`, miolo `--raio-m`, item `--raio`. O que se aperta usa `--raio`, a etiqueta `--raio-p` (14, 10, 8 e 5 px). Pílula só em escolha entre várias opções (`UI.escolhas({ varias:true })`, como grupos de acesso); nunca em rótulo, estado, etapa, botão ou aba (decisão do usuário). Linhas de 1 px só dentro da superfície, entre itens da mesma lista.
3. **Toda superfície tem cabeça**: título à esquerda, o que se faz com ela à direita. Na mesma fileira, todas têm a mesma altura e as bordas se alinham.
4. **A cor é da Neuro, e cada uma tem um serviço.**
   - `--marca` (Cortex; no escuro, Cortex médio): botão principal, etapa atual, escolha marcada.
   - `--acento` (Axon; no escuro, Íon médio): link, item aberto, hoje, foco, barra de progresso.
   - `--destaque` (Synapse): o contador do que espera, o "agora", e o botão `.confirma`. Nada além disso.
   - **As famílias dizem o assunto**, sempre no quadro do ícone (`UI.quadro(icone)` já escolhe): agenda e projetos Íon, atividades Retina, solicitações Cortex, pessoas Neuron, acessos Nexo, cofre Lúmen, treinamentos Dendrito, documentos Glia, patrimônio e LABBIO Ritmo, publicações e marca Plexo, agentes e seleção Íris. Fundo claro com o escuro da família; no tema escuro, o contrário (`.tom-<familia>`: `--tf`, `--tt`, `--tc`).
   - Estado tem cor própria (`--ok`, `--atencao`, `--erro`, `--info`) e sempre uma palavra.
5. **Uma área de cor por tela, no máximo**: a **luz** (`.luz`, ou `UI.widget({ luz:true })`), nos verdes da casa com meio-tom de pontos. É para a pergunta principal da tela, com número grande. Tela de lista ou de formulário não precisa dela.
   - **As pinturas** (`UI.pintura`) são a luz da casa em movimento: `veu` (enche até a meta), `horizonte` (sobe com a contagem), `fitas` (aviso ou pendência comum), `seda` (destaque, com meio-tom) e `ceu` (o céu da hora). Moram na barra de avisos e nos widgets do Início. Nas outras telas, no máximo uma, no topo, e nunca atrás de tabela, lista ou quadro. A cor é a da família do assunto.
   - A pintura nunca informa sozinha: o número ou o nome vai escrito. Onde há texto por cima, o CSS do lugar declara `--pintura-texto:1` (texto à esquerda) ou `2` (bloco cheio), e a luz cede o lugar.
6. **Título em Archivo.** A NRO Serif não entra na interface. Texto em Instrument Sans, 15 px; nada abaixo de 12 px (11 px só na hora, em Plex Mono, dentro de um compromisso). Plex Mono em código, protocolo e hora de agenda.
7. **Número grande, leve, com a unidade em cinza ao lado** (`UI.metricas`). A forma do dado vai no pé: `UI.riscos` (série), `UI.partes` (partes de um todo), `UI.onda` (quanto já andou de um total, com a conta escrita ao lado), `UI.pontos` (um ponto por coisa, na cor de quem está com ela), `UI.proximosDias` (em quais dos próximos dias algo vence) e `UI.relogio`/`UI.anel` (o dia, uma contagem). Gráfico de verdade: `UI.colunas`, `UI.linhas`, `UI.barras`, `UI.fatias`, `UI.calor`.
8. **Hachura é o que ainda não aconteceu**: etapa que falta, previsto, reservado. Cheio é o que aconteceu.
9. **Etapas em blocos** (`UI.caminho`): cumprida com visto, atual cheia, o que falta hachurado; embaixo, quem e quando.
10. **Sem** desenho de pulso ou batimento, sombra em repouso, eyebrow, emoji, ponto médio, travessão separador, caixa alta com tracking, seta no fim do texto. Gradiente só na luz, nas pinturas e no brilho da mesa.
11. **Alinhado à esquerda**, sempre.
12. **Movimento curto** (120 a 220 ms), só para mostrar de onde algo veio ou que algo mudou. A exceção é a luz: a pintura com `vivo:true` anda devagar enquanto está à vista (uma por aviso, e no widget principal); as outras só com o ponteiro ou o foco. Param com `prefers-reduced-motion`, com o botão de pausa dos avisos e em Conta › Aparência › Animações (`NRO.pinturas.movimento`).
13. **Alvo de toque** de 44 px no celular, 36 px no computador. Foco sempre visível, em `--acento`, 2 px.

Escrita: português do Brasil, frase normal (só a primeira maiúscula), verbo no botão, sem jargão ("Solicitar acesso", não "Abrir ticket"). O mesmo nome do começo ao fim: o botão "Conceder acesso" gera o aviso "Acesso concedido". Erro diz o que houve e o que fazer.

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
- Confira no navegador antes de dizer que está pronto: 1440 e 390 px, claro e escuro, teclado, sem erro no console. Diga o que não conferiu.
- Não pule, apague nem afrouxe teste para passar. Se o comportamento mudou de propósito, atualize o teste e diga por quê.
- Nada de segredo, dado real de pessoa ou identificador de modelo no repositório.
- Dados de exemplo: só os nomes fictícios do stub.
