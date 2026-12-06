/* ============================================================
   ETIQUETAS DO PATRIMÔNIO: o desenho, a prévia e o arquivo da Zebra
   (2.33.0). Biblioteca, não módulo: desce só na tela de etiquetas
   (mod-patrimonio.js) e expõe window.PatEtiquetas.

   O rolo já vem colorido (azul, amarelo ou vermelho); a Zebra imprime
   só o preto. Por isso azul e amarela saem do mesmo arquivo, e a
   vermelha, que tem outro texto, de outro.

   O arquivo (ZPL) manda a arte fixa uma vez, como imagem de 1 bit
   (~DG), e cada etiqueta chama a imagem e acrescenta o que muda: o QR
   da consulta (^BQ) e o código numa caixa preta com o texto vazado
   (^GB e ^FR), que mostra a cor do rolo. A prévia sai do mesmo desenho
   (desenhar()), com a cor do rolo por baixo.

   Medidas em milímetros, das maquetes da marca:
     grande  100 × 60, deitada;
     pequena  25 × 15, deitada, com o conteúdo girado (lê-se de baixo
              para cima): listras, logo e texto à esquerda, QR no meio
              e o código à direita.
   ============================================================ */
(function(){
  if (window.PatEtiquetas) return;
  const AQUI = document.currentScript?.src || location.href;
  const URL_CONSULTA = 'HTTPS://PATRIMONIO.NEURODYNAMICS.DEV/';
  const CORES = { azul:'#10C0E0', amarela:'#FFD500', vermelha:'#FF2A1F' };
  const TEXTO = {
    comum:    { titulo:'OBJETO FORA DO PATRIMÔNIO DA UFMG', linhas:['CONSULTE REGISTRO PELO PORTAL', 'PATRIMONIO.NEURODYNAMICS.DEV'],
                tabela:['DATA ENTRADA', 'RESPONSÁVEL'] },
    custodia: { titulo:'OBJETO SOB GUARDA DA NEURODYNAMICS', linhas:[], linhasPequena:['CONSULTE REGISTRO PELO PORTAL', 'PATRIMONIO.NEURODYNAMICS.DEV'],
                tabela:['PROPRIETÁRIO', 'DATA ENTRADA', 'RESPONSÁVEL'] }
  };

  /* ---------------- a geometria ----------------
     grande: no próprio sistema da etiqueta. pequena: num quadro de
     15 × 25 (u ao longo do texto, v atravessando a etiqueta), girado
     90° no sentido anti-horário: x = v, y = 15 − u. */
  const MEDIDA = {
    grande: { w:100, h:60,
      listras:{ x0:2.5, x1:97.5, y0:2, y1:8.5, passo:7, largura:3.5 },
      logo:{ x:3, y:11.5, h:10 },
      titulo:{ x:3, y:27.6, tam:3.9, max:70 }, linhas:{ x:3, y:[31.9, 35.6], tam:3.55, max:70 },
      tabela:{ x0:2.5, x1:71.5, y1:54.5, linha:7, col:22.5, tam:2.25 },
      qr:{ x:75, y:25, lado:22.5, ec:'Q' },
      caixa:{ x:75, y:49.5, w:22.5, h:8, raio:1.5, tam:5.6 } },
    pequena: { w:25, h:15, girada:true,
      listras:{ x0:0.8, x1:14.2, y0:0.6, y1:2.4, passo:2.2, largura:1.1 },
      logo:{ x:1, y:2.85, h:2.05 },
      titulo:{ x:0.8, y:5.95, tam:0.78, max:13.4 }, linhas:{ x:0.8, y:[6.95, 7.75], tam:0.66, max:13.4 },
      qr:{ x:2.7, y:8.8, lado:9.6, ec:'L' },
      caixa:{ x:0.6, y:19.3, w:13.8, h:5.1, raio:0.8, tam:3.7 } }
  };

  /* ---------------- o que vem de fora: fonte, logo e QR ---------------- */
  let pronto = null, LOGO = null;
  const script = src => new Promise((ok, falha) => { const s = document.createElement('script'); s.src = src;
    s.onload = ok; s.onerror = () => falha(new Error(`não carregou ${src}`)); document.head.appendChild(s); });
  function preparar(){
    if (pronto) return pronto;
    pronto = (async () => {
      const fontes = [['400', 'fontes/archivo-400-normal.ttf'], ['700', 'fontes/archivo-700-normal.ttf']]
        .map(([peso, arq]) => new FontFace('ArchivoEtq', `url(${new URL(arq, AQUI).href})`, { weight:peso }));
      for (const f of fontes){ try { document.fonts.add(await f.load()); } catch {} }
      if (typeof window.qrcode !== 'function') await script(new URL('vendor/qrcode-generator-1.4.4.js', AQUI).href);
      /* o SVG vira blob local: desenhado no canvas, não o contamina */
      const svg = await (await fetch(new URL('marca/logo-imagotipo-black.svg', AQUI).href)).text();
      const url = URL.createObjectURL(new Blob([svg], { type:'image/svg+xml' }));
      LOGO = await new Promise((ok, falha) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => falha(new Error('o logo não carregou')); im.src = url; });
      LOGO.prop = (LOGO.naturalWidth || 1553) / (LOGO.naturalHeight || 264);
    })();
    pronto.catch(() => { pronto = null; });
    return pronto;
  }

  /* ---------------- o desenho ----------------
     g: contexto 2D já na escala de milímetros (e girado, na pequena).
     op.fixo: só a arte fixa, em preto (o que vai como imagem para a
     Zebra). Sem ele, a prévia inteira. */
  function texto(g, txt, x, y, tam, peso, max){
    g.font = `${peso} ${tam}px ArchivoEtq, Archivo, Arial, sans-serif`;
    const w = g.measureText(txt).width;
    if (max && w > max){ g.save(); g.translate(x, y); g.scale(max / w, 1); g.fillText(txt, 0, 0); g.restore(); }  /* condensa para caber */
    else g.fillText(txt, x, y);
  }
  function listras(g, L){
    g.save(); g.beginPath(); g.rect(L.x0, L.y0, L.x1 - L.x0, L.y1 - L.y0); g.clip();
    const h = L.y1 - L.y0;
    for (let x = L.x0 - h; x < L.x1 + L.passo; x += L.passo){
      g.beginPath(); g.moveTo(x, L.y1); g.lineTo(x + L.largura, L.y1); g.lineTo(x + L.largura + h, L.y0); g.lineTo(x + h, L.y0); g.closePath(); g.fill();
    }
    g.restore();
  }
  function caixaArredondada(g, x, y, w, h, r){
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function desenhar(g, { tipo, tamanho, codigo, cor, fixo }){
    const M = MEDIDA[tamanho], T = TEXTO[tipo];
    if (M.girada){ g.translate(0, M.h); g.rotate(-Math.PI / 2); }
    g.fillStyle = '#000'; g.strokeStyle = '#000'; g.textBaseline = 'alphabetic';
    listras(g, M.listras);
    if (LOGO) g.drawImage(LOGO, M.logo.x, M.logo.y, M.logo.h * LOGO.prop, M.logo.h);
    texto(g, T.titulo, M.titulo.x, M.titulo.y, M.titulo.tam, 700, M.titulo.max);
    const linhas = tamanho === 'pequena' && T.linhasPequena ? T.linhasPequena : T.linhas;
    linhas.forEach((l, i) => texto(g, l, M.linhas.x, M.linhas.y[i], M.linhas.tam, 400, M.linhas.max));
    if (M.tabela){
      const t = M.tabela, n = T.tabela.length, y0 = t.y1 - n * t.linha;
      g.lineWidth = .3; g.strokeRect(t.x0, y0, t.x1 - t.x0, n * t.linha);
      g.beginPath(); g.moveTo(t.x0 + t.col, y0); g.lineTo(t.x0 + t.col, t.y1);
      for (let i = 1; i < n; i++){ g.moveTo(t.x0, y0 + i * t.linha); g.lineTo(t.x1, y0 + i * t.linha); }
      g.stroke();
      T.tabela.forEach((r, i) => texto(g, r, t.x0 + .8, y0 + i * t.linha + t.linha / 2 + t.tam * .36, t.tam, 400, t.col - 1.4));
    }
    if (fixo) return;
    /* o que muda por etiqueta: o QR e o código */
    const q = window.qrcode(0, M.qr.ec); q.addData(URL_CONSULTA + codigo, 'Alphanumeric'); q.make();
    const n = q.getModuleCount(), m = M.qr.lado / n;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(M.qr.x + c * m, M.qr.y + r * m, m + .01, m + .01);
    const B = M.caixa;
    caixaArredondada(g, B.x, B.y, B.w, B.h, B.raio); g.fill();
    g.fillStyle = CORES[cor] || '#fff'; g.textAlign = 'center';
    texto(g, codigo, B.x + B.w / 2, B.y + B.h / 2 + B.tam * .36, B.tam, 700, B.w * .88);
    g.textAlign = 'left';
  }

  /* ---------------- a prévia ---------------- */
  async function previa(el, op){
    await preparar();
    const M = MEDIDA[op.tamanho], k = op.tamanho === 'grande' ? 4 : 12, px = window.devicePixelRatio || 1;
    const c = document.createElement('canvas'); c.width = Math.round(M.w * k * px); c.height = Math.round(M.h * k * px);
    c.style.width = `${M.w * k}px`; c.style.height = `${M.h * k}px`; c.className = 'pat-etq-previa';
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Prévia da etiqueta ${op.cor}, ${op.tamanho === 'grande' ? '10 × 6 cm' : '2,5 × 1,5 cm'}`);
    const g = c.getContext('2d'); g.scale(k * px, k * px);
    g.fillStyle = CORES[op.cor]; caixaArredondada(g, 0, 0, M.w, M.h, op.tamanho === 'grande' ? 2.5 : 1); g.fill();
    desenhar(g, op);
    el.appendChild(c);
    return c;
  }

  /* ---------------- o arquivo da Zebra ---------------- */
  const DPI_CHAVE = 'nd.patrimonio.dpi';
  function dpi(v){
    if (v){ try { localStorage.setItem(DPI_CHAVE, String(v)); } catch {} }
    const x = Number(v || (() => { try { return localStorage.getItem(DPI_CHAVE); } catch { return null; } })());
    return x === 300 ? 300 : 203;
  }
  /* a arte fixa em 1 bit, linha a linha, como o ~DG pede (1 = preto) */
  async function arteFixa(tipo, tamanho, dpmm){
    await preparar();
    const M = MEDIDA[tamanho], W = Math.round(M.w * dpmm), H = Math.round(M.h * dpmm), bpr = Math.ceil(W / 8);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.scale(dpmm, dpmm); desenhar(g, { tipo, tamanho, fixo:true });
    const px = g.getImageData(0, 0, W, H).data, HEX = '0123456789ABCDEF';
    let hex = '';
    for (let y = 0; y < H; y++){
      for (let b = 0; b < bpr; b++){
        let v = 0;
        for (let i = 0; i < 8; i++){ const x = b * 8 + i; if (x < W && px[(y * W + x) * 4 + 3] >= 128) v |= 0x80 >> i; }
        hex += HEX[v >> 4] + HEX[v & 15];
      }
      hex += '\n';
    }
    return { W, H, bpr, total:bpr * H, hex };
  }
  const pontos = (mm, dpmm) => Math.round(mm * dpmm);
  /* O ZPL de um lote. codigos: na ordem do rolo. */
  async function zpl({ tipo, tamanho, codigos, dpi:d }){
    const dpmm = (d || dpi()) === 300 ? 11.811 : 8, M = MEDIDA[tamanho], P = mm => pontos(mm, dpmm);
    const arte = await arteFixa(tipo, tamanho, dpmm), nome = `R:NDP${tipo === 'comum' ? 'C' : 'V'}${tamanho === 'grande' ? 'G' : 'P'}.GRF`;
    /* o QR: a ampliação inteira que mais se aproxima do lado pedido */
    const q = window.qrcode(0, M.qr.ec); q.addData(URL_CONSULTA + 'K394TW-9', 'Alphanumeric'); q.make();
    const mod = q.getModuleCount(), mag = Math.max(1, Math.min(10, Math.floor(P(M.qr.lado) / mod)));
    const ladoQr = mod * mag;
    const B = M.caixa, out = [];
    out.push(`~DG${nome},${arte.total},${arte.bpr},\n${arte.hex}`);
    for (const cod of codigos){
      const l = [`^XA`, `^CI28`, `^PW${arte.W}`, `^LL${arte.H}`, `^LH0,0`, `^FO0,0^XG${nome},1,1^FS`];
      if (!M.girada){
        const qx = P(M.qr.x) + Math.round((P(M.qr.lado) - ladoQr) / 2), qy = P(M.qr.y) + Math.round((P(M.qr.lado) - ladoQr) / 2);
        const th = P(B.tam), tw = Math.min(Math.round(th * .5), Math.floor(P(B.w) * .85 / 8));
        l.push(`^FO${qx},${qy}^BQN,2,${mag}^FD${M.qr.ec}M,A${URL_CONSULTA}${cod}^FS`,
          `^FO${P(B.x)},${P(B.y)}^GB${P(B.w)},${P(B.h)},${P(B.h)},B,4^FS`,
          `^FO${P(B.x)},${P(B.y) + Math.round((P(B.h) - th) / 2)}^A0N,${th},${tw}^FB${P(B.w)},1,0,C,0^FR^FD${cod}^FS`);
      } else {
        /* girada: o quadro (u, v) vira x = v, y = 15 − u */
        const qx = P(M.qr.y) + Math.round((P(M.qr.lado) - ladoQr) / 2), qy = P(M.h - M.qr.x - M.qr.lado) + Math.round((P(M.qr.lado) - ladoQr) / 2);
        const bx = P(B.y), by = P(M.h - B.x - B.w), bw = P(B.h), bh = P(B.w);
        const th = P(B.tam), tw = Math.min(Math.round(th * .5), Math.floor(P(B.w) * .85 / 8));
        l.push(`^FO${qx},${qy}^BQN,2,${mag}^FD${M.qr.ec}M,A${URL_CONSULTA}${cod}^FS`,
          `^FO${bx},${by}^GB${bw},${bh},${bw},B,4^FS`,
          `^FO${bx + Math.round((bw - th) / 2)},${by}^A0B,${th},${tw}^FB${bh},1,0,C,0^FR^FD${cod}^FS`);
      }
      l.push(`^PQ1`, `^XZ`);
      out.push(l.join('\n'));
    }
    out.push(`^XA^ID${nome}^FS^XZ`);
    return out.join('\n') + '\n';
  }

  /* ---------------- enviar ----------------
     Com o Zebra Browser Print instalado, o arquivo vai direto para a
     impressora padrão dele; sem ele, desce como arquivo .zpl. */
  async function browserPrint(zpl){
    for (const base of ['http://127.0.0.1:9100', 'https://127.0.0.1:9101']){
      try {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 1500);
        const r = await fetch(`${base}/default?type=printer`, { signal:ctl.signal }); clearTimeout(t);
        const tx = r.ok ? await r.text() : ''; if (!tx) continue;
        const dev = JSON.parse(tx);
        const w = await fetch(`${base}/write`, { method:'POST', headers:{ 'Content-Type':'text/plain;charset=UTF-8' }, body:JSON.stringify({ device:dev, data:zpl }) });
        if (w.ok) return true;
      } catch {}
    }
    return false;
  }
  function baixar(zpl, nome){
    const url = URL.createObjectURL(new Blob([zpl], { type:'application/octet-stream' }));
    const a = document.createElement('a'); a.href = url; a.download = nome || 'etiquetas.zpl'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function enviar(zpl, nome){
    if (await browserPrint(zpl)) return 'zebra';
    baixar(zpl, nome); return 'arquivo';
  }

  window.PatEtiquetas = { MEDIDA, CORES, TEXTO, URL_CONSULTA, preparar, desenhar, previa, dpi, arteFixa, zpl, enviar, baixar };
})();
