/* ============================================================
   MÓDULO · STUDIO, o planejamento do conteúdo digital
   O quadro das publicações (ideia, produção, aprovação, pronta,
   publicada), o calendário da conta, as ideias, e o formulário do
   plano, que o criador também usa. Carregados sob demanda:
     mod-studio-publicacao   a página de uma publicação, a aprovação e as artes prontas
     mod-studio-config       quem entra, quem aprova, contas, imprensa do site e recursos
     mod-criador             o editor de peças
     mod-fotos               o banco de imagens

   Rotas:
     #/studio                      o quadro
     #/studio/calendario           o mês ou a semana, com o que sai em cada dia
     #/studio/ideias               as ideias soltas, e a captura rápida
     #/studio/criar[/<modelo>]     o criador (mod-criador)
     #/studio/modelos              a galeria dos modelos (mod-criador)
     #/studio/banco                o banco de imagens: avaliar uma foto de cada vez (mod-fotos, 2.26.0)
     #/studio/POST-14              uma publicação (e, nela, Subir artes prontas: 2.31.0)
     #/studio/POST-14/arte         a arte dela, no criador
     #/studio/config[/<aba>]       acesso, contas, imprensa, recursos

   Precisa da migração db/v23_studio.sql.
   Quadro e calendário são os da biblioteca (NRO.quadro, NRO.calendario).
   ============================================================ */

const studioM = { pubs:[], aprov:[], erro:null, lembrou:false, urls:{},
  vista:{}, rede:'', cal:{ visao:'mes', ref:null }, pilar:'',
  recursos:null, imprensa:null };

const ST_COLUNAS = STUDIO_STATUS.map(s => s[0]);
/* a marca de cada situação (NRO_ESTADOS) e a cor dela no calendário */
const ST_ESTADO = { ideia:'rascunho', producao:'andamento', aprovacao:'espera', pronta:'andamento3', publicada:'aprovado', arquivada:'cancelado' };
const ST_COR_STATUS = { ideia:'var(--neutro)', producao:'var(--info)', aprovacao:'var(--atencao)', pronta:'var(--serie-1)', publicada:'var(--ok)', arquivada:'var(--neutro)' };
const ST_PILAR_TOM = { educar:'retina', inspirar:'dendrito', conectar:'ion', entreter:'lumen', institucional:'cortex', convidar:'neuron' };
const stRotStatus = s => STUDIO_STATUS.find(x => x[0] === s)?.[1] || (s === 'arquivada' ? 'Arquivada' : s);
const stEstado = s => UI.estado(ST_ESTADO[s] || 'rascunho', stRotStatus(s));
const stEu = () => state.perfil?.registro;
const stMin = () => state.studioCfg?.aprovacoes_minimas || 1;
const stMembro = r => (state.membros || []).find(m => m.registro === r);

/* ---------------- dados ---------------- */
const ST_COLS = 'id,numero,codigo,titulo,status,modelo,categoria,pilar,redes,formato,data_publicacao,responsavel,criado_por,'
  + 'imagens,versao,enviado_por,enviado_em,aprovado_em,link,publicado_em,colaboradores,criado_em,atualizado_em';
async function stCarregar(){
  const [p, a] = await Promise.all([
    sb.from('studio_publicacoes').select(ST_COLS).order('data_publicacao', { ascending:true }),
    sb.from('studio_aprovacoes').select('publicacao_id,versao,registro,nome,decisao,criado_em')
  ]);
  if (p.error){ studioM.erro = p.error; return false; }
  studioM.erro = null;
  studioM.pubs = p.data || [];
  studioM.aprov = a.data || [];
  /* o lembrete da véspera: se o pg_cron não estiver ligado, quem abre o
     Studio dispara (a função é idempotente) */
  if (!studioM.lembrou){ studioM.lembrou = true; sb.rpc('studio_lembretes').then(() => {}, () => {}); }
  return true;
}
const stAprovacoes = p => studioM.aprov.filter(a => a.publicacao_id === p.id && a.versao === p.versao && a.decisao === 'aprovada');
const stEsperaMim = p => p.status === 'aprovacao' && podeAprovarStudio() && p.enviado_por !== stEu()
  && !stAprovacoes(p).some(a => a.registro === stEu());
/* links assinados das artes, guardados por uma hora */
async function stUrls(caminhos){
  const agora = Date.now();
  const faltam = [...new Set(caminhos.filter(c => c && !(studioM.urls[c]?.ate > agora)))];
  if (faltam.length){
    const { data } = await sb.storage.from('studio').createSignedUrls(faltam, 3600).catch(() => ({ data:null })) || {};
    (data || []).forEach(d => { if (d.signedUrl) studioM.urls[d.path] = { url: d.signedUrl, ate: agora + 3500e3 }; });
  }
  return c => studioM.urls[c]?.url || '';
}
function stQuando(iso, curto){
  if (!iso) return '';
  const d = new Date(iso);
  const dia = d.toLocaleDateString('pt-BR', curto ? { day:'2-digit', month:'2-digit' } : { weekday:'short', day:'2-digit', month:'short' }).replaceAll('.', '');
  return `${dia}, ${d.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' })}`;
}
const stAtrasada = p => p.data_publicacao && !['publicada', 'arquivada'].includes(p.status) && new Date(p.data_publicacao) < new Date();
const stRedes = redes => (redes || []).map(r => STUDIO_REDES[r]?.l).filter(Boolean).join(', ');

