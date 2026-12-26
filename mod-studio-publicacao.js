/* ============================================================
   MÓDULO · STUDIO: a página de uma publicação e as artes prontas
   Sob demanda, chamado pelo mod-studio (que tem os dados, o plano e as
   regras de mudança de situação).

     #/studio/POST-14   a arte, o plano, a aprovação e o histórico

   As artes prontas (2.31.0) entram como estão: nada aqui redesenha imagem.
   ============================================================ */

/* o que quem publica precisa lembrar, por rede */
const ST_COMO = {
  instagram: ['Subir todas as imagens no mesmo post, na ordem.',
              'Collab: na tela de publicar, “Marcar pessoas” e depois “Convidar colaborador”. A outra conta precisa aceitar.',
              'Texto alternativo: em “Configurações avançadas”, “Escrever texto alternativo”.'],
  linkedin:  ['Documento: subir o PDF em “Adicionar documento”, com um título.',
              'Link no primeiro comentário, logo após publicar; no corpo, reduz o alcance.',
              'Marcar as páginas parceiras com @ no texto.'],
  youtube:   ['Miniatura: em “Detalhes”, “Miniatura”.', 'Tela final: importar do vídeo ou posicionar os elementos sobre os espaços da arte.'],
  tiktok:    ['Capa: “Enviar capa” ao publicar o vídeo.'],
  x:         ['Até 280 caracteres: cortar a legenda se passar.'],
  facebook:  ['Programar pela Meta Business Suite junto com o Instagram.'],
  whatsapp:  ['O quadrado aparece inteiro na conversa. Enviar a imagem primeiro e o texto depois.'],
  site:      ['Enviar a imagem e o texto a quem cuida do site.']
};
const ST_ACOES = { criou:'criou', moveu:'moveu', agendou:'marcou a data', versao:'salvou a arte', responsavel:'passou a responsabilidade para', aprovou:'aprovou', devolveu:'devolveu:' };
/* o banco escreve "Em produção → Em aprovação" */
const stHistTexto = x => { const d = String(x.detalhe || ''), [de, para] = d.split(' → '); return `${ST_ACOES[x.acao] || x.acao}${!d ? '' : para ? ` de “${de}” para “${para}”` : x.acao === 'criou' ? ` em “${d}”` : ' ' + d}`; };
const ST_ARTE_NOME = pub => !pub.imagens?.length ? ['Criar a arte', 'Subir artes prontas'] : pub.peca ? ['Editar a arte', 'Trocar por artes prontas'] : ['Fazer no criador', 'Trocar as artes'];

