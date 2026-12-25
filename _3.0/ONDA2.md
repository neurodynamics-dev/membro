# Onda 2: como migrar uma área

> A direção visual mudou em 25 de dezembro, a pedido de quem vai usar: superfícies que delimitam cada informação, com a paleta da Neuro. Valem a parte "Linguagem visual" da MISSAO.md e este arquivo; o que você leu antes sobre linhas, traço, pulso e NRO Serif não vale mais.

Leia nesta ordem: `MISSAO.md`, `DOMINIO.md`, `SUPERVISAO.md` (partes 1 a 3 e a sua linha da parte 5), este arquivo. Depois abra o portal e olhe o **Início**: ele é a referência de acabamento.

## O que já está pronto

- **Casca**: barra do alto, menu, busca, janelas, rotas. `index.html`, `nucleo/` e `ui/` são do líder. Exceções: os arquivos de `nucleo/` que a sua linha lista, e as **linhas do seu espaço** nas tabelas `LEVA` e `ABRE` de `nucleo/rotas.js` (use edição pontual, nunca regrave o arquivo).
- **Camadas de CSS**, da mais fraca à mais forte: `base, antigo, tokens, blocos, padroes, casca, telas, utilidades`. Todo `css/<modulo>.css` começou em `@layer antigo`, já na escala nova. Ao migrar, **regrave o seu arquivo inteiro em `@layer telas`** e apague o que a biblioteca cobre. A meta é um arquivo pequeno.
- **Biblioteca** (`ui/`, fonte em `/home/user/brand/_biblioteca/fonte/`): leia `30-blocos.css`, `40-padroes.css` e `ui.js` antes de escrever qualquer marcação. O que falta nela e serve a mais de uma tela entra **nela**, como bloco em `fonte/blocos/<nome>.css` e `.js`; o que é só seu fica no seu CSS.
  Depois de mexer: `cd /home/user/brand && node scripts/distribuir-biblioteca.mjs ../membro`.

## O vocabulário

| Quero | Uso |
|---|---|
| Topo da tela | `UI.cab({ voltar:[texto,href], trilha, titulo, guia, meta, acoes })` ou o `cabecalho()` antigo, que já tem a forma nova |
| Seções do espaço / recorte da lista | `UI.secoes([[chave,texto,href,n]], atual)` / `UI.recorte([[valor,texto]], atual, 'funcao')` |
| Superfície de um assunto | `UI.secao({ titulo, acaoHtml, corpoHtml })` ou, na grade de 12, `UI.widget({ titulo, tam:'w3'…'w12', acaoHtml, corpoHtml, luz })` dentro de `<div class="n-widgets">` |
| Grupo dentro da superfície | `<div class="n-miolo">…</div>` |
| Ícone de um assunto, na cor dele | `UI.quadro('acessos')`; outra família: `UI.quadro(icone, { tom:'iris' })` |
| Lista | `UI.lista([UI.item({ href|onclick, iconeHtml, titulo, detalhe, fimHtml })], vazio)` |
| Pessoa | `UI.retrato(p, 'p'|'g'|'gg')`, `UI.pessoa(p, sub)`, `UI.pessoas(lista)` |
| Estado | `UI.estado('espera', 'Com a Ana')`: marca e palavra |
| Etapas de um pedido | `UI.caminho([{ nome, situacao:'feito'|'agora'|'falta'|'parou', texto, pessoa }])`: pílulas |
| Histórico | `UI.tempo([{ autor, textoHtml, quando, fala, icone }])` |
| Pares nome e valor | `UI.pares([[nome, html]])` |
| Partes de um todo, série miúda | `UI.partes([[n, 'ok'|'atencao'|'falta'|'tom-ion'…, nome]])`, `UI.riscos([1,4,2,…])` |
| Pronto, deu certo | `UI.feito({ titulo, texto, acaoHtml })` |
| Catálogo | `UI.indice([{ titulo, detalhe, href }])` |
| Formulário | `UI.campo({...})`, `UI.opcoes({...})`, `UI.escolhas({...})`, `UI.erroNoCampo(id, texto)` |
| Vazio, nota, número, carregando | `UI.vazio`, `UI.nota(tipo, html)`, `UI.metricas([[valor, rotulo, { un, sub, peHtml, href }]])`, `UI.esqueleto(n)` |
| Tempo em palavras | `UI.quando(data)`, `UI.prazo(data)`, `UI.dataCurta(data)` |
| Janela, folha lateral, pergunta | `NRO.janela(html, {tamanho})`, `NRO.folha({titulo, corpoHtml, peHtml})`, `await NRO.perguntar({titulo, texto, botao, confirma, perigo, campoTexto, obrigatorio})` |
| Menu de ações, aviso que passa, botão ocupado | `NRO.menu(botao, itens)`, `toast(texto, erro, {rotulo, fazer})`, `NRO.ocupado(botao, async () => …)` |
| Decidir um pedido | `abrirDecisao(protocolo, aoDecidir)`, de `nucleo/decidir.js`. Uma só para todos |
| Números do menu | `contar({ decidir, fazer, avisos, atender })` |

