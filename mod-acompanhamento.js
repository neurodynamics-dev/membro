/* ============================================================
   FERRAMENTAS DE ACOMPANHAMENTO
   O que a equipe responde de tempos em tempos, com o prazo e o resultado.

     #/acompanhamento                          as ferramentas              aqui
     #/acompanhamento/pcm[/<parte>[/<reg>]]    a pesquisa do mês           aqui
     #/acompanhamento/perma[/<parte>]          a pesquisa de bem-estar     aqui
     #/acompanhamento/link/<id>                o prazo próprio de alguém   aqui
     #/acompanhamento/gestao/<ferramenta>      o painel do Pessoal         mod-acompanhamento-gestao.js
     #/acompanhamento/reunioes[/<id>]          reuniões gerais             mod-acompanhamento-casos.js
     #/acompanhamento/ocorrencias, processo/<id>                           mod-acompanhamento-casos.js
     #/acompanhamento/reporte[/<passo>]        o reporte de liderança      mod-reporte.js

   O recadastro e o inventário são respondidos nas telas deles.
   A gestão de cada ferramenta é uma aba dela, do Depto. de Pessoal e de quem
   administra o portal ("gere"); "pessoal" é só o departamento.
   Inativa não é fechada: sem prazo, aviso ou cobrança, ela abre e recebe resposta.
   Quem respondeu e o que foi respondido são gravados em lugares separados:
   a tela nunca recebe os dois juntos. As peças da gente (pesRpc, pesFazer,
   pesForma, pesPessoa) vêm de mod-pessoas.js.
   ============================================================ */
const acp = { vez:0, inicio:null, resp:{}, mes:0, periodo:0 };
const ACP_PARTES = { pcm:[[], 'acpPesquisa', 'PCM'], perma:[[], 'acpPesquisa', 'PERMA'], link:[[], 'acpLink', 'Prazo'],
  gestao:[['acompanhamento-gestao'], 'pageAcpGestao', 'Gestão'], reunioes:[['acompanhamento-casos'], 'pageAcpReunioes', 'Reuniões gerais'],
  ocorrencias:[['acompanhamento-casos'], 'pageAcpOcorrencias', 'Ocorrências'], processo:[['acompanhamento-casos'], 'pageAcpProcesso', 'Processo disciplinar'] };
const ACP_FERR = { reporte:['documento', 'Toda semana, de quem lidera'], pcm:['conversa', 'Todo mês: equipe, gestão e reunião geral'], perma:['sol', 'Todo semestre, sobre bem-estar'], recadastro:['cracha', 'Dados da ficha, por campanha ou período'], inventario:['patrimonio', 'Bens sob a sua guarda, por campanha'] };
/* a ferramenta que tem público próprio: a quem ela serve */
const ACP_SO = { reporte:'Preenche o reporte quem tem ao menos um liderado na equipe.' };
const ACP_SIT = { enviado:['aprovado', 'Enviado'], atrasado:['aprovado', 'Enviado com atraso'], dispensado:['cancelado', 'Dispensado'], ausente:['cancelado', 'Ausente'], agendada:['rascunho', 'Agendado'], pendente:['espera', 'Pendente'],
  vencido:['vencido', 'Atrasado'], nao_enviou:['recusado', 'Não enviado'], em_dia:['aprovado', 'Em dia'], suspensa:['cancelado', 'Suspenso'] };
const acpSit = (s, texto) => ACP_SIT[s] ? UI.estado(ACP_SIT[s][0], texto || ACP_SIT[s][1]) : '';
const ACP_COR = { conversa:'cortex', sol:'dendrito', cracha:'neuron' };
const acpDia = v => UI.data(v)?.toLocaleDateString('pt-BR', { day:'numeric', month:'long' }) || '';
const acpQuando = v => v ? `${acpDia(v)}, ${UI.hora(v)}` : '';
Object.assign(PES_MOTIVO, { ja_enviado:'Resposta já enviada.', duplicado:'Já existe uma rodada neste período.', outra_pessoa:'Este link é de outra pessoa.', vencido:'O prazo deste link terminou.', dispensado:'Você foi dispensado desta rodada.', inativa:'Ative a ferramenta antes de ligar os e-mails.', muitos:'Limite de exemplos atingido. Tente de novo em dez minutos.', sem_email:'A sua ficha não tem e-mail.' });

