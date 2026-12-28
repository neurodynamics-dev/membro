/* ============================================================
   MÓDULO · SELEÇÃO: o processo seletivo, por dentro
   O site público (selecao.neurodynamics.dev) é o outro lado: inscrição,
   acompanhamento, agendamento e as três páginas da dinâmica leem daqui
   o que foi publicado.

   Rotas:
     #/selecao                        visão geral
     #/selecao/candidatos[?sit=...]   a tabela, com a situação já filtrada
     #/selecao/candidatos/<id>        a tabela, com a ficha aberta ao lado
     #/selecao/avaliacao              as notas do comitê, por fase
     #/selecao/agenda                 mod-selecao-agenda.js
     #/selecao/dinamica/<sub>         mod-selecao-dinamica.js: painel,
                                      roteiro, desafio, criterios, janelas
     #/selecao/trainees               mod-selecao-trainees.js
     #/selecao/publicacoes|faq|config mod-selecao-site.js

   As partes descem na primeira vez que alguém abre a seção. Este arquivo
   guarda os dados (PS), o vocabulário e o que elas usam em comum.

   A fila: quem está "inscrito" espera uma decisão. A ficha decide no
   rodapé e segue para a próxima pessoa da fila.

   Papéis: admin, pessoal e selecao (Comitê de Seleção). A barreira de
   verdade é a RLS das tabelas ps_* (migrações soma_v06, v07, v11, v12
   e a v31, das entrevistas online e dos e-mails).

   Depende da casca para: sb, $, esc, state, can, podeSelecao, toast,
   falha, copiar, abrirEmail, gmailCompose, fmtD, fmtDT, hojeISO, nomeDe,
   quemSouEu, ABAS_SELECAO, carregarModulo, route, registrarBusca,
   filtrarSimples, motivoRPC.
   ============================================================ */

const SITE_PS = 'https://selecao.neurodynamics.dev';
/* situação: [nome, estado da biblioteca]. mod-relatorios usa os nomes */
const PS_ST = {
  inscrito:['Inscrito, em análise', 'espera'], indeferido:['Indeferido', 'recusado'],
  deferido:['Deferido', 'andamento1'],
  reprovado_dinamica:['Reprovado na dinâmica', 'recusado'], aprovado_dinamica:['Aprovado na dinâmica', 'andamento2'],
  reprovado_entrevista:['Reprovado na entrevista', 'recusado'], aprovado_entrevista:['Aprovado na entrevista', 'andamento3'],
  trainee:['Trainee', 'andamento3'], reprovado_final:['Reprovado no final', 'recusado'],
  aprovado_final:['Aprovado no final', 'aprovado'], integrado:['Integrado', 'aprovado'],
  desistente:['Desistente', 'cancelado']
};
/* o que se faz com um candidato: [situação nova, ação, o que aconteceu] */
const PS_MOVS = [
  ['deferido', 'Deferir', 'inscrição deferida'], ['indeferido', 'Indeferir', 'inscrição indeferida'],
  ['aprovado_dinamica', 'Aprovar na dinâmica', 'aprovação na dinâmica'], ['reprovado_dinamica', 'Reprovar na dinâmica', 'reprovação na dinâmica'],
  ['aprovado_entrevista', 'Aprovar na entrevista', 'aprovação na entrevista'], ['reprovado_entrevista', 'Reprovar na entrevista', 'reprovação na entrevista'],
  ['trainee', 'Iniciar período trainee', 'período trainee iniciado'],
  ['aprovado_final', 'Aprovar no resultado final', 'aprovação no resultado final'], ['reprovado_final', 'Reprovar no resultado final', 'reprovação no resultado final'],
  ['desistente', 'Marcar como desistente', 'desistência registrada']
];
/* de cada situação, os passos naturais: o que aprova e o que reprova */
const PS_PASSOS = { inscrito:['deferido', 'indeferido'], deferido:['aprovado_dinamica', 'reprovado_dinamica'],
  aprovado_dinamica:['aprovado_entrevista', 'reprovado_entrevista'], aprovado_entrevista:['trainee'],
  trainee:['aprovado_final', 'reprovado_final'] };
const PS_SO_PUBLICADO = 'A situação muda agora só no portal. No site, o candidato vê o resultado quando a publicação da fase estiver no ar.';
const PS_FASES_AVAL = {
  dinamica:{lbl:'Dinâmica em grupo', curto:'Dinâmica', el:['deferido','aprovado_dinamica','reprovado_dinamica'],
    crit:['Comunicação','Trabalho em equipe','Proatividade','Resolução de problemas','Alinhamento com a equipe']},
  entrevista:{lbl:'Entrevista individual', curto:'Entrevista', el:['aprovado_dinamica','aprovado_entrevista','reprovado_entrevista'],
    crit:['Motivação','Disponibilidade e comprometimento','Background técnico','Fit cultural','Clareza e comunicação']},
  desafio:{lbl:'Desafio trainee', curto:'Desafio', el:['trainee','aprovado_final','reprovado_final','integrado'],
    crit:['Qualidade técnica','Cumprimento de prazos','Autonomia','Trabalho em grupo','Documentação']},
  parcial_1:{lbl:'1ª avaliação parcial', curto:'1ª parcial', el:['trainee','aprovado_final','reprovado_final','integrado'],
    crit:['Assiduidade','Comprometimento','Evolução técnica','Trabalho em equipe']},
  parcial_2:{lbl:'2ª avaliação parcial', curto:'2ª parcial', el:['trainee','aprovado_final','reprovado_final','integrado'],
    crit:['Assiduidade','Comprometimento','Evolução técnica','Trabalho em equipe']},
  apresentacao_final:{lbl:'Apresentação final', curto:'Apresentação', el:['trainee','aprovado_final','reprovado_final','integrado'],
    crit:['Domínio técnico','Clareza da apresentação','Resultados entregues','Postura profissional']}
};
const PS_REC = {aprovar:'Aprovar', em_duvida:'Em dúvida', reprovar:'Reprovar'};
const PS_TIPO_PUB = {edital:'Edital', aviso:'Aviso', deferimento:'Inscrições deferidas',
  resultado_dinamica:'Resultado da 1ª fase', resultado_entrevista:'Resultado da 2ª fase',
  resultado_final:'Resultado final'};
const PS_SETS = {
  deferimento:['deferido','reprovado_dinamica','aprovado_dinamica','reprovado_entrevista','aprovado_entrevista','trainee','reprovado_final','aprovado_final','integrado'],
  resultado_dinamica:['aprovado_dinamica','reprovado_entrevista','aprovado_entrevista','trainee','reprovado_final','aprovado_final','integrado'],
  resultado_entrevista:['aprovado_entrevista','trainee','reprovado_final','aprovado_final','integrado'],
  resultado_final:['aprovado_final','integrado']
};

const PS = { pronto:false, erro:null, vez:0, tab:'geral', edicoes:[], ed:null,
  candidatos:[], etapas:[], slots:[], agends:[], pubs:[], avals:[], perfis:[],
  faq:[], competencias:[], v11:false,
  dinCfg:null, dinItens:[], v12:false, dinSub:'painel', dinJanela:null, envios:[], v31:false,
  mesaSel:new Set(), mesaBusca:'', ficha:null, fichaParte:'candidatura',
  faseAval:'dinamica', faseAgenda:'dinamica' };

const psPill = st => { const [l, k] = PS_ST[st] || [st, 'rascunho']; return UI.estado(k, l); };
const psHm = t => t ? String(t).slice(0, 5) : '';
const psHoras = s => `${psHm(s.hora_inicio)} às ${psHm(s.hora_fim)}`;
const psCand = id => PS.candidatos.find(c => c.id === id);
const psAvalsDe = (id, fase) => PS.avals.filter(a => a.candidato_id === id && (!fase || a.fase === fase));
const psAgendDe = (id, fase) => PS.agends.find(a => a.candidato_id === id && a.fase === fase);
function psMedia(l){ const ns = l.map(a => Number(a.nota)).filter(n => !isNaN(n) && n > 0);
  return ns.length ? ns.reduce((s, n) => s + n, 0) / ns.length : null; }
