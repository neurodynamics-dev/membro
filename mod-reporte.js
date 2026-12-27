/* ============================================================
   REPORTE SEMANAL
     #/servicos/reporte[/<passo>]              o reporte do líder, em quatro passos
     #/servicos/reporte/painel                 a semana inteira (gerência)
     #/servicos/reporte/frente/<id>/<passo>    o modelo por frente, anterior
     #/servicos/reporte/config                 prazo, reunião e suspensão (admin)
   O banco tem três etapas (apontamentos, escalonamentos, feed) e o envio
   exige etapa 3; o passo 4, a Revisão, é só da tela. A permissão e o
   encerramento são conferidos no banco.
   ============================================================ */
const reporte = { painel:null, aberto:null, lider:null, salvando:null, alteracoes:0, conflito:false, ocupado:false, uploads:0, feed:[], sujo:false, timer:null, passo:1 };
const REP_PASSOS = [['1','Apontamentos'], ['2','Escalonamentos'], ['3','Publicações no feed'], ['4','Revisão e envio']];
async function repRPC(nome,p={},aceita=[]){
 const {data,error}=await sb.rpc(nome,p); if(error) throw error;
 if(data?.status && data.status!=='ok'&&!aceita.includes(data.status)) throw new Error(({sem_permissao:MOTIVO_RPC.sem_permissao,
 conflito:'O reporte foi alterado em outra sessão. Recarregue o reporte para continuar.',encerrado:'O prazo de envio está encerrado.',
 invalido:'Confira os campos obrigatórios.',incompleto:'Falta concluir o apontamento de uma pessoa.',
 justificativa_obrigatoria:'Explique por que esta pessoa entra no seu reporte.',duplicado:'Esta pessoa já está no reporte.',
 modelo_anterior:'Esta semana ainda segue o reporte por frente.',nao_encontrado:'O reporte não foi encontrado.'})[data.status] || data.status);
 return data;
}
/* uma semana aparece pela segunda-feira dela: "5 out a 11 out" */
const repSemana=iso=>{const a=UI.data(String(iso||'').slice(0,10));if(!a)return '';const b=new Date(a);b.setDate(b.getDate()+6);return `${UI.dataCurta(a)} a ${UI.dataCurta(b)}`;};
const repMomento=v=>v?`${UI.dataCurta(v)}, ${UI.hora(v)}`:'';
/* o feed e as newsletters são outras telas; aqui só o reporte */
const repCab=(op={})=>UI.cab({titulo:'Reporte semanal',...op,acoes:(op.acoes||[]).filter(Boolean),meta:(op.meta||[]).filter(Boolean)});
const repVazio=(titulo,acaoHtml)=>`<div class="n-superficie">${UI.vazio({titulo,acaoHtml})}</div>`;
const repRota=()=>{const [,,,a,b,c]=location.hash.split('?')[0].split('/');return {a:a||'',b:b||'',c:c||''};};
const repLimite=ciclo=>(new Date(ciclo.prazo)-Date.now())/36e5;
/* a guia da semana: qual é e até quando; perto do fim, o estado ao lado */
const repPrazo=ciclo=>{const h=repLimite(ciclo);return h<=0?UI.estado('vencido','Prazo encerrado'):h<24?UI.estado('espera','Prazo em '+(h<1?'menos de 1 hora':Math.ceil(h)+' h')):'';};
const repGuia=c=>`Semana de ${repSemana(c.semana)}, prazo em ${repMomento(c.prazo)}.`;
const repEhLider=(d=reporte.aberto)=>d?.reporte?.modelo==='lider';
const repTravado=d=>!!d.reporte.enviado_em||d.ciclo.fechado||new Date(repEhLider(d)?d.ciclo.fecha_em:d.ciclo.prazo)<=new Date();

/* ---------------- a rota ---------------- */
async function pageReporte(){
 if(!tenhoPapel('lideranca')){location.hash='#/';return;}
 const {a,b,c}=repRota();
 if(reporte.salvando)await reporte.salvando;
 if(reporte.conflito)return;
 if(reporte.sujo&&reporte.aberto&&!await repSalvar(true))return;
 $('#main').innerHTML=repCab()+UI.esqueleto(5);
 try{
  if(a==='config'){
   if(!souAdmin()){location.hash='#/servicos/reporte';return;}
   reporte.aberto=null;reporte.lider=null;
   reporte.painel=await repRPC('reporte_painel');return repTelaConfig();
  }
  if(a==='painel')return repTelaPainel();
  /* Favoritos do modelo por frente, anteriores à rota explícita. */
  if(a&&a!=='frente'&&!/^[1-4]$/.test(a)){
   history.replaceState(null,'',location.pathname+'#/servicos/reporte/frente/'+encodeURIComponent(a)+'/'+(b||'1'));
   return pageReporte();
  }
  if(a==='frente'){
   reporte.lider=null;
   if(repEhLider())reporte.aberto=null;
   reporte.painel=await repRPC('reporte_painel');
   return repTelaFluxo(b,Math.min(4,Math.max(1,Number(c)||1)));
  }
  const d=await repRPC('reporte_meu',{},['modelo_anterior']);
  if(d.status==='modelo_anterior'){
   reporte.lider=null;reporte.aberto=null;
   reporte.painel=await repRPC('reporte_painel');repTelaLista();
   $('#main .n-cab').insertAdjacentHTML('afterend',UI.nota('','<b>Reporte por frente nesta semana.</b> A partir da próxima, por liderança.'));return;
  }
  reporte.lider=d;reporte.aberto=d.reporte?d:null;reporte.sujo=false;
  d.suspensa=await repRPC('reporte_suspenso',{p_semana:String(d.ciclo?.semana||'').slice(0,10)||null}).then(v=>v===true,()=>false);
  reporte.consolidado=await repRPC('reporte_consolidado_pode').then(v=>v===true,()=>false);
  if(!d.reporte&&d.suspensa){
   $('#main').innerHTML=repCab({acoes:repAcoes()})+repVazio('Reporte suspenso nesta semana.');return;
  }
  if(!d.reporte){
   $('#main').innerHTML=repCab({acoes:repAcoes()})+repVazio('Semana encerrada sem reporte.');return;
  }
  reporte.passo=Number(a)||1;
  if(!a)history.replaceState(null,'',location.pathname+'#/servicos/reporte/1');
  repRender();
 }catch(e){$('#main').innerHTML=repCab()+UI.nota('erro',`<b>Não foi possível carregar o reporte.</b><p>${esc(e.message)}</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="pageReporte()">Tentar de novo</button></div>`);}
}
/* quem vê a semana inteira e quem configura */
const repAcoes=()=>[reporte.consolidado?`<a class="btn ghost" href="#/servicos/reporte/painel">${UI.ic('gestao')}Painel da semana</a>`:'',souAdmin()?`<a class="btn ghost" href="#/servicos/reporte/config">${UI.ic('ajustes')}Configurar ciclo</a>`:''];

