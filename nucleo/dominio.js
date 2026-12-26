const CAT_LABEL = {documento:'Termos e documentos', local:'Acessos físicos', sistema:'Sistemas e contas'};

/* ---------------- papéis ---------------- */
/* A mesma semântica do SOMA · Gestão, palavra por palavra: a Diretoria
   e o Depto. de Pessoal editam; consulta e comitê de seleção chegam às
   fichas pelo organograma, nunca pela lista direta do quadro. */
/* Desde a 2.18.0 o papel sai dos grupos (Administração › Grupos): o
   banco devolve a lista em papeis_atuais(), do mais forte ao mais
   fraco, e state.perfil.papeis guarda. admin continua sendo da conta.
   Liderança vê a ficha e escreve nos módulos da lista (gestão); só
   admin e pessoal mexem em pessoas, contas e grupos. */
const papeisDaConta = () => state.perfil?.papeis || [state.perfil?.papel || 'leitura'];
const tenhoPapel  = p => papeisDaConta().includes(p) || papeisDaConta().includes('admin');
const souAdmin    = () => papeisDaConta().includes('admin');
const can         = () => tenhoPapel('pessoal');                 /* pessoas, contas, grupos */
const podeEditarPessoas = can;
const podeVerFicha = () => can() || tenhoPapel('lideranca');      /* a ficha, menos ocorrências */
const podeGerir   = () => podeVerFicha();                        /* a lista de escrita da liderança */
const podeQuadro  = () => podeVerFicha();                        /* o quadro de pessoal e as fichas */
const podeSelecao = () => can() || tenhoPapel('selecao') || tenhoPapel('lideranca');
const PAPEIS = {admin:'Administração', pessoal:'Depto. de Pessoal', lideranca:'Liderança',
                selecao:'Comitê de Seleção', leitura:'Consulta'};

/* ---------------- grupos: a árvore (v19) ----------------
   Um grupo pode ter pai, e quem está num grupo está também nos de
   cima: pôr alguém em NRO_PROJECT_NEBULA é pôr em NRO_PROJECTS. A
   ficha (membros.grupos) guarda só o que alguém decidiu; o resto se
   calcula aqui, com a mesma regra de esta_no_grupo() no banco. Todo
   lugar do portal que pergunta "quem está neste grupo?" pergunta a
   gruposEfetivos ou a membrosDoGrupo — nunca direto à ficha. */
const COLUNAS_GRUPO = 'id,nome,prefixo,cor,ativo,reservado,ordem,chave';
/* O catálogo (v15), com a árvore quando a v19 já passou. Sem a v19,
   pedir pai_id é erro, e a lista volta plana, como era; sem a v15, vem
   vazia e quem usa cai de volta nos grupos que as fichas já têm. */
function carregarGrupos(){
  const pedir = cols => sb.from('grupos').select(cols).order('ordem').order('nome');
  return pedir(COLUNAS_GRUPO + ',pai_id,quadro,responsaveis')
    .then(r => r.error ? pedir(COLUNAS_GRUPO) : r)
    .then(r => { state.grupos = (r.data || []).filter(g => g.ativo !== false); desenharMenu(); },
          () => {});
}
const grupoPorNome = n  => (state.grupos || []).find(g => g.nome === n) || null;
/* trainee é quem tem o cargo Trainee (2.19.1, sem coluna nova): uma regra
   só, para o chip aparecer igual no quadro, na ficha e no organograma */
const ehTrainee = m => /^trainee$/i.test(String(m?.cargo || '').trim());
const chipTrainee = m => ehTrainee(m) ? ' <span class="chip mini">Trainee</span>' : '';
/* no organograma, o trainee é um ponto luminoso Plexo ao lado do nome (2.19.2) */
const pontoTrainee = m => ehTrainee(m) ? '<span class="ponto-trainee" role="img" aria-label="Trainee" title="Trainee"></span>' : '';
const grupoPorId   = id => (state.grupos || []).find(g => g.id === id) || null;
/* O grupo e os de cima, até a raiz. state.grupos só tem os ativos, então
   um grupo desativado no caminho interrompe a subida — como no banco. */
function gruposAcima(g){
  const out = [], vistos = new Set();
  for (let x = g; x && !vistos.has(x.id); x = grupoPorId(x.pai_id)){ vistos.add(x.id); out.push(x); }
  return out;
}
/* Os nomes dos grupos de uma pessoa, contando os herdados. */
function gruposEfetivos(m){
  const s = new Set();
  (m?.grupos || []).forEach(n => { s.add(n); gruposAcima(grupoPorNome(n)).forEach(g => s.add(g.nome)); });
  return s;
}
/* Por onde a pessoa chegou ao grupo: o próprio nome, se está nele pela
   ficha; senão, o grupo da ficha que fica abaixo dele. */