async function pageAcompanhamento(sub, sub2, ...mais){
  const vez = ++acp.vez, parte = sub ? ACP_PARTES[sub] : [[], 'acpInicio', 'Ferramentas de acompanhamento'];
  if (!parte){ history.replaceState(null, '', location.pathname + location.search + '#/acompanhamento'); return pageAcompanhamento(); }
  if (typeof window[parte[1]] !== 'function'){
    $('#main').innerHTML = UI.cab({ titulo:parte[2] }) + UI.esqueleto(5);
    try { await Promise.all(parte[0].map(carregarModulo)); }
    catch(e){ if (acpAqui(vez)) $('#main').innerHTML = UI.cab({ titulo:'Tela indisponível' }) + UI.nota('erro', `<b>Não foi possível carregar esta tela.</b><p>${esc(e.message)}. Confira a conexão e recarregue a página.</p>`); return; }
    if (!acpAqui(vez)) return;
  }
  return window[parte[1]](sub === 'pcm' || sub === 'perma' ? sub : sub2, ...(sub === 'pcm' || sub === 'perma' ? [sub2] : []), ...mais);
}
/* a resposta de uma tela que já saiu da frente não desenha por cima da nova */
const acpAqui = vez => vez === acp.vez && /^#\/acompanhamento(\/|$|\?)/.test(location.hash);
const acpDeNovo = () => { const r = route(); acp.calmo = true; const fim = pageAcompanhamento(r.sub, r.sub2, ...(r.mais || [])); acp.calmo = false; return fim; };
const acpEspera = html => { if (!acp.calmo) $('#main').innerHTML = html; };
function acpSemLeitura(r, oque){
  if (r.status === 'nao_encontrado') return UI.vazio({ titulo:'Endereço não encontrado.', acaoHtml:'<a class="btn solid" href="#/acompanhamento">Ver ferramentas</a>' });
  if (r.status === 'sem_permissao') return UI.nota('neutra', '<b>Acesso restrito ao Depto. de Pessoal.</b>');
  if (r.status === 'erro') return UI.nota('erro', `<b>Não foi possível carregar ${esc(oque)}.</b><p>Confira a conexão e tente de novo.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="acpDeNovo()">Tentar de novo</button></div>`);
  return UI.nota('atencao', `<b>${esc(pesMotivo(r))}</b>`);
}

/* ---------- as ferramentas ----------
   Uma casa por ferramenta, todas à vista de todos, ativas ou não. A que não
   é da pessoa fica clara e, no clique, diz a quem serve. Quem gere entra pela
   gestão nas que têm a tela de resposta em outro lugar. */
const acpFalta = f => ['pendente', 'vencido'].includes(f.situacao);
async function acpInicio(){
  const vez = acp.vez, cab = guia => UI.cab({ titulo:'Ferramentas de acompanhamento', guia });
  acpEspera(cab() + UI.esqueleto(5));
  const r = await pesRpc('acomp_inicio'); if (!acpAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = cab() + acpSemLeitura(r, 'as ferramentas'); return; }
  acp.inicio = r;
  const lista = r.ferramentas, faltam = lista.filter(f => f.ativa && f.minha && acpFalta(f)).length, fora = f => !f.minha && !r.gere;
  const detalhe = f => { if (!f.ativa || !f.minha) return ACP_FERR[f.chave][1];
    const falta = acpFalta(f), oque = f.chave === 'inventario' && falta ? `${f.faltam} ${f.faltam === 1 ? 'bem para conferir' : 'bens para conferir'}` : falta || f.situacao === 'enviado' || f.situacao === 'atrasado' ? f.titulo : null;
    return [oque || ACP_FERR[f.chave][1], falta && f.prazo ? UI.prazo(f.prazo) : f.proxima && !falta ? `próxima em ${acpDia(f.proxima)}` : f.situacao === 'agendada' && f.abre_em ? `abre ${UI.quando(f.abre_em).replace(/^hoje, /, 'hoje às ')}` : ''].filter(Boolean).join(', '); };
  $('#main').innerHTML = cab(faltam ? `${faltam} para responder.` : 'Nenhuma pendência.')
    + `<div id="acp-ferramentas">${UI.galeria(lista.map(f => ({ href:r.gere && !['pcm', 'perma'].includes(f.chave) ? '#/acompanhamento/gestao/' + f.chave : f.href, icone:ACP_FERR[f.chave][0], tom:ACP_COR[ACP_FERR[f.chave][0]], titulo:f.nome, detalhe:detalhe(f), inativo:fora(f),
        fimHtml:!f.ativa ? UI.estado('cancelado', 'Inativa') : f.minha ? acpSit(f.situacao) : '' })), { rotulo:'Ferramentas de acompanhamento' })}</div>`;
  const casas = [...document.querySelectorAll('#acp-ferramentas .n-galeria-casa')];
  casas.forEach((a, i) => { if (!fora(lista[i])) return; a.setAttribute('aria-haspopup', 'dialog'); a.onclick = ev => { if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); acpIndisponivel(lista[i]); }; });
}
const acpIndisponivel = f => NRO.janela(`<h3>${esc(f.nome)} não disponível para você</h3><p>${esc(ACP_SO[f.chave] || '')}</p><div class="n-acoes"><button type="button" class="btn solid" data-fecha="">Fechar</button></div>`, { tamanho:'pequena' });
/* as abas de uma ferramenta: o que a pessoa tem nela e, para quem gere, a gestão */
function acpFerrAbas(f, atual, aberta = null){
  const i = acp.inicio, eu = i?.ferramentas.find(x => x.chave === f); if (!eu) return [];
  const pesq = f === 'pcm' || f === 'perma', abre = aberta ?? (eu.livre || ['pendente', 'vencido', 'ausente'].includes(eu.situacao));
  return (pesq ? [abre && ['responder', 'Responder'], (f === 'perma' || i.sou_gestor || i.pessoal) && ['resultados', 'Resultados'], ['envios', 'Meus envios', eu.envios?.length]]
    : [eu.minha && ['minha', { reporte:'Meu reporte', recadastro:'Meus dados', inventario:'Meus bens' }[f], eu.href], eu.painel && ['painel', 'Painel da semana', eu.href + '/painel']]).filter(Boolean).map(a => pesq ? [a[0], a[1], `#/acompanhamento/${f}/${a[0]}`, a[2]] : a)
    .concat(i.gere ? [['gestao', 'Gestão', '#/acompanhamento/gestao/' + f]] : []);
}
const acpFerrTopo = (f, atual, aberta) => { const l = acpFerrAbas(f, atual, aberta); return l.length > 1 ? UI.secoes(l, atual, acp.inicio.ferramentas.find(x => x.chave === f).nome).replace(/^<\w+/, x => `${x} data-aba="${esc(l.find(a => a[0] === atual)?.[1] || '')}"`) : ''; };
/* o prazo próprio de alguém: leva direto ao que a pessoa tem a responder */
async function acpLink(id){
  const vez = acp.vez; acpEspera(UI.cab({ titulo:'Prazo' }) + UI.esqueleto(2));
  const r = await pesRpc('acomp_link', { p_id:id }); if (!acpAqui(vez)) return;
  if (r.ok){ location.replace(location.pathname + location.search + r.href); return; }
  $('#main').innerHTML = UI.cab({ titulo:'Prazo' }) + UI.vazio({ titulo:r.status === 'nao_encontrado' ? 'Link cancelado ou inexistente.' : pesMotivo(r), acaoHtml:'<a class="btn solid" href="#/acompanhamento">Ver ferramentas</a>' });
}

