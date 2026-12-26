/* ============================================================
   PRESENÇA · #/pessoas/presenca
   O LABBIO: quem está lá agora (os check-ins das últimas 4 horas), o
   placar do mês e as sequências em dias úteis, o aviso do dia de cada um
   (não perturbe, onde estou), os intervalos (no LABBIO, remoto, fora) e,
   para a gestão, as folhas de check-in: o QR Code fixo em A4 para quando o
   quiosque não está ligado (v29).

   De um colega fora, a tela diz até quando. A observação do intervalo só
   aparece para quem a escreveu.

   Usa de mod-pessoas: pesAgora, pesOnde, pesForma, pesRetrato. Da casca:
   placarLABBIO, placarHTML, precisaDocNRO, posicaoAtual, motivoRPC.
   ============================================================ */

const presenca = { folhas:null, local:null };
const LOCAIS_STATUS = ['LABBIO', 'Lanchonete de dentro', 'Lanchonete de fora', 'Diretoria'];
const TIPOS_INTERVALO = {
  no_lab:  { l:'No LABBIO', ic:'labbio', tom:'cortex' },
  remoto:  { l:'Trabalho remoto', ic:'computador', tom:'ion' },
  ausente: { l:'Fora do escritório', ic:'afastar', tom:'ritmo' }
};
const presHora = x => new Date(x).toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });
const presFolhaCod = f => `CHK-${String(f?.numero || 0).padStart(3, '0')}`;

