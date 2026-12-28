/* ============================================================
   QUEM RESPONDE A QUEM, E OS ENDEREÇOS ANTIGOS DE EQUIPE
   O organograma, o diretório, a ficha e a presença moram no espaço
   Pessoas (mod-pessoas.js). Aqui fica o que outros módulos também usam: a
   conta de quem é gestor de quem (o reporte pergunta) e o desvio de
   #/equipe, para o link antigo continuar abrindo a tela certa.
   ============================================================ */
function orgAtivos(){ return state.membros.filter(m=>m.status==='Ativo' || m.status==='Em pausa / avaliação'); }
function orgGestorDe(m, ativos){ return (m.gestor_registro && ativos.find(x=>x.registro===m.gestor_registro)) || null; }
/* o topo: quem não tem gestor e lidera mais gente */
function orgRaiz(ativos){
  const raizes = ativos.filter(m=>!orgGestorDe(m, ativos));
  const nsub = r => ativos.filter(m=>m.gestor_registro===r).length;
  return (raizes.length?raizes:ativos).slice().sort((a,b)=>nsub(b.registro)-nsub(a.registro))[0];
}
/* #/equipe e o que ficava embaixo. nucleo/rotas.js já leva quase tudo; o
   que sobra (o reporte, o feed e as newsletters, com o resto do endereço)
   passa por aqui. */
function pageEquipe(sub){
  const resto = location.hash.split('?')[0].split('/').slice(3).join('/'), busca = location.hash.includes('?') ? '?' + location.hash.split('?')[1] : '';
  const para = ['reporte', 'apontamento', 'feed', 'newsletter'].includes(sub) ? 'servicos/' + (sub === 'apontamento' ? 'reporte' : sub) + (resto ? '/' + resto : '')
    : sub === 'quadro' ? 'pessoas' : sub === 'presenca' || /^\d+$/.test(sub || '') ? `pessoas/${sub}${resto ? '/' + resto : ''}` : 'pessoas/organograma';
  history.replaceState(null, '', location.pathname + location.search + '#/' + para + busca);
  return render(route());
}
/* As seções do espaço, para a tela que ainda usa a barra de antes (o reporte). */
function abasEquipe(atual){
  return navNivel1([['', 'Organograma', '#/pessoas/organograma'], ['quadro', 'Diretório', '#/pessoas'], ['presenca', 'Presença', '#/pessoas/presenca']], atual, 'Equipe');
}

/* O ícone de documento: os Serviços e os treinamentos usam. */
const IC_DOC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>';

