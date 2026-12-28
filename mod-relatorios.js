/* ============================================================
   MÓDULO · RELATÓRIOS
   As listas e documentos que a gestão gera: portaria, assinatura
   em evento, e-mails, autorizados e quadro completo. Carregado sob
   demanda em #/admin/relatorios. O Full mailer mora em mod-mailer
   (#/admin/emails) desde a 30.0; o tile daqui leva até lá.

   É aqui que moram as bibliotecas pesadas. No SOMA, xlsx, jsPDF e
   autotable vinham no <head> — quase 1,3 MB baixados em todo
   login, para todo papel, por causa de telas que a maioria nunca
   abre. Agora quem as puxa é a função que precisa delas, e só na
   primeira vez.

   SUPERFÍCIE CLARA DE PROPÓSITO: tudo o que sai daqui é impresso
   ou colado em e-mail. PDF e mailer continuam claros, com Aura,
   Blackout e Cortex — escurecer seria errado, não "consistente".

   Desenha com a biblioteca (UI e NRO). Depende da casca para: sb, $,
   esc, state, podeSelecao, podeVerFicha, toast, falha, fmtD, hojeISO,
   pad3, nomeDe, quemSouEu, carregarLib, carregarModulo, registrarBusca,
   filtrarSimples, copiar, abrirEmail, gmailCompose, gruposEfetivos,
   gruposDaEquipe.
   ============================================================ */

const CDN_JSPDF     = 'vendor/jspdf-2.5.1.umd.min.js';   /* local desde a 2.19.1, o mesmo do doc-nro.js */
const CDN_AUTOTABLE = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js';
const CDN_XLSX      = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

/* O autotable precisa do jsPDF já no ar: carrega em ordem, não em paralelo. */
let pdfFontesDados;
const relLib = url => carregarLib(url).catch(() => { throw new Error('o gerador do arquivo não carregou. Confira a conexão e tente de novo.'); });
async function precisaPDF(){
  if (!window.jspdf) await relLib(CDN_JSPDF);
  if (!window.jspdf?.jsPDF?.API?.autoTable) await relLib(CDN_AUTOTABLE);
  if (!LOGO_PDF) await carregarLogoPDF();
}
async function precisaXLSX(){
  if (!window.XLSX) await relLib(CDN_XLSX);
}

/* A logo em PNG, usada no cabeçalho dos PDFs. */
let LOGO_PDF = null;
async function carregarLogoPDF(){
  try{
    const r = await fetch(LOGO_URL); if(!r.ok) return;
    const b = await r.blob();
    const dataURL = await new Promise((res,rej)=>{ const fr=new FileReader();
      fr.onload=()=>res(fr.result); fr.onerror=rej; fr.readAsDataURL(b); });
    const img = new Image();
    await new Promise((res,rej)=>{ img.onload=res; img.onerror=rej; img.src=dataURL; });
    LOGO_PDF = {dados:dataURL, prop: img.naturalWidth/img.naturalHeight};
  }catch(e){ /* sem a logo, o PDF usa o símbolo desenhado como reserva */ }
}

/* A foto do membro, para o cabeçalho do relatório. A casca tem avatarFoto
   (que devolve marcação); o PDF precisa só da URL. */
const fotoDe = (m) => m && (m.foto_url || (m.registro != null ? FOTOS_BASE + m.registro + '.jpg' : null));

const LOCAIS_PORTARIA = ['PORTARIA PRINCIPAL (HALL)','PORTARIA DO GALPÃO DA MECÂNICA'];

/* ============================================================
   A LISTA — #/admin/relatorios
   O que cada um faz, para quem é e em que formato sai.
   ============================================================ */
function pageRelatorios(){
  /* portaria, assinatura, autorizados e o quadro mostram a equipe inteira: ficam com
     podeVerFicha() (admin, pessoal, liderança). O Comitê de Seleção precisa dos e-mails dos candidatos. */
  const ve = podeVerFicha(), l = [
    ['Para imprimir', [ve && ['porta', 'Lista para a portaria', 'Entrada na Escola de Engenharia, para a SLOG', 'PDF', 'modalPortaria()'],
      ve && ['assinatura', 'Lista de assinatura em evento', 'Presença em evento', 'PDF', 'modalAssinatura()'],
      ve && ['chave', 'Lista de autorizados', 'Acessos ativos por sistema, local ou documento', 'PDF', 'modalAutorizados()']]],
    ['Para copiar ou enviar', [['email', 'Lista de e-mails', 'Equipe, por grupo e situação', 'Texto', 'modalEmails()'],
      podeSelecao() && ['selecao', 'E-mails dos candidatos', 'Processo seletivo, por fase', 'Texto', 'modalEmailsCandidatos()'],
      ['megafone', 'Full mailer', 'E-mail no padrão da marca', 'E-mail', '#/admin/emails']]],
    ['Para exportar', [ve && ['tabela', 'Quadro completo', 'Todas as fichas, com filtros', 'Excel ou PDF', 'modalQuadro()']]]];
  $('#sec-relatorios').innerHTML = l.map(([titulo, itens]) => { const v = itens.filter(Boolean); return !v.length ? '' : UI.secao({ titulo, corpoHtml:UI.lista(v.map(([icone, nome, texto, sai, faz]) => UI.item({ [faz[0] === '#' ? 'href' : 'onclick']:faz, iconeHtml:UI.quadro(icone), titulo:nome, detalhe:texto, quebra:true, classe:'rel-item', fimHtml:`<span class="adp-fraco">${sai}</span>` }))) }); }).join('');
}

