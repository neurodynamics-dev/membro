/* ============================================================
   TOUR DO SOMA (membro.neurodynamics.dev/tour)

   O guia de quem chega. Leva a pessoa a criar a conta, ali mesmo, e daí em
   diante mostra o que é dela: os quadros, as atividades, a posição no
   placar, os treinamentos, os avisos.

   Mesmo endereço do SOMA, portanto a mesma sessão: quem entrou no portal
   entra aqui, e vice-versa. O tour só LÊ, pelas mesmas tabelas e funções do
   portal, com a mesma RLS. Escrever é no SOMA: cada etapa leva à tela certa.

   As peças de tela vêm da biblioteca (ui/nro-ui.js: UI e NRO); o que só o
   tour tem fica em tour.css. As regras de quem vê o quê (grupos efetivos,
   Studio, papéis) são cópia das de nucleo/, que espelham as do banco. Mudou
   lá, muda aqui.

   Endereços: #bem-vindo, #conta, #seu-soma, #inicio, #tarefas, #placar,
   #agenda, #treinamentos, #studio, #servicos, #equipe, #celular, #ajuda.
   Os nomes são antigos de propósito: a trilha do banco (onboarding_meu) e o
   portal apontam para eles.
   ============================================================ */
/* tour.html fica na raiz, ao lado do SOMA: os endereços do portal são relativos a ele */
const PORTAL = './';
const FOTOS_BASE = 'https://raw.githubusercontent.com/neurodynamics-dev/nro-pessoal/refs/heads/main/fotos/';
const PKM_ARTE = n => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${n}.png`;
const QR_LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
/* o endereço que se mostra à pessoa: o de verdade quando o tour está no
   domínio da equipe (e acompanha a troca para soma.neurodynamics.dev) */
const ENDERECO = /(^|\.)neurodynamics\.dev$/.test(location.hostname) ? location.host : 'membro.neurodynamics.dev';
/* o link do e-mail de confirmação volta para este tour; o de nova senha,
   para o portal, que o repassa à entrada única, onde se cria a senha */
const URL_VOLTA  = () => location.origin + location.pathname;
const URL_PORTAL = () => new URL(PORTAL, location.href).href;

/* ---------------- o retorno dos e-mails de conta ----------------
   O Supabase volta com #access_token=… (confirmou), #error_description=…
   (link vencido) ou type=recovery (nova senha). Lido antes de a
   biblioteca consumir o endereço. A nova senha é da entrada única. */
const HASH0 = location.hash;
const AUTH0 = (() => {
  if (!/access_token=|error_description=|error_code=/.test(HASH0)) return null;
  const p = new URLSearchParams(HASH0.replace(/^#/, ''));
  return { tipo: p.get('type'), erro: p.get('error_code') || p.get('error'), desc: p.get('error_description') };
})();
if (AUTH0?.tipo === 'recovery') location.replace('auth/entrar/' + HASH0);

/* ---------------- utilidades ---------------- */
const $ = s => document.querySelector(s);
const esc = UI.esc, ic = UI.ic;
const primeiroNome = n => String(n || '').trim().split(/\s+/)[0] || '';
const nomeCurto = n => { const p = String(n || '').trim().split(/\s+/).filter(Boolean); return p.length > 1 ? p[0] + ' ' + p[p.length - 1] : (p[0] || ''); };
const isoDia = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hojeISO = () => isoDia(new Date());
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const mesAtual = () => MESES[new Date().getMonth()];
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/* no ensaio (tour-ensaio.js), as marcas deste navegador ficam à parte, com o prefixo "ensaio:" */
const MARCA = k => (window.__ensaio ? 'ensaio:' : '') + k;
function ler(k, padrao){ try { const v = localStorage.getItem(MARCA(k)); return v == null ? padrao : JSON.parse(v); } catch(e){ return padrao; } }
function gravar(k, v){ try { localStorage.setItem(MARCA(k), JSON.stringify(v)); } catch(e){ /* navegação privada: vale até fechar */ } }
const apagar = k => { try { localStorage.removeItem(MARCA(k)); } catch(e){} };
const toast = (msg, erro) => NRO.recado(msg, { erro });
async function copiar(texto){
  try { await navigator.clipboard.writeText(texto); }
  catch(e){ const ta = document.createElement('textarea'); ta.value = texto; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch(_){} ta.remove(); }
  toast('Endereço copiado.');
}
const _scripts = {};
function carregarScript(src){
  return _scripts[src] ||= new Promise((ok, falha) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = ok; s.onerror = () => { delete _scripts[src]; falha(new Error('não carregou ' + src)); };
    document.head.appendChild(s);
  });
}
/* no celular e dentro do app, a tela do SOMA abre no lugar do tour (o voltar do
   aparelho traz de volta); no computador, numa aba só dela, que cada botão reaproveita */
const emApp = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch(e){ return false; } };
const ALVO = () => { try { return matchMedia('(min-width: 901px) and (pointer: fine)').matches && !emApp() ? ' target="soma"' : ''; } catch(e){ return ''; } };
const noSoma = (rota, rot, cls = 'ghost') => `<a class="btn ${cls}" href="${PORTAL}${rota}"${ALVO()}>${esc(rot)}</a>`;
const lk = (rota, txt) => `<a class="tr-lk" href="${PORTAL}${rota}"${ALVO()}>${txt}</a>`;
const naEtapa = (id, txt) => `<a class="tr-lk" href="#${id}">${txt}</a>`;
const fora = (url, txt) => `<a class="tr-lk" href="${url}" target="_blank" rel="noopener">${txt}</a>`;

/* ---------------- as peças, sobre as da biblioteca ---------------- */
/* um assunto, uma superfície. tam: w5, w7, w12… na grade de doze */
const bloco = ({ tam = 'w12', classe, ...op }) => UI.secao(op).replace('<section class="n-secao', `<section class="n-secao ${tam}${classe ? ' ' + classe : ''}`);
/* a linha que abre uma tela do SOMA, na aba dele */
const linha = ({ rota, ...op }) => UI.item({ ...op, href:PORTAL + rota }).replace(/^<a /, `<a${ALVO()} `);
/* um ladrilho: o quadro do assunto, o nome e uma linha */
const ladrilho = ({ icone, titulo, texto, href, rota }) => { const a = href || rota != null;
  return `<${a ? `a href="${esc(href || PORTAL + rota)}"${rota != null ? ALVO() : ''}` : 'div'} class="tr-tile">${UI.quadro(icone)}<b>${esc(titulo)}</b><small>${texto}</small></${a ? 'a' : 'div'}>`; };
const ladrilhos = l => `<div class="tr-tiles c${l.length % 3 === 0 ? 3 : 4}">${l.map(ladrilho).join('')}</div>`;
/* os passos de um ato, numerados: [ato, detalhe] */
const passos = l => `<ol class="tr-passos">${l.map(([t, d]) => `<li><div><b>${t}</b>${d ? `<p>${d}</p>` : ''}</div></li>`).join('')}</ol>`;
/* fatos soltos: [nome, o que muda] */
const fatos = (l, lado) => `<dl class="tr-fatos${lado ? ' lado' : ''}">${l.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>`;
const duvidas = l => `<div class="faq">${l.map(([p, r]) => `<details><summary>${esc(p)}${ic('mais')}</summary><div class="r">${r}</div></details>`).join('')}</div>`;
const sub = t => `<h3 class="tr-sub">${esc(t)}</h3>`;
const vazio = texto => `<p class="tr-vazio">${texto}</p>`;

/* ---------------- a foto, com a mesma cascata de endereços do portal ---------------- */
const FOTO_EXTS = ['jpg', 'jpeg', 'png', 'webp'];
function fotoErro(img){
  const i = Number(img.dataset.ext || 0) + 1, reg = img.dataset.reg;
  if (reg && i < FOTO_EXTS.length){ img.dataset.ext = i; img.src = FOTOS_BASE + reg + '.' + FOTO_EXTS[i]; }
  else img.remove();
}
/* as iniciais ficam por baixo: sem foto, é só a imagem que sai */
function retrato(m, tam){
  const u = m?.foto_url || (m?.registro != null ? FOTOS_BASE + m.registro + '.jpg' : null);
  const cascata = (!m?.foto_url && m?.registro != null) ? ` data-reg="${esc(m.registro)}" data-ext="0"` : '';
  return UI.retrato({ nome:m?.nome }, tam).replace('</span>', `${u ? `<img src="${esc(u)}" alt="" loading="lazy"${cascata} onerror="fotoErro(this)">` : ''}</span>`);
}
const retratos = (l, max, tam) => `<span class="n-pessoas" role="img" aria-label="${esc(l.map(p => p.nome).join(', '))}">${l.slice(0, max).map(p => retrato(p, tam)).join('')}${l.length > max ? `<span class="mais">e mais ${l.length - max}</span>` : ''}</span>`;

/* ============================================================
   A SESSÃO E O QUE É DA PESSOA
   ============================================================ */
/* 'implicit': o link do e-mail abre em qualquer aparelho, não só no que o pediu */
const sb = window.supabase && window.NROSSO ? NROSSO.cliente({ fluxo:'implicit' }) : null;
const T = { pronto:false, sessao:null, perfil:null, membros:[], grupos:[], studioCfg:null, treCfg:null, cache:{}, missao:null };
/* um select do Supabase é "thenable": isto o torna uma promessa que nunca rejeita */
const q = b => Promise.resolve(b).then(r => r || {}, e => ({ error:e }));

async function carregarBase(){
  T.cache = {}; T.perfil = null; T.membros = []; T.grupos = []; T.studioCfg = null; T.treCfg = null;
  if (!sb){ T.sessao = null; return; }
  let s = null;
  try { s = (await sb.auth.getSession())?.data?.session || null; } catch(e){ s = null; }
  T.sessao = s;
  if (!s) return;
  const uid = s.user?.id;
  const colsG = 'id,nome,prefixo,ativo,chave,ordem,reservado';
  const [p, m, g, sc, tc] = await Promise.all([
    q(sb.from('perfis').select('id,nome,email,papel,registro').eq('id', uid).single()),
    q(sb.from('membros').select('registro,nome,cargo,departamento,status,grupos,gestor_registro,foto_url').order('nome')),
    /* com a árvore (v19), quando existe; sem ela, a lista plana */
    q(sb.from('grupos').select(colsG + ',pai_id,quadro').order('ordem').order('nome'))
      .then(r => r.error ? q(sb.from('grupos').select(colsG).order('ordem').order('nome')) : r),
    q(sb.from('studio_config').select('*').maybeSingle()),
    q(sb.from('treinamento_config').select('grupos_gestores').maybeSingle())
  ]);
  T.perfil = p.data || { id:uid, email:s.user?.email || '', papel:'leitura', registro:null };
  if (!T.perfil.email) T.perfil.email = s.user?.email || '';
  T.membros = m.data || [];
  T.grupos = (g.data || []).filter(x => x.ativo !== false);
  T.studioCfg = sc.error ? null : (sc.data || null);
  T.treCfg = tc.error ? null : (tc.data || null);
}

/* ---- quem é quem: as mesmas regras de gruposEfetivos, podeStudio… da casca ---- */
const logado = () => !!T.sessao;
const vinculado = () => !!T.perfil?.registro;
const papel = () => T.perfil?.papel || 'leitura';
const eu = () => T.membros.find(m => m.registro === T.perfil?.registro) || null;
const grupoPorNome = n => T.grupos.find(g => g.nome === n) || null;
const grupoPorId = id => T.grupos.find(g => g.id === id) || null;
function gruposAcima(g){
  const out = [], vistos = new Set();
  for (let x = g; x && !vistos.has(x.id); x = grupoPorId(x.pai_id)){ vistos.add(x.id); out.push(x); }
  return out;
}
function gruposEfetivos(m){
  const s = new Set();
  (m?.grupos || []).forEach(n => { s.add(n); gruposAcima(grupoPorNome(n)).forEach(g => s.add(g.nome)); });
  return s;
}
const meusGrupos = () => gruposEfetivos(eu());
const estouEmAlgum = ids => { const meus = meusGrupos(); return (ids || []).some(id => meus.has(grupoPorId(id)?.nome)); };
const can = () => ['admin', 'pessoal'].includes(papel());
const podeSelecao = () => ['admin', 'pessoal', 'selecao'].includes(papel());
const podeAprovarStudio = () => papel() === 'admin' || estouEmAlgum(T.studioCfg?.grupos_aprovadores);
const podeStudio = () => podeAprovarStudio() || estouEmAlgum(T.studioCfg?.grupos_acesso);
const gereTreinamentos = () => can() || estouEmAlgum(T.treCfg?.grupos_gestores);
function meusQuadros(){
  const meus = meusGrupos();
  return T.grupos.filter(g => meus.has(g.nome) && g.prefixo && g.quadro !== false)
    .sort((a, b) => (a.ordem || 0) - (b.ordem || 0) || a.nome.localeCompare(b.nome, 'pt'));
}
const PAPEIS = {
  leitura: ['Consulta', 'O papel de todo membro.'],
  selecao: ['Comitê de Seleção', 'O dia a dia e o processo seletivo.'],
  pessoal: ['Depto. de Pessoal', 'O dia a dia, o quadro de pessoal, as solicitações e a gestão.'],
  admin:   ['Administração', 'O sistema inteiro.']
};

/* ---- os dados de cada etapa: lidos uma vez por sessão, só quando a etapa abre ---- */
function dado(k, fn){ return (T.cache[k] ||= fn().then(v => ({ v }), erro => ({ erro }))); }
const falhou = r => { if (r.error) throw r.error; return r.data; };
const minhasAtividades = () => dado('tarefas', async () => falhou(await q(sb.from('atividades')
  .select('id,codigo,titulo,prazo,status,prioridade').eq('responsavel', T.perfil.registro).neq('status', 'concluida').limit(200))) || []);
const placar = () => dado('placar', async () => falhou(await q(sb.rpc('labbio_placar', { p_limite: 10 }))));
const agoraNoLab = () => dado('agora', async () => [...new Set((falhou(await q(sb.from('presencas').select('registro,registrado_em')
  .gte('registrado_em', new Date(Date.now() - 4 * 36e5).toISOString()).order('registrado_em', { ascending:false }).limit(100))) || [])
  .map(x => x.registro))]);
const ultimoCheckin = () => dado('ultimo', async () => (falhou(await q(sb.from('presencas').select('registrado_em')
  .eq('registro', T.perfil.registro).order('registrado_em', { ascending:false }).limit(1))) || [])[0]?.registrado_em || null);
/* quando a pessoa conferiu os dados pela última vez (Conta, Meus dados) */
const meusDadosConferidos = () => dado('dados', async () => falhou(await q(sb.rpc('cadastro_meus_dados')))?.confirmado_em || null);
const meusTreinos = () => dado('treinos', async () => { const d = falhou(await q(sb.rpc('treinamentos_meus'))); return Array.isArray(d) ? d : []; });
const minhaAgenda = () => dado('agenda', async () => falhou(await q(sb.rpc('agenda_itens',
  { p_de: hojeISO(), p_ate: isoDia(new Date(Date.now() + 14 * 864e5)) }))) || []);
/* como a pessoa recebe os avisos fora do SOMA: um canal por assunto (Conta, Avisos).
   Sem linha gravada, a função devolve o padrão: no aparelho, e um resumo por semana */
const meusCanais = () => dado('canais', async () => { const d = falhou(await q(sb.rpc('notificacao_canais_meus')));
  return d?.status === 'ok' && Array.isArray(d.categorias) ? d.categorias : null; });
const canalMexido = c => c.push === false || (c.email || 'semanal') !== 'semanal';
const meuGoogle = () => dado('google', async () => falhou(await q(sb.from('portal_agendas')
  .select('conectado,feed_token').eq('registro', T.perfil.registro).maybeSingle())) || null);
const meusProjetos = () => dado('projetos', async () => {
  const d = falhou(await q(sb.from('projetos').select('id,codigo,nome,grupo_id,supervisor,status,logo_semente').order('nome'))) || [];
  const meus = meusGrupos();
  return d.filter(p => p.status !== 'encerrado' && meus.has(grupoPorId(p.grupo_id)?.nome));
});
const minhasPublicacoes = () => dado('pubs', async () => {
  const r = T.perfil.registro;
  return (falhou(await q(sb.from('studio_publicacoes').select('codigo,titulo,status,data_publicacao,responsavel,criado_por')
    .or(`criado_por.eq.${r},responsavel.eq.${r}`).order('data_publicacao', { ascending:true }))) || []).filter(p => p.status !== 'arquivada');
});

/* ============================================================
   OS PRIMEIROS PASSOS
   O que dá para conferir, o tour confere sozinho; o resto a
   pessoa marca. Sete itens, os mesmos na coluna e na última etapa.
   ============================================================ */
const instalado = () => emApp() || !!ler('nd.instalado', false) || !!ler('nd.tour.celular', false);
/* este navegador recebe as notificações do SOMA? (o mesmo endereço, a mesma inscrição) */
async function aparelhoRecebe(){
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || Notification.permission !== 'granted') return false;
    const reg = await navigator.serviceWorker.getRegistration(PORTAL);
    return !!(reg && await reg.pushManager.getSubscription());
  } catch(e){ return false; }
}
const MISSAO = [
  ['conta',   'Criar conta',                       'conta'],
  ['vinculo', 'Vínculo com o quadro de pessoal',   'conta'],
  ['dados',   'Conferir dados',                    'conta'],
  ['checkin', 'Primeiro check-in',                 'placar'],
  ['celular', 'SOMA na tela do celular',           'celular'],
  ['avisos',  'Escolher os avisos',                'seu-soma'],
  ['treinos', 'Treinamentos obrigatórios em dia',  'treinamentos']
];
/* 2.19.1 (T3): com a conta aberta e vinculada, a coluna mostra a trilha de
   entrada do servidor (onboarding_meu). Sem conta, sem vínculo ou sem a
   migração, vale a lista local. */
