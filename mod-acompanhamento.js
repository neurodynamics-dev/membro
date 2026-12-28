/* ============================================================
   FERRAMENTAS DE ACOMPANHAMENTO
   O que a equipe responde de tempos em tempos, com o prazo e o resultado.

     #/acompanhamento                          as ferramentas              aqui
     #/acompanhamento/pcm[/<parte>[/<reg>]]    a pesquisa sobre a gestão   aqui
     #/acompanhamento/perma[/<parte>]          a pesquisa de bem-estar     aqui
     #/acompanhamento/link/<id>                o prazo próprio de alguém   aqui
     #/acompanhamento/gestao/<ferramenta>      o painel do Pessoal         mod-acompanhamento-gestao.js
     #/acompanhamento/reunioes[/<id>]          reuniões gerais             mod-acompanhamento-casos.js
     #/acompanhamento/ocorrencias, processo/<id>                           mod-acompanhamento-casos.js

   O reporte, o recadastro e o inventário são respondidos nas telas deles.
   Quem respondeu e o que foi respondido são gravados em lugares separados:
   a tela nunca recebe os dois juntos. As peças da gente (pesRpc, pesFazer,
   pesForma, pesPessoa) vêm de mod-pessoas.js.
   ============================================================ */
const acp = { vez:0, inicio:null, resp:{}, mes:0, periodo:0 };
const ACP_PARTES = { pcm:[[], 'acpPesquisa', 'PCM'], perma:[[], 'acpPesquisa', 'PERMA'], link:[[], 'acpLink', 'Prazo'],
  gestao:[['acompanhamento-gestao'], 'pageAcpGestao', 'Gestão'], reunioes:[['acompanhamento-casos'], 'pageAcpReunioes', 'Reuniões gerais'],
  ocorrencias:[['acompanhamento-casos'], 'pageAcpOcorrencias', 'Ocorrências'], processo:[['acompanhamento-casos'], 'pageAcpProcesso', 'Processo disciplinar'] };
const ACP_FERR = { reporte:['documento', 'Semanal, de quem lidera'], pcm:['conversa', 'Mensal, sobre a gestão'], perma:['sol', 'Semestral, sobre bem-estar'], recadastro:['cracha', 'Dados da ficha'], inventario:['patrimonio', 'Bens sob a sua guarda'] };
const ACP_SIT = { enviado:['aprovado', 'Enviado'], atrasado:['aprovado', 'Enviado com atraso'], dispensado:['cancelado', 'Dispensado'], ausente:['cancelado', 'Ausente'], agendada:['rascunho', 'Agendado'], pendente:['espera', 'Pendente'],
  vencido:['vencido', 'Atrasado'], nao_enviou:['recusado', 'Não enviado'], em_dia:['aprovado', 'Em dia'], suspensa:['cancelado', 'Suspenso'] };
const acpSit = (s, texto) => ACP_SIT[s] ? UI.estado(ACP_SIT[s][0], texto || ACP_SIT[s][1]) : '';
const ACP_COR = { conversa:'cortex', sol:'dendrito', cracha:'neuron' };
const acpIcone = f => UI.quadro(ACP_FERR[f]?.[0] || 'formulario', { tom:ACP_COR[ACP_FERR[f]?.[0]] });
const acpDia = v => UI.data(v)?.toLocaleDateString('pt-BR', { day:'numeric', month:'long' }) || '';
const acpQuando = v => v ? `${acpDia(v)}, ${UI.hora(v)}` : '';
Object.assign(PES_MOTIVO, { ja_enviado:'Resposta já enviada.', duplicado:'Já existe uma rodada neste período.', outra_pessoa:'Este link é de outra pessoa.', vencido:'O prazo deste link terminou.', dispensado:'Você foi dispensado desta rodada.' });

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
const acpAbas = atual => UI.secoes([['', 'Ferramentas', '#/acompanhamento'], ['reunioes', 'Reuniões gerais', '#/acompanhamento/reunioes'], ['ocorrencias', 'Ocorrências', '#/acompanhamento/ocorrencias']], atual, 'Acompanhamento');
function acpSemLeitura(r, oque){
  if (r.status === 'nao_encontrado') return UI.vazio({ titulo:'Endereço não encontrado.', acaoHtml:'<a class="btn solid" href="#/acompanhamento">Ver ferramentas</a>' });
  if (r.status === 'sem_permissao') return UI.nota('neutra', '<b>Acesso restrito ao Depto. de Pessoal.</b>');
  if (r.status === 'erro') return UI.nota('erro', `<b>Não foi possível carregar ${esc(oque)}.</b><p>Confira a conexão e tente de novo.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="acpDeNovo()">Tentar de novo</button></div>`);
  return UI.nota('atencao', `<b>${esc(pesMotivo(r))}</b>`);
}

