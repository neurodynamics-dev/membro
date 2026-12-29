# Banco — migrações do SOMA

Uma linha só de migrações, para um banco só. O SOMA · Gestão e o Portal do
Membro sempre usaram o mesmo projeto Supabase (`rxzmkyjttzzpwtodqkve`); o que
mudou na versão 14.0 é que agora isso está escrito em algum lugar.

## Como aplicar

No SQL Editor do Supabase, na ordem das versões, cada arquivo uma vez: a
`v14` à `v32`, e depois as de número novo, da `2.17.0` em diante. Depois da
14.0, o banco responde sozinho o que já rodou:

```sql
select id, aplicada_em from public.migracoes order by aplicada_em;
```

Migração nova termina inserindo a própria linha em `migracoes` — siga o rodapé
da `v14_unificacao.sql` como modelo.

**O número.** Desde a 2.17.0 o SOMA se numera em major.minor.patch (README,
"Versões"), e a migração leva no nome a versão que a traz:
`2.17.0_notas_fotos_e_cartoes.sql`, com a linha
`2.17.0_notas_fotos_e_cartoes` em `migracoes`. As de antes continuam com o
nome antigo (`v14` a `v32`): são o registro do que já rodou, e a linha delas
no banco já existe. Na regra nova, a `v32` é a 2.16.0.

## A colisão de numeração (e por que os nomes são estes)

Até a 13.0, as migrações eram escritas em **dois repositórios ao mesmo tempo**,
sem que um soubesse do outro. O resultado foi que as versões 10 a 13 existem em
duplicata, com conteúdos completamente diferentes e o mesmo número:

| Número | No `nro-pessoal` era | No `membro` era |
|---|---|---|
| 10.0 | apontamento semanal | portal: avisos, solicitações, ouvidoria |
| 11.0 | FAQ do processo seletivo | portal: biblioteca de documentos |
| 12.0 | dinâmica em grupo | portal: agenda e Google Calendar |
| 13.0 | site institucional em três idiomas | agenda unificada |

Os oito arquivos foram aplicados no mesmo banco — funcionaram porque tocavam
tabelas diferentes, não porque o esquema estivesse coerente. Olhando um arquivo
chamado `soma_v12.sql`, não dava para saber qual dos dois era.

Em `aplicadas/`, cada um carrega no nome o assunto que trata, então a ambiguidade
acaba. **O conteúdo não foi alterado** — são o registro do que já rodou, e ficam
congelados.

## O que tem aqui

```
db/
├── LEIAME.md                          este arquivo
├── v14_unificacao.sql … v32_fila_e_notificacoes.sql  as migrações, em ordem
├── 2.17.0_notas_fotos_e_cartoes.sql   a primeira com o número novo (major.minor.patch)
├── testes/                            os testes, em PostgreSQL de verdade
└── aplicadas/                         história, congelada
    ├── soma_v06_selecao.sql                 processo seletivo
    ├── soma_v07_selecao_slots.sql           agendamento das etapas
    ├── soma_v08_okrs.sql                    OKRs
    ├── soma_v09_site.sql                    site institucional
    ├── soma_v10_apontamento.sql             apontamento semanal
    ├── soma_v10_portal.sql                  portal: avisos e solicitações
    ├── soma_v11_ps_faq.sql                  seleção: FAQ
    ├── soma_v11_portal_documentos.sql       portal: documentos
    ├── soma_v12_ps_dinamica.sql             seleção: dinâmica em grupo
    ├── soma_v12_portal_agenda.sql           portal: agenda e Google
    ├── soma_v13_site_idiomas.sql            site em três idiomas
    └── soma_v13_agenda_unificada.sql        agenda unificada
```

## 15.0 e 16.0 — a fase das atividades

| Arquivo | O que faz |
|---|---|
| `v15_atividades.sql` | o quadro de trabalho por grupo, os grupos como tabela, as notificações, a edição de marcos e ausências — e a trava do **quadro reservado** |
| `v16_pessoal.sql` | solicitação, apontamento e ocorrência viram cartão no quadro do Pessoal; a decisão concede acesso na mesma transação; notificação por e-mail |
| `v17_grupos_acesso.sql` | nível por pessoa em cada quadro (nenhum/leitura/edicao), acessos concedidos, e a tela de Grupos: renomear, fundir e conceder |
| `v18_teste_email.sql` | o aviso de teste de e-mail sob demanda, e a exceção que o faz sair mesmo para quem escolheu resumo ou "só no portal" |
| `v19_grupos_hierarquia.sql` | grupos dentro de grupos: pai único, pertença que sobe pela árvore (`esta_no_grupo`), grupo sem quadro, responsáveis por grupo, pôr e tirar várias pessoas de uma vez |
| `v20_projetos_arquivos.sql` | projetos (grupo dentro de `NRO_PROJECTS`, supervisor, logo) e o controle de arquivos: séries `NRO-XXX-YYY`, PNs, revisões que só valem depois de aprovadas pelo grupo revisor, templates, relações pai/filho, padrão de projeto e o bucket privado `arquivos` |
| `v21_rol_nro_pub_001.sql` | o rol inicial: as 46 linhas da planilha NRO-PUB-001 viram séries, com os sete emissores (um por aba; CLI e REL ainda sem linhas) e um padrão de projeto proposto |
| `v22_estrutura_das_series.sql` | a estrutura de cada série pela coluna nova da NRO-PUB-001 — documento único, template → documentos ou template → registros —, 18 séries ajustadas, e a mudança de estrutura no registro de alterações |
| `v23_studio.sql` | o Studio: publicações `POST-N` (ideia → produção → aprovação → pronta → publicada), aprovação pelo grupo aprovador com versão, histórico, o lembrete da véspera por e-mail (pg_cron), os recursos de imagem, a imprensa do site (`site_imprensa_publico`) e o bucket privado `studio` |
| `v24_treinamentos.sql` | os treinamentos: `NRO-TRE-XXX` com revisão (Rev. A, B…), módulos em Markdown com verificação de conhecimento (uma correta, várias, V ou F) corrigida no banco — o gabarito não desce —, atribuição a grupos (obrigatório ou opcional), progresso que aproveita o que não mudou entre revisões, conclusão com certificado `CERT-XXXX-XXXX`, validade, o aviso a quem deve, o README de conteúdo e o prefixo `TRE` reservado em Arquivos |
| `v25_documentos_eventos.sql` | os documentos que o SOMA emite: `doc_emitidos` (código verificador `XXXX-XXXX-XXXX`, código de controle, a fotografia do que foi impresso, a revogação), a validação pública `doc_validar()` — a única porta aberta à chave anônima —, a declaração de vínculo sob demanda (`NRO-DIR-004`, o PN é o registro), os eventos registrados `EXT-N` com aprovação por grupos e versão, a declaração de participação (`NRO-DIR-006`, o PN é o evento), a fila de e-mails `doc_envios` e as séries cujos PNs não moram no rol (`doc_series.pn_origem`) |
| `v26_formularios.sql` | escrever o registro no portal: o formulário da série (`doc_series.formulario`), o rascunho por PN, o envio que gera a revisão pendente com os dados, a conferência da definição no banco, e os dois formulários que já vêm — a ata de reunião (`NRO-PUB-003`) e o relatório de execução de teste (`NRO-PRO-003`) |
| `v28_agenda.sql` | a agenda no modelo do Google: evento com fim em outro dia, cor própria, notificações (`lembretes`) e predefinido; convite com token para responder pelo e-mail; convidados de fora (`evento_externos`); os **eventos predefinidos** (`agenda_predefinidos`, semeados dos tipos antigos); as preferências de cada um; a fila de e-mails (`agenda_envios`) com os lembretes; e as funções `agenda_evento`, `agenda_evento_salvar` (criar, editar e reagendar este ou os seguintes), `agenda_evento_excluir`, `agenda_responder` e `agenda_rsvp_token` (a única aberta à chave anônima). Checklist, dossiê e presença por evento ficam comentados como legado |
| `v29_presenca_e_inicio.sql` | as folhas de check-in (`checkin_folhas`: o QR fixo em A4, gerado e revogado pela gestão, `registrar_checkin_folha`), a origem de cada presença, o placar do LABBIO (`labbio_placar`: dias no mês e sequências em dias úteis, sem contar fim de semana e feriado) e os links úteis do início (`portal_links`) |
| `v30_emails.sql` | os e-mails da equipe: o link de cada rede nas contas do Studio (`studio_config.links`), os roteiros das pílulas de conhecimento (`email_roteiros`, dezesseis prontos, cada um com a área que assina e os grupos a quem vai) e os e-mails programados do Full mailer (`email_programados`: `email_programar`, `email_destinatarios`, `email_programado_cancelar`; a fila da Edge Function em `email_programados_lote` e `email_programados_baixa`) |
| `v31_ps_entrevistas.sql` | as entrevistas do processo seletivo online: quem abriu cada janela (`ps_slots.criado_por`), o link da chamada no lugar do local (`link_reuniao`, obrigatório em entrevista nova), o reagendamento pelo comitê (`ps_reagendar`, `ps_slot_editar`, `ps_slot_excluir`) e a fila de e-mails (`ps_envios`): a reserva, o reagendamento, o link e o cancelamento ao candidato, e o resumo da véspera ao responsável; o site ganha o link em `ps_acompanhar` e o "online" em `ps_horarios` |
| `v32_fila_e_notificacoes.sql` | a fila de envio que anda sozinha: o banco chama a Edge Function `notificar-email` a cada minuto (`soma-fila`, pelo `pg_cron` e o `pg_net`) e logo depois de cada aviso novo (o gatilho `fila_acordar`), com uma senha que a migração gera e guarda no Vault (`soma_fila_token`); uma passada de cada vez (`fila_passada_inicio`, `fila_passada_fim`) e o registro delas (`fila_passadas`, `fila_situacao`); o empurrão do portal aberto (`fila_empurrar`). O sino que não empilha: `notificacoes_limpar`, o expurgo (`notificacoes_expurgar`) e o aviso de teste que substitui o anterior. As notificações no aparelho (Web Push): `push_inscricoes`, `push_inscrever`, `push_cancelar`, `push_meus`, as chaves VAPID no Vault e a fila da Edge Function em `push_lote` e `push_baixa`. Depois dela, publique de novo a `notificar-email` e desligue nela a verificação de JWT |
| `2.19.0_quiosque.sql` | o quiosque entra com uma conta de serviço: `quiosque_conta`, `conta_quiosque()`, `conta_ativa()` falsa para ela (nenhuma tabela lê pela API), `quiosque_estado_conta()` e `quiosque_painel()`; o segredo que estava no código público deixa de servir. Confira antes: `quiosque_estado(text)` e a linha `segredo_quiosque` em `config_sistema` (ver `PUBLICACAO-2.19.md`) |
| `2.19.0_avisos.sql` | quadro de avisos com onze layouts (hero, número, contagem, lista, citação e progresso entram) e as colunas `familia` e `valor` em `portal_avisos`; só acrescenta, pode rodar de novo |

Teste das duas migrações da 2.19.0 (19 asserções; aplica cada uma duas vezes e simula o que só a produção tem, `config_sistema` e `quiosque_estado`):

