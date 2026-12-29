/* ============================================================
   MÓDULO · NOTAS DE VERSÃO, e os bugs e sugestões da equipe
   Carregado sob demanda em #/versoes. A porta de entrada é o rodapé
   (a versão escrita nele, "Notas de versão" e "Bugs e sugestões").

   Rotas:
     #/versoes                           as notas, da versão mais nova à mais antiga
     #/versoes/<x.y.z>                   uma versão em foco (a versão de um relato leva aqui)
     #/versoes/comentarios               bugs e sugestões: os relatos, com voto e andamento
     #/versoes/comentarios/bug|sugestao  relatar, com o tipo já escolhido
     #/versoes/comentarios/<n>           um relato (BUG-12, SUG-13)

   A numeração é major.minor.patch desde a 2.17.0 (README, "Versões"):
   o patch sobe quando a versão só corrige, o minor quando acrescenta, o
   major quando algo deixa de funcionar como antes. As versões de antes
   ganharam o número pela regra N.p = 2.(N-16).p: a 32.0 é a 2.16.0.

   As notas moram aqui, no código, porque descrevem o código: quem sobe
   a VERSAO na casca acrescenta a entrada nova no alto de NOTAS_VERSAO,
   no mesmo commit. Os relatos moram no banco (soma_feedback, 2.17.0):
   todo mundo lê todos (é assim que o mesmo bug não é relatado cinco
   vezes); relata, vota e comenta quem tem registro; o andamento é de
   admin, e o autor e quem votou são avisados.
   ============================================================ */

/* A entrada mais nova fica em cima. "antes" é o número da numeração
   antiga; os itens são [tipo, texto em Markdown]. O que é novo (uma tela,
   um módulo, um recurso) vai no minor (2.19.0); os patches (2.19.1,
   2.19.2) só têm melhorias e correções. */
