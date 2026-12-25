/* ---------------- autenticação ---------------- */
/* Os cinco modos da tela de entrada. Até a unificação, só o primeiro
   morava aqui: criar conta e recuperar senha eram do SOMA, e o portal
   mandava a pessoa para lá. Agora é tudo no mesmo lugar.

   URL_APP se deriva do endereço atual de propósito — é o que faz os
   links de confirmação e de redefinição continuarem certos quando o
   domínio mudar. O que precisa acompanhar a mudança é a lista de
   Redirect URLs no painel do Supabase. */
const URL_APP = () => location.origin + location.pathname.replace(/index\.html$/, '');
let recuperandoSenha = false;

function lgModo(m){
  ['login','signup','reset','novasenha','ok'].forEach(x => {
    const el = $('#lg-'+x); if (el) el.hidden = (x !== m);
  });
  document.querySelectorAll('.lg-err').forEach(e => e.textContent = '');
  const foco = {login:'#l-email', signup:'#su-email', reset:'#rs-email', novasenha:'#ns-senha'}[m];
  $(foco)?.focus();
}
function lgErro(id, msg){ $('#'+id).textContent = msg; }
function lgOk(titulo, txt){ $('#lgok-t').textContent = titulo; $('#lgok-p').textContent = txt; lgModo('ok'); }

async function criarConta(){
  const email = $('#su-email').value.trim().toLowerCase();
  const p1 = $('#su-senha').value, p2 = $('#su-senha2').value;
  if (!email || !p1) return lgErro('su-erro','Preencha e-mail e senha.');
  if (p1.length < 8) return lgErro('su-erro','A senha precisa ter pelo menos 8 caracteres.');
  if (p1 !== p2)     return lgErro('su-erro','As senhas não conferem.');
  $('#su-btn').disabled = true; lgErro('su-erro','');
  const { data, error } = await sb.auth.signUp({ email, password:p1, options:{ emailRedirectTo:URL_APP() } });
  $('#su-btn').disabled = false;
  const jaTem = 'Este e-mail já tem conta. Volte ao login ou use "Esqueci minha senha".';
  if (error) return lgErro('su-erro', /already|registered/i.test(error.message||'')
    ? jaTem : 'Não foi possível criar a conta: ' + (error.message || 'tente novamente.'));
  /* Com confirmação de e-mail ligada, o Supabase devolve um user sem
     identities quando o endereço já existia — é a proteção dele contra
     descobrir quem tem conta. Tratamos como "já tem". */
  if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0)
    return lgErro('su-erro', jaTem);
  if (data?.session) return;   /* projeto sem confirmação: o SIGNED_IN abre o portal */
  lgOk('Confira seu e-mail',
    `Enviamos um link de confirmação para ${email}. Depois de confirmar, volte aqui e entre.`);
}

async function pedirReset(){
  const email = $('#rs-email').value.trim().toLowerCase();
  if (!email) return lgErro('rs-erro','Informe o e-mail da conta.');
  $('#rs-btn').disabled = true; lgErro('rs-erro','');
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo:URL_APP() });
  $('#rs-btn').disabled = false;
  if (error) return lgErro('rs-erro','Não foi possível enviar agora: ' + (error.message || 'tente de novo em instantes.'));
  lgOk('Link enviado', `Se ${email} tiver conta, o link de redefinição chega em instantes `
    + '(confira o spam). Abra-o neste mesmo navegador para definir a nova senha.');
}

async function salvarNovaSenha(){
  const p1 = $('#ns-senha').value, p2 = $('#ns-senha2').value;
  if (p1.length < 8) return lgErro('ns-erro','A senha precisa ter pelo menos 8 caracteres.');
  if (p1 !== p2)     return lgErro('ns-erro','As senhas não conferem.');
  $('#ns-btn').disabled = true; lgErro('ns-erro','');
  const { error } = await sb.auth.updateUser({ password:p1 });
  $('#ns-btn').disabled = false;
  if (error) return lgErro('ns-erro','Não foi possível salvar: '
    + (error.message || 'peça um novo link em "Esqueci minha senha".'));
  recuperandoSenha = false;
  history.replaceState(null, '', location.pathname + location.search);
  toast('Senha atualizada.');
  $('#v-login').hidden = true;
  await abrirPortal();
}