/* ---------- a janela de um relatório: o recorte em cima, gerar embaixo ---------- */
const REL = { folha:null };
const relAbrir = op => REL.folha = NRO.folha({ ...op, aoFechar:() => { REL.folha = null; } });
const relFechar = () => REL.folha?.close();
const relMarcados = nome => [...document.querySelectorAll(`input[name="${nome}"]:checked`)].map(x => x.value);
const relGrupo = (rotulo, nome, itens, valor, vazio) => `<div class="fld"><span class="n-rot">${esc(rotulo)}${vazio ? ` <span class="n-opcional">${esc(vazio)}</span>` : ''}</span>
  ${itens.length ? UI.escolhas({ nome, itens:itens.map(x => Array.isArray(x) ? x : [x, x]), valor, varias:true, rotulo }) : '<p class="n-ajuda">Nenhum grupo cadastrado.</p>'}</div>`;
const relGrupos = (nome, vazio = 'em branco, todos') => relGrupo('Grupos', nome, gruposDaEquipe(), [], vazio);
const relSituacao = (nome, valor, vazio) => relGrupo('Situação', nome, STATUS_LIST, valor, vazio);
const relPe = botoes => botoes + '<button type="button" class="btn" data-fecha="">Cancelar</button>';
const relCampos = html => `<div class="rel-campos">${html}</div>`;
const relErro = '<p class="n-erro" id="rel-erro" role="alert"></p>';
const relDiz = (texto, irA) => { $('#rel-erro').textContent = texto; if (irA) document.querySelector(irA)?.focus(); return false; };

/* ---------------- PDF: modelo de documento NRO ---------------- */
function pdfNovo(orient){ const {jsPDF}=window.jspdf; const doc = new jsPDF({orientation:orient||'portrait',unit:'mm',format:'a4'}); doc.setFont('helvetica','normal'); return doc; }
function desenhaLogo(doc,x,y,s,cor){
  doc.setFillColor(cor[0],cor[1],cor[2]);
  doc.circle(x+s*0.33, y+s*0.5, s*0.24, 'F');
  doc.circle(x+s*0.8,  y+s*0.26, s*0.13, 'F');
  doc.circle(x+s*0.8,  y+s*0.74, s*0.13, 'F');
  doc.setDrawColor(cor[0],cor[1],cor[2]); doc.setLineWidth(s*0.075);
  doc.line(x+s*0.5, y+s*0.42, x+s*0.68, y+s*0.31);
  doc.line(x+s*0.5, y+s*0.58, x+s*0.68, y+s*0.69);
}
function pdfCabecalho(doc, titulo, subtitulo, codigo){
  const W = doc.internal.pageSize.getWidth();
  // Modelo NRO-PUB-002: logo à esquerda; à direita, alinhado à direita:
  // Departamento (negrito) / [Título do documento ou registro] / código Rev.
  if(LOGO_PDF){
    const h = 8, w = Math.min(h*LOGO_PDF.prop, 68);
    doc.addImage(LOGO_PDF.dados, 'PNG', 12, 9, w, h);
  } else {
    desenhaLogo(doc, 12, 9, 8, [29,29,31]);
    doc.setTextColor(29,29,31); doc.setFont('helvetica','bold'); doc.setFontSize(11.5);
    doc.text('NeuroDynamics', 21.5, 14.6);
  }
  doc.setTextColor(29,29,31); doc.setFontSize(9.5);
  doc.setFont('helvetica','normal');
  let tt = titulo;
  while(tt.length>10 && doc.getTextWidth(tt) > W-108) tt = tt.slice(0,-2);
  if(tt !== titulo) tt = tt.trim()+'…';
  doc.setFont('helvetica','bold');
  doc.text('Departamento de Pessoal', W-12, 10.8, {align:'right'});
  doc.setFont('helvetica','normal');
  doc.text(tt, W-12, 15, {align:'right'});
  doc.text(codigo || 'SOMA ' + VERSAO, W-12, 19.2, {align:'right'});
  // Título principal no corpo do documento
  let y = 33;
  doc.setFont('helvetica','bold'); doc.setFontSize(15);
  const tl = doc.splitTextToSize(titulo, W-24);
  doc.text(tl, 12, y); y += tl.length*6.6 + 1.5;
  if(subtitulo){
    doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(96,96,99);
    const ls = doc.splitTextToSize(subtitulo, W-24);
    doc.text(ls, 12, y); y += ls.length*4.2 + 2;
  }
  doc.setTextColor(29,29,31);
  return y + 3;
}
function pdfRodape(doc, texto){
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const total = doc.getNumberOfPages();
  for(let i=1;i<=total;i++){
    doc.setPage(i); doc.setFontSize(7.5); doc.setTextColor(110,110,115);
    doc.text(texto || `SOMA, uso interno, gerado por ${quemSouEu()} em ${new Date().toLocaleDateString('pt-BR')}`, 12, H-8);
    doc.text(`Página ${i} de ${total}`, W-12, H-8, {align:'right'});
  }
}
function pdfBloco(doc, y, titulo, texto){
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  if(y > H-35){ doc.addPage(); y = 16; }
  doc.setFont('helvetica','bold'); doc.setFontSize(10.5); doc.setTextColor(29,29,31);
  doc.text(titulo, 12, y); y += 5.5;
  doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(60,60,64);
  const ls = doc.splitTextToSize(texto || '—', W-24);
  for(const linha of ls){
    if(y > H-18){ doc.addPage(); y = 16; }
    doc.text(linha, 12, y); y += 4.5;
  }
  return y + 5;
}
async function buscarMatriculas(regs){
  const map = new Map();
  for(let i=0;i<regs.length;i+=100){
    const {data, error} = await sb.from('dados_pessoais').select('registro, matricula').in('registro', regs.slice(i,i+100));
    if(error) throw error;
    (data||[]).forEach(d=> map.set(d.registro, d.matricula));
  }
  return map;
}
function filtraPorSelecao(sts, grupos){
  return state.membros.filter(m=>
    (!sts.length || sts.includes(m.status)) &&
    (!grupos.length || grupos.some(g => gruposEfetivos(m).has(g)))
  ).sort((a,b)=>a.nome.localeCompare(b.nome, 'pt-BR'));
}