```sh
createdb -T tbase t219
psql -X -v ON_ERROR_STOP=1 -d t219 -f testes/2.18.0_soma.sql
psql -X -v ON_ERROR_STOP=1 -d t219 -f testes/2.19.0.sql
```

### 2.19.1: recadastro e termo de sigilo do LABBIO

| Migração | O que faz |
|---|---|
| `2.19.1_recadastro.sql` | Meus dados e o recadastro semestral: os campos pessoais em `dados_pessoais`, o histórico de cada conferência (`cadastro_confirmacoes`, a fotografia dos dados), as campanhas (`recadastro_campanhas`, com o termo opcional) e quem já concluiu (`recadastro_pendencias`). `cadastro_meus_dados`, `cadastro_confirmar` (valida CPF, CEP, UF...), `recadastro_estado` (o que a entrada pede), `recadastro_dispensar` (uma vez por campanha), `recadastro_painel` e `recadastro_campanha_ativar` (avisa todos os membros ativos). Férias e afastamento pausam o pedido |
| `2.19.1_termo.sql` | o termo de sigilo do LABBIO como serviço à parte: `termo_campanhas`, `termo_pendencias`, o bucket privado `termos`; `termo_emitir` só com dados conferidos há até 180 dias (e guarda quais saíram no termo), `termo_registrar_envio` só para um termo emitido com a última conferência; `termo_painel` e `termo_conferir` para o Pessoal. Depende da `2.19.1_recadastro.sql` |
| `2.19.1_reporte.sql` | o reporte por liderança direta: um por líder e semana (`reportes.modelo = 'lider'`, a lista fotografada em `pessoas`), cobrança de sexta 16h (`reporte_cobrancas`, `reporte_cobranca_estado`, `reporte_ausente`), fechamento na segunda 0h (`reporte_ciclos.fecha_em`), avaliações na ficha (`membro_reporte_avaliacoes`), sinalizações com PMO e offboarding (`reporte_sinalizacoes`, `reporte_sequencias`), consolidado para admin e NRO_MANAGERS. Os ciclos por frente continuam como estavam. Independente do recadastro e do termo |
| `2.19.1_labbio_base.sql` | os gestores do LABBIO com conta própria, que não é membro: convite por e-mail (fila `labbio_envios`, mandada pela `notificar-email`), aceite, a estrela do responsável principal, revogação. A conta externa fica fechada em quatro camadas: a porta da API (`api_pre_request`, configurada em `pgrst.db_pre_request` do papel `authenticator`; só passa `/rpc/labbio_*`), `conta_ativa()` falsa, `papeis_atuais()` vazio e uma política restritiva no Storage. Depende da `2.19.0_quiosque.sql`. Depois dela, publique de novo a `notificar-email` |
| `2.19.1_labbio_acesso.sql` | o pedido de acesso biométrico ao LABBIO: rascunho → Pessoal → LABBIO → concedido (e devolvido, negado, cancelado), com versões (`labbio_pedido_versoes`) e a trilha (`labbio_pedido_eventos`); foto no bucket privado `biometria`; o item do catálogo pela chave `labbio_biometria`; os campos pedidos em `labbio_config`. A triagem do Pessoal (`pessoal_solicitacao_decidir`) encaminha esse subtipo em vez de conceder; os outros pedidos de acesso não mudam. Depende da `2.19.1_labbio_base` e da `2.19.1_recadastro` |
| `2.19.1_trainees.sql` | trainees no SOMA principal: trainee é quem tem cargo `Trainee` (`eh_trainee`), status Ativo, no grupo NRO_TRAINEE. `ps_trainees_pendentes`, `ps_admitir_trainees` (lote, tudo ou nada, sem duplicar; o candidato continua `trainee` no PS), `trainees_quadro` (área de interesse separada da alocação), `trainee_efetivar` e `trainee_dispensar` (Desligado, card no Pessoal; nada é apagado e nenhum acesso é dado como revogado sozinho) |
| `2.19.1_labbio_dados.sql` | as consultas do painel do LABBIO (`labbio_inicio`, `labbio_membros`, `labbio_membro`, `labbio_checkins`, `labbio_treinamentos`), só com os campos combinados; a revogação física pendente (`labbio_revogacoes`), criada por gatilho quando quem tem biometria sai (Desligado, Egresso), sem notificação, até o gestor confirmar. Depende da `2.19.1_labbio_acesso`, da `2.19.1_termo` e da `2.19.1_trainees` |
| `2.19.1_labbio_salas.sql` | a consulta ao LABBIO para a Sala de Reuniões e o Auditório (`espacos.labbio`, `espacos.consulta_labbio`, `labbio_consultas`): nasce por gatilho ao salvar o evento, presa à ocorrência e à versão de local e horário, consultiva (sem resposta, o evento vale); conflito avisa o organizador uma vez; sobreposição sem títulos alheios para o organizador |
| `2.19.1_labbio_tablets.sql` | os tablets na porta das salas: token por aparelho (só o hash fica), `sala_estado`, `sala_ocupar` (até 30 min, antes da próxima reserva) e `sala_liberar` para o papel anon; a gestão é do painel do LABBIO e do admin |
| `2.19.1_onboarding.sql` | a trilha de onboarding versionada (`onboarding_trilhas`, a 1 com as sete etapas do plano) e o progresso no servidor (`onboarding_progresso`); as etapas de fato (dados, termo, treinamentos) o SOMA confere sozinho; `onboarding_meu`, `onboarding_marcar`, `onboarding_painel`, `onboarding_trilha_salvar`. Nada bloqueia o SOMA |
| `2.19.1_feed.sql` | o feed editorial: estados rascunho, pronto, publicando, publicado e retirado; tópico ou notícia (slug estável, `feed_slugs`); quem publica é NRO_MANAGERS ou admin, sem votação (o reporte só contribui); público no site com as imagens copiadas para o bucket público `noticias` em dois passos; reações (`feed_reacoes`, só em notícia) de quem tem registro no quadro, em qualquer status; newsletter sem votos, com os itens ainda não distribuídos (`newsletter_itens`) e envio na hora (`newsletter_enviar_agora`); inscrição pública confirmada (`comunidade_inscrever`, `comunidade_confirmar`, fila `comunidade_envios`). Depois dela, publique de novo a `notificar-email` |
| `2.19.1_labbio_admin.sql` | o admin do SOMA entra no painel `/labbio/` com a própria conta de membro e faz o que um gestor ativo faz: `conta_labbio()` passa a valer para ele, `labbio_eu()` responde `admin` (o portal não o desvia) e as decisões ficam com "Nome (admin do SOMA)" (`labbio_ator_nome()`). Ele não vira conta externa: o SOMA e a porta da API não mudam. Depois da `2.19.1_labbio_base`, `_acesso`, `_dados` e `_salas` |
| `2.19.2_checkin_local.sql` | o check-in pela folha confere a posição: `checkin_local` (centro do LABBIO, raio de 150 m, imprecisão máxima de 200 m), `registrar_checkin_folha(token, lat, lon, precisão)` (a versão só com o token é apagada), `checkin_local_ler` e `checkin_local_salvar` (admin). As coordenadas não ficam guardadas |
| `2.19.2_solicitacoes.sql` | a triagem dos pedidos de acesso: ninguém decide o próprio pedido (`proprio_pedido`, só o admin pode), nem pela triagem do LABBIO (`labbio_pedido_pessoal`) nem pela comum (`pessoal_solicitacao_decidir`); a triagem comum não concede o acesso biométrico (`biometria_pelo_labbio`), que só sai pelo LABBIO. Traz a consulta para conferir onde cada pedido parou. Depois da `2.19.1_labbio_acesso` |
| `2.19.2_salas.sql` | as salas no tablet e no celular: organizador e reservas de hoje na situação (`sala_situacao`, a partir de `sala_blocos`), ocupar de 5 min até o fim do dia (`sala_ocupar_espaco`), a sala no celular para membro (`sala_painel`, `sala_ocupar_membro`, `sala_liberar_membro`) e as reservas próprias do LABBIO (`labbio_reservas`, `labbio_salas_disponibilidade`, `labbio_reserva_salvar`, `labbio_reserva_cancelar`), fora da agenda do SOMA, com aviso de conflito nos dois sentidos (sino do organizador e e-mail `conflito_sala` ao responsável principal). Depois da `2.19.1_labbio_tablets` e da `_admin` |
| `2.19.2_labbio_painel.sql` | o início do painel do LABBIO vira um dashboard: `labbio_inicio()` mantém os campos de antes e passa a trazer os pedidos no LABBIO (até 6, do mais antigo), as consultas de sala sem resposta, quem fez check-in hoje, os eventos de hoje nas salas do LABBIO, a presença dos últimos 14 dias, a biometria e o termo por situação e quantos têm treinamento obrigatório em aberto. Só leitura, só nome e foto. Depois da `2.19.1_labbio_dados` e da `_salas` |
| `2.19.2_labbio_biometria_existente.sql` | o acesso biométrico que já existia (registros 001, 002, 009, 011, 012, 016, 018, 030, 032, 043 e 056) passa a constar, sem aviso; quem já saiu da equipe ou não existe é só relatado |
| `2.19.2_salas_tempo_real.sql` | o banco avisa o canal de broadcast da sala (`sala-<id>`, Supabase Realtime, só "mudou", sem dado) quando muda a ocupação, um evento numa sala do LABBIO ou uma reserva do LABBIO; o tablet e o celular consultam de novo na hora. Sem `realtime.send`, ou se o envio falhar, a gravação segue. Depois da `2.19.2_salas` |
| `2.19.2_recadastro_completo.sql` | o recadastro (`cadastro_confirmar`, `cadastro_meus_dados`) atualiza todos os dados pessoais da ficha: os campos opcionais (gênero, cidade de origem, período de ingresso, deslocamento, FUMP, acessibilidade, background, Lattes, Instagram, GitHub, autorização de imagem), o endereço de uma linha montado das partes e o e-mail pessoal (em `membros`). Campo que não vem fica como estava; em branco apaga. Depois da `2.19.1_recadastro` |
| `2.19.2_recursos.sql` | Recursos, o catálogo colaborativo de ferramentas da equipe: `recursos`, `recurso_avaliacoes` e `recurso_comentarios`, só por função (`recursos_listar`, `recurso_ler`, `recurso_salvar`, `recurso_avaliar`, `recurso_comentar`, `recurso_comentario_apagar`). Qualquer membro com conta ativa adiciona, edita, avalia (1 a 5) e comenta; só a gestão (admin, Pessoal e liderança) marca "NRO Standard". O mesmo endereço não entra duas vezes |
| `2.19.2_recursos_semente.sql` | a semente da Biblioteca, 283 itens (padrões VS Code e Git Bash, softwares, extensões do VS Code e do navegador, bases de pesquisa em saúde, gravação de microcontroladores, benefícios de estudante, repositórios da NSA e as indicações da equipe), com a função e, nos softwares, as instruções de baixar e usar. Não repete: o que já existe pelo endereço fica como está. Depois da `2.19.2_recursos` |
| `2.19.2_ri.sql` | Relações institucionais, só para NRO_RELAC e NRO_COORD_OFFICE: conexões (`ri_contatos`, `ri_relacoes`, `ri_interacoes`), missões (`ri_missoes`), financiamento (`ri_editais`: cronograma, checklist e arranjo de cada edital) e as indicações que qualquer membro faz pelos Serviços (`ri_indicacoes`, com aviso a quem indicou). Tudo por função (`ri_*`); nenhuma tabela é legível pela API. Teste: `testes/2.19.2_ri.sql`. |
| `2.19.2_termo_existente.sql` | o termo de sigilo que o membro já tinha: `termo_registrar_envio` ganha `p_existente` (sem exigir o termo baixado pelo portal, só os dados conferidos), e o admin envia por um membro pelo painel do LABBIO (`termo_admin_caminho`, `termo_registrar_envio_admin`, com aviso à pessoa). O painel do Pessoal mostra a marca e quem enviou. Depois da `2.19.1_termo`. Teste: `testes/2.19.2_termo_existente.sql`. |
| `2.20.0_aproveitamento.sql` | o aproveitamento de AACC (Resolução 02/2019 da Congregação da Escola de Engenharia): o pedido `AAC-N` (`aacc_pedidos`), cujo relatório é o `NRO-PES-020-N` (a série nasce aqui, com os PNs fora do rol); a página de quem pede (`aacc_meu`), que confere o recadastro (com os pronomes, `dados_pessoais.pronomes`, que nasce aqui) e os dados acadêmicos e conta os semestres letivos pela mesma regra da classe LaTeX (`aacc_semestres`); a ficha que a própria pessoa completa (`aacc_perfil_salvar`); o enquadramento (`aacc_preparar`: EQC, EXT ou VPC, ou OUT, com o nome e a norma do Colegiado, para curso fora da Resolução 02/2019; sem iniciação científica); o envio do PDF, conferido pelos metadados que o template escreve (`aacc_enviar`, bucket privado `aproveitamento`); as etapas de aprovação, uma pessoa de cada grupo, na ordem da configuração (`aacc_config`: NRO_PMO, NRO_PESSOAL e NRO_COORD_OFFICE, a Diretoria, na semente), com devolução em qualquer uma (`aacc_decidir`); o professor orientador indicado na última etapa (com o departamento e a unidade acadêmica), que decide pelo link pessoal sem conta no portal (`aacc_professor_ler`, `aacc_professor_decidir`, as duas abertas à chave anônima) com o barema e a nota mínima de 60; a folha de aprovação emitida em `doc_emitidos` (tipo `aproveitamento`), conferível em auth.neurodynamics.dev; reabrir, que revoga a folha (`aacc_reabrir`); e os avisos: os grupos no sino, quem pediu por e-mail (`doc_envios`, tipos `aacc_membro` e `aacc_professor`). Depois dela, publique de novo a `notificar-email` e o portal |
| `2.21.0_site_projetos.sql` | os projetos do site viram páginas: `site_projetos` ganha `familia` (a cor secundária da marca), `animacao` (a página de `anim/` do site) e `projeto_id` (o projeto do SOMA); os números de impacto (`site_projeto_numeros`: valor ou faixa, unidade, prefixo, rótulo nos três idiomas, origem `literatura` com fonte e link obrigatórios ou `projeto`) e a produção (`site_projeto_saidas`: artigo, apresentação, estudo, parceria, prêmio, patente, software, com situação e data). Edita a gestão do site (`site_gestor()`, a `eh_gestao()`); o supervisor do projeto vinculado acrescenta só rascunho e não mexe no que está no ar (gatilho `site_item_guarda`, erro `no_ar`). Para o site, `site_projeto_publico(slug)` (só o publicado, aberta à chave anônima) e `site_projetos_publico()` com família e animação. Uma vez só, guardada em `migracoes`, carrega a planilha NRO-MKT-002: os textos dos nove projetos (com cópia do que havia em `site_projetos_antes_2_21`), os números com fonte e as parcerias; Arabella e Deriva ficam fora do ar. Depois da `soma_v09`, `soma_v13` e da `2.18.0_soma`. Depois dela, publique o portal e o site |
| `2.22.0_modo_restrito.sql` | o modo restrito: a conta de membro Desligado ou Egresso volta a entrar no portal (`status_restrito()`, `conta_restrita()`); Sob demanda segue bloqueada, e `conta_ativa()` e a política restritiva das tabelas não mudam. O aproveitamento reconhece quem pede por `aacc_registro_atual()` (as onze funções de quem pede são reescritas pela troca de `portal_registro_atual()`, como a 2.18.0 fez com os testes de papel; as de quem aprova ficam como estão), `aacc_aprovador` e `aacc_decide_etapa` recusam quem saiu, e `aacc_pedir_correcao()` abre a solicitação de corrigir a entrada ou a saída na ficha. O início: `inicio_restrito()` (quem é, os avisos publicados e no prazo, os links úteis ativos), `agenda_itens()` (a conta restrita lê só os eventos abertos à equipe e os marcos da equipe, sem ausências, link nem pauta; a bloqueada não lê nada), `feed_lista()` (a restrita lê só o que está no site) e a política `feed_ler_restrita` das imagens. Depois da 2.20.0 (e de novo depois de qualquer nova execução dela). Depois dela, publique o portal |
| `2.24.0_fotos.sql` | o banco de fotos: os temas da curadoria (`foto_temas`: a família de cor, a frase e o subtítulo das peças de prova, os termos de busca), as fotos (`fotos`: banco e código sem repetir, a página, o endereço da imagem quando se sabe, descrição, tema, tags, autor, licença, o termo da busca, a origem e o status fila, aprovada ou descartada, com os votos contados e a peça e a família da aprovação) e os votos (`foto_votos`, um por pessoa e foto, com a peça e a família). Aprovada é o voto que diz (`foto_recontar`, com `studio_config.aprovacoes_minimas`); a gestão do Studio decide à mão (`foto_status_definir`, `fotos.manual`). Votam e põem na fila os que entram no Studio (`foto_curador()`, a `studio_pode_acessar`): `fotos_fila`, `foto_votar`, `foto_voto_desfazer`, `fotos_adicionar` (até 100, a validação antes de gravar, `foto_tags_limpas`), `foto_salvar` e `foto_imagem_definir` (só o CDN do banco, `foto_imagem_valida`). A galeria (as aprovadas) é de toda conta ativa; os votos, cada um os seus. `studio_config.pexels_chave`. A semente da primeira campanha: 11 temas e 90 fotos, na fila. Depois da v23 e da 2.18.0. Depois dela, publique o portal |
| `2.25.0_fotos_sem_votacao.sql` | o banco de fotos sem votação: a gestão do Studio põe as fotos direto no banco (`fotos_adicionar` já aprova; `fotos_decidir` escolhe, descarta ou devolve várias sugestões de uma vez; `foto_status_definir` sem recontar), saem `fotos_fila`, `foto_votar`, `foto_voto_desfazer` e `foto_recontar` (a tabela `foto_votos` fica como histórico), as escolhidas pela equipe que estavam na fila entram no banco, e `fotos_banco_publico(tags, tema)` abre as aprovadas para ler, também com a chave anônima (só os campos públicos). Depois dela, publique o portal |
| `2.26.0_banco_de_imagens.sql` | o banco de imagens, uma foto de cada vez: `fotos_adicionar` passa a ser só de `admin` e põe as fotos novas na avaliação (fila), não no banco (uma descartada volta para a avaliação; uma que já está na avaliação ou no banco conta como repetida); `foto_decidir(foto, status, enquadramento, paleta)`, da gestão do Studio, aprova (com a peça e a paleta em que a foto foi vista), rejeita ou devolve à avaliação. `fotos_decidir` e `foto_status_definir` continuam. Depois da 2.25.0. Depois dela, publique o portal |
| `2.23.0_trabalhos.sql` | os trabalhos em Projetos: `trabalhos` (`TRB-N`, gerado do número; referência, tipo, status, PS de origem, datas, alocação, complexidade e esforço de 1 a 5, os textos da ficha e o `cenario` em quatro listas; `projeto_id` opcional), a equipe num grupo `NRO_TRABALHO_<N>` dentro de `NRO_TRABALHOS` (chave `trabalhos`, criado ou adotado aqui) com quadro em Atividades (prefixo `T<N>`) e os responsáveis como responsáveis do grupo; o prefixo `TRB` fica reservado em `grupos`. `trabalho_salvar` (criar é da gestão, `trabalho_gestor()`: admin, Pessoal, liderança e PMO; editar, dela e dos responsáveis; trocar os responsáveis, só dela), `trabalho_pessoas` (pôr e tirar membros pelo grupo e convidados, com ocorrência e aviso). Os **convidados** (`convidados`, sem política, lidos por `convidados_lista()`, que só manda o e-mail a quem gere ou responde; `convidado_salvar` exige um membro efetivo responsável, `membro_efetivo()`: ativo e não trainee). Os documentos (`trabalho_documentos`: arquivo do rol ou link http(s); põe e tira a equipe e quem edita). As habilidades (`membro_habilidades`, semeadas das competências do PS de quem tem `registro_membro`; `habilidades_salvar`: cada um as suas, admin e Pessoal as de todos). Em Arquivos: `doc_emissores.familia` (a cor nas pastas), `doc_series.formato` (`doc_serie_formato`), `doc_arquivos.formato`, gravado pelo gatilho `tg_doc_formato` de `doc_revisoes` a partir do nome do arquivo (a versão aprovada manda), e `doc_rol` com `formato` e `serie_formato` no fim. Depois da v20 e da 2.18.0. Depois dela, publique o portal |
| `2.29.0_neuroquiz.sql` | o NeuroQuiz, o quiz ao vivo da equipe (`/quiz/`, fora dos menus): as perguntas (`quiz_perguntas`, `quiz_alternativas`: clássica, quem é quem pelo registro, mensagem de WhatsApp; mais de uma correta; pergunta com problema fica desativada), as partidas (`quiz_sessoes`, com PIN de seis dígitos, fase e `seq`), as rodadas com a fotografia da pergunta e o tempo do banco (`quiz_rodadas`: liberada, aberta, prazo), os jogadores pela conta do SOMA (`quiz_jogadores`) e uma resposta por rodada (`quiz_respostas`). Pontos de até 1000 que caem com o tempo (todos até 0,5 s), dobro ou sem pontos, bônus de sequência. Avisos pelo Realtime (`neuroquiz:<sessão>`, sem conteúdo). Edita e conduz a gestão (`eh_gestao`); joga a conta ativa. RLS: só a gestão lê, ninguém escreve direto. Depois da 2.18.0. Depois dela, publique o portal |
| `2.31.1_agenda_grupos.sql` | a agenda segue os grupos e o desligamento: `eventos.grupo_ids` (os grupos convidados pelo id, preenchido dos nomes nos eventos de antes); o gatilho `agenda_membro_mudou` em `membros` (status e grupos) chama `agenda_sincronizar_membro`: Desligado ou Egresso sai dos convidados de todo evento que não terminou e da fila de e-mail, sem aviso; quem entra num grupo entra nas ocorrências de hoje em diante das séries com aquele grupo, com um convite por série. `agenda_gerar_serie` copia os convidados do último encontro (era o primeiro), sem os desligados e com quem está no grupo; `agenda_evento_salvar` guarda os ids, ignora desligados e deixa opcional quem veio pelo grupo e foi marcado opcional; `agenda_evento` devolve o nome de agora do grupo. Tira quem já estava desligado dos convites futuros. Depois da 28.0. Depois dela, publique o portal |
| `2.32.0_patrimonio.sql` | inventário do SOMA: bens da equipe (com aprovação), pessoais e em comodato, etiquetas em estoque e fotos; movimentações e prorrogações com aprovação do responsável e do NRO_COORD_OFFICE; consulta pública restrita aos campos apresentados; campanhas de inventário, relato de etiqueta comprometida e repasse dos bens no desligamento. A fila `patrimonio_envios` é enviada pelo job já existente `notificar-email`. Depois da 2.31.1; publique também o site separado do repositório Patrimônio. |
| `2.33.0_patrimonio_etiquetas_e_conjuntos.sql` | patrimônio, segunda versão: código da etiqueta com uma letra, três números, duas letras e o dígito verificador (`K394TW-9`, sem caracteres que se confundem; `ND-000001` continua valendo), lotes de impressão por família (azul e amarela no mesmo arquivo, vermelha à parte) e etiqueta vinculada pelo código digitado; item principal e acessórios (movem-se juntos); prorrogação em duas etapas (responsável e coordenação), com aviso da decisão a quem pediu; movimentação numerada, com manifesto (`patrimonio_movimentacao_manifesto`) e e-mails com os dados completos (`patrimonio_movimentacao_dados`); consulta pública que distingue código válido ainda não atribuído, etiqueta substituída e item perdido; relatos da consulta com limite; histórico do item. Idempotente. Depois da 2.32.0; publique também o site do repositório Patrimônio. |
| `2.34.0_patrimonio_ids_historico_campanhas.sql` | patrimônio, terceira versão: o registro do bem (`PAT-0042`, `patrimonio_registro_fmt`) separado do ID, vários IDs por bem com o nome da parte (`patrimonio_id_agregar`, `_id_substituir`, `_id_retirar`, `_id_parte`); histórico com tipo, dados e visibilidade pública (`patrimonio_registrar`: comentário, dano, manutenção, calibração); estados manutenção e desfazimento com forma e motivo; incorporação de bem pessoal à equipe; movimentação com saída registrada (`patrimonio_movimentacao_saida`), manifesto emitido em `doc_emitidos` só na aprovação final, revogado no cancelamento, na expiração e na prorrogação, e validado em `doc_validar`; campanhas com bens e pessoas escolhidos (`patrimonio_campanha_criar`, `_designar`, `patrimonio_conferencia_registrar`) e lembretes progressivos em `patrimonio_emails_lote`. Idempotente. Depois da 2.33.0; publique também o site Patrimônio, o Authenticator e a função `notificar-email`. |
| `2.38.0_nrodocs_emails.sql` | os e-mails do NRO Docs (`docs.neurodynamics.dev`): a fila `nrodocs_envios`; `nrodocs_email_enfileirar` (só service role: o servidor do Docs), um aviso ou uma lista de até 500, pelo registro ou pelo e-mail NRO, com chave opcional que torna o pedido idempotente; só membros ativos ou em pausa, no endereço do cadastro (a fila não é relé aberto); `nrodocs_emails_lote` e `nrodocs_emails_baixa` para a função `notificar-email` (até cinco tentativas, o motivo de cada falha); `nrodocs_emails_listar`, a caixa de saída sem o endereço; os 15 tipos em `nrodocs_tipos()`, os mesmos do `nrodocs.ts`; o gatilho `fila_acordar` quando a 32.0 está aplicada. Idempotente. Publique também a função `notificar-email`. |
| `2.40.0_emails_datas_e_pilulas.sql` | as pílulas das funções que chegaram depois de setembro (PIL-17 a PIL-27: patrimônio, movimentação, campanhas de inventário, aproveitamento de AACC, trabalhos, galeria de fotos, capas do LinkedIn, artes prontas no Studio, notificações no aparelho, grupos na agenda, avisos do NRO Docs); `email_roteiros.data_anual` (`MM-DD`) e `hora_anual`, as datas comemorativas, fora da série; o Natal (`FES-01`, 24/12, 9h) e o Ano Novo (`FES-02`, 31/12, 10h), da Leadership para a equipe toda; `fila_situacao()` passa a contar as filas do patrimônio e do NRO Docs. Os roteiros entram com `on conflict do nothing` (quem editou uma pílula de mesmo código não perde o texto). Idempotente. |
| `2.41.0_reporte_suspenso.sql` | `reporte_config.suspenso_desde` e `suspenso_ate` (semanas; `suspenso_ate` nulo = até retomar); `reporte_suspenso(semana)`; numa semana suspensa `reporte_ciclo_materializar()` cria o ciclo já fechado e sem o aviso, e `reporte_cobranca_estado()` responde `nenhuma` (motivo `suspenso`); `reporte_configurar` aceita as duas datas. Idempotente. |
| `2.42.0_aviso_festas.sql` | o layout `festas` na restrição de `portal_avisos.layout`; o aviso de boas festas de 2026 (até 6/1), aproveitando o rascunho "Boas festas!" sem texto, se houver. Idempotente. |
| `2.43.0_conectores.sql` | os conectores de IA (a função `mcp`, o Muse) também escrevem: `conector_atual()` (o `client_id` do token OAuth) e `conector_rotulo()` (o nome do cliente no Supabase Auth); o rastro `via_conector`/`via_conector_em` em atividades, log, comentários, eventos, convidados, marcos, ausências, status do dia e e-mails programados (o gatilho `conector_marcar`; uma edição pelo portal limpa a marca); os limites por pessoa e por hora só pelo conector (`conector_limite`: 30 cartões, 60 comentários, 300 mudanças de cartão, 20 eventos com a série contando uma vez, 20 marcos e ausências, 5 e-mails) e por evento (`conector_convidados`: 30 da equipe, 10 de fora); `email_aviso_pode()` e `email_aviso_enviar(p)`, um aviso agora pela fila do mailer, só `lideranca` e `admin`; o bucket público `conector-artes` (PNG, 5 MB), em que só grava quem passa em `studio_pode_acessar()`, na própria pasta. Idempotente. |
| `2.30.0_neuroquiz_ritmo.sql` | o NeuroQuiz no ritmo da festa: tempo padrão de 8 s (as perguntas com os 20 s antigos passam a 8), ordem aleatória em cada partida nova (`quiz_sessoes.aleatoria`) e o avanço sozinho da TV na revelação e no placar (`quiz_sessoes.intervalo_s`, padrão 5 s; `quiz_tv` devolve o intervalo e `mudou_em`). Troca `quiz__gravar`, `quiz_sessao_criar` e `quiz_tv`, com a mesma assinatura. Depois da 2.29.0 |
| `3.0.0_1_sistemas_e_fluxos.sql` | as funções que perguntam quem pode (`acesso_barrado`, `ato_humano`, `sessao_nivel_ok`); o catálogo de sistemas, com dono, nível e prazo; os fluxos de aprovação; o registro, só de acrescentar. Todas as `3.0.0_*` vêm depois da 2.43.0, são idempotentes e trazem no fim como voltar. O contrato está em `_3.0/DOMINIO.md` |
| `3.0.0_2_pedidos.sql` | as solicitações com etapas, prazo em horas úteis, substituto e linha do tempo: `pedido_previa`, `pedido_abrir`, `pedido_decidir` |
| `3.0.0_3_acessos.sql` | os acessos com nível, prazo, origem e situação (`preparando`, `ativo`, `retirando`, `revogado`, `vencido`) |
| `3.0.0_4_perfis_e_revisoes.sql` | o que um grupo ou cargo dá de saída e a revisão periódica dos acessos |
| `3.0.0_5_pessoas.sql` | diretório, contas em outros sistemas, substituto e as jornadas de entrada, mudança e saída |
| `3.0.0_6_contas.sql` | conta bloqueada, convite, conta sem ficha, sessões e agentes de IA |
| `3.0.0_7_caixa_e_rotina.sql` | a Caixa, a rotina de 15 em 15 minutos, a provisão e os fluxos e serviços iniciais |
| `3.0.0_8_fechar_portas.sql` | fecha a escrita direta em `acessos_concedidos` e `portal_solicitacoes`. **Só na mesma publicação das telas da 3.0.0**: com ela, as telas antigas param de gravar |
| `3.0.0_9_diretorio.sql` | o Diretório Ativo: participação em grupos com solicitação, recursos de cada grupo e a sincronização com o Google e o GitHub (`_3.0/DIRETORIO.md`) |
| `3.0.0_10_cofre.sql` | ver, copiar e mudar segredo do cofre só por pessoa, no portal. Depende só da 27.0 e da `3.0.0_1`: pode entrar logo depois dela, antes das telas |
| `3.1.0_1_acompanhamento.sql` | as ferramentas de acompanhamento: rodadas da PCM e da PERMA com resposta sem autor, prazo próprio e link separado, semanas do reporte, recadastro periódico e campanhas agendadas. O painel é do grupo do Depto. de Pessoal e, com a `3.1.1_3`, também de quem administra o portal. Os e-mails de cada ferramenta têm fila própria (`acomp_emails`) e uma chave por ferramenta, desligada até alguém ligar na gestão dela; a função `notificar-email` lê a fila com `acomp_emails_lote()`. O reporte que estava suspenso sem data de volta passa a ferramenta inativa. Todas as `3.1.0_*` vêm depois das `3.0.0_*`, na ordem, e são idempotentes |
| `3.1.0_2_processo_disciplinar.sql` | ocorrências com ponto e validade, contestação, processo, decisão e recurso. Nada aqui desliga nem tira acesso de ninguém |
| `3.1.0_3_reunioes_gerais.sql` | datas, confirmação, convite, QR da reunião, falta e justificativa; agenda a PCM para a segunda-feira seguinte |
| `3.1.0_4_grupos_regras.sql` | a inclusão automática em grupos, com prévia e exceção. Já liga `NRO_GERAL` (toda a equipe) e cria `NRO_GESTORES` |
| `3.1.0_5_progresso.sql` | a aba Progresso, as metas, o check-in cruzado com a agenda, o uso do SOMA e os eventos do GitHub (função `soma-github`) |
| `3.1.0_6_avisos_e_rotina.sql` | os avisos por e-mail e no celular e a rotina que abre, lembra e encerra. **Por último, e só com as telas da 3.1.0 no ar**: é ela que liga os avisos |
| `3.1.1_reunioes_do_ano.sql` | o ano das reuniões gerais: leitura por ano, respostas do convite, apresentação, pauta, observações (que vão também no convite), ata e gravação, e as datas do ano marcadas de uma vez. Depende só da `3.1.0_3`; rodar a `3.1.0_3` de novo pede rodar esta também |
| `3.1.1_2_dias_perto_de_feriado.sql` | ponto facultativo e dias perto de feriado no calendário da equipe, a tolerância deles nas sequências de check-in (placar e Progresso, pela mesma função) e a reunião geral prevista no calendário. Depende da `3.1.0_3` e da `3.1.0_5`; rodar a `3.1.0_5` ou a `v29` de novo pede rodar esta também |
| `3.1.1_3_ferramentas_para_todos.sql` | as ferramentas de acompanhamento à vista de toda a equipe e abertas mesmo inativas: o reporte livre da semana e a rodada espontânea da PCM e da PERMA. Quem administra o portal também gere; justificativa de falta, ocorrência e Progresso seguem só do Depto. de Pessoal. Depende da `3.1.0_1`, da `3.1.0_2` e da `3.1.0_3`; rodar uma delas de novo pede rodar esta também |
| `3.2.0_1_conector_trackers_e_treinamentos.sql` | os trackers de cada pessoa, o bucket `conector-trackers` e o treinamento proposto por qualquer membro, que quem gere revisa e publica. Antes de publicar a função `mcp` 1.3.0 |
| `3.2.0_2_rascunho_de_email.sql` | o rascunho de e-mail que o assistente deixa na Caixa de quem está no NRO_LEADERSHIP, o envio só no portal e a trava que recusa e-mail de conector na fila. Redefine `caixa_minha`. Depois da 3.1.0_6 |
| `3.2.0_3_justificativa_pelo_conector.sql` | cada um vê as próprias reuniões gerais e envia a própria justificativa pelo assistente. Redefine `reuniao_justificar`. Depois da 3.1.0_3 |
| `3.2.0_4_feed_e_sinalizacao_pelo_conector.sql` | histórias e reportagens escritas pelo assistente, que caem na mesa editorial com as fontes, a trava que impede conector de publicar no feed e o rastro da sinalização. Redefine `feed_editorial` |
| `3.2.0_5_conexao_e_avisos_do_assistente.sql` | a conexão do assistente vale 60 dias e cai com a conta, o modo só leitura, os avisos e o resumo. Redefine `api_pre_request`, `conector_cortado`, `sessoes_apagar` e `rotina_acessos`. Antes de publicar `mcp` e `notificar-email` |
| `3.2.2_registro_automatico_do_conector.sql` | o assistente é registrado sozinho em `agentes_ia`, no nome de quem conectou, para uso geral, com as permissões e o prazo da conexão; revogar desconecta. Redefine `conector_estado`, `agente_salvar`, `agente_situacao` e `agentes_lista`. Depois da 3.2.0_5 |
| `3.3.0_evento_com_escalas.sql` | o evento com escalas: o predefinido, os dias, as colunas com quantas pessoas e de quais grupos, a presença por horário e o e-mail com os horários de cada pessoa. Remenda `agenda_evento`, `agenda_evento_salvar`, `agenda_envios_lote` e `portal_agenda_ocupacao`; rodar de novo a `v28`, a `2.31.1` ou outra que as redefina pede rodar esta também. Antes de publicar o portal e a função `notificar-email`. Teste: `db/testes/3.3.0_rodar.sh` |

