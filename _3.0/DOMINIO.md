# Domínio de identidade, acessos e pedidos (3.0.0)

O contrato entre banco, stub e telas. Os nomes e as formas abaixo valem para os três. O banco é PostgreSQL/Supabase; toda escrita passa por função `security definer` que confere `conta_ativa()` e o papel; toda função devolve `jsonb` com `status` (`ok` ou o motivo).

## O que já existe e fica

`membros` (a ficha; `grupos text[]`, `gestor_registro`), `perfis` (a conta), `grupos` com hierarquia, `grupo_acessos`, `grupo_papeis`, `itens_de_acesso`, `acessos_concedidos`, `portal_solicitacoes`, `atividades` (o cartão nascido do pedido), `notificar(...)`, `auditoria`, `cofre_*`, `labbio_pedidos`, `conector_atual()`. As funções `portal_abrir_solicitacao`, `portal_cancelar_solicitacao` e `pessoal_solicitacao_decidir` continuam funcionando; a 3.0 passa por cima delas ou as chama.

## O que entra

| Objeto | Para quê |
|---|---|
| `itens_de_acesso` + colunas | vira o **sistema**: `tipo` (sistema, repositorio, pasta, local, documento, conta), `descricao`, `url`, `icone`, `dono_registro`, `dono_grupo_id`, `sensibilidade` (aberto, interno, restrito, critico), `niveis` (`[{chave,nome,descricao}]`), `prazo_padrao_dias`, `prazo_maximo_dias`, `fluxo_id`, `provisao` (manual, grupo, google, github, link), `provisao_cfg`, `instrucoes` |
| `fluxos_aprovacao` | `nome`, `descricao`, `etapas` (`[{chave,nome,quem:{tipo,valor},regra,sla_horas,se}]`), `versao`, `ativo`. `quem.tipo`: `gestor`, `dono`, `papel`, `grupo`, `pessoa`. `regra`: `um` ou `todos`. `se`: condição opcional por sensibilidade, nível ou prazo |
| `servicos_catalogo` | o que se pode pedir: `chave`, `nome`, `grupo`, `resumo`, `campos` (o formulário), `fluxo_id`, `prazo_tipico_horas`, `icone`, `ordem`, `ativo`, `rota` (quando o serviço é uma tela própria) |
| `portal_solicitacoes` + colunas | `servico`, `item_id`, `nivel`, `dias`, `para_registro` (pedir para outra pessoa), `fluxo` (foto do fluxo no envio), `etapa_atual`, `vence_em` (prazo da etapa), `atendente`, `concluida_em` |
| `solicitacao_etapas` | uma linha por etapa: `ordem`, `chave`, `nome`, `aprovadores int[]`, `regra`, `estado` (`espera`, `aberta`, `aprovada`, `recusada`, `pulada`), `decidida_por`, `decidida_em`, `nota`, `vence_em` |
| `solicitacao_eventos` | a linha do tempo, só de acrescentar: `tipo` (criou, aprovou, recusou, pediu_info, respondeu, comentou, assumiu, encaminhou, cobrou, concedeu, falhou, cancelou, venceu), `autor`, `texto`, `dados`, `criado_em` |
| `acessos_concedidos` + colunas | `nivel`, `vence_em`, `origem` (pedido, grupo, perfil, direto), `solicitacao_id`, `situacao` (preparando, ativo, suspenso, revogado, vencido), `revisado_em`, `motivo_fim` |
| `perfis_de_acesso`, `perfil_itens` | o que um grupo ou cargo dá de saída |
| `revisoes_acesso`, `revisao_itens` | a conferência periódica: o dono confirma ou retira cada acesso |
| `contas_externas` | a identidade da pessoa em cada provedor: `google`, `github`, `drive`… |
| `jornadas`, `jornada_passos` | entrada, mudança e saída, com responsável e prazo por passo |
| `convites_conta` | convite para criar conta: hash do token, e-mail, `registro`, validade, uso |
| `agentes_ia` | identidade que não é gente: nome, dono, para que serve, escopos, situação, último uso, validade. Lê os conectores OAuth da 2.43.0 |

## Funções (nome, entrada, saída)

Pessoa em toda resposta: `{registro, nome, cargo, foto_url}`.

**Caixa**
- `caixa_minha()` → `{status, itens:[{id, tipo, verbo, titulo, detalhe, de:pessoa|null, desde, vence_em, atrasado, href, acao:{tipo:'decidir', solicitacao_id, etapa}|null, peso}]}`. `tipo`: `pedido`, `concessao`, `tarefa`, `revisao_arquivo`, `revisao_acesso`, `evento`, `aacc`, `cofre`, `treinamento`, `patrimonio`, `reporte`, `recadastro`, `termo`, `jornada`, `acesso_vencendo`.
- `caixa_resolvidos(p_limite)` → o mesmo formato, com `resolvido_em` e `resultado`.

