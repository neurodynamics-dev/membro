/* ============================================================
   INDICAR CONTATO OU EVENTO · #/servicos/indicar (2.19.2, tela da 3.0)
   Qualquer membro indica; Relações institucionais (NRO_RELAC e
   NRO_COORD_OFFICE) analisa em #/ri/indicacoes e quem indicou é avisado a
   cada passo. Quem indica vê só as próprias indicações.
   O banco é db/2.19.2_ri.sql (ri_indicar, ri_minhas_indicacoes).
   ============================================================ */
const IND = { tipo:'contato' };
/* a recusa chega como 'Analisada': o motivo vai na resposta */
const IND_ST = { nova:['aberto', 'Enviada'], em_analise:['andamento2', 'Em análise'], aceita:['aprovado', 'Aceita'], recusada:['cancelado', 'Analisada'] };
const IND_FUNCOES = [['stakeholder', 'Não sei informar'], ['investidor', 'Investidor'], ['parceiro', 'Parceiro'], ['mentor', 'Mentor'], ['saude', 'Saúde ou clínica'], ['academia', 'Academia'],
  ['governo', 'Governo'], ['empresa', 'Empresa'], ['fomento', 'Fomento e editais'], ['imprensa', 'Imprensa'], ['apoiador', 'Apoiador']];
