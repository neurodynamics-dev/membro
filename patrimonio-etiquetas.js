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

   2.40.0: a arte vai para a Zebra rasterizada com supersampling (cada
   ponto da impressora é a média de 4 × 4 amostras), o que mantém os
   traços finos e as letras pequenas, em vez de cortar o antialiasing
   ao meio; o arquivo leva também a velocidade e o escurecimento
   (^PR, ^MD) e o modo de transferência térmica (^MTT). E as etiquetas
   de local (armários, gavetas, prateleiras): só o logo e o código.

   Medidas em milímetros, das maquetes da marca:
     grande  100 × 60, deitada;
     pequena  25 × 15, deitada, com o conteúdo girado (lê-se de baixo
              para cima): listras, logo e texto à esquerda, QR no meio
              e o código à direita;
     pequena  40 × 26,5 (rolo de duas colunas, 3 mm entre elas), deitada:
              listras em cima, logo e texto à esquerda, QR à direita e o
              código numa faixa embaixo. O rolo pequeno em uso é escolha
              deste navegador (formatoPequena); o banco só sabe
              "pequena". O ZPL põe duas etiquetas por fileira, e o PDF,
              para o driver da Zebra (o mesmo do ZebraDesigner), uma
              página por fileira.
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
      caixa:{ x:0.6, y:19.3, w:13.8, h:5.1, raio:0.8, tam:3.7 } },
    pequena40: { w:40, h:26.5, colunas:2, gap:3, margem:3, rotulo:'4 × 2,65 cm',
      listras:{ x0:1.5, x1:38.5, y0:1.3, y1:3.5, passo:2.6, largura:1.3 },
      logo:{ x:1.5, y:4.6, h:3.2 },
      titulo:{ x:1.5, y:[10.4, 12.2], tam:1.55, max:22 }, linhas:{ x:1.5, y:[14.2, 15.7], tam:1.05, max:22 },
      qr:{ x:25, y:4.6, lado:13.5, ec:'L' },
      caixa:{ x:1.5, y:19.2, w:37, h:6, raio:1, tam:4.6 } },
    /* a vermelha (custódia) no rolo de 5,5 × 3,8 cm: listras em cima,
       logo e título à esquerda, a tabela para preencher embaixo e, à
       direita, o QR com o ID logo abaixo */
    custodia55: { w:55, h:38, rotulo:'5,5 × 3,8 cm', letra:'M',
      listras:{ x0:2, x1:53, y0:1.6, y1:4.4, passo:3.2, largura:1.6 },
      logo:{ x:2, y:6.2, h:4.2 },
      titulo:{ x:2, y:[14.4, 17.2], tam:2.15, max:33 }, linhas:{ x:2, y:[], tam:1.4, max:33 },
      tabela:{ x0:2, x1:36, y1:36.4, linha:5.4, col:13.2, tam:1.55 },
      qr:{ x:37.8, y:6.2, lado:15.2, ec:'M' },
      caixa:{ x:37.3, y:28.4, w:16.2, h:8, raio:1, tam:3.5 } },
    /* a mesma, no rolo de 6 × 4 cm (papel de fundo de 64 mm). Na ZT411
       a etiqueta começa 6,8 mm à direita do primeiro ponto da cabeça
       (medido na primeira impressão); o conteúdo fica nos 37 mm de cima */
    custodia60: { w:60, h:40, margem:6.8, rotulo:'6 × 4 cm', letra:'N',
      listras:{ x0:2.2, x1:57.8, y0:1.8, y1:4.8, passo:3.4, largura:1.7 },
      logo:{ x:2.2, y:6.6, h:4.4 },
      titulo:{ x:2.2, y:[15.1, 18.1], tam:2.3, max:36 }, linhas:{ x:2.2, y:[], tam:1.5, max:36 },
      tabela:{ x0:2.2, x1:39.6, y1:37, linha:5.6, col:14, tam:1.65 },
      qr:{ x:41.6, y:6.6, lado:16.2, ec:'M' },
      caixa:{ x:41.1, y:28.6, w:17.2, h:8.4, raio:1.1, tam:3.7 } }
  };
  MEDIDA.grande.rotulo = '10 × 6 cm'; MEDIDA.pequena.rotulo = '2,5 × 1,5 cm';
  /* o rolo pequeno deste navegador: 25 × 15 (uma coluna) ou 40 × 26,5 (duas) */
  const FMT_CHAVE = 'nd.patrimonio.pequena';
  function formatoPequena(v){
    if (v){ try { localStorage.setItem(FMT_CHAVE, v); } catch {} }
    let x = v; if (!x) try { x = localStorage.getItem(FMT_CHAVE); } catch {}
    return x === '25x15' ? '25x15' : '40x26';
  }
  /* o rolo grande da vermelha: 10 × 6 cm ou 5,5 × 3,8 cm (o padrão) */
  const CUST_CHAVE = 'nd.patrimonio.custodia';
  function formatoCustodia(v){
    if (v){ try { localStorage.setItem(CUST_CHAVE, v); } catch {} }
    let x = v; if (!x) try { x = localStorage.getItem(CUST_CHAVE); } catch {}
    return x === '100x60' || x === '60x40' ? x : '55x38';
  }
  const med = (t, tipo) => t === 'pequena' && formatoPequena() === '40x26' ? MEDIDA.pequena40
    : t === 'grande' && tipo === 'custodia' && formatoCustodia() !== '100x60' ? (formatoCustodia() === '60x40' ? MEDIDA.custodia60 : MEDIDA.custodia55) : MEDIDA[t];
  /* o título em duas linhas, quebrado no espaço que mais equilibra */
  function duasLinhas(txt){
    const p = txt.split(' '); let melhor = [txt, ''], pior = Infinity;
    for (let i = 1; i < p.length; i++){ const a = p.slice(0, i).join(' '), b = p.slice(i).join(' '), m = Math.max(a.length, b.length); if (m < pior){ pior = m; melhor = [a, b]; } }
    return melhor;
  }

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
    const M = med(tamanho, tipo), T = TEXTO[tipo];
    if (M.girada){ g.translate(0, M.h); g.rotate(-Math.PI / 2); }
    g.fillStyle = '#000'; g.strokeStyle = '#000'; g.textBaseline = 'alphabetic';
    listras(g, M.listras);
    if (LOGO) g.drawImage(LOGO, M.logo.x, M.logo.y, M.logo.h * LOGO.prop, M.logo.h);
    if (Array.isArray(M.titulo.y)) duasLinhas(T.titulo).forEach((l, i) => texto(g, l, M.titulo.x, M.titulo.y[i], M.titulo.tam, 700, M.titulo.max));
    else texto(g, T.titulo, M.titulo.x, M.titulo.y, M.titulo.tam, 700, M.titulo.max);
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
    caixaId(g, M, codigo, CORES[cor] || '#fff');
    g.textAlign = 'left';
  }

  /* a caixa preta com o ID vazado; a mesma na prévia e na impressora */
  function caixaId(g, M, codigo, cor){
    const B = M.caixa;
    g.fillStyle = '#000'; caixaArredondada(g, B.x, B.y, B.w, B.h, B.raio); g.fill();
    g.fillStyle = cor; g.textAlign = 'center';
    texto(g, codigo, B.x + B.w / 2, B.y + B.h / 2 + B.tam * .36, B.tam, 700, B.w * .88);
    g.textAlign = 'left'; g.fillStyle = '#000';
  }

  /* ---------------- a prévia ---------------- */
  async function previa(el, op){
    await preparar();
    const M = med(op.tamanho, op.tipo), k = M.w > 50 ? 4 : M.w > 30 ? 8 : 12, px = window.devicePixelRatio || 1;
    const c = document.createElement('canvas'); c.width = Math.round(M.w * k * px); c.height = Math.round(M.h * k * px);
    c.style.width = `${M.w * k}px`; c.style.height = `${M.h * k}px`; c.className = 'pat-etq-previa';
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Prévia da etiqueta ${op.cor}, ${M.rotulo}`);
    const g = c.getContext('2d'); g.scale(k * px, k * px);
    g.fillStyle = CORES[op.cor]; caixaArredondada(g, 0, 0, M.w, M.h, M.w > 50 ? 2.5 : 1); g.fill();
    desenhar(g, op);
    el.appendChild(c);
    return c;
  }

  /* ---------------- o arquivo da Zebra ---------------- */
  const DPI_CHAVE = 'nd.patrimonio.dpi', CFG_CHAVE = 'nd.patrimonio.zebra';
  /* velocidade (pol/s) e escurecimento relativo (^MD, -30 a 30): mais
     devagar e um pouco mais escuro dá traço mais cheio no ribbon */
  const CFG_PADRAO = { velocidade:2, escuro:5 };
  function config(v){
    let c = { ...CFG_PADRAO };
    try { Object.assign(c, JSON.parse(localStorage.getItem(CFG_CHAVE) || '{}')); } catch {}
    if (v){ c = { ...c, ...v }; try { localStorage.setItem(CFG_CHAVE, JSON.stringify(c)); } catch {} }
    c.velocidade = Math.min(6, Math.max(2, Number(c.velocidade) || 2)); c.escuro = Math.min(30, Math.max(-30, Number(c.escuro) || 0));
    return c;
  }
  const cabecalhoZpl = () => { const c = config(); return `^MTT^PR${c.velocidade},${c.velocidade},${c.velocidade}^MD${c.escuro}`; };
  /* Rasteriza um desenho (g em milímetros) em 1 bit, na grade da
     impressora: SS × SS amostras por ponto, e o ponto sai preto quando
     a cobertura passa de LIMIAR. Devolve as linhas em hex (1 = preto). */
  const LIMIAR = 0.42;
  /* 600 dpi já tem pontos finos: 2 × 2 amostras bastam e poupam memória */
  const amostras = dpmm => dpmm > 20 ? 2 : 4;
  /* A compressão ASCII da Zebra (ACS), que ^GFA e ~DG aceitam: repetições
     viram contagem (G–Y = 1 a 19, g–z = 20 a 400), o fim da linha em
     zeros vira ",", em F vira "!", e a linha igual à anterior vira ":".
     A 600 dpi, sem ela, cada etiqueta passaria de 1 MB. */
  function contagem(n){
    let t = '';
    while (n >= 400){ t += 'z'; n -= 400; }
    if (n >= 20){ t += String.fromCharCode(102 + Math.floor(n / 20)); n %= 20; }
    if (n > 0) t += String.fromCharCode(70 + n);
    return t;
  }
  function comprimir(linhas){
    let ant = null, out = '';
    for (const l of linhas){
      if (l === ant){ out += ':'; continue; }
      ant = l;
      let fim = l.length, cauda = '';
      const ult = l[l.length - 1];
      if (ult === '0' || ult === 'F'){ while (fim > 0 && l[fim - 1] === ult) fim--; cauda = ult === '0' ? ',' : '!'; }
      for (let i = 0; i < fim;){
        let j = i; while (j < fim && l[j] === l[i]) j++;
        const n = j - i; out += (n > 1 ? contagem(n) : '') + l[i]; i = j;
      }
      out += cauda;
    }
    return out;
  }
  function rasterizar(w, h, dpmm, fn){
    const SS = amostras(dpmm);
    const W = Math.round(w * dpmm), H = Math.round(h * dpmm), bpr = Math.ceil(W / 8);
    const c = document.createElement('canvas'); c.width = W * SS; c.height = H * SS;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.scale(dpmm * SS, dpmm * SS); fn(g);
    const px = g.getImageData(0, 0, W * SS, H * SS).data, HEX = '0123456789ABCDEF', bits = new Uint8Array(W * H);
    const lim = LIMIAR * SS * SS * 255;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
      let s = 0;
      /* tinta = opacidade × escuridão: o branco por cima do preto (o código vazado) não imprime */
      for (let j = 0; j < SS; j++){ const base = ((y * SS + j) * W * SS + x * SS) * 4;
        for (let i = 0; i < SS; i++){ const o = base + i * 4; s += px[o + 3] * (765 - px[o] - px[o + 1] - px[o + 2]) / 765; } }
      bits[y * W + x] = s >= lim ? 1 : 0;
    }
    const linhas = [];
    for (let y = 0; y < H; y++){
      let hex = '';
      for (let b = 0; b < bpr; b++){
        let v = 0;
        for (let i = 0; i < 8; i++){ const x = b * 8 + i; if (x < W && bits[y * W + x]) v |= 0x80 >> i; }
        hex += HEX[v >> 4] + HEX[v & 15];
      }
      linhas.push(hex);
    }
    return { W, H, bpr, total:bpr * H, hex:linhas.join('\n') + '\n', acs:comprimir(linhas), bits };
  }
  /* desenha os pontos como a Zebra vai imprimir, para conferir na tela */
  function pontosNaTela(el, r, dpmm, cor, rotulo){
    const k = Math.max(1, Math.round(4 / dpmm * (window.devicePixelRatio || 1) * 2)), c = document.createElement('canvas');
    c.width = r.W * k; c.height = r.H * k; c.className = 'pat-etq-previa pontos'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', rotulo);
    c.style.width = `${r.W / dpmm * 4}px`; c.style.height = `${r.H / dpmm * 4}px`; c.style.imageRendering = 'pixelated';
    const g = c.getContext('2d'); g.fillStyle = cor || '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let y = 0; y < r.H; y++) for (let x = 0; x < r.W; x++) if (r.bits[y * r.W + x]) g.fillRect(x * k, y * k, k, k);
    el.appendChild(c); return c;
  }
  function dpi(v){
    if (v){ try { localStorage.setItem(DPI_CHAVE, String(v)); } catch {} }
    const x = Number(v || (() => { try { return localStorage.getItem(DPI_CHAVE); } catch { return null; } })());
    return DPMM[x] ? x : 203;
  }
  /* a arte fixa em 1 bit, linha a linha, como o ~DG pede (1 = preto) */
  async function arteFixa(tipo, tamanho, dpmm){
    await preparar();
    const M = med(tamanho, tipo);
    return rasterizar(M.w, M.h, dpmm, g => desenhar(g, { tipo, tamanho, fixo:true }));
  }
  const DPMM = { 203:8, 300:11.811, 600:23.622 };
  const dpmmDe = d => DPMM[d || dpi()] || 8;
  /* a prévia em pontos de um ID: a arte fixa rasterizada, com o QR e a
     caixa desenhados por cima na mesma grade */
  async function previaPontos(el, op){
    await preparar();
    const M = med(op.tamanho, op.tipo), dpmm = dpmmDe(op.dpi);
    const r = rasterizar(M.w, M.h, dpmm, g => desenhar(g, { ...op, cor:null }));
    return pontosNaTela(el, r, dpmm, CORES[op.cor], `Etiqueta ${op.cor} como sai na impressora`);
  }
  const pontos = (mm, dpmm) => Math.round(mm * dpmm);
  /* O ZPL de um lote. codigos: na ordem do rolo. */
  /* só o retângulo da caixa do ID, em pontos da etiqueta (já girada na pequena) */
  function imagemId(M, cod, dpmm){
    const B = M.caixa, folga = .2;
    const r = M.girada ? { x:B.y, y:M.h - B.x - B.w, w:B.h, h:B.w } : { x:B.x, y:B.y, w:B.w, h:B.h };
    const x = Math.max(0, Math.floor((r.x - folga) * dpmm)), y = Math.max(0, Math.floor((r.y - folga) * dpmm));
    const w = (Math.ceil((r.x + r.w + folga) * dpmm) - x) / dpmm, h = (Math.ceil((r.y + r.h + folga) * dpmm) - y) / dpmm;
    const ras = rasterizar(w, h, dpmm, g => {
      g.translate(-x / dpmm, -y / dpmm);
      if (M.girada){ g.translate(0, M.h); g.rotate(-Math.PI / 2); }
      g.textBaseline = 'alphabetic'; caixaId(g, M, cod, '#fff');
    });
    return { ...ras, x, y };
  }
  /* o QR em pontos: módulo inteiro, centrado no quadrado pedido */
  function imagemQr(M, cod, dpmm){
    const q = window.qrcode(0, M.qr.ec); q.addData(URL_CONSULTA + cod, 'Alphanumeric'); q.make();
    const n = q.getModuleCount(), lado = Math.round(M.qr.lado * dpmm), m = Math.max(1, Math.floor(lado / n)), L = n * m, bpr = Math.ceil(L / 8);
    const x0 = M.girada ? M.qr.y : M.qr.x, y0 = M.girada ? M.h - M.qr.x - M.qr.lado : M.qr.y;
    const linhas = [], HEX = '0123456789ABCDEF';
    for (let r = 0; r < n; r++){
      let hex = '';
      for (let b = 0; b < bpr; b++){
        let v = 0;
        for (let i = 0; i < 8; i++){ const x = b * 8 + i; if (x >= L) break;
          /* a pequena é girada: o módulo (r, c) da arte vai para (c, n − 1 − r) */
          const escuro = M.girada ? q.isDark(Math.floor(x / m), n - 1 - r) : q.isDark(r, Math.floor(x / m));
          if (escuro) v |= 0x80 >> i; }
        hex += HEX[v >> 4] + HEX[v & 15];
      }
      for (let k = 0; k < m; k++) linhas.push(hex);
    }
    return { x:Math.round(x0 * dpmm) + Math.round((lado - L) / 2), y:Math.round(y0 * dpmm) + Math.round((lado - L) / 2), bpr, total:bpr * L, acs:comprimir(linhas), linhas };
  }
  /* As fileiras do rolo: uma etiqueta por fileira, ou duas no rolo de
     duas colunas (a última pode sair com uma só). */
  function fileiras(M, codigos){
    const n = M.colunas || 1, f = [];
    for (let i = 0; i < codigos.length; i += n) f.push(codigos.slice(i, i + n));
    return f;
  }
  /* a largura do papel de fundo: as etiquetas mais a margem dos dois lados
     (no rolo de 4 × 2,65 cm, 3 mm de cada lado: 89 mm) */
  const larguraFileira = M => (M.colunas || 1) * M.w + ((M.colunas || 1) - 1) * (M.gap || 0) + 2 * (M.margem || 0);
  async function zpl({ tipo, tamanho, codigos, dpi:d }){
    const dpmm = dpmmDe(d), M = med(tamanho, tipo), P = mm => pontos(mm, dpmm);
    const arte = await arteFixa(tipo, tamanho, dpmm);
    const nome = `R:NDP${tipo === 'comum' ? 'C' : 'V'}${M.letra || (tamanho === 'grande' ? 'G' : M.colunas > 1 ? 'D' : 'P')}.GRF`;
    const passo = P(M.w + (M.gap || 0)), PW = M.colunas > 1 || M.margem ? P(larguraFileira(M)) : arte.W;
    const out = [];
    out.push(`~DG${nome},${arte.total},${arte.bpr},${arte.acs}`);
    for (const fila of fileiras(M, codigos)){
      const l = [`^XA`, `^CI28`, cabecalhoZpl(), `^PW${PW}`, `^LL${arte.H}`, `^LH0,0`];
      fila.forEach((cod, j) => {
        const dx = P(M.margem || 0) + j * passo;
        l.push(`^FO${dx},0^XG${nome},1,1^FS`);
        /* o QR e o ID em imagem: o QR com módulos de um número inteiro de
           pontos (o ^BQ para na ampliação 10, pequeno a 600 dpi); o ID com a
           fonte da prévia (a fonte interna, ^A0 em ^FR, saía ilegível) */
        const qr = imagemQr(M, cod, dpmm);
        l.push(`^FO${qr.x + dx},${qr.y}^GFA,${qr.total},${qr.total},${qr.bpr},${qr.acs}^FS`);
        const id = imagemId(M, cod, dpmm);
        l.push(`^FO${id.x + dx},${id.y}^GFA,${id.total},${id.total},${id.bpr},${id.acs}^FS`);
      });
      l.push(`^PQ1`, `^XZ`);
      out.push(l.join('\n'));
    }
    out.push(`^XA^ID${nome}^FS^XZ`);
    return out.join('\n') + '\n';
  }
  /* a etiqueta inteira em pontos (1 = preto): a arte fixa, o QR e o ID,
     exatamente como o ZPL os monta */
  function pontosEtiqueta(M, arte, cod, dpmm){
    const W = arte.W, H = arte.H, bits = arte.bits.slice();
    const qr = imagemQr(M, cod, dpmm);
    qr.linhas.forEach((hex, y) => { for (let b = 0; b < qr.bpr; b++){ const v = parseInt(hex.substr(b * 2, 2), 16);
      for (let i = 0; i < 8; i++){ const X = qr.x + b * 8 + i, Y = qr.y + y; if (X < W && Y < H && (v & (0x80 >> i))) bits[Y * W + X] = 1; } } });
    const id = imagemId(M, cod, dpmm);
    for (let y = 0; y < id.H; y++) for (let x = 0; x < id.W; x++){ const X = id.x + x, Y = id.y + y; if (X < W && Y < H) bits[Y * W + X] = id.bits[y * id.W + x]; }
    return { W, H, bits };
  }
  /* O PDF para o driver da Zebra (o do ZebraDesigner): uma página por
     fileira, do tamanho exato dela, com cada etiqueta em pontos da
     impressora. Imprima em tamanho real, sem ajustar à página. */
  async function pdf({ tipo, tamanho, codigos, dpi:d }){
    await preparar();
    if (!window.jspdf) await script(new URL('vendor/jspdf-2.5.1.umd.min.js', AQUI).href);
    const dpmm = dpmmDe(d), M = med(tamanho, tipo), arte = await arteFixa(tipo, tamanho, dpmm), LW = larguraFileira(M);
    const doc = new window.jspdf.jsPDF({ unit:'mm', format:[LW, M.h], orientation:LW >= M.h ? 'l' : 'p', compress:true });
    const cv = document.createElement('canvas'); cv.width = arte.W; cv.height = arte.H; const g = cv.getContext('2d');
    fileiras(M, codigos).forEach((fila, k) => {
      if (k) doc.addPage([LW, M.h], LW >= M.h ? 'l' : 'p');
      fila.forEach((cod, j) => {
        const r = pontosEtiqueta(M, arte, cod, dpmm), img = g.createImageData(r.W, r.H);
        for (let i = 0; i < r.bits.length; i++){ const v = r.bits[i] ? 0 : 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
        g.putImageData(img, 0, 0);
        doc.addImage(cv.toDataURL('image/png'), 'PNG', (M.margem || 0) + j * (M.w + (M.gap || 0)), 0, M.w, M.h, undefined, 'FAST');
      });
    });
    doc.setProperties({ title:`IDs do patrimônio, ${codigos.length} etiquetas`, creator:'SOMA · NeuroDynamics' });
    return doc.output('blob');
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

  /* ---------------- etiquetas de local ----------------
     Discretas (o mobiliário é do LabBio): o logo e o código do local,
     em preto. Na pequena (25 × 15), o logo em cima e o código grande;
     na grande (100 × 60), o mesmo, em escala. Cada etiqueta vai inteira
     como imagem (^GFA), porque só o código muda. */
  const LOCAL = {
    pequena: { w:25, h:15, logo:{ h:2.1, y:1.6 }, cod:{ y:13.1, tam:9.4, max:21 } },
    grande:  { w:100, h:60, logo:{ h:7.5, y:6 }, cod:{ y:52, tam:38, max:86 } }
  };
  function desenharLocal(g, { tamanho, codigo }){
    const L = LOCAL[tamanho];
    g.fillStyle = '#000'; g.textBaseline = 'alphabetic'; g.textAlign = 'center';
    if (LOGO){ const w = L.logo.h * LOGO.prop; g.drawImage(LOGO, (L.w - w) / 2, L.logo.y, w, L.logo.h); }
    texto(g, codigo, L.w / 2, L.cod.y, L.cod.tam, 700, L.cod.max);
    g.textAlign = 'left';
  }
  async function previaLocal(el, { tamanho, codigo, pontos:emPontos, dpi:d }){
    await preparar();
    const L = LOCAL[tamanho], dpmm = dpmmDe(d);
    if (emPontos) return pontosNaTela(el, rasterizar(L.w, L.h, dpmm, g => desenharLocal(g, { tamanho, codigo })), dpmm, '#fff', `Etiqueta do local ${codigo} como sai na impressora`);
    const k = tamanho === 'grande' ? 3 : 8, px = window.devicePixelRatio || 1, c = document.createElement('canvas');
    c.width = Math.round(L.w * k * px); c.height = Math.round(L.h * k * px); c.style.width = `${L.w * k}px`; c.style.height = `${L.h * k}px`;
    c.className = 'pat-etq-previa local'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Etiqueta do local ${codigo}`);
    const g = c.getContext('2d'); g.scale(k * px, k * px); g.fillStyle = '#fff'; caixaArredondada(g, 0, 0, L.w, L.h, tamanho === 'grande' ? 2.5 : 1); g.fill();
    desenharLocal(g, { tamanho, codigo }); el.appendChild(c); return c;
  }
  async function zplLocal({ tamanho, codigos, dpi:d }){
    await preparar();
    const L = LOCAL[tamanho], dpmm = dpmmDe(d), out = [];
    for (const cod of codigos){
      const r = rasterizar(L.w, L.h, dpmm, g => desenharLocal(g, { tamanho, codigo:cod }));
      out.push([`^XA`, `^CI28`, cabecalhoZpl(), `^PW${r.W}`, `^LL${r.H}`, `^LH0,0`,
        `^FO0,0^GFA,${r.total},${r.total},${r.bpr},${r.acs}^FS`, `^PQ1`, `^XZ`].join('\n'));
    }
    return out.join('\n') + '\n';
  }

  window.PatEtiquetas = { DPMM, comprimir, MEDIDA, med, formatoPequena, formatoCustodia, pdf, pontosEtiqueta, fileiras, CORES, TEXTO, URL_CONSULTA, LOCAL, preparar, desenhar, previa, previaPontos, dpi, config, arteFixa, rasterizar, zpl,
    desenharLocal, previaLocal, zplLocal, enviar, baixar };
})();