/* ---------------- a semana, por frente (o modelo anterior) ---------------- */
function repTelaLista(){
 const d=reporte.painel,c=d.ciclo,enviados=d.frentes.filter(f=>f.enviado_em).length,encerrado=c.fechado||new Date(c.prazo)<new Date();
 $('#main').innerHTML=repCab({guia:repGuia(c),meta:[repPrazo(c)],
   acoes:souAdmin()?[`<button type="button" class="btn ghost" onclick="repPDF()">${UI.ic('baixar')}Baixar reporte unificado</button>`,`<a class="btn ghost" href="#/servicos/reporte/config">${UI.ic('ajustes')}Configurar ciclo</a>`]:[]})
  +(d.frentes.length?UI.metricas([[enviados,'Enviados',{un:`de ${d.frentes.length}`,peHtml:UI.partes([[enviados,'','enviados'],[d.frentes.length-enviados,encerrado?'erro':'falta',encerrado?'não enviados':'pendentes']])}],[repMomento(c.reuniao_em),'Reunião da gerência']])
   +UI.tabela({id:'rep-frentes',rotulo:'Frentes da semana',linhas:d.frentes,chave:f=>f.id,ordem:['nome',1],href:f=>`#/servicos/reporte/frente/${encodeURIComponent(f.id)}/1`,colunas:[
     {chave:'nome',nome:'Frente',valor:f=>f.nome},
     {chave:'resp',nome:'Responsável',valor:f=>f.responsavel_nome},
     {chave:'sit',nome:'Situação',cel:'fim',valor:f=>f.enviado_em?'Enviado':encerrado?'Encerrado':'Pendente',html:f=>f.enviado_em?UI.estado('aprovado','Enviado'):encerrado?UI.estado('cancelado','Encerrado'):UI.estado('espera','Pendente')},
     {chave:'env',nome:'Enviado em',cel:'nao',valor:f=>f.enviado_em||'',html:f=>esc(repMomento(f.enviado_em))}]})
  :repVazio('Nenhuma frente atribuída.',souAdmin()?'<a class="btn ghost" href="#/diretorio/grupos">Definir responsáveis em Grupos</a>':''));
}

/* ---------------- preencher ---------------- */
async function repTelaFluxo(frente,n){
 if(!reporte.aberto||reporte.aberto.reporte.frente_id!==frente){
  reporte.aberto=await repRPC('reporte_abrir',{p_ciclo:reporte.painel.ciclo.id,p_frente:frente});reporte.sujo=false;
 }
 reporte.passo=n;repRender();
}
function repRender(){
 if(repEhLider())return repRenderLider();
 const d=reporte.aberto,r=d.reporte,travado=repTravado(d),n=reporte.passo;
 const aviso=r.enviado_em?UI.nota('ok',`<b>Reporte enviado em ${esc(repMomento(r.enviado_em))}.</b>`)
  :travado?UI.nota('atencao','<b>Prazo de envio encerrado.</b> Somente leitura.'):'';
 const corpo=[repPassoApont,repPassoEscal,repPassoFeed,repPassoRevisao][n-1](d,travado);
 $('#main').innerHTML=UI.cab({titulo:d.grupo.nome,voltar:['Reporte semanal','#/servicos/reporte'],guia:repGuia(d.ciclo),meta:[repPrazo(d.ciclo)].filter(Boolean)})
  +aviso+repFluxo(corpo,n,travado,k=>`#/servicos/reporte/frente/${encodeURIComponent(r.frente_id)}/${k}`);
}
/* a moldura dos quatro passos: onde está, o conteúdo e a barra com o que fazer */
function repFluxo(corpo,n,travado,rota){
 const passos=REP_PASSOS.map(([k,l],i)=>`<li class="${i+1<n?'feita':i+1===n?'atual':''}"><a href="${esc(rota(k))}"${i+1===n?' aria-current="step"':` aria-label="${esc(l)}"`}><span class="t">${esc(l)}</span></a></li>`).join('');
 const acoes=[n>1?`<a class="btn" href="${esc(rota(n-1))}">Voltar</a>`:'',
  travado?'':'<button type="button" class="btn ghost" id="rep-salvar" onclick="repSalvar()">Salvar rascunho</button>',
  n<4?`<a class="btn solid" href="${esc(rota(n+1))}">Continuar</a>`:travado?'':'<button type="button" class="btn solid" id="rep-enviar" onclick="repEnviar()">Enviar reporte</button>'].join('');
 return `<div id="rep-aviso"></div><ol class="n-passos rep-passos" aria-label="Etapas">${passos}</ol>${corpo}
  <div class="n-decisao"><p id="rep-salvo" class="rep-salvo" aria-live="polite">${travado?'':'Rascunho carregado'}</p><div class="n-acoes dir">${acoes}</div></div>`;
}
/* o começo de um passo: o nome, a regra no (i) e o botão que acrescenta */
const repPasso=(titulo,info,acaoHtml,corpoHtml)=>`<section class="n-secao solta rep-passo"><div class="n-secao-topo"><div class="n-tit"><h2>${esc(titulo)}</h2>${UI.info(info,'Sobre '+titulo)}</div>${acaoHtml||''}</div>${corpoHtml}</section>`;
const repMembro=reg=>(state.membros||[]).find(m=>m.registro===reg)||{registro:reg,nome:'Registro '+reg};
const REP_NOTAS=[['SUFICIENTE','Suficiente'],['INSUFICIENTE','Insuficiente']];
/* a grade de quem é avaliado: Pessoa, Assiduidade, Entregas e a sinalização. No celular, o nome em cima e as duas escolhas embaixo */
const repGrade=(linhas,rotulo)=>`<div class="n-superficie rep-grade" role="table" aria-label="${esc(rotulo)}">
  <div class="rep-g-cab" role="row"><span role="columnheader">Pessoa</span><span role="columnheader">Assiduidade</span><span role="columnheader">Entregas</span><span role="columnheader"><span class="sr">Sinalização</span></span></div>${linhas}</div>`;
