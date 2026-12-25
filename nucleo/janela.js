/* ---------------- modal ---------------- */
/* tamanho: true (largo) ou 'imenso'. persistente: não fecha ao clicar fora —
   para formulário longo, onde um clique torto apagaria o trabalho todo. */
function abreModal(html, tamanho, persistente){
  const m = $('#modal');
  m.innerHTML = html;
  m.classList.toggle('largo',  tamanho === true || tamanho === 'largo');
  m.classList.toggle('imenso', tamanho === 'imenso');
  m.dataset.persistente = persistente ? '1' : '';
  m.classList.add('open'); $('#veil').classList.add('open'); m.scrollTop = 0;
}
function fechaModal(){
  const m = $('#modal');
  m.classList.remove('open'); m.dataset.persistente = '';
  $('#veil').classList.remove('open');
}
/* Clicar fora fecha — menos quando o modal guarda trabalho digitado. Aí
   avisa, em vez de ignorar em silêncio: ignorar sem dizer nada parece
   defeito. */
function fecharPeloVeu(){
  if ($('#modal')?.dataset.persistente){
    toast('Use Cancelar para fechar sem salvar.');
    return;
  }
  fechaModal();
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#modal')?.classList.contains('open')) fecharPeloVeu();
});

