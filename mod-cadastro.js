/* ============================================================
   MÓDULO · MEUS DADOS E RECADASTRO (2.19.1; na Conta desde a 3.0)
   Carregado sob demanda em #/conta/dados e #/conta/recadastro, e pela
   casca para o pedido de recadastro na entrada. Os endereços antigos
   (#/servicos/dados e #/servicos/recadastro) continuam abrindo.

     #/conta/dados          conferir e atualizar os próprios dados (a
                            qualquer hora; o recadastro e o onboarding
                            mandam para cá)
     #/conta/recadastro     a campanha do semestre: o que ela pede e o
                            que já foi feito, passo a passo

   O recadastro é semestral. Quando a campanha inclui o termo de sigilo do
   LABBIO (a de 2026/2), são quatro passos: conferir os dados, baixar o
   termo, assinar no gov.br e enviar. Nas outras, só os dados.

   Depende da casca para: UI, NRO, sb, $, esc, state, toast, fmtD,
   carregarModulo, modalFoto, obrigacaoBloqueia, souAdmin.
   ============================================================ */

const ESTADOS_CIVIS = ['solteiro(a)', 'casado(a)', 'divorciado(a)', 'viúvo(a)', 'separado(a) judicialmente', 'em união estável'];
const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
const ASSINADOR_GOVBR = 'https://assinador.iti.br/';
/* 2.19.2: a pasta com os termos que alguns membros já preencheram e assinaram (a mesma de mod-termo) */
const REC_TERMO_PASTA = 'https://drive.google.com/drive/folders/1ZVVSVLobECM1G92qcdBjGSKzTYkAIbHq4ANVNKt5-FvcWJQcYf9gy4nRuThkOIq00HDUFwXG?usp=drive_link';
const cadM = { dados: null, erros: {}, volta: null };

/* ============================================================
   MEUS DADOS
   ============================================================ */
/* com o recadastro obrigatório pendente, a Conta está fechada: o caminho de volta é o próprio recadastro */
const cadVoltar = () => cadM.volta === 'termo' ? ['Termo de sigilo', '#/conta/termo'] : cadM.volta === 'biometria' ? ['Acesso ao LABBIO', '#/servicos/biometria/dados']
  : cadM.volta === 'recadastro' || obrigacaoBloqueia() ? ['Recadastro', '#/conta/recadastro'] : ['Conta', '#/conta'];