const repPessoa=(m,sub,fimHtml)=>`<div role="cell" class="rep-g-pessoa">${UI.pessoa(m,sub)}${fimHtml||''}</div>`;
const repSeg=(i,k,v,travado,nome)=>`<div role="cell" class="rep-g-chave" data-rot="${k==='assiduidade'?'Assiduidade':'Entregas'}"><div class="n-recorte" role="group" aria-label="${k==='assiduidade'?'Assiduidade':'Entregas'} de ${esc(nome)}">${REP_NOTAS.map(([o,t])=>
 `<button type="button" id="rep-${i}-${k}-${o==='SUFICIENTE'?'s':'i'}"${o==='INSUFICIENTE'?' class="rep-ins"':''} aria-pressed="${v===o}"${travado?' disabled':''} onclick="repApont(${i},'${k}','${o}')">${t}</button>`).join('')}</div></div>`;
function repLinhaApont(a,i,travado){
 const m=repMembro(a.registro),pede=a.sinalizado||a.assiduidade==='INSUFICIENTE'||a.entregas==='INSUFICIENTE';
 return `<div class="rep-g-linha" role="row" id="rep-linha-${i}">${repPessoa(m,m.cargo||'Registro '+String(m.registro).padStart(3,'0'))}
  ${repSeg(i,'assiduidade',a.assiduidade,travado,m.nome)}${repSeg(i,'entregas',a.entregas,travado,m.nome)}
  <div role="cell" class="rep-g-sinal"><button type="button" class="n-escolha" id="rep-${i}-sinal" aria-pressed="${!!a.sinalizado}"${travado?' disabled':''} onclick="repApont(${i},'sinalizado',${!a.sinalizado})">Sinalizar ao Pessoal</button></div>
  ${pede?`<div role="cell" class="rep-g-just">${UI.campo({id:'rep-just-'+i,rotulo:'Justificativa',linhas:2,valor:a.justificativa||'',opcional:!a.sinalizado,exemplo:'O que aconteceu na semana',extra:{disabled:!!travado,oninput:`repApont(${i},'justificativa',this.value,true)`}})}</div>`:''}</div>`;
}
function repPassoApont(d,travado){
 const lista=d.reporte.apontamentos;
 return repPasso('Apontamentos','Quem é sinalizado exige justificativa.','',lista.length?repGrade(lista.map((a,i)=>repLinhaApont(a,i,travado)).join(''),'Apontamentos da frente'):repVazio('Nenhum membro nesta frente.'));
}
function repApont(i,k,v,quieto){
 reporte.aberto.reporte.apontamentos[i][k]=v;repMarcar();
 if(quieto)return;
 const el=document.getElementById('rep-linha-'+i),foco=document.activeElement?.id;if(!el)return;
 el.outerHTML=repLinhaApont(reporte.aberto.reporte.apontamentos[i],i,false);
 if(foco)document.getElementById(foco)?.focus();
}
/* um bloco que se acrescenta e se tira: tópico, publicação */
const repBloco=(titulo,tirar,corpoHtml)=>`<section class="n-secao rep-bloco"><div class="n-secao-topo"><h3>${esc(titulo)}</h3>${tirar||''}</div>${corpoHtml}</section>`;
const repTirar=(rotulo,acao)=>`<button type="button" class="n-bic" aria-label="${esc(rotulo)}" onclick="${esc(acao)}">${UI.ic('fechar')}</button>`;
const repTexto=(id,rotulo,valor,travado,linhas,aoEscrever)=>`<div class="fld"><label for="${id}">${esc(rotulo)}</label>${travado?'':mdBarra(id)}<textarea id="${id}" rows="${linhas}"${travado?' disabled':''} oninput="${esc(aoEscrever)}">${esc(valor||'')}</textarea></div>`;
const repLigada=x=>x.codigo?`<a class="rep-liga" href="#/atividades/card/${esc(x.codigo)}">${esc(x.codigo)}</a>`:'';
function repPassoEscal(d,travado){
 const mais=travado?'':`<button type="button" class="btn ghost" onclick="repAdicionar('escalonamentos')">${UI.ic('mais')}Adicionar tópico</button>`;
 const itens=d.reporte.escalonamentos.map((x,i)=>repBloco(`Tópico ${i+1}`,travado?'':repTirar(`Remover tópico ${i+1}`,`repRemover('escalonamentos',${i})`),
  repTexto('rep-topico-'+i,'Texto',x.texto,travado,3,`reporte.aberto.reporte.escalonamentos[${i}].texto=this.value;repMarcar()`)
  +`<div class="fld rep-curto"><label for="rep-card-${i}">Código da atividade relacionada <span class="n-opcional">opcional</span></label><input id="rep-card-${i}" value="${esc(x.codigo||'')}"${travado?' disabled':''} placeholder="ORT-14" onchange="repVincular(${i},this.value)"><p class="n-ajuda" id="rep-vinc-${i}" aria-live="polite">${repLigada(x)}</p></div>`)).join('');
 return repPasso('Escalonamentos','Só o que precisa da atenção da gestão.',itens?mais:'',itens||repVazio('Nenhum tópico.',mais));
}
const repArtigo=(f,autor,quando)=>`<article class="rep-artigo"><p class="rep-artigo-meta">${esc(autor||'')}${quando?`, <time>${esc(UI.quando(quando))}</time>`:''}</p>
 <h3>${esc(f.titulo||'(sem título)')}</h3>${f.subtitulo?`<p>${esc(f.subtitulo)}</p>`:''}<div class="md">${md(f.texto||'')}</div></article>`;
