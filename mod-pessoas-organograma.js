/* ============================================================
   O ORGANOGRAMA · #/pessoas/organograma[/<registro>]
   Quem responde a quem. À esquerda a árvore, que abre e fecha; à direita
   a pessoa escolhida, com quem está acima, ao lado e abaixo dela. No
   celular é uma coisa de cada vez: a árvore, e a pessoa ao tocar.

   A árvore sai do gestor de cada ficha, só com quem está ativo ou em
   pausa. orgAtivos, orgGestorDe e orgRaiz moram em nucleo/organizacao.js,
   porque o reporte também usa.
   ============================================================ */
const orgo = { abertos:null, busca:'', viu:false };

async function pagePesOrganograma(sub){
  const vez = pes.vez, ativos = orgAtivos(), pedido = +sub || null;
  if (!ativos.length){ $('#main').innerHTML = UI.cab({ titulo:'Organograma' }) + UI.vazio({ titulo:'Ninguém na equipe ainda', texto:'O organograma se monta com o gestor escrito em cada ficha.' }); return; }
  if (pedido && ativos.some(m => m.registro === pedido)) state.orgFoco = pedido;
  if (!ativos.some(m => m.registro === state.orgFoco))
    state.orgFoco = (ativos.find(m => m.registro === pesEu()) || ativos.find(m => [m.email_nro, m.email_pessoal].some(e => e && norm(e) === norm(state.perfil?.email))) || orgRaiz(ativos)).registro;
  orgo.viu = !!pedido; orgo.busca = '';
  if (!orgo.abertos) orgo.abertos = new Set(ativos.filter(m => !orgGestorDe(m, ativos)).map(m => m.registro));
  orgAbrirAte(state.orgFoco, ativos);
  const sem = ativos.filter(m => !m.gestor_registro).length;
  $('#main').innerHTML = UI.cab({ titulo:'Organograma', guia:`${ativos.length} pessoas${sem > 1 && podeQuadro() ? `, ${sem} sem gestor na ficha` : ''}.` })
    + `<div class="n-duas org-lay${orgo.viu ? ' aberto' : ''}" id="org-area"><div class="n-duas-lista"><div class="org-topo"><label class="sr" for="org-q">Buscar no organograma</label><input id="org-q" type="search" placeholder="Buscar por nome ou cargo" autocomplete="off" oninput="orgBuscar(this.value)" onkeydown="orgBuscaTecla(event)"></div>
      <nav id="org-arv" aria-label="Árvore da equipe"></nav></div><div class="n-duas-detalhe" id="org-det" tabindex="-1"></div></div>`;
  desenhaOrg();
  await pesAgora(); if (pesAqui(vez) && $('#org-det')) orgDetalhe();
}
function orgCadeia(m, ativos){
  const c = [], vistos = new Set([m.registro]);
  for (let g = orgGestorDe(m, ativos); g && !vistos.has(g.registro); g = orgGestorDe(g, ativos)){ c.unshift(g); vistos.add(g.registro); }
  return c;
}
const orgAbrirAte = (reg, ativos) => { const m = ativos.find(x => x.registro === reg); if (m) orgCadeia(m, ativos).forEach(g => orgo.abertos.add(g.registro)); };
/* de fora (a ficha, o menu, um teste): põe a pessoa em foco e mostra */
function focarOrg(reg){
  state.orgFoco = reg; orgo.viu = true;
  if (!$('#org-det')){ location.hash = '#/pessoas/organograma/' + reg; return; }
  orgAbrirAte(reg, orgAtivos());
  history.replaceState(null, '', location.pathname + location.search + '#/pessoas/organograma/' + reg);
  $('#org-area').classList.add('aberto'); desenhaOrg();
  if (matchMedia('(max-width:1080px)').matches){ $('#org-det').focus({ preventScroll:true }); window.scrollTo({ top:0, behavior:'instant' }); }
}
function orgVoltar(){ orgo.viu = false; $('#org-area').classList.remove('aberto'); history.replaceState(null, '', location.pathname + location.search + '#/pessoas/organograma'); $('#org-arv [aria-current]')?.focus(); }

