/* ============================================================
   NOTIFICAÇÕES
   ============================================================ */
async function carregarNotificacoes(){
  if (!state.perfil?.registro) return;
  const { data, error } = await sb.from('notificacoes').select('*')
    .order('criado_em', { ascending:false }).limit(30);
  if (error) return;                       /* sem a 15.0 aplicada, o sino some */
  state.notifs = data || [];
  const novas = state.notifs.filter(n => !n.lida).length;
  /* dois sinos: o do menu lateral e o da barra de topo do celular */
  ['#sino', '#sino-m'].forEach(s => { const e = $(s); if (e) e.hidden = false; });
  ['#sino-n', '#sino-m-n'].forEach(s => { const b = $(s); if (!b) return;
    b.hidden = !novas; b.textContent = novas > 9 ? '9+' : novas; });
  /* no SOMA instalado na tela inicial, o número vai também no ícone */
  try { if (navigator.setAppBadge) (novas ? navigator.setAppBadge(novas) : navigator.clearAppBadge()).catch(() => {}); } catch(e){}
}
function abrirSino(e){
  e?.stopPropagation();
  const p = $('#sino-painel');
  if (!p.hidden){ p.hidden = true; return; }
  desenharSino();
  p.hidden = false;
}
function desenharSino(){
  const ns = state.notifs || [];
  $('#sn-lista').innerHTML = ns.length ? ns.map(n => `<div class="sn-linha">
    <button class="sn-item ${n.lida?'':'nova'}" onclick="irNotificacao(${n.id}, '${esc(n.href||'')}')">
      <span class="tt">${esc(String(n.titulo || '').replace(/\s—\s/g, ': '))}</span>
      ${n.corpo ? `<span class="cp">${esc(n.corpo)}</span>` : ''}
      <span class="qd">${fmtQuando(n.criado_em)}</span></button>
    <button class="sn-x" onclick="apagarNotificacao(${n.id}, event)" aria-label="Apagar este aviso" title="Apagar">×</button></div>`).join('')
    : '<div class="sn-vazio">Nada por aqui. Você é avisado quando uma atividade sua anda, vence ou é sinalizada, quando um arquivo espera a sua revisão, quando um treinamento obrigatório chega para você, quando um evento espera a sua aprovação (ou a sua declaração de participação fica pronta) e quando uma senha do cofre que você mantém precisa ser trocada.</div>';
  const lidas = ns.filter(n => n.lida).length;
  const bl = $('#sn-limpar'); if (bl) bl.hidden = !lidas;
  const bm = $('#sn-lidas'); if (bm) bm.hidden = !ns.some(n => !n.lida);
}
/* Apagar é da própria pessoa, e só dos seus (notificacoes_limpar, 32.0).
   O sino guarda os 30 mais novos; apagando, os de trás aparecem. */
