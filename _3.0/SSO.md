# A entrada única

O desenho do login de todas as plataformas da equipe: o portal (SOMA), Projects,
LABBIO, Docs e as próximas. Escrito em 26/12/2026.

## 1. A decisão

1. **Uma conta e uma sessão.** O Supabase Auth continua dono das contas. A sessão
   deixa de morar no `localStorage` de cada endereço e passa a morar num cookie de
   `neurodynamics.dev`, que todos os subdomínios leem.
2. **Uma entrada.** `membro.neurodynamics.dev/auth/entrar/`. Quem não tem sessão é
   levado para lá e volta para a tela em que estava.
3. **SOMA como provedor OAuth só para fora**: agentes de IA e aplicativos de
   terceiros, com consentimento e revogação. Aplicativo nosso não usa OAuth.

O Google é um jeito de provar quem é, dentro da entrada. Não é a base das contas.

### Por que esta e não as outras

| | Cookie no domínio pai | OAuth/OIDC para os nossos aplicativos | Google Workspace na base (SAML) |
|---|---|---|---|
| Entrar uma vez só | Sim, sem ida e volta | Sim, com um redirecionamento por aplicativo | Sim, no Google |
| Sair de tudo | Na hora, em todas as abas | Cada aplicativo tem a sua sessão: é preciso avisar um por um | O Supabase não faz saída única por SAML [1] |
| Regras do banco (RLS) | Como hoje | O token traz `client_id`: cada política e função teria de aceitar os nossos aplicativos [2] | Como hoje |
| Contas de hoje | As mesmas | As mesmas | Conta SAML não se liga à que já existe [1] |
| Custo | Nenhum | Nenhum | Plano Pro e US$ 0,015 por pessoa ativa no mês [1] |
| Ponto fraco | Um XSS em qualquer subdomínio lê a sessão | Cada aplicativo guarda o seu token | Quem não tem conta Google da equipe fica de fora |

O ponto fraco do cookie é real, e a parte 6 trata dele. Os três caminhos têm a
mesma raiz: as páginas são estáticas, então algum JavaScript segura o token.

## 2. O que já é código e o que depende de configuração

**Nada mudou para ninguém.** A biblioteca nasce desligada (`modo: 'local'`): cada
endereço guarda a sua sessão como hoje. Ligar é trocar uma palavra, depois dos
passos da parte 9.

### Já é código (testado sem rede, contra um servidor de mentira)

| O quê | Onde | Teste |
|---|---|---|
| Biblioteca da sessão: cookie, migração, saída entre plataformas, nível, volta | `sso/nro-sso.js`, `sso/nro-sso.mjs` | `testes/sso.mjs` |
| supabase-js com versão fixa, servida por nós | `sso/supabase-js-2.120.0.js` | os dois acima |
| A entrada: senha, link, Google, chave de acesso, segunda etapa, convite, senha esquecida, conta sem ficha | `auth/entrar/` | `testes/entrar.mjs` |
| O consentimento dos agentes, na mesma linguagem | `oauth/consent/` | `testes/oauth-consentimento.mjs` |
| Projects pronto para a entrada única, desligado por padrão | `projects/src/lib/{supabase.ts,sessao.tsx}`, `src/sso/` | `e2e/entrada-unica.spec.ts` |
| Provisão no Google e no GitHub | `supabase/functions/provisionar/` | `provisionar.test.ts` |
| Convite, solicitação de vínculo, sessões, nível no banco | `db/3.0.0_6_contas.sql` | os do banco |

### Falta código (parte 8)

O portal, o tour, as notícias, o LABBIO e o quiz ainda criam o próprio cliente.
Docs vive em outro repositório, que não foi lido para este desenho.

### Depende de configuração em produção

