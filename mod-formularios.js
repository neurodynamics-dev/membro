/* ============================================================
   FORMULÁRIOS · escrever o registro no próprio portal
   A ata de reunião, o relatório de execução de teste: a pessoa escreve
   os campos do template e o portal desenha o documento no modelo da NRO
   (doc-nro.js), com a revisão em vigor. O rascunho se salva sozinho e
   quem mais mexe no arquivo continua de onde ele parou. Enviada, a
   versão fica pendente até o grupo revisor aprovar; registro aprovado
   não muda mais.

   Não tem rota própria: é um pedaço de Arquivos, que desce este módulo
   na primeira vez e chama
     frmEscrever(tela, { depois })       #/arquivos/<PN>/escrever
     frmConfig(series, rol, { emissores, depois })
                                         Arquivos › Configurações › Formulários
   `depois` é o que Arquivos faz quando algo muda (recarregar o rol):
   daqui não se mexe no estado dele.

   A definição de cada formulário mora em doc_series.formulario; a
   gramática está em db/v26_formularios.sql e no README (Arquivos).
   Precisa da migração db/v26_formularios.sql.
   ============================================================ */

const frm = { t:null, meta:null, def:null, dados:{}, origem:'novo', sujo:false, timer:null, salvando:null,
              salvoEm:null, erro:null, tocado:false, depois:null, decisoes:{}, faltou:false, cfg:null };

const FRM_TIPOS = {
  texto:'Texto curto', paragrafo:'Texto longo (parágrafos)', data:'Data', hora:'Hora', numero:'Número', escolha:'Escolha',
  membro:'Uma pessoa da equipe', projeto:'Um projeto', pessoas:'Lista de pessoas (nome e observação)', lista:'Lista de itens',
  tabela:'Tabela (colunas definidas)', redacao:'Quem redigiu (e com apoio de IA)'
};
const FRM_MOTIVO = {
  sem_formulario: 'Esta série não tem formulário. Baixe o template e envie o arquivo pronto.',
  sem_pn: 'Só um PN se escreve no portal, não o template.',
  sem_permissao: 'Quem escreve os PNs desta série é o grupo do emissor, a equipe do projeto e quem criou o PN.',
  registro_fechado: 'Registro aprovado não se altera.',
  obsoleto: 'O arquivo está obsoleto.',
  ja_pendente: 'Já há uma versão aguardando revisão. Aguarde a decisão ou retire o envio.',
  arquivo_nao_enviado: 'O PDF não chegou ao Storage. Tente de novo.',
  pn_fora_do_rol: 'Os PNs desta série ficam fora do rol, e ela não aceita formulário.'
};
const frmMotivo = (data, error, padrao) => error ? motivoRPC(null, error, padrao)
  : FRM_MOTIVO[data?.status] || motivoRPC(data, null, padrao);
const frmCampos = () => frm.def?.campos || [];
const frmCampo = id => frmCampos().find(c => c.id === id);
const frmAgora = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const frmEu = () => { const r = state.perfil?.registro; return { registro: r ?? null, nome: r ? nomeDe(r) : (state.perfil?.nome || '') }; };
const frmRevisores = r => grupoPorId(r.grupo_revisor)?.nome || 'PMO';
const frmOps = c => (c.opcoes || []).map(o => typeof o === 'object' ? o : { valor:o, rotulo:o });
/* "Z" → "AA", como a letra da revisão anda */
const frmProxRev = r => { const v = String(r || '').toUpperCase(); if (!v) return 'A';
  for (let i = v.length - 1; i >= 0; i--) if (v[i] !== 'Z')
    return v.slice(0, i) + String.fromCharCode(v.charCodeAt(i) + 1) + 'A'.repeat(v.length - 1 - i);
  return 'A'.repeat(v.length + 1); };

/* ============================================================
   ESCREVER UM PN
   ============================================================ */
async function frmEscrever(t, op = {}){
  frm.t = t; frm.depois = op.depois || null; frm.erro = null; frm.sujo = false; frm.tocado = false; frm.faltou = false;
  clearTimeout(frm.timer);
  const cab = () => UI.cab({ voltar:[t.r.codigo, '#/arquivos/' + t.r.codigo], titulo:arqTitulo(t.r.serie_titulo) || t.r.codigo });
  $('#main').innerHTML = cab() + UI.esqueleto(5);
  const aqui = location.hash, { data, error } = await sb.rpc('doc_formulario_abrir', { p_arquivo: t.r.id });
  if (location.hash !== aqui) return;
  if (error || data?.status !== 'ok'){
    $('#main').innerHTML = cab() + UI.nota(error ? 'erro' : 'atencao', error
      ? `<b>O formulário não abriu.</b> ${esc(error.message || '')} Se o erro continuar, falta aplicar <code>db/v26_formularios.sql</code>: avise a administração.`
      : esc(frmMotivo(data, null, 'O formulário não abriu')));
    return;
  }
  if (data.fechado && !data.dados && !data.ultima){
    /* aprovado, e não foi escrito aqui: foi o arquivo que subiu */
    $('#main').innerHTML = cab() + UI.nota('neutra', `Registro aprovado, enviado como arquivo. <a href="#/arquivos/${esc(t.r.codigo)}">Abrir ${esc(t.r.codigo)}</a>`);
    return;
  }
  frm.meta = data; frm.def = data.def || { campos:[] };
  if (data.dados){ frm.dados = frmCopia(data.dados); frm.origem = 'rascunho'; frm.salvoEm = data.atualizado_em; }
  else if (data.ultima?.dados){ frm.dados = frmCopia(data.ultima.dados); frm.origem = 'ultima'; frm.salvoEm = null; }
  else { frm.dados = frmPadroes(frm.def, t.r); frm.origem = 'novo'; frm.salvoEm = null; }
  frmDesenhar();
}
const frmCopia = o => JSON.parse(JSON.stringify(o || {}));

/* O que já vem preenchido num PN novo: eu, hoje, agora e o projeto do PN. */
function frmPadroes(def, r){
  const d = {};
  (def.campos || []).forEach(c => {
    if (c.padrao === 'hoje') d[c.id] = hojeISO();
    else if (c.padrao === 'agora') d[c.id] = frmAgora();
    else if (c.padrao === 'eu' && c.tipo === 'membro') d[c.id] = frmEu();
    else if (c.tipo === 'redacao') d[c.id] = { ...frmEu(), ia:'' };
    else if (c.tipo === 'projeto' && r.projeto_id){
      const p = (state.projetos || []).find(x => x.id === r.projeto_id);
      if (p) d[c.id] = { id:p.id, codigo:p.codigo, nome:p.nome };
    }
    else if (typeof c.padrao === 'string' && !['hoje','agora','eu'].includes(c.padrao)) d[c.id] = c.padrao;
  });
  return d;
}