/* ---------------- a rota ---------------- */
const stEsqueleto = (n = 5) => UI.secao({ corpoHtml:UI.esqueleto(n) });
const stFalhou = (titulo, e, fazer = 'stRecarregarTela()') => UI.nota('erro', `<b>${esc(titulo)}</b><p>${esc(e?.message || e || 'Sem resposta do banco')}. Confira a conexão e tente de novo.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="${fazer}">Tentar de novo</button></div>`);
/* carrega o módulo que a tela pede; devolve false se não veio ou se a pessoa já saiu dali */
async function stModulo(nome, titulo){
  const h = location.hash;
  try { await carregarModulo(nome); return location.hash === h; }
  catch(e){ if (location.hash === h) $('#main').innerHTML = stTopo(titulo, { acoes:[] }) + stFalhou('A tela não carregou.', e); return false; }
}
async function pageStudio(sub, sub2){
  const h = location.hash;
  /* o endereço antigo da curadoria, com qualquer aba (o sem aba, nucleo/rotas.js já troca) */
  if (sub === 'curadoria') return location.replace('#/studio/banco');
  if (sub === 'criar' || sub === 'modelos'){
    $('#main').innerHTML = stTopo(sub === 'criar' ? 'Criar publicação' : 'Modelos', { acoes:[] }) + stNav(sub) + stEsqueleto(6);
    if (!await stModulo('criador', sub === 'criar' ? 'Criar publicação' : 'Modelos')) return;
    return sub === 'criar' ? crPaginaCriar(sub2) : crPaginaModelos();
  }
  if (!$('#main .n-cab')) $('#main').innerHTML = stTopo('Studio', { acoes:[] }) + stEsqueleto();
  const ok = await stCarregar();
  if (location.hash !== h) return;
  if (!ok){
    $('#main').innerHTML = stTopo('Quadro de publicações', { acoes:[] }) + UI.nota('erro', `<b>O Studio não carregou.</b><p>${esc(studioM.erro?.message || '')}. Confira se a migração <code>db/v23_studio.sql</code> foi aplicada.</p>
      <div class="n-acoes"><button type="button" class="btn ghost" onclick="stRecarregarTela()">Tentar de novo</button><a class="btn ghost" href="#/studio/criar">Criar sem salvar no quadro</a></div>`);
    return;
  }
  if (!sub) return stQuadro();
  if (sub === 'banco'){
    if (!await stModulo('fotos', 'Banco de imagens')) return;
    return fotoBancoImagens(o => stTopo('Banco de imagens', o) + stNav('banco'));
  }
  if (sub === 'calendario') return stCalendario();
  if (sub === 'ideias') return stIdeias();
  if (sub === 'config'){ if (await stModulo('studio-config', 'Configurações')) stConfig(sub2 || 'acesso'); return; }
  if (/^post-\d+$/i.test(sub)){
    const cod = sub.toUpperCase();
    if (sub2 === 'arte'){
      const { data, error } = await sb.from('studio_publicacoes').select('*').eq('codigo', cod).maybeSingle();
      if (error || !data) return stNaoAchou(cod);
      if (await stModulo('criador', data.titulo)) return crPaginaArte(data);
      return;
    }
    if (await stModulo('studio-publicacao', cod)) return stPublicacao(cod);
    return;
  }
  return stNaoAchou(sub);
}
function stNaoAchou(cod){
  $('#main').innerHTML = stTopo('Studio', { acoes:[] }) + stNav('') + UI.secao({ corpoHtml:UI.vazio({ titulo:`Nenhuma publicação com o código ${cod}.`, acaoHtml:'<a class="btn ghost" href="#/studio">Quadro de publicações</a>' }) });
}
function stNav(atual){
  return UI.secoes([['', 'Quadro', '#/studio', studioM.pubs.filter(stEsperaMim).length], ...[['calendario', 'Calendário'], ['ideias', 'Ideias'], ['criar', 'Criar'], ['modelos', 'Modelos'], ['banco', 'Banco de imagens'], ['config', 'Configurações']]
    .map(([k, l]) => [k, l, '#/studio/' + k])], atual, 'Studio');
}
/* sem acoes, as três de criar: a ideia, as artes prontas e a peça */
const stTopo = (titulo, { acoes, ...o } = {}) => UI.cab({ titulo, ...o, acoes: acoes ?? [`<button type="button" class="btn ghost" onclick="stModalIdeia()">Nova ideia</button>`,
  `<button type="button" class="btn ghost" onclick="stModalArtes()">${UI.ic('subir')}Subir artes prontas</button>`,
  `<a class="btn solid" href="#/studio/criar">${UI.ic('mais')}Criar publicação</a>`] });
async function stModalArtes(id){
  try { await carregarModulo('studio-publicacao'); } catch(e){ return falha(e, 'A janela não abriu'); }
  stArtesAbrir(id);
}

/* ============================================================
   O QUADRO
   ============================================================ */
const stNoQuadro = () => { const t = v => v ? new Date(v).getTime() : 8.64e15;
  return studioM.pubs.filter(p => p.status !== 'arquivada').sort((a, b) => a.status === 'publicada' && b.status === 'publicada'
    ? (t(b.publicado_em || b.data_publicacao) % 8.64e15) - (t(a.publicado_em || a.data_publicacao) % 8.64e15) : t(a.data_publicacao) - t(b.data_publicacao)); };
