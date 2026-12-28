/* Marca no SOMA: só o que exige login. Os arquivos públicos (logos, fundos,
   kit de interface, prompts) moram em brand.neurodynamics.dev.
     #/marca              os modelos de documentos e peças, ligados a Arquivos
     #/marca/fotos        a galeria: as fotos aprovadas no banco de imagens do Studio (mod-fotos, 2.24.0)
     #/marca/linkedin     as capas do LinkedIn, para o perfil de cada pessoa e para a página (2.27.0)
     #/marca/assinatura   a assinatura de e-mail, com os dados da ficha
     #/marca/config       o vínculo de cada modelo com uma série de Arquivos
   Arquivos é o único dono do download controlado. As capas do LinkedIn moram
   no manual (downloads/linkedin/): esta tela lê o manifesto de lá e baixa os
   arquivos de lá, sem cópia no portal.
   A grade de ladrilhos (.gal) é de css/fotos.css, a mesma da galeria. */
const marca={vinculos:[],rol:[],pode:new Map(),assinatura:{},filtro:'todos',tipo:'completa',cliente:'gmail',capas:null,liIdioma:'todos',liEstilo:'todos'};
const MARCA_BASE='https://brand.neurodynamics.dev/';
const MARCA_ITENS=[
 ['relatorio','Relatório formal','relatorio-capa'],['apresentacao-formal','Apresentação formal','deck-formal-capa'],
 ['apresentacao-marca','Apresentação da marca','deck-marca-capa'],['carta','Carta','timbre-executivo'],['memorando','Memorando','timbre-operacional'],
 ['documentos-e-registros','Documentos e registros','relatorio-texto'],['boletim','Boletim','email-boletim'],['comunicado','Comunicado','email-comunicado-retina'],
 ['certificado','Certificado','certificado',true],['certificado-marca','Certificado da marca','certificado-marca-ion',true],
 ['convite','Convite','convite-cortex',true],['selo','Selo','certificado',true],['cracha','Crachá','cracha-ficha',true],['cartao','Cartão de visita','cartao-frente',true]
];

const marcaSecoes=atual=>UI.secoes([['','Modelos','#/marca'],['fotos','Galeria de fotos','#/marca/fotos'],['linkedin','Capas do LinkedIn','#/marca/linkedin'],['assinatura','Assinatura de e-mail','#/marca/assinatura'],['skill','Skill de IA','#/marca/skill'],docGestor()&&['config','Configurações','#/marca/config']],atual,'Marca');
/* mod-fotos recebe esta função para desenhar a galeria com o cabeçalho da Marca */
const marcaTopo=(titulo,atual,{info,guia,acoes}={})=>UI.cab({titulo,info,guia,acoes})+marcaSecoes(atual);
const marcaErro=(titulo,e,fazer)=>UI.nota('erro',`<b>${esc(titulo)}</b><p>${esc(e.message||String(e))}. Confira a conexão e tente de novo.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="${fazer}">Tentar de novo</button></div>`);
const marcaManual=(texto,caminho='',cls='ghost')=>`<a class="btn ${cls}" href="${MARCA_BASE}${caminho}" target="_blank" rel="noopener">${UI.ic('abrir-fora')}${esc(texto)}</a>`;
/* um ladrilho: a imagem em cima; sem ela, fica o ícone do assunto */
const marcaLadrilho=({classe='',img,icone,titulo,meta,acoes})=>`<article class="n-superficie gal-item ${classe}"><div class="gal-foto">${UI.ic(icone)}<img loading="lazy" src="${esc(img)}" alt="" onerror="this.remove()"></div>
  <div class="gal-corpo"><h2>${esc(titulo)}</h2>${meta?`<div class="gal-meta">${meta}</div>`:''}${acoes?`<div class="gal-acoes">${acoes}</div>`:''}</div></article>`;

