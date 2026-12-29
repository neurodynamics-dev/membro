# Domínio de identidade, acessos e pedidos (3.0.0)

O contrato entre banco, stub e telas. Os nomes e as formas abaixo valem para os três. O banco é PostgreSQL/Supabase; toda escrita passa por função `security definer`; toda função devolve `jsonb` com `status` (`ok` ou o motivo). Esta é a forma final: emendas E1 a E18 da `SUPERVISAO.md`, o que a identidade pediu (convite, provisão, sessões) e o que a tela de Acessos pediu (matriz, contas, agentes).

## Formas que se repetem

| Forma | Campos |
|---|---|
| **pessoa** | `{registro, nome, cargo, foto_url}` |
| **item** (breve) | `{id, chave, nome, tipo, icone, sensibilidade, provisao, url, niveis, pai:{id,chave,nome}\|null}` |
| **sistema** (inteiro) | item + `{categoria, descricao, apelidos:[texto], prazo_padrao_dias, prazo_maximo_dias, dono:pessoa\|null, dono_grupo:{id,nome}\|null, instrucoes, ativo, filhos:n, rota\|null}`. `rota`: tem tela própria (biometria do LABBIO) |
| **acesso** | `{id, item, pessoa, nivel, nivel_nome, situacao, origem, origem_nome, desde, vence_em, url, pedido:protocolo\|null, renovacao:protocolo\|null, concedido_por:pessoa\|null, motivo_fim, tarefas:[{texto,feito}]\|null, posso:{renovar, revogar, conceder, retirar}}`. `tarefas` só para quem cuida do sistema. `concedido_por`: quem liberou; nulo enquanto prepara, no que veio do perfil e nas linhas antigas sem nome conhecido. `posso.revogar` vale também para o titular, que devolve |
| **pelo grupo** | `{item, nivel, nivel_nome, grupo:{id,nome}}`: calculado, nunca é linha de acesso |
| **resumo** (pedido na lista) | `{id, protocolo, servico:{chave,nome,icone}, titulo, motivo, estado, item\|null, nivel, nivel_nome, dias, de:pessoa, para:pessoa, com:[pessoa], criado_em, vence_em, atrasado, concluida_em, etapa:{chave,nome,ordem,total}\|null, atendente:pessoa\|null, alertas:[texto], lote, posso, antigo, href}`. `com`: quem está com o pedido agora. `lote`: dá para aprovar junto com outros |
| **posso** (num pedido) | `{decidir, conceder, responder, comentar, cancelar, cobrar, assumir, refazer, renovar}` |
| **etapa** | `{ordem, chave, nome, regra, estado, sla_horas, aberta_em, vence_em, atrasada, pessoas:[pessoa], troca:[{de:pessoa, ate, por:[pessoa]}], repetida, decidida_por:pessoa\|null, decidida_em, nota}` |
| **evento** (linha do tempo) | `{id, tipo, autor:pessoa\|null, texto, dados, criado_em, via_conector}` |

O nível é uma chave (`leitura`); a lista `niveis` vem do menor para o maior poder, e a ordem é a hierarquia.

### Estados

- **pedido.estado**: `em_aprovacao`, `aguarda_resposta` (de quem pediu), `concedendo`, `concluido`, `recusado`, `cancelado`, `expirado` (14 dias sem resposta). A coluna `status` da tabela mantém os valores de antes; a função traduz.
- **etapa.estado**: `espera`, `aberta`, `aguarda_resposta` (o relógio parado), `aprovada`, `recusada`, `pulada`.
- **acesso.situacao**: `preparando`, `ativo`, `suspenso`, `retirando` (já não vale no SOMA; falta tirar do sistema de verdade), `revogado`, `vencido`.
- **jornada.estado**: `marcada` (saída com data à frente), `aberta`, `concluida`, `cancelada`.

### Status de erro (lista única)

| `status` | Quando | Vem com |
|---|---|---|
| `sem_sessao` | sem login | |
| `conta_bloqueada` | conta bloqueada, de quem saiu, do quiosque ou do LABBIO; conector suspenso | |
| `sem_ficha` | conta sem ficha ligada (E6) | |
| `sem_permissao` | não é aprovador, dono nem quem cuida | |
| `so_no_portal` | conector de IA tentando um ato humano (E5) | |
| `precisa_aal2` | ato crítico sem a segunda etapa do login, com o interruptor ligado | |
| `nao_encontrado` | não existe, ou não é parte (a resposta é a mesma) | |
| `invalido` | um campo não vale (`nota` faltando, `nivel` ou `dias` maior que o pedido, `item_id` por escolher…) | `campo`, `motivo` (texto pronto, quando ajuda) |
| `proprio_pedido` | decidir, conceder ou renovar para si | |
| `proprio` | bloquear a própria conta, abrir a própria saída | |
| `ultimo_admin` | bloquear ou desligar o último admin | |
| `ja_decidida` | outra pessoa decidiu antes, ou o pedido acabou | `estado, por:pessoa\|null, em, etapa` |
| `usar_fluxo` | porta antiga num pedido com etapas, ou concessão direta de sistema crítico | `protocolo` |
| `tela_propria` | o serviço tem a própria tela | `rota` |
| `ja_pedido`, `ja_tem` | já há pedido aberto, ou acesso igual ou maior | `protocolo`; `ja_tem` |
| `um_por_vez` | restrito, crítico ou "não sei qual" numa aprovação em lote | |
| `cedo` | cobrar de novo antes de 24 h | `pode_em` |
| `encerrado` | nada mais a fazer ali | |
| `em_uso` | desligar algo que alguém usa | |
| `muitos` | limite por hora | |
| `ja_vinculada` | a ficha ou a conta já está ligada a outra | |
| `indisponivel` | o banco não consegue fazer aquilo aqui (encerrar sessões sem permissão no Auth) | `motivo` |

