/* ============================================================
   MÓDULO, E-MAILS — #/admin/emails[/programados|/pilulas]
   O Full mailer em tela inteira: escrever o comunicado no padrão
   visual da NeuroDynamics, copiar ou programar o envio (v30), e as
   pílulas de conhecimento: os roteiros prontos que apresentam e
   relembram o que o SOMA faz, programados em série.

   SUPERFÍCIE CLARA DE PROPÓSITO: o que sai daqui é e-mail. A prévia
   continua branca, com as cores da área que assina.

   Quem escreve e copia: quem abre Relatórios (a gestão e o Comitê de
   Seleção). Quem programa e mexe nos roteiros: admin e pessoal, a
   mesma regra das funções do banco (email_programar).

   Depende da casca para: sb, $, esc, state, can, toast, abreModal,
   fechaModal, confirma, motivoRPC, fmtDT, ic, ibtn, copiar, dica,
   navNivel1, linkDaConta, grupoPorId, grupoPorNome, primeiroNome,
   isoDia, hojeISO.
   ============================================================ */

const ML = { rascunho:null, timer:null, html:'', celular:false, roteiros:null, programados:null };

/* ---------------- os remetentes e as cores ----------------
   Cada área assina com o próprio nome ("P&D | NeuroDynamics") e as
   próprias cores. Os departamentos ficam em tons claros e distintos
   entre si; o escuro (Deep + Lima) é da Leadership, que fala pela
   equipe inteira. */
const REMETENTES_MAILER = [
  {k:'pd',         t:'Pesquisa & Desenvolvimento',          de:'P&D',                     tema:'cortex'},
  {k:'clinica',    t:'Clínica',                             de:'Clínica',                 tema:'ion'},
  {k:'pessoal',    t:'Departamento de Pessoal',             de:'Depto. de Pessoal',       tema:'lumen'},
  {k:'ri',         t:'Relações Institucionais e Parcerias', de:'Relações Institucionais', tema:'retina'},
  {k:'marketing',  t:'Marketing e Comunicação',             de:'Marketing',               tema:'neuron'},
  {k:'leadership', t:'Leadership',                          de:'Leadership',              tema:'cortex-escuro'},
];
const remetenteMl = (k) => REMETENTES_MAILER.find(r => r.k === k) || null;
const nomeDeEnvio = (de) => `${de || 'NeuroDynamics'} | NeuroDynamics`.replace(/^NeuroDynamics \| /, '');

/* Combinações de cores, na paleta NeuroDynamics (teal #00594F, deep
   #00352F, sinapse/lima #CEDC00) com auxiliares harmônicas. Campos:
   band=fundo do cabeçalho, onBand=título sobre o fundo, logo=cor da logo
   recolorida, bandRule=régua sobre o fundo, bodyAccent=cor legível para
   chamada/links/réguas no corpo (fundo branco), btnBg/btnInk=botão. */
const THEMES_MAILER = {
  "cortex": {
    "nome": "Cortex",
    "band": "#E3EFEC",
    "onBand": "#00352F",
    "logo": "#00352F",
    "bandRule": "#00594F",
    "bodyAccent": "#00352F",
    "btnBg": "#00352F",
    "btnInk": "#FFFFFF"
  },
  "ion": {
    "nome": "Ion",
    "band": "#D9F7F2",
    "onBand": "#0B4F48",
    "logo": "#0B4F48",
    "bandRule": "#5BBFB0",
    "bodyAccent": "#0B4F48",
    "btnBg": "#0B4F48",
    "btnInk": "#FFFFFF"
  },
  "neuron": {
    "nome": "Neuron",
    "band": "#E4F2E3",
    "onBand": "#1F4A22",
    "logo": "#1F4A22",
    "bandRule": "#5AA65E",
    "bodyAccent": "#1F4A22",
    "btnBg": "#1F4A22",
    "btnInk": "#FFFFFF"
  },
  "glia": {
    "nome": "Glia",
    "band": "#E9EFEA",
    "onBand": "#2E4636",
    "logo": "#2E4636",
    "bandRule": "#8AA894",
    "bodyAccent": "#2E4636",
    "btnBg": "#2E4636",
    "btnInk": "#FFFFFF"
  },
  "retina": {
    "nome": "Retina",
    "band": "#E0E6FC",
    "onBand": "#142A75",
    "logo": "#142A75",
    "bandRule": "#3456E3",
    "bodyAccent": "#142A75",
    "btnBg": "#142A75",
    "btnInk": "#FFFFFF"
  },
  "nexo": {
    "nome": "Nexo",
    "band": "#E7E5FA",
    "onBand": "#251C66",
    "logo": "#251C66",
    "bandRule": "#5A4ED4",
    "bodyAccent": "#251C66",
    "btnBg": "#251C66",
    "btnInk": "#FFFFFF"
  },
  "dendrito": {
    "nome": "Dendrito",
    "band": "#EEE8FE",
    "onBand": "#3B2378",
    "logo": "#3B2378",
    "bandRule": "#A78BFA",
    "bodyAccent": "#3B2378",
    "btnBg": "#3B2378",
    "btnInk": "#FFFFFF"
  },
  "lumen": {
    "nome": "Lúmen",
    "band": "#FFF9D6",
    "onBand": "#594A00",
    "logo": "#594A00",
    "bandRule": "#FFD91A",
    "bodyAccent": "#594A00",
    "btnBg": "#594A00",
    "btnInk": "#FFFFFF"
  },
  "ritmo": {
    "nome": "Ritmo",
    "band": "#FFEDE0",
    "onBand": "#6B2E08",
    "logo": "#6B2E08",
    "bandRule": "#FF9B5E",
    "bodyAccent": "#6B2E08",
    "btnBg": "#6B2E08",
    "btnInk": "#FFFFFF"
  },
  "impulso": {
    "nome": "Impulso",
    "band": "#FFE4E6",
    "onBand": "#6E0A1A",
    "logo": "#6E0A1A",
    "bandRule": "#FF4F61",
    "bodyAccent": "#6E0A1A",
    "btnBg": "#6E0A1A",
    "btnInk": "#FFFFFF"
  },
  "plexo": {
    "nome": "Plexo",
    "band": "#FFE6F0",
    "onBand": "#6B0F38",
    "logo": "#6B0F38",
    "bandRule": "#FF70A6",
    "bodyAccent": "#6B0F38",
    "btnBg": "#6B0F38",
    "btnInk": "#FFFFFF"
  },
  "iris": {
    "nome": "Íris",
    "band": "#F8E7FC",
    "onBand": "#4E0F5E",
    "logo": "#4E0F5E",
    "bandRule": "#D676EB",
    "bodyAccent": "#4E0F5E",
    "btnBg": "#4E0F5E",
    "btnInk": "#FFFFFF"
  }
};
for (const [k,v] of Object.entries(THEMES_MAILER)) v.familia = k;
THEMES_MAILER['cortex-escuro']={...THEMES_MAILER.cortex,nome:'Cortex escuro',band:'#00352F',onBand:'#E8EDEB',logo:'#FFFFFF',bandRule:'#CEDC00',dark:true};
/* Apelidos preservam mensagens e configurações anteriores. */
for (const [antigo,novo] of Object.entries({teal:"cortex",clinica:"ion",pessoal:"lumen",ri:"retina",marketing:"neuron",leadership:"cortex-escuro",sinapse:"cortex",deep:"cortex-escuro",grafite:"glia"})) Object.defineProperty(THEMES_MAILER,antigo,{value:THEMES_MAILER[novo],enumerable:false});

/* As redes com ícone no rodapé. O link vem de Studio › Configurações ›
   Contas (linkDaConta, na casca); o TikTok não tem ícone no e-mail. */
const SOCIAIS_MAILER = [
  {k:'site', l:'Site'}, {k:'instagram', l:'Instagram'}, {k:'linkedin', l:'LinkedIn'},
  {k:'youtube', l:'YouTube'}, {k:'x', l:'X'}, {k:'facebook', l:'Facebook'},
];
/* Imagens do mailer POR LINK, nunca embutidas: clientes de e-mail tratam
   imagens em data-URI como anexo do documento, ou as descartam (Gmail).
   As variantes da logo (uma por cor de tema) e os ícones sociais (uma por
   cor de acento) são PNGs na pasta /mailer deste repositório, servidos
   pelo GitHub Pages no domínio do SOMA. Ao criar um TEMA NOVO em
   THEMES_MAILER, gere os PNGs da nova cor (ver mailer/README.md). */
const MAILER_IMG_BASE = 'https://membro.neurodynamics.dev/mailer/';
/* o botão de uma pílula aponta para uma tela do portal (#/…): no e-mail,
   o endereço precisa ser completo */
const PORTAL_MAILER = 'https://membro.neurodynamics.dev/';
const mlLink = (u) => { const t = String(u || '').trim(); return t.startsWith('#/') ? PORTAL_MAILER + t : t; };

