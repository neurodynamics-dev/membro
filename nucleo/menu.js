/* ============================================================
   MENU LATERAL
   Cada espaço do portal é uma linha, com ícone; os subitens são as
   telas de dentro dele — as abas da Agenda, os quadros dos grupos da
   pessoa, as categorias de documento, cada serviço, cada painel da
   Administração. A árvore se monta no login e de novo quando os grupos
   chegam. Navegar só troca as marcas (marcarMenu), sem redesenhar:
   redesenhar tiraria o foco de quem anda pelo teclado.
   ============================================================ */
const SERVICOS_MENU = [
  ['acesso',       'Solicitação de acesso'],
  ['afastamento',  'Afastamento temporário'],
  ['reuniao_1_1',  'Reunião 1:1'],
  ['desligamento', 'Desligamento'],
  ['ouvidoria',    'Ouvidoria anônima'],
  ['outro',        'Outra solicitação']
];

/* Os quadros listados são os dos grupos de que a pessoa faz parte, na
   ordem configurada em Administração › Grupos. Os outros continuam a um
   clique, no seletor da própria tela de Atividades. */
function quadrosDoMenu(){
  const eu = state.membros.find(m => m.registro === state.perfil?.registro);
  const meus = gruposEfetivos(eu);
  return (state.grupos || []).filter(g => meus.has(g.nome) && g.prefixo && g.quadro !== false)
    .sort((a, b) => (a.ordem || 0) - (b.ordem || 0) || a.nome.localeCompare(b.nome, 'pt'));
}

