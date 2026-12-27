/* ============================================================
   RELAÇÕES INSTITUCIONAIS (2.19.2, telas da 3.0): só NRO_RELAC e
   NRO_COORD_OFFICE. As partes da tela e o arquivo de cada uma:
     #/ri                   a visão geral: próximos passos, estágios e quem
                            está sem conversa
     #/ri/conexoes          o mapa (a rede de contatos)     mod-ri-mapa.js
     #/ri/tabela            a tabela de todos
     #/ri/kanban            o quadro pelo estágio da conexão
     #/ri/<id>              a ficha de uma pessoa ou organização
     #/ri/<id>/editar , #/ri/novo  o formulário             mod-ri-contato.js
     #/ri/missoes[/<id|novo>]      eventos, visitas e encontros
     #/ri/indicacoes        o que os membros indicam        mod-ri-missoes.js
     #/ri/financiamento     os editais                      mod-ri-financiamento.js
   O banco é db/2.19.2_ri.sql: tudo passa pelas funções ri_*. Mapa, tabela e
   quadro são o mesmo dado (ri_dados) visto de jeitos diferentes.
   ============================================================ */

/* a função de cada contato para a NRO: a cor no mapa, das famílias da marca */
const RI_FUNCOES = [
  ['stakeholder', 'Stakeholder', '--pia-3'], ['parceiro', 'Parceiro', '--neuron'],
  ['investidor', 'Investidor', '--lumen'], ['fomento', 'Fomento e editais', '--ritmo'],
  ['academia', 'Academia', '--retina'], ['governo', 'Governo e reguladores', '--nexo'],
  ['saude', 'Saúde e clínica', '--ion'], ['empresa', 'Empresa', '--dendrito'],
  ['mentor', 'Mentor', '--iris'], ['imprensa', 'Imprensa', '--plexo'],
  ['fornecedor', 'Fornecedor', '--glia'], ['membro', 'Membro da NRO', '--acento'],
  ['ex_membro', 'Ex-membro', '--pia-2'], ['apoiador', 'Apoiador', '--cortex-medio'],
  ['concorrente', 'Concorrente', '--impulso']];
/* a qualidade da conexão: as colunas do quadro */
const RI_ESTAGIOS = [
  ['identificado', 'Identificado', 'Sabemos quem é; ainda sem contato.'],
  ['primeiro_contato', 'Primeiro contato', 'Já houve uma conversa ou apresentação.'],
  ['conhecendo', 'Conhecendo', 'Trocas em andamento; entendendo a pessoa.'],
  ['interesses_definidos', 'Interesses definidos', 'Sabemos o que cada lado quer.'],
  ['colaborando', 'Colaborando', 'Há algo concreto acontecendo junto.'],
  ['parceria', 'Parceria', 'Relação firme, de confiança e recorrente.'],
  ['pausado', 'Em pausa', 'Esfriou ou não é o momento.']];
const RI_PROX = ['', 'Distante', 'Conhecido', 'Próximo', 'Muito próximo', 'Aliado'];
const RI_INTER = [['reuniao', 'Reunião'], ['email', 'E-mail'], ['ligacao', 'Ligação'], ['mensagem', 'Mensagem'], ['evento', 'Evento'],
  ['visita', 'Visita'], ['apresentacao', 'Apresentação'], ['outro', 'Outro']];
const RI_EV_TIPOS = [['congresso', 'Congresso'], ['feira', 'Feira'], ['rodada', 'Rodada de negócios'], ['pitch', 'Pitch ou demo day'],
  ['reuniao', 'Reunião institucional'], ['visita', 'Visita técnica'], ['workshop', 'Workshop'], ['premiacao', 'Premiação'],
  ['edital', 'Edital ou chamada'], ['outro', 'Outro']];
const RI_EV_STATUS = [['prospectado', 'Prospectado'], ['avaliando', 'Avaliando'], ['confirmado', 'Confirmado'], ['participou', 'Participou'], ['descartado', 'Descartado']];
const RI_CANAIS = [['email', 'E-mail'], ['telefone', 'Telefone'], ['linkedin', 'LinkedIn'], ['site', 'Site'], ['instagram', 'Instagram'], ['outro', 'Outro']];
const RI_TAGS_REL = ['Trabalho', 'Acadêmica', 'Investimento', 'Mentoria', 'Família', 'Amizade', 'Influência', 'Fornecimento', 'Ex-colegas', 'Conflito'];
const RI_OBJETIVOS = ['Conhecer stakeholders', 'Apresentar a NRO', 'Alinhar interesses', 'Captar recursos', 'Buscar parceiros', 'Recrutar', 'Aprender', 'Divulgar'];

