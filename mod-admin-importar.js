/* ============================================================
   GESTÃO · IMPORTAR PLANILHA (#/admin/importar)
   Atualiza as fichas em massa, pela NRO-PES-005 (abas INSTITUCIONAL, FORM e
   ACESSOS) ou pelo Excel que Relatórios exporta. Só as colunas presentes no
   arquivo mudam; quem liga a linha à pessoa é o número de registro.
   ============================================================ */
const MAPA_INST = {'REGISTRO':'registro','STATUS':'status','NOME':'nome','DEPARTAMENTO':'departamento',
  'CARGO ATUAL':'cargo','GRUPOS':'grupos','EMAIL NRO':'email_nro','EMAIL PESSOAL':'email_pessoal','TELEFONE':'telefone',
  'DATA DE INGRESSO':'data_ingresso','FORMA DE INGRESSO':'forma_ingresso','DATA DE DESLIGAMENTO':'data_desligamento',
  'PROJETO REGISTRADO NO SISTEMA DE FOMENTO':'projeto_fomento','CLASSIFICAÇÃO':'classificacao','BOLSA':'bolsa',
  'DATA DE ENCERRAMENTO':'data_encerramento'};
/* Cabeçalhos do Excel que o próprio SOMA exporta (Relatórios → Quadro
   completo). Permitem reimportar o arquivo exportado — inclusive editado —
   para manutenção em massa (renomear cargos, trocar grupos, e-mails etc.).
   "Gestor imediato" traz o NOME do gestor; vira gestor_registro numa segunda
   passada da importação. Os cabeçalhos oficiais acima têm prioridade. */
const ALIAS_INST = {'CARGO':'cargo','E-MAIL NRO':'email_nro','E-MAIL PESSOAL':'email_pessoal',
  'PROJETO NO FOMENTO':'projeto_fomento','GESTOR IMEDIATO':'_gestor_nome'};
const MAPA_ACESSOS = {
  'POSSUI TERMO DE SIGILO DO LABBIO ASSINADO?':'Termo de sigilo: LABBIO',
  'POSSUI TERMO DE SIGILO DA VISURI ASSINADO?':'Termo de sigilo: Visuri',
  'POSSUI TERMO DE SIGILO DA NRO ASSINADO?':'Termo de sigilo: NRO',
  'ACESSO BIOMÉTRICO AO LABBIO':'Biometria: LABBIO',
  'ACESSO BIOMÉTRICO AO LEB':'Biometria: LEB',
  'PASTAS COM ACESSO NO DRIVE CTA-EEUFMG':'Drive CTA-EEUFMG',
  'ACESSO A TIMES NO GITHUB CTA-EEUFMG':'GitHub CTA-EEUFMG',
  'ACESSO À CONTA DE EMAIL ZIMBRA':'E-mail Zimbra',
  'ACESSO À CONTA GOOGLE NRO':'Conta Google NRO',
  'ACESSO À CONTA GOOGLE CTA-EEUFMG':'Conta Google CTA-EEUFMG',
  'ACESSO AO TIME CANVA':'Canva',
  'ACESSO AO INSTAGRAM':'Instagram',
  'ACESSO AO LINKEDIN':'LinkedIn',
  'ACESSO AO WIX':'Wix',
  'ACESSO AO CLOUDFLARE':'Cloudflare',
  'ACESSO AO WHATSAPP BUSINESS':'WhatsApp Business',
  'ACESSO AO NOTION':'Notion'};
const MAPA_FORM = {'CPF':'cpf','DATA DE NASCIMENTO':'data_nascimento','ENDEREÇO':'endereco','CIDADE DE ORIGEM':'cidade_origem',
  'INSTITUIÇÃO DE ENSINO':'instituicao','CURSO':'curso','MATRÍCULA':'matricula','PERÍODO DE INGRESSO':'periodo_ingresso',
  'BACKGROUND':'background','LINK DO CURRÍCULO LATTES':'lattes','TEMPO DE DESLOCAMENTO ATÉ A UNIVERSIDADE':'tempo_deslocamento',
  'AUTODECLARAÇÃO RACIAL':'autodeclaracao_racial','SITUAÇÃO JUNTO À FUMP':'situacao_fump',
  'NECESSIDADES ESPECÍFICAS DE ACESSIBILIDADE':'acessibilidade','GÊNERO':'genero','PERFIL DO INSTAGRAM':'instagram',
  'USUÁRIO DO GITHUB':'github'};
let pacote = null;

