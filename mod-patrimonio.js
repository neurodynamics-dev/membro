/* ============================================================
   MÓDULO · PATRIMÔNIO (2.34.0)
   Bens da equipe (ID azul), bens pessoais (amarelo) e bens de outras
   organizações sob guarda da equipe (vermelho). O banco decide o que
   cada pessoa lê e grava: este módulo só chama as RPCs patrimonio_*
   (db/2.33.0_patrimonio_etiquetas_e_conjuntos.sql e
   db/2.34.0_patrimonio_ids_historico_campanhas.sql).

   O bem é o registro (PAT-0042). O ID é a etiqueta com código
   (K394TW-9): pode ser trocado, e um bem de várias peças leva um ID em
   cada uma. O cadastro pergunta o tipo antes de tudo, porque o tipo
   decide o resto: que campos pedir, quem aprova e a cor do ID. O ID se
   agrega pelo código escrito nele: azul e amarelo saem do mesmo arquivo
   de impressão, então o SOMA diz qual rolo pegar e confere o código
   digitado. Os arquivos para a Zebra saem de patrimonio-etiquetas.js,
   que só desce na tela de impressão de IDs.
   ============================================================ */

const pat = { itens:[], membros:[], gestor:false, eu:null, alertas:0, estoque:[], salas:[], locSel:{}, locTam:'pequena', locPontos:false,
  busca:'', tipo:'todos', situacao:'todos', form:null, campanhas:[], lotes:[], movs:[], conferencias:0, camp:null };

const PAT_TIPO = { equipe:'Bem da equipe', pessoal:'Bem pessoal', comodato:'Comodato' };
const PAT_COR = {
  equipe:   { nome:'azul',     rolo:'comum',    hex:'#10C0E0' },
  pessoal:  { nome:'amarelo',  rolo:'comum',    hex:'#FFD500' },
  comodato: { nome:'vermelho', rolo:'custodia', hex:'#FF2A1F' }
};
const PAT_ESTADO = { ativo:['Ativo','p-ok'], pendente:['Aguardando aprovação','p-warn'], manutencao:['Em manutenção','p-warn'], perdido:['Perdido','p-bad'],
  baixado:['Desfeito',''], recusado:['Recusado',''] };
const PAT_MOV = { pendente:['Aguardando aprovação','p-warn'], aprovada:['Em andamento','p-ok'], recusada:['Recusada','p-bad'],
  concluida:['Concluída',''], expirada:['Expirada','p-bad'], cancelada:['Cancelada',''] };
/* o pequeno depende do rolo escolhido neste navegador (PatEtiquetas.formatoPequena) */
const PAT_TAMANHO = { grande:'10 × 6 cm',
  get pequena(){ let f = null; try { f = localStorage.getItem('nd.patrimonio.pequena'); } catch {} return f === '25x15' ? '2,5 × 1,5 cm' : '4 × 2,65 cm'; } };
/* o grande da vermelha (custódia) também depende do rolo deste navegador (PatEtiquetas.formatoCustodia) */
function patTam(tipo, t){
  if (t !== 'grande' || tipo !== 'custodia') return PAT_TAMANHO[t];
  let f = null; try { f = localStorage.getItem('nd.patrimonio.custodia'); } catch {}
  return f === '100x60' ? '10 × 6 cm' : f === '60x40' ? '6 × 4 cm' : '5,5 × 3,8 cm';
}
const PAT_CONSULTA = 'https://patrimonio.neurodynamics.dev';

/* As respostas das RPCs, em texto para quem usa. */
const PAT_MSG = {
  sem_foto:'Anexe uma foto do item.', sem_danos:'Informe se o item apresenta danos.',
  sem_proprietario:'Informe de quem é o bem pessoal.', comodato_incompleto:'Informe a organização proprietária, o número patrimonial e as instruções de guarda.',
  responsavel_duplo:'Escolha um responsável membro ou um externo, não os dois.', responsavel_invalido:'Responsável inválido.',
  principal_invalido:'O item principal não pode receber acessórios.', conjunto_tipos:'Um conjunto reúne bens do mesmo tipo.',
  principal_e_acessorio:'Este item já acompanha outro e não pode ser o principal.', acessorio_tem_conjunto:'Este item já tem acessórios e não pode acompanhar outro.',
  acessorio_em_outro_conjunto:'Este item já acompanha outro conjunto.', em_movimentacao:'O conjunto está em movimentação.',
  etiqueta_invalido:'Código de ID inválido.', etiqueta_invalida:'Código de ID inválido.',
  etiqueta_nao_encontrado:'Este código não foi gerado pelo SOMA.', etiqueta_inexistente:'Este código não foi gerado pelo SOMA.',
  etiqueta_em_uso:'Este ID já está em outro bem.', etiqueta_cor_errada:'A cor do ID não corresponde ao tipo do bem.',
  ja_tem_etiqueta:'O bem já tem ID.', sem_etiqueta:'O bem não tem ID.', sem_parte:'Diga em que parte do bem vai este ID.',
  id_de_outro_bem:'Este ID não é deste bem.', varios_ids:'O bem tem mais de um ID: escolha qual trocar.', sem_forma:'Escolha a forma do desfazimento.',
  desfeito:'O bem foi desfeito: só recebe comentários.', data_futura:'A data não pode ser futura.', validade_invalida:'A validade vem depois da calibração.',
  sem_texto:'Escreva o registro.', nao_aprovada:'O manifesto sai depois que a movimentação é aprovada.', ja_saiu:'A saída já foi registrada.',
  sem_saida:'Registre a saída antes do retorno.', sem_itens:'Escolha ao menos um bem.', item_ou_membro_invalido:'Confira os bens e as pessoas designadas.',
  fora_da_campanha:'Este bem não está nesta campanha.', sem_situacao:'Informe onde o bem está.', sem_conservacao:'Informe o estado de conservação.',
  sem_local:'Informe onde o bem foi encontrado.', sem_comentario:'Descreva o problema no comentário.',
  fora_de_aprovacao:'Este pedido já foi decidido.', proprio_cadastro:'O próprio cadastro é aprovado por outra pessoa da coordenação.',
  sem_motivo:'Informe o motivo.', pessoal:'Bem pessoal não passa por movimentação: o dono altera o local.',
  acessorio:'O acessório segue o bem principal.', ja_em_movimentacao:'O conjunto já tem uma movimentação em curso.',
  prazo_invalido:'O novo prazo deve ser posterior ao atual e de no máximo seis meses depois dele.', ja_solicitada:'Já há uma prorrogação aguardando aprovação.',
  fora_do_prazo:'A movimentação não está em andamento.', campanha_encerrada:'A campanha está encerrada.', item_alterado:'Os itens mudaram. Abra a lista de novo.',
  limite:'Muitos relatos recentes. Tente mais tarde.', etiqueta_estoque:'Este ID ainda não foi agregado a um bem.',
  etiqueta_comprometida:'Este ID foi dado como comprometido.', etiqueta_substituida:'Este ID foi trocado por outro.', etiqueta_retirada:'Este ID foi retirado do bem.',
  etiqueta_reservada:'O bem deste ID aguarda aprovação.'
};
const patErro = (data, error, padrao) => error ? new Error(`${padrao}: ${error.message}`)
  : new Error(PAT_MSG[data?.status] || (typeof motivoRPC === 'function' ? motivoRPC(data, null, padrao) : `${padrao} (${data?.status}).`));
async function patRpc(nome, args, padrao){
  const { data, error } = await sb.rpc(nome, args || {});
  if (error || data?.status !== 'ok') throw patErro(data, error, padrao || 'Não foi possível concluir');
  return data;
}