/* a marca de cada estágio e a família da cor de cada função, para o quadro */
const RI_ESTADO = { identificado:'aberto', primeiro_contato:'andamento1', conhecendo:'andamento1', interesses_definidos:'andamento2', colaborando:'andamento3', parceria:'aprovado', pausado:'cancelado' };
const RI_TOM = { parceiro:'neuron', investidor:'lumen', fomento:'ritmo', academia:'retina', governo:'nexo', saude:'ion', empresa:'dendrito', mentor:'iris', imprensa:'plexo', fornecedor:'glia', concorrente:'impulso' };
const RI_EV_ESTADO = { prospectado:'aberto', avaliando:'andamento2', confirmado:'andamento3', participou:'aprovado', descartado:'cancelado' };
/* sem conversa há mais do que isto, o contato aparece na visão geral */
const RI_FRIO = 60;
const RI_PARTES = [['geral', 'Visão geral', '#/ri'], ['conexoes', 'Conexões', '#/ri/conexoes'], ['missoes', 'Missões', '#/ri/missoes'], ['financiamento', 'Financiamento', '#/ri/financiamento'], ['indicacoes', 'Indicações', '#/ri/indicacoes']];

const riRot = (lista, k) => (lista.find(x => x[0] === k) || [k, k])[1];
const riCor = f => `var(${(RI_FUNCOES.find(x => x[0] === f) || RI_FUNCOES[0])[2]})`;
/* o vazio dentro de uma seção: uma linha, no tamanho do texto */
const riNada = t => `<p class="ri-nada">${esc(t)}</p>`;
const riBola = c => `<span class="ri-bola${c.natureza === 'organizacao' ? ' q' : ''}" style="background:${riCor(c.funcao)}"></span>`;
const riConta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const riPorNome = l => l.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
const riDias = d => d ? Math.round((new Date(hojeISO() + 'T12:00:00') - new Date(d + 'T12:00:00')) / 864e5) : null;
const riV = id => ($('#' + id)?.value ?? '').trim();
const riFiltroVazio = () => ({ q:'', funcoes:[], natureza:'', org:'', estagio:'', prox:1, conex:0, tag:'', sinal:'', resp:'', inativos:false });

const RI = { d:null, vista:'mapa', f:riFiltroVazio(), painel:false, pos:null, vistaMapa:null, ligar:false, evs:null, inds:null, n:0 };

async function riCarregar(forcar){
  if (RI.d && !forcar) return RI.d;
  const { data, error } = await sb.rpc('ri_dados');
  if (error || data?.status !== 'ok') throw new Error(data?.status || error?.message || 'erro');
  RI.d = data;
  RI.n = data.indicacoes_novas || 0;
  RI.porId = new Map(data.contatos.map(c => [c.id, c]));
  /* conexões de cada um: as relações e o vínculo pessoa ↔ organização */
  RI.grau = new Map(data.contatos.map(c => [c.id, 0]));
  data.relacoes.forEach(r => { RI.grau.set(r.a, (RI.grau.get(r.a) || 0) + 1); RI.grau.set(r.b, (RI.grau.get(r.b) || 0) + 1); });
  data.contatos.forEach(c => { if (c.organizacao_id && RI.porId.has(c.organizacao_id)){
    RI.grau.set(c.id, RI.grau.get(c.id) + 1); RI.grau.set(c.organizacao_id, (RI.grau.get(c.organizacao_id) || 0) + 1); } });
  return data;
}

/* ---------- o que as telas de RI usam em comum ---------- */
const riTopo = (parte, acoes) => UI.cab({ titulo:'Relações institucionais', info:'Só o NRO_RELAC e o NRO_COORD_OFFICE veem esta área. Registre apenas o necessário à finalidade institucional.', acoes:[].concat(acoes || []) })
  + UI.secoes(RI_PARTES.map(([k, t, h]) => [k, t, h, k === 'indicacoes' ? RI.n : 0]), parte, 'Relações institucionais');
