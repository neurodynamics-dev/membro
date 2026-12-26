/* ============================================================
   MÓDULO: OBJETIVOS, o planejamento estratégico da equipe
   Uma árvore de objetivos (estratégico, tático, operacional) em duas
   vistas. O mapa se arrasta e se amplia: os estratégicos em cima e,
   abaixo de cada objetivo aberto, os desdobramentos dele, ligados por
   fios. A lista responde "o que está atrasado?" e é a de quem usa o
   celular. O que se abre no mapa fica aberto, neste navegador.

   Rotas:
     #/projetos/objetivos            o primeiro estratégico em foco
     #/projetos/objetivos/<codigo>   um objetivo (OE1, OT1.2): abre o
                       caminho até ele e o põe no centro. O endereço firma
                       no código em foco, para o link copiado abrir o
                       mesmo lugar. #/okrs/... continua valendo.

   Todos veem. Criar e excluir: admin e pessoal. Editar e mudar a
   situação: admin, pessoal e os responsáveis do objetivo. A regra de
   verdade é a RLS de okr_objetivos (migração soma_v08_okrs.sql).

   Depende da casca para: sb, $, esc, norm, state, toast, falha,
   abreModal, fechaModal, fmtD, fmtDT, podeGerir, avatarFoto, quemSouEu,
   marcados, route, registrarBusca, filtrarSimples, carregarOKRsDoMenu.
   ============================================================ */

const OKR_NIVEL = {estrategico:'Objetivo estratégico', tatico:'Objetivo tático', operacional:'Objetivo operacional'};
const OKR_SUBNIVEL = {estrategico:'tatico', tatico:'operacional', operacional:'operacional'};
const OKR_PREFIXO = {estrategico:'OE', tatico:'OT', operacional:'OP'};
const OKR_STATUS = { 'Não iniciado':'aberto', 'Em andamento':'andamento', 'Em risco':'espera', 'Concluído':'aprovado', 'Cancelado':'cancelado' };
/* a família de cada eixo; eixo novo, escrito à mão, fica sem cor */
const OKR_EIXOS = { 'Tecnologia':'ion', 'Científico':'iris', 'Gestão':'glia', 'Prospecção':'lumen', 'Parcerias':'nexo', 'Formação':'dendrito' };
const okrHref = o => '#/projetos/objetivos/' + encodeURIComponent(o.codigo);
const OKR = { pronto:false, erro:null, itens:[], foco:null, visao:null };

const okrPorId = (id)=> OKR.itens.find(o=>o.id===id);
const okrPorCodigo = (c)=> OKR.itens.find(o=>norm(o.codigo)===norm(c));
const okrOrdena = (a,b)=> (a.ordem-b.ordem) || String(a.codigo).localeCompare(String(b.codigo),'pt-BR',{numeric:true});
const okrFilhos = (id)=> OKR.itens.filter(o=>o.pai_id===id).sort(okrOrdena);
const okrRaizes = ()=> OKR.itens.filter(o=>!o.pai_id || !okrPorId(o.pai_id)).sort(okrOrdena);
const okrPill = st => UI.estado(OKR_STATUS[st] || 'rascunho', st || 'Sem situação');
const okrEixo = e => e ? `<span class="okr-eixo${OKR_EIXOS[e] ? ' tom-' + OKR_EIXOS[e] : ''}">${esc(e)}</span>` : '';
const okrTrimestre = d => d ? `${Math.ceil(parseInt(String(d).slice(5, 7), 10) / 3)}º trimestre` : '';
const okrBarra = (pr, texto) => `<span class="okr-prog"><span class="trilho" aria-hidden="true"><i style="width:${pr.pct}%"></i></span><span class="pc">${texto}</span></span>`;

function okrPodeEditar(o){
  if(podeGerir()) return true;
  const reg = state.perfil?.registro;
  return reg!=null && (o.responsaveis||[]).includes(reg);
}
function okrCadeia(o){ // ancestrais, do topo até o pai imediato (com proteção contra ciclos)
  const cadeia=[], vistos=new Set([o.id]);
  let p = o.pai_id ? okrPorId(o.pai_id) : null;
  while(p && !vistos.has(p.id) && cadeia.length<10){ cadeia.unshift(p); vistos.add(p.id); p = p.pai_id ? okrPorId(p.pai_id) : null; }
  return cadeia;
}
function okrFolhas(id, vistos){ // objetivos "ponta" (sem desdobramento) abaixo de id
  vistos = vistos||new Set(); if(vistos.has(id)) return []; vistos.add(id);
  const fs = okrFilhos(id);
  if(!fs.length){ const o = okrPorId(id); return o?[o]:[]; }
  return fs.flatMap(f=>okrFolhas(f.id, vistos));
}
function okrDescendentes(id, vistos){
  vistos = vistos||new Set();
  return okrFilhos(id).flatMap(f=> vistos.has(f.id) ? [] : (vistos.add(f.id), [f, ...okrDescendentes(f.id, vistos)]));
}
function okrProgresso(o){ // % de folhas concluídas no desdobramento (canceladas ficam de fora)
  if(!okrFilhos(o.id).length) return null;
  const folhas = okrFolhas(o.id).filter(x=>x.status!=='Cancelado');
  if(!folhas.length) return null;
  const done = folhas.filter(x=>x.status==='Concluído').length;
  return {pct:Math.round(done/folhas.length*100), done, total:folhas.length};
}
const okrFechado = o => o.status === 'Concluído' || o.status === 'Cancelado';
function okrPrazoInfo(o){
  if(!o.prazo) return { txt:'Sem prazo', cls:'off' };
  const rot = fmtD(o.prazo);
  if(okrFechado(o)) return { txt:rot, cls:'off' };
  const hj = new Date(); hj.setHours(12,0,0,0);
  const dias = Math.round((new Date(o.prazo+'T12:00') - hj)/864e5), d = n => `${n} ${n === 1 ? 'dia' : 'dias'}`;
  if(dias<0)   return { txt:`${rot}, atrasado há ${d(-dias)}`, cls:'bad' };
  if(dias===0) return { txt:`${rot}, vence hoje`, cls:'warn' };
  return { txt:`${rot}, ${dias === 1 ? 'falta' : 'faltam'} ${d(dias)}`, cls:dias <= 14 ? 'warn' : 'ok' };
}
function okrResps(o){ return (o.responsaveis||[]).map(r=>state.membros.find(m=>m.registro===r)||{registro:r, nome:'Reg. '+r}); }
function okrRespAvatares(o){
  const ms = okrResps(o);
  if(!ms.length) return '<span class="pj-nada">Sem responsável</span>';
  return `<span class="okr-resps" title="${esc(ms.map(m=>m.nome).join(', '))}"><span class="sr">${esc(ms.map(m => m.nome).join(', '))}</span>${ms.slice(0,5).map(m=>avatarFoto(m, 24, 9)).join('')}${ms.length>5?`<span class="n">+${ms.length-5}</span>`:''}</span>`;
}

