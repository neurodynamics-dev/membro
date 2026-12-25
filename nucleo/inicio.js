/* ============================================================
   INÍCIO
   Os avisos, o que espera a sua ação, a sua semana (a agenda e o que
   tem data: tarefas, publicações, treinamentos), o placar do LABBIO e
   as suas tarefas. Na coluna da direita, os links úteis (Administração
   › Links úteis) e o que você abriu por último neste navegador.
   ============================================================ */
const inicio = { semana:0, pedido:0, itens:[], erro:null, ini:null, treinos:null };
async function pageHome(){
  if (state.restrito) return pageHomeRestrito();
  const spin = '<div class="carregando" style="padding:26px 0"><span class="spin"></span></div>';
  $('#main').innerHTML = `
    <section id="sec-board"><div class="carregando"><span class="spin"></span></div></section>
    <section id="sec-pend"></section>
    <section id="sec-treinos"></section>
    <div class="ini-grid">
      <div class="ini-main">
        <div class="card" id="card-semana">${spin}</div>
        <div class="ini-duo">
          <div class="card" id="card-placar"><div class="head"><h3>Placar do LABBIO</h3></div>${spin}</div>
          <div class="card" id="card-tarefas"><div class="head"><h3>Suas tarefas</h3></div>${spin}</div>
        </div>
      </div>
      <aside class="ini-lado" aria-label="Atalhos">
        <div class="card" id="card-feed"><div class="head"><h3>Últimas publicações</h3><a href="#/servicos/feed">feed completo →</a></div>${spin}</div>
        <div class="card" id="card-links"><div class="head"><h3>Links úteis</h3></div>${spin}</div>
        <div class="card" id="card-recentes"></div>
      </aside>
    </div>`;
  carregarBoard();
  carregarPendenciasInicio();
  inicio.treinos = carregarTreinamentosResumo();
  carregarSemana(0);
  carregarPlacarInicio();
  carregarTarefasInicio();
  carregarLinksInicio();
  carregarFeedInicio();
  desenharRecentes();
}

/* ---------- o início do modo restrito (2.22.0) ----------
   O mesmo início, com o quadro de avisos, o calendário da equipe, as
   publicações e os links úteis. O placar, as tarefas e os abertos por
   último ficam no lugar, sob um vidro: são de quem está na equipe, e o
   banco não manda esses dados. Embaixo do vidro, só a forma de cada um.
   A faixa do alto diz por quê e leva ao aproveitamento. */
/* cada linha da forma: c círculo, q quadrado, p1 e p2 o ponto da
   prioridade, l:N barra de texto (N%), d:N texto em duas linhas, a:N
   barra de progresso, n o número à direita, caixa o destaque do placar */
const VIDRO_FORMAS = {
  placar:   ['caixa caixa caixa', 'c l:30 a:40 n', 'c l:40 a:32 n', 'c l:25 a:26 n', 'c l:35 a:18 n'],
  tarefas:  ['p1 d:62 n', 'p2 d:45 n', 'p1 d:70 n', 'p2 d:52 n'],
  recentes: ['q d:55', 'q d:40', 'q d:65']
};
function cardVidro(id, titulo, forma){
  const linha = l => `<span>${l.split(' ').map(t => { const [k, w] = t.split(':');
    return `<i class="${k}"${w ? ` style="--w:${w}%"` : ''}></i>`; }).join('')}</span>`;
  return `<div class="card ini-vidro" id="${id}">
    <div class="head"><h3>${esc(titulo)}</h3></div>
    <div class="vidro-forma" aria-hidden="true">${VIDRO_FORMAS[forma].map(linha).join('')}</div>
    <div class="vidro"><span class="selo">${ic('cadeado')}<b>Só para quem está na equipe</b></span></div></div>`;
}
function pageHomeRestrito(){
  const spin = '<div class="carregando" style="padding:26px 0"><span class="spin"></span></div>';
  $('#main').innerHTML = `
    <section id="sec-board"><div class="carregando"><span class="spin"></span></div></section>
    <section id="sec-pend"><div class="pend-faixa"><a class="pend-i" id="pend-restrito" href="#/servicos/aproveitamento">${ic('capelo')}
      <span class="tx"><b>Sua conta está no modo restrito</b>
      <span class="ds">Quem saiu da equipe pede aqui o aproveitamento de AACC e acompanha os avisos, o calendário e as publicações</span></span>
      <span class="go">Aproveitamento de AACC →</span></a></div></section>
    <div class="ini-grid">
      <div class="ini-main">
        <div class="card" id="card-semana">${spin}</div>
        <div class="ini-duo">${cardVidro('card-placar', 'Placar do LABBIO', 'placar')}${cardVidro('card-tarefas', 'Suas tarefas', 'tarefas')}</div>
      </div>
      <aside class="ini-lado" aria-label="Atalhos">
        <div class="card" id="card-feed"><div class="head"><h3>Últimas publicações</h3><a href="#/servicos/feed">feed completo →</a></div>${spin}</div>
        <div class="card" id="card-links"><div class="head"><h3>Links úteis</h3></div>${spin}</div>
        ${cardVidro('card-recentes', 'Abertos por último', 'recentes')}
      </aside>
    </div>`;
  carregarBoard();
  carregarSemana(0);
  carregarLinksInicio();
  carregarFeedInicio();
}

/* ---------- o que espera a sua ação, fora dos quadros ----------
   Evento registrado esperando a sua aprovação (v25) e senha do cofre
   para trocar — vencida, vencendo ou exposta por quem saiu (v27). Só
   aparece quando há; sem as migrações, não aparece nada. */
