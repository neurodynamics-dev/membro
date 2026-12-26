/* ============================================================
   TREINAMENTOS: O CERTIFICADO
   Desenhado em canvas (A4 deitado, 10 px por milímetro, com as fontes
   e as marcas da casa) e posto num PDF, com uma camada de texto
   invisível por cima: o PDF se busca e se copia. A faixa Cortex à
   esquerda leva uma rede neural sorteada do código do certificado:
   cada certificado tem a sua, e a mesma sempre. Chega só quando alguém
   baixa um certificado ou abre as configurações.
   ============================================================ */
const TRE_CDN_PDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const TRE_MARCAS = { nro:'studio/nro-imagotipo.png', labbio:'studio/labbio.png', simbolo:'studio/nro-simbolo.png' };
const treMarca = {};
let _treMarcas = null, _treFontes = null;
function treCarregarMarcas(){
  return _treMarcas || (_treMarcas = Promise.all(Object.entries(TRE_MARCAS).map(([k, src]) => new Promise(ok => {
    const i = new Image();
    i.onload = () => { try { treMarca[k] = treApara(i); } catch(e){} ok(); };
    i.onerror = () => ok();
    i.src = src;
  }))));
}
function treApara(img){
  const c = document.createElement('canvas'), w = c.width = img.naturalWidth, h = c.height = img.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y += 2) for (let xx = 0; xx < w; xx += 2) if (d[(y * w + xx) * 4 + 3] > 24){
    if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return c;
  const o = document.createElement('canvas'); o.width = x1 - x0 + 2; o.height = y1 - y0 + 2;
  o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}