const psNota = n => n == null ? '' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits:1, maximumFractionDigits:1 });
const psConta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const psV = id => (document.getElementById(id)?.value || '').trim();
const psTags = l => (l || []).map(x => `<span class="n-tag">${esc(x)}</span>`).join(' ');
const psOnline = s => !!(s && s.link_reuniao);
/* "online" ou o local; para a dinâmica, só o local */
const psOndeTxt = s => psOnline(s) ? 'online' : (s?.local || '');
const psOcupados = s => PS.agends.filter(a => a.slot_id === s.id).length;

/* ---------- o que as telas da Seleção usam em comum ---------- */
/* confere os campos: [id, vale?, o que dizer]. O erro fica no campo, e o foco vai para o primeiro */
function psConferir(regras){
  let ok = true;
  for (const [id, vale, msg] of regras){ UI.erroNoCampo(id, vale ? '' : msg, ok); if (!vale) ok = false; }
  return ok;
}
/* uma janela com formulário: aoSalvar devolve false para continuar aberta */
function psJanela({ titulo, info, texto, corpoHtml, botao = 'Salvar', classe = 'solid', extraHtml = '', tamanho, persistente, aoSalvar }){
  const d = NRO.janela(`<div class="n-tit"><h3>${esc(titulo)}</h3>${info ? UI.info(info, `Sobre ${titulo}`) : ''}</div>${texto ? `<p class="n-ajuda">${esc(texto)}</p>` : ''}
    <form class="ps-form" novalidate>${corpoHtml}<p class="n-erro" id="ps-jan-er" role="alert"></p>
      <div class="n-acoes">${extraHtml}<button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn ${classe}" id="ps-ok">${esc(botao)}</button></div></form>`, { tamanho, persistente });
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const bt = d.querySelector('#ps-ok'); if (bt.getAttribute('aria-busy')) return;
    d.querySelector('#ps-jan-er').textContent = '';
    NRO.ocupado(bt, async () => { try { if (await aoSalvar(d) !== false) d.close(); } catch(x){ falha(x, 'Não foi possível salvar'); } }); };
  d.querySelector('form :is(input,textarea,select):not([type=hidden])')?.focus();
  return d;
}
/* grava e relê: o banco pode mudar mais do que o que a tela mandou */
async function psGravar(consulta, feito){
  const { error } = await consulta; if (error) throw error;
  if (feito) toast(feito);
  await psAtualizar();
}
/* pergunta antes; a gravação roda com o erro tratado */
async function psTentar(fn, ctx){ try { return await fn(); } catch(e){ falha(e, ctx); return false; } }

async function psCarregar(){
  const {data:eds, error:e0} = await sb.from('ps_edicoes').select('*').order('criado_em',{ascending:false});
  if(e0) throw e0;
  PS.edicoes = eds||[];
  if(!PS.ed || !PS.edicoes.some(x=>x.id===PS.ed.id)) PS.ed = PS.edicoes[0]||null;
  else PS.ed = PS.edicoes.find(x=>x.id===PS.ed.id);
  if(!PS.ed){ PS.pronto=true; return; }
  const id = PS.ed.id;
  const consultas = [
    sb.from('ps_candidatos').select('*').eq('edicao_id', id).order('numero'),
    sb.from('ps_etapas').select('*').eq('edicao_id', id).order('ordem'),
    sb.from('ps_slots').select('*').eq('edicao_id', id).order('data').order('hora_inicio'),
    sb.from('ps_agendamentos').select('*, slot:ps_slots!inner(*)').eq('slot.edicao_id', id),
    sb.from('ps_publicacoes').select('*').eq('edicao_id', id).order('criado_em',{ascending:false}),
    sb.from('ps_avaliacoes').select('*, ps_candidatos!inner(edicao_id)').eq('ps_candidatos.edicao_id', id)
  ];
  if(can()) consultas.push(sb.from('perfis').select('id,email,nome,papel').order('email'));
  const rs = await Promise.all(consultas);
  for(const r of rs) if(r.error) throw r.error;
  PS.candidatos = rs[0].data||[]; PS.etapas = rs[1].data||[]; PS.slots = rs[2].data||[];
  PS.agends = rs[3].data||[]; PS.pubs = rs[4].data||[];
  PS.avals = (rs[5].data||[]).map(x=>{ delete x.ps_candidatos; return x; });
  PS.perfis = rs[6]?.data||[];
  /* FAQ e catálogo de competências dependem da soma_v11. Sem ela, o
     resto do módulo continua funcionando. */
  try{
    const [f, cp] = await Promise.all([
      sb.from('ps_faq').select('*').order('ordem'),
      sb.from('ps_competencias').select('*').order('ordem')
    ]);
    if(f.error || cp.error) throw f.error || cp.error;
    PS.faq = f.data||[]; PS.competencias = cp.data||[]; PS.v11 = true;
  }catch(e){ PS.faq = []; PS.competencias = []; PS.v11 = false; }
  /* conteúdo da dinâmica em grupo: depende da soma_v12. Sem ela, a seção
     avisa e o resto continua igual. */
  try{
    const [cfg, itens] = await Promise.all([
      sb.from('ps_din_config').select('*').eq('edicao_id', id).maybeSingle(),
      sb.from('ps_din_itens').select('*').order('tipo').order('ordem')
    ]);
    if(itens.error) throw itens.error;
    PS.dinCfg = cfg.data || null;
    PS.dinItens = itens.data || [];
    PS.v12 = true;
  }catch(e){ PS.dinCfg = null; PS.dinItens = []; PS.v12 = false; }
  /* as entrevistas online e os e-mails ao candidato: dependem da v31.
     Sem ela, a Agenda continua com local e sem aviso. */
  try{
    const env = await sb.from('ps_envios').select('id,tipo,candidato_id,slot_id,criado_em,enviado_em,tentativas,erro')
      .order('id', {ascending:false}).limit(1000);
    if(env.error) throw env.error;
    PS.envios = env.data || []; PS.v31 = true;
  }catch(e){ PS.envios = []; PS.v31 = false; }
  PS.pronto = true;
}
async function psRecarregar(){ PS.pronto=false; PS.erro=null; await desenhaSelecao(); }
/* relê sem apagar a tela: filtro, ordem e rolagem ficam onde estavam */
async function psAtualizar(){ try { await psCarregar(); PS.erro = null; } catch(e){ console.error(e); PS.erro = e; } if (psAqui()) await desenhaSelecao(); }
function psTrocarEdicao(id){ PS.ed = PS.edicoes.find(x=>x.id===id)||PS.ed; PS.pronto=false; desenhaSelecao(); }
/* Trocar de seção é navegar: cada uma tem endereço, e o menu acompanha. */
function psTab(t){ location.hash = '#/selecao' + (t && t!=='geral' ? '/'+t : ''); }
const psAqui = () => /^#\/selecao(\/|$|\?)/.test(location.hash);

/* ============================================================
   ROTA
   ============================================================ */
const PS_DIN_SUB = [['painel','Painel'],['roteiro','Roteiro'],['desafio','Desafio'],
                    ['criterios','Critérios'],['janelas','Janelas']];
