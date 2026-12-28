# SOMA 3.0: passagem

Para quem continua o SOMA e o Projects. O pacote dos outros sistemas está em `brand/sistema-visual/passagem/`: leia o `README.md` de lá antes, porque as decisões e os critérios de pronto valem aqui também.

## Onde está cada coisa

| Preciso de | Arquivo |
|---|---|
| Visão, navegação e grupos do menu | `MISSAO.md` |
| Vocabulário e padrão dos textos | `TEXTOS.md` |
| Como escrever uma tela em JavaScript sem build | `ONDA2.md` |
| Solicitações, aprovações, concessões e o banco delas | `DOMINIO.md` |
| Grupos, Drive e GitHub | `DIRETORIO.md` |
| Entrada única e provisão, com os passos manuais | `SSO.md` (parte 9) |
| Regras de convivência, dono de cada arquivo, `VERSAO` e carimbo | `../PADROES.md` |

Tudo está no branch `claude/funny-feynman-iqlw6c` dos três repositórios, em pull requests de rascunho. **Nada foi para a produção**: nem código, nem banco, nem funções.

## O que está pronto

- **Telas migradas para a NRO UI:** Início, Caixa, Conta, Solicitações, Acessos, Cofre, Agentes, Diretório Ativo, Pessoas, Atividades, Agenda, Projetos, Treinamentos, Recursos, Marca, Gestão, Seleção, Relações institucionais, Formulários, Reporte, Relatórios, Versões, Documentos, LABBIO, quiz, sala, quiosque e páginas avulsas.
- **Banco:** 10 migrações `db/3.0.0_*.sql`, com testes em `db/testes/`, rodadas num PostgreSQL local.
- **Projects:** todas as telas, 104 testes de unidade e 129 no navegador.

## O que falta, em ordem

### 1. Antes de publicar a 3.0

1. **Migrações**, num banco de teste do Supabase primeiro. A `_1` e, logo depois, a `_10`; então `_2` a `_7` e a `_9`. A `_8` só na mesma publicação das telas, porque com ela as telas antigas param de gravar. `2.19.1_labbio_dados.sql` e as de dados têm asserções que param a transação se o banco real for diferente do esperado: leia a mensagem, não force.
2. **Entrada única.** O portal não tem mais formulário próprio: quem não tem sessão vai a `/auth/entrar/` e volta para a mesma tela. Faça antes os passos 3 e 4 da parte 9 do `SSO.md`. A sessão compartilhada entre endereços continua desligada (`modo: 'local'`) até o passo 9: ninguém é deslogado.
3. **Carimbo.** `VERSAO` e as notas da 3.0.0 já estão prontas. Se algum arquivo mudar, rode `node scripts/carimbar.mjs` por último, uma vez só, e confira a data da nota em `mod-versoes.js`.
4. **Peso do Início.** Medido no celular com 4G lento: 141 KB de estilo para um limite de 50, 81 arquivos para 45 e 4,1 s até o maior elemento. Junte as folhas de `css/` e deixe para depois o que o Início não usa (`mod-criador.js`, por exemplo). A página não pula mais: o mosaico guarda a altura da última visita (`alturaDoInicio`, em `nucleo/inicio.js`).
5. **Aparelho real, Safari, Firefox e leitor de tela.** Só foi testado no Chromium, com banco falso.

### 2. Tour

`tour.html` (2429 linhas) e `tour-ensaio.js` ainda usam `ds/`. É a única página nessa situação.

- Separe em `tour.html`, `tour.css` e `tour.js`, na raiz. O modelo é `labbio/`.
- Mantenha `sso/`, `?ensaio`, as 13 etapas, os endereços (`tour#celular` é chamado em `mod-conta.js`), as consultas e as marcas `nd.tour.*`.
- O conteúdo descreve a 2.x. Hoje: Serviços é Solicitações (`#/pedidos`), Equipe é Pessoas, o cofre fica em `#/acessos/cofre`, os avisos em `#/conta/avisos`, e há Caixa, Acessos e Diretório Ativo.
- Provável defeito: o passo "avisos" lê `notificacao_preferencias.email_modo`, e a 3.0 grava em `notificacao_canais`.
- A saudação é "Bem-vindo, Ana!": use uma que sirva a qualquer pessoa.
- Testes: `tour.mjs` e `onboarding-ensaio.mjs`.

Depois dele, **`ds/` sai**: `css/fotos.css:110`, `scripts/vitrine.mjs:24`, `testes/ds.mjs`, `brand/scripts/distribuir.mjs` e as citações em `nucleo/telas.js:20`, `css/00-antigo.css`, `README.md`, `PADROES.md` e `GUIA-EXECUCAO.md`.

### 3. Criador de peças e Studio

`mod-criador.js`, da linha 1842 em diante, e `css/criador.css` não foram migrados. As linhas 30 a 1842 são o motor que desenha a arte: nenhum pixel muda (`REF=<commit> node testes/pecas-iguais.mjs`). A recomendação é migrar no repositório `studio` e tirar o Studio daqui: ver `studio.md` no pacote.

### 4. Marca e biblioteca

`node ../brand/scripts/auditoria/marca.mjs --app membro --base ultima` passa sem desvio novo. O que é antigo está na linha de base e só pode diminuir: rode sem `--base` para ver a lista. As telas lidas de longe (`quiosque.css`, `sala.css`) têm letra própria, declarada em `deLonge` na ficha do auditor. As exceções estão no código, com o motivo em `auditar: ok`.