/* ---------- as ferramentas ---------- */
async function acpInicio(){
  const vez = acp.vez, cab = guia => UI.cab({ titulo:'Ferramentas de acompanhamento', guia }) + acpAbas('');
  acpEspera(cab() + UI.esqueleto(5));
  const r = await pesRpc('acomp_inicio'); if (!acpAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = cab() + acpSemLeitura(r, 'as ferramentas'); return; }
  acp.inicio = r;
  const minhas = r.ferramentas.filter(f => f.ativa && f.minha), faltam = minhas.filter(f => ['pendente', 'vencido'].includes(f.situacao));
  const linha = f => { const falta = faltam.includes(f), quando = f.chave === 'inventario' && falta ? `${f.faltam} ${f.faltam === 1 ? 'bem para conferir' : 'bens para conferir'}` : falta || f.situacao === 'enviado' || f.situacao === 'atrasado' ? f.titulo : null;
    return UI.item({ href:f.href, iconeHtml:acpIcone(f.chave), titulo:f.nome, detalhe:[quando || ACP_FERR[f.chave][1], falta && f.prazo ? UI.prazo(f.prazo) : f.proxima && !falta ? `abre em ${acpDia(f.proxima)}` : f.situacao === 'agendada' && f.abre_em ? `abre ${UI.quando(f.abre_em).replace(/^hoje, /, 'hoje às ')}` : ''].filter(Boolean).join(', '), quebra:true, fimHtml:acpSit(f.situacao) + UI.ic('ir', 'n-seta') }); };
  $('#main').innerHTML = cab(faltam.length ? `${faltam.length} para responder.` : 'Nenhuma pendência.')
    + UI.secao({ id:'acp-minhas', solta:true, corpoHtml:UI.lista(minhas.map(linha), UI.vazio({ titulo:'Nenhuma ferramenta ativa.' })) })
    + (r.gere ? UI.secao({ id:'acp-gere', titulo:'Gestão das ferramentas', info:'Visível só para o Depto. de Pessoal.', corpoHtml:UI.lista(r.ferramentas.map(f => UI.item({ href:'#/acompanhamento/gestao/' + f.chave, iconeHtml:acpIcone(f.chave), titulo:f.nome,
        fimHtml:UI.estado(f.ativa ? 'aprovado' : 'cancelado', f.ativa ? 'Ativa' : 'Inativa') + UI.ic('ir', 'n-seta') }))) }) : '');
}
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
const ACP_TXT = { pcm:{ nome:'PCM', info:'Pesquisa mensal: cada pessoa avalia a gestão que recebe.', guarda:'Resposta guardada sem o seu nome. O resultado aparece com três respostas ou mais, e os comentários saem fora de ordem.' },
  perma:{ nome:'PERMA', info:'Pesquisa semestral de bem-estar: emoções positivas, engajamento, relacionamentos, sentido e realização.', guarda:'Resposta guardada sem o seu nome. A equipe vê só a média geral, com dez respostas ou mais.' } };
