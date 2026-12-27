/* ============================================================
   MÓDULO · FOTOS — o banco de imagens da marca (2.24.0; 2.26.0)
   O banco de imagens mora no Studio: a avaliação, uma foto de cada
   vez dentro de uma peça da marca. As aprovadas são
   a galeria da Marca, e o criador pede fotos daqui (fotoEscolher,
   fotoDoBanco). Quem chama passa o cabeçalho da própria tela, para
   este módulo não depender de outro.

   Rotas (anunciadas por mod-studio e mod-marca):
     #/studio/banco              a avaliação: uma foto de cada vez, numa peça da NRO
     #/marca/fotos               a galeria (as aprovadas), com busca por texto e por tag
   (#/studio/curadoria e #/studio/banco/rejeitadas, de antes, levam ao banco de imagens.)

   Uma decisão basta, sem votação (db/2.26.0_banco_de_imagens.sql): o
   admin põe fotos novas (busca nos bancos ou por link) e elas vão
   para a avaliação; quem gere o Studio aprova (a foto entra no banco,
   com a peça e a paleta em que foi vista) ou rejeita. A rejeitada sai de
   vista: o Studio não tem tela de rejeitadas. Quem só entra
   no Studio vê a avaliação, sem decidir. O banco também se lê sem
   conta, por fotos_banco_publico: é por ali que o Claude busca fotos
   para peças, wallpapers e banners.

   O endereço da imagem: com a chave do Unsplash (ou do Pexels) em
   Studio › Configurações, a página pergunta à API do banco e guarda o
   endereço (foto_imagem_definir). É ele que o canvas do criador aceita.

   Precisa das migrações db/2.24.0_fotos.sql, db/2.25.0_fotos_sem_votacao.sql
   e db/2.26.0_banco_de_imagens.sql.
   Depende da casca para: sb, $, esc, norm, state, toast, abreModal,
   fechaModal, motivoRPC, copiar, fmtD, podeStudio, podeAprovarStudio,
   souAdmin; e da biblioteca (UI, NRO). O CSS é o css/fotos.css.
   ============================================================ */

const fotosM = { temas:null, lista:[], fila:[], filtroTemas:[], enq:'feed', pal:'cortex',
  hist:[], pulei:[], ocupado:false, galeria:null, gq:'', gtags:[], gtema:'', imgs:{},
  busca:{ banco:'u', q:'', res:[], marcadas:new Set(), pagina:1 }, escolher:null, cab:null };

const FT_FAMS = [['cortex','Cortex'], ['ion','Ion'], ['neuron','Neuron'], ['glia','Glia'], ['retina','Retina'], ['nexo','Nexo'],
  ['dendrito','Dendrito'], ['lumen','Lúmen'], ['ritmo','Ritmo'], ['impulso','Impulso'], ['plexo','Plexo'], ['iris','Íris']];
const FT_FAM_NOME = Object.fromEntries(FT_FAMS);
const FT_ENQ = [['feed','Feed 4:5', 4 / 5], ['story','Story 9:16', 9 / 16], ['banda','Banda 1:1', 1], ['site','Site 4:5', 4 / 5]];
const FT_BANCO = { unsplash:'Unsplash', pexels:'Pexels', link:'link' };
const FT_COLS = 'id,banco,banco_id,pagina,imagem,descricao,tema,tags,autor,licenca,busca,origem,status,votos_sim,votos_nao,votos_talvez,enquadramento,paleta,decidida_em';

/* ---------------- dados comuns ---------------- */
async function ftTemas(){
  if (fotosM.temas) return fotosM.temas;
  const { data, error } = await sb.from('foto_temas').select('chave,nome,familia,titulo,sub,termos,ordem').order('ordem');
  if (error) throw error;
  fotosM.temas = data || [];
  return fotosM.temas;
}
const ftTema = k => (fotosM.temas || []).find(t => t.chave === k) || { chave:k || '', nome:'Sem tema', familia:'cortex', titulo:'Sistemas inteligentes para a saúde humana.', sub:'', termos:[] };
const ftFam = f => fotosM.pal === 'auto' ? (ftTema(f.tema).familia || 'cortex') : fotosM.pal;
const ftCurador = () => podeStudio();
const ftGestor = () => podeAprovarStudio();
const ftAdmin = () => souAdmin();
const ftChave = b => b === 'pexels' ? state.studioCfg?.pexels_chave : b === 'unsplash' ? state.studioCfg?.unsplash_chave : null;

/* ---------------- o endereço da imagem ---------------- */
function ftComLargura(url, w){
  try {
    const u = new URL(url);
    if (u.hostname === 'images.unsplash.com'){ u.searchParams.set('auto', 'format'); u.searchParams.set('fit', 'max'); u.searchParams.set('q', '80'); u.searchParams.set('w', String(w)); }
    else if (u.hostname === 'images.pexels.com'){ u.searchParams.set('auto', 'compress'); u.searchParams.set('cs', 'tinysrgb'); u.searchParams.set('w', String(w)); }
    return u.toString();
  } catch(e){ return url; }
}
function ftImgUrl(f, w = 1080){
  const im = fotosM.imgs[f.id]?.url || f.imagem;
  if (im) return ftComLargura(im, w);
  if (f.banco === 'unsplash') return `https://unsplash.com/photos/${encodeURIComponent(f.banco_id)}/download?w=${w}`;
  if (f.banco === 'pexels') return `https://images.pexels.com/photos/${encodeURIComponent(f.banco_id)}/pexels-photo-${encodeURIComponent(f.banco_id)}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;
  return f.banco_id;
}
const ftPagina = f => f.pagina || (f.banco === 'unsplash' ? `https://unsplash.com/photos/${encodeURIComponent(f.banco_id)}`
  : f.banco === 'pexels' ? `https://www.pexels.com/photo/${encodeURIComponent(f.banco_id)}/` : f.imagem || f.banco_id);