async function pagePresenca(){
  const vez = pes.vez, eu = pesEu(), admin = state.perfil?.papel === 'admin', topo = UI.cab({ titulo:'Presença', guia:'Quem está no LABBIO, quem está longe e como te achar hoje.' });
  if (!$('#pres-corpo')) $('#main').innerHTML = topo + UI.esqueleto(5);
  const [a, sts, aus, placar] = await Promise.all([pesAgora(true), sb.from('status_membro').select('*').eq('registro', eu ?? -1),
    sb.from('agenda_ausencias').select('*').in('tipo', Object.keys(TIPOS_INTERVALO)).gte('fim', new Date().toISOString()).order('inicio').limit(80), placarLABBIO()]);
  if (!pesAqui(vez)) return;
  const st = (sts.data || []).find(s => s.registro === eu && new Date(s.definido_em).toDateString() === new Date().toDateString()), agoraISO = new Date();
  const la = [...a.lab].map(([r, em]) => ({ m:pesMembro(r) || { registro:r, nome:'Registro ' + r }, em })), ints = (aus.data || []).filter(x => new Date(x.inicio) <= new Date(Date.now() + 7 * 864e5));
  const meus = ints.filter(x => x.registro === eu), outros = ints.filter(x => x.registro !== eu && new Date(x.inicio) <= agoraISO && new Date(x.fim) >= agoraISO && !(x.tipo === 'no_lab' && a.lab.has(x.registro)));
  const quando = x => { const i = new Date(x.inicio), f = new Date(x.fim), um = i.toDateString() === f.toDateString(); return x.dia_inteiro ? `${UI.dataCurta(i)}${um ? '' : ` a ${UI.dataCurta(new Date(f - 1000))}`}` : `${um ? `${maiuscula(i.toDateString() === agoraISO.toDateString() ? 'hoje' : UI.dataCurta(i))}, ` : ''}das ${presHora(i)} às ${presHora(f)}`; };
  const pintura = UI.pintura('ceu', { hora:agoraISO.getHours() + agoraISO.getMinutes() / 60, noite:true });
  $('#main').innerHTML = topo + `<div id="pres-corpo"><div class="n-widgets">
    ${UI.widget({ titulo:'No LABBIO agora', tam:'w7', luz:true, id:'pres-agora', acaoHtml:'<span class="pes-fraco">últimas 4 horas</span>', corpoHtml:`<div class="pres-hero"><b class="n">${la.length}</b><span>${la.length === 1 ? 'pessoa' : 'pessoas'} com check-in</span></div>
        ${la.length ? `<ul class="pes-rostos">${la.slice(0, 12).map(({ m, em }) => { const o = pesOnde(m); return `<li><a class="pes-rosto" href="${pesHref(m)}">${pesRetrato(m, 'g')}<b>${esc(primeiroNome(m.nome))}</b><small>${esc(o?.nota && !/^desde/.test(o.nota) ? o.nota : `desde ${presHora(em)}`)}</small></a></li>`; }).join('')}</ul>` : '<p class="pes-nada">Ninguém passou o QR da entrada nas últimas quatro horas.</p>'}` }).replace('<header>', pintura + '<header>')}
    ${UI.widget({ titulo:'O seu dia', tam:'w5', id:'pres-meu', corpoHtml:!eu ? UI.nota('neutra', '<p>A sua conta ainda não está ligada a uma ficha. Fale com o Depto. de Pessoal.</p>') : `
        ${UI.recorte([['', 'Sem aviso'], ['nao_perturbe', 'Não perturbe'], ['find_me_at', 'Onde estou']], st?.tipo || '', 'presEscolher', 'O seu aviso de hoje')}
        <div class="pres-onde" id="fma-row"${st?.tipo === 'find_me_at' ? '' : ' hidden'}>${UI.campo({ id:'fma-local', rotulo:'Onde te achar', valor:st?.local || LOCAIS_STATUS[0], opcoes:LOCAIS_STATUS, extra:{ onchange:"presStatus('find_me_at')" } })}</div>
        <p class="n-ajuda pres-ajuda">Vale até o fim do dia e aparece na tela da entrada do LABBIO.</p>
        <h3 class="pres-h">Intervalos</h3>${UI.lista(meus.map(x => { const t = TIPOS_INTERVALO[x.tipo]; return UI.item({ iconeHtml:UI.quadro(t.ic, { tom:t.tom }), titulo:t.l, detalhe:`${quando(x)}${x.observacao ? `. ${x.observacao}` : ''}`, fimHtml:`<button type="button" class="n-bic" aria-label="Tirar o intervalo ${esc(t.l)}" onclick="presRemover('${esc(x.id)}', this)">${UI.ic('fechar')}</button>` }); }), '<p class="pes-nada">Nenhum marcado para os próximos dias.</p>')}
        <div class="n-acoes pres-acoes"><button type="button" class="btn ghost mini" aria-haspopup="menu" onclick="presMenu(this)">${UI.ic('mais')}Marcar intervalo</button><a class="btn mini" href="#/agenda">Férias e afastamento, na Agenda</a></div>` })}
    ${UI.widget({ titulo:'Placar do mês', tam:outros.length ? 'w7' : 'w12', id:'pres-placar', acaoHtml:`<button type="button" class="n-bic" aria-label="Como o placar conta" data-dica="Dias com check-in no mês. A sequência conta dias úteis seguidos: fim de semana e feriado não quebram, e o dia de hoje ainda não conta contra.">${UI.ic('info')}</button>`, corpoHtml:placarHTML(placar, 5) })}
    ${outros.length ? UI.widget({ titulo:'Pela agenda, agora', tam:'w5', id:'pres-outros', corpoHtml:UI.lista(outros.map(x => { const m = pesMembro(x.registro) || { registro:x.registro, nome:nomeDe(x.registro) }, t = TIPOS_INTERVALO[x.tipo]; return UI.item({ href:pesHref(m), iconeHtml:pesRetrato(m), titulo:m.nome, detalhe:t.l, fimHtml:`<span class="pes-fraco">${esc(pesAte(x.fim))}</span>` }); }), '') }) : ''}
    ${can() ? UI.widget({ titulo:'Folhas de check-in', tam:admin ? 'w7' : 'w12', id:'pres-fw', acaoHtml:admin ? `<button type="button" class="btn ghost mini" onclick="presNovaFolha(this)">${UI.ic('qr')}Gerar nova folha</button>` : '', corpoHtml:'<p class="n-ajuda pres-ajuda">O QR em papel, para quando o quiosque está desligado. Só uma folha vale por vez, e o PDF só se baixa ao gerar.</p><div id="pres-folhas"></div>' }) : ''}
    ${admin ? UI.widget({ titulo:'Onde o check-in vale', tam:'w5', id:'pres-local', corpoHtml:'<div id="pres-local-corpo"></div>' }) : ''}</div></div>`;
  if (can()) presFolhas();
  if (admin) presLocal();
}

