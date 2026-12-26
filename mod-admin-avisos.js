/* ============================================================
   GESTÃO · QUADRO DE AVISOS (#/admin/avisos)
   A barra do alto do Início: a lista em ordem, o formulário e o aviso como
   ele vai aparecer. A prévia não imita: é slideAviso (nucleo/inicio.js), a
   mesma função do Início, com o mesmo CSS e a mesma pintura.
     No computador   na largura da própria página, como no Início
     No celular      num quadro de 390 px com página própria, porque lá as
                     regras de tela estreita são outras
   Cada modelo aparece pintado, com o texto que está sendo escrito.

   Tabela portal_avisos. Quem edita: podeGerir (PAINEIS) e a RLS.
   ============================================================ */
const adAv = { tela:'grande', inicial:'', k:0 };
const AV_ICONE = { padrao:'megafone', destaque:'bandeira', hero:'aparencia', urgente:'alerta', evento:'evento', contagem:'relogio', numero:'cerquilha', progresso:'alvo', conquista:'trofeu', lista:'lista', citacao:'citacao', festas:'estrela' };
const AV_DICA = { padrao:'Um título e uma frase.', destaque:'Fundo escuro, para o que importa.', hero:'Título grande. *Palavra* sai em amarelo.', urgente:'Só para o que não espera.', evento:'A data em destaque.', contagem:'Quantos dias faltam para a data.',
  numero:'Um valor grande e o que ele mede.', progresso:'De 0 a 100, a faixa enche.', conquista:'Para celebrar.', lista:'Cada linha vira um item, até seis.', citacao:'Uma frase e quem disse.', festas:'A árvore de neurônios. *Palavra* em amarelo.' };
const avFamilia = a => AVISO_FAMILIAS.includes(a.familia) ? a.familia : AVISO_COR[a.layout] || 'cortex';
const avTitulo = a => String(a.titulo || 'Sem título').replace(/\*/g, '');
/* o que acontece com ele hoje: [marca, texto] */
function avSituacao(a){
  const h = hojeISO();
  if (!a.publicado) return ['rascunho', 'Escondido']; if (a.data_inicio && a.data_inicio > h) return ['espera', `Entra em ${UI.dataCurta(a.data_inicio)}`]; if (a.data_fim && a.data_fim < h) return ['vencido', `Saiu em ${UI.dataCurta(a.data_fim)}`];
  return ['aprovado', a.data_fim ? `No ar até ${UI.dataCurta(a.data_fim)}` : 'No ar'];
}

async function admAvisos(){
  const { data, error } = await sb.from('portal_avisos').select('*').order('ordem').order('criado_em', { ascending:false }), el = $('#sec-avisos'); if (!el) return;
  if (error){ el.innerHTML = admErro(`Não foi possível ler os avisos. ${admFaltaTabela(error, 'portal_avisos', 'soma_v10_portal.sql')}.`); return; }
  adminP.avisos = data || [];
  if (!adminP.avisos.some(a => a.id === adminP.sel)) adminP.sel = adminP.avisos[0]?.id || null;
  if (!adminP.avisos.length){ el.innerHTML = UI.secao({ corpoHtml:UI.vazio({ titulo:'Nenhum aviso', texto:'O primeiro aviso aparece no alto do Início de todos.', acaoHtml:`<button type="button" class="btn solid" onclick="novoAviso()">${UI.ic('mais')}Escrever um aviso</button>` }) }); return; }
  el.innerHTML = `<section class="av-previa" aria-label="Como o aviso aparece"><div class="av-previa-topo"><h2>Como aparece no Início</h2><div id="av-telas"></div></div><div id="a-preview"></div></section>
    <div class="av-duas"><div class="n-superficie av-lista"><div class="n-sup-topo"><h2>Avisos</h2><button type="button" class="btn ghost" onclick="novoAviso()">${UI.ic('mais')}Novo aviso</button></div><div id="av-lista"></div></div><div id="av-form"></div></div>`;
  avTelas(); avDesenhaLista(); desenhaFormAviso();
}
function avDesenhaLista(){
  $('#av-lista').innerHTML = UI.lista(adminP.avisos.map(a => { const [marca, texto] = avSituacao(a), fora = marca !== 'aprovado';
    return UI.item({ onclick:`selAviso('${a.id}')`, atual:a.id === adminP.sel, classe:fora ? 'av-fora' : '', iconeHtml:UI.quadro(AV_ICONE[a.layout] || 'megafone', { tom:avFamilia(a) }), titulo:avTitulo(a), detalhe:`${AVISO_LAYOUTS[a.layout]?.nome || 'Padrão'}, ${texto.charAt(0).toLowerCase() + texto.slice(1)}` }); }));
}
const avSujo = () => !!$('#a-titulo') && JSON.stringify(lerFormAviso()) !== adAv.inicial;
async function selAviso(id){
  if (id === adminP.sel) return;
  if (avSujo() && !await NRO.perguntar({ titulo:'Descartar o que você mudou?', texto:'O aviso aberto tem mudanças que não foram salvas.', botao:'Descartar', perigo:true })) return;
  adminP.sel = id; avDesenhaLista(); desenhaFormAviso();
}

