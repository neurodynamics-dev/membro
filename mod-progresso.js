/* ============================================================
   PROGRESSO · #/pessoas/<registro>/progresso
   A aba da ficha com o ritmo de trabalho de uma pessoa: laboratório,
   agenda, atividades, documentos, GitHub e uso do SOMA, num período e no
   anterior. Só a própria pessoa e quem está acima dela na gestão abrem, e
   é o banco que confere. Não há nota, posição nem comparação entre pessoas,
   e nenhum número daqui vira ocorrência.
   ============================================================ */
const prg = { base:null, reg:null, d:null, vez:0, serie:'laboratorio' };
const PRG_BASES = [['1m', 'Último mês'], ['3m', '3 meses'], ['6m', '6 meses'], ['ano', 'Este ano']];
const PRG_ANTES = { '1m':'mês anterior', '3m':'3 meses anteriores', '6m':'6 meses anteriores' };
const prgN = (v, c = 1) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits:c });
const prgUn = (n, um, varios) => `${prgN(n)} ${+n === 1 ? um : varios}`;
const prgPc = (a, b) => b ? Math.round(a / b * 100) : null;
/* "48 nos 3 meses anteriores": o número de antes, sem dizer se é bom ou ruim */
const prgAntes = (v, un = '') => v == null ? '' : `${prgN(v)}${un} ${prg.base === '1m' || prg.base === 'ano' ? 'no' : 'nos'} ${prg.base === 'ano' ? `mesmo período de ${+prg.d.ate.slice(0, 4) - 1}` : PRG_ANTES[prg.base]}`;

async function prgAba(reg){
  const vez = ++prg.vez, el = $('#ficha-body'); if (prg.reg !== reg){ prg.reg = reg; prg.d = null; }
  prg.base ||= (() => { try { return localStorage.getItem('nd.progresso') || '3m'; } catch(e){ return '3m'; } })(); if (!PRG_BASES.some(b => b[0] === prg.base)) prg.base = '3m';
  if (!prg.d) el.innerHTML = UI.esqueleto(6);
  const r = await pesRpc('progresso_ver', { p_registro:reg, p_base:prg.base }); if (vez !== prg.vez || !document.body.contains(el)) return;
  if (!r.ok){ el.innerHTML = r.status === 'erro' ? UI.nota('erro', `<b>Não foi possível carregar o progresso.</b><p>Confira a conexão e tente de novo.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="prgAba(${reg})">Tentar de novo</button></div>`) : UI.nota('neutra', '<b>Visível só para a própria pessoa e a gestão dela.</b>'); return; }
  prg.d = r; prgDesenhar(el);
}
function prgBase(b){ prg.base = b; try { localStorage.setItem('nd.progresso', b); } catch(e){} document.querySelectorAll('#prg-base button').forEach((x, i) => x.setAttribute('aria-pressed', PRG_BASES[i][0] === b)); $('#prg-corpo')?.setAttribute('aria-busy', 'true'); prgAba(prg.reg); }