/* ---------------- boot / sessão ---------------- */
/* O quiosque da entrada abre membro.neurodynamics.dev/?t=<token>.
   Se ninguém estiver logado, o portal guarda o token, pede o login
   e registra o check-in logo depois. */
let checkinPendente = new URLSearchParams(location.search).get('t');

async function boot(){
  /* o carteiro das notificações no aparelho, e a marca de "está instalado"
     que o tour lê para riscar o passo do celular */
  registrarSW();
  try { if (emApp()) localStorage.setItem('nd.instalado', 'true'); } catch(e){}
  /* o imagotipo só no login; o menu lateral usa o ícone e o nome em texto */
  const logo = $('#logo-login');
  if (logo){
    logo.onerror = () => { const s=document.createElement('span'); s.className='logotype'; s.textContent='NeuroDynamics'; logo.replaceWith(s); };
    logo.src = temaAtual()==='claro' ? LOGO_URL : LOGO_BRANCO_URL;
  }
  if (!sb){ $('#v-login').hidden=false;
    $('#l-erro').textContent='Não foi possível carregar a biblioteca do Supabase. Recarregue a página.'; return; }

  /* Link de redefinição: a pessoa chega autenticada, mas define a nova
     senha antes de o portal abrir. O endereço vem como
     #access_token=…&type=recovery — que não é rota, e por isso é lido
     antes do roteador. A biblioteca costuma consumir e limpar esse hash
     sozinha, então o evento PASSWORD_RECOVERY abaixo é a outra metade da
     checagem, não um luxo. */
  recuperandoSenha = location.hash.includes('type=recovery');
  sb.auth.onAuthStateChange((ev) => {
    if (ev === 'PASSWORD_RECOVERY'){
      recuperandoSenha = true;
      $('#v-login').hidden = false;
      lgModo('novasenha');
    }
  });
  if (recuperandoSenha){
    history.replaceState(null, '', location.pathname + location.search);
    $('#v-login').hidden = false;
    lgModo('novasenha');
    return;
  }

  const { data:{ session } } = await sb.auth.getSession();
  if (session){
    if (checkinPendente){ await registrarCheckin(checkinPendente); checkinPendente = null; return; }
    await abrirPortal();
  } else {
    $('#v-login').hidden = false;
    if (checkinPendente) $('#l-checkin').hidden = false;
  }
}
async function entrar(){
  $('#l-erro').textContent=''; $('#l-btn').disabled = true;
  const { error } = await sb.auth.signInWithPassword({
    email: $('#l-email').value.trim(), password: $('#l-senha').value });
  $('#l-btn').disabled = false;
  if (error){ $('#l-erro').textContent = 'E-mail ou senha incorretos. Se esqueceu a senha, use '
    + '"Esqueci minha senha" abaixo; se ainda não tem conta, crie a sua.'; return; }
  $('#v-login').hidden = true;
  if (checkinPendente){
    await abrirPortal();
    const t = checkinPendente; checkinPendente = null;
    await registrarCheckin(t);
    return;
  }
  await abrirPortal();
}
async function sair(){
  /* o aparelho deixa de receber os avisos desta conta: num computador de
     uso comum, a próxima pessoa não vê as notificações de quem saiu */
  try {
    const sub = await inscricaoAtual();
    if (sub){ await sb.rpc('push_cancelar', { p_endpoint: sub.endpoint }); await sub.unsubscribe(); }
  } catch(e){ /* sai do mesmo jeito */ }
  await sb.auth.signOut(); location.hash=''; location.reload();
}
document.addEventListener('keydown', e=>{
  /* Enter aciona o botão do modo visível, não sempre o de entrar */
  if (e.key==='Enter' && !$('#v-login').hidden){
    const modo = e.target?.closest?.('.lg-modo') || document.querySelector('.lg-modo:not([hidden])');
    const botao = modo?.querySelector('.lg-go');
    if (botao && !botao.disabled) botao.click();
  }
  if (e.key==='Escape'){ fechaModal(); fecharMenu(); fecharSino(); fecharPaleta(); }
  /* busca: "/" ou Ctrl/⌘ K, desde que não se esteja digitando em outro campo */
  if (!state.perfil || state.restrito) return;
  const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;
  if ((e.key === '/' && !digitando) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')){
    e.preventDefault(); abrirPaleta();
  }
});

