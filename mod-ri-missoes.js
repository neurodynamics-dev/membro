/* ============================================================
   RELAÇÕES INSTITUCIONAIS: MISSÕES E INDICAÇÕES
     #/ri/missoes              eventos, visitas e encontros da equipe
     #/ri/missoes/<id|novo>    o formulário: antes e depois do evento
     #/ri/indicacoes           o que os membros indicam, para decidir

   Desce pela rota (mod-ri.js) e usa de lá: RI, riTopo, riJanela, riConferir,
   riCampoFichas. Quem indica usa mod-indicar.js.
   ============================================================ */
const RI_EV_NOTA = ['', 'Não valeu', 'Pouco', 'Razoável', 'Valeu', 'Valeu muito'];
const RI_IND_ST = { nova:['aberto', 'Nova'], em_analise:['andamento2', 'Em análise'], aceita:['aprovado', 'Aceita'], recusada:['recusado', 'Recusada'] };
const RI_MODAL = [['presencial', 'Presencial'], ['online', 'Online'], ['hibrido', 'Híbrido']];
const riPeriodo = e => !e.inicio ? 'Sem data' : UI.dataCurta(e.inicio) + (e.fim && e.fim !== e.inicio ? ` a ${UI.dataCurta(e.fim)}` : '');
/* o grupo de uma missão pela situação e pela data */
function riMissaoGrupo(e){
  const passou = e.inicio && (e.fim || e.inicio) < hojeISO();
  if (e.status === 'descartado') return 'Descartadas';
  if (e.status === 'participou' || (e.status === 'confirmado' && passou)) return 'Realizadas';
  return passou ? 'Passaram sem a equipe' : 'Por vir';
}
const RI_EV_GRUPOS = ['Por vir', 'Realizadas', 'Passaram sem a equipe', 'Descartadas'];

/* ---------- a lista de missões ---------- */
async function riMissoes(){
  const topo = () => riTopo('missoes', '<a class="btn solid" href="#/ri/missoes/novo">Nova missão</a>');
  const aqui = riEspera(topo());
  const [{ data, error }] = await Promise.all([sb.rpc('ri_missoes_listar'), riCarregar().catch(() => null)]);
  if (!aqui()) return;
  if (error || data?.status !== 'ok') return riFalhou(error, data);
  RI.evs = data.missoes;
  /* por vir, da mais próxima para a mais distante; o que passou, da mais recente para trás */
  const linhas = RI_EV_GRUPOS.flatMap((g, n) => RI.evs.filter(e => riMissaoGrupo(e) === g).sort((a, b) => (n ? -1 : 1) * (a.inicio || '9999').localeCompare(b.inicio || '9999')));
  $('#main').innerHTML = topo() + UI.tabela({ id:'ri-missoes', rotulo:'Missões', linhas, conta:['missão', 'missões'], nomeDe:e => e.nome, href:e => '#/ri/missoes/' + e.id, grupo:riMissaoGrupo,
    busca:{ exemplo:'Nome, local ou organizador', texto:e => [e.nome, e.local, e.organizador].filter(Boolean).join(' ') },
    filtros:[{ chave:'grupo', nome:'Momento', todos:'Todos', opcoes:RI_EV_GRUPOS.map(g => [g, g]), valor:riMissaoGrupo }, { chave:'tipo', nome:'Tipo', todos:'Todos', opcoes:RI_EV_TIPOS.filter(([k]) => RI.evs.some(e => e.tipo === k)), valor:e => e.tipo }],
    colunas:[
      { chave:'nome', nome:'Missão', cel:'nome', ordena:false, valor:e => e.nome, html:e => `${esc(e.nome)}<small>${esc([riRot(RI_EV_TIPOS, e.tipo), e.local, e.modalidade !== 'presencial' ? riRot(RI_MODAL, e.modalidade) : ''].filter(Boolean).join(', '))}</small>` },
      { chave:'quando', nome:'Quando', ordena:false, valor:riPeriodo },
      { chave:'status', nome:'Situação', ordena:false, valor:e => riRot(RI_EV_STATUS, e.status), html:e => UI.estado(RI_EV_ESTADO[e.status], riRot(RI_EV_STATUS, e.status)) },
      { chave:'equipe', nome:'Equipe', cel:'rot', ordena:false, valor:e => (e.participantes_nomes || []).filter(Boolean).join(', '), html:e => e.participantes.length ? UI.pessoas(e.participantes.map(r => state.membros?.find(m => m.registro === r) || { nome:nomeDe(r) }), 3) : '' },
      { chave:'contatos', nome:'Contatos', num:true, cel:'rot', ordena:false, valor:e => e.contatos.length },
      { chave:'avaliacao', nome:'Avaliação', cel:'nao', ordena:false, valor:e => e.avaliacao ? RI_EV_NOTA[e.avaliacao] : '', html:e => e.avaliacao ? UI.medida(e.avaliacao, 5, RI_EV_NOTA[e.avaliacao]) : '' },
      { chave:'custo', nome:'Custo previsto', escondida:true, valor:e => e.custo ?? '' }, { chave:'organizador', nome:'Organizador', escondida:true, valor:e => e.organizador || '' }, { chave:'resultados', nome:'Resultados', escondida:true, valor:e => e.resultados || '' }],
    csv:'missoes-ri.csv', vazio:{ titulo:'Nenhuma missão registrada.', acaoHtml:'<a class="btn solid" href="#/ri/missoes/novo">Nova missão</a>' } });
}

