/* ============================================================
   PATRIMÔNIO · CADASTRO E EDIÇÃO
   Etapas: tipo, identificação, pessoas, ID. A edição usa as duas do
   meio. O que já foi preenchido fica em pat.form enquanto a pessoa vai e
   volta. Usa de mod-patrimonio.js: pat, patRpc e as palavras de lá.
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
const patCaminho = (passos, ix) => `<div class="pat-etapas">${UI.caminho(passos.map(([, nome], k) => ({ nome, situacao:k < ix ? 'feito' : k === ix ? 'agora' : 'falta' })), 'Etapas do cadastro')}</div>`;
function patForm(){
  const f = pat.form, passos = patPassos(f), ix = passos.findIndex(([k]) => k === f.etapa), ultimo = ix === passos.length - 1;
  const corpo = f.etapa === 'tipo' ? patFormTipo(f) : f.etapa === 'item' ? patFormItem(f) : f.etapa === 'pessoas' ? patFormPessoas(f) : patFormEtiqueta(f);
  const item = f.editar && pat.itens.find(x => x.id === f.editar);
  $('#main').innerHTML = UI.cab({ titulo: f.editar ? `Editar ${item?.descricao || 'bem'}` : 'Registrar bem',
      voltar: f.editar ? [item?.descricao || 'Bem', item ? patHref(item) : '#/patrimonio'] : ['Inventário', '#/patrimonio'],
      info: !f.editar && f.tipo === 'equipe' ? 'O bem da equipe entra no inventário após aprovação da coordenação.' : '' })
    + `<div class="n-coluna pat-form">${patCaminho(passos, ix)}<section class="n-superficie">${corpo}
      <div class="n-acoes pat-pe">${ix > 0 ? `<button type="button" class="btn ghost" onclick="patVoltarEtapa()">Voltar</button>` : `<a class="btn ghost" href="${f.editar && item ? patHref(item) : '#/patrimonio'}">Cancelar</a>`}
        ${f.etapa === 'tipo' ? '' : ultimo ? `<button type="button" class="btn solid" id="pat-salvar" onclick="patSalvar()">${f.editar ? 'Salvar alterações' : 'Registrar bem'}</button>`
          : `<button type="button" class="btn solid" onclick="patAvancar()">Continuar</button>`}</div></section></div>`;
  if (f.etapa === 'item') patFotoPreparar();
  if (f.etapa === 'etiqueta') patEtiquetaCampo($('#pat-etq'), f.tipo, '#pat-etq-st');
}
/* redesenhar sem perder o que está escrito nem o lugar de quem usa o teclado */
function patMudar(campo, valor){ const f = pat.form; patLerEtapa(f); if (campo) f[campo] = valor; const id = document.activeElement?.id, nome = document.activeElement?.name, v = document.activeElement?.value; patForm();
  (id && document.getElementById(id) || nome && document.querySelector(`input[name="${nome}"][value="${CSS.escape(v)}"]`))?.focus({ preventScroll:true }); }
function patVoltarEtapa(){ const f = pat.form; patLerEtapa(f); const p = patPassos(f); const ix = p.findIndex(([k]) => k === f.etapa);
  f.etapa = p[Math.max(0, ix - 1)][0]; patForm(); }

/* 1. o tipo: três escolhas, e a escolha já avança */
function patFormTipo(f){
  const op = (t, titulo, texto) => `<button type="button" class="n-miolo pat-tipo${f.tipo === t ? ' on' : ''}" onclick="patEscolherTipo('${t}')">
    ${patCorTag(t)}<span><b>${titulo}</b><small>${texto}</small></span>${UI.ic('ir')}</button>`;
  return `<h2 class="pat-h">Tipo do bem</h2>
    <div class="pat-tipos">
      ${op('equipe', 'Bem da equipe', 'Adquirido pela NeuroDynamics ou para ela. ID azul, com aprovação da coordenação.')}
      ${op('pessoal', 'Bem pessoal', 'De um membro, de um ex-membro ou de alguém de fora, guardado na equipe. ID amarelo.')}
      ${op('comodato', 'Bem em comodato', 'De outra organização, sob guarda da NeuroDynamics. ID vermelho.')}
    </div>`;
}
function patEscolherTipo(t){
  const f = pat.form;
  if (f.principal_id && f.tipo && f.tipo !== t) return toast('O acessório tem o mesmo tipo do item principal.', true);
  f.tipo = t; f.etapa = 'item'; patForm();
}