/* ============================================================
   PCM E PERMA: responder, resultados e os próprios envios
   ============================================================ */
const ACP_TXT = { pcm:{ nome:'PCM', info:'Pesquisa mensal, curta: como a pessoa se sente na equipe, a gestão que recebe e a última reunião geral.', guarda:'Resposta guardada sem o seu nome. O resultado só aparece com três respostas ou mais.' },
  perma:{ nome:'PERMA', info:'Pesquisa semestral de bem-estar: emoções positivas, engajamento, relacionamentos, sentido e realização.', guarda:'Resposta guardada sem o seu nome. A equipe vê só a média geral, com dez respostas ou mais.' } };
async function acpPesquisa(f, parte, reg){
  const vez = acp.vez, T = ACP_TXT[f], cab = UI.cab({ voltar:['Ferramentas', '#/acompanhamento'], titulo:T.nome, info:T.info });
  acpEspera(cab + UI.esqueleto(6));
  const [i, q] = await Promise.all([pesRpc('acomp_inicio'), pesRpc('acomp_formulario', { p_ferramenta:f })]); if (!acpAqui(vez)) return;
  if (!i.ok){ $('#main').innerHTML = cab + acpSemLeitura(i, `a ${T.nome}`); return; }
  acp.inicio = i;
  const eu = i.ferramentas.find(x => x.chave === f), aberta = q.ok && !!q.perguntas, abas = acpFerrAbas(f, null, aberta).filter(a => a[0] !== 'gestao');
  const tab = abas.some(a => a[0] === parte) ? parte : abas[0][0];
  $('#main').innerHTML = cab + acpFerrTopo(f, tab, aberta) + `<div id="acp-corpo">${UI.esqueleto(5)}</div>`;
  if (tab === 'responder') return acpFormulario(f, q);
  if (tab === 'envios'){ $('#acp-corpo').innerHTML = acpEnvios(eu, q); return; }
  return f === 'pcm' ? acpPcmResultados(vez, reg) : acpPermaResultados(vez);
}
function acpEnvios(eu, q){
  const prox = q.proxima || eu?.proxima;
  return UI.secao({ solta:true, corpoHtml:UI.lista((eu?.envios || []).map(e => UI.item({ titulo:e.titulo, detalhe:e.enviado_em ? `em ${acpDia(e.enviado_em)}` : '', fimHtml:acpSit(e.situacao) })), UI.vazio({ titulo:prox ? `Nenhum envio. A primeira abre em ${acpDia(prox)}.` : 'Nenhum envio.' })) });
}

