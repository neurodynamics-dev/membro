/* ============================================================
   SELEÇÃO: A DINÂMICA EM GRUPO · #/selecao/dinamica/<sub>
   O que a sala vê no dia (painel projetado, roteiro, casos do desafio,
   campos do registro, critérios e a mesa de cada janela) é editado aqui,
   e só aqui. As três páginas do site (dinamica.html, dinamica-painel.html
   e dinamica-avaliador.html) leem tudo do banco; nenhuma delas tem texto
   no código.

   A preparação é por esta seção, não pela mesa do avaliador: aquela só
   abre durante o horário da janela, de propósito. Requer a soma_v12.

   Desce com a seção Dinâmica (PS_PARTES, em mod-selecao.js) e usa de lá:
   PS, PS_FASES_AVAL, SITE_PS, psCand, psHoras, psConta, psV, psOcupados,
   psConferir, psJanela, psGravar, psTentar, psAtualizar.
   ============================================================ */

/* campos de cada tipo de item: [chave, rótulo, formato, (i)]
   formatos: txt (linha), area (parágrafo), num, lista (uma por linha) */
const PS_DIN_CAMPOS = {
  cartao:   [['titulo','Título','txt'],['texto','Texto','area','Duas ou três linhas: o texto vai grande no projetor.']],
  regra:    [['texto','Regra','area','Uma frase que se lê de longe.']],
  bloco:    [['nome','Nome do bloco','txt'],['minutos','Minutos','num'],
             ['fala','Ações do avaliador','lista','O avaliador lê a lista no celular durante o bloco.'],
             ['projetor','Projetor','txt'],
             ['corte','Se atrasar','txt','O que cortar primeiro neste bloco, ou "Nunca".']],
  caso:     [['titulo','Título do caso','txt'],
             ['contexto','Pessoa e situação de hoje','area','Três ou quatro linhas: nome, idade, o que ela já faz por conta e o que trava.'],
             ['decisao','Decisão','area','Uma frase com o que o grupo precisa escolher, o prazo e o tamanho da equipe.'],
             ['opcoes','Três opções','lista','Cada uma começa pela letra: o que é, quanto tempo leva e o que perde. As três devem ser defensáveis.'],
             ['fala','Frase da pessoa','area','A fala que fecha o caso e pondera as opções.'],
             ['pista','Pista de destravamento','area','A pergunta que o avaliador faz se o grupo travar.']],
  campo:    [['chave','Chave','txt','O nome interno do campo, sem espaço nem acento. Mudar a chave depois da dinâmica desvincula o texto já gravado: nesse caso, crie um campo novo.'],
             ['rotulo','Rótulo','txt'],['ajuda','Texto de ajuda','area'],
             ['limite','Limite de caracteres','num'],['linhas','Altura em linhas','num']],
  criterio: [['nome','Critério','txt','Com o mesmo nome dos critérios da fase dinâmica, a nota casa com a ficha.'],
             ['a1','Âncora da nota 1','area'],['a3','Âncora da nota 3','area'],['a5','Âncora da nota 5','area']],
  avaliador:[['nome','Nome','txt'],['cargo','Cargo na equipe','txt'],['curso','Curso','txt'],
             ['foto_url','Endereço da foto','txt','Sem foto, o painel desenha as iniciais.'],
             ['fala','Apresentação','area','Uma linha sobre o que a pessoa faz na equipe.']]
};
/* [nome, com o artigo do "novo"] */
const PS_DIN_ROTULO = {cartao:['cartão do painel','Novo'], regra:['regra','Nova'], bloco:['bloco','Novo'], caso:['caso','Novo'], /* auditar: ok, o cartão da dinâmica de seleção */
                       campo:['campo','Novo'], criterio:['critério','Novo'], avaliador:['avaliador','Novo']};

const psDinItens = (tipo, slot)=> PS.dinItens.filter(i=> i.tipo===tipo
  && (i.edicao_id===null || i.edicao_id===PS.ed.id)
  && (slot ? i.slot_id===slot : i.slot_id===null));
