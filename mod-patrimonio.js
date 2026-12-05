/* ============================================================
   MÓDULO · PATRIMÔNIO
   Inventário interno, cadastro, aprovações, movimentações e etiquetas.
   O banco decide o que pode ser lido e escrito; este módulo usa as RPCs
   patrimônio_* e não grava diretamente nas tabelas.
   ============================================================ */

const pat = { itens:[], membros:[], etiquetas:[], pendentes:[], movimentos:[], campanhas:[], gestor:false,
  busca:'', tipo:'todos', form:null };
const PAT_TIPO = { equipe:'Equipe', pessoal:'Pessoal', comodato:'Comodato' };
const PAT_ESTADO = { ativo:['Ativo','p-ok'], pendente:['Aguardando aprovação','p-warn'], perdido:['Perdido','p-bad'], baixado:['Baixado',''], recusado:['Recusado',''] };
const patStatus = s => { const x=PAT_ESTADO[s]||[s||'—','']; return `<span class="pill ${x[1]}"><span class="dt ${x[1].replace('p-','dt-')}"></span>${esc(x[0])}</span>`; };
const patTipoEtiqueta = t => t==='pessoal'?'pessoal':t==='comodato'?'custodia':'equipe';
const patCodigo = x => x.codigo || 'Sem etiqueta';
const patEu = () => state.perfil?.registro;
const patData = d => d ? fmtD(d) : '—';

async function patCarregar(){
  const [a,b,c,d] = await Promise.all([
    sb.rpc('patrimonio_listar'), sb.rpc('patrimonio_etiquetas_estoque'),
    sb.rpc('patrimonio_pendentes'), sb.rpc('patrimonio_movimentacoes_listar')
  ]);
  if (a.error || a.data?.status!=='ok') throw a.error || new Error(a.data?.status || 'não foi possível carregar o inventário');
  pat.itens=a.data.itens||[]; pat.membros=a.data.membros||[]; pat.gestor=!!a.data.gestor;
  pat.etiquetas=b.data?.status==='ok'?(b.data.etiquetas||[]):[];
  pat.pendentes=c.data?.status==='ok'?(c.data.itens||[]):[];
  pat.movimentos=d.data?.status==='ok'?(d.data.itens||[]):[];
}
async function patCampanhasCarregar(){
  const r=await sb.rpc('patrimonio_campanhas_listar');
  if(r.error || r.data?.status!=='ok') throw r.error||new Error(r.data?.status||'não foi possível carregar as campanhas');
  pat.campanhas=r.data.campanhas||[]; pat.gestor=!!r.data.gestor;
}
const patSecoes = atual => navNivel1([
  ['', 'Inventário', '#/patrimonio'], ['aprovacoes','Aprovações','#/patrimonio/aprovacoes'],
  ['movimentacoes','Movimentações','#/patrimonio/movimentacoes'], ['inventario','Campanhas','#/patrimonio/inventario'],
  ['etiquetas','Etiquetas','#/patrimonio/etiquetas']],atual,'Patrimônio');
function patTopo(titulo, atual, extra={}){ return cabecalho({espaco:'Patrimônio',titulo,secoes:patSecoes(atual),...extra}); }

async function pagePatrimonio(sub, sub2){
  $('#main').innerHTML=cabecalho({espaco:'Patrimônio',titulo:'Carregando o inventário'})+estado.carregando();
  try { await patCarregar(); }
  catch(e){ $('#main').innerHTML=cabecalho({espaco:'Patrimônio',titulo:'Inventário indisponível'})+estado.erro({texto:`Não foi possível carregar o patrimônio. ${esc(e.message||'')}`,acao:`pagePatrimonio('${sub||''}')`}); return; }
  if(!sub) return patLista();
  if(sub==='novo') return patFormulario();
  if(sub==='aprovacoes') return patAprovacoes();
  if(sub==='movimentacoes') return patMovimentacoes();
  if(sub==='inventario') return patInventario();
  if(sub==='etiquetas') return patEtiquetas();
  const item=pat.itens.find(x=>x.id===sub);
  if(!item){ $('#main').innerHTML=patTopo('Item não encontrado','')+estado.vazio({texto:'Nenhum item com este endereço.'}); return; }
  return patItem(item);
}