const PS_ABAS = ABAS_SELECAO.map(([s,l]) => [s || 'geral', l]);
/* a seção que mora noutro arquivo: [arquivo, função] */
const PS_PARTES = { geral:[null, 'psGeral'], candidatos:[null, 'psCandidatos'], avaliacao:[null, 'psAvaliacao'],
  agenda:['selecao-agenda', 'psAgenda'], dinamica:['selecao-dinamica', 'psDinamica'], trainees:['selecao-trainees', 'psTrainees'],
  publicacoes:['selecao-site', 'psPublicacoes'], faq:['selecao-site', 'psFaq'], config:['selecao-site', 'psConfig'] };

async function pageSelecao(sub, sub2){
  PS.tab = PS_ABAS.some(([k]) => k === sub) ? sub : 'geral';
  if(PS.tab === 'dinamica'){
    if(PS_DIN_SUB.some(([k]) => k === sub2)) PS.dinSub = sub2;
    if(PS.dinSub !== 'janelas') PS.dinJanela = null;
  }
  /* a situação que veio no endereço vira o filtro da tabela */
  const sit = new URLSearchParams(location.hash.split('?')[1] || '').get('sit');
  PS.filtroPedido = PS.tab !== 'candidatos' ? null : sit === 'todas' ? '' : PS_ST[sit] ? sit : null;
  await desenhaSelecao();
  if(PS.tab === 'candidatos' && sub2 && psCand(sub2)) psAbrirFicha(sub2);
}