Botões: `.btn.solid` (a ação principal, uma por tela), `.btn.ghost`, `.btn` (quieto), `.btn.perigo`, `.btn.confirma` (Synapse: só aprovar, conceder, assinar, concluir; na lista, "Aprovar" é botão comum).

Solta na página, uma `.n-lista`, `.n-tabela` em `.n-rola`, `.n-pares`, `.n-ajustes` ou `UI.tabela` já vira superfície sozinha; dentro de outra, perde a moldura. Lista e detalhe: `.n-duas` com `.n-duas-lista` e `.n-duas-detalhe`. Objeto com lateral: `.n-objeto` com `.n-lateral`. Barra de decisão: `.n-decisao`.

## A forma de cada tipo de tela

- **Painel** (Início, visão de uma área): grade `n-widgets`, a luz para a pergunta principal, o que espera pela pessoa ao lado dela.
- **Lista** (contas, sistemas, pessoas): cabeçalho, seções se houver, e **uma** superfície com busca e filtros na primeira linha e a tabela embaixo. Números de resumo, se mudam decisão, em `UI.metricas` acima.
- **Objeto** (um pedido, uma pessoa, um sistema): cabeçalho com estado; à esquerda as etapas e o conteúdo, uma superfície por assunto; à direita a lateral com a ficha e quem está envolvido.
- **Formulário**: coluna `.n-coluna`, uma superfície por passo; a lateral mostra o que vai acontecer depois de enviar.
- **Caixa**: lista à esquerda, detalhe à direita.

## O que faz uma tela estar pronta

1. Responde "o que espera por mim?", "o que acontece agora?" ou "quem está com isto?", e termina com o próximo passo.
2. De longe, com os olhos semicerrados, dá para contar os assuntos da tela: cada um na sua superfície, com título. Nada em caixa alta, sem travessão separador, ponto médio, seta no fim do texto, emoji ou sombra em repouso.
3. Sem `style=` de cor, tamanho ou espaço. Só tokens.
4. Funciona no teclado, em 1440 e 390 px, no claro e no escuro, sem erro no console. **Abra as capturas e olhe.** Se não der para reconhecer a Neuro nela, falta a cor do assunto; se parecer um painel genérico, sobra caixa.
5. Os quatro estados: carregando, vazio, erro (o que houve e o que fazer) e cheio.
6. Nada do que a tela fazia antes sumiu. Se tirou algo de propósito, diga no relatório.

## Ver e testar

- Captura: `REG=<registro> STUB=<arquivo> node testes/tela.mjs '#/rota' /tmp/claude-0/s/218801798164/scratchpad/<voce>/x.png [largura] [altura] [claro|escuro] [full] [js]`.
- `testes/stub-supabase.js` é do supervisor. Dado novo entra em `testes/stub-<area>.js`, seu, carregado depois. `testes/stub-acessos.js` é do agente do banco.
- A função nova pode não existir em produção: se `sb.rpc` falhar, a tela diz o que falta ou cai no caminho antigo, sem quebrar.
- Rode os testes da sua linha. Mudou de propósito? Atualize o teste. Falhou por outro motivo? Conserte o código.
- `node --check` antes de salvar por cima; `node testes/colisoes.mjs` no fim (um nome global repetido derruba o portal inteiro).
- Não rode `scripts/carimbar.mjs`: o líder roda ao juntar.

## O relatório final

Até 25 linhas: o que ficou pronto, o que mudou de comportamento, o que falta, o que não conferiu, testes (passou/falhou) e pedidos ao líder. Diga quais capturas valem ver.