function patLista(){
  const qs=pat.busca.trim().toLocaleLowerCase('pt-BR');
  const itens=pat.itens.filter(i=>(pat.tipo==='todos'||i.tipo===pat.tipo)&&(!qs||[i.descricao,i.codigo,i.local,i.responsavel_externo,i.organizacao_proprietaria].some(x=>String(x||'').toLocaleLowerCase('pt-BR').includes(qs))));
  const pend=pat.itens.filter(i=>i.estado==='pendente').length;
  $('#main').innerHTML=patTopo('Inventário','',{acoes:`<a class="btn solid" href="#/patrimonio/novo">${ic('plus')} Adicionar item</a>`})+
    ferramentas({busca:{id:'pat-busca',rotulo:'Buscar no inventário',exemplo:'Descrição, código ou local',valor:pat.busca,oninput:'pat.busca=this.value;patLista()'},
      filtros:`<div class="seg" role="group" aria-label="Tipo de bem">${[['todos','Todos'],['equipe','Equipe'],['pessoal','Pessoais'],['comodato','Comodato']].map(([k,l])=>`<button class="${pat.tipo===k?'on':''}" aria-pressed="${pat.tipo===k}" onclick="pat.tipo='${k}';patLista()">${l}</button>`).join('')}</div>`,total:itens.length})+
    (pend&&pat.gestor?`<p class="aviso-box info">${pend} ${pend===1?'cadastro aguarda':'cadastros aguardam'} aprovação. <a href="#/patrimonio/aprovacoes">Revisar</a></p>`:'')+
    (itens.length?`<div class="pat-lista">${itens.map(i=>`<a class="pat-linha" href="#/patrimonio/${i.id}"><span class="pat-codigo">${esc(patCodigo(i))}</span><span class="pat-resumo"><b>${esc(i.descricao)}</b><small>${esc(PAT_TIPO[i.tipo])} · ${esc(i.local||'Sem local')} · ${esc(i.responsavel_externo||patNome(i.responsavel_registro)||'Sem responsável')}</small></span>${patStatus(i.estado)}${ic('chevron')}</a>`).join('')}</div>`:
      `<div class="vazio"><div class="glyph">${ic('etiqueta')}</div><h3>${qs?'Nenhum item encontrado':'O inventário está vazio'}</h3><p>${qs?'Limpe a busca ou escolha outro tipo.':'Registre um bem da equipe, um bem pessoal ou um item em comodato.'}</p>${!qs?'<a class="btn solid" href="#/patrimonio/novo">Adicionar item</a>':''}</div>`);
}
function patNome(reg){ return pat.membros.find(x=>Number(x.registro)===Number(reg))?.nome||''; }