/* ---------------- o código do ID ----------------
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
const patHref = i => `#/patrimonio/${i.registro || i.id}`;
const patPodeEditar = i => pat.gestor || (i.tipo === 'pessoal' && (i.criado_por === pat.eu || i.responsavel_registro === pat.eu)) || (i.estado === 'pendente' && i.criado_por === pat.eu);
/* a movimentação aprovada que ainda não saiu aguarda a saída */
const patPillMov = m => m.estado === 'aprovada' && !m.saida_em ? patPill({ x:['Aprovada, aguarda a saída', 'p-ok'] }, 'x') : patPill(PAT_MOV, m.estado);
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
  pat.itens = d.itens || []; pat.membros = d.membros || []; pat.gestor = !!d.gestor; pat.eu = d.eu; pat.alertas = d.alertas || 0; pat.conferencias = d.conferencias || 0;
  await patCarregarLocais();
}
/* os locais de guarda (2.40.0); sem a migração, fica sem sugestões */
async function patCarregarLocais(){
  try { const { data } = await sb.rpc('patrimonio_locais_listar'); pat.salas = data?.status === 'ok' ? data.salas || [] : []; }
  catch { pat.salas = []; }
}
const patLocaisTodos = () => pat.salas.flatMap(s => (s.locais || []).map(l => ({ ...l, sala:s.nome })));
/* "A21, caixa azul" -> o local A21 */
const patLocalDe = txt => { const m = /^\s*([A-Za-z]\d{2,3})(?![0-9A-Za-z])/.exec(txt || ''); return m ? patLocaisTodos().find(l => l.codigo === m[1].toUpperCase()) : null; };
const patLocalTxt = txt => { const l = patLocalDe(txt); return l ? `${txt} (${l.descricao}, ${l.sala})` : (txt || ''); };
const patLocaisLista = () => pat.salas.length ? `<datalist id="pat-locais">${patLocaisTodos().map(l => `<option value="${esc(l.codigo)}">${esc(`${l.descricao}, ${l.sala}`)}</option>`).join('')}</datalist>` : '';
const patLocalCampo = (id, valor, ph) => `<input id="${id}" value="${esc(valor || '')}" placeholder="${esc(ph)}" ${pat.salas.length ? 'list="pat-locais"' : ''}>${patLocaisLista()}`;
const patSecoes = atual => navNivel1([
  ['', 'Inventário', '#/patrimonio'],
  ['movimentacoes', 'Movimentações', '#/patrimonio/movimentacoes'],
  ['inventario', 'Campanhas', '#/patrimonio/inventario', pat.conferencias ? ` (${pat.conferencias})` : ''],
  ...(pat.gestor ? [
    ['aprovacoes', 'Aprovações', '#/patrimonio/aprovacoes', (n => n ? ` (${n})` : '')(pat.itens.filter(i => i.estado === 'pendente').length)],
    ['alertas', 'Relatos', '#/patrimonio/alertas', pat.alertas ? ` (${pat.alertas})` : ''],
    ['etiquetas', 'Impressão de IDs', '#/patrimonio/etiquetas']] : []),
  ['locais', 'Locais', '#/patrimonio/locais']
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
  if (sub === 'inventario') return sub2 === 'nova' && pat.gestor ? patCampanhaNova() : patCampanhas();
  if (sub === 'locais') return patLocais();
  if (['aprovacoes', 'alertas', 'etiquetas'].includes(sub) && !pat.gestor){
    $('#main').innerHTML = patTopo('Patrimônio', '') + estado.vazio({ texto:'Sem permissão para esta seção.' }); return;
  }
  if (sub === 'aprovacoes') return patAprovacoes();
  if (sub === 'alertas') return patAlertas();
  if (sub === 'etiquetas') return patEtiquetas();
  const cod = patCodigoNaRota(sub) ? (patCodigoNormalizar(sub) || sub.toUpperCase()) : null;
  const reg = /^PAT-\d+$/i.test(sub) ? sub.toUpperCase() : null;
  const item = pat.itens.find(x => x.id === sub || (reg && x.registro === reg) || (cod && (x.codigo === cod || (x.ids || []).some(e => e.codigo === cod))));
  if (!item){
    $('#main').innerHTML = patTopo('Bem não encontrado', '', { voltar:['Inventário', '#/patrimonio'] }) +
      estado.vazio({ texto: cod ? `Nenhum bem com o ID ${cod}.` : reg ? `Nenhum bem com o registro ${reg}.` : 'Nenhum bem com este endereço.' });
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
    && (!qs || [i.descricao, i.registro, ...(i.ids || []).map(x => x.codigo), i.local, patResp(i), i.organizacao_proprietaria, i.numero_patrimonio].some(x => norm(x).includes(qs)));
  const itens = pat.itens.filter(i => i.estado !== 'baixado' || pat.situacao === 'baixado').filter(filtro);
  const pend = pat.itens.filter(i => i.estado === 'pendente').length;
  const seg = (k, ops) => `<div class="seg" role="group" aria-label="${k === 'tipo' ? 'Tipo de bem' : 'Situação'}">${ops.map(([v, l]) =>
    `<button class="${pat[k] === v ? 'on' : ''}" aria-pressed="${pat[k] === v}" onclick="pat.${k}='${v}';patLista()">${l}</button>`).join('')}</div>`;
  $('#main').innerHTML = patTopo('Inventário', '', { acoes:`<a class="btn solid" href="#/patrimonio/novo">${ic('plus')} Adicionar bem</a>` }) +
    ferramentas({ busca:{ id:'pat-busca', rotulo:'Buscar no inventário', exemplo:'Descrição, registro, ID, local ou responsável', valor:pat.busca,
        oninput:'pat.busca=this.value;patListaCorpo()' },
      filtros: seg('tipo', [['todos', 'Todos'], ['equipe', 'Equipe'], ['pessoal', 'Pessoais'], ['comodato', 'Comodato']]) +
        seg('situacao', [['todos', 'Todas'], ['ativo', 'Ativos'], ['pendente', 'Aguardando'], ['manutencao', 'Em manutenção'], ['perdido', 'Perdidos'], ['sem_etiqueta', 'Sem ID'], ['baixado', 'Desfeitos']]),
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
    ? estado.vazio({ texto:'Nenhum bem encontrado.' })
    : estado.vazio({ texto:'O inventário está vazio.', acao:'<a class="btn ghost" href="#/patrimonio/novo">Adicionar bem</a>' });
  /* o acessório aparece logo abaixo do principal, recuado */
  const ids = new Set(itens.map(i => i.id)), ordem = [];
  itens.filter(i => !i.principal_id || !ids.has(i.principal_id)).forEach(i => {
    ordem.push(i); itens.filter(a => a.principal_id === i.id).forEach(a => ordem.push(a)); });
  return `<div class="pat-lista">${ordem.map(i => `<a class="pat-linha${i.principal_id && ids.has(i.principal_id) ? ' acessorio' : ''}" href="${patHref(i)}">
    ${patCorTag(i.tipo)}<span class="pat-codigo">${esc(i.registro || '')}</span>
    <span class="pat-resumo"><b>${esc(i.descricao)}</b><small>${esc([i.codigo ? `ID ${i.codigo}${(i.ids || []).length > 1 ? ` e mais ${i.ids.length - 1}` : ''}` : 'Sem ID', PAT_TIPO[i.tipo],
      i.movimentacao?.saida_em ? `Em movimentação: ${i.movimentacao.local_destino}` : (i.local || 'Sem local'),
      patResp(i) || 'Sem responsável', i.principal && !ids.has(i.principal_id) ? `Acompanha ${i.principal.descricao}` : '',
      i.acessorios?.length ? `${i.acessorios.length} ${i.acessorios.length === 1 ? 'acessório' : 'acessórios'}` : ''].filter(Boolean).join(', '))}</small></span>
    ${i.alertas ? `<span class="pill p-warn">Relato</span>` : ''}${patStatus(i.estado)}${ic('chevron')}</a>`).join('')}</div>`;
}

/* ============================================================
   CADASTRO E EDIÇÃO
   Etapas: tipo, identificação, pessoas, ID. A edição usa as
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
    : [['tipo', 'Tipo de bem'], ['item', 'Identificação'], ['pessoas', f.tipo === 'pessoal' ? 'Proprietário' : 'Responsáveis'], ['etiqueta', 'ID']];
}
function patForm(){
  const f = pat.form, passos = patPassos(f), ix = passos.findIndex(([k]) => k === f.etapa), ultimo = ix === passos.length - 1;
  const corpo = f.etapa === 'tipo' ? patFormTipo(f) : f.etapa === 'item' ? patFormItem(f) : f.etapa === 'pessoas' ? patFormPessoas(f) : patFormEtiqueta(f);
  const item = f.editar && pat.itens.find(x => x.id === f.editar);
  $('#main').innerHTML = cabecalho({ espaco:'Patrimônio', titulo: f.editar ? `Editar ${item?.descricao || 'bem'}` : 'Adicionar bem',
      voltar: f.editar ? [item?.descricao || 'Item', item ? patHref(item) : '#/patrimonio'] : ['Inventário', '#/patrimonio'] }) +
    layoutFluxo({ passos: etapas(passos, f.etapa), corpo:`<div class="pat-form">${corpo}</div>`,
      salvo: f.tipo && !f.editar ? `<span class="salvo">${f.tipo === 'equipe' && !pat.gestor ? 'Entra no inventário após aprovação da coordenação.' : 'Entra no inventário ao registrar.'}</span>` : '',
      acoes: (ix > 0 ? `<button class="btn ghost" onclick="patVoltarEtapa()">Voltar</button>` : `<a class="btn ghost" href="${f.editar && item ? patHref(item) : '#/patrimonio'}">Cancelar</a>`) +
        (f.etapa === 'tipo' ? '' : ultimo ? `<button class="btn solid" id="pat-salvar" onclick="patSalvar()">${f.editar ? 'Salvar alterações' : 'Registrar bem'}</button>`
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
  return `<section class="card"><h3>Qual é o tipo do bem? ${dica('O tipo define os campos do cadastro, quem aprova e a cor do ID. Bem da equipe precisa de aprovação do NRO_COORD_OFFICE, a não ser quando quem cadastra é da coordenação; bem pessoal e bem em comodato entram no inventário ao registrar.')}</h3>
    <div class="pat-tipos">
      ${op('equipe', 'Bem da equipe', 'Adquirido pela NeuroDynamics ou para ela. ID azul.')}
      ${op('pessoal', 'Bem pessoal', 'De um membro, de um ex-membro ou de alguém de fora, guardado na equipe. ID amarelo.')}
      ${op('comodato', 'Bem em comodato', 'De outra organização, sob guarda da NeuroDynamics. ID vermelho.')}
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
    ${f.editar && pat.itens.find(i => i.id === f.editar)?.principal_id ? '' : !f.editar ? `<div class="fld full"><label for="pat-principal">Acompanha outro item? ${dica('Acessórios (cabos, ponteiras, fontes) são bens com registro e ID próprios que acompanham o principal: ficam no mesmo local e se movimentam juntos. Um bem de várias peças sem registro próprio é um bem só, com um ID em cada peça.')}</label>
      <select id="pat-principal" onchange="patLerEtapa(pat.form);patForm()"><option value="">Não, é um bem independente</option>${principais.map(i =>
        `<option value="${i.id}" ${f.principal_id === i.id ? 'selected' : ''}>${esc((i.codigo ? i.codigo + ' ' : '') + i.descricao)}</option>`).join('')}</select></div>` : ''}
    ${principal ? `<div class="fld full"><span class="lbl">Localização</span><p class="small">${esc(principal.local || 'Sem local')}, com ${esc(principal.descricao)}.</p></div>`
      : `<div class="fld"><label for="pat-local">Localização</label>${patLocalCampo('pat-local', f.local, 'Ex.: A21, ou sala, armário, bancada')}</div>`}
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

/* 4. o ID: qual rolo pegar e o código escrito nele */
function patEtiquetaInstrucao(tipo){
  const c = PAT_COR[tipo];
  return `<div class="pat-rolo" style="--c:${c.hex}"><span class="pat-rolo-amostra" aria-hidden="true"></span><div>
    <b>Pegue um ID ${c.nome}.</b>
    <small>${tipo === 'comodato' ? 'O vermelho traz "Objeto sob guarda da NeuroDynamics".' : `Azul para bem da equipe, amarelo para bem pessoal: o código dos dois segue o mesmo padrão, e o SOMA confere só se é do rolo comum.`}
      Use o grande (${patTam(tipo === 'comodato' ? 'custodia' : 'comum', 'grande')}) ou, em objeto pequeno, o pequeno (${PAT_TAMANHO.pequena}).</small></div></div>`;
}
function patFormEtiqueta(f){
  return `<section class="card"><h3>ID</h3>${patEtiquetaInstrucao(f.tipo)}
    <div class="form-grid">
      <div class="fld full"><label for="pat-etq">Código escrito no ID ${dica('Uma letra, três números, duas letras, o hífen e o dígito. Ex.: K394TW-9. As letras B, D, G, I, L, O, Q, S, U, V e Z e os números 0, 1, 5 e 8 não são usados.')}</label>
        <input id="pat-etq" class="pat-etq-input" value="${esc(f.etiqueta_codigo || '')}" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" ${f.vincular_depois ? 'disabled' : ''}>
        <p class="pat-etq-st" id="pat-etq-st" aria-live="polite"></p></div>
      <div class="fld full"><label class="pat-check"><input id="pat-etq-depois" type="checkbox" ${f.vincular_depois ? 'checked' : ''} onchange="patLerEtapa(pat.form);patForm()"> Agregar o ID depois ${dica('O bem fica registrado sem ID e aparece em Sem ID, no inventário, até alguém agregar um. Um bem de várias peças recebe os outros IDs depois, na página dele.')}</label></div>
    </div></section>`;
}
/* O campo de código: formata enquanto digita, confere o dígito aqui e,
   com o dígito certo, pergunta ao banco se o ID existe, está livre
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
    if (s === 'ok') return mostra('ok', `ID ${cod} livre${data.tamanho ? `, ${patTam(tipo === 'comodato' ? 'custodia' : 'comum', data.tamanho)}` : ''}.`);
    if (s === 'cor_errada') return mostra('err', tipo === 'comodato' ? 'Este código é de ID azul ou amarelo. Pegue um vermelho.' : 'Este código é de ID vermelho. Pegue um do rolo comum.');
    if (s === 'em_uso') return mostra('err', 'Este ID já está em outro bem.');
    if (s === 'nao_encontrado') return mostra('err', 'O dígito confere, mas este código não foi gerado pelo SOMA. Confira o ID.');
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
    if (!f.descricao || f.descricao.length < 3) return 'Informe a descrição do bem.';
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
    if (!patCodigoNormalizar(f.etiqueta_codigo)) return 'Digite o código do ID ou marque Agregar o ID depois.';
    if ($('#pat-etq')?.dataset.ok !== '1') return 'Confira o código do ID.';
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
    const d = await patRpc('patrimonio_item_salvar', { p }, 'Não foi possível registrar o bem');
    if (f.foto_previa) URL.revokeObjectURL(f.foto_previa);
    pat.form = null;
    toast(d.aprovacao ? 'Cadastro enviado para aprovação da coordenação.' : d.direto ? 'Bem registrado no inventário.' : 'Bem registrado.');
    location.hash = `#/patrimonio/${d.id}`;
  } catch (e){ falha(e, 'Não foi possível salvar'); if (bt) bt.disabled = false; }
}

/* ============================================================
   O BEM
   ============================================================ */
function patItem(i){
  const eu = pat.eu, gestor = pat.gestor;
  const podeEditar = patPodeEditar(i);
  const vivo = !['recusado', 'baixado'].includes(i.estado);
  const cuidaEstado = gestor || (i.tipo === 'pessoal' && podeEditar);
  const mov = i.movimentacao, fora = mov?.estado === 'aprovada' && mov.saida_em;
  const resp = patResp(i);
  const tel = i.responsavel_telefone || pat.membros.find(m => Number(m.registro) === Number(i.responsavel_registro))?.telefone;
  const mail = i.responsavel_email || pat.membros.find(m => Number(m.registro) === Number(i.responsavel_registro))?.email_nro;
  const contato = [mail ? `<a href="mailto:${esc(mail)}">${ic('mail')} ${esc(mail)}</a>` : '',
    tel ? `<a href="${esc(patWhats(tel))}" target="_blank" rel="noopener">${ic('chat')} WhatsApp</a>` : ''].filter(Boolean).join('');
  const dados = spec([
    ['Registro', `<span class="pat-codigo">${esc(i.registro || '')}</span>`],
    ['Tipo', esc(PAT_TIPO[i.tipo])],
    ['Localização', esc(fora ? `${mov.local_destino} (em movimentação; origem: ${patLocalTxt(i.local) || 'sem local'})` : patLocalTxt(i.local))],
    [i.tipo === 'pessoal' ? 'Proprietário' : 'Responsável', esc(resp || 'Sem responsável definido')],
    ['Especialista (SME)', esc(i.sme_nome || i.sme_externo || '')],
    i.tipo === 'equipe' ? ['Origem do recurso', esc(i.origem || '')] : null,
    ['Danos', i.danos ? esc(i.danos_descricao || 'Sim') : 'Não'],
    i.calibracao_validade ? ['Calibração válida até', `${patData(i.calibracao_validade)}${i.calibracao_validade < hojeISO() ? ' <span class="pill p-bad">Vencida</span>' : ''}`] : null,
    i.tipo === 'comodato' ? ['Organização proprietária', esc(i.organizacao_proprietaria)] : null,
    i.tipo === 'comodato' ? ['Número patrimonial', esc(i.numero_patrimonio)] : null,
    i.tipo === 'comodato' ? ['Devolução', i.retorno_em ? patData(i.retorno_em) : 'Prazo indeterminado'] : null,
    i.estado === 'baixado' ? ['Desfazimento', esc(`${PAT_FORMA[i.desfazimento_forma] || ''}, ${patData(i.desfeito_em)}: ${i.desfazimento_motivo || ''}`)] : null,
    ['Registrado por', esc(`${i.criado_por_nome || patNome(i.criado_por) || ''}, ${patData(i.criado_em)}`)],
    i.observacoes ? ['Observações', esc(i.observacoes)] : null
  ]);
  const conjunto = i.principal
    ? `<p class="small">Acompanha <a href="#/patrimonio/${esc(i.principal.registro || i.principal_id)}">${esc(`${i.principal.registro || ''} ${i.principal.descricao}`.trim())}</a>: fica no mesmo local e se movimenta com ele.</p>
       ${podeEditar && vivo ? `<button class="btn ghost mini" onclick="patDesrelacionar('${i.id}')">Separar do conjunto</button>` : ''}`
    : `${(i.acessorios || []).length ? `<div class="pat-lista">${i.acessorios.map(a => `<a class="pat-linha" href="#/patrimonio/${esc(a.registro || a.id)}">
         <span class="pat-codigo">${esc(a.registro || '')}</span><span class="pat-resumo"><b>${esc(a.descricao)}</b><small>${esc(a.codigo ? `ID ${a.codigo}` : 'Sem ID')}</small></span>${patStatus(a.estado)}${ic('chevron')}</a>`).join('')}</div>`
       : '<p class="small muted">Nenhum acessório.</p>'}
       ${vivo ? `<div class="pat-botoes"><a class="btn ghost mini" href="#/patrimonio/novo?principal=${i.id}">${ic('plus')} Cadastrar acessório</a>
         ${podeEditar ? `<button class="btn ghost mini" onclick="patModalRelacionar('${i.id}')">${ic('link')} Agregar bem existente</button>` : ''}</div>` : ''}`;
  const movCard = mov ? `<section class="card"><h3>Movimentação ${mov.numero ? `nº ${mov.numero} ` : ''}${patPillMov(mov)}</h3>${spec([
      ['Destino', esc(mov.local_destino)], ['Responsável pela movimentação', esc(mov.responsavel || '')], ['Retorno até', patData(mov.prazo_ate)],
      mov.saida_em ? ['Saída', esc(fmtDT(mov.saida_em))] : null])}
      <div class="pat-botoes">${mov.manifesto ? `<button class="btn ghost mini" onclick="patManifesto('${mov.id}')">${ic('doc')} Manifesto</button>` : ''}
      <a class="btn ghost mini" href="#/patrimonio/movimentacoes?mov=${mov.id}">Abrir em Movimentações</a></div></section>` : '';
  const podeMover = i.estado === 'ativo' && i.tipo !== 'pessoal' && !i.principal_id && !mov;
  const ids = i.ids || [];
  const principal = !ids.length && vivo && podeEditar ? `<button class="btn solid" onclick="patModalAgregar('${i.id}')">${ic('etiqueta')} Agregar ID</button>`
    : gestor && i.estado === 'pendente' && i.criado_por !== eu ? `<button class="btn solid" onclick="patModalDecidir('${i.id}',true)">Aprovar cadastro</button>`
    : podeMover ? `<button class="btn solid" onclick="patModalMovimentar('${i.id}')">${ic('refazer')} Solicitar movimentação</button>` : '';
  const acoesLado = [
    podeEditar && vivo ? `<a class="btn ghost mini" href="${patHref(i)}/editar">${ic('pencil')} Editar dados</a>` : '',
    podeEditar && vivo && i.tipo !== 'pessoal' ? `<button class="btn ghost mini" onclick="patModalResponsavel('${i.id}')">${ic('users')} Atribuir responsável</button>` : '',
    gestor && vivo && i.tipo === 'pessoal' && !i.principal_id && i.estado !== 'pendente' ? `<button class="btn ghost mini" onclick="patModalIncorporar('${i.id}')">Incorporar à equipe</button>` : '',
    gestor && i.estado === 'pendente' && i.criado_por !== eu ? `<button class="btn ghost mini" onclick="patModalDecidir('${i.id}',false)">Recusar cadastro</button>` : '',
    cuidaEstado && i.estado === 'ativo' ? `<button class="btn ghost mini" onclick="patModalEstado('${i.id}','manutencao')">Inativar para manutenção</button>` : '',
    cuidaEstado && i.estado === 'manutencao' ? `<button class="btn ghost mini" onclick="patModalEstado('${i.id}','ativo')">De volta à operação</button>` : '',
    cuidaEstado && ['ativo', 'manutencao'].includes(i.estado) ? `<button class="btn ghost mini" onclick="patModalEstado('${i.id}','perdido')">Dar como perdido</button>` : '',
    cuidaEstado && i.estado === 'perdido' ? `<button class="btn ghost mini" onclick="patModalEstado('${i.id}','ativo')">Registrar que foi encontrado</button>` : '',
    cuidaEstado && ['ativo', 'manutencao', 'perdido'].includes(i.estado) ? `<button class="btn ghost mini" onclick="patModalEstado('${i.id}','baixado')">${ic('arquivar')} Desfazimento</button>` : ''
  ].filter(Boolean).join('');
  const linhaId = x => `<li><span class="pat-codigo">${esc(x.codigo)}</span><span class="pat-id-parte">${esc(x.parte || (ids.length > 1 ? 'Parte não informada' : 'Bem inteiro'))}${x.estado === 'reservada' ? ', reservado' : ''}</span>
      ${podeEditar && vivo ? `<span class="pat-id-acoes"><button class="btn ghost mini" title="Nome da parte" aria-label="Nome da parte de ${esc(x.codigo)}" onclick="patModalParte('${i.id}','${x.codigo}')">${ic('pencil')}</button>
        <button class="btn ghost mini" onclick="patModalSubstituir('${i.id}','${x.codigo}')">Trocar</button>
        <button class="btn ghost mini" onclick="patModalRetirar('${i.id}','${x.codigo}')">Retirar</button></span>` : ''}</li>`;
  $('#main').innerHTML = cabecalho({ espaco:'Patrimônio', titulo:i.descricao, voltar:['Inventário', '#/patrimonio'], codigo:i.registro || '',
      meta:[patStatus(i.estado), `<span class="pill">${patCorTag(i.tipo)} ${esc(PAT_TIPO[i.tipo])}</span>`, i.alertas && gestor ? `<a class="pill p-warn" href="#/patrimonio/alertas">Relato aberto</a>` : ''],
      acoes:[`<button class="btn ghost" onclick="patPdf('${i.id}')">${ic('down')} PDF</button>`, principal] }) +
    (i.estado === 'perdido' ? `<p class="aviso-box err">Bem dado como perdido. A consulta pública pede a quem o encontrar que avise a equipe.</p>` : '') +
    (i.estado === 'manutencao' ? `<p class="aviso-box warn">Bem inativo, aguardando manutenção. Registre a manutenção no histórico para devolvê-lo à operação.</p>` : '') +
    (i.estado === 'baixado' ? `<p class="aviso-box info">Bem desfeito (${esc(PAT_FORMA[i.desfazimento_forma] || '')}). Os IDs dele levam à consulta pública, que informa o desfazimento.</p>` : '') +
    (i.estado === 'pendente' ? `<p class="aviso-box info">Cadastro aguardando aprovação do NRO_COORD_OFFICE.${i.codigo ? ` O ID ${esc(i.codigo)} está reservado para ele.` : ''}</p>` : '') +
    layoutObjeto(
      `<section class="card"><h3>Dados do bem</h3>${i.foto_path ? `<figure class="pat-foto"><img src="${esc(patFoto(i.foto_path))}" alt="Foto de ${esc(i.descricao)}"></figure>` : ''}${dados}
        ${i.tipo === 'comodato' && i.instrucoes_guarda ? `<div class="aviso-box warn"><b>Instruções de guarda.</b> ${esc(i.instrucoes_guarda)}</div>` : ''}</section>
       <section class="card"><h3>Conjunto ${dica('Acessórios são outros bens, com registro e ID próprios, que acompanham o principal: ficam no mesmo local e se movimentam juntos. Um bem de várias peças, sem acessórios, leva um ID em cada peça: veja IDs, ao lado.')}</h3>${conjunto}</section>
       ${movCard}
       <section class="card"><h3>Histórico ${dica('Tudo o que aconteceu com o bem. A consulta pública mostra os registros públicos; relatos e comentários marcados como internos ficam só no SOMA.')}</h3>
         ${i.estado !== 'recusado' ? `<div class="pat-comentar"><textarea id="pat-coment" aria-label="Comentário" rows="2" placeholder="Escreva um comentário sobre o bem"></textarea>
           <div class="pat-comentar-pe"><label class="pat-check"><input id="pat-coment-pub" type="checkbox" checked> Mostrar na consulta pública</label>
           <button class="btn ghost mini" onclick="patComentar('${i.id}')">Comentar</button></div></div>` : ''}
         ${vivo && i.estado !== 'pendente' ? `<div class="pat-botoes"><button class="btn ghost mini" onclick="patModalRegistro('${i.id}','dano')">Registrar dano</button>
           ${patPodeEditar(i) || Number(i.responsavel_registro) === Number(eu) ? `<button class="btn ghost mini" onclick="patModalRegistro('${i.id}','manutencao')">Registrar manutenção</button>
           <button class="btn ghost mini" onclick="patModalRegistro('${i.id}','calibracao')">Registrar calibração</button>` : ''}</div>` : ''}
         <div id="pat-historico">${estado.carregando()}</div></section>`,
      `<section class="card"><h3>${ids.length > 1 ? `IDs (${ids.length})` : 'ID'} ${dica('O ID é a etiqueta com código. O bem é o registro: o ID pode ser trocado, e um bem de várias peças leva um ID em cada uma, com o nome da parte.')}</h3>
        ${ids.length ? `<ul class="pat-ids">${ids.map(linhaId).join('')}</ul><p class="small muted">${ids.length === 1 ? 'ID' : 'IDs'} ${esc(PAT_COR[i.tipo].nome)}${ids.length === 1 ? '' : 's'}.</p>
          <a class="btn ghost mini" target="_blank" rel="noopener" href="${PAT_CONSULTA}/${esc(ids[0].codigo)}">${ic('externo')} Consulta pública</a>`
          : `<p class="small muted">Sem ID.</p>`}
        ${ids.length && podeEditar && vivo ? `<div class="pat-botoes"><button class="btn ghost mini" onclick="patModalAgregar('${i.id}')">${ic('plus')} Agregar ID</button></div>` : ''}</section>
       ${contato ? `<section class="card"><h3>Contato</h3><div class="pat-contato">${contato}</div></section>` : ''}
       ${acoesLado ? `<section class="card"><h3>Ações</h3><div class="pat-acoes">${acoesLado}</div></section>` : ''}`);
  patHistorico(i.id);
}
const PAT_EVENTO = { cadastro:'Cadastro', aprovacao:'Aprovação', id:'ID', etiqueta:'ID', conjunto:'Conjunto', movimentacao:'Movimentação', responsavel:'Responsável',
  posse:'Posse', local:'Local', edicao:'Edição', estado:'Situação', dano:'Dano', manutencao:'Manutenção', calibracao:'Calibração',
  inventario:'Inventário', relato:'Relato', comentario:'Comentário', desfazimento:'Desfazimento' };
const patTimeline = eventos => eventos.length ? `<ol class="pat-historico">${eventos.map(e => `<li class="ev-${esc(e.tipo)}"><time>${esc(fmtDT(e.em))}</time>
    <span><span class="pat-ev-tipo">${esc(PAT_EVENTO[e.tipo] || e.tipo)}${e.publico === false ? ' · só no SOMA' : ''}</span>${esc(e.texto)}${e.membro ? `<small>${esc(e.membro)}</small>` : ''}</span></li>`).join('')}</ol>`
  : '<p class="small muted">Nenhum registro.</p>';
async function patHistorico(id){
  const cx = () => $('#pat-historico');
  try {
    const d = await patRpc('patrimonio_item_historico', { p_item:id }, 'Histórico indisponível');
    if (!cx()) return;
    cx().innerHTML = patTimeline(d.eventos || []);
    const antigos = (d.ids || []).filter(e => !['ativa', 'reservada'].includes(e.estado));
    if (antigos.length) cx().insertAdjacentHTML('beforeend', `<p class="small muted">IDs que já foram deste bem: ${antigos.map(e => `${esc(e.codigo)} (${e.estado === 'retirada' ? 'retirado' : 'substituído'})`).join(', ')}.</p>`);
  } catch (e){ if (cx()) cx().innerHTML = estado.erro({ texto:e.message }); }
}
async function patComentar(id){
  const t = $('#pat-coment').value.trim(); if (t.length < 2) return toast('Escreva o comentário.', true);
  try { await patRpc('patrimonio_registrar', { p_item:id, p_tipo:'comentario', p:{ texto:t, publico:$('#pat-coment-pub').checked } }, 'Não foi possível comentar');
    $('#pat-coment').value = ''; toast('Comentário registrado.'); patHistorico(id); }
  catch (e){ falha(e, 'Não foi possível comentar'); }
}
function patModalRegistro(id, tipo){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const data = `<div class="fld"><label for="pat-r-data">Data</label><input id="pat-r-data" type="date" value="${hojeISO()}" max="${hojeISO()}"></div>`;
  const exec = `<div class="fld"><label for="pat-r-exec">Quem executou</label><input id="pat-r-exec" placeholder="Pessoa, oficina ou laboratório"></div>`;
  const corpo = tipo === 'dano' ? `<div class="fld"><label for="pat-r-desc">O que está danificado</label><textarea id="pat-r-desc" rows="3"></textarea></div>`
    : tipo === 'manutencao' ? `<div class="form-grid">${data}${exec}<div class="fld full"><label for="pat-r-desc">O que foi feito</label><textarea id="pat-r-desc" rows="3"></textarea></div>
        ${i.danos ? `<div class="fld full"><label class="pat-check"><input id="pat-r-reparou" type="checkbox"> Os danos registrados foram reparados</label></div>` : ''}
        ${i.estado === 'manutencao' ? `<div class="fld full"><label class="pat-check"><input id="pat-r-concluida" type="checkbox" checked> O bem volta à operação</label></div>` : ''}</div>`
    : `<div class="form-grid">${data}<div class="fld"><label for="pat-r-val">Válida até</label><input id="pat-r-val" type="date" min="${hojeISO()}"></div>${exec}
        <div class="fld"><label for="pat-r-cert">Certificado</label><input id="pat-r-cert" placeholder="Número do certificado"></div>
        <div class="fld full"><label for="pat-r-desc">Observações</label><textarea id="pat-r-desc" rows="2"></textarea></div></div>`;
  patModal({ dano:'Registrar dano', manutencao:'Registrar manutenção', calibracao:'Registrar calibração' }[tipo],
    `<p class="small muted">${esc(i.descricao)}. O registro entra no histórico do bem e na consulta pública.</p>${corpo}`, `patRegistrar('${id}','${tipo}')`, 'Registrar');
}
async function patRegistrar(id, tipo){
  const v = s => $(s)?.value?.trim() || '';
  const p = { descricao:v('#pat-r-desc'), data:v('#pat-r-data'), executor:v('#pat-r-exec'), validade:v('#pat-r-val'), certificado:v('#pat-r-cert'),
    reparou_danos:!!$('#pat-r-reparou')?.checked, concluida:$('#pat-r-concluida') ? $('#pat-r-concluida').checked : false };
  if (tipo !== 'calibracao' && !p.descricao) return toast('Descreva o registro.', true);
  const i = pat.itens.find(x => x.id === id);
  await patAcao(() => patRpc('patrimonio_registrar', { p_item:id, p_tipo:tipo, p }, 'Não foi possível registrar'), 'Registro incluído no histórico.', patRota(i));
}

/* ---------------- ações do item ---------------- */
const patModal = (titulo, corpo, acao, rotulo) => abreModal(`<h3>${titulo}</h3>${corpo}<div class="acts"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
  <button class="btn solid" id="pat-modal-ok" onclick="${acao}">${rotulo}</button></div>`, false, true);
async function patAcao(fn, ok, destino){
  const bt = $('#pat-modal-ok'); if (bt) bt.disabled = true;
  try { const d = await fn(); fechaModal(); if (ok) toast(typeof ok === 'function' ? ok(d) : ok); if (destino !== null) await pagePatrimonio(...[].concat(destino ?? '')); return d; }
  catch (e){ falha(e, 'Não foi possível concluir'); if (bt) bt.disabled = false; }
}
const patRota = i => [i.registro || i.id];
const patCampoId = (rotulo = 'Código escrito no ID') => `<div class="fld"><label for="pat-m-etq">${rotulo}</label>
    <input id="pat-m-etq" class="pat-etq-input" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9">
    <p class="pat-etq-st" id="pat-m-st" aria-live="polite"></p></div>`;

function patModalAgregar(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const tem = (i.ids || []).length;
  patModal(tem ? 'Agregar mais um ID' : 'Agregar ID', `${tem ? `<p class="small muted">Use um ID por peça de um bem de várias peças. Um acessório, com registro próprio, é outro bem: cadastre-o em Conjunto.</p>` : ''}
    ${patEtiquetaInstrucao(i.tipo)}${patCampoId()}
    <div class="fld"><label for="pat-m-parte">Parte do bem que leva este ID${tem ? '' : ' (opcional)'}</label><input id="pat-m-parte" maxlength="80" placeholder="Ex.: gabinete, monitor, fonte"></div>`,
    `patAgregar('${id}')`, 'Agregar');
  patEtiquetaCampo($('#pat-m-etq'), i.tipo, '#pat-m-st'); $('#pat-m-etq').focus();
}
async function patAgregar(id){
  const inp = $('#pat-m-etq'); if (inp.dataset.ok !== '1') return toast('Confira o código do ID.', true);
  const i = pat.itens.find(x => x.id === id), parte = $('#pat-m-parte').value.trim();
  if ((i.ids || []).length && !parte) return toast(PAT_MSG.sem_parte, true);
  await patAcao(() => patRpc('patrimonio_id_agregar', { p_item:id, p_codigo:patCodigoNormalizar(inp.value), p_parte:parte || null }, 'Não foi possível agregar'),
    x => `ID ${x.codigo} agregado.`, patRota(i));
}
function patModalParte(id, codigo){
  const i = pat.itens.find(x => x.id === id), x = (i?.ids || []).find(e => e.codigo === codigo); if (!x) return;
  patModal(`Parte do ID ${esc(codigo)}`, `<div class="fld"><label for="pat-m-parte">Parte do bem</label><input id="pat-m-parte" maxlength="80" value="${esc(x.parte || '')}" placeholder="Ex.: gabinete, monitor, fonte"></div>`,
    `patAcao(()=>patRpc('patrimonio_id_parte',{p_item:'${id}',p_codigo:'${codigo}',p_parte:$('#pat-m-parte').value},'Não foi possível salvar'),'Parte salva.',patRota(pat.itens.find(x=>x.id==='${id}')))`, 'Salvar');
}
function patModalSubstituir(id, codigo){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const ids = i.ids || [], antigo = codigo || (ids.length === 1 ? ids[0].codigo : '');
  patModal('Trocar ID', `${antigo ? `<p class="small muted">O ID ${esc(antigo)} deixa de valer: quem o consultar verá que foi trocado e qual é o novo. O novo fica na mesma parte.</p>`
      : `<div class="fld"><label for="pat-m-antigo">ID a trocar</label><select id="pat-m-antigo">${ids.map(x => `<option>${esc(x.codigo)}</option>`).join('')}</select></div>`}
    ${patEtiquetaInstrucao(i.tipo)}${patCampoId('Código do novo ID')}
    <div class="fld"><label for="pat-m-motivo">Motivo</label><input id="pat-m-motivo" placeholder="Ex.: etiqueta rasgada, QR ilegível, cor errada"></div>`, `patSubstituir('${id}','${antigo}')`, 'Trocar');
  patEtiquetaCampo($('#pat-m-etq'), i.tipo, '#pat-m-st');
}
async function patSubstituir(id, antigo){
  const inp = $('#pat-m-etq'); if (inp.dataset.ok !== '1') return toast('Confira o código do novo ID.', true);
  const i = pat.itens.find(x => x.id === id);
  await patAcao(() => patRpc('patrimonio_id_substituir', { p_item:id, p_antigo:antigo || $('#pat-m-antigo').value, p_codigo:patCodigoNormalizar(inp.value),
    p_motivo:$('#pat-m-motivo').value }, 'Não foi possível trocar'), x => `Novo ID ${x.codigo} agregado.`, location.hash.includes('alertas') ? 'alertas' : patRota(i));
}
function patModalRetirar(id, codigo){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  patModal(`Retirar o ID ${esc(codigo)}`, `<p class="small muted">O ID deixa de identificar ${esc(i.descricao)}. Para pôr outro no lugar, use Trocar.</p>
    <div class="fld"><label for="pat-m-motivo">Motivo</label><textarea id="pat-m-motivo" rows="2" placeholder="Ex.: a peça foi separada do bem"></textarea></div>`,
    `patAcao(()=>patRpc('patrimonio_id_retirar',{p_item:'${id}',p_codigo:'${codigo}',p_motivo:$('#pat-m-motivo').value},'Não foi possível retirar'),'ID retirado.',patRota(pat.itens.find(x=>x.id==='${id}')))`, 'Retirar');
}
function patModalDecidir(id, aprovar){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  if (!aprovar) return patModal('Recusar cadastro', `<p class="small muted">${esc(i.descricao)}</p><div class="fld"><label for="pat-m-motivo">Motivo</label>
    <textarea id="pat-m-motivo" rows="3"></textarea></div>`, `patDecidir('${id}',false)`, 'Recusar');
  if (i.codigo) return patDecidir(id, true);
  patModal('Aprovar cadastro', `<p class="small muted">${esc(i.descricao)} ainda não tem ID. Agregue agora ou aprove sem ID.</p>${patEtiquetaInstrucao(i.tipo)}${patCampoId()}`,
    `patDecidir('${id}',true)`, 'Aprovar');
  patEtiquetaCampo($('#pat-m-etq'), i.tipo, '#pat-m-st');
}
async function patDecidir(id, aprovar){
  const etq = $('#pat-m-etq'), motivo = $('#pat-m-motivo')?.value?.trim() || null;
  if (!aprovar && !motivo) return toast('Informe o motivo.', true);
  if (etq?.value && etq.dataset.ok !== '1') return toast('Confira o código do ID ou apague-o.', true);
  const volta = location.hash.includes('aprovacoes') ? 'aprovacoes' : '';
  await patAcao(() => patRpc('patrimonio_decidir', { p_id:id, p_aprovar:aprovar, p_motivo:motivo, p_etiqueta: etq?.value ? patCodigoNormalizar(etq.value) : null }, 'Não foi possível decidir'),
    d => aprovar ? (d.sem_etiqueta ? 'Cadastro aprovado, ainda sem ID.' : 'Cadastro aprovado.') : 'Cadastro recusado.', volta);
}
const PAT_FORMA = { descarte:'Descarte', doacao:'Doação', devolucao:'Devolução ao proprietário', venda:'Venda', outro:'Outro' };
function patModalEstado(id, estado){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  const t = { perdido:['Dar como perdido', 'O bem continua na consulta pública, que pede a quem o encontrar para avisar a equipe.', 'Motivo'],
    manutencao:['Inativar para manutenção', 'O bem fica inativo e não se movimenta até a manutenção ser registrada.', 'O que precisa de manutenção'],
    ativo: i.estado === 'perdido' ? ['Registrar que foi encontrado', '', 'Onde e como foi encontrado'] : ['De volta à operação', '', 'O que foi resolvido'],
    baixado:['Desfazimento', 'O bem sai do inventário. Os IDs dele continuam levando à consulta pública, que informa o desfazimento e o motivo.', 'Motivo'] }[estado];
  patModal(t[0], `<p class="small muted">${esc(i.descricao)}${t[1] ? `. ${t[1]}` : ''}</p>
    ${estado === 'baixado' ? `<div class="fld"><label for="pat-m-forma">Forma</label><select id="pat-m-forma"><option value="">Escolha</option>${Object.entries(PAT_FORMA)
      .map(([v, l]) => `<option value="${v}" ${i.tipo === 'comodato' && v === 'devolucao' ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}
    <div class="fld"><label for="pat-m-motivo">${t[2]}</label><textarea id="pat-m-motivo" rows="3"></textarea></div>`, `patEstado('${id}','${estado}')`, t[0]);
}
async function patEstado(id, estado){
  const motivo = $('#pat-m-motivo').value.trim(); if (!motivo) return toast('Informe o motivo.', true);
  const forma = $('#pat-m-forma')?.value || null; if (estado === 'baixado' && !forma) return toast(PAT_MSG.sem_forma, true);
  const i = pat.itens.find(x => x.id === id);
  await patAcao(() => patRpc('patrimonio_estado_definir', { p_item:id, p_estado:estado, p_motivo:motivo, p_forma:forma }, 'Não foi possível alterar'),
    { perdido:'Bem dado como perdido.', ativo:'Bem de volta à operação.', manutencao:'Bem inativo, aguardando manutenção.', baixado:'Desfazimento registrado.' }[estado], patRota(i));
}
function patModalIncorporar(id){
  const i = pat.itens.find(x => x.id === id); if (!i) return;
  patModal('Incorporar à equipe', `<p class="small muted">${esc(i.descricao)} deixa de ser bem pessoal de ${esc(patResp(i) || 'quem o registrou')} e passa a ser bem da equipe${(i.acessorios || []).length ? ', com os acessórios' : ''}.
    A transferência de posse entra no histórico e quem era dono recebe um e-mail.</p>
    <div class="fld"><label for="pat-m-motivo">Motivo</label><textarea id="pat-m-motivo" rows="2" placeholder="Ex.: doado pelo proprietário à equipe"></textarea></div>`,
    `patIncorporar('${id}')`, 'Incorporar');
}
async function patIncorporar(id){
  const i = pat.itens.find(x => x.id === id), motivo = $('#pat-m-motivo').value.trim(); if (!motivo) return toast('Informe o motivo.', true);
  const d = await patAcao(() => patRpc('patrimonio_incorporar', { p_item:id, p_motivo:motivo }, 'Não foi possível incorporar'), 'Bem incorporado à equipe.', patRota(i));
  /* o ID amarelo continua valendo, mas a cor diz "pessoal" */
  if (d?.trocar_ids?.length) abreModal(`<h3>Troque os IDs amarelos</h3><p class="small">O bem agora é da equipe: troque ${d.trocar_ids.length === 1 ? 'o ID amarelo' : 'os IDs amarelos'} por ${d.trocar_ids.length === 1 ? 'um azul' : 'azuis'}.</p>
    <ul class="pat-ids">${d.trocar_ids.map(x => `<li><span class="pat-codigo">${esc(x.codigo)}</span><span class="pat-id-parte">${esc(x.parte || '')}</span>
      <button class="btn ghost mini" onclick="fechaModal();patModalSubstituir('${x.item_id}','${x.codigo}')">Trocar</button></li>`).join('')}</ul>
    <div class="acts"><button class="btn solid" onclick="fechaModal()">Depois</button></div>`);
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
  if (!cand.length) return toast('Nenhum bem do mesmo tipo disponível para o conjunto.', true);
  patModal('Agregar bem existente', `<p class="small muted">O bem escolhido passa a acompanhar ${esc(i.descricao)} como acessório e vai para o mesmo local.</p>
    <div class="fld"><label for="pat-m-acc">Bem</label><select id="pat-m-acc">${cand.map(a => `<option value="${a.id}">${esc(`${a.registro || ''} ${a.descricao}${a.codigo ? ` (ID ${a.codigo})` : ''}`)}</option>`).join('')}</select></div>`,
    `patRelacionar('${id}')`, 'Agregar');
}
async function patRelacionar(id){
  const i = pat.itens.find(x => x.id === id);
  await patAcao(() => patRpc('patrimonio_relacionar', { p_principal:id, p_acessorio:$('#pat-m-acc').value }, 'Não foi possível agregar'), 'Acessório agregado ao conjunto.', patRota(i));
}
async function patDesrelacionar(id){
  const i = pat.itens.find(x => x.id === id);
  if (!await confirma(`Separar ${esc(i.descricao)} do conjunto? Ele deixa de acompanhar ${esc(i.principal?.descricao || 'o item principal')}.`, 'Separar')) return;
  try { await patRpc('patrimonio_desrelacionar', { p_acessorio:id }, 'Não foi possível separar'); toast('Bem separado do conjunto.'); await pagePatrimonio(...patRota(i)); }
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
    DocNRO.baixar(doc, doc.__nome);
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
        i.danos ? `Danos: ${i.danos_descricao || 'sim'}` : 'Sem danos', i.codigo ? `ID ${i.codigo}` : 'Sem ID'].filter(Boolean).join('. '))}.</p>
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
    : m.estado === 'aprovada' ? [m.saida_em ? `saiu em ${fmtDT(m.saida_em)}` : 'aprovada, aguarda o registro da saída',
        m.extensao_solicitada ? `prorrogação até ${patData(m.extensao_solicitada)} aguarda aprovação` : ''].filter(Boolean).join(', ')
    : m.estado === 'concluida' && m.retornada_em ? `retorno em ${fmtDT(m.retornada_em)}` : '';
  const linha = m => `<article class="pat-mov" id="pat-mov-${m.id}">
    <div class="pat-mov-topo"><a href="#/patrimonio/${esc(m.item?.registro || m.item_id)}"><b>Nº ${m.numero} · ${esc(`${m.item?.registro || ''} ${m.item?.descricao || 'Bem'}`.trim())}</b></a>${patPillMov(m)}</div>
    <p class="small muted">${esc([`De ${m.local_origem || 'sem local'} para ${m.local_destino}`, `até ${patData(m.prazo_ate)}`, `com ${m.movimentador || '—'}`,
      m.n_itens > 1 ? `${m.n_itens} itens no conjunto` : '', `pedido por ${m.solicitante_nome || '—'}`, etapa(m)].filter(Boolean).join(', '))}.</p>
    ${m.motivo ? `<p class="small">${esc(m.motivo)}</p>` : ''}${m.decisao_motivo ? `<p class="small muted">Motivo da recusa: ${esc(m.decisao_motivo)}</p>` : ''}
    <div class="pat-botoes">
      ${m.posso_decidir ? `<button class="btn ghost mini" onclick="patDecidirMov('${m.id}',true)">${ic('check')} ${m.estado === 'aprovada' ? 'Aprovar prorrogação' : 'Aprovar'}</button>
        <button class="btn ghost mini" onclick="patModalRecusarMov('${m.id}')">Recusar</button>` : ''}
      ${m.posso_mover && !m.saida_em ? `<button class="btn ghost mini" onclick="patModalSaida('${m.id}')">${ic('refazer')} Registrar saída</button>` : ''}
      ${m.posso_mover && m.saida_em ? `<button class="btn ghost mini" onclick="patModalRetorno('${m.id}')">${ic('refazer')} Registrar retorno</button>` : ''}
      ${m.posso_mover && !m.extensao_solicitada ? `<button class="btn ghost mini" onclick="patModalProrrogar('${m.id}')">Pedir prorrogação</button>` : ''}
      ${m.posso_cancelar ? `<button class="btn ghost mini" onclick="patCancelarMov('${m.id}')">${m.estado === 'pendente' ? 'Cancelar pedido' : 'Cancelar movimentação'}</button>` : ''}
      ${['aprovada', 'concluida'].includes(m.estado) && m.manifesto_codigo ? `<button class="btn ghost mini" onclick="patManifesto('${m.id}')">${ic('doc')} Manifesto</button>` : ''}
    </div></article>`;
  const abertas = pat.movs.filter(m => ['pendente', 'aprovada'].includes(m.estado)), antigas = pat.movs.filter(m => !['pendente', 'aprovada'].includes(m.estado));
  $('#main').innerHTML = patTopo('Movimentações', 'movimentacoes', { meta:[dica('Para pedir, abra o bem. Aprovam o responsável pelo bem (se não foi ele quem pediu) e alguém do NRO_COORD_OFFICE que não seja quem pediu. Aprovada, sai o manifesto, que se confere em auth.neurodynamics.dev; quem leva registra a saída no SOMA e, na volta, o retorno.', 'Como funciona')] }) +
    (abertas.length ? `<div class="pat-movs">${abertas.map(linha).join('')}</div>` : estado.vazio({ texto:'Nenhuma movimentação em curso.' })) +
    (antigas.length ? `<h2 class="pat-subtitulo">Últimos 90 dias (${antigas.length})</h2><div class="pat-movs">${antigas.map(linha).join('')}</div>` : '');
  /* o link dos e-mails: ?mov=<id> destaca a movimentação; &manifesto=1 já baixa o manifesto */
  const q = new URLSearchParams(location.hash.split('?')[1] || ''), alvo = q.get('mov') && document.getElementById(`pat-mov-${q.get('mov')}`);
  if (alvo){ alvo.classList.add('destaque'); alvo.scrollIntoView({ block:'center' }); }
  if (q.get('mov') && !alvo) toast('Esta movimentação não está entre as que você acompanha.', true);
  if (alvo && q.get('manifesto') === '1') patManifesto(q.get('mov'));
}
/* o manifesto: só depois da aprovação, com o código verificador do auth */
async function patManifesto(id){
  try {
    const d = await patRpc('patrimonio_movimentacao_manifesto', { p_id:id }, 'Não foi possível gerar o manifesto');
    await precisaDocNRO();
    const doc = DocNRO.manifestoMovimentacao(d.mov, { autenticacao:d.autenticacao, situacao:d.situacao, registros:d.registros });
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
function patModalSaida(id){
  const m = pat.movs.find(x => x.id === id); if (!m) return;
  patModal('Registrar saída', `<p class="small">${esc(m.n_itens > 1 ? `Os ${m.n_itens} itens do conjunto saem` : 'O bem sai')} de ${esc(m.local_origem || 'sem local')} para ${esc(m.local_destino)}, com retorno até ${patData(m.prazo_ate)}.</p>
    <p class="small muted">Leve o manifesto, impresso ou no celular: na portaria, o QR Code dele mostra que a movimentação está aprovada e de quem são os bens.</p>`,
    `patAcao(()=>patRpc('patrimonio_movimentacao_saida',{p_id:'${id}'},'Não foi possível registrar'),'Saída registrada.','movimentacoes')`, 'Registrar saída');
}
function patModalRetorno(id){
  const m = pat.movs.find(x => x.id === id);
  patModal('Registrar retorno', `<div class="fld"><label for="pat-m-local">Local de retorno</label>${patLocalCampo('pat-m-local', m?.local_origem, 'Ex.: A21')}</div>`,
    `patAcao(()=>patRpc('patrimonio_movimentacao_concluir',{p_id:'${id}',p_local:$('#pat-m-local').value.trim()},'Não foi possível registrar'),'Retorno registrado.','movimentacoes')`, 'Registrar');
}
function patModalProrrogar(id){
  const m = pat.movs.find(x => x.id === id); if (!m) return;
  patModal('Pedir prorrogação', `<p class="small muted">Prazo atual: ${patData(m.prazo_ate)}. A prorrogação é de até seis meses e passa pelas mesmas aprovações; aprovada, sai um manifesto novo.</p>
    <div class="fld"><label for="pat-m-prazo">Novo prazo</label><input id="pat-m-prazo" type="date" min="${m.prazo_ate}" max="${patMesesDepois(m.prazo_ate, 6)}"></div>`,
    `patAcao(()=>patRpc('patrimonio_movimentacao_prorrogar',{p_id:'${id}',p_novo_prazo:$('#pat-m-prazo').value||null},'Não foi possível pedir'),'Prorrogação enviada para aprovação.','movimentacoes')`, 'Pedir');
}
async function patCancelarMov(id){
  const m = pat.movs.find(x => x.id === id);
  if (!await confirma(m?.estado === 'aprovada' ? 'Cancelar a movimentação? O manifesto emitido é revogado.' : 'Cancelar o pedido de movimentação?', 'Cancelar')) return;
  try { await patRpc('patrimonio_movimentacao_cancelar', { p_id:id }, 'Não foi possível cancelar'); toast('Movimentação cancelada.'); await pagePatrimonio('movimentacoes'); }
  catch (e){ falha(e, 'Não foi possível cancelar'); }
}

/* ============================================================
   CAMPANHAS DE INVENTÁRIO
   A coordenação escolhe os bens e quem confere cada um; quem foi
   designado recebe lembretes cada vez mais próximos até registrar a
   situação de cada bem.
   ============================================================ */
const PAT_SITUACAO = { no_local:['No local informado', 'p-ok'], outro_local:['Em outro local', 'p-warn'], nao_encontrado:['Não encontrado', 'p-bad'] };
const PAT_CONSERVACAO = { bom:'Bom estado', desgaste:'Desgaste de uso', danificado:'Danificado', inoperante:'Inoperante' };
async function patCampanhas(){
  const topo = extra => patTopo('Campanhas de inventário', 'inventario', extra);
  $('#main').innerHTML = topo() + estado.carregando('lista');
  try { const d = await patRpc('patrimonio_campanhas_listar', {}, 'Não foi possível carregar as campanhas'); pat.campanhas = d.campanhas || []; }
  catch (e){ $('#main').innerHTML = topo() + estado.erro({ texto:e.message }); return; }
  let solido = pat.gestor; /* um só botão cheio: o da coordenação é Nova campanha */
  const card = c => {
    const itens = c.itens || [], aberta = c.estado === 'aberta', pct = c.total ? Math.round(c.conferidos / c.total * 100) : 0;
    const meus = itens.filter(i => i.designado === pat.eu);
    const linha = i => `<div class="pat-linha${i.situacao ? '' : ' pendente'}">
        <span class="pat-codigo">${esc(i.registro || '')}</span><span class="pat-resumo"><a href="#/patrimonio/${esc(i.registro || i.id)}"><b>${esc(i.descricao)}</b></a>
        <small>${esc([i.codigo ? `ID ${i.codigo}` : 'Sem ID', `Local informado: ${i.local || 'sem local'}`, pat.gestor && i.designado_nome ? `Confere: ${i.designado_nome}` : '',
          i.situacao ? `${i.quem || ''}, ${fmtDT(i.conferido_em)}` : ''].filter(Boolean).join(' · '))}</small>
        ${i.situacao ? `<small>${esc([PAT_CONSERVACAO[i.conservacao], i.situacao === 'outro_local' ? `encontrado em ${i.local_conferido}` : '', i.comentario].filter(Boolean).join('. '))}</small>` : ''}
        ${i.situacao && i.modo === 'camera' ? `<small class="pat-cam-onde">${ic('camera')} ${i.no_labbio ? 'Lido pela câmera no LabBio' : `Lido pela câmera fora do LabBio${i.distancia_m != null ? `, a ${patCamKm(i.distancia_m)}` : ''}`}${i.latitude != null
          ? ` · <a href="https://www.openstreetmap.org/?mlat=${Number(i.latitude)}&amp;mlon=${Number(i.longitude)}#map=17/${Number(i.latitude)}/${Number(i.longitude)}" target="_blank" rel="noopener">ver no mapa</a>` : ''}</small>` : ''}</span>
        ${i.situacao ? patPill(PAT_SITUACAO, i.situacao) : '<span class="pill p-warn">A conferir</span>'}
        ${aberta && (i.designado === pat.eu || pat.gestor) ? `<button class="btn ghost mini" onclick="patModalConferir('${c.id}','${i.id}')">${i.situacao ? 'Corrigir' : 'Conferir'}</button>` : ''}</div>`;
    return `<section class="card pat-campanha"><div class="pat-mov-topo"><h3>${esc(c.titulo)}</h3>${aberta ? (c.termina_em < hojeISO() ? '<span class="pill p-bad">Atrasada</span>' : '<span class="pill p-ok">Aberta</span>') : '<span class="pill">Encerrada</span>'}</div>
      <p class="small muted">${aberta ? `Prazo: ${patData(c.termina_em)}` : `Encerrada em ${patData(c.encerrada_em)}`}. ${c.conferidos} de ${c.total} conferidos${c.nao_encontrados ? `, ${c.nao_encontrados} não encontrados` : ''}${c.fora_labbio ? `, ${c.fora_labbio} lidos fora do LabBio` : ''}.</p>
      <div class="pat-progresso" role="progressbar" aria-label="Progresso" aria-valuemin="0" aria-valuemax="${c.total}" aria-valuenow="${c.conferidos}"><span style="width:${pct}%"></span></div>
      ${c.instrucoes ? `<p class="small">${esc(c.instrucoes)}</p>` : ''}
      ${aberta && (meus.some(i => !i.situacao) || pat.gestor && itens.some(i => !i.situacao)) ? `<div class="pat-conferir"><button class="btn ${solido ? 'ghost' : (solido = true, 'solid')} mini" onclick="patCamAbrir('${c.id}')">${ic('camera')} Conferir com a câmera</button><label for="pat-conf-${c.id}">Conferir pelo ID</label><input id="pat-conf-${c.id}" class="pat-etq-input" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false"
        onkeydown="if(event.key==='Enter')patConferirCodigo('${c.id}')" oninput="this.value=patCodigoMascara(this.value)"><button class="btn ghost mini" onclick="patConferirCodigo('${c.id}')">Abrir</button></div>` : ''}
      ${pat.gestor && (c.membros || []).length ? `<details><summary>Pessoas designadas (${c.membros.length})</summary><div class="pat-lista">${c.membros.map(m => `<div class="pat-linha">
          <span class="pat-resumo"><b>${esc(m.nome)}</b><small>${m.pendentes ? `${m.pendentes} de ${m.total} a conferir` : `${m.total} conferidos`}${m.lembretes ? ` · ${m.lembretes} ${m.lembretes === 1 ? 'lembrete' : 'lembretes'}, o último em ${fmtDT(m.ultimo_lembrete_em)}` : ''}</small></span>
          ${m.pendentes ? '<span class="pill p-warn">Pendente</span>' : '<span class="pill p-ok">Concluído</span>'}</div>`).join('')}</div></details>` : ''}
      <details ${aberta ? 'open' : ''}><summary>${pat.gestor ? `Bens (${itens.length})` : `Bens que você confere (${itens.length})`}</summary><div class="pat-lista">${itens.map(linha).join('')}</div></details>
      ${aberta && pat.gestor ? `<div class="pat-botoes"><a class="btn ghost mini" href="#/patrimonio/inventario/nova?campanha=${c.id}">${ic('plus')} Incluir bens</a>
        <button class="btn ghost mini" onclick="patEncerrarCampanha('${c.id}')">Encerrar campanha</button></div>` : ''}
    </section>`;
  };
  $('#main').innerHTML = topo({
      meta:[dica('A coordenação abre a campanha, escolhe os bens e quem confere cada um. Quem foi designado recebe um e-mail e, até registrar a situação de todos os seus bens, lembretes: semanais enquanto há folga, depois a cada três e dois dias e, na reta final e no atraso, diários. Passado o prazo, a coordenação também é avisada.', 'Como funciona')],
      acoes: pat.gestor ? `<a class="btn solid" href="#/patrimonio/inventario/nova">${ic('plus')} Nova campanha</a>` : '' }) +
    (pat.campanhas.length ? pat.campanhas.map(card).join('') : estado.vazio({ texto: pat.gestor ? 'Nenhuma campanha de inventário.' : 'Nenhuma conferência designada para você.' }));
}
async function patConferirCodigo(campanha){
  const inp = $(`#pat-conf-${campanha}`), cod = patCodigoNormalizar(inp.value);
  if (!cod) return toast('Código de ID inválido.', true);
  try { const d = await patRpc('patrimonio_inventario_conferir', { p_campanha:campanha, p_codigo:cod }, 'Não foi possível abrir');
    patModalConferir(campanha, d.id); }
  catch (e){ falha(e, cod); inp.select(); }
}
function patModalConferir(campanha, item){
  const c = pat.campanhas.find(x => x.id === campanha), i = c?.itens.find(x => x.id === item); if (!i) return toast('Este bem não está entre os seus nesta campanha.', true);
  const op = (nome, mapa, sel) => Object.entries(mapa).map(([v, l]) => `<label class="pat-opcao"><input type="radio" name="${nome}" value="${v}" ${sel === v ? 'checked' : ''}
    onchange="patConferirMostra()"> ${esc(Array.isArray(l) ? l[0] : l)}</label>`).join('');
  patModal(`Conferir ${esc(i.registro || '')}`, `<p class="small"><b>${esc(i.descricao)}</b>${i.codigo ? `, ID ${esc(i.codigo)}` : ''}. Local informado: <b>${esc(i.local || 'sem local')}</b>.</p>
    <fieldset class="pat-opcoes"><legend>Onde está o bem?</legend>${op('pat-sit', PAT_SITUACAO, i.situacao)}</fieldset>
    <div class="fld" id="pat-conf-local" hidden><label for="pat-c-local">Onde foi encontrado</label>${patLocalCampo('pat-c-local', i.local_conferido && i.situacao === 'outro_local' ? i.local_conferido : '', 'Ex.: A21')}</div>
    <fieldset class="pat-opcoes" id="pat-conf-cons" hidden><legend>Estado de conservação</legend>${op('pat-cons', PAT_CONSERVACAO, i.conservacao)}</fieldset>
    <div class="fld"><label for="pat-c-com">Comentário</label><textarea id="pat-c-com" rows="2" placeholder="Obrigatório se danificado ou inoperante">${esc(i.comentario || '')}</textarea></div>`,
    `patConferir('${campanha}','${item}')`, 'Registrar');
  patConferirMostra();
}
function patConferirMostra(){
  const sit = document.querySelector('input[name="pat-sit"]:checked')?.value;
  $('#pat-conf-local').hidden = sit !== 'outro_local'; $('#pat-conf-cons').hidden = !sit || sit === 'nao_encontrado';
}
async function patConferir(campanha, item){
  const p = { situacao:document.querySelector('input[name="pat-sit"]:checked')?.value, conservacao:document.querySelector('input[name="pat-cons"]:checked')?.value,
    local:$('#pat-c-local').value.trim(), comentario:$('#pat-c-com').value.trim() };
  if (!p.situacao) return toast(PAT_MSG.sem_situacao, true);
  if (p.situacao !== 'nao_encontrado' && !p.conservacao) return toast(PAT_MSG.sem_conservacao, true);
  if (p.situacao === 'outro_local' && !p.local) return toast(PAT_MSG.sem_local, true);
  if (['danificado', 'inoperante'].includes(p.conservacao) && !p.comentario) return toast(PAT_MSG.sem_comentario, true);
  await patAcao(() => patRpc('patrimonio_conferencia_registrar', { p_campanha:campanha, p_item:item, p }, 'Não foi possível registrar'),
    p.situacao === 'nao_encontrado' ? 'Registrado como não encontrado. A coordenação foi avisada.' : 'Conferência registrada.', 'inventario');
}
async function patEncerrarCampanha(id){
  const c = pat.campanhas.find(x => x.id === id), falta = c ? c.total - c.conferidos : 0;
  if (!await confirma(`Encerrar a campanha? Ela deixa de receber conferências${falta ? ` e ${falta} ${falta === 1 ? 'bem fica' : 'bens ficam'} sem conferência` : ''}.`, 'Encerrar')) return;
  try { await patRpc('patrimonio_campanha_encerrar', { p_campanha:id }, 'Não foi possível encerrar'); toast('Campanha encerrada.'); await patCampanhas(); }
  catch (e){ falha(e, 'Não foi possível encerrar'); }
}

/* A nova campanha (ou mais bens numa aberta): dados, bens, quem confere, revisão. */
function patCampanhaNova(){
  const q = new URLSearchParams(location.hash.split('?')[1] || ''), existente = q.get('campanha');
  if (!pat.camp || pat.camp.existente !== existente){
    pat.camp = { existente, etapa: existente ? 'bens' : 'dados', titulo:`Inventário ${new Date().getFullYear()}`, termina_em:patMesesDepois(hojeISO(), 1),
      instrucoes:'', sel:{}, busca:'', tipo:'todos', local:'' };
  }
  patCampanhaForm();
}
function patCampanhaPassos(c){ return c.existente ? [['bens', 'Bens'], ['pessoas', 'Quem confere'], ['revisao', 'Revisão']]
  : [['dados', 'Campanha'], ['bens', 'Bens'], ['pessoas', 'Quem confere'], ['revisao', 'Revisão']]; }
const patCampanhaCandidatos = () => pat.itens.filter(i => !['pendente', 'recusado', 'baixado'].includes(i.estado));
function patCampanhaForm(){
  const c = pat.camp, passos = patCampanhaPassos(c), ix = passos.findIndex(([k]) => k === c.etapa), ultimo = ix === passos.length - 1;
  const sel = Object.keys(c.sel), cand = patCampanhaCandidatos();
  let corpo;
  if (c.etapa === 'dados') corpo = `<section class="card"><h3>Campanha</h3><div class="form-grid">
      <div class="fld full"><label for="pat-camp-titulo">Nome</label><input id="pat-camp-titulo" value="${esc(c.titulo)}" maxlength="120"></div>
      <div class="fld"><label for="pat-camp-fim">Prazo</label><input id="pat-camp-fim" type="date" min="${hojeISO()}" value="${esc(c.termina_em)}"></div>
      <div class="fld full"><label for="pat-camp-inst">Instruções para quem confere</label><textarea id="pat-camp-inst" rows="3" placeholder="Ex.: confira o número de série e fotografe o ID">${esc(c.instrucoes)}</textarea></div>
    </div></section>`;
  else if (c.etapa === 'bens'){
    const locais = [...new Set(cand.map(i => i.local).filter(Boolean))].sort();
    corpo = `<section class="card"><h3>Bens a conferir <span class="small muted">${sel.length} escolhidos</span></h3>
      <div class="pat-camp-filtros"><input id="pat-camp-busca" placeholder="Buscar por descrição, registro ou ID" value="${esc(c.busca)}" oninput="pat.camp.busca=this.value;patCampanhaBens()" aria-label="Buscar bens">
        <select aria-label="Tipo" onchange="pat.camp.tipo=this.value;patCampanhaBens()">${[['todos', 'Todos os tipos'], ...Object.entries(PAT_TIPO)].map(([v, l]) => `<option value="${v}" ${c.tipo === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select aria-label="Local" onchange="pat.camp.local=this.value;patCampanhaBens()"><option value="">Todos os locais</option>${locais.map(l => `<option ${c.local === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <button class="btn ghost mini" onclick="patCampanhaMarcar(true)">Marcar os filtrados</button><button class="btn ghost mini" onclick="patCampanhaMarcar(false)">Desmarcar</button></div>
      <div id="pat-camp-bens"></div></section>`;
  } else if (c.etapa === 'pessoas'){
    corpo = `<section class="card"><h3>Quem confere cada bem ${dica('De início, o responsável pelo bem, quando é membro. Cada pessoa recebe um e-mail com os bens dela e lembretes até conferir todos.')}</h3>
      <div class="pat-camp-filtros"><label for="pat-camp-todos" class="small">Designar todos a</label><select id="pat-camp-todos">${patMembrosOpts('', 'Escolha')}</select>
        <button class="btn ghost mini" onclick="patCampanhaTodos()">Aplicar</button></div>
      <div class="pat-lista">${sel.map(id => { const i = pat.itens.find(x => x.id === id); return i ? `<div class="pat-linha"><span class="pat-codigo">${esc(i.registro || '')}</span>
        <span class="pat-resumo"><b>${esc(i.descricao)}</b><small>${esc(i.local || 'Sem local')}</small></span>
        <select aria-label="Quem confere ${esc(i.descricao)}" onchange="pat.camp.sel['${id}']=this.value">${patMembrosOpts(c.sel[id], 'Escolha quem confere')}</select></div>` : ''; }).join('')}</div></section>`;
  } else {
    const por = {}; sel.forEach(id => { const k = c.sel[id]; (por[k] = por[k] || []).push(id); });
    corpo = `<section class="card"><h3>Revisão</h3>${c.existente ? '' : spec([['Nome', esc(c.titulo)], ['Prazo', patData(c.termina_em)], c.instrucoes ? ['Instruções', esc(c.instrucoes)] : null])}
      <p class="small">${sel.length} ${sel.length === 1 ? 'bem' : 'bens'}, ${Object.keys(por).length} ${Object.keys(por).length === 1 ? 'pessoa' : 'pessoas'}. Cada uma recebe agora um e-mail com os bens dela.</p>
      <div class="pat-lista">${Object.entries(por).map(([reg, ids]) => `<div class="pat-linha"><span class="pat-resumo"><b>${esc(patNome(reg))}</b>
        <small>${esc(ids.map(id => pat.itens.find(x => x.id === id)?.descricao).join(', '))}</small></span><span class="pill">${ids.length}</span></div>`).join('')}</div></section>`;
  }
  $('#main').innerHTML = cabecalho({ espaco:'Patrimônio', titulo: c.existente ? 'Incluir bens na campanha' : 'Nova campanha de inventário', voltar:['Campanhas', '#/patrimonio/inventario'] }) +
    layoutFluxo({ passos: etapas(passos, c.etapa), corpo:`<div class="pat-form largo">${corpo}</div>`,
      acoes: (ix > 0 ? `<button class="btn ghost" onclick="patCampanhaVoltar()">Voltar</button>` : `<a class="btn ghost" href="#/patrimonio/inventario">Cancelar</a>`) +
        (ultimo ? `<button class="btn solid" id="pat-camp-ok" onclick="patCampanhaSalvar()">${c.existente ? 'Incluir e avisar' : 'Abrir campanha'}</button>`
          : `<button class="btn solid" onclick="patCampanhaAvancar()">Continuar</button>`) });
  if (c.etapa === 'bens') patCampanhaBens();
}
function patCampanhaFiltrados(){
  const c = pat.camp, qs = norm(c.busca.trim());
  return patCampanhaCandidatos().filter(i => (c.tipo === 'todos' || i.tipo === c.tipo) && (!c.local || i.local === c.local)
    && (!qs || [i.descricao, i.registro, i.local, ...(i.ids || []).map(x => x.codigo)].some(x => norm(x).includes(qs))));
}
function patCampanhaBens(){
  const c = pat.camp, lista = patCampanhaFiltrados(), cx = $('#pat-camp-bens'); if (!cx) return;
  cx.innerHTML = lista.length ? `<div class="pat-lista">${lista.map(i => `<label class="pat-linha${i.principal_id ? ' acessorio' : ''}">
    <input type="checkbox" ${c.sel[i.id] !== undefined ? 'checked' : ''} onchange="patCampanhaToggle('${i.id}',this.checked)">${patCorTag(i.tipo)}
    <span class="pat-codigo">${esc(i.registro || '')}</span><span class="pat-resumo"><b>${esc(i.descricao)}</b><small>${esc([i.codigo ? `ID ${i.codigo}` : 'Sem ID', i.local || 'Sem local', patResp(i)].filter(Boolean).join(' · '))}</small></span>
    ${patStatus(i.estado)}</label>`).join('')}</div>` : estado.vazio({ texto:'Nenhum bem com estes filtros.' });
  const t = document.querySelector('.pat-form h3 .small'); if (t) t.textContent = `${Object.keys(c.sel).length} escolhidos`;
}
const patCampanhaPadrao = i => i && i.responsavel_registro && pat.membros.some(m => Number(m.registro) === Number(i.responsavel_registro)) ? String(i.responsavel_registro) : '';
function patCampanhaToggle(id, on){ if (on) pat.camp.sel[id] = patCampanhaPadrao(pat.itens.find(x => x.id === id)); else delete pat.camp.sel[id]; patCampanhaBens(); }
function patCampanhaMarcar(on){ patCampanhaFiltrados().forEach(i => { if (on){ if (pat.camp.sel[i.id] === undefined) pat.camp.sel[i.id] = patCampanhaPadrao(i); } else delete pat.camp.sel[i.id]; }); patCampanhaBens(); }
function patCampanhaTodos(){ const v = $('#pat-camp-todos').value; if (!v) return toast('Escolha a pessoa.', true);
  Object.keys(pat.camp.sel).forEach(id => { pat.camp.sel[id] = v; }); patCampanhaForm(); }
function patCampanhaLer(){
  const c = pat.camp;
  if (c.etapa === 'dados' && $('#pat-camp-titulo')){ c.titulo = $('#pat-camp-titulo').value.trim(); c.termina_em = $('#pat-camp-fim').value; c.instrucoes = $('#pat-camp-inst').value.trim(); }
}
function patCampanhaVoltar(){ const c = pat.camp; patCampanhaLer(); const p = patCampanhaPassos(c); c.etapa = p[Math.max(0, p.findIndex(([k]) => k === c.etapa) - 1)][0]; patCampanhaForm(); }
function patCampanhaAvancar(){
  const c = pat.camp; patCampanhaLer();
  if (c.etapa === 'dados' && (!c.titulo || !c.termina_em)) return toast('Informe o nome e o prazo.', true);
  if (c.etapa === 'dados' && c.termina_em < hojeISO()) return toast('O prazo não pode ter passado.', true);
  if (c.etapa === 'bens' && !Object.keys(c.sel).length) return toast(PAT_MSG.sem_itens, true);
  if (c.etapa === 'pessoas' && Object.values(c.sel).some(v => !v)) return toast('Escolha quem confere cada bem.', true);
  const p = patCampanhaPassos(c); c.etapa = p[p.findIndex(([k]) => k === c.etapa) + 1][0]; patCampanhaForm();
}
async function patCampanhaSalvar(){
  const c = pat.camp, itens = Object.entries(c.sel).map(([item_id, designado]) => ({ item_id, designado:Number(designado) }));
  const bt = $('#pat-camp-ok'); if (bt) bt.disabled = true;
  try {
    if (c.existente) await patRpc('patrimonio_campanha_designar', { p_campanha:c.existente, p_itens:itens }, 'Não foi possível incluir');
    else await patRpc('patrimonio_campanha_criar', { p:{ titulo:c.titulo, termina_em:c.termina_em, instrucoes:c.instrucoes, itens } }, 'Não foi possível abrir a campanha');
    pat.camp = null; toast(c.existente ? 'Bens incluídos. Quem foi designado recebe um e-mail.' : 'Campanha aberta. Cada pessoa designada recebe um e-mail.');
    location.hash = '#/patrimonio/inventario';
  } catch (e){ falha(e, 'Não foi possível salvar'); if (bt) bt.disabled = false; }
}

/* ============================================================
   RELATOS DA CONSULTA PÚBLICA (coordenação)
   ============================================================ */
async function patAlertas(){
  $('#main').innerHTML = patTopo('Relatos', 'alertas') + estado.carregando('lista');
  let lista;
  try { lista = (await patRpc('patrimonio_alertas_listar', {}, 'Não foi possível carregar os relatos')).alertas || []; }
  catch (e){ $('#main').innerHTML = patTopo('Relatos', 'alertas') + estado.erro({ texto:e.message }); return; }
  const tipo = { comprometida:'ID comprometido', encontrado:'Bem encontrado', outro:'Outro relato' };
  $('#main').innerHTML = patTopo('Relatos', 'alertas', { meta:[dica('Relatos enviados pela consulta pública. ID comprometido se resolve ao trocar o ID do bem (outro código); os demais, ao marcar como tratado. Os relatos não aparecem na consulta pública.', 'Como funciona')] }) +
    (lista.length ? `<div class="pat-movs">${lista.map(a => `<article class="pat-mov">
      <div class="pat-mov-topo"><b>${esc(tipo[a.tipo] || a.tipo)}: ${esc(a.codigo)}${a.descricao ? ` ${esc(a.descricao)}` : ''}</b><span class="small muted">${esc(fmtDT(a.criado_em))}</span></div>
      ${a.relato ? `<p class="small">${esc(a.relato)}</p>` : ''}${a.contato ? `<p class="small muted">Contato: ${esc(a.contato)}</p>` : ''}
      <div class="pat-botoes">${a.item_id ? `<a class="btn ghost mini" href="#/patrimonio/${esc(a.item_id)}">Abrir bem</a>` : '<span class="small muted">ID sem bem.</span>'}
        ${a.item_id && a.tipo === 'comprometida' ? `<button class="btn ghost mini" onclick="patModalSubstituir('${a.item_id}','${esc(a.codigo)}')">${ic('etiqueta')} Trocar ID</button>` : ''}
        <button class="btn ghost mini" onclick="patModalResolver('${a.id}')">${ic('check')} Marcar como tratado</button></div></article>`).join('')}</div>`
      : estado.vazio({ texto:'Nenhum relato aberto.' }));
}
function patModalResolver(id){
  patModal('Marcar como tratado', `<div class="fld"><label for="pat-m-motivo">O que foi feito</label><textarea id="pat-m-motivo" rows="3"></textarea></div>`,
    `patAcao(()=>patRpc('patrimonio_alerta_resolver',{p_id:'${id}',p_resolucao:$('#pat-m-motivo').value},'Não foi possível registrar'),'Relato tratado.','alertas')`, 'Registrar');
}

/* ============================================================
   IMPRESSÃO DE IDs (coordenação): lotes para a Zebra
   ============================================================ */
const PAT_FAMILIA = { comum:'Azul e amarelo', custodia:'Vermelho' };
async function patEtiquetas(){
  $('#main').innerHTML = patTopo('Impressão de IDs', 'etiquetas') + estado.carregando('lista');
  try {
    await carregarLib(`patrimonio-etiquetas.js?v=${CARIMBO}`);
    const d = await patRpc('patrimonio_lotes_listar', {}, 'Não foi possível carregar os lotes'); pat.lotes = d.lotes || []; pat.estoque = d.estoque || [];
  } catch (e){ $('#main').innerHTML = patTopo('Impressão de IDs', 'etiquetas') + estado.erro({ texto:e.message }); return; }
  const n = (t, z) => pat.estoque.find(e => e.tipo === t && e.tamanho === z)?.n || 0;
  const dpi = PatEtiquetas.dpi();
  $('#main').innerHTML = patTopo('Impressão de IDs', 'etiquetas') +
    `<div class="pat-etq-grid">
      <section class="card"><h3>Em estoque</h3>${spec([
        ['Azul e amarelo, grande', String(n('comum', 'grande')), true], ['Azul e amarelo, pequeno', String(n('comum', 'pequena')), true],
        ['Vermelho, grande', String(n('custodia', 'grande')), true], ['Vermelho, pequeno', String(n('custodia', 'pequena')), true]])}
        <div class="fld"><label for="pat-dpi">Resolução da impressora ${dica('A Zebra Z4M e a ZM400 saem de fábrica com 203 dpi; há versões de 300 e de 600 dpi (as mais nítidas para o ID pequeno). A resolução está na etiqueta de configuração da impressora.')}</label>
          <select id="pat-dpi" onchange="PatEtiquetas.dpi(this.value)"><option value="203" ${dpi === 203 ? 'selected' : ''}>203 dpi (8 pontos por mm)</option><option value="300" ${dpi === 300 ? 'selected' : ''}>300 dpi (12 pontos por mm)</option><option value="600" ${dpi === 600 ? 'selected' : ''}>600 dpi (24 pontos por mm)</option></select></div>
        <div class="fld"><label for="pat-rolo">Rolo pequeno ${dica('O tamanho do rolo pequeno que está na impressora. O de 4 × 2,65 cm tem duas colunas, com 3 mm entre as etiquetas: o arquivo sai com duas etiquetas por fileira.')}</label>
          <select id="pat-rolo" onchange="PatEtiquetas.formatoPequena(this.value);patEtiquetas()"><option value="40x26" ${PatEtiquetas.formatoPequena() === '40x26' ? 'selected' : ''}>4 × 2,65 cm, duas colunas</option><option value="25x15" ${PatEtiquetas.formatoPequena() === '25x15' ? 'selected' : ''}>2,5 × 1,5 cm, uma coluna</option></select></div>
        <div class="fld"><label for="pat-rolo-cust">Rolo grande vermelho ${dica('O tamanho do rolo grande vermelho (custódia) que está na impressora. O de 5,5 × 3,8 cm tem a mesma tabela para preencher (proprietário, data de entrada e responsável), com o QR e o ID à direita.')}</label>
          <select id="pat-rolo-cust" onchange="PatEtiquetas.formatoCustodia(this.value);patEtiquetas()"><option value="55x38" ${PatEtiquetas.formatoCustodia() === '55x38' ? 'selected' : ''}>5,5 × 3,8 cm</option><option value="60x40" ${PatEtiquetas.formatoCustodia() === '60x40' ? 'selected' : ''}>6 × 4 cm (papel de 64 mm)</option><option value="100x60" ${PatEtiquetas.formatoCustodia() === '100x60' ? 'selected' : ''}>10 × 6 cm</option></select></div>
        ${patQualidadeCampos()}</section>
      <section class="card"><h3>Gerar lote ${dica('Azul e amarelo saem do mesmo arquivo: imprima-o no rolo azul ou no amarelo, conforme a necessidade. O vermelho tem arquivo próprio. Cada lote gera um arquivo para a Zebra (ZPL), na resolução escolhida; se o Zebra Browser Print estiver instalado neste computador, o SOMA envia direto para a impressora.', 'Como imprimir')}</h3><div class="form-grid">
        <div class="fld"><label for="pat-lote-tipo">Cor</label><select id="pat-lote-tipo" onchange="patPreviaLote()"><option value="comum">Azul e amarelo</option><option value="custodia">Vermelho (comodato)</option></select></div>
        <div class="fld"><label for="pat-lote-tam">Tamanho</label><select id="pat-lote-tam" onchange="patPreviaLote()"><option value="grande">Grande (${PAT_TAMANHO.grande})</option><option value="pequena">Pequeno (${PAT_TAMANHO.pequena})</option></select></div>
        <div class="fld"><label for="pat-lote-qtd">Quantidade</label><input id="pat-lote-qtd" type="number" min="1" max="500" value="50"></div></div>
        <label class="pat-check"><input type="checkbox" id="pat-pontos" onchange="patPreviaLote()"> Ver em pontos da impressora</label>
        <div class="pat-previa" id="pat-previa"></div>
        <button class="btn solid" onclick="patGerarLote()">${ic('plus')} Gerar lote</button></section>
    </div>
    <h2 class="pat-subtitulo">Lotes (${pat.lotes.length})</h2>
    ${pat.lotes.length ? `<div class="pat-lista">${pat.lotes.map(l => `<div class="pat-linha"><span class="pat-cor${l.tipo === 'comum' ? ' dupla' : ''}" style="--c:${l.tipo === 'comum' ? PAT_COR.equipe.hex : PAT_COR.comodato.hex}" aria-hidden="true"></span>
      <span class="pat-codigo">Lote ${l.numero}</span><span class="pat-resumo"><b>${esc(PAT_FAMILIA[l.tipo])}, ${patTam(l.tipo, l.tamanho)}: ${l.quantidade} IDs</b>
      <small>${esc(`${l.criado_por || ''}, ${fmtDT(l.criado_em)}. ${l.estoque} em estoque. ${l.baixado_em ? `Arquivo baixado em ${fmtDT(l.baixado_em)}.` : 'Arquivo ainda não baixado.'}`)}</small></span>
      <button class="btn ghost mini" onclick="patImprimirLote('${l.id}')">${ic('down')} Imprimir</button>
      <button class="btn ghost mini" onclick="patPdfLote('${l.id}')" title="Para imprimir pelo driver da Zebra, o mesmo do ZebraDesigner">${ic('down')} PDF</button>
      ${l.estoque && l.estoque < l.quantidade ? `<button class="btn ghost mini" onclick="patImprimirLote('${l.id}',true)">Só as do estoque</button>` : ''}</div>`).join('')}</div>`
      : estado.vazio({ texto:'Nenhum lote gerado.' })}`;
  patPreviaLote();
}
async function patPreviaLote(){
  const cx = $('#pat-previa'); if (!cx) return;
  const tipo = $('#pat-lote-tipo').value, tamanho = $('#pat-lote-tam').value, vez = (pat._previa = (pat._previa || 0) + 1);
  const og = $('#pat-lote-tam option[value="grande"]'); if (og) og.textContent = `Grande (${patTam(tipo, 'grande')})`;
  const cores = tipo === 'comum' ? ['azul', 'amarela'] : ['vermelha'];
  const tmp = document.createElement('div');
  const emPontos = $('#pat-pontos')?.checked;
  try { for (const cor of cores) await (emPontos ? PatEtiquetas.previaPontos : PatEtiquetas.previa)(tmp, { tipo, tamanho, codigo:'K394TW-9', cor }); }
  catch (e){ tmp.innerHTML = `<p class="small muted">Prévia indisponível: ${esc(e.message)}</p>`; }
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
/* O lote em PDF, para o driver da Zebra (o do ZebraDesigner), em
   qualquer leitor de PDF: uma página por fileira do rolo. */
async function patPdfLote(id){
  const l = pat.lotes.find(x => x.id === id); if (!l) return;
  const codigos = l.codigos_estoque?.length ? l.codigos_estoque : l.codigos || [];
  if (!codigos.length) return toast('Nenhum ID para imprimir neste lote.', true);
  const M = PatEtiquetas.med(l.tamanho, l.tipo), d = PatEtiquetas.dpi();
  try {
    const blob = await PatEtiquetas.pdf({ tipo:l.tipo, tamanho:l.tamanho, codigos, dpi:d });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `ids-lote-${l.numero}-${l.tipo === 'comum' ? 'azul-amarelo' : 'vermelho'}-${l.tamanho}-${d}dpi.pdf`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast(`PDF do lote ${l.numero} baixado: ${PatEtiquetas.fileiras(M, codigos).length} páginas.`, false, { rotulo:'Como', fn:() => patComoImprimir() });
  } catch (e){ falha(e, 'Não foi possível gerar o PDF'); }
}
function patComoImprimir(){
  abreModal(`<h3>Enviar o arquivo para a Zebra</h3><ol class="pat-passos">
    <li>Coloque o rolo da cor certa: azul ou amarelo para o arquivo comum, vermelho para o de comodato. O tamanho do rolo deve ser o do lote.</li>
    <li><b>Windows:</b> no Zebra Setup Utilities, escolha a impressora, Abrir comunicação com a impressora e Enviar arquivo. Ou, com a impressora compartilhada: <code>copy /b arquivo.zpl \\\\computador\\zebra</code>.</li>
    <li><b>macOS ou Linux:</b> <code>lp -d zebra -o raw arquivo.zpl</code>.</li>
    <li><b>Pela rede:</b> a Zebra com placa de rede recebe o arquivo na porta 9100 (por exemplo, <code>nc IP-da-zebra 9100 &lt; arquivo.zpl</code>).</li>
    <li>Para enviar direto do SOMA, instale o Zebra Browser Print no computador ligado à impressora.</li>
    <li><b>Pelo driver (o do ZebraDesigner):</b> baixe o lote em <b>PDF</b>. Nas preferências da impressora ZDesigner, ajuste o papel para o tamanho de uma página do PDF (no rolo de duas colunas, 8,9 × 2,65 cm: a largura do papel de fundo, com as duas etiquetas, o espaço entre elas e 3 mm de margem de cada lado) e a resolução para a do arquivo. Abra o PDF e imprima em <b>tamanho real</b>, sem ajustar à página.</li></ol>
    <div class="acts"><button class="btn solid" onclick="fechaModal()">Fechar</button></div>`);
}

/* a velocidade e o escurecimento da Zebra, guardados neste navegador */
function patQualidadeCampos(){
  const c = PatEtiquetas.config();
  return `<div class="fld"><label for="pat-vel">Velocidade ${dica('Mais devagar, o ribbon transfere melhor: traço cheio, letras pequenas e QR mais nítidos. 2 pol/s é o mais lento da Zebra.')}</label>
      <select id="pat-vel" onchange="PatEtiquetas.config({velocidade:this.value})">${[[2, '2 pol/s (melhor qualidade)'], [3, '3 pol/s'], [4, '4 pol/s'], [6, '6 pol/s (mais rápido)']]
        .map(([v, l]) => `<option value="${v}" ${c.velocidade === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="fld"><label for="pat-escuro">Escurecimento ${dica('Somado ao da impressora. Suba se o preto sair falhado ou acinzentado; desça se as letras borrarem ou o QR empastar.')}</label>
      <select id="pat-escuro" onchange="PatEtiquetas.config({escuro:this.value})">${[0, 3, 5, 8, 10, 15].map(v => `<option value="${v}" ${c.escuro === v ? 'selected' : ''}>${v ? '+' + v : 'O da impressora'}</option>`).join('')}</select></div>`;
}

/* ============================================================
   LOCAIS DE GUARDA (2.40.0)
   O código é a letra da sala, o número do móvel e o da parte: A10,
   A11, A12 são as partes do móvel 1 da sala A. A etiqueta é discreta
   (o mobiliário é do LabBio): o logo e o código. O campo local do
   bem continua livre; o código só ajuda a dizer onde guardar.
   ============================================================ */
async function patLocais(){
  $('#main').innerHTML = patTopo('Locais', 'locais') + estado.carregando('lista');
  try { await carregarLib(`patrimonio-etiquetas.js?v=${CARIMBO}`); await patCarregarLocais(); }
  catch (e){ $('#main').innerHTML = patTopo('Locais', 'locais') + estado.erro({ texto:e.message }); return; }
  const g = pat.gestor, todos = patLocaisTodos();
  Object.keys(pat.locSel).forEach(c => { if (!todos.some(l => l.codigo === c)) delete pat.locSel[c]; });
  const nSel = Object.keys(pat.locSel).length;
  const linha = (l, sala) => `<div class="pat-linha${l.parte ? ' acessorio' : ''}">
      ${g ? `<input type="checkbox" aria-label="Imprimir ${esc(l.codigo)}" ${pat.locSel[l.codigo] ? 'checked' : ''} onchange="patLocalMarcar('${l.codigo}',this.checked)">` : ''}
      <span class="pat-codigo">${esc(l.codigo)}</span><span class="pat-resumo"><b>${esc(l.descricao)}</b><small>${l.bens ? `${l.bens} ${l.bens === 1 ? 'bem guardado' : 'bens guardados'}` : 'Nenhum bem registrado aqui'}</small></span>
      ${g ? `<button class="btn ghost mini" onclick="patModalLocal('${sala.letra}',${l.movel},${l.parte})">${ic('pencil')} Editar</button>
        <button class="btn ghost mini" onclick="patRemoverLocal('${l.codigo}')">Remover</button>` : ''}</div>`;
  const moveis = sala => { const por = {}; (sala.locais || []).forEach(l => (por[l.movel] = por[l.movel] || []).push(l)); return Object.entries(por); };
  const cartao = sala => `<section class="card pat-sala"><div class="pat-mov-topo"><h3><span class="pat-codigo">${esc(sala.letra)}</span> ${esc(sala.nome)}</h3>
      ${g ? `<span class="pat-botoes"><button class="btn ghost mini" onclick="patModalSala('${sala.letra}')">${ic('pencil')} Renomear</button>
        <button class="btn ghost mini" onclick="patModalLocal('${sala.letra}')">${ic('plus')} Novo móvel</button></span>` : ''}</div>
    ${(sala.locais || []).length ? moveis(sala).map(([m, ls]) => `<div class="pat-lista pat-movel">${ls.map(l => linha(l, sala)).join('')}
      ${g && ls.length < 10 ? `<div class="pat-botoes"><button class="btn ghost mini" onclick="patModalLocal('${sala.letra}',${m})">${ic('plus')} Dividir ${esc(sala.letra + m)}: nova parte ${esc(sala.letra + m + (Math.max(...ls.map(x => x.parte)) + 1))}</button></div>` : ''}</div>`).join('')
      : '<p class="small muted">Nenhum móvel nesta sala.</p>'}</section>`;
  $('#main').innerHTML = patTopo('Locais', 'locais', {
      meta:[dica('Cada sala tem uma letra; cada móvel, um número; cada parte do móvel (gaveta, prateleira, porta), um algarismo. A10, A11 e A12 são as gavetas do móvel 1 da sala A; A20 e A21, as prateleiras do móvel 2. Se um móvel se dividir depois, as partes novas continuam a sequência (A13, A14) e as antigas não mudam. No cadastro do bem, escreva o código no campo Localização (A21, ou A21, caixa azul); o campo continua livre para outras formas.', 'Como funciona')],
      acoes: g ? `<button class="btn ${nSel ? 'ghost' : 'solid'}" onclick="patModalSala()">${ic('plus')} Nova sala</button>` : '' }) +
    (g ? `<section class="card pat-loc-imp"><h3>Etiquetas ${dica('Discretas, porque o mobiliário é do LabBio: só o logo e o código, em preto. Use um rolo branco ou transparente, se houver. Marque os locais na lista e imprima.', 'Como imprimir')}</h3>
      <div class="form-grid">
        <div class="fld"><label for="pat-loc-tam">Tamanho</label><select id="pat-loc-tam" onchange="pat.locTam=this.value;patPreviaLocal()">${['pequena', 'grande'].map(t => `<option value="${t}" ${pat.locTam === t ? 'selected' : ''}>${PAT_TAMANHO[t]}</option>`).join('')}</select></div>
        <div class="fld"><label for="pat-dpi">Resolução</label><select id="pat-dpi" onchange="PatEtiquetas.dpi(this.value);patPreviaLocal()"><option value="203" ${PatEtiquetas.dpi() === 203 ? 'selected' : ''}>203 dpi</option><option value="300" ${PatEtiquetas.dpi() === 300 ? 'selected' : ''}>300 dpi</option><option value="600" ${PatEtiquetas.dpi() === 600 ? 'selected' : ''}>600 dpi</option></select></div>
        ${patQualidadeCampos()}</div>
      <label class="pat-check"><input type="checkbox" ${pat.locPontos ? 'checked' : ''} onchange="pat.locPontos=this.checked;patPreviaLocal()"> Ver em pontos da impressora</label>
      <div class="pat-previa" id="pat-loc-previa"></div>
      <div class="pat-botoes"><button class="btn ${nSel ? 'solid' : 'ghost'}" id="pat-loc-imprimir" onclick="patImprimirLocais()" ${nSel ? '' : 'disabled'}>${ic('down')} Imprimir ${nSel ? `${nSel} ${nSel === 1 ? 'etiqueta' : 'etiquetas'}` : 'as marcadas'}</button>
        ${todos.length ? `<button class="btn ghost mini" onclick="patLocalMarcarTodos(${nSel < todos.length})">${nSel < todos.length ? 'Marcar todos' : 'Desmarcar todos'}</button>` : ''}</div></section>` : '') +
    (pat.salas.length ? pat.salas.map(cartao).join('') : estado.vazio({ texto: g ? 'Nenhuma sala. Comece por Nova sala.' : 'A coordenação ainda não cadastrou os locais.' }));
  if (g) patPreviaLocal();
}
async function patPreviaLocal(){
  const cx = $('#pat-loc-previa'); if (!cx) return;
  const cods = Object.keys(pat.locSel).sort(), mostra = (cods.length ? cods : [patLocaisTodos()[0]?.codigo || 'A21']).slice(0, 3), vez = (pat._previaLoc = (pat._previaLoc || 0) + 1);
  const tmp = document.createElement('div');
  try { for (const c of mostra) await PatEtiquetas.previaLocal(tmp, { tamanho:pat.locTam, codigo:c, pontos:pat.locPontos }); }
  catch (e){ tmp.innerHTML = `<p class="small muted">Prévia indisponível: ${esc(e.message)}</p>`; }
  if (vez === pat._previaLoc && $('#pat-loc-previa')){ cx.innerHTML = ''; cx.append(...tmp.childNodes); }
}
function patLocalMarcar(c, on){ if (on) pat.locSel[c] = 1; else delete pat.locSel[c]; patLocaisBotao(); patPreviaLocal(); }
function patLocalMarcarTodos(on){ pat.locSel = {}; if (on) patLocaisTodos().forEach(l => { pat.locSel[l.codigo] = 1; }); patLocais(); }
function patLocaisBotao(){
  const n = Object.keys(pat.locSel).length, b = $('#pat-loc-imprimir'); if (!b) return;
  b.disabled = !n; b.className = `btn ${n ? 'solid' : 'ghost'}`; b.innerHTML = `${ic('down')} Imprimir ${n ? `${n} ${n === 1 ? 'etiqueta' : 'etiquetas'}` : 'as marcadas'}`;
  const nova = document.querySelector('.cab .btn[onclick="patModalSala()"]'); if (nova) nova.className = `btn ${n ? 'ghost' : 'solid'}`;
}
async function patImprimirLocais(){
  const cods = Object.keys(pat.locSel).sort(); if (!cods.length) return toast('Marque os locais a imprimir.', true);
  try {
    const zpl = await PatEtiquetas.zplLocal({ tamanho:pat.locTam, codigos:cods, dpi:PatEtiquetas.dpi() });
    const via = await PatEtiquetas.enviar(zpl, `locais-${cods.length === 1 ? cods[0] : `${cods[0]}-a-${cods.at(-1)}`}-${pat.locTam}.zpl`);
    toast(via === 'zebra' ? `${cods.length} ${cods.length === 1 ? 'etiqueta enviada' : 'etiquetas enviadas'} para a Zebra.` : 'Arquivo baixado. Envie-o para a Zebra.',
      false, via === 'zebra' ? null : { rotulo:'Como', fn:() => patComoImprimir() });
  } catch (e){ falha(e, 'Não foi possível preparar a impressão'); }
}
function patModalSala(letra){
  const s = pat.salas.find(x => x.letra === letra), usadas = pat.salas.map(x => x.letra);
  const livre = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(l => !usadas.includes(l));
  if (!s && !livre) return toast('Todas as letras já têm sala.', true);
  patModal(s ? `Renomear a sala ${esc(s.letra)}` : 'Nova sala', `${s ? '' : `<div class="fld"><label for="pat-s-letra">Letra</label><input id="pat-s-letra" maxlength="1" value="${livre}" autocapitalize="characters" style="text-transform:uppercase"></div>`}
    <div class="fld"><label for="pat-s-nome">Nome da sala</label><input id="pat-s-nome" maxlength="80" value="${esc(s?.nome || '')}" placeholder="Ex.: Sala de eletrônica"></div>`,
    `patAcao(()=>patRpc('patrimonio_sala_salvar',{p_letra:${s ? `'${s.letra}'` : `$('#pat-s-letra').value`},p_nome:$('#pat-s-nome').value},'Não foi possível salvar'),'Sala salva.','locais')`, 'Salvar');
  $('#pat-s-nome').focus();
}
/* sem móvel: novo móvel (parte 0); com móvel e sem parte: nova parte; com os dois: editar */
function patModalLocal(letra, movel, parte){
  const s = pat.salas.find(x => x.letra === letra); if (!s) return;
  const ls = s.locais || [], atual = movel != null && parte != null ? ls.find(l => l.movel === movel && l.parte === parte) : null;
  const m = movel ?? (Math.max(0, ...ls.map(l => l.movel)) + 1), p = parte ?? (movel != null ? Math.max(-1, ...ls.filter(l => l.movel === movel).map(l => l.parte)) + 1 : 0);
  const cod = `${letra}${m}${p}`;
  patModal(atual ? `Editar ${esc(cod)}` : movel != null ? `Nova parte do móvel ${esc(letra + m)}` : `Novo móvel na sala ${esc(letra)}`,
    `<p class="small">Código: <span class="pat-codigo">${esc(cod)}</span>, ${esc(s.nome)}.</p>
    <div class="fld"><label for="pat-l-desc">O que é</label><input id="pat-l-desc" maxlength="120" value="${esc(atual?.descricao || '')}" placeholder="${movel != null && !atual ? 'Ex.: gaveta 2, prateleira de cima' : 'Ex.: gaveteiro, armário comprido, caixa de ferramentas'}"></div>`,
    `patAcao(()=>patRpc('patrimonio_local_salvar',{p:{letra:'${letra}',movel:${m},parte:${p},descricao:$('#pat-l-desc').value}},'Não foi possível salvar'),d=>'Local '+d.codigo+' salvo.','locais')`, 'Salvar');
  $('#pat-l-desc').focus();
}
async function patRemoverLocal(cod){
  const l = patLocaisTodos().find(x => x.codigo === cod);
  if (!await confirma(`Remover o local ${cod}?${l?.bens ? ` ${l.bens} ${l.bens === 1 ? 'bem continua' : 'bens continuam'} com "${cod}" no campo Localização.` : ''}`, 'Remover')) return;
  try { await patRpc('patrimonio_local_remover', { p_codigo:cod }, 'Não foi possível remover'); delete pat.locSel[cod]; toast('Local removido.'); await patLocais(); }
  catch (e){ falha(e, 'Não foi possível remover'); }
}

/* ============================================================
   BUSCA GLOBAL
   ============================================================ */
registrarBusca({ fonte:'patrimonio', rotulo:'Patrimônio', buscar: termo => {
  const q = norm(termo);
  return pat.itens.filter(i => [i.registro, ...(i.ids || []).map(x => x.codigo), i.descricao, i.local].some(x => norm(x).includes(q))).slice(0, 8)
    .map(i => ({ titulo:`${i.registro ? i.registro + ' ' : ''}${i.descricao}`, sub:`${PAT_TIPO[i.tipo]}, ${i.codigo ? `ID ${i.codigo}, ` : ''}${i.local || 'sem local'}`, href:patHref(i), peso:10 }));
} });

/* ============================================================
   CONFERÊNCIA PELA CÂMERA (2.41.0)
   A câmera abre aqui mesmo, num vídeo da página (getUserMedia): não há
   campo de arquivo, então não dá para mandar uma foto em vez de ler o
   bem. O QR do ID é lido continuamente (BarcodeDetector, quando o
   navegador tem; senão, o jsQR) e cada leitura vai ao banco com a
   posição do GPS. O banco compara com o ponto do LabBio e decide a
   situação; a coordenada só fica registrada quando o bem está fora.
   ============================================================ */
const patCam = { campanha:null, stream:null, watch:null, pos:null, gpsErro:null, ref:null, cons:'bom', lendo:false,
  ultimo:{ cod:'', t:0 }, lidos:[], feitos:new Set(), det:null, cv:null, timer:null, aviso:0, registrou:false, esperaPos:[] };
const PAT_CAM_JSQR = 'vendor/jsqr-1.4.0.min.js';
const PAT_CAM_DE_NOVO = ['sem_localizacao', 'precisao_baixa', 'erro'];

function patCamDist(lat1, lon1, lat2, lon2){
  const r = x => x * Math.PI / 180, a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)));
}
const patCamKm = m => m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;

async function patCamAbrir(campanha){
  if (patCam.campanha) return;
  const c = pat.campanhas.find(x => x.id === campanha); if (!c) return;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
    return toast('Este navegador não deixa o SOMA usar a câmera. Abra pelo endereço com https, no Chrome ou no Safari atualizados.', true);
  Object.assign(patCam, { campanha, pos:null, gpsErro:null, cons:'bom', lendo:false, ultimo:{ cod:'', t:0 }, lidos:[], feitos:new Set(), registrou:false, aviso:0 });
  const el = document.createElement('div');
  el.id = 'pat-cam'; el.className = 'pat-cam'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'pat-cam-tit');
  el.innerHTML = `<div class="pat-cam-topo"><div><b id="pat-cam-tit">Conferir com a câmera</b><small>${esc(c.titulo)}</small></div>
      <button class="btn ghost mini" onclick="patCamFechar()">Concluir</button></div>
    <div class="pat-cam-visor"><video id="pat-cam-video" playsinline muted autoplay aria-label="Imagem da câmera"></video><div class="pat-cam-mira" aria-hidden="true"></div>
      <p class="pat-cam-msg" id="pat-cam-msg" role="status">Abrindo a câmera…</p>
      <button class="pat-cam-luz" id="pat-cam-luz" type="button" hidden aria-pressed="false" onclick="patCamLuz()">Lanterna</button></div>
    <div class="pat-cam-barra">
      <span class="pat-cam-gps" id="pat-cam-gps">Procurando a localização…</span>
      <div class="pat-cam-cons" role="group" aria-label="Estado de conservação dos próximos bens">
        <button type="button" aria-pressed="true" data-cons="bom" onclick="patCamCons('bom')">Bom estado</button>
        <button type="button" aria-pressed="false" data-cons="desgaste" onclick="patCamCons('desgaste')">Desgaste de uso</button></div>
    </div>
    <p class="pat-cam-nota">Aponte para o QR do ID: cada leitura confere o bem na hora. Danificado ou inoperante: leia e use <b>Corrigir</b>. A coordenada só fica registrada quando o bem está fora do LabBio.</p>
    <p class="pat-cam-contagem" id="pat-cam-contagem"></p>
    <ol class="pat-cam-lidos" id="pat-cam-lidos" aria-live="polite"></ol>
    <form class="pat-cam-digitar" onsubmit="event.preventDefault();patCamDigitado()"><label for="pat-cam-id">ID ilegível?</label>
      <input id="pat-cam-id" class="pat-etq-input" placeholder="K394TW-9" autocomplete="off" autocapitalize="characters" spellcheck="false" oninput="this.value=patCodigoMascara(this.value)">
      <button class="btn ghost mini">Conferir</button></form>`;
  document.body.appendChild(el); document.body.classList.add('pat-cam-aberta');
  document.addEventListener('keydown', patCamTecla); window.addEventListener('hashchange', patCamSaiu);
  patCamContagem();
  sb.rpc('patrimonio_conferencia_referencia').then(({ data }) => { if (data?.configurado) patCam.ref = data; patCamGps(); }).catch(() => {});
  if (navigator.geolocation) patCam.watch = navigator.geolocation.watchPosition(p => {
      patCam.pos = p; patCam.gpsErro = null; patCamGps(); patCam.esperaPos.splice(0).forEach(f => f(p)); },
    e => { patCam.gpsErro = e.code; patCamGps(); if (e.code === 1) patCam.esperaPos.splice(0).forEach(f => f(null)); },
    { enableHighAccuracy:true, maximumAge:5000, timeout:20000 });
  else { patCam.gpsErro = 2; patCamGps(); }
  try {
    patCam.stream = await navigator.mediaDevices.getUserMedia({ audio:false,
      video:{ facingMode:{ ideal:'environment' }, width:{ ideal:1280 }, height:{ ideal:720 } } });
    if (!patCam.campanha) return patCamParar();
    const v = $('#pat-cam-video'); v.srcObject = patCam.stream; await v.play().catch(() => {});
    const trilha = patCam.stream.getVideoTracks()[0];
    if (trilha?.getCapabilities?.().torch) $('#pat-cam-luz').hidden = false;
  } catch (e){
    const m = { NotAllowedError:'O acesso à câmera foi negado. Libere a câmera nas permissões do site e abra de novo.',
      NotFoundError:'Nenhuma câmera encontrada neste aparelho.', NotReadableError:'A câmera está em uso por outro aplicativo.',
      OverconstrainedError:'A câmera deste aparelho não atende ao pedido.' }[e?.name] || `Não foi possível abrir a câmera${e?.message ? `: ${e.message}` : ''}.`;
    return patCamMsg(`${m} Você ainda pode digitar o ID abaixo.`, 'err');
  }
  try {
    if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) patCam.det = new BarcodeDetector({ formats:['qr_code'] });
  } catch {}
  if (!patCam.det && typeof window.jsQR !== 'function'){
    try { await new Promise((ok, falhou) => { const s = document.createElement('script'); s.src = PAT_CAM_JSQR; s.onload = ok; s.onerror = falhou; document.head.appendChild(s); }); }
    catch { return patCamMsg('Não foi possível carregar o leitor de QR. Digite o ID abaixo.', 'err'); }
  }
  patCamMsg('Aponte para o QR do ID.');
  patCamLaco();
}
function patCamMsg(txt, cls){ const m = $('#pat-cam-msg'); if (m){ m.textContent = txt; m.className = `pat-cam-msg${cls ? ' ' + cls : ''}`; } }
function patCamTecla(e){ if (e.key === 'Escape' && !$('#modal')?.classList.contains('on')) patCamFechar(); }
function patCamSaiu(){ patCamFechar(false); }
function patCamCons(v){
  patCam.cons = v;
  document.querySelectorAll('.pat-cam-cons button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cons === v)));
}
async function patCamLuz(){
  const t = patCam.stream?.getVideoTracks()[0], b = $('#pat-cam-luz'); if (!t || !b) return;
  const on = b.getAttribute('aria-pressed') !== 'true';
  try { await t.applyConstraints({ advanced:[{ torch:on }] }); b.setAttribute('aria-pressed', String(on)); } catch {}
}
function patCamGps(){
  const el = $('#pat-cam-gps'); if (!el) return;
  const p = patCam.pos, ref = patCam.ref;
  let txt = 'Procurando a localização…', cls = '';
  if (patCam.gpsErro === 1) { txt = 'Localização bloqueada: libere-a no navegador para conferir pela câmera'; cls = 'err'; }
  else if (!p && patCam.gpsErro) { txt = 'Sem sinal de localização'; cls = 'warn'; }
  else if (p){
    const prec = Math.round(p.coords.accuracy);
    if (ref && prec > ref.precisao_max_m) { txt = `GPS impreciso (±${prec} m): vá para perto de uma janela`; cls = 'warn'; }
    else if (ref){
      const d = patCamDist(ref.latitude, ref.longitude, p.coords.latitude, p.coords.longitude);
      [txt, cls] = d - Math.min(prec, 100) <= ref.raio_m ? [`No LabBio · ±${prec} m`, 'ok'] : [`Fora do LabBio, a ${patCamKm(d)} · ±${prec} m`, 'warn'];
    } else txt = `Localização obtida · ±${prec} m`;
  }
  el.textContent = txt; el.className = `pat-cam-gps${cls ? ' ' + cls : ''}`;
}
function patCamContagem(){
  const c = pat.campanhas.find(x => x.id === patCam.campanha), el = $('#pat-cam-contagem'); if (!c || !el) return;
  const meus = (c.itens || []).filter(i => pat.gestor || i.designado === pat.eu), falta = meus.filter(i => !i.situacao).length;
  const agora = patCam.feitos.size;
  el.textContent = `${agora} ${agora === 1 ? 'conferido' : 'conferidos'} agora · ${falta ? `${falta} a conferir` : 'nenhum bem a conferir'}`;
}
function patCamParar(){
  clearTimeout(patCam.timer); patCam.timer = null;
  patCam.stream?.getTracks().forEach(t => t.stop()); patCam.stream = null;
  if (patCam.watch != null) navigator.geolocation?.clearWatch(patCam.watch);
  patCam.watch = null; patCam.esperaPos.splice(0).forEach(f => f(null));
}
function patCamFechar(recarregar = true){
  if (!patCam.campanha) return;
  const registrou = patCam.registrou;
  patCamParar(); patCam.campanha = null;
  document.removeEventListener('keydown', patCamTecla); window.removeEventListener('hashchange', patCamSaiu);
  $('#pat-cam')?.remove(); document.body.classList.remove('pat-cam-aberta');
  if (recarregar && registrou) patCampanhas();
}
async function patCamLaco(){
  if (!patCam.campanha || !patCam.stream) return;
  const v = $('#pat-cam-video');
  if (!patCam.lendo && v && v.readyState >= 2 && v.videoWidth){
    let texto = null;
    try {
      if (patCam.det){ const r = await patCam.det.detect(v); texto = r[0]?.rawValue || null; }
      else {
        const k = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k);
        const cv = patCam.cv ||= document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d', { willReadFrequently:true }); g.drawImage(v, 0, 0, w, h);
        texto = window.jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts:'dontInvert' })?.data || null;
      }
    } catch {}
    if (texto) await patCamLido(texto);
  }
  if (patCam.campanha) patCam.timer = setTimeout(patCamLaco, 140);
}
/* o QR do ID é o endereço da consulta pública: o código é o fim dele */
async function patCamLido(texto){
  const fim = String(texto).trim().replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop();
  const cod = patCodigoNormalizar(fim);
  const agora = Date.now();
  if (!cod){
    if (agora - patCam.aviso > 2500){ patCam.aviso = agora; patCamMsg('Este QR não é de um ID do patrimônio.', 'warn'); }
    return;
  }
  if (cod === patCam.ultimo.cod && agora - patCam.ultimo.t < 4000) return;
  patCam.ultimo = { cod, t:agora };
  /* cada ID uma vez por abertura; só o que falhou por GPS ou rede pode ser lido de novo */
  const ja = patCam.lidos.find(l => l.codigo === cod && !PAT_CAM_DE_NOVO.includes(l.status));
  if (ja) return patCamMsg(`${cod} já foi lido agora.`);
  await patCamRegistrar(cod);
}
function patCamDigitado(){
  const inp = $('#pat-cam-id'), cod = patCodigoNormalizar(inp.value);
  if (!cod) return toast('Código de ID inválido: confira cada caractere.', true);
  inp.value = ''; patCam.ultimo = { cod, t:Date.now() };
  if (patCam.lidos.some(l => l.codigo === cod && !PAT_CAM_DE_NOVO.includes(l.status))) return patCamMsg(`${cod} já foi lido agora.`);
  patCamRegistrar(cod);
}
/* a posição recente; se não houver, espera a próxima por alguns segundos */
function patCamPosicao(){
  const p = patCam.pos;
  if (p && Date.now() - p.timestamp < 30000) return Promise.resolve(p);
  if (patCam.gpsErro === 1 || patCam.watch == null) return Promise.resolve(null);
  return new Promise(ok => { const f = x => { clearTimeout(t); ok(x); }, t = setTimeout(() => { patCam.esperaPos = patCam.esperaPos.filter(y => y !== f); ok(null); }, 10000);
    patCam.esperaPos.push(f); });
}
async function patCamRegistrar(cod){
  patCam.lendo = true;
  try {
    navigator.vibrate?.(40);
    patCamMsg(`Lendo ${cod}…`);
    if (!patCam.pos && patCam.gpsErro !== 1) patCamMsg(`${cod}: esperando a localização…`);
    const p = await patCamPosicao();
    if (!patCam.campanha) return;
    const { data, error } = await sb.rpc('patrimonio_conferencia_camera', { p_campanha:patCam.campanha, p_codigo:cod,
      p_lat:p?.coords.latitude ?? null, p_lon:p?.coords.longitude ?? null, p_precisao:p?.coords.accuracy ?? null, p_conservacao:patCam.cons });
    const r = error ? { status:'erro', codigo:cod, erro:error.message } : { codigo:cod, ...data };
    patCam.lidos = [r, ...patCam.lidos.filter(l => l.codigo !== r.codigo)];
    if (r.status === 'ok'){
      patCam.registrou = true; patCam.feitos.add(r.codigo);
      const c = pat.campanhas.find(x => x.id === patCam.campanha), i = c?.itens.find(x => x.id === r.id);
      if (i) Object.assign(i, { situacao:r.situacao, conservacao:r.conservacao, conferido_em:new Date().toISOString(), modo:'camera', no_labbio:r.no_labbio });
      navigator.vibrate?.(r.aviso ? [60, 80, 60] : 80);
    }
    patCamLista(); patCamContagem();
    patCamMsg(r.status === 'ok' ? `${r.registro || cod} conferido. Aponte para o próximo.` : 'Aponte para o próximo QR.', r.status === 'ok' ? 'ok' : '');
  } finally { patCam.lendo = false; }
}
function patCamResultado(r){
  const k = patCamKm(Number(r.distancia_m) || 0), cons = PAT_CONSERVACAO[r.conservacao] || '';
  switch (r.status){
    case 'ok':
      if (r.no_labbio && r.situacao === 'no_local') return ['ok', `No LabBio · ${cons}`];
      if (r.no_labbio) return ['warn', `No LabBio, mas a saída está registrada e o retorno não · ${cons}`];
      if (r.em_saida) return ['ok', `Fora do LabBio, a ${k}, em movimentação aprovada · ${cons}`];
      return ['warn', `Fora do LabBio, a ${k}, sem movimentação: a coordenação foi avisada · ${cons}`];
    case 'ja_conferido': return ['', `Já conferido${r.conferido_em ? ` em ${fmtDT(r.conferido_em)}` : ''}: ${PAT_SITUACAO[r.situacao]?.[0] || ''}`];
    case 'fora_da_campanha': return ['', 'Este bem não está nesta campanha.'];
    case 'de_outra_pessoa': return ['', `Quem confere este bem é ${r.designado_nome || 'outra pessoa'}.`];
    case 'sem_localizacao': return ['err', 'Sem localização: libere o GPS ou registre à mão.'];
    case 'precisao_baixa': return ['err', `GPS impreciso (±${r.precisao_m} m; o limite é ${r.precisao_max_m} m): tente perto de uma janela ou registre à mão.`];
    case 'sem_referencia': return ['err', 'O ponto do LabBio não está configurado. Registre à mão e avise a coordenação.'];
    case 'invalido': case 'id_desconhecido': return ['err', 'ID não reconhecido pelo SOMA.'];
    case 'campanha_encerrada': return ['err', 'A campanha foi encerrada.'];
    case 'erro': return ['err', `Não foi possível registrar: ${r.erro}`];
    default: return ['err', PAT_MSG[r.status] || (String(r.status).startsWith('etiqueta_') ? 'Este ID não está mais em uso.' : 'Não foi possível registrar.')];
  }
}
function patCamLista(){
  const el = $('#pat-cam-lidos'); if (!el) return;
  const mao = ['sem_localizacao', 'precisao_baixa', 'sem_referencia'];
  el.innerHTML = patCam.lidos.map(r => {
    const [cls, txt] = patCamResultado(r);
    const botao = r.id && (r.status === 'ok' || r.status === 'ja_conferido') ? `<button class="btn ghost mini" onclick="patCamCorrigir('${r.id}')">Corrigir</button>`
      : r.id && mao.includes(r.status) ? `<button class="btn ghost mini" onclick="patCamCorrigir('${r.id}')">Registrar à mão</button>` : '';
    return `<li class="${cls}"><span class="pat-codigo">${esc(r.codigo)}</span><span class="pat-resumo"><b>${esc(r.descricao || 'ID ' + r.codigo)}</b><small>${esc(txt)}</small></span>${botao}</li>`;
  }).join('');
}
async function patCamCorrigir(item){
  const campanha = patCam.campanha, registrou = patCam.registrou;
  patCamFechar(false);
  if (registrou) await patCampanhas();
  patModalConferir(campanha, item);
}