const psDinTitulo = i => { const v = i.dados?.[PS_DIN_CAMPOS[i.tipo]?.[0]?.[0]]; return v ? String(v).slice(0,90) : 'Sem título'; };
const psDinIr = k => { location.hash = '#/selecao/dinamica/' + k; };

function psDinamica(){
  if(!PS.v12){ $('#sel-corpo').innerHTML = UI.nota('erro', '<b>O conteúdo da dinâmica não está no banco.</b><p>Falta aplicar a migração <code>db/aplicadas/soma_v12_ps_dinamica.sql</code>. Sem ela, as três páginas do site ficam sem conteúdo.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="psRecarregar()">Tentar de novo</button></div>'); return; }
  $('#sel-corpo').innerHTML = `<div class="ps-barra">${UI.recorte(PS_DIN_SUB, PS.dinSub, 'psDinIr', 'Parte da dinâmica')}</div><div id="din-corpo"></div>`;
  ({painel:psDinPainel, roteiro:psDinRoteiro, desafio:psDinDesafio,
    criterios:psDinCriterios, janelas:psDinJanelas}[PS.dinSub]||psDinPainel)();
}

/* ---------- listas de item ---------- */
function psDinLista(tipo, slot, titulo, info, extra){
  const [rot, novo] = PS_DIN_ROTULO[tipo], sl = slot ? `'${slot}'` : 'null';
  return UI.secao({ titulo, info, acaoHtml:`<span class="n-acoes">${extra||''}<button type="button" class="btn ghost mini" onclick="psDinEditar('${tipo}',null,${sl})">${novo} ${tipo === 'cartao' ? 'cartão' : rot}</button></span>`, // auditar: ok, cartão aqui é o quadro de texto do projetor
    corpoHtml:UI.tabela({ id:`ps-din-${tipo}`, rotulo:titulo, linhas:psDinItens(tipo, slot), lembrar:false, abrir:i => psDinEditar(tipo, i.id, slot), nomeDe:psDinTitulo, apagada:i => !i.ativo,
      colunas:[
        { chave:'nome', nome:tipo === 'avaliador' ? 'Pessoa' : 'Item', cel:'nome', ordena:false, valor:psDinTitulo, html:i => tipo === 'avaliador' ? UI.pessoa({ nome:i.dados?.nome || 'Sem nome', cargo:i.dados?.cargo, foto_url:i.dados?.foto_url }) : esc(psDinTitulo(i)) },
        tipo === 'bloco' && { chave:'min', nome:'Minutos', ordena:false, cel:'rot', num:true, valor:i => i.dados?.minutos ?? '' },
        tipo === 'campo' && { chave:'chave', nome:'Rótulo', ordena:false, valor:i => i.dados?.rotulo || '' },
        psDinItens(tipo, slot).some(i => i.edicao_id === null) && { chave:'vale', nome:'Edição', ordena:false, valor:i => i.edicao_id === null ? 'Todas' : 'Esta' },
        { chave:'no', nome:'Site', cel:'fim', ordena:false, valor:i => i.ativo ? 'No ar' : 'Oculto', html:i => UI.estado(i.ativo ? 'aprovado' : 'rascunho', i.ativo ? 'No ar' : 'Oculto') }].filter(Boolean),
      acoes:i => [{ texto:'Editar', icone:'editar', fazer:() => psDinEditar(tipo, i.id, slot) }, { texto:i.ativo ? 'Ocultar' : 'Publicar', icone:i.ativo ? 'ocultar' : 'ver', fazer:() => psDinAtivo(i.id, !i.ativo) },
        { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => psDinExcluir(i.id) }],
      vazio:{ titulo:`${novo === 'Nova' ? 'Nenhuma' : 'Nenhum'} ${rot} cadastrad${novo === 'Nova' ? 'a' : 'o'}.` } }) });
}