| O quê | Sem isso | Quem faz | Passo |
|---|---|---|---|
| Migração 3.0.0 no banco | Convite e solicitação de vínculo não funcionam; o resto da entrada, sim | Quem administra o Supabase | 1 |
| `convite_base` | O link do convite abre o endereço errado | Admin do SOMA | 2 |
| Endereços de volta | Link de e-mail e Google podem cair na capa do portal | Quem administra o Supabase | 3 |
| Modelos de e-mail | O link só funciona no navegador que pediu, e o código não aparece | idem | 4 |
| Senha mínima 12 | A tela pede 12; o servidor aceita menos | idem | 5 |
| Google | O botão não aparece | Google Cloud e Supabase | 7 |
| Chaves de acesso | O botão não aparece | Quem administra o Supabase | 8 |
| Gancho antes da conta | Qualquer pessoa cria conta, inclusive pelo Google | idem | 6 |
| Travar o cofre para agentes | O token de um agente alcança as senhas que a pessoa vê | Banco (código) e quem administra o Supabase | 1 |
| Ligar o cookie | Cada plataforma pede a senha | Líder (código e publicação) | 9 |
| `exigir_aal2` | A segunda etapa é opcional nos atos críticos | Admin do SOMA | 10 |
| Domínio próprio da API | Cookie legível por JavaScript | Dono (plano e DNS) | 12 |

A tela pergunta ao servidor o que está ligado (`/auth/v1/settings`) e só mostra o
que funciona. Os passos podem ser feitos em dias diferentes.

## 3. Entrar

1. A plataforma não acha sessão e abre `/auth/entrar/?voltar=<esta tela>`.
2. A pessoa entra com senha, link por e-mail, Google ou chave de acesso.
3. Se tem segunda etapa, digita o código. **Até lá a sessão fica só na memória da
   página**: nenhuma plataforma a vê e recarregar começa de novo.
4. O convite, se houver, liga a conta à ficha. Conta sem ficha vê o que falta, quem
   resolve e o formulário da solicitação.
5. A sessão vai para o cookie e a pessoa volta para onde estava.

**Senha esquecida.** O link do e-mail pede um clique antes de valer, para que o
antivírus do correio não o gaste. Com segunda etapa ligada, o código vem antes da
senha nova. A resposta é a mesma com e sem conta. Trocar a senha encerra as outras
sessões, no servidor.

**Convite.** O endereço traz o segredo depois do `#`, que o navegador não manda ao
servidor. A tela mostra o e-mail mascarado e pede que a pessoa o escreva inteiro.

**Conta sem ficha.** `conta_situacao()` diz a situação; `conta_pedir_vinculo()`
manda a solicitação ao Depto. de Pessoal. Enquanto a 3.0.0 não estiver no banco, a tela
usa o que existe hoje e não prende ninguém.

**Perdeu o celular.** Uma pessoa da administração confirma quem é e retira o fator.
Os códigos de recuperação do Supabase são experimentais e nascem desligados; não
foi possível confirmar se o painel hospedado deixa ligar. A tela já sabe usá-los.

## 4. Sair, e quanto dura

- **Sair** encerra este navegador, em todas as plataformas. **Sair de todos os
  aparelhos** é outra ação, em Conta e segurança. Hoje o Sair do portal e o do
  Projects usam o alcance `global`, padrão da biblioteca [3]: derrubam todos os
  aparelhos **e os agentes de IA conectados**. A troca da parte 8 corrige isso.
- Saiu numa aba, as outras plataformas saem junto: pelo aviso de mudança de cookie
  nos navegadores de 2025 em diante; nos outros, em até 4 segundos com a aba à vista.
- O token de acesso vale 1 hora e o de renovação serve uma vez, com 10 segundos de
  tolerância [4]. O cookie dura 30 dias sem uso, o teto do NIST para voltar a pedir
  a senha no nível básico [5]. "Manter conectado" desmarcado: some ao fechar o
  navegador.
- **Uma sessão encerrada à distância pode valer até 1 hora na tela**: o token de
  acesso não é revogado, só não se renova [4]. As funções da 3.0.0 barram conta
  bloqueada e conector cortado a cada chamada, então o bloqueio de conta é imediato.
- Encerrar por inatividade ou por tempo total no servidor exige o plano Pro [4].

## 5. O nível, para o que é crítico

O ato crítico pede a segunda etapa **feita há 15 minutos ou menos**. Quem decide é
o banco (`acesso_barrado`, `sessao_nivel_ok`); a tela só evita o erro. Com
`exigir_aal2` ligado, o que a 3.0.0 confere é:

| Ato | Segunda etapa | Só gente, nunca agente |
|---|---|---|
| Conceder, renovar, importar e exportar acessos; editar sistema, serviço, fluxo e perfil | Sim | Sim |
| Aprovar solicitação de sistema restrito ou crítico | Sim | Sim |
| Aprovar as outras solicitações | Não | Sim |
| Convidar, ligar e bloquear conta, registrar agente | Sim | Sim |
| Retirar acesso, encerrar sessões | Não, para ser rápido numa emergência | Sim |
| **Ver ou copiar senha e código do cofre** | **Não** | **Não** |