async function carregarPendenciasInicio(){
  if (!state.perfil?.registro) return;
  const conta = nome => sb.rpc(nome).then(r => r.error ? 0 : (Number(r.data) || 0), () => 0);
  const eu = state.membros.find(m => m.registro === state.perfil.registro);
  /* sem foto (nem na ficha, nem no repositório de fotos): enviar é um
     clique, e a equipe inteira passa a reconhecer a pessoa (2.17.0) */
  const [ev, cf, foto, ac] = await Promise.all([conta('eventos_ext_pendentes'), conta('cofre_pendencias'),
    eu ? temFoto(eu) : Promise.resolve(null), conta('aacc_pendentes')]);
  const el = $('#sec-pend'); if (!el) return;
  const it = [];
  if (foto === false) it.push(`<a class="pend-i" id="pend-foto" href="#" onclick="modalFoto(${eu.registro});return false">${ic('camera')}
    <span class="tx"><b>Você ainda não tem foto no SOMA</b>
    <span class="ds">Aparece no menu, nos cartões, no placar e na sua ficha</span></span>
    <span class="go">Enviar foto →</span></a>`);
  if (ev) it.push(`<a class="pend-i" href="#/servicos/eventos/aprovar">${ic('evento')}
    <span class="tx"><b>${ev === 1 ? 'Um evento aguarda' : ev + ' eventos aguardam'} aprovação</b>
    <span class="ds">Registro de participação da equipe</span></span>
    <span class="go">Aprovar →</span></a>`);
  if (ac) it.push(`<a class="pend-i" href="#/servicos/aproveitamento/aprovar">${ic('capelo')}
    <span class="tx"><b>${ac === 1 ? 'Um pedido de aproveitamento aguarda' : ac + ' pedidos de aproveitamento aguardam'} a sua decisão</b>
    <span class="ds">Relatório de AACC, na etapa do seu grupo</span></span>
    <span class="go">Decidir →</span></a>`);
  if (cf) it.push(`<a class="pend-i" href="#/servicos/cofre">${ic('cofre')}
    <span class="tx"><b>${cf === 1 ? 'Uma senha' : cf + ' senhas'} do cofre para trocar</b>
    <span class="ds">Prazo vencido, a vencer ou exposta por quem saiu</span></span>
    <span class="go">Trocar →</span></a>`);
  el.innerHTML = it.length ? `<div class="pend-faixa">${it.join('')}</div>` : '';
}

/* ---------- os treinamentos que esperam por você ----------
   Só aparece quando há obrigatório por fazer: o início é o seu dia, e
   treinamento em dia não é pendência. Sem a v24, não aparece nada. */
function carregarTreinamentosMeus(){
  if (!state.perfil?.registro) return Promise.resolve();
  return sb.rpc('treinamentos_meus')
    .then(r => { if (!r.error && Array.isArray(r.data)) state.treMeus = r.data; }, () => {});
}
async function carregarTreinamentosResumo(){
  /* a do login, na primeira vez; depois, lida de novo a cada início —
     quem acabou de concluir não pode ver o treinamento como pendente */
  const doLogin = state.treMeusPronto; state.treMeusPronto = null;
  await (doLogin || carregarTreinamentosMeus());
  const el = $('#sec-treinos'); if (!el) return;
  const pend = (state.treMeus || []).filter(t => t.obrigatorio && t.situacao !== 'concluido');
  if (!pend.length){ el.innerHTML = ''; return; }
  const st = { andamento:'Em andamento', vencido:'Vencido, refazer', nova_revisao:'Nova revisão, refazer' };
  el.innerHTML = `<div class="card tre-inicio">
    <div class="head"><h3>${ic('capelo')} Treinamentos obrigatórios <span class="n">${pend.length}</span></h3>
      <a href="#/treinamentos">todos os seus →</a></div>
    <div class="tre-inicio-l">${pend.slice(0, 3).map(t => {
      const pct = t.n_modulos ? Math.round(100 * (t.feitos || 0) / t.n_modulos) : 0;
      return `<a class="tre-inicio-i" href="#/treinamentos/${esc(t.codigo)}">
        <span class="cod">${esc(t.codigo)}</span><span class="tt">${esc(t.titulo)}</span>
        <span class="st">${st[t.situacao] || 'Não começado'}, ${t.feitos || 0} de ${t.n_modulos} módulos</span>
        <span class="tre-prog"><i style="width:${pct}%"></i></span>
        <span class="go">${t.situacao === 'andamento' ? 'Continuar' : t.situacao === 'pendente' ? 'Começar' : 'Refazer'} →</span></a>`; }).join('')}</div>
    ${pend.length > 3 ? `<a class="small tre-inicio-mais" href="#/treinamentos">e mais ${pend.length - 3}…</a>` : ''}</div>`;
}

/* "5 min atrás", "2 semanas atrás": a distância até agora, sem a data cheia (2.19.2) */
function tempoAtras(iso){
  const t = new Date(iso).getTime(); if (!iso || isNaN(t)) return '';
  const s = Math.max(0, (Date.now() - t) / 1000), n = (v, um, varios) => `${v} ${v === 1 ? um : varios} atrás`;
  if (s < 60) return 'agora';
  if (s < 3600) return `${Math.floor(s / 60)} min atrás`;
  if (s < 86400) return n(Math.floor(s / 3600), 'hora', 'horas');
  const d = Math.floor(s / 86400);
  if (d < 7) return d === 1 ? 'ontem' : n(d, 'dia', 'dias');
  if (d < 30) return n(Math.floor(d / 7), 'semana', 'semanas');
  if (d < 365) return n(Math.floor(d / 30), 'mês', 'meses');
  return n(Math.floor(d / 365), 'ano', 'anos');
}
/* ---------- as últimas publicações (2.19.1, F1) ----------
   Quatro linhas, sem imagem nem reação. Sem a migração ou com erro, o card some. */
async function carregarFeedInicio(){
  const el = $('#card-feed'); if (!el) return;
  try{
    const r = await sb.rpc('feed_lista', { p_limite:4 });
    if (r.error || !Array.isArray(r.data)){ el.remove(); return; }
    el.innerHTML = `<div class="head"><h3>Últimas publicações</h3><a href="#/servicos/feed">feed completo →</a></div>`
      + (r.data.length ? r.data.map(f => `<a class="feed-ini-i" href="#/servicos/feed/${esc(f.id)}">
          <span class="tt">${esc(f.titulo)}</span><time class="dt" datetime="${esc(f.publicado_em || '')}" title="${esc(fmtDT(f.publicado_em))}">${tempoAtras(f.publicado_em)}</time></a>`).join('')
        : '<p class="small muted">Nada publicado ainda.</p>');
  }catch(_){ el.remove(); }
}

/* ---------- links úteis ----------
   Os da Administração › Links úteis (portal_links, v29). Sem a
   migração, os quatro de sempre. Só entra endereço http(s) ou do
   próprio portal (#/…): o banco recusa o resto, e aqui também. */