## O que já existe e fica

`membros` (a ficha), `perfis` (a conta), `grupos` com hierarquia, `grupo_papeis`, `itens_de_acesso`, `acessos_concedidos`, `portal_solicitacoes`, `atividades` (o cartão nascido do pedido), `notificar(...)`, `auditoria`, `cofre_*`, `labbio_pedidos`, `conector_atual()`.

- **Nome que engana (E18)**: `grupo_acessos` quer dizer "acesso a um quadro para quem não é do grupo". O que um grupo ou cargo dá de saída é `perfil_itens`.
- **Pedido à antiga**: `portal_abrir_solicitacao` continua. O pedido dela não tem etapas no banco; nas funções novas aparece com etapas sintéticas (Depto. de Pessoal; na biometria, também o LABBIO) e `antigo: true`.
- **Uma porta só (E4)**: `pessoal_solicitacao_decidir` devolve `usar_fluxo` num pedido com etapas. Escrever direto em `acessos_concedidos` um sistema restrito ou crítico já é recusado. A migração `3.0.0_8_fechar_portas.sql` fecha toda escrita direta em `acessos_concedidos` e `portal_solicitacoes`: aplique junto com a publicação das telas novas, não antes. A planilha importa por `acessos_importar`.

## O que entra

| Objeto | Para quê |
|---|---|
| `itens_de_acesso` + colunas | `tipo` (sistema, repositorio, pasta, local, documento, conta), `pai_id`, `apelidos`, `descricao`, `url`, `icone`, `dono_registro`, `dono_grupo_id`, `sensibilidade` (aberto, interno, restrito, critico), `niveis`, `prazo_padrao_dias`, `prazo_maximo_dias`, `fluxo_id`, `provisao` (manual, grupo, google, github, link), `provisao_cfg`, `instrucoes`. Restrito e crítico exigem `dono_grupo_id` além da pessoa (E17) |
| `fluxos_aprovacao` | `nome`, `descricao`, `etapas` (`[{chave,nome,quem:{tipo,valor},regra,sla_horas,se}]`), `versao`, `ativo`. `quem.tipo`: `gestor`, `dono`, `papel`, `grupo`, `pessoa`. `regra`: `um` ou `todos`. `se`: `{sensibilidade:[…], nivel:[…], dias_acima:n}` |
| `servicos_catalogo` | `chave`, `nome`, `grupo`, `resumo`, `tipo` (o da solicitação: acesso, afastamento, desligamento, reuniao_1_1, outro), `campos` (`[{chave,nome,tipo,obrigatorio,minimo,opcoes:[texto],ajuda,depois_de}]`; tipo: texto, paragrafo, data, numero, escolha, pessoa, email, sim_nao), `fluxo_id`, `prazo_tipico_horas`, `tarefas`, `quem_pede` (todos, lideres, pessoal), `icone`, `ordem`, `ativo`, `rota` |
| `portal_solicitacoes` + colunas | `servico`, `item_id`, `nivel`, `dias`, `motivo`, `para_registro`, `fluxo` (foto do envio), `etapa_atual`, `vence_em`, `atendente`, `concluida_em`, `refaz`, `comprovante` |
| `solicitacao_etapas` | uma linha por etapa |
| `solicitacao_eventos` | a linha do tempo, só de acrescentar: criou, aprovou, recusou, pediu_info, respondeu, comentou, assumiu, encaminhou, cobrou, concedeu, falhou, cancelou, venceu |
| `acessos_concedidos` + colunas | `nivel`, `vence_em`, `origem` (pedido, perfil, direto), `solicitacao_id`, `situacao`, `revisado_em`, `motivo_fim`, `tarefas`. A coluna `ativo` continua e é verdadeira só em `ativo` |
| `perfis_de_acesso`, `perfil_itens` | o que um grupo ou cargo dá de saída |
| `revisoes_acesso`, `revisao_itens` | a conferência: o dono confirma ou retira cada acesso |
| `contas_externas` | a identidade da pessoa em cada provedor |
| `membros.substituto_registro` | quem decide no lugar da pessoa quando ela está fora |
| `jornadas`, `jornada_passos` | entrada, mudança e saída |
| `convites_conta` | só o hash do token; vale uma vez |
| `contas_pedidos`, `contas_bloqueadas` | quem criou conta sem ficha e disse quem é; as contas que admin ou DP bloquearam |
| `agentes_ia` | identidade que não é gente, ligada ao conector OAuth da 2.43.0 |
| `registro_eventos` | o que aconteceu com acessos, sistemas e contas, só de acrescentar |
| `seguranca_config` | o interruptor da segunda etapa do login |