/* Conta de membro Sob demanda (2.18.0), e Desligado ou Egresso num banco
   sem a 2.22.0: a sessão termina e o login diz por quê. */
async function acessoEncerrado(){
  try { await sb.auth.signOut(); } catch(e){ /* a tela sai do mesmo jeito */ }
  state.perfil = null;
  mostrarCasca(false);
  $('#v-login').hidden = false;
  lgOk('Acesso encerrado.', 'A conta está ligada a um membro sem vínculo ativo com a NRO.');
}
async function abrirPortal(){
  const { data:{ user } } = await sb.auth.getUser();
  /* conta de membro Sob demanda: o banco já nega tudo, e aqui só não se
     abre a casca; Desligado e Egresso abrem no modo restrito (2.22.0) */
  /* 2.19.1 (L2): conta de gestor do LABBIO é externa e só chama labbio_*;
     vai para o painel dela antes de qualquer outra chamada. Sem a
     migração, a chamada falha e o portal segue como sempre. */
  const lb = await sb.rpc('labbio_eu').then(r => r, () => ({}));
  if (['ok', 'convidado', 'revogado'].includes(lb.data?.status)){ location.replace('labbio/'); return; }
  const [ativa, papeis] = await Promise.all([sb.rpc('conta_ativa'), sb.rpc('papeis_atuais')]);
  if (ativa.data === false){
    /* 2.22.0: Desligado e Egresso entram no modo restrito. Sob demanda,
       ou sem a migração, o acesso termina como antes. */
    const r = await sb.rpc('inicio_restrito').then(x => x, () => ({}));
    return r.data?.status === 'ok' ? abrirModoRestrito(r.data) : acessoEncerrado();
  }
  const [p, m] = await Promise.all([
    sb.from('perfis').select('id,nome,email,papel,registro').eq('id', user.id).single(),
    sb.from('membros').select('registro,nome,cargo,departamento,status,grupos,gestor_registro,foto_url,email_nro,email_pessoal,telefone').order('nome')
  ]);
  if (p.error){ toast('Não foi possível carregar seu perfil: '+p.error.message, true); return; }
  state.perfil = p.data;
  /* sem a 2.18.0 no banco, a função não existe: vale o papel da conta */
  state.perfil.papeis = !papeis.error && Array.isArray(papeis.data) && papeis.data.length
    ? papeis.data : [...new Set([p.data.papel || 'leitura', 'leitura'])];
  state.membros = m.data || [];
  sb.from('itens_de_acesso').select('*').order('ordem')
    .then(r => { state.itensAcesso = (r.data||[]).filter(i=>i.ativo!==false); });
  carregarGrupoPapeis();
  const grupos = carregarGrupos();   /* os quadros de Atividades são os grupos da pessoa */
  carregarOKRsDoMenu();
  carregarFeedEditor();
  carregarProjetosEArquivos();
  state.studioPronto = Promise.all([grupos, carregarStudioConfig()]);
  carregarTreinamentoConfig();
  state.treMeusPronto = carregarTreinamentosMeus();
  /* Conta sem registro não comenta, não abre solicitação, não é atribuída
     a nada — e nenhuma dessas telas explica por quê. Dizer uma vez, no
     alto, evita a caça ao defeito que não existe. */
  if (!state.perfil.registro) mostrarAvisoSemVinculo();
  const eu = state.membros.find(x => x.registro === state.perfil.registro);
  montarCasca(PAPEIS[state.perfil.papeis[0]] || eu?.cargo || 'Membro');
  /* Administração é o único espaço que some por papel — os outros
     degradam. A barreira de verdade é a RLS do banco; isto aqui é só
     não oferecer porta fechada. É o menu que decide, ao se montar. */
  desenharMenu();
  mostrarCasca(true); $('#v-login').hidden = true;
  carregarNotificacoes();
  sincronizarPush();
  /* a fila de envio: se o agendamento do banco não estiver chegando, o
     portal aberto empurra (32.0) */
  setTimeout(empurrarFila, 6000);
  state.filaTimer ||= setInterval(empurrarFila, 150e3);
  await carregarObrigacoes();
  await render(route());
  if (state.obrigacao?.recadastro?.status === 'pendente')
    await carregarModulo('cadastro').then(() => recadastroPedir()).catch(() => {});
  reporteAvisarEntrada();
  state.reporteTimer ||= setInterval(reporteReavaliarCobranca, 5 * 60e3);
}
/* O nome e o papel no menu, a logo, o rodapé: o mesmo nos dois modos. */
function montarCasca(papel){
  const nome = state.perfil.nome || state.perfil.email;
  $('#u-nome').textContent = nome;
  $('#u-nome-voo').textContent = nome;
  $('#u-papel').textContent = papel;
  desenharMeuAvatar();
  const lf = $('#logo-ft');
  if (lf){   /* o handler de erro troca a <img> por um <span>: na segunda
                passada ela não existe mais, e ler .onerror de null derrubava
                o resto desta função — inclusive mostrar o cabeçalho */
    lf.onerror = () => { const sp=document.createElement('span'); sp.className='logotype';
      sp.textContent='NeuroDynamics'; lf.replaceWith(sp); };
    lf.src = temaAtual()==='claro' ? LOGO_URL : LOGO_BRANCO_URL;
  }
  $('#ft-ano').textContent = new Date().getFullYear();
  $('#ft-ver').textContent = 'SOMA ' + VERSAO;
  if (state.restrito) $('#ft-ver').removeAttribute('href');   /* as notas de versão são de quem está na equipe */
  /* o rodapé da casca (ds/casca.js): o sinal e os quatro endereços */
  if (window.NDCasca){
    const eco = $('#ft-eco'); if (eco) eco.outerHTML = NDCasca.ecossistema('soma', 'pt');
    NDCasca.ligar();
  }
  $('#ft-foto').hidden = !state.perfil.registro || !!state.restrito;
  if (GITHUB_CTA_URL){ $('#ft-cta').hidden = false; $('#ft-cta-a').href = GITHUB_CTA_URL; }
}
/* O modo restrito (2.22.0): a conta de quem saiu da equipe, Desligado
   ou Egresso. O banco continua sem deixar ler tabela nenhuma; o que esta
   conta vê vem de inicio_restrito() (quem é, os avisos, os links úteis),
   de agenda_itens() (o calendário da equipe) e de feed_lista() (o que
   está no site). O portal abre no início, com o vidro sobre o resto, e
   leva ao Aproveitamento de AACC e ao feed; as outras telas voltam ao
   início. Sem notificações, busca, push nem obrigações de entrada. */