A ordem é essa: primeiro o recadastro, depois o termo. Ligar o recadastro de
2026/2 com o termo: Administração › Recadastro, marcar "Incluir o termo de
sigilo do LABBIO". Teste (44 asserções):

```sh
createdb -T tbase t2191
psql -X -v ON_ERROR_STOP=1 -d t2191 -f testes/2.18.0_soma.sql -f testes/2.19.0.sql -f testes/2.19.1_recadastro.sql
```

O LABBIO, identidade e segurança (52 asserções):

```sh
bash testes/preparar-base.sh teste t2191l 2.18.0_soma.sql 2.19.0.sql 2.19.1_labbio.sql
```

O pedido de acesso biométrico (48 asserções), depois do LABBIO e do recadastro:

```sh
bash testes/preparar-base.sh teste t2191a 2.18.0_soma.sql 2.19.0.sql 2.19.1_labbio.sql 2.19.1_recadastro.sql 2.19.1_labbio_acesso.sql
```

Os trainees (33 asserções):

```sh
bash testes/preparar-base.sh teste t2191t 2.18.0_soma.sql 2.19.0.sql 2.19.1_recadastro.sql 2.19.1_trainees.sql
```

As consultas do LABBIO (25 asserções), depois do pedido de biometria e dos trainees:

