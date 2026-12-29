/* ============================================================
   CONFIG — os MESMOS dados do SOMA (Settings -> API no Supabase)
   ============================================================ */
const CONFIG = {
  SUPABASE_URL: 'https://rxzmkyjttzzpwtodqkve.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_MJFR-aaQqTS1BthxYJG2kg_5XGhs9wg'
};
/* Versão do portal, em major.minor.patch (README, "Versões"): o minor
   sobe quando a versão acrescenta, o patch quando só corrige, o major
   quando algo deixa de funcionar como antes. A 32.0 da numeração antiga
   é a 2.16.0. Acompanha a query dos módulos carregados sob demanda, para
   um deploy não deixar módulo velho em cache, e as notas de cada versão
   moram em mod-versoes.js (#/versoes). */
const VERSAO = '3.3.0';
/* O carimbo dos arquivos (scripts/carimbar.mjs): um hash do conteúdo de todo
   CSS e JS. Vai na query de tudo que o portal carrega, para um deploy nunca
   misturar arquivo novo com arquivo velho em cache. */
const CARIMBO = 'e8195f8523';
const LOGO_URL = 'https://brand.neurodynamics.dev/assets/logo-imagotipo-black.png';
const LOGO_BRANCO_URL = 'https://brand.neurodynamics.dev/assets/logo-imagotipo-white.png';
const FOTOS_BASE = 'https://raw.githubusercontent.com/neurodynamics-dev/nro-pessoal/refs/heads/main/fotos/';
/* Link do GitHub do CTA no rodapé. Preencha quando a organização existir;
   vazio, o item fica oculto. */
const GITHUB_CTA_URL = '';

/* O expediente padrão de quem ainda não ajustou o seu em Agenda ›
   Configurações › Google Agenda: a disponibilidade dos convidados e a
   busca de horário partem dele. */
const EXPEDIENTE = { inicio:'08:00', fim:'18:00', dias:[1,2,3,4,5] };
const DIAS_LB = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];   // ISO: 1 = segunda

/* Vocabulário e utilidades que MAIS DE UM módulo usa. Ficam aqui, e não
   no módulo que os inventou, porque módulo não depende de módulo: quem
   abre Relatórios sem passar pelo quadro não tem mod-gestao carregada. */
const STATUS_LIST = ['Ativo','Em pausa / avaliação','Sob demanda','Desligado','Egresso'];
const falha = (e, ctx) => { console.error(ctx, e);
  toast((ctx ? ctx + ': ' : '') + (e?.message || 'erro inesperado'), true); };
const fmtDT = (d) => { if(!d) return '—'; const x = new Date(d);
  return x.toLocaleDateString('pt-BR') + ' ' + x.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}); };
/* Pergunta antes de algo sem volta. Resolve true/false. */
function confirma(msg, rotulo){
  return new Promise(res => {
    abreModal(`<h3>Confirmar</h3><p style="line-height:1.6;color:var(--muted);font-size:13.5px">${msg}</p>
      <div class="acts" style="justify-content:flex-end">
        <button class="btn ghost" onclick="window.__cf(false)">Cancelar</button>
        <button class="btn solid" onclick="window.__cf(true)">${rotulo||'Confirmar'}</button></div>`);
    window.__cf = (v) => { fechaModal(); res(v); };
  });
}
async function copiar(texto){
  try{ await navigator.clipboard.writeText(texto); toast('Copiado para a área de transferência.'); }
  catch(e){ const ta=document.createElement('textarea'); ta.value=texto; document.body.appendChild(ta);
    ta.select(); document.execCommand('copy'); ta.remove(); toast('Copiado para a área de transferência.'); }
}
/* invoca o cliente de e-mail por uma âncora real (navegação nativa, a mais
   compatível entre navegadores). Use via onclick="return abrirEmail(this.href)".
   Se o computador não tem um app de e-mail configurado, o navegador ignora o
   mailto em silêncio — por isso todo botão de e-mail tem ao lado a opção
   "Abrir no Gmail", que funciona sempre (as contas da equipe são Google). */
function abrirEmail(url){
  try{
    const a = document.createElement('a');
    a.href = url; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(()=>a.remove(), 800);
  }catch(e){ try{ window.location.href = url; }catch(_){ } }
  return false;
}
/* monta a URL do compositor do Gmail no navegador; valores SEM encode prévio */
function gmailCompose(o){
  const p = new URLSearchParams({view:'cm', fs:'1'});
  ['to','cc','bcc','su','body'].forEach(k=>{ if(o[k]) p.set(k, o[k]); });
  return 'https://mail.google.com/mail/?' + p.toString();
}
const marcados = (cls)=> [...document.querySelectorAll('input.'+cls+':checked')].map(x=>x.value);

/* O que as funções do banco devolvem em "status", em português. Um
   "Não foi possível" genérico esconde justamente a causa que a pessoa
   poderia resolver sozinha — e a mais comum delas, conta sem vínculo com
   o quadro, não tem como ser adivinhada olhando a tela. */