function psDinEditar(tipo, id, slot){
  const it = id ? PS.dinItens.find(x=>x.id===id) : null, campos = PS_DIN_CAMPOS[tipo] || [], d = it?.dados || {}, [rot, novo] = PS_DIN_ROTULO[tipo];
  const prox = Math.max(0, ...psDinItens(tipo, slot).map(x=>x.ordem)) + 10;
  const campo = ([k,l,f,info])=> UI.campo({ id:'din-'+k, rotulo:l, info, valor:f === 'lista' ? (d[k]||[]).join('\n') : d[k], ...(f==='area' ? { linhas:3 } : f==='lista' ? { linhas:4, ajuda:'Uma por linha' } : { tipo:f==='num' ? 'number' : 'text' }) });
  const daFicha = tipo==='avaliador' && d.registro!=null;
  psJanela({ titulo:it ? `Editar ${rot}` : `${novo} ${rot}`, tamanho:campos.length > 4 ? 'larga' : '', persistente:true,
    corpoHtml:`${daFicha ? UI.nota('neutra', `Os dados vieram da ficha de ${esc(nomeDe(d.registro))}. <button type="button" class="btn ghost mini" onclick="psDinMesaAtualizar('${it.id}',this)">Atualizar pela ficha</button>`) : ''}
      ${campos.map(campo).join('')}${UI.campo({ id:'din-ordem', rotulo:'Ordem', tipo:'number', valor:it?.ordem ?? prox, extra:{ step:10 } })}`,
    aoSalvar:() => psDinSalvar(tipo, id, slot) });
}

async function psDinSalvar(tipo, id, slot){
  const dados = {};
  for(const [k,,f] of (PS_DIN_CAMPOS[tipo]||[])){
    const el = $('#din-'+k); if(!el) continue;
    const v = el.value;
    if(f==='lista') dados[k] = v.split('\n').map(x=>x.trim()).filter(Boolean);
    else if(f==='num') dados[k] = v === '' ? null : Number(v);
    else dados[k] = v.trim();
  }
  /* o avaliador que veio da ficha guarda o registro, para "Atualizar pela ficha" */
  const it = id ? PS.dinItens.find(x=>x.id===id) : null;
  if(it?.dados?.registro!=null) dados.registro = it.dados.registro;
  const [primeiro, rot] = PS_DIN_CAMPOS[tipo][0];
  if (!psConferir([['din-' + primeiro, !!dados[primeiro], `Preencha: ${rot.toLowerCase()}.`]])) return false;
  const linha = {tipo, ordem: Number($('#din-ordem').value)||100, dados, edicao_id: PS.ed.id, slot_id: slot || null};
  await psGravar(id ? sb.from('ps_din_itens').update({ordem:linha.ordem, dados}).eq('id', id) : sb.from('ps_din_itens').insert(linha), 'Item salvo.');
}
const psDinAtivo = (id, ativo) => psTentar(() => psGravar(sb.from('ps_din_itens').update({ativo}).eq('id', id), ativo ? 'No ar a partir da próxima janela.' : 'Item oculto.'), 'Não foi possível atualizar');
async function psDinExcluir(id){
  const i = PS.dinItens.find(x=>x.id===id);
  if(!await NRO.perguntar({ titulo:`Excluir ${psDinTitulo(i||{})}?`, texto:'O item sai do site e não volta.', botao:'Excluir', perigo:true })) return;
  await psTentar(() => psGravar(sb.from('ps_din_itens').delete().eq('id', id), 'Item excluído.'), 'Não foi possível excluir');
}

/* ---------- configuração da edição ---------- */
const psDinCfg = ()=> PS.dinCfg || {titulo:'Dinâmica em grupo', desafio_titulo:'Sprint da bancada',
  minutos_total:75, tam_grupo:5, tolerancia_antes:30, tolerancia_depois:30};