function arvoreDoMenu(){
  /* o modo restrito (2.22.0): só o que a conta de quem saiu alcança */
  if (state.restrito) return [{ r:'servicos', rot:'Serviços', ic:'servicos', filhos: [
    { sub:'aproveitamento', rot:'Aproveitamento de AACC' },
    { sub:'feed', rot:'Feed da equipe' }] }];
  const quadros = quadrosDoMenu();
  const arv = [
    /* sem "Início": a logo e a casinha ao lado dela levam para lá */
    /* a agenda é uma tela só (dia, semana e mês); a página de um
       evento acende o calendário */
    { r:'agenda', rot:'Agenda', ic:'agenda', filhos: [
      { sub:'', rot:'Calendário', tambem:'^(dia|semana|mes|evento|novo|[0-9a-f-]{36})$' },
      { sub:'config', rot:'Configurações' }] },
    { r:'atividades', rot:'Atividades', ic:'quadro', filhos: [
      ...(quadros.length ? [{ rotulo:'Meus quadros' }] : []),
      ...quadros.map(g => ({ sub:g.prefixo, rot:g.nome, pf:g.prefixo })),
      ...(quadros.length ? [{ sep:true }] : []),
      { sub:'carga', rot:'Carga da equipe' }] },
    { r:'equipe', rot:'Equipe', ic:'users', filhos: [
      { sub:'', rot:'Organograma' },
      /* a ficha (#/equipe/<registro>) se abre a partir do quadro */
      ...(podeQuadro() ? [{ sub:'quadro', rot:'Quadro de pessoal', tambem:'^\\d+$' }] : []),
      { sub:'presenca', rot:'Presença' }] },
    /* os objetivos estratégicos; o que é desdobramento de um deles acende
       o dele (OT1.2 e OP1.2.3 pertencem ao OE1) */
    { r:'okrs', rot:'OKRs', ic:'alvo', filhos: (state.okrRaizes || []).map(o => ({
      sub:o.codigo, rot:o.titulo, pf:o.codigo, tambem: familiaDoOKR(o.codigo) })) },
    /* os projetos de que a pessoa faz parte; os outros, em "Todos" */
    { r:'projetos', rot:'Projetos', ic:'projeto', filhos: [
      { sub:'', rot:'Todos os projetos' },
      ...meusProjetos().map(p => ({ sub:p.codigo, rot:p.nome, pf:p.codigo })),
      /* os trabalhos (2.23.0): a lista, quem está em quê e os da pessoa */
      { sep:true },
      { sub:'trabalhos', rot:'Trabalhos', tambem:'^trb-\\d+$' },
      { sub:'alocacao', rot:'Pessoas e trabalhos' },
      ...meusTrabalhos().map(t => ({ sub:t.codigo, rot:t.referencia, pf:t.codigo }))] },
    { r:'patrimonio', rot:'Patrimônio', ic:'etiqueta', filhos: [
      /* o item tem endereço pelo código da etiqueta (#/patrimonio/K394TW-9) ou, sem etiqueta, pelo id */
      { sub:'', rot:'Inventário', tambem:'^([0-9a-f-]{36}|[A-Z][0-9]{3}[A-Z]{2}-[0-9]|ND-[0-9]{6})$' },
      { sub:'novo', rot:'Adicionar item' },
      { sub:'movimentacoes', rot:'Movimentações' },
      { sub:'inventario', rot:'Campanhas de inventário' },
      { sub:'aprovacoes', rot:'Aprovações' },
      { sub:'alertas', rot:'Relatos da consulta' },
      { sub:'etiquetas', rot:'Impressão de IDs' }] },
    /* a primeira tela é o rol inteiro; cada emissor é o mesmo rol, já
       filtrado, e a tela de um arquivo (#/arquivos/NRO-PES-007) acende o
       emissor dele. Revisar, templates, visão geral e configurações vêm
       depois, como secundários. */
    { r:'arquivos', rot:'Arquivos', ic:'pasta', filhos: [
      { sub:'', rot:'Todos os arquivos' },
      ...((state.emissores || []).length ? [{ rotulo:'Por emissor' }] : []),
      /* no menu, sem o "Departamento de": o prefixo ao lado já diz */
      ...(state.emissores || []).map(e => ({ sub:e.prefixo, pf:e.prefixo,
        rot: e.nome.replace(/^Departamento\s+(de|d[oa]s?)\s+/i, ''),
        tambem:'^nro-' + e.prefixo.toLowerCase() + '-' })),
      { sep:true },
      { sub:'revisoes', rot:'Para revisar' },
      { sub:'templates', rot:'Templates' },
      { sub:'visao', rot:'Visão geral' },
      ...(docGestor() ? [{ sub:'config', rot:'Configurações' }] : [])] },
    /* o Studio: o quadro é a primeira tela, e a página de uma
       publicação (#/studio/POST-14) acende o quadro */
    ...(podeStudio() ? [{ r:'studio', rot:'Studio', ic:'studio', filhos: [
      { sub:'', rot:'Quadro', tambem:'^post-\\d+$' },
      { sub:'calendario', rot:'Calendário' },
      { sub:'ideias', rot:'Ideias' },
      { sep:true },
      { sub:'criar', rot:'Criar publicação' },
      { sub:'modelos', rot:'Modelos' },
      { sub:'banco', rot:'Banco de imagens' },
      { sep:true },
      { sub:'config', rot:'Configurações' }] }] : []),
    /* os treinamentos: o que os seus grupos pedem é a primeira tela, e a
       página de um treinamento (#/treinamentos/NRO-TRE-003) acende ela */
    { r:'treinamentos', rot:'Treinamentos', ic:'capelo', filhos: [
      { sub:'', rot:'Para você', tambem:'^nro-tre-\\d+$' },
      { sub:'todos', rot:'Todos os treinamentos' },
      { sub:'certificados', rot:'Meus certificados', tambem:'^certificado$' },
      ...(gereTreinamentos() ? [{ sep:true }, { sub:'config', rot:'Configurações', tambem:'^(novo|gestao)$' }] : [])] },
    /* Biblioteca: o catálogo colaborativo de ferramentas (padrões, softwares, extensões, gravação de placas, saúde e pesquisa) */
    { r:'biblioteca', rot:'Biblioteca', ic:'recursos', filhos: [
      { sub:'', rot:'Todos os itens', tambem:'^(?!novo$).+' },
      { sub:'novo', rot:'Adicionar item' }] },
    /* Relações institucionais: a galeria, as conexões (mapa, tabela, kanban), as missões, o financiamento e as indicações */
    ...(podeRI() ? [{ r:'ri', rot:'Relações institucionais', ic:'rede', filhos: [
      { sub:'', rot:'Início' },
      { sub:'conexoes', rot:'Conexões', tambem:'^(\\d+|tabela|kanban|novo)$' },
      { sub:'missoes', rot:'Missões' },
      { sub:'financiamento', rot:'Financiamento' },
      { sep:true },
      { sub:'indicacoes', rot:'Indicações' }] }] : []),
    /* Meus pedidos mora aqui desde a v24: o décimo primeiro espaço não
       cabia, e o acompanhamento do que se pediu é parte de pedir. O
       que o SOMA faz sozinho, sem pedido a ninguém — a declaração, o
       registro de evento (v25) e o cofre (v27) —, tem o seu bloco,
       antes dos pedidos: é o mesmo desenho da página de Serviços. */
    /* 2.19.2: o feed, as newsletters e a Marca moram em Serviços. A Marca
       mantém o endereço dela (#/marca): o item com r próprio acende aqui */
    { r:'servicos', rot:'Serviços', ic:'servicos', outras:['marca'], filhos: [
      { sub:'', rot:'Todos os serviços' },
      { sub:'pedidos', rot:'Meus pedidos' },
      ...(tenhoPapel('lideranca') ? [{ sub:'reporte', rot:'Reporte semanal' }] : []),
      { rotulo:'Comunicação' },
      { sub:'feed', rot:'Feed da equipe' },
      { sub:'indicar', rot:'Indicar contato ou evento' },
      ...(tenhoPapel('lideranca') || state.feedEditor ? [{ sub:'newsletter', rot:'Newsletters' }] : []),
      { rotulo:'Marca' },
      { r:'marca', sub:'', rot:'Modelos', tambem:'^marca:(?!assinatura$|config$|fotos$|linkedin$)' },
      { r:'marca', sub:'fotos', rot:'Galeria de fotos' },
      { r:'marca', sub:'linkedin', rot:'Capas do LinkedIn' },
      { r:'marca', sub:'assinatura', rot:'Assinatura de e-mail' },
      ...(docGestor() ? [{ r:'marca', sub:'config', rot:'Configurações da marca' }] : []),
      { rot:'Manual da marca', href:'https://brand.neurodynamics.dev', fora:true },
      { rotulo:'Documentos e acessos' },
      { sub:'declaracao', rot:'Declaração de vínculo' },
      { sub:'biometria', rot:'Acesso ao LABBIO' },
      { sub:'eventos', rot:'Eventos e participações' },
      { sub:'cofre', rot:'Cofre de senhas' },
      { sub:'aproveitamento', rot:'Aproveitamento de AACC' },
      { sub:'dados', rot:'Meus dados' },
      ...(state.obrigacao?.recadastro?.status === 'pendente' ? [{ sub:'recadastro', rot:'Recadastro' }] : []),
      ...(state.obrigacao?.termo && state.obrigacao.termo.status !== 'nenhum' ? [{ sub:'termo', rot:'Termo de sigilo do LABBIO' }] : []),
      { rotulo:'Ao Depto. de Pessoal' },
      ...SERVICOS_MENU.map(([sub, rot]) => ({ sub, rot }))] }
  ];
  const gestao = [];
  if (ROTAS.selecao.permite()) gestao.push({ r:'selecao', rot:'Seleção', ic:'bandeira',
    filhos: ABAS_SELECAO.map(([sub, rot]) => ({ sub, rot })) });
  if (ROTAS.admin.permite()) gestao.push({ r:'admin', rot:'Administração', ic:'engrenagem',
    filhos: [
      { sub:'', rot:'Todos os painéis' },
      ...GRUPOS_PAINEL.flatMap(g => {
        const ps = PAINEIS.filter(p => p[2] === g && painelPermitido(p));
        return ps.length ? [{ rotulo:g }, ...ps.map(([sub, rot]) => ({ sub, rot }))] : [];
      })] });
  if (gestao.length) gestao[0].divisor = 'Gestão';
  return arv.concat(gestao);
}

