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

## Decisões já tomadas (não reabrir)

- Texto corrido: Instrument Sans é o padrão; Archivo leve (350) é a opção, trocada por um atributo na raiz.
- NRO Serif só em título humano. Synapse só no ato que confirma.
- A biblioteca mora em `brand/_biblioteca/` (pasta fora do site) e aparece dentro do SOMA, para quem entrou.