const psDinForm = (titulo, campos, chaves, info) => UI.secao({ titulo, info, corpoHtml:`<form class="ps-form" onsubmit="event.preventDefault();NRO.ocupado(this.querySelector('.btn.solid'),()=>psDinSalvarCfg('${chaves}'.split(',')))">${campos}<div class="n-acoes"><button class="btn solid">Salvar</button></div></form>` });

const psDinSalvarCfg = campos => psTentar(async () => {
  const linha = {edicao_id: PS.ed.id, atualizado_por: quemSouEu(), atualizado_em: new Date().toISOString()};
  for(const k of campos){
    const el = $('#dcfg-'+k); if(!el) continue;
    linha[k] = el.type === 'number' ? (Number(el.value) || null) : (el.value.trim() || null);
  }
  /* colunas not null não aceitam vazio: devolve o padrão */
  if('titulo' in linha && !linha.titulo) linha.titulo = 'Dinâmica em grupo';
  if('desafio_titulo' in linha && !linha.desafio_titulo) linha.desafio_titulo = 'Sprint da bancada';
  for(const [k,v] of [['minutos_total',75],['tam_grupo',5],['tolerancia_antes',30],['tolerancia_depois',30]])
    if(k in linha && !linha[k]) linha[k] = v;
  await psGravar(sb.from('ps_din_config').upsert(linha, {onConflict:'edicao_id'}), 'Configuração salva.');
}, 'Não foi possível salvar');

/* ---------- painel ---------- */
function psDinPainel(){
  const c = psDinCfg();
  $('#din-corpo').innerHTML = psDinForm('Abertura', `<div class="form-grid">${UI.campo({ id:'dcfg-titulo', rotulo:'Título', valor:c.titulo })}${UI.campo({ id:'dcfg-subtitulo', rotulo:'Subtítulo', opcional:true, valor:c.subtitulo })}</div>
      ${UI.campo({ id:'dcfg-resumo_equipe', rotulo:'Resumo da equipe', info:'Aparece na tela "A NeuroDynamics". Duas ou três linhas.', opcional:true, linhas:3, valor:c.resumo_equipe })}
      ${UI.campo({ id:'dcfg-aviso_lgpd', rotulo:'Aviso de imagem e registro', opcional:true, linhas:3, valor:c.aviso_lgpd })}
      <div class="form-grid">${UI.campo({ id:'dcfg-wifi_rede', rotulo:'Rede Wi-Fi da sala', opcional:true, valor:c.wifi_rede })}${UI.campo({ id:'dcfg-wifi_senha', rotulo:'Senha do Wi-Fi', opcional:true, valor:c.wifi_senha })}</div>`,
      'titulo,subtitulo,resumo_equipe,aviso_lgpd,wifi_rede,wifi_senha', `O painel abre em ${SITE_PS.replace('https://','')}/dinamica-painel.html, com o código da janela.`)
    + psDinLista('cartao', null, 'Sobre a equipe', 'Os blocos da tela "A NeuroDynamics". Três ou quatro se leem melhor de longe que seis.')
    + psDinLista('regra', null, 'Regras da sala', 'O avaliador lê em voz alta na abertura.');
}

