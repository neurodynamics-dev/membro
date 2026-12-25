/* ---------------- helpers ---------------- */
function hojeISO(){ const d=new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function fmtD(iso){ if(!iso) return '—';
  /* aceita '2026-09-20' e '2026-09-20T14:03:00Z' — os painéis passam timestamp */
  const [a,m,d] = String(iso).split('T')[0].split('-'); return `${d}/${m}/${a}`; }
function hhmm(x){ return new Date(x).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}); }
function primeiroNome(n){ return (n||'').split(' ')[0]; }
const isoDia = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const isoDow = d => ((d.getDay()+6) % 7) + 1;                    // 1 = segunda … 7 = domingo
const hhmmMin = t => { const [h,m] = String(t||'0:0').split(':'); return (+h)*60 + (+m||0); };
const minHHMM = m => `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
const maiuscula = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const dataHora = (iso, min) => { const [a,m,d] = iso.split('-').map(Number);
  return new Date(a, m-1, d, Math.floor(min/60), min%60, 0, 0); };
const diaCurto = iso => dataHora(iso,0)
  .toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'}).replace('.','');
const fusoLocal = () => { try{ return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'; }
  catch{ return 'America/Sao_Paulo'; } };
function primeirasLetras(n){ return String(n||'?').trim().split(/\s+/).map(p=>p[0]).filter(Boolean).slice(0,2).join('').toUpperCase(); }
const MES_CURTO = ['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'];
const pad3 = n => String(n??0).padStart(3,'0');
const nomeDe = r => state.membros.find(m=>m.registro===r)?.nome || ('Registro '+r);
const quemSouEu = () => state.perfil ? (state.perfil.nome || state.perfil.email) : '';

const FOTO_EXTS = ['jpg','jpeg','png','webp'];
function fotoErro(img){
  const i = Number(img.dataset.ext||0) + 1, reg = img.dataset.reg;
  if (reg && i < FOTO_EXTS.length){ img.dataset.ext = i; img.src = FOTOS_BASE + reg + '.' + FOTO_EXTS[i]; }
  else img.remove();
}
function avatarFoto(m, px, fs){
  const letras = esc(primeirasLetras(m.nome));
  const u = m.foto_url || (m.registro!=null ? FOTOS_BASE + m.registro + '.jpg' : null);
  const cascata = (!m.foto_url && m.registro!=null) ? ` data-reg="${m.registro}" data-ext="0"` : '';
  const img = u ? `<img src="${esc(u)}" alt="" loading="lazy"${cascata} onerror="fotoErro(this)">` : '';
  return `<span class="avx" style="width:${px}px;height:${px}px;font-size:${fs||12}px">${letras}${img}</span>`;
}
/* A mesma cascata do avatar, sem desenhar: a pessoa tem foto que carrega?
   null quando a rede demora demais para dizer (aí ninguém é cobrado). */
function temFoto(m){
  const urls = m?.foto_url ? [m.foto_url] : (m?.registro != null ? FOTO_EXTS.map(e => FOTOS_BASE + m.registro + '.' + e) : []);
  return new Promise(ok => {
    const limite = setTimeout(() => ok(null), 8000);
    const fim = v => { clearTimeout(limite); ok(v); };
    const tenta = i => {
      if (i >= urls.length) return fim(false);
      const im = new Image(); im.onload = () => fim(true); im.onerror = () => tenta(i + 1); im.src = urls[i];
    };
    tenta(0);
  });
}

/* ---------------- a foto de perfil (2.17.0) ----------------
   Enviar a foto direto, sem publicá-la em outro lugar e colar o link.
   A imagem é enquadrada aqui (arrastar move, a barra dá zoom), reduzida a
   512 px em JPEG e vai para o bucket público "fotos", na pasta do
   registro; membro_foto_definir grava o endereço na ficha e devolve a
   foto anterior, que sai do bucket. Cada pessoa envia a sua; admin e o
   Depto. de Pessoal, a de qualquer um. O link colado na ficha continua
   valendo. */
const FOTO_LADO = 512;
const fotoEd = { img:null, x:0, y:0, k:1, reg:null };
const podeFotoDe = reg => reg != null && (can() || reg === state.perfil?.registro);
function desenharMeuAvatar(){
  const eu = state.membros.find(x => x.registro === state.perfil?.registro);
  const el = $('#lt-avatar'); if (!el) return;
  el.innerHTML = avatarFoto(eu || { nome: state.perfil?.nome || state.perfil?.email }, 28, 10.5);
  if (eu && !state.restrito){ el.title = 'Foto de perfil'; el.classList.add('lt-foto'); el.onclick = () => modalFoto(eu.registro); }
}
function modalFoto(reg){
  if (!podeFotoDe(reg)) return;
  const m = state.membros.find(x => x.registro === reg) || { registro:reg, nome:'Registro ' + reg };
  Object.assign(fotoEd, { img:null, x:0, y:0, k:1, reg });
  abreModal(`<h3>${reg === state.perfil?.registro ? 'Sua foto' : 'Foto de ' + esc(m.nome)}</h3>
    <div class="fto-ed">
      <div class="fto-palco" id="fto-palco">
        <div class="fto-atual">${avatarFoto(m, 200, 58)}</div>
        <canvas id="fto-cv" width="400" height="400" hidden aria-label="Enquadramento: arraste para mover"></canvas>
      </div>
      <div class="fto-lado">
        <label class="btn solid" for="fto-arq">${ic('camera')} ${m.foto_url ? 'Trocar a imagem' : 'Escolher imagem'}</label>
        <input type="file" id="fto-arq" accept="image/*" hidden onchange="fotoEscolhida(this)">
        <p class="small muted" id="fto-dica">JPG, PNG ou WebP, até 15 MB.</p>
        <div class="fld" id="fto-zoom-fld" hidden><label for="fto-zoom">Zoom</label>
          <input type="range" id="fto-zoom" min="1" max="4" step="0.01" value="1" oninput="fotoZoom(+this.value)"></div>
      </div>
    </div>
    <p class="err-msg" id="fto-erro"></p>
    <div class="acts" style="justify-content:space-between">
      <span>${m.foto_url ? `<button class="btn ghost" id="fto-rem" onclick="fotoRemover(${reg})">${ic('trash')} Remover a foto</button>` : ''}</span>
      <span style="display:flex;gap:10px"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
        <button class="btn solid" id="fto-salvar" onclick="fotoSalvar()" disabled>Salvar</button></span>
    </div>`);
  fotoLigarArraste();
}
async function fotoEscolhida(inp){
  const f = inp.files?.[0]; $('#fto-erro').textContent = '';
  if (!f) return;
  if (!/^image\//.test(f.type)) return $('#fto-erro').textContent = 'O arquivo não é uma imagem.';
  if (f.size > 15 * 1024 * 1024) return $('#fto-erro').textContent = 'Imagem acima de 15 MB.';
  try {
    const img = await new Promise((ok, erro) => { const im = new Image(), u = URL.createObjectURL(f);
      im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); erro(); }; im.src = u; });
    Object.assign(fotoEd, { img, k:1 });
    const L = $('#fto-cv').width, s = Math.max(L / img.width, L / img.height);
    fotoEd.x = (L - img.width * s) / 2; fotoEd.y = (L - img.height * s) / 2;   /* começa centrada */
    $('#fto-cv').hidden = false; document.querySelector('.fto-atual')?.remove();
    $('#fto-zoom-fld').hidden = false; $('#fto-zoom').value = 1;
    $('#fto-dica').textContent = 'Arraste a imagem para enquadrar.';
    $('#fto-salvar').disabled = false;
    fotoDesenhar();
  } catch(e){ $('#fto-erro').textContent = 'Formato de imagem não suportado por este navegador. Envie em JPG ou PNG.'; }
}
/* a imagem sempre cobre o quadrado: o zoom 1 é o "cobrir", e o arraste
   não deixa sobrar borda vazia */
function fotoDesenhar(){
  const cv = $('#fto-cv'), img = fotoEd.img; if (!cv || !img) return;
  const c = cv.getContext('2d'), L = cv.width;
  const s = Math.max(L / img.width, L / img.height) * fotoEd.k, w = img.width * s, h = img.height * s;
  fotoEd.x = Math.min(0, Math.max(L - w, fotoEd.x)); fotoEd.y = Math.min(0, Math.max(L - h, fotoEd.y));
  c.clearRect(0, 0, L, L); c.drawImage(img, fotoEd.x, fotoEd.y, w, h);
  /* o que fica fora do círculo do avatar, velado */
  c.save(); c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.rect(0, 0, L, L);
  c.arc(L / 2, L / 2, L / 2 - 2, 0, Math.PI * 2, true); c.fill('evenodd'); c.restore();
}
function fotoZoom(k){
  const L = $('#fto-cv')?.width; if (!L || !fotoEd.img) return;
  const f = k / fotoEd.k;   /* o centro fica onde está */
  fotoEd.x = L / 2 - (L / 2 - fotoEd.x) * f; fotoEd.y = L / 2 - (L / 2 - fotoEd.y) * f; fotoEd.k = k;
  fotoDesenhar();
}
function fotoLigarArraste(){
  const cv = $('#fto-cv'); if (!cv) return;
  let de = null;
  cv.addEventListener('pointerdown', e => { if (!fotoEd.img) return; cv.setPointerCapture(e.pointerId);
    const esc = cv.width / cv.getBoundingClientRect().width;
    de = { x:e.clientX, y:e.clientY, fx:fotoEd.x, fy:fotoEd.y, esc }; });
  cv.addEventListener('pointermove', e => { if (!de) return;
    fotoEd.x = de.fx + (e.clientX - de.x) * de.esc; fotoEd.y = de.fy + (e.clientY - de.y) * de.esc; fotoDesenhar(); });
  const solta = () => { de = null; };
  cv.addEventListener('pointerup', solta); cv.addEventListener('pointercancel', solta);
  cv.addEventListener('wheel', e => { if (!fotoEd.img) return; e.preventDefault();
    const k = Math.min(4, Math.max(1, fotoEd.k * Math.exp(-e.deltaY * .002)));
    $('#fto-zoom').value = k; fotoZoom(k); }, { passive:false });
}
function fotoArquivo(){
  const img = fotoEd.img, L = $('#fto-cv').width, f = FOTO_LADO / L;
  const s = Math.max(L / img.width, L / img.height) * fotoEd.k;
  const out = document.createElement('canvas'); out.width = out.height = FOTO_LADO;
  const c = out.getContext('2d');
  c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, FOTO_LADO, FOTO_LADO);   /* PNG transparente não vira preto */ // auditar: ok, cor de dado ou de canvas, precisa ser literal
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, fotoEd.x * f, fotoEd.y * f, img.width * s * f, img.height * s * f);
  return new Promise((ok, erro) => out.toBlob(b => b ? ok(b) : erro(new Error('não foi possível gerar a imagem')), 'image/jpeg', .9));
}
const fotoMotivo = (e, d) => /bucket not found|membro_foto_definir|does not exist/i.test(e?.message || '')
  ? 'Falta aplicar a migração db/2.17.0_notas_fotos_e_cartoes.sql.'
  : d?.status === 'sem_arquivo' ? 'A imagem não chegou ao servidor. Tente de novo.'
  : motivoRPC(d, e, 'Não foi possível salvar a foto');
async function fotoSalvar(){
  const reg = fotoEd.reg, bt = $('#fto-salvar'), erro = $('#fto-erro');
  if (!fotoEd.img || !bt) return;
  bt.disabled = true; bt.textContent = 'Enviando…'; erro.textContent = '';
  let caminho = null;
  try {
    const blob = await fotoArquivo();
    caminho = `${reg}/${Date.now()}.jpg`;
    const up = await sb.storage.from('fotos').upload(caminho, blob, { contentType:'image/jpeg', cacheControl:'31536000', upsert:false });
    if (up.error){ const e = up.error; caminho = null; throw e; }
    const { data, error } = await sb.rpc('membro_foto_definir', { p:{ registro:reg, caminho } });
    if (error || data?.status !== 'ok'){ erro.textContent = fotoMotivo(error, data); return; }
    caminho = null;   /* gravado: não é mais para desfazer */
    if (data.anterior) sb.storage.from('fotos').remove([data.anterior]).catch(() => {});
    fotoAplicada(reg, data.foto_url);
    fechaModal(); toast('Foto atualizada.');
  } catch(e){
    erro.textContent = fotoMotivo(e);
  } finally {
    if (caminho) sb.storage.from('fotos').remove([caminho]).catch(() => {});
    const b = $('#fto-salvar'); if (b){ b.disabled = !fotoEd.img; b.textContent = 'Salvar'; }
  }
}
async function fotoRemover(reg){
  if (!await confirma('Remover a foto? A ficha volta a mostrar o arquivo do repositório de fotos, ou as iniciais.', 'Remover')){ modalFoto(reg); return; }
  const { data, error } = await sb.rpc('membro_foto_definir', { p:{ registro:reg, caminho:null } });
  if (error || data?.status !== 'ok'){ toast(fotoMotivo(error, data), true); return; }
  if (data.anterior) sb.storage.from('fotos').remove([data.anterior]).catch(() => {});
  fotoAplicada(reg, null);
  toast('Foto removida.');
}
/* a foto nova aparece na hora: no menu, na tela aberta e no início */
function fotoAplicada(reg, url){
  const m = state.membros.find(x => x.registro === reg); if (m) m.foto_url = url;
  if (reg === state.perfil?.registro) desenharMeuAvatar();
  if (state.perfil) render(route());
}