/* a linha sob o título: em que ponto do cronograma a edição está */
function psMomento(){
  const h = hojeISO(), fim = e => e.data_fim || e.data_inicio, fora = PS.etapas.filter(e => e.data_inicio);
  const agora = fora.find(e => h >= e.data_inicio && h <= fim(e)), prox = fora.filter(e => e.data_inicio > h).sort((a, b) => a.data_inicio.localeCompare(b.data_inicio))[0];
  if (agora) return `${PS.ed.nome}: ${agora.titulo.toLowerCase()} até ${UI.dataCurta(fim(agora))}.`;
  if (prox) return `${PS.ed.nome}: ${prox.titulo.toLowerCase()} em ${UI.dataCurta(prox.data_inicio)}.`;
  const ult = fora.map(fim).sort().pop();
  return ult ? `${PS.ed.nome}: cronograma encerrado em ${UI.dataCurta(ult)}.` : `${PS.ed.nome}, sem cronograma.`;
}
const psTopo = () => UI.cab({ titulo:'Processo seletivo', guia:PS.ed ? psMomento() : '',
  acoes:PS.edicoes.length > 1 ? [`<label class="n-filtro on"><span>Edição</span><select class="ps-ed" onchange="psTrocarEdicao(this.value)">${PS.edicoes.map(e => `<option value="${esc(e.id)}"${e.id === PS.ed?.id ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></label>`] : [] });

async function desenhaSelecao(){
  const m = $('#main'), vez = ++PS.vez, aqui = () => vez === PS.vez && psAqui();
  if(!podeSelecao()){
    m.innerHTML = UI.cab({ titulo:'Processo seletivo' }) + UI.nota('atencao', '<b>Acesso restrito ao Comitê de Seleção.</b><p>Solicite a inclusão num grupo com o papel Seleção.</p><div class="n-acoes"><a class="btn ghost" href="#/diretorio/solicitar">Solicitar inclusão</a></div>');
    return;
  }
  if(!PS.pronto && !PS.erro){
    m.innerHTML = UI.cab({ titulo:'Processo seletivo' }) + UI.esqueleto(6);
    try{ await psCarregar(); }catch(e){ console.error(e); PS.erro = e; }
    if (!aqui()) return;
  }
  if(PS.erro){
    m.innerHTML = UI.cab({ titulo:'Processo seletivo' }) + UI.nota('erro', `<b>Os dados do processo seletivo não abriram.</b><p>${esc(PS.erro.message||'Erro do banco')}. Se continuar, avise a administração.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="psRecarregar()">Tentar de novo</button></div>`);
    return;
  }
  if(!PS.ed){
    m.innerHTML = UI.cab({ titulo:'Processo seletivo' }) + UI.vazio({ titulo:'Nenhuma edição cadastrada.', acaoHtml:'<button type="button" class="btn solid" onclick="psNovaEdicao()">Criar edição</button>' });
    return;
  }
  const [arquivo, funcao] = PS_PARTES[PS.tab];
  const corpo = $('#sel-corpo'), mesma = corpo && corpo.dataset.tab === PS.tab;
  if (!mesma || !document.contains(corpo)) m.innerHTML = psTopo()
    + UI.secoes(PS_ABAS.map(([t, l]) => [t, l, '#/selecao' + (t === 'geral' ? '' : '/' + t)]), PS.tab, 'Seleção')
    + `<div id="sel-corpo" data-tab="${PS.tab}">${UI.esqueleto(5)}</div>`;
  else m.querySelector('.n-cab').outerHTML = psTopo();
  if (arquivo && typeof window[funcao] !== 'function'){
    try{ await carregarModulo(arquivo); }
    catch(e){ if (aqui()) $('#sel-corpo').innerHTML = UI.nota('erro', '<b>Não foi possível carregar esta seção.</b><p>Confira a conexão e recarregue a página.</p>'); return; }
    if (!aqui()) return;
  }
  await window[funcao]();
}
/* "Nova edição" mora com as configurações, e o vazio daqui também a chama */
async function psNovaEdicao(){ await carregarModulo('selecao-site'); psJanelaEdicao(); }

/* ============================================================
   VISÃO GERAL: a fila, o que está parado e o funil
   ============================================================ */
function psGeral(){
  const cs = PS.candidatos, h = hojeISO();
  const n = st => cs.filter(c => c.status === st).length, nIn = sts => cs.filter(c => sts.includes(c.status)).length;
  const de = st => `#/selecao/candidatos?sit=${st}`, fila = cs.filter(c => c.status === 'inscrito');
  const funil = [['Inscritos', cs.length], ['Deferidos', nIn(PS_SETS.deferimento)], ['Aprovados na dinâmica', nIn(PS_SETS.resultado_dinamica)],
    ['Aprovados na entrevista', nIn(PS_SETS.resultado_entrevista)], ['Aprovados no final', nIn(PS_SETS.resultado_final)], ['Integrados', n('integrado')]];
  const semDin = cs.filter(c => c.status === 'deferido' && !psAgendDe(c.id, 'dinamica')).length;
  const semEnt = cs.filter(c => c.status === 'aprovado_dinamica' && !psAgendDe(c.id, 'entrevista')).length;
  const pend = [[semDin, 'deferido sem dinâmica agendada', 'deferidos sem dinâmica agendada', 'agenda', 'agenda'],
    [semEnt, 'aprovado sem entrevista agendada', 'aprovados sem entrevista agendada', 'agenda', 'agenda'],
    [PS.pubs.filter(p => !p.publicado).length, 'publicação em rascunho', 'publicações em rascunho', 'publicacoes', 'megafone']].filter(x => x[0]);
  const horarios = PS.slots.filter(s => s.ativo && s.data >= h).slice(0, 5);
  $('#sel-corpo').innerHTML = `<div class="ps-metricas">${UI.metricas([
      [cs.length, 'Inscrições', { href:de('todas') }], [n('inscrito'), 'Aguardando análise', { href:de('inscrito') }],
      [n('deferido'), 'Na dinâmica', { href:de('deferido') }], [n('aprovado_dinamica'), 'Na entrevista', { href:de('aprovado_dinamica') }],
      [n('trainee') + n('aprovado_entrevista'), 'Trainees', { href:'#/selecao/trainees' }], [n('aprovado_final') + n('integrado'), 'Aprovados no final']])}</div>
    <div class="n-widgets">${
      UI.widget({ id:'ps-fila', tam:'w7', titulo:'Inscrições a analisar', acaoHtml:fila.length > 1 ? `<a href="#/selecao/candidatos/${esc(fila[0].id)}">Analisar as ${fila.length}</a>` : '',
        corpoHtml:UI.lista(fila.slice(0, 5).map(c => UI.item({ href:'#/selecao/candidatos/' + c.id, iconeHtml:UI.retrato(c), titulo:c.nome,
          detalhe:[c.curso, c.periodo, (c.areas_interesse || []).join(', ')].filter(Boolean).join(', '), fimHtml:`<span class="n-ajuda">${esc(UI.quando(c.criado_em))}</span>` })),
          UI.vazio({ titulo:cs.length ? 'Nenhuma inscrição aguardando análise.' : 'Nenhuma inscrição nesta edição.' })) })
      }${UI.widget({ id:'ps-pend', tam:'w5', titulo:'Pendências',
        corpoHtml:UI.lista(pend.map(([q, um, varios, onde, ic]) => UI.item({ href:`#/selecao/${onde}`, iconeHtml:UI.quadro(ic), titulo:psConta(q, um, varios), fimHtml:UI.ic('ir', 'n-seta') })),
          UI.vazio({ titulo:'Nenhuma pendência.' })) })
      }${UI.widget({ id:'ps-funil', tam:'w7', titulo:'Funil', acaoHtml:UI.info('Quantas pessoas chegaram a cada etapa. A porcentagem é sobre o total de inscritos.', 'Sobre o funil'),
        corpoHtml:UI.barras(funil.map(([nome, v], i) => ({ nome, v, sub:i && cs.length ? `${Math.round(v / cs.length * 100)}%` : '' })), { rotulo:'Funil do processo', max:Math.max(1, cs.length) }) })
      }${UI.widget({ id:'ps-horarios', tam:'w5', titulo:'Próximos horários', acaoHtml:'<a href="#/selecao/agenda">Abrir a agenda</a>',
        corpoHtml:UI.lista(horarios.map(s => UI.item({ href:'#/selecao/agenda', titulo:`${UI.dataCurta(s.data)}, ${psHoras(s)}`, detalhe:[s.fase === 'dinamica' ? 'Dinâmica' : 'Entrevista', psOndeTxt(s)].filter(Boolean).join(', '),
          fimHtml:`<span class="n-ajuda">${psOcupados(s)} de ${s.capacidade}</span>` })), UI.vazio({ titulo:'Nenhum horário futuro aberto.' })) })
      }</div>`;
}

/* ============================================================
   CANDIDATOS
   ============================================================ */
const psHorario = a => a?.slot ? `${UI.dataCurta(a.slot.data)}, ${psHm(a.slot.hora_inicio)}` : '';
function psCandidatos(){
  const ordem = Object.keys(PS_ST), areas = [...new Set(PS.candidatos.flatMap(c => c.areas_interesse || []))].sort((a, b) => a.localeCompare(b, 'pt'));
  const fila = PS.candidatos.filter(c => c.status === 'inscrito'), quando = (c, f) => { const s = psAgendDe(c.id, f)?.slot; return s ? `${s.data} ${psHm(s.hora_inicio)}` : ''; };
  const oculta = (chave, nome, valor) => ({ chave, nome, escondida:true, valor:valor || (c => c[chave] ?? '') });
  $('#sel-corpo').innerHTML = UI.tabela({ id:'ps-cand', rotulo:'Candidatos', linhas:PS.candidatos, conta:['candidato', 'candidatos'], nomeDe:c => c.nome,
    busca:{ exemplo:'Nome, e-mail, protocolo ou curso', texto:c => [c.nome, c.email, c.protocolo, c.curso].filter(Boolean).join(' ') },
    filtros:[{ chave:'sit', nome:'Situação', todos:'Todas', opcoes:ordem.map(s => [s, PS_ST[s][0]]), valor:c => c.status },
      areas.length > 1 && { chave:'area', nome:'Área', todos:'Todas', opcoes:areas.map(a => [a, a]), valor:c => c.areas_interesse || [] }].filter(Boolean),
    ...(PS.filtroPedido != null ? { inicial:{ filtros:{ sit:PS.filtroPedido } } } : {}),
    abrir:c => psAbrirFicha(c.id),
    colunas:[
      oculta('protocolo', 'Protocolo'),
      { chave:'nome', nome:'Candidato', cel:'nome', valor:c => c.nome, html:c => `${esc(c.nome)}<small>${esc(c.protocolo || 'Sem protocolo')}</small>` },
      { chave:'curso', nome:'Curso', valor:c => [c.curso, c.periodo].filter(Boolean).join(', ') },
      { chave:'sit', nome:'Situação', valor:c => (PS_ST[c.status] || [c.status])[0], ordem:c => ordem.indexOf(c.status), html:c => psPill(c.status) },
      { chave:'dinamica', nome:'Dinâmica', cel:'rot', valor:c => quando(c, 'dinamica'), html:c => esc(psHorario(psAgendDe(c.id, 'dinamica'))) },
      { chave:'entrevista', nome:'Entrevista', cel:'rot', valor:c => quando(c, 'entrevista'), html:c => esc(psHorario(psAgendDe(c.id, 'entrevista'))) },
      { chave:'nota', nome:'Nota', cel:'rot', num:true, valor:c => psMedia(psAvalsDe(c.id)) ?? '', html:c => psNota(psMedia(psAvalsDe(c.id))) },
      oculta('email', 'E-mail'), oculta('telefone', 'Telefone'), oculta('instituicao', 'Instituição'),
      oculta('areas_interesse', 'Áreas de interesse', c => (c.areas_interesse || []).join(', ')), oculta('disponibilidade', 'Disponibilidade'), oculta('como_soube', 'Como soube'),
      { chave:'criado_em', nome:'Inscrição', cel:'fim', valor:c => c.criado_em || '', html:c => esc(UI.dataCurta(c.criado_em)) }],
    acoes:c => psMenuDe(c), marcar:{ acoes:[{ texto:'Mudar situação', classe:'solid', fazer:l => psMoverLote(l) }] },
    csv:`candidatos-${PS.ed.slug || 'ps'}.csv`,
    extraHtml:fila.length ? `<button type="button" class="btn solid" onclick="psAbrirFicha('${esc(fila[0].id)}')">${fila.length === 1 ? 'Analisar inscrição' : `Analisar as ${fila.length} inscrições`}</button>` : '',
    vazio:{ titulo:'Nenhuma inscrição nesta edição.' } });
  PS.filtroPedido = null;
}
const psMov = st => PS_MOVS.find(m => m[0] === st);
/* os passos naturais primeiro; o resto fica em "Outra situação" */
const psMenuDe = c => [...(PS_PASSOS[c.status] || []).map((st, i) => ({ texto:psMov(st)[1], icone:i ? 'fechar' : 'visto', fazer:() => psDecidir(c.id, st) })),
  { texto:'Outra situação', icone:'trocar', fazer:() => psMoverLote([c]) }, '-',
  { texto:'E-mail de confirmação', icone:'email', fazer:() => psEmailConfirmacao(c.id) },
  c.email && { texto:'Copiar e-mail', icone:'copiar', fazer:() => copiar(c.email) }];

/* muda a situação de um ou de vários. Na janela, a situação de destino vem
   sugerida pelo passo natural de quem foi marcado. */
function psMoverLote(linhas){
  const ids = linhas.map(c => c.id), sts = [...new Set(linhas.map(c => c.status))], um = linhas.length === 1 ? linhas[0] : null;
  psJanela({ titulo:um ? `Situação de ${um.nome}` : `Situação de ${linhas.length} candidatos`, info:PS_SO_PUBLICADO,
    texto:sts.length === 1 ? `Hoje: ${(PS_ST[sts[0]] || [sts[0]])[0]}.` : 'Os marcados estão em situações diferentes.',
    corpoHtml:UI.campo({ id:'ps-mov', rotulo:'Nova situação', valor:sts.length === 1 ? PS_PASSOS[sts[0]]?.[0] : '', opcoes:[['', 'Escolha'], ...PS_MOVS.map(m => [m[0], m[1]])] }),
    botao:um ? 'Mudar situação' : `Mudar os ${linhas.length}`,
    aoSalvar:async () => {
      const alvo = psV('ps-mov'); if (!psConferir([['ps-mov', !!alvo, 'Escolha a nova situação.']])) return false;
      await psGravar(sb.from('ps_candidatos').update({ status:alvo }).in('id', ids), um ? `${um.nome}: ${psMov(alvo)[2]}.` : `${ids.length} candidatos: ${psMov(alvo)[2]}.`);
      if (um && PS.ficha) psAbrirFicha(um.id);
    } });
}
/* a decisão de um clique: grava, oferece desfazer e, na fila, segue para a
   próxima pessoa. Com a ficha aberta, o "Desfazer" fica dentro dela: o
   aviso que passa é inerte por baixo de uma janela modal. */
async function psDecidir(id, st, bt){
  const c = psCand(id); if (!c) return;
  const antes = c.status, naFila = antes === 'inscrito' && !!PS.ficha, fila = PS.candidatos.filter(x => x.status === 'inscrito').map(x => x.id), aqui = fila.indexOf(id);
  const texto = `${c.nome}: ${psMov(st)[2]}.`;
  await NRO.ocupado(bt, async () => { try {
    const { error } = await sb.from('ps_candidatos').update({ status:st }).eq('id', id); if (error) throw error;
    await psAtualizar();
    if (!PS.ficha) return toast(texto, false, { rotulo:'Desfazer', fazer:() => psDesfazer(id, antes) });
    PS.feito = { id, antes, texto };
    const prox = naFila ? fila[aqui + 1] || fila.find(x => x !== id) : null;
    psAbrirFicha(prox && psCand(prox)?.status === 'inscrito' ? prox : id, { pausa:true });
  } catch(e){ falha(e, 'Não foi possível mudar a situação'); } });
}
const psDesfazer = (id, antes) => psTentar(async () => {
  PS.feito = null;
  await psGravar(sb.from('ps_candidatos').update({ status:antes }).eq('id', id), `${psCand(id)?.nome || 'O candidato'} voltou a ${(PS_ST[antes] || [antes])[0].toLowerCase()}.`);
  if (PS.ficha) psAbrirFicha(id);
}, 'Não foi possível desfazer');
const psFeitoHTML = () => PS.feito ? `<p class="ps-feito" role="status"><span>${esc(PS.feito.texto)}</span><button type="button" class="btn ghost mini" onclick="NRO.ocupado(this,()=>psDesfazer(PS.feito.id,PS.feito.antes))">Desfazer</button></p>` : '';

/* ---------- a ficha do candidato ----------
   Uma folha ao lado da tabela. O que decide vem primeiro; os dados
   pessoais ficam em outra parte, fora da leitura de quem analisa. */
const psCopiarEmail = em => `<button type="button" class="n-bic ps-copiar-email" aria-label="Copiar o e-mail ${esc(em)}" data-em="${esc(em)}" onclick="event.stopPropagation();copiar(this.dataset.em)">${UI.ic('copiar', 'p')}</button>`;
const PS_FICHA_PARTES = [['candidatura', 'Candidatura'], ['avaliacoes', 'Avaliações'], ['pessoais', 'Dados pessoais']];

function psAbrirFicha(id, { parte, pausa } = {}){
  const c = psCand(id); if (!c) return;
  if (parte) PS.fichaParte = parte; else if (PS.fichaId !== id) PS.fichaParte = 'candidatura';
  PS.fichaId = id;
  if (!PS.ficha){
    PS.ficha = NRO.folha({ titulo:c.nome, corpoHtml:' ', peHtml:' ', larga:true, aoFechar:() => { PS.ficha = null; PS.fichaId = null; PS.feito = null;
      if (/^#\/selecao\/candidatos\/./.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + '#/selecao/candidatos'); } });
    PS.ficha.classList.add('ps-ficha');
  }
  if (PS.tab === 'candidatos' && psAqui()) history.replaceState(null, '', location.pathname + location.search + '#/selecao/candidatos/' + encodeURIComponent(id));
  const d = PS.ficha, fila = PS.candidatos.filter(x => x.status === 'inscrito'), i = fila.findIndex(x => x.id === id);
  d.querySelector('.n-folha-topo > div').innerHTML = `<h2 id="ps-ficha-t">${esc(c.nome)}</h2><p class="ps-ficha-sub"><span class="n-cod">${esc(c.protocolo || 'Sem protocolo')}</span> ${psPill(c.status)}${
    c.status === 'integrado' && c.registro_membro ? `<a href="#/pessoas/${Number(c.registro_membro)}">Registro ${Number(c.registro_membro)}</a>` : ''}</p>`;
  d.setAttribute('aria-labelledby', 'ps-ficha-t');
  d.querySelector('.n-folha-corpo').innerHTML = `${psFeitoHTML()}<div class="ps-ficha-barra">${UI.recorte(PS_FICHA_PARTES.map(([k, l]) => [k, k === 'avaliacoes' && psAvalsDe(id).length ? `${l} ${psAvalsDe(id).length}` : l]), PS.fichaParte, 'psFichaTab', 'Partes da ficha')}${
    i >= 0 && fila.length > 1 ? `<span class="ps-fila-nav"><span>${i + 1} de ${fila.length} a analisar</span><button type="button" class="n-bic" aria-label="Anterior" ${i ? '' : 'disabled'} onclick="psAbrirFicha('${esc(fila[i - 1]?.id || '')}')">${UI.ic('esquerda')}</button><button type="button" class="n-bic" aria-label="Próxima" ${i < fila.length - 1 ? '' : 'disabled'} onclick="psAbrirFicha('${esc(fila[i + 1]?.id || '')}')">${UI.ic('direita')}</button></span>` : ''}</div>
    <div id="ps-ficha-parte">${psFichaParteHTML(c)}</div>`;
  d.querySelector('.n-folha-corpo').scrollTop = 0;
  const [sim, nao] = PS_PASSOS[c.status] || [], bt = (st, cls) => `<button type="button" class="btn ${cls}" data-decide="${st}" onclick="psDecidir('${esc(id)}','${st}',this)">${esc(psMov(st)[1])}</button>`;
  d.querySelector('.n-folha-pe').innerHTML = `<button type="button" class="btn" aria-haspopup="menu" onclick="psFichaMenu(this,'${esc(id)}')">Mais ações</button><span class="ps-pe-fim">${nao ? bt(nao, 'ghost') : ''}${sim ? bt(sim, 'confirma') : c.status === 'aprovado_final' ? `<button type="button" class="btn confirma" onclick="psIntegrarCand('${esc(id)}')">Integrar ao quadro</button>` : ''}</span>`;
  /* na fila, o botão da próxima pessoa nasce no mesmo lugar: um segundo clique não pode decidir por ela */
  if (pausa){ const t = d.querySelector('#ps-ficha-t'); t.tabIndex = -1; t.focus({ preventScroll:true }); const b = [...d.querySelectorAll('[data-decide]')]; b.forEach(x => { x.disabled = true; }); setTimeout(() => b.forEach(x => { x.disabled = false; }), 700); }
}
function psFichaTab(parte){ psAbrirFicha(PS.fichaId, { parte }); PS.ficha.querySelector('.n-recorte [aria-pressed="true"]')?.focus(); }
function psFichaMenu(bt, id){
  const c = psCand(id);
  NRO.menu(bt, [{ texto:'Outra situação', icone:'trocar', fazer:() => psMoverLote([c]) }, { texto:'E-mail de confirmação', icone:'email', fazer:() => psEmailConfirmacao(id) }, { texto:'Editar competências', icone:'editar', fazer:() => psEditarComps(id) },
    { texto:'Copiar endereço da ficha', icone:'link', fazer:() => copiar(location.origin + location.pathname + '#/selecao/candidatos/' + id) }]);
}
const psTexto = (titulo, t) => t ? `<section class="n-secao"><div class="n-secao-topo"><h3>${titulo}</h3></div><p class="ps-prosa">${esc(t)}</p></section>` : '';
function psFichaParteHTML(c){
  if (PS.fichaParte === 'avaliacoes') return psFichaAvals(c);
  if (PS.fichaParte === 'pessoais') return UI.pares([['E-mail', c.email && `${esc(c.email)} ${psCopiarEmail(c.email)}`], ['Telefone', esc(c.telefone)], ['Nascimento', c.data_nascimento && esc(fmtD(c.data_nascimento))],
    ['Cidade de origem', esc(c.cidade_origem)], ['Gênero', esc(c.genero)], ['Autodeclaração racial', esc(c.autodeclaracao_racial)], ['Matrícula', esc(c.matricula)],
    ['Autorização de imagem', c.autorizacao_imagem == null ? '' : c.autorizacao_imagem ? 'Sim' : 'Não'], ['Inscrição', c.criado_em && esc(fmtDT(c.criado_em))]]);
  const links = [['Lattes',c.lattes],['GitHub',c.github],['LinkedIn',c.linkedin],['Instagram',c.instagram],['Portfólio',c.portfolio]].filter(x => x[1])
    .map(([l, u]) => `<a href="${esc(/^https?:/.test(u) ? u : 'https://' + u)}" target="_blank" rel="noopener">${l}</a>`).join(', ');
  const ags = PS.agends.filter(a => a.candidato_id === c.id);
  return psTexto('Motivação', c.motivacao) + psTexto('Experiências', c.background)
    + UI.pares([['Curso', esc([c.curso, c.periodo].filter(Boolean).join(', '))], ['Instituição', esc(c.instituicao)], ['Áreas de interesse', psTags(c.areas_interesse)], ['Disponibilidade', esc(c.disponibilidade)],
      ['Acessibilidade', esc(c.acessibilidade)], ['Já tem experiência', psTags(c.competencias)], ['Quer desenvolver', psTags(c.competencias_desejadas)], ['Links', links], ['Como soube', esc(c.como_soube)]])
    + (ags.length ? UI.secao({ titulo:'Agendamentos', corpoHtml:UI.lista(ags.map(a => { const s = a.slot, ent = a.fase === 'entrevista'; return UI.item({ quebra:true, iconeHtml:UI.quadro(psOnline(s) ? 'video' : 'agenda'), titulo:`${ent ? 'Entrevista' : 'Dinâmica'}${s ? `, ${UI.dataCurta(s.data)}` : ''}`,
      detalheHtml:s ? `${psHoras(s)}${s.criado_por && ent ? `, com ${esc(s.criado_por)}` : ''}${psOnline(s) ? `, <a href="${esc(s.link_reuniao)}" target="_blank" rel="noopener">abrir a chamada</a>` : s.local ? ', ' + esc(s.local) : ''}` : '',
      fimHtml:a.compareceu === true ? UI.estado('aprovado', 'Compareceu') : a.compareceu === false ? UI.estado('recusado', 'Faltou') : '' }); })) }) : '')
    + (c.status === 'trainee' ? UI.nota('neutra', 'Admissão e efetivação ficam em <a href="#/selecao/trainees">Trainees</a>.') : '');
}
function psFichaAvals(c){
  const fases = Object.keys(PS_FASES_AVAL).filter(f => psAvalsDe(c.id, f).length), abertas = Object.keys(PS_FASES_AVAL).filter(f => PS_FASES_AVAL[f].el.includes(c.status));
  return (abertas.length ? `<div class="n-acoes ps-avaliar">${abertas.map(f => `<button type="button" class="btn ghost" onclick="psAbrirAval('${esc(c.id)}','${f}')">${psAvalsDe(c.id, f).some(a => a.avaliador_id === state.perfil.id) ? 'Editar' : 'Avaliar'} ${esc(PS_FASES_AVAL[f].curto.toLowerCase())}</button>`).join('')}</div>` : '')
    + (fases.map(f => { const l = psAvalsDe(c.id, f); return UI.secao({ titulo:PS_FASES_AVAL[f].lbl, acaoHtml:`<b class="ps-nota">Nota ${psNota(psMedia(l))}</b>`,
      corpoHtml:UI.lista(l.map(a => UI.item({ quebra:true, iconeHtml:UI.retrato({ nome:a.avaliador }), titulo:a.avaliador || 'Sem nome', detalhe:a.parecer || Object.entries(a.criterios || {}).map(([k, v]) => `${k} ${v}`).join(', '),
        fimHtml:`${a.recomendacao ? `<span class="n-tag">${esc(PS_REC[a.recomendacao] || a.recomendacao)}</span> ` : ''}<b>${psNota(a.nota)}</b>` }))) }); }).join('') || UI.vazio({ titulo:'Nenhuma avaliação registrada.' }));
}
/* cria o membro a partir do candidato aprovado no final */
function psIntegrarCand(id){
  const c = psCand(id), prox = Math.max(0, ...state.membros.map(m => m.registro)) + 1, deptos = [...new Set(state.membros.map(m => m.departamento).filter(Boolean))].sort();
  psJanela({ titulo:`Integrar ${c.nome}`, info:'Cria o registro no quadro com os dados da ficha, grava a ocorrência de ingresso e marca o candidato como integrado.', botao:'Integrar', classe:'confirma',
    corpoHtml:`<div class="form-grid">${UI.campo({ id:'ps-int-reg', rotulo:'Registro', tipo:'number', valor:prox, extra:{ min:1 } })}${UI.campo({ id:'ps-int-dep', rotulo:'Departamento', opcional:true, opcoes:[['', 'Sem departamento'], ...deptos.map(d => [d, d])] })}${UI.campo({ id:'ps-int-cargo', rotulo:'Cargo', valor:'Membro' })}</div>`,
    aoSalvar:async () => {
      const reg = parseInt(psV('ps-int-reg'), 10); if (!psConferir([['ps-int-reg', reg > 0, 'Informe o número de registro.']])) return false;
      const { data, error } = await sb.rpc('ps_integrar', { p_candidato:id, p_registro:reg, p_departamento:psV('ps-int-dep') || null, p_cargo:psV('ps-int-cargo') || null });
      if (error) throw error;
      if (data?.status === 'registro_em_uso') return UI.erroNoCampo('ps-int-reg', 'Este registro já está em uso.');
      if (data?.status !== 'ok'){ $('#ps-jan-er').textContent = data?.status === 'status_invalido' ? 'O candidato precisa estar como trainee ou aprovado no final.' : motivoRPC(data, null, 'Não foi possível integrar'); return false; }
      toast(`${c.nome} entrou no quadro com o registro ${reg}.`);
      await psRelerMembros(); await psAtualizar(); if (PS.ficha) psAbrirFicha(id);
    } });
}
/* o quadro da casca ganha a pessoa nova sem precisar sair e entrar */
async function psRelerMembros(){
  const { data } = await sb.from('membros').select('registro,nome,cargo,departamento,status,grupos,gestor_registro,foto_url,email_nro,email_pessoal,telefone').order('nome');
  if (data) state.membros = data;
}

/* ---------- e-mail de confirmação da inscrição ----------
   Abre com o texto de deferimento e o número do protocolo. O texto é
   editável antes de seguir para o aplicativo de e-mail ou para o Gmail. */
function psTextoConfirmacao(c){
  const ed = PS.ed, prim = String(c.nome||'').trim().split(/\s+/)[0] || '';
  const prot = c.protocolo || '(protocolo não gerado)';
  const din = PS.etapas.find(e=>e.fase==='dinamica');
  const assunto = `NeuroDynamics: inscrição deferida sob o protocolo #${prot}`;
  const corpo = [
    `Olá, ${prim}!`,
    `Confirmamos o recebimento e a análise da sua inscrição no ${ed?ed.nome:'processo seletivo'} da NeuroDynamics.`,
    `A sua inscrição foi DEFERIDA: você segue para a primeira fase do processo seletivo.`,
    `Protocolo: ${prot}\nSituação: inscrição deferida\nInscrição recebida em: ${c.criado_em?fmtDT(c.criado_em):'—'}`,
    `Guarde o número do protocolo. É com ele e com o e-mail cadastrado (${c.email}) que você acompanha todas as fases em ${SITE_PS}/#/acompanhar.`,
    `Ao final do período de inscrições acesse a página "Acompanhar", informe o protocolo e o e-mail e escolha o horário da sua dinâmica em grupo${din?`, prevista para ${fmtD(din.data_inicio)}`:''}.`,
    `Este é um e-mail automático, não é necessário respondê-lo.`,
    `Comitê de Seleção\nNeuroDynamics\nEscola de Engenharia da UFMG`
  ].join('\n\n');
  return {assunto, corpo};
}
function psEmailConfirmacao(id){
  const c = psCand(id); if(!c) return;
  const t = psTextoConfirmacao(c), jaDeferido = PS_SETS.deferimento.includes(c.status);
  NRO.janela(`<div class="n-tit"><h3>Confirmação da inscrição</h3>${UI.info('O portal não envia este e-mail: ele abre o Gmail ou o aplicativo de e-mail com o texto pronto.', 'Sobre o envio')}</div>
    <form class="ps-form" onsubmit="event.preventDefault();psEmailAbrir('gmail')">
    ${!c.protocolo ? UI.nota('erro', '<b>Candidato sem protocolo.</b><p>Ajuste o texto antes de enviar.</p>') : ''}
    ${!jaDeferido ? UI.nota('atencao', `<b>O texto comunica o deferimento.</b><p>${esc(c.nome)} está como ${esc((PS_ST[c.status]||[c.status])[0].toLowerCase())}.</p>`) : ''}
    ${UI.campo({ id:'pse-para', rotulo:'Destinatário', tipo:'email', valor:c.email })}${UI.campo({ id:'pse-assunto', rotulo:'Assunto', valor:t.assunto })}${UI.campo({ id:'pse-corpo', rotulo:'Mensagem', valor:t.corpo, linhas:12 })}
    <div class="n-acoes"><button type="button" class="btn" onclick="psEmailCopiar()">Copiar texto</button><button type="button" class="btn ghost" onclick="psEmailAbrir('mailto')">Aplicativo de e-mail</button><button class="btn solid">Abrir no Gmail</button></div></form>`, { tamanho:'larga' });
}
function psEmailCopiar(){ copiar($('#pse-assunto').value + '\n\n' + $('#pse-corpo').value); }
function psEmailAbrir(via){
  const para = psV('pse-para'), su = $('#pse-assunto').value, corpo = $('#pse-corpo').value;
  if(!psConferir([['pse-para', !!para, 'Informe o destinatário.']])) return;
  if(via==='gmail'){ window.open(gmailCompose({to:para, su, body:corpo}), '_blank', 'noopener'); return; }
  abrirEmail(`mailto:${encodeURIComponent(para)}?subject=${encodeURIComponent(su)}&body=${encodeURIComponent(corpo)}`);
}