/* ---------- a árvore ---------- */
function desenhaOrg(){
  const ativos = orgAtivos(), q = norm(orgo.busca), por = new Map();
  if (!ativos.some(m => m.registro === state.orgFoco)) state.orgFoco = orgRaiz(ativos).registro;
  ativos.forEach(m => { const g = orgGestorDe(m, ativos)?.registro ?? 0; por.has(g) ? por.get(g).push(m) : por.set(g, [m]); });
  por.forEach(l => l.sort((a, b) => (por.get(b.registro)?.length ? 1 : 0) - (por.get(a.registro)?.length ? 1 : 0) || pesPorNome(a, b)));
  const casa = m => !q || norm(m.nome).includes(q) || norm(m.cargo).includes(q), algum = (m, v = new Set()) => casa(m) || (!v.has(m.registro) && (por.get(m.registro) || []).some(x => algum(x, new Set(v).add(m.registro))));
  const no = (m, v) => {
    if (v.has(m.registro) || (q && !algum(m))) return '';
    const f = por.get(m.registro) || [], aberto = q ? f.some(x => algum(x)) : orgo.abertos.has(m.registro), v2 = new Set(v).add(m.registro);
    return `<li><div class="org-no">${f.length ? `<button type="button" class="org-abre" tabindex="-1" aria-expanded="${aberto}" aria-label="${aberto ? 'Fechar' : 'Abrir'} a equipe de ${esc(m.nome)}" onclick="orgAlternar(${m.registro})">${UI.ic('direita', 'p')}</button>` : '<span class="org-abre" aria-hidden="true"></span>'}
      <button type="button" class="org-p" data-ramo="${f.length ? m.registro : ''}"${m.registro === state.orgFoco ? ' aria-current="true"' : ''} onclick="focarOrg(${m.registro})">${pesRetrato(m)}<span><b>${esc(m.nome)}${ehTrainee(m) ? '<span class="sr">, trainee</span>' : ''}</b><small>${esc(m.cargo || 'Sem cargo')}${m.status !== 'Ativo' ? ', em pausa' : ''}</small></span>${f.length ? `<span class="n" aria-label="lidera ${f.length}">${f.length}</span>` : ''}</button></div>${f.length && aberto ? `<ul>${f.map(x => no(x, v2)).join('')}</ul>` : ''}</li>`;
  };
  /* quem ficou num círculo de gestores não tem raiz: aparece no fim, para alguém arrumar a ficha */
  const vistos = new Set(), anda = m => { if (vistos.has(m.registro)) return; vistos.add(m.registro); (por.get(m.registro) || []).forEach(anda); };
  (por.get(0) || []).forEach(anda); const soltos = ativos.filter(m => !vistos.has(m.registro));
  const html = [...(por.get(0) || []), ...soltos.slice(0, 1)].map(m => no(m, new Set())).join('');
  $('#org-arv').innerHTML = html ? `<ul class="org-arv">${html}</ul>` : '<p class="pes-nada">Ninguém com este nome ou cargo.</p>';
  $('#org-arv').onkeydown = ev => pesTeclas(ev, orgAlternar);
  orgDetalhe();
}
function orgAlternar(reg){ const t = document.activeElement?.closest('#org-arv') && document.activeElement.dataset.ramo; orgo.abertos.has(+reg) ? orgo.abertos.delete(+reg) : orgo.abertos.add(+reg); desenhaOrg(); if (t) $(`#org-arv [data-ramo="${t}"]`)?.focus(); }
function orgBuscar(v){ orgo.busca = v; desenhaOrg(); }
/* Enter na busca abre a primeira pessoa que casa */
function orgBuscaTecla(ev){
  if (ev.key === 'ArrowDown'){ ev.preventDefault(); $('#org-arv .org-p')?.focus(); }
  if (ev.key !== 'Enter' || !orgo.busca.trim()) return;
  const q = norm(orgo.busca), l = orgAtivos().filter(m => norm(m.nome).includes(q)).sort((a, b) => norm(b.nome).startsWith(q) - norm(a.nome).startsWith(q) || pesPorNome(a, b));
  if (l[0]){ orgo.busca = ev.target.value = ''; focarOrg(l[0].registro); }
}

/* ---------- a pessoa em foco ---------- */
function orgDetalhe(){
  const ativos = orgAtivos(), m = ativos.find(x => x.registro === state.orgFoco), el = $('#org-det'); if (!m || !el) return;
  const cad = orgCadeia(m, ativos), chefe = cad.at(-1), onde = pesOndeHtml(m);
  const colegas = ativos.filter(x => x.registro !== m.registro && (chefe ? x.gestor_registro === chefe.registro : !orgGestorDe(x, ativos))).sort(pesPorNome), lid = ativos.filter(x => x.gestor_registro === m.registro).sort(pesPorNome);
  const gente = l => `<ul class="org-gente">${l.map(x => `<li><button type="button" class="org-p" onclick="focarOrg(${x.registro})">${pesRetrato(x)}<span><b>${esc(x.nome)}</b><small>${esc(x.cargo || 'Sem cargo')}</small></span></button></li>`).join('')}</ul>`;
  el.innerHTML = `<button type="button" class="btn ghost mini org-volta" onclick="orgVoltar()">${UI.ic('voltar')}Ver a árvore</button>
    ${cad.length ? `<ol class="org-cadeia" aria-label="Acima de ${esc(m.nome)}">${cad.map(g => `<li><button type="button" onclick="focarOrg(${g.registro})">${esc(pesCurto(g))}</button>${UI.ic('direita')}</li>`).join('')}<li aria-current="true">${esc(primeiroNome(m.nome))}</li></ol>` : ''}
    <div class="org-foco"><span class="fic-foto">${pesRetrato(m, 'gg')}${podeFotoDe(m.registro) ? `<button type="button" class="fic-camera" onclick="modalFoto(${m.registro})" aria-label="${m.foto_url ? 'Trocar a foto' : 'Enviar foto'}">${UI.ic('camera')}</button>` : ''}</span>
      <div><h2>${esc(m.nome)}</h2><p>${esc([m.cargo || 'Sem cargo', m.departamento].filter(Boolean).join(', '))}</p><div class="fic-hoje">${onde}${m.status !== 'Ativo' ? pesEstado(m) : ''}${pesTrainee(m)}${m.email_nro ? `<a class="pes-ln" href="mailto:${esc(m.email_nro)}">${esc(m.email_nro)}</a>` : ''}</div></div>
      ${projetosETrabalhosHTML(m)}<div class="n-acoes"><a class="btn solid" href="${pesHref(m)}">Abrir a ficha</a></div></div>
    ${lid.length ? `<section class="org-parte"><h3>Responde a ${esc(primeiroNome(m.nome))} <span>${lid.length}</span></h3>${gente(lid)}</section>` : ''}
    ${colegas.length ? `<section class="org-parte"><h3>${chefe ? `Também responde a ${esc(primeiroNome(chefe.nome))}` : 'Também sem gestor na ficha'} <span>${colegas.length}</span></h3>${gente(colegas)}</section>` : ''}`;
}
