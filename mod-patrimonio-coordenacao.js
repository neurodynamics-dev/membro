/* ============================================================
   PATRIMÔNIO · A PARTE DA COORDENAÇÃO
   Aprovar cadastros, tratar os relatos da consulta pública e imprimir os
   IDs na Zebra. Usa de mod-patrimonio.js: pat, patRpc, patModal, patAcao;
   de mod-patrimonio-ficha.js: patModalDecidir e patModalSubstituir.
   ============================================================ */
function patAprovacoes(){
  const pend = pat.itens.filter(i => i.estado === 'pendente');
  $('#main').innerHTML = patTopo('Aprovações', 'aprovacoes')
    + (pend.length ? `<div class="pat-aprovar">${pend.map(i => `<article class="n-superficie pat-aprov">
      ${i.foto_path ? `<img src="${esc(patFoto(i.foto_path))}" alt="Foto de ${esc(i.descricao)}" loading="lazy">` : `<div class="pat-aprov-sem">${UI.ic('camera')}Sem foto</div>`}
      <div class="pat-aprov-tx"><h2><a href="${patHref(i)}">${esc(i.descricao)}</a></h2>
      ${UI.pessoa(patPessoa(i.criado_por, i.criado_por_nome || patNome(i.criado_por) || 'Membro'), `Enviou em ${patData(i.criado_em)}`, 'p')}
      ${UI.pares([['Onde fica', esc(i.local || 'Sem local')], i.origem ? ['Origem', esc(i.origem)] : null, ['Responsável', esc(patResp(i) || 'Sem responsável')], i.principal ? ['Acompanha', esc(i.principal.descricao)] : null,
        ['Danos', esc(i.danos ? i.danos_descricao || 'Com danos' : 'Sem danos')], ['ID', i.codigo ? `<span class="pat-codigo">${esc(i.codigo)}</span>` : 'Sem ID']])}
      <div class="n-acoes">${i.criado_por === pat.eu ? '<p class="n-ajuda">Cadastro seu: outra pessoa da coordenação decide.</p>'
        : `<button type="button" class="btn confirma" onclick="patModalDecidir('${i.id}',true)">Aprovar</button><button type="button" class="btn ghost" onclick="patModalDecidir('${i.id}',false)">Recusar</button>`}</div></div>
    </article>`).join('')}</div>` : UI.vazio({ titulo:'Nenhum cadastro aguarda aprovação.', acaoHtml:'<a class="btn ghost" href="#/patrimonio">Ver o inventário</a>' }));
}

/* ---------------- relatos da consulta pública ---------------- */
const PAT_RELATO = { comprometida:['ID comprometido', 'etiqueta'], encontrado:['Bem encontrado', 'local'], outro:['Outro relato', 'megafone'] };
async function patAlertas(){
  const vez = pat.vez, topo = () => patTopo('Relatos', 'alertas', { info:'Relatos enviados pela consulta pública. ID comprometido se resolve ao trocar o ID do bem; os demais, ao marcar como tratado.' });
  $('#main').innerHTML = topo() + UI.esqueleto(3);
  let lista;
  try { lista = (await patRpc('patrimonio_alertas_listar', {}, 'Não foi possível carregar os relatos')).alertas || []; }
  catch (e){ if (patAqui(vez)) $('#main').innerHTML = topo() + UI.nota('erro', `<p>${esc(e.message)}. Recarregue a página para tentar de novo.</p>`); return; }
  if (!patAqui(vez)) return;
  $('#main').innerHTML = topo() + (lista.length ? `<div class="pat-movs">${lista.map(a => { const [nome, icone] = PAT_RELATO[a.tipo] || [a.tipo, 'megafone'];
    return `<article class="n-superficie pat-mov pat-relato"><div class="pat-mov-topo">${UI.quadro(icone)}<div><h2>${esc(nome)}</h2><p>${a.descricao ? `${esc(a.descricao)}, ` : ''}ID <span class="pat-codigo">${esc(a.codigo)}</span></p></div><time datetime="${esc(a.criado_em)}" title="${esc(fmtDT(a.criado_em))}">${esc(UI.quando(a.criado_em))}</time></div>
      ${a.relato ? `<blockquote class="n-miolo">${esc(a.relato)}</blockquote>` : ''}${a.contato ? `<p>Contato: ${esc(a.contato)}</p>` : ''}${a.item_id ? '' : '<p class="n-ajuda">ID sem bem.</p>'}
      <div class="n-acoes">${a.item_id && a.tipo === 'comprometida' ? `<button type="button" class="btn ghost" onclick="patModalSubstituir('${a.item_id}','${esc(a.codigo)}')">${UI.ic('etiqueta')}Trocar ID</button>` : ''}
        <button type="button" class="btn ghost" onclick="patModalResolver('${a.id}')">${UI.ic('visto')}Marcar como tratado</button>
        ${a.item_id ? `<a class="btn" href="#/patrimonio/${esc(a.item_id)}">Abrir bem</a>` : ''}</div></article>`; }).join('')}</div>`
      : UI.vazio({ titulo:'Nenhum relato aberto.' }));
}
function patModalResolver(id){
  patModal('Marcar como tratado', UI.campo({ id:'pat-m-motivo', rotulo:'Providência', linhas:3 }),
    `patAcao(()=>patRpc('patrimonio_alerta_resolver',{p_id:'${id}',p_resolucao:$('#pat-m-motivo').value},'Não foi possível registrar'),'Relato tratado.','alertas')`, 'Registrar');
}