**Pedidos**
- `servicos_lista()` → `{status, servicos:[...]}` só o que a pessoa pode pedir.
- `pedido_previa(p {servico, item_id, nivel, dias, para_registro})` → `{status, etapas:[{nome, pessoas:[pessoa], sla_horas}], prazo_tipico_horas, automatico, avisos:[texto], ja_tem:{nivel,vence_em}|null}`.
- `pedido_abrir(p {servico, item_id, nivel, dias, motivo, dados, para_registro})` → `{status, protocolo, id}`.
- `pedido_ver(p_protocolo)` → `{status, pedido:{id, protocolo, servico, titulo, estado, item, nivel, dias, motivo, dados, de:pessoa, para:pessoa, criado_em, vence_em, atendente, etapas:[...], eventos:[...], concessao:{situacao, tarefas:[{texto, feito}], vence_em}|null, posso:{decidir, comentar, cancelar, cobrar, assumir, conceder}, contexto:{acessos_atuais:[...], perfis:[...], outros_do_grupo:n, alertas:[texto]}}}`. `contexto` só vai para quem decide.
- `pedidos_meus(p_estado)` / `pedidos_atendimento(p {estado, atendente, servico, busca})` → `{status, pedidos:[resumo], contagem:{...}}`.
- `pedido_decidir(p {id, etapa, decisao:'aprovar'|'recusar'|'pedir_info'|'encaminhar', nota, nivel, dias, para})` → `{status, estado, proxima:{nome,pessoas}|null}`. Quem decide pode reduzir nível e prazo, nunca aumentar. Recusar e pedir informação exigem nota. Ninguém decide o próprio pedido, salvo admin.
- `pedido_responder(p {id, texto})`, `pedido_comentar`, `pedido_cancelar(p_id)`, `pedido_cobrar(p_id)` (uma vez a cada 24 h), `pedido_assumir(p_id)`.
- `pedido_conceder(p {id, tarefas, nota})` → fecha a parte manual da concessão e ativa o acesso.
- `fluxos_lista()`, `fluxo_salvar(p)`, `servico_salvar(p)`.

**Acessos**
- `acessos_meus()` → `{status, acessos:[{id, item, nivel, situacao, origem, origem_nome, desde, vence_em, url}], pelo_grupo:[...]}`.
- `acessos_da_pessoa(p_registro)`, `sistemas_lista()`, `sistema_ver(p_chave)` → `{item, dono, pessoas:[...], pedidos_abertos, proximos_vencimentos, historico}`, `sistema_salvar(p)`.
- `acesso_conceder(p {registro, item_id, nivel, dias, motivo})`, `acesso_revogar(p {id, motivo})`, `acesso_renovar(p {id, dias, motivo})`, `acessos_exportar()`.
- `revisoes_lista()`, `revisao_abrir(p)`, `revisao_ver(p_id)`, `revisao_decidir(p {id, itens:[{acesso_id, decisao, nota}]})`.
- `agentes_lista()`, `agente_salvar(p)`, `agente_situacao(p {id, situacao, motivo})`.
- `registro_buscar(p {texto, tipo, pessoa, de, ate, antes_de})` → a auditoria legível, paginada.

**Pessoas e contas**
- `diretorio(p {busca, grupo, situacao})`, `pessoa_ver(p_registro)`.
- `convite_criar(p {registro, email})` → `{status, link}` (o token só aparece aqui), `convite_ler(p_token)` (anon), `convite_aceitar(p_token)` (autenticado; liga a conta à ficha).
- `contas_pendentes()`: contas criadas sem ficha; `conta_vincular(p {conta, registro})`.
- `jornada_abrir(p {tipo, registro, data})`, `jornadas_lista()`, `jornada_ver(p_id)`, `jornada_passo(p {id, passo, feito, nota})`. A **saída** revoga todos os acessos, encerra sessões de conector, marca as senhas do cofre que a pessoa conhecia e lista os bens a devolver.

**Rotina** (cron, sem tela): `acessos_vencer()` (avisa 7 e 1 dia antes; encerra no dia), `pedidos_escalar()` (etapa vencida avisa quem decide e, passado o dobro do prazo, o próximo da linha).

## Provisão

A provisão tem três formas, e a tela sempre diz qual:

- `grupo`: automática; conceder é pôr a pessoa no grupo.
- `google`, `github`: por função de borda, quando a credencial existir. Até lá, cai em `manual` com a lista de passos preenchida.
- `manual`: a concessão vira tarefas com dono e prazo; o acesso só fica `ativo` quando alguém marca como feito.
