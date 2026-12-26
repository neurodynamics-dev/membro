/* ============================================================
   AVISOS: o que o portal inteiro usa.
   A lista se vê em #/caixa/avisos (mod-caixa) e as preferências, com o
   aparelho e o teste de envio, em #/conta/avisos (mod-conta). Aqui ficam
   os dados, a inscrição do aparelho e o empurrão da fila.
   ============================================================ */
async function carregarNotificacoes(){
  if (!state.perfil?.registro) return;
  /* a primeira leitura da sessão: o número da Caixa aparece em qualquer tela */
  if (state.caixaDe !== state.perfil.registro) caixaEmDia();
  const { data, error } = await sb.from('notificacoes').select('*')
    .order('criado_em', { ascending:false }).limit(100).then(r => r, e => ({ error:e || {} }));
  state.notifsErro = error || null;
  if (!error){ state.notifs = data || []; contar({ avisos: state.notifs.filter(n => !n.lida).length }); }
  if ($('#cx[data-sec="avisos"]') && typeof cxAvisos === 'function') cxAvisos();
}
function abrirSino(){ location.hash = '#/caixa/avisos'; }
const semLimpar = e => /notificacoes_limpar/.test(e?.message || '') ? 'Falta aplicar a migração db/v32_fila_e_notificacoes.sql.' : null;
/* Apagar é da própria pessoa, e só dos seus (notificacoes_limpar, 32.0). */
async function apagarNotificacao(id, ev){
  ev?.stopPropagation();
  const { error } = await sb.rpc('notificacoes_limpar', { p_ids: [id] });
  if (error) return toast(semLimpar(error) || 'Não foi possível apagar: ' + error.message, true);
  state.notifs = (state.notifs || []).filter(n => n.id !== id);
  await carregarNotificacoes();
}
async function limparLidas(){
  const { data, error } = await sb.rpc('notificacoes_limpar');
  if (error) return toast(semLimpar(error) || 'Não foi possível limpar: ' + error.message, true);
  await carregarNotificacoes();
  toast(data ? `${data} ${data === 1 ? 'aviso lido apagado' : 'avisos lidos apagados'}.` : 'Nenhum aviso lido para apagar.');
}
async function irNotificacao(id, href){
  /* marca aqui na hora, para o número não esperar a rede */
  const n = (state.notifs || []).find(x => x.id === id), nova = n && !n.lida;
  if (nova){ n.lida = true; contar({ avisos: state.notifs.filter(x => !x.lida).length }); }
  const marca = nova ? sb.rpc('notificacoes_marcar_lidas', { p_ids: [id] }).then(r => { if (r.error && n){ n.lida = false; carregarNotificacoes(); } }, () => {}) : null;
  if (href) location.hash = href.replace(/^#/,''); else { await marca; await carregarNotificacoes(); }
}
async function marcarTudoLido(){
  const { error } = await sb.rpc('notificacoes_marcar_lidas', { p_ids: null });
  if (error) return toast('Não foi possível marcar: ' + error.message, true);
  await carregarNotificacoes();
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

