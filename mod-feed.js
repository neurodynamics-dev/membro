/* ============================================================
   MÓDULO · FEED (2.19.1, ficha F1; contrato em fichas/CONTRATO-FEED.md)
   O feed da equipe, a mesa editorial (quem publica é admin ou o grupo
   NRO_MANAGERS), a newsletter sem votos e a importação da comunidade.

   Rotas:
     #/servicos/feed                feed da equipe (reações nas notícias)
     #/servicos/feed/<id>           o mesmo, com a publicação em foco
     #/servicos/feed/editorial      a mesa editorial (só editor)
     #/servicos/newsletter          próximas edições e as já criadas

   Depende da casca para: sb, $, esc, state, toast, falha, abreModal,
   fechaModal, fmtDT, maiuscula, md, souAdmin, tenhoPapel, carregarLib;
   da biblioteca, UI e NRO. O estilo (.fd-*) fica em css/fotos.css.
   ============================================================ */

const feed = { lista:[], tipo:null, fim:false, ocupado:false, ed:{ itens:[], filtro:'pronto' }, edicao:null, vez:0 };
const FEED_EMOJIS = ['👏', '❤️', '🎉', '💡', '🚀', '😮']; // auditar: ok, as reações são dado (o banco só aceita estes seis)
const feedTipo = t => t === 'noticia' ? 'Notícia' : 'Tópico';
const feedTag = t => `<span class="n-tag">${feedTipo(t)}</span>`;
const feedHora = v => `<time datetime="${esc(v || '')}" title="${esc(fmtDT(v))}">${esc(maiuscula(UI.quando(v)))}</time>`;
const feedErro = (titulo, e, fazer) => UI.nota('erro', `<b>${esc(titulo)}</b><p>${esc(e.message)}.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="${fazer}">Tentar de novo</button></div>`);
/* depois de redesenhar por um clique no recorte, o foco volta para ele */
const feedFoco = () => { const b = document.querySelector('#main .n-recorte [aria-pressed="true"]'); b?.focus({ preventScroll:true }); b?.scrollIntoView({ block:'nearest', inline:'nearest' }); };
const feedSlugOk = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/* o status que não é 'ok' fica com quem chamou; erro de rede/permissão vira exceção */
async function feedRPC(nome, p){
  const { data, error } = await sb.rpc(nome, p || {});
  if (error) throw error;
  return data;
}
const feedPartes = () => location.hash.split('?')[0].split('/');

/* ---------------- o feed da equipe ---------------- */
async function pageFeed(){
  const [, , , x] = feedPartes();
  if (x === 'editorial') return feedMesa();
  const vez = ++feed.vez;
  feed.lista = []; feed.fim = false;
  $('#main').innerHTML = UI.cab({ titulo:'Publicações', acoes: state.feedEditor ? ['<a class="btn ghost" href="#/servicos/feed/editorial">Mesa editorial</a>'] : [] })
    + `<div class="n-barra">${UI.recorte([['', 'Tudo'], ['noticia', 'Notícias'], ['topico', 'Tópicos']], feed.tipo || '', 'feedFiltro', 'Tipo de publicação')}</div>
    <div class="fd-coluna"><div id="feed-lista">${UI.secao({ corpoHtml:UI.esqueleto(3) })}</div>
      <button type="button" id="feed-mais" class="btn ghost" onclick="feedMais()" hidden>Carregar mais</button></div>`;
  await feedMais(true, vez);
  if (x && x !== 'editorial') document.getElementById('feed-' + x)?.scrollIntoView({ block:'start' });
}
function feedFiltro(t){ feed.tipo = t || null; pageFeed(); feedFoco(); }

async function feedMais(primeira, vez){
  const el = $('#feed-lista'), bt = $('#feed-mais'); if (!el || !bt) return;
  bt.disabled = true;
  try{
    const ult = feed.lista.at(-1);
    const itens = await feedRPC('feed_lista', { ...(ult ? { p_antes:ult.publicado_em, p_id:ult.id } : {}), p_limite:20, p_tipo:feed.tipo });
    if (vez && vez !== feed.vez) return;
    if (primeira) el.innerHTML = '';
    const novos = Array.isArray(itens) ? itens : [];
    feed.lista.push(...novos); bt.hidden = novos.length < 20;
    if (!feed.lista.length) el.innerHTML = UI.secao({ corpoHtml:UI.vazio({ texto:'Nenhuma publicação.' }) });
    el.insertAdjacentHTML('beforeend', novos.map(feedArtigo).join(''));
    feedImagens(novos);
  }catch(e){
    if (vez && vez !== feed.vez) return;
    /* a página seguinte falhou: o que já está na tela fica */
    if (feed.lista.length) return falha(e, 'Não foi possível carregar mais publicações');
    el.innerHTML = feedErro('As publicações não carregaram.', e, 'pageFeed()');
  }finally{ bt.disabled = false; }
}