async function stPublicacao(cod){
  const h = location.hash, id = studioM.pubs.find(x => x.codigo === cod)?.id || '00000000-0000-0000-0000-000000000000';
  const [p, a, hs] = await Promise.all([
    sb.from('studio_publicacoes').select('*').eq('codigo', cod).maybeSingle(),
    sb.from('studio_aprovacoes').select('*').eq('publicacao_id', id).order('criado_em'),
    sb.from('studio_historico').select('*').eq('publicacao_id', id).order('criado_em', { ascending:false })
  ]);
  if (location.hash !== h) return;
  const pub = p.data;
  if (p.error){ $('#main').innerHTML = stTopo(cod, { acoes:[] }) + stFalhou('A publicação não carregou.', p.error); return; }
  if (!pub) return stNaoAchou(cod);
  studioM.atual = pub;
  const aprov = a.data || [], hist = hs.data || [], im = pub.imagens || [], texto = pub.formato === 'texto', arquivada = pub.status === 'arquivada';
  const validas = aprov.filter(x => x.versao === pub.versao && x.decisao === 'aprovada');
  const at = ST_COLUNAS.indexOf(pub.status), como = (pub.redes || []).filter(r => ST_COMO[r]), [fazer, subir] = ST_ARTE_NOME(pub);
  const arteBts = solido => `<a class="btn ${solido ? 'solid' : 'ghost'}" href="#/studio/${esc(pub.codigo)}/arte">${UI.ic('imagem')}${fazer}</a><button type="button" class="btn ghost" onclick="stModalArtes('${pub.id}')">${UI.ic('subir')}${subir}</button>`;
  $('#main').innerHTML = UI.cab({ voltar:['Quadro de publicações', '#/studio'], titulo:pub.titulo,
      meta:[`<span class="n-cod">${esc(pub.codigo)}</span>`, stEstado(pub.status), ...[studioTipo(pub.categoria)?.[1], STUDIO_FORMATOS[pub.formato], stRedes(pub.redes), pub.data_publicacao ? stQuando(pub.data_publicacao) : 'Sem data'].filter(Boolean).map(x => `<span>${esc(x)}</span>`)],
      acoes:[im.length && !texto ? arteBts(false) : '', `<button type="button" class="n-bic" aria-haspopup="menu" aria-label="Outras ações" onclick="stPubMenu(this)">${UI.ic('opcoes')}</button>`] })
    + (arquivada ? UI.nota('neutra', 'Arquivada: fora do quadro e do calendário.') : UI.caminho(ST_COLUNAS.map((s, i) => ({ nome:stRotStatus(s), situacao:i < at || pub.status === 'publicada' ? 'feito' : i === at ? 'agora' : 'falta' })), 'Etapas da publicação'))
    + `<div class="n-objeto st-pub">
      ${UI.secao({ id:'st-arte', titulo:'Arte', acaoHtml:im.length ? `<span class="n-n">${im.length} ${im.length === 1 ? 'imagem' : 'imagens'}${pub.versao > 1 ? `, versão ${pub.versao}` : ''}</span>` : '',
        corpoHtml:`<div id="st-arte-corpo">${im.length ? '<div class="st-carrossel espera" aria-hidden="true"></div>' : texto ? '<p class="n-ajuda">Publicação só de texto.</p>' : UI.vazio({ titulo:'Publicação sem arte.', acaoHtml:arteBts(true) })}</div>` })}
    <aside class="n-lateral">
      ${arquivada ? '' : stAprovHTML(pub, validas, aprov)}
      ${como.length || pub.colaboradores || pub.notas ? UI.secao({ titulo:'Instruções para publicar', corpoHtml:`<div class="st-como">
          ${pub.notas ? `<p class="st-nota">${esc(pub.notas)}</p>` : ''}${pub.colaboradores ? UI.pares([['Convidar ou marcar', esc(pub.colaboradores)]]) : ''}
          ${como.map(r => `<h3>${esc(STUDIO_REDES[r].l)}</h3><ul>${ST_COMO[r].map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}</div>` }) : ''}
      ${UI.secao({ titulo:'Histórico', id:'st-hist', corpoHtml:hist.length ? UI.tempo(hist.map(x => ({ autor:{ nome:x.nome || 'Portal', registro:x.registro }, quando:x.criado_em,
          textoHtml:`<b>${esc(x.nome || 'Portal')}</b> ${esc(stHistTexto(x))}` }))) : '<p class="n-ajuda">Nenhum registro.</p>' })}</aside>
      ${UI.secao({ titulo:'Plano', acaoHtml:`<button type="button" class="btn ghost mini" onclick="copiar($('#sp-legenda').value)">${UI.ic('copiar')}Copiar a legenda</button>`,
        corpoHtml:`${pub.status === 'pronta' ? UI.nota('atencao', 'Mudar a legenda devolve a publicação para aprovação.') : ''}${stPlanoHTML(pub)}
          <div class="n-acoes"><button type="button" class="btn ghost" onclick="NRO.ocupado(this,()=>stSalvarPlano('${pub.id}'))">Salvar plano</button></div>` })}</div>`;
  stPlanoLigar();
  if (im.length) stArte(pub);
}
function stPubMenu(bt){
  const pub = studioM.atual, arq = pub.status === 'arquivada';
  NRO.menu(bt, [{ texto:'Mudar a data', icone:'calendario', fazer:() => stModalData(pub.id) }, { texto:'Copiar link', icone:'link', fazer:() => copiar(location.href) },
    arq ? { texto:'Desarquivar', icone:'desfazer', fazer:() => stMover(pub.id, 'ideia') } : { texto:'Arquivar', icone:'arquivar', fazer:() => stArquivar(pub.id) },
    ...(pub.criado_por === stEu() || podeAprovarStudio() ? ['-', { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => stExcluir(pub.id) }] : [])]);
}
async function stArquivar(id){
  if (!await NRO.perguntar({ titulo:'Arquivar a publicação?', texto:'Ela sai do quadro e do calendário. A página continua no mesmo endereço.', botao:'Arquivar' })) return;
  await stMover(id, 'arquivada');
}

/* ---------------- a aprovação ---------------- */
function stAprovHTML(pub, validas, todas){
  const min = stMin(), eu = stEu(), nomes = validas.map(v => v.nome).join(', '), sem = !pub.imagens?.length && pub.formato !== 'texto';
  let h = '';
  if (pub.status === 'ideia' || pub.status === 'producao'){
    const dev = todas.filter(x => x.decisao === 'devolvida').at(-1);
    h = `${dev ? UI.nota('atencao', `<b>Devolvida por ${esc(dev.nome)}</b><p>${esc(dev.parecer || '')}</p>`) : ''}
      <div class="n-acoes"><button type="button" class="btn ${sem ? 'ghost' : 'solid'}" onclick="NRO.ocupado(this,()=>stMover('${pub.id}','aprovacao'))">${UI.ic('enviar')}Enviar para aprovação</button></div>`;
  } else if (pub.status === 'aprovacao'){
    const quem = stMembro(pub.enviado_por), decide = podeAprovarStudio() && pub.enviado_por !== eu && !validas.some(v => v.registro === eu);
    h = `${UI.pares([['Enviada por', esc(quem?.nome || '')], ['Enviada em', pub.enviado_em && esc(fmtDT(pub.enviado_em))], ['Versão', pub.versao], ['Aprovações', `${validas.length} de ${min}${nomes ? `, ${esc(nomes)}` : ''}`]])}
      ${UI.partes([[validas.length, 'ok', 'recebidas'], [Math.max(0, min - validas.length), 'falta', 'pendentes']], `${validas.length} de ${min} aprovações`)}
      ${decide ? `<div class="n-acoes"><button type="button" class="btn ghost" onclick="stModalDecidir('${pub.id}','devolver')">Devolver</button><button type="button" class="btn solid" onclick="stModalDecidir('${pub.id}','aprovar')">Aprovar</button></div>`
        : `<p class="n-ajuda">${pub.enviado_por === eu ? 'A aprovação é de outra pessoa do grupo aprovador.' : validas.some(v => v.registro === eu) ? 'Aprovação registrada. Faltam as demais.' : 'Aguarda o grupo aprovador.'}</p>`}`;
  } else if (pub.status === 'pronta'){
    h = `${UI.pares([['Aprovada por', esc(nomes)], ['Publicar em', pub.data_publicacao && esc(stQuando(pub.data_publicacao))]])}
      <div class="n-acoes"><button type="button" class="btn solid" onclick="stModalPublicada('${pub.id}')">Marcar como publicada</button></div>`;
  } else if (pub.status === 'publicada'){
    h = `${UI.pares([['Publicada em', pub.publicado_em && esc(fmtDT(pub.publicado_em))]])}
      <div class="n-acoes">${pub.link ? `<a class="btn ghost" href="${esc(pub.link)}" target="_blank" rel="noopener">Ver a publicação${UI.ic('abrir-fora')}</a>` : `<button type="button" class="btn ghost" onclick="stModalPublicada('${pub.id}')">${UI.ic('link')}Informar o link</button>`}</div>`;
  }
  return UI.secao({ id:'st-aprov', titulo:'Aprovação', info:`${min > 1 ? `São necessárias ${min} aprovações. ` : ''}Quem envia não aprova a própria publicação.`, corpoHtml:h });
}
function stModalDecidir(id, dec){
  const sim = dec === 'aprovar';
  abreModal(`<h3>${sim ? 'Aprovar a publicação' : 'Devolver para produção'}</h3>
    ${UI.campo({ id:'dc-par', rotulo:sim ? 'Comentário' : 'O que precisa mudar', linhas:3, opcional:sim, exemplo:sim ? '' : 'Falta o crédito da foto.' })}
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" onclick="NRO.ocupado(this,()=>stDecidirOk('${id}','${dec}'))">${sim ? 'Aprovar' : 'Devolver'}</button></div>`, '', true);
  setTimeout(() => $('#dc-par')?.focus(), 30);
}
async function stDecidirOk(id, dec){
  const parecer = $('#dc-par').value.trim();
  if (!UI.erroNoCampo('dc-par', dec === 'devolver' && !parecer ? 'Informe o que precisa mudar.' : '')) return;
  const { data, error } = await sb.rpc('studio_decidir', { p: { id, decisao: dec, parecer } });
  const MOT = { propria:'Quem enviou para aprovação não aprova a própria publicação.', ja_aprovou:'Esta versão já tem a sua aprovação.', fora_de_aprovacao:'A publicação não está mais em aprovação.' };
  if (error || data?.status !== 'ok') return toast(MOT[data?.status] || motivoRPC(data, error, 'Não foi possível registrar'), true);
  fechaModal();
  toast(dec === 'devolver' ? 'Publicação devolvida ao responsável.' : data.situacao === 'pronta' ? 'Publicação aprovada e pronta para publicar.' : `Aprovação registrada. Falta${data.faltam > 1 ? 'm' : ''} ${data.faltam}.`);
  await stRecarregarTela();
}
async function stSalvarPlano(id){
  const p = stPlanoLer(); if (p.erro) return toast(p.erro, true);
  const antes = studioM.atual;
  if (antes?.status === 'pronta' && (p.legenda || '') !== (antes.legenda || '')
      && !await NRO.perguntar({ titulo:'Salvar a legenda nova?', texto:'A publicação está aprovada. Com a legenda nova, ela volta para aprovação.', botao:'Salvar' })) return;
  const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { id, ...p } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível salvar'), true);
  toast(data.situacao === 'aprovacao' && antes?.status === 'pronta' ? 'Plano salvo. A publicação voltou para aprovação.' : 'Plano salvo.');
  await stCarregar(); await stPublicacao(antes.codigo);
}