/* pergunta à API do banco pelo endereço da imagem e guarda no banco de imagens */
async function ftResolver(f){
  if (f.imagem) return true;
  if (!await ftResolverSemSalvar(f)) return false;
  sb.rpc('foto_imagem_definir', { p_foto:f.id, p_imagem:f.imagem, p_autor:f.autor || null }).then(() => {}, () => {});
  return true;
}
/* a miniatura que não carregou: com a chave, pergunta à API pelo endereço */
async function ftImgFalhou(img, id){
  if (img.dataset.tentou) return; img.dataset.tentou = '1';
  const f = [...(fotosM.lista || []), ...(fotosM.galeria || [])].find(x => x.id === id);
  if (f && await ftResolver(f)) img.src = ftComLargura(f.imagem, 480);
}
/* carrega a prévia da avaliação; se falhar e houver chave, tenta pela API */
function ftCarrega(f){
  const st = fotosM.imgs[f.id];
  if (st?.p) return st.p;
  const s = fotosM.imgs[f.id] = { s:'carregando', url:null };
  s.p = new Promise(ok => {
    const tenta = (url, ultima) => {
      const i = new Image(); i.decoding = 'async';
      i.onload = () => { s.s = 'ok'; s.url = url; ok(true); };
      i.onerror = async () => {
        if (!ultima && await ftResolver(f)) tenta(ftComLargura(f.imagem, 1080), true);
        else { s.s = 'falhou'; ok(false); }
      };
      i.src = url;
    };
    tenta(ftImgUrl(f, 1080), false);
  });
  return s.p;
}
/* o erro de uma função do banco de imagens; sem a 2.26.0, diz qual migração falta */
function ftMotivo(data, error, base){
  if (error && /foto_decidir|fotos_decidir|could not find|schema cache/i.test(error.message || ''))
    return base + ': falta aplicar a migração db/2.26.0_banco_de_imagens.sql (depois da 2.25.0).';
  return motivoRPC(data, error, base);
}

/* ---------------- as peças de prova ----------------
   Tudo chapado: foto retangular ou com raio de 18px, sem filtro; cada
   superfície numa família. Medidas em cqw, frações da largura da peça. */
function ftArte(f, enq, fam){
  const T = ftTema(f.tema), st = fotosM.imgs[f.id];
  const url = st?.url || ftImgUrl(f, 1080);
  const foto = `<div class="ft-moldura"><img class="ft-foto${st?.s === 'ok' ? ' ok' : ''}" src="${esc(url)}" alt="${esc(f.descricao)}" draggable="false"></div>`;
  const logo = '<span class="ft-logo" role="img" aria-label="NeuroDynamics"></span>';
  const eb = `<span class="ft-eb"><i></i>${esc(T.nome)}</span>`;
  const pe = '<div class="ft-pe"><span>LABBIO, UFMG</span><span>neurodynamics.dev</span></div>';
  const c = `ft-arte ft-${enq} f-${fam}`;
  if (enq === 'feed') return `<div class="${c}">${foto}<div class="ft-faixa"><div class="ft-topo">${logo}${eb}</div><h2>${esc(T.titulo)}</h2>${pe}</div></div>`;
  if (enq === 'story') return `<div class="${c}"><div class="ft-grade"></div><div class="ft-topo">${logo}<span class="ft-data">2026</span></div>${foto}
    <div class="ft-texto">${eb}<h2>${esc(T.titulo)}</h2><p>${esc(T.sub)}</p></div><span class="ft-cta">Conheça o trabalho</span></div>`;
  if (enq === 'banda') return `<div class="${c}">${foto}<div class="ft-faixab"><span class="ft-icone"></span><div class="ft-topo">${eb}${logo}</div><h2>${esc(T.titulo)}</h2></div></div>`;
  return `<div class="${c}"><div class="ft-grade"></div><div class="ft-topo">${logo}<span class="ft-menu" aria-hidden="true"><i></i><i></i><i></i></span></div>
    <div class="ft-cartao-site">${foto}<div class="ft-corpo"><span class="ft-tag"><i></i>${esc(T.nome)}</span><h2>${esc(T.titulo)}</h2><p>${esc(T.sub)}</p><span class="ft-link">Ver projeto</span></div></div></div>`;
}

/* ============================================================
   O BANCO DE IMAGENS (Studio)
   A avaliação mostra uma foto de cada vez, dentro de uma peça da NRO:
   aprovar põe no banco, rejeitar tira a foto de vista, pular deixa
   para depois. Uma decisão basta.
   ============================================================ */
async function fotoBancoImagens(cab){
  fotosM.cab = cab;
  $('#main').innerHTML = ftCab() + UI.secao({ corpoHtml:UI.esqueleto(5) });
  try { await ftTemas(); await ftCurCarrega(); }
  catch(e){ return ftSemBanco(e); }
  ftCurDesenha();
}
const ftCurDesenha = () => ftAvDesenha();
function ftCab(){
  const acoes = ftAdmin() ? [`<button type="button" class="btn ghost" onclick="ftModalBusca()">${UI.ic('buscar')}Buscar nos bancos</button>`,
    `<button type="button" class="btn ghost" onclick="ftModalLinks()">${UI.ic('link')}Adicionar por link</button>`] : [];
  return fotosM.cab({ acoes, info: ftGestor() ? 'No teclado: seta para a direita aprova, para a esquerda rejeita, para cima pula. Z desfaz e E troca a peça.' : '',
    guiaHtml:`<span id="ft-resto" role="status">${ftResto()}</span>` });
}
const ftResto = () => { const n = fotosM.fila.length; return `${n} ${n === 1 ? 'foto' : 'fotos'} para avaliar${fotosM.filtroTemas.length ? ' nestes temas' : ''}.`; };
function ftSemBanco(e){
  $('#main').innerHTML = ftCab() + UI.nota('erro', `<b>O banco de imagens não abriu.</b><p>${esc(e?.message || '')}</p>
    <p>Confira se as migrações <code>db/2.24.0_fotos.sql</code>, <code>db/2.25.0_fotos_sem_votacao.sql</code> e <code>db/2.26.0_banco_de_imagens.sql</code> foram aplicadas.</p>`);
}
async function ftCurCarrega(){
  const { data, error } = await sb.from('fotos').select(FT_COLS).eq('status', 'fila').order('criado_em', { ascending:false });
  if (error) throw error;
  /* a seleção da equipe e o que o admin acabou de pôr vêm antes das sugestões por tema */
  const peso = f => f.origem === 'equipe' ? 0 : ['link', 'busca'].includes(f.origem) ? 1 : 2;
  fotosM.lista = (data || []).map((f, i) => [f, i]).sort((x, y) => peso(x[0]) - peso(y[0]) || x[1] - y[1]).map(x => x[0]);
  ftMontaFila();
}
/* a fila da avaliação: a lista no filtro de temas, com as puladas no fim */
function ftMontaFila(){
  const l = fotosM.lista.filter(f => !fotosM.filtroTemas.length || fotosM.filtroTemas.includes(f.tema));
  fotosM.fila = l.filter(f => !fotosM.pulei.includes(f.id)).concat(l.filter(f => fotosM.pulei.includes(f.id)));
}