function feedArtigo(f){
  const bt = (icone, nome, fazer) => `<button type="button" class="n-bic p fd-tira" aria-label="${nome}" data-dica="${nome}" onclick="${fazer}('${f.id}')">${UI.ic(icone)}</button>`;
  const acao = state.feedEditor ? bt('fechar', 'Retirar publicação', 'feedRetirar') : tenhoPapel('pessoal') ? bt('ocultar', 'Ocultar publicação', 'feedOcultar') : '';
  const imgs = (f.imagens || []).map((i, n) => `<figure><img id="feed-img-${f.id}-${n}" alt="${esc(i.legenda || f.titulo)}" loading="lazy">${i.legenda ? `<figcaption>${esc(i.legenda)}</figcaption>` : ''}</figure>`).join('');
  return `<article class="n-secao fd-artigo" id="feed-${esc(f.id)}"><div class="fd-meta">${feedTag(f.tipo)}${f.publico ? '<span class="n-tag">No site</span>' : ''}<span>${esc(f.autor || '')}</span>${feedHora(f.publicado_em)}${acao}</div>
    <h2>${esc(f.titulo)}</h2>${f.subtitulo ? `<p class="fd-sub">${esc(f.subtitulo)}</p>` : ''}${imgs}<div class="md">${md(f.texto)}</div>
    ${f.tipo === 'noticia' ? `<div id="feed-reac-${esc(f.id)}">${feedBarra(f)}</div>` : ''}</article>`;
}
async function feedImagens(itens){
  for (const f of itens) for (const [n, i] of (f.imagens || []).entries()){
    try{
      const { data, error } = await sb.storage.from('feed').createSignedUrl(i.path, 300);
      const img = document.getElementById(`feed-img-${f.id}-${n}`);
      if (!error && data?.signedUrl && img) img.src = data.signedUrl;
    }catch(_){ /* a imagem não carrega: o texto continua */ }
  }
}

/* reações: os seis emojis, sempre na mesma ordem */
function feedBarra(f){
  const r = f.reacoes || {};
  return `<div class="fd-reacoes" role="group" aria-label="Reações">${FEED_EMOJIS.map(e => {
    const c = Number(r[e] || 0), meu = f.minha_reacao === e;
    return `<button type="button" class="fd-reacao" aria-pressed="${meu}" aria-label="Reagir com ${e}${c ? ', ' + c + (c === 1 ? ' pessoa' : ' pessoas') : ''}"
      onclick="feedReagir('${f.id}','${e}')">${e}${c ? ` <span>${c}</span>` : ''}</button>`; }).join('')}</div>`;
}
async function feedReagir(id, emoji){
  const f = feed.lista.find(x => x.id === id), el = document.getElementById('feed-reac-' + id); if (!f || !el) return;
  const bts = el.querySelectorAll('button'); bts.forEach(b => b.disabled = true);
  try{
    const d = await feedRPC('feed_reagir', { p_ref:id, p_emoji: f.minha_reacao === emoji ? null : emoji });
    if (d?.status === 'ok'){ f.reacoes = d.reacoes || {}; f.minha_reacao = d.minha_reacao || null; el.innerHTML = feedBarra(f); return; }
    toast(d?.status === 'limite' ? 'Muitas reações seguidas. Tente de novo em alguns minutos.' : 'Sem permissão para reagir a esta publicação.', true);
  }catch(e){ falha(e, 'Não foi possível registrar a reação'); }
  bts.forEach(b => b.disabled = false);
}
async function feedOcultar(id){
  if (!await NRO.perguntar({ titulo:'Ocultar a publicação?', texto:'Ela sai das publicações da equipe.', botao:'Ocultar publicação', perigo:true })) return;
  try{ await feedRPC('feed_ocultar', { p_id:id }); await pageFeed(); }catch(e){ falha(e, 'Não foi possível ocultar a publicação'); }
}