/* ---------- o formulário ----------
   Um assunto por passo, para responder com calma: na PCM, a equipe, a gestão
   e a última reunião geral; na PERMA, oito perguntas de cada vez. As
   respostas ficam só na memória da página até o envio: nada delas vai para
   o aparelho, que pode ser de uso comum. */
const ACP_BLOCO = { equipe:['Equipe', 'Só o Depto. de Pessoal lê, sem o seu nome.'], gestao:['Gestão', 'O seu gestor e quem está acima dele leem, sem o seu nome.'], reuniao:['Reunião geral', 'As lideranças e o Depto. de Pessoal leem, sem o seu nome.'] };
function acpPassos(f, q){
  if (f === 'pcm') return ['equipe', 'gestao', 'reuniao'].map(b => ({ b, nome:ACP_BLOCO[b][0], l:q.perguntas.filter(p => p.bloco === b) })).filter(x => x.l.length);
  const passo = 8, l = q.perguntas; return Array.from({ length:Math.ceil(l.length / passo) }, (_, k) => ({ curto:`${k * passo + 1} a ${Math.min(l.length, (k + 1) * passo)}`, nome:`Perguntas ${k * passo + 1} a ${Math.min(l.length, (k + 1) * passo)}`, l:l.slice(k * passo, (k + 1) * passo) }));
}
/* a resposta espontânea ainda não tem rodada: o rascunho fica pela ferramenta */
const acpRascunho = () => acp.q.livre ? 'livre-' + acp.f : acp.q.rodada.id;
function acpFormulario(f, q){ Object.assign(acp, { f, q, passos:acpPassos(f, q), passo:0 }); acp.resp[acpRascunho()] ||= {}; acpPasso(0, false); }
function acpPasso(n, foco = true){
  const { f, q, passos } = acp, R = acp.resp[acpRascunho()], T = ACP_TXT[f], x = passos[n], fim = n === passos.length - 1; acp.passo = n;
  const pergunta = p => { if (p.tipo === 'aberta') return `<div class="acp-q">${UI.campo({ id:'q-' + p.chave, rotulo:p.texto, linhas:4, opcional:true, valor:R[p.chave] || '', ajuda:ACP_BLOCO[p.bloco]?.[1], extra:{ maxlength:2000 } })}</div>`;
    const c = p.maximo - p.minimo + 1, v = R[p.chave];
    return `<fieldset class="acp-q" id="q-${esc(p.chave)}"><legend>${esc(p.texto)}</legend><div class="acp-linha"><div class="acp-reg${c > 7 ? ' longa' : ''}" style="--n:${c}"><div class="acp-escala">${Array.from({ length:c }, (_, k) => k + p.minimo).map(k => `<label class="n-escolha"><input type="radio" name="${esc(p.chave)}" value="${k}"${String(v) === String(k) ? ' checked' : ''}>${k}</label>`).join('')}</div>
      <div class="acp-pontas"><span>${esc(p.rotulo_min)}</span><span>${esc(p.rotulo_max)}</span></div></div>${p.opcional ? `<label class="acp-na"><input type="radio" name="${esc(p.chave)}" value="na"${v === 'na' ? ' checked' : ''}><span>Prefiro não responder</span></label>` : ''}</div><p class="n-erro" role="alert"></p></fieldset>`; };
  const de = x.b === 'gestao' && q.sobre ? `<div class="acp-sobre">${pesPessoa(q.sobre)}${q.poucos ? `<p class="n-ajuda">Menos de três pessoas respondem sobre esta gestão: o resultado dela não aparece.</p>` : ''}</div>` : x.b === 'reuniao' && q.reuniao ? `<div class="acp-sobre"><b>${esc(q.reuniao.titulo)}</b><p class="n-ajuda">${esc(acpDia(q.reuniao.data))}</p></div>` : '';
  /* no computador, o prazo, as partes e os botões ficam ao lado das perguntas; no celular, em cima e na barra de baixo */
  const escalas = l => l.filter(p => p.tipo === 'escala'), feitas = l => escalas(l).filter(p => R[p.chave] != null).length, parte = p => `${feitas(p.l)} de ${escalas(p.l).length}`;
  $('#acp-corpo').innerHTML = `<form class="acp-form" id="acp-form" novalidate>
    <div class="acp-lado${n ? ' depois' : ''}">${UI.nota(q.situacao === 'vencido' ? 'atencao' : 'neutra', q.livre ? `<b>${esc(T.nome)} inativa</b><p>A resposta é livre e vale para ${esc(q.rodada.titulo.replace(/, espontânea$/, '').toLowerCase())}. ${esc(T.guarda)}</p>` : `<b>${esc(q.rodada.titulo)}: ${esc(q.situacao === 'vencido' ? `prazo encerrado em ${acpQuando(q.rodada.prazo)}` : `responda até ${acpQuando(q.rodada.prazo)}`)}</b><p>${esc(T.guarda)}</p>`)}
    ${passos.length > 1 ? UI.caminho(passos.map((p, k) => ({ nome:p.curto || p.nome, situacao:k < n ? 'feito' : k === n ? 'agora' : 'falta', texto:parte(p) })), 'Partes da pesquisa', { dePe:true }) : ''}</div>
    <section class="n-secao acp-perg"><div class="n-secao-topo${x.curto ? ' sr' : ''}"><h2 id="acp-parte" tabindex="-1">${esc(x.nome)}</h2></div>${de}${x.l.map(pergunta).join('')}</section>
    <div class="n-decisao"><p id="acp-conta" aria-live="polite"></p>${n ? `<button type="button" class="btn ghost" onclick="acpPasso(${n - 1})">Voltar</button>` : ''}<button class="btn solid dir">${fim ? 'Enviar respostas' : 'Continuar'}</button></div></form>`;
  const form = $('#acp-form'), conta = () => { $('#acp-conta').textContent = `${feitas(q.perguntas)} de ${escalas(q.perguntas).length} respondidas`; const d = form.querySelectorAll('.n-etapa-d>span')[n]; if (d) d.textContent = parte(x); };
  form.oninput = ev => { const c = ev.target, k = c.name.replace(/^q-/, ''); if (c.type === 'radio'){ R[c.name] = c.value; const e = c.closest('.acp-q'); e.classList.remove('falta'); e.querySelector('.n-erro').textContent = ''; } else R[k] = c.value; conta(); };
  form.onsubmit = ev => { ev.preventDefault(); const faltam = x.l.filter(p => p.tipo === 'escala' && R[p.chave] == null).map(p => p.chave); if (faltam.length) return acpFaltam(faltam); return fim ? acpEnviar(form.querySelector('.n-decisao .btn.solid')) : acpPasso(n + 1); };
  conta(); if (foco){ window.scrollTo({ top:0, behavior:'instant' }); $('#acp-parte').focus({ preventScroll:true }); }
}
function acpFaltam(faltam){
  /* a primeira que falta pode estar num passo anterior */
  const n = acp.passos.findIndex(x => x.l.some(p => faltam.includes(p.chave))); if (n !== acp.passo) acpPasso(n);
  faltam.forEach((k, i) => { const e = document.getElementById('q-' + k); if (!e?.matches('fieldset')) return; e.classList.add('falta'); e.querySelector('.n-erro').textContent = 'Escolha uma resposta.'; if (!i){ e.scrollIntoView({ block:'center' }); e.querySelector('input')?.focus({ preventScroll:true }); } });
  toast(faltam.length === 1 ? 'Falta uma resposta.' : `Faltam ${faltam.length} respostas.`, true);
}
async function acpEnviar(bt){
  const { f, q } = acp, R = acp.resp[acpRascunho()], faltam = q.perguntas.filter(p => p.tipo === 'escala' && R[p.chave] == null).map(p => p.chave);
  if (faltam.length) return acpFaltam(faltam);
  if (!await NRO.perguntar({ titulo:'Enviar as respostas?', texto:'Não é possível corrigir depois: o portal não sabe qual resposta é a sua.', botao:'Enviar respostas' })) return;
  const r = await pesFazer(bt, 'acomp_responder', { p:{ ...(q.livre ? { livre:true, ferramenta:f } : { rodada_id:q.rodada.id }), respostas:R } }, { calado:true });
  if (r.status === 'incompleto') return acpFaltam(r.faltam);
  if (!r.ok) return toast(pesMotivo(r), true);
  delete acp.resp[acpRascunho()]; await carregarObrigacoes();
  const perfil = r.perfil ? UI.secao({ titulo:'Perfil individual', info:'De 0 a 10. Em solidão e emoções negativas, menor é melhor.', corpoHtml:UI.medidas.barras(ACP_DIM.filter(d => r.perfil[d[0]] != null).map(d => ({ rotulo:d[1], valor:r.perfil[d[0]], tom:'N Lon'.includes(d[0]) ? 'me-fraco' : 'me-forte' })), { titulo:'Perfil individual', ate:10, casas:1, tabela:false }) + '<p class="n-ajuda">Aparece só agora. O portal não guarda o perfil de cada pessoa.</p>' }) : '';
  $('#main').innerHTML = UI.feito({ titulo:'Respostas enviadas', texto:r.atrasado ? 'Registradas fora do prazo.' : '', acaoHtml:`<a class="btn solid" href="#/acompanhamento">Ver ferramentas</a>${f === 'perma' || acp.inicio?.sou_gestor || acp.inicio?.pessoal ? `<a class="btn ghost" href="#/acompanhamento/${f}/resultados">Ver resultados</a>` : ''}` }) + perfil;
  document.querySelector('#main h1').focus(); window.scrollTo({ top:0, behavior:'instant' });
}

