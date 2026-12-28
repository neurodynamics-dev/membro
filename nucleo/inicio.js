/* ============================================================
   INÍCIO
   No alto, o quadro de avisos da equipe. Depois, o que espera pela pessoa,
   num mosaico que se arruma sozinho: o que mais precisa dela vem primeiro,
   grande e na área de cor; o que zerou vira uma linha. Embaixo, a semana,
   os sistemas, as publicações e a presença.
   ============================================================ */
const inicio = { atuais:null, decididos:null, concluidas:null, semana:0, pedido:0, itens:[], erro:null, ini:null, treinos:null, tarefas:null, pedidos:null, fila:null, foto:null, relogio:null };
const saudacao = (h = new Date().getHours()) => h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
async function pageHome(){
  if (state.restrito) return pageHomeRestrito();
  const nome = primeiroNome(state.perfil.nome || state.membros.find(m => m.registro === state.perfil.registro)?.nome);
  const w = (id, titulo, tam, corpo = UI.esqueleto(3)) => `<section class="n-widget ${tam}" id="${id}"><header><h2>${titulo}</h2></header>${corpo}</section>`;
  $('#main').innerHTML = `
    ${UI.cab({ titulo:`${saudacao()}${nome ? ', ' + nome : ''}`, guiaHtml:'<span id="ini-resumo" aria-live="polite">&nbsp;</span>' })}
    <section id="sec-board" aria-label="Quadro de avisos" hidden></section>
    <div id="sec-pend" class="n-mosaico" style="--alt:${alturaDoInicio()}"><section class="n-widget g" style="grid-column:span 6;grid-row:span 2">${UI.esqueleto(4)}</section>${('<section class="n-widget" style="grid-column:span 3">' + UI.esqueleto(2) + '</section>').repeat(4)}</div>
    <div class="n-widgets">
      ${w('card-semana', 'Esta semana', 'w12', UI.esqueleto(2))}
      ${w('card-links', 'Abrir', 'w3', UI.esqueleto(4))}
      ${w('card-feed', 'Publicações', 'w4')}
      ${w('card-placar', 'No LABBIO', 'w5')}
    </div>`;
  carregarBoard();
  inicio.treinos = carregarTreinamentosMeus();
  carregarLinksInicio();
  carregarFeedInicio();
  carregarPlacarInicio();
  await carregarPendenciasInicio();
}

/* A altura do mosaico na última visita, nesta largura de tela: guardar o lugar
   evita que o resto da página pule quando ele chega. Na primeira, a tela inteira. */
const alturaDoInicio = () => { let v; try { v = (localStorage.getItem('nd.ini.alt') || '').split(':'); } catch(e){} return v?.[0] === String(innerWidth) && +v[1] > 0 ? `${+v[1]}px` : '100svh'; };
function soltarAlturaDoInicio(el){
  el.style.removeProperty('--alt');
  try { localStorage.setItem('nd.ini.alt', `${innerWidth}:${Math.round(el.offsetHeight)}`); } catch(e){}
}

/* ---------- o que espera a pessoa ---------- */
/* sempre da semana de hoje, mesmo com outra semana à mostra no calendário */
const eventosDeHoje = () => { const h = hojeISO(); return (inicio.atuais || []).filter(i => i.de <= h && i.ate >= h && !i.dia && i.hi != null && i.resposta !== 'nao').sort((a, b) => a.hi - b.hi); };
const convitesSemResposta = () => { const h = hojeISO(); return (inicio.atuais || []).filter(i => i.camada === 'eventos' && i.convidado && i.resposta === 'pendente' && i.ate >= h).sort((a, b) => a.de.localeCompare(b.de) || (a.hi ?? 0) - (b.hi ?? 0)); };
const fimDoEvento = i => Math.min(i.hf ?? i.hi + 60, 1439);
const minutosAgora = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

/* Cada fonte chega na sua hora. O mosaico espera um pouco pelas primeiras,
   desenha com o que há e se rearruma quando as outras chegam. */
async function carregarPendenciasInicio(){
  const eu = state.perfil?.registro, m = eu ? state.membros.find(x => x.registro === eu) : null, vazio = () => null;
  const rpc = (nome, p) => sb.rpc(nome, p).then(r => r.error || r.data?.status !== 'ok' ? null : r.data, vazio);
  const fontes = [
    carregarSemana(0),
    eu ? lerCaixa() : null,
    eu ? lerMinhasTarefas(eu).then(r => { inicio.tarefas = r.error ? null : (r.data || []).filter(t => t.status !== 'backlog'); }, vazio) : null,
    eu ? rpc('pedidos_meus', { p_estado:'andamento' }).then(async d => { inicio.pedidos = d ? d.pedidos || [] : await pedidosDeAntes(eu); }) : null,
    eu && (can() || podeGerir()) ? rpc('pedidos_atendimento', { p:{ limite:20 } }).then(d => { inicio.fila = d?.vejo_todos ? d : null; }) : null,
    m ? temFoto(m).then(f => { inicio.foto = f; }, vazio) : null,
    eu ? lerFeitos(eu) : null
  ].map(f => Promise.resolve(f).then(() => { if (inicio.pronto) desenharPendencias(); }, () => {}));
  inicio.pronto = false;
  await Promise.race([Promise.all(fontes), new Promise(ok => setTimeout(ok, 1200))]);
  inicio.pronto = true;
  desenharPendencias();
  /* a hora anda: o compromisso que se aproxima sobe sozinho */
  clearInterval(inicio.relogio);
  inicio.relogio = setInterval(() => { if (!$('#sec-pend')) return clearInterval(inicio.relogio); if (!document.hidden) desenharPendencias(); }, 60e3);
  await Promise.all(fontes);
  const el = $('#sec-pend'); if (el) soltarAlturaDoInicio(el);
}
/* o que a pessoa já resolveu nos últimos sete dias: é o que enche a frente
   de onda dos blocos. Sem a resposta do banco, o bloco fica sem ela. */
async function lerFeitos(eu){
  const desde = new Date(Date.now() - 7 * 864e5), iso = desde.toISOString();
  const [r, t] = await Promise.all([sb.rpc('caixa_resolvidos', { p_limite:50 }).then(x => x, () => ({})),
    sb.from('atividades').select('id').eq('status', 'concluida').eq('responsavel', eu).gte('concluida_em', iso).limit(200).then(x => x, () => ({}))]);
  inicio.decididos = r.data?.itens ? r.data.itens.filter(i => i.resolvido_em && new Date(i.resolvido_em) >= desde).length : null;
  inicio.concluidas = t.error || !t.data ? null : t.data.length;
}
document.addEventListener('caixa', () => { if (!inicio.pronto) return; desenharPendencias(); const eu = state.perfil?.registro; if (eu) lerFeitos(eu).then(desenharPendencias); });
/* sem as funções da 3.0.0, os pedidos abertos vêm da tabela de sempre */
const pedidosDeAntes = eu => sb.from('portal_solicitacoes').select('id,protocolo,titulo,status,criado_em').eq('registro', eu).in('status', ['aberta', 'em_analise']).order('criado_em', { ascending:false })
  .then(r => (r.data || []).map(p => ({ ...p, estado:p.status, etapa:null, com:[] })), () => null);

/* quem pesa mais aparece antes: o tipo dá a base; o atraso, o prazo de hoje e a quantidade somam */
const pesoDe = (base, l) => base + (l.some(i => i.atrasado) ? 40 : 0) + (l.some(i => i.vence_em && isoDia(new Date(i.vence_em)) === hojeISO()) ? 15 : 0) + Math.min(l.length, 9);
/* "3 pedidos", "1 evento": quantos de cada tipo, com a cor do assunto e o caminho para só aqueles */
function tiposDe(l){
  const c = new Map(); l.forEach(i => c.set(i.tipo, (c.get(i.tipo) || 0) + 1));
  return [...c].sort((a, b) => b[1] - a[1]).map(([t, n]) => [n, caixaNome(t, n), '#/caixa?tipo=' + t, UI.tomDe(CAIXA_ICONE[t])]);
}
const quandoDe = i => i.vence_em ? UI.prazo(i.vence_em) : i.desde ? UI.quando(i.desde) : '';
const atrasoDe = l => { const n = l.filter(i => i.atrasado).length; return n ? `<span class="erro">${n === l.length && n === 1 ? 'fora do prazo' : `${n} fora do prazo`}</span>` : ''; };
const numeroMz = (n, un, extraHtml = '') => `<p class="n-mz-n">${esc(String(n))}<small>${esc(un)}${extraHtml ? `<br>${extraHtml}` : ''}</small></p>`;
const peMz = (titulo, detalhe, tarde) => `<div class="n-mz-pe"><b>${esc(titulo)}</b><span class="${tarde ? 'cx-atraso' : ''}">${esc(detalhe)}</span></div>`;
const linhaMz = (i, k) => { const decide = i.acao?.tipo === 'decidir';
  return `<li data-id="${esc(i.id)}" data-tipo="${esc(i.tipo)}">${i.de ? UI.retrato(i.de) : UI.quadro(CAIXA_ICONE[i.tipo] || 'caixa')}<div><b>${esc(i.titulo)}</b><small>${esc(i.detalhe || '')}${i.detalhe && quandoDe(i) ? ', ' : ''}<span class="${i.atrasado ? 'erro' : ''}">${esc(quandoDe(i))}</span></small></div>
    ${decide ? `<button type="button" class="btn ${k ? 'ghost' : 'solid'} mini" onclick="decidirNoInicio('${esc(i.id)}')" aria-haspopup="dialog">${esc(i.verbo || 'Decidir')}</button>` : `<a class="btn ${k ? 'ghost' : 'solid'} mini" href="${esc(i.href)}">${esc(i.verbo || 'Abrir')}</a>`}</li>`; };