/* ---------------- a arte: as imagens salvas, para ver e baixar ---------------- */
async function stArte(pub){
  const urls = await stUrls(pub.imagens.map(x => x.caminho)), im = pub.imagens, el = $('#st-arte-corpo');
  if (!el || studioM.atual !== pub) return;
  const varias = im.length > 1;
  el.innerHTML = `<div class="st-carrossel" id="st-car">${im.map((x, i) => `<figure class="${i ? '' : 'on'}"><img src="${esc(urls(x.caminho))}" alt="Imagem ${i + 1}"></figure>`).join('')}
      ${varias ? `<button type="button" class="n-bic ant" onclick="stCar(-1)" aria-label="Imagem anterior">${UI.ic('esquerda')}</button><button type="button" class="n-bic prox" onclick="stCar(1)" aria-label="Próxima imagem">${UI.ic('direita')}</button>` : ''}</div>
    ${varias ? `<div class="st-car-pts">${im.map((x, i) => `<button type="button" onclick="stCar(null,${i})" aria-label="Imagem ${i + 1}"${i ? '' : ' aria-current="true"'}></button>`).join('')}</div>` : ''}
    <div class="n-barra st-baixar"><span class="n-ajuda total">${im[0].largura} × ${im[0].altura} px</span>
      ${varias ? `<button type="button" class="btn ghost" onclick="stBaixar(studioM.carI)">${UI.ic('baixar')}Baixar esta</button><button type="button" class="btn ghost" onclick="NRO.ocupado(this,stBaixarTodas)">${UI.ic('baixar')}Baixar todas (ZIP)</button>`
        : `<button type="button" class="btn ghost" onclick="stBaixar(0)">${UI.ic('baixar')}Baixar</button>`}</div>`;
  studioM.carI = 0;
}
function stCar(d, i){
  const fs = [...document.querySelectorAll('#st-car figure')]; if (!fs.length) return;
  studioM.carI = i ?? (studioM.carI + d + fs.length) % fs.length;
  fs.forEach((f, n) => f.classList.toggle('on', n === studioM.carI));
  document.querySelectorAll('.st-car-pts button').forEach((b, n) => n === studioM.carI ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
}
const stNomeImagem = (pub, i, x) => `${pub.codigo.toLowerCase()}-${String(i + 1).padStart(2, '0')}-${x.largura}x${x.altura}.${/png/.test(x.tipo || x.caminho) ? 'png' : 'jpg'}`;
async function stBaixar(i){
  const pub = studioM.atual, x = pub?.imagens?.[i]; if (!x) return;
  const { data, error } = await sb.storage.from('studio').createSignedUrl(x.caminho, 120, { download: stNomeImagem(pub, i, x) });
  if (error || !data?.signedUrl) return toast('Não foi possível baixar: ' + (error?.message || 'o link não veio'), true);
  const a = document.createElement('a'); a.href = data.signedUrl; a.download = stNomeImagem(pub, i, x);
  document.body.appendChild(a); a.click(); a.remove();
}
async function stBaixarTodas(){
  const pub = studioM.atual; if (!pub?.imagens?.length) return;
  try {
    if (!window.JSZip) await carregarLib('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    const zip = new JSZip();
    const urls = await stUrls(pub.imagens.map(x => x.caminho));
    for (const [i, x] of pub.imagens.entries()){
      const r = await fetch(urls(x.caminho)); if (!r.ok) throw new Error('a imagem ' + (i + 1) + ' não veio');
      zip.file(stNomeImagem(pub, i, x), await r.blob());
    }
    const blob = await zip.generateAsync({ type:'blob' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = pub.codigo.toLowerCase() + '.zip';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch(e){ falha(e, 'Não foi possível baixar'); }
}

/* ============================================================
   ARTES PRONTAS (2.31.0)
   Imagens feitas fora do criador (Figma, Canva, código) entram como
   estão, na ordem escolhida, e seguem o caminho de sempre: viram a
   versão nova da publicação e passam pela aprovação. Do topo do Studio,
   cria a publicação (com o plano); da página de uma, troca a arte dela.
   A peça do criador, se havia, sai: a arte agora é outra.
   ============================================================ */
const ST_ARTE_TIPOS = ['image/png', 'image/jpeg'];
const ST_ARTE_MAX = 25 * 1024 * 1024;   // o limite do bucket "studio" (v23)
const ST_ARTE_CARROSSEL = 20;           // o máximo de um carrossel do Instagram
function stArtesAbrir(id){
  const pub = id ? stPeloId(id) : null;
  if (id && !pub) return toast('Publicação não encontrada. Recarregue a página.', true);
  stArtesSoltar();
  studioM.artesPub = pub;
  const avisos = pub ? [
    pub.imagens?.length ? `As imagens de agora saem, e entra a versão ${(pub.versao || 1) + 1} da arte.` : '',
    pub.peca ? 'A peça feita no criador também sai.' : '',
    pub.status === 'pronta' ? 'A publicação está aprovada: com a arte nova, volta para aprovação.' : '',
    pub.status === 'aprovacao' && pub.imagens?.length ? 'As aprovações já registradas são da versão anterior.' : ''
  ].filter(Boolean).join(' ') : '';
  abreModal(`<h3>Subir artes prontas</h3>${pub ? `<p>${esc(pub.codigo)}, ${esc(pub.titulo)}</p>` : ''}
    ${avisos ? UI.nota(pub.status === 'pronta' ? 'atencao' : 'neutra', avisos) : ''}
    <label class="st-solta" id="sa-solta" ondragover="event.preventDefault();this.classList.add('sobre')" ondragleave="this.classList.remove('sobre')"
      ondrop="event.preventDefault();this.classList.remove('sobre');stArtesEscolher(event.dataTransfer.files)">
      ${UI.ic('subir')}<span><b id="sa-solta-t">Escolher ou soltar as imagens</b> <small>PNG ou JPG, até 25 MB cada</small></span>
      <input type="file" id="sa-arq" class="sr" accept="image/png,image/jpeg" multiple onchange="stArtesEscolher(this.files);this.value=''"></label>
    <div id="sa-lista" class="st-artes"></div>
    <div id="sa-aviso" role="status"></div>
    ${pub ? '' : stPlanoHTML({ redes:['instagram'], formato:'carrossel', responsavel: state.perfil?.registro })}
    <div id="cr-prog" class="cr-prog" role="status"></div>
    <div class="n-acoes">
      <button type="button" class="btn ghost" onclick="stArtesSoltar();fechaModal()">Cancelar</button>
      ${!pub || ['ideia', 'producao'].includes(pub.status) ? '<button type="button" class="btn ghost" onclick="stArtesSalvar(true)">Salvar e enviar para aprovação</button>' : ''}
      <button type="button" class="btn solid" onclick="stArtesSalvar(false)">Salvar</button></div>`, pub ? 'largo' : 'imenso', true);
  if (!pub) stPlanoLigar();
}
/* as imagens escolhidas: em ordem de nome (01, 02… 10), depois das que já estavam */
async function stArtesEscolher(lista){
  const arqs = [...(lista || [])].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric:true }));
  const recusadas = [];
  for (const arq of arqs){
    if (!ST_ARTE_TIPOS.includes(arq.type)){ recusadas.push(`${arq.name}: não é PNG nem JPG`); continue; }
    if (arq.size > ST_ARTE_MAX){ recusadas.push(`${arq.name}: passa de 25 MB`); continue; }
    const url = URL.createObjectURL(arq);
    const dim = await new Promise(ok => { const im = new Image();
      im.onload = () => ok([im.naturalWidth, im.naturalHeight]); im.onerror = () => ok(null); im.src = url; });
    if (!dim){ URL.revokeObjectURL(url); recusadas.push(`${arq.name}: a imagem não abriu`); continue; }
    (studioM.artes ||= []).push({ arq, url, w: dim[0], h: dim[1] });
  }
  stArtesDesenha(recusadas);
}
function stArtesDesenha(recusadas = []){
  const a = studioM.artes || [], el = $('#sa-lista'); if (!el) return;
  const bt = (icone, nome, fn) => `<button type="button" class="n-bic p" aria-label="${nome}" data-dica="${nome}" onclick="${fn}">${UI.ic(icone)}</button>`;
  el.innerHTML = a.map((x, i) => `<figure class="st-arte-i">
      <img src="${esc(x.url)}" alt="Imagem ${i + 1}: ${esc(x.arq.name)}">
      <figcaption><b>${String(i + 1).padStart(2, '0')}</b><span>${x.w} × ${x.h}</span></figcaption>
      <div class="st-arte-bt">${i ? bt('esquerda', 'Para antes', `stArtesMover(${i},-1)`) : ''}${i < a.length - 1 ? bt('direita', 'Para depois', `stArtesMover(${i},1)`) : ''}${bt('fechar', 'Tirar', `stArtesTirar(${i})`)}</div>
    </figure>`).join('');
  const tamanhos = [...new Set(a.map(x => x.w + ' × ' + x.h))];
  $('#sa-aviso').innerHTML = [
    recusadas.length ? UI.nota('erro', `Fic${recusadas.length > 1 ? 'aram' : 'ou'} de fora: ${recusadas.map(esc).join('; ')}.`) : '',
    tamanhos.length > 1 ? UI.nota('atencao', `As imagens têm tamanhos diferentes (${tamanhos.join(', ')}). No carrossel do Instagram, todas saem no formato da primeira.`) : '',
    a.length > ST_ARTE_CARROSSEL ? UI.nota('atencao', `São ${a.length} imagens: o carrossel do Instagram aceita até ${ST_ARTE_CARROSSEL}.`) : ''
  ].join('');
  $('#sa-solta-t').textContent = a.length ? 'Acrescentar imagens' : 'Escolher ou soltar as imagens';
  /* publicação nova: o formato acompanha a quantidade, enquanto for imagem ou carrossel */
  const f = $('#sp-formato');
  if (f && a.length && ['', 'imagem', 'carrossel'].includes(f.value)) f.value = a.length > 1 ? 'carrossel' : 'imagem';
}
function stArtesMover(i, d){
  const a = studioM.artes, j = i + d; if (!a?.[i] || !a[j]) return;
  [a[i], a[j]] = [a[j], a[i]]; stArtesDesenha();
  /* o foco segue a imagem, para mover de novo pelo teclado */
  const bts = document.querySelectorAll('#sa-lista .st-arte-i')[j]?.querySelectorAll('button') || [];
  ([...bts].find(b => b.getAttribute('aria-label') === (d < 0 ? 'Para antes' : 'Para depois')) || bts[0])?.focus();
}
function stArtesTirar(i){
  const [x] = studioM.artes.splice(i, 1); if (x) URL.revokeObjectURL(x.url);
  stArtesDesenha();
}
function stArtesSoltar(){ (studioM.artes || []).forEach(x => URL.revokeObjectURL(x.url)); studioM.artes = []; }
async function stArtesSalvar(mandar){
  const a = studioM.artes || [], pub = studioM.artesPub;
  if (!a.length) return toast('Escolha as imagens primeiro.', true);
  let plano = null;
  if (!pub){ plano = stPlanoLer(); if (plano.erro) return toast(plano.erro, true); }
  const prog = t => { const e = $('#cr-prog'); if (e) e.innerHTML = t ? `<span class="spin"></span> ${esc(t)}` : ''; };
  const botoes = on => document.querySelectorAll('#modal .n-acoes .btn').forEach(b => b.disabled = !on);
  botoes(false);
  let id = pub?.id, codigo = pub?.codigo;
  const subidas = [];
  try {
    if (!id){
      prog('Criando a publicação…');
      const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { ...plano, status:'producao' } });
      if (error || data?.status !== 'ok') throw new Error(motivoRPC(data, error, 'o banco recusou a publicação'));
      id = data.id; codigo = data.codigo;
    }
    const marca = Date.now().toString(36), imagens = [];
    for (const [i, x] of a.entries()){
      prog(`Subindo a imagem ${i + 1} de ${a.length}…`);
      const cam = `${id}/arte-${marca}-${String(i + 1).padStart(2, '0')}.${x.arq.type === 'image/png' ? 'png' : 'jpg'}`;
      const { error } = await sb.storage.from('studio').upload(cam, x.arq, { contentType: x.arq.type });
      if (error) throw new Error(`a imagem ${i + 1} não subiu (${error.message})`);
      subidas.push(cam);
      imagens.push({ caminho: cam, largura: x.w, altura: x.h, tipo: x.arq.type });
    }
    prog('Registrando…');
    const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { id, imagens, peca: null } });
    if (error || data?.status !== 'ok') throw new Error(motivoRPC(data, error, 'o banco recusou a arte'));
    subidas.length = 0;
    const velhas = (pub?.imagens || []).map(x => x.caminho).filter(Boolean);
    if (velhas.length) sb.storage.from('studio').remove(velhas).catch(() => {});
    /* com arte, uma ideia já está em produção (o criador faz o mesmo, pela peça) */
    if (mandar){
      prog('Enviando para aprovação…');
      const r = await sb.rpc('studio_mover', { p_id: id, p_status: 'aprovacao' });
      if (r.error || r.data?.status !== 'ok') toast('As imagens foram salvas, mas a publicação não foi para aprovação: ' + motivoRPC(r.data, r.error, 'recusada'), true);
    } else if (data.situacao === 'ideia'){
      await sb.rpc('studio_mover', { p_id: id, p_status: 'producao' });
    }
    stArtesSoltar(); fechaModal();
    toast(`${codigo}: ${imagens.length} ${imagens.length === 1 ? 'imagem salva' : 'imagens salvas'}${mandar ? ' e publicação enviada para aprovação' : ''}.`);
    await stCarregar();
    if (location.hash === '#/studio/' + codigo) await stRecarregarTela(); else location.hash = '#/studio/' + codigo;
  } catch(e){
    /* o que subiu e não foi registrado não fica perdido no bucket */
    if (subidas.length) sb.storage.from('studio').remove(subidas).catch(() => {});
    if (id && !pub) studioM.artesPub = { id, codigo, status:'producao', versao:1, imagens:[] };
    prog(''); botoes(true);
    toast('Não foi possível salvar: ' + e.message + (id && !pub ? `. ${codigo} já foi criada: salve de novo para enviar as imagens.` : ''), true);
  }
}