/* ---------------- retirar e "só para a equipe" ---------------- */
async function feedApagarPublicas(apagar){
  if (!(apagar || []).length) return true;
  try{
    const { error } = await sb.storage.from('noticias').remove(apagar);
    if (error) throw error;
    return true;
  }catch(e){ toast('Publicação retirada, com as imagens ainda públicas: ' + (e.message || 'erro') + '.', true); return false; }
}
async function feedRetirar(id){
  if (!await NRO.perguntar({ titulo:'Retirar a publicação?', texto:'Ela sai do portal, do site e da próxima newsletter. As cópias públicas das imagens são excluídas.', botao:'Retirar publicação', perigo:true })) return;
  try{
    const d = await feedRPC('feed_retirar', { p_id:id });
    if (d?.status !== 'ok') throw new Error(d?.status === 'sem_permissao' ? 'sem permissão' : (d?.status || 'falhou'));
    if (await feedApagarPublicas(d.apagar)) toast('Publicação retirada.');
    location.hash.includes('/editorial') ? feedMesa() : pageFeed();
  }catch(e){ falha(e, 'Não foi possível retirar a publicação'); }
}
async function feedSoEquipe(id){
  if (!await NRO.perguntar({ titulo:'Retirar do site?', texto:'A publicação continua no portal. As cópias públicas das imagens são excluídas.', botao:'Retirar do site', perigo:true })) return;
  try{
    const d = await feedRPC('feed_retirar', { p_id:id });
    if (d?.status !== 'ok') throw new Error(d?.status || 'falhou');
    await feedApagarPublicas(d.apagar);
    const p = await feedRPC('feed_publicar', { p_id:id, p_publico:false });
    if (p?.status !== 'ok') throw new Error(p?.status || 'falhou');
    toast('Publicação visível só para a equipe.'); feedMesa();
  }catch(e){ falha(e, 'Não foi possível retirar do site'); }
}

/* ---------------- a mesa editorial ---------------- */
const FEED_FILTROS_MESA = [['pronto', 'Prontas'], ['publicando', 'Publicando'], ['publicado', 'Publicadas'], ['retirado', 'Retiradas'], ['', 'Todas']];
function feedMesaFiltro(k){ feed.ed.filtro = k || null; feedMesa(); feedFoco(); }
async function feedMesa(){
  if (!state.feedEditor){ history.replaceState(null, '', location.pathname + '#/servicos/feed'); return pageFeed(); }
  $('#main').innerHTML = UI.cab({ voltar:['Publicações', '#/servicos/feed'], titulo:'Mesa editorial',
      acoes:[`<button class="btn solid" type="button" onclick="feedEditar(null)">${UI.ic('mais')}Nova publicação</button>`] })
    + `<div class="n-barra">${UI.recorte(FEED_FILTROS_MESA, feed.ed.filtro || '', 'feedMesaFiltro', 'Situação')}</div>
    <div id="feed-mesa">${UI.secao({ corpoHtml:UI.esqueleto(4) })}</div>`;
  try{
    const d = await feedRPC('feed_editorial', { p_estado:feed.ed.filtro });
    if (d?.status !== 'ok'){ history.replaceState(null, '', location.pathname + '#/servicos/feed'); return pageFeed(); }
    feed.ed.itens = d.itens || [];
    $('#feed-mesa').innerHTML = feedMesaTabela();
  }catch(e){
    if ($('#feed-mesa')) $('#feed-mesa').innerHTML = feedErro('A mesa editorial não carregou.', e, 'feedMesa()');
  }
}
const feedPode = f => ['pronto', 'retirado', 'publicado'].includes(f.estado);
const feedMesaTabela = () => UI.secao({ corpoHtml:UI.tabela({ id:'mesa', rotulo:'Publicações da mesa editorial', linhas:feed.ed.itens, chave:f => f.id, lembrar:false, nomeDe:f => f.titulo,
  conta:['publicação', 'publicações'], abrir:f => feedPode(f) ? feedEditar(f.id) : feedPublicarAbrir(f.id, true), acoes:feedAcoes, vazio:{ texto:'Nenhuma publicação.' },
  colunas:[
    { chave:'titulo', nome:'Publicação', largura:'38%', valor:f => f.titulo, html:f => `<b>${esc(f.titulo)}</b>${f.subtitulo ? `<small>${esc(f.subtitulo)}</small>` : ''}` },
    { chave:'tipo', nome:'Tipo', valor:f => feedTipo(f.tipo) },
    { chave:'autor', nome:'Autoria', valor:f => f.autor || '' },
    { chave:'origem', nome:'Origem', cel:'nao', valor:f => f.reporte_id ? 'Reporte' : f.via_conector ? `Via ${f.via_conector}` : 'Mesa' },
    { chave:'situacao', nome:'Situação', valor:f => feedSituacao(f)[1], html:f => UI.estado(...feedSituacao(f)) },
    { chave:'atualizado', nome:'Atualizada', valor:f => f.atualizado_em, html:f => feedHora(f.atualizado_em) }] }) });
