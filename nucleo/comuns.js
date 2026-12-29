/* O pouco que várias telas usam do Início e da decisão, sem trazer os dois
   inteiros: eles são módulos (mod-inicio.js e mod-decidir.js). */

/* a janela de uma solicitação, com a decisão. A peça é grande e desce na primeira vez */
function abrirDecisao(...a){
  if (typeof decAbrir === 'function') return decAbrir(...a);
  return carregarModulo('decidir').then(() => decAbrir(...a), () => toast('Não foi possível abrir a solicitação. Confira a conexão.', true));
}

function carregarTreinamentosMeus(){
  if (!state.perfil?.registro) return Promise.resolve();
  return sb.rpc('treinamentos_meus')
    .then(r => { if (!r.error && Array.isArray(r.data)) state.treMeus = r.data; }, () => {});
}
const linkSeguro = u => /^(https?:\/\/|#\/)/i.test(String(u || '').trim());
const minutosAgora = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const horaAgora = () => minutosAgora() / 60, ceuAgora = () => { const h = horaAgora(); return h < 5 || h >= 19 ? 'noite' : 'dia'; };
function pararBoard(){ if(state.board.timer){ clearInterval(state.board.timer); state.board.timer=null; } }

/* as minhas tarefas: o Início, a Caixa e a Agenda leem do mesmo jeito */
const STATUS_TAREFA = { backlog:'Backlog', a_fazer:'A fazer', fazendo:'Em andamento', revisao:'Em revisão' };
/* as minhas tarefas abertas: responsável ou incluída. Sem a 2.17.0 não há
   a coluna das pessoas, e a leitura volta a ser só a de responsável. */
function lerMinhasTarefas(eu, ajusta){
  const aj = ajusta || (q => q);
  const base = () => sb.from('atividades').select('id,codigo,titulo,prazo,status,prioridade')
    .neq('status', 'concluida').eq('arquivada', false).limit(200);
  return aj(base().or(`responsavel.eq.${eu},pessoas.cs.{${eu}}`))
    .then(r => r.error ? aj(base().eq('responsavel', eu)) : r);
}

/* ---------- abertos por último ----------
   Guardados neste navegador, por conta: a tela, o espaço e quando.
   A agenda conta como uma tela só, seja qual for o dia ou a visão. */
const RECENTES_MAX = 8;
const chaveRecentes = () => 'nd.recentes.' + (state.perfil?.registro || state.perfil?.id || 'conta');
function lerRecentes(){
  try { const v = JSON.parse(localStorage.getItem(chaveRecentes()) || '[]'); return Array.isArray(v) ? v : []; }
  catch(e){ return []; }
}
function registrarRecente(rt){
  if (!state.perfil || rt.r === 'home') return;
  const agendaCal = rt.r === 'agenda' && (!rt.sub || /^(dia|semana|mes)$/.test(rt.sub));
  const h = agendaCal ? '#/agenda' : (location.hash || '').split('?')[0];
  if (!/^#\/[\w\-\/.%]*$/.test(h)) return;
  const no = espacosDoMenu().flatMap(b => b.itens).find(n => new RegExp(n.casa).test(caminhoAtual()));
  const h1 = ($('#main h1')?.textContent || '').replace(/\s+/g, ' ').trim();
  const titulo = (agendaCal ? 'Calendário' : h1 || no?.rot || rt.r).slice(0, 80);
  const espaco = no?.rot || (rt.r === 'admin' ? 'Administração' : '');
  const lista = [{ h, t: titulo, s: espaco === titulo ? '' : espaco, i: no?.ic || '', em: Date.now() },
    ...lerRecentes().filter(x => x.h !== h)].slice(0, RECENTES_MAX);
  try { localStorage.setItem(chaveRecentes(), JSON.stringify(lista)); } catch(e){}
}

function modalAtalhos(){
  const k = (...ks) => `<span class="ks">${ks.map(x => `<kbd>${x}</kbd>`).join(' ou ')}</span>`;
  abreModal(`<h3>Atalhos do teclado</h3>
    <div class="atl">
      <h4>Em qualquer tela</h4>
      ${k('/', 'Ctrl K')}<span>Buscar</span>
      ${k('Esc')}<span>Fechar a janela, o menu ou a busca</span>
      <h4>Na agenda</h4>
      ${k('T')}<span>Hoje</span>
      ${k('D')}<span>Dia</span>
      ${k('S')}<span>Semana</span>
      ${k('M')}<span>Mês</span>
      ${k('J', '→')}<span>Próximo período</span>
      ${k('K', '←')}<span>Período anterior</span>
      ${k('C')}<span>Criar evento</span>
    </div>
    <div class="acts"><button class="btn solid" onclick="fechaModal()">Fechar</button></div>`);
}