/* ============================================================
   A PRÉVIA
   ============================================================ */
function avTelas(){ $('#av-telas').innerHTML = UI.recorte([['grande', 'Computador'], ['celular', 'Celular']], adAv.tela, 'avTela', 'Ver no'); }
function avTela(t){ adAv.tela = t; avTelas(); const el = $('#a-preview'); if (el) el.innerHTML = ''; atualizaPreview(); }
const avQuadro = a => `<div class="board"><div class="slide on">${slideAviso(a)}</div></div>`;
function atualizaPreview(){
  const el = $('#a-preview'); if (!el) return; const a = lerFormAviso();
  avMiniaturas(a);
  if (adAv.tela === 'grande') return void (el.innerHTML = avQuadro(a));
  let q = el.querySelector('iframe');
  if (!q){ q = document.createElement('iframe'); q.className = 'av-celular'; q.title = 'O aviso num celular de 390 pixels'; q.srcdoc = avPaginaCelular(); q.onload = avNoCelular; el.replaceChildren(q); return; }
  avNoCelular();
}
/* uma página mínima, com o CSS e as pinturas do portal: dentro dela, 390 px é a largura da tela */
const avPaginaCelular = () => { const r = document.documentElement, url = u => esc(new URL(u, location.href).href);
  return `<!doctype html><html lang="pt-BR" data-tema="${esc(r.dataset.tema || 'claro')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${[...document.querySelectorAll('link[rel="stylesheet"]')].map(l => `<link rel="stylesheet" href="${url(l.href)}">`).join('')}<script src="${url($('script[src*="nro-ui.js"]').src)}"><\/script></head>
    <body class="av-celular-corpo"><div id="sec-board"></div></body></html>`; };
function avNoCelular(){
  const q = $('#a-preview iframe'), d = q?.contentDocument, alvo = d?.getElementById('sec-board'); if (!alvo) return;
  alvo.innerHTML = avQuadro(lerFormAviso());
  /* o tema da página pode ter mudado com a prévia aberta */
  d.documentElement.dataset.tema = document.documentElement.dataset.tema || 'claro';
  const mede = () => { if (q.isConnected) q.style.height = Math.ceil(alvo.getBoundingClientRect().height) + 'px'; }; mede(); setTimeout(mede, 250);
}
document.addEventListener('nro:tema', () => { if ($('#a-preview iframe')) setTimeout(avNoCelular, 0); });

/* cada modelo com o texto que está sendo escrito; o que falta entra só no desenho */
const avAmostra = (a, layout) => ({ ...a, id:layout, layout, link_url:null, titulo:a.titulo || 'O título do aviso', corpo:a.corpo || (layout === 'lista' ? 'Um item\nOutro item' : layout === 'citacao' ? 'A frase aparece aqui.' : null),
  valor:a.valor || (layout === 'progresso' ? '60' : '42'), data_evento:a.data_evento || avDaqui(12) });
const avDaqui = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let avEspera;
function avMiniaturas(a){
  clearTimeout(avEspera);
  avEspera = setTimeout(() => document.querySelectorAll('#av-form .lay').forEach(b => { const q = b.querySelector('.lay-tela'), h = slideAviso(avAmostra(a, b.dataset.lay)).replace(/ vivo(?=[ >])/g, ''); if (q._html !== h){ q._html = h; q.innerHTML = h; } }), adAv.k ? 220 : 0);
  adAv.k = 1; avEscala();
}
/* a miniatura é o aviso inteiro, reduzido: a conta sai da largura do botão */
function avEscala(){ document.querySelectorAll('#av-form .lay-arte').forEach(x => x.style.setProperty('--k', (x.clientWidth / (innerWidth <= 760 ? 390 : 860)).toFixed(4))); }
addEventListener('resize', () => { if ($('#av-form')) avEscala(); });

/* ============================================================
   O FORMULÁRIO
   ============================================================ */
