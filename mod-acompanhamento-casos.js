/* ============================================================
   REUNIÕES GERAIS, OCORRÊNCIAS E PROCESSO DISCIPLINAR

     #/acompanhamento/reunioes            as datas e a presença de quem vê
     #/acompanhamento/reunioes/<id>       uma reunião: presença, QR e justificativas
     #/acompanhamento/ocorrencias         as minhas, as da minha equipe e as de todos
     #/acompanhamento/processo/<id>       um processo: motivos, defesa, decisão e recurso

   O banco decide quem vê o quê e o que cada pessoa pode fazer (`pode`).
   Aqui só aparece o que ele devolveu.
   ============================================================ */
const acr = { d:null, ref:null };
const ACR_REU = { prevista:['rascunho', 'Prevista'], confirmada:['andamento', 'Confirmada'], realizada:['aprovado', 'Realizada'], cancelada:['cancelado', 'Cancelada'] };
const ACR_FALTA = { aguarda:['espera', 'Falta'], pedida:['espera', 'Justificativa pendente'], enviada:['andamento2', 'Em análise'], aceita:['aprovado', 'Falta justificada'], recusada:['recusado', 'Justificativa recusada'], nao_enviada:['vencido', 'Não justificada'] };
const ACR_RESP = { vou:'Vai', talvez:'Talvez', nao_vou:'Não vai', nao:'Não vai', pendente:'Sem resposta' };
Object.assign(PES_MOTIVO, { proprio:'Outra pessoa precisa fazer isso por você.', ja_aberto:'Já existe um processo aberto para esta pessoa.', cedo:'A presença abre 30 minutos antes da reunião.' });
const acrFeito = async (bt, nome, args, op) => { const r = await pesFazer(bt, nome, args, op); if (r.ok) await acpDeNovo(); return r; };
const acrTexto = t => `<p class="acr-texto">${esc(t)}</p>`;

/* ============================================================
   REUNIÕES GERAIS
   ============================================================ */