/* ---------- um número da rodada contra a meta ----------
   l: a mesma medida em cada rodada, da mais recente à mais antiga (null
   quando não houve respostas que bastassem). A meta é a marca dos melhores
   10% dos gestores, quando há com quem comparar, ou a mediana das rodadas
   anteriores da mesma medida. */
const acpNum = (v, c = 1) => v == null ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits:c, maximumFractionDigits:c });
const acpMes = t => String(t || '').replace(/^(\S{3})\S*( de )?(\d{2})?(\d{2})?$/, (_, m, _d, _s, a) => m.toLowerCase() + (a ? ' ' + a : ''));
const acpMediana = v => { const o = v.slice().sort((a, b) => a - b), k = o.length >> 1; return o.length % 2 ? o[k] : (o[k - 1] + o[k]) / 2; };
function acpIndicador(id, nome, l, i, rodadas, op = {}){
  const c = op.casas || 0, passadas = l.slice(i + 1).filter(v => v != null), antes = l.slice(i + 1).findIndex(v => v != null), r1 = v => +v.toFixed(c);
  return { id:'acp-' + id, nome, valor:l[i], casas:c, un:op.un || '', ate:op.ate, sentido:op.sentido || 'mais', info:op.info, folga:op.folga ?? .1, periodo:rodadas[i],
    antes:passadas[0] ?? null, quando:antes < 0 ? '' : `em ${op.curto ? op.curto(rodadas[i + 1 + antes]) : rodadas[i + 1 + antes]}`,
    metas:[op.topo != null && { chave:'gestores', nome:'Melhores 10% dos gestores', nota:op.topoNota, valor:op.topo }, passadas.length > 1 && { chave:'historico', nome:'Histórico', nota:'Mediana das rodadas anteriores', valor:r1(acpMediana(passadas)) }, passadas.length && { chave:'antes', nome:'Rodada anterior', valor:passadas[0] }].filter(Boolean),
    serie:l.slice(i + 1, i + 9).map((v, k) => ({ rotulo:op.curto ? op.curto(rodadas[i + 1 + k]) : rodadas[i + 1 + k], longo:rodadas[i + 1 + k], valor:v })).reverse() };
}

