/* ============================================================
   REUNIÕES GERAIS, OCORRÊNCIAS E PROCESSO DISCIPLINAR

     #/acompanhamento/reunioes[/<ano>]    o ano: um bloco por reunião, e a escolhida embaixo
     #/acompanhamento/reunioes/<id>       uma reunião: presença, QR e justificativas
     #/acompanhamento/ocorrencias         as minhas, as da minha equipe e as de todos
     #/acompanhamento/processo/<id>       um processo: motivos, defesa, decisão e recurso

   O banco decide quem vê o quê e o que cada pessoa pode fazer (`pode`).
   Aqui só aparece o que ele devolveu.
   ============================================================ */
const acr = { d:null, ref:null, ano:0, mes:0 };
const ACR_REU = { prevista:['rascunho', 'Prevista'], confirmada:['andamento', 'Confirmada'], realizada:['aprovado', 'Realizada'], cancelada:['cancelado', 'Cancelada'] };
const ACR_FALTA = { aguarda:['espera', 'Falta'], pedida:['espera', 'Justificativa pendente'], enviada:['andamento2', 'Em análise'], aceita:['aprovado', 'Falta justificada'], recusada:['recusado', 'Justificativa recusada'], nao_enviada:['vencido', 'Não justificada'] };
const ACR_RESP = { vou:'Vai', talvez:'Talvez', nao_vou:'Não vai', nao:'Não vai', pendente:'Sem resposta' };
Object.assign(PES_MOTIVO, { proprio:'Outra pessoa precisa fazer isso por você.', ja_aberto:'Já existe um processo aberto para esta pessoa.', cedo:'A presença abre 30 minutos antes da reunião.' });
/* a ocorrência também abre dentro da ficha: depois do ato, relê a tela em que a pessoa está */
const acrNaFicha = () => /^#\/pessoas\/\d/.test(location.hash) && typeof ficReler === 'function';
const acrDeNovo = () => { if (acrNaFicha()) return ficReler(); if (typeof gestao !== 'undefined') gestao.ficha = null; return acpDeNovo(); };   /* a ficha guardada ficou velha */
const acrFeito = async (bt, nome, args, op) => { const r = await pesFazer(bt, nome, args, op); if (r.ok) await acrDeNovo(); return r; };
const acrTexto = t => `<p class="acr-texto">${esc(t)}</p>`;

/* ============================================================
   REUNIÕES GERAIS

   São dez por ano: de fevereiro, a de abertura, a dezembro, a de
   fechamento, sem julho. O ano fica no alto, um bloco por mês, e o bloco
   escolhido abre embaixo. A de fora dos dez meses, ou a segunda do mesmo
   mês, vai para "Outras reuniões". O que é de antes da 3.1.0 vem da agenda
   (`agenda`): aparece, mas não se edita aqui.
   ============================================================ */
const ACR_MESES = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12], ACR_NOME = { 2:'Abertura', 12:'Fechamento' };
const ACR_IC = { prevista:'relogio', confirmada:'calendario', realizada:'visto', cancelada:'fechar' };
const acrMesNome = (m, como = 'long') => UI.data(`2027-${String(m).padStart(2, '0')}-15`).toLocaleDateString('pt-BR', { month:como }).replace('.', '');
const acrMaiuscula = t => t[0].toUpperCase() + t.slice(1);
const acrMesTitulo = m => `Reunião geral de ${ACR_NOME[m]?.toLowerCase() || acrMesNome(m)}`;
const acrMesDe = x => +x.data.slice(5, 7), acrAnoDe = x => x.data.slice(0, 4);
const acrFora = (href, texto, classe = 'ghost', ic = 'abrir-fora') => `<a class="btn ${classe}" href="${esc(href)}" target="_blank" rel="noopener">${esc(texto)}${UI.ic(ic)}<span class="sr"> (abre em outra aba)</span></a>`;
/* o último dia de um mês, como o banco escreve */
const acrUltimo = (ano, m) => `${ano}-${String(m).padStart(2, '0')}-${new Date(ano, m, 0).getDate()}`;