const NOTAS_VERSAO = [
  { v:'3.3.0', data:'2026-12-29', titulo:'Evento com escalas', itens:[
    ['novo', '**Evento com escalas** na agenda, para feiras, mostras e estandes: escolha o predefinido em [#/agenda/novo](#/agenda/novo) e informe os dias, os horários e quantas pessoas cada estande, sala ou grupo precisa, inclusive de um projeto.'],
    ['novo', 'A **escala** mostra, hora a hora, quem está, onde falta alguém e onde não há ninguém. Clique ou arraste para escolher horários e confirme a sua presença ou a de um colega.'],
    ['novo', 'Ao confirmar um colega, a lista começa por quem está livre na agenda compartilhada e completa o que falta.'],
    ['novo', 'Cada pessoa recebe **um e-mail com os horários confirmados**, com as mudanças seguidas reunidas num só.'],
    ['novo', '**Registrar participação**, na escala, abre o registro do evento já preenchido com as pessoas e as horas de cada uma.'],
    ['aviso', 'Precisa da `db/3.3.0_evento_com_escalas.sql` e da nova publicação da função `notificar-email`.'],
  ] },
  { v:'3.2.2', data:'2026-12-29', titulo:'Registro automático do assistente', itens:[
    ['melhoria', 'O assistente conectado ao SOMA entra sozinho em **Agentes registrados** ([#/acessos/agentes](#/acessos/agentes)), no nome de quem conectou, para uso geral e com as permissões que a pessoa tem. Conectar de novo renova o prazo.'],
    ['melhoria', 'Revogar um assistente o desconecta na hora.'],
    ['aviso', 'Precisa da `db/3.2.2_registro_automatico_do_conector.sql`.'],
  ] },
  { v:'3.2.1', data:'2026-12-29', titulo:'Presença no LABBIO pelo assistente', itens:[
    ['novo', 'O assistente responde **quem está no LABBIO agora**, pelos check-ins das últimas 4 horas, e **quem planeja ir**, pelos intervalos marcados em Presença e pelos confirmados nos eventos com sala.'],
    ['novo', '**Acessos, Agentes** ([#/acessos/agentes](#/acessos/agentes)), agora no menu de todo membro, mostra o que a integração faz, o que não faz, como conectar cada assistente (Claude e Duet, ChatGPT e Dot, Muse e outros) e em quais canais ele conversa, como o Muse no WhatsApp e o Dot no Slack.'],
    ['correcao', 'Os trackers não ampliam mais com a pinça, que tirava o desenho do lugar.'],
    ['aviso', 'Precisa da nova publicação da função `mcp`. Sem migração.'],
  ] },
  { v:'3.2.0', data:'2026-12-28', titulo:'Conector de IA único', itens:[
    ['novo', '**Trackers**: eventos, prazos, checklists e solicitações aparecem desenhados na conversa com o assistente, com contagem, itens que se marcam e resposta ao convite.'],
    ['novo', 'Pelo assistente, todo membro **abre e acompanha solicitações** e **cria treinamentos**, que seguem para a revisão de quem gere os treinamentos.'],
    ['novo', 'Quem tem liderados **preenche o reporte semanal** **e envia**, com sinalização, depois de confirmar pela conversa cada pessoa sinalizada.'],
    ['novo', 'O assistente **escreve histórias e reportagens** para o feed, com as fontes. O texto entra na mesa editorial, e quem publica é ela.'],
    ['novo', '**Avisos do SOMA pelo assistente**, para a maioria das notificações, e um **resumo** diário ou semanal para quem ligar. No ChatGPT chegam sozinhos; nos outros, junto da próxima resposta.'],
    ['novo', '**Modo só leitura** por assistente, na conexão ou em Conta, Segurança.'],
    ['novo', 'A conexão de um assistente vale **60 dias**, com aviso uma semana antes, e cai na hora quando a pessoa sai da equipe ou tem a conta bloqueada.'],
    ['novo', 'Quem entra no Studio consulta o **cronograma de publicações** e registra ideias.'],
    ['novo', 'Cada membro consulta os **próprios check-ins** dos últimos 60 dias e a sequência, e **justifica ausência em reunião geral** pela conversa.'],
    ['novo', 'O assistente de quem está no NRO_LEADERSHIP deixa **rascunhos de e-mail na Caixa**. O envio é confirmado pela pessoa, no SOMA.'],
    ['melhoria', 'O SOMA passa a ter **um conector só**, com um endereço. Pelo assistente, atividades mudam só na descrição e no status, e saem as ações de excluir, cancelar evento, ausências, marcos, status do dia e placar. No portal, tudo continua.'],
    ['melhoria', 'Pelo assistente, eventos são criados só nos **próximos 30 dias**. No portal, nada muda.'],
    ['aviso', 'Precisa das migrações `db/3.2.0_1` a `_5` e da nova publicação das funções `mcp` e `notificar-email`.'],
  ] },
  { v:'3.1.0', data:'2026-12-28', titulo:'Skill de IA da marca', itens:[
    ['novo', '**Skill de IA**, em Marca: ensina a marca ao Claude, ao ChatGPT e a outros assistentes, com login no SOMA. Quem tem acesso ao Studio cria publicações, documentos, apresentações e vídeos; todo membro ativo busca fotos, revisa layout e cuida da agenda pela conversa.'],
  ] },
  { v:'3.0.0', data:'2026-12-28', titulo:'Portal novo, acompanhamento e reuniões gerais', itens:[
    ['novo', '**Início** com avisos no alto e as suas pendências logo abaixo: aprovações, atividades, eventos e solicitações em blocos que mudam de tamanho conforme o que pede atenção.'],
    ['novo', '**Caixa**: tudo o que espera uma decisão ou uma ação sua num lugar só, com aprovação ali mesmo.'],
    ['novo', '**Solicitações**: um catálogo de serviços e sistemas. Antes do envio, aparecem as etapas, quem decide e o prazo típico; depois, onde está e com quem.'],
    ['novo', '**Acessos**: o que cada pessoa alcança, de onde veio, quem aprovou e quando vence, com renovação, revisão periódica e registro de tudo.'],
    ['novo', '**Diretório Ativo**: solicitação de entrada em grupos, com aprovação dos gestores, e a ligação de cada grupo com pastas do Drive e repositórios do GitHub. A inclusão pode ser automática: toda a equipe, gestores, por cargo ou por departamento.'],
    ['novo', '**Entrada única**: um só endereço para entrar, criar a conta e trocar a senha, com volta para a mesma tela. *Sair* encerra só o aparelho em uso.'],
    ['novo', '**Acompanhamento**: o reporte de liderança, a PCM, a PERMA, o recadastro e o inventário num lugar só, em galeria. Toda a equipe vê as cinco, ativas ou não; a que não é da pessoa fica clara e diz a quem serve. Inativa, a ferramenta não avisa nem cobra, mas abre e recebe resposta. O Depto. de Pessoal e quem administra o portal ativam, agendam, reagendam, enviam link separado e dispensam dentro de cada uma. O endereço antigo do reporte continua abrindo.'],
    ['novo', '**PCM**: pesquisa mensal curta sobre a equipe, a gestão e a última reunião geral, em três partes. Quem lidera vê o próprio resultado e o dos gestores abaixo, sem nomes e só com três respostas ou mais.'],
    ['novo', '**PERMA**: pesquisa semestral de bem-estar, com o resultado da equipe aberto a todos.'],
    ['novo', '**Reuniões gerais** por ano, com um bloco para cada uma das dez: data, situação, pauta, observações, respostas do convite e a apresentação no Canva. A confirmação vai até duas semanas antes, a presença é pelo QR da reunião e a falta se justifica pelo portal.'],
    ['novo', '**Ocorrências**: cada uma com motivo, validade e contestação. Duas em 60 dias abrem um processo, com defesa, decisão e recurso.'],
    ['novo', '**Progresso**, na página de cada pessoa: presença, agenda, atividades, documentos, GitHub e uso do SOMA, com metas. Cada dia do calendário mostra os check-ins e se o horário estava reservado. Veem a própria pessoa, a gestão dela e o Depto. de Pessoal.'],
    ['novo', 'O calendário da equipe marca **ponto facultativo** e dia **perto de feriado**, e mostra a reunião geral prevista. A agenda avisa ao marcar um evento ou uma reunião geral num dia não recomendado.'],
    ['novo', '**E-mails automáticos** do reporte, da PCM, da PERMA e do recadastro, em nome do Departamento de Pessoal. Cada ferramenta mostra os seus e envia um exemplo. O envio começa desligado e se liga na gestão dela.'],
    ['melhoria', 'Menu lateral em três blocos (Meu dia, Equipe e Gestão), busca com `/` em qualquer tela e a mesma linguagem visual em todas as páginas, no tema claro e no escuro.'],
    ['melhoria', 'Atividades, agenda, pessoas, projetos, treinamentos, recursos, marca, reporte, seleção, relações institucionais, LABBIO, quiz, sala e quiosque foram refeitos. Os endereços antigos continuam abrindo.'],
    ['melhoria', 'O reporte semanal passa a ser de toda pessoa com pelo menos um liderado. O prazo, o início e o fim se configuram, e cada semana pode ser desativada sozinha.'],
    ['melhoria', 'O recadastro pode se repetir pelo tempo de equipe, além das campanhas com data marcada.'],
    ['melhoria', 'Nas sequências de check-in, o ponto facultativo e o dia perto de feriado são de tolerância: o check-in conta, a falta não quebra. A semana com um desses dias também não quebra. O Progresso conta como o placar.'],
    ['melhoria', 'Textos mais curtos e o mesmo nome em todas as telas: *solicitação*, *quadro de atividades*, *salvar*. A explicação que faz falta fica no (i) ao lado do título.'],
    ['melhoria', 'O zoom por pinça funciona em todas as telas do celular.'],
    ['correcao', 'Os PDF e as planilhas de **Relatórios** e a lista de e-mails de candidatos voltam a sair.'],
    ['aviso', 'Precisa das migrações `db/3.0.0_*`, na ordem de `_3.0/PASSAGEM.md`, depois da 2.42.0, e em seguida das `db/3.1.0_*`, de 1 a 6, e das três `db/3.1.1_*`, que são desta mesma versão. Exige ainda os passos 3 e 4 da parte 9 de `_3.0/SSO.md` e a função `notificar-email` publicada de novo.']
  ]},
  { v:'2.42.0', data:'2026-12-16', titulo:'Boas festas no quadro de avisos', itens:[
    ['novo', 'Layout **Boas festas** no quadro de avisos: uma árvore feita de rede neural, com os nós piscando, sinais correndo pelas ligações e neve de pontos de sinal. A banda fica escura também no tema claro, e com movimento reduzido a arte fica parada. *palavra* no título sai em Synapse.'],
    ['novo', 'O aviso de boas festas de 2026 já está no ar, até 6 de janeiro.'],
    ['aviso', 'Precisa da migração `db/2.42.0_aviso_festas.sql`, depois da 2.41.0.']
  ]},
  { v:'2.41.0', data:'2026-12-16', titulo:'Suspender o reporte nas férias', itens:[
    ['novo', '**Suspender o reporte semanal**: em Reporte semanal › Configurar ciclo, o admin escolhe *De* e, se quiser, *Até*. Nas semanas suspensas não sai o aviso de reporte disponível, não há cobrança nem tela obrigatória, e o ciclo já nasce fechado. Sem *Até*, fica suspenso até alguém retomar; para retomar, apague *De*.'],
    ['melhoria', 'A tela do reporte avisa quando a semana está suspensa. Um ciclo que já estava aberto continua aceitando envio para quem quiser.'],
    ['aviso', 'Precisa da migração `db/2.41.0_reporte_suspenso.sql`, depois da 2.40.0.']
  ]},
  { v:'2.40.0', data:'2026-12-16', titulo:'Pílulas das funções novas e e-mails de fim de ano', itens:[
    ['novo', '**Onze pílulas novas** em Administração › E-mails › Pílulas de conhecimento, sobre o que chegou desde setembro: patrimônio, movimentação com manifesto, campanhas de inventário, aproveitamento de AACC, trabalhos, galeria de fotos, capas do LinkedIn, artes prontas no Studio, avisos no celular, grupos convidados na agenda e os avisos do NRO Docs. Elas entram no fim da série; *Programar série* as coloca na fila.'],
    ['novo', '**Datas comemorativas**: e-mails que saem uma vez por ano, na data, fora da série. Já vêm o **Natal** (24/12, 9h) e o **Ano Novo** (31/12, 10h), assinados pela Leadership para a equipe toda. *Programar as datas do ano* põe na fila, com um clique, as datas que ainda não têm envio, e a tela avisa quando uma data está a menos de 30 dias sem envio. No texto, `{{ano}}` e `{{ano_seguinte}}` viram o ano da data do envio.'],
    ['melhoria', 'A data no cabeçalho de um e-mail programado passa a ser a **do envio**, e não a do dia em que foi programado.'],
    ['melhoria', 'A fila de envio mostra também o que espera nas filas do **patrimônio** e do **NRO Docs**, e *Rodar a fila agora* conta o que saiu delas, do LABBIO e do boletim. A dica de programar diz a verdade: a fila passa a cada minuto, não a cada cinco.'],
    ['correcao', 'Os e-mails do **patrimônio** não saíam: a função `notificar-email` em produção era de antes da 2.32.0. Ela foi publicada de novo, com os quatro arquivos, e os avisos parados foram enviados. As instruções de publicação agora dizem que a função tem quatro arquivos.'],
    ['aviso', 'Precisa da migração `db/2.40.0_emails_datas_e_pilulas.sql`, depois da 2.38.0.']
  ]},
  { v:'2.38.0', data:'2026-12-07', titulo:'E-mails do NRO Docs', itens:[
    ['novo', 'O **NRO Docs** (`docs.neurodynamics.dev`) envia e-mails pelo SOMA: assinatura pendente de Change Order (parecer e aprovação), devolução para Draft, Change Order pronta para o release e release, check-out desfeito pela Qualidade, lock e unlock do branch, ciência de revisão nova e lembretes, revisão periódica, cópias controladas a recolher, Change Request em triagem, prazo de CAPA e autorizações de uso de imagem a vencer ou revogadas.'],
    ['melhoria', 'Remetente **Docs | NeuroDynamics**, na paleta Lúmen da marca (o amarelo), no endereço do cadastro do SOMA. Somente membros ativos (ou em pausa) recebem; o Docs não guarda endereço de e-mail.'],
    ['aviso', 'Requer a migração `db/2.38.0_nrodocs_emails.sql` e a função `notificar-email` publicada de novo. O endereço do Docs nos links vem do segredo `DOCS_URL` (padrão `https://docs.neurodynamics.dev`).']
  ]},
  { v:'2.34.0', data:'2026-12-06', titulo:'Patrimônio: IDs, histórico do bem, manifesto autenticado e campanhas de inventário', itens:[
    ['melhoria', 'A etiqueta passa a se chamar **ID**, e o bem ganha um **registro** próprio (`PAT-0042`), que não muda quando o ID é trocado. O endereço do bem no SOMA é o registro (`#/patrimonio/PAT-0042`); o ID continua abrindo o bem.'],
    ['novo', 'Um bem pode ter **vários IDs**, um em cada peça de um bem de várias peças (gabinete, monitor, fonte), com o nome da parte. Cada ID se troca ou se retira sozinho, com motivo, e o ID retirado ou trocado continua informando, na consulta pública, o que aconteceu.'],
    ['novo', 'O **histórico** do bem virou uma linha do tempo, no SOMA e na consulta pública: cadastro, IDs, danos, manutenções e calibrações (com validade), conferências de inventário, movimentações, mudanças de responsável, transferência de posse, acessórios incluídos ou separados, manutenção e desfazimento. Dá para comentar, em público ou só no SOMA.'],
    ['novo', 'Novas situações do bem: **inativo aguardando manutenção** (volta à operação ao registrar a manutenção) e **desfazimento**, com a forma (descarte, doação, devolução, venda) e o motivo. A coordenação pode **incorporar à equipe** um bem pessoal, com os acessórios.'],
    ['melhoria', 'O **manifesto de movimentação** só existe depois da aprovação final. Ele diz que os bens pertencem exclusivamente à NeuroDynamics, e não à UFMG nem a outra instituição (o que facilita a saída pelas portarias), não tem mais campos de assinatura e é **autenticado em auth.neurodynamics.dev**, que mostra também se a movimentação ainda vale. A prorrogação aprovada emite um manifesto novo e revoga o anterior.'],
    ['melhoria', 'A aprovação não move mais o bem: quem leva **registra a saída** no SOMA e, na volta, o retorno. Movimentação aprovada sem saída até o prazo expira, e o manifesto é revogado.'],
    ['novo', '**Campanhas de inventário**: a coordenação escolhe os bens (por busca, tipo e local) e quem confere cada um. Quem foi designado recebe um e-mail e **lembretes cada vez mais próximos** até registrar, para cada bem, onde está e o estado de conservação. Bem não encontrado, danificado ou inoperante avisa a coordenação; a campanha atrasada também.'],
    ['melhoria', 'O e-mail do patrimônio ganhou a paleta própria do módulo, da marca.'],
    ['aviso', 'Precisa da migração `db/2.34.0_patrimonio_ids_historico_campanhas.sql`, depois da 2.33.0, do site do repositório Patrimônio e do Authenticator atualizados, e da função `notificar-email` publicada de novo.']
  ]},
  { v:'2.33.0', data:'2026-12-06', titulo:'Patrimônio: etiquetas da Zebra, conjuntos e movimentação com retorno', itens:[
    ['melhoria', 'O cadastro pergunta primeiro o **tipo do bem** (da equipe, pessoal ou em comodato), e só pede o que o tipo exige: bem pessoal tem proprietário (você, outro membro ou alguém de fora) e não pede origem do recurso nem aprovação; comodato pede a organização, o número patrimonial, as instruções de guarda e a devolução (ou prazo indeterminado). A foto é obrigatória: câmera, imagem do dispositivo, imagem colada ou endereço da internet.'],
    ['novo', 'O **código da etiqueta** mudou para uma letra, três números, duas letras e o dígito verificador (`K394TW-9`), sem as letras e os números que se confundem. Um caractere trocado ou dois invertidos não formam outro código válido. Os códigos `ND-000001` continuam valendo.'],
    ['novo', 'A etiqueta se vincula **pelo código escrito nela**: o SOMA diz qual rolo pegar (azul para bem da equipe, amarela para bem pessoal, vermelha para comodato) e confere o código enquanto você digita. Também dá para registrar o item e vincular a etiqueta depois.'],
    ['novo', '**Etiquetas › Gerar lote**: lotes de até 500 etiquetas, no desenho da marca, num arquivo para a **Zebra** (ZPL, em 203 ou 300 dpi). Azul e amarela saem do mesmo arquivo; a vermelha tem o seu. Com o Zebra Browser Print instalado, o lote vai direto para a impressora.'],
    ['novo', '**Conjuntos**: periféricos e acessórios acompanham o item principal. Cada um tem a sua etiqueta, todos ficam no mesmo local e se movimentam juntos.'],
    ['melhoria', 'A **movimentação** é temporária: destino, quem responde por ela (membro ou pessoa de fora) e prazo de até seis meses. Aprovada, o conjunto vai para o destino; no retorno, volta ao local de origem. A prorrogação, de até seis meses, passa pelo responsável pelo item e pela coordenação, como o pedido.'],
    ['novo', 'Cada movimentação tem número e **manifesto** em PDF (botão *Manifesto* na movimentação e no item): o conjunto, o trajeto, as aprovações e os campos de assinatura da saída e do retorno, para acompanhar os itens.'],
    ['melhoria', 'Os **e-mails do patrimônio** trazem o pedido completo (número, conjunto, origem, destino, prazo, quem pediu, quem leva e as aprovações) e o botão certo para cada caso; a aprovação já leva ao manifesto. Quem pediu uma prorrogação recebe a resposta.'],
    ['novo', '**Relatos da consulta**: quem consulta uma etiqueta em `patrimonio.neurodynamics.dev` relata etiqueta comprometida ou item encontrado, e a coordenação recebe e-mail. Para trocar a etiqueta, *Substituir etiqueta* vincula outra, com outro código; a antiga passa a dizer que foi substituída.'],
    ['melhoria', 'Cada item tem **histórico**, **PDF** (o mesmo da consulta pública) e endereço pelo código (`#/patrimonio/K394TW-9`). Na campanha de inventário, confira digitando o código; *Não encontrado* avisa a coordenação, que decide se o item está perdido. O item perdido continua na consulta pública, para quem o achar avisar.'],
    ['correcao', 'O desligamento só pede repasse dos bens da equipe e em comodato (os pessoais aparecem para conferir) e aceita um responsável para todos de uma vez. E-mails do patrimônio que falham passam a contar a tentativa.'],
    ['aviso', 'Precisa da migração `db/2.33.0_patrimonio_etiquetas_e_conjuntos.sql`, depois da 2.32.0, e do site do repositório Patrimônio atualizado.']
  ]},
  { v:'2.32.0', data:'2026-12-05', titulo:'Patrimônio da equipe no SOMA', itens:[
    ['novo', '**Patrimônio**, em SOMA › Patrimônio: registre bens da equipe, bens pessoais e bens em comodato com foto, localização, origem do recurso, responsáveis e referência técnica. Bens da equipe aguardam aprovação; itens pessoais e em comodato entram direto no inventário.'],
    ['novo', 'Gere etiquetas azuis, amarelas e laranjas em 10 × 6 cm ou 2,5 × 1,5 cm, imprima lotes pelo navegador e consulte os itens sem login em `patrimonio.neurodynamics.dev`. A consulta permite contato e relato de identificação comprometida.'],
    ['novo', 'Solicite movimentações com prazo e aprovações, faça campanhas de inventário e sinalize itens perdidos. Ao desligar um membro, transfira os bens sob responsabilidade dele e notifique cada novo responsável por e-mail. Requer `db/2.32.0_patrimonio.sql` e o site do repositório Patrimônio.']
  ]},
  { v:'2.31.1', data:'2026-11-27', titulo:'A agenda segue os grupos e o desligamento', itens:[
    ['melhoria', 'Convidar um **grupo** para um evento agora liga o grupo ao evento: ele aparece na lista de convidados, com as pessoas dele. Num evento que se repete, **quem entrar no grupo** depois passa a ser convidado das próximas ocorrências, e recebe um convite só para a série.'],
    ['melhoria', 'Quem é **desligado** (ou vira egresso) sai dos convites de todos os eventos que ainda vão acontecer, sem e-mail de cancelamento. As reuniões que já passaram ficam como estavam.'],
    ['correcao', 'As novas ocorrências de uma série copiam os convidados do último encontro: uma mudança feita em *este e os seguintes* não some mais nas semanas geradas depois. E quem veio pelo grupo e foi marcado como **opcional** continua opcional ao salvar.'],
    ['aviso', 'Para tirar sozinha uma pessoa que está num grupo convidado, desvincule o grupo antes (as pessoas continuam convidadas). Precisa da migração `db/2.31.1_agenda_grupos.sql`, depois da 28.0.']
  ]},
  { v:'2.31.0', data:'2026-11-11', titulo:'Artes prontas no Studio', itens:[
    ['novo', '**Subir artes prontas**: imagens feitas fora do criador (Figma, Canva, um carrossel já pronto) entram no Studio **como estão**, sem ser redesenhadas, e seguem o caminho de sempre até a aprovação. No topo do Studio, o botão cria a publicação: o plano (nome, data, rede, legenda) e as imagens na mesma janela, e *Salvar e mandar para aprovação* faz tudo de uma vez.'],
    ['novo', 'Na página de uma publicação, *Subir artes prontas* põe a arte que falta, e *Trocar as artes* troca a que já tem (a feita no criador também). A arte nova é uma versão nova: numa publicação aprovada, ela volta para aprovação, como acontece ao editar a arte.'],
    ['melhoria', 'As imagens entram na ordem do nome do arquivo (01, 02… 10) e podem ser reordenadas ou tiradas antes de salvar. PNG ou JPG, até 25 MB cada. O Studio avisa quando os tamanhos não batem (no carrossel do Instagram, todas saem no formato da primeira) e quando passam de 20 imagens.']
  ]},
  { v:'2.27.1', data:'2026-11-04', titulo:'Capas do LinkedIn em inglês, mais nítidas', itens:[
    ['melhoria', 'As **capas do LinkedIn** agora são todas em inglês: 19 capas, 7 com a foto inteira e 12 com a foto e a faixa. As fotos que só tinham versão em português ganharam a sua em inglês.'],
    ['melhoria', 'Os downloads ficaram **mais nítidos**: as capas saem das fotos no tamanho original do banco de imagens, em JPG de alta qualidade, sem borrar o texto.'],
    ['melhoria', 'Os filtros só aparecem quando há o que escolher: com tudo em inglês, sai o de idioma e fica o de estilo.']
  ]},
  { v:'2.27.0', data:'2026-11-04', titulo:'Capas do LinkedIn na Marca', itens:[
    ['novo', '**Marca › Capas do LinkedIn**: 25 capas feitas com as fotos do banco de imagens, cada uma em dois tamanhos: **Perfil**, para o banner do seu perfil, com a logo, e **Página da empresa**, para a capa da página da NeuroDynamics. Filtre por idioma (inglês ou português) e por estilo (a foto inteira com uma frase, como nas grandes marcas, ou a foto com a faixa chapada).'],
    ['melhoria', 'Os arquivos vêm no dobro do tamanho que o LinkedIn pede, para ficarem nítidos, e já baixam com o nome certo. As capas moram no manual da marca (Downloads, LinkedIn), e esta tela lê de lá: capa nova no manual aparece aqui sozinha.']
  ]},
  { v:'2.26.0', data:'2026-11-03', titulo:'O banco de imagens, uma foto de cada vez', itens:[
    ['novo', 'A curadoria agora se chama **Banco de imagens** (Studio › Banco de imagens). A avaliação voltou a mostrar **uma foto de cada vez, dentro das peças da NRO** (feed, story, banda e site, na paleta que quiser): **Aprovar** põe a foto no banco na hora, com a peça e a paleta em que foi vista; **Rejeitar** manda para as rejeitadas. Uma decisão basta, sem votação.'],
    ['novo', 'Arrastar para a direita aprova e para a esquerda rejeita; para cima, ou *Pular*, deixa para depois. As setas fazem o mesmo, **Z** desfaz a última decisão e **E** troca a peça. Tocar na foto também troca a peça.'],
    ['melhoria', 'Fotos novas (*Buscar nos bancos* e *Pôr por link*) só o **admin** põe, e elas vão para a avaliação, não direto para o banco. Uma rejeitada posta de novo volta para a avaliação.'],
    ['melhoria', 'Em **Rejeitadas**, escolha as fotos e ponha no banco ou devolva à avaliação. Quem só entra no Studio vê as peças, sem decidir.'],
    ['aviso', 'O endereço antigo, `#/studio/curadoria`, leva ao banco de imagens. Precisa da migração `db/2.26.0_banco_de_imagens.sql`, depois da 2.25.0.']
  ]},
  { v:'2.25.0', data:'2026-11-03', titulo:'O banco de fotos sem votação, e as peças chapadas', itens:[
    ['novo', '**Curadoria de fotos sem votação**: quem gere o Studio escolhe as fotos que servem nas **sugestões** e *Pôr no banco* leva todas de uma vez. Uma foto escolhida na busca dos bancos ou posta por link entra direto no banco. O que não serve vai para **Descartadas**, de onde volta quando quiser.'],
    ['novo', 'No **criador**, a peça nova já vem com fotos do banco nas lâminas que pedem foto, na família da peça quando o banco tem, sem repetir foto. O botão **Do banco** troca por outra a cada clique. As lâminas de pessoa (aniversário, boas-vindas) continuam esperando a foto da equipe.'],
    ['novo', 'O banco de fotos também se lê **sem conta**, pela função `fotos_banco_publico`, só com as aprovadas e os campos públicos. É por ela que o Claude busca fotos para peças, wallpapers e banners do LinkedIn.'],
    ['melhoria', 'As peças do criador ficaram **chapadas**: o tema Cortex perdeu o degradê e os halos, a foto de fundo ganhou um véu uniforme (na força de *Escurecer*) no lugar dos degradês, e a foto em faixa termina numa borda reta, com o fio de acento.'],
    ['aviso', 'As fotos escolhidas pela equipe na primeira campanha que ainda estavam na fila entraram no banco. Os votos da 2.24.0 ficam guardados, só como histórico, e *Meus votos* saiu.']
  ]},
  { v:'2.24.0', data:'2026-11-03', titulo:'O banco de fotos: a curadoria no Studio e a galeria na Marca', itens:[
    ['novo', '**Curadoria de fotos**, no Studio: uma foto de cada vez, dentro de uma peça da marca (Feed, Story, Banda ou Site), na paleta escolhida. *Aprovar*, *Descartar* ou *Talvez* pelos botões, arrastando o cartão ou pelas setas; *Desfazer* apaga o último voto. A fila já traz a primeira campanha: 90 fotos em 11 temas.'],
    ['novo', 'A foto entra na galeria quando chega ao número de aprovações do Studio, com mais "sim" que "não". A gestão do Studio aprova ou tira da galeria à mão. Em *Meus votos*, cada um muda ou desfaz os seus.'],
    ['novo', '**Pôr por link** e **Buscar nos bancos**: endereços do Unsplash e do Pexels colados, ou a busca nos dois bancos com as chaves das configurações, com o tema e as tags.'],
    ['novo', '**Galeria de fotos**, em Serviços, Marca: as fotos aprovadas para toda a equipe, com busca por texto, por tag e por tema, o autor, a licença e *Copiar a lista* (em JSON, para colar numa conversa com o Claude ou em outra ferramenta).'],
    ['novo', 'No **criador**, a fonte **Galeria**: as fotos aprovadas entram na peça com o crédito.'],
    ['melhoria', 'Em *Studio, Configurações, Contas*, a chave do **Pexels**, ao lado da do Unsplash.'],
    ['aviso', 'A página avulsa `/curadoria/` leva agora à curadoria no Studio.']
  ]},
  { v:'2.23.0', data:'2026-10-30', titulo:'Os trabalhos e os arquivos em pastas', itens:[
    ['novo', '**Trabalhos**, em Projetos: projetos pequenos, citados pelo número (**TRB-5**) e com uma referência no lugar do nome. Cada um tem a ficha de trabalho (PS de origem, datas, alocação, complexidade e esforço, escopo, justificativa, entregáveis, dependências, critérios de sucesso e o cenário em quatro quadrantes), os responsáveis, um projeto se houver, e o tipo: estudo de viabilidade, início de projeto, etapa de projeto ou campanha.'],
    ['novo', 'O **quadro** do trabalho é um quadro de Atividades (T5-1, T5-2…), aberto dentro da página do trabalho. Os **documentos** são os arquivos do rol que dizem respeito a ele, e links para o que mora fora.'],
    ['novo', '**Importar a ficha (.docx)**: ao criar um trabalho, a ficha de trabalho preenche o formulário, com os responsáveis encontrados pelo nome e "trabalho 1" virando TRB-1.'],
    ['novo', '**Pessoas e trabalhos**: cada trabalho é uma linha; à esquerda, os rostos. Arrastar um rosto para a linha põe a pessoa no trabalho (sem mouse: escolher o rosto e usar "Pôr aqui"). Passar o mouse mostra o que a pessoa já sabe e o que quer desenvolver. A outra visão lista cada pessoa com os trabalhos e projetos dela.'],
    ['novo', '**Convidados**: gente de fora da equipe entra num trabalho por integração, intercâmbio, convite ou conveniência, sempre com um membro efetivo que responde por ela.'],
    ['novo', '**Habilidades**: cada pessoa registra o que já sabe e o que quer desenvolver; quem veio do processo seletivo começa com as competências da inscrição. A ficha do membro ganha a aba **Projetos e trabalhos**, e o organograma mostra os projetos e trabalhos de quem está em foco.'],
    ['novo', '**Arquivos em pastas**: cada emissor é uma pasta, na cor dele; dentro, cada série com PN é uma pasta, com o template e os PNs. O ícone diz o formato (DOCX, XLSX, PPTX, MD, PDF) e o template é de vidro fosco. A lista continua a um clique, e a escolha fica no navegador.'],
    ['correcao', 'Em **Administração, Auditoria**, o título aparecia duas vezes.']
  ]},
  { v:'2.22.0', data:'2026-10-22', titulo:'O modo restrito', itens:[
    ['novo', '**Modo restrito**: quem saiu da equipe (Desligado ou Egresso) volta a entrar no SOMA com a própria conta, para pedir o **aproveitamento de AACC** e acompanhar a equipe. Antes, a entrada terminava em "Acesso encerrado".'],
    ['novo', 'A tela inicial do modo restrito mostra o **quadro de avisos**, o **calendário da equipe** (os eventos abertos à equipe e os marcos, só para ler), as **publicações** que estão no site e os **links úteis**. O placar, as tarefas e os abertos por último ficam atrás de um vidro, só para quem está na equipe.'],
    ['novo', 'Sem a data de saída na ficha, quem saiu pede a correção ao Departamento de Pessoal pela própria página do aproveitamento, com protocolo.'],
    ['melhoria', 'Quem saiu da equipe nunca aprova um pedido de aproveitamento, mesmo que a ficha ainda guarde os grupos de antes. Sob demanda continua sem acesso.']
  ]},
  { v:'2.21.0', data:'2026-10-22', titulo:'Os projetos no site', itens:[
    ['novo', '**Site institucional**, em Administração, passa a ter três abas: **Páginas**, **Números** e **Produção**. Cada projeto do site vira uma página com animação, os números de impacto e o que o projeto produziu.'],
    ['novo', '**Números de impacto**: valor ou faixa, unidade e rótulo em português, inglês e francês. Número da literatura só entra com a fonte e o link; o do projeto é marcado como dado nosso. A prévia mostra como o site escreve.'],
    ['novo', '**Produção**: artigos, apresentações, estudos, parcerias, prêmios, patentes e software, com situação e data. As parcerias formam a linha de parceiros da página.'],
    ['novo', 'Cada projeto do site escolhe a **família** de cor, a **animação** e o projeto do SOMA a que corresponde.'],
    ['novo', 'Na página do projeto, o cartão **No site**: o supervisor acrescenta números e produção como rascunho, e a gestão do site publica.']
  ]},
  { v:'2.20.0', data:'2026-10-21', titulo:'Aproveitamento de AACC', itens:[
    ['novo', '**Aproveitamento de AACC**, em Serviços: membros e egressos pedem ao Colegiado do curso o aproveitamento da participação na equipe como atividade complementar, pela Resolução nº 02/2019 da Congregação da Escola de Engenharia ou, para outros cursos, pela norma do próprio Colegiado. A página confere a ficha (com os pronomes e o curso de uma lista), mostra os semestres que contam e o que cada enquadramento rende, e gera o template LaTeX com os dados da pessoa.'],
    ['novo', 'O relatório passa por uma pessoa do **PMO**, do **Departamento de Pessoal** e da **Diretoria**, e a Diretoria indica o **professor orientador**, que avalia pelo barema num link pessoal, sem conta no SOMA.'],
    ['novo', 'Aprovado, sai a **folha de aprovação**, conferível em auth.neurodynamics.dev, no lugar da folha reservada do relatório; na capa, a avaliação da equipe ganha a data. Se o Colegiado apontar algo, o pedido se reabre.']
  ]},
  { v:'2.19.2', data:'2026-10-11', titulo:'Menu reorganizado, filtros e ajustes', itens:[
    ['melhoria', '**Recadastro e termo de sigilo**: quem já tem o termo preenchido e assinado pode enviar esse mesmo arquivo, se estiver conforme (o link da pasta dos termos está no recadastro e no envio). O campo de testemunhas não precisa ser preenchido. O envio fica marcado como "termo que já tinha" para o Pessoal conferir.'],
    ['melhoria', '**Painel do LABBIO**: o admin do SOMA envia o termo assinado de um membro direto do perfil dele; a pessoa é avisada e o Pessoal confere.'],
    ['melhoria', '**Relações institucionais, Conexões**: ao criar um contato, dá para buscar um membro da equipe e trazer os dados da ficha.'],
    ['correcao', 'Depois de uma atualização do portal, o navegador podia juntar arquivos novos com antigos e mostrar telas sem estilo. Agora cada atualização troca o endereço de todos os arquivos.'],
    ['melhoria', '**Painel do LABBIO, Membros**: a coluna de liderança dá lugar ao status do membro, e dá para marcar pessoas (uma a uma ou a lista inteira) e copiar os e-mails dos marcados (da NRO, pessoal ou os dois), ou escrever para eles em cópia oculta.'],
    ['melhoria', '**Feed da equipe**, **Newsletters** e **Marca** passam para Serviços. Os endereços antigos do feed e das newsletters continuam funcionando.'],
    ['melhoria', '**Equipe** sobe no menu, antes de OKRs.'],
    ['melhoria', '**Menu lateral recolhido**: a logo volta a levar ao início, e abrir o menu é um botão à parte.'],
    ['melhoria', '**Filtros** do Arquivo e do Quadro de pessoal na barra de filtros do design system: várias opções por grupo, os filtros ativos como etiquetas e o total de resultados.'],
    ['melhoria', '**Últimas publicações** na tela inicial: título maior, em até três linhas, sem a marca de tópico ou notícia, e o tempo relativo ("5 min atrás", "2 semanas atrás").'],
    ['melhoria', '**Organograma**: trainee aparece com um ponto Plexo ao lado do nome.'],
    ['melhoria', '**Quadro de avisos** só em rodízio; o botão de grade saiu.'],
    ['melhoria', '**Painel do LABBIO**: o admin do SOMA entra com a própria conta. A logo do LABBIO perde o fundo preto e, em telas pequenas, fica só a palavra "labbio".'],
    ['correcao', 'No **celular**, as tabelas (Quadro de pessoal, Auditoria e outras) rolam para o lado em vez de esconder o nome e as outras colunas.'],
    ['correcao', 'Ícones sem tamanho definido (como em "Você já tem acesso biométrico") não aparecem mais gigantes.'],
    ['correcao', 'O **painel do LABBIO** mostra as fotos de perfil do repositório de fotos, como o portal.'],
    ['correcao', 'Sem **zoom** sem querer no celular: os campos têm 16 px, o toque duplo e a pinça não ampliam a tela.'],
    ['melhoria', 'O **quadro de avisos** tem a altura do maior aviso o tempo todo: nada muda de tamanho quando o rodízio passa.'],
    ['melhoria', 'A **barra de ações** dos fluxos em passos deixa de ser uma faixa preta e passa a ser de vidro.'],
    ['correcao', 'O cartão **Acesso ao LABBIO** em Serviços tinha o ícone gigante.'],
    ['correcao', 'Iniciar o **recadastro** falhava com "UPDATE requires a WHERE clause".'],
    ['correcao', 'O formulário de **andamento** em Bugs e sugestões agora mostra "Registrado agora" e fecha o botão até haver nova alteração.'],
    ['correcao', 'O **recadastro** atualiza todos os dados pessoais da ficha: além dos documentos e do endereço, os campos opcionais (gênero, cidade de origem, período de ingresso, deslocamento, FUMP, acessibilidade, background, Lattes, Instagram, GitHub, autorização de imagem e e-mail pessoal). O endereço da ficha passa a acompanhar o recadastro, e a aba Dados pessoais mostra tudo, em grupos.']
  ]},
  { v:'2.19.1', data:'2026-10-11', titulo:'Ajustes do LABBIO, dos pedidos de acesso e do celular', itens:[
    ['melhoria', '**Salas em tempo real**: o tablet da porta e a sala no celular mudam sozinhos quando alguém ocupa, libera ou reserva, por qualquer um dos dois, pela agenda ou pelo LABBIO. Também viram na hora certa quando uma reserva começa ou acaba e quando a ocupação vence.'],
    ['melhoria', '**Ficha da pessoa no painel do LABBIO**: nome, registro, e-mails e telefone com o botão de copiar, sem quebrar linha.'],
    ['melhoria', '**Reporte semanal** da liderança em grade: uma coluna com os nomes, uma de assiduidade, uma de entregas e uma com o botão de sinalizar.'],
    ['melhoria', 'No **celular**, a barra de topo some ao rolar para baixo e volta ao rolar para cima.'],
    ['correcao', 'No **celular**, a gaveta do menu mostrava o símbolo ao lado da logo.'],
    ['correcao', 'Ninguém aprova o **próprio pedido de acesso**, mesmo no Depto. de Pessoal (só o admin). O acesso biométrico ao LABBIO sai só pelo LABBIO: a triagem comum não o concede mais direto.']
  ]},
  { v:'2.19.0', data:'2026-10-10', titulo:'Design system v3, LABBIO, Relações institucionais, Biblioteca e mais', itens:[
    ['novo', '**Design system v3** em todo o SOMA: um cabeçalho único em todas as telas (rótulo, título e voltar), templates de tela, estados de carregando, vazio e erro, e o catálogo em `#/dev/templates`.'],
    ['novo', '**Quiosque** com conta de serviço: o segredo deixa de ficar no código. Dois layouts (o padrão e `?layout=b`), widgets que giram, a chegada de quem faz check-in e a hora do dia.'],
    ['novo', '**Quadro de avisos** com onze layouts, vindos das bandas e dos widgets da marca: hero, contagem, número, progresso, lista e citação entram. Cada aviso pode ter uma das doze cores, e quem lê escolhe entre rodízio e grade.'],
    ['novo', '**Reporte semanal** por liderança direta, com cobrança na sexta às 16h, painel da semana e PDF em tabelas.'],
    ['novo', '**Feed editorial**: publicação por NRO_MANAGERS, notícias no site, reações e newsletter sem votos.'],
    ['novo', '**LABBIO**: painel próprio para os gestores do laboratório, pedido de acesso biométrico, consulta das salas e tablets na porta.'],
    ['novo', '**Trainees** no SOMA, com admissão em lote, e trilha de **onboarding**.'],
    ['novo', '**Recadastro** semestral e termo de sigilo do LABBIO.'],
    ['novo', '**Relações institucionais**, para o NRO_RELAC e o NRO_COORD_OFFICE: **Conexões** (pessoas e organizações em mapa, tabela ou kanban, com relações, histórico e próximos passos), **Missões** (eventos, visitas e encontros em que a equipe representa a NRO) e **Financiamento** (editais importados de um texto em Markdown, com cronograma, checklist e o arranjo de cada um). Em Serviços, qualquer membro indica um contato ou um evento e é avisado da análise.'],
    ['novo', '**Biblioteca**: catálogo colaborativo de ferramentas, extensões, livros, bases de pesquisa e licenças de estudante, em galeria com filtros. Qualquer pessoa adiciona (basta o link), avalia e comenta; o selo NRO STANDARD marca o que a equipe adota.'],
    ['novo', '**Ensaio do onboarding**: em Administração › Onboarding, "Testar a jornada" abre o tour com uma pessoa simulada (visitante, conta sem vínculo, membro novo, no meio do caminho ou tudo feito). Dá para criar a conta, simular a confirmação do e-mail e o vínculo, marcar as leituras e ligar cada fato, sem gravar nada no SOMA.'],
    ['novo', '**Check-in pela folha** confere a localização: o celular manda a posição e o banco confere se você está a até 150 m do LABBIO. A posição não fica guardada. A administração ajusta o local em Equipe › Presença.'],
    ['novo', '**Foto do acesso ao LABBIO** com verificação ao vivo na câmera: rosto, enquadramento, iluminação e contraste, no próprio aparelho. Quem prefere pode enviar um arquivo, sem verificação, com os requisitos à vista.'],
    ['novo', '**Ordenar tabelas por coluna**: clique no cabeçalho para ordenar de A a Z, de Z a A e voltar à ordem original. Números e datas ordenam pelo valor; a escolha continua ao filtrar.'],
    ['novo', '**Tablet da sala** redesenhado: a tela inteira na cor da situação, em tons suaves, com a barra de luz embaixo, quem reservou, as reservas de hoje e o "até" sempre com o dia. Toque duas vezes para tela inteira. Ocupar por 30 min, 1 h ou o resto do dia fica no botão do canto; liberar é arrastar até o fim.'],
    ['novo', '**A sala no celular**: o QR do tablet abre a sala no SOMA, com as outras salas, usar agora, reservar um horário (a agenda já com a sala) e liberar.'],
    ['novo', '**Reservas do LABBIO**: o LABBIO tem a própria agenda das salas, fora da agenda do SOMA. Elas ocupam a sala no tablet e no celular, e o conflito com um evento nosso avisa os dois lados.'],
    ['novo', '**Painel do LABBIO** com início em dashboard: os números do dia, os pedidos de biometria e as consultas de sala esperando resposta, os eventos e check-ins de hoje, a presença dos últimos 14 dias e a situação da biometria, do termo e dos treinamentos.'],
    ['novo', '**Solicitação de acesso** em duas telas: primeiro o tipo (sistema, documento ou plataforma; ou o acesso biométrico ao LABBIO), depois o pedido.'],
    ['novo', '**Acesso ao LABBIO** com barra de progresso: enviado, Depto. de Pessoal, LABBIO e acesso cadastrado.'],
    ['melhoria', '**Reporte semanal** reconstruído: endereços próprios e um fluxo de quatro passos, com revisão antes de enviar.'],
    ['melhoria', '**Marca** fica no SOMA só com o que exige login (assinatura de e-mail, modelos controlados e configurações). Logos, wallpapers e o kit de interface estão no manual da marca, refeito do zero.'],
    ['melhoria', '**Menu lateral** mais limpo: a logo leva ao início, o botão de recolher fica ao lado dela, e no menu recolhido o símbolo vira o botão de expandir.'],
    ['melhoria', 'Rodapé e cabeçalho iguais aos dos sites da NeuroDynamics, sem a linha de sinal; o botão de contato dos sites ganha contraste.'],
    ['correcao', 'Textos sem pontos médios nem travessões como separador; cores das telas avulsas (convite, validação de documentos, tour) vindas dos tokens.']
  ]},
  { v:'2.18.0', data:'2026-10-07', titulo:'Reporte semanal, Marca e novos controles de acesso', itens:[
    ['novo', '**Reporte semanal** em três etapas: apontamento, escalonamento e publicações no **Feed da equipe**. A liderança preenche suas frentes; o admin acompanha o ciclo e baixa o reporte unificado.'],
    ['novo', '**Newsletters** semanais para membros e mensais para a comunidade, com três aprovações distintas da liderança. A comunidade é importada em Administração › E-mails e pode se descadastrar pelo rodapé.'],
    ['novo', '**Marca** reúne materiais, assinaturas de e-mail e referências de interfaces. Arquivos controlados continuam exigindo a permissão da série. O **Studio** recebe os temas v2 e importa publicações estruturadas por IA como rascunho.'],
    ['novo', 'Tipos de evento podem gerar **ata** em Arquivos, com rascunho preenchido a partir do evento.'],
    ['melhoria', '**Papéis por grupo** para Pessoal, Seleção e Liderança. Admin permanece individual; contas vinculadas a membros Desligados, Egressos ou Sob demanda ficam bloqueadas. Os cartões podem aparecer em mais de um quadro.'],
    ['melhoria', '**Avisos por categoria**: push e frequência de e-mail configuráveis. Quem estava em imediato sem ter escolhido passa ao **resumo semanal**. Convites e pílulas continuam com suas próprias filas.'],
    ['correcao', 'A semana do Início considera eventos nas 24 horas do dia. Contas bloqueadas deixam de receber convites internos; a fila mostra apenas os avisos já devidos. A folha de check-in é única e sua geração fica restrita a admin.'],
    ['melhoria', 'Design system v2 nos temas claro e escuro, seleção por teclado, documentos com fontes locais, páginas públicas e novo manual da marca.']
  ] },
  { v:'2.17.1', data:'2026-09-29',
    titulo:'As entrevistas do PS na agenda e o portal sem avisos que ninguém pediu',
    itens:[
      ['correcao', 'As **entrevistas do processo seletivo** entram na agenda de quem as conduz (quem abriu o horário em Seleção › Agenda), na camada *Entrevistas do PS*, e na semana do início. Cada entrevista tem o candidato, a hora e o link da chamada, com *Entrar na chamada* e a ficha do candidato a um clique. Só o horário com candidato aparece.'],
      ['aviso', 'O portal não abre mais aviso sozinho: sai o convite para receber as notificações no aparelho, do alto do sino, e sai o aviso de versão nova. Ativar as notificações continua em *Preferências de avisos*, no sino ou no rodapé, e as notas de versão continuam no rodapé.']
    ] },
  { v:'2.17.0', data:'2026-09-29',
    titulo:'Notas de versão, a foto enviada pelo portal, OKRs maiores e cartões de atividade mais completos',
    itens:[
      ['aviso', 'O SOMA passa a numerar as versões em **major.minor.patch**. Esta página reúne o que mudou em cada uma, e a versão escrita no rodapé leva a ela. As anteriores ganharam o número novo pela regra `N.p = 2.(N-16).p`: a 32.0 é a 2.16.0.'],
      ['novo', '**Bugs e sugestões** ([#/versoes/comentarios](#/versoes/comentarios)): relatar um bug ou sugerir uma melhoria, votar no que já foi relatado e acompanhar o andamento de cada relato (em análise, planejado, feito na versão X). Quem relatou e quem votou são avisados.'],
      ['novo', '**Foto de perfil enviada pelo portal**, sem publicar a imagem em outro lugar e colar o link: escolher, enquadrar e salvar. Pelo avatar no menu, por *Sua conta* no rodapé ou pela câmera na ficha; o início avisa quem ainda não tem foto. O Depto. de Pessoal envia a de qualquer pessoa.'],
      ['melhoria', '**OKRs**: os cartões cresceram e mostram o título inteiro, e a roda do mouse dá zoom na tela (com Shift, move).'],
      ['novo', '**Atividades**: a descrição e os comentários em Markdown, com barra de formatação e a opção de ver antes de salvar.'],
      ['novo', '**Atividades**: checklists no cartão, uma ou mais, com o progresso no quadro (`3/5`). Colar uma lista cria os itens, e `- [x]` já entra marcado.'],
      ['novo', '**Atividades**: outras pessoas atribuídas além do responsável. Elas são avisadas, seguem o cartão, o veem em *Suas tarefas* e entram na carga da equipe.'],
      ['novo', '**Atividades**: marcar alguém digitando `@` no comentário. A menção aparece destacada e avisa a pessoa.'],
      ['novo', '**Atividades**: etiquetas no cartão, com as do quadro para escolher, a cor tirada do nome e o filtro por etiqueta no quadro.'],
      ['novo', '**Atividades**: copiar o cartão para outro quadro, ou duplicar no mesmo, com a opção de arquivar o original. A cópia diz de onde veio.'],
      ['melhoria', '**Atividades**: os cartões arquivados têm lista própria e voltam ao quadro; o link do cartão se copia com um clique; o próprio comentário se corrige e se apaga.'],
      ['melhoria', 'Os códigos do SOMA escritos num texto viram link: ORT-14 leva ao cartão, NRO-PES-007 ao arquivo, NRO-TRE-003 ao treinamento, BUG-12 ao relato.']
    ] },
  { v:'2.16.0', antes:'32.0', data:'2026-09-28',
    titulo:'Tour do SOMA guiado, a fila de envio que anda sozinha e os avisos no aparelho',
    itens:[
      ['novo', '**Tour do SOMA** (`/tour`) em treze etapas, para quem nunca abriu o sistema: cria a conta ali mesmo e, depois de entrar, mostra cada espaço com os dados da própria pessoa.'],
      ['novo', 'O SOMA se instala na **tela de início** do iPhone e do Android, e os avisos do sino chegam como **notificação do aparelho**, mesmo com o SOMA fechado.'],
      ['melhoria', 'A **fila de envio anda sozinha**: o banco chama o envio a cada minuto e logo depois de cada aviso novo. Em Administração › E-mails › Programados, o card *A fila de envio* diz se ela está em dia.'],
      ['melhoria', 'O **sino não empilha**: cada aviso tem o ×, o alto do sino tem *limpar as lidas*, e o que é antigo sai sozinho.']
    ] },
  { v:'2.15.0', antes:'31.0', data:'2026-09-28',
    titulo:'Entrevistas online no processo seletivo',
    itens:[
      ['novo', 'A entrevista individual é **online**: o link da chamada no lugar do local, com o *Criar no Meet*, e quem abre o horário fica como responsável. Cada horário de entrevista tem uma vaga.'],
      ['novo', 'Os **e-mails das entrevistas**: ao candidato, a reserva, o reagendamento, a troca de link e o cancelamento; a quem abriu os horários, o resumo da véspera com o perfil de cada candidato.']
    ] },
  { v:'2.14.0', antes:'30.0', data:'2026-09-28',
    titulo:'O Full mailer em tela inteira, os e-mails programados e as pílulas de conhecimento',
    itens:[
      ['novo', '**Administração › E-mails**: o Full mailer em tela inteira, com a prévia no computador e no celular e o remetente de cada área (P&D, Clínica, Depto. de Pessoal, Relações Institucionais, Marketing e Leadership).'],
      ['novo', '**E-mails programados** para a equipe, para grupos ou só para quem programa, com a fila, o histórico, reagendar e cancelar.'],
      ['novo', '**Pílulas de conhecimento**: dezesseis e-mails curtos sobre o que o SOMA faz, em série, sem cair em fim de semana.'],
      ['correcao', 'A migração da presença (29.0) deixa de parar nos bancos em que o id do check-in é identity.']
    ] },
  { v:'2.13.0', antes:'29.0', data:'2026-09-27',
    titulo:'Revisão 28: a agenda no modelo do Google, a presença e o início novo',
    itens:[
      ['novo', '**Agenda** refeita no modelo do Google Agenda: dia, semana e mês numa tela só, criar clicando ou arrastando, arrastar para reagendar e a página de cada evento, com convidados de dentro e de fora, repetição, Meet, cor e visibilidade. O convite se responde pelo portal ou pelo e-mail.'],
      ['novo', '**Equipe › Presença**: quem está no LABBIO, o placar do mês, as sequências em dias úteis e as **folhas de check-in** (o QR Code fixo em A4, revogável).'],
      ['melhoria', 'O **início** mostra a sua semana, o placar, as suas tarefas, os links úteis e os abertos por último; o rodapé traz o próximo compromisso.'],
      ['melhoria', '**OKRs** numa tela infinita, como um quadro do Miro; **Projetos** com um Pokémon que evolui; a ficha mostra os grupos herdados; linguagem direta e formal em todo o portal.'],
      ['aviso', 'O SOMA Gestão antigo saiu, junto com o checklist por tipo de evento, o dossiê e a presença por evento. Informações deu lugar a Arquivos.']
    ] },
  { v:'2.11.0', antes:'27.0', data:'2026-09-25',
    titulo:'Documentos emitidos, eventos registrados, o registro escrito no portal e o cofre de senhas',
    itens:[
      ['novo', '**Declaração de vínculo** na hora, em PDF, no modelo da NRO, com código verificador e QR Code, conferível em `auth.neurodynamics.dev`.'],
      ['novo', '**Eventos e participações**: o registro da participação da equipe num evento externo, aprovado por duas pessoas, com a declaração de participação de cada participante por e-mail.'],
      ['novo', '**Escrever o registro no portal**: a ata de reunião e o relatório de teste se escrevem no SOMA, com rascunho que grava sozinho, e viram o PDF que vai para revisão.'],
      ['novo', '**Cofre de senhas**: as contas da equipe com a senha gerada no SOMA, o código de duas etapas calculado no banco, a troca periódica e o registro de uso.']
    ] },
  { v:'2.8.0', antes:'24.0', data:'2026-09-24',
    titulo:'Treinamentos',
    itens:[
      ['novo', '**Treinamentos** com código e revisão (NRO-TRE-003 Rev. B): módulos em Markdown com vídeos, verificação de conhecimento corrigida no banco, atribuição a grupos, conclusão no perfil e o certificado em PDF.'],
      ['novo', 'O texto de um treinamento sai de um agente de IA que segue o README de conteúdo, e entra no portal colado.']
    ] },
  { v:'2.7.0', antes:'23.0', data:'2026-09-24',
    titulo:'Studio: o criador de peças e o planejamento das publicações',
    itens:[
      ['novo', '**O criador**: 23 modelos desenhados no navegador, no tamanho exato de cada rede, com os temas da marca, fotos (upload, Unsplash ou da ficha) e download em PNG, ZIP ou PDF.'],
      ['novo', '**O planejamento**: o quadro das publicações (ideia, produção, aprovação, pronta, publicada), o calendário, a aprovação pelo grupo aprovador e o lembrete da véspera por e-mail.']
    ] },
  { v:'2.6.1', antes:'22.1', data:'2026-09-23',
    titulo:'Arquivos abre na lista, o menu sem "Início" e o tema claro',
    itens:[
      ['melhoria', '**Arquivos** abre direto na lista de todos os arquivos, com filtro por emissor.'],
      ['novo', '**Tema claro**, no botão ao lado do sair; o escuro continua o padrão.'],
      ['melhoria', 'A logo no alto do menu leva ao início, e os e-mails do próprio Supabase (confirmação, nova senha) saem em português, no padrão dos avisos.']
    ] },
  { v:'2.6.0', antes:'22.0', data:'2026-09-23',
    titulo:'A estrutura de cada série de arquivos',
    itens:[
      ['novo', 'Cada série diz o que é (documento único, template com documentos ou template com registros), pela coluna nova da NRO-PUB-001, e a tela do arquivo responde se ele é template, se tem PN e se pode ser alterado.']
    ] },
  { v:'2.5.0', antes:'21.0', data:'2026-09-23',
    titulo:'Grupos dentro de grupos, projetos e o controle de arquivos',
    itens:[
      ['novo', '**Grupos dentro de grupos**: quem está num grupo está também nos de cima, e várias pessoas entram num grupo de uma vez.'],
      ['novo', '**Projetos**: cada um com a equipe, o supervisor e o rol de arquivos que todo projeto deve ter.'],
      ['novo', '**Arquivos**: o controle de documentos e registros que era a planilha NRO-PUB-001, com código, revisão e aprovação pelo grupo revisor.']
    ] },
  { v:'2.4.0', antes:'20.0', data:'2026-09-22',
    titulo:'OKRs e o processo seletivo chegam ao portal',
    itens:[
      ['novo', '**OKRs**: a árvore de objetivos, do estratégico ao operacional, com responsáveis, prazo, status e comentários.'],
      ['novo', '**Seleção**: as oito abas do Comitê de Seleção, cada uma com endereço.']
    ] },
  { v:'2.3.0', antes:'19.0', data:'2026-09-22',
    titulo:'O menu lateral',
    itens:[
      ['melhoria', 'A navegação sai do topo e vira um **menu lateral**, com ícone e subitens em cada espaço; ele recolhe para um trilho de ícones e, no celular, vira gaveta.']
    ] },
  { v:'2.2.3', antes:'18.3', data:'2026-09-22', titulo:'O remetente dos e-mails',
    itens:[['correcao', 'O remetente não cai mais no usuário do envio, e o erro de endereço inválido diz qual valor falhou e onde conferir.']] },
  { v:'2.2.2', antes:'18.2', data:'2026-09-22', titulo:'O envio de e-mail por HTTP',
    itens:[['correcao', 'O envio de e-mail deixa o SMTP e passa a usar HTTP, sem dependência que falhava ao publicar a função.']] },
  { v:'2.2.1', antes:'18.1', data:'2026-09-22', titulo:'O teste de e-mail diz o motivo certo',
    itens:[['correcao', 'A função de e-mail passa a aceitar a chamada do portal, e o teste deixa de dizer "não publicada" para uma função publicada.']] },
  { v:'2.2.0', antes:'18.0', data:'2026-09-22', titulo:'Um botão para testar o envio de e-mail',
    itens:[['novo', 'Em *Preferências de avisos*, **Enviar um e-mail de teste**: cada coisa que pode falhar tem um recado próprio, com o que fazer.']] },
  { v:'2.1.1', antes:'17.1', data:'2026-09-21', titulo:'Cinco correções do primeiro uso real',
    itens:[
      ['correcao', 'Os grupos na ordem configurada, o quadro que abre é o seu, o fundo da lista de grupos e o Full mailer que fechava levando o texto escrito.']
    ] },
  { v:'2.1.0', antes:'17.0', data:'2026-09-21',
    titulo:'O quadro de atividades com espaço e acesso por grupo',
    itens:[
      ['melhoria', 'As cinco colunas cabem na janela, e o que rola é cada coluna; os grupos viram um seletor; o cartão ganha relevo e o brilho da prioridade no topo.'],
      ['novo', 'Cada quadro tem o seu público: nível de edição, leitura ou nenhum por pessoa, com acesso concedido em Administração › Grupos.']
    ] },
  { v:'2.0.0', antes:'16.0', data:'2026-09-21',
    titulo:'Um portal só, com o quadro de atividades',
    itens:[
      ['novo', 'O SOMA Gestão e o Portal do Membro viram um app só, com um login e uma navegação por espaços.'],
      ['novo', '**Atividades**: o quadro de trabalho de cada grupo, com código em cada cartão (ORT-14), responsável, prazo, comentários com menção, sinalização e histórico.'],
      ['novo', 'Solicitação, apontamento e ocorrência viram um cartão no quadro do Depto. de Pessoal, e aprovar um acesso o concede na mesma ação.'],
      ['novo', 'Os avisos do sino também **por e-mail**, a cada aviso ou num resumo por dia.']
    ] },
  { v:'1.x', antes:'até 15.0', data:'2026-09-20',
    titulo:'O SOMA Gestão e o Portal do Membro, separados',
    itens:[
      ['aviso', 'Até a 15.0 da numeração antiga eram dois apps sobre o mesmo banco: o SOMA Gestão (`pessoal.neurodynamics.dev`), do Depto. de Pessoal, e o Portal do Membro. A 14.0 começou a unificação, e a 2.0.0 é o primeiro portal único no ar.']
    ] }
];
const TIPOS_NOTA = { novo:'Novo', melhoria:'Melhoria', correcao:'Correção', aviso:'Aviso' };
const VERSOES_ABERTAS = 5;   /* as mais novas, abertas; o resto fica em "versões anteriores" */
const idVersao = v => 'vs-' + String(v).replace(/[^\w]/g, '-');