function patFormulario(){
  const f=pat.form||{tipo:'',etapa:'tipo',danos:false,responsavel_registro:'',sme_registro:'',retorno_em:'',local:'',origem:''}; pat.form=f;
  const etiquetas=pat.etiquetas.filter(e=>e.tipo===patTipoEtiqueta(f.tipo));
  $('#main').innerHTML=cabecalho({espaco:'Patrimônio',titulo:'Adicionar item',voltar:['Inventário','#/patrimonio']})+
    etapas([['tipo','Tipo de bem'],['item','Identificação'],['pessoas','Responsáveis'],['etiqueta','Etiqueta']],f.etapa||'tipo')+
    `<div class="fluxo-corpo pat-form">${f.etapa==='tipo'?patFormTipo(f):f.etapa==='pessoas'?patFormPessoas(f):f.etapa==='etiqueta'?patFormEtiqueta(f,etiquetas):patFormItem(f)}
    <div class="barra-acoes"><span class="salvo ${f.etapa==='etiqueta'?'ok':''}" aria-live="polite">${f.etapa==='tipo'?'Escolha o tipo para mostrar as perguntas adequadas.':f.tipo==='equipe'?'O cadastro da equipe exige aprovação.':'Este cadastro entra no inventário imediatamente.'}</span><div class="dir">${f.etapa==='item'||f.etapa==='pessoas'||f.etapa==='etiqueta'?`<button type="button" class="btn ghost" onclick="patVoltarEtapa()">Voltar</button>`:''}${f.etapa==='etiqueta'?'<button type="button" class="btn solid" onclick="patSalvar()">Registrar item</button>':`<button type="button" class="btn solid" onclick="patProximaEtapa()">${f.etapa==='tipo'?'Confirmar tipo e continuar':'Continuar'}</button>`}</div></div></div>`;
  if(f.etapa==='etiqueta')patEtiquetaFiltro();
}
function patFormTipo(f){
  const tipos=[['equipe','Patrimônio da equipe','Pede origem do recurso e aprovação antes de entrar no inventário.'],['pessoal','Bem pessoal','Registro simples, sem aprovação nem origem do recurso.'],['comodato','Bem em comodato','Pede proprietário, número patrimonial, instruções de guarda e retorno.']];
  return `<section class="card"><h3>Que tipo de bem você vai registrar?</h3><p class="small muted">A escolha define quais informações serão solicitadas.</p><div class="pat-tipos" role="radiogroup" aria-label="Tipo de bem">${tipos.map(([v,n,d])=>`<label class="pat-tipo-opcao ${f.tipo===v?'selecionada':''}"><input type="radio" name="pat-tipo" value="${v}" ${f.tipo===v?'checked':''} onchange="patTrocarTipo(this.value)"><span><b>${n}</b><small>${d}</small></span></label>`).join('')}</div></section>`;
}
function patTrocarTipo(tipo){
  if(!['equipe','pessoal','comodato'].includes(tipo))return;
  const f=pat.form;f.tipo=tipo;
  if(tipo!=='equipe')f.origem='';
  if(tipo!=='comodato')Object.assign(f,{organizacao_proprietaria:'',numero_patrimonio:'',instrucoes_guarda:'',retorno_em:'',observacoes:''});
  // Preserve the active radio's click/change sequence; replacing its parent
  // during `change` can swallow the following confirmation click in browsers.
  document.querySelectorAll('.pat-tipo-opcao').forEach(el=>{
    const input=el.querySelector('input[name="pat-tipo"]');
    el.classList.toggle('selecionada',input?.value===tipo);
  });
}
function patVoltarEtapa(){
  const f=pat.form;
  f.etapa=f.etapa==='etiqueta'?'pessoas':f.etapa==='pessoas'?'item':'tipo';
  patFormulario();
}
function patFormItem(f){
  return `<section class="card"><div class="pat-tipo-resumo"><div><small>TIPO DE BEM</small><b>${esc(PAT_TIPO[f.tipo])}</b></div><button class="btn ghost mini" onclick="pat.form.etapa='tipo';patFormulario()">Alterar tipo</button></div><h3>Identificação do bem</h3><div class="form-grid">
    <div class="fld full"><label for="pat-descricao">Descrição</label><input id="pat-descricao" value="${esc(f.descricao||'')}" placeholder="Ex.: osciloscópio digital"></div>
    <div class="fld full"><label for="pat-foto">Foto do item</label><input id="pat-foto" type="file" accept="image/*" capture="environment" onchange="pat.form.foto_file=this.files[0]"><small class="mini">${f.foto_file?`Imagem selecionada: ${esc(f.foto_file.name)}`:'Obrigatória. Use a câmera ou escolha uma imagem salva no dispositivo.'}</small></div>
    <div class="fld"><label for="pat-local">Localização</label><input id="pat-local" value="${esc(f.local||'')}" placeholder="Sala, armário ou bancada"></div>
    ${f.tipo==='equipe'?`<div class="fld"><label for="pat-origem">Origem do recurso</label><input id="pat-origem" value="${esc(f.origem||'')}" placeholder="Projeto, doação ou compra"></div>`:''}
    <div class="fld full"><label><input id="pat-danos" type="checkbox" ${f.danos?'checked':''} onchange="pat.form.danos=this.checked"> O item apresenta danos?</label></div>
    ${f.danos?`<div class="fld full"><label for="pat-danos-desc">Descrição dos danos</label><textarea id="pat-danos-desc" rows="2">${esc(f.danos_descricao||'')}</textarea></div>`:''}
    ${f.tipo==='comodato'?`<div class="fld"><label for="pat-org">Organização proprietária</label><input id="pat-org" value="${esc(f.organizacao_proprietaria||'')}"></div><div class="fld"><label for="pat-numero">Número patrimonial</label><input id="pat-numero" value="${esc(f.numero_patrimonio||'')}"></div><div class="fld full"><label for="pat-guarda">Instruções de guarda</label><textarea id="pat-guarda" rows="2">${esc(f.instrucoes_guarda||'')}</textarea></div><div class="fld"><label for="pat-retorno">Data de retorno</label><input id="pat-retorno" type="date" value="${esc(f.retorno_em||'')}"><small class="mini">Deixe em branco se não houver prazo definido.</small></div><div class="fld full"><label for="pat-obs">Observações</label><textarea id="pat-obs" rows="2">${esc(f.observacoes||'')}</textarea></div>`:''}
  </div></section>`;
}
function patFormPessoas(f){
  const responsavel=pat.membros.find(m=>String(m.registro)===String(f.responsavel_registro));
  if(responsavel){ f.responsavel_email=f.responsavel_email||responsavel.email_nro||''; f.responsavel_telefone=f.responsavel_telefone||responsavel.telefone||''; }
  const membros=pat.membros.map(m=>`<option value="${m.registro}" ${String(f.responsavel_registro)===String(m.registro)?'selected':''}>${esc(m.nome)}</option>`).join('');
  return `<section class="card"><h3>Responsáveis e referência</h3><div class="form-grid">
    <div class="fld"><label for="pat-resp-membro">Responsável membro</label><select id="pat-resp-membro" onchange="pat.form.responsavel_registro=this.value;pat.form.responsavel_externo='';let m=pat.membros.find(x=>String(x.registro)===this.value);if(m){document.querySelector('#pat-resp-email').value=m.email_nro||'';document.querySelector('#pat-resp-tel').value=m.telefone||''}"><option value="">Sem responsável definido</option>${membros}</select></div>
    <div class="fld"><label for="pat-resp-externo">Ou responsável externo</label><input id="pat-resp-externo" value="${esc(f.responsavel_externo||'')}" placeholder="Nome completo" oninput="pat.form.responsavel_registro='';document.querySelector('#pat-resp-membro').value=''"></div>
    <div class="fld"><label for="pat-resp-email">E-mail para contato</label><input id="pat-resp-email" type="email" value="${esc(f.responsavel_email||'')}" placeholder="nome@exemplo.org"></div>
    <div class="fld"><label for="pat-resp-tel">Telefone para WhatsApp</label><input id="pat-resp-tel" type="tel" value="${esc(f.responsavel_telefone||'')}" placeholder="+55 31 90000-0000"></div>
    <div class="fld"><label for="pat-sme">Referência técnica (SME)</label><select id="pat-sme"><option value="">Não se aplica</option>${pat.membros.map(m=>`<option value="${m.registro}" ${String(f.sme_registro)===String(m.registro)?'selected':''}>${esc(m.nome)}</option>`).join('')}</select></div>
    <div class="fld"><label for="pat-sme-ext">SME externo</label><input id="pat-sme-ext" value="${esc(f.sme_externo||'')}" placeholder="Nome completo"></div>
  </div><p class="small muted">Os contatos ficam disponíveis na consulta pública do item.</p></section>`;
}
function patFormEtiqueta(f, etiquetas){
  return `<section class="card"><h3>Etiqueta</h3><div class="form-grid"><div class="fld"><label for="pat-etq-tamanho">Tamanho</label><select id="pat-etq-tamanho" onchange="patEtiquetaFiltro()"><option value="grande">10 × 6 cm</option><option value="pequena">2,5 × 1,5 cm</option></select></div><div class="fld"><label for="pat-etq-id">Código em estoque</label><select id="pat-etq-id">${etiquetas.map(e=>`<option data-size="${e.tamanho}" value="${e.id}">${esc(e.codigo)} · ${e.tamanho==='grande'?'10 × 6 cm':'2,5 × 1,5 cm'}</option>`).join('')}</select>${!etiquetas.length?'<small class="mini">Não há etiquetas deste tipo. Gere um lote em Etiquetas.</small>':''}</div></div><p class="small muted">${f.tipo==='comodato'?'Etiqueta laranja, para bem de outra organização sob guarda da equipe.':f.tipo==='pessoal'?'Etiqueta amarela, para bem pessoal.':'Etiqueta azul, para patrimônio da equipe. Os itens da equipe precisam de aprovação antes de entrar no inventário.'}</p></section>`;
}
function patEtiquetaFiltro(){ const t=$('#pat-etq-tamanho')?.value; const sel=$('#pat-etq-id');if(!sel)return;sel.querySelectorAll('option').forEach(o=>o.disabled=o.dataset.size!==t);if(sel.selectedOptions[0]?.disabled)sel.value=sel.querySelector('option:not(:disabled)')?.value||''; }
function patProximaEtapa(){
  const f=pat.form;
  if(!f)return;
  if(f.etapa==='tipo'){
    f.tipo=$('#main input[name="pat-tipo"]:checked')?.value||'';
    if(!f.tipo)return toast('Escolha o tipo do bem para continuar.',true);
    f.responsavel_registro=String(patEu()||'');
    f.etapa='item';
  }else if(f.etapa==='item'){
    f.foto_file=$('#pat-foto')?.files?.[0]||f.foto_file;
    if(!f.foto_file) return toast('Anexe uma foto do item.',true);
    f.descricao=$('#pat-descricao').value.trim(); f.local=$('#pat-local').value.trim(); f.origem=f.tipo==='equipe'?$('#pat-origem').value.trim():''; f.danos=$('#pat-danos').checked; f.danos_descricao=$('#pat-danos-desc')?.value.trim()||'';
    if(f.tipo==='comodato'){ f.organizacao_proprietaria=$('#pat-org').value.trim();f.numero_patrimonio=$('#pat-numero').value.trim();f.instrucoes_guarda=$('#pat-guarda').value.trim();f.retorno_em=$('#pat-retorno').value;f.observacoes=$('#pat-obs').value.trim(); }
    if(f.descricao.length<3) return toast('Informe a descrição do item.',true);
    if(f.tipo==='comodato'&&(!f.organizacao_proprietaria||!f.numero_patrimonio||!f.instrucoes_guarda)) return toast('Informe a organização, o número patrimonial e as instruções de guarda.',true);
    f.etapa='pessoas';
  }else if(f.etapa==='pessoas'){
    f.responsavel_registro=$('#pat-resp-membro').value;f.responsavel_externo=$('#pat-resp-externo').value.trim();f.responsavel_email=$('#pat-resp-email').value.trim();f.responsavel_telefone=$('#pat-resp-tel').value.trim();f.sme_registro=$('#pat-sme').value;f.sme_externo=$('#pat-sme-ext').value.trim();
    f.etapa='etiqueta';
  }else return;
  patFormulario();
}
async function patSalvar(){
  const f=pat.form, file=f.foto_file;
  const etq=$('#pat-etq-id')?.value;
  if(!etq) return toast('Gere ou selecione uma etiqueta em estoque.',true);
  f.etiqueta_id=etq;f.etiqueta_tamanho=$('#pat-etq-tamanho').value;
  try{
    let path=null;
    if(file){
      if(!file.type.startsWith('image/')||file.size>8*1024*1024) return toast('Escolha uma imagem de até 8 MB.',true);
      path=`${state.perfil.id}/${crypto.randomUUID()}.${file.type.split('/')[1].replace('jpeg','jpg')}`;
      const up=await sb.storage.from('patrimonio').upload(path,file,{upsert:false,contentType:file.type}); if(up.error) throw up.error;
    }
    const p={...f,foto_path:path}; const {data,error}=await sb.rpc('patrimonio_item_salvar',{p});
    if(error) throw error; if(data?.status!=='ok') throw new Error(data?.status==='sem_etiqueta'?'Selecione uma etiqueta disponível.':data?.status||'Não foi possível registrar o item.');
    pat.form=null; toast(data.aprovacao?'Cadastro enviado para aprovação.':'Item adicionado ao patrimônio.'); location.hash=`#/patrimonio/${data.id}`;
  }catch(e){ falha(e,'Não foi possível registrar o item'); }
}