const stNaSemana = p => { const h = new Date(); h.setHours(0, 0, 0, 0); const d = p.data_publicacao && new Date(p.data_publicacao); return !!d && p.status !== 'publicada' && d >= h && d < new Date(h.getTime() + 7 * 864e5); };
const stSemData = p => !p.data_publicacao && !['publicada', 'arquivada'].includes(p.status);
const stTextoBusca = p => [p.codigo, p.titulo, p.categoria && studioTipo(p.categoria)?.[1]].filter(Boolean).join(' ');
const stRedesUsadas = () => [...new Set(studioM.pubs.flatMap(p => p.redes || []))].filter(r => STUDIO_REDES[r]).map(r => [r, STUDIO_REDES[r].l]);
function stResumo(){
  const l = stNoQuadro(), mim = l.filter(stEsperaMim).length, atras = l.filter(stAtrasada).length, sem = l.filter(stNaSemana).length;
  return `${sem} nos próximos 7 dias${mim ? `, ${mim} ${mim === 1 ? 'aguarda' : 'aguardam'} a sua aprovação` : ''}${atras ? `, ${atras} com a data vencida` : ''}.`;
}
async function stQuadro(){
  $('#main').innerHTML = stTopo('Quadro de publicações', { guiaHtml:`<span id="st-resumo" role="status">${stResumo()}</span>`,
    info:'Uma publicação só chega a “Pronta para publicar” pela aprovação, e a “Publicada” depois de pronta.' }) + stNav('') + '<div id="st-quadro"></div>';
  studioM.quadro = NRO.quadro($('#st-quadro'), { id:'studio', rotulo:'Quadro de publicações', cartoes:stNoQuadro(), chave:p => p.id, coluna:p => p.status, cartao:stCartao, porVez:20, inicial:studioM.vista,
    colunas:ST_COLUNAS.map(k => ({ chave:k, nome:stRotStatus(k), estado:ST_ESTADO[k], criar:k === 'ideia' })),
    podeMover:() => true, aoMover:(p, { coluna, deColuna }) => coluna === deColuna ? false : stLevar(p, coluna),
    criar:{ texto:'Nova ideia', exemplo:'Mostrar a bancada de testes num reels', coluna:'ideia', aoCriar:stIdeiaRapida, mais:t => stModalIdeia(t) },
    acoes:p => [{ texto:'Mudar a data', icone:'calendario', fazer:() => stModalData(p.id) }, { texto:'Copiar link', icone:'link', fazer:() => copiar(`${location.origin}${location.pathname}#/studio/${p.codigo}`) }],
    busca:{ exemplo:'Código ou título', texto:stTextoBusca },
    filtros:[{ chave:'rede', nome:'Rede', todos:'Todas', opcoes:stRedesUsadas(), valor:p => p.redes }],
    atalhos:[{ chave:'mim', nome:'Aguardam a sua aprovação', passa:stEsperaMim, tom:'atencao' }, { chave:'vencida', nome:'Data vencida', passa:stAtrasada, tom:'erro' },
      { chave:'semana', nome:'Próximos 7 dias', passa:stNaSemana }, { chave:'semdata', nome:'Sem data', passa:stSemData }, { chave:'minhas', nome:'Minhas', passa:p => p.responsavel === stEu() || p.criado_por === stEu() }],
    aoFiltrar:e => { studioM.vista = { busca:e.busca, filtros:{ ...e.filtros }, atalho:e.atalho }; }, vazio:{ titulo:'Nenhuma publicação com esse filtro.' } });
  const q = studioM.quadro, cams = stNoQuadro().map(p => p.imagens?.[0]?.caminho).filter(Boolean);
  if (cams.length){ await stUrls(cams); if (studioM.quadro === q && $('#st-quadro')) q.mudar({}); }
}
/* o quadro com os dados de agora, sem redesenhar a tela em volta */
function stQuadroRefaz(){
  if (!$('#st-quadro')) return;
  studioM.quadro.cartoes(stNoQuadro()); $('#st-resumo').textContent = stResumo();
}
function stCartao(p){
  const url = studioM.urls[p.imagens?.[0]?.caminho]?.url, resp = stMembro(p.responsavel), tipo = studioTipo(p.categoria), pil = STUDIO_PILARES[p.pilar];
  return { href:'#/studio/' + p.codigo, titulo:p.titulo, codigo:p.codigo, de:stRedes(p.redes), alerta:stEsperaMim(p) ? 'Aguarda a sua aprovação' : '', apagado:p.status === 'publicada',
    etiquetas:[tipo && { nome:tipo[1] }, pil && { nome:pil[0], tom:ST_PILAR_TOM[p.pilar] }].filter(Boolean),
    sinais:[p.status === 'aprovacao' && { icone:'visto', texto:`${stAprovacoes(p).length}/${stMin()}`, dica:'Aprovações desta versão' }],
    prazo:p.data_publicacao ? { texto:stQuando(p.data_publicacao, true), tom:stAtrasada(p) ? 'erro' : '' } : null,
    pessoas:resp ? [resp] : [], extraHtml:url ? `<img class="st-thumb" src="${esc(url)}" alt="" loading="lazy">` : '' };
}
/* As regras de mudança de coluna: pronta só pela aprovação; publicada só depois
   de pronta, com o link; a ideia que já tem arte pede confirmação. Devolve true
   quando o banco aceitou; false devolve o cartão ao lugar. */