const ROTAS_RESTRITAS = ['aproveitamento', 'feed'];
const rotaRestritaOk = rt => rt.r === 'home' || (rt.r === 'servicos' && ROTAS_RESTRITAS.includes(rt.sub));
async function abrirModoRestrito(d){
  const e = d.eu || {};
  state.restrito = { status: e.status, avisos: d.avisos || [], links: d.links || [] };
  state.perfil = { id:e.id, nome:e.nome, email:e.email, papel:'leitura', registro:e.registro, papeis:[] };
  state.membros = [{ registro:e.registro, nome:e.nome, status:e.status }];
  state.itensAcesso = []; state.grupos = []; state.grupoPapeis = [];
  montarCasca('Modo restrito');
  document.body.classList.add('modo-restrito');
  desenharMenu();
  mostrarCasca(true); $('#v-login').hidden = true;
  await render(route());
}
/* As obrigações da entrada (2.19.1): o recadastro semestral (que, em
   2026/2, inclui o termo de sigilo do LABBIO). Sem a 2.19.1 no banco, a
   função não existe e nada muda. */
async function carregarObrigacoes(){
  /* o termo é um serviço à parte: aparece no menu enquanto houver termo pedido */
  const ler = async f => { try { const { data, error } = await sb.rpc(f); return !error && data ? data : null; } catch (e){ return null; } };
  const [recadastro, termo, reporte] = await Promise.all([ler('recadastro_estado'), ler('termo_estado'),
    tenhoPapel('lideranca') ? ler('reporte_cobranca_estado') : null]);
  state.obrigacao = { recadastro, termo, reporte };
  desenharMenu();
}
/* Depois da dispensa única, a pendência leva direto ao recadastro — menos
   na sessão em que a pessoa acabou de dispensar. */
