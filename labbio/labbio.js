/* ============================================================
   PAINEL DO LABBIO (/labbio, ficha L2)
   Página própria dos gestores do LABBIO. A conta deles é externa: o
   banco só deixa chamar funções labbio_* (contrato em
   fichas/CONTRATO-LABBIO.md). Por isso esta página não lê tabela
   nenhuma e não carrega a casca do portal. As peças de tela vêm da
   biblioteca (../ui/nro-ui.js: UI e NRO).

   Rotas (hash): #/ início, #/membros, #/solicitacoes, #/checkins,
   #/treinamentos, #/agenda, #/gestores e #/aceitar?c=<token> (o link
   do convite).
   ============================================================ */
/* 'implicit': o link do e-mail abre em qualquer aparelho, não só no que o pediu */
const sb = NROSSO.cliente({ fluxo:'implicit' });
const $ = s => document.querySelector(s);
const esc = UI.esc, ic = UI.ic;
const fmtDT = d => d ? new Date(d).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '';
const TOKEN_OK = /^[0-9a-f]{48}$/;
const CHAVE_CONVITE = 'nd.labbio.convite';

const lab = { eu:null, sessao:null, gestores:null };

const NAV = [['', 'Início'], ['membros', 'Membros'], ['solicitacoes', 'Solicitações'], ['checkins', 'Check-ins'],
             ['treinamentos', 'Treinamentos'], ['agenda', 'Agenda'], ['gestores', 'Gestores']];

/* ---------------- utilidades de tela ---------------- */
const toast = (msg, erro) => NRO.recado(msg, { erro });
const estado = {
  carregando: n => `<div class="n-superficie" aria-busy="true">${UI.esqueleto(n || 4)}</div>`,
  vazio: texto => `<div class="n-superficie">${UI.vazio({ texto })}</div>`,
  erro: (texto, acao) => UI.nota('erro', `<p>${esc(texto)}</p>${acao ? `<div class="n-acoes">${acao}</div>` : ''}`)
};
const deNovo = fn => `<button class="btn ghost" type="button" onclick="${esc(fn)}">Tentar de novo</button>`;
/* o título leva o foco a cada troca de tela */
const cabecalho = op => UI.cab({ ...op, id:'lb-h1' }).replace('id="lb-h1"', 'id="lb-h1" tabindex="-1"');
const marcas = () => `<span class="lb-marcas"><span class="lb-logo" role="img" aria-label="LABBIO"></span><span class="lb-sep" aria-hidden="true"></span>
  <img class="lb-nro lb-nro-escuro" src="../studio/nro-imagotipo-branco.png" alt="NeuroDynamics"><img class="lb-nro lb-nro-claro" src="../studio/nro-imagotipo.png" alt="NeuroDynamics"></span>`;
const recorte = (dado, itens, atual, rotulo) => `<div class="n-recorte" role="group" aria-label="${esc(rotulo)}">${itens.map(([k, l]) =>
  `<button type="button" data-${dado}="${esc(k)}" aria-pressed="${k === atual}">${esc(l)}</button>`).join('')}</div>`;
const ligarRecorte = (dado, fn) => document.querySelectorAll(`[data-${dado}]`).forEach(b => b.onclick = () => {
  document.querySelectorAll(`[data-${dado}]`).forEach(x => x.setAttribute('aria-pressed', String(x === b))); fn(b.dataset[dado]); });

/* a tabela da biblioteca: no celular cada linha vira um item. colunas: [nome, papel, classe];
   papel 'nome' fica em cima, 'fim' à direita dele, 'rot' leva o nome da coluna, 'marca' é a caixa de seleção */