/* os relatos: a marca do estado e a palavra */
const FB_STATUS = {
  aberto:     ['Aberto',     'aberto'],
  em_analise: ['Em análise', 'andamento1'],
  planejado:  ['Planejado',  'andamento2'],
  feito:      ['Feito',      'aprovado'],
  recusado:   ['Recusado',   'recusado'],
  duplicado:  ['Duplicado',  'cancelado']
};
const FB_ABERTOS = ['aberto', 'em_analise', 'planejado'];
const FB_MOTIVO = { fechado:'Relato já analisado: o texto não muda mais.', sem_permissao:'Só o autor altera o relato.' };
const fbEstado = st => { const [l, marca] = FB_STATUS[st] || [st, 'aberto']; return UI.estado(marca, l); };
const fbCod = f => `<span class="n-cod">${esc(f.codigo || '')}</span>`;
const fbTipo = f => f.tipo === 'bug' ? 'Bug' : 'Sugestão';
const fbAdmin = () => state.perfil?.papel === 'admin';
const fbPessoa = (r, nome) => state.membros.find(m => m.registro === r) || { registro:r, nome:nome || 'Registro ' + r };
const fbQuantos = () => (versoes.relatos || []).filter(f => FB_ABERTOS.includes(f.status)).length;

const versoes = {
  relatos:null, erro:null, lendo:null,
  novo:{ tipo:'bug' }
};