/* a presença de cada reunião realizada, contra a mediana delas; só para quem marca as datas */
function acrEvolucao(r, idas){
  const l = r.gere ? idas.filter(x => x.estado === 'realizada' && x.convidados).sort((a, b) => a.data < b.data ? -1 : 1).slice(-12) : []; if (l.length < 2) return '';
  return `<div class="n-widgets acp-w">${UI.widget({ tam:'w12', id:'acr-evolucao', titulo:'Presença, por reunião', corpoHtml:acpEvolucao(l.map(x => ({ rotulo:UI.dataCurta(x.data), longo:x.titulo, valor:Math.round(x.presentes / x.convidados * 100), dica:`${Math.round(x.presentes / x.convidados * 100)}%, ${x.presentes} de ${x.convidados}` })), { titulo:'Presença', un:'%', ate:100 }) })}</div>`;
}
async function pageAcpReunioes(id){
  if (id) return acrReuniao(id);
  const vez = acp.vez, cab = (acoes) => UI.cab({ titulo:'Reuniões gerais', acoes }) + acpAbas('reunioes');
  acpEspera(cab() + UI.esqueleto(5));
  const r = await pesRpc('reunioes_inicio'); if (!acpAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = cab() + acpSemLeitura(r, 'as reuniões'); return; }
  acr.d = r; const vivas = r.reunioes.filter(x => ['prevista', 'confirmada'].includes(x.estado)).sort((a, b) => a.inicio < b.inicio ? -1 : 1), idas = r.reunioes.filter(x => !vivas.includes(x));
  const linha = x => { const f = x.falta && ACR_FALTA[x.falta.estado], passou = x.estado === 'realizada';
    const det = [`${UI.data(x.data).toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' })}, ${x.hora_inicio}`, x.local, x.estado === 'prevista' && r.gere && x.confirmar_ate ? `confirmar até ${acpDia(x.confirmar_ate)}` : '', passou && r.gere ? `${x.presentes} de ${x.convidados} presentes` : ''].filter(Boolean).join(', ');
    return UI.item({ href:'#/acompanhamento/reunioes/' + x.id, titulo:x.titulo, detalhe:det, quebra:true, fimHtml:(r.pessoal && x.para_decidir ? `<span class="n-n cheio">${x.para_decidir}<span class="sr"> justificativas para decidir</span></span>` : '')
      + (passou ? x.presente ? UI.estado('aprovado', 'Presente') : f ? UI.estado(...f) : UI.estado(...ACR_REU.realizada) : UI.estado(...ACR_REU[x.estado])) + UI.ic('ir', 'n-seta') }); };
  $('#main').innerHTML = cab(r.gere ? [`<button type="button" class="btn solid" onclick="acrReuniaoForma()">Nova reunião</button>`] : null)
    + UI.secao({ id:'acr-vivas', solta:!vivas.length, titulo:vivas.length ? 'Próximas' : '', corpoHtml:UI.lista(vivas.map(linha), UI.vazio({ titulo:'Nenhuma reunião marcada.' })) })
    + acrEvolucao(r, idas)
    + (idas.length ? UI.secao({ id:'acr-idas', titulo:'Anteriores', corpoHtml:UI.lista(idas.map(linha)) }) : '');
}
function acrReuniaoForma(id){
  const r = id ? acr.d.reuniao : null, conf = r?.estado === 'confirmada';
  const d = pesForma({ titulo:r ? 'Editar reunião' : 'Nova reunião', botao:r ? 'Salvar' : 'Criar reunião', guia:conf ? 'O convite muda na agenda de todos.' : '', corpoHtml:UI.campo({ id:'ru-tit', rotulo:'Título', valor:r?.titulo || '', exemplo:'Reunião geral de fevereiro', extra:{ maxlength:120 } })
      + UI.campo({ id:'ru-data', rotulo:'Data', tipo:'date', valor:r?.data || '', info:conf ? 'Remarcada com menos de 14 dias, a falta não conta.' : 'Fica prevista até a confirmação, com pelo menos 14 dias de antecedência.' })
      + `<div class="acg-par iguais"><div>${UI.campo({ id:'ru-ini', rotulo:'Início', tipo:'time', valor:r?.hora_inicio || '14:00' })}</div><div>${UI.campo({ id:'ru-fim', rotulo:'Término', tipo:'time', valor:r?.hora_fim || '16:00' })}</div></div>`
      + UI.campo({ id:'ru-onde', rotulo:'Onde', opcoes:[['1', 'LABBIO'], ['', 'Outro lugar']], valor:r && !r.no_labbio ? '' : '1' }) + `<div id="ru-fora"${r && !r.no_labbio ? '' : ' hidden'}>${UI.campo({ id:'ru-local', rotulo:'Local', valor:r?.no_labbio === false ? r.local || '' : '', exemplo:'Auditório 3' })}
        <div class="acr-pos"><p class="n-ajuda" id="ru-pos">${r?.latitude != null ? 'Posição conferida no check-in.' : 'Sem posição: o check-in vale de qualquer lugar.'}</p><button type="button" class="btn ghost mini" onclick="acrPosicao(this)">Usar a minha posição</button></div></div>`,
    enviar:async (f, bt) => { const v = i => $('#' + i).value, lab = v('ru-onde') === '1';
      const x = await pesFazer(bt, 'reuniao_salvar', { p:{ ...(r ? { id:r.id } : {}), titulo:v('ru-tit'), data:v('ru-data'), hora_inicio:v('ru-ini'), hora_fim:v('ru-fim'), no_labbio:lab, local:lab ? null : v('ru-local'), ...(!lab && f.dataset.lat ? { latitude:+f.dataset.lat, longitude:+f.dataset.lon } : {}) } }, { certo:r ? 'Reunião salva.' : 'Reunião criada.', campos:{ data:'ru-data', hora_inicio:'ru-ini', hora_fim:'ru-fim', local:'ru-local' } });
      if (!x.ok) return false; if (r) await acpDeNovo(); else location.hash = '#/acompanhamento/reunioes/' + x.id; return true; } });
  $('#ru-onde', d).onchange = ev => { $('#ru-fora').hidden = ev.target.value === '1'; };
}
async function acrPosicao(bt){
  try { const p = await NRO.ocupado(bt, posicaoAtual), f = bt.closest('form'); f.dataset.lat = p.coords.latitude; f.dataset.lon = p.coords.longitude; $('#ru-pos').textContent = 'Posição conferida no check-in.'; }
  catch(e){ toast('Não foi possível obter a posição.', true); }
}
async function acrReuniao(id){
  const vez = acp.vez, volta = ['Reuniões gerais', '#/acompanhamento/reunioes'];
  acpEspera(UI.cab({ voltar:volta, titulo:'Reunião geral' }) + UI.esqueleto(6));
  const d = await pesRpc('reuniao_ver', { p_id:id }); if (!acpAqui(vez)) return;
  if (!d.ok){ $('#main').innerHTML = UI.cab({ voltar:volta, titulo:'Reunião geral' }) + acpSemLeitura(d, 'a reunião'); return; }
  acr.d = d; const r = d.reuniao, g = d.gere, viva = ['prevista', 'confirmada'].includes(r.estado) && UI.data(r.fim) > Date.now(), f = r.falta, l = d.pessoas || [], passou = UI.data(r.fim) < Date.now(), comecou = UI.data(r.inicio) - 30 * 6e4 < Date.now();
  const dias = Math.ceil((UI.data(r.data + 'T12:00') - Date.now()) / 864e5), decidir = l.filter(p => p.falta?.estado === 'enviada');
  const acoes = [g && viva && `<button type="button" class="btn ghost" onclick="acrReuniaoForma('${r.id}')">Editar</button>`, g && viva && `<button type="button" class="btn ghost" onclick="acrReuniaoAto(this, 'cancelar')">Cancelar reunião</button>`,
    g && ['confirmada', 'realizada'].includes(r.estado) && UI.data(r.fim) > Date.now() && `<button type="button" class="btn solid" onclick="acrQr()">${UI.ic('qr')}QR da presença</button>`, g && r.estado === 'prevista' && viva && `<button type="button" class="btn solid" onclick="acrReuniaoAto(this, 'confirmar')">Confirmar reunião</button>`].filter(Boolean);
  $('#main').innerHTML = UI.cab({ voltar:volta, titulo:r.titulo, meta:[UI.estado(...ACR_REU[r.estado])], acoes, guia:g && r.estado === 'prevista' ? `Confirme até ${acpDia(r.confirmar_ate)}: depois disso, a falta não conta.` : '' })
    + acrMinha(r, viva, passou)
    + UI.secao({ id:'acr-dados', solta:true, corpoHtml:UI.pares([['Data', esc(UI.data(r.data).toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long', year:'numeric' }))], ['Horário', esc(`${r.hora_inicio} a ${r.hora_fim}`)], ['Local', esc(r.local || (r.no_labbio ? 'LABBIO' : ''))], ['Presença', r.estado === 'prevista' ? '' : 'Pelo QR da reunião, a partir de 30 minutos antes'], ['Falta', r.estado === 'prevista' ? '' : r.conta_falta ? 'Conta para o processo disciplinar' : 'Não conta: confirmada com menos de 14 dias']]) })
    + (d.pessoal && decidir.length ? UI.secao({ id:'acr-decidir', titulo:'Justificativas para decidir', corpoHtml:`<div class="acr-casos">${decidir.map(p => `<article class="acr-caso">${pesPessoa(p)}${acrTexto(p.falta.texto)}<p class="n-ajuda">Enviada em ${esc(acpQuando(p.falta.enviada_em))}. Decidir até ${esc(acpQuando(p.falta.decidir_ate))}.</p><div class="n-acoes"><button type="button" class="btn mini solid" onclick="acrFalta('${p.falta.id}', 'aceitar', ${p.registro})">Aceitar</button><button type="button" class="btn mini ghost" onclick="acrFalta('${p.falta.id}', 'recusar', ${p.registro})">Recusar</button></div></article>`).join('')}</div>` }) : '')
    + (g && l.length && r.estado !== 'prevista' && r.estado !== 'cancelada' ? acrPresenca(l, r, d, comecou, passou) : '');
}
/* o que cabe a quem está olhando: confirmar presença, justificar ou acompanhar */
function acrMinha(r, viva, passou){
  const f = r.falta, link = r.evento_id ? `<a class="btn ghost" href="#/agenda/${r.evento_id}">Ver na agenda</a>` : '';
  if (r.presente) return UI.nota('ok', '<b>Presença registrada.</b>');
  if (f && f.estado !== 'presente'){
    const pode = ['aguarda', 'pedida'].includes(f.estado) && UI.data(f.prazo) > Date.now(), [e, n] = ACR_FALTA[f.estado];
    return UI.nota(f.estado === 'aceita' ? 'ok' : ['recusada', 'nao_enviada'].includes(f.estado) ? 'erro' : 'atencao', `<b>${esc(f.antecipada ? { aguarda:'Ausência avisada', enviada:'Ausência avisada, em análise', aceita:'Ausência aceita', recusada:'Aviso de ausência recusado' }[f.estado] || n : n)}</b>${pode ? `<p>Envie a justificativa até ${esc(acpQuando(f.prazo))}. Sem ela, a falta vira ocorrência.</p>` : ''}${f.motivo ? `<p>${esc(f.motivo)}</p>` : ''}${f.texto ? `<p>${esc(f.texto)}</p>` : ''}${pode ? '<div class="n-acoes"><button type="button" class="btn solid" onclick="acrJustificar()">Justificar falta</button></div>' : ''}`);
  }
  if (viva && r.estado === 'confirmada') return `<div class="n-acoes acr-minha">${link}<button type="button" class="btn ghost" onclick="acrJustificar(true)">Avisar ausência</button></div>`;
  return '';
}
function acrJustificar(antes){
  pesForma({ titulo:antes ? 'Avisar ausência' : 'Justificar falta', botao:antes ? 'Enviar aviso' : 'Enviar justificativa', guia:'O Depto. de Pessoal decide em até três dias úteis.', corpoHtml:UI.campo({ id:'rj-texto', rotulo:'Motivo', linhas:5, exemplo:'Prova no mesmo horário', extra:{ maxlength:4000, required:true } }),
    enviar:async (_, bt) => { const r = await acrFeito(bt, 'reuniao_justificar', { p:{ id:acr.d.reuniao.id, texto:$('#rj-texto').value } }, { certo:antes ? 'Aviso enviado.' : 'Justificativa enviada.', campos:{ texto:'rj-texto' } }); if (r.ok) carregarObrigacoes(); return r.ok; } });
}
function acrPresenca(l, r, d, comecou, passou){
  const sit = p => p.presente ? ['aprovado', 'Presente'] : p.falta && ACR_FALTA[p.falta.estado] ? p.falta.antecipada && !passou ? ['andamento2', 'Ausência avisada'] : ACR_FALTA[p.falta.estado] : p.ausente ? ['cancelado', 'Afastamento'] : passou ? ['recusado', 'Falta'] : ['rascunho', ACR_RESP[p.resposta] || 'Sem resposta'];
  const n = l.filter(p => p.presente).length, fora = l.filter(p => p.ausente && !p.presente).length, just = l.filter(p => p.falta?.estado === 'aceita').length;
  return (passou || comecou ? UI.metricas([[n, 'Presentes', { un:`de ${l.length}`, peHtml:UI.partes([[n, 'ok', 'presentes'], [just + fora, 'fraco', 'justificadas ou afastadas'], [l.length - n - just - fora, 'falta', 'faltas']]) }], [l.length - n - just - fora, 'Faltas'], [just, 'Justificadas'], [fora, 'Afastamentos']]) : '')
    + UI.tabela({ id:'acr-presenca', rotulo:'Presença de cada pessoa', linhas:l, chave:p => p.registro, conta:['pessoa', 'pessoas'], ordem:['nome', 1], busca:{ exemplo:'Nome', texto:p => p.nome }, csv:'reuniao-geral.csv',
      filtros:[{ chave:'sit', nome:'Situação', opcoes:[...new Set(l.map(p => sit(p)[1]))].map(t => [t, t]), valor:p => sit(p)[1] }],
      colunas:[{ chave:'nome', nome:'Pessoa', valor:p => p.nome, html:p => pesPessoa(p, undefined, 'p') }, { chave:'sit', nome:'Situação', cel:'fim', valor:p => sit(p)[1], html:p => UI.estado(...sit(p)) },
        { chave:'resp', nome:'Convite', cel:'nao', valor:p => ACR_RESP[p.resposta] || '', html:p => esc(ACR_RESP[p.resposta] || '') }, { chave:'em', nome:'Check-in', cel:'nao', valor:p => p.em, html:p => p.presente ? esc(p.como === 'manual' ? `Marcado por ${p.marcada_por || 'outra pessoa'}` : UI.hora(p.em)) : '' }],
      acoes:p => d.pessoal && comecou && p.registro !== pesEu() ? [!p.presente && { texto:'Marcar presença', icone:'visto', fazer:() => acrFeito(null, 'reuniao_presenca_marcar', { p:{ id:r.id, registro:p.registro, presente:true } }, { certo:'Presença marcada.' }) }, p.presente && p.como === 'manual' && { texto:'Retirar presença', icone:'desfazer', fazer:() => acrFeito(null, 'reuniao_presenca_marcar', { p:{ id:r.id, registro:p.registro, presente:false } }, { certo:'Presença retirada.' }) },
        p.falta?.texto && { texto:'Ver justificativa', icone:'ver', fazer:() => acrVerFalta(p) }, ['pedida', 'nao_enviada'].includes(p.falta?.estado) && { texto:'Dar mais prazo', icone:'relogio', fazer:() => acrFaltaPrazo(p) }].filter(Boolean) : [] });
}
const acrVerFalta = p => NRO.janela(`<h3>Justificativa</h3>${pesPessoa(p)}${acrTexto(p.falta.texto)}${p.falta.motivo ? `<p class="n-ajuda">Resposta do Depto. de Pessoal: ${esc(p.falta.motivo)}</p>` : ''}<div class="n-acoes"><button type="button" class="btn solid" data-fecha="">Fechar</button></div>`);
async function acrFalta(id, acao, reg){
  const p = acr.d.pessoas.find(x => x.registro === reg), rec = acao === 'recusar';
  const r = await NRO.perguntar({ titulo:rec ? `Recusar a justificativa de ${p.nome}?` : `Aceitar a justificativa de ${p.nome}?`, texto:rec ? (acr.d.reuniao.conta_falta ? 'A falta vira ocorrência e vale por 60 dias.' : '') : 'A falta não conta.', botao:rec ? 'Recusar' : 'Aceitar', campoTexto:rec ? 'Motivo' : null, perigo:rec }); if (!r) return;
  acrFeito(null, 'reuniao_falta_decidir', { p:{ id, acao, motivo:r.texto || null } }, { certo:rec ? 'Justificativa recusada.' : 'Justificativa aceita.' });
}
function acrFaltaPrazo(p){
  const s = new Date(Date.now() + 3 * 864e5); s.setHours(23, 59);
  pesForma({ titulo:'Dar mais prazo', guia:p.nome, botao:'Mudar prazo', corpoHtml:acrPar('rf-prazo', 'Novo prazo', s), enviar:async (_, bt) => (await acrFeito(bt, 'reuniao_falta_decidir', { p:{ id:p.falta.id, acao:'prazo', prazo:new Date(`${$('#rf-prazo').value}T${$('#rf-prazo-h').value || '23:59'}:00`).toISOString() } }, { certo:'Prazo mudado.', campos:{ prazo:'rf-prazo' } })).ok });
}
const acrPar = (id, rotulo, d) => { const p = n => String(n).padStart(2, '0'); return `<div class="acg-par"><div>${UI.campo({ id, rotulo, tipo:'date', valor:`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` })}</div><div>${UI.campo({ id:id + '-h', rotulo:'Horário', tipo:'time', valor:`${p(d.getHours())}:${p(d.getMinutes())}` })}</div></div>`; };
async function acrReuniaoAto(bt, acao){
  const r = acr.d.reuniao, tarde = UI.data(r.confirmar_ate + 'T23:59') < Date.now(), T = acao === 'confirmar' ? ['Confirmar a reunião?', `Todos recebem o convite na agenda.${tarde ? ' Com menos de 14 dias, a falta não conta.' : ''}`, 'Confirmar reunião', 'Reunião confirmada. Convites enviados.'] : ['Cancelar a reunião?', r.estado === 'confirmada' ? 'O convite sai da agenda de todos.' : '', 'Cancelar reunião', 'Reunião cancelada.'];
  if (await NRO.perguntar({ titulo:T[0], texto:T[1], botao:T[2], cancelar:'Voltar', perigo:acao === 'cancelar' })) acrFeito(bt, 'reuniao_acao', { p:{ id:r.id, acao } }, { certo:T[3] });
}
/* o QR próprio da reunião, para projetar na entrada */
async function acrQr(){
  const r = await pesRpc('reuniao_qr', { p_id:acr.d.reuniao.id }); if (!r.ok) return toast(pesMotivo(r), true);
  try { if (typeof window.qrcode !== 'function') await new Promise((ok, falha) => { const s = document.createElement('script'); s.src = 'vendor/qrcode-generator-1.4.4.js'; s.onload = ok; s.onerror = () => falha(new Error('QR')); document.head.appendChild(s); }); }
  catch(e){ return toast('Não foi possível montar o QR. Confira a conexão.', true); }
  const q = window.qrcode(0, 'M'); q.addData(`${location.origin}${location.pathname}?t=${r.codigo}`); q.make(); const n = q.getModuleCount(); let t = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) t += `M${x} ${y}h1v1h-1z`;
  const d = NRO.janela(`<div class="acr-qr"><h3>${esc(r.titulo)}</h3><svg viewBox="-4 -4 ${n + 8} ${n + 8}" role="img" aria-label="QR da presença"><rect x="-4" y="-4" width="${n + 8}" height="${n + 8}" fill="#fff"/><path d="${t}" fill="#000"/></svg><p><b id="acr-qr-n">${r.presentes}</b> <span id="acr-qr-p">${r.presentes === 1 ? 'presente' : 'presentes'}</span></p><p class="n-ajuda">${r.aberta ? `Check-in até ${esc(UI.hora(r.fecha_em))}.` : `Check-in a partir de ${esc(acpQuando(r.abre_em))}.`}${r.confere_local ? ' O celular confirma o local.' : ''}</p></div><div class="n-acoes"><button type="button" class="btn ghost" id="acr-cheia">Tela cheia</button><button type="button" class="btn solid" data-fecha="">Fechar</button></div>`, { tamanho:'media', classe:'acr-qr-jan' }); /* auditar: ok, QR precisa de preto no branco para a câmera ler */
  $('#acr-cheia', d).onclick = () => d.requestFullscreen?.().catch(() => {});
  const conta = setInterval(async () => { if (!d.isConnected || !d.open) return clearInterval(conta); if (document.hidden) return; const z = await pesRpc('reuniao_qr', { p_id:acr.d.reuniao.id }); if (z.ok && $('#acr-qr-n')){ $('#acr-qr-n').textContent = z.presentes; $('#acr-qr-p').textContent = z.presentes === 1 ? 'presente' : 'presentes'; } }, 15000);
}

/* ============================================================
   OCORRÊNCIAS
   ============================================================ */
const ACR_PONTO = { valendo:['espera', 'Válida'], contestado:['andamento2', 'Contestada'], anulado:['cancelado', 'Anulada'], no_processo:['andamento', 'Em processo'], venceu:['cancelado', 'Expirada'], usado:['cancelado', 'Encerrada'] };
const ACR_PROC = { defesa:['espera', 'Defesa'], decisao:['andamento2', 'Em decisão'], plano:['andamento', 'Plano de 30 dias'], recurso:['espera', 'Recurso'], desligamento:['recusado', 'Desligamento'], arquivado:['aprovado', 'Arquivado'], encerrado:['cancelado', 'Encerrado'] };
const ACR_CAT = { assedio:'Assédio ou discriminação', violencia:'Violência ou ameaça', sigilo:'Quebra de sigilo', fraude:'Fraude ou falsificação', dano:'Dano intencional a pessoa ou bem' };
const ACR_INFO = 'Falta não justificada à reunião geral, sinalização do gestor no reporte ou advertência do Depto. de Pessoal. Duas em 60 dias abrem um processo, com direito a defesa.';
async function pageAcpOcorrencias(){
  const vez = acp.vez, cab = acoes => UI.cab({ titulo:'Ocorrências', info:ACR_INFO, acoes }) + acpAbas('ocorrencias');
  acpEspera(cab() + UI.esqueleto(5));
  const d = await pesRpc('disciplina_painel'); if (!acpAqui(vez)) return;
  if (!d.ok){ $('#main').innerHTML = cab() + acpSemLeitura(d, 'as ocorrências'); return; }
  acr.d = d; acr.pontos = [...new Map([...(d.pontos || []), ...d.equipe, ...d.meus].map(p => [p.id, p])).values()];
  const vez2 = (d.processos || []).filter(p => p.minha_vez), procs = d.processos || [], contest = (d.pontos || []).filter(p => p.situacao === 'contestado');
  $('#main').innerHTML = cab(d.gere ? [`<button type="button" class="btn solid" onclick="acrRegistrar()">Registrar ocorrência</button>`] : null)
    + d.meus_processos.map(p => UI.nota(['arquivado', 'encerrado'].includes(p.estado) ? 'neutra' : 'atencao', `<b>Processo disciplinar: ${esc(ACR_PROC[p.estado][1].toLowerCase())}</b>${p.prazo && p.estado === 'defesa' ? `<p>Envie a defesa até ${esc(acpQuando(p.prazo))}.</p>` : ''}<div class="n-acoes"><a class="btn ${p.estado === 'defesa' ? 'solid' : 'ghost'}" href="#/acompanhamento/processo/${p.id}">Ver processo</a></div>`)).join('')
    + UI.secao({ id:'acr-minhas', titulo:'Suas ocorrências', corpoHtml:acrPontos(d.meus, 'Nenhuma ocorrência.', false) })
    + (d.processos ? UI.secao({ id:'acr-processos', titulo:'Processos', corpoHtml:UI.lista([...vez2, ...procs.filter(p => !p.minha_vez)].map(p => UI.item({ href:'#/acompanhamento/processo/' + p.id, iconeHtml:pesRetrato(p.pessoa), titulo:p.pessoa.nome, detalhe:[p.motivo === 'grave' ? ACR_CAT[p.categoria] || 'Conduta grave' : 'Duas ocorrências em 60 dias', p.prazo && !p.encerrado_em ? UI.prazo(p.prazo) : ''].filter(Boolean).join(', '), quebra:true, fimHtml:(p.minha_vez ? '<span class="n-tag">Com você</span>' : '') + UI.estado(...ACR_PROC[p.estado]) + UI.ic('ir', 'n-seta') })), '<p class="pes-nada">Nenhum processo.</p>') }) : '')
    + (d.pontos ? UI.secao({ id:'acr-todas', titulo:'Ocorrências da equipe', corpoHtml:acrPontos([...contest, ...d.pontos.filter(p => p.situacao !== 'contestado')], 'Nenhuma ocorrência.', true) }) : d.equipe.length ? UI.secao({ id:'acr-equipe', titulo:'Seus liderados', corpoHtml:acrPontos(d.equipe, '', true) }) : '');
}
const acrPontos = (l, vazio, nome) => UI.lista(l.map(p => UI.item({ iconeHtml:nome ? pesRetrato(p.pessoa) : UI.quadro({ falta_reuniao:'calendario', sinalizacao:'documento', advertencia:'alerta' }[p.origem] || 'registro'), titulo:nome ? p.pessoa.nome : p.nome, detalhe:[nome ? p.nome : '', acpDia(p.fato_em), p.situacao === 'valendo' ? `vale até ${acpDia(p.vale_ate)}` : ''].filter(Boolean).join(', '), quebra:true, fimHtml:UI.estado(...(ACR_PONTO[p.situacao] || ACR_PONTO.venceu)) + UI.ic('ir', 'n-seta'), onclick:`acrPonto('${p.id}')` })), `<p class="pes-nada">${esc(vazio)}</p>`);
function acrPonto(id){
  const p = acr.pontos.find(x => x.id === id); if (!p) return; const k = p.pode || {}, meu = p.pessoa?.registro === pesEu();
  NRO.janela(`<div class="n-tit"><h3>${esc(p.nome)}</h3>${UI.estado(...(ACR_PONTO[p.situacao] || ACR_PONTO.venceu))}</div>${meu ? '' : pesPessoa(p.pessoa)}${acrTexto(p.relato)}
    ${UI.pares([['Data', esc(acpDia(p.fato_em))], ['Vale até', p.situacao === 'valendo' ? esc(acpDia(p.vale_ate)) : ''], ['Registrada por', esc(p.por || '')], ['Resposta', esc(p.resposta || '')], ['Contestação', esc(p.contestacao || '')], ['Decisão', esc(p.decisao || '')], [`Acordo${p.acordo_em ? ` de ${acpDia(p.acordo_em)}` : ''}`, esc(p.acordo || '')]])}
    ${k.contestar ? `<p class="n-ajuda">Contestação até ${esc(acpQuando(p.contestar_ate))}.</p>` : ''}
    <div class="n-acoes">${[k.acordo && `<button type="button" class="btn ghost" onclick="acrPontoAto('${p.id}', 'acordo')">${p.acordo ? 'Mudar acordo' : 'Registrar acordo'}</button>`, k.anular && `<button type="button" class="btn ghost" onclick="acrPontoAto('${p.id}', 'anular')">Anular</button>`, k.decidir && `<button type="button" class="btn ghost" onclick="acrPontoAto('${p.id}', 'manter')">Manter</button>`, p.processo_id && acr.d.processos && `<a class="btn ghost" data-fecha="" href="#/acompanhamento/processo/${p.processo_id}">Ver processo</a>`, k.contestar ? `<button type="button" class="btn solid" onclick="acrPontoAto('${p.id}', 'contestar')">Contestar</button>` : '<button type="button" class="btn solid" data-fecha="">Fechar</button>'].filter(Boolean).join('')}</div>`, { tamanho:'media' });
}
function acrPontoAto(id, acao){
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const p = acr.pontos.find(x => x.id === id), T = { contestar:['Contestar ocorrência', 'O que aconteceu', 'Enviar contestação', 'Contestação enviada.'], anular:['Anular ocorrência', 'Motivo', 'Anular ocorrência', 'Ocorrência anulada.'], manter:['Manter ocorrência', 'Motivo', 'Manter ocorrência', 'Ocorrência mantida.'], acordo:['Registrar acordo', 'O que ficou combinado', 'Registrar acordo', 'Acordo registrado.'] }[acao];
  pesForma({ titulo:T[0], botao:T[2], corpoHtml:UI.campo({ id:'pt-texto', rotulo:T[1], linhas:5, valor:acao === 'acordo' ? p.acordo || '' : '', extra:{ maxlength:4000, required:true } }), enviar:async (_, bt) => (await acrFeito(bt, 'disciplina_ponto_acao', { p:{ id, acao, texto:$('#pt-texto').value } }, { certo:T[3], campos:{ texto:'pt-texto' } })).ok });
}
/* advertência (vale um ponto) ou conduta grave (abre o processo direto) */
function acrRegistrar(){
  const hoje = acrPar('x', '', new Date()).match(/value="(\d{4}-\d\d-\d\d)"/)[1];
  const d = pesForma({ titulo:'Registrar ocorrência', botao:'Registrar', corpoHtml:UI.campo({ id:'oc-quem', rotulo:'Pessoa', opcoes:pesOpcoes('Escolha', m => m.registro !== pesEu()), valor:'' })
      + `<div class="acg-par iguais"><div>${UI.campo({ id:'oc-tipo', rotulo:'Tipo', opcoes:[['', 'Advertência'], ['grave', 'Conduta grave']], valor:'', info:'Conduta grave abre o processo direto, sem esperar a segunda ocorrência.' })}</div><div>${UI.campo({ id:'oc-data', rotulo:'Data do fato', tipo:'date', valor:hoje, extra:{ max:hoje } })}</div></div>`
      + `<div id="oc-grave" hidden>${UI.campo({ id:'oc-cat', rotulo:'Conduta', opcoes:[['', 'Escolha'], ...Object.entries(ACR_CAT)], valor:'' })}</div>` + UI.campo({ id:'oc-relato', rotulo:'O que aconteceu', linhas:5, extra:{ maxlength:8000, minlength:20, required:true } })
      + `<div id="oc-adv">${UI.campo({ id:'oc-resp', rotulo:'Resposta da pessoa', linhas:2, opcional:true })}<label class="check pes-check"><input type="checkbox" id="oc-ouvida"><span>A pessoa foi ouvida antes deste registro</span></label><p class="n-erro" id="oc-ouvida-erro" role="alert"></p></div>`,
    enviar:async (_, bt) => { const grave = $('#oc-tipo').value === 'grave'; if (!grave && !$('#oc-ouvida').checked){ $('#oc-ouvida-erro').textContent = 'Ouça a pessoa antes de registrar.'; $('#oc-ouvida').focus(); return false; }
      const r = await pesFazer(bt, 'disciplina_registrar', { p:{ registro:+$('#oc-quem').value || null, fato_em:$('#oc-data').value, relato:$('#oc-relato').value, ouvida:$('#oc-ouvida').checked, resposta:$('#oc-resp').value, grave, categoria:$('#oc-cat').value || null } }, { certo:x => x.processo_id ? 'Processo aberto.' : 'Ocorrência registrada.', campos:{ registro:'oc-quem', fato_em:'oc-data', relato:'oc-relato', categoria:'oc-cat' } });
      if (!r.ok) return false; if (r.processo_id) location.hash = '#/acompanhamento/processo/' + r.processo_id; else await acpDeNovo(); return true; } });
  $('#oc-tipo', d).onchange = ev => { const g = ev.target.value === 'grave'; $('#oc-grave').hidden = !g; $('#oc-adv').hidden = g; };
}

/* ============================================================
   PROCESSO DISCIPLINAR
   ============================================================ */
const ACR_DEC = { arquivar:['Arquivar', 'As ocorrências deixam de contar.'], plano:['Plano de 30 dias', 'A pessoa continua, com metas combinadas.'], desligar:['Desligar', 'A pessoa pode recorrer em cinco dias úteis.'] };
async function pageAcpProcesso(id){
  const vez = acp.vez, volta = ['Ocorrências', '#/acompanhamento/ocorrencias'];
  acpEspera(UI.cab({ voltar:volta, titulo:'Processo disciplinar' }) + UI.esqueleto(6));
  const d = await pesRpc('disciplina_processo', { p_id:id }); if (!acpAqui(vez)) return;
  if (!d.ok){ $('#main').innerHTML = UI.cab({ voltar:volta, titulo:'Processo disciplinar' }) + acpSemLeitura(d, 'o processo'); return; }
  acr.d = d; acr.pontos = d.pontos; const p = d.processo, k = d.pode, eu = d.sou_eu, fim = ['arquivado', 'encerrado'].includes(p.estado), nomes = l => l.map(x => x.nome).join(', ');
  const ato = k.defender && eu ? ['defender', 'Enviar defesa'] : k.recorrer && eu ? ['recorrer', 'Recorrer'] : k.decidir ? ['decidir', 'Registrar decisão'] : k.julgar ? ['julgar', 'Julgar recurso'] : k.conversa && (p.conversa_pedida || p.motivo === 'grave') && !p.conversa ? ['conversa', 'Registrar conversa'] : k.saida ? ['saida', 'Registrar saída'] : null;
  const outros = [k.defender && !eu && ['defender', 'Anotar defesa'], k.recorrer && !eu && ['recorrer', 'Anotar recurso'], k.conversa && ato?.[0] !== 'conversa' && ['conversa', p.conversa ? 'Mudar conversa' : 'Registrar conversa']].filter(Boolean), bt = ([a, t], c) => `<button type="button" class="btn ${c}" onclick="acrAto('${a}')">${t}</button>`;
  $('#main').innerHTML = UI.cab({ voltar:volta, titulo:'Processo disciplinar', meta:[UI.estado(...ACR_PROC[p.estado])], acoes:[...outros.map(o => bt(o, 'ghost')), ato && bt(ato, 'solid')].filter(Boolean) })
    + acrAviso(p, eu, k)
    + UI.secao({ solta:true, corpoHtml:UI.caminho(acrEtapas(p), 'Etapas do processo') })
    + `<div class="acr-dois"><div>
      ${UI.secao({ id:'acr-motivo', titulo:p.motivo === 'grave' ? ACR_CAT[p.categoria] || 'Conduta grave' : 'Ocorrências', corpoHtml:p.motivo === 'grave' && p.motivos ? acrTexto(p.motivos) : acrPontos(d.pontos, 'Nenhuma ocorrência.', false) })}
      ${p.defesa ? UI.secao({ titulo:'Defesa', corpoHtml:acrTexto(p.defesa) + `<p class="n-ajuda">${esc(acpQuando(p.defesa_em))}${p.defesa_anotada ? ', recebida por outro meio' : ''}</p>` }) : ''}
      ${p.conversa ? UI.secao({ titulo:'Conversa', corpoHtml:acrTexto(p.conversa) + `<p class="n-ajuda">${esc(acpQuando(p.conversa_em))}</p>` }) : ''}
      ${p.decisao_1 || p.decisao ? UI.secao({ titulo:`Decisão: ${ACR_DEC[p.decisao_1 || p.decisao][0].toLowerCase()}`, corpoHtml:acrTexto(p.decisao_motivos) + `<p class="n-ajuda">${esc([p.decidido_por, acpQuando(p.decidido_em)].filter(Boolean).join(', '))}</p>` }) : ''}
      ${p.recurso ? UI.secao({ titulo:'Recurso', corpoHtml:acrTexto(p.recurso) + `<p class="n-ajuda">${esc(acpQuando(p.recurso_em))}</p>` }) : ''}
      ${p.recurso_decisao ? UI.secao({ titulo:`Julgamento: ${ACR_DEC[p.recurso_decisao][0].toLowerCase()}`, corpoHtml:acrTexto(p.recurso_motivos) + `<p class="n-ajuda">${esc([p.recurso_por, acpQuando(p.recurso_decidido_em)].filter(Boolean).join(', '))}</p>` }) : ''}
      ${p.plano ? UI.secao({ titulo:'Plano', corpoHtml:acrTexto(p.plano) + `<p class="n-ajuda">Até ${esc(acpDia(p.plano_ate))}</p>` }) : ''}
    </div><div>
      ${UI.secao({ titulo:'Dados', corpoHtml:UI.pares([['Pessoa', pesPessoa(p.pessoa, undefined, 'p')], ['Aberto em', esc(acpDia(p.aberto_em))], ['Prazo', !fim && p.prazo ? esc(acpQuando(p.prazo)) : ''], ['Quem decide', esc(nomes(d.decide))], ['Quem julga o recurso', esc(nomes(d.julga))], ['Encerrado em', p.encerrado_em ? esc(acpDia(p.encerrado_em)) : '']]) })}
      ${UI.secao({ titulo:'Histórico', corpoHtml:UI.tempo(d.eventos.map(e => ({ texto:e.texto, icone:'registro', quando:e.em }))) })}
    </div></div>`;
}
function acrAviso(p, eu, k){
  if (eu && k.defender) return UI.nota('atencao', `<b>Envie a defesa até ${esc(acpQuando(p.defesa_ate))}</b><p>Você também pode solicitar uma conversa. Sem defesa, a decisão segue com o que está aqui.</p>`);
  if (eu && k.recorrer) return UI.nota('atencao', `<b>Decisão de desligamento. Recurso até ${esc(acpQuando(p.recurso_ate))}</b>`);
  if (p.conversa_pedida && !p.conversa && p.estado === 'defesa') return UI.nota('atencao', eu ? '<b>Conversa solicitada.</b><p>O Depto. de Pessoal marca com você.</p>' : '<b>Conversa solicitada na defesa.</b>');
  return '';
}
function acrEtapas(p){
  const grave = p.motivo === 'grave', defesa = !!p.defesa || !['defesa'].includes(p.estado), dec = p.decisao_1 || p.decisao, final = p.recurso_decisao || dec, rec = p.recurso || p.recurso_decisao, fim = ['arquivado', 'encerrado'].includes(p.estado);
  return [{ nome:'Abertura', situacao:'feito', texto:acpDia(p.aberto_em) }, { nome:'Defesa', situacao:defesa && p.estado !== 'defesa' ? 'feito' : 'agora', texto:p.defesa_em ? acpDia(p.defesa_em) : p.estado === 'defesa' ? `até ${acpDia(p.defesa_ate)}` : 'não enviada' },
    { nome:'Decisão', situacao:dec ? 'feito' : p.estado === 'decisao' ? 'agora' : 'falta', texto:dec ? ACR_DEC[dec][0] : p.estado === 'decisao' ? `até ${acpDia(p.decidir_ate)}` : '' },
    dec === 'desligar' && { nome:'Recurso', situacao:p.estado === 'recurso' ? 'agora' : 'feito', texto:p.recurso_decisao ? (p.recurso_decisao === 'desligar' ? 'recusado' : 'aceito') : rec ? 'em julgamento' : p.estado === 'recurso' ? `até ${acpDia(p.recurso_ate)}` : 'não houve' },
    final === 'plano' ? { nome:'Plano', situacao:p.estado === 'plano' ? 'agora' : 'feito', texto:`até ${acpDia(p.plano_ate)}` } : final === 'desligar' ? { nome:'Saída', situacao:p.estado === 'encerrado' ? 'feito' : p.estado === 'desligamento' ? 'agora' : 'falta' } : { nome:'Encerramento', situacao:fim ? 'feito' : 'falta', texto:p.encerrado_em ? acpDia(p.encerrado_em) : '' }].filter(Boolean);
}
async function acrAto(acao){
  const p = acr.d.processo, eu = acr.d.sou_eu, manda = (bt, x, certo) => acrFeito(bt, 'disciplina_processo_acao', { p:{ id:p.id, acao, ...x } }, { certo, campos:{ texto:'pr-texto', plano:'pr-plano' } }).then(r => { if (r.ok) carregarObrigacoes(); return r.ok; });
  const txt = (rotulo, op = {}) => UI.campo({ id:'pr-texto', rotulo, linhas:7, extra:{ maxlength:8000, required:true }, ...op }), v = () => $('#pr-texto').value;
  if (acao === 'saida'){ await Promise.all(['pessoas', 'pessoas-entrada'].map(carregarModulo)); return jorAbrir('saida', p.pessoa.registro); }
  if (acao === 'defender') return pesForma({ titulo:eu ? 'Enviar defesa' : 'Anotar defesa', guia:eu ? 'Não é possível corrigir depois de enviar.' : 'Recebida por e-mail, por escrito ou numa conversa.', botao:eu ? 'Enviar defesa' : 'Anotar defesa', tamanho:'media', corpoHtml:txt('Defesa') + (eu ? '<label class="check pes-check"><input type="checkbox" id="pr-conversa"><span>Quero uma conversa antes da decisão</span></label>' : ''), enviar:(_, bt) => manda(bt, { texto:v(), conversa:!!$('#pr-conversa')?.checked }, eu ? 'Defesa enviada.' : 'Defesa anotada.') });
  if (acao === 'recorrer') return pesForma({ titulo:eu ? 'Recorrer' : 'Anotar recurso', botao:eu ? 'Enviar recurso' : 'Anotar recurso', tamanho:'media', corpoHtml:txt('Recurso'), enviar:(_, bt) => manda(bt, { texto:v() }, eu ? 'Recurso enviado.' : 'Recurso anotado.') });
  if (acao === 'conversa') return pesForma({ titulo:'Registrar conversa', botao:'Registrar conversa', tamanho:'media', corpoHtml:txt('O que foi dito', { valor:p.conversa || '' }), enviar:(_, bt) => manda(bt, { texto:v() }, 'Conversa registrada.') });
  const julga = acao === 'julgar', D = julga ? { arquivar:['Aceitar e arquivar', ACR_DEC.arquivar[1]], plano:['Aceitar em parte, com plano de 30 dias', ACR_DEC.plano[1]], desligar:['Recusar o recurso', 'O desligamento fica confirmado.'] } : ACR_DEC;
  const d = pesForma({ titulo:julga ? 'Julgar recurso' : 'Registrar decisão', guia:p.pessoa.nome, botao:julga ? 'Julgar recurso' : 'Registrar decisão', tamanho:'media', corpoHtml:UI.opcoes({ nome:'pr-dec', rotulo:'Decisão', itens:Object.entries(D).map(([valor, [titulo, texto]]) => ({ valor, nome:titulo, detalhe:texto })) }) + txt('Motivos', { info:'A pessoa lê este texto.' }) + `<div id="pr-comp" hidden>${UI.campo({ id:'pr-plano', rotulo:'O que fica combinado', linhas:4, extra:{ maxlength:8000 } })}</div>`,
    enviar:(f, bt) => { const dec = f.querySelector('[name="pr-dec"]:checked')?.value; if (!dec){ toast('Escolha a decisão.', true); f.querySelector('[name="pr-dec"]').focus(); return false; } return manda(bt, { decisao:dec, texto:v(), plano:$('#pr-plano').value }, julga ? 'Recurso julgado.' : 'Decisão registrada.'); } });
  d.querySelector('form').addEventListener('change', ev => { if (ev.target.name === 'pr-dec') $('#pr-comp').hidden = ev.target.value !== 'plano'; });
}
