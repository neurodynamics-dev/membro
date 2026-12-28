/* ============================================================
   PROGRESSO · #/pessoas/<registro>/progresso
   A aba da ficha com o ritmo de trabalho de uma pessoa: laboratório,
   agenda, atividades, documentos, GitHub e uso do SOMA, num período e no
   anterior. Abrem a própria pessoa, quem está acima dela na gestão e o
   Depto. de Pessoal, e é o banco que confere.

   Cada indicador tem uma meta: a marca dos melhores 10% da equipe, no que
   se compara entre pessoas, ou o histórico da própria pessoa, no que
   depende da função. A marca é um número só: nunca diz de quem é. Nenhum
   número daqui vira ocorrência.

   Os gráficos e o rosto da meta são os do Studio (UI.medidas e UI.meta).
   ============================================================ */
const prg = { base:null, reg:null, d:null, vez:0, serie:'laboratorio', mes:null, dia:null, dias:{} };
const PRG_BASES = [['1m', 'Último mês'], ['3m', '3 meses'], ['6m', '6 meses'], ['ano', 'Este ano']];
const PRG_ANTES = { '1m':'no mês anterior', '3m':'nos 3 meses anteriores', '6m':'nos 6 meses anteriores' };
const PRG_FORMA = { folha:'Folha com QR', quiosque:'Quiosque', reuniao:'QR da reunião geral' };
/* chave: [nome, unidade, casas, escala cheia, o que é, de onde vem o registro] */
const PRG_IND = {
  labio_semana:['Dias no laboratório por semana', '', 1, 0, 'Dias com check-in, divididos pelas semanas do período.'],
  aderencia:['Check-in no horário reservado', '%', 0, 100, 'Dos compromissos aceitos no LABBIO, em quantos houve check-in, de 30 minutos antes do início até o fim.'],
  respostas:['Convites respondidos', '%', 0, 100, 'Sim, talvez ou não: qualquer resposta conta.'],
  reunioes:['Presença nas reuniões gerais', '%', 0, 100, 'Falta justificada e aceita não entra na conta.'],
  no_prazo:['Atividades no prazo', '%', 0, 100, 'Das atividades concluídas que tinham prazo.'],
  concluidas:['Atividades concluídas', '', 0, 0, ''],
  mudancas:['Mudanças de prazo por atividade', '', 1, 0, 'Quantas vezes o prazo mudou, em média. Menor é melhor.'],
  ciclo:['Dias do início à conclusão', '', 0, 0, 'Mediana das atividades concluídas. Menor é melhor.'],
  documentos:['Documentos criados ou revisados', '', 0, 0, ''],
  abertos:['Documentos abertos', '', 0, 0, '', 'documentos'],
  github:['Ações no GitHub', '', 0, 0, 'Commits, pull requests, revisões e issues nos repositórios da equipe.', 'github'],
  soma_semana:['Sessões no SOMA por semana', '', 1, 0, '', 'soma'],
  entregas:['Entregas suficientes', '%', 0, 100, 'No reporte semanal da liderança.'],
  assiduidade:['Assiduidade suficiente', '%', 0, 100, 'No reporte semanal da liderança.'] };
const prgN = (v, c = 1) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits:c });
const prgUn = (n, um, varios) => `${prgN(n)} ${+n === 1 ? um : varios}`;
const prgDia = (v, op = { day:'numeric', month:'long', year:'numeric' }) => UI.data(v)?.toLocaleDateString('pt-BR', op) || '';
const prgMesCurto = v => prgDia(v, { month:'short' }).replace('.', '');
const prgQuando = () => prg.base === 'ano' ? `no mesmo período de ${+prg.d.ate.slice(0, 4) - 1}` : PRG_ANTES[prg.base];
const prgIso = (a, m, x) => `${a}-${String(m + 1).padStart(2, '0')}-${String(x).padStart(2, '0')}`;
const prgNada = t => `<p class="pes-nada">${esc(t)}</p>`;
/* o número de antes, em verde se melhorou e em vermelho se piorou */
const prgMuda = (valor, antes, op = {}) => UI.meta.mudanca({ valor, antes, casas:1, quando:prgQuando(), ...op });
const prgPar = (a, b, op) => `${prgN(a)} <small>${prgMuda(a, b, op)}</small>`;