async function pageIndicar(){
  $('#main').innerHTML = UI.cab({ titulo:'Indicar contato ou evento', voltar:['Solicitações', '#/pedidos'], info:'Pessoa ou organização que interesse à NRO, ou evento em que a equipe deva estar. Só Relações institucionais vê a indicação, e você recebe um aviso a cada decisão.' })
    + `<div class="n-objeto"><div>${UI.secao({ corpoHtml:`<form id="ind-form" class="ri-form" novalidate>
        <div class="fld">${UI.escolhas({ nome:'ind-tipo', rotulo:'O que indicar', valor:IND.tipo, itens:[['contato', 'Contato'], ['evento', 'Evento']] })}</div>
        <div id="ind-campos"></div><p class="n-erro" id="ind-erro" role="alert"></p>
        <div class="n-acoes"><button class="btn solid" id="ind-enviar">Enviar indicação</button></div></form>` })}</div>
      <aside class="n-lateral">${UI.secao({ titulo:'Suas indicações', corpoHtml:`<div id="ind-minhas">${UI.esqueleto(2)}</div>` })}</aside></div>`;
  indCampos();
  $('#ind-form').querySelectorAll('[name="ind-tipo"]').forEach(r => r.addEventListener('change', () => { IND.tipo = r.value; $('#ind-erro').textContent = ''; indCampos(); }));
  $('#ind-form').addEventListener('submit', indEnviar);
  indMinhas();
}
function indCampos(){
  const c = IND.tipo === 'contato', motivo = UI.campo({ id:'ind-pq', rotulo:'Motivo', info:c ? 'Por que o contato interessa à NRO.' : 'Por que a equipe deve ir: quem estará lá e o que apresentar.', linhas:3, extra:{ maxlength:2000 } });
  $('#ind-campos').innerHTML = c ? `<div class="form-grid">
      ${UI.campo({ id:'ind-nome', rotulo:'Nome', extra:{ maxlength:200, autocomplete:'off' } })}
      ${UI.campo({ id:'ind-nat', rotulo:'Natureza', opcoes:[['pessoa', 'Pessoa'], ['organizacao', 'Organização']] })}
      ${UI.campo({ id:'ind-cargo', rotulo:'Cargo ou função', opcional:true, extra:{ maxlength:160 } })}
      ${UI.campo({ id:'ind-org', rotulo:'Organização', opcional:true, extra:{ maxlength:160 } })}
      ${UI.campo({ id:'ind-funcao', rotulo:'Papel possível para a NRO', opcoes:IND_FUNCOES })}
      ${UI.campo({ id:'ind-rel', rotulo:'Sua relação com o contato', opcional:true, exemplo:'Foi meu professor', extra:{ maxlength:200 } })}</div>
    ${motivo}
    ${UI.campo({ id:'ind-contato', rotulo:'Canal de contato', opcional:true, info:'Informe só com a autorização da pessoa.', exemplo:'E-mail, telefone ou LinkedIn', extra:{ maxlength:300 } })}
    <label class="check"><input type="checkbox" id="ind-sabe"><span>A pessoa sabe da indicação e aceita o contato</span></label>`
  : `${UI.campo({ id:'ind-nome', rotulo:'Nome do evento', extra:{ maxlength:200, autocomplete:'off' } })}
    <div class="form-grid">${UI.campo({ id:'ind-data', rotulo:'Data', opcional:true, tipo:'date' })}
      ${UI.campo({ id:'ind-local', rotulo:'Local', opcional:true, exemplo:'Cidade ou online', extra:{ maxlength:200 } })}
      ${UI.campo({ id:'ind-orgz', rotulo:'Organizador', opcional:true, extra:{ maxlength:200 } })}
      ${UI.campo({ id:'ind-link', rotulo:'Página do evento', opcional:true, tipo:'url', exemplo:'https://', extra:{ maxlength:500 } })}</div>
    ${motivo}`;
}
async function indEnviar(e){
  e.preventDefault(); const bt = $('#ind-enviar'); if (bt.getAttribute('aria-busy')) return;
  const v = s => ($('#' + s)?.value || '').trim();
  const dados = IND.tipo === 'contato'
    ? { nome:v('ind-nome'), natureza:v('ind-nat'), cargo:v('ind-cargo'), organizacao:v('ind-org'), funcao:v('ind-funcao'), relacao:v('ind-rel'),
        por_que:v('ind-pq'), contato:v('ind-contato'), sabe:$('#ind-sabe').checked }
    : { nome:v('ind-nome'), data:v('ind-data') || null, local:v('ind-local'), organizador:v('ind-orgz'), link:v('ind-link'), por_que:v('ind-pq') };
  $('#ind-erro').textContent = ''; let ok = true;
  for (const [id, vale, msg] of [['ind-nome', !!dados.nome, 'Informe o nome.'], ...(IND.tipo === 'evento' ? [['ind-link', !dados.link || /^https?:\/\//i.test(dados.link), 'O endereço começa por https://']] : []), ['ind-pq', !!dados.por_que, 'Informe o motivo.']]){
    UI.erroNoCampo(id, vale ? '' : msg, ok); if (!vale) ok = false; }
  if (!ok) return;
  await NRO.ocupado(bt, async () => {
    const { data, error } = await sb.rpc('ri_indicar', { p:{ tipo:IND.tipo, dados } });
    if (error || data?.status !== 'ok'){ $('#ind-erro').textContent = data?.status === 'limite' ? 'Você já tem 10 indicações em análise. Aguarde uma decisão para enviar outra.' : motivoRPC(data, error, 'A indicação não foi enviada. Tente de novo'); return; }
    toast('Indicação enviada.'); indCampos(); indMinhas();
  });
}
async function indMinhas(){
  const { data, error } = await sb.rpc('ri_minhas_indicacoes');
  const el = $('#ind-minhas'); if (!el) return;
  if (error || data?.status !== 'ok'){ el.innerHTML = UI.nota('erro', '<b>Suas indicações não abriram.</b><div class="n-acoes"><button type="button" class="btn ghost mini" onclick="indMinhas()">Tentar de novo</button></div>'); return; }
  el.innerHTML = UI.lista(data.indicacoes.map(i => UI.item({ quebra:true, iconeHtml:UI.quadro(i.tipo === 'contato' ? 'pessoa' : 'evento'), titulo:i.dados?.nome || 'Sem nome', detalhe:i.resposta || UI.quando(i.criado_em), fimHtml:UI.estado(...IND_ST[i.status]) })), '<p class="ri-nada">Nenhuma indicação enviada.</p>');
}