- `mod-site.js:220`, `:302` e `:375` usam `abreModal`: trocar por `NRO.janela` com `UI.campo`.
- Cores sem definição em `css/{00-antigo,criador,fotos}.css`, `css/recadastro.css:119`, `css/ri.css:34`, `css/atividades.css:10` e `css/avisos-layouts.css:108`.
- `css/recadastro.css` termina com um bloco `@layer antigo` que serve a outras telas: leve `.feed-ini-i` para o Início, `.pres-local` para Presença e `.pess-grupo` para Gestão. `testes/tabelas-e-zoom.mjs` cobra as duas últimas regras dele.
- Sem uso, a conferir e apagar: `.f-*`, `.artigo` e `.reacao` em `css/00-antigo.css`; `.site-*` em `css/admin.css`; `.marca-tile` e `.li-*` em `css/reporte.css`; `calMesHTML` e `calMesLigar` em `nucleo/agenda-comum.js`; `secoesProjetos` em `nucleo/menu.js:167`; `ajustarAlturaQuadro` em `mod-atividades.js`; `org-*` e `.gru-*`.
- Na biblioteca: `UI.barras` desenha um pedaço quando o valor é zero; `UI.tabela` empurra a página com a letra a 200%; `dePe` de `UI.caminho` não tem estilo; o foco vai para o (i) quando uma janela abre (`focoNaJanela`).

### 5. Entrada única, a parte que falta

Detalhe na parte 8 do `SSO.md`.

- Tour (`tour.html:1191`, `:1200`, `:1207`), notícia (`noticia.html:74`, `:106`), LABBIO (`labbio/labbio.js:123`, `:135`, `:150`) e quiz (`quiz/quiz.js:132` a `:199`) ainda têm formulário próprio: trocar por `sso.irParaEntrada()`. No LABBIO, `telaConvite` e `criarConta` ficam, porque o convite é outro. No quiz, `NQ_LOCAL` fica à parte.
- `sala.html`, `quiosque.html`, `aproveitamento/index.html` e `auth/index.html` ainda carregam a supabase-js de CDN: usar `sso/supabase-js-2.120.0.js`, com **aspas simples** na etiqueta, para o carimbo não pôr `?v=`.
- `jsqr`, `xlsx`, `jszip`, `jspdf` e os geradores de QR vêm de CDN em dez arquivos: copiar para `vendor/`, na mesma versão, antes do passo 9.
- Com o passo 5, a senha mínima passa de 8 para 12 caracteres também em `tour.html` e `labbio/labbio.js`.
- Provisão no Google e no GitHub (`supabase/functions/provisionar/`): o código tem testes, mas nunca rodou contra os serviços de verdade.

### 6. Alvos de toque

No celular, o auditor de acesso pede 44 px. A biblioteca já resolve botão pequeno, recorte, voltar, link de seção e legenda dos blocos. Restam casos de tela, como `a.ini-cfg` e `a.ir`: rode `node ../brand/scripts/auditoria/acesso.mjs --app membro --todas` e corrija por tela. Onde dois links ficam em linhas vizinhas, a área não chega a 44 px sem afastar as linhas; ficam em 24 px ou mais, o mínimo da WCAG 2.2.

### 7. Detalhes de tela

- `nucleo/rotas.js`: E-mails e Site têm o mesmo título de aba.
- `nucleo/menu.js:88`: a lista de plataformas não tem o Docs.
- Atividades no celular mostra a mesma navegação duas vezes.
- `mod-selecao.js:471`: travessão no e-mail ao candidato. "Onde — como entra na frase" vem do banco (`db/v26_formularios.sql:345`).
- Recursos do LABBIO: "pela digital, com foto" descreve a biometria. Confirme com o laboratório.
- Projects: a Carteira no celular não mostra as colunas; `public/marca` tem quatro arquivos sem uso; o quadro usa `n-kan-*` com o dnd-kit, à parte de `NRO.quadro`.
- `auth/index.html`, no repositório que está no ar, precisa da pasta `ui/` ao lado.

## O que mudou no comportamento

Para a nota da versão e para quem dá suporte:

- Pedido virou solicitação. Os endereços `#/pedidos` continuam.
- PDF e Excel de Relatórios e a lista de e-mails de candidatos não saíam na 2.x por um erro no código. Agora saem.
- LABBIO abre no tema claro. O quiosque não mostra mais sensação térmica nem precipitação.
- Versões aparecem com filtros. Reporte tem "Registrar ausência".
- Zoom por pinça liberado em todas as telas.
- Sair encerra só o aparelho em uso. Antes, encerrava todos e os agentes conectados.
- "Esqueci minha senha" e "Primeiro acesso" ficam na entrada única.

## Testar

```bash
python3 -m http.server 8765
```

```bash
PARTE=1/4 bash testes/rodar-tudo.sh
```

São quatro partes, que podem rodar ao mesmo tempo em máquina com folga. `testes/LEIAME.md` diz o que cada teste cobre. O fluxo `.github/workflows/testes.yml` roda o mesmo a cada pull request e compara a biblioteca com o branch de mesmo nome do `brand`.