function lerFormAviso(){
  const v = id => $(id).value.trim() || null;
  return { titulo:$('#a-titulo').value.trim(), corpo:v('#a-corpo'), layout:$('#a-layout').value, familia:$('#a-familia').value || null, valor:v('#a-valor'), link_url:v('#a-url'), link_rotulo:v('#a-rotulo'),
    data_evento:$('#a-devento').value || null, data_inicio:$('#a-dini').value || null, data_fim:$('#a-dfim').value || null, ordem:parseInt($('#a-ordem').value, 10) || 100, publicado:$('#a-pub').checked };
}
function desenhaFormAviso(){
  const a = adminP.avisos.find(x => x.id === adminP.sel), el = $('#av-form'); if (!el || !a) return;
  const fam = (f, nome) => `<button type="button" class="fam-bt${(a.familia || '') === f ? ' on' : ''}${f ? ' tom-' + f : ''}" data-fam="${f}" aria-pressed="${(a.familia || '') === f}" onclick="escolheFamiliaAviso('${f}')"><i aria-hidden="true"></i>${esc(nome)}</button>`, muda = { oninput:'atualizaPreview()' };
  adAv.k = 0;
  el.innerHTML = UI.secao({ titulo:'Modelo', corpoHtml:`<input type="hidden" id="a-layout" value="${esc(AVISO_LAYOUTS[a.layout] ? a.layout : 'padrao')}"><div class="lay-opcoes" role="group" aria-label="Modelo do aviso">${Object.entries(AVISO_LAYOUTS).map(([k, l]) => { const on = (AVISO_LAYOUTS[a.layout] ? a.layout : 'padrao') === k;
        return `<button type="button" class="lay${on ? ' on' : ''}" data-lay="${k}" aria-pressed="${on}" onclick="escolheLayoutAviso('${k}')"><span class="lay-arte" aria-hidden="true"><span class="lay-tela"></span></span><b>${esc(l.nome)}</b><small>${esc(AV_DICA[k] || l.dica)}</small></button>`; }).join('')}</div>
      <input type="hidden" id="a-familia" value="${esc(a.familia || '')}"><h3 class="av-cor">Cor</h3><div class="fam-opcoes" role="group" aria-label="Cor do aviso">${fam('', 'A do modelo')}${AVISO_FAMILIAS.map(f => fam(f, AVISO_NOME_FAMILIA[f])).join('')}</div>` })
    + UI.secao({ titulo:'Texto', corpoHtml:`<div class="adm-dupla">
        <div class="cheia">${UI.campo({ id:'a-titulo', rotulo:'Título', valor:a.titulo, extra:muda })}</div><div class="cheia">${UI.campo({ id:'a-corpo', rotulo:'Texto', linhas:2, valor:a.corpo, extra:muda })}</div>
        <div id="a-valor-wrap">${UI.campo({ id:'a-valor', rotulo:'Valor', valor:a.valor, extra:{ ...muda, maxlength:24 } })}</div><div id="a-devento-wrap">${UI.campo({ id:'a-devento', rotulo:'Data', tipo:'date', valor:a.data_evento, extra:{ onchange:'atualizaPreview()' } })}</div>
        ${UI.campo({ id:'a-url', rotulo:'Endereço do botão', opcional:true, valor:a.link_url, exemplo:'https://…', extra:muda })}${UI.campo({ id:'a-rotulo', rotulo:'Texto do botão', opcional:true, valor:a.link_rotulo, exemplo:'Ver os prazos', extra:muda })}</div>` })
    + UI.secao({ titulo:'Quando aparece', corpoHtml:`<label class="check"><input id="a-pub" type="checkbox" ${a.publicado ? 'checked' : ''}> Mostrar no Início</label>
      <div class="adm-dupla tres">${UI.campo({ id:'a-dini', rotulo:'A partir de', tipo:'date', opcional:true, valor:a.data_inicio })}${UI.campo({ id:'a-dfim', rotulo:'Até', tipo:'date', opcional:true, valor:a.data_fim })}${UI.campo({ id:'a-ordem', rotulo:'Posição no rodízio', tipo:'number', valor:a.ordem, ajuda:'O menor número aparece primeiro.' })}</div>` })
    + `<div class="n-decisao"><p>${esc(avSituacao(a)[1])}${a.atualizado_em ? `, salvo ${esc(UI.quando(a.atualizado_em))}` : ''}</p><button type="button" class="btn perigo" onclick="excluirAviso('${esc(a.id)}')">Excluir</button><button type="button" class="btn solid dir" id="a-salvar" onclick="NRO.ocupado(this, () => salvarAviso('${esc(a.id)}'))">Salvar o aviso</button></div>`;
  ajustaCamposAviso(); adAv.inicial = JSON.stringify(lerFormAviso()); atualizaPreview();
}
/* cada modelo pede campos diferentes: o que não serve some */
function ajustaCamposAviso(){
  const L = $('#a-layout')?.value; if (!L) return;
  const rot = (id, t) => { $(id).closest('.fld').querySelector('label').textContent = t; };
  $('#a-devento-wrap').hidden = !['evento', 'contagem'].includes(L); $('#a-valor-wrap').hidden = !['numero', 'progresso'].includes(L);
  rot('#a-valor', L === 'progresso' ? 'Quanto já foi, de 0 a 100' : 'O número grande'); rot('#a-devento', L === 'contagem' ? 'A data que se espera' : 'Data do evento');
  rot('#a-corpo', { lista:'Itens, um por linha', citacao:'A frase', numero:'O que o número mede', contagem:'O que acontece nesse dia' }[L] || 'Texto, uma ou duas frases');
  rot('#a-titulo', L === 'citacao' ? 'Quem disse' : 'Título');
  $('#a-corpo').rows = L === 'lista' ? 5 : 2;
}
const avMarca = (sel, campo, v) => document.querySelectorAll(sel).forEach(b => { const on = b.dataset[campo] === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
function escolheLayoutAviso(k){ $('#a-layout').value = k; avMarca('#av-form .lay', 'lay', k); ajustaCamposAviso(); atualizaPreview(); }
function escolheFamiliaAviso(f){ $('#a-familia').value = f; avMarca('#av-form .fam-bt', 'fam', f); atualizaPreview(); }

async function salvarAviso(id){
  const v = lerFormAviso(); ['a-titulo', 'a-dfim'].forEach(c => UI.erroNoCampo(c, ''));
  if (!v.titulo) return UI.erroNoCampo('a-titulo', 'Escreva o título.');
  if (v.data_inicio && v.data_fim && v.data_fim < v.data_inicio) return UI.erroNoCampo('a-dfim', 'O fim vem antes do início.');
  try{
    const { error } = await sb.from('portal_avisos').update(v).eq('id', id); if (error) return toast('Não foi possível salvar: ' + error.message, true);
    const s = avSituacao(v); toast(s[0] === 'aprovado' ? 'Aviso salvo. Ele está no Início.' : s[0] === 'espera' ? `Aviso salvo. ${s[1]}.` : 'Aviso salvo, fora do Início.');
    adAv.inicial = JSON.stringify(v); await admAvisos();
  }catch(e){ falha(e, 'Não foi possível salvar'); }
}
async function novoAviso(){
  if (avSujo() && !await NRO.perguntar({ titulo:'Descartar o que você mudou?', texto:'O aviso aberto tem mudanças que não foram salvas.', botao:'Descartar', perigo:true })) return;
  const d = NRO.janela(`<h3>Novo aviso</h3><p>Ele nasce escondido. Você escolhe o modelo e mostra quando estiver pronto.</p><form id="av-novo">${UI.campo({ id:'av-novo-t', rotulo:'Título', extra:{ autocomplete:'off', maxlength:160 } })}
    <div class="n-acoes"><button type="button" class="btn ghost" data-fecha="">Cancelar</button><button class="btn solid">Criar o aviso</button></div></form>`, { tamanho:'pequena' });
  d.querySelector('#av-novo-t').focus();
  d.querySelector('form').onsubmit = async ev => {
    ev.preventDefault(); const titulo = d.querySelector('#av-novo-t').value.trim(); if (!titulo) return UI.erroNoCampo('av-novo-t', 'Escreva o título.');
    const { data, error } = await sb.from('portal_avisos').insert({ titulo, layout:'padrao', publicado:false, ordem:100 + adminP.avisos.length * 10, criado_por:quemSouEu() }).select().single();
    if (error) return UI.erroNoCampo('av-novo-t', 'Não foi possível criar: ' + error.message);
    d.close(); toast('Aviso criado, escondido.'); adminP.sel = data.id; await admAvisos(); $('#a-titulo')?.focus();
  };
}
async function excluirAviso(id){
  const a = adminP.avisos.find(x => x.id === id);
  if (!await NRO.perguntar({ titulo:`Excluir "${avTitulo(a || {})}"?`, texto:'Ele sai do Início de todos e não volta. Para tirar por um tempo, desmarque "Mostrar no Início".', botao:'Excluir', perigo:true })) return;
  const { error } = await sb.from('portal_avisos').delete().eq('id', id); if (error) return toast('Não foi possível excluir: ' + error.message, true);
  toast('Aviso excluído.'); adminP.sel = null; await admAvisos();
}