function repCampoFeed(x,i,k,travado){
 const id=`rep-feed-${i}-${k}`,on=`reporte.aberto.feed[${i}].${k}=this.value;repMarcar()`;
 return k==='texto'?repTexto(id,'Texto completo',x.texto,travado,5,on)
  :UI.campo({id,rotulo:k==='titulo'?'Título':'Subtítulo',linhas:k==='subtitulo'?2:0,valor:x[k]||'',extra:{disabled:!!travado,oninput:on}});
}
function repPassoFeed(d,travado){
 const mais=travado?'':`<button type="button" class="btn ghost" onclick="repAdicionar('feed')">${UI.ic('mais')}Adicionar publicação</button>`;
 const itens=d.feed.map((x,i)=>repBloco(`Publicação ${i+1}`,travado?'':repTirar(`Remover publicação ${i+1}`,`repRemover('feed',${i})`),
  ['titulo','subtitulo','texto'].map(k=>repCampoFeed(x,i,k,travado)).join('')
  +(travado?'':`<div class="fld"><label for="rep-img-${i}">Imagem <span class="n-opcional">opcional</span></label><input type="file" id="rep-img-${i}" accept="image/png,image/jpeg,image/webp" onchange="repImagem(${i},this.files[0])"><p class="n-ajuda" id="rep-img-status-${i}" aria-live="polite">${x.imagem_path?'Imagem anexada.':'PNG, JPEG ou WebP, até 5 MB.'}</p></div>`))).join('');
 return repPasso('Publicações no feed','A gerência decide na mesa editorial o que vai para o feed.',itens?mais:'',itens||repVazio('Nenhuma publicação.',mais));
}
/* o resumo antes do envio, igual nos dois modelos */
const repResumo=(d,pares,autor)=>UI.secao({titulo:'Apontamentos',corpoHtml:UI.pares(pares)})
  +UI.secao({titulo:'Escalonamentos',corpoHtml:d.reporte.escalonamentos.length?`<ol class="rep-topicos">${d.reporte.escalonamentos.map(x=>`<li>${esc(x.texto||'')} ${repLigada(x)}</li>`).join('')}</ol>`:'<p class="n-ajuda">Nenhum tópico.</p>'})
  +UI.secao({titulo:'Publicações no feed',corpoHtml:d.feed.length?d.feed.map(f=>repArtigo(f,autor)).join(''):'<p class="n-ajuda">Nenhuma publicação.</p>'});
function repPassoRevisao(d){
 const r=d.reporte,sin=r.apontamentos.filter(a=>a.sinalizado),sem=sin.filter(a=>!String(a.justificativa||'').trim()),ins=r.apontamentos.filter(a=>a.assiduidade==='INSUFICIENTE'||a.entregas==='INSUFICIENTE');
 const nomes=l=>l.map(a=>esc(repMembro(a.registro).nome)).join(', ');
 return (sem.length?UI.nota('erro',`<b>Falta a justificativa de ${nomes(sem)}.</b> Escreva em Apontamentos antes de enviar.`):'')
  +repResumo(d,[['Membros',String(r.apontamentos.length)],['Com algo insuficiente',nomes(ins)||'Ninguém'],['Sinalizados ao Pessoal',nomes(sin)||'Ninguém']],d.grupo.nome);
}

/* ---------------- edição: lista, salvamento e envio ---------------- */
function repAdicionar(k){const d=reporte.aberto,l=k==='feed'?d.feed:d.reporte.escalonamentos;l.push(k==='feed'?{titulo:'',subtitulo:'',texto:''}:{texto:''});repMarcar();repRender();
 document.getElementById(k==='feed'?`rep-feed-${l.length-1}-titulo`:`rep-topico-${l.length-1}`)?.focus();}
function repRemover(k,i){
 const d=reporte.aberto,lista=k==='feed'?d.feed:d.reporte.escalonamentos,[item]=lista.splice(i,1);repMarcar();repRender();
 toast(k==='feed'?'Publicação removida.':'Tópico removido.',false,{rotulo:'Desfazer',fn:()=>{lista.splice(i,0,item);repMarcar();if(reporte.aberto===d)repRender();}});
}
/* qualquer edição agenda o salvamento automático (2 s depois da última) */
function repMarcar(){
 if(reporte.conflito)return;
 reporte.alteracoes++;reporte.sujo=true;repSalvo('Alterações não salvas','pendente');
 clearTimeout(reporte.timer);reporte.timer=setTimeout(()=>{if(reporte.ocupado)return repMarcar();repSalvar(true);},2000);
}
function repSalvo(txt,cls){const el=document.getElementById('rep-salvo');if(el){el.textContent=txt;el.className='rep-salvo '+(cls||'');}}
async function repSalvar(silencioso=false){
 if(reporte.uploads){if(!silencioso)toast('Aguarde o envio da imagem.',true);return false;}
 if(reporte.salvando){await reporte.salvando;return reporte.sujo?repSalvar(silencioso):!reporte.conflito;}
 if(reporte.ocupado||reporte.conflito||!reporte.aberto||repTravado(reporte.aberto))return false;
 clearTimeout(reporte.timer);reporte.ocupado=true;repSalvo('Salvando','pendente');
 const d=reporte.aberto,r=d.reporte,alteracoes=reporte.alteracoes;
 r.etapa=Math.max(r.etapa||1,Math.min(reporte.passo,3));
 const p=structuredClone(repEhLider(d)
  ? {id:r.id,versao:r.versao,etapa:r.etapa,apontamentos:r.apontamentos,escalonamentos:r.escalonamentos,feed:d.feed}
  : {...r,feed:d.feed});
 reporte.salvando=(async()=>{
  try{
   const res=await repRPC('reporte_salvar',{p});r.versao=res.versao;
   reporte.sujo=reporte.alteracoes!==alteracoes;
   repSalvo(reporte.sujo?'Alterações não salvas':'Salvo às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}),reporte.sujo?'pendente':'ok');
   if(!silencioso)toast('Rascunho salvo.');return true;
  }catch(e){repSalvo('Não foi possível salvar','pendente');repErro(e);return false;}
  finally{reporte.ocupado=false;reporte.salvando=null;}
 })();
 return reporte.salvando;
}
function repRecarregar(){
 clearTimeout(reporte.timer);reporte.aberto=null;reporte.lider=null;reporte.sujo=false;reporte.conflito=false;pageReporte();
}

function repErro(e){
 const el=document.getElementById('rep-aviso');
 if(el&&/outra sessão/.test(e.message)){reporte.conflito=true;clearTimeout(reporte.timer);el.innerHTML=UI.nota('erro',`<b>${esc(e.message)}</b><div class="n-acoes"><button type="button" class="btn ghost" onclick="repRecarregar()">Recarregar o reporte</button></div>`);el.scrollIntoView({block:'nearest'});return;}
 falha(e,'Não foi possível salvar o reporte');
}
async function repEnviar(){
 if(repEhLider())return repEnviarLider();
 if(reporte.ocupado)return;
 const r=reporte.aberto.reporte;
 if(r.apontamentos.some(a=>a.sinalizado&&!String(a.justificativa||'').trim())){document.getElementById('rep-enviar')?.blur();return toast('Informe a justificativa dos membros sinalizados.',true);}
 if(!await NRO.perguntar({titulo:'Enviar o reporte?',texto:'Depois do envio, não há edição. As sinalizações vão para o Pessoal e as publicações, para a mesa editorial.',botao:'Enviar reporte'}))return;
 r.etapa=3;if(!await repSalvar(true))return;
 reporte.ocupado=true;
 try{await repRPC('reporte_enviar',{p_id:r.id,p_versao:r.versao});await carregarObrigacoes();toast('Reporte enviado.');reporte.aberto=null;location.hash='#/servicos/reporte';}
 catch(e){falha(e,'Não foi possível enviar o reporte');}finally{reporte.ocupado=false;}
}
async function repVincular(i,codigo){
 const item=reporte.aberto.reporte.escalonamentos[i],msg=document.getElementById('rep-vinc-'+i);delete item.atividade_id;delete item.codigo;repMarcar();
 if(!codigo.trim()){if(msg)msg.textContent='';return;}
 const {data,error}=await sb.from('atividades').select('id,codigo').eq('codigo',codigo.trim().toUpperCase()).maybeSingle();
 if(error||!data){if(msg){msg.textContent='Código não encontrado. Confira no quadro de atividades.';msg.classList.add('n-erro');}return;}
 item.atividade_id=data.id;item.codigo=data.codigo;repMarcar();if(msg){msg.classList.remove('n-erro');msg.innerHTML=repLigada(item);}
}
async function repImagem(i,file){
 if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024){toast('Use PNG, JPEG ou WebP de até 5 MB.',true);return;}
 const ext=({ 'image/png':'png','image/jpeg':'jpg','image/webp':'webp'})[file.type];
 const aberto=reporte.aberto,item=aberto.feed[i],status=()=>reporte.aberto===aberto?document.getElementById('rep-img-status-'+i):null;
 reporte.uploads++;if(status())status().textContent='Enviando';
 const path=`${aberto.reporte.id}/${crypto.randomUUID()}.${ext}`;
 try{const {error}=await sb.storage.from('feed').upload(path,file,{contentType:file.type});if(error)throw error;
 item.imagem_path=path;if(status())status().textContent='Imagem anexada.';repMarcar();
 }catch(e){if(status())status().textContent='';falha(e,'Não foi possível anexar a imagem');}finally{reporte.uploads--;}
}