```js
if (!(await sso.exigirNivel('aal2')).ok) return;   // leva à entrada, que pede o código e volta
```

- Vale como segunda etapa: código do aplicativo, telefone e chave de segurança
  registrada como fator. **A chave de acesso (passkey) substitui a senha, mas não
  conta como segunda etapa**: o servidor a registra em `aal1`. O código de
  recuperação também não conta: serve para cadastrar outro aparelho.
- Agente de IA não passa onde há `ato_humano()`, que recusa todo token com `client_id`.
- O interruptor `exigir_aal2` nasce desligado. Ligue depois que todos os que
  aprovam tiverem a segunda etapa, senão ninguém aprova.

**Cofre.** As funções da 27.0 são anteriores a estas regras: o token entregue a um
agente vale na API do banco e, com ele, `cofre_revelar` e `cofre_codigo` entregam as
senhas que a pessoa vê. A correção está pronta em `db/3.0.0_10_cofre.sql`: ver, copiar,
gravar, trocar e excluir segredo respondem `so_no_portal` a agente e `precisa_aal2`
quando `exigir_aal2` está ligado, e a gestão do cofre só muda pelo portal. **Enquanto a
migração não for aplicada, o caminho continua aberto.** Teste: `db/testes/3.0.0_t9_cofre.sql`.
Antes de ligar `exigir_aal2`, `mod-cofre.js` e `mod-acessos-cofre.js` precisam tratar
`precisa_aal2` com o botão Verificar, como `mod-acessos.js` já faz.

## 6. Ameaças

| Ameaça | O que segura hoje | O que sobra |
|---|---|---|
| **XSS lê a sessão no cookie** | supabase-js fixa e servida por nós; entrada e consentimento com política que só aceita código do próprio endereço. Com `exigir_aal2` ligado, os atos da parte 5 pedem código recente | **O risco principal.** Vale para qualquer subdomínio, e a OWASP desaconselha `Domain` largo e pede `HttpOnly` [6]. O portal tem `onclick` no HTML e em 65 arquivos: a política dele ainda não consegue barrar código em linha. Resolve-se no passo 12 |
| **Subdomínio tomado** (CNAME sem dono) | Lista de destinos com endereço exato | Revisar o DNS antes do passo 9. Subdomínio abandonado lê a sessão de todos |
| **O cookie vai a todo servidor do domínio**, inclusive o GitHub Pages | Só HTTPS (`Secure`, e `.dev` é HTTPS por regra do navegador) | O provedor da página vê o cabeçalho. Subdomínio de terceiro não entra no domínio |
| **CSRF** | O banco só aceita o token no cabeçalho `Authorization`, que outro site não põe. O cookie não autoriza nada sozinho, e é `SameSite=Lax` | Nada conhecido |
| **Sessão plantada** (a vítima entra na conta do atacante) | A volta do Google e do e-mail usa PKCE; link que ninguém pediu neste navegador mostra de quem é a conta e espera um clique; cookie duplicado é descartado | O Projects de hoje aceita sessão no endereço (`detectSessionInUrl`). Com a entrada única ligada, deixa de aceitar |
| **Redirecionamento para fora** | `voltar` só aceita endereços da lista, comparados por origem exata; o resto vai para o portal | Nada conhecido. Aplicativo novo entra na lista no dia em que o endereço existir |
| **Página dentro de outra** (isca para clique) | Entrada e consentimento não abrem em quadro | O GitHub Pages não envia o cabeçalho `frame-ancestors` |
| **Descobrir quem tem conta** | A mesma resposta com e sem conta | O cadastro com e-mail já usado diz que há conta. Com o gancho (passo 6), só chega aí quem tem ficha ou convite |
| **Agente com permissão demais** | Consentimento que diz o que ele lê e faz; `ato_humano()` nas funções da 3.0.0; limite de escrita por hora | O escopo do OAuth não limita tabela nem função [2]: o token alcança na API tudo o que a pessoa alcança e que não tenha `ato_humano()`. **Até a `3.0.0_10_cofre.sql`, isso inclui as senhas do cofre** (parte 5) |