function feedSituacao(f){
  if (f.estado === 'pronto') return ['andamento3', 'Pronta'];
  if (f.estado === 'publicando') return ['espera', 'Publicação incompleta'];
  if (f.estado === 'publicado') return ['aprovado', f.publico ? 'No site' : 'Só equipe'];
  if (f.estado === 'retirado') return ['cancelado', 'Retirada'];
  return ['aberto', f.estado];
}
/* o que dá para fazer com a publicação, conforme a situação (as regras são do banco) */
function feedAcoes(f){
  const editar = { texto:'Editar', icone:'editar', fazer:() => feedEditar(f.id) }, retirar = { texto:'Retirar', icone:'fechar', perigo:true, fazer:() => feedRetirar(f.id) };
  if (f.estado === 'pronto' || f.estado === 'retirado') return [{ texto:'Publicar', icone:'enviar', fazer:() => feedPublicarAbrir(f.id) }, editar];
  /* a cópia parou no meio: só dá para concluir, e aí a edição volta */
  if (f.estado === 'publicando') return [{ texto:'Concluir publicação', icone:'atualizar', fazer:() => feedPublicarAbrir(f.id, true, true) }];
  if (f.estado !== 'publicado') return [];
  if (!f.publico) return [editar, { texto:'Publicar no site', icone:'mundo', fazer:() => feedPublicarAbrir(f.id, true) }, '-', retirar];
  return [editar, f.tipo === 'noticia' && feedSlugOk.test(f.slug || '') ? { texto:'Ver no site', icone:'externo', href:`https://neurodynamics.dev/#/news/${f.slug}`, fora:true } : null,
    '-', { texto:'Deixar só para a equipe', icone:'ocultar', fazer:() => feedSoEquipe(f.id) }, retirar];
}

