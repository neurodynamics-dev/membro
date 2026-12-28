/* ============================================================
   O MENU: os dados. O desenho mora em menu-desenho.js.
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

/* ============================================================
   OS ESPAÇOS
   Dez lugares, em três blocos. O endereço diz onde a pessoa está: cada
   filho acende no próprio href e nos endereços que casam com "tambem"
   (expressão sobre o caminho sem o "#/"). Só o espaço aberto mostra os
   filhos. Quem não pode gerir um espaço não vê a porta dele.
   ============================================================ */
const PEDIDOS_ANTIGOS = 'acesso|afastamento|reuniao_1_1|desligamento|ouvidoria|outro|indicar';
function espacosDoMenu(){
  const f = (rot, href, tambem, n) => ({ rot, href, tambem, n });
  /* o modo restrito (2.22.0): só o que a conta de quem saiu alcança */
  if (state.restrito) return [{ itens:[
    { k:'home', rot:'Início', ic:'inicio', href:'#/', casa:'^$' },
    { k:'pedidos', rot:'Aproveitamento de AACC', ic:'pedido', href:'#/servicos/aproveitamento', casa:'^servicos/aproveitamento' },
    { k:'pessoas', rot:'Publicações', ic:'pessoas', href:'#/servicos/feed', casa:'^servicos/feed' }] }];
  const gere = docGestor(), adm = can(), c = state.contagens || {};
  const gestao = [
    ...(adm ? [f('Painel', '#/admin', '^admin$')] : []),
    ...(podeSelecao() ? [f('Seleção', '#/selecao', '^selecao')] : []),
    ...(podeRI() ? [f('Relações institucionais', '#/ri', '^ri')] : []),
    ...(tenhoPapel('lideranca') || state.feedEditor ? [f('Comunicação', '#/servicos/newsletter', '^servicos/newsletter')] : []),
    ...(podeQuadro() ? [f('Relatórios', '#/admin/relatorios', '^admin/relatorios')] : []),
    /* os ajustes do portal, por último: mexe-se pouco. O Comitê de Seleção também tem os seus */
    ...(adm || podeSelecao() ? [f('Configurações', '#/admin/config', '^admin/(?!relatorios)')] : [])];
  return [
    { nome:'Meu dia', itens:[
      { k:'home', rot:'Início', ic:'inicio', href:'#/', casa:'^$' },
      { k:'caixa', rot:'Caixa', ic:'caixa', href:'#/caixa', casa:'^caixa', n:c.caixa, filhos:[
        f('Para decidir', '#/caixa', null, c.decidir), f('Para fazer', '#/caixa/fazer', null, c.fazer),
        f('Avisos', '#/caixa/avisos', null, c.avisos), f('Encerradas', '#/caixa/resolvidos')] },
      { k:'agenda', rot:'Agenda', ic:'agenda', href:'#/agenda', casa:'^agenda', filhos:[
        f('Calendário', '#/agenda', '^agenda(?!/config)'), f('Configurações', '#/agenda/config', '^agenda/config')] },
      { k:'atividades', rot:'Atividades', ic:'atividades', href:'#/atividades', casa:'^atividades', filhos:[
        f('Minhas', '#/atividades', '^atividades$'), ...quadrosDoMenu().map(g => f(g.nome, '#/atividades/' + g.prefixo)), f('Carga da equipe', '#/atividades/carga')] },
      ...(state.restrito || state.perfil?.registro == null ? [] : [{ k:'acompanhamento', rot:'Acompanhamento', ic:'checklist', href:'#/acompanhamento', casa:'^(acompanhamento|servicos/reporte)', filhos:[
        f('Ferramentas', '#/acompanhamento', '^acompanhamento/(pcm|perma|link)'), ...(lidero() ? [f('Reporte semanal', '#/servicos/reporte', '^servicos/reporte')] : []),
        f('Reuniões gerais', '#/acompanhamento/reunioes', '^acompanhamento/reunioes'), f('Ocorrências', '#/acompanhamento/ocorrencias', '^acompanhamento/(ocorrencias|processo)'),
        ...(state.obrigacao?.acomp?.gere ? [f('Gestão das ferramentas', '#/acompanhamento/gestao/reporte', '^acompanhamento/gestao')] : [])] }])] },
    { nome:'Equipe', itens:[
      { k:'pedidos', rot:'Solicitações', ic:'pedido', href:'#/pedidos', casa:'^(pedidos|servicos(?!/(newsletter|reporte|feed|cofre)))', filhos:[
        f('Nova solicitação', '#/pedidos', `^(pedidos/novo|servicos$|servicos/(${PEDIDOS_ANTIGOS}|declaracao|eventos|biometria|aproveitamento|dados|recadastro|termo))`),
        f('Minhas solicitações', '#/pedidos/meus', '^(pedidos/(?!novo|atendimento|fluxos)|servicos/pedidos)'),
        ...(gere || adm || c.atender ? [f('Atendimento', '#/pedidos/atendimento', null, c.atender)] : []),
        ...(gere || adm ? [f('Fluxos de aprovação', '#/pedidos/fluxos', '^pedidos/fluxos')] : [])] },
      { k:'pessoas', rot:'Pessoas', ic:'pessoas', href:'#/pessoas', casa:'^(pessoas|equipe|treinamentos|servicos/feed)', filhos:[
        f('Diretório', '#/pessoas', '^(pessoas/\\d+|equipe/(quadro|\\d+))'), f('Organograma', '#/pessoas/organograma', '^equipe$'),
        f('Presença', '#/pessoas/presenca', '^equipe/presenca'),
        f('Treinamentos', '#/treinamentos', '^treinamentos'), f('Publicações', '#/pessoas/publicacoes', '^servicos/feed'),
        ...(gere || adm ? [f('Entradas e saídas', '#/pessoas/entrada', '^pessoas/entrada')] : [])] },
      { k:'acessos', rot:'Acessos', ic:'acessos', href:'#/acessos', casa:'^(acessos|servicos/cofre)', filhos:[
        f('Meus acessos', '#/acessos'), f('Sistemas', '#/acessos/sistemas', '^acessos/sistemas'),
        f('Cofre de senhas', '#/acessos/cofre', '^(acessos/cofre|servicos/cofre)'),
        ...(adm ? [f('Contas', '#/acessos/contas', '^acessos/contas')] : []),   /* convidar e bloquear conta é de quem administra: o banco nega aos demais */
        ...(gere || adm ? [f('Agentes', '#/acessos/agentes', '^acessos/agentes'),
          f('Revisões', '#/acessos/revisoes', '^acessos/revisoes'), f('Registro', '#/acessos/registro')] : [])] },
      { k:'diretorio', rot:'Diretório Ativo', ic:'grupo', href:'#/diretorio', casa:'^diretorio', filhos:[
        f('Meus grupos', '#/diretorio', '^diretorio/solicitar'), f('Grupos', '#/diretorio/grupos', '^diretorio/grupos'), f('Recursos', '#/diretorio/recursos'),
        ...(gere || adm ? [f('Conexões', '#/diretorio/conexoes', '^diretorio/conexoes')] : [])] },
      { k:'recursos', rot:'Recursos', ic:'recursos', href:'#/arquivos', casa:'^(arquivos|patrimonio|biblioteca|marca|interface)', filhos:[
        f('Arquivos', '#/arquivos', '^arquivos'), f('Patrimônio', '#/patrimonio', '^patrimonio'),
        f('Biblioteca', '#/biblioteca', '^biblioteca'), f('Marca', '#/marca', '^marca'), f('Interface', '#/interface', '^interface')] },
      { k:'projetos', rot:'Projetos', ic:'projetos', href:'#/projetos', casa:'^(projetos|okrs)', filhos:[
        f('Carteira', '#/projetos', '^projetos/(?!trabalhos|alocacao|objetivos|trb-)'), f('Trabalhos', '#/projetos/trabalhos', '^projetos/trb-'),
        f('Pessoas e trabalhos', '#/projetos/alocacao'), f('Objetivos', '#/projetos/objetivos', '^(okrs|projetos/objetivos)')] }] },
    ...(gestao.length ? [{ nome:'Gestão', itens:[
      { k:'gestao', rot:'Gestão', ic:'gestao', href:gestao[0].href, casa:'^(admin|selecao|ri|servicos/newsletter)', filhos:gestao }] }] : [])
  ];
}
/* Os outros sistemas do ecossistema: mesma conta, mesma linguagem. */
const PLATAFORMAS = [
  { nome:'SOMA', texto:'Pessoas, acessos e solicitações', aqui:true },
  { nome:'Projects', texto:'Gestão de projetos', href:'https://projects.neurodynamics.dev' },
  { nome:'Studio', texto:'Publicações e banco de imagens', href:'#/studio', se:() => podeStudio() },
  { nome:'LABBIO', texto:'Laboratório e sala', href:'https://membro.neurodynamics.dev/labbio' },
  { nome:'Brand', texto:'Manual e peças da marca', href:'https://brand.neurodynamics.dev' },
  { nome:'Auth', texto:'Verificação de documentos', href:'https://auth.neurodynamics.dev' },
  { nome:'Site', texto:'neurodynamics.dev', href:'https://neurodynamics.dev' }];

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