async function okrCarregar(){
  const {data, error} = await sb.from('okr_objetivos').select('*').order('ordem').order('codigo');
  if(error) throw error;
  OKR.itens = data||[]; OKR.pronto = true; OKR.erro = null;
}

/* ============================================================
   ROTA
   ============================================================ */
const okrVisao = () => OKR.visao ||= (() => { try { return localStorage.getItem('nd.okr.visao'); } catch(e){ return null; } })() || (innerWidth <= 700 ? 'lista' : 'mapa');
function okrTopo(){
  const abertos = OKR.itens.filter(o => !okrFechado(o)), atraso = abertos.filter(o => okrPrazoInfo(o).cls === 'bad').length, risco = abertos.filter(o => o.status === 'Em risco').length;
  const guia = !OKR.itens.length ? '' : [`${abertos.length} em aberto.`, atraso ? `${atraso} com o prazo vencido.` : 'Nenhum com o prazo vencido.', risco ? `${risco} em risco.` : ''].filter(Boolean).join(' ');
  return UI.cab({ titulo:'Objetivos', guia,
    acoes:podeGerir() ? [`<button type="button" class="btn solid" onclick="modalOKREditar(null,null)">${UI.ic('mais')}Novo objetivo</button>`] : [] });
}
async function pageOkrs(sub){
  if(!OKR.pronto){
    $('#main').innerHTML = `<div id="okr-topo">${UI.cab({ titulo:'Objetivos' })}</div><div class="n-superficie">${UI.esqueleto(4)}</div>`;
    try{ await okrCarregar(); }
    catch(e){
      OKR.erro = e;
      $('#main').innerHTML = UI.cab({ titulo:'Objetivos' }) + UI.nota('erro', `Os objetivos não abriram. ${/okr_objetivos/.test(e.message || '') ? 'Falta aplicar no banco a migração db/aplicadas/soma_v08_okrs.sql.' : esc(e.message)}
        <button type="button" class="btn ghost mini" onclick="pageOkrs()">Tentar de novo</button>`);
      return;
    }
  }
  if(!OKR.itens.length){
    $('#main').innerHTML = okrTopo() + `<div class="n-superficie">${UI.vazio({ titulo:'Nenhum objetivo.' })}</div>`;
    return;
  }
  const alvo = sub && okrPorCodigo(decodeURIComponent(sub));
  if(alvo) OKR.foco = alvo.id;
  if(!OKR.foco || !okrPorId(OKR.foco)) OKR.foco = (okrRaizes()[0]||OKR.itens[0]).id;
  /* o endereço diz qual objetivo está em foco (replaceState não dispara
     hashchange; o roteador remarca o menu depois de desenhar) */
  const aqui = okrHref(okrPorId(OKR.foco));
  if(location.hash !== aqui) history.replaceState(null, '', location.pathname + location.search + aqui);
  /* o caminho até o foco fica aberto; o que já estava aberto continua */
  okrCadeia(okrPorId(OKR.foco)).forEach(o => OKR.abertos.add(o.id));
  if(sub && alvo) OKR.abertos.add(alvo.id);
  okrGuardarAbertos();
  if(!$('#okr-vista')) $('#main').innerHTML = `<div id="okr-topo"></div><div id="okr-ver"></div><div id="okr-vista"></div>`;
  $('#okr-topo').innerHTML = okrTopo();
  $('#okr-ver').innerHTML = UI.recorte([['mapa', 'Mapa'], ['lista', 'Lista']], okrVisao(), 'okrVer', 'Como ver os objetivos');
  if(okrVisao() === 'lista') return okrLista();
  const jaTinha = !!$('#okr-tela');
  if(!jaTinha){
    $('#okr-vista').innerHTML = `<div class="okr-tela" id="okr-tela" tabindex="0" role="group" aria-label="Mapa dos objetivos. Arraste ou use as setas para mover. Use a roda do mouse, ou as teclas mais e menos, para ampliar.">
        <div class="okr-mundo" id="okr-mundo"></div>
        <div class="okr-ferr okr-ferr-busca n-busca">${UI.ic('buscar')}<input id="okr-q" type="search" placeholder="Buscar objetivo" aria-label="Buscar objetivo" autocomplete="off" oninput="okrBuscar(this.value)">
          <div id="okr-achados"></div></div>
        <div class="okr-ferr okr-ferr-zoom" role="group" aria-label="Zoom">
          <button type="button" class="n-bic" aria-label="Menos zoom" data-dica="Menos zoom" onclick="okrZoom(1/1.2)">${UI.ic('menos')}</button>
          <button type="button" class="okr-pct" id="okr-pct" data-dica="Tamanho real" onclick="okrZoom(null)">100%</button>
          <button type="button" class="n-bic" aria-label="Mais zoom" data-dica="Mais zoom" onclick="okrZoom(1.2)">${UI.ic('mais')}</button>
          <button type="button" class="n-bic" aria-label="Enquadrar tudo" data-dica="Enquadrar tudo" onclick="okrEnquadrar(true)">${UI.ic('enquadrar')}</button>
          <button type="button" class="btn mini" onclick="okrRecolherTudo()">Recolher tudo</button>
        </div>
      </div>`;
    okrLigarTela();
  }
  okrDesenharTela();
  if(!OKR.vista || !jaTinha && !alvo) okrEnquadrar(false);
  if(alvo || jaTinha) okrCentrar(OKR.foco, jaTinha);
}
function okrVer(v){
  OKR.visao = v; try { localStorage.setItem('nd.okr.visao', v); } catch(e){}
  $('#okr-vista').innerHTML = ''; pageOkrs(route().sub);
  $('#okr-ver [aria-pressed="true"]')?.focus();
}
/* a mesma árvore em linhas: abre o detalhe, filtra por situação e prazo */
function okrLista(){
  const resp = o => okrResps(o).map(m => m.nome).join(', '), prazo = o => okrFechado(o) ? 'fechado' : !o.prazo ? 'sem' : okrPrazoInfo(o).cls === 'bad' ? 'vencido' : 'dia';
  $('#okr-vista').innerHTML = UI.tabela({ id:'okrs', rotulo:'Objetivos', linhas:[...OKR.itens].sort(okrOrdena), chave:o => o.id, pai:o => o.pai_id, conta:['objetivo', 'objetivos'],
    abrir:o => modalOKRDetalhe(o.id), atual:o => o.id === OKR.foco, apagada:o => o.status === 'Cancelado', csv:'objetivos.csv',
    acoes:o => podeGerir() ? [{ texto:'Desdobrar', icone:'mais', fazer:() => modalOKREditar(null, o.id) }] : [],
    busca:{ exemplo:'Código, título ou pessoa', texto:o => `${o.codigo} ${o.titulo} ${o.eixo || ''} ${resp(o)}` },
    filtros:[{ chave:'status', nome:'Situação', opcoes:Object.keys(OKR_STATUS), valor:o => o.status },
      { chave:'prazo', nome:'Prazo', opcoes:[['vencido', 'Vencido'], ['dia', 'Em dia'], ['sem', 'Sem prazo']], valor:prazo }],
    colunas:[
      { chave:'titulo', nome:'Objetivo', cel:'nome', ordena:false, valor:o => `${o.codigo} ${o.titulo}`, html:o => `<span class="okr-linha"><b>${esc(o.titulo)}</b><small><span class="okr-cod">${esc(o.codigo)}</span>${okrEixo(o.eixo)}</small></span>` },
      { chave:'status', nome:'Situação', ordena:false, valor:o => o.status, html:o => okrPill(o.status) },
      { chave:'prazo', nome:'Prazo', ordena:false, valor:o => o.prazo || '', html:o => { const z = okrPrazoInfo(o); return `<span class="okr-prazo ${z.cls}">${esc(z.txt)}</span>`; } },
      { chave:'resp', nome:'Responsáveis', ordena:false, valor:resp, html:okrRespAvatares },
      { chave:'feito', nome:'Desdobramentos concluídos', ordena:false, cel:'rot', valor:o => { const p = okrProgresso(o); return p ? `${p.done} de ${p.total}` : ''; },
        html:o => { const p = okrProgresso(o); return p ? okrBarra(p, `${p.done} de ${p.total}`) : '<span class="pj-nada">Sem desdobramento</span>'; } }],
    vazio:{ titulo:'Nenhum objetivo.' } });
}
/* Focar é navegar: o objetivo ganha endereço e o voltar do navegador volta. */
function focarOKR(id){
  const o = okrPorId(id); if(!o) return;
  location.hash = okrHref(o);
}
/* compatibilidade: quem ainda chama desenhaOKR redesenha a tela */
function desenhaOKR(){ okrRedesenhar(); }
/* depois de gravar: o cabeçalho conta de novo e a vista atual se refaz */
function okrRedesenhar(){
  if($('#okr-topo')) $('#okr-topo').innerHTML = okrTopo();
  if(okrVisao() === 'lista'){ if($('#okr-vista')) okrLista(); } else okrDesenharTela();
}