/* ---------------- o editor ---------------- */
const FEED_ERROS_CAMPO = {
  titulo:'Informe um título de até 200 caracteres.', subtitulo:'Informe um resumo de até 400 caracteres.',
  texto:'Reduza para 1.200 caracteres ou escolha Notícia completa.', imagens:'Anexe até 8 imagens por esta tela.'
};
function feedEditar(id){
  const f = id ? feed.ed.itens.find(x => x.id === id) : null;
  feed.edicao = { id:f?.id || null, tipo:f?.tipo || 'topico', titulo:f?.titulo || '', subtitulo:f?.subtitulo || '', texto:f?.texto || '',
    slug:f?.slug || '', autor_texto:f?.autor || '', fontes:f?.fontes || '', publicado: f?.estado === 'publicado', imagens:structuredClone(f?.imagens || []), enviando:0 };
  feedEditorDesenha();
}
function feedEditorDesenha(){
  const e = feed.edicao, noticia = e.tipo === 'noticia', guarda = k => ({ oninput:`feed.edicao.${k}=this.value` });
  const bt = (icone, nome, fazer, fora) => `<button type="button" class="n-bic p" aria-label="${nome}" data-dica="${nome}" ${fora ? 'disabled' : ''} onclick="${fazer}">${UI.ic(icone)}</button>`;
  const imgs = !e.id ? '<p class="n-ajuda" id="fe-imagens-espera">Disponível depois de salvar o texto.</p>' : `
    <input type="file" id="fe-arq" accept="image/png,image/jpeg,image/webp" onchange="feedImagemNova(this.files[0]);this.value=''" aria-describedby="fe-imagens-aj">
    <p class="n-ajuda" id="fe-imagens-aj">Até 8, em PNG, JPEG ou WebP, 5 MB cada.</p>
    <div id="fe-imgs">${e.imagens.map((i, n) => `<div class="fd-img"><img id="fe-mini-${n}" alt="" width="64" height="48">
      ${UI.campo({ id:'fe-leg-' + n, rotulo:'Legenda', valor:i.legenda, extra:guarda(`imagens[${n}].legenda`) })}
      <div class="fd-img-bt">${bt('cima', 'Subir', `feedImagemMover(${n},-1)`, n === 0)}${bt('baixo', 'Descer', `feedImagemMover(${n},1)`, n === e.imagens.length - 1)}${bt('fechar', 'Tirar imagem', `feedImagemTirar(${n})`)}</div></div>`).join('')}</div>`;
  abreModal(`<h3>${e.id ? 'Editar publicação' : 'Nova publicação'}</h3>
    <div class="fd-tipo">${UI.opcoes({ nome:'fe-tipo', rotulo:'Tipo', valor:e.tipo, aoMudar:'feedEditorTipo(this.value)', itens:[
      { valor:'topico', nome:'Tópico', detalhe:'Até 1.200 caracteres' }, { valor:'noticia', nome:'Notícia completa', detalhe:'A partir de 300 caracteres, com página no site' }] })}</div>
    ${UI.campo({ id:'fe-titulo', rotulo:'Título', valor:e.titulo, extra:{ maxlength:200, ...guarda('titulo') } })}
    ${UI.campo({ id:'fe-subtitulo', rotulo:'Resumo', valor:e.subtitulo, linhas:2, extra:{ maxlength:400, ...guarda('subtitulo') } })}
    ${UI.campo({ id:'fe-texto', rotulo:'Texto', valor:e.texto, linhas:8, info:'Aceita **negrito**, *itálico*, listas com - e links [texto](https://...).', extra:{ oninput:'feed.edicao.texto=this.value;feedContador()' } })}
    <p class="n-ajuda fd-cont" id="fe-cont"></p>
    ${e.fontes ? `<div class="fld"><span class="n-rot">Fontes${UI.info('Escritas por quem propôs. Não são publicadas.', 'Fontes')}</span><p class="n-ajuda" id="fe-fontes">${esc(e.fontes).replace(/\n/g, '<br>')}</p></div>` : ''}
    ${noticia ? UI.campo({ id:'fe-slug', rotulo:'Endereço', info:e.publicado ? 'O endereço antigo continua funcionando.' : '',
      controleHtml:`<div class="fd-slug"><span>neurodynamics.dev/#/news/</span><input id="fe-slug" name="fe-slug" value="${esc(e.slug)}" placeholder="gerado do título" aria-describedby="fe-slug-er" oninput="feed.edicao.slug=this.value"></div>` }) : ''}
    ${UI.campo({ id:'fe-autor', rotulo:'Autoria', valor:e.autor_texto, opcional:true, exemplo:state.perfil?.nome || '', extra:guarda('autor_texto') })}
    <div class="fld">${e.id ? '<label for="fe-arq">Imagens</label>' : '<span class="n-rot">Imagens</span>'}${imgs}<p class="n-erro" id="fe-imagens-er"></p></div>
    <div class="n-acoes"><button class="btn ghost" type="button" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" type="button" id="fe-salvar" onclick="feedSalvar()">Salvar</button></div>`, 'largo', true);
  feedContador(); feedMinis();
}
/* redesenha a janela sem perder o lugar: o foco volta para o controle que chamou */
function feedEditorDeNovo(foco){ feedEditorDesenha(); document.querySelector(foco)?.focus({ preventScroll:true }); }
function feedEditorTipo(t){ feed.edicao.tipo = t; feedEditorDeNovo(`input[name="fe-tipo"][value="${t}"]`); }
function feedContador(){
  const e = feed.edicao, n = (e.texto || '').length, el = $('#fe-cont'); if (!el) return;
  const num = n.toLocaleString('pt-BR'), passou = e.tipo === 'topico' && n > 1200;
  el.textContent = e.tipo === 'topico' ? `${num} de 1.200 caracteres` : `${num} caracteres, mínimo de 300 para publicar`;
  el.classList.toggle('passou', passou);
}
async function feedMinis(){
  for (const [n, i] of (feed.edicao?.imagens || []).entries()){
    try{ const { data } = await sb.storage.from('feed').createSignedUrl(i.path, 300); const el = document.getElementById('fe-mini-' + n); if (data?.signedUrl && el) el.src = data.signedUrl; }catch(_){}
  }
}
async function feedImagemNova(file){
  const e = feed.edicao; if (!file || !e?.id) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024){ toast('Use PNG, JPEG ou WebP de até 5 MB.', true); return; }
  if (e.imagens.length >= 8){ toast('Até 8 imagens por publicação.', true); return; }
  const ext = { 'image/png':'png', 'image/jpeg':'jpg', 'image/webp':'webp' }[file.type];
  const path = `${e.id}/${crypto.randomUUID()}.${ext}`;
  const bt = $('#fe-salvar'); e.enviando++; if (bt) bt.disabled = true;
  try{
    const { error } = await sb.storage.from('feed').upload(path, file, { contentType:file.type });
    if (error) throw error;
    e.imagens.push({ path, legenda:'' }); feedEditorDeNovo('#fe-leg-' + (e.imagens.length - 1));
  }catch(er){ falha(er, 'Não foi possível anexar a imagem'); }
  finally{ e.enviando--; const b = $('#fe-salvar'); if (b) b.disabled = e.enviando > 0; }
}
function feedImagemMover(n, d){ const l = feed.edicao.imagens; [l[n], l[n + d]] = [l[n + d], l[n]]; feedEditorDeNovo('#fe-leg-' + (n + d)); }
function feedImagemTirar(n){ feed.edicao.imagens.splice(n, 1); feedEditorDeNovo('#fe-arq'); }