const LINKS_PADRAO = [
  { titulo:'Site institucional', url:'https://neurodynamics.dev', descricao:'neurodynamics.dev', grupo:'Institucional' },
  { titulo:'Manual da marca', url:'https://brand.neurodynamics.dev', descricao:'Marca, cores e tipografia', grupo:'Institucional' },
  { titulo:'Processo seletivo', url:'https://selecao.neurodynamics.dev', descricao:'Inscrições e etapas', grupo:'Institucional' },
  { titulo:'GitHub', url:'https://github.com/neurodynamics-dev', descricao:'Código dos sistemas', grupo:'Ferramentas' }
];
const linkSeguro = u => /^(https?:\/\/|#\/)/i.test(String(u || '').trim());
async function carregarLinksInicio(){
  const r = state.restrito ? { data: state.restrito.links }
    : await sb.from('portal_links').select('titulo,url,descricao,grupo,ordem').eq('ativo', true).order('ordem')
      .then(x => x, () => ({ error:true }));
  const el = $('#card-links'); if (!el) return;
  /* no modo restrito, link do portal só para o que essa conta abre */
  const abre = u => !state.restrito || !/^#\//.test(u.trim()) || rotaRestritaOk({ r:u.trim().split('/')[1], sub:u.trim().split(/[/?]/)[2] || null });
  const links = (r.error ? LINKS_PADRAO : (r.data || [])).filter(l => linkSeguro(l.url) && abre(l.url));
  const grupos = [];
  links.forEach(l => { const g = l.grupo || ''; let x = grupos.find(y => y[0] === g); if (!x) grupos.push(x = [g, []]); x[1].push(l); });
  el.innerHTML = `<div class="head"><h3>Links úteis</h3>${podeGerir() ? `<a class="ini-cfg" href="#/admin/links" title="Editar os links" aria-label="Editar os links">${ic('engrenagem')}</a>` : ''}</div>
    ${links.length ? grupos.map(([g, ls]) => `${g ? `<div class="ini-grp">${esc(g)}</div>` : ''}${ls.map(l => {
      const ext = !/^#\//.test(l.url);
      return `<a class="ini-lk" href="${esc(l.url.trim())}"${ext ? ' target="_blank" rel="noopener"' : ''}>
        <span class="tx"><b>${esc(l.titulo)}</b>${l.descricao ? `<span>${esc(l.descricao)}</span>` : ''}</span>${ic(ext ? 'externo' : 'chevron')}</a>`; }).join('')}`).join('')
      : '<p class="small muted">Nenhum link.</p>'}`;
}

/* ---------- abertos por último ----------
   Guardados neste navegador, por conta: a tela, o espaço e quando.
   A agenda conta como uma tela só, seja qual for o dia ou a visão. */
const RECENTES_MAX = 8;
const chaveRecentes = () => 'nd.recentes.' + (state.perfil?.registro || state.perfil?.id || 'conta');
function lerRecentes(){
  try { const v = JSON.parse(localStorage.getItem(chaveRecentes()) || '[]'); return Array.isArray(v) ? v : []; }
  catch(e){ return []; }
}
function registrarRecente(rt){
  if (!state.perfil || rt.r === 'home') return;
  const agendaCal = rt.r === 'agenda' && (!rt.sub || /^(dia|semana|mes)$/.test(rt.sub));
  const h = agendaCal ? '#/agenda' : (location.hash || '').split('?')[0];
  if (!/^#\/[\w\-\/.%]*$/.test(h)) return;
  const no = espacosDoMenu().flatMap(b => b.itens).find(n => new RegExp(n.casa).test(caminhoAtual()));
  const h1 = ($('#main h1')?.textContent || '').replace(/\s+/g, ' ').trim();
  const titulo = (agendaCal ? 'Calendário' : h1 || no?.rot || rt.r).slice(0, 80);
  const espaco = no?.rot || (rt.r === 'admin' ? 'Administração' : '');
  const lista = [{ h, t: titulo, s: espaco === titulo ? '' : espaco, i: no?.ic || '', em: Date.now() },
    ...lerRecentes().filter(x => x.h !== h)].slice(0, RECENTES_MAX);
  try { localStorage.setItem(chaveRecentes(), JSON.stringify(lista)); } catch(e){}
}
function desenharRecentes(){
  const el = $('#card-recentes'); if (!el) return;
  const lista = lerRecentes().filter(x => x && /^#\//.test(x.h));
  el.innerHTML = `<div class="head"><h3>Abertos por último</h3>${lista.length ? '<button class="ini-limpar" onclick="limparRecentes()">Limpar</button>' : ''}</div>
    ${lista.length ? lista.map(x => `<a class="ini-rc" href="${esc(x.h)}">
      <span class="ic-q">${ic(ICONS[x.i] ? x.i : 'historico')}</span>
      <span class="tx"><b>${esc(x.t)}</b><span>${[x.s, fmtQuando(new Date(x.em).toISOString())].filter(Boolean).map(esc).join(', ')}</span></span></a>`).join('')
      : '<p class="small muted">Nenhuma tela recente.</p>'}`;
}
function limparRecentes(){ try { localStorage.removeItem(chaveRecentes()); } catch(e){} desenharRecentes(); }

/* ---------- o rodapé ----------
   Fora do início: o próximo compromisso (7 dias), quem está no LABBIO
   e a sua sequência. Lê de novo a cada 5 minutos, no máximo. */
const rodape = { em:0, dados:null, lendo:null };
async function atualizarRodape(rt){
  const el = $('#ft-vivo'); if (!el) return;
  if (rt.r === 'home' || !state.perfil || state.restrito){ el.hidden = true; return; }
  if (!rodape.dados || Date.now() - rodape.em > 5 * 60e3){
    rodape.lendo ||= lerRodape().finally(() => { rodape.lendo = null; });
    await rodape.lendo;
  }
  if (route().r === 'home') return;
  desenharRodape();
}
async function lerRodape(){
  const agora = new Date(), hoje = hojeISO();
  const [itens, rec, placar] = await Promise.all([
    carregarItens(hoje, isoDia(new Date(Date.now() + 7 * 864e5))).catch(() => []),
    sb.from('presencas').select('registro,registrado_em').gte('registrado_em', new Date(Date.now() - 4 * 36e5).toISOString())
      .order('registrado_em', { ascending:false }).limit(100).then(x => x.data || [], () => []),
    placarLABBIO(1)
  ]);
  const hm = agora.toTimeString().slice(0, 5);
  const prox = itens.filter(i => i.origem === 'evento' && i.minha_resposta !== 'nao' && (i.sou_convidado || i.sou_dono)
      && (i.data_inicio > hoje || (i.data_inicio === hoje && (!i.hora_inicio || (i.hora_fim || i.hora_inicio).slice(0, 5) >= hm))))
    .sort((a, b) => a.data_inicio.localeCompare(b.data_inicio) || String(a.hora_inicio || '').localeCompare(String(b.hora_inicio || '')))[0] || null;
  rodape.dados = { prox, agora:[...new Set(rec.map(r => r.registro))], eu: placar && !placar.erro ? placar.eu : null, placar: !!(placar && !placar.erro) };
  rodape.em = Date.now();
}
function desenharRodape(){
  const el = $('#ft-vivo'), d = rodape.dados; if (!el || !d) return;
  const pessoas = d.agora.map(r => (state.membros || []).find(m => m.registro === r) || { registro:r, nome:'Registro ' + r });
  const p = d.prox;
  const quando = p ? (p.data_inicio === hojeISO() ? 'Hoje' : maiuscula(dataHora(p.data_inicio, 12*60)
      .toLocaleDateString('pt-BR', { weekday:'short', day:'numeric', month:'short' }).replace(/\./g, '')))
    + (p.hora_inicio ? ', ' + p.hora_inicio.slice(0, 5) : '') : '';
  el.innerHTML = `
    <a class="ft-t" href="${p ? '#/agenda/evento/' + esc(p.ref) : '#/agenda'}">${ic('agenda')}
      <span class="tx"><span class="k">Próximo compromisso</span>
        <b>${p ? esc(p.titulo || '(sem título)') : 'Nenhum nos próximos 7 dias'}</b>${p ? `<span class="q">${esc(quando)}</span>` : ''}</span></a>
    <a class="ft-t" href="#/equipe/presenca">${ic('local')}
      <span class="tx"><span class="k">No LABBIO agora</span><b>${d.agora.length} ${d.agora.length === 1 ? 'pessoa' : 'pessoas'}</b></span>
      <span class="av">${pessoas.slice(0, 4).map(m => avatarFoto(m, 24, 9)).join('')}</span></a>
    <a class="ft-t" href="#/equipe/presenca">${ic('fogo')}
      <span class="tx"><span class="k">Sua sequência</span>
        <b>${d.eu ? `${d.eu.atual} ${d.eu.atual === 1 ? 'dia útil' : 'dias úteis'}` : d.placar ? 'Sem registro' : 'Indisponível'}</b>
        ${d.eu?.posicao ? `<span class="q">${d.eu.posicao}º no ranking do mês</span>` : ''}</span></a>`;
  el.hidden = false;
}
function modalAtalhos(){
  const k = (...ks) => `<span class="ks">${ks.map(x => `<kbd>${x}</kbd>`).join(' ou ')}</span>`;
  abreModal(`<h3>Atalhos do teclado</h3>
    <div class="atl">
      <h4>Em qualquer tela</h4>
      ${k('/', 'Ctrl K')}<span>Buscar</span>
      ${k('Esc')}<span>Fechar a janela, o menu ou a busca</span>
      <h4>Na agenda</h4>
      ${k('T')}<span>Hoje</span>
      ${k('D')}<span>Dia</span>
      ${k('S')}<span>Semana</span>
      ${k('M')}<span>Mês</span>
      ${k('J', '→')}<span>Próximo período</span>
      ${k('K', '←')}<span>Período anterior</span>
      ${k('C')}<span>Criar evento</span>
    </div>
    <div class="acts"><button class="btn solid" onclick="fechaModal()">Fechar</button></div>`);
}

/* Os layouts do quadro de avisos: cada um é uma banda ou um widget do
   design system. A mesma função desenha o quadro da Início e a prévia do
   editor (mod-admin.js). */
const AVISO_LAYOUTS = {
  padrao:    { nome:'Padrão',         tag:'Aviso',            dica:'Vidro sóbrio: título e uma frase.' },
  destaque:  { nome:'Banda verde',    tag:'Quadro de avisos', dica:'A banda da marca, para o que importa.' },
  hero:      { nome:'Hero',           tag:'Em destaque',      dica:'Título grande com uma palavra em Synapse: *assim*.' },
  urgente:   { nome:'Urgente',        tag:'Urgente',          dica:'Borda e marca em Critical. Só para o que não espera.' },
  evento:    { nome:'Evento',         tag:'Evento',           dica:'Bloco de data à esquerda.' },
  contagem:  { nome:'Contagem',       tag:'Contagem',         dica:'Dias que faltam para a data do evento.' },
  numero:    { nome:'Número',         tag:'Em números',       dica:'Um valor grande (o campo Valor) e o que ele mede.' },
  progresso: { nome:'Progresso',      tag:'Meta',             dica:'Porcentagem em barra (o campo Valor, de 0 a 100).' },
  conquista: { nome:'Conquista',      tag:'Conquista',        dica:'Acento Synapse para celebrar.' },
  lista:     { nome:'Lista',          tag:'Lista',            dica:'Cada linha do corpo vira um item (até 6).' },
  citacao:   { nome:'Citação',        tag:'Citação',          dica:'O corpo é a frase; o título, quem disse.' },
  festas:    { nome:'Boas festas',    tag:'Boas festas',      dica:'A árvore de neurônios, com sinais e neve. *palavra* em Synapse.' }
};
const AVISO_FAMILIAS = ['cortex','ion','neuron','glia','retina','nexo','dendrito','lumen','ritmo','impulso','plexo','iris'];
const AVISO_NOME_FAMILIA = {cortex:'Cortex',ion:'Ion',neuron:'Neuron',glia:'Glia',retina:'Retina',nexo:'Nexo',dendrito:'Dendrito',
  lumen:'Lumen',ritmo:'Ritmo',impulso:'Impulso',plexo:'Plexo',iris:'Iris'};
/* *palavra* no título vira a palavra em Synapse (hero) */
const avisoTitulo = (t, destaca) => { const e = esc(t || '');
  return destaca ? e.replace(/\*([^*]+)\*/g, '<em>$1</em>') : e.replace(/\*/g, ''); };
function avisoDiasAte(a){
  const d = a.data_evento || a.data_inicio; if (!d) return null;
  const hoje = new Date(); hoje.setHours(12,0,0,0);
  return Math.round((new Date(d + 'T12:00') - hoje) / 86400000);
}
function avisoMes(a){
  const d = a.data_evento || a.data_inicio; const dt = d ? new Date(d + 'T12:00') : null;
  return dt ? { d: dt.getDate(), m: MES_CURTO[dt.getMonth()], a: dt.getFullYear() } : null;
}
/* 2.42.0: a arte do layout festas. Uma árvore feita de rede neural: os nós
   piscam em cascata, os sinais correm pelas ligações e a neve são pontos de
   sinal caindo. Tudo em CSS (soma.css); com movimento reduzido, fica parada. */
const FESTAS_NOS = [[160,36],[140,80],[182,76],[118,124],[160,118],[204,128],[96,172],[138,166],[182,170],[226,174],
  [74,220],[116,214],[160,222],[204,212],[248,222]];
const FESTAS_FILAS = [[0],[1,2],[3,4,5],[6,7,8,9],[10,11,12,13,14]];
function avisoArteFestas(){
  const N = FESTAS_NOS, ls = [];
  for (let f = 1; f < FESTAS_FILAS.length; f++)
    for (const i of FESTAS_FILAS[f]){
      const acima = FESTAS_FILAS[f-1].slice().sort((a,b) => Math.abs(N[a][0]-N[i][0]) - Math.abs(N[b][0]-N[i][0])).slice(0, 2);
      for (const j of acima) ls.push([j, i]);
    }
  for (let f = 1; f < FESTAS_FILAS.length; f++){ const r = FESTAS_FILAS[f]; for (let k = 1; k < r.length; k++) if (k % 2) ls.push([r[k-1], r[k]]); }
  const cores = ['syn','ion','ink','syn','ion'];
  const linhas = ls.map(([a,b],k) => `<line x1="${N[a][0]}" y1="${N[a][1]}" x2="${N[b][0]}" y2="${N[b][1]}"/>`
    + (k % 3 === 0 ? `<line class="sinal" style="--d:${(k*0.37%3).toFixed(2)}s" x1="${N[a][0]}" y1="${N[a][1]}" x2="${N[b][0]}" y2="${N[b][1]}"/>` : '')).join('');
  const nos = N.slice(1).map(([x,y],k) => `<circle class="no ${cores[k%5]}" style="--d:${(k*0.23).toFixed(2)}s" cx="${x}" cy="${y}" r="${k%4===0?5.5:4}"/>`).join('');
  const neve = Array.from({length:18}, (_,k) => `<circle class="floco" style="--x:${(k*53)%320}px;--d:${(k*0.71%6).toFixed(2)}s;--t:${6+k%5}s" cx="0" cy="-10" r="${k%3?1.3:2}"/>`).join('');
  return `<svg class="festas-arte" viewBox="0 0 320 300" aria-hidden="true" focusable="false">
    <defs><radialGradient id="festas-brilho"><stop offset="0" stop-color="var(--synapse)" stop-opacity=".9"/><stop offset="1" stop-color="var(--synapse)" stop-opacity="0"/></radialGradient></defs>
    <g class="neve">${neve}</g>
    <g class="rede">${linhas}</g>
    <path class="tronco" d="M160 222 L160 262 M146 262 L174 262"/>
    <g class="nos">${nos}</g>
    <circle class="halo" cx="${N[0][0]}" cy="${N[0][1]}" r="30" fill="url(#festas-brilho)"/>
    <path class="estrela" transform="translate(${N[0][0]} ${N[0][1]})" d="M0 -13 L3.6 -4.2 L13 -4 L5.6 2.2 L8 12 L0 6.4 L-8 12 L-5.6 2.2 L-13 -4 L-3.6 -4.2 Z"/>
  </svg>`;
}
function slideAviso(a){
  const L = AVISO_LAYOUTS[a.layout] ? a.layout : 'padrao';
  const fam = AVISO_FAMILIAS.includes(a.familia) ? ' fam f-' + a.familia : '';
  const escura = L === 'hero' || L === 'destaque' || L === 'festas';
  const link = a.link_url ? `<div class="acts"><a class="btn ${escura ? 'solid' : 'ghost'}"
      href="${esc(a.link_url)}" target="_blank" rel="noopener">${esc(a.link_rotulo || 'Saiba mais')}</a></div>` : '';
  const corpo = a.corpo ? `<p>${esc(a.corpo)}</p>` : '';
  const tag = `<span class="sl-tag">${AVISO_LAYOUTS[L].tag}</span>`;
  const cls = `sl-base sl-${L}${fam}${L === 'hero' || L === 'festas' ? ' ilha-escura' : ''}`;
  const titulo = (conteudo) => `<h2>${conteudo}</h2>`;
  if (L === 'evento'){
    const q = avisoMes(a);
    const quando = q ? `<div class="quando"><div class="d">${q.d}</div><div class="m">${q.m}</div><div class="a">${q.a}</div></div>` : '';
    return `<div class="${cls}">${quando}<div class="txt">${tag}${titulo(avisoTitulo(a.titulo))}${corpo}${link}</div></div>`;
  }
  if (L === 'contagem'){
    const n = avisoDiasAte(a);
    const num = n == null ? '?' : n > 0 ? String(n) : n === 0 ? 'Hoje' : 'Passou';
    const un = n == null ? 'sem data' : n === 1 ? 'dia' : n > 1 ? 'dias' : '';
    return `<div class="${cls}"><div class="w-num">${num}${un ? `<small>${un}</small>` : ''}</div>
      <div class="txt">${tag}${titulo(avisoTitulo(a.titulo))}${corpo}${link}</div></div>`;
  }
  if (L === 'numero'){
    return `<div class="${cls}"><div class="w-num">${esc(a.valor || '0')}</div>
      <div class="txt">${tag}${titulo(avisoTitulo(a.titulo))}${corpo}${link}</div></div>`;
  }
  if (L === 'progresso'){
    const v = Math.max(0, Math.min(100, parseFloat(String(a.valor || '0').replace(',', '.')) || 0));
    return `<div class="${cls}">${tag}<div class="w-num">${String(Math.round(v))}<small>%</small></div>
      <div class="progresso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v)}"><div class="fill" style="width:${v}%"></div></div>
      ${titulo(avisoTitulo(a.titulo))}${corpo}${link}</div>`;
  }
  if (L === 'lista'){
    const itens = String(a.corpo || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6);
    return `<div class="${cls}">${tag}${titulo(avisoTitulo(a.titulo))}
      ${itens.length ? `<ul class="sl-itens">${itens.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}${link}</div>`;
  }
  if (L === 'citacao'){
    const frase = a.corpo || a.titulo || '';
    return `<div class="${cls}">${tag}<blockquote>${esc(frase)}</blockquote>${a.corpo && a.titulo ? `<cite>${esc(a.titulo)}</cite>` : ''}${link}</div>`;
  }
  if (L === 'festas'){
    return `<div class="${cls}"><div class="txt">${tag}${titulo(avisoTitulo(a.titulo, true))}${corpo}${link}</div>${avisoArteFestas()}</div>`;
  }
  if (L === 'hero'){
    return `<div class="${cls}"><div class="blob b1"></div><div class="blob b2"></div>
      <div class="txt">${tag}${titulo(avisoTitulo(a.titulo, true))}${corpo}${link}</div></div>`;
  }
  const h = L === 'conquista' ? `<b>${avisoTitulo(a.titulo)}</b>` : avisoTitulo(a.titulo);
  return `<div class="${cls}">${tag}${titulo(h)}${corpo}${link}</div>`;
}
/* 2.19.2: os avisos passam em rodízio; a grade saiu */
function modoBoard(){ return 'rodizio'; }
async function carregarBoard(){
  /* no modo restrito, os avisos vieram com inicio_restrito() */
  const { data, error } = state.restrito ? { data: state.restrito.avisos } : await sb.from('portal_avisos').select('*')
    .order('ordem').order('criado_em', {ascending:false});
  const el = $('#sec-board'); if(!el) return;
  if (error){
    el.innerHTML = `<div class="aviso-box err">Não foi possível carregar o quadro de avisos: ${esc(error.message)}.
      A migração <b>soma_v10_portal.sql</b> já foi aplicada?</div>`;
    return;
  }
  state.avisos = data || [];
  desenharBoard();
}
function desenharBoard(){
  const el = $('#sec-board'); if(!el) return;
  pararBoard();
  if (!state.avisos.length){ el.innerHTML = ''; return; }
  const grade = modoBoard() === 'grade', n = state.avisos.length;
  const largos = new Set(['hero','destaque']);
  el.innerHTML = `
    <div class="board ${grade ? 'grade' : ''}" id="board" ${grade ? '' : 'aria-roledescription="carrossel"'}
         onmouseenter="pausarBoard()" onmouseleave="retomarBoard()">
      ${state.avisos.map((a,i)=>`<div class="slide ${i===0 || grade ? 'on' : ''} ${grade && largos.has(a.layout) ? 'larga' : ''}" data-ix="${i}">${slideAviso(a)}</div>`).join('')}
    </div>
    ${n>1 ? `
    <div class="board-ctl">
      ${grade ? '' : `<div class="board-dots">${state.avisos.map((_,i)=>
        `<button class="${i===0?'on':''}" data-dot="${i}" aria-label="Aviso ${i+1}" onclick="irBoard(${i})"></button>`).join('')}</div>`}
      ${grade ? '' : `<div class="board-arrows">
        <button aria-label="Aviso anterior" onclick="passoBoard(-1)">‹</button>
        <button aria-label="Próximo aviso" onclick="passoBoard(1)">›</button>
      </div>`}
    </div>` : ''}`;
  state.board.ix = 0;
  if (!grade) iniciarBoard();
}
function mostrarSlide(ix){
  const n = state.avisos.length; if(!n) return;
  state.board.ix = ((ix % n) + n) % n;
  document.querySelectorAll('#board .slide').forEach(s =>
    s.classList.toggle('on', Number(s.dataset.ix)===state.board.ix));
  document.querySelectorAll('[data-dot]').forEach(d =>
    d.classList.toggle('on', Number(d.dataset.dot)===state.board.ix));
}
function iniciarBoard(){
  pararBoard();
  if (state.avisos.length<2) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  state.board.timer = setInterval(()=>{ if(!document.hidden) mostrarSlide(state.board.ix+1); }, 8000);
}
function pararBoard(){ if(state.board.timer){ clearInterval(state.board.timer); state.board.timer=null; } }
function pausarBoard(){ pararBoard(); }
function retomarBoard(){ iniciarBoard(); }
function irBoard(i){ mostrarSlide(i); iniciarBoard(); }
function passoBoard(n){ mostrarSlide(state.board.ix+n); iniciarBoard(); }

/* ---------- a sua semana ----------
   Segunda a domingo, como a semana da Agenda: os eventos, o calendário
   da equipe, as ausências, as entrevistas do PS que a pessoa conduz e o
   que tem data (tarefas, publicações, treinamentos). A barra de cada dia
   é o tempo em eventos e entrevistas nas 24 horas do dia. Embaixo, os
   convites sem resposta dos próximos 45 dias. */
async function carregarSemana(passo){
  inicio.semana = passo ? inicio.semana + passo : 0;
  const pedido = ++inicio.pedido;
  const ini = inicioDaSemana(new Date()); ini.setDate(ini.getDate() + 7 * inicio.semana);
  const fim = new Date(ini); fim.setDate(ini.getDate() + 6);
  const ate = new Date(Math.max(fim, Date.now() + 45 * 864e5));
  const r = await carregarAgendaPessoal(isoDia(ini), isoDia(ate), inicio.treinos);
  if (pedido !== inicio.pedido) return;
  inicio.itens = r.itens; inicio.erro = r.erro; inicio.ini = ini;
  desenharSemana();
}
function tituloSemana(a, b){
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} a ${b.getDate()} de ${MESES_LONGOS[b.getMonth()]}`;
  return `${a.getDate()} de ${MESES_LONGOS[a.getMonth()]} a ${b.getDate()} de ${MESES_LONGOS[b.getMonth()]}`;
}
/* Minutos nas 24 horas, sem contar duas vezes intervalos sobrepostos. */
function minutosOcupados(itens){
  const e0 = 0, e1 = 24 * 60;
  const ivs = itens.filter(i => !i.dia && i.hi != null).map(i => [Math.max(i.hi, e0), Math.min(i.hf ?? i.hi + 60, e1)])
    .filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let tot = 0, ca = -1, cb = -1;
  for (const [a, b] of ivs){ if (a > cb){ tot += cb - ca; ca = a; cb = b; } else cb = Math.max(cb, b); }
  return tot + (cb - ca);
}
const duracaoTexto = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`;
function desenharSemana(){
  const el = $('#card-semana'); if (!el || !inicio.ini) return;
  const dias = [...Array(7)].map((_, i) => { const d = new Date(inicio.ini); d.setDate(d.getDate() + i); return d; });
  const hoje = hojeISO(), de = isoDia(dias[0]), ate = isoDia(dias[6]);
  const exp = 24 * 60;
  const daSemana = inicio.itens.filter(i => i.de <= ate && i.ate >= de);
  const nEv = daSemana.filter(i => i.camada === 'eventos').length;
  const nEnt = daSemana.filter(i => i.camada === 'entrevistas').length;
  const nOutros = daSemana.filter(i => ['tarefas', 'publicacoes', 'treinamentos'].includes(i.camada)).length;
  /* no modo restrito a Agenda não abre: o calendário fica só para ler */
  const ag = !state.restrito;
  const chip = i => {
    const cls = ['ini-ev', i.dia ? 'dia' : '', i.convidado && i.resposta === 'pendente' ? 'pend' : '', i.resposta === 'nao' ? 'nao' : ''].filter(Boolean).join(' ');
    const tag = i.href && ag ? 'a' : 'span';
    return `<${tag} class="${cls}"${tag === 'a' ? ` href="${esc(i.href)}"` : ''} style="--cc:${esc(i.cor)}" title="${esc(i.titulo)}">
      ${i.dia ? '' : `<span class="h">${minHHMM(i.hi)}</span>`}<span class="t">${esc(i.titulo)}</span></${tag}>`;
  };
  const colunas = dias.map(d => {
    const iso = isoDia(d);
    const doDia = daSemana.filter(i => i.de <= iso && i.ate >= iso)
      .sort((a, b) => (b.dia - a.dia) || ((a.hi ?? 0) - (b.hi ?? 0)));
    const ocup = minutosOcupados(doDia.filter(i => i.camada === 'eventos' || i.camada === 'entrevistas'));
    const pct = Math.min(100, Math.round(100 * ocup / exp));
    const fds = isoDow(d) > 5;
    return `<div class="ini-dia${iso === hoje ? ' hoje' : ''}${fds ? ' fds' : ''}${iso < hoje ? ' passou' : ''}">
      <${ag ? `a href="#/agenda/dia/${iso}"` : 'span'} class="ini-dh"><span class="dw">${DIAS_SEMANA[isoDow(d) - 1]}</span><span class="dn">${d.getDate()}</span></${ag ? 'a' : 'span'}>
      <span class="ini-carga" title="${ocup ? duracaoTexto(ocup) + ' em compromissos' : 'Sem compromissos no expediente'}"><i style="width:${pct}%"></i></span>
      <div class="ini-evs">${doDia.slice(0, 4).map(chip).join('')}
        ${doDia.length > 4 ? `<${ag ? `a href="#/agenda/dia/${iso}"` : 'span'} class="ini-mais">mais ${doDia.length - 4}</${ag ? 'a' : 'span'}>` : ''}</div></div>`;
  }).join('');
  const convites = inicio.itens.filter(i => i.camada === 'eventos' && i.convidado && i.resposta === 'pendente' && i.ate >= hoje)
    .sort((a, b) => a.de.localeCompare(b.de) || (a.hi ?? 0) - (b.hi ?? 0));
  const quando = i => dataHora(i.de, 12*60).toLocaleDateString('pt-BR', { weekday:'short', day:'numeric', month:'short' }).replace(/\./g, '')
    + (i.dia ? '' : ', ' + minHHMM(i.hi));
  el.innerHTML = `<div class="head ini-sem-topo">
      <h3>${inicio.semana === 0 ? 'Esta semana' : tituloSemana(dias[0], dias[6])}</h3>
      <span class="ini-sem-res">${nEv} ${nEv === 1 ? 'evento' : 'eventos'}${nEnt ? `, ${nEnt} ${nEnt === 1 ? 'entrevista' : 'entrevistas'}` : ''}${
        nOutros ? `, ${nOutros} ${nOutros === 1 ? 'prazo' : 'prazos'}` : ''}</span>
      <span class="ini-sem-nav">
        ${inicio.semana ? '<button class="btn ghost mini" onclick="carregarSemana(0)">Hoje</button>' : ''}
        ${ibtn('back', 'Semana anterior', 'carregarSemana(-1)', 'sm')}${ibtn('chevron', 'Próxima semana', 'carregarSemana(1)', 'sm')}
        ${ag ? `<a class="btn ghost mini" href="#/agenda/semana/${de}">Agenda</a>` : ''}</span></div>
    ${inicio.erro ? `<div class="aviso-box err" style="margin-bottom:12px">A agenda não carregou: ${esc(inicio.erro.message || String(inicio.erro))}</div>` : ''}
    ${!state.perfil?.registro ? '<div class="aviso-box info" style="margin-bottom:12px">Conta sem vínculo com um registro de membro: convites e tarefas não aparecem.</div>' : ''}
    <div class="ini-semana">${colunas}</div>
    ${convites.length ? `<div class="ini-conv-l"><div class="ini-grp">Convites sem resposta</div>${convites.slice(0, 4).map(i => `<div class="ini-conv">
        <span class="pt" style="--cc:${esc(i.cor)}"></span>
        <a class="t" href="${esc(i.href)}">${esc(i.titulo)}</a><span class="q">${esc(quando(i))}</span>
        <span class="rsvp">${[['vou', 'Sim'], ['talvez', 'Talvez'], ['nao', 'Não']].map(([k, l]) =>
          `<button onclick="responderConvite('${esc(i.ref)}','${k}', this)">${l}</button>`).join('')}</span></div>`).join('')}
      ${convites.length > 4 ? `<a class="small muted" href="#/agenda">e mais ${convites.length - 4}</a>` : ''}</div>` : ''}`;
}
async function responderConvite(id, resposta, bt){
  bt?.closest('.rsvp')?.querySelectorAll('button').forEach(b => b.disabled = true);
  const { data, error } = await sb.rpc('agenda_responder', { p_id: id, p_resposta: resposta });
  if (error || data?.status !== 'ok'){
    bt?.closest('.rsvp')?.querySelectorAll('button').forEach(b => b.disabled = false);
    return toast(motivoRPC(data, error, 'Não foi possível responder'), true);
  }
  toast('Resposta registrada.');
  inicio.itens.forEach(i => { if (i.ref === id && i.camada === 'eventos') i.resposta = resposta; });
  desenharSemana();
}

/* ---------- as suas tarefas ----------
   As do quadro de Atividades em que você é o responsável, ou uma das
   outras pessoas atribuídas (2.17.0), e que não estão concluídas: as
   atrasadas e as de prazo mais perto primeiro. */
const PRIORIDADE_COR = { baixa:'var(--dim)', media:'var(--info)', alta:'var(--warn)', urgente:'var(--bad)' };
const STATUS_TAREFA = { backlog:'Backlog', a_fazer:'A fazer', fazendo:'Em andamento', revisao:'Em revisão' };
/* as minhas tarefas abertas: responsável ou incluída. Sem a 2.17.0 não há
   a coluna das pessoas, e a leitura volta a ser só a de responsável. */
function lerMinhasTarefas(eu, ajusta){
  const aj = ajusta || (q => q);
  const base = () => sb.from('atividades').select('id,codigo,titulo,prazo,status,prioridade')
    .neq('status', 'concluida').eq('arquivada', false).limit(200);
  return aj(base().or(`responsavel.eq.${eu},pessoas.cs.{${eu}}`))
    .then(r => r.error ? aj(base().eq('responsavel', eu)) : r);
}
async function carregarTarefasInicio(){
  const eu = state.perfil?.registro;
  const r = eu ? await lerMinhasTarefas(eu).then(x => x, e => ({ error:e }))
    : { data:[] };
  const el = $('#card-tarefas'); if (!el) return;
  const head = n => `<div class="head"><h3>Suas tarefas${n ? ` <span class="n">${n}</span>` : ''}</h3><a href="#/atividades">Atividades</a></div>`;
  if (r.error){ el.innerHTML = head() + `<p class="small muted">${esc(r.error.message || 'Não carregou.')}</p>`; return; }
  const hoje = hojeISO();
  const ts = (r.data || []).filter(t => t.status !== 'backlog').sort((a, b) =>
    (a.prazo ? 0 : 1) - (b.prazo ? 0 : 1) || String(a.prazo || '').localeCompare(String(b.prazo || '')) || String(a.codigo).localeCompare(String(b.codigo)));
  el.innerHTML = head(ts.length) + (ts.length ? `<div class="ini-tfs">${ts.slice(0, 6).map(t => {
      const pz = t.prazo ? String(t.prazo).slice(0, 10) : null, atraso = pz && pz < hoje;
      return `<a class="ini-tf" href="#/atividades/card/${encodeURIComponent(t.codigo)}">
        <span class="pt" style="--cc:${PRIORIDADE_COR[t.prioridade] || 'var(--dim)'}" title="Prioridade ${esc(t.prioridade || '')}"></span>
        <span class="tx"><b>${esc(t.titulo)}</b><span>${esc(t.codigo)}, ${esc(STATUS_TAREFA[t.status] || t.status)}</span></span>
        <span class="pz${atraso ? ' atraso' : pz === hoje ? ' hoje' : ''}">${pz ? (pz === hoje ? 'hoje' : fmtD(pz)) : 'sem prazo'}</span></a>`; }).join('')}</div>
      ${ts.length > 6 ? `<a class="small muted" href="#/atividades">e mais ${ts.length - 6}</a>` : ''}`
    : '<p class="small muted">Nenhuma tarefa aberta.</p>');
}

/* ---------- o placar do LABBIO ----------
   O ranking do mês (dias com check-in) e as sequências em dias úteis
   (labbio_placar, v29). O início e Equipe › Presença desenham o mesmo. */
function placarLABBIO(limite){
  return sb.rpc('labbio_placar', { p_limite: limite || 10 })
    .then(r => r.error ? { erro: r.error } : (r.data || null), e => ({ erro: e }));
}
function placarHTML(p, n){
  if (!p) return '<p class="small muted">Sem dados.</p>';
  if (p.erro) return `<p class="small muted">${/labbio_placar/.test(p.erro.message || '')
    ? 'Falta aplicar a migração db/v29_presenca_e_inicio.sql.' : esc(p.erro.message || 'O placar não carregou.')}</p>`;
  const eu = state.perfil?.registro;
  const mes = MESES_LONGOS[Number(String(p.mes || '').slice(5, 7)) - 1] || 'mês';
  const pessoa = x => (state.membros || []).find(m => m.registro === x.registro) || { registro: x.registro, nome: x.nome || 'Registro ' + x.registro };
  const nome = x => { const ps = String(pessoa(x).nome || '').split(' ').filter(Boolean); return ps.length > 1 ? ps[0] + ' ' + ps[ps.length - 1] : ps[0] || ''; };
  const rk = (p.ranking || []).slice(0, n), sq = (p.sequencias || []).slice(0, n);
  const teto = Math.max(1, p.dias_uteis_mes || 0, ...rk.map(r => r.dias));
  const linha = (x, i, valor, barra) => `<li class="${x.registro === eu ? 'eu' : ''}">
    <span class="pos">${i + 1}</span>${avatarFoto(pessoa(x), 26, 10)}<span class="nm">${esc(nome(x))}</span>
    ${barra != null ? `<span class="bar"><i style="width:${barra}%"></i></span>` : ''}<span class="v">${valor}</span></li>`;
  const me = p.eu;
  return `${me ? `<div class="plc-eu">
      <div><b>${me.posicao ? me.posicao + 'º' : '–'}</b><span>posição em ${esc(mes)}</span></div>
      <div><b>${me.dias}</b><span>${me.dias === 1 ? 'dia' : 'dias'} no mês</span></div>
      <div><b>${ic('fogo')}${me.atual}</b><span>sequência${me.recorde ? `, recorde ${me.recorde}` : ''}</span></div></div>` : ''}
    <div class="plc-cols">
      <div><div class="ini-grp">${ic('trofeu')} Ranking de ${esc(mes)}</div>
        ${rk.length ? `<ol class="plc-l">${rk.map((r, i) => linha(r, i, r.dias, Math.round(100 * r.dias / teto))).join('')}</ol>`
          : '<p class="small muted">Nenhum check-in no mês.</p>'}</div>
      <div><div class="ini-grp">${ic('fogo')} Sequências</div>
        ${sq.length ? `<ol class="plc-l">${sq.map((s, i) => linha(s, i, s.atual)).join('')}</ol>`
          : '<p class="small muted">Nenhuma sequência em curso.</p>'}</div></div>`;
}
async function carregarPlacarInicio(){
  const [p, rec] = await Promise.all([placarLABBIO(10),
    sb.from('presencas').select('registro,registrado_em').gte('registrado_em', new Date(Date.now() - 4 * 36e5).toISOString())
      .order('registrado_em', { ascending:false }).limit(100).then(x => x, () => ({ data:[] }))]);
  const el = $('#card-placar'); if (!el) return;
  const agora = [...new Set((rec.data || []).map(r => r.registro))];
  const pessoas = agora.map(r => (state.membros || []).find(m => m.registro === r) || { registro:r, nome:'Registro ' + r });
  el.innerHTML = `<div class="head"><h3>Placar do LABBIO ${dica('Ranking: dias com check-in no mês. Sequência: dias úteis seguidos com check-in; fim de semana e feriado não contam nem quebram, e o dia de hoje sem check-in ainda não quebra.')}</h3>
      <a href="#/equipe/presenca">Presença</a></div>
    <a class="plc-agora" href="#/equipe/presenca"><span class="av">${pessoas.slice(0, 5).map(m => avatarFoto(m, 24, 9)).join('')}</span>
      <span><b>${agora.length}</b> no LABBIO agora</span></a>
    ${placarHTML(p, 5)}`;
}

