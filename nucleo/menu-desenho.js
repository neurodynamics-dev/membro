/* ============================================================
   O MENU: o desenho e as marcas.
   Navegar só troca as marcas (marcarMenu), sem redesenhar: redesenhar
   tiraria o foco de quem anda pelo teclado.
   ============================================================ */
const caminhoAtual = () => (location.hash || '').replace(/^#\/?/, '').split('?')[0].replace(/\/$/, '').toLowerCase();
const nDoMenu = n => n ? `<span class="n-n">${n > 99 ? '99+' : n}</span>` : '';
function desenharMenu(){
  const nav = $('#lt-nav'); if (!nav || !state.perfil) return;
  const foco = document.activeElement?.closest?.('#lt-nav') ? document.activeElement.getAttribute('href') : null;
  nav.innerHTML = espacosDoMenu().map(b => `<div class="n-bloco"${b.nome ? ` role="group" aria-label="${esc(b.nome)}"` : ''}>${b.nome ? `<span class="n-bloco-nome" aria-hidden="true">${esc(b.nome)}</span>` : ''}${b.itens.map(e => `
    <div class="lt-sec" data-k="${e.k}" data-casa="${esc(e.casa)}">
      <a class="n-espaco" href="${e.href}" data-dica="${esc(e.rot)}" data-dica-lado="direita"${e.filhos?.length ? ` aria-controls="lt-sub-${e.k}"` : ''}>${UI.ic(e.ic)}<span class="rot">${esc(e.rot)}</span>${nDoMenu(e.n)}</a>
      ${e.filhos?.length ? `<div class="n-filhos" id="lt-sub-${e.k}" hidden>${e.filhos.map(f =>
        `<a href="${f.href}"${f.tambem ? ` data-tambem="${esc(f.tambem)}"` : ''}>${esc(f.rot)}${nDoMenu(f.n)}</a>`).join('')}</div>` : ''}
    </div>`).join('')}</div>`).join('');
  marcarMenu();
  if (foco) nav.querySelector(`a[href="${CSS.escape(foco)}"]`)?.focus({ preventScroll:true });
}
function marcarMenu(){
  const c = caminhoAtual(), fino = $('#app')?.classList.contains('fino') && !MQ_MOVEL.matches;
  document.querySelectorAll('#lt-nav .lt-sec').forEach(sec => {
    const aberto = new RegExp(sec.dataset.casa).test(c), esp = sec.querySelector('.n-espaco'), filhos = sec.querySelector('.n-filhos');
    let atual = null;
    if (filhos){
      filhos.hidden = !aberto;
      const as = [...filhos.children];
      atual = aberto ? as.find(a => a.getAttribute('href').slice(2).toLowerCase() === c) || as.find(a => a.dataset.tambem && new RegExp(a.dataset.tambem).test(c)) : null;
      as.forEach(a => a === atual ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    }
    esp.classList.toggle('aberto', aberto);
    if (aberto && (!atual || fino)) esp.setAttribute('aria-current', 'page'); else esp.removeAttribute('aria-current');
    /* fino, o nome vem na dica e no rótulo para o leitor de tela; largo, ele está à vista */
    const nome = esp.querySelector('.rot').textContent, n = esp.querySelector('.n-n')?.textContent;
    if (fino){ esp.dataset.dica = nome; esp.setAttribute('aria-label', n ? `${nome}, ${n}` : nome); } else { delete esp.dataset.dica; esp.removeAttribute('aria-label'); }
    if (aberto && !fino) mostrarNaLista(atual || esp);
  });
  desenharLugar();
  document.querySelectorAll('#pe-m a').forEach(a => new RegExp(a.dataset.casa).test(c) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
/* as seções do lugar aberto, no alto da tela: é o caminho para elas quando
   o menu está recolhido ou guardado na gaveta */
function desenharLugar(){
  const el = $('#lugar'); if (!el) return;
  const as = [...document.querySelectorAll('#lt-nav .n-filhos:not([hidden]) > a')], esp = as[0]?.closest('.lt-sec').querySelector('.rot').textContent;
  const html = as.length < 2 ? '' : as.map(a => a.outerHTML).join('');
  el.hidden = !html; if (el._html === html) return;
  el._html = html; el.innerHTML = html; if (esp) el.setAttribute('aria-label', esp);
}
/* numa faixa que não cabe na largura, o item atual fica à vista */
function centrarAtual(nav){ const at = nav.querySelector('[aria-current],[aria-selected="true"]'); if (at && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = at.offsetLeft - nav.offsetLeft - nav.clientWidth / 2 + at.offsetWidth / 2; }
/* o item atual pode estar abaixo da dobra da lista: rola só a lista, nunca a página */
function mostrarNaLista(el){
  const nav = $('#lt-nav'); if (!nav || !el) return;
  const r = el.getBoundingClientRect(), n = nav.getBoundingClientRect();
  if (r.bottom > n.bottom) nav.scrollTop += r.bottom - n.bottom + 12; else if (r.top < n.top) nav.scrollTop -= n.top - r.top + 12;
}
/* os números do menu: quanto espera a pessoa. Quem sabe chama com o que mudou. */
function contar(novos){
  const c = state.contagens = { ...state.contagens, ...novos };
  c.caixa = (c.decidir || 0) + (c.fazer || 0);
  desenharMenu();
  document.querySelectorAll('[data-n-caixa]').forEach(e => { e.textContent = c.caixa > 99 ? '99+' : c.caixa || ''; e.hidden = !c.caixa; });
  document.querySelectorAll('[data-n-avisos]').forEach(e => { e.textContent = c.avisos > 99 ? '99+' : c.avisos || ''; e.hidden = !c.avisos; });
  /* o número está à vista no sino: quem ouve a tela recebe o mesmo número */
  document.getElementById('topo-avisos')?.setAttribute('aria-label', c.avisos ? `Avisos: ${c.avisos > 99 ? '99+' : c.avisos} ${c.avisos === 1 ? 'novo' : 'novos'}` : 'Avisos');
  try { if (navigator.setAppBadge) (c.caixa ? navigator.setAppBadge(c.caixa) : navigator.clearAppBadge()).catch(() => {}); } catch(e){ /* sem o ícone do app: só o menu */ }
}

/* ---------- plataformas e conta ---------- */
function abrirPlataformas(bt){
  NRO.menu(bt, [{ titulo:'Plataformas' }, ...PLATAFORMAS.filter(p => !p.se || p.se()).map(p => p.aqui
    ? { texto:p.nome, detalhe:p.texto, marcado:true, fazer:() => { location.hash = '#/'; } }
    : { texto:p.nome, detalhe:p.texto, href:p.href, fora:!p.href.startsWith('#') })], { rotulo:'Plataformas da NeuroDynamics' });
}
function abrirConta(bt){
  const eu = state.membros?.find(m => m.registro === state.perfil?.registro);
  NRO.menu(bt, [
    { eu:{ nome:$('#u-nome').textContent, foto_url:eu?.foto_url }, detalhe:state.user?.email || state.perfil?.email || $('#u-papel').textContent, seloHtml:`<span class="n-tag">${esc($('#u-papel').textContent)}</span>` }, '-',
    ...(state.restrito ? [] : [{ texto:'Minha conta', icone:'pessoa', href:'#/conta' }, ...(podeFotoDe(state.perfil?.registro) ? [{ texto:eu?.foto_url ? 'Trocar a foto' : 'Enviar foto', icone:'camera', fazer:() => modalFoto(state.perfil.registro) }] : []), { texto:'Segurança e aparelhos', icone:'cadeado', href:'#/conta/seguranca' }, { texto:'Avisos', icone:'aviso', href:'#/conta/avisos' }, '-']),
    { linha:'Aparência', opcoes:[['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Auto']], valor:NRO.temaEscolhido(), aoMudar:aplicarTema }, '-',
    ...(state.restrito ? [] : [{ texto:'Atalhos do teclado', icone:'ajuda', atalho:'?', fazer:() => modalAtalhos() }]),
    { texto:'Sair', icone:'sair', fazer:() => sair() }], { rotulo:'Sua conta' });
}