```sh
bash testes/preparar-base.sh teste t2191d 2.18.0_soma.sql 2.19.0.sql 2.19.1_labbio.sql 2.19.1_recadastro.sql \
     2.19.1_labbio_acesso.sql 2.19.1_reporte.sql 2.19.1_trainees.sql 2.19.1_labbio_dados.sql \
     2.19.1_labbio_salas.sql 2.19.1_labbio_tablets.sql 2.19.1_onboarding.sql 2.19.1_feed.sql \
     2.19.1_labbio_admin.sql
```

As salas (19) e os tablets (17), depois do LABBIO:

```sh
bash testes/preparar-base.sh teste t2191tb 2.18.0_soma.sql 2.19.0.sql 2.19.1_labbio.sql 2.19.1_labbio_salas.sql 2.19.1_labbio_tablets.sql
```

O onboarding (15 asserções):

```sh
bash testes/preparar-base.sh teste t2191o 2.18.0_soma.sql 2.19.0.sql 2.19.1_recadastro.sql 2.19.1_trainees.sql 2.19.1_onboarding.sql
```

O feed e a newsletter (84 asserções):

```sh
bash testes/preparar-base.sh teste t2191f 2.18.0_soma.sql 2.19.0.sql 2.19.1_labbio.sql 2.19.1_reporte.sql 2.19.1_feed.sql
```