async function apagarNotificacao(id, ev){
  ev?.stopPropagation();
  const { error } = await sb.rpc('notificacoes_limpar', { p_ids: [id] });
  if (error) return toast(/notificacoes_limpar/.test(error.message || '')
    ? 'Falta aplicar a migração db/v32_fila_e_notificacoes.sql.' : 'Não foi possível apagar: ' + error.message, true);
  state.notifs = (state.notifs || []).filter(n => n.id !== id);
  await carregarNotificacoes();
  if (!$('#sino-painel').hidden) desenharSino();
}
async function limparLidas(){
  const { data, error } = await sb.rpc('notificacoes_limpar');
  if (error) return toast(/notificacoes_limpar/.test(error.message || '')
    ? 'Falta aplicar a migração db/v32_fila_e_notificacoes.sql.' : 'Não foi possível limpar: ' + error.message, true);
  await carregarNotificacoes();
  desenharSino();
  toast(data ? `${data} ${data === 1 ? 'aviso lido saiu' : 'avisos lidos saíram'} do sino.` : 'Nenhum aviso lido para limpar.');
}
function fecharSino(){ const p = $('#sino-painel'); if (p) p.hidden = true; }
document.addEventListener('click', e => {
  if (!$('#sino-painel')?.hidden && !e.target.closest('#sino-painel') && !e.target.closest('.sino-bt')) fecharSino();
});
async function irNotificacao(id, href){
  fecharSino();
  await sb.rpc('notificacoes_marcar_lidas', { p_ids: [id] });
  await carregarNotificacoes();
  if (href) location.hash = href.replace(/^#/,'');
}
/* ============================================================
   PREFERÊNCIAS DE AVISOS (2.18.0)
   O sino recebe tudo. Fora dele, cada categoria de aviso tem o seu
   push (liga ou desliga, só na hora) e o seu e-mail (desligado,
   instantâneo, resumo diário, resumo semanal). Sem escolha, vale o
   padrão: push ligado e resumo semanal. Quem decide é o banco
   (notificacao_canais); a tela lê e grava pelas duas funções.
   Convites de evento e pílulas não são configuráveis: saem sempre
   por e-mail, na hora, por filas próprias.
   ============================================================ */
const FREQ_EMAIL = [
  ['nunca', 'Desligado'], ['instantaneo', 'Instantâneo'], ['diario', 'Resumo diário'], ['semanal', 'Resumo semanal']
];

function canaisNotifHTML(cats){
  return `<table class="tabela pn-tabela"><thead><tr><th>Tipo</th><th class="pn-c">Push</th><th>E-mail</th></tr></thead>
    <tbody>${cats.map(c => `<tr data-cat="${esc(c.chave)}">
      <td>${esc(c.nome)}</td>
      <td class="pn-c"><input type="checkbox" class="pn-pu" ${c.push ? 'checked' : ''} aria-label="Push: ${esc(c.nome)}"></td>
      <td><select class="pn-em" aria-label="E-mail: ${esc(c.nome)}">
        ${FREQ_EMAIL.map(([k, t]) => `<option value="${k}" ${k === c.email ? 'selected' : ''}>${t}</option>`).join('')}
      </select></td></tr>`).join('')}</tbody></table>`;
}

async function modalPreferenciaNotif(){
  fecharSino();
  abreModal(`<h3>Avisos</h3>
    <div class="pn-sec">Neste aparelho</div>
    <div id="pn-push" class="pn-push"><div class="carregando" style="padding:6px 0"><span class="spin"></span></div></div>
    <div class="pn-sec">Por tipo de aviso</div>
    <div id="pn-canais"><div class="carregando" style="padding:6px 0"><span class="spin"></span></div></div>
    <p class="small muted pn-nota">Convites de eventos e pílulas de conhecimento chegam sempre por e-mail, na hora.
      ${dica('O sino do portal recebe todos os avisos, qualquer que seja a escolha. O push vale para os aparelhos ativados acima. Resumo diário: às 8h. Resumo semanal: segunda-feira, às 8h. Destino: e-mail NRO ou, na falta dele, o pessoal.')}</p>
    <div id="pn-teste" class="pn-teste"></div>
    <div class="acts" style="justify-content:space-between">
      <button class="btn ghost" id="pn-tbtn" onclick="testarEmail()">Enviar um e-mail de teste</button>
      <span><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" id="pn-btn" onclick="salvarPreferenciaNotif()" disabled>Salvar</button></span></div>`,
    null, true);
  desenharPush();
  let r = null;
  try{
    const { data, error } = await sb.rpc('notificacao_canais_meus');
    if (!error) r = data;
  }catch(e){ /* sem a 2.18.0: a tela diz que não carregou */ }
  const cx = $('#pn-canais');
  if (!cx) return;
  if (r?.status === 'sem_registro'){ cx.innerHTML = `<p class="small muted">${MOTIVO_RPC.sem_registro}</p>`; return; }
  if (r?.status !== 'ok' || !Array.isArray(r.categorias)){
    cx.innerHTML = '<p class="small muted">Não foi possível carregar as preferências.</p>'; return;
  }
  cx.innerHTML = canaisNotifHTML(r.categorias);
  const b = $('#pn-btn'); if (b) b.disabled = false;
}

/* ============================================================
   O TESTE DE ENVIO
   Fecha o ciclo inteiro num clique: cria um aviso para mim, manda
   a função rodar agora e conta o que aconteceu em cada etapa.

   Sem isto, conferir se o e-mail funciona dependia de alguém
   atribuir uma atividade a você e do agendamento acordar — e, se
   não chegasse nada, não dava para saber qual das seis coisas
   falhou: vínculo, endereço, função, segredo, SMTP ou caixa de
   spam. Cada uma delas tem um recado próprio aqui.
   ============================================================ */
/* Por que não basta olhar a mensagem do erro: o supabase-js devolve
   "Failed to send a request to the Edge Function" tanto para função que
   não existe quanto para função que existe mas não autorizou a origem
   (CORS) — e "Edge Function returned a non-2xx status code" para
   qualquer resposta de erro, escondendo o motivo real.

   Quem sabe a diferença é a RESPOSTA, que vem em error.context. Ler
   dali é o que separa "falta publicar" de "publicada, mas com outro
   problema" — e foi exatamente essa confusão que mandou procurar
   defeito no lugar errado. */
async function motivoDaFuncao(e){
  const ctx  = e?.context;
  const http = typeof ctx?.status === 'number' ? ctx.status : null;

  if (http === 404) return `A função <code>notificar-email</code> não foi
    encontrada. Publique-a conforme o passo 5 do README, com esse nome exato.<br>
    <span class="small">O aviso fica guardado e é enviado quando a função existir.</span>`;

  /* desde a 32.0 a própria função confere quem chama e diz o motivo no
     corpo (nao_autorizado + detalhe); o 401 do painel só aparece com a
     verificação de JWT ligada e uma sessão que ele não reconhece */
  if (http === 401 || http === 403){
    let corpo = null;
    try { corpo = await ctx.clone().json(); } catch(_) { /* o 401 do painel não é JSON */ }
    return `A função recusou a autenticação (${http}${corpo?.detalhe ? `: <code>${esc(corpo.detalhe)}</code>` : ''}).
      Saia e entre no portal de novo.<br>
      <span class="small">Persistindo, republique a função com a versão atual e deixe desligada a verificação
      de JWT (Edge Functions › notificar-email › Details › Enforce JWT verification). A função confere sozinha
      quem chama.</span>`;
  }

  if (http){
    let corpo = null;
    try { corpo = await ctx.clone().json(); } catch(_) { /* nem toda resposta é JSON */ }
    if (corpo?.status) return `A função respondeu <code>${esc(corpo.status)}</code>`
      + (corpo.detalhe ? `: ${esc(corpo.detalhe)}` : '.')
      + `<br><span class="small">Os detalhes ficam em Edge Functions ›
         notificar-email › Logs.</span>`;
    return `A função respondeu com erro ${http}. Veja Edge Functions ›
      notificar-email › Logs.`;
  }

  /* sem resposta nenhuma: o pedido não chegou a ser aceito */
  return `O navegador não conseguiu falar com a função. As duas causas são:
    ela não está publicada, <b>ou</b> está publicada numa versão sem a
    liberação de origem (CORS).<br>
    <span class="small">Confira em Edge Functions se <code>notificar-email</code>
    aparece como <b>Active</b>. Aparecendo, republique com a versão atual do
    arquivo, que já traz a liberação.</span>`;
}

async function testarEmail(){
  const b = $('#pn-tbtn'), cx = $('#pn-teste');
  const diz = (txt, classe) => { if (cx) cx.innerHTML =
    `<div class="aviso-box ${classe||''}" style="margin-top:14px">${txt}</div>`; };

  if (b){ b.disabled = true; b.textContent = 'Enviando…'; }
  try{
    /* 1. o aviso. Aqui já se descobre vínculo e endereço. */
    const { data: t, error: e1 } = await sb.rpc('notificacao_teste');
    if (e1) return diz(`Não consegui criar o aviso de teste: ${esc(e1.message)}<br>
      <span class="small">Se fala em função inexistente, falta aplicar a migração
      <code>db/v18_teste_email.sql</code>.</span>`, 'err');
    if (t?.status === 'sem_registro') return diz(MOTIVO_RPC.sem_registro, 'err');
    if (t?.status === 'sem_email')    return diz(
      `A sua ficha não tem e-mail. O Depto. de Pessoal preenche
       <b>E-mail NRO</b> ou <b>E-mail pessoal</b> em Equipe › a sua ficha.`, 'err');
    if (t?.status !== 'ok')           return diz('Não consegui criar o aviso de teste.', 'err');

    diz(`Aviso criado. Mandando sair para <b>${esc(t.email)}</b>…`);

    /* 2. a função de envio, agora — sem esperar o agendamento. */
    const { data: r, error: e2 } = await sb.functions.invoke('notificar-email', { body: { origem: 'teste' } });
    if (e2) return diz(await motivoDaFuncao(e2), 'err');
    /* outra passada da fila estava rodando e continuou rodando: o aviso
       de teste entra nela ou na próxima, em até um minuto */
    if (r?.status === 'ocupada') return diz(`A fila de envio está passando agora, e o seu teste entra nela.
      Confira a caixa de <b>${esc(t.email)}</b> em um minuto.`);

    /* 3. o que ela respondeu. */
    if (r?.status === 'smtp_nao_configurado') return diz(
      `A função está no ar, mas <b>ainda não sabe por onde enviar</b>.<br>
       ${r.detalhe ? esc(r.detalhe) : 'Faltam os segredos do provedor de e-mail.'}<br>
       <span class="small">Nada foi perdido: o aviso sai assim que o segredo
       for definido. O passo 4 do README diz onde.</span>`, 'err');
    if (r?.status === 'erro_no_lote') return diz(
      `A função não conseguiu ler a lista no banco. A migração
       <code>db/v16_pessoal.sql</code> foi aplicada?`, 'err');
    if (r?.status !== 'ok') return diz(
      `A função respondeu <code>${esc(r?.status || 'sem status')}</code>.`, 'err');
    /* a passada do agendamento pode ter levado o aviso antes desta, que
       então não encontra nada: o próprio aviso diz se o e-mail já saiu */
    let jaSaiu = false;
    if (!r.enviadas && t.id){
      const { data: n } = await sb.from('notificacoes').select('email_em').eq('id', t.id).maybeSingle();
      jaSaiu = !!n?.email_em;
    }
    if (!r.enviadas && !jaSaiu) return diz(
      `A função rodou mas não enviou nada (${r.falhas || 0} falha(s)).<br>
       ${r.detalhe
         ? `O provedor respondeu: <b>${esc(r.detalhe)}</b>`
         : 'Veja os registros em Edge Functions › notificar-email › Logs.'}
       ${r.de ? `<br><span class="small">Remetente: <b>${esc(r.de)}</b>. Se todos os envios falham, verifique o remetente.</span>` : ''}`, 'err');

    diz(`<b>Enviado.</b> Um e-mail acabou de sair para <b>${esc(t.email)}</b>.
      Se não chegar em um minuto, verifique a caixa de spam e o endereço.`);
  }catch(e){
    diz('Não foi possível testar: ' + esc(e?.message || e), 'err');
  }finally{
    const x = $('#pn-tbtn'); if (x){ x.disabled = false; x.textContent = 'Enviar um e-mail de teste'; }
  }
}

async function salvarPreferenciaNotif(){
  const canais = [...document.querySelectorAll('#pn-canais tr[data-cat]')].map(tr => ({
    categoria: tr.dataset.cat,
    push: tr.querySelector('.pn-pu').checked,
    email: tr.querySelector('.pn-em').value
  }));
  if (!canais.length) return;
  const b = $('#pn-btn'); if (b){ b.disabled = true; b.textContent = 'Salvando…'; }
  try{
    const { data, error } = await sb.rpc('notificacao_canais_salvar', { p: { canais } });
    if (error) throw error;
    if (data?.status !== 'ok') return toast(motivoRPC(data, null, 'Não foi possível salvar'), true);
    fechaModal();
    toast('Preferências salvas.');
  }catch(e){
    toast('Não foi possível salvar: ' + (e.message || e), true);
  }finally{
    const x = $('#pn-btn'); if (x){ x.disabled = false; x.textContent = 'Salvar'; }
  }
}

/* ============================================================
   AS NOTIFICAÇÕES NO APARELHO (Web Push, 32.0)
   O sino só avisa quem está com o portal aberto. Com o aparelho
   inscrito, o mesmo aviso chega como notificação do sistema, com o
   SOMA fechado: o navegador guarda a inscrição, o banco guarda o
   endereço dela (push_inscricoes) e a passada da fila empurra.
   Cada navegador se inscreve por si — é o aparelho que recebe, não a
   conta. No iPhone e no iPad, só o SOMA instalado na tela de início
   recebe (a Apple não entrega push a uma aba do Safari).
   ============================================================ */
const aparelhoPush = {
  suportado: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  sub: null, chave: null
};
const emApp = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch(e){ return false; } };
const ehIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function deb64u(t){
  let x = String(t || '').replace(/-/g, '+').replace(/_/g, '/'); while (x.length % 4) x += '=';
  return Uint8Array.from(atob(x), c => c.charCodeAt(0));
}
function nomeDoAparelho(){
  const ua = navigator.userAgent;
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const so = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return (emApp() ? 'SOMA instalado' : nav) + (so ? ' no ' + so : '');
}
/* o service worker é só o carteiro das notificações: não guarda nada em
   cache e não intercepta pedido nenhum (sw.js) */