/* ---------------- impressão de IDs: lotes para a Zebra ---------------- */
const PAT_FAMILIA = { comum:'Azul e amarelo', custodia:'Vermelho' };
async function patEtiquetas(){
  const vez = pat.vez, topo = () => patTopo('Impressão de IDs', 'etiquetas', { info:'Azul e amarelo saem do mesmo arquivo: a cor é a do rolo que está na impressora. Com o Zebra Browser Print instalado, o SOMA envia direto para ela.' });
  $('#main').innerHTML = topo() + UI.esqueleto(4);
  try {
    await carregarLib(`patrimonio-etiquetas.js?v=${CARIMBO}`);
    const d = await patRpc('patrimonio_lotes_listar', {}, 'Não foi possível carregar os lotes'); pat.lotes = d.lotes || []; pat.estoque = d.estoque || [];
  } catch (e){ if (patAqui(vez)) $('#main').innerHTML = topo() + UI.nota('erro', `<p>${esc(e.message)}. Recarregue a página para tentar de novo.</p>`); return; }
  if (!patAqui(vez)) return;
  const n = (t, z) => pat.estoque.find(e => e.tipo === t && e.tamanho === z)?.n || 0;
  const cor = t => `<span class="pat-cor${t === 'comum' ? ' dupla' : ''}" style="--c:${t === 'comum' ? PAT_COR.equipe.hex : PAT_COR.comodato.hex}" aria-hidden="true"></span>`;
  $('#main').innerHTML = topo() + `<div class="n-objeto"><div>
      ${UI.secao({ titulo:'Gerar lote', corpoHtml:`<div class="pat-dupla tres">${UI.campo({ id:'pat-lote-tipo', rotulo:'Cor', opcoes:[['comum', 'Azul e amarelo'], ['custodia', 'Vermelho (comodato)']], extra:{ onchange:'patPreviaLote()' } })}
        ${UI.campo({ id:'pat-lote-tam', rotulo:'Tamanho', opcoes:[['grande', PAT_TAMANHO.grande], ['pequena', PAT_TAMANHO.pequena]], extra:{ onchange:'patPreviaLote()' } })}
        ${UI.campo({ id:'pat-lote-qtd', rotulo:'Quantidade', tipo:'number', valor:'50', extra:{ min:1, max:500 } })}</div>
        <div class="n-miolo pat-previa" id="pat-previa" aria-label="Prévia da etiqueta"></div>
        <div class="n-acoes"><button type="button" class="btn solid" onclick="patGerarLote()">Gerar lote</button></div>` })}
      ${UI.secao({ titulo:`Lotes (${pat.lotes.length})`, corpoHtml:UI.lista(pat.lotes.map(l => UI.item({ classe:'pat-lote', iconeHtml:cor(l.tipo), titulo:`Lote ${l.numero}: ${l.quantidade} IDs`,
        detalhe:`${PAT_FAMILIA[l.tipo]}, ${PAT_TAMANHO[l.tamanho]}. ${l.estoque} em estoque. ${l.baixado_em ? `Arquivo baixado em ${fmtDT(l.baixado_em)}` : 'Arquivo não baixado'}. ${l.criado_por ? `Gerado por ${l.criado_por}, ` : 'Gerado em '}${fmtDT(l.criado_em)}.`, quebra:true,
        fimHtml:`${l.estoque && l.estoque < l.quantidade ? `<button type="button" class="btn mini" onclick="patImprimirLote('${l.id}',true)">Só as do estoque</button>` : ''}<button type="button" class="btn ghost mini" onclick="patImprimirLote('${l.id}')">${UI.ic('imprimir')}Imprimir</button>` })),
        UI.vazio({ titulo:'Nenhum lote gerado.' })) })}</div>
    <aside class="n-lateral">${UI.secao({ titulo:'Estoque', info:'IDs gerados que não estão em nenhum bem.', corpoHtml:UI.pares([[`Azul e amarelo, grande`, `<b>${n('comum', 'grande')}</b>`], ['Azul e amarelo, pequeno', `<b>${n('comum', 'pequena')}</b>`], ['Vermelho, grande', `<b>${n('custodia', 'grande')}</b>`], ['Vermelho, pequeno', `<b>${n('custodia', 'pequena')}</b>`]]) })}
      ${UI.secao({ titulo:'Impressora', corpoHtml:UI.campo({ id:'pat-dpi', rotulo:'Resolução', valor:String(PatEtiquetas.dpi()), opcoes:[['203', '203 dpi (8 pontos por mm)'], ['300', '300 dpi (12 pontos por mm)']], extra:{ onchange:'PatEtiquetas.dpi(this.value)' }, info:'A resolução está na etiqueta de configuração da impressora. A Zebra Z4M e a ZM400 saem de fábrica com 203 dpi.' })
        + '<div class="n-acoes"><button type="button" class="btn ghost mini" onclick="patComoImprimir()">Instruções de envio</button></div>' })}</aside></div>`;
  patPreviaLote();
}
async function patPreviaLote(){
  const cx = $('#pat-previa'); if (!cx) return;
  const tipo = $('#pat-lote-tipo').value, tamanho = $('#pat-lote-tam').value, vez = (pat._previa = (pat._previa || 0) + 1);
  const cores = tipo === 'comum' ? ['azul', 'amarela'] : ['vermelha'];
  const tmp = document.createElement('div');
  try { for (const cor of cores) await PatEtiquetas.previa(tmp, { tipo, tamanho, codigo:'K394TW-9', cor }); }
  catch (e){ tmp.innerHTML = `<p class="n-ajuda">Prévia indisponível: ${esc(e.message)}</p>`; }
  if (vez === pat._previa && $('#pat-previa')){ cx.innerHTML = ''; cx.append(...tmp.childNodes); }
}
async function patGerarLote(){
  const qtd = Number($('#pat-lote-qtd').value);
  if (!(qtd >= 1 && qtd <= 500)) return toast('De 1 a 500 IDs por lote.', true);
  try {
    const d = await patRpc('patrimonio_etiquetas_gerar', { p_tipo:$('#pat-lote-tipo').value, p_tamanho:$('#pat-lote-tam').value, p_quantidade:qtd }, 'Não foi possível gerar');
    toast(`Lote ${d.numero} gerado: ${d.etiquetas.length} IDs.`);
    await patEtiquetas(); await patImprimirLote(d.lote);
  } catch (e){ falha(e, 'Não foi possível gerar o lote'); }
}
async function patImprimirLote(id, soEstoque){
  const l = pat.lotes.find(x => x.id === id); if (!l) return;
  const codigos = (soEstoque ? l.codigos_estoque : l.codigos) || [];
  if (!codigos.length) return toast('Nenhum ID para imprimir neste lote.', true);
  const nome = `ids-lote-${l.numero}-${l.tipo === 'comum' ? 'azul-amarelo' : 'vermelho'}-${l.tamanho}.zpl`;
  try {
    const zpl = await PatEtiquetas.zpl({ tipo:l.tipo, tamanho:l.tamanho, codigos, dpi:PatEtiquetas.dpi() });
    const via = await PatEtiquetas.enviar(zpl, nome);
    toast(via === 'zebra' ? `Lote ${l.numero} enviado para a Zebra.` : `Arquivo do lote ${l.numero} baixado. Envie-o para a Zebra.`,
      false, via === 'zebra' ? null : { rotulo:'Como', fn:() => patComoImprimir() });
    sb.rpc('patrimonio_lote_baixado', { p_lote:id });
  } catch (e){ falha(e, 'Não foi possível preparar a impressão'); }
}
function patComoImprimir(){
  abreModal(`<h3>Envio do arquivo para a Zebra</h3><ol class="pat-passos">
    <li>Coloque o rolo da cor certa: azul ou amarelo para o arquivo comum, vermelho para o de comodato. O tamanho do rolo deve ser o do lote.</li>
    <li><b>Windows:</b> no Zebra Setup Utilities, escolha a impressora, Abrir comunicação com a impressora e Enviar arquivo. Ou, com a impressora compartilhada: <code>copy /b arquivo.zpl \\\\computador\\zebra</code>.</li>
    <li><b>macOS ou Linux:</b> <code>lp -d zebra -o raw arquivo.zpl</code>.</li>
    <li><b>Pela rede:</b> a Zebra com placa de rede recebe o arquivo na porta 9100 (por exemplo, <code>nc IP-da-zebra 9100 &lt; arquivo.zpl</code>).</li>
    <li>Para enviar direto do SOMA, instale o Zebra Browser Print no computador ligado à impressora.</li></ol>
    <div class="n-acoes"><button type="button" class="btn solid" onclick="fechaModal()">Fechar</button></div>`);
}