const riSemPermissao = () => { $('#main').innerHTML = UI.cab({ titulo:'Relações institucionais' })
  + UI.nota('atencao', '<b>Acesso restrito a Relações institucionais.</b><p>Entra quem está no grupo NRO_RELAC ou NRO_COORD_OFFICE.</p>'); };
const riErro = e => { $('#main').innerHTML = UI.cab({ titulo:'Relações institucionais' })
  + UI.nota('erro', `<b>Os dados de relações institucionais não abriram.</b><p>${esc(e?.message || 'Erro do banco')}. Se continuar, avise a administração.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="render(route())">Tentar de novo</button></div>`); };
const riFalhou = (e, d) => (e?.message || d?.status) === 'sem_permissao' ? riSemPermissao() : riErro(e || { message:d?.status });
/* mostra a espera e devolve como saber se a pessoa ainda está nesta tela */
const riEspera = html => { const m = $('#main'); m.innerHTML = html + UI.esqueleto(6); const el = m.lastElementChild; return () => el.isConnected; };
/* o próximo passo, com o atraso à vista */
function riQuando(d){
  const n = riDias(d); if (n == null) return '';
  const t = n === 0 ? 'vence hoje' : UI.prazo(d);
  return n > 0 ? UI.estado('vencido', t) : n >= -7 ? UI.estado('espera', t) : `<span class="n-ajuda">${esc(t)}</span>`;
}
const riPassos = () => RI.d.contatos.filter(c => c.ativo && c.proximo_passo).sort((a, b) => (a.proximo_em || '9999').localeCompare(b.proximo_em || '9999'));
/* confere os campos: [id, vale?, o que dizer]. O erro fica no campo, e o foco vai para o primeiro */
function riConferir(regras){
  let ok = true;
  for (const [id, vale, msg] of regras){ UI.erroNoCampo(id, vale ? '' : msg, ok); if (!vale) ok = false; }
  return ok;
}
/* o banco recusou: se ele disse o campo, o erro fica nele; senão, em geral */
function riRecusou(data, error, campos, geral){
  const id = data?.campo && campos[data.campo];
  if (id) return UI.erroNoCampo(id, 'Confira este campo.');
  $(geral).textContent = motivoRPC(data, error, 'Não foi possível salvar'); return false;
}
/* uma janela com formulário: aoSalvar devolve false para continuar aberta */
function riJanela({ titulo, info, texto, corpoHtml, botao = 'Salvar', extraHtml = '', tamanho, persistente, aoSalvar }){
  const d = NRO.janela(`<div class="n-tit"><h3>${esc(titulo)}</h3>${info ? UI.info(info, `Sobre ${titulo}`) : ''}</div>${texto ? `<p class="n-ajuda">${esc(texto)}</p>` : ''}
    <form class="ri-jan" novalidate>${corpoHtml}<p class="n-erro" id="ri-jan-er" role="alert"></p>
      <div class="n-acoes">${extraHtml}<button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn solid" id="ri-ok">${esc(botao)}</button></div></form>`, { tamanho, persistente });
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const bt = d.querySelector('#ri-ok'); if (bt.getAttribute('aria-busy')) return;
    d.querySelector('#ri-jan-er').textContent = '';
    NRO.ocupado(bt, async () => { try { if (await aoSalvar(d) !== false) d.close(); } catch(x){ falha(x, 'Não foi possível salvar'); } }); };
  d.querySelector('form :is(input,textarea,select):not([type=hidden])')?.focus();
  return d;
}
const riMarcados = nome => [...document.querySelectorAll(`[name="${nome}"]:checked`)].map(x => x.value);
/* um campo que junta vários: o que entrou fica em fichas, e cada uma sai pelo x */
const riCampoFichas = ({ id, rotulo, exemplo, info, opcional, opcoes }) => UI.campo({ id, rotulo, info, opcional,
  controleHtml:`<span class="ri-fichas" id="${id}-l"></span><input id="${id}" autocomplete="off" placeholder="${esc(exemplo || '')}" aria-describedby="${id}-er"${opcoes ? ` list="${id}-o"` : ''}>${opcoes ? `<datalist id="${id}-o">${opcoes.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}` });
function riLigarFichas(id, valores, { nomeDe = x => x, achar = t => t.slice(0, 60), max = 30, erro = 'Escolha um nome da lista.' } = {}){
  const el = $('#' + id), l = $(`#${id}-l`);
  const pintar = () => { l.innerHTML = [...valores].map(v => `<span class="ri-ficha">${esc(nomeDe(v))}<button type="button" class="n-bic" data-tira="${esc(v)}" aria-label="Retirar ${esc(nomeDe(v))}">${UI.ic('fechar', 'p')}</button></span>`).join(''); };
  const incluir = () => { const t = el.value.trim().replace(/\s+/g, ' '); if (!t) return UI.erroNoCampo(id, '');
    const v = achar(t); if (v == null) return UI.erroNoCampo(id, erro, false);
    if (valores.size < max) valores.add(v); el.value = ''; UI.erroNoCampo(id, ''); pintar(); };
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ','){ e.preventDefault(); incluir(); } });
  el.addEventListener('change', incluir);
  l.addEventListener('click', e => { const b = e.target.closest('[data-tira]'); if (!b) return; [...valores].forEach(v => { if (String(v) === b.dataset.tira) valores.delete(v); }); pintar(); el.focus(); });
  pintar(); return { pintar, incluir };
}