/* ---------- o aviso do dia e os intervalos ---------- */
function presEscolher(v){
  if (v === 'find_me_at' && $('#fma-row').hidden){ document.querySelectorAll('#pres-meu .n-recorte button').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('onclick').includes("'find_me_at'")))); $('#fma-row').hidden = false; $('#fma-local').focus(); }
  return v ? presStatus(v) : presLimpar();
}
async function presRefoco(sel){ await pagePresenca(); $(sel)?.focus({ preventScroll:true }); }
async function presStatus(tipo){
  const local = tipo === 'find_me_at' ? ($('#fma-local')?.value || LOCAIS_STATUS[0]) : null;
  const { error } = await sb.from('status_membro').upsert({ registro:pesEu(), tipo, local, definido_em:new Date().toISOString() }, { onConflict:'registro' });
  if (error) return toast('O aviso não foi salvo. Tente de novo.', true);
  await presRefoco(tipo === 'find_me_at' ? '#fma-local' : '#pres-meu .n-recorte [aria-pressed="true"]');
}
async function presLimpar(){
  const { error } = await sb.from('status_membro').delete().eq('registro', pesEu());
  if (error) return toast('O aviso não saiu. Tente de novo.', true);
  await presRefoco('#pres-meu .n-recorte [aria-pressed="true"]');
}
const presMenu = bt => NRO.menu(bt, Object.entries(TIPOS_INTERVALO).map(([k, t]) => ({ texto:t.l, icone:t.ic, fazer:() => presIntervalo(k) })), { rotulo:'Que intervalo marcar' });
function presIntervalo(tipo){
  const t = TIPOS_INTERVALO[tipo], a = new Date(), ini = Math.floor((a.getHours() * 60 + a.getMinutes()) / 15) * 15;
  pesForma({ titulo:t.l, guia:tipo === 'ausente' ? 'Ocupa o horário na disponibilidade da agenda.' : '', botao:'Marcar',
    corpoHtml:`<div class="pes-campos"><div class="todo">${UI.campo({ id:'iv-dia', rotulo:'Dia', tipo:'date', valor:hojeISO() })}</div><div>${UI.campo({ id:'iv-h1', rotulo:'Das', tipo:'time', valor:minHHMM(ini), extra:{ step:900 } })}</div><div>${UI.campo({ id:'iv-h2', rotulo:'Às', tipo:'time', valor:minHHMM(Math.min(ini + 120, 23 * 60 + 45)), extra:{ step:900 } })}</div></div>${UI.campo({ id:'iv-obs', rotulo:'Observação', opcional:true, ajuda:'Só você lê.', extra:{ maxlength:120 } })}`,
    enviar:(f, bt) => presSalvarIntervalo(tipo, f, bt) });
}
async function presSalvarIntervalo(tipo, f, bt){
  const v = id => f.querySelector(id).value, d = v('#iv-dia'), h1 = v('#iv-h1'), h2 = v('#iv-h2');
  if (!d){ UI.erroNoCampo('iv-dia', 'Escolha o dia.'); return false; }
  if (!h1 || !h2 || h2 <= h1){ UI.erroNoCampo('iv-h2', 'O fim precisa ser depois do início.'); return false; }
  const { data, error } = await NRO.ocupado(bt, () => sb.rpc('agenda_ausencia_salvar', { p:{ tipo, inicio:dataHora(d, hhmmMin(h1)).toISOString(), fim:dataHora(d, hhmmMin(h2)).toISOString(), dia_inteiro:false, observacao:v('#iv-obs').trim() } }));
  if (error || data?.status !== 'ok'){ UI.erroNoCampo('iv-dia', motivoRPC(data, error, 'Não foi possível salvar.')); return false; }
  toast('Intervalo marcado.'); pagePresenca();
}
async function presRemover(id, bt){
  const { error } = await NRO.ocupado(bt, () => sb.from('agenda_ausencias').delete().eq('id', id));
  if (error) return toast('O intervalo não saiu. Tente de novo.', true);
  toast('Intervalo retirado.'); pagePresenca();
}

/* ---------- o local do check-in pela folha (admin, 2.19.2) ----------
   O celular manda a posição, o banco confere a distância (descontando a
   imprecisão do GPS, até 100 m) e não guarda as coordenadas. */