async function vsCarregar(forcar){
  if (versoes.relatos && !forcar) return;
  if (versoes.lendo && !forcar) return versoes.lendo;
  versoes.lendo = sb.from('soma_feedback_lista').select('*').order('criado_em', { ascending:false }).limit(500)
    .then(r => { versoes.erro = r.error || null; versoes.relatos = r.error ? [] : (r.data || []); })
    .catch(e => { versoes.erro = e; versoes.relatos = []; })
    .finally(() => { versoes.lendo = null; });
  return versoes.lendo;
}
const vsErro = () => UI.nota('erro', `<b>Não foi possível carregar os relatos.</b><p>${esc(versoes.erro?.message || 'Confira a conexão e tente de novo.')}</p>
  <div class="n-acoes"><button type="button" class="btn ghost" onclick="versoes.relatos=null;pageVersoes(route().sub,route().sub2)">Tentar de novo</button></div>`);

/* ============================================================
   ROTA
   ============================================================ */
async function pageVersoes(sub, sub2){
  if (sub === 'comentarios'){
    if (/^\d+$/.test(sub2 || '')) return telaRelato(+sub2);
    if (['bug', 'sugestao', 'novo'].includes(sub2)) return telaNovoRelato(sub2 === 'novo' ? 'bug' : sub2);
    return telaRelatos();
  }
  telaNotas(sub ? decodeURIComponent(sub) : null);
}