/* ---------------- reporte por liderança direta (2.19.1) ---------------- */
const REP_ENVIO_LIDER='As avaliações vão para a ficha de cada pessoa. As sinalizações abrem o acompanhamento no PMO ou, na segunda em 60 dias, o desligamento. As publicações vão para a mesa editorial.';
const repPodeEditarLider=()=>repEhLider()&&!repTravado(reporte.aberto)&&!reporte.conflito&&!reporte.mutando;
function repAvisoCobranca(){
 if(state.obrigacao?.reporte?.status!=='obrigatoria')return '';
 return UI.nota('atencao','<div class="rep-faixa" role="alert"><b>Reporte não enviado até sexta, 16h.</b><button type="button" class="btn ghost" onclick="repAusente()">Registrar ausência</button></div>');
}
async function repAusente(){
 const cobranca=state.obrigacao?.reporte;
 if(cobranca?.status!=='obrigatoria'||reporte.ocupado||reporte.mutando)return;
 if(!await NRO.perguntar({titulo:'Registrar ausência na semana?',texto:'O reporte fica dispensado e ninguém é avaliado.',botao:'Registrar ausência'}))return;
 if(state.obrigacao?.reporte!==cobranca||reporte.ocupado||reporte.mutando)return;
 reporte.mutando=true;$('#main').inert=true;clearTimeout(reporte.timer);
 try{
  if(reporte.salvando)await reporte.salvando;
  await repRPC('reporte_ausente',{p_ciclo:cobranca.ciclo_id});
  reporte.sujo=false;reporte.conflito=false;reporte.aberto=null;reporte.lider=null;
  await carregarObrigacoes();location.hash='#/';
 }catch(e){falha(e,'Não foi possível registrar a ausência');}
 finally{reporte.mutando=false;$('#main').inert=false;}
}
function repAvisoLider(d){
 const r=d.reporte,c=d.ciclo;
 if(d.suspensa&&!r.enviado_em)return UI.nota('',`<div role="status"><b>Reporte suspenso nesta semana.</b>${repTravado(d)?'':' O envio é opcional.'}</div>`);
 if(r.enviado_em)return UI.nota(r.atrasado?'atencao':'ok',`<div role="status"><b>Reporte enviado em ${esc(repMomento(r.enviado_em))}.</b>${r.atrasado?' Fora do prazo.':''}</div>`);
 if(repTravado(d))return UI.nota('atencao','<div role="status"><b>Semana encerrada.</b> Somente leitura.</div>');
 if(new Date(c.prazo)<=new Date())return UI.nota('atencao','<div role="status"><b>Fora do prazo.</b> O envio fica aberto até a próxima sprint, marcado como atrasado.</div>');
 if(d.mudancas){
  const nomes=k=>(d.mudancas[k]||[]).map(p=>esc(p.nome)).join(', ')||'ninguém';
  return UI.nota('',`<div class="rep-faixa" role="status"><span><b>Mudança na equipe desde a abertura.</b> Entram: ${nomes('entram')}. Saem: ${nomes('saem')}.</span><button type="button" class="btn ghost" onclick="repAtualizarEquipe()">Atualizar a lista</button></div>`);
 }
 return '';
}
function repRenderLider(){
 const d=reporte.lider,n=reporte.passo,travado=repTravado(d);
 const prazo=new Date(d.ciclo.prazo)<=new Date()&&!d.reporte.enviado_em?UI.estado('vencido','Fora do prazo'):d.reporte.enviado_em?'':repPrazo(d.ciclo);
 const corpo=[repPassoLider,repPassoEscal,repPassoFeed,repRevisaoLider][n-1](d,travado);
 $('#main').innerHTML=repAvisoCobranca()+repCab({guia:repGuia(d.ciclo),meta:[prazo],acoes:repAcoes()})
  +repAvisoLider(d)+repFluxo(corpo,n,travado,k=>'#/servicos/reporte/'+k);
}
/* a escolha de um valor entre dois, com as setas do teclado */
function repChaveLider(p,a,i,k,travado){
 const rot=k==='entregas'?'Entregas':'Assiduidade';
 return `<div role="cell" class="rep-g-chave" data-rot="${rot}"><div class="n-recorte" role="radiogroup" aria-label="${rot} de ${esc(p.nome)}" onkeydown="repTeclaLider(event,${i},'${k}')">${REP_NOTAS.map(([v,t],j)=>
  `<button type="button" role="radio" aria-checked="${a[k]===v}" tabindex="${a[k]===v?'0':'-1'}"${j?' class="rep-ins"':''}${travado?' disabled':''} onclick="repApontLider(${i},'${k}','${v}')">${t}</button>`).join('')}</div></div>`;
}
function repLinhaLider(p,i,travado){
 const a=reporte.lider.reporte.apontamentos.find(x=>x.registro===p.registro),m=repMembro(p.registro);
 return `<div class="rep-g-linha" role="row" id="rep-pessoa-${i}">
  ${repPessoa({...m,nome:p.nome},p.origem==='direto'?'Liderado direto':'Participante: '+(p.justificativa||''),p.origem==='excepcional'&&!travado?repTirar('Remover participante '+p.nome,`repRetirarParticipante(${i})`):'')}
  ${['assiduidade','entregas'].map(k=>repChaveLider(p,a,i,k,travado)).join('')}
  <div role="cell" class="rep-g-sinal">${a.sinalizacao?`${UI.estado('vencido','Sinalizado')}<button type="button" class="btn mini" onclick="repSinalizarLider(${i})">${travado?'Ver sinalização':'Ver ou retirar'}</button>`
   :travado?'':`<button type="button" class="btn ghost mini" onclick="repSinalizarLider(${i})">Sinalizar</button>`}</div></div>`;
}
function repPassoLider(d,travado){
 const mais=travado?'':`<button type="button" class="btn ghost" onclick="repAdicionarParticipante()">${UI.ic('mais')}Adicionar participante</button>`,l=d.reporte.pessoas;
 return repPasso('Apontamentos','As avaliações ficam na ficha de cada pessoa.',l.length?mais:'',l.length?repGrade(l.map((p,i)=>repLinhaLider(p,i,travado)).join(''),'Apontamentos da equipe'):repVazio('Nenhum liderado direto.',mais));
}
function repApontLider(i,k,v){
 if(!repPodeEditarLider())return;
 const p=reporte.lider.reporte.pessoas[i],a=reporte.lider.reporte.apontamentos.find(x=>x.registro===p.registro);
 a[k]=v;repMarcar();
 const grupo=document.querySelector(`#rep-pessoa-${i} .n-recorte[aria-label="${k==='entregas'?'Entregas':'Assiduidade'} de ${CSS.escape(p.nome)}"]`);
 if(grupo)for(const [j,btn] of [...grupo.querySelectorAll('button')].entries()){
  const marcado=v===['SUFICIENTE','INSUFICIENTE'][j];btn.setAttribute('aria-checked',String(marcado));btn.tabIndex=marcado?0:-1;
 }
}
function repTeclaLider(ev,i,k){
 if(!repPodeEditarLider()||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(ev.key))return;
 ev.preventDefault();const botoes=[...ev.currentTarget.querySelectorAll('button')],atual=botoes.indexOf(ev.target);
 const proximo=ev.key==='Home'?0:ev.key==='End'?1:(atual+1)%2;
 repApontLider(i,k,['SUFICIENTE','INSUFICIENTE'][proximo]);botoes[proximo].focus();
}
function repSinalizarLider(i){
 if(!repEhLider())return;
 const p=reporte.lider.reporte.pessoas[i],a=reporte.lider.reporte.apontamentos.find(x=>x.registro===p.registro),travado=repTravado(reporte.lider);
 if(travado&&!a.sinalizacao)return;
 const nome=esc(p.nome.split(' ')[0]);
 reporte.folha=NRO.folha({titulo:'Sinalizar '+p.nome,persistente:!travado,
  corpoHtml:UI.nota('atencao','A primeira leva a uma reunião com o PMO. Outra em até 60 dias abre o desligamento.')
   +UI.campo({id:'rep-relato',rotulo:'Acordo não cumprido',linhas:4,valor:a.sinalizacao?.relato||'',exemplo:'O que foi combinado e o que aconteceu',extra:{required:true,readonly:!!travado,oninput:'repValidarSinal()'}})
   +`<label class="n-marca"><input type="checkbox" id="rep-conversa" required onchange="repValidarSinal()"${a.sinalizacao?.conversa_confirmada?' checked':''}${travado?' disabled':''}>Conversa com ${nome} já feita</label>`,
  peHtml:travado?'<button type="button" class="btn ghost" data-fecha="">Fechar</button>'
   :`<button type="button" class="btn solid" id="rep-sinal-confirmar" onclick="repConfirmarSinal(${i})" disabled>Sinalizar</button><button type="button" class="btn" data-fecha="">Cancelar</button>${a.sinalizacao?`<button type="button" class="btn perigo rep-fim" onclick="repConfirmarSinal(${i},true)">Retirar a sinalização</button>`:''}`});
 repValidarSinal();$('#rep-relato').focus();
}
/* a folha aberta (sinalização ou participante) */
const repFecharFolha=()=>{reporte.folha?.close();reporte.folha=null;};
function repValidarSinal(){
 const btn=$('#rep-sinal-confirmar');if(btn)btn.disabled=!$('#rep-relato').value.trim()||!$('#rep-conversa').checked;
}
function repConfirmarSinal(i,retirar=false){
 if(!repPodeEditarLider())return;
 const relato=$('#rep-relato').value.trim();if(!retirar&&(!relato||!$('#rep-conversa').checked))return;
 const p=reporte.lider.reporte.pessoas[i],a=reporte.lider.reporte.apontamentos.find(x=>x.registro===p.registro);
 a.sinalizacao=retirar?null:{relato,conversa_confirmada:true};repMarcar();repFecharFolha();
 document.getElementById('rep-pessoa-'+i).outerHTML=repLinhaLider(p,i,false);
 document.querySelector('#rep-pessoa-'+i+' .rep-g-sinal .btn')?.focus();
}
function repAdicionarParticipante(){
 if(!repPodeEditarLider())return;
 reporte.folha=NRO.folha({titulo:'Adicionar participante',persistente:true,
  corpoHtml:`<div class="fld"><label for="rep-part-busca">Pessoa</label><div class="n-busca">${UI.ic('buscar')}<input id="rep-part-busca" type="search" placeholder="Nome" autocomplete="off" oninput="repBuscarParticipante()"></div>
   <div id="rep-part-opcoes" class="rep-gente" role="radiogroup" aria-label="Participante"></div></div>`
   +UI.campo({id:'rep-part-motivo',rotulo:'Motivo',linhas:2,exemplo:'Apoia o projeto neste mês',info:'Aparece ao lado do nome no reporte.',extra:{required:true,oninput:'repValidarParticipante()'}}),
  peHtml:'<button type="button" class="btn solid" id="rep-part-confirmar" onclick="repConfirmarParticipante()" disabled>Adicionar participante</button><button type="button" class="btn" data-fecha="">Cancelar</button>'});
 repBuscarParticipante();$('#rep-part-busca').focus();
}
function repCandidatos(){
 const pessoas=reporte.lider.reporte.pessoas;
 return orgAtivos().filter(m=>m.registro!==reporte.lider.reporte.autor&&!pessoas.some(p=>p.registro===m.registro));
}
function repBuscarParticipante(){
 const termo=$('#rep-part-busca').value.trim().toLocaleLowerCase('pt-BR');
 const escolhido=document.querySelector('input[name="rep-participante"]:checked')?.value;
 const lista=repCandidatos().filter(m=>m.nome.toLocaleLowerCase('pt-BR').includes(termo));
 $('#rep-part-opcoes').innerHTML=lista.length?lista.map(m=>`<label class="rep-gente-i"><input type="radio" name="rep-participante" value="${esc(m.registro)}"${String(m.registro)===escolhido?' checked':''} aria-label="${esc(m.nome)}" onchange="repValidarParticipante()">${UI.pessoa(m)}</label>`).join(''):UI.vazio({texto:'Nenhuma pessoa encontrada.'});
 repValidarParticipante();
}
function repValidarParticipante(){
 $('#rep-part-confirmar').disabled=!document.querySelector('input[name="rep-participante"]:checked')||!$('#rep-part-motivo').value.trim();
}
async function repConfirmarParticipante(){
 if(!repPodeEditarLider())return;
 const reg=Number(document.querySelector('input[name="rep-participante"]:checked')?.value),motivo=$('#rep-part-motivo').value.trim();
 if(!motivo||!repCandidatos().some(m=>m.registro===reg))return;
 await repAlterarEquipe('reporte_participante',{p_registro:reg,p_justificativa:motivo,p_incluir:true});
}
async function repRetirarParticipante(i){
 if(!repPodeEditarLider())return;
 const p=reporte.lider.reporte.pessoas[i];if(p.origem!=='excepcional')return;
 if(await NRO.perguntar({titulo:`Remover ${p.nome} do reporte?`,botao:'Remover participante',perigo:true}))
  await repAlterarEquipe('reporte_participante',{p_registro:p.registro,p_justificativa:null,p_incluir:false});
}
async function repAtualizarEquipe(){await repAlterarEquipe('reporte_cadeia_atualizar',{});}
async function repAlterarEquipe(nome,args){
 if(!repPodeEditarLider())return;
 reporte.mutando=true;$('#main').inert=true;
 try{
  if(reporte.salvando&&!await reporte.salvando)return;
  if(reporte.sujo&&!await repSalvar(true))return;
  const r=reporte.lider.reporte;reporte.ocupado=true;
  const res=await repRPC(nome,{p_id:r.id,p_versao:r.versao,...args});r.versao=res.versao;
  repFecharFolha();reporte.aberto=null;reporte.lider=null;await pageReporte();
 }catch(e){repErro(e);}finally{reporte.ocupado=false;reporte.mutando=false;$('#main').inert=false;}
}
function repRevisaoLider(d){
 const r=d.reporte,nomes=lista=>lista.map(a=>esc(r.pessoas.find(p=>p.registro===a.registro)?.nome||repMembro(a.registro).nome)).join(', ')||'Ninguém';
 return repResumo(d,[['Pessoas avaliadas',String(r.pessoas.length)],['Com algo insuficiente',nomes(r.apontamentos.filter(a=>a.entregas==='INSUFICIENTE'||a.assiduidade==='INSUFICIENTE'))],['Sinalizadas',nomes(r.apontamentos.filter(a=>a.sinalizacao))]],repMembro(r.autor).nome);
}
async function repEnviarLider(){
 if(!repPodeEditarLider()||reporte.ocupado||reporte.uploads)return;
 const d=reporte.lider,r=d.reporte;
 if(r.apontamentos.some(a=>a.sinalizacao&&(!a.sinalizacao.relato.trim()||a.sinalizacao.conversa_confirmada!==true)))return toast('Confira o relato e a conversa das pessoas sinalizadas.',true);
 if(!await NRO.perguntar({titulo:'Enviar o reporte?',texto:REP_ENVIO_LIDER,botao:'Enviar reporte'}))return;
 if(reporte.lider!==d||!repPodeEditarLider())return;
 reporte.mutando=true;$('#main').inert=true;
 try{
  r.etapa=3;if(!await repSalvar(true))return;
  reporte.ocupado=true;
  const res=await repRPC('reporte_enviar',{p_id:r.id,p_versao:r.versao});
  await carregarObrigacoes();
  toast(res.atrasado?'Reporte enviado fora do prazo.':'Reporte enviado.');
  reporte.aberto=null;reporte.lider=null;await pageReporte();
 }catch(e){repErro(e);}finally{reporte.ocupado=false;reporte.mutando=false;$('#main').inert=false;}
}