async function trilhaServidor(){
  if (!(logado() && vinculado() && sb)) return null;
  try { const r = await sb.rpc('onboarding_meu'); return !r.error && r.data?.status === 'ok' ? r.data : null; }
  catch(e){ return null; }
}
const FATO_LINK = { dados:['#/conta/dados', 'Conferir dados'], termo:['#/conta/termo', 'Abrir o termo'],
                    treinamentos:['#/treinamentos', 'Ver treinamentos'] };
async function estadoMissao(){
  T.trilha = await trilhaServidor();
  if (T.trilha) return { trilha:true };
  const st = { conta: logado(), vinculo: logado() && vinculado(), celular: instalado(),
               checkin: null, avisos: !!ler('nd.tour.avisos', false) || null, treinos: null, dados: null };
  if (logado() && vinculado() && sb){
    const [u, cn, tr, dd] = await Promise.all([ultimoCheckin(), meusCanais(), meusTreinos(), meusDadosConferidos()]);
    st.dados = dd.erro ? null : !!dd.v;
    st.checkin = u.erro ? null : !!u.v;
    if (!st.avisos) st.avisos = !!cn.v?.some(canalMexido) || await aparelhoRecebe() || (cn.erro ? null : false);
    st.treinos = tr.erro ? null : !tr.v.some(t => t.obrigatorio && t.situacao !== 'concluido');
  }
  return st;
}
/* feito cheio, falta hachurado: a mesma leitura no menu, na última etapa e na barra das 13 etapas */
const barraDe = (n, total, rotulo) => UI.partes([[n, ''], [total - n, 'falta']], rotulo);
function missaoHTML(st){
  const doServidor = st?.trilha && T.trilha;
  const itens = doServidor ? T.trilha.etapas.map(x => [x.titulo, x.ancora || 'bem-vindo', !!x.feita])
                           : MISSAO.map(([k, rot, etapa]) => [rot, etapa, st?.[k] === true]);
  const feitos = doServidor ? T.trilha.feitas : itens.filter(x => x[2]).length;
  const total = (doServidor && T.trilha.total) || itens.length;
  return `<div class="tr-missao-topo"><h3>Primeiros passos <span>${feitos} de ${total}</span></h3>
      ${doServidor || logado() ? '' : UI.info('Com a conta aberta, o tour confere cada passo sozinho.', 'Sobre os primeiros passos')}</div>
    ${barraDe(feitos, total, `${feitos} de ${total} feitos`)}
    <ul class="ms-l">${itens.map(([rot, etapa, ok]) => `<li class="${ok ? 'feito' : ''}"><a href="#${esc(etapa)}">${UI.estado(ok ? 'aprovado' : 'aberto', rot, { tom:ok ? 'ok' : '' })}${ok ? '<span class="sr">, feito</span>' : ''}</a></li>`).join('')}</ul>`;
}
const desenharMissao = () => document.querySelectorAll('[data-missao]').forEach(el => el.innerHTML = missaoHTML(T.missao));
async function atualizarMissao(){
  const vez = ++T.missaoN;
  const st = await estadoMissao();
  if (vez !== T.missaoN) return;
  T.missao = st;
  desenharMissao();
  desenharTrilhaEtapa();
}
/* no pé da etapa do tour, a etapa da trilha que ela cobre: leitura se marca (e
   desmarca); fato só mostra o estado e o link para resolver. Nunca bloqueia a navegação. */
function desenharTrilhaEtapa(){
  const el = $('#et-trilha'); if (!el) return;
  const id = ETAPAS[T.ix]?.id, its = (T.trilha?.etapas || []).filter(x => x.ancora === id);
  el.innerHTML = its.map(x => {
    const feito = rot => UI.estado('aprovado', rot);
    if (x.tipo === 'leitura') return `<div class="et-trilha-i"><b>${esc(x.titulo)}</b>${x.feita
      ? `${feito('Lida')}<button type="button" class="btn mini" data-onb="${esc(x.id)}" data-feita="0">Desmarcar</button>`
      : `<button type="button" class="btn ghost mini" data-onb="${esc(x.id)}" data-feita="1">Marcar como lida</button>`}</div>`;
    const [href, rot] = FATO_LINK[x.fato] || ['', ''];
    return `<div class="et-trilha-i"><b>${esc(x.titulo)}</b>${x.feita ? feito('Feito')
      : href ? `<a class="btn ghost mini" href="${PORTAL}${href}"${ALVO()}>${esc(rot)}</a>` : UI.estado('aberto', 'Pendente')}</div>`;
  }).join('');
  el.hidden = !its.length;
}
async function marcarTrilha(id, feita, bt){
  if (bt) bt.disabled = true;
  try {
    const r = await sb.rpc('onboarding_marcar', { p_etapa:id, p_feita:feita });
    if (r.error || r.data?.status !== 'ok') throw r.error || new Error(r.data?.status || 'falhou');
    T.trilha = r.data; T.missao = { trilha:true };
    desenharMissao();
    desenharTrilhaEtapa();
    toast(feita ? 'Marcada como lida.' : 'Desmarcada.');
  } catch(e){ toast('Não foi possível marcar. Tente de novo.', true); if (bt) bt.disabled = false; }
}
T.missaoN = 0;

/* ============================================================
   AS ETAPAS
   Cada uma devolve { titulo, guia, icone, tom, arte, acoes, corpo } e, se
   tiver dados da pessoa, um depois() que preenche os painéis dela.
   ============================================================ */
const STATUS_ATIVIDADE = { backlog:'Backlog', a_fazer:'A fazer', fazendo:'Em andamento', revisao:'Em revisão', concluida:'Concluída' };
const STUDIO_STATUS = { ideia:['Ideia', 'rascunho'], producao:['Em produção', 'andamento1'], aprovacao:['Em aprovação', 'espera'],
  pronta:['Pronta para publicar', 'andamento2'], publicada:['Publicada', 'aprovado'] };

/* o painel da pessoa: a foto dela no canto diz de quem são os dados. Nasce carregando e é preenchido depois */
const vivo = (id, titulo, tam) => bloco({ id, titulo, tam, classe:'vivo',
  acaoHtml:logado() ? retrato(eu() || { nome:T.perfil?.nome || T.perfil?.email }, 'p') : '',
  corpoHtml:`<div class="vivo-corpo" aria-live="polite" aria-busy="true">${UI.esqueleto(3)}</div>` });
function preencher(id, html, vez){
  if (vez != null && vez !== T.desenhoN) return;
  const el = document.querySelector(`#${id} .vivo-corpo`); if (el){ el.innerHTML = html; el.removeAttribute('aria-busy'); }
}
/* o que o painel diz quando não dá para mostrar os dados */
const pedeConta = '<a class="btn ghost" href="#conta">Criar conta ou entrar</a>';
function semDados(){
  if (!sb) return UI.vazio({ titulo:'Sem conexão com o SOMA', acaoHtml:'<button type="button" class="btn ghost" onclick="location.reload()">Recarregar</button>' });
  if (!logado()) return UI.vazio({ titulo:'Disponível com a sua conta', acaoHtml:pedeConta });
  if (!vinculado()) return UI.vazio({ titulo:'Conta sem vínculo com o quadro de pessoal', acaoHtml:'<a class="btn ghost" href="#conta">Como resolver</a>' });
  return null;
}
const erroDados = e => UI.vazio({ titulo:'Não foi possível carregar', texto:e?.message, acaoHtml:'<button type="button" class="btn ghost" onclick="location.reload()">Recarregar</button>' });

/* ---------------- 1. Boas-vindas ---------------- */
function etBemVindo(){
  const nome = logado() ? primeiroNome(T.perfil?.nome || eu()?.nome) : '';
  const ult = ler('nd.tour.ultima', null), ixU = ETAPAS.findIndex(e => e.id === ult);
  const oque = [
    ['caixa', 'Caixa', 'Decisões, pendências e avisos com você', 'inicio'],
    ['atividades', 'Atividades', 'Quadro de cada grupo, com prazo e responsável', 'tarefas'],
    ['labbio', 'Placar do LABBIO', 'Check-in na entrada e ranking do mês', 'placar'],
    ['agenda', 'Agenda', 'Reuniões, convites e prazos, com o Google Agenda', 'agenda'],
    ['capelo', 'Treinamentos', 'Cursos dos seus grupos, com certificado', 'treinamentos'],
    ['studio', 'Studio', 'Peças e calendário das redes', 'studio'],
    ['pedidos', 'Solicitações', 'Declarações, afastamento e reunião com o gestor', 'servicos'],
    ['acessos', 'Acessos', 'Sistemas, grupos e cofre de senhas', 'servicos'],
    ['pessoas', 'Pessoas', 'Diretório, organograma e presença', 'equipe'],
    ['projetos', 'Projetos', 'Carteira, trabalhos e objetivos', 'equipe'],
    ['documentos', 'Arquivos', 'Documentos oficiais, com código e revisão', 'equipe'],
    ['marca', 'Marca', 'Assinatura de e-mail, modelos e manual', 'studio']
  ];
  return {
    titulo: nome ? `Boas-vindas ao SOMA, ${nome}` : 'Boas-vindas ao SOMA',
    guia: 'Trabalho, pessoas e documentos da NeuroDynamics, num endereço e numa conta.',
    tom:'cortex', arte:['seda', { vivo:true, semente:2 }], alta:true,
    acoes: [`<a class="btn confirma" href="#${ixU > 0 ? ETAPAS[ixU].id : 'conta'}">${ixU > 0 ? 'Continuar o tour' : 'Começar o tour'}</a>`],
    corpo: `
      ${ixU > 0 ? `<div class="n-nota neutra retomar w12"><span>Última etapa aberta: <b>${esc(ETAPAS[ixU].rot)}</b></span>
        <a class="btn ghost mini" href="#${ETAPAS[ixU].id}">Continuar</a></div>` : ''}
      ${bloco({ tam:'w5', titulo:'Endereço', info:'SOMA e Portal do Membro são o mesmo sistema. O segundo nome aparece nos e-mails.', corpoHtml:`
        <p class="endereco">${esc(ENDERECO)}</p>
        <div class="n-acoes"><button class="btn ghost" type="button" data-copiar="https://${esc(ENDERECO)}">${ic('copiar')}Copiar</button>${noSoma('', 'Abrir')}</div>
        ${UI.lista([
          UI.item({ iconeHtml:UI.quadro('computador', { tom:'nexo' }), titulo:'Computador', detalhe:'No navegador' }),
          UI.item({ iconeHtml:UI.quadro('celular', { tom:'nexo' }), titulo:'Celular', detalhe:'Ícone na tela de início, sem App Store nem Google Play', href:'#celular', fimHtml:ic('ir', 'n-seta') })])}` })}
      ${bloco({ tam:'w7', titulo:'Tour', corpoHtml:passos([
        ['Criar a conta', 'Com ela aberta, cada etapa mostra as suas informações: quadros, atividades, posição no placar e treinamentos.'],
        ['Seguir as 13 etapas', `Cerca de 10 minutos. A navegação é pelo botão no fim da página, pela lista de etapas ${matchMedia('(max-width:900px)').matches ? '(botão Etapas, no alto)' : '(à esquerda)'} ou pelas setas do teclado.`],
        ['Abrir a tela no SOMA', 'Cada etapa tem o botão da tela correspondente. O progresso fica neste navegador, e o tour continua no rodapé do SOMA.']]) })}
      ${bloco({ titulo:'No SOMA', corpoHtml:ladrilhos(oque.map(([icone, titulo, texto, e]) => ({ icone, titulo, texto, href:'#' + e }))) })}`
  };
}

/* ---------------- 2. Sua conta ---------------- */
const conta = { modo:null, email:'', aviso:null, espera:0 };
function modoInicial(){
  if (AUTH0?.erro) return 'entrar';
  const c = ler('nd.tour.cadastro', null);
  if (c?.email && Date.now() - (c.em || 0) < 3 * 864e5){ conta.email = c.email; return 'espera'; }
  return 'criar';
}
function avisoRetorno(){
  if (!AUTH0?.erro) return '';
  const venceu = /expired|invalid/i.test((AUTH0.erro || '') + ' ' + (AUTH0.desc || ''));
  return UI.nota('atencao', `<p><b>${venceu ? 'O link de confirmação expirou ou já foi usado.' : 'O link de confirmação não funcionou.'}</b>
    Se a conta já foi confirmada, entre. Se não, informe o e-mail e use Reenviar a confirmação.</p>`);
}
/* a senha, com o botão de mostrar dentro do campo (o mesmo desenho de auth/entrar) */
const campoSenha = ({ id, rotulo, auto, ajuda }) => UI.campo({ id, rotulo, ajuda, controleHtml:
  `<div class="tr-junto"><input id="${id}" name="${id}" type="password" autocomplete="${auto}"${ajuda ? ` aria-describedby="${id}-aj"` : ''}>
    <button type="button" class="btn ghost mini" data-ver aria-pressed="false" aria-label="Mostrar a senha">Mostrar</button></div>` });
const campoEmail = (id, extra = {}) => UI.campo({ id, rotulo:'E-mail', tipo:'email', valor:conta.email, exemplo:'nome@neurodynamics.dev', ...extra,
  extra:{ autocomplete:'username', inputmode:'email', ...extra.extra } });
const enviar = (id, rot) => `<button class="btn solid cheio" id="${id}" type="submit">${rot}</button>`;
function authHTML(){
  const m = conta.modo;
  const abas = [['criar', 'Criar conta'], ['entrar', 'Entrar'], ['senha', 'Esqueci a senha']];
  const seg = `<div class="n-recorte" role="group" aria-label="Conta">${abas.map(([k, l]) =>
    `<button type="button" aria-pressed="${m === k || (m === 'espera' && k === 'criar')}" data-modo="${k}">${l}</button>`).join('')}</div>`;
  const aviso = conta.aviso ? UI.nota('', `<p>${conta.aviso}</p>`) : '';
  if (m === 'espera') return `${seg}<div class="tr-form">
      <h3>Confirmação enviada</h3>
      ${UI.pares([['Para', `<b>${esc(conta.email)}</b>`], ['Remetente', 'Portal do Membro'], ['Assunto', 'Confirme o seu e-mail'], ['Botão', 'Confirmar meu e-mail']])}
      <p class="n-ajuda">Sem mensagem em alguns minutos, confira o spam e as abas Promoções e Atualizações. Se o link abrir em outro navegador, volte aqui e entre com o e-mail e a senha.</p>
      <div class="n-acoes"><button class="btn solid" type="button" data-modo="entrar">Já confirmei</button>
        <button class="btn ghost" type="button" id="b-reenviar">Reenviar o e-mail</button>
        <button class="btn" type="button" data-modo="criar" data-limpa>Usar outro e-mail</button></div>
      <p class="tr-msg" id="e-msg" role="status"></p></div>`;
  if (m === 'entrar') return `${seg}${avisoRetorno()}${aviso}<form class="tr-form" id="f-entrar" novalidate>
      ${campoEmail('l-email')}
      ${campoSenha({ id:'l-senha', rotulo:'Senha', auto:'current-password' })}
      <p class="n-erro" id="l-erro" role="alert"></p>
      ${enviar('l-btn', 'Entrar')}
      <button type="button" class="btn" id="b-reenviar-l">Reenviar a confirmação</button>
      <p class="tr-msg" id="e-msg" role="status"></p></form>`;
  if (m === 'senha') return `${seg}${aviso}<form class="tr-form" id="f-senha" novalidate>
      ${campoEmail('s-email', { rotulo:'E-mail da conta', info:'O link chega por e-mail e abre a tela de nova senha. Abra-o neste mesmo navegador.' })}
      ${enviar('s-btn', 'Enviar o link')}
      <p class="tr-msg" id="s-msg" role="status"></p></form>`;
  return `${seg}${aviso}<form class="tr-form" id="f-criar" novalidate>
      ${campoEmail('c-email', { ajuda:'O que está no quadro de pessoal: o @neurodynamics.dev ou o pessoal informado na entrada.',
        info:'O SOMA procura este endereço no quadro de pessoal e liga a conta ao registro. Com outro e-mail, a conta fica sem atividades e sem check-in até o Depto. de Pessoal fazer o vínculo.', extra:{ autocomplete:'email' } })}
      ${campoSenha({ id:'c-senha', rotulo:'Senha', auto:'new-password', ajuda:'Pelo menos 8 caracteres.' })}
      ${campoSenha({ id:'c-senha2', rotulo:'Repetir a senha', auto:'new-password' })}
      <p class="n-erro" id="c-erro" role="alert"></p>
      ${enviar('c-btn', 'Criar conta')}</form>`;
}
const passosDaConta = n => `<div class="linha-passos">${UI.caminho(['E-mail e senha', 'Confirmação por e-mail', logado() || n > 2 ? 'Vínculo com o quadro' : 'Entrada'].map((nome, i) =>
  ({ nome, situacao:i < n ? 'feito' : i === n ? 'agora' : 'falta' })), 'Etapas da conta')}</div>`;
