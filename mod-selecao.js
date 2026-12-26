/* ============================================================
   MÓDULO · SELEÇÃO — o processo seletivo, por dentro
   Veio do SOMA · Gestão (soma-legado.html, SOMA 7.0 a 12.0), com a
   lógica, os textos e as regras intactos e a marcação refeita para o
   portal. O site público (selecao.neurodynamics.dev) é o outro lado:
   inscrição, acompanhamento, agendamento e as três páginas da dinâmica
   leem daqui o que foi publicado.

   Rotas:
     #/selecao                        visão geral
     #/selecao/<aba>                  candidatos, avaliacao, agenda,
                                      dinamica, publicacoes, faq, config
     #/selecao/candidatos/<id>        a lista, com a ficha aberta
     #/selecao/dinamica/<sub>         painel, roteiro, desafio,
                                      criterios, janelas

   Papéis: admin, pessoal e selecao (Comitê de Seleção). A barreira de
   verdade é a RLS das tabelas ps_* (migrações soma_v06, v07, v11, v12
   e a v31, das entrevistas online e dos e-mails).

   Depende da casca para: sb, $, esc, norm, state, can, podeSelecao,
   toast, falha, abreModal, fechaModal, confirma, copiar, abrirEmail,
   gmailCompose, fmtD, fmtDT, hojeISO, ic, ibtn, avatarFoto, nomeDe,
   quemSouEu, FOTOS_BASE, FOTO_EXTS, ABAS_SELECAO, route,
   registrarBusca, filtrarSimples, dica, motivoRPC.
   ============================================================ */