async function pageMarca(sub){
 if(sub==='interfaces')return marcaInterfaces();
 if(sub==='fotos'){
  try{await carregarModulo('fotos');}
  catch(e){$('#main').innerHTML=marcaTopo('Galeria de fotos','fotos')+marcaErro('A galeria não carregou.',e,"pageMarca('fotos')");return;}
  return fotoGaleria(marcaTopo);
 }
 if(sub==='linkedin')return marcaLinkedin();
 if(sub==='assinatura')return marcaAssinatura();
 if(sub==='skill')return marcaSkill();
 if(sub==='config'&&!docGestor()){location.hash='#/marca';return;}
 const topo=marcaTopo(sub==='config'?'Configurações':'Modelos',sub||'');
 $('#main').innerHTML=topo+UI.secao({corpoHtml:UI.esqueleto(6)});
 try{const [v,r]=await Promise.all([sb.from('marca_vinculos').select('*'),sb.from('doc_rol').select('*').is('pn',null)]);
 if(v.error||r.error)throw v.error||r.error;marca.vinculos=v.data||[];marca.rol=r.data||[];
 await Promise.all(marca.rol.map(async a=>{const {data,error}=await sb.rpc('doc_pode_ler',{p_arquivo:a.id});marca.pode.set(a.id,!error&&data===true);}));
 if(sub==='config')return await marcaConfig();marcaModelos();
 }catch(e){$('#main').innerHTML=topo+marcaErro('Os modelos não carregaram.',e,`pageMarca(${sub?`'${sub}'`:''})`);}
}
const marcaArquivo=chave=>{const v=marca.vinculos.find(x=>x.chave===chave);return v&&marca.rol.find(x=>x.serie_id===v.serie_id)||null;};

/* ---------------- os modelos ---------------- */
function marcaFiltro(k){marca.filtro=k;marcaModelos();}
function marcaModelos(){
 const f=marca.filtro,lista=MARCA_ITENS.filter(i=>f==='todos'||(f==='controlados')===!!i[3]);
 const vigor=MARCA_ITENS.filter(([k])=>marcaArquivo(k)?.rev_vigente).length;
 const ladrilho=([k,n,img])=>{
  const a=marcaArquivo(k),pode=a&&marca.pode.get(a.id);
  const sit=!a?UI.estado('aberto','Sem arquivo'):a.rev_vigente?UI.estado('aprovado','Em vigor'):UI.estado('espera','Sem versão em vigor');
  const acao=a?`<a class="btn ghost mini" href="#/arquivos/${esc(a.codigo)}">${pode?'Abrir em Arquivos':UI.ic('cadeado')+'Download restrito'}</a>`
   :docGestor()?`<a class="btn ghost mini" href="#/marca/config" aria-label="Ligar a um arquivo, ${esc(n)}">Ligar a um arquivo</a>`:'';
  return marcaLadrilho({classe:'marca-tile',img:`${MARCA_BASE}assets/manual/${img}.jpg`,icone:'documento',titulo:n,meta:(a?`<span class="n-cod">${esc(a.codigo)}</span>`:'')+sit,acoes:acao});};
 $('#main').innerHTML=marcaTopo('Modelos','',{
   guia:`${vigor} de ${MARCA_ITENS.length} com versão em vigor.`,
   acoes:[marcaManual('Manual da marca','','solid')]})
  +`<div class="gal-barra">${UI.recorte([['todos','Todos'],['uso','Do dia a dia'],['controlados','Controlados']],f,'marcaFiltro','Tipo')}<span class="n-ajuda" role="status">${lista.length} modelos</span></div>`
  +`<div class="gal marca-modelos">${lista.map(ladrilho).join('')}</div>`;
}

/* ---------------- as capas do LinkedIn (2.27.0) ----------------
   Do manifesto do manual (downloads/linkedin/index.json). "perfil" é o banner
   de cada pessoa, com a logo; "empresa", a capa da página da NeuroDynamics. */