function etConta(){
  if (!sb) return {
    titulo: 'Criar conta', guia: 'A conexão com o SOMA não carregou nesta página. A conta também se cria na tela de entrada do SOMA.', tom:'nexo', arte:['veu', { v:.2 }],
    acoes:[noSoma('', 'Abrir o SOMA')], corpo: ''
  };
  if (logado()){
    const m = eu(), ok = vinculado();
    const [pl, pd] = PAPEIS[papel()] || PAPEIS.leitura;
    return {
      titulo: ok ? ['Conta pronta', primeiroNome(T.perfil?.nome || m?.nome)].filter(Boolean).join(', ') : 'Conta sem vínculo',
      guia: ok ? 'O mesmo e-mail e a mesma senha valem no SOMA, no check-in do LABBIO e nas outras plataformas.'
               : 'Falta ligar a conta ao seu registro no quadro de pessoal.',
      tom:'nexo', arte:['veu', { v:ok ? 1 : .66 }],
      acoes: ok ? [noSoma('#/conta/dados', 'Conferir dados')] : [],
      corpo: `
        ${ok ? '' : bloco({ titulo:'Vínculo com o quadro', corpoHtml:`${passos([
            ['Enviar o e-mail desta conta ao Depto. de Pessoal', `<span class="n-cod">${esc(T.perfil?.email || '')}</span> não está na sua ficha.`],
            ['Aguardar o vínculo', 'O Depto. de Pessoal faz em Acessos, Contas. Vale na hora.'],
            ['Recarregar esta página', 'Até lá, a conta não recebe atividades, não comenta, não faz check-in e não abre solicitações.']])}` })}
        ${bloco({ tam:'w7', titulo:'Perfil', classe:'vivo', id:'v-conta', corpoHtml:`
          <div class="tr-perfil">${retrato(m || { nome:T.perfil?.nome || T.perfil?.email }, 'g')}
            <div><b>${esc(T.perfil?.nome || m?.nome || 'Sem nome no quadro')}</b><small>${esc(T.perfil?.email || '')}</small></div></div>
          ${passosDaConta(ok ? 3 : 2)}
          ${UI.pares([ok && ['Registro', `<span class="n-cod">${esc(String(T.perfil.registro).padStart(3, '0'))}</span>`],
            ['Papel', `${esc(pl)}<small>${esc(pd)}</small>`],
            m?.cargo && ['Cargo', `${esc(m.cargo)}${m.departamento ? `<small>${esc(m.departamento)}</small>` : ''}`],
            m?.status && ['Situação', esc(m.status)]])}` })}
        ${bloco({ tam:'w5', titulo:'Ajustes', info:'Num computador de uso comum, saia ao terminar: no SOMA, a saída fica no menu da conta, no alto à direita.', corpoHtml:`${UI.lista([
            linha({ rota:'#/conta/dados', iconeHtml:UI.quadro('pessoa'), titulo:'Meus dados', detalhe:'Conferência a cada semestre, e quando algo mudar', fimHtml:ic('ir', 'n-seta') }),
            linha({ rota:'#/conta/seguranca', iconeHtml:UI.quadro('escudo'), titulo:'Segurança', detalhe:'Senha, segunda etapa e aparelhos', fimHtml:ic('ir', 'n-seta') }),
            linha({ rota:'#/acessos/cofre', iconeHtml:UI.quadro('cofre'), titulo:'Cofre de senhas', detalhe:'Senhas das contas da equipe. A sua não se compartilha', fimHtml:ic('ir', 'n-seta') })])}
          <div class="n-acoes">${noSoma('', 'Abrir o SOMA')}<button class="btn" type="button" id="b-sair">${ic('sair')}Sair desta conta</button></div>` })}`
    };
  }
  conta.modo ||= modoInicial();
  return {
    titulo: 'Criar conta',
    guia: 'Uma conta para o SOMA, o check-in do LABBIO e as outras plataformas da equipe.',
    tom:'nexo', arte:['veu', { v:conta.modo === 'espera' ? .5 : .2 }], leve:true,
    corpo: `
      ${bloco({ tam:'w7', titulo:'Conta', info:'A senha é pessoal. Ninguém da equipe solicita a sua senha, nem o Depto. de Pessoal.', corpoHtml:`
        <div id="tr-conta-passos">${passosDaConta(conta.modo === 'espera' ? 1 : 0)}</div><div class="auth" id="auth">${authHTML()}</div>` })}
      ${bloco({ tam:'w5', titulo:'E-mail de confirmação', corpoHtml:`<div class="mk-email" role="img" aria-label="Exemplo do e-mail: Portal do Membro, assunto Confirme o seu e-mail, botão Confirmar meu e-mail">
          <div class="me-cab"><span class="n-retrato">P</span><span><b>Portal do Membro</b><small>portal@soma.neurodynamics.dev</small></span><small>agora</small></div>
          <b class="me-ass">Confirme o seu e-mail</b>
          <p>Falta um clique para a sua conta no portal ficar pronta.</p><span class="btn solid">Confirmar meu e-mail</span></div>` })}
      ${bloco({ titulo:'Problemas com a conta', corpoHtml:duvidas([
        ['E-mail de confirmação não chegou', 'Procure no spam e nas abas Promoções e Atualizações, e confira o endereço. Depois de alguns minutos, use <b>Reenviar o e-mail</b>. O envio tem limite: espere um minuto entre um e outro.'],
        ['E-mail já tem conta', 'Entre com ele em <b>Entrar</b>. Sem a senha, <b>Esqueci a senha</b> envia um link para criar outra.'],
        ['Conta sem vínculo', 'O e-mail usado não está na sua ficha. Envie-o ao Depto. de Pessoal: o vínculo vale na hora.']]) })}`
  };
}
function mudarModo(m){
  conta.modo = m;
  const a = $('#auth'); if (!a) return;
  a.innerHTML = authHTML();
  const ps = $('#tr-conta-passos'); if (ps) ps.innerHTML = passosDaConta(m === 'espera' ? 1 : 0);
  a.querySelector('input')?.focus();
}
function traduzErro(e, padrao){
  const m = String(e?.message || '');
  if (/rate limit|too many|seconds|security purposes/i.test(m)) return 'Muitas tentativas em pouco tempo. Espere um minuto e tente de novo.';
  if (/password/i.test(m)) return 'A senha não foi aceita. Use pelo menos 8 caracteres, misturando letras e números.';
  if (/invalid.*email|email.*invalid|validate email/i.test(m)) return 'Endereço de e-mail inválido. Confira o que foi digitado.';
  if (/fetch|network|failed to|load failed/i.test(m)) return 'Sem conexão com o SOMA agora. Confira a internet e tente de novo.';
  return `${padrao}: ${m || 'sem resposta do servidor'}.`;
}
async function criarConta(){
  const email = $('#c-email').value.trim().toLowerCase(), p1 = $('#c-senha').value, p2 = $('#c-senha2').value;
  const erro = t => { $('#c-erro').textContent = t; };
  if (!email || !p1) return erro('Preencha o e-mail e a senha.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro('Confira o e-mail: o endereço está incompleto.');
  if (p1.length < 8) return erro('A senha precisa ter pelo menos 8 caracteres.');
  if (p1 !== p2) return erro('As duas senhas não conferem.');
  const bt = $('#c-btn'); bt.disabled = true; erro('');
  let r; try { r = await sb.auth.signUp({ email, password:p1, options:{ emailRedirectTo: URL_VOLTA() } }); } catch(e){ r = { error:e }; }
  bt.disabled = false;
  const { data, error } = r || {};
  const jaTem = () => { conta.email = email; conta.aviso = '<b>Este e-mail já tem conta.</b> Entre com ele, ou use Esqueci a senha.'; mudarModo('entrar'); };
  if (error) return /already|registered|exists/i.test(error.message || '') ? jaTem() : erro(traduzErro(error, 'Não foi possível criar a conta'));
  /* com a confirmação ligada, o Supabase devolve um usuário sem identities quando o e-mail já existia */
  if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return jaTem();
  if (data?.session){ await aoMudarSessao('Conta criada.'); return; }
  conta.email = email; conta.aviso = null;
  gravar('nd.tour.cadastro', { email, em: Date.now() });
  mudarModo('espera');
}
async function entrar(){
  const email = $('#l-email').value.trim(), senha = $('#l-senha').value;
  const erro = t => { $('#l-erro').innerHTML = t; };
  if (!email || !senha) return erro('Preencha o e-mail e a senha.');
  const bt = $('#l-btn'); bt.disabled = true; erro('');
  let r; try { r = await sb.auth.signInWithPassword({ email, password: senha }); } catch(e){ r = { error:e }; }
  bt.disabled = false;
  const e = r?.error;
  if (e){
    conta.email = email;
    if (/not confirmed/i.test(e.message || '') || e.code === 'email_not_confirmed')
      return erro('Falta confirmar o e-mail. Procure a mensagem <b>Confirme o seu e-mail</b> (confira o spam) ou use Reenviar a confirmação.');
    if (/invalid login|invalid credentials/i.test(e.message || '') || e.code === 'invalid_credentials')
      return erro('E-mail ou senha incorretos. Sem a senha, use <b>Esqueci a senha</b>. Sem conta, use <b>Criar conta</b>.');
    return erro(esc(traduzErro(e, 'Não foi possível entrar')));
  }
  await aoMudarSessao();
}
async function pedirSenha(){
  const email = $('#s-email').value.trim().toLowerCase(), msg = $('#s-msg');
  msg.className = 'tr-msg';
  if (!email){ msg.classList.add('erro'); msg.textContent = 'Informe o e-mail da conta.'; return; }
  const bt = $('#s-btn'); bt.disabled = true;
  let r; try { r = await sb.auth.resetPasswordForEmail(email, { redirectTo: URL_PORTAL() }); } catch(e){ r = { error:e }; }
  bt.disabled = false;
  if (r?.error){ msg.classList.add('erro'); msg.textContent = traduzErro(r.error, 'Não foi possível enviar'); return; }
  conta.email = email;
  msg.classList.add('ok');
  msg.textContent = `Se ${email} tiver conta, o link chega em instantes (confira o spam). Abra-o neste navegador para criar a senha nova.`;
}
async function reenviar(bt){
  const email = (conta.modo === 'entrar' ? $('#l-email')?.value.trim() : conta.email) || conta.email;
  const msg = $('#e-msg'); if (!msg) return;
  msg.className = 'tr-msg';
  if (!email){ msg.classList.add('erro'); msg.textContent = 'Informe o e-mail.'; return; }
  if (Date.now() < conta.espera){ msg.classList.add('erro'); msg.textContent = 'Espere um minuto para solicitar outro e-mail.'; return; }
  if (typeof sb.auth.resend !== 'function'){ msg.classList.add('erro'); msg.textContent = 'Crie a conta de novo com o mesmo e-mail para receber outra confirmação.'; return; }
  if (bt) bt.disabled = true;
  let r; try { r = await sb.auth.resend({ type:'signup', email, options:{ emailRedirectTo: URL_VOLTA() } }); } catch(e){ r = { error:e }; }
  if (bt) bt.disabled = false;
  if (r?.error){ msg.classList.add('erro'); msg.textContent = traduzErro(r.error, 'Não foi possível reenviar'); return; }
  conta.espera = Date.now() + 60e3; conta.email = email;
  msg.classList.add('ok'); msg.textContent = `E-mail reenviado para ${email}. Confira também o spam.`;
}
function ligarConta(){
  const a = $('#auth');
  if (a && !a.dataset.ligado){
    a.dataset.ligado = '1';
    a.addEventListener('click', e => {
      const m = e.target.closest('[data-modo]');
      if (m){ if (m.hasAttribute('data-limpa')){ conta.email = ''; apagar('nd.tour.cadastro'); }
        conta.aviso = null; mudarModo(m.dataset.modo); return; }
      const v = e.target.closest('[data-ver]');
      if (v){ const inp = v.parentNode.querySelector('input'); const mostra = inp.type === 'password';
        inp.type = mostra ? 'text' : 'password'; v.textContent = mostra ? 'Ocultar' : 'Mostrar'; v.setAttribute('aria-pressed', String(mostra));
        v.setAttribute('aria-label', mostra ? 'Ocultar a senha' : 'Mostrar a senha'); return; }
      if (e.target.closest('#b-reenviar, #b-reenviar-l')) reenviar(e.target.closest('button'));
    });
    a.addEventListener('submit', e => {
      e.preventDefault();
      if (e.target.id === 'f-criar') criarConta();
      else if (e.target.id === 'f-entrar') entrar();
      else if (e.target.id === 'f-senha') pedirSenha();
    });
  }
  $('#b-sair')?.addEventListener('click', async () => {
    try { await sb.auth.signOut({ scope:'local' }); } catch(e){}
    conta.modo = 'entrar'; await aoMudarSessao('Você saiu da conta neste navegador.');
  });
}

/* ---------------- 3. Seu SOMA ---------------- */
/* o menu da 3.0 (nucleo/menu.js), com o que esta conta vê. tem: true, false ou null (depende da conta) */
function espacos(){
  const log = logado(), qs = log ? meusQuadros() : [], gere = log ? (can() || podeSelecao()) : null;
  return [
    { bloco:'Meu dia', rot:'Início', ic:'inicio', tom:'cortex', tem:true, rota:'#/', ds:'Avisos, pendências e a semana' },
    { bloco:'Meu dia', rot:'Caixa', ic:'caixa', tem:true, rota:'#/caixa', ds:'O que decidir, o que fazer e os avisos' },
    { bloco:'Meu dia', rot:'Agenda', ic:'agenda', tem:true, rota:'#/agenda', ds:'Eventos, convites, ausências e o calendário da UFMG' },
    { bloco:'Meu dia', rot:'Atividades', ic:'atividades', tem:true, rota:'#/atividades', ds: qs.length ? qs.map(g => `${g.nome} (${g.prefixo})`).join(', ') : 'Um quadro por grupo' },
    { bloco:'Equipe', rot:'Solicitações', ic:'pedidos', tem:true, rota:'#/pedidos', ds:'Declarações, afastamento, reunião e ouvidoria' },
    { bloco:'Equipe', rot:'Pessoas', ic:'pessoas', tem:true, rota:'#/pessoas', ds:'Diretório, organograma, presença e treinamentos' },
    { bloco:'Equipe', rot:'Acessos', ic:'acessos', tem:true, rota:'#/acessos', ds:'Seus acessos, sistemas e cofre de senhas' },
    { bloco:'Equipe', rot:'Diretório Ativo', ic:'grupo', tom:'nexo', tem:true, rota:'#/diretorio', ds:'Grupos, entrada e o que cada grupo recebe' },
    { bloco:'Equipe', rot:'Recursos', ic:'recursos', tem:true, rota:'#/arquivos', ds:'Arquivos, patrimônio, biblioteca e marca' },
    { bloco:'Equipe', rot:'Projetos', ic:'projetos', tem:true, rota:'#/projetos', ds:'Carteira, trabalhos e objetivos' },
    { bloco:'Gestão', rot:'Gestão', ic:'gestao', tem:gere, rota:papel() === 'selecao' ? '#/selecao' : '#/admin',
      ds: papel() === 'selecao' ? 'Seleção e Configurações' : 'Painel, Seleção, Relatórios e Configurações',
      porque:'Depto. de Pessoal, Administração, Comitê de Seleção e lideranças' },
    { bloco:'Plataformas', rot:'Studio', ic:'studio', tem: log ? podeStudio() : null, rota:'#/studio', ds:'Peças e planejamento das redes',
      porque:'Grupos da comunicação. O acesso se solicita em Solicitações' }
  ];
}
/* o menu desta conta, nos mesmos blocos do SOMA; o que ela não alcança diz por quê */
function menuHTML(){
  const es = espacos();
  const uma = e => `<li class="${e.tem === true ? 'seu' : e.tem === false ? 'fora' : 'talvez'}">${linha({ rota:e.rota, iconeHtml:UI.quadro(e.ic, e.tom ? { tom:e.tom } : {}), titulo:e.rot,
    detalhe:e.tem === true ? e.ds : e.porque, fimHtml:e.tem === true ? ic('ir', 'n-seta') : UI.estado('cancelado', e.tem === false ? 'Sem acesso' : 'Conforme o grupo', { fraco:true }) })}</li>`;
  const bl = b => `<div>${sub(b)}<ul class="mm-l">${es.filter(e => e.bloco === b).map(uma).join('')}</ul></div>`;
  return `<div class="tr-duas"><div>${bl('Meu dia')}${bl('Gestão')}${bl('Plataformas')}</div><div>${bl('Equipe')}</div></div>`;
}
const EMAIL_CANAL = { instantaneo:'na hora', diario:'resumo do dia', semanal:'resumo da semana', nunca:'desligado' };
function etSeu(){
  const log = logado();
  return {
    titulo: 'Seu SOMA',
    guia: log ? 'O menu, os grupos e os avisos da sua conta.' : 'O menu muda conforme os grupos e o papel de cada pessoa.',
    tom:'iris', arte:['fitas', { semente:4 }], acoes:[noSoma('#/diretorio', 'Meus grupos'), noSoma('#/conta', 'Minha conta', '')],
    corpo: `
      ${vivo('v-seu', 'Perfil e grupos')}
      ${bloco({ titulo:'Menu', corpoHtml:`<div id="espacos-l">${menuHTML()}</div>` })}
      ${bloco({ titulo:'Navegação', corpoHtml:ladrilhos([
        { icone:'menu', titulo:'Menu', texto:'À esquerda. No celular, o botão Menu e a barra de baixo' },
        { icone:'buscar', titulo:'Busca', texto:'<kbd>/</kbd> ou <kbd>Ctrl K</kbd> (<kbd>⌘ K</kbd> no Mac). Acha telas, pessoas, eventos, treinamentos e atividades pelo código, como ORT-14' },
        { icone:'sino', titulo:'Avisos', texto:'O sino, no alto. Atividade nova, prazo, convite e revisão. Os lidos saem em 30 dias' },
        { icone:'grade', titulo:'Plataformas', texto:'A marca, no alto, abre Studio, Projects, LABBIO, Brand e Auth' },
        { icone:'conta', titulo:'Sua conta', texto:'A foto, no alto à direita: tema claro ou escuro, atalhos do teclado e saída' },
        { icone:'mais', titulo:'Rodapé', texto:'Relatar um problema, este tour e a ouvidoria anônima' }]) })}
      ${bloco({ titulo:'Avisos fora do SOMA', info:'A Caixa recebe todos os avisos. Fora dela, cada assunto tem o seu canal.',
        acaoHtml:`<a href="${PORTAL}#/conta/avisos"${ALVO()}>Configurar avisos</a>`, corpoHtml:`
        <div class="tr-duas"><div>${UI.lista([
            UI.item({ iconeHtml:UI.quadro('celular', { tom:'nexo' }), titulo:'No aparelho', detalhe:'Notificação do celular ou do computador, com o SOMA fechado. Cada aparelho se liga por si; no iPhone, só com o SOMA na tela de início', href:'#celular', fimHtml:ic('ir', 'n-seta') }),
            UI.item({ iconeHtml:UI.quadro('email', { tom:'ion' }), titulo:'Por e-mail', detalhe:'Na hora, resumo do dia (8h), resumo da semana (segunda, 8h) ou desligado. Vai para o e-mail NRO da ficha ou, sem ele, para o pessoal' }),
            UI.item({ iconeHtml:UI.quadro('enviar', { tom:'glia' }), titulo:'Teste', detalhe:'Enviar teste, no aparelho, e Enviar e-mail de teste' })])}</div>
          <div id="v-avisos">${UI.vazio(log && vinculado() ? { titulo:'Carregando os seus canais' } : { titulo:'Seus canais, com a conta aberta', acaoHtml:log ? '' : pedeConta })}</div></div>` })}`,
    depois: async vez => {
      const sd = semDados();
      if (sd && !logado()) return preencher('v-seu', sd, vez);
      const m = eu();
      const direto = new Set(m?.grupos || []), todos = meusGrupos();
      const herdados = [...todos].filter(n => !direto.has(n));
      const gestor = m?.gestor_registro != null ? T.membros.find(x => x.registro === m.gestor_registro) : null;
      const [pl, pd] = PAPEIS[papel()] || PAPEIS.leitura;
      const etq = (n, cls = '') => `<span class="n-tag${cls}">${esc(n)}</span>`;
      preencher('v-seu', `<div class="tr-duas"><div>
          <div class="tr-perfil">${retrato(m || { nome:T.perfil?.nome }, 'g')}<div><b>${esc(m?.nome || T.perfil?.nome || T.perfil?.email)}</b>
            <small>${esc([m?.cargo, m?.departamento].filter(Boolean).join(', ') || 'Cargo não informado no quadro')}</small></div></div>
          ${UI.pares([['Papel', `${esc(pl)}<small>${esc(pd)}</small>`], ['Gestor imediato', gestor ? esc(gestor.nome) : 'Não informado no quadro'],
            ['Studio', podeStudio() ? (podeAprovarStudio() ? 'Entra e aprova publicações' : 'Entra') : 'Sem acesso']])}</div>
        <div>${sub('Grupos')}${todos.size ? `<div class="tr-etqs">${[...direto].map(n => etq(n)).join('')}</div>` : vazio('Nenhum grupo na ficha. A inclusão se solicita no Diretório Ativo.')}
          ${herdados.length ? `<h3 class="tr-sub">Herdados ${UI.info('Vêm de um grupo seu que fica dentro deles.', 'Sobre os grupos herdados')}</h3><div class="tr-etqs">${herdados.map(n => etq(n, ' herdado')).join('')}</div>` : ''}
          ${vinculado() ? '' : UI.nota('atencao', `<p>Conta sem vínculo com o quadro. ${naEtapa('conta', 'Como resolver')}</p>`)}</div></div>`, vez);
      if (logado() && vinculado()){
        const [cn, ap] = await Promise.all([meusCanais(), aparelhoRecebe()]); if (vez !== T.desenhoN) return;
        const el = $('#v-avisos'); if (!el) return;
        const l = cn.v || [], conta = k => l.filter(c => (c.email || 'semanal') === k).length, noAp = l.filter(c => c.push !== false).length;
        const mexeu = ap || l.some(canalMexido) || !!ler('nd.tour.avisos', false);
        el.innerHTML = `${sub('Seus canais')}${UI.pares([
            ['Este aparelho', UI.estado(ap ? 'aprovado' : 'aberto', ap ? 'Notificações ligadas' : 'Notificações desligadas', { tom:ap ? 'ok' : '' })],
            l.length && ['No aparelho', `${noAp} de ${l.length} assuntos${barraDe(noAp, l.length, `${noAp} de ${l.length} assuntos no aparelho`)}`],
            l.length && ['Por e-mail', Object.keys(EMAIL_CANAL).filter(conta).map(k => `${conta(k)} ${EMAIL_CANAL[k]}`).join(', ')]])}
          ${cn.erro ? vazio('Não foi possível ler os canais por e-mail.') : ''}
          ${mexeu ? '' : `<div class="n-acoes"><button class="btn ghost" type="button" data-marcar="nd.tour.avisos">Manter assim</button></div>`}`;
      }
    }
  };
}

/* ---------------- 4. Início e Caixa ---------------- */
function etInicio(){
  const leg = [
    ['Quadro de avisos', 'Comunicados da equipe, em rodízio'],
    ['Pendências', 'Aprovações, respostas, acessos, prazos e treinamentos obrigatórios. O mais urgente vem maior; o que zerou vira uma linha'],
    ['Minhas atividades', 'As abertas, com as atrasadas primeiro'],
    ['Agenda do dia', 'O expediente, os compromissos e o agora'],
    ['Esta semana', 'Eventos, prazos, publicações e treinamentos a vencer. Os convites se respondem ali'],
    ['Abrir', 'Endereços que a equipe mais usa'],
    ['Publicações', 'As últimas da equipe'],
    ['No LABBIO', 'Quem está lá, a sua posição e a sua sequência']
  ];
  const cx = [
    ['Para decidir', '#/caixa', 'carimbo', 'Aprovações, revisões e liberações com você'],
    ['Para fazer', '#/caixa/fazer', 'checklist', 'Convites, prazos, acessos e treinamentos'],
    ['Avisos', '#/caixa/avisos', 'sino', 'O que aconteceu. Um a um, ou todos os lidos de uma vez'],
    ['Encerradas', '#/caixa/resolvidos', 'historico', 'O que já teve resposta']
  ];
  return {
    titulo: 'Início e Caixa', guia: 'O Início mostra o dia. A Caixa guarda o que espera por você.',
    tom:'cortex', arte:['ceu', { hora:new Date().getHours() + new Date().getMinutes() / 60 }],
    acoes:[noSoma('', 'Abrir o Início'), noSoma('#/caixa', 'Abrir a Caixa', '')],
    corpo: `
      ${vivo('v-inicio', 'Seu dia')}
      ${bloco({ titulo:'Início', corpoHtml:`<div class="tr-lado"><div class="mk mk-home" aria-hidden="true">${
        ['Avisos', 'Pendências', 'Atividades', 'Hoje', 'Esta semana', 'Abrir', 'Publicações', 'No LABBIO'].map((t, i) => `<div class="h${i + 1}"><i>${i + 1}</i>${t}</div>`).join('')}</div>
        <ol class="tr-legenda">${leg.map(([t, d]) => `<li><div><b>${t}</b><small>${d}</small></div></li>`).join('')}</ol></div>` })}
      ${bloco({ titulo:'Caixa', corpoHtml:ladrilhos(cx.map(([titulo, rota, icone, texto]) => ({ titulo, rota, icone, texto }))) })}`,
    depois: async vez => {
      const sd = semDados(); if (sd) return preencher('v-inicio', sd, vez);
      const [ag, ta, tr] = await Promise.all([minhaAgenda(), minhasAtividades(), meusTreinos()]);
      if (vez !== T.desenhoN) return;
      const hoje = hojeISO(), ate7 = isoDia(new Date(Date.now() + 7 * 864e5));
      const evs = ag.erro ? null : ag.v.filter(i => i.origem === 'evento' && (i.sou_convidado || i.sou_dono) && i.minha_resposta !== 'nao'
        && i.data_inicio >= hoje && i.data_inicio <= ate7);
      const conv = ag.erro ? null : ag.v.filter(i => i.origem === 'evento' && i.sou_convidado && i.minha_resposta === 'pendente');
      const ats = ta.erro ? null : ta.v.filter(t => t.status !== 'backlog');
      const atras = ats ? ats.filter(t => t.prazo && String(t.prazo).slice(0, 10) < hoje).length : 0;
      const obr = tr.erro ? null : tr.v.filter(t => t.obrigatorio), pend = obr?.filter(t => t.situacao !== 'concluido');
      const n = l => l == null ? 'sem dado' : l.length;
      preencher('v-inicio', UI.metricas([
        [n(evs), 'Eventos em 7 dias', { href:'#agenda' }],
        [n(conv), 'Convites sem resposta', { href:'#agenda' }],
        [n(ats), 'Atividades abertas', { href:'#tarefas', sub:ats?.length ? (atras ? plural(atras, 'atrasada', 'atrasadas') : 'nenhuma atrasada') : '' }],
        [n(pend), 'Treinamentos por fazer', { href:'#treinamentos', peHtml:obr?.length ? barraDe(obr.length - pend.length, obr.length, `${obr.length - pend.length} de ${obr.length} em dia`) : '' }]]), vez);
    }
  };
}

/* ---------------- 5. Atividades ---------------- */
const EXEMPLO_ATIVIDADES = [
  { codigo:'SIN-3', titulo:'Estudar o filtro de Kalman', status:'backlog', prioridade:'baixa' },
  { codigo:'ORT-15', titulo:'Revisar o USRS', status:'a_fazer', prioridade:'media', quando:'até 7 nov' },
  { codigo:'ORT-14', titulo:'Calibrar o encoder da bancada 2', status:'fazendo', prioridade:'alta', quando:'vence amanhã', tom:'atencao' },
  { codigo:'NEB-8', titulo:'Relatório do teste 3', status:'revisao', prioridade:'media', quando:'até 2 out' },
  { codigo:'ORT-9', titulo:'Montar a bancada', status:'concluida', prioridade:'baixa' }
];
const COLUNAS = [
  ['backlog', 'Backlog', 'rascunho', 'Ideia ainda sem plano'],
  ['a_fazer', 'A fazer', 'aberto', 'Combinada, não começou'],
  ['fazendo', 'Em andamento', 'andamento1', 'Alguém está nela'],
  ['revisao', 'Em revisão', 'espera', 'Falta conferir'],
  ['concluida', 'Concluída', 'aprovado', 'Entregue']
];
/* a atividade como o quadro do SOMA a mostra (as classes são as do quadro da biblioteca) */
function atividadeHTML(t, pessoa){
  const pri = { alta:'Alta', urgente:'Urgente' }[t.prioridade];
  return `<div class="n-kan-cartao${t.sinal ? ' trava' : ''}${t.status === 'concluida' ? ' apagado' : ''}"><div class="n-kan-topo"><span class="n-cod">${esc(t.codigo)}</span>${ /* auditar: ok, apagado é a classe do cartão na biblioteca */
      pri ? `<span class="n-kan-nivel ${t.prioridade === 'urgente' ? 'erro' : ''}">${ic('bandeira')}${pri}</span>` : ''}</div>
    <span class="n-kan-tit">${esc(t.titulo)}</span>${t.sinal ? `<span class="n-kan-alerta">${ic('alerta')}${esc(t.sinal)}</span>` : ''}
    <div class="n-kan-pe">${retrato(pessoa || { nome:'Bruno Tavares' }, 'p')}${t.quando ? `<span class="n-kan-meta"><span class="n-kan-prazo ${t.tom || ''}">${esc(t.quando)}</span></span>` : ''}</div></div>`;
}
function quadroHTML(l, pessoa){
  return `<div class="mk tr-kan" role="group" tabindex="0" aria-label="Quadro com as cinco colunas">${COLUNAS.map(([k, rot, marca, ex]) => {
    const cs = l.filter(t => t.status === k);
    return `<div class="tr-col"><div class="tr-col-topo">${UI.estado(marca, rot)}<span>${cs.length || ''}</span></div>${cs.slice(0, 2).map(t => atividadeHTML(t, pessoa)).join('')}
      ${cs.length > 2 ? `<small>e mais ${cs.length - 2}</small>` : ''}<small class="ex">${esc(ex)}</small></div>`;
  }).join('')}</div>`;
}
function etAtividades(){
  return {
    titulo: 'Atividades', guia: 'Cada grupo tem um quadro. A coluna da atividade diz à equipe em que pé ela está.',
    tom:'retina', arte:['horizonte', { v:.55, semente:3 }],
    acoes:[noSoma('#/atividades', 'Abrir Atividades'), noSoma('#/atividades/carga', 'Carga da equipe', '')],
    corpo: `
      ${vivo('v-tarefas', 'Suas atividades')}
      ${bloco({ titulo:'Quadro', info:'As colunas são as mesmas em todos os quadros. A atividade anda da esquerda para a direita.', corpoHtml:`<div id="kb-mock">${quadroHTML(EXEMPLO_ATIVIDADES)}</div>` })}
      ${bloco({ titulo:'Leitura de uma atividade', corpoHtml:`<div class="tr-lado"><div class="tr-ficha">${atividadeHTML({ codigo:'ORT-14', titulo:'Calibrar o encoder da bancada 2', prioridade:'alta', quando:'venceu ontem', tom:'erro', sinal:'Bloqueada pelo fornecedor', status:'fazendo' })}</div>
        ${fatos([['ORT-14', 'Prefixo do grupo e número. A busca acha por ele'], ['Alta', 'Prioridade. Baixa e média não levam marca; urgente fica em vermelho'],
          ['Faixa à esquerda', 'Atividade sinalizada, com o motivo'], ['Foto', 'Responsável. Sem foto, está sem responsável'], ['Prazo', 'Em vermelho, venceu']])}</div>` })}
      ${bloco({ tam:'w7', titulo:'Dia a dia', corpoHtml:passos([
        ['Começar', 'Arraste para Em andamento, ou abra a atividade e use o botão Começar.'],
        ['Comentar', 'Na atividade. <b>Marcar</b> chama uma pessoa pelo nome, e ela recebe o aviso.'],
        ['Sinalizar um impedimento', 'Em Mais ações, <b>Sinalizar</b>, com o motivo. Quem segue a atividade e o gestor do responsável recebem o aviso.'],
        ['Enviar para revisão ou concluir', 'Para revisão quando alguém precisa conferir. Quem confere conclui ou devolve.'],
        ['Seguir', 'Em Mais ações, para receber os avisos de uma atividade de outra pessoa.']]) })}
      ${bloco({ tam:'w5', titulo:'Listas de atividades', corpoHtml:UI.lista([
        linha({ rota:'#/atividades', iconeHtml:UI.quadro('atividades'), titulo:'Atividades, Minhas', detalhe:'De todos os quadros, por prazo', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/', iconeHtml:UI.quadro('inicio', { tom:'cortex' }), titulo:'Início', detalhe:'As abertas, fora do Backlog', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/agenda', iconeHtml:UI.quadro('agenda'), titulo:'Agenda', detalhe:'No dia do prazo', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/caixa/avisos', iconeHtml:UI.quadro('sino', { tom:'cortex' }), titulo:'Avisos', detalhe:'Atividade nova, mudança, prazo e sinal', fimHtml:ic('ir', 'n-seta') })]) })}
      ${bloco({ titulo:'Nova atividade', corpoHtml:`<div class="tr-duas"><div>${passos([
          ['Abrir o quadro do grupo', 'Botão <b>Nova atividade</b>, ou o mais no alto de uma coluna.'],
          ['Informar o que precisa ser feito', 'Responsável, prazo, prioridade, etiquetas e checklist são opcionais. O código sai ao salvar.']])}</div><div>
        ${fatos([['Quem cria e move', 'Quem está no grupo do quadro'], ['Somente leitura', 'Quadro de outro grupo: acompanhar, sem mover'], ['Sem acesso', 'Quadro fechado: a tela oferece Solicitar acesso']])}</div></div>` })}`,
    depois: async vez => {
      const sd = semDados(); if (sd) return preencher('v-tarefas', sd, vez);
      const r = await minhasAtividades(); if (vez !== T.desenhoN) return;
      if (r.erro) return preencher('v-tarefas', erroDados(r.erro), vez);
      const hoje = hojeISO(), dia = t => t.prazo ? String(t.prazo).slice(0, 10) : null;
      const pz = t => { const d = dia(t); return d ? { quando: d < hoje ? 'venceu em ' + UI.dataCurta(d) : d === hoje ? 'vence hoje' : 'até ' + UI.dataCurta(d), tom: d < hoje ? 'erro' : d === hoje ? 'atencao' : '' } : {}; };
      const ts = r.v.slice().sort((a, b) => (a.prazo ? 0 : 1) - (b.prazo ? 0 : 1) || String(a.prazo || '').localeCompare(String(b.prazo || '')));
      const qs = meusQuadros(), marcaDe = Object.fromEntries(COLUNAS.map(c => [c[0], c[2]]));
      const quadros = `${sub('Seus quadros')}${qs.length ? `<div class="tr-etqs">${qs.map(g =>
          `<a class="btn ghost mini" href="${PORTAL}#/atividades/${encodeURIComponent(g.prefixo)}"${ALVO()}><span class="n-cod">${esc(g.prefixo)}</span>${esc(g.nome)}</a>`).join('')}</div>`
        : vazio('Nenhum grupo com quadro. A inclusão se solicita no Diretório Ativo.')}`;
      const lista = ts.length ? `${UI.lista(ts.slice(0, 8).map(t => { const p = pz(t);
          return linha({ rota:'#/atividades/card/' + encodeURIComponent(t.codigo), quebra:true, titulo:t.titulo, detalheHtml:`<span class="n-cod">${esc(t.codigo)}</span>`,
            fimHtml:`${UI.estado(marcaDe[t.status] || 'aberto', STATUS_ATIVIDADE[t.status] || t.status)}<span class="n-kan-prazo ${p.tom || ''}">${esc(p.quando || 'sem prazo')}</span>` }); }))}
          ${ts.length > 8 ? vazio(`E mais ${ts.length - 8} no SOMA.`) : ''}`
        : UI.vazio({ titulo:'Nenhuma atividade aberta com você' });
      preencher('v-tarefas', `<div class="tr-duas larga"><div>${lista}</div><div>${quadros}</div></div>`, vez);
      /* o quadro de exemplo vira o da pessoa, com as atividades dela nas colunas certas */
      const mk = $('#kb-mock');
      if (ts.length && mk) mk.innerHTML = quadroHTML(ts.map(t => ({ ...t, ...pz(t) })), eu() || { nome:T.perfil?.nome }) + '<p class="n-ajuda">As suas atividades, nas colunas de hoje.</p>';
    }
  };
}

/* ---------------- 6. Placar do LABBIO ---------------- */
function qrFalso(){
  /* um QR de enfeite: os três quadrados de canto e um miolo sorteado, sempre o mesmo */
  const n = 21, cel = [];
  let s = 7;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const canto = (x, y) => { for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++)
    if (i === 0 || i === 6 || j === 0 || j === 6 || (i > 1 && i < 5 && j > 1 && j < 5)) cel.push([x + i, y + j]); };
  canto(0, 0); canto(14, 0); canto(0, 14);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++){
    const nosCantos = (i < 8 && j < 8) || (i > 12 && j < 8) || (i < 8 && j > 12);
    if (!nosCantos && rnd() > .52) cel.push([i, j]);
  }
  return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><rect width="${n}" height="${n}" fill="#fff"/>${ // auditar: ok, QR Code exige preto sobre branco literais
    cel.map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="#00251f"/>`).join('')}</svg>`; // auditar: ok, QR Code exige preto sobre branco literais
}
function etPlacar(){
  const nome = logado() ? primeiroNome(eu()?.nome || T.perfil?.nome) : 'Ana';
  return {
    titulo: 'Placar do LABBIO', guia: 'Dias com check-in no mês e sequência de dias úteis. O check-in se faz com o celular, na entrada.',
    tom:'ritmo', arte:['fitas', { semente:6 }], acoes:[noSoma('#/pessoas/presenca', 'Abrir Presença')],
    corpo: `
      ${vivo('v-placar', `Seu placar em ${mesAtual()}`)}
      ${bloco({ titulo:'Contagem', corpoHtml:ladrilhos([
        { icone:'trofeu', titulo:'Ranking do mês', texto:'Dias com check-in. Cada dia conta um, com qualquer número de entradas' },
        { icone:'fogo', titulo:'Sequência', texto:'Dias úteis seguidos. Fim de semana e feriado não contam nem quebram; perto de feriado e no ponto facultativo, a falta não quebra. O dia de hoje só entra depois do check-in. O recorde é a maior' },
        { icone:'local', titulo:'No LABBIO agora', texto:'Check-in nas últimas quatro horas' }]) + `<p class="n-ajuda">O placar também fica no Início, em No LABBIO.</p>` })}
      ${bloco({ titulo:'Check-in', corpoHtml:`<div class="tr-lado"><div class="mk mk-ck" aria-hidden="true">
          <div class="mk-quiosque"><b>Check-in</b><div class="qr">${qrFalso()}</div><span class="barra"><i></i></span><small>Tela da entrada</small></div>
          <div class="mk-fone"><div class="tela"><span class="ok-ck">${ic('visto')}</span><b>Boas-vindas, ${esc(nome)}</b>
            <small>Check-in registrado no LABBIO. 12ª visita em ${esc(mesAtual())}.</small></div></div></div>
        ${passos([
          ['Olhar a tela da entrada', 'O QR Code muda a cada 40 segundos: vale o que está na tela.'],
          ['Apontar a câmera do celular', 'E tocar no link que aparece.'],
          ['Conferir a confirmação', 'O SOMA abre, registra e mostra a visita do mês.'],
          ['Entrar, se for solicitado', 'Sem a conta aberta naquele navegador, o SOMA exige a senha e registra em seguida.']])}</div>` })}
      ${bloco({ tam:'w7', titulo:'Problemas no check-in', corpoHtml:duvidas([
        ['Tela da entrada desligada', 'Use a <b>folha de check-in</b> impressa, no laboratório. O QR dela é fixo e vale do mesmo jeito.'],
        ['QR expirado', 'O código já tinha mudado. Leia de novo o que está na tela.'],
        ['Check-in já registrado', 'O registro anterior continua valendo. Nada conta duas vezes.'],
        ['Folha revogada', 'A folha impressa perdeu a validade. Use o QR da tela da entrada e avise o Depto. de Pessoal.'],
        ['Fora do LABBIO ou localização fraca', 'O check-in confere a localização do aparelho. Permita o acesso a ela, ligue a localização precisa e tente de novo perto de uma janela.'],
        ['Conta sem vínculo', `A conta não está ligada ao quadro de pessoal. ${naEtapa('conta', 'Como resolver')}`],
        ['iPhone solicita a senha de novo', 'A câmera abre o QR no Safari, e o ícone do SOMA na tela de início guarda o login separado. Entre uma vez no Safari também.']]) })}
      ${bloco({ tam:'w5', titulo:'Status do dia', info:'Fica em Pessoas, Presença. Vale até o fim do dia e aparece na tela da entrada do LABBIO.', corpoHtml:fatos([
        ['Não perturbe', 'Em foco até o fim do dia'],
        ['Onde estou', 'LABBIO, lanchonete de dentro, lanchonete de fora ou Diretoria'],
        ['Intervalos', 'No LABBIO, trabalho remoto ou fora do escritório, com horário. Fora do escritório ocupa a agenda'],
        ['Férias e afastamentos', 'Na Agenda']]) })}`,
    depois: async vez => {
      if (!sb || !logado()) return preencher('v-placar', semDados(), vez);
      const [p, ag, ul] = await Promise.all([placar(), agoraNoLab(), vinculado() ? ultimoCheckin() : Promise.resolve({ v:null })]);
      if (vez !== T.desenhoN) return;
      if (p.erro) return preencher('v-placar', erroDados(p.erro), vez);
      const pl = p.v || {}, me = pl.eu, reg = T.perfil?.registro;
      const pessoa = r => T.membros.find(m => m.registro === r) || { registro:r, nome:'Registro ' + r };
      const rk = (pl.ranking || []).slice(0, 5), sq = (pl.sequencias || []).slice(0, 5);
      const teto = Math.max(1, pl.dias_uteis_mes || 0, ...rk.map(r => r.dias || 0));
      const um = (x, i, valor, barra) => `<li class="${x.registro === reg ? 'eu' : ''}"><span class="pos">${i + 1}</span>${retrato(pessoa(x.registro), 'p')}
        <b>${esc(nomeCurto(pessoa(x.registro).nome))}</b>${barra != null ? `<span class="n-prog" aria-hidden="true"><i style="--p:${barra}%"></i></span>` : ''}<span class="v">${valor}</span></li>`;
      const la = (ag.erro ? [] : ag.v).map(pessoa);
      preencher('v-placar', `
        ${me ? UI.metricas([[me.posicao ? me.posicao + 'º' : 'sem posição', 'Posição'],
              [me.dias ?? 0, 'Dias com check-in', pl.dias_uteis_mes ? { un:`de ${pl.dias_uteis_mes} úteis`, peHtml:barraDe(Math.min(me.dias || 0, pl.dias_uteis_mes), pl.dias_uteis_mes) } : {}],
              [me.atual ?? 0, 'Dias úteis seguidos', { sub:me.recorde ? `recorde ${me.recorde}` : '' }],
              [ul.v ? UI.dataCurta(ul.v) : 'nenhum', 'Último check-in']])
          : UI.vazio(vinculado() ? { titulo:`Nenhum check-in em ${mesAtual()}` } : { titulo:'Conta sem vínculo com o quadro de pessoal', acaoHtml:'<a class="btn ghost" href="#conta">Como resolver</a>' })}
        <div class="tr-duas"><div>${sub(`Ranking de ${mesAtual()}`)}
            ${rk.length ? `<ol class="rk">${rk.map((r, i) => um(r, i, r.dias, Math.round(100 * (r.dias || 0) / teto))).join('')}</ol>` : vazio('Nenhum check-in no mês.')}</div>
          <div>${sub('Sequências')}
            ${sq.length ? `<ol class="rk">${sq.map((s, i) => um(s, i, s.atual)).join('')}</ol>` : vazio('Nenhuma sequência em curso.')}
            ${sub('No LABBIO agora')}
            ${la.length ? `<div class="tr-agora">${retratos(la, 6, 'p')}<span>${plural(la.length, 'pessoa', 'pessoas')}</span></div>` : vazio('Ninguém nas últimas 4 horas.')}</div></div>`, vez);
    }
  };
}

