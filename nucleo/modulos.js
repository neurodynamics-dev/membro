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
/* O CARIMBO vai na query para o GitHub Pages não servir módulo velho
   depois de um deploy. */
const carregarModulo = nome => carregarScript(`mod-${nome}.js?v=${CARIMBO}`);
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
    ['Início', 'Avisos, semana e pendências', '#/'],
    ['Assinatura de e-mail','Marca','#/marca/assinatura'],['Modelos de documentos e peças','Marca','#/marca'],
    ['Agenda', 'A semana', '#/agenda'],
    ['Novo evento', 'Criar um evento na agenda', '#/agenda/novo'],
    ['Agenda do mês', 'O mês inteiro', '#/agenda/mes'],
    ['Configurações da agenda', 'E-mails, lembretes, eventos predefinidos e o Google Agenda', '#/agenda/config'],
    ['Google Agenda', 'Assinar a agenda da equipe e mostrar a sua ocupação', '#/agenda/config/google'],
    ['Presença e check-in', 'Quem está no LABBIO, ranking e sequência', '#/pessoas/presenca'],
    ['Atividades', 'O quadro do seu grupo', '#/atividades'],
    ['Equipe', 'Organograma e fichas', '#/pessoas/organograma'],
    ...(tenhoPapel('lideranca') ? [['Reporte semanal', 'Seu reporte da semana', '#/servicos/reporte']] : []),
    ['Feed da equipe', 'Publicações da equipe', '#/servicos/feed'],
    ['Serviços', 'Pedidos ao Depto. de Pessoal', '#/servicos'],
    ['Solicitar acesso', 'Documento, sistema ou local', '#/servicos/acesso'],
    ['Pedir afastamento', 'Afastamento temporário', '#/servicos/afastamento'],
    ['Ouvidoria anônima', 'Mensagem sem vínculo com a sua conta', '#/servicos/ouvidoria'],
    ['Meus pedidos', 'Acompanhar as suas solicitações', '#/servicos/pedidos'],
    ['Declaração de vínculo', 'Emitir agora, em PDF, autenticável em auth.neurodynamics.dev', '#/servicos/declaracao'],
    ['Registrar evento', 'A participação da equipe num evento, com a declaração de cada um', '#/servicos/eventos/novo'],
    ['Eventos e participações', 'Os eventos registrados, as aprovações e as declarações', '#/servicos/eventos'],
    ['Cofre de senhas', 'As contas da equipe: usuário, senha e o código de duas etapas', '#/servicos/cofre'],
    ['Aproveitamento de AACC', 'A participação na equipe como atividade complementar do curso (Resolução 02/2019)', '#/servicos/aproveitamento'],
    ['Treinamentos', 'O que os seus grupos pedem, e o que você já concluiu', '#/treinamentos'],
    ['Todos os treinamentos', 'O catálogo de formação da equipe', '#/treinamentos/todos'],
    ['Meus certificados', 'Os treinamentos concluídos, com o certificado em PDF', '#/treinamentos/certificados'],
    ['OKRs', 'Os objetivos da equipe e o desdobramento de cada um', '#/okrs'],
    ['Projetos', 'As equipes e o rol de arquivos de cada projeto', '#/projetos'],
    ['Patrimônio', 'Bens da equipe, bens pessoais e itens em comodato', '#/patrimonio'],
    ['Adicionar item ao patrimônio', 'Registrar um bem e identificar o responsável', '#/patrimonio/novo'],
    ['Etiquetas do patrimônio', 'Gerar lotes e imprimir na Zebra', '#/patrimonio/etiquetas'],
    ['Movimentações do patrimônio', 'Pedidos, aprovações, retornos e prorrogações', '#/patrimonio/movimentacoes'],
    ['Arquivos', 'Todos os arquivos: o rol de documentos e registros (NRO-PUB-001)', '#/arquivos'],
    ['Visão geral dos arquivos', 'O que aguarda você, os mexidos por último e os emissores', '#/arquivos/visao'],
    ['Para revisar', 'As versões de arquivo que aguardam revisão', '#/arquivos/revisoes'],
    ['Templates', 'Os modelos de documento e de registro, e onde cada um é usado', '#/arquivos/templates'],
    ['Notas de versão', 'O que mudou em cada versão do SOMA', '#/versoes'],
    ['Bugs e sugestões', 'Os relatos da equipe sobre o SOMA, com o andamento de cada um', '#/versoes/comentarios'],
    ['Relatar um bug', 'Algo no SOMA não funciona como deveria', '#/versoes/comentarios/bug'],
    ['Sugerir uma melhoria', 'Uma ideia para o SOMA', '#/versoes/comentarios/sugestao']
  ];
  /* a ficha é da gestão; para os outros, o organograma abre no próprio cartão */
  if (state.perfil?.registro != null)
    a.push(['Foto de perfil', 'Enviar ou trocar a sua foto', podeQuadro() ? '#/pessoas/' + state.perfil.registro : '#/pessoas']);
  if (docGestor()) a.push(
    ['Novo projeto', 'Criar um projeto e a equipe dele', '#/projetos/novo'],
    ['Configurações de arquivos', 'Grupo revisor de cada série, emissores, padrão de projeto', '#/arquivos/config']);
  if (gereTreinamentos()) a.push(
    ['Novo treinamento', 'Do zero, ou a partir do texto de um agente de IA', '#/treinamentos/novo'],
    ['Configurações dos treinamentos', 'Rascunhos, publicados, atribuição e acompanhamento', '#/treinamentos/config'],
    ['README dos treinamentos', 'O guia de conteúdo que vai junto do pedido aos agentes de IA', '#/treinamentos/config/readme']);
  if (podeStudio()) a.push(
    ['Studio', 'O quadro das publicações: ideias, produção, aprovação', '#/studio'],
    ['Criar publicação', 'Post, carrossel, stories, thumbnail, barra de nome…', '#/studio/criar'],
    ['Calendário de publicações', 'O que sai em cada dia, em cada rede', '#/studio/calendario'],
    ['Nova ideia de publicação', 'Guardar uma ideia, nem que seja uma frase', '#/studio/ideias'],
    ['Modelos de publicação', 'Na mídia, aniversário, projeto, parabéns, encerramento de vídeo…', '#/studio/modelos'],
    ['Imprensa do site', 'Os vídeos e as matérias da seção Quem somos', '#/studio/config/imprensa'],
    ['Recursos de imagem', 'Pastas, álbuns e repositórios com fotos da equipe', '#/studio/config/recursos']);
  if (podeSelecao()) a.push(
    ['Processo seletivo', 'Funil, pendências e próximos horários', '#/selecao'],
    ['Candidatos', 'Inscritos, status e movimentação em lote', '#/selecao/candidatos'],
    ['Avaliação de candidatos', 'Notas por critério e o consolidado da fase', '#/selecao/avaliacao'],
    ['Dinâmica em grupo', 'Painel, roteiro, desafio, critérios e janelas', '#/selecao/dinamica'],
    ['Publicações do processo seletivo', 'Edital, avisos e resultados no site', '#/selecao/publicacoes']);
  if (can()) a.push(['Painel da gestão', 'O que está parado, com quem e em quanto tempo se resolve', '#/admin']);
  if (can() || podeSelecao()) a.push(['Configurações do portal', 'Avisos, links, e-mails, recadastro e agendas', '#/admin/config']);
  if (podeQuadro()) a.push(
    ['Quadro de pessoal', 'A lista inteira, com filtros', '#/pessoas'],
    ['Relatórios', 'Portaria, e-mails, autorizados, quadro completo', '#/admin/relatorios']);
  if (can()) a.push(
    ['Importar planilha', 'Atualizar o quadro em massa', '#/admin/importar'],
    ['Contas', 'Quem entra no portal, com que papel e em que ficha', '#/acessos/contas'],
    ['Sistemas', 'O catálogo: o que se pede, quem cuida e quem decide', '#/acessos/sistemas'],
    ['Registro', 'Quem fez o quê, e quando', '#/acessos/registro']);
  return a.map(([titulo, sub, href]) => ({ titulo, sub, href }));
}

