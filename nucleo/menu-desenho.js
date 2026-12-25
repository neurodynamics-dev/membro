function desenharMenu(){
  const nav = $('#lt-nav'); if (!nav || !state.perfil) return;
  nav.innerHTML = arvoreDoMenu().map(sec => {
    const href = sec.r === 'home' ? '#/' : '#/' + sec.r;
    const filhos = sec.filhos || [];
    const tem = filhos.some(f => f.sub != null);
    const linhas = filhos.map(f =>
        f.rotulo ? `<span class="lt-rotulo">${esc(f.rotulo)}</span>`
      : f.sep    ? '<span class="lt-sep" role="presentation"></span>'
      : `<a class="lt-filho" href="${f.href ? esc(f.href) : (f.r ? '#/' + f.r : href)+(f.sub ? '/'+esc(f.sub) : '')}"${f.fora ? ' target="_blank" rel="noopener"' : ''}
           data-sub="${esc((f.r ? f.r + ':' : '') + String(f.sub).toLowerCase())}"${f.tambem ? ` data-tambem="${esc(f.tambem)}"` : ''}
           ><span class="nm">${esc(f.rot)}</span>${f.pf ? `<span class="pf">${esc(f.pf)}</span>` : ''}</a>`).join('');
    return `${sec.divisor ? `<div class="lt-divisor">${esc(sec.divisor)}</div>` : ''}
      <div class="lt-sec" data-r="${sec.r}"${sec.outras ? ` data-outras="${sec.outras.join(' ')}"` : ''}>
        <div class="lt-linha">
          <a class="lt-item${tem ? ' tem-filhos' : ''}" href="${href}">${ic(sec.ic)}<span class="lt-rot">${esc(sec.rot)}</span></a>
          ${tem ? `<button class="lt-seta" type="button" onclick="alternarSecao('${sec.r}')"
            aria-controls="lt-sub-${sec.r}" aria-expanded="false"
            aria-label="Opções de ${esc(sec.rot)}">${ic('chevron')}</button>` : ''}
        </div>
        <div class="lt-sub${tem ? '' : ' lt-dica'}" id="lt-sub-${sec.r}">
          <div class="lt-voo"><a class="lt-voo-tit" href="${href}" tabindex="-1">${esc(sec.rot)}</a>${linhas}</div>
        </div>
      </div>`;
  }).join('');
  marcarMenu();
}

/* Aberta fica a seção em que se está e as que a pessoa abriu pela seta.
   Fechar pela seta a seção atual vale até sair dela. */
const menuLat = { abertas:new Set(), fechadas:new Set(), secao:null };

function marcarMenu(rt){
  rt = rt || route();
  const sub = String(rt.sub || '').toLowerCase();
  if (rt.r !== menuLat.secao){ menuLat.fechadas.clear(); menuLat.secao = rt.r; }
  document.querySelectorAll('#lt-nav .lt-sec').forEach(sec => {
    const k = sec.dataset.r, fora = (sec.dataset.outras || '').split(' ').includes(rt.r), ativa = k === rt.r || fora;
    /* item de outra rota (a Marca em Serviços): procura por "marca:<sub>" */
    const chave = fora ? rt.r + ':' + sub : sub;
    const filhos = [...sec.querySelectorAll('.lt-filho')];
    const aberta = filhos.length > 0 &&
      ((ativa && !menuLat.fechadas.has(k)) || menuLat.abertas.has(k));
    sec.classList.toggle('ativa', ativa);
    sec.classList.toggle('aberta', aberta);
    sec.querySelector('.lt-seta')?.setAttribute('aria-expanded', String(aberta));
    const atual = !ativa ? null
      : filhos.find(a => a.dataset.sub === chave)
        || filhos.find(a => a.dataset.tambem && new RegExp(a.dataset.tambem).test(chave));
    filhos.forEach(a => a === atual ? a.setAttribute('aria-current', 'page')
                                    : a.removeAttribute('aria-current'));
    const item = sec.querySelector('.lt-item');
    if (ativa && !filhos.length) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
    if (atual && aberta) mostrarNaLista(atual);
  });
  const marca = $('#lt-marca');
  if (marca) rt.r === 'home' ? marca.setAttribute('aria-current', 'page') : marca.removeAttribute('aria-current');
}
/* O subitem atual pode estar abaixo da dobra da lista (os painéis da
   Administração são muitos): rola só a lista, nunca a página. */
function mostrarNaLista(el){
  const nav = $('#lt-nav');
  if (!nav || document.body.classList.contains('lt-recolhida')) return;
  const r = el.getBoundingClientRect(), n = nav.getBoundingClientRect();
  if (r.bottom > n.bottom) nav.scrollTop += r.bottom - n.bottom + 12;
  else if (r.top < n.top) nav.scrollTop -= n.top - r.top + 12;
}

function alternarSecao(k){
  const sec = document.querySelector(`#lt-nav .lt-sec[data-r="${k}"]`); if (!sec) return;
  if (sec.classList.contains('aberta')){
    menuLat.abertas.delete(k);
    if (sec.classList.contains('ativa')) menuLat.fechadas.add(k);
  } else { menuLat.abertas.add(k); menuLat.fechadas.delete(k); }
  marcarMenu();
}