/* ---------- roteiro ---------- */
function psDinRoteiro(){
  const c = psDinCfg(), blocos = psDinItens('bloco', null).filter(b=>b.ativo), total = c.minutos_total||75;
  const soma = blocos.reduce((s,b)=>s + (Number(b.dados?.minutos)||0), 0), folga = total - soma;
  $('#din-corpo').innerHTML = UI.secao({ id:'din-tempo', titulo:'Tempo da janela', acaoHtml:folga < 0 ? UI.estado('vencido', `Passa ${-folga} min`) : UI.estado('aprovado', folga ? `Folga de ${folga} min` : 'Sem folga'),
      corpoHtml:`<p class="ps-soma"><b>${soma} min</b> de ${total} min</p>${blocos.length ? UI.partes([...blocos.map((b, i) => [Number(b.dados?.minutos)||0, ['', 'info', 'fraco'][i % 3], psDinTitulo(b)]), [Math.max(0, folga), 'falta', 'Folga']], blocos.map(b => `${psDinTitulo(b)}, ${b.dados?.minutos || 0} min`).join('; ')) : ''}` })
    + psDinLista('bloco', null, 'Blocos', 'A ordem daqui é a ordem da dinâmica. As ações do avaliador aparecem na mesa dele, no celular, quando o bloco chega.')
    + psDinForm('Janela', `<div class="form-grid">${UI.campo({ id:'dcfg-minutos_total', rotulo:'Duração total (min)', tipo:'number', valor:total })}${UI.campo({ id:'dcfg-tam_grupo', rotulo:'Pessoas por grupo', tipo:'number', valor:c.tam_grupo||5 })}
        ${UI.campo({ id:'dcfg-tolerancia_antes', rotulo:'Abertura antes do início (min)', tipo:'number', valor:c.tolerancia_antes ?? 30 })}${UI.campo({ id:'dcfg-tolerancia_depois', rotulo:'Fechamento depois do fim (min)', tipo:'number', valor:c.tolerancia_depois ?? 30 })}</div>`,
      'minutos_total,tam_grupo,tolerancia_antes,tolerancia_depois', 'Fora da janela e das tolerâncias, a mesa do avaliador, o painel e a página do candidato não mostram nada, nem para quem tem conta.');
}

/* ---------- desafio ---------- */
function psDinDesafio(){
  const c = psDinCfg();
  $('#din-corpo').innerHTML = psDinForm('Briefing', UI.campo({ id:'dcfg-desafio_titulo', rotulo:'Título do desafio', valor:c.desafio_titulo })
      + UI.campo({ id:'dcfg-desafio_contexto', rotulo:'Contexto lido em voz alta', info:'Aparece no projetor e no celular do candidato. Diga o que se espera e o que não se cobra.', opcional:true, linhas:5, valor:c.desafio_contexto }), 'desafio_titulo,desafio_contexto')
    + psDinLista('caso', null, 'Casos', 'Um caso por grupo. Cadastre ao menos tantos quanto o maior número de grupos por janela: 15 candidatos em grupos de 5 usam três casos.')
    + psDinLista('campo', null, 'Campos do registro', 'Cada grupo preenche no celular.');
}

/* ---------- critérios ---------- */
function psDinCriterios(){
  const oficiais = PS_FASES_AVAL.dinamica.crit, fora = psDinItens('criterio', null).filter(c=>c.ativo).map(c=>c.dados?.nome).filter(c=>c && !oficiais.includes(c));
  $('#din-corpo').innerHTML = (fora.length ? UI.nota('atencao', `<b>${fora.length === 1 ? 'Um critério não casa' : `${fora.length} critérios não casam`} com os da Avaliação.</b><p>Na ficha, ${fora.length === 1 ? 'aparece' : 'aparecem'} à parte: ${fora.map(esc).join(', ')}.</p>`) : '')
    + psDinLista('criterio', null, 'Critérios e âncoras', 'A nota da mesa vai para a ficha do candidato, na fase dinâmica, com o nome do avaliador. A âncora descreve um comportamento que se observa e deixa as mesas comparáveis.');
}