/* ---------------- 7. Agenda ---------------- */
function etAgenda(){
  const tecla = l => l.map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('');
  return {
    titulo: 'Agenda', guia: 'Reuniões, calendário da equipe e da UFMG, ausências e tudo o que tem data para você.',
    tom:'ion', arte:['ceu', { hora:9.5, semente:3 }],
    acoes:[noSoma('#/agenda', 'Abrir a Agenda'), noSoma('#/agenda/config/google', 'Ligar o Google Agenda', '')],
    corpo: `
      ${vivo('v-agenda', 'Próximos compromissos', 'w7')}
      ${bloco({ tam:'w5', titulo:'Convites', corpoHtml:`<div class="mk mk-rsvp" aria-hidden="true"><b>Reunião geral</b><small>segunda, 10:00 às 11:00, LABBIO e Meet</small>
          <div><span class="on">Vou</span><span>Talvez</span><span>Não vou</span></div></div>
        ${fatos([['No e-mail do convite', 'Um toque responde, sem entrar'], ['No Início', 'Em Esta semana'], ['Na página do evento', 'Com local, link do Meet, descrição e convidados']])}` })}
      ${bloco({ tam:'w7', titulo:'Novo evento', info:'Eventos predefinidos, como reunião geral e de gerência, preenchem duração, local, convidados e lembretes de uma vez.', corpoHtml:passos([
        ['Abrir', 'Botão <b>Novo evento</b>, tecla <kbd>C</kbd> ou arrastar na grade, no horário.'],
        ['Escolher título, dia e horário', ''],
        ['Convidar', 'Pessoas, grupos inteiros ou e-mails de fora. A disponibilidade de cada convidado aparece ao lado.'],
        ['Completar, se precisar', 'Local ou Meet, repetição, lembretes, cor e quem vê.'],
        ['Salvar', 'Os convidados recebem o convite por e-mail.']]) })}
      ${bloco({ tam:'w5', titulo:'Mudanças', corpoHtml:fatos([
        ['Reagendar', 'Arrastar na grade. Convidados e respostas continuam, e o SOMA pergunta se avisa'],
        ['Evento que se repete', 'A mudança vale para este ou para este e os seguintes'],
        ['Quem muda', 'Quem organizou, e a gestão']]) })}
      ${bloco({ tam:'w5', titulo:'Visibilidade', corpoHtml:fatos([
        ['Toda a equipe', 'Visível para todos'], ['Só convidados', 'O padrão de um evento novo'], ['Privado', 'Só quem criou'],
        ['Férias e afastamentos', 'Para os outros, só indisponível, sem o motivo'],
        ['Calendários', 'Eventos, equipe, ausências, atividades, publicações e treinamentos ligam e desligam um a um']]) })}
      ${bloco({ tam:'w7', titulo:'Google Agenda', acaoHtml:`<a href="${PORTAL}#/agenda/config/google"${ALVO()}>Configurar</a>`, corpoHtml:`<div class="tr-duas"><div>${sub('Agenda da equipe no seu Google')}${passos([
            ['Gerar e copiar o endereço', 'Em Agenda, Configurações, Google Agenda.'],
            ['Adicionar no Google', 'No computador: Outras agendas, botão mais, Do URL. A atualização leva algumas horas.']])}</div>
          <div>${sub('Sua ocupação no SOMA')}${passos([
            ['Copiar o endereço secreto iCal', 'No Google: configurações da agenda, Integrar agenda.'],
            ['Colar no SOMA', 'Os colegas veem que você está ocupado, sem o título, a menos que você libere.']])}</div></div>` })}
      ${bloco({ titulo:'Atalhos do teclado', corpoHtml:`<div class="tr-teclas">${tecla([['T', 'hoje'], ['D', 'dia'], ['S', 'semana'], ['M', 'mês'], ['L', 'lista'], ['J', 'avançar'], ['K', 'voltar'], ['C', 'novo evento']])}</div>` })}`,
    depois: async vez => {
      const sd = semDados(); if (sd) return preencher('v-agenda', sd, vez);
      const [ag, go] = await Promise.all([minhaAgenda(), meuGoogle()]);
      if (vez !== T.desenhoN) return;
      if (ag.erro) return preencher('v-agenda', erroDados(ag.erro), vez);
      const hoje = hojeISO();
      const evs = ag.v.filter(i => i.origem === 'evento' && (i.sou_convidado || i.sou_dono) && i.minha_resposta !== 'nao' && i.data_inicio >= hoje)
        .sort((a, b) => a.data_inicio.localeCompare(b.data_inicio) || String(a.hora_inicio || '').localeCompare(String(b.hora_inicio || '')));
      const conv = evs.filter(i => i.sou_convidado && i.minha_resposta === 'pendente');
      const data = i => { const d = new Date(i.data_inicio + 'T12:00'); return `<span class="tr-data" aria-hidden="true"><small>${esc(d.toLocaleDateString('pt-BR', { weekday:'short' }).replace('.', ''))}</small><b>${d.getDate()}</b></span>`; };
      const quando = i => new Date(i.data_inicio + 'T12:00').toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' })
        + (i.hora_inicio && !i.dia_inteiro ? ', ' + String(i.hora_inicio).slice(0, 5) : '');
      preencher('v-agenda', `
        ${evs.length ? UI.lista(evs.slice(0, 6).map(i => linha({ rota:'#/agenda/evento/' + encodeURIComponent(i.ref || i.id), iconeHtml:data(i), titulo:i.titulo || 'Evento sem título', detalhe:quando(i),
            fimHtml:i.sou_convidado && i.minha_resposta === 'pendente' ? UI.estado('espera', 'Sem resposta') : i.sou_dono ? UI.estado('aberto', 'Você organiza') : UI.estado('aprovado', 'Vou') })))
          : UI.vazio({ titulo:'Nenhum evento seu nas próximas duas semanas' })}
        <p class="n-ajuda tr-pe-bloco">${conv.length ? `${plural(conv.length, 'convite', 'convites')} sem resposta. ` : ''}Google Agenda: ${go.erro ? 'não foi possível conferir' : go.v?.conectado ? 'ocupação ligada' : 'ocupação não ligada'}.</p>`, vez);
    }
  };
}

