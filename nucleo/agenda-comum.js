/* ============================================================
   AGENDA — o que fica na casca
   A agenda é o mod-agenda.js (#/agenda). Aqui fica o que o início, a
   busca e outros espaços também leem: a leitura do banco, a cor e a
   hora de um item, quem está num grupo e o calendário do mês, que a
   Agenda e o Studio desenham com o mesmo componente.
   ============================================================ */
async function carregarItens(de, ate){
  const { data, error } = await sb.rpc('agenda_itens', { p_de: de, p_ate: ate });
  if (error) throw error;
  return data || [];
}
/* Dias em que a equipe não está inteira (3.1.1): marcos do calendário da
   equipe, na ordem em que valem. Quem marca um compromisso num deles é
   avisado; nas sequências de check-in, a falta neles não quebra. */
const FOLGAS_AGENDA = { feriado:'feriado', facultativo:'ponto facultativo', emenda:'perto de feriado' };
async function folgaNoPeriodo(de, ate){
  if (!/^\d{4}-\d{2}-\d{2}$/.test(de || '')) return null;
  const itens = await carregarItens(de, ate || de).catch(() => []), tipos = Object.keys(FOLGAS_AGENDA);
  return itens.filter(i => i.origem === 'marco' && i.registro == null && tipos.includes(i.tipo) && i.data_inicio <= (ate || de) && (i.data_fim || i.data_inicio) >= de)
    .sort((a, b) => tipos.indexOf(a.tipo) - tipos.indexOf(b.tipo))[0] || null;
}
/* escreve o aviso em #id; a resposta de uma data que já mudou não entra */
async function avisarFolga(id, de, ate){
  const el = document.getElementById(id); if (!el) return;
  const pedido = el.dataset.folga = `${de}|${ate || ''}`, f = await folgaNoPeriodo(de, ate);
  if (!el.isConnected || el.dataset.folga !== pedido) return;
  el.textContent = f ? `Data não recomendada (${FOLGAS_AGENDA[f.tipo]}): ${f.titulo}.` : ''; el.hidden = !f;
}
const corDoItem = it => it.cor || '#8E8E93'; // auditar: ok, cor de dado ou de canvas, precisa ser literal
function horaDoItem(it){
  if (it.dia_inteiro || !it.hora_inicio) return 'dia inteiro';
  return it.hora_inicio.slice(0,5) + (it.hora_fim ? '–' + it.hora_fim.slice(0,5) : '');
}
/* O papel que cada grupo dá (2.18.0, Administração › Grupos). Sem a
   tabela no banco, a lista fica vazia e nada muda na tela. */
function carregarGrupoPapeis(){
  state.grupoPapeis = state.grupoPapeis || [];
  return sb.from('grupo_papeis').select('grupo_id,papel')
    .then(r => { state.grupoPapeis = r.error ? [] : (r.data || []); }, () => { state.grupoPapeis = []; });
}
const papelDoGrupo = id => (state.grupoPapeis || []).find(x => x.grupo_id === id)?.papel || null;
const gruposComPapel = p => (state.grupoPapeis || []).filter(x => x.papel === p)
  .map(x => grupoPorId(x.grupo_id)).filter(Boolean);