/* 2. identificação */
function patFormItem(f){
  const principais = pat.itens.filter(i => i.tipo === f.tipo && !i.principal_id && i.id !== f.editar && !['recusado', 'baixado'].includes(i.estado));
  const principal = pat.itens.find(i => i.id === f.principal_id), fotoUrl = f.foto_previa || patFoto(f.foto_path);
  return `<h2 class="pat-h">${esc(PAT_TIPO[f.tipo])}</h2>
    ${UI.campo({ id:'pat-descricao', rotulo:'Descrição', valor:f.descricao, exemplo:'Osciloscópio digital de 100 MHz', extra:{ maxlength:200 } })}
    <div class="fld"><span class="n-rot">Foto do bem</span>
      <div class="pat-foto-campo" id="pat-foto-campo">
        <div class="pat-foto-previa">${fotoUrl ? `<img src="${esc(fotoUrl)}" alt="Foto do bem">` : UI.ic('camera', 'g')}</div>
        <div class="pat-foto-acoes"><div class="n-acoes">
          <label class="btn ghost">${UI.ic('camera')}Tirar foto<input type="file" accept="image/*" capture="environment" class="sr" onchange="patFotoArquivo(this.files[0])"></label>
          <label class="btn ghost">${UI.ic('imagem')}Escolher imagem<input type="file" accept="image/*" class="sr" onchange="patFotoArquivo(this.files[0])"></label></div>
          <div class="pat-foto-url"><input id="pat-foto-url" type="url" placeholder="Endereço da imagem na internet" aria-label="Endereço da imagem na internet">
            <button type="button" class="btn ghost" onclick="patFotoUrl()">Buscar</button></div>
          <p class="n-ajuda">Obrigatória. Ctrl+V cola uma imagem copiada.</p></div>
      </div></div>
    <div class="fld"><span class="n-rot">Danos</span>${UI.escolhas({ nome:'pat-danos', rotulo:'Danos', valor:f.danos === true ? 'sim' : f.danos === false ? 'nao' : null, itens:[['nao', 'Sem danos'], ['sim', 'Com danos']], aoMudar:"patMudar('danos', this.value === 'sim')" })}</div>
    ${f.danos ? UI.campo({ id:'pat-danos-desc', rotulo:'Descrição dos danos', valor:f.danos_descricao, linhas:2, exemplo:'O que está danificado e desde quando' }) : ''}
    ${f.editar ? '' : UI.campo({ id:'pat-principal', rotulo:'Bem principal', valor:f.principal_id, opcoes:[['', 'Nenhum: é um bem independente'], ...principais.map(i => [i.id, (i.codigo ? i.codigo + ' ' : '') + i.descricao])], extra:{ onchange:'patMudar()' },
        info:'O acessório fica no mesmo local do principal e se movimenta com ele. Peça sem registro próprio não é acessório: é o mesmo bem, com um ID em cada peça.' })}
    <div class="pat-dupla">${principal ? `<div class="fld"><span class="n-rot">Localização</span><p>${esc(principal.local || 'Sem local')}, com ${esc(principal.descricao)}.</p></div>`
      : UI.campo({ id:'pat-local', rotulo:'Localização', valor:f.local, exemplo:'Sala, armário ou bancada' })}
    ${f.tipo === 'equipe' ? UI.campo({ id:'pat-origem', rotulo:'Origem do recurso', valor:f.origem, exemplo:'Projeto, edital, doação ou compra' }) : ''}</div>
    ${f.tipo === 'comodato' ? `<div class="pat-dupla">${UI.campo({ id:'pat-org', rotulo:'Organização proprietária', valor:f.organizacao_proprietaria, exemplo:'UFMG, Departamento de Física' })}${UI.campo({ id:'pat-numero', rotulo:'Número patrimonial', valor:f.numero_patrimonio })}</div>
      ${UI.campo({ id:'pat-guarda', rotulo:'Instruções de guarda', valor:f.instrucoes_guarda, linhas:2, exemplo:'Condições de uso, armazenamento e transporte' })}
      ${UI.campo({ id:'pat-retorno', rotulo:'Data de devolução', tipo:'date', valor:f.retorno_em, extra:f.retorno_indefinido ? { disabled:true } : {} })}
      ${patCheck('pat-retorno-ind', 'Prazo indeterminado', f.retorno_indefinido, ' onchange="patMudar()"')}` : ''}
    ${UI.campo({ id:'pat-obs', rotulo:'Observações', opcional:true, valor:f.observacoes, linhas:2 })}`;
}

