/* ============================================================
   TREINAMENTOS: O EDITOR, o rascunho de uma revisão
   Os dados (título, resumo, carga horária, nota, validade, responsável)
   valem na hora; o conteúdo (os módulos) mora no rascunho e só vale
   ao publicar. Grava sozinho, dois segundos e meio depois da última
   mudança. Chega com a gestão e o formato de texto (TRE_PARTES, em
   mod-treinamentos.js).
   ============================================================ */
const treRevOrd = r => !r ? 0 : [...r].reduce((s, c) => s * 26 + (c.charCodeAt(0) - 64), 0);
function treRevLetra(n){ let s = ''; while (n > 0){ n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); } return s; }
const treProxLetra = () => treRevLetra(Math.max(treRevOrd(treino.ed.t.revisao_atual),
  ...treino.ed.revs.map(r => treRevOrd(r.revisao))) + 1);
function treMetaDe(t){
  return { titulo:t.titulo || '', resumo:t.resumo || '', categoria:t.categoria || '',
    carga_horaria_min:t.carga_horaria_min ?? '', nota_minima:t.nota_minima ?? '', validade_meses:t.validade_meses ?? '',
    responsavel:t.responsavel ?? '' };
}
async function treEditor(cod){
  const vez = treino.vez;
  treCarregando(UI.cab({ voltar:['Gestão de treinamentos', '#/treinamentos/config'], titulo:cod }));
  const { data:t, error } = await sb.from('treinamentos').select('*').eq('codigo', cod).maybeSingle();
  if (!treAqui(vez)) return;
  if (error) return treFaltaBanco(error);
  if (!t) return treNaoAchou(cod);
  const [rv, at] = await Promise.all([
    sb.from('treinamento_revisoes').select('*').eq('treinamento_id', t.id).order('criado_em'),
    sb.from('treinamento_atribuicoes').select('grupo_id,obrigatorio').eq('treinamento_id', t.id)]);
  if (!treAqui(vez)) return;
  const revs = rv.data || [];
  const rasc = revs.find(r => r.status === 'rascunho') || null, pub = revs.find(r => r.status === 'publicada') || null;
  const conteudo = JSON.parse(JSON.stringify((rasc || pub)?.conteudo || { modulos:[] }));
  if (!Array.isArray(conteudo.modulos)) conteudo.modulos = [];
  const meta = treMetaDe(t);
  treino.ed = { t, revs, rasc, pub, conteudo, meta, metaOrig: JSON.stringify(treMetaPayload(meta)),
    notas: rasc?.notas || '', atrib: (at.data || []).map(a => ({ k: a.grupo_id == null ? 'todos' : String(a.grupo_id), obrigatorio: a.obrigatorio })),
    atribSujo:false, abertos: new Set(conteudo.modulos.length ? [conteudo.modulos[0].id] : []), vendo: new Set(),
    sujoM:false, sujoC:false, salvando:null, salvoEm: rasc?.atualizado_em || null };
  treEdDesenhar();
}
function treMetaPayload(m){
  const n = v => v === '' || v == null ? '' : String(parseInt(v, 10) || '');
  return { titulo:String(m.titulo || '').trim(), resumo:m.resumo || '', categoria:m.categoria || '',
    carga_horaria_min:n(m.carga_horaria_min), nota_minima:n(m.nota_minima), validade_meses:n(m.validade_meses), responsavel:n(m.responsavel) };
}
/* o que está aberto e o que está valendo: muda quando o rascunho nasce */
function treEdEstado(){
  const { t, rasc } = treino.ed, letra = treProxLetra();
  return !t.revisao_atual ? 'Rascunho, ainda não publicado.'
    : rasc ? `Rascunho da Rev. ${letra}. A Rev. ${t.revisao_atual} vale até a publicação.` : `Rev. ${t.revisao_atual} ${t.status === 'arquivado' ? 'arquivada' : 'em vigor'}.`;
}
function treEdDesenhar(){
  const ed = treino.ed, t = ed.t, letra = treProxLetra();
  const num = (id, rotulo, campo, op = {}) => UI.campo({ id, rotulo, tipo:'number', valor:ed.meta[campo], ...op, extra:{ min:1, ...op.extra, oninput:`treEdMeta('${campo}',this.value)` } });
  $('#main').innerHTML = UI.cab({ voltar:t.revisao_atual ? ['Treinamento', '#/treinamentos/' + t.codigo] : ['Gestão de treinamentos', '#/treinamentos/config'], id:'tre-ed-h1', titulo:ed.meta.titulo || 'Sem título', guia:treEdEstado(),
      meta:[treCod(t.codigo), '<span class="tre-ed-status" id="tre-ed-st" role="status"></span>'],
      acoes:[`<button type="button" class="btn ghost" onclick="trePrevia(0)">${UI.ic('ver')}Pré-visualizar</button>`,
        `<button type="button" class="n-bic" id="tre-ed-mais" aria-label="Mais ações" aria-haspopup="menu" aria-expanded="false" onclick="NRO.menu(this, treEdMenu())">${UI.ic('opcoes')}</button>`,
        `<button type="button" class="btn solid" onclick="treEdPublicarModal()">Publicar a Rev. ${letra}</button>`] })
    + `<div class="n-objeto tre-ed"><div>
        <div id="tre-ed-mods">${treEdModsHTML()}</div>
        <button type="button" class="btn ghost" id="tre-ed-addmod" onclick="treEdAddModulo()">${UI.ic('mais')}Adicionar módulo</button></div>
      <aside class="n-lateral">
        <section class="n-secao" id="tre-ed-prob"></section>
        ${UI.secao({ titulo:'Dados', info:'Valem assim que salvos, sem publicar uma revisão.', corpoHtml:`
          ${UI.campo({ id:'te-titulo', rotulo:'Título', valor:ed.meta.titulo, extra:{ oninput:"treEdMeta('titulo',this.value)" } })}
          ${UI.campo({ id:'te-resumo', rotulo:'Resumo', linhas:3, valor:ed.meta.resumo, extra:{ oninput:"treEdMeta('resumo',this.value)" } })}
          <div class="tre-dois">
            ${UI.campo({ id:'te-cat', rotulo:'Categoria', valor:ed.meta.categoria, extra:{ list:'tre-cats', oninput:"treEdMeta('categoria',this.value)" } })}
            ${num('te-carga', 'Carga horária (min)', 'carga_horaria_min')}
            ${num('te-nota', 'Nota mínima (%)', 'nota_minima', { exemplo:`${treino.cfg?.nota_minima ?? state.treCfg?.nota_minima ?? 70}, o padrão`, extra:{ min:0, max:100 } })}
            ${num('te-val', 'Validade (meses)', 'validade_meses', { exemplo:'Não vence', extra:{ max:120 } })}</div>
          ${UI.campo({ id:'te-resp', rotulo:'Responsável', valor:ed.meta.responsavel, extra:{ onchange:"treEdMeta('responsavel',this.value)" },
            opcoes:[['', 'Sem responsável'], ...state.membros.filter(m => !['Desligado', 'Egresso'].includes(m.status) || m.registro === t.responsavel).map(m => [m.registro, m.nome])] })}
          ${treDatalistCats()}` })}
        <section class="n-secao" id="tre-ed-atr">${treEdAtribHTML()}</section>
        ${UI.secao({ titulo:`Mudanças da Rev. ${letra}`, info:'O texto aparece na página do treinamento quando a revisão é publicada.', corpoHtml:`<textarea id="te-notas" rows="3" aria-label="Mudanças da Rev. ${letra}" placeholder="${t.revisao_atual ? 'Vídeo novo no módulo 2' : 'Versão inicial'}" oninput="treino.ed.notas=this.value;treEdSujo('c')">${esc(ed.notas)}</textarea>` })}
        ${treEdRevisoesHTML()}
      </aside></div>`;
  treEdStatus(); treEdProblemasDesenhar();
}
/* o que se faz de vez em quando fica no menu, e só o que vale para o estado de agora */
function treEdMenu(){
  const { t, rasc } = treino.ed;
  return [{ texto:'Importar texto', icone:'subir', fazer:treImportarModal }, { texto:'Exportar texto', icone:'baixar', fazer:treExportar },
    t.revisao_atual && { texto:'Acompanhamento', icone:'pessoas', href:`#/treinamentos/${t.codigo}/acompanhamento` },
    t.revisao_atual && { texto:'Abrir o treinamento', icone:'ver', href:'#/treinamentos/' + t.codigo }, '-',
    rasc && t.revisao_atual && { texto:'Descartar o rascunho', icone:'desfazer', fazer:treEdDescartar, perigo:true },
    t.revisao_atual && (t.status === 'arquivado' ? { texto:'Desarquivar', icone:'arquivar', fazer:() => treEdArquivar(false) } : { texto:'Arquivar', icone:'arquivar', fazer:() => treEdArquivar(true) }),
    !t.revisao_atual && { texto:'Excluir o treinamento', icone:'excluir', fazer:treEdExcluir, perigo:true }].filter(Boolean);
}
function treEdRevisoesHTML(){
  const rs = treino.ed.revs.filter(r => r.revisao).sort((a, b) => treRevOrd(b.revisao) - treRevOrd(a.revisao));
  return rs.length ? UI.secao({ titulo:'Revisões', corpoHtml:`<ol class="tre-revs">${rs.map(r => `<li><div><b>Rev. ${esc(r.revisao)}</b>${r.status === 'publicada' ? UI.estado('aprovado', 'Em vigor') : ''}</div>
    <small>${esc([r.publicado_em && UI.dataCurta(r.publicado_em), r.publicado_nome, r.exige_refazer && r.revisao !== 'A' && 'todos refazem'].filter(Boolean).join(', '))}</small>
    ${r.notas ? `<p>${esc(r.notas)}</p>` : ''}</li>`).join('')}</ol>` }) : '';
}
function treEdStatus(){
  const el = $('#tre-ed-st'), ed = treino.ed; if (!el || !ed) return;
  const sujo = ed.sujoM || ed.sujoC;
  el.className = 'tre-ed-status' + (sujo ? ' sujo' : '');
  el.textContent = ed.salvando ? 'Salvando' : sujo ? 'Alterações não salvas'
    : ed.salvoEm ? `Salvo às ${UI.hora(ed.salvoEm)}` : 'Sem alterações';
}
function treEdSujo(qual){
  const ed = treino.ed; if (!ed) return;
  if (qual === 'm') ed.sujoM = true; else ed.sujoC = true;
  treEdStatus();
  clearTimeout(ed.timer); ed.timer = setTimeout(treEdSalvar, 2500);
  clearTimeout(ed.tp); ed.tp = setTimeout(treEdProblemasDesenhar, 350);
}
async function treEdSalvar(){
  const ed = treino.ed; if (!ed) return true;
  clearTimeout(ed.timer);
  if (ed.salvando){ ed.denovo = true; return ed.salvando; }
  if (!ed.sujoM && !ed.sujoC) return true;
  ed.salvando = (async () => {
    let ok = true;
    const meta = treMetaPayload(ed.meta), mj = JSON.stringify(meta);
    if (ed.sujoM){
      ed.sujoM = false;
      if (mj !== ed.metaOrig){
        if (!meta.titulo){ ok = false; ed.sujoM = true; UI.erroNoCampo('te-titulo', 'Informe o título.', false); }
        else {
          const { data, error } = await sb.rpc('treinamento_salvar', { p: { id: ed.t.id, ...meta } });
          if (error || data?.status !== 'ok'){ ok = false; ed.sujoM = true; toast(motivoRPC(data, error, 'Não foi possível salvar os dados'), true); }
          else { ed.metaOrig = mj; Object.assign(ed.t, { titulo:meta.titulo }); }
        }
      }
    }
    if (ed.sujoC){
      ed.sujoC = false;
      const { data, error } = await sb.rpc('treinamento_rascunho_salvar', { p_id: ed.t.id, p_conteudo: ed.conteudo, p_notas: ed.notas || '' });
      if (error || data?.status !== 'ok'){ ok = false; ed.sujoC = true; toast(motivoRPC(data, error, 'Não foi possível salvar o rascunho'), true); }
      else if (!ed.rasc){ ed.rasc = { id: data.revisao_id, status:'rascunho' }; ed.revs.push(ed.rasc); treEdDesenharCabeca(); }
    }
    if (ok) ed.salvoEm = new Date().toISOString();
    return ok;
  })();
  treEdStatus();
  const r = await ed.salvando;
  ed.salvando = null; treEdStatus();
  if (ed.denovo){ ed.denovo = false; if (ed.sujoM || ed.sujoC) return treEdSalvar(); }
  return r;
}
/* o rascunho acabou de nascer: o topo passa a dizer "rascunho da Rev. X" */
function treEdDesenharCabeca(){
  const guia = $('#main .n-cab .n-guia');
  if (treino.ed && $('#tre-ed-h1') && guia) guia.textContent = treEdEstado();
}
function treEdMeta(k, v){
  treino.ed.meta[k] = v;
  if (k === 'titulo'){ const h = $('#tre-ed-h1'); if (h) h.textContent = v || 'Sem título'; if (v.trim()) UI.erroNoCampo('te-titulo', '', false); }
  treEdSujo('m');
}
function treEdProblemasDesenhar(){
  const el = $('#tre-ed-prob'); if (!el || !treino.ed) return;
  const p = treProblemas(treino.ed.conteudo);
  el.innerHTML = `<div class="n-secao-topo"><h2>Pendências para publicar</h2>${p.length ? `<span class="tre-conta">${p.length}</span>` : ''}</div>`
    + (p.length ? `<ul class="tre-probs">${p.slice(0, 14).map(x => `<li>${esc(x)}</li>`).join('')}${p.length > 14 ? `<li>E mais ${p.length - 14}.</li>` : ''}</ul>`
      : UI.estado('aprovado', 'Nenhuma pendência'));
}