const MARCA_LI_IDIOMA={en:'Inglês',pt:'Português'},MARCA_LI_ESTILO={foto:'Foto inteira',faixa:'Foto e faixa'};
function marcaLiIdioma(k){marca.liIdioma=k;marcaLinkedin();}
function marcaLiEstilo(k){marca.liEstilo=k;marcaLinkedin();}
function marcaLiTodas(){marca.liIdioma='todos';marca.liEstilo='todos';marcaLinkedin();}
async function marcaLinkedin(){
 const topo=marcaTopo('Capas do LinkedIn','linkedin',{
  info:'No perfil, a sua foto cobre o canto inferior esquerdo da capa.',
  acoes:[marcaManual('Manual da marca','downloads#linkedin')]});
 if(!marca.capas){
  $('#main').innerHTML=topo+UI.secao({corpoHtml:UI.esqueleto(4)});
  try{const r=await fetch(MARCA_BASE+'downloads/linkedin/index.json',{cache:'no-cache'});if(!r.ok)throw new Error('O manual respondeu '+r.status);
   marca.capas=(await r.json()).capas||[];}
  catch(e){$('#main').innerHTML=topo+marcaErro('As capas não abriram.',e,'marcaLinkedin()');return;}
 }
 /* o filtro só aparece quando há mais de uma opção no manifesto (2.27.1: as capas ficaram todas em inglês) */
 const recorte=(rot,chave,campo,nomes,fn)=>{const ha=[...new Set(marca.capas.map(c=>c[campo]))];
  if(ha.length<2){marca[chave]='todos';return '';}
  return UI.recorte([['todos','Todas'],...ha.map(k=>[esc(k),nomes[k]||k])],marca[chave],fn,rot);};
 const filtros=recorte('Idioma','liIdioma','idioma',MARCA_LI_IDIOMA,'marcaLiIdioma')+recorte('Estilo','liEstilo','estilo',MARCA_LI_ESTILO,'marcaLiEstilo');
 const lista=marca.capas.filter(c=>(marca.liIdioma==='todos'||c.idioma===marca.liIdioma)&&(marca.liEstilo==='todos'||c.estilo===marca.liEstilo));
 const baixar=(c,tipo,texto)=>`<button type="button" class="btn ghost mini" onclick="marcaBaixarCapa('${esc(c.id)}','${tipo}')">${UI.ic('baixar')}<span class="sr">Baixar para </span>${texto}</button>`;
 const ladrilho=c=>marcaLadrilho({classe:'li-tile',img:MARCA_BASE+c.previa,icone:'imagem',titulo:c.frase,
  meta:`<span class="n-tag">${esc(MARCA_LI_IDIOMA[c.idioma]||c.idioma)}</span><span class="n-tag">${esc(MARCA_LI_ESTILO[c.estilo]||c.estilo)}</span><small>Foto de ${esc(c.foto?.autor||'autoria não informada')}, ${esc(c.foto?.banco||'Unsplash')}</small>`,
  acoes:baixar(c,'perfil','Perfil')+baixar(c,'empresa','Página da empresa')});
 $('#main').innerHTML=topo+(marca.capas.length?`<div class="gal-barra">${filtros}<span class="n-ajuda" role="status">${lista.length} ${lista.length===1?'capa':'capas'}</span></div>`:'')
  +(lista.length?`<div class="gal larga">${lista.map(ladrilho).join('')}</div>`
   :UI.secao({corpoHtml:marca.capas.length?UI.vazio({titulo:'Nenhuma capa com esse filtro.',acaoHtml:'<button type="button" class="btn ghost" onclick="marcaLiTodas()">Ver todas</button>'})
   :UI.vazio({titulo:'Nenhuma capa no manual.'})}));
}
/* baixa do manual com o nome certo (o atributo download não vale entre domínios); sem rede, abre a imagem */
async function marcaBaixarCapa(id,tipo){
 const c=(marca.capas||[]).find(x=>x.id===id);if(!c)return;const url=MARCA_BASE+c[tipo].arquivo;
 try{const r=await fetch(url);if(!r.ok)throw new Error(r.status);const b=await r.blob(),a=document.createElement('a');
  a.href=URL.createObjectURL(b);a.download=`neurodynamics-linkedin-${tipo==='perfil'?'perfil':'empresa'}-${id}.jpg`;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000);
  toast(tipo==='perfil'?'Capa do perfil baixada.':'Capa da página baixada.');}
 catch(e){window.open(url,'_blank','noopener');}
}