/* Quem está num grupo, contando quem está num grupo abaixo dele. */
function membrosDoGrupo(g){
  return state.membros.filter(m => ['Ativo','Em pausa / avaliação'].includes(m.status) && gruposEfetivos(m).has(g));
}
function gruposDaEquipe(){
  const doCatalogo = (state.grupos || []).map(g => g.nome);
  return doCatalogo.length ? doCatalogo
    : [...new Set(state.membros.flatMap(m => m.grupos || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
/* As camadas da agenda, como as agendas da coluna do Google Agenda: as
   três primeiras são da agenda; as outras têm data sem serem dela. As
   entrevistas do PS são as que a pessoa conduz (2.17.1): só o comitê de
   seleção as vê. A Agenda e o início leem as mesmas. */
const CAMADAS_AGENDA = [
  ['eventos', 'Eventos', '#2DD4BF'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  ['marcos', 'Calendário da equipe', '#CEDC00'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  ['ausencias', 'Ausências', '#4C6FBF'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  ['entrevistas', 'Entrevistas do PS', '#4ADE97'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  ['tarefas', 'Minhas atividades', '#7FA7F2'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  ['publicacoes', 'Minhas publicações', '#A78BFA'], // auditar: ok, cor de dado ou de canvas, precisa ser literal
  ['treinamentos', 'Treinamentos a vencer', '#F5C36A'] // auditar: ok, cor de dado ou de canvas, precisa ser literal
];
const AUSENCIAS_AGENDA = { ausente:'Fora do escritório', ferias:'Férias', afastamento:'Afastamento' };
/* Os itens de um período num formato só:
     { k, camada, titulo, cor, de, ate, hi, hf (minutos), dia, ref,
       origem, href, editavel, serie, resposta, convidado, bruto }
   Os sinais de presença (no LABBIO, remoto) ficam de fora: moram em
   Equipe › Presença. espera: uma promessa a aguardar antes de ler os
   treinamentos (a do início, que os busca). */
async function carregarAgendaPessoal(de, ate, espera){
  /* no modo restrito não há tarefa, publicação nem entrevista a ler: só o calendário da equipe */
  const eu = state.restrito ? null : state.perfil?.registro ?? null;
  const lerTab = q => q.then(r => r.error ? [] : (r.data || []), () => []);
  let erro = null;
  const [itens, tarefas, pubs, ents] = await Promise.all([
    carregarItens(de, ate).catch(e => { erro = e; return []; }),
    eu ? lerTab(lerMinhasTarefas(eu, q => q.gte('prazo', de).lte('prazo', ate))) : [],
    eu && podeStudio() ? lerTab(sb.from('studio_publicacoes').select('id,codigo,titulo,status,data_publicacao,criado_por,responsavel')
      .or(`criado_por.eq.${eu},responsavel.eq.${eu}`).gte('data_publicacao', de + 'T00:00:00').lte('data_publicacao', ate + 'T23:59:59')) : [],
    /* as entrevistas do PS que a pessoa conduz: quem abriu o horário em
       Seleção › Agenda é o responsável (31.0). As tabelas do PS são só do
       comitê; sem a 31.0, a leitura falha e a camada fica vazia. */
    eu && podeSelecao() ? lerTab(sb.from('ps_slots')
      .select('id,data,hora_inicio,hora_fim,local,link_reuniao,ps_agendamentos(id,candidato:ps_candidatos(id,nome,status))')
      .eq('fase', 'entrevista').eq('criado_por_registro', eu).gte('data', de).lte('data', ate)) : [],
    espera
  ]);
  const out = [];
  const hm = t => t ? hhmmMin(t) : null;
  const cor = k => CAMADAS_AGENDA.find(c => c[0] === k)[2];
  for (const it of itens){
    if (it.origem === 'ausencia' && !AUSENCIAS_AGENDA[it.tipo]) continue;
    const camada = it.origem === 'evento' ? 'eventos' : it.origem === 'marco' ? 'marcos' : 'ausencias';
    const pessoa = it.origem === 'ausencia' && it.registro !== eu ? primeiroNome(nomeDe(it.registro)) + ': ' : '';
    out.push({ k: it.id, camada, titulo: pessoa + (it.titulo || '(sem título)'), cor: corDoItem(it),
      de: it.data_inicio, ate: it.data_fim || it.data_inicio, hi: it.dia_inteiro ? null : hm(it.hora_inicio),
      hf: it.dia_inteiro ? null : (hm(it.hora_fim) ?? (hm(it.hora_inicio) + 60)), dia: !!it.dia_inteiro || !it.hora_inicio,
      ref: it.ref, origem: it.origem, href: it.origem === 'evento' ? '#/agenda/evento/' + it.ref : it.origem === 'marco' && it.tipo === 'reuniao_geral' ? '#/acompanhamento/reunioes/' + it.data_inicio.slice(0, 4) : null,
      editavel: it.origem === 'evento' ? (it.sou_dono || podeGerir()) : it.origem === 'marco' ? (podeGerir() || it.sou_dono) : (it.registro === eu || can()),
      serie: it.serie_id && it.recorrencia !== 'Única', resposta: it.minha_resposta, convidado: it.sou_convidado, bruto: it });
  }
  tarefas.filter(t => t.prazo).forEach(t => out.push({ k:'at:' + t.id, camada:'tarefas', titulo: `${t.codigo} ${t.titulo}`, cor:cor('tarefas'),
    de:t.prazo, ate:t.prazo, dia:true, hi:null, hf:null, origem:'tarefa', href:'#/atividades/card/' + t.codigo, bruto:t }));
  pubs.filter(p => p.data_publicacao && p.status !== 'arquivada').forEach(p => {
    const d = new Date(p.data_publicacao), m = d.getHours() * 60 + d.getMinutes();
    out.push({ k:'pb:' + p.id, camada:'publicacoes', titulo: `${p.codigo} ${p.titulo}`, cor:cor('publicacoes'),
      de:isoDia(d), ate:isoDia(d), dia:false, hi:m, hf:Math.min(m + 30, 24*60), origem:'publicacao', href:'#/studio/' + p.codigo, bruto:p });
  });
  /* só o horário que tem candidato: o livre não é compromisso */
  ents.forEach(s => {
    const cands = (s.ps_agendamentos || []).map(a => a.candidato).filter(c => c && c.status !== 'desistente');
    if (!cands.length || !s.data) return;
    const hi = hm(s.hora_inicio), hf = hm(s.hora_fim) ?? hi + 30;
    out.push({ k:'ps:' + s.id, camada:'entrevistas', titulo: 'Entrevista: ' + cands.map(c => c.nome).join(', '), cor:cor('entrevistas'),
      de:s.data, ate:s.data, dia:false, hi, hf, origem:'entrevista',
      href: cands.length === 1 ? '#/selecao/candidatos/' + cands[0].id : '#/selecao/agenda',
      bruto:{ ...s, local: s.link_reuniao ? 'online' : s.local, candidatos: cands } });
  });
  (state.treMeus || []).filter(t => t.vence_em && t.vence_em.slice(0, 10) >= de && t.vence_em.slice(0, 10) <= ate).forEach(t =>
    out.push({ k:'tr:' + t.id, camada:'treinamentos', titulo: `Vence: ${t.titulo}`, cor:cor('treinamentos'),
      de:t.vence_em.slice(0, 10), ate:t.vence_em.slice(0, 10), dia:true, hi:null, hf:null, origem:'treinamento',
      href:'#/treinamentos/' + t.codigo, bruto:t }));
  return { itens: out, erro };
}

/* ---------------- o calendário do mês ----------------
   Um componente só, para a Agenda e para o Studio: a grade de seis
   semanas, de segunda a domingo, com os itens de cada dia em chips da
   cor deles. Quem usa passa os itens e o que fazer ao clicar num
   item, num dia, ou ao soltar um item arrastado num dia.
     calMesHTML({ chave, ano, mes, itens, max })
       itens: [{ id, titulo, cor, de:'AAAA-MM-DD', ate?, hora?, classe?, arrasta?,
                 pontos?: [cor…] (bolinhas antes do título), dica? (vai no title) }]
     calMesLigar(chave, { item(id, ev), dia(iso, ev), soltar(id, iso) }) */
const DIAS_SEMANA = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const MESES_LONGOS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const _calReg = {};
function inicioDaSemana(d){ const x = new Date(d); x.setHours(12,0,0,0); x.setDate(x.getDate() - (isoDow(x) - 1)); return x; }
function calMesHTML({ chave, ano, mes, itens = [], max = 3 }){
  const primeiro = new Date(ano, mes, 1, 12);
  const ini = inicioDaSemana(primeiro);
  const hoje = hojeISO();
  const porDia = {};
  itens.forEach(it => {
    const fim = it.ate && it.ate > it.de ? it.ate : it.de;
    for (let d = dataHora(it.de, 12*60); isoDia(d) <= fim; d.setDate(d.getDate() + 1)){
      const k = isoDia(d); (porDia[k] ||= []).push({ ...it, _meio: k !== it.de, _segue: k !== fim });
      if (Object.keys(porDia).length > 400) break;
    }
  });
  let cels = '';
  for (let i = 0; i < 42; i++){
    const d = new Date(ini); d.setDate(ini.getDate() + i);
    const k = isoDia(d), fora = d.getMonth() !== mes;
    const lista = (porDia[k] || []).sort((a, b) => (a.hora ? 1 : 0) - (b.hora ? 1 : 0) || String(a.hora||'').localeCompare(String(b.hora||'')));
    const vis = lista.slice(0, max);
    cels += `<div class="calm-cel${fora ? ' fora' : ''}${k === hoje ? ' hoje' : ''}${isoDow(d) > 5 ? ' fds' : ''}" data-dia="${k}">
      <button type="button" class="calm-n" data-dia-n="${k}" aria-label="${d.getDate()} de ${MESES_LONGOS[d.getMonth()]}">${d.getDate()}</button>
      ${vis.map(it => `<button type="button" class="calm-chip${it.classe ? ' ' + it.classe : ''}${it._meio ? ' meio' : ''}${it._segue ? ' segue' : ''}"
          style="--cc:${esc(it.cor || 'var(--idle)')}" data-i="${esc(it.id)}"${it.arrasta ? ' draggable="true"' : ''}
          title="${esc((it.hora ? it.hora + ' ' : '') + it.titulo + (it.dica ? ', ' + it.dica : ''))}">${it.hora && !it._meio ? `<span class="h">${esc(it.hora)}</span>` : ''}${
            it.pontos?.length ? `<span class="calm-pts">${it.pontos.map(c => `<i style="background:${esc(c)}"></i>`).join('')}</span>` : ''}${esc(it.titulo)}</button>`).join('')}
      ${lista.length > max ? `<button type="button" class="calm-mais" data-dia-n="${k}">+${lista.length - max}</button>` : ''}
    </div>`;
  }
  return `<div class="calm" data-cal="${esc(chave)}">
    <div class="calm-cab">${DIAS_SEMANA.map((d, i) => `<span class="${i > 4 ? 'fds' : ''}">${d}</span>`).join('')}</div>
    <div class="calm-grade">${cels}</div></div>`;
}
function calMesLigar(chave, acoes){
  const el = document.querySelector(`.calm[data-cal="${chave}"]`); if (!el) return;
  _calReg[chave] = acoes;
  el.addEventListener('click', e => {
    const chip = e.target.closest('.calm-chip');
    if (chip){ acoes.item?.(chip.dataset.i, e); return; }
    const n = e.target.closest('[data-dia-n]');
    if (n){ acoes.dia?.(n.dataset.diaN, e, true); return; }
    const cel = e.target.closest('.calm-cel');
    if (cel) acoes.dia?.(cel.dataset.dia, e, false);
  });
  if (!acoes.soltar) return;
  el.addEventListener('dragstart', e => { const c = e.target.closest('.calm-chip'); if (c){ e.dataTransfer.setData('text/plain', c.dataset.i); e.dataTransfer.effectAllowed = 'move'; c.classList.add('mov'); } });
  el.addEventListener('dragend', e => { e.target.closest?.('.calm-chip')?.classList.remove('mov'); el.querySelectorAll('.sobre').forEach(x => x.classList.remove('sobre')); });
  el.addEventListener('dragover', e => { const cel = e.target.closest('.calm-cel'); if (cel){ e.preventDefault(); el.querySelectorAll('.sobre').forEach(x => x !== cel && x.classList.remove('sobre')); cel.classList.add('sobre'); } });
  el.addEventListener('drop', e => { const cel = e.target.closest('.calm-cel'); if (!cel) return; e.preventDefault(); cel.classList.remove('sobre');
    const id = e.dataTransfer.getData('text/plain'); if (id) acoes.soltar(id, cel.dataset.dia); });
}