async function acpPesquisa(f, parte, reg){
  const vez = acp.vez, T = ACP_TXT[f];
  acpEspera(UI.cab({ voltar:['Ferramentas', '#/acompanhamento'], titulo:T.nome, info:T.info }) + UI.esqueleto(6));
  const [i, q] = await Promise.all([pesRpc('acomp_inicio'), pesRpc('acomp_formulario', { p_ferramenta:f })]); if (!acpAqui(vez)) return;
  if (!i.ok){ $('#main').innerHTML = UI.cab({ voltar:['Ferramentas', '#/acompanhamento'], titulo:T.nome }) + acpSemLeitura(i, `a ${T.nome}`); return; }
  acp.inicio = i;
  const eu = i.ferramentas.find(x => x.chave === f), aberta = q.ok && !!q.perguntas, ve = f === 'perma' || i.sou_gestor, envios = eu?.envios || [];
  const abas = [aberta && ['responder', 'Responder'], ve && ['resultados', 'Resultados'], ['envios', 'Meus envios', envios.length]].filter(Boolean);
  const tab = abas.some(a => a[0] === parte) ? parte : abas[0][0];
  $('#main').innerHTML = UI.cab({ voltar:['Ferramentas', '#/acompanhamento'], titulo:T.nome, info:T.info,
      acoes:i.gere ? [`<a class="btn ghost" href="#/acompanhamento/gestao/${f}">${UI.ic('ajustes')}Gerir</a>`] : null })
    + (abas.length > 1 ? UI.secoes(abas.map(([k, t, n]) => [k, t, `#/acompanhamento/${f}/${k}`, n]), tab, T.nome) : '') + `<div id="acp-corpo">${UI.esqueleto(5)}</div>`;
  if (tab === 'responder') return acpFormulario(f, q);
  if (tab === 'envios'){ $('#acp-corpo').innerHTML = acpEnvios(eu, q); return; }
  return f === 'pcm' ? acpPcmResultados(vez, reg) : acpPermaResultados(vez);
}
function acpEnvios(eu, q){
  const prox = q.proxima || eu?.proxima;
  return UI.secao({ solta:true, corpoHtml:UI.lista((eu?.envios || []).map(e => UI.item({ titulo:e.titulo, detalhe:e.enviado_em ? `em ${acpDia(e.enviado_em)}` : '', fimHtml:acpSit(e.situacao) })), UI.vazio({ titulo:prox ? `Nenhum envio. A primeira abre em ${acpDia(prox)}.` : 'Nenhum envio.' })) });
}

/* ---------- o formulário ----------
   As respostas ficam só na memória da página até o envio: nada delas vai
   para o aparelho, que pode ser de uso comum. */