## Funções

**Só no portal (E5)**: [P] marca o que um conector de IA nunca faz (devolve `so_no_portal`). Conector lê, abre pedido, comenta e responde. O gatilho vale também na tabela.
**Crítico**: [C] marca o que devolve `precisa_aal2` quando o interruptor está ligado.

### Caixa

- `caixa_minha()` → `{status, itens:[{id, tipo, verbo, titulo, detalhe, servico:{chave,nome,icone}|null, de:pessoa|null, desde, vence_em, atrasado, href, acao:{tipo:'decidir'|'conceder', solicitacao_id, protocolo, etapa, lote}|null, peso}]}`. `tipo`: `pedido`, `responder` (falta a sua resposta), `concessao` (liberar), `retirada` (tirar do sistema de verdade), `tarefa`, `revisao_arquivo`, `revisao_acesso`, `evento`, `aacc`, `cofre`, `treinamento`, `patrimonio`, `reporte`, `recadastro`, `termo`, `jornada`, `acesso_vencendo`, `conta_pendente` (um item só, para o DP), `sistema_sem_dono` (admin). `servico` é o do pedido, em `pedido`, `responder` e na `concessao` que nasceu de um pedido; nos outros tipos, nulo. Concessão dada direto ou pelo perfil vem com `acao` nula: o `href` leva à página do sistema. Uma fonte que falhe não derruba as outras.
- `caixa_resolvidos(p_limite)` → o mesmo formato, com `resolvido_em` e `resultado`.

### Pedidos

- `servicos_lista()` → `{status, servicos:[{chave, nome, grupo, resumo, tipo, campos, prazo_tipico_horas, icone, ordem, rota, quem_pede}]}`, só o que a pessoa pode pedir.
- `itens_para_pedir(p {busca, pai})` → `{status, itens:[sistema + {usam:n, colegas:[pessoa] (até 4), da_equipe, tenho:{situacao,nivel,nivel_nome,vence_em}|null, pedido_aberto:protocolo|null}]}`. Primeiro o que a equipe da pessoa já usa. Sem `pai` e sem `busca`, só os de primeiro nível. `pai` aceita id ou chave.
- `pedido_previa(p {servico, item_id, nivel, dias, para_registro})` → `{status, etapas:[{chave, nome, regra, sla_horas, vence_em, pessoas, troca, repetida}], prazo_tipico_horas, automatico, manual, provisao, avisos:[texto], ja_tem:{nivel,nivel_nome,vence_em,situacao}|null, pedido_aberto:protocolo|null, precisa_conta:'github'|'google'|null, nivel, dias, vence_em, fluxo:{id,nome,versao}}`. `item_id` aceita o id ou a chave.
- `pedido_abrir(p {servico, item_id, nivel, dias, motivo, dados, para_registro, refaz})` → `{status, protocolo, id, estado}`. Sistema com filhos: `dados:{nao_sei:true, descricao}` pede o pai, e quem decide escolhe.
- `pedido_ver(p_protocolo)` → `{status, pedido: resumo + {dados, campos, resposta, fluxo:{id,nome,versao}, etapas, eventos, concessao:{acesso_id, situacao, nivel, tarefas:[{texto,feito}], vence_em, pessoas, comprovante}|null, precisa_resposta:texto|null, instrucoes, refaz, cobrar_em, contexto}}`. `contexto` só vai para quem decide ou libera: `{acessos_atuais:[acesso], perfis:[{id,nome,da_este}], grupos:[nome], gestor, na_equipe_desde, outros_do_grupo:n, usam:n, anteriores:[{protocolo,titulo,estado,criado_em,nota,por}], conta_externa:{provedor,identificador,verificada}|null, filhos:[item], alertas:[texto]}`.
- `pedidos_meus(p_estado)` → `{status, pedidos:[resumo], contagem:{todos, andamento, aguarda_resposta, encerrados}}`. `p_estado`: um estado, `andamento`, `encerrados` ou nulo.
- `pedidos_atendimento(p {estado, atendente, servico, busca, limite})` → `{status, pedidos:[resumo], contagem:{decidir, conceder, outros, encerrados, atrasados, todos}, vejo_todos}`. `estado`: `decidir` (espera a minha decisão), `conceder` (falta liberar), `outros` (andando com outra pessoa), `encerrados`, `atrasados`, `todos`; nulo traz os três primeiros. `atendente`: registro, `eu` ou `ninguem`. Sem ser admin ou DP, só os pedidos em que a pessoa decide ou libera.
- [P] `pedido_decidir(p {id, etapa, decisao:'aprovar'|'recusar'|'pedir_info'|'encaminhar', nota, nivel, dias, para, item_id})` → `{status, estado, proxima:{chave,nome,pessoas}|null}`. `etapa` (a chave) é obrigatória: é ela que impede duas pessoas de decidirem a mesma. Só reduz nível e prazo. Recusar e pedir informação exigem `nota`. Encaminhar só para quem lidera pessoas, cuida do sistema, é do DP ou admin, e nunca para quem pediu ou recebe (`invalido` em `para`). Admin decide até o próprio pedido, mas em sistema crítico ninguém confirma as duas etapas. [C] ao aprovar restrito ou crítico.
- [P] `pedidos_decidir(p {ids, nota})` → `{status, aprovados:n, resultados:[{id, protocolo, status, estado}]}`. Só aprova, até 20, só sistemas abertos e internos sem alerta (`um_por_vez` nos outros).
- `pedido_responder(p {id, texto})`, `pedido_comentar(p {id, texto})`; [P] `pedido_cancelar(p_id)`, `pedido_cobrar(p_id)` (uma vez a cada 24 h), `pedido_assumir(p_id)`.
- [P][C] `pedido_conceder(p {id | acesso_id, tarefas, nota, parcial})` → `{status, estado, situacao, faltam, tarefas, vence_em}`. `tarefas`: a lista inteira, na ordem (`[{texto,feito}]` ou `[true,false]`). O acesso só fica `ativo` quando a última é marcada; faltando alguma, `parcial:true` guarda o que já foi feito (sem ele, `invalido` em `tarefas`). `nota` vira o `comprovante`.
- `fluxos_lista()` → `{status, pode_editar, fluxos:[{id, chave, nome, descricao, etapas, versao, ativo, sistemas:n, servicos:n, em_andamento:n}]}`; [P][C] `fluxo_salvar(p)`, `servico_salvar(p)`.

