/* ============================================================
   MÓDULO: TREINAMENTOS, a formação da equipe
   Um treinamento tem código e revisão, como todo documento da NRO
   (NRO-TRE-003 Rev. B), e é feito de módulos: o corpo em Markdown, com
   texto, vídeos do YouTube no mesmo player do site institucional e links
   para os arquivos e as telas do portal, e, quando o módulo pede, uma
   verificação de conhecimento (uma correta, várias corretas, verdadeiro
   ou falso). É atribuído a grupos, obrigatório ou opcional; concluir
   registra no perfil e dá um certificado em PDF.

   Quem faz vê primeiro o que falta e até quando vale o que já fez. Quem
   cuida vê primeiro quem ainda deve.

   Este arquivo tem as telas de quem faz. O resto chega quando a tela
   pede (TRE_PARTES):
     mod-treinamentos-texto.js        o formato de texto que os agentes
                                      escrevem e o README de conteúdo
     mod-treinamentos-gestao.js       a gestão, criar, importar, quem fez
                                      e quem deve, as configurações
     mod-treinamentos-editor.js       o rascunho de uma revisão
     mod-treinamentos-certificado.js  o desenho e o PDF do certificado

   O gabarito não desce para quem faz o treinamento: o conteúdo chega por
   treinamento_conteudo(), sem as respostas, e quem corrige é o banco
   (treinamento_responder).

   Rotas:
     #/treinamentos                          para você: o que falta
     #/treinamentos/todos                    todos os publicados
     #/treinamentos/certificados             os seus certificados
     #/treinamentos/NRO-TRE-003              um treinamento: o programa e onde você está
     #/treinamentos/NRO-TRE-003/2            o módulo 2, com a verificação
     #/treinamentos/NRO-TRE-003/editar       o rascunho (quem gere)
     #/treinamentos/NRO-TRE-003/acompanhamento  quem fez e quem deve (quem gere)
     #/treinamentos/config                   a gestão: quem deve e todos os treinamentos
     #/treinamentos/config/geral|readme      gestores, nota, certificado, README
     #/treinamentos/novo                     criar, do zero ou de um texto
     #/treinamentos/gestao                   endereço antigo: abre #/treinamentos/config
     #/treinamentos/certificado/CERT-XXXX-XXXX  conferir um certificado

   Precisa da migração db/v24_treinamentos.sql.

   A busca dos treinamentos mora na casca (ela lê a lista no login, para
   o início); este módulo a mantém em dia em state.treMeus.

   Depende da casca para: sb, $, esc, norm, state, toast, abreModal,
   fechaModal, fmtD, fmtDT, falha, motivoRPC, MOTIVO_RPC, copiar,
   carregarLib, carregarModulo, can, grupoPorId, gereTreinamentos,
   carregarTreinamentoConfig.
   ============================================================ */

const treino = { lista:null, erro:null, atual:null, vf:{}, ed:null, acomp:null, vez:0,
  gestao:null, cfg:null, ytApi:null, players:{}, nVideo:0 };

/* a situação de quem faz: [nome, chave do estado] */
const TRE_SITUACAO = { pendente:['Não começado', 'aberto'], andamento:['Em andamento', 'andamento'], concluido:['Concluído', 'aprovado'],
  nova_revisao:['Nova revisão', 'espera'], vencido:['Vencido', 'vencido'] };
const TRE_TIPOS = {
  unica:    { l:'Uma correta',         dica:'Escolha uma alternativa.' },
  multipla: { l:'Várias corretas',     dica:'Marque todas as corretas.' },
  vf:       { l:'Verdadeiro ou falso', dica:'Marque cada afirmação como verdadeira ou falsa.' }
};
const TRE_PARTES = { texto:['treinamentos-texto'], gestao:['treinamentos-texto', 'treinamentos-gestao'], certificado:['treinamentos-certificado'],
  editor:['treinamentos-texto', 'treinamentos-gestao', 'treinamentos-editor'] };
async function treParte(nome){ for (const m of TRE_PARTES[nome]) await carregarModulo(m); }

