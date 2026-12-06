/* ============================================================
   MÓDULO · PATRIMÔNIO (2.33.0)
   Bens da equipe (etiqueta azul), bens pessoais (amarela) e bens de
   outras organizações sob guarda da equipe (vermelha). O banco decide
   o que cada pessoa lê e grava: este módulo só chama as RPCs
   patrimonio_* (db/2.33.0_patrimonio_etiquetas_e_conjuntos.sql).

   O cadastro pergunta o tipo antes de tudo, porque o tipo decide o
   resto: que campos pedir, quem aprova e a cor da etiqueta. A etiqueta
   se vincula pelo código escrito nela: azul e amarela saem do mesmo
   arquivo de impressão, então o SOMA diz qual rolo pegar e confere o
   código digitado. Os arquivos para a Zebra saem de
   patrimonio-etiquetas.js, que só desce na tela de etiquetas.
   ============================================================ */

const pat = { itens:[], membros:[], gestor:false, eu:null, alertas:0, estoque:[],
  busca:'', tipo:'todos', situacao:'todos', form:null, campanhas:[], lotes:[], movs:[] };

const PAT_TIPO = { equipe:'Bem da equipe', pessoal:'Bem pessoal', comodato:'Comodato' };
const PAT_COR = {
  equipe:   { nome:'azul',     rolo:'comum',    hex:'#10C0E0' },
  pessoal:  { nome:'amarela',  rolo:'comum',    hex:'#FFD500' },
  comodato: { nome:'vermelha', rolo:'custodia', hex:'#FF2A1F' }
};
const PAT_ESTADO = { ativo:['Ativo','p-ok'], pendente:['Aguardando aprovação','p-warn'], perdido:['Perdido','p-bad'],
  baixado:['Baixado',''], recusado:['Recusado',''] };
const PAT_MOV = { pendente:['Aguardando aprovação','p-warn'], aprovada:['Em andamento','p-ok'], recusada:['Recusada','p-bad'],
  concluida:['Concluída',''], expirada:['Expirada','p-bad'], cancelada:['Cancelada',''] };
const PAT_TAMANHO = { grande:'10 × 6 cm', pequena:'2,5 × 1,5 cm' };
const PAT_CONSULTA = 'https://patrimonio.neurodynamics.dev';

/* As respostas das RPCs, em texto para quem usa. */
const PAT_MSG = {
  sem_foto:'Anexe uma foto do item.', sem_danos:'Informe se o item apresenta danos.',
  sem_proprietario:'Informe de quem é o bem pessoal.', comodato_incompleto:'Informe a organização proprietária, o número patrimonial e as instruções de guarda.',
  responsavel_duplo:'Escolha um responsável membro ou um externo, não os dois.', responsavel_invalido:'Responsável inválido.',
  principal_invalido:'O item principal não pode receber acessórios.', conjunto_tipos:'Um conjunto reúne bens do mesmo tipo.',
  principal_e_acessorio:'Este item já acompanha outro e não pode ser o principal.', acessorio_tem_conjunto:'Este item já tem acessórios e não pode acompanhar outro.',
  acessorio_em_outro_conjunto:'Este item já acompanha outro conjunto.', em_movimentacao:'O conjunto está em movimentação.',
  etiqueta_invalido:'Código de etiqueta inválido.', etiqueta_invalida:'Código de etiqueta inválido.',
  etiqueta_nao_encontrado:'Este código não foi gerado pelo SOMA.', etiqueta_inexistente:'Este código não foi gerado pelo SOMA.',
  etiqueta_em_uso:'Esta etiqueta já está vinculada a outro item.', etiqueta_cor_errada:'A cor da etiqueta não corresponde ao tipo do bem.',
  ja_tem_etiqueta:'O item já tem etiqueta. Use Substituir etiqueta.', sem_etiqueta:'O item não tem etiqueta.',
  fora_de_aprovacao:'Este pedido já foi decidido.', proprio_cadastro:'O próprio cadastro é aprovado por outra pessoa da coordenação.',
  sem_motivo:'Informe o motivo.', pessoal:'Bem pessoal não passa por movimentação: o dono altera o local.',
  acessorio:'O acessório se movimenta com o item principal.', ja_em_movimentacao:'O conjunto já tem uma movimentação em curso.',
  prazo_invalido:'O novo prazo deve ser posterior ao atual e de no máximo seis meses depois dele.', ja_solicitada:'Já há uma prorrogação aguardando aprovação.',
  fora_do_prazo:'A movimentação não está em andamento.', campanha_encerrada:'A campanha está encerrada.', item_alterado:'Os itens mudaram. Abra a lista de novo.',
  limite:'Muitos relatos recentes. Tente mais tarde.', etiqueta_estoque:'Esta etiqueta ainda não foi vinculada a um item.',
  etiqueta_comprometida:'Esta etiqueta foi dada como comprometida.', etiqueta_substituida:'Esta etiqueta foi substituída por outra.',
  etiqueta_reservada:'O item desta etiqueta aguarda aprovação.'
};
const patErro = (data, error, padrao) => error ? new Error(`${padrao}: ${error.message}`)
  : new Error(PAT_MSG[data?.status] || (typeof motivoRPC === 'function' ? motivoRPC(data, null, padrao) : `${padrao} (${data?.status}).`));
async function patRpc(nome, args, padrao){
  const { data, error } = await sb.rpc(nome, args || {});
  if (error || data?.status !== 'ok') throw patErro(data, error, padrao || 'Não foi possível concluir');
  return data;
}

/* ---------------- o código da etiqueta ----------------
   Letra, três números, duas letras e o dígito (K394TW-9), sem os
   caracteres que se confundem. A mesma conta do banco
   (patrimonio_codigo_normalizar) e do site de consulta. */