const t = (v)=>{ if(v==null) return null; const s=String(v).trim(); return s===''||s==='--' ? null : s; };
const textoNum = (v)=>{ if(v==null||v==='') return null; if(typeof v==='number') return v.toFixed(0); return t(v); };
const ehVerdade = (v)=> v===true || String(v).trim().toUpperCase()==='TRUE';
function dataISO(v){
  if(v==null||v==='') return null;
  if(typeof v==='number'){ if(v<20000||v>80000) return null;
    return new Date(Math.round((v-25569)*86400*1000)).toISOString().slice(0,10); }
  if(v instanceof Date && !isNaN(v)) return v.toISOString().slice(0,10);
  const s=String(v).trim();
  let m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if(m) return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
  if(/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0,10);
  return null;
}
function normLinhas(ws){
  return window.XLSX.utils.sheet_to_json(ws, {defval:null, raw:true}).map(r=>{
    const o={}; Object.keys(r).forEach(k=> o[k.trim().toUpperCase()] = r[k]); return o;
  });
}
function pageImportar(){
  pacote = null;
  $('#sec-importar').innerHTML = UI.secao({ titulo:'Escolher o arquivo', corpoHtml:`<div class="imp-solta" ondragover="event.preventDefault();this.classList.add('sobre')" ondragleave="this.classList.remove('sobre')" ondrop="event.preventDefault();this.classList.remove('sobre');lerArquivo(event.dataTransfer.files[0])">
      <p><b>NRO-PES-005</b>, com as abas INSTITUCIONAL, FORM e ACESSOS, ou o <b>Excel do SOMA</b>, de Relatórios, Quadro completo.</p>
      <label class="btn solid" for="imp-file">${UI.ic('subir')}Escolher a planilha</label><input id="imp-file" class="sr" type="file" accept=".xlsx,.xls,.csv" onchange="lerArquivo(this.files[0])"><p class="n-ajuda">Ou solte o arquivo aqui. Só as colunas que vierem nele mudam, e importar de novo não duplica ninguém.</p></div>` }) + '<div id="imp-resumo"></div>';
}
async function lerArquivo(file){
  if(!file) return;
  if(!window.XLSX){ toast('Preparando o leitor de planilha.');
    try{ await carregarLib('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'); }
    catch(e){ toast('Não foi possível carregar o leitor de planilha. Confira a conexão.', true); return; } }
  try{
    const wb = window.XLSX.read(new Uint8Array(await file.arrayBuffer()), {type:'array'});
    const acha = (nome)=>{ const n = wb.SheetNames.find(s=>s.trim().toUpperCase()===nome); return n? wb.Sheets[n] : null; };
    let wsInst = acha('INSTITUCIONAL') || acha('QUADRO'), wsForm = acha('FORM'), wsAcc = acha('ACESSOS');
    if(!wsInst && wb.SheetNames.length===1){
      const unica = wb.Sheets[wb.SheetNames[0]];
      const teste = normLinhas(unica)[0]||{};
      if('REGISTRO' in teste && 'NOME' in teste) wsInst = unica;
    }
    const linhasInst = wsInst ? normLinhas(wsInst) : [];
    /* Só as colunas presentes no arquivo entram na atualização — uma planilha
       com apenas REGISTRO e CARGO ATUAL, por exemplo, mexe só nos cargos e
       preserva todo o resto do cadastro. */
    const presentes = new Set(); linhasInst.forEach(r=> Object.keys(r).forEach(k=> presentes.add(k)));
    const PARES_INST = [...Object.entries(MAPA_INST), ...Object.entries(ALIAS_INST)];
    const jaExiste = new Set(state.membros.map(m=>m.registro));
    const membros = linhasInst.map(r=>{
      const o={};
      PARES_INST.forEach(([h,k])=>{
        if(!presentes.has(h) || (k in o)) return;
        const v=r[h];
        if(k==='registro') o[k] = v==null||v===''? null : Math.round(Number(v));
        else if(k==='grupos') o[k] = t(v)? String(v).split(',').map(x=>x.trim()).filter(Boolean) : [];
        else if(k.startsWith('data_')) o[k] = dataISO(v);
        else o[k] = t(v);
      });
      if(presentes.has('STATUS') && !o.status) o.status='Ativo';
      return o;
    }).filter(o=> o.registro && (o.nome || (!presentes.has('NOME') && jaExiste.has(o.registro))));
    const colunasInst = PARES_INST.filter(([h])=>presentes.has(h)).map(([h])=>h);
    const pess = !wsForm ? [] : normLinhas(wsForm).map(r=>{
      const o={_nome: t(r['NOME COMPLETO'])};
      Object.entries(MAPA_FORM).forEach(([h,k])=>{
        const v=r[h];
        if(k==='data_nascimento') o[k]=dataISO(v);
        else if(k==='matricula') o[k]=textoNum(v);
        else o[k]=t(v);
      });
      const term = t(r['TERMO DE AUTORIZAÇÃO DO USO DE IMAGEM']);
      o.autorizacao_imagem = term ? term.toLowerCase().startsWith('autorizo') : null;
      return o;
    }).filter(o=>o._nome);
    const acessos = [];
    if(wsAcc) normLinhas(wsAcc).forEach(r=>{
      const nome = t(r['NOME']); if(!nome) return;
      Object.entries(MAPA_ACESSOS).forEach(([h,item])=>{ if(ehVerdade(r[h])) acessos.push({_nome:nome, _item:item}); });
    });
    if(!membros.length && !pess.length && !acessos.length){
      toast('Nenhuma coluna conhecida neste arquivo. Use a NRO-PES-005 ou o Excel de Relatórios, Quadro completo.', true); return;
    }
    pacote = {membros, pess, acessos, arquivo:file.name};
    const nNovos = membros.filter(m=>!jaExiste.has(m.registro)).length;
    const parte = (id, n, titulo, detalhe) => `<label class="n-opcao"><input type="checkbox" id="${id}" ${n ? 'checked' : 'disabled'}><b>${esc(titulo)}</b><small>${esc(detalhe)}</small></label>`, nVelhos = membros.length - nNovos;
    $('#imp-resumo').innerHTML = UI.secao({ titulo:`O que veio em ${file.name}`, corpoHtml:`<div class="n-opcoes">
        ${parte('ck-m', membros.length, `${membros.length} ${membros.length === 1 ? 'pessoa' : 'pessoas'}`, membros.length ? `${nNovos === 1 ? '1 nova' : `${nNovos} novas`} e ${nVelhos === 1 ? '1 que já está na equipe' : `${nVelhos} que já estão na equipe`}. Colunas que mudam: ${colunasInst.join(', ')}.` : 'A aba INSTITUCIONAL não veio.')}
        ${parte('ck-p', pess.length, `${pess.length} ${pess.length === 1 ? 'ficha' : 'fichas'} de dados pessoais`, pess.length ? 'Da aba FORM, ligadas pelo nome completo.' : 'A aba FORM não veio.')}
        ${parte('ck-a', acessos.length, `${acessos.length} ${acessos.length === 1 ? 'acesso marcado' : 'acessos marcados'}`, acessos.length ? 'Da aba ACESSOS, ligados pelo nome.' : 'A aba ACESSOS não veio.')}</div>
      <div class="n-acoes"><button type="button" class="btn ghost" onclick="pageImportar()">Escolher outro arquivo</button><button type="button" class="btn solid" id="imp-go" onclick="NRO.ocupado(this, executarImport)">Importar</button></div>
      <div id="imp-log" class="log" role="log" aria-label="Andamento da importação" tabindex="0" hidden></div>` });
    $('#imp-resumo').scrollIntoView({ block:'nearest' });
  }catch(e){ falha(e, 'Não foi possível ler o arquivo'); }
}
async function executarImport(){
  if(!pacote) return;
  const log = $('#imp-log'); log.hidden=false; log.textContent='';
  const diz = (s)=>{ log.textContent += s+'\n'; log.scrollTop = log.scrollHeight; };
  $('#imp-go').disabled = true;
  try{
    if($('#ck-m').checked && pacote.membros.length){
      const jaExiste = new Set(state.membros.map(m=>m.registro));
      /* o lote precisa ter as mesmas colunas em todas as linhas; além disso,
         cadastros novos nascem com status mesmo quando a coluna não veio. */
      const linhas = pacote.membros.map(({_gestor_nome, ...m})=>m);
      const novos  = linhas.filter(m=>!jaExiste.has(m.registro)).map(m=>({status:'Ativo', ...m}));
      const atuais = linhas.filter(m=> jaExiste.has(m.registro));
      diz(`Importando ${linhas.length} pessoas: ${novos.length} novas, ${atuais.length} que já estão na equipe.`);
      if(atuais.length) await upsertLotes('membros', atuais, 'registro');
      if(novos.length)  await upsertLotes('membros', novos, 'registro');
      const {data} = await sb.from('membros').select('*').order('registro');
      state.membros = data||[];
      diz(`Pessoas importadas. O quadro tem ${state.membros.length} registros.`);
      /* 2ª passada: coluna "Gestor imediato" (arquivo exportado pelo SOMA)
         traz o nome do gestor — resolvida aqui, depois que todos os membros
         do arquivo já existem no quadro. Célula vazia desfaz o vínculo. */
      const comGestor = pacote.membros.filter(m=>'_gestor_nome' in m);
      if(comGestor.length){
        const porNomeM = new Map(state.membros.map(m=>[norm(m.nome), m.registro]));
        const vinc=[], semPar=[];
        comGestor.forEach(m=>{
          if(m._gestor_nome==null){ vinc.push({registro:m.registro, gestor_registro:null}); return; }
          const g = porNomeM.get(norm(m._gestor_nome));
          if(g && g!==m.registro) vinc.push({registro:m.registro, gestor_registro:g});
          else semPar.push(`${m._gestor_nome} (reg. ${m.registro})`);
        });
        if(vinc.length){
          await upsertLotes('membros', vinc, 'registro');
          const r2 = await sb.from('membros').select('*').order('registro');
          state.membros = r2.data||[];
          diz(`Gestor atualizado em ${vinc.length} registros.`);
        }
        if(semPar.length) diz(`Atenção: ${semPar.length} gestores não encontrados pelo nome: ${semPar.join('; ')}`);
      }
    }
    const porNome = new Map(state.membros.map(m=>[norm(m.nome), m.registro]));
    if($('#ck-p').checked && pacote.pess.length){
      const linhas=[], semPar=[];
      pacote.pess.forEach(p=>{
        const reg = porNome.get(norm(p._nome));
        if(!reg){ semPar.push(p._nome); return; }
        const {_nome, ...resto} = p; linhas.push({registro:reg, ...resto});
      });
      diz(`Importando ${linhas.length} fichas de dados pessoais.`);
      await upsertLotes('dados_pessoais', linhas, 'registro');
      diz('Dados pessoais importados.');
      if(semPar.length) diz(`Atenção: ${semPar.length} respostas do FORM sem pessoa com o mesmo nome: ${semPar.join('; ')}`);
    }
    if($('#ck-a').checked && pacote.acessos.length){
      const porItem = new Map(state.itensAcesso.map(i=>[i.nome, i.id]));
      const linhas=[]; let semMembro=0, semItem=0;
      pacote.acessos.forEach(a=>{
        const reg = porNome.get(norm(a._nome)); if(!reg){ semMembro++; return; }
        const item = porItem.get(a._item); if(!item){ semItem++; return; }
        linhas.push({registro:reg, item_id:item, ativo:true, responsavel:'Importação da planilha'});
      });
      diz(`Importando ${linhas.length} acessos.`);
      await importarAcessos(linhas, diz);
      if(semMembro) diz(`Atenção: ${semMembro} acessos de fora: o nome não está no quadro.`);
      if(semItem) diz(`Atenção: ${semItem} acessos de fora: o sistema não está no catálogo.`);
    }
    diz('');
    diz('Importação concluída. Confira em Pessoas, Diretório.');
    toast('Importação concluída.');
  }catch(e){
    diz('A importação parou: ' + (e?.message || e));
    falha(e, 'A importação foi interrompida');
  }finally{
    /* o botão volta ao normal aconteça o que acontecer — sem isto, um erro
       aqui deixava "Importar" desabilitado até recarregar a página */
    const b = $('#imp-go'); if (b) b.disabled = false;
  }
}