/* ---------- janelas ---------- */
function psDinJanelas(){
  const slots = PS.slots.filter(s=>s.fase==='dinamica');
  if(PS.dinJanela){ const s = slots.find(x=>x.id===PS.dinJanela); if(s) return psDinJanela(s); PS.dinJanela = null; }
  $('#din-corpo').innerHTML = UI.tabela({ id:'ps-din-janelas', rotulo:'Janelas da dinâmica', linhas:slots, conta:['janela', 'janelas'], nomeDe:s => `${UI.dataCurta(s.data)}, ${psHoras(s)}`, apagada:s => !s.ativo || s.data < hojeISO(),
    abrir:s => { PS.dinJanela = s.id; psDinamica(); },
    extraHtml:'<a class="btn ghost" href="#/selecao/agenda">Abrir horários</a>',
    colunas:[
      { chave:'quando', nome:'Janela', cel:'nome', valor:s => s.data + s.hora_inicio, html:s => `${esc(UI.dataCurta(s.data))}<small>${esc(psHoras(s))}</small>` },
      { chave:'local', nome:'Local', ordena:false, valor:s => s.local || '' },
      { chave:'ocup', nome:'Agendados', cel:'rot', num:true, valor:psOcupados, html:s => `${psOcupados(s)} de ${s.capacidade}` },
      { chave:'mesa', nome:'Mesa', ordena:false, valor:s => psDinItens('avaliador', s.id).length, html:s => { const l = psDinItens('avaliador', s.id).map(i => ({ nome:i.dados?.nome || '', foto_url:i.dados?.foto_url })); return l.length ? UI.pessoas(l, 4, 'p') : UI.estado('espera', 'Sem mesa'); } },
      { chave:'cod', nome:'Código', cel:'fim', ordena:false, valor:s => s.codigo || '', html:s => s.codigo ? `<span class="n-cod">${esc(s.codigo)}</span>` : UI.estado('espera', 'Sem código') }],
    vazio:{ titulo:'Nenhuma janela de dinâmica na agenda.', acaoHtml:'<a class="btn ghost" href="#/selecao/agenda">Abrir horários</a>' } });
}

function psDinJanela(s){
  const ags = PS.agends.filter(a=>a.slot_id===s.id), cod = s.codigo || '', c = psDinCfg();
  $('#din-corpo').innerHTML = `<button type="button" class="n-voltar ps-volta" onclick="PS.dinJanela=null;psDinamica()">${UI.ic('voltar', 'p')}Janelas</button>
    ${UI.secao({ titulo:`${UI.dataCurta(s.data)}, ${psHoras(s)}`, info:`A mesa, o painel e a página do candidato só respondem de ${c.tolerancia_antes ?? 30} min antes do início a ${c.tolerancia_depois ?? 30} min depois do fim.`,
      corpoHtml:cod ? `<div class="ps-sala"><div><span class="n-rot">Código da sala</span><b class="ps-codigo">${esc(cod)}</b></div>
          <div class="n-acoes"><a class="btn solid" href="${SITE_PS}/dinamica-painel.html#${esc(cod)}" target="_blank" rel="noopener">Abrir painel</a><a class="btn ghost" href="${SITE_PS}/dinamica-avaliador.html" target="_blank" rel="noopener">Abrir mesa</a>
          <button type="button" class="btn ghost" onclick="copiar('${SITE_PS}/dinamica.html#${esc(cod)}')">Copiar link do candidato</button></div></div>${UI.pares([['Local', esc(s.local || 'Sem local')], ['Agendados', `${ags.length} de ${s.capacidade}`]])}`
        : UI.nota('atencao', `<b>Janela sem código.</b><p>Sem ele, a sala não abre.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="NRO.ocupado(this,()=>psDinGerarCodigo('${s.id}'))">Gerar código</button></div>`) })}
    ${psDinLista('avaliador', s.id, 'Mesa', 'Quem aparece na tela "Quem avalia" do projetor. Cada janela tem a sua lista.', `<button type="button" class="btn ghost mini" onclick="psDinMesaEscolher('${s.id}')">Escolher do quadro</button>`)}
    ${UI.secao({ titulo:'Candidatos', corpoHtml:UI.tabela({ id:'ps-din-vem', rotulo:'Candidatos desta janela', lembrar:false, linhas:ags.map(a => ({ id:a.id, c:psCand(a.candidato_id) })),
      colunas:[{ chave:'nome', nome:'Candidato', cel:'nome', ordena:false, valor:l => l.c?.nome || 'Candidato excluído', html:l => `${esc(l.c?.nome || 'Candidato excluído')}<small>${esc(l.c?.protocolo || '')}</small>` },
        { chave:'curso', nome:'Curso', ordena:false, valor:l => l.c?.curso || '' }, { chave:'aces', nome:'Acessibilidade', ordena:false, cel:'rot', valor:l => l.c?.acessibilidade || '' }],
      vazio:{ titulo:'Ninguém agendado nesta janela.' } }) })}`;
}