function prgDesenhar(el){
  const d = prg.d, L = d.laboratorio.agora, La = d.laboratorio.antes, A = d.agenda.agora, T = d.atividades.agora, Ta = d.atividades.antes, D = d.documentos.agora, Da = d.documentos.antes, G = d.github.agora, Ga = d.github.antes, S = d.soma.agora, Sa = d.soma.antes, P = d.pendentes, R = d.gestor.agora;
  const respondeu = A.convites - A.sem_resposta, tem = k => d.desde[k], desde = k => tem(k) ? UI.data(tem(k)) > UI.data(d.de) ? `Registro desde ${acpDiaPrg(tem(k))}.` : '' : 'Sem registro.';
  el.innerHTML = `<div class="prg-topo"><div id="prg-base">${UI.recorte(PRG_BASES, prg.base, 'prgBase', 'Período')}</div><p class="n-ajuda">${esc(acpDiaPrg(d.de))} a ${esc(acpDiaPrg(d.ate))}${UI.info('Só a própria pessoa e a gestão dela abrem esta aba. Nenhum número daqui vira ocorrência.', 'Quem vê esta aba')}</p></div>
  <div class="n-widgets acp-w" id="prg-corpo">
    ${UI.widget({ titulo:'Laboratório', luz:true, corpoHtml:`<div class="acp-num"><b>${L.dias}</b><span>${L.dias === 1 ? 'dia com check-in' : 'dias com check-in'}, ${prgN(L.por_semana)} por semana</span></div><p class="fim">${[prgAntes(La.dias), d.sequencia_atual > 1 ? `${d.sequencia_atual} semanas seguidas` : ''].filter(Boolean).join('. ')}</p>` })}
    ${UI.widget({ tam:'w8', titulo:'Check-ins', corpoHtml:prgMeses(d) })}
    ${UI.widget({ tam:'w8', titulo:'Horário de chegada', corpoHtml:L.dias ? prgHoras(d) : prgNada('Nenhum check-in no período.') })}
    ${UI.widget({ titulo:'Sequências', corpoHtml:UI.pares([['Atual', esc(prgUn(d.sequencia_atual, 'semana', 'semanas'))], ['Maior no período', L.semanas_maior > d.sequencia_atual ? esc(prgUn(L.semanas_maior, 'semana', 'semanas')) : ''], ['Dias úteis seguidos', L.dias_maior], ['Dia mais frequente', L.dias ? ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'][d.dias_da_semana.indexOf(Math.max(...d.dias_da_semana))] : '']]) })}
    ${UI.widget({ tam:'w8', titulo:'Atividades', corpoHtml:`<div class="prg-pares"><div>${prgGrande(T.concluidas, T.concluidas === 1 ? 'concluída' : 'concluídas', prgAntes(Ta.concluidas))}${T.concluidas ? UI.fatias([{ nome:'No prazo', v:T.no_prazo, tom:'ok' }, { nome:'Fora do prazo', v:T.fora, tom:'atencao' }, { nome:'Sem prazo', v:T.sem_prazo, cor:3 }].filter(x => x.v), { rotulo:'Atividades concluídas' }) : ''}</div>
      <div>${prgGrande(P.total, P.total === 1 ? 'pendente' : 'pendentes', P.atrasadas ? prgUn(P.atrasadas, 'atrasada', 'atrasadas') : 'Nenhuma atrasada')}${P.total ? UI.fatias([{ nome:'Na fila', v:P.na_fila, cor:3 }, { nome:'Em andamento', v:P.fazendo, cor:1 }, { nome:'Em revisão', v:P.revisao, cor:2 }].filter(x => x.v), { rotulo:'Atividades pendentes' }) : ''}</div></div>` })}
    ${UI.widget({ titulo:'Prazos', corpoHtml:UI.pares([['No prazo', prgPc(T.no_prazo, T.no_prazo + T.fora) == null ? '' : `${prgPc(T.no_prazo, T.no_prazo + T.fora)}%`], ['Mudanças de prazo, em média', T.concluidas ? prgN(T.mudancas_de_prazo) : ''], ['Do início à conclusão', T.ciclo_dias == null ? '' : prgUn(T.ciclo_dias, 'dia', 'dias')]]) || prgNada('Nenhuma atividade concluída.') + (T.concluidas ? '' : prgNada('Nenhuma atividade concluída.')) })}
    ${UI.widget({ tam:'w8', titulo:'Agenda', corpoHtml:A.convites ? `<div class="prg-pares"><div>${prgGrande(`${prgPc(respondeu, A.convites)}%`, 'dos convites respondidos', prgUn(A.convites, 'convite', 'convites'))}</div><div>${UI.fatias([{ nome:'Sim', v:A.sim, tom:'ok' }, { nome:'Talvez', v:A.talvez, cor:2 }, { nome:'Não', v:A.nao, cor:3 }, { nome:'Sem resposta', v:A.sem_resposta, tom:'atencao' }].filter(x => x.v), { rotulo:'Respostas aos convites' })}</div></div>` : prgNada('Nenhum convite no período.') })}
    ${UI.widget({ titulo:'Presença', corpoHtml:UI.pares([['Reuniões gerais', A.gerais ? `${A.gerais_presente} de ${A.gerais}${A.gerais_justificadas ? `, ${prgUn(A.gerais_justificadas, 'justificada', 'justificadas')}` : ''}` : 'Nenhuma'], ['Convites aceitos no LABBIO', A.aceitos_labbio ? `Check-in em ${A.com_checkin} de ${A.aceitos_labbio}` : 'Nenhum']]) })}
    ${UI.widget({ tam:'w8', titulo:'GitHub', acaoHtml:d.conta_github && desde('github') ? UI.info(desde('github'), 'Sobre o registro do GitHub') : '', corpoHtml:!d.conta_github ? prgNada('Nenhuma conta do GitHub na ficha.') : !tem('github') ? prgNada('Integração com o GitHub desligada.') : `<div class="prg-pares"><div>${UI.metricas([[G.commits, 'Commits', { sub:prgAntes(Ga.commits) }], [G.prs, 'Pull requests', { sub:prgAntes(Ga.prs) }], [G.revisoes, 'Revisões', { sub:prgAntes(Ga.revisoes) }], [G.dias, 'Dias com envio', { sub:prgAntes(Ga.dias) }]])}</div><div>${d.repos.length ? UI.barras(d.repos.map(x => ({ nome:x.repo.split('/').pop(), v:x.n })), { rotulo:'Repositórios com mais ações' }) : ''}</div></div>` })}
    ${UI.widget({ titulo:'Documentos', corpoHtml:UI.pares([['Criados', prgPar(D.criados, Da.criados)], ['Novas versões', prgPar(D.revisoes, Da.revisoes)], ['Revisados', prgPar(D.revisados, Da.revisados)], ['Abertos', tem('documentos') ? prgPar(D.abertos, Da.abertos) : '']]) })}
    ${UI.widget({ tam:'w8', titulo:'Últimos 12 meses', corpoHtml:`<div id="prg-serie">${UI.recorte([['laboratorio', 'Laboratório'], ['atividades', 'Atividades'], ['github', 'GitHub'], ['soma', 'SOMA']], prg.serie, 'prgSerie', 'Indicador')}</div><div id="prg-hist">${prgHist()}</div>` })}
    ${UI.widget({ titulo:'Uso do SOMA', acaoHtml:desde('soma') && tem('soma') ? UI.info(desde('soma'), 'Sobre o registro do SOMA') : '', corpoHtml:tem('soma') ? UI.pares([['Sessões por semana', prgPar(S.por_semana, Sa.por_semana)], ['Tempo médio por sessão', S.sessoes ? `${prgN(S.minutos, 0)} min` : ''], ['Dias com acesso', prgPar(S.dias, Sa.dias)]]) : prgNada('Sem registro.') })}
    ${R.semanas ? UI.widget({ tam:'w12', titulo:'Reporte da liderança', corpoHtml:UI.barras([{ nome:'Entregas suficientes', v:R.entregas, texto:`${R.entregas} de ${prgUn(R.semanas, 'semana', 'semanas')}` }, { nome:'Assiduidade suficiente', v:R.assiduidade, texto:`${R.assiduidade} de ${prgUn(R.semanas, 'semana', 'semanas')}` }], { max:R.semanas, rotulo:'Avaliações semanais da liderança' }) }) : ''}
  </div>`;
}
const acpDiaPrg = v => UI.data(v)?.toLocaleDateString('pt-BR', { day:'numeric', month:'long', year:'numeric' }) || '';
const prgNada = t => `<p class="pes-nada">${esc(t)}</p>`;
const prgPar = (a, b) => `${prgN(a)} <small>${esc(prgAntes(b))}</small>`;
const prgGrande = (n, un, sub) => `<div class="prg-grande"><b>${esc(n)}</b><span>${esc(un)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;

/* um mês ao lado do outro, com um quadrado por dia: vazio, um check-in ou mais */
function prgMeses(d){
  const ate = UI.data(d.ate), n = { '1m':2, '3m':3, '6m':6, ano:ate.getMonth() + 1 }[d.base], cal = d.calendario, iso = (a, m, x) => `${a}-${String(m + 1).padStart(2, '0')}-${String(x).padStart(2, '0')}`;
  return `<div class="prg-meses${n > 3 ? ' muitos' : ''}">${Array.from({ length:n }, (_, i) => new Date(ate.getFullYear(), ate.getMonth() - n + 1 + i, 1)).map(m => { const a = m.getFullYear(), k = m.getMonth(), fim = new Date(a, k + 1, 0).getDate(), vazio = (m.getDay() + 6) % 7; let dias = 0, h = '';
    for (let x = 1; x <= fim; x++){ const c = iso(a, k, x), q = cal[c] || 0; if (q) dias++; h += `<i${q ? ` class="${q > 1 ? 'n2' : 'n1'}"` : c > d.ate ? ' class="futuro"' : ''}${c === d.ate ? ' data-hoje' : ''} title="${UI.dataCurta(c)}${q ? `: ${q} ${q === 1 ? 'check-in' : 'check-ins'}` : ''}">${x}</i>`; }
    const nome = m.toLocaleDateString('pt-BR', { month:n > 3 ? 'short' : 'long' }).replace('.', '');
    return `<div class="prg-mes" role="img" aria-label="${esc(`${m.toLocaleDateString('pt-BR', { month:'long', year:'numeric' })}: ${dias} ${dias === 1 ? 'dia' : 'dias'} com check-in`)}"><p><b>${esc(nome)}</b><span>${dias} ${dias === 1 ? 'dia' : 'dias'}</span></p><div class="prg-dias" style="--ini:${vazio + 1}">${h}</div></div>`; }).join('')}</div>`;
}
function prgHoras(d){
  const de = d.horas.findIndex(x => x), ate = 23 - d.horas.slice().reverse().findIndex(x => x), h = d.horas.slice(de, ate + 1), mx = Math.max(...d.horas), i = d.horas.indexOf(mx);
  return `<p class="prg-frase">Mais frequente das ${i} h às ${i + 1} h</p>` + UI.colunas({ rotulo:'Check-ins por hora', pontos:h.map((_, k) => `${de + k} h`), series:[{ nome:'Check-ins', valores:h }], altura:150 });
}
const PRG_UN = { laboratorio:'dias com check-in', atividades:'atividades concluídas', github:'ações no GitHub', soma:'sessões' };
const prgHist = () => UI.colunas({ rotulo:`${PRG_UN[prg.serie]}, por mês`, pontos:prg.d.meses.map(m => UI.data(m.mes).toLocaleDateString('pt-BR', { month:'short' }).replace('.', '')), series:[{ nome:PRG_UN[prg.serie], valores:prg.d.meses.map(m => m[prg.serie]) }], altura:190 });
function prgSerie(k){ prg.serie = k; document.querySelectorAll('#prg-serie button').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('onclick').includes(`'${k}'`)))); $('#prg-hist').innerHTML = prgHist(); }