/* ---------------- prazo e reunião (admin) ---------------- */
function repTelaConfig(){
 if(!souAdmin()){location.hash='#/servicos/reporte';return;}
 const c=reporte.painel.config,dias=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
 const linha=(titulo,info,campos)=>`<div class="n-ajuste"><div class="n-tit"><h3>${esc(titulo)}</h3>${UI.info(info,'Sobre '+titulo)}</div><div class="rep-campos">${campos}</div></div>`;
 const quando=k=>UI.campo({id:'rep-dia-'+k,rotulo:'Dia',opcoes:dias.map((x,i)=>[i,x]),valor:c['dia_'+k]})+UI.campo({id:'rep-hora-'+k,rotulo:'Horário',tipo:'time',valor:String(c['hora_'+k]||'').slice(0,5)});
 $('#main').innerHTML=UI.cab({titulo:'Configurar ciclo',voltar:['Reporte semanal','#/servicos/reporte'],info:'Prazo e reunião mudam a partir da próxima semana.'})
  +`<div class="n-ajustes">${linha('Prazo','Depois dele, o portal exige o envio antes das outras telas.',quando('prazo'))}${linha('Reunião da gerência','',quando('reuniao'))}
   ${linha('Reporte por liderança','Vale a partir da sprint desta data.',UI.campo({id:'rep-modelo-desde',rotulo:'Desde',tipo:'date',valor:c.modelo_lider_desde||''}))}
   ${linha('Suspensão','Sem aviso e sem cobrança no período. Em branco no fim, dura até a retomada; em branco no começo, o reporte volta.',UI.campo({id:'rep-susp-de',rotulo:'De',tipo:'date',valor:c.suspenso_desde||''})+UI.campo({id:'rep-susp-ate',rotulo:'Até',tipo:'date',valor:c.suspenso_ate||''}))}</div>
  <div class="n-decisao"><a class="btn dir" href="#/servicos/reporte">Cancelar</a><button type="button" class="btn solid" onclick="repConfigSalvar()">Salvar</button></div>`;
}
async function repConfigSalvar(){
 try{const p={};for(const k of ['prazo','reuniao']){p['dia_'+k]=Number($('#rep-dia-'+k).value);p['hora_'+k]=$('#rep-hora-'+k).value;}
 p.modelo_lider_desde=$('#rep-modelo-desde').value||null;
 p.suspenso_desde=$('#rep-susp-de').value||null;p.suspenso_ate=p.suspenso_desde?($('#rep-susp-ate').value||null):null;
 if(p.suspenso_ate&&p.suspenso_ate<p.suspenso_desde){UI.erroNoCampo('rep-susp-ate','O fim vem antes do começo.');return;}
 await repRPC('reporte_configurar',{p});toast('Ciclo configurado.');location.hash='#/servicos/reporte';}catch(e){falha(e,'Não foi possível configurar o ciclo');}
}
/* ---------------- o painel da semana (modelo por liderança, 2.19.1) ---------------- */
const REP_SIT_LIDER={enviado:['aprovado','Enviado'],ausente:['cancelado','Ausente'],ferias:['cancelado','Férias'],pendente:['espera','Pendente']};
const repSituacao=x=>x.situacao==='enviado'&&x.atrasado?['vencido','Atrasado']:REP_SIT_LIDER[x.situacao]||['aberto',x.situacao];
async function repTelaPainel(){
 reporte.consolidado=await repRPC('reporte_consolidado_pode').then(v=>v===true,()=>false);
 if(!reporte.consolidado){location.hash='#/servicos/reporte';return;}
 const d=await repRPC('reporte_lider_painel');
 reporte.liderPainel=d;
 const c=d.ciclo,ls=d.lideres||[];
 const conta=s=>ls.filter(x=>x.situacao===s).length,atras=ls.filter(x=>x.atrasado).length,env=conta('enviado'),fora=conta('ausente')+conta('ferias');
 $('#main').innerHTML=UI.cab({titulo:'Painel da semana',voltar:['Reporte semanal','#/servicos/reporte'],guia:repGuia(c),
   acoes:[`<button type="button" class="btn ghost" onclick="repPDF()">${UI.ic('baixar')}Baixar reporte unificado</button>`,souAdmin()?`<a class="btn ghost" href="#/servicos/reporte/config">${UI.ic('ajustes')}Configurar ciclo</a>`:''].filter(Boolean)})
  +(ls.length?UI.metricas([[env,'Enviados',{un:`de ${ls.length}`,sub:atras?`${atras} fora do prazo`:'',peHtml:UI.partes([[env-atras,'ok','no prazo'],[atras,'atencao','fora do prazo'],[fora,'fraco','ausentes ou em férias'],[conta('pendente'),'falta','pendentes']])}],
    [conta('pendente'),'Pendentes'],[fora,'Ausentes ou em férias']])
   +UI.tabela({id:'rep-painel',rotulo:'Lideranças da semana',linhas:ls,chave:x=>x.registro??x.nome,ordem:['nome',1],conta:['liderança','lideranças'],
     filtros:[{chave:'sit',nome:'Situação',opcoes:[...new Set(ls.map(x=>repSituacao(x)[1]))].map(t=>[t,t]),valor:x=>repSituacao(x)[1]}],colunas:[
     {chave:'nome',nome:'Liderança',valor:x=>x.nome,html:x=>UI.pessoa({...repMembro(x.registro),nome:x.nome},false,'p')},
     {chave:'sit',nome:'Situação',cel:'fim',valor:x=>repSituacao(x)[1],html:x=>UI.estado(...repSituacao(x))},
     {chave:'env',nome:'Enviado em',valor:x=>x.enviado_em||'',html:x=>esc(repMomento(x.enviado_em))}]})
   :repVazio('Nenhuma liderança com reporte nesta semana.'));
}
async function repPDF(){
 try{const d=await repRPC('reporte_unificado',{p_ciclo:(reporte.liderPainel||reporte.painel).ciclo.id});
 await precisaDocNRO();
 const doc=DocNRO.reporteUnificado(d);DocNRO.baixar(doc,'Reporte semanal '+(reporte.liderPainel||reporte.painel).ciclo.semana+'.pdf');
 }catch(e){falha(e,'Não foi possível gerar o reporte');}
}