/* ============================================================
   COMPETÊNCIAS DO CANDIDATO
   Duas listas, a que a pessoa já tem e a que quer desenvolver: marcar
   numa tira da outra.
   ============================================================ */
let psCompEdit = null;
const psFaltaV11 = oque => UI.nota('erro', `<b>${esc(oque)} não estão no banco.</b><p>Falta aplicar a migração <code>soma_v11_ps_faq.sql</code>. Avise a administração.</p>`);
function psEditarComps(id){
  const c = psCand(id); if(!c) return;
  if(!PS.v11 && !PS.competencias.length){ NRO.janela(`<h3>Competências</h3>${psFaltaV11('As competências')}<div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button></div>`); return; }
  psCompEdit = { id, lista:'tem', tem:[...(c.competencias||[])], quer:[...(c.competencias_desejadas||[])] };
  psJanela({ titulo:`Competências de ${c.nome.split(' ')[0]}`, tamanho:'larga', corpoHtml:`<div id="comp-corpo">${psCompsCorpo()}</div>
    ${UI.campo({ id:'comp-nova', rotulo:'Fora do catálogo', opcional:true, controleHtml:`<span class="ps-junto"><input id="comp-nova" placeholder="Libras" aria-describedby="comp-nova-er" onkeydown="if(event.key==='Enter'){event.preventDefault();psCompNova()}"><button type="button" class="btn ghost" onclick="psCompNova()">Incluir</button></span>` })}`,
    aoSalvar:() => psSalvarComps() });
}
function psCompsCorpo(){
  const E = psCompEdit, cat = PS.competencias.filter(c => c.ativa), grupos = new Map(), outra = E.lista === 'tem' ? 'quer' : 'tem', rot = { tem:'já tem', quer:'quer desenvolver' };
  for (const c of cat) grupos.set(c.grupo, [...(grupos.get(c.grupo) || []), c.nome]);
  /* a que a pessoa tem mas saiu do catálogo continua à vista */
  const fora = [...new Set([...E.tem, ...E.quer])].filter(t => !cat.some(c => c.nome === t));
  if (fora.length) grupos.set('Fora do catálogo', fora);
  E.nomes = [...grupos.values()].flat();
  /* pelo índice, não pelo nome: aspas no nome quebrariam o onchange */
  return `${UI.recorte([['tem', `Já tem ${E.tem.length || ''}`.trim()], ['quer', `Quer desenvolver ${E.quer.length || ''}`.trim()]], E.lista, 'psCompLista', 'Lista')}
    ${[...grupos].map(([g, itens]) => `<div class="ps-comp"><h4 class="n-rot">${esc(g)}</h4>${UI.escolhas({ nome:'ps-comp', varias:true, rotulo:g, aoMudar:'psCompMarca(+this.value,this.checked)', valor:itens.filter(n => E[E.lista].includes(n)).map(n => E.nomes.indexOf(n)),
      itens:itens.map(n => [E.nomes.indexOf(n), E[outra].includes(n) ? `${n} (${rot[outra]})` : n]) })}</div>`).join('') || UI.vazio({ titulo:'Catálogo vazio.' })}`;
}
function psCompRedesenhar(foco){ $('#comp-corpo').innerHTML = psCompsCorpo(); foco && $('#comp-corpo').querySelector(foco)?.focus(); }
function psCompLista(l){ psCompEdit.lista = l; psCompRedesenhar('.n-recorte [aria-pressed="true"]'); }
function psCompMarca(i, on){
  const E = psCompEdit, nome = E.nomes[i], outra = E.lista === 'tem' ? 'quer' : 'tem';
  E.tem = E.tem.filter(x => x !== nome); E.quer = E.quer.filter(x => x !== nome); if (on) E[E.lista].push(nome);
  psCompRedesenhar(`input[value="${E.nomes.indexOf(nome)}"]`);
}
function psCompNova(){
  const nome = psV('comp-nova'); if (!nome) return;
  if (!psConferir([['comp-nova', !psCompEdit.tem.includes(nome) && !psCompEdit.quer.includes(nome), 'Essa competência já está na ficha.']])) return;
  psCompEdit[psCompEdit.lista].push(nome); $('#comp-nova').value = ''; psCompRedesenhar();
}
async function psSalvarComps(){
  const E = psCompEdit;
  await psGravar(sb.from('ps_candidatos').update({ competencias:E.tem, competencias_desejadas:E.quer }).eq('id', E.id), 'Competências atualizadas.');
  if (PS.ficha) psAbrirFicha(E.id);
}

