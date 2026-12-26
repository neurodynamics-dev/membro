/* ============================================================
   CHECK-IN pelo QR da entrada
   O quiosque aponta para membro.neurodynamics.dev/?t=<token>.
   Se ninguém estiver logado, o portal guarda o token, pede o
   login e registra logo depois.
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
  const folha = /^F-/.test(token || '');
  let pos = null;
  if (folha){
    /* 2.19.2: a folha só vale no LABBIO. A posição vai para o banco, que confere e não a guarda. */
    telaCheckin(`<div class="carregando"><span class="spin"></span> Conferindo onde você está…</div>
      <div class="ck-info" style="margin-top:14px">Usamos a sua posição só para saber se você está no LABBIO. Ela não fica guardada.</div>`);
    try { pos = await posicaoAtual(); }
    catch(e){
      const por = { 1:['Libere a localização', 'O check-in pela folha precisa saber se você está no LABBIO. Libere a localização deste site no navegador (o cadeado ao lado do endereço) e tente de novo.'],
        2:['Sem sinal de localização', 'Não conseguimos achar a sua posição. Ligue o GPS do celular, vá para perto de uma janela e tente de novo.'],
        3:['A localização demorou', 'O celular não respondeu a tempo. Ligue o GPS, vá para perto de uma janela e tente de novo.'],
        0:['Localização indisponível', 'Este navegador não consegue informar a posição. Use o QR da tela da entrada ou outro navegador.'] }[e?.code ?? 0] || ['Sem sinal de localização', 'Não conseguimos achar a sua posição. Tente de novo.'];
      tela('warn', pinI, por[0], esc(por[1]), outra + volta.replace('margin-top:24px', 'margin-top:12px'));
      return;
    }
  } else telaCheckin('<div class="carregando"><span class="spin"></span> Registrando…</div>');
  const { data, error } = folha
    ? await sb.rpc('registrar_checkin_folha', { p_token: token.slice(2), p_lat: pos.coords.latitude, p_lon: pos.coords.longitude, p_precisao: pos.coords.accuracy })
    : await sb.rpc('registrar_checkin', { p_token: token });
  if (error){ tela('warn', wI, 'Algo falhou', esc(error.message)); return; }
  if (data?.status === 'ok'){
    const mes = new Date().toLocaleDateString('pt-BR',{month:'long'});
    tela('', okI, `Bem-vindo, ${esc(primeiroNome(data.nome))}!`,
      `Check-in registrado no LABBIO.<br><b>${data.visitas_mes}ª visita</b> em ${mes}.<br>` +
      (data.anterior ? `Último check-in: ${esc(data.anterior)}.` : 'Primeira visita do mês.'));
  } else if (data?.status === 'repetido'){
    tela('', okI, 'Check-in já registrado', `Seu check-in já foi registrado há pouco, ${esc(primeiroNome(data.nome))}.`);
  } else if (data?.status === 'token_expirado'){
    tela('warn', wI, 'QR expirado', 'Leia de novo o QR da tela da entrada.');
  } else if (data?.status === 'folha_invalida'){
    tela('warn', wI, 'Folha sem validade', 'Esta folha de check-in foi revogada. Use o QR da tela da entrada.');
  } else if (data?.status === 'fora_do_local'){
    const d = data.distancia_m >= 1000 ? (data.distancia_m / 1000).toFixed(1).replace('.', ',') + ' km' : data.distancia_m + ' m';
    tela('warn', pinI, 'Você não está no LABBIO', `Pelo GPS, você está a cerca de <b>${d}</b> do laboratório, e o check-in vale até ${data.raio_m} m. Chegue ao LABBIO e tente de novo.`, outra + volta.replace('margin-top:24px', 'margin-top:12px'));
  } else if (data?.status === 'localizacao_imprecisa'){
    tela('warn', pinI, 'O sinal está fraco', `O GPS informou uma margem de erro maior que ${data.precisao_max_m} m. Ligue a localização precisa, vá para perto de uma janela e tente de novo.`, outra + volta.replace('margin-top:24px', 'margin-top:12px'));
  } else if (data?.status === 'sem_localizacao'){
    tela('warn', pinI, 'Falta a localização', 'O check-in pela folha precisa da sua posição. Libere a localização e tente de novo.', outra + volta.replace('margin-top:24px', 'margin-top:12px'));
  } else if (data?.status === 'sem_vinculo'){
    tela('warn', wI, 'Conta sem vínculo',
      'Sua conta ainda não está associada a um registro de membro. Fale com o Depto. de Pessoal.');
  } else {
    tela('warn', wI, 'Sessão inválida', 'Entre novamente e escaneie outra vez.');
  }
}
async function sairDoCheckin(){
  const el = $('#v-checkin'); if (el) el.hidden = true;
  history.replaceState(null, '', location.pathname + '#/pessoas/presenca');
  // O check-in pode ter acontecido antes do portal abrir (o QR entra
  // direto na URL): nesse caso é aqui que ele abre.
  if (!state.perfil){ await abrirPortal(); return; }
  mostrarCasca(true);
  render(route());
}