/* ---------- a mesa da janela, a partir do quadro ----------
   Quem avalia já está no quadro: nome, cargo, foto e, nos dados
   pessoais, o curso. O que fica gravado em ps_din_itens é uma cópia, não
   uma junção: o painel é público e nunca toca em membros nem em
   dados_pessoais. O registro fica junto para atualizar depois. */

/* A cascata de extensões de fotos/<registro>.<ext> é do portal; o
   painel é outra página e não a tem. Resolvemos aqui e gravamos a URL
   que carrega de verdade, para não sobrar foto quebrada no projetor. */
function psDinFoto(m){
  if(m.foto_url) return Promise.resolve(m.foto_url);
  if(m.registro == null) return Promise.resolve('');
  return new Promise(res=>{
    let i = 0, pronto = false;
    const fim = (v)=>{ if(!pronto){ pronto = true; res(v); } };
    setTimeout(()=>fim(''), 6000);          /* rede lenta não trava o salvamento */
    const tenta = ()=>{
      if(pronto) return;
      if(i >= FOTO_EXTS.length) return fim('');
      const url = FOTOS_BASE + m.registro + '.' + FOTO_EXTS[i++];
      const img = new Image();
      img.onload = ()=> fim(url);
      img.onerror = tenta;
      img.src = url;
    };
    tenta();
  });
}

/* O curso mora em dados_pessoais, que só admin, pessoal e liderança leem.
   Quem prepara a mesa com papel "selecao" recebe o campo vazio e preenche à mão. */
async function psDinCursos(regs){
  if(!podeVerFicha() || !regs.length) return {};
  try{
    const {data, error} = await sb.from('dados_pessoais').select('registro,curso').in('registro', regs);
    if(error) throw error;
    return Object.fromEntries((data||[]).map(d=>[d.registro, d.curso||'']));
  }catch(e){ return {}; }
}
const psDinMesaDe = (slot)=> psDinItens('avaliador', slot);
const psDinRegDe  = (i)=> i?.dados?.registro ?? null;

function psDinMesaEscolher(slot){
  PS.mesaSel = new Set(psDinMesaDe(slot).map(psDinRegDe).filter(r=>r!=null)); PS.mesaBusca = '';
  const d = psJanela({ titulo:'Mesa desta janela', info:'Nome, cargo, curso e foto vêm da ficha da pessoa, e podem ser ajustados depois.', botao:'Salvar mesa',
    corpoHtml:`<div class="n-busca ps-mesa-q">${UI.ic('buscar')}<input id="mesa-q" type="search" placeholder="Nome, cargo ou departamento" aria-label="Buscar pessoa" autocomplete="off" oninput="PS.mesaBusca=this.value;psDinMesaCorpo()"></div><p class="n-ajuda" id="mesa-n" aria-live="polite"></p><div id="mesa-lista" class="ps-mesa"></div>`,
    aoSalvar:() => psDinMesaSalvar(slot) });
  psDinMesaCorpo(); d.querySelector('#mesa-q').focus();
}
function psDinMesaCorpo(){
  const q = norm(PS.mesaBusca||''), el = $('#mesa-lista'); if(!el) return;
  const lista = state.membros.filter(m=> m.status === 'Ativo' && (!q || [m.nome, m.cargo, m.departamento].some(v=>norm(v).includes(q)))).sort((a,b)=> String(a.nome||'').localeCompare(String(b.nome||''), 'pt-BR'));
  el.innerHTML = lista.map(m => `<label class="ps-mesa-p"><input type="checkbox" value="${m.registro}"${PS.mesaSel.has(m.registro) ? ' checked' : ''} onchange="psDinMesaMarca(${m.registro})">${UI.pessoa(m, [m.cargo, m.departamento].filter(Boolean).join(', '))}</label>`).join('') || UI.vazio({ titulo:'Nenhuma pessoa com esta busca.' });
  $('#mesa-n').textContent = PS.mesaSel.size ? psConta(PS.mesaSel.size, 'pessoa na mesa', 'pessoas na mesa') : 'Ninguém na mesa.';
}
function psDinMesaMarca(reg){ PS.mesaSel.has(reg) ? PS.mesaSel.delete(reg) : PS.mesaSel.add(reg); psDinMesaCorpo(); $('#mesa-lista').querySelector(`input[value="${reg}"]`)?.focus(); }