/* ============================================================
   O MAPA, quase infinito. Cada
   estratégico no topo; abrir um objetivo mostra os desdobramentos dele
   embaixo, ligados por fios, e o que se abriu fica aberto. Arrastar o
   fundo move; a roda do mouse (e o pinçar) dá zoom onde o cursor está;
   Shift e a roda, ou o trackpad de lado, movem.

   O cartão tem a largura fixa e a altura do texto: o título aparece
   inteiro (2.17.0). Cada nível do desenho fica com a altura do maior
   cartão dele, para os fios e o organograma continuarem retos; OKR_H é
   só o mínimo.
   ============================================================ */
const OKR_W = 320, OKR_H = 172, OKR_GX = 28, OKR_GY = 76;
OKR.abertos = new Set((() => { try { return JSON.parse(localStorage.getItem('nd.okr.abertos') || '[]'); } catch(e){ return []; } })());
OKR.vista = null;           /* { x, y, k }: o deslocamento e o zoom */
OKR.pos = {};               /* id → { x, y, h, nivel } no mundo */
function okrGuardarAbertos(){ try { localStorage.setItem('nd.okr.abertos', JSON.stringify([...OKR.abertos])); } catch(e){} }

/* a disposição: cada nó ocupa a largura da sua subárvore aberta, e o pai
   fica centrado sobre os filhos (o desenho de um organograma) */