function acpFormulario(f, q){
  const R = acp.resp[q.rodada.id] ||= {}, T = ACP_TXT[f], esc1 = q.perguntas.filter(p => p.tipo === 'escala'), abertas = q.perguntas.filter(p => p.tipo === 'aberta'); acp.q = q; acp.f = f;
  const pergunta = p => { const n = p.maximo - p.minimo + 1, v = R[p.chave];
    return `<fieldset class="acp-q" id="q-${esc(p.chave)}"><legend>${esc(p.texto)}</legend><div class="acp-linha"><div class="acp-reg" style="--n:${n}"><div class="acp-escala">${Array.from({ length:n }, (_, k) => k + p.minimo).map(k => `<label class="n-escolha"><input type="radio" name="${esc(p.chave)}" value="${k}"${String(v) === String(k) ? ' checked' : ''}>${k}</label>`).join('')}</div>
      <div class="acp-pontas"><span>${esc(p.rotulo_min)}</span><span>${esc(p.rotulo_max)}</span></div></div>${p.opcional ? `<label class="n-escolha acp-na"><input type="radio" name="${esc(p.chave)}" value="na"${v === 'na' ? ' checked' : ''}>${f === 'pcm' ? 'Não sei avaliar' : 'Prefiro não responder'}</label>` : ''}</div><p class="n-erro" role="alert"></p></fieldset>`; };
  const passo = f === 'pcm' ? esc1.length : 8, blocos = []; for (let k = 0; k < esc1.length; k += passo) blocos.push(esc1.slice(k, k + passo));
  $('#acp-corpo').innerHTML = `<form class="n-coluna acp-form" id="acp-form" novalidate>
    ${UI.nota(q.situacao === 'vencido' ? 'atencao' : 'neutra', `<b>${esc(q.rodada.titulo)}: ${esc(q.situacao === 'vencido' ? `prazo encerrado em ${acpQuando(q.rodada.prazo)}` : `responda até ${acpQuando(q.rodada.prazo)}`)}</b><p>${esc(T.guarda)}${q.poucos ? ' A sua equipe tem menos de três pessoas: o resultado dela não aparece.' : ''}</p>`)}
    ${blocos.map((b, k) => UI.secao({ titulo:f === 'pcm' ? 'Gestão' : `Perguntas ${k * passo + 1} a ${k * passo + b.length}`, corpoHtml:(f === 'pcm' && q.sobre ? `<div class="acp-sobre">${pesPessoa(q.sobre)}</div>` : '') + b.map(pergunta).join('') })).join('')}
    ${abertas.length ? UI.secao({ titulo:'Comentários', corpoHtml:abertas.map(p => UI.campo({ id:'q-' + p.chave, rotulo:p.texto, linhas:3, opcional:true, valor:R[p.chave] || '', extra:{ maxlength:2000 } })).join('') }) : ''}
    <div class="n-decisao"><p id="acp-conta" aria-live="polite"></p><button class="btn solid dir">Enviar respostas</button></div></form>`;
  const form = $('#acp-form'), conta = () => { const n = esc1.filter(p => R[p.chave] != null).length; $('#acp-conta').textContent = `${n} de ${esc1.length} respondidas`; };
  form.oninput = ev => { const c = ev.target, k = c.name.replace(/^q-/, ''); if (c.type === 'radio'){ R[c.name] = c.value; const e = c.closest('.acp-q'); e.classList.remove('falta'); e.querySelector('.n-erro').textContent = ''; } else R[k] = c.value; conta(); };
  form.onsubmit = ev => { ev.preventDefault(); acpEnviar(form.querySelector('.n-decisao .btn')); };
  conta();
}
function acpFaltam(faltam){
  faltam.forEach((k, i) => { const e = document.getElementById('q-' + k); if (!e) return; e.classList.add('falta'); e.querySelector('.n-erro').textContent = 'Escolha uma resposta.'; if (!i){ e.scrollIntoView({ block:'center' }); e.querySelector('input')?.focus({ preventScroll:true }); } });
  toast(faltam.length === 1 ? 'Falta uma resposta.' : `Faltam ${faltam.length} respostas.`, true);
}
async function acpEnviar(bt){
  const { f, q } = acp, R = acp.resp[q.rodada.id], faltam = q.perguntas.filter(p => p.tipo === 'escala' && R[p.chave] == null).map(p => p.chave);
  if (faltam.length) return acpFaltam(faltam);
  if (!await NRO.perguntar({ titulo:'Enviar as respostas?', texto:'Não é possível corrigir depois: o portal não sabe qual resposta é a sua.', botao:'Enviar respostas' })) return;
  const r = await pesFazer(bt, 'acomp_responder', { p:{ rodada_id:q.rodada.id, respostas:R } }, { calado:true });
  if (r.status === 'incompleto') return acpFaltam(r.faltam);
  if (!r.ok) return toast(pesMotivo(r), true);
  delete acp.resp[q.rodada.id]; await carregarObrigacoes();
  const perfil = r.perfil ? UI.secao({ titulo:'O seu perfil', info:'De 0 a 10. Em solidão e emoções negativas, menor é melhor.', corpoHtml:UI.barras(ACP_DIM.filter(d => r.perfil[d[0]] != null).map(d => ({ nome:d[1], v:r.perfil[d[0]] })), { max:10, rotulo:'O seu perfil' }) + '<p class="n-ajuda">Aparece só agora. O portal não guarda o perfil de cada pessoa.</p>' }) : '';
  $('#main').innerHTML = UI.feito({ titulo:'Respostas enviadas', texto:r.atrasado ? 'Registradas fora do prazo.' : '', acaoHtml:`<a class="btn solid" href="#/acompanhamento">Ver ferramentas</a>${f === 'perma' || acp.inicio?.sou_gestor ? `<a class="btn ghost" href="#/acompanhamento/${f}/resultados">Ver resultados</a>` : ''}` }) + perfil;
  document.querySelector('#main h1').focus(); window.scrollTo({ top:0, behavior:'instant' });
}