A IETF recomenda, para aplicativo no navegador, que o token fique no servidor [7].
Este desenho não chega lá na primeira etapa, e o passo 12 é a ida.

## 7. Agentes e aplicativos de terceiros

O Supabase Auth é o servidor OAuth 2.1, com PKCE obrigatório [2]. Quem conecta um
agente passa pela entrada, vê o que ele lê e faz, para que endereço volta e quem
responde por ele, e só então permite. Quem tem segunda etapa digita o código
antes. Revogar fica na mesma página, sem código de solicitação, e em Conta e segurança.

O consentimento **não tem mais login próprio**: usa a entrada única.

## 8. O que trocar no código

A troca do portal foi percorrida no portal de verdade, com estes trechos aplicados
na hora de servir, nos modos `local` e `cookie`: entrar, voltar à rota, check-in por
`?t=`, sair, link antigo de senha e acesso encerrado. Pode ir ao ar **antes** do
cookie: em `local`, a sessão continua onde está.

**`index.html`**: no lugar do script do jsDelivr:

```html
<script src="sso/supabase-js-2.120.0.js"></script>
<script src="sso/nro-sso.js"></script>
```

**`nucleo/config.js`**: no lugar de `const sb = …createClient(…)`:

```js
const sso = window.supabase && window.NROSSO ? NROSSO.iniciar({ url:CONFIG.SUPABASE_URL, chave:CONFIG.SUPABASE_ANON_KEY, lerEndereco:false }) : null;
const sb = sso && sso.sb;
```

**`nucleo/conta.js`, em `boot()`**: de `/* Link de redefinição…` até o fim da função:

```js
  /* link de e-mail antigo (#access_token=…): quem cuida é a entrada única */
  if (/(^#|&)(access_token|error)=/.test(location.hash)){ location.replace('auth/entrar/' + location.hash); return; }
  if (await sso.exigirSessao()){
    if (checkinPendente){ await registrarCheckin(checkinPendente); checkinPendente = null; return; }
    await abrirPortal();
  }
}
```

A volta traz `?t=` e a rota (`#/…`) inteiros. **Em `sair()`**, depois do
`push_cancelar`, `await sso.sair();` no lugar da última linha. **Em
`acessoEncerrado()`**, o corpo vira:

```js
  await sso.sair({ ir:false });
  sso.irParaEntrada(null, { motivo:'encerrado' });
```

Com isso saem `#v-login` do `index.html` (menos o aviso de falha ao carregar, que
`boot()` ainda usa) e `lgModo`, `criarConta`, `pedirReset`, `salvarNovaSenha` e
`entrar` de `conta.js`. Os testes do portal que preenchem `#l-email` mudam junto, e
o cliente falso deles precisa de `auth.signOut` e `auth.onAuthStateChange`.

**`tour.html`, `noticia.html`, `labbio/labbio.js`, `quiz/quiz.js`**: os mesmos dois
scripts e `const sb = NROSSO.cliente();` (no quiz, só fora do ambiente de teste
`NQ_LOCAL`). Cada `signOut()` vira `signOut({ scope:'local' })`. O formulário de cada
um continua até ser trocado por `sso.exigirSessao()`.

**Ficam como estão**: `quiosque.js` (a conta é do aparelho), `sala.js`,
`aproveitamento/` e `auth/index.html` (não guardam sessão), `rsvp.html` (vale o
convite do endereço).

**Plataforma nova**: copiar `sso/`, chamar `NROSSO.iniciar()` e pôr o endereço em
`PADRAO.destinos`.

## 9. O que fazer à mão, em ordem

Cada passo tem volta e pode esperar o próximo. Nenhum foi feito.

**1. Banco.** Aplicar `db/3.0.0_1` a `_8` como está em `DOMINIO.md` e a
`db/3.0.0_10_cofre.sql`, que só depende da 27.0 e da `_1`: pode entrar logo depois
dela. Até lá, não conecte agente novo e, em Authentication › OAuth Apps, revogue os
que ninguém usa.
*Conferir:* `select public.conta_situacao();` responde, e **Confirm email** está
ligado em Authentication › Sign In / Providers › Email. Com ele desligado, quem se
cadastra com o e-mail de outra pessoa entra como ela.

**2. Endereço do convite.** O padrão do banco aponta para `auth.neurodynamics.dev`,
que é o validador de documentos. Um admin, no SQL Editor:

