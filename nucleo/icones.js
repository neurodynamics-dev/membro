/* Os ícones são da biblioteca (ui/nro-ui.js, NRO_ICONES): um desenho por ideia,
   com os nomes antigos do portal como apelidos. Aqui fica só o atalho que as
   telas usam. */
const ic = (n, cls) => UI.ic(n, cls);
const ibtn = (icone, titulo, onclick, extra) =>
  `<button type="button" class="icon-btn ${extra || ''}" data-dica="${esc(titulo)}" aria-label="${esc(titulo)}" onclick="${onclick}">${ic(icone)}</button>`;
