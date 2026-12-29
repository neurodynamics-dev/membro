/* ---------------- módulos sob demanda ---------------- */
/* O plano do membro mora neste arquivo. O resto — quadro, operações,
   painel do Depto. de Pessoal, relatórios, seleção — desce em <script>
   só quando alguém abre a rota, e uma vez só por sessão.

   Script clássico, não módulo ES, de propósito: o código usa
   onclick="…" em toda parte e isso depende de escopo global. Assim
   cada módulo migra recortado do SOMA, sem reescrever os handlers.

   Vale o mesmo para as bibliotecas pesadas (xlsx, jsPDF): quem as puxa
   é o módulo que precisa delas — não todo mundo, em todo login. */
const _scripts = new Map();
function carregarScript(src){
  if (_scripts.has(src)) return _scripts.get(src);
  const p = new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = src; s.async = false;
    s.onload  = () => ok(src);
    s.onerror = () => { _scripts.delete(src); falha(new Error('não foi possível carregar ' + src)); };
    document.head.appendChild(s);
  });
  _scripts.set(src, p);
  return p;
}
/* A folha de estilo desce com o primeiro módulo que a usa e entra no lugar
   dela na cascata, não no fim: a tela fica igual, não importa a ordem em que
   a pessoa abriu as outras. Folha que falha não segura a tela, e tenta de
   novo na próxima. */
const _folhas = new Map();
function carregarFolha(nome){
  if (_folhas.has(nome)) return _folhas.get(nome);
  const lugar = n => NRO_FOLHAS.ordem.indexOf(n), l = document.createElement('link');
  const p = new Promise(ok => { l.onload = ok; l.onerror = () => { _folhas.delete(nome); l.remove(); ok(); }; });
  l.rel = 'stylesheet'; l.href = `css/${nome}.css?v=${CARIMBO}`;
  const postas = [...document.querySelectorAll('link[rel=stylesheet][href*="css/"]')].filter(x => lugar(x.getAttribute('href').match(/css\/([\w-]+)\.css/)?.[1]) >= 0);
  const antes = postas.filter(x => lugar(x.getAttribute('href').match(/css\/([\w-]+)\.css/)[1]) < lugar(nome)).at(-1);
  if (antes) antes.after(l); else document.head.append(l);
  _folhas.set(nome, p);
  return p;
}
/* O CARIMBO vai na query para o GitHub Pages não servir módulo velho
   depois de um deploy. O mapa NRO_FOLHAS está no index.html. */
const carregarModulo = nome => Promise.all([...(NRO_FOLHAS.com[nome] || []).map(carregarModulo), ...(NRO_FOLHAS.de[nome] || []).map(carregarFolha),
  carregarScript(`mod-${nome}.js?v=${CARIMBO}`)]);
const carregarLib    = carregarScript;
/* O modelo de documento da NRO (doc-nro.js): a declaração de vínculo, a
   de participação, o registro escrito no portal e a exportação do cofre
   saem dele. Não é módulo — o auth.neurodynamics.dev desenha a segunda
   via com ele também —, e por isso desce como biblioteca, com a versão
   do portal na query. Quem o chama é o módulo, na hora de desenhar. */
async function precisaDocNRO(){
  if (!window.DocNRO) await carregarLib(`doc-nro.js?v=${CARIMBO}`);
  await DocNRO.precisa();
}

/* ---------------- busca global ---------------- */
/* Cada módulo anuncia o que sabe achar. `buscar` é síncrono e roda sobre o
   que já está em memória: a paleta é para navegar, não para consultar o
   banco — quem precisa de recorte de verdade usa os filtros da tela. */
const FONTES_BUSCA = [];
function registrarBusca(f){
  const ix = FONTES_BUSCA.findIndex(x => x.fonte === f.fonte);
  if (ix >= 0) FONTES_BUSCA[ix] = f; else FONTES_BUSCA.push(f);
}

/* As ações e telas da casca. Cada módulo acrescenta as suas ao carregar —
   por isso "novo evento" aparece antes de a agenda ter sido aberta, mas
   "ORT-14" só depois de Atividades. É o preço de não consultar o banco. */
