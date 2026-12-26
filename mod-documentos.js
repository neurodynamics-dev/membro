/* ============================================================
   MÓDULO · DOCUMENTOS — o que o SOMA emite, e os eventos
   Dois serviços que terminam num documento autenticável, desenhado
   no modelo da NRO (doc-nro.js):

   DECLARAÇÃO DE VÍNCULO. Sai na hora, com os dados da ficha, os
   treinamentos concluídos e os eventos aprovados. Não fica guardada:
   cada emissão ganha um código verificador, e o que foi impresso fica
   no banco para a validação (auth.neurodynamics.dev) e para a segunda
   via. O PN é o registro do membro: a do 17 é NRO-DIR-004-17.

   EVENTOS E PARTICIPAÇÕES. O registro da participação da equipe num
   evento (EXT-14): quem foi — membros e externos, estes só com nome e
   e-mail —, onde, quando e quantas horas. Como uma publicação do
   Studio, só vale aprovado, por gente dos grupos escolhidos e nunca
   por quem mandou; aprovado, cada participante ganha a declaração de
   participação (NRO-DIR-006-14) e um e-mail com o link.

   Rotas (nucleo/servicos.js desce este módulo e chama):
     #/servicos/declaracao                 a sua declaração
     #/servicos/declaracao/<registro>      a de outra pessoa (Depto. de Pessoal)
     #/servicos/eventos                    os seus eventos
     #/servicos/eventos/aprovar            os que esperam a sua aprovação
     #/servicos/eventos/todos              todos os aprovados da equipe
     #/servicos/eventos/novo               registrar um
     #/servicos/eventos/EXT-14             um evento
     #/servicos/eventos/EXT-14/editar      editar (quem registrou)
     #/servicos/eventos/config             quem aprova (admin e Depto. de Pessoal)

   Precisa da migração db/v25_documentos_eventos.sql.

   Desenha com a biblioteca (UI e NRO). Depende da casca para: sb, $, esc,
   norm, state, toast, falha, motivoRPC, nomeDe, podeGerir, podeVerFicha,
   registrarBusca, precisaDocNRO, hojeISO, grupoPorId.
   ============================================================ */

const docs = { previa:null, emitidas:null, alvo:null, ev:{ lista:null, erro:null }, evAtual:null, evForm:null, cfg:null };

/* a marca de UI.estado e a palavra */
const EVX_STATUS = { rascunho:['rascunho', 'Rascunho'], aprovacao:['espera', 'Em aprovação'], aprovado:['aprovado', 'Aprovado'], cancelado:['cancelado', 'Cancelado'] };
const EVX_MODALIDADE = { presencial:'Presencial', online:'Online', hibrido:'Híbrido' };
const EVX_PAPEIS = ['Participante', 'Palestrante', 'Apresentador(a) de trabalho', 'Expositor(a)', 'Organização',
  'Mediação', 'Ouvinte', 'Apoio', 'Coautor(a)'];
const DOC_FALTA = {
  cpf:   'A ficha não tem CPF: a declaração sai sem ele.',
  cargo: 'A ficha não tem cargo: a declaração diz só que integra a equipe.',
  desde: 'A ficha não tem a data de ingresso: a declaração sai sem o “desde quando”.'
};
const MOTIVO_DOC = {
  sem_serie: 'A série da declaração não está configurada. Avise o administrador: falta uma atualização do banco (v25).',
  futuro: 'O evento ainda não aconteceu. Salve o rascunho agora e mande para aprovação depois dele.',
  propria: 'Quem mandou para aprovação não aprova o próprio registro.',
  ja_aprovou: 'Você já aprovou esta versão.',
  fora_de_aprovacao: 'O evento não está mais em aprovação.',
  fechado: 'Este registro já está fechado.',
  ja_enviado: 'Já está em aprovação.',
  nao_aprovado: 'O evento não está aprovado.',
  ja_revogado: 'Esta emissão já estava revogada.',
  na_fila: 'O e-mail ainda está na fila: sai no próximo envio, em poucos minutos.'
};
const docMotivo = (data, error, padrao) => error ? motivoRPC(null, error, padrao)
  : MOTIVO_DOC[data?.status] || motivoRPC(data, null, padrao);
const docVezes = (n, um, muitos) => `${n} ${Number(n) === 1 ? um : muitos}`;
/* a tela que não pôde ser lida: função ou tabela que o banco não tem é
   assunto do administrador; o resto se resolve tentando de novo */