function viaDoGrupo(m, nome){
  if ((m?.grupos || []).includes(nome)) return nome;
  return (m?.grupos || []).find(n => gruposAcima(grupoPorNome(n)).some(g => g.nome === nome)) || null;
}

/* Os painéis de Administração. Moravam em mod-admin, mas o menu lateral
   lista cada um como subitem — e o menu existe antes de o módulo ser
   baixado. O quinto campo diz quem abre: Relatórios e E-mails são os
   que o Comitê de Seleção também precisa (a lista de e-mails dos
   candidatos e o Full mailer; programar envio é só da gestão, e a tela
   esconde). A galeria, as rotas e o menu leem daqui. */
const PAINEIS = [
  ['avisos',       'Quadro de avisos',    'Portal',   'O banner rotativo da home, com layout e ordem', podeGerir],
  ['links',        'Links úteis',         'Portal',   'Os links da coluna direita do início', podeGerir],
  ['solicitacoes', 'Solicitações',        'Portal',   'Triagem dos pedidos ao Depto. de Pessoal', can],
  ['ouvidoria',    'Ouvidoria',           'Portal',   'As mensagens anônimas, para ler e tratar', can],
  ['agendas',      'Agendas',             'Portal',   'Quem conectou o Google Agenda e como está a sincronização', can],
  ['emails',       'E-mails',             'Portal',   'Full mailer, envios programados e as pílulas de conhecimento',
                                                       () => can() || podeSelecao()],
  ['contas',       'Contas e perfis',     'Pessoas',  'Papéis de acesso, vínculo com o quadro e senha', can],
  ['acessos',      'Catálogo de acessos', 'Pessoas',  'Os sistemas, locais e documentos controlados pela NRO', can],
  ['recadastro',   'Recadastro',          'Pessoas',  'A conferência semestral dos dados: começar, encerrar e quem já fez', can],
  ['termo',        'Termo de sigilo',     'Pessoas',  'O termo do LABBIO: quem enviou, conferir e devolver', can],
  ['onboarding',   'Onboarding',          'Pessoas',  'Quem já passou por cada etapa da trilha', can],
  ['labbio',       'LABBIO',              'Pessoas',  'Os gestores do painel do LABBIO: convidar, revogar e a estrela', () => souAdmin()],
  ['grupos',       'Grupos e quadros',    'Pessoas',  'A árvore de grupos, quem está em cada um e quem enxerga cada quadro', can],
  ['importar',     'Importar planilha',   'Pessoas',  'Atualizar o quadro em massa pelo NRO-PES-005 ou pelo Excel do SOMA', can],
  ['relatorios',   'Relatórios',          'Registro', 'Portaria, assinatura, e-mails, autorizados e quadro completo',
                                                       () => can() || podeSelecao()],
  ['auditoria',    'Auditoria',           'Registro', 'Quem mudou o quê, quando', can],
  ['site',         'Site institucional',  'Conteúdo', 'Os projetos que aparecem em neurodynamics.dev', podeGerir]
];
const painelPermitido = (p) => !p[4] || p[4]();
const GRUPOS_PAINEL = ['Portal','Pessoas','Registro','Conteúdo'];

/* As abas do Processo Seletivo — também listadas pelo menu antes de o
   módulo de seleção descer. A primeira é a visão geral, em #/selecao. */
const ABAS_SELECAO = [['','Visão geral'],['candidatos','Candidatos'],['avaliacao','Avaliação'],
  ['agenda','Agenda'],['dinamica','Dinâmica'],['trainees','Trainees'],['publicacoes','Publicações'],['faq','FAQ'],
  ['config','Configurações']];

/* ---------------- Studio: o vocabulário (v23) ----------------
   O planejamento (mod-studio) e o criador (mod-criador) falam os dois
   destas listas — e módulo não depende de módulo. Por isso moram aqui.
   As colunas são as mesmas do banco (studio_publicacoes.status): "pronta"
   só se alcança pela aprovação. */