async function stLevar(p, st){
  if (p.status === st) return false;
  if (st === 'pronta' && stAprovacoes(p).length < stMin()){
    toast(p.status === 'aprovacao' ? 'Falta a aprovação. Quem aprova decide na página da publicação.' : 'A publicação passa antes pela aprovação: leve para “Em aprovação”.', true);
    return false;
  }
  if (st === 'publicada'){
    if (p.status !== 'pronta'){ toast('Só uma publicação pronta passa a publicada.', true); return false; }
    stModalPublicada(p.id); return false;
  }
  if (st === 'ideia' && p.imagens?.length && !await NRO.perguntar({ titulo:`Voltar ${p.codigo} para ideias?`, texto:'A publicação já tem arte. A arte continua nela.', botao:'Voltar para ideias' })) return false;
  if (!await stMoverNoBanco(p.id, st)) return false;
  await stCarregar(); stQuadroRefaz();
  return true;
}
async function stMoverNoBanco(id, st, link){
  const { data, error } = await sb.rpc('studio_mover', { p_id: id, p_status: st, p_link: link || null });
  if (error || data?.status !== 'ok'){
    toast(data?.status === 'precisa_aprovacao' ? 'Falta a aprovação.' : motivoRPC(data, error, 'Não foi possível mover'), true);
    return false;
  }
  toast(st === 'aprovacao' ? 'Publicação enviada para aprovação.' : `Publicação movida para “${stRotStatus(st)}”.`);
  return true;
}
async function stMover(id, st, link){
  if (!await stMoverNoBanco(id, st, link)) return false;
  await stRecarregarTela();
  return true;
}
async function stRecarregarTela(){ const r = route(); await pageStudio(r.sub, r.sub2); }
const stPeloId = id => studioM.pubs.find(x => x.id === id) || (studioM.atual?.id === id ? studioM.atual : null);
function stModalPublicada(id){
  const p = stPeloId(id);
  abreModal(`<h3>Marcar como publicada</h3><p>${esc(p?.codigo || '')}, ${esc(p?.titulo || '')}</p>
    ${UI.campo({ id:'st-link', rotulo:'Link da publicação', tipo:'url', valor:p?.link || '', exemplo:'https://www.instagram.com/p/…', opcional:true })}
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" onclick="NRO.ocupado(this,()=>stPublicadaOk('${id}'))">Marcar como publicada</button></div>`);
  setTimeout(() => $('#st-link')?.focus(), 30);
}
async function stPublicadaOk(id){ const l = $('#st-link').value.trim(); fechaModal(); await stMover(id, 'publicada', l); }

/* ============================================================
   IDEIAS
   ============================================================ */
const ST_PARTIDAS = {
  educar:        ['Como funciona, em 5 lâminas, a tecnologia de um dos nossos projetos', 'Um termo técnico explicado para quem não é da área', 'O erro mais comum de quem começa em eletrônica'],
  inspirar:      ['A história de um atleta ou paciente parceiro', 'Uma frase de alguém da equipe sobre por que faz o que faz', 'Uma data que importa para a engenharia e a saúde'],
  conectar:      ['Um dia de trabalho no LABBIO, em fotos', 'Quem é quem: apresentar um grupo da equipe', 'Parabéns para uma equipe parceira'],
  entreter:      ['Enquete: qual projeto você quer ver nos stories?', 'Antes e depois de um protótipo', 'Caixa de perguntas sobre engenharia biomédica'],
  institucional: ['Saímos na mídia: a reportagem mais recente', 'Artigo publicado: o resumo em linguagem simples', 'Conquista: o resultado de uma competição'],
  convidar:      ['Save the date do próximo evento', 'Processo seletivo: as inscrições abriram', 'Convite para conhecer o laboratório']
};
const ST_NADA = ['', 'Sem definir'];
const ST_OP_TIPOS = () => [ST_NADA, ...STUDIO_TIPOS.map(t => [t[0], t[1]])], ST_OP_FORMATOS = () => [ST_NADA, ...Object.entries(STUDIO_FORMATOS)],
  ST_OP_PILARES = () => [ST_NADA, ...Object.entries(STUDIO_PILARES).map(([k, [l]]) => [k, l])];
/* as redes: marca quantas quiser. O id é o do grupo, e stRedesLidas lê o que ficou marcado */
const stCampoRedes = (id, sel = []) => `<div class="fld" id="${id}"><span class="n-rot">Redes</span>${UI.escolhas({ nome:id, varias:true, rotulo:'Redes', itens:Object.entries(STUDIO_REDES).map(([k, r]) => [k, r.l]), valor:sel })}</div>`;
const stRedesLidas = sel => [...document.querySelectorAll(sel + ' input:checked')].map(b => b.value);