/* OE1 → acende também em OT1.2 e OP1.2.3, que é como o código sugerido
   para um desdobramento se forma. Código fora desse padrão só acende
   quando é o próprio. */
function familiaDoOKR(cod){
  const base = String(cod || '').replace(/^[A-Za-z]+/, '');
  if (!/^\d/.test(base)) return undefined;
  return '^[a-z]+' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\.|$)';
}
/* Os objetivos estratégicos, para o menu. Sem a tabela (migração v8 não
   aplicada), OKRs fica sem subitens e a tela explica o resto. */
/* 2.19.1 (F1): quem publica no feed (admin ou NRO_MANAGERS) ganha a mesa
   editorial e a newsletter. Sem a migração, fica falso e nada muda. */
async function carregarFeedEditor(){
  const r = await sb.rpc('feed_editor').then(x => x, () => ({ error:true }));
  const ed = !r.error && r.data === true;
  if (ed !== state.feedEditor){ state.feedEditor = ed; desenharMenu(); }
}
function carregarOKRsDoMenu(){
  return sb.from('okr_objetivos').select('id,codigo,titulo,ordem,nivel,pai_id').eq('nivel', 'estrategico')
    .order('ordem').order('codigo')
    .then(r => {
      state.okrRaizes = r.error ? [] : (r.data || []).filter(o => !o.pai_id).sort((a, b) =>
        (a.ordem || 0) - (b.ordem || 0) || String(a.codigo).localeCompare(String(b.codigo), 'pt-BR', { numeric:true }));
      desenharMenu();
    }, () => {});
}

