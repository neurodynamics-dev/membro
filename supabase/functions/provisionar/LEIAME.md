# provisionar: o acesso aprovado, feito no Google e no GitHub

O SOMA decide quem entra, em quê e até quando. Esta função leva a decisão ao
provedor: grupo do Google, pasta do Drive, time ou repositório do GitHub. O que
ela não pode fazer vira tarefa para uma pessoa, com o passo escrito.

Faz duas coisas, nesta ordem, a cada chamada:

1. **Acessos por pessoa**: uma concessão ou revogação de cada vez.
2. **Grupos conectados**: o grupo do SOMA e o Grupo do Google ou time do GitHub
   ligado a ele, inteiros. O contrato está em
   [`_3.0/DIRETORIO.md`](../../../_3.0/DIRETORIO.md).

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
sistema não tem estes campos: use `sistema_salvar` com `provisao_cfg` ou SQL.

**Prefira grupo e time a pasta e repositório.** Uma pessoa num grupo é uma
mudança só; uma pessoa em vinte pastas são vinte, e a permissão que a pasta
herda de cima não sai por aqui.

## O que nunca é automático

- Admin e mantenedor no GitHub; proprietário, administrador do grupo e organizador
  no Google. Quem já tem um desses papéis não é rebaixado nem retirado.
- Repositório ou time fora da organização em `GITHUB_ORG`.
- Pessoa que não informou a conta em Conta e segurança.
- Acesso que continua por outro caminho (um time, uma pasta acima): a função
  confere depois de tirar e avisa, em vez de dizer que tirou.

## Grupos conectados

Conecte em **Conferir**. Nesse modo a função pede ao provedor uma credencial que
só lê, compara e relata. Passe para **Aplicar** depois de olhar a diferença.

| Situação | O que é | Em Aplicar |
|---|---|---|
| `dentro`, `convite` | Está no grupo, ou o convite do GitHub está aberto | Nada muda |
| `falta` | Deve estar e não está | Entra |
| `sobra` | O SOMA incluiu e não deve mais estar | Sai |
| `estranha` | O SOMA não incluiu | Fica, até alguém mandar retirar |
| `alta` | Proprietário, administrador ou mantenedor | Fica sempre |
| `erro` | O provedor recusou | O `codigo` diz por quê |

- **Leitura primeiro.** Pessoas e recursos são lidos inteiros antes da primeira
  mudança. Se uma página falha, nada muda e a conexão volta depois.
- **Trava.** Mais de 3 contas e mais de 20% de uma vez: ninguém sai e nenhuma pasta
  deixa de ser compartilhada até alguém confirmar. Quem falta entra.
- **Pastas e repositórios do grupo** são compartilhados com o e-mail do grupo ou com
  o time. O que já estava compartilhado antes do SOMA não sai por aqui
  (`fora_do_soma`).
- **Time com times filhos:** o GitHub lista os membros dos filhos junto. Conecte times
  sem filhos: a marca que separa os dois não vem em toda organização.

Só uma conexão: `{"ligacao_id":"<id>"}`. Só a descrição: `{"ensaio":true}`.

## Credenciais, com o menor poder possível

### GitHub: um GitHub App da organização

1. Na organização, **Settings › Developer settings › GitHub Apps › New GitHub
   App**. Nome `SOMA provisão`. Desligue o webhook. Em *Where can this GitHub App
   be installed*, escolha só esta conta.
2. Permissões, só as do que vai usar:

   | Uso | Permissão do App |
   |---|---|
   | Conferir times | **Organization › Members: Read** |
   | Incluir e retirar de times | **Organization › Members: Read and write** |
   | Repositório por pessoa ou por time | as de cima e **Repository › Administration: Read and write** |

   *Administration* também muda configuração de repositório: por isso o passo 3.
3. **Install App**, em **Only select repositories**, só com os repositórios que o
   SOMA vai cuidar. Se vai usar só times, não peça *Administration*.
