/* ============================================================
   A entrada única da equipe

   Um passo por vez, na mesma coluna: e-mail, senha, segunda etapa. Cada
   passo é uma função que desenha #passo; quem decide o próximo é
   concluir(), depois que o servidor aceitou a pessoa.

   A sessão nova fica só na memória desta página (reter, em nro-sso.js)
   até a segunda etapa passar: nenhum outro aplicativo a vê antes disso.
   ============================================================ */
(function () {
  'use strict';
  const { esc, campo, nota, erroNoCampo } = UI;
  const $ = s => document.querySelector(s);
  const CONTATO = 'contato@neurodynamics.dev';
  const SENHA_MINIMA = 12;
  const GUARDA = 'nd.entrada', IDA = 'nd.entrada.ida';
  const NAO_DEU = 'Não deu certo agora. Tente de novo em instantes.';

  /* a página dentro de um quadro de outro site é isca para clique: não abre */
  if (window.top !== window.self) { document.body.textContent = 'Abra a entrada numa aba própria.'; return; }

  const guardar = (onde, k, v) => { try { v == null ? onde.removeItem(k) : onde.setItem(k, JSON.stringify(v)); } catch (_) { /* sem armazenamento */ } };
  const guardado = (onde, k) => { try { return JSON.parse(onde.getItem(k)); } catch (_) { return null; } };

  /* ---------------- o pedido: de onde veio e para onde vai ---------------- */

  const q = new URLSearchParams(location.search), frag = new URLSearchParams(location.hash.slice(1));
  const LIMPA = location.origin + location.pathname.replace(/index\.html$/, '');
  const volta = { codigo:q.get('code'), fluxo:q.get('sb_flow_id'), hash:q.get('token_hash'), tipo:q.get('type') || frag.get('type'),
    acesso:frag.get('access_token'), renova:frag.get('refresh_token'),
    erro:q.get('error_code') || q.get('error') || frag.get('error_code') || frag.get('error'), texto:q.get('error_description') || frag.get('error_description') };
  const voltando = !!(volta.codigo || volta.hash || volta.acesso || volta.erro);
  /* o que se sabia antes de sair para o Google ou para o e-mail vale por uma hora */
  const antes = voltando ? guardado(localStorage, GUARDA) : null;
  const P = antes && Date.now() - antes.em < 36e5 ? antes : {};
  /* o link do e-mail pode abrir em outro aparelho: o pedido vem dentro dele */
  const dentro = (() => { try { return new URL(q.get('de')).searchParams; } catch (_) { return new URLSearchParams(); } })();
  const pedido = k => q.get(k) || dentro.get(k) || P[k] || null;

  let sso, sb, cfg = {}, parou = false, chaveEspera = null;
  try { sso = NROSSO.iniciar({ reter:true, lerEndereco:false, aoEntrar:() => comSessao(), aoSair:() => {}, aoTrocar:() => comSessao() }); sb = sso.sb; } catch (e) { console.error(e); }
  if (!sso) { desenhar({ titulo:'A entrada não carregou', aviso:['erro', 'Parte da página não chegou. Confira a internet e recarregue.'], corpo:'<button type="button" class="btn solid cheio" data-ir="recarregar">Recarregar</button>' }); return ligarCliques(); }

  const E = { email:P.email || '', convite:pedido('convite'), nivel:pedido('nivel'), comum:P.comum === true, motivo:q.get('motivo'),
    destino:sso.destino(pedido('voltar') || '') || sso.destino(location.origin + '/') || { href:'https://membro.neurodynamics.dev/', nome:'SOMA', chave:'soma' },
    temVolta:!!sso.destino(pedido('voltar') || '') };
  /* segredo não fica no endereço nem no histórico */
  const limpo = new URL(LIMPA);
  if (E.temVolta) limpo.searchParams.set('voltar', E.destino.href);
  if (E.nivel) limpo.searchParams.set('nivel', E.nivel);
  if (E.convite) limpo.searchParams.set('convite', E.convite);
  history.replaceState(null, '', limpo.href);

  const anotar = () => guardar(localStorage, GUARDA, { em:Date.now(), email:E.email, voltar:E.temVolta ? E.destino.href : null, nivel:E.nivel, convite:E.convite, comum:E.comum });
  const enderecoDeVolta = () => { const u = new URL(LIMPA); if (E.convite) u.searchParams.set('convite', E.convite); else if (E.temVolta) u.searchParams.set('voltar', E.destino.href); return u.href; };

  /* ---------------- desenhar ---------------- */

  let vez = 0;
  /* { titulo, guia, guiaHtml, aviso:[tipo, texto], corpo (html), foco } */
  function desenhar({ titulo, guia, guiaHtml, aviso, corpo = '', foco }) {
    vez++;
    $('#passo').innerHTML = `<h1 id="titulo" tabindex="-1">${esc(titulo)}</h1>${guiaHtml || guia ? `<p class="n-guia">${guiaHtml || esc(guia)}</p>` : ''}<div id="aviso">${aviso ? nota(...[aviso[0], esc(aviso[1])]) : ''}</div>${corpo}`;
    document.title = `${titulo}, NeuroDynamics`;
    const alvo = (foco && $(foco)) || $('#titulo'); alvo.focus({ preventScroll:true });
    if (foco) $('#fala').textContent = [titulo, guia, aviso && aviso[1]].filter(Boolean).join('. ');
    return vez;
  }
  const avisar = (tipo, texto) => { const a = $('#aviso'); if (a) a.innerHTML = texto ? nota(tipo, esc(texto)) : ''; if (tipo !== 'erro') $('#fala').textContent = texto || ''; };
  const botao = (rotulo, ir, classe = 'linha') => `<button type="button" class="btn ${classe} cheio" data-ir="${ir}">${rotulo}</button>`;
  const enviar = (rotulo, classe = 'solid') => `<button type="submit" class="btn ${classe} cheio">${esc(rotulo)}</button>`;
  const elo = (rotulo, ir) => `<button type="button" data-ir="${ir}">${esc(rotulo)}</button>`;
  const mais = (...l) => `<div class="porta-mais">${l.filter(Boolean).join('')}</div>`;
  const dentroDoCampo = (html, bt) => html.replace(/(<input[^>]*>)/, `<div class="porta-junto">$1${bt}</div>`);
  const campoSenha = (id, rotulo, uso, ajuda) => dentroDoCampo(campo({ id, rotulo, tipo:'password', ajuda, extra:{ autocomplete:uso, autocapitalize:'none', spellcheck:'false' } }),
    `<button type="button" class="btn" data-ir="mostrar" data-alvo="${id}" aria-pressed="false" aria-controls="${id}">Mostrar</button>`);
  const campoCodigo = (id, rotulo, ajuda, n = 6) => campo({ id, rotulo, ajuda, extra:{ inputmode:'numeric', autocomplete:'one-time-code', maxlength:n + 4, class:'porta-codigo', spellcheck:'false' } });

  /** Ouve o formulário do passo. Enquanto trabalha, o botão trava. */
  function aoEnviar(fn) {
    const f = $('#passo form'), bt = f.querySelector('[type=submit]');
    f.noValidate = true;
    f.addEventListener('submit', async ev => {
      ev.preventDefault(); if (bt.getAttribute('aria-busy')) return;
      avisar(); [...f.querySelectorAll('input')].forEach(i => erroNoCampo(i.id, '', false));
      await NRO.ocupado(bt, () => fn(f)).catch(e => { console.error(e); avisar('erro', NAO_DEU); });
    });
    return f;
  }

  /* ---------------- o que o servidor disse, em português ---------------- */

  const semRede = e => e && (e.name === 'AuthRetryableFetchError' || e.status === 0 || e.status >= 500);
  function traduzir(e) {
    const c = e?.code || '', t = `${c} ${e?.message || ''}`;
    if (semRede(e)) return 'O servidor não respondeu. Confira a internet e tente de novo.';
    if (e?.status === 429 || /rate_limit/.test(c)) return 'Foram muitas tentativas seguidas. Espere um minuto e tente de novo.';
    if (/invalid_credentials|Invalid login/i.test(t)) return 'O e-mail e a senha não conferem. Tente de novo ou receba um link por e-mail.';
    if (/user_banned/.test(c)) return 'Esta conta está suspensa. Fale com o Depto. de Pessoal.';
    if (/otp_expired|bad_code|flow_state|code.?verifier|invalid.*(code|token)|mfa_verification_failed|mfa_challenge_expired/i.test(t)) return 'O código não confere ou já venceu.';
    if (/weak_password/.test(c)) return /pwned/i.test(JSON.stringify(e.reasons || '')) ? 'Esta senha apareceu em vazamentos de outros sites. Escolha outra.' : `A senha é fraca. Use pelo menos ${SENHA_MINIMA} caracteres.`;
    if (/same_password/.test(c)) return 'A senha nova é igual à atual. Escolha outra.';
    if (/signup_disabled|hook|sem_ficha|convite/i.test(t)) return 'Só cria conta quem tem ficha ou convite da equipe. Peça um convite ao Depto. de Pessoal.';
    return `${NAO_DEU}${c ? ` Se continuar, informe o código ${c}.` : ''}`;
  }
  const emailDe = id => {
    const v = $('#' + id).value.trim().toLowerCase();
    if (!v) { erroNoCampo(id, 'Escreva o seu e-mail.'); return null; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { erroNoCampo(id, 'Falta uma parte do e-mail. Exemplo: ana@neurodynamics.dev.'); return null; }
    return v;
  };

  /* ---------------- passo 1 e 2: e-mail e senha ---------------- */

  const MOTIVO = { tchau:['ok', 'Você saiu de todos os aplicativos neste navegador.'], saiu:['info', 'A sua sessão foi encerrada. Entre de novo para continuar.'], expirou:['info', 'A sua sessão terminou. Entre de novo para continuar.'] };

  function passoEmail(aviso) {
    const guia = E.convite ? 'Entre para ligar o convite à sua conta.' : E.temVolta ? `Depois de entrar, você continua em ${E.destino.nome}.` : 'Uma conta para todos os aplicativos da equipe.';
    desenhar({ titulo:'Entrar', guia, aviso:aviso || MOTIVO[E.motivo], foco:'#email', corpo:`<form>
      ${dentroDoCampo(campo({ id:'email', rotulo:'E-mail', tipo:'email', valor:E.email, extra:{ autocomplete:'username webauthn', autocapitalize:'none', spellcheck:'false', inputmode:'email' } }), '<button type="button" class="btn" data-ir="trocar" hidden>Trocar</button>')}
      <div id="senha-lugar" class="porta-espera" aria-hidden="true">${campoSenha('senha', 'Senha', 'current-password')}</div>
      <label class="check" id="manter-lugar"><input type="checkbox" id="manter"${E.comum ? '' : ' checked'}><span>Manter conectado neste aparelho<small>Desmarque num computador de uso comum.</small></span></label>
      ${enviar('Continuar')}</form>
      <div id="mais-senha" hidden>${mais(elo('Receber um link por e-mail', 'link'), elo('Esqueci a senha', 'esqueci'))}</div>
      <div id="outras"></div>` });
    E.motivo = null;
    const senha = $('#senha'), mostrar = $('[data-ir=mostrar]'); senha.tabIndex = mostrar.tabIndex = -1;
    $('#manter').addEventListener('change', ev => { E.comum = !ev.target.checked; });
    senha.addEventListener('keyup', ev => { const ligado = ev.getModifierState?.('CapsLock'); if (ligado !== undefined && !senha.getAttribute('aria-invalid')) $('#senha-er').textContent = ligado ? 'A tecla Caps Lock está ligada.' : ''; });
    outrasEntradas(); esperarChave();
    aoEnviar(async () => {
      const email = emailDe('email'); if (!email) return;
      E.email = email;
      if ($('#senha-lugar').classList.contains('porta-espera') && !senha.value) return passoSenha();
      if (!senha.value) return erroNoCampo('senha', 'Escreva a sua senha.');
      if ($('#senha-lugar').classList.contains('porta-espera')) passoSenha();
      cancelarChave();
      const { error } = await sb.auth.signInWithPassword({ email, password:senha.value });
      if (!error) return concluir();
      if (error.code === 'email_not_confirmed') { await sb.auth.resend({ type:'signup', email, options:{ emailRedirectTo:enderecoDeVolta() } }); anotar(); return passoCorreio('signup'); }
      if (semRede(error) || error.status === 429) return avisar('erro', traduzir(error));
      erroNoCampo('senha', traduzir(error)); senha.select();
    });
  }
  /* o mesmo formulário: a senha aparece e o e-mail fica à vista, fechado */
  function passoSenha() {
    const lugar = $('#senha-lugar'), senha = $('#senha');
    lugar.classList.remove('porta-espera'); lugar.removeAttribute('aria-hidden');
    senha.tabIndex = $('[data-ir=mostrar]').tabIndex = 0;
    $('#email').readOnly = true; $('[data-ir=trocar]').hidden = false;
    $('#manter-lugar').hidden = $('#outras').hidden = true; $('#mais-senha').hidden = false;
    $('#titulo').textContent = 'Digite a senha'; document.title = 'Digite a senha, NeuroDynamics';
    $('#passo [type=submit]').textContent = 'Entrar'; $('#fala').textContent = `Senha de ${E.email}`;
    senha.focus();
  }

  const G = '<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>';
  const temChave = () => cfg.passkeys_enabled === true && !!window.PublicKeyCredential;
  /* só aparece o que o servidor aceita: ele diz em /auth/v1/settings */
  function outrasEntradas() {
    const o = $('#outras'); if (!o || o.childElementCount) return;
    const l = [cfg.external?.google && botao(`${G}Entrar com Google`, 'google'), temChave() && botao('Usar chave de acesso', 'chave')].filter(Boolean);
    if (l.length) o.innerHTML = `<p class="porta-ou">ou</p>${l.join('')}`;
  }

  /* ---------------- Google e chave de acesso ---------------- */

  async function irAoGoogle() {
    cancelarChave(); anotar();
    /* login_hint adianta a conta; quem confere o domínio é o banco, não esta tela */
    const { error } = await sb.auth.signInWithOAuth({ provider:'google', options:{ redirectTo:enderecoDeVolta(), queryParams:{ prompt:'select_account', ...(E.email ? { login_hint:E.email } : {}) } } });
    if (error) avisar('erro', traduzir(error));
  }
  function cancelarChave() { chaveEspera?.abort(); chaveEspera = null; }
  /** A chave oferecida dentro do próprio campo de e-mail, sem abrir janela. */
  async function esperarChave() {
    if (!temChave() || chaveEspera || !(await PublicKeyCredential.isConditionalMediationAvailable?.().catch(() => false))) return;
    const espera = chaveEspera = new AbortController();
    const { data, error } = await sb.auth.signInWithPasskey({ options:{ mediation:'conditional', signal:espera.signal } }).catch(error => ({ error }));
    if (chaveEspera === espera) chaveEspera = null;
    if (!error && data?.session && !espera.signal.aborted) concluir();
  }
  async function usarChave() {
    cancelarChave(); avisar();
    const { data, error } = await sb.auth.signInWithPasskey().catch(error => ({ error }));
    if (data?.session) return concluir();
    const n = `${error?.name} ${error?.code} ${error?.message}`;
    if (semRede(error)) return avisar('erro', traduzir(error));
    avisar('erro', /NotAllowed|ABORT|cancel|timed out/i.test(n) ? 'A chave não foi usada. Tente de novo ou entre com e-mail e senha.' : 'Não há chave de acesso desta conta neste aparelho. Entre com e-mail e senha.');
  }

  /* ---------------- e-mail: link, código, senha nova ---------------- */

  const CORREIO = {
    email:{ titulo:'Confira o seu e-mail', guia:e => `Se ${e} tiver conta, chega em instantes um link para entrar. Abra-o neste navegador ou digite aqui o código que veio nele.`,
      mandar:() => sb.auth.signInWithOtp({ email:E.email, options:{ shouldCreateUser:false, emailRedirectTo:enderecoDeVolta() } }) },
    recovery:{ titulo:'Confira o seu e-mail', guia:e => `Se ${e} tiver conta, chega em instantes um link para criar uma senha nova. Abra-o neste navegador ou digite aqui o código que veio nele.`,
      mandar:() => sb.auth.resetPasswordForEmail(E.email, { redirectTo:enderecoDeVolta() }) },
    signup:{ titulo:'Confirme o seu e-mail', guia:e => `Mandamos um link para ${e}. Abra-o neste navegador ou digite aqui o código que veio nele.`,
      mandar:() => sb.auth.resend({ type:'signup', email:E.email, options:{ emailRedirectTo:enderecoDeVolta() } }) },
  };
  async function mandar(tipo, bt) {
    cancelarChave(); anotar();
    const { error } = await NRO.ocupado(bt, CORREIO[tipo].mandar);
    /* a resposta é a mesma com ou sem conta: a tela não conta quem existe */
    if (error && (semRede(error) || error.status === 429)) { avisar('erro', traduzir(error)); return false; }
    return true;
  }
  function passoCorreio(tipo, aviso) {
    const c = CORREIO[tipo];
    const n = desenhar({ titulo:c.titulo, guia:c.guia(E.email), aviso, foco:'#codigo', corpo:`<form>${campoCodigo('codigo', 'Código do e-mail', 'Não chegou? Olhe também no spam.', 10)}${enviar('Continuar')}</form>
      ${mais('<button type="button" data-ir="reenviar" aria-disabled="true">Enviar de novo</button>', elo('Voltar', 'inicio'))}` });
    E.correio = tipo;
    let falta = 60; const bt = $('[data-ir=reenviar]');
    (function conta() { if (vez !== n) return; bt.textContent = falta > 0 ? `Enviar de novo em ${falta} s` : 'Enviar de novo'; if (falta-- > 0) setTimeout(conta, 1000); else bt.removeAttribute('aria-disabled'); })();
    aoEnviar(async () => {
      const token = $('#codigo').value.replace(/\s/g, '');
      if (token.length < 6) return erroNoCampo('codigo', 'O código tem pelo menos 6 números.');
      const { error } = await sb.auth.verifyOtp({ email:E.email, token, type:tipo });
      if (error) return erroNoCampo('codigo', semRede(error) ? traduzir(error) : `${traduzir(error)} Confira os números ou peça outro.`);
      tipo === 'recovery' ? passoSenhaNova() : concluir();
    });
  }
  function passoEsqueci() {
    desenhar({ titulo:'Criar uma senha nova', guia:'Mandamos um link para o e-mail da sua conta.', foco:'#email', corpo:`<form>${campo({ id:'email', rotulo:'E-mail', tipo:'email', valor:E.email, extra:{ autocomplete:'username', autocapitalize:'none', spellcheck:'false', inputmode:'email' } })}${enviar('Mandar o link')}</form>${mais(elo('Voltar', 'inicio'))}` });
    aoEnviar(async f => { const e = emailDe('email'); if (!e) return; E.email = e; if (await mandar('recovery', null)) passoCorreio('recovery'); });
  }
  async function passoSenhaNova(aviso) {
    const { data } = await sb.auth.getSession(); const s = data.session;
    if (!s) return passoEmail(['erro', 'O link venceu. Peça outro em "Esqueci a senha".']);
    E.email = s.user.email;
    /* com a segunda etapa ligada, o servidor só troca a senha depois do código */
    if (precisaDeCodigo(s)) return passoCodigo({ guia:'Antes de trocar a senha, confirme que é você.', depois:() => passoSenhaNova() });
    desenhar({ titulo:'Escolha a senha nova', guia:`Para ${s.user.email}. Os outros aparelhos vão precisar entrar de novo.`, aviso, foco:'#nova', corpo:`<form>
      <input type="email" autocomplete="username" value="${esc(s.user.email)}" readonly hidden>
      ${campoSenha('nova', 'Senha nova', 'new-password', `Pelo menos ${SENHA_MINIMA} caracteres. Uma frase curta serve.`)}${enviar('Salvar a senha')}</form>` });
    aoEnviar(async () => {
      const v = $('#nova').value; if (v.length < SENHA_MINIMA) return erroNoCampo('nova', `Faltam ${SENHA_MINIMA - v.length} caracteres. Uma frase curta serve.`);
      const { error } = await sb.auth.updateUser({ password:v });
      if (error?.code === 'insufficient_aal') return passoCodigo({ guia:'Antes de trocar a senha, confirme que é você.', depois:() => passoSenhaNova() });
      if (error) return erroNoCampo('nova', traduzir(error));
      concluir();
    });
  }

  /* ---------------- segunda etapa ---------------- */

  const nivelDe = s => NROSSO.lerToken(s.access_token) || {};
  const fatores = s => (s.user?.factors || []).filter(f => f.factor_type === 'totp' && f.status === 'verified');
  /** Quem cadastrou a segunda etapa passa por ela sempre, menos quando entrou com a chave de acesso. */
  const precisaDeCodigo = s => fatores(s).length > 0 && nivelDe(s).aal !== 'aal2' && !(nivelDe(s).amr || []).some(a => a.method === 'passkey');

  function passoCodigo({ guia, depois, sair } = {}) {
    desenhar({ titulo:'Confirme que é você', guia:guia || 'Abra o aplicativo autenticador no celular e digite o código de NeuroDynamics.', foco:'#codigo', corpo:`<form>${campoCodigo('codigo', 'Código de 6 números', 'O código muda a cada 30 segundos.')}${enviar('Confirmar')}</form>
      ${mais(elo('Perdi o aparelho', 'perdi'), sair ? elo(`Voltar para ${E.destino.nome} sem confirmar`, 'desistir') : elo('Usar outra conta', 'outra'))}` });
    E.depois = depois || concluir; E.sairDoCodigo = sair;
    const c = $('#codigo'), f = aoEnviar(async () => {
      const r = await sso.confirmarCodigo(c.value);
      if (r.ok) return E.depois();
      erroNoCampo('codigo', { incompleto:'O código tem 6 números.', codigo_errado:'O código não confere. Espere o próximo aparecer e confira se a hora do celular está automática.' }[r.motivo] || traduzir(r.erro)); c.select();
    });
    c.addEventListener('input', () => { if (c.value.replace(/\D/g, '').length === 6) f.requestSubmit(); });
  }
  async function passoPerdi() {
    const { data } = await sb.auth.mfa.recoveryCodes.getStatus().catch(() => ({}));
    if (data?.remaining > 0 || data?.total > 0) {
      desenhar({ titulo:'Use um código de recuperação', guia:'É um dos códigos que você guardou quando ligou a segunda etapa. Cada um vale uma vez.', foco:'#reserva', corpo:`<form>${campo({ id:'reserva', rotulo:'Código de recuperação', extra:{ autocomplete:'off', autocapitalize:'none', spellcheck:'false' } })}${enviar('Continuar')}</form>${mais(elo('Voltar', 'codigo'), elo('Não tenho os códigos', 'semcodigos'))}` });
      return aoEnviar(async () => { const { error } = await sb.auth.mfa.recoveryCodes.verify({ code:$('#reserva').value.trim() }); if (error) return erroNoCampo('reserva', traduzir(error)); E.depois(); });
    }
    passoSemCodigos();
  }
  const passoSemCodigos = () => desenhar({ titulo:'Fale com o Depto. de Pessoal', guiaHtml:`Sem o aparelho, só uma pessoa da equipe pode retirar a segunda etapa da sua conta, depois de confirmar que é você. Peça pessoalmente ou escreva para <a href="mailto:${CONTATO}">${CONTATO}</a>.`,
    corpo:`${botao('Voltar', 'codigo')}${botao('Usar outra conta', 'outra')}` });

  /** Liga a segunda etapa: o aplicativo pediu e a pessoa ainda não tem. */
  async function passoAtivar(motivo) {
    desenhar({ titulo:'Ligue a segunda etapa', guia:'Preparando.' });
    const { data:tem } = await sb.auth.mfa.listFactors();
    for (const f of (tem?.all || []).filter(x => x.factor_type === 'totp' && x.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId:f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType:'totp', friendlyName:'Aplicativo autenticador', issuer:'NeuroDynamics' });
    if (error) return desenhar({ titulo:'Ligue a segunda etapa', aviso:['erro', traduzir(error)], corpo:botao('Tentar de novo', 'ativar', 'solid') + botao(`Voltar para ${esc(E.destino.nome)}`, 'desistir') });
    const svg = data.totp.qr_code.slice(data.totp.qr_code.indexOf(',') + 1);
    desenhar({ titulo:'Ligue a segunda etapa', guia:motivo || `Para isto, ${E.destino.nome} pede uma confirmação além da senha. Leia o desenho com um aplicativo autenticador no celular e digite o código que ele mostrar.`, foco:'#codigo',
      corpo:`<img class="porta-qr" alt="Código QR para o aplicativo autenticador" src="data:image/svg+xml;charset=utf-8,${esc(encodeURIComponent(svg))}">
      <p class="n-rot">Sem câmera? Digite esta chave no aplicativo</p><code class="porta-segredo">${esc((data.totp.secret.match(/.{1,4}/g) || []).join(' '))}</code>
      <form>${campoCodigo('codigo', 'Código de 6 números')}${enviar('Ligar a segunda etapa')}</form>${mais(elo(`Voltar para ${E.destino.nome}`, 'desistir'))}` });
    aoEnviar(async () => {
      const code = $('#codigo').value.replace(/\D/g, ''); if (code.length !== 6) return erroNoCampo('codigo', 'O código tem 6 números.');
      const { error:e } = await sb.auth.mfa.challengeAndVerify({ factorId:data.id, code });
      if (e) return erroNoCampo('codigo', semRede(e) ? traduzir(e) : 'O código não confere. Espere o próximo aparecer no aplicativo.');
      const { data:r } = await sb.auth.mfa.recoveryCodes.generate().catch(() => ({}));
      if (!r?.codes?.length) return concluir();
      desenhar({ titulo:'Guarde estes códigos', guia:'Se perder o celular, cada um deles vale por uma entrada. Eles não aparecem de novo: anote em papel ou no cofre.', corpo:`<ul class="porta-lista">${r.codes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${botao('Já guardei', 'concluir', 'solid')}` });
    });
  }

  /* ---------------- convite ---------------- */

  const CONVITE = { vencido:'O convite venceu. Peça outro a quem convidou você.', usado:'Este convite já foi usado. Se foi você, é só entrar.', cancelado:'Este convite foi cancelado. Fale com o Depto. de Pessoal.', invalido:'O endereço do convite está incompleto. Abra o link do e-mail de novo.' };
  /* o banco mostra o e-mail do convite mascarado (m***@dominio): dá para avisar do engano antes de criar a conta */
  const combina = (email, mascara) => !mascara || new RegExp('^' + mascara.split(/[*•]+/).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i').test(email);

  async function passoConvite() {
    const { data, error } = await sb.rpc('convite_ler', { p_token:E.convite });
    if (error) return desenhar({ titulo:'O convite não abriu', aviso:['erro', semRede(error) || !error.code ? 'O servidor não respondeu. Confira a internet e tente de novo.' : NAO_DEU], corpo:botao('Tentar de novo', 'convite', 'solid') + botao('Já tenho conta', 'inicio') });
    if (data?.status !== 'ok') { E.convite = null; return passoEmail(['erro', CONVITE[data?.status] || CONVITE.invalido]); }
    E.oConvite = data;
    const nome = String(data.nome || '').trim().split(/\s+/)[0];
    desenhar({ titulo:nome ? `Boas-vindas, ${nome}` : 'Crie a sua conta', guia:`Este convite foi para ${data.email}. Crie a conta com esse mesmo e-mail.`, foco:'#email', corpo:`<form>
      ${campo({ id:'email', rotulo:'E-mail completo', tipo:'email', valor:E.email, extra:{ autocomplete:'username', autocapitalize:'none', spellcheck:'false', inputmode:'email' } })}
      ${campoSenha('nova', 'Crie uma senha', 'new-password', `Pelo menos ${SENHA_MINIMA} caracteres. Uma frase curta serve.`)}${enviar('Criar a conta', 'confirma')}</form>
      <div id="outras">${cfg.external?.google ? `<p class="porta-ou">ou</p>${botao(`${G}Criar com Google`, 'google')}` : ''}</div>${mais(elo('Já tenho conta', 'inicio'))}` });
    aoEnviar(async () => {
      const email = emailDe('email'), v = $('#nova').value; if (!email) return;
      if (!combina(email, data.email)) return erroNoCampo('email', `O convite foi para ${data.email}. Use esse e-mail ou peça outro convite.`);
      if (v.length < SENHA_MINIMA) return erroNoCampo('nova', v ? `Faltam ${SENHA_MINIMA - v.length} caracteres. Uma frase curta serve.` : 'Crie uma senha.');
      E.email = email; anotar();
      const { data:r, error:e } = await sb.auth.signUp({ email, password:v, options:{ emailRedirectTo:enderecoDeVolta() } });
      const jaTem = /already|user_exists/i.test(`${e?.code} ${e?.message}`) || (r?.user && !r.user.identities?.length && !r.session);
      if (jaTem) return passoEmail(['info', 'Este e-mail já tem conta. Entre com ela e o convite é ligado sozinho.']);
      if (e) return /password/.test(e.code) ? erroNoCampo('nova', traduzir(e)) : avisar('erro', traduzir(e));
      r.session ? concluir() : passoCorreio('signup');
    });
  }
  /** Liga a conta à ficha. Devolve true quando pode seguir. */
  async function aceitarConvite() {
    const { data, error } = await sb.rpc('convite_aceitar', { p_token:E.convite });
    const st = error ? 'falhou' : data?.status;
    if (st === 'ok' || st === 'ja_vinculada') { E.convite = null; limpo.searchParams.delete('convite'); history.replaceState(null, '', limpo.href); return true; }
    if (st === 'falhou') { desenhar({ titulo:'Falta ligar o convite', guia:'A sua conta está pronta, mas o convite ainda não foi ligado a ela.', aviso:['erro', 'O servidor não respondeu.'], corpo:botao('Tentar de novo', 'concluir', 'solid') }); return false; }
    const texto = st === 'outro_email' ? `O convite foi para outro e-mail${E.oConvite ? `, ${E.oConvite.email}` : ''}. Você entrou como ${E.email}.` : CONVITE[st] || CONVITE.invalido;
    if (st !== 'outro_email') E.convite = null;
    desenhar({ titulo:'O convite não foi ligado', guia:texto, corpo:botao('Usar outra conta', 'outra', 'solid') + botao(`Continuar para ${esc(E.destino.nome)}`, 'seguir') });
    return false;
  }

  /* ---------------- depois que o servidor aceitou ---------------- */

  /** O fim de toda entrada: segunda etapa, cookie, convite, ficha, nível e a volta. */
  async function concluir() {
    if (parou) return; cancelarChave();
    const { data, error } = await sb.auth.getSession(), s = data?.session;
    if (!s) return passoEmail(['erro', error ? traduzir(error) : 'A entrada não terminou. Tente de novo.']);
    E.email = s.user.email;
    if (precisaDeCodigo(s)) return passoCodigo();
    await sso.loja.soltar(); await sso.loja.usoComum(E.comum);
    if (E.convite && !(await aceitarConvite())) return;
    if (!E.semConferir && !(await temFicha(s))) return;
    if (E.nivel === 'aal2') { const n = await sso.exigirNivel('aal2', { ir:false }); if (!n.ok) return n.motivo === 'sem_segunda_etapa' ? passoAtivar() : passoCodigo({ guia:`Para continuar em ${E.destino.nome}, digite o código do aplicativo autenticador.`, sair:true }); }
    seguir();
  }
  /** Conta sem ficha: explica, em vez de abrir um aplicativo vazio. Na dúvida (sem resposta), deixa passar: quem barra é o banco. */
  async function temFicha(s) {
    const limite = p => Promise.race([Promise.resolve(p).catch(() => ({})), new Promise(f => setTimeout(f, 4000, {}))]);
    const { data:p, error } = await limite(sb.from('perfis').select('registro').eq('id', s.user.id).maybeSingle());
    if (error || p === undefined || p?.registro) return true;
    const { data:lb } = await limite(sb.rpc('labbio_eu'));
    if (['ok', 'convidado', 'revogado', 'admin'].includes(lb?.status)) return true;
    desenhar({ titulo:'Falta a sua ficha', guiaHtml:`A conta <b>${esc(s.user.email)}</b> existe, mas ainda não está ligada a uma pessoa da equipe. Peça ao Depto. de Pessoal para fazer a ligação, ou entre com o e-mail do seu convite.`,
      corpo:botao('Usar outra conta', 'outra', 'solid') + botao(`Continuar para ${esc(E.destino.nome)}`, 'seguir') });
    return false;
  }
  function seguir() {
    parou = true; guardar(localStorage, GUARDA, null); guardar(sessionStorage, IDA, { href:E.destino.href, em:Date.now() });
    desenhar({ titulo:`Abrindo ${E.destino.nome}`, corpo:`<a class="btn linha cheio" href="${esc(E.destino.href)}">Continuar para ${esc(E.destino.nome)}</a>` });
    location.replace(E.destino.href);
  }

  /** Já há sessão neste navegador: confere no servidor e segue, ou oferece a escolha. */
  async function comSessao({ perguntar } = {}) {
    if (parou) return;
    const { data, error } = await sb.auth.getUser();
    if (!data?.user) {
      if (semRede(error)) return desenhar({ titulo:'Sem resposta do servidor', guia:'Você já entrou neste navegador, mas não foi possível conferir a sessão.', aviso:['erro', traduzir(error)], corpo:botao('Tentar de novo', 'recarregar', 'solid') + botao(`Continuar para ${esc(E.destino.nome)}`, 'seguir') });
      await sb.auth.signOut({ scope:'local' }).catch(() => {}); return comecar(['info', 'A sua sessão terminou. Entre de novo para continuar.']);
    }
    E.email = data.user.email;
    const ida = guardado(sessionStorage, IDA), laco = ida && ida.href === E.destino.href && Date.now() - ida.em < 15000;
    if (!perguntar && !laco && !E.convite && (E.temVolta || E.nivel)) return concluir();
    const nome = data.user.user_metadata?.nome || data.user.user_metadata?.full_name;
    desenhar({ titulo:'Você já entrou', guiaHtml:`${nome ? `${esc(nome)}, com ` : 'Com '}<b>${esc(E.email)}</b>.`,
      aviso:laco ? ['atencao', `${E.destino.nome} pediu a entrada de novo logo em seguida. Se acontecer outra vez, use outra conta ou recarregue.`] : null,
      corpo:botao(E.convite ? 'Ligar o convite a esta conta' : `Continuar para ${esc(E.destino.nome)}`, 'concluir', 'solid') + botao('Usar outra conta', 'outra') });
  }
  async function outraConta() { await sso.sair({ ir:false }); E.email = ''; E.oConvite = null; comecar(); }
  const comecar = aviso => E.convite && !aviso ? passoConvite() : passoEmail(aviso);

  /* ---------------- a volta do Google e dos e-mails ---------------- */

  async function receberVolta() {
    if (volta.erro) {
      const cancelou = /access_denied/.test(volta.erro) && !/otp|expired|hook|convite|ficha/i.test(`${volta.erro} ${volta.texto}`);
      return comecar(['erro', cancelou ? 'A entrada com Google foi cancelada.' : /otp_expired|expired/i.test(`${volta.erro} ${volta.texto}`) ? 'O link venceu ou já foi usado. Peça outro.' : traduzir({ code:volta.erro, message:volta.texto })]);
    }
    if (volta.hash) {
      /* espera um clique: o antivírus do e-mail abre os links antes da pessoa e gastaria este */
      const nova = volta.tipo === 'recovery';
      desenhar({ titulo:nova ? 'Criar uma senha nova' : 'Continuar a entrada', guia:nova ? 'O link está certo. Continue para escolher a senha.' : `O link está certo. Continue para ${E.destino.nome}.`, corpo:botao('Continuar', 'hash', 'solid') });
      return;
    }
    const r = volta.codigo ? await sb.auth.exchangeCodeForSession(volta.codigo, volta.fluxo ? { flowId:volta.fluxo } : undefined)
      : await sb.auth.setSession({ access_token:volta.acesso, refresh_token:volta.renova || '' });
    if (r.error) return comecar(['erro', semRede(r.error) ? traduzir(r.error) : volta.codigo && /verifier|flow_state/i.test(`${r.error.name} ${r.error.code} ${r.error.message}`) ? 'O link precisa abrir no mesmo navegador em que foi pedido. Peça outro aqui.' : 'O link venceu ou já foi usado. Peça outro.']);
    if (r.data.redirectType === 'recovery' || volta.tipo === 'recovery') return passoSenhaNova();
    volta.codigo ? concluir() : conferirQuem();
  }
  async function usarHash() {
    const { error } = await sb.auth.verifyOtp({ type:volta.tipo || 'email', token_hash:volta.hash });
    if (error) return semRede(error) ? avisar('erro', traduzir(error)) : comecar(['erro', 'O link venceu ou já foi usado. Peça outro.']);
    volta.tipo === 'recovery' ? passoSenhaNova() : conferirQuem();
  }
  /** Um link pode ter sido mandado por outra pessoa, com a conta dela. Se não foi pedido aqui, mostra de quem é antes de entrar. */
  async function conferirQuem() {
    const { data } = await sb.auth.getSession(), e = data.session?.user?.email;
    if (e && P.email && e === P.email) return concluir();
    comSessao({ perguntar:true });
  }

  /* ---------------- cliques ---------------- */

  function ligarCliques() {
    $('#passo').addEventListener('click', async ev => {
      const bt = ev.target.closest('[data-ir]'); if (!bt || bt.getAttribute('aria-disabled') || bt.getAttribute('aria-busy')) return;
      const faz = {
        recarregar:() => location.reload(), inicio:() => { E.oConvite = null; passoEmail(); }, trocar:() => { $('#senha').value = ''; passoEmail(); },
        mostrar:() => { const i = $('#' + bt.dataset.alvo), ver = i.type === 'password'; i.type = ver ? 'text' : 'password'; bt.textContent = ver ? 'Ocultar' : 'Mostrar'; bt.setAttribute('aria-pressed', ver); i.focus(); },
        link:async () => { if (await mandar('email', bt)) passoCorreio('email'); }, esqueci:passoEsqueci, reenviar:async () => { if (await mandar(E.correio, bt)) passoCorreio(E.correio, ['ok', 'Mandamos outro. Só o último vale.']); },
        google:() => NRO.ocupado(bt, irAoGoogle), chave:() => NRO.ocupado(bt, usarChave), hash:() => NRO.ocupado(bt, usarHash),
        perdi:passoPerdi, semcodigos:passoSemCodigos, codigo:() => passoCodigo({ depois:E.depois, sair:E.sairDoCodigo }), ativar:() => passoAtivar(),
        convite:() => NRO.ocupado(bt, passoConvite), concluir:() => NRO.ocupado(bt, concluir), seguir, desistir:() => { E.nivel = null; seguir(); }, outra:() => NRO.ocupado(bt, outraConta),
      }[bt.dataset.ir];
      try { await faz?.(); } catch (e) { console.error(e); avisar('erro', NAO_DEU); }
    });
  }

  /* ---------------- a janela: vídeo só onde ele cabe ---------------- */

  function filme() {
    const v = $('#filme'), bt = $('#pausa'), calmo = matchMedia('(prefers-reduced-motion: reduce)');
    if (!matchMedia('(min-width: 900px)').matches || calmo.matches || navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '')) return;
    v.innerHTML = '<source src="janela-av1.mp4" type="video/mp4; codecs=&quot;av01.0.08M.10&quot;"><source src="janela.mp4" type="video/mp4">';
    const tocar = sim => { sim ? v.play().catch(() => {}) : v.pause(); bt.textContent = sim ? 'Pausar vídeo' : 'Tocar vídeo'; };
    v.addEventListener('playing', () => { v.hidden = false; bt.hidden = false; }, { once:true });
    bt.addEventListener('click', () => tocar(v.paused)); calmo.addEventListener('change', () => { if (calmo.matches) tocar(false); });
    v.hidden = false; tocar(true);
  }

  /* ---------------- começo ---------------- */

  ligarCliques(); filme();
  /* o que o servidor aceita chega depois da tela: os botões entram embaixo, sem empurrar nada */
  fetch(`${NROSSO.PADRAO.url}/auth/v1/settings`, { headers:{ apikey:NROSSO.PADRAO.chave } }).then(r => r.ok ? r.json() : {}).then(c => {
    cfg = c || {}; if ($('#senha-lugar')) { outrasEntradas(); if ($('#senha-lugar').classList.contains('porta-espera')) esperarChave(); }
    else if (E.oConvite && cfg.external?.google && $('#outras') && !$('#outras').childElementCount) $('#outras').innerHTML = `<p class="porta-ou">ou</p>${botao(`${G}Criar com Google`, 'google')}`;
  }).catch(() => {});
  (async () => {
    if (voltando) return receberVolta();
    const s = await sso.sessao();
    return s ? comSessao() : comecar();
  })().catch(e => { console.error(e); desenhar({ titulo:'A entrada não abriu', aviso:['erro', NAO_DEU], corpo:botao('Tentar de novo', 'recarregar', 'solid') }); });
})();