**Quem decide (E2, E3).** Ao abrir a etapa e a cada rotina, sai da lista quem deixou a equipe, quem pediu, quem recebe e quem está fora hoje. Ficou vazia, segue a linha: substituto, gestor de quem decidiria, grupo dono do sistema, admin. Nunca aprova sozinho. `troca` diz quem está fora e até quando, sem dizer por quê. A mesma pessoa em duas etapas decide uma vez; em sistema crítico, têm de ser duas pessoas.

**Prazo (E12)** em horas de segunda a sexta, fuso `America/Sao_Paulo`: 48 h abertas na sexta às 10h vencem na terça às 10h.

### Acessos

- `acessos_meus()` → `{status, acessos:[acesso], pelo_grupo:[pelo grupo], encerrados:[acesso]}`.
- `acessos_da_pessoa(p_registro)` → o mesmo, com `pessoa`. Para a própria pessoa, o gestor dela e quem cuida.
- `sistemas_lista()` → `{status, sistemas:[sistema + {tenho, gere, pessoas:n|null, pedidos_abertos:n|null, sem_dono}]}`.
- `sistema_ver(p_chave)` → `{status, item:sistema, dono, gere, tenho, pedido_aberto, filhos:[sistema], pessoas:[acesso], pelo_grupo:[{pessoa, grupo, nivel, nivel_nome}], pedidos_abertos:[resumo], proximos_vencimentos:[acesso], retirando:[acesso], historico:[evento do registro], tarefas:[texto], tarefas_retirar:[texto], fluxo:{id,nome}|null, provisao_grupo:{id,nome}|null}`. De `pessoas` em diante, só para quem `gere` (para os outros, nulo). `fluxo` nulo: vale o caminho da sensibilidade. `provisao_grupo`: o grupo que dá este acesso, quando a provisão é `grupo`.
- [P][C] `sistema_salvar(p)`. O dono muda descrição, endereço, ícone, apelidos, níveis, instruções, `tarefas` e `tarefas_retirar`; o resto (inclusive `provisao_grupo_id`) é de admin e DP.
- [P][C] `acesso_conceder(p {registro, item_id, nivel, dias, motivo})` → `{status, id, situacao, vence_em}`. Sistema crítico só por pedido (`usar_fluxo`), salvo admin.
- [P] `acesso_revogar(p {id, motivo})` → `{status, situacao}`. Também para o titular, que **devolve** o próprio acesso: só reduz, então não pede aprovação, e o motivo é opcional. Fica no registro como `devolveu`, com `motivo_fim` "Devolvido pelo titular"; segue pela mesma retirada, avisa quem cuida do sistema e cancela a renovação ou a concessão que estivesse andando. A função lê só `id` e `motivo`: nível, prazo e pessoa não mudam por ela; [P] `acesso_retirar_feito(p {id, nota})` fecha a retirada; [P][C] `acesso_renovar(p {id, dias, motivo})` → `{status, vence_em}` para quem cuida, ou `{status:'ok', protocolo}` para o titular (vira pedido).
- [P][C] `acessos_exportar()` → `{status, linhas:[{registro, nome, item_id, item, chave, nivel, nivel_nome, situacao, origem, origem_nome, desde, vence_em}]}`: a matriz de auditoria, uma linha por pessoa e item, com o que vem do grupo (`origem: 'grupo'`). Admin e DP recebem tudo; o dono, só os sistemas dele; os outros, `sem_permissao`. [P][C] `acessos_importar(p {motivo, linhas:[{registro, item_id, nivel}]})` → `{status, importados, recusados:[{registro, item_id, motivo}]}`.
- `perfis_lista()` → `{status, perfis:[{id, nome, descricao, grupo:{id,nome}|null, cargo, ativo, pessoas:n, itens:[{item, nivel, nivel_nome, dias}]}]}`; [P][C] `perfil_salvar(p {id, nome, descricao, grupo_id, cargo, ativo, itens:[{item_id, nivel, dias}]})`. Mudar um perfil não mexe em quem já está: vale para quem entra depois. A exceção é o que é automático (`grupo`, `link`), que é calculado e passa a valer para todos na hora.
- `revisoes_lista()` → `{status, revisoes:[{id, nome, estado:'aberta'|'concluida'|'cancelada', prazo, atrasada, automatica, aberta_em, aberta_por:pessoa|null, total, feitos, minhas:n}]}`; [P] `revisao_abrir(p {nome, itens:[id], sensibilidade:[…], prazo_dias})` → `{status, id, total}`; `revisao_ver(p_id)` → `{status, revisao, itens:[{acesso_id, pessoa, item, nivel, nivel_nome, situacao, desde, vence_em, origem, revisores:[pessoa], decisao, nota, decidido_por, decidido_em, posso}]}`; [P] `revisao_decidir(p {id, itens:[{acesso_id, decisao:'manter'|'retirar', nota}]})` → `{status, feitos, total, estado}`, ou `ja_decidida` com `por` e `em` quando outra pessoa já decidiu aquele acesso.
- `agentes_lista()` → `{status, agentes:[{id, nome, dono:pessoa, para_que, escopos:[texto], conector:nome|null, conector_id, situacao:'ativo'|'suspenso'|'revogado'|'vencido', ultimo_uso, vence_em, posso:{editar, suspender, reativar, revogar}}], sem_cadastro:[{conector_id, conector, pessoas:n}]}`; [P][C] `agente_salvar(p {id, nome, dono, para_que, instrucoes})` → `{status, id, chave}` (só da própria pessoa; na conexão geral, só `nome`) e `agente_entregas(p {id, limite})` (`db/3.3.0`); [P] `agente_situacao(p {id, situacao, motivo})`. Suspender corta o conector na hora. Cada pessoa vê e suspende os seus, e isso corta só a conta dela; quando admin ou DP cortam o de outra pessoa, o conector para para todos e só eles religam. `motivo` vai no aviso ao dono.
- `registro_buscar(p {texto, tipo, pessoa, item, agente, de, ate, antes_de, limite})` → `{status, eventos:[{id, quando, autor:pessoa|null, tipo, acao, texto, pessoa:pessoa|null, item|null, pedido, antes, depois, via_conector}], proximo}`. `agente` aceita o id do agente. `proximo` vai em `antes_de`. Quem não é admin nem DP vê só o que lhe diz respeito (e os sistemas e agentes de que cuida).