function okrLayout(){
  const pos = {}, larg = {};
  const filhosAbertos = o => OKR.abertos.has(o.id) ? okrFilhos(o.id) : [];
  const medir = (o, vistos) => {
    if(vistos.has(o.id)) return larg[o.id] = OKR_W; vistos.add(o.id);
    const fs = filhosAbertos(o);
    const soma = fs.reduce((t, f) => t + medir(f, vistos), 0) + Math.max(0, fs.length - 1) * OKR_GX;
    return larg[o.id] = Math.max(OKR_W, soma);
  };
  const por = (o, x0, nivel, vistos) => {
    if(vistos.has(o.id)) return; vistos.add(o.id);
    const w = larg[o.id];
    /* o y sai depois de medir os cartões (okrDesenharTela) */
    pos[o.id] = { x: x0 + (w - OKR_W) / 2, y: nivel * (OKR_H + OKR_GY), h: OKR_H, nivel };
    let x = x0;
    const fs = filhosAbertos(o);
    const soma = fs.reduce((t, f) => t + larg[f.id], 0) + Math.max(0, fs.length - 1) * OKR_GX;
    x += (w - soma) / 2;
    fs.forEach(f => { por(f, x, nivel + 1, vistos); x += larg[f.id] + OKR_GX; });
  };
  const raizes = okrRaizes(), m = new Set();
  raizes.forEach(r => medir(r, m));
  let x = 0; const v = new Set();
  raizes.forEach(r => { por(r, x, 0, v); x += larg[r.id] + OKR_GX * 2; });
  return pos;
}
function okrNo(o){
  const pr = okrProgresso(o), pz = okrPrazoInfo(o), nf = okrFilhos(o.id).length, ab = OKR.abertos.has(o.id);
  return `<div class="okr-no n-${esc(o.nivel)}${o.id === OKR.foco ? ' foco' : ''}${ab && nf ? ' aberto' : ''}" data-id="${o.id}"
      style="left:${OKR.pos[o.id].x}px;top:${OKR.pos[o.id].y}px">
    <div class="ln1"><span class="okr-cod">${esc(o.codigo)}</span>${okrEixo(o.eixo)}${okrPill(o.status)}</div>
    <button type="button" class="nm" onclick="modalOKRDetalhe('${o.id}')">${esc(o.titulo)}</button>
    <div class="mt"><span class="okr-prazo ${pz.cls}">${esc(pz.txt)}</span>${(o.responsaveis || []).length ? okrRespAvatares(o) : ''}</div>
    ${pr ? okrBarra(pr, `${pr.done} de ${pr.total}`) : ''}
    <div class="pe">
      ${nf ? `<button type="button" class="btn mini okr-abre" onclick="okrAlternar('${o.id}')" aria-expanded="${ab}">${UI.ic('chevron')}${ab ? 'Recolher' : `${nf} ${nf === 1 ? 'desdobramento' : 'desdobramentos'}`}</button>`
        : '<span class="okr-folha">Sem desdobramento</span>'}
      ${podeGerir() ? `<button type="button" class="n-bic p" aria-label="Desdobrar" data-dica="Desdobrar" onclick="modalOKREditar(null,'${o.id}')">${UI.ic('mais')}</button>` : ''}
    </div>
  </div>`;
}
function okrDesenharTela(){
  const mundo = $('#okr-mundo'); if(!mundo) return;
  OKR.pos = okrLayout();
  const ids = Object.keys(OKR.pos);
  mundo.innerHTML = `<svg class="okr-fios" aria-hidden="true"></svg>${ids.map(id => okrNo(okrPorId(id))).join('')}`;
  /* mede cada cartão com o texto inteiro; cada nível fica com a altura do
     maior cartão dele, e os níveis se empilham com o vão entre eles */
  const nos = [...mundo.querySelectorAll('.okr-no')];
  const linha = [];
  nos.forEach(el => { const p = OKR.pos[el.dataset.id]; linha[p.nivel] = Math.max(linha[p.nivel] || OKR_H, el.offsetHeight || 0); });
  const topo = [];
  linha.reduce((y, h, n) => { topo[n] = y; return y + (h || OKR_H) + OKR_GY; }, 0);
  nos.forEach(el => {
    const p = OKR.pos[el.dataset.id];
    p.y = topo[p.nivel]; p.h = linha[p.nivel] || OKR_H;
    el.style.top = p.y + 'px'; el.style.height = p.h + 'px';
  });
  const fios = ids.map(id => {
    const o = okrPorId(id), pai = o.pai_id && OKR.pos[o.pai_id];
    if(!pai) return '';
    const a = { x: pai.x + OKR_W / 2, y: pai.y + pai.h }, b = { x: OKR.pos[id].x + OKR_W / 2, y: OKR.pos[id].y };
    const my = b.y - OKR_GY / 2, r = Math.min(10, Math.abs(b.x - a.x) / 2);
    const d = Math.abs(b.x - a.x) < 1 ? `M${a.x},${a.y} V${b.y}`
      : `M${a.x},${a.y} V${my - r} Q${a.x},${my} ${a.x + Math.sign(b.x - a.x) * r},${my} H${b.x - Math.sign(b.x - a.x) * r} Q${b.x},${my} ${b.x},${my + r} V${b.y}`;
    return `<path d="${d}"/>`;
  }).join('');
  const maxX = Math.max(...ids.map(id => OKR.pos[id].x)) + OKR_W, maxY = Math.max(...ids.map(id => OKR.pos[id].y + OKR.pos[id].h));
  const svg = mundo.querySelector('.okr-fios');
  svg.setAttribute('width', maxX + 40); svg.setAttribute('height', maxY + 40);
  svg.innerHTML = fios;
  okrAplicarVista();
}
function okrAlternar(id){
  const antes = OKR.pos[id] && { ...OKR.pos[id] };
  if(OKR.abertos.has(id)){
    OKR.abertos.delete(id);
    okrDescendentes(id).forEach(d => OKR.abertos.delete(d.id));   /* recolher recolhe o que está embaixo */
  } else OKR.abertos.add(id);
  okrGuardarAbertos();
  okrDesenharTela();
  /* o objetivo clicado não sai do lugar na tela */
  const depois = OKR.pos[id];
  if(antes && depois && OKR.vista){ OKR.vista.x -= (depois.x - antes.x) * OKR.vista.k; OKR.vista.y -= (depois.y - antes.y) * OKR.vista.k; okrAplicarVista(); }
}
function okrRecolherTudo(){ OKR.abertos.clear(); okrGuardarAbertos(); okrDesenharTela(); okrEnquadrar(true); }

