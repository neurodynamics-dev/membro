/* ============================================================
   CHECK-IN pelo QR da entrada
   O quiosque aponta para membro.neurodynamics.dev/?t=<token>.
   Sem sessão, a entrada única devolve a pessoa a este mesmo
   endereço, e o check-in é registrado na volta.
   ============================================================ */
function telaCheckin(html){
  mostrarCasca(false);
  let el = $('#v-checkin');
  if (!el){ el = document.createElement('div'); el.id = 'v-checkin'; el.className = 'ck-wrap';
    document.body.appendChild(el); }
  el.hidden = false;
  el.innerHTML = html;
}
/* a posição do aparelho, para a folha (2.19.2): o banco confere se é o LABBIO.
   Recusa vira { code }: 1 negada, 2 sem sinal, 3 demorou, 0 o navegador não tem. */
function posicaoAtual(){
  return new Promise((ok, no) => {
    if (!navigator.geolocation) return no({ code:0 });
    navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy:true, timeout:15000, maximumAge:0 });
  });
}
let ckVolta = null;   // para onde o check-in devolve a pessoa; sem ele, a Presença
let ckToken = null;   // o token do check-in em andamento, para "Tentar de novo"
async function registrarCheckin(token){
  const okI = '<svg viewBox="0 0 24 24"><path d="M4.5 12.75l6 6 9-13.5"/></svg>';
  const wI  = '<svg viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M12 3l9 18H3l9-18z"/></svg>';
  const pinI = '<svg viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  const volta = '<button class="btn solid" style="margin-top:24px" onclick="sairDoCheckin()">Ir para o portal</button>';
  const outra = '<button class="btn ghost" style="margin-top:12px" onclick="registrarCheckin(ckToken)">Tentar de novo</button>';
  ckToken = token;
  const tela = (cls, ic, tit, txt, extra) => telaCheckin(
    `<div class="ck-circ ${cls}">${ic}</div><div class="ck-nome">${tit}</div>
     <div class="ck-info">${txt}</div>${extra || volta}`);
  /* a folha A4 (v29) traz "F-" antes do token dela, que não gira */
  const folha = /^F-/.test(token || ''), reuniao = /^R-/.test(token || '');
  let pos = null;
  /* 3.1.0: o QR da reunião geral. O banco diz se aquela reunião confere o local; só aí a posição é pedida. */
  const daReuniao = p => sb.rpc('reuniao_checkin', { p_token: token.slice(2), ...(p ? { p_lat: p.coords.latitude, p_lon: p.coords.longitude, p_precisao: p.coords.accuracy } : {}) });
  let resp = null;
  if (reuniao){ telaCheckin('<div class="carregando"><span class="spin"></span> Registrando…</div>'); resp = await daReuniao(); }
  if (folha || resp?.data?.status === 'sem_localizacao'){
    /* 2.19.2: a folha só vale no LABBIO. A posição vai para o banco, que confere e não a guarda. */
    telaCheckin(`<div class="carregando"><span class="spin"></span> Conferindo a localização…</div>
      <div class="ck-info" style="margin-top:14px">A sua posição só confirma a presença ${reuniao ? 'na reunião' : 'no LABBIO'} e não fica guardada.</div>`);
    try { pos = await posicaoAtual(); }
    catch(e){
      const por = { 1:['Localização bloqueada', 'Libere a localização deste site no navegador, no cadeado ao lado do endereço, e tente de novo.'],
        2:['Sem sinal de localização', 'Ligue o GPS do celular, vá para perto de uma janela e tente de novo.'],
        3:['Localização sem resposta', 'Ligue o GPS do celular, vá para perto de uma janela e tente de novo.'],
        0:['Localização indisponível', reuniao ? 'Use outro navegador ou peça a marcação ao Depto. de Pessoal.' : 'Use o QR da tela da entrada ou outro navegador.'] }[e?.code ?? 0] || ['Sem sinal de localização', 'Não foi possível obter a posição. Tente de novo.'];
      tela('warn', pinI, por[0], esc(por[1]), outra + volta.replace('margin-top:24px', 'margin-top:12px'));
      return;
    }
    if (reuniao) resp = await daReuniao(pos);
  } else if (!reuniao) telaCheckin('<div class="carregando"><span class="spin"></span> Registrando…</div>');
  const { data, error } = reuniao ? resp : folha
    ? await sb.rpc('registrar_checkin_folha', { p_token: token.slice(2), p_lat: pos.coords.latitude, p_lon: pos.coords.longitude, p_precisao: pos.coords.accuracy })
    : await sb.rpc('registrar_checkin', { p_token: token });
  if (error){ tela('warn', wI, 'Check-in não registrado', `Leia o QR de novo. Erro: ${esc(error.message)}`); return; }
  if (reuniao && ['ok', 'repetido', 'cedo', 'tarde', 'qr_invalido', 'fora_do_local'].includes(data?.status)){
    const [cls, ic, tit, txt] = { ok:['', okI, `Boas-vindas, ${esc(primeiroNome(data.nome))}`, `Presença registrada.<br><b>${esc(data.titulo)}</b>`], repetido:['', okI, 'Presença já registrada', esc(data.titulo)],
      cedo:['warn', wI, 'Check-in fechado', `Abre em ${esc(UI.quando(data.abre_em))}.`], tarde:['warn', wI, 'Check-in encerrado', 'Quem esteve na reunião solicita a marcação ao Depto. de Pessoal.'],
      qr_invalido:['warn', wI, 'QR inválido', 'Leia o QR da reunião de hoje.'], fora_do_local:['warn', pinI, 'Fora do local da reunião', `Distância de <b>${data.distancia_m >= 1000 ? (data.distancia_m / 1000).toFixed(1).replace('.', ',') + ' km' : data.distancia_m + ' m'}</b> pelo GPS, com limite de ${data.raio_m} m.`] }[data.status];
    ckVolta = '#/acompanhamento/reunioes';
    tela(cls, ic, tit, txt, data.status === 'fora_do_local' ? outra + volta.replace('margin-top:24px', 'margin-top:12px') : null); return;
  }
  if (data?.status === 'ok'){
    const mes = new Date().toLocaleDateString('pt-BR',{month:'long'});
    tela('', okI, `Boas-vindas, ${esc(primeiroNome(data.nome))}`,
      `Check-in registrado no LABBIO.<br><b>${data.visitas_mes}ª visita</b> em ${mes}.<br>` +
      (data.anterior ? `Último check-in: ${esc(data.anterior)}.` : 'Primeira visita do mês.'));
  } else if (data?.status === 'repetido'){
    tela('', okI, 'Check-in já registrado', `${esc(primeiroNome(data.nome))}, o registro anterior continua válido.`);
  } else if (data?.status === 'token_expirado'){
    tela('warn', wI, 'QR expirado', 'Leia de novo o QR da tela da entrada.');
  } else if (data?.status === 'folha_invalida'){
    tela('warn', wI, 'Folha revogada', 'Use o QR da tela da entrada.');
  } else if (data?.status === 'fora_do_local'){
    const d = data.distancia_m >= 1000 ? (data.distancia_m / 1000).toFixed(1).replace('.', ',') + ' km' : data.distancia_m + ' m';
    tela('warn', pinI, 'Fora do LABBIO', `Distância de <b>${d}</b> pelo GPS, com limite de ${data.raio_m} m. Tente de novo no LABBIO.`, outra + volta.replace('margin-top:24px', 'margin-top:12px'));
  } else if (data?.status === 'localizacao_imprecisa'){
    tela('warn', pinI, 'Sinal de localização fraco', `Margem de erro do GPS acima de ${data.precisao_max_m} m. Ligue a localização precisa, vá para perto de uma janela e tente de novo.`, outra + volta.replace('margin-top:24px', 'margin-top:12px'));
  } else if (data?.status === 'sem_localizacao'){
    tela('warn', pinI, 'Localização necessária', 'Libere a localização e tente de novo.', outra + volta.replace('margin-top:24px', 'margin-top:12px'));
  } else if (data?.status === 'sem_vinculo'){
    tela('warn', wI, 'Conta sem vínculo',
      'A conta não está vinculada a uma ficha. Fale com o Depto. de Pessoal.');
  } else {
    tela('warn', wI, 'Sessão inválida', 'Entre de novo e leia o QR outra vez.');
  }
}
async function sairDoCheckin(){
  const el = $('#v-checkin'); if (el) el.hidden = true;
  history.replaceState(null, '', location.pathname + (ckVolta || '#/pessoas/presenca')); ckVolta = null;
  // O check-in pode ter acontecido antes do portal abrir (o QR entra
  // direto na URL): nesse caso é aqui que ele abre.
  if (!state.perfil){ await abrirPortal(); return; }
  mostrarCasca(true);
  render(route());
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