**Vencimento (E13).** Vale até 23h59 do dia, fuso `America/Sao_Paulo`. Data que cai no fim de semana anda para o dia útil anterior (crítico) ou seguinte (os outros). Avisos 7 dias antes e no último dia útil. Renovação pedida a tempo segura o acesso comum por até 5 dias; o crítico fecha.

**Mudança de grupo (E15).** O gatilho fica em `membros.grupos`. O que o grupo dava cai na hora (é calculado; o que o perfil abriu vai para `retirando`). O que a pessoa pediu vira uma revisão automática para os donos, com 7 dias.

### Pessoas

- `diretorio(p {busca, grupo, situacao, limite, pular})` → `{status, pessoas:[pessoa + {departamento, situacao, grupos:[nome], gestor:pessoa|null, email_nro}], total, grupos:[{id, nome, n}]}`. `situacao`: `equipe` (padrão), `fora` (só admin e DP), `todos` ou um status da ficha.
- `pessoa_ver(p_registro)` → `{status, pessoa:pessoa + {departamento, situacao, email_nro, na_equipe_desde, grupos:[{id,nome}], gestor, liderados:[pessoa], substituto:pessoa|null}, conta:{tem, conta, email, papel, bloqueada}|null, contas_externas:[{provedor, identificador, verificada}]|null, acessos|null, pelo_grupo|null, pedidos|null, jornadas|null, posso:{ver_acessos, conceder, jornada, convidar}}`.
- [P] `conta_externa_salvar(p {provedor, identificador, registro})`: a própria pessoa diz o usuário do GitHub; a conta do Google só admin e DP escrevem. [P] `substituto_salvar(p {registro})`.
- [P][C] `jornada_abrir(p {tipo:'entrada'|'mudanca'|'saida', registro, data, quando:'agora'|'fim_do_dia', status_final})` → `{status, id, estado}`; `jornadas_lista()` → `{status, jornadas:[{id, tipo, pessoa, data, quando, estado, total, feitos, atrasados, meus, criado_em, proximo:{chave,nome,vence_em,pessoas}|null}]}`; `jornada_ver(p_id)` → `{status, jornada: a da lista + {passos:[{chave, nome, detalhe, fase, pessoas, vence_em, atrasado, feito, feito_em, feito_por, automatico, nota, href, dados, posso}]}}`; [P] `jornada_passo(p {id, passo, feito, nota})` → `{status, estado, feitos, total}`; [P] `jornada_cancelar(p_id)`.