/* ============================================================
   AVALIAÇÃO
   Cada membro do comitê registra a própria avaliação, por critério;
   a nota do candidato na fase é a média de todas.
   ============================================================ */
function psFaseAval(f){ PS.faseAval = f; psAvaliacao(); document.querySelector('#sel-corpo .n-recorte [aria-pressed="true"]')?.focus(); }
function psAvaliacao(){
  const fase = PS.faseAval, cf = PS_FASES_AVAL[fase], uid = state.perfil.id, comHorario = fase === 'dinamica' || fase === 'entrevista';
  const linhas = PS.candidatos.filter(c => cf.el.includes(c.status)).map(c => { const avs = psAvalsDe(c.id, fase); return { id:c.id, c, avs, media:psMedia(avs), minha:avs.find(a => a.avaliador_id === uid), s:comHorario ? psAgendDe(c.id, fase)?.slot : null }; })
    .sort((a, b) => (b.media ?? -1) - (a.media ?? -1));
  const falta = linhas.filter(l => !l.minha).length;
  const recs = l => Object.keys(PS_REC).map(r => [l.avs.filter(a => a.recomendacao === r).length, PS_REC[r].toLowerCase()]).filter(x => x[0]).map(([n, t]) => `${n} ${t}`).join(', ');
  $('#sel-corpo').innerHTML = `<div class="ps-barra">${UI.recorte(Object.keys(PS_FASES_AVAL).map(f => [f, PS_FASES_AVAL[f].curto]), fase, 'psFaseAval', 'Fase')}</div>`
    + UI.tabela({ id:'ps-aval-' + fase, rotulo:cf.lbl, linhas, conta:['candidato', 'candidatos'], nomeDe:l => l.c.nome, abrir:l => psAbrirAval(l.c.id, fase),
      busca:linhas.length > 8 ? { exemplo:'Nome ou protocolo', texto:l => `${l.c.nome} ${l.c.protocolo || ''}` } : null,
      filtros:[{ chave:'minha', nome:'Sua avaliação', todos:'Todas', opcoes:[['falta', `Falta avaliar${falta ? ` (${falta})` : ''}`], ['feita', 'Já avaliados']], valor:l => l.minha ? 'feita' : 'falta' }],
      colunas:[
        { chave:'nome', nome:'Candidato', cel:'nome', valor:l => l.c.nome, html:l => `${esc(l.c.nome)}<small>${esc(l.c.protocolo || '')}</small>` },
        { chave:'sit', nome:'Situação', valor:l => (PS_ST[l.c.status] || [''])[0], html:l => psPill(l.c.status) },
        comHorario && { chave:'hora', nome:'Horário', valor:l => l.s ? `${l.s.data} ${l.s.hora_inicio}` : '', html:l => l.s ? esc(`${UI.dataCurta(l.s.data)}, ${psHm(l.s.hora_inicio)}`) : '' },
        { chave:'recs', nome:'Recomendações', valor:recs },
        { chave:'media', nome:'Nota', cel:'rot', num:true, valor:l => l.media ?? '', html:l => l.media == null ? '' : `<b class="ps-nota">${psNota(l.media)}</b> <span class="n-ajuda">${psConta(l.avs.length, 'avaliação', 'avaliações')}</span>` },
        { chave:'minha', nome:'Sua avaliação', cel:'fim', valor:l => l.minha?.nota ?? '', html:l => l.minha ? UI.estado('aprovado', psNota(l.minha.nota)) : UI.estado('espera', 'Falta') }].filter(Boolean),
      acoes:l => [{ texto:l.minha ? 'Editar sua avaliação' : 'Avaliar', icone:'editar', fazer:() => psAbrirAval(l.c.id, fase) }, { texto:'Ver a ficha', icone:'pessoa', fazer:() => psAbrirFicha(l.c.id) }],
      vazio:{ titulo:'Nenhum candidato nesta fase.' } });
}
function psAbrirAval(candId, fase){
  const c = psCand(candId), cf = PS_FASES_AVAL[fase], minha = psAvalsDe(candId, fase).find(a => a.avaliador_id === state.perfil.id), crit = minha?.criterios || {};
  const d = psJanela({ titulo:`${cf.lbl}: ${c.nome}`, info:'A nota geral é a média dos critérios preenchidos. A do candidato é a média das avaliações do comitê.', botao:'Salvar avaliação', persistente:true,
    corpoHtml:`<div class="ps-crits">${cf.crit.map((cr, i) => `<div class="ps-crit"><span id="ps-cr-${i}">${esc(cr)}</span>${UI.escolhas({ nome:`ps-cr-${i}`, rotulo:`${cr}, de 1 a 5`, valor:crit[cr], itens:[1, 2, 3, 4, 5].map(n => [n, String(n)]) })}</div>`).join('')}<div class="ps-crit geral"><b>Nota geral</b><output id="ps-av-nota"></output></div></div>
      ${UI.campo({ id:'ps-av-parecer', rotulo:'Parecer', opcional:true, linhas:3, valor:minha?.parecer })}
      <fieldset class="fld ps-rec"><legend class="n-rot">Recomendação <span class="n-opcional">opcional</span></legend>${UI.escolhas({ nome:'ps-rec', rotulo:'Recomendação', valor:minha?.recomendacao, itens:Object.entries(PS_REC) })}</fieldset>`,
    aoSalvar:() => psSalvarAval(candId, fase, crit) });
  /* o critério sai pelo índice, não pelo nome: nome com aspas quebraria o seletor */
  const notas = () => cf.crit.map((cr, i) => +(d.querySelector(`[name="ps-cr-${i}"]:checked`)?.value || 0)).filter(Boolean);
  const mostrar = () => { const n = notas(); d.querySelector('#ps-av-nota').textContent = n.length ? psNota(n.reduce((s, x) => s + x, 0) / n.length) : ''; };
  d.addEventListener('change', mostrar); mostrar();
}
async function psSalvarAval(candId, fase, antes){
  const criterios = { ...antes }; PS_FASES_AVAL[fase].crit.forEach((cr, i) => { const v = document.querySelector(`[name="ps-cr-${i}"]:checked`)?.value; if (v) criterios[cr] = +v; });
  const notas = Object.values(criterios).filter(n => n > 0);
  if(!notas.length){ $('#ps-jan-er').textContent = 'Dê nota a pelo menos um critério.'; document.querySelector('[name="ps-cr-0"]')?.focus(); return false; }
  const nota = Math.round(notas.reduce((s, n) => s + n, 0) / notas.length * 100) / 100;
  await psGravar(sb.from('ps_avaliacoes').upsert({
    candidato_id:candId, fase, criterios, nota, parecer:psV('ps-av-parecer') || null,
    recomendacao:document.querySelector('[name="ps-rec"]:checked')?.value || null, avaliador_id:state.perfil.id, avaliador:quemSouEu()
  }, { onConflict:'candidato_id,fase,avaliador_id' }), 'Avaliação salva.');
  if (PS.ficha && PS.fichaId === candId) psAbrirFicha(candId);
}

/* A busca global acha candidato por nome, protocolo ou curso, depois
   que a Seleção foi aberta uma vez. */
registrarBusca({
  fonte:'selecao', rotulo:'Candidatos',
  buscar: (t) => filtrarSimples(PS.candidatos.map(c => ({
    titulo: c.nome,
    sub: `${(PS_ST[c.status]||[c.status])[0]}${c.curso ? ', ' + c.curso : ''}`,
    codigo: c.protocolo || '',
    href: '#/selecao/candidatos/' + c.id
  })), t, 6)
});