/* ---------------- 8. Treinamentos ---------------- */
function etTreinos(){
  return {
    titulo: 'Treinamentos', guia: 'Módulos curtos de texto e vídeo, com certificado. Os seus grupos definem os obrigatórios.',
    tom:'dendrito', arte:['veu', { v:.7 }], acoes:[noSoma('#/treinamentos', 'Abrir Treinamentos')],
    corpo: `
      ${vivo('v-treinos', 'Seus treinamentos', 'w7')}
      ${bloco({ tam:'w5', titulo:'Endereços', corpoHtml:UI.lista([
        linha({ rota:'#/treinamentos', iconeHtml:UI.quadro('capelo'), titulo:'Para você', detalhe:'Obrigatórios, começados e recomendados', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/treinamentos/todos', iconeHtml:UI.quadro('grade', { tom:'dendrito' }), titulo:'Todos', detalhe:'O catálogo, aberto a qualquer pessoa', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/treinamentos/certificados', iconeHtml:UI.quadro('certificado'), titulo:'Meus certificados', detalhe:'Concluídos, em PDF', fimHtml:ic('ir', 'n-seta') })]) })}
      ${bloco({ tam:'w7', titulo:'Do começo ao certificado', corpoHtml:passos([
        ['Abrir o treinamento', 'O programa mostra os módulos e onde você está.'],
        ['Concluir cada módulo', 'Lendo ou, quando há verificação, passando nela. A nota mínima costuma ser 70%.'],
        ['Refazer, se precisar', 'O SOMA mostra as questões erradas. Vale a melhor nota, sem limite de tentativas.'],
        ['Parar e voltar', 'O progresso fica salvo a cada módulo.'],
        ['Receber o certificado', 'Em PDF, no último módulo, com um código que qualquer membro confere.']]) })}
      ${bloco({ tam:'w5', titulo:'Exemplo', corpoHtml:`<div class="mk mk-tre" aria-hidden="true"><span class="n-cod">NRO-TRE-001</span><b>Agenda no SOMA</b><small>Em andamento, 2 de 3 módulos</small>${barraDe(2, 3)}</div>
        <div class="mk mk-cert tom-dendrito noite" aria-hidden="true">${UI.pintura('seda', { noite:true, semente:5 })}<small>Certificado</small><b>Agenda no SOMA</b><span class="n-cod">CERT-3F9A-C21B</span></div>` })}
      ${bloco({ titulo:'Revisões e validade', corpoHtml:fatos([
        ['Revisão nova', 'Pode exigir que todos refaçam o treinamento'],
        ['Validade', 'Alguns vencem depois de alguns meses, como os de segurança'],
        ['Nos dois casos', 'O aviso chega na Caixa, e o treinamento volta às pendências. O certificado antigo continua com você']], true) })}`,
    depois: async vez => {
      const sd = semDados(); if (sd) return preencher('v-treinos', sd, vez);
      const r = await meusTreinos(); if (vez !== T.desenhoN) return;
      if (r.erro) return preencher('v-treinos', erroDados(r.erro), vez);
      const obr = r.v.filter(t => t.obrigatorio), pend = obr.filter(t => t.situacao !== 'concluido');
      const concl = r.v.filter(t => t.situacao === 'concluido');
      const ST = { andamento:['andamento1', 'Em andamento', 'Continuar'], vencido:['vencido', 'Vencido', 'Refazer'], nova_revisao:['espera', 'Revisão nova', 'Refazer'], pendente:['aberto', 'Não começado', 'Começar'] };
      preencher('v-treinos', `${UI.metricas([[pend.length, 'Obrigatórios por fazer'], [obr.length - pend.length, 'Obrigatórios em dia', { un:`de ${obr.length}`, peHtml:obr.length ? barraDe(obr.length - pend.length, obr.length) : '' }], [concl.length, 'Com certificado']])}
        ${pend.length ? UI.lista(pend.slice(0, 5).map(t => { const [marca, rot, ato] = ST[t.situacao] || ST.pendente, n = t.n_modulos || 0, f = t.feitos || 0;
            return linha({ rota:'#/treinamentos/' + encodeURIComponent(t.codigo), quebra:true, titulo:t.titulo,
              detalheHtml:`<span class="n-cod">${esc(t.codigo)}</span> ${f} de ${n} módulos${n ? barraDe(f, n, `${f} de ${n} módulos`) : ''}`, fimHtml:`${UI.estado(marca, rot)}<span class="tr-ato">${ato}</span>` }); }))
          : UI.vazio({ titulo:obr.length ? 'Tudo em dia' : 'Nenhum obrigatório para os seus grupos' })}`, vez);
    }
  };
}