/* ---------------- a qual série de Arquivos cada modelo aponta ---------------- */
async function marcaConfig(){
 const {data,error}=await sb.from('doc_series').select('*').order('prefixo');if(error)throw error;
 marca.series=data||[];marcaConfigDesenha();
}
function marcaConfigDesenha(){
 const ligado=k=>marca.vinculos.find(v=>v.chave===k)?.serie_id||'',faltam=MARCA_ITENS.filter(([k])=>!ligado(k)).length;
 const series=[['','Sem vínculo'],...marca.series.map(s=>[s.id,`NRO-${s.prefixo}-${String(s.sn).padStart(3,'0')} ${s.titulo}`])];
 $('#main').innerHTML=marcaTopo('Configurações','config',{info:'A série de Arquivos ligada ao modelo define a versão em vigor e quem pode baixar.',guia:faltam?`${faltam} de ${MARCA_ITENS.length} sem vínculo.`:'Todos os modelos ligados.'})
  +`<div class="n-ajustes marca-vinculos">${MARCA_ITENS.map(([k,n])=>`<div class="n-ajuste"><h3><label for="marca-${k}">${esc(n)}</label></h3>
   <select id="marca-${k}">${series.map(([v,t])=>`<option value="${esc(v)}"${String(ligado(k))===String(v)?' selected':''}>${esc(t)}</option>`).join('')}</select></div>`).join('')}
   <div class="n-acoes marca-vinculos-pe"><button type="button" class="btn solid" onclick="NRO.ocupado(this,marcaSalvar)">Salvar vínculos</button></div></div>`;
}
async function marcaSalvar(){
 if(!docGestor())return;
 const linhas=MARCA_ITENS.map(([chave])=>({chave,serie_id:$('#marca-'+chave).value||null}));
 const {error}=await sb.from('marca_vinculos').upsert(linhas);if(error)return falha(error,'Os vínculos não foram salvos');
 marca.vinculos=linhas;marcaConfigDesenha();toast('Vínculos salvos.');
}

/* a página antiga do kit de interface: o conteúdo mudou para o manual público */
function marcaInterfaces(){
 $('#main').innerHTML=marcaTopo('Interfaces','')+UI.secao({corpoHtml:UI.vazio({titulo:'O kit de interface fica no manual da marca.',acaoHtml:marcaManual('Manual da marca','','solid')})});
}

/* ---------------- a assinatura de e-mail ---------------- */
/* ---------------- a skill de IA (3.1.0) ----------------
   O zip e o guia nascem no brand (_skill/neurodynamics) e chegam em marca/skill/
   por scripts/empacotar-skill.py; não edite aqui. O conector é a função mcp, no
   perfil marca: quem confere o membro e o acesso ao Studio é o servidor. */
const MARCA_CONECTOR='https://rxzmkyjttzzpwtodqkve.supabase.co/functions/v1/mcp/marca';
const MARCA_IAS={
 claude:['Claude',['Em Customize, Connectors, adicione um conector personalizado com o endereço desta tela.','Entre com a conta do SOMA e escolha Permitir.','Em Customize, Skills, escolha Upload a skill e envie o arquivo baixado. A execução de código precisa estar ligada.']],
 chatgpt:['ChatGPT',['Em Settings, crie um conector com o endereço desta tela e autenticação OAuth.','Entre com a conta do SOMA e escolha Permitir.','No menu do perfil, em Skills, crie uma skill com o arquivo baixado.']],
 outras:['Outra IA',['Adicione um servidor MCP remoto com o endereço desta tela.','Entre com a conta do SOMA e escolha Permitir.','Se a IA aceitar skills, envie o arquivo baixado. Sem ela, funcionam as peças, as fotos, a revisão e a agenda.']]};
const marcaIaRecorte=()=>UI.recorte(Object.entries(MARCA_IAS).map(([k,[n]])=>[k,n]),marca.ia||'claude','marcaIa','Assistente');
const marcaIaPassos=()=>MARCA_IAS[marca.ia||'claude'][1].map(p=>`<li>${esc(p)}</li>`).join('');
function marcaIa(k){marca.ia=k;$('#marca-ia-qual').innerHTML=marcaIaRecorte();$('#marca-ia-passos').innerHTML=marcaIaPassos();document.querySelector('#marca-ia-qual [aria-pressed="true"]')?.focus();}
function marcaSkill(){
 const cria=podeStudio();
 $('#main').innerHTML=marcaTopo('Skill de IA','skill',{info:'Ensina a marca ao seu assistente de IA e liga ele ao SOMA. Funciona para membros ativos, com login.',
   acoes:[`<a class="btn solid" href="marca/skill/neurodynamics.zip" download="neurodynamics.zip">${UI.ic('baixar')}Baixar a skill</a>`]})
  +`<div class="marca-sig"><div>${UI.secao({titulo:'Recursos',info:'Criar exige acesso ao Studio, liberado pela gestão do Studio. A skill só escreve na agenda, e a publicação continua no Studio.',
    corpoHtml:UI.pares([...['Publicações','Documentos','Apresentações','Vídeos'].map(x=>[x,cria?'Liberado':'Exige acesso ao Studio']),['Banco de imagens','Liberado'],['Revisão de layout','Liberado'],['Agenda','Liberado']])})}</div>
   <div>${UI.secao({titulo:'Endereço do conector',corpoHtml:`<p class="n-cod marca-endereco">${esc(MARCA_CONECTOR)}</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="copiar(MARCA_CONECTOR)">${UI.ic('copiar')}Copiar endereço</button></div>`})}
   ${UI.secao({titulo:'Instalação',info:'Conector próprio e skills dependem do plano da IA e de quem administra a conta. Para desligar, use Aplicativos conectados.',
    corpoHtml:`<div id="marca-ia-qual">${marcaIaRecorte()}</div><div role="status"><ol class="marca-passos" id="marca-ia-passos">${marcaIaPassos()}</ol></div><div class="n-acoes"><a class="btn ghost" href="oauth/consent/">Aplicativos conectados</a></div>`})}</div></div>`;
}