**Saída (E14).** Agora, ou no fim do dia marcado. Encerra as sessões do portal e dos conectores, os avisos no aparelho e o link da agenda; revoga todos os acessos, inclusive o que vinha de grupo; cancela os pedidos dela; marca as senhas do cofre que conhecia; lista os bens. Sistemas, agentes, etapas e liderados ganham um passo de "passar adiante", e a jornada não conclui com algo sem dono: marcar "sistemas", "agentes", "liderados", "revogar" ou "conta" antes da hora devolve `invalido` em `feito`, com o que falta. O aviso vai só a quem tem passo, sem o motivo. Quando a ficha muda por fora (o DP escreve Desligado na tela antiga), a saída acontece do mesmo jeito e a jornada se abre sozinha. Saída já feita não se cancela (`encerrado`); para voltar atrás, mude a ficha.

### Contas

- `contas_lista()` (admin e DP) → `{status, contas:[{conta, email, nome, papel, papeis:[{papel, via}], pessoa:pessoa|null, ultima_entrada, bloqueada, bloqueio:{motivo, em, por}|null, sessoes:n}]}`. `via`: `conta` ou o nome do grupo.
- [P][C] `conta_bloquear(p {conta, bloquear, motivo})` → `{status, bloqueada}` e [P] `conta_sessoes_encerrar(p {conta, motivo})` → `{status, encerradas:n}`. Admin e DP; conta de admin, só admin. Ninguém bloqueia a si mesmo (`proprio`) nem o último admin (`ultimo_admin`). As duas exigem motivo e deixam registro.
- [P][C] `convite_criar(p {registro, email})` → `{status, id, link, vence_em}`: o token só aparece no link, uma vez. `convites_lista()` → `{status, convites:[{id, pessoa, email, criado_por, criado_em, vence_em, situacao:'aberto'|'usado'|'vencido'|'cancelado'}]}`; [P] `convite_cancelar(p_id)`.
- `convite_ler(p_token)` (sem login) → `{status:'ok', nome, email, vence_em}`, com o e-mail mascarado (`m***@dominio`), ou `invalido`, `vencido`, `usado`, `cancelado`. [P] `convite_aceitar(p_token)` (com login) → `{status:'ok', registro}`, os mesmos erros, mais `outro_email` e `ja_vinculada`.
- `conta_situacao()` → `{status:'ok'|'sem_ficha'|'conta_bloqueada', pedido:{nome, mensagem, em}|null, recusa:{motivo, em}|null, contatos:[pessoa]}`: o que dizer a quem entrou sem ficha. [P] `conta_pedir_vinculo(p {nome, mensagem})`.
- `contas_pendentes()` → `{status, contas:[{conta, email, nome, mensagem, criada_em, pediu_em, sugestoes:[pessoa]}]}`; [P][C] `conta_vincular(p {conta, registro})`; [P] `conta_recusar(p {conta, motivo})`.
- `sessoes_minhas()` → `{status, sessoes:[{id, aparelho, ip, criada_em, vista_em, atual, segunda_etapa, conector}], nivel:{exigido, ok}}`; [P] `sessao_encerrar(p_id)`: cada pessoa, só as suas. O token já emitido vale até expirar (até 1 h).
- `sessao_nivel_ok(p_minutos default 15)` → booleano (conector: sempre falso); [P] `seguranca_salvar(p {exigir_aal2, aal2_minutos})`, só admin e só de uma sessão com a segunda etapa.


### Rotina (nenhuma pessoa chama)