async function feedSalvar(){
  const e = feed.edicao, bt = $('#fe-salvar');
  ['titulo', 'subtitulo', 'texto', 'slug', 'imagens'].forEach(c => UI.erroNoCampo('fe-' + c, ''));
  bt.disabled = true;
  const p = { ...(e.id ? { id:e.id } : {}), tipo:e.tipo, titulo:e.titulo, subtitulo:e.subtitulo, texto:e.texto, autor_texto:e.autor_texto || '',
    imagens:e.imagens.map(i => ({ path:i.path, legenda:i.legenda || '' })), ...(e.tipo === 'noticia' ? { slug:e.slug || '' } : {}) };
  try{
    const d = await feedRPC('feed_item_salvar', { p });
    const campo = (c, t) => { bt.disabled = false; UI.erroNoCampo('fe-' + c, t); };
    if (d?.status === 'invalido'){ campo(d.campo, FEED_ERROS_CAMPO[d.campo] || 'Valor inválido.'); return; }
    if (d?.status === 'slug_em_uso'){ campo('slug', 'Endereço em uso por outra publicação: informe outro.'); return; }
    if (d?.status === 'em_rascunho_no_reporte'){ toast('Contribuição de um reporte ainda não enviado.', true); return; }
    if (d?.status === 'publicando'){ toast('Conclua a publicação em andamento antes de editar.', true); return; }
    if (d?.status === 'nao_encontrado'){ toast('Publicação não encontrada.', true); fechaModal(); return feedMesa(); }
    if (d?.status !== 'ok'){ toast('Não foi possível salvar.', true); return; }
    if (!e.id){
      e.id = d.id; if (d.slug) e.slug = d.slug;
      toast('Publicação salva.'); feedEditorDeNovo('#fe-arq'); feedMesaQuieta();
      return;
    }
    fechaModal(); toast(e.publicado ? 'Publicação salva e no ar.' : 'Publicação salva.'); feedMesa();
  }catch(er){ falha(er, 'Não foi possível salvar'); }
  finally{ const b = $('#fe-salvar'); if (b) b.disabled = e.enviando > 0; }
}
/* recarrega a lista por trás do modal, sem fechá-lo */
async function feedMesaQuieta(){
  try{ const d = await feedRPC('feed_editorial', { p_estado:feed.ed.filtro }); if (d?.status === 'ok'){ feed.ed.itens = d.itens || [];
    if ($('#n-tab-mesa')) NRO.tabela('mesa').linhas(feed.ed.itens); } }catch(_){}
}

/* ---------------- publicar ---------------- */
function feedPublicarAbrir(id, noSite, jaComecar){
  const f = feed.ed.itens.find(x => x.id === id); if (!f) return;
  const curta = f.tipo === 'noticia' && (f.texto || '').length < 300;
  abreModal(`<h3>Publicar</h3><p>${esc(f.titulo)}</p>
    <div class="fd-tipo">${UI.opcoes({ nome:'feed-onde', rotulo:'Destino', valor:noSite ? 'site' : 'equipe', itens:[
      { valor:'equipe', nome:'Só para a equipe', detalhe:'Portal e newsletter semanal' },
      { valor:'site', nome:'Equipe e site', detalhe:'Também neurodynamics.dev e newsletter mensal, com imagens públicas' }] })}</div>
    ${curta ? UI.nota('atencao', 'Notícia abaixo do mínimo de 300 caracteres.') : ''}
    <p id="fp-prog" class="n-ajuda" role="status"></p><div id="fp-erro"></div>
    <div class="n-acoes"><button class="btn ghost" type="button" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" type="button" id="fp-ok" ${curta ? 'disabled' : ''} onclick="feedPublicarExec('${f.id}')">Publicar</button></div>`);
  if (jaComecar) feedPublicarExec(id);
}
async function feedPublicarExec(id){
  const bt = $('#fp-ok'), prog = $('#fp-prog'), er = $('#fp-erro'); if (!bt) return;
  const noSite = (document.querySelector('input[name="feed-onde"]:checked')?.value || 'site') === 'site';
  bt.disabled = true; er.innerHTML = ''; prog.textContent = '';
  const falhou = m => { er.innerHTML = UI.nota('erro', `<b>Publicação não concluída.</b><p>${esc(maiuscula(m))}.</p>`);
    bt.textContent = 'Tentar de novo'; bt.disabled = false; prog.textContent = ''; };
  try{
    const d = await feedRPC('feed_publicar', { p_id:id, p_publico:noSite });
    if (d?.status === 'noticia_incompleta'){ er.innerHTML = UI.nota('atencao', 'A notícia exige um endereço e texto de 300 caracteres ou mais.'); bt.disabled = false; return; }
    if (d?.status === 'em_rascunho_no_reporte'){ er.innerHTML = UI.nota('atencao', 'Contribuição de um reporte ainda não enviado.'); bt.disabled = false; return; }
    if (d?.status !== 'ok') return falhou(d?.status || 'falhou');
    if (d.estado !== 'publicado'){
      const copiar = d.copiar || [];
      for (const [n, c] of copiar.entries()){
        prog.textContent = `Copiando imagens: ${n + 1} de ${copiar.length}…`;
        const { data:blob, error } = await sb.storage.from('feed').download(c.de);
        if (error || !blob) return falhou(error?.message || 'imagem indisponível');
        const up = await sb.storage.from('noticias').upload(c.para, blob, { contentType:blob.type || 'image/jpeg', upsert:true });
        if (up.error) return falhou(up.error.message);
      }
      const k = await feedRPC('feed_publicar_confirmar', { p_id:id });
      if (k?.status !== 'ok') return falhou(k?.status === 'imagens_pendentes' ? 'faltam imagens na cópia pública' : (k?.status || 'falhou'));
    }
    fechaModal(); toast(noSite ? 'Publicado no site.' : 'Publicado para a equipe.'); feedMesa();
  }catch(e){ falhou(e.message || 'erro'); }
}