```sql
update public.seguranca_config set convite_base = 'https://membro.neurodynamics.dev/auth/entrar/';
```

*Conferir:* criar um convite e abrir o link numa janela anônima.

**3. Endereços de volta.** Authentication › URL Configuration. **Site URL**:
`https://membro.neurodynamics.dev` (o consentimento depende dela). **Redirect URLs**:
incluir `https://membro.neurodynamics.dev/auth/entrar/**`, sem retirar as atuais [8].
*Conferir:* pedir um link por e-mail na entrada e cair de volta nela.

**4. Modelos de e-mail.** Em `supabase/templates/gerar.mjs`, trocar
`{{ .ConfirmationURL }}` por
`{{ .SiteURL }}/auth/entrar/?token_hash={{ .TokenHash }}&type=TIPO&de={{ .RedirectTo }}`,
com `TIPO` igual a `signup`, `email` (link de acesso), `recovery` ou `email_change`,
e mostrar `{{ .Token }}` como código. Gerar e colar em Authentication › Emails. Assim
o link abre em qualquer aparelho [9].
*Conferir:* pedir a senha nova no computador e abrir no celular; digitar o código no
computador; ver se depois de entrar a pessoa volta para onde estava (o endereço em
`de=` não foi testado com o servidor de verdade).

**5. Senha.** Authentication › Sign In / Providers › Email: mínimo de **12**. Quem já
tem senha menor continua entrando. No plano Pro, ligar também a recusa de senha
vazada [10]. *Conferir:* criar conta com 11 caracteres é recusado.

**6. Gancho antes da conta.** Só cria conta quem tem ficha, convite aberto ou é
gestor do LABBIO. Vale também para o Google [11]. Testado num PostgreSQL 16 local.

```sql
create or replace function public.gancho_antes_da_conta(event jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_email text := lower(btrim(coalesce(event #>> '{user,email}', '')));
begin
  if v_email <> '' and (
       exists (select 1 from membros where v_email in (lower(btrim(email_nro)), lower(btrim(email_pessoal))))
    or exists (select 1 from convites_conta where lower(email) = v_email and usado_em is null and cancelado_em is null and vence_em > now())
    or exists (select 1 from labbio_gestores where lower(btrim(email)) = v_email and situacao <> 'revogado')) then
    return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'sem_ficha'));
end $$;
revoke all on function public.gancho_antes_da_conta(jsonb) from public, anon, authenticated;
grant execute on function public.gancho_antes_da_conta(jsonb) to supabase_auth_admin;
```

Depois, Authentication › Hooks › Before User Created, com esta função.
*Conferir:* um e-mail de fora recebe "Só cria conta quem tem ficha ou convite da
equipe". *A volta:* desligar o gancho no painel.

**7. Google.** Só depois do passo 6. No Google Cloud, tela de consentimento
**Interna** e um cliente OAuth do tipo Web, com a volta
`https://rxzmkyjttzzpwtodqkve.supabase.co/auth/v1/callback`. No Supabase,
Authentication › Sign In / Providers › Google [12]. **Interna** restringe a quem é do
Workspace: quem usa e-mail pessoal continua com senha.
*Conferir:* quem já tem conta com o mesmo e-mail entra na mesma conta, sem duplicar
em Authentication › Users.

**8. Segunda etapa e chave de acesso.** Em Authentication, confirmar que o
aplicativo autenticador (TOTP) está ligado; é grátis [13]. Chaves de acesso (beta):
ligar com o identificador **`neurodynamics.dev`** e a origem
`https://membro.neurodynamics.dev` [14]. **Mudar o identificador depois inutiliza
todas as chaves.** *Conferir:* ligar a segunda etapa numa conta de teste, sair e
entrar.

**9. Ligar a sessão única.** Antes: parte 8 no ar há alguns dias; nenhum script de
terceiro nas páginas da lista; DNS sem subdomínio abandonado. No mesmo dia:

- portal: `modo: 'cookie'` em `sso/nro-sso.js`;
- Projects: copiar de novo os dois arquivos de `sso/` para `src/sso/` e pôr
  `VITE_ENTRADA_UNICA: '1'` no passo Build de `.github/workflows/publicar.yml`.