A 2.19.1 inteira, na ordem de aplicação em produção (632 asserções):

```sh
bash testes/preparar-base.sh teste t2191 2.18.0_soma.sql 2.19.0.sql 2.19.1_labbio.sql 2.19.1_recadastro.sql \
     2.19.1_labbio_acesso.sql 2.19.1_reporte.sql 2.19.1_trainees.sql 2.19.1_labbio_dados.sql \
     2.19.1_labbio_salas.sql 2.19.1_labbio_tablets.sql 2.19.1_onboarding.sql 2.19.1_feed.sql
```

A 2.19.2 sobre a 2.19.1 inteira (o check-in com local e a triagem dos pedidos de acesso):

```sh
bash testes/preparar-base.sh teste t2192 2.18.0_soma.sql 2.19.0.sql 2.19.1_labbio.sql 2.19.1_recadastro.sql \
     2.19.1_labbio_acesso.sql 2.19.1_reporte.sql 2.19.1_trainees.sql 2.19.1_labbio_dados.sql \
     2.19.1_labbio_salas.sql 2.19.1_labbio_tablets.sql 2.19.1_onboarding.sql 2.19.1_feed.sql \
     2.19.1_labbio_admin.sql 2.19.2_checkin_local.sql 2.19.2_solicitacoes.sql 2.19.2_salas.sql \
     2.19.2_labbio_painel.sql 2.19.2_labbio_biometria_existente.sql 2.19.2_salas_tempo_real.sql \
     2.19.2_recadastro_completo.sql 2.19.2_recursos.sql 2.19.2_recursos_semente.sql 2.19.2_ri.sql 2.19.2_termo_existente.sql
```

O reporte (70 asserções, mais o teste da 2.18.0 do reporte de novo):

```sh
bash testes/preparar-base.sh             # monta a tbase, uma vez
bash testes/preparar-base.sh teste t2191r 2.18.0_soma.sql 2.19.0.sql 2.19.1_reporte.sql
```
| `v27_cofre.sql` | o cofre: as contas de cada acesso do catálogo, com a senha, a anterior, o segredo do 2FA e as notas no **Vault**; quem usa (grupos e acesso concedido) e quem mantém; o código de duas etapas (TOTP, RFC 6238) calculado no banco; o registro de uso; a troca periódica com o lembrete (pg_cron) e a senha exposta por quem saiu |
| `2.17.0_notas_fotos_e_cartoes.sql` | a primeira com o número novo: os bugs e sugestões das notas de versão (`soma_feedback`, votos, comentários, o andamento por `admin`); a foto enviada pelo portal (o bucket público `fotos`, `membro_foto_definir`); os cartões com outras pessoas, etiquetas, checklists (`atividade_checklist`), a cópia para outro quadro (`atividade_copiar`) e o comentário que se corrige e se apaga. Passa a ser a dona de `atividade_criar`, `atividade_editar`, `atividades_quadro` e `atividades_carga` |

**Aplique nesta ordem**, e todas são idempotentes: rodar de novo não
duplica nada.

Duas coisas que valem saber antes de rodar:

- a 15.0 **semeia os grupos** a partir de `membros.grupos` e dá um prefixo a
  cada um. O prefixo entra no código de toda atividade (`ORT-14`) e **não muda
  retroativamente**. Confira antes de a equipe começar a usar:
  `select id, nome, prefixo from public.grupos order by nome;`
- a 16.0 escolhe **qual grupo é o do Depto de Pessoal** (procura por "pessoal"
  ou "pessoas" no nome; não achando, cria um). Confira:
  `select id, nome, prefixo, reservado from public.grupos where chave = 'pessoal';`

A **17.0** corrige, além do que ela traz de novo, três funções da 15.0 que
escreviam sem checar grupo nenhum (`atividade_comentar`, `atividade_sinalizar`,
`atividade_seguir`). Como são `security definer`, elas passavam por cima da RLS.
Os corpos corrigidos estão nas duas migrações, idênticos: a 15.0 serve a quem
instala do zero, a 17.0 a quem já tinha a 15.0 aplicada. Rodar qualquer uma, em
qualquer ordem, chega no mesmo lugar.

Pelo mesmo motivo, a 15.0 **deixou de redefinir `sou_do_grupo`** quando a 17.0
já passou: essa função passou a enxergar os acessos concedidos, e a 15.0
sobrescrevendo-a apagaria todos eles em silêncio.

O quadro reservado nasce na **15.0**, e não na 16.0, de propósito: se as duas
definissem a política de leitura, rodar a 15.0 de novo — coisa que ela diz ser
segura — devolvia o quadro do Pessoal para "todo mundo lê", em silêncio. Cada
coisa tem uma dona só.

A **19.0** passa a ser a dona de `meu_nivel_no_grupo` e da view
`grupos_visiveis`: estar num grupo abaixo conta como estar no grupo, e grupo
sem quadro sai da lista de Atividades. A 17.0 continua podendo rodar de novo —
as duas definições dela agora só valem enquanto a 19.0 não passou (o mesmo
cuidado da 15.0 com `sou_do_grupo`). O teste da 19.0 roda a 17.0 de novo no
meio e confere que a herança continua lá.

A **20.0** acha sozinha o pai dos projetos: adota o grupo que já se chame
`NRO_PROJECTS` (ou "Projetos") e, não achando, cria um, sem quadro. O **PMO**
ela não cria nem adivinha — é escolhido em *Arquivos → Configurações → PMO e
projetos*; enquanto não houver, só `admin` administra a documentação. Confira:
`select id, nome, chave from public.grupos where chave in ('projetos', 'pmo');`
A parte do Storage — o bucket privado `arquivos`, até 50 MB por arquivo, e as
políticas em `storage.objects` — só roda onde o schema `storage` existe: no
Supabase, sempre.

