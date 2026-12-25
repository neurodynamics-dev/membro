/* ============================================================
   ORGANIZAÇÃO — Org Explorer (mesma lógica do SOMA · Gestão)
   ============================================================ */
function orgAtivos(){ return state.membros.filter(m=>m.status==='Ativo' || m.status==='Em pausa / avaliação'); }
function orgGestorDe(m, ativos){ return (m.gestor_registro && ativos.find(x=>x.registro===m.gestor_registro)) || null; }
function orgRaiz(ativos){
  const raizes = ativos.filter(m=>!orgGestorDe(m, ativos));
  const nsub = r => ativos.filter(m=>m.gestor_registro===r).length;
  return (raizes.length?raizes:ativos).slice().sort((a,b)=>nsub(b.registro)-nsub(a.registro))[0];
}
/* Equipe é um espaço só: o organograma é de todo mundo, o quadro e as
   fichas são de quem tem papel. Um objeto, um lugar — antes isto eram
   duas telas, em dois apps, sobre os mesmos dados. */
async function pageEquipe(sub){
  /* 2.19.2: o feed e as newsletters foram para Serviços; o endereço antigo (e o dos cartões já criados) continua valendo */
  if(sub==='reporte'||sub==='apontamento'||sub==='feed'||sub==='newsletter'){
    const resto = location.hash.split('/').slice(3).join('/');
    history.replaceState(null, '', location.pathname + '#/servicos/' + (sub === 'apontamento' ? 'reporte' : sub) + (resto ? '/' + resto : ''));
    return render(route());
  }
  /* a presença no LABBIO (o check-in, o ranking, o status do dia e a
     folha de check-in) mora em mod-presenca desde a revisão 28 */
  if (sub === 'presenca'){
    $('#main').innerHTML = `<div class="carregando"><span class="spin"></span> Carregando…</div>`;
    try { await carregarModulo('presenca'); }
    catch(e){ $('#main').innerHTML = cabecalho({ titulo:'Não carregou', lead:`${esc(e.message)}` }); return; }
    return pagePresenca();
  }
  const doModulo = sub === 'quadro' || /^\d+$/.test(sub || '');
  if (doModulo){
    if (!podeQuadro()){
      history.replaceState(null,'',location.pathname+'#/equipe'); return pageEquipe(null);
    }
    $('#main').innerHTML = `<div class="carregando"><span class="spin"></span> Carregando…</div>`;
    try { await carregarModulo('gestao'); }
    catch(e){
      $('#main').innerHTML = cabecalho({ titulo:'Não carregou', lead:`Esta parte não pôde ser carregada (${esc(e.message)}). Recarregue a página.` });
      return;
    }
    return sub === 'quadro' ? pageQuadro(null) : pageQuadro(sub);
  }
  pageOrganizacao();
}
/* As seções de Equipe: o mesmo SectionNav em todas as telas do espaço.
   Newsletters são de quem lidera um grupo, não papel de gestão. */
function abasEquipe(atual){
  const abas = [['', 'Organograma']];
  if (podeQuadro()) abas.push(['quadro', 'Quadro de pessoal']);
  abas.push(['presenca', 'Presença']);
  return navNivel1(abas.map(([s, l]) => [s, l, '#/equipe' + (s ? '/' + s : '')]), atual, 'Equipe');
}