function docSemLeitura(erro, titulo, voltar){
  const falta = /PGRST20[25]|42883|42P01/.test(erro?.code || '') || /could not find|does not exist/i.test(erro?.message || '');
  $('#main').innerHTML = UI.cab({ voltar, titulo }) + UI.nota('erro', falta
    ? '<b>Esta parte espera uma atualização do banco.</b> Avise o administrador: falta aplicar db/v25_documentos_eventos.sql.'
    : `<b>Não consegui ler agora.</b> ${esc(erro?.message || '')} Confira a conexão e tente de novo.<div class="n-acoes"><button type="button" class="btn ghost" onclick="location.reload()">Tentar de novo</button></div>`);
}
const docEspera = (titulo, voltar) => { $('#main').innerHTML = UI.cab({ voltar, titulo }) + UI.esqueleto(4); };
const docHost = url => String(url || 'https://auth.neurodynamics.dev').replace(/^https?:\/\//, '').replace(/\/+$/, '');
const DOC_VOLTAR = ['Pedidos', '#/pedidos'], EVX_VOLTAR = ['Eventos e participações', '#/servicos/eventos'];

/* O PDF de uma emissão, desenhado de novo a partir do que foi
   impresso — a primeira via e a segunda saem daqui, iguais. */
async function docBaixarEmissao(e){
  const t = setTimeout(() => toast('Preparando o PDF…'), 350);
  try{
    await precisaDocNRO();
    if (e.tipo === 'aproveitamento') await DocNRO.precisa({ selo:true });
    const doc = e.tipo === 'participacao' ? DocNRO.declaracaoParticipacao(e)
      : e.tipo === 'aproveitamento' ? DocNRO.folhaAprovacaoAacc(e) : DocNRO.declaracaoVinculo(e);
    DocNRO.baixar(doc);
  }catch(err){ falha(err, 'Não foi possível gerar o PDF'); }
  finally{ clearTimeout(t); }
}
async function docSegundaVia(codigo){
  const { data, error } = await sb.rpc('doc_emitido_ler', { p_codigo: codigo });
  if (error || data?.status !== 'ok') return toast(docMotivo(data, error, 'Não foi possível abrir a emissão'), true);
  docBaixarEmissao(data);
}

/* ============================================================
   A DECLARAÇÃO DE VÍNCULO
   ============================================================ */
async function pageDeclaracao(sub2){
  const reg = podeGerir() && /^\d+$/.test(String(sub2 || '')) ? Number(sub2) : state.perfil?.registro, aqui = location.hash;
  docs.alvo = reg;
  if (!reg){
    $('#main').innerHTML = UI.cab({ voltar:DOC_VOLTAR, titulo:'Declaração de vínculo' }) + UI.vazio({ titulo:'A sua conta não está ligada a uma ficha',
      texto:'A declaração sai dos dados da ficha. Peça ao Depto. de Pessoal para ligar a sua conta, em Gestão, Painel, Contas.' });
    return;
  }
  docEspera('Declaração de vínculo', DOC_VOLTAR);
  const [pv, em] = await Promise.all([
    sb.rpc('doc_vinculo_previa', { p_registro: reg }),
    sb.rpc('doc_emitidos_de', { p_registro: reg })
  ]);
  if (location.hash !== aqui) return;
  if (pv.error) return docSemLeitura(pv.error, 'Declaração de vínculo', DOC_VOLTAR);
  if (pv.data?.status !== 'ok'){
    $('#main').innerHTML = UI.cab({ voltar:DOC_VOLTAR, titulo:'Declaração de vínculo' }) + UI.nota('erro', esc(docMotivo(pv.data, null, 'Não foi possível ler a ficha')));
    return;
  }
  docs.previa = pv.data;
  docs.emitidas = Array.isArray(em.data) ? em.data : [];
  dclDesenhar();
}

function dclDesenhar(){
  const p = docs.previa, d = p.dados || {}, nT = (d.treinamentos || []).length, nE = (d.eventos || []).length, faltam = p.faltam || [];
  const vinc = d.vigente === false
    ? (d.desde && d.ate ? `de ${DocNRO_mesAno(d.desde)} a ${DocNRO_mesAno(d.ate)}` : d.ate ? `até ${DocNRO_mesAno(d.ate)}` : 'encerrado')
    : (d.desde ? `desde ${DocNRO_mesAno(d.desde)}` : 'vigente');
  const vias = docs.emitidas.filter(x => x.tipo === 'vinculo'), part = docs.emitidas.filter(x => x.tipo === 'participacao');
  const quem = podeGerir() ? UI.campo({ id:'dcl-quem', rotulo:'Emitir para', valor:docs.alvo, extra:{ onchange:"location.hash = '#/servicos/declaracao/' + this.value" },
    opcoes:[...state.membros].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')).map(m => [m.registro, m.nome + (m.status && m.status !== 'Ativo' ? `, ${m.status}` : '')]) }) : '';
  $('#main').innerHTML = `${UI.cab({ voltar:DOC_VOLTAR, titulo:'Declaração de vínculo', guia:'Sai na hora, em PDF, com um código para conferir. Dispensa assinatura.' })}
    <div class="n-objeto"><div class="dec-col">
      <section class="n-superficie dcl-previa">${quem}
        <div class="n-miolo dcl-mesa" aria-hidden="true"><div class="dcl-folha">
          <div class="dcl-folha-cab"><span class="lg">NeuroDynamics</span>
            <span class="dp"><b>${esc(p.emissor || 'Diretoria')}</b><br>Declaração de vínculo<br>${esc(p.documento || '')}${p.revisao ? ' Rev. ' + esc(p.revisao) : ''}</span></div>
          <p>Declaramos, para os devidos fins, que <b>${esc(String(d.nome || '').toUpperCase())}</b>${d.cpf ? ', CPF nº ' + esc(dclCpfTela(d.cpf)) + ',' : ''}
            ${d.vigente === false ? 'atuou' : 'atua'} ${d.cargo ? 'como ' + esc(String(d.cargo).toUpperCase()) : 'na equipe'} da NeuroDynamics PD&amp;I ${esc(vinc)}.</p>
          <div class="dcl-folha-pe">${UI.ic('codigo', 'p')} código verificador, QR Code, ${esc(docHost(p.url_validacao))}</div>
        </div></div>
        ${faltam.length ? UI.nota('atencao', `${faltam.map(f => esc(DOC_FALTA[f] || f)).join('<br>')}<br>Quem atualiza a ficha é o Depto. de Pessoal.${podeVerFicha() ? ` <a class="ir" href="#/pessoas/${docs.alvo}">Abrir a ficha</a>` : ''}`) : ''}
        <div class="n-acoes"><button type="button" class="btn solid grande" id="dcl-btn" onclick="dclEmitir()">Emitir a declaração</button></div>
      </section>
      ${UI.secao({ titulo:'Declarações emitidas', id:'dcl-vias', corpoHtml:vias.length ? UI.lista(vias.map(dclVia)) : '<p class="n-ajuda">Nenhuma ainda. A que você emitir fica aqui, para baixar de novo.</p>' })}
      ${part.length ? UI.secao({ titulo:'Declarações de participação', id:'dcl-part', corpoHtml:UI.lista(part.map(dclVia)) }) : ''}
    </div>
    <aside class="n-lateral">
      ${UI.secao({ titulo:'O que vai escrito', id:'dcl-dados', corpoHtml:UI.pares([
        ['Documento', `<span class="n-cod">${esc(p.documento || 'sem código')}${p.revisao ? ' Rev. ' + esc(p.revisao) : ''}</span>`], ['Nome', esc(d.nome || '')],
        ['CPF', d.cpf ? `<span class="n-cod">${esc(dclCpfTela(d.cpf))}</span>` : 'Não consta na ficha'], ['Cargo', esc(d.cargo || '')],
        ['Vínculo', esc(vinc.charAt(0).toUpperCase() + vinc.slice(1))],
        ['Segunda folha', `${docVezes(nT, 'treinamento', 'treinamentos')}, ${docVezes(nE, 'evento', 'eventos')}`]]) })}
      ${UI.secao({ titulo:'Como se confere', corpoHtml:`<ul class="dec-fatos">
        <li>${UI.ic('qr', 'p')}<span>O código e o QR Code vão no rodapé de cada folha.</span></li>
        <li>${UI.ic('escudo', 'p')}<span>Quem recebe confere em <b>${esc(docHost(p.url_validacao))}</b>, que mostra o CPF pela metade.</span></li>
        <li>${UI.ic('repetir', 'p')}<span>A segunda via mantém o código. A que foi revogada aparece como revogada.</span></li></ul>` })}
    </aside></div>`;
}
/* o CPF na tela: só os seis do meio, como a validação pública mostra */
const dclCpfTela = c => { const d = String(c || '').replace(/\D/g, '');
  return d.length === 11 ? `•••.${d.slice(3, 6)}.${d.slice(6, 9)}-••` : '•••'; };
const DocNRO_mesAno = iso => { const [a, m] = String(iso || '').split('-').map(Number);
  return a ? `${['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'][m - 1]} de ${a}` : ''; };

/* uma emissão: o código, de quando é, quantas vezes conferiram, e se vale */
const dclVia = x => UI.item({ quebra:true, classe:'dcl-via', dados:{ codigo:x.codigo }, iconeHtml:UI.quadro('certificado'),
  tituloHtml:`<span class="n-cod">${esc(x.codigo)}</span>`,
  detalheHtml:`${esc(x.documento)}${x.revisao ? ' Rev. ' + esc(x.revisao) : ''}${x.evento_codigo ? `, <a href="#/servicos/eventos/${esc(x.evento_codigo)}">${esc(x.evento_codigo)}</a>` : ''}<br>Emitida ${esc(UI.quando(x.emitido_em))}${x.emitido_nome ? ' por ' + esc(x.emitido_nome) : ''}. ${
    x.consultas ? `Conferida ${docVezes(x.consultas, 'vez', 'vezes')}, a última ${esc(UI.quando(x.consultado_em))}.` : 'Ninguém conferiu ainda.'}${x.revogado_em && x.revogado_motivo ? `<br>Motivo: ${esc(x.revogado_motivo)}` : ''}`,
  fimHtml:`${x.revogado_em ? UI.estado('recusado', 'Revogada') : UI.estado('aprovado', 'Válida')}
    <button type="button" class="btn ghost mini" onclick="docSegundaVia('${esc(x.codigo)}')">Baixar</button>
    ${!x.revogado_em && x.tipo === 'vinculo' ? `<button type="button" class="btn mini" onclick="dclRevogar('${esc(x.codigo)}')">Revogar</button>` : ''}` });

function dclEmitir(){
  return NRO.ocupado($('#dcl-btn'), async () => {
    const { data, error } = await sb.rpc('doc_vinculo_emitir', { p_registro: docs.alvo });
    if (error || data?.status !== 'ok') return toast(docMotivo(data, error, 'Não foi possível emitir'), true);
    await docBaixarEmissao(data);
    toast(`Declaração emitida, com o código ${data.codigo}.`);
    const em = await sb.rpc('doc_emitidos_de', { p_registro: docs.alvo });
    docs.emitidas = Array.isArray(em.data) ? em.data : docs.emitidas;
    if ($('#dcl-btn')) dclDesenhar();
  });
}
async function dclRevogar(codigo){
  const r = await NRO.perguntar({ titulo:`Revogar a declaração ${codigo}?`, texto:'Quem conferir o código passa a ver que ela foi revogada, e por quê. Não dá para desfazer.',
    botao:'Revogar', perigo:true, campoTexto:'Motivo', obrigatorio:true });
  if (!r) return;
  const { data, error } = await sb.rpc('doc_emitido_revogar', { p_codigo: codigo, p_motivo: r.texto });
  if (error || data?.status !== 'ok') return toast(docMotivo(data, error, 'Não foi possível revogar'), true);
  toast('Declaração revogada.');
  pageDeclaracao(docs.alvo !== state.perfil?.registro ? docs.alvo : null);
}

/* ============================================================
   OS EVENTOS
   ============================================================ */
async function pageEventosExt(sub2){
  const s = String(sub2 || '');
  const extra = String(location.hash.split('/')[4] || '');
  if (s === 'novo') return evxFormulario(null);
  if (s === 'config') return podeGerir() ? evxConfig() : (location.hash = '#/servicos/eventos');
  if (/^ext-\d+$/i.test(s)) return extra === 'editar' ? evxFormulario(s.toUpperCase()) : evxPagina(s.toUpperCase());
  return evxLista(['aprovar', 'todos'].includes(s) ? s : 'meus');
}
async function evxCarregar(){
  const { data, error } = await sb.rpc('eventos_ext_lista');
  if (error || !Array.isArray(data)){ docs.ev.erro = error || { message:'A lista de eventos não veio.' }; return false; }
  docs.ev.erro = null; docs.ev.lista = data;
  return true;
}
const evxSecoes = atual => UI.secoes([['meus', 'Meus', '#/servicos/eventos'], ['aprovar', 'Para aprovar', '#/servicos/eventos/aprovar', (docs.ev.lista || []).filter(e => e.posso_aprovar).length],
  ['todos', 'Todos da equipe', '#/servicos/eventos/todos'], podeGerir() && ['config', 'Configurações', '#/servicos/eventos/config']], atual, 'Eventos');
const evxEstado = st => UI.estado(...(EVX_STATUS[st] || ['aberto', st]));
const evxPeriodo = e => e.data_fim && e.data_fim !== e.data_inicio ? `${UI.dataCurta(e.data_inicio)} a ${UI.dataCurta(e.data_fim)}` : UI.dataCurta(e.data_inicio);
const evxHoras = h => { const t = Math.round(Number(h || 0) * 60), hh = Math.floor(t / 60), mm = t % 60;
  return mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`; };
const evxOnde = e => e.modalidade === 'online' ? 'Online' : (e.local || 'sem local') + (e.modalidade === 'hibrido' ? ', híbrido' : '');

async function evxLista(filtro){
  const aqui = location.hash; docEspera('Eventos e participações', DOC_VOLTAR);
  const ok = await evxCarregar(); if (location.hash !== aqui) return;
  if (!ok) return docSemLeitura(docs.ev.erro, 'Eventos e participações', DOC_VOLTAR);
  const cfg = await evxCfgCarregar(); if (location.hash !== aqui) return;
  const eu = state.perfil?.registro, l = docs.ev.lista, n = Number(cfg?.aprovacoes_minimas || 2);
  const lista = filtro === 'aprovar' ? l.filter(e => e.posso_aprovar)
    : filtro === 'todos' ? l.filter(e => e.status === 'aprovado')
    : l.filter(e => e.eu_participo || e.criado_por === eu);
  const grupos = (cfg?.grupos_aprovadores || []).map(id => grupoPorId(id)?.nome).filter(Boolean);
  const registrar = '<a class="btn solid" href="#/servicos/eventos/novo">Registrar um evento</a>';
  $('#main').innerHTML = `${UI.cab({ voltar:DOC_VOLTAR, titulo:'Eventos e participações', acoes:[registrar],
      guia:`${n === 1 ? 'Uma pessoa' : `${n} pessoas`} ${grupos.length ? 'de ' + grupos.join(' ou de ') : 'da administração'} ${n === 1 ? 'aprova' : 'aprovam'} cada registro. Aprovado, cada participante recebe a declaração por e-mail.` })}
    ${evxSecoes(filtro)}
    ${lista.length ? `<section class="n-superficie evx-lista">${UI.lista(lista.map(evxLinha))}</section>`
      : UI.vazio(filtro === 'aprovar' ? { titulo:'Nada para aprovar', texto:'Quando um registro precisar de você, ele aparece aqui e na sua Caixa.' }
        : filtro === 'todos' ? { titulo:'Nenhum evento aprovado', texto:'Os registros da equipe aparecem aqui depois de aprovados.' }
        : { titulo:'Nenhum evento seu', texto:'Foi a um congresso, feira ou curso pela equipe? Registre para receber a declaração de participação.', acaoHtml:'<a class="btn ghost" href="#/servicos/eventos/novo">Registrar um evento</a>' })}`;
}
/* o dia em que foi, no lugar do ícone */
const evxDia = v => { const d = UI.data(v); return `<span class="evx-data" aria-hidden="true"><b>${d ? d.getDate() : '?'}</b>${d ? esc(d.toLocaleDateString('pt-BR', { month:'short' }).replace('.', '')) : ''}</span>`; };
const evxLinha = e => UI.item({ href:'#/servicos/eventos/' + e.codigo, quebra:true, classe:'evx-linha', iconeHtml:evxDia(e.data_inicio), titulo:e.nome,
  detalheHtml:`${esc(e.codigo)}, ${esc(evxPeriodo(e))}, ${esc(evxOnde(e))}, ${evxHoras(e.horas)}<br>${(e.nomes || []).map(esc).join(', ')}${e.participantes > (e.nomes || []).length ? ` e mais ${e.participantes - (e.nomes || []).length}` : ''}`,
  fimHtml:`${e.status === 'aprovacao' ? `<span>${e.aprovacoes} de ${docVezes(e.aprovacoes_minimas, 'aprovação', 'aprovações')}</span>` : e.minha_declaracao ? `<span class="n-cod">${esc(e.minha_declaracao)}</span>` : ''}${e.posso_aprovar ? UI.estado('espera', 'Espera você') : evxEstado(e.status)}` });

/* ---------------- a página de um evento ---------------- */
async function evxPagina(codigo){
  const aqui = location.hash; docEspera(codigo, EVX_VOLTAR);
  const { data, error } = await sb.rpc('evento_ext_ler', { p_codigo: codigo });
  if (location.hash !== aqui) return;
  if (error) return docSemLeitura(error, 'Eventos e participações', EVX_VOLTAR);
  if (data?.status !== 'ok'){
    $('#main').innerHTML = UI.cab({ voltar:EVX_VOLTAR, titulo:codigo }) + UI.vazio({ titulo:`Nenhum evento ${codigo} para você`,
      texto:'O código pode estar errado, ou o registro é um rascunho de outra pessoa.', acaoHtml:'<a class="btn ghost" href="#/servicos/eventos">Ver os eventos</a>' });
    return;
  }
  docs.evAtual = data;
  evxDesenharPagina();
}
const EVX_ACAO = { criou:'registrou', editou:'editou', enviou:'mandou para aprovação', aprovou:'aprovou', devolveu:'devolveu',
  emitiu:'emitiu as declarações', reabriu:'reabriu para correção', cancelou:'cancelou', reenviou:'mandou o e-mail de novo' };
/* o detalhe vem "Versão 1 · 2 de 2 — parecer": o começo segue a frase, o
   parecer é a fala da pessoa */
const evxHistoria = h => { const [curto, ...fala] = String(h.detalhe || '').split(/\s+—\s+/), c = curto.replace(/\s*·\s*/g, ', ');
  return { autor:evxPessoa(h.nome || 'SOMA', h.registro), textoHtml:`<b>${esc(h.nome || 'O SOMA')}</b> ${esc(EVX_ACAO[h.acao] || h.acao)}${/^versão|^\d/i.test(c) ? `, ${esc(c.charAt(0).toLowerCase() + c.slice(1))}` : ''}`, quando:h.criado_em, fala:/^versão|^\d/i.test(c) ? fala.join(', ') : h.detalhe }; };
const evxPessoa = (nome, registro) => state.membros.find(m => registro != null ? m.registro === registro : m.nome === nome) || { nome };
/* de onde veio e o que falta: registro, aprovação, declarações */
function evxCaminho(d){
  const e = d.evento, st = e.status, parou = st === 'cancelado';
  return UI.caminho([
    { nome:'Registro', situacao:st === 'rascunho' ? 'agora' : 'feito', pessoa:evxPessoa(e.criado_nome, e.criado_por), texto:UI.quando(e.criado_em) },
    { nome:'Aprovação', situacao:parou ? 'parou' : st === 'aprovado' ? 'feito' : st === 'aprovacao' ? 'agora' : 'falta',
      texto:parou ? 'Cancelado' : st === 'aprovado' ? UI.quando(e.aprovado_em) : st === 'aprovacao' ? `${d.aprovacoes_validas} de ${docVezes(d.aprovacoes_minimas, 'aprovação', 'aprovações')}` : `Precisa de ${d.aprovacoes_minimas}` },
    { nome:'Declarações', situacao:st === 'aprovado' ? 'feito' : 'falta', texto:st === 'aprovado' ? 'Enviadas por e-mail' : parou ? 'Não chegou aqui' : 'Uma para cada participante' }
  ], 'Etapas do registro');
}
function evxDesenharPagina(){
  const d = docs.evAtual, e = d.evento, pode = d.pode || {}, gente = d.participantes || [];
  const meu = gente.find(p => p.registro === state.perfil?.registro), minha = e.status === 'aprovado' && meu?.declaracao;
  const volta = e.status === 'rascunho' && e.motivo ? (d.historico || []).filter(h => ['devolveu','reabriu'].includes(h.acao)).slice(-1)[0] : null;
  const aprov = (d.aprovacoes || []).filter(a => a.versao === e.versao && a.decisao === 'aprovada'), falta = d.aprovacoes_minimas - d.aprovacoes_validas;
  const [titulo, texto] = minha ? ['A sua declaração de participação', `Código <span class="n-cod">${esc(meu.declaracao)}</span>, ${evxHoras(meu.horas || e.horas)}. Também foi para o seu e-mail.`]
    : pode.aprovar ? ['Espera a sua decisão', falta <= 1 ? 'A sua é a aprovação que falta.' : `Faltam ${falta} aprovações.`]
    : { rascunho:['Rascunho', pode.enviar ? 'Falta mandar para aprovação.' : 'Ainda não foi para aprovação.'], aprovacao:['Em aprovação', falta === 1 ? 'Falta uma aprovação.' : `Faltam ${falta} aprovações.`],
        aprovado:['Aprovado', `Cada participante recebeu a declaração por e-mail.`], cancelado:['Cancelado', esc(e.motivo || '')] }[e.status] || [e.status, ''];
  const gente1 = p => UI.item({ quebra:true, classe:'evx-gente', iconeHtml:UI.retrato(evxPessoa(p.nome, p.registro)), titulo:p.nome,
    detalheHtml:`${esc(p.papel || 'Participante')}, ${evxHoras(p.horas || e.horas)}${p.registro == null ? ', de fora da equipe' : ''}${pode.emails && p.email ? `<br>${esc(p.email)}` : ''}`,
    fimHtml:e.status === 'aprovado' && pode.declaracoes && p.declaracao ? `<span class="n-cod">${esc(p.declaracao)}</span>
      ${p.envio_erro ? `<span title="${esc(p.envio_erro)}">${UI.estado('recusado', 'E-mail não saiu')}</span>` : p.enviado_em ? '<span>E-mail enviado</span>' : '<span>E-mail na fila</span>'}
      <span class="evx-bts"><button type="button" class="n-bic" data-dica="Baixar" aria-label="Baixar a declaração de ${esc(p.nome)}" onclick="docSegundaVia('${esc(p.declaracao)}')">${UI.ic('baixar')}</button>
      <button type="button" class="n-bic" data-dica="Mandar o e-mail de novo" aria-label="Mandar o e-mail de ${esc(p.nome)} de novo" onclick="evxReenviar('${esc(p.id)}')">${UI.ic('email')}</button></span>` : '' });
  $('#main').innerHTML = `${UI.cab({ voltar:EVX_VOLTAR, titulo:e.nome, meta:['Evento registrado', `<span class="n-cod">${esc(e.codigo)}</span>`, e.versao > 1 ? `versão ${e.versao}` : ''].filter(Boolean),
      acoes:[pode.editar ? `<a class="btn ghost" href="#/servicos/eventos/${esc(e.codigo)}/editar">Editar</a>` : '', pode.enviar ? '<button type="button" class="btn solid" id="evx-envia" onclick="evxEnviar()">Enviar para aprovação</button>' : ''].filter(Boolean) })}
    <div class="n-objeto"><div class="dec-col">
      <section class="n-superficie dec-agora evx-agora ${e.status === 'cancelado' ? '' : 'luz'}"><div class="dec-agora-tx"><div><h2>${esc(titulo)}</h2>${texto ? `<p>${texto}</p>` : ''}</div>
        ${minha ? `<div class="n-acoes"><button type="button" class="btn solid" onclick="docSegundaVia('${esc(meu.declaracao)}')">Baixar</button></div>` : ''}</div>${evxCaminho(d)}</section>
      ${volta ? UI.nota('atencao', `<b>${volta.acao === 'reabriu' ? 'Reaberto' : 'Devolvido'} por ${esc(volta.nome || 'quem aprova')}</b><br>${esc(e.motivo)}${volta.acao === 'reabriu' ? '<br>As declarações anteriores foram revogadas.' : ''}`) : ''}
      ${UI.secao({ titulo:'O evento', id:'evx-dados', corpoHtml:UI.pares([['Quando', esc(evxPeriodo(e)) + (e.hora_inicio ? `, ${esc(e.hora_inicio)}${e.hora_fim ? ' às ' + esc(e.hora_fim) : ''}` : '')],
        ['Onde', esc(evxOnde(e))], ['Horas dedicadas', `${evxHoras(e.horas)} por participante`], ['Modalidade', esc(EVX_MODALIDADE[e.modalidade] || e.modalidade)], ['Como participamos', esc(e.descricao || '')]]) })}
      ${UI.secao({ titulo:`${docVezes(gente.length, 'participante', 'participantes')}`, id:'evx-gente', corpoHtml:UI.lista(gente.map(gente1)) })}
      ${pode.aprovar ? `<div class="n-decisao" id="evx-decidir"><p>${falta <= 1 ? 'Com a sua, o registro fecha e as declarações saem.' : 'A sua conta como uma delas.'}</p><div class="n-acoes dir"><button type="button" class="btn ghost" onclick="evxDecidir('devolver')">Devolver</button><button type="button" class="btn confirma" onclick="evxDecidir('aprovar')">Aprovar</button></div></div>` : ''}
    </div>
    <aside class="n-lateral">
      ${aprov.length ? UI.secao({ titulo:'Quem aprovou', id:'evx-quem', corpoHtml:UI.lista(aprov.map(a => UI.item({ iconeHtml:UI.retrato(evxPessoa(a.nome, a.registro)), titulo:a.nome || 'Alguém da equipe', detalheHtml:`${esc(UI.quando(a.criado_em))}${a.parecer ? `<br>${esc(a.parecer)}` : ''}`, quebra:true }))) }) : ''}
      ${UI.secao({ titulo:'O que aconteceu', id:'evx-hist', corpoHtml:UI.tempo((d.historico || []).map(evxHistoria)) })}
      ${pode.reabrir || pode.cancelar ? `<div class="n-acoes">${pode.reabrir ? '<button type="button" class="btn ghost" onclick="evxMotivo(\'reabrir\')">Reabrir para correção</button>' : ''}${pode.cancelar ? '<button type="button" class="btn perigo" onclick="evxMotivo(\'cancelar\')">Cancelar o registro</button>' : ''}</div>` : ''}
    </aside></div>`;
}

async function evxEnviar(){
  const e = docs.evAtual?.evento; if (!e) return;
  if (!await NRO.perguntar({ titulo:`Enviar ${e.codigo} para aprovação?`, texto:'Depois de aprovado, o registro fecha e cada participante recebe a declaração.', botao:'Enviar' })) return;
  await NRO.ocupado($('#evx-envia'), async () => {
    const { data, error } = await sb.rpc('evento_ext_enviar', { p_id: e.id });
    if (error || data?.status !== 'ok') return toast(docMotivo(data, error, 'Não foi possível enviar'), true);
    toast(data.aprovadores ? `Enviado. ${data.aprovadores === 1 ? 'Uma pessoa foi avisada' : `${data.aprovadores} pessoas foram avisadas`}.`
      : 'Enviado, mas ninguém pode aprovar: o grupo está vazio. Avise o Depto. de Pessoal.', !data.aprovadores);
    evxPagina(e.codigo);
  });
}
async function evxDecidir(dec){
  const { evento:e, participantes, aprovacoes_minimas, aprovacoes_validas } = docs.evAtual, faltam = aprovacoes_minimas - aprovacoes_validas, n = (participantes || []).length;
  const r = await NRO.perguntar(dec === 'aprovar'
    ? { titulo:`Aprovar ${e.codigo}?`, texto:faltam <= 1 ? `A sua é a última aprovação que falta: o registro fecha e ${n === 1 ? 'o participante recebe a declaração' : `os ${n} participantes recebem a declaração`} por e-mail.`
        : `Faltam ${faltam} aprovações; a sua conta como uma delas.`, botao:'Aprovar', confirma:true, campoTexto:'Parecer' }
    : { titulo:`Devolver ${e.codigo}?`, texto:'O registro volta para quem mandou, com o seu parecer.', botao:'Devolver', campoTexto:'O que precisa mudar', obrigatorio:true });
  if (!r) return;
  const { data, error } = await sb.rpc('evento_ext_decidir', { p: { id: e.id, decisao: dec, parecer: r.texto || '' } });
  if (error || data?.status !== 'ok') return toast(docMotivo(data, error, 'Não foi possível registrar a decisão'), true);
  toast(data.situacao === 'aprovado' ? `Aprovado. ${data.declaracoes === 1 ? 'Saiu uma declaração' : `Saíram ${data.declaracoes} declarações`} de participação.`
    : data.situacao === 'aprovacao' ? `Aprovação registrada. ${data.faltam === 1 ? 'Falta uma.' : `Faltam ${data.faltam}.`}`
    : 'Devolvido para quem mandou.');
  evxPagina(e.codigo);
}
async function evxMotivo(acao){
  const e = docs.evAtual.evento, reabrir = acao === 'reabrir';
  const r = await NRO.perguntar({ titulo:`${reabrir ? 'Reabrir' : 'Cancelar'} ${e.codigo}?`, texto:reabrir ? 'As declarações emitidas são revogadas e o registro volta a rascunho. Uma nova aprovação emite declarações novas.' : 'O registro é encerrado. Não dá para desfazer.',
    botao:reabrir ? 'Reabrir e revogar' : 'Cancelar o registro', cancelar:'Voltar', perigo:true, campoTexto:'Motivo', obrigatorio:true });
  if (!r) return;
  const { data, error } = await sb.rpc(reabrir ? 'evento_ext_reabrir' : 'evento_ext_cancelar', { p_id: e.id, p_motivo: r.texto });
  if (error || data?.status !== 'ok') return toast(docMotivo(data, error, reabrir ? 'Não foi possível reabrir' : 'Não foi possível cancelar'), true);
  toast(reabrir ? `Reaberto: ${docVezes(data.revogadas, 'declaração revogada', 'declarações revogadas')}.` : 'Registro cancelado.');
  evxPagina(e.codigo);
}
async function evxReenviar(id){
  const { data, error } = await sb.rpc('evento_ext_reenviar', { p_participante: id });
  if (error || data?.status !== 'ok') return toast(docMotivo(data, error, 'Não foi possível mandar de novo'), !!error || data?.status !== 'na_fila');
  toast('O e-mail entra na fila de novo e sai em poucos minutos.');
}

/* ---------------- registrar e editar ---------------- */
async function evxFormulario(codigo){
  const aqui = location.hash;
  let base = { nome:'', descricao:'', modalidade:'presencial', local:'', data_inicio:'', data_fim:'', hora_inicio:'', hora_fim:'', horas:'',
               participantes: state.perfil?.registro ? [{ registro: state.perfil.registro, nome: nomeDe(state.perfil.registro), papel:'', horas:'' }] : [] };
  if (codigo){
    docEspera(`Editar ${codigo}`, [codigo, '#/servicos/eventos/' + codigo]);
    const { data, error } = await sb.rpc('evento_ext_ler', { p_codigo: codigo });
    if (location.hash !== aqui) return;
    if (error || data?.status !== 'ok' || !data.pode?.editar){
      toast(error ? docMotivo(null, error, 'Não foi possível abrir') : 'Este registro não está aberto para edição.', true);
      location.hash = '#/servicos/eventos/' + codigo; return;
    }
    const e = data.evento;
    base = { id:e.id, codigo:e.codigo, status:e.status, versao:e.versao, nome:e.nome, descricao:e.descricao || '', modalidade:e.modalidade,
      local:e.local || '', data_inicio:e.data_inicio || '', data_fim:e.data_fim || '', hora_inicio:e.hora_inicio || '', hora_fim:e.hora_fim || '',
      horas: String(Number(e.horas)), participantes:(data.participantes || []).map(p => ({ registro:p.registro, nome:p.nome, email:p.email || '',
        papel:p.papel || '', horas: p.horas != null ? String(Number(p.horas)) : '' })) };
  }
  const f = docs.evForm = base, volta = '#/servicos/eventos' + (f.codigo ? '/' + f.codigo : ''), emAp = f.status === 'aprovacao';
  $('#main').innerHTML = `${UI.cab({ voltar:f.codigo ? [f.codigo, volta] : EVX_VOLTAR, titulo:f.codigo ? `Editar ${f.codigo}` : 'Registrar um evento',
      guia:emAp ? `Está em aprovação. Salvar cria a versão ${f.versao + 1}, e as aprovações recomeçam.` : 'O que foi, onde, quando, quantas horas e quem foi.' })}
    <div class="n-objeto"><div class="dec-col">
      ${UI.secao({ titulo:'O evento', corpoHtml:`
        ${UI.campo({ id:'ef-nome', rotulo:'Nome do evento', valor:f.nome, exemplo:'CBEB 2026, Congresso Brasileiro de Engenharia Biomédica', extra:{ maxlength:200 } })}
        ${UI.campo({ id:'ef-desc', rotulo:'Como a equipe participou', opcional:true, valor:f.descricao, linhas:3, ajuda:'Sai escrito na declaração.', exemplo:'Apresentação do pôster do projeto Nebula no estande da UFMG.', extra:{ maxlength:2000 } })}
        <fieldset class="fld evx-mod" id="ef-mod"><legend class="n-rot">Modalidade</legend>${UI.escolhas({ nome:'ef-mod', valor:f.modalidade, itens:Object.entries(EVX_MODALIDADE), aoMudar:'evxModalidade(this.value)' })}</fieldset>
        <div id="ef-local-w"${f.modalidade === 'online' ? ' hidden' : ''}>${UI.campo({ id:'ef-local', rotulo:'Local', valor:f.local, exemplo:'Centro de Convenções de Vitória (ES)', extra:{ maxlength:200 } })}</div>
        <div class="dupla">${UI.campo({ id:'ef-ini', rotulo:'Data', tipo:'date', valor:f.data_inicio })}${UI.campo({ id:'ef-fim', rotulo:'Último dia', opcional:true, tipo:'date', valor:f.data_fim, ajuda:'Se durou mais de um dia.' })}
          ${UI.campo({ id:'ef-hi', rotulo:'Começo', opcional:true, tipo:'time', valor:f.hora_inicio })}${UI.campo({ id:'ef-hf', rotulo:'Fim', opcional:true, tipo:'time', valor:f.hora_fim })}
          ${UI.campo({ id:'ef-horas', rotulo:'Horas dedicadas', tipo:'number', valor:f.horas, exemplo:'8', ajuda:'Por participante. Quem ficou mais ou menos tem as suas, na lista.', extra:{ min:0.5, max:9999, step:0.5 } })}</div>` })}
      ${UI.secao({ titulo:'Quem participou', corpoHtml:`<div id="ef-parts"></div>
        <div class="evx-add">${UI.campo({ id:'ef-membro', rotulo:'Acrescentar alguém da equipe', exemplo:'Comece a digitar o nome', extra:{ list:'ef-membros', onkeydown:"if(event.key==='Enter'){event.preventDefault();evxAddMembro()}" } })}
          <button type="button" class="btn ghost" id="ef-add" onclick="evxAddMembro()">Acrescentar</button></div>
        <button type="button" class="btn ghost" id="ef-ext" onclick="evxAddExterno()">${UI.ic('mais', 'p')}Alguém de fora da equipe</button>
        <datalist id="ef-membros">${state.membros.filter(m => m.status !== 'Desligado' && m.status !== 'Egresso').map(m => `<option value="${esc(m.nome)}">`).join('')}</datalist>
        <datalist id="ef-papeis">${EVX_PAPEIS.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` })}
      <div class="n-superficie evx-fim"><p class="n-erro" id="ef-erro" role="alert"></p><div class="n-acoes">
        ${emAp ? `<button type="button" class="btn solid" id="ef-enviar" onclick="evxSalvar(false)">Salvar a versão ${f.versao + 1}</button>`
          : '<button type="button" class="btn solid" id="ef-enviar" onclick="evxSalvar(true)">Salvar e enviar para aprovação</button><button type="button" class="btn ghost" id="ef-salvar" onclick="evxSalvar(false)">Salvar rascunho</button>'}
        <a class="btn" href="${esc(volta)}">Cancelar</a></div></div>
    </div>
    <aside class="n-lateral">${UI.secao({ titulo:'Depois de enviar', corpoHtml:UI.caminho([{ nome:'Registro', situacao:'agora', texto:'O que você escreve agora' }, { nome:'Aprovação', situacao:'falta', texto:'Quem aprova confere com a programação' },
      { nome:'Declarações', situacao:'falta', texto:'Cada participante recebe a sua por e-mail' }], 'O que acontece depois', { dePe:true }) })}</aside></div>`;
  evxDesenharParticipantes();
}
function evxModalidade(k){
  evxLerCampos(); docs.evForm.modalidade = k;
  const w = $('#ef-local-w'); if (w) w.hidden = k === 'online';
}
function evxLerCampos(){
  const f = docs.evForm; if (!f) return;
  const v = id => $(id)?.value ?? '';
  Object.assign(f, { nome:v('#ef-nome').trim(), descricao:v('#ef-desc').trim(), local:v('#ef-local').trim(), data_inicio:v('#ef-ini'),
    data_fim:v('#ef-fim'), hora_inicio:v('#ef-hi'), hora_fim:v('#ef-hf'), horas:v('#ef-horas') });
  document.querySelectorAll('#ef-parts .evx-part').forEach((l, i) => {
    const p = f.participantes[i]; if (!p) return;
    p.papel = l.querySelector('.ep-papel')?.value.trim() || '';
    p.horas = l.querySelector('.ep-horas')?.value || '';
    if (p.registro == null){ p.nome = l.querySelector('.ep-nome')?.value.trim() || ''; p.email = l.querySelector('.ep-email')?.value.trim() || ''; }
  });
}
function evxDesenharParticipantes(){
  const f = docs.evForm, el = $('#ef-parts'); if (!el) return;
  el.innerHTML = f.participantes.length ? f.participantes.map((p, i) => { const q = esc(p.nome || `participante ${i + 1}`); return `<div class="evx-part" data-i="${i}">
      ${p.registro != null ? `<span class="ep-quem">${UI.pessoa(evxPessoa(p.nome, p.registro), false, 'p')}</span>`
        : `<span class="ep-quem ext"><input class="ep-nome" aria-label="Nome de quem é de fora da equipe" placeholder="Nome completo" value="${esc(p.nome || '')}">
          <input class="ep-email" type="email" aria-label="E-mail de quem é de fora da equipe" placeholder="E-mail" value="${esc(p.email || '')}"></span>`}
      <input class="ep-papel" list="ef-papeis" aria-label="Função de ${q}" placeholder="Participante" value="${esc(p.papel || '')}">
      <input class="ep-horas" type="number" min="0.5" step="0.5" aria-label="Horas de ${q}" placeholder="Horas" value="${esc(p.horas || '')}">
      <button type="button" class="n-bic" aria-label="Tirar ${q} da lista" onclick="evxTirar(${i})">${UI.ic('fechar')}</button>
    </div>`; }).join('')
    : '<p class="n-ajuda">Ninguém na lista. Quem é de fora da equipe precisa de nome e e-mail.</p>';
}
function evxAddMembro(){
  evxLerCampos();
  const nome = $('#ef-membro')?.value.trim();
  const m = state.membros.find(x => norm(x.nome) === norm(nome)) || state.membros.find(x => norm(x.nome).startsWith(norm(nome)) && nome.length > 2);
  if (!m) return UI.erroNoCampo('ef-membro', 'Escolha um nome da lista.');
  if (docs.evForm.participantes.some(p => p.registro === m.registro)) return UI.erroNoCampo('ef-membro', `${m.nome} já está na lista.`);
  docs.evForm.participantes.push({ registro:m.registro, nome:m.nome, papel:'', horas:'' });
  $('#ef-membro').value = ''; UI.erroNoCampo('ef-membro', '');
  evxDesenharParticipantes();
}
function evxAddExterno(){
  evxLerCampos();
  docs.evForm.participantes.push({ registro:null, nome:'', email:'', papel:'', horas:'' });
  evxDesenharParticipantes();
  const ns = document.querySelectorAll('#ef-parts .ep-nome'); ns[ns.length - 1]?.focus();
}
function evxTirar(i){ evxLerCampos(); docs.evForm.participantes.splice(i, 1); evxDesenharParticipantes(); }

/* o que o banco devolve em "campo": onde está na tela e o que dizer */
const EVX_CAMPO = {
  nome:['ef-nome', 'Escreva o nome do evento, com ao menos três letras.'], data_inicio:['ef-ini', 'Escolha a data do evento.'], data_fim:['ef-fim', 'O fim não pode vir antes do começo.'],
  hora_fim:['ef-hf', 'O fim precisa ser depois do começo.'], horas:['ef-horas', 'Escreva as horas dedicadas.'], local:['ef-local', 'Escreva o local, ou marque online.'],
  modalidade:['ef-erro', 'Escolha a modalidade.'], participantes:['ef-erro', 'Acrescente ao menos um participante.'], descricao:['ef-desc', 'O texto passou de 2.000 caracteres.']
};
const EVX_PART = { nome:'falta o nome', email:'o e-mail não parece um e-mail', repetido:'aparece duas vezes', horas:'as horas não valem',
  membro:'não está no quadro', papel:'a função passou de 80 caracteres' };
async function evxSalvar(enviar){
  evxLerCampos();
  const f = docs.evForm, err = $('#ef-erro'); err.textContent = '';
  Object.values(EVX_CAMPO).forEach(([id]) => id !== 'ef-erro' && UI.erroNoCampo(id, ''));
  const p = { id:f.id || null, nome:f.nome, descricao:f.descricao, modalidade:f.modalidade, local:f.modalidade === 'online' ? '' : f.local,
    data_inicio:f.data_inicio, data_fim:f.data_fim, hora_inicio:f.hora_inicio, hora_fim:f.hora_fim, horas:f.horas,
    participantes: f.participantes.map(x => x.registro != null
      ? { registro:x.registro, papel:x.papel, horas:x.horas }
      : { nome:x.nome, email:x.email, papel:x.papel, horas:x.horas }) };
  if (enviar && f.data_inicio && (f.data_fim || f.data_inicio) > hojeISO()) return UI.erroNoCampo(f.data_fim ? 'ef-fim' : 'ef-ini', MOTIVO_DOC.futuro);
  await NRO.ocupado($(enviar || f.status === 'aprovacao' ? '#ef-enviar' : '#ef-salvar'), async () => {
    const { data, error } = await sb.rpc('evento_ext_salvar', { p });
    if (error) return err.textContent = docMotivo(null, error, 'Não foi possível salvar');
    if (data?.status === 'invalido'){
      const [id, diz] = EVX_CAMPO[data.campo] || ['ef-erro', 'Confira os campos.'];
      if (data.campo === 'participantes' && data.linha) return err.textContent = `Participante ${data.linha}${f.participantes[data.linha - 1]?.nome ? ' (' + f.participantes[data.linha - 1].nome + ')' : ''}: ${EVX_PART[data.motivo] || 'confira'}.`;
      return id === 'ef-erro' ? err.textContent = diz : UI.erroNoCampo(id, diz);
    }
    if (data?.status !== 'ok') return err.textContent = docMotivo(data, null, 'Não foi possível salvar');
    if (enviar){
      const r = await sb.rpc('evento_ext_enviar', { p_id: data.id });
      if (r.error || r.data?.status !== 'ok') toast(`Salvo como ${data.codigo}, mas não foi para aprovação: ${docMotivo(r.data, r.error, 'erro')}`, true);
      else toast(`${data.codigo} registrado e enviado para aprovação.`);
    } else toast(f.id ? 'Alterações salvas.' : `${data.codigo} registrado como rascunho.`);
    location.hash = '#/servicos/eventos/' + data.codigo;
  });
}

/* ---------------- configurações ---------------- */
async function evxCfgCarregar(){
  const [a, b] = await Promise.all([
    sb.from('eventos_ext_config').select('*').maybeSingle(),
    sb.from('doc_emissao_config').select('*').maybeSingle()
  ]);
  docs.cfg = { ...(a.data || {}), doc: b.data || null };
  return docs.cfg;
}
async function evxConfig(){
  const aqui = location.hash; docEspera('Eventos e participações', DOC_VOLTAR);
  await evxCarregar();
  const c = await evxCfgCarregar(); if (location.hash !== aqui) return;
  const gs = (state.grupos || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), d = c.doc || {};
  $('#main').innerHTML = `${UI.cab({ voltar:DOC_VOLTAR, titulo:'Eventos e participações', guia:'Quem aprova os registros e o que toda declaração repete.' })}
    ${evxSecoes('config')}
    <div class="dec-col evx-cfg">
      ${UI.secao({ titulo:'Quem aprova os eventos', id:'evx-cfg-quem', corpoHtml:`<div class="fld"><p class="n-rot">Grupos</p>${UI.escolhas({ nome:'evc-g', varias:true, rotulo:'Grupos que aprovam', valor:c.grupos_aprovadores || [], itens:gs.map(g => [g.id, g.nome]) })}
          <p class="n-ajuda">Vale para quem está no grupo e nos grupos abaixo dele, menos quem mandou o registro. Sem grupo, aprova o administrador.</p></div>
        ${UI.campo({ id:'evc-min', rotulo:'Aprovações necessárias', valor:c.aprovacoes_minimas || 2, opcoes:[1, 2, 3] })}
        <div class="n-acoes"><button type="button" class="btn solid" onclick="evxCfgSalvar(this)">Salvar</button></div>` })}
      ${UI.secao({ titulo:'O que as declarações repetem', id:'evx-cfg-doc', corpoHtml:d.id ? `${UI.campo({ id:'dcc-cidade', rotulo:'Cidade da data', valor:d.cidade })}
        ${UI.campo({ id:'dcc-inst', rotulo:'O parágrafo que apresenta a NeuroDynamics', linhas:5, valor:d.texto_instituicao, ajuda:'Vale para as próximas emissões. As que já saíram guardam o texto da época.' })}
        ${UI.campo({ id:'dcc-url', rotulo:'Onde se confere a autenticidade', valor:d.url_validacao })}
        <div class="n-acoes"><button type="button" class="btn solid" onclick="dccSalvar(this)">Salvar</button></div>` : UI.nota('atencao', 'Esta parte espera uma atualização do banco. Avise o administrador.') })}
    </div>`;
}
const evxCfgSalvar = bt => NRO.ocupado(bt, async () => {
  const grupos = [...document.querySelectorAll('input[name="evc-g"]:checked')].map(x => Number(x.value));
  const { error } = await sb.from('eventos_ext_config').update({ grupos_aprovadores: grupos, aprovacoes_minimas: Number($('#evc-min').value) }).eq('id', true);
  if (error) return falha(error, 'Não foi possível salvar');
  toast('Quem aprova os eventos foi atualizado.');
});
const dccSalvar = bt => NRO.ocupado(bt, async () => {
  const url = $('#dcc-url').value.trim();
  if (!UI.erroNoCampo('dcc-url', /^https:\/\/[^\s/]+/.test(url) ? '' : 'O endereço precisa começar com https://')) return;
  const { error } = await sb.from('doc_emissao_config').update({ cidade: $('#dcc-cidade').value.trim() || 'Belo Horizonte',
    texto_instituicao: $('#dcc-inst').value.trim(), url_validacao: url }).eq('id', true);
  if (error) return falha(error, 'Não foi possível salvar');
  toast('Salvo. As próximas declarações saem assim.');
});

/* ---------------- a busca ---------------- */
registrarBusca({
  fonte: 'eventos_ext',
  rotulo: 'Eventos registrados',
  buscar: termo => {
    const t = norm(termo);
    return (docs.ev.lista || []).filter(e => norm(e.codigo).includes(t) || norm(e.nome).includes(t)).slice(0, 8)
      .map(e => ({ ic:'evento', titulo: `${e.codigo} ${e.nome}`, sub: `${(EVX_STATUS[e.status] || [])[1] || e.status}, ${evxPeriodo(e)}`,
                   href: '#/servicos/eventos/' + e.codigo, peso: norm(e.codigo) === t ? 10 : 4 }));
  }
});