/* ---------------- 9. Studio ---------------- */
function etStudio(){
  const log = logado(), tem = log && podeStudio(), completo = !log || tem;
  const brand = 'https://brand.neurodynamics.dev';
  const fluxo = `<div class="tr-fluxo">${UI.caminho([
      { nome:'Ideia', situacao:'feito', texto:'Uma pauta, com o tipo' }, { nome:'Em produção', situacao:'feito', texto:'Arte e legenda' },
      { nome:'Em aprovação', situacao:'agora', texto:'Com o grupo aprovador' }, { nome:'Pronta', situacao:'falta', texto:'Publicar na data' }, { nome:'Publicada', situacao:'falta', texto:'No ar, com o link' }], 'O caminho de uma publicação')}</div>`;
  const amostra = (l, on, forma) => `<div class="cr-cores ${forma || ''}">${l.map((c, i) => `<span${i === on ? ' class="on"' : ''} style="background:var(--${c})"></span>`).join('')}</div>`;
  const criador = `<div class="mk mk-cr" role="img" aria-label="O criador de peças: conteúdo à esquerda, peça no meio, estilo à direita">
      <div class="cr-p"><small>Modelo</small><b>Aniversário</b><small>Tamanho</small><div class="cr-op"><span class="on">4:5</span><span>1:1</span><span>Stories</span></div>
        <small>Lâminas</small><b>01 Pessoa</b><small>Texto</small><span>Nome, cargo e mensagem</span></div>
      <div class="cr-arte noite tom-plexo">${UI.pintura('seda', { noite:true, semente:7 })}<small>NeuroDynamics</small><span>Feliz aniversário</span>
        <b>${esc((log && nomeCurto(eu()?.nome || T.perfil?.nome)) || 'Ana Figueiredo')}</b><small>${esc((log && eu()?.cargo) || 'Gerente de projeto')}</small></div>
      <div class="cr-p"><small>Tema</small>${amostra(['void', 'cortex', 'axon', 'synapse', 'pia-1', 'neuron'], 1)}<small>Acento</small>${amostra(['synapse', 'ion', 'neuron', 'ritmo', 'impulso', 'retina'], 0)}
        <small>Decoração</small><b>Confete</b></div></div>`;
  return {
    titulo: 'Studio', guia: 'O criador de peças com os modelos da marca e o planejamento de cada publicação, da ideia ao link no ar.',
    tom:'plexo', arte:['seda', { semente:4 }],
    acoes: completo ? [noSoma('#/studio/criar', 'Criar publicação'), noSoma('#/studio/modelos', 'Modelos', ''), noSoma('#/studio', 'Quadro', '')]
      : [noSoma('#/pedidos/novo/acesso', 'Solicitar acesso ao Studio'), `<a class="btn" href="${brand}" target="_blank" rel="noopener">Abrir o Brand</a>`],
    corpo: `
      ${vivo('v-studio', 'Seu acesso ao Studio')}
      ${completo ? `
      ${bloco({ titulo:'Peça nova', info:'Uma peça começada e não salva fica no navegador. Ao voltar, o criador oferece Continuar de onde parei.', corpoHtml:`${criador}${passos([
        ['Escolher o modelo', '<b>Criar publicação</b>, ou <b>Modelos</b>, com as prévias. São 24: aniversário, boas-vindas, na mídia, evento, carrossel, vaga, thumbnail e barra de nome, entre outros. Ou em branco.'],
        ['Definir tamanho e lâminas', 'Feed 4:5, quadrado, stories, capa de reels, documento do LinkedIn, YouTube. Cada lâmina é uma imagem do carrossel; duplicar e reordenar mantém o texto.'],
        ['Escrever', 'Uma palavra entre asteriscos, <span class="n-cod">*assim*</span>, sai na cor do acento.'],
        ['Escolher as fotos', 'Do computador, do banco de imagens, do Unsplash, da ficha de alguém da equipe ou por link. Com enquadramento, zoom e filtro.'],
        ['Ajustar o estilo', 'Tema, acento, decoração, posição da logo e a do LABBIO ao lado.'],
        ['Baixar ou salvar no quadro', 'PNG em três resoluções, ZIP ou PDF. No quadro, com data, redes, formato, pilar, responsável, legenda, colaboradores e notas.']])}` })}
      ${bloco({ titulo:'Caminho de uma publicação', corpoHtml:`${fluxo}${fatos([
        ['Aprovação', 'De alguém do grupo aprovador que não enviou a publicação. Devolver exige o motivo, e o responsável recebe o aviso'],
        ['Mudança depois de aprovada', 'Arte ou legenda nova volta para aprovação'],
        ['Véspera', 'O responsável recebe um lembrete por e-mail'],
        ['Publicada', 'Marcar como publicada e informar o link. A página traz o passo a passo de cada rede'],
        ['Calendário', 'O mês, com o estado de cada uma. Arrastar muda a data'],
        ['Ideias', 'A pauta guardada numa frase']], true)}` })}
      ${bloco({ titulo:'Pilares', info:'Toda publicação tem um pilar. O Quadro e o Calendário mostram se o mês está equilibrado.', corpoHtml:`<div class="tr-etqs">${['Educar', 'Inspirar', 'Conectar', 'Entreter', 'Institucional', 'Convidar'].map(t => `<span class="n-tag">${t}</span>`).join('')}</div>` })}`
      : `
      ${bloco({ tam:'w5', titulo:'Acesso ao Studio', corpoHtml:`${fatos([
        ['Grupos da comunicação', 'O Studio é a ferramenta de trabalho deles'],
        ['Precisa usar', lk('#/pedidos/novo/acesso', 'Solicitar acesso')],
        ['Tem uma ideia de publicação', 'Leve a alguém da comunicação: ela entra em Ideias']])}` })}
      ${bloco({ tam:'w7', titulo:'Peças pessoais', acaoHtml:`<a href="${brand}" target="_blank" rel="noopener">Abrir o Brand</a>`, corpoHtml:ladrilhos([
        { icone:'assinatura', titulo:'Assinatura de e-mail', texto:'Com os dados da sua ficha', rota:'#/marca/assinatura' },
        { icone:'imagem', titulo:'Fundos e wallpapers', texto:'Reunião, computador e celular', rota:'#/marca' },
        { icone:'pessoa', titulo:'Perfil e LinkedIn', texto:'Foto com o anel Synapse e banner', rota:'#/marca' }]) })}`}`,
    depois: async vez => {
      if (!sb || !logado()) return preencher('v-studio', semDados(), vez);
      if (!podeStudio()) return preencher('v-studio', UI.vazio({ titulo:'Sem acesso ao Studio' }), vez);
      const r = vinculado() ? await minhasPublicacoes() : { v:[] };
      if (vez !== T.desenhoN) return;
      const pubs = r.erro ? [] : r.v;
      preencher('v-studio', `<p class="tr-frase">${podeAprovarStudio() ? 'Entra no Studio e aprova publicações.' : 'Entra no Studio. A aprovação é do grupo aprovador.'}</p>
        ${pubs.length ? `${sub('Suas publicações')}${UI.lista(pubs.slice(0, 5).map(p => { const [rot, marca] = STUDIO_STATUS[p.status] || [p.status, 'aberto'];
            return linha({ rota:'#/studio/' + encodeURIComponent(p.codigo), quebra:true, titulo:p.titulo, detalheHtml:`<span class="n-cod">${esc(p.codigo)}</span>`,
              fimHtml:`${UI.estado(marca, rot)}<span>${p.data_publicacao ? esc(UI.dataCurta(String(p.data_publicacao).slice(0, 10))) : 'sem data'}</span>` }); }))}`
          : vazio('Nenhuma publicação com você.')}`, vez);
    }
  };
}

/* ---------------- 10. Solicitações e acessos ---------------- */
function etServicos(){
  const naHora = [
    ['certificado', 'Declaração de vínculo', 'PDF no modelo da NRO, com treinamentos, eventos e código verificador, conferido em auth.neurodynamics.dev', '#/servicos/declaracao'],
    ['evento', 'Eventos e participações', 'Congresso, feira ou palestra. Depois de aprovado, cada participante recebe a declaração por e-mail', '#/servicos/eventos'],
    ['cofre', 'Cofre de senhas', 'Contas da equipe que o seu acesso permite: login, senha e o código da segunda etapa', '#/acessos/cofre']
  ];
  const pedidos = [
    ['chave', 'Acesso', 'Sistema, documento ou local, com o motivo e o tempo', '#/pedidos/novo/acesso'],
    ['grupo', 'Inclusão em grupo', 'No Diretório Ativo. Grupo livre entra na hora', '#/diretorio/solicitar'],
    ['calendario', 'Afastamento temporário', 'Período e motivo', '#/pedidos/novo/afastamento'],
    ['conversa', 'Reunião 1:1', 'Com o gestor imediato', '#/pedidos/novo/reuniao_1_1'],
    ['sair', 'Desligamento', 'Saída da equipe', '#/pedidos/novo/desligamento'],
    ['mais', 'Outra solicitação', 'O que não cabe nas outras, inclusive corrigir um dado da ficha', '#/pedidos/novo/outro'],
    ['ocultar', 'Ouvidoria anônima', 'Mensagem à Gestão de Pessoas. Só o texto e a data ficam registrados', '#/pedidos/novo/ouvidoria']
  ];
  const l = x => ladrilhos(x.map(([icone, titulo, texto, rota]) => ({ icone, titulo, texto, rota })));
  return {
    titulo: 'Solicitações e acessos', guia: 'Cada solicitação tem protocolo, etapas, responsável e prazo.',
    tom:'cortex', arte:['fitas', { semente:9 }], acoes:[noSoma('#/pedidos', 'Abrir Solicitações'), noSoma('#/pedidos/meus', 'Minhas solicitações', '')],
    corpo: `
      ${logado() && !vinculado() ? `<div class="w12">${UI.nota('atencao', `<p>Conta sem vínculo com o quadro não abre solicitações. ${naEtapa('conta', 'Como resolver')}</p>`)}</div>` : ''}
      ${bloco({ titulo:'Na hora', corpoHtml:l(naHora) })}
      ${bloco({ titulo:'Com aprovação', corpoHtml:l(pedidos) })}
      ${bloco({ tam:'w5', titulo:'Acompanhamento', corpoHtml:`<div class="tr-fluxo em-pe">${UI.caminho([
          { nome:'Solicitação enviada', situacao:'feito', texto:'O protocolo sai na hora' },
          { nome:'Aprovação', situacao:'agora', texto:'Com o nome de quem decide e o prazo' },
          { nome:'Liberação', situacao:'falta', texto:'Quem administra o sistema libera' },
          { nome:'Concluída', situacao:'falta', texto:'O aviso chega na Caixa' }], 'Etapas de uma solicitação')}</div>
        <p class="n-ajuda">Enquanto não terminar, a solicitação pode ser cancelada.</p>` })}
      ${bloco({ tam:'w7', titulo:'Acessos', acaoHtml:`<a href="${PORTAL}#/acessos"${ALVO()}>Abrir Acessos</a>`, corpoHtml:UI.lista([
        linha({ rota:'#/acessos', iconeHtml:UI.quadro('chave'), titulo:'Meus acessos', detalhe:'O que você tem, até quando, e o botão de devolver', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/acessos/sistemas', iconeHtml:UI.quadro('sistema', { tom:'nexo' }), titulo:'Sistemas', detalhe:'O catálogo, com o responsável de cada um', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/acessos/cofre', iconeHtml:UI.quadro('cofre'), titulo:'Cofre de senhas', detalhe:'Senha não se envia por mensagem', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/diretorio', iconeHtml:UI.quadro('grupo', { tom:'nexo' }), titulo:'Diretório Ativo', detalhe:'Meus grupos e o que cada grupo recebe. Entrada livre, com aprovação ou só por inclusão', fimHtml:ic('ir', 'n-seta') })]) })}`
  };
}