function registrarSW(){
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  return navigator.serviceWorker.register('sw.js').catch(() => null);
}
/* tocar numa notificação com o SOMA já aberto: o carteiro pede a tela */
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
  const h = String(e.data?.ir || '');
  if (/^#\/[\w\-\/.%]*$/.test(h)) location.hash = h.replace(/^#/, '');
});
async function inscricaoAtual(){
  if (!aparelhoPush.suportado) return null;
  try { const reg = await navigator.serviceWorker.getRegistration(); aparelhoPush.sub = reg ? await reg.pushManager.getSubscription() : null; }
  catch(e){ aparelhoPush.sub = null; }
  return aparelhoPush.sub;
}
/* a chave pública nasce na primeira passada da fila. Se ainda não
   nasceu, a própria pessoa acorda a fila (a sessão dela passa) e pergunta
   de novo. */
async function chavePublicaPush(){
  if (aparelhoPush.chave) return aparelhoPush.chave;
  const ler = () => sb.rpc('push_chave_publica').then(r => r.error ? null : r.data, () => null);
  let k = await ler();
  if (!k){
    /* o par nasce na primeira passada da função; com outra passada
       rodando, é ela que gera, e a chave chega em instantes */
    await sb.functions.invoke('notificar-email', { body: { origem: 'portal' } }).catch(() => {});
    k = await ler();
    if (!k){ await new Promise(ok => setTimeout(ok, 3000)); k = await ler(); }
  }
  return (aparelhoPush.chave = k || null);
}
async function salvarInscricao(sub){
  const j = sub.toJSON();
  const { data, error } = await sb.rpc('push_inscrever', { p: { endpoint: j.endpoint,
    p256dh: j.keys?.p256dh, auth: j.keys?.auth, aparelho: nomeDoAparelho() } });
  if (error) throw error;
  if (data?.status !== 'ok') throw new Error(MOTIVO_RPC[data?.status] || 'inscrição recusada (' + (data?.status || '?') + ')');
}
async function estadoPush(){
  if (!state.perfil?.registro) return 'sem_registro';
  if (!aparelhoPush.suportado) return ehIOS() && !emApp() ? 'ios_instalar' : 'sem_suporte';
  if (Notification.permission === 'denied') return 'bloqueado';
  return (await inscricaoAtual()) ? 'ativo' : 'inativo';
}
async function desenharPush(){
  const el = $('#pn-push'); if (!el) return;
  const st = await estadoPush();
  const txt = {
    sem_registro: 'Conta sem vínculo com um registro de membro: os avisos chegam depois do vínculo.',
    sem_suporte: 'Este navegador não recebe notificações. No computador, use o Chrome, o Edge, o Firefox ou o Safari; no celular, o SOMA instalado na tela inicial.',
    ios_instalar: `No iPhone e no iPad, as notificações chegam pelo <b>SOMA instalado na tela de início</b>. No Safari: Compartilhar,
      Adicionar à Tela de Início. Abra o SOMA pelo ícone novo e ative aqui. <a href="tour#celular" style="text-decoration:underline">Passo a passo</a>`,
    bloqueado: 'As notificações do SOMA estão <b>bloqueadas</b> neste navegador. Libere nas permissões do site (o cadeado ao lado do endereço) e volte aqui.',
    inativo: 'Receba os avisos do sino como notificação deste aparelho, mesmo com o SOMA fechado.',
    ativo: '<b>Ativadas neste aparelho.</b> Os avisos do sino chegam aqui também. Ao sair da conta, este aparelho deixa de receber.'
  }[st];
  el.innerHTML = `<p>${txt}</p>
    ${st === 'inativo' ? '<div class="acts"><button class="btn solid mini" id="pn-ativar" onclick="ativarPush(this)">Ativar neste aparelho</button></div>' : ''}
    ${st === 'ativo' ? `<div class="acts"><button class="btn ghost mini" onclick="testarPush(this)">Enviar uma notificação de teste</button>
      <button class="btn ghost mini" onclick="desativarPush(this)">Desativar</button></div>` : ''}
    <div id="pn-aps"></div>`;
  if (st === 'sem_registro') return;
  const { data } = await sb.rpc('push_meus').then(r => r, () => ({}));
  const meu = aparelhoPush.sub?.endpoint ? aparelhoPush.sub.endpoint.slice(-12) : null;
  const outros = (Array.isArray(data) ? data : []).filter(a => a.endpoint_fim !== meu);
  const aps = $('#pn-aps');
  if (aps && outros.length) aps.innerHTML = `<div class="small muted" style="margin:10px 0 2px">Outros aparelhos que recebem</div>
    ${outros.map(a => `<div class="pn-ap"><span>${esc(a.aparelho || 'Aparelho')}<br><span class="small muted">desde ${fmtD(String(a.criado_em).slice(0, 10))}</span></span>
      <button class="btn ghost mini" onclick="removerAparelho('${esc(a.id)}')">Remover</button></div>`).join('')}`;
}
async function ativarPush(bt){
  if (bt){ bt.disabled = true; bt.textContent = 'Ativando…'; }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted'){ toast('Sem a permissão do navegador, as notificações não chegam.', true); return; }
    const reg = (await registrarSW()) || await navigator.serviceWorker.getRegistration();
    if (!reg) throw new Error('o service worker não registrou');
    await navigator.serviceWorker.ready;
    const chave = await chavePublicaPush();
    if (!chave) throw new Error('o servidor de notificações ainda não tem chave. Aplique a migração 32.0 e publique a função notificar-email');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deb64u(chave) });
    await salvarInscricao(sub);
    aparelhoPush.sub = sub;
    toast('Notificações ativadas neste aparelho.');
  } catch(e){
    falha(e, 'Não foi possível ativar');
  } finally {
    desenharPush();
  }
}
async function desativarPush(bt){
  if (bt) bt.disabled = true;
  try {
    const sub = await inscricaoAtual();
    if (sub){ await sb.rpc('push_cancelar', { p_endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
    aparelhoPush.sub = null;
    toast('Este aparelho deixou de receber as notificações.');
  } catch(e){ falha(e, 'Não foi possível desativar'); }
  desenharPush();
}
async function removerAparelho(id){
  const { error } = await sb.rpc('push_cancelar', { p_endpoint: null, p_id: id });
  if (error) return toast('Não foi possível remover: ' + error.message, true);
  toast('Aparelho removido.'); desenharPush();
}
async function testarPush(bt){
  if (bt){ bt.disabled = true; bt.textContent = 'Enviando…'; }
  try {
    const { data, error } = await sb.rpc('push_teste');
    if (error) throw error;
    if (data?.status === 'sem_inscricao') return toast('Nenhum aparelho inscrito. Ative neste aparelho primeiro.', true);
    if (data?.status !== 'ok') return toast(MOTIVO_RPC[data?.status] || 'Não foi possível testar.', true);
    const { data: r, error: e2 } = await sb.functions.invoke('notificar-email', { body: { origem: 'teste' } });
    if (e2) return toast('A notificação ficou na fila: a função de envio não respondeu agora.', true);
    /* a passada do agendamento pode ter levado o aviso antes desta */
    let jaFoi = false;
    if (!(r?.push > 0) && r?.status !== 'ocupada' && data.id){
      const { data: n } = await sb.from('notificacoes').select('push_em').eq('id', data.id).maybeSingle();
      jaFoi = !!n?.push_em;
    }
    toast((typeof r?.push === 'number' && r.push > 0) || jaFoi ? 'Notificação enviada. Ela aparece em alguns segundos.'
      : r?.status === 'ocupada' ? 'A fila está passando agora: a notificação sai nela, em instantes.'
      : r?.push_detalhe ? 'O serviço de notificação recusou: ' + r.push_detalhe : 'Notificação na fila: ela sai na próxima passada.');
  } catch(e){ falha(e, 'Não foi possível testar'); }
  finally { const x = bt; if (x){ x.disabled = false; x.textContent = 'Enviar uma notificação de teste'; } }
}
/* a cada entrada no SOMA, a inscrição deste aparelho (se houver) se
   confirma no banco: a conta pode ter mudado, e o navegador pode ter
   trocado o endereço. Com a chave do servidor trocada, inscreve de novo. */
async function sincronizarPush(){
  if (!aparelhoPush.suportado || !state.perfil?.registro) return;
  try {
    if (Notification.permission !== 'granted') return;
    const sub = await inscricaoAtual(); if (!sub) return;
    const chave = await chavePublicaPush();
    const atual = sub.options?.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
    if (chave && atual && atual.join() !== deb64u(chave).join()){
      await sub.unsubscribe();
      const reg = await navigator.serviceWorker.ready;
      aparelhoPush.sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deb64u(chave) });
      return salvarInscricao(aparelhoPush.sub);
    }
    await salvarInscricao(sub);
  } catch(e){ /* na próxima entrada, de novo */ }
}

/* ============================================================
   O EMPURRÃO DA FILA (32.0)
   A fila de envio anda sozinha pelo agendamento do banco. Se ele não
   estiver chegando, o portal aberto dá o empurrão: fila_empurrar diz
   "sim" a um só, para a equipe inteira, a cada dois minutos — e só
   quando a fila está parada. Quem recebe o "sim" chama a função com a
   própria sessão, que é o que o teste de e-mail fazia.
   ============================================================ */
async function empurrarFila(){
  if (!state.perfil?.registro || document.hidden) return;
  const r = await sb.rpc('fila_empurrar').then(x => x, () => ({}));
  if (r?.error || r?.data !== true) return;
  sb.functions.invoke('notificar-email', { body: { origem: 'portal' } }).catch(() => {});
}

async function marcarTudoLido(){
  await sb.rpc('notificacoes_marcar_lidas', { p_ids: null });
  await carregarNotificacoes(); fecharSino();
}
function fmtQuando(iso){
  const d = new Date(iso), min = Math.floor((Date.now() - d) / 60000);
  if (min < 1)  return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.floor(min/60)} h`;
  if (min < 2880) return 'ontem';
  return fmtD(d.toISOString().slice(0,10));
}
/* O rastro do conector de IA (2.43.0): o que veio do Muse (ou outro
   assistente conectado em nome da pessoa) leva um "via Muse". */
function viaConector(r){
  return r && r.via_conector
    ? `<span class="via-conector" title="Feito pelo ${esc(r.via_conector)}, conectado à conta desta pessoa">via ${esc(r.via_conector)}</span>` : '';
}