function topoVersoes(secao){
  const notas = secao !== 'comentarios', noAr = NOTAS_VERSAO.find(n => n.v === VERSAO);
  return UI.cab({ titulo:notas ? 'Notas de versão' : 'Bugs e sugestões',
      info:notas ? 'O último número sobe quando a versão corrige; o do meio, quando acrescenta; o primeiro, quando algo deixa de funcionar como antes.' : '',
      guia:notas ? `Versão ${VERSAO} no ar${noAr ? ` desde ${UI.dataCurta(noAr.data)}` : ''}.` : '',
      acoes:[`<a class="btn solid" href="#/versoes/comentarios/bug">${UI.ic('bug')}Relatar bug</a>`,
        `<a class="btn ghost" href="#/versoes/comentarios/sugestao">${UI.ic('ideia')}Sugerir melhoria</a>`] })
    + UI.secoes([['notas', 'Notas de versão', '#/versoes'], ['comentarios', 'Bugs e sugestões', '#/versoes/comentarios', fbQuantos()]], secao, 'Versões');
}

/* ============================================================
   AS NOTAS
   ============================================================ */
/* cada tipo aparece uma vez, com o que é dele embaixo, na ordem em que foi escrito */
function notaHTML(n){
  const atual = n.v === VERSAO, tipos = [...new Set(n.itens.map(([t]) => t))];
  return `<article class="n-superficie vs-item${atual ? ' atual' : ''}" id="${idVersao(n.v)}">
    <header class="vs-cab"><a class="vs-num" href="#/versoes/${esc(n.v)}">${esc(n.v)}</a>
      <time datetime="${esc(n.data)}">${esc(UI.dataCurta(n.data))}</time>
      ${n.antes ? `<span class="vs-antes">antes ${esc(n.antes)}</span>` : ''}
      ${atual ? UI.estado('aprovado', 'No ar') : ''}</header>
    <div class="vs-corpo"><h2>${esc(n.titulo)}</h2>
      ${tipos.map(t => `<section class="vs-grupo"><h3 class="vs-tipo ${esc(t)}">${esc(TIPOS_NOTA[t] || t)}</h3>
        <ul>${n.itens.filter(([k]) => k === t).map(([, tx]) => `<li class="md">${md(tx)}</li>`).join('')}</ul></section>`).join('')}</div>
  </article>`;
}
function telaNotas(foco){
  /* a contagem dos relatos chega depois das notas, que já estão no código */
  if (!versoes.relatos) vsCarregar().then(() => { const n = document.querySelector('#main .n-secoes a[href="#/versoes/comentarios"]');
    if (n && fbQuantos() && !n.querySelector('.n')) n.insertAdjacentHTML('beforeend', `<span class="n">${fbQuantos()}</span>`); });
  const novas = NOTAS_VERSAO.slice(0, VERSOES_ABERTAS), antigas = NOTAS_VERSAO.slice(VERSOES_ABERTAS);
  const focoAntiga = foco && antigas.some(n => n.v === foco);
  $('#main').innerHTML = topoVersoes('notas') + `<div class="vs-lista">${novas.map(notaHTML).join('')}</div>
    ${antigas.length ? `<details class="vs-antigas"${focoAntiga ? ' open' : ''}><summary class="btn ghost">Versões anteriores <span class="n-n">${antigas.length}</span>${UI.ic('baixo', 'p')}</summary>
      <div class="vs-lista">${antigas.map(notaHTML).join('')}</div></details>` : ''}`;
  const alvo = foco && document.getElementById(idVersao(foco));
  if (alvo){ alvo.classList.add('foco'); setTimeout(() => alvo.scrollIntoView({ block:'start', behavior:'smooth' }), 60); }
}

