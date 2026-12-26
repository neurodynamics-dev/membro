# provisionar: o acesso aprovado, feito no Google e no GitHub

O SOMA decide quem entra, em quê e até quando. Esta função leva a decisão ao
provedor: grupo do Google, pasta do Drive, time ou repositório do GitHub. O que
ela não pode fazer vira tarefa para uma pessoa, com o passo escrito.

**Situação:** o código e os testes estão prontos. A função **não foi publicada**
nem chamada contra Google ou GitHub de verdade. Até os passos abaixo, deixe
`provisao` em `manual` nos sistemas.

```bash
cd supabase/functions/provisionar
node --experimental-strip-types provisionar.test.ts
```

## O que cada sistema precisa ter

Em `itens_de_acesso`, `provisao` (`google` ou `github`) e `provisao_cfg`:

| Onde | `provisao_cfg` |
|---|---|
| Grupo do Google | `{"alvo":"grupo","grupo":"projetos@neurodynamics.dev"}` |
| Pasta do Drive | `{"alvo":"drive","arquivo":"<id que aparece no endereço da pasta>"}` |
| Time do GitHub | `{"alvo":"time","time":"firmware"}` |
| Repositório do GitHub | `{"alvo":"repositorio","repo":"nome"}` |

Os níveis `leitura`, `comentario`, `escrita` e `edicao` já têm papel. Outro nome
de nível precisa dizer o seu: `"papeis":{"triagem":"triage"}`. A tela de editar
sistema ainda não tem estes campos: por enquanto, `sistema_salvar` com
`provisao_cfg` ou SQL.

**Prefira grupo e time a pasta e repositório.** Uma pessoa num grupo é uma
mudança só; uma pessoa em vinte pastas são vinte, e a permissão que a pasta
herda de cima não sai por aqui.

## O que nunca é automático

- Admin e mantenedor no GitHub; dono e organizador no Google. Quem já tem um
  desses papéis não é rebaixado.
- Repositório ou time fora da organização em `GITHUB_ORG`.
- Pessoa que não informou a conta em Conta e segurança.
- Acesso que continua por outro caminho (um time, uma pasta acima): a função
  confere depois de tirar e avisa, em vez de dizer que tirou.

## Credenciais, com o menor poder possível

### GitHub: um GitHub App da organização

1. Na organização, **Settings › Developer settings › GitHub Apps › New GitHub
   App**. Nome `SOMA provisão`. Desligue o webhook. Em *Where can this GitHub App
   be installed*, escolha só esta conta.
2. Permissões: **Organization › Members: Read and write** (os times) e
   **Repository › Administration: Read and write** (os colaboradores). Nada além.
   *Administration* também muda configuração de repositório: por isso o passo 3.
3. **Install App**, em **Only select repositories**, só com os repositórios que o
   SOMA vai cuidar. Se vai usar só times, não peça *Administration*.
4. Gere uma chave privada. O arquivo `.pem` vai para o segredo e sai do seu
   computador.

A cada ordem a função pede um token que vale uma hora, para uma permissão e um
repositório só.

### Google: uma conta de serviço própria

1. No Google Cloud, crie um projeto só para isto e ligue **Cloud Identity API** e
   **Google Drive API**.
2. Crie a conta de serviço `soma-provisao`, **sem papel no projeto** e **sem
   delegação no domínio**: ela age como ela mesma, nunca no lugar de alguém.
3. Para grupos: no Admin do Google, em **Funções do administrador**, crie uma
   função só com o privilégio de grupos e atribua à conta de serviço.
4. Para pastas: compartilhe **cada pasta** com o e-mail da conta de serviço, com
   permissão de compartilhar. Pasta que ela não recebe, ela não muda.
5. Crie uma chave JSON. Se a organização proíbe chave de conta de serviço, a
   proibição está certa: abra a exceção só para esta conta.

## Publicar

1. Em **Edge Functions › Secrets**: `PROVISAO_SEGREDO` (32 caracteres ou mais,
   sorteados), `GITHUB_ORG`, `GITHUB_APP_ID`, `GITHUB_APP_INSTALACAO` (o número no
   endereço da instalação), `GITHUB_APP_CHAVE` (o `.pem` inteiro) e
   `GOOGLE_PROVISAO_CONTA` (o JSON inteiro). Sem um deles, só a parte dele vai
   para uma pessoa.
2. Publique `index.ts` com o nome `provisionar` e **Enforce JWT verification**
   desligado: a função confere quem chama ela mesma.
3. Ensaie. Só descreve; não fala com Google nem GitHub e não reserva nada:

```bash
curl -s -X POST https://<projeto>.supabase.co/functions/v1/provisionar \
  -H "x-provisao-segredo: $PROVISAO_SEGREDO" -H 'content-type: application/json' \
  -d '{"ensaio":true}'
```

4. Com um sistema de teste e a conta de quem está publicando, conceda, rode com
   `{"acesso_id":"<id>"}`, confira no provedor, retire e confira de novo.
5. Guarde o segredo no Vault com o nome `provisao_segredo` e agende:

```sql
select cron.schedule('soma-provisao', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://<projeto>.supabase.co/functions/v1/provisionar',
    headers := jsonb_build_object('content-type', 'application/json', 'x-provisao-segredo',
      (select decrypted_secret from vault.decrypted_secrets where name = 'provisao_segredo')),
    body := '{}'::jsonb, timeout_milliseconds := 120000) $$);
```

**A volta:** `select cron.unschedule('soma-provisao');` e `provisao` em `manual`.
As tarefas já aparecem para uma pessoa em qualquer caso.

## Quando falha

| `codigo` | O que é | O que fazer |
|---|---|---|
| `sem_credencial`, `credencial_recusada` | Falta o segredo, ou ele venceu | Refaça a credencial acima |
| `configuracao`, `nivel_sem_papel` | `provisao_cfg` incompleto | Complete o sistema |
| `sem_conta`, `conta_invalida` | A pessoa não informou a conta | Ela preenche em Conta e segurança |
| `papel_alto`, `por_outro_caminho` | Precisa de uma pessoa | Siga a tarefa |
| `http_429`, `http_5xx`, `sem_resposta` | O provedor está fora ou no limite | Nada: volta sozinho, até oito vezes |

O que cada provedor pede e responde está nas páginas citadas em
[`_3.0/SSO.md`](../../../_3.0/SSO.md), parte 11.