/* ---------------- a avaliação: uma foto de cada vez ---------------- */
function ftAvDesenha(){
  const f = fotosM.fila[0], g = ftGestor(), parado = f ? '' : ' disabled';
  $('#main').innerHTML = ftCab() + `<div class="ft-cur">
    <div class="ft-palco n-superficie" id="ft-palco"><div class="ft-pilha" id="ft-pilha"></div></div>
    <aside class="ft-lado n-superficie">
      ${g ? `<div class="ft-acoes">
        <button type="button" class="btn solid" id="ft-sim" onclick="ftAvaliar('sim')"${parado}>${UI.ic('visto')}Aprovar</button>
        <button type="button" class="btn ghost" id="ft-nao" onclick="ftAvaliar('nao')"${parado}>${UI.ic('fechar')}Rejeitar</button>
        <button type="button" class="btn ghost" id="ft-pular" onclick="ftPular()"${parado}>Pular</button>
        <button type="button" class="n-bic" id="ft-desfazer" data-dica="Desfazer a última decisão" aria-label="Desfazer a última decisão" onclick="ftDesfazer()"${fotosM.hist.length ? '' : ' disabled'}>${UI.ic('desfazer')}</button></div>`
      : `<div class="ft-acoes"><button type="button" class="btn ghost" id="ft-pular" onclick="ftPular()"${parado}>Próxima foto</button><a class="btn ghost" href="#/marca/fotos">Galeria de fotos</a></div>`}
      <section class="n-secao" id="ft-meta"></section>
      ${UI.secao({ titulo:'Peça', corpoHtml:`<div class="ft-seg">${UI.recorte(FT_ENQ.map(([k, l]) => [k, l.split(' ')[0]]), fotosM.enq, 'ftEnq', 'Peça')}</div>` })}
      ${UI.secao({ titulo:'Paleta', info:'Auto usa a família do tema da foto. A peça e a paleta da aprovação ficam guardadas com a foto.', corpoHtml:`<div class="ft-pals" role="radiogroup" aria-label="Paleta">
          <button type="button" role="radio" class="ft-pal ft-auto" aria-checked="${fotosM.pal === 'auto'}" data-pal="auto" onclick="ftPal('auto')">Auto</button>
          ${FT_FAMS.map(([k, n]) => `<button type="button" role="radio" class="ft-pal f-${k}" aria-checked="${fotosM.pal === k}" data-pal="${k}" data-dica="${esc(n)}" aria-label="${esc(n)}" onclick="ftPal('${k}')"><span></span></button>`).join('')}</div>` })}
      ${UI.secao({ titulo:'Temas', acaoHtml:`<button type="button" class="btn ghost mini" id="ft-todos"${fotosM.filtroTemas.length ? '' : ' hidden'} onclick="ftTodosTemas()">Todos os temas</button>`,
        corpoHtml:`<div class="ft-temas">${UI.escolhas({ nome:'ft-tema', varias:true, rotulo:'Temas', itens:(fotosM.temas || []).map(t => [t.chave, t.nome]), valor:fotosM.filtroTemas, aoMudar:'ftFiltroTema(this.value)' })}</div>` })}
    </aside></div>`;
  ftAvCartao();
}
function ftMedida(){
  const p = $('#ft-pilha'); if (!p) return { w:0, h:0 };
  const r = p.getBoundingClientRect(), ar = FT_ENQ.find(e => e[0] === fotosM.enq)[2];
  let w = r.width, h = w / ar; if (h > r.height){ h = r.height; w = h * ar; }
  return { w:Math.floor(w), h:Math.floor(h) };
}
function ftAvCartao(){
  const pilha = $('#ft-pilha'); if (!pilha) return;
  const [f, prox] = fotosM.fila;
  pilha.innerHTML = '';
  if (!f){
    pilha.innerHTML = UI.vazio({ titulo: fotosM.filtroTemas.length ? 'Nenhuma foto para avaliar nestes temas.' : 'Nenhuma foto para avaliar.',
      acaoHtml: ftAdmin() ? `<button type="button" class="btn ghost" onclick="ftModalBusca()">${UI.ic('buscar')}Buscar nos bancos</button>` : '' });
  } else {
    if (prox) pilha.appendChild(ftCartaoEl(prox, true));
    const el = ftCartaoEl(f, false); pilha.appendChild(el); ftArrasta(el);
    fotosM.fila.slice(1, 3).forEach(ftCarrega);
  }
  ftCurMeta(f);
  ['#ft-nao', '#ft-pular', '#ft-sim'].forEach(s => { const b = $(s); if (b) b.disabled = !f; });
  const d = $('#ft-desfazer'); if (d) d.disabled = !fotosM.hist.length;
  const n = $('#ft-resto'); if (n) n.textContent = ftResto();
}
function ftCartaoEl(f, atras){
  const el = document.createElement('div'), m = ftMedida();
  el.className = 'ft-cartao' + (atras ? ' atras' : '');
  el.style.width = m.w + 'px'; el.style.height = m.h + 'px';
  el.innerHTML = ftArte(f, fotosM.enq, ftFam(f)) + '<span class="ft-carimbo sim">Aprovada</span><span class="ft-carimbo nao">Rejeitada</span>';
  if (!atras){ el.tabIndex = 0; el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `${f.descricao}, em ${FT_ENQ.find(e => e[0] === fotosM.enq)[1]}, paleta ${FT_FAM_NOME[ftFam(f)]}`); }
  const img = el.querySelector('.ft-foto');
  img.addEventListener('load', () => img.classList.add('ok'));
  ftCarrega(f).then(ok => {
    if (!el.isConnected) return;
    if (ok){ const u = fotosM.imgs[f.id].url; if (img.getAttribute('src') !== u) img.src = u; img.classList.add('ok'); }
    else if (!atras) ftFalhou(el, f);
  });
  return el;
}
function ftFalhou(el, f){
  const d = document.createElement('div'); d.className = 'ft-falhou';
  const banco = FT_BANCO[f.banco] || 'banco';
  d.innerHTML = UI.nota('atencao', `<b>A prévia não carregou.</b><p>${ftChave(f.banco) ? 'Abra a foto na página do banco para avaliar.' : `Abra a foto no ${esc(banco)} para avaliar, ou informe a chave do ${esc(banco)} nas configurações do Studio.`}</p>
    <div class="n-acoes"><a class="btn ghost mini" href="${esc(ftPagina(f))}" target="_blank" rel="noopener">${UI.ic('abrir-fora')}Abrir no ${esc(banco)}</a>
    <button type="button" class="btn ghost mini" onclick="ftPular()">Pular</button></div>`);
  el.appendChild(d);
}
const ftTags = l => (l || []).map(t => `<span class="n-tag">${esc(t)}</span>`).join(' ');
function ftCurMeta(f){
  const m = $('#ft-meta'); if (!m) return;
  m.hidden = !f; if (!f) return;
  const origem = { equipe:'Seleção da equipe', sugestao:'Sugestão', link:'Adicionada por link', busca:'Busca nos bancos' }[f.origem] || '';
  m.innerHTML = `<h2 class="ft-meta-t">${esc(f.descricao)}</h2>
    ${UI.pares([['Tema', esc(ftTema(f.tema).nome)], ['Tags', ftTags(f.tags)], ['Autor', esc(f.autor || '')],
      ['Banco', `<a href="${esc(ftPagina(f))}" target="_blank" rel="noopener">${esc(FT_BANCO[f.banco] || f.banco)}<span class="sr"> (abre em outra aba)</span></a>`],
      ['Busca', esc(f.busca || '')], ['Origem', esc(origem)]])}`;
}
function ftEnq(k){ fotosM.enq = k; document.querySelectorAll('.ft-seg button').forEach((b, i) => b.setAttribute('aria-pressed', FT_ENQ[i][0] === k)); ftAvCartao(); }
function ftPal(k){ fotosM.pal = k; document.querySelectorAll('.ft-pals [role=radio]').forEach(b => b.setAttribute('aria-checked', b.dataset.pal === k)); ftAvCartao(); }
/* o tema filtra sem redesenhar a tela: o foco fica onde estava */
function ftFiltroTema(k){
  const a = fotosM.filtroTemas;
  fotosM.filtroTemas = a.includes(k) ? a.filter(x => x !== k) : [...a, k];
  $('#ft-todos').hidden = !fotosM.filtroTemas.length;
  ftMontaFila(); ftAvCartao();
}
function ftTodosTemas(){ fotosM.filtroTemas = []; ftMontaFila(); ftAvDesenha(); }
/* o cartão sai da pilha (para a direita, a esquerda ou para cima) e a próxima aparece */
function ftSair(dx, dy, carimbo, fim){
  const el = document.querySelector('.ft-cartao:not(.atras)');
  if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return fim();
  const c = carimbo && el.querySelector('.ft-carimbo.' + carimbo); if (c) c.style.opacity = 1;
  el.classList.add('saindo');
  el.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${dx / 30}deg)`; el.style.opacity = 0;
  setTimeout(fim, 260);
}
function ftPular(){
  const f = fotosM.fila[0]; if (!f || fotosM.ocupado) return;
  ftSair(0, -innerHeight, null, () => {
    if (fotosM.fila[0] !== f) return;
    fotosM.fila.shift(); if (!fotosM.pulei.includes(f.id)) fotosM.pulei.push(f.id); fotosM.fila.push(f);
    ftAvCartao();
  });
}
async function ftAvaliar(d){
  const f = fotosM.fila[0]; if (!f || !ftGestor() || fotosM.ocupado) return;
  fotosM.ocupado = true;
  const sim = d === 'sim', fam = ftFam(f);
  /* no banco, a foto precisa do endereço da imagem para o criador: com a chave, já pergunta */
  if (sim && !f.imagem) await ftResolver(f);
  const { data, error } = await sb.rpc('foto_decidir', { p_foto:f.id, p_status: sim ? 'aprovada' : 'descartada',
    p_enquadramento: sim ? fotosM.enq : null, p_paleta: sim ? fam : null });
  if (error || data?.status !== 'ok'){ fotosM.ocupado = false; return toast(ftMotivo(data, error, 'A decisão não entrou'), true); }
  fotosM.hist.push(f.id); fotosM.galeria = null;
  if (sim) toast('Foto aprovada. Ela entrou no banco.');
  ftSair(sim ? innerWidth : -innerWidth, 0, d, () => {
    fotosM.ocupado = false;
    fotosM.lista = fotosM.lista.filter(x => x.id !== f.id); fotosM.fila = fotosM.fila.filter(x => x.id !== f.id);
    ftAvCartao();
  });
}
async function ftDesfazer(){
  if (!ftGestor() || fotosM.ocupado) return;
  const id = fotosM.hist.pop(); if (!id) return;
  const { data, error } = await sb.rpc('foto_decidir', { p_foto:id, p_status:'fila' });
  if (error || data?.status !== 'ok'){ fotosM.hist.push(id); return toast(ftMotivo(data, error, 'Não foi possível desfazer'), true); }
  const { data:f } = await sb.from('fotos').select(FT_COLS).eq('id', id).maybeSingle();
  if (f && !fotosM.lista.some(x => x.id === id)){ fotosM.lista.unshift(f); fotosM.fila.unshift(f); }
  fotosM.galeria = null;
  toast('Decisão desfeita. A foto voltou para a avaliação.');
  ftAvCartao();
}
function ftArrasta(el){
  const g = ftGestor();
  let x0 = 0, y0 = 0, dx = 0, dy = 0, ativo = false, moveu = false, id = null;
  const mover = () => {
    el.style.transform = `translate(calc(-50% + ${g ? dx : 0}px), calc(-50% + ${dy}px)) rotate(${g ? dx / 22 : 0}deg)`;
    if (!g) return;
    const L = el.offsetWidth * .28, v = x => Math.max(0, Math.min(1, x));
    el.querySelector('.ft-carimbo.sim').style.opacity = v(dx / L);
    el.querySelector('.ft-carimbo.nao').style.opacity = v(-dx / L);
  };
  el.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('a,button')) return;
    ativo = true; moveu = false; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = dy = 0;
    try { el.setPointerCapture(id); } catch(err){ /* o ponteiro já saiu */ }
    el.classList.add('arrastando');
  });
  el.addEventListener('pointermove', e => {
    if (!ativo || e.pointerId !== id) return;
    dx = e.clientX - x0; dy = e.clientY - y0;
    if (Math.abs(dx) + Math.abs(dy) > 8) moveu = true;
    if (moveu) mover();
  });
  const fim = e => {
    if (!ativo) return; ativo = false; el.classList.remove('arrastando');
    const L = el.offsetWidth * .28;
    if (g && dx > L) return ftAvaliar('sim');
    if (g && dx < -L) return ftAvaliar('nao');
    if (dy < -L && Math.abs(dy) > Math.abs(dx)) return ftPular();
    dx = dy = 0; mover(); el.style.transform = '';
    if (!moveu && e.type === 'pointerup'){ const i = FT_ENQ.findIndex(x => x[0] === fotosM.enq); ftEnq(FT_ENQ[(i + 1) % FT_ENQ.length][0]); }
  };
  el.addEventListener('pointerup', fim); el.addEventListener('pointercancel', fim);
}
/* → aprova, ← rejeita, ↑ pula, Z desfaz, E troca a peça (só na avaliação) */
document.addEventListener('keydown', e => {
  if (!$('#ft-pilha') || $('#modal')?.classList.contains('open') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable) return;
  const k = e.key.toLowerCase(), g = ftGestor();
  if (k === 'arrowright'){ e.preventDefault(); g ? ftAvaliar('sim') : ftPular(); }
  else if (k === 'arrowleft' && g){ e.preventDefault(); ftAvaliar('nao'); }
  else if (k === 'arrowup'){ e.preventDefault(); ftPular(); }
  else if (k === 'z' && g){ e.preventDefault(); ftDesfazer(); }
  else if (k === 'e'){ const i = FT_ENQ.findIndex(x => x[0] === fotosM.enq); ftEnq(FT_ENQ[(i + 1) % FT_ENQ.length][0]); }
});
window.addEventListener('resize', () => { if (!$('#ft-pilha')) return; const m = ftMedida();
  document.querySelectorAll('.ft-cartao').forEach(c => { c.style.width = m.w + 'px'; c.style.height = m.h + 'px'; }); });

/* ---------------- fotos novas (só admin): por link e pela busca, para a avaliação ---------------- */
const ftOpcoesTema = () => (fotosM.temas || []).map(t => [t.chave, t.nome]);
const ftTagsDe = s => String(s || '').split(',').map(t => t.trim()).filter(Boolean);
function ftModalLinks(){
  if (!ftAdmin()) return;
  const t = fotosM.filtroTemas[0] || fotosM.temas?.[0]?.chave;
  abreModal(`<h3>Fotos por link</h3>
    ${UI.campo({ id:'ft-lk', rotulo:'Links das fotos', linhas:5, exemplo:'https://unsplash.com/photos/...', info:'Páginas de foto do Unsplash ou do Pexels, ou o endereço direto da imagem (images.unsplash.com, images.pexels.com). Vários de uma vez, um por linha.' })}
    <div class="form-grid">${UI.campo({ id:'ft-lk-tema', rotulo:'Tema', opcoes:ftOpcoesTema(), valor:t })}${UI.campo({ id:'ft-lk-tags', rotulo:'Tags, separadas por vírgula', exemplo:'UTI, monitor', opcional:true })}</div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" onclick="NRO.ocupado(this,ftLinksOk)">Enviar para avaliação</button></div>`);
  setTimeout(() => $('#ft-lk')?.focus(), 30);
}
const ftLegivel = slug => { const s = String(slug || '').replace(/[-_]+/g, ' ').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; };
function ftLerLinks(txt){
  const out = [];
  for (const p of String(txt || '').split(/(?=https?:\/\/)|\s+/).map(s => s.trim()).filter(Boolean)){
    let m = p.match(/unsplash\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:photos|fotografias|fotos|photographies|fotografien)\/([A-Za-z0-9_-]+)/i);
    if (m){ const slug = m[1], id = slug.length > 11 && slug.charAt(slug.length - 12) === '-' ? slug.slice(-11) : slug;
      out.push({ banco:'unsplash', banco_id:id, pagina:`https://unsplash.com/photos/${id}`, descricao:ftLegivel(slug.length > 11 ? slug.slice(0, -12) : '') }); continue; }
    m = p.match(/pexels\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:photo|foto)\/(?:([^/?#\s]*?)-)?(\d+)/i);
    if (m){ out.push({ banco:'pexels', banco_id:m[2], pagina:`https://www.pexels.com/photo/${m[2]}/`, descricao:ftLegivel(m[1]) }); continue; }
    m = p.match(/^https:\/\/images\.(unsplash|pexels)\.com\/[^\s]+/);
    if (m) out.push({ banco:'link', banco_id:p.split('?')[0], imagem:p, pagina:p, descricao:'' });
  }
  return out;
}
/* com a chave, já leva o endereço da imagem e o autor de cada foto posta por link */
async function ftComImagem(f){
  if (f.imagem || f.banco === 'link') return f;
  const x = { ...f }; return await ftResolverSemSalvar(x) ? x : f;
}
/* o endereço da imagem, o autor e a descrição pela API do banco (com a chave), sem gravar */
async function ftResolverSemSalvar(f){
  const k = ftChave(f.banco); if (!k) return false;
  try {
    if (f.banco === 'unsplash'){
      const r = await fetch(`https://api.unsplash.com/photos/${encodeURIComponent(f.banco_id)}?client_id=${encodeURIComponent(k)}`); if (!r.ok) return false;
      const j = await r.json(); f.imagem = j.urls?.raw || j.urls?.regular; f.autor = f.autor || j.user?.name || null;
      if (!f.descricao) f.descricao = j.alt_description || j.description || '';
    } else if (f.banco === 'pexels'){
      const r = await fetch(`https://api.pexels.com/v1/photos/${encodeURIComponent(f.banco_id)}`, { headers:{ Authorization:k } }); if (!r.ok) return false;
      const j = await r.json(); f.imagem = j.src?.original || j.src?.large2x; f.autor = f.autor || j.photographer || null;
      if (!f.descricao) f.descricao = j.alt || '';
    }
    return !!f.imagem;
  } catch(e){ return false; }
}
async function ftLinksOk(){
  const lista = ftLerLinks($('#ft-lk').value), tema = $('#ft-lk-tema').value, tags = ftTagsDe($('#ft-lk-tags').value);
  if (!UI.erroNoCampo('ft-lk', lista.length ? '' : 'Nenhum link do Unsplash ou do Pexels no texto.')) return;
  const prontas = await Promise.all(lista.map(ftComImagem));
  await ftPorParaAvaliar(prontas.map(f => ({ ...f, tema, tags, origem:'link' })));
}
/* as fotos novas vão para a avaliação; uma rejeitada volta para ela */
async function ftPorParaAvaliar(lista){
  const { data, error } = await sb.rpc('fotos_adicionar', { p_fotos:lista });
  if (error || data?.status !== 'ok') return toast(ftMotivo(data, error, 'As fotos não entraram'), true);
  fechaModal();
  const n = (data.novas || 0) + (data.reativadas || 0), r = data.repetidas || 0;
  toast(n ? `${n} ${n === 1 ? 'foto foi' : 'fotos foram'} para a avaliação${r ? `; ${r} já ${r === 1 ? 'estava' : 'estavam'} no banco de imagens` : ''}.`
    : 'Essas fotos já estavam no banco de imagens.');
  if ($('#ft-pilha')){ try { await ftCurCarrega(); ftCurDesenha(); } catch(e){ ftSemBanco(e); } }
}

function ftModalBusca(){
  if (!ftAdmin()) return;
  const b = fotosM.busca, temChave = ftChave('unsplash') || ftChave('pexels');
  if (!ftChave(b.banco === 'p' ? 'pexels' : 'unsplash')) b.banco = ftChave('unsplash') ? 'u' : 'p';
  const t = fotosM.filtroTemas[0] || fotosM.temas?.[0]?.chave;
  abreModal(`<h3>Busca nos bancos</h3>
    ${temChave ? `<div class="gal-barra">
        <div class="n-recorte" role="group" aria-label="Banco">${[['u', 'Unsplash'], ['p', 'Pexels']].map(([k, l]) =>
          `<button type="button" aria-pressed="${b.banco === k}"${ftChave(k === 'u' ? 'unsplash' : 'pexels') ? '' : ' disabled'} onclick="fotosM.busca.banco='${k}';ftModalBusca()">${l}</button>`).join('')}</div>
        <form class="n-barra ft-busca" onsubmit="event.preventDefault();ftBusca(1)"><div class="n-busca">${UI.ic('buscar')}<input type="search" id="ft-bq" aria-label="Termo da busca, em inglês" placeholder="Em inglês: lab automation" value="${esc(b.q)}"></div>
        <button class="btn ghost">Buscar</button></form></div>
      <div class="chips" id="ft-bsug"></div>
      <div id="ft-bres" class="ft-bres"></div>
      <div class="form-grid ft-busca-pe">${UI.campo({ id:'ft-b-tema', rotulo:'Tema', opcoes:ftOpcoesTema(), valor:t, extra:{ onchange:'ftBuscaSugestoes()' } })}${UI.campo({ id:'ft-b-tags', rotulo:'Tags, separadas por vírgula', exemplo:'laboratório, automação', opcional:true })}</div>
      <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button>
        <button type="button" class="btn solid" id="ft-b-ok" onclick="NRO.ocupado(this,ftBuscaOk)" disabled>Enviar para avaliação</button></div>`
    : `${UI.nota('atencao', `<b>Falta a chave do Unsplash ou do Pexels.</b><p>Informe a chave nas <a href="#/studio/config/contas" onclick="fechaModal()">configurações do Studio</a>, ou use Adicionar por link.</p>`)}
      <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button></div>`}`, 'largo');
  if (temChave){ ftBuscaSugestoes(); if (b.res.length) ftBuscaDesenha(); setTimeout(() => $('#ft-bq')?.focus(), 30); }
}
function ftBuscaSugestoes(){
  const T = ftTema($('#ft-b-tema')?.value), s = $('#ft-bsug'); if (!s) return;
  s.innerHTML = (T.termos || []).map(q => `<button type="button" class="chip" onclick="$('#ft-bq').value='${esc(q)}';ftBusca(1)">${esc(q)}</button>`).join('');
}
async function ftBusca(pagina){
  const b = fotosM.busca, q = $('#ft-bq')?.value.trim(); if (!q) return;
  b.q = q; b.pagina = pagina; b.marcadas = new Set();
  $('#ft-bres').innerHTML = UI.esqueleto(3);
  try {
    if (b.banco === 'u'){
      const r = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=24&page=${pagina}&content_filter=high&client_id=${encodeURIComponent(ftChave('unsplash'))}`);
      if (!r.ok) throw new Error(r.status === 401 ? 'a chave do Unsplash foi recusada' : 'o Unsplash respondeu ' + r.status);
      const j = await r.json();
      b.res = (j.results || []).map(p => ({ banco:'unsplash', banco_id:p.id, pagina:p.links?.html || `https://unsplash.com/photos/${p.id}`, imagem:p.urls?.raw,
        mini:p.urls?.small, descricao:p.alt_description || p.description || q, autor:p.user?.name || null }));
      b.total = j.total_pages || 1;
    } else {
      const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=24&page=${pagina}`, { headers:{ Authorization:ftChave('pexels') } });
      if (!r.ok) throw new Error(r.status === 401 ? 'a chave do Pexels foi recusada' : 'o Pexels respondeu ' + r.status);
      const j = await r.json();
      b.res = (j.photos || []).map(p => ({ banco:'pexels', banco_id:String(p.id), pagina:p.url, imagem:p.src?.original, mini:p.src?.medium,
        descricao:p.alt || q, autor:p.photographer || null }));
      b.total = j.next_page ? pagina + 1 : pagina;
    }
    ftBuscaDesenha();
  } catch(e){ $('#ft-bres').innerHTML = UI.nota('erro', `<b>A busca falhou.</b><p>${esc(maiuscula(e.message))}.</p>`); }
}
function ftBuscaDesenha(){
  const b = fotosM.busca;
  $('#ft-bres').innerHTML = b.res.length ? `<div class="cr-us-grade">${b.res.map((f, i) => `
      <button type="button" class="cr-us-f ft-bf${b.marcadas.has(i) ? ' on' : ''}" aria-pressed="${b.marcadas.has(i)}" onclick="ftBuscaMarca(${i})" aria-label="${esc(f.descricao)}">
        <img src="${esc(f.mini)}" alt="" loading="lazy"><span>${esc(f.autor || '')}</span><i class="ft-bf-ok">${UI.ic('visto')}</i></button>`).join('')}</div>
    <div class="cr-us-pag">${b.pagina > 1 ? `<button class="btn ghost mini" type="button" onclick="ftBusca(${b.pagina - 1})">Anteriores</button>` : ''}
      ${b.pagina < b.total ? `<button class="btn ghost mini" type="button" onclick="ftBusca(${b.pagina + 1})">Mais fotos</button>` : ''}</div>`
    : UI.vazio({ titulo:'Nenhuma foto com essa busca.' });
  const ok = $('#ft-b-ok'); if (ok){ ok.disabled = !b.marcadas.size; ok.textContent = b.marcadas.size ? `Enviar ${b.marcadas.size} para avaliação` : 'Enviar para avaliação'; }
}
function ftBuscaMarca(i){
  const s = fotosM.busca.marcadas, y = $('#modal').scrollTop; s.has(i) ? s.delete(i) : s.add(i); ftBuscaDesenha();
  document.querySelectorAll('#ft-bres .ft-bf')[i]?.focus({ preventScroll:true }); $('#modal').scrollTop = y;
}
async function ftBuscaOk(){
  const b = fotosM.busca, tema = $('#ft-b-tema').value, tags = ftTagsDe($('#ft-b-tags').value);
  const lista = [...b.marcadas].map(i => b.res[i]).filter(Boolean).map(({ mini, ...f }) => ({ ...f, tema, tags, busca:b.q, origem:'busca' }));
  if (lista.length) await ftPorParaAvaliar(lista);
}

/* ============================================================
   A GALERIA (Marca)
   ============================================================ */
async function fotoGaleria(cab){
  fotosM.cab = cab;
  $('#main').innerHTML = cab('Galeria de fotos', 'fotos') + UI.secao({ corpoHtml:UI.esqueleto(6) });
  try {
    await ftTemas();
    const { data, error } = await sb.from('fotos').select(FT_COLS).eq('status', 'aprovada').order('decidida_em', { ascending:false });
    if (error) throw error;
    fotosM.galeria = data || [];
  } catch(e){
    $('#main').innerHTML = cab('Galeria de fotos', 'fotos') + UI.nota('erro', `<b>A galeria não abriu.</b><p>${esc(e.message)}. Confira a conexão e se a migração <code>db/2.24.0_fotos.sql</code> foi aplicada.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="fotoGaleria(fotosM.cab)">Tentar de novo</button></div>`);
    return;
  }
  ftGalDesenha();
}
function ftGalFiltradas(){
  const q = norm(fotosM.gq).trim(), termos = q ? q.split(/\s+/) : [];
  return (fotosM.galeria || []).filter(f => {
    if (fotosM.gtema && f.tema !== fotosM.gtema) return false;
    const tags = (f.tags || []).map(norm);
    if (fotosM.gtags.some(t => !tags.includes(norm(t)))) return false;
    if (!termos.length) return true;
    const texto = norm([f.descricao, f.autor, ftTema(f.tema).nome, ...(f.tags || [])].join(' '));
    return termos.every(t => texto.includes(t));
  });
}
function ftGalDesenha(){
  const todas = fotosM.galeria || [], conta = {}; todas.forEach(f => (f.tags || []).forEach(t => { conta[t] = (conta[t] || 0) + 1; }));
  const tops = Object.entries(conta).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 18).map(x => x[0]);
  fotosM.gtags.forEach(t => { if (!tops.includes(t)) tops.unshift(t); });
  $('#main').innerHTML = fotosM.cab('Galeria de fotos', 'fotos', {
      acoes:[`<button type="button" class="btn ghost" id="ft-gcopia" data-dica="As fotos filtradas em JSON: descrição, tags, autor, licença e links" onclick="ftCopiarLista()">${UI.ic('copiar')}Copiar a lista</button>`,
        ...(podeStudio() ? ['<a class="btn ghost" href="#/studio/banco">Banco de imagens</a>'] : [])] })
    + (todas.length ? `<div class="gal-barra n-barra"><div class="n-busca">${UI.ic('buscar')}<input type="search" id="ft-gq" aria-label="Buscar na galeria" placeholder="UTI, microscópio, equipe" value="${esc(fotosM.gq)}" autocomplete="off" oninput="ftGalBusca(this.value)"></div>
        <select id="ft-gtema" aria-label="Tema" onchange="fotosM.gtema=this.value;ftGalLista()"><option value="">Todos os temas</option>${ftOpcoesTema().map(([v, n]) => `<option value="${esc(v)}"${v === fotosM.gtema ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <span class="n-ajuda" id="ft-gn" role="status"></span></div>
      <div class="ft-tags">${UI.escolhas({ nome:'ft-tag', varias:true, rotulo:'Tags', itens:tops.map(t => [t, conta[t] > 1 ? `${t} (${conta[t]})` : t]), valor:fotosM.gtags, aoMudar:'ftGalTag(this.value)' })}</div>` : '')
    + '<div id="ft-gal"></div>';
  ftGalLista();
}
/* só a grade: o filtro não redesenha a barra, e o foco fica onde estava */
function ftGalLista(){
  const lista = ftGalFiltradas(), n = $('#ft-gn');
  if (n) n.textContent = `${lista.length} ${lista.length === 1 ? 'foto' : 'fotos'}`;
  $('#ft-gcopia').disabled = !lista.length;
  $('#ft-gal').innerHTML = lista.length ? `<div class="gal ft-galeria">${lista.map(f => `<article class="n-superficie gal-item ft-tile">
        <button type="button" class="gal-foto ft-tile-foto" onclick="ftDetalhe('${f.id}')" aria-label="${esc(f.descricao)}">${UI.ic('imagem')}<img loading="lazy" src="${esc(ftImgUrl(f, 480))}" alt="" onerror="this.remove()"></button>
        <div class="gal-corpo"><h2>${esc(f.descricao)}</h2>
          <div class="gal-meta">${ftTags((f.tags || []).slice(0, 3))}</div>
          <small class="gal-meta">${esc(ftTema(f.tema).nome)}${f.autor ? ', ' + esc(f.autor) : ''}</small></div></article>`).join('')}</div>`
    : UI.secao({ corpoHtml:(fotosM.galeria || []).length ? UI.vazio({ titulo:'Nenhuma foto com esse filtro.', acaoHtml:'<button type="button" class="btn ghost" onclick="ftGalLimpar()">Limpar filtros</button>' })
      : UI.vazio({ titulo:'Nenhuma foto no banco.', acaoHtml: podeStudio() ? '<a class="btn ghost" href="#/studio/banco">Banco de imagens</a>' : '' }) });
}
function ftGalBusca(v){ fotosM.gq = v; clearTimeout(fotosM._q); fotosM._q = setTimeout(() => $('#ft-gal') && ftGalLista(), 180); }
function ftGalTag(t){ const a = fotosM.gtags; fotosM.gtags = a.includes(t) ? a.filter(x => x !== t) : [...a, t]; ftGalLista(); }
function ftGalLimpar(){ fotosM.gq = ''; fotosM.gtags = []; fotosM.gtema = ''; ftGalDesenha(); $('#ft-gq')?.focus(); }

function ftDetalhe(id){
  const f = (fotosM.galeria || []).find(x => x.id === id); if (!f) return;
  const banco = FT_BANCO[f.banco] || f.banco;
  abreModal(`<h3>${esc(f.descricao)}</h3><div class="ft-det"><img src="${esc(ftImgUrl(f, 1600))}" alt="${esc(f.descricao)}"></div>
    ${UI.pares([['Tema', esc(ftTema(f.tema).nome)], ['Tags', ftTags(f.tags)],
      ['Autor', esc(f.autor || '')], ['Banco e licença', `${esc(banco)}${f.licenca ? ', ' + esc(f.licenca) : ''}`],
      ['Aprovada em', fmtD(f.decidida_em)], f.enquadramento ? ['Peça da aprovação', `${esc(FT_ENQ.find(e => e[0] === f.enquadramento)?.[1] || f.enquadramento)}${f.paleta ? ', ' + esc(FT_FAM_NOME[f.paleta] || f.paleta) : ''}`] : null])}
    <div class="n-acoes">
      <button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button>
      ${ftGestor() ? `<button type="button" class="btn ghost" onclick="ftTirar('${f.id}')">Tirar da galeria</button>` : ''}
      ${ftCurador() ? `<button type="button" class="btn ghost" onclick="ftEditar('${f.id}')">${UI.ic('editar')}Editar</button>` : ''}
      ${f.imagem ? `<button type="button" class="btn ghost" onclick="copiar('${esc(ftComLargura(f.imagem, 2400))}')">${UI.ic('copiar')}Copiar link</button>` : ''}
      <a class="btn ghost" href="${esc(ftPagina(f))}" target="_blank" rel="noopener">${UI.ic('abrir-fora')}Abrir no ${esc(banco)}</a></div>`, 'largo');
}
function ftEditar(id){
  const f = (fotosM.galeria || []).find(x => x.id === id); if (!f) return;
  abreModal(`<h3>Editar foto</h3>
    ${UI.campo({ id:'ft-e-d', rotulo:'Descrição', valor:f.descricao })}
    <div class="form-grid">${UI.campo({ id:'ft-e-t', rotulo:'Tema', opcoes:ftOpcoesTema(), valor:f.tema })}${UI.campo({ id:'ft-e-a', rotulo:'Autor', valor:f.autor || '', opcional:true })}</div>
    ${UI.campo({ id:'ft-e-tags', rotulo:'Tags, separadas por vírgula', valor:(f.tags || []).join(', '), opcional:true })}
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="ftDetalhe('${f.id}')">Cancelar</button>
      <button type="button" class="btn solid" onclick="NRO.ocupado(this,()=>ftSalvarEdicao('${f.id}'))">Salvar</button></div>`);
}
async function ftSalvarEdicao(id){
  const p = { id, descricao:$('#ft-e-d').value, tema:$('#ft-e-t').value, tags:ftTagsDe($('#ft-e-tags').value), autor:$('#ft-e-a').value };
  const { data, error } = await sb.rpc('foto_salvar', { p });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'A foto não foi salva'), true);
  const f = (fotosM.galeria || []).find(x => x.id === id);
  if (f) Object.assign(f, { descricao:p.descricao.trim() || f.descricao, tema:p.tema, tags:[...new Set(p.tags)].slice(0, 12), autor:p.autor.trim() || null });
  toast('Foto salva.'); fechaModal(); ftGalDesenha();
}
async function ftTirar(id){
  if (!await NRO.perguntar({ titulo:'Tirar a foto da galeria?', texto:'Ela sai também do criador e não volta para a avaliação.', botao:'Tirar da galeria', perigo:true })) return;
  const { data, error } = await sb.rpc('foto_status_definir', { p_foto:id, p_status:'descartada' });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'A foto não saiu da galeria'), true);
  fotosM.galeria = (fotosM.galeria || []).filter(x => x.id !== id);
  fechaModal(); toast('A foto saiu da galeria.'); ftGalDesenha();
}
function ftCopiarLista(){
  const lista = ftGalFiltradas().map(f => ({ descricao:f.descricao, tema:ftTema(f.tema).nome, tags:f.tags || [], autor:f.autor || null,
    banco:FT_BANCO[f.banco] || f.banco, licenca:f.licenca || null, pagina:ftPagina(f), imagem:f.imagem ? ftComLargura(f.imagem, 2400) : null }));
  copiar(JSON.stringify({ fonte:'Galeria de fotos da NeuroDynamics (SOMA, Marca)', exportado_em:new Date().toISOString(), fotos:lista }, null, 2));
}