const MOTIVO_RPC = {
  sem_registro:   'Conta sem vínculo com uma ficha. O Depto. de Pessoal faz o vínculo em Acessos, Contas.',
  sem_permissao:  'Sem permissão para esta ação.',
  proprio_pedido: 'A própria solicitação é decidida por outra pessoa do Depto. de Pessoal.',
  biometria_pelo_labbio: 'O acesso biométrico tem solicitação própria, com foto, e o cadastro é do LABBIO.',
  nao_encontrado: 'Item não encontrado.',
  nao_encontrada: 'Item não encontrado.',
  invalido:       'Verifique os campos.',
  duplicado:      'Valor já cadastrado.',
  sem_vinculo:    'Conta sem vínculo com uma ficha da equipe.',
  tem_escala:     'Este evento tem escala. Os dias e horários mudam em Editar, na página do evento.',
  escala_serie:   'Um evento que se repete não tem escala. Crie um evento novo.',
  evento_cancelado: 'O evento foi cancelado.'
};
const motivoRPC = (data, error, padrao) =>
  error          ? `${padrao}: ${error.message}`
  : data?.status ? (MOTIVO_RPC[data.status] || `${padrao} (${data.status}).`)
                 : `${padrao}.`;

const STATUS_SOL = {
  aberta:     {l:'Aberta',      c:'#2DD4BF'}, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  em_analise: {l:'Em análise',  c:'#F5C36A'}, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  aprovada:   {l:'Aprovada',    c:'#4ADE97'}, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  recusada:   {l:'Recusada',    c:'#F1806F'}, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  concluida:  {l:'Concluída',   c:'#4ADE97'}, // auditar: ok, cor de dado ou de canvas, precisa ser literal
  cancelada:  {l:'Cancelada',   c:'#8E8E93'} // auditar: ok, cor de dado ou de canvas, precisa ser literal
};
const TIPOS_SOL = {
  acesso:      'Solicitação de acesso',
  afastamento: 'Afastamento temporário',
  desligamento:'Desligamento',
  reuniao_1_1: 'Reunião 1:1',
  outro:       'Solicitação geral'
};
const CAT_ACESSO = {documento:'Documento', sistema:'Sistema / plataforma', local:'Local'};
const TEMPOS = ['1 semana','1 mês','3 meses','6 meses','Permanente'];

/* ---------------- base ---------------- */
/* A sessão da equipe (sso/nro-sso.js, _3.0/SSO.md). O endereço com sessão é da
   entrada única: aqui ele não é lido. 'implicit': o link de senha que Contas
   envia abre no aparelho de quem recebe, não só no de quem enviou. */
const sso = window.supabase && window.NROSSO
  ? NROSSO.iniciar({ url:CONFIG.SUPABASE_URL, chave:CONFIG.SUPABASE_ANON_KEY, lerEndereco:false, fluxo:'implicit' }) : null;
const sb = sso && sso.sb;
const $ = s => document.querySelector(s);
/* o foco no campo principal logo depois que a janela abre; quem já começou a
   escrever ou tocou em outro campo fica onde está */
function focarAoAbrir(sel, ms = 30){
  const fatos = ['pointerdown', 'keydown', 'input'], tira = () => { clearTimeout(t); fatos.forEach(f => removeEventListener(f, tira, true)); };
  const t = setTimeout(() => { tira(); $(sel)?.focus(); }, ms);
  fatos.forEach(f => addEventListener(f, tira, true));
}
const esc = v => v == null ? '' : String(v).replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function mostrarAvisoSemVinculo(){
  if (document.getElementById('av-vinculo')) return;
  /* O aviso fica fora do #main — que cada tela reescreve inteiro — mas
     na mesma coluna dele, ao lado do menu lateral. */
  const d = document.createElement('div');
  d.id = 'av-vinculo';
  d.className = 'av-slot';
  d.innerHTML = `<div class="aviso-vinculo"><b>Conta sem vínculo com uma ficha.</b>
    Comentários, solicitações e atividades ficam indisponíveis até o Depto. de Pessoal
    fazer o vínculo.
    <button onclick="this.closest('.av-slot').remove()" aria-label="Dispensar">×</button></div>`;
  document.getElementById('main')?.insertAdjacentElement('beforebegin', d);
}

/* acao = { rotulo, fn }: um botão no aviso (o "Desfazer" de quem acabou de remover) */
const toast = (msg, err, acao) => { NRO.recado(msg, { erro:!!err, acao }); };

const state = {
  perfil:null, membros:[], itensAcesso:[], avisos:[], feedEditor:false,
  eventos:null, presencas:null, statusMembro:[], minhasPresencas:null,
  cal:{ ano:new Date().getFullYear(), mes:new Date().getMonth() },
  agendas:null, ag:null, tipos:null, itens:null, itensMes:null,
  novo:null, conv:null, scrumCfg:null, scrumGrupo:null, agFiltro:'tudo', seriesOk:false,
  orgFoco:null, board:{ ix:0, timer:null }, notifs:null
};