/* os avisos do alto: um por fato, e só o que muda o que a pessoa faz */
function frmAvisos(){
  const m = frm.meta, u = m.ultima, def = frm.def, l = [];
  if (m.fechado) return UI.nota('neutra', 'Registro aprovado, somente leitura.');
  if (m.pendente) l.push(UI.nota('atencao', 'Há uma versão aguardando revisão. O rascunho continua sendo salvo, e o envio volta depois da decisão.'));
  if (frm.origem === 'ultima') l.push(u?.estado === 'devolvida'
    ? UI.nota('atencao', `<b>Devolvida para ajuste${u.revisor_nome ? ` por ${esc(u.revisor_nome)}` : ''}.</b> ${esc(u.parecer || 'Sem parecer.')} Enviada em ${fmtD(u.enviado_em)}.`)
    : UI.nota('neutra', `Preenchido com a última versão escrita no portal${u?.rev ? ', a Rev. ' + esc(u.rev) : ''}.`));
  if (def.rev && m.template_rev && def.rev !== m.template_rev)
    l.push(UI.nota('atencao', `O formulário foi feito para a Rev. ${esc(def.rev)} do template, que está na Rev. ${esc(m.template_rev)}. Se faltar algum campo, avise o PMO.`));
  return l.join('');
}
function frmDesenhar(){
  const r = frm.t.r, m = frm.meta, def = frm.def, reg = m.tipo === 'registro';
  const secoes = [];
  frmCampos().forEach(c => { const s = c.secao || ''; let x = secoes.find(y => y.nome === s);
    if (!x){ x = { nome:s, campos:[] }; secoes.push(x); } x.campos.push(c); });
  const revDoc = reg ? m.template_rev : frmProxRev(m.rev_vigente);
  $('#main').innerHTML = UI.cab({ voltar:[r.codigo, '#/arquivos/' + r.codigo], titulo:def.titulo || arqTitulo(r.serie_titulo) || r.codigo,
      info:m.fechado ? '' : `O rascunho se salva sozinho. No envio, o portal gera o PDF no modelo da NRO e ${reg ? 'o registro' : `a Rev. ${revDoc}`} vai para a revisão de ${frmRevisores(r)}.` })
    + frmAvisos()
    + `<div class="n-objeto frm">
      <div class="frm-corpo">
        <datalist id="frm-membros">${(state.membros || []).filter(x => !['Desligado','Egresso'].includes(x.status))
          .map(x => `<option value="${esc(x.nome)}">`).join('')}</datalist>
        ${secoes.map(s => { const c = s.campos[0], um = s.campos.length === 1 && norm(c.rotulo) === norm(s.nome); /* o campo com o nome da seção não repete o título */
          return UI.secao({ titulo:s.nome, info:um && !m.fechado ? c.ajuda : '', acaoHtml:um && !m.fechado && !c.obrigatorio ? '<span class="n-opcional">opcional</span>' : '',
            corpoHtml:`<div${um ? ' class="frm-um"' : ''}>${m.fechado ? frmLeituraHTML(s.campos) : um ? frmCampoHTML({ ...c, ajuda:'', obrigatorio:true }) : frmSecaoHTML(s.campos)}</div>` }); }).join('')}
      </div>
      <aside class="n-lateral">
        ${UI.secao({ titulo:'Documento', info:m.fechado ? '' : `Um arquivo feito fora do portal entra por "${reg ? 'Enviar o registro' : 'Submeter nova revisão'}", na tela de ${r.codigo}.`, corpoHtml:`
          ${UI.pares([['Código', `<span class="cod">${esc(r.codigo)}</span>`], ['Revisão', revDoc ? esc(revDoc) : ''],
            ['Template', m.template_codigo ? `${esc(m.template_codigo)}${m.template_rev ? ', Rev. ' + esc(m.template_rev) : ''}` : ''], ['Revisão por', esc(frmRevisores(r))]])}
          <div id="frm-faltam"></div>
          <p class="n-ajuda frm-status" id="frm-status" role="status"></p>
          <div class="frm-acs">
            ${m.fechado ? '' : `<button type="button" class="btn solid" id="frm-enviar" onclick="frmEnviarModal()" ${m.pendente ? 'disabled' : ''}>Enviar para revisão</button>`}
            <button type="button" class="btn" onclick="frmPrevia()">${UI.ic('ver')}Ver o PDF</button>
          </div>` })}
      </aside>
    </div>`;
  frmStatus(); frmFaltasAtualizar();
  document.querySelectorAll('.frm-corpo textarea').forEach(frmCrescer);
}

/* ---------------- os campos ---------------- */
/* os curtos que vêm em sequência dividem a linha; o resto usa a largura toda */
const FRM_CURTOS = ['data', 'hora', 'numero', 'escolha', 'membro', 'projeto'];
function frmSecaoHTML(campos){
  const blocos = [];
  campos.forEach(c => { const curto = FRM_CURTOS.includes(c.tipo), u = blocos[blocos.length - 1];
    if (curto && u?.curto) u.l.push(c); else blocos.push({ curto, l:[c] }); });
  return blocos.map(b => b.curto && b.l.length > 1 ? `<div class="form-grid">${b.l.map(frmCampoHTML).join('')}</div>` : b.l.map(frmCampoHTML).join('')).join('');
}
function frmCampoHTML(c){
  const v = frm.dados[c.id], id = `frm-f-${c.id}`, muda = `frmSet('${c.id}', this.value)`;
  const base = { id, rotulo:c.rotulo, info:c.ajuda, opcional:!c.obrigatorio, exemplo:c.exemplo };
  const caixa = (op, depois = '') => `<div class="frm-fld" data-campo="${c.id}">${UI.campo({ ...base, ...op })}${depois}</div>`;
  switch (c.tipo){
    case 'numero': return caixa({ tipo:'number', valor:v ?? '', extra:{ step:'any', oninput:muda } });
    case 'data':   return caixa({ tipo:'date', valor:v || '', extra:{ oninput:muda } });
    case 'hora':   return caixa({ tipo:'time', valor:v || '', extra:{ oninput:muda } });
    case 'paragrafo': return caixa({ linhas:Math.min(Number(c.linhas) || 5, 16), valor:v || '', extra:{ oninput:`${muda}; frmCrescer(this)` } });
    case 'escolha': {
      const ops = frmOps(c);
      if (c.livre) return caixa({ valor:v || '', extra:{ list:`${id}-l`, oninput:muda } }, `<datalist id="${id}-l">${ops.map(o => `<option value="${esc(o.valor)}">`).join('')}</datalist>`);
      return caixa({ valor:v || '', opcoes:[['', 'Selecione'], ...ops.map(o => [o.valor, o.rotulo])], extra:{ onchange:muda } });
    }
    case 'membro': return caixa({ valor:v?.nome || '', exemplo:'Nome', extra:{ list:'frm-membros', autocomplete:'off', oninput:`frmSetPessoa('${c.id}', this.value)` } });
    case 'projeto': return caixa({ valor:v?.id || '', extra:{ onchange:`frmSetProjeto('${c.id}', this.value)` }, opcoes:[['', 'Nenhum'],
      ...(state.projetos || []).filter(p => p.status !== 'encerrado' || p.id === v?.id).map(p => [p.id, `${p.nome} (${p.codigo})`])] });
    case 'redacao': return `<div class="frm-fld" data-campo="${c.id}"><div class="form-grid">
        ${UI.campo({ ...base, valor:v?.nome || '', exemplo:'Nome', extra:{ list:'frm-membros', autocomplete:'off', oninput:`frmSetRedacao('${c.id}', 'nome', this.value)` } })}
        ${UI.campo({ id:`${id}-ia`, rotulo:'Apoio de IA', opcional:true, valor:v?.ia || '', exemplo:'LLM Gemini', extra:{ oninput:`frmSetRedacao('${c.id}', 'ia', this.value)` } })}</div>
      <p class="n-ajuda frm-frase" id="${id}-frase">${esc(frmFraseRedacao(v))}</p></div>`;
    case 'pessoas': case 'lista': case 'tabela': {
      const tit = `<span class="n-rot" id="${id}-rot">${esc(c.rotulo)}${c.obrigatorio ? '' : ' <span class="n-opcional">opcional</span>'}</span>`;
      return `<div class="fld frm-fld" data-campo="${c.id}" id="${id}" role="group" tabindex="-1" aria-labelledby="${id}-rot" aria-describedby="${id}-er">
        ${c.ajuda ? `<div class="n-tit">${tit}${UI.info(c.ajuda, 'Sobre ' + c.rotulo)}</div>` : tit}
        <div id="frm-c-${c.id}">${frmMultiHTML(c)}</div><p class="n-erro" id="${id}-er"></p></div>`; }
    default: return caixa({ valor:typeof v === 'string' ? v : '', extra:{ maxlength:500, oninput:muda } });
  }
}
const frmFraseRedacao = v => v?.nome ? `No documento: “redigida ${v.ia ? `pelo ${v.ia}, aos cuidados de ${v.nome}` : `por ${v.nome}`}”.` : '';
function frmCrescer(el){ if (!el || el.tagName !== 'TEXTAREA') return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 2, 640) + 'px'; }

