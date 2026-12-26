/* ============================================================
   ARQUIVOS · CONFIGURAÇÕES
   Só para quem administra a documentação (docGestor): as séries (quem
   revisa e quem lê), os emissores, o padrão de projeto, os formulários e
   os dois grupos que o portal usa. O banco confere de novo.

   Usa de mod-arquivos.js: arq, arqCarregar e as palavras de lá.
   ============================================================ */
const ABAS_CFG = [['series', 'Séries'], ['emissores', 'Emissores'], ['padrao', 'Padrão de projeto'], ['formularios', 'Formulários'], ['chaves', 'PMO e projetos']];
const ARQ_CFG_GUIA = {
  series:'', emissores:'O emissor é o XXX de NRO-XXX-000. Quem está no grupo dele cria PNs e envia versões.',
  padrao:'Séries com PN exigidas em todo projeto. A mudança vale também para os projetos abertos.', formularios:'', chaves:'' };
async function arqConfig(aba){
  const vez = arq.vez;
  let serieAbrir = null;
  if (aba && /^serie-/.test(aba)){ serieAbrir = aba.slice(6).toUpperCase(); aba = 'series'; }
  aba = ABAS_CFG.some(([k]) => k === aba) ? aba : 'series';
  const s = await sb.from('doc_series').select('*').order('prefixo').order('sn');
  if (!arqAqui(vez)) return;
  arq.series = s.data || [];
  $('#main').innerHTML = UI.cab({ titulo:'Configurações', info:ARQ_CFG_GUIA[aba], acoes:aba === 'series' ? [`<button type="button" class="btn solid" onclick="arqModalSerie(null, arq.cfgEmissor)">${UI.ic('mais')}Nova série</button>`] : [] })
    + arqSecoes('config') + UI.secoes(ABAS_CFG.map(([k, l]) => [k, l, '#/arquivos/config/' + k]), aba, 'Configurações de Arquivos') + '<div id="cfg-corpo"></div>';
  ({ series: arqCfgSeries, emissores: arqCfgEmissores, padrao: arqCfgPadrao, formularios: arqCfgFormularios, chaves: arqCfgChaves })[aba]();
  if (serieAbrir){ const x = arq.series.find(y => arqCodSerie(y) === serieAbrir); if (x) arqModalSerie(x.id); }
}
const arqCodSerie = s => `NRO-${s.prefixo}-${String(s.sn).padStart(3, '0')}`;
const arqGrupos = () => (state.grupos || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

/* os formulários (v26): a aba é desenhada pelo mod-formularios */
async function arqCfgFormularios(){
  if (typeof frmConfig !== 'function'){
    $('#cfg-corpo').innerHTML = UI.esqueleto(4);
    try { await carregarModulo('formularios'); }
    catch(e){ $('#cfg-corpo').innerHTML = UI.nota('erro', `Não carregou: ${esc(e.message)}. Recarregue a página.`); return; }
  }
  if (!arq.series.some(s => 'formulario' in s)){
    $('#cfg-corpo').innerHTML = UI.nota('erro', '<b>Os formulários não estão no banco.</b> Falta aplicar a migração <code>db/v26_formularios.sql</code>. Avise a administração.');
    return;
  }
  frmConfig(arq.series, arq.rol, { emissores: arq.emissores, depois: async () => { await arqCarregar(true); arqConfig('formularios'); } });
}
function arqCfgSeries(){
  $('#cfg-corpo').innerHTML = UI.tabela({ id:'arq-series', rotulo:'Séries', linhas:arq.series, chave:s => s.id, nomeDe:arqCodSerie, porVez:100, ordem:['cod', 1], conta:['série', 'séries'], aoMudar:e => { arq.cfgEmissor = e.filtros.emissor || ''; },
    busca:{ exemplo:'Código ou título', texto:s => arqCodSerie(s) + ' ' + s.titulo }, abrir:s => arqModalSerie(s.id),
    filtros:[{ chave:'emissor', nome:'Emissor', opcoes:arq.emissores.map(e => [e.prefixo, `${e.prefixo} ${arqCurto(e.nome)}`]), valor:s => s.prefixo },
      { chave:'classe', nome:'Classe', opcoes:Object.entries(ARQ_CLASSES).map(([k, v]) => [k, v[0]]), valor:s => s.classe }],
    colunas:[
      { chave:'titulo', nome:'Série', cel:'nome', valor:s => arqTitulo(s.titulo), html:s => `<b>${esc(arqTitulo(s.titulo))}</b>` },
      { chave:'cod', nome:'Código', largura:'140px', valor:arqCodSerie, html:s => `<span class="cod">${arqCodSerie(s)}</span>` },
      { chave:'estrutura', nome:'Estrutura', cel:'rot', valor:s => ARQ_ESTRUTURAS[arqEstrutura(s)].rot, html:s => `<span title="${esc(ARQ_ESTRUTURAS[arqEstrutura(s)].frase)}">${ARQ_ESTRUTURAS[arqEstrutura(s)].rot}</span>` },
      { chave:'classe', nome:'Classe', cel:'rot', valor:s => ARQ_CLASSES[s.classe][0], html:s => arqClasse(s.classe) },
      { chave:'revisa', nome:'Revisa', cel:'rot', valor:s => arqGrupoNome(s.grupo_revisor) || 'PMO', html:s => s.grupo_revisor && arqGrupoNome(s.grupo_revisor) ? esc(arqGrupoNome(s.grupo_revisor)) : '<span class="dim">PMO</span>' },
      { chave:'leem', nome:'Lê também', cel:'rot', valor:s => (s.grupos_leitura || []).map(arqGrupoNome).filter(Boolean).join(', '), html:s => (s.grupos_leitura || []).map(g => esc(arqGrupoNome(g) || 'grupo desativado')).join(', ') || '<span class="dim">Ninguém a mais</span>' }],
    acoes:s => [{ texto:'Configurar', icone:'ajustes', fazer:() => arqModalSerie(s.id) }, { texto:'Acesso', icone:'pessoas', href:`#/arquivos/${s.prefixo}/${arqSnPasta(s.sn)}/acesso` }, { texto:'Abrir o arquivo', icone:'documento', href:'#/arquivos/' + arqCodSerie(s) }],
    vazio:{ titulo:'Nenhuma série.' } });
}
function arqModalSerie(id, prefixo, estrutura){
  const s = id ? arq.series.find(x => x.id === id) : null;
  const temPN = s && arq.rol.some(r => r.serie_id === s.id && r.pn != null);
  /* a estrutura é a coluna ao lado do título na NRO-PUB-001; "avulso"
     não é escolha, é documento único com subtipo template */
  const est = s ? (arqEstrutura(s) === 'avulso' ? 'unico' : arqEstrutura(s)) : (ARQ_ESTRUTURAS[estrutura] ? estrutura : 'unico');
  const grupos = arqGrupos(), pref = s?.prefixo || prefixo || arq.emissores[0]?.prefixo || '', livre = p => 'Próximo livre: ' + String(arqProxSN(p)).padStart(3, '0');
  abreModal(`<h3>${s ? 'Série ' + arqCodSerie(s) : 'Nova série'}</h3>
    <div class="arq-form">
      ${s ? '' : `<div class="arq-par">${UI.campo({ id:'as-pref', rotulo:'Emissor', valor:pref, opcoes:arq.emissores.map(e => [e.prefixo, `${e.prefixo} ${e.nome}`]), extra:{ onchange:"document.getElementById('as-sn').placeholder='Próximo livre: '+String(arqProxSN(this.value)).padStart(3,'0')" } })}
        ${UI.campo({ id:'as-sn', rotulo:'Número de série (SN)', tipo:'number', exemplo:livre(pref), opcional:true, extra:{ min:1, max:999 } })}</div>`}
      ${UI.campo({ id:'as-tit', rotulo:'Título', valor:s?.titulo || '', exemplo:'PROCEDIMENTO DE ADMISSÃO', ajuda:'Em maiúsculas, como na planilha.' })}
      <div id="as-est">${UI.opcoes({ nome:'as-est', rotulo:'Estrutura', valor:est, itens:['unico', 'documentos', 'registros'].map(k => ({ valor:k, nome:ARQ_ESTRUTURAS[k].rot, detalhe:`“${ARQ_ESTRUTURAS[k].frase}”. ${ARQ_ESTRUTURAS[k].ex}`, desligada:temPN })) })}
        ${temPN ? '<p class="n-ajuda">Fixa: a série já tem PN.</p>' : ''}</div>
      ${UI.campo({ id:'as-sub', rotulo:'Subtipo', valor:s?.subtipo || 'outro', opcoes:Object.entries(ARQ_SUBTIPOS), info:'Documento único com subtipo Template ou modelo é um template avulso, como o NRO-PUB-002.' })}
      ${UI.opcoes({ nome:'as-cls', rotulo:'Classe', valor:s?.classe || 'controlado', itens:Object.entries(ARQ_CLASSES).map(([k, [l, d]]) => ({ valor:k, nome:l, detalhe:d[0].toUpperCase() + d.slice(1) + '.' })) })}
      ${UI.campo({ id:'as-rev', rotulo:'Grupo revisor', valor:s?.grupo_revisor || '', opcoes:[['', 'PMO'], ...grupos.map(g => [g.id, g.nome])], info:'Aprova as versões novas da série. Quem envia não aprova a própria versão.' })}
      <div class="fld"><span class="n-rot">Grupos de leitura${UI.info('Na classe confidencial, só estes grupos e o grupo revisor leem. Quem está num subgrupo também lê.', 'Sobre grupos de leitura')}</span><div id="as-leit">${UI.escolhas({ nome:'as-leit', varias:true, rotulo:'Grupos de leitura', valor:s?.grupos_leitura || [], itens:grupos.map(g => [g.id, g.nome]) })}</div></div>
      ${!s || 'formato' in s ? UI.campo({ id:'as-fmt', rotulo:'Formato', valor:s?.formato || '', opcoes:[['', 'Pelo subtipo'], ...Object.entries(FORMATOS).map(([k, l]) => [k, k === 'outro' ? 'Outro' : l])], info:'Define o ícone da série enquanto não há arquivo enviado. Depois, vale o formato do arquivo em vigor.' }) : ''}
      ${UI.campo({ id:'as-desc', rotulo:'Observação', opcional:true, linhas:2, valor:s?.descricao || '' })}
    </div>
    <div class="n-acoes"><button type="button" class="btn" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="as-btn" onclick="arqSalvarSerie(${s ? `'${s.id}'` : 'null'})">Salvar</button></div>`, 'largo');
}
function arqProxSN(p){ return Math.max(0, ...arq.series.filter(x => x.prefixo === p).map(x => x.sn || 0), ...arq.rol.filter(x => x.prefixo === p).map(x => x.sn || 0)) + 1; }
async function arqSalvarSerie(id){
  const p = {
    titulo: $('#as-tit').value.trim(), subtipo: $('#as-sub').value,
    classe: document.querySelector('input[name="as-cls"]:checked')?.value,
    grupo_revisor: $('#as-rev').value ? Number($('#as-rev').value) : null,
    grupos_leitura: [...document.querySelectorAll('#as-leit input:checked')].map(x => Number(x.value)),
    descricao: $('#as-desc').value
  };
  const est = document.querySelector('input[name="as-est"]:checked');
  if (est && !est.disabled){ p.tipo = ARQ_ESTRUTURAS[est.value].tipo; p.multiplo = ARQ_ESTRUTURAS[est.value].multiplo; }
  if (!p.titulo) return toast('O título é obrigatório.', true);
  if (id) p.id = id;
  else { p.prefixo = $('#as-pref').value; const sn = parseInt($('#as-sn').value, 10); if (sn) p.sn = sn; }
  const b = $('#as-btn'); if (b) b.disabled = true;
  try{
    const { data, error } = await sb.rpc('doc_serie_salvar', { p });
    if (error) throw error;
    const msg = { duplicado:'Esse SN já existe neste emissor.', tem_pn:'A série já tem PN: a estrutura não muda mais.',
                  no_padrao:'A série está no padrão de projeto e precisa ter PN.' }[data?.status];
    if (data?.status !== 'ok') return toast(msg || motivoRPC(data, null, 'Não foi possível salvar'), true);
    /* o formato da série tem função própria (2.23.0) */
    const fmt = $('#as-fmt'), s0 = id ? arq.series.find(x => x.id === id) : null;
    if (fmt && (fmt.value || null) !== (s0?.formato || null) && (id || data.id))
      await sb.rpc('doc_serie_formato', { p_serie: id || data.id, p_formato: fmt.value || null });
    fechaModal();
    toast(id ? 'Série salva.' : `${data.codigo} criada, em rascunho.`);
    await arqCarregar(true);
    if (!id) { location.hash = '#/arquivos/' + data.codigo; return; }
    const r = route(); if (r.sub === 'config') arqConfig(r.sub2 && !/^serie-/.test(r.sub2) ? r.sub2 : 'series');
    else if (arq.tela) arqTela(arq.tela.r.codigo);
  }catch(e){ falha(e, 'Erro ao salvar a série'); }
  finally{ const x = $('#as-btn'); if (x) x.disabled = false; }
}

/* ---------------- emissores ---------------- */
function arqCfgEmissores(){
  const grupos = arqGrupos(), op = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(v ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('');
  $('#cfg-corpo').innerHTML = `<div class="n-superficie arq-cfg-lista">${arq.emissores.map(e => { const p = esc(e.prefixo); return `<div class="arq-cfg-l acc-row">
        <span class="arq-cfg-p">${UI.quadro('pasta', { tom:familiaDoEmissor(e.prefixo) })}<span class="cod">${p}</span></span>
        <label class="fld nm"><span>Nome</span><input value="${esc(e.nome)}" aria-label="Nome do emissor ${p}" id="em-n-${p}"></label>
        <label class="fld"><span>Grupo responsável</span><select id="em-g-${p}" aria-label="Grupo do emissor ${p}">${op([['', 'Sem grupo'], ...grupos.map(g => [g.id, g.nome])], e.grupo_id)}</select></label>
        ${'familia' in e ? `<label class="fld"><span>Cor da pasta</span><select id="em-f-${p}" aria-label="Cor do emissor ${p} nas pastas">${op([['', 'Pela ordem'], ...FAMILIAS_MARCA], e.familia)}</select></label>` : ''}
        <button type="button" class="btn ghost" onclick="arqSalvarEmissor('${p}')">Salvar</button></div>`; }).join('')}
      <div class="arq-cfg-l acc-row"><label class="fld arq-cfg-p"><span>Prefixo</span><input id="em-novo-p" maxlength="3" placeholder="XXX" data-codigo></label>
        <label class="fld nm"><span>Novo emissor</span><input id="em-novo-n" placeholder="Departamento Clínico"></label>
        <button type="button" class="btn solid" onclick="arqSalvarEmissor(null)">Criar emissor</button></div></div>`;
}
async function arqSalvarEmissor(pref){
  let q;
  if (pref){
    const d = { nome: $('#em-n-' + pref).value.trim(), grupo_id: $('#em-g-' + pref).value ? Number($('#em-g-' + pref).value) : null };
    if ($('#em-f-' + pref)) d.familia = $('#em-f-' + pref).value || null;   /* 2.23.0: a cor nas pastas */
    q = sb.from('doc_emissores').update(d).eq('prefixo', pref);
  }
  else {
    const p = $('#em-novo-p').value.trim().toUpperCase(), n = $('#em-novo-n').value.trim();
    if (!/^[A-Z]{3}$/.test(p) || !n) return toast('O prefixo tem três letras, e o nome é obrigatório.', true);
    q = sb.from('doc_emissores').insert({ prefixo: p, nome: n, ordem: arq.emissores.length });
  }
  const { error } = await q;
  if (error) return falha(error, 'Erro ao salvar o emissor');
  toast('Emissor salvo.'); await arqCarregar(true); carregarProjetosEArquivos(); arqCfgEmissores();
}

/* ---------------- padrão de projeto ---------------- */
function arqCfgPadrao(){
  const pad = [...arq.padrao].sort((a, b) => a.ordem - b.ordem), cab = id => arq.rol.find(r => r.serie_id === id && r.pn == null);
  const fora = arq.rol.filter(r => r.pn == null && r.multiplo && !pad.some(p => p.serie_id === r.serie_id));
  $('#cfg-corpo').innerHTML = `<div class="n-superficie arq-cfg-lista">${pad.map((p, i) => { const c = cab(p.serie_id), cod = esc(c?.codigo || 'esta série'); return `<div class="arq-cfg-l acc-row">
        <span class="arq-cfg-n">${i + 1}</span>
        <span class="nm"><b>${esc(arqTitulo(c?.titulo || 'Série excluída'))}</b><small class="cod">${cod}</small></span>
        <select aria-label="Quantos por projeto" onchange="arqPadraoQtd('${p.serie_id}', this.value)">
          <option value="um"${p.quantidade === 'um' ? ' selected' : ''}>Um por projeto</option><option value="varios"${p.quantidade === 'varios' ? ' selected' : ''}>Vários por projeto</option></select>
        <span class="arq-cfg-b"><button type="button" class="n-bic" aria-label="Subir ${cod}"${i ? '' : ' disabled'} onclick="arqPadraoMover(${i}, -1)">${UI.ic('cima')}</button>
          <button type="button" class="n-bic" aria-label="Tirar ${cod} do padrão" onclick="arqPadraoTirar('${p.serie_id}')">${UI.ic('fechar')}</button></span></div>`; }).join('')
      || UI.vazio({ titulo:'Nenhuma série no padrão.' })}
      <div class="arq-cfg-l acc-row"><label class="fld nm"><span>Série</span><select id="pd-add"><option value="">Escolha uma série com PN</option>${fora.map(r =>
        `<option value="${r.serie_id}">${esc(r.codigo)} ${esc(arqTitulo(r.titulo))}</option>`).join('')}</select></label>
        <button type="button" class="btn solid" onclick="arqPadraoPor()">Incluir no padrão</button></div></div>`;
}
async function arqPadraoRecarregar(){ await arqCarregar(true); arqCfgPadrao(); }
async function arqPadraoPor(){
  const id = $('#pd-add').value; if (!id) return;
  const { error } = await sb.from('doc_padrao_projeto').insert({ serie_id: id, ordem: arq.padrao.length + 1, quantidade:'um' });
  if (error) return falha(error, 'Erro'); toast('Série incluída no padrão de todos os projetos.'); arqPadraoRecarregar();
}
async function arqPadraoTirar(id){
  if (!await confirma('Tirar esta série do padrão? Os PNs já criados permanecem, mas deixam de ser exigidos.', 'Tirar')) return;
  const { error } = await sb.from('doc_padrao_projeto').delete().eq('serie_id', id);
  if (error) return falha(error, 'Erro'); arqPadraoRecarregar();
}
async function arqPadraoQtd(id, q){
  const { error } = await sb.from('doc_padrao_projeto').update({ quantidade: q }).eq('serie_id', id);
  if (error) return falha(error, 'Erro'); toast('Salvo.'); arqPadraoRecarregar();
}
async function arqPadraoMover(i, d){
  const pad = [...arq.padrao].sort((a, b) => a.ordem - b.ordem), j = i + d;
  if (j < 0 || j >= pad.length) return;
  [pad[i], pad[j]] = [pad[j], pad[i]];
  for (let k = 0; k < pad.length; k++)
    if (pad[k].ordem !== k + 1) await sb.from('doc_padrao_projeto').update({ ordem: k + 1 }).eq('serie_id', pad[k].serie_id);
  arqPadraoRecarregar();
}

/* ---------------- os dois grupos que o portal usa ---------------- */
function arqCfgChaves(){
  const grupos = arqGrupos(), admin = state.perfil?.papel === 'admin';
  const sel = (k, rotulo, info) => UI.campo({ id:'ch-' + k, rotulo, info, valor:grupos.find(g => g.chave === k)?.id ?? '', opcoes:[['', 'Nenhum'], ...grupos.map(g => [g.id, g.nome])], extra:admin ? {} : { disabled:true } });
  $('#cfg-corpo').innerHTML = `<div class="n-superficie n-coluna arq-form">
    ${sel('pmo', 'Grupo do PMO', 'Administra a documentação: cria séries, configura revisores e o padrão de projeto, e revisa as séries sem grupo revisor.')}
    ${sel('projetos', 'Grupo dos projetos', 'Cada projeto novo ganha um grupo dentro deste. Quem está na equipe de um projeto está nele também.')}
    ${admin ? '<div class="n-acoes"><button type="button" class="btn solid" onclick="arqSalvarChaves()">Salvar</button></div>' : '<p class="n-ajuda">Alteração restrita à administração.</p>'}</div>`;
}
async function arqSalvarChaves(){
  for (const k of ['pmo', 'projetos']){
    const g = $('#ch-' + k).value ? Number($('#ch-' + k).value) : null;
    if (g === ((state.grupos || []).find(x => x.chave === k)?.id ?? null)) continue;
    const { data, error } = await sb.rpc('grupo_chave_definir', { p: { chave: k, grupo_id: g } });
    if (error) return falha(error, 'Erro');
    if (data?.status === 'ocupado') return toast(`Esse grupo já é o de "${data.chave}".`, true);
    if (data?.status !== 'ok') return toast(motivoRPC(data, null, 'Não foi possível salvar'), true);
  }
  toast('Salvo.'); await carregarGrupos(); arqCfgChaves();
}
