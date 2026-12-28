# Estado da missão e donos de arquivo

O líder mantém esta tabela. Cada agente só escreve no que é seu.

## Onda 1 (fundação)

| Agente | Dono de | Situação |
|---|---|---|
| lider | `ui/`, `brand/_biblioteca/` (menos `icones/`), `nucleo/`, `index.html`, `css/base,menu,layout,login,janela,comum,pecas,rodape,inicio,avisos,avisos-layouts` | em curso |
| banco | `db/3.0.0_*.sql`, `db/testes/3.0.0_*`, `testes/stub-acessos.js`, `testes/acessos-dominio.mjs` | em curso |
| identidade | `_3.0/SSO.md`, `auth/entrar/`, `oauth/`, `supabase/functions/{provisionar,sessao}/`, `sso/` | em curso |
| icones | `brand/_biblioteca/icones/` | em curso |
| auditores | `brand/.claude/`, `brand/scripts/auditoria/`, `.github/workflows/` dos quatro repositórios | em curso |
| supervisor | `_3.0/SUPERVISAO.md` | em curso |

## Onda 2 (telas)

Arquivos, rotas e testes de cada área: parte 5 de `SUPERVISAO.md`. Regras: `ONDA2.md`.

| Agente | Áreas da parte 5 | Situação |
|---|---|---|
| caixa-conta | 1, menos `nucleo/inicio.js`, `nucleo/caixa.js` e `css/inicio.css`, que são do líder | em curso |
| pedidos | 2, mais `nucleo/decidir.js` | em curso |
| acessos | 3 | em curso |
| pessoas | 4 | em curso |
| atividades-agenda | 5, mais os blocos quadro (kanban) e calendário da biblioteca | em curso |
| projetos-treinamentos | 6 | na fila |
| recursos | 7 | na fila |
| studio-marca | 8 | na fila |
| gestao | 9, mais o bloco de gráficos da biblioteca | na fila |
| selecao-ri | 10 | na fila |
| projects | o repositório `projects` inteiro | na fila |

## Decisões já tomadas (não reabrir)

- Texto corrido: Instrument Sans é o padrão; Archivo leve (350) é a opção, trocada por um atributo na raiz.
- NRO Serif só em título humano. Synapse só no ato que confirma.
- A biblioteca mora em `brand/_biblioteca/` (pasta fora do site) e aparece dentro do SOMA, para quem entrou.