/* ---------- os resultados da PCM ----------
   A gestão: a pessoa vê a própria, e quem está acima, a de cada gestor. A
   equipe e a reunião geral: quem lidera e o Depto. de Pessoal. O que se
   escreve sobre a equipe chega só ao Pessoal. */
const ACP_PCM = { gestao:['Gestão', 'Gestão, por pergunta', 'Comentários sobre a gestão'], equipe:['Equipe', 'Equipe, por pergunta', 'Comentários sobre a equipe'], reuniao:['Reunião geral', 'Reunião geral, por pergunta', 'Comentários sobre a reunião geral'] };
async function acpPcmResultados(vez, reg){
  const r = await pesRpc('pcm_resultados', reg ? { p_registro:+reg } : undefined); if (!acpAqui(vez)) return;
  if (!r.ok){ $('#acp-corpo').innerHTML = acpSemLeitura(r, 'os resultados'); return; }
  /* os comentários sobre a própria gestão vêm na leitura da pessoa */
  const meu = !reg && r.sou_gestor ? await pesRpc('pcm_resultados', { p_registro:pesEu() }) : null; if (!acpAqui(vez)) return;
  acp.pcm = reg ? { meta:r.meta, blocos:{ gestao:r.rodadas } } : { meta:r.meta, blocos:{ gestao:meu?.ok ? meu.rodadas : r.eu, equipe:r.equipe, reuniao:r.reuniao } };
  acp.pcm.rodadas = [...new Map(Object.values(acp.pcm.blocos).flatMap(l => l || []).map(x => [x.referencia, x.rodada])).entries()].sort((a, b) => a[0] < b[0] ? 1 : -1); acp.mes = 0; const abaixo = r.gestores || [];
  $('#acp-corpo').innerHTML = (reg ? `<div class="acp-de"><a class="n-voltar" href="#/acompanhamento/pcm/resultados">${UI.ic('voltar', 'p')}Resultados</a>${pesPessoa(r.pessoa)}</div>` : '') + '<div id="acp-pcm"></div>'
    + (abaixo.length ? UI.secao({ solta:true, id:'acp-abaixo', titulo:'Gestores da sua equipe', corpoHtml:`<div class="acp-cartoes">${abaixo.map(g => acpCartao(g, r.meta)).join('')}</div>` }) : '');
  acpPcmMes(0);
}
function acpCartao(g, meta){
  const l = g.rodadas, i = acpIndicador(`g${g.pessoa.registro}`, 'Respostas favoráveis', l.map(x => x.suficiente ? x.favoravel : null), 0, l.map(x => x.rodada), { un:'%', ate:100, curto:acpMes, topo:meta?.favoravel });
  return `<a class="acp-cartao" href="#/acompanhamento/pcm/resultados/${g.pessoa.registro}">${pesPessoa(g.pessoa)}${i.valor == null ? `<p class="n-ajuda">Menos de três respostas${l[0] ? ` em ${esc(acpMes(l[0].rodada))}` : ''}: sem resultado.</p>` : UI.meta.numero(i, { sub:'favoráveis', solto:true })}</a>`;
}
function acpPcmMes(i){
  acp.mes = +i; const { rodadas, blocos, meta } = acp.pcm, el = $('#acp-pcm'); if (!el) return;
  if (!rodadas.length){ el.innerHTML = UI.vazio({ titulo:'Nenhuma rodada encerrada.' }); return; }
  const nomes = rodadas.map(x => x[1]); let luz = true;
  const bloco = b => { const l = blocos[b]; if (!l) return '';
    const por = rodadas.map(([ref]) => l.find(x => x.referencia === ref)), r = por[acp.mes], bom = por.map(x => x?.suficiente ? x : null); if (!r && b === 'reuniao') return '';
    const op = { curto:acpMes, ...(b === 'gestao' && !acp.mes && meta ? { topo:meta.favoravel, topoNota:`Entre ${meta.gestores} gestores` } : {}) };
    if (!r?.suficiente) return UI.widget({ tam:'w12', titulo:ACP_PCM[b][0], corpoHtml:'<p class="pes-nada">Menos de três respostas: sem resultado nesta rodada.</p>' });
    const primeira = luz; luz = false;
    const geral = acpIndicador(b, `${ACP_PCM[b][0]}: respostas favoráveis`, bom.map(x => x?.favoravel ?? null), acp.mes, nomes, { ...op, un:'%', ate:100, info:'Parte das notas que foi 4 ou 5.' });
    const perguntas = r.perguntas.filter(p => p.media != null).map(p => acpIndicador(`${b}-${p.chave}`, p.nome, bom.map(x => x?.perguntas.find(y => y.chave === p.chave)?.media ?? null), acp.mes, nomes, { curto:acpMes, casas:1, ate:5, info:`${p.texto}. Média de 1 a 5.`, folga:.05 }));
    return UI.widget({ titulo:ACP_PCM[b][0], luz:primeira, id:'acp-b-' + b, corpoHtml:UI.meta.numero(geral, { sub:'favoráveis' }) + `<p class="n-ajuda fim">${[b === 'reuniao' && r.reuniao ? `${r.reuniao.titulo}, ${acpDia(r.reuniao.data)}` : '', `${r.n} respostas`, `Média ${acpNum(r.media)} de 5`].filter(Boolean).map(esc).join('. ')}.</p>` })
      + UI.widget({ tam:'w8', titulo:ACP_PCM[b][1], corpoHtml:`<ul class="n-metas acp-metas">${perguntas.map(UI.meta.linha).join('')}</ul>` })
      + (r.comentarios ? UI.widget({ tam:'w12', titulo:ACP_PCM[b][2], acaoHtml:r.comentario_de ? UI.info(`Pergunta: "${r.comentario_de}" Aparecem fora de ordem e sem nome.`, 'Sobre os comentários') : '', corpoHtml:r.comentarios.length ? `<ul class="acp-falas">${r.comentarios.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : '<p class="pes-nada">Nenhum comentário.</p>' }) : ''); };
  el.innerHTML = `<div class="acp-barra">${UI.campo({ id:'acp-mes', rotulo:'Rodada', opcoes:nomes.map((x, k) => [k, x]), valor:acp.mes, extra:{ onchange:'acpPcmMes(this.value)' } })}</div><div class="n-widgets acp-w">${['gestao', 'equipe', 'reuniao'].map(bloco).join('')}</div>`;
}

/* ---------- os resultados da PERMA: a equipe inteira ---------- */
const ACP_DIM = [['P', 'Emoções positivas'], ['E', 'Engajamento'], ['R', 'Relacionamentos'], ['M', 'Sentido'], ['A', 'Realização'], ['H', 'Saúde'], ['N', 'Emoções negativas'], ['Lon', 'Solidão']];
async function acpPermaResultados(vez){
  const r = await pesRpc('perma_resultados'); if (!acpAqui(vez)) return;
  if (!r.ok){ $('#acp-corpo').innerHTML = acpSemLeitura(r, 'os resultados'); return; }
  acp.perma = r.rodadas.filter(x => x.suficiente); acp.periodo = 0; acpPermaPeriodo(0);
}
function acpPermaPeriodo(i){
  acp.periodo = +i; const l = acp.perma, r = l[acp.periodo], el = $('#acp-corpo'); if (!el) return;
  if (!r){ el.innerHTML = UI.vazio({ titulo:'Nenhum resultado publicado.' }); return; }
  const nomes = l.map(x => x.titulo), ind = ACP_DIM.filter(d => r.dimensoes[d[0]] != null).map(d => acpIndicador('perma-' + d[0], d[1], l.map(x => x.dimensoes[d[0]] ?? null), acp.periodo, nomes, { casas:1, ate:10, folga:.05, sentido:'N Lon'.split(' ').includes(d[0]) ? 'menos' : 'mais', info:`Média da equipe, de 0 a 10.${'N Lon'.split(' ').includes(d[0]) ? ' Menor é melhor.' : ''}` }));
  const cinco = ind.slice(0, 5), TOM = { bom:'ok', perto:'atencao', ruim:'erro', sem:'me-forte' };
  el.innerHTML = `<div class="acp-barra">${UI.campo({ id:'acp-periodo', rotulo:'Período', opcoes:l.map((x, k) => [k, x.titulo]), valor:acp.periodo, extra:{ onchange:'acpPermaPeriodo(this.value)' } })}</div>
    <div class="n-widgets acp-w">${UI.widget({ titulo:'Metas', luz:true, acaoHtml:UI.info('A meta de cada dimensão é a mediana dos períodos anteriores. Com um só, é ele.', 'Sobre as metas'), corpoHtml:(UI.meta.placar(ind) || '<p class="pes-nada">Primeiro período: sem com o que comparar.</p>') + UI.meta.mudancas(ind) + `<p class="n-ajuda fim">${r.n} respostas</p>` })}
      ${UI.widget({ tam:'w8', titulo:'Média da equipe, de 0 a 10', corpoHtml:UI.medidas.colunas(cinco.map(x => ({ rotulo:x.nome, valor:x.valor, tom:TOM[UI.meta.situacao(x)] })), { titulo:`PERMA da equipe, ${r.titulo}`, ate:10, casas:1, altura:190 }) })}
      ${UI.widget({ tam:'w12', titulo:'Por dimensão', corpoHtml:`<ul class="n-metas">${ind.map(UI.meta.linha).join('')}</ul>` })}</div>
    <p class="n-ajuda acp-fonte">Instrumento: PERMA-Profiler. Butler, J., e Kern, M. L. (2016). International Journal of Wellbeing, 6(3), 1-48. <a href="https://doi.org/10.5502/ijw.v6i3.1" target="_blank" rel="noopener">doi:10.5502/ijw.v6i3.1</a></p>`;
}

/* ---------- uma medida rodada a rodada ----------
   l: [{ rotulo, longo, valor, aberta }], da mais antiga à mais recente. A
   meta é a mediana das encerradas; a que ainda corre fica apagada, sem
   julgamento. Serve à gestão, ao reporte e às reuniões gerais. */
function acpEvolucao(l, op = {}){
  const v = l.filter(x => !x.aberta && x.valor != null).map(x => x.valor), meta = v.length > 1 ? Math.round(acpMediana(v)) : null, folga = .1;
  return UI.medidas.colunas(l.map(x => ({ ...x, tom:x.aberta || meta == null ? 'me-fraco' : x.valor >= meta ? 'ok' : x.valor >= meta * (1 - folga) ? 'atencao' : 'erro' })),
    { altura:120, ...op, meta:meta ? { valor:meta, nome:`Meta, mediana das encerradas: ${op.escreve ? op.escreve(meta) : `${meta}${op.un || ''}`}` } : null });
}
/* os envios de cada semana do reporte; quem não consolida não recebe nada */
async function acpReporteSemanas(){
  const r = await pesRpc('reporte_historico'); if (!r.ok || !(r.semanas?.length > 1)) return '';
  return UI.widget({ tam:'w12', id:'acp-semanas', titulo:'Reportes no prazo, por semana', corpoHtml:acpEvolucao(r.semanas.map(s => ({ rotulo:UI.data(s.semana).toLocaleDateString('pt-BR', { day:'numeric', month:'short' }).replace('.', '').replace(' de ', ' '), longo:`Semana de ${acpDia(s.semana)}`, valor:s.no_prazo, aberta:s.aberta, dica:`${s.no_prazo} no prazo${s.enviados > s.no_prazo ? `, ${s.enviados - s.no_prazo} com atraso` : ''}` })), { titulo:'Reportes no prazo', escreve:n => `${n} ${n === 1 ? 'reporte' : 'reportes'}` }) });
}
