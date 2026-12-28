# soma-github: ações do GitHub na aba Progresso

Só lê. Conta commits, pull requests, revisões e issues dos repositórios da equipe, de duas formas: o GitHub avisa na hora (webhook) e, às 3h, o banco pede uma conferência dos últimos três dias. Guarda conta, tipo, repositório e hora. Não guarda mensagem, título, comentário, código nem e-mail.

O número só aparece na ficha de quem informou a conta do GitHub, e só para a pessoa, a gestão dela e o Depto. de Pessoal.

## Testar

```bash
cd supabase/functions/soma-github
node --experimental-strip-types soma-github.test.ts
```

## Ligar

A migração `db/3.1.0_5_progresso.sql` vem antes. Os valores dos segredos vão direto para o painel do Supabase, nunca para um arquivo ou conversa.

1. **Aplicativo do GitHub.** Em `github.com/organizations/neurodynamics-dev/settings/apps`, "New GitHub App":
   - Nome: `SOMA leitura`. Página: `https://membro.neurodynamics.dev`.
   - Webhook ligado, com o endereço `https://<projeto>.supabase.co/functions/v1/soma-github` e um segredo novo, longo e aleatório.
   - Permissões de repositório, todas **Read-only**: Contents, Issues, Metadata e Pull requests. Nenhuma de escrita, nenhuma de organização.
   - Eventos: Issues, Pull request, Pull request review e Push.
   - Onde pode ser instalado: **Any account**, porque os repositórios ficam em duas contas.
2. Gere uma chave privada (arquivo `.pem`) e anote o App ID.
3. **Instale** em `neurodynamics-dev` (todos os repositórios) e em `matheusmarcondes1` (só os da equipe). A segunda instalação quem faz é o dono da conta.
4. **Segredos da função**, em Edge Functions, Secrets:

   | Nome | Valor |
   |---|---|
   | `GITHUB_LEITURA_APP_ID` | o App ID |
   | `GITHUB_LEITURA_CHAVE` | o conteúdo do `.pem` |
   | `GITHUB_LEITURA_WEBHOOK` | o segredo do webhook |
   | `GITHUB_LEITURA_CONTAS` | `neurodynamics-dev,matheusmarcondes1` |
   | `SOMA_GITHUB_SEGREDO` | outro segredo novo, longo e aleatório |

5. **Publique** `index.ts` com o nome `soma-github` e **Enforce JWT verification desligado**: o GitHub não manda token, e a função confere a assinatura.
6. **No cofre do banco**, em Vault, crie `soma_github_segredo` com o mesmo valor de `SOMA_GITHUB_SEGREDO`.
7. **Primeira carga**, no editor de SQL: `select public.github_chamar(365);`. Se a resposta da função vier com `faltam`, repita para cada repositório: `select public.github_chamar(365, 'neurodynamics-dev/membro');`.

## Desligar

Apague `soma_github_segredo` do cofre e desinstale o aplicativo. O que já foi contado fica.