const cadErro = (texto, refazer) => UI.nota('erro', `<b>${texto}</b> O servidor não respondeu.${refazer ? `<div class="n-acoes"><button type="button" class="btn ghost mini" onclick="${refazer}">Tentar de novo</button></div>` : ''}`);
async function pageDados(){
  cadM.volta = new URLSearchParams(location.hash.split('?')[1] || '').get('de');
  const topo = UI.cab({ titulo: 'Meus dados', voltar: cadVoltar() });
  $('#main').innerHTML = topo + UI.esqueleto(6);
  const { data, error } = await sb.rpc('cadastro_meus_dados');
  if (error || data?.status !== 'ok'){
    $('#main').innerHTML = topo + (data?.status === 'sem_registro'
      ? `<section class="n-superficie">${UI.vazio({ titulo: 'Sua conta ainda não está ligada a uma ficha', texto: 'Fale com o Depto. de Pessoal, que faz a ligação.' })}</section>`
      : cadErro('Seus dados não carregaram.', 'pageDados()'));
    return;
  }
  cadM.dados = data; cadM.erros = {};
  cadDesenhar();
}
function cadDesenhar(){
  const d = cadM.dados, er = cadM.erros;
  if (typeof d.autorizacao_imagem === 'boolean') d.autorizacao_imagem = d.autorizacao_imagem ? 'Sim' : 'Não';
  const guia = d.confirmado_em ? `Conferidos pela última vez em ${fmtD(d.confirmado_em)}. Confira de novo sempre que algo mudar.` : 'Confira cada campo como está no seu documento.';
  const campo = (k, rotulo, op = {}) => { const { tipo, exemplo, ajuda, opcional, opcoes, linhas, largo, ...extra } = op;
    const h = UI.campo({ id: 't-' + k, rotulo, tipo, exemplo, ajuda, opcional, opcoes, linhas, valor: d[k] ?? '', extra });
    return largo ? `<div class="full">${h}</div>` : h; };
  const parte = (titulo, corpo, guia) => `<section class="n-superficie"><div class="n-sup-topo"><h2>${titulo}</h2></div>${guia ? `<p class="cad-guia">${guia}</p>` : ''}<div class="fgrid">${corpo}</div></section>`;
  const vazio = (rotulo, l) => [['', rotulo], ...l];
  $('#main').innerHTML = UI.cab({ titulo: 'Meus dados', guia, voltar: cadVoltar() }) + `<div class="n-objeto">
    <form id="termo-form" class="cad-form" onsubmit="cadConfirmar(event)" novalidate>
      ${parte('Identificação', campo('nome_civil', 'Nome completo', { largo: true, autocomplete: 'name', ajuda: 'Como no documento de identidade, sem abreviar.' })
        + campo('cpf', 'CPF', { inputmode: 'numeric', autocomplete: 'off', exemplo: '000.000.000-00' })
        + campo('data_nascimento', 'Data de nascimento', { tipo: 'date' })
        + campo('rg', 'Carteira de identidade (número)', { exemplo: 'MG-12.345.678' })
        + campo('rg_orgao', 'Órgão expedidor', { exemplo: 'PC-MG' })
        + campo('nacionalidade', 'Nacionalidade', { exemplo: 'brasileira' })
        + campo('estado_civil', 'Estado civil', { opcoes: vazio('Escolha', ESTADOS_CIVIS) })
        + campo('telefone', 'Telefone com DDD', { inputmode: 'tel', autocomplete: 'tel', exemplo: '(31) 90000-0000' }))}
      ${parte('Endereço', campo('end_cep', 'CEP', { inputmode: 'numeric', autocomplete: 'postal-code', exemplo: '00000-000' })
        + campo('end_numero', 'Número', { exemplo: '123 ou s/n' })
        + campo('end_logradouro', 'Rua, avenida ou praça', { largo: true, autocomplete: 'address-line1' })
        + campo('end_complemento', 'Complemento', { opcional: true, exemplo: 'apto 201' })
        + campo('end_bairro', 'Bairro')
        + campo('end_cidade', 'Cidade', { autocomplete: 'address-level2' })
        + campo('end_uf', 'UF', { opcoes: vazio('UF', UFS) }), d.endereco_antigo ? `No cadastro antigo estava: ${esc(d.endereco_antigo)}` : '')}
      ${parte('Vínculo acadêmico', campo('instituicao', 'Instituição de ensino', { exemplo: 'UFMG' })
        + campo('curso', 'Curso')
        + `<div>${campo('matricula', 'Matrícula', d.sem_matricula ? { disabled: '' } : {})}
          <label class="n-marca cad-sem"><input type="checkbox" id="t-sem_matricula" ${d.sem_matricula ? 'checked' : ''} onchange="$('#t-matricula').disabled=this.checked"> Não tenho matrícula</label></div>`
        + campo('periodo_ingresso', 'Período de ingresso', { opcional: true, exemplo: '2024/1' })
        + campo('tempo_deslocamento', 'Tempo até a universidade', { opcional: true, exemplo: '40 min' })
        + campo('situacao_fump', 'Situação junto à FUMP', { opcional: true }))}
      ${parte('Contato e perfil', campo('email_pessoal', 'E-mail pessoal', { opcional: true, tipo: 'email', inputmode: 'email', autocomplete: 'email' })
        + campo('lattes', 'Currículo Lattes', { opcional: true, inputmode: 'url', exemplo: 'lattes.cnpq.br/...' })
        + campo('instagram', 'Instagram', { opcional: true, exemplo: '@usuario' })
        + campo('github', 'GitHub', { opcional: true, exemplo: 'usuario' })
        + campo('background', 'Background', { opcional: true, largo: true, linhas: 3, ajuda: 'Formação, experiências e áreas de interesse, em poucas linhas.' }))}
      ${parte('Sobre você', campo('genero', 'Gênero', { opcional: true })
        + campo('cidade_origem', 'Cidade de origem', { opcional: true })
        + campo('autodeclaracao_racial', 'Autodeclaração racial', { opcional: true })
        + campo('autorizacao_imagem', 'Autoriza o uso da sua imagem?', { opcoes: vazio('Não informado', ['Sim', 'Não']) })
        + campo('acessibilidade', 'Necessidades de acessibilidade', { opcional: true, largo: true, linhas: 3 }), 'Protegidos pela LGPD: só a Diretoria, o Depto. de Pessoal e a liderança veem.')}
      <div class="n-decisao"><p>${d.confirmado_em ? 'Confirmar guarda o que está na tela, com a data de hoje.' : 'Depois de confirmar, você ainda pode mudar o que quiser aqui.'}</p>
        <button class="btn solid" type="submit" id="termo-ok">Confirmar meus dados</button></div>
    </form>
    <aside class="n-lateral">
      <section class="n-superficie"><div class="n-sup-topo"><h2>Para onde vão</h2></div>${UI.lista([
        UI.item({ iconeHtml: UI.quadro('pessoa'), titulo: 'A sua ficha', detalhe: 'O que o Pessoal usa', quebra: true }),
        UI.item({ iconeHtml: UI.quadro('assinatura'), titulo: 'O termo de sigilo', detalhe: 'Sai preenchido com eles', quebra: true }),
        UI.item({ iconeHtml: UI.quadro('labbio'), titulo: 'O acesso ao LABBIO', detalhe: 'O cadastro da porta', quebra: true })])}
        <p class="n-ajuda cad-bolsa">Os dados de bolsa ficam com o Depto. de Pessoal e não aparecem aqui.</p></section>
      ${d.foto ? '' : `<section class="n-superficie termo-foto"><div class="n-sup-topo"><h2>Falta a sua foto</h2></div>
        <p>Rosto de frente, fundo neutro e claro, sem óculos escuros. Ela aparece no menu, nos cartões e no placar.</p>
        <div class="n-acoes"><button type="button" class="btn ghost" onclick="modalFoto(state.perfil?.registro)">Enviar foto</button></div></section>`}
    </aside></div>`;
  Object.entries(er).forEach(([k, texto]) => { UI.erroNoCampo('t-' + k, texto, false); $('#t-' + k)?.closest('.fld').classList.add('erro'); });
  const p = Object.keys(er)[0]; if (p) $('#t-' + p)?.focus();
}
async function cadConfirmar(ev){
  ev.preventDefault();
  const v = id => ($('#t-' + id)?.value ?? '').trim();
  const p = {};
  ['nome_civil','cpf','data_nascimento','rg','rg_orgao','nacionalidade','estado_civil','telefone','end_cep','end_numero','end_logradouro',
   'end_complemento','end_bairro','end_cidade','end_uf','instituicao','curso','matricula',
   // os demais campos da ficha (2.19.2): o recadastro atualiza todos
   'periodo_ingresso','tempo_deslocamento','situacao_fump','email_pessoal','lattes','instagram','github','background',
   'genero','cidade_origem','autodeclaracao_racial','acessibilidade'].forEach(k => p[k] = v(k));
  const aut = v('autorizacao_imagem'); p.autorizacao_imagem = aut === 'Sim' ? 'true' : aut === 'Não' ? 'false' : '';
  p.sem_matricula = $('#t-sem_matricula').checked;
  Object.assign(cadM.dados, p, { autorizacao_imagem: aut });
  const b = $('#termo-ok'); b.disabled = true;
  try {
    const { data, error } = await sb.rpc('cadastro_confirmar', { p });
    if (error) throw error;
    if (data.status === 'invalido'){ cadM.erros = data.campos || {}; cadDesenhar();
      toast(`Confira ${Object.keys(cadM.erros).length === 1 ? 'o campo marcado' : 'os campos marcados'}.`, true); return; }
    if (data.status !== 'ok') throw new Error(data.status);
    cadM.erros = {};
    Object.assign(cadM.dados, data.dados, { confirmado_em: new Date().toISOString() });
    if (typeof cadM.dados.autorizacao_imagem === 'boolean') cadM.dados.autorizacao_imagem = cadM.dados.autorizacao_imagem ? 'Sim' : 'Não';
    await atualizarRecadastro();
    toast('Dados confirmados. Obrigado!');
    if (cadM.volta === 'recadastro') location.hash = '#/conta/recadastro';
    else if (cadM.volta === 'termo') location.hash = '#/conta/termo/baixar';
    else if (cadM.volta === 'biometria') location.hash = '#/servicos/biometria/dados';
    else cadDesenhar();
  } catch (e){ toast('Não foi possível salvar os dados: ' + (e.message || e), true); }
  finally { const bb = $('#termo-ok'); if (bb) bb.disabled = false; }
}