const treEu = () => state.perfil?.registro;
const trePill = (s, texto) => { const x = TRE_SITUACAO[s] || ['Sem situação', 'rascunho']; return UI.estado(x[1], texto || x[0]); };
const treObrig = o => o === true ? '<span class="n-tag tre-obr">Obrigatório</span>' : o === false ? '<span class="n-tag">Opcional</span>' : '';
const treConta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const treCod = c => `<span class="tre-cod">${esc(c)}</span>`;
function treDuracao(min){
  const m = +min; if (!m) return '';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`;
}
const treRev = r => r ? `Rev. ${r}` : 'Sem revisão publicada';
const treId = p => p + Math.random().toString(36).slice(2, 8);
function treDataLonga(iso){
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('pt-BR', { day:'numeric', month:'long', year:'numeric' });
}
function treBaixarTexto(nome, texto, tipo){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo || 'text/markdown;charset=utf-8' }));
  a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const treSlug = t => norm(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

/* ============================================================
   MARKDOWN
   Um leitor pequeno e seguro por construção: tudo é escapado, e só
   o que está aqui vira marcação. É o conjunto que o README diz para
   usar — o que ele não diz, esta função não desenha.
     ## e ### títulos · parágrafos · **negrito** · *itálico* ·
     `código` · listas (com - ou 1.), aninhadas · > citação (e as
     caixas "Dica:", "Atenção:", "Importante:", "Nota:") · tabelas ·
     --- · ```video (o player) · links: https, arquivo:NRO-XXX-YYY,
     treinamento:NRO-TRE-XXX e as telas do portal (#/agenda)
   ============================================================ */
const TRE_RX_ITEM = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const TRE_RX_SEP  = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const treIndent = l => (l.match(/^\s*/)[0].replace(/\t/g, '    ')).length;

function treYoutubeId(u){
  const t = String(u || '').trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  const m = t.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)?([\w-]{11})(?:[?&#].*)?$/i);
  return m ? m[1] : null;
}

/* Para onde um link aponta. arquivo:NRO-PES-015 é o arquivo em
   Arquivos, treinamento:NRO-TRE-002 é outro treinamento, #/agenda é
   uma tela do portal; o resto só se for http(s) ou mailto. Um código
   solto (NRO-PES-015) também vale — é o que a pessoa escreveria. */
function treHref(url){
  const u = String(url || '').trim();
  let m;
  if ((m = u.match(/^(?:treinamento:\s*)?(NRO-TRE-\d{3,})$/i)))
    return { href:'#/treinamentos/' + m[1].toUpperCase(), tipo:'treinamento', codigo:m[1].toUpperCase() };
  if ((m = u.match(/^(?:arquivo:\s*)?(NRO-[A-Z]{3}-\d{3}(?:-\d+)?)$/i)))
    return { href:'#/arquivos/' + m[1].toUpperCase(), tipo:'arquivo', codigo:m[1].toUpperCase() };
  if (/^#\/[\w\-/.%]*$/.test(u)) return { href:u, tipo:'portal' };
  if (/^https?:\/\/[^\s<>"]+$/i.test(u)) return { href:u, tipo:'externo' };
  if (/^mailto:[^\s<>"]+$/i.test(u)) return { href:u, tipo:'externo' };
  return null;
}
const treEnfase = t => t
  .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
  .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
  .replace(/(^|[^*\w])\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/g, '$1<em>$2</em>')
  .replace(/(^|[^_\w])_(?=[^\s_])([^_]*?[^\s_])_(?![\w_])/g, '$1<em>$2</em>')
  .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
function treLinkHTML(texto, url){
  const h = treHref(url);
  if (!h) return `<span class="tre-link-ruim" title="Link não reconhecido: ${esc(url)}">${treEnfase(esc(texto))}</span>`;
  const ext = h.tipo === 'externo' ? ' target="_blank" rel="noopener"' : '';
  return `<a class="tre-a" href="${esc(h.href)}"${ext}${h.codigo ? ` title="${esc(h.codigo)}"` : ''}>${treEnfase(esc(texto))}</a>`;
}
function treInline(s){
  const ph = [];
  const guarda = html => { ph.push(html); return `\u0000${ph.length - 1}\u0000`; };
  let t = String(s || '');
  t = t.replace(/``\s?(.+?)\s?``|`([^`]+)`/g, (_, d, c) => guarda(`<code>${esc(d ?? c)}</code>`));
  t = t.replace(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (_, alt, url) => guarda(
    /^https:\/\/[^\s<>"]+$/i.test(url) && !treYoutubeId(url)
      ? `<img class="tre-img" src="${esc(url)}" alt="${esc(alt)}" loading="lazy">`
      : treLinkHTML(alt || url, url)));
  t = t.replace(/\[([^\]]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (_, txt, url) => guarda(treLinkHTML(txt, url)));
  t = t.replace(/<(https?:\/\/[^>\s]+)>/g, (_, u) => guarda(treLinkHTML(u, u)));
  t = t.replace(/(^|[\s(])(https?:\/\/[^\s<)]*[^\s<).,;:!?'"])/g, (_, pre, u) => pre + guarda(treLinkHTML(u, u)));
  t = treEnfase(esc(t));
  return t.replace(/\u0000(\d+)\u0000/g, (_, n) => ph[+n]);
}

/* O começo de um bloco: o que interrompe um parágrafo. */
function treInicioDeBloco(l){
  return /^\s*(```|~~~)/.test(l) || /^\s{0,3}#{1,6}\s/.test(l) || /^\s{0,3}>/.test(l)
    || TRE_RX_ITEM.test(l) || /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l);
}
const TRE_CAIXAS = { dica:'Dica', atencao:'Atenção', importante:'Importante', nota:'Nota', exemplo:'Exemplo' };
function treMd(src, ctx){
  ctx = ctx || { videos:0 };
  const L = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;
  while (i < L.length){
    const l = L[i];
    if (!l.trim()){ i++; continue; }
    let m;
    /* bloco cercado: ```video é o player; o resto, código */
    if ((m = l.match(/^\s*(```+|~~~+)\s*([\w-]*)\s*$/))){
      /* fecha com a mesma cerca, de tamanho igual ou maior: ```` guarda ``` dentro */
      const cerca = m[1], info = m[2].toLowerCase(), corpo = [];
      const fecha = x => { const f = x.trim().match(/^(`{3,}|~{3,})\s*$/); return f && f[1][0] === cerca[0] && f[1].length >= cerca.length; };
      i++;
      while (i < L.length && !fecha(L[i])){ corpo.push(L[i]); i++; }
      i++;
      out.push(info === 'video' || info === 'youtube' ? treBlocoVideo(corpo, ctx)
        : `<pre class="tre-code"><code>${esc(corpo.join('\n'))}</code></pre>`);
      continue;
    }
    if ((m = l.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/))){
      const n = Math.min(4, Math.max(2, m[1].length));
      out.push(`<h${n}>${treInline(m[2])}</h${n}>`); i++; continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l)){ out.push('<hr>'); i++; continue; }
    if (/^\s{0,3}>/.test(l)){
      const q = [];
      while (i < L.length && /^\s{0,3}>/.test(L[i])){ q.push(L[i].replace(/^\s{0,3}>\s?/, '')); i++; }
      let txt = q.join('\n'), cls = '';
      const cx = txt.match(/^\s*(?:\*\*|__)?\s*(dica|aten[çc][ãa]o|importante|nota|exemplo)\s*:?\s*(?:\*\*|__)?\s*:?\s*/i);
      if (cx){ cls = norm(cx[1]).replace(/[^a-z]/g, ''); txt = txt.slice(cx[0].length); }
      out.push(cls
        ? `<aside class="tre-caixa ${cls}"><span class="tre-caixa-t">${TRE_CAIXAS[cls]}</span>${treMd(txt, ctx)}</aside>`
        : `<blockquote>${treMd(txt, ctx)}</blockquote>`);
      continue;
    }
    if (l.includes('|') && L[i + 1] != null && TRE_RX_SEP.test(L[i + 1])){
      const celulas = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
      const cab = celulas(l), alin = celulas(L[i + 1]).map(c => /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : '');
      i += 2;
      const linhas = [];
      while (i < L.length && L[i].includes('|') && L[i].trim()){ linhas.push(celulas(L[i])); i++; }
      const td = (tag, c, k) => `<${tag}${alin[k] ? ` style="text-align:${alin[k]}"` : ''}>${treInline(c)}</${tag}>`;
      out.push(`<div class="tre-tabela"><table><thead><tr>${cab.map((c, k) => td('th', c, k)).join('')}</tr></thead>
        <tbody>${linhas.map(r => `<tr>${cab.map((_, k) => td('td', r[k] || '', k)).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (TRE_RX_ITEM.test(l)){ const r = treLista(L, i, ctx); out.push(r.html); i = r.fim; continue; }
    /* um link do YouTube sozinho na linha também vira o player */
    const soYt = l.trim().match(/^(?:!\[([^\]]*)\]\(\s*(\S+?)\s*\)|<?(\S+?)>?)$/);
    if (soYt && treYoutubeId(soYt[2] || soYt[3]) && /^https?:/i.test(soYt[2] || soYt[3])){
      out.push(treBlocoVideo([soYt[2] || soYt[3], soYt[1] || ''], ctx)); i++; continue;
    }
    const p = [];
    while (i < L.length && L[i].trim() && (!p.length || !treInicioDeBloco(L[i]))){ p.push(L[i]); i++; }
    out.push(`<p>${p.map((x, k) => treInline(x.trim()) + (k < p.length - 1 && /(\s{2,}|\\)$/.test(x) ? '<br>' : '')).join(' ')
      .replace(/\\(<br>)/g, '$1')}</p>`);
  }
  return out.join('\n');
}
function treLista(L, i, ctx){
  const m0 = L[i].match(TRE_RX_ITEM), ind0 = treIndent(m0[1]), ord = /\d/.test(m0[2]);
  const desloc = ind0 + m0[2].length + 1;
  const itens = [];
  let atual = null;
  while (i < L.length){
    const l = L[i], m = l.match(TRE_RX_ITEM);
    if (m && treIndent(m[1]) === ind0 && /\d/.test(m[2]) === ord){ atual = [m[3]]; itens.push(atual); i++; continue; }
    if (!l.trim()){
      const prox = L[i + 1], mp = prox != null ? prox.match(TRE_RX_ITEM) : null;
      if (prox != null && prox.trim() && (treIndent(prox) > ind0 || (mp && treIndent(mp[1]) === ind0 && /\d/.test(mp[2]) === ord))){
        atual.push(''); i++; continue;
      }
      break;
    }
    if (treIndent(l) > ind0){ atual.push(l.replace(/\t/g, '    ').slice(Math.min(treIndent(l), desloc))); i++; continue; }
    if (!treInicioDeBloco(l) && atual[atual.length - 1].trim()){ atual.push(l.trim()); i++; continue; }
    break;
  }
  const lis = itens.map(it => {
    let tarefa = '';
    const t0 = it[0].match(/^\[( |x|X)\]\s+(.*)$/);
    if (t0){ tarefa = t0[1] === ' ' ? 'tarefa' : 'tarefa feita'; it[0] = t0[2]; }
    let h = treMd(it.join('\n'), ctx);
    const soUm = h.match(/^<p>([\s\S]*?)<\/p>/);
    if (soUm && !it.some(x => !x.trim())) h = soUm[1] + h.slice(soUm[0].length);
    return `<li${tarefa ? ` class="${tarefa}"` : ''}>${h}</li>`;
  }).join('');
  const inicio = ord ? parseInt(m0[2], 10) : 1;
  return { html: ord ? `<ol${inicio !== 1 ? ` start="${inicio}"` : ''}>${lis}</ol>` : `<ul>${lis}</ul>`, fim:i };
}

/* ============================================================
   VÍDEOS: o player do site institucional (a seção "Quem somos"),
   o palco 16:9, o botão de vidro no meio, a barra de progresso
   Synapse de 2px e a linha de baixo com o número, o título e a
   fonte. Só desce o player do YouTube (youtube-nocookie) quando a
   pessoa aperta o play: uma aula com seis vídeos não abre seis
   iframes.
   ============================================================ */
function treBlocoVideo(linhas, ctx){
  const ls = linhas.map(x => String(x || '').trim()).filter(Boolean);
  const kv = {};
  ls.forEach(x => { const m = x.match(/^(url|link|titulo|título|title|fonte|descricao|descrição)\s*:\s*(.+)$/i); if (m) kv[norm(m[1])] = m[2]; });
  const url = kv.url || kv.link || ls.find(x => /^https?:|^[\w-]{11}$/.test(x)) || '';
  const titulo = kv.titulo || kv.title || ls.find(x => x !== url && !/^\w+\s*:/.test(x)) || '';
  const id = treYoutubeId(url);
  if (!id) return UI.nota('atencao', `<b>Vídeo sem link do YouTube.</b> ${url ? `<code>${esc(url)}</code>` : 'Bloco sem link.'}`);
  ctx.videos = (ctx.videos || 0) + 1;
  const n = String(ctx.videos).padStart(2, '0');
  const dom = 'trv-' + (++treino.nVideo);
  return `<figure class="tre-video" id="${dom}" data-yt="${esc(id)}">
    <div class="tre-vstage">
      <img class="tre-vcapa" src="https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg" alt="" loading="lazy" onerror="this.remove()">
      <div class="tre-vframe"></div>
      <button class="tre-vgate" type="button" onclick="treVideoTocar('${dom}')" aria-label="Assistir${titulo ? ': ' + esc(titulo) : ''}">
        <i>${UI.ic('reproduzir')}</i></button>
    </div>
    <div class="tre-vbar"><i></i></div>
    <figcaption class="tre-vinfo"><span class="no">V${n}</span>
      <span class="ttl">${esc(titulo || 'Vídeo')}</span><span class="src">YouTube</span>
      <span class="vacts"><a class="btn ghost mini tre-vbtn" href="https://youtu.be/${esc(id)}" target="_blank" rel="noopener">Abrir no YouTube${UI.ic('externo')}</a></span>
    </figcaption></figure>`;
}
function treYtApi(){
  return treino.ytApi || (treino.ytApi = new Promise((ok, erro) => {
    if (window.YT?.Player) return ok(window.YT);
    const antes = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { antes?.(); ok(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { treino.ytApi = null; erro(new Error('o YouTube não respondeu')); };
    document.head.appendChild(s);
    setTimeout(() => erro(new Error('o YouTube demorou demais')), 9000);
  }));
}
/* um vídeo tocando por vez: dar play num pausa o outro */
function trePausarOutros(dom){
  Object.entries(treino.players).forEach(([k, p]) => { if (k !== dom) try { p.yt?.pauseVideo?.(); } catch(e){} });
}
function treVideoTocar(dom){
  const fig = document.getElementById(dom); if (!fig) return;
  const id = fig.dataset.yt, box = fig.querySelector('.tre-vframe');
  fig.classList.add('tocando');
  trePausarOutros(dom);
  const assento = document.createElement('div');
  box.innerHTML = ''; box.appendChild(assento);
  /* sem a API (rede fechada, bloqueador), o iframe simples ainda toca */
  const simples = () => { box.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${esc(id)}?autoplay=1&rel=0&playsinline=1&modestbranding=1"
    title="Vídeo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`; };
  treYtApi().then(YT => {
    if (!assento.isConnected) return;
    const p = { yt:null, poll:null };
    treino.players[dom] = p;
    p.yt = new YT.Player(assento, {
      videoId:id, host:'https://www.youtube-nocookie.com',
      playerVars:{ autoplay:1, rel:0, playsinline:1, modestbranding:1,
        ...(location.protocol.startsWith('http') ? { origin: location.origin } : {}) },
      events:{
        onReady: e => { e.target.playVideo(); },
        onStateChange: e => { if (e.data === 1) trePausarOutros(dom); },
        onError: () => { clearInterval(p.poll); simples(); }
      }
    });
    p.poll = setInterval(() => {
      if (!fig.isConnected){ clearInterval(p.poll); delete treino.players[dom]; return; }
      try { const d = p.yt.getDuration?.(), t = p.yt.getCurrentTime?.();
        if (d > 0) fig.querySelector('.tre-vbar i').style.width = Math.min(100, t / d * 100) + '%'; } catch(e){}
    }, 300);
  }).catch(simples);
}
function treVideosParar(){
  Object.values(treino.players).forEach(p => { clearInterval(p.poll); try { p.yt?.destroy?.(); } catch(e){} });
  treino.players = {};
}

/* ============================================================
   A ROTA
   ============================================================ */
async function pageTreinamentos(sub, sub2){
  const vez = ++treino.vez;
  treVideosParar();
  if (treino.ed && (treino.ed.sujoM || treino.ed.sujoC)) treEdSalvar();   /* saiu do editor com algo por gravar */
  const s = String(sub || '');
  /* as telas de quem gere chegam em arquivos próprios */
  const so = async (parte, f) => {
    if (!gereTreinamentos()) return treSemPermissao();
    if (typeof window[f[0]] !== 'function'){
      treCarregando();
      try { await treParte(parte); } catch(e){ if (treAqui(vez)) treFaltaBanco(e); return; }
      if (!treAqui(vez)) return;
    }
    return window[f[0]](...f.slice(1));
  };
  if (!s) return treParaVoce();
  if (s === 'todos') return treTodos();
  if (s === 'certificados') return treCertificados();
  if (s === 'certificado') return treVerificar(sub2);
  if (s === 'gestao'){ history.replaceState(null, '', location.pathname + '#/treinamentos/config'); return so('gestao', ['treGestao']); }
  if (s === 'novo') return so('gestao', ['treNovo']);
  if (s === 'config') return so('gestao', sub2 === 'geral' || sub2 === 'readme' ? ['treConfig', sub2] : ['treGestao']);
  if (/^nro-tre-\d{3,}$/i.test(s)){
    const cod = s.toUpperCase();
    if (sub2 === 'editar') return so('editor', ['treEditor', cod]);
    if (sub2 === 'acompanhamento') return so('gestao', ['treAcompanhamento', cod]);
    if (/^\d+$/.test(sub2 || '')) return treModulo(cod, +sub2);
    return treTreinamento(cod);
  }
  return treNaoAchou(s);
}
/* a resposta de uma tela que já saiu da frente não desenha por cima da nova */
const treAqui = vez => vez === treino.vez && /^#\/treinamentos(\/|$|\?)/.test(location.hash);
const treDeNovo = () => { const r = route(); return pageTreinamentos(r.sub, r.sub2); };
/* rota de quem gere, aberta por quem não gere: a primeira tela do
   espaço, sem porta fechada */
function treSemPermissao(){
  history.replaceState(null, '', location.pathname + '#/treinamentos');
  return treParaVoce();
}
function treNaoAchou(cod){
  $('#main').innerHTML = `<div class="n-superficie">${UI.vazio({ titulo:`Nenhum treinamento publicado com o código ${cod}.`,
    acaoHtml:'<a class="btn ghost" href="#/treinamentos/todos">Ver todos os treinamentos</a>' })}</div>`;
}
/* o lugar do que vem: o cabeçalho e as seções ficam, quando já se sabe quais */
const treCarregando = (topo = '') => { $('#main').innerHTML = `${topo}<div class="n-superficie" aria-busy="true">${UI.esqueleto(5)}</div>`; };
function treFaltaBanco(erro){
  const m = String(erro?.message || ''), falta = ['PGRST202', '42P01', '42883'].includes(erro?.code) || /does not exist|could not find|não respondeu|não devolveu/i.test(m);
  $('#main').innerHTML = `${UI.cab({ titulo:'Treinamentos' })}${UI.nota('erro', falta
    ? `<b>Os treinamentos ainda não estão no banco.</b> Falta aplicar a migração <code>db/v24_treinamentos.sql</code>. ${esc(m)}`
    : `<b>Os treinamentos não abriram.</b> Confira a conexão. ${esc(m)} <button type="button" class="btn ghost mini" onclick="treDeNovo()">Tentar de novo</button>`)}`;
}
/* as seções do espaço; as duas últimas são de quem gere */
function treNav(atual){
  const n = (treino.lista || []).filter(treDeve).length;
  return UI.secoes([['', 'Para você', '#/treinamentos', n || ''], ['todos', 'Todos', '#/treinamentos/todos'], ['certificados', 'Meus certificados', '#/treinamentos/certificados'],
    ...(gereTreinamentos() ? [['config', 'Gestão', '#/treinamentos/config'], ['geral', 'Configurações', '#/treinamentos/config/geral']] : [])], atual, 'Treinamentos');
}
/* o cabeçalho de cada seção, com as seções embaixo */
const treTopo = (titulo, guia, acoes, atual, info) => UI.cab({ titulo, guia, acoes, info }) + treNav(atual);
const treBotaoNovo = classe => gereTreinamentos() ? `<a class="btn ${classe || 'ghost'}" href="#/treinamentos/novo">${UI.ic('mais')}Novo treinamento</a>` : '';
async function treCarregarLista(){
  const { data, error } = await sb.rpc('treinamentos_meus');
  if (error || !Array.isArray(data)){ treino.erro = error || { message:'treinamentos_meus não devolveu a lista' }; return false; }
  treino.erro = null; treino.lista = data;
  state.treMeus = treino.lista;                 /* a casca usa no início e na busca */
  return true;
}
async function treConfigCarregar(){
  const { data } = await sb.from('treinamento_config').select('*').maybeSingle();
  treino.cfg = data || {};
  return treino.cfg;
}

/* ============================================================
   PARA VOCÊ: o que falta, e até quando vale o que já foi feito
   ============================================================ */
const treDeve = t => !!t.obrigatorio && t.situacao !== 'concluido';
const treDias = d => d ? Math.round((new Date(String(d).slice(0, 10) + 'T12:00') - new Date(new Date().toDateString())) / 864e5 - .5) : null;
/* o vencido na frente, depois a revisão nova, o começado e o que nem começou */
const TRE_ORDEM = ['vencido', 'nova_revisao', 'andamento', 'pendente', 'concluido'];
const treOrdena = (a, b) => TRE_ORDEM.indexOf(a.situacao) - TRE_ORDEM.indexOf(b.situacao) || String(a.vence_em || '9').localeCompare(String(b.vence_em || '9')) || a.codigo.localeCompare(b.codigo);
function treAcao(t){
  const s = t.situacao;
  return s === 'concluido' ? 'Rever' : s === 'andamento' ? 'Continuar' : (s === 'vencido' || s === 'nova_revisao') ? 'Refazer' : 'Começar';
}
/* a situação com a data ou a conta: é o "até quando" */
function treEstado(t){
  const s = t.situacao, dias = treDias(t.vence_em);
  if (s === 'andamento') return trePill(s, `${t.feitos || 0} de ${treConta(t.n_modulos || 0, 'módulo', 'módulos')}`);
  if (s === 'nova_revisao') return trePill(s, `Refazer na ${treRev(t.revisao)}`);
  if (s === 'vencido') return trePill(s, t.vence_em ? `Venceu em ${UI.dataCurta(t.vence_em)}` : 'Vencido');
  if (s === 'concluido' && t.vence_em) return dias <= 30 ? UI.estado('espera', dias <= 0 ? 'Vence hoje' : `Vence em ${treConta(dias, 'dia', 'dias')}`) : trePill(s, `Vale até ${UI.dataCurta(t.vence_em)}`);
  return trePill(s);
}
/* um treinamento em linha. solido: o primeiro da fila é a ação da tela */
function treCartao(t, solido){
  const n = t.n_modulos || 0, s = t.situacao, feito = s === 'concluido';
  return UI.item({ href:`#/treinamentos/${t.codigo}`, classe:'tre-item', quebra:true, dados:{ 'data-cod':t.codigo }, iconeHtml:UI.quadro('treinamento'), titulo:t.titulo,
    detalheHtml:feito ? treCod(t.codigo) : `${t.resumo ? `<span class="tre-item-r">${esc(t.resumo)}</span>` : ''}<span class="tre-item-m">${treCod(t.codigo)} ${esc([treConta(n, 'módulo', 'módulos'), treDuracao(t.carga_horaria_min), t.categoria].filter(Boolean).join(', '))}</span>`,
    fimHtml:`${treEstado(t)}${feito ? '' : `<a class="btn ${solido ? 'solid' : 'ghost'} mini" href="#/treinamentos/${esc(t.codigo)}" aria-label="${treAcao(t)}: ${esc(t.titulo)}">${treAcao(t)}</a>`}` });
}
async function treParaVoce(){
  const vez = treino.vez;
  if (!treino.lista) treCarregando(UI.cab({ titulo:'Treinamentos' }) + treNav(''));
  if (!await treCarregarLista()) return treAqui(vez) ? treFaltaBanco(treino.erro) : null;
  if (!treAqui(vez)) return;
  const L = [...treino.lista].sort(treOrdena);
  const obrig  = L.filter(treDeve);
  const andam  = L.filter(t => !t.obrigatorio && ['andamento', 'vencido', 'nova_revisao'].includes(t.situacao));
  const recom  = L.filter(t => t.obrigatorio === false && t.situacao === 'pendente');
  const feitos = L.filter(t => t.situacao === 'concluido');
  const venc = obrig.filter(t => t.situacao === 'vencido').length, perto = feitos.find(t => t.vence_em && treDias(t.vence_em) <= 60);
  const guia = [obrig.length ? `${treConta(obrig.length, 'obrigatório pendente', 'obrigatórios pendentes')}${venc ? `, ${treConta(venc, 'vencido', 'vencidos')}` : ''}.` : L.length ? 'Nenhum obrigatório pendente.' : '',
    perto ? `${perto.titulo} vence em ${UI.dataCurta(perto.vence_em)}.` : ''].filter(Boolean).join(' ');
  const primeiro = obrig[0] || andam[0];
  const sec = (tit, itens, info) => itens.length ? `<section class="n-secao tre-sec"><div class="n-secao-topo"><div class="n-tit"><h2>${tit}</h2>${UI.info(info, `Sobre ${tit}`)}</div></div>${UI.lista(itens.map(t => treCartao(t, t === primeiro)))}</section>` : '';
  const corpo = sec('Obrigatórios pendentes', obrig, obrig.some(t => t.situacao === 'vencido' || t.situacao === 'nova_revisao') ? 'O treinamento vencido, ou com revisão nova, recomeça do primeiro módulo.' : '')
    + sec('Por concluir', andam) + sec('Opcionais do seu grupo', recom);
  $('#main').innerHTML = `${treTopo('Treinamentos', guia, [treBotaoNovo()].filter(Boolean), '')}
    ${!treEu() ? UI.nota('atencao', 'Conta sem ficha da equipe: progresso e certificado não ficam guardados. Fale com o Departamento de Pessoal.') : ''}
    <div class="${feitos.length ? 'n-objeto' : ''}"><div class="tre-falta">${corpo || `<div class="n-superficie">${UI.vazio({ titulo:L.length ? 'Nenhum treinamento pendente.' : 'Nenhum treinamento publicado.',
        acaoHtml:L.length ? '<a class="btn ghost" href="#/treinamentos/todos">Ver todos os treinamentos</a>' : '' })}</div>`}</div>
      ${feitos.length ? `<aside class="n-lateral">${sec('Concluídos', feitos)}</aside>` : ''}</div>`;
}

/* ============================================================
   TODOS: o catálogo
   ============================================================ */
async function treTodos(){
  const vez = treino.vez;
  if (!treino.lista) treCarregando(treTopo('Todos os treinamentos', '', [], 'todos'));
  if (!await treCarregarLista()) return treAqui(vez) ? treFaltaBanco(treino.erro) : null;
  if (treAqui(vez)) treTodosDesenhar();
}
function treTodosDesenhar(){
  const cats = [...new Set(treino.lista.map(t => t.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  const nada = t => `<span class="tre-nada">${t}</span>`;
  $('#main').innerHTML = treTopo('Todos os treinamentos', '', [treBotaoNovo()].filter(Boolean), 'todos', 'Todos podem fazer qualquer treinamento, atribuído ou não.')
    + UI.tabela({ id:'tre-todos', rotulo:'Treinamentos publicados', linhas:treino.lista, chave:t => t.codigo, conta:['treinamento', 'treinamentos'], ordem:['titulo', 1], href:t => '#/treinamentos/' + t.codigo,
      busca:{ exemplo:'Código, título ou categoria', texto:t => [t.codigo, t.titulo, t.resumo, t.categoria].filter(Boolean).join(' ') },
      filtros:[cats.length > 1 && { chave:'cat', nome:'Categoria', todos:'Todas', opcoes:cats, valor:t => t.categoria },
        { chave:'sit', nome:'Situação', todos:'Todas', opcoes:Object.entries(TRE_SITUACAO).map(([k, v]) => [k, v[0]]), valor:t => t.situacao }].filter(Boolean),
      colunas:[
        { chave:'titulo', nome:'Treinamento', cel:'nome', valor:t => t.titulo, html:t => `<span class="tre-linha">${UI.quadro('treinamento')}<span><b>${esc(t.titulo)}</b><small>${treCod(t.codigo)}${t.resumo ? `<span class="tre-linha-r"> ${esc(t.resumo)}</span>` : ''}</small></span></span>` },
        { chave:'cat', nome:'Categoria', valor:t => t.categoria || '', html:t => t.categoria ? esc(t.categoria) : nada('Sem categoria') },
        { chave:'min', nome:'Carga horária', valor:t => t.carga_horaria_min || 0, html:t => esc([treDuracao(t.carga_horaria_min), treConta(t.n_modulos || 0, 'módulo', 'módulos')].filter(Boolean).join(', ')) },
        { chave:'obr', nome:'Para você', valor:t => t.obrigatorio === true ? 'Obrigatório' : t.obrigatorio === false ? 'Opcional' : '', html:t => treObrig(t.obrigatorio) || nada('Livre') },
        { chave:'sit', nome:'Situação', cel:'fim', valor:t => TRE_ORDEM.indexOf(t.situacao), html:treEstado }],
      vazio:{ titulo:'Nenhum treinamento publicado.' } });
}

/* ============================================================
   MEUS CERTIFICADOS
   ============================================================ */
async function treCertificados(){
  const vez = treino.vez;
  treCarregando(treTopo('Meus certificados', '', [], 'certificados'));
  const [ok, c] = await Promise.all([treCarregarLista(),
    treEu() ? sb.from('treinamento_conclusoes').select('*').eq('registro', treEu()).order('concluido_em', { ascending:false })
            : Promise.resolve({ data:[] })]);
  if (!treAqui(vez)) return;
  if (!ok) return treFaltaBanco(treino.erro);
  const lista = c.data || [];
  treino.conclusoes = lista;
  /* só o certificado da última conclusão responde por hoje; os outros são história */
  const estado = x => {
    const t = treino.lista.find(y => y.codigo === x.codigo);
    return t && t.certificado === x.certificado && t.situacao === 'concluido' ? UI.estado('aprovado', `Em dia${t.vence_em ? `, até ${UI.dataCurta(t.vence_em)}` : ''}`) : UI.estado('rascunho', 'Anterior');
  };
  $('#main').innerHTML = `${treTopo('Meus certificados', lista.length ? `${treConta(lista.length, 'certificado', 'certificados')}.` : '', [], 'certificados')}
    <div class="n-objeto"><div>${UI.secao({ titulo:'Certificados', corpoHtml:UI.lista(lista.map(x => UI.item({ classe:'tre-cert-tile', quebra:true, iconeHtml:UI.quadro('certificado'), titulo:x.titulo,
        detalheHtml:`<span class="tre-item-m">${esc([`${x.codigo} Rev. ${x.revisao}`, `concluído em ${treDataLonga(x.concluido_em)}`, x.nota != null ? `nota ${x.nota}%` : '', treDuracao(x.carga_horaria_min)].filter(Boolean).join(', '))}</span><span class="tre-item-m">Código ${treCod(x.certificado)}</span>`,
        fimHtml:`${estado(x)}<button type="button" class="n-bic" aria-label="Copiar o código ${esc(x.certificado)}" data-dica="Copiar o código" onclick="copiar('${esc(x.certificado)}')">${UI.ic('copiar')}</button>
          <button type="button" class="btn ghost mini" aria-label="Baixar PDF do certificado de ${esc(x.titulo)}" onclick="treBaixarCertificado('${esc(x.certificado)}', this)">${UI.ic('baixar')}Baixar PDF</button>` })),
        UI.vazio({ titulo:'Nenhum certificado.', acaoHtml:'<a class="btn ghost" href="#/treinamentos">Ver treinamentos</a>' })) })}</div>
      <aside class="n-lateral">${treConferirHTML()}</aside></div>`;
}
const treConferirHTML = cod => UI.secao({ titulo:'Conferir certificado', corpoHtml:`<form class="tre-conferir" onsubmit="event.preventDefault();treConferir()">
  ${UI.campo({ id:'tre-cc', rotulo:'Código', valor:cod, exemplo:'CERT-XXXX-XXXX', info:'O código fica no rodapé do certificado.', extra:{ autocomplete:'off', spellcheck:'false' } })}
  <button class="btn ghost">Conferir</button></form>` });
function treConferir(){
  const c = $('#tre-cc').value.trim();
  UI.erroNoCampo('tre-cc', '');
  if (!c) return UI.erroNoCampo('tre-cc', 'Informe o código do certificado.');
  location.hash = '#/treinamentos/certificado/' + encodeURIComponent(c);
}
async function treVerificar(cod){
  const vez = treino.vez, cab = UI.cab({ voltar:['Meus certificados', '#/treinamentos/certificados'], titulo:'Conferir certificado' });
  treCarregando(cab);
  const { data, error } = await sb.rpc('treinamento_certificado', { p_codigo: cod || '' });
  if (!treAqui(vez)) return;
  const ok = !error && data?.status === 'ok';
  $('#main').innerHTML = `${cab}<div class="n-coluna">
    ${ok ? `<section class="n-superficie tre-verif-cert${data.em_dia ? ' ok' : ''}">
        ${data.em_dia ? UI.estado('aprovado', 'Certificado válido') : UI.estado('rascunho', 'Certificado da equipe, fora do prazo ou de outra revisão')}
        <h2>${esc(data.nome)}</h2>
        <p>Concluiu <b>${esc(data.titulo)}</b>, ${esc(data.codigo)} Rev. ${esc(data.revisao)}, em ${esc(treDataLonga(data.concluido_em))}.</p>
        ${UI.pares([['Código', treCod(data.certificado)], ['Carga horária', esc(treDuracao(data.carga_horaria_min))], ['Nota', data.nota != null ? data.nota + '%' : ''],
          ['Hoje', data.em_dia ? 'Em dia' + (data.vence_em ? ' até ' + esc(fmtD(data.vence_em)) : '')
            : data.revisao_atual && data.revisao_atual !== data.revisao ? `A revisão atual do treinamento é a ${esc(data.revisao_atual)}` : 'Vencido']])}</section>`
      : UI.nota('erro', `<b>Nenhum certificado com o código ${esc(cod || '')}.</b> O formato é CERT-XXXX-XXXX, com números e letras de A a F.`)}
    ${treConferirHTML(ok ? '' : cod)}</div>`;
}

/* ============================================================
   UM TREINAMENTO: o programa e onde você está
   ============================================================ */
async function treCarregarAtual(cod, forcar){
  if (!forcar && treino.atual?.treinamento?.codigo === cod) return true;
  const { data, error } = await sb.rpc('treinamento_conteudo', { p_codigo: cod });
  if (error){ treino.erro = error; return false; }
  if (data?.status !== 'ok'){ treino.atual = null; return null; }
  treino.atual = data;
  return true;
}
function treModInfo(m){
  const corpo = String(m.corpo || '');
  const v = (corpo.match(/```\s*(video|youtube)\b/gi) || []).length;
  const q = m.verificacao?.questoes?.length || 0;
  return { v, q };
}
/* o que há no módulo além do texto */
const treModTags = m => { const x = treModInfo(m); return [x.v && treConta(x.v, 'vídeo', 'vídeos'), x.q && `${x.v ? 'v' : 'V'}erificação com ${treConta(x.q, 'questão', 'questões')}`].filter(Boolean).join(', '); };
const treAndou = (feitos, de) => `<div class="tre-prog">${UI.partes([[feitos, 'ok', feitos === 1 ? 'módulo feito' : 'módulos feitos'], [de - feitos, 'falta', 'pendentes']])}<span>${feitos} de ${treConta(de, 'módulo', 'módulos')}</span></div>`;
const treP2 = n => String(n).padStart(2, '0');
async function treTreinamento(cod){
  const vez = treino.vez, volta = { voltar:['Treinamentos', '#/treinamentos'] };
  treCarregando(UI.cab({ ...volta, titulo:(treino.lista || []).find(t => t.codigo === cod)?.titulo || cod }));
  const r = await treCarregarAtual(cod, true);
  if (!treAqui(vez)) return;
  if (r === false) return treFaltaBanco(treino.erro);
  if (r === null) return treNaoAchou(cod);
  const a = treino.atual, t = a.treinamento, mods = a.modulos || [], feitos = new Set(a.feitos || []), n = mods.filter(m => feitos.has(m.id)).length;
  const s = a.situacao, prox = mods.findIndex(m => !feitos.has(m.id)), k = a.conclusao, ir = `#/treinamentos/${esc(t.codigo)}/${prox >= 0 ? prox + 1 : 1}`;
  const aviso = k && s === 'concluido' ? UI.nota('ok', `<b>Concluído em ${esc(treDataLonga(k.concluido_em))}</b>, na Rev. ${esc(k.revisao)}${k.nota != null ? `, com nota ${k.nota}%` : ''}. ${k.vence_em ? `Vale até ${esc(fmtD(k.vence_em))}.` : 'Não vence.'}`)
    : s === 'vencido' ? UI.nota('erro', `<b>Venceu${k?.vence_em ? ' em ' + esc(fmtD(k.vence_em)) : ''}.</b> Refaça os módulos para ficar em dia.`)
    : s === 'nova_revisao' ? UI.nota('atencao', `<b>A Rev. ${esc(t.revisao)} exige que todos refaçam.</b>${t.notas_revisao ? ` ${esc(t.notas_revisao)}` : ''}`) : '';
  const acao = s === 'vencido' ? `<button type="button" class="btn solid" onclick="treRecomecar()">${UI.ic('refazer')}Refazer</button>`
    : s === 'concluido' && k ? `<a class="btn ghost" href="#/treinamentos/${esc(t.codigo)}/1">Rever do começo</a><button type="button" class="btn solid" onclick="treBaixarCertificado('${esc(k.certificado)}', this)">${UI.ic('baixar')}Baixar certificado</button>`
    : mods.length ? `<a class="btn solid" href="${ir}">${prox < 0 ? 'Rever do começo' : n ? `Continuar no módulo ${prox + 1}` : 'Começar'}</a>` : '';
  const verifica = mods.some(m => m.verificacao), notas = t.notas_revisao && t.revisao !== 'A' && s !== 'nova_revisao';
  $('#main').innerHTML = UI.cab({ ...volta, titulo:t.titulo, guia:t.resumo, meta:[treCod(t.codigo), `<span>${esc(treRev(t.revisao))}</span>`, trePill(s), treObrig(a.obrigatorio)].filter(Boolean),
      acoes:[gereTreinamentos() ? `<a class="btn ghost" href="#/treinamentos/${esc(t.codigo)}/editar">${UI.ic('editar')}Editar</a><a class="btn ghost" href="#/treinamentos/${esc(t.codigo)}/acompanhamento">${UI.ic('pessoas')}Acompanhamento</a>` : '', acao].filter(Boolean) })
    + `${aviso}<div class="n-objeto"><div>${UI.secao({ titulo:'Programa', id:'tre-programa',
        acaoHtml:s === 'concluido' ? `<button type="button" class="btn mini" onclick="treRecomecar()">${UI.ic('refazer')}Recomeçar</button>` : '',
        corpoHtml:`${treAndou(n, mods.length)}<ol class="tre-mods">${mods.map((m, i) => { const f = feitos.has(m.id), tg = treModTags(m);
          return `<li class="${f ? 'feito' : ''}${i === prox ? ' prox' : ''}"><a href="#/treinamentos/${esc(t.codigo)}/${i + 1}"><span class="n">${f ? UI.ic('visto') : i + 1}</span>
            <span class="tx"><span class="tt">${esc(m.titulo)}</span>${tg ? `<small>${tg}</small>` : ''}</span>${f ? '<span class="sr">concluído</span>' : i === prox && n ? '<span class="agora">Você está aqui</span>' : ''}</a></li>`; }).join('')}</ol>` })}</div>
      <aside class="n-lateral">${UI.secao({ titulo:'Sobre', corpoHtml:UI.pares([['Módulos', mods.length], ['Categoria', esc(t.categoria || '')], ['Carga horária', esc(treDuracao(t.carga_horaria_min))], verifica && ['Nota mínima', `${t.nota_minima}%`],
          ['Validade', t.validade_meses ? treConta(t.validade_meses, 'mês', 'meses') : 'Não vence'], ['Responsável', esc(t.responsavel_nome || '')], ['Publicado em', esc(fmtD(t.publicado_em))]]) })}
        ${notas ? UI.secao({ titulo:`Mudanças da Rev. ${t.revisao}`, corpoHtml:`<p>${esc(t.notas_revisao)}</p>` }) : ''}</aside></div>`;
}
async function treRecomecar(){
  const t = treino.atual?.treinamento; if (!t) return;
  if (!treEu()) return toast(MOTIVO_RPC.sem_registro, true);
  if (!await NRO.perguntar({ titulo:'Recomeçar o treinamento?', texto:`Os módulos de ${t.titulo} voltam a ficar pendentes. Os certificados já emitidos continuam válidos no seu perfil.`, botao:'Recomeçar' })) return;
  const { data, error } = await sb.rpc('treinamento_recomecar', { p_id: t.id });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível recomeçar'), true);
  treino.lista = null; treino.atual = null;
  const h = `#/treinamentos/${t.codigo}/1`;
  location.hash === h ? treDeNovo() : location.hash = h;
}

/* ============================================================
   UM MÓDULO: o corpo, os links e a verificação
   ============================================================ */
async function treModulo(cod, n){
  const vez = treino.vez;
  if (treino.atual?.treinamento?.codigo !== cod) treCarregando(UI.cab({ voltar:['Treinamentos', '#/treinamentos'], titulo:cod }));
  const r = await treCarregarAtual(cod);
  if (!treAqui(vez)) return;
  if (r === false) return treFaltaBanco(treino.erro);
  if (r === null) return treNaoAchou(cod);
  const a = treino.atual, t = a.treinamento, mods = a.modulos || [];
  if (n < 1 || n > mods.length){ history.replaceState(null, '', `#/treinamentos/${cod}`); return treTreinamento(cod); }
  const m = mods[n - 1], feitos = new Set(a.feitos || []), feito = feitos.has(m.id), nf = mods.filter(x => feitos.has(x.id)).length;
  const res = a.respostas?.[m.id], qs = m.verificacao?.questoes || [], casa = `#/treinamentos/${esc(t.codigo)}`;
  treino.vf = {};
  const ctx = { videos:0 };
  $('#main').innerHTML = UI.cab({ voltar:[t.titulo, '#/treinamentos/' + t.codigo], titulo:m.titulo,
      meta:[`<span>Módulo ${n} de ${mods.length}</span>`, `<span id="tre-m-feito">${feito ? UI.estado('aprovado', 'Concluído') : ''}</span>`] })
    + (a.situacao === 'vencido' ? UI.nota('atencao', `Treinamento vencido: concluir este módulo não renova o certificado. <button type="button" class="btn ghost mini" onclick="treRecomecar()">Recomeçar</button>`) : '')
    + `<div class="tre-player">
    <aside class="n-superficie tre-lado" aria-label="Módulos do treinamento">${treAndou(nf, mods.length)}
      <ol class="tre-mods mini">${mods.map((x, i) => `<li class="${feitos.has(x.id) ? 'feito' : ''}${i === n - 1 ? ' atual' : ''}">
        <a href="${casa}/${i + 1}"${i === n - 1 ? ' aria-current="page"' : ''}><span class="n">${feitos.has(x.id) ? UI.ic('visto') : i + 1}</span><span class="tx"><span class="tt">${esc(x.titulo)}</span></span></a></li>`).join('')}</ol></aside>
    <div class="tre-conteudo">
      <article class="n-superficie"><div class="tre-md">${treMd(m.corpo, ctx) || '<p class="tre-nada">Módulo sem texto.</p>'}</div>
        ${(m.links || []).length ? `<section class="tre-links"><h2>Links relacionados</h2>${UI.lista(m.links.map(treLinkCartao))}</section>` : ''}</article>
      ${qs.length ? treVerificacaoHTML(m, qs, res, t) : ''}
      <nav class="tre-passos" aria-label="Módulos vizinhos">
        ${n > 1 ? `<a class="btn ghost" href="${casa}/${n - 1}">${UI.ic('voltar')}<span class="tre-corta">${esc(mods[n - 2].titulo)}</span></a>` : ''}
        ${n < mods.length ? `<a class="btn ghost tre-vai" href="${casa}/${n + 1}"><span class="tre-corta">${esc(mods[n].titulo)}</span>${UI.ic('ir')}</a>` : `<a class="btn ghost tre-vai" href="${casa}">Ver o programa</a>`}
        ${!qs.length && !feito ? `<button type="button" class="btn solid" id="tre-concluir" onclick="treConcluirModulo()">${UI.ic('visto')}${n < mods.length ? 'Concluir e seguir' : 'Concluir o módulo'}</button>` : ''}</nav>
    </div></div>`;
  treino.modAtual = { n, id:m.id };
}
function treLinkCartao(k){
  const h = treHref(k.url), ext = h?.tipo === 'externo';
  const onde = !h ? 'Link inválido' : h.tipo === 'arquivo' ? `${h.codigo}, em Arquivos` : h.tipo === 'treinamento' ? `${h.codigo}, em Treinamentos`
    : h.tipo === 'portal' ? 'No portal' : (() => { try { return new URL(h.href).hostname.replace(/^www\./, ''); } catch(e){ return 'Fora do portal'; } })();
  const nome = k.titulo || k.url;
  return UI.item({ classe:'tre-link', iconeHtml:UI.quadro(!h || ext ? 'link' : h.tipo === 'treinamento' ? 'treinamento' : h.tipo === 'arquivo' ? 'documento' : 'link'),
    tituloHtml:h ? `<a class="n-cobre" href="${esc(h.href)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${esc(nome)}</a>` : esc(nome),
    detalheHtml:`${k.descricao ? `${esc(k.descricao)}. ` : ''}<span class="go">${esc(onde)}</span>`, fimHtml:UI.ic(ext ? 'externo' : 'ir') });
}
function treVerificacaoHTML(m, qs, res, t){
  const ja = res?.aprovado;
  return `<section class="n-secao tre-verif" id="tre-verif"><div class="n-secao-topo"><div class="n-tit"><h2>Verificação de conhecimento</h2>${UI.info('A questão só conta com todas as respostas certas. As tentativas são livres, e vale a melhor nota.', 'Sobre Verificação de conhecimento')}</div>
      <span class="tre-conta">${ja ? `Aprovado com ${res.melhor_nota}%` : `${treConta(qs.length, 'questão', 'questões')}, mínimo de ${t.nota_minima}%`}</span></div>
    <ol class="tre-qs">${qs.map((q, j) => `<li class="n-miolo tre-q" data-q="${esc(q.id)}">
      <div class="tre-q-en" id="tre-e-${j}"><span class="n">${j + 1}</span><div>${treInline(q.enunciado).replace(/\n/g, '<br>')}
        <small class="tre-q-dica">${TRE_TIPOS[q.tipo]?.dica || ''}</small></div><span class="tre-q-res" aria-live="polite"></span></div>
      <div class="tre-ops" role="group" aria-labelledby="tre-e-${j}">${q.tipo === 'vf'
        ? (q.opcoes || []).map(o => `<div class="tre-vf" data-o="${esc(o.id)}"><span class="tx">${treInline(o.texto)}</span><span class="era"></span>
            <span class="n-recorte" role="group" aria-label="Verdadeira ou falsa">
              <button type="button" data-v="1" aria-pressed="false" onclick="treVF(this)">Verdadeira</button>
              <button type="button" data-v="0" aria-pressed="false" onclick="treVF(this)">Falsa</button></span></div>`).join('')
        : (q.opcoes || []).map(o => `<label class="tre-op" data-o="${esc(o.id)}"><input type="${q.tipo === 'multipla' ? 'checkbox' : 'radio'}"
            name="tre-${esc(q.id)}" value="${esc(o.id)}"><span>${treInline(o.texto)}</span><span class="era"></span></label>`).join('')}</div>
      <div class="tre-q-exp" hidden></div></li>`).join('')}</ol>
    <div class="tre-envio"><div class="tre-res" id="tre-res" role="status"></div><div class="n-acoes"><button type="button" class="btn solid" id="tre-enviar" onclick="treEnviar()">Enviar respostas</button></div></div></section>`;
}
/* os ids vêm de data-*, nunca de dentro do onclick: um id escrito à mão
   não vira código na tela de quem faz o treinamento */
function treVF(bt){
  const q = bt.closest('.tre-q').dataset.q, o = bt.closest('.tre-vf').dataset.o, v = bt.dataset.v === '1';
  (treino.vf[q] ||= {})[o] = v;
  bt.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === bt));
}
function treRespostas(){
  const out = {};
  document.querySelectorAll('#tre-verif .tre-q').forEach(li => {
    const q = li.dataset.q;
    if (li.querySelector('.tre-vf')) out[q] = { ...(treino.vf[q] || {}) };
    else out[q] = [...li.querySelectorAll('input:checked')].map(i => i.value);
  });
  return out;
}
async function treEnviar(){
  const a = treino.atual, t = a.treinamento, mid = treino.modAtual?.id;
  if (!treEu()) return toast(MOTIVO_RPC.sem_registro, true);
  const resp = treRespostas();
  const faltam = Object.entries(resp).filter(([, v]) => Array.isArray(v) ? !v.length : false).length
    + [...document.querySelectorAll('#tre-verif .tre-vf')].filter(el => treino.vf[el.closest('.tre-q').dataset.q]?.[el.dataset.o] === undefined).length;
  if (faltam && !await NRO.perguntar({ titulo:'Enviar com respostas em branco?', texto:`${faltam === 1 ? 'Uma resposta está' : `${faltam} respostas estão`} em branco, e em branco conta como errada.`, botao:'Enviar assim' })) return;
  const bt = $('#tre-enviar'); if (bt){ bt.disabled = true; bt.setAttribute('aria-busy', 'true'); }
  const { data, error } = await sb.rpc('treinamento_responder', { p_id: t.id, p_modulo: mid, p_respostas: resp });
  if (bt){ bt.disabled = false; bt.removeAttribute('aria-busy'); }
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível enviar as respostas'), true);
  const erradas = new Set(data.erradas || []);
  document.querySelectorAll('#tre-verif .tre-q').forEach(li => {
    const q = li.dataset.q, g = data.gabarito?.[q], errou = erradas.has(q);
    li.classList.toggle('errada', errou);
    li.classList.toggle('certa', !!data.aprovado && !errou);
    li.querySelector('.tre-q-res').innerHTML = errou ? UI.estado('recusado', 'Errada') : data.aprovado ? UI.estado('aprovado', 'Certa') : '';
    li.querySelectorAll('.tre-op, .tre-vf').forEach(el => { el.classList.remove('e-certa', 'e-errada'); el.querySelector('.era').textContent = ''; });
    if (g){
      if (g.corretas) li.querySelectorAll('.tre-op').forEach(el => {
        const c = g.corretas.includes(el.dataset.o), marc = el.querySelector('input').checked;
        el.classList.toggle('e-certa', c); el.classList.toggle('e-errada', marc && !c); if (c) el.querySelector('.era').textContent = 'Correta'; });
      if (g.vf) li.querySelectorAll('.tre-vf').forEach(el => {
        const c = g.vf[el.dataset.o], bem = treino.vf[q]?.[el.dataset.o] === c; el.classList.add(bem ? 'e-certa' : 'e-errada');
        if (!bem) el.querySelector('.era').textContent = c ? 'Era verdadeira' : 'Era falsa'; });
      const ex = li.querySelector('.tre-q-exp');
      if (g.explicacao){ ex.innerHTML = `<b>Explicação:</b> ${treInline(g.explicacao)}`; ex.hidden = false; }
    }
  });
  const el = $('#tre-res');
  el.className = 'tre-res ' + (data.aprovado ? 'ok' : 'bad');
  el.innerHTML = UI.nota(data.aprovado ? 'ok' : 'atencao', data.aprovado
    ? `<b>Aprovado com ${data.nota}%</b>, ${data.acertos} de ${data.total}.`
    : `<b>${data.acertos} de ${data.total} (${data.nota}%)</b>. O mínimo é ${data.nota_minima}%. Corrija as questões marcadas e envie de novo.`);
  a.feitos = data.feitos || a.feitos;
  a.situacao = data.situacao;
  (a.respostas ||= {})[mid] = { ...(a.respostas[mid] || {}), aprovado: data.aprovado || a.respostas[mid]?.aprovado,
    melhor_nota: Math.max(data.nota, a.respostas[mid]?.melhor_nota || 0) };
  treino.lista = null;
  if (data.aprovado) treAtualizarLado();
  if (data.certificado && data.situacao === 'concluido') treParabens(data.certificado);
  else if (data.aprovado) treSeguir();
}
async function treConcluirModulo(){
  const a = treino.atual, t = a.treinamento, mid = treino.modAtual?.id, bt = $('#tre-concluir');
  if (!treEu()) return toast(MOTIVO_RPC.sem_registro, true);
  if (bt){ bt.disabled = true; bt.setAttribute('aria-busy', 'true'); }
  const { data, error } = await sb.rpc('treinamento_concluir_modulo', { p_id: t.id, p_modulo: mid });
  if (bt){ bt.disabled = false; bt.removeAttribute('aria-busy'); }
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível concluir o módulo'), true);
  a.feitos = data.feitos || a.feitos; a.situacao = data.situacao; treino.lista = null;
  if (data.certificado && data.situacao === 'concluido'){ bt?.remove(); return treParabens(data.certificado); }
  const n = treino.modAtual.n;
  let prox = a.modulos.findIndex((m, i) => i >= n && !a.feitos.includes(m.id));
  if (prox < 0) prox = a.modulos.findIndex(m => !a.feitos.includes(m.id));
  if (prox < 0 || prox === n - 1) return treModulo(t.codigo, n);
  location.hash = `#/treinamentos/${t.codigo}/${prox + 1}`;
}
function treAtualizarLado(){
  const a = treino.atual, f = new Set(a.feitos || []), lado = document.querySelector('.tre-lado');
  if (!lado) return;
  lado.querySelectorAll('.tre-mods li').forEach((li, i) => {
    const feito = f.has(a.modulos[i]?.id);
    li.classList.toggle('feito', feito);
    if (feito) li.querySelector('.n').innerHTML = UI.ic('visto');
  });
  lado.querySelector('.tre-prog').outerHTML = treAndou(a.modulos.filter(m => f.has(m.id)).length, a.modulos.length);
  const m = $('#tre-m-feito'); if (m && f.has(treino.modAtual?.id)) m.innerHTML = UI.estado('aprovado', 'Concluído');
}
function treSeguir(){
  const a = treino.atual, n = treino.modAtual.n, t = a.treinamento;
  let prox = a.modulos.findIndex((m, i) => i >= n && !(a.feitos || []).includes(m.id));
  if (prox < 0) prox = a.modulos.findIndex(m => !(a.feitos || []).includes(m.id));
  const acts = $('#tre-verif .n-acoes');
  if (acts && prox >= 0 && !acts.querySelector('.tre-prox')){
    /* passou: seguir é a ação da tela, e enviar de novo vira a segunda */
    const e = $('#tre-enviar'); e.className = 'btn ghost'; e.textContent = 'Enviar de novo';
    acts.insertAdjacentHTML('beforeend', `<a class="btn solid tre-prox" href="#/treinamentos/${esc(t.codigo)}/${prox + 1}">Ir para o módulo ${prox + 1}</a>`);
    acts.querySelector('.tre-prox').focus();
  }
}
function treParabens(cert){
  const t = treino.atual.treinamento;
  abreModal(`<div class="tre-fim">${UI.quadro('certificado')}<h3>Treinamento concluído</h3>
    <p>${esc(t.titulo)}, ${esc(t.codigo)} Rev. ${esc(t.revisao)}.</p>
    <p>Certificado ${treCod(cert)}</p></div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal();location.hash='#/treinamentos'">Ver treinamentos</button>
      <button type="button" class="btn solid" onclick="treBaixarCertificado('${esc(cert)}', this)">${UI.ic('baixar')}Baixar certificado</button></div>`);
  treAtualizarLado();
}

/* ============================================================
   O CERTIFICADO, em PDF
   A ficha da pessoa (mod-gestao.js) também chama. O desenho chega só
   na primeira vez que alguém baixa.
   ============================================================ */
async function treBaixarCertificado(codigo, bt){
  if (bt){ bt.disabled = true; bt.setAttribute('aria-busy', 'true'); }
  try {
    const [c] = await Promise.all([sb.from('treinamento_conclusoes').select('*').eq('certificado', codigo).maybeSingle(),
      treino.cfg ? null : treConfigCarregar(), treParte('certificado')]);
    if (c.error) throw c.error;
    if (!c.data) throw new Error('certificado não encontrado');
    await treCertificadoPDF(c.data, treino.cfg);
  } catch(e){ falha(e, 'Não foi possível gerar o certificado'); }
  finally { if (bt){ bt.disabled = false; bt.removeAttribute('aria-busy'); } }
}

/* A busca dos treinamentos mora na casca: é ela que lê a lista no
   login (o início precisa dela), e treCarregarLista a mantém em dia
   em state.treMeus. */
