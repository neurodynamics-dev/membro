/* Supabase falso: só o suficiente para exercitar o módulo de gestão. */
(function(){
  const DADOS = {
    perfis: [{ id:'u1', nome:'Ana Figueiredo', email:'ana@neurodynamics.dev', papel:'admin', registro:4 }],
    membros: [
      { registro:4,  nome:'Ana Figueiredo', cargo:'Gerente de projeto', departamento:'Engenharia',
        status:'Ativo', grupos:['Órtese','Gestão'], gestor_registro:null, email_nro:'ana@neurodynamics.dev',
        data_ingresso:'2024-03-01', forma_ingresso:'Processo seletivo', bolsa:'FAPEMIG',
        atualizado_em:'2026-09-01T12:00:00Z' },
      { registro:11, nome:'Bruno Tavares', cargo:'Pesquisador', departamento:'Pesquisa',
        status:'Ativo', grupos:['Sinais','NRO_PROJECT_NEBULA'], gestor_registro:4, email_nro:'bruno@neurodynamics.dev' },
      { registro:17, nome:'Carla Mendonça', cargo:'Desenvolvedora', departamento:'Engenharia',
        status:'Em pausa / avaliação', grupos:['Firmware','NRO_MANAGERS'], gestor_registro:4 },
      { registro:23, nome:'Diego Prado', cargo:'Designer', departamento:'Comunicação',
        status:'Desligado', grupos:['Marca'], gestor_registro:4, data_desligamento:'2026-06-30' }
    ],
    tipos_ocorrencia: [{ nome:'Advertência', ativo:true }, { nome:'Elogio', ativo:true }],
    itens_de_acesso: [
      { id:'i1', nome:'LABBIO — porta principal', categoria:'local', ativo:true, ordem:1 },
      { id:'i2', nome:'Google Workspace', categoria:'sistema', ativo:true, ordem:2 },
      { id:'i3', nome:'Termo de confidencialidade', categoria:'documento', ativo:true, ordem:3 },
      { id:'i4', nome:'Acesso biométrico ao LABBIO', categoria:'local', ativo:true, ordem:4, chave:'labbio_biometria' },
    ],
    ocorrencias: [
      { id:'o1', registro:4, tipo:'Mudança de cargo', data:'2026-05-02',
        descricao:'De "Desenvolvedora" para "Gerente de projeto".', responsavel:'Depto. de Pessoal',
        membro:{ nome:'Ana Figueiredo' } }
    ],
    acessos_concedidos: [{ id:'a1', registro:4, item_id:'i1', ativo:true, concedido_em:'2024-03-05', responsavel:'DP' }],
    avaliacoes: [{ id:'v1', registro:4, ciclo:'2026/1', data:'2026-07-01', assiduidade:5,
      comprometimento:4, apontamentos:'Conduziu a integração do grupo.', responsavel:'DP',
      encaminhar_pessoal:false, tratado:false }],
    apontamento_itens: [{ id:'p1', registro:4, data:'2026-09-05', assiduidade:'SUFICIENTE',
      entregas:'SUFICIENTE', sinalizado:false, apontamento_id:'ap1' }],
    apontamentos: [{ id:'ap1', grupo:'Órtese', responsavel:'Ana Figueiredo' }],
    dados_pessoais: [{ registro:4, cpf:'000.000.000-00', curso:'Engenharia de Controle', instituicao:'UFMG' }],
    auditoria: [
      { id:'x1', ocorrido_em:'2026-09-10T14:03:00Z', responsavel_email:'dp@neurodynamics.dev',
        tabela:'membros', registro_ref:'4', operacao:'UPDATE', campo:'cargo',
        valor_anterior:'Desenvolvedora', valor_novo:'Gerente de projeto' },
      { id:'x2', ocorrido_em:'2026-09-09T10:00:00Z', responsavel_email:'dp@neurodynamics.dev',
        tabela:'acessos_concedidos', registro_ref:'11', operacao:'INSERT', campo:'ativo',
        valor_anterior:null, valor_novo:'true' }
    ],
    /* a ordem é a mesma de grupos_visiveis, abaixo: o menu lateral lista
       os quadros da pessoa por ela, não pela ordem em que chegaram */
    /* v19: a árvore do pedido — NRO_LEADERSHIP contém MANAGERS (e a
       Gerência); NRO_PROJECTS contém NEBULA. Os dois guarda-chuvas não
       têm quadro. A Ana (a pessoa logada) não está em nenhum deles, de
       propósito: os quadros do menu dela não mudam. */
    grupos: [
      { id:1, nome:'Órtese', prefixo:'ORT', ativo:true, cor:null, chave:null, reservado:false, ordem:4,
        pai_id:null, quadro:true, responsaveis:[], descricao:null },
      { id:2, nome:'Sinais', prefixo:'SIN', ativo:true, cor:null, chave:null, reservado:false, ordem:3,
        pai_id:null, quadro:true, responsaveis:[], descricao:null },
      { id:3, nome:'Depto de Pessoal', prefixo:'DEP', ativo:true, cor:null,
        chave:'pessoal', reservado:true, ordem:2, pai_id:null, quadro:true, responsaveis:[], descricao:null },
      { id:4, nome:'Gerência', prefixo:'GER', ativo:true, cor:null, chave:null, reservado:true, ordem:1,
        pai_id:5, quadro:true, responsaveis:[], descricao:null },
      { id:5, nome:'NRO_LEADERSHIP', prefixo:'LEA', ativo:true, cor:null, chave:null, reservado:true, ordem:5,
        pai_id:null, quadro:false, responsaveis:[], descricao:'A liderança da equipe: gerência e supervisão.' },
      { id:6, nome:'NRO_MANAGERS', prefixo:'MAN', ativo:true, cor:null, chave:null, reservado:false, ordem:6,
        pai_id:5, quadro:true, responsaveis:[], descricao:null },
      { id:7, nome:'NRO_PROJECTS', prefixo:'PRJ', ativo:true, cor:null, chave:'projetos', reservado:false, ordem:7,
        pai_id:null, quadro:false, responsaveis:[], descricao:'Um subgrupo por projeto.' },
      { id:8, nome:'NRO_PROJECT_NEBULA', prefixo:'NEB', ativo:true, cor:null, chave:null, reservado:false, ordem:8,
        pai_id:7, quadro:true, responsaveis:[11], descricao:null }
    ],
    notificacao_preferencias: [{ registro:4, email_modo:'resumo' }],
    /* a v17 trocou a leitura de "grupos" por "grupos_visiveis", que traz o
       meu nível em cada quadro. O stub simula um admin: edição em tudo,
       menos na Gerência, que está como "nenhum" para exercitar a tela de
       quadro fechado. */
    /* ordem = a hierarquia configurada em Administração -> Grupos.
       Propositalmente NÃO alfabética, para o teste pegar se alguém
       reordenar a lista por conta própria. */
    grupos_visiveis: [
      { id:4, nome:'Gerência',        prefixo:'GER', cor:null, ordem:1, reservado:true,
        chave:null, meu_nivel:'nenhum',  pessoas:3 },
      { id:3, nome:'Depto de Pessoal', prefixo:'DEP', cor:null, ordem:2, reservado:true,
        chave:'pessoal', meu_nivel:'edicao', pessoas:1 },
      { id:2, nome:'Sinais',           prefixo:'SIN', cor:null, ordem:3, reservado:false,
        chave:null, meu_nivel:'leitura', pessoas:1 },
      { id:1, nome:'Órtese',           prefixo:'ORT', cor:null, ordem:4, reservado:false,
        chave:null, meu_nivel:'edicao',  pessoas:2 }
    ],
    grupo_acessos: [{ grupo_id:4, registro:11, nivel:'leitura', concedido_por:4 }],
    /* o papel de cada grupo (2.18.0) */
    grupo_papeis: [{ grupo_id:3, papel:'pessoal' }],
    atividades_quadro: [
      { id:'t9', codigo:'DEP-1', grupo_id:3, grupo:'Depto de Pessoal', grupo_prefixo:'DEP', seq:1,
        titulo:'SOL26-0001 — Acesso ao LABBIO', descricao:'Carla Mendonça abriu uma solicitação de acesso.',
        status:'a_fazer', prioridade:'media', responsavel:null, responsavel_nome:null,
        criado_por:17, criado_por_nome:'Carla Mendonça', prazo:null, sinalizada:false,
        ordem:500, arquivada:false, comentarios:0, atrasada:false, criado_em:'2026-09-20T09:00:00Z',
        origem_tipo:'solicitacao', origem_id:'s1', pessoas:[], etiquetas:[], check_total:0, check_feitos:0 },
      { id:'t1', codigo:'ORT-1', grupo_id:1, grupo:'Órtese', grupo_prefixo:'ORT', seq:1,
        titulo:'Calibrar o encoder', descricao:'Bancada 2.', status:'fazendo', prioridade:'alta',
        responsavel:11, responsavel_nome:'Bruno Tavares', criado_por:4, criado_por_nome:'Ana Figueiredo',
        prazo:'2026-09-10', estimativa_h:4, sinalizada:true, sinalizada_motivo:'Bloqueada pelo fornecedor',
        ordem:1000, arquivada:false, comentarios:2, atrasada:true, criado_em:'2026-09-01T10:00:00Z',
        descricao:'Bancada 2, com o **multímetro** novo.\n\n- [x] pedir o cabo\n- [ ] trocar o conector',
        pessoas:[4], etiquetas:['Firmware', 'Bancada 2'], check_total:3, check_feitos:1 },
      { id:'t2', codigo:'ORT-2', grupo_id:1, grupo:'Órtese', grupo_prefixo:'ORT', seq:2,
        titulo:'Revisar o firmware', status:'a_fazer', prioridade:'media', responsavel:17,
        responsavel_nome:'Carla Mendonça', criado_por:4, criado_por_nome:'Ana Figueiredo',
        prazo:null, sinalizada:false, ordem:2000, arquivada:false, comentarios:0, atrasada:false,
        criado_em:'2026-09-05T10:00:00Z', pessoas:[], etiquetas:['Firmware'], check_total:0, check_feitos:0 },
      { id:'t3', codigo:'ORT-3', grupo_id:1, grupo:'Órtese', grupo_prefixo:'ORT', seq:3,
        titulo:'Montar a bancada', status:'concluida', prioridade:'baixa', responsavel:4,
        responsavel_nome:'Ana Figueiredo', criado_por:4, criado_por_nome:'Ana Figueiredo',
        sinalizada:false, ordem:3000, arquivada:false, comentarios:0, atrasada:false,
        criado_em:'2026-08-20T10:00:00Z', pessoas:[], etiquetas:[], check_total:0, check_feitos:0 },
      /* 2.17.0: um cartão arquivado, que a lista de arquivadas mostra e restaura */
      { id:'t5', codigo:'ORT-4', grupo_id:1, grupo:'Órtese', grupo_prefixo:'ORT', seq:4,
        titulo:'Trocar o cabo do sensor', status:'a_fazer', prioridade:'media', responsavel:null,
        responsavel_nome:null, criado_por:4, criado_por_nome:'Ana Figueiredo', sinalizada:false, ordem:4000,
        arquivada:true, comentarios:0, atrasada:false, criado_em:'2026-09-02T10:00:00Z', atualizado_em:'2026-09-18T10:00:00Z',
        pessoas:[], etiquetas:[], check_total:0, check_feitos:0 },
      { id:'t4', codigo:'SIN-1', grupo_id:2, grupo:'Sinais', grupo_prefixo:'SIN', seq:1,
        titulo:'Filtro passa-faixa', status:'backlog', prioridade:'media', responsavel:null,
        responsavel_nome:null, criado_por:11, criado_por_nome:'Bruno Tavares',
        sinalizada:false, ordem:1000, arquivada:false, comentarios:0, atrasada:false,
        criado_em:'2026-09-08T10:00:00Z', pessoas:[], etiquetas:[], check_total:0, check_feitos:0 }
    ],
    atividade_comentarios: [
      { id:'c1', atividade_id:'t1', registro:4, corpo:'Fornecedor respondeu?', mencionados:[11],
        criado_em:'2026-09-12T09:00:00Z' },
      { id:'c2', atividade_id:'t1', registro:11, corpo:'Ainda não. Vou cobrar hoje.',
        mencionados:[], criado_em:'2026-09-15T14:00:00Z' }
    ],
    atividade_log: [
      { id:1, atividade_id:'t1', registro:4, tipo:'criou', para:'ORT-1', criado_em:'2026-09-01T10:00:00Z' },
      { id:2, atividade_id:'t1', registro:4, tipo:'atribuiu', campo:'responsavel', para:'Bruno Tavares', criado_em:'2026-09-01T10:01:00Z' },
      { id:3, atividade_id:'t1', registro:11, tipo:'moveu', campo:'status', de:'a_fazer', para:'fazendo', criado_em:'2026-09-03T08:00:00Z' },
      { id:4, atividade_id:'t1', registro:4, tipo:'sinalizou', para:'Bloqueada pelo fornecedor', criado_em:'2026-09-16T11:00:00Z' }
    ],
    atividade_seguidores: [{ atividade_id:'t1', registro:4 }, { atividade_id:'t1', registro:11 }],
    /* 2.17.0: a checklist do ORT-1 */
    atividade_checklists: [{ id:'ck1', atividade_id:'t1', titulo:'Antes de ligar', ordem:1 }],
    atividade_checklist_itens: [
      { id:'ci1', checklist_id:'ck1', texto:'Conferir a fonte', feito:true, ordem:1, feito_por:4 },
      { id:'ci2', checklist_id:'ck1', texto:'Aterrar a bancada', feito:false, ordem:2 },
      { id:'ci3', checklist_id:'ck1', texto:'Medir a tensão, ver NRO-PES-007', feito:false, ordem:3 }
    ],
    /* 2.17.0: bugs e sugestões */
    soma_feedback_lista: [
      { id:1, tipo:'bug', codigo:'BUG-1', titulo:'O quadro não abre no celular', corpo:'Fica girando.\n\n1. Abrir **Atividades**\n2. Esperar',
        versao:'2.16.0', tela:'#/atividades/ORT', aparelho:'Safari no iPhone', status:'aberto', autor:11, autor_nome:'Bruno Tavares',
        votos:2, votei:false, comentarios:1, criado_em:'2026-09-27T10:00:00Z', atualizado_em:'2026-09-27T10:00:00Z' },
      { id:2, tipo:'sugestao', codigo:'SUG-2', titulo:'Filtrar o quadro por etiqueta', corpo:'Para achar o que é de firmware.',
        versao:'2.16.0', status:'planejado', autor:17, autor_nome:'Carla Mendonça', votos:5, votei:true, comentarios:0,
        resposta:'Entra na próxima versão.', decidido_por:4, decidido_por_nome:'Ana Figueiredo', decidido_em:'2026-09-28T10:00:00Z',
        criado_em:'2026-09-26T10:00:00Z', atualizado_em:'2026-09-28T10:00:00Z' },
      { id:3, tipo:'bug', codigo:'BUG-3', titulo:'O placar não conta o feriado', status:'feito', versao_feito:'2.16.0',
        autor:4, autor_nome:'Ana Figueiredo', votos:0, votei:false, comentarios:0, criado_em:'2026-09-20T10:00:00Z' }
    ],
    soma_feedback_comentarios: [{ id:'fc1', feedback_id:1, registro:17, corpo:'No Android também.', criado_em:'2026-09-27T12:00:00Z' }],
    soma_feedback_votos: [{ feedback_id:1, registro:17 }, { feedback_id:1, registro:23 }, { feedback_id:2, registro:4 }],
    atividades_carga: [
      { registro:11, nome:'Bruno Tavares', abertas:3, fazendo:1, atrasadas:1, sinalizadas:1, horas_abertas:12 },
      { registro:17, nome:'Carla Mendonça', abertas:1, fazendo:0, atrasadas:0, sinalizadas:0, horas_abertas:0 }
    ],
    notificacoes: [
      { id:1, registro:4, tipo:'atividade_sinalizada', titulo:'ORT-1 — Calibrar o encoder',
        corpo:'Bloqueada pelo fornecedor', href:'#/atividades/card/ORT-1', lida:false,
        criado_em:'2026-09-16T11:00:00Z' },
      { id:2, registro:4, tipo:'atividade_comentario', titulo:'ORT-1 — Calibrar o encoder',
        corpo:'Novo comentário.', href:'#/atividades/card/ORT-1', lida:true,
        criado_em:'2026-09-15T14:00:00Z' }
    ],
    /* o site (2.21.0): a Nebula ligada ao projeto NEBULA do SOMA, com um
       número no ar e uma apresentação em rascunho do Bruno, supervisor */
    site_projetos: [
      { id:'p1', nome:'Nebula', slug:'nebula', status:'In progress', ordem:10, tags:['EEG'], publicado:true,
        familia:'dendrito', animacao:'nebula', projeto_id:'pj1', imagem_url:null,
        tagline:'Think of the movement, and the muscle answers.', tagline_pt:'Pensar no movimento, e o músculo responde.',
        resumo:'A brain-computer interface.', resumo_pt:'Uma interface cérebro-máquina.', descricao:'…', descricao_pt:'…',
        atualizado_em:'2026-10-01T12:00:00Z' },
      { id:'p2', nome:'Órtese ativa', slug:'ortese-ativa', status:'Prototype', ordem:20,
        tags:['FES'], publicado:false, tagline:'Walk again', resumo:'…', descricao:'…' }
    ],
    site_projeto_numeros: [
      { id:'n1', site_projeto_id:'p1', valor:15, valor_ate:null, casas:0, prefixo:'mais_de', unidade:'milhoes', origem:'literatura',
        rotulo:'people live with a spinal cord injury worldwide', rotulo_pt:'de pessoas vivem com lesão medular no mundo',
        fonte:'World Health Organization, Spinal cord injury fact sheet', fonte_url:'https://www.who.int/news-room/fact-sheets/detail/spinal-cord-injury',
        ordem:10, publicado:true, criado_em:'2026-10-01T12:00:00Z' }
    ],
    site_projeto_saidas: [
      { id:'s1', site_projeto_id:'p1', tipo:'apresentacao', titulo:'BCI-FES Integration for Motor Rehabilitation', veiculo:'CBEB 2026',
        situacao:'apresentado', data:null, url:null, imagem_url:null, nota_pt:'Revisão de escopo apresentada no CBEB.',
        ordem:10, publicado:false, criado_por:11, criado_em:'2026-10-02T12:00:00Z' }
    ],
    eventos: [{ id:'e1', numero:12, titulo:'Reunião geral', tipo:'Reunião geral',
      data:'2026-10-05', hora:'14:00 às 15:30', hora_inicio:'14:00:00', hora_fim:'15:30:00',
      local:'LABBIO', meet_url:'https://meet.google.com/abc', pauta:'Fechamento do semestre',
      deliberacoes:null, status:'Preparação', owner_registro:4, recorrencia:'Única',
      grupos:['Órtese'], visibilidade:'equipe' }],
    evento_participantes: [
      { id:'pp1', missao_id:'e1', registro:11, resposta:'vou', presente:null,
        membro:{ nome:'Bruno Tavares', cargo:'Pesquisador' } },
      { id:'pp2', missao_id:'e1', registro:17, resposta:'talvez', presente:null,
        membro:{ nome:'Carla Mendonça', cargo:'Desenvolvedora' } }
    ],
    evento_checklist: [
      { id:'ck1', missao_id:'e1', item:'Reservar o auditório pelo SisCAS', feito:true, ordem:10 },
      { id:'ck2', missao_id:'e1', item:'Enviar convite com RSVP', feito:true, ordem:20 },
      { id:'ck3', missao_id:'e1', item:'Imprimir a lista de presença', feito:false, ordem:30 }
    ],
    portal_avisos: [],
    portal_documentos: [
      { id:'d1', titulo:'Estatuto', categoria:'institucional', url:'https://drive.google.com/e',
        publicado:true, ordem:1 },
      { id:'d2', titulo:'Guia do primeiro mês', categoria:'guia', url:'https://drive.google.com/g',
        publicado:true, ordem:2 }
    ],
    portal_solicitacoes: [],
    /* OKRs: dois estratégicos, o OE1 desdobrado em dois táticos e um
       operacional — o bastante para a cadeia, os irmãos e o progresso */
    okr_objetivos: [
      { id:'k1', codigo:'OE1', titulo:'Consolidar a equipe de pesquisa', nivel:'estrategico', pai_id:null,
        eixo:'Gestão', ano:2026, prazo:'2026-12-31', status:'Em andamento', responsaveis:[4], ordem:10,
        descricao:'Critério: 20 membros ativos até dezembro.', atualizado_em:'2026-09-10T12:00:00Z' },
      { id:'k2', codigo:'OE2', titulo:'Publicar dois artigos em periódico', nivel:'estrategico', pai_id:null,
        eixo:'Científico', ano:2026, prazo:'2026-11-30', status:'Não iniciado', responsaveis:[11], ordem:20,
        atualizado_em:'2026-09-01T12:00:00Z' },
      { id:'k3', codigo:'OT1.1', titulo:'Fechar o processo seletivo 2026', nivel:'tatico', pai_id:'k1',
        eixo:'Gestão', ano:2026, prazo:'2026-10-15', status:'Concluído', responsaveis:[4,17], ordem:10,
        atualizado_em:'2026-09-12T12:00:00Z' },
      { id:'k4', codigo:'OT1.2', titulo:'Treinar os trainees na bancada', nivel:'tatico', pai_id:'k1',
        eixo:'Formação', ano:2026, prazo:'2026-12-10', status:'Em risco', responsaveis:[11], ordem:20,
        atualizado_em:'2026-09-14T12:00:00Z' },
      { id:'k5', codigo:'OP1.2.1', titulo:'Montar o roteiro de treinamento', nivel:'operacional', pai_id:'k4',
        eixo:'Formação', ano:2026, prazo:null, status:'Em andamento', responsaveis:[], ordem:10,
        atualizado_em:'2026-09-15T12:00:00Z' }
    ],
    okr_comentarios: [
      { id:'kc1', objetivo_id:'k1', autor:'Ana Figueiredo', registro:4, texto:'Faltam 3 vagas.', tipo:'comentario',
        criado_em:'2026-09-10T12:00:00Z' },
      { id:'kc2', objetivo_id:'k1', autor:'Ana Figueiredo', registro:4, texto:'Status alterado de "Não iniciado" para "Em andamento".',
        tipo:'sistema', criado_em:'2026-09-01T12:00:00Z' }
    ],
    /* Processo seletivo: uma edição com quatro candidatos em fases
       diferentes, horários de dinâmica e entrevista, uma avaliação */
    ps_edicoes: [
      { id:'ed1', nome:'Processo Seletivo 2026', slug:'ps-2026', descricao:'Edição do segundo semestre.',
        inscricoes_inicio:'2026-08-01', inscricoes_fim:'2026-08-31', status:'publicada', edital_url:null,
        areas:['Hardware','Software','Mecânica','Simulação','Eletrônica'], criado_em:'2026-07-20T12:00:00Z' }
    ],
    ps_candidatos: [
      { id:'c1', edicao_id:'ed1', numero:1, protocolo:'PS26-001', nome:'Joana Ribeiro', email:'joana@ufmg.br',
        telefone:'31 90000-0001', curso:'Eng. Elétrica', periodo:'5º', status:'inscrito',
        areas_interesse:['Hardware'], competencias:['Arduino'], competencias_desejadas:['PCB'],
        instituicao:'UFMG', disponibilidade:'12 h por semana, manhã', como_soube:'Instagram', data_nascimento:'2005-03-14', cidade_origem:'Contagem', github:'github.com/exemplo',
        motivacao:'Quero trabalhar com aquisição de sinais. Montei um eletrocardiógrafo de três derivações na iniciação e parei no ruído da rede.', background:'Monitora de Circuitos Elétricos. Um ano na equipe de robótica, na parte de potência.',
        criado_em:'2026-08-03T10:00:00Z' },
      { id:'c2', edicao_id:'ed1', numero:2, protocolo:'PS26-002', nome:'Marcos Lima', email:'marcos@ufmg.br',
        curso:'Eng. de Controle', periodo:'3º', status:'deferido', areas_interesse:['Software'],
        criado_em:'2026-08-04T10:00:00Z' },
      { id:'c3', edicao_id:'ed1', numero:3, protocolo:'PS26-003', nome:'Paula Souza', email:'paula@ufmg.br',
        curso:'Eng. Biomédica', periodo:'7º', status:'aprovado_dinamica', criado_em:'2026-08-05T10:00:00Z' },
      { id:'c4', edicao_id:'ed1', numero:4, protocolo:'PS26-004', nome:'Rafael Dias', email:'rafael@ufmg.br',
        curso:'Física', periodo:'2º', status:'trainee', criado_em:'2026-08-06T10:00:00Z' }
    ],
    ps_etapas: [
      { id:'et1', edicao_id:'ed1', titulo:'Inscrições', data_inicio:'2026-08-01', data_fim:'2026-08-31', fase:'inscricao', ordem:10 },
      { id:'et2', edicao_id:'ed1', titulo:'Dinâmicas em grupo', data_inicio:'2026-10-05', data_fim:'2026-10-09', fase:'dinamica', ordem:20 }
    ],
    ps_slots: [
      { id:'s1', edicao_id:'ed1', fase:'dinamica', data:'2026-10-05', hora_inicio:'18:00:00', hora_fim:'19:30:00',
        capacidade:8, local:'LABBIO', ativo:true, codigo:'KXQT' },
      { id:'s2', edicao_id:'ed1', fase:'entrevista', data:'2026-10-20', hora_inicio:'14:00:00', hora_fim:'14:30:00',
        capacidade:1, local:'Sala 2', ativo:true, codigo:null }
    ],
    ps_agendamentos: [
      { id:'ag1', slot_id:'s1', candidato_id:'c2', fase:'dinamica', compareceu:null,
        slot:{ id:'s1', edicao_id:'ed1', data:'2026-10-05', hora_inicio:'18:00:00', hora_fim:'19:30:00', local:'LABBIO' } }
    ],
    ps_publicacoes: [
      { id:'pb1', edicao_id:'ed1', tipo:'edital', titulo:'Edital nº 01/2026', corpo:null, url_anexo:null,
        publicado:true, publicado_em:'2026-07-25T12:00:00Z', criado_em:'2026-07-24T12:00:00Z' },
      { id:'pb2', edicao_id:'ed1', tipo:'resultado_dinamica', titulo:'Resultado da 1ª fase', corpo:null,
        url_anexo:null, publicado:false, publicado_em:null, criado_em:'2026-09-20T12:00:00Z' }
    ],
    ps_avaliacoes: [
      { id:'av1', candidato_id:'c3', fase:'dinamica', criterios:{'Comunicação':4,'Proatividade':5}, nota:4.5,
        parecer:'Puxou o grupo.', recomendacao:'aprovar', avaliador_id:'u9', avaliador:'Bruno Tavares',
        ps_candidatos:{ edicao_id:'ed1' } }
    ],
    ps_faq: [
      { id:'fq1', pergunta:'Preciso ser aluno da UFMG?', resposta:'Não.', ordem:10, edicao_id:null, publicada:true }
    ],
    ps_competencias: [
      { id:'cp1', grupo:'Hardware', nome:'Arduino', ativa:true, ordem:10 },
      { id:'cp2', grupo:'Hardware', nome:'PCB', ativa:true, ordem:20 },
      { id:'cp3', grupo:'Software', nome:"Python d'água", ativa:true, ordem:30 }
    ],
    ps_din_config: [
      { edicao_id:'ed1', titulo:'Dinâmica em grupo', desafio_titulo:'Sprint da bancada', minutos_total:75,
        tam_grupo:5, tolerancia_antes:30, tolerancia_depois:30 }
    ],
    ps_din_itens: [
      { id:'di1', tipo:'bloco', ordem:10, edicao_id:'ed1', slot_id:null, ativo:true,
        dados:{ nome:'Abertura', minutos:10, fala:['Apresente a equipe'] } },
      { id:'di2', tipo:'bloco', ordem:20, edicao_id:'ed1', slot_id:null, ativo:true,
        dados:{ nome:'Desafio', minutos:50, fala:['Distribua os casos'] } },
      { id:'di3', tipo:'avaliador', ordem:10, edicao_id:'ed1', slot_id:'s1', ativo:true,
        dados:{ registro:11, nome:'Bruno Tavares', cargo:'Pesquisador', curso:'', foto_url:'', fala:'' } }
    ],
    portal_ouvidoria: [], portal_agendas: [],

    /* v20: projetos e controle de arquivos. O NEBULA é a equipe do grupo
       NRO_PROJECT_NEBULA (Bruno, supervisor). O rol tem o que a tela
       precisa mostrar: templates (PUB-002, PUB-003, PRO-001, PRO-003),
       um procedimento com a Rev. C pendente e um checklist filho dele,
       um registro que usa uma revisão antiga do template, e um PN do
       projeto ainda em rascunho. */
    projetos: [
      { id:'pj1', codigo:'NEBULA', nome:'Nebula', descricao:'Órtese para membro superior, com estimulação elétrica.',
        grupo_id:8, supervisor:11, logo_semente:'nebula', status:'ativo', criado_em:'2026-08-01T12:00:00Z' }
    ],
    doc_emissores: [
      { prefixo:'PUB', nome:'Geral', grupo_id:null, ordem:0 },
      { prefixo:'PES', nome:'Departamento de Pessoal', grupo_id:3, ordem:1 },
      { prefixo:'PRO', nome:'Departamento de Pesquisa e Desenvolvimento', grupo_id:null, ordem:2 }
    ],
    doc_series: [
      { id:'s-pub2', prefixo:'PUB', sn:2, titulo:'TEMPLATE DE DOCUMENTOS E REGISTROS', tipo:'documento', subtipo:'template', classe:'publico', multiplo:false, grupo_revisor:null, grupos_leitura:[] },
      { id:'s-pub3', prefixo:'PUB', sn:3, titulo:'ATA DE REUNIÃO', tipo:'registro', subtipo:'ata', classe:'publico', multiplo:true, grupo_revisor:null, grupos_leitura:[] },
      { id:'s-pes4', prefixo:'PES', sn:4, titulo:'MANUAL DO MEMBRO', tipo:'documento', subtipo:'manual', classe:'publico', multiplo:false, grupo_revisor:null, grupos_leitura:[],
        descricao:'Na NRO-PUB-001 estava como INEXISTENTE: previsto, ainda sem arquivo.' },
      { id:'s-pes5', prefixo:'PES', sn:5, titulo:'QUADRO DE PESSOAL', tipo:'documento', subtipo:'planilha', classe:'confidencial', multiplo:false, grupo_revisor:6, grupos_leitura:[3] },
      { id:'s-pes7', prefixo:'PES', sn:7, titulo:'PROCEDIMENTO DE DESLIGAMENTO', tipo:'documento', subtipo:'procedimento', classe:'publico', multiplo:false, grupo_revisor:null, grupos_leitura:[] },
      { id:'s-pes14', prefixo:'PES', sn:14, titulo:'CHECKLIST DE OFFBOARDING', tipo:'documento', subtipo:'checklist', classe:'publico', multiplo:false, grupo_revisor:null, grupos_leitura:[] },
      { id:'s-pro1', prefixo:'PRO', sn:1, titulo:'TERMO DE ABERTURA DE PROJETO', tipo:'documento', subtipo:'relatorio', classe:'controlado', multiplo:true, grupo_revisor:null, grupos_leitura:[] },
      { id:'s-pro3', prefixo:'PRO', sn:3, titulo:'RELATÓRIO DE EXECUÇÃO DE TESTES', tipo:'registro', subtipo:'relatorio', classe:'controlado', multiplo:true, grupo_revisor:null, grupos_leitura:[] },
      { id:'s-pro4', prefixo:'PRO', sn:4, titulo:'(USRS) USER AND SYSTEM REQUIREMENTS SPECIFICATION', tipo:'documento', subtipo:'planilha', classe:'controlado', multiplo:true, grupo_revisor:null, grupos_leitura:[] }
    ],
    doc_rol: [
      { id:'a-pub2', codigo:'NRO-PUB-002', pn:null, serie_id:'s-pub2', prefixo:'PUB', sn:2, titulo:'TEMPLATE DE DOCUMENTOS E REGISTROS', serie_titulo:'TEMPLATE DE DOCUMENTOS E REGISTROS', complemento:null,
        tipo:'documento', subtipo:'template', classe:'publico', multiplo:false, natureza:'template', status:'ativo', rev_vigente:'A', rev_pendente:null,
        template_id:null, template_codigo:null, template_rev:null, template_rev_atual:null, projeto_id:null, projeto_codigo:null, projeto_nome:null,
        autor:null, autor_nome:'BRUNO.TAVARES', criado_em:'2026-04-07T00:00:00Z', alterado_em:'2026-04-07T00:00:00Z', alterado_nome:'BRUNO.TAVARES',
        grupo_revisor:null, grupos_leitura:[], n_pns:0 },
      { id:'a-pub3', codigo:'NRO-PUB-003', pn:null, serie_id:'s-pub3', prefixo:'PUB', sn:3, titulo:'ATA DE REUNIÃO', serie_titulo:'ATA DE REUNIÃO', complemento:null,
        tipo:'registro', subtipo:'ata', classe:'publico', multiplo:true, natureza:'template', status:'ativo', rev_vigente:'A', rev_pendente:null,
        template_id:'a-pub2', template_codigo:'NRO-PUB-002', template_rev:'A', template_rev_atual:'A', projeto_id:null,
        autor:null, autor_nome:'BRUNO.TAVARES', criado_em:'2026-04-13T00:00:00Z', alterado_em:'2026-04-13T00:00:00Z', alterado_nome:'BRUNO.TAVARES',
        grupo_revisor:null, grupos_leitura:[], n_pns:1 },
      { id:'a-pub3-1', codigo:'NRO-PUB-003-1', pn:1, serie_id:'s-pub3', prefixo:'PUB', sn:3, titulo:'ATA DE REUNIÃO — reunião geral de setembro', serie_titulo:'ATA DE REUNIÃO', complemento:'reunião geral de setembro',
        tipo:'registro', subtipo:'ata', classe:'publico', multiplo:true, natureza:'registro', status:'ativo', rev_vigente:null, rev_pendente:null,
        template_id:'a-pub3', template_codigo:'NRO-PUB-003', template_rev:'A', template_rev_atual:'A', projeto_id:null,
        autor:17, autor_nome:'Carla Mendonça', criado_em:'2026-09-08T12:00:00Z', alterado_em:'2026-09-09T12:00:00Z', alterado_nome:'Ana Figueiredo',
        grupo_revisor:null, grupos_leitura:[], n_pns:0 },
      { id:'a-pes4', codigo:'NRO-PES-004', pn:null, serie_id:'s-pes4', prefixo:'PES', sn:4, titulo:'MANUAL DO MEMBRO', serie_titulo:'MANUAL DO MEMBRO', complemento:null,
        tipo:'documento', subtipo:'manual', classe:'publico', multiplo:false, natureza:'documento', status:'rascunho', rev_vigente:null, rev_pendente:null,
        template_id:null, template_rev:null, projeto_id:null, autor:null, autor_nome:null, criado_em:'2026-03-01T00:00:00Z',
        alterado_em:'2026-03-01T00:00:00Z', alterado_nome:'NRO-PUB-001', grupo_revisor:null, grupos_leitura:[], n_pns:0 },
      { id:'a-pes5', codigo:'NRO-PES-005', pn:null, serie_id:'s-pes5', prefixo:'PES', sn:5, titulo:'QUADRO DE PESSOAL', serie_titulo:'QUADRO DE PESSOAL', complemento:null,
        tipo:'documento', subtipo:'planilha', classe:'confidencial', multiplo:false, natureza:'documento', status:'ativo', rev_vigente:'A', rev_pendente:null,
        template_id:null, template_rev:null, projeto_id:null, autor:null, autor_nome:'BRUNO.TAVARES', criado_em:'2026-03-07T00:00:00Z',
        alterado_em:'2026-03-28T00:00:00Z', alterado_nome:'CARLA MENDONÇA', grupo_revisor:6, grupos_leitura:[3], n_pns:0 },
      { id:'a-pes7', codigo:'NRO-PES-007', pn:null, serie_id:'s-pes7', prefixo:'PES', sn:7, titulo:'PROCEDIMENTO DE DESLIGAMENTO', serie_titulo:'PROCEDIMENTO DE DESLIGAMENTO', complemento:null,
        tipo:'documento', subtipo:'procedimento', classe:'publico', multiplo:false, natureza:'documento', status:'ativo', rev_vigente:'B', rev_pendente:'C',
        template_id:'a-pub2', template_codigo:'NRO-PUB-002', template_rev:'A', template_rev_atual:'A', projeto_id:null,
        autor:4, autor_nome:'Ana Figueiredo', criado_em:'2026-03-08T00:00:00Z', alterado_em:'2026-09-20T10:00:00Z', alterado_nome:'Bruno Tavares',
        grupo_revisor:null, grupos_leitura:[], n_pns:0 },
      { id:'a-pes14', codigo:'NRO-PES-014', pn:null, serie_id:'s-pes14', prefixo:'PES', sn:14, titulo:'CHECKLIST DE OFFBOARDING', serie_titulo:'CHECKLIST DE OFFBOARDING', complemento:null,
        tipo:'documento', subtipo:'checklist', classe:'publico', multiplo:false, natureza:'documento', status:'ativo', rev_vigente:'A', rev_pendente:null,
        template_id:null, template_rev:null, projeto_id:null, autor:4, autor_nome:'Ana Figueiredo', criado_em:'2026-04-06T00:00:00Z',
        alterado_em:'2026-04-06T00:00:00Z', alterado_nome:'Ana Figueiredo', grupo_revisor:null, grupos_leitura:[], n_pns:0 },
      { id:'a-pro1', codigo:'NRO-PRO-001', pn:null, serie_id:'s-pro1', prefixo:'PRO', sn:1, titulo:'TERMO DE ABERTURA DE PROJETO', serie_titulo:'TERMO DE ABERTURA DE PROJETO', complemento:null,
        tipo:'documento', subtipo:'relatorio', classe:'controlado', multiplo:true, natureza:'template', status:'ativo', rev_vigente:'A', rev_pendente:null,
        template_id:null, template_rev:null, projeto_id:null, autor:null, autor_nome:'BRUNO.TAVARES', criado_em:'2026-04-01T00:00:00Z',
        alterado_em:'2026-04-01T00:00:00Z', alterado_nome:'BRUNO.TAVARES', grupo_revisor:null, grupos_leitura:[], n_pns:1 },
      { id:'a-pro1-1', codigo:'NRO-PRO-001-1', pn:1, serie_id:'s-pro1', prefixo:'PRO', sn:1, titulo:'TERMO DE ABERTURA DE PROJETO', serie_titulo:'TERMO DE ABERTURA DE PROJETO', complemento:null,
        tipo:'documento', subtipo:'relatorio', classe:'controlado', multiplo:true, natureza:'documento', status:'rascunho', rev_vigente:null, rev_pendente:null,
        template_id:'a-pro1', template_codigo:'NRO-PRO-001', template_rev:'A', template_rev_atual:'A', projeto_id:'pj1', projeto_codigo:'NEBULA', projeto_nome:'Nebula',
        autor:11, autor_nome:'Bruno Tavares', criado_em:'2026-09-02T12:00:00Z', alterado_em:'2026-09-02T12:00:00Z', alterado_nome:'Bruno Tavares',
        grupo_revisor:null, grupos_leitura:[], n_pns:0 },
      { id:'a-pro3', codigo:'NRO-PRO-003', pn:null, serie_id:'s-pro3', prefixo:'PRO', sn:3, titulo:'RELATÓRIO DE EXECUÇÃO DE TESTES', serie_titulo:'RELATÓRIO DE EXECUÇÃO DE TESTES', complemento:null,
        tipo:'registro', subtipo:'relatorio', classe:'controlado', multiplo:true, natureza:'template', status:'ativo', rev_vigente:'B', rev_pendente:null,
        template_id:null, template_rev:null, projeto_id:null, autor:null, autor_nome:'BRUNO.TAVARES', criado_em:'2026-04-13T00:00:00Z',
        alterado_em:'2026-09-01T00:00:00Z', alterado_nome:'Ana Figueiredo', grupo_revisor:null, grupos_leitura:[], n_pns:1 },
      { id:'a-pro3-1', codigo:'NRO-PRO-003-1', pn:1, serie_id:'s-pro3', prefixo:'PRO', sn:3, titulo:'RELATÓRIO DE EXECUÇÃO DE TESTES — bancada 2', serie_titulo:'RELATÓRIO DE EXECUÇÃO DE TESTES', complemento:'bancada 2',
        tipo:'registro', subtipo:'relatorio', classe:'controlado', multiplo:true, natureza:'registro', status:'ativo', rev_vigente:null, rev_pendente:null,
        template_id:'a-pro3', template_codigo:'NRO-PRO-003', template_rev:'A', template_rev_atual:'B', projeto_id:'pj1', projeto_codigo:'NEBULA', projeto_nome:'Nebula',
        autor:11, autor_nome:'Bruno Tavares', criado_em:'2026-08-20T12:00:00Z', alterado_em:'2026-08-22T12:00:00Z', alterado_nome:'Ana Figueiredo',
        grupo_revisor:null, grupos_leitura:[], n_pns:0 },
      { id:'a-pro4', codigo:'NRO-PRO-004', pn:null, serie_id:'s-pro4', prefixo:'PRO', sn:4, titulo:'(USRS) USER AND SYSTEM REQUIREMENTS SPECIFICATION', serie_titulo:'(USRS) USER AND SYSTEM REQUIREMENTS SPECIFICATION', complemento:null,
        tipo:'documento', subtipo:'planilha', classe:'controlado', multiplo:true, natureza:'template', status:'ativo', rev_vigente:'A', rev_pendente:null,
        template_id:null, template_rev:null, projeto_id:null, autor:null, autor_nome:'BRUNO.TAVARES', criado_em:'2026-06-04T00:00:00Z',
        alterado_em:'2026-06-04T00:00:00Z', alterado_nome:'BRUNO.TAVARES', grupo_revisor:null, grupos_leitura:[], n_pns:0 }
    ],
    doc_padrao_projeto: [
      { serie_id:'s-pro1', ordem:1, quantidade:'um' },
      { serie_id:'s-pro4', ordem:2, quantidade:'um' },
      { serie_id:'s-pro3', ordem:3, quantidade:'varios' }
    ],
    doc_revisoes: [
      { id:'r-pub2-a', arquivo_id:'a-pub2', rev:'A', estado:'aprovada', caminho:null, enviado_nome:'BRUNO.TAVARES', enviado_em:'2026-04-07T00:00:00Z',
        revisor_nome:null, revisado_em:'2026-04-07T00:00:00Z', mudancas:'Versão inicial, registrada na NRO-PUB-001.', relacionados:[], importada:true },
      { id:'r-pub3-a', arquivo_id:'a-pub3', rev:'A', estado:'aprovada', caminho:'a-pub3/u1/ata.docx', nome_original:'ata.docx', enviado_nome:'BRUNO.TAVARES',
        enviado_em:'2026-04-13T00:00:00Z', revisor_nome:'Ana Figueiredo', revisado_em:'2026-04-14T00:00:00Z', relacionados:[], importada:false },
      { id:'r-pub31', arquivo_id:'a-pub3-1', rev:null, estado:'aprovada', caminho:'a-pub3-1/u2/ata-setembro.pdf', nome_original:'ata-setembro.pdf',
        enviado_por:17, enviado_nome:'Carla Mendonça', enviado_em:'2026-09-08T13:00:00Z', revisor_nome:'Ana Figueiredo', revisado_em:'2026-09-09T12:00:00Z',
        template_rev:'A', relacionados:[] },
      { id:'r-pes7-a', arquivo_id:'a-pes7', rev:'A', estado:'substituida', caminho:'a-pes7/u3/desligamento.docx', nome_original:'desligamento.docx',
        enviado_por:4, enviado_nome:'Ana Figueiredo', enviado_em:'2026-03-08T00:00:00Z', revisor_nome:'CARLA MENDONÇA', revisado_em:'2026-03-28T00:00:00Z',
        mudancas:'Versão inicial.', relacionados:[], template_rev:'A' },
      { id:'r-pes7-b', arquivo_id:'a-pes7', rev:'B', estado:'aprovada', caminho:'a-pes7/u4/desligamento-b.docx', nome_original:'desligamento-b.docx',
        enviado_por:4, enviado_nome:'Ana Figueiredo', enviado_em:'2026-06-10T00:00:00Z', revisor_nome:'Carla Mendonça', revisado_em:'2026-06-12T00:00:00Z',
        mudancas:'Inclui a devolução de crachá.', relacionados:[{ arquivo_id:'a-pes14', codigo:'NRO-PES-014', decisao:'revisado' }], template_rev:'A' },
      { id:'r-pes7-c', arquivo_id:'a-pes7', rev:'C', estado:'pendente', caminho:'a-pes7/u5/desligamento-c.docx', nome_original:'desligamento-c.docx',
        enviado_por:11, enviado_nome:'Bruno Tavares', enviado_em:'2026-09-20T10:00:00Z', mudancas:'Prazos da etapa 3 em dias úteis.',
        relacionados:[{ arquivo_id:'a-pes14', codigo:'NRO-PES-014', decisao:'sem_mudanca' }], template_rev:'A' },
      { id:'r-pes14-a', arquivo_id:'a-pes14', rev:'A', estado:'aprovada', caminho:'a-pes14/u6/checklist.xlsx', nome_original:'checklist.xlsx',
        enviado_por:4, enviado_nome:'Ana Figueiredo', enviado_em:'2026-04-06T00:00:00Z', revisor_nome:'Carla Mendonça', revisado_em:'2026-04-06T00:00:00Z', relacionados:[] },
      { id:'r-pro1-a', arquivo_id:'a-pro1', rev:'A', estado:'aprovada', caminho:'a-pro1/u7/tap.docx', nome_original:'tap.docx', enviado_nome:'BRUNO.TAVARES',
        enviado_em:'2026-04-01T00:00:00Z', revisor_nome:'Ana Figueiredo', revisado_em:'2026-04-02T00:00:00Z', relacionados:[] },
      { id:'r-pro3-a', arquivo_id:'a-pro3', rev:'A', estado:'substituida', caminho:'a-pro3/u8/rel.docx', nome_original:'rel.docx', enviado_nome:'BRUNO.TAVARES',
        enviado_em:'2026-04-13T00:00:00Z', revisor_nome:'Ana Figueiredo', revisado_em:'2026-04-14T00:00:00Z', relacionados:[] },
      { id:'r-pro3-b', arquivo_id:'a-pro3', rev:'B', estado:'aprovada', caminho:'a-pro3/u9/rel-b.docx', nome_original:'rel-b.docx', enviado_nome:'Ana Figueiredo',
        enviado_em:'2026-08-30T00:00:00Z', revisor_nome:'Carla Mendonça', revisado_em:'2026-09-01T00:00:00Z', mudancas:'Campo de umidade da sala.', relacionados:[] },
      { id:'r-pro31', arquivo_id:'a-pro3-1', rev:null, estado:'aprovada', caminho:'a-pro3-1/u10/bancada2.pdf', nome_original:'bancada2.pdf',
        enviado_por:11, enviado_nome:'Bruno Tavares', enviado_em:'2026-08-20T13:00:00Z', revisor_nome:'Ana Figueiredo', revisado_em:'2026-08-22T12:00:00Z',
        template_rev:'A', relacionados:[] }
    ],
    doc_eventos: [
      { id:1, arquivo_id:'a-pub2', tipo:'importou', detalhe:'NRO-PUB-001', nome:'NRO-PUB-001', criado_em:'2026-04-07T00:00:00Z' },
      { id:2, arquivo_id:'a-pes7', tipo:'relacionou', detalhe:'filho NRO-PES-014', nome:'Ana Figueiredo', criado_em:'2026-06-09T00:00:00Z' }
    ],
    doc_relacoes: [{ pai_id:'a-pes7', filho_id:'a-pes14' }]
  };
  /* ---- v23: o Studio ----
     As datas andam com o relógio do teste: amanhã, daqui a 3 dias, ontem.
     A Ana (admin) aprova; o grupo de acesso é Sinais (id 2), onde está o
     Bruno; o aprovador é NRO_MANAGERS (id 6), da Carla. */
  const stDia = (d, h) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h || 18, 0, 0, 0); return x.toISOString(); };
  DADOS.studio_config = [{ id:true, grupos_acesso:[2], grupos_aprovadores:[6], aprovacoes_minimas:1, lembrete_email:true,
    contas:{ instagram:'@neurodynamics.dev', linkedin:'NeuroDynamics' }, unsplash_chave:null,
    /* v30: o LinkedIn tem link; o Instagram sai do usuário; sem site */
    links:{ linkedin:'https://www.linkedin.com/company/neurodynamics' } }];
  DADOS.studio_publicacoes = [
    { id:'p1', numero:1, codigo:'POST-1', titulo:'Mostrar a bancada de testes da órtese num reels', status:'ideia', categoria:'bastidores', modelo:'bastidores',
      pilar:'conectar', redes:['instagram'], formato:'reels', data_publicacao:null, responsavel:11, criado_por:11, imagens:[], versao:1,
      criado_em:stDia(-6), atualizado_em:stDia(-6) },
    { id:'p2', numero:2, codigo:'POST-2', titulo:'Aniversário da Carla', status:'producao', categoria:'aniversario', modelo:'aniversario',
      pilar:'conectar', redes:['instagram'], formato:'imagem', data_publicacao:stDia(1, 10), responsavel:4, criado_por:4, versao:2,
      imagens:[{ caminho:'p2/arte-a-01.jpg', largura:1440, altura:1800, tipo:'image/jpeg' }],
      legenda:'Hoje é dia de celebrar a Carla! 🎉', colaboradores:'@labbio.ufmg', notas:'Marcar a Carla na foto.',
      peca:null, criado_em:stDia(-3), atualizado_em:stDia(-1) },
    { id:'p3', numero:3, codigo:'POST-3', titulo:'Na mídia: Jornal Nacional', status:'aprovacao', categoria:'na_midia', modelo:'na_midia',
      pilar:'institucional', redes:['instagram','linkedin'], formato:'carrossel', data_publicacao:stDia(3, 12), responsavel:11, criado_por:11,
      enviado_por:11, enviado_em:stDia(-1), versao:1, imagens:[{ caminho:'p3/arte-b-01.jpg', largura:1440, altura:1800, tipo:'image/jpeg' },
      { caminho:'p3/arte-b-02.png', largura:1440, altura:1800, tipo:'image/png' }], legenda:'Saímos no Jornal Nacional!', criado_em:stDia(-2), atualizado_em:stDia(-1) },
    { id:'p4', numero:4, codigo:'POST-4', titulo:'Demo Day NeuroDynamics', status:'pronta', categoria:'evento', modelo:'evento',
      pilar:'convidar', redes:['instagram'], formato:'stories', data_publicacao:stDia(5, 9), responsavel:4, criado_por:17, versao:1,
      imagens:[{ caminho:'p4/arte-c-01.png', largura:1440, altura:2560, tipo:'image/png' }], aprovado_em:stDia(-1), criado_em:stDia(-8), atualizado_em:stDia(-1) },
    { id:'p5', numero:5, codigo:'POST-5', titulo:'Artigo publicado na JNER', status:'publicada', categoria:'artigo', modelo:'artigo',
      pilar:'institucional', redes:['linkedin'], formato:'imagem', data_publicacao:stDia(-2, 11), responsavel:17, criado_por:17, versao:1,
      imagens:[], link:'https://www.linkedin.com/posts/x', publicado_em:stDia(-2, 11), criado_em:stDia(-10), atualizado_em:stDia(-2) },
    { id:'p6', numero:6, codigo:'POST-6', titulo:'Parabéns à equipe Bem-te-vi', status:'producao', categoria:'parabens', modelo:'parabens',
      pilar:'conectar', redes:['instagram'], formato:'imagem', data_publicacao:stDia(-1, 17), responsavel:4, criado_por:4, versao:1,
      imagens:[], criado_em:stDia(-4), atualizado_em:stDia(-4) }
  ];
  DADOS.studio_aprovacoes = [{ publicacao_id:'p4', versao:1, registro:6, nome:'Ana Figueiredo', decisao:'aprovada', parecer:'Pode sair.', criado_em:stDia(-1) }];
  DADOS.studio_historico = [
    { id:1, publicacao_id:'p3', registro:11, nome:'Bruno Tavares', acao:'criou', detalhe:'Em produção', criado_em:stDia(-2) },
    { id:2, publicacao_id:'p3', registro:11, nome:'Bruno Tavares', acao:'moveu', detalhe:'Em produção → Em aprovação', criado_em:stDia(-1) }];
  DADOS.site_imprensa = [
    { id:'i1', tipo:'video', titulo:null, veiculo:'Jornal Nacional', ano:'2026', youtube:'AdOeBTOeMu0', url:null, ordem:10, publicado:true, criado_em:stDia(-30) },
    { id:'i2', tipo:'video', titulo:'Cybathlon highlights', veiculo:'Cybathlon', ano:'2024', youtube:'WbhvEbVW1-I', url:null, ordem:20, publicado:true, criado_em:stDia(-30) },
    { id:'i3', tipo:'materia', titulo:'Triciclo feito por alunos da UFMG faz jovem tetraplégico pedalar', veiculo:'Record', ano:'2024',
      youtube:null, url:'https://noticias.r7.com/x', ordem:10, publicado:true, criado_em:stDia(-30) }];
  DADOS.studio_recursos = [
    { id:'r1', titulo:'Fotos do Cybathlon 2024', tipo:'album', url:'https://photos.app.goo.gl/abc', descricao:'Zurique, a equipe e a bicicleta.', ordem:100, criado_por:4 },
    { id:'r2', titulo:'Drive · Fotos dos projetos', tipo:'pasta', url:'https://drive.google.com/drive/folders/xyz', descricao:null, ordem:100, criado_por:11 }];

  /* ---- v24: os treinamentos ----
     Três: NRO-TRE-001 (Rev. B publicada, obrigatório para Órtese — o
     grupo da Ana —, com vídeo, links e uma verificação de cada tipo),
     NRO-TRE-002 (opcional para a equipe inteira, que a Ana já concluiu)
     e NRO-TRE-003 (rascunho, com problemas). Quem gere, além de admin e
     pessoal, é NRO_MANAGERS (id 6). */
  const trDia = d => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString(); };
  const TR_C1 = { modulos:[
    { id:'m-agenda', titulo:'O que é a agenda', corpo:
      'Ao fim deste módulo, você sabe onde mora a agenda da equipe.\n\n## Uma agenda só\n\nA agenda junta **compromissos**, marcos e ausências.\n\n'
      + '1. Abra a [Agenda](#/agenda).\n2. Escolha **Novo compromisso**.\n   - o tipo sugere a visibilidade\n\n> **Dica:** a busca abre com a tecla `/`.\n\n'
      + '```video\nhttps://youtu.be/AdOeBTOeMu0\nComo marcar um compromisso\n```\n\n'
      + 'Quem vai ao laboratório segue a [política de acesso ao LABBIO](arquivo:NRO-PES-015).\n\n| Aba | Para quê |\n|---|---|\n| Mês | a grade |\n| Agendar | o livre e o ocupado |',
      links:[{ titulo:'Política de acesso ao LABBIO', url:'arquivo:NRO-PES-015', descricao:'as regras completas' },
             { titulo:'Agenda do mês', url:'#/agenda/mes', descricao:'' }] },
    { id:'m-abas', titulo:'As cinco abas', corpo:'Próximos, Mês, Agendar, Presença e Minha agenda.', verificacao:{ questoes:[
      { id:'q1', tipo:'unica', enunciado:'Qual aba mostra a grade do mês?', explicacao:'É a aba Mês.',
        opcoes:[{ id:'a', texto:'Próximos', correta:false }, { id:'b', texto:'Mês', correta:true }, { id:'c', texto:'Agendar', correta:false }] },
      { id:'q2', tipo:'multipla', enunciado:'O que aparece na agenda?', explicacao:'Compromissos e marcos; e-mail não entra.',
        opcoes:[{ id:'a', texto:'Compromissos', correta:true }, { id:'b', texto:'Marcos do semestre', correta:true }, { id:'c', texto:'E-mails', correta:false }] },
      { id:'q3', tipo:'vf', enunciado:'Verdadeiro ou falso:', explicacao:'O padrão é não repetir.',
        opcoes:[{ id:'a', texto:'O portal lê o seu Google Agenda.', correta:true }, { id:'b', texto:'Todo compromisso se repete.', correta:false }] }] } },
    { id:'m-presenca', titulo:'Presença', corpo:'O check-in é pelo QR da entrada do LABBIO.' }] };
  const TR_C2 = { modulos:[{ id:'m-lab', titulo:'O LABBIO', corpo:'O Laboratório de Bioengenharia da Escola de Engenharia.' }] };
  const TR_C3 = { modulos:[{ id:'m-x', titulo:'', corpo:'Óculos, sempre.', verificacao:{ questoes:[
    { id:'q1', tipo:'unica', enunciado:'O que se usa?', opcoes:[{ id:'a', texto:'Óculos', correta:true }, { id:'b', texto:'Luvas', correta:true }] }] } }] };
  DADOS.treinamento_config = [{ id:true, grupos_gestores:[6], nota_minima:70, readme:null, readme_atualizado_em:null, readme_atualizado_por:null,
    assinatura_nome:'Elis Ramalho', assinatura_cargo:'Depto. de Pessoal' }];
  DADOS.treinamentos = [
    { id:'tr1', numero:1, codigo:'NRO-TRE-001', titulo:'Agenda no SOMA', resumo:'Marcar, responder e acompanhar os compromissos da equipe.',
      categoria:'Sistemas', carga_horaria_min:30, nota_minima:null, validade_meses:null, status:'publicado', revisao_atual:'B', revisao_minima:'A',
      responsavel:4, criado_por:4, criado_em:trDia(-40), atualizado_em:trDia(-3) },
    { id:'tr2', numero:2, codigo:'NRO-TRE-002', titulo:'Apresentação do LABBIO', resumo:'Onde fica, quem é quem e como se chega.',
      categoria:'Integração', carga_horaria_min:15, nota_minima:null, validade_meses:null, status:'publicado', revisao_atual:'A', revisao_minima:'A',
      responsavel:4, criado_por:4, criado_em:trDia(-30), atualizado_em:trDia(-30) },
    { id:'tr3', numero:3, codigo:'NRO-TRE-003', titulo:'Segurança na bancada', resumo:null, categoria:'Segurança', carga_horaria_min:null,
      nota_minima:null, validade_meses:12, status:'rascunho', revisao_atual:null, revisao_minima:null, responsavel:4, criado_por:4, criado_em:trDia(-2), atualizado_em:trDia(-2) }];
  DADOS.treinamento_revisoes = [
    { id:'rv1a', treinamento_id:'tr1', revisao:'A', status:'substituida', conteudo:TR_C1, notas:'Versão inicial.', exige_refazer:true,
      publicado_nome:'Ana Figueiredo', publicado_em:trDia(-40), criado_em:trDia(-41), atualizado_em:trDia(-40) },
    { id:'rv1b', treinamento_id:'tr1', revisao:'B', status:'publicada', conteudo:TR_C1, notas:'O vídeo novo do módulo 1.', exige_refazer:false,
      publicado_nome:'Ana Figueiredo', publicado_em:trDia(-3), criado_em:trDia(-4), atualizado_em:trDia(-3) },
    { id:'rv2a', treinamento_id:'tr2', revisao:'A', status:'publicada', conteudo:TR_C2, notas:'Versão inicial.', exige_refazer:true,
      publicado_nome:'Ana Figueiredo', publicado_em:trDia(-30), criado_em:trDia(-30), atualizado_em:trDia(-30) },
    { id:'rv3', treinamento_id:'tr3', revisao:null, status:'rascunho', conteudo:TR_C3, notas:null, exige_refazer:false,
      criado_em:trDia(-2), atualizado_em:trDia(-2) }];
  DADOS.treinamento_atribuicoes = [{ id:1, treinamento_id:'tr1', grupo_id:1, obrigatorio:true }, { id:2, treinamento_id:'tr2', grupo_id:null, obrigatorio:false }];
  DADOS.treinamento_conclusoes = [{ id:'c2', certificado:'CERT-2A4B-9C1D', registro:4, treinamento_id:'tr2', nome:'Ana Figueiredo', codigo:'NRO-TRE-002',
    titulo:'Apresentação do LABBIO', revisao:'A', carga_horaria_min:15, nota:null, modulos:['O LABBIO'], concluido_em:trDia(-20) }];

  /* ---- v25: as declarações e os eventos ----
     A Ana tem a ficha completa (CPF, cargo, ingresso) e uma declaração
     de vínculo emitida, já conferida duas vezes. O EXT-1 está aprovado:
     foram a Ana e uma externa, e as duas declarações saíram (o e-mail
     da externa falhou). O EXT-2, do Bruno, tem uma das duas aprovações
     que precisa — da Carla, de NRO_MANAGERS (id 6), o grupo que
     aprova; a Ana, admin, aprova também. O EXT-3 é um rascunho da Ana;
     o EXT-4, um do Bruno, que só admin e o Depto. de Pessoal veem.
     Com window.__teste.dir (posto antes de a página carregar), o rol
     ganha a Diretoria e as duas séries cujo PN não mora nele. */
  const dvDia = d => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(12, 0, 0, 0); return x.toISOString(); };
  const dvData = d => { const x = new Date(); x.setDate(x.getDate() + d);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const DV_TEXTO = 'A NeuroDynamics PD&I é uma Instituição de Ciência e Tecnologia, vinculada ao Laboratório de Engenharia '
    + 'Biomédica e ao Laboratório de Bioengenharia da Escola de Engenharia da Universidade Federal de Minas Gerais (UFMG).';
  DADOS.doc_emissao_config = [{ id:true, cidade:'Belo Horizonte', texto_instituicao:DV_TEXTO,
    url_validacao:'https://auth.neurodynamics.dev', serie_vinculo:'s-dir4', serie_participacao:'s-dir6' }];
  DADOS.eventos_ext_config = [{ id:true, grupos_aprovadores:[6], aprovacoes_minimas:2 }];
  DADOS.eventos_ext = [
    { id:'ev1', numero:1, codigo:'EXT-1', nome:'CBEB 2026 — Congresso Brasileiro de Engenharia Biomédica',
      descricao:'Apresentação do pôster do projeto Nebula.', modalidade:'presencial', local:'Centro de Convenções de Vitória (ES)',
      data_inicio:dvData(-20), data_fim:dvData(-18), hora_inicio:null, hora_fim:null, horas:24, status:'aprovado', versao:1,
      criado_por:4, criado_nome:'Ana Figueiredo', criado_em:dvDia(-17), enviado_por:4, enviado_em:dvDia(-17), aprovado_em:dvDia(-15), motivo:null },
    { id:'ev2', numero:2, codigo:'EXT-2', nome:'Semana da Engenharia UFMG', descricao:null, modalidade:'hibrido',
      local:'Escola de Engenharia da UFMG', data_inicio:dvData(-3), data_fim:null, hora_inicio:'14:00', hora_fim:'17:30', horas:3.5,
      status:'aprovacao', versao:1, criado_por:11, criado_nome:'Bruno Tavares', criado_em:dvDia(-2), enviado_por:11, enviado_em:dvDia(-2),
      aprovado_em:null, motivo:null },
    { id:'ev3', numero:3, codigo:'EXT-3', nome:'Feira de Tecnologia Assistiva', descricao:'Estande com a órtese.', modalidade:'presencial',
      local:'Expominas', data_inicio:dvData(-1), data_fim:null, hora_inicio:'09:00', hora_fim:'17:00', horas:8,
      status:'rascunho', versao:1, criado_por:4, criado_nome:'Ana Figueiredo', criado_em:dvDia(-1), enviado_por:null, enviado_em:null,
      aprovado_em:null, motivo:null },
    { id:'ev4', numero:4, codigo:'EXT-4', nome:'Webinar de sinais biomédicos', descricao:null, modalidade:'online', local:null,
      data_inicio:dvData(-5), data_fim:null, hora_inicio:'19:00', hora_fim:'20:30', horas:1.5,
      status:'rascunho', versao:1, criado_por:11, criado_nome:'Bruno Tavares', criado_em:dvDia(-4), enviado_por:null, enviado_em:null,
      aprovado_em:null, motivo:null }
  ];
  DADOS.eventos_ext_participantes = [
    { id:'pt1', missao_id:'ev1', registro:4, nome:'Ana Figueiredo', email:null, papel:'Apresentador(a) de trabalho', horas:null, ordem:1, declaracao:'K7QD-2M9X-P4TR' },
    { id:'pt2', missao_id:'ev1', registro:null, nome:'Helena Prado', email:'helena.prado@exemplo.org', papel:'Coautor(a)', horas:16, ordem:2, declaracao:'3HVN-8Z2C-QW6E' },
    { id:'pt3', missao_id:'ev2', registro:11, nome:'Bruno Tavares', email:null, papel:'Palestrante', horas:null, ordem:1, declaracao:null },
    { id:'pt4', missao_id:'ev2', registro:17, nome:'Carla Mendonça', email:null, papel:null, horas:2, ordem:2, declaracao:null },
    { id:'pt5', missao_id:'ev3', registro:4, nome:'Ana Figueiredo', email:null, papel:'Expositor(a)', horas:null, ordem:1, declaracao:null },
    { id:'pt6', missao_id:'ev4', registro:11, nome:'Bruno Tavares', email:null, papel:null, horas:null, ordem:1, declaracao:null }
  ];
  DADOS.eventos_ext_aprovacoes = [
    { missao_id:'ev1', versao:1, registro:17, nome:'Carla Mendonça', decisao:'aprovada', parecer:null, criado_em:dvDia(-16) },
    { missao_id:'ev1', versao:1, registro:11, nome:'Bruno Tavares', decisao:'aprovada', parecer:'Confere com a programação.', criado_em:dvDia(-15) },
    { missao_id:'ev2', versao:1, registro:17, nome:'Carla Mendonça', decisao:'aprovada', parecer:null, criado_em:dvDia(-1) }
  ];
  DADOS.eventos_ext_historico = [
    { missao_id:'ev1', nome:'Ana Figueiredo', acao:'criou', detalhe:null, criado_em:dvDia(-17) },
    { missao_id:'ev1', nome:'Ana Figueiredo', acao:'enviou', detalhe:'Versão 1', criado_em:dvDia(-17) },
    { missao_id:'ev1', nome:'Carla Mendonça', acao:'aprovou', detalhe:'Versão 1 · 1 de 2', criado_em:dvDia(-16) },
    { missao_id:'ev1', nome:'Bruno Tavares', acao:'aprovou', detalhe:'Versão 1 · 2 de 2 — Confere com a programação.', criado_em:dvDia(-15) },
    { missao_id:'ev1', nome:'Bruno Tavares', acao:'emitiu', detalhe:'2 declarações de participação', criado_em:dvDia(-15) },
    { missao_id:'ev2', nome:'Bruno Tavares', acao:'criou', detalhe:null, criado_em:dvDia(-2) },
    { missao_id:'ev2', nome:'Bruno Tavares', acao:'enviou', detalhe:'Versão 1', criado_em:dvDia(-2) },
    { missao_id:'ev2', nome:'Carla Mendonça', acao:'aprovou', detalhe:'Versão 1 · 1 de 2', criado_em:dvDia(-1) },
    { missao_id:'ev3', nome:'Ana Figueiredo', acao:'criou', detalhe:null, criado_em:dvDia(-1) },
    { missao_id:'ev4', nome:'Bruno Tavares', acao:'criou', detalhe:null, criado_em:dvDia(-4) }
  ];
  const DV_EV1 = { codigo:'EXT-1', nome:DADOS.eventos_ext[0].nome, descricao:DADOS.eventos_ext[0].descricao, modalidade:'presencial',
    local:DADOS.eventos_ext[0].local, data_inicio:dvData(-20), data_fim:dvData(-18), hora_inicio:null, hora_fim:null };
  DADOS.doc_emitidos = [
    { codigo:'Q8RT-5WZN-2KDH', tipo:'vinculo', documento:'NRO-DIR-004-4', revisao:'B', titulo:'Declaração de vínculo', emissor:'Diretoria',
      registro:4, titular:'Ana Figueiredo', missao_id:null, participante_id:null, controle:'4F1A9C2E', emitido_em:dvDia(-30),
      emitido_por:4, emitido_nome:'Ana Figueiredo', revogado_em:null, revogado_nome:null, revogado_motivo:null, consultas:2, consultado_em:dvDia(-28),
      dados:{ nome:'Ana Figueiredo', cpf:'000.000.000-00', cargo:'Gerente de projeto', departamento:'Engenharia', status:'Ativo', vigente:true,
        desde:'2024-03-01', ate:null, cidade:'Belo Horizonte', data:dvData(-30), texto_instituicao:DV_TEXTO, treinamentos:[], eventos:[] } },
    { codigo:'K7QD-2M9X-P4TR', tipo:'participacao', documento:'NRO-DIR-006-1', revisao:'A', titulo:'Declaração de participação', emissor:'Diretoria',
      registro:4, titular:'Ana Figueiredo', missao_id:'ev1', participante_id:'pt1', controle:'B03D77A1', emitido_em:dvDia(-15),
      emitido_por:11, emitido_nome:'Bruno Tavares', revogado_em:null, revogado_nome:null, revogado_motivo:null, consultas:0, consultado_em:null,
      dados:{ nome:'Ana Figueiredo', membro:true, papel:'Apresentador(a) de trabalho', horas:24, evento:DV_EV1, cidade:'Belo Horizonte',
        data:dvData(-15), texto_instituicao:DV_TEXTO } },
    { codigo:'3HVN-8Z2C-QW6E', tipo:'participacao', documento:'NRO-DIR-006-1', revisao:'A', titulo:'Declaração de participação', emissor:'Diretoria',
      registro:null, titular:'Helena Prado', missao_id:'ev1', participante_id:'pt2', controle:'77C0E5D9', emitido_em:dvDia(-15),
      emitido_por:11, emitido_nome:'Bruno Tavares', revogado_em:null, revogado_nome:null, revogado_motivo:null, consultas:1, consultado_em:dvDia(-10),
      dados:{ nome:'Helena Prado', membro:false, papel:'Coautor(a)', horas:16, evento:DV_EV1, cidade:'Belo Horizonte',
        data:dvData(-15), texto_instituicao:DV_TEXTO } }
  ];
  /* uma revogada, para a validação pública dizer isso */
  DADOS.doc_emitidos.push({ codigo:'M4TX-7RPD-9KCE', tipo:'vinculo', documento:'NRO-DIR-004-4', revisao:'B', titulo:'Declaração de vínculo',
    emissor:'Diretoria', registro:4, titular:'Ana Figueiredo', missao_id:null, participante_id:null, controle:'0B9E44D1', emitido_em:dvDia(-60),
    emitido_por:4, emitido_nome:'Ana Figueiredo', revogado_em:dvDia(-59), revogado_nome:'Ana Figueiredo',
    revogado_motivo:'Emitida antes de a ficha ser atualizada.', consultas:0, consultado_em:null,
    dados:{ ...DADOS.doc_emitidos[0].dados, data:dvData(-60), cargo:'Desenvolvedora' } });
  DADOS.doc_envios = [
    { id:1, codigo:'K7QD-2M9X-P4TR', enviado_em:dvDia(-15), tentativas:0, erro:null },
    { id:2, codigo:'3HVN-8Z2C-QW6E', enviado_em:null, tentativas:5, erro:'550 5.1.1 mailbox unavailable' }
  ];
  /* ---- v31: as entrevistas online ----
     Com window.__teste.ps31 (posto antes de a página carregar), a
     Agenda da Seleção ganha dois horários de entrevista online abertos
     pela Ana (amanhã, 14:00 e 14:30), a Lia agendada no primeiro, e a
     confirmação dela já enviada. Sem o flag, só a fila vazia: os testes
     da Seleção não mudam. */
  DADOS.ps_envios = [];
  if ((window.__teste || {}).ps31){
    const amanha = (() => { const x = new Date(); x.setDate(x.getDate() + 1);
      return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; })();
    DADOS.ps_candidatos.push({ id:'c5', edicao_id:'ed1', numero:5, protocolo:'PS26-005', nome:'Lia Moreira', email:'lia@ufmg.br',
      telefone:'31 90000-0005', curso:'Eng. Biomédica', periodo:'5º', status:'aprovado_dinamica', criado_em:'2026-08-07T10:00:00Z' });
    const meet = 'https://meet.google.com/abc-defg-hij';
    const sl = (id, hi, hf) => ({ id, edicao_id:'ed1', fase:'entrevista', data:amanha, hora_inicio:hi, hora_fim:hf, capacidade:1,
      local:null, link_reuniao:meet, criado_por:'Ana Figueiredo', criado_por_registro:4, ativo:true, codigo:null });
    DADOS.ps_slots.push(sl('s3', '14:00:00', '14:30:00'), sl('s4', '14:30:00', '15:00:00'));
    DADOS.ps_agendamentos.push({ id:'ag2', slot_id:'s3', candidato_id:'c5', fase:'entrevista', compareceu:null,
      reagendado_por:null, slot:sl('s3', '14:00:00', '14:30:00') });
    DADOS.ps_envios.push({ id:1, tipo:'confirmacao', candidato_id:'c5', slot_id:'s3', criado_em:'2026-09-27T12:00:00Z',
      enviado_em:'2026-09-27T12:05:00Z', tentativas:0, erro:null });
  }
  /* ---- 2.19.2: Relações institucionais. Com window.__teste.ri, a Ana entra no NRO_RELAC. ---- */
  if ((window.__teste || {}).ri){
    DADOS.grupos.push({ id:90, nome:'NRO_RELAC', prefixo:'REL', ativo:true, cor:null, chave:null, reservado:false, ordem:9,
      pai_id:null, quadro:false, responsaveis:[], descricao:'Relações institucionais' });
    DADOS.membros[0].grupos.push('NRO_RELAC');
  }
  if ((window.__teste || {}).dir){
    DADOS.doc_emissores.push({ prefixo:'DIR', nome:'Diretoria', grupo_id:null, ordem:3 });
    DADOS.doc_series.push(
      { id:'s-dir4', prefixo:'DIR', sn:4, titulo:'DECLARAÇÃO DE VÍNCULO', tipo:'registro', subtipo:'declaracao', classe:'controlado', multiplo:true,
        grupo_revisor:null, grupos_leitura:[], pn_origem:'Os PNs desta série não são registrados no rol: cada declaração é gerada sob demanda em Serviços › Declaração de vínculo, e o PN é o número de registro do membro (a do registro 17 é NRO-DIR-004-17). O arquivo não fica guardado; cada emissão ganha um código verificador, conferido em auth.neurodynamics.dev.' },
      { id:'s-dir6', prefixo:'DIR', sn:6, titulo:'DECLARAÇÃO DE PARTICIPAÇÃO EM EVENTO', tipo:'registro', subtipo:'declaracao', classe:'controlado', multiplo:true,
        grupo_revisor:null, grupos_leitura:[], pn_origem:'Os PNs desta série não são registrados no rol: cada declaração é gerada quando um evento registrado em Serviços › Eventos é aprovado, e o PN é o número do evento (o EXT-14 dá a NRO-DIR-006-14). O arquivo não fica guardado; cada participante ganha um código verificador, conferido em auth.neurodynamics.dev.' });
    const cab = (id, serie, sn, titulo, rev) => ({ id, codigo:`NRO-DIR-00${sn}`, pn:null, serie_id:serie, prefixo:'DIR', sn, titulo, serie_titulo:titulo,
      complemento:null, tipo:'registro', subtipo:'declaracao', classe:'controlado', multiplo:true, natureza:'template', status:'ativo', rev_vigente:rev,
      rev_pendente:null, template_id:'a-pub2', template_codigo:'NRO-PUB-002', template_rev:'A', template_rev_atual:'A', projeto_id:null,
      autor:null, autor_nome:'BRUNO.TAVARES', criado_em:'2026-04-10T00:00:00Z', alterado_em:dvDia(-40), alterado_nome:'SOMA 25.0',
      grupo_revisor:null, grupos_leitura:[], n_pns:0 });
    DADOS.doc_rol.push(cab('a-dir4', 's-dir4', 4, 'DECLARAÇÃO DE VÍNCULO', 'B'), cab('a-dir6', 's-dir6', 6, 'DECLARAÇÃO DE PARTICIPAÇÃO EM EVENTO', 'A'));
    DADOS.doc_revisoes.push(
      { id:'r-dir4-b', arquivo_id:'a-dir4', rev:'B', estado:'aprovada', caminho:'a-dir4/u1/declaracao-b.docx', nome_original:'declaracao-b.docx',
        enviado_nome:'Ana Figueiredo', enviado_em:dvDia(-40), revisor_nome:'Carla Mendonça', revisado_em:dvDia(-39), relacionados:[] },
      { id:'r-dir6-a', arquivo_id:'a-dir6', rev:'A', estado:'aprovada', caminho:'a-dir6/u1/participacao-a.docx', nome_original:'participacao-a.docx',
        enviado_nome:'Ana Figueiredo', enviado_em:dvDia(-40), revisor_nome:'Carla Mendonça', revisado_em:dvDia(-39), relacionados:[] });
    DADOS.doc_eventos.push({ id:9, arquivo_id:'a-dir4', tipo:'pn_origem', detalhe:'os PNs não moram no rol: o PN é o registro do membro', nome:'SOMA 25.0', criado_em:dvDia(-40) });
  }

  /* ---- v27: o cofre ----
     Três contas. Duas do Google Workspace (i2): a da equipe, que o
     grupo Órtese usa e a Ana mantém — com 2FA e notas, e a troca
     vencendo —, e a de administrador, de NRO_MANAGERS, que a Carla
     mantém, com a troca vencida. A terceira é o painel da fechadura do
     LABBIO (i1), sem grupo nem responsável: usa quem tem o acesso
     concedido na ficha, como a Ana. O termo (i3) não tem conta. A
     gestão é NRO_MANAGERS (id 6), e admin — a Ana — gere também. O
     segredo do 2FA é o da RFC 6238: o código é o que o banco daria. */
  DADOS.cofre_config = [{ id:true, grupos_gestores:[6], rotacao_padrao_dias:180, aviso_dias:14, anterior_dias:30 }];
  DADOS.cofre_credenciais = [
    { id:'c0f00000-0000-4000-8000-000000000001', item_id:'i2', rotulo:'Conta da equipe', url:'https://accounts.google.com',
      usuario:'equipe@neurodynamics.dev', senha:'Gw!8vQ#2mZr4Tn%6', anterior:null, anterior_ate:null,
      totp:'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', totp_digitos:6, totp_periodo:30, totp_algoritmo:'SHA1',
      notas:'Códigos de recuperação:\n1234 5678\n8765 4321', instrucoes:'Entre pelo navegador do laboratório.',
      grupos:[1], responsaveis:[4], rotacao_dias:null, trocada_em:dvDia(-170), trocada_nome:'Ana Figueiredo', ativo:true, criado_em:dvDia(-200) },
    { id:'c0f00000-0000-4000-8000-000000000002', item_id:'i2', rotulo:'Administrador', url:'https://admin.google.com',
      usuario:'admin@neurodynamics.dev', senha:'Adm#5tR9!kW2qZ7v', anterior:'Velha-Senha-01', anterior_ate:dvDia(12),
      totp:null, totp_digitos:6, totp_periodo:30, totp_algoritmo:'SHA1', notas:null, instrucoes:null,
      grupos:[6], responsaveis:[17], rotacao_dias:90, trocada_em:dvDia(-120), trocada_nome:'Carla Mendonça', ativo:true, criado_em:dvDia(-300) },
    { id:'c0f00000-0000-4000-8000-000000000003', item_id:'i1', rotulo:'Painel da fechadura', url:'http://192.168.0.10',
      usuario:'labbio', senha:'Fx4$pL8!', anterior:null, anterior_ate:null, totp:null, totp_digitos:6, totp_periodo:30, totp_algoritmo:'SHA1',
      notas:null, instrucoes:'Só funciona na rede do laboratório.', grupos:[], responsaveis:[], rotacao_dias:null,
      trocada_em:dvDia(-10), trocada_nome:'Ana Figueiredo', ativo:true, criado_em:dvDia(-10) }
  ];
  DADOS.cofre_log = [
    { id:1, credencial_id:'c0f00000-0000-4000-8000-000000000001', conta:'Google Workspace — Conta da equipe', registro:4, nome:'Ana Figueiredo', acao:'criou', detalhe:null, criado_em:dvDia(-200) },
    { id:2, credencial_id:'c0f00000-0000-4000-8000-000000000001', conta:'Google Workspace — Conta da equipe', registro:11, nome:'Bruno Tavares', acao:'copiou_senha', detalhe:null, criado_em:dvDia(-3) },
    { id:3, credencial_id:'c0f00000-0000-4000-8000-000000000002', conta:'Google Workspace — Administrador', registro:17, nome:'Carla Mendonça', acao:'trocou', detalhe:null, criado_em:dvDia(-120) }
  ];

  /* ---- v26: os formulários ----
     A ata (PUB-003) e o relatório de teste (PRO-003) se escrevem no
     portal: as definições são as que a 26.0 traz, copiadas de lá. O
     rascunho de cada PN fica em doc_formulario_rascunhos. */
  DADOS.doc_series.find(s => s.id === 's-pub3').formulario = {"versao": 1, "rev": "A", "titulo": "Ata de reunião", "cabecalho": "{orgao}", "complemento": "{assunto}", "numerar_linhas": true, "campos": [{"id": "orgao", "rotulo": "Quem se reuniu", "tipo": "escolha", "obrigatorio": true, "secao": "A reunião", "opcoes": ["Gerência", "Diretoria", "Reunião geral", "Supervisão", "Conselho"], "livre": true, "ajuda": "Vai no cabeçalho do documento, no lugar do departamento."}, {"id": "assunto", "rotulo": "Qual reunião", "tipo": "texto", "obrigatorio": true, "secao": "A reunião", "exemplo": "Reunião de Gerência de abril", "ajuda": "Vai no título do registro, depois do nome da série."}, {"id": "data", "rotulo": "Data", "tipo": "data", "obrigatorio": true, "secao": "A reunião"}, {"id": "hora", "rotulo": "Horário de início", "tipo": "hora", "obrigatorio": true, "secao": "A reunião"}, {"id": "local", "rotulo": "Onde — como entra na frase", "tipo": "texto", "obrigatorio": true, "secao": "A reunião", "exemplo": "na Sala de Reuniões do LABBIO, na Escola de Engenharia da UFMG", "ajuda": "A ata começa: “Às 16 horas do dia 24 de abril de 2026, reuniram-se [aqui]:”."}, {"id": "presentes", "rotulo": "Quem esteve", "tipo": "pessoas", "obrigatorio": true, "secao": "Quem esteve", "nota": "observação", "exemplo_nota": "online · a partir das 17h"}, {"id": "pauta", "rotulo": "Pauta", "tipo": "lista", "obrigatorio": true, "secao": "Pauta", "exemplo": "Definir horário recorrente para as reuniões da Gerência"}, {"id": "discussao", "rotulo": "O que se discutiu e decidiu", "tipo": "paragrafo", "obrigatorio": true, "secao": "Discussão", "linhas": 14, "ajuda": "Um parágrafo por assunto, na ordem da pauta (deixe uma linha em branco entre eles). Os encaminhamentos vão no texto: quem ficou responsável pelo quê, e até quando."}, {"id": "redacao", "rotulo": "Quem redigiu", "tipo": "redacao", "obrigatorio": true, "secao": "Redação", "ajuda": "Se a ata foi escrita com apoio de IA, diga qual: ela sai “pelo LLM Gemini, aos cuidados de Fulano”."}, {"id": "data_redacao", "rotulo": "Redigida no dia", "tipo": "data", "obrigatorio": true, "secao": "Redação", "padrao": "hoje"}, {"id": "hora_redacao", "rotulo": "Às", "tipo": "hora", "obrigatorio": true, "secao": "Redação", "padrao": "agora"}], "impressao": [{"tipo": "texto", "texto": "Às {hora} do dia {data}, reuniram-se {local}:"}, {"tipo": "campo", "campo": "presentes", "marcador": "1.", "pontuacao": ";", "final": ","}, {"tipo": "texto", "texto": "com o objetivo de discutir sobre a seguinte pauta:"}, {"tipo": "campo", "campo": "pauta", "marcador": "A.", "pontuacao": ";", "final": "."}, {"tipo": "campo", "campo": "discussao"}, {"tipo": "texto", "texto": "Esta ata foi redigida {redacao}, às {hora_redacao} do dia {data_redacao}.", "estilo": "italico"}]};
  DADOS.doc_series.find(s => s.id === 's-pro3').formulario = {"versao": 1, "rev": "A", "titulo": "Relatório de Execução de Teste", "complemento": "{nome}", "campos": [{"id": "nome", "rotulo": "Nome do teste", "tipo": "texto", "obrigatorio": true, "secao": "O teste"}, {"id": "numero", "rotulo": "#", "tipo": "texto", "secao": "O teste", "ajuda": "O número ou o identificador do teste no plano, se houver."}, {"id": "data", "rotulo": "Data", "tipo": "data", "obrigatorio": true, "secao": "O teste"}, {"id": "hora", "rotulo": "Hora", "tipo": "hora", "secao": "O teste"}, {"id": "local", "rotulo": "Local", "tipo": "texto", "secao": "O teste", "exemplo": "Bancada 2, LABBIO"}, {"id": "projeto", "rotulo": "Projeto", "tipo": "projeto", "secao": "O teste"}, {"id": "resultado", "rotulo": "Resultado", "tipo": "escolha", "obrigatorio": true, "secao": "O teste", "opcoes": ["Aprovado", "Aprovado com ressalvas", "Reprovado", "Inconclusivo"]}, {"id": "responsavel", "rotulo": "Responsável", "tipo": "membro", "obrigatorio": true, "secao": "O teste", "padrao": "eu"}, {"id": "objetivo", "rotulo": "Objetivo do teste", "tipo": "paragrafo", "obrigatorio": true, "secao": "Objetivo do teste", "ajuda": "Descreva o(s) propósito(s) do teste; o que está sendo verificado, qual comportamento ou requisito está em foco e por que este teste é necessário."}, {"id": "envolvidos", "rotulo": "Envolvidos", "tipo": "pessoas", "secao": "Envolvidos", "nota": "função no teste", "exemplo_nota": "operador da bancada"}, {"id": "equipamentos", "rotulo": "Equipamentos e ferramentas", "tipo": "paragrafo", "secao": "Preparação", "linhas": 3}, {"id": "precondicoes", "rotulo": "Pré-condições", "tipo": "paragrafo", "secao": "Preparação", "linhas": 3}, {"id": "versoes", "rotulo": "Versões de software e firmware", "tipo": "paragrafo", "secao": "Preparação", "linhas": 2}, {"id": "configuracoes", "rotulo": "Configurações especiais", "tipo": "paragrafo", "secao": "Preparação", "linhas": 2}, {"id": "roteiro", "rotulo": "Roteiro", "tipo": "tabela", "obrigatorio": true, "secao": "Roteiro", "numerada": true, "colunas": [{"id": "passo", "rotulo": "Passo / ação", "tipo": "paragrafo", "largura": 3}, {"id": "esperado", "rotulo": "Resultado esperado", "tipo": "paragrafo", "largura": 2}, {"id": "obtido", "rotulo": "Resultado obtido", "tipo": "paragrafo", "largura": 2}, {"id": "status", "rotulo": "Status", "tipo": "escolha", "largura": 1, "opcoes": [{"valor": "ok", "rotulo": "Ok", "simbolo": "ok"}, {"valor": "falhou", "rotulo": "Falhou", "simbolo": "x"}, {"valor": "parcial", "rotulo": "Parcial", "simbolo": "~"}, {"valor": "na", "rotulo": "N/A", "simbolo": "-"}]}, {"id": "comentarios", "rotulo": "Comentários", "tipo": "paragrafo", "largura": 2}]}, {"id": "conclusao", "rotulo": "Conclusão", "tipo": "paragrafo", "obrigatorio": true, "secao": "Conclusão"}], "impressao": [{"tipo": "ficha", "linhas": [[{"rotulo": "Nome do teste", "valor": "{nome}"}, {"rotulo": "#", "valor": "{numero}", "estreito": true}], [{"rotulo": "Data e hora", "valor": "{data}{hora?, às }{hora}"}, {"rotulo": "Local", "valor": "{local}"}], [{"rotulo": "Projeto", "valor": "{projeto}"}, {"rotulo": "Resultado", "valor": "{resultado}"}], [{"rotulo": "Responsável", "valor": "{responsavel}"}]]}, {"tipo": "secao", "titulo": "Objetivo do teste", "instrucao": "Descreva o(s) propósito(s) do teste; o que está sendo verificado, qual comportamento ou requisito está em foco e por que este teste é necessário.", "campos": ["objetivo"], "moldura": true}, {"tipo": "secao", "titulo": "Envolvidos", "campos": ["envolvidos"], "colunas": ["Nome", "Função no teste"]}, {"tipo": "secao", "titulo": "Preparação", "campos": ["equipamentos", "precondicoes", "versoes", "configuracoes"], "layout": "chave-valor"}, {"tipo": "secao", "titulo": "Roteiro", "campos": ["roteiro"], "legenda": "status"}, {"tipo": "secao", "titulo": "Conclusão", "campos": ["conclusao"], "moldura": true}]};
  DADOS.doc_formulario_rascunhos = [];

  /* ---- v28: a agenda, no modelo do Google ----
     Os eventos caem na semana de hoje, para a grade ter o que mostrar
     em qualquer dia em que o teste rodar. agenda_itens monta o mesmo
     formato do banco a partir daqui; agenda_evento, agenda_evento_salvar,
     agenda_evento_excluir e agenda_responder mudam os dados como o banco
     mudaria. Cada chamada fica em window.__rpcs. */
  const agDiaAntes = iso => { const x = new Date(iso + 'T12:00:00'); x.setDate(x.getDate() - 1); return x.toISOString().slice(0, 10); };
  const agDia = d => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  DADOS.espacos = [{ id:1, nome:'Sala de reuniões do LABBIO', ativo:true, ordem:1 }, { id:2, nome:'Bancada 2', ativo:true, ordem:2 }];
  DADOS.agenda_predefinidos = [
    { id:'pd1', nome:'Reunião geral', titulo:null, duracao_min:120, dia_inteiro:false, hora_inicio:'09:00:00', local:null, espaco_id:1, meet_url:null,
      descricao:'Pauta no Drive.', visibilidade:'equipe', cor:'#2DD4BF', todos:true, grupos:[], convidados:[], lembretes:[1440, 60], recorrencia:'Única', ordem:10, ativo:true },
    { id:'pd2', nome:'Reunião de gerência', titulo:null, duracao_min:60, dia_inteiro:false, hora_inicio:null, local:null, espaco_id:null, meet_url:'https://meet.google.com/ger-enc-ia',
      descricao:null, visibilidade:'convidados', cor:'#CEDC00', todos:false, grupos:[6], convidados:[4], lembretes:[30], recorrencia:'Semanal', ordem:20, ativo:true },
    { id:'pd3', nome:'Evento com escalas', titulo:null, duracao_min:480, dia_inteiro:false, hora_inicio:null, local:null, espaco_id:null, meet_url:null,
      descricao:null, visibilidade:'equipe', cor:'#7FA7F2', todos:false, grupos:[], convidados:[], lembretes:[1440], recorrencia:'Única', ordem:35, ativo:true, escala:true }
  ];
  DADOS.agenda_preferencias = [];
  DADOS.eventos = [
    { id:'e1', numero:12, titulo:'Reunião geral', tipo:'Reunião geral', data:agDia(2), data_fim:null, hora_inicio:'14:00:00', hora_fim:'16:00:00',
      local:null, espaco_id:1, meet_url:'https://meet.google.com/abc-defg-hij', pauta:'Fechamento do semestre.', status:'Preparação', owner_registro:4,
      recorrencia:'Única', serie_id:null, visibilidade:'equipe', cor:null, predefinido_id:'pd1', lembretes:[1440, 60] },
    { id:'e2', numero:13, titulo:'Revisão da órtese', tipo:'Evento', data:agDia(0), data_fim:null, hora_inicio:'10:00:00', hora_fim:'11:00:00',
      local:'Bancada 2', espaco_id:null, meet_url:null, pauta:null, status:'Preparação', owner_registro:11,
      recorrencia:'Única', serie_id:null, visibilidade:'convidados', cor:'#A78BFA', predefinido_id:null, lembretes:[30] },
    { id:'e3', numero:14, titulo:'Almoço com o parceiro', tipo:'Evento', data:agDia(0), data_fim:null, hora_inicio:'10:30:00', hora_fim:'12:00:00',
      local:'Restaurante setorial', espaco_id:null, meet_url:null, pauta:null, status:'Preparação', owner_registro:4,
      recorrencia:'Única', serie_id:null, visibilidade:'convidados', cor:null, predefinido_id:null, lembretes:[30] },
    { id:'e4', numero:15, titulo:'Daily do grupo', tipo:'Evento', data:agDia(1), data_fim:null, hora_inicio:'09:00:00', hora_fim:'09:15:00',
      local:null, espaco_id:null, meet_url:'https://meet.google.com/dai-ly', pauta:null, status:'Preparação', owner_registro:4,
      recorrencia:'Semanal', serie_id:'e4', visibilidade:'convidados', cor:'#4ADE97', predefinido_id:null, lembretes:[10],
      grupos:['Órtese'] },
    { id:'e5', numero:16, titulo:'CBEB 2026', tipo:'Evento', data:agDia(3), data_fim:agDia(5), hora_inicio:null, hora_fim:null,
      local:'Vitória (ES)', espaco_id:null, meet_url:null, pauta:null, status:'Preparação', owner_registro:17,
      recorrencia:'Única', serie_id:null, visibilidade:'equipe', cor:'#F5C36A', predefinido_id:null, lembretes:[] },
    /* 3.3.0: evento com escala, dois dias com horários diferentes e dois estandes */
    { id:'e6', numero:17, titulo:'Mostra de projetos', tipo:'Evento com escalas', data:agDia(50), data_fim:agDia(51), hora_inicio:'13:00:00', hora_fim:'12:00:00',
      local:'Praça de Serviços', espaco_id:null, meet_url:null, pauta:'Levar os cartões e o protótipo.', status:'Preparação', owner_registro:4,
      recorrencia:'Única', serie_id:null, visibilidade:'equipe', cor:null, predefinido_id:'pd3', lembretes:[1440] }
  ];
  /* presenças e ajustes em minutos, como escala_ler devolve */
  DADOS.escalas = { e6:{ passo:60, janelas:[{ data:agDia(50), de:780, ate:1020 }, { data:agDia(51), de:540, ate:720 }],
    postos:[{ id:'po1', nome:'Estande A', minimo:1, regras:[] }, { id:'po2', nome:'Estande B', minimo:2, regras:[{ grupo:2, minimo:1 }] }],
    ajustes:[{ posto:'po1', data:agDia(50), de:960, ate:1020, minimo:0 }],
    presencas:[{ posto:'po1', registro:11, data:agDia(50), de:780, ate:900, por:11 }, { posto:'po2', registro:17, data:agDia(50), de:780, ate:840, por:4 }, { posto:'po2', registro:11, data:agDia(51), de:540, ate:600, por:11 }, { posto:'po2', registro:17, data:agDia(51), de:540, ate:600, por:17 }] } };
  DADOS.evento_participantes = [
    { missao_id:'e1', registro:4, papel:'obrigatorio', resposta:'vou' }, { missao_id:'e1', registro:11, papel:'obrigatorio', resposta:'vou' },
    { missao_id:'e1', registro:17, papel:'obrigatorio', resposta:'talvez' },
    { missao_id:'e2', registro:11, papel:'obrigatorio', resposta:'vou' }, { missao_id:'e2', registro:4, papel:'obrigatorio', resposta:'pendente' },
    { missao_id:'e3', registro:4, papel:'obrigatorio', resposta:'vou' },
    { missao_id:'e4', registro:4, papel:'obrigatorio', resposta:'vou' }, { missao_id:'e4', registro:11, papel:'opcional', resposta:'pendente' },
    { missao_id:'e5', registro:17, papel:'obrigatorio', resposta:'vou' },
    { missao_id:'e6', registro:4, papel:'obrigatorio', resposta:'vou' }, { missao_id:'e6', registro:11, papel:'obrigatorio', resposta:'vou' }, { missao_id:'e6', registro:17, papel:'obrigatorio', resposta:'vou' }
  ];
  DADOS.evento_externos = [{ id:'x1', missao_id:'e3', email:'contato@parceiro.com', nome:'Dra. Lima', resposta:'vou' }];
  DADOS.calendario_itens = [{ id:'m1', titulo:'Prazo UFMG: trancamento parcial', tipo:'prazo', data_inicio:agDia(4), data_fim:agDia(4), observacao:null, registro:null }];
  DADOS.agenda_ausencias = [{ id:'au1', registro:17, tipo:'ferias', inicio:agDia(8) + 'T03:00:00Z', fim:agDia(12) + 'T03:00:00Z', dia_inteiro:true, observacao:null }];
  DADOS.atividades = [
    { id:'a1', codigo:'ORT-14', titulo:'Calibrar o encoder da bancada 2', prazo:agDia(1), status:'fazendo', prioridade:'alta', responsavel:4, arquivada:false },
    { id:'a2', codigo:'ORT-15', titulo:'Revisar o USRS', prazo:agDia(40), status:'a_fazer', prioridade:'media', responsavel:4, arquivada:false }
  ];
  window.__agenda = DADOS;

  /* ---- v29: a presença e o início ----
     Três check-ins nas últimas horas, o placar do mês, uma folha de
     check-in e os links úteis. */
  const agoraMenos = min => new Date(Date.now() - min * 60000).toISOString();
  DADOS.presencas = [{ registro:11, registrado_em:agoraMenos(35) }, { registro:4, registrado_em:agoraMenos(90) }, { registro:23, registrado_em:agoraMenos(150) }];
  DADOS.status_membro = [{ registro:11, tipo:'find_me_at', local:'Bancada 2', definido_em:agoraMenos(30) }];
  DADOS.checkin_folhas = [{ id:'f1', numero:1, token:'7b1f3c1e-2a4d-4c55-9d7e-0a1b2c3d4e5f', rotulo:'Porta do LABBIO', criada_em:agoraMenos(60*24*9),
    criada_por:'Ana Figueiredo', revogada_em:null, usos:14, ultimo_uso:agoraMenos(60*26) }];
  DADOS.portal_links = [
    { id:'l1', titulo:'Drive da equipe', url:'https://drive.google.com', descricao:'Pastas compartilhadas', grupo:'Ferramentas', ordem:10, ativo:true },
    { id:'l2', titulo:'Site institucional', url:'https://neurodynamics.dev', descricao:'neurodynamics.dev', grupo:'Institucional', ordem:20, ativo:true },
    { id:'l3', titulo:'Presença', url:'#/equipe/presenca', descricao:'Check-in e placar', grupo:'Portal', ordem:30, ativo:true },
    { id:'l4', titulo:'Truque', url:'javascript:alert(1)', descricao:null, grupo:'Portal', ordem:40, ativo:true }
  ];
  /* ---- v30: as pílulas e os programados ----
     O PIL-99 aponta para um grupo que não existe mais; o PIL-07 está fora
     da série. Há um envio na fila (daqui a 2 dias) e um já feito. */
  const pil = (codigo, remetente, grupos, titulo, ordem, extra) => ({ id:'r-' + codigo, codigo, remetente, grupos, assunto:'Assunto ' + codigo,
    preheader:'Resumo ' + codigo, titulo, corpo:'Olá, {{primeiro_nome}}.\n\nTexto da pílula ' + codigo + '.', cta_rotulo:'Abrir', cta_link:'#/agenda',
    ordem, ativo:true, atualizado_em:agoraMenos(60*24*3), atualizado_por:null, ...(extra || {}) });
  const mmdd = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  DADOS.email_roteiros = [
    pil('PIL-01', 'pessoal', [], 'Agora é possível acompanhar o ranking de acessos ao LABBIO', 10),
    pil('PIL-02', 'leadership', [], 'Uma agenda só, no modelo do Google Agenda', 20),
    pil('PIL-04', 'pd', ['NRO_PROJECTS'], 'Cada projeto tem o seu rol de arquivos', 40),
    pil('PIL-05', 'ri', [], 'Eventos externos geram declaração de participação', 50),
    pil('PIL-06', 'leadership', ['NRO_LEADERSHIP', 'NRO_MANAGERS'], 'Os OKRs agora se leem como um mapa', 60),
    pil('PIL-07', 'pessoal', [], 'Os treinamentos atribuídos ao seu grupo estão no SOMA', 70, { ativo:false }),
    pil('PIL-99', 'marketing', ['Grupo Antigo'], 'Uma pílula de grupo extinto', 990),
    /* 2.40.0: duas datas comemorativas, uma daqui a 10 dias (sem envio na
       fila: a tela avisa) e outra daqui a 200 */
    pil('FES-01', 'leadership', [], 'Feliz {{ano_seguinte}}', 900, { data_anual:mmdd(10), hora_anual:'10:00:00', assunto:'Boas festas de {{ano}}' }),
    pil('FES-02', 'leadership', [], 'Data do meio do ano', 910, { data_anual:mmdd(200), hora_anual:'09:00:00' })
  ];
  const emDias = (d) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(9, 0, 0, 0); return x.toISOString(); };
  DADOS.email_programados = [
    { id:'e1', assunto:'Assunto PIL-02', remetente:'leadership', remetente_nome:'Leadership | NeuroDynamics', html:'<p>Olá, {{primeiro_nome}}.</p>', texto:'',
      todos:true, grupos:[], registros:[], enviar_em:emDias(2), status:'programado', roteiro_id:'r-PIL-02', criado_por:'Ana Figueiredo',
      criado_em:agoraMenos(60), enviado_em:null, enviados:0, falhas:0, erro:null },
    { id:'e2', assunto:'Assunto PIL-01', remetente:'pessoal', remetente_nome:'Depto. de Pessoal | NeuroDynamics', html:'<p>Olá, {{primeiro_nome}}.</p>', texto:'',
      todos:true, grupos:[], registros:[], enviar_em:emDias(-3), status:'enviado', roteiro_id:'r-PIL-01', criado_por:'Ana Figueiredo',
      criado_em:emDias(-5), enviado_em:emDias(-3), enviados:2, falhas:0, erro:null }
  ];
  DADOS.placar = { mes: new Date().toISOString().slice(0, 7), dias_uteis_mes: 18,
    ranking: [{ registro:11, nome:'Bruno Tavares', dias:15 }, { registro:4, nome:'Ana Figueiredo', dias:12 }, { registro:23, nome:'Diego Prado', dias:9 },
      { registro:17, nome:'Carla Mendonça', dias:4 }],
    sequencias: [{ registro:11, nome:'Bruno Tavares', atual:9, recorde:14 }, { registro:4, nome:'Ana Figueiredo', atual:3, recorde:6 }],
    eu: { dias:12, posicao:2, atual:3, recorde:6 } };

  /* os complementos (stub-aacc.js, stub-trabalhos.js) mexem nos mesmos dados */
  window.__stubDados = DADOS;
  /* doc_arquivos é o que a lista de projetos lê para o progresso: sai do rol */
  DADOS.doc_arquivos = DADOS.doc_rol.map(r => ({ id:r.id, projeto_id:r.projeto_id || null, serie_id:r.serie_id,
    status:r.status, rev_pendente:r.rev_pendente }));

  /* as tabelas do site (2.21.0) gravam de verdade, com a guarda do banco:
     quem não é gestão grava rascunho e não mexe no que está no ar */
  const PERSISTE = ['site_projetos','site_projeto_numeros','site_projeto_saidas'];
  let seqStub = 0;
  const gestaoStub = () => ['admin','pessoal','lideranca'].includes(DADOS.perfis[0].papel);
  function builder(tabela){
    let linhas = (DADOS[tabela] || []).map(r => ({ ...r }));
    const filtros = [];
    const b = {
      select(cols){ b._cols = String(cols || ''); return b; },
      /* "slot.edicao_id": o supabase-js filtra por coluna da tabela embutida */
      eq(c, v){ filtros.push(r => c.split('.').reduce((o, k) => o?.[k], r) === v); return b; },
      neq(c, v){ filtros.push(r => r[c] !== v); return b; },
      in(c, vs){ filtros.push(r => vs.includes(r[c])); return b; },
      gte(){ return b; }, lte(){ return b; }, gt(){ return b; }, lt(){ return b; },
      or(){ return b; }, not(){ return b; }, is(){ return b; }, ilike(){ return b; },
      order(){ return b; }, limit(){ return b; },
      /* as escritas ficam em window.__escritas, para o teste conferir */
      insert(d){ (window.__escritas ||= []).push({ tabela, op:'insert', dados:d }); if (PERSISTE.includes(tabela)) b._ins = d; return b; },
      update(d){ (window.__escritas ||= []).push({ tabela, op:'update', dados:d });
        if (tabela === 'treinamento_config') Object.assign(DADOS.treinamento_config[0], d, d.readme !== undefined ? { readme_atualizado_em:new Date().toISOString(), readme_atualizado_por:'Ana Figueiredo' } : {});
        /* as pílulas (v30) mudam de verdade: a tela volta com o resultado */
        if (tabela === 'email_roteiros' || PERSISTE.includes(tabela)) b._muda = d;
        return b; },
      upsert(d){ (window.__escritas ||= []).push({ tabela, op:'upsert', dados:d }); return b; },
      delete(){ (window.__escritas ||= []).push({ tabela, op:'delete' }); if (PERSISTE.includes(tabela)) b._apaga = true; return b; },
      maybeSingle(){ b._um = true; return b; },
      single(){ b._um = true; return b; },
      then(ok){
        const item = tabela !== 'site_projetos' && PERSISTE.includes(tabela);
        if (item && !gestaoStub() && (b._muda || b._apaga)
            && DADOS[tabela].some(r => filtros.every(f => f(r)) && r.publicado))
          return Promise.resolve(ok({ data:null, error:{ message:'no_ar', code:'42501' } }));
        if (b._ins){
          const novos = [].concat(b._ins).map(x => ({ id: tabela + '-' + (++seqStub), criado_em: new Date().toISOString(), publicado:false, ...x,
            ...(item ? { criado_por: DADOS.perfis[0].registro } : {}), ...(item && !gestaoStub() ? { publicado:false } : {}) }));
          (DADOS[tabela] ||= []).push(...novos); b._ins = null;
          return Promise.resolve(ok({ data: b._um ? { ...novos[0] } : novos.map(r => ({ ...r })), error:null }));
        }
        if (b._apaga){ DADOS[tabela] = DADOS[tabela].filter(r => !filtros.every(f => f(r))); b._apaga = false;
          return Promise.resolve(ok({ data:null, error:null })); }
        if (b._muda && item && !gestaoStub()) b._muda = { ...b._muda, publicado:false };
        if (b._muda){ DADOS[tabela].filter(r => filtros.every(f => f(r))).forEach(r => Object.assign(r, b._muda)); b._muda = null;
          linhas = DADOS[tabela].map(r => ({ ...r })); }
        let res = linhas.filter(r => filtros.every(f => f(r)));
        /* os horários do PS com os agendamentos e o candidato embutidos,
           como a agenda de quem conduz lê (2.17.1) */
        if (tabela === 'ps_slots' && /ps_agendamentos\(/.test(b._cols || ''))
          res = res.map(sl => ({ ...sl, ps_agendamentos: (DADOS.ps_agendamentos || []).filter(a => a.slot_id === sl.id)
            .map(a => ({ id:a.id, candidato: (DADOS.ps_candidatos || []).find(c => c.id === a.candidato_id) || null })) }));
        return Promise.resolve(ok({ data: b._um ? (res[0] || null) : res, error: null }));
      }
    };
    return b;
  }

  window.supabase = {
    createClient(){
      return {
        /* Realtime (2.19.2, as salas): canais de broadcast de mentira. window.__canais guarda os inscritos por
           tópico; window.__canalDispara(topico) entrega um "mudou" como se viesse de outro aparelho ou do banco;
           window.__enviados guarda o que esta página avisou. */
        channel: topico => {
          const c = { topico, ouvintes: [],
            on(tipo, filtro, cb){ this.ouvintes.push({ tipo, evento: filtro && filtro.event, cb }); return this; },
            subscribe(cb){ ((window.__canais ||= {})[topico] ||= []).push(c); if (cb) setTimeout(() => cb('SUBSCRIBED'), 0); return this; },
            send(m){ (window.__enviados ||= []).push({ topico, ...m }); return Promise.resolve('ok'); } };
          window.__canalDispara ||= t => ((window.__canais || {})[t] || []).forEach(x => x.ouvintes.forEach(o => o.cb({ event:'mudou', payload:{} })));
          return c;
        },
        removeChannel: c => { const l = (window.__canais || {})[c.topico]; if (l) window.__canais[c.topico] = l.filter(x => x !== c); return Promise.resolve('ok'); },
        /* toda tabela lida e toda RPC chamada, em ordem (window.__tabelas, window.__chamadas) */
        from: (t, ...resto) => { (window.__tabelas ||= []).push(t); return builder(t, ...resto); },
        rpc: async (nome, args) => {
          (window.__chamadas ||= []).push(nome);
          /* Este stub é o banco sem a 3.0.0: o que ela cria não existe aqui, e quem chama recebe o que o
             PostgREST responde. Os dados da 3.0.0 estão em stub-acessos.js, carregado depois. */
          if (/^(acesso_|acessos_|agente_|agentes_|caixa_|conta_(bloquear|externa_salvar|pedir_vinculo|recusar|sessoes_encerrar|situacao|vincular)$|contas_(lista|pendentes)$|convite_|convites_|diretorio$|diretorio_|grupo_(incluir|politica_salvar|recurso_salvar)$|ligacao_fluxo_|fluxos_|itens_para_pedir$|jornada_|jornadas_|pedido_|pedidos_|perfil_salvar$|perfis_lista$|pessoa_ver$|provisao_|registro_buscar$|revisao_|revisoes_|rotina_acessos$|seguranca_salvar$|servico_salvar$|servicos_lista$|sessao_|sessoes_|sistema_|sistemas_|substituto_salvar$)/.test(nome))
            return { data:null, error:{ code:'PGRST202', message:`Could not find the function public.${nome} in the schema cache` } };
          /* ---- 2.19.2: Relações institucionais (window.__riDB). Sem window.__teste.ri, só a indicação funciona. ---- */
          if (/^ri_/.test(nome)){
            (window.__rpcs ||= []).push({ nome, p:args });
            const ok = d => ({ data:{ status:'ok', ...(d || {}) }, error:null }), nega = { data:{ status:'sem_permissao' }, error:null };
            const pode = !!(window.__teste || {}).ri;
            const D = window.__riDB ||= (() => {
              const c = (id, nome, extra) => ({ id, natureza:'pessoa', nome, cargo:null, organizacao_id:null, funcao:'stakeholder', proximidade:2, estagio:'identificado',
                influencia:null, interesse:null, tags:[], cidade:null, resumo:null, responsavel:4, proximo_passo:null, proximo_em:null, ativo:true,
                atualizado_em:'2026-10-01T12:00:00Z', canais:[], notas:null, origem:null, ...extra });
              const dia = n => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
              return { seq:100, contatos:[
                  c(1, 'Hospital das Clínicas', { natureza:'organizacao', cargo:'Hospital', funcao:'saude', proximidade:3, estagio:'conhecendo' }),
                  c(2, 'Ana Souza', { cargo:'Diretora clínica', organizacao_id:1, funcao:'parceiro', proximidade:4, estagio:'colaborando', influencia:5, interesse:4,
                    tags:['Reabilitação'], resumo:'Abre portas no HC.', canais:[{ tipo:'email', valor:'ana@hc.br' }], proximo_passo:'Marcar a visita ao centro de reabilitação', proximo_em:dia(4) }),
                  c(3, 'Bruno Lima', { funcao:'investidor', proximidade:2, estagio:'primeiro_contato', proximo_passo:'Enviar a proposta', proximo_em:dia(-3) }),
                  c(4, 'Fundação Apoio', { natureza:'organizacao', funcao:'fomento', proximidade:1, estagio:'identificado' }),
                  c(5, 'Carla Dias', { funcao:'mentor', proximidade:5, estagio:'parceria', ativo:false })],
                relacoes:[{ id:1, a:2, b:3, tags:['Amizade'], sinal:'positiva', forca:4, nota:null }],
                interacoes:[{ id:1, data:'2026-07-01', tipo:'reuniao', resumo:'Apresentação.', contatos:[2], missao_id:null, autor:4 }],
                missoes:[{ id:1, nome:'Feira Hospitalar', tipo:'feira', status:'confirmado', inicio:'2099-11-10', fim:'2099-11-12', local:'São Paulo', modalidade:'presencial',
                  link:null, organizador:null, objetivos:['Conhecer stakeholders'], publico:null, custo:null, participantes:[4], contatos:[2], resultados:null, avaliacao:null, notas:null }],
                indicacoes:[{ id:1, tipo:'contato', autor:11, dados:{ nome:'Tio Carlos', por_que:'Potencial investidor', relacao:'tio' }, status:'nova', resposta:null, criado_em:'2026-10-10T12:00:00Z' }] };
            })();
            const nm = r => DADOS.membros.find(m => m.registro === r)?.nome || null;
            const json = c => ({ ...c, organizacao:D.contatos.find(o => o.id === c.organizacao_id)?.nome || null, responsavel_nome:nm(c.responsavel),
              ultima_interacao:D.interacoes.filter(i => i.contatos.includes(c.id)).map(i => i.data).sort().at(-1) || null,
              n_interacoes:D.interacoes.filter(i => i.contatos.includes(c.id)).length });
            const ev = e => ({ ...e, participantes_nomes:e.participantes.map(nm), contatos_lista:e.contatos.map(i => ({ id:i, nome:D.contatos.find(c => c.id === i)?.nome })) });
            const a = args || {};
            if (nome === 'ri_indicar'){ const id = ++D.seq; D.indicacoes.unshift({ id, tipo:a.p.tipo, autor:4, dados:a.p.dados, status:'nova', resposta:null, criado_em:new Date().toISOString() }); return ok({ id }); }
            if (nome === 'ri_minhas_indicacoes') return ok({ indicacoes:D.indicacoes.filter(i => i.autor === 4) });
            if (!pode) return nega;
            if (nome === 'ri_dados') return ok({ contatos:D.contatos.map(json), relacoes:D.relacoes, equipe:[{ registro:4, nome:'Ana Figueiredo' }],
              indicacoes_novas:D.indicacoes.filter(i => ['nova', 'em_analise'].includes(i.status)).length });
            if (nome === 'ri_contato_ler'){
              const c = D.contatos.find(x => x.id === a.p_id); if (!c) return { data:{ status:'nao_encontrado' }, error:null };
              return ok({ contato:json(c), interacoes:D.interacoes.filter(i => i.contatos.includes(c.id)).map(i => ({ ...i, autor_nome:nm(i.autor) })),
                relacoes:D.relacoes.filter(r => r.a === c.id || r.b === c.id), membros:D.contatos.filter(m => m.organizacao_id === c.id),
                missoes:D.missoes.filter(e => e.contatos.includes(c.id)) });
            }
            if (nome === 'ri_contato_salvar'){
              const p = a.p; if (!String(p.nome || '').trim()) return { data:{ status:'invalido', campo:'nome' }, error:null };
              let c = p.id ? D.contatos.find(x => x.id === p.id) : null;
              if (!c){ c = { id:++D.seq }; D.contatos.push(c); }
              Object.assign(c, { ...p, id:c.id, nome:p.nome.trim(), atualizado_em:new Date().toISOString() });
              return ok({ id:c.id, contato:json(c) });
            }
            if (nome === 'ri_contato_estagio'){ const c = D.contatos.find(x => x.id === a.p_id); c.estagio = a.p_estagio; return ok(); }
            if (nome === 'ri_contato_excluir'){ D.contatos = D.contatos.filter(x => x.id !== a.p_id); D.relacoes = D.relacoes.filter(r => r.a !== a.p_id && r.b !== a.p_id); return ok(); }
            if (nome === 'ri_relacao_salvar'){
              const p = a.p, x = Math.min(p.a, p.b), y = Math.max(p.a, p.b);
              let r = D.relacoes.find(r2 => r2.a === x && r2.b === y); if (!r){ r = { id:++D.seq, a:x, b:y }; D.relacoes.push(r); }
              Object.assign(r, { tags:p.tags || [], sinal:p.sinal, forca:p.forca, nota:p.nota || null }); return ok({ relacao:r });
            }
            if (nome === 'ri_relacao_excluir'){ D.relacoes = D.relacoes.filter(r => r.id !== a.p_id); return ok(); }
            if (nome === 'ri_interacao_salvar'){
              const p = a.p; let i = p.id ? D.interacoes.find(x => x.id === p.id) : null;
              if (!i){ i = { id:++D.seq, autor:4 }; D.interacoes.push(i); }
              Object.assign(i, { data:p.data, tipo:p.tipo, resumo:p.resumo, contatos:p.contatos, missao_id:p.missao_id || null });
              if (p.proximo_passo) D.contatos.filter(c => p.contatos.includes(c.id)).forEach(c => { c.proximo_passo = p.proximo_passo; c.proximo_em = p.proximo_em; });
              return ok({ id:i.id });
            }
            if (nome === 'ri_interacao_excluir'){ D.interacoes = D.interacoes.filter(i => i.id !== a.p_id); return ok(); }
            if (nome === 'ri_missoes_listar') return ok({ missoes:D.missoes.map(ev) });
            if (nome === 'ri_missao_salvar'){
              const p = a.p; let e = p.id ? D.missoes.find(x => x.id === p.id) : null;
              if (!e){ e = { id:++D.seq }; D.missoes.push(e); }
              Object.assign(e, { ...p, id:e.id }); return ok({ id:e.id, evento:ev(e) });
            }
            if (nome === 'ri_missao_excluir'){ D.missoes = D.missoes.filter(e => e.id !== a.p_id); return ok(); }
            if (nome === 'ri_indicacoes_listar') return ok({ indicacoes:D.indicacoes.map(i => ({ ...i, autor_nome:nm(i.autor) })) });
            if (nome === 'ri_indicacao_decidir'){
              const i = D.indicacoes.find(x => x.id === a.p_id);
              if (a.p_acao === 'recusar' && !a.p_resposta) return { data:{ status:'resposta_obrigatoria' }, error:null };
              i.status = { em_analise:'em_analise', aceitar:'aceita', recusar:'recusada' }[a.p_acao]; i.resposta = a.p_resposta || i.resposta;
              if (a.p_acao === 'aceitar' && i.tipo === 'contato'){ const c = { id:++D.seq, natureza:'pessoa', nome:i.dados.nome, funcao:'stakeholder', proximidade:1,
                estagio:'identificado', tags:[], canais:[], ativo:true, responsavel:4, origem:'Indicação' }; D.contatos.push(c); i.contato_id = c.id; return ok({ contato_id:c.id }); }
              return ok();
            }
            /* financiamento */
            D.editais ||= [{ id:1, codigo:'EDT-001', titulo:'Centelha MG', financiador:'FAPEMIG', financiador_id:null, chamada:'05/2026', link:'https://fapemig.br/centelha',
              resumo:'Ideias inovadoras.', tipo:'inovacao', status:'preparando', valor_maximo:80000, valor_solicitado:null, valor_aprovado:null, contrapartida:null,
              abertura:'2026-10-01', prazo:'2099-11-30', resultado:null, duracao_meses:12, proponente:'fundacao', responsavel_submissao:'FUNDEP', responsavel:4,
              pela_ufmg:true, outro_grupo:null, empresa:null, temas:['Saúde'], arranjo:[{ rotulo:'TRL mínimo', valor:'3' }],
              cronograma:[{ data:'2026-10-01', etapa:'Abertura', feito:true }, { data:'2099-11-30', etapa:'Submissão', feito:false }],
              checklist:[{ item:'Carta de anuência', feito:false }, { item:'Plano de trabalho', feito:true }], corpo:'## Elegibilidade\nStartups.', fonte_md:null,
              contatos:[1], equipe:[4], notas:null, atualizado_em:'2026-10-10T12:00:00Z' }];
            const edj = e => ({ ...e, responsavel_nome:nm(e.responsavel), checklist_total:e.checklist.length, checklist_feitos:e.checklist.filter(c => c.feito).length,
              proxima_etapa:e.cronograma.filter(c => !c.feito && c.data).sort((x, y) => x.data.localeCompare(y.data))[0] || null,
              contatos_lista:e.contatos.map(i => ({ id:i, nome:D.contatos.find(c => c.id === i)?.nome })), equipe_nomes:e.equipe.map(r => ({ registro:r, nome:nm(r) })) });
            if (nome === 'ri_resumo') return ok({ contatos:D.contatos.filter(c => c.ativo).length, organizacoes:D.contatos.filter(c => c.ativo && c.natureza === 'organizacao').length,
              passos_atrasados:0, missoes_proximas:D.missoes.length, missoes_realizadas:0, editais_ativos:D.editais.filter(e => ['radar', 'avaliando', 'preparando', 'submetido'].includes(e.status)).length,
              prazos_30:0, em_execucao:0, indicacoes_abertas:D.indicacoes.filter(i => ['nova', 'em_analise'].includes(i.status)).length });
            if (nome === 'ri_editais_listar') return ok({ editais:D.editais.map(edj), equipe:[{ registro:4, nome:'Ana Figueiredo' }] });
            if (nome === 'ri_edital_ler'){ const e = D.editais.find(x => x.id === a.p_id); return e ? ok({ edital:edj(e) }) : { data:{ status:'nao_encontrado' }, error:null }; }
            if (nome === 'ri_edital_salvar'){
              const p = a.p; if (!String(p.titulo || '').trim()) return { data:{ status:'invalido', campo:'titulo' }, error:null };
              let e = p.id ? D.editais.find(x => x.id === p.id) : null;
              if (!e){ e = { id:++D.seq, codigo:'EDT-' + String(D.editais.length + 1).padStart(3, '0') }; D.editais.push(e); }
              Object.assign(e, { tipo:'pesquisa', status:'radar', proponente:'coordenador', temas:[], arranjo:[], cronograma:[], checklist:[], contatos:[], equipe:[], ...p, id:e.id, codigo:e.codigo,
                cronograma:(p.cronograma || []).map(c => ({ ...c, feito:!!c.feito })), checklist:(p.checklist || []).map(c => ({ ...c, feito:!!c.feito })), atualizado_em:new Date().toISOString() });
              return ok({ id:e.id, edital:edj(e) });
            }
            if (nome === 'ri_edital_status'){ D.editais.find(x => x.id === a.p_id).status = a.p_status; return ok(); }
            if (nome === 'ri_edital_marcar'){ D.editais.find(x => x.id === a.p_id)[a.p_lista][a.p_indice].feito = a.p_feito; return ok(); }
            if (nome === 'ri_edital_excluir'){ D.editais = D.editais.filter(x => x.id !== a.p_id); return ok(); }
            return { data:null, error:{ message:'stub ri: ' + nome } };
          }
          /* ---- 2.19.2: Recursos (catálogo colaborativo). window.__teste.recursos = { gestao:false } tira a gestão. ---- */
          if (/^recursos?_/.test(nome)){
            (window.__rpcs ||= []).push({ nome, p:args });
            const T = (window.__teste || {}).recursos || {};
            const gestao = T.gestao !== undefined ? T.gestao : DADOS.perfis[0].papel === 'admin';
            const ok = d => ({ data:d, error:null });
            const DB = window.__rcsDB ||= (() => {
              const mk = (slug, nome, url, pub, tipo, funcao, extra = {}) => ({ id:'id-' + slug, slug, nome, url, publicador:pub, logo_url:null, tipo, funcao,
                instrucoes_baixar:null, instrucoes_usar:null, tags:[], plataformas:['Windows'], acesso:['gratis'], status:'ativo', padrao_nro:false,
                criado_em:'2026-10-01T12:00:00Z', atualizado_em:'2026-10-01T12:00:00Z', criado_por_nome:'Ana Figueiredo', atualizado_por_nome:'Ana Figueiredo', notas:{}, comentarios_lista:[], ...extra });
              return { lista:[
                mk('visual-studio-code', 'Visual Studio Code', 'https://code.visualstudio.com', 'Microsoft', 'software', 'Editor de código e IDE padrão da equipe.',
                  { padrao_nro:true, tags:['IDE', 'Editor', 'VS Code'], plataformas:['Windows', 'macOS', 'Linux'], instrucoes_baixar:'1. Abra code.visualstudio.com.\n2. Instale.', 
                    instrucoes_usar:'Use o Git Bash como terminal:\n`git --version`\n- Extensão C/C++\n- Extensão PlatformIO', notas:{ 11:5, 17:4 },
                    comentarios_lista:[{ id:'c1', registro:11, autor:'Bruno Tavares', texto:'Settings Sync salvou a minha vida.', criado_em:'2026-10-05T12:00:00Z' }] }),
                mk('git-bash-git-for-windows', 'Git Bash (Git for Windows)', 'https://gitforwindows.org', 'Git for Windows', 'software', 'Controle de versão e terminal no Windows.',
                  { padrao_nro:true, tags:['Git', 'Terminal', 'Controle de versão'] }),
                mk('figma', 'Figma', 'https://www.figma.com', 'Figma', 'software', 'Design de interfaces e protótipos.', { tags:['Design', 'Estudante'], plataformas:['Web', 'macOS'], acesso:['freemium', 'estudante'], notas:{ 11:4 } }),
                mk('platformio-ide', 'PlatformIO IDE', 'https://platformio.org', 'PlatformIO Labs', 'software', 'Compila e grava microcontroladores pelo VS Code.',
                  { tags:['Gravação', 'Microcontroladores', 'ESP32', 'STM32', 'VS Code'], plataformas:['VS Code', 'Windows', 'Linux'], notas:{ 11:5, 17:5, 23:3 } }),
                mk('esptool', 'esptool', 'https://github.com/espressif/esptool', 'Espressif', 'software', 'Grava e apaga a flash de ESP32.', { tags:['Gravação', 'Microcontroladores', 'ESP32'], plataformas:['Windows', 'macOS', 'Linux'] }),
                mk('ghidra', 'Ghidra', 'https://github.com/NationalSecurityAgency/ghidra', 'NSA', 'repositorio', 'Engenharia reversa de software.', { tags:['NSA', 'Engenharia reversa', 'Ainda não testada'], plataformas:['Windows', 'macOS', 'Linux'] }),
                mk('github-student-developer-pack', 'GitHub Student Developer Pack', 'https://education.github.com/pack', 'GitHub', 'beneficio', 'Ofertas gratuitas para estudantes.', { tags:['Estudante', 'Domínio', 'Hospedagem'], plataformas:['Web'], acesso:['estudante'], notas:{ 11:5 } }),
                mk('ferramenta-antiga', 'Ferramenta antiga', 'https://antiga.example.com', 'Alguém', 'software', 'Descontinuada.', { status:'inativo', tags:['Legado'] })],
                prox:100 };
            })();
            const resumo = (x, completo) => { const v = Object.values(x.notas || {}); const n = v.length;
              const base = { id:x.id, slug:x.slug, nome:x.nome, url:x.url, publicador:x.publicador, logo_url:x.logo_url, tipo:x.tipo, funcao:x.funcao, tags:x.tags, plataformas:x.plataformas,
                acesso:x.acesso, status:x.status, padrao_nro:x.padrao_nro, criado_em:x.criado_em, atualizado_em:x.atualizado_em, media: n ? Math.round(v.reduce((a, b) => a + b, 0) / n * 100) / 100 : null,
                avaliacoes:n, comentarios:x.comentarios_lista.length, minha:(x.notas || {})[4] ?? null };
              return completo ? { ...base, instrucoes_baixar:x.instrucoes_baixar, instrucoes_usar:x.instrucoes_usar, criado_por_nome:x.criado_por_nome, atualizado_por_nome:x.atualizado_por_nome,
                comentarios_lista:x.comentarios_lista.map(c => ({ ...c, meu:c.registro === 4, pode_apagar:c.registro === 4 || gestao })) } : base; };
            const chave = u => String(u).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[\/#?]+$/, '');
            const achar = slug => DB.lista.find(x => x.slug === slug);
            if (nome === 'recursos_listar') return ok({ status:'ok', gestao, recursos:DB.lista.map(x => resumo(x, false)) });
            if (nome === 'recurso_ler'){ const x = achar(args.p_slug); return ok(x ? { status:'ok', gestao, recurso:resumo(x, true) } : { status:'nao_encontrado' }); }
            if (nome === 'recurso_avaliar'){ const x = achar(args.p_slug); if (!x) return ok({ status:'nao_encontrado' });
              if (!args.p_estrelas) delete x.notas[4]; else x.notas[4] = args.p_estrelas; return ok({ status:'ok', recurso:resumo(x, false) }); }
            if (nome === 'recurso_comentar'){ const x = achar(args.p_slug); if (!x) return ok({ status:'nao_encontrado' }); const t = String(args.p_texto || '').trim(); if (!t) return ok({ status:'invalido' });
              x.comentarios_lista.push({ id:'c' + (DB.prox++), registro:4, autor:'Ana Figueiredo', texto:t, criado_em:'2026-10-12T12:00:00Z' });
              return ok({ status:'ok', comentarios_lista:resumo(x, true).comentarios_lista }); }
            if (nome === 'recurso_comentario_apagar'){ for (const x of DB.lista){ const i = x.comentarios_lista.findIndex(c => c.id === args.p_id); if (i >= 0){ x.comentarios_lista.splice(i, 1); return ok({ status:'ok', comentarios_lista:resumo(x, true).comentarios_lista }); } } return ok({ status:'nao_encontrado' }); }
            if (nome === 'recurso_salvar'){
              const p = args.p || {};
              if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(p.url || '')) return ok({ status:'invalido', campo:'url' });
              if (!String(p.nome || '').trim()) return ok({ status:'invalido', campo:'nome' });
              if (!String(p.funcao || '').trim()) return ok({ status:'invalido', campo:'funcao' });
              const dup = DB.lista.find(x => chave(x.url) === chave(p.url) && x.id !== p.id); if (dup) return ok({ status:'duplicado', slug:dup.slug, nome:dup.nome });
              const campos = { url:p.url, nome:p.nome, publicador:p.publicador || null, logo_url:p.logo_url || null, tipo:p.tipo, funcao:p.funcao, instrucoes_baixar:p.instrucoes_baixar || null,
                instrucoes_usar:p.instrucoes_usar || null, tags:p.tags || [], plataformas:p.plataformas || [], acesso:p.acesso || [], status:p.status || 'ativo' };
              if (p.id){ const x = DB.lista.find(y => y.id === p.id); Object.assign(x, campos, { atualizado_por_nome:'Ana Figueiredo' }); if (gestao && 'padrao_nro' in p) x.padrao_nro = !!p.padrao_nro; return ok({ status:'ok', slug:x.slug }); }
              const slug = String(p.nome).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
              DB.lista.push({ id:'id-' + slug, slug, ...campos, padrao_nro:gestao && !!p.padrao_nro, criado_em:'2026-10-12T12:00:00Z', atualizado_em:'2026-10-12T12:00:00Z',
                criado_por_nome:'Ana Figueiredo', atualizado_por_nome:'Ana Figueiredo', notas:{}, comentarios_lista:[] });
              return ok({ status:'ok', slug });
            }
          }
          if (nome === 'notificacoes_marcar_lidas') return { data: 1, error: null };
          /* ---- v32: o sino que não empilha, a fila e o aparelho ---- */
          if (nome === 'notificacoes_limpar'){
            (window.__rpcs ||= []).push({ nome, p:args });
            if ((window.__teste || {}).v32 === 'falta') return { data:null, error:{ message:'function public.notificacoes_limpar does not exist' } };
            const antes = DADOS.notificacoes.length;
            DADOS.notificacoes = DADOS.notificacoes.filter(n => n.registro !== 4 || !(
              args?.p_ids ? args.p_ids.includes(n.id) : args?.p_todas ? true : n.lida));
            return { data: antes - DADOS.notificacoes.length, error:null };
          }
          if (nome === 'fila_empurrar'){
            (window.__rpcs ||= []).push({ nome, p:args });
            const f = window.__teste || {};
            return { data: f.empurrar === undefined ? true : f.empurrar, error:null };
          }
          if (nome === 'fila_situacao'){
            (window.__rpcs ||= []).push({ nome, p:args });
            const f = window.__teste || {};
            const agora = Date.now();
            const base = { status:'ok', agendada: f.fila !== 'sem_cron', em_curso_desde:null, ultima_inicio:new Date(agora - 40e3).toISOString(),
              ultima_fim:new Date(agora - 38e3).toISOString(),
              por_origem: f.fila === 'parada' ? { portal:new Date(agora - 40e3).toISOString(), agendamento:new Date(agora - 3 * 36e5).toISOString() }
                : f.fila === 'sem_cron' ? { portal:new Date(agora - 40e3).toISOString() }
                : { agendamento:new Date(agora - 40e3).toISOString() },
              ultimo_erro: f.fila === 'parada' ? { quando:new Date(agora - 36e5).toISOString(), resultado:{ status:'erro', detalhe:'401 Invalid JWT' } } : null,
              pendentes:{ avisos:3, agenda:1, declaracoes:0, programados:2, selecao:0 } };
            return { data: base, error:null };
          }
          /* 3.1.0: a gestão das ferramentas é só do grupo do Depto. de Pessoal; as telas com dados usam stub-acompanhamento.js */
          if (nome === 'acomp_painel' || nome === 'reporte_historico') return { data:{ status:'sem_permissao' }, error:null };
          if (nome === 'acomp_inicio') return { data:{ status:'ok', gere:false, sou_gestor:false, ferramentas:[] }, error:null };
          if (nome === 'push_chave_publica'){
            (window.__rpcs ||= []).push({ nome, p:args });
            /* uma chave P-256 de verdade, para o navegador aceitar a inscrição */
            return { data: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', error:null };
          }
          if (nome === 'push_inscrever'){
            (window.__rpcs ||= []).push({ nome, p:args });
            (DADOS.push_inscricoes ||= []).push({ id:'ap' + (DADOS.push_inscricoes.length + 1), ...args.p });
            return { data:{ status:'ok', id:'ap1' }, error:null };
          }
          if (nome === 'push_cancelar'){
            (window.__rpcs ||= []).push({ nome, p:args });
            const antes = (DADOS.push_inscricoes ||= []).length;
            DADOS.push_inscricoes = DADOS.push_inscricoes.filter(a => !(a.endpoint === args.p_endpoint || a.id === args.p_id));
            return { data: antes - DADOS.push_inscricoes.length, error:null };
          }
          if (nome === 'push_meus'){
            (window.__rpcs ||= []).push({ nome, p:args });
            /* window.__teste.outroAparelho: um celular inscrito antes, na mesma conta */
            if ((window.__teste || {}).outroAparelho && !DADOS.__outroAparelho){
              DADOS.__outroAparelho = true;
              (DADOS.push_inscricoes ||= []).push({ id:'ap-velho', aparelho:'Safari no iPhone', endpoint:'https://web.push.apple.com/QAbc-celular-velho' });
            }
            return { data: (DADOS.push_inscricoes || []).map(a => ({ id:a.id, aparelho:a.aparelho, criado_em:'2026-09-20T10:00:00Z',
              visto_em:'2026-09-28T10:00:00Z', endpoint_fim:String(a.endpoint || '').slice(-12) })), error:null };
          }
          if (nome === 'push_teste'){
            (window.__rpcs ||= []).push({ nome, p:args });
            return { data: (DADOS.push_inscricoes || []).length ? { status:'ok', id:99, aparelhos:DADOS.push_inscricoes.length }
              : { status:'sem_inscricao' }, error:null };
          }
          if (nome === 'notificacao_teste'){
            const f = window.__teste || {};
            if (f.rpc === 'sem_registro') return { data:{ status:'sem_registro' }, error:null };
            if (f.rpc === 'sem_email')    return { data:{ status:'sem_email' }, error:null };
            if (f.rpc === 'faltaMigracao')
              return { data:null, error:{ message:'function public.notificacao_teste() does not exist' } };
            /* f.levado: a passada do agendamento levou o aviso antes da do teste */
            if (f.levado){
              DADOS.notificacoes = DADOS.notificacoes.filter(n => n.tipo !== 'teste_email');
              DADOS.notificacoes.push({ id:900, registro:4, tipo:'teste_email', titulo:'Teste de envio', corpo:'', href:'#/inicio',
                lida:true, criado_em:new Date().toISOString(), email_em:new Date().toISOString() });
              return { data:{ status:'ok', id:900, email:'ana@neurodynamics.dev', modo:'imediato' }, error:null };
            }
            return { data:{ status:'ok', id:1, email:'ana@neurodynamics.dev',
                            modo: f.modo || 'imediato' }, error:null };
          }
          /* ---- 2.17.0: a foto, os relatos e os cartões ---- */
          const eAdm = () => DADOS.perfis[0].papel === 'admin';
          const regra = (k, p) => (window.__rpcs ||= []).push({ nome:k, p });
          /* ---- 2.18.0: os papéis por grupo ---- */
          const papeisStub = () => { const pf = DADOS.perfis[0];
            return pf.papeis || ['admin','pessoal','lideranca','selecao','leitura'].filter(k => k === (pf.papel || 'leitura') || k === 'leitura'); };
          if (nome === 'conta_ativa') return { data: !((window.__teste || {}).bloqueada || (window.__teste || {}).restrita), error:null };
          /* ---- 2.22.0: o modo restrito. window.__teste.restrita = { status:'Egresso'|'Desligado' }:
             a conta é a da Kátia (45); só a bloqueada (Sob demanda) recebe nao_restrita ---- */
          if (nome === 'inicio_restrito'){
            (window.__rpcs ||= []).push({ nome, p:args });
            const R = (window.__teste || {}).restrita;
            if (!R) return { data:{ status:'nao_restrita' }, error:null };
            return { data:{ status:'ok', eu:{ id:'00000000-0000-0000-0000-000000000045', email:'katia@nro.dev', registro:45,
                nome:'Kátia Dias', status:R.status || 'Egresso' },
              avisos:(R.avisos || []), links:DADOS.portal_links.filter(l => l.ativo) }, error:null };
          }
          /* ---- 2.19.1: gestores do LABBIO (db/2.19.1_labbio_base.sql).
             window.__teste.labbio = { conta: 'nao_gestor'|'convidado'|'ativo'|'revogado',
             principal: true|false }. Sem ele, a conta é de membro (nao_gestor).
             Para conta externa, qualquer RPC fora de labbio_* falha como na
             porta da API (window.__barradas anota quais). ---- */
          {
            const LB = (window.__teste || {}).labbio;
            const externa = LB && LB.conta && LB.conta !== 'nao_gestor';
            if (externa && !/^labbio_/.test(nome)){
              (window.__barradas ||= []).push(nome);
              return { data:null, error:{ code:'42501', message:'Esta conta é do painel do LABBIO e não acessa o portal da equipe.' } };
            }
            if (/^labbio_(eu|gestores_lista|convidar|aceitar|principal|revogar)$/.test(nome)){
              (window.__rpcs ||= []).push({ nome, p:args });
              const G = window.__lbG ||= [
                { id:'g1', nome:'Gestora Um', email:'gestora@labbio.test', situacao:'ativo', principal:true, convidado_em:'2026-10-01T12:00:00Z',
                  aceito_em:'2026-10-02T12:00:00Z', revogado_em:null, revogado_motivo:null, ultimo_acesso:'2026-10-10T12:00:00Z', tem_conta:true, convidado_por:'Ana Figueiredo' },
                { id:'g2', nome:'Gestor Dois', email:'dois@labbio.test', situacao:'convidado', principal:false, convidado_em:'2026-10-09T12:00:00Z',
                  aceito_em:null, revogado_em:null, revogado_motivo:null, ultimo_acesso:null, tem_conta:false, convidado_por:'Gestora Um' }];
              const ativo = LB && LB.conta === 'ativo';
              const souAdm = !externa && (DADOS.perfis[0].papel === 'admin');
              const eu = ativo ? { ...G[0], principal: LB.principal !== false } : null;
              const r = d => ({ data:d, error:null });
              /* o admin do SOMA (conta de membro) entra no painel com status próprio (2.19.1_labbio_admin) */
              if (nome === 'labbio_eu' && souAdm) return r({ status:'admin', gestor:{ id:null, nome:'Ana Figueiredo (admin do SOMA)',
                email:'ana@nro.dev', situacao:'ativo', principal:false, admin:true } });
              if (nome === 'labbio_eu') return r(!LB || LB.conta === 'nao_gestor' ? { status:'nao_gestor' }
                : LB.conta === 'ativo' ? { status:'ok', gestor:eu } : { status:LB.conta });
              if (nome === 'labbio_aceitar'){
                if (!/^[0-9a-f]{48}$/.test(args.p_token || '')) return r({ status:'invalido' });
                if (args.p_token.startsWith('0')) return r({ status:'expirado' });
                LB.conta = 'ativo'; return r({ status:'ok', gestor:{ ...G[0] } });
              }
              if (!(ativo || souAdm)) return r({ status:'sem_permissao' });
              if (nome === 'labbio_gestores_lista') return r({ status:'ok', gestores: structuredClone(G) });
              if (nome === 'labbio_convidar'){
                const e = String(args.p_email || '').trim().toLowerCase();
                if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return r({ status:'email_invalido' });
                if (!String(args.p_nome || '').trim()) return r({ status:'nome_obrigatorio' });
                if (/@nro\.dev$/.test(e)) return r({ status:'email_de_membro' });
                if (G.some(g => g.email === e && g.situacao === 'ativo')) return r({ status:'ja_ativo' });
                G.push({ id:'g' + (G.length + 1), nome:args.p_nome.trim(), email:e, situacao:'convidado', principal:false,
                  convidado_em:new Date().toISOString(), tem_conta:false, convidado_por: souAdm ? 'Ana Figueiredo' : 'Gestora Um' });
                return r({ status:'ok', id:'g' + G.length });
              }
              const podeEstrela = souAdm || (eu && eu.principal);
              if (nome === 'labbio_principal'){
                if (!podeEstrela) return r({ status:'sem_permissao' });
                const g = G.find(x => x.id === args.p_id && x.situacao === 'ativo'); if (!g) return r({ status:'invalido' });
                G.forEach(x => x.principal = x === g); return r({ status:'ok' });
              }
              if (nome === 'labbio_revogar'){
                if (!podeEstrela) return r({ status:'sem_permissao' });
                const g = G.find(x => x.id === args.p_id && x.situacao !== 'revogado'); if (!g) return r({ status:'invalido' });
                if (g.principal && G.some(x => x !== g && x.situacao === 'ativo')) return r({ status:'transfira_antes' });
                Object.assign(g, { situacao:'revogado', principal:false, revogado_em:new Date().toISOString(), revogado_motivo:args.p_motivo || null });
                return r({ status:'ok' });
              }
            }
          }
          /* ---- 2.19.1: painel do LABBIO (consultas, L3) e pedido de biometria (L5).
             As consultas pedem window.__teste.labbio.conta === 'ativo'. O pedido do
             membro lê window.__teste.biometria = { etapa, temAcesso, semDados }
             (sem ele: nenhum pedido). ---- */
          if (/^labbio_(inicio|membros|membro|checkins|treinamentos|revogacoes|revogacao_confirmar|solicitacoes|pedido_ler|pedido_decidir|pedido_meu|pedido_criar|pedido_enviar|pedido_cancelar|pedido_pessoal)$/.test(nome)){
            (window.__rpcs ||= []).push({ nome, p:args });
            const LB = (window.__teste || {}).labbio, BI = (window.__teste || {}).biometria || {};
            const r = d => ({ data:d, error:null });
            // conta_labbio(): gestor ativo ou o admin do SOMA com a conta de membro
            const gestor = (LB && LB.conta === 'ativo') || (!(LB && LB.conta && LB.conta !== 'nao_gestor') && DADOS.perfis[0].papel === 'admin');
            const pessoa = (registro, nome, extra = {}) => ({ registro, nome, foto_url:null, email_nro: nome.split(' ')[0].toLowerCase() + '@neurodynamics.dev',
              email_pessoal:null, telefone:'(31) 90000-0000', status:'Ativo', cargo:'Pesquisador(a)', area:'Órtese', trainee:false, gestor:4,
              gestor_nome:'Ana Figueiredo', termo:{ situacao:'pendente', enviado_em:null, conferido_em:null, arquivo:null },
              acesso:{ estado:'nao_possui', sub:null }, ...extra });
            const PED = window.__lbP ||= {
              id:'p1', registro:11, nome:'Bruno Tavares', protocolo:'SOL-0042', etapa: BI.etapa || 'labbio', versao:1, devolvido_por:null,
              justificativa:'Projeto da órtese, bancada do LABBIO', tempo:'Até o fim do semestre', encaminhado_em:'2026-10-10T12:00:00Z',
              criado_em:'2026-10-09T12:00:00Z', atualizado_em:'2026-10-10T12:00:00Z',
              enviada:{ versao:1, dados:{ nome_civil:'Bruno Tavares da Silva', cpf:'52998224725', matricula:'2021012345', nome:'Bruno Tavares',
                confirmado_em:'2026-10-01T12:00:00Z' }, foto_path:'11/p1/1.jpg', enviada_em:'2026-10-09T12:00:00Z' },
              eventos:[{ versao:1, de:'rascunho', para:'pessoal', ator:'membro', ator_nome:'Bruno Tavares', motivo:null, quando:'2026-10-09T12:00:00Z' },
                       { versao:1, de:'pessoal', para:'labbio', ator:'pessoal', ator_nome:'Carla Mendonça', motivo:null, quando:'2026-10-10T12:00:00Z' }] };
            const REV = window.__lbR ||= [{ id:'rv1', registro:46, nome:'Lia Moura', status_de:'Ativo', status_para:'Desligado',
              criada_em:'2026-10-08T12:00:00Z', confirmada_em:null, observacao:null, confirmada_por:null }];
            const evento = (de, para, ator, motivo) => PED.eventos.push({ versao:PED.versao, de, para, ator, ator_nome: ator === 'labbio' ? 'Gestora Um' : 'Bruno Tavares', motivo: motivo || null, quando:new Date().toISOString() });
            // o lado do membro
            if (nome === 'labbio_pedido_meu') return r({ status:'ok', tem_acesso: !!BI.temAcesso,
              dados: BI.semDados ? null : { nome_civil:'Ana Figueiredo', cpf:'52998224725', matricula:'2020000004', nome:'Ana Figueiredo', confirmado_em:'2026-10-01T12:00:00Z' },
              campos:['nome_civil','cpf','matricula'], pedido: BI.etapa ? { ...structuredClone(PED), registro:4, nome:'Ana Figueiredo' } : null });
            if (nome === 'labbio_pedido_criar'){
              if (BI.temAcesso) return r({ status:'ja_tem_acesso' });
              if (String(args.p_justificativa || '').trim().length < 10) return r({ status:'invalido', campo:'justificativa' });
              if (!String(args.p_tempo || '').trim()) return r({ status:'invalido', campo:'tempo' });
              Object.assign(PED, { etapa:'rascunho', versao:1, justificativa:args.p_justificativa, tempo:args.p_tempo, encaminhado_em:null, eventos:[] });
              BI.etapa = 'rascunho';
              return r({ status:'ok', pedido: structuredClone(PED) });
            }
            if (nome === 'labbio_pedido_enviar'){
              if (args.p_versao !== PED.versao) return r({ status:'conflito' });
              if (BI.semDados) return r({ status:'dados_pendentes' });
              if (!args.p_foto_path || !(window.__uploads || []).some(u => u.bucket === 'biometria' && u.caminho === args.p_foto_path)) return r({ status:'foto_pendente' });
              const para = PED.etapa === 'devolvido' && PED.devolvido_por === 'labbio' ? 'labbio' : 'pessoal';
              evento(PED.etapa, para, 'membro'); PED.etapa = para; BI.etapa = para;
              PED.enviada = { ...PED.enviada, versao:PED.versao, foto_path:args.p_foto_path, enviada_em:new Date().toISOString() };
              return r({ status:'ok', pedido: structuredClone(PED) });
            }
            if (nome === 'labbio_pedido_cancelar'){ evento(PED.etapa, 'cancelado', 'membro'); PED.etapa = 'cancelado'; BI.etapa = 'cancelado'; return r({ status:'ok' }); }
            if (nome === 'labbio_pedido_pessoal'){
              if (!['admin','pessoal'].includes(DADOS.perfis[0].papel)) return r({ status:'sem_permissao' });
              if (args.p_acao !== 'encaminhar' && !String(args.p_motivo || '').trim()) return r({ status:'motivo_obrigatorio' });
              const para = { encaminhar:'labbio', negar:'negado_pessoal', devolver:'devolvido' }[args.p_acao];
              evento('pessoal', para, 'pessoal', args.p_motivo); PED.etapa = para;
              if (para === 'devolvido'){ PED.devolvido_por = 'pessoal'; PED.versao++; }
              return r({ status:'ok', pedido: structuredClone(PED) });
            }
            if (nome === 'labbio_pedido_ler' && !gestor && ['admin','pessoal'].includes(DADOS.perfis[0].papel)) return r({ status:'ok', pedido: structuredClone(PED) });
            // o lado do LABBIO
            if (!gestor) return r({ status:'sem_permissao' });
            if (nome === 'labbio_inicio'){
              const dia = n => { const x = new Date(); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
              const agora = n => new Date(Date.now() - n * 60000).toISOString();
              return r({ status:'ok', hoje_data: dia(0), membros:12, com_acesso:7, pedidos_abertos: PED.etapa === 'labbio' ? 1 : 0,
                revogacoes: REV.filter(x => !x.confirmada_em).map(({ id, registro, nome, status_para, criada_em }) => ({ id, registro, nome, status_para, criada_em })),
                pedidos: PED.etapa === 'labbio' ? [{ id: PED.id, registro: 11, nome:'Bruno Tavares', encaminhado_em: new Date(Date.now() - 3 * 864e5).toISOString() }] : [],
                consultas_pendentes: 2, consultas: [{ id:'cq1', missao_id:'ev1', titulo:'Banca de TCC', data: dia(1), hora_inicio:'14:00', hora_fim:'16:00', espaco:'Auditório' },
                                                    { id:'cq2', missao_id:'ev2', titulo:'Reunião com parceiros', data: dia(3), hora_inicio:'10:00', hora_fim:'11:00', espaco:'Sala de Reuniões' }],
                hoje: { presentes: 3, ultimos: [{ registro: 4, nome:'Ana Figueiredo', registrado_em: agora(15) }, { registro: 17, nome:'Carla Mendonça', registrado_em: agora(70) },
                                                { registro: 11, nome:'Bruno Tavares', registrado_em: agora(130) }],
                        eventos: [{ id:'ev0', titulo:'Seminário interno', hora_inicio:'09:00', hora_fim:'10:30', espaco:'Auditório', consulta:'disponivel' }] },
                serie: Array.from({ length:14 }, (_, i) => ({ dia: dia(i - 13), pessoas: [0, 6].includes(new Date(dia(i - 13) + 'T12:00:00').getDay()) ? i % 3 : [4, 6, 5, 7, 6, 8, 5, 7, 6, 9, 3, 5, 8, 3][i] })),
                acesso: { possui:7, solicitado: PED.etapa === 'labbio' ? 1 : 0, nao_possui: PED.etapa === 'labbio' ? 4 : 5 },
                termo: { pendente:3, enviado:2, conferido:6, devolvido:1 }, treinamentos_pendentes: 2 });
            }
            const listaMembros = () => [pessoa(4, 'Ana Figueiredo', { acesso:{ estado:'possui', sub:null, desde:'2026-03-01' },
                               termo:{ situacao:'conferido', enviado_em:'2026-10-05T12:00:00Z', conferido_em:'2026-10-06T12:00:00Z', arquivo:'labbio-2026/4/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.pdf' } }),
                             pessoa(11, 'Bruno Tavares', { acesso:{ estado:'solicitado', sub: PED.etapa } }),
                             pessoa(17, 'Carla Mendonça', { trainee:true, cargo:'Trainee' }),
                             pessoa(46, 'Lia Moura', { status:'Desligado', acesso:{ estado:'possui', sub:'revogacao_pendente' } })]
                .filter(x => x.registro !== 46 || REV.some(v => v.registro === 46 && !v.confirmada_em));
            if (nome === 'labbio_membros'){
              const q = String(args.p_busca || '').trim().toLowerCase();
              return r({ status:'ok', membros: listaMembros().filter(x => !q || x.nome.toLowerCase().includes(q) || String(x.registro) === q) });
            }
            if (nome === 'labbio_membro'){
              const m = listaMembros().find(x => x.registro === args.p_registro);
              if (!m) return r({ status:'nao_encontrado' });
              return r({ status:'ok', membro:m, liderados: args.p_registro === 4 ? [{ registro:11, nome:'Bruno Tavares' }, { registro:17, nome:'Carla Mendonça' }] : [],
                pedidos: args.p_registro === 11 ? [structuredClone(PED)] : [], revogacoes: REV.filter(x => x.registro === args.p_registro) });
            }
            if (nome === 'labbio_checkins'){
              if (!args.p_de || !args.p_ate || args.p_ate < args.p_de) return r({ status:'invalido' });
              let itens = Array.from({ length:73 }, (_, i) => ({ registro: [4, 11, 17][i % 3], nome: ['Ana Figueiredo','Bruno Tavares','Carla Mendonça'][i % 3],
                registrado_em: new Date(Date.parse('2026-10-10T12:00:00Z') - i * 36e5).toISOString(), origem: i % 5 === 0 ? 'folha' : 'quiosque' }));
              if (args.p_registro) itens = itens.filter(x => x.registro === args.p_registro);
              if (args.p_origem) itens = itens.filter(x => x.origem === args.p_origem);
              const pag = args.p_pagina || 1;
              return r({ status:'ok', pagina:pag, por_pagina:50, total:itens.length, itens: itens.slice((pag - 1) * 50, pag * 50) });
            }
            if (nome === 'labbio_treinamentos') return r({ status:'ok',
              treinamentos:[{ id:'t1', codigo:'NRO-TRE-001', titulo:'Segurança na bancada', categoria:'Segurança', revisao:'B', validade_meses:12 },
                            { id:'t2', codigo:'NRO-TRE-002', titulo:'Impressora 3D', categoria:'Máquinas', revisao:'A', validade_meses:null }],
              pessoas:[{ registro:4, nome:'Ana Figueiredo', area:'Órtese', celulas:{ t1:{ situacao:'concluido', obrigatorio:true, concluido_em:'2026-03-01T12:00:00Z', revisao:'B', vence_em:'2027-03-01T12:00:00Z' },
                                                                                    t2:{ situacao:'andamento', obrigatorio:false, concluido_em:null, revisao:null, vence_em:null } } },
                       { registro:11, nome:'Bruno Tavares', area:'Sinais', celulas:{ t1:{ situacao:'vencido', obrigatorio:true, concluido_em:null, revisao:null, vence_em:null },
                                                                                    t2:{ situacao:'pendente', obrigatorio:null, concluido_em:null, revisao:null, vence_em:null } } }] });
            if (nome === 'labbio_revogacoes') return r({ status:'ok', revogacoes: REV.filter(x => args.p_abertas === false || !x.confirmada_em) });
            if (nome === 'labbio_revogacao_confirmar'){ const v = REV.find(x => x.id === args.p_id); if (!v) return r({ status:'nao_encontrado' });
              Object.assign(v, { confirmada_em:new Date().toISOString(), observacao:args.p_observacao || null, confirmada_por:'Gestora Um' }); return r({ status:'ok' }); }
            if (nome === 'labbio_solicitacoes'){
              const sit = args.p_situacao || 'abertos', aberto = PED.etapa === 'labbio', visto = !!PED.encaminhado_em;
              return r({ status:'ok', pedidos: visto && (sit === 'todos' || (sit === 'abertos') === aberto) ? [structuredClone(PED)] : [] });
            }
            if (nome === 'labbio_pedido_ler') return r(PED.encaminhado_em ? { status:'ok', pedido: structuredClone(PED) } : { status:'sem_permissao' });
            if (nome === 'labbio_pedido_decidir'){
              if (PED.etapa !== 'labbio') return r({ status:'encerrado' });
              if (args.p_versao !== PED.versao) return r({ status:'conflito' });
              if (args.p_acao !== 'implantado' && !String(args.p_motivo || '').trim()) return r({ status:'motivo_obrigatorio' });
              const para = { implantado:'concedido', negar:'negado_labbio', devolver:'devolvido' }[args.p_acao];
              evento('labbio', para, 'labbio', args.p_motivo); PED.etapa = para;
              if (para === 'devolvido'){ PED.devolvido_por = 'labbio'; PED.versao++; }
              return r({ status:'ok', pedido: structuredClone(PED) });
            }
          }
          /* ---- 2.19.1: agenda das salas (L7), tablets (L9), trainees (T1) e
             onboarding (T3). Agenda e tablets do painel pedem
             window.__teste.labbio.conta === 'ativo'; sala_* é do tablet (sem
             conta): window.__teste.sala = { token, estado:'livre'|'evento'|'ocupada' }.
             Trainees e onboarding usam o papel do perfil do stub. ---- */
          if (/^(labbio_(agenda|consulta_decidir|consulta_do_evento|dispositivo_criar|dispositivos|dispositivo_revogar)|sala_(estado|ocupar|liberar|painel|ocupar_membro|liberar_membro)|ps_trainees_pendentes|ps_admitir_trainees|trainees_quadro|trainee_efetivar|trainee_dispensar|onboarding_(meu|marcar|painel))$/.test(nome)){
            (window.__rpcs ||= []).push({ nome, p:args });
            const LB = (window.__teste || {}).labbio,
                  gestor = (LB && LB.conta === 'ativo') || (!(LB && LB.conta && LB.conta !== 'nao_gestor') && DADOS.perfis[0].papel === 'admin');
            const papel = DADOS.perfis[0].papel, gestao = ['admin','pessoal','selecao'].includes(papel);
            const r = d => ({ data:d, error:null });
            const hoje = new Date().toISOString().slice(0, 10);
            const EV = window.__lbEv ||= [
              { id:'ev1', titulo:'Reunião de projeto', data:hoje, hora_inicio:'10:00', hora_fim:'11:00', espaco_id:1, espaco:'Sala de reuniões', status:null,
                organizador:'Ana Figueiredo', convidados:['Bruno Tavares','Carla Mendonça'], consulta:{ id:'c1', situacao:'pendente', motivo:null, decidido_em:null },
                sobreposicoes:[{ id:'ev2', titulo:'Banca', hora_inicio:'10:30', hora_fim:'11:30' }] },
              { id:'ev2', titulo:'Banca', data:hoje, hora_inicio:'10:30', hora_fim:'11:30', espaco_id:1, espaco:'Sala de reuniões', status:null,
                organizador:'Diego Prado', convidados:[], consulta:{ id:'c2', situacao:'disponivel', motivo:null, decidido_em:hoje + 'T09:00:00Z' },
                sobreposicoes:[{ id:'ev1', titulo:'Reunião de projeto', hora_inicio:'10:00', hora_fim:'11:00' }] },
              { id:'ev3', titulo:'Seminário', data:hoje, hora_inicio:'14:00', hora_fim:'15:00', espaco_id:2, espaco:'Auditório', status:null,
                organizador:'Ana Figueiredo', convidados:[], consulta:{ id:'c3', situacao:'pendente', motivo:null, decidido_em:null }, sobreposicoes:[] }];
            if (nome === 'labbio_consulta_do_evento'){
              const e = EV.find(x => x.id === args.p_evento);
              return r({ status:'ok', consulta: e?.consulta ? { situacao:e.consulta.situacao, motivo:e.consulta.motivo, decidido_em:e.consulta.decidido_em, criada_em:hoje } : null,
                sobreposicoes: (e?.sobreposicoes || []).map(({ hora_inicio, hora_fim }) => ({ hora_inicio, hora_fim })) });
            }
            // a sala no celular (membro logado): window.__salaM guarda a ocupação
            if (/^sala_(painel|ocupar_membro|liberar_membro)$/.test(nome)){
              const M = window.__salaM ||= { estado: ((window.__teste || {}).salaM || {}).estado || 'livre', ate:null, por:null };
              if (![1, 2, 3].includes(Number(args.p_espaco))) return r({ status:'nao_encontrado' });
              const fimDia = new Date(); fimDia.setHours(24, 0, 0, 0);
              const prox = { id:'ev3', origem:'soma', titulo:'Seminário', organizador:'Ana Figueiredo', data:hoje, hora_inicio:'14:00', hora_fim:'15:00', inicio:hoje + 'T17:00:00Z', fim:hoje + 'T18:00:00Z' };
              const lab = { id:'rl1', origem:'labbio', titulo:'Aula de bioengenharia', organizador:'Prof. Helena', data:hoje, hora_inicio:'16:00', hora_fim:'17:30', inicio:hoje + 'T19:00:00Z', fim:hoje + 'T20:30:00Z' };
              const atual = { id:'ev9', origem:'soma', titulo:'Defesa de TCC', organizador:'Bruno Tavares', data:hoje, hora_inicio:'09:00', hora_fim:'12:00', inicio:hoje + 'T12:00:00Z', fim:hoje + 'T15:00:00Z' };
              const sit = () => ({ espaco_id:2, estado:M.estado, evento: M.estado === 'evento' ? atual : null, proximo:prox,
                ocupada_ate: M.estado === 'ocupada' ? M.ate : null, ocupada_por: M.estado === 'ocupada' ? M.por : null,
                hoje: [...(M.estado === 'evento' ? [atual] : []), prox, lab] });
              if (nome === 'sala_ocupar_membro'){
                if (M.estado === 'evento') return r({ status:'em_evento', ...sit() });
                if (!(args.p_minutos >= 5 && args.p_minutos <= 1440)) return r({ status:'invalido', ...sit() });
                Object.assign(M, { estado:'ocupada', por:'Ana Figueiredo', ate:new Date(Math.min(Date.now() + args.p_minutos * 6e4, fimDia.getTime(), Date.parse(prox.inicio))).toISOString() });
                return r({ status:'ok', ...sit() });
              }
              if (nome === 'sala_liberar_membro'){ Object.assign(M, { estado:'livre', ate:null, por:null }); return r({ status:'ok', ...sit() }); }
              return r({ status:'ok', sala:{ id:2, nome:'Auditório', ...sit() },
                outras:[{ id:1, nome:'Sala de reuniões', espaco_id:1, estado:'evento', evento:{ ...lab, titulo:'Banca', organizador:'Diego Prado', fim:hoje + 'T16:00:00Z' }, proximo:null, hoje:[] },
                        { id:3, nome:'Bancada 2', espaco_id:3, estado:'livre', evento:null, proximo:null, hoje:[] }] });
            }
            // o tablet
            if (/^sala_/.test(nome)){
              const S = (window.__teste || {}).sala;
              if (!S || args.p_token !== S.token) return r({ status:'dispositivo_invalido' });
              const prox = S.semProximo ? null : { id:'ev3', origem:'soma', titulo:'Seminário', organizador:'Ana Figueiredo', data:hoje, hora_inicio:'14:00', hora_fim:'15:00', inicio:hoje + 'T17:00:00Z', fim:hoje + 'T18:00:00Z' };
              const atual = { id:'ev9', origem:'soma', titulo:'Defesa de TCC', organizador:'Bruno Tavares', data:hoje, hora_inicio:'09:00', hora_fim:'12:00', inicio:hoje + 'T12:00:00Z', fim:hoje + 'T15:00:00Z' };
              const lab = { id:'rl1', origem:'labbio', titulo:'Aula de bioengenharia', organizador:'Prof. Helena', data:hoje, hora_inicio:'16:00', hora_fim:'17:30', inicio:hoje + 'T19:00:00Z', fim:hoje + 'T20:30:00Z' };
              const est = () => ({ status:'ok', sala:'Auditório', rotulo:'Porta do auditório', espaco_id:2, estado:S.estado, agora:new Date().toISOString(),
                evento: S.estado === 'evento' ? atual : null,
                proximo: prox, ocupada_ate: S.estado === 'ocupada' ? S.ate : null, ocupada_por: S.estado === 'ocupada' ? (S.por || null) : null,
                hoje: [...(S.estado === 'evento' ? [atual] : []), ...(prox ? [prox, lab] : [])] });
              if (nome === 'sala_ocupar'){
                if (S.estado === 'evento') return r({ ...est(), status:'em_evento' });
                if (!(args.p_minutos >= 5 && args.p_minutos <= 1440)) return r({ ...est(), status:'invalido' });
                const fimDia = new Date(); fimDia.setHours(24, 0, 0, 0);
                S.estado = 'ocupada'; S.por = null; S.ate = new Date(Math.min(Date.now() + args.p_minutos * 6e4, fimDia.getTime(), prox ? Date.parse(prox.inicio) : Infinity)).toISOString();
              }
              if (nome === 'sala_liberar' && S.estado === 'ocupada'){ S.estado = 'livre'; S.ate = null; }
              return r(est());
            }
            if (/^labbio_/.test(nome)){
              if (!gestor && !(papel === 'admin' && /dispositiv/.test(nome))) return r({ status:'sem_permissao' });
              if (nome === 'labbio_agenda') return r({ status:'ok', espacos:[{ id:1, nome:'Sala de reuniões', consulta:true }, { id:2, nome:'Auditório', consulta:true }],
                eventos: structuredClone(EV) });
              if (nome === 'labbio_consulta_decidir'){
                const e = EV.find(x => x.consulta?.id === args.p_id); if (!e) return r({ status:'nao_encontrado' });
                if (!args.p_disponivel && !String(args.p_motivo || '').trim()) return r({ status:'motivo_obrigatorio' });
                Object.assign(e.consulta, { situacao: args.p_disponivel ? 'disponivel' : 'conflito', motivo: args.p_motivo || null, decidido_em:new Date().toISOString() });
                return r({ status:'ok' });
              }
              const DV = window.__lbDv ||= [{ id:'d1', rotulo:'Porta do auditório', espaco_id:2, espaco:'Auditório', ativo:true, criado_em:'2026-10-01T12:00:00Z', revogado_em:null, ultimo_contato:new Date().toISOString() }];
              if (nome === 'labbio_dispositivos') return r({ status:'ok', dispositivos: structuredClone(DV) });
              if (nome === 'labbio_dispositivo_criar'){
                if (![1, 2].includes(args.p_espaco)) return r({ status:'espaco_invalido' });
                if (!String(args.p_rotulo || '').trim()) return r({ status:'rotulo_obrigatorio' });
                DV.push({ id:'d' + (DV.length + 1), rotulo:args.p_rotulo.trim(), espaco_id:args.p_espaco, espaco: args.p_espaco === 1 ? 'Sala de reuniões' : 'Auditório',
                  ativo:true, criado_em:new Date().toISOString(), revogado_em:null, ultimo_contato:null });
                return r({ status:'ok', id:'d' + DV.length, endereco:'sala.html?d=' + 'ab'.repeat(24) });
              }
              if (nome === 'labbio_dispositivo_revogar'){ const d = DV.find(x => x.id === args.p_id && x.ativo); if (!d) return r({ status:'nao_encontrado' });
                Object.assign(d, { ativo:false, revogado_em:new Date().toISOString() }); return r({ status:'ok' }); }
            }
            // trainees
            const TR = window.__trn ||= { pendentes:[
                { id:'c1', nome:'Paula Nunes', email:'paula@exemplo.test', protocolo:'PS26-101', edicao:'Processo Seletivo 2026', areas_interesse:['Mecânica','Simulação'], curso:'Engenharia Mecânica', instituicao:'UFMG', membro_mesmo_email:null },
                { id:'c2', nome:'Rafael Dias', email:'rafael@exemplo.test', protocolo:'PS26-102', edicao:'Processo Seletivo 2026', areas_interesse:['Software'], curso:'Ciência da Computação', instituicao:'UFMG', membro_mesmo_email:null },
                { id:'c3', nome:'Bruno de novo', email:'bruno@neurodynamics.dev', protocolo:'PS26-103', edicao:'Processo Seletivo 2026', areas_interesse:['Software'], curso:'Engenharia Elétrica', instituicao:'UFMG', membro_mesmo_email:11 }],
              quadro:[{ registro:301, nome:'Sara Lopes', alocacao:'Eletrônica', status:'Ativo', areas_interesse:['Eletrônica','Software'], gestor:4, gestor_nome:'Ana Figueiredo',
                        grupos:['NRO_TRAINEE','Sinais'], data_ingresso:'2026-09-15', edicao:'Processo Seletivo 2026' }] };
            if (nome === 'ps_trainees_pendentes') return r(gestao ? { status:'ok', grupo_trainee:'NRO_TRAINEE', candidatos: structuredClone(TR.pendentes) } : { status:'sem_permissao' });
            if (nome === 'ps_admitir_trainees'){
              if (!gestao) return r({ status:'sem_permissao' });
              const erros = [];
              for (const x of args.p_itens || []){
                const c = TR.pendentes.find(p => p.id === x.candidato);
                if (!c) erros.push({ candidato:x.candidato, erro:'nao_encontrado' });
                else if (c.membro_mesmo_email) erros.push({ candidato:c.id, erro:'email_de_membro' });
                else if (!String(x.area || '').trim()) erros.push({ candidato:c.id, erro:'area_obrigatoria' });
                else if (!x.gestor) erros.push({ candidato:c.id, erro:'gestor_invalido' });
              }
              if (erros.length) return r({ status:'invalido', erros });
              const admitidos = (args.p_itens || []).map((x, i) => { const c = TR.pendentes.find(p => p.id === x.candidato);
                const reg = x.registro || 302 + i;
                TR.quadro.push({ registro:reg, nome:c.nome, alocacao:x.area, status:'Ativo', areas_interesse:c.areas_interesse, gestor:x.gestor, gestor_nome:'Ana Figueiredo',
                  grupos:['NRO_TRAINEE', ...(x.grupos || [])], data_ingresso:hoje, edicao:c.edicao });
                return { candidato:c.id, registro:reg }; });
              TR.pendentes = TR.pendentes.filter(p => !admitidos.some(a => a.candidato === p.id));
              return r({ status:'ok', admitidos });
            }
            if (nome === 'trainees_quadro') return r(gestao || papel === 'lideranca' || papel === 'admin' ? { status:'ok',
              trainees: TR.quadro.filter(t => t.status === 'Ativo' && (!args.p_area_interesse || t.areas_interesse.includes(args.p_area_interesse))) } : { status:'sem_permissao' });
            if (nome === 'trainee_efetivar'){
              if (!['admin','pessoal'].includes(papel)) return r({ status:'sem_permissao' });
              if (!String(args.p_cargo || '').trim() || /^trainee$/i.test(args.p_cargo.trim())) return r({ status:'invalido', campo:'cargo' });
              const t = TR.quadro.find(x => x.registro === args.p_reg); if (!t) return r({ status:'nao_trainee' });
              TR.quadro = TR.quadro.filter(x => x !== t); return r({ status:'ok' });
            }
            if (nome === 'trainee_dispensar'){
              if (!['admin','pessoal'].includes(papel)) return r({ status:'sem_permissao' });
              if (!String(args.p_motivo || '').trim()) return r({ status:'motivo_obrigatorio' });
              const t = TR.quadro.find(x => x.registro === args.p_reg); if (!t) return r({ status:'nao_trainee' });
              t.status = 'Desligado'; return r({ status:'ok', atividades_abertas:2, acessos:'Google Workspace', card:'PES-31' });
            }
            // onboarding
            const ON = window.__onb ||= { lidas:['contexto'] };
            const etapas = () => [
              ['contexto','A NeuroDynamics, o LABBIO e os objetivos da equipe','leitura',null,'bem-vindo'],
              ['organizacao','Áreas, grupos, liderança e a cadeia de reporte','leitura',null,'equipe'],
              ['dados','Conferir os seus dados','fato','dados','conta'],
              ['termo','Assinar o termo de sigilo do LABBIO','fato','termo','servicos'],
              ['soma','Usar o SOMA: tarefas, agenda, presença e Serviços','leitura',null,'inicio'],
              ['treinamentos','Treinamentos obrigatórios e segurança no laboratório','fato','treinamentos','treinamentos'],
              ['proximos','Próximos passos com a sua liderança','leitura',null,'ajuda']]
              .map(([id, titulo, tipo, fato, ancora]) => ({ id, titulo, tipo, ...(fato ? { fato } : {}), ancora,
                feita: tipo === 'leitura' ? ON.lidas.includes(id) : fato === 'dados', feita_em: ON.lidas.includes(id) ? '2026-10-01T12:00:00Z' : null }));
            const meu = () => { const e = etapas(); return { status:'ok', versao:1, etapas:e, feitas:e.filter(x => x.feita).length, total:e.length }; };
            if (nome === 'onboarding_meu') return r(meu());
            if (nome === 'onboarding_marcar'){
              const e = etapas().find(x => x.id === args.p_etapa); if (!e || e.tipo !== 'leitura') return r({ status:'invalido' });
              ON.lidas = ON.lidas.filter(x => x !== args.p_etapa); if (args.p_feita !== false) ON.lidas.push(args.p_etapa);
              return r(meu());
            }
            if (nome === 'onboarding_painel') return r(['admin','pessoal','lideranca'].includes(papel) ? { status:'ok', versao:1, pessoas:[
              { registro:301, nome:'Sara Lopes', trainee:true, gestor_nome:'Ana Figueiredo', feitas:3, total:7, pendentes:['Assinar o termo de sigilo do LABBIO','Usar o SOMA: tarefas, agenda, presença e Serviços','Treinamentos obrigatórios e segurança no laboratório','Próximos passos com a sua liderança'] },
              { registro:11, nome:'Bruno Tavares', trainee:false, gestor_nome:'Ana Figueiredo', feitas:7, total:7, pendentes:[] }] } : { status:'sem_permissao' });
          }
          /* ---- 2.19.1: feed editorial, site, reações e newsletter (db/2.19.1_feed.sql).
             window.__teste.feed = { editor:true|false, semPermissao:true }
             (sem ele: editor = admin; semPermissao: feed_reagir nega, como para
             conta sem registro ou do LABBIO). Sem sessão: troque getSession e
             signInWithPassword no texto do stub, como testes/tour.mjs faz.
             Para o site e a página de reação: noticias_publicas, noticia_publica,
             feed_reagir, comunidade_*. Estado em window.__fd. ---- */
          if (/^(feed_(lista|editor|editorial|item_salvar|publicar|publicar_confirmar|retirar|reagir)|newsletter_(lista|pendentes|enviar_agora)|noticias_publicas|noticia_publica|comunidade_(inscrever|confirmar))$/.test(nome)){
            (window.__rpcs ||= []).push({ nome, p:args });
            const FT = (window.__teste || {}).feed || {};
            const editor = FT.editor ?? (DADOS.perfis[0].papel === 'admin');
            const r = d => ({ data:d, error:null });
            const longo = 'O protótipo da órtese passou por dez mil ciclos na bancada do LABBIO sem folga nas articulações. '.repeat(5);
            const FD = window.__fd ||= { itens:[
              { id:'f1', tipo:'noticia', slug:'ortese-passa-no-teste', titulo:'Órtese passa no teste de bancada', subtitulo:'Dez mil ciclos sem folga',
                texto:longo, autor:'Equipe de Comunicação', publicado_em:'2026-10-09T15:00:00Z', publico:true, estado:'publicado',
                imagens:[{ path:'f1/bancada.jpg', legenda:'O protótipo na bancada', publico_path:'f1/1.jpg' }], reacoes:{ '👏':3, '❤️':1 }, minha_reacao:null },
              { id:'f2', tipo:'topico', slug:null, titulo:'Seminário na sexta', subtitulo:'Às 14h no auditório', texto:'Aberto a todos.', autor:'Ana Figueiredo',
                publicado_em:'2026-10-08T12:00:00Z', publico:false, estado:'publicado', imagens:[], reacoes:{}, minha_reacao:null },
              { id:'f3', tipo:'topico', slug:null, titulo:'Prêmio no congresso', subtitulo:'A equipe foi premiada', texto:'Curto.', autor:'Iara Melo',
                publicado_em:null, publico:false, estado:'pronto', reporte_id:'r9', imagens:[], reacoes:{}, minha_reacao:null },
              ...((window.__teste || {}).feedVia ? [{ id:'f4', tipo:'topico', slug:null, titulo:'Bancada nova', subtitulo:'Chegou o banco de ensaio', texto:'Curto.', autor:'Ana Figueiredo', fontes:'ORT-14\n<b>Reunião</b> de 10/12', via_conector:'Claude',
                publicado_em:null, publico:false, estado:'pronto', imagens:[], reacoes:{}, minha_reacao:null }] : [])],
              inscritos:[], envios:[] };
            const pub = f => ({ id:f.id, tipo:f.tipo, slug:f.slug, titulo:f.titulo, subtitulo:f.subtitulo, texto:f.texto, autor:f.autor,
              publicado_em:f.publicado_em, publico:f.publico, imagens:f.imagens, reacoes:f.reacoes, minha_reacao:f.minha_reacao });
            const publicados = () => FD.itens.filter(f => f.estado === 'publicado').sort((a, b) => b.publicado_em.localeCompare(a.publicado_em));
            if (nome === 'feed_lista') return r(publicados().filter(f => (!args.p_tipo || f.tipo === args.p_tipo)
              && (f.publico || !(window.__teste || {}).restrita)).map(pub));
            if (nome === 'feed_editor') return r(editor);
            if (nome === 'noticias_publicas') return r(publicados().filter(f => f.publico).map(f => ({ tipo:f.tipo, slug:f.slug, titulo:f.titulo,
              resumo:f.subtitulo, texto: f.tipo === 'topico' ? f.texto : null, autor:f.autor, publicado_em:f.publicado_em,
              imagem: f.imagens.find(i => i.publico_path) ? 'noticias/' + f.imagens.find(i => i.publico_path).publico_path : null,
              reacoes: f.tipo === 'noticia' ? f.reacoes : null, ref:f.id })));
            if (nome === 'noticia_publica'){
              const f = publicados().find(x => x.publico && x.tipo === 'noticia' && (x.slug === args.p_slug || (args.p_slug === 'nome-antigo' && x.id === 'f1')));
              if (!f) return r({ status:'nao_encontrada' });
              const { id, ...resto } = pub(f);
              return r({ status:'ok', ...resto, ref:id, redirecionar: f.slug !== args.p_slug,
                imagens: f.imagens.filter(i => i.publico_path).map(i => ({ url:'noticias/' + i.publico_path, legenda:i.legenda })) });
            }
            if (nome === 'feed_reagir'){
              const f = FD.itens.find(x => x.id === args.p_ref);
              if (!f || f.estado !== 'publicado' || f.tipo !== 'noticia' || FT.semPermissao) return r({ status:'sem_permissao' });
              if (args.p_emoji && !['👏','❤️','🎉','💡','🚀','😮'].includes(args.p_emoji)) return r({ status:'invalido' });
              if (f.minha_reacao) f.reacoes[f.minha_reacao] = Math.max(0, (f.reacoes[f.minha_reacao] || 1) - 1);
              if (f.minha_reacao && !f.reacoes[f.minha_reacao]) delete f.reacoes[f.minha_reacao];
              f.minha_reacao = args.p_emoji || null;
              if (f.minha_reacao) f.reacoes[f.minha_reacao] = (f.reacoes[f.minha_reacao] || 0) + 1;
              return r({ status:'ok', reacoes: { ...f.reacoes }, minha_reacao: f.minha_reacao });
            }
            if (nome === 'comunidade_inscrever'){
              const e = String(args.p_email || '').trim().toLowerCase();
              if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return r({ status:'email_invalido' });
              if (!String(args.p_nome || '').trim()) return r({ status:'nome_invalido' });
              if (args.p_consentimento !== true) return r({ status:'consentimento' });
              FD.inscritos.push(e); return r({ status:'ok' });
            }
            if (nome === 'comunidade_confirmar') return r({ status: args.p_token === '11111111-1111-1111-1111-111111111111' ? 'ok' : 'invalido' });
            if (!editor) return r(nome === 'newsletter_lista' ? [] : { status:'sem_permissao' });
            if (nome === 'feed_editorial') return r({ status:'ok', itens: FD.itens.filter(f => !args.p_estado || f.estado === args.p_estado)
              .map(f => ({ ...pub(f), estado:f.estado, reporte_id:f.reporte_id || null, criado_em:'2026-10-07T12:00:00Z', atualizado_em:'2026-10-09T12:00:00Z',
                publicado_por: f.estado === 'publicado' ? 'Iara Melo' : null, retirado_em:null, fontes:f.fontes || null, via_conector:f.via_conector || null })) });
            if (nome === 'feed_item_salvar'){
              const p = args.p || {}, tipo = p.tipo || 'topico';
              if (!String(p.titulo || '').trim()) return r({ status:'invalido', campo:'titulo' });
              if (!String(p.subtitulo || '').trim()) return r({ status:'invalido', campo:'subtitulo' });
              if (tipo === 'topico' && String(p.texto || '').length > 1200) return r({ status:'invalido', campo:'texto' });
              const slug = tipo === 'noticia' ? String(p.slug || p.titulo).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) : null;
              let f = p.id && FD.itens.find(x => x.id === p.id);
              if (p.id && !f) return r({ status:'nao_encontrado' });
              if (!f){ if ((p.imagens || []).length) return r({ status:'invalido', campo:'imagens' });
                f = { id:'f' + (FD.itens.length + 1), estado:'pronto', publico:false, publicado_em:null, reacoes:{}, minha_reacao:null, imagens:[] }; FD.itens.push(f); }
              if ((p.imagens || []).some(i => !String(i.path || '').startsWith(f.id + '/'))) return r({ status:'invalido', campo:'imagens' });
              Object.assign(f, { tipo, titulo:p.titulo.trim(), subtitulo:p.subtitulo.trim(), texto:p.texto || '', slug, autor:p.autor_texto || 'Ana Figueiredo',
                imagens:(p.imagens || []).map(i => ({ path:i.path, legenda:i.legenda || null, ...(f.imagens.find(o => o.path === i.path && o.publico_path) ? { publico_path:f.imagens.find(o => o.path === i.path).publico_path } : {}) })) });
              return r({ status:'ok', id:f.id, slug });
            }
            if (nome === 'feed_publicar'){
              const f = FD.itens.find(x => x.id === args.p_id); if (!f) return r({ status:'nao_encontrado' });
              if (f.tipo === 'noticia' && (f.texto.length < 300 || !f.slug)) return r({ status:'noticia_incompleta' });
              if (!args.p_publico){ Object.assign(f, { estado:'publicado', publico:false, publicado_em: f.publicado_em || new Date().toISOString() }); return r({ status:'ok', estado:'publicado', copiar:[] }); }
              f.imagens.forEach((i, n) => { i.publico_path = f.id + '/' + (n + 1) + '.' + (i.path.split('.').pop() || 'jpg'); });
              f.publico = true;
              if (!f.imagens.length){ Object.assign(f, { estado:'publicado', publicado_em: f.publicado_em || new Date().toISOString() }); return r({ status:'ok', estado:'publicado', slug:f.slug }); }
              f.estado = 'publicando';
              return r({ status:'ok', estado:'publicando', copiar: f.imagens.map(i => ({ de:i.path, para:i.publico_path })) });
            }
            if (nome === 'feed_publicar_confirmar'){
              const f = FD.itens.find(x => x.id === args.p_id); if (!f || f.estado !== 'publicando') return r({ status:'invalido' });
              const falta = f.imagens.map(i => i.publico_path).filter(c => !(window.__uploads || []).some(u => u.bucket === 'noticias' && u.caminho === c));
              if (falta.length) return r({ status:'imagens_pendentes', faltam:falta });
              Object.assign(f, { estado:'publicado', publicado_em: f.publicado_em || new Date().toISOString() }); return r({ status:'ok', estado:'publicado', slug:f.slug });
            }
            if (nome === 'feed_retirar'){
              const f = FD.itens.find(x => x.id === args.p_id); if (!f) return r({ status:'nao_encontrado' });
              f.estado = 'retirado'; return r({ status:'ok', apagar: f.imagens.filter(i => i.publico_path).map(i => i.publico_path) });
            }
            const elegiveis = p => publicados().filter(f => (p === 'equipe' || f.publico) && !FD.envios.some(e => e.item === f.id && e.publico === p));
            if (nome === 'newsletter_pendentes') return r({ status:'ok', equipe: elegiveis('equipe').map(({ id, titulo, tipo, publicado_em }) => ({ id, titulo, tipo, publicado_em })),
              comunidade: elegiveis('comunidade').map(({ id, titulo, tipo, publicado_em }) => ({ id, titulo, tipo, publicado_em })), inscritos:42 });
            if (nome === 'newsletter_enviar_agora'){
              const p = args.p_tipo === 'semanal' ? 'equipe' : 'comunidade', itens = elegiveis(p);
              if (!itens.length) return r({ status:'vazio' });
              itens.forEach(f => FD.envios.push({ item:f.id, publico:p }));
              (FD.edicoes ||= []).unshift({ id:'n' + (FD.edicoes.length + 1), tipo:args.p_tipo, periodo_ini:'2026-10-11', periodo_fim:'2026-10-11',
                assunto:(p === 'equipe' ? 'Boletim da equipe: ' : 'NeuroDynamics: ') + '11/10/2026', itens: itens.map(pub), status:'aprovada', manual:true,
                criado_em:new Date().toISOString(), destinatarios: p === 'equipe' ? 12 : 42, enviados:0, falhas:0 });
              return r({ status:'ok', id:FD.edicoes[0].id, destinatarios:FD.edicoes[0].destinatarios, itens:itens.length });
            }
            if (nome === 'newsletter_lista') return r(structuredClone(FD.edicoes || [{ id:'n0', tipo:'semanal', periodo_ini:'2026-09-28', periodo_fim:'2026-10-04',
              assunto:'Boletim da equipe: 04/10/2026', itens:[], status:'enviada', manual:false, criado_em:'2026-10-05T11:00:00Z', destinatarios:12, enviados:12, falhas:0 }]));
          }
          /* ---- 2.19.1: reporte por liderança direta (db/2.19.1_reporte.sql).
             Sem window.__teste.reporteLider, o líder não tem reporte nem
             cobrança. As opções: { cobranca:'nenhuma'|'aviso'|'obrigatoria',
             semLiderados, mudancas, enviado, fechado, consolidado } ---- */
          if (/^reporte_(meu|cadeia_atualizar|participante|cobranca_estado|ausente|lider_painel|avaliacoes_de|consolidado_pode)$/.test(nome)
              || (/^reporte_(salvar|enviar|unificado|painel|configurar)$/.test(nome) && (window.__teste || {}).reporteLider)){
            (window.__rpcs ||= []).push({ nome, p:args });
            const L = (window.__teste || {}).reporteLider;
            const ok = d => ({ data:{ status:'ok', ...d }, error:null });
            if (!L) return { data: nome === 'reporte_cobranca_estado' ? { status:'nenhuma' } : { status:'sem_permissao' }, error:null };
            const ciclo = { id:'cl1', semana:'2026-10-05', modelo:'lider', prazo:'2026-10-09T19:00:00+00:00', reuniao_em:'2026-10-09T19:00:00+00:00',
              fecha_em:'2026-10-12T03:00:00+00:00', fechado:false };
            const pessoa = (registro, nome, origem = 'direto', justificativa = null) => ({ registro, nome, cargo:null, origem, justificativa });
            const ap = registro => ({ registro, entregas:'SUFICIENTE', assiduidade:'SUFICIENTE', sinalizacao:null });
            const R = window.__repL ||= { id:'rl1', ciclo_id:'cl1', autor:4, modelo:'lider', etapa:1, versao:1, atrasado:false,
              enviado_em: L.enviado ? '2026-10-09T18:00:00+00:00' : null,
              pessoas: L.semLiderados ? [] : [pessoa(11, 'Bruno Tavares'), pessoa(17, 'Carla Mendonça')],
              apontamentos: L.semLiderados ? [] : [ap(11), ap(17)], escalonamentos:[], feed:[] };
            const ver = v => v === R.versao;
            if (nome === 'reporte_meu'){
              if (L.fechado && !R.enviado_em) return ok({ ciclo, reporte:null, mudancas:null, feed:[] });
              const { feed, ...rep } = R;
              return ok({ ciclo, livre:!!L.livre, reporte: structuredClone(rep), feed: structuredClone(feed),
                mudancas: L.mudancas && !R.enviado_em ? { entram:[pessoa(23, 'Diego Prado')], saem:[] } : null });
            }
            if (R.enviado_em && /salvar|participante|cadeia/.test(nome)) return { data:{ status:'encerrado' }, error:null };
            if (nome === 'reporte_cadeia_atualizar'){
              if (!ver(args.p_versao)) return { data:{ status:'conflito' }, error:null };
              if (L.mudancas){ R.pessoas.push(pessoa(23, 'Diego Prado')); R.apontamentos.push(ap(23)); L.mudancas = false; }
              return ok({ versao: ++R.versao });
            }
            if (nome === 'reporte_participante'){
              if (!ver(args.p_versao)) return { data:{ status:'conflito' }, error:null };
              if (args.p_incluir){
                if (!String(args.p_justificativa || '').trim()) return { data:{ status:'justificativa_obrigatoria' }, error:null };
                if (R.pessoas.some(x => x.registro === args.p_registro)) return { data:{ status:'duplicado' }, error:null };
                const m = DADOS.membros.find(x => x.registro === args.p_registro);
                R.pessoas.push(pessoa(args.p_registro, m?.nome || 'Registro ' + args.p_registro, 'excepcional', args.p_justificativa.trim()));
                R.apontamentos.push(ap(args.p_registro));
              } else {
                R.pessoas = R.pessoas.filter(x => !(x.registro === args.p_registro && x.origem === 'excepcional'));
                R.apontamentos = R.apontamentos.filter(x => x.registro !== args.p_registro);
              }
              return ok({ versao: ++R.versao });
            }
            if (nome === 'reporte_salvar'){
              const p = args.p;
              if (!ver(p.versao)) return { data:{ status:'conflito' }, error:null };
              const invalido = !Array.isArray(p.apontamentos) || !Array.isArray(p.escalonamentos) || !Array.isArray(p.feed)
                || p.apontamentos.some(a => !R.pessoas.some(x => x.registro === a.registro)
                  || !['SUFICIENTE','INSUFICIENTE'].includes(a.entregas) || !['SUFICIENTE','INSUFICIENTE'].includes(a.assiduidade)
                  || (a.sinalizacao && (!String(a.sinalizacao.relato || '').trim() || a.sinalizacao.conversa_confirmada !== true)))
                || p.escalonamentos.some(e => !String(e.texto || '').trim());
              if (invalido) return { data:{ status:'invalido' }, error:null };
              Object.assign(R, { apontamentos: structuredClone(p.apontamentos), escalonamentos: structuredClone(p.escalonamentos),
                feed: structuredClone(p.feed), etapa: p.etapa });
              window.__repSalvo = structuredClone(p);
              return ok({ versao: ++R.versao });
            }
            if (nome === 'reporte_enviar'){
              if (R.enviado_em) return ok({});
              if (!ver(args.p_versao)) return { data:{ status:'conflito' }, error:null };
              if (R.etapa !== 3 || R.pessoas.some(x => !R.apontamentos.some(a => a.registro === x.registro))) return { data:{ status:'incompleto' }, error:null };
              R.enviado_em = new Date().toISOString(); R.atrasado = L.cobranca === 'obrigatoria'; R.versao++;
              L.cobranca = 'nenhuma';
              return ok({ atrasado: R.atrasado });
            }
            if (nome === 'reporte_cobranca_estado'){
              const st = R.enviado_em || L.ausente ? 'nenhuma' : (L.cobranca || 'nenhuma');
              return { data:{ status: st, ciclo_id:'cl1', prazo: ciclo.prazo, fecha_em: ciclo.fecha_em, agora: new Date().toISOString() }, error:null };
            }
            if (nome === 'reporte_consolidado_pode') return { data: !!L.consolidado, error:null };
            if (nome === 'reporte_ausente'){ L.ausente = true; return ok({}); }
            if (nome === 'reporte_painel') return ok({ ciclo, frentes:[],
              config:{ dia_prazo:4, hora_prazo:'16:00:00', dia_reuniao:4, hora_reuniao:'16:00:00', modelo_lider_desde:'2026-10-05', suspenso_desde:null, suspenso_ate:null } });
            if (nome === 'reporte_configurar') return ok({});
            if (nome === 'reporte_lider_painel'){
              if (!L.consolidado) return { data:{ status:'sem_permissao' }, error:null };
              return ok({ ciclo, livre:!!L.livre, config:{ dia_prazo:4, hora_prazo:'16:00:00', dia_reuniao:4, hora_reuniao:'16:00:00', modelo_lider_desde:'2026-10-05' },
                lideres:[{ registro:4, nome:'Ana Figueiredo', reporte_id:'rl1', enviado_em:R.enviado_em, atrasado:R.atrasado, situacao: R.enviado_em ? 'enviado' : 'pendente' },
                         { registro:23, nome:'Diego Prado', reporte_id:null, enviado_em:null, atrasado:false, situacao:'ausente' }] });
            }
            if (nome === 'reporte_unificado'){
              if (!L.consolidado) return { data:{ status:'sem_permissao' }, error:null };
              return ok({ modelo:'lider', gerado_em:'2026-10-09T19:00:00+00:00', ciclo,
                cobertura:{ lideres:2, enviados:1, atrasados:1, ausentes:1, pendentes:0 },
                apontamentos:[{ registro:11, nome:'Bruno Tavares', lider:4, lider_nome:'Ana Figueiredo', entregas:'INSUFICIENTE', assiduidade:'SUFICIENTE',
                                sinalizado:true, relato:'Combinamos a entrega na terça e não veio' },
                              { registro:17, nome:'Carla Mendonça', lider:4, lider_nome:'Ana Figueiredo', entregas:'SUFICIENTE', assiduidade:'INSUFICIENTE',
                                sinalizado:false, relato:null }],
                escalonamentos:[{ lider_nome:'Ana Figueiredo', texto:'Falta verba para a bancada', atividade_codigo:'ORT-1', atividade_titulo:'Molde da órtese', responsavel_nome:'Carla Mendonça' }],
                atrasados:[{ codigo:'ORT-2', titulo:'Teste de bancada', responsavel_nome:'Bruno Tavares', prazo:'2026-10-01', dias:8, status:'fazendo' }],
                feed:[{ titulo:'Bancada pronta', subtitulo:'O ensaio da órtese começa', autor:'Ana Figueiredo', publicado_em:'2026-10-09T18:00:00+00:00' }] });
            }
            if (nome === 'reporte_avaliacoes_de') return ok({ itens:[
              { semana:'2026-10-05', autor:4, autor_nome:'Ana Figueiredo', entregas:'INSUFICIENTE', assiduidade:'SUFICIENTE', origem:'direto', sinalizado:true },
              { semana:'2026-09-28', autor:4, autor_nome:'Ana Figueiredo', entregas:'SUFICIENTE', assiduidade:'SUFICIENTE', origem:'direto', sinalizado:false }] });
          }
          /* ---- 2.19.1: Meus dados, recadastro e termo de sigilo. Sem
             window.__teste.rec, não há campanha; rec.termo = a campanha
             inclui o termo do LABBIO ---- */
          if (/^(cadastro|recadastro|termo)_/.test(nome)){
            (window.__rpcs ||= []).push({ nome, p:args });
            const T = (window.__teste || {}).rec;
            if (nome === 'cadastro_meus_dados') return { data:{ status:'ok', registro:4, nome:'Ana Figueiredo', foto:false, nome_civil:'Ana Figueiredo',
              nacionalidade:'brasileira', endereco_antigo:'Rua Antiga, 10', ...((T || {}).dados || {}), confirmado_em: (T || {}).confirmado || null }, error:null };
            if (nome === 'cadastro_confirmar'){
              const p = args.p, e = {};
              if (!/\S+\s+\S+/.test(p.nome_civil || '')) e.nome_civil = 'Escreva o nome completo, como no documento.';
              if ((p.cpf || '').replace(/\D/g, '') !== '52998224725') e.cpf = 'CPF inválido. Confira os 11 números.';
              for (const k of ['data_nascimento','rg','rg_orgao','estado_civil','telefone','end_logradouro','end_numero','end_bairro','end_cep','end_cidade','end_uf','instituicao','curso'])
                if (!p[k]) e[k] = 'Preencha este campo.';
              if (!p.matricula && !p.sem_matricula) e.matricula = 'Informe a matrícula, ou marque que não tem.';
              if (Object.keys(e).length) return { data:{ status:'invalido', campos:e }, error:null };
              const d = { ...p, cpf: p.cpf.replace(/\D/g, ''), end_cep: p.end_cep.replace(/\D/g, ''), rg_orgao: p.rg_orgao.toUpperCase(), end_uf: p.end_uf.toUpperCase() };
              if (T){ if (T.emitido && JSON.stringify(T.dados) !== JSON.stringify(d)) T.emitido = null;
                T.dados = d; T.confirmado = '2026-10-11T12:00:00Z'; }
              return { data:{ status:'ok', dados:d }, error:null };
            }
            const st = () => T.conferido ? 'conferido' : T.enviado ? 'enviado' : T.devolvido ? 'devolvido' : 'pendente';
            const termoEst = () => (!T || !T.termo) ? { status:'nenhum' } : { status: st(), campanha:'labbio-2026', titulo:'Termo de sigilo do LABBIO',
              modelo:'termos/termo_sigilo_labbio_3.pdf', modelo_sha256: T.sha, dados_confirmados_em: T.confirmado || null, dados_recentes: !!T.confirmado,
              emitido_em: T.emitido || null, enviado_em: T.enviado || null, motivo: T.devolvido || null };
            if (nome === 'recadastro_estado'){
              if (!T) return { data:{ status:'nenhum' }, error:null };
              const feito = !!T.confirmado && (!T.termo || ['enviado','conferido'].includes(st()));
              const status = feito ? 'concluido' : 'pendente';
              return { data:{ status, campanha:'2026-2', titulo:'Recadastro 2026/2', termo_campanha: T.termo ? 'labbio-2026' : null,
                dados_confirmados_em: T.confirmado || null, termo: T.termo ? termoEst() : null, pausado: !!T.pausado,
                dispensa_disponivel: !T.dispensa, bloqueia: status === 'pendente' && !!T.dispensa && !T.pausado }, error:null };
            }
            if (nome === 'recadastro_dispensar'){ const ja = !!T?.dispensa; if (T) T.dispensa = true; return { data:{ status: ja ? 'ja_usada' : 'ok' }, error:null }; }
            if (nome === 'recadastro_painel') return { data:{ status:'ok', campanha: T ? { id:'2026-2', titulo:'Recadastro 2026/2', ativa:true, termo: T.termo ? 'labbio-2026' : null } : null,
              pessoas:[{ registro:4, nome:'Ana Figueiredo', confirmado_em:'2026-10-10T10:00:00Z', concluido_em:'2026-10-10T10:30:00Z' },
                       { registro:11, nome:'Bruno Tavares', confirmado_em:null, concluido_em:null }] }, error:null };
            if (nome === 'recadastro_campanha_ativar') return { data:{ status:'ok', avisados:9 }, error:null };
            if (nome === 'termo_admin_caminho') return { data:{ status:'ok', caminho:'labbio-2026/' + args.p_registro + '/cccccccc-cccc-cccc-cccc-cccccccccccc.pdf' }, error:null };
            if (nome === 'termo_registrar_envio_admin') return { data:{ status:'ok' }, error:null };
            if (nome === 'termo_estado') return { data: termoEst(), error:null };
            if (!T) return { data:{ status:'sem_permissao' }, error:null };
            if (nome === 'termo_emitir'){
              if (!T.confirmado) return { data:{ status:'dados_pendentes' }, error:null };
              T.emitido = '2026-10-11T12:05:00Z';
              return { data:{ status:'ok', modelo:'termos/termo_sigilo_labbio_3.pdf', modelo_sha256: T.sha, dados: T.dados, dia:11, mes:'outubro', ano:2026, registro:4 }, error:null };
            }
            if (nome === 'termo_registrar_envio'){ if (args.p_existente ? !T.confirmado : !T.emitido) return { data:{ status: args.p_existente ? 'dados_pendentes' : 'nao_emitido' }, error:null };
              T.enviado = '2026-10-11T12:30:00Z'; T.devolvido = null; T.envio = args; return { data:{ status:'ok' }, error:null }; }
            if (nome === 'termo_painel') return { data:{ status:'ok', campanha:'labbio-2026', pessoas:[
              { registro:11, nome:'Bruno Tavares', situacao:'enviado', enviado_em:'2026-10-11T10:00:00Z', arquivo:'labbio-2026/11/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.pdf' },
              { registro:17, nome:'Carla Mendonça', situacao:'pendente' },
              { registro:4, nome:'Ana Figueiredo', situacao:'conferido', enviado_em:'2026-10-10T10:00:00Z', arquivo:'labbio-2026/4/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.pdf' }] }, error:null };
            if (nome === 'termo_conferir') return { data:{ status: !args.p_ok && !args.p_motivo ? 'motivo_obrigatorio' : 'ok' }, error:null };
          }
          if (nome === 'papeis_atuais'){
            if ((window.__teste || {}).v218 === 'falta') return { data:null, error:{ message:'function public.papeis_atuais() does not exist' } };
            return { data: (window.__teste || {}).bloqueada ? [] : papeisStub(), error:null };
          }
          if (nome === 'contas_papeis'){
            regra(nome, {});
            if ((window.__teste || {}).v218 === 'falta') return { data:null, error:{ message:'function public.contas_papeis() does not exist' } };
            return { data:{ status:'ok', contas: DADOS.perfis.map(pf => ({ id:pf.id, bloqueada:false,
              papeis: (pf.papeis || [pf.papel || 'leitura', 'leitura']).filter((x, i, l) => l.indexOf(x) === i)
                .map(x => ({ papel:x, via: x === 'admin' ? 'conta' : x === 'leitura' ? null : (pf.via || 'legado') })) })) }, error:null };
          }
          if (nome === 'grupo_papel_definir'){
            const p = args?.p || {}; regra(nome, p);
            if (DADOS.perfis[0].papel !== 'admin') return { data:{ status:'sem_permissao' }, error:null };
            DADOS.grupo_papeis = (DADOS.grupo_papeis || []).filter(x => x.grupo_id !== p.grupo_id);
            if (p.papel) DADOS.grupo_papeis.push({ grupo_id:p.grupo_id, papel:p.papel });
            return { data:{ status:'ok' }, error:null };
          }
          if (nome === 'apontamento_ocorrencias'){
            regra(nome, args);
            return { data:{ status:'ok', abertas:(args?.p_registros || []).length }, error:null };
          }
          if (nome === 'membro_foto_definir'){
            const p = args?.p || {}; regra(nome, p);
            if ((window.__teste || {}).v217 === 'falta') return { data:null, error:{ message:'function public.membro_foto_definir(jsonb) does not exist' } };
            const reg = p.registro ?? DADOS.perfis[0].registro;
            if (reg !== DADOS.perfis[0].registro && !['admin', 'pessoal'].includes(DADOS.perfis[0].papel)) return { data:{ status:'sem_permissao' }, error:null };
            const m = DADOS.membros.find(x => x.registro === reg); if (!m) return { data:{ status:'nao_encontrado' }, error:null };
            const base = '/storage/v1/object/public/fotos/', ant = m.foto_url || '';
            m.foto_url = p.caminho ? 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#CEDC00"/></svg>') + '#' + base + p.caminho : null;
            return { data:{ status:'ok', foto_url:m.foto_url, anterior: ant.includes(base) ? ant.split(base)[1] : null }, error:null };
          }
          if (nome.startsWith('feedback_')){
            const p = args?.p || {}; regra(nome, p);
            const L = DADOS.soma_feedback_lista, f = L.find(x => x.id === p.id);
            const cod = (t, id) => (t === 'bug' ? 'BUG-' : 'SUG-') + id;
            if (nome === 'feedback_salvar'){
              if (!String(p.titulo || '').trim() || String(p.titulo).trim().length < 3) return { data:{ status:'invalido', campo:'titulo' }, error:null };
              if (!p.id){
                const id = Math.max(0, ...L.map(x => x.id)) + 1;
                L.push({ id, tipo:p.tipo, codigo:cod(p.tipo, id), titulo:p.titulo.trim(), corpo:p.corpo || null, versao:p.versao, tela:p.tela || null,
                  aparelho:p.aparelho, status:'aberto', autor:4, autor_nome:'Ana Figueiredo', votos:0, votei:false, comentarios:0,
                  criado_em:new Date().toISOString(), atualizado_em:new Date().toISOString() });
                return { data:{ status:'ok', id, codigo:cod(p.tipo, id) }, error:null };
              }
              if (!f) return { data:{ status:'nao_encontrado' }, error:null };
              if (f.autor !== 4 && !eAdm()) return { data:{ status:'sem_permissao' }, error:null };
              if (f.status !== 'aberto' && !eAdm()) return { data:{ status:'fechado' }, error:null };
              Object.assign(f, { tipo:p.tipo, codigo:cod(p.tipo, f.id), titulo:p.titulo.trim(), corpo:p.corpo });
              return { data:{ status:'ok', id:f.id, codigo:f.codigo }, error:null };
            }
            if (!f) return { data:{ status:'nao_encontrado' }, error:null };
            if (nome === 'feedback_votar'){
              if (p.voto && !f.votei){ f.votei = true; f.votos++; DADOS.soma_feedback_votos.push({ feedback_id:f.id, registro:4 }); }
              if (!p.voto && f.votei){ f.votei = false; f.votos--; DADOS.soma_feedback_votos = DADOS.soma_feedback_votos.filter(v => !(v.feedback_id === f.id && v.registro === 4)); }
              return { data:{ status:'ok', votos:f.votos, votei:f.votei }, error:null };
            }
            if (nome === 'feedback_comentar'){
              DADOS.soma_feedback_comentarios.push({ id:'fc' + (DADOS.soma_feedback_comentarios.length + 1), feedback_id:f.id, registro:4,
                corpo:p.corpo, criado_em:new Date().toISOString() });
              f.comentarios++;
              return { data:{ status:'ok' }, error:null };
            }
            if (nome === 'feedback_decidir'){
              if (!eAdm()) return { data:{ status:'sem_permissao' }, error:null };
              if (p.status === 'duplicado' && !p.duplicado_de) return { data:{ status:'invalido', campo:'duplicado_de' }, error:null };
              const d = p.duplicado_de ? L.find(x => x.id === +p.duplicado_de) : null;
              Object.assign(f, { status:p.status, tipo:p.tipo || f.tipo, codigo:cod(p.tipo || f.tipo, f.id), resposta:p.resposta || null,
                versao_feito: p.status === 'feito' ? p.versao_feito : null, duplicado_de: d?.id || null, duplicado_de_codigo: d?.codigo || null,
                decidido_por:4, decidido_por_nome:'Ana Figueiredo', decidido_em:new Date().toISOString() });
              return { data:{ status:'ok', codigo:f.codigo }, error:null };
            }
            if (nome === 'feedback_excluir'){
              if (!eAdm() && (f.autor !== 4 || f.status !== 'aberto')) return { data:{ status:'sem_permissao' }, error:null };
              DADOS.soma_feedback_lista = L.filter(x => x.id !== f.id);
              return { data:{ status:'ok' }, error:null };
            }
          }
          const linhaAtv = id => DADOS.atividades_quadro.find(a => a.id === id);
          const contaChecks = aid => { const a = linhaAtv(aid); if (!a) return;
            const ids = DADOS.atividade_checklists.filter(k => k.atividade_id === aid).map(k => k.id);
            const it = DADOS.atividade_checklist_itens.filter(i => ids.includes(i.checklist_id));
            a.check_total = it.length; a.check_feitos = it.filter(i => i.feito).length; };
          /* ---- 2.18.0: o card espelhado ---- */
          const nivelQ = id => DADOS.grupos_visiveis.find(x => x.id === id)?.meu_nivel;
          if (nome === 'atividade_espelhar' || nome === 'atividade_espelho_remover' || nome === 'atividade_mover'){
            const p = args?.p || {}; regra(nome, p);
            if ((window.__teste || {}).v218 === 'falta') return { data:null, error:{ message:`function public.${nome}(jsonb) does not exist` } };
            const a = linhaAtv(p.id); if (!a) return { data:{ status:'nao_encontrado' }, error:null };
            const g = DADOS.grupos_visiveis.find(x => x.id === p.grupo_id);
            if (!g) return { data:{ status:'invalido', campo:'grupo' }, error:null };
            if (nome === 'atividade_espelho_remover'){
              if (nivelQ(g.id) !== 'edicao' && nivelQ(a.grupo_id) !== 'edicao') return { data:{ status:'sem_permissao' }, error:null };
              a.espelhos = (a.espelhos || []).filter(x => x !== g.id);
              const o = { ...(a.espelhos_ordem || {}) }; delete o[g.id]; a.espelhos_ordem = o;
              DADOS.atividade_log.push({ id:DADOS.atividade_log.length + 1, atividade_id:a.id, registro:4, tipo:'tirou_espelho', para:g.nome, criado_em:new Date().toISOString() });
              return { data:{ status:'ok' }, error:null };
            }
            if (nivelQ(a.grupo_id) !== 'edicao' || g.meu_nivel !== 'edicao') return { data:{ status:'sem_permissao' }, error:null };
            if (nome === 'atividade_espelhar'){
              if (g.id === a.grupo_id) return { data:{ status:'invalido', campo:'grupo' }, error:null };
              if (!(a.espelhos || []).includes(g.id)){
                a.espelhos = [...(a.espelhos || []), g.id]; a.espelhos_ordem = { ...(a.espelhos_ordem || {}), [g.id]:9e9 };
                DADOS.atividade_log.push({ id:DADOS.atividade_log.length + 1, atividade_id:a.id, registro:4, tipo:'espelhou', para:g.nome, criado_em:new Date().toISOString() });
              }
              return { data:{ status:'ok', codigo:a.codigo }, error:null };
            }
            /* mover: a cópia com tudo, o original arquivado, os espelhos vão junto */
            const seq = Math.max(0, ...DADOS.atividades_quadro.filter(x => x.grupo_id === g.id).map(x => x.seq || 0)) + 1;
            const id = 'tm' + seq + g.prefixo, codigo = g.prefixo + '-' + seq;
            const esp = (a.espelhos || []).filter(x => x !== g.id);
            DADOS.atividades_quadro.push({ ...a, id, codigo, seq, grupo_id:g.id, grupo:g.nome, grupo_prefixo:g.prefixo, copia_de:a.id,
              copia_de_codigo:a.codigo, comentarios:0, arquivada:false, ordem:9e9, espelhos:esp,
              espelhos_ordem:Object.fromEntries(esp.map(x => [x, (a.espelhos_ordem || {})[x] ?? 9e9])), criado_em:new Date().toISOString() });
            a.arquivada = true; a.espelhos = []; a.espelhos_ordem = {};
            return { data:{ status:'ok', id, codigo }, error:null };
          }
          if (nome === 'atividade_editar'){
            let p = args?.p || {}; regra(nome, p);
            const a = linhaAtv(p.id); if (!a) return { data:{ status:'nao_encontrado' }, error:null };
            /* edita quem edita qualquer quadro ligado; arquivar é do dono */
            const quadros = [a.grupo_id, ...(a.espelhos || [])];
            if (quadros.every(q => nivelQ(q) !== undefined && nivelQ(q) !== 'edicao')) return { data:{ status:'sem_permissao' }, error:null };
            if ('arquivada' in p && p.arquivada !== a.arquivada && nivelQ(a.grupo_id) !== undefined && nivelQ(a.grupo_id) !== 'edicao')
              return { data:{ status:'sem_permissao', campo:'arquivada' }, error:null };
            if ('ordem' in p && p.quadro != null && p.quadro !== a.grupo_id && (a.espelhos || []).includes(p.quadro)){
              a.espelhos_ordem = { ...(a.espelhos_ordem || {}), [p.quadro]:p.ordem }; p = { ...p }; delete p.ordem; }
            ['titulo','descricao','status','prioridade','prazo','estimativa_h','ordem','arquivada','etiquetas'].forEach(k => { if (k in p) a[k] = p[k]; });
            if ('responsavel' in p){ a.responsavel = p.responsavel == null ? null : +p.responsavel;
              a.responsavel_nome = DADOS.membros.find(m => m.registro === a.responsavel)?.nome || null; }
            if ('pessoas' in p) a.pessoas = [...new Set(p.pessoas.map(Number))].filter(r => r !== a.responsavel);
            else if (a.pessoas) a.pessoas = a.pessoas.filter(r => r !== a.responsavel);
            return { data:{ status:'ok', codigo:a.codigo }, error:null };
          }
          if (nome === 'atividade_checklist'){
            const p = args?.p || {}; regra(nome, p);
            const K = DADOS.atividade_checklists, I = DADOS.atividade_checklist_itens;
            const it = p.item_id ? I.find(i => i.id === p.item_id) : null;
            const ck = p.checklist_id ? K.find(k => k.id === p.checklist_id) : it ? K.find(k => k.id === it.checklist_id) : null;
            const aid = p.acao === 'lista_criar' ? p.atividade_id : ck?.atividade_id;
            const a = linhaAtv(aid); if (!a) return { data:{ status:'nao_encontrado' }, error:null };
            const g = DADOS.grupos_visiveis.find(x => x.id === a.grupo_id);
            if (g && g.meu_nivel !== 'edicao') return { data:{ status:'sem_permissao' }, error:null };
            const linhas = (cid, t) => String(t || '').split('\n').map(l => ({ x:/^\s*([-*+]|\d+[.)])\s+\[[xX]\]\s+/.test(l),
              t:l.replace(/^\s*(([-*+]|\d+[.)])\s+)?(\[[ xX]\]\s+)?/, '').trim() })).filter(l => l.t)
              .map((l, n) => { const o = { id:'ci' + (I.length + 1 + n) + '-' + Date.now(), checklist_id:cid, texto:l.t, feito:l.x,
                ordem:Math.max(0, ...I.filter(i => i.checklist_id === cid).map(i => i.ordem)) + 1 + n }; I.push(o); return o; });
            let novo = null, n = 0;
            if (p.acao === 'lista_criar'){ novo = 'ck' + (K.length + 1) + '-' + Date.now();
              K.push({ id:novo, atividade_id:aid, titulo:p.titulo || 'Checklist', ordem:K.length + 1 }); n = linhas(novo, p.texto).length; }
            else if (p.acao === 'lista_renomear') ck.titulo = p.titulo;
            else if (p.acao === 'lista_excluir'){ DADOS.atividade_checklists = K.filter(k => k.id !== ck.id);
              DADOS.atividade_checklist_itens = I.filter(i => i.checklist_id !== ck.id); }
            else if (p.acao === 'item_criar'){ const ns = linhas(ck.id, p.texto); n = ns.length; novo = ns[ns.length - 1]?.id; }
            else if (p.acao === 'item_editar') it.texto = p.texto;
            else if (p.acao === 'item_marcar') it.feito = p.feito ?? !it.feito;
            else if (p.acao === 'item_excluir') DADOS.atividade_checklist_itens = I.filter(i => i.id !== it.id);
            else if (p.acao === 'item_mover'){ if (p.checklist_id) it.checklist_id = p.checklist_id; if (p.ordem != null) it.ordem = p.ordem; }
            else return { data:{ status:'invalido', campo:'acao' }, error:null };
            contaChecks(aid);
            return { data:{ status:'ok', id:novo, itens:n }, error:null };
          }
          if (nome === 'atividade_copiar'){
            const p = args?.p || {}; regra(nome, p);
            const a = linhaAtv(p.id), g = DADOS.grupos_visiveis.find(x => x.id === p.grupo_id);
            if (!a) return { data:{ status:'nao_encontrado' }, error:null };
            if (!g || g.meu_nivel !== 'edicao') return { data:{ status:'sem_permissao', campo:'grupo' }, error:null };
            const seq = Math.max(0, ...DADOS.atividades_quadro.filter(x => x.grupo_id === g.id).map(x => x.seq || 0)) + 1;
            const com = { descricao:true, pessoas:true, etiquetas:true, prazo:true, checklists:true, ...(p.com || {}) };
            const id = 'tc' + seq + g.prefixo, codigo = g.prefixo + '-' + seq;
            DADOS.atividades_quadro.push({ ...a, id, codigo, seq, grupo_id:g.id, grupo:g.nome, grupo_prefixo:g.prefixo, titulo:p.titulo || a.titulo,
              status:p.status || a.status, descricao: com.descricao ? a.descricao : null, responsavel: com.pessoas ? a.responsavel : null,
              responsavel_nome: com.pessoas ? a.responsavel_nome : null, pessoas: com.pessoas ? [...(a.pessoas || [])] : [],
              etiquetas: com.etiquetas ? [...(a.etiquetas || [])] : [], prazo: com.prazo ? a.prazo : null, copia_de:a.id,
              copia_de_codigo:a.codigo, comentarios:0, sinalizada:false, origem_tipo:null, origem_id:null, arquivada:false,
              criado_em:new Date().toISOString(), ordem:9e9, check_total:0, check_feitos:0 });
            if (com.checklists) DADOS.atividade_checklists.filter(k => k.atividade_id === a.id).forEach(k => {
              const nk = k.id + '-' + id; DADOS.atividade_checklists.push({ ...k, id:nk, atividade_id:id });
              DADOS.atividade_checklist_itens.filter(i => i.checklist_id === k.id).forEach(i => DADOS.atividade_checklist_itens.push({ ...i, id:i.id + '-' + id, checklist_id:nk })); });
            contaChecks(id);
            DADOS.atividade_log.push({ id:DADOS.atividade_log.length + 1, atividade_id:a.id, registro:4, tipo:'copiou_para', para:codigo, criado_em:new Date().toISOString() });
            if (p.arquivar) a.arquivada = true;
            return { data:{ status:'ok', id, codigo }, error:null };
          }
          if (nome === 'atividade_comentario_editar' || nome === 'atividade_comentario_excluir'){
            const p = args?.p || {}; regra(nome, p);
            const c = DADOS.atividade_comentarios.find(x => x.id === p.id); if (!c) return { data:{ status:'nao_encontrado' }, error:null };
            if (nome === 'atividade_comentario_editar'){
              if (c.registro !== 4) return { data:{ status:'sem_permissao' }, error:null };
              Object.assign(c, { corpo:p.corpo, mencionados:p.mencionados || [], editado_em:new Date().toISOString() });
            } else {
              if (c.registro !== 4 && !['admin', 'pessoal'].includes(DADOS.perfis[0].papel)) return { data:{ status:'sem_permissao' }, error:null };
              DADOS.atividade_comentarios = DADOS.atividade_comentarios.filter(x => x.id !== p.id);
            }
            return { data:{ status:'ok' }, error:null };
          }
          if (nome === 'atividade_criar'){
            const p = args?.p || {}; regra(nome, p);
            const g = DADOS.grupos_visiveis.find(x => x.id === p.grupo_id) || { id:p.grupo_id, prefixo:'ORT', nome:'Órtese' };
            const seq = Math.max(0, ...DADOS.atividades_quadro.filter(x => x.grupo_id === g.id).map(x => x.seq || 0)) + 1;
            const codigo = g.prefixo + '-' + seq;
            DADOS.atividades_quadro.push({ id:'tn' + seq, codigo, seq, grupo_id:g.id, grupo:g.nome, grupo_prefixo:g.prefixo, titulo:p.titulo,
              descricao:p.descricao, status:p.status || 'a_fazer', prioridade:p.prioridade || 'media', responsavel:p.responsavel ? +p.responsavel : null,
              pessoas:(p.pessoas || []).map(Number), etiquetas:p.etiquetas || [], prazo:p.prazo, arquivada:false, comentarios:0,
              atrasada:false, sinalizada:false, ordem:9e9, criado_por:4, criado_por_nome:'Ana Figueiredo', criado_em:new Date().toISOString(),
              check_total:0, check_feitos:0 });
            return { data:{ status:'ok', codigo, id:'tn' + seq }, error:null };
          }
          if (nome === 'atividade_comentar'){
            if (window.__comentarFalha === 'sem_registro')
              return { data: { status:'sem_registro' }, error: null };
            if (window.__comentarFalha === 'lanca') throw new Error('rede caiu');
            window.__comentario = args?.p;
            const id = 'c' + (DADOS.atividade_comentarios.length + 9);
            DADOS.atividade_comentarios.push({ id, atividade_id:args.p.atividade_id, registro:4, corpo:args.p.corpo,
              mencionados:args.p.mencionados || [], criado_em:new Date().toISOString() });
            const a = DADOS.atividades_quadro.find(x => x.id === args.p.atividade_id); if (a) a.comentarios = (a.comentarios || 0) + 1;
            return { data: { status:'ok', id }, error: null };
          }
          if (nome === 'grupo_salvar'){
            const p = args?.p || {};
            window.__grupoSalvo = p;
            /* grava de verdade, para a tela recarregada mostrar o grupo */
            if (!p.id){
              const id = Math.max(...DADOS.grupos.map(g => g.id)) + 1;
              DADOS.grupos.push({ id, nome:p.nome, prefixo:p.prefixo, ativo:true, cor:null, chave:null,
                reservado:!!p.reservado, ordem:p.ordem || 0, pai_id:null, quadro:true, responsaveis:[], descricao:null });
              return { data: { status:'ok', id, renomeados:0 }, error:null };
            }
            const g = DADOS.grupos.find(x => x.id === p.id);
            if (g) Object.assign(g, { nome:p.nome, prefixo:p.prefixo, reservado:!!p.reservado, ordem:p.ordem,
                                      ...(p.ativo != null ? { ativo:p.ativo } : {}) });
            return { data: { status:'ok', id:p.id, renomeados:2 }, error:null };
          }
          if (nome === 'grupo_estrutura_salvar'){
            const p = args?.p || {};
            (window.__estruturas ||= []).push(p);
            const g = DADOS.grupos.find(x => x.id === p.id);
            if (!g) return { data:{ status:'nao_encontrado' }, error:null };
            /* o mesmo teste de ciclo do banco: o pai não pode estar abaixo */
            const abaixo = new Set([g.id]);
            for (let novo = true; novo; ){ novo = false;
              DADOS.grupos.forEach(x => { if (abaixo.has(x.pai_id) && !abaixo.has(x.id)){ abaixo.add(x.id); novo = true; } }); }
            if ('pai_id' in p && p.pai_id != null && abaixo.has(p.pai_id)) return { data:{ status:'ciclo' }, error:null };
            ['pai_id','quadro','descricao','responsaveis'].forEach(k => { if (k in p) g[k] = p[k]; });
            return { data:{ status:'ok', id:g.id }, error:null };
          }
          if (nome === 'grupo_membros_salvar'){
            const p = args?.p || {};
            (window.__membrosSalvos ||= []).push(p);
            const g = DADOS.grupos.find(x => x.id === p.grupo_id);
            let adicionados = 0, removidos = 0;
            (p.adicionar || []).forEach(r => { const m = DADOS.membros.find(x => x.registro === r);
              if (m && !(m.grupos || []).includes(g.nome)){ m.grupos = [...(m.grupos || []), g.nome]; adicionados++; } });
            (p.remover || []).forEach(r => { const m = DADOS.membros.find(x => x.registro === r);
              if (m && (m.grupos || []).includes(g.nome)){ m.grupos = m.grupos.filter(n => n !== g.nome); removidos++; } });
            return { data:{ status:'ok', adicionados, removidos }, error:null };
          }
          if (nome === 'grupo_acesso_salvar'){
            window.__acessoSalvo = args?.p;
            return { data: { status:'ok', nivel:args?.p?.nivel }, error:null };
          }
          if (nome === 'grupo_fundir'){
            window.__fundido = args?.p;
            return { data: { status:'ok', atividades:3, pessoas:2, nome:'Sinais' }, error:null };
          }
          if (nome === 'atividade_origem_detalhe'){
            if (args?.p_codigo !== 'DEP-1') return { data: null, error: null };
            return { data: {
              tipo:'solicitacao', id:'s1', protocolo:'SOL26-0001',
              titulo:'Acesso ao LABBIO', especie:'acesso', status:'aberta',
              dados:{ item:'LABBIO — porta principal', item_id:'i1', ...(((window.__teste || {}).biometria) ? { labbio_pedido_id:'p1' } : {}),
                      justificativa:'Montagem da bancada <b>nova</b>',
                      tempo_necessario:'Até dezembro' },
              resposta:null, respondido_por:null, respondido_em:null,
              criado_em:'2026-09-20T09:00:00Z', registro:17, membro:'Carla Mendonça',
              acessos:[{ item_id:'i2', ativo:true }]
            }, error: null };
          }
          if (nome === 'pessoal_solicitacao_decidir'){
            window.__decisao = args?.p;
            return { data: { status:'ok', decisao:args?.p?.decisao,
                             concedidos:(args?.p?.conceder||[]).length, codigo:'DEP-1' }, error:null };
          }
          /* 2.18.0: as preferências por categoria; Ana escolheu atividades na hora e o Studio sem e-mail */
          if (nome === 'notificacao_canais_meus'){
            const CATS = [['atividades','Atividades'],['bugs_melhorias','Bugs e melhorias'],['documentos','Documentos'],
              ['studio','Studio'],['reporte','Reporte'],['agenda','Agenda'],['pessoal','Pessoal'],
              ['treinamentos','Treinamentos'],['sistema','Sistema']];
            DADOS.notificacao_canais ||= [{ registro:4, categoria:'atividades', push:true, email:'instantaneo' },
                                          { registro:4, categoria:'studio', push:false, email:'nunca' }];
            return { data: { status:'ok', categorias: CATS.map(([chave, nome]) => {
              const l = DADOS.notificacao_canais.find(x => x.registro === 4 && x.categoria === chave);
              return { chave, nome, push: l ? l.push : true, email: l ? l.email : 'semanal' };
            }) }, error:null };
          }
          if (nome === 'notificacao_canais_salvar'){
            window.__canais = args?.p;
            DADOS.notificacao_canais = (args?.p?.canais || []).filter(c => !(c.push && c.email === 'semanal'))
              .map(c => ({ registro:4, ...c }));
            return { data: { status:'ok', categorias:(args?.p?.canais || []).length }, error:null };
          }
          if (nome === 'notificacao_preferencia_salvar'){
            window.__preferencia = args?.p;
            return { data: { status:'ok', email_modo:args?.p?.email_modo }, error:null };
          }
          /* ---- v20: arquivos e projetos ---- */
          const rol = id => DADOS.doc_rol.find(r => r.id === id);
          const eAdmin = () => DADOS.perfis[0].papel === 'admin';
          if (nome === 'doc_pode_ler'){ const r = rol(args?.p_arquivo); return { data: eAdmin() || r?.classe === 'publico', error:null }; }
          if (nome === 'doc_pode_editar') return { data: eAdmin(), error:null };
          if (nome === 'doc_pode_revisar'){
            const v = DADOS.doc_revisoes.find(x => x.id === args?.p_revisao);
            return { data: eAdmin() && v?.estado === 'pendente' && v?.enviado_por !== 4, error:null };
          }
          const grava = (k, p) => { (window.__rpcs ||= []).push({ nome:k, p }); };
          if (nome === 'doc_revisao_enviar'){
            const p = args?.p || {}; grava(nome, p);
            if (window.__teste?.envio) return { data:{ status: window.__teste.envio, faltam:['NRO-PES-014'] }, error:null };
            const r = rol(p.arquivo_id);
            const rev = r.natureza === 'registro' ? null : (r.rev_vigente ? String.fromCharCode(r.rev_vigente.charCodeAt(0) + 1) : 'A');
            DADOS.doc_revisoes.push({ id:'r-novo-' + DADOS.doc_revisoes.length, arquivo_id:r.id, rev, estado:'pendente', caminho:p.caminho,
              nome_original:p.nome_original, enviado_por:4, enviado_nome:'Ana Figueiredo', enviado_em:new Date().toISOString(),
              mudancas:p.mudancas, relacionados:(p.relacionados || []).map(x => ({ ...x, codigo: rol(x.arquivo_id)?.codigo })) });
            r.rev_pendente = rev || '—'; if (r.status === 'rascunho') r.status = 'em_revisao';
            return { data:{ status:'ok', id:'r-novo', rev }, error:null };
          }
          if (nome === 'doc_revisao_decidir'){
            const p = args?.p || {}; grava(nome, p);
            const v = DADOS.doc_revisoes.find(x => x.id === p.revisao_id), r = rol(v.arquivo_id);
            if (p.decisao === 'aprovar'){
              DADOS.doc_revisoes.filter(x => x.arquivo_id === r.id && x.estado === 'aprovada').forEach(x => x.estado = 'substituida');
              Object.assign(v, { estado:'aprovada', revisor_nome:'Ana Figueiredo', revisado_em:new Date().toISOString(), parecer:p.parecer });
              Object.assign(r, { status:'ativo', rev_vigente: v.rev || r.rev_vigente, rev_pendente:null });
            } else {
              Object.assign(v, { estado:'devolvida', revisor_nome:'Ana Figueiredo', revisado_em:new Date().toISOString(), parecer:p.parecer });
              Object.assign(r, { rev_pendente:null, status: r.rev_vigente ? 'ativo' : 'rascunho' });
            }
            return { data:{ status:'ok', decisao:p.decisao }, error:null };
          }
          if (nome === 'doc_arquivo_criar'){
            const p = args?.p || {}; grava(nome, p);
            const cab = DADOS.doc_rol.find(r => r.serie_id === p.serie_id && r.pn == null);
            const pn = Math.max(0, ...DADOS.doc_rol.filter(r => r.serie_id === p.serie_id && r.pn).map(r => r.pn)) + 1;
            const pj = DADOS.projetos.find(x => x.id === p.projeto_id);
            const codigo = cab.codigo + '-' + pn;
            DADOS.doc_rol.push({ ...cab, id:'a-novo-' + pn, codigo, pn, natureza: cab.tipo, status:'rascunho', rev_vigente:null, rev_pendente:null,
              template_id:cab.id, template_codigo:cab.codigo, template_rev:cab.rev_vigente, template_rev_atual:cab.rev_vigente,
              projeto_id:p.projeto_id || null, projeto_codigo:pj?.codigo || null, projeto_nome:pj?.nome || null,
              autor:4, autor_nome:'Ana Figueiredo', criado_em:new Date().toISOString(), alterado_em:new Date().toISOString(),
              alterado_nome:'Ana Figueiredo', n_pns:0, titulo: cab.titulo + (p.titulo ? ' — ' + p.titulo : ''), complemento:p.titulo || null });
            cab.n_pns = (cab.n_pns || 0) + 1;
            return { data:{ status:'ok', id:'a-novo-' + pn, codigo }, error:null };
          }
          /* ---- v26: os formulários ---- */
          if (nome.startsWith('doc_formulario')){
            (window.__rpcs ||= []).push({ nome, p: args?.p ?? args });
            const ok = o => ({ data:{ status:'ok', ...(o || {}) }, error:null });
            const st = (s, o) => ({ data:{ status:s, ...(o || {}) }, error:null });
            const serie = r => DADOS.doc_series.find(s => s.id === r.serie_id) || {};
            const vazio = v => v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length)
              || (typeof v === 'object' && !Array.isArray(v) && !String(v.nome || '').trim());
            if (nome === 'doc_formulario_abrir'){
              const r = rol(args.p_arquivo); if (!r) return st('nao_encontrado');
              if (r.pn == null) return st('sem_pn');
              const def = serie(r).formulario; if (!def) return st('sem_formulario');
              if (!eAdmin()) return st('sem_permissao');
              const cab = DADOS.doc_rol.find(x => x.serie_id === r.serie_id && x.pn == null);
              const ras = DADOS.doc_formulario_rascunhos.find(x => x.arquivo_id === r.id);
              const u = DADOS.doc_revisoes.filter(v => v.arquivo_id === r.id && v.formulario).slice(-1)[0];
              const revs = DADOS.doc_revisoes.filter(v => v.arquivo_id === r.id);
              return ok({ def, dados: ras?.dados || null, atualizado_em: ras?.atualizado_em || null, atualizado_nome: ras?.atualizado_nome || null,
                ultima: u ? { dados:u.formulario.dados, estado:u.estado, rev:u.rev, enviado_em:u.enviado_em, enviado_nome:u.enviado_nome,
                  revisor_nome:u.revisor_nome || null, parecer:u.parecer || null } : null,
                template_codigo: cab?.codigo, template_rev: cab?.rev_vigente, emissor: DADOS.doc_emissores.find(e => e.prefixo === r.prefixo)?.nome,
                classe:r.classe, tipo:r.tipo, codigo:r.codigo, titulo:r.titulo, status_arquivo:r.status, rev_vigente:r.rev_vigente,
                pendente: revs.some(v => v.estado === 'pendente'), fechado: r.tipo === 'registro' && revs.some(v => v.estado === 'aprovada') });
            }
            if (nome === 'doc_formulario_salvar'){
              const r = rol(args.p_arquivo); if (!r) return st('nao_encontrado');
              if (!serie(r).formulario || r.pn == null) return st('sem_formulario');
              if (!eAdmin()) return st('sem_permissao');
              if (r.tipo === 'registro' && DADOS.doc_revisoes.some(v => v.arquivo_id === r.id && v.estado === 'aprovada')) return st('registro_fechado');
              const em = new Date().toISOString();
              DADOS.doc_formulario_rascunhos = DADOS.doc_formulario_rascunhos.filter(x => x.arquivo_id !== r.id)
                .concat([{ arquivo_id:r.id, dados:args.p_dados, atualizado_em:em, atualizado_por:4, atualizado_nome:'Ana Figueiredo' }]);
              return ok({ atualizado_em:em });
            }
            if (nome === 'doc_formulario_enviar'){
              const p = args?.p || {}, r = rol(p.arquivo_id); if (!r) return st('nao_encontrado');
              const def = serie(r).formulario; if (!def || r.pn == null) return st('sem_formulario');
              const faltam = (def.campos || []).filter(c => c.obrigatorio && vazio((p.dados || {})[c.id])).map(c => c.rotulo);
              if (faltam.length) return st('faltam', { faltam });
              if (window.__teste?.envio) return st(window.__teste.envio);
              if (DADOS.doc_revisoes.some(v => v.arquivo_id === r.id && v.estado === 'pendente')) return st('ja_pendente');
              const cab = DADOS.doc_rol.find(x => x.serie_id === r.serie_id && x.pn == null);
              const rev = r.natureza === 'registro' ? null : (r.rev_vigente ? String.fromCharCode(r.rev_vigente.charCodeAt(0) + 1) : 'A');
              const id = 'r-frm-' + DADOS.doc_revisoes.length;
              DADOS.doc_revisoes.push({ id, arquivo_id:r.id, rev, estado:'pendente', caminho:p.caminho, nome_original:p.nome_original,
                enviado_por:4, enviado_nome:'Ana Figueiredo', enviado_em:new Date().toISOString(), mudancas:p.mudancas || null,
                template_rev:cab?.rev_vigente || null, relacionados:(p.relacionados || []).map(x => ({ ...x, codigo: rol(x.arquivo_id)?.codigo })),
                formulario:{ def, dados:p.dados } });
              r.rev_pendente = rev || '—'; if (r.status === 'rascunho') r.status = 'em_revisao';
              DADOS.doc_formulario_rascunhos = DADOS.doc_formulario_rascunhos.filter(x => x.arquivo_id !== r.id);
              return ok({ id, rev, formulario:true });
            }
            if (nome === 'doc_formulario_definir'){
              const p = args?.p || {};
              if (!eAdmin()) return st('sem_permissao');
              const s = DADOS.doc_series.find(x => x.id === p.serie_id); if (!s) return st('nao_encontrado');
              if (!s.multiplo) return st('sem_pn');
              if (s.pn_origem) return st('pn_fora_do_rol');
              if (p.formulario && !(p.formulario.campos || []).length) return st('invalido', { problemas:['O formulário não tem nenhum campo.'] });
              s.formulario = p.formulario || null;
              return ok();
            }
            return ok();
          }
          if (['doc_revisao_cancelar','doc_arquivo_obsoletar','doc_relacao_salvar','doc_arquivo_editar',
               'doc_revisao_anexar','grupo_chave_definir'].includes(nome)){
            grava(nome, args?.p); return { data:{ status:'ok' }, error:null };
          }
          if (nome === 'doc_serie_salvar'){
            const p = args?.p || {}; grava(nome, p);
            return { data:{ status:'ok', id:p.id || 's-nova', codigo: p.id ? 'NRO-PES-007' : `NRO-${p.prefixo}-${String(p.sn || 20).padStart(3,'0')}` }, error:null };
          }
          if (nome === 'projeto_salvar'){
            const p = args?.p || {}; grava(nome, p);
            if (!p.id){
              const gid = Math.max(...DADOS.grupos.map(g => g.id)) + 1;
              DADOS.grupos.push({ id:gid, nome:'NRO_PROJECT_' + p.codigo, prefixo:p.codigo.slice(0,3), ativo:true, cor:null, chave:null,
                reservado:false, ordem:0, pai_id:7, quadro:true, responsaveis: p.supervisor ? [p.supervisor] : [], descricao:null });
              [...new Set([...(p.equipe || []), p.supervisor].filter(Boolean))].forEach(r => {
                const m = DADOS.membros.find(x => x.registro === r); if (m) m.grupos = [...(m.grupos || []), 'NRO_PROJECT_' + p.codigo]; });
              DADOS.projetos.push({ id:'pj-' + p.codigo, codigo:p.codigo, nome:p.nome, descricao:p.descricao, grupo_id:gid,
                supervisor:p.supervisor, logo_semente:p.logo_semente || p.codigo.toLowerCase(), status:'ativo', criado_em:new Date().toISOString() });
              return { data:{ status:'ok', id:'pj-' + p.codigo, codigo:p.codigo, grupo_id:gid }, error:null };
            }
            const pj = DADOS.projetos.find(x => x.id === p.id);
            ['nome','descricao','status','logo_semente','supervisor'].forEach(k => { if (k in p) pj[k] = p[k]; });
            return { data:{ status:'ok', id:pj.id, codigo:pj.codigo, grupo_id:pj.grupo_id }, error:null };
          }
          /* ---- v23: o Studio ---- */
          if (nome.startsWith('studio_')) (window.__rpcs ||= []).push({ nome, p: args?.p ?? args });
          if (nome === 'studio_lembretes') return { data:0, error:null };
          if (nome === 'studio_publicacao_salvar'){
            const p = args?.p || {};
            if (!p.id){
              if (!String(p.titulo || '').trim()) return { data:{ status:'invalido', campo:'titulo' }, error:null };
              const numero = Math.max(0, ...DADOS.studio_publicacoes.map(x => x.numero)) + 1;
              const nova = { id:'pn' + numero, numero, codigo:'POST-' + numero, status: p.status === 'producao' ? 'producao' : 'ideia', versao:1,
                imagens:[], redes:[], criado_por:4, responsavel: p.responsavel ?? 4, criado_em:new Date().toISOString(), atualizado_em:new Date().toISOString() };
              Object.entries(p).forEach(([k, v]) => { if (!['status','id'].includes(k)) nova[k] = v === '' ? null : v; });
              DADOS.studio_publicacoes.push(nova);
              return { data:{ status:'ok', id:nova.id, codigo:nova.codigo, versao:1, situacao:nova.status }, error:null };
            }
            const x = DADOS.studio_publicacoes.find(y => y.id === p.id);
            if (!x) return { data:{ status:'nao_encontrada' }, error:null };
            const conteudo = ['peca','imagens','legenda'].some(k => k in p && JSON.stringify(p[k]) !== JSON.stringify(x[k]));
            Object.entries(p).forEach(([k, v]) => { if (k !== 'id') x[k] = v === '' ? null : v; });
            if (conteudo){ x.versao++; if (x.status === 'pronta'){ x.status = 'aprovacao'; x.enviado_por = 4; } }
            if (x.status === 'ideia' && p.peca) x.status = 'producao';
            return { data:{ status:'ok', id:x.id, codigo:x.codigo, versao:x.versao, situacao:x.status }, error:null };
          }
          if (nome === 'studio_mover'){
            const x = DADOS.studio_publicacoes.find(y => y.id === args.p_id);
            if (!x) return { data:{ status:'nao_encontrada' }, error:null };
            const ok = DADOS.studio_aprovacoes.filter(a => a.publicacao_id === x.id && a.versao === x.versao && a.decisao === 'aprovada').length >= 1;
            if (args.p_status === 'pronta' && !ok) return { data:{ status:'precisa_aprovacao' }, error:null };
            if (args.p_status === 'publicada' && !['pronta','publicada'].includes(x.status)) return { data:{ status:'precisa_aprovacao' }, error:null };
            x.status = args.p_status;
            if (x.status === 'aprovacao'){ x.enviado_por = 4; x.enviado_em = new Date().toISOString(); }
            if (x.status === 'publicada'){ x.publicado_em = new Date().toISOString(); if (args.p_link) x.link = args.p_link; }
            return { data:{ status:'ok', situacao:x.status }, error:null };
          }
          if (nome === 'studio_decidir'){
            const p = args?.p || {}, x = DADOS.studio_publicacoes.find(y => y.id === p.id);
            if (x.enviado_por === 4) return { data:{ status:'propria' }, error:null };
            DADOS.studio_aprovacoes.push({ publicacao_id:x.id, versao:x.versao, registro:4, nome:'Ana Figueiredo',
              decisao: p.decisao === 'aprovar' ? 'aprovada' : 'devolvida', parecer:p.parecer, criado_em:new Date().toISOString() });
            x.status = p.decisao === 'aprovar' ? 'pronta' : 'producao';
            return { data:{ status:'ok', situacao:x.status, aprovacoes:1 }, error:null };
          }
          if (nome === 'studio_excluir'){
            const i = DADOS.studio_publicacoes.findIndex(y => y.id === args.p_id);
            const [x] = DADOS.studio_publicacoes.splice(i, 1);
            return { data:{ status:'ok', codigo:x.codigo, imagens:x.imagens }, error:null };
          }
          /* ---- v24: os treinamentos ---- */
          if (nome.startsWith('treinamento')) (window.__rpcs ||= []).push({ nome, p: args?.p ?? args });
          if (nome.startsWith('treinamento')){
            const T = DADOS.treinamentos, R = DADOS.treinamento_revisoes, C = DADOS.treinamento_conclusoes;
            const ok = d => ({ data:{ status:'ok', ...d }, error:null });
            const pub = t => R.find(r => r.treinamento_id === t.id && r.revisao === t.revisao_atual);
            const ord = r => !r ? 0 : [...r].reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0);
            const letra = n => { let s = ''; while (n > 0){ n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); } return s; };
            const P = (window.__treProg ||= {});                         /* o progresso da Ana, por treinamento */
            const prog = t => (P[t.id + '@' + t.revisao_atual] ||= { feitos:[], respostas:{} });
            const meusGrupos = () => { const eu = DADOS.membros.find(m => m.registro === 4); const ids = new Set();
              (eu?.grupos || []).forEach(n => { let g = DADOS.grupos.find(x => x.nome === n); while (g && !ids.has(g.id)){ ids.add(g.id); g = DADOS.grupos.find(x => x.id === g.pai_id); } });
              return ids; };
            const obrig = t => { const as = DADOS.treinamento_atribuicoes.filter(a => a.treinamento_id === t.id && (a.grupo_id == null || meusGrupos().has(a.grupo_id)));
              return as.length ? as.some(a => a.obrigatorio) : null; };
            const concl = t => C.filter(c => c.treinamento_id === t.id && c.registro === 4).sort((a, b) => b.concluido_em.localeCompare(a.concluido_em))[0];
            const situ = t => { const c = concl(t), f = prog(t).feitos.length;
              if (c && ord(c.revisao) >= ord(t.revisao_minima)) return 'concluido';
              if (f) return 'andamento'; return c ? 'nova_revisao' : 'pendente'; };
            const linha = t => { const c = concl(t); return { id:t.id, codigo:t.codigo, titulo:t.titulo, resumo:t.resumo, categoria:t.categoria,
              carga_horaria_min:t.carga_horaria_min, revisao:t.revisao_atual, n_modulos:(pub(t)?.conteudo.modulos || []).length, obrigatorio:obrig(t),
              situacao:situ(t), feitos:prog(t).feitos.length, concluido_em:c?.concluido_em || null, certificado:c?.certificado || null,
              vence_em:null, publicado_em:pub(t)?.publicado_em }; };
            const fechar = t => { const mods = pub(t).conteudo.modulos, pr = prog(t);
              if (!mods.every(m => pr.feitos.includes(m.id))) return null;
              const c = concl(t); if (c && c.revisao === t.revisao_atual && pr.fechou) return c.certificado;
              const notas = mods.filter(m => m.verificacao).map(m => pr.respostas[m.id]?.melhor_nota || 0);
              const cert = 'CERT-' + Math.random().toString(16).slice(2, 6).toUpperCase() + '-' + Math.random().toString(16).slice(2, 6).toUpperCase();
              C.push({ id:'c' + (C.length + 9), certificado:cert, registro:4, treinamento_id:t.id, nome:'Ana Figueiredo', codigo:t.codigo, titulo:t.titulo,
                revisao:t.revisao_atual, carga_horaria_min:t.carga_horaria_min, nota: notas.length ? Math.round(notas.reduce((a, b) => a + b, 0) / notas.length) : null,
                modulos:mods.map(m => m.titulo), concluido_em:new Date().toISOString() });
              pr.fechou = true; return cert; };
            const porId = id => T.find(t => t.id === id);
            if (nome === 'treinamentos_meus' || nome === 'treinamentos_de') return { data: T.filter(t => t.status === 'publicado').map(linha), error:null };
            if (nome === 'treinamento_conteudo'){
              const t = T.find(x => x.codigo === String(args.p_codigo).toUpperCase());
              if (!t || !t.revisao_atual || t.status === 'arquivado') return { data:{ status:'nao_encontrado' }, error:null };
              const rv = pub(t), c = concl(t), pr = prog(t);
              const sem = JSON.parse(JSON.stringify(rv.conteudo.modulos)).map(m => { if (m.verificacao) m.verificacao.questoes.forEach(q => { delete q.explicacao; q.opcoes.forEach(o => delete o.correta); }); return m; });
              return ok({ treinamento:{ id:t.id, codigo:t.codigo, titulo:t.titulo, resumo:t.resumo, categoria:t.categoria, carga_horaria_min:t.carga_horaria_min,
                  nota_minima:t.nota_minima ?? 70, validade_meses:t.validade_meses, revisao:t.revisao_atual, revisao_minima:t.revisao_minima, situacao_treinamento:t.status,
                  responsavel:t.responsavel, responsavel_nome:'Ana Figueiredo', publicado_em:rv.publicado_em, notas_revisao:rv.notas },
                modulos:sem, feitos:[...pr.feitos], respostas:JSON.parse(JSON.stringify(pr.respostas)), situacao:situ(t), obrigatorio:obrig(t),
                conclusao: c ? { certificado:c.certificado, revisao:c.revisao, nota:c.nota, concluido_em:c.concluido_em, vence_em:null } : null });
            }
            if (nome === 'treinamento_concluir_modulo'){
              const t = porId(args.p_id), m = pub(t).conteudo.modulos.find(x => x.id === args.p_modulo);
              if (m.verificacao) return { data:{ status:'tem_verificacao' }, error:null };
              const pr = prog(t); if (!pr.feitos.includes(m.id)) pr.feitos.push(m.id);
              const cert = fechar(t);
              return ok({ feitos:[...pr.feitos], total:pub(t).conteudo.modulos.length, certificado:cert, situacao:situ(t) });
            }
            if (nome === 'treinamento_responder'){
              const t = porId(args.p_id), m = pub(t).conteudo.modulos.find(x => x.id === args.p_modulo), R2 = args.p_respostas || {};
              const erradas = [], gab = {};
              m.verificacao.questoes.forEach(q => {
                let certa;
                if (q.tipo === 'vf'){ const s = R2[q.id] || {}; certa = q.opcoes.every(o => s[o.id] === !!o.correta);
                  gab[q.id] = { vf:Object.fromEntries(q.opcoes.map(o => [o.id, !!o.correta])), explicacao:q.explicacao }; }
                else { const c = q.opcoes.filter(o => o.correta).map(o => o.id).sort(), s = [...new Set(R2[q.id] || [])].sort();
                  certa = c.length > 0 && c.join() === s.join(); gab[q.id] = { corretas:c, explicacao:q.explicacao }; }
                if (!certa) erradas.push(q.id);
              });
              const total = m.verificacao.questoes.length, acertos = total - erradas.length, nota = Math.round(100 * acertos / total), aprovado = nota >= 70;
              const pr = prog(t), ant = pr.respostas[m.id] || {};
              pr.respostas[m.id] = { tentativas:(ant.tentativas || 0) + 1, ultima_nota:nota, melhor_nota:Math.max(ant.melhor_nota || 0, nota), aprovado:ant.aprovado || aprovado };
              if (aprovado && !pr.feitos.includes(m.id)) pr.feitos.push(m.id);
              const cert = aprovado ? fechar(t) : null;
              return ok({ nota, acertos, total, nota_minima:70, aprovado, erradas, gabarito: aprovado ? gab : null, feitos:[...pr.feitos],
                total_modulos:pub(t).conteudo.modulos.length, certificado:cert, situacao:situ(t) });
            }
            if (nome === 'treinamento_recomecar'){ const t = porId(args.p_id); P[t.id + '@' + t.revisao_atual] = { feitos:[], respostas:{} }; return ok({ situacao:situ(t) }); }
            if (nome === 'treinamento_salvar'){
              const p = args.p || {};
              if (!p.id){
                if (!String(p.titulo || '').trim()) return { data:{ status:'invalido', campo:'titulo' }, error:null };
                const numero = p.numero ? +p.numero : Math.max(0, ...T.map(t => t.numero)) + 1;
                if (T.some(t => t.numero === numero)) return { data:{ status:'duplicado', campo:'numero' }, error:null };
                const t = { id:'tr' + numero, numero, codigo:'NRO-TRE-' + String(numero).padStart(3, '0'), titulo:p.titulo, resumo:p.resumo || null,
                  categoria:p.categoria || null, carga_horaria_min:p.carga_horaria_min ? +p.carga_horaria_min : null, nota_minima:null, validade_meses:null,
                  status:'rascunho', revisao_atual:null, revisao_minima:null, responsavel:4, criado_por:4, criado_em:new Date().toISOString(), atualizado_em:new Date().toISOString() };
                T.push(t);
                R.push({ id:'rv-' + t.id, treinamento_id:t.id, revisao:null, status:'rascunho', conteudo:p.conteudo || { modulos:[] }, notas:null, criado_em:t.criado_em, atualizado_em:t.criado_em });
                return ok({ id:t.id, codigo:t.codigo });
              }
              const t = porId(p.id);
              ['titulo','resumo','categoria','carga_horaria_min','nota_minima','validade_meses','responsavel'].forEach(k => { if (k in p) t[k] = p[k] === '' ? null : p[k]; });
              return ok({ id:t.id, codigo:t.codigo });
            }
            if (nome === 'treinamento_rascunho_salvar'){
              const t = porId(args.p_id); let r = R.find(x => x.treinamento_id === t.id && x.status === 'rascunho');
              if (!r){ r = { id:'rv-' + t.id + '-' + R.length, treinamento_id:t.id, revisao:null, status:'rascunho', conteudo:JSON.parse(JSON.stringify(pub(t)?.conteudo || { modulos:[] })),
                notas:null, criado_em:new Date().toISOString() }; R.push(r); }
              if (args.p_conteudo) r.conteudo = JSON.parse(JSON.stringify(args.p_conteudo));
              if (args.p_notas != null) r.notas = args.p_notas || null;
              r.atualizado_em = new Date().toISOString();
              return ok({ revisao_id:r.id, problemas:[] });
            }
            if (nome === 'treinamento_rascunho_descartar'){ const t = porId(args.p_id); const i = R.findIndex(x => x.treinamento_id === t.id && x.status === 'rascunho'); if (i >= 0) R.splice(i, 1); return ok({}); }
            if (nome === 'treinamento_publicar'){
              const t = porId(args.p_id), r = R.find(x => x.treinamento_id === t.id && x.status === 'rascunho');
              if (!r) return { data:{ status:'sem_rascunho' }, error:null };
              const l = letra(Math.max(ord(t.revisao_atual), ...R.filter(x => x.treinamento_id === t.id).map(x => ord(x.revisao))) + 1);
              const exige = !t.revisao_atual || !!args.p_exige_refazer;
              R.filter(x => x.treinamento_id === t.id && x.status === 'publicada').forEach(x => { x.status = 'substituida'; });
              Object.assign(r, { status:'publicada', revisao:l, exige_refazer:exige, notas:args.p_notas || r.notas, publicado_nome:'Ana Figueiredo', publicado_em:new Date().toISOString() });
              t.revisao_atual = l; t.status = 'publicado'; if (exige) t.revisao_minima = l;
              return ok({ revisao:l, exige_refazer:exige, avisados: exige ? 2 : 0 });
            }
            if (nome === 'treinamento_atribuir'){
              DADOS.treinamento_atribuicoes = DADOS.treinamento_atribuicoes.filter(a => a.treinamento_id !== args.p_id)
                .concat((args.p_lista || []).map((a, i) => ({ id:100 + i, treinamento_id:args.p_id, grupo_id:a.grupo_id, obrigatorio:a.obrigatorio })));
              return ok({ avisados:1, atribuicoes:(args.p_lista || []).length });
            }
            if (nome === 'treinamento_arquivar'){ const t = porId(args.p_id); t.status = args.p_arquivar ? 'arquivado' : 'publicado'; return ok({ situacao:t.status }); }
            if (nome === 'treinamento_excluir'){ const i = T.findIndex(t => t.id === args.p_id); const [t] = T.splice(i, 1); return ok({ codigo:t.codigo }); }
            if (nome === 'treinamento_acompanhamento'){
              const t = porId(args.p_id), a = linha(t), c = concl(t);
              return { data:[
                { registro:4, nome:'Ana Figueiredo', obrigatorio:a.obrigatorio, situacao:a.situacao, feitos:a.feitos, total:a.n_modulos,
                  concluido_em:c?.concluido_em || null, revisao:c?.revisao || null, nota:c?.nota ?? null, certificado:c?.certificado || null },
                { registro:11, nome:'Bruno Tavares', obrigatorio:false, situacao:'pendente', feitos:0, total:a.n_modulos, concluido_em:null, revisao:null, nota:null, certificado:null },
                { registro:17, nome:'Carla Mendonça', obrigatorio:true, situacao:'andamento', feitos:1, total:a.n_modulos, concluido_em:null, revisao:null, nota:null, certificado:null }], error:null };
            }
            if (nome === 'treinamento_certificado'){
              const c = C.find(x => x.certificado === String(args.p_codigo).toUpperCase());
              return c ? ok({ ...c, modulos:c.modulos, em_dia:true, vence_em:null, revisao_atual:porId(c.treinamento_id)?.revisao_atual }) : { data:{ status:'nao_encontrado' }, error:null };
            }
            return ok({});
          }
          /* ---- v25: as declarações e os eventos ----
             As mesmas regras do banco, no tamanho do teste: quem vê, quem
             mexe, quem aprova (nunca quem mandou, uma vez por versão), e a
             aprovação que basta emite uma declaração por participante. */
          if (/^(doc_vinculo|doc_emitid|doc_validar|evento_ext|eventos_ext)/.test(nome)){
            (window.__rpcs ||= []).push({ nome, p: args?.p ?? args });
            const ok = o => ({ data:{ status:'ok', ...(o || {}) }, error:null });
            const st = (s, o) => ({ data:{ status:s, ...(o || {}) }, error:null });
            const eu = DADOS.perfis[0].registro, papel = DADOS.perfis[0].papel;
            const gestao = ['admin','pessoal'].includes(papel);
            const cfgE = DADOS.eventos_ext_config[0], cfgD = DADOS.doc_emissao_config[0];
            const gruposDe = reg => { const m = DADOS.membros.find(x => x.registro === reg), ids = new Set();
              (m?.grupos || []).forEach(n => { let g = DADOS.grupos.find(x => x.nome === n);
                while (g && !ids.has(g.id)){ ids.add(g.id); g = DADOS.grupos.find(x => x.id === g.pai_id); } });
              return ids; };
            const aprova = () => papel === 'admin' || (cfgE.grupos_aprovadores || []).some(id => gruposDe(eu).has(id));
            const aprovadores = () => DADOS.membros.filter(m => ['Ativo','Em pausa / avaliação','Sob demanda'].includes(m.status)
              && (cfgE.grupos_aprovadores || []).some(id => gruposDe(m.registro).has(id))).map(m => m.registro);
            const gere = e => e.criado_por === eu || gestao;
            const parts = e => DADOS.eventos_ext_participantes.filter(p => p.missao_id === e.id).sort((a, b) => a.ordem - b.ordem);
            const vale = e => new Set(DADOS.eventos_ext_aprovacoes.filter(a => a.missao_id === e.id && a.versao === e.versao
              && a.decisao === 'aprovada').map(a => a.registro)).size;
            const jaAprovei = e => DADOS.eventos_ext_aprovacoes.some(a => a.missao_id === e.id && a.versao === e.versao
              && a.registro === eu && a.decisao === 'aprovada');
            const ve = e => (e.status === 'aprovado' && eu != null) || gestao || e.criado_por === eu
              || parts(e).some(p => p.registro === eu) || (['aprovacao','aprovado'].includes(e.status) && aprova());
            const veEmails = e => gestao || aprova() || e.criado_por === eu;
            const hist = (e, acao, detalhe) => DADOS.eventos_ext_historico.push({ missao_id:e.id, nome:'Ana Figueiredo', acao,
              detalhe: detalhe ?? null, criado_em:new Date().toISOString() });
            const porCod = c => DADOS.doc_emitidos.find(d => d.codigo === String(c || '').toUpperCase().replace(/[^0-9A-Z]/g, '')
              .replace(/O/g, '0').replace(/[IL]/g, '1').replace(/^(.{4})(.{4})(.{4})$/, '$1-$2-$3'));
            const json = (d, pub) => ({ codigo:d.codigo, tipo:d.tipo, documento:d.documento, revisao:d.revisao, titulo:d.titulo,
              emissor:d.emissor, titular:d.titular, registro: pub ? null : d.registro, emitido_em:d.emitido_em,
              emitido_nome: pub ? null : d.emitido_nome, controle:d.controle, situacao: d.revogado_em ? 'revogado' : 'autentico',
              revogado_em:d.revogado_em, revogado_motivo:d.revogado_motivo, consultas: pub ? null : d.consultas,
              consultado_em: pub ? null : d.consultado_em, url_validacao:cfgD.url_validacao, segunda_via: d.tipo === 'participacao',
              dados: pub && d.tipo === 'vinculo' ? { ...d.dados, cpf: d.dados.cpf ? '***.' + d.dados.cpf.replace(/\D/g, '').slice(3, 6) + '.'
                + d.dados.cpf.replace(/\D/g, '').slice(6, 9) + '-**' : null } : d.dados });
            const ALFA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
            const novoCod = () => { let s = ''; for (let i = 0; i < 12; i++) s += ALFA[Math.floor(Math.random() * 32)];
              return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`; };
            const emitir = (tipo, documento, revisao, titulo, registro, titular, dados, e, pt) => {
              const d = { codigo:novoCod(), tipo, documento, revisao, titulo, emissor:'Diretoria', registro, titular,
                missao_id:e?.id || null, participante_id:pt?.id || null, dados,
                controle: Math.floor(Math.random() * 0xFFFFFFFF).toString(16).toUpperCase().padStart(8, '0'),
                emitido_em:new Date().toISOString(), emitido_por:eu, emitido_nome:'Ana Figueiredo',
                revogado_em:null, revogado_nome:null, revogado_motivo:null, consultas:0, consultado_em:null };
              DADOS.doc_emitidos.push(d); return d; };
            const vinculo = reg => { const m = DADOS.membros.find(x => x.registro === reg); if (!m) return null;
              const cpf = (DADOS.dados_pessoais.find(x => x.registro === reg) || {}).cpf || null;
              const vig = !['Desligado','Egresso'].includes(m.status || 'Ativo');
              return { nome:m.nome, cpf, cargo:m.cargo || null, departamento:m.departamento || null, status:m.status, vigente:vig,
                desde:m.data_ingresso || null, ate: vig ? null : (m.data_desligamento || null), cidade:cfgD.cidade, data:dvData(0),
                texto_instituicao:cfgD.texto_instituicao,
                treinamentos: DADOS.treinamento_conclusoes.filter(c => c.registro === reg).map(c => ({ codigo:c.codigo, titulo:c.titulo,
                  revisao:c.revisao, carga_horaria_min:c.carga_horaria_min, concluido_em:String(c.concluido_em).slice(0, 10), certificado:c.certificado })),
                eventos: DADOS.eventos_ext_participantes.filter(p => p.registro === reg)
                  .map(p => [p, DADOS.eventos_ext.find(e => e.id === p.missao_id)]).filter(([, e]) => e?.status === 'aprovado')
                  .map(([p, e]) => ({ codigo:e.codigo, nome:e.nome, data_inicio:e.data_inicio, data_fim:e.data_fim, local:e.local,
                    modalidade:e.modalidade, papel:p.papel, horas:p.horas ?? e.horas })) }; };
            const podeVinculo = reg => reg != null && (reg === eu || gestao);

            if (nome === 'doc_validar'){
              const d = porCod(args.p_codigo);
              if (!/^[0-9A-Z]{12}$/.test(String(args.p_codigo || '').toUpperCase().replace(/[^0-9A-Z]/g, ''))) return st('invalido');
              if (!d) return st('nao_encontrado', { codigo:args.p_codigo });
              d.consultas++; d.consultado_em = new Date().toISOString();
              return ok(json(d, true));
            }
            if (nome === 'doc_vinculo_previa'){
              const reg = args?.p_registro ?? eu;
              if (reg == null) return st('sem_registro');
              if (!podeVinculo(reg)) return st('sem_permissao');
              const d = vinculo(reg); if (!d) return st('nao_encontrado');
              return ok({ registro:reg, dados:d, faltam:['cpf','cargo','desde'].filter(k => !d[k]), documento:'NRO-DIR-004-' + reg,
                revisao:'B', emissor:'Diretoria', titulo:'Declaração de vínculo', url_validacao:cfgD.url_validacao });
            }
            if (nome === 'doc_vinculo_emitir'){
              const reg = args?.p_registro ?? eu;
              if (reg == null) return st('sem_registro');
              if (!podeVinculo(reg)) return st('sem_permissao');
              const dd = vinculo(reg); if (!dd) return st('nao_encontrado');
              return ok(json(emitir('vinculo', 'NRO-DIR-004-' + reg, 'B', 'Declaração de vínculo', reg, dd.nome, dd), false));
            }
            if (nome === 'doc_emitidos_de'){
              const reg = args?.p_registro ?? eu;
              if (!podeVinculo(reg)) return { data:[], error:null };
              return { data: DADOS.doc_emitidos.filter(d => d.registro === reg).sort((a, b) => String(b.emitido_em).localeCompare(a.emitido_em))
                .map(d => ({ codigo:d.codigo, tipo:d.tipo, documento:d.documento, revisao:d.revisao, titulo:d.titulo, titular:d.titular,
                  emitido_em:d.emitido_em, emitido_nome:d.emitido_nome, revogado_em:d.revogado_em, revogado_motivo:d.revogado_motivo,
                  consultas:d.consultas, consultado_em:d.consultado_em,
                  evento_codigo: DADOS.eventos_ext.find(e => e.id === d.missao_id)?.codigo || null })), error:null };
            }
            if (nome === 'doc_emitido_ler'){
              const d = porCod(args.p_codigo), e = d && DADOS.eventos_ext.find(x => x.id === d.missao_id);
              if (!d || !(d.registro === eu || d.emitido_por === eu || gestao || (d.tipo === 'participacao' && e && veEmails(e))))
                return st('nao_encontrado');
              return ok(json(d, false));
            }
            if (nome === 'doc_emitido_revogar'){
              const d = porCod(args.p_codigo);
              if (!d) return st('nao_encontrado');
              if (!(gestao || (d.tipo === 'vinculo' && d.registro === eu))) return st('sem_permissao');
              if (d.revogado_em) return st('ja_revogado');
              if (!String(args.p_motivo || '').trim()) return st('invalido', { campo:'motivo' });
              Object.assign(d, { revogado_em:new Date().toISOString(), revogado_nome:'Ana Figueiredo', revogado_motivo:args.p_motivo.trim() });
              return ok();
            }
            if (nome === 'eventos_ext_pendentes')
              return { data: aprova() && eu != null ? DADOS.eventos_ext.filter(e => e.status === 'aprovacao' && e.enviado_por !== eu && !jaAprovei(e)).length : 0, error:null };
            if (nome === 'eventos_ext_lista'){
              if (eu == null && !gestao) return { data:[], error:null };
              return { data: DADOS.eventos_ext.filter(ve).sort((a, b) => String(b.data_fim || b.data_inicio).localeCompare(a.data_fim || a.data_inicio) || b.numero - a.numero)
                .map(e => ({ id:e.id, codigo:e.codigo, numero:e.numero, nome:e.nome, modalidade:e.modalidade, local:e.local, data_inicio:e.data_inicio,
                  data_fim:e.data_fim, horas:e.horas, status:e.status, versao:e.versao, criado_por:e.criado_por, criado_nome:e.criado_nome,
                  enviado_em:e.enviado_em, aprovado_em:e.aprovado_em, motivo:e.motivo, participantes:parts(e).length,
                  nomes:parts(e).slice(0, 6).map(p => p.nome), aprovacoes:vale(e), aprovacoes_minimas:cfgE.aprovacoes_minimas,
                  eu_participo:parts(e).some(p => p.registro === eu), minha_declaracao:parts(e).find(p => p.registro === eu)?.declaracao || null,
                  posso_aprovar: aprova() && e.status === 'aprovacao' && e.enviado_por !== eu && !jaAprovei(e), ja_aprovei:jaAprovei(e) })), error:null };
            }
            if (nome === 'evento_ext_ler'){
              const c = String(args.p_codigo || '').trim().toUpperCase();
              const e = DADOS.eventos_ext.find(x => x.codigo === c || x.id === args.p_codigo);
              if (!e || !ve(e)) return st('nao_encontrado');
              const vm = veEmails(e), g = gere(e);
              return ok({ evento:{ ...e },
                participantes: parts(e).map(p => { const env = DADOS.doc_envios.filter(v => v.codigo === p.declaracao).slice(-1)[0];
                  return { id:p.id, registro:p.registro, nome:p.nome, email: vm || p.registro === eu ? p.email : null, papel:p.papel, horas:p.horas,
                    declaracao: vm || p.registro === eu ? p.declaracao : null, enviado_em: vm ? env?.enviado_em || null : null,
                    envio_erro: vm ? env?.erro || null : null }; }),
                aprovacoes: DADOS.eventos_ext_aprovacoes.filter(a => a.missao_id === e.id),
                historico: DADOS.eventos_ext_historico.filter(h => h.missao_id === e.id),
                aprovacoes_validas:vale(e), aprovacoes_minimas:cfgE.aprovacoes_minimas,
                pode:{ editar: g && ['rascunho','aprovacao'].includes(e.status), enviar: g && e.status === 'rascunho' && eu != null,
                  cancelar: g && ['rascunho','aprovacao'].includes(e.status),
                  aprovar: aprova() && e.status === 'aprovacao' && e.enviado_por !== eu && eu != null && !jaAprovei(e),
                  reabrir: (aprova() || gestao) && e.status === 'aprovado', emails:vm, declaracoes:vm } });
            }
            if (nome === 'evento_ext_salvar'){
              const p = args?.p || {};
              let e = p.id ? DADOS.eventos_ext.find(x => x.id === p.id) : null;
              if (p.id && !e) return st('nao_encontrado');
              if (e && !gere(e)) return st('sem_permissao');
              if (e && !['rascunho','aprovacao'].includes(e.status)) return st('fechado');
              const inv = o => st('invalido', o);
              const nm = String(p.nome || '').trim();
              if (nm.length < 3 || nm.length > 200) return inv({ campo:'nome' });
              if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data_inicio || '')) return inv({ campo:'data_inicio' });
              if (p.data_fim && p.data_fim < p.data_inicio) return inv({ campo:'data_fim' });
              const fim = p.data_fim && p.data_fim !== p.data_inicio ? p.data_fim : null;
              if (p.hora_inicio && p.hora_fim && !fim && p.hora_fim <= p.hora_inicio) return inv({ campo:'hora_fim' });
              const h = Number(p.horas); if (!(h > 0 && h <= 9999)) return inv({ campo:'horas' });
              const mod = p.modalidade || 'presencial';
              if (mod !== 'online' && !String(p.local || '').trim()) return inv({ campo:'local' });
              const ps = p.participantes || []; if (!ps.length) return inv({ campo:'participantes' });
              const vistos = new Set();
              for (let i = 0; i < ps.length; i++){ const x = ps[i], linha = i + 1;
                let chave;
                if (x.registro != null){ if (!DADOS.membros.some(m => m.registro === x.registro)) return inv({ campo:'participantes', linha, motivo:'membro' }); chave = 'r' + x.registro; }
                else { if (String(x.nome || '').trim().length < 2) return inv({ campo:'participantes', linha, motivo:'nome' });
                  if (!/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]{2,}$/.test(String(x.email || '').trim().toLowerCase())) return inv({ campo:'participantes', linha, motivo:'email' });
                  chave = 'e' + String(x.email).trim().toLowerCase(); }
                if (vistos.has(chave)) return inv({ campo:'participantes', linha, motivo:'repetido' }); vistos.add(chave);
                if (x.horas !== '' && x.horas != null && !(Number(x.horas) > 0)) return inv({ campo:'participantes', linha, motivo:'horas' }); }
              let nova = false;
              if (!e){ const numero = Math.max(0, ...DADOS.eventos_ext.map(x => x.numero)) + 1;
                e = { id:'evn' + numero, numero, codigo:'EXT-' + numero, status:'rascunho', versao:1, criado_por:eu, criado_nome:'Ana Figueiredo',
                  criado_em:new Date().toISOString(), enviado_por:null, enviado_em:null, aprovado_em:null, motivo:null };
                DADOS.eventos_ext.push(e); hist(e, 'criou'); }
              else { nova = e.status === 'aprovacao'; if (nova) e.versao++; hist(e, 'editou', nova ? `Versão ${e.versao} — as aprovações recomeçam` : null); }
              Object.assign(e, { nome:nm, descricao:String(p.descricao || '').trim() || null, modalidade:mod, local:String(p.local || '').trim() || null,
                data_inicio:p.data_inicio, data_fim:fim, hora_inicio:p.hora_inicio || null, hora_fim:p.hora_fim || null, horas:Math.round(h * 100) / 100 });
              DADOS.eventos_ext_participantes = DADOS.eventos_ext_participantes.filter(x => x.missao_id !== e.id).concat(ps.map((x, i) => ({
                id:`${e.id}-p${i + 1}-${Date.now()}`, missao_id:e.id, registro:x.registro ?? null,
                nome: x.registro != null ? DADOS.membros.find(m => m.registro === x.registro).nome : String(x.nome).trim(),
                email: x.registro != null ? null : String(x.email).trim().toLowerCase(), papel:String(x.papel || '').trim() || null,
                horas: x.horas === '' || x.horas == null ? null : Number(x.horas), ordem:i + 1, declaracao:null })));
              return ok({ id:e.id, codigo:e.codigo, versao:e.versao, situacao:e.status });
            }
            if (nome === 'evento_ext_enviar'){
              const e = DADOS.eventos_ext.find(x => x.id === args.p_id);
              if (eu == null) return st('sem_registro');
              if (!e) return st('nao_encontrado');
              if (!gere(e)) return st('sem_permissao');
              if (e.status === 'aprovacao') return st('ja_enviado');
              if (e.status !== 'rascunho') return st('fechado');
              if ((e.data_fim || e.data_inicio) > dvData(0)) return st('futuro');
              Object.assign(e, { status:'aprovacao', enviado_por:eu, enviado_em:new Date().toISOString(), motivo:null });
              hist(e, 'enviou', 'Versão ' + e.versao);
              return ok({ situacao:'aprovacao', aprovadores: aprovadores().filter(r => r !== eu).length });
            }
            if (nome === 'evento_ext_decidir'){
              const p = args?.p || {}, e = DADOS.eventos_ext.find(x => x.id === p.id);
              if (eu == null) return st('sem_registro');
              if (!aprova()) return st('sem_permissao');
              if (p.decisao === 'devolver' && !String(p.parecer || '').trim()) return st('invalido', { campo:'parecer' });
              if (!e) return st('nao_encontrado');
              if (e.status !== 'aprovacao') return st('fora_de_aprovacao');
              if (e.enviado_por === eu) return st('propria');
              if (jaAprovei(e)) return st('ja_aprovou');
              DADOS.eventos_ext_aprovacoes.push({ missao_id:e.id, versao:e.versao, registro:eu, nome:'Ana Figueiredo',
                decisao: p.decisao === 'aprovar' ? 'aprovada' : 'devolvida', parecer: String(p.parecer || '').trim() || null, criado_em:new Date().toISOString() });
              if (p.decisao === 'devolver'){ Object.assign(e, { status:'rascunho', motivo:p.parecer.trim() }); hist(e, 'devolveu', p.parecer.trim());
                return ok({ situacao:'rascunho' }); }
              const n = vale(e), min = cfgE.aprovacoes_minimas;
              hist(e, 'aprovou', `Versão ${e.versao} · ${n} de ${min}`);
              if (n < min) return ok({ situacao:'aprovacao', aprovacoes:n, faltam:min - n });
              Object.assign(e, { status:'aprovado', aprovado_em:new Date().toISOString() });
              const ev = { codigo:e.codigo, nome:e.nome, descricao:e.descricao, modalidade:e.modalidade, local:e.local, data_inicio:e.data_inicio,
                data_fim:e.data_fim, hora_inicio:e.hora_inicio, hora_fim:e.hora_fim };
              const ps = parts(e);
              ps.forEach(pt => { const d = emitir('participacao', 'NRO-DIR-006-' + e.numero, 'A', 'Declaração de participação', pt.registro, pt.nome,
                  { nome:pt.nome, membro:pt.registro != null, papel:pt.papel, horas:pt.horas ?? e.horas, evento:ev, cidade:cfgD.cidade, data:dvData(0),
                    texto_instituicao:cfgD.texto_instituicao }, e, pt);
                pt.declaracao = d.codigo;
                DADOS.doc_envios.push({ id:DADOS.doc_envios.length + 1, codigo:d.codigo, enviado_em:null, tentativas:0, erro:null }); });
              hist(e, 'emitiu', `${ps.length} ${ps.length === 1 ? 'declaração' : 'declarações'} de participação`);
              return ok({ situacao:'aprovado', aprovacoes:n, declaracoes:ps.length });
            }
            if (nome === 'evento_ext_cancelar'){
              const e = DADOS.eventos_ext.find(x => x.id === args.p_id);
              if (!e) return st('nao_encontrado');
              if (!gere(e)) return st('sem_permissao');
              if (!['rascunho','aprovacao'].includes(e.status)) return st('fechado');
              if (!String(args.p_motivo || '').trim()) return st('invalido', { campo:'motivo' });
              Object.assign(e, { status:'cancelado', motivo:args.p_motivo.trim() }); hist(e, 'cancelou', e.motivo);
              return ok({ situacao:'cancelado' });
            }
            if (nome === 'evento_ext_reabrir'){
              if (!(gestao || aprova())) return st('sem_permissao');
              const e = DADOS.eventos_ext.find(x => x.id === args.p_id);
              if (!e) return st('nao_encontrado');
              if (e.status !== 'aprovado') return st('nao_aprovado');
              if (!String(args.p_motivo || '').trim()) return st('invalido', { campo:'motivo' });
              let n = 0;
              DADOS.doc_emitidos.filter(d => d.missao_id === e.id && !d.revogado_em).forEach(d => { n++;
                Object.assign(d, { revogado_em:new Date().toISOString(), revogado_nome:'Ana Figueiredo', revogado_motivo:`${e.codigo} reaberto para correção: ${args.p_motivo.trim()}` }); });
              parts(e).forEach(pt => { pt.declaracao = null; });
              Object.assign(e, { status:'rascunho', versao:e.versao + 1, aprovado_em:null, motivo:args.p_motivo.trim() });
              hist(e, 'reabriu', `${args.p_motivo.trim()} · ${n} ${n === 1 ? 'declaração revogada' : 'declarações revogadas'}`);
              return ok({ situacao:'rascunho', revogadas:n });
            }
            if (nome === 'evento_ext_reenviar'){
              const pt = DADOS.eventos_ext_participantes.find(x => x.id === args.p_participante);
              const e = pt && DADOS.eventos_ext.find(x => x.id === pt.missao_id);
              if (!pt) return st('nao_encontrado');
              if (!veEmails(e)) return st('sem_permissao');
              if (e.status !== 'aprovado' || !pt.declaracao) return st('nao_aprovado');
              const env = DADOS.doc_envios.filter(v => v.codigo === pt.declaracao).slice(-1)[0];
              if (env && !env.enviado_em && env.tentativas < 5) return st('na_fila');
              DADOS.doc_envios.push({ id:DADOS.doc_envios.length + 1, codigo:pt.declaracao, enviado_em:null, tentativas:0, erro:null });
              hist(e, 'reenviou', 'E-mail da declaração de ' + pt.nome);
              return ok();
            }
            return ok();
          }
          /* ---- v27: o cofre ----
             A regra de quem usa e quem mantém é a do banco; o código de
             duas etapas é calculado de verdade (RFC 6238), com o crypto
             do navegador. Cada segredo que sai entra em DADOS.cofre_log. */
          if (nome.startsWith('cofre_')){
            (window.__rpcs ||= []).push({ nome, p: args?.p ?? args });
            const ok = o => ({ data:{ status:'ok', ...(o || {}) }, error:null });
            const st = (s, o) => ({ data:{ status:s, ...(o || {}) }, error:null });
            const eu = DADOS.perfis[0].registro, papel = DADOS.perfis[0].papel;
            const cfg = DADOS.cofre_config[0], C = DADOS.cofre_credenciais;
            const gruposDe = reg => { const m = DADOS.membros.find(x => x.registro === reg), ids = new Set();
              (m?.grupos || []).forEach(n => { let g = DADOS.grupos.find(x => x.nome === n);
                while (g && !ids.has(g.id)){ ids.add(g.id); g = DADOS.grupos.find(x => x.id === g.pai_id); } });
              return ids; };
            const gestor = papel === 'admin' || (cfg.grupos_gestores || []).some(id => gruposDe(eu).has(id));
            const via = c => gestor ? 'gestao' : !c.ativo || eu == null ? null : c.responsaveis.includes(eu) ? 'responsavel'
              : c.grupos.some(id => gruposDe(eu).has(id)) ? 'grupo'
              : DADOS.acessos_concedidos.some(a => a.registro === eu && a.item_id === c.item_id && a.ativo) ? 'acesso' : null;
            const mantem = c => gestor || (c.ativo && c.responsaveis.includes(eu));
            const dia = 86400000;
            const vence = c => { const d = c.rotacao_dias ?? cfg.rotacao_padrao_dias;
              return !c.senha || !d ? null : new Date(new Date(c.trocada_em || c.criado_em).getTime() + d * dia).toISOString(); };
            const sit = c => !c.ativo ? 'desativada' : !c.senha ? 'sem_senha' : c.exposta ? 'exposta' : !vence(c) ? 'sem_troca'
              : new Date(vence(c)) < new Date() ? 'vencida' : new Date(vence(c)) < new Date(Date.now() + cfg.aviso_dias * dia) ? 'vence_logo' : 'em_dia';
            const item = c => DADOS.itens_de_acesso.find(i => i.id === c.item_id) || {};
            const nomeC = c => (item(c).nome || 'Conta') + (c.rotulo ? ' — ' + c.rotulo : '');
            const log = (c, acao, detalhe) => DADOS.cofre_log.push({ id:DADOS.cofre_log.length + 1, credencial_id:c.id, conta:nomeC(c),
              registro:eu, nome:'Ana Figueiredo', acao, detalhe: detalhe ?? null, criado_em:new Date().toISOString() });
            const porId = id => C.find(c => c.id === id);
            if (nome === 'cofre_gestor') return { data:gestor, error:null };
            if (nome === 'cofre_lembretes') return { data:0, error:null };
            if (nome === 'cofre_pendencias')
              return { data: C.filter(c => c.ativo && ['vencida','vence_logo','exposta'].includes(sit(c))
                && (c.responsaveis.includes(eu) || (!c.responsaveis.length && gestor))).length, error:null };
            if (nome === 'cofre_lista')
              return { data: C.filter(via).map(c => ({ id:c.id, item_id:c.item_id, item_nome:item(c).nome, item_categoria:item(c).categoria,
                rotulo:c.rotulo, url:c.url, usuario:c.usuario, tem_senha:!!c.senha,
                tem_anterior: !!c.anterior && new Date(c.anterior_ate) > new Date(), anterior_ate:c.anterior_ate,
                tem_totp:!!c.totp, totp_digitos:c.totp_digitos, totp_periodo:c.totp_periodo, tem_notas:!!c.notas, instrucoes:c.instrucoes,
                grupos:c.grupos, responsaveis:c.responsaveis,
                responsaveis_nomes: DADOS.membros.filter(m => c.responsaveis.includes(m.registro)).map(m => m.nome).sort(),
                rotacao_dias: c.rotacao_dias ?? cfg.rotacao_padrao_dias, rotacao_padrao: c.rotacao_dias == null,
                trocada_em:c.trocada_em, trocada_nome:c.trocada_nome, vence_em:vence(c), situacao:sit(c), via:via(c), mantem:mantem(c),
                ativo:c.ativo, criado_em:c.criado_em,
                ultimo_uso: DADOS.cofre_log.filter(l => l.credencial_id === c.id && /^(viu_senha|copiou_senha|codigo)$/.test(l.acao))
                  .map(l => l.criado_em).sort().slice(-1)[0] || null })), error:null };
            if (nome === 'cofre_revelar'){
              if (!['senha','anterior','notas'].includes(args.p_campo) || !['ver','copiar'].includes(args.p_acao)) return st('invalido');
              const c = porId(args.p_id); if (!c || !via(c)) return st('nao_encontrado');
              if (args.p_campo === 'anterior'){ if (!mantem(c)) return st('sem_permissao');
                if (!c.anterior || new Date(c.anterior_ate) <= new Date()) return st('vazio'); }
              const v = args.p_campo === 'senha' ? c.senha : args.p_campo === 'anterior' ? c.anterior : c.notas;
              if (!v) return st('vazio');
              log(c, (args.p_acao === 'ver' ? 'viu_' : 'copiou_') + args.p_campo);
              return ok({ valor:v });
            }
            if (nome === 'cofre_codigo'){
              const c = porId(args.p_id); if (!c || !via(c)) return st('nao_encontrado');
              if (!c.totp) return st('sem_totp');
              const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', b = []; let buf = 0, bits = 0;
              for (const ch of c.totp.toUpperCase()){ buf = (buf << 5) | A.indexOf(ch); bits += 5;
                if (bits >= 8){ bits -= 8; b.push((buf >>> bits) & 255); buf &= (1 << bits) - 1; } }
              const agora = Math.floor(Date.now() / 1000), t = Math.floor(agora / c.totp_periodo);
              const msg = new ArrayBuffer(8), dv = new DataView(msg); dv.setUint32(0, Math.floor(t / 0x100000000)); dv.setUint32(4, t >>> 0);
              const k = await crypto.subtle.importKey('raw', new Uint8Array(b), { name:'HMAC', hash:'SHA-1' }, false, ['sign']);
              const h = new Uint8Array(await crypto.subtle.sign('HMAC', k, msg)), o = h[h.length - 1] & 15;
              const bin = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
              log(c, 'codigo');
              return ok({ codigo:String(bin % 10 ** c.totp_digitos).padStart(c.totp_digitos, '0'),
                restante: c.totp_periodo - agora % c.totp_periodo, periodo:c.totp_periodo, digitos:c.totp_digitos });
            }
            if (nome === 'cofre_salvar'){
              const p = args?.p || {}; let c = p.id ? porId(p.id) : null;
              const inv = campo => st('invalido', { campo });
              if (!p.id){ if (!gestor) return st('sem_permissao'); if (!DADOS.itens_de_acesso.some(i => i.id === p.item_id)) return inv('item_id'); }
              else { if (!c) return st('nao_encontrado'); if (!mantem(c)) return st('sem_permissao');
                if (!gestor && ['grupos','responsaveis','rotacao_dias','item_id','ativo'].some(k => k in p)) return st('sem_permissao', { campo:'gestao' }); }
              if (p.url && !/^https?:\/\/\S+$/i.test(p.url)) return inv('url');
              if ('senha' in p && (!p.senha || p.senha.length > 500)) return inv('senha');
              if ('senha' in p && p.id) return st('invalido', { campo:'senha', motivo:'use cofre_trocar_senha' });
              if (p.totp && (!/^[A-Z2-7]{16,}$/.test(String(p.totp.segredo || '')) || ![6, 7, 8].includes(p.totp.digitos))) return inv('totp');
              const mud = [];
              if (!c){ c = { id:`c0f00000-0000-4000-8000-${String(C.length + 1).padStart(12, '0')}`, item_id:p.item_id, senha:null, anterior:null,
                anterior_ate:null, totp:null, totp_digitos:6, totp_periodo:30, totp_algoritmo:'SHA1', notas:null, grupos:[], responsaveis:[],
                rotacao_dias:null, trocada_em:null, trocada_nome:null, ativo:true, criado_em:new Date().toISOString() };
                C.push(c); }
              else {
                if ('usuario' in p && (p.usuario || null) !== c.usuario) mud.push('usuário');
                if ('rotacao_dias' in p && p.rotacao_dias !== c.rotacao_dias) mud.push('prazo de troca');
                if ('ativo' in p && p.ativo !== c.ativo) mud.push(p.ativo ? 'reativada' : 'desativada');
              }
              ['rotulo','url','usuario','instrucoes'].forEach(k => { if (k in p) c[k] = String(p[k] || '').trim() || null; });
              ['grupos','responsaveis','rotacao_dias','ativo','item_id'].forEach(k => { if (k in p) c[k] = p[k]; });
              if (p.senha){ c.senha = p.senha; c.trocada_em = new Date().toISOString(); c.trocada_nome = 'Ana Figueiredo'; }
              if (p.totp){ c.totp = p.totp.segredo; c.totp_digitos = p.totp.digitos; c.totp_periodo = p.totp.periodo; c.totp_algoritmo = p.totp.algoritmo;
                if (p.id) mud.push('código de duas etapas'); }
              else if ('totp' in p && p.totp === null && c.totp){ c.totp = null; mud.push('código de duas etapas retirado'); }
              if ('notas' in p){ if (!String(p.notas).trim()){ if (c.notas){ c.notas = null; mud.push('notas retiradas'); } }
                else { c.notas = p.notas; if (p.id) mud.push('notas'); } }
              log(c, p.id ? 'editou' : 'criou', p.id ? mud.join(', ') || null : null);
              return ok({ id:c.id });
            }
            if (nome === 'cofre_trocar_senha'){
              const c = porId(args.p_id); if (!c) return st('nao_encontrado');
              if (!mantem(c)) return st('sem_permissao');
              if (!args.p_nova) return st('invalido', { campo:'senha' });
              if (c.senha === args.p_nova) return st('invalido', { campo:'senha', motivo:'igual' });
              if (c.senha && cfg.anterior_dias){ c.anterior = c.senha; c.anterior_ate = new Date(Date.now() + cfg.anterior_dias * dia).toISOString(); }
              Object.assign(c, { senha:args.p_nova, trocada_em:new Date().toISOString(), trocada_nome:'Ana Figueiredo', exposta:false });
              log(c, 'trocou');
              return ok({ vence_em:vence(c) });
            }
            if (nome === 'cofre_excluir'){
              if (!gestor) return st('sem_permissao');
              const i = C.findIndex(c => c.id === args.p_id); if (i < 0) return st('nao_encontrado');
              log(C[i], 'excluiu'); C.splice(i, 1);
              return ok();
            }
            if (nome === 'cofre_log_ler'){
              const c = args.p_id ? porId(args.p_id) : null;
              if (args.p_id ? !c || !mantem(c) : !gestor) return { data:[], error:null };
              return { data: DADOS.cofre_log.filter(l => !args.p_id || l.credencial_id === args.p_id).slice().reverse()
                .slice(0, args.p_limite || 200), error:null };
            }
            return ok();
          }
          /* ---- v28: a agenda ---- */
          const agReg = () => DADOS.perfis[0].registro, agGestor = () => ['admin','pessoal'].includes(DADOS.perfis[0].papel);
          const agVe = e => e.visibilidade === 'equipe' || agGestor() || e.owner_registro === agReg()
            || DADOS.evento_participantes.some(p => p.missao_id === e.id && p.registro === agReg());
          if (nome === 'agenda_manter_series') return { data:0, error:null };
          if (nome === 'agenda_itens'){
            (window.__rpcs ||= []).push({ nome, p:args });
            const de = args.p_de, ate = args.p_ate, eu = agReg();
            const evs = DADOS.eventos.filter(e => e.status !== 'Cancelado' && e.data <= ate && (e.data_fim || e.data) >= de && agVe(e)).map(e => {
              const ps = DADOS.evento_participantes.filter(p => p.missao_id === e.id), meu = ps.find(p => p.registro === eu);
              const pd = DADOS.agenda_predefinidos.find(x => x.id === e.predefinido_id);
              return { id:'ev:' + e.id, origem:'evento', ref:e.id, tipo:e.tipo, titulo:e.titulo, cor:e.cor || pd?.cor || '#2DD4BF',
                data_inicio:e.data, data_fim:e.data_fim || e.data, hora_inicio:e.hora_inicio, hora_fim:e.hora_fim, dia_inteiro:!e.hora_inicio,
                local:DADOS.espacos.find(x => x.id === e.espaco_id)?.nome || e.local, meet_url:e.meet_url, pauta:e.pauta, numero:e.numero,
                serie_id:e.serie_id, recorrencia:e.recorrencia, registro:e.owner_registro, sou_dono:e.owner_registro === eu,
                sou_convidado:!!meu, minha_resposta:meu?.resposta || null, convidados:ps.length, confirmados:ps.filter(p => p.resposta === 'vou').length,
                visibilidade:e.visibilidade };
            });
            const mks = [...DADOS.calendario_itens, ...((window.__teste || {}).calendario || [])].filter(c => c.data_inicio <= ate && (c.data_fim || c.data_inicio) >= de).map(c => ({
              id:'mk:' + c.id, origem:'marco', ref:c.id, tipo:c.tipo, titulo:c.titulo, cor:{ feriado:'#F1806F', facultativo:'#F1806F', emenda:'#8E8E93', equipe:'#CEDC00', reuniao_geral:'#CEDC00', ufmg:'#7FA7F2', evento:'#A78BFA' }[c.tipo] || '#F5C36A', data_inicio:c.data_inicio,
              data_fim:c.data_fim || c.data_inicio, hora_inicio:null, hora_fim:null, dia_inteiro:true, pauta:c.observacao, registro:c.registro,
              sou_dono:c.registro === eu, recorrencia:'Única', visibilidade:'equipe' }));
            const aus = DADOS.agenda_ausencias.filter(a => a.inicio.slice(0, 10) <= ate && a.fim.slice(0, 10) >= de).map(a => ({
              id:'au:' + a.id, origem:'ausencia', ref:a.id, tipo:a.tipo, titulo:a.tipo === 'ferias' ? 'Férias' : 'Fora do escritório', cor:'#4C6FBF',
              data_inicio:a.inicio.slice(0, 10), data_fim:agDiaAntes(a.fim.slice(0, 10)), hora_inicio:null, hora_fim:null, dia_inteiro:true,
              registro:a.registro, sou_dono:a.registro === eu, recorrencia:'Única', visibilidade:'privado' }));
            /* o modo restrito (2.22.0): o calendário da equipe, sem ausências, sem link nem pauta */
            if ((window.__teste || {}).restrita)
              return { data:[...evs.filter(e => e.visibilidade === 'equipe'), ...mks.filter(m => m.registro == null)]
                .map(i => ({ ...i, meet_url:null, pauta:null, sou_dono:false, sou_convidado:false, minha_resposta:null })), error:null };
            return { data:[...evs, ...mks, ...aus], error:null };
          }
          if (nome === 'agenda_evento'){
            (window.__rpcs ||= []).push({ nome, p:args });
            const e = DADOS.eventos.find(x => x.id === args.p_id);
            if (!e || !agVe(e)) return { data:{ status:'nao_encontrado' }, error:null };
            const nomeDe = r => DADOS.membros.find(m => m.registro === r)?.nome;
            const pode = agGestor() || e.owner_registro === agReg();
            return { data:{ status:'ok', pode_editar:pode, escala:!!DADOS.escalas[e.id], minha_resposta:DADOS.evento_participantes.find(p => p.missao_id === e.id && p.registro === agReg())?.resposta || null,
              evento:{ ...e, hora_inicio:e.hora_inicio?.slice(0, 5) || null, hora_fim:e.hora_fim?.slice(0, 5) || null, descricao:e.pauta,
                cor:e.cor || DADOS.agenda_predefinidos.find(x => x.id === e.predefinido_id)?.cor || '#2DD4BF', cor_propria:e.cor || null,
                organizador:nomeDe(e.owner_registro), cancelado:e.status === 'Cancelado', serie_ate:null },
              participantes:DADOS.evento_participantes.filter(p => p.missao_id === e.id).map(p => ({ ...p, nome:nomeDe(p.registro) })),
              externos:DADOS.evento_externos.filter(x => x.missao_id === e.id).map(x => pode ? x : { nome:x.nome, resposta:x.resposta }) }, error:null };
          }
          if (nome === 'agenda_evento_salvar'){
            const p = args?.p || {};
            (window.__rpcs ||= []).push({ nome, p });
            if (window.__teste?.agendaSalvar) return { data:window.__teste.agendaSalvar, error:null };
            let e = p.id ? DADOS.eventos.find(x => x.id === p.id) : null;
            if (p.id && !e) return { data:{ status:'nao_encontrado' }, error:null };
            if (e && !(agGestor() || e.owner_registro === agReg())) return { data:{ status:'sem_permissao' }, error:null };
            const antes = e ? { ...e } : null;
            if (!e){ const numero = Math.max(...DADOS.eventos.map(x => x.numero)) + 1;
              e = { id:'e' + numero, numero, owner_registro:agReg(), status:'Preparação', recorrencia:'Única', visibilidade:'convidados', lembretes:[], tipo:'Evento' };
              DADOS.eventos.push(e); }
            if ('titulo' in p) e.titulo = p.titulo || e.titulo || '(sem título)';
            if (p.data) e.data = p.data;
            if ('data_fim' in p) e.data_fim = p.data_fim || null;
            if (p.dia_inteiro){ e.hora_inicio = null; e.hora_fim = null; }
            else { if ('hora_inicio' in p) e.hora_inicio = p.hora_inicio ? p.hora_inicio + ':00' : null; if ('hora_fim' in p) e.hora_fim = p.hora_fim ? p.hora_fim + ':00' : null; }
            ['local','meet_url','visibilidade','cor','recorrencia','lembretes','predefinido_id'].forEach(k => { if (k in p) e[k] = p[k] === '' ? null : p[k]; });
            if ('descricao' in p) e.pauta = p.descricao || null;
            if ('espaco_id' in p) e.espaco_id = p.espaco_id ? +p.espaco_id : null;
            let entraram = 0;
            if ('obrigatorios' in p || 'opcionais' in p){
              const todos = [...new Set([...(p.obrigatorios || []), ...(p.opcionais || []), e.owner_registro])];
              const velhos = DADOS.evento_participantes.filter(x => x.missao_id === e.id);
              entraram = todos.filter(r => !velhos.some(v => v.registro === r)).length;
              DADOS.evento_participantes = DADOS.evento_participantes.filter(x => x.missao_id !== e.id || todos.includes(x.registro));
              todos.forEach(r => { let x = DADOS.evento_participantes.find(y => y.missao_id === e.id && y.registro === r);
                if (!x){ x = { missao_id:e.id, registro:r, resposta:r === e.owner_registro ? 'vou' : 'pendente' }; DADOS.evento_participantes.push(x); }
                x.papel = (p.opcionais || []).includes(r) ? 'opcional' : 'obrigatorio'; });
            }
            if ('grupos' in p) e.grupos = (p.grupos || []).map(id => DADOS.grupos.find(g => g.id === id)?.nome).filter(Boolean);
            if ('externos' in p){ DADOS.evento_externos = DADOS.evento_externos.filter(x => x.missao_id !== e.id);
              (p.externos || []).forEach((x, i) => DADOS.evento_externos.push({ id:'x' + e.id + i, missao_id:e.id, email:x.email, nome:x.nome, resposta:'pendente' })); }
            const mudou = antes ? [antes.data !== e.data && 'data', (antes.hora_inicio !== e.hora_inicio || antes.hora_fim !== e.hora_fim) && 'horário'].filter(Boolean) : [];
            return { data:{ status:'ok', id:e.id, numero:e.numero, convidados:DADOS.evento_participantes.filter(x => x.missao_id === e.id).length,
              entraram, mudou, eventos:1, ocorrencias:0 }, error:null };
          }
          /* ---- 3.3.0: o evento com escalas ---- */
          if (/^escala_/.test(nome)){
            const p = args?.p || {}; (window.__rpcs ||= []).push({ nome, p:args?.p ?? args });
            if (window.__teste?.escalaErro?.[nome]) return { data:{ status:window.__teste.escalaErro[nome] }, error:null };
            const eu = agReg(), nomeEv = r => DADOS.membros.find(m => m.registro === r)?.nome || `Pessoa ${r}`, min = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
            /* tira ou põe um trecho nas presenças (ou nos ajustes) de uma casa */
            const juntar = l => l.sort((a, b) => a.de - b.de).reduce((s, x) => { const u = s.at(-1); if (u && x.de <= u.ate) u.ate = Math.max(u.ate, x.ate); else s.push({ ...x }); return s; }, []);
            const tirar = (l, f) => l.flatMap(x => x.ate <= f.de || x.de >= f.ate ? [x] : [x.de < f.de && { ...x, ate:f.de }, x.ate > f.ate && { ...x, de:f.ate }].filter(Boolean));
            if (nome === 'escala_ler'){
              const e = DADOS.eventos.find(x => x.id === args.p_id), k = DADOS.escalas[args.p_id];
              if (!e || !agVe(e)) return { data:{ status:'nao_encontrado' }, error:null }; if (!k) return { data:{ status:'sem_escala' }, error:null };
              const ids = [...new Set(k.postos.flatMap(o => (o.regras || []).map(r => r.grupo)))];
              return { data:JSON.parse(JSON.stringify({ status:'ok', id:e.id, passo:k.passo, eu, pode_editar:agGestor() || e.owner_registro === eu, pode_confirmar:e.status !== 'Cancelado', janelas:k.janelas, postos:k.postos, ajustes:k.ajustes,
                grupos:ids.map(id => { const g = DADOS.grupos.find(x => x.id === id); return { id, nome:g.nome, pessoas:DADOS.membros.filter(m => (m.grupos || []).includes(g.nome) && m.status !== 'Desligado').map(m => m.registro) }; }),
                presencas:k.presencas.map(x => ({ ...x, nome:nomeEv(x.registro) })) })), error:null };
            }
            if (nome === 'escala_evento_salvar'){
              const s = p.escala, l = s.janelas.map(j => ({ data:j.data, de:min(j.inicio), ate:min(j.fim) || 1440 })).sort((a, b) => a.data.localeCompare(b.data) || a.de - b.de), hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
              const r = await sb.rpc('agenda_evento_salvar', { p:{ ...p.evento, data:l[0].data, data_fim:l.at(-1).data > l[0].data ? l.at(-1).data : null, hora_inicio:hm(l[0].de), hora_fim:hm(Math.min(l.at(-1).ate, 1439)) } });
              if (r.data.status !== 'ok') return r;
              const v = DADOS.escalas[r.data.id] || { ajustes:[], presencas:[] };
              DADOS.escalas[r.data.id] = { ...v, passo:s.passo, janelas:l, postos:s.postos.map((o, i) => ({ ...o, id:o.id || `${r.data.id}-po${Date.now()}${i}` })) };
              return { data:{ ...r.data, fora:v.presencas.filter(x => !l.some(j => j.data === x.data && j.de <= x.de && j.ate >= x.ate)).length }, error:null };
            }
            const k = DADOS.escalas[p.evento], e = DADOS.eventos.find(x => x.id === p.evento), regs = p.registros?.length ? p.registros : [eu]; if (!k) return { data:{ status:'nao_encontrado' }, error:null };
            if (nome === 'escala_necessidade'){
              p.faixas.forEach(f => { const e1 = x => x.posto === f.posto && x.data === f.data; k.ajustes = [...k.ajustes.filter(x => !e1(x)), ...tirar(k.ajustes.filter(e1), f), ...(p.minimo == null ? [] : [{ ...f, minimo:p.minimo }])]; });
              return { data:{ status:'ok' }, error:null };
            }
            regs.forEach(r => p.faixas.forEach(f => { const e1 = x => x.posto === f.posto && x.data === f.data && x.registro === r, meus = k.presencas.filter(e1);
              if (nome === 'escala_confirmar'){ k.presencas = [...k.presencas.filter(x => !e1(x)), ...juntar([...meus.map(x => ({ ...x, por:eu })), { ...f, registro:r, por:eu }])];
                const q = DADOS.evento_participantes.find(x => x.missao_id === e.id && x.registro === r); if (q) q.resposta = 'vou'; else DADOS.evento_participantes.push({ missao_id:e.id, registro:r, papel:'obrigatorio', resposta:'vou' }); }
              else k.presencas = [...k.presencas.filter(x => !e1(x)), ...tirar(meus, f)]; }));
            return { data:{ status:'ok', pessoas:regs.length, negadas:0 }, error:null };
          }
          if (nome === 'agenda_evento_excluir'){
            const p = args?.p || {}; (window.__rpcs ||= []).push({ nome, p });
            const e = DADOS.eventos.find(x => x.id === p.id); if (!e) return { data:{ status:'nao_encontrado' }, error:null };
            e.status = 'Cancelado'; return { data:{ status:'ok', eventos:1 }, error:null };
          }
          if (nome === 'agenda_responder'){
            (window.__rpcs ||= []).push({ nome, p:args });
            const x = DADOS.evento_participantes.find(y => y.missao_id === args.p_id && y.registro === agReg());
            if (!x) return { data:{ status:'nao_convidado' }, error:null };
            x.resposta = args.p_resposta; return { data:{ status:'ok', resposta:args.p_resposta }, error:null };
          }
          if (nome === 'agenda_marco_salvar' || nome === 'agenda_ausencia_salvar' || nome === 'agenda_marco_remover'){
            (window.__rpcs ||= []).push({ nome, p:args?.p }); return { data:{ status:'ok', id:'novo' }, error:null };
          }
          /* ---- v29 ---- */
          if (nome === 'labbio_placar'){ (window.__rpcs ||= []).push({ nome, p:args }); return { data:DADOS.placar, error:null }; }
          if (nome === 'checkin_folha_criar'){
            (window.__rpcs ||= []).push({ nome, p:args });
            if (DADOS.perfis[0].papel !== 'admin') return { data:{ status:'sem_permissao' }, error:null };
            DADOS.checkin_folhas.forEach(x => { if (!x.revogada_em){ x.revogada_em = new Date().toISOString(); x.revogada_motivo = 'substituída'; } });
            const f = { id:'f' + (DADOS.checkin_folhas.length + 1), numero:DADOS.checkin_folhas.length + 1, token:'0c9d8e7f-6a5b-4c3d-8e2f-1a0b9c8d7e6f',
              rotulo:args.p_rotulo || null, criada_em:new Date().toISOString(), criada_por:'Ana Figueiredo', revogada_em:null, usos:0, ultimo_uso:null };
            DADOS.checkin_folhas.unshift(f);
            return { data:{ status:'ok', ...f }, error:null };
          }
          if (nome === 'checkin_folha_revogar'){
            (window.__rpcs ||= []).push({ nome, p:args });
            if (DADOS.perfis[0].papel !== 'admin') return { data:{ status:'sem_permissao' }, error:null };
            const f = DADOS.checkin_folhas.find(x => x.id === args.p_id); if (!f) return { data:{ status:'nao_encontrado' }, error:null };
            f.revogada_em = new Date().toISOString(); return { data:{ status:'ok' }, error:null };
          }
          /* 2.19.2: o local do check-in pela folha (db/2.19.2_checkin_local.sql). window.__teste.checkinLocal
             sobrescreve a configuração; a regra é a do banco: distância menos a imprecisão (no máximo 100 m) cabe no raio. */
          const LOCAL = () => ({ ativo:true, latitude:-19.870585008331524, longitude:-43.96169940068524, raio_m:150, precisao_max_m:200,
            atualizado_em:'2026-10-11T12:00:00Z', atualizado_por:'Migração 2.19.2', configurado:true, ...((window.__teste || {}).checkinLocal || {}) });
          if (nome === 'checkin_local_ler'){
            (window.__rpcs ||= []).push({ nome, p:args });
            return { data: DADOS.perfis[0].papel === 'admin' ? { status:'ok', ...LOCAL() } : { status:'sem_permissao' }, error:null };
          }
          if (nome === 'checkin_local_salvar'){
            (window.__rpcs ||= []).push({ nome, p:args });
            if (DADOS.perfis[0].papel !== 'admin') return { data:{ status:'sem_permissao' }, error:null };
            (window.__teste ||= {}).checkinLocal = { ativo:args.p_ativo, latitude:args.p_lat, longitude:args.p_lon, raio_m:args.p_raio,
              precisao_max_m:args.p_precisao_max, atualizado_por:'Ana Figueiredo', atualizado_em:new Date().toISOString() };
            return { data:{ status:'ok' }, error:null };
          }
          if (nome === 'registrar_checkin_folha'){
            (window.__rpcs ||= []).push({ nome, p:args });
            const f = DADOS.checkin_folhas.find(x => x.token === args.p_token && !x.revogada_em);
            if (!f) return { data:{ status:'folha_invalida' }, error:null };
            const c = LOCAL();
            if (c.ativo){
              const { p_lat:la, p_lon:lo, p_precisao:pr } = args;
              if (typeof la !== 'number' || typeof lo !== 'number' || !isFinite(la) || !isFinite(lo)) return { data:{ status:'sem_localizacao' }, error:null };
              if (typeof pr !== 'number' || !isFinite(pr) || pr > c.precisao_max_m) return { data:{ status:'localizacao_imprecisa', precisao_max_m:c.precisao_max_m }, error:null };
              const rad = x => x * Math.PI / 180, a = Math.sin(rad(la - c.latitude) / 2) ** 2
                + Math.cos(rad(c.latitude)) * Math.cos(rad(la)) * Math.sin(rad(lo - c.longitude) / 2) ** 2;
              const d = 2 * 6371000 * Math.asin(Math.sqrt(a));
              if (d - Math.min(pr, 100) > c.raio_m) return { data:{ status:'fora_do_local', distancia_m:Math.round(d), raio_m:c.raio_m }, error:null };
            }
            f.usos++; return { data:{ status:'ok', nome:'Ana Figueiredo', visitas_mes:13, anterior:null }, error:null };
          }
          if (nome === 'portal_agenda_ocupacao'){
            (window.__rpcs ||= []).push({ nome, p:args });
            const d = new Date(args.p_de); const em = (h, m) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x.toISOString(); };
            return { data:(args.p_registros || []).includes(11) ? [{ registro:11, inicio:em(13, 0), fim:em(14, 30), dia_inteiro:false, titulo:null, origem:'google' }] : [], error:null };
          }
          /* ---- v30: os e-mails ---- */
          if (nome === 'email_destinatarios' || nome === 'email_programar' || nome === 'email_programado_cancelar'){
            (window.__rpcs ||= []).push({ nome, p: args?.p ?? args });
            /* quem recebe, como email_destino_membros: ativos e em pausa, pelo grupo (e os de baixo) */
            const abaixo = (id) => [id, ...DADOS.grupos.filter(g => g.pai_id === id).flatMap(g => abaixo(g.id))];
            const destino = (p) => {
              const nomes = new Set((p.grupos || []).flatMap(abaixo).map(id => DADOS.grupos.find(g => g.id === id)?.nome));
              return DADOS.membros.filter(m => ['Ativo', 'Em pausa / avaliação'].includes(m.status)
                && (p.todos || (p.registros || []).includes(m.registro) || (m.grupos || []).some(n => nomes.has(n))));
            };
            if (nome === 'email_destinatarios'){
              const ds = destino(args.p), sem = ds.filter(m => !m.email_nro && !m.email_pessoal);
              return { data:{ status:'ok', total:ds.length - sem.length, sem_email:sem.length, sem_email_nomes:sem.map(m => m.nome) }, error:null };
            }
            if (nome === 'email_programado_cancelar'){
              const e = DADOS.email_programados.find(x => x.id === args.p_id && x.status === 'programado');
              if (!e) return { data:{ status:'nao_encontrado' }, error:null };
              e.status = 'cancelado'; return { data:{ status:'ok' }, error:null };
            }
            const itens = args.p.itens || [args.p], ids = [];
            for (const v of itens){
              if (!v.todos && !(v.grupos || []).length && !(v.registros || []).length) return { data:{ status:'invalido', campo:'destino' }, error:null };
              if (new Date(v.enviar_em) < new Date(Date.now() - 10 * 60000)) return { data:{ status:'invalido', campo:'enviar_em' }, error:null };
              const velho = v.id && DADOS.email_programados.find(x => x.id === v.id);
              if (velho){ Object.assign(velho, v); ids.push(v.id); continue; }
              const id = 'e' + (DADOS.email_programados.length + 1);
              DADOS.email_programados.push({ ...v, id, status:'programado', criado_por:'Ana Figueiredo', criado_em:new Date().toISOString(),
                enviado_em:null, enviados:0, falhas:0, erro:null });
              ids.push(id);
            }
            return { data:{ status:'ok', ids }, error:null };
          }
          /* ---- v31: as entrevistas online ---- */
          if (nome === 'ps_reagendar' || nome === 'ps_slot_editar' || nome === 'ps_slot_excluir'){
            (window.__rpcs ||= []).push({ nome, p:args });
            if (nome === 'ps_reagendar'){
              const a = DADOS.ps_agendamentos.find(x => x.id === args.p_agendamento), s2 = DADOS.ps_slots.find(x => x.id === args.p_slot);
              if (!a || !s2) return { data:{ status:'nao_encontrado' }, error:null };
              if (DADOS.ps_agendamentos.some(x => x.slot_id === s2.id)) return { data:{ status:'lotado' }, error:null };
              a.slot_id = s2.id; a.slot = { ...s2 }; a.reagendado_por = 'Ana Figueiredo';
              return { data:{ status:'ok', email:a.fase === 'entrevista' }, error:null };
            }
            const s2 = DADOS.ps_slots.find(x => x.id === args.p_slot);
            if (!s2) return { data:{ status:'nao_encontrado' }, error:null };
            const n = DADOS.ps_agendamentos.filter(x => x.slot_id === s2.id).length;
            if (nome === 'ps_slot_excluir'){
              DADOS.ps_slots.splice(DADOS.ps_slots.indexOf(s2), 1);
              DADOS.ps_agendamentos = DADOS.ps_agendamentos.filter(x => x.slot_id !== s2.id);
              return { data:{ status:'ok', avisados:s2.fase === 'entrevista' ? n : 0 }, error:null };
            }
            const p = args.p || {};
            if (p.assumir){ s2.criado_por = 'Ana Figueiredo'; s2.criado_por_registro = 4; }
            if (p.link_reuniao !== undefined && !/^https:\/\//.test(p.link_reuniao)) return { data:{ status:'invalido', campo:'link_reuniao' }, error:null };
            if (p.hora_inicio && p.hora_fim && p.hora_fim <= p.hora_inicio) return { data:{ status:'invalido', campo:'hora_fim' }, error:null };
            const muda = (p.data && p.data !== s2.data) || (p.hora_inicio && p.hora_inicio !== s2.hora_inicio.slice(0, 5))
              || (p.hora_fim && p.hora_fim !== s2.hora_fim.slice(0, 5)) || (p.link_reuniao !== undefined && p.link_reuniao !== s2.link_reuniao);
            Object.assign(s2, p.data ? { data:p.data } : {}, p.hora_inicio ? { hora_inicio:p.hora_inicio + ':00' } : {},
              p.hora_fim ? { hora_fim:p.hora_fim + ':00' } : {}, p.link_reuniao !== undefined ? { link_reuniao:p.link_reuniao } : {});
            return { data:{ status:'ok', avisados:(p.avisar !== false && muda && s2.fase === 'entrevista') ? n : 0 }, error:null };
          }
          return { data: { status:'ok', codigo:'ORT-9', id:'novo' }, error: null };
        },
        /* o Storage: sobe, assina link, apaga — e anota tudo */
        storage: {
          from(bucket){
            return {
              upload: async (caminho, arquivo, op) => { (window.__uploads ||= []).push({ bucket, caminho, nome: arquivo?.name, op });
                return { data:{ path: caminho }, error:null }; },
              createSignedUrl: async (caminho, exp, op) => { (window.__baixados ||= []).push({ bucket, caminho, op });
                return { data:{ signedUrl:'javascript:void(0)' }, error:null }; },
              remove: async (caminhos) => { (window.__removidos ||= []).push(...caminhos);
                (window.__removidosB ||= []).push(...caminhos.map(caminho => ({ bucket, caminho }))); return { data:[], error:null }; },
              /* baixar (a cópia das imagens do feed para o bucket público): um JPEG de mentira */
              download: async (caminho) => { (window.__baixados ||= []).push({ bucket, caminho, op:'download' });
                if ((window.__teste || {}).downloadFalha === caminho) return { data:null, error:{ message:'Object not found' } };
                return { data: new Blob([new Uint8Array([255, 216, 255, 217])], { type:'image/jpeg' }), error:null }; },
              /* a prévia de uma arte: um retângulo da cor da marca */
              createSignedUrls: async (caminhos) => ({ data: caminhos.map(c => ({ path:c, signedUrl:
                'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="100"><rect width="80" height="100" fill="#00594F"/><circle cx="60" cy="20" r="12" fill="#CEDC00"/></svg>') })), error:null }),
              list: async () => ({ data:[], error:null })
            };
          }
        },
        functions: {
          invoke: async (nome, opcoes) => {
            (window.__invocacoes ||= []).push({ nome, corpo: opcoes?.body ?? null });
            const f = window.__teste || {};
            if (f.fn === 'ocupada') return { data:{ status:'ocupada', origem:'agendamento' }, error:null };
            if (f.fn === 'push') return { data:{ status:'ok', pessoas:0, enviadas:0, push:1 }, error:null };
            /* as formas de erro que o supabase-js v2 devolve de verdade:
               FunctionsFetchError não tem context; FunctionsHttpError tem
               context, que é a Response — é dali que sai o motivo real */
            if (f.fn === 'semResposta')
              return { data:null, error:{ message:'Failed to send a request to the Edge Function' } };
            if (f.fn === 'naoPublicada')
              return { data:null, error:{ message:'Edge Function returned a non-2xx status code',
                context: new Response('{"error":"not found"}', { status:404 }) } };
            if (f.fn === 'semSessao')
              return { data:null, error:{ message:'Edge Function returned a non-2xx status code',
                context: new Response('{"msg":"Invalid JWT"}', { status:401 }) } };
            if (f.fn === 'estourou')
              return { data:null, error:{ message:'Edge Function returned a non-2xx status code',
                context: new Response('{"status":"erro","detalhe":"connection refused"}', { status:500 }) } };
            if (f.fn === 'semSmtp')  return { data:{ status:'smtp_nao_configurado' }, error:null };
            if (f.fn === 'semLote')  return { data:{ status:'erro_no_lote' }, error:null };
            if (f.fn === 'zero')     return { data:{ status:'ok', pessoas:0, enviadas:0, falhas:0 }, error:null };
            return { data:{ status:'ok', pessoas:1, enviadas:1, falhas:0 }, error:null };
          }
        },
        auth: {
          getSession: async () => ({ data:{ session:{ user:{ id:'u1' } } } }),
          getUser:    async () => ({ data:{ user:{ id:'u1' } } }),
          onAuthStateChange(){ return { data:{ subscription:{ unsubscribe(){} } } }; },
          signInWithPassword: async () => ({ error:null }),
          signOut: async () => ({}),
          signUp: async () => ({ data:{}, error:null }),
          resetPasswordForEmail: async () => ({ error:null }),
          updateUser: async () => ({ error:null })
        }
      };
    }
  };
})();