/* ============================================================
   RECADASTRO: os passos da campanha, num painel de widgets
   ============================================================ */
async function atualizarRecadastro(){
  try { const { data } = await sb.rpc('recadastro_estado'); if (data) state.obrigacao = { ...(state.obrigacao || {}), recadastro: data }; }
  catch (e){ /* segue com o que tinha */ }
  return state.obrigacao?.recadastro;
}
/* os passos e em que pé cada um está */
function recPassos(r){
  const dadosOk = !!r.dados_confirmados_em, t = r.termo;
  const passos = [{ k: 'dados', n: 1, ic: 'pessoa', t: 'Confirme seus dados', feito: dadosOk,
    p: 'Documento, endereço e vínculo acadêmico, como estão nos seus documentos.',
    acao: `<a class="btn ${dadosOk ? 'ghost' : 'solid'}" href="#/conta/dados?de=recadastro">${dadosOk ? 'Rever meus dados' : 'Conferir meus dados'}</a>`,
    quando: dadosOk ? 'Conferidos em ' + fmtD(r.dados_confirmados_em) : '' }];
  if (r.termo_campanha && t){
    const baixado = !!t.emitido_em, enviado = ['enviado', 'conferido'].includes(t.status);
    passos.push(
      { k: 'baixar', n: 2, ic: 'documento', t: 'Baixe o termo', feito: baixado || enviado, bloq: !dadosOk,
        p: 'O termo de sigilo do LABBIO, já preenchido com os dados que você conferiu.',
        acao: `<button type="button" class="btn ${baixado || !dadosOk ? 'ghost' : 'solid'}" onclick="recBaixar()" ${dadosOk ? '' : 'disabled'}>${baixado ? 'Baixar de novo' : 'Baixar o termo'}</button>`,
        quando: baixado ? 'Baixado em ' + fmtD(t.emitido_em) : '' },
      { k: 'assinar', n: 3, ic: 'assinatura', t: 'Assine via gov.br', feito: enviado, bloq: !baixado && !enviado,
        p: 'No assinador do gov.br, com a sua conta gov.br. Posicione a assinatura na linha do RECEPTOR DA INFORMAÇÃO, na última página. O campo de testemunhas não precisa ser preenchido.',
        acao: `<a class="btn ${baixado && !enviado ? 'solid' : 'ghost'}" href="${ASSINADOR_GOVBR}" target="_blank" rel="noopener">Abrir o assinador ${UI.ic('externo', 'p')}</a>`,
        quando: 'assinador.iti.br' },
      { k: 'enviar', n: 4, ic: 'enviar', t: 'Faça o upload', feito: enviado, bloq: !dadosOk && !enviado,
        p: t.status === 'devolvido' ? `O Pessoal devolveu o termo: ${esc(t.motivo || '')}` : 'Envie o PDF que o assinador devolveu, sem abrir nem salvar em outro programa.',
        acao: `<a class="btn ${baixado && !enviado ? 'solid' : 'ghost'}" href="#/conta/termo/enviar">${enviado ? 'Ver o envio' : 'Enviar o assinado'}</a>`,
        quando: enviado ? (t.status === 'conferido' ? 'Conferido pelo Pessoal' : 'Enviado em ' + fmtD(t.enviado_em)) : '' });
  }
  const atual = passos.findIndex(x => !x.feito);
  passos.forEach((x, i) => { x.atual = i === atual; });
  return passos;
}
function recPainelHTML(r, { modal } = {}){
  const passos = recPassos(r), feitos = passos.filter(x => x.feito).length, termo = passos.length > 1;
  const titulo = termo ? 'Confira seus dados e regularize o termo de sigilo do LABBIO' : 'Confira seus dados';
  const guia = termo ? 'Todo semestre, cada membro confere os próprios dados no SOMA. Desta vez, aproveitamos para regularizar o termo de sigilo do LABBIO de todos. São quatro passos, uns dez minutos.'
    : 'Todo semestre, cada membro confere os próprios dados no SOMA. Leva uns cinco minutos.';
  return `<div class="rec-painel${modal ? ' modal' : ''}" role="region" aria-labelledby="rec-tit">
    ${modal ? `<div class="rec-topo"><div><h2 id="rec-tit">${titulo}</h2><p class="n-guia">${guia}</p></div>
        ${r.dispensa_disponivel ? `<button type="button" class="n-bic rec-fechar" onclick="recDepois()" aria-label="Fazer depois" data-dica="Fazer depois">${UI.ic('fechar')}</button>` : ''}</div>`
      : UI.cab({ titulo, guia, id: 'rec-tit', voltar: obrigacaoBloqueia() ? null : ['Conta', '#/conta'] })}
    ${r.bloqueia ? UI.nota('atencao', 'Para continuar usando o SOMA, conclua os passos abaixo.') : ''}
    <div class="rec-anda"><div class="rec-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${passos.length}" aria-valuenow="${feitos}"
      aria-label="${feitos} de ${passos.length} passos feitos">${passos.map(x => `<span class="${x.feito ? 'feito' : x.atual ? 'atual' : ''}"></span>`).join('')}</div>
      <p>${esc(r.titulo || 'Recadastro')}: ${feitos} de ${passos.length} ${passos.length === 1 ? 'passo feito' : 'passos feitos'}</p></div>
    <div class="rec-passos n${passos.length}">${passos.map(x => `
      <section class="rec-passo${x.feito ? ' feito' : ''}${x.atual ? ' atual' : ''}${x.bloq && !x.feito ? ' bloq' : ''}" aria-current="${x.atual ? 'step' : 'false'}">
        <header>${UI.quadro(x.ic)}<span class="rec-n">Passo ${x.n}</span>${x.feito ? UI.estado('aprovado', 'Feito') : ''}</header>
        <h3>${x.t}</h3><p>${x.p}</p>
        <div class="rec-acao">${x.acao}${x.quando ? `<small>${x.quando}</small>` : ''}</div>
      </section>`).join('')}</div>
    ${termo ? `<div class="n-nota neutra rec-ja"><b>Já tem o termo preenchido e assinado?</b> Alguns membros já têm: procure o seu na
      <a href="${REC_TERMO_PASTA}" target="_blank" rel="noopener">pasta dos termos</a>. Se estiver conforme (os seus dados de hoje e a assinatura na linha do receptor), confirme seus dados e envie esse mesmo arquivo no passo 4, sem baixar um novo. O campo de testemunhas não precisa ser preenchido.</div>` : ''}
    ${modal && r.dispensa_disponivel ? `<div class="rec-pe"><p>Dá para deixar para depois só desta vez: na próxima entrada, o SOMA pede o recadastro antes de continuar.</p>
      <button type="button" class="btn ghost" onclick="recDepois()">Agora não</button></div>` : ''}
  </div>`;
}
async function pageRecadastro(){
  const voltar = () => obrigacaoBloqueia() ? null : ['Conta', '#/conta'];
  $('#main').innerHTML = UI.cab({ titulo: 'Recadastro', voltar: voltar() }) + UI.esqueleto(4);
  const r = await atualizarRecadastro();
  if (!r || r.status === 'nenhum'){
    $('#main').innerHTML = UI.cab({ titulo: 'Recadastro', voltar: voltar() }) + `<section class="n-superficie">${UI.vazio({ titulo: 'Nenhum recadastro em andamento',
      texto: 'Seus dados podem ser conferidos a qualquer hora.', acaoHtml: '<a class="btn ghost" href="#/conta/dados">Meus dados</a>' })}</section>`;
    return;
  }
  if (r.status === 'concluido'){
    $('#main').innerHTML = UI.feito({ titulo: 'Recadastro concluído', texto: `Obrigado! Seus dados estão em dia${r.termo_campanha ? ' e o termo de sigilo foi enviado' : ''}.`,
      acaoHtml: '<a class="btn solid" href="#/">Ir para o Início</a><a class="btn ghost" href="#/conta/dados">Rever meus dados</a>' });
    return;
  }
  $('#main').innerHTML = recPainelHTML(r);
}
/* o pedido na entrada: o painel grande, por cima do portal */
function recadastroPedir(){
  const r = state.obrigacao?.recadastro;
  if (!r || r.status !== 'pendente' || r.pausado || r.bloqueia) return;
  if (/^#\/(servicos|conta)\/(recadastro|dados|termo)/.test(location.hash)) return;
  try { if (sessionStorage.getItem('nd.recadastro.depois.' + r.campanha)) return; } catch (e){}
  recFecharPainel();
  /* <dialog> prende o foco. Esc não dispensa: "Agora não" gasta a única vez, e tem que ser um clique. */
  const ov = document.createElement('dialog');
  ov.className = 'rec-ov'; ov.id = 'rec-ov'; ov.setAttribute('aria-labelledby', 'rec-tit');
  ov.innerHTML = recPainelHTML(r, { modal: true });
  ov.addEventListener('click', e => { if (e.target.closest('a[href^="#/"]')) recFecharPainel(); });
  ov.addEventListener('cancel', e => e.preventDefault());
  ov.addEventListener('close', () => { if (ov.isConnected) ov.showModal(); });
  document.body.append(ov); ov.showModal();
  (ov.querySelector('.rec-passo.atual .btn:not([disabled])') || ov.querySelector('.rec-passo .btn'))?.focus();
}
function recFecharPainel(){ document.getElementById('rec-ov')?.remove(); }
async function recDepois(){
  const r = state.obrigacao?.recadastro;
  recFecharPainel();
  try { sessionStorage.setItem('nd.recadastro.depois.' + r?.campanha, '1'); } catch (e){}
  const { data } = await sb.rpc('recadastro_dispensar');
  if (r) r.dispensa_disponivel = false;
  if (data?.status === 'ok') toast('Tudo bem. Na próxima entrada, o SOMA pede o recadastro antes de continuar.');
}
async function recBaixar(){
  recFecharPainel();
  try { await carregarModulo('termo'); await termoBaixar({ depois: '#/conta/recadastro' }); }
  catch (e){ toast('Não foi possível gerar o termo: ' + (e.message || e), true); }
}

/* ============================================================
   O PAINEL DO PESSOAL (Administração › Recadastro)
   ============================================================ */
async function painelRecadastro(el){
  el.innerHTML = UI.esqueleto(6);
  const { data, error } = await sb.rpc('recadastro_painel');
  if (error || data?.status !== 'ok'){ el.innerHTML = cadErro('O painel do recadastro não carregou.'); return; }
  const c = data.campanha, ps = data.pessoas || [];
  const feitos = ps.filter(p => p.concluido_em).length;
  const ano = new Date().getFullYear(), sem = new Date().getMonth() < 6 ? 1 : 2;
  const comecar = `<form class="rec-nova" onsubmit="event.preventDefault();recAtivar($('#rec-id').value,$('#rec-tit-in').value,$('#rec-termo').checked?'labbio-2026':'',true)">
      ${UI.campo({ id: 'rec-id', rotulo: 'Código', valor: `${ano}-${sem}`, extra: { required: '' } })}
      ${UI.campo({ id: 'rec-tit-in', rotulo: 'Título', valor: `Recadastro ${ano}/${sem}`, extra: { required: '' } })}
      <label class="n-marca"><input type="checkbox" id="rec-termo"> Incluir o termo de sigilo do LABBIO</label>
      <button class="btn solid" type="submit">Começar o recadastro</button></form>`;
  el.innerHTML = `<section class="n-superficie rec-camp"><div class="n-sup-topo"><h2>${c ? esc(c.titulo) : 'Nenhum recadastro ainda'}</h2>
      ${souAdmin() && c?.ativa ? `<button type="button" class="btn ghost mini" onclick="recAtivar('${esc(c.id)}', '${esc(c.titulo)}', '${esc(c.termo || '')}', false)">Encerrar</button>` : ''}</div>
      ${c ? `<p>${c.ativa ? 'Em andamento' : 'Encerrado'}${c.termo ? ', com o termo de sigilo do LABBIO' : ''}. ${feitos} de ${ps.length} concluíram.</p>
        ${UI.partes([[feitos, 'ok', 'concluíram'], [ps.length - feitos, 'falta', 'faltam']])}` : ''}
      ${souAdmin() && !c?.ativa ? comecar : ''}</section>
    <div class="tabela-rolar"><table class="tabela trabalho"><thead><tr><th>Membro</th><th>Dados conferidos</th><th>Recadastro</th></tr></thead><tbody>
    ${ps.map(p => `<tr><td>${esc(p.nome)}${p.pausado ? ' <span class="n-tag">De férias</span>' : ''}</td>
      <td>${p.confirmado_em ? fmtD(p.confirmado_em) : '<span class="n-ajuda">Nunca</span>'}</td>
      <td>${p.concluido_em ? UI.estado('aprovado', 'Concluído') : c?.ativa ? UI.estado('espera', 'Pendente') : ''}</td></tr>`).join('')}
    </tbody></table></div>`;
}
async function recAtivar(id, titulo, termo, ativa){
  if (ativa && !await NRO.perguntar({ titulo: `Começar "${titulo}"?`, texto: 'Todos os membros ativos recebem o aviso, e o SOMA passa a pedir o recadastro na entrada.', botao: 'Começar' })) return;
  const { data, error } = await sb.rpc('recadastro_campanha_ativar', { p_id: id, p_titulo: titulo, p_termo: termo || null, p_ativa: ativa });
  if (error || data?.status !== 'ok'){ toast('Não foi possível: ' + (error?.message || data?.status), true); return; }
  toast(ativa ? `Recadastro começou. ${data.avisados} membros avisados.` : 'Recadastro encerrado.');
  const el = document.getElementById('sec-recadastro'); if (el) painelRecadastro(el);
}