4. Gere uma chave privada. O arquivo `.pem` vai para o segredo e sai do seu
   computador.

A cada ordem a função pede um token que vale uma hora, só com as permissões daquela
ordem e, em repositório, para um repositório só.

### Google: uma conta de serviço própria

1. No Google Cloud, crie um projeto só para isto e ligue **Cloud Identity API** e
   **Google Drive API**.
2. Crie a conta de serviço `soma-provisao`, **sem papel no projeto** e **sem
   delegação no domínio**: ela age como ela mesma, nunca no lugar de alguém.
3. Para grupos, do menor para o maior poder:
   - **Proprietária só dos grupos conectados.** Em cada Grupo do Google, inclua o
     e-mail da conta de serviço como proprietária. É o recomendado: ela não alcança
     os outros grupos e não precisa de função de administrador.
   - **Função de administrador de grupos** no Admin do Google. Vale para **todos** os
     grupos do domínio. A condição por grupo de segurança só está documentada para as
     funções Leitor e Editor de grupos.
4. Para pastas: compartilhe **cada pasta** com o e-mail da conta de serviço, como
   Editor com permissão de compartilhar. Em drive compartilhado, use Administrador de
   conteúdo se a política do drive limitar quem compartilha. Pasta que ela não recebe,
   ela não muda.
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
5. Conecte um grupo de teste em **Conferir**, rode com `{"ligacao_id":"<id>"}` e
   compare o relato com o provedor. Passe para **Aplicar**, inclua e retire uma pessoa
   e rode duas vezes: a segunda não muda nada.
6. Guarde o segredo no Vault com o nome `provisao_segredo` e agende:

```sql
select cron.schedule('soma-provisao', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://<projeto>.supabase.co/functions/v1/provisionar',
    headers := jsonb_build_object('content-type', 'application/json', 'x-provisao-segredo',
      (select decrypted_secret from vault.decrypted_secrets where name = 'provisao_segredo')),
    body := '{}'::jsonb, timeout_milliseconds := 120000) $$);
```

**A volta:** `select cron.unschedule('soma-provisao');`, as conexões em **Conferir** e
`provisao` em `manual`.
As tarefas já aparecem para uma pessoa em qualquer caso.

## Quando falha

| `codigo` | O que é | O que fazer |
|---|---|---|
| `sem_credencial`, `credencial_recusada` | Falta o segredo, ou ele venceu | Refaça a credencial acima |
| `configuracao`, `nivel_sem_papel` | `provisao_cfg` incompleto | Complete o sistema |
| `sem_conta`, `conta_invalida` | A pessoa não informou a conta | Ela preenche em Conta e segurança |
| `papel_alto`, `por_outro_caminho` | Precisa de uma pessoa | Siga a tarefa |
| `http_429`, `http_5xx`, `sem_resposta` | O provedor está fora ou no limite | Nada: volta sozinho, até oito vezes |
| `sem_permissao`, `nao_encontrado` numa conexão | A credencial não alcança o grupo, o time, a pasta ou o repositório | Refaça o passo 3 ou 4 |
| `limite`, `indisponivel` numa conexão | O provedor está fora ou no limite | Nada: volta sozinho |
| `retirada_em_massa` | A trava parou a retirada | Confira a lista e confirme a retirada no SOMA |
| `continua` | O tempo da chamada acabou | Nada: segue na próxima passagem |
| `outro_endereco` | A conta já está no grupo com outro e-mail | Corrija a conta em Conta e segurança |
| `por_outro_time`, `por_outro_caminho` | O acesso vem de um time filho ou de uma pasta acima | Mude lá |
| `fora_do_soma` | A pasta ou o repositório já era do grupo antes | Retire à mão, se for o caso |
| `lista_grande` | Mais de cem páginas | Divida o grupo |

O que cada provedor pede e responde está nas páginas citadas em
[`_3.0/SSO.md`](../../../_3.0/SSO.md), parte 11.