/* 3. pessoas */
function patFormPessoas(f){
  const escolha = (k, rotulo, ops, sobre) => `<div class="fld"><span class="n-rot">${rotulo}${UI.info(sobre, `Sobre ${rotulo}`)}</span>${UI.escolhas({ nome:'pat-' + k, rotulo, valor:f[k], itens:ops, aoMudar:`patMudar('${k}', this.value)` })}</div>`;
  const interno = f.tipo === 'pessoal' ? ['eu', 'membro'].includes(f.dono) : f.resp === 'membro';
  const contato = `<div class="pat-dupla">${UI.campo({ id:'pat-resp-email', rotulo:'E-mail para contato', tipo:'email', valor:f.responsavel_email, exemplo:interno ? 'O e-mail NRO, se em branco' : 'nome@exemplo.org' })}
    ${UI.campo({ id:'pat-resp-tel', rotulo:'WhatsApp para contato', tipo:'tel', valor:f.responsavel_telefone, exemplo:'+55 31 90000-0000' })}</div>`;
  const membro = UI.campo({ id:'pat-resp-membro', rotulo:'Membro', valor:f.responsavel_registro, opcoes:patOpcoesMembro('Escolha o membro') });
  const deFora = UI.campo({ id:'pat-resp-externo', rotulo:'Nome completo', valor:f.responsavel_externo, exemplo:f.tipo === 'pessoal' ? 'Ex-membro, professor ou visitante' : '' });
  const resp = f.tipo === 'pessoal'
    ? escolha('dono', 'Proprietário', [['eu', 'Você'], ['membro', 'Outro membro'], ['externo', 'Pessoa de fora']]) + (f.dono === 'membro' ? membro : '') + (f.dono === 'externo' ? deFora : '') + contato
    : escolha('resp', 'Responsável pelo bem', [['membro', 'Membro'], ['externo', 'Pessoa de fora'], ['nenhum', 'Sem responsável']], 'O responsável aprova as movimentações e aparece na consulta pública, com o contato.')
      + (f.resp === 'membro' ? membro : '') + (f.resp === 'externo' ? deFora : '') + (f.resp !== 'nenhum' ? contato : '');
  return `<h2 class="pat-h">Pessoas</h2>${resp}
    ${escolha('sme', 'Especialista no assunto (SME)', [['nenhum', 'Não se aplica'], ['membro', 'Membro'], ['externo', 'Pessoa de fora']], 'Quem sabe operar o bem e orienta o uso. Aparece na consulta pública.')}
    ${f.sme === 'membro' ? UI.campo({ id:'pat-sme', rotulo:'Especialista', valor:f.sme_registro, opcoes:patOpcoesMembro('Escolha o membro') }) : ''}
    ${f.sme === 'externo' ? UI.campo({ id:'pat-sme-ext', rotulo:'Nome do especialista', valor:f.sme_externo }) : ''}`;
}

/* 4. o ID: qual rolo pegar e o código escrito nele */
function patFormEtiqueta(f){
  return `<h2 class="pat-h">ID</h2>${patEtiquetaInstrucao(f.tipo)}
    ${patCampoId('Código escrito no ID', 'pat-etq', 'pat-etq-st', { valor:f.etiqueta_codigo, parado:f.vincular_depois })}
    ${patCheck('pat-etq-depois', 'Agregar o ID depois', f.vincular_depois, ' onchange="patMudar()"')}`;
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
/* o recado aparece no alto e, quando dá para apontar, também no campo */
const PAT_ERRO_CAMPO = { 'Informe a descrição do bem.':'pat-descricao', 'Descreva os danos.':'pat-danos-desc', 'Informe a data de devolução ou marque prazo indeterminado.':'pat-retorno',
  'Escolha o membro.':'pat-resp-membro', 'Informe o nome completo.':'pat-resp-externo', 'Informe um contato: e-mail ou WhatsApp.':'pat-resp-email', 'Escolha o especialista.':'pat-sme', 'Informe o nome do especialista.':'pat-sme-ext' };
function patFalta(erro){ document.querySelectorAll('.pat-form [aria-invalid]').forEach(c => UI.erroNoCampo(c.id, '')); if (PAT_ERRO_CAMPO[erro]) UI.erroNoCampo(PAT_ERRO_CAMPO[erro], erro); toast(erro, true); }
function patAvancar(){
  const f = pat.form; patLerEtapa(f);
  const erro = patValidarEtapa(f); if (erro) return patFalta(erro);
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
  const erro = patValidarEtapa(f); if (erro) return patFalta(erro);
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
    toast(d.aprovacao ? 'Cadastro enviado para aprovação da coordenação.' : 'Bem registrado.');
    location.hash = `#/patrimonio/${d.id}`;
  } catch (e){ falha(e, 'Não foi possível salvar'); if (bt) bt.disabled = false; }
}