/* ---------------- newsletter ---------------- */
async function pageNewsletter(){
  if (!(tenhoPapel('lideranca') || state.feedEditor)){ location.hash = '#/'; return; }
  $('#main').innerHTML = UI.cab({ titulo:'Newsletters', acoes: souAdmin() ? ['<button class="btn ghost" type="button" onclick="feedComunidade()">Importar comunidade</button>'] : [] })
    + `<div id="news-corpo">${UI.secao({ corpoHtml:UI.esqueleto(4) })}</div>`;
  try{
    const [pend, lista] = await Promise.all([state.feedEditor ? feedRPC('newsletter_pendentes') : Promise.resolve(null), feedRPC('newsletter_lista')]);
    feed.pend = pend?.status === 'ok' ? pend : null; feed.news = Array.isArray(lista) ? lista : [];
    feedNewsDesenha();
  }catch(e){
    if ($('#news-corpo')) $('#news-corpo').innerHTML = feedErro('As newsletters não carregaram.', e, 'pageNewsletter()');
  }
}
function feedNewsDesenha(){
  const p = feed.pend, el = $('#news-corpo'); if (!el) return;
  const linha = i => UI.item({ titulo:i.titulo, fimHtml:feedTag(i.tipo) }), semNada = UI.vazio({ texto:'Nenhuma publicação nova.' });
  const proxima = (tipo, titulo, info, itens, peHtml) => UI.secao({ titulo, info, corpoHtml:`${UI.lista(itens.map(linha), semNada)}
    <div class="fd-pe">${peHtml || ''}<button class="btn ghost" type="button" id="news-enviar-${tipo}" ${itens.length ? '' : 'disabled'} onclick="feedNewsEnviar('${tipo}')">Enviar agora</button></div>` });
  const inscritos = Number(p?.inscritos) || 0;
  const prox = p ? `<div class="fd-duo">${proxima('semanal', 'Equipe, semanal', 'Enviada toda semana, só quando há publicação nova. “Enviar agora” antecipa a edição.', p.equipe)}
    ${proxima('mensal', 'Comunidade, mensal', 'Enviada todo mês, só quando há publicação nova no site. “Enviar agora” antecipa a edição.', p.comunidade, `<span class="n-ajuda">${inscritos === 1 ? '1 inscrito confirmado' : `${inscritos} inscritos confirmados`}</span>`)}</div>` : '';
  const sit = n => n.status === 'cancelada' ? ['cancelado', 'Cancelada'] : n.status === 'enviada' || (n.destinatarios && n.enviados >= n.destinatarios) ? ['aprovado', 'Enviada'] : ['andamento2', 'Enviando'];
  const qtd = n => (n.itens || []).length;
  el.innerHTML = prox + UI.secao({ titulo:'Edições', corpoHtml:UI.tabela({ id:'news', rotulo:'Edições', linhas:feed.news, chave:n => n.id, lembrar:false, nomeDe:n => n.assunto, abrir:feedEdicao, vazio:{ texto:'Nenhuma edição.' },
    colunas:[
      { chave:'assunto', nome:'Edição', largura:'40%', valor:n => n.assunto, html:n => `<b>${esc(n.assunto)}</b><small>${qtd(n) === 1 ? '1 publicação' : `${qtd(n)} publicações`}${n.manual ? ', envio manual' : ''}</small>` },
      { chave:'publico', nome:'Público', valor:n => n.tipo === 'semanal' ? 'Equipe' : 'Comunidade' },
      { chave:'envio', nome:'Entregues', valor:n => Number(n.enviados) || 0, html:n => `${Number(n.enviados) || 0} de ${Number(n.destinatarios) || 0}${n.falhas ? `<small class="fd-falhas">${n.falhas === 1 ? '1 falha' : `${n.falhas} falhas`}</small>` : ''}` },
      { chave:'situacao', nome:'Situação', cel:'fim', valor:n => sit(n)[1], html:n => UI.estado(...sit(n)) },
      { chave:'criada', nome:'Criada', valor:n => n.criado_em, html:n => feedHora(n.criado_em) }] }) });
}
/* as publicações de uma edição */
function feedEdicao(n){
  NRO.folha({ titulo:n.assunto, subtitulo:`${n.tipo === 'semanal' ? 'Equipe' : 'Comunidade'}, ${fmtDT(n.criado_em)}`,
    corpoHtml:UI.lista((n.itens || []).map(i => UI.item({ titulo:i.titulo, fimHtml:i.tipo ? feedTag(i.tipo) : '' })), UI.vazio({ texto:'Nenhuma publicação.' })) });
}
async function feedNewsEnviar(tipo){
  const itens = (tipo === 'semanal' ? feed.pend.equipe : feed.pend.comunidade).length;
  if (!await NRO.perguntar({ titulo:'Enviar a edição agora?', texto:`${itens === 1 ? '1 publicação' : `${itens} publicações`} para ${tipo === 'semanal' ? 'a equipe' : 'a comunidade'}. O envio não pode ser desfeito.`, botao:'Enviar edição' })) return;
  try{
    const d = await feedRPC('newsletter_enviar_agora', { p_tipo:tipo });
    if (d?.status === 'vazio') toast('Nenhuma publicação nova para enviar.', true);
    else if (d?.status === 'ok') toast(`Edição criada: ${d.itens} publicações para ${d.destinatarios} pessoas.`);
    else throw new Error(d?.status || 'falhou');
    pageNewsletter();
  }catch(e){ falha(e, 'Não foi possível enviar a edição'); }
}