/* ---------- a vista: deslocar e dar zoom ---------- */
function okrAplicarVista(animar){
  const m = $('#okr-mundo'), v = OKR.vista; if(!m || !v) return;
  m.classList.toggle('anima', !!animar);
  m.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
  const pc = $('#okr-pct'); if(pc) pc.textContent = Math.round(v.k * 100) + '%';
  if(animar) setTimeout(() => m.classList.remove('anima'), 320);
}
function okrZoom(f, cx, cy){
  const t = $('#okr-tela'); if(!t || !OKR.vista) return;
  const r = t.getBoundingClientRect(), v = OKR.vista;
  const k = f == null ? 1 : Math.min(2, Math.max(.2, v.k * f));
  const px = cx ?? r.width / 2, py = cy ?? r.height / 2;
  v.x = px - (px - v.x) * (k / v.k); v.y = py - (py - v.y) * (k / v.k); v.k = k;
  okrAplicarVista(cx == null);
}
function okrEnquadrar(animar){
  const t = $('#okr-tela'); if(!t) return;
  const ids = Object.keys(OKR.pos); if(!ids.length) return;
  const r = t.getBoundingClientRect(), pad = 40;
  const minX = Math.min(...ids.map(id => OKR.pos[id].x)), minY = Math.min(...ids.map(id => OKR.pos[id].y));
  const maxX = Math.max(...ids.map(id => OKR.pos[id].x)) + OKR_W, maxY = Math.max(...ids.map(id => OKR.pos[id].y + OKR.pos[id].h));
  const k = Math.min(1, Math.max(.2, Math.min((r.width - pad * 2) / (maxX - minX), (r.height - pad * 2 - 50) / (maxY - minY))));
  OKR.vista = { k, x: (r.width - (maxX - minX) * k) / 2 - minX * k, y: pad + 50 - minY * k };
  okrAplicarVista(animar);
}
function okrCentrar(id, animar){
  const t = $('#okr-tela'), p = OKR.pos[id]; if(!t || !p) return;
  const r = t.getBoundingClientRect();
  /* na tela pequena, o objetivo em foco se lê sem ampliar */
  const k = Math.max(innerWidth <= 700 ? .85 : 0, Math.min(1, OKR.vista?.k || 1));
  const fs = OKR.abertos.has(id) ? okrFilhos(id).map(f => OKR.pos[f.id]).filter(Boolean) : [];
  /* o objetivo no terço de cima, com os desdobramentos abaixo dele */
  const cx = fs.length ? (Math.min(p.x, ...fs.map(f => f.x)) + Math.max(p.x, ...fs.map(f => f.x)) + OKR_W) / 2 : p.x + OKR_W / 2;
  /* o pai também à vista, se couber */
  const pai = okrPorId(id)?.pai_id && OKR.pos[okrPorId(id).pai_id];
  const acima = pai && 70 + (pai.h + OKR_GY + p.h) * k <= r.height ? (p.y - pai.y) * k : 0;
  OKR.vista = { k, x: r.width / 2 - cx * k, y: 70 + acima - p.y * k };
  okrAplicarVista(animar);
}
function okrLigarTela(){
  const t = $('#okr-tela'); if(!t) return;
  const toques = new Map(); let arr = null, pinca = null;
  t.addEventListener('pointerdown', e => {
    if(e.target.closest('button, input, a, .okr-ferr')) return;
    t.setPointerCapture(e.pointerId);
    toques.set(e.pointerId, { x:e.clientX, y:e.clientY });
    if(toques.size === 2){
      const [a, b] = [...toques.values()];
      pinca = { d: Math.hypot(a.x - b.x, a.y - b.y), k: OKR.vista.k }; arr = null;
    } else arr = { x:e.clientX, y:e.clientY, vx:OKR.vista.x, vy:OKR.vista.y };
    t.classList.add('arrastando');
  });
  t.addEventListener('pointermove', e => {
    if(!toques.has(e.pointerId)) return;
    toques.set(e.pointerId, { x:e.clientX, y:e.clientY });
    if(pinca && toques.size === 2){
      const [a, b] = [...toques.values()], r = t.getBoundingClientRect();
      okrZoom((pinca.k * Math.hypot(a.x - b.x, a.y - b.y) / pinca.d) / OKR.vista.k, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
    } else if(arr){
      OKR.vista.x = arr.vx + e.clientX - arr.x; OKR.vista.y = arr.vy + e.clientY - arr.y; okrAplicarVista();
    }
  });
  const soltar = e => { toques.delete(e.pointerId); if(toques.size < 2) pinca = null; if(!toques.size){ arr = null; t.classList.remove('arrastando'); } };
  t.addEventListener('pointerup', soltar); t.addEventListener('pointercancel', soltar);
  /* a roda dá zoom onde o cursor está. Shift e a roda movem (o navegador
     manda o Shift como roda de lado); o trackpad de lado também move, e o
     pinçar chega como Ctrl e a roda, com passos miúdos. */
  t.addEventListener('wheel', e => {
    if(e.target.closest('.okr-ferr')) return;
    e.preventDefault();
    const r = t.getBoundingClientRect();
    const passo = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    const dx = e.deltaX * passo, dy = e.deltaY * passo;
    if(e.shiftKey || (!e.ctrlKey && !e.metaKey && Math.abs(dx) > Math.abs(dy))){
      OKR.vista.x -= dx || dy; OKR.vista.y -= dx ? dy : 0; okrAplicarVista(); return;
    }
    const pinca = (e.ctrlKey || e.metaKey) && Math.abs(dy) < 40;
    okrZoom(Math.exp(-Math.max(-240, Math.min(240, dy)) * (pinca ? .012 : .0022)), e.clientX - r.left, e.clientY - r.top);
  }, { passive:false });
  t.addEventListener('keydown', e => {
    if(e.target.closest('input')) return;
    if(e.key === '+' || e.key === '='){ e.preventDefault(); okrZoom(1.2); }
    else if(e.key === '-'){ e.preventDefault(); okrZoom(1/1.2); }
    else if(e.key === '0'){ e.preventDefault(); okrEnquadrar(true); }
    else if(e.key.startsWith('Arrow')){
      e.preventDefault(); const d = 60;
      OKR.vista.x += e.key === 'ArrowLeft' ? d : e.key === 'ArrowRight' ? -d : 0;
      OKR.vista.y += e.key === 'ArrowUp' ? d : e.key === 'ArrowDown' ? -d : 0; okrAplicarVista();
    }
  });
}
function okrBuscar(v){
  const el = $('#okr-achados'); if(!el) return;
  const q = norm(v);
  const achados = q ? OKR.itens.filter(o => norm(o.titulo).includes(q) || norm(o.codigo).includes(q)).slice(0, 7) : [];
  el.innerHTML = achados.length ? `<div class="okr-res">${achados.map(o => `<button type="button" class="op" onclick="okrIrPara('${o.id}')">
      <span class="okr-cod">${esc(o.codigo)}</span><span>${esc(o.titulo)}</span></button>`).join('')}</div>` : q ? '<div class="okr-res"><p class="pj-nada">Nenhum objetivo com esta busca.</p></div>' : '';
}
function okrIrPara(id){ const q = $('#okr-q'); if(q) q.value = ''; okrBuscar(''); focarOKR(id); }

/* ============================================================
   DETALHE E COMENTÁRIOS
   ============================================================ */
function modalOKRDetalhe(id){
  const o = okrPorId(id); if(!o) return;
  const pz = okrPrazoInfo(o), pr = okrProgresso(o), ms = okrResps(o);
  const pai = o.pai_id ? okrPorId(o.pai_id) : null;
  const podeEd = okrPodeEditar(o);
  abreModal(`<h3>${esc(o.titulo)}</h3>
    <p class="okr-det"><span class="okr-cod">${esc(o.codigo)}</span>${okrPill(o.status)}<span>${esc(OKR_NIVEL[o.nivel]||o.nivel)}, ciclo ${esc(o.ano)}</span></p>
    ${pai?`<p>Desdobra <a href="${okrHref(pai)}" onclick="fechaModal()">${esc(pai.codigo)}, ${esc(pai.titulo)}</a>.</p>`:''}
    ${o.descricao?`<p class="okr-desc">${esc(o.descricao)}</p>`:''}
    ${UI.pares([['Eixo', okrEixo(o.eixo)], ['Prazo', `<span class="okr-prazo ${pz.cls}">${esc(pz.txt)}</span>${o.prazo ? ` <span class="pj-nada">${okrTrimestre(o.prazo)}</span>` : ''}`],
      ['Responsáveis', ms.length ? esc(ms.map(m=>m.nome).join(', ')) : '<span class="pj-nada">Ninguém</span>'],
      pr && ['Desdobramentos concluídos', `${pr.done} de ${pr.total} (${pr.pct}%)`], ['Atualizado em', esc(fmtDT(o.atualizado_em))]])}
    ${podeEd?`<div class="fld okr-mover"><span class="rot" id="okr-mv">Mudar a situação</span><div class="chips" role="group" aria-labelledby="okr-mv">
      ${Object.keys(OKR_STATUS).map(s=>`<button type="button" class="chip${o.status===s?' on':''}" aria-pressed="${o.status===s}" onclick="okrMudarStatus('${o.id}','${s}')">${s}</button>`).join('')}
    </div></div>`:''}
    <h4 class="pj-sub">Comentários</h4>
    <div id="okr-coms" aria-live="polite">${UI.esqueleto(2)}</div>
    <div class="okr-novo">${UI.campo({ id:'okr-novo-com', rotulo:'Novo comentário', linhas:3, exemplo:'Andamento, impedimentos e decisões' })}</div>
    <div class="n-acoes">${podeGerir()?`<button type="button" class="btn perigo okr-esq" onclick="okrExcluir('${o.id}')">${UI.ic('excluir')}Excluir</button>`:''}
      <button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button>
      ${podeEd?`<button type="button" class="btn ghost" onclick="modalOKREditar('${o.id}',null)">${UI.ic('editar')}Editar</button>`:''}
      <button type="button" class="btn solid" id="okr-com-btn" onclick="okrComentar('${o.id}')">Comentar</button>
    </div>`, 'largo');
  okrCarregarComentarios(id);
}
async function okrCarregarComentarios(id){
  const el = $('#okr-coms'); if(!el) return;
  try{
    const {data, error} = await sb.from('okr_comentarios').select('*')
      .eq('objetivo_id', id).order('criado_em',{ascending:false});
    if(error) throw error;
    el.innerHTML = (data&&data.length) ? data.map(c=>`<div class="okr-com${c.tipo==='sistema'?' sistema':''}">
        <div class="hd"><b>${esc(c.autor)}</b> ${fmtDT(c.criado_em)}${c.tipo==='sistema'?', registro do SOMA':''}</div>
        <div class="tx">${esc(c.texto)}</div></div>`).join('')
      : '<p class="pj-nada">Nenhum comentário.</p>';
  }catch(e){ el.innerHTML = UI.nota('erro', `Os comentários não abriram: ${esc(e.message)}
    <button type="button" class="btn ghost mini" onclick="okrCarregarComentarios('${id}')">Tentar de novo</button>`); }
}
async function okrComentar(id){
  const campo = $('#okr-novo-com'), bt = $('#okr-com-btn');
  const t = (campo?.value||'').trim();
  UI.erroNoCampo('okr-novo-com', '');
  if(!t) return UI.erroNoCampo('okr-novo-com', 'Escreva o comentário antes de enviar.');
  if(bt) bt.disabled = true;
  try{
    const {error} = await sb.from('okr_comentarios').insert({objetivo_id:id, autor:quemSouEu(),
      registro: state.perfil?.registro||null, texto:t});
    if(error) throw error;
    campo.value='';
    okrCarregarComentarios(id);
  }catch(e){ falha(e,'Erro ao comentar'); }
  finally{ if(bt) bt.disabled = false; }
}
async function okrLogSistema(id, texto){
  try{ await sb.from('okr_comentarios').insert({objetivo_id:id, autor:quemSouEu(),
    registro: state.perfil?.registro||null, tipo:'sistema', texto}); }
  catch(e){ console.error('histórico do OKR', e); }
}
async function okrMudarStatus(id, novo){
  const o = okrPorId(id); if(!o || o.status===novo) return;
  try{
    const {error} = await sb.from('okr_objetivos').update({status:novo}).eq('id', id);
    if(error) throw error;
    await okrLogSistema(id, `Status alterado de "${o.status}" para "${novo}".`);
    await okrCarregar();
    modalOKRDetalhe(id);
    if(route().r==='okrs') okrRedesenhar();
  }catch(e){ falha(e,'Erro ao mudar a situação'); }
}

/* ============================================================
   CRIAR, EDITAR, EXCLUIR
   ============================================================ */
function okrSugereCodigo(pai){
  if(!pai){
    const ns = okrRaizes().map(o=>parseInt(String(o.codigo).replace(/\D+/g,''),10)).filter(n=>!isNaN(n));
    return 'OE' + ((ns.length?Math.max(...ns):0)+1);
  }
  const nivel = OKR_SUBNIVEL[pai.nivel]||'operacional';
  const base = String(pai.codigo).replace(/^[A-Za-z]+/,'');
  const ns = okrFilhos(pai.id).map(o=>parseInt(String(o.codigo).split('.').pop(),10)).filter(n=>!isNaN(n));
  return (OKR_PREFIXO[nivel]||'OKR') + base + '.' + ((ns.length?Math.max(...ns):0)+1);
}
function modalOKREditar(id, paiId){
  const o = id ? okrPorId(id) : null;
  if(id && !o) return;
  if(o && !okrPodeEditar(o)){ toast('Você não tem permissão para editar este objetivo.', true); return; }
  const pai = o ? (o.pai_id?okrPorId(o.pai_id):null) : (paiId?okrPorId(paiId):null);
  const nivel = o ? o.nivel : (pai ? (OKR_SUBNIVEL[pai.nivel]||'operacional') : 'estrategico');
  const eixos = [...new Set([...Object.keys(OKR_EIXOS), ...OKR.itens.map(x=>x.eixo).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const membros = state.membros.filter(m=>['Ativo','Em pausa / avaliação','Sob demanda'].includes(m.status))
    .sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  const sel = o ? (o.responsaveis||[]) : [];
  const ano = o ? o.ano : (pai ? pai.ano : new Date().getFullYear());
  const temFilhos = o ? okrFilhos(o.id).length : 0;
  const voltar = o ? `modalOKRDetalhe('${o.id}')` : 'fechaModal()';
  abreModal(`<h3>${o?'Editar objetivo':pai ? 'Novo desdobramento' : 'Novo objetivo estratégico'}</h3>
    ${pai || o ? `<p>${pai ? `${esc(OKR_NIVEL[nivel]||nivel)}, desdobra ${esc(pai.codigo)}, ${esc(pai.titulo)}.` : esc(OKR_NIVEL[nivel]||nivel) + '.'}</p>` : ''}
    <div class="pj-campos">
      <div class="todo">${UI.campo({ id:'okr-f-titulo', rotulo:'Título', valor:o?.titulo, exemplo:'Finalizar a versão estável do FES-Connect' })}</div>
      ${UI.campo({ id:'okr-f-codigo', rotulo:'Código', valor:o?o.codigo:okrSugereCodigo(pai) })}
      ${UI.campo({ id:'okr-f-status', rotulo:'Situação', valor:o?o.status:'Não iniciado', opcoes:Object.keys(OKR_STATUS) })}
      <div class="todo">${UI.campo({ id:'okr-f-desc', rotulo:'Critério de sucesso', valor:o?.descricao, linhas:3, opcional:true })}</div>
      ${UI.campo({ id:'okr-f-eixo', rotulo:'Eixo', valor:o?.eixo, exemplo:'Tecnologia', opcional:true, extra:{ list:'dl-okr-eixos', autocomplete:'off' } })}
      ${UI.campo({ id:'okr-f-ano', rotulo:'Ano do ciclo', tipo:'number', valor:ano })}
      <div class="todo okr-prazos">${UI.campo({ id:'okr-f-prazo', rotulo:'Prazo', tipo:'date', valor:o?.prazo, opcional:true })}
        <div class="n-acoes" role="group" aria-label="Preencher o prazo">${[1,2,3,4].map((n,i)=>`<button type="button" class="btn ghost mini" onclick="okrPrazoTrim(${i})" aria-label="Fim do ${n}º trimestre">${n}º tri</button>`).join('')}
          ${temFilhos?`<button type="button" class="btn ghost mini" onclick="okrPrazoDosFilhos('${o.id}')" data-dica="O prazo mais distante entre os desdobramentos">Pelos desdobramentos</button>`:''}</div></div>
      <fieldset class="fld todo okr-quem"><legend>Responsáveis</legend>
        <div class="multi">${membros.map(m=>`<label class="check"><input type="checkbox" class="okr-resp" value="${m.registro}"${sel.includes(m.registro)?' checked':''}><span>${esc(m.nome)} <small>${esc(m.cargo||m.departamento||'')}</small></span></label>`).join('')
          || '<p class="pj-nada">Nenhum membro ativo na equipe.</p>'}</div></fieldset>
    </div>
    <datalist id="dl-okr-eixos">${eixos.map(e=>`<option value="${esc(e)}">`).join('')}</datalist>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="${voltar}">Cancelar</button>
      <button type="button" class="btn solid" id="okr-salvar" onclick="okrSalvar(${o?`'${o.id}'`:'null'}, ${pai?`'${pai.id}'`:'null'}, '${nivel}')">${o ? 'Salvar' : 'Criar objetivo'}</button>
    </div>`, 'largo');
}
function okrPrazoTrim(i){
  const ano = parseInt($('#okr-f-ano').value,10) || new Date().getFullYear();
  $('#okr-f-prazo').value = `${ano}-${['03-31','06-30','09-30','12-31'][i]}`;
}
function okrPrazoDosFilhos(id){
  const prazos = okrFilhos(id).filter(f=>f.status!=='Cancelado').map(f=>f.prazo).filter(Boolean).sort();
  if(!prazos.length){ toast('Nenhum desdobramento tem prazo. Escolha a data.', true); return; }
  $('#okr-f-prazo').value = prazos[prazos.length-1];
  toast('Prazo preenchido pelos desdobramentos. Salve para gravar.');
}
async function okrSalvar(id, paiId, nivel){
  const o = id ? okrPorId(id) : null;
  const codigo = $('#okr-f-codigo').value.trim();
  const titulo = $('#okr-f-titulo').value.trim();
  ['okr-f-codigo','okr-f-titulo'].forEach(x => UI.erroNoCampo(x, ''));
  if(!titulo) return UI.erroNoCampo('okr-f-titulo', 'Dê um título ao objetivo.');
  if(!codigo) return UI.erroNoCampo('okr-f-codigo', `Dê um código, como ${okrSugereCodigo(paiId ? okrPorId(paiId) : null)}.`);
  if(OKR.itens.some(x=>norm(x.codigo)===norm(codigo) && x.id!==id)) return UI.erroNoCampo('okr-f-codigo', 'Já existe um objetivo com este código.');
  const dados = {
    codigo, titulo, nivel,
    descricao: $('#okr-f-desc').value.trim()||null,
    eixo: $('#okr-f-eixo').value.trim()||null,
    ano: parseInt($('#okr-f-ano').value,10)||new Date().getFullYear(),
    prazo: $('#okr-f-prazo').value||null,
    status: $('#okr-f-status').value,
    responsaveis: marcados('okr-resp').map(v=>parseInt(v,10))
  };
  const bt = $('#okr-salvar'); if(bt) bt.disabled = true;
  try{
    if(o){
      const {error} = await sb.from('okr_objetivos').update(dados).eq('id', o.id);
      if(error) throw error;
      if((o.prazo||null)!==(dados.prazo||null))
        await okrLogSistema(o.id, `Prazo alterado de ${o.prazo?fmtD(o.prazo):'sem prazo'} para ${dados.prazo?fmtD(dados.prazo):'sem prazo'}.`);
      if(o.status!==dados.status)
        await okrLogSistema(o.id, `Status alterado de "${o.status}" para "${dados.status}".`);
      toast('Objetivo salvo.');
    }else{
      const irmaos = paiId ? okrFilhos(paiId) : okrRaizes();
      dados.pai_id = paiId||null;
      dados.ordem = irmaos.length ? Math.max(...irmaos.map(f=>f.ordem||0))+10 : 10;
      const {data:novo, error} = await sb.from('okr_objetivos').insert(dados).select('id').single();
      if(error) throw error;
      OKR.foco = novo?.id || OKR.foco;
      toast('Objetivo criado.');
    }
    fechaModal();
    await okrCarregar();
    /* objetivo estratégico novo ou renomeado muda o menu lateral */
    if(nivel === 'estrategico') carregarOKRsDoMenu();
    if(route().r==='okrs'){
      const f = okrPorId(OKR.foco);
      if(paiId) OKR.abertos.add(paiId);
      if(f && decodeURIComponent(route().sub||'') !== f.codigo){ focarOKR(f.id); if($('#okr-topo')) $('#okr-topo').innerHTML = okrTopo(); } else okrRedesenhar();
    }
  }catch(e){ falha(e,'Erro ao salvar o objetivo'); }
  finally{ if(bt) bt.disabled = false; }
}
async function okrExcluir(id){
  const o = okrPorId(id); if(!o) return;
  const n = okrDescendentes(id).length;
  /* a janela do detalhe fica embaixo da pergunta: desistir volta a ela */
  if(!await NRO.perguntar({ titulo:`Excluir ${o.codigo}?`, texto:`${o.titulo}. ${n ? `${n === 1 ? 'O desdobramento abaixo dele sai' : `Os ${n} desdobramentos abaixo dele saem`} junto. ` : ''}Os comentários também são excluídos. Não é possível desfazer.`, botao:'Excluir objetivo', perigo:true })) return;
  try{
    const {error} = await sb.from('okr_objetivos').delete().eq('id', id);
    if(error) throw error;
    fechaModal();
    OKR.foco = o.pai_id||null;
    await okrCarregar();
    if(!o.pai_id) carregarOKRsDoMenu();
    toast('Objetivo excluído.');
    if(route().r==='okrs'){
      const f = okrPorId(OKR.foco) || okrRaizes()[0];
      if(f) focarOKR(f.id); else pageOkrs(null);
    }
  }catch(e){ falha(e,'Erro ao excluir'); }
}

/* A busca global acha objetivo por código ou título, depois que esta
   tela foi aberta uma vez, como as atividades. */
registrarBusca({
  fonte:'okrs', rotulo:'Objetivos',
  buscar: (t) => filtrarSimples(OKR.itens.map(o => ({
    titulo: o.titulo,
    sub: `${OKR_NIVEL[o.nivel]||o.nivel}, ${o.status}`,
    codigo: o.codigo,
    href: okrHref(o)
  })), t, 6)
});