/* ============================================================
   O SELETOR DO CRIADOR
   fotoEscolher(aoEscolher): a galeria num modal; ao escolher, chama
   aoEscolher(foto, url) com o endereço que o canvas aceita.
   ============================================================ */
async function fotoEscolher(aoEscolher){
  fotosM.escolher = { ao:aoEscolher, q:'' };
  abreModal(`<h3>Galeria de fotos</h3>
    <div class="n-barra"><div class="n-busca">${UI.ic('buscar')}<input type="search" id="ft-esc-q" aria-label="Buscar na galeria" placeholder="UTI, microscópio" oninput="fotosM.escolher.q=this.value;ftEscolherLista()"></div></div>
    <div id="ft-esc" class="ft-esc">${UI.esqueleto(3)}</div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button><a class="btn ghost" href="#/marca/fotos" onclick="fechaModal()">Abrir a galeria</a></div>`, 'largo');
  setTimeout(() => $('#ft-esc-q')?.focus(), 30);
  try {
    await ftTemas();
    if (!fotosM.galeria){
      const { data, error } = await sb.from('fotos').select(FT_COLS).eq('status', 'aprovada').order('decidida_em', { ascending:false });
      if (error) throw error; fotosM.galeria = data || [];
    }
    ftEscolherLista();
  } catch(e){ const el = $('#ft-esc'); if (el) el.innerHTML = UI.nota('erro', `<b>A galeria não abriu.</b><p>${esc(e.message)}. Confira a conexão e tente de novo.</p>`); }
}
function ftEscolherLista(){
  const el = $('#ft-esc'); if (!el) return;
  const termos = norm(fotosM.escolher?.q || '').trim().split(/\s+/).filter(Boolean);
  const lista = (fotosM.galeria || []).filter(f => !termos.length
    || termos.every(t => norm([f.descricao, f.autor, ftTema(f.tema).nome, ...(f.tags || [])].join(' ')).includes(t)));
  el.innerHTML = lista.length ? `<div class="cr-us-grade">${lista.map(f => `<button type="button" class="cr-us-f" onclick="ftEscolhe('${f.id}')" aria-label="${esc(f.descricao)}">
      <img src="${esc(ftImgUrl(f, 400))}" alt="" loading="lazy"><span>${esc((f.tags || []).slice(0, 2).join(', '))}</span></button>`).join('')}</div>`
    : UI.vazio({ titulo: (fotosM.galeria || []).length ? 'Nenhuma foto com essa busca.' : 'Nenhuma foto no banco.' });
}
async function ftEscolhe(id){
  const f = (fotosM.galeria || []).find(x => x.id === id); if (!f || !fotosM.escolher) return;
  const url = await fotoUrlCanvas(f);
  if (!url) return;
  fotosM.escolher.ao(f, url, `${f.autor || FT_BANCO[f.banco] || 'Foto'} / ${FT_BANCO[f.banco] || 'link'}`);
}
/* uma foto do banco para o criador, sem escolher (2.25.0): da família pedida, se houver,
   sem repetir as que a peça já usa; só as que já têm o endereço da imagem */