function stIdeias(){
  const todas = studioM.pubs.filter(p => p.status === 'ideia').sort((a, b) => new Date(b.criado_em) - new Date(a.criado_em));
  if (studioM.pilar && !todas.some(p => p.pilar === studioM.pilar)) studioM.pilar = '';
  const ideias = todas.filter(p => !studioM.pilar || p.pilar === studioM.pilar);
  const pilares = Object.entries(STUDIO_PILARES).map(([k, [l]]) => [k, l, todas.filter(p => p.pilar === k).length]).filter(x => x[2]);
  $('#main').innerHTML = stTopo('Ideias', { guia:`${todas.length} ${todas.length === 1 ? 'ideia guardada' : 'ideias guardadas'}.`, acoes:['<button type="button" class="btn ghost st-ideia-abre" onclick="stModalIdeia()">Nova ideia</button>', `<a class="btn ghost" href="#/studio/criar">${UI.ic('mais')}Criar publicação</a>`] }) + stNav('ideias')
    + `<div class="n-objeto st-ideias-tela"><div>${UI.secao({ titulo:'Ideias guardadas', acaoHtml:pilares.length > 1 ? UI.recorte([['', `Todas (${todas.length})`], ...pilares.map(([k, l, n]) => [k, `${l} (${n})`])], studioM.pilar, 'stIdeiasPilar', 'Pilar') : '',
        corpoHtml:`<div class="st-ideias">${UI.lista(ideias.map(stIdeiaItem), UI.vazio({ titulo:'Nenhuma ideia guardada.' }))}</div>` })}</div>
    <aside class="n-lateral">${UI.secao({ titulo:'Nova ideia', corpoHtml:`<form onsubmit="event.preventDefault();NRO.ocupado(this.querySelector('.solid'),stGuardarIdeia)">
        ${UI.campo({ id:'id-txt', rotulo:'Ideia', linhas:3, exemplo:'Mostrar a bancada de testes da órtese num reels' })}
        ${UI.campo({ id:'id-tipo', rotulo:'Tipo', opcoes:ST_OP_TIPOS(), extra:{ onchange:'stIdeiaTipo(this.value)' }, info:'O tipo sugere o formato e o pilar.' })}
        ${UI.campo({ id:'id-formato', rotulo:'Formato', opcoes:ST_OP_FORMATOS() })}${UI.campo({ id:'id-pilar', rotulo:'Pilar', opcoes:ST_OP_PILARES() })}
        ${stCampoRedes('id-redes')}
        <div class="n-acoes"><button class="btn solid">Guardar ideia</button></div></form>` })}
      ${UI.secao({ titulo:'Pontos de partida', corpoHtml:Object.entries(ST_PARTIDAS).map(([k, xs]) => `<details class="st-partida"><summary>${esc(STUDIO_PILARES[k][0])}</summary>
        <ul>${xs.map((x, i) => `<li><button type="button" onclick="stPartir('${k}',${i})">${esc(x)}</button></li>`).join('')}</ul></details>`).join('') })}</aside></div>`;
}
function stIdeiasPilar(k){ studioM.pilar = k; stIdeias(); }
function stPartir(k, i){ $('#id-txt').value = ST_PARTIDAS[k][i]; $('#id-pilar').value = k; $('#id-txt').focus(); }
function stIdeiaTipo(t){
  const x = studioTipo(t); if (!x) return;
  if (x[2] && !$('#id-pilar').value) $('#id-pilar').value = x[2];
  if (x[3] && !$('#id-formato').value) $('#id-formato').value = x[3];
}
function stIdeiaItem(p){
  const tipo = studioTipo(p.categoria), pil = STUDIO_PILARES[p.pilar], quem = stMembro(p.criado_por);
  return UI.item({ href:'#/studio/' + p.codigo, titulo:p.titulo, quebra:true, detalheHtml:`<span class="n-cod">${esc(p.codigo)}</span> ${esc([tipo?.[1], STUDIO_FORMATOS[p.formato] || p.formato, pil?.[0], stRedes(p.redes), quem && primeiroNome(quem.nome), fmtD(p.criado_em)].filter(Boolean).join(', '))}`,
    fimHtml:`<a class="btn ghost mini" href="#/studio/${esc(p.codigo)}/arte">Criar a arte</a><button type="button" class="n-bic" aria-haspopup="menu" aria-label="Outras ações de ${esc(p.codigo)}" onclick="stIdeiaMenu(this,'${p.id}')">${UI.ic('opcoes')}</button>` });
}
function stIdeiaMenu(bt, id){
  const p = stPeloId(id);
  NRO.menu(bt, [{ texto:'Marcar a data', icone:'calendario', fazer:() => stModalData(id) }, { texto:'Abrir', icone:'ver', href:'#/studio/' + p.codigo },
    ...(p.criado_por === stEu() || podeAprovarStudio() ? ['-', { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => stExcluir(id) }] : [])]);
}
async function stIdeiaSalvar(p){
  const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { status:'ideia', ...p } });
  if (error || data?.status !== 'ok'){ toast(motivoRPC(data, error, 'Não foi possível guardar'), true); return false; }
  toast(`Ideia guardada: ${data.codigo}.`);
  return true;
}
/* a ideia de uma linha, direto na coluna */
async function stIdeiaRapida(titulo){
  if (!await stIdeiaSalvar({ titulo })) return false;
  await stCarregar(); stQuadroRefaz();
}
async function stGuardarIdeia(){
  const titulo = $('#id-txt').value.trim();
  if (!UI.erroNoCampo('id-txt', titulo ? '' : 'Escreva a ideia.')) return;
  if (!await stIdeiaSalvar({ titulo, categoria: $('#id-tipo').value, formato: $('#id-formato').value, pilar: $('#id-pilar').value, redes: stRedesLidas('#id-redes'), modelo: $('#id-tipo').value })) return;
  await stCarregar(); stIdeias();
}
function stModalIdeia(texto = ''){
  abreModal(`<h3>Nova ideia</h3>
    ${UI.campo({ id:'mi-txt', rotulo:'Ideia', linhas:3, valor:texto, exemplo:'Mostrar a bancada de testes da órtese num reels' })}
    <div class="form-grid">${UI.campo({ id:'mi-tipo', rotulo:'Tipo', opcoes:ST_OP_TIPOS() })}${UI.campo({ id:'mi-formato', rotulo:'Formato', opcoes:ST_OP_FORMATOS() })}</div>
    ${stCampoRedes('mi-redes')}
    <div class="n-acoes"><a class="btn ghost" href="#/studio/criar" onclick="fechaModal()">Importar publicação por IA</a><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" onclick="NRO.ocupado(this,stModalIdeiaOk)">Guardar</button></div>`, '', true);
  setTimeout(() => $('#mi-txt')?.focus(), 30);
}
async function stModalIdeiaOk(){
  const titulo = $('#mi-txt').value.trim(), tipo = $('#mi-tipo').value;
  if (!UI.erroNoCampo('mi-txt', titulo ? '' : 'Escreva a ideia.')) return;
  if (!await stIdeiaSalvar({ titulo, categoria: tipo, modelo: tipo, formato: $('#mi-formato').value || studioTipo(tipo)?.[3] || '', pilar: studioTipo(tipo)?.[2] || '', redes: stRedesLidas('#mi-redes') })) return;
  fechaModal(); await stRecarregarTela();
}