/* ============================================================
   BUGS E SUGESTÕES
   ============================================================ */
/* votar: na lista e no relato. O número é de quem também passa por isso */
const relatoVoto = f => { const oque = f.tipo === 'bug' ? 'Também acontece comigo' : 'Também quero';
  return `<button type="button" class="vs-voto" data-voto="${f.id}" onclick="relatoVotar(${f.id}, ${!f.votei})" aria-pressed="${!!f.votei}"
    aria-label="${oque}, ${f.votos || 0} ${f.votos === 1 ? 'voto' : 'votos'}" data-dica="${oque}">${UI.ic('cima', 'p')}<b>${f.votos || 0}</b></button>`; };
const relatoSub = f => `${fbCod(f)}<span>${esc(fbPessoa(f.autor, f.autor_nome || 'Alguém').nome)}, ${esc(UI.quando(f.criado_em))}</span>`
  + (f.comentarios ? `<span class="vs-com-n">${UI.ic('conversa', 'p')}${f.comentarios}<span class="sr"> ${f.comentarios === 1 ? 'comentário' : 'comentários'}</span></span>` : '')
  + (f.status === 'feito' && f.versao_feito ? `<span>na ${esc(f.versao_feito)}</span>` : '');
async function telaRelatos(){
  $('#main').innerHTML = topoVersoes('comentarios') + UI.esqueleto(5);
  await vsCarregar(true);
  if (route().r !== 'versoes') return;
  if (versoes.erro){ $('#main').innerHTML = topoVersoes('comentarios') + vsErro(); return; }
  /* abre no que está em aberto; depois, a tabela lembra a busca e os filtros */
  const primeira = !versoes.visto; versoes.visto = true;
  $('#main').innerHTML = topoVersoes('comentarios') + UI.tabela({ id:'relatos', rotulo:'Bugs e sugestões', linhas:versoes.relatos, chave:f => f.id, conta:['relato', 'relatos'], ordem:['votos', -1],
    href:f => '#/versoes/comentarios/' + f.id, ...(primeira ? { inicial:{ filtros:{ sit:'abertos' } } } : {}),
    busca:{ exemplo:'Título, código ou texto', texto:f => `${f.titulo} ${f.codigo} ${f.corpo || ''}` },
    filtros:[{ chave:'tipo', nome:'Tipo', opcoes:[['bug', 'Bugs'], ['sugestao', 'Sugestões']], valor:f => f.tipo },
      { chave:'sit', nome:'Situação', todos:'Todas', opcoes:[['abertos', 'Em aberto'], ['feito', 'Feito'], ['recusado', 'Recusado'], ['duplicado', 'Duplicado']], passa:(f, v) => v === 'abertos' ? FB_ABERTOS.includes(f.status) : f.status === v }],
    colunas:[
      { chave:'titulo', nome:'Relato', valor:f => f.titulo, html:f => esc(f.titulo), cel:'nome', largura:'44%' },
      { chave:'quem', nome:'Enviado', valor:f => f.criado_em, html:f => `<span class="vs-sub">${relatoSub(f)}</span>` },
      { chave:'votos', nome:'Votos', valor:f => f.votos || 0, html:relatoVoto, largura:'96px' },
      { chave:'st', nome:'Situação', valor:f => (FB_STATUS[f.status] || [f.status])[0], html:f => fbEstado(f.status), cel:'fim', largura:'140px' }],
    vazio:{ titulo:'Nenhum relato.', acaoHtml:'<a class="btn solid" href="#/versoes/comentarios/bug">Relatar bug</a>' } });
}