async function pageRI(sub, sub2){
  const parte = async (arquivo, funcao, ...a) => {
    if (typeof window[funcao] !== 'function'){
      const aqui = riEspera(riTopo(sub === 'missoes' || sub === 'indicacoes' || sub === 'financiamento' ? sub : 'conexoes'));
      try { await carregarModulo(arquivo); } catch(e){ return aqui() && riErro(new Error('Esta parte não carregou. Confira a conexão')); }
      if (!aqui()) return;
    }
    return window[funcao](...a);
  };
  if (!sub) return riGeral();
  if (sub === 'financiamento') return parte('ri-financiamento', 'pageRIFin', sub2);
  if (sub === 'missoes') return sub2 ? parte('ri-missoes', 'riMissao', sub2) : parte('ri-missoes', 'riMissoes');
  if (sub === 'indicacoes') return parte('ri-missoes', 'riIndicacoes');
  if (sub === 'novo') return parte('ri-contato', 'riFormulario', null);
  if (/^\d+$/.test(sub)) return sub2 === 'editar' ? parte('ri-contato', 'riFormulario', +sub) : parte('ri-contato', 'riFicha', +sub);
  RI.vista = ['tabela', 'kanban'].includes(sub) ? sub : 'mapa';
  return RI.vista === 'mapa' ? parte('ri-mapa', 'riConexoesMapa') : riConexoes();
}

/* ---------- a visão geral: o que fazer agora ---------- */
async function riGeral(){
  const aqui = riEspera(riTopo('geral'));
  let r;
  try {
    const [a] = await Promise.all([sb.rpc('ri_resumo'), riCarregar(true)]);
    if (!aqui()) return;
    if (a.error || a.data?.status !== 'ok') return riFalhou(a.error, a.data);
    r = a.data;
  } catch(e){ return aqui() && riFalhou(e); }
  const passos = riPassos(), ativos = RI.d.contatos.filter(c => c.ativo && c.estagio !== 'pausado');
  const frios = ativos.filter(c => c.ultima_interacao && riDias(c.ultima_interacao) > RI_FRIO && !c.proximo_passo).sort((a, b) => a.ultima_interacao.localeCompare(b.ultima_interacao));
  const linha = (c, titulo, fimHtml) => UI.item({ href:'#/ri/' + c.id, quebra:true, iconeHtml:riBola(c), titulo, detalhe:[titulo === c.nome ? null : c.nome, c.organizacao, c.responsavel_nome && `com ${c.responsavel_nome}`].filter(Boolean).join(', '), fimHtml });
  $('#main').innerHTML = riTopo('geral', ['<a class="btn ghost" href="#/ri/novo">Novo contato</a>', '<button type="button" class="btn solid" id="ri-reg" onclick="riInteracaoModal([])">Registrar interação</button>'])
    + UI.metricas([[r.contatos, 'Contatos ativos', { href:'#/ri/tabela', sub:riConta(r.organizacoes, 'organização', 'organizações') }],
      [r.indicacoes_abertas, 'Indicações a analisar', { href:'#/ri/indicacoes' }],
      [r.missoes_proximas, 'Missões por vir', { href:'#/ri/missoes', sub:riConta(r.missoes_realizadas, 'realizada', 'realizadas') }],
      [r.editais_ativos, 'Editais em aberto', { href:'#/ri/financiamento', sub:r.prazos_30 ? `${riConta(r.prazos_30, 'prazo', 'prazos')} em 30 dias` : r.em_execucao ? `${r.em_execucao} em execução` : '' }]])
    + `<div class="n-widgets">${
      UI.widget({ id:'ri-passos', tam:'w7', titulo:'Próximos passos', acaoHtml:passos.length > 6 ? '<a href="#/ri/tabela">Abrir todos</a>' : '',
        corpoHtml:UI.lista(passos.slice(0, 6).map(c => linha(c, c.proximo_passo, riQuando(c.proximo_em))), riNada('Nenhum próximo passo combinado.')) })
      }${UI.widget({ id:'ri-estagios', tam:'w5', titulo:'Estágio das conexões', acaoHtml:'<a href="#/ri/kanban">Abrir o quadro</a>',
        corpoHtml:UI.barras(RI_ESTAGIOS.map(([k, nome]) => ({ nome, v:RI.d.contatos.filter(c => c.ativo && c.estagio === k).length })), { rotulo:'Contatos ativos por estágio' }) })
      }${frios.length ? UI.widget({ id:'ri-frios', tam:'w12', titulo:'Sem conversa recente', acaoHtml:UI.info(`Contatos ativos sem interação há mais de ${RI_FRIO} dias e sem próximo passo combinado.`, 'Sobre os contatos sem conversa recente'),
        corpoHtml:UI.lista(frios.slice(0, 6).map(c => linha(c, c.nome, `<span class="n-ajuda">${esc(UI.quando(c.ultima_interacao))}</span>`))) }) : ''}</div>`;
}