/* ---------------- a comunidade (importação) ---------------- */
function feedComunidade(){ if (!souAdmin()) return;
  abreModal(`<div class="n-tit"><h3>Importar comunidade</h3>${UI.info('Quem se descadastrou continua fora da lista.', 'Sobre a importação')}</div>
    <div class="fld fd-planilha"><label for="news-arq">Planilha</label><input id="news-arq" type="file" autofocus accept=".xlsx,.xls,.csv" aria-describedby="news-arq-aj" onchange="feedComunidadeLer(this.files[0])">
      <p class="n-ajuda" id="news-arq-aj">XLSX ou CSV, com as colunas nome, email e origem.</p></div>
    <p id="news-importar" role="status"></p>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button><button type="button" class="btn solid" id="news-importar-ok" onclick="NRO.ocupado(this,feedComunidadeSalvar)" disabled>Importar</button></div>`); }
async function feedComunidadeLer(file){
  try{
    if (!file) return;
    if (!window.XLSX) await carregarLib('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
    const wb = XLSX.read(await file.arrayBuffer(), { type:'array' });
    feed.importar = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval:'' });
    const n = feed.importar.length;
    $('#news-importar').textContent = n === 1 ? '1 registro.' : `${n} registros.`; $('#news-importar-ok').disabled = !n;
  }catch(e){ falha(e, 'Não foi possível ler a planilha'); }
}
async function feedComunidadeSalvar(){
  try{ const d = await feedRPC('comunidade_importar', { p_itens:feed.importar }); fechaModal(); toast(`${d.processados} registros processados.`); }
  catch(e){ falha(e, 'Não foi possível importar a comunidade'); }
}
function feedComunidadePagina(el = $('#sec-emails')){
  el.innerHTML = UI.secao({ titulo:'Comunidade', info:'Familiares, professores associados e parceiros que recebem a newsletter mensal, com as publicações do site. Quem se descadastrou continua fora, e quem se inscreve pelo site confirma por e-mail.',
    corpoHtml:'<div class="n-acoes"><button type="button" class="btn solid" onclick="feedComunidade()">Importar planilha</button><a class="btn ghost" href="#/servicos/newsletter">Newsletters</a></div>' });
}