async function prgAba(reg){
  const vez = ++prg.vez, el = $('#ficha-body'); if (prg.reg !== reg) Object.assign(prg, { reg, d:null, mes:null, dia:null, dias:{} });
  prg.base ||= (() => { try { return localStorage.getItem('nd.progresso') || '3m'; } catch(e){ return '3m'; } })(); if (!PRG_BASES.some(b => b[0] === prg.base)) prg.base = '3m';
  if (!prg.d) el.innerHTML = UI.esqueleto(6);
  const r = await pesRpc('progresso_ver', { p_registro:reg, p_base:prg.base }); if (vez !== prg.vez || !document.body.contains(el)) return;
  if (!r.ok){ el.innerHTML = r.status === 'erro' ? UI.nota('erro', `<b>Não foi possível carregar o progresso.</b><p>Confira a conexão e tente de novo.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="prgAba(${reg})">Tentar de novo</button></div>`) : UI.nota('neutra', '<b>Visível só para a própria pessoa, a gestão dela e o Depto. de Pessoal.</b>'); return; }
  prg.d = r; const de = r.antes_de.slice(0, 7); if (!prg.mes || prg.mes < de) Object.assign(prg, { mes:r.ate.slice(0, 7), dia:null });
  prgDesenhar(el);
}
function prgBase(b){ prg.base = b; try { localStorage.setItem('nd.progresso', b); } catch(e){} document.querySelectorAll('#prg-base button').forEach((x, i) => x.setAttribute('aria-pressed', PRG_BASES[i][0] === b)); $('#prg-corpo')?.setAttribute('aria-busy', 'true'); prgAba(prg.reg); }