`acessos_vencer()`, `pedidos_escalar()`, `jornadas_rotina()`, juntas em `rotina_acessos()`.

### Provisão (só `service_role`)

A provisão tem três formas, e a tela sempre diz qual:

- `grupo`, `link`: automática; conceder é pôr a pessoa no grupo, ou só dizer o endereço.
- `google`, `github`: por função de borda, quando a credencial existir. As tarefas aparecem desde o começo, então uma pessoa também pode fazer à mão: vale quem terminar primeiro.
- `manual`: a concessão vira tarefas com dono e prazo; o acesso só fica `ativo` quando alguém marca a última. Para retirar, a mesma coisa ao contrário: `retirando` até alguém confirmar.

`provisao_proximas(p {limite, acesso_id, ensaio})` → `{status, itens:[{acesso_id, operacao:'conceder'|'retirar', chave, tentativa, provisao:'google'|'github', cfg, nivel, vence_em, pessoa:{registro,nome}, contas:{google,github}, item:{id,nome,url}}]}`. Pega o que está em `preparando`, o que mudou de nível ou de prazo num acesso ativo (também `conceder`: a operação precisa ser idempotente no provedor) e o que está em `retirando`. Reserva por 5 minutos, com `for update skip locked`; `ensaio:true` só lê. A chave muda com a operação, o nível, o prazo e a cada nova concessão do mesmo acesso.

`provisao_registrar(p {acesso_id, operacao, chave, tentativa, resultado:'feito'|'convite'|'repetir'|'manual', codigo, detalhe, referencia, tarefas:[texto], proxima_em})` → `{status:'ok'|'superada'|'nao_encontrado'|'invalido', situacao, repetido}`. `feito` ativa ou fecha a retirada; `convite` continua em `preparando` e volta em `proxima_em`; `repetir` volta em `proxima_em`; `manual` grava as tarefas e avisa quem atende. Idempotente por chave, tentativa e resultado; chave velha responde `superada`.

## O que muda no que já existia

- **Seis funções trocadas** (mesmo nome, mesma forma): `conta_ativa`, `portal_registro_atual` e `papeis_atuais` passam a negar conta bloqueada e conector cortado; `pessoal_solicitacao_decidir` devolve `usar_fluxo` em pedido com etapas; `tg_card_solicitacao` faz o cartão do pedido novo; `reporte_sou_lider` dá a mesma resposta sem conferir a equipe inteira (custava 40 ms por visita).
- **Pedido da biometria sem protocolo**: a função do LABBIO gravava o pedido sem ele. A parte 2 dá protocolo aos que já existem e aos próximos.
- **`itens_de_acesso` direto na tabela**: a tela antiga segue mudando nome, categoria, ordem e ativo; dono, sensibilidade, níveis, prazos e caminho, só por `sistema_salvar`.
- **Acesso de quem já saiu**: se ainda consta ativo, vira `retirando` ao aplicar a parte 3. Aparece na Caixa de quem cuida do sistema.

## Testes

`bash db/testes/3.0.0_rodar.sh BANCO_BASE`, com o banco-base na cadeia até a 2.43.0, num PostgreSQL 16 local. Aplica as partes 1 a 7 duas vezes e roda cada arquivo numa cópia limpa: `t1` pedidos, `t2` acessos e provisão, `t3` pessoas, contas e saída, `t4` Caixa, portas antigas, RLS e a parte 8, `t5` duas pessoas ao mesmo tempo e a carga, `t6` biometria, `t7` a volta. No navegador, com o stub: `node testes/acessos-dominio.mjs`.

## Conferir antes de publicar

Nada disto foi conferido em produção. Os itens com consulta são só leitura.

- **Confirmação de e-mail ligada no Supabase** (Authentication, Sign In / Providers, Email, "Confirm email"). O gatilho `fn_novo_usuario`, que já está em produção, liga a conta nova à ficha pelo e-mail na hora do cadastro, antes da confirmação. Com ela desligada, quem se cadastrar com o e-mail de outra pessoa entra como ela.
- **Cópia de segurança** do banco no dia, e a saída desta consulta guardada fora do banco (é o passo 3 da volta):

```sql
select pg_get_functiondef(oid) || ';' from pg_proc where pronamespace = 'public'::regnamespace
   and proname in ('conta_ativa', 'papeis_atuais', 'portal_registro_atual', 'pessoal_solicitacao_decidir', 'tg_card_solicitacao', 'reporte_sou_lider');
```

- **Ordem**: partes 1 a 7 numa janela só, na ordem, porque o gatilho da parte 3 chama funções das partes 4, 5 e 6. A parte 8 não vai junto: só com as telas novas no ar.
- **As funções enxergam o Auth**: os três resultados têm de ser verdadeiros. Sem o primeiro, bloquear e sair continuam negando tudo no banco, mas a sessão aberta não é encerrada, e `conta_sessoes_encerrar` responde `indisponivel`.