/* ---------- os resultados da PCM: os meus e os de quem está abaixo ---------- */
const acpNum = (v, c = 1) => v == null ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits:c, maximumFractionDigits:c });
const acpMes = t => String(t || '').replace(/^(\S{3})\S*( de )?(\d{2})?(\d{2})?$/, (_, m, _d, _s, a) => m.toLowerCase() + (a ? ' ' + a : ''));
async function acpPcmResultados(vez, reg){
  const alvo = reg ? +reg : pesEu(), [lista, meu] = await Promise.all([reg ? null : pesRpc('pcm_resultados'), pesRpc('pcm_resultados', { p_registro:alvo })]); if (!acpAqui(vez)) return;
  if (!meu.ok){ $('#acp-corpo').innerHTML = acpSemLeitura(meu, 'os resultados'); return; }
  acp.pcm = meu.rodadas; acp.pcmDe = meu.pessoa; acp.mes = 0; const abaixo = lista?.gestores || [];
  $('#acp-corpo').innerHTML = (reg ? `<div class="acp-de"><a class="n-voltar" href="#/acompanhamento/pcm/resultados">${UI.ic('voltar', 'p')}Resultados</a>${pesPessoa(meu.pessoa)}</div>` : '') + '<div id="acp-pcm"></div>'
    + (abaixo.length ? UI.secao({ solta:true, id:'acp-abaixo', titulo:'Gestores da sua equipe', corpoHtml:`<div class="acp-cartoes">${abaixo.map(acpCartao).join('')}</div>` }) : '');
  acpPcmMes(0);
}
function acpCartao(g){
  const t = g.rodadas.filter(r => r.suficiente), a = t[0], b = t[1], serie = t.slice(0, 6).reverse(), dif = a && b ? a.favoravel - b.favoravel : null;
  return `<a class="acp-cartao" href="#/acompanhamento/pcm/resultados/${g.pessoa.registro}">${pesPessoa(g.pessoa)}${a ? `<div class="acp-cartao-n"><b>${a.favoravel}%</b><span>favorável em ${esc(acpMes(a.rodada))}</span></div>${serie.length > 1 ? UI.riscos(serie.map(r => r.favoravel), { rotulo:serie.map(r => `${acpMes(r.rodada)}: ${r.favoravel}%`).join(', ') }) : ''}<small>${dif == null ? `${a.n} respostas` : `${acpDif(dif, 'ponto', 'pontos')} desde ${esc(acpMes(b.rodada))}`}</small>`
    : `<p class="n-ajuda">Sem resultado: menos de três respostas por rodada.</p>`}</a>`;
}
const acpDif = (d, um, varios) => d === 0 ? 'Igual' : `${d > 0 ? 'Subiu' : 'Caiu'} ${Math.abs(d)} ${Math.abs(d) === 1 ? um : varios}`;
function acpPcmMes(i){
  acp.mes = +i; const l = acp.pcm, r = l[acp.mes], el = $('#acp-pcm'); if (!el) return;
  if (!l.length){ el.innerHTML = UI.vazio({ titulo:'Nenhuma rodada encerrada.' }); return; }
  const antes = l.slice(acp.mes + 1).find(x => x.suficiente), serie = l.slice().reverse(), dif = r.suficiente && antes ? r.favoravel - antes.favoravel : null;
  const de = k => antes?.perguntas.find(p => p.chave === k)?.media, fala = (t, x) => UI.widget({ tam:'w6', titulo:t, corpoHtml:x?.length ? `<ul class="acp-falas">${x.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : '<p class="pes-nada">Nenhum comentário.</p>' });
  el.innerHTML = `<div class="acp-barra">${UI.campo({ id:'acp-mes', rotulo:'Rodada', opcoes:l.map((x, k) => [k, x.rodada]), valor:acp.mes, extra:{ onchange:'acpPcmMes(this.value)' } })}</div>`
    + (r.suficiente ? `<div class="n-widgets acp-w">
      ${UI.widget({ titulo:'Respostas favoráveis', luz:true, corpoHtml:`<div class="acp-num"><b>${r.favoravel}%</b><span>${[`Média ${acpNum(r.media, 2)} de 5`, `${r.n} respostas`].join(', ')}</span></div><p class="fim">${dif == null ? '' : `${acpDif(dif, 'ponto', 'pontos')} desde ${esc(acpMes(antes.rodada))}`}</p>` })}
      ${UI.widget({ tam:'w8', titulo:'Evolução', corpoHtml:UI.linhas({ rotulo:'Respostas favoráveis por rodada', un:'%', pontos:serie.map(x => acpMes(x.rodada)), series:[{ nome:'Favoráveis', valores:serie.map(x => x.suficiente ? x.favoravel : null) }], area:true }) })}
      ${UI.widget({ tam:'w12', titulo:'Por pergunta', acaoHtml:antes ? UI.info(`Média de 1 a 5. Entre parênteses, a diferença para ${antes.rodada}.`, 'Sobre a média') : '', corpoHtml:UI.barras(r.perguntas.filter(p => p.media != null).sort((a, b) => a.media - b.media).map(p => { const x = de(p.chave), d = x == null ? null : Math.round((p.media - x) * 100) / 100; return { nome:p.nome, sub:p.texto, v:p.media, texto:acpNum(p.media, 2) + (d == null ? '' : ` (${d > 0 ? '+' : ''}${acpNum(d, 2)})`) }; }), { max:5, rotulo:'Média de cada pergunta, de 1 a 5' }) })}
      ${fala('Continuar', r.continuar)}${fala('Mudar', r.mudar)}</div>` : UI.vazio({ titulo:'Menos de três respostas: sem resultado nesta rodada.' }));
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
  const antes = l[acp.periodo + 1], cinco = ACP_DIM.slice(0, 5), series = [antes && { nome:antes.titulo, tom:'tinta-3', valores:cinco.map(d => antes.dimensoes[d[0]]) }, { nome:r.titulo, cor:1, valores:cinco.map(d => r.dimensoes[d[0]]) }].filter(Boolean), hist = l.slice().reverse();
  el.innerHTML = `<div class="acp-barra">${UI.campo({ id:'acp-periodo', rotulo:'Período', opcoes:l.map((x, k) => [k, x.titulo]), valor:acp.periodo, extra:{ onchange:'acpPermaPeriodo(this.value)' } })}</div>
    <div class="n-widgets acp-w">${UI.widget({ tam:'w8', titulo:'Média da equipe, de 0 a 10', corpoHtml:UI.colunas({ rotulo:`PERMA da equipe, ${r.titulo}`, pontos:cinco.map(d => d[1]), series, altura:220 }) })}
      ${UI.widget({ titulo:'Complementares', acaoHtml:UI.info('Em emoções negativas e solidão, menor é melhor.', 'Sobre as complementares'), corpoHtml:UI.barras(ACP_DIM.slice(5).map(d => ({ nome:d[1], v:r.dimensoes[d[0]], texto:acpNum(r.dimensoes[d[0]]), sub:antes?.dimensoes[d[0]] != null ? `${acpNum(antes.dimensoes[d[0]])} em ${antes.titulo}` : '' })), { max:10, rotulo:'Complementares' }) + `<p class="n-ajuda fim">${r.n} respostas</p>` })}
      ${hist.length > 2 ? UI.widget({ tam:'w12', titulo:'Evolução', corpoHtml:UI.linhas({ rotulo:'PERMA por período', pontos:hist.map(x => x.titulo), series:cinco.map((d, k) => ({ nome:d[1], cor:k + 1, valores:hist.map(x => x.dimensoes[d[0]]) })) }) }) : ''}</div>
    <p class="n-ajuda acp-fonte">Instrumento: PERMA-Profiler. Butler, J., e Kern, M. L. (2016). International Journal of Wellbeing, 6(3), 1-48. <a href="https://doi.org/10.5502/ijw.v6i3.1" target="_blank" rel="noopener">doi:10.5502/ijw.v6i3.1</a></p>`;
}