function pageOrganizacao(){
  const ativos = orgAtivos();
  $('#main').innerHTML = `${cabecalho({ espaco:'Equipe', titulo:'Organograma', secoes:abasEquipe('') })}
    <div id="org-area"></div>`;
  if (!ativos.length){ $('#org-area').innerHTML = '<div class="empty">Nenhum membro ativo cadastrado.</div>'; return; }
  if (!state.orgFoco || !ativos.some(m=>m.registro===state.orgFoco)){
    const eu = (state.perfil.registro && ativos.find(m=>m.registro===state.perfil.registro))
      || ativos.find(m=>[m.email_nro,m.email_pessoal].some(e=>e && norm(e)===norm(state.perfil.email)));
    state.orgFoco = (eu || orgRaiz(ativos)).registro;
  }
  desenhaOrg('');
}
function focarOrg(reg){ state.orgFoco = reg; desenhaOrg(''); }
function cartaoOrg(m, ativos){
  const lidera = ativos.filter(x=>x.gestor_registro===m.registro).length;
  return `<button class="org-card" onclick="focarOrg(${m.registro})" title="${esc(m.nome)}">
    ${avatarFoto(m, 38, 12)}
    <span class="tx"><span class="nm-linha"><span class="nm">${esc(m.nome)}</span>${pontoTrainee(m)}</span>
    <span class="cg">${esc(m.cargo||'—')}${lidera?`, lidera ${lidera}`:''}${m.status!=='Ativo'?', em pausa':''}</span></span></button>`;
}
function desenhaOrg(filtro){
  const ativos = orgAtivos();
  const foco = ativos.find(m=>m.registro===state.orgFoco);
  if (!foco){ state.orgFoco=null; pageOrganizacao(); return; }
  const cadeia = []; const vistos = new Set([foco.registro]);
  let g = orgGestorDe(foco, ativos);
  while (g && !vistos.has(g.registro) && cadeia.length<12){ cadeia.unshift(g); vistos.add(g.registro); g = orgGestorDe(g, ativos); }
  const gestorImediato = cadeia.length ? cadeia[cadeia.length-1] : null;
  const colegas = ativos.filter(m=> m.registro!==foco.registro &&
      (gestorImediato ? m.gestor_registro===gestorImediato.registro : !orgGestorDe(m, ativos)))
    .sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  const sub = ativos.filter(m=>m.gestor_registro===foco.registro)
    .sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  const q = norm(filtro);
  const achados = q ? ativos.filter(m=>norm(m.nome).includes(q) && m.registro!==foco.registro).slice(0,6) : [];
  $('#org-area').innerHTML = `
    <div class="org-busca">
      <input id="org-q" placeholder="Buscar por nome…" value="${esc(filtro)}" oninput="desenhaOrg(this.value)">
      ${achados.length?`<div class="org-res">${achados.map(m=>`<div class="op" onclick="focarOrg(${m.registro})">
        ${avatarFoto(m, 26, 10)}
        <span>${esc(m.nome)} <span style="color:var(--dim);font-size:12px">(${esc(m.cargo||'')})</span></span></div>`).join('')}</div>`:''}
    </div>
    <div class="org-chain">
      ${cadeia.map(m=>cartaoOrg(m, ativos)+'<span class="org-link"></span>').join('')}
      <div class="org-card org-focus" style="cursor:default">
        <span class="ficha-foto">${avatarFoto(foco, 54, 16)}${podeFotoDe(foco.registro) ? `<button class="foto-bt"
          onclick="modalFoto(${foco.registro})" title="${foco.foto_url ? 'Trocar a foto' : 'Enviar foto'}"
          aria-label="${foco.foto_url ? 'Trocar a foto' : 'Enviar foto'}">${ic('camera')}</button>` : ''}</span>
        <span class="tx" style="flex:1;white-space:normal">
          <span class="nm-linha"><span class="nm" style="font-size:15px;white-space:normal">${esc(foco.nome)}</span>${pontoTrainee(foco)}</span>
          <span class="cg" style="white-space:normal">${esc(foco.cargo||'—')}${foco.departamento?', '+esc(foco.departamento):''}</span>
          <span class="small" style="display:block;margin-top:3px">${esc(foco.email_nro||foco.email_pessoal||'')}</span>
          ${projetosETrabalhosHTML(foco)}
        </span>
        <span class="pill"><span class="dt" style="background:${foco.status==='Ativo'?'var(--ok)':'var(--warn)'}"></span>${esc(foco.status)}</span>
        ${podeQuadro() ? `<a class="btn ghost" style="height:34px;padding:0 14px;font-size:12.5px"
          href="#/equipe/${foco.registro}">Abrir ficha</a>` : ''}
      </div>
    </div>
    <div class="org-bottom">
      <div class="org-sec"><h4>Colegas de equipe (${colegas.length})</h4>
        ${colegas.length? colegas.map(m=>cartaoOrg(m, ativos)).join('') : '<div class="empty">Sem colegas com o mesmo gestor.</div>'}</div>
      <div class="org-sec"><h4>Liderados diretos (${sub.length})</h4>
        ${sub.length? sub.map(m=>cartaoOrg(m, ativos)).join('') : '<div class="empty">Sem liderados diretos.</div>'}</div>
    </div>`;
  if (q){ const inp = document.getElementById('org-q');
    if (inp){ inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
}

/* O ícone de documento: os Serviços e os treinamentos usam. */
const IC_DOC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>';