function acoesDaCasca(){
  const a = [
    ['Início', 'Pendências, semana e publicações', '#/'],
    ['Assinatura de e-mail','Marca','#/marca/assinatura'],['Skill de IA','Marca','#/marca/skill'],['Modelos de documentos e peças','Marca','#/marca'],
    ['Agenda', 'Semana', '#/agenda'],
    ['Novo evento', 'Evento na agenda da equipe', '#/agenda/novo'],
    ['Agenda do mês', 'Compromissos do mês', '#/agenda/mes'],
    ['Configurações da agenda', 'E-mails, lembretes, eventos predefinidos e o Google Agenda', '#/agenda/config'],
    ['Google Agenda', 'Assinatura da agenda da equipe e ocupação', '#/agenda/config/google'],
    ['Presença e check-in', 'Pessoas no LABBIO, ranking e sequência', '#/pessoas/presenca'],
    ['Atividades', 'Quadro de atividades do grupo', '#/atividades'],
    ['Equipe', 'Organograma e fichas', '#/pessoas/organograma'],
    ['Ferramentas de acompanhamento', 'PCM, PERMA, reporte, recadastro e inventário', '#/acompanhamento'],
    ['PCM', 'Pesquisa mensal: equipe, gestão e reunião geral', '#/acompanhamento/pcm'], ['PERMA', 'Pesquisa semestral de bem-estar', '#/acompanhamento/perma'],
    ['Reuniões gerais', 'Datas, presença e justificativas', '#/acompanhamento/reunioes'], ['Ocorrências', 'Suas ocorrências e processos', '#/acompanhamento/ocorrencias'],
    ...(state.perfil?.registro != null ? [['Meu progresso', 'Presença, atividades, documentos e GitHub', `#/pessoas/${state.perfil.registro}/progresso`]] : []),
    ['Reporte de liderança', 'Ferramenta semanal de quem lidera', '#/acompanhamento/reporte'],
    ['Feed da equipe', 'Publicações da equipe', '#/servicos/feed'],
    ['Serviços', 'Solicitações ao Depto. de Pessoal', '#/servicos'],
    ['Solicitar acesso', 'Sistema, documento ou local', '#/pedidos/novo/acesso'],
    ['Solicitar afastamento', 'Afastamento temporário', '#/servicos/afastamento'],
    ['Ouvidoria anônima', 'Mensagem sem vínculo com a sua conta', '#/servicos/ouvidoria'],
    ['Minhas solicitações', 'Situação e etapas de cada uma', '#/pedidos/meus'],
    ['Diretório Ativo', 'Grupos de que você participa', '#/diretorio'],
    ['Solicitar inclusão em grupo', 'Aprovação do gestor e do responsável pelo grupo', '#/diretorio/solicitar'],
    ['Grupos', 'Pessoas, recursos e responsáveis de cada grupo', '#/diretorio/grupos'],
    ['Declaração de vínculo', 'PDF autenticável em auth.neurodynamics.dev', '#/servicos/declaracao'],
    ['Registrar evento', 'Participação da equipe e declarações', '#/servicos/eventos/novo'],
    ['Eventos e participações', 'Eventos registrados, aprovações e declarações', '#/servicos/eventos'],
    ['Cofre de senhas', 'Contas compartilhadas, com senha e código de duas etapas', '#/servicos/cofre'],
    ['Aproveitamento de AACC', 'Atividade complementar do curso (Resolução 02/2019)', '#/servicos/aproveitamento'],
    ['Treinamentos', 'Obrigatórios, opcionais e concluídos', '#/treinamentos'],
    ['Todos os treinamentos', 'Catálogo de formação da equipe', '#/treinamentos/todos'],
    ['Meus certificados', 'Treinamentos concluídos, em PDF', '#/treinamentos/certificados'],
    ['Objetivos', 'OKRs da equipe e desdobramentos', '#/okrs'],
    ['Projetos', 'Equipe e arquivos de cada projeto', '#/projetos'],
    ['Patrimônio', 'Bens da equipe, pessoais e em comodato', '#/patrimonio'],
    ['Novo bem no patrimônio', 'Cadastro com responsável e etiqueta', '#/patrimonio/novo'],
    ['Etiquetas do patrimônio', 'Lotes e impressão na Zebra', '#/patrimonio/etiquetas'],
    ['Movimentações do patrimônio', 'Solicitações, aprovações, devoluções e prorrogações', '#/patrimonio/movimentacoes'],
    ['Arquivos', 'Documentos e registros da equipe (NRO-PUB-001)', '#/arquivos'],
    ['Visão geral dos arquivos', 'Revisões pendentes, últimas alterações e emissores', '#/arquivos/visao'],
    ['Para revisar', 'Versões que aguardam revisão', '#/arquivos/revisoes'],
    ['Templates', 'Modelos de documento e de registro', '#/arquivos/templates'],
    ['Notas de versão', 'Mudanças de cada versão do SOMA', '#/versoes'],
    ['Bugs e sugestões', 'Relatos da equipe e andamento', '#/versoes/comentarios'],
    ['Relatar um bug', 'Defeito no SOMA', '#/versoes/comentarios/bug'],
    ['Sugerir uma melhoria', 'Ideia para o SOMA', '#/versoes/comentarios/sugestao']
  ];
  /* a ficha é da gestão; para os outros, o organograma abre no próprio cartão */
  if (state.perfil?.registro != null)
    a.push(['Foto de perfil', 'Envio e troca', podeQuadro() ? '#/pessoas/' + state.perfil.registro : '#/pessoas']);
  if (docGestor()) a.push(
    ['Novo projeto', 'Projeto e equipe', '#/projetos/novo'],
    ['Configurações de arquivos', 'Grupo revisor de cada série, emissores, padrão de projeto', '#/arquivos/config']);
  if (gereTreinamentos()) a.push(
    ['Novo treinamento', 'Do zero ou de um texto', '#/treinamentos/novo'],
    ['Configurações dos treinamentos', 'Rascunhos, publicados, atribuição e acompanhamento', '#/treinamentos/config'],
    ['README dos treinamentos', 'Guia de conteúdo para agentes de IA', '#/treinamentos/config/readme']);
  if (podeStudio()) a.push(
    ['Studio', 'Quadro de publicações: ideias, produção e aprovação', '#/studio'],
    ['Criar publicação', 'Post, carrossel, stories, thumbnail e barra de nome', '#/studio/criar'],
    ['Calendário de publicações', 'Publicações por dia e por rede', '#/studio/calendario'],
    ['Nova ideia de publicação', 'Ideia para o quadro de publicações', '#/studio/ideias'],
    ['Modelos de publicação', 'Na mídia, aniversário, projeto, parabéns e encerramento de vídeo', '#/studio/modelos'],
    ['Imprensa do site', 'Vídeos e matérias da seção Quem somos', '#/studio/config/imprensa'],
    ['Recursos de imagem', 'Pastas, álbuns e repositórios com fotos da equipe', '#/studio/config/recursos']);
  if (podeSelecao()) a.push(
    ['Processo seletivo', 'Funil, pendências e próximos horários', '#/selecao'],
    ['Candidatos', 'Inscritos, status e movimentação em lote', '#/selecao/candidatos'],
    ['Avaliação de candidatos', 'Notas por critério e o consolidado da fase', '#/selecao/avaliacao'],
    ['Dinâmica em grupo', 'Painel, roteiro, desafio, critérios e janelas', '#/selecao/dinamica'],
    ['Publicações do processo seletivo', 'Edital, avisos e resultados no site', '#/selecao/publicacoes']);
  if (can()) a.push(['Painel da gestão', 'Pendências, responsáveis e tempo de resposta', '#/admin']);
  if (can() || podeSelecao()) a.push(['Configurações do portal', 'Avisos, links, e-mails, recadastro e agendas', '#/admin/config']);
  if (podeQuadro()) a.push(
    ['Pessoas', 'Diretório da equipe, com filtros', '#/pessoas'],
    ['Relatórios', 'Portaria, e-mails, autorizados, quadro completo', '#/admin/relatorios']);
  if (can()) a.push(
    ['Importar planilha', 'Atualização das fichas em lote', '#/admin/importar'],
    ['Contas', 'Contas do portal, papel e ficha', '#/acessos/contas'],
    ['Sistemas', 'Catálogo, responsáveis e aprovadores', '#/acessos/sistemas'],
    ['Registro', 'Histórico de atos, com autor e data', '#/acessos/registro']);
  return a.map(([titulo, sub, href]) => ({ titulo, sub, href }));
}