/* ---------- as conexões: mapa, tabela ou quadro ---------- */
function riVer(v){ location.hash = v === 'mapa' ? '#/ri/conexoes' : '#/ri/' + v; }
const riConexoesTopo = () => riTopo('conexoes', '<a class="btn solid" href="#/ri/novo" id="ri-novo">Novo contato</a>')
  + `<div class="ri-barra">${UI.recorte([['mapa', 'Mapa'], ['tabela', 'Tabela'], ['kanban', 'Quadro']], RI.vista, 'riVer', 'Vista das conexões')}${RI.vista === 'kanban' ? UI.info(RI_ESTAGIOS.map(([, n, d]) => `${n}: ${d}`).join(' '), 'Sobre os estágios') : ''}</div>`;
async function riConexoes(){
  const aqui = riEspera(riConexoesTopo());
  try { await riCarregar(true); } catch(e){ return aqui() && riFalhou(e); }
  if (!aqui()) return;
  $('#main').innerHTML = riConexoesTopo() + '<div id="ri-vista"></div>';
  riDesenharVista();
}
function riDesenharVista(){ if (RI.vista === 'tabela') riTabela(); else if (RI.vista === 'kanban') riQuadro(); else riMapa(); }

const riBusca = c => [c.nome, c.organizacao, c.cargo, c.cidade, ...(c.tags || [])].filter(Boolean).join(' ');
const riFiltros = () => {
  const usa = (l, chave) => l.filter(([k]) => RI.d.contatos.some(c => String(c[chave]) === String(k)));
  return { funcao:{ chave:'funcao', nome:'Função', todos:'Todas', opcoes:usa(RI_FUNCOES, 'funcao').map(x => [x[0], x[1]]), valor:c => c.funcao },
    natureza:{ chave:'natureza', nome:'Natureza', todos:'Todas', opcoes:[['pessoa', 'Pessoas'], ['organizacao', 'Organizações']], valor:c => c.natureza },
    estagio:{ chave:'estagio', nome:'Estágio', todos:'Todos', opcoes:RI_ESTAGIOS.map(x => [x[0], x[1]]), valor:c => c.estagio },
    resp:{ chave:'resp', nome:'Responsável', todos:'Todos', opcoes:RI.d.equipe.map(m => [String(m.registro), m.nome]), valor:c => String(c.responsavel ?? '') } };
};
/* a tabela: o próximo passo logo depois do estágio, e a planilha com tudo */
function riTabela(){
  const f = riFiltros(), oculta = (chave, nome, valor) => ({ chave, nome, escondida:true, valor:valor || (c => c[chave] ?? '') });
  const tipos = [...new Set(RI.d.relacoes.flatMap(r => r.tags))].sort((a, b) => a.localeCompare(b, 'pt'));
  const relacoes = c => RI.d.relacoes.filter(r => r.a === c.id || r.b === c.id).flatMap(r => r.tags);
  $('#ri-vista').innerHTML = UI.tabela({ id:'ri-contatos', rotulo:'Contatos', linhas:riPorNome(RI.d.contatos), conta:['contato', 'contatos'], nomeDe:c => c.nome, href:c => '#/ri/' + c.id, apagada:c => !c.ativo,
    busca:{ exemplo:'Nome, organização ou tema', texto:riBusca },
    filtros:[f.funcao, f.estagio, f.natureza, f.resp, tipos.length && { chave:'relacao', nome:'Relação', todos:'Todas', opcoes:tipos.map(t => [t, t]), valor:relacoes },
      { chave:'ativo', nome:'Situação', todos:'Todas', opcoes:[['sim', 'Ativos'], ['nao', 'Inativos']], valor:c => c.ativo ? 'sim' : 'nao' }].filter(Boolean),
    inicial:{ filtros:{ ativo:'sim' } },
    colunas:[
      { chave:'nome', nome:'Contato', cel:'nome', valor:c => c.nome, html:c => `<span class="ri-nome">${riBola(c)}<span>${esc(c.nome)}<small>${esc([c.cargo, c.organizacao].filter(Boolean).join(', ') || (c.natureza === 'organizacao' ? 'Organização' : ''))}</small></span></span>` },
      { chave:'funcao', nome:'Função', valor:c => riRot(RI_FUNCOES, c.funcao) },
      { chave:'estagio', nome:'Estágio', valor:c => riRot(RI_ESTAGIOS, c.estagio), ordem:c => RI_ESTAGIOS.findIndex(x => x[0] === c.estagio), html:c => UI.estado(RI_ESTADO[c.estagio], riRot(RI_ESTAGIOS, c.estagio)) },
      { chave:'passo', nome:'Próximo passo', valor:c => c.proximo_passo || '', ordem:c => c.proximo_passo ? c.proximo_em || '9999' : '99999', html:c => c.proximo_passo ? `<span class="ri-passo-t">${esc(c.proximo_passo)}</span>${c.proximo_em ? ' ' + riQuando(c.proximo_em) : ''}` : '' },
      oculta('proximo_em', 'Prazo do próximo passo'),
      { chave:'ultima', nome:'Última conversa', cel:'rot', valor:c => c.ultima_interacao || '', html:c => c.ultima_interacao ? esc(UI.quando(c.ultima_interacao)) : '' },
      { chave:'proximidade', nome:'Proximidade', num:true, valor:c => c.proximidade || 0, html:c => UI.medida(c.proximidade, 5, RI_PROX[c.proximidade] || '', { so:true }) },
      { chave:'resp', nome:'Responsável', cel:'rot', valor:c => c.responsavel_nome || '' },
      oculta('conexoes', 'Conexões', c => RI.grau.get(c.id) || 0), oculta('influencia', 'Influência'), oculta('interesse', 'Interesse'), oculta('cidade', 'Cidade'), oculta('temas', 'Temas', c => (c.tags || []).join(', '))],
    csv:'contatos-ri.csv', vazio:{ titulo:'Nenhum contato registrado.', acaoHtml:'<a class="btn solid" href="#/ri/novo">Novo contato</a>' } });
}