function secaoTabela(doc, y, titulo, head, body, colStyles){
  const H = doc.internal.pageSize.getHeight();
  if(y > H-40){ doc.addPage(); y = 16; }
  doc.setFont('helvetica','bold'); doc.setFontSize(10.5); doc.setTextColor(29,29,31);
  doc.text(titulo, 12, y);
  doc.autoTable({ startY:y+2.5, head:head||undefined, body, theme:'plain',
    styles:{font:'helvetica', fontSize:8.5, cellPadding:1.8, textColor:[29,29,31]},
    headStyles:{fillColor:[255,255,255], textColor:[29,29,31], lineColor:[196,204,201], lineWidth:{bottom:.25}, fontSize:8.5},
    alternateRowStyles:{fillColor:[255,255,255]},
    columnStyles:colStyles||{}, margin:{left:12,right:12} });
  return doc.lastAutoTable.finalY + 8;
}
async function gerarRelatorioMembro(){
  try{
    const m = membroAtual(); if(!m) return;
    await precisaPDF();
    const f = gestao.ficha;
    const temPess = podeVerFicha() && !!f.pess;
    const doc = pdfNovo();
    let y = pdfCabecalho(doc, 'FICHA DO MEMBRO: '+m.nome.toUpperCase(),
      `Registro ${pad3(m.registro)}, ${m.status}, emitida em ${new Date().toLocaleDateString('pt-BR')}`
      + (temPess?', CONFIDENCIAL: dados pessoais protegidos pela LGPD':''));
    const fu = fotoDe(m);
    if (fu){ try{
      const bl = await (await fetch(fu)).blob();
      if (bl.type.startsWith('image/')){
        const du = await new Promise(res=>{const r=new FileReader();r.onload=()=>res(r.result);r.readAsDataURL(bl);});
        const img = new Image();
        await new Promise((ok,er)=>{img.onload=ok;img.onerror=er;img.src=du;});
        let fw = 24, fh = 24*img.height/img.width;
        if (fh > 32){ fh = 32; fw = 32*img.width/img.height; }
        const W = doc.internal.pageSize.getWidth();
        doc.addImage(du, bl.type.includes('png')?'PNG':'JPEG', W-14-fw, y, fw, fh);
        doc.setDrawColor(200); doc.setLineWidth(.25); doc.rect(W-14-fw, y, fw, fh);
        y += fh + 4;
      }
    }catch(_){ /* segue sem foto */ } }
    const rot = {0:{fontStyle:'bold', cellWidth:58}};
    const inst = CAMPOS_MEMBRO.filter(c=>c.k!=='nome' && c.k!=='foto_url').map(c=>{
      let v = m[c.k];
      if(c.t==='grupos') v = (v||[]).join(', ');
      else if(c.t==='date') v = v? fmtD(v) : '';
      else if(c.t==='gestor') v = v? (nomeDe(v)||'') : '';
      return [c.l.replace(' (separados por vírgula)',''), v||'—'];
    });
    y = secaoTabela(doc, y, 'DADOS INSTITUCIONAIS', null, inst, rot);
    if(f.acessos.length){
      const porItem = new Map(state.itensAcesso.map(i=>[i.id, i]));
      const corpo = f.acessos.map(a=>{ const it = porItem.get(a.item_id);
        return [it?it.nome:'—', a.ativo?'Concedido':'Revogado',
          a.ativo?(a.concedido_em?fmtD(a.concedido_em):'—'):(a.revogado_em?fmtD(a.revogado_em):'—'), a.responsavel||'—'];
      }).sort((a,b)=>a[0].localeCompare(b[0],'pt-BR'));
      y = secaoTabela(doc, y, 'ACESSOS', [['Item','Situação','Data','Responsável']], corpo);
    }
    if(f.disc?.pontos.length) y = secaoTabela(doc, y, 'OCORRÊNCIAS', [['Data','Tipo','Descrição e acordo','Registrada por']],
      f.disc.pontos.map(p=>[fmtD(p.fato_em.slice(0,10)), p.nome, [p.relato, p.acordo && `Acordo: ${p.acordo}`].filter(Boolean).join('\n'), p.por||'—']), {2:{cellWidth:76}});
    if(f.ocorr.length) y = secaoTabela(doc, y, 'ANOTAÇÕES DA FICHA', [['Data','Tipo','Descrição','Responsável']],
      f.ocorr.map(o=>[fmtD(o.data), o.tipo, o.descricao||'—', o.responsavel||'—']), {2:{cellWidth:76}});
    if(f.avals.length) y = secaoTabela(doc, y, 'AVALIAÇÕES PERIÓDICAS',
      [['Ciclo','Data','Assiduidade','Comprometimento','Depto de Pessoal','Responsável']],
      f.avals.map(a=>[a.ciclo, fmtD(a.data), a.assiduidade!=null?a.assiduidade+'/5':'—',
        a.comprometimento!=null?a.comprometimento+'/5':'—',
        a.encaminhar_pessoal?(a.tratado?'Encaminhada, tratada':'Encaminhada, pendente'):'—', a.responsavel||'—']));
    if(f.aponts.length) y = secaoTabela(doc, y, 'APONTAMENTOS SEMANAIS RECENTES',
      [['Data','Grupo','Assiduidade','Entregas','Sinalização']],
      f.aponts.map(a=>[fmtD(a.data), a.apont?.grupo||'—', a.assiduidade||'—', a.entregas||'—',
        a.sinalizado?(a.tratado?'Sinalizado, tratado':'Sinalizado, pendente'):'—']));
    if(temPess){
      const pess = camposPess('ver').map(c=>{ let v = c.k==='endereco' ? enderecoPess(f.pess) : f.pess[c.k];
        if(c.t==='date') v = v? fmtD(v) : '';
        if(c.t==='bool') v = v===true?'Sim':(v===false?'Não':'');
        return [c.l, v||'—']; });
      y = secaoTabela(doc, y, 'DADOS PESSOAIS (CONFIDENCIAL, LGPD)', null, pess, rot);
    }
    pdfRodape(doc, `SOMA, uso interno${temPess?', CONFIDENCIAL (LGPD)':''}, gerado por ${quemSouEu()} em ${new Date().toLocaleDateString('pt-BR')}`);
    doc.save(`NRO-PES_ficha_${pad3(m.registro)}_${hojeISO()}.pdf`);
    toast('PDF gerado.');
  }catch(e){ falha(e,'Não foi possível gerar o PDF'); }
}