async function fotoDoBanco({ familia, evitar = [] } = {}){
  await ftTemas();
  if (!fotosM.galeria){
    const { data, error } = await sb.from('fotos').select(FT_COLS).eq('status', 'aprovada').order('decidida_em', { ascending:false });
    if (error) throw error; fotosM.galeria = data || [];
  }
  const usaveis = fotosM.galeria.filter(f => f.imagem && !evitar.includes(f.id));
  if (!usaveis.length) return null;
  const daFam = familia ? usaveis.filter(f => (f.paleta || ftTema(f.tema).familia) === familia) : [];
  const lista = daFam.length ? daFam : usaveis;
  const f = lista[Math.floor(Math.random() * lista.length)];
  const url = await fotoUrlCanvas(f);
  return url ? { f, url, credito:`${f.autor || FT_BANCO[f.banco] || 'Foto'} / ${FT_BANCO[f.banco] || 'link'}` } : null;
}
/* o endereço que o canvas aceita (o CDN do banco); o Unsplash pede que o uso seja avisado */
async function fotoUrlCanvas(f){
  if (!f.imagem && !await ftResolver(f)){
    toast(`Falta o endereço da imagem desta foto. Informe a chave do ${FT_BANCO[f.banco] || 'banco'} nas configurações do Studio.`, true);
    return null;
  }
  const k = ftChave('unsplash');
  if (f.banco === 'unsplash' && k) fetch(`https://api.unsplash.com/photos/${encodeURIComponent(f.banco_id)}/download?client_id=${encodeURIComponent(k)}`).catch(() => {});
  return f.banco === 'link' ? f.imagem : ftComLargura(f.imagem, 2400);
}