/* o quadro: o contato na coluna do estágio da conexão */
function riQuadro(){
  const f = riFiltros(), ativos = riPorNome(RI.d.contatos.filter(c => c.ativo));
  NRO.quadro($('#ri-vista'), { id:'ri-estagios', rotulo:'Contatos por estágio da conexão', cartoes:ativos,
    colunas:RI_ESTAGIOS.map(([chave, nome]) => ({ chave, nome, estado:RI_ESTADO[chave], recolhe:chave === 'pausado' })), coluna:c => c.estagio,
    cartao:c => { const dias = riDias(c.proximo_em); return { href:'#/ri/' + c.id, titulo:c.nome, de:c.natureza === 'organizacao' ? c.cargo || 'Organização' : c.organizacao || c.cargo || '',
      etiquetas:[{ nome:riRot(RI_FUNCOES, c.funcao), tom:RI_TOM[c.funcao] }], alerta:dias > 0 ? `Atrasado: ${c.proximo_passo}` : '',
      prazo:c.proximo_passo && c.proximo_em && dias <= 0 ? { texto:dias === 0 ? 'vence hoje' : UI.prazo(c.proximo_em), tom:dias >= -7 ? 'atencao' : '' } : null,
      sinais:c.ultima_interacao ? [{ icone:'conversa', texto:UI.quando(c.ultima_interacao), dica:'Última conversa' }] : [],
      pessoas:c.responsavel_nome ? [{ nome:c.responsavel_nome }] : [] }; },
    aoAbrir:c => { location.hash = '#/ri/' + c.id; },
    aoMover:async (c, d) => { if (d.coluna === c.estagio) return true;
      const { data, error } = await sb.rpc('ri_contato_estagio', { p_id:c.id, p_estagio:d.coluna });
      if (error || data?.status !== 'ok'){ toast('Não foi possível mudar o estágio. Tente de novo.', true); return false; }
      c.estagio = d.coluna; toast(`${c.nome}: ${riRot(RI_ESTAGIOS, d.coluna).toLowerCase()}.`); return true; },
    busca:{ exemplo:'Buscar', rotulo:'Buscar por nome, organização ou tema', texto:riBusca }, filtros:[f.funcao, f.natureza, f.resp],
    atalhos:[{ chave:'atrasado', nome:'Passo atrasado', tom:'erro', passa:c => riDias(c.proximo_em) > 0 }],
    vazio:{ titulo:'Nenhum contato registrado.', acaoHtml:'<a class="btn solid" href="#/ri/novo">Novo contato</a>' } });
}