/* ---------- uma missão ---------- */
async function riMissao(sub){
  const novo = sub === 'novo', id = novo ? null : +sub, voltar = ['Missões', '#/ri/missoes'];
  const aqui = riEspera(UI.cab({ titulo:novo ? 'Nova missão' : 'Missão', voltar }));
  let e = { nome:'', tipo:'congresso', status:'prospectado', inicio:null, fim:null, local:'', modalidade:'presencial', link:'', organizador:'', objetivos:[],
    publico:'', custo:null, participantes:[], contatos:[], resultados:'', avaliacao:null, notas:'' };
  try {
    const [, r] = await Promise.all([riCarregar(), !novo && !RI.evs ? sb.rpc('ri_missoes_listar') : null]);
    if (!aqui()) return;
    if (r){ if (r.error || r.data?.status !== 'ok') return riFalhou(r.error, r.data); RI.evs = r.data.missoes; }
  } catch(x){ return aqui() && riFalhou(x); }
  if (!novo){
    e = RI.evs.find(x => x.id === id);
    if (!e){ $('#main').innerHTML = UI.cab({ titulo:'Missão', voltar }) + UI.vazio({ titulo:'Missão não encontrada.', texto:'O link pode estar errado ou a missão foi excluída.' }); return; }
  }
  const membros = riPorNome((state.membros || []).filter(m => ['Ativo', 'Em pausa / avaliação'].includes(m.status))), contatos = riPorNome(RI.d.contatos);
  const parts = new Set(e.participantes), cs = new Set(e.contatos);
  $('#main').innerHTML = UI.cab({ titulo:novo ? 'Nova missão' : e.nome, voltar, meta:novo ? [] : [UI.estado(RI_EV_ESTADO[e.status], riRot(RI_EV_STATUS, e.status)), `<span>${esc([riPeriodo(e), e.local].filter(Boolean).join(', '))}</span>`],
      acoes:novo ? [] : ['<button type="button" class="btn ghost" id="ri-ev-inter">Registrar interação</button>'] }) + `
    <form class="ri-form" id="ri-ev-form" novalidate>
      ${UI.secao({ titulo:'Evento', corpoHtml:UI.campo({ id:'ri-ev-nome', rotulo:'Nome', valor:e.nome, extra:{ maxlength:200 } }) + `<div class="form-grid tres">
          ${UI.campo({ id:'ri-ev-tipo', rotulo:'Tipo', valor:e.tipo, opcoes:RI_EV_TIPOS })}${UI.campo({ id:'ri-ev-status', rotulo:'Situação', valor:e.status, opcoes:RI_EV_STATUS })}${UI.campo({ id:'ri-ev-mod', rotulo:'Modalidade', valor:e.modalidade, opcoes:RI_MODAL })}
          ${UI.campo({ id:'ri-ev-ini', rotulo:'Início', opcional:true, tipo:'date', valor:e.inicio })}${UI.campo({ id:'ri-ev-fim', rotulo:'Fim', opcional:true, tipo:'date', valor:e.fim })}${UI.campo({ id:'ri-ev-custo', rotulo:'Custo previsto, em reais', opcional:true, tipo:'number', valor:e.custo, extra:{ min:0, step:'0.01' } })}</div>
        <div class="form-grid">${UI.campo({ id:'ri-ev-local', rotulo:'Local', opcional:true, valor:e.local, extra:{ maxlength:200 } })}${UI.campo({ id:'ri-ev-org', rotulo:'Organizador', opcional:true, valor:e.organizador, extra:{ maxlength:200 } })}</div>
        ${UI.campo({ id:'ri-ev-link', rotulo:'Página do evento', opcional:true, tipo:'url', exemplo:'https://', valor:e.link, extra:{ maxlength:500 } })}` })}
      ${UI.secao({ titulo:'Participação', corpoHtml:`<div class="fld"><span class="n-rot">Objetivos</span>${UI.escolhas({ nome:'ri-ev-obj', varias:true, rotulo:'Objetivos', valor:e.objetivos, itens:[...new Set([...RI_OBJETIVOS, ...e.objetivos])].map(o => [o, o]) })}</div>
        <div class="form-grid">${riCampoFichas({ id:'ri-ev-p', rotulo:'Equipe', opcional:true, exemplo:'Nome do membro', opcoes:membros.map(m => m.nome) })}
          ${riCampoFichas({ id:'ri-ev-c', rotulo:'Contatos', opcional:true, info:'Quem a equipe encontrou ou espera encontrar.', exemplo:'Pessoa ou organização', opcoes:contatos.map(c => c.nome) })}</div>
        ${UI.campo({ id:'ri-ev-publico', rotulo:'Público esperado', opcional:true, linhas:2, valor:e.publico, extra:{ maxlength:2000 } })}` })}
      ${UI.secao({ titulo:'Resultados', corpoHtml:UI.campo({ id:'ri-ev-res', rotulo:'Resultados', opcional:true, linhas:4, exemplo:'Contatos feitos e acordos', valor:e.resultados, extra:{ maxlength:8000 } })
        + `<div class="form-grid">${UI.campo({ id:'ri-ev-av', rotulo:'Avaliação', opcional:true, valor:e.avaliacao, opcoes:[['', 'Não avaliada'], ...[1, 2, 3, 4, 5].map(n => [n, `${n}, ${RI_EV_NOTA[n].toLowerCase()}`])] })}${UI.campo({ id:'ri-ev-notas', rotulo:'Notas', opcional:true, linhas:2, valor:e.notas, extra:{ maxlength:8000 } })}</div>` })}
      <p class="n-erro" id="ri-ev-erro" role="alert"></p>
      <div class="n-acoes ri-form-pe">${novo ? '' : '<button type="button" class="btn perigo" id="ri-ev-excluir">Excluir</button>'}<a class="btn" href="#/ri/missoes">Cancelar</a><button class="btn solid" id="ri-ev-salvar">Salvar</button></div>
    </form>`;
  const equipe = riLigarFichas('ri-ev-p', parts, { nomeDe:r => membros.find(m => m.registro === r)?.nome || nomeDe(r), achar:t => membros.find(m => norm(m.nome) === norm(t))?.registro, max:60 });
  const gente = riLigarFichas('ri-ev-c', cs, { nomeDe:i => RI.porId.get(i)?.nome || 'Contato excluído', achar:t => contatos.find(c => norm(c.nome) === norm(t))?.id, max:200 });
  $('#ri-ev-inter')?.addEventListener('click', () => riInteracaoModal([...cs]));
  $('#ri-ev-form').addEventListener('submit', async ev => {
    ev.preventDefault(); const bt = $('#ri-ev-salvar'); if (bt.getAttribute('aria-busy')) return;
    if (equipe.incluir() === false || gente.incluir() === false) return;
    const v = s => $('#' + s).value; $('#ri-ev-erro').textContent = '';
    const p = { id, nome:v('ri-ev-nome'), tipo:v('ri-ev-tipo'), status:v('ri-ev-status'), modalidade:v('ri-ev-mod'), inicio:v('ri-ev-ini') || null, fim:v('ri-ev-fim') || null,
      custo:v('ri-ev-custo') || null, local:v('ri-ev-local'), organizador:v('ri-ev-org'), link:v('ri-ev-link').trim(), objetivos:riMarcados('ri-ev-obj'), publico:v('ri-ev-publico'),
      participantes:[...parts], contatos:[...cs], resultados:v('ri-ev-res'), avaliacao:v('ri-ev-av') ? +v('ri-ev-av') : null, notas:v('ri-ev-notas') };
    if (!riConferir([['ri-ev-nome', !!p.nome.trim(), 'Informe o nome da missão.'], ['ri-ev-fim', !(p.inicio && p.fim && p.fim < p.inicio), 'O fim vem antes do início.'], ['ri-ev-link', !p.link || /^https?:\/\//i.test(p.link), 'O endereço começa por https://']])) return;
    await NRO.ocupado(bt, async () => {
      const { data, error } = await sb.rpc('ri_missao_salvar', { p });
      if (error || data?.status !== 'ok') return riRecusou(data, error, { nome:'ri-ev-nome', tipo:'ri-ev-tipo', status:'ri-ev-status', modalidade:'ri-ev-mod', fim:'ri-ev-fim', avaliacao:'ri-ev-av', link:'ri-ev-link' }, '#ri-ev-erro');
      RI.evs = null; toast(novo ? 'Missão registrada.' : 'Missão salva.'); location.replace('#/ri/missoes');
    });
  });
  $('#ri-ev-excluir')?.addEventListener('click', async x => {
    if (!await NRO.perguntar({ titulo:`Excluir ${e.nome}?`, texto:'As interações registradas nela continuam na ficha dos contatos.', botao:'Excluir', perigo:true })) return;
    NRO.ocupado(x.target, async () => {
      const { data, error } = await sb.rpc('ri_missao_excluir', { p_id:id });
      if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível excluir'), true);
      RI.evs = null; toast('Missão excluída.'); location.replace('#/ri/missoes');
    });
  });
}

/* ---------- as indicações dos membros: a fila à esquerda, a decisão ao lado ---------- */
const riIndAberta = i => ['nova', 'em_analise'].includes(i.status);
async function riIndicacoes(atual){
  const topo = () => riTopo('indicacoes');
  const aqui = atual && $('#ri-inds') ? () => location.hash === '#/ri/indicacoes' : riEspera(topo());
  const { data, error } = await sb.rpc('ri_indicacoes_listar');
  if (!aqui()) return;
  if (error || data?.status !== 'ok') return riFalhou(error, data);
  RI.inds = data.indicacoes;
  const abertas = RI.inds.filter(riIndAberta).sort((a, b) => a.criado_em.localeCompare(b.criado_em)); RI.n = abertas.length;
  if (!RI.inds.length){ $('#main').innerHTML = topo() + UI.vazio({ titulo:'Nenhuma indicação recebida.', acaoHtml:'<a class="btn ghost" href="#/servicos/indicar">Indicar contato ou evento</a>' }); return; }
  const item = i => UI.item({ onclick:`riIndAbrir(${i.id})`, dados:{ 'data-id':i.id }, iconeHtml:UI.quadro(i.tipo === 'contato' ? 'pessoa' : 'evento'), titulo:i.dados?.nome || 'Sem nome',
    detalhe:[i.autor_nome, UI.quando(i.criado_em)].filter(Boolean).join(', '), fimHtml:i.status === 'nova' ? '' : UI.estado(...RI_IND_ST[i.status]) });
  const fechadas = RI.inds.filter(i => !riIndAberta(i));
  $('#main').innerHTML = topo() + `<div class="n-duas" id="ri-inds"><nav class="n-duas-lista" aria-label="Indicações">
      <h2 class="n-rot">A analisar</h2>${UI.lista(abertas.map(item), '<p class="n-ajuda ri-ind-vazio">Nenhuma indicação a analisar.</p>')}
      ${fechadas.length ? `<h2 class="n-rot ri-ind-h">Analisadas</h2>${UI.lista(fechadas.map(item))}` : ''}</nav>
    <section class="n-duas-detalhe" id="ri-ind-det" aria-live="polite"></section></div>`;
  const abre = RI.inds.find(i => i.id === atual && riIndAberta(i)) || abertas[0] || fechadas[0];
  riIndMostrar(abre.id);
}
function riIndAbrir(id){ riIndMostrar(id); $('#ri-inds').classList.add('aberto'); $('#ri-ind-t').focus({ preventScroll:true }); if (matchMedia('(max-width:1080px)').matches) scrollTo(0, 0); }
function riIndFechar(){ $('#ri-inds').classList.remove('aberto'); }
function riIndMostrar(id){
  const i = RI.inds.find(x => x.id === id), d = i.dados || {}, contato = i.tipo === 'contato', aberta = riIndAberta(i);
  document.querySelectorAll('#ri-inds .n-item').forEach(x => x.dataset.id === String(id) ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current'));
  $('#ri-ind-det').dataset.id = id;
  $('#ri-ind-det').innerHTML = `<button type="button" class="n-voltar ri-ind-volta" onclick="riIndFechar()">${UI.ic('voltar', 'p')}Indicações</button>
    <h2 id="ri-ind-t" tabindex="-1">${esc(d.nome || 'Sem nome')}</h2>
    <p class="ri-ind-sub">${UI.estado(...RI_IND_ST[i.status])}<span>${contato ? 'Contato' : 'Evento'} indicado por ${esc(i.autor_nome || 'membro')}, ${esc(UI.quando(i.criado_em))}</span>${i.analisado_por_nome ? `<span>Analisado por ${esc(i.analisado_por_nome)}</span>` : ''}</p>
    ${UI.pares([['Motivo', esc(d.por_que || '')],
      ...(contato ? [['Quem é', esc([d.cargo, d.organizacao].filter(Boolean).join(', '))], ['Função sugerida', d.funcao && d.funcao !== 'stakeholder' ? esc(riRot(RI_FUNCOES, d.funcao)) : ''], ['Relação com quem indicou', esc(d.relacao || '')], ['Canal', esc(d.contato || '')], ['Sabe da indicação', d.sabe ? 'Sim' : 'Não informado']]
        : [['Quando e onde', esc([d.data ? UI.dataCurta(d.data) : '', d.local].filter(Boolean).join(', '))], ['Organizador', esc(d.organizador || '')], ['Página', d.link && /^https?:\/\//i.test(d.link) ? `<a href="${esc(d.link)}" target="_blank" rel="noopener">${esc(d.link)}</a>` : esc(d.link || '')]]),
      ['Resposta', esc(i.resposta || '')]])}
    ${aberta ? `<form id="ri-ind-f" novalidate>${UI.campo({ id:'ri-ind-r', rotulo:'Resposta a quem indicou', info:'Obrigatória para recusar. Quem indicou recebe um aviso a cada decisão.', linhas:3, extra:{ maxlength:1000 } })}
        <div class="n-acoes">${i.status === 'nova' ? '<button type="button" class="btn ghost" data-acao="em_analise">Iniciar análise</button>' : ''}<button type="button" class="btn ghost" data-acao="recusar">Recusar</button>
          <button class="btn solid" data-acao="aceitar">Aceitar e criar ${contato ? 'contato' : 'missão'}</button></div></form>`
      : i.contato_id ? `<div class="n-acoes"><a class="btn ghost" href="#/ri/${i.contato_id}">Abrir contato</a></div>` : i.missao_id ? `<div class="n-acoes"><a class="btn ghost" href="#/ri/missoes/${i.missao_id}">Abrir missão</a></div>` : ''}`;
  const f = $('#ri-ind-f'); if (!f) return;
  f.onsubmit = e => { e.preventDefault(); riIndDecidir(id, 'aceitar', f.querySelector('[data-acao="aceitar"]')); };
  f.querySelectorAll('[type="button"][data-acao]').forEach(b => { b.onclick = () => riIndDecidir(id, b.dataset.acao, b); });
}
async function riIndDecidir(id, acao, bt){
  if (bt.getAttribute('aria-busy')) return;
  const resp = riV('ri-ind-r');
  if (!riConferir([['ri-ind-r', acao !== 'recusar' || !!resp, 'Escreva a resposta para recusar.']])) return;
  await NRO.ocupado(bt, async () => {
    const { data, error } = await sb.rpc('ri_indicacao_decidir', { p_id:id, p_acao:acao, p_resposta:resp || null, p_criar:true });
    if (error || data?.status !== 'ok') return data?.status === 'encerrada' ? (toast('Esta indicação já foi analisada por outra pessoa.', true), riIndicacoes()) : UI.erroNoCampo('ri-ind-r', motivoRPC(data, error, 'Não foi possível salvar a decisão'));
    RI.d = null; RI.evs = null;
    toast({ aceitar:'Indicação aceita.', recusar:'Indicação recusada.', em_analise:'Indicação em análise.' }[acao]);
    if (data.contato_id) location.hash = '#/ri/' + data.contato_id + '/editar';
    else if (data.missao_id) location.hash = '#/ri/missoes/' + data.missao_id;
    else await riIndicacoes(id);
  });
}