/* ---------------- a data e a exclusão, de qualquer tela ---------------- */
const stDiaHora = d => d ? [isoDia(d), `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`] : ['', ''];
function stModalData(id){
  const p = stPeloId(id); if (!p) return;
  const [dia, hora] = stDiaHora(p.data_publicacao ? new Date(p.data_publicacao) : null);
  abreModal(`<h3>Data da publicação</h3><p>${esc(p.codigo)}, ${esc(p.titulo)}</p>
    <div class="form-grid">${UI.campo({ id:'md-d', rotulo:'Dia', tipo:'date', valor:dia, info:'O responsável recebe um lembrete por e-mail na véspera.' })}${UI.campo({ id:'md-h', rotulo:'Hora', tipo:'time', valor:hora || '18:00' })}</div>
    <div class="n-acoes">${dia ? `<button type="button" class="btn ghost" onclick="stDataOk('${id}',true)">Tirar a data</button>` : ''}
      <button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button><button type="button" class="btn solid" onclick="NRO.ocupado(this,()=>stDataOk('${id}'))">Salvar</button></div>`);
  $('#md-d').focus();
}
async function stDataOk(id, tirar){
  const d = $('#md-d').value, h = $('#md-h').value || '18:00';
  if (!tirar && !UI.erroNoCampo('md-d', d ? '' : 'Informe o dia.')) return;
  const iso = tirar ? '' : new Date(`${d}T${h}`).toISOString();
  const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { id, data_publicacao: iso } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível salvar'), true);
  fechaModal(); toast(tirar ? 'A publicação ficou sem data.' : 'Data marcada.');
  await stRecarregarTela();
}
async function stExcluir(id){
  const p = stPeloId(id);
  if (!await NRO.perguntar({ titulo:`Excluir ${p?.codigo || 'a publicação'}?`, texto:`${p?.titulo || 'A publicação'}${p?.imagens?.length ? ' e as artes dela saem' : ' sai'} do Studio. Não é possível desfazer.`, botao:'Excluir', perigo:true })) return;
  const { data, error } = await sb.rpc('studio_excluir', { p_id: id });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível excluir'), true);
  /* as artes e as fotos de origem, no Storage */
  const { data: arqs } = await sb.storage.from('studio').list(id).catch(() => ({ data:null })) || {};
  const { data: fontes } = await sb.storage.from('studio').list(id + '/fontes').catch(() => ({ data:null })) || {};
  const cams = [...(arqs || []).filter(a => a.id).map(a => id + '/' + a.name), ...(fontes || []).map(a => id + '/fontes/' + a.name),
    ...(data.imagens || []).map(x => x.caminho)].filter(Boolean);
  if (cams.length) sb.storage.from('studio').remove([...new Set(cams)]).catch(() => {});
  toast(`${data.codigo} excluída.`);
  if (/^#\/studio\/post-/i.test(location.hash)) location.hash = '#/studio';
  else await stRecarregarTela();
}

registrarBusca({
  fonte:'studio', rotulo:'Publicações',
  buscar: (t) => filtrarSimples(studioM.pubs.filter(p => p.status !== 'arquivada').map(p => ({
    codigo: p.codigo, titulo: p.titulo,
    sub: stRotStatus(p.status) + (p.data_publicacao ? ', ' + stQuando(p.data_publicacao, true) : ''),
    href: '#/studio/' + p.codigo })), t, 6)
});

/* ============================================================
   CALENDÁRIO: o da Agenda (NRO.calendario). Arrastar para um dia muda a
   data e mantém a hora; na semana, muda a hora também. O que não tem data
   fica ao lado, pronto para ser arrastado, e soltar ali tira a data.
   ============================================================ */
function stCalendario(){
  studioM.cal.ref ||= hojeISO();
  $('#main').innerHTML = stTopo('Calendário', { guiaHtml:'<span id="st-cal-guia" role="status"></span>', info:'Arraste uma publicação para mudar a data. O responsável recebe um lembrete por e-mail na véspera.' }) + stNav('calendario')
    + `<div class="n-objeto st-cal"><div id="st-cal"></div><aside class="n-lateral"><section class="n-secao st-semdata" id="st-semdata"></section>
      <section class="n-secao"><h2 class="sr">Situações</h2><ul class="st-legenda">${ST_COLUNAS.map(s => `<li style="--c:${ST_COR_STATUS[s]}">${esc(stRotStatus(s))}</li>`).join('')}</ul></section></aside></div>`;
  const cal = studioM.agenda = NRO.calendario($('#st-cal'), { id:'studio', rotulo:'Publicações por data', ...studioM.cal, itens:[], max:4, visoes:['semana', 'mes', 'lista'],
    barraHtml:`<select class="st-cal-rede" aria-label="Rede" onchange="studioM.rede=this.value;stCalendarioItens()">${[['', 'Todas as redes'], ...stRedesUsadas()].map(([v, t]) => `<option value="${v}"${v === studioM.rede ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`,
    vazio:{ titulo:'Nenhuma publicação no período.' },
    aoIr:(visao, ref) => { studioM.cal = { visao, ref }; cal.ir(visao, ref); stCalendarioGuia(); },
    podeMover:() => true, aoMover:(i, { dia, hi }) => stMudarData(i.id, dia, hi) });
  stCalendarioItens(); stSoltarSemData(cal);
}
const stNoCalendario = () => studioM.pubs.filter(p => p.status !== 'arquivada' && (!studioM.rede || (p.redes || []).includes(studioM.rede)));
function stCalendarioItens(){
  if (!$('#st-cal')) return;
  studioM.agenda.itens(stNoCalendario().filter(p => p.data_publicacao).map(p => { const d = new Date(p.data_publicacao), hi = d.getHours() * 60 + d.getMinutes();
    return { id:p.id, titulo:p.titulo, cor:ST_COR_STATUS[p.status], de:isoDia(d), hi, hf:Math.min(hi + 30, 1439), href:'#/studio/' + p.codigo, sub:[p.codigo, stRotStatus(p.status), stRedes(p.redes)].filter(Boolean).join(', ') }; }));
  const sem = stNoCalendario().filter(stSemData);
  $('#st-semdata').innerHTML = `<div class="n-secao-topo"><h2>Sem data</h2><span class="n-n">${sem.length || ''}</span></div>${sem.length ? `<ul>${sem.map(p => `<li class="st-solto" draggable="true" data-i="${esc(p.id)}" style="--c:${ST_COR_STATUS[p.status]}"><a class="n-cobre" href="#/studio/${esc(p.codigo)}" draggable="false">${esc(p.titulo)}</a><small>${esc(stRotStatus(p.status))}</small>
      <button type="button" class="n-bic p" data-dica="Marcar a data" aria-label="Marcar a data de ${esc(p.codigo)}" onclick="stModalData('${p.id}')">${UI.ic('calendario')}</button></li>`).join('')}</ul>` : '<p class="n-ajuda">Nenhuma publicação sem data.</p>'}`;
  stCalendarioGuia();
}
function stCalendarioGuia(){
  const el = $('#st-cal-guia'); if (!el) return;
  const { de, ate } = studioM.agenda.periodo(), mes = studioM.cal.visao === 'mes' && studioM.cal.ref.slice(0, 7);
  const n = stNoCalendario().filter(p => { const d = p.data_publicacao && isoDia(new Date(p.data_publicacao)); return d && (mes ? d.slice(0, 7) === mes : d >= de && d <= ate); }).length;
  el.textContent = `${n} ${n === 1 ? 'publicação' : 'publicações'} no período.`;
}
/* o que está sem data vai da lista para um dia, e do calendário volta para a lista */
function stSoltarSemData(cal){
  const lista = $('#st-semdata'), el = $('#st-cal'), dia = e => e.target.closest?.('[data-dia]'); let alvo = null;
  const marca = n => { if (alvo === n) return; alvo?.classList.remove('st-alvo'); alvo = n; alvo?.classList.add('st-alvo'); };
  lista.addEventListener('dragstart', e => { const c = e.target.closest?.('.st-solto'); if (!c) return; studioM.solto = c.dataset.i; e.dataTransfer.setData('text/plain', c.dataset.i); e.dataTransfer.effectAllowed = 'move'; });
  lista.addEventListener('dragend', () => { studioM.solto = null; marca(null); });
  el.addEventListener('dragover', e => { const d = studioM.solto && dia(e); marca(d || null); if (d) e.preventDefault(); });
  el.addEventListener('drop', e => { const d = studioM.solto && dia(e); if (!d) return; e.preventDefault(); marca(null); stMudarData(studioM.solto, d.dataset.dia); });
  /* o calendário arrasta pelo ponteiro: soltar em cima da lista desiste do dia e tira a data */
  const pega = () => cal.ocupado() && el.querySelector('.n-cal-ev.na-mao')?.dataset.id;
  const sobre = e => document.elementsFromPoint(e.clientX, e.clientY).includes(lista);
  const andar = e => { if (!lista.isConnected) return fim(); lista.classList.toggle('sobre', !!pega() && sobre(e)); };
  const soltar = e => { if (!lista.isConnected) return fim(); const id = pega(); lista.classList.remove('sobre'); if (!id || !sobre(e)) return; document.dispatchEvent(new PointerEvent('pointercancel')); stMudarData(id, null); };
  const fim = () => { document.removeEventListener('pointermove', andar); document.removeEventListener('pointerup', soltar, true); };
  document.addEventListener('pointermove', andar); document.addEventListener('pointerup', soltar, true);
}
/* iso: o dia (AAAA-MM-DD) ou null, para ficar sem data. min: a hora, em minutos; sem ela, fica a que estava (18h na primeira vez) */
async function stMudarData(id, iso, min){
  const p = studioM.pubs.find(x => x.id === id); if (!p) return false;
  let v = '';
  if (iso){
    const antes = p.data_publicacao ? new Date(p.data_publicacao) : null;
    const d = dataHora(iso, min ?? (antes ? antes.getHours() * 60 + antes.getMinutes() : 18 * 60));
    if (antes && Math.abs(antes - d) < 60e3) return false;
    v = d.toISOString();
  } else if (!p.data_publicacao) return false;
  const { data, error } = await sb.rpc('studio_publicacao_salvar', { p: { id: p.id, data_publicacao: v } });
  if (error || data?.status !== 'ok'){ toast(motivoRPC(data, error, 'Não foi possível mudar a data'), true); return false; }
  p.data_publicacao = v || null;
  toast(iso ? `${p.codigo} em ${stQuando(v, true)}.` : `${p.codigo} ficou sem data.`);
  stCalendarioItens();
  return true;
}

/* ============================================================
   O PLANO: o formulário que o criador (ao salvar), as artes prontas e a
   página da publicação usam. Tudo com o prefixo sp-.
   ============================================================ */
function stPlanoHTML(d, o = {}){
  const [dia, hora] = stDiaHora(d.data_publicacao ? new Date(d.data_publicacao) : null);
  const ativos = (state.membros || []).filter(m => ['Ativo', 'Em pausa / avaliação'].includes(m.status));
  studioM.sugestao = o.sugestao && o.sugestao !== d.legenda ? o.sugestao : '';
  return `<div class="st-plano">
    <div>
      ${UI.campo({ id:'sp-titulo', rotulo:'Nome da publicação', valor:d.titulo || '', exemplo:'Aniversário da Ana' })}
      <div class="st-par">${UI.campo({ id:'sp-dia', rotulo:'Dia', tipo:'date', valor:dia, opcional:true })}${UI.campo({ id:'sp-hora', rotulo:'Hora', tipo:'time', valor:hora })}</div>
      ${stCampoRedes('sp-redes', d.redes || [])}
      <div class="st-par">${UI.campo({ id:'sp-formato', rotulo:'Formato', opcoes:ST_OP_FORMATOS(), valor:d.formato })}${UI.campo({ id:'sp-tipo', rotulo:'Tipo', opcoes:ST_OP_TIPOS(), valor:d.categoria })}</div>
      <div class="st-par">${UI.campo({ id:'sp-pilar', rotulo:'Pilar', opcoes:ST_OP_PILARES(), valor:d.pilar })}${UI.campo({ id:'sp-resp', rotulo:'Responsável', opcoes:[ST_NADA, ...ativos.map(m => [m.registro, m.nome])], valor:d.responsavel })}</div>
      ${UI.campo({ id:'sp-colab', rotulo:'Contas para convidar ou marcar', valor:d.colaboradores || '', exemplo:'@labbio.ufmg, @escoladeengenhariaufmg', opcional:true })}
      ${UI.campo({ id:'sp-notas', rotulo:'Notas para quem for publicar', valor:d.notas || '', linhas:3, exemplo:'Marcar a Ana na foto. Publicar depois do evento.', opcional:true })}
    </div>
    <div>
      ${UI.campo({ id:'sp-legenda', rotulo:'Legenda', valor:d.legenda || '', linhas:9, info:'No Instagram, só os primeiros 125 caracteres aparecem antes de “mais”.', extra:{ oninput:'stContaLegenda()', 'aria-describedby':'sp-conta' } })}
      <p class="st-conta" id="sp-conta"></p>
      ${studioM.sugestao ? '<button type="button" class="btn ghost mini st-sugestao" onclick="stUsarSugestao()">Usar a legenda sugerida</button>' : ''}
      ${UI.campo({ id:'sp-coment', rotulo:'Primeiro comentário', valor:d.primeiro_comentario || '', linhas:2, opcional:true, info:'No LinkedIn, o link vai aqui: no corpo do texto, ele reduz o alcance.' })}
      ${UI.campo({ id:'sp-alt', rotulo:'Texto alternativo', valor:d.texto_alt || '', linhas:2, exemplo:'O que a imagem mostra, para quem usa leitor de tela', opcional:true })}
    </div></div>`;
}
function stUsarSugestao(){ $('#sp-legenda').value = studioM.sugestao; stContaLegenda(); $('#sp-legenda').focus(); }
function stPlanoLigar(){
  $('#sp-redes')?.addEventListener('change', stContaLegenda);
  stContaLegenda();
}
function stContaLegenda(){
  const el = $('#sp-conta'), t = $('#sp-legenda')?.value || ''; if (!el) return;
  const tags = (t.match(/#[\p{L}\p{N}_]+/gu) || []).length;
  el.innerHTML = [...stRedesLidas('#sp-redes').filter(r => STUDIO_REDES[r]?.legenda).map(r => { const lim = STUDIO_REDES[r].legenda;
      return `<span class="${t.length > lim ? 'passou' : ''}">${esc(STUDIO_REDES[r].l)} ${t.length}/${lim}</span>`; }),
    `<span class="${tags > 30 ? 'passou' : ''}">${tags} ${tags === 1 ? 'hashtag' : 'hashtags'}${tags > 30 ? ', o Instagram aceita 30' : ''}</span>`].join('');
}
function stPlanoLer(){
  const titulo = $('#sp-titulo')?.value.trim();
  if (!titulo){ UI.erroNoCampo('sp-titulo', 'Informe o nome da publicação.'); return { erro:'Informe o nome da publicação.' }; }
  UI.erroNoCampo('sp-titulo', '');
  const dia = $('#sp-dia').value, hora = $('#sp-hora').value || '18:00';
  return { titulo, data_publicacao: dia ? new Date(`${dia}T${hora}`).toISOString() : '',
    redes: stRedesLidas('#sp-redes'), formato: $('#sp-formato').value, categoria: $('#sp-tipo').value, pilar: $('#sp-pilar').value,
    responsavel: $('#sp-resp').value ? +$('#sp-resp').value : null, colaboradores: $('#sp-colab').value.trim(),
    notas: $('#sp-notas').value.trim(), legenda: $('#sp-legenda').value, primeiro_comentario: $('#sp-coment').value.trim(),
    texto_alt: $('#sp-alt').value.trim() };
}