const SITE_PS = 'https://selecao.neurodynamics.dev';
const PS_ST = {
  inscrito:['Inscrito, em análise','dt-info'], indeferido:['Indeferido','dt-bad'],
  deferido:['Deferido','dt-ok'],
  reprovado_dinamica:['Reprovado na dinâmica','dt-bad'], aprovado_dinamica:['Aprovado na dinâmica','dt-ok'],
  reprovado_entrevista:['Reprovado na entrevista','dt-bad'], aprovado_entrevista:['Aprovado na entrevista','dt-ok'],
  trainee:['Trainee','dt-warn'], reprovado_final:['Reprovado no final','dt-bad'],
  aprovado_final:['Aprovado no final','dt-ok'], integrado:['Integrado','dt-ok'],
  desistente:['Desistente','dt-gray']
};
const PS_MOVS = [
  ['deferido','Deferir inscrição'], ['indeferido','Indeferir inscrição'],
  ['aprovado_dinamica','Aprovar na 1ª fase (dinâmica)'], ['reprovado_dinamica','Reprovar na 1ª fase (dinâmica)'],
  ['aprovado_entrevista','Aprovar na 2ª fase (entrevista)'], ['reprovado_entrevista','Reprovar na 2ª fase (entrevista)'],
  ['trainee','Iniciar período trainee'],
  ['aprovado_final','Aprovar no resultado final'], ['reprovado_final','Reprovar no resultado final'],
  ['desistente','Marcar como desistente']
];
const PS_FASES_AVAL = {
  dinamica:{lbl:'Dinâmica em grupo', el:['deferido','aprovado_dinamica','reprovado_dinamica'],
    crit:['Comunicação','Trabalho em equipe','Proatividade','Resolução de problemas','Alinhamento com a equipe']},
  entrevista:{lbl:'Entrevista individual', el:['aprovado_dinamica','aprovado_entrevista','reprovado_entrevista'],
    crit:['Motivação','Disponibilidade e comprometimento','Background técnico','Fit cultural','Clareza e comunicação']},
  desafio:{lbl:'Desafio trainee', el:['trainee','aprovado_final','reprovado_final','integrado'],
    crit:['Qualidade técnica','Cumprimento de prazos','Autonomia','Trabalho em grupo','Documentação']},
  parcial_1:{lbl:'1ª avaliação parcial', el:['trainee','aprovado_final','reprovado_final','integrado'],
    crit:['Assiduidade','Comprometimento','Evolução técnica','Trabalho em equipe']},
  parcial_2:{lbl:'2ª avaliação parcial', el:['trainee','aprovado_final','reprovado_final','integrado'],
    crit:['Assiduidade','Comprometimento','Evolução técnica','Trabalho em equipe']},
  apresentacao_final:{lbl:'Apresentação final', el:['trainee','aprovado_final','reprovado_final','integrado'],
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
const PS_FASES_ETAPA = ['divulgacao','inscricao','dinamica','entrevista','trainee','resultado','outro'];

const PS = { pronto:false, erro:null, tab:'geral', edicoes:[], ed:null,
  candidatos:[], etapas:[], slots:[], agends:[], pubs:[], avals:[], perfis:[],
  faq:[], competencias:[], v11:false,
  dinCfg:null, dinItens:[], v12:false, dinSub:'painel', dinJanela:null, envios:[], v31:false,
  mesaSel:new Set(), mesaBusca:'',
  filtros:{q:'',status:''}, selecionados:new Set(), faseAval:'dinamica', faseAgenda:'dinamica' };

const psPill = st=>{ const [l,d]=PS_ST[st]||[st,'dt-gray']; return `<span class="pill"><span class="dt ${d}"></span>${esc(l)}</span>`; };
const psHm = t=> t ? String(t).slice(0,5) : '';
const psCand = id=> PS.candidatos.find(c=>c.id===id);
const psAvalsDe = (id,fase)=> PS.avals.filter(a=>a.candidato_id===id && (!fase||a.fase===fase));
const psAgendDe = (id,fase)=> PS.agends.find(a=>a.candidato_id===id && a.fase===fase);
function psMedia(l){ const ns=l.map(a=>Number(a.nota)).filter(n=>!isNaN(n)&&n>0);
  return ns.length ? (ns.reduce((s,n)=>s+n,0)/ns.length) : null; }
const psFmtDT = d=> d ? fmtDT(d) : '—';
const psHr = '<hr style="border:none;border-top:1px solid var(--line);margin:18px 0">';
const psRot = (t)=> `<span class="ps-rot">${t}</span>`;

async function psCarregar(){
  const {data:eds, error:e0} = await sb.from('ps_edicoes').select('*').order('criado_em',{ascending:false});
  if(e0) throw e0;
  PS.edicoes = eds||[];
  if(!PS.ed || !PS.edicoes.some(x=>x.id===PS.ed.id)) PS.ed = PS.edicoes[0]||null;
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
  /* conteúdo da dinâmica em grupo: depende da soma_v12. Sem ela, a aba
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
  PS.selecionados = new Set();
  PS.pronto = true;
}
async function psRecarregar(){ PS.pronto=false; PS.erro=null; await desenhaSelecao(); }
function psTrocarEdicao(id){ PS.ed = PS.edicoes.find(x=>x.id===id)||PS.ed; PS.pronto=false; desenhaSelecao(); }
/* Trocar de aba é navegar: cada aba tem endereço, e o menu lateral acende. */
function psTab(t){ location.hash = '#/selecao' + (t && t!=='geral' ? '/'+t : ''); }

/* ============================================================
   ROTA
   ============================================================ */
const PS_DIN_SUB = [['painel','Painel'],['roteiro','Roteiro'],['desafio','Desafio'],
                    ['criterios','Critérios'],['janelas','Janelas']];
const PS_ABAS = ABAS_SELECAO.map(([s,l]) => [s || 'geral', l]);

async function pageSelecao(sub, sub2){
  PS.tab = PS_ABAS.some(([k]) => k === sub) ? sub : 'geral';
  if(PS.tab === 'dinamica'){
    if(PS_DIN_SUB.some(([k]) => k === sub2)) PS.dinSub = sub2;
    if(PS.dinSub !== 'janelas') PS.dinJanela = null;
  }
  await desenhaSelecao();
  /* #/selecao/candidatos/<id> abre a ficha por cima da lista */
  if(PS.tab === 'candidatos' && sub2 && psCand(sub2)) psAbrirFicha(sub2);
}

async function desenhaSelecao(){
  const m = $('#main');
  const topo = (acoes) => cabecalho({ espaco:'Seleção', titulo:'Processo seletivo',
    lead:'Os bastidores do processo: candidatos, avaliação, agenda, a dinâmica em grupo e o que vai para o site.', acoes:[].concat(acoes || '') });
  if(!podeSelecao()){
    m.innerHTML = topo() + `<div class="aviso-box warn"><b>Acesso restrito.</b> Esta página é do Comitê de
      Seleção: quem está num grupo com o papel Seleção, definido em Administração › Grupos.</div>`;
    return;
  }
  if(!PS.pronto && !PS.erro){
    m.innerHTML = topo() + '<div class="carregando"><span class="spin"></span> Carregando o processo seletivo…</div>';
    try{ await psCarregar(); }catch(e){ console.error(e); PS.erro = e; }
  }
  if(PS.erro){
    m.innerHTML = topo() + `<div class="aviso-box err"><b>Módulo não disponível.</b> Não foi possível carregar os
      dados do processo seletivo (${esc(PS.erro.message||'erro')}). Confira se as migrações
      <b>soma_v06_selecao.sql</b> e <b>soma_v07_selecao_slots.sql</b> foram aplicadas no Supabase.</div>
      <button class="btn ghost" onclick="psRecarregar()">Tentar de novo</button>`;
    return;
  }
  if(!PS.ed){
    m.innerHTML = topo() + `<div class="vazio"><div class="glyph">—</div><h3>Nenhuma edição encontrada</h3>
      <p>A migração soma_v06 cria o Processo Seletivo 2026 automaticamente. Você também pode criar uma edição agora.</p>
      <button class="btn solid" onclick="psNovaEdicao()">${ic('plus')} Criar edição</button></div>`;
    return;
  }
  const seletor = PS.edicoes.length>1
    ? `<select class="ps-ed" onchange="psTrocarEdicao(this.value)" aria-label="Edição do processo seletivo">
        ${PS.edicoes.map(e=>`<option value="${e.id}" ${e.id===PS.ed.id?'selected':''}>${esc(e.nome)}</option>`).join('')}</select>`
    : `<span class="pill">${esc(PS.ed.nome)}</span>`;
  m.innerHTML = topo(seletor) + `
    ${navNivel1(PS_ABAS.map(([t, l]) => [t, l, '#/selecao' + (t === 'geral' ? '' : '/' + t)]), PS.tab, 'Seleção')}
    <div id="sel-corpo"></div>`;
  ({geral:psGeral, candidatos:psCandidatos, avaliacao:psAvaliacao, agenda:psAgenda,
    dinamica:psDinamica, trainees:psTrainees, publicacoes:psPublicacoes, faq:psFaq, config:psConfig}[PS.tab]||psGeral)();
}

/* ============================================================
   VISÃO GERAL
   ============================================================ */
function psGeral(){
  const cs = PS.candidatos;
  const n = st=> cs.filter(c=>c.status===st).length;
  const nIn = sts=> cs.filter(c=>sts.includes(c.status)).length;
  const total = cs.length, max = Math.max(1, total);
  const funil = [
    ['Inscritos', total],
    ['Deferidos', nIn(PS_SETS.deferimento)],
    ['Aprovados na dinâmica', nIn(PS_SETS.resultado_dinamica)],
    ['Aprovados na entrevista', nIn(PS_SETS.resultado_entrevista)],
    ['Aprovados no final', nIn(PS_SETS.resultado_final)],
    ['Integrados', n('integrado')]
  ];
  const h = hojeISO();
  const etapaAgora = PS.etapas.find(e=> h>=e.data_inicio && h<=(e.data_fim||e.data_inicio));
  const proxEtapa = PS.etapas.find(e=> e.data_inicio > h);
  const semDin = cs.filter(c=>c.status==='deferido' && !psAgendDe(c.id,'dinamica')).length;
  const semEnt = cs.filter(c=>c.status==='aprovado_dinamica' && !psAgendDe(c.id,'entrevista')).length;
  const rascunhos = PS.pubs.filter(p=>!p.publicado).length;
  const proxSlots = PS.slots.filter(s=>s.ativo && s.data>=h).slice(0,6);
  const ocup = s=> PS.agends.filter(a=>a.slot_id===s.id).length;
  const metrica = (vl, rot)=> `<div class="metrica"><span class="rot">${rot}</span><span class="val">${vl}</span></div>`;
  $('#sel-corpo').innerHTML = `
  ${etapaAgora ? `<div class="aviso-box lima"><b>Agora no cronograma:</b> ${esc(etapaAgora.titulo)}
      (${fmtD(etapaAgora.data_inicio)}${etapaAgora.data_fim&&etapaAgora.data_fim!==etapaAgora.data_inicio?' a '+fmtD(etapaAgora.data_fim):''}).</div>`
    : proxEtapa ? `<div class="aviso-box info"><b>Próximo marco:</b> ${esc(proxEtapa.titulo)} em ${fmtD(proxEtapa.data_inicio)}.</div>` : ''}
  <div class="metricas ps-metricas">
    ${metrica(total,'Inscrições recebidas')}${metrica(n('inscrito'),'Aguardando análise')}
    ${metrica(n('deferido'),'Na fase de dinâmicas')}${metrica(n('aprovado_dinamica'),'Na fase de entrevistas')}
    ${metrica(n('trainee')+n('aprovado_entrevista'),'Trainees')}${metrica(n('aprovado_final')+n('integrado'),'Aprovados no final')}
  </div>
  <div class="ps-grade">
    <div class="card"><h3 style="margin-bottom:14px">Funil do processo</h3>
      <div class="barras">${funil.map(([l,vl])=>`<div class="barra"><span class="k">${l}</span>
        <span class="trilho"><span class="fill" style="width:${Math.round(vl/max*100)}%"></span></span>
        <span class="n">${vl}</span></div>`).join('')}</div>
    </div>
    <div class="card"><h3 style="margin-bottom:8px">Pendências</h3>
      ${[[n('inscrito'),'inscrições aguardando deferimento','candidatos'],
         [semDin,'deferidos sem dinâmica agendada','agenda'],
         [semEnt,'aprovados sem entrevista agendada','agenda'],
         [rascunhos,'publicações em rascunho','publicacoes']]
        .filter(([q])=>q>0)
        .map(([q,t,tb])=>`<div class="ps-linha"><span style="flex:1">${q} ${t}</span>
          <a class="btn ghost mini" href="#/selecao/${tb}">Ver</a></div>`).join('')
        || '<div class="empty">Nenhuma pendência. Tudo em dia.</div>'}
    </div>
    <div class="card"><h3 style="margin-bottom:8px">Próximos horários</h3>
      ${proxSlots.length ? proxSlots.map(s=>`<div class="ps-linha">
          <span style="flex:1"><b>${fmtD(s.data)}</b> ${psHm(s.hora_inicio)}–${psHm(s.hora_fim)}
            <span class="muted">(${s.fase==='dinamica'?'dinâmica':'entrevista'}${psOndeTxt(s)?', '+esc(psOndeTxt(s)):''})</span></span>
          <span class="mono small muted">${ocup(s)}/${s.capacidade}</span></div>`).join('')
        : '<div class="empty">Nenhum horário futuro aberto.<br>Abra janelas na aba Agenda.</div>'}
    </div>
  </div>
  <div class="card"><h3>Site público</h3>
    <p class="small muted" style="line-height:1.7;margin-top:6px">Inscrições, acompanhamento e agendamento dos candidatos acontecem em
    <a href="${SITE_PS}" target="_blank" rel="noopener" style="text-decoration:underline">${SITE_PS.replace('https://','')}</a>.
    Os candidatos só enxergam cada resultado depois que a publicação correspondente for <b>publicada</b> na aba Publicações.</p></div>`;
}

/* ============================================================
   CANDIDATOS
   ============================================================ */
function psFiltrados(){
  const f = PS.filtros; let lista = PS.candidatos;
  if(f.status) lista = lista.filter(c=>c.status===f.status);
  if(f.q){ const q=norm(f.q);
    lista = lista.filter(c=>norm(c.nome+' '+c.email+' '+(c.protocolo||'')+' '+(c.curso||'')).includes(q)); }
  return lista;
}
function psCandidatos(){
  const f = PS.filtros, lista = psFiltrados();
  $('#sel-corpo').innerHTML = `
  <div class="filtros">
    <div class="fld cresce"><label>Buscar</label>
      <input id="ps-busca" value="${esc(f.q)}" placeholder="Nome, e-mail, protocolo ou curso…"
        oninput="PS.filtros.q=this.value; psFiltra()"></div>
    <div class="fld"><label>Status</label>
      <select onchange="PS.filtros.status=this.value; psCandidatos()">
        <option value="">Todos</option>
        ${Object.keys(PS_ST).map(s=>`<option value="${s}" ${f.status===s?'selected':''}>${PS_ST[s][0]}</option>`).join('')}
      </select></div>
    <button class="btn ghost" onclick="psExportCSV()">${ic('down')} Exportar CSV</button>
  </div>
  <div class="wrap"><table class="tabela trabalho"><thead><tr>
      <th style="width:34px"><input type="checkbox" aria-label="Selecionar todos" onchange="psSelTodos(this.checked)" ${lista.length&&lista.every(c=>PS.selecionados.has(c.id))?'checked':''}></th>
      <th>Protocolo</th><th>Nome</th><th>Curso / período</th><th>Status</th><th>Dinâmica</th><th>Entrevista</th><th>Média</th><th style="width:70px;white-space:nowrap">E-mail</th>
    </tr></thead>
    <tbody>${lista.map(psLinhaCand).join('') ||
      `<tr><td colspan="9"><div class="empty">Nenhum candidato ${PS.candidatos.length?'com esses filtros':'inscrito ainda'}.</div></td></tr>`}</tbody>
  </table></div>
  <div id="ps-selbar"></div>`;
  psSelBar();
}
function psLinhaCand(c){
  const ad = psAgendDe(c.id,'dinamica'), ae = psAgendDe(c.id,'entrevista');
  const md = psMedia(psAvalsDe(c.id));
  const agTxt = a=> a&&a.slot ? `${fmtD(a.slot.data)} ${psHm(a.slot.hora_inicio)}` : '<span class="dim">—</span>';
  return `<tr class="click" tabindex="0" onclick="psAbrirFicha('${c.id}')" onkeydown="if(event.key==='Enter')psAbrirFicha('${c.id}')">
    <td onclick="event.stopPropagation()"><input type="checkbox" aria-label="Selecionar ${esc(c.nome)}" ${PS.selecionados.has(c.id)?'checked':''} onchange="psSelUm('${c.id}',this.checked)"></td>
    <td class="reg">${esc(c.protocolo||'—')}</td>
    <td><span class="nome">${esc(c.nome)}</span><br><span class="small dim">${esc(c.email)}</span>${c.email?' '+psCopiarEmail(c.email):''}</td>
    <td class="small">${esc(c.curso||'—')}${c.periodo?`, ${esc(c.periodo)}`:''}</td>
    <td>${psPill(c.status)}</td>
    <td class="small">${agTxt(ad)}</td>
    <td class="small">${agTxt(ae)}</td>
    <td>${md!=null?`<span class="nota-badge">Nota ${md.toFixed(1)}</span>`:'<span class="dim small">—</span>'}</td>
    <td onclick="event.stopPropagation()">${ibtn('mail','E-mail de confirmação da inscrição',`psEmailConfirmacao('${c.id}')`,'sm')}</td>
  </tr>`;
}
/* a busca redesenha só a tabela depois de uma pausa, e devolve o foco ao campo */
const psFiltra = (function(){ let t; return function(){ clearTimeout(t); t=setTimeout(()=>{
  const el = document.activeElement, pos = el?.id==='ps-busca' ? el.selectionStart : null;
  psCandidatos();
  if(pos!=null){ const i=$('#ps-busca'); if(i){ i.focus(); i.setSelectionRange(pos,pos); } }
}, 200); }; })();
function psSelTodos(on){ psFiltrados().forEach(c=> on?PS.selecionados.add(c.id):PS.selecionados.delete(c.id)); psCandidatos(); }
function psSelUm(id,on){ on?PS.selecionados.add(id):PS.selecionados.delete(id); psSelBar(); }
function psSelBar(){
  const slot = $('#ps-selbar'); if(!slot) return;
  if(!PS.selecionados.size){ slot.innerHTML=''; return; }
  slot.innerHTML = `<div class="sel-bar">
    <span class="qt">${PS.selecionados.size} selecionado${PS.selecionados.size>1?'s':''}</span>
    <select id="ps-mov" aria-label="Movimentação">${PS_MOVS.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select>
    <button class="btn solid mini" onclick="psMoverLote()">Aplicar</button>
    <button class="limpa" onclick="PS.selecionados.clear(); psCandidatos()">limpar seleção</button>
  </div>`;
}
async function psMoverLote(){
  const alvo = $('#ps-mov').value;
  const [,lbl] = PS_MOVS.find(m=>m[0]===alvo);
  const ids = [...PS.selecionados];
  if(!await confirma(`Aplicar "<b>${lbl}</b>" a <b>${ids.length}</b> candidato(s)?<br>
    <span class="small muted">O candidato só vê o novo resultado quando a publicação da fase for publicada.</span>`)) return;
  try{
    const {error} = await sb.from('ps_candidatos').update({status:alvo}).in('id', ids);
    if(error) throw error;
    toast('Movimentação aplicada.');
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha na movimentação'); }
}
function psExportCSV(){
  const cols = ['protocolo','status','nome','email','telefone','curso','instituicao','periodo',
    'areas_interesse','disponibilidade','como_soube','criado_em'];
  const linhas = [cols.join(';')].concat(PS.candidatos.map(c=>
    cols.map(k=>{ let vl=c[k]; if(Array.isArray(vl)) vl=vl.join(', ');
      return '"'+String(vl??'').replace(/"/g,'""')+'"'; }).join(';')));
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['﻿'+linhas.join('\n')],{type:'text/csv;charset=utf-8'}));
  a.download='candidatos-'+(PS.ed.slug||'ps')+'.csv'; a.click(); URL.revokeObjectURL(a.href);
}

/* ---------- e-mail de confirmação da inscrição ----------
   Abre a tela de e-mail já com o texto de deferimento e o número do
   protocolo. O texto fica editável antes de seguir para o app de e-mail
   ou para o Gmail. */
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
function psEmailConfirmacao(id, voltaFicha){
  const c = psCand(id); if(!c) return;
  const t = psTextoConfirmacao(c);
  const jaDeferido = PS_SETS.deferimento.includes(c.status);
  const fechar = voltaFicha ? `psAbrirFicha('${c.id}')` : 'fechaModal()';
  abreModal(`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:14px">
      <div><h3 style="margin:0">Confirmação da inscrição</h3>
        <div class="small muted" style="margin-top:4px"><b>${esc(c.nome)}</b>,
          <span class="mono">${esc(c.protocolo||'sem protocolo')}</span></div></div>
      <div style="display:flex;gap:8px;align-items:center">${psPill(c.status)}${ibtn('x','Fechar',fechar,'sm')}</div>
    </div>
    ${!c.protocolo?`<div class="aviso-box err">Candidato sem protocolo gravado. Ajuste o texto antes de enviar.</div>`:''}
    ${!jaDeferido?`<div class="aviso-box warn">Situação atual: <b>${esc((PS_ST[c.status]||[c.status])[0])}</b>. O texto comunica o <b>deferimento</b>;
      verifique a aba Ações da ficha antes de enviar.</div>`:''}
    <div class="fld"><label>Para</label><input id="pse-para" value="${esc(c.email)}"></div>
    <div class="fld"><label>Assunto</label><input id="pse-assunto" value="${esc(t.assunto)}"></div>
    <div class="fld"><label>Mensagem</label>
      <textarea id="pse-corpo" style="min-height:250px;font-size:13px;line-height:1.6">${esc(t.corpo)}</textarea></div>
    <p class="small dim" style="margin:-4px 0 0">O texto segue como está. Sem programa de e-mail configurado, use o Gmail.</p>
    <div class="acts" style="justify-content:flex-end">
      <button class="btn ghost" onclick="${fechar}">${voltaFicha?'Voltar à ficha':'Fechar'}</button>
      <button class="btn ghost" onclick="psEmailCopiar()">${ic('copy')} Copiar texto</button>
      <button class="btn ghost" onclick="psEmailAbrir('mailto')">${ic('mail')} App de e-mail</button>
      <button class="btn solid" onclick="psEmailAbrir('gmail')">${ic('mail')} Abrir no Gmail</button>
    </div>`, 'largo');
}
function psEmailCopiar(){ copiar($('#pse-assunto').value + '\n\n' + $('#pse-corpo').value); }
function psEmailAbrir(via){
  const para = $('#pse-para').value.trim(), su = $('#pse-assunto').value, corpo = $('#pse-corpo').value;
  if(!para){ toast('Informe o destinatário.', true); return; }
  if(via==='gmail'){ window.open(gmailCompose({to:para, su, body:corpo}), '_blank', 'noopener'); return; }
  abrirEmail(`mailto:${encodeURIComponent(para)}?subject=${encodeURIComponent(su)}&body=${encodeURIComponent(corpo)}`);
}

/* ---------- a ficha do candidato ---------- */
/* botão utilitário discreto; o clique não abre a ficha da linha */
const psCopiarEmail = em => `<button type="button" class="icon-btn sm ps-copiar-email" title="Copiar o e-mail" aria-label="Copiar o e-mail ${esc(em)}" data-em="${esc(em)}" onclick="event.stopPropagation();copiar(this.dataset.em)">${ic('copy')}</button>`;
function psAbrirFicha(id){
  const c = psCand(id); if(!c) return;
  const grupos = {};
  psAvalsDe(id).forEach(a=>{ (grupos[a.fase]=grupos[a.fase]||[]).push(a); });
  const linksRow = [['Lattes',c.lattes],['GitHub',c.github],['LinkedIn',c.linkedin],['Instagram',c.instagram],['Portfólio',c.portfolio]]
    .filter(x=>x[1]).map(([l,u])=>{ const url=/^https?:/.test(u)?u:'https://'+u;
      return `<a class="chip mini" href="${esc(url)}" target="_blank" rel="noopener">${l} ↗</a>`; }).join(' ') || '<span class="dim">—</span>';
  const ags = PS.agends.filter(a=>a.candidato_id===id);
  const podeIntegrar = ['trainee','aprovado_final'].includes(c.status);
  const proxReg = Math.max(0,...state.membros.map(m=>m.registro))+1;
  const deptos = [...new Set(state.membros.map(m=>m.departamento).filter(Boolean))].sort();
  abreModal(`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:14px">
      <div style="display:flex;gap:12px;align-items:center">
        ${avatarFoto({nome:c.nome}, 44, 14)}
        <div><div style="font-family:var(--fd);font-size:17px;font-weight:600">${esc(c.nome)}</div>
        <div class="small muted"><span class="mono">${esc(c.protocolo||'—')}</span>, inscrição em ${psFmtDT(c.criado_em)}</div></div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${psPill(c.status)}
        ${ibtn('x','Fechar','fechaModal()','sm')}</div>
    </div>
    <nav class="nav1" aria-label="Candidato">
      <button class="on" onclick="psFichaTab(this,'dados')">Dados</button>
      <button onclick="psFichaTab(this,'avals')">Avaliações (${psAvalsDe(id).length})</button>
      <button onclick="psFichaTab(this,'acoes')">Ações</button>
    </nav>
    <div id="pstab-dados">
      <dl class="dl">
        ${[['E-mail',c.email],['Telefone',c.telefone],['Nascimento',c.data_nascimento?fmtD(c.data_nascimento):null],
           ['Cidade de origem',c.cidade_origem],['Gênero',c.genero],['Autodeclaração racial',c.autodeclaracao_racial],
           ['Acessibilidade',c.acessibilidade],['Instituição',c.instituicao],['Curso',c.curso],
           ['Matrícula',c.matricula],['Período',c.periodo],['Disponibilidade',c.disponibilidade],
           ['Como soube',c.como_soube],['Autorização de imagem',c.autorizacao_imagem?'Sim':'Não']]
          .map(([l,vl])=>`<div class="it"><dt>${l}</dt><dd>${esc(vl||'—')}${l==='E-mail'&&vl?' '+psCopiarEmail(vl):''}</dd></div>`).join('')}
        <div class="it full"><dt>Áreas de interesse</dt>
          <dd>${(c.areas_interesse||[]).map(a=>`<span class="chip mini">${esc(a)}</span>`).join(' ')||'—'}</dd></div>
        <div class="it full"><dt>Links</dt><dd>${linksRow}</dd></div>
      </dl>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:18px 0 8px">
        <span class="ps-rot" style="margin:0">Competências</span>
        <button class="btn ghost mini" onclick="psEditarComps('${c.id}')">${ic('pencil')} Editar</button>
      </div>
      <dl class="dl">${psCompsChips(c)}</dl>
      ${c.background?`${psRot('Experiências')}<p class="small muted" style="white-space:pre-wrap;line-height:1.6">${esc(c.background)}</p>`:''}
      ${c.motivacao?`${psRot('Motivação')}<p class="small muted" style="white-space:pre-wrap;line-height:1.6">${esc(c.motivacao)}</p>`:''}
      ${ags.length?`${psRot('Agendamentos')}
        ${ags.map(a=>`<div class="small" style="margin-top:5px"><b>${a.fase==='dinamica'?'Dinâmica':'Entrevista'}</b>:
          ${a.slot?`${fmtD(a.slot.data)} ${psHm(a.slot.hora_inicio)}–${psHm(a.slot.hora_fim)}${psOnline(a.slot)
            ? `, <a href="${esc(a.slot.link_reuniao)}" target="_blank" rel="noopener">chamada</a>`
            : a.slot.local?', '+esc(a.slot.local):''}${a.slot.criado_por&&a.fase==='entrevista'?`, com ${esc(a.slot.criado_por)}`:''}`:'—'}
          ${a.compareceu===true?'<span class="pill" style="margin-left:6px"><span class="dt dt-ok"></span>compareceu</span>'
            :a.compareceu===false?'<span class="pill" style="margin-left:6px"><span class="dt dt-bad"></span>faltou</span>':''}</div>`).join('')}`:''}
    </div>
    <div id="pstab-avals" hidden>
      ${Object.keys(PS_FASES_AVAL).map(f=>{
        const l = grupos[f]||[]; if(!l.length) return '';
        const md = psMedia(l);
        return `<div class="aval-card">
          <div class="hd"><b>${PS_FASES_AVAL[f].lbl}</b>${md!=null?`<span class="nota-badge">Nota ${md.toFixed(1)}, ${l.length} avaliação${l.length>1?'ões':''}</span>`:''}</div>
          ${l.map(a=>`<div class="small" style="border-top:1px solid var(--line);padding:8px 0">
            <b>${esc(a.avaliador||'—')}</b>: nota ${a.nota??'—'}
            ${a.recomendacao?` <span class="chip mini">${PS_REC[a.recomendacao]||a.recomendacao}</span>`:''}
            ${a.parecer?`<div class="muted" style="margin-top:3px;white-space:pre-wrap">${esc(a.parecer)}</div>`:''}
          </div>`).join('')}
        </div>`; }).join('') || '<div class="empty">Nenhuma avaliação registrada.<br>Use a aba "Avaliação".</div>'}
    </div>
    <div id="pstab-acoes" hidden>
      <div class="fld"><label>Mover para</label>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <select id="ps-mov-um" style="flex:1;min-width:220px">
            ${PS_MOVS.map(([vl,l])=>`<option value="${vl}">${l}</option>`).join('')}</select>
          <button class="btn solid" onclick="psMoverUm('${c.id}')">Aplicar</button>
        </div>
        <p class="small dim" style="margin-top:7px">O candidato só vê o novo resultado no site depois que a publicação da fase for publicada.</p>
      </div>
      ${psHr}
      <h3 style="font-size:14px;margin-bottom:6px">Confirmação da inscrição</h3>
      <p class="small muted" style="margin-bottom:12px">Abre a tela de e-mail com o texto de deferimento da inscrição e o número do protocolo.</p>
      <button class="btn ghost" onclick="psEmailConfirmacao('${c.id}', true)">${ic('mail')} Escrever e-mail de confirmação</button>
      ${psHr}
      <h3 style="font-size:14px;margin-bottom:6px">Integrar como membro</h3>
      ${c.status === 'trainee' ? `<p class="small">Para trainees, use <a href="#/selecao/trainees" onclick="fechaModal()">Seleção › Trainees</a>.</p>`
      : podeIntegrar ? `
        <p class="small muted" style="margin-bottom:12px">Cria o registro no quadro com todos os dados da ficha, grava a ocorrência de ingresso e marca o candidato como integrado.</p>
        <div class="form-grid">
          <div class="fld"><label>Nº de registro</label><input id="ps-int-reg" type="number" value="${proxReg}"></div>
          <div class="fld"><label>Departamento</label>
            <select id="ps-int-dep"><option value="">—</option>${deptos.map(d=>`<option>${esc(d)}</option>`).join('')}</select></div>
          <div class="fld"><label>Cargo</label><input id="ps-int-cargo" value="Membro"></div>
        </div>
        <button class="btn solid" onclick="psIntegrarCand('${c.id}')">${ic('check')} Integrar ao quadro</button>`
      : c.status==='integrado'
        ? `<p class="small">Integrado como membro, registro <b>${c.registro_membro??'—'}</b>.</p>`
        : `<p class="small muted">Disponível quando o candidato estiver como <b>Trainee</b> ou <b>Aprovado no final</b>.</p>`}
    </div>
  `, 'largo');
}
function psFichaTab(btn, tab){
  btn.parentElement.querySelectorAll('button').forEach(b=>b.classList.toggle('on', b===btn));
  ['dados','avals','acoes'].forEach(t=> document.getElementById('pstab-'+t).hidden = t!==tab);
}
async function psMoverUm(id){
  const alvo = $('#ps-mov-um').value;
  try{
    const {error} = await sb.from('ps_candidatos').update({status:alvo}).eq('id', id);
    if(error) throw error;
    toast('Status atualizado.'); fechaModal();
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao mover'); }
}
async function psIntegrarCand(id){
  const reg = parseInt($('#ps-int-reg').value,10);
  if(!reg){ toast('Informe o nº de registro.', true); return; }
  const c = psCand(id);
  const dep = $('#ps-int-dep').value||null, cargo = $('#ps-int-cargo').value||null;
  if(!await confirma(`Integrar <b>${esc(c.nome)}</b> como membro com o registro <b>${reg}</b>?`)) return;
  try{
    const {data, error} = await sb.rpc('ps_integrar', {p_candidato:id, p_registro:reg,
      p_departamento: dep, p_cargo: cargo});
    if(error) throw error;
    if(data?.status==='ok'){
      toast(`Membro criado com o registro ${reg}.`);
      /* o quadro da casca ganha a pessoa nova sem precisar sair e entrar */
      const {data:m} = await sb.from('membros')
        .select('registro,nome,cargo,departamento,status,grupos,gestor_registro,foto_url,email_nro,email_pessoal,telefone')
        .order('nome');
      if(m) state.membros = m;
      PS.pronto=false; desenhaSelecao();
    }
    else if(data?.status==='registro_em_uso') toast('Este registro já está em uso.', true);
    else if(data?.status==='status_invalido') toast('O candidato precisa estar como trainee ou aprovado no final.', true);
    else toast('Não foi possível integrar: '+(data?.status||''), true);
  }catch(e){ falha(e,'Falha na integração'); }
}

/* ============================================================
   TRAINEES (2.19.1, ficha T2; contrato em fichas/CONTRATO-TRAINEES.md)
   Para admitir: os candidatos em "trainee" que ainda não estão no
   quadro, com a prévia (área, gestor, grupos, registro) antes de
   gravar. No quadro: quem tem o cargo Trainee, com efetivar e dispensar.
   ============================================================ */
const PS_TR_ERRO = {
  nao_encontrado:'O candidato não está mais na lista.', status_invalido:'O candidato não está como trainee.',
  email_de_membro:'Já existe um membro com este e-mail.', registro_em_uso:'Este registro já está em uso.',
  area_obrigatoria:'Escolha a área de alocação.', gestor_invalido:'Escolha um gestor ativo.',
  grupo_invalido:'Um dos grupos não existe ou está inativo.'
};
const psTr = { pend:null, quadro:null, area:'', sel:new Set(), previa:[] };
const psTrGestao = () => tenhoPapel('admin') || tenhoPapel('pessoal');

async function psTrainees(){
  const el = $('#sel-corpo');
  el.innerHTML = '<div class="carregando"><span class="spin"></span> Carregando os trainees…</div>';
  try{
    const [a, b] = await Promise.all([sb.rpc('ps_trainees_pendentes', { p_edicao: PS.ed?.id || null }),
                                      sb.rpc('trainees_quadro', { p_area_interesse: psTr.area || null })]);
    if (a.error) throw a.error; if (b.error) throw b.error;
    psTr.pend = a.data?.status === 'ok' ? a.data : null;
    psTr.quadro = b.data?.status === 'ok' ? b.data.trainees || [] : [];
    psTr.sel = new Set([...psTr.sel].filter(id => (psTr.pend?.candidatos || []).some(c => c.id === id && !c.membro_mesmo_email)));
    psTrDesenhar();
  }catch(e){
    el.innerHTML = `<div class="aviso-box err"><b>Não foi possível carregar os trainees.</b> ${esc(e.message || '')}
      Confira se a migração 2.19.1_trainees foi aplicada.</div><button class="btn ghost" onclick="psTrainees()">Tentar de novo</button>`;
  }
}

function psTrDesenhar(){
  const el = $('#sel-corpo'); if (!el) return;
  const p = psTr.pend, cands = p?.candidatos || [], semGrupo = p && !p.grupo_trainee;
  const areas = PS.ed?.areas || [];
  const linhaCand = c => {
    const bloq = !!c.membro_mesmo_email;
    return `<tr id="ps-tr-c-${esc(c.id)}">
      <td style="width:40px"><input type="checkbox" aria-label="Selecionar ${esc(c.nome)}" ${bloq ? 'disabled' : ''}
        ${psTr.sel.has(c.id) ? 'checked' : ''} onchange="psTrMarcar('${esc(c.id)}', this.checked)"></td>
      <td><b>${esc(c.nome)}</b>${bloq ? `<div class="small" style="color:var(--warn-tx);white-space:normal">Já existe um membro com este e-mail (registro ${Number(c.membro_mesmo_email)}): confira antes.</div>` : ''}</td>
      <td>${esc(c.email)}</td>
      <td>${(c.areas_interesse || []).map(x => `<span class="chip mini">${esc(x)}</span>`).join(' ') || '—'}</td>
      <td>${esc(c.curso || '—')}</td></tr>`;
  };
  const gestao = psTrGestao();
  const linhaQ = t => `<tr>
      <td><a href="#/pessoas/${t.registro}">${esc(t.nome)}</a> <span class="chip mini">Trainee</span></td>
      <td>${(t.areas_interesse || []).map(x => `<span class="chip mini">${esc(x)}</span>`).join(' ') || '—'}</td>
      <td class="ps-tr-aloc">${esc(t.alocacao || '—')}</td>
      <td>${esc(t.gestor_nome || '—')}</td>
      <td>${t.data_ingresso ? fmtD(t.data_ingresso) : '—'}</td>
      ${gestao ? `<td style="white-space:nowrap"><button class="btn ghost mini" onclick="psTrEfetivar(${t.registro})">Efetivar</button>
        <button class="btn ghost mini" onclick="psTrDispensar(${t.registro})">Dispensar</button></td>` : ''}</tr>`;
  el.innerHTML = `
    ${p ? `<section class="card" style="margin-bottom:18px" aria-labelledby="ps-tr-h1">
      <h3 id="ps-tr-h1" style="margin-bottom:6px">Para admitir</h3>
      <p class="small muted" style="margin-bottom:12px">Candidatos com o resultado Trainee que ainda não estão no quadro.</p>
      ${semGrupo ? `<div class="aviso-box warn">Crie o grupo NRO_TRAINEE em Administração › Grupos antes de admitir.</div>` : ''}
      ${cands.length ? `<div class="wrap"><table class="tabela trabalho"><thead><tr><th></th><th>Nome</th><th>E-mail</th><th>Áreas de interesse</th><th>Curso</th></tr></thead>
        <tbody>${cands.map(linhaCand).join('')}</tbody></table></div>
        <div class="acts"><button class="btn solid" id="ps-tr-admitir" ${semGrupo || !psTr.sel.size ? 'disabled' : ''} onclick="psTrPrevia()">Admitir os selecionados</button></div>`
      : '<div class="empty">Ninguém esperando admissão.</div>'}
    </section>` : ''}
    <section class="card" aria-labelledby="ps-tr-h2">
      <h3 id="ps-tr-h2" style="margin-bottom:10px">No quadro</h3>
      <div class="seg" role="group" aria-label="Área de interesse" style="margin-bottom:12px">
        ${[['', 'Todas'], ...areas.map(a => [a, a])].map(([v, l]) => `<button type="button" class="${psTr.area === v ? 'on' : ''}" aria-pressed="${psTr.area === v}"
          onclick="psTr.area=${esc(JSON.stringify(v))};psTrainees()">${esc(l)}</button>`).join('')}
      </div>
      ${psTr.quadro.length ? `<div class="wrap"><table class="tabela trabalho" id="ps-tr-quadro"><thead><tr><th>Nome</th><th>Área de interesse</th><th>Alocação</th><th>Gestor</th><th>Ingresso</th>${gestao ? '<th></th>' : ''}</tr></thead>
        <tbody>${psTr.quadro.map(linhaQ).join('')}</tbody></table></div>`
      : '<div class="empty">Nenhum trainee no quadro com este filtro.</div>'}
    </section>`;
}
function psTrMarcar(id, on){
  on ? psTr.sel.add(id) : psTr.sel.delete(id);
  const b = $('#ps-tr-admitir'); if (b) b.disabled = !psTr.sel.size || !psTr.pend?.grupo_trainee;
}

/* a prévia: uma linha por pessoa, nada é gravado até confirmar */
function psTrPrevia(){
  const cands = (psTr.pend?.candidatos || []).filter(c => psTr.sel.has(c.id));
  if (!cands.length) return;
  const areas = PS.ed?.areas || [];
  const gestores = state.membros.filter(m => m.status === 'Ativo').sort((a, b) => a.nome.localeCompare(b.nome));
  const grupos = (state.grupos || []).map(g => g.nome).filter(n => n !== 'NRO_TRAINEE').sort();
  psTr.previa = cands.map(c => ({ candidato:c.id, nome:c.nome, area:(c.areas_interesse || []).find(a => areas.includes(a)) || areas[0] || '', gestor:'', grupos:[], registro:'' }));
  const linha = (x, i) => `<div class="card" id="ps-tr-p-${i}" style="margin-bottom:10px">
      <h4 style="margin-bottom:8px">${esc(x.nome)}</h4>
      <div class="form-grid">
        <div class="fld"><label for="ps-tr-area-${i}">Área de alocação</label>
          <select id="ps-tr-area-${i}" onchange="psTr.previa[${i}].area=this.value">
            ${areas.map(a => `<option ${a === x.area ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>
        <div class="fld"><label for="ps-tr-gestor-${i}">Gestor direto</label>
          <select id="ps-tr-gestor-${i}" onchange="psTr.previa[${i}].gestor=this.value?Number(this.value):''">
            <option value="">Escolha</option>${gestores.map(m => `<option value="${m.registro}">${esc(m.nome)}</option>`).join('')}</select></div>
        <div class="fld"><label for="ps-tr-reg-${i}">Registro</label>
          <input id="ps-tr-reg-${i}" type="number" min="1" placeholder="vazio = o próximo livre" oninput="psTr.previa[${i}].registro=this.value"></div>
      </div>
      <fieldset style="border:0;padding:0;margin:8px 0 0;min-width:0"><legend class="small muted" style="margin-bottom:6px">Grupos</legend>
        <div style="display:flex;flex-wrap:wrap;gap:6px 14px;max-height:140px;overflow:auto">
          <label class="small"><input type="checkbox" checked disabled> NRO_TRAINEE</label>
          ${grupos.map(g => `<label class="small"><input type="checkbox" value="${esc(g)}" onchange="psTrGrupo(${i}, this.value, this.checked)"> ${esc(g)}</label>`).join('')}
        </div></fieldset>
      <p class="small ps-tr-erro" id="ps-tr-erro-${i}" style="color:var(--bad-tx);margin-top:6px" hidden></p>
    </div>`;
  abreModal(`<h3>Admitir ${cands.length === 1 ? 'trainee' : cands.length + ' trainees'}</h3>
    <p class="small muted" style="margin-bottom:14px">Confira cada pessoa. Nada é gravado até confirmar; se uma linha tiver problema, ninguém entra.</p>
    ${psTr.previa.map(linha).join('')}
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" id="ps-tr-confirmar" onclick="psTrConfirmar()">Confirmar a admissão</button></div>`, 'largo');
}
function psTrGrupo(i, g, on){
  const l = psTr.previa[i].grupos; on ? l.includes(g) || l.push(g) : l.splice(l.indexOf(g), 1);
}
async function psTrConfirmar(){
  const bt = $('#ps-tr-confirmar'); bt.disabled = true;
  document.querySelectorAll('.ps-tr-erro').forEach(e => { e.hidden = true; e.textContent = ''; });
  const itens = psTr.previa.map(x => ({ candidato:x.candidato, area:x.area, gestor:x.gestor || null,
    grupos:['NRO_TRAINEE', ...x.grupos], ...(String(x.registro).trim() ? { registro:Number(x.registro) } : {}) }));
  try{
    const { data, error } = await sb.rpc('ps_admitir_trainees', { p_itens:itens });
    if (error) throw error;
    if (data?.status === 'invalido'){
      for (const er of data.erros || []){
        const i = psTr.previa.findIndex(x => x.candidato === er.candidato), e = $('#ps-tr-erro-' + i);
        if (e){ e.hidden = false; e.textContent = (PS_TR_ERRO[er.erro] || 'Não foi possível admitir (' + er.erro + ').') + (er.grupo ? ' (' + er.grupo + ')' : ''); }
      }
      return;
    }
    if (data?.status === 'sem_grupo_trainee'){ toast('Crie o grupo NRO_TRAINEE em Administração › Grupos antes de admitir.', true); return; }
    if (data?.status !== 'ok'){ toast(motivoRPC(data, null, 'Não foi possível admitir'), true); return; }
    const n = (data.admitidos || []).length;
    fechaModal(); toast(`${n} trainee${n === 1 ? '' : 's'} no quadro.`);
    psTr.sel.clear();
    const { data:m } = await sb.from('membros')
      .select('registro,nome,cargo,departamento,status,grupos,gestor_registro,foto_url,email_nro,email_pessoal,telefone').order('nome');
    if (m) state.membros = m;
    psTrainees();
  }catch(e){ falha(e, 'Falha ao admitir'); }
  finally{ if (document.body.contains(bt)) bt.disabled = false; }
}

function psTrEfetivar(reg){
  const t = psTr.quadro.find(x => x.registro === reg); if (!t) return;
  const deptos = [...new Set(state.membros.map(m => m.departamento).filter(Boolean))].sort();
  abreModal(`<h3>Efetivar ${esc(t.nome)}</h3>
    <p class="small muted" style="margin-bottom:12px">Deixa de ser trainee e passa a membro com o cargo escolhido.</p>
    <div class="fld"><label for="ps-tr-cargo">Cargo</label><input id="ps-tr-cargo" autocomplete="off"></div>
    <div class="fld"><label for="ps-tr-dep">Área (opcional)</label>
      <select id="ps-tr-dep"><option value="">Manter</option>${deptos.map(d => `<option>${esc(d)}</option>`).join('')}</select></div>
    <p class="small" id="ps-tr-ef-erro" style="color:var(--bad-tx)" hidden></p>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="psTrEfetivarOk(${reg})">Efetivar</button></div>`);
}
async function psTrEfetivarOk(reg){
  const cargo = $('#ps-tr-cargo').value.trim(), er = $('#ps-tr-ef-erro');
  const erro = m => { er.hidden = false; er.textContent = m; };
  if (!cargo || /^trainee$/i.test(cargo)) return erro('Escolha o cargo de membro (não pode ser Trainee).');
  try{
    const { data, error } = await sb.rpc('trainee_efetivar', { p_reg:reg, p_cargo:cargo, p_departamento: $('#ps-tr-dep').value || null });
    if (error) throw error;
    if (data?.status === 'invalido') return erro('Escolha o cargo de membro (não pode ser Trainee).');
    if (data?.status !== 'ok') return erro(motivoRPC(data, null, 'Não foi possível efetivar'));
    fechaModal(); toast('Efetivado.'); psTrainees();
  }catch(e){ falha(e, 'Falha ao efetivar'); }
}
function psTrDispensar(reg){
  const t = psTr.quadro.find(x => x.registro === reg); if (!t) return;
  abreModal(`<h3>Dispensar ${esc(t.nome)}</h3>
    <p class="small muted" style="margin-bottom:12px">A conta perde o acesso ao SOMA na hora. O Pessoal recebe um card para redistribuir as atividades e revogar os acessos; o acesso físico ao LABBIO só sai quando o LABBIO confirmar.</p>
    <div class="fld"><label for="ps-tr-motivo">Motivo</label><textarea id="ps-tr-motivo" rows="3"></textarea></div>
    <p class="small" id="ps-tr-di-erro" style="color:var(--bad-tx)" hidden></p>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn danger" onclick="psTrDispensarOk(${reg})">Dispensar</button></div>`);
}
async function psTrDispensarOk(reg){
  const motivo = $('#ps-tr-motivo').value.trim(), er = $('#ps-tr-di-erro');
  if (!motivo){ er.hidden = false; er.textContent = 'Escreva o motivo da dispensa.'; return; }
  try{
    const { data, error } = await sb.rpc('trainee_dispensar', { p_reg:reg, p_motivo:motivo });
    if (error) throw error;
    if (data?.status === 'motivo_obrigatorio'){ er.hidden = false; er.textContent = 'Escreva o motivo da dispensa.'; return; }
    if (data?.status !== 'ok'){ er.hidden = false; er.textContent = motivoRPC(data, null, 'Não foi possível dispensar'); return; }
    fechaModal(); toast(`Dispensado. O Pessoal recebeu o card ${data.card || ''} para redistribuir as atividades e revogar os acessos.`);
    const m = state.membros.find(x => x.registro === reg); if (m) m.status = 'Desligado';
    psTrainees();
  }catch(e){ falha(e, 'Falha ao dispensar'); }
}

/* ============================================================
   AVALIAÇÃO GUIADA
   Cada membro do comitê registra a própria avaliação, por critério;
   a nota do candidato na fase é a média de todas.
   ============================================================ */
function psAvaliacao(){
  const fase = PS.faseAval, cf = PS_FASES_AVAL[fase];
  const uid = state.perfil.id;
  const eleg = PS.candidatos.filter(c=>cf.el.includes(c.status));
  const rank = eleg.map(c=>({c, avs:psAvalsDe(c.id,fase)}))
    .map(x=>({...x, media:psMedia(x.avs)}))
    .sort((a,b)=> (b.media??-1)-(a.media??-1));
  $('#sel-corpo').innerHTML = `
  <p class="small muted" style="margin-bottom:12px">Nota final: média das avaliações do comitê.</p>
  <div class="chips" style="margin-bottom:16px">${Object.keys(PS_FASES_AVAL).map(f=>
    `<button class="chip ${f===fase?'on':''}" onclick="PS.faseAval='${f}';psAvaliacao()">${PS_FASES_AVAL[f].lbl}</button>`).join('')}</div>
  <div class="card">
    <h3 style="margin-bottom:14px">${cf.lbl}: ${eleg.length} candidato${eleg.length===1?'':'s'} nesta fase</h3>
    ${eleg.length ? rank.map(({c,avs,media})=>{
      const minha = avs.find(a=>a.avaliador_id===uid);
      const ag = (fase==='dinamica'||fase==='entrevista') ? psAgendDe(c.id,fase) : null;
      const recs = avs.reduce((m,a)=>{ if(a.recomendacao) m[a.recomendacao]=(m[a.recomendacao]||0)+1; return m; },{});
      return `<div class="aval-cand">
        <div style="min-width:0;flex:1">
          <div class="nm">${esc(c.nome)} <span class="mono small dim">${esc(c.protocolo||'')}</span></div>
          <div class="mt">${psPill(c.status)}
            ${ag&&ag.slot?`, ${fmtD(ag.slot.data)} ${psHm(ag.slot.hora_inicio)}`:''}
            ${avs.length?`, ${avs.length} avaliação${avs.length>1?'ões':''}`:', sem avaliações'}
            ${Object.keys(recs).length?', '+Object.entries(recs).map(([r,q])=>`${q}× ${PS_REC[r]}`).join(', '):''}
          </div>
        </div>
        ${media!=null?`<span class="nota-badge">Nota ${media.toFixed(1)}</span>`:''}
        <button class="btn ${minha?'ghost':'solid'} mini" onclick="psAbrirAval('${c.id}','${fase}')">
          ${ic('pencil')} ${minha?'Editar minha avaliação':'Avaliar'}</button>
      </div>`; }).join('')
    : `<div class="empty">Nenhum candidato nesta fase no momento.<br>
       <span class="small">Os candidatos entram aqui conforme as movimentações na aba Candidatos.</span></div>`}
  </div>`;
}
function psAbrirAval(candId, fase){
  const c = psCand(candId), cf = PS_FASES_AVAL[fase];
  const minha = psAvalsDe(candId,fase).find(a=>a.avaliador_id===state.perfil.id);
  const crit = minha?.criterios || {};
  window.__psAval = {candId, fase, criterios:{...crit}, recomendacao:minha?.recomendacao||null};
  abreModal(`
    <h3>${cf.lbl}: ${esc(c.nome)}</h3>
    <p class="small muted" style="margin:0 0 12px">Dê uma nota de 1 a 5 em cada critério. A nota geral é a média dos critérios preenchidos.</p>
    ${cf.crit.map((cr,i)=>`<div class="crit-row"><span class="lb">${cr}</span>
      <span class="seg notas">${[1,2,3,4,5].map(nn=>
        `<button class="${crit[cr]===nn?'on':''}" onclick="psNotaCr(this,${i},${nn})">${nn}</button>`).join('')}</span></div>`).join('')}
    <div class="fld" style="margin-top:14px"><label>Parecer</label>
      <textarea id="ps-av-parecer" rows="3" placeholder="Observações, destaques, pontos de atenção…">${esc(minha?.parecer||'')}</textarea></div>
    <div class="fld"><label>Recomendação</label>
      <div class="rec-seg">
        <button id="ps-rec-aprovar" class="${window.__psAval.recomendacao==='aprovar'?'on-ap':''}" onclick="psRecSel('aprovar')">✓ Aprovar</button>
        <button id="ps-rec-em_duvida" class="${window.__psAval.recomendacao==='em_duvida'?'on-du':''}" onclick="psRecSel('em_duvida')">? Em dúvida</button>
        <button id="ps-rec-reprovar" class="${window.__psAval.recomendacao==='reprovar'?'on-re':''}" onclick="psRecSel('reprovar')">✕ Reprovar</button>
      </div></div>
    <div class="acts" style="justify-content:flex-end">
      <button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="psSalvarAval()">${ic('check')} Salvar avaliação</button>
    </div>`);
}
/* O critério vai pelo índice, não pelo nome: nome com aspas quebraria o onclick. */
function psNotaCr(btn, i, nn){
  const cr = PS_FASES_AVAL[window.__psAval.fase].crit[i];
  window.__psAval.criterios[cr] = nn;
  btn.parentElement.querySelectorAll('button').forEach(b=>b.classList.toggle('on', b===btn));
}
function psRecSel(r){
  window.__psAval.recomendacao = r;
  const map = {aprovar:'on-ap', em_duvida:'on-du', reprovar:'on-re'};
  Object.keys(map).forEach(k=>{ document.getElementById('ps-rec-'+k).className = k===r ? map[k] : ''; });
}
async function psSalvarAval(){
  const {candId, fase, criterios, recomendacao} = window.__psAval;
  const notas = Object.values(criterios).filter(nn=>nn>0);
  if(!notas.length){ toast('Preencha ao menos um critério.', true); return; }
  const nota = Math.round(notas.reduce((s,nn)=>s+nn,0)/notas.length*100)/100;
  try{
    const {error} = await sb.from('ps_avaliacoes').upsert({
      candidato_id:candId, fase, criterios, nota,
      parecer: $('#ps-av-parecer').value.trim()||null,
      recomendacao, avaliador_id: state.perfil.id, avaliador: quemSouEu()
    }, {onConflict:'candidato_id,fase,avaliador_id'});
    if(error) throw error;
    toast('Avaliação salva.'); fechaModal();
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao salvar avaliação'); }
}

/* ============================================================
   AGENDA — as janelas de horário que o candidato escolhe no site
   A dinâmica em grupo é presencial, com local. A entrevista é online
   (v31): no lugar do local vai o link da chamada, e quem abre a janela
   fica registrado como responsável. É ele quem recebe, na véspera, o
   resumo das entrevistas do dia seguinte. Reservar, reagendar, trocar
   o link e excluir o horário mandam e-mail ao candidato (ps_envios, a
   Edge Function notificar-email envia).
   ============================================================ */
const PS_MEET_NOVO = 'https://meet.google.com/new';
const psOnline = s=> !!(s && s.link_reuniao);
/* "online" ou o local; para a dinâmica, só o local */
const psOndeTxt = s=> psOnline(s) ? 'online' : (s?.local || '');
const psLinkOk = u=> /^https:\/\/\S+$/i.test(String(u||'').trim());
const psPrimeiro = n=> String(n||'').trim().split(/\s+/)[0] || '';
/* o último e-mail da fila para o candidato naquele horário */
const PS_ENV_TIPO = {confirmacao:'Confirmação', reagendamento:'Reagendamento', link:'Link', cancelamento:'Cancelamento'};
function psUltimoEnvio(candId){
  const e = (PS.envios||[]).filter(x=>x.candidato_id===candId && x.tipo!=='resumo')[0];
  if(!e) return '';
  const t = PS_ENV_TIPO[e.tipo]||e.tipo;
  if(e.enviado_em) return `${t} enviada ${fmtDT(e.enviado_em)}`;
  if(e.tentativas>=5) return `${t} não saiu: ${e.erro||'erro'}`;
  return `${t} na fila`;
}

function psAgenda(){
  const fase = PS.faseAgenda;
  const slots = PS.slots.filter(s=>s.fase===fase);
  const porDia = {};
  slots.forEach(s=>{ (porDia[s.data]=porDia[s.data]||[]).push(s); });
  const ocup = s=> PS.agends.filter(a=>a.slot_id===s.id).length;
  const online = fase==='entrevista' && PS.v31;
  const eu = (state.membros||[]).find(m=>m.registro===state.perfil?.registro);
  $('#sel-corpo').innerHTML = `
  <div class="chips" style="margin-bottom:16px">
    <button class="chip ${fase==='dinamica'?'on':''}" onclick="PS.faseAgenda='dinamica';psAgenda()">Dinâmicas em grupo</button>
    <button class="chip ${fase==='entrevista'?'on':''}" onclick="PS.faseAgenda='entrevista';psAgenda()">Entrevistas individuais</button>
  </div>
  ${fase==='entrevista' && !PS.v31 ? `<div class="aviso-box warn">Para as entrevistas online e os e-mails ao candidato, falta aplicar a migração v31 (db/v31_ps_entrevistas.sql).</div>` : ''}
  <div class="card" style="margin-bottom:16px">
    <h3>Abrir janela de horários ${online ? dica('A entrevista é online. Todos os horários desta janela usam o mesmo link de chamada. Quem abre a janela fica como responsável: cada entrevista reservada entra na agenda dessa pessoa, o resumo das entrevistas do dia seguinte chega a ela na véspera, e o nome aparece para o candidato.') : ''}</h3>
    <p class="small muted" style="margin:4px 0 14px">Gera vários horários de uma vez. O candidato escolhe um deles no site${online ? ' e recebe o link por e-mail' : ''}.</p>
    <div class="form-grid">
      <div class="fld"><label for="ps-sl-data">Data</label><input id="ps-sl-data" type="date"></div>
      ${online ? `<div class="fld"><label for="ps-sl-link">Link da chamada (Google Meet) ${dica('Clique em "Criar no Meet": o Google abre uma sala nova. Copie o endereço da sala (meet.google.com/abc-defg-hij) e cole aqui. A sala fica com a conta que a criou: use a conta com que você vai conduzir as entrevistas.')}</label>
          <div class="ps-link-lin"><input id="ps-sl-link" type="url" placeholder="https://meet.google.com/abc-defg-hij">
            <a class="btn ghost mini" href="${PS_MEET_NOVO}" target="_blank" rel="noopener">${ic('video')} Criar no Meet</a></div></div>`
        : `<div class="fld"><label for="ps-sl-local">Local</label><input id="ps-sl-local" placeholder="Ex.: LABBIO, Sala de reunião"></div>`}
      <div class="fld"><label for="ps-sl-ini">Início</label><input id="ps-sl-ini" type="time" value="${fase==='dinamica'?'18:00':'14:00'}"></div>
      <div class="fld"><label for="ps-sl-fim">Fim</label><input id="ps-sl-fim" type="time" value="${fase==='dinamica'?'21:00':'18:00'}"></div>
      <div class="fld"><label for="ps-sl-dur">Duração (min)</label><input id="ps-sl-dur" type="number" value="${fase==='dinamica'?'90':'30'}"></div>
      ${fase==='dinamica' ? `<div class="fld"><label for="ps-sl-cap">Vagas por horário</label><input id="ps-sl-cap" type="number" value="8"></div>` : ''}
    </div>
    ${online ? `<p class="small muted" style="margin:0 0 12px">${eu ? `Responsável: <b>${esc(eu.nome)}</b>. As entrevistas reservadas entram na sua <a href="#/agenda" style="text-decoration:underline">agenda</a>.`
      : 'A sua conta não tem registro no quadro: os horários ficam sem responsável e ninguém recebe o resumo da véspera.'}</p>` : ''}
    <button class="btn solid" onclick="psCriarSlots('${fase}')">${ic('plus')} Criar horários</button>
  </div>
  <div class="card">
    <h3 style="margin-bottom:14px">Horários abertos${slots.length?`: ${slots.length}`:''}</h3>
    ${Object.keys(porDia).sort().map(d=>`
      <div class="slot-dia"><h4>${new Date(d+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit'})}</h4>
      <div class="slot-chips">${porDia[d].map(s=>{
        const o = ocup(s);
        const semLink = PS.v31 && s.fase==='entrevista' && !psOnline(s);
        return `<button class="slot-chip ${o>=s.capacidade?'cheio':''} ${s.ativo?'':'inativo'} ${semLink?'sem-link':''}" onclick="psAbrirSlot('${s.id}')">
          <div class="h">${psHm(s.hora_inicio)}–${psHm(s.hora_fim)}</div>
          <div class="o">${s.fase==='entrevista' ? (o?'reservado':'livre') : `${o}/${s.capacidade} vaga${s.capacidade>1?'s':''}`}${psOndeTxt(s)?', '+esc(psOndeTxt(s)):''}${semLink?', sem link':''}${s.ativo?'':', inativo'}</div>
          ${s.fase==='entrevista' && s.criado_por ? `<div class="o">${esc(psPrimeiro(s.criado_por))}</div>` : ''}
        </button>`; }).join('')}</div></div>`).join('')
      || `<div class="empty">Nenhum horário de ${fase==='dinamica'?'dinâmica':'entrevista'} aberto ainda.</div>`}
  </div>`;
}
async function psCriarSlots(fase){
  const online = fase==='entrevista' && PS.v31;
  const data=$('#ps-sl-data').value, ini=$('#ps-sl-ini').value, fim=$('#ps-sl-fim').value;
  /* a entrevista é individual: um candidato por horário, sempre */
  const dur=parseInt($('#ps-sl-dur').value,10), cap = fase==='entrevista' ? 1 : parseInt($('#ps-sl-cap').value,10);
  const local = online ? '' : $('#ps-sl-local').value.trim();
  const link = online ? $('#ps-sl-link').value.trim() : '';
  if(!data||!ini||!fim||!dur||!cap){ toast('Preencha data, horários, duração e vagas.', true); return; }
  if(online && !psLinkOk(link)){ toast('Cole o link da chamada, começando com https://. Use "Criar no Meet" para abrir uma sala.', true); return; }
  const linhas=[]; let t = new Date(`${data}T${ini}:00`); const tf = new Date(`${data}T${fim}:00`);
  while(t < tf){
    const prox = new Date(t.getTime()+dur*60000);
    if(prox > tf) break;
    const h = x=> x.toTimeString().slice(0,5);
    linhas.push({edicao_id:PS.ed.id, fase, data, hora_inicio:h(t), hora_fim:h(prox), capacidade:cap,
      ...(online ? {link_reuniao:link, local:null} : {local:local||null})});
    t = prox;
  }
  if(!linhas.length){ toast('Nenhum horário cabe nessa janela.', true); return; }
  try{
    const {error} = await sb.from('ps_slots').insert(linhas);
    if(error) throw error;
    toast(`${linhas.length} horário(s) criado(s).`);
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao criar horários'); }
}
function psAbrirSlot(id){
  const s = PS.slots.find(x=>x.id===id); if(!s) return;
  const ags = PS.agends.filter(a=>a.slot_id===id);
  const ent = s.fase==='entrevista', v31 = PS.v31;
  abreModal(`
    <h3>${ent?'Entrevista':'Dinâmica'}: ${fmtD(s.data)}, ${psHm(s.hora_inicio)}–${psHm(s.hora_fim)}</h3>
    <p class="small muted" style="margin:0 0 10px">${!psOnline(s) && s.local?esc(s.local)+', ':''}${ent ? (ags.length?'Reservado':'Livre')
      : `${ags.length}/${s.capacidade} vaga${s.capacidade>1?'s':''} ocupada${ags.length===1?'':'s'}`}</p>
    ${ent && v31 ? `<div class="ps-slot-info">
      <div>${ic('video')} ${psOnline(s)
        ? `<a href="${esc(s.link_reuniao)}" target="_blank" rel="noopener">${esc(s.link_reuniao.replace(/^https?:\/\//,''))}</a>
           ${ibtn('copy','Copiar o link',`copiar('${esc(s.link_reuniao)}')`,'sm')}`
        : `<span class="ps-alerta">Sem link de chamada: o candidato não recebe onde entrar.</span>`}</div>
      <div>${ic('users')} ${s.criado_por ? `<span>Aberta por <b>${esc(s.criado_por)}</b>, responsável pela entrevista</span>`
        : `<span>Responsável não registrado.</span> ${dica('Horários abertos antes da versão 31 não guardam quem abriu. Assumir põe você como responsável: você passa a receber o resumo da véspera.')}
           <button class="btn ghost mini" onclick="psAssumirSlot('${s.id}')">Assumir</button>`}</div>
    </div>` : ''}
    ${ags.length ? `<div class="wrap"><table class="tabela trabalho"><thead><tr><th>Candidato</th><th>Contato</th>${ent&&v31?'<th>E-mail</th>':''}<th>Presença</th>${ent&&v31?'<th></th>':''}</tr></thead><tbody>
      ${ags.map(a=>{ const c=psCand(a.candidato_id);
        return `<tr><td><span class="nome">${esc(c?.nome||'—')}</span><br><span class="reg">${esc(c?.protocolo||'')}</span>
            ${a.reagendado_por?`<br><span class="small muted">reagendado por ${esc(a.reagendado_por)}</span>`:''}</td>
          <td class="small">${esc(c?.telefone||'')}<br>${esc(c?.email||'')}</td>
          ${ent&&v31?`<td class="small muted">${esc(psUltimoEnvio(a.candidato_id)||'—')}</td>`:''}
          <td><span class="seg">
            <button class="${a.compareceu===true?'on-ok':''}" onclick="psPresenca('${a.id}',true)">Sim</button>
            <button class="${a.compareceu===false?'on-bad':''}" onclick="psPresenca('${a.id}',false)">Não</button>
          </span></td>
          ${ent&&v31?`<td>${ibtn('cal','Reagendar este candidato',`psReagendarCand('${a.id}')`,'sm')}</td>`:''}</tr>`; }).join('')}</tbody></table></div>`
    : '<div class="empty">Nenhum candidato agendado neste horário.</div>'}
    <div class="acts" style="justify-content:space-between">
      <span style="display:flex;gap:10px;flex-wrap:wrap">
        ${ent && v31 ? `<button class="btn ghost" onclick="psEditarSlot('${s.id}')">${ic('pencil')} Mudar horário ou link</button>` : ''}
        <button class="btn ${s.ativo?'ghost':'solid'}" onclick="psToggleSlot('${s.id}',${!s.ativo})">${s.ativo?'Desativar horário':'Reativar horário'}</button>
        <button class="btn perigo" onclick="psExcluirSlot('${s.id}',${ags.length})">${ic('trash')} Excluir</button>
      </span>
      <button class="btn ghost" onclick="fechaModal()">Fechar</button>
    </div>`, 'largo');
}
async function psPresenca(agId, vl){
  try{
    const {error} = await sb.from('ps_agendamentos').update({compareceu:vl}).eq('id', agId);
    if(error) throw error;
    const a = PS.agends.find(x=>x.id===agId); if(a){ a.compareceu=vl; psAbrirSlot(a.slot_id); }
    toast('Presença registrada.');
  }catch(e){ falha(e,'Falha ao registrar presença'); }
}
async function psToggleSlot(id, ativo){
  try{
    const {error} = await sb.from('ps_slots').update({ativo}).eq('id', id);
    if(error) throw error;
    toast(ativo?'Horário reativado.':'Horário desativado. Ele some do site.');
    fechaModal(); PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao atualizar horário'); }
}
/* o banco diz qual campo recusou; a tela diz o que fazer */
const PS_RPC_MSG = { lotado:'Esse horário está cheio. Escolha outro.', indisponivel:'Esse horário não está mais disponível.',
  mesmo_horario:'O candidato já está nesse horário.', sem_permissao:'Só o Comitê de Seleção reagenda.' };
const PS_CAMPO_MSG = { hora_fim:'O fim precisa ser depois do início.', link_reuniao:'A entrevista é online: informe um link https://.' };
const psMsgRPC = (data, error, padrao)=> data?.status==='invalido' ? (PS_CAMPO_MSG[data.campo] || 'Verifique os campos.')
  : PS_RPC_MSG[data?.status] || motivoRPC(data, error, padrao);
const psAvisados = n=> n ? ` ${n} candidato${n>1?'s':''} ${n>1?'recebem':'recebe'} o aviso por e-mail.` : '';

async function psExcluirSlot(id, qtd){
  const s = PS.slots.find(x=>x.id===id);
  const avisa = PS.v31 && s?.fase==='entrevista' && qtd;
  if(!await confirma(qtd?`Este horário tem <b>${qtd}</b> agendamento(s), que serão <b>removidos</b> junto.${avisa?' O candidato recebe um e-mail para escolher outro horário no site.':''} Excluir mesmo assim?`
    :'Excluir este horário?','Excluir')) return;
  try{
    if(PS.v31){
      const {data, error} = await sb.rpc('ps_slot_excluir', {p_slot:id, p_motivo:null});
      if(error || data?.status!=='ok') return toast(psMsgRPC(data, error, 'Falha ao excluir'), true);
      toast('Horário excluído.' + psAvisados(data.avisados));
    } else {
      const {error} = await sb.from('ps_slots').delete().eq('id', id);
      if(error) throw error;
      toast('Horário excluído.');
    }
    fechaModal(); PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao excluir'); }
}
async function psAssumirSlot(id){
  const {data, error} = await sb.rpc('ps_slot_editar', {p_slot:id, p:{assumir:true, avisar:false}});
  if(error || data?.status!=='ok') return toast(psMsgRPC(data, error, 'Falha ao assumir'), true);
  toast('Você é o responsável por este horário.');
  fechaModal(); PS.pronto=false; desenhaSelecao();
}
/* mudar o dia, a hora ou o link do horário: quem está nele é avisado */
function psEditarSlot(id){
  const s = PS.slots.find(x=>x.id===id); if(!s) return;
  const n = PS.agends.filter(a=>a.slot_id===id).length;
  abreModal(`<h3>${ic('pencil')} Mudar horário ou link</h3>
    <p class="small muted" style="margin:-2px 0 14px">${n ? `${n} candidato${n>1?'s estão':' está'} neste horário e ${n>1?'recebem':'recebe'} o novo por e-mail.` : 'Ninguém reservou este horário ainda.'}</p>
    <div class="form-grid">
      <div class="fld"><label for="pe-data">Data</label><input id="pe-data" type="date" value="${esc(s.data)}"></div>
      <div class="fld"><label for="pe-ini">Início</label><input id="pe-ini" type="time" value="${psHm(s.hora_inicio)}"></div>
      <div class="fld"><label for="pe-fim">Fim</label><input id="pe-fim" type="time" value="${psHm(s.hora_fim)}"></div>
    </div>
    <div class="fld"><label for="pe-link">Link da chamada</label>
      <div class="ps-link-lin"><input id="pe-link" type="url" value="${esc(s.link_reuniao||'')}" placeholder="https://meet.google.com/abc-defg-hij">
        <a class="btn ghost mini" href="${PS_MEET_NOVO}" target="_blank" rel="noopener">${ic('video')} Criar no Meet</a></div></div>
    ${n ? `<div class="fld"><label for="pe-motivo">Motivo <span class="muted">(vai no e-mail, opcional)</span></label>
      <input id="pe-motivo" placeholder="Ex.: conflito de agenda do entrevistador"></div>
      <label class="check ml-chk"><input type="checkbox" id="pe-avisar" checked> Avisar ${n>1?'os candidatos':'o candidato'} por e-mail</label>` : ''}
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="psAbrirSlot('${s.id}')">Voltar</button>
      <button class="btn solid" id="pe-ok" onclick="psSalvarSlot('${s.id}')">Salvar</button></div>`, 'largo', true);
}
async function psSalvarSlot(id){
  const link = $('#pe-link').value.trim();
  if(!psLinkOk(link)) return toast(PS_CAMPO_MSG.link_reuniao, true);
  const p = { data:$('#pe-data').value, hora_inicio:$('#pe-ini').value, hora_fim:$('#pe-fim').value, link_reuniao:link,
    motivo:$('#pe-motivo')?.value.trim() || null, avisar:$('#pe-avisar') ? $('#pe-avisar').checked : false };
  $('#pe-ok').disabled = true;
  const {data, error} = await sb.rpc('ps_slot_editar', {p_slot:id, p});
  if(error || data?.status!=='ok'){ $('#pe-ok').disabled = false; return toast(psMsgRPC(data, error, 'Falha ao salvar'), true); }
  toast('Horário atualizado.' + psAvisados(data.avisados));
  fechaModal(); PS.pronto=false; desenhaSelecao();
}
/* mover um candidato para outro horário aberto da mesma fase */
function psReagendarCand(agId){
  const a = PS.agends.find(x=>x.id===agId); if(!a) return;
  const c = psCand(a.candidato_id), hoje = hojeISO();
  const livres = PS.slots.filter(s=>s.fase===a.fase && s.ativo && s.id!==a.slot_id && s.data>=hoje
    && PS.agends.filter(x=>x.slot_id===s.id).length < s.capacidade);
  const porDia = {}; livres.forEach(s=>{ (porDia[s.data]=porDia[s.data]||[]).push(s); });
  abreModal(`<h3>${ic('cal')} Reagendar ${esc(c?.nome||'candidato')}</h3>
    <p class="small muted" style="margin:-2px 0 14px">Horário atual: ${a.slot?`${fmtD(a.slot.data)}, ${psHm(a.slot.hora_inicio)}–${psHm(a.slot.hora_fim)}`:'—'}.
      O candidato recebe o novo horário e o link por e-mail, e a página de acompanhamento mostra a mudança.</p>
    ${livres.length ? `<div class="fld"><label>Novo horário</label><div class="ps-reag">${Object.keys(porDia).sort().map(d=>`
      <div class="ps-reag-dia"><b>${new Date(d+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'})}</b>
        ${porDia[d].map(s=>`<label class="check"><input type="radio" name="pr-slot" value="${s.id}"> ${psHm(s.hora_inicio)}–${psHm(s.hora_fim)}${s.criado_por?` <span class="muted small">(${esc(psPrimeiro(s.criado_por))})</span>`:''}</label>`).join('')}</div>`).join('')}</div></div>
      <div class="fld"><label for="pr-motivo">Motivo <span class="muted">(vai no e-mail, opcional)</span></label>
        <input id="pr-motivo" placeholder="Ex.: imprevisto na agenda do entrevistador"></div>`
    : '<div class="empty">Nenhum outro horário livre. Abra uma janela nova na Agenda e volte aqui.</div>'}
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="psAbrirSlot('${a.slot_id}')">Voltar</button>
      ${livres.length ? `<button class="btn solid" id="pr-ok" onclick="psReagendarSalvar('${a.id}')">${ic('mail')} Reagendar e avisar</button>` : ''}</div>`, 'largo', true);
}
async function psReagendarSalvar(agId){
  const slot = document.querySelector('input[name="pr-slot"]:checked')?.value;
  if(!slot) return toast('Escolha o novo horário.', true);
  $('#pr-ok').disabled = true;
  const {data, error} = await sb.rpc('ps_reagendar', {p_agendamento:agId, p_slot:slot, p_motivo:$('#pr-motivo').value.trim() || null});
  if(error || data?.status!=='ok'){ $('#pr-ok').disabled = false; return toast(psMsgRPC(data, error, 'Falha ao reagendar'), true); }
  toast('Candidato reagendado.' + (data.email ? ' Ele recebe o novo horário por e-mail.' : ''));
  fechaModal(); PS.pronto=false; desenhaSelecao();
}

/* ============================================================
   DINÂMICA EM GRUPO
   O que a sala vê no dia — painel projetado, roteiro, casos do
   desafio, campos do registro, critérios e a mesa de cada janela — é
   editado aqui, e só aqui. As três páginas do site (dinamica.html,
   dinamica-painel.html, dinamica-avaliador.html) leem tudo do banco;
   nenhuma delas tem texto no código.

   Prepare-se por esta aba, não pela mesa do avaliador: aquela só abre
   durante o horário da janela, de propósito. Requer a soma_v12.
   ============================================================ */

/* campos de cada tipo de item: [chave, rótulo, formato, ajuda]
   formatos: txt (linha), area (parágrafo), num, lista (uma por linha) */
const PS_DIN_CAMPOS = {
  cartao:   [['titulo','Título','txt'],['texto','Texto','area','Duas ou três linhas. Vai grande no projetor.']],
  regra:    [['texto','A regra','area','Uma frase que se lê de longe.']],
  bloco:    [['nome','Nome do bloco','txt'],['minutos','Minutos','num'],
             ['fala','O que o avaliador faz','lista','Uma ação por linha. É o que ele lê no celular durante o bloco.'],
             ['projetor','O que vai no projetor','txt'],
             ['corte','Se atrasar','txt','O que cortar primeiro neste bloco, ou "Nunca".']],
  caso:     [['titulo','Título do caso','txt'],
             ['contexto','Quem é a pessoa e o que acontece hoje','area','Três ou quatro linhas: nome, idade, o que ela já faz por conta e o que trava.'],
             ['decisao','A decisão','area','Uma frase dizendo o que o grupo precisa escolher, com o prazo e o tamanho da equipe.'],
             ['opcoes','As três opções','lista','Uma por linha, começando pela letra: o que é, quanto tempo leva e o que perde. As três devem ser defensáveis.'],
             ['fala','A frase da pessoa','area','A fala que fecha o caso e pondera as opções.'],
             ['pista','Pista de destravamento','area','A pergunta que o avaliador faz se o grupo travar.']],
  campo:    [['chave','Chave','txt','Sem espaço nem acento: é o nome interno do campo.'],
             ['rotulo','Rótulo','txt'],['ajuda','Texto de ajuda','area'],
             ['limite','Limite de caracteres','num'],['linhas','Altura em linhas','num']],
  criterio: [['nome','Critério','txt','Use o mesmo nome dos critérios da fase dinâmica, para a nota casar com a ficha.'],
             ['a1','Âncora da nota 1','area'],['a3','Âncora da nota 3','area'],['a5','Âncora da nota 5','area']],
  avaliador:[['nome','Nome','txt'],['cargo','Cargo na equipe','txt'],['curso','Curso','txt'],
             ['foto_url','Endereço da foto','txt','Opcional. Sem foto, o painel desenha as iniciais.'],
             ['fala','Uma linha sobre a pessoa','area','O que ela faz na equipe.']]
};
const PS_DIN_ROTULO = {cartao:'cartão', regra:'regra', bloco:'bloco', caso:'caso',
                       campo:'campo', criterio:'critério', avaliador:'avaliador'};

const psDinFaltaV12 = ()=> `<div class="aviso-box err"><b>Falta aplicar a migração.</b> A dinâmica em grupo
  depende da <b>db/aplicadas/soma_v12_ps_dinamica.sql</b>. Enquanto ela não rodar no Supabase, as três páginas
  do site (<b>dinamica.html</b>, <b>dinamica-painel.html</b> e <b>dinamica-avaliador.html</b>) não têm de onde
  ler o conteúdo.</div>
  <button class="btn ghost" onclick="psRecarregar()">Tentar de novo</button>`;

const psDinItens = (tipo, slot)=> PS.dinItens.filter(i=> i.tipo===tipo
  && (i.edicao_id===null || i.edicao_id===PS.ed.id)
  && (slot ? i.slot_id===slot : i.slot_id===null));
const psDinTitulo = (i)=> {
  const c = PS_DIN_CAMPOS[i.tipo]?.[0]?.[0];
  const v = i.dados?.[c];
  return v ? String(v).slice(0,90) : '(sem título)';
};

function psDinamica(){
  if(!PS.v12){ $('#sel-corpo').innerHTML = psDinFaltaV12(); return; }
  $('#sel-corpo').innerHTML = `
    ${navNivel2(PS_DIN_SUB.map(([k, l]) => [k, l, '#/selecao/dinamica/' + k]), PS.dinSub, 'Dinâmica')}
    <div id="din-corpo"></div>`;
  ({painel:psDinPainel, roteiro:psDinRoteiro, desafio:psDinDesafio,
    criterios:psDinCriterios, janelas:psDinJanelas}[PS.dinSub]||psDinPainel)();
}

/* ---------- listas genéricas de item ---------- */
function psDinLista(tipo, slot, titulo, ajuda, extra){
  const itens = psDinItens(tipo, slot);
  const rot = PS_DIN_ROTULO[tipo] || tipo;
  return `<div class="card" style="margin-bottom:16px">
    <h3>${titulo}</h3>
    ${ajuda ? `<p class="small muted" style="margin:4px 0 14px;line-height:1.6">${ajuda}</p>`:''}
    <div style="margin-bottom:14px;display:flex;gap:8px;flex-wrap:wrap">
      ${extra||''}
      <button class="btn ${extra?'ghost':'solid'} mini" onclick="psDinEditar('${tipo}',null,${slot?`'${slot}'`:'null'})">
        ${ic('plus')} Novo ${rot}</button></div>
    ${itens.map(i=>`<div class="pub-row">
      <div style="min-width:0;flex:1">
        <div class="tt">${esc(psDinTitulo(i))}</div>
        <div class="mt">ordem ${i.ordem}${i.tipo==='bloco'&&i.dados?.minutos?`, ${i.dados.minutos} min`:''}${
          i.tipo==='avaliador'&&i.dados?.registro!=null?`, ficha ${i.dados.registro}`:''}${
          i.edicao_id===null?', todas as edições':''}</div>
      </div>
      <span class="badge-pub ${i.ativo?'sim':''}">${i.ativo?'No ar':'Oculto'}</span>
      ${ibtn('pencil','Editar',`psDinEditar('${i.tipo}','${i.id}',${slot?`'${slot}'`:'null'})`,'sm')}
      <button class="btn ${i.ativo?'ghost':'solid'} mini" onclick="psDinAtivo('${i.id}',${!i.ativo})">
        ${i.ativo?'Ocultar':'Publicar'}</button>
      ${ibtn('trash','Excluir',`psDinExcluir('${i.id}')`,'sm perigo')}
    </div>`).join('') || `<div class="empty">Nenhum ${rot} cadastrado.</div>`}
  </div>`;
}

function psDinEditar(tipo, id, slot){
  const it = id ? PS.dinItens.find(x=>x.id===id) : null;
  const campos = PS_DIN_CAMPOS[tipo] || [];
  const d = it?.dados || {};
  const prox = Math.max(0, ...psDinItens(tipo, slot).map(x=>x.ordem)) + 10;
  const entrada = ([k,l,f,aj])=>{
    const v = d[k];
    const corpo = f==='area'  ? `<textarea id="din-${k}" style="min-height:90px">${esc(v||'')}</textarea>`
                : f==='lista' ? `<textarea id="din-${k}" style="min-height:110px">${esc((v||[]).join('\n'))}</textarea>`
                : f==='num'   ? `<input id="din-${k}" type="number" value="${esc(v ?? '')}">`
                :               `<input id="din-${k}" value="${esc(v||'')}">`;
    return `<div class="fld"><label>${l}</label>${corpo}
      ${aj?`<div class="mini">${aj}</div>`:''}</div>`;
  };
  const daFicha = tipo==='avaliador' && d.registro!=null;
  abreModal(`
    <h3>${it?'Editar':'Novo'} ${PS_DIN_ROTULO[tipo]||tipo}</h3>
    ${daFicha ? `<div class="aviso-box info" style="margin-top:10px">Veio da ficha de
      <b>${esc(nomeDe(d.registro))}</b>. Editar aqui não mexe no quadro.
      <button class="btn ghost mini" style="margin-left:8px" onclick="psDinMesaAtualizar('${it.id}')">
        Atualizar pela ficha</button></div>` : ''}
    <div style="margin-top:12px">${campos.map(entrada).join('')}</div>
    <div class="fld"><label>Ordem</label>
      <input id="din-ordem" type="number" step="10" value="${it?.ordem ?? prox}"></div>
    <div class="acts" style="justify-content:flex-end">
      <button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="psDinSalvar('${tipo}',${it?`'${it.id}'`:'null'},${slot?`'${slot}'`:'null'})">
        ${ic('check')} Salvar</button>
    </div>`, 'largo');
}

async function psDinSalvar(tipo, id, slot){
  const dados = {};
  for(const [k,l,f] of (PS_DIN_CAMPOS[tipo]||[])){
    const el = $('#din-'+k); if(!el) continue;
    const v = el.value;
    if(f==='lista') dados[k] = v.split('\n').map(x=>x.trim()).filter(Boolean);
    else if(f==='num') dados[k] = v === '' ? null : Number(v);
    else dados[k] = v.trim();
  }
  /* o avaliador que veio da ficha guarda o registro, para "Atualizar pela ficha" */
  const it = id ? PS.dinItens.find(x=>x.id===id) : null;
  if(it?.dados?.registro!=null) dados.registro = it.dados.registro;
  const primeiro = PS_DIN_CAMPOS[tipo]?.[0]?.[0];
  if(primeiro && !dados[primeiro]){ toast('Preencha pelo menos o primeiro campo.', true); return; }
  const linha = {tipo, ordem: Number($('#din-ordem').value)||100, dados,
                 edicao_id: PS.ed.id, slot_id: slot || null};
  try{
    const q = id ? sb.from('ps_din_itens').update({ordem:linha.ordem, dados}).eq('id', id)
                 : sb.from('ps_din_itens').insert(linha);
    const {error} = await q;
    if(error) throw error;
    toast('Salvo.'); fechaModal(); PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e, 'Falha ao salvar'); }
}

async function psDinAtivo(id, ativo){
  try{
    const {error} = await sb.from('ps_din_itens').update({ativo}).eq('id', id);
    if(error) throw error;
    toast(ativo?'No ar na próxima janela.':'Oculto.');
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao atualizar'); }
}

async function psDinExcluir(id){
  const i = PS.dinItens.find(x=>x.id===id);
  if(!await confirma(`Excluir "<b>${esc(psDinTitulo(i||{}))}</b>"?`,'Excluir')) return;
  try{
    const {error} = await sb.from('ps_din_itens').delete().eq('id', id);
    if(error) throw error;
    toast('Excluído.'); PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao excluir'); }
}

/* ---------- configuração da edição ---------- */
const psDinCfg = ()=> PS.dinCfg || {titulo:'Dinâmica em grupo', desafio_titulo:'Sprint da bancada',
  minutos_total:75, tam_grupo:5, tolerancia_antes:30, tolerancia_depois:30};

async function psDinSalvarCfg(campos){
  const linha = {edicao_id: PS.ed.id, atualizado_por: quemSouEu(), atualizado_em: new Date().toISOString()};
  for(const k of campos){
    const el = $('#dcfg-'+k); if(!el) continue;
    linha[k] = el.type === 'number' ? (Number(el.value) || null) : (el.value.trim() || null);
  }
  /* colunas not null não aceitam vazio: devolve o padrão */
  if('titulo' in linha && !linha.titulo) linha.titulo = 'Dinâmica em grupo';
  if('desafio_titulo' in linha && !linha.desafio_titulo) linha.desafio_titulo = 'Sprint da bancada';
  for(const [k,v] of [['minutos_total',75],['tam_grupo',5],['tolerancia_antes',30],['tolerancia_depois',30]])
    if(k in linha && !linha[k]) linha[k] = v;
  try{
    const {error} = await sb.from('ps_din_config').upsert(linha, {onConflict:'edicao_id'});
    if(error) throw error;
    toast('Configuração salva.'); PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao salvar'); }
}

/* ---------- sub-aba: painel ---------- */
function psDinPainel(){
  const c = psDinCfg();
  $('#din-corpo').innerHTML = `
  <p class="small muted" style="margin-bottom:12px">Conteúdo do projetor. Painel: <b>selecao.neurodynamics.dev/dinamica-painel.html</b>, com o código da janela.</p>

  <div class="card" style="margin-bottom:16px">
    <h3 style="margin-bottom:14px">Abertura</h3>
    <div class="form-grid">
      <div class="fld"><label>Título</label><input id="dcfg-titulo" value="${esc(c.titulo||'')}"></div>
      <div class="fld"><label>Subtítulo</label><input id="dcfg-subtitulo" value="${esc(c.subtitulo||'')}"></div>
    </div>
    <div class="fld"><label>Resumo da equipe</label>
      <textarea id="dcfg-resumo_equipe" style="min-height:90px">${esc(c.resumo_equipe||'')}</textarea>
      <div class="mini">Duas ou três linhas, na tela "A NeuroDynamics".</div></div>
    <div class="fld"><label>Aviso de imagem e registro</label>
      <textarea id="dcfg-aviso_lgpd" style="min-height:70px">${esc(c.aviso_lgpd||'')}</textarea></div>
    <div class="form-grid">
      <div class="fld"><label>Wi-Fi da sala</label><input id="dcfg-wifi_rede" value="${esc(c.wifi_rede||'')}"
        placeholder="Nome da rede"></div>
      <div class="fld"><label>Senha do Wi-Fi</label><input id="dcfg-wifi_senha" value="${esc(c.wifi_senha||'')}"></div>
    </div>
    <button class="btn solid" onclick="psDinSalvarCfg(['titulo','subtitulo','resumo_equipe','aviso_lgpd','wifi_rede','wifi_senha'])">
      ${ic('check')} Salvar abertura</button>
  </div>

  ${psDinLista('cartao', null, 'Cartões da equipe',
    'Os blocos da tela "A NeuroDynamics". Três ou quatro funcionam melhor que seis: quem está na sala lê de longe.')}

  ${psDinLista('regra', null, 'Regras da sala',
    'O combinado que o avaliador lê em voz alta na abertura. Uma frase cada.')}`;
}

/* ---------- sub-aba: roteiro ---------- */
function psDinRoteiro(){
  const c = psDinCfg();
  const blocos = psDinItens('bloco', null);
  const soma = blocos.filter(b=>b.ativo).reduce((s,b)=>s + (Number(b.dados?.minutos)||0), 0);
  const cabe = soma <= (c.minutos_total||75);
  $('#din-corpo').innerHTML = `
  <div class="aviso-box ${cabe?'info':'warn'}">
    Os blocos somam <b>${soma} min</b> de <b>${c.minutos_total||75} min</b> de janela.
    ${cabe ? `Folga de ${(c.minutos_total||75)-soma} min.`
           : 'Excede a janela. Corte blocos ou aumente a duração abaixo.'}
  </div>

  <div class="card" style="margin-bottom:16px">
    <h3 style="margin-bottom:14px">A janela</h3>
    <div class="form-grid">
      <div class="fld"><label>Duração total (min)</label>
        <input id="dcfg-minutos_total" type="number" value="${c.minutos_total||75}"></div>
      <div class="fld"><label>Pessoas por grupo</label>
        <input id="dcfg-tam_grupo" type="number" value="${c.tam_grupo||5}"></div>
      <div class="fld"><label>Abre quantos min antes</label>
        <input id="dcfg-tolerancia_antes" type="number" value="${c.tolerancia_antes ?? 30}"></div>
      <div class="fld"><label>Fecha quantos min depois</label>
        <input id="dcfg-tolerancia_depois" type="number" value="${c.tolerancia_depois ?? 30}"></div>
    </div>
    <p class="small muted" style="margin:-2px 0 14px;line-height:1.7">
      As duas tolerâncias definem quando as páginas da dinâmica existem. Antes e depois desse
      intervalo, a mesa do avaliador, o painel e a página do candidato não devolvem nada —
      nem para quem tem login. Trinta minutos dão folga para montar a sala sem deixar a página
      aberta o dia inteiro.</p>
    <button class="btn solid" onclick="psDinSalvarCfg(['minutos_total','tam_grupo','tolerancia_antes','tolerancia_depois'])">
      ${ic('check')} Salvar</button>
  </div>

  ${psDinLista('bloco', null, 'Blocos do roteiro',
    'A ordem aqui é a ordem da dinâmica. O que estiver em "o que o avaliador faz" aparece na mesa dele, no celular, quando o bloco chega.')}`;
}

/* ---------- sub-aba: desafio ---------- */
function psDinDesafio(){
  const c = psDinCfg();
  $('#din-corpo').innerHTML = `
  <div class="card" style="margin-bottom:16px">
    <h3 style="margin-bottom:14px">O briefing</h3>
    <div class="fld"><label>Título do desafio</label>
      <input id="dcfg-desafio_titulo" value="${esc(c.desafio_titulo||'')}"></div>
    <div class="fld"><label>Contexto lido em voz alta</label>
      <textarea id="dcfg-desafio_contexto" style="min-height:110px">${esc(c.desafio_contexto||'')}</textarea>
      <div class="mini">Exibido no projetor e no celular do candidato. Informe o que se espera e o que não se cobra.</div></div>
    <button class="btn solid" onclick="psDinSalvarCfg(['desafio_titulo','desafio_contexto'])">
      ${ic('check')} Salvar briefing</button>
  </div>

  ${psDinLista('caso', null, 'Casos',
    `Um caso por grupo, distribuído pela mesa. ${dica('Cadastre ao menos tantos casos quanto o maior número de grupos por janela. Exemplo: 15 candidatos em grupos de 5 pedem três casos.')}`)}

  ${psDinLista('campo', null, 'Campos do registro',
    `Preenchidos por cada grupo no celular. ${dica('Mudar a chave de um campo depois da dinâmica desvincula o texto já gravado. Nesse caso, crie um campo novo.')}`)}`;
}

/* ---------- sub-aba: critérios ---------- */
function psDinCriterios(){
  const crits = psDinItens('criterio', null).filter(c=>c.ativo).map(c=>c.dados?.nome);
  const oficiais = PS_FASES_AVAL.dinamica.crit;
  const fora = crits.filter(c=>c && !oficiais.includes(c));
  $('#din-corpo').innerHTML = `
  <div class="aviso-box ${fora.length?'warn':'info'}">
    A nota da mesa vai para a ficha do candidato, fase <b>dinâmica</b>, com o nome do avaliador.
    ${fora.length ? `Critérios diferentes dos da aba Avaliação, exibidos à parte na ficha:
      <b>${fora.map(esc).join(', ')}</b>.`
    : 'Critérios iguais aos da aba Avaliação.'}
  </div>
  ${psDinLista('criterio', null, 'Critérios e âncoras',
    `Descreva comportamento observável. ${dica('A âncora diferencia as notas entre avaliadores e torna as mesas comparáveis.')}`)}`;
}

/* ---------- sub-aba: janelas ---------- */
function psDinJanelas(){
  const slots = PS.slots.filter(s=>s.fase==='dinamica');
  const ocup = s=> PS.agends.filter(a=>a.slot_id===s.id).length;
  const site = SITE_PS;
  if(PS.dinJanela){
    const s = slots.find(x=>x.id===PS.dinJanela);
    if(s) return psDinJanela(s);
    PS.dinJanela = null;
  }
  $('#din-corpo').innerHTML = `
  <p class="small muted" style="margin-bottom:12px">Janelas criadas na aba <a href="#/selecao/agenda" style="text-decoration:underline">Agenda</a>.
    ${dica('O código de quatro letras de cada janela é digitado pelo candidato, gera o QR do painel e abre a mesa do avaliador.')}</p>
  ${slots.map(s=>`<div class="pub-row">
    <div style="min-width:0;flex:1">
      <div class="tt">${fmtD(s.data)}, ${psHm(s.hora_inicio)}–${psHm(s.hora_fim)}</div>
      <div class="mt">${esc(s.local||'sem local')}, ${ocup(s)}/${s.capacidade} agendados${s.ativo?'':', inativa'}</div>
    </div>
    <span class="pill mono" style="letter-spacing:.16em">${s.codigo ? esc(s.codigo) : 'Sem código'}</span>
    <button class="btn ghost mini" onclick="PS.dinJanela='${s.id}';psDinamica()">Preparar</button>
  </div>`).join('') || '<div class="empty">Nenhuma janela de dinâmica na agenda. Crie em Seleção › Agenda.</div>'}
  <p class="small muted" style="margin-top:12px;line-height:1.7">
    Endereços do dia: painel em <b>${esc(site)}/dinamica-painel.html</b>,
    mesa do avaliador em <b>${esc(site)}/dinamica-avaliador.html</b>,
    registro do candidato em <b>${esc(site)}/dinamica.html</b>.</p>`;
}

function psDinJanela(s){
  const site = SITE_PS;
  const ags = PS.agends.filter(a=>a.slot_id===s.id);
  const cod = s.codigo || '';
  $('#din-corpo').innerHTML = `
  <button class="btn ghost mini" style="margin-bottom:14px" onclick="PS.dinJanela=null;psDinamica()">${ic('back')} Todas as janelas</button>

  <div class="card" style="margin-bottom:16px">
    <h3>${fmtD(s.data)}, ${psHm(s.hora_inicio)}–${psHm(s.hora_fim)}</h3>
    <p class="small muted" style="margin:4px 0 16px">${esc(s.local||'sem local definido')},
      ${ags.length} de ${s.capacidade} lugares ocupados</p>

    ${cod ? `<div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin-bottom:16px">
      <div><div class="ps-rot" style="margin:0 0 4px">Código da sala</div>
        <div class="ps-codigo">${esc(cod)}</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <a class="btn ghost mini" href="${esc(site)}/dinamica-painel.html#${esc(cod)}" target="_blank" rel="noopener">Abrir painel ↗</a>
        <a class="btn ghost mini" href="${esc(site)}/dinamica-avaliador.html" target="_blank" rel="noopener">Abrir a mesa ↗</a>
        <button class="btn ghost mini" onclick="copiar('${esc(site)}/dinamica.html#${esc(cod)}')">${ic('copy')} Link do candidato</button>
      </div></div>`
    : `<div class="aviso-box warn">Esta janela ainda não tem código (foi criada antes da migração).
        <button class="btn ghost mini" style="margin-left:8px" onclick="psDinGerarCodigo('${s.id}')">Gerar código</button></div>`}

    <p class="small muted" style="line-height:1.7">A mesa e o painel só respondem entre
      <b>${psHm(s.hora_inicio)} menos ${psDinCfg().tolerancia_antes ?? 30} min</b> e
      <b>${psHm(s.hora_fim)} mais ${psDinCfg().tolerancia_depois ?? 30} min</b> do dia
      ${fmtD(s.data)}. Fora desse intervalo, candidatos, grupos e roteiro ficam indisponíveis.</p>
  </div>

  ${psDinLista('avaliador', s.id, 'A mesa desta janela',
    'Quem aparece na tela "Quem avalia" do projetor. Escolha pelo quadro: nome, cargo, curso e foto vêm da ficha da pessoa. Cadastre só quem vai estar na sala neste horário, porque cada janela tem a sua lista.',
    `<button class="btn solid mini" onclick="psDinMesaEscolher('${s.id}')">${ic('users')} Escolher do quadro</button>`)}

  <div class="card">
    <h3 style="margin-bottom:12px">Quem vem</h3>
    ${ags.length ? `<div class="wrap"><table class="tabela trabalho"><thead><tr><th>Candidato</th><th>Curso</th><th>Acessibilidade</th></tr></thead>
      <tbody>${ags.map(a=>{ const c = psCand(a.candidato_id); return `<tr>
        <td><span class="nome">${esc(c?.nome||'—')}</span><br><span class="reg">${esc(c?.protocolo||'')}</span></td>
        <td class="small">${esc(c?.curso||'—')}</td>
        <td class="small">${c?.acessibilidade ? esc(c.acessibilidade) : '—'}</td></tr>`; }).join('')}
      </tbody></table></div>`
    : '<div class="empty">Ninguém agendado ainda.</div>'}
  </div>`;
}

/* ---------- a mesa da janela, a partir do quadro ----------
   Quem avalia já está no quadro: nome, cargo, foto e, nos dados
   pessoais, o curso. Aqui a pessoa é escolhida na lista e os campos vêm
   dela. O que fica gravado em ps_din_itens é uma cópia, não uma junção:
   o painel é público e nunca toca em membros nem em dados_pessoais. O
   registro fica junto para dar o botão de atualizar depois. */

/* A cascata de extensões de fotos/<registro>.<ext> é do portal; o
   painel é outra página e não a tem. Resolvemos aqui e gravamos a URL
   que carrega de verdade, para não sobrar foto quebrada no projetor. */
function psDinFoto(m){
  if(m.foto_url) return Promise.resolve(m.foto_url);
  if(m.registro == null) return Promise.resolve('');
  return new Promise(res=>{
    let i = 0, pronto = false;
    const fim = (v)=>{ if(!pronto){ pronto = true; res(v); } };
    setTimeout(()=>fim(''), 6000);          /* rede lenta não trava o salvamento */
    const tenta = ()=>{
      if(pronto) return;
      if(i >= FOTO_EXTS.length) return fim('');
      const url = FOTOS_BASE + m.registro + '.' + FOTO_EXTS[i++];
      const img = new Image();
      img.onload = ()=> fim(url);
      img.onerror = tenta;
      img.src = url;
    };
    tenta();
  });
}

/* O curso mora em dados_pessoais, que só admin, pessoal e liderança leem.
   Quem prepara a mesa com papel "selecao" recebe o campo vazio e preenche à mão. */
async function psDinCursos(regs){
  if(!podeVerFicha() || !regs.length) return {};
  try{
    const {data, error} = await sb.from('dados_pessoais').select('registro,curso').in('registro', regs);
    if(error) throw error;
    return Object.fromEntries((data||[]).map(d=>[d.registro, d.curso||'']));
  }catch(e){ return {}; }
}

const psDinMesaDe = (slot)=> psDinItens('avaliador', slot);
const psDinRegDe  = (i)=> i?.dados?.registro ?? null;

function psDinMesaEscolher(slot){
  const jaTem = new Set(psDinMesaDe(slot).map(psDinRegDe).filter(r=>r!=null));
  PS.mesaSel = new Set(jaTem);
  PS.mesaBusca = '';
  abreModal(`
    <h3>Montar a mesa pelo quadro</h3>
    <p class="small muted" style="margin:4px 0 12px;line-height:1.7">Quem estará na sala neste horário. Os dados vêm da ficha e podem ser ajustados.</p>
    <div class="fld"><input id="mesa-q" placeholder="Buscar por nome, cargo ou departamento"
      oninput="PS.mesaBusca=this.value;psDinMesaCorpo()"></div>
    <div id="mesa-lista" style="max-height:46vh;overflow:auto;margin-bottom:6px"></div>
    <div class="acts" style="justify-content:flex-end">
      <button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" id="mesa-salvar" onclick="psDinMesaSalvar('${slot}')">${ic('check')} Salvar mesa</button>
    </div>`, 'largo');
  psDinMesaCorpo();
  setTimeout(()=>$('#mesa-q')?.focus(), 60);
}

function psDinMesaCorpo(){
  const q = norm(PS.mesaBusca||'');
  const lista = state.membros
    .filter(m=> m.status === 'Ativo')
    .filter(m=> !q || [m.nome, m.cargo, m.departamento].some(v=>norm(v).includes(q)))
    .sort((a,b)=> String(a.nome||'').localeCompare(String(b.nome||''), 'pt-BR'));
  const el = $('#mesa-lista'); if(!el) return;
  el.innerHTML = lista.map(m=>{
    const on = PS.mesaSel.has(m.registro);
    return `<button class="pub-row ${on?'on':''}" aria-pressed="${on}" onclick="psDinMesaMarca(${m.registro})">
      ${avatarFoto(m, 32, 11)}
      <div style="min-width:0;flex:1">
        <div class="tt">${esc(m.nome||'')}</div>
        <div class="mt">${esc(m.cargo||'sem cargo')}${m.departamento?', '+esc(m.departamento):''}</div>
      </div>
      <span class="badge-pub ${on?'sim':''}">${on?'na mesa':'incluir'}</span>
    </button>`;
  }).join('') || '<div class="empty">Nenhum membro ativo bate com a busca.</div>';
}

function psDinMesaMarca(reg){
  PS.mesaSel.has(reg) ? PS.mesaSel.delete(reg) : PS.mesaSel.add(reg);
  psDinMesaCorpo();
}

async function psDinMesaSalvar(slot){
  const atuais = psDinMesaDe(slot);
  const porReg = new Map(atuais.filter(i=>psDinRegDe(i)!=null).map(i=>[psDinRegDe(i), i]));
  const novos  = [...PS.mesaSel].filter(r=>!porReg.has(r));
  const saem   = [...porReg.entries()].filter(([r])=>!PS.mesaSel.has(r)).map(([,i])=>i.id);

  if(!novos.length && !saem.length){ toast('Nada mudou na mesa.'); fechaModal(); return; }
  const bt = $('#mesa-salvar'); if(bt) bt.disabled = true;
  try{
    if(saem.length){
      const {error} = await sb.from('ps_din_itens').delete().in('id', saem);
      if(error) throw error;
    }
    if(novos.length){
      const cursos = await psDinCursos(novos);
      let ordem = Math.max(0, ...atuais.map(i=>i.ordem));
      const linhas = [];
      for(const reg of novos){
        const m = state.membros.find(x=>x.registro===reg); if(!m) continue;
        ordem += 10;
        linhas.push({tipo:'avaliador', edicao_id:PS.ed.id, slot_id:slot, ordem,
          dados:{registro:reg, nome:m.nome||'', cargo:m.cargo||'',
                 curso:cursos[reg]||'', foto_url: await psDinFoto(m), fala:''}});
      }
      if(linhas.length){
        const {error} = await sb.from('ps_din_itens').insert(linhas);
        if(error) throw error;
      }
    }
    toast(`Mesa salva: ${novos.length} incluído(s), ${saem.length} retirado(s).`);
    fechaModal(); PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao salvar a mesa'); }
  finally{ if(bt) bt.disabled = false; }
}

/* Cargo mudou no quadro depois que a mesa foi montada? Um botão relê a
   ficha e regrava nome, cargo, curso e foto, preservando a linha de fala. */
async function psDinMesaAtualizar(id){
  const it = PS.dinItens.find(x=>x.id===id);
  const reg = psDinRegDe(it);
  const m = reg!=null && state.membros.find(x=>x.registro===reg);
  if(!m){ toast('Este avaliador não veio do quadro.', true); return; }
  try{
    const cursos = await psDinCursos([reg]);
    const dados = {...it.dados, nome:m.nome||'', cargo:m.cargo||'',
                   curso: cursos[reg] ?? it.dados.curso ?? '',
                   foto_url: await psDinFoto(m)};
    const {error} = await sb.from('ps_din_itens').update({dados}).eq('id', id);
    if(error) throw error;
    toast('Atualizado pela ficha de '+(m.nome||'').split(' ')[0]+'.');
    fechaModal(); PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao atualizar'); }
}

async function psDinGerarCodigo(slotId){
  try{
    const {data, error} = await sb.rpc('ps_din_codigo_gerar', {p_slot:slotId});
    if(error) throw error;
    if(data?.status !== 'ok') throw new Error(data?.status || 'erro');
    toast('Código '+data.codigo+' gerado.');
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao gerar o código'); }
}

/* ============================================================
   FAQ DO SITE
   ============================================================ */
const psFaltaV11 = (oque)=> `<div class="aviso-box err"><b>Falta aplicar a migração.</b> Para editar ${oque}
  por aqui, rode a <b>db/aplicadas/soma_v11_ps_faq.sql</b> no Supabase. Enquanto isso o site continua
  no ar, usando a lista de reserva que está no código dele.</div>`;

function psFaq(){
  if(!PS.v11){ $('#sel-corpo').innerHTML = psFaltaV11('as perguntas frequentes'); return; }
  $('#sel-corpo').innerHTML = `
  <p class="small muted" style="margin-bottom:12px">Perguntas frequentes do site. Apenas as publicadas aparecem.
    ${dica('Com "vale para" em todas as edições, a pergunta segue nos próximos processos.')}</p>
  <div style="margin-bottom:14px"><button class="btn solid" onclick="psEditarFaq()">${ic('plus')} Nova pergunta</button></div>
  ${PS.faq.map(f=>`<div class="pub-row">
    <div style="min-width:0;flex:1">
      <div class="tt">${esc(f.pergunta)}</div>
      <div class="mt">ordem ${f.ordem}, ${f.edicao_id ? esc(PS.edicoes.find(e=>e.id===f.edicao_id)?.nome||'edição específica') : 'todas as edições'}</div>
    </div>
    <span class="badge-pub ${f.publicada?'sim':''}">${f.publicada?'No ar':'Oculta'}</span>
    ${ibtn('pencil','Editar',`psEditarFaq('${f.id}')`,'sm')}
    <button class="btn ${f.publicada?'ghost':'solid'} mini" onclick="psPublicarFaq('${f.id}',${!f.publicada})">
      ${f.publicada?'Ocultar':'Publicar'}</button>
    ${ibtn('trash','Excluir',`psExcluirFaq('${f.id}')`,'sm perigo')}
  </div>`).join('') || '<div class="empty">Nenhuma pergunta cadastrada.</div>'}`;
}

function psEditarFaq(id){
  const f = id ? PS.faq.find(x=>x.id===id) : null;
  const prox = Math.max(0, ...PS.faq.map(x=>x.ordem)) + 10;
  abreModal(`
    <h3>${f?'Editar pergunta':'Nova pergunta'}</h3>
    <div class="fld" style="margin-top:12px"><label>Pergunta</label>
      <input id="ps-fq-perg" value="${esc(f?.pergunta||'')}" placeholder="Ex.: Preciso ser aluno da UFMG para participar?"></div>
    <div class="fld"><label>Resposta</label>
      <textarea id="ps-fq-resp" style="min-height:150px" placeholder="A resposta como o candidato vai ler.">${esc(f?.resposta||'')}</textarea>
      <div class="mini">Formatação que o site entende: <b>*negrito*</b>, <b>[texto](https://link)</b> e linha em
        branco para separar parágrafos. HTML não é interpretado.</div></div>
    <div class="form-grid">
      <div class="fld"><label>Ordem no site</label>
        <input id="ps-fq-ordem" type="number" value="${f?.ordem ?? prox}" step="10"></div>
      <div class="fld"><label>Vale para</label>
        <select id="ps-fq-edicao">
          <option value="">Todas as edições</option>
          ${PS.edicoes.map(e=>`<option value="${e.id}" ${f?.edicao_id===e.id?'selected':''}>${esc(e.nome)}</option>`).join('')}
        </select></div>
    </div>
    <div class="acts" style="justify-content:flex-end">
      <button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="psSalvarFaq(${f?`'${f.id}'`:'null'})">${ic('check')} Salvar</button>
    </div>`, 'largo');
}

async function psSalvarFaq(id){
  const linha = { pergunta:$('#ps-fq-perg').value.trim(), resposta:$('#ps-fq-resp').value.trim(),
    ordem: Number($('#ps-fq-ordem').value) || 100, edicao_id: $('#ps-fq-edicao').value || null };
  if(!linha.pergunta || !linha.resposta){ toast('Preencha pergunta e resposta.', true); return; }
  try{
    const q = id ? sb.from('ps_faq').update(linha).eq('id', id)
                 : sb.from('ps_faq').insert(linha);
    const {error} = await q;
    if(error) throw error;
    toast('Pergunta salva.'); fechaModal();
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao salvar a pergunta'); }
}

async function psPublicarFaq(id, publicar){
  try{
    const {error} = await sb.from('ps_faq').update({publicada:publicar}).eq('id', id);
    if(error) throw error;
    toast(publicar?'No ar.':'Oculta no site.');
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao atualizar'); }
}

async function psExcluirFaq(id){
  const f = PS.faq.find(x=>x.id===id);
  if(!await confirma(`Excluir "<b>${esc(f?.pergunta||'')}</b>"?`,'Excluir')) return;
  try{
    const {error} = await sb.from('ps_faq').delete().eq('id', id);
    if(error) throw error;
    toast('Pergunta excluída.');
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao excluir'); }
}

/* ============================================================
   COMPETÊNCIAS DO CANDIDATO
   Um clique marca o que a pessoa já tem, outro passa para o que quer
   desenvolver, o terceiro solta.
   ============================================================ */
function psCompsChips(c){
  const linha = (lista, cls)=> lista?.length
    ? lista.map(t=>`<span class="chip mini ${cls}">${esc(t)}</span>`).join(' ') : '<span class="dim">—</span>';
  return `<div class="it"><dt>Já tem experiência</dt><dd>${linha(c.competencias,'tem')}</dd></div>
    <div class="it"><dt>Quer desenvolver</dt><dd>${linha(c.competencias_desejadas,'quer')}</dd></div>`;
}

/* rascunho da edição; só vai ao banco quando a pessoa salva */
let psCompEdit = null;
function psEditarComps(id){
  const c = psCand(id); if(!c) return;
  if(!PS.v11 && !PS.competencias.length){ abreModal(psFaltaV11('as competências')+
    `<div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="psAbrirFicha('${c.id}')">Voltar à ficha</button></div>`); return; }
  psCompEdit = { id, tem:[...(c.competencias||[])], quer:[...(c.competencias_desejadas||[])] };
  abreModal(`
    <h3>Competências de ${esc(c.nome.split(' ')[0])}</h3>
    <p class="small muted" style="margin:4px 0 14px">Cliques alternam entre <b>já tem</b>, <b>quer desenvolver</b> e nenhum.</p>
    <div id="comp-corpo">${psCompsCorpo()}</div>
    <div class="fld" style="margin-top:14px"><label>Acrescentar uma etiqueta fora do catálogo</label>
      <div style="display:flex;gap:8px">
        <input id="comp-nova" placeholder="Ex.: Libras" onkeydown="if(event.key==='Enter'){event.preventDefault();psCompNova()}">
        <button class="btn ghost" onclick="psCompNova()">Incluir</button>
      </div></div>
    <div class="acts" style="justify-content:flex-end">
      <button class="btn ghost" onclick="psAbrirFicha('${c.id}')">Cancelar</button>
      <button class="btn solid" onclick="psSalvarComps()">${ic('check')} Salvar</button>
    </div>`, 'largo');
}

function psCompsCorpo(){
  const cat = PS.competencias.filter(c=>c.ativa);
  const grupos = [];
  for(const c of cat){
    const g = grupos.find(x=>x[0]===c.grupo);
    (g ? g[1] : (grupos.push([c.grupo,[]]), grupos[grupos.length-1][1])).push(c.nome);
  }
  /* etiqueta que a pessoa tem mas que saiu do catálogo continua à vista */
  const fora = [...psCompEdit.tem, ...psCompEdit.quer].filter(t=>!cat.some(c=>c.nome===t));
  if(fora.length) grupos.push(['Fora do catálogo', [...new Set(fora)]]);
  const todos = grupos.flatMap(([,itens])=>itens);
  psCompEdit.nomes = todos;
  const chip = n=>{
    const cls = psCompEdit.tem.includes(n) ? 'tem' : psCompEdit.quer.includes(n) ? 'quer' : '';
    /* pelo índice, não pelo nome: aspas no nome quebrariam o onclick */
    return `<button type="button" class="cch ${cls}" onclick="psCompCicla(this,${todos.indexOf(n)})">${esc(n)}</button>`;
  };
  return grupos.map(([g,itens])=>`<div class="comp-bloco"><h5>${esc(g)}</h5>
    <div class="comp-sel">${itens.map(chip).join('')}</div></div>`).join('')
    || '<p class="small muted">Catálogo vazio.</p>';
}

function psCompCicla(btn, i){
  const nome = psCompEdit.nomes[i];
  const t = psCompEdit.tem.indexOf(nome), q = psCompEdit.quer.indexOf(nome);
  if(t<0 && q<0){ psCompEdit.tem.push(nome); btn.className='cch tem'; }
  else if(t>=0){ psCompEdit.tem.splice(t,1); psCompEdit.quer.push(nome); btn.className='cch quer'; }
  else { psCompEdit.quer.splice(q,1); btn.className='cch'; }
}

function psCompNova(){
  const el = $('#comp-nova'), nome = el.value.trim();
  if(!nome) return;
  if(psCompEdit.tem.includes(nome) || psCompEdit.quer.includes(nome)){ toast('Essa etiqueta já está na ficha.', true); return; }
  psCompEdit.tem.push(nome);
  el.value = '';
  $('#comp-corpo').innerHTML = psCompsCorpo();
}

async function psSalvarComps(){
  try{
    const {error} = await sb.from('ps_candidatos')
      .update({competencias: psCompEdit.tem, competencias_desejadas: psCompEdit.quer})
      .eq('id', psCompEdit.id);
    if(error) throw error;
    toast('Competências atualizadas.');
    const c = psCand(psCompEdit.id);
    if(c){ c.competencias = [...psCompEdit.tem]; c.competencias_desejadas = [...psCompEdit.quer]; psAbrirFicha(c.id); }
    else fechaModal();
  }catch(e){ falha(e,'Falha ao salvar as competências'); }
}

/* ============================================================
   PUBLICAÇÕES — o que o site mostra
   ============================================================ */
function psPublicacoes(){
  $('#sel-corpo').innerHTML = `
  <p class="small muted" style="margin-bottom:12px">O site mostra apenas o que está publicado. ${dica('Publicar um resultado libera a situação correspondente para os candidatos. As listas de aprovados usam o status atual.')}</p>
  <div style="margin-bottom:14px"><button class="btn solid" onclick="psEditarPub()">${ic('plus')} Nova publicação</button></div>
  ${PS.pubs.map(p=>{
    const setPub = PS_SETS[p.tipo];
    const qtd = setPub ? PS.candidatos.filter(c=>setPub.includes(c.status)).length : null;
    return `<div class="pub-row">
      <div style="min-width:0;flex:1">
        <div class="tt">${esc(p.titulo)} <span class="chip mini">${PS_TIPO_PUB[p.tipo]||p.tipo}</span></div>
        <div class="mt">${p.publicado?`Publicado em ${psFmtDT(p.publicado_em)}`:`Rascunho, criado em ${psFmtDT(p.criado_em)}`}
          ${qtd!=null?`, lista atual: <b>${qtd}</b> nome${qtd===1?'':'s'}`:''}</div>
      </div>
      <span class="badge-pub ${p.publicado?'sim':''}">${p.publicado?'No ar':'Rascunho'}</span>
      ${ibtn('pencil','Editar',`psEditarPub('${p.id}')`,'sm')}
      <button class="btn ${p.publicado?'ghost':'solid'} mini" onclick="psPublicar('${p.id}',${!p.publicado})">
        ${p.publicado?'Despublicar':'Publicar'}</button>
      ${ibtn('trash','Excluir',`psExcluirPub('${p.id}')`,'sm perigo')}
    </div>`; }).join('') || '<div class="empty">Nenhuma publicação criada.<br>Comece pelo <b>edital</b>.</div>'}`;
}
function psEditarPub(id){
  const p = id ? PS.pubs.find(x=>x.id===id) : null;
  abreModal(`
    <h3>${p?'Editar publicação':'Nova publicação'}</h3>
    <div class="fld" style="margin-top:12px"><label>Tipo</label>
      <select id="ps-pb-tipo">${Object.entries(PS_TIPO_PUB).map(([vl,l])=>
        `<option value="${vl}" ${p?.tipo===vl?'selected':''}>${l}</option>`).join('')}</select></div>
    <div class="fld"><label>Título</label><input id="ps-pb-titulo" value="${esc(p?.titulo||'')}" placeholder="Ex.: Edital nº 01/2026, Processo Seletivo"></div>
    <div class="fld"><label>Texto</label><textarea id="ps-pb-corpo" style="min-height:130px" placeholder="Texto exibido no site (opcional para resultados: a lista é automática).">${esc(p?.corpo||'')}</textarea></div>
    <div class="fld"><label>Link do documento (PDF do edital etc.)</label><input id="ps-pb-anexo" value="${esc(p?.url_anexo||'')}" placeholder="https://…"></div>
    <p class="small dim">Para tipos de resultado, a lista de nomes é montada a partir do status dos candidatos. Faça as movimentações antes de publicar.</p>
    <div class="acts" style="justify-content:flex-end">
      <button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="psSalvarPub(${p?`'${p.id}'`:'null'})">${ic('check')} Salvar</button>
    </div>`, 'largo');
}
async function psSalvarPub(id){
  const linha = { tipo:$('#ps-pb-tipo').value, titulo:$('#ps-pb-titulo').value.trim(),
    corpo:$('#ps-pb-corpo').value.trim()||null, url_anexo:$('#ps-pb-anexo').value.trim()||null };
  if(!linha.titulo){ toast('Dê um título à publicação.', true); return; }
  try{
    const q = id ? sb.from('ps_publicacoes').update(linha).eq('id', id)
                 : sb.from('ps_publicacoes').insert({...linha, edicao_id:PS.ed.id, criado_por:quemSouEu()});
    const {error} = await q;
    if(error) throw error;
    toast('Publicação salva.'); fechaModal();
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao salvar publicação'); }
}
async function psPublicar(id, publicar){
  const p = PS.pubs.find(x=>x.id===id);
  const setPub = PS_SETS[p.tipo];
  const qtd = setPub ? PS.candidatos.filter(c=>setPub.includes(c.status)).length : null;
  if(publicar && !await confirma(`Publicar "<b>${esc(p.titulo)}</b>"?<br><span class="small muted">
    Ela aparece imediatamente no site${qtd!=null?` com <b>${qtd}</b> nome(s) na lista, e libera essa fase do resultado para os candidatos`:''}.</span>`,'Publicar')) return;
  try{
    const {error} = await sb.from('ps_publicacoes')
      .update({publicado:publicar, publicado_em: publicar?new Date().toISOString():null}).eq('id', id);
    if(error) throw error;
    toast(publicar?'Publicado no site.':'Removido do site.');
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao publicar'); }
}
async function psExcluirPub(id){
  if(!await confirma('Excluir esta publicação?','Excluir')) return;
  try{
    const {error} = await sb.from('ps_publicacoes').delete().eq('id', id);
    if(error) throw error;
    toast('Publicação excluída.');
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao excluir'); }
}

/* ============================================================
   CONFIGURAÇÕES — a edição, o cronograma e o comitê
   ============================================================ */
function psConfig(){
  const e = PS.ed;
  $('#sel-corpo').innerHTML = `
  <div class="card" style="margin-bottom:16px">
    <h3 style="margin-bottom:14px">Edição</h3>
    <div class="form-grid">
      <div class="fld full"><label>Nome</label><input id="ps-ed-nome" value="${esc(e.nome)}"></div>
      <div class="fld full"><label>Descrição (aparece no site)</label><textarea id="ps-ed-desc" rows="3">${esc(e.descricao||'')}</textarea></div>
      <div class="fld"><label>Início das inscrições</label><input id="ps-ed-ini" type="date" value="${e.inscricoes_inicio||''}"></div>
      <div class="fld"><label>Fim das inscrições</label><input id="ps-ed-fim" type="date" value="${e.inscricoes_fim||''}"></div>
      <div class="fld"><label>Status</label><select id="ps-ed-status">
        ${['rascunho','publicada','encerrada'].map(s=>`<option ${e.status===s?'selected':''}>${s}</option>`).join('')}</select></div>
      <div class="fld"><label>URL do edital (PDF)</label><input id="ps-ed-edital" value="${esc(e.edital_url||'')}" placeholder="https://…"></div>
      <div class="fld full"><label>Áreas do formulário (separadas por vírgula)</label>
        <input id="ps-ed-areas" value="${esc((e.areas||[]).join(', '))}"></div>
    </div>
    <p class="small dim" style="margin-bottom:14px">O site mostra a edição <b>publicada</b> mais recente. "Rascunho" fica invisível ao público; "encerrada" tira a edição do ar.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn solid" onclick="psSalvarEdicao()">${ic('check')} Salvar edição</button>
      <button class="btn ghost" onclick="psNovaEdicao()">${ic('plus')} Nova edição</button>
    </div>
  </div>
  <div class="card" style="margin-bottom:16px">
    <h3 style="margin-bottom:12px">Cronograma público</h3>
    <div class="wrap"><table class="tabela trabalho"><thead><tr><th>Ordem</th><th>Marco</th><th>Período</th><th>Fase</th><th></th></tr></thead><tbody>
      ${PS.etapas.map(t=>`<tr>
        <td class="reg">${t.ordem}</td><td><span class="nome">${esc(t.titulo)}</span></td>
        <td class="small">${fmtD(t.data_inicio)}${t.data_fim&&t.data_fim!==t.data_inicio?' a '+fmtD(t.data_fim):''}</td>
        <td><span class="chip mini">${esc(t.fase)}</span></td>
        <td style="text-align:right;white-space:nowrap">
          ${ibtn('pencil','Editar',`psEditarEtapa('${t.id}')`,'sm')}
          ${ibtn('trash','Excluir',`psExcluirEtapa('${t.id}')`,'sm perigo')}</td>
      </tr>`).join('') || '<tr><td colspan="5"><div class="empty">Nenhum marco cadastrado.</div></td></tr>'}
    </tbody></table></div>
    <div style="margin-top:12px"><button class="btn ghost" onclick="psEditarEtapa()">${ic('plus')} Adicionar marco</button></div>
  </div>
  <div class="card">
    <h3>Comitê de Seleção ${dica('Acessa este módulo quem está num grupo com o papel Seleção (e nos grupos abaixo dele). Admin, Depto. de Pessoal e liderança também acessam. O papel de cada grupo é definido em Administração › Grupos.')}</h3>
    ${psComiteHTML()}
  </div>`;
}
/* O comitê vem dos grupos (2.18.0). As contas com o papel "selecao"
   gravado nelas ainda valem nesta versão (legado): admin as tira daqui. */
function psComiteHTML(){
  const admin = souAdmin();
  const grupos = gruposComPapel('selecao');
  const pessoas = [...new Map(grupos.flatMap(g => membrosDoGrupo(g.nome).map(m => [m.registro, { m, via:g.nome }]))).values()]
    .sort((a, b) => a.m.nome.localeCompare(b.m.nome, 'pt-BR'));
  const legado = (PS.perfis || []).filter(p => p.papel === 'selecao');
  return `${grupos.length ? '' : `<div class="empty">Nenhum grupo com o papel Seleção.${admin ? ' <a href="#/pessoas/grupos" style="text-decoration:underline">Definir em Grupos</a>' : ''}</div>`}
    ${pessoas.map(({ m, via }) => `<div class="ps-linha">
        ${avatarFoto(m, 28, 10)}
        <span style="flex:1"><b>${esc(m.nome)}</b> <span class="dim small">via ${esc(via)}</span></span></div>`).join('')}
    ${grupos.length && !pessoas.length ? '<div class="empty">Ninguém nos grupos com o papel Seleção.</div>' : ''}
    ${legado.length ? `<h4 style="margin:16px 0 8px">Papel na conta (legado) ${dica('Contas com o papel Seleção gravado na própria conta, de antes dos papéis por grupo. Valem até a próxima versão; o caminho é incluir a pessoa num grupo com o papel.')}</h4>
      ${legado.map(p => `<div class="ps-linha">
        ${avatarFoto({ nome:p.nome || p.email }, 28, 10)}
        <span style="flex:1"><b>${esc(p.nome || p.email)}</b> <span class="dim small">${esc(p.email)}</span></span>
        ${admin ? ibtn('x', 'Tirar o papel da conta', `psTirarAcesso('${p.id}')`, 'sm') : ''}</div>`).join('')}` : ''}`;
}
async function psSalvarEdicao(){
  const linha = { nome:$('#ps-ed-nome').value.trim(), descricao:$('#ps-ed-desc').value.trim()||null,
    inscricoes_inicio:$('#ps-ed-ini').value, inscricoes_fim:$('#ps-ed-fim').value,
    status:$('#ps-ed-status').value, edital_url:$('#ps-ed-edital').value.trim()||null,
    areas: $('#ps-ed-areas').value.split(',').map(s=>s.trim()).filter(Boolean) };
  if(!linha.nome||!linha.inscricoes_inicio||!linha.inscricoes_fim){ toast('Preencha nome e período de inscrições.', true); return; }
  try{
    const {error} = await sb.from('ps_edicoes').update(linha).eq('id', PS.ed.id);
    if(error) throw error;
    toast('Edição salva.');
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao salvar edição'); }
}
function psNovaEdicao(){
  abreModal(`<h3>Nova edição</h3>
    <div class="fld" style="margin-top:12px"><label>Nome</label><input id="ps-ne-nome" placeholder="Processo Seletivo 2027"></div>
    <div class="fld"><label>Identificador (slug)</label><input id="ps-ne-slug" placeholder="ps-2027"></div>
    <div class="form-grid">
      <div class="fld"><label>Início das inscrições</label><input id="ps-ne-ini" type="date"></div>
      <div class="fld"><label>Fim das inscrições</label><input id="ps-ne-fim" type="date"></div>
    </div>
    <p class="small dim">A edição nasce como <b>rascunho</b>. Publique-a nas configurações quando estiver pronta.</p>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="psCriarEdicao()">${ic('check')} Criar</button></div>`, 'largo');
}
async function psCriarEdicao(){
  const nome=$('#ps-ne-nome').value.trim(), slug=$('#ps-ne-slug').value.trim().toLowerCase();
  const ini=$('#ps-ne-ini').value, fim=$('#ps-ne-fim').value;
  if(!nome||!slug||!ini||!fim){ toast('Preencha todos os campos.', true); return; }
  try{
    const {data, error} = await sb.from('ps_edicoes')
      .insert({nome, slug, inscricoes_inicio:ini, inscricoes_fim:fim, areas:PS.ed?.areas||[]})
      .select().single();
    if(error) throw error;
    toast('Edição criada.'); fechaModal();
    PS.ed = data; PS.pronto=false;
    if(route().sub === 'config') desenhaSelecao(); else psTab('config');
  }catch(e){ falha(e,'Falha ao criar edição'); }
}
function psEditarEtapa(id){
  const t = id ? PS.etapas.find(x=>x.id===id) : null;
  abreModal(`<h3>${t?'Editar marco':'Novo marco do cronograma'}</h3>
    <div class="fld" style="margin-top:12px"><label>Título</label><input id="ps-et-titulo" value="${esc(t?.titulo||'')}"></div>
    <div class="form-grid">
      <div class="fld"><label>Data de início</label><input id="ps-et-ini" type="date" value="${t?.data_inicio||''}"></div>
      <div class="fld"><label>Data de fim (opcional)</label><input id="ps-et-fim" type="date" value="${t?.data_fim||''}"></div>
      <div class="fld"><label>Fase</label><select id="ps-et-fase">
        ${PS_FASES_ETAPA.map(f=>`<option ${t?.fase===f?'selected':''}>${f}</option>`).join('')}</select></div>
      <div class="fld"><label>Ordem</label><input id="ps-et-ordem" type="number" value="${t?.ordem??(Math.max(0,...PS.etapas.map(x=>x.ordem))+10)}"></div>
    </div>
    <div class="fld"><label>Descrição (opcional, aparece no site)</label><textarea id="ps-et-desc" rows="3">${esc(t?.descricao||'')}</textarea></div>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="psSalvarEtapa(${t?`'${t.id}'`:'null'})">${ic('check')} Salvar</button></div>`, 'largo');
}
async function psSalvarEtapa(id){
  const linha = { titulo:$('#ps-et-titulo').value.trim(), data_inicio:$('#ps-et-ini').value,
    data_fim:$('#ps-et-fim').value||null, fase:$('#ps-et-fase').value,
    ordem:parseInt($('#ps-et-ordem').value,10)||100, descricao:$('#ps-et-desc').value.trim()||null };
  if(!linha.titulo||!linha.data_inicio){ toast('Preencha título e data.', true); return; }
  try{
    const q = id ? sb.from('ps_etapas').update(linha).eq('id', id)
                 : sb.from('ps_etapas').insert({...linha, edicao_id:PS.ed.id});
    const {error} = await q;
    if(error) throw error;
    toast('Cronograma atualizado.'); fechaModal();
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao salvar marco'); }
}
async function psExcluirEtapa(id){
  if(!await confirma('Excluir este marco do cronograma?','Excluir')) return;
  try{
    const {error} = await sb.from('ps_etapas').delete().eq('id', id);
    if(error) throw error;
    toast('Marco excluído.');
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao excluir'); }
}
async function psTirarAcesso(uid){
  if(!await confirma('Tirar o papel Seleção da conta? A pessoa continua no comitê se estiver num grupo com o papel.','Tirar')) return;
  try{
    const {error} = await sb.from('perfis').update({papel:'leitura'}).eq('id', uid);
    if(error) throw error;
    toast('Papel retirado da conta.');
    PS.pronto=false; desenhaSelecao();
  }catch(e){ falha(e,'Falha ao remover'); }
}

/* A busca global acha candidato por nome, protocolo ou curso — depois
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