function patItem(i){
  const foto=i.foto_path?sb.storage.from('patrimonio').getPublicUrl(i.foto_path).data.publicUrl:'';
  const resp=i.responsavel_externo||patNome(i.responsavel_registro)||'Sem responsável definido';
  const sm=i.sme_externo||patNome(i.sme_registro)||'—';
  const contato=[i.responsavel_email?`<a href="mailto:${esc(i.responsavel_email)}" aria-label="Enviar e-mail">${ic('mail')} E-mail</a>`:'',i.responsavel_telefone?`<a href="https://wa.me/${String(i.responsavel_telefone).replace(/\D/g,'')}" target="_blank" rel="noopener" aria-label="Abrir WhatsApp">${ic('chat')} WhatsApp</a>`:''].filter(Boolean).join(' ');
  const info=[['Tipo',PAT_TIPO[i.tipo]],['Localização',i.local],['Responsável',resp],['SME',sm],['Origem do recurso',i.origem],['Apresenta danos',i.danos?'Sim':'Não'],
    i.tipo==='comodato'?['Proprietário',i.organizacao_proprietaria]:null,i.tipo==='comodato'?['Número patrimonial',i.numero_patrimonio]:null,
    i.tipo==='comodato'?['Instruções de guarda',i.instrucoes_guarda]:null,i.tipo==='comodato'?['Retorno',i.retorno_em?patData(i.retorno_em):'Indefinido']:null].filter(Boolean);
  $('#main').innerHTML=patTopo(i.descricao,'',{voltar:['Inventário','#/patrimonio'],codigo:patCodigo(i),meta:[patStatus(i.estado)],acoes:`<button class="btn ghost" onclick="window.print()">${ic('doc')} Gerar PDF</button>${i.estado==='ativo'?`<button class="btn solid" onclick="patModalMovimentar('${i.id}')">${ic('refazer')} Solicitar movimentação</button>`:''}`})+
    layoutObjeto(`<div class="card"><h3>Dados do item</h3>${foto?`<figure class="pat-foto"><img src="${esc(foto)}" alt="Foto de ${esc(i.descricao)}"></figure>`:''}<dl class="pat-dl">${info.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v||'—')}</dd></div>`).join('')}</dl>${contato?`<div class="pat-contato">${contato}</div>`:''}${i.danos_descricao?`<div class="aviso-box warn">${esc(i.danos_descricao)}</div>`:''}${i.observacoes?`<p class="small muted">${esc(i.observacoes)}</p>`:''}</div>`,
      `<div class="card"><h3>Identificação</h3><p class="pat-codigo grande">${esc(patCodigo(i))}</p><p class="small muted">${i.etiqueta_tamanho==='grande'?'Etiqueta 10 × 6 cm':'Etiqueta 2,5 × 1,5 cm'} · ${esc(i.tipo==='comodato'?'Laranja':i.tipo==='pessoal'?'Amarela':'Azul')}</p><a class="btn ghost mini" target="_blank" href="https://patrimonio.neurodynamics.dev/?codigo=${encodeURIComponent(i.codigo||'')}">Abrir consulta pública</a></div>
      <div class="card"><h3>Ações</h3>${pat.gestor&&i.tipo==='equipe'&&i.estado==='pendente'?`<button class="btn solid" onclick="patDecidir('${i.id}',true)">Aprovar cadastro</button><button class="btn ghost" onclick="patDecidir('${i.id}',false)">Recusar cadastro</button>`:''}${pat.gestor&&i.estado==='ativo'?`<button class="btn ghost mini" onclick="patSubstituir('${i.id}')">Substituir etiqueta</button><button class="btn ghost mini" onclick="patModalTransferir('${i.id}')">Atribuir responsável</button>`:''}</div>`);
}
async function patDecidir(id, ok){
  let motivo=null; if(!ok){motivo=prompt('Motivo da recusa:')||'';if(!motivo.trim())return;}
  const {data,error}=await sb.rpc('patrimonio_decidir',{p_id:id,p_aprovar:ok,p_motivo:motivo});
  if(error||data?.status!=='ok')return falha(error||new Error(data?.status==='sem_etiqueta'?'O cadastro precisa de uma etiqueta em estoque.':data?.status||'Não foi possível decidir.'),'Erro na aprovação');
  toast(ok?'Item aprovado.':'Cadastro recusado.'); await pagePatrimonio('');
}

async function patAprovacoes(){
  if(!pat.gestor){location.hash='#/patrimonio';return;}
  $('#main').innerHTML=patTopo('Aprovações','aprovacoes')+(pat.pendentes.length?`<div class="pat-lista">${pat.pendentes.map(i=>`<article class="pat-linha"><span class="pat-codigo">${esc(i.codigo||'Sem etiqueta')}</span><span class="pat-resumo"><b>${esc(i.descricao)}</b><small>Enviado por ${esc(patNome(i.criado_por)||'membro')} · ${esc(i.local||'Sem local')}</small><a href="#/patrimonio/${i.id}">Ver item e foto</a></span><button class="btn solid mini" onclick="patDecidir('${i.id}',true)">Aprovar</button><button class="btn ghost mini" onclick="patDecidir('${i.id}',false)">Recusar</button></article>`).join('')}</div>`:estado.vazio({texto:'Nenhum cadastro aguarda aprovação.'}));
}

function patEtiquetas(){
  const grupos=['equipe','pessoal','custodia'];
  $('#main').innerHTML=patTopo('Etiquetas','etiquetas')+`<div class="pat-etq-grid"><section class="card"><h3>Gerar lote para estoque</h3><div class="form-grid"><div class="fld"><label for="pat-etq-tipo">Cor</label><select id="pat-etq-tipo"><option value="equipe">Azul, patrimônio da equipe</option><option value="pessoal">Amarela, bem pessoal</option><option value="custodia">Laranja, bem em custódia</option></select></div><div class="fld"><label for="pat-etq-medida">Tamanho</label><select id="pat-etq-medida"><option value="grande">10 × 6 cm</option><option value="pequena">2,5 × 1,5 cm</option></select></div><div class="fld"><label for="pat-etq-qtd">Quantidade</label><input id="pat-etq-qtd" type="number" min="1" max="250" value="20"></div></div><button class="btn solid" onclick="patGerarEtiquetas()">${ic('plus')} Gerar etiquetas</button></section>
  <section class="card"><h3>Imprimir estoque</h3><p class="small muted">Imprima um PDF por cor e tamanho, compatível com o diálogo do navegador e o driver da Zebra.</p>${grupos.map(t=>['grande','pequena'].map(z=>{const n=pat.etiquetas.filter(e=>e.tipo===t&&e.tamanho===z).length;return `<button class="btn ghost mini" ${n?'':'disabled'} onclick="patImprimirEtiquetas('${t}','${z}')">Imprimir ${t==='equipe'?'azuis':t==='pessoal'?'amarelas':'laranjas'}, ${z==='grande'?'10 × 6 cm':'2,5 × 1,5 cm'} (${n})</button>`}).join('')).join('')}</section></div>
  <h2 class="pat-subtitulo">Etiquetas em estoque (${pat.etiquetas.length})</h2><div class="pat-lista">${pat.etiquetas.slice(0,150).map(e=>`<div class="pat-linha"><span class="pat-codigo">${esc(e.codigo)}</span><span class="pat-resumo"><b>${e.tipo==='equipe'?'Azul':e.tipo==='pessoal'?'Amarela':'Laranja'}</b><small>${e.tamanho==='grande'?'10 × 6 cm':'2,5 × 1,5 cm'} · Gerada em ${patData(e.criada_em)}</small></span><input class="pat-etq-check" type="checkbox" value="${e.id}" aria-label="Selecionar ${esc(e.codigo)}"></div>`).join('')||'<p class="vazio">Nenhuma etiqueta em estoque.</p>'}</div><button class="btn ghost mini" onclick="patImprimirSelecionadas()">Imprimir etiquetas selecionadas</button>`;
}
async function patGerarEtiquetas(){
  const {data,error}=await sb.rpc('patrimonio_etiquetas_gerar',{p_tipo:$('#pat-etq-tipo').value,p_tamanho:$('#pat-etq-medida').value,p_quantidade:Number($('#pat-etq-qtd').value)});
  if(error||data?.status!=='ok')return falha(error||new Error(data?.status||'Não foi possível gerar as etiquetas.'),'Erro ao gerar etiquetas');
  toast(`${data.etiquetas.length} etiquetas geradas.`); await pagePatrimonio('etiquetas');
}
async function patImprimirSelecionadas(){
  const ids=[...document.querySelectorAll('.pat-etq-check:checked')].map(x=>x.value);if(!ids.length)return toast('Selecione as etiquetas para imprimir.',true);
  const picked=pat.etiquetas.filter(e=>ids.includes(e.id));if(new Set(picked.map(e=>`${e.tipo}:${e.tamanho}`)).size>1)return toast('Imprima separadamente cada cor e tamanho de etiqueta.',true);
  return patImprimirLista(picked);
}
async function patImprimirEtiquetas(tipo,tamanho){return patImprimirLista(pat.etiquetas.filter(e=>e.tipo===tipo&&e.tamanho===tamanho));}
async function patImprimirLista(lista){
  if(!lista.length)return toast('Não há etiquetas para imprimir.',true);
  try{await carregarLib(`vendor/qrcode-generator-1.4.4.js?v=${CARIMBO}`);}catch(e){return falha(e,'O gerador de QR Code não carregou');}
  const win=window.open('','_blank');if(!win)return toast('Permita a abertura da janela de impressão.',true);
  const grande=lista[0].tamanho==='grande', width=grande?'100mm':'25mm', height=grande?'60mm':'15mm';
  const pages=lista.map(e=>{const logo=grande?`https://brand.neurodynamics.dev/assets/logo-imagotipo-${e.tipo==='equipe'?'white':'black'}.svg`:`https://brand.neurodynamics.dev/assets/icon-square-solid-${e.tipo==='equipe'?'white':'black'}.svg`;const logoTag=`<img class="logo" src="${logo}" alt="NeuroDynamics">`;const q=window.qrcode(0,'M');q.addData(`https://patrimonio.neurodynamics.dev/?codigo=${encodeURIComponent(e.codigo)}`);q.make();const svg=q.createSvgTag(grande?3:2,0);const texto=e.tipo==='custodia'?'Bem patrimoniado por outra organização sob guarda da NeuroDynamics':'Não é bem da UFMG';return `<article class="tag ${e.tipo} ${grande?'grande':'pequena'}">${grande?logoTag:`<div class="qr">${svg}</div>`}<div class="tx">${grande?'':logoTag}<b>${texto}</b><strong>${e.codigo}</strong></div>${grande?`<div class="qr">${svg}</div>`:''}</article>`;}).join('');
  win.document.write(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Etiquetas do patrimônio</title><style>*{box-sizing:border-box}html,body{margin:0}body{font-family:Arial,sans-serif}.tag{width:${width};height:${height};display:flex;align-items:center;padding:2mm;gap:2mm;page-break-after:always;overflow:hidden;color:#111}.tag:last-child{page-break-after:auto}.equipe{background:#2384cd;color:#fff}.pessoal{background:#f4d346;color:#111}.custodia{background:#ed6548;color:#111}.logo{object-fit:contain}.grande .logo{width:22mm;max-height:16mm}.pequena .logo{width:3mm;height:3mm}.grande .tx{display:flex;flex-direction:column;gap:3mm;flex:1;text-align:center;font-size:8pt}.grande strong{font-size:12pt;letter-spacing:.05em}.pequena{gap:.5mm;padding:.7mm}.pequena .tx{display:flex;flex:1;min-width:0;flex-direction:column;align-items:center;justify-content:center;font-size:3.6pt;line-height:1.05;text-align:center}.pequena .logo{width:3mm;height:2.5mm;margin-bottom:.4mm}.pequena strong{font-size:4pt;letter-spacing:.01em;white-space:nowrap}.qr{background:#fff;padding:1mm;line-height:0;flex:none}.grande .qr svg{width:24mm;height:24mm}.pequena .qr{padding:.3mm}.pequena .qr svg{width:8mm;height:8mm}@page{size:${width} ${height};margin:0}@media screen{.tag{margin:8mm auto;box-shadow:0 0 0 1px #ccc}}</style><body>${pages}<script>window.onload=()=>setTimeout(()=>window.print(),500)</script></body></html>`);win.document.close();
}

function patMovimentacoes(){
  $('#main').innerHTML=patTopo('Movimentações','movimentacoes')+`<div class="pat-lista">${pat.movimentos.map(m=>`<article class="pat-linha"><span class="pat-codigo">${esc(m.item?.codigo||'—')}</span><span class="pat-resumo"><b>${esc(m.item?.descricao||'Item')}</b><small>Destino: ${esc(m.local_destino)} · Prazo: ${patData(m.prazo_ate)} · Movimenta: ${esc(m.movimentador)}${m.extensao_solicitada?` · Prorrogação solicitada até ${patData(m.extensao_solicitada)}`:''}</small></span>${patStatus(m.estado)}${m.estado==='pendente'&&m.item?.responsavel_registro===patEu()?`<button class="btn ghost mini" onclick="patDecidirMov('${m.id}',true,'responsavel')">Aprovar como responsável</button>`:''}${m.estado==='pendente'&&pat.gestor?`<button class="btn solid mini" onclick="patDecidirMov('${m.id}',true,'coordenacao')">Aprovar coordenação</button><button class="btn ghost mini" onclick="patDecidirMov('${m.id}',false,'coordenacao')">Recusar</button>`:''}${m.estado==='aprovada'&&m.extensao_solicitada&&pat.gestor?`<button class="btn solid mini" onclick="patDecidirMov('${m.id}',true,'prorrogacao')">Aprovar prorrogação</button><button class="btn ghost mini" onclick="patDecidirMov('${m.id}',false,'prorrogacao')">Recusar prorrogação</button>`:''}${m.estado==='aprovada'&&!m.extensao_solicitada&&m.prazo_ate<=hojeISO()?`<button class="btn ghost mini" onclick="patPedirProrrogacao('${m.id}','${m.prazo_ate}')">Redefinir prazo</button>`:''}</article>`).join('')||'<p class="vazio">Nenhuma movimentação aguardando decisão.</p>'}</div>`;
}
async function patPedirProrrogacao(id,prazo){const n=prompt('Novo prazo, até seis meses após o prazo atual:',prazo);if(!n)return;const {data,error}=await sb.rpc('patrimonio_movimentacao_prorrogar',{p_id:id,p_novo_prazo:n});if(error||data?.status!=='ok')return falha(error||new Error(data?.status==='prazo_invalido'?'O novo prazo deve ficar dentro dos seis meses permitidos.':data?.status||'Não foi possível solicitar a prorrogação.'),'Erro no prazo');toast('Prorrogação enviada para aprovação do NRO_COORD_OFFICE.');await pagePatrimonio('movimentacoes');}
function patModalMovimentar(id){
  const item=pat.itens.find(x=>x.id===id);if(!item)return;
  abreModal(`<h3>Solicitar movimentação</h3><p class="small muted">${esc(patCodigo(item))} · ${esc(item.descricao)}</p><div class="form-grid"><div class="fld"><label for="pat-mov-local">Novo local</label><input id="pat-mov-local"></div><div class="fld"><label for="pat-mov-resp">Novo responsável</label><select id="pat-mov-resp"><option value="">Manter o atual</option>${pat.membros.map(m=>`<option value="${m.registro}">${esc(m.nome)}</option>`).join('')}</select></div><div class="fld"><label for="pat-mov-pessoa">Quem fará a movimentação</label><input id="pat-mov-pessoa" value="${esc(state.perfil?.nome||'')}"></div><div class="fld"><label for="pat-mov-prazo">Prazo</label><input id="pat-mov-prazo" type="date" min="${hojeISO()}" value="${hojeISO()}"></div></div><div class="acts"><button class="btn ghost" onclick="fechaModal()">Cancelar</button><button class="btn solid" onclick="patSalvarMov('${id}')">Enviar solicitação</button></div>`);
}
async function patSalvarMov(id){
  const p={item_id:id,local_destino:$('#pat-mov-local').value.trim(),responsavel_destino:$('#pat-mov-resp').value,movimentador:$('#pat-mov-pessoa').value.trim(),prazo_ate:$('#pat-mov-prazo').value};
  const {data,error}=await sb.rpc('patrimonio_movimentacao_pedir',{p});if(error||data?.status!=='ok')return falha(error||new Error(data?.status||'Não foi possível solicitar a movimentação.'),'Erro na solicitação');
  fechaModal();toast('Solicitação enviada para aprovação.');await pagePatrimonio('movimentacoes');
}
async function patDecidirMov(id,aprovar,etapa){
  const {data,error}=await sb.rpc('patrimonio_movimentacao_decidir',{p_id:id,p_aprovar:aprovar,p_etapa:etapa});if(error||data?.status!=='ok')return falha(error||new Error(data?.status||'Não foi possível decidir.'),'Erro na movimentação');
  toast(aprovar?'Aprovação registrada.':'Solicitação recusada.');await pagePatrimonio('movimentacoes');
}

async function patInventario(){
  try{await patCampanhasCarregar();}catch(e){$('#main').innerHTML=patTopo('Campanhas de inventário','inventario')+estado.erro({texto:esc(e.message||'Não foi possível carregar as campanhas.')});return;}
  $('#main').innerHTML=patTopo('Campanhas de inventário','inventario',{acoes:pat.gestor?'<button class="btn solid" onclick="patNovaCampanha()">'+ic('plus')+' Nova campanha</button>':''})+
    pat.campanhas.map(c=>`<section class="card pat-campanha"><h3>${esc(c.titulo)}</h3><p class="small muted">Prazo: ${patData(c.termina_em)}</p><div class="pat-lista">${(c.itens||[]).map(i=>`<div class="pat-linha"><span class="pat-codigo">${esc(i.codigo||'—')}</span><span class="pat-resumo"><b>${esc(i.descricao)}</b><small>${esc(i.local||'Sem local')} · ${esc(i.resposta||'Sem confirmação')}</small></span>${i.resposta?'':`<button class="btn ghost mini" onclick="patResponderInventario('${c.id}','${i.id}','presente')">Confirmar presença</button><button class="btn ghost mini" onclick="patResponderInventario('${c.id}','${i.id}','perdido')">Sinalizar como perdido</button>`}</div>`).join('')}</div></section>`).join('')||'<p class="vazio">Nenhuma campanha aberta.</p>';
}
function patNovaCampanha(){abreModal(`<h3>Nova campanha de inventário</h3><div class="fld"><label for="pat-camp-titulo">Nome da campanha</label><input id="pat-camp-titulo" value="Inventário ${new Date().getFullYear()}"></div><div class="fld"><label for="pat-camp-fim">Data final</label><input id="pat-camp-fim" type="date" min="${hojeISO()}" value="${hojeISO()}"></div><div class="acts"><button class="btn ghost" onclick="fechaModal()">Cancelar</button><button class="btn solid" onclick="patCriarCampanha()">Criar campanha</button></div>`);}
async function patCriarCampanha(){const {data,error}=await sb.rpc('patrimonio_campanha_criar',{p_titulo:$('#pat-camp-titulo').value,p_termina:$('#pat-camp-fim').value});if(error||data?.status!=='ok')return falha(error||new Error(data?.status||'Não foi possível criar a campanha.'),'Erro');fechaModal();toast('Campanha criada.');await patInventario();}
async function patResponderInventario(campanha,item,resposta){const {data,error}=await sb.rpc('patrimonio_inventario_responder',{p_campanha:campanha,p_item:item,p_resposta:resposta});if(error||data?.status!=='ok')return falha(error||new Error(data?.status||'Não foi possível registrar a resposta.'),'Erro');toast(resposta==='perdido'?'Item marcado como perdido.':'Presença do item confirmada.');await patInventario();}

async function patSubstituir(id){
  const tam=prompt('Tamanho da nova etiqueta: 10x6 ou 2.5x1.5','10x6');if(!tam)return;const tamanho=/^2/.test(tam)?'pequena':'grande';
  const {data,error}=await sb.rpc('patrimonio_etiqueta_substituir',{p_item:id,p_tamanho:tamanho});if(error||data?.status!=='ok')return falha(error||new Error(data?.status||'Não foi possível trocar a etiqueta.'),'Erro');
  toast(`Nova etiqueta ${data.codigo} atribuída. Imprima em Etiquetas.`);await pagePatrimonio(id);
}
function patModalTransferir(id){
  const i=pat.itens.find(x=>x.id===id);if(!i)return;
  abreModal(`<h3>Atribuir responsável</h3><div class="fld"><label for="pat-transf-reg">Membro</label><select id="pat-transf-reg"><option value="">Sem responsável definido</option>${pat.membros.map(m=>`<option value="${m.registro}">${esc(m.nome)}</option>`).join('')}</select></div><div class="fld"><label for="pat-transf-ext">Ou responsável externo</label><input id="pat-transf-ext"></div><div class="fld"><label for="pat-transf-email">E-mail</label><input id="pat-transf-email" type="email"></div><div class="fld"><label for="pat-transf-tel">Telefone</label><input id="pat-transf-tel" type="tel"></div><div class="acts"><button class="btn ghost" onclick="fechaModal()">Cancelar</button><button class="btn solid" onclick="patTransferir('${id}')">Atribuir</button></div>`);
}
async function patTransferir(id){const p={p_item:id,p_registro:$('#pat-transf-reg').value||null,p_externo:$('#pat-transf-ext').value,p_email:$('#pat-transf-email').value,p_telefone:$('#pat-transf-tel').value};const {data,error}=await sb.rpc('patrimonio_responsavel_atribuir',p);if(error||data?.status!=='ok')return falha(error||new Error(data?.status||'Não foi possível atribuir responsável.'),'Erro');fechaModal();toast('Responsável atualizado. O aviso por e-mail foi agrupado.');await pagePatrimonio(id);}

registrarBusca({fonte:'patrimonio',rotulo:'Patrimônio',buscar:termo=>{
  const q=String(termo||'').toLocaleLowerCase('pt-BR');return pat.itens.filter(i=>[i.codigo,i.descricao,i.local].some(x=>String(x||'').toLocaleLowerCase('pt-BR').includes(q))).slice(0,8).map(i=>({titulo:`${i.codigo||'Sem etiqueta'} · ${i.descricao}`,sub:`${PAT_TIPO[i.tipo]} · ${i.local||'Sem local'}`,href:`#/patrimonio/${i.id}`,peso:10}));
}});