A **21.0** é a planilha. O que estava EM VIGÊNCIA entra ativo, com a Rev. A
aprovada e marcada como importada — sem o arquivo, que continua no Drive até
alguém anexá-lo pela tela; o resto entra em rascunho. O que a planilha tinha
de estranho (INEXISTENTE, o EDITAL sem classificação, o termo de abertura
como registro) fica escrito na descrição de cada série, e o cabeçalho do
arquivo explica cada decisão. Rodar de novo não muda nada: ela só semeia a
série que ainda não existe.

A **22.0** é a coluna que a planilha ganhou ao lado do título. Ela diz, em
três frases, o que cada série é — e é isso que o banco guarda em `tipo` e
`multiplo`:

| Na coluna | No banco | A cabeça (sem PN) | Cada PN |
|---|---|---|---|
| "um documento para toda a equipe, sem template e sem filhos" | documento, sem PN | o próprio documento, que revisa | — |
| "um template, cada pn é um documento filho da série" | documento, com PN | o template, que revisa | um documento, que revisa |
| "um template, cada pn é um registro filho da série" | registro, com PN | o template, que revisa | um registro, que não muda depois de aprovado |

A 21.0 tinha tirado o tipo da coluna TIPO; a coluna nova discorda dela em
18 séries, e vale a coluna. O cabeçalho da 22.0 lista quais. O que já
existe não se perde: série que viraria documento único mas já tem PN (ou
está no padrão de projeto) fica como estava, série cujos PNs já são
documentos não vira de registros, e o PN que era registro e vira documento
tem a versão que já tinha chamada de Rev. A. Cada mudança entra no registro
de alterações do arquivo — daqui em diante, também quando o PMO muda a
estrutura de uma série pela tela (um gatilho em `doc_series`). O NRO-PUB-002
veio com a coluna vazia e fica como está: template avulso.

A **23.0** é o Studio. Ela procura um grupo de comunicação ("Marketing",
"Comunicação", "MKT") e, achando, o põe como **grupo de acesso**; os
**aprovadores** ela não escolhe — é em *Studio › Configurações*. Enquanto não
houver grupo aprovador, quem aprova é `admin`. Confira:
`select grupos_acesso, grupos_aprovadores from public.studio_config;`

Três coisas que valem saber:

- **o lembrete da véspera** é agendado no `pg_cron` pela própria migração,
  de hora em hora das 8h às 20h de Brasília — **se o Cron já estiver
  ligado** (Integrations → Cron, o mesmo do `notificar-email`). Sem ele, a
  migração avisa e o lembrete sai quando alguém abre o Studio. Ligou depois?
  Rode a 23.0 de novo. Confira:
  `select jobname, schedule from cron.job where jobname = 'studio-lembretes';`
- **a dona de `notificacoes_email_lote()` passa a ser a 23.0**: o lembrete
  entra na mesma exceção do e-mail de teste (sai mesmo para quem escolheu
  resumo ou "só no portal"). Por isso a 16.0 e a 18.0 só definem essa função
  enquanto a migração seguinte não passou — rodar qualquer uma de novo não
  apaga a exceção. (Antes, rodar a 16.0 de novo apagava a do e-mail de teste,
  em silêncio.)
- **a imprensa** vem com o que o site tinha escrito no código (seis vídeos e
  três matérias), só com a tabela vazia. Daí em diante, o site institucional e
  o do processo seletivo leem do banco, e a edição é pelo Studio.

A **24.0** são os treinamentos. Ela não escolhe ninguém para gerir: além de
`admin` e do papel `pessoal`, geram os grupos escolhidos em *Treinamentos ›
Configurações* — e quem entra nessa lista, só `admin` e o Depto. de Pessoal
decidem (um gatilho confere). Confira:
`select grupos_gestores, nota_minima, readme is null as readme_padrao from public.treinamento_config;`

Três coisas que valem saber:

- **o gabarito não desce.** `treinamento_revisoes` (o conteúdo, com as
  respostas) só quem gere lê. Quem faz o treinamento lê por
  `treinamento_conteudo()`, sem as respostas, e quem corrige é
  `treinamento_responder()`. Progresso, conclusão e certificado nascem de
  funções: as tabelas não têm política de escrita;
- **o README de conteúdo** começa vazio de propósito: vazio, vale o padrão que
  mora no portal (`mod-treinamentos.js`), ao lado do leitor do formato. Só a
  versão que a equipe escrever mora aqui;
- **o prefixo `TRE`** fica reservado em `doc_emissores` (uma restrição
  `not valid`, que não confere o que já existe): um emissor TRE em Arquivos
  daria à equipe dois `NRO-TRE-003` diferentes. Se já houver um, a migração
  avisa e não cria a restrição. Sem a 20.0, a parte é pulada.