```sql
select has_table_privilege('postgres', 'auth.sessions', 'select, delete') as sessoes, has_table_privilege('postgres', 'auth.users', 'select') as contas,
       exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'sessions' and column_name = 'oauth_client_id') as conector;
```

- **`pg_cron` ligado**, e a tarefa agendada depois da parte 7: `select jobname, schedule, active from cron.job where jobname = 'soma-acessos';`. Sem ele nada vence, nada escala e a saída marcada não acontece.
- **Gente para decidir**: pelo menos dois admins com ficha e duas pessoas no DP. Sistema crítico pede duas pessoas diferentes, e a conta técnica sem ficha não confirma.

```sql
select papel, count(*) from perfis p join membros m on m.registro = p.registro and m.status in ('Ativo', 'Em pausa / avaliação') where papel in ('admin', 'pessoal') group by 1;
select count(*) as sem_gestor from membros where status = 'Ativo' and gestor_registro is null;
```

- **O que vai aparecer na Caixa no primeiro dia**: acessos ativos de quem saiu (viram retirada) e pedidos abertos à antiga (vão ao DP).

```sql
select m.nome, i.nome from acessos_concedidos a join membros m on m.registro = a.registro join itens_de_acesso i on i.id = a.item_id where a.ativo and m.status in ('Desligado', 'Egresso');
select count(*) from portal_solicitacoes where status in ('aberta', 'em_analise');
```

- **Donos**: todo sistema com pessoa dona, e os restritos e críticos também com grupo. Depois da parte 1 todos entram como `interno` e sem dono: classifique antes de abrir para a equipe. Os sem dono aparecem na Caixa do admin.
- **Segunda etapa do login**: o interruptor nasce desligado. Ligue depois que admin e DP tiverem cadastrado a deles.
- **Provisão Google e GitHub**: nenhuma função de borda existe ainda. Deixe `provisao` em `manual` até ela existir; com `google` ou `github`, as tarefas aparecem do mesmo jeito, para uma pessoa fazer.

## Plano de volta

As partes 1 a 7 só acrescentam: as telas antigas funcionam com elas no banco. Volte um passo por vez e pare no primeiro que resolver. O `t7` ensaia os passos 2 e 3 e depois reaplica tudo.

**1. As telas.** Publique a versão anterior do site. Se a parte 8 ainda não entrou, acabou aqui.

**2. As portas**, se a parte 8 entrou:

```sql
grant insert, update, delete on public.acessos_concedidos, public.portal_solicitacoes to authenticated;
delete from public.migracoes where id = '3.0.0_8_fechar_portas';
```

**3. Os gatilhos e as funções trocadas**, só se o banco estiver recusando o que a tela antiga precisa fazer. Antes, veja quem volta a entrar (`select * from contas_bloqueadas`, `select nome, conector from agentes_ia where situacao <> 'ativo'`): sem as funções da 3.0, conta bloqueada e conector cortado voltam. Rode numa transação:

```sql
do $$
declare x text;
begin
  if to_regclass('cron.job') is not null then execute 'select cron.unschedule(''soma-acessos'')'; end if;
  foreach x in array array['acessos_concedidos.acesso_anotar', 'acessos_concedidos.acesso_saiu_da_revisao', 'acessos_concedidos.acesso_sincronizar', 'grupo_papeis.so_gente', 'itens_de_acesso.aa_sistema_guardar', 'itens_de_acesso.sistema_completar',
    'labbio_pedidos.labbio_pedido_humano', 'labbio_revogacoes.labbio_revogacao_fecha', 'membros.membro_acessos', 'membros.membro_so_gente', 'perfis.so_gente', 'portal_solicitacoes.pedido_encerrou', 'portal_solicitacoes.pedido_guardar'] loop
    execute format('drop trigger if exists %I on public.%I', split_part(x, '.', 2), split_part(x, '.', 1));
  end loop;
end $$;
alter table public.acessos_concedidos drop constraint if exists acessos_concedidos_situacao_ck, alter column situacao drop not null, alter column origem drop not null;
-- aqui, cole a saída que foi guardada antes de publicar
delete from public.migracoes where id like '3.0.0\_%';
```

O que fica para olhar à mão: pedidos aprovados na 3.0 e ainda não liberados (`select protocolo, titulo from portal_solicitacoes where servico is not null and status = 'aprovada'`), que a tela antiga mostra como prontos; e o que estava `retirando`, que ela mostra como revogado sem que alguém tenha tirado de verdade.

**4. Os dados.** As tabelas e colunas novas podem ficar: ninguém as lê. Não apague: guardam quem aprovou o quê. Para avançar de novo, corrija e reaplique as partes 1 a 7; o que a tela antiga gravou no intervalo ganha a situação certa. Restaurar a cópia de segurança é o último recurso, porque perde tudo o que foi escrito depois dela.