/* a presença de cada reunião realizada no ano, contra a mediana delas; só para quem marca as datas */
function acrEvolucao(r){
  const l = r.gere ? r.reunioes.filter(x => x.estado === 'realizada' && x.convidados).sort((a, b) => a.data < b.data ? -1 : 1) : []; if (l.length < 2) return '';
  return `<div class="n-widgets acp-w">${UI.widget({ tam:'w12', id:'acr-evolucao', titulo:'Presença, por reunião', corpoHtml:acpEvolucao(l.map(x => ({ rotulo:UI.dataCurta(x.data), longo:x.titulo, valor:Math.round(x.presentes / x.convidados * 100), dica:`${Math.round(x.presentes / x.convidados * 100)}%, ${x.presentes} de ${x.convidados}` })), { titulo:'Presença', un:'%', ate:100 }) })}</div>`;
}
async function pageAcpReunioes(id){
  const ano = /^\d{4}$/.test(id || '') ? +id : 0; if (id && !ano) return acrReuniao(id);
  const vez = acp.vez, cab = acoes => UI.cab({ titulo:'Reuniões gerais', acoes });
  acpEspera(cab() + UI.esqueleto(5));
  const r = await pesRpc('reunioes_inicio', { p_ano:ano }); if (!acpAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = cab() + acpSemLeitura(r, 'as reuniões'); return; }
  const deu = x => ({ ...x, agenda:true, inicio:`${x.data}T${x.hora_inicio || '00:00'}:00-03:00`, fim:`${x.data}T${x.hora_fim || x.hora_inicio || '23:59'}:00-03:00` });
  r.todas = [...r.reunioes, ...r.da_agenda.map(deu).map(x => ({ ...x, estado:UI.data(x.fim) < Date.now() ? 'realizada' : 'prevista' }))].sort((a, b) => (a.estado === 'cancelada') - (b.estado === 'cancelada') || (a.data < b.data ? -1 : 1));
  r.meses = ACR_MESES.map(m => ({ m, x:r.todas.find(x => acrMesDe(x) === m) || null, passou:acrUltimo(r.ano, m) < r.hoje }));
  /* abre na próxima; ano encerrado, na última */
  if (acr.ano !== r.ano || !acr.mes){ const com = r.meses.filter(v => v.x && v.x.estado !== 'cancelada'); acr.ano = r.ano; acr.mes = (com.find(v => UI.data(v.x.fim) > Date.now()) || com.at(-1) || r.meses.find(v => !v.passou) || r.meses[0]).m; }
  acr.d = r; const livres = r.meses.filter(v => !v.x && !v.passou), outras = r.todas.filter(x => !r.meses.some(v => v.x === x)).sort((a, b) => a.data < b.data ? 1 : -1);
  $('#main').innerHTML = cab(r.gere ? [`<button type="button" class="btn ghost" onclick="acrReuniaoForma()">Nova reunião</button>`, livres.length > 1 && `<button type="button" class="btn ${r.todas.length ? 'ghost' : 'solid'}" onclick="acrDatas()">Marcar datas</button>`].filter(Boolean) : null)
    + `<div class="acp-barra">${UI.campo({ id:'acr-ano', rotulo:'Ano', opcoes:r.anos.map(String), valor:r.ano, extra:{ onchange:"location.hash = '#/acompanhamento/reunioes/' + this.value" } })}</div>`
    + `<ol class="acr-ano" id="acr-meses" aria-label="Reuniões de ${r.ano}">${r.meses.map(acrBloco).join('')}</ol><div id="acr-mes" role="region" aria-live="polite" aria-label="Reunião escolhida"></div>`
    + (outras.length ? UI.secao({ id:'acr-outras', titulo:'Outras reuniões', corpoHtml:UI.lista(outras.map(x => UI.item({ href:x.agenda ? '#/agenda/evento/' + x.evento_id : '#/acompanhamento/reunioes/' + x.id, titulo:x.titulo, detalhe:[acrQuando(x), x.local].filter(Boolean).join(', '), quebra:true, fimHtml:acrPara(r, x) + UI.estado(...ACR_REU[x.estado]) + UI.ic('ir', 'n-seta') }))) }) : '')
    + acrEvolucao(r);
  acrPainel();
}
const acrQuando = x => `${UI.data(x.data).toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' })}${x.hora_inicio ? `, ${x.hora_inicio}` : ''}`;
const acrPara = (r, x) => r.pessoal && x.para_decidir ? `<span class="n-n cheio">${x.para_decidir}<span class="sr"> justificativas para decidir</span></span>` : '';
function acrBloco({ m, x, passou }){
  const est = x ? x.estado : 'vaga', diz = x ? ACR_REU[x.estado][1] : passou ? 'Sem registro' : 'Sem data';
  return `<li><button type="button" class="acr-bloco ${est}" data-mes="${m}" aria-pressed="false" onclick="acrEscolher(${m})"><span class="mes"><span class="sr">${esc(acrMesNome(m))}</span><span aria-hidden="true">${esc(acrMaiuscula(acrMesNome(m, 'short')))}</span>${acrPara(acr.d, x || {})}</span><b>${x ? +x.data.slice(8) : ''}</b>${ACR_NOME[m] ? `<small>${ACR_NOME[m]}</small>` : ''}<span class="sit">${x ? UI.ic(ACR_IC[est], 'p') : ''}<span>${diz}</span></span></button></li>`;
}
function acrEscolher(m){ acr.mes = m; acrPainel(); }
/* a reunião do bloco escolhido */
function acrPainel(){
  const r = acr.d, v = r.meses.find(v => v.m === acr.mes) || r.meses[0], x = r.reuniao = v.x, el = $('#acr-mes'); if (!el) return;
  document.querySelectorAll('.acr-bloco').forEach(b => b.setAttribute('aria-pressed', +b.dataset.mes === v.m));
  if (!x){ el.innerHTML = UI.secao({ titulo:acrMesTitulo(v.m), corpoHtml:UI.vazio({ titulo:v.passou ? 'Nenhuma reunião registrada.' : 'Sem data marcada.', acaoHtml:r.gere && !v.passou ? `<button type="button" class="btn ghost" onclick="acrReuniaoForma(null, ${v.m})">Marcar reunião</button>` : '' }) }); return; }
  const g = r.gere && !x.agenda, passou = UI.data(x.fim) < Date.now(), viva = ['prevista', 'confirmada'].includes(x.estado) && !passou, link = x.agenda ? '#/agenda/evento/' + x.evento_id : '#/acompanhamento/reunioes/' + x.id;
  const minha = x.agenda || x.estado === 'cancelada' || (x.presente && passou) || acrAvisa(x, viva) ? '' : acrMinha({ ...x, evento_id:null }, viva, passou);
  const acoes = [...acrLinks(x, minha.includes('btn solid') ? 'ghost' : 'solid'),
    g && x.estado === 'prevista' && viva && `<button type="button" class="btn ${x.apresentacao_url ? 'ghost' : 'solid'}" onclick="acrReuniaoAto(this, 'confirmar')">Confirmar reunião</button>`, g && x.aberta && `<button type="button" class="btn ghost" onclick="acrQr()">${UI.ic('qr')}QR da presença</button>`,
    g && x.estado !== 'cancelada' && `<button type="button" class="btn ghost" onclick="acrMaterial()">Editar detalhes</button>`, g && viva && `<button type="button" class="btn ghost" onclick="acrReuniaoForma('${x.id}')">Editar reunião</button>`,
    (g && x.estado !== 'cancelada') && `<a class="btn ghost" href="${link}">Abrir reunião${acrPara(r, x)}</a>`, x.evento_id && x.estado !== 'cancelada' && `<a class="btn ghost" href="#/agenda/evento/${x.evento_id}">Ver na agenda</a>`].filter(Boolean);
  el.innerHTML = minha + UI.secao({ titulo:x.titulo, acaoHtml:UI.estado(...ACR_REU[x.estado]), corpoHtml:`<div class="acr-dois acr-painel">
    <div>${UI.pares([['Data', esc(acrQuando({ ...x, hora_inicio:'' }))], ['Horário', x.hora_inicio ? esc(x.hora_fim ? `${x.hora_inicio} a ${x.hora_fim}` : x.hora_inicio) : ''], ['Local', esc(x.local || '')], ['Confirmar até', x.estado === 'prevista' && viva && x.confirmar_ate ? esc(acpDia(x.confirmar_ate)) : ''], ['Falta', ['confirmada', 'realizada'].includes(x.estado) && x.conta_falta != null ? x.conta_falta ? 'Conta para o processo disciplinar' : 'Não conta' : ''], ['Sua presença', x.estado === 'realizada' && !x.agenda ? x.presente ? 'Registrada' : x.falta && ACR_FALTA[x.falta.estado] ? ACR_FALTA[x.falta.estado][1] : 'Sem registro' : '']])}
      ${acrPauta(x)}</div>
    <div>${x.estado === 'cancelada' ? '' : acrRespostas(x, viva)}</div></div>${acoes.length ? `<div class="n-acoes acr-atos">${acoes.join('')}</div>` : ''}` });
}
/* antes da reunião, sem nada enviado: cabe avisar a ausência */
const acrAvisa = (x, viva) => viva && x.estado === 'confirmada' && !x.presente && (!x.falta || x.falta.estado === 'presente');
/* a pauta, as observações e o que a reunião tem para abrir */
const acrPauta = x => [['Pauta', x.pauta], ['Observações', x.observacoes]].map(([n, v]) => v ? `<h3 class="acr-h">${n}</h3>${acrTexto(v)}` : '').join('');
const acrLinks = (x, classe) => [x.apresentacao_url && acrFora(x.apresentacao_url, 'Abrir apresentação', classe), x.ata_url && acrFora(x.ata_url, 'Abrir ata'), x.gravacao_url && acrFora(x.gravacao_url, 'Ver gravação')];
/* as respostas do convite, e a de quem está vendo */
function acrRespostas(x, viva){
  const q = x.respostas, h = `<h3 class="acr-h">Respostas do convite</h3>`; if (!q) return `${h}<p class="n-ajuda">${x.estado === 'prevista' ? 'O convite sai com a confirmação.' : 'Sem convite.'}</p>`;
  const total = q.vou + q.talvez + q.nao + q.pendente, falta = viva ? 'falta' : 'fraco';
  return `${h}${UI.partes([[q.vou, 'ok', 'vão'], [q.talvez, 'atencao', 'talvez'], [q.nao, 'erro', 'não vão'], [q.pendente, falta, 'sem resposta']])}
    <dl class="acr-resp">${[['ok', viva ? 'Vão' : 'Sim', q.vou], ['atencao', 'Talvez', q.talvez], ['erro', viva ? 'Não vão' : 'Não', q.nao], [falta, 'Sem resposta', q.pendente]].map(([t, n, v]) => `<div class="${t}"><dt>${n}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${x.presentes != null && x.estado === 'realizada' ? `<p class="n-ajuda">${x.presentes} de ${x.convidados || total} presentes.</p>` : ''}
    ${viva && x.estado === 'confirmada' && x.resposta ? `<div class="acr-rsvp"><div class="n-tit"><h3 class="acr-h">Sua resposta</h3>${UI.info('Responder que não vai não justifica a falta. Para isso, use Avisar ausência.', 'Sobre a resposta')}</div>${UI.escolhas({ nome:'acr-rsvp', rotulo:'Sua resposta', itens:[['vou', 'Vou'], ['talvez', 'Talvez'], ['nao', 'Não vou']], valor:x.resposta, aoMudar:'acrResponder(this.value)' })}${acrAvisa(x, viva) && x.conta_falta ? '<button type="button" class="btn ghost mini" onclick="acrJustificar(true)">Avisar ausência</button>' : ''}</div>` : ''}`;
}
async function acrResponder(v){ await acrFeito(null, 'agenda_responder', { p_id:acr.d.reuniao.evento_id, p_resposta:v }, { certo:'Resposta registrada.' }); }
function acrMaterial(){
  const x = acr.d.reuniao, passou = UI.data(x.fim) < Date.now();
  pesForma({ titulo:'Detalhes da reunião', corpoHtml:UI.campo({ id:'rt-ap', rotulo:'Apresentação', tipo:'url', valor:x.apresentacao_url, opcional:true, exemplo:'https://www.canva.com/design/...', info:'No Canva: Compartilhar, qualquer pessoa com o link, Pode editar, Copiar link.', extra:{ maxlength:1000 } })
      + UI.campo({ id:'rt-pauta', rotulo:'Pauta', linhas:5, valor:x.pauta, opcional:true, extra:{ maxlength:4000 } })
      + UI.campo({ id:'rt-obs', rotulo:'Observações', linhas:3, valor:x.observacoes, opcional:true, exemplo:'Confraternização logo após, no CEU', info:'Aparecem também no convite da agenda.', extra:{ maxlength:2000 } })
      + (passou ? UI.campo({ id:'rt-ata', rotulo:'Ata', tipo:'url', valor:x.ata_url, opcional:true, exemplo:'https://', extra:{ maxlength:1000 } }) + UI.campo({ id:'rt-grav', rotulo:'Gravação', tipo:'url', valor:x.gravacao_url, opcional:true, exemplo:'https://', extra:{ maxlength:1000 } }) : ''),
    enviar:async (_, bt) => { const v = i => $('#' + i).value; ['rt-ap', 'rt-ata', 'rt-grav'].forEach(i => UI.erroNoCampo(i, '', false));
      return (await acrFeito(bt, 'reuniao_material', { p:{ id:x.id, apresentacao_url:v('rt-ap'), pauta:v('rt-pauta'), observacoes:v('rt-obs'), ...(passou ? { ata_url:v('rt-ata'), gravacao_url:v('rt-grav') } : {}) } }, { certo:'Detalhes salvos.', campos:{ apresentacao_url:'rt-ap', ata_url:'rt-ata', gravacao_url:'rt-grav' } })).ok; } });
}

/* ---------- marcar ---------- */
const acrOnde = r => `<div class="acg-par iguais"><div>${UI.campo({ id:'ru-ini', rotulo:'Início', tipo:'time', valor:r?.hora_inicio || '10:00' })}</div><div>${UI.campo({ id:'ru-fim', rotulo:'Término', tipo:'time', valor:r?.hora_fim || '12:00' })}</div></div>`
  + UI.campo({ id:'ru-onde', rotulo:'Onde', opcoes:[['1', 'LABBIO'], ['', 'Outro lugar']], valor:r && !r.no_labbio ? '' : '1', extra:{ onchange:"$('#ru-fora').hidden = this.value === '1'" } }) + `<div id="ru-fora"${r && !r.no_labbio ? '' : ' hidden'}>${UI.campo({ id:'ru-local', rotulo:'Local', valor:r?.no_labbio === false ? r.local || '' : '', exemplo:'Auditório 3' })}
    <div class="acr-pos"><p class="n-ajuda" id="ru-pos">${r?.latitude != null ? 'Posição conferida no check-in.' : 'Sem posição: o check-in vale de qualquer lugar.'}</p><button type="button" class="btn ghost mini" onclick="acrPosicao(this)">Usar a minha posição</button></div></div>`;
function acrOndeLer(f){ const v = i => $('#' + i).value, lab = v('ru-onde') === '1'; return { hora_inicio:v('ru-ini'), hora_fim:v('ru-fim'), no_labbio:lab, local:lab ? null : v('ru-local'), ...(!lab && f.dataset.lat ? { latitude:+f.dataset.lat, longitude:+f.dataset.lon } : {}) }; }
const ACR_CAMPOS = { data:'ru-data', hora_inicio:'ru-ini', hora_fim:'ru-fim', local:'ru-local' };
/* mostra o ano e o mês de uma data que acabou de mudar */
function acrIr(data){ const h = '#/acompanhamento/reunioes/' + data.slice(0, 4); acr.ano = +data.slice(0, 4); acr.mes = ACR_MESES.includes(+data.slice(5, 7)) ? +data.slice(5, 7) : acr.mes || 2; if (location.hash === h) return acpDeNovo(); location.hash = h; }
function acrReuniaoForma(id, mes){
  const r = id ? acr.d.reuniao : null, conf = r?.estado === 'confirmada', mm = mes && `${acr.d.ano}-${String(mes).padStart(2, '0')}`, dentro = mm ? { min:mm + '-01' < acr.d.hoje ? acr.d.hoje : mm + '-01', max:acrUltimo(acr.d.ano, mes) } : {};
  pesForma({ titulo:r ? 'Editar reunião' : 'Nova reunião', botao:r ? 'Salvar' : 'Criar reunião', guia:conf ? 'O convite muda na agenda de todos.' : '',
    corpoHtml:UI.campo({ id:'ru-tit', rotulo:'Título', valor:r?.titulo || (mes ? acrMesTitulo(mes) : ''), exemplo:'Reunião geral extraordinária', extra:{ maxlength:120 } })
      + UI.campo({ id:'ru-data', rotulo:'Data', tipo:'date', valor:r?.data || '', info:conf ? 'Remarcada com menos de 14 dias, a falta não conta.' : 'Fica prevista até a confirmação, com pelo menos 14 dias de antecedência.', extra:{ ...dentro, onchange:"avisarFolga('ru-folga', this.value)" } }) + acrFolga('ru-folga') + acrOnde(r),
    enviar:async (f, bt) => { const data = $('#ru-data').value, x = await pesFazer(bt, 'reuniao_salvar', { p:{ ...(r ? { id:r.id } : {}), titulo:$('#ru-tit').value, data, ...acrOndeLer(f) } }, { certo:r ? 'Reunião salva.' : 'Reunião criada.', campos:ACR_CAMPOS, calado:true });
      if (x.status === 'duplicado') UI.erroNoCampo('ru-data', 'Já existe uma reunião nesta data.'); else if (!x.ok && !ACR_CAMPOS[x.campo]) toast(pesMotivo(x), true);
      if (!x.ok) return false; if (acr.d.todas) acrIr(data); else await acpDeNovo(); return true; } });
  if (r) avisarFolga('ru-folga', r.data);
}
/* o aviso de feriado e de dia perto de feriado, abaixo da data */
const acrFolga = id => `<p class="n-ajuda acr-folga" id="${id}" role="status" hidden></p>`;
/* as datas que faltam no ano, todas de uma vez */
function acrDatas(){
  const r = acr.d, livres = r.meses.filter(v => !v.x && !v.passou);
  pesForma({ titulo:`Datas de ${r.ano}`, info:'Cada reunião fica prevista até você confirmar. O mês em branco continua sem data.', botao:'Marcar datas', corpoHtml:acrOnde() + `<div class="acr-datas">${livres.map(v => { const mm = `${r.ano}-${String(v.m).padStart(2, '0')}-01`, n = acrMaiuscula(acrMesNome(v.m)); return `<div>${UI.campo({ id:'rd-' + v.m, rotulo:n + (ACR_NOME[v.m] ? `, ${ACR_NOME[v.m].toLowerCase()}` : ''), tipo:'date', extra:{ min:mm < r.hoje ? r.hoje : mm, max:acrUltimo(r.ano, v.m), onchange:`avisarFolga('rd-${v.m}-folga', this.value)` } }) + acrFolga(`rd-${v.m}-folga`)}</div>`; }).join('')}</div>`,
    enviar:async (f, bt) => { livres.forEach(v => UI.erroNoCampo('rd-' + v.m, '', false)); const itens = livres.map(v => ({ m:v.m, data:$('#rd-' + v.m).value })).filter(i => i.data), fora = itens.find(i => +i.data.slice(5, 7) !== i.m || +i.data.slice(0, 4) !== r.ano);
      if (!itens.length) return UI.erroNoCampo('rd-' + livres[0].m, 'Preencha pelo menos uma data.'); if (fora) return UI.erroNoCampo('rd-' + fora.m, `Escolha um dia de ${acrMesNome(fora.m)}.`);
      const x = await pesFazer(bt, 'reunioes_marcar', { p:{ itens:itens.map(i => ({ data:i.data, titulo:acrMesTitulo(i.m) })), ...acrOndeLer(f) } }, { certo:z => z.criadas === 1 ? 'Uma reunião marcada.' : `${z.criadas} reuniões marcadas.`, campos:{ hora_inicio:'ru-ini', hora_fim:'ru-fim', local:'ru-local' }, calado:true });
      if (!x.ok){ if (x.data && (x.status === 'duplicado' || x.campo === 'data')) UI.erroNoCampo('rd-' + +x.data.slice(5, 7), x.status === 'duplicado' ? 'Já existe uma reunião nesta data.' : 'Confira esta data.'); else if (!ACR_CAMPOS[x.campo]) toast(pesMotivo(x), true); return false; }
      acrIr(itens[0].data); return true; } });
}
async function acrPosicao(bt){
  try { const p = await NRO.ocupado(bt, posicaoAtual), f = bt.closest('form'); f.dataset.lat = p.coords.latitude; f.dataset.lon = p.coords.longitude; $('#ru-pos').textContent = 'Posição conferida no check-in.'; }
  catch(e){ toast('Não foi possível obter a posição.', true); }
}
async function acrReuniao(id){
  const vez = acp.vez; let volta = ['Reuniões gerais', '#/acompanhamento/reunioes' + (acr.ano ? '/' + acr.ano : '')];
  acpEspera(UI.cab({ voltar:volta, titulo:'Reunião geral' }) + UI.esqueleto(6));
  const d = await pesRpc('reuniao_ver', { p_id:id }); if (!acpAqui(vez)) return;
  if (!d.ok){ $('#main').innerHTML = UI.cab({ voltar:volta, titulo:'Reunião geral' }) + acpSemLeitura(d, 'a reunião'); return; }
  acr.d = d; const r = d.reuniao; volta = ['Reuniões gerais', '#/acompanhamento/reunioes/' + acrAnoDe(r)]; if (ACR_MESES.includes(acrMesDe(r))){ acr.ano = +acrAnoDe(r); acr.mes = acrMesDe(r); }
  const g = d.gere, viva = ['prevista', 'confirmada'].includes(r.estado) && UI.data(r.fim) > Date.now(), f = r.falta, l = d.pessoas || [], passou = UI.data(r.fim) < Date.now(), comecou = UI.data(r.inicio) - 30 * 6e4 < Date.now();
  const dias = Math.ceil((UI.data(r.data + 'T12:00') - Date.now()) / 864e5), decidir = l.filter(p => p.falta?.estado === 'enviada');
  const acoes = [g && viva && `<button type="button" class="btn ghost" onclick="acrReuniaoForma('${r.id}')">Editar</button>`, g && viva && `<button type="button" class="btn ghost" onclick="acrReuniaoAto(this, 'cancelar')">Cancelar reunião</button>`,
    g && ['confirmada', 'realizada'].includes(r.estado) && UI.data(r.fim) > Date.now() && `<button type="button" class="btn solid" onclick="acrQr()">${UI.ic('qr')}QR da presença</button>`, g && r.estado === 'prevista' && viva && `<button type="button" class="btn solid" onclick="acrReuniaoAto(this, 'confirmar')">Confirmar reunião</button>`].filter(Boolean);
  $('#main').innerHTML = UI.cab({ voltar:volta, titulo:r.titulo, meta:[UI.estado(...ACR_REU[r.estado])], acoes, guia:g && r.estado === 'prevista' ? `Confirme até ${acpDia(r.confirmar_ate)}: depois disso, a falta não conta.` : '' })
    + acrMinha(r, viva, passou)
    + UI.secao({ id:'acr-dados', solta:true, corpoHtml:UI.pares([['Data', esc(UI.data(r.data).toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long', year:'numeric' }))], ['Horário', esc(`${r.hora_inicio} a ${r.hora_fim}`)], ['Local', esc(r.local || (r.no_labbio ? 'LABBIO' : ''))], ['Presença', r.estado === 'prevista' ? '' : 'Pelo QR da reunião, a partir de 30 minutos antes'], ['Falta', r.estado === 'prevista' ? '' : r.conta_falta ? 'Conta para o processo disciplinar' : 'Não conta: confirmada com menos de 14 dias']]) + acrPauta(r) + (acrLinks(r).some(Boolean) || g && r.estado !== 'cancelada' ? `<div class="n-acoes acr-atos">${acrLinks(r).filter(Boolean).join('')}${g && r.estado !== 'cancelada' ? `<button type="button" class="btn ghost" onclick="acrMaterial()">Editar detalhes</button>` : ''}</div>` : '') })
    + (d.pessoal && decidir.length ? UI.secao({ id:'acr-decidir', titulo:'Justificativas para decidir', corpoHtml:`<div class="acr-casos">${decidir.map(p => `<article class="acr-caso">${pesPessoa(p)}${acrTexto(p.falta.texto)}<p class="n-ajuda">Enviada em ${esc(acpQuando(p.falta.enviada_em))}. Decidir até ${esc(acpQuando(p.falta.decidir_ate))}.</p><div class="n-acoes"><button type="button" class="btn mini solid" onclick="acrFalta('${p.falta.id}', 'aceitar', ${p.registro})">Aceitar</button><button type="button" class="btn mini ghost" onclick="acrFalta('${p.falta.id}', 'recusar', ${p.registro})">Recusar</button></div></article>`).join('')}</div>` }) : '')
    + (g && l.length && r.estado !== 'prevista' && r.estado !== 'cancelada' ? acrPresenca(l, r, d, comecou, passou) : '');
}
/* o que cabe a quem está olhando: confirmar presença, justificar ou acompanhar */
function acrMinha(r, viva, passou){
  const f = r.falta, link = r.evento_id ? `<a class="btn ghost" href="#/agenda/evento/${r.evento_id}">Ver na agenda</a>` : '';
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
/* a que ainda conta diz a situação da conversa: o banco sabe se ela veio no reporte, na advertência ou depois */
const acrSit = p => p.situacao === 'valendo' ? p.falta_conversa ? ['espera', 'Conversa pendente'] : ['aprovado', 'Conversa registrada'] : ACR_PONTO[p.situacao] || ACR_PONTO.venceu;
const ACR_PONTO = { contestado:['andamento2', 'Contestada'], anulado:['cancelado', 'Anulada'], no_processo:['andamento', 'Em processo'], venceu:['cancelado', 'Expirada'], encerrado:['cancelado', 'Encerrada'] };
const ACR_PROC = { defesa:['espera', 'Defesa'], decisao:['andamento2', 'Em decisão'], plano:['andamento', 'Plano de 30 dias'], recurso:['espera', 'Recurso'], desligamento:['recusado', 'Desligamento'], arquivado:['aprovado', 'Arquivado'], encerrado:['cancelado', 'Encerrado'] };
const ACR_CAT = { assedio:'Assédio ou discriminação', violencia:'Violência ou ameaça', sigilo:'Quebra de sigilo', fraude:'Fraude ou falsificação', dano:'Dano intencional a pessoa ou bem' };
const ACR_INFO = 'Falta não justificada à reunião geral, sinalização do gestor no reporte ou advertência do Depto. de Pessoal. Duas em 60 dias abrem um processo, com direito a defesa. Registrar a conversa não tira a ocorrência da conta.';
async function pageAcpOcorrencias(){
  const vez = acp.vez, cab = acoes => UI.cab({ titulo:'Ocorrências', info:ACR_INFO, acoes });
  acpEspera(cab() + UI.esqueleto(5));
  const d = await pesRpc('disciplina_painel'); if (!acpAqui(vez)) return;
  if (!d.ok){ $('#main').innerHTML = cab() + acpSemLeitura(d, 'as ocorrências'); return; }
  acr.d = d; acr.pontos = [...new Map([...(d.pontos || []), ...d.equipe, ...d.meus].map(p => [p.id, p])).values()];
  const vez2 = (d.processos || []).filter(p => p.minha_vez), procs = d.processos || [], aberta = p => ['contestado', 'valendo', 'no_processo'].includes(p.situacao), ordem = p => p.situacao === 'contestado' ? 0 : p.falta_conversa ? 1 : 2,
    abertas = l => l.filter(aberta).sort((a, b) => ordem(a) - ordem(b)), fechadas = (d.pontos || []).filter(p => !aberta(p)), lid = abertas(d.equipe);
  $('#main').innerHTML = cab(d.gere ? [`<button type="button" class="btn solid" onclick="acrRegistrar()">Registrar ocorrência</button>`] : null)
    + d.meus_processos.map(p => UI.nota(['arquivado', 'encerrado'].includes(p.estado) ? 'neutra' : 'atencao', `<b>Processo disciplinar: ${esc(ACR_PROC[p.estado][1].toLowerCase())}</b>${p.prazo && p.estado === 'defesa' ? `<p>Envie a defesa até ${esc(acpQuando(p.prazo))}.</p>` : ''}<div class="n-acoes"><a class="btn ${p.estado === 'defesa' ? 'solid' : 'ghost'}" href="#/acompanhamento/processo/${p.id}">Ver processo</a></div>`)).join('')
    + UI.secao({ id:'acr-minhas', titulo:'Suas ocorrências', corpoHtml:acrPontos(d.meus, 'Nenhuma ocorrência.', false) })
    + (d.processos ? UI.secao({ id:'acr-processos', titulo:'Processos', corpoHtml:UI.lista([...vez2, ...procs.filter(p => !p.minha_vez)].map(p => UI.item({ href:'#/acompanhamento/processo/' + p.id, iconeHtml:pesRetrato(p.pessoa), titulo:p.pessoa.nome, detalhe:[p.motivo === 'grave' ? ACR_CAT[p.categoria] || 'Conduta grave' : 'Duas ocorrências em 60 dias', p.prazo && !p.encerrado_em ? UI.prazo(p.prazo) : ''].filter(Boolean).join(', '), quebra:true, fimHtml:(p.minha_vez ? '<span class="n-tag">Com você</span>' : '') + UI.estado(...ACR_PROC[p.estado]) + UI.ic('ir', 'n-seta') })), '<p class="pes-nada">Nenhum processo.</p>') }) : '')
    + (d.pontos ? UI.secao({ id:'acr-todas', titulo:'Ocorrências da equipe', corpoHtml:acrPontos(abertas(d.pontos), 'Nenhuma ocorrência em aberto.', true) }) + (fechadas.length ? UI.secao({ id:'acr-encerradas', titulo:'Ocorrências encerradas', corpoHtml:acrPontos(fechadas, '', true) }) : '') : lid.length ? UI.secao({ id:'acr-equipe', titulo:'Seus liderados', corpoHtml:acrPontos(lid, '', true) }) : '');
}
const acrPontos = (l, vazio, nome) => UI.lista(l.map(p => UI.item({ iconeHtml:nome ? pesRetrato(p.pessoa) : UI.quadro({ falta_reuniao:'calendario', sinalizacao:'documento', advertencia:'alerta' }[p.origem] || 'registro'), titulo:nome ? p.pessoa.nome : p.nome, detalhe:[nome ? p.nome : '', acpDia(p.fato_em), p.situacao === 'valendo' ? `conta até ${acpDia(p.vale_ate)}` : ''].filter(Boolean).join(', '), quebra:true, fimHtml:UI.estado(...acrSit(p)) + UI.ic('ir', 'n-seta'), onclick:`acrPonto('${p.id}')` })), `<p class="pes-nada">${esc(vazio)}</p>`);
function acrPonto(id){
  const p = acr.pontos.find(x => x.id === id); if (!p) return; const k = p.pode || {}, meu = p.pessoa?.registro === pesEu();
  NRO.janela(`<div class="n-tit"><h3>${esc(p.nome)}</h3>${UI.estado(...acrSit(p))}</div>${meu ? '' : pesPessoa(p.pessoa)}${acrTexto(p.relato)}${p.acordo ? `<h3 class="acr-h">Acordo</h3>${acrTexto(p.acordo)}` : ''}
    ${UI.pares([['Data', esc(acpDia(p.fato_em))], ['Conta até', p.situacao === 'valendo' ? esc(acpDia(p.vale_ate)) : ''], ['Registrada por', esc(p.por || '')], ['Conversa', p.conversa ? esc(`${acpDia(p.conversa.em)}${p.conversa.por ? `, com ${p.conversa.por}` : ''}`) : p.falta_conversa ? 'Pendente' : ''], ['Resposta', esc(p.resposta || '')], ['Contestação', esc(p.contestacao || '')], ['Decisão', esc(p.decisao || '')]])}
    ${k.contestar ? `<p class="n-ajuda">Contestação até ${esc(acpQuando(p.contestar_ate))}.</p>` : ''}
    <div class="n-acoes">${[!meu && !acrNaFicha() && `<a class="btn ghost" data-fecha="" href="#/pessoas/${p.pessoa.registro}/ocorrencias">Ver ficha</a>`, k.corrigir && `<button type="button" class="btn ghost" onclick="acrPontoAto('${p.id}', 'corrigir')">Editar acordo</button>`, k.anular && `<button type="button" class="btn ghost" onclick="acrPontoAto('${p.id}', 'anular')">Anular</button>`, k.decidir && `<button type="button" class="btn ghost" onclick="acrPontoAto('${p.id}', 'manter')">Manter</button>`, p.processo_id && acr.d.processos?.some(x => x.id === p.processo_id) && `<a class="btn ghost" data-fecha="" href="#/acompanhamento/processo/${p.processo_id}">Ver processo</a>`, k.contestar ? `<button type="button" class="btn solid" onclick="acrPontoAto('${p.id}', 'contestar')">Contestar</button>` : k.acordo ? `<button type="button" class="btn solid" onclick="acrPontoAto('${p.id}', 'acordo')">Registrar conversa</button>` : '<button type="button" class="btn solid" data-fecha="">Fechar</button>'].filter(Boolean).join('')}</div>`, { tamanho:'media' });
}
function acrPontoAto(id, acao){
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const p = acr.pontos.find(x => x.id === id), T = { contestar:['Contestar ocorrência', 'O que aconteceu', 'Enviar contestação', 'Contestação enviada.'], anular:['Anular ocorrência', 'Motivo', 'Anular ocorrência', 'Ocorrência anulada.'], manter:['Manter ocorrência', 'Motivo', 'Manter ocorrência', 'Ocorrência mantida.'], acordo:['Registrar conversa', 'O que ficou combinado', 'Registrar conversa', 'Conversa registrada.'], corrigir:['Editar acordo', 'O que ficou combinado', 'Salvar', 'Acordo salvo.'] }[acao];
  pesForma({ titulo:T[0], botao:T[2], corpoHtml:UI.campo({ id:'pt-texto', rotulo:T[1], linhas:5, valor:acao === 'corrigir' ? p.acordo || '' : '', extra:{ maxlength:4000, required:true } }), enviar:async (_, bt) => (await acrFeito(bt, 'disciplina_ponto_acao', { p:{ id, acao:acao === 'corrigir' ? 'acordo' : acao, texto:$('#pt-texto').value } }, { certo:T[3], campos:{ texto:'pt-texto' } })).ok });
}
/* advertência (vale um ponto) ou conduta grave (abre o processo direto) */
function acrRegistrar(reg){
  const hoje = acrPar('x', '', new Date()).match(/value="(\d{4}-\d\d-\d\d)"/)[1];
  const d = pesForma({ titulo:'Registrar ocorrência', botao:'Registrar', corpoHtml:UI.campo({ id:'oc-quem', rotulo:'Pessoa', opcoes:pesOpcoes('Escolha', m => m.registro !== pesEu()), valor:reg || '' })
      + `<div class="acg-par iguais"><div>${UI.campo({ id:'oc-tipo', rotulo:'Tipo', opcoes:[['', 'Advertência'], ['grave', 'Conduta grave']], valor:'', info:'Conduta grave abre o processo direto, sem esperar a segunda ocorrência.' })}</div><div>${UI.campo({ id:'oc-data', rotulo:'Data do fato', tipo:'date', valor:hoje, extra:{ max:hoje } })}</div></div>`
      + `<div id="oc-grave" hidden>${UI.campo({ id:'oc-cat', rotulo:'Conduta', opcoes:[['', 'Escolha'], ...Object.entries(ACR_CAT)], valor:'' })}</div>` + UI.campo({ id:'oc-relato', rotulo:'O que aconteceu', linhas:5, extra:{ maxlength:8000, minlength:20, required:true } })
      + `<div id="oc-adv">${UI.campo({ id:'oc-resp', rotulo:'Resposta da pessoa', linhas:2, opcional:true })}<label class="check pes-check"><input type="checkbox" id="oc-ouvida"><span>A pessoa foi ouvida antes deste registro</span></label><p class="n-erro" id="oc-ouvida-erro" role="alert"></p></div>`,
    enviar:async (_, bt) => { const grave = $('#oc-tipo').value === 'grave'; if (!grave && !$('#oc-ouvida').checked){ $('#oc-ouvida-erro').textContent = 'Ouça a pessoa antes de registrar.'; $('#oc-ouvida').focus(); return false; }
      const r = await pesFazer(bt, 'disciplina_registrar', { p:{ registro:+$('#oc-quem').value || null, fato_em:$('#oc-data').value, relato:$('#oc-relato').value, ouvida:$('#oc-ouvida').checked, resposta:$('#oc-resp').value, grave, categoria:$('#oc-cat').value || null } }, { certo:x => x.processo_id ? 'Processo aberto.' : 'Ocorrência registrada.', campos:{ registro:'oc-quem', fato_em:'oc-data', relato:'oc-relato', categoria:'oc-cat' } });
      if (!r.ok) return false; if (r.processo_id) location.hash = '#/acompanhamento/processo/' + r.processo_id; else await acrDeNovo(); return true; } });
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