/* Projetos e emissores de arquivo, para o menu (v20). Sem a migração,
   os dois espaços ficam sem subitens e as telas explicam o que falta. */
function carregarProjetosEArquivos(){
  return Promise.all([
    sb.from('projetos').select('id,codigo,nome,grupo_id,supervisor,status,logo_semente').order('nome'),
    sb.from('doc_emissores').select('*').order('ordem').order('prefixo'),
    /* os trabalhos (2.23.0): o menu, a busca, o organograma e a ficha leem daqui */
    sb.from('trabalhos').select('id,numero,codigo,referencia,tipo,status,grupo_id,projeto_id,responsaveis').order('numero')
  ]).then(([pj, em, tb]) => {
    state.projetos  = pj.error ? [] : (pj.data || []);
    state.emissores = em.error ? [] : (em.data || []);
    state.trabalhos = tb.error ? [] : (tb.data || []);
    desenharMenu();
  }, () => {});
}
/* Os projetos em andamento de que a pessoa faz parte — pela equipe,
   que é o grupo do projeto (contando subgrupos, como sempre). */
function meusProjetos(){
  const eu = state.membros.find(m => m.registro === state.perfil?.registro);
  const meus = gruposEfetivos(eu);
  return (state.projetos || []).filter(p => p.status !== 'encerrado' && meus.has(grupoPorId(p.grupo_id)?.nome));
}
/* Os trabalhos (2.23.0): projetos pequenos, citados pelo número (TRB-5).
   A equipe é o grupo do trabalho, como num projeto; os convidados de fora
   moram à parte (mod-trabalhos). A regra de quem está em quê é uma só, e
   o menu, o organograma, a ficha e a alocação perguntam para ela. */
const TRB_ABERTO = t => !['concluido', 'cancelado'].includes(t?.status);
function projetosDe(m){
  const gs = gruposEfetivos(m);
  return (state.projetos || []).filter(p => gs.has(grupoPorId(p.grupo_id)?.nome));
}
function trabalhosDe(m){
  const gs = gruposEfetivos(m);
  return (state.trabalhos || []).filter(t => gs.has(grupoPorId(t.grupo_id)?.nome));
}
function meusTrabalhos(){
  return trabalhosDe(state.membros.find(m => m.registro === state.perfil?.registro)).filter(TRB_ABERTO);
}
/* Quem gere os trabalhos: admin, Depto. de Pessoal, liderança e o PMO.
   A mesma regra de trabalho_gestor() no banco. */
const trabalhoGestor = () => docGestor() || can();
/* As seções de Projetos: a carteira, os trabalhos e quem está em quê. */
const secoesProjetos = atual => navNivel1([['', 'Projetos', '#/projetos'], ['trabalhos', 'Trabalhos', '#/projetos/trabalhos'],
  ['alocacao', 'Pessoas e trabalhos', '#/projetos/alocacao']], atual, 'Projetos');
/* Os projetos e trabalhos de uma pessoa, em chips: o organograma e a ficha
   mostram os mesmos. */
function projetosETrabalhosHTML(m, vazio){
  const pjs = projetosDe(m).filter(p => p.status !== 'encerrado');
  const tbs = trabalhosDe(m).filter(TRB_ABERTO);
  if (!pjs.length && !tbs.length) return vazio == null ? '' : vazio;
  return `<span class="pt-chips">${pjs.map(p => `<a class="chip mini pt-pj" href="#/projetos/${esc(p.codigo)}"
      title="Projeto ${esc(p.nome)}">${logoProjeto(p.logo_semente, 16, p.nome)}${esc(p.nome)}</a>`).join('')}${tbs.map(t =>
    `<a class="chip mini pt-trb" href="#/projetos/${esc(t.codigo)}" title="${esc(t.referencia)}"><b>${esc(t.codigo)}</b>${
      esc(t.referencia)}</a>`).join('')}</span>`;
}

