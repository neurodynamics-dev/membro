import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const stub=readFileSync(new URL('./stub-supabase.js',import.meta.url),'utf8').replace('rpc: async (nome, args) => {',`rpc: async (nome, args) => {
 if(nome.startsWith('reporte_')||nome.startsWith('feed_')||nome==='newsletter_lista')return window.repStub(nome,args);`);
const nav=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
let checks=0;
try{
 const p=await nav.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*supabase*.js',r=>r.fulfill({contentType:'application/javascript',body:stub}));
 await p.route('https://fonts.googleapis.com/**',r=>r.abort());
 await p.addInitScript(()=>{
  const ciclo={id:'c1',semana:'2026-10-05',prazo:'2099-01-01',reuniao_em:'2099-01-02'};
  const frente={id:'f1',nome:'Órtese',responsavel:4,responsavel_nome:'Ana',enviado_em:null};
  let report={id:'r1',frente_id:'f1',versao:1,etapa:1,apontamentos:[{registro:17,assiduidade:'SUFICIENTE',entregas:'SUFICIENTE'}],escalonamentos:[]};
  let feed=[];window.repStub=async(n,p)=>{
   const ok=data=>({data,error:null});
   /* R3: este teste preserva o fluxo por frente, anterior à ativação por liderança. */
   if(n==='reporte_meu')return ok({status:'modelo_anterior',ciclo});
   if(n==='newsletter_lista')return ok([]);
   if(n==='reporte_painel')return ok({status:'ok',ciclo,frentes:[frente],config:{dia_prazo:4,hora_prazo:'18:00',dia_reuniao:0,hora_reuniao:'09:00'}});
   if(n==='reporte_abrir')return ok({status:'ok',reporte:structuredClone(report),ciclo,grupo:{nome:'Órtese'},feed:structuredClone(feed)});
   if(n==='reporte_salvar'){
    if(window.failSave)return ok({status:'conflito'});
    assertPayload(p.p); report=structuredClone({...p.p,versao:report.versao+1});feed=structuredClone(p.p.feed);return ok({status:'ok',versao:report.versao});
   }
   if(n==='reporte_enviar'){frente.enviado_em=report.enviado_em=new Date().toISOString();window.sent=(window.sent||0)+1;return ok({status:'ok'});}
   if(n==='feed_lista')return ok(frente.enviado_em?feed.map((f,i)=>({...f,id:'feed'+i,autor:'Ana',publicado_em:frente.enviado_em})):[]);
   throw Error('RPC de teste não implementada: '+n);
  };
  function assertPayload(p){if(!Array.isArray(p.apontamentos)||!Array.isArray(p.escalonamentos)||!Array.isArray(p.feed))throw Error('Payload incompleto');window.saved=structuredClone(p);}
 });
 await p.goto('http://localhost:8765/#/acompanhamento/reporte');
 /* 3.1.0: o reporte é uma das ferramentas de acompanhamento, e só se chega a ele por elas. */
 await p.getByRole('heading',{name:'Reporte de liderança'}).waitFor();
 /* 3.0: o cabeçalho traz só o nome da tela e a semana; quem diz o lugar é o menu. */
 assert.match(await p.locator('#main .n-cab .n-guia').textContent(),/^Semana de 5 out/);checks++;
 assert.equal(await p.locator('#main .nav1, #main .n-secoes').count(),0);checks++;
 assert.deepEqual(await p.evaluate(()=>acoesDaCasca().find(a=>a.titulo==='Reporte de liderança')),
  {titulo:'Reporte de liderança',sub:'Ferramenta semanal de quem lidera',href:'#/acompanhamento/reporte'});checks++;
 /* Os favoritos antigos mantêm os sufixos e chegam à tela nova. */
 for(const [antiga,nova,titulo] of [
  ['#/equipe/reporte','#/acompanhamento/reporte','Reporte de liderança'],
  ['#/servicos/reporte','#/acompanhamento/reporte','Reporte de liderança'],
  ['#/equipe/reporte/config','#/acompanhamento/gestao/reporte','Reporte de liderança'],
  ['#/equipe/apontamento','#/acompanhamento/reporte','Reporte de liderança'],
  ['#/equipe/reporte/f1/2','#/acompanhamento/reporte/frente/f1/2','Órtese']
 ]){
  await p.goto('http://localhost:8765/'+antiga);
  await p.waitForFunction(hash=>location.hash===hash,nova);
  await p.locator('#main .n-cab h1').filter({hasText:titulo}).waitFor();
  assert.equal(await p.evaluate(()=>location.hash),nova);checks++;
  assert.equal(await p.locator('#main h1').count(),1);checks++;
 }
 await p.goto('http://localhost:8765/#/acompanhamento/reporte');
 /* a linha inteira abre a frente, e diz que falta */
 const linhaFrente=p.locator('#n-tab-rep-frentes tbody tr');await linhaFrente.waitFor();
 assert.match(await linhaFrente.innerText(),/Pendente/);checks++;
 await p.getByRole('link',{name:'Órtese',exact:true}).click();
 /* tem endereço, etapas e o voltar */
 await p.getByRole('heading',{name:'Órtese'}).waitFor();
 assert.match(await p.evaluate(()=>location.hash),/#\/acompanhamento\/reporte\/frente\/f1\/1$/);checks++;
 assert.equal(await p.locator('#main .n-passos li').count(),4);checks++;
 assert.equal(await p.locator('#main .n-passos [aria-current=step]').innerText(),'Apontamentos');checks++;
 assert.ok(await p.locator('#main .n-voltar').count());checks++;
 await p.locator('#rep-0-entregas-i').click();
 assert.ok(await p.locator('#rep-just-0').isVisible());checks++;
 await p.getByRole('link',{name:'Continuar'}).click();
 await p.getByRole('button',{name:'Adicionar tópico'}).click();await p.locator('#rep-topico-0').fill('Revisar cronograma');
 await p.evaluate(()=>{window.saved=null});
 await p.waitForFunction(()=>window.saved,null,{timeout:5000}); /* o salvamento automático, 2 s depois */
 assert.equal(await p.evaluate(()=>window.saved.escalonamentos[0].texto),'Revisar cronograma');checks++;
 await p.getByRole('button',{name:'Remover tópico 1'}).click();
 await p.getByRole('button',{name:'Desfazer'}).click();
 assert.equal(await p.locator('#rep-topico-0').inputValue(),'Revisar cronograma');checks++;
 await p.getByRole('link',{name:'Continuar'}).click();
 await p.getByRole('button',{name:'Adicionar publicação'}).click();
 await p.locator('#rep-feed-0-titulo').fill('Ensaio concluído');await p.locator('#rep-feed-0-subtitulo').fill('Primeira rodada');await p.locator('#rep-feed-0-texto').fill('Resultado **validado**.');
 await p.evaluate(()=>{window.saved=null});await p.getByRole('button',{name:'Salvar rascunho'}).click();await p.waitForFunction(()=>window.saved);
 const saved=await p.evaluate(()=>window.saved);assert.equal(saved.apontamentos[0].entregas,'INSUFICIENTE');checks++;
 assert.equal(saved.escalonamentos[0].texto,'Revisar cronograma');checks++;
 assert.equal(saved.feed[0].subtitulo,'Primeira rodada');checks++;
 await p.getByRole('link',{name:'Continuar'}).click();
 /* só a Revisão tem o Enviar, e ele é o único sólido */
 assert.equal(await p.locator('#main .btn.solid').count(),1);checks++;
 await p.evaluate(()=>window.failSave=true);await p.getByRole('button',{name:'Enviar reporte',exact:true}).click();await p.locator('dialog[open]').getByRole('button',{name:'Enviar reporte'}).click();
 await p.getByRole('button',{name:'Recarregar o reporte'}).waitFor();assert.equal(await p.evaluate(()=>window.sent||0),0);checks++;
 await p.evaluate(()=>window.failSave=false);await p.getByRole('button',{name:'Recarregar o reporte'}).click();
 await p.getByRole('heading',{name:'Órtese'}).waitFor();
 await p.getByRole('button',{name:'Enviar reporte',exact:true}).waitFor();
 await p.getByRole('button',{name:'Enviar reporte',exact:true}).click();await p.locator('dialog[open]').getByRole('button',{name:'Enviar reporte'}).click();
 await p.waitForFunction(()=>window.sent===1);checks++;
 /* F: o feed mora em Serviços desde a 2.19.2; #/feed é só o endereço antigo */
 await p.evaluate(()=>location.hash='#/feed');await p.getByRole('heading',{name:'Ensaio concluído'}).waitFor();assert.equal(await p.locator('#feed-lista strong').innerText(),'validado');checks++;
 assert.equal(await p.locator('#main .n-cab h1').innerText(),'Publicações');checks++;
 assert.equal(await p.locator('#main .nav1 a[href="#/equipe/reporte"]').count(),0);checks++;
 await p.evaluate(()=>location.hash='#/equipe/newsletter');
 await p.getByRole('heading',{name:'Newsletters',exact:true}).waitFor();
 /* o endereço antigo redireciona para Serviços */
 assert.equal(await p.evaluate(()=>location.hash),'#/servicos/newsletter');checks++;
 assert.equal(await p.locator('#main .n-cab h1').count(),1);checks++;
 /* Quem não lidera chega pela rota direta, pelo endereço antigo ou pela busca: a tela diz a quem o reporte serve, sem formulário e sem ler nada do banco. */
 const leitura=await nav.newPage();const errosLeitura=[];leitura.on('pageerror',e=>errosLeitura.push(e.message));
 await leitura.route('**/*supabase*.js',r=>r.fulfill({contentType:'application/javascript',
  body:readFileSync(new URL('./stub-supabase.js',import.meta.url),'utf8').replace("papel:'admin'","papel:'leitura'").replaceAll('gestor_registro:4','gestor_registro:null')}));
 for(const hash of ['#/acompanhamento/reporte','#/equipe/reporte']){
  await leitura.goto('http://localhost:8765/'+hash);
  await leitura.waitForSelector('#topo:not([hidden])');
  await leitura.getByText('Reporte de liderança não disponível para você').waitFor();
  assert.equal(await leitura.evaluate(()=>location.hash),'#/acompanhamento/reporte');checks++;
  assert.equal(await leitura.locator('#rep-salvar,#main [role=radiogroup],#main table').count(),0);checks++;
  assert.deepEqual(await leitura.evaluate(()=>(window.__rpcs||[]).map(r=>r.nome).filter(n=>/^reporte_(meu|lider|historico|consolidado)/.test(n))),[]);checks++;
  assert.equal(await leitura.locator('#lt-nav a[href="#/acompanhamento/reporte"]').count(),0);checks++;
  assert.ok(await leitura.evaluate(()=>acoesDaCasca().some(a=>a.titulo==='Reporte de liderança')));checks++;
 }
 assert.deepEqual(errosLeitura,[]);checks++;await leitura.close();
 assert.deepEqual(errors,[]);checks++;
 console.log(`${checks} verificações passaram.`);
}finally{await nav.close();}