const _hexArq = (hex) => String(hex).replace('#', '').toLowerCase();
/* o logo da família, hospedado no brand: -dark sobre fundo claro, -light sobre o escuro */
const BRAND_ASSETS = 'https://brand.neurodynamics.dev/assets/';
const mailerLogoURL = (th) => `${BRAND_ASSETS}logo-imagotipo-${th.familia || 'cortex'}-${th.dark ? 'light' : 'dark'}.png`;
const _MESES_ML = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const mlDataHoje = (ms = Date.now()) => { const d = new Date(ms - 3*3600e3); return `${d.getUTCDate()} de ${_MESES_ML[d.getUTCMonth()]} de ${d.getUTCFullYear()}`; };
function _socialImg(k){
  const alt = (SOCIAIS_MAILER.find(s => s.k === k) || {}).l || k;
  return `<img src="${MAILER_IMG_BASE}ico-${k}-1d1d1f.png" width="21" height="21" alt="${alt}"
    style="display:block;border:0;outline:none;width:21px;height:21px">`;
}
const _escBr = (s) => esc(s).replace(/\n/g, '<br>');
const _ML_SANS = "'Instrument Sans',Helvetica,Arial,sans-serif", _ML_SERIF = "Archivo,Arial,Helvetica,sans-serif";
const _mlEsp = (h) => `<tr><td height="${h}" style="height:${h}px;font-size:0;line-height:0;mso-line-height-rule:exactly">&nbsp;</td></tr>`;
const _mlFio = (cor) => `<tr><td height="1" style="height:1px;font-size:0;line-height:0;background:${cor};mso-line-height-rule:exactly">&nbsp;</td></tr>`;
function _mailerParas(txt){
  return String(txt || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
    .map(p => `<tr><td style="font-family:${_ML_SANS};font-weight:400;font-size:15px;line-height:23px;mso-line-height-rule:exactly;color:#2E3533">${_escBr(p)}</td></tr>${_mlEsp(14)}`).join('');
}
function _mailerSocial(social){
  const items = SOCIAIS_MAILER.filter(s => social[s.k]).map(s =>
    `<td style="padding-right:14px"><a href="${esc(social[s.k])}" target="_blank" style="text-decoration:none">${_socialImg(s.k)}</a></td>`).join('');
  if (!items) return '';
  return `${_mlEsp(14)}<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${items}</tr></table></td></tr>`;
}
/* "Portal do membro https://…": o último pedaço, se for endereço, vira o
   link do rótulo; item sem endereço sai como texto, não como link morto */
function _mailerLinksRodape(txt){
  return String(txt || '').split('|').map(s => s.trim()).filter(Boolean).map(item => {
    const m = item.match(/^(.*?)\s+((?:https?:\/\/|mailto:|#\/)\S+)$/);
    return m ? { t: m[1], href: mlLink(m[2]) } : { t: item, href: '' };
  });
}
function construirMailerHTML(cfg){
  const th = cfg.tema, logo = cfg.logoUrl || mailerLogoURL(th);
  const paras = _mailerParas(cfg.corpo);
  const cta = (cfg.ctaLabel && cfg.ctaUrl)
    ? `${_mlEsp(10)}<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${th.btnBg}" style="background:${th.btnBg};border-radius:8px"><a href="${esc(cfg.ctaUrl)}" target="_blank" style="display:block;padding:13px 24px;font-family:${_ML_SANS};font-weight:500;font-size:14px;line-height:18px;color:${th.btnInk};text-decoration:none">${esc(cfg.ctaLabel)}</a></td></tr></table></td></tr>`
    : '';
  const social = _mailerSocial(cfg.social || {});
  const links = _mailerLinksRodape(cfg.footLinks).map(l => l.href
      ? `<a href="${esc(l.href)}" target="_blank" style="color:#2E3533;text-decoration:none">${esc(l.t)}</a>`
      : esc(l.t))
    .join('<br>');
  const fine = String(cfg.fine || '').split(/\n/).map(s => s.trim()).filter(Boolean).map(esc).join('<br>');
  const f = (tam, cor, t) => `<tr><td style="font-family:${_ML_SANS};font-weight:400;font-size:${tam}px;line-height:${tam + 7}px;mso-line-height-rule:exactly;color:${cor}">${t}</td></tr>`;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><meta name="x-apple-disable-message-reformatting">
<title>${esc(cfg.assunto || cfg.titulo || 'NeuroDynamics')}</title><link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400&family=Instrument+Sans:wght@400;500&family=IBM+Plex+Mono&display=swap" rel="stylesheet"><!--[if mso]><style>td,a,span{font-family:Arial,sans-serif!important}</style><![endif]--><style>a{color:${th.bodyAccent}}@media (max-width:620px){.wrap{width:100%!important}}</style></head>
<body style="margin:0;padding:0;background:#E8EDEB;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%">
<span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;mso-hide:all">${esc(cfg.preheader || '')}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#E8EDEB" style="background:#E8EDEB"><tr><td align="center" style="padding:24px 0">
<table role="presentation" class="wrap" cellpadding="0" cellspacing="0" border="0" width="600" bgcolor="#FFFFFF" style="width:600px;max-width:600px;background:#FFFFFF"><tr><td style="padding:45px 28px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:separate">
<tr><td bgcolor="${th.band}" style="background:${th.band};border-radius:16px;padding:30px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:separate">
  <tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td width="50%" valign="middle"><img src="${logo}" width="152" height="26" alt="NeuroDynamics" style="display:block;width:152px;height:26px;border:0"></td><td width="50%" align="right" valign="middle" style="font-family:${_ML_SANS};font-size:13px;line-height:18px;color:${th.onBand}"><!--ml-data-->${esc(cfg.data || mlDataHoje())}<!--/ml-data--></td></tr></table></td></tr>
  ${_mlEsp(32)}${_mlFio(th.bandRule)}${_mlEsp(14)}
  <tr><td style="font-family:${_ML_SANS};font-weight:400;font-size:19px;line-height:24px;mso-line-height-rule:exactly;color:${th.onBand}">${esc(cfg.titulo || '')}</td></tr>
</table></td></tr>
${_mlEsp(30)}
${cfg.chamada ? `<tr><td style="font-family:${_ML_SERIF};font-weight:400;letter-spacing:-.3px;font-size:26px;line-height:32px;mso-line-height-rule:exactly;color:#2E3533">${esc(cfg.chamada)}</td></tr>${_mlEsp(14)}` : ''}
${paras}${cta}${social}
${_mlEsp(46)}${_mlFio('#2E3533')}${_mlEsp(14)}
${links ? f(13, '#2E3533', links) + _mlEsp(14) + _mlFio('#2E3533') + _mlEsp(18) : ''}
${cfg.footText ? f(13, '#2E3533', _escBr(cfg.footText)) + _mlEsp(18) + _mlFio('#2E3533') + _mlEsp(14) : ''}
${fine ? f(11, '#616C68', fine) : ''}
</table></td></tr></table></td></tr></table></body></html>`;
}
/* a versão em texto, para quem lê sem HTML */
function mlTexto(cfg){
  const links = _mailerLinksRodape(cfg.footLinks).filter(l => l.href).map(l => `${l.t}: ${l.href}`).join('\n');
  return [cfg.chamada, cfg.corpo, cfg.ctaLabel && cfg.ctaUrl ? `${cfg.ctaLabel}: ${cfg.ctaUrl}` : '',
          cfg.footText, links, cfg.fine].map(s => String(s || '').trim()).filter(Boolean).join('\n\n');
}
/* {{primeiro_nome}} e {{nome}}: a Edge Function troca no envio programado.
   Na prévia, entra o nome de quem está escrevendo; no que se copia ou
   baixa, a marca sai ("Olá, {{primeiro_nome}}." vira "Olá."). */
const ML_MARCA = /\{\{\s*(primeiro_nome|nome)\s*\}\}/g;
function mlPersonalizar(html, nome){
  const completo = String(nome || '').trim(), primeiro = completo.split(/\s+/)[0] || '';
  return String(html).replace(ML_MARCA, (_, k) => esc(k === 'nome' ? completo : primeiro));
}
const mlSemMarcas = (html) => String(html).replace(/,?\s*\{\{\s*(primeiro_nome|nome)\s*\}\}/g, '');
/* A data do cabeçalho é a do envio, não a de quem programou (2.40.0): o
   HTML guarda a data entre marcas, e programar troca pela data marcada. */
const mlComData = (html, quando) => String(html || '').replace(/<!--ml-data-->[\s\S]*?<!--\/ml-data-->/,
  `<!--ml-data-->${esc(mlDataHoje(new Date(quando || Date.now()).getTime()))}<!--/ml-data-->`);
/* {{ano}} e {{ano_seguinte}}: o ano da data do envio, trocado ao montar o
   e-mail (as datas comemorativas, 2.40.0). {{primeiro_nome}} fica para o envio. */
function mlAnos(txt, quando){
  const a = new Date(new Date(quando || Date.now()).getTime() - 3*3600e3).getUTCFullYear();
  return String(txt ?? '').replace(/\{\{\s*ano_seguinte\s*\}\}/g, String(a + 1)).replace(/\{\{\s*ano\s*\}\}/g, String(a));
}
const mlMeuNome = () => state.perfil?.nome || (state.membros || []).find(m => m.registro === state.perfil?.registro)?.nome || '';

/* ---------------- o rascunho ---------------- */
function mlPadrao(){
  const r = REMETENTES_MAILER[0];
  return {
    remetente:r.k, titulo:r.t, tema:r.tema, assunto:'',
    preheader:'Confira as novidades desta edição.',
    chamada:'Um novo marco para a NeuroDynamics',
    corpo:'Olá, {{primeiro_nome}}.\n\nCompartilhamos as principais novidades e os próximos passos da equipe. Nas últimas semanas, avançamos em frentes importantes, e todos precisam estar alinhados sobre o que vem a seguir.\n\nDúvidas podem ser encaminhadas à liderança da sua área.',
    ctaLabel:'', ctaUrl:'',
    footText:'NeuroDynamics, Escola de Engenharia da UFMG, Belo Horizonte/MG',
    footLinks:'Portal do membro https://membro.neurodynamics.dev',
    fine:`Você recebeu este e-mail porque faz parte da equipe da NeuroDynamics.\n© ${new Date().getFullYear()} NeuroDynamics. Todos os direitos reservados.`,
    redesFora:[], roteiro_id:null,
  };
}
/* os links das redes, de Studio › Configurações › Contas */
const mlRedes = () => SOCIAIS_MAILER.map(s => ({ ...s, url: linkDaConta(s.k) })).filter(s => s.url);
const mlSocial = (fora = []) => Object.fromEntries(mlRedes().filter(s => !fora.includes(s.k)).map(s => [s.k, s.url]));
/* o que construirMailerHTML recebe, a partir de um rascunho */
function mlCfg(r){
  return { titulo:r.titulo, tema:THEMES_MAILER[r.tema] || THEMES_MAILER.teal, assunto:r.assunto,
    preheader:r.preheader, chamada:r.chamada, corpo:r.corpo, ctaLabel:String(r.ctaLabel || '').trim(),
    ctaUrl:mlLink(r.ctaUrl), footText:r.footText, footLinks:r.footLinks, fine:r.fine, social:mlSocial(r.redesFora) };
}
/* um roteiro vira rascunho: a área assina, a chamada é o título dele */
function mlDoRoteiro(rt, quando){
  const p = mlPadrao(), r = remetenteMl(rt.remetente) || REMETENTES_MAILER[0], a = (t) => mlAnos(t, quando);
  return { ...p, remetente:r.k, titulo:r.t, tema:r.tema, assunto:a(rt.assunto), preheader:a(rt.preheader || ''),
    chamada:a(rt.titulo), corpo:a(rt.corpo), ctaLabel:rt.cta_rotulo || '', ctaUrl:rt.cta_link || '', roteiro_id:rt.id };
}

/* ============================================================
   A TELA
   ============================================================ */
async function pageMailer(sub){
  const el = $('#sec-emails'); if (!el) return;
  const gestao = podeGerir();
  const aba = sub === 'comunidade' && souAdmin() ? sub : gestao && ['programados', 'pilulas'].includes(sub) ? sub : 'escrever';
  const fila = (ML.programados || []).filter(p => p.status === 'programado').length;
  el.innerHTML = (gestao ? UI.secoes([
      ['escrever', 'Escrever', '#/admin/emails'],
      souAdmin() && ['comunidade', 'Comunidade', '#/admin/emails/comunidade'],
      ['programados', 'Programados', '#/admin/emails/programados', fila],
      ['pilulas', 'Pílulas de conhecimento', '#/admin/emails/pilulas']], aba, 'E-mails') : '')
    + '<div id="ml-corpo-tela"></div>';
  if (aba === 'comunidade'){ await carregarModulo('feed'); if ($('#ml-corpo-tela')) feedComunidadePagina($('#ml-corpo-tela')); }
  else if (aba === 'programados') return mlProgramados();
  else if (aba === 'pilulas') return mlPilulas();
  else mlEscrever();
  /* a contagem da fila, na seção, sem segurar a tela */
  if (gestao && !ML.programados) mlCarregarProgramados().then(() => mlContarFila(), () => {});
}
const mlBic = (icone, nome, fazer) => `<button type="button" class="n-bic" aria-label="${nome}" data-dica="${nome}" onclick="${fazer}">${UI.ic(icone)}</button>`;
/* o (i) do título não recebe o foco no lugar do primeiro campo */
const mlFoco = (alvo) => document.querySelector('#modal ' + alvo)?.focus();
const mlQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/* ---------------- escrever ---------------- */
function mlEscrever(){
  const r = ML.rascunho || (ML.rascunho = mlPadrao());
  const redes = mlRedes();
  const C = (id, rotulo, valor, o = {}) => UI.campo({ id, rotulo, valor, ...o, extra:{ oninput:'mlUpd()', ...o.extra } });
  $('#ml-corpo-tela').innerHTML = `
    <div class="ml-tela">
      <div class="n-secao ml-form">
        ${C('ml-rem', 'Remetente', r.remetente, { opcoes:[...REMETENTES_MAILER.map(x => [x.k, x.t]), ['outro', 'Outro, com título e cores livres']], extra:{ oninput:null, onchange:'mlRemetente()' },
          info:'Define o nome de quem envia, o título do cabeçalho e as cores.' })}
        ${C('ml-assunto', 'Assunto', r.assunto, { exemplo:r.chamada || 'Assunto do e-mail' })}
        ${C('ml-pre', 'Resumo na caixa de entrada', r.preheader)}
        <div class="form-grid">
          ${C('ml-titulo', 'Título do cabeçalho', r.titulo)}
          ${C('ml-tema', 'Cores', r.tema, { opcoes:Object.entries(THEMES_MAILER).map(([k, v]) => [k, v.nome]), extra:{ oninput:null, onchange:'mlUpd()' } })}
        </div>
        ${C('ml-chamada', 'Título do corpo', r.chamada)}
        ${C('ml-corpo', 'Corpo do e-mail', r.corpo, { linhas:9, info:'Uma linha em branco separa os parágrafos. {{primeiro_nome}} vira o primeiro nome de quem recebe no envio programado; na cópia e no arquivo, a marca é retirada.' })}
        <div class="form-grid">
          ${C('ml-cta', 'Botão', r.ctaLabel, { opcional:true, exemplo:'Saiba mais' })}
          ${C('ml-ctaurl', 'Link do botão', r.ctaUrl, { exemplo:'https://… ou #/tela' })}
        </div>
        <details class="ml-mais"><summary>Rodapé</summary>
          ${C('ml-foot', 'Texto do rodapé', r.footText, { linhas:2 })}
          ${C('ml-links', 'Links do rodapé', r.footLinks, { info:'Itens separados por |. O item que termina com um endereço (https://… ou #/tela) vira link.' })}
          ${C('ml-fine', 'Letra miúda', r.fine, { linhas:2, ajuda:'Um parágrafo por linha' })}
        </details>
        <div class="fld"><div class="n-tit"><span class="n-rot">Redes no rodapé</span>${UI.info('Os links vêm das contas da equipe, no Studio, e valem para todos os e-mails.', 'Sobre as redes')}</div>
          ${redes.length ? `<div class="ml-redes ml-lista">${redes.map(s => `<label class="check"><input type="checkbox" class="ml-rede" data-k="${s.k}"
              ${r.redesFora.includes(s.k) ? '' : 'checked'} onchange="mlUpd()"><span><b>${esc(s.l)}</b> <span class="n-cod">${esc(s.url.replace(/^https?:\/\/(www\.)?/, ''))}</span></span></label>`).join('')}</div>`
            : UI.nota('atencao', 'Nenhuma conta com link: o rodapé sai sem os ícones.')}
          <a class="ml-studio" href="#/studio/config/contas">${UI.ic('externo')}Contas da equipe</a></div>
      </div>
      <div class="ml-prev">
        <div class="ml-barra">
          ${UI.recorte([['pc', 'Computador'], ['cel', 'Celular']], ML.celular ? 'cel' : 'pc', 'mlDispositivo', 'Prévia')}
          <span class="ml-bts">
            ${mlBic('externo', 'Abrir em nova aba', 'mlAbrir()')}${mlBic('baixar', 'Baixar HTML', 'mlBaixar()')}${mlBic('codigo', 'Copiar código', 'mlCopiarCodigo()')}
            <button type="button" class="btn ghost" onclick="mlCopiar()">${UI.ic('copiar')}Copiar e-mail</button>
            ${podeGerir() ? `<button type="button" class="btn solid" onclick="mlProgramarRascunho()">${UI.ic('relogio')}Programar envio</button>` : ''}
          </span></div>
        <iframe id="ml-prev" class="${ML.celular ? 'cel' : ''}" title="Prévia do e-mail" onload="mlFocoPrevia(this)"></iframe>
      </div>
    </div>`;
  ML.html = ''; mlUpd(true);
}
function mlLer(){
  const r = ML.rascunho || mlPadrao();
  const v = (id) => $('#' + id)?.value ?? '';
  Object.assign(r, { remetente:v('ml-rem'), titulo:v('ml-titulo'), tema:v('ml-tema'), assunto:v('ml-assunto'),
    preheader:v('ml-pre'), chamada:v('ml-chamada'), corpo:v('ml-corpo'), ctaLabel:v('ml-cta'), ctaUrl:v('ml-ctaurl'),
    footText:v('ml-foot'), footLinks:v('ml-links'), fine:v('ml-fine'),
    redesFora:[...document.querySelectorAll('.ml-rede')].filter(i => !i.checked).map(i => i.dataset.k) });
  return (ML.rascunho = r);
}
function mlUpd(agora){
  clearTimeout(ML.timer);
  const run = () => {
    if (!$('#ml-prev')) return;
    const r = mlLer();
    ML.html = construirMailerHTML(mlCfg(r));
    const a = $('#ml-assunto'); if (a) a.placeholder = r.chamada || 'Assunto do e-mail';
    $('#ml-prev').srcdoc = mlPersonalizar(ML.html, mlMeuNome());
  };
  if (agora) run(); else ML.timer = setTimeout(run, 150);
}
function mlRemetente(){
  const v = $('#ml-rem').value, r = remetenteMl(v);
  if (!r){ $('#ml-titulo').value = ''; $('#ml-titulo').focus(); }
  else { $('#ml-titulo').value = r.t; $('#ml-tema').value = r.tema; }
  mlUpd(true);
}
/* o foco dentro da prévia não chega ao iframe pelo CSS: a janela dela avisa */
function mlFocoPrevia(f){
  const j = f.contentWindow; if (!j) return;
  j.addEventListener('focus', () => f.classList.add('foco'));
  j.addEventListener('blur', () => f.classList.remove('foco'));
}
function mlDispositivo(qual){
  const cel = ML.celular = qual === 'cel';
  $('#ml-prev')?.classList.toggle('cel', cel);
  document.querySelectorAll('.ml-barra .n-recorte button').forEach((b, i) => b.setAttribute('aria-pressed', i === (cel ? 1 : 0)));
}
/* copia HTML como conteúdo formatado (rich text): ao colar no editor de
   e-mail, o resultado sai renderizado, não como código */
async function copiarHTML(html){
  let corpo = html;   // só o <body>, para <title>/<head> não vazarem no editor
  try { const d = new DOMParser().parseFromString(html, 'text/html'); if (d.body) corpo = d.body.innerHTML; } catch(e){}
  try {
    if (navigator.clipboard && window.ClipboardItem){
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([corpo], {type:'text/html'}),
        'text/plain': new Blob([html], {type:'text/plain'}),
      })]);
      toast('E-mail copiado.');
      return;
    }
    throw new Error('ClipboardItem indisponível');
  } catch(e){
    try {   // reserva: seleciona um nó renderizado e copia via execCommand (colagem rica)
      const div = document.createElement('div');
      div.setAttribute('contenteditable', 'true');
      div.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      div.innerHTML = corpo; document.body.appendChild(div);
      const range = document.createRange(); range.selectNodeContents(div);
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      const ok = document.execCommand('copy'); sel.removeAllRanges(); div.remove();
      if (ok){ toast('E-mail copiado.'); return; }
      throw new Error('execCommand falhou');
    } catch(e2){ copiar(html); }
  }
}
function mlCopiar(){ if (ML.html) copiarHTML(mlSemMarcas(ML.html)); }
function mlCopiarCodigo(){ if (ML.html) copiar(mlSemMarcas(ML.html)); }
function mlBaixar(){
  if (!ML.html) return;
  const blob = new Blob([mlSemMarcas(ML.html)], {type:'text/html;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `NRO_full_mailer_${hojeISO()}.html`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('HTML baixado.');
}
function mlAbrir(){
  if (!ML.html) return;
  const blob = new Blob([mlPersonalizar(ML.html, mlMeuNome())], {type:'text/html;charset=utf-8'});
  const url = URL.createObjectURL(blob); window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 8000);
}

/* ============================================================
   PROGRAMAR
   Um e-mail (do rascunho ou de uma pílula) para a equipe toda, para
   grupos (contando os de baixo) ou só para quem programa, agora ou numa
   data. A fila passa a cada minuto e envia o que venceu; a data no
   cabeçalho do e-mail é a do envio.
   ============================================================ */
/* amanhã às 9h, no fuso de quem programa */
function mlAmanha9(){
  const d = new Date(); d.setDate(d.getDate() + 1);
  return `${isoDia(d)}T09:00`;
}
const mlEuRegistro = () => state.perfil?.registro || null;
function mlNomesGrupos(ids){ return (ids || []).map(id => grupoPorId(id)?.nome || `grupo ${id}`); }
function mlDestinoTexto(p){
  if (p.todos) return 'Equipe toda';
  const partes = mlNomesGrupos(p.grupos);
  const pessoas = (p.registros || []).map(r => (state.membros || []).find(m => m.registro === r)?.nome || `registro ${r}`);
  return [...partes, ...pessoas].join(', ') || 'Ninguém';
}

function mlProgramarRascunho(){
  const r = mlLer(), cfg = mlCfg(r), rem = remetenteMl(r.remetente);
  if (!UI.erroNoCampo('ml-corpo', String(r.corpo || '').trim() ? '' : 'Escreva o corpo do e-mail antes de programar.')) return;
  mlModalProgramar({
    assunto: r.assunto || r.chamada, html: construirMailerHTML(cfg), texto: mlTexto(cfg),
    remetente: rem ? rem.k : 'outro', remetente_nome: nomeDeEnvio(rem ? rem.de : r.titulo),
    roteiro_id: r.roteiro_id || null, todos: true, grupos: [],
  });
}

/* o modal de programar: `p` traz o e-mail pronto e o destino sugerido;
   com p.id, reagenda um que ainda está na fila */
function mlModalProgramar(p){
  const soEu = !p.todos && !(p.grupos || []).length && (p.registros || []).length === 1 && p.registros[0] === mlEuRegistro();
  ML.prog = { ...p, modo: p.todos ? 'todos' : soEu ? 'eu' : 'grupos' };
  const gs = [...(state.grupos || [])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const valor = p.enviar_em ? mlLocalISO(new Date(p.enviar_em)) : mlAmanha9();
  abreModal(`<div class="n-tit"><h3>${p.id ? 'Reagendar envio' : 'Programar envio'}</h3>${UI.info('O e-mail sai do endereço do SOMA, com o nome da área. {{primeiro_nome}} vira o primeiro nome de cada pessoa.', 'Sobre o envio')}</div>
    <p>Remetente: ${esc(p.remetente_nome)}</p>
    <div class="ml-form-topo">${UI.campo({ id:'mp-assunto', rotulo:'Assunto', valor:p.assunto })}</div>
    <div class="fld"><span class="n-rot">Destino</span>
      <div id="mp-modo">${UI.recorte([['todos', 'Equipe toda'], ['grupos', 'Grupos'], ['eu', 'Só para mim, teste']], ML.prog.modo, 'mlProgModo', 'Destino')}</div>
      <div class="ml-lista ml-escolhe" id="mp-grupos" role="group" aria-label="Grupos" ${ML.prog.modo === 'grupos' ? '' : 'hidden'}>${gs.map(g =>
        `<label class="check"><input type="checkbox" class="mp-gp" value="${g.id}" ${(p.grupos || []).includes(g.id) ? 'checked' : ''} onchange="mlProgContar()"> ${esc(g.nome)}</label>`).join('')
        || UI.vazio({ texto:'Nenhum grupo.' })}</div>
      <p class="n-ajuda" id="mp-n" aria-live="polite"></p></div>
    ${UI.campo({ id:'mp-quando', rotulo:'Data e hora', info:'A fila é conferida a cada minuto. A data no cabeçalho do e-mail é a do envio.',
      controleHtml:`<div class="ml-quando"><input id="mp-quando" name="mp-quando" type="datetime-local" value="${valor}" aria-describedby="mp-quando-er"><button type="button" class="btn ghost" onclick="mlProgAgora()">Agora</button></div>` })}
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="mp-ok" onclick="mlProgSalvar()">${p.id ? 'Reagendar' : 'Programar'}</button></div>`, 'largo', true);
  mlFoco('#mp-assunto'); mlProgContar();
}
const mlLocalISO = (d) => `${isoDia(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
function mlProgAgora(){ const el = $('#mp-quando'); if (el) el.value = mlLocalISO(new Date()); }
function mlProgModo(k){
  ML.prog.modo = k;
  document.querySelectorAll('#mp-modo button').forEach((b, i) => b.setAttribute('aria-pressed', ['todos', 'grupos', 'eu'][i] === k));
  $('#mp-grupos').hidden = k !== 'grupos';
  mlProgContar();
}
function mlProgDestino(){
  const m = ML.prog.modo;
  if (m === 'todos') return { todos:true, grupos:[], registros:[] };
  if (m === 'eu') return { todos:false, grupos:[], registros: mlEuRegistro() ? [mlEuRegistro()] : [] };
  return { todos:false, registros:[], grupos:[...document.querySelectorAll('.mp-gp:checked')].map(i => +i.value) };
}
/* o banco diz qual campo recusou; a tela diz o que fazer */
const ML_CAMPO = { assunto:'Informe o assunto.', html:'O e-mail está vazio.', remetente:'Falta o remetente.',
                   enviar_em:'A data já passou.', destino:'Escolha o destino.', itens:'Nada para programar.' };
const mlMotivo = (data, error, padrao) => data?.status === 'invalido' && ML_CAMPO[data.campo]
  ? ML_CAMPO[data.campo] : motivoRPC(data, error, padrao);
let _mpConta = 0;
async function mlProgContar(){
  const el = $('#mp-n'); if (!el) return;
  const d = mlProgDestino(), eu = ++_mpConta;
  if (ML.prog.modo === 'eu' && !mlEuRegistro()){ el.textContent = 'Conta sem registro no quadro de pessoal: não há destino para o teste.'; return; }
  if (!d.todos && !d.grupos.length && !d.registros.length){ el.textContent = 'Escolha pelo menos um grupo.'; return; }
  el.textContent = 'Contando…';
  const { data, error } = await sb.rpc('email_destinatarios', { p: d });
  if (eu !== _mpConta || !$('#mp-n')) return;
  if (error || data?.status !== 'ok'){ el.textContent = 'Não foi possível contar os destinatários' + (error ? ': ' + error.message : '.'); return; }
  el.innerHTML = `<b>${data.total}</b> ${data.total === 1 ? 'pessoa recebe' : 'pessoas recebem'}.`
    + (data.sem_email ? ` Sem e-mail na ficha: ${esc((data.sem_email_nomes || []).join(', '))}.` : '');
}
async function mlProgSalvar(){
  const p = ML.prog, d = mlProgDestino(), quando = $('#mp-quando').value;
  const assunto = $('#mp-assunto').value.trim();
  if (!UI.erroNoCampo('mp-assunto', assunto ? '' : 'Informe o assunto.')) return;
  if (!UI.erroNoCampo('mp-quando', quando ? '' : 'Informe a data e a hora.')) return;
  if (!d.todos && !d.grupos.length && !d.registros.length) return toast('Escolha o destino.', true);
  const enviar_em = new Date(quando);
  if (!UI.erroNoCampo('mp-quando', enviar_em < new Date(Date.now() - 5 * 60000) ? 'A data já passou.' : '')) return;
  const item = { assunto, html:mlComData(p.html, enviar_em), texto:p.texto || '', remetente:p.remetente, remetente_nome:p.remetente_nome,
    enviar_em: enviar_em.toISOString(), roteiro_id:p.roteiro_id || null, ...d, ...(p.id ? { id:p.id } : {}) };
  $('#mp-ok').disabled = true;
  const { data, error } = await sb.rpc('email_programar', { p: item });
  if (error || data?.status !== 'ok'){
    $('#mp-ok').disabled = false;
    return toast(mlMotivo(data, error, 'Não foi possível programar'), true);
  }
  fechaModal();
  toast(p.id ? 'Envio reagendado.' : `Envio programado para ${fmtDT(enviar_em)}.`);
  ML.programados = null;
  if (location.hash === '#/admin/emails/programados') mlProgramados(); else location.hash = '#/admin/emails/programados';
}

/* ---------------- programados ---------------- */
const ML_STATUS = { programado:['aberto', 'Na fila'], enviando:['andamento2', 'Enviando'], enviado:['aprovado', 'Enviado'],
                    cancelado:['cancelado', 'Cancelado'], erro:['recusado', 'Falhou'] };
async function mlCarregarProgramados(){
  const { data, error } = await sb.from('email_programados')
    .select('id,assunto,remetente,remetente_nome,todos,grupos,registros,enviar_em,status,criado_por,criado_em,enviado_em,enviados,falhas,erro,roteiro_id')
    .order('enviar_em', { ascending:false }).limit(300);
  if (error) throw error;
  return (ML.programados = data || []);
}
function mlSemMigracao(el, e){
  el.innerHTML = UI.nota('erro', `<b>Os envios programados não carregaram.</b><p>${esc(e.message || '')}. Confira se a migração <code>db/v30_emails.sql</code> foi aplicada.</p>`);
}
function mlContarFila(){
  const n = document.querySelector('#sec-emails .n-secoes a[href="#/admin/emails/programados"]'); if (!n) return;
  const q = (ML.programados || []).filter(p => p.status === 'programado').length;
  n.innerHTML = `Programados${q ? ` <span class="n">${q}</span>` : ''}`;
}
async function mlProgramados(){
  const el = $('#ml-corpo-tela'); if (!el) return;
  el.innerHTML = UI.secao({ corpoHtml:UI.esqueleto(4) });
  try { await mlCarregarProgramados(); } catch(e){ return mlSemMigracao(el, e); }
  const lista = ML.programados;
  const fila = lista.filter(p => ['programado', 'enviando'].includes(p.status)).sort((a, b) => a.enviar_em.localeCompare(b.enviar_em));
  const hist = lista.filter(p => !['programado', 'enviando'].includes(p.status));
  mlContarFila();
  const quando = (p) => p.status === 'enviado' ? p.enviado_em || p.enviar_em : p.enviar_em;
  const tabela = (id, rotulo, linhas, vazio, conta) => UI.tabela({ id, rotulo, linhas, chave:p => p.id, lembrar:false, nomeDe:p => p.assunto, conta, abrir:p => mlVerProgramado(p.id), vazio,
    acoes:p => [{ texto:'Ver o e-mail', icone:'ver', fazer:() => mlVerProgramado(p.id) },
      ...(p.status === 'programado' ? [{ texto:'Reagendar', icone:'relogio', fazer:() => mlReagendar(p.id) }, '-', { texto:'Cancelar o envio', icone:'fechar', perigo:true, fazer:() => mlCancelar(p.id) }] : [])],
    colunas:[
      { chave:'email', nome:'E-mail', largura:'40%', valor:p => p.assunto, html:p => `<b>${esc(p.assunto)}</b><small>${esc(p.remetente_nome)}${p.criado_por ? `, programado por ${esc(p.criado_por)}` : ''}</small>` },
      { chave:'quando', nome:'Envio', valor:quando, html:p => `<time datetime="${esc(quando(p))}">${esc(fmtDT(quando(p)))}</time>` },
      { chave:'para', nome:'Destino', valor:mlDestinoTexto },
      { chave:'situacao', nome:'Situação', valor:p => (ML_STATUS[p.status] || [0, p.status])[1],
        html:p => UI.estado(...(ML_STATUS[p.status] || ['aberto', p.status])) + (['enviado', 'erro'].includes(p.status) ? `<small>${mlQtd(p.enviados || 0, 'enviado', 'enviados')}${p.falhas ? `, ${mlQtd(p.falhas, 'falha', 'falhas')}` : ''}</small>` : '')
          + (p.erro ? `<small class="ml-erro">${esc(p.erro)}</small>` : '') }] });
  el.innerHTML = UI.secao({ titulo:'Fila de envio', info:'A cada minuto, a fila envia o que venceu: avisos, agenda, declarações, e-mails programados e newsletters. Sem o agendamento do banco, ela anda a cada dois minutos com o portal aberto.',
      corpoHtml:`<div id="ml-fila">${UI.esqueleto(2)}</div>` })
    + UI.secao({ titulo:'Na fila', corpoHtml:tabela('ml-fila-t', 'E-mails na fila', fila, { texto:'Nenhum e-mail na fila.', acaoHtml:'<a class="btn ghost" href="#/admin/emails">Escrever e-mail</a>' }, ['e-mail', 'e-mails']) })
    + UI.secao({ id:'ml-historico', titulo:'Histórico', corpoHtml:tabela('ml-hist', 'E-mails enviados e cancelados', hist, { texto:'Nenhum envio.' }) });
  mlFilaSituacao();
}
/* ---------------- a fila de envio (32.0) ----------------
   O que fila_situacao() conta: se o agendamento do banco existe e se as
   passadas dele chegam à função, o que espera em cada fila e o último
   erro. Até a 32.0, a fila só andava quando alguém apertava o teste de
   e-mail; o recado aqui diz qual das duas coisas falta, quando falta. */
async function mlFilaSituacao(){
  const el = $('#ml-fila'); if (!el) return;
  const r = await sb.rpc('fila_situacao').then(x => x, e => ({ error: e }));
  if (r.error){
    el.innerHTML = /fila_situacao/.test(r.error.message || '')
      ? UI.nota('atencao', 'Falta aplicar a migração <code>db/v32_fila_e_notificacoes.sql</code>. Sem ela, a fila só anda com o teste de e-mail.')
      : UI.nota('erro', esc(r.error.message));
    return;
  }
  const d = r.data || {};
  if (d.status !== 'ok'){ el.innerHTML = ''; return; }
  const banco = [d.por_origem?.agendamento, d.por_origem?.evento].filter(Boolean).sort().pop();
  const emDia = banco && Date.now() - new Date(banco).getTime() < 10 * 60e3;
  const aviso = emDia
    ? UI.nota('ok', `Última passada do agendamento: ${esc(fmtQuando(banco))}.`)
    : !d.agendada
    ? UI.nota('atencao', `<b>Agendamento automático desligado.</b><p>A fila anda a cada dois minutos com o portal aberto, ou pelo botão desta seção. Para ligar: no Supabase, ative o Cron (Integrations) e o pg_net
        (Database, Extensions) e aplique de novo a migração 32.0.</p>`)
    : UI.nota('atencao', `<b>As passadas do agendamento não chegam à função${banco ? `; a última chegou ${esc(fmtQuando(banco))}` : ''}.</b>
        <p>Confira se a verificação de JWT da função está desligada: Edge Functions, notificar-email, Details, Enforce JWT verification. Enquanto isso, a fila anda com o portal aberto.</p>`);
  const pend = d.pendentes || {};
  const nomes = [['avisos', 'avisos do sino'], ['agenda', 'da agenda'], ['declaracoes', 'declarações'],
                 ['programados', 'programados vencidos'], ['selecao', 'do processo seletivo'],
                 ['patrimonio', 'do patrimônio'], ['nrodocs', 'do NRO Docs']];
  const erro = d.ultimo_erro?.resultado;
  el.innerHTML = `${aviso}
    <div class="ml-fila-n">${nomes.filter(([k]) => k in pend).map(([k, l]) => `<span><b>${Number(pend[k]) || 0}</b>${l}</span>`).join('')}</div>
    <p class="n-ajuda">Último processamento: ${d.ultima_inicio ? esc(fmtQuando(d.ultima_inicio)) : 'nenhuma'}${d.em_curso_desde ? ', em curso' : ''}.
      ${erro ? `Último erro, ${esc(fmtQuando(d.ultimo_erro.quando))}: ${esc(erro.detalhe || erro.push_detalhe || erro.status || '')}.` : ''}</p>
    <div class="n-acoes"><button type="button" class="btn ghost" id="ml-rodar" onclick="NRO.ocupado(this,mlRodarFila)">${UI.ic('enviar')}Processar a fila agora</button></div>`;
}
async function mlRodarFila(){
  const { data, error } = await sb.functions.invoke('notificar-email', { body: { origem: 'teste' } });
  if (error) toast('A função de envio não respondeu: ' + (error.message || 'erro'), true);
  else if (data?.status === 'ocupada') toast('Já havia uma passada em curso: ela envia o que estiver na fila.');
  else if (data?.status === 'ok' || data?.status === 'smtp_nao_configurado'){
    const partes = [['enviadas', 'aviso por e-mail', 'avisos por e-mail'], ['push', 'no aparelho'], ['agenda', 'da agenda'], ['documentos', 'declaração', 'declarações'],
                    ['programados', 'programado', 'programados'], ['ps', 'do processo seletivo'], ['patrimonio', 'do patrimônio'],
                    ['nrodocs', 'do NRO Docs'], ['labbio', 'do LABBIO'], ['newsletters', 'newsletter', 'newsletters'], ['confirmacoes', 'confirmação de inscrição', 'confirmações de inscrição']]
      .filter(([k]) => typeof data[k] === 'number' && data[k] > 0).map(([k, um, varios]) => mlQtd(data[k], um, varios || um));
    toast(data.status === 'smtp_nao_configurado' ? 'Falta configurar o e-mail: ' + (data.detalhe || '')
      : partes.length ? 'Fila processada: ' + partes.join(', ') + '.' : 'Fila processada: nada para enviar.');
  }
  else toast('A função respondeu ' + (data?.status || 'sem status') + (data?.detalhe ? ': ' + data.detalhe : '.'), true);
  mlProgramados();
}

async function mlLinhaCompleta(id){
  const { data, error } = await sb.from('email_programados').select('*').eq('id', id).maybeSingle();
  if (error || !data){ toast('Não foi possível abrir o e-mail' + (error ? ': ' + error.message : '.'), true); return null; }
  return data;
}
async function mlVerProgramado(id){
  const p = await mlLinhaCompleta(id); if (!p) return;
  abreModal(`<div class="n-tit"><h3>${esc(p.assunto)}</h3>${UI.info('A prévia usa o nome de quem está vendo no lugar do nome de cada pessoa.', 'Sobre a prévia')}</div>
    <p>${esc(p.remetente_nome)}, para ${esc(mlDestinoTexto(p))}, ${esc(fmtDT(p.enviar_em))}</p>
    <iframe class="ml-ver" title="E-mail programado"></iframe>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button></div>`, 'imenso');
  document.querySelector('#modal .ml-ver').srcdoc = mlPersonalizar(p.html, mlMeuNome());
}
async function mlReagendar(id){
  const p = await mlLinhaCompleta(id); if (!p) return;
  mlModalProgramar({ id:p.id, assunto:p.assunto, html:p.html, texto:p.texto, remetente:p.remetente, remetente_nome:p.remetente_nome,
    roteiro_id:p.roteiro_id, todos:p.todos, grupos:p.grupos || [], registros:p.registros || [], enviar_em:p.enviar_em });
}
async function mlCancelar(id){
  const p = (ML.programados || []).find(x => x.id === id);
  if (!await NRO.perguntar({ titulo:'Cancelar o envio?', texto:`${p?.assunto || 'O e-mail'} sai da fila e não é enviado.`, botao:'Cancelar o envio', cancelar:'Manter na fila', perigo:true })) return;
  const { data, error } = await sb.rpc('email_programado_cancelar', { p_id: id });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível cancelar'), true);
  toast('Envio cancelado.'); mlProgramados();
}

/* ============================================================
   PÍLULAS DE CONHECIMENTO
   Os roteiros prontos (email_roteiros): o texto, a área que assina e os
   grupos a quem interessa. "Programar série" põe os escolhidos na fila,
   um a cada quatro dias, sem cair em fim de semana.
   ============================================================ */
async function mlCarregarRoteiros(){
  const { data, error } = await sb.from('email_roteiros').select('*').order('ordem').order('codigo');
  if (error) throw error;
  return (ML.roteiros = data || []);
}
/* os grupos do roteiro são nomes; o envio precisa dos ids. Nome que não
   existe mais no catálogo vira aviso, não envio para a equipe toda. */
function mlGruposRoteiro(rt){
  const nomes = rt.grupos || [];
  const ids = nomes.map(n => grupoPorNome(n)?.id).filter(Boolean);
  const faltam = nomes.filter(n => !grupoPorNome(n));
  return { todos: !nomes.length, ids, faltam };
}
function mlParaRoteiro(rt){
  const g = mlGruposRoteiro(rt);
  if (g.todos) return 'Equipe toda';
  return (rt.grupos || []).map(n => grupoPorNome(n) ? esc(n) : `<s>${esc(n)}</s>`).join(', ');
}
function mlChipRemetente(k){
  const r = remetenteMl(k), th = THEMES_MAILER[r?.tema] || THEMES_MAILER.grafite;
  return `<span class="ml-rem" style="background:${th.band};color:${th.onBand}">${esc(r ? r.de : k)}</span>`;
}
/* o último envio e o próximo de cada roteiro, pelos programados */
function mlHistoricoRoteiro(id){
  const ps = (ML.programados || []).filter(p => p.roteiro_id === id);
  const prox = ps.filter(p => p.status === 'programado').sort((a, b) => a.enviar_em.localeCompare(b.enviar_em))[0];
  const ult = ps.filter(p => p.status === 'enviado').sort((a, b) => b.enviar_em.localeCompare(a.enviar_em))[0];
  return { prox, ult };
}
/* ---------------- as datas comemorativas (2.40.0) ----------------
   O roteiro com data_anual ('12-24') não entra na série: ele sai uma vez
   por ano, na data, na hora_anual, no fuso de quem programa. Já está
   tratado o ano em que há um envio dele (na fila, saindo ou enviado) a
   menos de vinte dias da data. */
const mlEhData = (rt) => !!rt?.data_anual;
function mlProximaData(rt, desde = new Date()){
  const [m, d] = String(rt.data_anual).split('-').map(Number);
  const [h, mi] = String(rt.hora_anual || '09:00').split(':').map(Number);
  const em = (a) => new Date(a, m - 1, d, h || 0, mi || 0, 0, 0);
  const q = em(desde.getFullYear());
  return q < desde ? em(desde.getFullYear() + 1) : q;
}
function mlEnvioDaData(rt, q){
  return (ML.programados || []).find(p => p.roteiro_id === rt.id && ['programado', 'enviando', 'enviado'].includes(p.status)
    && Math.abs(new Date(p.enviar_em) - q) < 20 * 864e5);
}
const mlDiasAte = (q) => Math.ceil((q - new Date()) / 864e5);
const mlDataCurta = (q) => q.toLocaleDateString('pt-BR', { weekday:'short', day:'2-digit', month:'2-digit' })
  + ' às ' + q.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });
/* as datas ativas que vêm nos próximos `dias` sem envio na fila */
const mlDatasPendentes = (dias = 30) => (ML.roteiros || []).filter(r => mlEhData(r) && r.ativo)
  .map(rt => ({ rt, q: mlProximaData(rt) })).filter(({ rt, q }) => mlDiasAte(q) <= dias && !mlEnvioDaData(rt, q));

function mlCartaoRoteiro(rt){
  const { prox, ult } = mlHistoricoRoteiro(rt.id), g = mlGruposRoteiro(rt), data = mlEhData(rt);
  const q = data ? mlProximaData(rt) : null, env = data ? mlEnvioDaData(rt, q) : null;
  const situacao = data
    ? `${env ? (env.status === 'enviado' ? 'Enviada' : 'Na fila') : 'Próxima'}: ${mlDataCurta(env ? new Date(env.enviar_em) : q)}${env || !rt.ativo ? '' : ', sem envio programado'}`
    : prox ? `Na fila: ${fmtDT(prox.enviar_em)}` : ult ? `Último envio: ${fmtDT(ult.enviado_em || ult.enviar_em)}` : 'Nenhum envio';
  return `<article class="ml-rot${rt.ativo ? '' : ' off'}" data-id="${rt.id}">
    <h3>${esc(data ? mlAnos(rt.titulo, q) : rt.titulo)}</h3>
    <p>${esc(data ? mlAnos(rt.assunto, q) : rt.assunto)}</p>
    <div class="ml-rot-cab">${mlChipRemetente(rt.remetente)}<span class="n-cod">${esc(rt.codigo)}</span>
      ${rt.ativo ? '' : `<span class="n-tag">${data ? 'Desativada' : 'Fora da série'}</span>`}</div>
    <p class="n-ajuda">Destino: ${mlParaRoteiro(rt)}</p>
    ${g.faltam.length ? `<p class="n-ajuda ml-atencao">Grupo inexistente: ${esc(g.faltam.join(', '))}</p>` : ''}
    <p class="n-ajuda">${esc(situacao)}</p>
    <div class="ml-rot-bts"><button type="button" class="btn ghost" onclick="mlVerRoteiro('${rt.id}')">Ver</button>
      <button type="button" class="btn ghost" onclick="mlProgramarRoteiro('${rt.id}')">Programar</button>
      <button type="button" class="n-bic" aria-label="Ações: ${esc(rt.codigo)}" onclick="mlMenuRoteiro(this,'${rt.id}')">${UI.ic('opcoes')}</button></div>
  </article>`;
}
function mlMenuRoteiro(bt, id){
  const rt = mlRoteiro(id); if (!rt) return;
  const [liga, desliga] = mlEhData(rt) ? ['Ativar a data', 'Desativar a data'] : ['Adicionar à série', 'Retirar da série'];
  NRO.menu(bt, [{ texto:'Editar', icone:'editar', fazer:() => mlEditarRoteiro(id) }, { texto:'Abrir para escrever', icone:'escrever', fazer:() => mlUsarRoteiro(id) },
    { texto:rt.ativo ? desliga : liga, icone:rt.ativo ? 'ocultar' : 'visto', fazer:() => mlAtivarRoteiro(id, !rt.ativo) }], { rotulo:`Ações: ${rt.codigo}` });
}
async function mlPilulas(){
  const el = $('#ml-corpo-tela'); if (!el) return;
  el.innerHTML = UI.secao({ corpoHtml:UI.esqueleto(4) });
  try { await Promise.all([mlCarregarRoteiros(), mlCarregarProgramados()]); } catch(e){ return mlSemMigracao(el, e); }
  const serie = ML.roteiros.filter(r => !mlEhData(r)), datas = ML.roteiros.filter(mlEhData);
  const ativos = serie.filter(r => r.ativo), perto = mlDatasPendentes(30);
  datas.sort((a, b) => mlProximaData(a) - mlProximaData(b));
  el.innerHTML = `
    ${perto.length ? `<div class="ml-datas-aviso">${UI.nota('atencao', `<b>${perto.length === 1 ? 'Uma data comemorativa sem envio programado' : `${perto.length} datas comemorativas sem envio programado`}</b>
      <p>${perto.map(({ rt, q }) => `${esc(mlAnos(rt.titulo, q))}, ${esc(mlDataCurta(q))}`).join('; ')}.</p>
      <div class="n-acoes"><button type="button" class="btn ghost" onclick="mlModalDatas()">Programar as datas</button></div>`)}</div>` : ''}
    ${UI.secao({ titulo:'Série', info:'Cada pílula vai para os grupos indicados nela; sem grupo, para a equipe toda. A série pula os fins de semana e não repete o que já está na fila.',
      acaoHtml:`<span class="ml-bts"><button type="button" class="btn ghost" onclick="mlEditarRoteiro()">${UI.ic('mais')}Nova pílula</button>
        <button type="button" class="btn solid" onclick="mlModalSerie()" ${ativos.length ? '' : 'disabled'}>Programar série</button></span>`,
      corpoHtml:serie.length ? `<div class="ml-rots">${serie.map(mlCartaoRoteiro).join('')}</div>` : UI.vazio({ texto:'Nenhuma pílula.' }) })}
    ${UI.secao({ titulo:'Datas comemorativas', info:'Saem uma vez por ano, na data, fora da série. Data ativa a menos de 30 dias sem envio programado aparece em aviso no topo desta tela.',
      acaoHtml:`<span class="ml-bts"><button type="button" class="btn ghost" onclick="mlEditarRoteiro(null,true)">${UI.ic('mais')}Nova data</button>
        <button type="button" class="btn ghost" onclick="mlModalDatas()" ${datas.some(r => r.ativo) ? '' : 'disabled'}>Programar as datas do ano</button></span>`,
      corpoHtml:datas.length ? `<div class="ml-rots">${datas.map(mlCartaoRoteiro).join('')}</div>` : UI.vazio({ texto:'Nenhuma data comemorativa.' }) })}`;
}
/* as datas ativas dos próximos doze meses, cada uma no seu dia e hora;
   as que já têm envio vêm desmarcadas */
function mlModalDatas(){
  const itens = (ML.roteiros || []).filter(r => mlEhData(r) && r.ativo).map(rt => ({ rt, q: mlProximaData(rt) })).sort((a, b) => a.q - b.q);
  ML.datas = itens;
  abreModal(`<div class="n-tit"><h3>Programar as datas do ano</h3>${UI.info('Cada data sai no dia e na hora dela, para os grupos indicados e com o remetente da área.', 'Sobre as datas')}</div>
    <div class="ml-lista ml-escolhe alta" role="group" aria-label="Datas">${itens.map(({ rt, q }, i) => { const env = mlEnvioDaData(rt, q), g = mlGruposRoteiro(rt), fora = !g.todos && !g.ids.length;
      return `<label class="check${fora ? ' ml-fora' : ''}"><input type="checkbox" class="dt-rt" value="${i}" ${env || fora ? '' : 'checked'} ${fora ? 'disabled' : ''} onchange="mlDatasContar()">
        <span><b>${esc(mlAnos(rt.assunto, q))}</b>${env ? ` <span class="n-tag">${env.status === 'enviado' ? 'Enviado' : 'Na fila'}</span>` : ''}
          <small>${esc(mlDataCurta(q))}, por ${esc(remetenteMl(rt.remetente)?.de || rt.remetente)}, para ${fora ? 'grupo inexistente: fica de fora' : mlParaRoteiro(rt)}</small></span></label>`; }).join('')}</div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="dt-ok" onclick="mlDatasSalvar()">Programar</button></div>`, 'largo', true);
  mlFoco('.dt-rt:not(:disabled)'); mlDatasContar();
}
function mlDatasContar(){
  const n = document.querySelectorAll('.dt-rt:checked').length, ok = $('#dt-ok'); if (!ok) return;
  ok.disabled = !n; ok.textContent = `Programar ${mlQtd(n, 'e-mail', 'e-mails')}`;
}
async function mlDatasSalvar(){
  const itens = [...document.querySelectorAll('.dt-rt:checked')].map(i => ML.datas[+i.value]).filter(Boolean);
  if (!itens.length) return toast('Marque ao menos uma data.', true);
  const p = { itens: itens.map(({ rt, q }) => { const g = mlGruposRoteiro(rt);
    return { ...mlMontarRoteiro(rt, q), enviar_em: q.toISOString(), todos: g.todos, grupos: g.ids, registros: [] }; }) };
  $('#dt-ok').disabled = true;
  const { data, error } = await sb.rpc('email_programar', { p });
  if (error || data?.status !== 'ok'){ $('#dt-ok').disabled = false; return toast(mlMotivo(data, error, 'Não foi possível programar as datas'), true); }
  fechaModal();
  toast(`${mlQtd(itens.length, 'data', 'datas')} na fila: ${itens.map(({ rt, q }) => `${mlAnos(rt.titulo, q)} em ${fmtDT(q)}`).join('; ')}.`);
  ML.programados = null; location.hash = '#/admin/emails/programados';
}
const mlRoteiro = (id) => (ML.roteiros || []).find(r => r.id === id);
/* o e-mail pronto de um roteiro: HTML, texto e remetente */
function mlMontarRoteiro(rt, quando){
  const r = mlDoRoteiro(rt, quando), cfg = mlCfg(r), rem = remetenteMl(rt.remetente);
  return { assunto: r.assunto, html: mlComData(construirMailerHTML(cfg), quando), texto: mlTexto(cfg),
           remetente: rt.remetente, remetente_nome: nomeDeEnvio(rem ? rem.de : 'NeuroDynamics'), roteiro_id: rt.id };
}
const mlQuandoRoteiro = (rt) => mlEhData(rt) ? mlProximaData(rt) : undefined;
function mlVerRoteiro(id){
  const rt = mlRoteiro(id); if (!rt) return;
  const m = mlMontarRoteiro(rt, mlQuandoRoteiro(rt));
  abreModal(`<h3>${esc(m.assunto)}</h3>
    <p>${esc(m.remetente_nome)}, para ${mlParaRoteiro(rt)}</p>
    <iframe class="ml-ver" title="Pílula"></iframe>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button>
      <button type="button" class="btn ghost" onclick="fechaModal();mlUsarRoteiro('${rt.id}')">Abrir para escrever</button>
      <button type="button" class="btn solid" onclick="mlProgramarRoteiro('${rt.id}')">Programar</button></div>`, 'imenso');
  document.querySelector('#modal .ml-ver').srcdoc = mlPersonalizar(m.html, mlMeuNome());
}
function mlUsarRoteiro(id){
  const rt = mlRoteiro(id); if (!rt) return;
  ML.rascunho = mlDoRoteiro(rt, mlQuandoRoteiro(rt));
  location.hash = '#/admin/emails';
}
function mlProgramarRoteiro(id){
  const rt = mlRoteiro(id); if (!rt) return;
  const g = mlGruposRoteiro(rt);
  if (!g.todos && !g.ids.length) return toast(`Grupos inexistentes: ${g.faltam.join(', ')}. Edite a pílula.`, true);
  const q = mlQuandoRoteiro(rt);
  mlModalProgramar({ ...mlMontarRoteiro(rt, q), todos: g.todos, grupos: g.ids, ...(q ? { enviar_em: q.toISOString() } : {}) });
}
async function mlAtivarRoteiro(id, ativo){
  const { data, error } = await sb.from('email_roteiros').update({ ativo, atualizado_em: new Date().toISOString(), atualizado_por: mlMeuNome() || null })
    .eq('id', id).select();
  if (error || (Array.isArray(data) && !data.length)) return toast('Não foi possível salvar' + (error ? ': ' + error.message : '.'), true);
  toast(mlEhData(mlRoteiro(id)) ? (ativo ? 'Data ativada.' : 'Data desativada.')
    : ativo ? 'Pílula adicionada à série.' : 'Pílula retirada da série.'); mlPilulas();
}

/* ---------------- editar uma pílula ---------------- */
function mlEditarRoteiro(id, data){
  const rt = id ? mlRoteiro(id) : null;
  const pre = data ? 'FES-' : 'PIL-', doTipo = (ML.roteiros || []).filter(r => String(r.codigo).startsWith(pre));
  const prox = pre + String(doTipo.reduce((m, r) => Math.max(m, +(String(r.codigo).match(/\d+/)?.[0] || 0)), 0) + 1).padStart(2, '0');
  const ultimo = (ML.roteiros || []).filter(r => !!r.data_anual === !!data).at(-1);
  const v = rt || { codigo:prox, remetente: data ? 'leadership' : 'pessoal', grupos:[], assunto:'', preheader:'', titulo:'',
    corpo:'Olá, {{primeiro_nome}}.\n\n', cta_rotulo:'', cta_link:'', ordem:(ultimo?.ordem || (data ? 890 : 0)) + 10, ativo:true,
    data_anual: data ? '' : null, hora_anual:'09:00' };
  const ehData = rt ? mlEhData(rt) : !!data;
  const gs = [...(state.grupos || [])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const soltos = (v.grupos || []).filter(n => !grupoPorNome(n));
  const C = (id, rotulo, valor, o = {}) => UI.campo({ id, rotulo, valor, ...o });
  abreModal(`<h3>${rt ? (ehData ? 'Editar data comemorativa' : 'Editar pílula') : ehData ? 'Nova data comemorativa' : 'Nova pílula'}</h3>
    <div class="form-grid ml-form-topo">${C('rt-cod', 'Código', v.codigo)}
      ${C('rt-rem', 'Remetente', v.remetente, { opcoes:REMETENTES_MAILER.map(x => [x.k, x.t]) })}</div>
    ${C('rt-assunto', 'Assunto', v.assunto)}
    ${C('rt-pre', 'Resumo na caixa de entrada', v.preheader, { opcional:true })}
    ${C('rt-tit', 'Título do corpo', v.titulo)}
    <div class="form-grid">${C('rt-data', 'Data anual', v.data_anual, { opcional:!ehData, exemplo:'MM-DD, como 12-24', info:'Com data, o e-mail sai uma vez por ano, fora da série. Em branco, é uma pílula da série.', extra:{ inputmode:'numeric', maxlength:5 } })}
      ${C('rt-hora', 'Hora do envio na data', String(v.hora_anual || '09:00').slice(0, 5), { tipo:'time' })}</div>
    ${C('rt-corpo', 'Texto', v.corpo, { linhas:9, info:'Uma linha em branco separa os parágrafos. {{primeiro_nome}} vira o nome de quem recebe; {{ano}} e {{ano_seguinte}}, o ano da data do envio.' })}
    <div class="form-grid">${C('rt-cta', 'Botão', v.cta_rotulo, { opcional:true, exemplo:'Abrir a agenda' })}
      ${C('rt-link', 'Link do botão', v.cta_link, { exemplo:'#/agenda ou https://…' })}</div>
    <div class="fld"><div class="n-tit"><span class="n-rot">Destino</span>${UI.info('Sem grupo marcado, vai para a equipe toda. Um grupo inclui os grupos abaixo dele.', 'Sobre o destino')}</div>
      <div class="ml-lista ml-escolhe" role="group" aria-label="Destino">${gs.map(g => `<label class="check"><input type="checkbox" class="rt-gp" value="${esc(g.nome)}" ${(v.grupos || []).includes(g.nome) ? 'checked' : ''}> ${esc(g.nome)}</label>`).join('')}
        ${soltos.map(n => `<label class="check"><input type="checkbox" class="rt-gp" value="${esc(n)}" checked> <span><s>${esc(n)}</s> <small>grupo inexistente</small></span></label>`).join('')}</div></div>
    <div class="form-grid">${C('rt-ordem', 'Ordem na série', v.ordem, { tipo:'number', extra:{ step:10 } })}
      <div class="fld"><label class="check ml-chk"><input type="checkbox" id="rt-ativo" ${v.ativo ? 'checked' : ''}> ${ehData ? 'Ativa' : 'Na série'}</label></div></div>
    <div class="n-acoes">
      ${rt ? `<button type="button" class="btn perigo" onclick="mlApagarRoteiro('${rt.id}')">Excluir</button>` : ''}
      <button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" onclick="NRO.ocupado(this,()=>mlSalvarRoteiro('${rt ? rt.id : ''}'))">Salvar</button></div>`, 'largo', true);
}
async function mlSalvarRoteiro(id){
  const v = (s) => $(s).value.trim(), falta = (c, texto) => UI.erroNoCampo(c, texto);
  document.querySelectorAll('#modal [aria-invalid]').forEach(c => UI.erroNoCampo(c.id, '', false));
  const dados = { codigo:v('#rt-cod'), remetente:$('#rt-rem').value, assunto:v('#rt-assunto'), preheader:v('#rt-pre') || null,
    titulo:v('#rt-tit'), corpo:$('#rt-corpo').value.trim(), cta_rotulo:v('#rt-cta') || null, cta_link:v('#rt-link') || null,
    grupos:[...document.querySelectorAll('.rt-gp:checked')].map(i => i.value), ordem:+$('#rt-ordem').value || 100,
    ativo:$('#rt-ativo').checked, atualizado_em:new Date().toISOString(), atualizado_por:mlMeuNome() || null };
  /* a data anual (2.40.0): só vai ao banco quando há data, ou para apagar a que havia */
  const dataAnual = v('#rt-data'), antes = id ? mlRoteiro(id) : null;
  if (dataAnual){
    const [m, d] = dataAnual.split('-').map(Number);
    if (!/^\d{2}-\d{2}$/.test(dataAnual) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= new Date(2024, m, 0).getDate()))
      return falta('rt-data', 'Use mês e dia no formato MM-DD, como 12-24.');
    Object.assign(dados, { data_anual: dataAnual, hora_anual: $('#rt-hora').value || '09:00' });
  } else if (antes?.data_anual) dados.data_anual = null;
  for (const [c, k, texto] of [['rt-cod', 'codigo', 'Informe o código.'], ['rt-assunto', 'assunto', 'Informe o assunto.'], ['rt-tit', 'titulo', 'Informe o título do corpo.'], ['rt-corpo', 'corpo', 'Escreva o texto.']])
    if (!dados[k]) return falta(c, texto);
  if (dados.cta_link && !/^(https?:\/\/|#\/)/i.test(dados.cta_link)) return falta('rt-link', 'Use um endereço que comece com https:// ou #/.');
  if (dados.cta_link && !dados.cta_rotulo) return falta('rt-cta', 'Informe o texto do botão.');
  const q = id ? sb.from('email_roteiros').update(dados).eq('id', id) : sb.from('email_roteiros').insert(dados);
  const { data, error } = await q.select();
  if (error || (Array.isArray(data) && !data.length))
    return toast('Não foi possível salvar' + (error ? (/duplicate|unique/i.test(error.message) ? ': já existe uma pílula com esse código.' : ': ' + error.message) : '.'), true);
  fechaModal(); toast(dados.data_anual ? 'Data comemorativa salva.' : 'Pílula salva.'); mlPilulas();
}
async function mlApagarRoteiro(id){
  const rt = mlRoteiro(id);
  if (!await NRO.perguntar({ titulo:`Excluir ${rt?.codigo || 'a pílula'}?`, texto:'Os envios já feitos continuam no histórico.', botao:'Excluir', perigo:true })) return;
  const { error } = await sb.from('email_roteiros').delete().eq('id', id);
  if (error) return toast('Não foi possível excluir: ' + error.message, true);
  fechaModal(); toast(mlEhData(rt) ? 'Data excluída.' : 'Pílula excluída.'); mlPilulas();
}

/* ---------------- a série ----------------
   Os roteiros escolhidos, na ordem, a partir de uma data, com o
   intervalo pedido. Sábado e domingo passam para segunda; o seguinte
   conta a partir do dia em que o anterior saiu. */
function mlDatasSerie(inicioISO, hora, intervalo, n, pularFds){
  const [h, mi] = String(hora || '09:00').split(':').map(Number);
  const [a, m, d] = inicioISO.split('-').map(Number);
  let dia = new Date(a, m - 1, d, h || 0, mi || 0, 0, 0);
  const out = [];
  for (let i = 0; i < n; i++){
    if (pularFds) while (dia.getDay() === 0 || dia.getDay() === 6) dia.setDate(dia.getDate() + 1);
    out.push(new Date(dia));
    dia.setDate(dia.getDate() + intervalo);
  }
  return out;
}
function mlModalSerie(){
  const rts = (ML.roteiros || []).filter(r => r.ativo && !mlEhData(r));
  const naFila = new Set((ML.programados || []).filter(p => p.status === 'programado').map(p => p.roteiro_id));
  const amanha = new Date(); amanha.setDate(amanha.getDate() + 1);
  abreModal(`<div class="n-tit"><h3>Programar série</h3>${UI.info('As pílulas marcadas saem na ordem, uma a cada intervalo, para os grupos indicados em cada uma.', 'Sobre a série')}</div>
    <div class="ml-serie-cfg ml-form-topo">
      ${UI.campo({ id:'se-ini', rotulo:'Início', tipo:'date', valor:isoDia(amanha), extra:{ onchange:'mlSeriePrevia()' } })}
      ${UI.campo({ id:'se-hora', rotulo:'Hora', tipo:'time', valor:'09:00', extra:{ onchange:'mlSeriePrevia()' } })}
      ${UI.campo({ id:'se-int', rotulo:'Intervalo em dias', tipo:'number', valor:4, extra:{ min:1, max:30, oninput:'mlSeriePrevia()' } })}
      <div class="fld"><label class="check ml-chk"><input type="checkbox" id="se-fds" checked onchange="mlSeriePrevia()"> Pular fim de semana</label></div>
    </div>
    <div class="fld"><span class="n-rot">Pílulas</span>
      <div class="ml-lista ml-escolhe" role="group" aria-label="Pílulas">${rts.map(rt => `<label class="check"><input type="checkbox" class="se-rt" value="${rt.id}"
        ${naFila.has(rt.id) ? '' : 'checked'} onchange="mlSeriePrevia()"> <span><span class="n-cod">${esc(rt.codigo)}</span> ${esc(rt.titulo)}${naFila.has(rt.id) ? ' <span class="n-tag">Na fila</span>' : ''}</span></label>`).join('')}</div></div>
    <div id="se-prev"></div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="se-ok" onclick="mlSerieSalvar()">Programar</button></div>`, 'largo', true);
  mlFoco('#se-ini'); mlSeriePrevia();
}
function mlSerieItens(){
  const ids = [...document.querySelectorAll('.se-rt:checked')].map(i => i.value);
  const rts = (ML.roteiros || []).filter(r => ids.includes(r.id));
  const intervalo = Math.max(1, Math.min(30, +$('#se-int').value || 4));
  const datas = mlDatasSerie($('#se-ini').value || hojeISO(), $('#se-hora').value, intervalo, rts.length, $('#se-fds').checked);
  return rts.map((rt, i) => ({ rt, quando: datas[i], g: mlGruposRoteiro(rt) }));
}
function mlSeriePrevia(){
  const el = $('#se-prev'); if (!el) return;
  const itens = mlSerieItens(), fora = itens.filter(x => !x.g.todos && !x.g.ids.length);
  const ok = $('#se-ok');
  if (ok){ ok.disabled = !(itens.length - fora.length); ok.textContent = `Programar ${mlQtd(itens.length - fora.length, 'e-mail', 'e-mails')}`; }
  const semGrupo = (x) => !x.g.todos && !x.g.ids.length;
  el.innerHTML = itens.length ? UI.tabela({ id:'ml-serie', rotulo:'Envios da série', linhas:itens, chave:x => x.rt.id, lembrar:false, apagada:semGrupo, porVez:100, colunas:[
      { chave:'pilula', nome:'Pílula', ordena:false, largura:'40%', valor:x => x.rt.titulo },
      { chave:'quando', nome:'Envio', ordena:false, largura:'112px', valor:x => x.quando.toLocaleDateString('pt-BR', { weekday:'short', day:'2-digit', month:'2-digit' }) },
      { chave:'assina', nome:'Remetente', ordena:false, valor:x => x.rt.remetente, html:x => mlChipRemetente(x.rt.remetente) },
      { chave:'para', nome:'Destino', ordena:false, valor:x => x.rt.grupos, html:x => semGrupo(x) ? '<span class="ml-atencao">Grupo inexistente: fica de fora</span>' : mlParaRoteiro(x.rt) }] })
    : UI.vazio({ texto:'Nenhuma pílula marcada.' });
}
async function mlSerieSalvar(){
  const itens = mlSerieItens().filter(x => x.g.todos || x.g.ids.length);
  if (!itens.length) return toast('Nenhuma pílula para programar.', true);
  if (!UI.erroNoCampo('se-ini', itens[0].quando < new Date(Date.now() - 5 * 60000) ? 'A primeira data já passou.' : '')) return;
  const p = { itens: itens.map(({ rt, quando, g }) => ({ ...mlMontarRoteiro(rt), enviar_em: quando.toISOString(),
    todos: g.todos, grupos: g.ids, registros: [] })) };
  $('#se-ok').disabled = true;
  const { data, error } = await sb.rpc('email_programar', { p });
  if (error || data?.status !== 'ok'){ $('#se-ok').disabled = false; return toast(mlMotivo(data, error, 'Não foi possível programar a série'), true); }
  fechaModal();
  toast(`${mlQtd(itens.length, 'pílula', 'pílulas')} na fila, de ${fmtDT(itens[0].quando)} a ${fmtDT(itens.at(-1).quando)}.`);
  ML.programados = null; location.hash = '#/admin/emails/programados';
}