/* ---------------- os módulos ---------------- */
const treEdM = i => treino.ed.conteudo.modulos[i];
function treEdModsHTML(){
  const ms = treino.ed.conteudo.modulos;
  return ms.length ? ms.map(treEdModHTML).join('') : `<div class="n-superficie tre-ed-nada">${UI.vazio({ titulo:'Nenhum módulo.', acaoHtml:`<button type="button" class="btn ghost" onclick="treImportarModal()">${UI.ic('subir')}Importar texto</button>` })}</div>`;
}
function treEdRedesenharMods(){ const el = $('#tre-ed-mods'); if (el) el.innerHTML = treEdModsHTML(); }
const treBic = (icone, rotulo, fazer, extra = '') => `<button type="button" class="n-bic p" aria-label="${esc(rotulo)}" data-dica="${esc(rotulo)}" onclick="${esc(fazer)}"${extra}>${UI.ic(icone)}</button>`;
const treMais = (fazer, texto) => `<button type="button" class="btn ghost mini" onclick="${esc(fazer)}">${UI.ic('mais')}${texto}</button>`;
function treEdModHTML(m, i){
  const ed = treino.ed, aberto = ed.abertos.has(m.id), vendo = ed.vendo.has(m.id), n = ed.conteudo.modulos.length;
  const x = treModInfo(m), tem = [x.v && treConta(x.v, 'vídeo', 'vídeos'), x.q && treConta(x.q, 'questão', 'questões')].filter(Boolean).join(', ');
  return `<section class="n-secao tre-ed-mod${aberto ? ' aberto' : ''}" data-i="${i}" aria-label="Módulo ${i + 1}">
    <div class="tre-ed-mod-hd">
      <button type="button" class="n-bic p tre-ed-abre" onclick="treEdAlterna(${i})" aria-expanded="${aberto}" aria-label="${aberto ? 'Recolher' : 'Abrir'} o módulo ${i + 1}">${UI.ic('direita')}</button>
      <span class="n">${i + 1}</span>
      <input class="tre-ed-tit" value="${esc(m.titulo)}" placeholder="Título do módulo" aria-label="Título do módulo ${i + 1}" oninput="treEdMod(${i},'titulo',this.value)">
      ${tem ? `<small>${tem}</small>` : ''}
      <span class="bts">${i > 0 ? treBic('cima', `Subir o módulo ${i + 1}`, `treEdMover(${i},-1)`) : ''}${i < n - 1 ? treBic('baixo', `Descer o módulo ${i + 1}`, `treEdMover(${i},1)`) : ''}
        ${treBic('opcoes', `Mais ações do módulo ${i + 1}`, `NRO.menu(this, treEdModMenu(${i}))`, ' aria-haspopup="menu" aria-expanded="false"')}</span>
    </div>
    ${aberto ? `<div class="tre-ed-mod-bd">
      <div class="tre-ed-barra">
        <div class="n-recorte" role="group" aria-label="Modo"><button type="button" aria-pressed="${!vendo}" onclick="treEdVer(${i},false)">Escrever</button><button type="button" aria-pressed="${vendo}" onclick="treEdVer(${i},true)">Ver</button></div>
        ${!vendo ? `<span class="tre-ed-ferr" role="group" aria-label="Inserir no texto">${[['negrito', 'Negrito', `treEdInserir(${i},'negrito')`], ['texto', 'Subtítulo', `treEdInserir(${i},'titulo')`], ['lista', 'Passo a passo', `treEdInserir(${i},'lista')`],
            ['link', 'Link', `treEdInserir(${i},'link')`], ['documento', 'Link para um arquivo da equipe', `treEdEscolherArquivo(${i})`], ['video', 'Vídeo do YouTube', `treEdVideoModal(${i})`], ['ideia', 'Caixa de dica', `treEdInserir(${i},'dica')`]].map(b => treBic(...b)).join('')}</span>
          <a class="n-link tre-ed-ajuda" href="#/treinamentos/config/readme" target="_blank" rel="noopener">Formato do texto</a>` : ''}
      </div>
      ${vendo ? `<div class="n-miolo tre-md tre-ed-previa">${treMd(m.corpo) || treNada('Módulo sem texto.')}</div>`
        : `<textarea id="tre-c-${i}" class="tre-ed-corpo" rows="14" aria-label="Texto do módulo ${i + 1}, em Markdown" oninput="treEdMod(${i},'corpo',this.value)"
            placeholder="Texto em Markdown">${esc(m.corpo)}</textarea>`}
      <div class="tre-ed-sub"><h3>Links relacionados</h3>
        ${(m.links || []).map((k, j) => `<div class="tre-ed-link">
          <input value="${esc(k.titulo)}" placeholder="Título" aria-label="Título do link ${j + 1}" oninput="treEdLink(${i},${j},'titulo',this.value)">
          <input value="${esc(k.url)}" placeholder="arquivo:NRO-PES-015, #/agenda ou https://" aria-label="Endereço do link ${j + 1}" class="tre-mono" oninput="treEdLink(${i},${j},'url',this.value)">
          <input value="${esc(k.descricao || '')}" placeholder="Descrição, opcional" aria-label="Descrição do link ${j + 1}" oninput="treEdLink(${i},${j},'descricao',this.value)">
          ${treBic('fechar', `Remover o link ${j + 1}`, `treEdLinkTirar(${i},${j})`)}</div>`).join('')}
        ${treMais(`treEdLinkAdd(${i})`, 'Link')}</div>
      <div class="tre-ed-sub"><h3>Verificação de conhecimento <span class="n-opcional">opcional</span></h3>
        ${(m.verificacao?.questoes || []).map((q, j) => treEdQHTML(i, j, q, m.verificacao.questoes.length)).join('')}
        <div class="tre-ed-addq">${Object.entries(TRE_TIPOS).map(([k, v]) => treMais(`treEdQAdd(${i},'${k}')`, v.l)).join('')}</div></div>
    </div>` : ''}</section>`;
}
const treEdModMenu = i => [{ texto:'Duplicar', icone:'copiar', fazer:() => treEdDuplicar(i) }, { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => treEdExcluirModulo(i) }];
function treEdQHTML(i, j, q, nq){
  const ops = q.opcoes || [], vf = q.tipo === 'vf', nome = vf ? 'Afirmação' : 'Alternativa', da = `da questão ${j + 1}`;
  return `<div class="n-miolo tre-ed-q" data-j="${j}">
    <div class="tre-ed-q-hd"><b>Questão ${j + 1}</b>
      <select aria-label="Tipo ${da}" onchange="treEdQTipo(${i},${j},this.value)">${Object.entries(TRE_TIPOS).map(([k, v]) =>
        `<option value="${k}"${q.tipo === k ? ' selected' : ''}>${v.l}</option>`).join('')}</select>
      <span class="bts">${j > 0 ? treBic('cima', `Subir a questão ${j + 1}`, `treEdQMover(${i},${j},-1)`) : ''}${j < nq - 1 ? treBic('baixo', `Descer a questão ${j + 1}`, `treEdQMover(${i},${j},1)`) : ''}
        ${treBic('excluir', `Excluir a questão ${j + 1}`, `treEdQTirar(${i},${j})`)}</span></div>
    <textarea rows="2" placeholder="Enunciado" aria-label="Enunciado ${da}" oninput="treEdQ(${i},${j},'enunciado',this.value)">${esc(q.enunciado)}</textarea>
    <div class="tre-ed-ops">${ops.map((o, k) => `<div class="tre-ed-op">
      ${vf ? `<button type="button" class="tre-ed-vf ${o.correta ? 'v' : 'f'}" onclick="treEdOCorreta(${i},${j},${k})" aria-label="Afirmação ${k + 1}: ${o.correta ? 'verdadeira. Trocar para falsa' : 'falsa. Trocar para verdadeira'}">${o.correta ? 'Verdadeira' : 'Falsa'}</button>`
        : `<button type="button" class="tre-ed-marca" onclick="treEdOCorreta(${i},${j},${k})" aria-pressed="${!!o.correta}" aria-label="Alternativa ${k + 1} correta" data-dica="${o.correta ? 'Correta' : 'Marcar como correta'}">${UI.ic('visto')}</button>`}
      <input value="${esc(o.texto)}" placeholder="${nome}" aria-label="${nome} ${k + 1} ${da}" oninput="treEdO(${i},${j},${k},this.value)">
      ${treBic('fechar', `Remover a ${nome.toLowerCase()} ${k + 1}`, `treEdOTirar(${i},${j},${k})`)}</div>`).join('')}
      ${treMais(`treEdOAdd(${i},${j})`, nome)}</div>
    <textarea rows="2" placeholder="Explicação, exibida depois da aprovação" aria-label="Explicação ${da}" oninput="treEdQ(${i},${j},'explicacao',this.value)">${esc(q.explicacao || '')}</textarea>
  </div>`;
}
function treEdMod(i, k, v){ treEdM(i)[k] = v; treEdSujo('c'); }
function treEdAlterna(i){ const id = treEdM(i).id, s = treino.ed.abertos; s.has(id) ? s.delete(id) : s.add(id); treEdRedesenharMods(); document.querySelector(`.tre-ed-mod[data-i="${i}"] .tre-ed-abre`)?.focus(); }
function treEdVer(i, v){ const id = treEdM(i).id; v ? treino.ed.vendo.add(id) : treino.ed.vendo.delete(id); treEdRedesenharMods(); }
function treEdMover(i, d){
  const ms = treino.ed.conteudo.modulos, j = i + d; if (j < 0 || j >= ms.length) return;
  [ms[i], ms[j]] = [ms[j], ms[i]]; treEdSujo('c'); treEdRedesenharMods();
  document.querySelector(`.tre-ed-mod[data-i="${j}"] .tre-ed-abre`)?.focus();
}
function treEdDuplicar(i){
  const ms = treino.ed.conteudo.modulos, c = JSON.parse(JSON.stringify(ms[i]));
  c.id = treId('m-'); c.titulo = (c.titulo || '') + ' (cópia)';
  ms.splice(i + 1, 0, c); treino.ed.abertos.add(c.id); treEdSujo('c'); treEdRedesenharMods();
}
async function treEdExcluirModulo(i){
  const m = treEdM(i);
  if (!await NRO.perguntar({ titulo:'Excluir o módulo?', texto:`${m.titulo || `Módulo ${i + 1}`} sai do rascunho.${treino.ed.t.revisao_atual ? ' A revisão em vigor só muda na publicação.' : ''}`, botao:'Excluir', perigo:true })) return;
  treino.ed.conteudo.modulos.splice(i, 1); treEdSujo('c'); treEdRedesenharMods();
}
function treEdAddModulo(){
  const m = { id: treId('m-'), titulo:'', corpo:'' };
  treino.ed.conteudo.modulos.push(m); treino.ed.abertos.add(m.id); treEdSujo('c'); treEdRedesenharMods();
  const els = document.querySelectorAll('.tre-ed-tit'); els[els.length - 1]?.focus();
}
/* insere no corpo onde está o cursor (ou em volta do que está selecionado) */
function treEdColar(i, antes, depois, padrao){
  const ta = $('#tre-c-' + i); if (!ta) return;
  const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a, sel = ta.value.slice(a, b) || padrao || '';
  ta.value = ta.value.slice(0, a) + antes + sel + (depois || '') + ta.value.slice(b);
  ta.focus(); ta.setSelectionRange(a + antes.length, a + antes.length + sel.length);
  treEdMod(i, 'corpo', ta.value);
}
function treEdInserir(i, tipo){
  const ta = $('#tre-c-' + i); if (!ta) return;
  const nl = ta.selectionStart > 0 && ta.value[ta.selectionStart - 1] !== '\n' ? '\n\n' : '';
  if (tipo === 'negrito') return treEdColar(i, '**', '**', 'texto');
  if (tipo === 'titulo') return treEdColar(i, nl + '## ', '\n', 'Subtítulo');
  if (tipo === 'lista') return treEdColar(i, nl + '1. ', '\n2. \n3. \n', 'Primeiro passo');
  if (tipo === 'link') return treEdColar(i, '[', '](https://)', 'texto do link');
  if (tipo === 'dica') return treEdColar(i, nl + '> **Dica:** ', '\n', 'atalho que poupa tempo');
}
function treEdVideoModal(i){
  abreModal(`<h3>Vídeo do YouTube</h3><form onsubmit="event.preventDefault();treEdVideoPor(${i})">
    ${UI.campo({ id:'tv-url', rotulo:'Link do vídeo', exemplo:'https://www.youtube.com/watch?v=', info:'O vídeo pode ser público ou não listado. Vídeo privado não abre no portal.', extra:{ oninput:'treEdVideoPrevia()', autocomplete:'off' } })}
    <div id="tv-prev"></div>
    ${UI.campo({ id:'tv-tit', rotulo:'Título', opcional:true, exemplo:'Cadastro da agenda no SOMA' })}
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button><button class="btn solid">Inserir vídeo</button></div></form>`);
  $('#tv-url').focus();
}
function treEdVideoPrevia(){
  const id = treYoutubeId($('#tv-url').value);
  $('#tv-prev').innerHTML = id ? `<img class="tre-vmini" src="https://i.ytimg.com/vi/${esc(id)}/mqdefault.jpg" alt="Capa do vídeo ${esc(id)}">` : '';
  UI.erroNoCampo('tv-url', !id && $('#tv-url').value.trim() ? 'Link do YouTube não reconhecido.' : '', false);
}
function treEdVideoPor(i){
  const url = $('#tv-url').value.trim(), id = treYoutubeId(url), tit = $('#tv-tit').value.trim();
  if (!id) return UI.erroNoCampo('tv-url', 'Informe o link de um vídeo do YouTube.');
  fechaModal();
  treino.ed.vendo.delete(treEdM(i).id);
  if (!$('#tre-c-' + i)) treEdRedesenharMods();
  const ta = $('#tre-c-' + i), nl = ta && ta.selectionStart > 0 && ta.value[ta.selectionStart - 1] !== '\n' ? '\n\n' : '';
  treEdColar(i, `${nl}\`\`\`video\nhttps://youtu.be/${id}\n${tit}`, '\n```\n', '');
}
async function treEdEscolherArquivo(i){
  abreModal(`<h3>Link para um arquivo</h3><div class="n-busca">${UI.ic('buscar')}<input type="search" id="ta-q" placeholder="Código ou título" aria-label="Código ou título do arquivo" autocomplete="off" oninput="treEdArquivosFiltrar(${i})"></div>
    <div id="ta-lista" class="tre-arq-lista" aria-busy="true">${UI.esqueleto(4)}</div>`, 'largo');
  if (!treino.arquivos){
    const { data, error } = await sb.from('doc_rol').select('codigo,titulo,status').order('codigo');
    treino.arquivos = error ? [] : (data || []).filter(a => a.status !== 'obsoleto');
  }
  treEdArquivosFiltrar(i); $('#ta-q')?.focus();
}
function treEdArquivosFiltrar(i){
  const q = norm($('#ta-q')?.value || ''), el = $('#ta-lista'); if (!el) return;
  const vis = treino.arquivos.filter(a => !q || norm(a.codigo + ' ' + a.titulo).includes(q)).slice(0, 40);
  el.removeAttribute('aria-busy');
  el.innerHTML = !treino.arquivos.length ? UI.nota('erro', 'A lista de arquivos não abriu. Escreva o link no texto: <code>[nome](arquivo:NRO-XXX-000)</code>.')
    : vis.length ? vis.map(a => `<button type="button" class="tre-arq" onclick="treEdArquivoPor(${i},${treino.arquivos.indexOf(a)})">${treCod(a.codigo)}<span>${esc(a.titulo)}</span></button>`).join('')
    : UI.vazio({ titulo:'Nenhum arquivo com esse código ou título.' });
}
function treEdArquivoPor(i, k){
  const a = treino.arquivos[k]; fechaModal();
  const tit = String(a.titulo || a.codigo).toLowerCase().replace(/^./, c => c.toUpperCase());
  treEdColar(i, '[', `](arquivo:${a.codigo})`, tit);
}
/* links relacionados */
function treEdLink(i, j, k, v){ treEdM(i).links[j][k] = v; treEdSujo('c'); }
function treEdLinkAdd(i){ const m = treEdM(i); (m.links ||= []).push({ titulo:'', url:'', descricao:'' }); treEdSujo('c'); treEdRedesenharMods(); treEdFoco(i, '.tre-ed-link:last-of-type input'); }
function treEdLinkTirar(i, j){ const m = treEdM(i); m.links.splice(j, 1); if (!m.links.length) delete m.links; treEdSujo('c'); treEdRedesenharMods(); }
/* o que acabou de ser criado recebe o foco: a pessoa segue escrevendo */
const treEdFoco = (i, onde) => { const l = document.querySelectorAll(`.tre-ed-mod[data-i="${i}"] ${onde}`); l[l.length - 1]?.focus(); };
/* as questões */
const treEdQs = i => (treEdM(i).verificacao ||= { questoes:[] }).questoes;
function treEdQAdd(i, tipo){
  const qs = treEdQs(i), n = Math.max(0, ...qs.map(q => parseInt(String(q.id).replace(/\D/g, ''), 10) || 0)) + 1;
  qs.push({ id:'q' + n, tipo, enunciado:'', explicacao:'', opcoes: tipo === 'vf'
    ? [{ id:'a', texto:'', correta:true }, { id:'b', texto:'', correta:false }]
    : [{ id:'a', texto:'', correta:true }, { id:'b', texto:'', correta:false }, { id:'c', texto:'', correta:false }] });
  treEdSujo('c'); treEdRedesenharMods(); treEdFoco(i, `.tre-ed-q[data-j="${qs.length - 1}"] > textarea:first-of-type`);
}
function treEdQ(i, j, k, v){ treEdQs(i)[j][k] = v; treEdSujo('c'); }
function treEdQTipo(i, j, tipo){
  const q = treEdQs(i)[j]; q.tipo = tipo;
  if (tipo === 'unica'){ let achou = false; q.opcoes.forEach(o => { if (o.correta && !achou) achou = true; else o.correta = false; }); if (!achou && q.opcoes[0]) q.opcoes[0].correta = true; }
  treEdSujo('c'); treEdRedesenharMods(); treEdFoco(i, `.tre-ed-q[data-j="${j}"] select`);
}
function treEdQMover(i, j, d){ const qs = treEdQs(i), k = j + d; if (k < 0 || k >= qs.length) return; [qs[j], qs[k]] = [qs[k], qs[j]]; treEdSujo('c'); treEdRedesenharMods(); treEdFoco(i, `.tre-ed-q[data-j="${k}"] select`); }
function treEdQTirar(i, j){ const m = treEdM(i); m.verificacao.questoes.splice(j, 1); if (!m.verificacao.questoes.length) delete m.verificacao; treEdSujo('c'); treEdRedesenharMods(); }
function treEdO(i, j, k, v){ treEdQs(i)[j].opcoes[k].texto = v; treEdSujo('c'); }
function treEdOAdd(i, j){
  const q = treEdQs(i)[j], usados = new Set(q.opcoes.map(o => o.id));
  let c = 97; while (usados.has(String.fromCharCode(c))) c++;
  q.opcoes.push({ id:String.fromCharCode(c), texto:'', correta: q.tipo === 'vf' });
  treEdSujo('c'); treEdRedesenharMods(); treEdFoco(i, `.tre-ed-q[data-j="${j}"] .tre-ed-op input`);
}
function treEdOTirar(i, j, k){ treEdQs(i)[j].opcoes.splice(k, 1); treEdSujo('c'); treEdRedesenharMods(); }
function treEdOCorreta(i, j, k){
  const q = treEdQs(i)[j];
  if (q.tipo === 'unica') q.opcoes.forEach((o, x) => { o.correta = x === k; });
  else q.opcoes[k].correta = !q.opcoes[k].correta;
  treEdSujo('c'); treEdRedesenharMods();
  document.querySelectorAll(`.tre-ed-mod[data-i="${i}"] .tre-ed-q[data-j="${j}"] .tre-ed-op > button:first-child`)[k]?.focus();
}

