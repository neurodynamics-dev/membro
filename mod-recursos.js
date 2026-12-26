/* ============================================================
   MÓDULO · BIBLIOTECA (2.19.2)
   A Biblioteca, o catálogo colaborativo de ferramentas da equipe: softwares, repositórios,
   serviços, benefícios de estudante e a gravação de microcontroladores.
   Qualquer membro adiciona itens, edita, avalia (1 a 5 estrelas) e comenta; só a
   gestão marca "NRO Standard". O banco é db/2.19.2_recursos.sql.

     #/biblioteca                galeria, com os filtros na lateral
     #/biblioteca/novo           adicionar (basta o endereço, o nome e o que faz)
     #/biblioteca/<slug>         a página do item
     #/biblioteca/<slug>/editar  editar

   Depende da casca para: sb, $, esc, state, toast, fmtD, fmtDT, e da
   biblioteca (UI) para cabeçalho, seções, campos, filtros e vazios.
   Os nomes daqui começam com rcs (nenhum outro módulo usa).
   ============================================================ */

const RCS_TIPOS = [['software', 'Software'], ['extensao', 'Extensão'], ['repositorio', 'Repositório'], ['servico', 'Serviço'], ['base', 'Base de pesquisa'], ['beneficio', 'Benefício'], ['referencia', 'Referência']];
const RCS_ACESSO = [['gratis', 'Gratuito'], ['freemium', 'Plano gratuito'], ['pago', 'Pago'], ['estudante', 'Grátis para estudantes'], ['labbio', 'Licença NRO/LABBIO']];
const RCS_PLATS = ['Windows', 'macOS', 'Linux', 'Web', 'VS Code', 'Chrome', 'Firefox', 'Edge', 'Safari', 'Android', 'iOS'];
const RCS_ORDENS = [['destaque', 'Em destaque'], ['nome', 'Nome'], ['nota', 'Melhor avaliados'], ['comentarios', 'Mais comentados'], ['recentes', 'Mais recentes']];
const RCS_ESTRELA = 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z';
const rcsRot = (lista, k) => (lista.find(([v]) => v === k) || [, k])[1];
const rcsFiltroVazio = () => ({ q:'', tipo:[], acesso:[], plat:[], tags:[], status:'ativo', padrao:false, nota:0, ordem:'destaque' });
const rcsM = { lista:null, gestao:false, f:rcsFiltroVazio(), tagQ:'', tagsTodas:false, painel:false, item:null, form:null };

const rcsNorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const rcsHost = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch(e){ return ''; } };
/* a logo: a que foi informada, o avatar do dono (GitHub) ou o ícone do site */
function rcsLogoDe(url){
  try {
    const u = new URL(url), h = u.hostname.replace(/^www\./, '');
    if (h === 'github.com'){ const dono = u.pathname.split('/')[1]; if (dono) return `https://github.com/${encodeURIComponent(dono)}.png?size=96`; }
    return h ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=128` : '';
  } catch(e){ return ''; }
}
/* o publicador sugerido pelo endereço: o dono no GitHub, ou o nome do site */
function rcsPublicadorDe(url){
  try {
    const u = new URL(url), h = u.hostname.replace(/^www\./, '');
    if (h === 'github.com') return u.pathname.split('/')[1] || '';
    const p = h.split('.'); const nome = p.length > 2 && /^(co|com|org|gov|edu)$/.test(p[p.length - 2]) ? p[p.length - 3] : p[Math.max(0, p.length - 2)];
    return nome ? nome[0].toUpperCase() + nome.slice(1) : '';
  } catch(e){ return ''; }
}
const rcsIni = nome => String(nome || '?').trim().split(/[\s\-_.]+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';
function rcsLogo(r, px){
  const src = r.logo_url || rcsLogoDe(r.url);
  return `<span class="rcs-logo" style="--px:${px}px" data-ini="${esc(rcsIni(r.nome))}" aria-hidden="true">${src
    ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
}
const rcsNum = n => Number(n).toLocaleString('pt-BR', { minimumFractionDigits:1, maximumFractionDigits:1 });
/* as estrelas: média em cinco estrelas preenchidas por partes, mais o texto */
function rcsEstrelas(media, n, { texto = true } = {}){
  const m = Number(media) || 0, pct = Math.round(m / 5 * 100);
  if (!n) return `<span class="rcs-est vazia" role="img" aria-label="Sem avaliações"><svg class="rcs-est-um" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="${RCS_ESTRELA}"/></svg><span class="rcs-est-tx">?</span></span>`;
  const cinco = `<span class="rcs-cinco" aria-hidden="true">${Array.from({ length:5 }, () => `<svg width="14" height="14" viewBox="0 0 24 24"><path d="${RCS_ESTRELA}"/></svg>`).join('')}</span>`;
  const rot = `Nota ${rcsNum(m)} de 5, ${n} ${n === 1 ? 'avaliação' : 'avaliações'}`;
  return `<span class="rcs-est" role="img" aria-label="${rot}"><span class="rcs-est-f"><span class="rcs-est-base">${cinco}</span><span class="rcs-est-cheia" style="width:${pct}%">${cinco}</span></span>${texto
    ? `<span class="rcs-est-tx"><b>${rcsNum(m)}</b> (${n})</span>` : ''}</span>`;
}
/* o texto das instruções: passos numerados, listas com "-", `código` e endereços; uma linha só de código vira bloco com Copiar */
function rcsTexto(t){
  const inline = s => String(s).split(/(`[^`]+`)/).map(seg => /^`[^`]+`$/.test(seg) ? `<code>${esc(seg.slice(1, -1))}</code>`
    : esc(seg).replace(/(https?:\/\/[^\s<]+[^\s<.,;:)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')).join('');
  let html = '', lista = null;
  const fecha = () => { if (lista){ html += `</${lista}>`; lista = null; } };
  for (const bruta of String(t || '').replace(/\r/g, '').split('\n')){
    const l = bruta.trim();
    if (!l){ fecha(); continue; }
    let m;
    if ((m = /^`([^`]+)`$/.exec(l))){ fecha(); html += `<div class="rcs-cod"><code>${esc(m[1])}</code><button type="button" class="btn ghost mini" data-rcs-copiar="${esc(m[1])}" aria-label="Copiar comando">${UI.ic('copiar')}<span>Copiar</span></button></div>`; }
    else if ((m = /^\d+[.)]\s+(.*)$/.exec(l))){ if (lista !== 'ol'){ fecha(); html += '<ol>'; lista = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = /^[-*]\s+(.*)$/.exec(l))){ if (lista !== 'ul'){ fecha(); html += '<ul>'; lista = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
    else { fecha(); html += `<p>${inline(l)}</p>`; }
  }
  fecha(); return html;
}

/* ---------------- a rota ---------------- */
async function pageRecursos(sub, sub2){
  if (!sub) return rcsGaleria();
  if (sub === 'novo') return rcsFormulario(null);
  return sub2 === 'editar' ? rcsFormulario(sub) : rcsPagina(sub);
}
async function rcsCarregar(forcar){
  if (rcsM.lista && !forcar) return true;
  const { data, error } = await sb.rpc('recursos_listar');
  if (error || data?.status !== 'ok') return false;
  rcsM.lista = data.recursos || []; rcsM.gestao = !!data.gestao; return true;
}

/* ============================================================
   A GALERIA
   ============================================================ */
function rcsPassa(r, f, ign){
  if (ign !== 'q' && f.q){
    const hay = rcsNorm([r.nome, r.publicador, r.funcao, (r.tags || []).join(' ')].join(' '));
    if (!rcsNorm(f.q).split(/\s+/).filter(Boolean).every(w => hay.includes(w))) return false;
  }
  if (ign !== 'status' && f.status !== 'todos' && r.status !== f.status) return false;
  if (ign !== 'padrao' && f.padrao && !r.padrao_nro) return false;
  if (ign !== 'tipo' && f.tipo.length && !f.tipo.includes(r.tipo)) return false;
  if (ign !== 'acesso' && f.acesso.length && !f.acesso.some(a => (r.acesso || []).includes(a))) return false;
  if (ign !== 'plat' && f.plat.length && !f.plat.some(a => (r.plataformas || []).includes(a))) return false;
  if (ign !== 'tags' && f.tags.length && !f.tags.every(t => (r.tags || []).includes(t))) return false;
  if (ign !== 'nota' && f.nota && !(Number(r.media || 0) >= f.nota)) return false;
  return true;
}
function rcsOrdenar(lista, ordem){
  const nome = (a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity:'base' });
  const l = lista.slice();
  if (ordem === 'nome') return l.sort(nome);
  if (ordem === 'nota') return l.sort((a, b) => (Number(b.media) || 0) - (Number(a.media) || 0) || b.avaliacoes - a.avaliacoes || nome(a, b));
  if (ordem === 'comentarios') return l.sort((a, b) => b.comentarios - a.comentarios || nome(a, b));
  if (ordem === 'recentes') return l.sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)) || nome(a, b));
  return l.sort((a, b) => (b.padrao_nro - a.padrao_nro) || (Number(b.media) || 0) * Math.min(b.avaliacoes, 3) - (Number(a.media) || 0) * Math.min(a.avaliacoes, 3) || nome(a, b));
}
const rcsErro = (texto, acao) => UI.nota('erro', `<p>${esc(texto)}</p><p><button type="button" class="btn ghost mini" onclick="${esc(acao)}">Tentar de novo</button></p>`);
async function rcsGaleria(){
  $('#main').innerHTML = UI.cab({ titulo:'Biblioteca' }) + UI.esqueleto(6);
  if (!await rcsCarregar(true)){
    $('#main').innerHTML = UI.cab({ titulo:'Biblioteca' }) + rcsErro('A Biblioteca não carregou.', 'rcsGaleria()');
    return;
  }
  /* uma superfície só: a barra em cima; embaixo, os itens e, ao lado, os filtros (no celular, atrás do botão) */
  $('#main').innerHTML = UI.cab({ titulo:'Biblioteca', acoes:[`<a class="btn solid" href="#/biblioteca/novo" id="rcs-novo">${UI.ic('mais')}Adicionar item</a>`] }) + `
    <div class="n-superficie">
      <div class="n-barra rcs-barra"><div class="n-busca">${UI.ic('buscar')}<input id="rcs-q" type="search" placeholder="Nome, tag ou função" aria-label="Buscar na Biblioteca" autocomplete="off" value="${esc(rcsM.f.q)}"></div>
        <button type="button" class="btn ghost rcs-abre" id="rcs-abre" aria-expanded="${rcsM.painel}" aria-controls="rcs-filtros">${UI.ic('filtrar')}Filtros <span id="rcs-nf"></span></button>
        ${UI.filtro({ id:'rcs-ordem', nome:'Ordem', opcoes:RCS_ORDENS, valor:rcsM.f.ordem })}
        <span class="rcs-total" id="rcs-total" aria-live="polite"></span></div>
      <div class="rcs-layout">
        <section class="rcs-corpo" aria-label="Itens da Biblioteca"><div class="rcs-grade" id="rcs-grade"></div></section>
        <aside class="rcs-filtros${rcsM.painel ? ' aberto' : ''}" id="rcs-filtros" aria-label="Filtros da Biblioteca"><div id="rcs-fac"></div></aside>
      </div>
    </div>`;
  $('#rcs-q').addEventListener('input', e => { rcsM.f.q = e.target.value; rcsAtualizar(false); });
  $('#rcs-ordem').addEventListener('change', e => { rcsM.f.ordem = e.target.value; rcsAtualizar(false); });
  $('#rcs-abre').addEventListener('click', e => { rcsM.painel = !rcsM.painel; $('#rcs-filtros').classList.toggle('aberto', rcsM.painel); e.currentTarget.setAttribute('aria-expanded', String(rcsM.painel)); });
  $('#rcs-filtros').addEventListener('change', rcsAoMarcar);
  $('#rcs-filtros').addEventListener('input', e => { if (e.target.id === 'rcs-tag-q'){ rcsM.tagQ = e.target.value; rcsAtualizar(true, 'rcs-tag-q'); } });
  $('#rcs-filtros').addEventListener('click', e => {
    const b = e.target.closest('[data-rcs]'); if (!b) return;
    if (b.dataset.rcs === 'limpar'){ const { ordem, q } = rcsM.f; rcsM.f = { ...rcsFiltroVazio(), ordem, q }; rcsM.tagQ = ''; rcsAtualizar(true); }
    else if (b.dataset.rcs === 'mais-tags'){ rcsM.tagsTodas = !rcsM.tagsTodas; rcsAtualizar(true, 'rcs-mais-tags'); }
  });
  rcsAtualizar(true);
}
/* uma caixa marcada ou um botão de opção: atualiza o filtro e a galeria */
function rcsAoMarcar(e){
  const c = e.target, g = c.dataset.rcsG; if (!g) return;
  const f = rcsM.f;
  if (g === 'padrao') f.padrao = c.checked;
  else if (g === 'status' || g === 'nota') f[g] = g === 'nota' ? Number(c.value) : c.value;
  else { const v = c.value; f[g] = c.checked ? [...new Set([...f[g], v])] : f[g].filter(x => x !== v); }
  rcsAtualizar(true, c.id);
}
/* do vazio: tira a busca junto com os filtros */
function rcsLimpar(){ rcsM.f = { ...rcsFiltroVazio(), ordem:rcsM.f.ordem }; rcsM.tagQ = ''; const q = $('#rcs-q'); if (q) q.value = ''; rcsAtualizar(true, 'rcs-q'); }
function rcsAtualizar(painel, foco){
  const f = rcsM.f, todos = rcsM.lista;
  const vis = rcsOrdenar(todos.filter(r => rcsPassa(r, f)), f.ordem);
  const grade = $('#rcs-grade'); if (!grade) return;
  $('#rcs-total').innerHTML = `<b>${vis.length}</b> ${vis.length === 1 ? 'item' : 'itens'}`;
  const ativos = f.tipo.length + f.acesso.length + f.plat.length + f.tags.length + (f.padrao ? 1 : 0) + (f.nota ? 1 : 0) + (f.status !== 'ativo' ? 1 : 0);
  $('#rcs-nf').textContent = ativos ? `(${ativos})` : '';
  grade.innerHTML = vis.length ? vis.map(rcsCartao).join('') : `<div class="rcs-vazio">${UI.vazio({ titulo:'Nenhum item com esta busca e estes filtros.', acaoHtml:'<button type="button" class="btn ghost" onclick="rcsLimpar()">Limpar</button>' })}</div>`;
  if (painel) rcsFacetas(foco);
}
const RCS_PADRAO = `<span class="rcs-padrao">${UI.ic('certificado')}NRO Standard</span>`, RCS_INATIVO = '<span class="n-tag rcs-inativo">Inativo</span>';
function rcsCartao(r){
  const marcas = [r.padrao_nro ? RCS_PADRAO : '', r.status === 'inativo' ? RCS_INATIVO : ''].filter(Boolean).join('');
  return `<a class="n-miolo rcs-card${r.status === 'inativo' ? ' inativo' : ''}" href="#/biblioteca/${encodeURIComponent(r.slug)}">
    ${rcsLogo(r, 52)}
    <span class="rcs-nome">${esc(r.nome)}</span>
    <span class="rcs-pub">${esc(r.publicador || rcsHost(r.url))}</span>
    <span class="rcs-meta"><span class="rcs-tipo">${esc(rcsRot(RCS_TIPOS, r.tipo))}</span>${rcsEstrelas(r.media, r.avaliacoes)}</span>
    ${marcas ? `<span class="rcs-marcas">${marcas}</span>` : ''}</a>`;
}
/* os grupos de filtro, com a contagem de cada opção sem contar o próprio grupo */
function rcsFacetas(foco){
  const f = rcsM.f, el = $('#rcs-fac'); if (!el) return;
  const conta = (grupo, valores) => { const base = rcsM.lista.filter(r => rcsPassa(r, f, grupo)); const n = {};
    base.forEach(r => valores(r).forEach(v => { n[v] = (n[v] || 0) + 1; })); return n; };
  const grupo = (g, titulo, ops, n, sel) => `<fieldset class="rcs-grupo"><legend>${titulo}</legend>${ops.map(([v, l]) => `<label class="rcs-op${(n[v] || 0) === 0 && !sel.includes(v) ? ' zero' : ''}">
      <input type="checkbox" id="rcs-${g}-${esc(String(v).replace(/\W/g, '_'))}" data-rcs-g="${g}" value="${esc(v)}"${sel.includes(v) ? ' checked' : ''}><span>${esc(l)}</span><span class="n">${n[v] || 0}</span></label>`).join('')}</fieldset>`;
  const nTipo = conta('tipo', r => [r.tipo]), nAc = conta('acesso', r => r.acesso || []), nPl = conta('plat', r => r.plataformas || []), nTag = conta('tags', r => r.tags || []);
  const plats = [...new Set([...RCS_PLATS, ...rcsM.lista.flatMap(r => r.plataformas || [])])].filter(p => nPl[p] || f.plat.includes(p) || RCS_PLATS.includes(p));
  const tagsOrd = Object.keys(nTag).sort((a, b) => nTag[b] - nTag[a] || a.localeCompare(b, 'pt', { sensitivity:'base' }));
  const buscaTag = rcsNorm(rcsM.tagQ);
  let tags = [...new Set([...f.tags, ...tagsOrd])].filter(t => !buscaTag || rcsNorm(t).includes(buscaTag));
  const total = tags.length; if (!rcsM.tagsTodas && !buscaTag) tags = tags.slice(0, Math.max(14, f.tags.length));
  const nNota = { 3: rcsM.lista.filter(r => rcsPassa(r, f, 'nota') && Number(r.media) >= 3).length, 4: rcsM.lista.filter(r => rcsPassa(r, f, 'nota') && Number(r.media) >= 4).length };
  el.innerHTML = `
    <fieldset class="rcs-grupo"><legend>Situação</legend><div class="rcs-seg" role="radiogroup" aria-label="Situação">${[['ativo', 'Ativos'], ['inativo', 'Inativos'], ['todos', 'Todos']].map(([v, l]) =>
      `<label><input type="radio" name="rcs-status" id="rcs-status-${v}" data-rcs-g="status" value="${v}"${f.status === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div>
      <label class="rcs-op"><input type="checkbox" id="rcs-padrao" data-rcs-g="padrao"${f.padrao ? ' checked' : ''}><span>NRO Standard</span><span class="n">${rcsM.lista.filter(r => r.padrao_nro && rcsPassa(r, f, 'padrao')).length}</span></label></fieldset>
    ${grupo('tipo', 'Tipo', RCS_TIPOS, nTipo, f.tipo)}
    ${grupo('acesso', 'Acesso', RCS_ACESSO, nAc, f.acesso)}
    ${grupo('plat', 'Plataforma', plats.map(p => [p, p]), nPl, f.plat)}
    <fieldset class="rcs-grupo"><legend>Avaliação mínima</legend><div class="rcs-seg" role="radiogroup" aria-label="Avaliação mínima">${[[0, 'Qualquer'], [3, '3 ou mais'], [4, '4 ou mais']].map(([v, l]) =>
      `<label><input type="radio" name="rcs-nota" id="rcs-nota-${v}" data-rcs-g="nota" value="${v}"${f.nota === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
    <fieldset class="rcs-grupo"><legend>Tags</legend>
       <input id="rcs-tag-q" class="rcs-tag-busca" type="search" aria-label="Buscar tag" placeholder="Buscar tag" autocomplete="off" value="${esc(rcsM.tagQ)}">
      ${tags.map(t => `<label class="rcs-op${f.tags.includes(t) ? '' : (nTag[t] ? '' : ' zero')}"><input type="checkbox" id="rcs-tags-${esc(String(t).replace(/\W/g, '_'))}" data-rcs-g="tags" value="${esc(t)}"${f.tags.includes(t) ? ' checked' : ''}><span>${esc(t)}</span><span class="n">${nTag[t] || 0}</span></label>`).join('')
        || '<p class="n-ajuda">Nenhuma tag.</p>'}
      ${!buscaTag && total > 14 ? `<button type="button" class="rcs-liga" id="rcs-mais-tags" data-rcs="mais-tags">${rcsM.tagsTodas ? 'Mostrar menos' : `Mostrar ${total} tags`}</button>` : ''}
    </fieldset>
    <button type="button" class="btn ghost mini rcs-limpar" data-rcs="limpar">Limpar filtros</button>`;
  if (foco){ const alvo = document.getElementById(foco); if (alvo){ alvo.focus({ preventScroll:true }); if (alvo.type === 'search') alvo.setSelectionRange(alvo.value.length, alvo.value.length); } }
}

/* ============================================================
   A PÁGINA DO RECURSO
   ============================================================ */
const rcsTopo = (titulo, extra = {}) => UI.cab({ voltar:['Biblioteca', '#/biblioteca'], titulo, ...extra });
async function rcsPagina(slug){
  $('#main').innerHTML = rcsTopo('Biblioteca') + UI.esqueleto(4);
  const { data, error } = await sb.rpc('recurso_ler', { p_slug:slug });
  if (error || data?.status !== 'ok'){
    $('#main').innerHTML = data?.status === 'nao_encontrado' ? rcsTopo('Item não encontrado') + UI.vazio({ titulo:'Nenhum item neste endereço.', acaoHtml:'<a class="btn ghost" href="#/biblioteca">Ver a Biblioteca</a>' })
      : rcsTopo('Biblioteca') + rcsErro('O item não carregou.', `rcsPagina('${slug}')`);
    return;
  }
  rcsM.item = data.recurso; rcsM.gestao = !!data.gestao;
  rcsDesenharPagina();
}
function rcsDesenharPagina(){
  const r = rcsM.item; if (!r) return;
  const editar = `#/biblioteca/${encodeURIComponent(r.slug)}/editar`, rot = v => esc(v);
  const instr = (id, titulo, texto) => UI.secao({ id, titulo, corpoHtml:texto ? `<div class="rcs-texto">${rcsTexto(texto)}</div>` : `<p class="n-ajuda">Sem instruções.</p><div class="n-acoes"><a class="btn ghost mini" href="${editar}">Escrever instruções</a></div>` });
  const caminho = (() => { try { return new URL(r.url).pathname.length > 1 ? '/…' : ''; } catch(e){ return ''; } })();
  $('#main').innerHTML = rcsTopo(r.nome, {
      meta:[`<span>${esc(r.publicador || rcsHost(r.url))}</span>`, `<span class="n-tag">${esc(rcsRot(RCS_TIPOS, r.tipo))}</span>`, r.padrao_nro ? RCS_PADRAO : '', r.status === 'inativo' ? RCS_INATIVO : ''].filter(Boolean),
      acoes:[`<a class="btn ghost" href="${editar}" id="rcs-editar">${UI.ic('editar')}Editar</a>`, `<a class="btn solid rcs-abrir" href="${esc(r.url)}" target="_blank" rel="noopener" id="rcs-abrir">${UI.ic('abrir-fora')}Abrir site</a>`] })
    + `<div class="n-objeto"><div>
      ${UI.secao({ id:'rcs-faz', titulo:'Função', corpoHtml:`<div class="rcs-funcao">${rcsLogo(r, 64)}<p>${esc(r.funcao)}</p></div>` })}
      ${instr('rcs-baixar', 'Instalação e acesso', r.instrucoes_baixar)}
      ${instr('rcs-usar', 'Configuração e uso', r.instrucoes_usar)}
      <section class="n-secao" id="rcs-coment"><div class="n-secao-topo"><h2>Comentários <span class="rcs-conta" id="rcs-conta">${r.comentarios}</span></h2></div>
        <div id="rcs-lista">${rcsComentarios(r.comentarios_lista)}</div>
        <form class="rcs-form-com" id="rcs-form-com" onsubmit="rcsComentar(event)"><textarea id="rcs-com-txt" rows="3" maxlength="2000" aria-label="Comentário" placeholder="Resultado do uso, dica ou problema"></textarea>
          <div class="n-acoes"><button class="btn ghost" type="submit" id="rcs-com-bt">Comentar</button></div></form></section></div>
    <aside class="n-lateral">
      ${UI.secao({ titulo:'Avaliação', corpoHtml:`<div class="rcs-aval" id="rcs-aval">${rcsAvaliacaoHTML(r)}</div>` })}
      ${UI.secao({ titulo:'Dados', corpoHtml:UI.pares([['Publicador', rot(r.publicador || rcsHost(r.url))], ['Tipo', rot(rcsRot(RCS_TIPOS, r.tipo))],
        ['Acesso', (r.acesso || []).map(a => esc(rcsRot(RCS_ACESSO, a))).join(', ')], ['Plataformas', (r.plataformas || []).map(esc).join(', ')],
        ['Endereço', `<a href="${esc(r.url)}" target="_blank" rel="noopener" class="rcs-url">${esc(rcsHost(r.url) + caminho)}</a>`],
        ['Adicionado', (r.criado_por_nome ? esc(r.criado_por_nome) + ', ' : '') + fmtD(r.criado_em)], ['Editado', (r.atualizado_por_nome ? esc(r.atualizado_por_nome) + ', ' : '') + fmtD(r.atualizado_em)]]) })}
      ${(r.tags || []).length ? UI.secao({ titulo:'Tags', corpoHtml:`<div class="rcs-tags">${r.tags.map(t => `<a class="rcs-tag" href="#/biblioteca" data-rcs-tag="${esc(t)}">${esc(t)}</a>`).join('')}</div>` }) : ''}</aside></div>`;
}
/* a avaliação: a média de todos e as cinco estrelas para dar a sua */
function rcsAvaliacaoHTML(r){
  const minha = r.minha || 0;
  return `<div class="rcs-aval-media">${rcsEstrelas(r.media, r.avaliacoes)}</div>
    <div class="rcs-aval-minha" role="radiogroup" aria-label="Sua avaliação"><span class="rcs-aval-rot">Sua nota</span>
      <span class="rcs-aval-bts">${[1, 2, 3, 4, 5].map(n => `<button type="button" role="radio" aria-checked="${minha === n}" aria-label="${n} ${n === 1 ? 'estrela' : 'estrelas'}" class="rcs-estr${n <= minha ? ' on' : ''}" data-rcs-nota="${n}"><svg width="22" height="22" viewBox="0 0 24 24"><path d="${RCS_ESTRELA}"/></svg></button>`).join('')}</span>
      ${minha ? '<button type="button" class="rcs-liga" data-rcs-nota="0">Retirar nota</button>' : ''}</div>`;
}
function rcsComentarios(lista){
  if (!lista?.length) return '<p class="n-ajuda" id="rcs-sem-com">Nenhum comentário.</p>';
  return `<ul class="rcs-coms">${lista.map(c => `<li data-id="${esc(c.id)}"><div class="rcs-com-cab">${UI.retrato({ nome:c.autor })}<b>${esc(c.autor)}</b><time datetime="${esc(c.criado_em)}" title="${esc(fmtDT(c.criado_em))}">${esc(UI.quando(c.criado_em))}</time>
    ${c.pode_apagar ? `<button type="button" class="n-bic rcs-apagar" data-rcs-apagar="${esc(c.id)}" aria-label="Excluir comentário de ${esc(c.autor)}">${UI.ic('excluir')}</button>` : ''}</div>
    <p>${esc(c.texto)}</p></li>`).join('')}</ul>`;
}
async function rcsAvaliar(n){
  const r = rcsM.item; if (!r) return;
  const { data, error } = await sb.rpc('recurso_avaliar', { p_slug:r.slug, p_estrelas:n });
  if (error || data?.status !== 'ok') return toast('Não foi possível registrar a nota.', true);
  Object.assign(r, { media:data.recurso.media, avaliacoes:data.recurso.avaliacoes, minha:data.recurso.minha });
  if (rcsM.lista){ const x = rcsM.lista.find(y => y.slug === r.slug); if (x) Object.assign(x, { media:r.media, avaliacoes:r.avaliacoes, minha:r.minha }); }
  const el = $('#rcs-aval'); if (el) el.innerHTML = rcsAvaliacaoHTML(r);
  document.querySelector(`#rcs-aval [data-rcs-nota="${n || 1}"]`)?.focus();
  toast(n ? 'Nota registrada.' : 'Nota retirada.');
}
async function rcsComentar(ev){
  ev.preventDefault();
  const r = rcsM.item, t = $('#rcs-com-txt'), b = $('#rcs-com-bt'); if (!r || !t.value.trim()) { t.focus(); return; }
  b.disabled = true;
  const { data, error } = await sb.rpc('recurso_comentar', { p_slug:r.slug, p_texto:t.value });
  b.disabled = false;
  if (error || data?.status !== 'ok') return toast('Não foi possível publicar o comentário.', true);
  t.value = ''; rcsAtualizarComentarios(data.comentarios_lista); toast('Comentário publicado.');
}
function rcsAtualizarComentarios(lista){
  const r = rcsM.item; r.comentarios_lista = lista; r.comentarios = lista.length;
  if (rcsM.lista){ const x = rcsM.lista.find(y => y.slug === r.slug); if (x) x.comentarios = lista.length; }
  $('#rcs-lista').innerHTML = rcsComentarios(lista); $('#rcs-conta').textContent = lista.length;
}
async function rcsApagarComentario(id){
  const { data, error } = await sb.rpc('recurso_comentario_apagar', { p_id:id });
  if (error || data?.status !== 'ok') return toast('Não foi possível excluir o comentário.', true);
  rcsAtualizarComentarios(data.comentarios_lista); toast('Comentário excluído.');
}

/* ============================================================
   ADICIONAR E EDITAR
   ============================================================ */
async function rcsFormulario(slug){
  const titulo = slug ? 'Editar item' : 'Adicionar item';
  $('#main').innerHTML = rcsTopo(titulo) + UI.esqueleto(5);
  let r = { id:null, url:'', nome:'', publicador:'', logo_url:'', tipo:'software', funcao:'', instrucoes_baixar:'', instrucoes_usar:'', tags:[], plataformas:[], acesso:[], status:'ativo', padrao_nro:false };
  if (slug){
    const { data, error } = await sb.rpc('recurso_ler', { p_slug:slug });
    if (error || data?.status !== 'ok'){ $('#main').innerHTML = rcsTopo(titulo) + UI.vazio({ titulo:'Nenhum item neste endereço.', acaoHtml:'<a class="btn ghost" href="#/biblioteca">Ver a Biblioteca</a>' }); return; }
    r = { ...r, ...data.recurso }; rcsM.gestao = !!data.gestao;
  } else await rcsCarregar();
  const sugestoes = [...new Set((rcsM.lista || []).flatMap(x => x.tags || []))].sort((a, b) => a.localeCompare(b, 'pt', { sensitivity:'base' }));
  rcsM.form = { slug, r, tags:[...(r.tags || [])], sugestoes, tocouNome:!!r.nome, tocouPub:!!r.publicador, erro:{} };
  const f = rcsM.form;
  const plats = [...new Set([...RCS_PLATS, ...(r.plataformas || [])])];
  const campo = (id, rotulo, op = {}) => UI.campo({ id:'rcs-' + id, rotulo, valor:r[id] || '', ...op });
  const formato = 'Linhas com 1., 2. viram passos numerados, e com -, lista. Um comando entre crases, sozinho na linha, ganha o botão Copiar.';
  $('#main').innerHTML = rcsTopo(titulo) + `
    <form class="n-coluna n-superficie rcs-form" id="rcs-form" onsubmit="rcsSalvar(event)" novalidate>
      <div class="rcs-form-topo">
        <div class="rcs-form-logo" id="rcs-prev">${rcsLogo({ nome:r.nome || '?', url:r.url, logo_url:r.logo_url }, 64)}</div>
        <div class="rcs-form-campos">
          ${campo('url', 'Endereço', { tipo:'url', exemplo:'https://', extra:{ inputmode:'url', autocomplete:'off', required:true } })}
          <div class="rcs-dupla">${campo('nome', 'Nome', { extra:{ maxlength:120, autocomplete:'off', required:true } })}
            ${campo('publicador', 'Publicador', { exemplo:'Empresa, pessoa ou organização', extra:{ maxlength:120, autocomplete:'off' } })}</div>
        </div>
      </div>
      ${campo('funcao', 'Função', { linhas:3, exemplo:'Uma ou duas frases: para que serve e por que a equipe usaria', extra:{ maxlength:600, required:true } })}
      <p class="n-ajuda rcs-resta"><span id="rcs-funcao-n">${600 - r.funcao.length}</span> caracteres restantes</p>
      <div class="rcs-dupla">${campo('tipo', 'Tipo', { opcoes:RCS_TIPOS })}${campo('status', 'Situação', { opcoes:[['ativo', 'Ativo'], ['inativo', 'Inativo: descontinuado ou sem uso']] })}</div>
      <div class="fld"><span class="n-rot">Acesso</span>${UI.escolhas({ nome:'rcs-acesso', varias:true, rotulo:'Acesso', itens:RCS_ACESSO, valor:r.acesso || [] })}</div>
      <div class="fld"><span class="n-rot">Plataformas</span>${UI.escolhas({ nome:'rcs-plat', varias:true, rotulo:'Plataformas', itens:plats.map(p => [p, p]), valor:r.plataformas || [] })}</div>
      <div class="fld" id="rcs-f-tags"><label for="rcs-tag-novo">Tags</label>
        <div class="rcs-tags rcs-tags-ed" id="rcs-tags-ed"></div>
        <input id="rcs-tag-novo" list="rcs-tag-sug" placeholder="IDE, PCB, ESP32: uma tag e Enter" autocomplete="off" maxlength="32">
        <datalist id="rcs-tag-sug">${sugestoes.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
      ${campo('instrucoes_baixar', 'Instalação e acesso', { opcional:true, linhas:6, info:formato, extra:{ maxlength:8000 } })}
      ${campo('instrucoes_usar', 'Configuração e uso', { opcional:true, linhas:8, info:formato, extra:{ maxlength:8000 } })}
      <details class="n-miolo rcs-mais-opc"${r.logo_url || r.padrao_nro ? ' open' : ''}><summary>Mais opções</summary>
        ${campo('logo_url', 'Logo', { tipo:'url', opcional:true, exemplo:'https://', info:'Sem este campo, a logo vem do endereço do item. No GitHub, é a do dono do repositório.', ajuda:'Endereço https de uma imagem.', extra:{ inputmode:'url', autocomplete:'off' } })}
        ${rcsM.gestao ? `<label class="rcs-op"><input type="checkbox" id="rcs-padrao_nro"${r.padrao_nro ? ' checked' : ''}><span>NRO Standard</span></label>` : ''}
      </details>
      <p class="n-nota erro" id="rcs-erro" role="alert" hidden></p>
      <div class="n-acoes rcs-pe"><a class="btn ghost" href="${slug ? '#/biblioteca/' + encodeURIComponent(slug) : '#/biblioteca'}">Cancelar</a>
        <button class="btn solid" type="submit" id="rcs-salvar">${slug ? 'Salvar' : 'Adicionar item'}</button></div>
    </form>`;
  rcsDesenharTags();
  const url = $('#rcs-url');
  url.addEventListener('input', () => rcsDeduzir());
  $('#rcs-nome').addEventListener('input', e => { f.tocouNome = !!e.target.value; rcsPrevia(); });
  $('#rcs-publicador').addEventListener('input', e => { f.tocouPub = !!e.target.value; });
  $('#rcs-logo_url').addEventListener('input', () => rcsPrevia());
  $('#rcs-funcao').addEventListener('input', e => { $('#rcs-funcao-n').textContent = 600 - e.target.value.length; });
  const novo = $('#rcs-tag-novo');
  novo.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); rcsAddTag(novo.value); novo.value = ''; }
    else if (e.key === 'Backspace' && !novo.value && f.tags.length){ f.tags.pop(); rcsDesenharTags(); }
  });
  novo.addEventListener('change', () => { if (novo.value){ rcsAddTag(novo.value); novo.value = ''; } });
  novo.addEventListener('blur', () => { if (novo.value.trim()){ rcsAddTag(novo.value); novo.value = ''; } });
  $('#rcs-tags-ed').addEventListener('click', e => { const b = e.target.closest('[data-rcs-rm]'); if (!b) return; f.tags = f.tags.filter(t => t !== b.dataset.rcsRm); rcsDesenharTags(); });
  (slug ? $('#rcs-nome') : url).focus();
}
function rcsAddTag(txt){
  const f = rcsM.form, t = String(txt).replace(/,/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 32);
  if (!t || f.tags.some(x => x.toLowerCase() === t.toLowerCase())) return;
  if (f.tags.length >= 24) return toast('No máximo 24 tags.', true);
  // usa a grafia que já existe no catálogo
  f.tags.push(f.sugestoes.find(s => s.toLowerCase() === t.toLowerCase()) || t); rcsDesenharTags();
}
function rcsDesenharTags(){
  const el = $('#rcs-tags-ed'); if (!el) return;
  el.innerHTML = rcsM.form.tags.map(t => `<span class="rcs-tag ed">${esc(t)}<button type="button" data-rcs-rm="${esc(t)}" aria-label="Remover a tag ${esc(t)}">${UI.ic('fechar')}</button></span>`).join('');
}
/* ao colar o endereço: a logo e, se ainda estiverem vazios, o nome e o publicador */
function rcsDeduzir(){
  const f = rcsM.form, url = $('#rcs-url').value.trim();
  if (!f.tocouPub){ const p = rcsPublicadorDe(url); if (p || !$('#rcs-publicador').value) $('#rcs-publicador').value = p; }
  if (!f.tocouNome && !f.slug){ try { const u = new URL(url); const seg = u.hostname.replace(/^www\./, '') === 'github.com' ? u.pathname.split('/')[2] : ''; $('#rcs-nome').value = seg || ''; } catch(e){ $('#rcs-nome').value = ''; } }
  rcsPrevia();
}
function rcsPrevia(){
  const el = $('#rcs-prev'); if (!el) return;
  const url = $('#rcs-url').value.trim(), logo = $('#rcs-logo_url').value.trim();
  el.innerHTML = rcsLogo({ nome:$('#rcs-nome').value || '?', url:/^https?:\/\//i.test(url) ? url : '', logo_url:/^https:\/\//i.test(logo) ? logo : '' }, 64);
}
async function rcsSalvar(ev){
  ev.preventDefault();
  const f = rcsM.form, v = id => ($('#rcs-' + id)?.value ?? '').trim();
  const marca = nome => [...document.querySelectorAll(`input[name="${nome}"]:checked`)].map(x => x.value);
  document.querySelectorAll('.rcs-form [aria-invalid]').forEach(c => UI.erroNoCampo(c.id, ''));
  $('#rcs-erro').hidden = true;
  const p = { id:f.r.id, url:v('url'), nome:v('nome'), publicador:v('publicador'), logo_url:v('logo_url'), tipo:v('tipo'), status:v('status'), funcao:v('funcao'),
    instrucoes_baixar:v('instrucoes_baixar'), instrucoes_usar:v('instrucoes_usar'), tags:f.tags, plataformas:marca('rcs-plat'), acesso:marca('rcs-acesso') };
  if (rcsM.gestao) p.padrao_nro = !!$('#rcs-padrao_nro')?.checked;
  const erro = (campo, txt) => { if (campo === 'logo_url') $('.rcs-mais-opc').open = true; return UI.erroNoCampo('rcs-' + campo, txt); };
  if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(p.url)) return erro('url', 'Informe o endereço completo, com https://.');
  if (!p.nome) return erro('nome', 'Informe o nome.');
  if (!p.funcao) return erro('funcao', 'Informe a função.');
  const b = $('#rcs-salvar'); b.disabled = true;
  try {
    const { data, error } = await sb.rpc('recurso_salvar', { p });
    if (error) throw error;
    if (data.status === 'duplicado'){
      $('#rcs-erro').innerHTML = `Este endereço já está na Biblioteca: <a href="#/biblioteca/${encodeURIComponent(data.slug)}">${esc(data.nome)}</a>.`; $('#rcs-erro').hidden = false; return;
    }
    if (data.status === 'invalido'){
      const rot = { url:'Confira o endereço.', nome:'Confira o nome.', funcao:'A função vai até 600 caracteres.', logo_url:'A logo precisa ser um endereço https.', instrucoes:'As instruções passam de 8000 caracteres.', acesso:'Confira o acesso.', tipo:'Confira o tipo.' };
      if (['url', 'nome', 'funcao', 'logo_url'].includes(data.campo)) return erro(data.campo, rot[data.campo]);
      $('#rcs-erro').textContent = rot[data.campo] || 'Confira os campos.'; $('#rcs-erro').hidden = false; return;
    }
    if (data.status !== 'ok') throw new Error(data.status);
    rcsM.lista = null; rcsM.item = null;
    toast(f.slug ? 'Item atualizado.' : 'Item adicionado.');
    // a página do item é a tela de antes: volta a ela pelo histórico, sem empilhar o formulário
    const destino = '#/biblioteca/' + encodeURIComponent(data.slug);
    if (state.telaAnterior === destino) history.back(); else location.replace(destino);
  } catch(e){ $('#rcs-erro').textContent = 'Não foi possível salvar. Tente de novo.'; $('#rcs-erro').hidden = false; }
  finally { const bb = $('#rcs-salvar'); if (bb) bb.disabled = false; }
}

/* ---------------- cliques que valem em qualquer tela do módulo ---------------- */
document.addEventListener('click', e => {
  const cp = e.target.closest('[data-rcs-copiar]');
  if (cp){ navigator.clipboard?.writeText(cp.dataset.rcsCopiar).then(() => toast('Copiado.'), () => toast('Não foi possível copiar.', true)); return; }
  const nt = e.target.closest('[data-rcs-nota]'); if (nt){ rcsAvaliar(Number(nt.dataset.rcsNota)); return; }
  const ap = e.target.closest('[data-rcs-apagar]'); if (ap){ rcsApagarComentario(ap.dataset.rcsApagar); return; }
  const tg = e.target.closest('[data-rcs-tag]'); if (tg){ rcsM.f = { ...rcsFiltroVazio(), tags:[tg.dataset.rcsTag], status:'todos' }; rcsM.tagQ = ''; rcsM.tagsTodas = false; }
});