/* ---------- a relação entre dois contatos ---------- */
function riRelacaoModal(a, b, relId){
  const r = relId ? RI.d.relacoes.find(x => x.id === relId) : RI.d.relacoes.find(x => (x.a === Math.min(a, b) && x.b === Math.max(a, b)));
  if (r){ a = r.a; b = r.b; }
  const A = RI.porId.get(a), B = RI.porId.get(b); if (!A || !B) return;
  const tipos = [...new Set([...RI_TAGS_REL, ...RI.d.relacoes.flatMap(x => x.tags)])];
  const d = riJanela({ titulo:r ? 'Relação' : 'Nova relação', texto:`${A.nome} e ${B.nome}`, persistente:true, extraHtml:r ? '<button type="button" class="btn perigo" id="ri-rel-excluir">Excluir</button>' : '',
    corpoHtml:`<div class="fld"><span class="n-rot">Sinal</span>${UI.escolhas({ nome:'ri-rel-sinal', rotulo:'Sinal', valor:r?.sinal || 'positiva', itens:[['positiva', 'Positiva'], ['neutra', 'Neutra'], ['negativa', 'Negativa']] })}</div>
      ${UI.campo({ id:'ri-rel-forca', rotulo:'Força', valor:r?.forca || 3, opcoes:['', 'Fraca', 'Ocasional', 'Regular', 'Forte', 'Muito forte'].map((t, n) => [n, `${n}, ${t.toLowerCase()}`]).slice(1) })}
      <div class="fld"><span class="n-rot">Tipo</span>${UI.escolhas({ nome:'ri-rel-tag', varias:true, rotulo:'Tipo de relação', valor:r?.tags || [], itens:tipos.map(t => [t, t]) })}</div>
      ${UI.campo({ id:'ri-rel-outro', rotulo:'Outro tipo', opcional:true, extra:{ maxlength:40, autocomplete:'off' } })}
      ${UI.campo({ id:'ri-rel-nota', rotulo:'Nota', opcional:true, linhas:2, valor:r?.nota, extra:{ maxlength:1000 } })}`,
    aoSalvar:async () => {
      const outro = riV('ri-rel-outro').replace(/\s+/g, ' '), tags = [...new Set([...riMarcados('ri-rel-tag'), outro].filter(Boolean))].slice(0, 12);
      const p = { a, b, tags, sinal:riMarcados('ri-rel-sinal')[0], forca:+$('#ri-rel-forca').value, nota:$('#ri-rel-nota').value };
      const { data, error } = await sb.rpc('ri_relacao_salvar', { p });
      if (error || data?.status !== 'ok') return riRecusou(data, error, {}, '#ri-jan-er');
      toast(r ? 'Relação salva.' : 'Relação criada.'); await riDepoisDeMudar();
    } });
  d.querySelector('#ri-rel-excluir')?.addEventListener('click', async () => {
    if (!await NRO.perguntar({ titulo:'Excluir a relação?', texto:`${A.nome} e ${B.nome} continuam em Conexões.`, botao:'Excluir', perigo:true })) return;
    const { data, error } = await sb.rpc('ri_relacao_excluir', { p_id:r.id });
    if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível excluir'), true);
    d.close(); toast('Relação excluída.'); riDepoisDeMudar();
  });
}
/* depois de uma mudança: recarrega e redesenha onde se estava (o mapa não perde a vista) */
async function riDepoisDeMudar(){
  await riCarregar(true);
  if (/^#\/ri\/\d+$/.test(location.hash)) return riFicha(+location.hash.split('/')[2]);
  if (location.hash === '#/ri') return riGeral();
  if ($('#ri-vista')){ if (RI.vista === 'mapa') riDesenharFiltros(); riDesenharVista(); }
}

/* a interação: com quem, quando, o que se falou e o próximo passo */
function riInteracaoModal(ids, inter){
  if (typeof riFecharPop === 'function') riFecharPop();
  const opcoes = riPorNome(RI.d.contatos), quem = new Set(inter?.contatos || ids || []);
  const d = riJanela({ titulo:inter ? 'Editar interação' : 'Nova interação', persistente:true, botao:inter ? 'Salvar' : 'Registrar', extraHtml:inter ? '<button type="button" class="btn perigo" id="ri-i-excluir">Excluir</button>' : '',
    corpoHtml:`${riCampoFichas({ id:'ri-i-quem', rotulo:'Com quem', exemplo:'Pessoa ou organização', opcoes:opcoes.map(c => c.nome) })}
      <div class="form-grid">${UI.campo({ id:'ri-i-data', rotulo:'Data', tipo:'date', valor:inter?.data || hojeISO() })}${UI.campo({ id:'ri-i-tipo', rotulo:'Tipo', valor:inter?.tipo || 'reuniao', opcoes:RI_INTER })}</div>
      ${UI.campo({ id:'ri-i-resumo', rotulo:'Resumo', linhas:4, exemplo:'Proposta apresentada; ficou de levar à diretoria', valor:inter?.resumo, extra:{ maxlength:4000 } })}
      ${inter ? '' : `<div class="form-grid">${UI.campo({ id:'ri-i-passo', rotulo:'Próximo passo', opcional:true, exemplo:'Enviar a proposta', extra:{ maxlength:300 } })}${UI.campo({ id:'ri-i-em', rotulo:'Prazo', opcional:true, tipo:'date' })}</div>`}`,
    aoSalvar:async () => {
      const p = { id:inter?.id || null, data:$('#ri-i-data').value, tipo:$('#ri-i-tipo').value, resumo:$('#ri-i-resumo').value, contatos:[...quem] };
      if (inter?.missao_id) p.missao_id = inter.missao_id;
      if (!inter && riV('ri-i-passo')){ p.proximo_passo = $('#ri-i-passo').value; p.proximo_em = $('#ri-i-em').value || null; }
      if (!riConferir([['ri-i-quem', p.contatos.length > 0, 'Escolha ao menos uma pessoa ou organização.'], ['ri-i-data', !!p.data, 'Informe a data.'], ['ri-i-resumo', !!p.resumo.trim(), 'Escreva o resumo.']])) return false;
      const { data, error } = await sb.rpc('ri_interacao_salvar', { p });
      if (error || data?.status !== 'ok') return riRecusou(data, error, { data:'ri-i-data', resumo:'ri-i-resumo', contatos:'ri-i-quem', proximo_em:'ri-i-em' }, '#ri-jan-er');
      toast(inter ? 'Interação salva.' : 'Interação registrada.'); await riDepoisDeMudar();
    } });
  riLigarFichas('ri-i-quem', quem, { nomeDe:id => RI.porId.get(id)?.nome || 'Contato excluído', achar:t => opcoes.find(c => norm(c.nome) === norm(t))?.id });
  d.querySelector(quem.size ? '#ri-i-resumo' : '#ri-i-quem').focus();
  d.querySelector('#ri-i-excluir')?.addEventListener('click', async () => {
    if (!await NRO.perguntar({ titulo:'Excluir a interação?', texto:'Sai do histórico de todos os contatos dela.', botao:'Excluir', perigo:true })) return;
    const { data, error } = await sb.rpc('ri_interacao_excluir', { p_id:inter.id });
    if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível excluir'), true);
    d.close(); toast('Interação excluída.'); riDepoisDeMudar();
  });
}