function treTinta(src, cor){
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const x = c.getContext('2d'); x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = cor; x.fillRect(0, 0, c.width, c.height);
  return c;
}
function treFontes(){
  return _treFontes || (_treFontes = Promise.race([
    Promise.all(['400 30px "Instrument Sans"', '700 100px Archivo', '600 100px Archivo', '500 100px Archivo', '500 30px "IBM Plex Mono"', '600 30px "IBM Plex Mono"']
      .map(f => document.fonts.load(f))).catch(() => {}),
    new Promise(ok => setTimeout(ok, 2500))]));
}
function treSorteio(semente){
  let h = 2166136261;
  for (const c of String(semente || '?')){ h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  let s = h >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function treQuebra(x, texto, larg, max){
  const pal = String(texto || '').split(/\s+/).filter(Boolean), out = [];
  let l = '';
  for (const p of pal){ const t = l ? l + ' ' + p : p; if (x.measureText(t).width > larg && l){ out.push(l); l = p; } else l = t; }
  if (l) out.push(l);
  if (out.length > max){ const r = out.slice(0, max); r[max - 1] = r[max - 1].replace(/\s*\S*$/, '') + '…'; return r; }
  return out;
}
async function treCertificadoCanvas(c, cfg, k){
  await Promise.all([treCarregarMarcas(), treFontes()]);
  k = k || 1;
  const u = 10 * k, W = Math.round(297 * u), H = Math.round(210 * u);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const F = (p, mm) => `${p} ${Math.max(1, Math.round(mm * u))}px Archivo, "Segoe UI", Arial, sans-serif`;
  const S = (p, mm) => `${p} ${Math.max(1, Math.round(mm * u))}px "Instrument Sans", Arial, sans-serif`;
  const M = (p, mm) => `${p} ${Math.max(1, Math.round(mm * u))}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
  const esp = mm => { if ('letterSpacing' in x) x.letterSpacing = (mm * u).toFixed(1) + 'px'; };
  const linha = (x0, y0, x1, y1) => { x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
  /* o papel */
  x.fillStyle = '#E3EFEC'; x.fillRect(0, 0, W, H); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  const B = 66 * u;
  x.strokeStyle = 'rgba(0,53,47,.05)'; x.lineWidth = Math.max(1, .14 * u);
  for (let gx = B + 10 * u; gx < W; gx += 10 * u) linha(gx, 0, gx, H);
  for (let gy = 10 * u; gy < H; gy += 10 * u) linha(B, gy, W, gy);
  /* a faixa Cortex, com a rede neural do certificado */
  x.fillStyle = '#00352F'; x.fillRect(0, 0, B, H); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  const rnd = treSorteio(c.certificado);
  const pts = Array.from({ length:30 }, () => [(5 + rnd() * 56) * u, (6 + rnd() * 198) * u, rnd()]);
  x.lineWidth = .32 * u;
  pts.forEach((p, i) => pts.slice(i + 1).forEach(q => {
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]), lim = 30 * u;
    if (d < lim){ x.strokeStyle = `rgba(206,220,0,${(.34 * (1 - d / lim)).toFixed(3)})`; linha(p[0], p[1], q[0], q[1]); } }));
  pts.forEach(p => { x.fillStyle = p[2] > .8 ? 'rgba(206,220,0,.9)' : 'rgba(169,204,196,.55)';
    x.beginPath(); x.arc(p[0], p[1], (p[2] > .8 ? 1.1 : .7) * u, 0, Math.PI * 2); x.fill(); });
  if (treMarca.simbolo){
    const s = treMarca.simbolo, h = 30 * u, w = h * s.width / s.height;
    x.fillStyle = 'rgba(1,37,32,.55)'; x.beginPath(); x.arc(B / 2, 40 * u, 24 * u, 0, Math.PI * 2); x.fill();
    x.drawImage(s, (B - w) / 2, 40 * u - h / 2, w, h);
  }
  x.save(); x.translate(B / 2 + 1.2 * u, H - 14 * u); x.rotate(-Math.PI / 2);
  x.font = F(600, 3.1); x.fillStyle = 'rgba(232,237,235,.78)'; esp(.9); x.textAlign = 'left';
  x.fillText('Certificado da NeuroDynamics, UFMG', 0, 0); x.restore(); esp(0);
  /* marcas de corte nos cantos do papel */
  x.strokeStyle = 'rgba(0,53,47,.35)'; x.lineWidth = .25 * u;
  [[W - 8 * u, 8 * u, -1, 1], [W - 8 * u, H - 8 * u, -1, -1]].forEach(([cx, cy, sx, sy]) => {
    linha(cx, cy, cx + sx * 6 * u, cy); linha(cx, cy, cx, cy + sy * 6 * u); });
  /* o topo: as duas marcas */
  const X0 = 88 * u, XR = W - 20 * u;
  if (treMarca.nro){ const s = treTinta(treMarca.nro, '#00352F'), h = 9.5 * u; x.drawImage(s, X0, 21 * u, h * s.width / s.height, h); } // auditar: ok, cor de dado ou de canvas, precisa ser literal
  if (treMarca.labbio){ const s = treTinta(treMarca.labbio, '#00594F'), h = 10.5 * u, w = h * s.width / s.height; x.drawImage(s, XR - w, 20.5 * u, w, h); } // auditar: ok, cor de dado ou de canvas, precisa ser literal
  /* o texto */
  x.fillStyle = '#CEDC00'; x.fillRect(X0, 49.3 * u, 2.3 * u, 2.3 * u); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  x.font = F(600, 3.4); x.fillStyle = '#2E3533'; esp(.75); x.textBaseline = 'alphabetic'; // auditar: ok, cor de dado ou de canvas, precisa ser literal
  x.fillText('Certificado de conclusão', X0 + 5.2 * u, 51.9 * u); esp(0);
  x.font = S(400, 5); x.fillStyle = '#2E3533'; x.fillText('Certificamos que', X0, 69 * u); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  let tam = 15.5; x.font = F(700, tam);
  while (x.measureText(c.nome).width > XR - X0 && tam > 8){ tam -= .5; x.font = F(700, tam); }
  x.fillStyle = '#1D1D1F'; esp(-.02 * tam); x.fillText(c.nome, X0, 87 * u); esp(0); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  x.font = S(400, 5); x.fillStyle = '#2E3533'; x.fillText('concluiu o treinamento', X0, 102 * u); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  let tt = 10.5, ls;
  do { x.font = F(700, tt); ls = treQuebra(x, c.titulo, XR - X0, 2); tt -= .5; } while (ls.length > 1 && x.measureText(ls[0]).width > XR - X0 && tt > 6);
  x.fillStyle = '#00352F'; // auditar: ok, cor de dado ou de canvas, precisa ser literal
  const lh = (tt + .5) * 1.18 * u;
  ls.forEach((l, i) => x.fillText(l, X0, 116 * u + i * lh));
  let y = 116 * u + (ls.length - 1) * lh;
  x.fillStyle = '#CEDC00'; x.fillRect(X0, y + 5 * u, 26 * u, 1.4 * u); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  const meta = [`${c.codigo}, Rev. ${c.revisao}`, c.carga_horaria_min ? 'carga horária ' + treDuracao(c.carga_horaria_min) : null,
    c.nota != null ? `nota ${c.nota}%` : null].filter(Boolean).join(', ');
  x.font = F(600, 3.3); x.fillStyle = '#2E3533'; esp(.45); x.fillText(meta, X0, y + 16 * u); esp(0); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  if ((c.modulos || []).length){
    x.font = S(400, 3.5); x.fillStyle = '#616C68'; // auditar: ok, cor de dado ou de canvas, precisa ser literal
    const txt = 'Conteúdo: ' + c.modulos.map((m, i) => `${i + 1}. ${m}`).join(', ');
    treQuebra(x, txt, XR - X0, 2).forEach((l, i) => x.fillText(l, X0, y + 25 * u + i * 5 * u));
  }
  /* o pé: a data, a assinatura e o código */
  const yb = 187 * u;
  x.strokeStyle = 'rgba(0,53,47,.14)'; x.lineWidth = .25 * u; linha(X0, yb - 15 * u, XR, yb - 15 * u);
  const rot = (t, xx, al) => { x.font = F(600, 2.7); x.fillStyle = '#616C68'; esp(.55); x.textAlign = al || 'left'; x.fillText(t, xx, yb - 6 * u); esp(0); }; // auditar: ok, cor de dado ou de canvas, precisa ser literal
  rot('Belo Horizonte', X0);
  x.font = F(600, 4.6); x.fillStyle = '#1D1D1F'; x.textAlign = 'left'; x.fillText(treDataLonga(c.concluido_em), X0, yb + 1.5 * u); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  const SX = X0 + 60 * u, SW = 56 * u;
  x.strokeStyle = '#00352F'; x.lineWidth = .3 * u; linha(SX, yb - 2 * u, SX + SW, yb - 2 * u); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  x.font = F(600, 4.1); x.fillStyle = '#1D1D1F'; x.textAlign = 'center'; // auditar: ok, cor de dado ou de canvas, precisa ser literal
  x.fillText(cfg?.assinatura_nome || 'Departamento de Pessoal', SX + SW / 2, yb + 4 * u);
  x.font = F(500, 3.1); x.fillStyle = '#616C68'; x.fillText(cfg?.assinatura_cargo || 'NeuroDynamics', SX + SW / 2, yb + 9 * u); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  rot('Código do certificado', XR, 'right');
  x.font = M(600, 4.4); x.fillStyle = '#00352F'; esp(.3); x.textAlign = 'right'; x.fillText(c.certificado, XR, yb + 1.5 * u); esp(0); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  x.font = F(500, 2.8); x.fillStyle = '#616C68'; x.fillText('Confira em membro.neurodynamics.dev', XR, yb + 7 * u); // auditar: ok, cor de dado ou de canvas, precisa ser literal
  x.textAlign = 'left';
  return cv;
}
async function treCertificadoPDF(c, cfg){
  if (!window.jspdf) await carregarLib(TRE_CDN_PDF);
  const cv = await treCertificadoCanvas(c, cfg, 1);
  const pdf = new jspdf.jsPDF({ orientation:'landscape', unit:'mm', format:'a4', compress:true });
  pdf.setProperties({ title:`Certificado, ${c.codigo}, ${c.nome}`, subject:c.titulo, author:'NeuroDynamics',
    keywords:[c.certificado, c.codigo, 'Rev. ' + c.revisao].join(', '), creator:'Portal do Membro, NeuroDynamics' });
  pdf.addImage(cv.toDataURL('image/jpeg', .93), 'JPEG', 0, 0, 297, 210);
  /* a camada de texto, invisível: busca e cópia no PDF */
  pdf.setFontSize(9);
  [[c.nome, 88, 87], [c.titulo, 88, 116], [`${c.codigo} Rev. ${c.revisao}`, 88, 132], [treDataLonga(c.concluido_em), 88, 188], [c.certificado, 240, 188]]
    .forEach(([t, xx, yy]) => { try { pdf.text(String(t || ''), xx, yy, { renderingMode:'invisible' }); } catch(e){} });
  const nome = `certificado-${c.codigo}-rev-${c.revisao}-${treSlug(c.nome)}.pdf`.toLowerCase();
  pdf.save(nome);
  return nome;
}