/* o corpo de um bloco que é uma lista da Caixa, nos quatro tamanhos */
/* quanto já andou: feitas nos últimos sete dias, sobre elas mais o que falta */
const faixaFeita = (feito, falta, um, mais, viva) => feito && falta ? UI.onda(feito / (feito + falta), { faixa:true, viva, texto:`${feito} ${feito === 1 ? um : mais} em 7 dias`, fim:`${feito} de ${feito + falta}` }) : '';
function corpoDaCaixa(l, un, unG, faixa, desenho){
  faixa ||= () => '';
  return f => { const t = tiposDe(l), p = l[0];
    if (f === 'g') return `${numeroMz(l.length, l.length === 1 ? unG[0] : unG[1], atrasoDe(l))}${t.length > 1 ? UI.tipos(t) : ''}${faixa(true)}<ul class="n-mz-l">${l.slice(0, 3).map(linhaMz).join('')}</ul>`;
    return `${numeroMz(l.length, t.length === 1 ? t[0][1] : l.length === 1 ? un[0] : un[1], atrasoDe(l))}${f !== 'p' && t.length > 1 ? UI.tipos(t) : ''}${desenho ? `<div class="mz-desenho">${desenho(l)}</div>` : ''}${peMz(p.titulo, [p.detalhe, quandoDe(p)].filter(Boolean).join(', '), p.atrasado && l.length === 1)}`; };
}
function blocosDoInicio(){
  const cx = state.caixa || [], so = (...ts) => cx.filter(i => ts.includes(i.tipo)), hoje = hojeISO();
  const aprovar = cx.filter(caixaDecide), liberar = so('concessao', 'retirada', 'conta_pendente', 'sistema_sem_dono');
  const convites = convitesSemResposta().map(i => ({ id:'conv-' + i.ref, tipo:'convite', verbo:'Responder', titulo:i.titulo, detalhe:UI.dataCurta(i.de + 'T12:00') + (i.dia ? '' : ', ' + minHHMM(i.hi)), href:i.href, vence_em:null }));
  const responder = [...so('responder'), ...convites];
  const cuidados = so('cofre', 'treinamento', 'reporte', 'recadastro', 'termo', 'jornada', 'acesso_vencendo');
  /* o quadro: todas as abertas, não só as que já entraram na Caixa */
  const tf = (inicio.tarefas || []).map(t => { const pz = t.prazo ? String(t.prazo).slice(0, 10) : null; return { ...t, pz, vence_em:pz ? pz + 'T23:59:00' : null, atrasado:!!pz && pz < hoje }; })
    .sort((a, b) => (a.pz ? 0 : 1) - (b.pz ? 0 : 1) || String(a.pz).localeCompare(String(b.pz)) || String(a.codigo).localeCompare(String(b.codigo)));
  const ped = inicio.pedidos || [], fila = inicio.fila?.contagem;
  const eu = state.membros?.find(m => m.registro === state.perfil?.registro);
  return [
    { id:'aprovar', titulo:'Para aprovar', icone:'carimbo', href:'#/caixa', n:aprovar.length, zero:'aprovações', peso:pesoDe(55, aprovar), corpo:corpoDaCaixa(aprovar, ['decisão', 'decisões'], ['decisão pendente', 'decisões pendentes'], viva => faixaFeita(inicio.decididos, aprovar.length, 'resolvida', 'resolvidas', viva)), tom:'cortex' },
    { id:'responder', titulo:'Para responder', icone:'conversa', href:so('responder').length ? '#/caixa/fazer' : '#/agenda', n:responder.length, zero:'respostas', tom:'ion', arte:['fitas', { semente:4 }], peso:pesoDe(so('responder').length ? 58 : 36, responder), corpo:corpoDaCaixa(responder, ['resposta', 'respostas'], ['resposta pendente', 'respostas pendentes']) },
    { id:'liberar', titulo:'Acessos pendentes', icone:'acessos', href:'#/caixa/fazer', n:liberar.length, zero:can() ? 'acessos' : null, tom:'nexo', arte:['fitas', { semente:2 }], peso:pesoDe(52, liberar), corpo:corpoDaCaixa(liberar, ['pendência', 'pendências'], ['pendência', 'pendências']) },
    { id:'tarefas', titulo:'Minhas atividades', icone:'atividades', href:'#/atividades', n:tf.length, zero:'atividades', peso:pesoDe(34, tf), corpo:f => corpoTarefas(f, tf), tom:'retina' },
    { id:'cuidados', titulo:'Prazos', icone:'relogio', href:'#/caixa/fazer', n:cuidados.length, zero:'prazos', peso:pesoDe(38, cuidados), corpo:corpoDaCaixa(cuidados, ['item', 'itens'], ['item', 'itens'], null, l => UI.proximosDias(l.map(i => i.vence_em))), tom:'ritmo' },
    fila && { id:'fila', titulo:'Atendimento', icone:'atendimento', href:'#/pedidos/atendimento', n:(fila.decidir || 0) + (fila.conceder || 0) + (fila.outros || 0), zero:'atendimento', peso:26 + (fila.atrasados ? 14 : 0), corpo:f => corpoFila(f, fila) },
    { id:'pedidos', titulo:'Minhas solicitações', icone:'pedidos', href:'#/pedidos', n:ped.length, zero:'solicitações', peso:20 + Math.min(ped.length, 9), corpo:f => corpoPedidos(f, ped) },
    /* fora da conta da Caixa: é um lembrete, o menor dos pesos, e some quando a foto chega */
    inicio.foto === false && { id:'foto', titulo:'Foto de perfil', icone:'camera', href:'#/conta/foto', n:null, peso:4, corpo:() => `<div class="mz-foto" data-id="foto">${UI.retrato(eu || { nome:state.perfil?.nome }, 'g')}<p><b>Perfil sem foto</b></p><a class="btn ghost mini" href="#/conta/foto">Enviar foto</a></div>` },
    { id:'agenda', titulo:`${maiuscula(new Date().toLocaleDateString('pt-BR', { weekday:'long' }).replace('-feira', ''))}, ${UI.dataCurta(new Date())}`, icone:'agenda', href:'#/agenda/dia', n:null, peso:pesoAgenda(), classe:'mz-agenda' + (ceuAgora() === 'noite' ? ' noite' : ''), tom:'ion', arte:['ceu', { hora:horaAgora() }], corpo:corpoAgenda }
  ].filter(Boolean);
}
const horaAgora = () => minutosAgora() / 60, ceuAgora = () => { const h = horaAgora(); return h < 5 || h >= 19 ? 'noite' : 'dia'; };
const chaveFixo = () => 'nd.inicio.fixo.' + (state.perfil?.registro || 'conta');
function desenharPendencias(){
  const el = $('#sec-pend'); if (!el) return;
  let fixo = null; try { fixo = localStorage.getItem(chaveFixo()); } catch(e){}
  NRO.mosaico(el, blocosDoInicio(), { rotulo:'Pendências', fixo, aoFixar:v => { try { v ? localStorage.setItem(chaveFixo(), v) : localStorage.removeItem(chaveFixo()); } catch(e){} } });
  const r = $('#ini-resumo'), t = resumoDoDia(state.caixa); if (r && r.textContent !== t) r.textContent = t;
}
function decidirNoInicio(id){
  const i = (state.caixa || []).find(x => x.id === id); if (!i) return;
  abrirDecisao(i.acao.protocolo, async () => { if (caixaLendo) await caixaLendo.catch(() => {}); await lerCaixa(); desenharPendencias(); });
}
/* uma frase, com o que a pessoa faria primeiro */
function resumoDoDia(caixa){
  const n = caixa?.length || 0, tarde = (caixa || []).filter(i => i.atrasado).length;
  const min = minutosAgora(), prox = eventosDeHoje().find(e => (e.hi ?? 0) >= min);
  const a = state.caixaErro ? 'Pendências não carregadas.' : !n ? 'Nenhuma pendência.' : `${n} ${n === 1 ? 'pendência' : 'pendências'}${tarde ? `, ${tarde} fora do prazo` : ''}.`;
  const b = prox ? ` ${prox.titulo}, às ${minHHMM(prox.hi)}.` : '';
  return a + b;
}
const linkTarefa = t => '#/atividades/card/' + encodeURIComponent(t.codigo);
function corpoTarefas(f, l){
  const c = s => l.filter(t => !t.atrasado && t.status === s).length, tarde = l.filter(t => t.atrasado).length, p = l[0];
  const quadro = UI.partes([[tarde, 'erro', 'atrasadas'], [c('fazendo'), '', 'em andamento'], [c('revisao'), 'info', 'em revisão'], [c('a_fazer'), 'falta', 'a fazer']]);
  const num = numeroMz(l.length, l.length === 1 ? 'aberta' : 'abertas', tarde ? `<span class="erro">${tarde} fora do prazo</span>` : '');
  const faixa = viva => faixaFeita(inicio.concluidas, l.length, 'concluída', 'concluídas', viva);
  const nomes = UI.tipos([[c('fazendo'), 'em andamento', null, 'cortex'], [c('revisao'), 'em revisão', null, 'retina'], [c('a_fazer'), 'a fazer']]);
  const det = t => [t.codigo, (STATUS_TAREFA[t.status] || t.status).toLowerCase(), t.vence_em ? UI.prazo(t.vence_em) : 'sem prazo'].join(', ');
  if (f === 'g') return `${num}${nomes}${faixa(true)}<ul class="n-mz-l">${l.slice(0, 3).map((t, k) => `<li data-id="atv-${esc(t.id)}" data-tipo="tarefa">${UI.quadro('atividades')}<div><b>${esc(t.titulo)}</b><small class="${t.atrasado ? 'erro' : ''}">${esc(det(t))}</small></div><a class="btn ${k ? 'ghost' : 'solid'} mini" href="${esc(linkTarefa(t))}">Abrir</a></li>`).join('')}</ul>`;
  return `${num}${f === 'p' ? '' : nomes}<div class="n-mz-pe mz-tarefa">${faixa() || quadro}<a href="${esc(linkTarefa(p))}"><b>${esc(p.titulo)}</b></a><span class="${p.atrasado ? 'cx-atraso' : ''}">${esc(p.vence_em ? UI.prazo(p.vence_em) : p.codigo)}</span></div>`;
}
/* cada pedido diz em que etapa está e com quem */
function corpoPedidos(f, l){
  const com = p => p.com?.length ? `com ${p.com[0].nome}${p.com.length > 1 ? ` e mais ${p.com.length - 1}` : ''}` : p.estado === 'em_analise' ? 'em análise'  : 'enviada', href = p => '#/pedidos/' + encodeURIComponent(p.protocolo || p.id);
  const etapas = p => p.etapa?.total ? UI.partes([[p.etapa.ordem - 1, 'fraco', 'cumpridas'], [1, '', 'agora: ' + p.etapa.nome], [p.etapa.total - p.etapa.ordem, 'falta', 'por vir']], `Etapa ${p.etapa.ordem} de ${p.etapa.total}: ${p.etapa.nome}`) : '', num = numeroMz(l.length, l.length === 1 ? 'aberta' : 'abertas'), p = l[0];
  if (f === 'g' || f === 'm' || f === 'l') return `${num}<ul class="n-mz-l">${l.slice(0, f === 'g' ? 3 : 1).map(p => `<li data-id="ped-${esc(p.id)}">${UI.quadro(p.servico?.icone || 'pedidos')}<div><b>${esc(p.titulo)}</b><small>${esc([p.etapa?.nome, com(p)].filter(Boolean).join(', '))}</small></div><a class="btn ghost mini" href="${esc(href(p))}">Acompanhar</a></li>`).join('')}</ul>`;
  return `${num}<div class="n-mz-pe mz-tarefa">${etapas(p)}<a href="${esc(href(p))}"><b>${esc(p.titulo)}</b></a><span>${esc(maiuscula(com(p)))}</span></div>`;
}
function corpoFila(f, c){
  const n = (c.decidir || 0) + (c.conceder || 0) + (c.outros || 0), h = '#/pedidos/atendimento';
  const t = [[c.decidir, 'com você', h, 'cortex'], [c.conceder, 'para liberar', h, 'nexo'], [c.outros, 'com outros', h, 'glia']];
  return `${numeroMz(n, n === 1 ? 'aberta' : 'abertas', c.atrasados ? `<span class="erro">${c.atrasados} fora do prazo</span>` : '')}<div class="n-mz-pe mz-tarefa">${UI.pontos([[c.decidir, 'com você', 'cortex'], [c.conceder, 'para liberar', 'nexo'], [c.outros, 'com outros', 'glia', true]])}${f === 'p' ? `<span>${esc(c.decidir ? `${c.decidir} com você` : 'Nenhum com você')}</span>` : UI.tipos(t)}</div>`;
}
/* a agenda sobe quando o próximo compromisso se aproxima, e desce num dia livre */
function pesoAgenda(){
  const min = minutosAgora(), evs = eventosDeHoje(), falta = Math.min(...evs.filter(i => fimDoEvento(i) > min).map(i => i.hi - min));
  return falta <= 15 ? 200 : falta <= 60 ? 98 : falta < Infinity ? 48 : 10;
}
function corpoAgenda(f){
  const h = hojeISO(), em = m => `${h}T${minHHMM(m)}:00`, evs = eventosDeHoje(), min = minutosAgora(), fim = fimDoEvento;
  const ja = evs.find(i => i.hi <= min && fim(i) > min), prox = evs.find(i => i.hi > min), e = ja || prox;
  const cheio = evs.reduce((n, i) => n + Math.max(0, fim(i) - Math.max(i.hi, min)), 0), livre = Math.max(0, 18 * 60 - Math.max(min, 8 * 60) - cheio);
  const dur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`, falta = prox ? prox.hi - min : 0;
  const n = evs.length, quantos = !n ? 'Nenhum compromisso' : n === 1 ? '1 compromisso' : `${n} compromissos`;
  /* pequeno, o dia é um relógio: o compromisso está onde o ponteiro vai passar */
  const dados = evs.map(i => ({ inicio:em(i.hi), fim:em(fim(i)), titulo:i.titulo, href:i.href }));
  if (f === 'p'){
    const centro = e ? minHHMM(ja ? fim(ja) : e.hi) : minHHMM(min), quando = ja ? 'termina' : e ? 'começa' : 'agora';
    const texto = e ? `<b><a href="${esc(e.href)}">${esc(e.titulo)}</a></b>${ja ? `até ${minHHMM(fim(ja))}` : falta <= 90 ? `em ${dur(falta)}` : `às ${minHHMM(e.hi)}`}` : `<b>${livre ? `${dur(livre)} livres` : n ? 'Expediente encerrado' : 'Dia livre'}</b>${inicio.erro ? 'Agenda não carregada' : livre ? 'até as 18 h' : quantos.toLowerCase()}`;
    return `<div class="mz-relogio">${UI.relogio({ eventos:dados, centroHtml:`${centro}<small>${quando}</small>` })}<p>${texto}</p></div>`;
  }
  const num = e ? `<p class="n-mz-n">${minHHMM(ja ? fim(ja) : e.hi)}<small>${ja ? 'até lá,' : falta <= 90 ? `em ${dur(falta)},` : ''} <a href="${esc(e.href)}">${esc(e.titulo)}</a></small></p>`
    : `<p class="n-mz-n">${livre ? dur(livre) : n ? 'Até amanhã' : 'Livre'}<small>${livre ? 'livres até as 18 h' : inicio.erro ? 'agenda não carregada' : ''}</small></p>`;
  return `${num}${UI.dia({ eventos:dados })}<p class="ini-dia-pe"><span>${quantos}</span>${e && livre ? `<span>${dur(livre)} livres até as 18 h</span>` : ''}</p>`;
}

/* ---------- o início do modo restrito (2.22.0) ----------
   O mesmo início, com o quadro de avisos, o calendário da equipe, as
   publicações e os links úteis. O placar, as tarefas e os abertos por
   último ficam no lugar, sob um vidro: são de quem está na equipe, e o
   banco não manda esses dados. Embaixo do vidro, só a forma de cada um.
   A faixa do alto diz por quê e leva ao aproveitamento. */
/* cada linha da forma: c círculo, q quadrado, p1 e p2 o ponto da
   prioridade, l:N barra de texto (N%), d:N texto em duas linhas, a:N
   barra de progresso, n o número à direita, caixa o destaque do placar */
const VIDRO_FORMAS = {
  placar:   ['caixa caixa caixa', 'c l:30 a:40 n', 'c l:40 a:32 n', 'c l:25 a:26 n', 'c l:35 a:18 n'],
  tarefas:  ['p1 d:62 n', 'p2 d:45 n', 'p1 d:70 n', 'p2 d:52 n']
};
function cardVidro(id, titulo, forma){
  const linha = l => `<span>${l.split(' ').map(t => { const [k, w] = t.split(':');
    return `<i class="${k}"${w ? ` style="--w:${w}%"` : ''}></i>`; }).join('')}</span>`;
  return `<section class="n-widget w6 ini-vidro" id="${id}"><header><h2>${esc(titulo)}</h2></header>
    <div class="vidro-forma" aria-hidden="true">${VIDRO_FORMAS[forma].map(linha).join('')}</div>
    <div class="vidro"><span class="selo">${UI.ic('cadeado')}<b>Exclusivo da equipe</b></span></div></section>`;
}
function pageHomeRestrito(){
  const nome = primeiroNome(state.perfil.nome), w = (id, titulo, tam, extra = '') => `<section class="n-widget ${tam}" id="${id}"><header><h2>${titulo}</h2>${extra}</header>${UI.esqueleto(3)}</section>`;
  $('#main').innerHTML = `
    ${UI.cab({ titulo:`${saudacao()}${nome ? ', ' + nome : ''}`, info:'Conta em modo restrito: aproveitamento de AACC, publicações e agenda pública.' })}
    <section id="sec-board" aria-label="Quadro de avisos" hidden></section>
    <div class="n-widgets">
      <section class="n-widget luz w7 ini-restrito" id="sec-pend"><header>${UI.quadro('certificado', { classe:'p' })}<h2>Aproveitamento de AACC</h2></header>
        <a class="btn solid" id="pend-restrito" href="#/servicos/aproveitamento" aria-describedby="ini-restrito-modo">Solicitar aproveitamento</a><span class="sr" id="ini-restrito-modo">Disponível no modo restrito</span></section>
      ${w('card-links', 'Links úteis', 'w5')}
      ${w('card-semana', 'Esta semana', 'w12')}
      ${w('card-feed', 'Publicações', 'w12', '<a href="#/servicos/feed">Ver todas</a>')}
      ${cardVidro('card-placar', 'No LABBIO', 'placar')}${cardVidro('card-tarefas', 'Minhas atividades', 'tarefas')}
    </div>`;
  carregarBoard();
  carregarSemana(0);
  carregarLinksInicio();
  carregarFeedInicio();
}

/* ---------- os treinamentos que esperam por você ----------
   Só aparece quando há obrigatório por fazer: o início é o seu dia, e
   treinamento em dia não é pendência. Sem a v24, não aparece nada. */
function carregarTreinamentosMeus(){
  if (!state.perfil?.registro) return Promise.resolve();
  return sb.rpc('treinamentos_meus')
    .then(r => { if (!r.error && Array.isArray(r.data)) state.treMeus = r.data; }, () => {});
}

/* "5 min atrás", "2 semanas atrás": a distância até agora, sem a data cheia (2.19.2) */
function tempoAtras(iso){
  const t = new Date(iso).getTime(); if (!iso || isNaN(t)) return '';
  const s = Math.max(0, (Date.now() - t) / 1000), n = (v, um, varios) => `${v} ${v === 1 ? um : varios} atrás`;
  if (s < 60) return 'agora';
  if (s < 3600) return `${Math.floor(s / 60)} min atrás`;
  if (s < 86400) return n(Math.floor(s / 3600), 'hora', 'horas');
  const d = Math.floor(s / 86400);
  if (d < 7) return d === 1 ? 'ontem' : n(d, 'dia', 'dias');
  if (d < 30) return n(Math.floor(d / 7), 'semana', 'semanas');
  if (d < 365) return n(Math.floor(d / 30), 'mês', 'meses');
  return n(Math.floor(d / 365), 'ano', 'anos');
}
/* ---------- as últimas publicações (2.19.1, F1) ----------
   Quatro linhas, sem imagem nem reação. Sem a migração ou com erro, o card some. */
async function carregarFeedInicio(){
  const el = $('#card-feed'); if (!el) return;
  try{
    const r = await sb.rpc('feed_lista', { p_limite:4 });
    if (r.error || !Array.isArray(r.data)){ el.remove(); return; }
    el.innerHTML = `<header><h2>Publicações</h2><a href="#/pessoas/publicacoes">Ver todas</a></header>`
      + UI.lista(r.data.map(f => UI.item({ href:'#/servicos/feed/' + f.id, classe:'feed-ini-i', tituloHtml:`<span class="tt">${esc(f.titulo)}</span>`,
          fimHtml:`<time class="dt" datetime="${esc(f.publicado_em || '')}" title="${esc(fmtDT(f.publicado_em))}">${tempoAtras(f.publicado_em)}</time>` })),
        UI.vazio({ texto:'Nada publicado ainda.' }));
  }catch(_){ el.remove(); }
}

/* ---------- links úteis ----------
   Os da Administração › Links úteis (portal_links, v29). Sem a
   migração, os quatro de sempre. Só entra endereço http(s) ou do
   próprio portal (#/…): o banco recusa o resto, e aqui também. */
const LINKS_PADRAO = [
  { titulo:'Site institucional', url:'https://neurodynamics.dev', descricao:'neurodynamics.dev', grupo:'Institucional' },
  { titulo:'Manual da marca', url:'https://brand.neurodynamics.dev', descricao:'Marca, cores e tipografia', grupo:'Institucional' },
  { titulo:'Processo seletivo', url:'https://selecao.neurodynamics.dev', descricao:'Inscrições e etapas', grupo:'Institucional' },
  { titulo:'GitHub', url:'https://github.com/neurodynamics-dev', descricao:'Código dos sistemas', grupo:'Ferramentas' }
];
const linkSeguro = u => /^(https?:\/\/|#\/)/i.test(String(u || '').trim());
async function carregarLinksInicio(){
  const r = state.restrito ? { data: state.restrito.links }
    : await sb.from('portal_links').select('titulo,url,descricao,grupo,ordem').eq('ativo', true).order('ordem')
      .then(x => x, () => ({ error:true }));
  const el = $('#card-links'); if (!el) return;
  /* no modo restrito, link do portal só para o que essa conta abre */
  const abre = u => !state.restrito || !/^#\//.test(u.trim()) || rotaRestritaOk({ r:u.trim().split('/')[1], sub:u.trim().split(/[/?]/)[2] || null });
  const links = (r.error ? LINKS_PADRAO : (r.data || [])).filter(l => linkSeguro(l.url) && abre(l.url));
  const grupos = [];
  links.forEach(l => { const g = l.grupo || ''; let x = grupos.find(y => y[0] === g); if (!x) grupos.push(x = [g, []]); x[1].push(l); });
  /* os sistemas que a pessoa já tem vêm primeiro: é o que ela mais abre */
  const meus = state.restrito ? [] : await sb.rpc('acessos_meus').then(r => (r.data?.acessos || []).filter(a => a.situacao === 'ativo' && linkSeguro(a.url || a.item?.url)), () => []);
  const linha = (titulo, url, detalhe) => { const ext = !/^#\//.test(url);
    return `<a class="n-item clica ini-lk" href="${esc(url.trim())}"${ext ? ' target="_blank" rel="noopener"' : ''}><span class="n-item-tx"><b>${esc(titulo)}</b>${detalhe ? `<small>${esc(detalhe)}</small>` : ''}</span><span class="n-item-fim">${UI.ic(ext ? 'abrir-fora' : 'ir', 'n-seta')}</span></a>`; };
  const jaTem = new Set(meus.map(a => (a.url || a.item?.url || '').replace(/\/$/, '')));
  const linhas = [...meus.slice(0, 6).map(a => linha(a.item?.nome || a.nome, a.url || a.item?.url, a.nivel?.nome || a.nivel)),
    ...grupos.flatMap(([, ls]) => ls).filter(l => !jaTem.has(l.url.trim().replace(/\/$/, ''))).map(l => linha(l.titulo, l.url, l.descricao))];
  el.innerHTML = `<header><h2>Abrir</h2>${podeGerir() ? '<a class="ini-cfg" href="#/admin/links">Editar</a>' : ''}</header>${UI.lista(linhas, UI.vazio({ texto:'Nenhum link.' }))}`;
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
function desenharRecentes(){
  const el = $('#card-recentes'); if (!el) return;
  const lista = lerRecentes().filter(x => x && /^#\//.test(x.h));
  el.innerHTML = `<div class="head"><h3>Recentes</h3>${lista.length ? '<button class="ini-limpar" onclick="limparRecentes()">Limpar</button>' : ''}</div>
    ${lista.length ? lista.map(x => `<a class="ini-rc" href="${esc(x.h)}">
      <span class="ic-q">${ic(NRO_ICONES[x.i] ? x.i : 'historico')}</span>
      <span class="tx"><b>${esc(x.t)}</b><span>${[x.s, fmtQuando(new Date(x.em).toISOString())].filter(Boolean).map(esc).join(', ')}</span></span></a>`).join('')
      : '<p class="small muted">Nenhuma tela recente.</p>'}`;
}
function limparRecentes(){ try { localStorage.removeItem(chaveRecentes()); } catch(e){} desenharRecentes(); }

/* ---------- o rodapé ----------
   Fora do início: o próximo compromisso (7 dias), quem está no LABBIO
   e a sua sequência. Lê de novo a cada 5 minutos, no máximo. */
const rodape = { em:0, dados:null, lendo:null };
async function atualizarRodape(rt){
  const el = $('#ft-vivo'); if (!el) return;
  if (rt.r === 'home' || !state.perfil || state.restrito){ el.hidden = true; return; }
  if (!rodape.dados || Date.now() - rodape.em > 5 * 60e3){
    rodape.lendo ||= lerRodape().finally(() => { rodape.lendo = null; });
    await rodape.lendo;
  }
  if (route().r === 'home') return;
  desenharRodape();
}
async function lerRodape(){
  const agora = new Date(), hoje = hojeISO();
  const [itens, rec, placar] = await Promise.all([
    carregarItens(hoje, isoDia(new Date(Date.now() + 7 * 864e5))).catch(() => []),
    sb.from('presencas').select('registro,registrado_em').gte('registrado_em', new Date(Date.now() - 4 * 36e5).toISOString())
      .order('registrado_em', { ascending:false }).limit(100).then(x => x.data || [], () => []),
    placarLABBIO(1)
  ]);
  const hm = agora.toTimeString().slice(0, 5);
  const prox = itens.filter(i => i.origem === 'evento' && i.minha_resposta !== 'nao' && (i.sou_convidado || i.sou_dono)
      && (i.data_inicio > hoje || (i.data_inicio === hoje && (!i.hora_inicio || (i.hora_fim || i.hora_inicio).slice(0, 5) >= hm))))
    .sort((a, b) => a.data_inicio.localeCompare(b.data_inicio) || String(a.hora_inicio || '').localeCompare(String(b.hora_inicio || '')))[0] || null;
  rodape.dados = { prox, agora:[...new Set(rec.map(r => r.registro))], eu: placar && !placar.erro ? placar.eu : null, placar: !!(placar && !placar.erro) };
  rodape.em = Date.now();
}
function desenharRodape(){
  const el = $('#ft-vivo'), d = rodape.dados; if (!el || !d) return;
  const pessoas = d.agora.map(r => (state.membros || []).find(m => m.registro === r) || { registro:r, nome:'Registro ' + r });
  const p = d.prox;
  const quando = p ? (p.data_inicio === hojeISO() ? 'Hoje' : maiuscula(dataHora(p.data_inicio, 12*60)
      .toLocaleDateString('pt-BR', { weekday:'short', day:'numeric', month:'short' }).replace(/\./g, '')))
    + (p.hora_inicio ? ', ' + p.hora_inicio.slice(0, 5) : '') : '';
  el.innerHTML = `
    <a class="ft-t" href="${p ? '#/agenda/evento/' + esc(p.ref) : '#/agenda'}">${ic('agenda')}
      <span class="tx"><span class="k">Próximo compromisso</span>
        <b>${p ? esc(p.titulo || '(sem título)') : 'Nenhum nos próximos 7 dias'}</b>${p ? `<span class="q">${esc(quando)}</span>` : ''}</span></a>
    <a class="ft-t" href="#/pessoas/presenca">${ic('local')}
      <span class="tx"><span class="k">No LABBIO agora</span><b>${d.agora.length} ${d.agora.length === 1 ? 'pessoa' : 'pessoas'}</b></span>
      <span class="av">${pessoas.slice(0, 4).map(m => avatarFoto(m, 24, 9)).join('')}</span></a>
    <a class="ft-t" href="#/pessoas/presenca">${ic('fogo')}
      <span class="tx"><span class="k">Sua sequência</span>
        <b>${d.eu ? `${d.eu.atual} ${d.eu.atual === 1 ? 'dia útil' : 'dias úteis'}` : d.placar ? 'Sem registro' : 'Indisponível'}</b>
        ${d.eu?.posicao ? `<span class="q">${d.eu.posicao}º no ranking do mês</span>` : ''}</span></a>`;
  el.hidden = false;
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

/* Os layouts do quadro de avisos: cada um é uma banda ou um widget do
   design system. A mesma função desenha o quadro da Início e a prévia do
   editor (mod-admin.js). */
const AVISO_LAYOUTS = {
  padrao:    { nome:'Padrão',         tag:'Aviso',            dica:'Vidro sóbrio: título e uma frase.' },
  destaque:  { nome:'Banda verde',    tag:'Quadro de avisos', dica:'A banda da marca, para o que importa.' },
  hero:      { nome:'Hero',           tag:'Em destaque',      dica:'Título grande com uma palavra em Synapse: *assim*.' },
  urgente:   { nome:'Urgente',        tag:'Urgente',          dica:'Borda e marca em Critical. Só para o que não espera.' },
  evento:    { nome:'Evento',         tag:'Evento',           dica:'Bloco de data à esquerda.' },
  contagem:  { nome:'Contagem',       tag:'Contagem',         dica:'Dias que faltam para a data do evento.' },
  numero:    { nome:'Número',         tag:'Em números',       dica:'Um valor grande (o campo Valor) e o que ele mede.' },
  progresso: { nome:'Progresso',      tag:'Meta',             dica:'Porcentagem em barra (o campo Valor, de 0 a 100).' },
  conquista: { nome:'Conquista',      tag:'Conquista',        dica:'Acento Synapse para celebrar.' },
  lista:     { nome:'Lista',          tag:'Lista',            dica:'Cada linha do corpo vira um item (até 6).' },
  citacao:   { nome:'Citação',        tag:'Citação',          dica:'O corpo é a frase; o título, quem disse.' },
  festas:    { nome:'Boas festas',    tag:'Boas festas',      dica:'A árvore de neurônios, com sinais e neve. *palavra* em Synapse.' }
};
/* a cor de cada modelo quando o aviso não escolhe uma família */
const AVISO_COR = { urgente:'impulso', evento:'ion', contagem:'ion', numero:'glia', progresso:'cortex', conquista:'lumen', lista:'glia', citacao:'dendrito' };
const AVISO_FAMILIAS = ['cortex','ion','neuron','glia','retina','nexo','dendrito','lumen','ritmo','impulso','plexo','iris'];
const AVISO_NOME_FAMILIA = {cortex:'Cortex',ion:'Ion',neuron:'Neuron',glia:'Glia',retina:'Retina',nexo:'Nexo',dendrito:'Dendrito',
  lumen:'Lumen',ritmo:'Ritmo',impulso:'Impulso',plexo:'Plexo',iris:'Iris'};
/* *palavra* no título vira a palavra em Synapse (hero) */
const avisoTitulo = (t, destaca) => { const e = esc(t || '');
  return destaca ? e.replace(/\*([^*]+)\*/g, '<em>$1</em>') : e.replace(/\*/g, ''); };
function avisoDiasAte(a){
  const d = a.data_evento || a.data_inicio; if (!d) return null;
  const hoje = new Date(); hoje.setHours(12,0,0,0);
  return Math.round((new Date(d + 'T12:00') - hoje) / 86400000);
}
function avisoMes(a){
  const d = a.data_evento || a.data_inicio; const dt = d ? new Date(d + 'T12:00') : null;
  return dt ? { d: dt.getDate(), m: MES_CURTO[dt.getMonth()], a: dt.getFullYear() } : null;
}
/* 2.42.0: a arte do layout festas. Uma árvore feita de rede neural: os nós
   piscam em cascata, os sinais correm pelas ligações e a neve são pontos de
   sinal caindo. Tudo em CSS (soma.css); com movimento reduzido, fica parada. */
const FESTAS_NOS = [[160,36],[140,80],[182,76],[118,124],[160,118],[204,128],[96,172],[138,166],[182,170],[226,174],
  [74,220],[116,214],[160,222],[204,212],[248,222]];
const FESTAS_FILAS = [[0],[1,2],[3,4,5],[6,7,8,9],[10,11,12,13,14]];
function avisoArteFestas(){
  const N = FESTAS_NOS, ls = [];
  for (let f = 1; f < FESTAS_FILAS.length; f++)
    for (const i of FESTAS_FILAS[f]){
      const acima = FESTAS_FILAS[f-1].slice().sort((a,b) => Math.abs(N[a][0]-N[i][0]) - Math.abs(N[b][0]-N[i][0])).slice(0, 2);
      for (const j of acima) ls.push([j, i]);
    }
  for (let f = 1; f < FESTAS_FILAS.length; f++){ const r = FESTAS_FILAS[f]; for (let k = 1; k < r.length; k++) if (k % 2) ls.push([r[k-1], r[k]]); }
  const cores = ['syn','ion','ink','syn','ion'];
  const linhas = ls.map(([a,b],k) => `<line x1="${N[a][0]}" y1="${N[a][1]}" x2="${N[b][0]}" y2="${N[b][1]}"/>`
    + (k % 3 === 0 ? `<line class="sinal" style="--d:${(k*0.37%3).toFixed(2)}s" x1="${N[a][0]}" y1="${N[a][1]}" x2="${N[b][0]}" y2="${N[b][1]}"/>` : '')).join('');
  const nos = N.slice(1).map(([x,y],k) => `<circle class="no ${cores[k%5]}" style="--d:${(k*0.23).toFixed(2)}s" cx="${x}" cy="${y}" r="${k%4===0?5.5:4}"/>`).join('');
  const neve = Array.from({length:18}, (_,k) => `<circle class="floco" style="--x:${(k*53)%320}px;--d:${(k*0.71%6).toFixed(2)}s;--t:${6+k%5}s" cx="0" cy="-10" r="${k%3?1.3:2}"/>`).join('');
  return `<svg class="festas-arte" viewBox="0 0 320 300" aria-hidden="true" focusable="false">
    <defs><radialGradient id="festas-brilho"><stop offset="0" stop-color="var(--synapse)" stop-opacity=".9"/><stop offset="1" stop-color="var(--synapse)" stop-opacity="0"/></radialGradient></defs>
    <g class="neve">${neve}</g>
    <g class="rede">${linhas}</g>
    <path class="tronco" d="M160 222 L160 262 M146 262 L174 262"/>
    <g class="nos">${nos}</g>
    <circle class="halo" cx="${N[0][0]}" cy="${N[0][1]}" r="30" fill="url(#festas-brilho)"/>
    <path class="estrela" transform="translate(${N[0][0]} ${N[0][1]})" d="M0 -13 L3.6 -4.2 L13 -4 L5.6 2.2 L8 12 L0 6.4 L-8 12 L-5.6 2.2 L-13 -4 L-3.6 -4.2 Z"/>
  </svg>`;
}
function slideAviso(a){
  const L = AVISO_LAYOUTS[a.layout] ? a.layout : 'padrao';
  const familia = AVISO_FAMILIAS.includes(a.familia) ? a.familia : AVISO_COR[L] || 'cortex', fam = (AVISO_FAMILIAS.includes(a.familia) ? ' fam f-' + a.familia : '') + ' tom-' + familia;
  const escura = L === 'hero' || L === 'destaque' || L === 'festas';
  const link = a.link_url ? `<div class="acts"><a class="btn ${escura ? 'solid' : 'ghost'}"
      href="${esc(a.link_url)}" target="_blank" rel="noopener">${esc(a.link_rotulo || 'Abrir o link')}</a></div>` : '';
  const corpo = a.corpo ? `<p>${esc(a.corpo)}</p>` : '';
  const tag = `<span class="sl-tag">${AVISO_LAYOUTS[L].tag}</span>`;
  const cls = `sl-base sl-${L}${fam}${L === 'hero' || L === 'festas' ? ' ilha-escura' : ''}`;
  const titulo = (conteudo) => `<h2>${conteudo}</h2>`;
  /* cada modelo tem a sua luz: a meta enche, a contagem amanhece, o destaque é seda */
  const luz = (cena, op) => UI.pintura(cena, { vivo:true, noite:escura, semente:1 + (String(a.id || a.titulo).length * 7 + String(a.titulo || '').length * 3) % 23 / 4, ...op });
  if (L === 'evento'){
    const q = avisoMes(a);
    const quando = q ? `<div class="quando"><div class="d">${q.d}</div><div class="m">${q.m}</div><div class="a">${q.a}</div></div>` : '';
    return `<div class="${cls}">${luz('seda')}${quando}<div class="txt">${tag}${titulo(avisoTitulo(a.titulo))}${corpo}${link}</div></div>`;
  }
  if (L === 'contagem'){
    const n = avisoDiasAte(a);
    const num = n == null ? '?' : n > 0 ? String(n) : n === 0 ? 'Hoje' : 'Passou';
    const un = n == null ? 'sem data' : n === 1 ? 'dia' : n > 1 ? 'dias' : '';
    /* o halo sobe no último mês: no dia, está inteiro */
    return `<div class="${cls}">${luz('horizonte', { v:n == null ? .2 : n <= 0 ? 1 : Math.max(.12, 1 - n / 30) })}<div class="w-num">${num}${un ? `<small>${un}</small>` : ''}</div>
      <div class="txt">${tag}${titulo(avisoTitulo(a.titulo))}${corpo}${link}</div></div>`;
  }
  if (L === 'numero'){
    return `<div class="${cls}">${luz('fitas')}<div class="w-num">${esc(a.valor || '0')}</div>
      <div class="txt">${tag}${titulo(avisoTitulo(a.titulo))}${corpo}${link}</div></div>`;
  }
  if (L === 'progresso'){
    const v = Math.max(0, Math.min(100, parseFloat(String(a.valor || '0').replace(',', '.')) || 0));
    /* o texto fica de um lado só da frente; o número vai para o escuro enquanto cabe */
    return `<div class="${cls} ${v < 48 ? 'baixa' : v <= 78 ? 'media' : 'alta'}" style="--sl-v:${v}%;--sl-n:${v}">${luz('veu', { v:v / 100 })}${tag}<div class="w-num">${String(Math.round(v))}<small>%</small></div>
      <div class="progresso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v)}"><div class="fill" style="width:${v}%"></div></div>
      ${titulo(avisoTitulo(a.titulo))}${corpo}${link}</div>`;
  }
  if (L === 'lista'){
    const itens = String(a.corpo || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6);
    return `<div class="${cls}">${luz('fitas')}${tag}${titulo(avisoTitulo(a.titulo))}
      ${itens.length ? `<ul class="sl-itens">${itens.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}${link}</div>`;
  }
  if (L === 'citacao'){
    const frase = a.corpo || a.titulo || '';
    return `<div class="${cls}">${luz('ceu')}${tag}<blockquote>${esc(frase)}</blockquote>${a.corpo && a.titulo ? `<cite>${esc(a.titulo)}</cite>` : ''}${link}</div>`;
  }
  if (L === 'festas'){
    return `<div class="${cls}">${luz('horizonte', { v:.2 })}<div class="txt">${tag}${titulo(avisoTitulo(a.titulo, true))}${corpo}${link}</div>${avisoArteFestas()}</div>`;
  }
  if (L === 'hero'){
    return `<div class="${cls}">${luz('seda')}
      <div class="txt">${tag}${titulo(avisoTitulo(a.titulo, true))}${corpo}${link}</div></div>`;
  }
  const h = L === 'conquista' ? `<b>${avisoTitulo(a.titulo)}</b>` : avisoTitulo(a.titulo);
  return `<div class="${cls}">${luz(L === 'conquista' || L === 'destaque' ? 'seda' : 'fitas')}${tag}${titulo(h)}${corpo}${link}</div>`;
}
async function carregarBoard(){
  /* no modo restrito, os avisos vieram com inicio_restrito() */
  const { data, error } = state.restrito ? { data: state.restrito.avisos } : await sb.from('portal_avisos').select('*')
    .order('ordem').order('criado_em', {ascending:false});
  const el = $('#sec-board'); if(!el) return;
  if (error){
    el.hidden = false; el.innerHTML = `<div class="aviso-box err">Não foi possível carregar o quadro de avisos: ${esc(error.message)}.
      A migração <b>soma_v10_portal.sql</b> já foi aplicada?</div>`;
    return;
  }
  state.avisos = data || [];
  desenharBoard();
}
function desenharBoard(){
  const el = $('#sec-board'); if(!el) return;
  pararBoard();
  const n = state.avisos.length; el.hidden = !n;
  if (!n){ el.innerHTML = ''; return; }
  /* um aviso por vez, sempre da mesma altura; passa sozinho, para com o
     mouse, com o foco e no botão, e não anda para quem pede menos movimento */
  el.innerHTML = `
    <div class="board" id="board" ${n > 1 ? 'aria-roledescription="carrossel"' : ''} onmouseenter="pausarBoard()" onmouseleave="retomarBoard()" onfocusin="pausarBoard()" onfocusout="retomarBoard()">
      ${state.avisos.map((a, i) => `<div class="slide ${i ? '' : 'on'}" data-ix="${i}" ${i ? 'inert' : ''}>${slideAviso(a)}</div>`).join('')}
    </div>
    ${n > 1 ? `<div class="board-ctl">
      <div class="board-dots">${state.avisos.map((a, i) => `<button type="button" class="${i ? '' : 'on'}" data-dot="${i}" aria-label="Aviso ${i + 1}: ${esc(String(a.titulo || '').replace(/\*/g, ''))}" ${i ? '' : 'aria-current="true"'} onclick="irBoard(${i})"></button>`).join('')}</div>
      <div class="board-arrows">
        <button type="button" class="n-bic p" aria-label="Aviso anterior" onclick="passoBoard(-1)">${UI.ic('esquerda')}</button>
        <button type="button" class="n-bic p" id="board-pausa" onclick="alternarBoard()"></button>
        <button type="button" class="n-bic p" aria-label="Próximo aviso" onclick="passoBoard(1)">${UI.ic('direita')}</button>
      </div></div>` : ''}`;
  state.board.ix = 0;
  iniciarBoard();
}
function mostrarSlide(ix){
  const n = state.avisos.length; if(!n) return;
  state.board.ix = ((ix % n) + n) % n;
  document.querySelectorAll('#board .slide').forEach(s => { const on = Number(s.dataset.ix) === state.board.ix; const chega = on && !s.classList.contains('on'); s.classList.toggle('on', on); s.inert = !on; if (chega) s.querySelector('n-pintura[cena="veu"]')?.encher?.(); });
  document.querySelectorAll('[data-dot]').forEach(d => { const on = Number(d.dataset.dot) === state.board.ix; d.classList.toggle('on', on); on ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current'); });
}
const boardParado = () => { try { return localStorage.getItem('nd.avisos.parado') === '1'; } catch(e){ return false; } };
function iniciarBoard(){
  pararBoard();
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches, b = $('#board-pausa'), parado = boardParado();
  if (b){ b.hidden = quieto; b.innerHTML = UI.ic(parado ? 'reproduzir' : 'pausar'); b.setAttribute('aria-label', parado ? 'Passar os avisos sozinho' : 'Parar os avisos'); }
  NRO.pinturas?.parar(parado);
  if (state.avisos.length < 2 || quieto || parado) return;
  state.board.timer = setInterval(()=>{ if(!document.hidden) mostrarSlide(state.board.ix+1); }, 8000);
}
function alternarBoard(){ try { localStorage.setItem('nd.avisos.parado', boardParado() ? '0' : '1'); } catch(e){} iniciarBoard(); }
function pararBoard(){ if(state.board.timer){ clearInterval(state.board.timer); state.board.timer=null; } }
function pausarBoard(){ pararBoard(); }
function retomarBoard(){ iniciarBoard(); }
function irBoard(i){ mostrarSlide(i); iniciarBoard(); }
function passoBoard(n){ mostrarSlide(state.board.ix+n); iniciarBoard(); }

/* ---------- a sua semana ----------
   Segunda a domingo, como a semana da Agenda: os eventos, o calendário
   da equipe, as ausências, as entrevistas do PS que a pessoa conduz e o
   que tem data (tarefas, publicações, treinamentos). A barra de cada dia
   é o tempo em eventos e entrevistas nas 24 horas do dia. Embaixo, os
   convites sem resposta dos próximos 45 dias. */
async function carregarSemana(passo){
  inicio.semana = passo ? inicio.semana + passo : 0;
  const pedido = ++inicio.pedido;
  const ini = inicioDaSemana(new Date()); ini.setDate(ini.getDate() + 7 * inicio.semana);
  const fim = new Date(ini); fim.setDate(ini.getDate() + 6);
  const ate = new Date(Math.max(fim, Date.now() + 45 * 864e5));
  const r = await carregarAgendaPessoal(isoDia(ini), isoDia(ate), inicio.treinos);
  if (pedido !== inicio.pedido) return;
  inicio.itens = r.itens; inicio.erro = r.erro; inicio.ini = ini;
  if (!inicio.semana) inicio.atuais = r.itens;
  desenharSemana();
}
function tituloSemana(a, b){
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} a ${b.getDate()} de ${MESES_LONGOS[b.getMonth()]}`;
  return `${a.getDate()} de ${MESES_LONGOS[a.getMonth()]} a ${b.getDate()} de ${MESES_LONGOS[b.getMonth()]}`;
}
/* Minutos nas 24 horas, sem contar duas vezes intervalos sobrepostos. */
function minutosOcupados(itens){
  const e0 = 0, e1 = 24 * 60;
  const ivs = itens.filter(i => !i.dia && i.hi != null).map(i => [Math.max(i.hi, e0), Math.min(i.hf ?? i.hi + 60, e1)])
    .filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let tot = 0, ca = -1, cb = -1;
  for (const [a, b] of ivs){ if (a > cb){ tot += cb - ca; ca = a; cb = b; } else cb = Math.max(cb, b); }
  return tot + (cb - ca);
}
const duracaoTexto = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`;
function desenharSemana(){
  const el = $('#card-semana'); if (!el || !inicio.ini) return;
  const dias = [...Array(7)].map((_, i) => { const d = new Date(inicio.ini); d.setDate(d.getDate() + i); return d; });
  const hoje = hojeISO(), de = isoDia(dias[0]), ate = isoDia(dias[6]);
  const exp = 24 * 60;
  const daSemana = inicio.itens.filter(i => i.de <= ate && i.ate >= de);
  const nEv = daSemana.filter(i => i.camada === 'eventos').length;
  const nEnt = daSemana.filter(i => i.camada === 'entrevistas').length;
  const nOutros = daSemana.filter(i => ['tarefas', 'publicacoes', 'treinamentos'].includes(i.camada)).length;
  /* no modo restrito a Agenda não abre: o calendário fica só para ler */
  const ag = !state.restrito;
  const chip = i => {
    const cls = ['ini-ev', i.dia ? 'dia' : '', i.convidado && i.resposta === 'pendente' ? 'pend' : '', i.resposta === 'nao' ? 'nao' : ''].filter(Boolean).join(' ');
    const tag = i.href && ag ? 'a' : 'span';
    return `<${tag} class="${cls}"${tag === 'a' ? ` href="${esc(i.href)}"` : ''} style="--cc:${esc(i.cor)}" title="${esc(i.titulo)}">
      ${i.dia ? '' : `<span class="h">${minHHMM(i.hi)}</span>`}<span class="t">${esc(i.titulo)}</span></${tag}>`;
  };
  const colunas = dias.map(d => {
    const iso = isoDia(d);
    const doDia = daSemana.filter(i => i.de <= iso && i.ate >= iso)
      .sort((a, b) => (b.dia - a.dia) || ((a.hi ?? 0) - (b.hi ?? 0)));
    const ocup = minutosOcupados(doDia.filter(i => i.camada === 'eventos' || i.camada === 'entrevistas'));
    const pct = Math.min(100, Math.round(100 * ocup / exp));
    const fds = isoDow(d) > 5;
    return `<div class="ini-dia${iso === hoje ? ' hoje' : ''}${fds ? ' fds' : ''}${iso < hoje ? ' passou' : ''}">
      <${ag ? `a href="#/agenda/dia/${iso}"` : 'span'} class="ini-dh"><span class="dw">${DIAS_SEMANA[isoDow(d) - 1]}</span><span class="dn">${d.getDate()}</span></${ag ? 'a' : 'span'}>
      <span class="ini-carga" title="${ocup ? duracaoTexto(ocup) + ' em compromissos' : 'Sem compromissos no expediente'}"><i style="width:${pct}%"></i></span>
      <div class="ini-evs">${doDia.slice(0, 4).map(chip).join('')}
        ${doDia.length > 4 ? `<${ag ? `a href="#/agenda/dia/${iso}"` : 'span'} class="ini-mais">mais ${doDia.length - 4}</${ag ? 'a' : 'span'}>` : ''}</div></div>`;
  }).join('');
  const convites = convitesSemResposta();
  const quando = i => dataHora(i.de, 12*60).toLocaleDateString('pt-BR', { weekday:'short', day:'numeric', month:'short' }).replace(/\./g, '')
    + (i.dia ? '' : ', ' + minHHMM(i.hi));
  el.innerHTML = `<header class="ini-sem-topo">
      <h2>${inicio.semana === 0 ? 'Esta semana' : tituloSemana(dias[0], dias[6])}</h2>
      <span class="ini-sem-res">${nEv ? `${nEv} ${nEv === 1 ? 'evento' : 'eventos'}` : 'Nenhum evento'}${nEnt ? `, ${nEnt} ${nEnt === 1 ? 'entrevista' : 'entrevistas'}` : ''}${
        nOutros ? `, ${nOutros} ${nOutros === 1 ? 'prazo' : 'prazos'}` : ''}</span>
      <span class="ini-sem-nav">
        ${inicio.semana ? '<button class="btn ghost mini" onclick="carregarSemana(0)">Hoje</button>' : ''}
        ${ibtn('back', 'Semana anterior', 'carregarSemana(-1)', 'sm')}${ibtn('chevron', 'Próxima semana', 'carregarSemana(1)', 'sm')}
        ${ag ? `<a class="btn ghost mini" href="#/agenda/semana/${de}">Agenda</a>` : ''}</span></header>
    ${inicio.erro ? `<div class="aviso-box err" style="margin-bottom:12px">A agenda não carregou: ${esc(inicio.erro.message || String(inicio.erro))}</div>` : ''}
    ${!state.perfil?.registro ? '<div class="aviso-box info" style="margin-bottom:12px">Conta sem vínculo com um registro de membro: convites e tarefas não aparecem.</div>' : ''}
    <div class="ini-semana">${colunas}</div>
    ${convites.length ? `<div class="ini-conv-l"><div class="ini-grp">Convites sem resposta</div>${convites.slice(0, 4).map(i => `<div class="ini-conv">
        <span class="pt" style="--cc:${esc(i.cor)}"></span>
        <a class="t" href="${esc(i.href)}">${esc(i.titulo)}</a><span class="q">${esc(quando(i))}</span>
        <span class="rsvp">${[['vou', 'Sim'], ['talvez', 'Talvez'], ['nao', 'Não']].map(([k, l]) =>
          `<button onclick="responderConvite('${esc(i.ref)}','${k}', this)">${l}</button>`).join('')}</span></div>`).join('')}
      ${convites.length > 4 ? `<a class="small muted" href="#/agenda">e mais ${convites.length - 4}</a>` : ''}</div>` : ''}`;
}
async function responderConvite(id, resposta, bt){
  bt?.closest('.rsvp')?.querySelectorAll('button').forEach(b => b.disabled = true);
  const { data, error } = await sb.rpc('agenda_responder', { p_id: id, p_resposta: resposta });
  if (error || data?.status !== 'ok'){
    bt?.closest('.rsvp')?.querySelectorAll('button').forEach(b => b.disabled = false);
    return toast(motivoRPC(data, error, 'Não foi possível responder'), true);
  }
  toast('Resposta registrada.');
  [...inicio.itens, ...(inicio.atuais || [])].forEach(i => { if (i.ref === id && i.camada === 'eventos') i.resposta = resposta; });
  desenharSemana(); desenharPendencias();
}

/* ---------- as suas tarefas ----------
   As do quadro de Atividades em que você é o responsável, ou uma das
   outras pessoas atribuídas (2.17.0), e que não estão concluídas. */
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
/* ---------- o placar do LABBIO ----------
   O ranking do mês (dias com check-in) e as sequências em dias úteis
   (labbio_placar, v29). O início e Equipe › Presença desenham o mesmo. */
function placarLABBIO(limite){
  return sb.rpc('labbio_placar', { p_limite: limite || 10 })
    .then(r => r.error ? { erro: r.error } : (r.data || null), e => ({ erro: e }));
}
function placarHTML(p, n){
  if (!p) return '<p class="small muted">Sem dados.</p>';
  if (p.erro) return `<p class="small muted">${/labbio_placar/.test(p.erro.message || '')
    ? 'Falta aplicar a migração db/v29_presenca_e_inicio.sql.' : esc(p.erro.message || 'O placar não carregou.')}</p>`;
  const eu = state.perfil?.registro;
  const mes = MESES_LONGOS[Number(String(p.mes || '').slice(5, 7)) - 1] || 'mês';
  const pessoa = x => (state.membros || []).find(m => m.registro === x.registro) || { registro: x.registro, nome: x.nome || 'Registro ' + x.registro };
  const nome = x => { const ps = String(pessoa(x).nome || '').split(' ').filter(Boolean); return ps.length > 1 ? ps[0] + ' ' + ps[ps.length - 1] : ps[0] || ''; };
  const rk = (p.ranking || []).slice(0, n), sq = (p.sequencias || []).slice(0, n);
  const teto = Math.max(1, p.dias_uteis_mes || 0, ...rk.map(r => r.dias));
  const linha = (x, i, valor, barra) => `<li class="${x.registro === eu ? 'eu' : ''}">
    <span class="pos">${i + 1}</span>${avatarFoto(pessoa(x), 26, 10)}<span class="nm">${esc(nome(x))}</span>
    ${barra != null ? `<span class="bar"><i style="width:${barra}%"></i></span>` : ''}<span class="v">${valor}</span></li>`;
  const me = p.eu;
  return `${me ? `<div class="plc-eu">
      <div><b>${me.posicao ? me.posicao + 'º' : '–'}</b><span>posição em ${esc(mes)}</span></div>
      <div><b>${me.dias}</b><span>${me.dias === 1 ? 'dia' : 'dias'} no mês</span></div>
      <div><b>${ic('fogo')}${me.atual}</b><span>sequência${me.recorde ? `, recorde ${me.recorde}` : ''}</span></div></div>` : ''}
    <div class="plc-cols">
      <div><div class="ini-grp">${ic('trofeu')} Ranking de ${esc(mes)}</div>
        ${rk.length ? `<ol class="plc-l">${rk.map((r, i) => linha(r, i, r.dias, Math.round(100 * r.dias / teto))).join('')}</ol>`
          : '<p class="small muted">Nenhum check-in no mês.</p>'}</div>
      <div><div class="ini-grp">${ic('fogo')} Sequências</div>
        ${sq.length ? `<ol class="plc-l">${sq.map((s, i) => linha(s, i, s.atual)).join('')}</ol>`
          : '<p class="small muted">Nenhuma sequência em curso.</p>'}</div></div>`;
}
async function carregarPlacarInicio(){
  const [p, rec] = await Promise.all([placarLABBIO(10),
    sb.from('presencas').select('registro,registrado_em').gte('registrado_em', new Date(Date.now() - 4 * 36e5).toISOString())
      .order('registrado_em', { ascending:false }).limit(100).then(x => x, () => ({ data:[] }))]);
  const el = $('#card-placar'); if (!el) return;
  const agora = [...new Set((rec.data || []).map(r => r.registro))];
  const pessoas = agora.map(r => (state.membros || []).find(m => m.registro === r) || { registro:r, nome:'Registro ' + r });
  el.innerHTML = `<header><h2>No LABBIO ${dica('Ranking: dias com check-in no mês. Sequência: dias úteis seguidos com check-in; fim de semana e feriado não contam nem quebram. No ponto facultativo e perto de feriado, o check-in conta e a falta não quebra. O dia de hoje sem check-in ainda não quebra.')}</h3></h2>
      <a href="#/pessoas/presenca">Presença</a></header>
    <a class="plc-agora" href="#/pessoas/presenca"><span class="av">${pessoas.slice(0, 5).map(m => avatarFoto(m, 24, 9)).join('')}</span>
      <span><b>${agora.length}</b> no LABBIO agora</span></a>
    ${placarHTML(p, 4)}`;
}