function tabela({ id, rotulo, colunas, linhas, cabeca = {} }){
  const cls = c => [c[1] === 'marca' ? 'n-tab-marca' : 'c-' + (c[1] || 'sub'), c[2]].filter(Boolean).join(' ');
  return `<div class="n-tab"><table class="n-tabela" role="table" id="${id}" aria-label="${esc(rotulo)}"><thead role="rowgroup"><tr role="row">${colunas.map((c, i) =>
      `<th role="columnheader" scope="col"${c[1] === 'marca' ? ' class="n-tab-marca"' : ''}>${cabeca[i] ?? esc(c[0])}</th>`).join('')}</tr></thead>
    <tbody role="rowgroup">${linhas.map(l => `<tr role="row"${l.classe ? ` class="${l.classe}"` : ''} ${l.dados || ''}>${colunas.map((c, i) =>
      `<td role="cell" class="${cls(c)}"${c[1] === 'rot' && l.celulas[i] ? ` data-r="${esc(c[0])}"` : ''}>${l.celulas[i] ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/* uma janela com formulário. aoEnviar devolve true quando deu certo, o texto do erro, ou nada (o campo já mostrou) */
function janelaForm({ pf, titulo, texto, corpo, botao, perigo, aoEnviar }){
  const d = NRO.janela(`<h3>${esc(titulo)}</h3>${texto ? `<p>${esc(texto)}</p>` : ''}<form class="lb-jan" novalidate>${corpo}
    <p class="n-erro" id="${pf}-msg" role="alert"></p>
    <div class="n-acoes"><button class="btn" type="button" data-fecha="">Cancelar</button>
      <button class="btn solid${perigo ? ' perigo' : ''}" type="submit" id="${pf}-ok">${esc(botao)}</button></div></form>`, { tamanho:'pequena' });
  d.querySelector('form').onsubmit = ev => {
    ev.preventDefault(); const bt = d.querySelector(`#${pf}-ok`), m = d.querySelector(`#${pf}-msg`);
    if (bt.getAttribute('aria-busy') === 'true') return;
    m.textContent = '';
    NRO.ocupado(bt, async () => { const r = await aoEnviar(d); if (r === true) d.close(); else if (r) m.textContent = r; });
  };
  return d;
}

/* ---------------- a rota ---------------- */
function rota(){
  const h = (location.hash || '#/').replace(/^#\/?/, '');
  const [cam, q = ''] = h.split('?');
  const [sec = '', sub = ''] = cam.split('/');
  return { sec, sub, q:new URLSearchParams(q) };
}

/* 'admin': o admin do SOMA, com a própria conta de membro (não é gestor nem conta externa) */
const PODE_ENTRAR = ['ok', 'admin'];
/* toda chamada passa por aqui: sem_permissao no meio do uso pode ser revogação */
async function rpc(nome, args){
  const { data, error } = await sb.rpc(nome, args || {});
  if (error) throw error;
  if (data?.status === 'sem_permissao' && nome !== 'labbio_eu'){
    const eu = await sb.rpc('labbio_eu').then(r => r.data, () => null);
    if (!PODE_ENTRAR.includes(eu?.status)){ telaAcesso(eu?.status || 'revogado'); throw new Error('sem_acesso'); }
  }
  return data;
}

/* ---------------- entrada ---------------- */
async function iniciar(){
  const r = rota();
  if (r.sec === 'aceitar'){
    const t = r.q.get('c') || '';
    if (TOKEN_OK.test(t)) try { localStorage.setItem(CHAVE_CONVITE, t); } catch(_){}
  }
  try { lab.sessao = (await sb.auth.getSession())?.data?.session || null; } catch(_){ lab.sessao = null; }
  const convite = r.sec === 'aceitar' ? (r.q.get('c') || '') : (() => { try { return localStorage.getItem(CHAVE_CONVITE) || ''; } catch(_){ return ''; } })();
  if (!lab.sessao) return r.sec === 'aceitar' ? telaConvite(convite) : telaLogin();
  if (convite && (r.sec === 'aceitar' || lab.eu == null)) { const ok = await aceitar(convite); if (!ok) return; }
  await carregarEu();
}

async function carregarEu(){
  let eu = null;
  try { eu = (await sb.rpc('labbio_eu')).data; } catch(_){ eu = null; }
  if (!PODE_ENTRAR.includes(eu?.status)) return telaAcesso(eu?.status || 'erro');
  lab.eu = eu.gestor;
  $('#lb-topo').hidden = false;
  $('#lb-eu-nome').textContent = lab.eu?.nome || '';
  // o admin volta ao SOMA em vez de sair: sair encerraria a sessão do portal também
  $('#lb-voltar').hidden = !lab.eu?.admin; $('#lb-sair-bt').hidden = !!lab.eu?.admin;
  if (rota().sec === 'aceitar') history.replaceState(null, '', location.pathname + '#/');
  desenhar();
}

function pintar(html){ const m = $('#lb-main'); m.removeAttribute('aria-busy'); m.innerHTML = html; }
function telaEntrada(html){
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('#lb-topo').hidden = true;
  pintar(`<div class="lb-entrada">${marcas()}<section class="n-superficie">${html}</section></div>`);
}
const EMAIL_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
function telaLogin(msg){
  telaEntrada(`<h1>Painel do LABBIO</h1>
    <form id="f-entrar" novalidate>
      ${UI.campo({ id:'l-email', rotulo:'E-mail', tipo:'email', extra:{ autocomplete:'username' } })}
      ${UI.campo({ id:'l-senha', rotulo:'Senha', tipo:'password', extra:{ autocomplete:'current-password' } })}
      <p class="lb-msg" id="l-msg" role="status">${esc(msg || '')}</p>
      <button class="btn solid grande" type="submit" id="l-btn">Entrar</button>
    </form>
    <button type="button" class="lb-lk" id="l-esqueci">Esqueci minha senha</button>`);
  $('#f-entrar').onsubmit = entrar;
  $('#l-esqueci').onclick = esqueci;
}
async function entrar(ev){
  ev.preventDefault();
  const bt = $('#l-btn'), m = $('#l-msg'); bt.disabled = true; m.textContent = ''; m.classList.remove('ruim');
  try {
    const { error } = await sb.auth.signInWithPassword({ email:$('#l-email').value.trim(), password:$('#l-senha').value });
    if (error){
      m.classList.add('ruim');
      m.textContent = error.code === 'email_not_confirmed' || /not confirmed/i.test(error.message || '')
        ? 'E-mail ainda não confirmado. Abra o link que chegou na sua caixa de entrada.' : 'E-mail ou senha incorretos.';
      return;
    }
    await iniciar();
  } catch(_){ m.classList.add('ruim'); m.textContent = 'Não foi possível entrar. Confira a conexão e tente de novo.'; }
  finally { if (document.body.contains(bt)) bt.disabled = false; }
}
async function esqueci(){
  const email = $('#l-email').value.trim(), m = $('#l-msg');
  if (!EMAIL_OK.test(email)) return UI.erroNoCampo('l-email', 'Informe o e-mail da conta.');
  UI.erroNoCampo('l-email', '');
  try { await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/labbio/' }); } catch(_){}
  m.classList.remove('ruim'); m.textContent = 'Se houver uma conta com este e-mail, o link para criar a senha nova chega em instantes.';
}

/* o convite: criar a conta (ou entrar) e aceitar */
const MOTIVO_CONVITE = {
  invalido:'Este convite não vale mais. Solicite um novo.',
  usado:'Este convite já foi usado. Entre com a sua conta.',
  expirado:'O convite venceu. Solicite um novo a quem convidou.',
  email_diferente:'Entre com o mesmo e-mail que recebeu o convite.',
  conta_de_membro:'Esta é uma conta do portal da equipe. Crie outra, com o e-mail do convite.'
};
function telaConvite(token, msg){
  if (!TOKEN_OK.test(token || '')) return telaEntrada(`<h1>Convite</h1><p class="lead">${esc(MOTIVO_CONVITE.invalido)}</p>`);
  telaEntrada(`<h1>Convite para o painel do LABBIO</h1>
    <form id="f-criar" novalidate>
      ${UI.campo({ id:'c-nome', rotulo:'Nome', extra:{ autocomplete:'name' } })}
      ${UI.campo({ id:'c-email', rotulo:'E-mail', tipo:'email', ajuda:'O mesmo que recebeu o convite.', extra:{ autocomplete:'email' } })}
      ${UI.campo({ id:'c-senha', rotulo:'Senha', tipo:'password', ajuda:'8 caracteres ou mais.', extra:{ autocomplete:'new-password' } })}
      ${UI.campo({ id:'c-senha2', rotulo:'Senha, de novo', tipo:'password', extra:{ autocomplete:'new-password' } })}
      <p class="lb-msg${msg ? ' ruim' : ''}" id="c-msg" role="status">${esc(msg || '')}</p>
      <button class="btn solid grande" type="submit" id="c-btn">Criar conta</button>
    </form>
    <button type="button" class="lb-lk" id="c-entrar">Já tenho conta</button>`);
  $('#f-criar').onsubmit = ev => criarConta(ev, token);
  $('#c-entrar').onclick = () => telaLogin();
}
async function criarConta(ev, token){
  ev.preventDefault();
  const m = $('#c-msg'), bt = $('#c-btn'), s1 = $('#c-senha').value, s2 = $('#c-senha2').value;
  const ruim = t => { m.classList.add('ruim'); m.textContent = t; };
  ['c-nome', 'c-email', 'c-senha', 'c-senha2'].forEach(c => UI.erroNoCampo(c, '')); m.textContent = '';
  if (!$('#c-nome').value.trim()) return UI.erroNoCampo('c-nome', 'Informe o nome.');
  if (!EMAIL_OK.test($('#c-email').value.trim())) return UI.erroNoCampo('c-email', 'Informe um e-mail válido.');
  if (s1.length < 8) return UI.erroNoCampo('c-senha', 'Use 8 caracteres ou mais.');
  if (s1 !== s2) return UI.erroNoCampo('c-senha2', 'As duas senhas não são iguais.');
  bt.disabled = true;
  try {
    const { data, error } = await sb.auth.signUp({ email:$('#c-email').value.trim(), password:s1,
      options:{ data:{ nome:$('#c-nome').value.trim() }, emailRedirectTo: location.href } });
    if (error) return ruim(/registered|exists/i.test(error.message || '') ? 'Este e-mail já tem conta: entre com ela.' : 'Não foi possível criar a conta. Tente de novo.');
    if (!data?.session){ m.classList.remove('ruim'); m.textContent = 'Conta criada. Confirme pelo link que chegou no seu e-mail e volte por ele.'; return; }
    await iniciar();
  } catch(_){ ruim('Não foi possível criar a conta. Confira a conexão e tente de novo.'); }
  finally { if (document.body.contains(bt)) bt.disabled = false; }
}
async function aceitar(token){
  let d = null;
  try { d = (await sb.rpc('labbio_aceitar', { p_token:token })).data; } catch(_){ d = null; }
  if (d?.status === 'ok'){
    try { localStorage.removeItem(CHAVE_CONVITE); } catch(_){}
    toast('Bem-vindo ao painel do LABBIO.');
    return true;
  }
  /* convite que já não vale não fica preso no navegador */
  if (['invalido', 'usado', 'expirado'].includes(d?.status)) try { localStorage.removeItem(CHAVE_CONVITE); } catch(_){}
  if (rota().sec !== 'aceitar' && d?.status === 'usado') return true;
  telaEntrada(`<h1>Convite</h1><p class="lead">${esc(MOTIVO_CONVITE[d?.status] || 'Não foi possível aceitar o convite. Tente de novo em instantes.')}</p>
    <div class="n-acoes"><button class="btn" type="button" onclick="labSair()">Sair</button></div>`);
  return false;
}

function telaAcesso(status){
  const txt = {
    convidado:['Convite pendente', 'O convite não foi aceito. Abra o link que chegou no seu e-mail.'],
    revogado:['Acesso encerrado', 'Seu acesso ao painel do LABBIO foi encerrado.'],
    nao_gestor:['Conta do portal', 'Esta conta é do portal da equipe, não do painel do LABBIO.']
  }[status] || ['Painel do LABBIO', 'Não foi possível conferir o seu acesso. Tente de novo em instantes.'];
  telaEntrada(`<h1>${esc(txt[0])}</h1><p class="lead" id="lb-acesso">${esc(txt[1])}</p>
    <div class="n-acoes">${status === 'nao_gestor' ? '<a class="btn solid" href="../">Abrir o portal da equipe</a>' : ''}
      <button class="btn" type="button" onclick="labSair()">Sair</button></div>`);
}
async function labSair(){
  try { await sb.auth.signOut({ scope:'local' }); } catch(_){}
  lab.eu = null; lab.sessao = null;
  history.replaceState(null, '', location.pathname + '#/');
  telaLogin();
}

/* ---------------- o painel ---------------- */
function desenhar(){
  if (!lab.eu) return;
  const r = rota(), sec = NAV.some(([k]) => k === r.sec) ? r.sec : '';
  $('#lb-nav').innerHTML = NAV.map(([k, l]) => `<a href="#/${k}"${k === sec ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('');
  $('#lb-topo').classList.remove('aberto'); $('#lb-menu-bt').setAttribute('aria-expanded', 'false');
  ({ '':pgInicio, gestores:pgGestores, membros:pgMembros, checkins:pgCheckins, treinamentos:pgTreinamentos, solicitacoes:pgSolicitacoes, agenda:pgAgenda }[sec])(sec, r.sub);
}

/* gestores: a lista, o convite, a estrela e a revogação */
const SIT = { ativo:['aprovado', 'Ativo'], convidado:['espera', 'Convidado'], revogado:['cancelado', 'Revogado'] };
const marcaSit = s => { const [chave, t] = SIT[s] || ['cancelado', s]; return UI.estado(chave, t); };
async function pgGestores(){
  pintar(cabecalho({ titulo:'Gestores', info:'A estrela marca o responsável principal.' }) + `<div id="lb-gest">${estado.carregando(2)}</div>`);
  try {
    const d = await rpc('labbio_gestores_lista');
    if (d?.status !== 'ok') throw new Error(d?.status || 'falhou');
    lab.gestores = d.gestores || [];
    desenharGestores();
  } catch(e){
    if (e.message === 'sem_acesso') return;
    $('#lb-gest').innerHTML = estado.erro('Não foi possível carregar os gestores.', deNovo('pgGestores()'));
  }
}
function desenharGestores(){
  const el = $('#lb-gest'); if (!el) return;
  const podeAcoes = !!(lab.eu?.principal || lab.eu?.admin);  // o banco deixa o admin passar a estrela e revogar
  const gs = lab.gestores;
  el.innerHTML = (gs.length ? tabela({ id:'lb-gest-tabela', rotulo:'Gestores do painel',
      colunas:[['Nome', 'nome'], ['E-mail'], ['Situação', 'fim'], ['Convidado por', 'rot'], ['Aceito em', 'rot'], ['Último acesso', 'rot'], ...(podeAcoes ? [['Ações', 'acao']] : [])],
      cabeca:{ 6:'<span class="sr">Ações</span>' },
      linhas:gs.map(g => ({ dados:`data-g="${esc(g.id)}"`, celulas:[
        `<span class="lb-gestor">${esc(g.nome)}${g.principal ? `${ic('estrela', 'ic-estrela')}<span class="sr">(Responsável principal)</span>` : ''}</span>`,
        esc(g.email), marcaSit(g.situacao), esc(g.convidado_por || ''), fmtDT(g.aceito_em), fmtDT(g.ultimo_acesso) || 'Nunca',
        ...(podeAcoes ? [g.situacao === 'revogado' ? '' : `<span class="lb-acoes">
          ${g.situacao === 'ativo' && !g.principal ? `<button class="btn ghost" type="button" onclick="labEstrela('${esc(g.id)}')">Passar a estrela</button>` : ''}
          <button class="btn ghost" type="button" onclick="labRevogar('${esc(g.id)}')">Revogar</button></span>`] : [])] })) }) : estado.vazio('Nenhum gestor.'))
    + UI.secao({ titulo:'Novo convite', corpoHtml:`<form class="lb-form-linha" id="f-convidar" novalidate>
      ${UI.campo({ id:'cv-nome', rotulo:'Nome', extra:{ autocomplete:'off' } })}
      ${UI.campo({ id:'cv-email', rotulo:'E-mail', tipo:'email', extra:{ autocomplete:'off' } })}
      <button class="btn solid" type="submit" id="cv-btn">Enviar convite</button>
    </form><p class="lb-msg" id="cv-msg" role="status"></p>` });
  $('#f-convidar').onsubmit = convidar;
}
const MOTIVO_CONVIDAR = {
  email_invalido:'Informe um e-mail válido.', nome_obrigatorio:'Informe o nome de quem vai receber o convite.',
  email_de_membro:'Este e-mail é de um membro da NeuroDynamics. Use outro e-mail para o painel.',
  ja_ativo:'Esta pessoa já é gestora do painel.'
};
async function convidar(ev){
  ev.preventDefault();
  const m = $('#cv-msg'), bt = $('#cv-btn'), email = $('#cv-email').value.trim();
  bt.disabled = true; m.classList.remove('ruim'); m.textContent = '';
  try {
    const d = await rpc('labbio_convidar', { p_email:email, p_nome:$('#cv-nome').value.trim() });
    if (d?.status !== 'ok'){ m.classList.add('ruim'); m.textContent = MOTIVO_CONVIDAR[d?.status] || 'Não foi possível enviar o convite. Tente de novo.'; return; }
    toast(`Convite enviado para ${email}.`);
    await pgGestores();
  } catch(e){ if (e.message !== 'sem_acesso'){ m.classList.add('ruim'); m.textContent = 'Não foi possível enviar o convite. Tente de novo.'; } }
  finally { if (document.body.contains(bt)) bt.disabled = false; }
}
async function labEstrela(id){
  const g = lab.gestores.find(x => x.id === id); if (!g) return;
  if (!await NRO.perguntar({ titulo:`Passar a estrela para ${g.nome}?`, texto:'O responsável principal passa a estrela e revoga gestores.', botao:'Passar a estrela' })) return;
  try {
    const d = await rpc('labbio_principal', { p_id:id });
    if (d?.status !== 'ok') return toast(d?.status === 'invalido' ? 'Só um gestor ativo pode receber a estrela.' : 'Não foi possível passar a estrela. Tente de novo.', true);
    toast(`${g.nome} agora é o responsável principal.`);
    const eu = (await sb.rpc('labbio_eu')).data; if (PODE_ENTRAR.includes(eu?.status)) lab.eu = eu.gestor;
    pgGestores();
  } catch(e){ if (e.message !== 'sem_acesso') toast('Não foi possível passar a estrela. Tente de novo.', true); }
}
function labRevogar(id){
  const g = lab.gestores.find(x => x.id === id); if (!g) return;
  janelaForm({ pf:'rv', titulo:`Revogar o acesso de ${g.nome}?`, texto:'O acesso ao painel do LABBIO acaba na hora.', botao:'Revogar', perigo:true,
    corpo:UI.campo({ id:'rv-motivo', rotulo:'Motivo', linhas:3, opcional:true }), aoEnviar: async d => {
      try {
        const r = await rpc('labbio_revogar', { p_id:id, p_motivo:$('#rv-motivo').value.trim() || null });
        if (r?.status === 'transfira_antes') return 'Passe a estrela para outro gestor antes de sair.';
        if (r?.status !== 'ok') return 'Não foi possível revogar. Tente de novo.';
        d.close(); toast(`Acesso de ${g.nome} revogado.`);
        if (g.id === lab.eu?.id) carregarEu(); else pgGestores();
      } catch(e){ if (e.message !== 'sem_acesso') return 'Não foi possível revogar. Tente de novo.'; }
    } });
}

/* ============================================================
   CONSULTAS (ficha L4): início com as revogações pendentes, membros
   e perfil, check-ins e a matriz de treinamentos. Só leitura, menos
   a confirmação de que o acesso biométrico foi retirado.
   ============================================================ */
const fmtD = d => d ? new Date(d).toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric' }) : '';
const isoDia = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/* a foto: a da ficha (foto_url) ou, sem ela, a do repositório de fotos (nro-pessoal/fotos/<registro>.jpg, .jpeg, .png ou
   .webp), a mesma cascata do portal; sem nenhuma, ficam as iniciais, que já estão por baixo da imagem */
const FOTOS_BASE = 'https://raw.githubusercontent.com/neurodynamics-dev/nro-pessoal/refs/heads/main/fotos/';
const FOTO_EXTS = ['jpg', 'jpeg', 'png', 'webp'];
function lbFotoErro(img){
  const i = Number(img.dataset.ext || 0) + 1, reg = img.dataset.reg;
  if (reg && i < FOTO_EXTS.length){ img.dataset.ext = i; img.src = FOTOS_BASE + reg + '.' + FOTO_EXTS[i]; }
  else img.remove();
}
const avatar = (p, tam = '') => {
  const u = p.foto_url || (p.registro != null ? FOTOS_BASE + p.registro + '.jpg' : null);
  const cascata = !p.foto_url && p.registro != null ? ` data-reg="${esc(p.registro)}" data-ext="0"` : '';
  return `<span class="n-retrato lb-av ${tam}" aria-hidden="true">${esc(UI.iniciais(p.nome))}${u
    ? `<img src="${esc(u)}" alt="" loading="lazy"${cascata} onerror="lbFotoErro(this)">` : ''}</span>`;
};
const pessoa = (p, sub, tam) => `<span class="n-pessoa">${avatar(p, tam)}<span><b>${esc(p.nome)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></span>`;
const TERMO = { pendente:['espera', 'Pendente'], enviado:['andamento1', 'Enviado'], conferido:['aprovado', 'Conferido'],
                devolvido:['recusado', 'Devolvido'], sem_campanha:['cancelado', 'Sem campanha'] };
const termoHTML = t => UI.estado(...(TERMO[t?.situacao] || TERMO.sem_campanha));
const SUB_PEDIDO = { pessoal:'no Pessoal', labbio:'no LABBIO', devolvido:'devolvido ao membro', rascunho:'em rascunho' };
function acessoHTML(a){
  if (a?.sub === 'revogacao_pendente') return UI.estado('vencido', 'Revogação pendente');
  if (a?.estado === 'possui') return UI.estado('aprovado', 'Possui');
  if (a?.estado === 'solicitado') return UI.estado('andamento1', 'Solicitado' + (SUB_PEDIDO[a.sub] ? ', ' + SUB_PEDIDO[a.sub] : ''));
  return UI.estado('rascunho', 'Não possui');
}
const comBiometria = p => p.acesso?.estado === 'possui' && p.acesso?.sub !== 'revogacao_pendente';
/* o status no quadro (a liderança fica no perfil) */
const STATUS_MEMBRO = { 'Ativo':'aprovado', 'Em pausa / avaliação':'espera', 'Desligado':'cancelado', 'Egresso':'cancelado' };
const statusHTML = s => s ? UI.estado(STATUS_MEMBRO[s] || 'cancelado', s, { fraco:s === 'Ativo' }) : '';

/* ---------------- início ----------------
   Uma chamada (labbio_inicio): os números do dia, o que espera resposta do LABBIO (solicitações de biometria e
   consultas de sala), o dia no laboratório (eventos e check-ins) e a equipe (presença de 14 dias, biometria,
   termo e treinamentos). As revogações pendentes ficam no alto, antes de tudo. */
const fmtHora = d => new Date(d).toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });
const fmtDiaCurto = s => { const [, m, d] = String(s).slice(0, 10).split('-'); return `${d}/${m}`; };
const DIAS_SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
function haQuanto(d){
  const dias = Math.floor((Date.now() - new Date(d).getTime()) / 864e5);
  return dias <= 0 ? 'hoje' : dias === 1 ? 'há 1 dia' : `há ${dias} dias`;
}
const faixaHora = e => e.hora_inicio ? e.hora_inicio + (e.hora_fim ? ' às ' + e.hora_fim : '') : '';
function quandoConsulta(c, hoje){
  const amanha = labAgSomar(hoje, 1);
  const dia = c.data === hoje ? 'hoje' : c.data === amanha ? 'amanhã' : `${DIAS_SEM[new Date(c.data + 'T12:00:00').getDay()]}, ${fmtDiaCurto(c.data)}`;
  return dia + (c.hora_inicio ? ', ' + faixaHora(c) : '');
}
const CONSULTA_EST = { pendente:['espera', 'Sem resposta'], disponivel:['aprovado', 'Disponível'], conflito:['recusado', 'Conflito'] };

/* um número do topo: rótulo, valor, apoio e o destino */
const kpi = (href, rot, num, apoioHtml, atencao) => `<a class="n-metrica lb-kpi${atencao ? ' atencao' : ''}" href="${href}"><b class="w-num">${num}</b><span>${esc(rot)}</span><small>${apoioHtml}</small></a>`;
const semParte = '<span class="lb-sub">Nenhum membro ativo.</span>';

async function pgInicio(){
  const hoje = new Date().toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' });
  pintar(cabecalho({ titulo:'Início', guia:hoje[0].toUpperCase() + hoje.slice(1) }) + `<div id="lb-ini">${estado.carregando(6)}</div>`);
  try {
    const d = await rpc('labbio_inicio');
    if (d?.status !== 'ok') throw new Error(d?.status);
    lab.revogacoes = d.revogacoes || [];
    const el = $('#lb-ini'); if (!el) return;
    el.innerHTML = dashboard(d);
  } catch(e){
    if (e.message === 'sem_acesso') return;
    const el = $('#lb-ini'); if (el) el.innerHTML = estado.erro('Não foi possível carregar o início.', deNovo('pgInicio()'));
  }
}
function dashboard(d){
  const n = v => Number(v) || 0;
  const hoje = d.hoje_data || isoDia(new Date()), h = d.hoje || {};
  const membros = n(d.membros), comAcesso = n(d.com_acesso), ped = n(d.pedidos_abertos), cons = n(d.consultas_pendentes), pres = n(h.presentes);
  const pedidos = d.pedidos || [], consultas = d.consultas || [], eventos = h.eventos || [], ultimos = h.ultimos || [];

  const kpis = `<div class="n-metricas lb-kpis">
    ${kpi('#/solicitacoes', 'Solicitações para analisar', ped, ped ? 'Sem resposta' : 'Nenhuma aberta', ped)}
    ${kpi('#/agenda', 'Consultas de sala', cons, cons ? 'Sem resposta' : 'Todas respondidas', cons)}
    ${kpi('#/checkins', 'No LABBIO hoje', pres, pres === 1 ? 'pessoa com check-in' : 'pessoas com check-in')}
    ${kpi('#/membros', 'Com biometria', comAcesso, `de ${plural(membros, 'membro ativo', 'membros ativos')}`)}
  </div>`;

  const itens = [
    ...pedidos.map(p => UI.item({ href:'#/solicitacoes/' + p.id, iconeHtml:avatar(p), titulo:p.nome, detalhe:`Acesso biométrico, encaminhado ${haQuanto(p.encaminhado_em)}`, fimHtml:ic('ir') })),
    ...consultas.map(c => UI.item({ href:'#/agenda', iconeHtml:UI.quadro('calendario'), titulo:c.titulo, detalhe:`${c.espaco}, ${quandoConsulta(c, hoje)}`, fimHtml:ic('ir') }))];
  const restoPed = ped - pedidos.length, restoCons = cons - consultas.length;
  const mais = [restoPed > 0 ? `<a href="#/solicitacoes">Mais ${plural(restoPed, 'solicitação', 'solicitações')}</a>` : '',
                restoCons > 0 ? `<a href="#/agenda">Mais ${plural(restoCons, 'consulta', 'consultas')}</a>` : ''].filter(Boolean).join('');
  const fila = UI.widget({ id:'lb-b-fila', titulo:'Para responder', corpoHtml:ped + cons === 0 ? UI.vazio({ texto:'Nada para responder.' })
    : UI.lista(itens) + (mais ? `<p class="lb-mais">${mais}</p>` : '') });

  const evHTML = eventos.length ? UI.lista(eventos.map(e => UI.item({ iconeHtml:`<span class="lb-hora">${esc(e.hora_inicio || 'Dia todo')}${e.hora_fim ? `<small>${esc(e.hora_fim)}</small>` : ''}</span>`,
      titulo:e.titulo, detalhe:e.espaco, quebra:true, fimHtml:CONSULTA_EST[e.consulta] ? UI.estado(...CONSULTA_EST[e.consulta]) : '' })))
    : '<p class="lb-nada">Nenhum evento hoje.</p>';
  const chegadas = ultimos.length ? `${UI.lista(ultimos.map(u => UI.item({ href:'#/membros/' + u.registro, iconeHtml:avatar(u), titulo:u.nome, fimHtml:`<time>${esc(fmtHora(u.registrado_em))}</time>` })))}
      ${pres > ultimos.length ? `<p class="lb-mais"><a href="#/checkins">Ver os ${pres} check-ins de hoje</a></p>` : ''}`
    : '<p class="lb-nada">Nenhum check-in hoje.</p>';
  const dia = UI.widget({ id:'lb-b-dia', titulo:'Hoje no LABBIO', acaoHtml:'<a href="#/agenda">Agenda</a>', corpoHtml:`<h3 class="n-rot">Salas</h3>${evHTML}<h3 class="n-rot">Últimos check-ins</h3>${chegadas}` });

  const serie = d.serie || [], valores = serie.map(x => n(x.pessoas));
  const media = valores.reduce((a, b) => a + b, 0) / (valores.length || 1);
  const presenca = UI.widget({ id:'lb-b-pres', titulo:'Presença nos últimos 14 dias', acaoHtml:'<a href="#/checkins">Check-ins</a>', corpoHtml:serie.length
    ? `<p class="lb-sub">Média de ${media.toLocaleString('pt-BR', { maximumFractionDigits:1 })} por dia</p>`
      + UI.colunas({ rotulo:'Pessoas por dia no LABBIO', pontos:serie.map(x => fmtDiaCurto(x.dia)), series:[{ nome:'Pessoas', valores }], un:'pessoas' })
    : '<p class="lb-nada">Nenhum check-in neste período.</p>' });

  const ac = d.acesso || {}, te = d.termo, trein = n(d.treinamentos_pendentes);
  const partes = (id, rot, l) => `<div class="lb-emp" id="${id}"><h3 class="n-rot">${esc(rot)}</h3>${l.some(x => x.v) ? UI.fatias(l, { rotulo:rot }) : semParte}</div>`;
  const equipe = UI.widget({ id:'lb-b-eq', titulo:'Equipe', acaoHtml:'<a href="#/membros">Membros</a>', corpoHtml:
    partes('lb-emp-bio', 'Acesso biométrico', [{ nome:'Possui', v:n(ac.possui), tom:'ok' }, { nome:'Solicitado', v:n(ac.solicitado), tom:'info' }, { nome:'Não possui', v:n(ac.nao_possui), tom:'linha-2' }])
    + (te ? partes('lb-emp-termo', 'Termo de sigilo', [{ nome:'Conferido', v:n(te.conferido), tom:'ok' }, { nome:'Enviado', v:n(te.enviado), tom:'info' }, { nome:'Pendente', v:n(te.pendente), tom:'atencao' }, { nome:'Devolvido', v:n(te.devolvido), tom:'erro' }])
          : '<div class="lb-emp"><h3 class="n-rot">Termo de sigilo</h3><p class="lb-nada">Nenhuma campanha aberta.</p></div>')
    + UI.item({ href:'#/treinamentos', classe:'lb-trein', iconeHtml:UI.quadro('treinamento'), titulo:'Treinamentos obrigatórios',
        detalhe:trein ? `${plural(trein, 'pessoa', 'pessoas')} em aberto` : 'Em dia', fimHtml:ic('ir') }) });

  return `<div id="lb-rev">${faixasRevogacao()}</div>${kpis}<div class="n-widgets lb-dash">${fila}${dia}${presenca}${equipe}</div>`;
}
function faixasRevogacao(){
  return (lab.revogacoes || []).map(v => `<div class="n-nota atencao lb-rev" id="lb-rev-${esc(v.id)}">
      <p>${esc(v.nome)} saiu da equipe (${esc(v.status_para)}, em ${fmtD(v.criada_em)}). Retire o acesso biométrico na Intelbras.</p>
      <button class="btn ghost" type="button" onclick="labRevConfirmar('${esc(v.id)}')">Confirmar retirada</button></div>`).join('');
}
function labRevConfirmar(id){
  const v = (lab.revogacoes || []).find(x => x.id === id); if (!v) return;
  janelaForm({ pf:'rvc', titulo:`Confirmar a retirada do acesso de ${v.nome}?`, texto:'Confirme só depois de retirar a biometria na Intelbras.', botao:'Confirmar retirada',
    corpo:UI.campo({ id:'rvc-obs', rotulo:'Observação', linhas:3, opcional:true }), aoEnviar: async () => {
      try {
        const d = await rpc('labbio_revogacao_confirmar', { p_id:id, p_observacao:$('#rvc-obs').value.trim() || null });
        if (d?.status !== 'ok') return 'Não foi possível confirmar. Tente de novo.';
        toast('Retirada confirmada.');
        lab.revogacoes = lab.revogacoes.filter(x => x.id !== id);
        const el = $('#lb-rev'); if (el) el.innerHTML = faixasRevogacao();
        return true;
      } catch(e){ if (e.message !== 'sem_acesso') return 'Não foi possível confirmar. Tente de novo.'; }
    } });
}

/* ---------------- membros ---------------- */
const FILTROS_MEMBROS = [['todos', 'Todos', () => true], ['com', 'Com biometria', comBiometria],
  ['pedido', 'Solicitação aberta', p => p.acesso?.estado === 'solicitado'],
  ['sem', 'Sem biometria', p => p.acesso?.estado === 'nao_possui'],
  ['termo', 'Termo pendente', p => ['pendente', 'devolvido'].includes(p.termo?.situacao)]];
const labM = { busca:'', filtro:'todos', lista:[], timer:null, vez:0, sel:new Set(), pessoas:new Map(), tipoEmail:'nro' };
const daLista = () => labM.lista.filter((FILTROS_MEMBROS.find(([k]) => k === labM.filtro) || FILTROS_MEMBROS[0])[2]);
async function pgMembros(sec, sub){
  if (sub) return pgPerfil(Number(sub));
  pintar(cabecalho({ titulo:'Membros' }) + `<div class="lb-ferr">
      <div class="n-busca">${ic('buscar')}<input id="lb-m-busca" type="search" value="${esc(labM.busca)}" placeholder="Nome ou registro" aria-label="Buscar por nome ou registro" autocomplete="off"></div>
      ${recorte('f', FILTROS_MEMBROS, labM.filtro, 'Filtrar membros')}
      <p class="lb-total" id="lb-m-total" aria-live="polite"></p></div>
    <div id="lb-m-lista">${estado.carregando(6)}</div>`);
  $('#lb-m-busca').addEventListener('input', e => { labM.busca = e.target.value; clearTimeout(labM.timer); labM.timer = setTimeout(carregarMembros, 300); });
  ligarRecorte('f', k => { labM.filtro = k; desenharMembros(); });
  await carregarMembros();
}
async function carregarMembros(){
  const vez = ++labM.vez;
  try {
    const d = await rpc('labbio_membros', { p_busca: labM.busca.trim() || null });
    if (vez !== labM.vez) return;
    if (d?.status !== 'ok') throw new Error(d?.status);
    labM.lista = d.membros || []; desenharMembros();
  } catch(e){
    if (e.message === 'sem_acesso') return;
    const el = $('#lb-m-lista'); if (el) el.innerHTML = estado.erro('Não foi possível carregar os membros.', deNovo('carregarMembros()'));
  }
}
function desenharMembros(){
  const el = $('#lb-m-lista'); if (!el) return;
  const ms = daLista();
  labM.lista.forEach(p => labM.pessoas.set(p.registro, p));   // a seleção vale entre buscas e filtros
  const marcados = ms.filter(p => labM.sel.has(p.registro)).length;
  $('#lb-m-total').textContent = plural(ms.length, 'pessoa', 'pessoas');
  el.innerHTML = (ms.length ? tabela({ id:'lb-m-tabela', rotulo:'Membros',
      colunas:[['', 'marca', 'c-sel'], ['Membro', 'nome'], ['Área'], ['Status', 'sub', 'c-status'], ['Termo', 'rot', 'c-termo'], ['Acesso', 'rot', 'c-acesso']],
      cabeca:{ 0:`<input type="checkbox" id="lb-m-todos" aria-label="Selecionar todos desta lista"${marcados && marcados === ms.length ? ' checked' : ''}>` },
      linhas:ms.map(p => ({ dados:`data-reg="${p.registro}"`, classe:'clica' + (labM.sel.has(p.registro) ? ' sel' : ''), celulas:[
        `<input type="checkbox" data-sel="${p.registro}" aria-label="Selecionar ${esc(p.nome)}"${labM.sel.has(p.registro) ? ' checked' : ''}>`,
        `<a class="n-cobre" href="#/membros/${p.registro}">${pessoa(p, p.trainee ? 'Trainee' : '')}</a>`, esc(p.area || ''), statusHTML(p.status), termoHTML(p.termo), acessoHTML(p.acesso)] })) })
    : estado.vazio('Ninguém com este filtro.')) + `<div id="lb-m-sel">${barraSelecao()}</div>`;
  const todos = $('#lb-m-todos'); if (todos) todos.indeterminate = marcados > 0 && marcados < ms.length;
  if (el.dataset.ligado) return;
  el.dataset.ligado = '1';
  el.addEventListener('change', e => {
    const c = e.target;
    if (c.id === 'lb-m-todos'){
      daLista().forEach(p => c.checked ? labM.sel.add(p.registro) : labM.sel.delete(p.registro));
      desenharMembros();
    } else if (c.dataset.sel){
      const r = Number(c.dataset.sel); c.checked ? labM.sel.add(r) : labM.sel.delete(r);
      c.closest('tr')?.classList.toggle('sel', c.checked);
      const t = $('#lb-m-todos'), vis = [...el.querySelectorAll('[data-sel]')], n = vis.filter(x => x.checked).length;
      if (t){ t.checked = n === vis.length; t.indeterminate = n > 0 && n < vis.length; }
      $('#lb-m-sel').innerHTML = barraSelecao();
    } else if (c.id === 'lb-m-tipo'){ labM.tipoEmail = c.value; $('#lb-m-sel').innerHTML = barraSelecao(); $('#lb-m-tipo')?.focus(); }
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-sel-acao]'); if (!b) return;
    if (b.dataset.selAcao === 'copiar') labCopiar(emailsSelecionados().lista.join(', '));
    else if (b.dataset.selAcao === 'limpar'){ labM.sel.clear(); desenharMembros(); }
  });
}
/* a lista de e-mails dos marcados: o da NRO, o pessoal ou os dois; quem não tem o e-mail escolhido aparece à parte */
function emailsSelecionados(){
  const ps = [...labM.sel].map(r => labM.pessoas.get(r)).filter(Boolean);
  const de = p => labM.tipoEmail === 'pessoal' ? [p.email_pessoal] : labM.tipoEmail === 'ambos' ? [p.email_nro, p.email_pessoal] : [p.email_nro];
  const lista = [...new Set(ps.flatMap(p => de(p).filter(Boolean).map(x => String(x).trim().toLowerCase())))];
  const sem = ps.filter(p => !de(p).some(Boolean)).map(p => p.nome);
  return { ps, lista, sem };
}
function barraSelecao(){
  const { ps, lista, sem } = emailsSelecionados();
  if (!ps.length) return '';
  const mailto = 'mailto:?bcc=' + encodeURIComponent(lista.join(','));
  return `<div class="n-decisao lb-selbar" role="region" aria-label="Membros selecionados">
    <b class="lb-selbar-n">${plural(ps.length, 'selecionado', 'selecionados')}</b>
    ${UI.filtro({ id:'lb-m-tipo', nome:'E-mail', valor:labM.tipoEmail, opcoes:[['nro', 'da NRO'], ['pessoal', 'pessoal'], ['ambos', 'os dois']] })}
    <button type="button" class="btn ghost" data-sel-acao="limpar">Limpar</button>
    <span class="dir n-acoes">${lista.length ? `<a class="btn" href="${esc(mailto)}">${ic('email')}Escrever em cópia oculta</a>` : ''}
      <button type="button" class="btn solid" data-sel-acao="copiar"${lista.length ? '' : ' disabled'}>${ic('copiar')}Copiar ${plural(lista.length, 'e-mail', 'e-mails')}</button></span>
    ${sem.length ? `<p class="lb-selbar-sem">Sem esse e-mail: ${esc(sem.join(', '))}.</p>` : ''}
    ${lista.length ? `<textarea class="lb-selbar-lista" readonly rows="2" aria-label="Lista de e-mails">${esc(lista.join(', '))}</textarea>` : ''}</div>`;
}
async function pgPerfil(reg){
  pintar(`<div id="lb-perfil"><a class="n-voltar" href="#/membros">${ic('voltar', 'p')}Membros</a>${estado.carregando(5)}</div>`);
  try {
    const d = await rpc('labbio_membro', { p_registro:reg });
    const el = $('#lb-perfil'); if (!el) return;
    const voltar = ['Membros', '#/membros'];
    if (d?.status === 'nao_encontrado'){ el.innerHTML = cabecalho({ voltar, titulo:'Membro' }) + estado.vazio('Esta pessoa não está na lista do LABBIO.'); return; }
    if (d?.status !== 'ok') throw new Error(d?.status);
    const m = d.membro; lab.perfil = m;
    const termoArq = m.termo?.arquivo && ['enviado', 'conferido'].includes(m.termo?.situacao);
    const linhaTermo = [m.termo?.enviado_em ? `enviado em ${fmtD(m.termo.enviado_em)}` : '', m.termo?.conferido_em ? `conferido em ${fmtD(m.termo.conferido_em)}` : ''].filter(Boolean).join(', ');
    el.innerHTML = cabecalho({ voltar, titulo:m.nome, guia:[m.cargo, m.area, m.trainee ? 'Trainee' : ''].filter(Boolean).join(', ') }) + `<div class="n-objeto">
      <div class="lb-principal">
        ${UI.secao({ titulo:'Contato', corpoHtml:`<dl class="lb-dados">
          ${campoCopiar('Nome', m.nome, { mono:false })}${campoCopiar('Registro', String(m.registro).padStart(3, '0'))}
          ${campoCopiar('E-mail da NRO', m.email_nro)}${campoCopiar('E-mail pessoal', m.email_pessoal)}${campoCopiar('Telefone', m.telefone)}</dl>` })}
        ${UI.secao({ titulo:'Termo de sigilo', acaoHtml:termoArq ? '<button type="button" id="lb-termo-abrir">Abrir o termo assinado</button>' : '', corpoHtml:`<p class="lb-linha-est">${termoHTML(m.termo)}${linhaTermo ? `<span>${esc(linhaTermo)}</span>` : ''}</p>
          ${lab.eu?.admin && m.termo && m.termo.situacao !== 'sem_campanha' ? `<div class="lb-termo-up">
            <h3 class="n-rot">Envio pela administração${UI.info('A pessoa é avisada e o Pessoal confere o termo.', 'Sobre o envio pela administração')}</h3>
            <label class="btn">${ic('anexo')}Escolher PDF<input type="file" id="lb-termo-arq" accept="application/pdf,.pdf" class="sr"></label>
            <span class="n-ajuda" id="lb-termo-nome" role="status">PDF, até 10 MB</span>
            <label class="lb-check"><input type="checkbox" id="lb-termo-ja" checked>Termo que a pessoa já tinha</label>
            <button class="btn solid" type="button" id="lb-termo-enviar" disabled>Enviar o termo</button></div>` : ''}` })}
        ${UI.secao({ titulo:'Solicitações de biometria', corpoHtml:(d.pedidos || []).length
          ? UI.lista(d.pedidos.map(p => UI.item({ href:'#/solicitacoes/' + p.id, titulo:p.protocolo || 'Solicitação', detalhe:`Atualizada em ${fmtD(p.atualizado_em)}`, fimHtml:etapaHTML(p.etapa) + ic('ir') })))
          : UI.vazio({ texto:'Nenhuma solicitação.' }) })}
        ${UI.secao({ titulo:'Revogações', corpoHtml:(d.revogacoes || []).length
          ? UI.lista(d.revogacoes.map(v => UI.item({ quebra:true, titulo:`${v.status_de ? `De ${v.status_de} para ` : ''}${v.status_para || ''}, em ${fmtD(v.criada_em)}`,
              detalhe:v.confirmada_em ? `Retirada confirmada em ${fmtD(v.confirmada_em)}${v.confirmada_por ? ' por ' + v.confirmada_por : ''}${v.observacao ? ': ' + v.observacao : ''}` : '',
              fimHtml:v.confirmada_em ? '' : UI.estado('vencido', 'Retirada pendente') })))
          : UI.vazio({ texto:'Nenhuma revogação.' }) })}
      </div>
      <aside class="n-lateral"><section class="n-superficie lb-ficha">${avatar(m, 'gg')}
        <div class="lb-acesso-dest"><h2 class="n-rot">Acesso biométrico</h2>${acessoHTML(m.acesso)}${m.acesso?.desde ? `<span class="lb-sub">Desde ${fmtD(m.acesso.desde)}</span>` : ''}</div>
        <div class="lb-spec">${UI.pares([['Liderança', m.gestor ? `<a href="#/membros/${Number(m.gestor)}">${esc(m.gestor_nome || 'Ver perfil')}</a>` : ''],
          ['Liderados', (d.liderados || []).map(l => `<a href="#/membros/${Number(l.registro)}">${esc(l.nome)}</a>`).join(', ')]])}</div></section></aside>
    </div>`;
    $('#lb-termo-abrir')?.addEventListener('click', () => abrirTermo(m.termo.arquivo));
    ligarEnvioTermo(m);
  } catch(e){
    if (e.message === 'sem_acesso') return;
    const el = $('#lb-perfil'); if (el) el.innerHTML = cabecalho({ voltar:['Membros', '#/membros'], titulo:'Membro' }) + estado.erro('Não foi possível carregar o perfil.', deNovo(`pgPerfil(${reg})`));
  }
}
/* o admin envia o termo por um membro (o banco confere que é admin e grava na pasta da pessoa) */
function ligarEnvioTermo(m){
  const arq = $('#lb-termo-arq'); if (!arq) return;
  let escolhido = null;
  arq.addEventListener('change', async () => {
    const f = arq.files?.[0], diz = (t, ruim) => { $('#lb-termo-nome').textContent = t; $('#lb-termo-nome').className = ruim ? 'n-erro' : 'n-ajuda'; };
    escolhido = null; $('#lb-termo-enviar').disabled = true;
    if (!f) return diz('PDF, até 10 MB');
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (f.size > 10 * 1024 * 1024) return diz('O arquivo passa de 10 MB. Escolha um menor.', true);
    if (String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') return diz('Este arquivo não é um PDF. Escolha outro.', true);
    escolhido = { f, bytes }; diz(`${f.name}, ${(f.size / 1024).toFixed(0)} KB`); $('#lb-termo-enviar').disabled = false;
  });
  $('#lb-termo-enviar').addEventListener('click', async () => {
    if (!escolhido) return;
    const b = $('#lb-termo-enviar'); b.disabled = true;
    try {
      const c = await rpc('termo_admin_caminho', { p_registro:m.registro });
      if (c?.status !== 'ok') throw new Error({ sem_campanha:'não há campanha do termo aberta', sem_permissao:'só o admin envia por outra pessoa' }[c?.status] || c?.status);
      const up = await sb.storage.from('termos').upload(c.caminho, escolhido.f, { contentType:'application/pdf', upsert:false });
      if (up.error) throw up.error;
      const h = await crypto.subtle.digest('SHA-256', escolhido.bytes);
      const sha = [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
      const r = await rpc('termo_registrar_envio_admin', { p_registro:m.registro, p_arquivo:c.caminho, p_sha256:sha, p_bytes:escolhido.bytes.length, p_existente:$('#lb-termo-ja').checked });
      if (r?.status !== 'ok') throw new Error(r?.status);
      toast('Termo enviado. O Pessoal vai conferir.');
      pgPerfil(m.registro);
    } catch(e){ if (e.message === 'sem_acesso') return; toast('Não foi possível enviar o termo: ' + (e.message || e), true); b.disabled = false; }
  });
}
/* o termo abre em nova guia por um link assinado de 2 minutos; o caminho nunca aparece */
async function abrirTermo(arquivo){
  const w = window.open('', '_blank');
  try {
    const { data, error } = await sb.storage.from('termos').createSignedUrl(arquivo, 120);
    if (error || !data?.signedUrl) throw error || new Error('sem link');
    if (w){ w.opener = null; w.location.href = data.signedUrl; } else location.href = data.signedUrl;
  } catch(_){ if (w) w.close(); toast('Não foi possível abrir o termo. Tente de novo.', true); }
}

/* ---------------- check-ins ---------------- */
const labC = { de:'', ate:'', reg:'', origem:'', pagina:1, membros:null };
async function pgCheckins(){
  if (!labC.de){ const hoje = new Date(); labC.ate = isoDia(hoje); labC.de = isoDia(Date.now() - 7 * 864e5); }
  if (!labC.membros) try { labC.membros = (await rpc('labbio_membros', {}))?.membros || []; } catch(e){ if (e.message === 'sem_acesso') return; labC.membros = []; }
  if (rota().sec !== 'checkins') return;
  pintar(cabecalho({ titulo:'Check-ins', info:'O check-in é a chegada que a própria pessoa registra, no QR do quiosque ou na folha da entrada. Não é registro da catraca.' }) + `
    <div class="lb-ferr">
      ${UI.campo({ id:'ck-de', rotulo:'De', tipo:'date', valor:labC.de })}
      ${UI.campo({ id:'ck-ate', rotulo:'Até', tipo:'date', valor:labC.ate })}
      ${UI.campo({ id:'ck-reg', rotulo:'Pessoa', valor:labC.reg, opcoes:[['', 'Todas'], ...labC.membros.map(m => [m.registro, m.nome])] })}
      ${recorte('o', [['', 'Todas'], ['quiosque', 'Quiosque'], ['folha', 'Folha']], labC.origem, 'Origem')}
      <p class="lb-total" id="ck-total" aria-live="polite"></p>
    </div>
    <div id="ck-lista">${estado.carregando(6)}</div>`);
  const mudou = () => { labC.pagina = 1; carregarCheckins(); };
  $('#ck-de').onchange = e => { labC.de = e.target.value; mudou(); };
  $('#ck-ate').onchange = e => { labC.ate = e.target.value; mudou(); };
  $('#ck-reg').onchange = e => { labC.reg = e.target.value; mudou(); };
  ligarRecorte('o', k => { labC.origem = k; mudou(); });
  await carregarCheckins();
}
async function carregarCheckins(){
  const el = $('#ck-lista'); if (!el) return;
  try {
    const d = await rpc('labbio_checkins', { p_de:labC.de, p_ate:labC.ate, p_registro: labC.reg ? Number(labC.reg) : null,
      p_origem: labC.origem || null, p_pagina:labC.pagina });
    $('#ck-total').textContent = '';
    if (d?.status === 'invalido'){ el.innerHTML = estado.erro('Confira o período: o fim vem depois do começo, com no máximo um ano.'); return; }
    if (d?.status !== 'ok') throw new Error(d?.status);
    const pags = Math.max(1, Math.ceil((d.total || 0) / (d.por_pagina || 50)));
    $('#ck-total').textContent = d.total ? plural(d.total, 'check-in', 'check-ins') : '';
    el.innerHTML = (d.itens || []).length ? tabela({ id:'ck-tabela', rotulo:'Check-ins', colunas:[['Pessoa', 'nome'], ['Data e hora'], ['Origem', 'fim']],
        linhas:d.itens.map(x => ({ celulas:[esc(x.nome), fmtDT(x.registrado_em), x.origem === 'folha' ? 'Folha' : 'Quiosque'] })) }) + `
      <div class="lb-pag"><button class="btn" type="button" id="ck-ant" ${d.pagina <= 1 ? 'disabled' : ''}>Anterior</button>
        <span id="ck-pag">Página ${d.pagina} de ${pags}</span>
        <button class="btn" type="button" id="ck-prox" ${d.pagina >= pags ? 'disabled' : ''}>Próxima</button></div>`
      : estado.vazio('Nenhum check-in neste período.');
    $('#ck-ant')?.addEventListener('click', () => { labC.pagina--; carregarCheckins(); });
    $('#ck-prox')?.addEventListener('click', () => { labC.pagina++; carregarCheckins(); });
  } catch(e){
    if (e.message === 'sem_acesso') return;
    el.innerHTML = estado.erro('Não foi possível carregar os check-ins.', deNovo('carregarCheckins()'));
  }
}

/* ---------------- treinamentos ---------------- */
const SIT_TRE = { concluido:['aprovado', 'Em dia'], andamento:['andamento2', 'Em andamento'], pendente:['espera', 'Pendente'],
                  nova_revisao:['espera', 'Nova revisão'], vencido:['vencido', 'Vencido'] };
const labT = { dados:null, area:'', tre:'', soPend:false };
const pendencia = c => c && c.obrigatorio === true && ['pendente', 'vencido', 'nova_revisao'].includes(c.situacao);
async function pgTreinamentos(){
  pintar(cabecalho({ titulo:'Treinamentos', info:'Concluir um módulo de leitura não é certificação. O opcional aparece sem fundo.' }) + `<div id="tr-corpo">${estado.carregando(6)}</div>`);
  try {
    const d = await rpc('labbio_treinamentos');
    if (d?.status !== 'ok') throw new Error(d?.status);
    labT.dados = d; desenharTreinamentos();
  } catch(e){
    if (e.message === 'sem_acesso') return;
    const el = $('#tr-corpo'); if (el) el.innerHTML = estado.erro('Não foi possível carregar os treinamentos.', deNovo('pgTreinamentos()'));
  }
}
/* a situação de uma pessoa num treinamento: o detalhe (conclusão, revisão, validade) vai na dica e no nome para o leitor de tela */
function sitTreino(c, t, comCodigo){
  const [chave, txt] = SIT_TRE[c.situacao] || ['cancelado', c.situacao];
  const det = [c.obrigatorio ? 'obrigatório' : 'opcional', c.concluido_em ? 'concluído em ' + fmtD(c.concluido_em) : '', c.revisao ? 'revisão ' + c.revisao : '',
               c.vence_em ? 'vale até ' + fmtD(c.vence_em) : ''].filter(Boolean).join(', ');
  return `<span class="lb-est" tabindex="0" role="img" data-dica="${esc(det)}" aria-label="${esc(`${t.codigo}: ${txt}, ${det}`)}">${comCodigo ? `<small>${esc(t.codigo)}</small>` : ''}${UI.estado(chave, txt, { fraco:!c.obrigatorio })}</span>`;
}
function desenharTreinamentos(){
  const el = $('#tr-corpo'); if (!el || !labT.dados) return;
  const { treinamentos:ts, pessoas } = labT.dados;
  const areas = [...new Set(pessoas.map(p => p.area).filter(Boolean))].sort();
  const cols = ts.filter(t => !labT.tre || t.id === labT.tre);
  const linhas = pessoas.filter(p => (!labT.area || p.area === labT.area) && (!labT.soPend || cols.some(t => pendencia(p.celulas?.[t.id]))));
  const nome = p => `<a href="#/membros/${p.registro}">${esc(p.nome)}</a><small>${esc(p.area || '')}</small>`;
  el.innerHTML = `<div class="lb-ferr">
      ${UI.filtro({ id:'tr-area', nome:'Área', valor:labT.area, opcoes:[['', 'Todas'], ...areas] })}
      ${UI.filtro({ id:'tr-tre', nome:'Treinamento', valor:labT.tre, opcoes:[['', 'Todos'], ...ts.map(t => [t.id, t.codigo])] })}
      <label class="lb-check"><input type="checkbox" class="n-chave" id="tr-pend"${labT.soPend ? ' checked' : ''}>Só pendências</label>
      <p class="lb-total" aria-live="polite">${plural(linhas.length, 'pessoa', 'pessoas')}</p>
    </div>
    ${linhas.length ? `<div class="n-cruza lb-largo" tabindex="0" role="region" aria-label="Treinamentos por pessoa"><table id="tr-tabela"><thead><tr><th class="canto" scope="col">Pessoa</th>${cols.map(t =>
      `<th scope="col"><abbr title="${esc(t.titulo)}">${esc(t.codigo)}</abbr></th>`).join('')}</tr></thead>
      <tbody>${linhas.map(p => `<tr data-reg="${p.registro}"><th scope="row">${nome(p)}</th>
        ${cols.map(t => { const c = p.celulas?.[t.id]; return `<td>${c?.situacao ? sitTreino(c, t) : '<i aria-hidden="true"></i><span class="sr">Não se aplica</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      <ul class="n-superficie lb-estreito lb-tre-lista">${linhas.map(p => `<li>${nome(p)}<div>${cols.filter(t => p.celulas?.[t.id]?.situacao).map(t => sitTreino(p.celulas[t.id], t, true)).join('') || '<span class="lb-sub">Nenhum treinamento</span>'}</div></li>`).join('')}</ul>`
      : estado.vazio('Ninguém com este filtro.')}`;
  $('#tr-area').onchange = e => { labT.area = e.target.value; desenharTreinamentos(); $('#tr-area').focus(); };
  $('#tr-tre').onchange = e => { labT.tre = e.target.value; desenharTreinamentos(); $('#tr-tre').focus(); };
  $('#tr-pend').onchange = e => { labT.soPend = e.target.checked; desenharTreinamentos(); $('#tr-pend').focus(); };
}

/* ============================================================
   SOLICITAÇÕES (ficha L6): os pedidos de biometria que o Pessoal
   encaminhou. O gestor copia os dados e a foto para a Intelbras,
   confirma o cadastro, devolve ou nega.
   ============================================================ */
const ETAPA_EVENTO = { pessoal:'Enviada ao Pessoal', labbio:'Encaminhada ao LABBIO', devolvido:'Devolvida para correção',
  negado_pessoal:'Negada pelo Pessoal', negado_labbio:'Negada pelo LABBIO', concedido:'Acesso cadastrado', cancelado:'Cancelada', rascunho:'Em rascunho' };
const ETAPA_PEDIDO = { rascunho:['rascunho', 'Em rascunho'], pessoal:['andamento1', 'No Pessoal'], labbio:['espera', 'No LABBIO'], concedido:['aprovado', 'Acesso cadastrado'],
  devolvido:['andamento1', 'Devolvida ao membro'], negado_pessoal:['recusado', 'Negada pelo Pessoal'], negado_labbio:['recusado', 'Negada pelo LABBIO'], cancelado:['cancelado', 'Cancelada'] };
const etapaHTML = e => UI.estado(...(ETAPA_PEDIDO[e] || ['cancelado', e]));
const ROTULO_DADO = { nome_civil:'Nome civil', cpf:'CPF', matricula:'Matrícula', nome:'Nome', confirmado_em:'Dados conferidos em' };
const ICONE_EVENTO = { concedido:'visto', negado_pessoal:'fechar', negado_labbio:'fechar', cancelado:'fechar', devolvido:'voltar', pessoal:'enviar', labbio:'enviar' };
function trilhaPedido(p){
  const ev = p.eventos || [];
  return ev.length ? UI.tempo(ev.map(e => ({ icone:ICONE_EVENTO[e.para] || 'registro', quando:e.quando, fala:e.motivo,
    textoHtml:`<b>${esc(ETAPA_EVENTO[e.para] || e.para)}</b>${e.ator_nome || e.ator ? ` por ${esc(e.ator_nome || e.ator)}` : ''}` }))) : UI.vazio({ texto:'Nenhuma movimentação.' });
}
const labP = { filtro:'abertos' };
async function pgSolicitacoes(sec, sub){
  if (sub) return pgPedido(sub);
  pintar(cabecalho({ titulo:'Solicitações' }) + `
    <div class="lb-ferr">${recorte('sit', [['abertos', 'Abertas'], ['encerrados', 'Encerradas'], ['todos', 'Todas']], labP.filtro, 'Situação')}<p class="lb-total" id="sol-total" aria-live="polite"></p></div>
    <div id="sol-lista">${estado.carregando()}</div>`);
  ligarRecorte('sit', k => { labP.filtro = k; carregarSolicitacoes(); });
  await carregarSolicitacoes();
}
async function carregarSolicitacoes(){
  const pedido = labP.filtro;
  try {
    const d = await rpc('labbio_solicitacoes', { p_situacao:pedido });
    if (d?.status !== 'ok') throw new Error(d?.status);
    const el = $('#sol-lista'), l = d.pedidos || []; if (!el || pedido !== labP.filtro) return;
    $('#sol-total').textContent = l.length ? plural(l.length, 'solicitação', 'solicitações') : '';
    el.innerHTML = l.length ? tabela({ id:'sol-tabela', rotulo:'Solicitações de acesso biométrico', colunas:[['Membro', 'nome'], ['Protocolo'], ['Encaminhada em', 'rot'], ['Etapa', 'fim']],
        linhas:l.map(p => ({ classe:'clica', celulas:[`<a class="n-cobre" href="#/solicitacoes/${esc(p.id)}">${esc(p.nome)}</a>`,
          esc(p.protocolo || '') + (Number(p.versao) > 1 ? `, versão ${Number(p.versao)}` : ''), fmtDT(p.encaminhado_em), etapaHTML(p.etapa)] })) })
      : estado.vazio({ abertos:'Nenhuma solicitação aberta.', encerrados:'Nenhuma solicitação encerrada.' }[pedido] || 'Nenhuma solicitação.');
  } catch(e){
    if (e.message === 'sem_acesso') return;
    const el = $('#sol-lista'); if (el) el.innerHTML = estado.erro('Não foi possível carregar as solicitações.', deNovo('carregarSolicitacoes()'));
  }
}
async function pgPedido(id){
  const voltar = ['Solicitações', '#/solicitacoes'];
  pintar(`<div id="ped-corpo"><a class="n-voltar" href="#/solicitacoes">${ic('voltar', 'p')}Solicitações</a>${estado.carregando(5)}</div>`);
  try {
    const d = await rpc('labbio_pedido_ler', { p_id:id });
    const el = $('#ped-corpo'); if (!el) return;
    if (d?.status !== 'ok'){ el.innerHTML = cabecalho({ voltar, titulo:'Solicitação' }) + estado.vazio('Esta solicitação não está disponível.'); return; }
    const p = d.pedido; lab.pedido = p;
    const env = p.enviada || {}, dados = env.dados || {};
    const linha = (k, v) => campoCopiar(ROTULO_DADO[k] || k, k === 'confirmado_em' ? fmtDT(v) : v, { copiavel: k !== 'confirmado_em' });
    const linhas = Object.entries(dados).filter(([, v]) => v != null && v !== '').map(([k, v]) => linha(k, v)).join('');
    el.innerHTML = cabecalho({ voltar, titulo:p.nome, meta:[etapaHTML(p.etapa), p.protocolo ? `<span>${esc(p.protocolo)}</span>` : '', Number(p.versao) > 1 ? `<span>Versão ${Number(p.versao)}</span>` : ''] }) + `
      <div class="n-objeto"><div class="lb-principal">
        ${UI.secao({ titulo:'Dados para o cadastro', corpoHtml:linhas ? `<dl class="lb-dados">${linhas}</dl>` : UI.vazio({ texto:'Nenhum dado enviado.' }) })}
        ${UI.secao({ titulo:'Acesso biométrico', corpoHtml:UI.pares([['Justificativa', esc(p.justificativa || 'Não informada')], ['Tempo', esc(p.tempo || 'Não informado')]]) })}
        ${UI.secao({ titulo:'Histórico', corpoHtml:`<div class="lb-trilha">${trilhaPedido(p)}</div>` })}
      </div><aside class="n-lateral">${UI.secao({ titulo:'Foto', corpoHtml:`<div id="ped-foto"><span class="n-esq lb-foto"></span></div>` })}</aside></div>
      ${p.etapa === 'labbio' ? `<div class="n-decisao lb-decisao"><button class="btn ghost" type="button" onclick="labPedidoMotivo('devolver')">Devolver para correção</button>
        <button class="btn ghost" type="button" onclick="labPedidoMotivo('negar')">Negar</button>
        <button class="btn solid dir" type="button" id="ped-ok" onclick="labPedidoConfirmar()">Confirmar cadastro</button></div>` : ''}`;
    const foto = $('#ped-foto');
    if (!env.foto_path) foto.innerHTML = '<p class="lb-nada">Nenhuma foto enviada.</p>';
    else try {
      const { data, error } = await sb.storage.from('biometria').createSignedUrl(env.foto_path, 120);
      if (error || !data?.signedUrl) throw error || new Error('sem link');
      foto.innerHTML = `<img class="lb-foto" src="${esc(data.signedUrl)}" alt="Foto enviada por ${esc(p.nome)}">
        <a class="btn ghost" href="${esc(data.signedUrl)}" download="foto-${esc(p.registro)}.jpg">${ic('baixar')}Baixar foto</a>`;
    } catch(_){ foto.innerHTML = estado.erro('Não foi possível abrir a foto.', deNovo(`pgPedido('${id}')`)); }
  } catch(e){
    if (e.message === 'sem_acesso') return;
    const el = $('#ped-corpo'); if (el) el.innerHTML = cabecalho({ voltar, titulo:'Solicitação' }) + estado.erro('Não foi possível carregar a solicitação.', deNovo(`pgPedido('${id}')`));
  }
}
/* um dado numa linha: rótulo, valor (inteiro, sem quebrar no meio) e o botão de copiar */
function campoCopiar(rot, valor, { mono = true, copiavel = true } = {}){
  const v = valor == null || valor === '' ? '' : String(valor);
  return `<div class="lb-dado"><dt>${esc(rot)}</dt><dd class="${mono && v ? 'mono' : v ? '' : 'sem'}" title="${esc(v)}">${v ? esc(v) : 'Não informado'}</dd>${v && copiavel
    ? `<button type="button" class="btn ghost lb-copiar" onclick="labCopiar(${esc(JSON.stringify(v))})" aria-label="Copiar ${esc(rot.toLowerCase())}">${ic('copiar')}<span>Copiar</span></button>` : '<span></span>'}</div>`;
}
function labCopiar(v){ navigator.clipboard?.writeText(v).then(() => toast('Copiado.'), () => toast('Não foi possível copiar. Selecione o texto e copie.', true)); }
const MOTIVO_DECIDIR = { conflito:'A solicitação mudou em outra tela. Recarregue a página.', encerrado:'Esta solicitação já foi decidida.', motivo_obrigatorio:'Informe o motivo.' };
async function labDecidir(acao, motivo){
  const p = lab.pedido;
  return rpc('labbio_pedido_decidir', { p_id:p.id, p_versao:p.versao, p_acao:acao, p_motivo:motivo || null });
}
async function labPedidoConfirmar(){
  if (!await NRO.perguntar({ titulo:`Confirmar o cadastro de ${lab.pedido.nome}?`, texto:'Confirme só depois de cadastrar na Intelbras. O acesso passa a constar na ficha da pessoa.', botao:'Confirmar cadastro' })) return;
  try {
    const d = await labDecidir('implantado');
    if (d?.status !== 'ok') return toast(MOTIVO_DECIDIR[d?.status] || 'Não foi possível confirmar. Tente de novo.', true);
    toast('Cadastro confirmado.'); pgPedido(lab.pedido.id);
  } catch(e){ if (e.message !== 'sem_acesso') toast('Não foi possível confirmar. Tente de novo.', true); }
}
function labPedidoMotivo(acao){
  const negar = acao === 'negar';
  janelaForm({ pf:'pm', titulo:negar ? 'Negar a solicitação?' : 'Devolver para correção', botao:negar ? 'Negar' : 'Devolver', perigo:negar,
    corpo:UI.campo({ id:'pm-motivo', rotulo:'Motivo', linhas:3 }), aoEnviar: async () => {
      const m = $('#pm-motivo').value.trim();
      if (!m) return void UI.erroNoCampo('pm-motivo', 'Informe o motivo.');
      try {
        const d = await labDecidir(acao, m);
        if (d?.status !== 'ok') return MOTIVO_DECIDIR[d?.status] || 'Não foi possível registrar. Tente de novo.';
        toast(negar ? 'Solicitação negada.' : 'Solicitação devolvida.'); pgPedido(lab.pedido.id);
        return true;
      } catch(e){ if (e.message !== 'sem_acesso') return 'Não foi possível registrar. Tente de novo.'; }
    } });
}

/* ---------------- agenda das salas e tablets (L8) ---------------- */
const labAgDia = isoDia;
const labAgData = s => new Date(s + 'T12:00:00').toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric' });
function labAgSegunda(s){ const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return labAgDia(d); }
function labAgSomar(s, n){ const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return labAgDia(d); }
async function pgAgenda(){
  lab.agenda ||= { de:labAgSegunda(labAgDia(new Date())), espaco:'', dados:null, dispositivos:[], versao:0 };
  const a = lab.agenda;
  pintar(cabecalho({ titulo:'Agenda', info:'Sem resposta do LABBIO, o evento continua marcado. A agenda do SOMA não mostra toda a ocupação do laboratório.', guia:' ' }) + `
    <div class="lb-ferr"><span class="lb-semana"><button type="button" class="n-bic" aria-label="Semana anterior" onclick="labAgSemana(-7)">${ic('esquerda')}</button>
      <button type="button" class="n-bic" aria-label="Próxima semana" onclick="labAgSemana(7)">${ic('direita')}</button>
      <label class="n-filtro"><span>Semana de</span><input id="lb-ag-dia" type="date" value="${esc(a.de)}" onchange="labAgEscolherDia(this.value)"></label></span>
      <div id="lb-ag-filtros"></div></div>
    <div id="lb-ag-eventos">${estado.carregando()}</div>
    <section class="n-secao lb-ag-tablets" aria-labelledby="lb-ag-tablets-titulo"><div class="n-secao-topo"><h2 id="lb-ag-tablets-titulo">Tablets das salas</h2>
      <button class="btn solid" type="button" id="lb-ag-cadastrar" onclick="labAgNovoTablet()" disabled>Cadastrar tablet</button></div><div id="lb-ag-tablets">${UI.esqueleto(2)}</div></section>`);
  $('#lb-main .n-guia').id = 'lb-ag-periodo';
  await labAgCarregar();
}
function labAgSemana(n){ lab.agenda.de = labAgSomar(lab.agenda.de, n); labAgCarregar(); }
function labAgEscolherDia(s){ if (/^\d{4}-\d{2}-\d{2}$/.test(s)){ lab.agenda.de = labAgSegunda(s); labAgCarregar(); } }
async function labAgCarregar(){
  const a = lab.agenda, versao = ++a.versao;
  $('#lb-ag-dia').value = a.de; $('#lb-ag-periodo').textContent = labAgData(a.de) + ' a ' + labAgData(labAgSomar(a.de, 6));
  $('#lb-ag-eventos').innerHTML = estado.carregando(); $('#lb-ag-cadastrar').disabled = true;
  try {
    const [d, t] = await Promise.all([rpc('labbio_agenda', { p_de:a.de, p_ate:labAgSomar(a.de, 6) }), rpc('labbio_dispositivos')]);
    if (versao !== a.versao || rota().sec !== 'agenda' || !lab.eu) return;
    if (d?.status !== 'ok' || t?.status !== 'ok') throw new Error('indisponivel');
    a.dados = d; a.dispositivos = t.dispositivos || [];
    if (a.espaco && !d.espacos.some(s => String(s.id) === a.espaco)) a.espaco = '';
    $('#lb-ag-cadastrar').disabled = !d.espacos.length;
    labAgDesenhar(); labAgTablets();
  } catch(e){
    if (versao !== a.versao || rota().sec !== 'agenda' || e.message === 'sem_acesso') return;
    $('#lb-ag-eventos').innerHTML = estado.erro('Não foi possível carregar a agenda.', deNovo('labAgCarregar()'));
    $('#lb-ag-tablets').innerHTML = '<p class="lb-nada">Não foi possível carregar os tablets.</p>';
  }
}
function labAgFiltrar(id){ lab.agenda.espaco = String(id); labAgDesenhar(); document.querySelector('#lb-ag-filtros [aria-pressed="true"]')?.focus(); }
function labAgDesenhar(){
  const a = lab.agenda;
  $('#lb-ag-filtros').innerHTML = UI.recorte([['', 'Todos'], ...a.dados.espacos.map(s => [String(s.id), s.nome])], a.espaco, 'labAgFiltrar', 'Filtrar por espaço');
  const eventos = a.dados.eventos.filter(e => !a.espaco || String(e.espaco_id) === a.espaco).sort((x, y) => (x.data + (x.hora_inicio || '')).localeCompare(y.data + (y.hora_inicio || '')));
  let dia = '';
  $('#lb-ag-eventos').innerHTML = eventos.length ? `<div class="n-superficie">${eventos.map(e => {
    const c = e.consulta, sit = CONSULTA_EST[c?.situacao];
    const nomes = e.convidados || [], convidados = nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ' e mais ' + (nomes.length - 3) : '');
    const cab = dia !== e.data ? `<h2 class="n-rot lb-ag-dia">${esc(new Date(e.data + 'T12:00:00').toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' }))}</h2>` : ''; dia = e.data;
    return cab + `<article class="lb-ag-evento" data-evento="${esc(e.id)}"><p class="lb-ag-hora">${esc(faixaHora(e) || 'Dia inteiro')}</p>
      <div class="lb-ag-descricao"><h3>${esc(e.titulo)}</h3><p>${esc(e.espaco)}${e.organizador ? `, por ${esc(e.organizador)}` : ''}</p>${convidados ? `<p>Convidados: ${esc(convidados)}</p>` : ''}
        ${c?.situacao === 'conflito' && c.motivo ? `<p class="lb-ag-motivo">${esc(c.motivo)}</p>` : ''}
        ${(e.sobreposicoes || []).map(o => `<p class="lb-ag-cruza">${ic('alerta', 'p')}Cruza com ${esc(o.titulo)} (${esc(faixaHora(o))}).</p>`).join('')}</div>
      ${sit ? `<div class="lb-ag-consulta"><span class="lb-ag-sit">${UI.estado(...sit)}</span>
        ${c.situacao === 'pendente' ? `<span class="lb-ag-bts"><button type="button" class="btn ghost" onclick="labAgDecidir('${esc(c.id)}',true)">Disponível</button><button type="button" class="btn ghost" onclick="labAgConflito('${esc(c.id)}')">Conflito</button></span>` : ''}</div>` : ''}</article>`;
  }).join('')}</div>` : estado.vazio(a.espaco ? 'Nenhum evento nesta semana neste espaço.' : 'Nenhum evento nesta semana.');
}
function labAgConflito(id){
  janelaForm({ pf:'lb-ag', titulo:'Apontar conflito', botao:'Apontar conflito', corpo:UI.campo({ id:'lb-ag-motivo', rotulo:'Motivo do conflito', linhas:3 }), aoEnviar: async () => {
    const motivo = $('#lb-ag-motivo').value.trim();
    if (!motivo) return void UI.erroNoCampo('lb-ag-motivo', 'Informe o motivo do conflito.');
    return labAgDecidir(id, false, motivo);
  } });
}
/* devolve true quando a resposta chegou ao banco; o erro sai como recado */
async function labAgDecidir(id, disponivel, motivo){
  if (lab.agenda.mutando) return; lab.agenda.mutando = true;
  const botoes = [...document.querySelectorAll('#lb-ag-eventos button')]; botoes.forEach(b => b.disabled = true);
  try {
    const d = await rpc('labbio_consulta_decidir', { p_id:id, p_disponivel:disponivel, ...(!disponivel ? { p_motivo:motivo } : {}) });
    if (!['ok', 'invalidada'].includes(d?.status)) throw new Error('indisponivel');
    toast(d.status === 'invalidada' ? 'O evento mudou e a resposta não valeu. Confira de novo.' : 'Resposta registrada.', d.status === 'invalidada');
    if (rota().sec === 'agenda') labAgCarregar();
    return true;
  } catch(e){ if (e.message !== 'sem_acesso') toast('Não foi possível registrar a resposta. Tente de novo.', true); }
  finally { lab.agenda.mutando = false; botoes.forEach(b => b.disabled = false); }
}
function labAgTablets(){
  const ds = lab.agenda.dispositivos;
  $('#lb-ag-tablets').innerHTML = ds.length ? tabela({ id:'lb-ag-tabela', rotulo:'Tablets das salas', colunas:[['Nome', 'nome'], ['Sala'], ['Situação'], ['Último contato', 'rot'], ['Ações', 'fim']], cabeca:{ 4:'<span class="sr">Ações</span>' },
    linhas:ds.map(d => ({ dados:`data-tablet="${esc(d.id)}"`, celulas:[esc(d.rotulo), esc(d.espaco), marcaSit(d.ativo ? 'ativo' : 'revogado'), fmtDT(d.ultimo_contato) || 'Nunca',
      d.ativo ? `<button type="button" class="btn ghost" onclick="labAgRevogar('${esc(d.id)}')" aria-label="Revogar ${esc(d.rotulo)}">Revogar</button>` : ''] })) }) : UI.vazio({ texto:'Nenhum tablet cadastrado.' });
}
function labAgNovoTablet(){
  // labbio_agenda já limita os espaços aos que pertencem ao LABBIO.
  const espacos = lab.agenda.dados?.espacos || []; if (!espacos.length) return;
  janelaForm({ pf:'lb-ag', titulo:'Cadastrar tablet', botao:'Cadastrar tablet', corpo:UI.campo({ id:'lb-ag-sala', rotulo:'Sala', opcoes:espacos.map(s => [s.id, s.nome]) })
    + UI.campo({ id:'lb-ag-rotulo', rotulo:'Nome do tablet', exemplo:'Porta do auditório', extra:{ maxlength:120, autocomplete:'off' } }), aoEnviar:labAgCadastrar });
}
async function labAgCadastrar(janela){
  const rotulo = $('#lb-ag-rotulo').value.trim(), espaco = Number($('#lb-ag-sala').value);
  if (!rotulo) return void UI.erroNoCampo('lb-ag-rotulo', 'Informe o nome do tablet.');
  let criado = false;
  try {
    const d = await rpc('labbio_dispositivo_criar', { p_espaco:espaco, p_rotulo:rotulo });
    if (d?.status !== 'ok') throw new Error('indisponivel');
    criado = true;
    const endereco = new URL(d.endereco, location.origin + '/');
    if (endereco.origin !== location.origin || endereco.pathname !== '/sala.html') throw new Error('endereco_invalido');
    janela.close();
    const d2 = NRO.janela(`<h3>Endereço do tablet</h3><p>Este endereço só aparece agora. Abra no tablet e salve como favorito. Quem tiver o endereço controla o tablet.</p>
      <div class="lb-jan">${UI.campo({ id:'lb-ag-endereco', rotulo:'Endereço', valor:endereco.href, extra:{ readonly:true } })}</div>
      <div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button><button type="button" class="btn solid" onclick="labAgCopiarEndereco()">Copiar</button></div>`, { tamanho:'pequena', persistente:true });
    /* o endereço sai da página no mesmo clique, sem esperar a janela terminar de fechar */
    d2.querySelector('[data-fecha]').addEventListener('click', () => { const i = d2.querySelector('#lb-ag-endereco'); i.value = ''; i.removeAttribute('value'); });
    if (rota().sec === 'agenda') await labAgCarregar();
  } catch(e){
    if (e.message === 'sem_acesso') return;
    if (!criado) return 'Não foi possível cadastrar o tablet. Tente de novo.';
    janela.close(); toast('O tablet foi cadastrado, mas o endereço não veio. Revogue e cadastre de novo.', true);
  }
}
async function labAgCopiarEndereco(){
  const input = $('#lb-ag-endereco'); if (!input) return;
  try { await navigator.clipboard.writeText(input.value); toast('Endereço copiado.'); }
  catch(_){ input.focus(); input.select(); toast('Não foi possível copiar. O endereço está selecionado: copie pelo teclado.', true); }
}
async function labAgRevogar(id){
  const t = lab.agenda.dispositivos.find(x => x.id === id);
  if (lab.agenda.mutando || !await NRO.perguntar({ titulo:`Revogar ${t?.rotulo || 'o tablet'}?`, texto:'O tablet deixa de consultar e controlar a sala.', botao:'Revogar', perigo:true })) return;
  if (lab.agenda.mutando) return; lab.agenda.mutando = true;
  try { const d = await rpc('labbio_dispositivo_revogar', { p_id:id }); if (d?.status !== 'ok') throw new Error('indisponivel'); toast('Tablet revogado.'); if (rota().sec === 'agenda') await labAgCarregar(); }
  catch(e){ if (e.message !== 'sem_acesso') toast('Não foi possível revogar o tablet. Tente de novo.', true); }
  finally { lab.agenda.mutando = false; }
}

/* ---------------- os eventos ---------------- */
$('#lb-menu-bt').addEventListener('click', () => {
  const t = $('#lb-topo'), ab = !t.classList.contains('aberto');
  t.classList.toggle('aberto', ab); $('#lb-menu-bt').setAttribute('aria-expanded', String(ab));
});
window.addEventListener('hashchange', () => {
  if (rota().sec === 'aceitar' || !lab.eu) return iniciar();
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  desenhar(); window.scrollTo(0, 0); $('#lb-h1')?.focus({ preventScroll:true });
});
sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && lab.eu){ lab.eu = null; setTimeout(telaLogin, 0); } });
iniciar();
