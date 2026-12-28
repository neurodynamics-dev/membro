/* ---------------- autenticação ---------------- */
/* Entrar, criar conta e trocar a senha são da entrada única (auth/entrar/,
   _3.0/SSO.md). Aqui ficam a abertura do portal e a saída.

   URL_APP é para onde volta o link de senha que Contas envia. Deriva do
   endereço atual, para continuar certo quando o domínio mudar. */
const URL_APP = () => location.origin + location.pathname.replace(/index\.html$/, '');

/* ---------------- boot / sessão ---------------- */
/* O quiosque da entrada abre membro.neurodynamics.dev/?t=<token>. Sem
   sessão, a entrada única devolve a pessoa a este mesmo endereço, e o
   check-in é registrado na volta. */
let checkinPendente = new URLSearchParams(location.search).get('t');

async function boot(){
  /* o carteiro das notificações no aparelho, e a marca de "está instalado"
     que o tour lê para riscar o passo do celular */
  registrarSW();
  try { if (emApp()) localStorage.setItem('nd.instalado', 'true'); } catch(e){}
  if (!sb){ $('#v-falha').hidden = false; return; }

  /* link de e-mail que abriu aqui (#access_token=…, ?code=…): quem cuida é a entrada única */
  if (/(^#|&)(access_token|error)=/.test(location.hash) || /[?&](code|error)=/.test(location.search)){
    location.replace('auth/entrar/' + location.search + location.hash); return; }
  if (await sso.exigirSessao()){
    if (checkinPendente){ await registrarCheckin(checkinPendente); checkinPendente = null; return; }
    await abrirPortal();
  }
}
async function sair(){
  /* o aparelho deixa de receber os avisos desta conta: num computador de
     uso comum, a próxima pessoa não vê as notificações de quem saiu */
  try {
    const sub = await inscricaoAtual();
    if (sub){ await sb.rpc('push_cancelar', { p_endpoint: sub.endpoint }); await sub.unsubscribe(); }
  } catch(e){ /* sai do mesmo jeito */ }
  await sso.sair();
}
document.addEventListener('keydown', e=>{
  if (e.key==='Escape') fecharMenu();   /* janela, busca e menus fecham sozinhos: são <dialog> e popover */
  /* busca: "/" ou Ctrl/⌘ K, desde que não se esteja digitando em outro campo */
  if (!state.perfil || state.restrito) return;
  const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;
  if ((e.key === '/' && !digitando) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')){
    e.preventDefault(); abrirPaleta();
  }
  if (e.key === '?' && !digitando && !document.querySelector('dialog[open]')){ e.preventDefault(); modalAtalhos(); }
});

/* Conta de membro Sob demanda (2.18.0), e Desligado ou Egresso num banco
   sem a 2.22.0: a sessão termina e a entrada diz por quê. */
async function acessoEncerrado(){
  await sso.sair({ ir:false });
  sso.irParaEntrada(null, { motivo:'encerrado' });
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
  if (menuComecaFino()) alternarLateral(true);
  mostrarCasca(true);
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
  somaUso(); state.usoTimer ||= setInterval(somaUso, 60e3);
}
/* O nome e o papel no menu, a logo, o rodapé: o mesmo nos dois modos. */
function montarCasca(papel){
  const nome = state.perfil.nome || state.perfil.email;
  $('#u-nome').textContent = nome;
  $('#u-papel').textContent = papel;
  desenharMeuAvatar();
  $('#ft-ver').textContent = 'SOMA ' + VERSAO;
  if (state.restrito) $('#ft-ver').removeAttribute('href');   /* as notas de versão são de quem está na equipe */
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
  mostrarCasca(true);
  await render(route());
}
/* As obrigações da entrada (2.19.1): o recadastro semestral (que, em
   2026/2, inclui o termo de sigilo do LABBIO). Sem a 2.19.1 no banco, a
   função não existe e nada muda. */
async function carregarObrigacoes(){
  /* o termo é um serviço à parte: aparece no menu enquanto houver termo pedido */
  const ler = async f => { try { const { data, error } = await sb.rpc(f); return !error && data ? data : null; } catch (e){ return null; } };
  const [recadastro, termo, reporte, acomp] = await Promise.all([ler('recadastro_estado'), ler('termo_estado'),
    lidero() ? ler('reporte_cobranca_estado') : null, ler('acomp_estado')]);
  /* acomp (3.1.0): PCM e PERMA pendentes, e se a pessoa é do Depto. de Pessoal */
  state.obrigacao = { recadastro, termo, reporte, acomp: Array.isArray(acomp?.pendencias) ? acomp : null };
  desenharMenu();
}
/* Depois da dispensa única, a pendência leva direto ao recadastro — menos
   na sessão em que a pessoa acabou de dispensar. */
function obrigacaoBloqueia(){
  const r = state.obrigacao?.recadastro;
  let dispensado = false;
  try { dispensado = !!sessionStorage.getItem('nd.recadastro.depois.' + r?.campanha); } catch (e){}
  if (r?.bloqueia && !dispensado) return '#/servicos/recadastro';
  if (state.obrigacao?.reporte?.status === 'obrigatoria') return '#/acompanhamento/reporte';
  return state.obrigacao?.acomp?.pendencias.find(p => p.bloqueia)?.href || null;
}
/* o que continua aberto com uma pendência fora do prazo: resolver a pendência,
   e o que não pode esperar por ela (defesa, falta, ouvidoria, afastamento, conta) */
function rotaLiberada(rt, forcar){
  if (rt.r === 'versoes') return true;
  if (rt.r === 'acompanhamento') return !!rt.sub && rt.sub !== 'gestao';
  if (rt.r === 'pedidos') return rt.sub === 'novo' && ['ouvidoria', 'afastamento'].includes(rt.sub2);
  if (rt.r === 'conta') return ['seguranca', 'sair'].includes(rt.sub);
  return rt.r === 'servicos' && (forcar === '#/servicos/recadastro' ? ['recadastro', 'dados', 'termo'] : forcar === '#/acompanhamento/reporte' ? ['reporte'] : ['recadastro', 'dados', 'termo', 'reporte']).includes(rt.sub);
}


/* A cobrança usa o estado do servidor, inclusive quando a aba volta do repouso. */
function reporteAvisarEntrada(){
  const r = state.obrigacao?.reporte;
  if (r?.status !== 'aviso' || document.querySelector('.rec-painel, #modal.open')) return;
  try { if (sessionStorage.getItem('nd.reporte.aviso.' + r.ciclo_id)) return; } catch (e){}
  abreModal(`<h3>Reporte de liderança</h3><p>Reporte desta semana não enviado. Prazo ${r.prazo ? esc(UI.quando(r.prazo).replace(', ', ', às ')) : 'hoje'}.</p>
    <div class="acts"><button class="btn ghost" onclick="reporteAdiarAviso()">Agora não</button><button class="btn solid" onclick="fechaModal(); location.hash='#/acompanhamento/reporte'">Abrir o reporte</button></div>`);
}
function reporteAdiarAviso(){
  const r = state.obrigacao?.reporte;
  if (r) try { sessionStorage.setItem('nd.reporte.aviso.' + r.ciclo_id, '1'); } catch (e){}
  fechaModal();
}
async function reporteReavaliarCobranca(){
  if (document.hidden || !state.perfil || !lidero() || state.reporteConsultando) return;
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

/* O tempo de uso, para a aba Progresso (3.1.0): uma batida por minuto com a
   tela à vista e alguém mexendo. Vai só um número de sessão e a contagem de
   telas; quais telas, não. Sem a função no banco, para de tentar. */
const uso = { em:Date.now(), telas:0, parou:false };
['pointerdown', 'keydown', 'scroll'].forEach(t => document.addEventListener(t, () => { uso.em = Date.now(); }, { passive:true, capture:true }));
window.addEventListener('hashchange', () => { uso.telas++; uso.em = Date.now(); });
async function somaUso(nova){
  if (uso.parou || document.hidden || state.restrito || state.perfil?.registro == null || Date.now() - uso.em > 5 * 60e3) return;
  let id = null; try { id = sessionStorage.getItem('nd.uso'); } catch (e){}
  if (!id || nova === true){ id = crypto.randomUUID?.(); if (!id) return; uso.telas = 1; try { sessionStorage.setItem('nd.uso', id); } catch (e){} }
  const { data, error } = await sb.rpc('soma_batida', { p_sessao:id, p_telas:Math.max(1, uso.telas) }).then(r => r, e => ({ error:e }));
  if (error) uso.parou = /PGRST202|42883/.test(error.code || '');
  else if (data?.status === 'outra' && nova !== true) somaUso(true);
}