const MARCA_CLIENTES={gmail:['Gmail',['Abra Configurações, Ver todas as configurações, Geral, Assinatura.','Cole a assinatura e salve.']],outlook:['Outlook',['Abra Configurações, Contas, Assinaturas.','Cole a assinatura e salve.']],outros:['Outro',['Cole a assinatura no editor de assinaturas do programa de e-mail.']]};
const marcaPassos=()=>MARCA_CLIENTES[marca.cliente][1].map(p=>`<li>${esc(p)}</li>`).join('');
function marcaAssinatura(){
 const m=state.membros.find(m=>m.registro===state.perfil.registro)||state.perfil;
 marca.assinatura={nome:m.nome||'',cargo:m.cargo||'',departamento:m.departamento||'',email:m.email_nro||m.email||'',telefone:m.telefone||'',pronomes:''};
 const campo=(k,rotulo,o={})=>UI.campo({id:'marca-sig-'+k,rotulo,valor:marca.assinatura[k],...o,extra:{oninput:`marca.assinatura.${k}=this.value;marcaSigRender()`,...o.extra}});
 $('#main').innerHTML=marcaTopo('Assinatura de e-mail','assinatura')
  +`<div class="marca-sig"><div>
   ${UI.secao({titulo:'Dados',info:'Preenchidos com a sua ficha. O que mudar nesta tela vale só para a assinatura.',corpoHtml:`${campo('nome','Nome')}${campo('cargo','Cargo')}${campo('departamento','Departamento')}${campo('email','E-mail',{tipo:'email'})}${campo('telefone','Telefone',{tipo:'tel',opcional:true})}${campo('pronomes','Pronomes',{opcional:true,exemplo:'ela/dela'})}`})}</div>
   <div>${UI.secao({titulo:'Prévia',acaoHtml:UI.recorte([['completa','Nova mensagem'],['resposta','Resposta']],marca.tipo,'marcaTipo','Tipo de assinatura'),
    corpoHtml:`<iframe id="marca-sig-previa" title="Prévia da assinatura" sandbox="allow-same-origin" onload="marcaPreviaFoco(this)"></iframe>
    <div class="n-acoes"><button type="button" class="btn solid" onclick="marcaCopiarHTML(marcaSigAtual())">${UI.ic('copiar')}Copiar assinatura</button><button type="button" class="btn ghost" onclick="copiar(marcaSigAtual())">${UI.ic('codigo')}Copiar HTML</button></div>`})}
   ${UI.secao({titulo:'Instalação',acaoHtml:`<span id="marca-sig-cliente">${marcaClienteRecorte()}</span>`,corpoHtml:`<div role="status"><ol class="marca-passos" id="marca-sig-ajuda">${marcaPassos()}</ol></div>`})}</div></div>`;
 marcaSigRender();
}
const marcaClienteRecorte=()=>UI.recorte(Object.entries(MARCA_CLIENTES).map(([k,[n]])=>[k,n]),marca.cliente,'marcaCliente','Programa de e-mail');
const marcaSigAtual=()=>{const p={...marca.assinatura,cargo:[marca.assinatura.cargo,marca.assinatura.departamento].filter(Boolean).join(', ')};return marca.tipo==='resposta'?sigReply(p):sigEmail(p);};
/* sem script na prévia; a mesma origem deixa a janela dela avisar do foco, que o CSS não vê */
function marcaPreviaFoco(f){const j=f.contentWindow;j?.addEventListener('focus',()=>f.classList.add('foco'));j?.addEventListener('blur',()=>f.classList.remove('foco'));}
function marcaSigRender(){const f=$('#marca-sig-previa');if(f){f.srcdoc=marcaSigAtual();f.classList.toggle('resposta',marca.tipo==='resposta');}}
function marcaTipo(k){marca.tipo=k;document.querySelectorAll('[aria-label="Tipo de assinatura"] button').forEach((b,i)=>b.setAttribute('aria-pressed',(i===1)===(k==='resposta')));marcaSigRender();}
/* troca só a instrução: o que a pessoa já corrigiu nos campos fica */
function marcaCliente(k){marca.cliente=k;$('#marca-sig-cliente').innerHTML=marcaClienteRecorte();$('#marca-sig-ajuda').innerHTML=marcaPassos();document.querySelector('#marca-sig-cliente [aria-pressed="true"]')?.focus();}
async function marcaCopiarHTML(html){
 try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([html.replace(/<[^>]*>/g,' ')],{type:'text/plain'})})]);toast('Assinatura copiada.');}
 catch(e){const d=document.createElement('div');d.innerHTML=html;document.body.append(d);const range=document.createRange();range.selectNodeContents(d);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);const ok=document.execCommand('copy');sel.removeAllRanges();d.remove();toast(ok?'Assinatura copiada.':'Não foi possível copiar a assinatura.',!ok);}
}

