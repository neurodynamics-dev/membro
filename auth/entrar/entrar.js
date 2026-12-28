/* ============================================================
   A entrada única da equipe

   Uma pergunta por vez, na mesma coluna: a senha, a segunda etapa, o
   convite. Cada passo é uma função que desenha #passo; quem decide o
   próximo é concluir(), depois que o servidor aceitou a pessoa.

   A sessão nova fica só na memória desta página (reter, em nro-sso.js)
   até a segunda etapa passar: nenhum outro aplicativo a vê antes disso.
   ============================================================ */
(function () {
  'use strict';
  const { esc, campo, nota, erroNoCampo } = UI;
  const $ = s => document.querySelector(s);
  const SENHA_MINIMA = 12;
  const GUARDA = 'nd.entrada', IDA = 'nd.entrada.ida';
  const NAO_DEU = 'O servidor recusou. Tente de novo em instantes.';
  /* como cada destino aparece aqui: a assinatura, a frase e o nome na frase */
  const ONDE = {
    soma:{ ao:'ao SOMA', no:'no SOMA', marca:'soma' },
    projects:{ ao:'ao Projects', no:'no Projects', marca:'projects', frase:'Projetos, do escopo à entrega.' },
    docs:{ ao:'ao Docs', no:'no Docs', marca:'docs' },
    studio:{ ao:'ao Studio', no:'no Studio', marca:'studio' },
    labbio:{ ao:'ao LABBIO', no:'no LABBIO', marca:'soma' },
    conectar:{ ao:'à solicitação de conexão', no:'na solicitação de conexão', marca:'soma' },
  };

  /* a página dentro de um quadro de outro site é isca para clique: não abre */
  if (window.top !== window.self) { document.body.textContent = 'Abra a entrada numa aba própria.'; return; }

  let vez = 0;   // o passo da vez: quem ficou para trás não mexe na tela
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
  const pedido = k => (k === 'convite' && frag.get(k)) || q.get(k) || dentro.get(k) || P[k] || null;

  let sso, sb, cfg = {}, parou = false, chaveEspera = null;
  try { sso = NROSSO.iniciar({ reter:true, lerEndereco:false, aoEntrar:() => comSessao(), aoSair:() => {}, aoTrocar:() => comSessao() }); sb = sso.sb; } catch (e) { console.error(e); }
  if (!sso) { desenhar({ titulo:'Entrada indisponível', aviso:['erro', 'Parte da página não chegou. Confira a internet e recarregue.'], corpo:botao('Recarregar', 'recarregar', 'confirma') }); return ligarCliques(); }

  const E = { email:P.email || '', convite:pedido('convite'), nivel:pedido('nivel'), comum:P.comum === true, motivo:q.get('motivo'),
    destino:sso.destino(pedido('voltar') || '') || sso.destino(location.origin + '/') || { href:'https://membro.neurodynamics.dev/', nome:'SOMA', chave:'soma' },
    temVolta:!!sso.destino(pedido('voltar') || '') };
  /* segredo não fica no endereço nem no histórico */
  const limpo = new URL(LIMPA);
  if (E.temVolta) limpo.searchParams.set('voltar', E.destino.href);
  if (E.nivel) limpo.searchParams.set('nivel', E.nivel);
  if (E.convite) limpo.hash = 'convite=' + E.convite;   // depois do #, o servidor não vê
  history.replaceState(null, '', limpo.href);
  const D = ONDE[E.destino.chave] || { ao:`a ${E.destino.nome}`, no:`em ${E.destino.nome}`, marca:'soma' };
  if (D.marca !== 'soma') { $('#marca').removeAttribute('width'); $('#marca').src = `../../ui/marca/${D.marca}.svg`; $('#marca').alt = `NeuroDynamics ${E.destino.nome}`; }
  if (D.frase) $('#frase').textContent = D.frase;

  const anotar = () => guardar(localStorage, GUARDA, { em:Date.now(), email:E.email, voltar:E.temVolta ? E.destino.href : null, nivel:E.nivel, convite:E.convite, comum:E.comum });
  const enderecoDeVolta = () => { const u = new URL(LIMPA); if (E.convite) u.searchParams.set('convite', E.convite); else if (E.temVolta) u.searchParams.set('voltar', E.destino.href); return u.href; };

  /* ---------------- desenhar ---------------- */

  /* { titulo, info, guia | guiaHtml, aviso:[tipo, texto], corpo (html), foco }
     guia: só o que muda (de quem é, para onde vai). A regra que ninguém vê fica em info, no (i). */
  function desenhar({ titulo, info, guia, guiaHtml, aviso, corpo = '', foco }) {
    vez++;
    $('#passo').innerHTML = `${info ? '<div class="n-tit">' : ''}<h1 id="titulo" tabindex="-1">${esc(titulo)}</h1>${info ? `${UI.info(info, `Sobre ${titulo}`)}</div>` : ''}${guiaHtml || guia ? `<p class="hint">${guiaHtml || esc(guia)}</p>` : ''}${aviso ? nota(aviso[0], esc(aviso[1])) : ''}${corpo}<div id="aviso-pe"></div>`;
    document.title = `${titulo} | NeuroDynamics`;
    ((foco && $(foco)) || $('#titulo')).focus({ preventScroll:true });
    /* o foco cai no campo: o título e o aviso são ditos à parte */
    if (foco) $('#fala').textContent = [titulo, guia, aviso && aviso[1]].filter(Boolean).join('. ');
    return vez;
  }
  /* o erro do passo fica junto do botão, onde a pessoa está olhando */
  const avisar = (tipo, texto) => { const a = $('#aviso-pe'); if (a) a.innerHTML = texto ? nota(tipo, esc(texto)) : ''; if (tipo !== 'erro') $('#fala').textContent = texto || ''; };
  function botao(rotulo, ir, classe = 'ghost') { return `<button type="button" class="btn ${classe} grande cheio" data-ir="${ir}">${rotulo}</button>`; }
  const enviar = rotulo => `<button type="submit" class="btn confirma grande cheio">${esc(rotulo)}</button>`;
  const elo = (rotulo, ir) => `<button type="button" data-ir="${ir}">${esc(rotulo)}</button>`;
  const elos = (...l) => `<p class="nota">${l.filter(Boolean).join('')}</p>`;
  const campoEmail = (rotulo = 'E-mail', uso = 'username', info) => campo({ id:'email', rotulo, info, tipo:'email', valor:E.email, exemplo:'voce@neurodynamics.dev', extra:{ autocomplete:uso, autocapitalize:'none', spellcheck:'false', inputmode:'email' } });
  const campoSenha = (id, rotulo, uso, ajuda) => campo({ id, rotulo, tipo:'password', ajuda, extra:{ autocomplete:uso, autocapitalize:'none', spellcheck:'false' } })
    .replace(/(<input[^>]*>)/, `<div class="ent-junto">$1<button type="button" class="btn ghost mini" data-ir="mostrar" data-alvo="${id}" aria-pressed="false" aria-label="Mostrar a senha">Mostrar</button></div>`);
  const campoCodigo = (rotulo, ajuda, max = 10) => campo({ id:'codigo', rotulo, ajuda, extra:{ inputmode:'numeric', autocomplete:'one-time-code', maxlength:max, class:'ent-codigo', spellcheck:'false' } });

  /** Ouve o formulário do passo. Enquanto trabalha, o botão trava. */
  function aoEnviar(fn) {
    const f = $('#passo form'), bt = f.querySelector('[type=submit]');
    f.noValidate = true;
    f.addEventListener('submit', async ev => {
      ev.preventDefault(); if (bt.getAttribute('aria-busy')) return;
      avisar(); f.querySelectorAll('input[id]').forEach(i => erroNoCampo(i.id, '', false));
      await NRO.ocupado(bt, () => fn(f)).catch(e => { console.error(e); avisar('erro', NAO_DEU); });
    });
    return f;
  }

  /* ---------------- o que o servidor disse, em português ---------------- */

  const SEM_RESPOSTA = 'O servidor não respondeu. Confira a internet e tente de novo.';
  const semRede = e => e && (e.name === 'AuthRetryableFetchError' || e.status === 0 || e.status >= 500);
  function traduzir(e) {
    const c = e?.code || '', t = `${c} ${e?.message || ''}`;
    if (semRede(e)) return SEM_RESPOSTA;
    if (e?.status === 429 || /rate_limit/.test(c)) return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
    if (/invalid_credentials|Invalid login/i.test(t)) return 'E-mail ou senha não conferem. Tente de novo ou receba um link por e-mail.';
    if (/user_banned/.test(c)) return 'Conta suspensa. Fale com o Depto. de Pessoal.';
    if (/otp_expired|bad_code|flow_state|code.?verifier|invalid.*(code|token)|mfa_verification_failed|mfa_challenge_expired/i.test(t)) return 'O código não confere ou já venceu.';
    if (/weak_password/.test(c)) return /pwned/i.test(JSON.stringify(e.reasons || '')) ? 'Esta senha apareceu em vazamentos de outros sites. Escolha outra.' : `A senha é fraca. Use pelo menos ${SENHA_MINIMA} caracteres.`;
    if (/same_password/.test(c)) return 'A senha nova é igual à atual. Escolha outra.';
    if (/signup_disabled|hook|sem_ficha|convite/i.test(t)) return 'Só cria conta quem tem ficha ou convite da equipe. Solicite o convite ao Depto. de Pessoal.';
    return `${NAO_DEU}${c ? ` Se continuar, informe o código ${c}.` : ''}`;
  }
  const emailDe = id => {
    const v = $('#' + id).value.trim().toLowerCase();
    if (!v) { erroNoCampo(id, 'Informe o e-mail.'); return null; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { erroNoCampo(id, 'Falta uma parte do e-mail. Exemplo: ana@neurodynamics.dev.'); return null; }
    return v;
  };

  /* ---------------- e-mail e senha ---------------- */

  const MOTIVO = { tchau:['ok', sso.loja.modo === 'cookie' ? 'Sessão encerrada em todas as plataformas neste navegador.' : 'Sessão encerrada.'], saiu:['info', 'Sessão encerrada. Entre de novo para continuar.'], expirou:['info', 'Sessão expirada. Entre de novo para continuar.'],
    encerrado:['atencao', 'Acesso encerrado: a conta é de uma pessoa sem vínculo ativo com a NeuroDynamics.'] };

  function passoEntrar(aviso) {
    const guia = E.convite ? 'O convite será vinculado a esta conta.' : E.temVolta && E.destino.chave !== 'soma' ? `Para continuar ${D.no}.` : '';
    desenhar({ titulo:'Entrar', guia, aviso:aviso || MOTIVO[E.motivo], foco:E.email ? '#senha' : '#email', corpo:`<form>
      ${campoEmail('E-mail', 'username webauthn')}${campoSenha('senha', 'Senha', 'current-password')}
      ${sso.loja.modo === 'cookie' ? `<label class="check"><input type="checkbox" id="manter"${E.comum ? '' : ' checked'}><span>Manter conectado neste aparelho</span></label>` : ''}
      ${enviar('Entrar')}</form>${elos(elo('Primeiro acesso', 'primeiro'), elo('Esqueci minha senha', 'esqueci'))}
      <p class="ent-ou">ou</p><div id="outras"></div>${botao('Receber link por e-mail', 'link')}` });
    E.motivo = null;
    const senha = $('#senha');
    $('#manter')?.addEventListener('change', ev => { E.comum = !ev.target.checked; });
    senha.addEventListener('keyup', ev => { const ligado = ev.getModifierState?.('CapsLock'); if (ligado !== undefined && !senha.getAttribute('aria-invalid')) $('#senha-er').textContent = ligado ? 'A tecla Caps Lock está ligada.' : ''; });
    outrasEntradas(); esperarChave();
    aoEnviar(async () => {
      const email = emailDe('email'); if (!email) return;
      E.email = email;
      if (!senha.value) return erroNoCampo('senha', 'Informe a senha.');
      cancelarChave();
      const { error } = await sb.auth.signInWithPassword({ email, password:senha.value });
      if (!error) return concluir();
      if (error.code === 'email_not_confirmed') return (await mandar('signup')) && passoCorreio('signup');
      if (!/invalid_credentials/.test(error.code)) return avisar('erro', traduzir(error));
      erroNoCampo('senha', traduzir(error)); senha.select();
    });
  }

  const G = '<img src="google.svg" alt="" width="18" height="18">';
  const temChave = () => cfg.passkeys_enabled === true && !!window.PublicKeyCredential;
  /* só aparece o que o servidor aceita: ele diz em /auth/v1/settings */
  function outrasEntradas() {
    const o = $('#outras'); if (!o || o.childElementCount) return;
    o.innerHTML = [cfg.external?.google && botao(`${G}Entrar com Google`, 'google'), !o.dataset.criar && temChave() && botao('Usar chave de acesso', 'chave')].filter(Boolean).join('');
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
    avisar('erro', /NotAllowed|ABORT|cancel|timed out/i.test(n) ? 'A chave não foi usada. Tente de novo ou entre com e-mail e senha.' : 'Nenhuma chave de acesso serviu para esta conta. Entre com e-mail e senha.');
  }

  /* ---------------- e-mail: link, código, senha nova ---------------- */

  const CORREIO = {
    email:{ titulo:'Link enviado', guia:e => `Para ${e}, se houver conta.`,
      mandar:() => sb.auth.signInWithOtp({ email:E.email, options:{ shouldCreateUser:false, emailRedirectTo:enderecoDeVolta() } }) },
    recovery:{ titulo:'Link enviado', guia:e => `Para ${e}, se houver conta.`,
      mandar:() => sb.auth.resetPasswordForEmail(E.email, { redirectTo:enderecoDeVolta() }) },
    signup:{ titulo:'Confirmação do e-mail', guia:e => `Link enviado para ${e}.`,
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
    const n = desenhar({ titulo:c.titulo, info:'Abra o link neste navegador ou digite o código que veio no e-mail. Se não chegou, confira o spam.', guia:c.guia(E.email), aviso, foco:'#codigo', corpo:`<form>${campoCodigo('Código do e-mail', '', 12)}${enviar('Continuar')}</form>
      ${elos(elo('Voltar', 'inicio'), '<button type="button" data-ir="reenviar" aria-disabled="true">Enviar de novo</button>')}` });
    E.correio = tipo;
    let falta = 60; const bt = $('[data-ir=reenviar]');
    (function conta() { if (vez !== n) return; bt.textContent = falta > 0 ? `Enviar de novo em ${falta} s` : 'Enviar de novo'; if (falta-- > 0) setTimeout(conta, 1000); else bt.removeAttribute('aria-disabled'); })();
    aoEnviar(async () => {
      const token = $('#codigo').value.replace(/\s/g, '');
      if (token.length < 6) return erroNoCampo('codigo', 'O código tem pelo menos 6 números.');
      const { error } = await sb.auth.verifyOtp({ email:E.email, token, type:tipo });
      if (error) return erroNoCampo('codigo', semRede(error) ? traduzir(error) : `${traduzir(error)} Confira os números ou envie outro.`);
      tipo === 'recovery' ? passoSenhaNova() : concluir();
    });
  }
  /* mandar um e-mail: o link para entrar ou o da senha nova */
  function passoPedir(tipo) {
    const senha = tipo === 'recovery';
    desenhar({ titulo:senha ? 'Redefinir senha' : 'Receber link por e-mail', foco:'#email', corpo:`<form>${campoEmail()}${enviar('Enviar link')}</form>${elos(elo('Voltar', 'inicio'))}` });
    aoEnviar(async () => { const e = emailDe('email'); if (!e) return; E.email = e; if (await mandar(tipo)) passoCorreio(tipo); });
  }
  const AJUDA_SENHA = `Pelo menos ${SENHA_MINIMA} caracteres. Uma frase serve.`;
  const curta = v => { const f = SENHA_MINIMA - v.length; return !v ? 'Informe a senha.' : f > 0 ? `${f === 1 ? 'Falta 1 caractere' : `Faltam ${f} caracteres`}.` : ''; };
  async function passoSenhaNova(aviso) {
    const { data } = await sb.auth.getSession(); const s = data.session;
    if (!s) return passoEntrar(['erro', 'O link venceu. Solicite outro em Esqueci minha senha.']);
    E.email = s.user.email;
    /* com a segunda etapa ligada, o servidor só troca a senha depois do código */
    if (precisaDeCodigo(s)) return passoCodigo({ guia:'Necessário para trocar a senha.', depois:() => passoSenhaNova() });
    desenhar({ titulo:'Nova senha', info:'Os outros aparelhos conectados terão de entrar de novo.', guia:`Para ${s.user.email}.`, aviso, foco:'#nova', corpo:`<form>
      <input type="email" autocomplete="username" value="${esc(s.user.email)}" readonly hidden>
      ${campoSenha('nova', 'Nova senha', 'new-password', AJUDA_SENHA)}${enviar('Salvar')}</form>` });
    aoEnviar(async () => {
      const v = $('#nova').value; if (curta(v)) return erroNoCampo('nova', curta(v));
      const { error } = await sb.auth.updateUser({ password:v });
      if (error?.code === 'insufficient_aal') return passoCodigo({ guia:'Necessário para trocar a senha.', depois:() => passoSenhaNova() });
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
    desenhar({ titulo:'Código de verificação', guia, foco:'#codigo', corpo:`<form>${campoCodigo('Código do aplicativo autenticador', '6 números.')}${enviar('Confirmar')}</form>
      ${elos(sair ? elo('Voltar sem confirmar', 'desistir') : elo('Usar outra conta', 'outra'), elo('Perdi o aparelho', 'perdi'))}` });
    E.depois = depois || concluir; E.sairDoCodigo = sair;
    const c = $('#codigo'), f = aoEnviar(async () => {
      const r = await sso.confirmarCodigo(c.value);
      if (r.ok) return E.depois();
      erroNoCampo('codigo', { incompleto:'O código tem 6 números.', codigo_errado:'O código não confere. Espere o próximo e confira se a hora do celular é automática.' }[r.motivo] || traduzir(r.erro)); c.select();
    });
    c.addEventListener('input', () => { if (c.value.replace(/\D/g, '').length === 6) f.requestSubmit(); });
  }
  async function passoPerdi() {
    const { data } = await sb.auth.mfa.recoveryCodes.getStatus().catch(() => ({}));
    if (data?.remaining > 0 || data?.total > 0) {
      desenhar({ titulo:'Código de recuperação', info:'Um dos códigos guardados ao ligar a segunda etapa. Cada um vale uma vez.', foco:'#reserva', corpo:`<form>${campo({ id:'reserva', rotulo:'Código', extra:{ autocomplete:'off', autocapitalize:'none', spellcheck:'false' } })}${enviar('Continuar')}</form>${elos(elo('Voltar', 'codigo'), elo('Não tenho os códigos', 'semcodigos'))}` });
      return aoEnviar(async () => { const { error } = await sb.auth.mfa.recoveryCodes.verify({ code:$('#reserva').value.trim() }); if (error) return erroNoCampo('reserva', traduzir(error)); E.depois(); });
    }
    passoSemCodigos();
  }
  const passoSemCodigos = () => desenhar({ titulo:'Aparelho perdido', guia:'Solicite ao Depto. de Pessoal o desligamento da segunda etapa. Depois, entre com a senha e ligue-a no aparelho novo.',
    corpo:`${botao('Voltar', 'codigo')}${botao('Usar outra conta', 'outra')}` });

  /** Liga a segunda etapa: o aplicativo pediu e a pessoa ainda não tem. */
  async function passoAtivar() {
    desenhar({ titulo:'Ligar segunda etapa', guia:'Preparando.' });
    const { data:tem } = await sb.auth.mfa.listFactors();
    for (const f of (tem?.all || []).filter(x => x.factor_type === 'totp' && x.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId:f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType:'totp', friendlyName:'Aplicativo autenticador', issuer:'NeuroDynamics' });
    if (error) return desenhar({ titulo:'Ligar segunda etapa', aviso:['erro', traduzir(error)], corpo:botao('Tentar de novo', 'ativar', 'confirma') + botao(`Voltar ${D.ao}`, 'desistir') });
    const svg = data.totp.qr_code.slice(data.totp.qr_code.indexOf(',') + 1);
    desenhar({ titulo:'Ligar segunda etapa', info:'A segunda etapa é um código no celular, além da senha. Qualquer aplicativo autenticador serve.', guia:'Leia o código QR no aplicativo autenticador.', foco:'#codigo',
      corpo:`<img class="ent-qr" alt="Código QR para o aplicativo autenticador" src="data:image/svg+xml;charset=utf-8,${esc(encodeURIComponent(svg))}">
      <p class="n-ajuda">Sem câmera, digite esta chave:</p><code class="ent-chave">${esc((data.totp.secret.match(/.{1,4}/g) || []).join(' '))}</code>
      <form>${campoCodigo('Código do aplicativo autenticador', '6 números.')}${enviar('Ligar segunda etapa')}</form>${elos(elo('Agora não', 'desistir'))}` });
    aoEnviar(async () => {
      const code = $('#codigo').value.replace(/\D/g, ''); if (code.length !== 6) return erroNoCampo('codigo', 'O código tem 6 números.');
      const { error:e } = await sb.auth.mfa.challengeAndVerify({ factorId:data.id, code });
      if (e) return erroNoCampo('codigo', semRede(e) ? traduzir(e) : 'O código não confere. Espere o próximo.');
      const { data:r } = await sb.auth.mfa.recoveryCodes.generate().catch(() => ({}));
      if (!r?.codes?.length) return concluir();
      desenhar({ titulo:'Códigos de recuperação', guia:'Não aparecem de novo: guarde em papel ou no cofre. Sem o celular, cada um vale por uma entrada.', corpo:`<ul class="ent-reserva">${r.codes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${botao('Já guardei os códigos', 'concluir', 'confirma')}` });
    });
  }

  /* ---------------- convite ---------------- */

  const CONVITE = { vencido:'O convite venceu. Solicite outro a quem convidou.', usado:'Convite já usado. Entre com a conta criada.', cancelado:'Convite cancelado. Fale com o Depto. de Pessoal.', invalido:'O endereço do convite está incompleto. Abra o link do e-mail de novo.' };
  /* o banco mostra o e-mail do convite mascarado (m***@dominio): dá para avisar do engano antes de criar a conta */
  const combina = (email, mascara) => !mascara || new RegExp('^' + mascara.split(/[*•]+/).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i').test(email);

  async function passoConvite() {
    const { data, error } = await sb.rpc('convite_ler', { p_token:E.convite });
    if (error) return desenhar({ titulo:'Convite indisponível', aviso:['erro', error.code === 'PGRST202' ? 'Os convites ainda não estão ligados. Fale com o Depto. de Pessoal.' : SEM_RESPOSTA], corpo:botao('Tentar de novo', 'convite', 'confirma') + botao('Já tenho conta', 'inicio') });
    if (data?.status !== 'ok') { esquecerConvite(); return passoEntrar(['erro', CONVITE[data?.status] || CONVITE.invalido]); }
    E.oConvite = data; passoCriar(data);
  }
  /** Criar a conta: com convite, para o e-mail dele; sem, com o e-mail da ficha. */
  function passoCriar(convite) {
    if (!convite && cfg.disable_signup) return desenhar({ titulo:'Primeiro acesso por convite', guia:'O convite chega por e-mail. Se não chegou, solicite ao Depto. de Pessoal.', corpo:botao('Voltar', 'inicio') });
    const nome = String(convite?.nome || '').trim().split(/\s+/)[0];
    desenhar({ titulo:'Criar conta', guia:convite ? `Convite${nome ? ` para ${nome}` : ''}, enviado a ${convite.email}.` : '', foco:'#email', corpo:`<form>
      ${convite ? campoEmail('E-mail do convite') : campoEmail('E-mail da ficha', 'username', 'O da NeuroDynamics ou o pessoal, como está na ficha da equipe.')}${campoSenha('nova', 'Senha', 'new-password', AJUDA_SENHA)}${enviar('Criar conta')}</form>${elos(elo('Já tenho conta', 'inicio'))}<div id="outras" data-criar="1"></div>` });
    outrasEntradas();
    aoEnviar(async () => {
      const email = emailDe('email'), v = $('#nova').value; if (!email) return;
      if (convite && !combina(email, convite.email)) return erroNoCampo('email', `O convite foi para ${convite.email}. Use esse e-mail ou solicite outro convite.`);
      if (curta(v)) return erroNoCampo('nova', curta(v));
      E.email = email; anotar();
      const { data:r, error:e } = await sb.auth.signUp({ email, password:v, options:{ emailRedirectTo:enderecoDeVolta() } });
      /* o servidor não diz que o e-mail já existe: devolve uma pessoa sem identidade */
      const jaTem = /already|user_exists/i.test(`${e?.code} ${e?.message}`) || (r?.user && !r.user.identities?.length && !r.session);
      if (jaTem) return passoEntrar(['info', convite ? 'Este e-mail já tem conta. Entre com ela para vincular o convite.' : 'Este e-mail já tem conta. Entre com ela ou redefina a senha.']);
      if (e) return /password/.test(e.code) ? erroNoCampo('nova', traduzir(e)) : avisar('erro', traduzir(e));
      r.session ? concluir() : passoCorreio('signup');
    });
  }
  function esquecerConvite() { E.convite = E.oConvite = null; limpo.hash = ''; history.replaceState(null, '', limpo.href.replace(/#$/, '')); }
  /** Liga a conta à ficha. Devolve true quando pode seguir. */
  async function aceitarConvite() {
    const { data, error } = await sb.rpc('convite_aceitar', { p_token:E.convite });
    const st = error ? 'falhou' : data?.status;
    if (st === 'ok') { esquecerConvite(); return true; }
    if (st === 'falhou') { desenhar({ titulo:'Convite não vinculado', guia:'Conta pronta, convite pendente.', aviso:['erro', SEM_RESPOSTA], corpo:botao('Tentar de novo', 'concluir', 'confirma') }); return false; }
    const texto = st === 'outro_email' ? `O convite foi para outro e-mail${E.oConvite ? `, ${E.oConvite.email}` : ''}. A conta conectada é ${E.email}.`
      : st === 'ja_vinculada' ? 'Esta conta ou esta ficha já está vinculada a outra. Se não foi você, fale com o Depto. de Pessoal.' : st === 'conta_bloqueada' ? 'Conta bloqueada. Fale com o Depto. de Pessoal.' : CONVITE[st] || CONVITE.invalido;
    if (st !== 'outro_email') esquecerConvite();
    desenhar({ titulo:'Convite não vinculado', guia:texto, corpo:botao(`Continuar ${D.no}`, 'seguir', 'confirma') + botao('Usar outra conta', 'outra') });
    return false;
  }

  /* ---------------- depois que o servidor aceitou ---------------- */

  /** O fim de toda entrada: segunda etapa, cookie, convite, ficha, nível e a volta. */
  async function concluir() {
    if (parou) return; cancelarChave();
    const { data, error } = await sb.auth.getSession(), s = data?.session;
    if (!s) return passoEntrar(['erro', error ? traduzir(error) : 'A entrada não terminou. Tente de novo.']);
    E.email = s.user.email;
    if (precisaDeCodigo(s)) return passoCodigo();
    await sso.loja.soltar(); await sso.loja.usoComum(E.comum);
    if (E.convite && !(await aceitarConvite())) return;
    if (!(await temFicha(s))) return;
    if (E.nivel === 'aal2') { const n = await sso.exigirNivel('aal2', { ir:false }); if (!n.ok || E.refazer) { E.refazer = false; return n.motivo === 'sem_segunda_etapa' ? passoAtivar() : passoCodigo({ guia:'Este passo exige a segunda etapa.', sair:true }); } }
    seguir();
  }
  /** Conta sem ficha: diz com quem está, em vez de abrir uma plataforma vazia. Na dúvida, deixa passar: quem barra é o banco. */
  async function temFicha(s) {
    const limite = p => Promise.race([Promise.resolve(p).catch(() => ({})), new Promise(f => setTimeout(f, 4000, {}))]);
    const { data:sit } = await limite(sb.rpc('conta_situacao'));
    if (sit && sit.status !== 'sem_ficha') return true;
    if (!sit) {   /* o banco ainda sem a 3.0 */
      const { data:p, error } = await limite(sb.from('perfis').select('registro').eq('id', s.user.id).maybeSingle());
      if (error || p === undefined || p?.registro) return true;
    }
    const { data:lb } = await limite(sb.rpc('labbio_eu'));   /* gestor do LABBIO é de fora: não tem ficha mesmo */
    if (['ok', 'convidado', 'revogado', 'admin'].includes(lb?.status)) return true;
    passoSemFicha(sit); return false;
  }
  function passoSemFicha(sit) {
    const quem = (sit?.contatos || []).map(p => p.nome), gente = quem.length ? ` (${quem.join(', ')})` : '', titulo = 'Conta sem ficha';
    const pe = botao('Usar outra conta', 'outra') + elos(elo(`Continuar ${D.no} mesmo assim`, 'seguir'));
    if (!sit) return desenhar({ titulo, guia:`${E.email} não está vinculado a uma pessoa da equipe. Solicite o vínculo ao Depto. de Pessoal ou entre com o e-mail do convite.`, corpo:pe });
    if (sit.pedido) return desenhar({ titulo:'Solicitação enviada', info:'Com o vínculo feito, entre de novo.', guia:`Enviada ${UI.quando(sit.pedido.em)}, com o Depto. de Pessoal${gente}.`, corpo:pe });
    desenhar({ titulo, guia:`${E.email} não está vinculado a uma pessoa da equipe. Quem vincula: Depto. de Pessoal${gente}.`, aviso:sit.recusa ? ['atencao', `Solicitação anterior recusada: ${sit.recusa.motivo}`] : null, foco:'#nome',
      corpo:`<form>${campo({ id:'nome', rotulo:'Nome completo', extra:{ autocomplete:'name' } })}${campo({ id:'mensagem', rotulo:'Recado', opcional:true, linhas:2, exemplo:'Entrei no Firmware nesta semana' })}${enviar('Solicitar vínculo')}</form>${pe}` });
    aoEnviar(async () => {
      const nome = $('#nome').value.trim(); if (nome.length < 3) return erroNoCampo('nome', 'Informe o nome completo.');
      const { data, error } = await sb.rpc('conta_pedir_vinculo', { p:{ nome, mensagem:$('#mensagem').value.trim() } });
      if (error) return avisar('erro', SEM_RESPOSTA);
      if (data.status === 'ja_vinculada') return concluir();
      if (data.status !== 'ok') return avisar('erro', data.status === 'conta_bloqueada' ? 'Conta bloqueada. Fale com o Depto. de Pessoal.' : 'Solicitação não aceita. Confira o nome e tente de novo.');
      passoSemFicha({ ...sit, pedido:{ nome, em:new Date().toISOString() } });
    });
  }
  function seguir() {
    parou = true; guardar(localStorage, GUARDA, null); guardar(sessionStorage, IDA, { href:E.destino.href, nivel:E.nivel, em:Date.now() });
    desenhar({ titulo:`Abrindo ${E.destino.nome}`, corpo:`<a class="btn ghost grande cheio" href="${esc(E.destino.href)}">Continuar ${D.no}</a>` });
    location.replace(E.destino.href);
  }

  /** Já há sessão neste navegador: confere no servidor e segue, ou oferece a escolha. */
  async function comSessao({ perguntar } = {}) {
    if (parou) return;
    const { data, error } = await sb.auth.getUser();
    if (!data?.user) {
      if (semRede(error)) return desenhar({ titulo:'Sessão não conferida', aviso:['erro', traduzir(error)], corpo:botao('Tentar de novo', 'recarregar', 'confirma') + botao(`Continuar ${D.no}`, 'seguir') });
      await sb.auth.signOut({ scope:'local' }).catch(() => {}); return comecar(MOTIVO.expirou);
    }
    E.email = data.user.email;
    const ida = guardado(sessionStorage, IDA), laco = (E.temVolta || E.nivel) && ida && ida.href === E.destino.href && ida.nivel === E.nivel && Date.now() - ida.em < 15000;
    /* a plataforma devolveu em seguida, pedindo o nível que já estava em dia: vale um código novo */
    if (laco && E.nivel) { E.refazer = true; return concluir(); }
    if (!perguntar && !laco && !E.convite && (E.temVolta || E.nivel)) return concluir();
    const nome = data.user.user_metadata?.nome || data.user.user_metadata?.full_name;
    desenhar({ titulo:'Conta conectada', guiaHtml:`${nome ? `${esc(nome)}, com ` : 'Com '}<b>${esc(E.email)}</b>.`,
      aviso:laco ? ['atencao', 'A plataforma devolveu a entrada logo em seguida. Se acontecer outra vez, use outra conta.'] : null,
      corpo:botao(E.convite ? 'Vincular convite a esta conta' : `Continuar ${D.no}`, 'concluir', 'confirma') + botao('Usar outra conta', 'outra') });
  }
  async function outraConta() { await sso.sair({ ir:false }); E.email = ''; E.oConvite = null; comecar(); }
  const comecar = aviso => E.convite && !aviso ? passoConvite() : passoEntrar(aviso);

  /* ---------------- a volta do Google e dos e-mails ---------------- */

  async function receberVolta() {
    if (volta.erro) {
      const cancelou = /access_denied/.test(volta.erro) && !/otp|expired|hook|convite|ficha/i.test(`${volta.erro} ${volta.texto}`);
      return comecar(['erro', cancelou ? 'Entrada com Google cancelada.' : /otp_expired|expired/i.test(`${volta.erro} ${volta.texto}`) ? 'O link venceu ou já foi usado. Solicite outro.' : traduzir({ code:volta.erro, message:volta.texto })]);
    }
    if (volta.hash) {
      /* espera um clique: o antivírus do e-mail abre os links antes da pessoa e gastaria este */
      const nova = volta.tipo === 'recovery';
      desenhar({ titulo:nova ? 'Redefinir senha' : 'Continuar entrada', corpo:botao('Continuar', 'hash', 'confirma') });
      return;
    }
    const r = volta.codigo ? await sb.auth.exchangeCodeForSession(volta.codigo, volta.fluxo ? { flowId:volta.fluxo } : undefined)
      : await sb.auth.setSession({ access_token:volta.acesso, refresh_token:volta.renova || '' });
    if (r.error) return comecar(['erro', semRede(r.error) ? traduzir(r.error) : volta.codigo && /verifier|flow_state/i.test(`${r.error.name} ${r.error.code} ${r.error.message}`) ? 'O link só abre no navegador em que foi solicitado. Solicite outro.' : 'O link venceu ou já foi usado. Solicite outro.']);
    if (r.data.redirectType === 'recovery' || volta.tipo === 'recovery') return passoSenhaNova();
    volta.codigo ? concluir() : conferirQuem();
  }
  async function usarHash() {
    const { error } = await sb.auth.verifyOtp({ type:volta.tipo || 'email', token_hash:volta.hash });
    if (error) return semRede(error) ? avisar('erro', traduzir(error)) : comecar(['erro', 'O link venceu ou já foi usado. Solicite outro.']);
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
        recarregar:() => location.reload(), inicio:() => passoEntrar(), primeiro:() => E.convite ? passoConvite() : passoCriar(),
        mostrar:() => { const i = $('#' + bt.dataset.alvo), ver = i.type === 'password'; i.type = ver ? 'text' : 'password'; bt.textContent = ver ? 'Ocultar' : 'Mostrar'; bt.setAttribute('aria-pressed', ver); i.focus(); },
        link:() => passoPedir('email'), esqueci:() => passoPedir('recovery'), reenviar:async () => { if (await mandar(E.correio, bt)) passoCorreio(E.correio, ['ok', 'Link reenviado. Só o último vale.']); },
        google:() => NRO.ocupado(bt, irAoGoogle), chave:() => NRO.ocupado(bt, usarChave), hash:() => NRO.ocupado(bt, usarHash),
        perdi:passoPerdi, semcodigos:passoSemCodigos, codigo:() => passoCodigo({ depois:E.depois, sair:E.sairDoCodigo }), ativar:() => passoAtivar(),
        convite:() => NRO.ocupado(bt, passoConvite), concluir:() => NRO.ocupado(bt, concluir), seguir, desistir:() => { E.nivel = null; seguir(); }, outra:() => NRO.ocupado(bt, outraConta),
      }[bt.dataset.ir];
      try { await faz?.(); } catch (e) { console.error(e); avisar('erro', NAO_DEU); }
    });
  }

  /* ---------------- o clipe do site, só onde ele cabe ---------------- */

  function filme() {
    const v = $('#filme'), bt = $('#pausa'), calmo = matchMedia('(prefers-reduced-motion: reduce)'), rede = navigator.connection;
    if (!matchMedia('(min-width: 901px)').matches || calmo.matches || rede?.saveData || /2g/.test(rede?.effectiveType || '')) return;
    const tocar = sim => { sim ? v.play().catch(() => {}) : v.pause(); bt.textContent = sim ? 'Pausar vídeo' : 'Tocar vídeo'; };
    v.src = 'https://neurodynamics.dev/media/hero/v2/05' + (v.canPlayType('video/webm; codecs="vp9"') ? '.webm' : '.mp4');
    v.addEventListener('error', () => { v.removeAttribute('src'); bt.hidden = true; }, { once:true });
    v.addEventListener('playing', () => { bt.hidden = false; }, { once:true });
    bt.addEventListener('click', () => tocar(v.paused)); calmo.addEventListener('change', () => { if (calmo.matches) tocar(false); });
    tocar(true);
  }

  /* ---------------- começo ---------------- */

  ligarCliques(); filme();
  /* o que o servidor aceita chega depois da tela: os botões entram embaixo, sem empurrar nada */
  fetch(`${NROSSO.PADRAO.url}/auth/v1/settings`, { headers:{ apikey:NROSSO.PADRAO.chave } }).then(r => r.ok ? r.json() : {}).then(c => {
    cfg = c || {}; outrasEntradas(); if ($('#senha')) esperarChave();
  }).catch(() => {});
  (async () => {
    if (voltando) return receberVolta();
    const s = await sso.sessao();
    return s ? comSessao() : comecar();
  })().catch(e => { console.error(e); desenhar({ titulo:'Entrada indisponível', aviso:['erro', NAO_DEU], corpo:botao('Tentar de novo', 'recarregar', 'confirma') }); });
})();