/* ---------- os indicadores contra a meta ---------- */
function prgIndicadores(d){
  const I = {};
  for (const [k, [nome, un, casas, ate, info, fonte]] of Object.entries(PRG_IND)){
    const x = d.indicadores[k]; if (!x || x.valor == null || fonte && !d.desde[fonte] || k === 'github' && !d.conta_github) continue;
    /* sem nada agora, sem nada antes e sem marca: não há o que ler */
    if (!x.valor && x.sentido === 'mais' && !x.antes && !x.equipe && !x.historico) continue;
    const vale = v => v != null && (v > 0 || x.sentido === 'menos');
    const metas = [vale(x.equipe) && { chave:'equipe', nome:'Melhores 10% da equipe', nota:`Entre ${x.pessoas} pessoas`, valor:x.equipe }, vale(x.historico) && { chave:'historico', nome:'Histórico da pessoa', nota:'Mediana dos períodos anteriores', valor:x.historico }, vale(x.antes) && { chave:'antes', nome:'Período anterior', valor:x.antes }].filter(Boolean);
    if (x.meta_de === 'historico') metas.sort((a, b) => (b.chave === 'historico') - (a.chave === 'historico'));
    I[k] = { id:'prg-' + k, nome, valor:x.valor, un, casas, ate:ate || undefined, sentido:x.sentido, antes:x.antes, quando:prgQuando(), metas, info, periodo:`${prgDia(d.de)} a ${prgDia(d.ate)}`,
      serie:(x.serie || []).slice().reverse().map(s => ({ rotulo:d.base === 'ano' ? s.ate.slice(0, 4) : prgMesCurto(s.ate), longo:`${prgDia(s.de)} a ${prgDia(s.ate)}`, valor:s.valor })) };
  }
  return I;
}
function prgDesenhar(el){
  const d = prg.d, I = prg.ind = prgIndicadores(d), l = Object.values(I), L = d.laboratorio.agora, La = d.laboratorio.antes, A = d.agenda.agora, T = d.atividades.agora, D = d.documentos.agora, Da = d.documentos.antes, G = d.github.agora, Ga = d.github.antes, S = d.soma.agora, Sa = d.soma.antes, P = d.pendentes;
  const tem = k => d.desde[k], desde = k => tem(k) && UI.data(tem(k)) > UI.data(d.de) ? UI.info(`Registro desde ${prgDia(tem(k))}.`, 'Sobre o registro') : '', numero = (k, op) => I[k] ? UI.meta.numero(I[k], op) : '';
  const semana = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'], longos = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  el.innerHTML = `<div class="prg-topo"><div id="prg-base">${UI.recorte(PRG_BASES, prg.base, 'prgBase', 'Período')}</div><p class="n-ajuda">${esc(prgDia(d.de))} a ${esc(prgDia(d.ate))}${UI.info('A própria pessoa, a gestão dela e o Depto. de Pessoal abrem esta aba. Nenhum número daqui vira ocorrência.', 'Quem vê esta aba')}</p></div>
  <div class="n-widgets acp-w" id="prg-corpo">
    ${UI.widget({ id:'prg-metas', titulo:'Metas', luz:true, acaoHtml:UI.info('Verde alcança a meta, âmbar fica a até 20% dela, vermelho fica mais longe. A meta é a marca dos melhores 10% da equipe ou, no que depende da função, o histórico da pessoa.', 'Sobre as metas'), corpoHtml:UI.meta.placar(l) + UI.meta.mudancas(l) || prgNada('Sem indicadores no período.') })}
    ${UI.widget({ tam:'w8', id:'prg-indicadores', titulo:'Indicadores', corpoHtml:l.length ? `<ul class="n-metas">${l.map(UI.meta.linha).join('')}</ul>` : prgNada('Sem indicadores no período.') })}
    ${UI.widget({ tam:'w12', id:'prg-checkins', titulo:'Check-ins', acaoHtml:UI.info('Reservado: havia compromisso no LABBIO, ou sem lugar informado, de 30 minutos antes do início até o fim. Os outros são espontâneos.', 'Sobre reservado e espontâneo'), corpoHtml:'<div class="prg-cal"><div id="prg-mes"></div><div id="prg-dia" aria-live="polite"></div></div>' })}
    ${UI.widget({ titulo:'Horário', corpoHtml:UI.medidas.relogio(d.horas.map((v, h) => ({ rotulo:`${h} h`, longo:`Das ${h} h às ${(h + 1) % 24} h`, valor:v })), { titulo:'Check-ins por hora', escreve:v => prgUn(v, 'check-in', 'check-ins'), vazio:'Nenhum check-in no período.' }) })}
    ${UI.widget({ titulo:'Dias da semana', corpoHtml:UI.medidas.colunas(d.dias_da_semana.map((v, k) => ({ rotulo:semana[k], longo:longos[k], valor:v })), { titulo:'Dias com check-in, por dia da semana', altura:176, unidades:true, escreve:v => prgUn(v, 'dia', 'dias'), vazio:L.dias ? '' : 'Nenhum check-in no período.' }) })}
    ${UI.widget({ titulo:'Laboratório', acaoHtml:UI.info('Fim de semana e feriado não contam nem quebram a sequência. No ponto facultativo e perto de feriado, o check-in conta e a falta não quebra. A semana com um desses dias também não quebra.', 'Sobre as sequências'), corpoHtml:numero('labio_semana', { sub:'dias por semana' }) + UI.pares([['Dias com check-in', prgPar(L.dias, La.dias)], ['Reservados', L.checkins ? `${L.reservados} de ${prgUn(L.checkins, 'check-in', 'check-ins')}` : ''], ['Semanas seguidas', d.sequencia_atual ? `${d.sequencia_atual}` : 'Nenhuma'], ['Maior sequência no período', L.semanas_maior ? prgUn(L.semanas_maior, 'semana', 'semanas') : ''], ['Dias úteis seguidos', L.dias_maior || '']]) })}
    ${UI.widget({ tam:'w8', titulo:'Atividades', corpoHtml:`<div class="prg-pares"><div>${prgGrande(T.concluidas, T.concluidas === 1 ? 'concluída' : 'concluídas', prgMuda(T.concluidas, d.atividades.antes.concluidas))}${T.concluidas ? UI.medidas.barras([{ rotulo:'No prazo', valor:T.no_prazo, tom:'ok' }, { rotulo:'Fora do prazo', valor:T.fora, tom:'erro' }, { rotulo:'Sem prazo', valor:T.sem_prazo, tom:'me-fraco' }].filter(x => x.valor || x.tom !== 'me-fraco'), { titulo:'Atividades concluídas', ate:T.concluidas, unidades:true, tabela:false }) : ''}</div>
      <div>${prgGrande(P.total, P.total === 1 ? 'pendente' : 'pendentes', P.total ? `<span class="n-muda ${P.atrasadas ? 'pior' : 'melhor'}">${P.atrasadas ? prgUn(P.atrasadas, 'atrasada', 'atrasadas') : 'Nenhuma atrasada'}</span>` : '')}${P.total ? UI.medidas.barras([{ rotulo:'Na fila', valor:P.na_fila, tom:'me-fraco' }, { rotulo:'Em andamento', valor:P.fazendo, tom:'me-forte' }, { rotulo:'Em revisão', valor:P.revisao, tom:'me-forte' }], { titulo:'Atividades pendentes', ate:P.total, unidades:true, tabela:false }) : ''}</div></div>` })}
    ${UI.widget({ titulo:'Prazos', corpoHtml:T.concluidas ? `<div class="prg-pilha">${numero('no_prazo', { sub:'no prazo' })}${numero('mudancas', { sub:'mudanças por atividade' })}${numero('ciclo', { sub:'dias até concluir' })}</div>` : prgNada('Nenhuma atividade concluída.') })}
    ${UI.widget({ titulo:'Convites', corpoHtml:A.convites ? numero('respostas', { sub:'respondidos' }) + `<div class="prg-vao">${UI.medidas.barras([{ rotulo:'Sim', valor:A.sim, tom:'ok' }, { rotulo:'Talvez', valor:A.talvez, tom:'me-forte' }, { rotulo:'Não', valor:A.nao, tom:'me-fraco' }, { rotulo:'Sem resposta', valor:A.sem_resposta, tom:'erro' }], { titulo:'Respostas aos convites', ate:A.convites, unidades:true, tabela:false })}</div>` : prgNada('Nenhum convite no período.') })}
    ${UI.widget({ titulo:'Presença', corpoHtml:I.reunioes || I.aderencia ? `<div class="prg-pilha">${numero('reunioes', { sub:`${A.gerais_presente} de ${prgUn(A.gerais, 'reunião geral', 'reuniões gerais')}` })}${numero('aderencia', { sub:`check-in em ${A.com_checkin} de ${prgUn(A.aceitos_labbio, 'compromisso', 'compromissos')} no LABBIO` })}${A.gerais_justificadas ? `<p class="n-ajuda">${prgUn(A.gerais_justificadas, 'falta justificada', 'faltas justificadas')}</p>` : ''}</div>` : prgNada('Nenhuma reunião geral nem compromisso no LABBIO.') })}
    ${UI.widget({ titulo:'Uso do SOMA', acaoHtml:desde('soma'), corpoHtml:tem('soma') ? numero('soma_semana', { sub:'sessões por semana' }) + UI.pares([['Dias com acesso', prgPar(S.dias, Sa.dias)], ['Tempo médio por sessão', S.sessoes ? `${prgN(S.minutos, 0)} min` : '']]) : prgNada('Sem registro.') })}
    ${UI.widget({ tam:'w8', titulo:'GitHub', acaoHtml:d.conta_github ? desde('github') : '', corpoHtml:!d.conta_github ? prgNada('Nenhuma conta do GitHub na ficha.') : !tem('github') ? prgNada('Integração com o GitHub desligada.') : `<div class="prg-pares"><div>${UI.pares([['Commits', prgPar(G.commits, Ga.commits)], ['Pull requests', prgPar(G.prs, Ga.prs)], ['Revisões', prgPar(G.revisoes, Ga.revisoes)], ['Dias com envio', prgPar(G.dias, Ga.dias)]])}</div><div>${UI.medidas.barras(d.repos.map(x => ({ rotulo:x.repo.split('/').pop(), valor:x.n })), { titulo:'Ações por repositório', vazio:'Nenhuma ação no período.', tabela:false })}</div></div>` })}
    ${UI.widget({ titulo:'Documentos', corpoHtml:UI.pares([['Criados', prgPar(D.criados, Da.criados)], ['Novas versões', prgPar(D.revisoes, Da.revisoes)], ['Revisados', prgPar(D.revisados, Da.revisados)], ['Abertos', tem('documentos') ? prgPar(D.abertos, Da.abertos) : '']]) })}
    ${UI.widget({ tam:I.entregas ? 'w8' : 'w12', titulo:'Últimos 12 meses', corpoHtml:`<div id="prg-serie">${UI.recorte([['laboratorio', 'Laboratório'], ['atividades', 'Atividades'], ['github', 'GitHub'], ['soma', 'SOMA']], prg.serie, 'prgSerie', 'Indicador')}</div><div id="prg-hist">${prgHist()}</div>` })}
    ${I.entregas ? UI.widget({ titulo:'Reporte da liderança', corpoHtml:`<div class="prg-pilha">${numero('entregas', { sub:'entregas suficientes' })}${numero('assiduidade', { sub:'assiduidade suficiente' })}<p class="n-ajuda">${prgUn(d.gestor.agora.semanas, 'semana avaliada', 'semanas avaliadas')}</p></div>` }) : ''}
  </div>`;
  prgCalendario(); prgPainelDia();
}
const prgGrande = (n, un, subHtml) => `<div class="prg-grande"><b>${esc(n)}</b><span>${esc(un)}</span>${subHtml || ''}</div>`;

/* ---------- o mês e o dia ----------
   Um círculo por dia, na medida dos check-ins. O dia escolhido abre ao
   lado: cada check-in, com a hora e a forma, cruzado com a agenda. */
function prgDiasDoMes(mes){
  const [a, m] = mes.split('-').map(Number), cal = prg.d.calendario, ate = prg.d.ate;
  return Array.from({ length:new Date(a, m, 0).getDate() }, (_, i) => { const dia = prgIso(a, m - 1, i + 1), c = cal[dia] || {}, n = c.n || 0, r = c.r || 0;
    return { dia, n, r, f:c.f || 0, valor:n, tom:r ? 'me-forte' : 'me-fraco', marcas:[...Array(Math.min(r, 3)).fill('ok'), ...(c.f ? ['erro'] : [])], futuro:dia > ate, hoje:dia === ate, escolhido:dia === prg.dia, rotulo:prgDia(dia, { weekday:'long', day:'numeric', month:'long' }),
      dica:[n ? prgUn(n, 'check-in', 'check-ins') : 'Nenhum check-in', r && prgUn(r, 'reservado', 'reservados'), c.f && 'compromisso sem check-in'].filter(Boolean).join(', ') }; });
}
function prgCalendario(){
  const el = $('#prg-mes'); if (!el) return; const de = prg.d.antes_de.slice(0, 7), ate = prg.d.ate.slice(0, 7), foco = el.contains(document.activeElement) && document.activeElement.dataset.i;
  const seta = (passo, nome, icone, fim) => `<button type="button" class="n-bic" aria-label="${nome}" onclick="prgMes(${passo})"${fim ? ' disabled' : ''}>${UI.ic(icone)}</button>`;
  el.innerHTML = `<div class="prg-mes-topo">${seta(-1, 'Mês anterior', 'voltar', prg.mes <= de)}<h3>${esc(prgDia(prg.mes + '-01', { month:'long', year:'numeric' }))}</h3>${seta(1, 'Próximo mês', 'ir', prg.mes >= ate)}</div>`
    + UI.medidas.mes(prgDiasDoMes(prg.mes), { titulo:`Check-ins em ${prgDia(prg.mes + '-01', { month:'long', year:'numeric' })}`, ate:2, aoEscolher:'prgDiaAbrir', tabela:false, legendaHtml:'<p class="n-me-leg"><span><i class="disco" style="--c:var(--me-forte)"></i>Dia com reserva</span><span><i class="disco" style="--c:var(--me-fraco)"></i>Só espontâneo</span><span><i style="--c:var(--ok)"></i>Check-in reservado</span><span><i style="--c:var(--erro)"></i>Compromisso sem check-in</span></p>' });
  if (foco != null && foco !== false) el.querySelector(`.n-me-dia[data-i="${foco}"]`)?.focus({ preventScroll:true });
}
function prgMes(passo){ const [a, m] = prg.mes.split('-').map(Number), n = new Date(a, m - 1 + passo, 1); prg.mes = prgIso(n.getFullYear(), n.getMonth(), 1).slice(0, 7); prg.dia = null; prgCalendario(); prgPainelDia(); const bt = $('#prg-mes')?.querySelectorAll('.prg-mes-topo button')[passo < 0 ? 0 : 1]; (bt?.disabled ? $('#prg-mes').querySelector('button:not(:disabled)') : bt)?.focus({ preventScroll:true }); }
function prgDiaAbrir(dia){ prg.dia = prg.dia === dia ? null : dia; prgCalendario(); prgPainelDia(); }
async function prgPainelDia(){
  const el = $('#prg-dia'), dia = prg.dia; if (!el) return;
  if (!dia){ el.innerHTML = prgResumoMes(); return; }
  const topo = `<div class="prg-dia-topo"><h3>${esc(prgDia(dia, { weekday:'long', day:'numeric', month:'long' }).replace(/^./, c => c.toUpperCase()))}</h3><button type="button" class="n-bic" aria-label="Fechar o dia" onclick="prgDiaAbrir('${dia}')">${UI.ic('fechar')}</button></div>`;
  const chave = `${prg.reg}|${dia}`; let r = prg.dias[chave];
  if (!r){ el.innerHTML = topo + UI.esqueleto(3); r = await pesRpc('progresso_dia', { p_registro:prg.reg, p_dia:dia }); if (prg.dia !== dia || !document.body.contains(el)) return; if (r.ok) prg.dias[chave] = r; }
  if (!r.ok){ el.innerHTML = topo + UI.nota('erro', '<b>Não foi possível carregar o dia.</b><p>Confira a conexão e escolha o dia de novo.</p>'); return; }
  const ci = r.checkins.map(c => UI.item({ iconeHtml:`<b class="prg-hora">${esc(UI.hora(c.em))}</b>`, titulo:PRG_FORMA[c.origem] || 'Check-in', detalhe:c.reservado ? c.compromisso || 'Compromisso reservado' : 'Nenhum compromisso no laboratório', quebra:true, fimHtml:UI.estado(c.reservado ? 'aprovado' : 'rascunho', c.reservado ? 'Reservado' : 'Espontâneo') }));
  const RESP = { vou:['aprovado', 'Aceito'], talvez:['espera', 'Talvez'], pendente:['espera', 'Sem resposta'] };
  const ag = r.agenda.map(a => { const sit = a.checkin ? ['aprovado', 'Com check-in'] : a.labbio && a.passou && a.resposta === 'vou' ? ['recusado', 'Sem check-in'] : RESP[a.resposta] || RESP.pendente;
    return UI.item({ ...(a.evento ? { href:'#/agenda/evento/' + a.evento } : {}), iconeHtml:`<b class="prg-hora">${esc(a.inicio)}</b>`, titulo:a.titulo || 'Compromisso reservado', detalhe:[`até ${a.fim}`, a.sala].filter(Boolean).join(', '), quebra:true, fimHtml:UI.estado(...sit) }); });
  const mais = [r.atividades && prgUn(r.atividades, 'atividade concluída', 'atividades concluídas'), r.documentos && prgUn(r.documentos, 'documento enviado', 'documentos enviados'), r.github && prgUn(r.github, 'ação no GitHub', 'ações no GitHub'), r.soma_minutos && `${prgN(r.soma_minutos, 0)} min no SOMA`].filter(Boolean);
  el.innerHTML = topo + `<h4>Check-ins</h4>${UI.lista(ci, prgNada('Nenhum check-in.'))}<h4>Agenda</h4>${UI.lista(ag, prgNada('Nenhum compromisso.'))}${mais.length ? `<h4>No mesmo dia</h4><p class="prg-frase">${esc(mais.join(', '))}.</p>` : ''}`;
}
/* sem dia escolhido, o mês inteiro, ao lado do anterior */
function prgResumoMes(){
  const parcial = prg.mes === prg.d.ate.slice(0, 7), ate = +prg.d.ate.slice(8), soma = m => prgDiasDoMes(m).filter((x, i) => !parcial || i < ate).reduce((t, x) => ({ dias:t.dias + (x.n ? 1 : 0), n:t.n + x.n, r:t.r + x.r, f:t.f + x.f }), { dias:0, n:0, r:0, f:0 }), a = soma(prg.mes), [y, m] = prg.mes.split('-').map(Number), ant = new Date(y, m - 2, 1), k = prgIso(ant.getFullYear(), ant.getMonth(), 1).slice(0, 7), b = k >= prg.d.antes_de.slice(0, 7) ? soma(k) : null;
  /* o mês que ainda corre se compara com o anterior até o mesmo dia */
  const q = { quando:`${parcial ? `até ${Math.min(ate, new Date(y, m - 1, 0).getDate())} de` : 'em'} ${prgDia(k + '-01', { month:'long' })}` }, linha = (v, x, sentido) => `${prgN(v)}${b ? ` <small>${prgMuda(v, x, { ...q, ...(sentido ? { sentido } : {}) })}</small>` : ''}`;
  return `<div class="prg-dia-topo"><h3>Resumo do mês</h3></div>${UI.pares([['Dias com check-in', linha(a.dias, b?.dias)], ['Check-ins', linha(a.n, b?.n)], ['Reservados', linha(a.r, b?.r)], ['Espontâneos', prgN(a.n - a.r)], ['Compromissos sem check-in', linha(a.f, b?.f, 'menos')]])}<p class="n-ajuda">Escolha um dia para ver cada check-in e a agenda.</p>`;
}

/* ---------- os doze meses ---------- */
const PRG_UN = { laboratorio:['dia com check-in', 'dias com check-in'], atividades:['atividade concluída', 'atividades concluídas'], github:['ação no GitHub', 'ações no GitHub'], soma:['sessão', 'sessões'] };
function prgHist(){
  const l = prg.d.meses, u = PRG_UN[prg.serie], v = l.slice(0, -1).map(m => m[prg.serie]).filter(x => x > 0).sort((a, b) => a - b), meio = v.length > 1 ? v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2 : 0;
  return UI.medidas.colunas(l.map((m, i) => ({ rotulo:prgMesCurto(m.mes), longo:prgDia(m.mes, { month:'long', year:'numeric' }), valor:m[prg.serie], tom:!meio || !m[prg.serie] || i === l.length - 1 ? 'me-fraco' : m[prg.serie] >= meio ? 'ok' : m[prg.serie] >= meio * .8 ? 'atencao' : 'erro' })),
    { titulo:`${u[1].replace(/^./, c => c.toUpperCase())}, por mês`, altura:170, escreve:x => prgUn(x, ...u), meta:meio ? { valor:meio, nome:`Mediana dos meses anteriores: ${prgUn(meio, ...u)}` } : null, vazio:'Sem registro nos últimos 12 meses.' });
}
function prgSerie(k){ prg.serie = k; document.querySelectorAll('#prg-serie button').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('onclick').includes(`'${k}'`)))); $('#prg-hist').innerHTML = prgHist(); }
