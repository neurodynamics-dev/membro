/* ---------------- janela ----------------
   Uma <dialog> nativa: o navegador prende o foco, deixa o fundo inerte e
   devolve o foco a quem abriu. O id #modal e a dupla abreModal/fechaModal
   são os de sempre; telas novas usam NRO.janela, NRO.folha e NRO.perguntar.
   tamanho: true (largo) ou 'imenso'. persistente: não fecha com um clique
   fora nem com Esc, para formulário longo, onde um toque torto apagaria
   o trabalho todo. */
function abreModal(html, tamanho, persistente){
  const m = $('#modal');
  m.innerHTML = html;
  m.classList.toggle('larga', tamanho === true || tamanho === 'largo');
  m.classList.toggle('imensa', tamanho === 'imenso');
  m.dataset.persistente = persistente ? '1' : '';
  const t = m.querySelector('h1,h2,h3'); if (t){ t.id ||= 'modal-t'; m.setAttribute('aria-labelledby', t.id); } else m.removeAttribute('aria-labelledby');
  m.classList.add('open'); if (!m.open) m.showModal(); NRO.focoNaJanela?.(m); m.scrollTop = 0;
}
function fechaModal(){ const m = $('#modal'); if (m.open) m.close(); m.classList.remove('open'); m.dataset.persistente = ''; }
function fecharPeloVeu(){
  if ($('#modal').dataset.persistente) return toast('Use Cancelar para fechar sem salvar.');
  fechaModal();
}
(() => {
  const m = $('#modal'); let baixou = false;
  const fora = e => { const r = m.getBoundingClientRect(); return e.target === m && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  m.addEventListener('pointerdown', e => { baixou = fora(e); });
  m.addEventListener('click', e => { if (baixou && fora(e)) fecharPeloVeu(); });
  m.addEventListener('cancel', e => { e.preventDefault(); fecharPeloVeu(); });
  m.addEventListener('close', () => m.classList.remove('open'));
})();