/* ---------------- a atribuição ---------------- */
function treEdAtribHTML(){
  const ed = treino.ed, sel = new Map(ed.atrib.map(a => [a.k, a.obrigatorio]));
  const linhas = [{ k:'todos', nome:'Toda a equipe', prof:0 }, ...treGruposArvore().map(x => ({ k:String(x.g.id), nome:x.g.nome, prof:x.prof }))];
  return `<div class="n-secao-topo"><div class="n-tit"><h2>Atribuição</h2>${UI.info(`Vale também para os grupos abaixo. ${ed.t.status === 'publicado' ? 'Quem passa a ter um obrigatório é avisado ao salvar.' : 'O aviso sai na publicação.'}`, 'Sobre Atribuição')}</div>
      <button type="button" class="btn ghost mini" id="tre-atr-ok" onclick="treEdAtribSalvar()"${ed.atribSujo ? '' : ' disabled'}>Salvar</button></div>
    <div class="tre-atr">${linhas.map(r => { const on = sel.has(r.k), ob = sel.get(r.k);
      return `<div class="tre-atr-l${on ? ' on' : ''}" style="--prof:${r.prof}">
        <label class="check"><input type="checkbox" data-k="${esc(r.k)}"${on ? ' checked' : ''} onchange="treEdAtrib('${r.k}', this.checked ? true : null)"> ${esc(r.nome)}</label>
        ${on ? `<span class="n-recorte" role="group" aria-label="${esc(r.nome)}"><button type="button" aria-pressed="${!!ob}" onclick="treEdAtrib('${r.k}', true)">Obrigatório</button><button type="button" aria-pressed="${!ob}" onclick="treEdAtrib('${r.k}', false)">Opcional</button></span>` : ''}</div>`; }).join('')}</div>`;
}
function treEdAtrib(k, v){
  const ed = treino.ed, i = ed.atrib.findIndex(a => a.k === k);
  if (v === null){ if (i >= 0) ed.atrib.splice(i, 1); }
  else if (i >= 0) ed.atrib[i].obrigatorio = v; else ed.atrib.push({ k, obrigatorio:v });
  ed.atribSujo = true;
  const el = $('#tre-ed-atr'), rolou = el.querySelector('.tre-atr').scrollTop;
  el.innerHTML = treEdAtribHTML(); el.querySelector('.tre-atr').scrollTop = rolou; el.querySelector(`input[data-k="${k}"]`)?.focus({ preventScroll:true });
}
async function treEdAtribSalvar(){
  const ed = treino.ed;
  const lista = ed.atrib.map(a => ({ grupo_id: a.k === 'todos' ? null : +a.k, obrigatorio: a.obrigatorio }));
  const { data, error } = await sb.rpc('treinamento_atribuir', { p_id: ed.t.id, p_lista: lista });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível salvar a atribuição'), true);
  ed.atribSujo = false; $('#tre-ed-atr').innerHTML = treEdAtribHTML();
  treino.lista = null;
  toast('Atribuição salva.' + (data.avisados ? ` ${treConta(data.avisados, 'pessoa avisada', 'pessoas avisadas')}.` : ''));
}