/* ---------------- relatórios ---------------- */

/* --- 1. lista para acesso na portaria --- */
function modalPortaria(){
  relAbrir({ titulo:'Lista para a portaria', persistente:true, corpoHtml:`
    ${relGrupo('Locais de acesso', 'l-port', LOCAIS_PORTARIA.map(l => [l, l === LOCAIS_PORTARIA[0] ? 'Portaria principal (hall)' : 'Portaria do galpão da Mecânica']), [])}
    ${relGrupos('g-port')}${relSituacao('s-port', ['Ativo'])}
    ${relCampos(UI.campo({ id:'rp-data', rotulo:'Data do acesso', tipo:'date', opcional:true }) + UI.campo({ id:'rp-hora', rotulo:'Horário', opcional:true, exemplo:'8h às 12h' })
      + UI.campo({ id:'rp-nome', rotulo:'Responsável', valor:quemSouEu() }) + UI.campo({ id:'rp-tel', rotulo:'Telefone do responsável', tipo:'tel', exemplo:'(31) 90000-0000' }))}${relErro}`,
    peHtml:relPe('<button type="button" class="btn solid" id="rel-gerar" onclick="NRO.ocupado(this, gerarListaPortaria)">Gerar PDF</button>') });
}
async function gerarListaPortaria(){
  const grupos = relMarcados('g-port'), sts = relMarcados('s-port'), locais = relMarcados('l-port');
  const respNome = $('#rp-nome').value.trim(), respTel = $('#rp-tel').value.trim();
  const dataAc = $('#rp-data').value, horaAc = $('#rp-hora').value.trim();
  relDiz('');
  if(!locais.length) return relDiz('Escolha um local de acesso.', '[name=l-port]');
  if(!UI.erroNoCampo('rp-nome', respNome ? '' : 'Informe o responsável.') || !UI.erroNoCampo('rp-tel', respTel ? '' : 'Informe o telefone do responsável.')) return;
  try{
    const lista = filtraPorSelecao(sts.length?sts:['Ativo'], grupos);
    if(!lista.length) return relDiz('Nenhuma pessoa com esses filtros.');
    await precisaPDF();
    const mats = await buscarMatriculas(lista.map(m=>m.registro));
    const doc = pdfNovo();
    const sub = `Locais: ${locais.join(' e ')}`
      + (dataAc?`\nData do acesso: ${fmtD(dataAc)}${horaAc?', Horário: '+horaAc:''}`:(horaAc?`\nHorário: ${horaAc}`:''))
      + (grupos.length?`\nGrupos: ${grupos.join(', ')}`:'')
      + `\nEmitida em ${new Date().toLocaleDateString('pt-BR')}, ${lista.length} pessoa(s)`;
    const y = pdfCabecalho(doc, 'LISTA PARA ACESSO: ESCOLA DE ENGENHARIA', sub);
    doc.autoTable({ startY:y, theme:'grid',
      head:[['Nome','Matrícula','Assinatura']],
      body:lista.map(m=>[m.nome, mats.get(m.registro)||'—','']),
      styles:{font:'helvetica', fontSize:9, cellPadding:2.2, textColor:[29,29,31], lineColor:[196,204,201], lineWidth:.25, minCellHeight:9},
      headStyles:{fillColor:[255,255,255], textColor:[29,29,31], lineColor:[196,204,201], lineWidth:{bottom:.25}, fontSize:9},
      columnStyles:{0:{cellWidth:86},1:{cellWidth:38},2:{cellWidth:'auto'}}, margin:{left:12,right:12} });
    let fy = doc.lastAutoTable.finalY + 9;
    if(fy > doc.internal.pageSize.getHeight()-22){ doc.addPage(); fy = 16; }
    doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(29,29,31);
    doc.text(`Em caso de dúvidas, contatar ${respNome} em ${respTel}.`, 12, fy);
    pdfRodape(doc);
    doc.save(`NRO-PES_lista_portaria_${hojeISO()}.pdf`);
    const corpo =
`Prezados,

Solicitamos a autorização de entrada na Escola de Engenharia para as pessoas relacionadas na lista em anexo.

Local (portaria): ${locais.join(' e ')}
${dataAc?'Data: '+fmtD(dataAc)+'\n':''}${horaAc?'Horário: '+horaAc+'\n':''}Total de pessoas: ${lista.length}

Em caso de dúvidas, contatar ${respNome} em ${respTel}.

Atenciosamente,
Departamento de Pessoal, NeuroDynamics`;
    const assunto = `Autorização de acesso, NeuroDynamics${dataAc?', '+fmtD(dataAc):''}`;
    const mailtoHref = `mailto:slog@eng.ufmg.br?cc=marcondes@neurodynamics.dev&subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
    const gmailHref = gmailCompose({to:'slog@eng.ufmg.br', cc:'marcondes@neurodynamics.dev', su:assunto, body:corpo});
    relFechar();
    REL.folha = NRO.janela(`<div class="n-tit"><h3>Lista gerada</h3>${UI.info('O e-mail abre com o texto pronto e cópia para marcondes@neurodynamics.dev. "App de e-mail" usa o programa padrão do computador.', 'Sobre o envio')}</div>
      <p>PDF baixado. Anexe ao e-mail para a Seção de Logística antes de enviar.</p>
      <div class="n-acoes"><a class="btn solid" href="${esc(gmailHref)}" target="_blank" rel="noopener" onclick="setTimeout(relFechar,400)">${UI.ic('email')}Abrir no Gmail</a>
        <a class="btn ghost" href="${esc(mailtoHref)}" onclick="abrirEmail(this.href);setTimeout(relFechar,400);return false">App de e-mail</a>
        <button type="button" class="btn" data-fecha="">Fechar</button></div>`, { tamanho:'pequena' });
  }catch(e){ falha(e,'Não foi possível gerar a lista'); }
}
/* --- 2. lista para assinatura em evento --- */
function modalAssinatura(){
  relAbrir({ titulo:'Lista de assinatura em evento', persistente:true, corpoHtml:`
    ${relCampos(UI.campo({ id:'as-nome', rotulo:'Nome do evento', exemplo:'Reunião Geral de Julho' }) + UI.campo({ id:'as-data', rotulo:'Data do evento', tipo:'date', valor:hojeISO() }))}
    ${relGrupos('g-ass', 'em branco, todos os ativos')}${relErro}`,
    peHtml:relPe('<button type="button" class="btn solid" id="rel-gerar" onclick="NRO.ocupado(this, gerarListaAssinatura)">Gerar PDF</button>') });
}
async function gerarListaAssinatura(){
  const grupos = relMarcados('g-ass'), nomeEv = $('#as-nome').value.trim(), dataEv = $('#as-data').value;
  relDiz('');
  if(!UI.erroNoCampo('as-nome', nomeEv ? '' : 'Informe o nome do evento.')) return;
  try{
    const lista = filtraPorSelecao(['Ativo'], grupos);
    if(!lista.length) return relDiz('Nenhuma pessoa ativa com esses filtros.');
    await precisaPDF();
    const mats = await buscarMatriculas(lista.map(m=>m.registro));
    const doc = pdfNovo();
    const y = pdfCabecalho(doc, 'LISTA DE PRESENÇA: '+nomeEv.toUpperCase(),
      `Data do evento: ${fmtD(dataEv)}${grupos.length?', Grupos: '+grupos.join(', '):''}, ${lista.length} convidado(s)`);
    doc.autoTable({ startY:y, theme:'grid',
      head:[['Nome','Matrícula','Assinatura']],
      body:lista.map(m=>[m.nome, mats.get(m.registro)||'—','']),
      styles:{font:'helvetica', fontSize:9, cellPadding:2.2, textColor:[29,29,31], lineColor:[196,204,201], lineWidth:.25, minCellHeight:9},
      headStyles:{fillColor:[255,255,255], textColor:[29,29,31], lineColor:[196,204,201], lineWidth:{bottom:.25}, fontSize:9},
      columnStyles:{0:{cellWidth:86},1:{cellWidth:38},2:{cellWidth:'auto'}}, margin:{left:12,right:12} });
    pdfRodape(doc);
    doc.save(`NRO-PES_lista_assinatura_${hojeISO()}.pdf`);
    relFechar(); toast('PDF gerado.');
  }catch(e){ falha(e,'Não foi possível gerar a lista'); }
}
/* --- 3. lista de e-mails --- */
function modalEmails(){
  relAbrir({ titulo:'Lista de e-mails', corpoHtml:`${relGrupos('g-eml')}${relSituacao('s-eml', ['Ativo'], 'em branco, todas')}<div id="eml-result" aria-live="polite"></div>`,
    peHtml:relPe('<button type="button" class="btn solid" id="rel-gerar" onclick="gerarEmails()">Gerar lista</button>') });
}
/* os endereços prontos: a quantidade, o texto e por onde enviar */
const relEnderecos = (id, n, texto, { soLer, acoesHtml, notaHtml = '' }) => `<div class="n-miolo rel-saida">
  <div class="fld"><label for="${id}">${n === 1 ? '1 e-mail' : `${n} e-mails`}</label><textarea id="${id}" rows="5"${soLer ? ' readonly' : ''}>${esc(texto)}</textarea></div>
  ${notaHtml}<div class="n-acoes"><button type="button" class="btn ghost" onclick="copiar(document.getElementById('${id}').value)">${UI.ic('copiar')}Copiar</button>${acoesHtml}</div></div>`;
const relMostra = (id, html) => { const el = $(id); el.innerHTML = html; el.scrollIntoView({ block:'nearest', behavior:'smooth' }); };
function gerarEmails(){
  const lista = filtraPorSelecao(relMarcados('s-eml'), relMarcados('g-eml'));
  const emails = [...new Set(lista.map(m=> (m.email_nro||m.email_pessoal||'').trim().toLowerCase()).filter(Boolean))];
  const semEmail = lista.filter(m=> !(m.email_nro||m.email_pessoal));
  const eu = (state.perfil && state.perfil.email) ? state.perfil.email : '';
  const mailtoHref = `mailto:${eu}?bcc=${encodeURIComponent(emails.join(','))}`;
  const gmailHref = gmailCompose({to:eu, bcc:emails.join(',')});
  relMostra('#eml-result', emails.length ? relEnderecos('eml-texto', emails.length, emails.join(', '), { soLer:true,
      notaHtml:(semEmail.length ? `<p class="n-ajuda">Sem e-mail cadastrado, ${semEmail.length}: ${esc(semEmail.map(m => m.nome).join('; '))}.</p>` : '') + (eu ? `<p class="n-ajuda">Para ${esc(eu)}, com os demais em Cco.</p>` : ''),
      acoesHtml:`<a class="btn ghost" id="eml-mailto" href="${esc(mailtoHref)}" onclick="return abrirEmail(this.href)">App de e-mail</a>
        <a class="btn ghost" href="${esc(gmailHref)}" target="_blank" rel="noopener">Abrir no Gmail</a>` })
    : UI.vazio({ titulo:'Nenhum e-mail com esses filtros.' }));
}
/* --- 3c. lista de e-mails dos candidatos (processo seletivo) ---
   Só aparece para quem acessa o módulo Seleção. Busca os candidatos da
   edição escolhida direto do Supabase — a cada geração, para não repetir
   status que mudaram no módulo Seleção durante a sessão. */
const REL_PS = {edicoes:null};
/* Conjuntos prontos de status — os mesmos recortes usados nas publicações
   do processo, para não errar quem já passou por cada fase. */
const PS_CONJ_EMAIL = [
  ['Aguardando análise', ['inscrito']],
  ['Inscrições deferidas', 'deferimento'],
  ['Indeferidos', ['indeferido']],
  ['Aprovados na dinâmica', 'resultado_dinamica'],
  ['Aprovados na entrevista', 'resultado_entrevista'],
  ['Trainees', ['trainee']],
  ['Aprovados no final', 'resultado_final'],
  ['Todos', null]
];
async function modalEmailsCandidatos(){
  const titulo = 'E-mails dos candidatos';
  try{
    /* as fases e os conjuntos (PS_ST, PS_SETS) moram no módulo da seleção */
    if (typeof PS_ST === 'undefined') await carregarModulo('selecao');
    if(!REL_PS.edicoes){
      const {data, error} = await sb.from('ps_edicoes').select('id,nome,slug').order('criado_em',{ascending:false});
      if(error) throw error;
      REL_PS.edicoes = data||[];
    }
  }catch(e){ return falha(e,'Não foi possível carregar as edições'); }
  if(!REL_PS.edicoes.length) return relAbrir({ titulo, corpoHtml:UI.vazio({ titulo:'Nenhuma edição do processo seletivo.' }) });
  relAbrir({ titulo, corpoHtml:`
    ${UI.campo({ id:'emlc-ed', rotulo:'Edição', opcoes:REL_PS.edicoes.map(e => [e.id, e.nome]), extra:{ onchange:'relEmlCandsLimpa()' } })}
    <div class="fld"><span class="n-rot">Situação no processo <span class="n-opcional">em branco, todas</span></span>
      <div class="n-acoes rel-atalhos" role="group" aria-label="Conjuntos prontos">${PS_CONJ_EMAIL.map(([l], i) => `<button type="button" class="btn ghost mini" onclick="relEmlCandsConj(${i})">${esc(l)}</button>`).join('')}</div>
      ${UI.escolhas({ nome:'s-emlc', varias:true, rotulo:'Situação no processo', valor:[], aoMudar:'relEmlCandsLimpa()', itens:Object.keys(PS_ST).map(s => [s, PS_ST[s][0]]) })}</div>
    ${UI.campo({ id:'emlc-assunto', rotulo:'Assunto do e-mail', opcional:true, exemplo:'Processo Seletivo 2026, resultado da 1ª fase' })}
    ${UI.campo({ id:'emlc-modo', rotulo:'Destinatários', opcoes:[['bcc', 'Cópia oculta (recomendado)'], ['to', 'Visíveis entre si']] })}
    <div id="emlc-result" aria-live="polite"></div>`,
    peHtml:relPe('<button type="button" class="btn solid" id="rel-gerar" onclick="NRO.ocupado(this, gerarEmailsCandidatos)">Gerar lista</button>') });
}
function relEmlCandsLimpa(){ const r = $('#emlc-result'); if(r) r.innerHTML=''; }
function relEmlCandsConj(i){
  const conj = PS_CONJ_EMAIL[i][1];
  const sts = conj===null ? [] : (Array.isArray(conj) ? conj : PS_SETS[conj]||[]);
  document.querySelectorAll('input[name="s-emlc"]').forEach(cb=> cb.checked = sts.includes(cb.value));
  relEmlCandsLimpa();
}
async function gerarEmailsCandidatos(){
  const edId = $('#emlc-ed').value, sts = relMarcados('s-emlc');
  let todos;
  try{
    const {data, error} = await sb.from('ps_candidatos')
      .select('nome,email,status,protocolo').eq('edicao_id', edId).order('numero');
    if(error) throw error;
    todos = data||[];
  }catch(e){ falha(e,'Não foi possível carregar os candidatos'); return; }
  const lista = todos.filter(c=> !sts.length || sts.includes(c.status));
  const emails = [...new Set(lista.map(c=>(c.email||'').trim().toLowerCase()).filter(Boolean))];
  const porStatus = {};
  lista.forEach(c=>{ porStatus[c.status] = (porStatus[c.status]||0) + 1; });
  const eu = state.perfil?.email || '';
  relMostra('#emlc-result', emails.length ? relEnderecos('emlc-texto', emails.length, emails.join(', '), {
      notaHtml:`<p class="n-ajuda">${Object.keys(porStatus).map(s => `${esc((PS_ST[s] || [s])[0])}: ${porStatus[s]}`).join(', ')}.</p>
        ${emails.length > 60 ? '<p class="n-ajuda">Acima de 60 e-mails, o programa de e-mail pode cortar a lista: copie para o Cco ou divida o envio.</p>' : ''}
        ${eu ? `<p class="n-ajuda">Na cópia oculta, o destinatário é ${esc(eu)}.</p>` : ''}`,
      acoesHtml:`<button type="button" class="btn ghost" onclick="relEmlCandsEnviar('mailto')">App de e-mail</button><button type="button" class="btn ghost" onclick="relEmlCandsEnviar('gmail')">Abrir no Gmail</button>` })
    : UI.vazio({ titulo:todos.length ? 'Nenhum candidato nessas situações.' : 'Nenhum candidato inscrito nesta edição.' }));
}
function relEmlCandsEnviar(via){
  const ta = $('#emlc-texto'); if(!ta) return;
  const dest = ta.value.split(/[,;\s]+/).map(s=>s.trim()).filter(Boolean);
  if(!dest.length){ toast('Nenhum e-mail na lista.', true); return; }
  const cco = $('#emlc-modo').value==='bcc', su = $('#emlc-assunto').value.trim();
  const eu = state.perfil?.email || '';
  const alvo = cco ? {to:eu, bcc:dest.join(',')} : {to:dest.join(',')};
  if(via==='gmail'){ window.open(gmailCompose({...alvo, su}), '_blank', 'noopener'); return; }
  const enc = l=> l.split(',').map(encodeURIComponent).join(',');
  const p = [];
  if(alvo.bcc) p.push('bcc='+enc(alvo.bcc));
  if(su) p.push('subject='+encodeURIComponent(su));
  abrirEmail(`mailto:${enc(alvo.to||'')}${p.length?'?'+p.join('&'):''}`);
}
/* --- 4. lista de autorizados --- */
function modalAutorizados(){
  if (!podeVerFicha()) return toast('Sem permissão para este relatório.', true);
  relAbrir({ titulo:'Lista de autorizados', corpoHtml:`
    ${UI.campo({ id:'au-item', rotulo:'Sistema, local ou documento', opcoes:state.itensAcesso.map(i => [i.id, i.nome]) })}
    ${relGrupos('g-aut')}${relSituacao('s-aut', ['Ativo'], 'em branco, todas')}${relErro}`,
    peHtml:relPe('<button type="button" class="btn solid" id="rel-gerar" onclick="NRO.ocupado(this, gerarAutorizados)">Gerar PDF</button>') });
}
async function gerarAutorizados(){
  const itemId = $('#au-item').value, grupos = relMarcados('g-aut'), sts = relMarcados('s-aut'); relDiz('');
  const item = state.itensAcesso.find(i=>i.id===itemId);
  try{
    const {data, error} = await sb.from('acessos_concedidos').select('registro, concedido_em').eq('item_id', itemId).eq('ativo', true);
    if(error) throw error;
    const desde = new Map((data||[]).map(a=>[a.registro, a.concedido_em]));
    const lista = filtraPorSelecao(sts, grupos).filter(m=>desde.has(m.registro));
    if(!lista.length) return relDiz('Nenhum acesso ativo com esses filtros.');
    await precisaPDF();
    const doc = pdfNovo();
    const y = pdfCabecalho(doc, 'AUTORIZADOS: '+item.nome.toUpperCase(),
      `${CAT_LABEL[item.categoria]}, ${lista.length} pessoa(s) com acesso ativo`
      + (grupos.length?`, Grupos: ${grupos.join(', ')}`:'') + (sts.length?`, Status: ${sts.join(', ')}`:''));
    doc.autoTable({ startY:y, theme:'plain',
      head:[['Reg.','Nome','Departamento','Status','Concedido em']],
      body:lista.map(m=>[pad3(m.registro), m.nome, m.departamento||'—', m.status, desde.get(m.registro)?fmtD(desde.get(m.registro)):'—']),
      styles:{font:'helvetica', fontSize:9, cellPadding:2, textColor:[29,29,31]},
      headStyles:{fillColor:[255,255,255], textColor:[29,29,31], lineColor:[196,204,201], lineWidth:{bottom:.25}, fontSize:9},
      alternateRowStyles:{fillColor:[255,255,255]}, margin:{left:12,right:12} });
    pdfRodape(doc);
    doc.save(`NRO-PES_autorizados_${hojeISO()}.pdf`);
    relFechar(); toast('PDF gerado.');
  }catch(e){ falha(e,'Não foi possível gerar a lista'); }
}
/* --- 5. quadro completo --- */
function modalQuadro(){
  if (!podeVerFicha()) return toast('Sem permissão para este relatório.', true);
  relAbrir({ titulo:'Quadro completo', corpoHtml:`${relGrupos('g-qd')}${relSituacao('s-qd', [], 'em branco, todas')}
      <p class="n-ajuda">CPF, endereço e autodeclarações não entram. ${UI.info('O Excel editado volta em Gestão, Configurações, Importar planilha.', 'Sobre a exportação')}</p>`,
    peHtml:relPe('<button type="button" class="btn solid" id="rel-gerar" onclick="NRO.ocupado(this, exportarPDFQuadro)">Gerar PDF</button><button type="button" class="btn ghost" onclick="NRO.ocupado(this, exportarExcelQuadro)">Gerar Excel</button>') });
}
async function exportarExcelQuadro(){
  try{
    await precisaXLSX();
    const lista = filtraPorSelecao(relMarcados('s-qd'), relMarcados('g-qd'));
    const rows = lista.map(m=>({
      'Registro':m.registro,'Status':m.status,'Nome':m.nome,'Departamento':m.departamento||'',
      'Cargo':m.cargo||'','Gestor imediato':m.gestor_registro?(nomeDe(m.gestor_registro)||''):'',
      'Grupos':(m.grupos||[]).join(', '),'E-mail NRO':m.email_nro||'','E-mail pessoal':m.email_pessoal||'',
      'Telefone':m.telefone||'','Data de ingresso':m.data_ingresso?fmtD(m.data_ingresso):'',
      'Forma de ingresso':m.forma_ingresso||'','Data de desligamento':m.data_desligamento?fmtD(m.data_desligamento):'',
      'Projeto no fomento':m.projeto_fomento||'','Classificação':m.classificacao||'','Bolsa':m.bolsa||'',
      'Data de encerramento':m.data_encerramento?fmtD(m.data_encerramento):''
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{wch:8},{wch:18},{wch:38},{wch:26},{wch:24},{wch:30},{wch:40},{wch:30},{wch:30},{wch:16},{wch:14},{wch:20},{wch:14},{wch:18},{wch:16},{wch:12},{wch:18}];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'QUADRO');
    XLSX.writeFile(wb, `NRO-PES_quadro_${hojeISO()}.xlsx`);
    relFechar(); toast('Excel gerado.');
  }catch(e){ falha(e,'Não foi possível exportar'); }
}
async function exportarPDFQuadro(){
  try{
    await precisaPDF();
    const grupos = relMarcados('g-qd'), sts = relMarcados('s-qd');
    const lista = filtraPorSelecao(sts, grupos);
    const doc = pdfNovo('landscape');
    const y = pdfCabecalho(doc, 'QUADRO DE PESSOAL',
      `${lista.length} registro(s)` + (sts.length?`, Status: ${sts.join(', ')}`:', Todos os status')
      + (grupos.length?`, Grupos: ${grupos.join(', ')}`:''));
    doc.autoTable({ startY:y,
      head:[['Reg.','Nome','Status','Departamento','Cargo','Gestor','Grupos','E-mail','Ingresso']],
      body:lista.map(m=>[pad3(m.registro), m.nome, m.status, m.departamento||'', m.cargo||'',
        m.gestor_registro?(nomeDe(m.gestor_registro)||''):'', (m.grupos||[]).join(', '),
        m.email_nro||m.email_pessoal||'', m.data_ingresso?fmtD(m.data_ingresso):'']),
      styles:{font:'helvetica', fontSize:7.5, cellPadding:1.6, textColor:[29,29,31]},
      headStyles:{fillColor:[255,255,255], textColor:[29,29,31], lineColor:[196,204,201], lineWidth:{bottom:.25}, fontSize:8},
      alternateRowStyles:{fillColor:[255,255,255]}, margin:{left:12,right:12} });
    pdfRodape(doc);
    doc.save(`NRO-PES_quadro_${hojeISO()}.pdf`);
    relFechar(); toast('PDF gerado.');
  }catch(e){ falha(e,'Não foi possível exportar'); }
}


/* ============================================================
   O QUE ESTE MÓDULO SABE ACHAR
   ============================================================ */
registrarBusca({
  fonte:'relatorios', rotulo:'Relatórios',
  buscar: (t) => {
    if (!podeVerFicha() && !podeSelecao()) return [];
    /* a busca não pode achar o que a galeria esconde */
    const itens = [
      { titulo:'Lista de e-mails', sub:'Por grupo e situação', href:'#/admin/relatorios' },
      { titulo:'Full mailer', sub:'E-mail no padrão da marca', href:'#/admin/emails' }
    ];
    if (podeSelecao())
      itens.push({ titulo:'E-mails dos candidatos', sub:'Por fase', href:'#/admin/relatorios' });
    if (podeVerFicha()) itens.push(
      { titulo:'Lista para a portaria', sub:'Autorização de entrada', href:'#/admin/relatorios' },
      { titulo:'Lista de assinatura em evento', sub:'Presença para imprimir', href:'#/admin/relatorios' },
      { titulo:'Lista de autorizados', sub:'Acessos ativos por sistema', href:'#/admin/relatorios' },
      { titulo:'Quadro completo', sub:'Excel ou PDF', href:'#/admin/relatorios' });
    return filtrarSimples(itens, t, 5);
  }
});