const STUDIO_STATUS = [
  ['ideia',     'Ideias',               'Esboços sem data: às vezes só uma frase e o tipo de publicação'],
  ['producao',  'Em produção',          'A arte e a legenda sendo feitas'],
  ['aprovacao', 'Em aprovação',         'Esperando o grupo aprovador'],
  ['pronta',    'Pronta para publicar', 'Aprovada; publicar na data marcada'],
  ['publicada', 'Publicada',            'No ar, com o link']
];
const STUDIO_REDES = {
  instagram:{ l:'Instagram', s:'IG',  c:'#E1306C', legenda:2200 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  linkedin: { l:'LinkedIn',  s:'IN',  c:'#3B8FE0', legenda:3000 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  youtube:  { l:'YouTube',   s:'YT',  c:'#FF4E45', legenda:5000 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  tiktok:   { l:'TikTok',    s:'TT',  c:'#25F4EE', legenda:2200 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  x:        { l:'X',         s:'X',   c:'#B8C2BE', legenda:280 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  facebook: { l:'Facebook',  s:'FB',  c:'#4C8DF6', legenda:63206 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  whatsapp: { l:'WhatsApp',  s:'WA',  c:'#25D366', legenda:0 }, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  site:     { l:'Site',      s:'WEB', c:'#CEDC00', legenda:0 } // auditar: ok, cor de dado ou de canvas, precisa ser literal
};
/* o formato da publicação — o que ela é na rede, não o tamanho da arte */
const STUDIO_FORMATOS = {
  imagem:'Imagem única', carrossel:'Carrossel', stories:'Stories', reels:'Reels / vídeo curto',
  documento:'Documento (PDF)', video:'Vídeo', texto:'Só texto, sem imagem', peca_video:'Peça para vídeo'
};
/* os pilares: por que publicar. Classificação dos blogs de conteúdo
   (educar, entreter, inspirar, conectar, convencer), com "convencer"
   dito do jeito da equipe — convidar — e o institucional, que para um
   laboratório é metade do que se publica */
const STUDIO_PILARES = {
  educar:        ['Educar',        'Ensina algo: como funciona, dicas, o que a pesquisa descobriu', '#7FA7F2'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  inspirar:      ['Inspirar',      'Frases, histórias, datas que movem, depoimentos',               '#A78BFA'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  conectar:      ['Conectar',      'Gente: aniversários, boas-vindas, bastidores, parceiros',       '#2DD4BF'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  entreter:      ['Entreter',      'Enquetes, perguntas, desafios, o lado leve da equipe',          '#F5C36A'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  institucional: ['Institucional', 'Na mídia, conquistas, projetos, artigos, avisos',               '#CEDC00'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  convidar:      ['Convidar',      'Eventos, vagas, inscrições: pede uma ação',                     '#4ADE97'] // auditar: ok, cor de dado ou de canvas, precisa ser literal
};
/* o que é a publicação. O id é também o modelo que o criador abre. */
const STUDIO_TIPOS = [
  ['publicacao',   'Publicação com foto',     'educar',        'imagem'],
  ['na_midia',     'Na mídia',                'institucional', 'imagem'],
  ['projeto',      'Projeto em foco',         'educar',        'carrossel'],
  ['aniversario',  'Aniversário',             'conectar',      'imagem'],
  ['parabens',     'Parabéns a parceiros',    'conectar',      'imagem'],
  ['boas_vindas',  'Boas-vindas',             'conectar',      'imagem'],
  ['conquista',    'Conquista',               'institucional', 'imagem'],
  ['evento',       'Evento',                  'convidar',      'imagem'],
  ['aviso',        'Aviso',                   'institucional', 'imagem'],
  ['frase',        'Frase',                   'inspirar',      'imagem'],
  ['dado',         'Dado / número',           'educar',        'imagem'],
  ['bastidores',   'Bastidores',              'conectar',      'imagem'],
  ['dicas',        'Carrossel educativo',     'educar',        'carrossel'],
  ['vaga',         'Vaga e processo seletivo','convidar',      'carrossel'],
  ['artigo',       'Artigo publicado',        'institucional', 'imagem'],
  ['agradecimento','Agradecimento',           'conectar',      'imagem'],
  ['data',         'Data comemorativa',       'inspirar',      'imagem'],
  ['depoimento',   'Depoimento',              'inspirar',      'imagem'],
  ['enquete',      'Enquete e perguntas',     'entreter',      'stories'],
  ['thumbnail',    'Thumbnail de vídeo',      'institucional', 'peca_video'],
  ['encerramento', 'Tela de encerramento',    'convidar',      'peca_video'],
  ['barra_nome',   'Barra de nome',           'institucional', 'peca_video'],
  ['cartela',      'Cartela de título',       'institucional', 'peca_video'],
  ['livre',        'Livre',                   '',              'imagem']
];
const studioTipo = id => STUDIO_TIPOS.find(t => t[0] === id) || null;