/* pessoas, listas e tabelas: redesenha só o campo quando muda a forma */
const frmBic = (icone, rotulo, faz, fora) => `<button type="button" class="n-bic p" aria-label="${esc(rotulo)}" onclick="${esc(faz)}"${fora ? ' disabled' : ''}>${UI.ic(icone)}</button>`;
const frmMaisHTML = (c, novo, rotulo) => `<button type="button" class="btn mini" onclick="frmMais('${c.id}'${novo})">${UI.ic('mais')}${rotulo}</button>`;
function frmMultiHTML(c){
  const l = Array.isArray(frm.dados[c.id]) ? frm.dados[c.id] : [];
  if (c.tipo === 'pessoas') return `<div class="frm-linhas">${l.map((p, i) => `<div class="frm-pessoa">
      <input list="frm-membros" autocomplete="off" value="${esc(p.nome || '')}" placeholder="Nome" aria-label="Nome ${i + 1}" oninput="frmMuda('${c.id}', ${i}, 'nome', this.value)">
      <input value="${esc(p.nota || '')}" placeholder="${esc(c.exemplo_nota || c.nota || 'Observação')}" aria-label="${esc(c.nota || 'Observação')} ${i + 1}"
        oninput="frmMuda('${c.id}', ${i}, 'nota', this.value)">
      ${frmBic('fechar', `Excluir ${p.nome || 'a linha ' + (i + 1)}`, `frmTira('${c.id}', ${i})`)}</div>`).join('')}</div>
    <div class="frm-add">${frmMaisHTML(c, '', 'Pessoa')}${state.perfil?.registro && !l.some(p => p.registro === state.perfil.registro)
      ? `<button type="button" class="btn mini" onclick="frmMais('${c.id}', frmEu())">Incluir a mim</button>` : ''}</div>`;
  if (c.tipo === 'lista') return `<div class="frm-linhas">${l.map((x, i) => `<div class="frm-item"><span class="n">${i + 1}</span>
      <input value="${esc(x || '')}" ${i === 0 && c.exemplo ? `placeholder="${esc(c.exemplo)}"` : ''} aria-label="${esc(c.rotulo)} ${i + 1}"
        oninput="frmMuda('${c.id}', ${i}, null, this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();frmMais('${c.id}', '', ${i + 1})}">
      ${frmBic('fechar', `Excluir o item ${i + 1}`, `frmTira('${c.id}', ${i})`)}</div>`).join('')}</div>
    <div class="frm-add">${frmMaisHTML(c, ", ''", 'Item')}</div>`;
  const cols = c.colunas || [], soma = cols.reduce((s, x) => s + (x.largura || 1), 0);
  return `${l.length ? `<div class="frm-tab-w"><table class="frm-tab"><thead><tr>${c.numerada ? '<th class="n" aria-label="Número"></th>' : ''}${cols.map(k =>
      `<th style="width:${Math.round(100 * (k.largura || 1) / soma)}%">${esc(k.rotulo)}</th>`).join('')}<th class="acs" aria-label="Ações"></th></tr></thead>
    <tbody>${l.map((ln, i) => `<tr>${c.numerada ? `<td class="n">${i + 1}</td>` : ''}${cols.map(k => `<td data-rot="${esc(k.rotulo)}">${frmCelula(c, k, ln, i)}</td>`).join('')}
      <td class="acs">${frmBic('cima', `Subir a linha ${i + 1}`, `frmMove('${c.id}', ${i}, -1)`, !i)}${frmBic('fechar', `Excluir a linha ${i + 1}`, `frmTira('${c.id}', ${i})`)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="frm-add">${frmMaisHTML(c, ', {}', 'Linha')}</div>`;
}
function frmCelula(c, k, ln, i){
  const v = ln?.[k.id] ?? '', lab = `aria-label="${esc(k.rotulo)}, linha ${i + 1}"`;
  const on = `oninput="frmMuda('${c.id}', ${i}, '${k.id}', this.value)"`;
  if (k.tipo === 'escolha') return `<select ${lab} onchange="frmMuda('${c.id}', ${i}, '${k.id}', this.value)"><option value=""></option>${frmOps(k).map(o =>
    `<option value="${esc(o.valor)}" ${o.valor === v ? 'selected' : ''}>${esc(o.rotulo)}</option>`).join('')}</select>`;
  if (k.tipo === 'data') return `<input type="date" ${lab} value="${esc(v)}" ${on}>`;
  if (k.tipo === 'hora') return `<input type="time" ${lab} value="${esc(v)}" ${on}>`;
  if (k.tipo === 'numero') return `<input type="number" step="any" ${lab} value="${esc(v)}" ${on}>`;
  return `<textarea rows="1" ${lab} oninput="frmMuda('${c.id}', ${i}, '${k.id}', this.value); frmCrescer(this)">${esc(v)}</textarea>`;
}

/* registro aprovado: o que foi escrito, em texto, e não campos travados */
function frmLeituraHTML(campos){
  const rot = (ops, v) => ops.find(o => o.valor === v)?.rotulo || v;
  const dia = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? fmtD(v) : v;
  const simples = c => { const v = frm.dados[c.id];
    if (frmVazio(v)) return '<span class="dim">Em branco</span>';
    if (c.tipo === 'pessoas') return v.map(p => esc(p.nome + (p.nota ? ` (${p.nota})` : ''))).join('<br>');
    if (c.tipo === 'lista') return `<ol class="frm-lido">${v.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
    return esc(c.tipo === 'data' ? dia(v) : c.tipo === 'escolha' ? rot(frmOps(c), v) : c.tipo === 'projeto' ? `${v.nome} (${v.codigo})`
      : c.tipo === 'redacao' ? v.nome + (v.ia ? `, com apoio de ${v.ia}` : '') : typeof v === 'object' ? v.nome : v); };
  const longo = c => c.tipo === 'paragrafo' || c.tipo === 'tabela';
  const curtos = campos.filter(c => !longo(c));
  return (curtos.length ? UI.pares(curtos.map(c => [c.rotulo, simples(c)])) : '') + campos.filter(longo).map(c => { const v = frm.dados[c.id], cols = c.colunas || [];
    return `<div class="frm-longo"><h3 class="n-rot">${esc(c.rotulo)}</h3>${frmVazio(v) ? '<p class="dim">Em branco</p>' : c.tipo === 'paragrafo' ? `<p class="frm-prosa">${esc(v)}</p>`
      : `<div class="frm-tab-w"><table class="frm-tab lida"><thead><tr>${c.numerada ? '<th class="n" aria-label="Número"></th>' : ''}${cols.map(k => `<th>${esc(k.rotulo)}</th>`).join('')}</tr></thead>
        <tbody>${v.map((ln, i) => `<tr>${c.numerada ? `<td class="n">${i + 1}</td>` : ''}${cols.map(k => { const x = ln?.[k.id] ?? ''; return `<td data-rot="${esc(k.rotulo)}">${esc(k.tipo === 'escolha' ? rot(frmOps(k), x) : k.tipo === 'data' ? dia(x) : x)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`}</div>`; }).join('');
}

/* ---------------- mudar o que está escrito ---------------- */
function frmSet(id, v){ frm.dados[id] = v; frmSujo(); }
function frmAchaMembro(nome){ const n = norm(String(nome || '').trim()); return n ? (state.membros || []).find(m => norm(m.nome) === n) : null; }
function frmSetPessoa(id, nome){ const m = frmAchaMembro(nome);
  frm.dados[id] = String(nome || '').trim() ? { registro: m?.registro ?? null, nome: m ? m.nome : String(nome).trim() } : null; frmSujo(); }
function frmSetProjeto(id, pid){ const p = (state.projetos || []).find(x => x.id === pid);
  frm.dados[id] = p ? { id:p.id, codigo:p.codigo, nome:p.nome } : null; frmSujo(); }
function frmSetRedacao(id, k, v){
  const r = { ...(frm.dados[id] || {}) };
  if (k === 'nome'){ const m = frmAchaMembro(v); r.nome = m ? m.nome : String(v || '').trim(); r.registro = m?.registro ?? null; }
  else r.ia = String(v || '').trim();
  frm.dados[id] = r;
  const f = document.getElementById(`frm-f-${id}-frase`); if (f) f.textContent = frmFraseRedacao(r);
  frmSujo();
}
function frmMuda(id, i, k, v){
  const c = frmCampo(id), l = Array.isArray(frm.dados[id]) ? frm.dados[id] : (frm.dados[id] = []);
  if (c.tipo === 'lista') l[i] = v;
  else if (c.tipo === 'pessoas'){ const p = l[i] || (l[i] = {});
    if (k === 'nome'){ const m = frmAchaMembro(v); p.nome = v; p.registro = m?.registro ?? null; } else p.nota = v; }
  else { (l[i] || (l[i] = {}))[k] = v; }
  frmSujo();
}
function frmMais(id, novo, pos){
  const c = frmCampo(id), l = Array.isArray(frm.dados[id]) ? frm.dados[id] : (frm.dados[id] = []);
  const item = novo !== undefined ? novo : c.tipo === 'pessoas' ? { nome:'', nota:'' } : c.tipo === 'tabela' ? {} : '';
  l.splice(pos ?? l.length, 0, typeof item === 'object' && item ? { ...item } : item);
  frmRedesenha(id, pos ?? l.length - 1); frmSujo();
}
function frmTira(id, i){ const l = frm.dados[id]; if (!Array.isArray(l)) return; l.splice(i, 1); frmRedesenha(id);
  const el = document.getElementById('frm-c-' + id), x = el?.querySelectorAll('[aria-label^="Excluir"]'); (x?.[Math.min(i, x.length - 1)] || el?.querySelector('.frm-add button'))?.focus(); frmSujo(); }
function frmMove(id, i, d){ const l = frm.dados[id], j = i + d; if (!Array.isArray(l) || j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]]; frmRedesenha(id);
  const tr = document.getElementById('frm-c-' + id)?.querySelectorAll('.frm-tab tbody tr')[j]; (tr?.querySelector('.acs button:not([disabled])'))?.focus(); frmSujo(); }
function frmRedesenha(id, foco){
  const el = document.getElementById('frm-c-' + id); if (!el) return;
  el.innerHTML = frmMultiHTML(frmCampo(id));
  el.querySelectorAll('textarea').forEach(frmCrescer);
  if (foco != null){ const linhas = el.querySelectorAll('.frm-linhas > div, .frm-tab tbody tr');
    linhas[foco]?.querySelector('input, textarea, select')?.focus(); }
}

/* ---------------- o rascunho se salva sozinho ---------------- */
function frmSujo(){
  if (frm.meta?.fechado) return;
  frm.sujo = true; frm.erro = null; frmStatus();
  clearTimeout(frm.timer); frm.timer = setTimeout(frmGravar, 1200);
  frmFaltasAtualizar();
}
async function frmGravar(){
  clearTimeout(frm.timer);
  if (frm.meta?.fechado || !frm.t) return true;
  if (frm.salvando) await frm.salvando;
  if (!frm.sujo) return !frm.erro;
  frm.sujo = false; frmStatus('gravando');
  frm.salvando = sb.rpc('doc_formulario_salvar', { p_arquivo: frm.t.r.id, p_dados: frmCopia(frm.dados) })
    .then(({ data, error }) => {
      if (error || data?.status !== 'ok'){ frm.sujo = true; frm.erro = frmMotivo(data, error, 'O rascunho não foi salvo'); frmStatus(); return false; }
      frm.salvoEm = data.atualizado_em || new Date().toISOString(); frm.erro = null; frmStatus(); return true;
    }, e => { frm.sujo = true; frm.erro = e?.message || 'sem conexão'; frmStatus(); return false; })
    .finally(() => { frm.salvando = null; });
  return frm.salvando;
}
function frmStatus(estado){
  const el = $('#frm-status'); if (!el || frm.meta?.fechado) return;
  el.classList.toggle('ruim', !!frm.erro);
  el.textContent = frm.erro ? `O rascunho não foi salvo: ${frm.erro}` : estado === 'gravando' ? 'Salvando o rascunho…'
    : frm.sujo ? 'Alterações por salvar.'
    : frm.salvoEm ? `Rascunho salvo ${UI.quando(frm.salvoEm)}${frm.meta?.atualizado_nome && frm.origem === 'rascunho' && !frm.tocado ? ', por ' + frm.meta.atualizado_nome : ''}.` : '';
  if (estado === 'gravando') frm.tocado = true;
}

/* ---------------- o que falta ---------------- */
/* o que vai: sem linha em branco, sem pessoa sem nome */
function frmLimpo(d){
  const o = frmCopia(d);
  frmCampos().forEach(c => {
    const v = o[c.id];
    if (c.tipo === 'lista' && Array.isArray(v)) o[c.id] = v.map(x => String(x || '').trim()).filter(Boolean);
    if (c.tipo === 'pessoas' && Array.isArray(v)) o[c.id] = v.filter(p => String(p?.nome || '').trim())
      .map(p => ({ nome:String(p.nome).trim(), ...(p.registro != null ? { registro:p.registro } : {}), ...(String(p.nota || '').trim() ? { nota:String(p.nota).trim() } : {}) }));
    if (c.tipo === 'tabela' && Array.isArray(v)) o[c.id] = v.filter(ln => ln && Object.values(ln).some(x => String(x ?? '').trim()));
    if (typeof v === 'string') o[c.id] = c.tipo === 'paragrafo' ? v.replace(/\s+$/, '') : v.trim();
  });
  return o;
}
/* a mesma conta de doc_formulario_faltam() */
const frmVazio = v => v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length)
  || (typeof v === 'object' && !Array.isArray(v) && !String(v.nome || '').trim());
const frmFaltam = d => frmCampos().filter(c => c.obrigatorio && frmVazio(d[c.id]));
function frmFaltasAtualizar(){
  const el = $('#frm-faltam'); if (!el || frm.meta?.fechado) return;
  const falta = frmFaltam(frmLimpo(frm.dados)), tem = frmCampos().filter(c => c.obrigatorio).length;
  const html = falta.length ? `<p class="frm-falta"><b>${falta.length > 1 ? 'Faltam' : 'Falta'} ${falta.length}</b> de ${tem} obrigatórios</p>
      <ul>${falta.map(c => `<li><button type="button" onclick="frmIrA('${c.id}')">${esc(c.rotulo)}</button></li>`).join('')}</ul>`
    : tem ? `<p class="frm-pronto">${UI.ic('visto')}Obrigatórios preenchidos</p>` : '';
  if (el.frmHtml !== html){ el.frmHtml = html; el.innerHTML = html; }
  if (frm.faltou) frmMarcar(falta);
}
/* o erro fica no próprio campo, e some quando ele é preenchido */
function frmMarcar(falta){
  frmCampos().forEach(c => { const nao = falta.some(x => x.id === c.id); UI.erroNoCampo(`frm-f-${c.id}`, nao ? 'Preencha este campo.' : '', false);
    document.querySelector(`.frm-fld[data-campo="${c.id}"]`)?.classList.toggle('erro', nao); });
}
function frmIrA(id){ const cx = document.querySelector(`.frm-fld[data-campo="${id}"]`); if (!cx) return;
  (cx.querySelector('input, textarea, select, .frm-add button'))?.focus({ preventScroll:true }); cx.scrollIntoView({ block:'center', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }

/* ---------------- o PDF ---------------- */
function frmTitulo(d){
  const comp = frm.def.complemento ? DocNRO.preencher(frm.def.complemento, frm.def, d).trim() : null;
  return { comp, titulo: (frm.t.r.serie_titulo || frm.t.r.titulo) + (comp ? ' — ' + comp : (frm.t.r.complemento ? ' — ' + frm.t.r.complemento : '')) }; // auditar: ok, título de documento controlado (nome do arquivo)
}
function frmDocumento(d){
  const m = frm.meta, r = frm.t.r, reg = m.tipo === 'registro';
  return DocNRO.registro(frm.def, d, { codigo:r.codigo, rev: reg ? m.template_rev : frmProxRev(m.rev_vigente),
    emissor:m.emissor, titulo: frmTitulo(d).titulo, classe:m.classe, natureza:m.tipo,
    autor: state.perfil?.nome || nomeDe(state.perfil?.registro) || '', em: hojeISO() });
}
async function frmPrevia(){
  /* a janela abre no clique; o PDF chega depois */
  const janela = window.open('', '_blank');
  try{ janela?.document.write('<p style="font:14px system-ui;margin:24px">Gerando o PDF…</p>'); }catch(e){}
  try{
    await frmGravar();
    await precisaDocNRO();
    DocNRO.abrir(frmDocumento(frmLimpo(frm.dados)), janela);
  }catch(e){ try{ janela?.close(); }catch(_){} falha(e, 'O PDF não foi gerado'); }
}

/* ---------------- enviar para revisão ---------------- */
function frmRelacionados(){ const t = frm.t;
  return [...(t.pais || []).map(x => ({ x, lado:'pai' })), ...(t.filhos || []).map(x => ({ x, lado:'filho' }))].filter(({ x }) => x.status !== 'obsoleto'); }
async function frmEnviarModal(){
  await NRO.ocupado($('#frm-enviar'), frmGravar);
  const falta = frmFaltam(frmLimpo(frm.dados));
  if (falta.length){ frm.faltou = true; frmFaltasAtualizar(); return frmIrA(falta[0].id); }
  const r = frm.t.r, m = frm.meta, reg = m.tipo === 'registro', rev = reg ? null : frmProxRev(m.rev_vigente), rels = frmRelacionados(); frm.decisoes = {};
  NRO.janela(`<h3>${esc(reg ? `Enviar o registro ${r.codigo}` : `Enviar a Rev. ${rev} de ${r.codigo}`)}</h3>
    <p>${reg ? 'O registro' : `A Rev. ${esc(rev)}`} fica pendente até a aprovação de ${esc(frmRevisores(r))}, por outra pessoa. ${reg ? 'Aprovado, o registro não se altera.' : m.rev_vigente ? `Até lá, vale a Rev. ${esc(m.rev_vigente)}.` : ''}</p>
    <div class="frm-jan">
      ${reg ? '' : UI.campo({ id:'fe-mud', rotulo:'Mudanças', opcional:!m.rev_vigente, linhas:3, exemplo:m.rev_vigente ? 'Resultado do passo 4 e conclusão.' : 'Versão inicial.' })}
      ${rels.length ? `<div class="n-tit"><h4 class="n-rot">Arquivos relacionados</h4>${UI.info('A resposta de cada um fica no histórico da revisão.', 'Sobre arquivos relacionados')}</div>
        <div class="arq-conf" id="fe-conf">${rels.map(({ x, lado }) => `<div class="n-miolo arq-conf-l" id="fe-rel-${esc(x.id)}">
          <span class="tx"><b><span class="cd">${esc(x.codigo)}</span>, ${lado}</b><small>${esc(x.titulo)}</small></span>
          ${UI.escolhas({ nome:`fe-rel-${x.id}`, rotulo:`Conferência de ${x.codigo}`, itens:[['revisado', 'Revisado junto'], ['sem_mudanca', 'Sem mudança']], aoMudar:`frmDecide('${x.id}', this.value)` })}</div>`).join('')}</div>` : ''}
      <p class="n-erro" id="fe-erro" role="alert"></p>
      <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button type="button" class="btn solid" id="fe-btn" onclick="frmEnviar()">Enviar para revisão</button></div></div>`, { tamanho:rels.length ? 'larga' : '', persistente:true });
}
function frmDecide(id, d){ frm.decisoes[id] = d; document.getElementById('fe-rel-' + id)?.classList.remove('falta'); if ($('#fe-erro')) $('#fe-erro').textContent = ''; }
const frmNomeSeguro = n => String(n || 'registro.pdf').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'registro.pdf';
async function frmEnviar(){
  const r = frm.t.r, m = frm.meta, reg = m.tipo === 'registro', mud = $('#fe-mud')?.value.trim() || '', erro = $('#fe-erro'), bt = $('#fe-btn');
  if (bt.getAttribute('aria-busy')) return;
  const diz = x => { if (erro.isConnected) erro.textContent = x; else toast(x, true); }; diz('');
  if (!reg && !UI.erroNoCampo('fe-mud', m.rev_vigente && !mud ? 'Informe o que mudou nesta revisão.' : '')) return;
  const rels = frmRelacionados(), faltam = rels.filter(({ x }) => !frm.decisoes[x.id]);
  if (faltam.length){ faltam.forEach(({ x }) => document.getElementById('fe-rel-' + x.id)?.classList.add('falta'));
    document.querySelector('.arq-conf-l.falta input')?.focus(); return diz(`Responda sobre ${faltam.map(({ x }) => x.codigo).join(', ')}.`); }
  await NRO.ocupado(bt, async () => {
    let caminho = null; const limpar = () => { const c = caminho; caminho = null; return c ? sb.storage.from('arquivos').remove([c]).catch(() => {}) : null; };
    try{
      await frmGravar();
      await precisaDocNRO();
      const d = frmLimpo(frm.dados), doc = frmDocumento(d), blob = DocNRO.blob(doc);
      caminho = `${r.id}/${crypto.randomUUID()}/${frmNomeSeguro(doc.__nome)}`;
      const up = await sb.storage.from('arquivos').upload(caminho, blob, { contentType:'application/pdf', upsert:false });
      if (up.error){ caminho = null; throw new Error(/row-level|policy|unauthorized|403/i.test(up.error.message || '') ? 'você não envia arquivos para este código' : up.error.message); }
      const { data, error } = await sb.rpc('doc_formulario_enviar', { p: {
        arquivo_id: r.id, caminho, nome_original: doc.__nome, tamanho: blob.size, mudancas: mud || null,
        relacionados: rels.map(({ x }) => ({ arquivo_id: x.id, decisao: frm.decisoes[x.id] })), dados: d } });
      if (error) throw error;
      if (data?.status !== 'ok'){
        await limpar(); const lista = (data?.faltam || []).join(', ');
        return diz(data?.status === 'faltam' ? `Falta preencher: ${lista}.` : data?.status === 'conferir_relacionados' ? `Confira também ${lista}. Feche e envie de novo.` : frmMotivo(data, null, 'A versão não foi enviada'));
      }
      caminho = null;
      /* o complemento do título acompanha o que foi escrito (a ata "de abril", o teste "da bancada 2") */
      const { comp } = frmTitulo(d);
      if (comp && comp !== (r.complemento || '')) await sb.rpc('doc_arquivo_editar', { p: { id: r.id, titulo: comp } }).catch(() => {});
      bt.closest('dialog')?.close();
      frm.sujo = false; clearTimeout(frm.timer);
      toast(`${data.rev ? 'Rev. ' + data.rev + ' enviada' : 'Registro enviado'}. ${frmRevisores(r)} recebeu o aviso para revisar.`);
      if (frm.depois) await frm.depois();
      location.hash = '#/arquivos/' + r.codigo;
    }catch(e){ limpar(); console.error(e); diz(`A versão não foi enviada: ${e?.message || 'sem conexão'}. Tente de novo.`); }
  });
}

/* ============================================================
   CONFIGURAÇÕES › FORMULÁRIOS (o PMO)
   A definição é um JSON: os campos e, se a série quiser, como se
   imprimem. A tela confere o que dá para conferir aqui; o banco
   confere de novo (doc_formulario_problemas) antes de gravar.
   ============================================================ */
const frmCod = s => `NRO-${s.prefixo}-${String(s.sn).padStart(3, '0')}`;
const frmCabeca = s => frm.cfg.rol.find(r => r.serie_id === s.id && r.pn == null);
function frmConfig(series, rol, op = {}){
  frm.cfg = { series, rol, emissores: op.emissores || [], depois: op.depois || null };
  const el = $('#cfg-corpo'); if (!el) return;
  const comPN = series.filter(s => s.multiplo), fora = comPN.filter(s => s.pn_origem), tem = s => s.formulario ? 'Com formulário' : 'Sem formulário';
  const linhas = [...comPN.filter(s => s.formulario && !s.pn_origem), ...comPN.filter(s => !s.formulario && !s.pn_origem)];
  const velho = s => { const c = frmCabeca(s); return !!(s.formulario?.rev && c?.rev_vigente && s.formulario.rev !== c.rev_vigente); };
  el.innerHTML = UI.tabela({ id:'frm-series', rotulo:'Séries com PN', linhas, chave:s => s.id, nomeDe:frmCod, porVez:100, conta:['série', 'séries'], abrir:s => frmCfgEditar(s.id), grupo:tem,
      busca:{ exemplo:'Código ou título', texto:s => frmCod(s) + ' ' + s.titulo },
      colunas:[
        { chave:'titulo', nome:'Série', cel:'nome', ordena:false, valor:s => s.titulo, html:s => `<b>${esc(arqTitulo(s.titulo))}</b>` },
        { chave:'cod', nome:'Código', largura:'140px', ordena:false, valor:frmCod, html:s => `<span class="cod">${frmCod(s)}</span>` },
        { chave:'campos', nome:'Campos', num:true, cel:'rot', ordena:false, valor:s => s.formulario ? (s.formulario.campos || []).length : '' },
        { chave:'rev', nome:'Feito para', cel:'rot', ordena:false, valor:s => s.formulario?.rev ? 'Rev. ' + s.formulario.rev : '' },
        { chave:'tpl', nome:'Template em vigor', cel:'rot', ordena:false, valor:s => frmCabeca(s)?.rev_vigente ? 'Rev. ' + frmCabeca(s).rev_vigente : 'Sem revisão',
          html:s => { const v = frmCabeca(s)?.rev_vigente; return velho(s) ? UI.estado('espera', 'Rev. ' + v, { tom:'atencao' }) : v ? 'Rev. ' + esc(v) : '<span class="dim">Sem revisão</span>'; } }],
      acoes:s => [{ texto:s.formulario ? 'Editar' : 'Criar o formulário', icone:s.formulario ? 'editar' : 'mais', fazer:() => frmCfgEditar(s.id) },
        s.formulario && { texto:'Ver como fica', icone:'ver', fazer:() => frmCfgPrevia(s.id) }, { texto:'Abrir o arquivo', icone:'documento', href:'#/arquivos/' + frmCod(s) }].filter(Boolean),
      vazio:{ titulo:'Nenhuma série com PN.' } })
    + (fora.length ? `<p class="n-ajuda frm-fora">PNs fora do rol, sem formulário: ${fora.map(s => `<a href="#/arquivos/${frmCod(s)}">${frmCod(s)}</a>`).join(', ')}.</p>` : '');
}
/* dados de exemplo, para ver como a definição imprime */
function frmExemplo(def){
  const eu = frmEu(), d = {};
  (def.campos || []).forEach(c => {
    const ops = frmOps(c);
    d[c.id] = { texto: c.exemplo || c.rotulo, paragrafo: c.exemplo || `${c.rotulo}: texto de exemplo.`,
      data: hojeISO(), hora: '14:00', numero: '1', escolha: ops[0]?.valor || '', membro: eu,
      projeto: (state.projetos || [])[0] ? { id:state.projetos[0].id, codigo:state.projetos[0].codigo, nome:state.projetos[0].nome } : null,
      pessoas: [{ ...eu, nota: c.exemplo_nota || '' }, { nome:'Fulano de Tal', nota:'' }],
      lista: [c.exemplo || 'Primeiro item', 'Segundo item'],
      tabela: [0, 1].map(i => Object.fromEntries((c.colunas || []).map(k => [k.id, k.tipo === 'escolha' ? (frmOps(k)[i]?.valor || '') : `${k.rotulo} ${i + 1}`]))),
      redacao: { ...eu, ia:'' } }[c.tipo] ?? '';
  });
  return d;
}
async function frmCfgPrevia(id, defTexto){
  const s = frm.cfg.series.find(x => x.id === id); if (!s) return;
  let def = s.formulario;
  if (defTexto != null){ try { def = JSON.parse(defTexto); } catch(e){ return toast('O JSON tem erro: ' + e.message, true); } }
  const janela = window.open('', '_blank');
  try{
    await precisaDocNRO();
    const c = frmCabeca(s);
    const cod = frmCod(s) + '-?';
    const em = frm.cfg.emissores.find(e => e.prefixo === s.prefixo);
    const dados = frmExemplo(def);
    const comp = def.complemento ? DocNRO.preencher(def.complemento, def, dados) : '';
    const doc = DocNRO.registro(def, dados, { codigo:cod, rev: s.tipo === 'registro' ? c?.rev_vigente : 'A', emissor: em?.nome || s.prefixo,
      titulo: s.titulo + (comp ? ': ' + comp : ''), classe:s.classe, natureza:s.tipo, autor:'exemplo', em:hojeISO() });
    DocNRO.abrir(doc, janela);
  }catch(e){ try{ janela?.close(); }catch(_){} falha(e, 'O exemplo não foi gerado'); }
}
function frmCfgEditar(id){
  const s = frm.cfg.series.find(x => x.id === id); if (!s) return;
  const c = frmCabeca(s), modelos = frm.cfg.series.filter(x => x.formulario && x.id !== id);
  const base = s.formulario || { versao:1, rev: c?.rev_vigente || 'A', titulo: frmTituloFrase(s.titulo), complemento:'{assunto}',
    campos:[{ id:'assunto', rotulo:'Assunto', tipo:'texto', obrigatorio:true }, { id:'data', rotulo:'Data', tipo:'data', obrigatorio:true, padrao:'hoje' },
      { id:'texto', rotulo:'Texto', tipo:'paragrafo', obrigatorio:true }] };
  NRO.janela(`<h3>Formulário de ${esc(frmCod(s))}</h3>
    <p>${esc(arqTitulo(s.titulo))}, ${c?.rev_vigente ? `template na Rev. ${esc(c.rev_vigente)}` : 'template sem revisão em vigor'}</p>
    <div class="frm-jan">
      ${modelos.length ? `<div class="frm-modelo"><span class="n-rot">Copiar de</span>${modelos.map(x =>
        `<button type="button" class="btn mini" onclick="frmCfgCopiar('${esc(x.id)}', '${esc(c?.rev_vigente || '')}')">${esc(frmCod(x))}</button>`).join('')}</div>` : ''}
      ${UI.campo({ id:'fc-json', rotulo:'Definição em JSON', linhas:18, valor:JSON.stringify(base, null, 2), extra:{ class:'frm-json', spellcheck:'false', oninput:'frmCfgConferir()' } })}
      <div id="fc-probs" role="status"></div>
      <details class="n-miolo frm-ajuda"><summary>Gramática da definição</summary>${frmAjudaHTML()}</details>
      <div class="n-acoes">
        ${s.formulario ? `<button type="button" class="btn perigo" onclick="frmCfgSalvar('${esc(id)}', true)">Excluir</button>` : ''}
        <button type="button" class="btn" data-fecha="">Cancelar</button>
        <button type="button" class="btn" onclick="frmCfgPrevia('${esc(id)}', $('#fc-json').value)">${UI.ic('ver')}Ver como fica</button>
        <button type="button" class="btn solid" id="fc-btn" onclick="frmCfgSalvar('${esc(id)}')">Salvar</button></div></div>`, { tamanho:'larga', persistente:true });
  frmCfgConferir();
}
function frmCfgCopiar(de, rev){
  const s = frm.cfg.series.find(x => x.id === de); if (!s?.formulario) return;
  const f = frmCopia(s.formulario); if (rev) f.rev = rev;
  $('#fc-json').value = JSON.stringify(f, null, 2); frmCfgConferir();
}
const frmTituloFrase = t => { const s = String(t || '').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
/* o que se confere aqui; o banco confere de novo */
function frmProblemas(f){
  const p = [];
  if (!f || typeof f !== 'object' || Array.isArray(f)) return ['A definição precisa ser um objeto.'];
  if (!Array.isArray(f.campos) || !f.campos.length) return ['O formulário não tem nenhum campo.'];
  if (!String(f.titulo || '').trim()) p.push('Falta o título do documento.');
  const ids = [];
  f.campos.forEach((c, i) => {
    const n = i + 1;
    if (!/^[a-z][a-z0-9_]{0,40}$/.test(c?.id || '')) p.push(`Campo ${n}: identificador inválido (letras minúsculas, números e _).`);
    else if (ids.includes(c.id)) p.push(`Campo ${n}: identificador repetido (${c.id}).`); else ids.push(c.id);
    if (!FRM_TIPOS[c?.tipo]) p.push(`Campo ${n}: tipo desconhecido (${c?.tipo || 'vazio'}).`);
    if (!String(c?.rotulo || '').trim()) p.push(`Campo ${n}: falta o rótulo.`);
    if (c?.tipo === 'escolha' && !(Array.isArray(c.opcoes) && c.opcoes.length)) p.push(`Campo ${n}: escolha sem opções.`);
    if (c?.tipo === 'tabela'){
      if (!(Array.isArray(c.colunas) && c.colunas.length)) p.push(`Campo ${n}: tabela sem colunas.`);
      else if (c.colunas.some(k => !/^[a-z][a-z0-9_]{0,40}$/.test(k?.id || '') || !String(k?.rotulo || '').trim()))
        p.push(`Campo ${n}: coluna sem identificador ou sem rótulo.`);
    }
  });
  if ('impressao' in f){
    if (!Array.isArray(f.impressao)) p.push('A impressão precisa ser uma lista de blocos.');
    else f.impressao.forEach((b, i) => {
      if (!['ficha','secao','texto','campo'].includes(b?.tipo)) p.push(`Impressão, bloco ${i + 1}: tipo desconhecido (${b?.tipo || 'vazio'}).`);
      if (b?.tipo === 'campo' && !ids.includes(b.campo)) p.push(`Impressão, bloco ${i + 1}: o campo ${b.campo || 'vazio'} não existe.`);
      if (b?.tipo === 'secao' && (b.campos || []).some(x => !ids.includes(x))) p.push(`Impressão, bloco ${i + 1}: a seção cita um campo que não existe.`);
      const txt = b?.tipo === 'texto' ? b.texto : b?.tipo === 'ficha' ? JSON.stringify(b.linhas || []) : '';
      (String(txt || '').match(/\{([a-z][a-z0-9_]*)/g) || []).map(x => x.slice(1)).filter(x => !ids.includes(x))
        .forEach(x => p.push(`Impressão, bloco ${i + 1}: {${x}} não é um campo.`));
    });
  }
  ['cabecalho', 'complemento'].forEach(k => (String(f[k] || '').match(/\{([a-z][a-z0-9_]*)/g) || []).map(x => x.slice(1))
    .filter(x => !ids.includes(x)).forEach(x => p.push(`${k === 'cabecalho' ? 'O cabeçalho' : 'O complemento'}: {${x}} não é um campo.`)));
  return p;
}
const frmProbsHTML = l => UI.nota('atencao', `<ul class="frm-probs">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`);
function frmCfgConferir(){
  const el = $('#fc-probs'), txt = $('#fc-json')?.value; if (!el) return null;
  UI.erroNoCampo('fc-json', '', false);
  let f; try { f = JSON.parse(txt); } catch(e){ el.innerHTML = frmProbsHTML([`O JSON tem erro: ${e.message}`]); return null; }
  const p = frmProblemas(f);
  el.innerHTML = p.length ? frmProbsHTML(p) : `<p class="frm-pronto">${UI.ic('visto')}${f.campos.length} ${f.campos.length === 1 ? 'campo' : 'campos'}, sem erros</p>`;
  return p.length ? null : f;
}
async function frmCfgSalvar(id, tirar){
  const s = frm.cfg.series.find(x => x.id === id), jan = $('#fc-json')?.closest('dialog'); let f = null;
  if (tirar){
    if (!await NRO.perguntar({ titulo:`Excluir o formulário de ${frmCod(s)}?`, texto:'Os PNs voltam a ser feitos com o template baixado. Os rascunhos em andamento ficam guardados e só abrem com um formulário novo.', botao:'Excluir', perigo:true })) return;
  } else { f = frmCfgConferir(); if (!f) return UI.erroNoCampo('fc-json', 'Corrija a definição antes de salvar.'); }
  await NRO.ocupado(tirar ? jan?.querySelector('.perigo') : $('#fc-btn'), async () => {
    const { data, error } = await sb.rpc('doc_formulario_definir', { p: { serie_id: id, formulario: f } });
    if (error || data?.status !== 'ok'){
      if (data?.status === 'invalido' && $('#fc-probs')) $('#fc-probs').innerHTML = frmProbsHTML(data.problemas || []);
      return UI.erroNoCampo('fc-json', data?.status === 'invalido' ? 'O banco recusou a definição. Corrija os pontos abaixo.' : frmMotivo(data, error, 'O formulário não foi salvo'));
    }
    jan?.close(); toast(tirar ? 'Formulário excluído.' : 'Formulário salvo.');
    if (frm.cfg.depois) await frm.cfg.depois();
  });
}
function frmAjudaHTML(){
  return `<div class="frm-ajuda-c">
    <p><b>No topo:</b> <code>titulo</code> (nome do documento), <code>rev</code> (revisão do template a que o formulário corresponde), <code>cabecalho</code> (departamento; sem ele, o emissor),
      <code>complemento</code> (o que segue o nome da série no título do PN) e <code>numerar_linhas</code> (como na ata).</p>
    <p><b><code>campos</code>:</b> <code>id</code>, <code>rotulo</code>, <code>tipo</code> e, opcionais, <code>obrigatorio</code>, <code>secao</code> (agrupa na tela), <code>ajuda</code>, <code>exemplo</code> e
      <code>padrao</code> (<code>"hoje"</code>, <code>"agora"</code>, <code>"eu"</code>). Tipos:</p>
    <ul>${Object.entries(FRM_TIPOS).map(([k, v]) => `<li><code>${k}</code>: ${esc(v)}</li>`).join('')}</ul>
    <p><code>escolha</code> leva <code>opcoes</code> (texto, ou <code>{"valor","rotulo","simbolo"}</code>; os símbolos são ok, x, ~ e -) e, com <code>"livre": true</code>, aceita outro valor.
      <code>tabela</code> leva <code>colunas</code> (<code>id</code>, <code>rotulo</code>, <code>tipo</code>, <code>largura</code>) e <code>numerada</code>. <code>pessoas</code> leva <code>nota</code> (nome da segunda coluna).</p>
    <p><b><code>impressao</code></b>, opcional: sem ela, os campos curtos vão para uma ficha e os longos viram seções. Blocos: <code>texto</code> (frase com campos: <code>{data}</code> escreve o valor,
      <code>{hora?, às }</code> escreve ", às " só se houver hora), <code>campo</code> (lista ou texto longo, com <code>marcador</code>, <code>pontuacao</code> e <code>final</code>), <code>ficha</code>
      (<code>linhas</code> de rótulo e valor) e <code>secao</code> (<code>titulo</code>, <code>instrucao</code>, <code>campos</code>, <code>moldura</code>, <code>layout: "chave-valor"</code>, <code>colunas</code>,
      <code>legenda</code>).</p></div>`;
}