A **25.0** são os documentos emitidos e os eventos. Ela acha a série da
declaração de vínculo (a `NRO-DIR-004`, que a 21.0 trouxe como "DECLARAÇÃO DE
MEMBRO"), dá a ela o nome do modelo em uso e a marca: os PNs dela não moram
mais no rol — o PN é o registro do membro, e o banco não aceita PN novo nela.
A de participação ela cria, no próximo SN livre da Diretoria. Quem aprova os
eventos começa sendo o Depto. de Pessoal, e são duas aprovações. Confira:
`select * from public.doc_emissao_config;` e
`select grupos_aprovadores, aprovacoes_minimas from public.eventos_ext_config;`

Três coisas que valem saber:

- **a validação pública** é `doc_validar(código)`, com `execute` para `anon`:
  é o que o `auth.neurodynamics.dev` chama. Ela devolve o que foi impresso,
  com o CPF mascarado, e conta a consulta. Nenhuma tabela da 25.0 se lê
  direto pela chave anônima;
- **o e-mail das declarações** sai pela Edge Function `notificar-email`, que
  passa a ler também a fila `doc_envios` — **publique a função de novo**
  depois de aplicar a 25.0. Membro recebe também no sino, já marcado como
  enviado por e-mail, para não receber dois;
- **o código verificador** tem 60 bits sorteados (`gen_random_uuid`), em
  Crockford base32: adivinhar um código que existe é inviável — é isso que
  deixa a validação ser pública. O código de controle é o SHA-256 do que foi
  impresso, com a hora em UTC.

A **26.0** é escrever o registro no portal. Os dois formulários que ela traz
só entram na série que ainda não tem um — rodar de novo não desfaz o que o
PMO mudou. Precisa da 25.0 (série cujos PNs não moram no rol não ganha
formulário). Confira:
`select prefixo, sn, formulario->>'titulo', jsonb_array_length(formulario->'campos') from public.doc_series where formulario is not null;`

A **27.0** é o cofre. Precisa do **Vault** do Supabase ligado (*Database →
Extensions → supabase_vault*; em geral já vem, e é o mesmo em que a chave do
agendamento do `notificar-email` mora) — sem ele, a migração para e diz onde
ligar. O que é segredo não fica em tabela nenhuma: `cofre_credenciais` guarda
só o identificador no Vault. Quem **gere** o cofre, além de `admin`, são os
grupos que `admin` escolher — e só `admin` muda essa lista (um gatilho
confere); o Depto. de Pessoal não gere o cofre por ser Depto. de Pessoal. O
lembrete da troca é agendado no `pg_cron` (todo dia às 8h de Brasília), se o
Cron estiver ligado; sem ele, sai quando alguém abre o cofre. Confira:
`select grupos_gestores, rotacao_padrao_dias, aviso_dias, anterior_dias from public.cofre_config;`

A **28.0** é a agenda nova. Depois dela, **publique de novo** a Edge
Function `notificar-email` (convites, mudanças, cancelamentos e lembretes
saem por ela) e ponha no ar o `rsvp.html` junto com o portal. Os eventos
predefinidos nascem dos tipos antigos (`evento_tipos`) e de três padrões
(reunião geral, de gerência, com stakeholder); confira:
`select nome, duracao_min, visibilidade, todos, grupos from public.agenda_predefinidos order by ordem;`

A **29.0** precisa da tabela `presencas` do check-in e para, dizendo qual
coluna, se ela tiver outra coluna obrigatória sem valor padrão. O `id` do
painel do Supabase (identity) não conta: ele se preenche sozinho. Um `id`
uuid sem padrão ganha `gen_random_uuid()`, que só vale quando quem insere não
manda o id (o quiosque manda, e nada muda para ele). O placar conta os
feriados de `calendario_itens` (tipo `feriado`, sem registro).

A **30.0** são os e-mails programados. Depois dela, **publique de novo** a
Edge Function `notificar-email`: é ela que passa a cada cinco minutos, pega os
programados que venceram e envia, com o nome da área no remetente. Quem
programa e mexe nas pílulas: admin e pessoal. Confira as pílulas:
`select codigo, remetente, grupos, assunto from public.email_roteiros order by ordem;`

A **31.0** são as entrevistas online do processo seletivo. Ela precisa da 6.0
e da 7.0 do PS (em `aplicadas/`). Depois dela, **publique de novo** a Edge
Function `notificar-email` e o site `selecao.neurodynamics.dev`. Os horários
de entrevista abertos antes dela continuam com o local e sem responsável: em
Seleção › Agenda, "Mudar horário ou link" põe o link (e avisa quem já
reservou), e "Assumir" põe você como responsável, para receber o resumo.

A **2.17.0** (`2.17.0_notas_fotos_e_cartoes.sql`) é a primeira com o número
novo. Precisa da 15.0, da 17.0 e da 19.0, e traz três coisas:

- **os bugs e sugestões** das notas de versão: `soma_feedback` (o relato,
  `BUG-12` ou `SUG-13`), `soma_feedback_votos`, `soma_feedback_comentarios` e
  a view `soma_feedback_lista`; todo mundo lê, e a escrita é só pelas funções
  (`feedback_salvar`, `feedback_votar`, `feedback_comentar`, `feedback_decidir`,
  de `admin`, e `feedback_excluir`);
- **a foto enviada pelo portal**: o bucket público `fotos` (5 MB, JPEG, PNG
  ou WebP), as políticas — cada um grava na pasta do seu registro, `admin` e
  `pessoal` em qualquer uma — e `membro_foto_definir`, que grava o endereço
  público na ficha e devolve a foto anterior, para o portal apagar do bucket.
  O endereço do projeto sai do Vault (`soma_url_projeto`, o mesmo da 32.0);
  sem ele, o do projeto de sempre;
- **os cartões**: `atividades.pessoas` (as outras pessoas atribuídas),
  `atividades.etiquetas`, `atividades.copia_de`, as checklists
  (`atividade_checklists`, `atividade_checklist_itens`, por
  `atividade_checklist()`), `atividade_copiar`, o comentário que se corrige e
  se apaga (`atividade_comentario_editar`, `atividade_comentario_excluir`,
  `atividade_comentarios.editado_em`).

**A dona de `atividade_criar`, de `atividade_editar` e das views
`atividades_quadro` e `atividades_carga` passa a ser a 2.17.0**: a 15.0 deixa
de redefini-las quando ela já passou (o mesmo cuidado da 15.0 com
`sou_do_grupo`, por causa da 17.0), e rodar a 15.0 de novo não apaga as
pessoas, as etiquetas nem a conta das checklists. O teste da 2.17.0 roda a
15.0 no fim e confere isso. A carga da equipe passa a contar também quem está
nas outras pessoas de um cartão. Confira:
`select id, public from storage.buckets where id = 'fotos';` e
`select codigo, pessoas, etiquetas, check_total, check_feitos from public.atividades_quadro limit 5;`

**O que o SQL Editor responde.** O editor do Supabase mostra só o último
resultado que tem linhas. As migrações até a 20.0 terminam em *Success. No
rows returned*. A 21.0 termina com a tabela **"o que a 21.0 deixou"**: sete
linhas (migração registrada, 7 emissores, 46 séries, a conta por emissor, 29
ativas, 17 em rascunho, 12 no padrão de projeto), todas `ok` numa primeira
execução. A 22.0 termina com uma linha por série que a coluna mudou (ou que
ficou como estava, e por quê), uma linha "27 séries · já estavam como a
coluna diz" e o NRO-PUB-002 — rodada de novo, as 45 já estão como a coluna
diz. Se aparecer um erro em vermelho, nada foi gravado: o editor roda o
arquivo inteiro numa transação só.

Os testes estão em [`testes/`](testes/), e rodam em PostgreSQL de
verdade — não em banco de mentira:

```bash
createdb t16
psql -d t16 -f testes/esqueleto.sql
psql -d t16 -f v15_atividades.sql
psql -d t16 -f v16_pessoal.sql
psql -d t16 -f testes/v16_comportamento.sql   # 33 asserções
psql -d t16 -U <papel não-superusuário> -f testes/v16_rls.sql

# 17.0 a 19.0, no mesmo banco
psql -d t16 -f v17_grupos_acesso.sql -f v18_teste_email.sql -f v19_grupos_hierarquia.sql
psql -d t16 -f testes/v17_acesso.sql          # 29 asserções
psql -d t16 -f testes/v18_teste_email.sql     # 12 asserções
psql -d t16 -f testes/v19_grupos.sql         # 48 asserções (roda a 17.0 e a 19.0 de novo no meio)

# 20.0, num banco novo: o teste da 19.0 deixa um NRO_PROJECT_NEBULA que o da 20.0 quer criar
createdb t20
psql -d t20 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql
psql -d t20 -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
            -f v18_teste_email.sql -f v19_grupos_hierarquia.sql -f v20_projetos_arquivos.sql
psql -d t20 -f testes/v20_arquivos.sql       # 114 asserções (RLS e Storage inclusos; roda a 20.0 de novo no meio)

# 21.0, também num banco novo: o teste confere a planilha linha a linha
createdb t21
psql -d t21 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql
psql -d t21 -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
            -f v18_teste_email.sql -f v19_grupos_hierarquia.sql -f v20_projetos_arquivos.sql \
            -f v21_rol_nro_pub_001.sql
psql -d t21 -f testes/v21_rol.sql            # 16 asserções

# 22.0, sobre um banco com a 21.0 e ainda sem a 22.0: o teste prepara PNs que
# ela precisa respeitar e roda a 22.0 no meio (e de novo, no fim)
createdb t22
psql -d t22 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql
psql -d t22 -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
            -f v18_teste_email.sql -f v19_grupos_hierarquia.sql -f v20_projetos_arquivos.sql \
            -f v21_rol_nro_pub_001.sql
psql -d t22 -f testes/v22_estrutura.sql      # 39 asserções

# 23.0, num banco novo: o Studio não depende da 20.0 à 22.0
createdb t23
psql -d t23 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql
psql -d t23 -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
            -f v18_teste_email.sql -f v19_grupos_hierarquia.sql -f v23_studio.sql
psql -d t23 -f testes/v23_studio.sql         # 90 asserções (RLS e Storage inclusos; roda a 23.0, a 18.0 e a 16.0 de novo no fim)
```

```bash
# 24.0, num banco novo: os treinamentos não dependem do Studio; a 20.0 entra
# para o teste conferir que o emissor TRE fica reservado
createdb t24
psql -d t24 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql
psql -d t24 -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
            -f v18_teste_email.sql -f v19_grupos_hierarquia.sql -f v20_projetos_arquivos.sql \
            -f v24_treinamentos.sql
psql -d t24 -f testes/v24_treinamentos.sql   # 117 asserções (RLS inclusa; roda a 24.0 de novo no fim)
```

```bash
# 25.0 a 27.0: cada uma num banco novo, sobre a mesma base (a 15.0 à 24.0)
createdb tbase
psql -d tbase -f testes/esqueleto.sql -f testes/esqueleto_storage.sql
psql -d tbase -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
              -f v18_teste_email.sql -f v19_grupos_hierarquia.sql -f v20_projetos_arquivos.sql \
              -f v21_rol_nro_pub_001.sql -f v22_estrutura_das_series.sql -f v23_studio.sql -f v24_treinamentos.sql

createdb -T tbase t25
psql -d t25 -f v25_documentos_eventos.sql
psql -d t25 -f testes/v25_documentos.sql     # 130 asserções (anon, RLS, nulos; roda a 25.0 de novo no fim)

createdb -T tbase t26
psql -d t26 -f v25_documentos_eventos.sql -f v26_formularios.sql
psql -d t26 -f testes/v26_formularios.sql    # 48 asserções

createdb -T tbase t27
psql -d t27 -f testes/esqueleto_vault.sql -f v27_cofre.sql
psql -d t27 -f testes/v27_cofre.sql          # 91 asserções (os vetores da RFC 6238; roda a 27.0 de novo no fim)
```

```bash
# 28.0: a agenda, sobre a base da 15.0 à 19.0 e o esqueleto da agenda antiga
createdb t28
psql -d t28 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql
psql -d t28 -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
            -f v18_teste_email.sql -f v19_grupos_hierarquia.sql
psql -d t28 -f testes/esqueleto_agenda.sql -f v28_agenda.sql
psql -d t28 -f testes/v28_agenda.sql         # 62 asserções

# 29.0: a presença e o início (o teste roda a migração)
createdb t29
psql -d t29 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql -f v15_atividades.sql
psql -d t29 -f testes/v29_presenca.sql       # 23 asserções (presencas com id identity)
# e o id de presencas em outras formas, num banco novo com a mesma base
createdb t29b
psql -d t29b -f testes/esqueleto.sql -f testes/esqueleto_storage.sql -f v15_atividades.sql
psql -d t29b -f testes/v29_presencas_id.sql  # 4 asserções (uuid sem padrão; coluna obrigatória de fato)

# 30.0: os e-mails programados e as pílulas (o teste roda a migração duas vezes)
createdb t30
psql -d t30 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql
psql -d t30 -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
            -f v18_teste_email.sql -f v19_grupos_hierarquia.sql
psql -d t30 -f testes/v30_emails.sql         # 27 asserções

# 31.0: as entrevistas online do PS (o esqueleto do PS aplica a 6.0 e a 7.0; o teste, a 31.0 duas vezes)
createdb t31
psql -d t31 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql -f testes/esqueleto_ps.sql
psql -d t31 -f testes/v31_ps_entrevistas.sql  # 36 asserções

# 32.0: a fila, o sino e o aparelho (o teste roda a migração duas vezes e
# troca o net.http_post por um que só anota o chamado)
createdb t32
psql -d t32 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql
psql -d t32 -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
            -f v18_teste_email.sql -f v19_grupos_hierarquia.sql -f testes/esqueleto_vault.sql
psql -d t32 -f testes/v32_fila_e_notificacoes.sql  # 113 asserções
```

```bash
# 2.17.0: os relatos, a foto e os cartões, sobre a 15.0 à 19.0 com o Storage e o
# Vault (o teste aplica a 2.17.0 no começo; no fim roda a 15.0 e a 2.17.0 de novo)
createdb t217
psql -d t217 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql -f testes/esqueleto_vault.sql
psql -d t217 -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
             -f v18_teste_email.sql -f v19_grupos_hierarquia.sql
psql -d t217 -f testes/2.17.0_notas_fotos_e_cartoes.sql  # 106 asserções (RLS e Storage inclusos)
```

O `esqueleto_vault.sql` faz para o Vault o que o de Storage faz para o
Storage: o schema `vault`, a tabela de segredos, a view que decifra e as duas
funções de gravar — sem a cifra, que é do Supabase. O que o teste prova é o
caminho do cofre: quem lê, quem grava, o que fica registrado.

O `esqueleto_storage.sql` é o mínimo do Supabase que o PostgreSQL puro não
tem — `auth.uid()` e o schema `storage`, com RLS ligada em `storage.objects` —,
e precisa vir **antes** da 20.0, senão a parte do bucket é pulada e o teste
de Storage não prova nada. O `v20_arquivos.sql` testa a RLS por conta
própria: troca para o papel `authenticated` e dá a ele só o que o Supabase
daria.

O `v16_rls.sql` precisa rodar como um papel **sem** superusuário (e sem ser
dono das tabelas): RLS não vale para quem tem `BYPASSRLS`, e um teste de RLS
rodado como `postgres` passa sempre, sem provar nada.

As migrações de 1.0 a 5.0 são anteriores a estes repositórios e não estão
versionadas em lugar nenhum. Elas criaram o núcleo que tudo usa — `perfis`,
`membros`, `eventos`, `avaliacoes`, `auditoria`, `itens_de_acesso` — e por isso
não constam do registro retroativo da 14.0: não dá para afirmar o que cada uma
fez. Um `pg_dump --schema-only` do projeto é a única descrição fiel do que
existe hoje, e vale guardar um ao lado deste arquivo na próxima oportunidade.

## Sobre as cópias que ainda estão no `nro-pessoal`

Os quatro arquivos vindos de lá (`soma_v06` a `soma_v13_site_idiomas`) também
continuam na raiz daquele repositório, com os nomes antigos, **até a fase de
corte da unificação** — os READMEs de lá ainda os citam, e quebrar aquelas
referências no meio da migração não ajudaria ninguém. Como são arquivos
congelados, não há risco de divergirem. Quando o `nro-pessoal` virar repositório
de redirecionamento, ficam só estes aqui.

## 2.18.0: acesso, comunicação e marca

| Migração | Conteúdo |
|---|---|
| `2.18.0_soma.sql` | Papéis por grupo, bloqueio de contas, folha única, cartões espelhados, preferências por categoria, reporte/feed, newsletter com três aprovações, ata de evento e vínculos da Marca |

Aplicar depois da 2.17.0 e das migrações anteriores. Registro: `2.18.0_soma`. É idempotente. O checklist de produção está em [`../PUBLICACAO-2.18.md`](../PUBLICACAO-2.18.md).

Testes em banco novo com a base 15.0–24.0 descrita acima:

```sh
createdb -T tbase t218
psql -X -v ON_ERROR_STOP=1 -d t218 -f testes/2.18.0_soma.sql
psql -X -v ON_ERROR_STOP=1 -d t218 -f testes/2.18.0_reporte.sql -f testes/2.18.0_newsletter.sql -f testes/2.18.0_ata.sql -f testes/2.18.0_marca_feed.sql
```

O teste principal tem 193 asserções e reaplica a migração. Os complementos verificam isolamento de rascunhos, sinalização idempotente, votos/versionamento, descadastro, ata com PN reutilizado, permissões da Marca e paginação com datas empatadas. Todos usam fixtures locais; não executar os testes no Supabase de produção.

O aproveitamento de AACC (2.20.0), sobre a base com a 25.0 (o teste cria os grupos NRO_PMO e NRO_COORD_OFFICE e roda a migração cinco vezes):

```sh
createdb -T tbase t220
psql -d t220 -f v25_documentos_eventos.sql
psql -X -v ON_ERROR_STOP=1 -d t220 -f testes/2.20.0_aproveitamento.sql  # 236 asserções (anon, RLS e Storage inclusos)
```

Os projetos do site (2.21.0). O teste aplica a `soma_v09` e a `soma_v13`, põe a `eh_gestao()` da 2.18.0, cria dois projetos do SOMA e roda a migração duas vezes, com edição no meio (a carga não volta por cima):

```sh
bash testes/preparar-base.sh teste t2210 2.21.0_site_projetos.sql  # 49 asserções (anon, supervisor e no_ar inclusos)
```

O modo restrito (2.22.0), sobre a cadeia da 2.18.0 ao feed. O teste aplica a 2.20.0, confere que quem saiu não pede nada, aplica a 2.22.0 duas vezes, percorre o pedido de uma egressa até a primeira aprovação e roda a 2.20.0 e a 2.22.0 de novo no fim:

```sh
bash testes/preparar-base.sh teste t2220 2.18.0_soma.sql 2.19.0.sql 2.19.1_labbio.sql 2.19.1_reporte.sql \
     2.19.1_feed.sql 2.22.0_modo_restrito.sql  # 69 asserções (RLS, Storage e anon inclusos)
```

Os trabalhos (2.23.0), sobre a cadeia da 2.18.0. O teste cria um trainee vindo do PS, aplica a 2.23.0 duas vezes e passa por criar, editar, pôr e tirar gente, convidados (quem lê o e-mail), documentos, habilidades e o formato dos arquivos:

```sh
bash testes/preparar-base.sh teste t223 2.18.0_soma.sql 2.23.0_trabalhos.sql  # 80 asserções (RLS e conta de egresso inclusas)
```

O banco de fotos (2.24.0), sobre a cadeia da 2.18.0. O teste confere a semente, a fila (a ordem e o filtro por tema), os votos com uma e com duas aprovações, desfazer, a decisão à mão da gestão, pôr na fila (repetidas, tags, validação), editar, o endereço da imagem, quem lê o quê e a migração de novo:

```sh
bash testes/preparar-base.sh teste t224 2.18.0_soma.sql 2.24.0_fotos.sql  # 63 asserções (RLS e conta bloqueada inclusas)
```

O banco de fotos sem votação (2.25.0), depois do teste da 2.24.0 no mesmo banco. O teste confere que a votação sai e os votos ficam, que as escolhidas pela equipe entram no banco, que só a gestão do Studio põe e decide (uma, várias, de volta às sugestões), a leitura sem conta (`anon`: só as aprovadas e os campos públicos, com a tabela fechada) e a migração de novo:

```sh
bash testes/preparar-base.sh teste t225 2.18.0_soma.sql 2.24.0_fotos.sql 2.25.0_fotos.sql  # 35 asserções da 2.25.0
```

O banco de imagens (2.26.0), depois dos testes da 2.24.0 e da 2.25.0 no mesmo banco. O teste confere que só `admin` põe fotos novas e que elas vão para a avaliação (a descartada volta, a que já está no banco fica), que a gestão do Studio, também sem ser admin (pelo grupo aprovador), aprova com a peça e a paleta, rejeita e devolve, que quem só entra no Studio e a chave anônima não decidem, e a migração de novo:

```sh
bash testes/preparar-base.sh teste t226 2.18.0_soma.sql 2.24.0_fotos.sql 2.25.0_fotos.sql 2.26.0_fotos.sql  # 29 asserções da 2.26.0
```

O NeuroQuiz (2.29.0), sobre a cadeia da 2.18.0. Um `realtime.send` falso guarda cada aviso do canal. O teste confere quem edita e quem joga (liderança, membro, conta desligada, sem login, `anon`), o editor (os três tipos, mais de uma correta, os problemas que desativam a pergunta, registro que não existe, duplicar, reordenar, importar e substituir), o PIN, entrar e reentrar com o nome e a foto do SOMA, o seq que impede o passo duplo, a leitura antes das alternativas, as recusas (antes de abrir, depois do prazo, depois de fechar, a segunda resposta), os pontos (0,5 s, a queda com o tempo, o dobro, o bônus de sequência), a revelação e o placar, a reconexão, o pódio, que o canal não leva nome nem texto, a RLS e a migração de novo:

```sh
bash testes/preparar-base.sh teste tquiz 2.18.0_soma.sql 2.29.0_neuroquiz.sql  # 102 asserções
```

O ritmo (2.30.0), depois do teste da 2.29.0 no mesmo banco: os 20 s antigos viram 8 e o resto fica, a pergunta nova com 8 s, a ordem do editor e a aleatória (as mesmas perguntas, sem repetir), o intervalo e a migração de novo:

```sh
bash testes/preparar-base.sh teste t230 2.18.0_soma.sql 2.29.0_neuroquiz.sql 2.30.0_neuroquiz.sql  # 16 asserções
```

E a carga: 40 jogadores, cada um na sua conexão, respondendo juntos; a TV fechando a rodada no meio das respostas; o prazo vencendo com os 40 consultando; duas TVs apertando o espaço ao mesmo tempo (uns 15 s):

```sh
bash testes/2.29.0_neuroquiz_carga.sh
```

A agenda que segue os grupos e o desligamento (2.31.1), sobre a cadeia da 28.0: a série com grupo, o subgrupo, o opcional que veio pelo grupo, entrar no grupo (só nas ocorrências de hoje em diante, um convite por série, a reunião única não muda), desligar (sai dos convites futuros e da fila, os passados ficam, sem cancelamento), a série que cresce (quem entrou já nasce nela, quem saiu não volta pela cópia, a lista vem do último encontro), voltar a Ativo, o grupo renomeado e as permissões:

```bash
createdb t2311
psql -d t2311 -f testes/esqueleto.sql -f testes/esqueleto_storage.sql
psql -d t2311 -f v15_atividades.sql -f v16_pessoal.sql -f v17_grupos_acesso.sql \
            -f v18_teste_email.sql -f v19_grupos_hierarquia.sql
psql -d t2311 -f testes/esqueleto_agenda.sql -f v28_agenda.sql -f 2.31.1_agenda_grupos.sql
psql -d t2311 -f testes/2.31.1_agenda_grupos.sql   # 34 asserções (e o testes/v28_agenda.sql continua passando por cima dela)
```

O patrimônio (2.33.0), sobre a 2.32.0: o código e o dígito, os lotes e a vinculação pela etiqueta digitada, o conjunto, a movimentação com a prorrogação em duas etapas, a consulta pública, os relatos e o desligamento. O cabeçalho de `testes/2.33.0_patrimonio.sql` traz a sequência de comandos; o arquivo termina com `2.33.0: todas as asserções passaram`. Depois, a 2.34.0 (aplicada duas vezes, para provar a idempotência) e `testes/2.34.0_patrimonio.sql`: a migração dos dados antigos, os vários IDs, o histórico, acessórios, desfazimento e posse, a saída e o manifesto autenticado, as campanhas e os lembretes, e as permissões; termina com `2.34.0: todas as asserções passaram`.

Os e-mails do NRO Docs (2.38.0) rodam num banco copiado da `tbase`: o teste cria o papel `service_role`, se faltar, e um `fila_acordar()` de mentira, e aplica a migração duas vezes (`bash testes/preparar-base.sh teste t38 2.38.0_nrodocs_emails.sql`). Cobre as permissões, o enfileiramento pelo registro e pelo e-mail, a chave repetida, o que não entra (tipo fora da lista, endereço de fora do cadastro, membro desligado ou sem endereço, dados grandes), a lista de avisos, o lote, a baixa e a caixa de saída; termina com `2.38.0: tudo certo.`

Os conectores (2.43.0) rodam num banco copiado da `tbase` com a agenda: `testes/esqueleto_agenda.sql`, `v28_agenda.sql`, `2.31.1_agenda_grupos.sql`, `2.17.0_notas_fotos_e_cartoes.sql` e `v30_emails.sql`, nessa ordem; depois `2.43.0_conectores.sql` e `testes/2.43.0_conectores.sql`. O teste finge um `auth.oauth_clients` com o Muse e alterna o `request.jwt.claims` entre o portal (sem `client_id`) e o conector. Cobre o rastro em cada tabela e a edição do portal que o limpa, as permissões que continuam valendo, os limites (cartões, eventos, e-mails, convidados por evento, por pessoa e na hora seguinte), o e-mail (membro comum e Depto. de Pessoal barrados, Liderança na fila) e as políticas do bucket das artes com `set role authenticated` (sem Studio barrado, com Studio só na própria pasta); termina reaplicando a migração.

As cinco partes da 3.2.0 rodam numa cópia da `tbase`, com `bash db/testes/3.2.0_rodar.sh`: aplica cada migração duas vezes e confere dono, liderança, limite, conta bloqueada, a revisão, o envio de e-mail barrado no conector a justificativa só da própria pessoa, a publicação no feed barrada no conector, os 60 dias, o corte, o modo só leitura e as entregas. As funções da 3.0.0 entram como substitutos; não é uma base 3.0 inteira.

As ferramentas de acompanhamento (3.1.0 e 3.1.1) rodam numa cópia de um banco com as `3.0.0_*`: o roteiro aplica as nove partes duas vezes, cria as pessoas de `testes/3.1.0_gente.sql` e roda os oito testes, 477 asserções. Com o nome de um arquivo, roda só ele. `testes/3.1.0_demo.sql` enche um banco com 200 dias de uso, para ver as telas; `testes/ponte-banco.mjs` liga o portal dos testes a esse banco.

```sh
bash db/testes/3.1.0_rodar.sh <modelo com a 3.0.0> [3.1.0_t1_acompanhamento.sql]
createdb -T <modelo com a 3.1.0> demo && psql -d demo -f db/testes/3.1.0_demo.sql
PGDATABASE=demo node db/testes/ponte-banco.mjs     # e, noutro terminal: GRAVAR=1 node testes/acompanhamento.mjs
```

Nos testes históricos de Agenda, use `PGOPTIONS='-c timezone=America/Sao_Paulo'`: os lembretes têm hora local. `v29_presenca.sql` valida o contrato da versão 29.0 (Pessoal ainda podia gerar a folha); `2.18.0_soma.sql` valida a restrição nova a admin. Os testes históricos não devem ser executados sobre um banco já migrado para a 2.18.0.