async function relatoVotar(id, voto){
  const f = (versoes.relatos || []).find(x => x.id === id);
  const { data, error } = await sb.rpc('feedback_votar', { p:{ id, voto } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível votar'), true);
  if (f){ f.votos = data.votos; f.votei = data.votei; }
  if (/^#\/versoes\/comentarios\/\d+/.test(location.hash)) await telaRelato(id, true);
  else { const t = NRO.tabela('relatos'); if (t && document.getElementById('n-tab-relatos')) t.linhas(versoes.relatos);
    const el = document.getElementById('rl-parecidos'); if (el) relatoParecidos(); }
  document.querySelector(`#main [data-voto="${id}"]`)?.focus({ preventScroll:true });
}

/* ---------- relatar ---------- */
const RL_TIPOS = { bug:['Relatar bug', 'O quadro não abre no celular', 'O que aconteceu, o que era esperado e como repetir'],
  sugestao:['Sugerir melhoria', 'Exportar o quadro para planilha', 'O que ajudaria, e em que situação'] };
function telaNovoRelato(tipo){
  versoes.novo.tipo = tipo === 'sugestao' ? 'sugestao' : 'bug';
  const [titulo, exTitulo, exCorpo] = RL_TIPOS[versoes.novo.tipo], cab = UI.cab({ voltar:['Bugs e sugestões', '#/versoes/comentarios'], titulo, id:'rl-h' });
  const tela = state.telaAnterior && !/^#\/versoes/.test(state.telaAnterior) ? state.telaAnterior : '';
  if (!state.perfil?.registro){ $('#main').innerHTML = cab + UI.nota('atencao', `<b>${esc(MOTIVO_RPC.sem_registro)}</b>`); return; }
  $('#main').innerHTML = cab + `<form class="n-coluna vs-form" novalidate onsubmit="event.preventDefault();relatoEnviar()">
    <div class="n-superficie">
      <div class="fld"><span class="n-rot">Tipo</span>${UI.escolhas({ nome:'rl-tipo', rotulo:'Tipo', valor:versoes.novo.tipo, itens:[['bug', 'Bug'], ['sugestao', 'Sugestão']], aoMudar:'relatoTipo(this.value)' })}</div>
      ${UI.campo({ id:'rl-tit', rotulo:'Título', exemplo:exTitulo, extra:{ maxlength:160, autocomplete:'off', oninput:'relatoParecidos()' } })}
      <div class="vs-parecidos n-miolo" id="rl-parecidos" aria-live="polite" hidden></div>
      <div class="fld"><label for="rl-corpo">Descrição</label>${mdBarra('rl-corpo')}<textarea id="rl-corpo" rows="7" placeholder="${esc(exCorpo)}"></textarea></div>
      ${UI.campo({ id:'rl-tela', rotulo:'Tela', opcional:true, valor:tela, exemplo:'#/atividades/ORT', info:'Preenchido com a tela de antes desta. Em branco, se não tiver relação.' })}
      <p class="n-ajuda" id="rl-vai">Enviado junto: SOMA ${esc(VERSAO)}, ${esc(nomeDoAparelho())}.</p>
      <p class="n-erro" id="rl-erro" role="alert"></p>
    </div>
    <div class="n-decisao"><a class="btn dir" href="#/versoes/comentarios">Cancelar</a><button class="btn solid" id="rl-btn">Enviar</button></div>
  </form>`;
  vsCarregar();
  focarAoAbrir('#rl-tit', 50);
}
function relatoTipo(t){
  versoes.novo.tipo = t;
  const [titulo, exTitulo, exCorpo] = RL_TIPOS[t];
  $('#rl-h').textContent = titulo; $('#rl-tit').placeholder = exTitulo; $('#rl-corpo').placeholder = exCorpo;
}
/* os relatos parecidos, pelas palavras do título: votar no que existe é
   melhor do que abrir o mesmo de novo */
function relatoParecidos(){
  const el = $('#rl-parecidos'); if (!el) return;
  const palavras = t => new Set(norm(t).split(/[^a-z0-9]+/).filter(w => w.length > 3));
  const q = palavras($('#rl-tit').value);
  const achados = q.size < 2 ? [] : (versoes.relatos || [])
    .map(f => ({ f, n: [...palavras(f.titulo)].filter(w => q.has(w)).length }))
    .filter(x => x.n >= 2).sort((a, b) => b.n - a.n || b.f.votos - a.f.votos).slice(0, 3);
  el.hidden = !achados.length;
  el.innerHTML = achados.length ? `<h2 class="n-rot">Relatos parecidos</h2>${UI.lista(achados.map(({ f }) => UI.item({ href:'#/versoes/comentarios/' + f.id, titulo:f.titulo, detalheHtml:`<span class="vs-sub">${fbCod(f)}<span>${esc((FB_STATUS[f.status] || [f.status])[0])}</span></span>`, fimHtml:relatoVoto(f) })))}` : '';
}
async function relatoEnviar(){
  const titulo = $('#rl-tit').value.trim(), erro = $('#rl-erro'), bt = $('#rl-btn');
  if (!UI.erroNoCampo('rl-tit', titulo.length < 3 ? 'Informe o título.' : '')) return;
  erro.textContent = '';
  await NRO.ocupado(bt, async () => {
    const { data, error } = await sb.rpc('feedback_salvar', { p:{ tipo:versoes.novo.tipo, titulo,
      corpo:$('#rl-corpo').value, versao:VERSAO, tela:$('#rl-tela').value.trim(), aparelho:nomeDoAparelho() } });
    if (error || data?.status !== 'ok'){ erro.textContent = motivoRPC(data, error, 'Não foi possível enviar'); return; }
    toast(`${data.codigo} enviado.`);
    await vsCarregar(true);
    location.hash = '#/versoes/comentarios/' + data.id;
  });
}

/* ---------- um relato ---------- */
async function telaRelato(id, semCarregar){
  if (!semCarregar) $('#main').innerHTML = UI.cab({ voltar:['Bugs e sugestões', '#/versoes/comentarios'], titulo:'Relato' }) + UI.esqueleto(4);
  await vsCarregar(!semCarregar);
  if (route().r !== 'versoes') return;
  if (versoes.erro){ $('#main').innerHTML = topoVersoes('comentarios') + vsErro(); return; }
  const f = (versoes.relatos || []).find(x => x.id === id);
  if (!f){
    $('#main').innerHTML = topoVersoes('comentarios') + `<div class="n-superficie">${UI.vazio({ titulo:'Relato não encontrado.', acaoHtml:'<a class="btn ghost" href="#/versoes/comentarios">Ver todos os relatos</a>' })}</div>`;
    return;
  }
  const [c, v] = await Promise.all([
    sb.from('soma_feedback_comentarios').select('*').eq('feedback_id', id).order('criado_em'),
    sb.from('soma_feedback_votos').select('registro,criado_em').eq('feedback_id', id)
  ]);
  const coms = c.data || [], votos = v.data || [];
  const eu = state.perfil?.registro, meu = f.autor === eu, adm = fbAdmin(), abertoMeu = meu && f.status === 'aberto';
  const autor = fbPessoa(f.autor, f.autor_nome || 'Alguém');
  const liga = (h, t) => `<a class="vs-liga" href="${esc(h)}">${esc(t)}</a>`;
  const fecho = f.resposta || (f.status !== 'aberto' && f.decidido_por) ? `<div class="n-miolo vs-resposta">
      <p class="quem"><b>${esc(FB_STATUS[f.status]?.[0] || f.status)}${f.status === 'feito' && f.versao_feito ? ` na ${liga('#/versoes/' + f.versao_feito, f.versao_feito)}` : ''}${f.status === 'duplicado' && f.duplicado_de ? `: ${liga('#/versoes/comentarios/' + f.duplicado_de, f.duplicado_de_codigo || 'ver o outro')}` : ''}</b>${[f.decidido_por_nome, f.decidido_em && UI.dataCurta(f.decidido_em)].filter(Boolean).map(x => `, ${esc(x)}`).join('')}</p>
      ${f.resposta ? `<div class="md">${md(f.resposta)}</div>` : ''}</div>` : '';
  $('#main').innerHTML = UI.cab({ titulo:f.titulo, voltar:['Bugs e sugestões', '#/versoes/comentarios'], meta:[fbCod(f), fbEstado(f.status)],
      acoes:[abertoMeu ? `<button type="button" class="btn ghost" onclick="relatoEditar(${f.id})">${UI.ic('editar')}Editar</button>` : '',
        abertoMeu || adm ? `<button type="button" class="btn perigo" onclick="relatoExcluir(${f.id})">${UI.ic('excluir')}Excluir</button>` : ''].filter(Boolean) })
    + `<div class="n-objeto vs-relato"><div>
        <section class="n-superficie vs-fala" id="rl-corpo-card"><header>${UI.pessoa(autor, UI.quando(f.criado_em))}</header>
          ${f.corpo ? `<div class="md">${md(f.corpo)}</div>` : '<p class="n-ajuda">Sem descrição.</p>'}${fecho}</section>
        ${UI.secao({ titulo:'Comentários', acaoHtml:coms.length ? `<span class="n-n">${coms.length}</span>` : '', corpoHtml:`
          ${coms.length ? `<ol class="vs-coms">${coms.map(k => { const q = fbPessoa(k.registro); return `<li class="vs-com">${UI.retrato(q)}<div><p><b>${esc(q.nome)}</b> <time datetime="${esc(k.criado_em)}">${esc(UI.quando(k.criado_em))}</time></p><div class="md">${md(k.corpo)}</div></div></li>`; }).join('')}</ol>` : ''}
          ${eu != null ? `<div class="vs-novo"><label class="sr" for="rl-com">Comentário</label>${mdBarra('rl-com')}
            <textarea id="rl-com" rows="3" placeholder="${f.tipo === 'bug' ? 'A tela e o aparelho em que também acontece' : 'Um detalhe, um caso de uso'}"></textarea>
            <div class="n-acoes"><button type="button" class="btn ghost" id="rl-com-btn" onclick="relatoComentar(${f.id})">Comentar</button></div></div>` : coms.length ? '' : '<p class="n-ajuda">Nenhum comentário.</p>'}` })}
      </div><aside class="n-lateral">
        ${UI.secao({ titulo:f.tipo === 'bug' ? 'Também acontece com' : 'Também querem', corpoHtml:`<div class="vs-votos">${relatoVoto(f)}${votos.length ? UI.pessoas(votos.map(x => fbPessoa(x.registro)), 6) : ''}</div>
          ${UI.pares([['Tipo', fbTipo(f)], ['Versão', f.versao && liga('#/versoes/' + f.versao, f.versao)], ['Tela', f.tela && (/^#\/[\w\-/.%]*$/.test(f.tela) ? liga(f.tela, f.tela) : esc(f.tela))], ['Aparelho', esc(f.aparelho || '')]])}` })}
        ${adm ? UI.secao({ id:'rd-card', titulo:'Andamento', corpoHtml:`<div oninput="relatoSujo()" onchange="relatoSujo()">
          ${UI.campo({ id:'rd-st', rotulo:'Situação', valor:f.status, opcoes:Object.entries(FB_STATUS).map(([k, [l]]) => [k, l]), extra:{ onchange:'relatoDecidirCampos()' } })}
          <div id="rd-versao-fld">${UI.campo({ id:'rd-versao', rotulo:'Feito na versão', valor:f.versao_feito || '', exemplo:VERSAO })}</div>
          <div id="rd-dup-fld">${UI.campo({ id:'rd-dup', rotulo:'Duplicado de', valor:f.duplicado_de ?? '', opcoes:[['', 'Escolher'], ...(versoes.relatos || []).filter(x => x.id !== f.id).map(x => [x.id, `${x.codigo} ${x.titulo}`])] })}</div>
          ${UI.campo({ id:'rd-tipo', rotulo:'Tipo', valor:f.tipo, opcoes:[['bug', 'Bug'], ['sugestao', 'Sugestão']] })}
          ${UI.campo({ id:'rd-resp', rotulo:'Resposta', linhas:3, valor:f.resposta || '', exemplo:'O que foi feito, ou por que não' })}
          <p class="n-erro" id="rd-erro" role="alert"></p>
          <div class="vs-registrar"><span class="n-ajuda" id="rd-salvo" role="status">${versoes.registrado === f.id ? 'Registrado agora' : 'Sem alterações'}</span>
            <button type="button" class="btn solid" id="rd-btn" onclick="relatoDecidir(${f.id})" disabled>Registrar</button></div></div>` }) : ''}
      </aside></div>`;
  if (adm){ relatoDecidirCampos(); versoes.rdBase = relatoForm(); }
  versoes.registrado = null;
}
/* o que está no formulário de andamento; o botão só abre quando difere do que foi registrado */
function relatoForm(){
  return JSON.stringify(['#rd-st', '#rd-versao', '#rd-dup', '#rd-tipo', '#rd-resp'].map(s => $(s)?.value ?? ''));
}
function relatoSujo(){
  const sujo = relatoForm() !== versoes.rdBase, bt = $('#rd-btn'), sv = $('#rd-salvo');
  if (bt) bt.disabled = !sujo;
  if (sv) sv.textContent = sujo ? 'Alterações não registradas' : 'Sem alterações';
}
function relatoDecidirCampos(){
  const st = $('#rd-st')?.value;
  const v = $('#rd-versao-fld'), d = $('#rd-dup-fld');
  if (v) v.hidden = st !== 'feito';
  if (d) d.hidden = st !== 'duplicado';
}
async function relatoDecidir(id){
  const bt = $('#rd-btn'), erro = $('#rd-erro');
  bt.disabled = true; erro.textContent = '';
  const st = $('#rd-st').value;
  const { data, error } = await sb.rpc('feedback_decidir', { p:{ id, status:st, tipo:$('#rd-tipo').value,
    resposta:$('#rd-resp').value, versao_feito: st === 'feito' ? ($('#rd-versao').value.trim() || VERSAO) : null,
    duplicado_de: st === 'duplicado' ? $('#rd-dup').value || null : null } });
  bt.disabled = false;
  if (error || data?.status !== 'ok'){
    if (data?.campo === 'duplicado_de') UI.erroNoCampo('rd-dup', 'Escolha o relato original.');
    else erro.textContent = motivoRPC(data, error, 'Não foi possível registrar');
    return;
  }
  toast('Andamento registrado.');
  versoes.registrado = id;   // a tela redesenha com "Registrado agora" e o botão fechado
  await vsCarregar(true); telaRelato(id, true);
}
async function relatoComentar(id){
  const corpo = ($('#rl-com')?.value || '').trim();
  if (!corpo) return $('#rl-com')?.focus();
  await NRO.ocupado($('#rl-com-btn'), async () => {
    const { data, error } = await sb.rpc('feedback_comentar', { p:{ id, corpo } });
    if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível comentar'), true);
    const f = (versoes.relatos || []).find(x => x.id === id); if (f) f.comentarios = (f.comentarios || 0) + 1;
    await telaRelato(id, true);
  });
}
function relatoEditar(id){
  const f = (versoes.relatos || []).find(x => x.id === id); if (!f) return;
  versoes.folha = NRO.folha({ titulo:`Editar ${f.codigo}`, persistente:true,
    corpoHtml:UI.campo({ id:'re-tit', rotulo:'Título', valor:f.titulo, extra:{ maxlength:160 } })
      + `<div class="fld"><label for="re-corpo">Descrição</label>${mdBarra('re-corpo')}<textarea id="re-corpo" rows="9">${esc(f.corpo || '')}</textarea></div><p class="n-erro" id="re-erro" role="alert"></p>`,
    peHtml:`<button type="button" class="btn solid" onclick="relatoSalvarEdicao(${f.id})">Salvar</button><button type="button" class="btn" data-fecha="">Cancelar</button>` });
}
async function relatoSalvarEdicao(id){
  const f = (versoes.relatos || []).find(x => x.id === id); if (!f) return;
  const { data, error } = await sb.rpc('feedback_salvar', { p:{ id, tipo:f.tipo, titulo:$('#re-tit').value, corpo:$('#re-corpo').value } });
  if (error || data?.status !== 'ok'){
    if (data?.campo === 'titulo') UI.erroNoCampo('re-tit', 'Informe o título.');
    else $('#re-erro').textContent = FB_MOTIVO[data?.status] || motivoRPC(data, error, 'Não foi possível salvar');
    return;
  }
  versoes.folha?.close(); toast('Relato atualizado.');
  await vsCarregar(true); telaRelato(id, true);
}
async function relatoExcluir(id){
  const f = (versoes.relatos || []).find(x => x.id === id); if (!f) return;
  if (!await NRO.perguntar({ titulo:`Excluir ${f.codigo}?`, texto:`${f.titulo}. Os votos e os comentários saem junto.`, botao:'Excluir', perigo:true })) return;
  const { data, error } = await sb.rpc('feedback_excluir', { p:{ id } });
  if (error || data?.status !== 'ok') return toast(FB_MOTIVO[data?.status] || motivoRPC(data, error, 'Não foi possível excluir'), true);
  toast(`${f.codigo} excluído.`);
  versoes.relatos = (versoes.relatos || []).filter(x => x.id !== id);
  location.hash = '#/versoes/comentarios';
}

/* ============================================================
   O QUE ESTE MÓDULO SABE ACHAR
   ============================================================ */
registrarBusca({
  fonte:'versoes', rotulo:'Notas de versão',
  buscar: (t) => filtrarSimples([
    ...NOTAS_VERSAO.map(n => ({ titulo:`${n.v} ${n.titulo}`, sub:'Notas de versão' + (n.antes ? `, antes ${n.antes}` : ''),
      href:'#/versoes/' + n.v })),
    ...(versoes.relatos || []).map(f => ({ titulo:f.titulo, sub:`${FB_STATUS[f.status]?.[0] || f.status}, ${f.tipo === 'bug' ? 'bug' : 'sugestão'}`,
      codigo:f.codigo, href:'#/versoes/comentarios/' + f.id }))
  ], t, 6)
});