/* ---------------- publicar, descartar, arquivar, excluir ---------------- */
function treEdPublicarModal(){
  const ed = treino.ed, t = ed.t, letra = treProxLetra(), probs = treProblemas(ed.conteudo);
  const fechar = texto => `<div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">${texto}</button></div>`;
  if (!ed.rasc && !ed.sujoC && t.revisao_atual)
    return abreModal(`<h3>Nenhuma mudança para publicar</h3><p>O conteúdo é igual ao da Rev. ${esc(t.revisao_atual)}, em vigor.</p>${fechar('Fechar')}`);
  if (probs.length) return abreModal(`<h3>Publicar a Rev. ${letra}</h3>${UI.nota('erro', `<b>${treConta(probs.length, 'pendência impede', 'pendências impedem')} a publicação</b><ul class="tre-probs">${probs.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`)}${fechar('Voltar ao editor')}`);
  abreModal(`<h3>Publicar a Rev. ${letra}</h3>
    ${t.revisao_atual ? `<p>Substitui a Rev. ${esc(t.revisao_atual)}.</p>` : ed.atrib.some(a => a.obrigatorio) ? '<p>Quem tem o treinamento como obrigatório recebe notificação e e-mail.</p>' : ''}
    ${UI.campo({ id:'tre-pub-notas', rotulo:'Mudanças', linhas:3, valor:ed.notas || '', opcional:true, exemplo:t.revisao_atual ? 'Vídeo novo no módulo 2' : 'Versão inicial' })}
    ${t.revisao_atual ? `<label class="check"><input type="checkbox" id="tre-pub-refazer"><span>Exigir que todos refaçam<small>Quem concluiu a Rev. ${esc(t.revisao_atual)} volta a ficar pendente. Use em mudança de conteúdo, não em correção de texto.</small></span></label>` : ''}
    ${!ed.atrib.length ? UI.nota('atencao', 'Sem grupo atribuído, não será obrigatório para ninguém.') : ''}
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="tre-pub-ok" onclick="treEdPublicar()">Publicar a Rev. ${letra}</button></div>`);
}
async function treEdPublicar(){
  const ed = treino.ed, bt = $('#tre-pub-ok');
  const notas = $('#tre-pub-notas')?.value.trim() || '', refazer = !!$('#tre-pub-refazer')?.checked;
  if (bt) bt.disabled = true;
  ed.notas = notas; ed.sujoC = true;
  if (!await treEdSalvar()){ if (bt) bt.disabled = false; return; }
  const { data, error } = await sb.rpc('treinamento_publicar', { p_id: ed.t.id, p_exige_refazer: refazer, p_notas: notas });
  if (error || data?.status !== 'ok'){
    if (bt) bt.disabled = false;
    return toast(data?.status === 'invalido' ? 'Publicação recusada: ' + (data.problemas || []).slice(0, 2).join(' ') : motivoRPC(data, error, 'Não foi possível publicar'), true);
  }
  fechaModal();
  toast(`Rev. ${data.revisao} publicada.` + (data.avisados ? ` ${treConta(data.avisados, 'pessoa avisada', 'pessoas avisadas')}.` : ''));
  treino.lista = null; treino.atual = null; treino.gestao = null;
  treEditor(ed.t.codigo);
}
async function treEdDescartar(){
  const ed = treino.ed;
  if (!await NRO.perguntar({ titulo:'Descartar o rascunho?', texto:`As mudanças não publicadas se perdem. O conteúdo volta a ser o da Rev. ${ed.t.revisao_atual}.`, botao:'Descartar', perigo:true })) return;
  clearTimeout(ed.timer); ed.sujoC = false;
  const { data, error } = await sb.rpc('treinamento_rascunho_descartar', { p_id: ed.t.id });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível descartar'), true);
  toast('Rascunho descartado.'); treEditor(ed.t.codigo);
}
async function treEdArquivar(arquivar){
  const ed = treino.ed;
  if (arquivar && !await NRO.perguntar({ titulo:'Arquivar o treinamento?', texto:'Sai da lista e das pendências de todos. Os certificados continuam válidos.', botao:'Arquivar' })) return;
  const { data, error } = await sb.rpc('treinamento_arquivar', { p_id: ed.t.id, p_arquivar: arquivar });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível arquivar'), true);
  toast(arquivar ? 'Treinamento arquivado.' : 'Treinamento desarquivado.'); treino.lista = null; treEditor(ed.t.codigo);
}
async function treEdExcluir(){
  const ed = treino.ed;
  if (!await NRO.perguntar({ titulo:'Excluir o treinamento?', texto:`${ed.t.codigo} e o rascunho são excluídos de vez.`, botao:'Excluir', perigo:true })) return;
  clearTimeout(ed.timer); ed.sujoC = ed.sujoM = false;
  const { data, error } = await sb.rpc('treinamento_excluir', { p_id: ed.t.id });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível excluir'), true);
  treino.ed = null; treino.gestao = null; toast(`${data.codigo} excluído.`);
  location.hash = '#/treinamentos/config';
}

/* ---------------- importar, exportar, pré-visualizar ---------------- */
function treImportarModal(){
  _treImp = null;
  abreModal(`<h3>Importar texto</h3>${treImpCampos(11)}
    <div class="fld"><span class="rot" id="tre-imp-m">Módulos do texto</span>
      <div class="n-recorte" id="tre-imp-modo" role="group" aria-labelledby="tre-imp-m"><button type="button" aria-pressed="true" data-m="substituir" onclick="treImpModo(this)">Substituir os do rascunho</button>
        <button type="button" aria-pressed="false" data-m="acrescentar" onclick="treImpModo(this)">Acrescentar no fim</button></div></div>
    <label class="check"><input type="checkbox" id="tre-imp-meta" checked> Usar também título, resumo, categoria e carga horária do texto</label>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="tre-imp-ok" disabled onclick="treImpAplicar()">Importar</button></div>`, 'largo', true);
  $('#tre-imp-txt').focus();
}
function treImpModo(bt){ bt.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === bt)); }
function treImpAplicar(){
  const r = _treImp, ed = treino.ed; if (!r?.conteudo.modulos.length) return;
  const modo = document.querySelector('#tre-imp-modo [aria-pressed="true"]')?.dataset.m || 'substituir';
  if (modo === 'substituir') ed.conteudo.modulos = r.conteudo.modulos;
  else {
    const usados = new Set(ed.conteudo.modulos.map(m => m.id));
    r.conteudo.modulos.forEach(m => { while (usados.has(m.id)) m.id = treId('m-'); usados.add(m.id); ed.conteudo.modulos.push(m); });
  }
  if ($('#tre-imp-meta')?.checked){
    ['titulo', 'resumo', 'categoria', 'carga_horaria_min', 'nota_minima', 'validade_meses'].forEach(k => { if (r.meta[k] != null && r.meta[k] !== '') ed.meta[k] = r.meta[k]; });
    treEdSujo('m');
  }
  ed.abertos = new Set(ed.conteudo.modulos.slice(0, 1).map(m => m.id));
  fechaModal(); treEdSujo('c'); treEdDesenhar();
  toast(`${treConta(r.conteudo.modulos.length, 'módulo importado', 'módulos importados')} para o rascunho.`);
}
function treExportar(){
  const ed = treino.ed, t = ed.t;
  const nome = `${t.codigo}-${ed.rasc ? 'rascunho-rev-' + treProxLetra() : 'rev-' + t.revisao_atual}.md`;
  treBaixarTexto(nome, treEscreverTexto({ ...ed.meta, codigo:t.codigo }, ed.conteudo));
}
/* a pré-visualização: o módulo como quem faz vai ver, com o gabarito marcado */
function trePrevia(i){
  const ms = treino.ed.conteudo.modulos;
  if (!ms.length) return toast('Nenhum módulo para pré-visualizar.', true);
  i = Math.max(0, Math.min(i, ms.length - 1));
  const m = ms[i], qs = m.verificacao?.questoes || [];
  abreModal(`<div class="tre-previa"><h3>Pré-visualização</h3>
    <div class="tre-previa-abas" role="group" aria-label="Módulos">${ms.map((x, k) => `<button type="button" class="n-escolha" aria-pressed="${k === i}" onclick="trePrevia(${k})">${k + 1}. ${esc(x.titulo || 'Sem título')}</button>`).join('')}</div>
    <h2 class="tre-previa-tt">${esc(m.titulo || 'Sem título')}</h2>
    <div class="tre-md">${treMd(m.corpo)}</div>
    ${(m.links || []).length ? `<section class="tre-links"><h2>Links relacionados</h2>${UI.lista(m.links.map(treLinkCartao))}</section>` : ''}
    ${qs.length ? `<section class="tre-verif"><h2>Gabarito da verificação</h2>
      <ol class="tre-qs">${qs.map((q, j) => `<li class="n-miolo tre-q"><div class="tre-q-en"><span class="n">${j + 1}</span><div>${treInline(q.enunciado).replace(/\n/g, '<br>')}
        <small class="tre-q-dica">${TRE_TIPOS[q.tipo]?.l || ''}</small></div></div>
        <div class="tre-ops">${(q.opcoes || []).map(o => q.tipo === 'vf'
          ? `<div class="tre-vf"><span class="tx">${treInline(o.texto)}</span><span class="era">${o.correta ? 'Verdadeira' : 'Falsa'}</span></div>`
          : `<div class="tre-op${o.correta ? ' e-certa' : ''}"><span>${treInline(o.texto)}</span>${o.correta ? '<span class="era">Correta</span>' : ''}</div>`).join('')}</div>
        ${q.explicacao ? `<div class="tre-q-exp"><b>Explicação:</b> ${treInline(q.explicacao)}</div>` : ''}</li>`).join('')}</ol></section>` : ''}
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button></div></div>`, 'imenso');
}