const PAT_L = 'ACEFHJKMNPRTWXY', PAT_D = '234679';
function patCodigoNormalizar(txt){
  const x = String(txt || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (!/^[ACEFHJKMNPRTWXY][234679]{3}[ACEFHJKMNPRTWXY]{2}[234679]$/.test(x)) return null;
  let s = 0;
  for (let i = 0; i < 6; i++) s += (i + 1) * ([0, 4, 5].includes(i) ? PAT_L : PAT_D).indexOf(x[i]);
  s %= 17;
  return s <= 5 && PAT_D[s] === x[6] ? `${x.slice(0, 6)}-${x[6]}` : null;
}
/* o que a pessoa digitou, já no formato (para o campo mostrar enquanto digita) */
const patCodigoMascara = txt => { const x = String(txt || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 7);
  return x.length > 6 ? `${x.slice(0, 6)}-${x[6]}` : x; };
const patCodigoNaRota = s => !!s && (/^[A-Z][0-9]{3}[A-Z]{2}-[0-9]$/i.test(s) || /^ND-\d{6}$/i.test(s));

/* ---------------- pequenos desenhos ---------------- */
const patPill = (mapa, s) => { const x = mapa[s] || [s || '—', ''];
  return `<span class="pill ${x[1]}"><span class="dt ${x[1].replace('p-', 'dt-')}"></span>${esc(x[0])}</span>`; };
const patStatus = s => patPill(PAT_ESTADO, s);
const patData = d => d ? fmtD(d) : '—';
const patNome = reg => pat.membros.find(x => Number(x.registro) === Number(reg))?.nome || '';
const patResp = i => i.responsavel_nome || patNome(i.responsavel_registro) || i.responsavel_externo || '';
const patHref = i => `#/patrimonio/${i.codigo && i.etiqueta_estado === 'ativa' ? i.codigo : i.id}`;
const patFoto = path => path ? sb.storage.from('patrimonio').getPublicUrl(path).data.publicUrl : '';
const patCorTag = tipo => { const c = PAT_COR[tipo] || PAT_COR.equipe;
  return `<span class="pat-cor" style="--c:${c.hex}" aria-hidden="true"></span>`; };
const patMembrosOpts = (sel, vazio) => (vazio ? `<option value="">${esc(vazio)}</option>` : '') +
  pat.membros.map(m => `<option value="${m.registro}" ${String(sel ?? '') === String(m.registro) ? 'selected' : ''}>${esc(m.nome)}</option>`).join('');
const patMesesDepois = (iso, n) => { const [a, m, d] = iso.split('-').map(Number); const x = new Date(a, m - 1 + n, d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const patWhats = tel => { const d = String(tel || '').replace(/\D/g, ''); return d ? `https://wa.me/${d.length <= 11 ? '55' + d : d}` : ''; };

/* ---------------- carregar ---------------- */
async function patCarregar(){
  const d = await patRpc('patrimonio_listar', {}, 'Não foi possível carregar o inventário');
  pat.itens = d.itens || []; pat.membros = d.membros || []; pat.gestor = !!d.gestor; pat.eu = d.eu; pat.alertas = d.alertas || 0;
}
const patSecoes = atual => navNivel1([
  ['', 'Inventário', '#/patrimonio'],
  ['movimentacoes', 'Movimentações', '#/patrimonio/movimentacoes'],
  ['inventario', 'Campanhas', '#/patrimonio/inventario'],
  ...(pat.gestor ? [
    ['aprovacoes', 'Aprovações', '#/patrimonio/aprovacoes', (n => n ? ` (${n})` : '')(pat.itens.filter(i => i.estado === 'pendente').length)],
    ['alertas', 'Relatos', '#/patrimonio/alertas', pat.alertas ? ` (${pat.alertas})` : ''],
    ['etiquetas', 'Etiquetas', '#/patrimonio/etiquetas']] : [])
], atual, 'Patrimônio');
const patTopo = (titulo, atual, extra = {}) => cabecalho({ espaco:'Patrimônio', titulo, secoes:patSecoes(atual), ...extra });

async function pagePatrimonio(sub, sub2){
  $('#main').innerHTML = cabecalho({ espaco:'Patrimônio', titulo:'Patrimônio' }) + estado.carregando('lista');
  try { await patCarregar(); }
  catch (e){
    $('#main').innerHTML = cabecalho({ espaco:'Patrimônio', titulo:'Patrimônio' }) +
      estado.erro({ texto:e.message, acao:`<button class="btn ghost mini" onclick="pagePatrimonio(${JSON.stringify(sub || '')})">Tentar de novo</button>` });
    return;
  }
  if (!sub) return patLista();
  if (sub === 'novo') return patNovo();
  if (sub === 'movimentacoes') return patMovimentacoes();
  if (sub === 'inventario') return patCampanhas();
  if (['aprovacoes', 'alertas', 'etiquetas'].includes(sub) && !pat.gestor){
    $('#main').innerHTML = patTopo('Patrimônio', '') + estado.vazio({ texto:'Sem permissão para esta seção.' }); return;
  }
  if (sub === 'aprovacoes') return patAprovacoes();
  if (sub === 'alertas') return patAlertas();
  if (sub === 'etiquetas') return patEtiquetas();
  const cod = patCodigoNaRota(sub) ? (patCodigoNormalizar(sub) || sub.toUpperCase()) : null;
  const item = pat.itens.find(x => x.id === sub || (cod && x.codigo === cod));
  if (!item){
    $('#main').innerHTML = patTopo('Item não encontrado', '', { voltar:['Inventário', '#/patrimonio'] }) +
      estado.vazio({ texto: cod ? `Nenhum item com a etiqueta ${cod}.` : 'Nenhum item com este endereço.' });
    return;
  }
  if (sub2 === 'editar') return patEditar(item);
  return patItem(item);
}

/* ============================================================
   INVENTÁRIO
   ============================================================ */
function patLista(){
  const qs = norm(pat.busca.trim());
  const filtro = i => (pat.tipo === 'todos' || i.tipo === pat.tipo)
    && (pat.situacao === 'todos' || (pat.situacao === 'sem_etiqueta' ? !i.codigo : i.estado === pat.situacao))
    && (!qs || [i.descricao, i.codigo, i.local, patResp(i), i.organizacao_proprietaria, i.numero_patrimonio].some(x => norm(x).includes(qs)));
  const itens = pat.itens.filter(i => i.estado !== 'baixado' || pat.situacao === 'baixado').filter(filtro);
  const pend = pat.itens.filter(i => i.estado === 'pendente').length;
  const seg = (k, ops) => `<div class="seg" role="group" aria-label="${k === 'tipo' ? 'Tipo de bem' : 'Situação'}">${ops.map(([v, l]) =>
    `<button class="${pat[k] === v ? 'on' : ''}" aria-pressed="${pat[k] === v}" onclick="pat.${k}='${v}';patLista()">${l}</button>`).join('')}</div>`;
  $('#main').innerHTML = patTopo('Inventário', '', { acoes:`<a class="btn solid" href="#/patrimonio/novo">${ic('plus')} Adicionar item</a>` }) +
    ferramentas({ busca:{ id:'pat-busca', rotulo:'Buscar no inventário', exemplo:'Descrição, código, local ou responsável', valor:pat.busca,
        oninput:'pat.busca=this.value;patListaCorpo()' },
      filtros: seg('tipo', [['todos', 'Todos'], ['equipe', 'Equipe'], ['pessoal', 'Pessoais'], ['comodato', 'Comodato']]) +
        seg('situacao', [['todos', 'Todas'], ['ativo', 'Ativos'], ['pendente', 'Aguardando'], ['perdido', 'Perdidos'], ['sem_etiqueta', 'Sem etiqueta'], ['baixado', 'Baixados']]),
      total: itens.length }) +
    (pend && pat.gestor ? `<p class="aviso-box info">${pend} ${pend === 1 ? 'cadastro aguarda' : 'cadastros aguardam'} aprovação. <a href="#/patrimonio/aprovacoes">Revisar</a></p>` : '') +
    (pat.alertas && pat.gestor ? `<p class="aviso-box warn">${pat.alertas} ${pat.alertas === 1 ? 'relato da consulta pública aguarda' : 'relatos da consulta pública aguardam'} tratamento. <a href="#/patrimonio/alertas">Abrir</a></p>` : '') +
    `<div id="pat-lista-corpo">${patListaHtml(itens, qs)}</div>`;
  pat._filtro = filtro;
}
function patListaCorpo(){
  const qs = norm(pat.busca.trim()), itens = pat.itens.filter(i => i.estado !== 'baixado' || pat.situacao === 'baixado').filter(pat._filtro || (() => true));
  $('#pat-lista-corpo').innerHTML = patListaHtml(itens, qs);
  const t = document.querySelector('.ferramentas .total b'); if (t) t.textContent = itens.length;
}
function patListaHtml(itens, qs){
  if (!itens.length) return pat.itens.length || qs
    ? estado.vazio({ texto:'Nenhum item encontrado.' })
    : estado.vazio({ texto:'O inventário está vazio.', acao:'<a class="btn ghost" href="#/patrimonio/novo">Adicionar item</a>' });
  /* o acessório aparece logo abaixo do principal, recuado */
  const ids = new Set(itens.map(i => i.id)), ordem = [];
  itens.filter(i => !i.principal_id || !ids.has(i.principal_id)).forEach(i => {
    ordem.push(i); itens.filter(a => a.principal_id === i.id).forEach(a => ordem.push(a)); });
  return `<div class="pat-lista">${ordem.map(i => `<a class="pat-linha${i.principal_id && ids.has(i.principal_id) ? ' acessorio' : ''}" href="${patHref(i)}">
    ${patCorTag(i.tipo)}<span class="pat-codigo">${esc(i.codigo || 'Sem etiqueta')}</span>
    <span class="pat-resumo"><b>${esc(i.descricao)}</b><small>${esc([PAT_TIPO[i.tipo], i.movimentacao?.estado === 'aprovada' ? `Em movimentação: ${i.movimentacao.local_destino}` : (i.local || 'Sem local'),
      patResp(i) || 'Sem responsável', i.principal && !ids.has(i.principal_id) ? `Acompanha ${i.principal.descricao}` : '',
      i.acessorios?.length ? `${i.acessorios.length} ${i.acessorios.length === 1 ? 'acessório' : 'acessórios'}` : ''].filter(Boolean).join(', '))}</small></span>
    ${i.alertas ? `<span class="pill p-warn">Relato</span>` : ''}${patStatus(i.estado)}${ic('chevron')}</a>`).join('')}</div>`;
}

/* ============================================================
   CADASTRO E EDIÇÃO
   Etapas: tipo, identificação, pessoas, etiqueta. A edição usa as
   duas do meio.
   ============================================================ */
function patNovo(){
  const q = new URLSearchParams((location.hash.split('?')[1]) || '');
  const principal = q.get('principal') ? pat.itens.find(x => x.id === q.get('principal')) : null;
  if (!pat.form || pat.form.editar || (principal && pat.form.principal_id !== principal.id)){
    pat.form = { etapa: principal ? 'item' : 'tipo', tipo: principal?.tipo || '', danos:null, dono:'eu', resp:'membro', sme:'nenhum',
      responsavel_registro:String(pat.eu || ''), principal_id: principal?.id || '', retorno_indefinido:true, vincular_depois:false };
  }
  patForm();
}
function patEditar(i){
  pat.form = { editar:i.id, etapa:'item', tipo:i.tipo, descricao:i.descricao, local:i.local || '', origem:i.origem || '',
    danos:!!i.danos, danos_descricao:i.danos_descricao || '', observacoes:i.observacoes || '', foto_path:i.foto_path,
    organizacao_proprietaria:i.organizacao_proprietaria || '', numero_patrimonio:i.numero_patrimonio || '', instrucoes_guarda:i.instrucoes_guarda || '',
    retorno_em:i.retorno_em || '', retorno_indefinido:!i.retorno_em, principal_id:i.principal_id || '',
    responsavel_registro:i.responsavel_registro ? String(i.responsavel_registro) : '', responsavel_externo:i.responsavel_externo || '',
    responsavel_email:i.responsavel_email || '', responsavel_telefone:i.responsavel_telefone || '',
    sme_registro:i.sme_registro ? String(i.sme_registro) : '', sme_externo:i.sme_externo || '' };
  const f = pat.form;
  f.resp = f.responsavel_registro ? 'membro' : f.responsavel_externo ? 'externo' : 'nenhum';
  f.dono = f.responsavel_registro === String(pat.eu) ? 'eu' : f.responsavel_registro ? 'membro' : 'externo';
  f.sme = f.sme_registro ? 'membro' : f.sme_externo ? 'externo' : 'nenhum';
  patForm();
}
function patPassos(f){
  return f.editar ? [['item', 'Identificação'], ['pessoas', f.tipo === 'pessoal' ? 'Proprietário' : 'Responsáveis']]
    : [['tipo', 'Tipo de bem'], ['item', 'Identificação'], ['pessoas', f.tipo === 'pessoal' ? 'Proprietário' : 'Responsáveis'], ['etiqueta', 'Etiqueta']];
}
function patForm(){
  const f = pat.form, passos = patPassos(f), ix = passos.findIndex(([k]) => k === f.etapa), ultimo = ix === passos.length - 1;
  const corpo = f.etapa === 'tipo' ? patFormTipo(f) : f.etapa === 'item' ? patFormItem(f) : f.etapa === 'pessoas' ? patFormPessoas(f) : patFormEtiqueta(f);
  const item = f.editar && pat.itens.find(x => x.id === f.editar);
  $('#main').innerHTML = cabecalho({ espaco:'Patrimônio', titulo: f.editar ? `Editar ${item?.descricao || 'item'}` : 'Adicionar item',
      voltar: f.editar ? [item?.descricao || 'Item', item ? patHref(item) : '#/patrimonio'] : ['Inventário', '#/patrimonio'] }) +
    layoutFluxo({ passos: etapas(passos, f.etapa), corpo:`<div class="pat-form">${corpo}</div>`,
      salvo: f.tipo && !f.editar ? `<span class="salvo">${f.tipo === 'equipe' ? 'Entra no inventário após aprovação da coordenação.' : 'Entra no inventário ao registrar.'}</span>` : '',
      acoes: (ix > 0 ? `<button class="btn ghost" onclick="patVoltarEtapa()">Voltar</button>` : `<a class="btn ghost" href="${f.editar && item ? patHref(item) : '#/patrimonio'}">Cancelar</a>`) +
        (f.etapa === 'tipo' ? '' : ultimo ? `<button class="btn solid" id="pat-salvar" onclick="patSalvar()">${f.editar ? 'Salvar alterações' : 'Registrar item'}</button>`
          : `<button class="btn solid" onclick="patAvancar()">Continuar</button>`) });
  if (f.etapa === 'item') patFotoPreparar();
  if (f.etapa === 'etiqueta') patEtiquetaCampo($('#pat-etq'), f.tipo, '#pat-etq-st');
}
function patVoltarEtapa(){ const f = pat.form; patLerEtapa(f); const p = patPassos(f); const ix = p.findIndex(([k]) => k === f.etapa);
  f.etapa = p[Math.max(0, ix - 1)][0]; patForm(); }

/* 1. o tipo: três cartões, e a escolha já avança */
function patFormTipo(f){
  const op = (t, titulo, texto) => `<button type="button" class="pat-tipo${f.tipo === t ? ' on' : ''}" onclick="patEscolherTipo('${t}')">
    ${patCorTag(t)}<span><b>${titulo}</b><small>${texto}</small></span>${ic('chevron')}</button>`;
  return `<section class="card"><h3>Qual é o tipo do bem? ${dica('O tipo define os campos do cadastro, quem aprova e a cor da etiqueta. Bem da equipe precisa de aprovação do NRO_COORD_OFFICE; bem pessoal e bem em comodato entram no inventário ao registrar.')}</h3>
    <div class="pat-tipos">
      ${op('equipe', 'Bem da equipe', 'Adquirido pela NeuroDynamics ou para ela. Etiqueta azul.')}
      ${op('pessoal', 'Bem pessoal', 'De um membro, de um ex-membro ou de alguém de fora, guardado na equipe. Etiqueta amarela.')}
      ${op('comodato', 'Bem em comodato', 'De outra organização, sob guarda da NeuroDynamics. Etiqueta vermelha.')}
    </div></section>`;
}
function patEscolherTipo(t){
  const f = pat.form;
  if (f.principal_id && f.tipo && f.tipo !== t) return toast('O acessório tem o mesmo tipo do item principal.', true);
  f.tipo = t; f.etapa = 'item'; patForm();
}

/* 2. identificação */
function patFormItem(f){
  const principais = pat.itens.filter(i => i.tipo === f.tipo && !i.principal_id && i.id !== f.editar && !['recusado', 'baixado'].includes(i.estado));
  const principal = pat.itens.find(i => i.id === f.principal_id);
  const fotoUrl = f.foto_previa || patFoto(f.foto_path);
  return `<section class="card"><h3>${esc(PAT_TIPO[f.tipo])}</h3><div class="form-grid">
    <div class="fld full"><label for="pat-descricao">Descrição</label><input id="pat-descricao" value="${esc(f.descricao || '')}" placeholder="Ex.: osciloscópio digital de 100 MHz" maxlength="200"></div>
    <div class="fld full"><span class="lbl">Foto do item ${dica('Obrigatória. Tire a foto com a câmera, escolha uma imagem do dispositivo, cole uma imagem copiada (Ctrl+V) ou informe o endereço de uma imagem da internet.')}</span>
      <div class="pat-foto-campo" id="pat-foto-campo">
        <div class="pat-foto-previa">${fotoUrl ? `<img src="${esc(fotoUrl)}" alt="Foto do item">` : ic('camera')}</div>
        <div class="pat-foto-acoes">
          <label class="btn ghost mini">${ic('camera')} Tirar foto<input type="file" accept="image/*" capture="environment" hidden onchange="patFotoArquivo(this.files[0])"></label>
          <label class="btn ghost mini">${ic('imagem')} Escolher imagem<input type="file" accept="image/*" hidden onchange="patFotoArquivo(this.files[0])"></label>
          <div class="pat-foto-url"><input id="pat-foto-url" type="url" placeholder="Endereço da imagem na internet" aria-label="Endereço da imagem na internet">
            <button type="button" class="btn ghost mini" onclick="patFotoUrl()">Buscar</button></div>
        </div>
      </div></div>
    <div class="fld full"><span class="lbl">O item apresenta danos?</span>
      <div class="seg" role="radiogroup" aria-label="O item apresenta danos?">
        <button type="button" class="${f.danos === false ? 'on' : ''}" aria-pressed="${f.danos === false}" onclick="patLerEtapa(pat.form);pat.form.danos=false;patForm()">Não</button>
        <button type="button" class="${f.danos === true ? 'on' : ''}" aria-pressed="${f.danos === true}" onclick="patLerEtapa(pat.form);pat.form.danos=true;patForm()">Sim</button></div></div>
    ${f.danos ? `<div class="fld full"><label for="pat-danos-desc">Danos</label><textarea id="pat-danos-desc" rows="2" placeholder="O que está danificado e desde quando">${esc(f.danos_descricao || '')}</textarea></div>` : ''}
    ${f.editar && pat.itens.find(i => i.id === f.editar)?.principal_id ? '' : !f.editar ? `<div class="fld full"><label for="pat-principal">Acompanha outro item? ${dica('Periféricos e acessórios (cabos, ponteiras, fontes) formam um conjunto com o item principal: cada um tem a sua etiqueta, ficam no mesmo local e se movimentam juntos.')}</label>
      <select id="pat-principal" onchange="patLerEtapa(pat.form);patForm()"><option value="">Não, é um item independente</option>${principais.map(i =>
        `<option value="${i.id}" ${f.principal_id === i.id ? 'selected' : ''}>${esc((i.codigo ? i.codigo + ' ' : '') + i.descricao)}</option>`).join('')}</select></div>` : ''}
    ${principal ? `<div class="fld full"><span class="lbl">Localização</span><p class="small">${esc(principal.local || 'Sem local')}, com ${esc(principal.descricao)}.</p></div>`
      : `<div class="fld"><label for="pat-local">Localização</label><input id="pat-local" value="${esc(f.local || '')}" placeholder="Sala, armário ou bancada"></div>`}
    ${f.tipo === 'equipe' ? `<div class="fld"><label for="pat-origem">Origem do recurso</label><input id="pat-origem" value="${esc(f.origem || '')}" placeholder="Projeto, edital, doação ou compra"></div>` : ''}
    ${f.tipo === 'comodato' ? `
    <div class="fld"><label for="pat-org">Organização proprietária</label><input id="pat-org" value="${esc(f.organizacao_proprietaria || '')}" placeholder="Ex.: UFMG, Departamento de Física"></div>
    <div class="fld"><label for="pat-numero">Número patrimonial</label><input id="pat-numero" value="${esc(f.numero_patrimonio || '')}"></div>
    <div class="fld full"><label for="pat-guarda">Instruções de guarda</label><textarea id="pat-guarda" rows="2" placeholder="Condições de uso, armazenamento e transporte">${esc(f.instrucoes_guarda || '')}</textarea></div>
    <div class="fld"><label for="pat-retorno">Data de devolução</label><input id="pat-retorno" type="date" value="${esc(f.retorno_em || '')}" ${f.retorno_indefinido ? 'disabled' : ''}></div>
    <div class="fld"><span class="lbl">&nbsp;</span><label class="pat-check"><input id="pat-retorno-ind" type="checkbox" ${f.retorno_indefinido ? 'checked' : ''} onchange="patLerEtapa(pat.form);patForm()"> Prazo indeterminado</label></div>` : ''}
    <div class="fld full"><label for="pat-obs">Observações</label><textarea id="pat-obs" rows="2">${esc(f.observacoes || '')}</textarea></div>
  </div></section>`;
}

/* 3. pessoas */
function patFormPessoas(f){
  const seg = (k, ops) => `<div class="seg" role="radiogroup">${ops.map(([v, l]) =>
    `<button type="button" class="${f[k] === v ? 'on' : ''}" aria-pressed="${f[k] === v}" onclick="patLerEtapa(pat.form);pat.form.${k}='${v}';patForm()">${l}</button>`).join('')}</div>`;
  const contato = `<div class="fld"><label for="pat-resp-email">E-mail para contato</label><input id="pat-resp-email" type="email" value="${esc(f.responsavel_email || '')}" placeholder="${f.resp === 'membro' || ['eu', 'membro'].includes(f.dono) && f.tipo === 'pessoal' ? 'O e-mail NRO, se em branco' : 'nome@exemplo.org'}"></div>
    <div class="fld"><label for="pat-resp-tel">WhatsApp para contato</label><input id="pat-resp-tel" type="tel" value="${esc(f.responsavel_telefone || '')}" placeholder="+55 31 90000-0000"></div>`;
  let resp;
  if (f.tipo === 'pessoal'){
    resp = `<div class="fld full"><span class="lbl">De quem é o bem?</span>${seg('dono', [['eu', 'Meu'], ['membro', 'De outro membro'], ['externo', 'De alguém de fora']])}</div>
      ${f.dono === 'membro' ? `<div class="fld"><label for="pat-resp-membro">Membro</label><select id="pat-resp-membro">${patMembrosOpts(f.responsavel_registro, 'Escolha o membro')}</select></div>` : ''}
      ${f.dono === 'externo' ? `<div class="fld"><label for="pat-resp-externo">Nome completo</label><input id="pat-resp-externo" value="${esc(f.responsavel_externo || '')}" placeholder="Ex-membro, professor ou visitante"></div>` : ''}
      ${contato}`;
  } else {
    resp = `<div class="fld full"><span class="lbl">Responsável pelo item ${dica('O responsável aprova as movimentações do item e aparece na consulta pública, com o contato.')}</span>${seg('resp', [['membro', 'Membro'], ['externo', 'Pessoa de fora'], ['nenhum', 'Sem responsável']])}</div>
      ${f.resp === 'membro' ? `<div class="fld"><label for="pat-resp-membro">Membro</label><select id="pat-resp-membro">${patMembrosOpts(f.responsavel_registro, 'Escolha o membro')}</select></div>` : ''}
      ${f.resp === 'externo' ? `<div class="fld"><label for="pat-resp-externo">Nome completo</label><input id="pat-resp-externo" value="${esc(f.responsavel_externo || '')}"></div>` : ''}
      ${f.resp !== 'nenhum' ? contato : ''}`;
  }
  return `<section class="card"><h3>${f.tipo === 'pessoal' ? 'Proprietário' : 'Responsáveis'}</h3><div class="form-grid">${resp}
    <div class="fld full"><span class="lbl">Especialista no assunto (SME) ${dica('Quem sabe operar o item e orienta o uso. Aparece na consulta pública.')}</span>${seg('sme', [['nenhum', 'Não se aplica'], ['membro', 'Membro'], ['externo', 'Pessoa de fora']])}</div>
    ${f.sme === 'membro' ? `<div class="fld"><label for="pat-sme">Membro</label><select id="pat-sme">${patMembrosOpts(f.sme_registro, 'Escolha o membro')}</select></div>` : ''}
    ${f.sme === 'externo' ? `<div class="fld"><label for="pat-sme-ext">Nome completo</label><input id="pat-sme-ext" value="${esc(f.sme_externo || '')}"></div>` : ''}
  </div></section>`;
}

/* 4. a etiqueta: qual rolo pegar e o código escrito nela */
function patEtiquetaInstrucao(tipo){
  const c = PAT_COR[tipo];
  return `<div class="pat-rolo" style="--c:${c.hex}"><span class="pat-rolo-amostra" aria-hidden="true"></span><div>
    <b>Pegue uma etiqueta ${c.nome}.</b>
    <small>${tipo === 'comodato' ? 'A vermelha traz "Objeto sob guarda da NeuroDynamics".' : `Azul para bem da equipe, amarela para bem pessoal: o código das duas segue o mesmo padrão, e o SOMA confere só se é do rolo comum.`}
      Use a grande (${PAT_TAMANHO.grande}) ou, em objeto pequeno, a pequena (${PAT_TAMANHO.pequena}).</small></div></div>`;
}
function patFormEtiqueta(f){
  return `<section class="card"><h3>Etiqueta</h3>${patEtiquetaInstrucao(f.tipo)}
    <div class="form-grid">
      <div class="fld full"><label for="pat-etq">Código escrito na etiqueta ${dica('Uma letra, três números, duas letras, o hífen e o dígito. Ex.: K394TW-9. As letras B, D, G, I, L, O, Q, S, U, V e Z e os números 0, 1, 5 e 8 não são usados.')}</label>
        <input id="pat-etq" class="pat-etq-input" value="${esc(f.etiqueta_codigo || '')}" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" ${f.vincular_depois ? 'disabled' : ''}>
        <p class="pat-etq-st" id="pat-etq-st" aria-live="polite"></p></div>
      <div class="fld full"><label class="pat-check"><input id="pat-etq-depois" type="checkbox" ${f.vincular_depois ? 'checked' : ''} onchange="patLerEtapa(pat.form);patForm()"> Vincular a etiqueta depois ${dica('O item fica registrado sem etiqueta e aparece em Sem etiqueta, no inventário, até alguém vincular uma.')}</label></div>
    </div></section>`;
}
/* O campo de código: formata enquanto digita, confere o dígito aqui e,
   com o dígito certo, pergunta ao banco se a etiqueta existe, está livre
   e é da cor certa. */
function patEtiquetaCampo(inp, tipo, stSel){
  if (!inp) return;
  let tempo = null, seq = 0;
  const st = document.querySelector(stSel);
  const mostra = (cls, txt) => { st.className = `pat-etq-st ${cls}`; st.textContent = txt; inp.dataset.ok = cls === 'ok' ? '1' : ''; };
  const confere = async () => {
    const bruto = inp.value.replace(/[^0-9A-Z]/gi, '');
    if (!bruto) return mostra('', '');
    if (bruto.length < 7) return mostra('', `${7 - bruto.length} ${7 - bruto.length === 1 ? 'caractere' : 'caracteres'} a mais.`);
    const cod = patCodigoNormalizar(bruto);
    if (!cod) return mostra('err', 'Código inválido: confira cada caractere.');
    const n = ++seq; mostra('', 'Conferindo…');
    const { data, error } = await sb.rpc('patrimonio_etiqueta_verificar', { p_codigo:cod, p_tipo:tipo });
    if (n !== seq) return;
    if (error) return mostra('err', `Não foi possível conferir: ${error.message}`);
    const s = data?.status;
    if (s === 'ok') return mostra('ok', `Etiqueta ${cod} livre${data.tamanho ? `, ${PAT_TAMANHO[data.tamanho]}` : ''}.`);
    if (s === 'cor_errada') return mostra('err', tipo === 'comodato' ? 'Este código é de etiqueta azul ou amarela. Pegue uma vermelha.' : 'Este código é de etiqueta vermelha. Pegue uma do rolo comum.');
    if (s === 'em_uso') return mostra('err', 'Esta etiqueta já está vinculada a outro item.');
    if (s === 'nao_encontrado') return mostra('err', 'O dígito confere, mas este código não foi gerado pelo SOMA. Confira a etiqueta.');
    mostra('err', PAT_MSG['etiqueta_' + s] || 'Código inválido.');
  };
  inp.addEventListener('input', () => { const p = inp.selectionStart === inp.value.length; inp.value = patCodigoMascara(inp.value);
    if (p) inp.setSelectionRange(inp.value.length, inp.value.length); clearTimeout(tempo); tempo = setTimeout(confere, 250); });
  confere();
}

/* a foto: câmera, arquivo, colar ou endereço; reduzida antes de subir */
function patFotoPreparar(){
  const campo = $('#pat-foto-campo'); if (!campo) return;
  if (pat._colar) document.removeEventListener('paste', pat._colar);
  pat._colar = e => { if (!$('#pat-foto-campo')) return document.removeEventListener('paste', pat._colar);
    const it = [...(e.clipboardData?.items || [])].find(x => x.type.startsWith('image/')); if (it){ e.preventDefault(); patFotoArquivo(it.getAsFile()); } };
  document.addEventListener('paste', pat._colar);
}
async function patReduzir(file){
  try {
    const img = await createImageBitmap(file), max = 1600, k = Math.min(1, max / Math.max(img.width, img.height));
    if (k === 1 && file.size < 1.5e6 && /jpe?g|webp/.test(file.type)) return file;
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(b => ok(b || file), 'image/jpeg', .85));
  } catch { return file; }
}
async function patFotoArquivo(file){
  if (!file) return;
  if (!file.type.startsWith('image/')) return toast('Escolha uma imagem.', true);
  patLerEtapa(pat.form);
  const f = pat.form; f.foto_file = await patReduzir(file);
  if (f.foto_previa) URL.revokeObjectURL(f.foto_previa);
  f.foto_previa = URL.createObjectURL(f.foto_file); patForm();
}
async function patFotoUrl(){
  const url = $('#pat-foto-url').value.trim(); if (!/^https?:\/\//.test(url)) return toast('Informe o endereço completo da imagem.', true);
  try {
    const r = await fetch(url, { mode:'cors' }); if (!r.ok) throw new Error(r.status);
    const b = await r.blob(); if (!b.type.startsWith('image/')) throw new Error('não é imagem');
    await patFotoArquivo(new File([b], 'internet', { type:b.type }));
  } catch { toast('O site da imagem não permite copiá-la. Baixe a imagem e use Escolher imagem.', true); }
}

/* lê os campos da etapa atual para o rascunho (os campos somem ao redesenhar) */
function patLerEtapa(f){
  const v = s => document.querySelector(s)?.value?.trim();
  if (f.etapa === 'item' && $('#pat-descricao')){
    f.descricao = v('#pat-descricao'); f.observacoes = v('#pat-obs') || '';
    if ($('#pat-local')) f.local = v('#pat-local');
    if ($('#pat-origem')) f.origem = v('#pat-origem');
    if ($('#pat-danos-desc')) f.danos_descricao = v('#pat-danos-desc');
    if ($('#pat-principal')) f.principal_id = v('#pat-principal');
    if ($('#pat-org')){ f.organizacao_proprietaria = v('#pat-org'); f.numero_patrimonio = v('#pat-numero'); f.instrucoes_guarda = v('#pat-guarda');
      f.retorno_indefinido = $('#pat-retorno-ind').checked; f.retorno_em = f.retorno_indefinido ? '' : v('#pat-retorno'); }
  }
  if (f.etapa === 'pessoas'){
    if ($('#pat-resp-membro')) f.responsavel_registro = v('#pat-resp-membro');
    if ($('#pat-resp-externo')) f.responsavel_externo = v('#pat-resp-externo');
    if ($('#pat-resp-email')){ f.responsavel_email = v('#pat-resp-email'); f.responsavel_telefone = v('#pat-resp-tel'); }
    if ($('#pat-sme')) f.sme_registro = v('#pat-sme');
    if ($('#pat-sme-ext')) f.sme_externo = v('#pat-sme-ext');
  }
  if (f.etapa === 'etiqueta' && $('#pat-etq')){ f.etiqueta_codigo = v('#pat-etq'); f.vincular_depois = $('#pat-etq-depois').checked; }
}
function patValidarEtapa(f){
  if (f.etapa === 'item'){
    if (!f.descricao || f.descricao.length < 3) return 'Informe a descrição do item.';
    if (!f.foto_file && !f.foto_path) return PAT_MSG.sem_foto;
    if (f.danos === null || f.danos === undefined) return PAT_MSG.sem_danos;
    if (f.danos && !f.danos_descricao) return 'Descreva os danos.';
    if (f.tipo === 'comodato' && (!f.organizacao_proprietaria || !f.numero_patrimonio || !f.instrucoes_guarda)) return PAT_MSG.comodato_incompleto;
    if (f.tipo === 'comodato' && !f.retorno_indefinido && !f.retorno_em) return 'Informe a data de devolução ou marque prazo indeterminado.';
  }
  if (f.etapa === 'pessoas'){
    const quem = f.tipo === 'pessoal' ? f.dono : f.resp;
    if (quem === 'membro' && !f.responsavel_registro) return 'Escolha o membro.';
    if (quem === 'externo' && !f.responsavel_externo) return 'Informe o nome completo.';
    if (quem === 'externo' && !f.responsavel_email && !f.responsavel_telefone) return 'Informe um contato: e-mail ou WhatsApp.';
    if (f.sme === 'membro' && !f.sme_registro) return 'Escolha o especialista.';
    if (f.sme === 'externo' && !f.sme_externo) return 'Informe o nome do especialista.';
  }
  if (f.etapa === 'etiqueta' && !f.vincular_depois){
    if (!patCodigoNormalizar(f.etiqueta_codigo)) return 'Digite o código da etiqueta ou marque Vincular a etiqueta depois.';
    if ($('#pat-etq')?.dataset.ok !== '1') return 'Confira o código da etiqueta.';
  }
  return '';
}
function patAvancar(){
  const f = pat.form; patLerEtapa(f);
  const erro = patValidarEtapa(f); if (erro) return toast(erro, true);
  const p = patPassos(f); f.etapa = p[p.findIndex(([k]) => k === f.etapa) + 1][0]; patForm();
}
function patPayload(f){
  const quem = f.tipo === 'pessoal' ? f.dono : f.resp;
  const reg = quem === 'eu' ? String(pat.eu) : quem === 'membro' ? f.responsavel_registro : '';
  return { tipo:f.tipo, descricao:f.descricao, local:f.local || '', origem:f.origem || '', danos:!!f.danos, danos_descricao:f.danos_descricao || '',
    observacoes:f.observacoes || '', principal_id:f.principal_id || '',
    responsavel_registro:reg, responsavel_externo: quem === 'externo' ? f.responsavel_externo : '',
    responsavel_email: quem === 'nenhum' ? '' : f.responsavel_email || '', responsavel_telefone: quem === 'nenhum' ? '' : f.responsavel_telefone || '',
    sme_registro: f.sme === 'membro' ? f.sme_registro : '', sme_externo: f.sme === 'externo' ? f.sme_externo : '',
    organizacao_proprietaria:f.organizacao_proprietaria || '', numero_patrimonio:f.numero_patrimonio || '', instrucoes_guarda:f.instrucoes_guarda || '',
    retorno_em: f.retorno_indefinido ? '' : f.retorno_em || '' };
}
async function patSubirFoto(file){
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${state.perfil.id}/${crypto.randomUUID()}.${ext}`;
  const up = await sb.storage.from('patrimonio').upload(path, file, { upsert:false, contentType:file.type || 'image/jpeg' });
  if (up.error) throw new Error(`A foto não subiu: ${up.error.message}`);
  return path;
}
async function patSalvar(){
  const f = pat.form; patLerEtapa(f);
  const erro = patValidarEtapa(f); if (erro) return toast(erro, true);
  const bt = $('#pat-salvar'); if (bt) bt.disabled = true;
  try {
    if (f.foto_file && !f.foto_subida) f.foto_subida = await patSubirFoto(f.foto_file);
    const p = { ...patPayload(f), foto_path: f.foto_subida || f.foto_path };
    if (f.editar){
      await patRpc('patrimonio_item_editar', { p_id:f.editar, p }, 'Não foi possível salvar');
      const item = pat.itens.find(x => x.id === f.editar); pat.form = null; toast('Alterações salvas.');
      location.hash = item ? patHref(item) : `#/patrimonio/${f.editar}`; return;
    }
    if (!f.vincular_depois) p.etiqueta_codigo = patCodigoNormalizar(f.etiqueta_codigo);
    const d = await patRpc('patrimonio_item_salvar', { p }, 'Não foi possível registrar o item');
    if (f.foto_previa) URL.revokeObjectURL(f.foto_previa);
    pat.form = null;
    toast(d.aprovacao ? 'Cadastro enviado para aprovação da coordenação.' : 'Item registrado.');
    location.hash = `#/patrimonio/${d.id}`;
  } catch (e){ falha(e, 'Não foi possível salvar'); if (bt) bt.disabled = false; }
}

/* ============================================================
   O ITEM
   ============================================================ */
function patItem(i){
  const eu = pat.eu, gestor = pat.gestor;
  const podeEditar = gestor || (i.tipo === 'pessoal' && (i.criado_por === eu || i.responsavel_registro === eu)) || (i.estado === 'pendente' && i.criado_por === eu);
  const vivo = !['recusado', 'baixado'].includes(i.estado);
  const mov = i.movimentacao;
  const resp = patResp(i);
  const tel = i.responsavel_telefone || pat.membros.find(m => Number(m.registro) === Number(i.responsavel_registro))?.telefone;
  const mail = i.responsavel_email || pat.membros.find(m => Number(m.registro) === Number(i.responsavel_registro))?.email_nro;
  const contato = [mail ? `<a href="mailto:${esc(mail)}">${ic('mail')} ${esc(mail)}</a>` : '',
    tel ? `<a href="${esc(patWhats(tel))}" target="_blank" rel="noopener">${ic('chat')} WhatsApp</a>` : ''].filter(Boolean).join('');
  const dados = spec([
    ['Tipo', esc(PAT_TIPO[i.tipo])],
    ['Localização', esc(mov?.estado === 'aprovada' ? `${mov.local_destino} (em movimentação; origem: ${i.local || 'sem local'})` : (i.local || ''))],
    [i.tipo === 'pessoal' ? 'Proprietário' : 'Responsável', esc(resp || 'Sem responsável definido')],
    ['Especialista (SME)', esc(i.sme_nome || i.sme_externo || '')],
    i.tipo === 'equipe' ? ['Origem do recurso', esc(i.origem || '')] : null,
    ['Danos', i.danos ? esc(i.danos_descricao || 'Sim') : 'Não'],
    i.tipo === 'comodato' ? ['Organização proprietária', esc(i.organizacao_proprietaria)] : null,
    i.tipo === 'comodato' ? ['Número patrimonial', esc(i.numero_patrimonio)] : null,
    i.tipo === 'comodato' ? ['Devolução', i.retorno_em ? patData(i.retorno_em) : 'Prazo indeterminado'] : null,
    ['Registrado por', esc(`${i.criado_por_nome || patNome(i.criado_por) || ''}, ${patData(i.criado_em)}`)],
    i.observacoes ? ['Observações', esc(i.observacoes)] : null
  ]);
  const conjunto = i.principal
    ? `<p class="small">Acompanha <a href="#/patrimonio/${esc(i.principal.codigo || i.principal_id)}">${esc((i.principal.codigo ? i.principal.codigo + ' ' : '') + i.principal.descricao)}</a>: fica no mesmo local e se movimenta com ele.</p>
       ${podeEditar && vivo ? `<button class="btn ghost mini" onclick="patDesrelacionar('${i.id}')">Separar do conjunto</button>` : ''}`
    : `${(i.acessorios || []).length ? `<div class="pat-lista">${i.acessorios.map(a => `<a class="pat-linha" href="#/patrimonio/${esc(a.codigo || a.id)}">
         <span class="pat-codigo">${esc(a.codigo || 'Sem etiqueta')}</span><span class="pat-resumo"><b>${esc(a.descricao)}</b></span>${patStatus(a.estado)}${ic('chevron')}</a>`).join('')}</div>`
       : '<p class="small muted">Nenhum acessório.</p>'}
       ${vivo ? `<div class="pat-botoes"><a class="btn ghost mini" href="#/patrimonio/novo?principal=${i.id}">${ic('plus')} Cadastrar acessório</a>
         ${podeEditar ? `<button class="btn ghost mini" onclick="patModalRelacionar('${i.id}')">${ic('link')} Relacionar item existente</button>` : ''}</div>` : ''}`;
  const movCard = mov ? `<section class="card"><h3>Movimentação ${patPill(PAT_MOV, mov.estado)}</h3>${spec([
      ['Destino', esc(mov.local_destino)], ['Responsável pela movimentação', esc(mov.responsavel || '')], ['Prazo', patData(mov.prazo_ate)]])}
      <div class="pat-botoes"><button class="btn ghost mini" onclick="patManifesto('${mov.id}')">${ic('doc')} Manifesto</button>
      <a class="btn ghost mini" href="#/patrimonio/movimentacoes?mov=${mov.id}">Abrir em Movimentações</a></div></section>` : '';
  const podeMover = vivo && i.estado === 'ativo' && i.tipo !== 'pessoal' && !i.principal_id && !mov;
  const principal = !i.codigo && vivo && podeEditar ? `<button class="btn solid" onclick="patModalVincular('${i.id}')">${ic('etiqueta')} Vincular etiqueta</button>`
    : gestor && i.estado === 'pendente' && i.criado_por !== eu ? `<button class="btn solid" onclick="patModalDecidir('${i.id}',true)">Aprovar cadastro</button>`
    : podeMover ? `<button class="btn solid" onclick="patModalMovimentar('${i.id}')">${ic('refazer')} Solicitar movimentação</button>` : '';
  const acoesLado = [
    podeEditar && vivo ? `<a class="btn ghost mini" href="${patHref(i)}/editar">${ic('pencil')} Editar dados</a>` : '',
    i.codigo && podeEditar && vivo ? `<button class="btn ghost mini" onclick="patModalSubstituir('${i.id}')">${ic('etiqueta')} Substituir etiqueta</button>` : '',
    !i.codigo && vivo && podeEditar && principal.indexOf('patModalVincular') < 0 ? `<button class="btn ghost mini" onclick="patModalVincular('${i.id}')">${ic('etiqueta')} Vincular etiqueta</button>` : '',
    podeEditar && vivo && i.tipo !== 'pessoal' ? `<button class="btn ghost mini" onclick="patModalResponsavel('${i.id}')">${ic('users')} Atribuir responsável</button>` : '',
    gestor && i.estado === 'pendente' && i.criado_por !== eu ? `<button class="btn ghost mini" onclick="patModalDecidir('${i.id}',false)">Recusar cadastro</button>` : '',
    (gestor || (i.tipo === 'pessoal' && podeEditar)) && i.estado === 'ativo' ? `<button class="btn ghost mini" onclick="patModalEstado('${i.id}','perdido')">Dar como perdido</button>` : '',
    (gestor || (i.tipo === 'pessoal' && podeEditar)) && i.estado === 'perdido' ? `<button class="btn ghost mini" onclick="patModalEstado('${i.id}','ativo')">Registrar que foi encontrado</button>` : '',
    (gestor || (i.tipo === 'pessoal' && podeEditar)) && ['ativo', 'perdido'].includes(i.estado) ? `<button class="btn ghost mini" onclick="patModalEstado('${i.id}','baixado')">${ic('arquivar')} Dar baixa</button>` : ''
  ].filter(Boolean).join('');
  $('#main').innerHTML = cabecalho({ espaco:'Patrimônio', titulo:i.descricao, voltar:['Inventário', '#/patrimonio'], codigo:i.codigo || 'Sem etiqueta',
      meta:[patStatus(i.estado), `<span class="pill">${patCorTag(i.tipo)} ${esc(PAT_TIPO[i.tipo])}</span>`, i.alertas && gestor ? `<a class="pill p-warn" href="#/patrimonio/alertas">Relato aberto</a>` : ''],
      acoes:[`<button class="btn ghost" onclick="patPdf('${i.id}')">${ic('down')} PDF</button>`, principal] }) +
    (i.estado === 'perdido' ? `<p class="aviso-box err">Item dado como perdido. A consulta pública pede a quem o encontrar que avise a equipe.</p>` : '') +
    (i.estado === 'pendente' ? `<p class="aviso-box info">Cadastro aguardando aprovação do NRO_COORD_OFFICE.${i.codigo ? ` A etiqueta ${esc(i.codigo)} está reservada para ele.` : ''}</p>` : '') +
    layoutObjeto(
      `<section class="card"><h3>Dados do item</h3>${i.foto_path ? `<figure class="pat-foto"><img src="${esc(patFoto(i.foto_path))}" alt="Foto de ${esc(i.descricao)}"></figure>` : ''}${dados}
        ${i.tipo === 'comodato' && i.instrucoes_guarda ? `<div class="aviso-box warn"><b>Instruções de guarda.</b> ${esc(i.instrucoes_guarda)}</div>` : ''}</section>
       <section class="card"><h3>Conjunto ${dica('Periféricos e acessórios acompanham o item principal: cada um tem a sua etiqueta, todos ficam no mesmo local e se movimentam juntos.')}</h3>${conjunto}</section>
       ${movCard}
       <section class="card"><h3>Histórico</h3><div id="pat-historico">${estado.carregando()}</div></section>`,
      `<section class="card"><h3>Identificação</h3>
        ${i.codigo ? `<p class="pat-codigo grande">${esc(i.codigo)}</p><p class="small muted">Etiqueta ${esc(PAT_COR[i.tipo].nome)}${i.etiqueta_tamanho ? `, ${PAT_TAMANHO[i.etiqueta_tamanho]}` : ''}${i.etiqueta_estado === 'reservada' ? ', reservada' : ''}</p>
          <a class="btn ghost mini" target="_blank" rel="noopener" href="${PAT_CONSULTA}/${esc(i.codigo)}">${ic('externo')} Consulta pública</a>`
          : `<p class="small muted">Sem etiqueta vinculada.</p>`}</section>
       ${contato ? `<section class="card"><h3>Contato</h3><div class="pat-contato">${contato}</div></section>` : ''}
       ${acoesLado ? `<section class="card"><h3>Ações</h3><div class="pat-acoes">${acoesLado}</div></section>` : ''}`);
  patHistorico(i.id);
}
async function patHistorico(id){
  const cx = () => $('#pat-historico');
  try {
    const d = await patRpc('patrimonio_item_historico', { p_item:id }, 'Histórico indisponível');
    if (!cx()) return;
    cx().innerHTML = (d.eventos || []).length ? `<ol class="pat-historico">${d.eventos.map(e => `<li><time>${esc(fmtDT(e.em))}</time><span>${esc(e.texto)}${e.membro ? `<small>${esc(e.membro)}</small>` : ''}</span></li>`).join('')}</ol>`
      : '<p class="small muted">Nenhum registro.</p>';
    const antigas = (d.etiquetas || []).filter(e => e.estado !== 'ativa' && e.estado !== 'reservada');
    if (antigas.length) cx().insertAdjacentHTML('beforeend', `<p class="small muted">Etiquetas anteriores: ${antigas.map(e => esc(e.codigo)).join(', ')}.</p>`);
  } catch (e){ if (cx()) cx().innerHTML = estado.erro({ texto:e.message }); }
}

/* ---------------- ações do item ---------------- */
const patModal = (titulo, corpo, acao, rotulo) => abreModal(`<h3>${titulo}</h3>${corpo}<div class="acts"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
  <button class="btn solid" id="pat-modal-ok" onclick="${acao}">${rotulo}</button></div>`, false, true);
async function patAcao(fn, ok, destino){
  const bt = $('#pat-modal-ok'); if (bt) bt.disabled = true;
  try { const d = await fn(); fechaModal(); if (ok) toast(typeof ok === 'function' ? ok(d) : ok); if (destino !== null) await pagePatrimonio(...[].concat(destino ?? '')); return d; }
  catch (e){ falha(e, 'Não foi possível concluir'); if (bt) bt.disabled = false; }
}
const patRota = i => [i.codigo && i.etiqueta_estado === 'ativa' ? i.codigo : i.id];

function patModalVincular(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  patModal('Vincular etiqueta', `${patEtiquetaInstrucao(i.tipo)}<div class="fld"><label for="pat-m-etq">Código escrito na etiqueta</label>
    <input id="pat-m-etq" class="pat-etq-input" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9">
    <p class="pat-etq-st" id="pat-m-st" aria-live="polite"></p></div>`, `patVincular('${id}')`, 'Vincular');
  patEtiquetaCampo($('#pat-m-etq'), i.tipo, '#pat-m-st'); $('#pat-m-etq').focus();
}
async function patVincular(id){
  const inp = $('#pat-m-etq'); if (inp.dataset.ok !== '1') return toast('Confira o código da etiqueta.', true);
  const d = await patAcao(() => patRpc('patrimonio_etiqueta_vincular', { p_item:id, p_codigo:patCodigoNormalizar(inp.value) }, 'Não foi possível vincular'),
    x => `Etiqueta ${x.codigo} vinculada.`, null);
  if (d) location.hash = `#/patrimonio/${d.codigo}`;
}
function patModalSubstituir(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  patModal('Substituir etiqueta', `<p class="small muted">A etiqueta ${esc(i.codigo)} deixa de valer: quem a consultar verá que foi substituída e qual é a nova.</p>
    ${patEtiquetaInstrucao(i.tipo)}<div class="fld"><label for="pat-m-etq">Código da nova etiqueta</label>
    <input id="pat-m-etq" class="pat-etq-input" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9">
    <p class="pat-etq-st" id="pat-m-st" aria-live="polite"></p></div>
    <div class="fld"><label for="pat-m-motivo">Motivo</label><input id="pat-m-motivo" placeholder="Ex.: etiqueta rasgada, QR ilegível"></div>`, `patSubstituir('${id}')`, 'Substituir');
  patEtiquetaCampo($('#pat-m-etq'), i.tipo, '#pat-m-st');
}
async function patSubstituir(id){
  const inp = $('#pat-m-etq'); if (inp.dataset.ok !== '1') return toast('Confira o código da nova etiqueta.', true);
  const d = await patAcao(() => patRpc('patrimonio_etiqueta_substituir', { p_item:id, p_codigo:patCodigoNormalizar(inp.value), p_motivo:$('#pat-m-motivo').value },
    'Não foi possível substituir'), x => `Nova etiqueta ${x.codigo} vinculada.`, null);
  if (d) location.hash = `#/patrimonio/${d.codigo}`;
}
function patModalDecidir(id, aprovar){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  if (!aprovar) return patModal('Recusar cadastro', `<p class="small muted">${esc(i.descricao)}</p><div class="fld"><label for="pat-m-motivo">Motivo</label>
    <textarea id="pat-m-motivo" rows="3"></textarea></div>`, `patDecidir('${id}',false)`, 'Recusar');
  if (i.codigo) return patDecidir(id, true);
  patModal('Aprovar cadastro', `<p class="small muted">${esc(i.descricao)} ainda não tem etiqueta. Vincule agora ou aprove sem etiqueta.</p>${patEtiquetaInstrucao(i.tipo)}
    <div class="fld"><label for="pat-m-etq">Código escrito na etiqueta</label><input id="pat-m-etq" class="pat-etq-input" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9">
    <p class="pat-etq-st" id="pat-m-st" aria-live="polite"></p></div>`, `patDecidir('${id}',true)`, 'Aprovar');
  patEtiquetaCampo($('#pat-m-etq'), i.tipo, '#pat-m-st');
}
async function patDecidir(id, aprovar){
  const etq = $('#pat-m-etq'), motivo = $('#pat-m-motivo')?.value?.trim() || null;
  if (!aprovar && !motivo) return toast('Informe o motivo.', true);
  if (etq?.value && etq.dataset.ok !== '1') return toast('Confira o código da etiqueta ou apague-o.', true);
  const volta = location.hash.includes('aprovacoes') ? 'aprovacoes' : '';
  await patAcao(() => patRpc('patrimonio_decidir', { p_id:id, p_aprovar:aprovar, p_motivo:motivo, p_etiqueta: etq?.value ? patCodigoNormalizar(etq.value) : null }, 'Não foi possível decidir'),
    d => aprovar ? (d.sem_etiqueta ? 'Cadastro aprovado, ainda sem etiqueta.' : 'Cadastro aprovado.') : 'Cadastro recusado.', volta);
}
function patModalEstado(id, estado){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const t = { perdido:['Dar como perdido', 'O item continua na consulta pública, que pede a quem o encontrar para avisar a equipe.'],
    ativo:['Registrar que foi encontrado', ''], baixado:['Dar baixa', 'O item sai do inventário e a etiqueta deixa de valer. Use para descarte, devolução ou doação.'] }[estado];
  patModal(t[0], `<p class="small muted">${esc(i.descricao)}${t[1] ? `. ${t[1]}` : ''}</p><div class="fld"><label for="pat-m-motivo">${estado === 'ativo' ? 'Onde e como foi encontrado' : 'Motivo'}</label>
    <textarea id="pat-m-motivo" rows="3"></textarea></div>`, `patEstado('${id}','${estado}')`, t[0]);
}
async function patEstado(id, estado){
  const motivo = $('#pat-m-motivo').value.trim(); if (!motivo) return toast('Informe o motivo.', true);
  const i = pat.itens.find(x => x.id === id);
  await patAcao(() => patRpc('patrimonio_estado_definir', { p_item:id, p_estado:estado, p_motivo:motivo }, 'Não foi possível alterar'),
    { perdido:'Item dado como perdido.', ativo:'Item de volta ao inventário.', baixado:'Baixa registrada.' }[estado], estado === 'baixado' ? '' : patRota(i));
}
function patModalResponsavel(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  patModal('Atribuir responsável', `<div class="form-grid">
    <div class="fld full"><label for="pat-m-reg">Membro</label><select id="pat-m-reg" onchange="if(this.value)$('#pat-m-ext').value=''">${patMembrosOpts(i.responsavel_registro, 'Nenhum membro')}</select></div>
    <div class="fld full"><label for="pat-m-ext">Ou pessoa de fora</label><input id="pat-m-ext" value="${esc(i.responsavel_externo || '')}" oninput="if(this.value)$('#pat-m-reg').value=''"></div>
    <div class="fld"><label for="pat-m-email">E-mail</label><input id="pat-m-email" type="email" value="${esc(i.responsavel_email || '')}" placeholder="O e-mail NRO, se membro"></div>
    <div class="fld"><label for="pat-m-tel">WhatsApp</label><input id="pat-m-tel" type="tel" value="${esc(i.responsavel_telefone || '')}"></div></div>`, `patResponsavel('${id}')`, 'Atribuir');
}
async function patResponsavel(id){
  const i = pat.itens.find(x => x.id === id), reg = $('#pat-m-reg').value, ext = $('#pat-m-ext').value.trim();
  if (ext && !$('#pat-m-email').value.trim() && !$('#pat-m-tel').value.trim()) return toast('Informe um contato da pessoa de fora.', true);
  await patAcao(() => patRpc('patrimonio_responsavel_atribuir', { p_item:id, p_registro: reg ? Number(reg) : null, p_externo:ext,
    p_email:$('#pat-m-email').value.trim(), p_telefone:$('#pat-m-tel').value.trim() }, 'Não foi possível atribuir'), 'Responsável atualizado. O novo responsável recebe um e-mail.', patRota(i));
}
function patModalRelacionar(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const cand = pat.itens.filter(a => a.id !== id && a.tipo === i.tipo && !a.principal_id && !(a.acessorios || []).length && !['recusado', 'baixado'].includes(a.estado));
  if (!cand.length) return toast('Nenhum item do mesmo tipo disponível para o conjunto.', true);
  patModal('Relacionar item existente', `<p class="small muted">O item escolhido passa a acompanhar ${esc(i.descricao)} e vai para o mesmo local.</p>
    <div class="fld"><label for="pat-m-acc">Item</label><select id="pat-m-acc">${cand.map(a => `<option value="${a.id}">${esc((a.codigo ? a.codigo + ' ' : '') + a.descricao)}</option>`).join('')}</select></div>`,
    `patRelacionar('${id}')`, 'Relacionar');
}
async function patRelacionar(id){
  const i = pat.itens.find(x => x.id === id);
  await patAcao(() => patRpc('patrimonio_relacionar', { p_principal:id, p_acessorio:$('#pat-m-acc').value }, 'Não foi possível relacionar'), 'Item adicionado ao conjunto.', patRota(i));
}
async function patDesrelacionar(id){
  const i = pat.itens.find(x => x.id === id);
  if (!await confirma(`Separar ${esc(i.descricao)} do conjunto? Ele deixa de acompanhar ${esc(i.principal?.descricao || 'o item principal')}.`, 'Separar')) return;
  try { await patRpc('patrimonio_desrelacionar', { p_acessorio:id }, 'Não foi possível separar'); toast('Item separado do conjunto.'); await pagePatrimonio(...patRota(i)); }
  catch (e){ falha(e, 'Não foi possível separar'); }
}

/* ---------------- o PDF do item ---------------- */
async function patPdf(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  try {
    await precisaDocNRO();
    let foto = null;
    if (i.foto_path){ try { const b = await (await fetch(patFoto(i.foto_path))).blob(); foto = await patImagemDados(b); } catch {} }
    const doc = DocNRO.fichaPatrimonio({ ...i, responsavel:patResp(i), sme:i.sme_nome || i.sme_externo,
      email:i.responsavel_email || pat.membros.find(m => Number(m.registro) === Number(i.responsavel_registro))?.email_nro,
      telefone:i.responsavel_telefone || pat.membros.find(m => Number(m.registro) === Number(i.responsavel_registro))?.telefone,
      criado_por_nome:i.criado_por_nome || patNome(i.criado_por) }, { foto, url: i.codigo ? `${PAT_CONSULTA}/${i.codigo}` : '', interno:true });
    DocNRO.baixar(doc, `Patrimônio ${i.codigo || ''} ${i.descricao}.pdf`.replace(/\s+/g, ' '));
  } catch (e){ falha(e, 'Não foi possível gerar o PDF'); }
}
/* a imagem para o PDF: JPEG reduzido, com largura e altura */
async function patImagemDados(blob){
  const img = await createImageBitmap(blob), k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return { dados:c.toDataURL('image/jpeg', .85), w:c.width, h:c.height };
}

/* ============================================================
   APROVAÇÕES (coordenação)
   ============================================================ */
function patAprovacoes(){
  const pend = pat.itens.filter(i => i.estado === 'pendente');
  $('#main').innerHTML = patTopo('Aprovações', 'aprovacoes') + (pend.length ? `<div class="pat-cards">${pend.map(i => `<article class="card pat-aprov">
      ${i.foto_path ? `<img src="${esc(patFoto(i.foto_path))}" alt="Foto de ${esc(i.descricao)}" loading="lazy">` : ''}
      <div><h3><a href="${patHref(i)}">${esc(i.descricao)}</a></h3>
      <p class="small muted">${esc([`Enviado por ${i.criado_por_nome || patNome(i.criado_por) || 'membro'} em ${patData(i.criado_em)}`, i.local || 'Sem local',
        i.origem ? `Origem: ${i.origem}` : '', patResp(i) ? `Responsável: ${patResp(i)}` : 'Sem responsável', i.principal ? `Acompanha ${i.principal.descricao}` : '',
        i.danos ? `Danos: ${i.danos_descricao || 'sim'}` : 'Sem danos', i.codigo ? `Etiqueta ${i.codigo}` : 'Sem etiqueta'].filter(Boolean).join('. '))}.</p>
      <div class="pat-botoes">${i.criado_por === pat.eu ? '<span class="small muted">Cadastro seu: outra pessoa da coordenação decide.</span>'
        : `<button class="btn ghost mini" onclick="patModalDecidir('${i.id}',true)">${ic('check')} Aprovar</button><button class="btn ghost mini" onclick="patModalDecidir('${i.id}',false)">Recusar</button>`}</div></div>
    </article>`).join('')}</div>` : estado.vazio({ texto:'Nenhum cadastro aguarda aprovação.' }));
}

/* ============================================================
   MOVIMENTAÇÕES
   ============================================================ */
function patModalMovimentar(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const max = patMesesDepois(hojeISO(), 6);
  patModal('Solicitar movimentação', `<p class="small muted">${esc((i.codigo ? i.codigo + ' ' : '') + i.descricao)}${(i.acessorios || []).length ? `, com ${i.acessorios.length} ${i.acessorios.length === 1 ? 'acessório' : 'acessórios'}` : ''}. Origem: ${esc(i.local || 'sem local')}.</p>
    <div class="form-grid">
      <div class="fld full"><label for="pat-mv-destino">Destino</label><input id="pat-mv-destino" placeholder="Local, evento ou instituição"></div>
      <div class="fld full"><label for="pat-mv-reg">Responsável pela movimentação ${dica('Quem leva o item e responde por ele até o retorno. Pode ser um membro ou uma pessoa de fora.')}</label>
        <select id="pat-mv-reg" onchange="$('#pat-mv-ext-campos').hidden=!!this.value">${patMembrosOpts(pat.eu, 'Pessoa de fora')}</select></div>
      <div id="pat-mv-ext-campos" class="form-grid pat-sub" hidden>
        <div class="fld"><label for="pat-mv-ext">Nome completo</label><input id="pat-mv-ext"></div>
        <div class="fld"><label for="pat-mv-ext-email">E-mail</label><input id="pat-mv-ext-email" type="email"></div></div>
      <div class="fld"><label for="pat-mv-prazo">Prazo de retorno ${dica('No máximo seis meses. No fim do prazo, quem pediu e o responsável recebem um e-mail; a prorrogação, de até seis meses, passa pelas mesmas aprovações.')}</label>
        <input id="pat-mv-prazo" type="date" min="${hojeISO()}" max="${max}"></div>
      <div class="fld full"><label for="pat-mv-motivo">Motivo</label><textarea id="pat-mv-motivo" rows="2"></textarea></div>
    </div>`, `patMovimentar('${id}')`, 'Enviar pedido');
}
async function patMovimentar(id){
  const p = { item_id:id, local_destino:$('#pat-mv-destino').value.trim(), responsavel_registro:$('#pat-mv-reg').value,
    responsavel_externo: $('#pat-mv-reg').value ? '' : $('#pat-mv-ext').value.trim(), prazo_ate:$('#pat-mv-prazo').value, motivo:$('#pat-mv-motivo').value.trim() };
  if (!p.local_destino || !p.prazo_ate) return toast('Informe o destino e o prazo.', true);
  if (!p.responsavel_registro && !p.responsavel_externo) return toast('Informe quem responde pela movimentação.', true);
  if (p.prazo_ate > patMesesDepois(hojeISO(), 6)) return toast('O prazo é de no máximo seis meses.', true);
  if (p.responsavel_externo && $('#pat-mv-ext-email').value.trim()) p.motivo = [p.motivo, `Contato de ${p.responsavel_externo}: ${$('#pat-mv-ext-email').value.trim()}`].filter(Boolean).join('\n');
  await patAcao(() => patRpc('patrimonio_movimentacao_pedir', { p }, 'Não foi possível pedir'), 'Pedido enviado para aprovação.', 'movimentacoes');
}
async function patMovimentacoes(){
  $('#main').innerHTML = patTopo('Movimentações', 'movimentacoes') + estado.carregando('lista');
  try { pat.movs = (await patRpc('patrimonio_movimentacoes_listar', {}, 'Não foi possível carregar as movimentações')).itens || []; }
  catch (e){ $('#main').innerHTML = patTopo('Movimentações', 'movimentacoes') + estado.erro({ texto:e.message }); return; }
  const etapa = m => m.estado === 'pendente' ? [m.aprovada_responsavel_em ? 'responsável aprovou' : 'aguarda o responsável pelo item',
      m.aprovada_coordenacao_em ? 'coordenação aprovou' : 'aguarda a coordenação'].join(', ')
    : m.estado === 'aprovada' && m.extensao_solicitada ? `prorrogação até ${patData(m.extensao_solicitada)} aguarda aprovação` : '';
  const linha = m => `<article class="pat-mov" id="pat-mov-${m.id}">
    <div class="pat-mov-topo"><a href="#/patrimonio/${esc(m.item?.codigo || m.item_id)}"><b>${esc((m.item?.codigo ? m.item.codigo + ' ' : '') + (m.item?.descricao || 'Item'))}</b></a>${patPill(PAT_MOV, m.estado)}</div>
    <p class="small muted">${esc([`De ${m.local_origem || 'sem local'} para ${m.local_destino}`, `até ${patData(m.prazo_ate)}`, `com ${m.movimentador || '—'}`,
      m.n_itens > 1 ? `${m.n_itens} itens no conjunto` : '', `pedido por ${m.solicitante_nome || '—'}`, etapa(m)].filter(Boolean).join(', '))}.</p>
    ${m.motivo ? `<p class="small">${esc(m.motivo)}</p>` : ''}${m.decisao_motivo ? `<p class="small muted">Motivo da recusa: ${esc(m.decisao_motivo)}</p>` : ''}
    <div class="pat-botoes">
      ${m.posso_decidir ? `<button class="btn ghost mini" onclick="patDecidirMov('${m.id}',true)">${ic('check')} ${m.estado === 'aprovada' ? 'Aprovar prorrogação' : 'Aprovar'}</button>
        <button class="btn ghost mini" onclick="patModalRecusarMov('${m.id}')">Recusar</button>` : ''}
      ${m.posso_concluir ? `<button class="btn ghost mini" onclick="patModalRetorno('${m.id}')">${ic('refazer')} Registrar retorno</button>
        ${!m.extensao_solicitada ? `<button class="btn ghost mini" onclick="patModalProrrogar('${m.id}')">Pedir prorrogação</button>` : ''}` : ''}
      ${m.estado === 'pendente' && (m.solicitante === pat.eu || pat.gestor) ? `<button class="btn ghost mini" onclick="patCancelarMov('${m.id}')">Cancelar pedido</button>` : ''}
      <button class="btn ghost mini" onclick="patManifesto('${m.id}')">${ic('doc')} Manifesto</button>
    </div></article>`;
  const abertas = pat.movs.filter(m => ['pendente', 'aprovada'].includes(m.estado)), antigas = pat.movs.filter(m => !['pendente', 'aprovada'].includes(m.estado));
  $('#main').innerHTML = patTopo('Movimentações', 'movimentacoes', { meta:[dica('Para pedir uma movimentação, abra o item. Aprovam o responsável pelo item (se não foi ele quem pediu) e alguém do NRO_COORD_OFFICE que não seja quem pediu.', 'Como funciona')] }) +
    (abertas.length ? `<div class="pat-movs">${abertas.map(linha).join('')}</div>` : estado.vazio({ texto:'Nenhuma movimentação em curso.' })) +
    (antigas.length ? `<h2 class="pat-subtitulo">Últimos 90 dias (${antigas.length})</h2><div class="pat-movs">${antigas.map(linha).join('')}</div>` : '');
  /* o link dos e-mails: ?mov=<id> destaca a movimentação; &manifesto=1 já baixa o manifesto */
  const q = new URLSearchParams(location.hash.split('?')[1] || ''), alvo = q.get('mov') && document.getElementById(`pat-mov-${q.get('mov')}`);
  if (alvo){ alvo.classList.add('destaque'); alvo.scrollIntoView({ block:'center' }); }
  if (q.get('mov') && !alvo) toast('Esta movimentação não está entre as que você acompanha.', true);
  if (alvo && q.get('manifesto') === '1') patManifesto(q.get('mov'));
}
/* o manifesto da movimentação, em PDF: acompanha os itens na saída e no retorno */
async function patManifesto(id){
  try {
    const d = await patRpc('patrimonio_movimentacao_manifesto', { p_id:id }, 'Não foi possível gerar o manifesto');
    await precisaDocNRO();
    const doc = DocNRO.manifestoMovimentacao(d.mov, { url:`${location.origin}${location.pathname}#/patrimonio/movimentacoes?mov=${id}` });
    DocNRO.baixar(doc, doc.__nome);
  } catch (e){ falha(e, 'Não foi possível gerar o manifesto'); }
}
async function patDecidirMov(id, aprovar, motivo){
  try {
    const d = await patRpc('patrimonio_movimentacao_decidir', { p_id:id, p_aprovar:aprovar, p_motivo:motivo || null }, 'Não foi possível decidir');
    fechaModal(); toast(aprovar ? (d.etapa?.startsWith('prorrogacao') ? 'Aprovação da prorrogação registrada.' : 'Aprovação registrada.') : 'Recusa registrada.');
    await pagePatrimonio('movimentacoes');
  } catch (e){ falha(e, 'Não foi possível decidir'); }
}
function patModalRecusarMov(id){
  patModal('Recusar', `<div class="fld"><label for="pat-m-motivo">Motivo</label><textarea id="pat-m-motivo" rows="3"></textarea></div>`,
    `patDecidirMov('${id}',false,$('#pat-m-motivo').value.trim())`, 'Recusar');
}
function patModalRetorno(id){
  const m = pat.movs.find(x => x.id === id);
  patModal('Registrar retorno', `<div class="fld"><label for="pat-m-local">Local de retorno</label><input id="pat-m-local" value="${esc(m?.local_origem || '')}"></div>`,
    `patAcao(()=>patRpc('patrimonio_movimentacao_concluir',{p_id:'${id}',p_local:$('#pat-m-local').value.trim()},'Não foi possível registrar'),'Retorno registrado.','movimentacoes')`, 'Registrar');
}
function patModalProrrogar(id){
  const m = pat.movs.find(x => x.id === id); if (!m) return;
  patModal('Pedir prorrogação', `<p class="small muted">Prazo atual: ${patData(m.prazo_ate)}. A prorrogação é de até seis meses e passa pelas mesmas aprovações.</p>
    <div class="fld"><label for="pat-m-prazo">Novo prazo</label><input id="pat-m-prazo" type="date" min="${m.prazo_ate}" max="${patMesesDepois(m.prazo_ate, 6)}"></div>`,
    `patAcao(()=>patRpc('patrimonio_movimentacao_prorrogar',{p_id:'${id}',p_novo_prazo:$('#pat-m-prazo').value||null},'Não foi possível pedir'),'Prorrogação enviada para aprovação.','movimentacoes')`, 'Pedir');
}
async function patCancelarMov(id){
  if (!await confirma('Cancelar o pedido de movimentação?', 'Cancelar pedido')) return;
  try { await patRpc('patrimonio_movimentacao_cancelar', { p_id:id }, 'Não foi possível cancelar'); toast('Pedido cancelado.'); await pagePatrimonio('movimentacoes'); }
  catch (e){ falha(e, 'Não foi possível cancelar'); }
}

/* ============================================================
   CAMPANHAS DE INVENTÁRIO
   ============================================================ */
async function patCampanhas(){
  $('#main').innerHTML = patTopo('Campanhas de inventário', 'inventario') + estado.carregando('lista');
  try { const d = await patRpc('patrimonio_campanhas_listar', {}, 'Não foi possível carregar as campanhas'); pat.campanhas = d.campanhas || []; }
  catch (e){ $('#main').innerHTML = patTopo('Campanhas de inventário', 'inventario') + estado.erro({ texto:e.message }); return; }
  const resp = { presente:['Conferido', 'p-ok'], nao_encontrado:['Não encontrado', 'p-bad'] };
  $('#main').innerHTML = patTopo('Campanhas de inventário', 'inventario', {
      meta:[dica('Entram os bens da equipe e os em comodato. Qualquer membro confere, pelo código da etiqueta ou item a item. Não encontrado avisa a coordenação; quem dá o item por perdido é ela.', 'Como funciona')],
      acoes: pat.gestor ? `<button class="btn solid" onclick="patModalCampanha()">${ic('plus')} Nova campanha</button>` : '' }) +
    (pat.campanhas.length ? pat.campanhas.map(c => {
      const itens = c.itens || [], ok = itens.filter(i => i.resposta === 'presente').length, nao = itens.filter(i => i.resposta === 'nao_encontrado').length;
      const aberta = c.estado === 'aberta';
      return `<section class="card pat-campanha"><div class="pat-mov-topo"><h3>${esc(c.titulo)}</h3>${aberta ? '<span class="pill p-ok">Aberta</span>' : '<span class="pill">Encerrada</span>'}</div>
        <p class="small muted">${aberta ? `Até ${patData(c.termina_em)}` : `Encerrada em ${patData(c.encerrada_em)}`}: ${ok} de ${itens.length} conferidos${nao ? `, ${nao} não encontrados` : ''}.</p>
        <div class="pat-progresso" role="progressbar" aria-valuemin="0" aria-valuemax="${itens.length}" aria-valuenow="${ok}"><span style="width:${itens.length ? ok / itens.length * 100 : 0}%"></span></div>
        ${aberta ? `<div class="pat-conferir"><label for="pat-conf-${c.id}">Conferir pelo código</label><input id="pat-conf-${c.id}" class="pat-etq-input" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false"
          onkeydown="if(event.key==='Enter')patConferir('${c.id}')" oninput="this.value=patCodigoMascara(this.value)"><button class="btn ghost mini" onclick="patConferir('${c.id}')">Conferir</button></div>` : ''}
        <details ${aberta ? 'open' : ''}><summary>Itens (${itens.length})</summary><div class="pat-lista">${itens.map(i => `<div class="pat-linha${i.principal_id ? ' acessorio' : ''}">
          <span class="pat-codigo">${esc(i.codigo || 'Sem etiqueta')}</span><span class="pat-resumo"><a href="#/patrimonio/${esc(i.codigo || i.id)}"><b>${esc(i.descricao)}</b></a><small>${esc([i.local || 'Sem local', i.quem ? `${i.quem}, ${fmtDT(i.respondida_em)}` : ''].filter(Boolean).join(', '))}</small></span>
          ${i.resposta ? patPill(resp, i.resposta) : ''}${i.estado === 'perdido' ? patStatus('perdido') : ''}
          ${aberta ? `<button class="btn ghost mini" onclick="patResponder('${c.id}','${i.id}','presente')">Presente</button><button class="btn ghost mini" onclick="patResponder('${c.id}','${i.id}','nao_encontrado')">Não encontrado</button>` : ''}
        </div>`).join('')}</div></details>
        ${aberta && pat.gestor ? `<div class="pat-botoes"><button class="btn ghost mini" onclick="patEncerrarCampanha('${c.id}')">Encerrar campanha</button></div>` : ''}
      </section>`; }).join('') : estado.vazio({ texto:'Nenhuma campanha de inventário.' }));
}
function patModalCampanha(){
  patModal('Nova campanha de inventário', `<div class="fld"><label for="pat-camp-titulo">Nome</label><input id="pat-camp-titulo" value="Inventário ${new Date().getFullYear()}"></div>
    <div class="fld"><label for="pat-camp-fim">Data final</label><input id="pat-camp-fim" type="date" min="${hojeISO()}"></div>`,
    `patAcao(()=>patRpc('patrimonio_campanha_criar',{p_titulo:$('#pat-camp-titulo').value,p_termina:$('#pat-camp-fim').value||null},'Não foi possível criar'),'Campanha criada.','inventario')`, 'Criar');
}
async function patConferir(campanha){
  const inp = $(`#pat-conf-${campanha}`), cod = patCodigoNormalizar(inp.value) || inp.value.trim().toUpperCase();
  if (!cod) return;
  try { const d = await patRpc('patrimonio_inventario_conferir', { p_campanha:campanha, p_codigo:cod }, 'Não foi possível conferir');
    toast(`${d.codigo} ${d.descricao}: conferido.`); await patCampanhas(); $(`#pat-conf-${campanha}`)?.focus(); }
  catch (e){ falha(e, cod); inp.select(); }
}
async function patResponder(campanha, item, resposta){
  try { await patRpc('patrimonio_inventario_responder', { p_campanha:campanha, p_item:item, p_resposta:resposta }, 'Não foi possível registrar');
    toast(resposta === 'presente' ? 'Item conferido.' : 'Registrado como não encontrado. A coordenação decide se o item está perdido.'); await patCampanhas(); }
  catch (e){ falha(e, 'Não foi possível registrar'); }
}
async function patEncerrarCampanha(id){
  if (!await confirma('Encerrar a campanha? Ela deixa de receber conferências.', 'Encerrar')) return;
  try { await patRpc('patrimonio_campanha_encerrar', { p_campanha:id }, 'Não foi possível encerrar'); toast('Campanha encerrada.'); await patCampanhas(); }
  catch (e){ falha(e, 'Não foi possível encerrar'); }
}

/* ============================================================
   RELATOS DA CONSULTA PÚBLICA (coordenação)
   ============================================================ */
async function patAlertas(){
  $('#main').innerHTML = patTopo('Relatos', 'alertas') + estado.carregando('lista');
  let lista;
  try { lista = (await patRpc('patrimonio_alertas_listar', {}, 'Não foi possível carregar os relatos')).alertas || []; }
  catch (e){ $('#main').innerHTML = patTopo('Relatos', 'alertas') + estado.erro({ texto:e.message }); return; }
  const tipo = { comprometida:'Etiqueta comprometida', encontrado:'Item encontrado', outro:'Outro relato' };
  $('#main').innerHTML = patTopo('Relatos', 'alertas', { meta:[dica('Relatos enviados pela consulta pública. Etiqueta comprometida se resolve ao substituir a etiqueta do item (outro código); os demais, ao marcar como tratado.', 'Como funciona')] }) +
    (lista.length ? `<div class="pat-movs">${lista.map(a => `<article class="pat-mov">
      <div class="pat-mov-topo"><b>${esc(tipo[a.tipo] || a.tipo)}: ${esc(a.codigo)}${a.descricao ? ` ${esc(a.descricao)}` : ''}</b><span class="small muted">${esc(fmtDT(a.criado_em))}</span></div>
      ${a.relato ? `<p class="small">${esc(a.relato)}</p>` : ''}${a.contato ? `<p class="small muted">Contato: ${esc(a.contato)}</p>` : ''}
      <div class="pat-botoes">${a.item_id ? `<a class="btn ghost mini" href="#/patrimonio/${esc(a.item_id)}">Abrir item</a>` : '<span class="small muted">Etiqueta sem item vinculado.</span>'}
        ${a.item_id && a.tipo === 'comprometida' ? `<button class="btn ghost mini" onclick="patModalSubstituir('${a.item_id}')">${ic('etiqueta')} Substituir etiqueta</button>` : ''}
        <button class="btn ghost mini" onclick="patModalResolver('${a.id}')">${ic('check')} Marcar como tratado</button></div></article>`).join('')}</div>`
      : estado.vazio({ texto:'Nenhum relato aberto.' }));
}
function patModalResolver(id){
  patModal('Marcar como tratado', `<div class="fld"><label for="pat-m-motivo">O que foi feito</label><textarea id="pat-m-motivo" rows="3"></textarea></div>`,
    `patAcao(()=>patRpc('patrimonio_alerta_resolver',{p_id:'${id}',p_resolucao:$('#pat-m-motivo').value},'Não foi possível registrar'),'Relato tratado.','alertas')`, 'Registrar');
}

/* ============================================================
   ETIQUETAS (coordenação): lotes para a Zebra
   ============================================================ */
const PAT_FAMILIA = { comum:'Azul e amarela', custodia:'Vermelha' };
async function patEtiquetas(){
  $('#main').innerHTML = patTopo('Etiquetas', 'etiquetas') + estado.carregando('lista');
  try {
    await carregarLib(`patrimonio-etiquetas.js?v=${CARIMBO}`);
    const d = await patRpc('patrimonio_lotes_listar', {}, 'Não foi possível carregar os lotes'); pat.lotes = d.lotes || []; pat.estoque = d.estoque || [];
  } catch (e){ $('#main').innerHTML = patTopo('Etiquetas', 'etiquetas') + estado.erro({ texto:e.message }); return; }
  const n = (t, z) => pat.estoque.find(e => e.tipo === t && e.tamanho === z)?.n || 0;
  const dpi = PatEtiquetas.dpi();
  $('#main').innerHTML = patTopo('Etiquetas', 'etiquetas') +
    `<div class="pat-etq-grid">
      <section class="card"><h3>Em estoque</h3>${spec([
        ['Azul e amarela, grande', String(n('comum', 'grande')), true], ['Azul e amarela, pequena', String(n('comum', 'pequena')), true],
        ['Vermelha, grande', String(n('custodia', 'grande')), true], ['Vermelha, pequena', String(n('custodia', 'pequena')), true]])}
        <div class="fld"><label for="pat-dpi">Resolução da impressora ${dica('A Zebra Z4M e a ZM400 saem de fábrica com 203 dpi; há versões de 300 dpi. A resolução está na etiqueta de configuração da impressora.')}</label>
          <select id="pat-dpi" onchange="PatEtiquetas.dpi(this.value)"><option value="203" ${dpi === 203 ? 'selected' : ''}>203 dpi (8 pontos por mm)</option><option value="300" ${dpi === 300 ? 'selected' : ''}>300 dpi (12 pontos por mm)</option></select></div></section>
      <section class="card"><h3>Gerar lote ${dica('Azul e amarela saem do mesmo arquivo: imprima-o no rolo azul ou no amarelo, conforme a necessidade. A vermelha tem arquivo próprio. Cada lote gera um arquivo para a Zebra (ZPL), na resolução escolhida; se o Zebra Browser Print estiver instalado neste computador, o SOMA envia direto para a impressora.', 'Como imprimir')}</h3><div class="form-grid">
        <div class="fld"><label for="pat-lote-tipo">Cor</label><select id="pat-lote-tipo" onchange="patPreviaLote()"><option value="comum">Azul e amarela</option><option value="custodia">Vermelha (comodato)</option></select></div>
        <div class="fld"><label for="pat-lote-tam">Tamanho</label><select id="pat-lote-tam" onchange="patPreviaLote()"><option value="grande">${PAT_TAMANHO.grande}</option><option value="pequena">${PAT_TAMANHO.pequena}</option></select></div>
        <div class="fld"><label for="pat-lote-qtd">Quantidade</label><input id="pat-lote-qtd" type="number" min="1" max="500" value="50"></div></div>
        <div class="pat-previa" id="pat-previa"></div>
        <button class="btn solid" onclick="patGerarLote()">${ic('plus')} Gerar lote</button></section>
    </div>
    <h2 class="pat-subtitulo">Lotes (${pat.lotes.length})</h2>
    ${pat.lotes.length ? `<div class="pat-lista">${pat.lotes.map(l => `<div class="pat-linha"><span class="pat-cor${l.tipo === 'comum' ? ' dupla' : ''}" style="--c:${l.tipo === 'comum' ? PAT_COR.equipe.hex : PAT_COR.comodato.hex}" aria-hidden="true"></span>
      <span class="pat-codigo">Lote ${l.numero}</span><span class="pat-resumo"><b>${esc(PAT_FAMILIA[l.tipo])}, ${PAT_TAMANHO[l.tamanho]}: ${l.quantidade} etiquetas</b>
      <small>${esc(`${l.criado_por || ''}, ${fmtDT(l.criado_em)}. ${l.estoque} em estoque. ${l.baixado_em ? `Arquivo baixado em ${fmtDT(l.baixado_em)}.` : 'Arquivo ainda não baixado.'}`)}</small></span>
      <button class="btn ghost mini" onclick="patImprimirLote('${l.id}')">${ic('down')} Imprimir</button>
      ${l.estoque && l.estoque < l.quantidade ? `<button class="btn ghost mini" onclick="patImprimirLote('${l.id}',true)">Só as do estoque</button>` : ''}</div>`).join('')}</div>`
      : estado.vazio({ texto:'Nenhum lote gerado.' })}`;
  patPreviaLote();
}
async function patPreviaLote(){
  const cx = $('#pat-previa'); if (!cx) return;
  const tipo = $('#pat-lote-tipo').value, tamanho = $('#pat-lote-tam').value, vez = (pat._previa = (pat._previa || 0) + 1);
  const cores = tipo === 'comum' ? ['azul', 'amarela'] : ['vermelha'];
  const tmp = document.createElement('div');
  try { for (const cor of cores) await PatEtiquetas.previa(tmp, { tipo, tamanho, codigo:'K394TW-9', cor }); }
  catch (e){ tmp.innerHTML = `<p class="small muted">Prévia indisponível: ${esc(e.message)}</p>`; }
  if (vez === pat._previa && $('#pat-previa')){ cx.innerHTML = ''; cx.append(...tmp.childNodes); }
}
async function patGerarLote(){
  const qtd = Number($('#pat-lote-qtd').value);
  if (!(qtd >= 1 && qtd <= 500)) return toast('De 1 a 500 etiquetas por lote.', true);
  try {
    const d = await patRpc('patrimonio_etiquetas_gerar', { p_tipo:$('#pat-lote-tipo').value, p_tamanho:$('#pat-lote-tam').value, p_quantidade:qtd }, 'Não foi possível gerar');
    toast(`Lote ${d.numero} gerado: ${d.etiquetas.length} etiquetas.`);
    await patEtiquetas(); await patImprimirLote(d.lote);
  } catch (e){ falha(e, 'Não foi possível gerar o lote'); }
}
async function patImprimirLote(id, soEstoque){
  const l = pat.lotes.find(x => x.id === id); if (!l) return;
  const codigos = (soEstoque ? l.codigos_estoque : l.codigos) || [];
  if (!codigos.length) return toast('Nenhuma etiqueta para imprimir neste lote.', true);
  const nome = `etiquetas-lote-${l.numero}-${l.tipo === 'comum' ? 'azul-amarela' : 'vermelha'}-${l.tamanho}.zpl`;
  try {
    const zpl = await PatEtiquetas.zpl({ tipo:l.tipo, tamanho:l.tamanho, codigos, dpi:PatEtiquetas.dpi() });
    const via = await PatEtiquetas.enviar(zpl, nome);
    toast(via === 'zebra' ? `Lote ${l.numero} enviado para a Zebra.` : `Arquivo do lote ${l.numero} baixado. Envie-o para a Zebra.`,
      false, via === 'zebra' ? null : { rotulo:'Como', fn:() => patComoImprimir() });
    sb.rpc('patrimonio_lote_baixado', { p_lote:id });
  } catch (e){ falha(e, 'Não foi possível preparar a impressão'); }
}
function patComoImprimir(){
  abreModal(`<h3>Enviar o arquivo para a Zebra</h3><ol class="pat-passos">
    <li>Coloque o rolo da cor certa: azul ou amarelo para o arquivo comum, vermelho para o de comodato. O tamanho do rolo deve ser o do lote.</li>
    <li><b>Windows:</b> no Zebra Setup Utilities, escolha a impressora, Abrir comunicação com a impressora e Enviar arquivo. Ou, com a impressora compartilhada: <code>copy /b arquivo.zpl \\\\computador\\zebra</code>.</li>
    <li><b>macOS ou Linux:</b> <code>lp -d zebra -o raw arquivo.zpl</code>.</li>
    <li><b>Pela rede:</b> a Zebra com placa de rede recebe o arquivo na porta 9100 (por exemplo, <code>nc IP-da-zebra 9100 &lt; arquivo.zpl</code>).</li>
    <li>Para enviar direto do SOMA, instale o Zebra Browser Print no computador ligado à impressora.</li></ol>
    <div class="acts"><button class="btn solid" onclick="fechaModal()">Fechar</button></div>`);
}

/* ============================================================
   BUSCA GLOBAL
   ============================================================ */
registrarBusca({ fonte:'patrimonio', rotulo:'Patrimônio', buscar: termo => {
  const q = norm(termo);
  return pat.itens.filter(i => [i.codigo, i.descricao, i.local].some(x => norm(x).includes(q))).slice(0, 8)
    .map(i => ({ titulo:`${i.codigo ? i.codigo + ' ' : ''}${i.descricao}`, sub:`${PAT_TIPO[i.tipo]}, ${i.local || 'sem local'}`, href:patHref(i), peso:10 }));
} });