/* ---------------- 11. Pessoas e arquivos ---------------- */
function etEquipe(){
  const log = logado();
  const gestao = log && (podeSelecao() || can());
  return {
    titulo: 'Pessoas e arquivos', guia: 'Quem é quem, os projetos, os documentos oficiais e os objetivos da equipe.',
    tom:'neuron', arte:['horizonte', { v:.4, semente:8 }],
    acoes:[noSoma('#/pessoas', 'Abrir Pessoas'), noSoma('#/projetos', 'Projetos', ''), noSoma('#/arquivos', 'Arquivos', '')],
    corpo: `
      ${vivo('v-equipe', 'Seu lugar na equipe')}
      ${bloco({ tam:'w5', titulo:'Pessoas', corpoHtml:UI.lista([
        linha({ rota:'#/pessoas', iconeHtml:UI.quadro('pessoas'), titulo:'Diretório', detalhe:'Quem é quem, com busca e contato', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/pessoas/organograma', iconeHtml:UI.quadro('organograma'), titulo:'Organograma', detalhe:'Gestor, colegas e liderados de cada pessoa', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/pessoas/presenca', iconeHtml:UI.quadro('presenca'), titulo:'Presença', detalhe:'Quem está no LABBIO, placar e status do dia', fimHtml:ic('ir', 'n-seta') }),
        linha({ rota:'#/pessoas/publicacoes', iconeHtml:UI.quadro('publicacao', { tom:'plexo' }), titulo:'Publicações', detalhe:'Conquistas e notícias da equipe', fimHtml:ic('ir', 'n-seta') })])
        + '<p class="n-ajuda tr-pe-bloco">A ficha (nome, cargo e e-mails) é do Depto. de Pessoal. A correção se solicita em Outra solicitação. Quem lidera um grupo avalia as entregas dele a cada semana.</p>' })}
      ${bloco({ tam:'w7', titulo:'Projetos', acaoHtml:`<a href="${PORTAL}#/projetos"${ALVO()}>Abrir a carteira</a>`, corpoHtml:`${fatos([
          ['Projeto', 'Código (NEBULA), supervisor, equipe e um Pokémon, que evolui com ele'],
          ['Equipe', 'É um grupo. Quem entra nele vê o projeto e o quadro'],
          ['Arquivos do projeto', 'Termo de abertura, USRS, relatórios de teste e o que o padrão exigir'],
          ['Trabalhos', 'O que está em curso, com quem e até quando']])}
        ${sub('Objetivos')}<p class="n-ajuda">Do estratégico ao operacional, num mapa que se arrasta e amplia. Cada um tem código (OE1, OT1.2), responsáveis, prazo e comentários; o progresso vem dos desdobramentos concluídos. ${lk('#/projetos/objetivos', 'Abrir os objetivos')}</p>` })}
      ${bloco({ titulo:'Arquivos', info:'O controle de documentos e registros da NeuroDynamics. A revisão (Rev. A, B, C) fica fora do código: o NRO-PES-007 é o mesmo documento em todas.', corpoHtml:`<div class="tr-duas"><div>
          <div class="codigo" role="img" aria-label="Exemplo de código: NRO-PES-007-2"><span>NRO<small>NeuroDynamics</small></span><span>PES<small>quem emitiu</small></span>
          <span>007<small>a série</small></span><span>2<small>o exemplar</small></span></div></div>
        <div>${fatos([
          ['Revisão', 'Nenhuma versão vale antes de aprovada pelo grupo revisor. Quem envia não aprova, e a anterior continua em vigor'],
          ['Atas e relatórios de teste', 'Escritos no próprio SOMA. O rascunho se salva sozinho e o PDF sai no modelo da NRO'],
          ['Para revisar', 'O que espera a sua decisão, para quem está num grupo revisor']])}</div></div>` })}
      ${bloco({ titulo:'Outros recursos', corpoHtml:ladrilhos([
        { icone:'patrimonio', titulo:'Patrimônio', texto:'Bens da equipe, com código, lugar e responsável', rota:'#/patrimonio' },
        { icone:'livro', titulo:'Biblioteca', texto:'Softwares, repositórios e ferramentas que a equipe usa', rota:'#/biblioteca' },
        { icone:'marca', titulo:'Marca', texto:'Logos, cores, modelos e assinatura de e-mail', rota:'#/marca' }]) })}
      ${gestao ? bloco({ titulo:'Gestão', info:'Este bloco aparece por causa do seu papel.', corpoHtml:UI.lista([
          can() && linha({ rota:'#/admin', iconeHtml:UI.quadro('gestao'), titulo:'Painel', detalhe:'Pendências da gestão e indicadores', fimHtml:ic('ir', 'n-seta') }),
          can() && linha({ rota:'#/pessoas', iconeHtml:UI.quadro('pessoas'), titulo:'Quadro de pessoal', detalhe:'Fichas completas, entradas, saídas e ocorrências', fimHtml:ic('ir', 'n-seta') }),
          podeSelecao() && linha({ rota:'#/selecao', iconeHtml:UI.quadro('selecao', { tom:'neuron' }), titulo:'Seleção', detalhe:'Candidatos, avaliação, entrevistas, dinâmica, publicações e perguntas do site', fimHtml:ic('ir', 'n-seta') }),
          can() && linha({ rota:'#/admin/relatorios', iconeHtml:UI.quadro('relatorio', { tom:'glia' }), titulo:'Relatórios', detalhe:'Quadro, presença, treinamentos e solicitações', fimHtml:ic('ir', 'n-seta') }),
          linha({ rota:'#/admin/config', iconeHtml:UI.quadro('ajustes', { tom:'nexo' }), titulo:'Configurações', detalhe:can() ? 'Quadro de avisos, links úteis, quadros, importação, auditoria, e-mails e o site' : 'E-mails e relatórios da Seleção', fimHtml:ic('ir', 'n-seta') })].filter(Boolean)) }) : ''}`,
    depois: async vez => {
      const sd = semDados(); if (sd) return preencher('v-equipe', sd, vez);
      const m = eu();
      const ativo = x => ['Ativo', 'Em pausa / avaliação'].includes(x.status);
      const gestor = m?.gestor_registro != null ? T.membros.find(x => x.registro === m.gestor_registro) : null;
      const liderados = T.membros.filter(x => x.gestor_registro === m?.registro && ativo(x));
      const direto = new Set(m?.grupos || []);
      const colegas = T.membros.filter(x => x.registro !== m?.registro && ativo(x) && (x.grupos || []).some(g => direto.has(g)));
      const pj = await meusProjetos(); if (vez !== T.desenhoN) return;
      const projs = pj.erro ? [] : pj.v;
      const pessoa = x => linha({ rota:'#/pessoas/' + encodeURIComponent(x.registro), iconeHtml:retrato(x), titulo:x.nome, detalhe:x.cargo || '', fimHtml:ic('ir', 'n-seta') });
      preencher('v-equipe', `<div class="tr-duas">
          <div>${sub('Gestor imediato')}${gestor ? UI.lista([pessoa(gestor)]) : vazio('Não informado no quadro.')}
            ${liderados.length ? sub('Liderados') + UI.lista(liderados.slice(0, 5).map(pessoa)) : ''}</div>
          <div>${sub('Colegas de grupo')}
            ${colegas.length ? `<div class="tr-agora">${retratos(colegas, 12)}<span>${plural(colegas.length, 'pessoa', 'pessoas')}</span></div>` : vazio('Ninguém mais nos seus grupos.')}
            ${sub('Seus projetos')}
            ${projs.length ? `<div class="tr-etqs">${projs.map(p => { const pk = /^pkm:(\d+)$/.exec(p.logo_semente || '');
                return `<a class="btn ghost mini" href="${PORTAL}#/projetos/${encodeURIComponent(p.codigo)}"${ALVO()}>${pk ? `<img src="${PKM_ARTE(pk[1])}" alt="" width="20" height="20" loading="lazy" onerror="this.remove()">` : ''}<span class="n-cod">${esc(p.codigo)}</span>${esc(p.nome)}</a>`; }).join('')}</div>`
              : vazio('Nenhum projeto em andamento com você.')}</div></div>`, vez);
    }
  };
}

/* ---------------- 12. No celular ---------------- */
let pedidoInstalar = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); pedidoInstalar = e;
  if (ETAPAS[T.ix]?.id === 'celular') ir(false);
});
window.addEventListener('appinstalled', () => {
  gravar('nd.instalado', true); pedidoInstalar = null;
  toast('SOMA instalado. O ícone está na tela inicial.'); atualizarMissao();
  if (ETAPAS[T.ix]?.id === 'celular') ir(false);
});
function aparelho(){
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'pc';
}
let abaCelular = null;
const linhasFone = l => `<div class="tela-fundo">${l.map(w => `<i style="width:${w}%"></i>`).join('')}</div>`;
function foneIOS(){
  return `<div class="mk mk-fone inst" aria-hidden="true"><div class="tela">${linhasFone([60, 100, 80])}
    <div class="folha"><div class="cab"><img src="icone-180.png" alt="" width="32" height="32"><div><b>SOMA</b><small>${esc(ENDERECO)}</small></div></div>
      <div class="it">Copiar ${ic('copiar')}</div><div class="it">Adicionar aos Favoritos ${ic('estrela')}</div>
      <div class="it alvo-f">Adicionar à Tela de Início ${ic('mais')}</div></div>
    <div class="nav-ios">${ic('seta-esquerda')}<span class="url">${esc(ENDERECO)}</span><span class="alvo-f">${ic('compartilhar')}</span>${ic('opcoes')}</div></div></div>`;
}
function foneAndroid(){
  return `<div class="mk mk-fone inst" aria-hidden="true"><div class="tela">
    <div class="chrome-top">${ic('inicio')}<span class="url">${esc(ENDERECO)}</span><span class="alvo-f">${ic('opcoes-verticais')}</span></div>
    ${linhasFone([60, 100, 80, 40])}
    <div class="menu-and"><div>Nova guia</div><div>Histórico</div><div>Downloads</div><div>Compartilhar</div>
      <div class="alvo-f">Adicionar à tela inicial</div><div>Configurações</div></div></div></div>`;
}
function etCelular(){
  abaCelular ||= aparelho();
  const a = abaCelular, jaApp = emApp();
  const abas = [['ios', 'iPhone ou iPad'], ['android', 'Android'], ['pc', 'Computador']];
  const abrir = `<a class="tr-lk" href="${PORTAL}" target="_blank" rel="noopener">Abrir agora</a>`;
  const painel = {
    ios: `<div class="tr-lado fone"><div>${passos([
        ['Abrir o SOMA no Safari', `${esc(ENDERECO)}. ${abrir}`],
        ['Tocar em Compartilhar', 'O quadrado com uma seta para cima, na barra de baixo. Se não aparecer, toque antes nos três pontos, ao lado do endereço.'],
        ['Escolher Adicionar à Tela de Início', 'Role a lista até ela.'],
        ['Conferir o nome SOMA e tocar em Adicionar', 'Com a opção Abrir como App Web ligada, quando aparecer.'],
        ['Abrir pelo ícone novo', 'E entrar com o e-mail e a senha.']])}
        ${UI.nota('atencao', '<p><b>No iPhone, o ícone guarda o login separado do Safari.</b> Entre uma vez em cada: o QR do check-in abre no Safari.</p>')}
        <p class="n-ajuda">No Chrome do iPhone: Compartilhar, na barra de endereço, e Adicionar à Tela de Início.</p></div>${foneIOS()}</div>`,
    android: `<div class="tr-lado fone"><div>${passos([
        ['Abrir o SOMA no Chrome', `${esc(ENDERECO)}. ${abrir}`],
        ['Tocar nos três pontos', 'No alto, à direita.'],
        ['Escolher Adicionar à tela inicial', 'Em algumas versões, Instalar app.'],
        ['Tocar em Instalar e confirmar', 'O ícone do SOMA aparece na tela inicial.'],
        ['Abrir pelo ícone', 'Com a conta aberta no Chrome, a entrada é direta.']])}
        <p class="n-ajuda">No Samsung Internet: menu, Adicionar página a, Tela inicial. Com o SOMA instalado, o QR do check-in também abre nele.</p></div>${foneAndroid()}</div>`,
    pc: `<div class="tr-duas"><div>${fatos([
        ['Chrome ou Edge', 'O ícone de instalar, na ponta direita da barra de endereço, abre o SOMA em janela própria'],
        ['Favoritos', '<kbd>Ctrl D</kbd> (<kbd>⌘ D</kbd> no Mac) com o SOMA aberto']])}</div>
      <div class="qr-cx"><div class="qr" id="qr-cel">${UI.esqueleto(3)}</div>
        <p><b>Esta etapa, no celular</b>Aponte a câmera para o código. O tour abre com os passos do seu aparelho.</p></div></div>`
  };
  return {
    titulo: 'No celular', guia: 'O SOMA não fica na App Store nem no Google Play. Na tela inicial, ganha um ícone e abre em tela cheia.',
    tom:'glia', arte:['veu', { v:instalado() ? 1 : .35 }],
    corpo: `
      ${jaApp ? `<div class="w12">${UI.nota('ok', '<p><b>SOMA instalado.</b> Este passo está feito neste aparelho.</p>')}</div>` : ''}
      ${pedidoInstalar && !jaApp ? `<div class="n-nota neutra instalar w12"><span><b>Este aparelho instala o SOMA num toque.</b></span>
        <button class="btn ghost" type="button" id="b-instalar">${ic('baixar')}Instalar o SOMA</button></div>` : ''}
      ${bloco({ titulo:'SOMA na tela inicial', classe:'aparelhos', corpoHtml:`
        <div class="abas-ap n-recorte" role="group" aria-label="Aparelho">${abas.map(([k, l]) => `<button type="button" aria-pressed="${a === k}" data-ap="${k}">${l}</button>`).join('')}</div>
        <div id="ap-painel">${painel[a]}</div>
        <label class="tr-check"><input type="checkbox" id="ck-celular" ${instalado() ? 'checked' : ''}${jaApp ? ' disabled' : ''}><span>SOMA na tela inicial</span></label>` })}
      ${bloco({ titulo:'Notificações no aparelho', info:'O aviso chega como notificação, com o SOMA fechado: atividade nova, convite, prazo ou revisão. Tocar nela abre a tela do aviso.',
        acaoHtml:`<a href="${PORTAL}#/conta/avisos"${ALVO()}>Abrir os avisos da conta</a>`, corpoHtml:`<div id="v-aparelho"></div>
        <div class="tr-duas"><div>${passos([
          ['No iPhone e no iPad, instalar primeiro', 'E abrir pelo ícone: a Apple só entrega notificação ao SOMA instalado.'],
          ['Abrir a conta', 'A foto, no alto à direita, <b>Minha conta</b>, <b>Avisos</b>.'],
          ['Em Neste aparelho, tocar em Ligar', 'E em Permitir, quando o aparelho perguntar.'],
          ['Tocar em Enviar teste', 'A notificação chega em alguns segundos.']])}</div>
          <div>${fatos([
            ['Cada aparelho', 'Celular e computador se ligam um a um'],
            ['Saída da conta', 'O aparelho deixa de receber'],
            ['Permissão negada', 'Libere nas configurações do site, no navegador, ou nas notificações do sistema, no SOMA instalado']])}</div></div>` })}`,
    depois: async vez => {
      $('.abas-ap')?.addEventListener('click', e => {
        const b = e.target.closest('[data-ap]'); if (!b) return;
        abaCelular = b.dataset.ap; ir(false); $(`[data-ap="${abaCelular}"]`)?.focus({ preventScroll:true });
      });
      $('#b-instalar')?.addEventListener('click', async () => {
        if (!pedidoInstalar) return;
        pedidoInstalar.prompt();
        const r = await pedidoInstalar.userChoice.catch(() => ({}));
        pedidoInstalar = null;
        if (r?.outcome === 'accepted'){ gravar('nd.instalado', true); atualizarMissao(); }
        ir(false);
      });
      $('#ck-celular')?.addEventListener('change', e => { gravar('nd.tour.celular', e.target.checked); atualizarMissao(); });
      if (logado()){
        const ap = await aparelhoRecebe(); if (vez !== T.desenhoN) return;
        const el = $('#v-aparelho');
        if (el) el.innerHTML = ap ? UI.nota('ok', '<p><b>Este aparelho recebe as notificações do SOMA.</b></p>')
          : UI.nota('neutra', `<p><b>Este aparelho não recebe as notificações.</b>${emApp() || !/iPhone|iPad|iPod/.test(navigator.userAgent) ? '' : ' Comece por instalar.'}</p>`);
      }
      const alvo = $('#qr-cel');
      if (alvo){
        try {
          await carregarScript(QR_LIB);
          if (vez !== T.desenhoN) return;
          const qr = qrcode(0, 'M'); qr.addData(URL_VOLTA() + '#celular'); qr.make();
          alvo.innerHTML = qr.createSvgTag({ cellSize:4, margin:4, scalable:true, title:'Tour do SOMA, no celular' });
        } catch(e){
          alvo.parentNode.innerHTML = `<p><b>Esta etapa, no celular</b>Abra ${esc(ENDERECO)}/tour no navegador do celular.</p>`;
        }
      }
    }
  };
}