const SIG_ORG = {
  saudacao: 'Atenciosamente / regards / saludos,',
  unidade: ['Laboratório de Bioengenharia, LABBIO','Escola de Engenharia',
            'Universidade Federal de Minas Gerais'],
  endereco: ['Av. Pres. Antônio Carlos, 6627 | 31270-901','Belo Horizonte - MG | Brasil'],
  site: { label:'neurodynamics.dev', url:'https://neurodynamics.dev/' },
  disclaimer: 'This communication may contain information that is proprietary, confidential, or exempt from disclosure. If you are not the intended recipient, please notify the sender immediately and delete this message.'
};

const SIG_FONT = 'Helvetica,Arial,sans-serif';
const SG = {
  p0:  `margin:0cm;line-height:normal;font-size:11pt;font-family:${SIG_FONT};`,
  pTop:`margin:12pt 0cm 0cm;line-height:normal;font-size:11pt;font-family:${SIG_FONT};`,
  gray:`font-size:9pt;font-family:${SIG_FONT};color:#595959;`,
  dark:`font-size:9pt;font-family:${SIG_FONT};color:#1D1D1F;`,
  name:`font-family:${SIG_FONT};color:#1D1D1F;`,
  bTop:   'border-top:1pt solid #1D1D1F;border-right:none;border-bottom:none;border-left:none;',
  bBottom:'border-bottom:1pt solid #1D1D1F;border-top:none;border-right:none;border-left:none;',
  bNone:  'border:none;'
};
function sigDdi(t){ t=String(t||'').trim(); if(!t) return ''; return t[0]==='+'?t:'+55 '+t; }
function sigUnidade(){ return SIG_ORG.unidade.map(l=>`<p style="${SG.p0}"><span style="${SG.gray}">${esc(l)}</span></p>`).join(''); }
function sigEndereco(){ return SIG_ORG.endereco.map(l=>`<p style="${SG.p0}"><span style="${SG.gray}">${esc(l)}</span></p>`).join(''); }
function sigTel(p){ return p.telefone ? esc(sigDdi(p.telefone)) : '&nbsp;'; }
function sigContato(p){
  const siteLink = `<a href="${esc(SIG_ORG.site.url)}" style="color:#467886;"><span style="color:#595959;text-decoration:none;">${esc(SIG_ORG.site.label)}</span></a>`;
  if (p.email){
    const mail = `<a href="mailto:${esc(p.email)}" style="color:#467886;"><span style="color:#595959;text-decoration:none;">${esc(p.email)}</span></a>`;
    return mail + ' | ' + siteLink;
  }
  return siteLink;
}
function sigEmail(p){
  return `<div style="font-family:${SIG_FONT};font-size:11pt;color:#222222;"><span style="font-size:11pt;">${esc(SIG_ORG.saudacao)}</span></div>
<table border="0" cellspacing="0" cellpadding="0" width="614" style="color:#222222;font-family:${SIG_FONT};width:460.7pt;border-collapse:collapse;border:none;"><tbody>
<tr style="height:14.15pt;">
<td width="231" rowspan="5" valign="top" style="width:172.9pt;${SG.bTop}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.pTop}"><img src="${esc(LOGO_URL)}" width="219" height="36" alt="NeuroDynamics" style="display:block;border:0;"></p></td>
<td width="384" style="width:287.8pt;${SG.bTop}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.pTop}"><b><span style="${SG.name}">${esc(p.nome)}</span></b>${p.pronomes?` <span style="${SG.gray}">(${esc(p.pronomes)})</span>`:''}</p></td>
</tr>
<tr style="height:14.15pt;"><td width="384" style="width:287.8pt;${SG.bNone}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.p0}"><span style="${SG.dark}">${esc(p.cargo)}</span></p><p style="${SG.p0}"><span style="${SG.dark}">&nbsp;</span></p></td></tr>
<tr style="height:14.15pt;"><td width="384" style="width:287.8pt;${SG.bNone}padding:0cm 5.4pt;height:14.15pt;">${sigUnidade()}<p style="${SG.p0}"><span style="${SG.gray}">&nbsp;</span></p></td></tr>
<tr style="height:14.15pt;"><td width="384" style="width:287.8pt;${SG.bNone}padding:0cm 5.4pt;height:14.15pt;">${sigEndereco()}<p style="${SG.p0}"><span style="${SG.gray}">&nbsp;</span></p></td></tr>
<tr style="height:14.15pt;"><td width="384" style="width:287.8pt;${SG.bNone}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.p0}"><span style="${SG.gray}">${sigTel(p)}</span></p></td></tr>
<tr style="height:14.15pt;">
<td width="231" valign="top" style="width:172.9pt;${SG.bBottom}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.p0}"><span style="font-family:${SIG_FONT};">&nbsp;</span></p></td>
<td width="384" style="width:287.8pt;${SG.bBottom}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.p0}"><span style="${SG.gray}">${sigContato(p)}</span></p></td>
</tr>
<tr style="height:14.15pt;"><td colspan="2" width="614" valign="top" style="width:460.7pt;${SG.bNone}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.p0}"><i><span style="font-size:8pt;font-family:${SIG_FONT};">${esc(SIG_ORG.disclaimer)}</span></i></p></td></tr>
</tbody></table>`;
}
function sigReply(p){
  return `<div style="font-family:${SIG_FONT};font-size:11pt;color:#222222;"><span style="font-size:11pt;">${esc(SIG_ORG.saudacao)}</span></div>
<table border="0" cellspacing="0" cellpadding="0" width="374" style="color:#222222;font-family:${SIG_FONT};width:280.65pt;border-collapse:collapse;border:none;"><tbody>
<tr style="height:34pt;"><td width="374" valign="top" style="width:280.65pt;${SG.bTop}padding:0cm 5.4pt;height:34pt;"><p style="${SG.pTop}"><img src="${esc(LOGO_URL)}" width="219" height="36" alt="NeuroDynamics" style="display:block;border:0;"></p></td></tr>
<tr style="height:14.15pt;"><td width="374" style="width:280.65pt;${SG.bNone}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.pTop}"><b><span style="${SG.name}">${esc(p.nome)}</span></b>${p.pronomes?` <span style="${SG.gray}">(${esc(p.pronomes)})</span>`:''}</p></td></tr>
<tr style="height:14.15pt;"><td width="374" style="width:280.65pt;${SG.bNone}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.p0}"><span style="${SG.dark}">${esc(p.cargo)}</span></p><p style="${SG.p0}"><span style="${SG.dark}">&nbsp;</span></p></td></tr>
<tr style="height:14.15pt;"><td width="374" style="width:280.65pt;${SG.bNone}padding:0cm 5.4pt;height:14.15pt;">${sigUnidade()}<p style="${SG.p0}"><span style="${SG.gray}">&nbsp;</span></p></td></tr>
<tr style="height:14.15pt;"><td width="374" style="width:280.65pt;${SG.bNone}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.p0}"><span style="${SG.gray}">${sigTel(p)}</span></p></td></tr>
<tr style="height:14.15pt;"><td width="374" style="width:280.65pt;${SG.bBottom}padding:0cm 5.4pt;height:14.15pt;"><p style="${SG.p0}"><span style="${SG.gray}">${sigContato(p)}</span></p></td></tr>
</tbody></table>
<p style="margin:0cm 0cm 8pt;color:#222222;line-height:15.6933px;font-size:11pt;font-family:${SIG_FONT};"><i><span style="font-size:8pt;line-height:11.4133px;font-family:${SIG_FONT};">${esc(SIG_ORG.disclaimer)}</span></i></p>`;
}