async function psDinMesaSalvar(slot){
  const atuais = psDinMesaDe(slot);
  const porReg = new Map(atuais.filter(i=>psDinRegDe(i)!=null).map(i=>[psDinRegDe(i), i]));
  const novos  = [...PS.mesaSel].filter(r=>!porReg.has(r));
  const saem   = [...porReg.entries()].filter(([r])=>!PS.mesaSel.has(r)).map(([,i])=>i.id);
  if(!novos.length && !saem.length){ toast('A mesa não mudou.'); return; }
  if(saem.length){
    const {error} = await sb.from('ps_din_itens').delete().in('id', saem);
    if(error) throw error;
  }
  if(novos.length){
    const cursos = await psDinCursos(novos);
    let ordem = Math.max(0, ...atuais.map(i=>i.ordem));
    const linhas = [];
    for(const reg of novos){
      const m = state.membros.find(x=>x.registro===reg); if(!m) continue;
      ordem += 10;
      linhas.push({tipo:'avaliador', edicao_id:PS.ed.id, slot_id:slot, ordem,
        dados:{registro:reg, nome:m.nome||'', cargo:m.cargo||'', curso:cursos[reg]||'', foto_url: await psDinFoto(m), fala:''}});
    }
    if(linhas.length){
      const {error} = await sb.from('ps_din_itens').insert(linhas);
      if(error) throw error;
    }
  }
  toast(`Mesa salva: ${[novos.length && psConta(novos.length, 'pessoa incluída', 'pessoas incluídas'), saem.length && psConta(saem.length, 'retirada', 'retiradas')].filter(Boolean).join(', ')}.`);
  await psAtualizar();
}

/* relê a ficha e regrava nome, cargo, curso e foto, preservando a apresentação */
async function psDinMesaAtualizar(id, bt){
  const it = PS.dinItens.find(x=>x.id===id), reg = psDinRegDe(it), m = reg!=null && state.membros.find(x=>x.registro===reg);
  if(!m){ toast('Esta pessoa não está mais no quadro.', true); return; }
  await NRO.ocupado(bt, () => psTentar(async () => {
    const cursos = await psDinCursos([reg]);
    const dados = {...it.dados, nome:m.nome||'', cargo:m.cargo||'', curso: cursos[reg] ?? it.dados.curso ?? '', foto_url: await psDinFoto(m)};
    await psGravar(sb.from('ps_din_itens').update({dados}).eq('id', id), `Dados atualizados pela ficha de ${(m.nome||'').split(' ')[0]}.`);
    bt.closest('dialog')?.close();
  }, 'Não foi possível atualizar'));
}

const psDinGerarCodigo = slotId => psTentar(async () => {
  const {data, error} = await sb.rpc('ps_din_codigo_gerar', {p_slot:slotId});
  if(error) throw error;
  if(data?.status !== 'ok') throw new Error(data?.status || 'erro');
  toast(`Código ${data.codigo} gerado.`); await psAtualizar();
}, 'Não foi possível gerar o código');