function obrigacaoBloqueia(){
  const r = state.obrigacao?.recadastro;
  let dispensado = false;
  try { dispensado = !!sessionStorage.getItem('nd.recadastro.depois.' + r?.campanha); } catch (e){}
  if (r?.bloqueia && !dispensado) return '#/servicos/recadastro';
  return state.obrigacao?.reporte?.status === 'obrigatoria' ? '#/servicos/reporte' : null;
}


/* A cobrança usa o estado do servidor, inclusive quando a aba volta do repouso. */
function reporteAvisarEntrada(){
  const r = state.obrigacao?.reporte;
  if (r?.status !== 'aviso' || document.querySelector('.rec-painel, #modal.open')) return;
  try { if (sessionStorage.getItem('nd.reporte.aviso.' + r.ciclo_id)) return; } catch (e){}
  abreModal(`<h3>Reporte semanal</h3><p>Hoje às 16h é a reunião da gerência. Seu reporte desta semana ainda não foi enviado.</p>
    <div class="acts"><button class="btn ghost" onclick="reporteAdiarAviso()">Agora não</button><button class="btn solid" onclick="fechaModal(); location.hash='#/servicos/reporte'">Abrir o reporte</button></div>`);
}
function reporteAdiarAviso(){
  const r = state.obrigacao?.reporte;
  if (r) try { sessionStorage.setItem('nd.reporte.aviso.' + r.ciclo_id, '1'); } catch (e){}
  fechaModal();
}
async function reporteReavaliarCobranca(){
  if (document.hidden || !state.perfil || !tenhoPapel('lideranca') || state.reporteConsultando) return;
  const perfil = state.perfil, obrigacao = state.obrigacao;
  state.reporteConsultando = true;
  try {
    const {data, error} = await sb.rpc('reporte_cobranca_estado');
    if (error || !data || !['nenhuma','aviso','obrigatoria'].includes(data.status)
        || state.perfil !== perfil || state.obrigacao !== obrigacao) return;
    const anterior = state.obrigacao?.reporte;
    state.obrigacao ||= {};
    state.obrigacao.reporte = data;
    if (data.status === 'obrigatoria' && (anterior?.status !== 'obrigatoria' || anterior.ciclo_id !== data.ciclo_id))
      await render(route());
  } catch (e) { /* Mantém a última cobrança conhecida se a conexão falhar. */ }
  finally { state.reporteConsultando = false; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) reporteReavaliarCobranca(); });