async function presLocal(){
  const el = $('#pres-local-corpo'); if (!el) return;
  const { data, error } = await sb.rpc('checkin_local_ler');
  if (error || data?.status !== 'ok'){ el.innerHTML = `<p class="pes-nada">${error && /checkin_local_ler/.test(error.message) ? 'Falta aplicar a migração db/2.19.2_checkin_local.sql.' : esc(motivoRPC(data, error, 'Não foi possível ler o local.'))}</p>`; return; }
  presenca.local = data;
  if (!data.configurado){ el.innerHTML = `<p class="pes-nada">Sem local configurado: a folha vale de qualquer lugar.</p><div class="n-acoes"><button type="button" class="btn ghost mini" onclick="presEditarLocal()">Configurar</button></div>`; return; }
  el.innerHTML = `<div class="pres-local">${UI.estado(data.ativo ? 'aprovado' : 'cancelado', data.ativo ? 'Conferência ligada' : 'Conferência desligada')}
    <p>${data.ativo ? `Vale até ${data.raio_m} m do ponto ${Number(data.latitude).toFixed(5)}, ${Number(data.longitude).toFixed(5)}. Recusa quando o GPS erra mais de ${data.precisao_max_m} m.` : 'A folha vale de qualquer lugar.'}</p>
    <p class="n-ajuda">Última mudança${data.atualizado_por ? ' por ' + esc(data.atualizado_por) : ''} em ${fmtD(String(data.atualizado_em).slice(0, 10))}.</p>
    <div class="n-acoes"><button type="button" class="btn ghost mini" onclick="presEditarLocal()">Ajustar</button></div></div>`;
}
function presEditarLocal(){
  const d = presenca.local || {};
  pesForma({ titulo:'Onde o check-in vale', guia:'No Google Maps, toque e segure no ponto e copie os dois números.', botao:'Salvar',
    corpoHtml:`<label class="check pes-check"><input type="checkbox" id="lc-ativo" ${d.ativo !== false ? 'checked' : ''}><span><b>Conferir a posição no check-in pela folha</b><small>O portal confere a distância e não guarda as coordenadas de ninguém.</small></span></label>
      <div class="pes-campos"><div>${UI.campo({ id:'lc-lat', rotulo:'Latitude', valor:d.latitude ?? '', extra:{ inputmode:'decimal' } })}</div><div>${UI.campo({ id:'lc-lon', rotulo:'Longitude', valor:d.longitude ?? '', extra:{ inputmode:'decimal' } })}</div></div>
      <button class="btn ghost mini pres-aqui" type="button" id="lc-aqui" onclick="presLocalAqui()">${UI.ic('local')}Usar a minha posição agora</button>
      <div class="pes-campos"><div>${UI.campo({ id:'lc-raio', rotulo:'Raio, em metros', tipo:'number', valor:d.raio_m ?? 150 })}</div><div>${UI.campo({ id:'lc-prec', rotulo:'Erro máximo do GPS, em metros', tipo:'number', valor:d.precisao_max_m ?? 200 })}</div></div><p class="err-msg" id="lc-erro" role="alert"></p>`,
    enviar:(f, bt) => presSalvarLocal(bt) }).querySelector('.n-acoes .btn:last-child').id = 'lc-ok';
}
async function presLocalAqui(){
  const b = $('#lc-aqui'), er = $('#lc-erro'); er.textContent = '';
  await NRO.ocupado(b, async () => {
    try {
      const p = await posicaoAtual();
      $('#lc-lat').value = p.coords.latitude.toFixed(6); $('#lc-lon').value = p.coords.longitude.toFixed(6);
      if (p.coords.accuracy > 50) er.textContent = `Erro de ${Math.round(p.coords.accuracy)} m nesta medida: confira o ponto antes de salvar.`;
    } catch(_){ er.textContent = 'Não foi possível pegar a posição. Libere a localização no navegador ou digite os números.'; }
  });
}
async function presSalvarLocal(bt){
  const num = id => Number(String($(id).value).replace(',', '.').trim()), nao = t => { $('#lc-erro').textContent = t; return false; };
  const lat = num('#lc-lat'), lon = num('#lc-lon'), raio = Math.round(num('#lc-raio')), prec = Math.round(num('#lc-prec'));
  if (!$('#lc-lat').value.trim() || !$('#lc-lon').value.trim() || !isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return nao('Informe a latitude e a longitude em graus (por exemplo, -19,8705).');
  if (!(raio >= 20 && raio <= 5000)) return nao('O raio vai de 20 a 5000 m.');
  if (!(prec >= 20 && prec <= 2000)) return nao('O erro máximo do GPS vai de 20 a 2000 m.');
  const { data, error } = await NRO.ocupado(bt, () => sb.rpc('checkin_local_salvar', { p_ativo:$('#lc-ativo').checked, p_lat:lat, p_lon:lon, p_raio:raio, p_precisao_max:prec }));
  if (error || data?.status !== 'ok') return nao(motivoRPC(data, error, 'Não foi possível salvar.'));
  toast('Local do check-in salvo.'); presLocal();
}

/* ---------- as folhas de check-in (gestão) ---------- */
async function presFolhas(){
  const el = $('#pres-folhas'); if (!el) return;
  const { data, error } = await sb.from('checkin_folhas').select('id,numero,rotulo,criada_em,criada_por,revogada_em,revogada_por,usos,ultimo_uso').order('criada_em', { ascending:false });
  if (error){ el.innerHTML = `<p class="pes-nada">${/checkin_folhas/.test(error.message) ? 'Falta aplicar a migração db/v29_presenca_e_inicio.sql.' : esc(error.message)}</p>`; return; }
  presenca.folhas = data || [];
  el.innerHTML = UI.lista(presenca.folhas.map(f => UI.item({ classe:`pres-folha${f.revogada_em ? ' off' : ''}`, iconeHtml:UI.quadro('qr', { tom:f.revogada_em ? 'neuron' : 'cortex' }), quebra:true, titulo:`${presFolhaCod(f)}, ${f.rotulo || 'sem lugar escrito'}`,
    detalhe:`Gerada em ${fmtD(f.criada_em.slice(0, 10))}${f.criada_por ? ' por ' + f.criada_por : ''}. ${f.usos} ${f.usos === 1 ? 'uso' : 'usos'}${f.ultimo_uso ? ', o último em ' + fmtD(f.ultimo_uso.slice(0, 10)) : ''}.`,
    fimHtml:f.revogada_em ? UI.estado('cancelado', `Revogada em ${fmtD(f.revogada_em.slice(0, 10))}`, { fraco:true }) : state.perfil?.papel === 'admin' ? `<button type="button" class="btn ghost mini perigo" onclick="presRevogar('${esc(f.id)}')">Revogar</button>` : UI.estado('aprovado', 'Vale') })), '<p class="pes-nada">Nenhuma folha gerada.</p>');
}
async function presNovaFolha(){
  const ativa = (presenca.folhas || []).find(f => !f.revogada_em);
  if (ativa && !await NRO.perguntar({ titulo:'Gerar uma folha nova?', texto:`A folha ${presFolhaCod(ativa)} deixa de valer: o QR dela passa a ser recusado no check-in.`, botao:'Gerar nova' })) return;
  pesForma({ titulo:'Gerar folha de check-in', guia:'O PDF baixa agora e não pode ser baixado de novo.', botao:'Gerar e baixar', corpoHtml:UI.campo({ id:'fl-rot', rotulo:'Onde a folha vai ficar', exemplo:'Porta do LABBIO', extra:{ maxlength:80 } }),
    enviar:async (f, bt) => {
      const rotulo = f.querySelector('#fl-rot').value.trim();
      return NRO.ocupado(bt, async () => {
        const { data, error } = await sb.rpc('checkin_folha_criar', { p_rotulo:rotulo });
        if (error || data?.status !== 'ok'){ UI.erroNoCampo('fl-rot', motivoRPC(data, error, 'Não foi possível gerar a folha.')); return false; }
        await presPdf({ ...data, rotulo:rotulo || data.rotulo }); presFolhas();
      });
    } }).querySelector('.n-acoes .btn:last-child').id = 'fl-ok';
  $('#fl-rot')?.focus();
}
async function presPdf(f){
  try {
    await precisaDocNRO();
    DocNRO.baixar(DocNRO.folhaCheckin({ ...f, url:location.origin + location.pathname }));
    toast(`Folha ${presFolhaCod(f)} baixada.`);
  } catch(e){ falha(e, 'Não foi possível gerar o PDF da folha (gere outra folha)'); }
}
async function presRevogar(id){
  const f = (presenca.folhas || []).find(x => x.id === id);
  if (!await NRO.perguntar({ titulo:`Revogar a folha ${presFolhaCod(f)}?`, texto:'O QR dela deixa de registrar presença.', botao:'Revogar', perigo:true })) return;
  const { data, error } = await sb.rpc('checkin_folha_revogar', { p_id:id });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível revogar'), true);
  toast('Folha revogada.'); presFolhas();
}