/* ---------------- 13. Ajuda ---------------- */
function etAjuda(){
  const faq = [
    ['E-mail de confirmação não chegou', `O remetente é <b>Portal do Membro</b> e o assunto, <b>Confirme o seu e-mail</b>. Procure no spam, em Promoções e em Atualizações, e confira o endereço. Outro se solicita em ${naEtapa('conta', 'Conta')}.`],
    ['Conta sem vínculo', 'A conta foi criada com um e-mail que não está na sua ficha. Ela navega, mas não recebe atividades, não comenta, não faz check-in e não abre solicitações. Envie o e-mail da conta ao Depto. de Pessoal: o vínculo vale na hora.'],
    ['Senha esquecida', `Na tela de entrada do SOMA, <b>Esqueci a senha</b>, ou em ${naEtapa('conta', 'Conta')}. O link chega por e-mail; abra-o no mesmo navegador.`],
    ['Studio, Seleção ou Gestão não aparecem', 'O Studio é dos grupos da comunicação; a Seleção, do Comitê de Seleção; a Gestão, de quem administra ou lidera. O acesso se solicita em Solicitações.'],
    ['Atividade não se move', 'Só quem está no grupo move e cria no quadro dele. Nos outros aparece Somente leitura.'],
    ['Quadro fechado', 'O quadro existe, mas as atividades não aparecem. A própria tela tem o botão Solicitar acesso.'],
    ['Nome, cargo, foto ou e-mail errados', 'Telefone, endereço e foto você muda em Conta, Meus dados. O resto vem da ficha: use Outra solicitação.'],
    ['E-mails demais, ou de menos', 'Em Conta, Avisos, cada assunto tem o seu: na hora, resumo do dia, resumo da semana ou desligado. Lá também sai um e-mail de teste.'],
    ['Notificações no celular', `Em Conta, Avisos, <b>Neste aparelho</b>, Ligar. No iPhone, com o SOMA na tela de início (${naEtapa('celular', 'No celular')}).`],
    ['Avisos antigos demais', 'Em Caixa, Avisos, cada um tem o seu botão de excluir, e <b>Excluir lidos</b> tira todos os já vistos. Depois de 30 dias, os lidos saem sozinhos.'],
    ['Tema claro ou escuro', 'No alto, o botão do sol ou da lua. Vale também para este tour.'],
    ['Computador de outra pessoa', 'Saia ao terminar: a foto, no alto à direita, Sair. A saída de um aparelho esquecido se faz em Conta, Segurança.'],
    ['Algo não funciona', 'Recarregue a página. Se continuar, <b>Relatar um problema</b>, no rodapé do SOMA, com a tela e o que aconteceu.']
  ];
  const bolso = [
    ['atividades', 'Ver as minhas atividades', 'Atividades, Minhas', '#/atividades'],
    ['atividades', 'Criar uma atividade para o grupo', 'No quadro do grupo, Nova atividade', '#/atividades'],
    ['bandeira', 'Sinalizar um impedimento', 'Na atividade, Mais ações, Sinalizar', '#/atividades'],
    ['qr', 'Fazer check-in no LABBIO', 'QR da tela da entrada, ou da folha impressa', '#/pessoas/presenca'],
    ['trofeu', 'Ver o ranking do mês', 'Pessoas, Presença', '#/pessoas/presenca'],
    ['computador', 'Avisar trabalho remoto', 'Pessoas, Presença, Marcar intervalo', '#/pessoas/presenca'],
    ['calendario', 'Marcar férias', 'Agenda, Novo evento, Ausência', '#/agenda'],
    ['agenda', 'Marcar uma reunião', 'Agenda, Novo evento', '#/agenda/novo'],
    ['agenda', 'Ver a agenda da equipe no Google', 'Agenda, Configurações, Google Agenda', '#/agenda/config/google'],
    ['capelo', 'Fazer um treinamento obrigatório', 'Treinamentos, Para você', '#/treinamentos'],
    ['certificado', 'Baixar um certificado', 'Treinamentos, Meus certificados', '#/treinamentos/certificados'],
    ['certificado', 'Emitir a declaração de vínculo', 'Solicitações, Declaração de vínculo', '#/servicos/declaracao'],
    ['chave', 'Solicitar acesso a um sistema, local ou documento', 'Solicitações, Acesso', '#/pedidos/novo/acesso'],
    ['grupo', 'Entrar num grupo', 'Diretório Ativo, Solicitar inclusão', '#/diretorio/solicitar'],
    ['cofre', 'Achar a senha de uma conta da equipe', 'Acessos, Cofre de senhas', '#/acessos/cofre'],
    ['ocultar', 'Falar com a Gestão de Pessoas sem identificação', 'Solicitações, Ouvidoria anônima', '#/pedidos/novo/ouvidoria'],
    ['pedidos', 'Acompanhar uma solicitação', 'Solicitações, Minhas solicitações', '#/pedidos/meus'],
    ['documento', 'Achar um documento oficial', 'Arquivos, pela busca ou pelo código', '#/arquivos'],
    ['organograma', 'Ver quem é quem', 'Pessoas, Organograma', '#/pessoas/organograma'],
    ['studio', 'Criar uma publicação para as redes', 'Studio, Criar publicação', '#/studio/criar'],
    ['celular', 'Receber os avisos no celular', 'Conta, Avisos, Neste aparelho', '#/conta/avisos'],
    ['sino', 'Limpar os avisos', 'Caixa, Avisos, Excluir lidos', '#/caixa/avisos'],
    ['assinatura', 'Montar a assinatura de e-mail', 'Marca, Assinatura de e-mail', '#/marca/assinatura']
  ];
  const eco = [
    ['https://neurodynamics.dev', 'neurodynamics.dev', 'Site', 'Em vários idiomas, para quem é de fora', 'mundo', 'cortex'],
    ['https://selecao.neurodynamics.dev', 'selecao.neurodynamics.dev', 'Processo seletivo', 'Edital, inscrição, resultados e agendamento', 'selecao', 'neuron'],
    ['https://brand.neurodynamics.dev', 'brand.neurodynamics.dev', 'Brand', 'Cores, logos, peças pessoais e assinatura, com a mesma conta', 'marca', 'plexo'],
    ['https://auth.neurodynamics.dev', 'auth.neurodynamics.dev', 'Auth', 'Conferência das declarações, pelo código ou pelo QR Code', 'escudo', 'nexo']
  ];
  return {
    titulo: 'Ajuda', guia: 'O que falta fazer, onde fica cada coisa e as dúvidas mais comuns.',
    tom:'cortex', arte:['seda', { vivo:true, semente:11 }],
    corpo: `
      <section class="n-secao w5"><div class="missao" data-missao="grande"></div></section>
      ${bloco({ tam:'w7', titulo:'Outras plataformas', corpoHtml:UI.lista(eco.map(([u, d, t, s, icone, tom]) =>
        UI.item({ href:u, quebra:true, iconeHtml:UI.quadro(icone, { tom }), titulo:t, detalhe:s, fimHtml:`<span class="n-cod">${d}</span>${ic('externo')}` }).replace(/^<a /, '<a target="_blank" rel="noopener" '))) })}
      ${bloco({ titulo:'Guia de bolso', info:'No SOMA, a tecla / abre a busca, que leva a qualquer uma delas.', corpoHtml:`<div class="bolso">${UI.lista(bolso.map(([icone, qq, rr, r]) =>
        linha({ rota:r, classe:'g', iconeHtml:UI.quadro(icone), titulo:qq, detalhe:rr, fimHtml:ic('ir', 'n-seta') })))}</div>` })}
      ${bloco({ titulo:'Dúvidas', corpoHtml:duvidas(faq) })}
      <section class="tr-fim noite tom-cortex w12">${UI.pintura('horizonte', { noite:true, v:.8, semente:5 })}<div><h2>Boas-vindas à equipe</h2>
        <p>Este tour continua no rodapé do SOMA.</p>
        <div class="n-acoes"><a class="btn ghost" href="#bem-vindo" data-recomecar>Rever o tour</a></div></div></section>`
  };
}

/* rot: o nome na lista e no botão Continuar. bl: o bloco da lista, como no menu do SOMA */
const ETAPAS = [
  { id:'bem-vindo',    rot:'Boas-vindas',            bl:'Começo',  ic:'inicio',     desenha: etBemVindo },
  { id:'conta',        rot:'Conta',                  bl:'Começo',  ic:'conta',      desenha: etConta },
  { id:'seu-soma',     rot:'Seu SOMA',               bl:'Começo',  ic:'cracha',     desenha: etSeu },
  { id:'inicio',       rot:'Início e Caixa',         bl:'Meu dia', ic:'caixa',      desenha: etInicio },
  { id:'tarefas',      rot:'Atividades',             bl:'Meu dia', ic:'atividades', desenha: etAtividades },
  { id:'placar',       rot:'Placar do LABBIO',       bl:'Meu dia', ic:'labbio',     desenha: etPlacar },
  { id:'agenda',       rot:'Agenda',                 bl:'Meu dia', ic:'agenda',     desenha: etAgenda },
  { id:'treinamentos', rot:'Treinamentos',           bl:'Equipe',  ic:'capelo',     desenha: etTreinos },
  { id:'studio',       rot:'Studio',                 bl:'Equipe',  ic:'studio',     desenha: etStudio },
  { id:'servicos',     rot:'Solicitações e acessos', bl:'Equipe',  ic:'pedidos',    desenha: etServicos },
  { id:'equipe',       rot:'Pessoas e arquivos',   bl:'Equipe',  ic:'pessoas',    desenha: etEquipe },
  { id:'celular',      rot:'No celular',             bl:'No fim',  ic:'celular',    desenha: etCelular },
  { id:'ajuda',        rot:'Ajuda',                  bl:'No fim',  ic:'ajuda',      desenha: etAjuda }
];

/* ============================================================
   O ROTEADOR, A LISTA DE ETAPAS E A MOLDURA
   ============================================================ */
T.ix = 0; T.desenhoN = 0;
function etapaDaUrl(){
  const h = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (/access_token=|error_description=|error_code=/.test(h)) return 'conta';
  return ETAPAS.some(e => e.id === h) ? h : null;
}
/* as treze partes: cheia a já aberta, em Synapse a de agora, hachurada a que falta */
function trezeHTML(){
  const vistas = new Set(ler('nd.tour.vistas', []));
  return `<span class="tr-treze" role="img" aria-label="Etapa ${T.ix + 1} de ${ETAPAS.length}">${ETAPAS.map((e, i) => `<i class="${i === T.ix ? 'agora' : vistas.has(e.id) ? '' : 'falta'}"></i>`).join('')}</span>`;
}
function trilhoHTML(){
  const vistas = new Set(ler('nd.tour.vistas', []));
  const item = e => { const i = ETAPAS.indexOf(e), vista = vistas.has(e.id) && i !== T.ix;
    return `<li><a href="#${e.id}" class="n-espaco${vista ? ' vista' : ''}"${i === T.ix ? ' aria-current="page"' : ''}>${ic(e.ic)}<span>${esc(e.rot)}</span>${vista ? `${ic('visto', 'tr-visto')}<span class="sr">, vista</span>` : ''}</a></li>`; };
  return [...new Set(ETAPAS.map(e => e.bl))].map(b => `<div class="n-bloco"><span class="n-bloco-nome">${b}</span><ul>${ETAPAS.filter(e => e.bl === b).map(item).join('')}</ul></div>`).join('');
}
function desenharCabecalho(){
  const hc = $('#hd-conta');
  if (hc){
    if (logado()){ const m = eu() || { nome:T.perfil?.nome || T.perfil?.email };
      hc.innerHTML = `<span aria-hidden="true">${retrato(m, 'p')}</span><span class="nm">${esc(primeiroNome(m.nome) || 'Conta')}</span><span class="sr">, abrir a etapa da conta</span>`;
      hc.removeAttribute('aria-label');
    } else { hc.textContent = 'Entrar'; hc.setAttribute('aria-label', 'Entrar ou criar conta'); }
  }
  const escuro = document.documentElement.dataset.tema === 'escuro', bt = $('#hd-tema');
  if (bt){ bt.innerHTML = ic(escuro ? 'sol' : 'lua'); bt.setAttribute('aria-label', escuro ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'); }
  const cta = $('#hd-cta'); if (cta){ if (ALVO()) cta.target = 'soma'; else cta.removeAttribute('target'); }
}
/* a capa da etapa: o assunto dela em pintura, o nome, uma linha e a tela do SOMA que ela mostra */
function capaHTML(et){
  const [cena, op] = et.arte || ['seda', {}];
  return `<header class="tr-capa noite tom-${et.tom || 'cortex'}${et.alta ? ' alta' : ''}">${UI.pintura(cena, { noite:true, ...op })}
    <div class="tr-capa-tx"><div class="tr-passo"><span>${T.ix + 1} de ${ETAPAS.length}</span>${trezeHTML()}</div>
      <h1 id="et-h1" tabindex="-1">${esc(et.titulo)}</h1>
      ${et.guia ? `<p class="n-guia">${esc(et.guia)}</p>` : ''}
      ${et.acoes?.length ? `<div class="n-acoes">${et.acoes.join('')}</div>` : ''}</div></header>`;
}
function ir(foco){
  const id = etapaDaUrl() || ETAPAS[0].id;
  T.ix = Math.max(0, ETAPAS.findIndex(e => e.id === id));
  const e = ETAPAS[T.ix], vez = ++T.desenhoN;
  const vistas = new Set(ler('nd.tour.vistas', [])); vistas.add(e.id); gravar('nd.tour.vistas', [...vistas]);
  let et;
  try { et = e.desenha(); }
  catch(err){ console.error(err); et = { titulo:e.rot, corpo:`<div class="w12">${UI.vazio({ titulo:'Não foi possível montar esta etapa', acaoHtml:'<button type="button" class="btn ghost" onclick="location.reload()">Recarregar</button>' })}</div>` }; }
  if (e.id !== 'bem-vindo') gravar('nd.tour.ultima', e.id);
  const ant = ETAPAS[T.ix - 1], prox = ETAPAS[T.ix + 1];
  /* o cheio da tela é o Continuar; na conta, enquanto não há login, é o do formulário */
  const cls = `btn ${et.leve ? 'ghost' : 'solid'} prox`;
  const adiante = tag => prox ? `<a class="${cls}" href="#${prox.id}">${tag}</a>` : `<a class="${cls}" href="${PORTAL}"${ALVO()}>Abrir o SOMA</a>`;
  $('#etapa').innerHTML = `<article class="et" aria-labelledby="et-h1">${capaHTML(et)}
      <div class="n-widgets">${et.corpo}</div>
      <div class="et-trilha" id="et-trilha" hidden></div>
      <nav class="et-nav" aria-label="Etapa anterior e próxima">
        ${ant ? `<a class="btn ant" href="#${ant.id}">${ic('voltar')}${esc(ant.rot)}</a>` : ''}
        ${adiante(prox ? `Continuar: ${esc(prox.rot)}` : '')}
      </nav></article>`;
  $('#pe-m').innerHTML = `${ant ? `<a class="btn ghost ant" href="#${ant.id}" aria-label="Voltar: ${esc(ant.rot)}">${ic('voltar')}</a>` : ''}
    ${adiante(prox ? `<span>Continuar: ${esc(prox.rot)}</span>` : '')}`;
  document.querySelectorAll('[data-trilho]').forEach(el => el.innerHTML = trilhoHTML());
  $('#hd-n').textContent = `${T.ix + 1}/${ETAPAS.length}`;
  $('#hd-prog').innerHTML = trezeHTML();
  $('#tr-conta').textContent = `Etapa ${T.ix + 1} de ${ETAPAS.length}`;
  document.title = `${e.rot} | Tour do SOMA`;
  if (e.id === 'ajuda') desenharMissao();
  if (e.id === 'conta') ligarConta();
  desenharTrilhaEtapa();
  fecharGaveta();
  if (foco !== false){
    try { window.scrollTo({ top:0, behavior:'instant' }); } catch(_){ window.scrollTo(0, 0); }
    if (foco) $('#et-h1')?.focus({ preventScroll:true });
  }
  if (et.depois) Promise.resolve().then(() => et.depois(vez)).catch(err => console.error(err));
}

/* a gaveta das etapas, no celular */
function abrirGaveta(){ const g = $('#gaveta'); if (g.open) return; g.showModal(); $('#hd-etapas').setAttribute('aria-expanded', 'true');
  g.querySelector('[aria-current]')?.focus(); }
function fecharGaveta(){ const g = $('#gaveta'); if (g?.open) g.close(); }

/* ---------------- a sessão mudou (entrou, saiu, confirmou) ---------------- */
let mudando = null;
async function aoMudarSessao(aviso){
  mudando ||= (async () => {
    await carregarBase();
    apagar('nd.tour.cadastro');
    conta.aviso = null;
    desenharCabecalho();
    ir(false);
    atualizarMissao();
    if (aviso) toast(aviso);
    else if (logado()) toast(`Você entrou${primeiroNome(T.perfil?.nome) ? ', ' + primeiroNome(T.perfil.nome) : ''}. O tour mostra agora as suas informações.`);
  })().finally(() => { mudando = null; });
  return mudando;
}
async function conferirSessao(){
  if (!sb || !T.pronto || mudando) return;
  let s = null; try { s = (await sb.auth.getSession())?.data?.session || null; } catch(e){}
  if (!!s !== logado()) aoMudarSessao(s ? 'Conta confirmada.' : 'Sessão encerrada neste navegador.');
}

/* ---------------- os eventos da página ---------------- */
window.addEventListener('hashchange', () => { if (T.pronto) ir(true); });
document.addEventListener('click', e => {
  const c = e.target.closest('[data-copiar]'); if (c){ copiar(c.dataset.copiar); return; }
  const ob = e.target.closest('[data-onb]'); if (ob){ marcarTrilha(ob.dataset.onb, ob.dataset.feita === '1', ob); return; }
  const mk = e.target.closest('[data-marcar]'); if (mk){ gravar(mk.dataset.marcar, true); mk.remove(); atualizarMissao(); toast('Passo marcado como feito.'); return; }
  if (e.target.closest('[data-recomecar]')){ apagar('nd.tour.vistas'); apagar('nd.tour.ultima'); }
  if (e.target.closest('[data-fecha-etapas]') || e.target === $('#gaveta')) fecharGaveta();
});
$('#hd-etapas').addEventListener('click', () => $('#gaveta').open ? fecharGaveta() : abrirGaveta());
$('#gaveta').addEventListener('close', () => $('#hd-etapas').setAttribute('aria-expanded', 'false'));
$('#hd-tema').addEventListener('click', () => NRO.tema(document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro'));
document.addEventListener('nro:tema', desenharCabecalho);
document.addEventListener('keydown', e => {
  const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;
  if (digitando || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || document.querySelector('dialog[open]')) return;
  const alvo = e.key === 'ArrowRight' ? ETAPAS[T.ix + 1] : e.key === 'ArrowLeft' ? ETAPAS[T.ix - 1] : null;
  if (alvo){ e.preventDefault(); location.hash = alvo.id; }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) conferirSessao(); });
window.addEventListener('focus', conferirSessao);

/* ---------------- a partida ---------------- */
async function boot(){
  $('#ft-ano').textContent = new Date().getFullYear();
  $('[data-fecha-etapas]').innerHTML = ic('fechar');
  desenharCabecalho();
  desenharMissao();
  if (sb){
    await carregarBase();
    if (AUTH0){
      history.replaceState(null, '', location.pathname + location.search + '#conta');
      if (logado()) setTimeout(() => toast('E-mail confirmado. A conta está pronta.'), 400);
    }
    /* chamadas ao Supabase de dentro do aviso travam a biblioteca: o trabalho vai para depois */
    sb.auth.onAuthStateChange(ev => {
      if (!T.pronto) return;
      if ((ev === 'SIGNED_IN' && !logado()) || (ev === 'SIGNED_OUT' && logado())) setTimeout(() => aoMudarSessao(), 0);
    });
  }
  T.pronto = true;
  desenharCabecalho();
  ir(!!etapaDaUrl());
  atualizarMissao();
}
boot();