Ninguém é deslogado: a sessão que estiver no navegador vai para o cookie na primeira
visita. *Conferir:* entrar no portal e abrir o Projects sem senha; sair de um e ver o
outro sair; o LABBIO e o tour abrirem com a mesma sessão; um agente conectado
continuar depois do Sair.
*A volta:* `modo: 'local'` e `VITE_ENTRADA_UNICA: '0'` (não vazio). A sessão do
cookie volta para o `localStorage` do primeiro aplicativo aberto; nos outros, a
pessoa entra de novo.

**10. Exigir a segunda etapa.** Quando todos os que aprovam a tiverem, um admin
chama `seguranca_salvar({"exigir_aal2": true})`, com a segunda etapa feita na hora.
*Conferir:* aprovar uma solicitação só com a senha leva à entrada. *A volta:* o mesmo com
`false`, ou SQL se ninguém conseguir entrar.

**11. Provisão e grupos.** O GitHub App, a conta de serviço do Google, os segredos, o
ensaio, o agendamento e a conexão de grupos (que começa em **Conferir**) estão em
`supabase/functions/provisionar/LEIAME.md`.

**12. Tirar o token do alcance do JavaScript.** Domínio próprio do Supabase
(`api.neurodynamics.dev`, plano pago e adicional [15]) e uma função que guarda o
token de renovação num cookie `HttpOnly`. Muda só o armazém da biblioteca; as
plataformas não mudam. É desenho: não há código desta etapa.

## 10. O que não foi confirmado

- Qual é o plano do Supabase e o que está ligado no painel hoje. Nada em produção foi
  lido.
- Tela e biblioteca só rodaram no Chromium. Safari e Firefox faltam, sobretudo o
  cookie entre subdomínios no iPhone e o preenchimento de senha.
- A entrada com leitor de tela de verdade: só papéis, rótulos e foco foram conferidos.
- Se o painel hospedado permite ligar códigos de recuperação.
- Vencimento de membro em grupo do Google, que parece exigir edição paga. Não é
  usado: quem vence o acesso é o SOMA.

## 11. Fontes

1. SAML no Supabase: https://supabase.com/docs/guides/auth/enterprise-sso/auth-sso-saml
2. Servidor OAuth e o que o token traz: https://supabase.com/docs/guides/auth/oauth-server e https://supabase.com/docs/guides/auth/oauth-server/token-security
3. Sair e os alcances: https://supabase.com/docs/guides/auth/signout. O efeito nos agentes vem da leitura do código do servidor: https://github.com/supabase/auth, `internal/models/sessions.go`
4. Sessões: https://supabase.com/docs/guides/auth/sessions
5. NIST SP 800-63B-4: https://pages.nist.gov/800-63-4/sp800-63b.html
6. OWASP: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html e https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html
7. IETF, OAuth em aplicativo de navegador (rascunho 27): https://www.ietf.org/archive/id/draft-ietf-oauth-browser-based-apps-27.txt
8. Endereços de volta: https://supabase.com/docs/guides/auth/redirect-urls
9. Links com `token_hash`: https://supabase.com/docs/guides/auth/passwords. Cookies entre páginas e PKCE: https://supabase.com/docs/guides/auth/server-side/advanced-guide
10. Senhas: https://supabase.com/docs/guides/auth/password-security
11. Gancho antes da conta: https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook
12. Google: https://supabase.com/docs/guides/auth/social-login/auth-google. Ligar contas do mesmo e-mail: https://supabase.com/docs/guides/auth/auth-identity-linking
13. Segunda etapa: https://supabase.com/docs/guides/auth/auth-mfa e https://supabase.com/docs/guides/auth/auth-mfa/totp
14. Chaves de acesso: https://supabase.com/docs/guides/auth/passkeys
15. Domínio próprio: https://supabase.com/docs/guides/platform/custom-domains
16. GitHub, times e colaboradores: https://docs.github.com/en/rest/teams/members, https://docs.github.com/en/rest/collaborators/collaborators e https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps
17. Cloud Identity com conta de serviço: https://docs.cloud.google.com/identity/docs/how-to/setup
18. GitHub, repositórios de um time: https://docs.github.com/en/rest/teams/teams. A permissão que cada chamada exige: https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps
19. Grupo do Google, ler, incluir e retirar: https://docs.cloud.google.com/identity/docs/reference/rest/v1/groups.memberships
20. Permissões do Drive: https://developers.google.com/workspace/drive/api/reference/rest/v3/permissions