/* Os acessos entram por acessos_importar (3.0.0): quem assina, o motivo e o que foi recusado ficam no registro. Sem a 3.0 no
   banco a função não existe, e a gravação direta de antes continua valendo. */
async function importarAcessos(linhas, diz){
  const PORQUE = { nao_encontrado:'a pessoa não está na equipe ou o sistema saiu do catálogo', tela_propria:'a biometria do LABBIO tem a tela dela', usar_fluxo:'sistema crítico só entra por pedido',
    proprio_pedido:'ninguém concede acesso a si mesmo', ja_tem:'a pessoa já tinha', invalido:'o nível não existe nesse sistema' };
  let entraram = 0; const fora = {};
  for (let i = 0; i < linhas.length; i += 1000){
    const lote = linhas.slice(i, i + 1000), { data, error } = await sb.rpc('acessos_importar', { p:{ motivo:`Importação da planilha ${pacote.arquivo || ''}`.trim().slice(0, 200), linhas:lote.map(l => ({ registro:l.registro, item_id:l.item_id })) } });
    if (caixaFaltaFuncao(error)){ await upsertLotes('acessos_concedidos', linhas, 'registro,item_id'); return diz('Acessos importados.'); }
    if (error) throw error;
    if (data?.status !== 'ok') throw new Error(MOTIVO_RPC[data?.status] || 'O banco recusou os acessos');
    entraram += data.importados || 0; (data.recusados || []).forEach(r => { fora[r.motivo] = (fora[r.motivo] || 0) + 1; });
  }
  diz(entraram === 1 ? '1 acesso importado.' : `${entraram} acessos importados.`);
  Object.entries(fora).forEach(([m, n]) => diz(`${m === 'ja_tem' ? '' : 'Atenção: '}${n === 1 ? '1 ficou' : `${n} ficaram`} de fora: ${PORQUE[m] || m}.`));
}

/* Upsert em lotes de 100 — o PostgREST tem limite de tamanho de corpo,
   e uma planilha inteira em uma chamada só estoura. */
async function upsertLotes(tabela, linhas, conflito){
  for (let i = 0; i < linhas.length; i += 100){
    const { error } = await sb.from(tabela).upsert(linhas.slice(i, i+100), { onConflict: conflito });
    if (error) throw error;
  }
}
