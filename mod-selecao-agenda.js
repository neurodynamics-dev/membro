/* ============================================================
   SELEÇÃO: A AGENDA · #/selecao/agenda
   Os horários que o candidato escolhe no site. A dinâmica em grupo é
   presencial, com local. A entrevista é online (v31): no lugar do local
   vai o link da chamada, e quem abre os horários fica registrado como
   responsável. É ele quem recebe, na véspera, o resumo das entrevistas
   do dia seguinte. Reservar, reagendar, trocar o link e excluir o
   horário mandam e-mail ao candidato (ps_envios, que a Edge Function
   notificar-email envia).

   Desce com a seção Agenda (PS_PARTES, em mod-selecao.js) e usa de lá:
   PS, psCand, psHm, psHoras, psConta, psV, psOnline, psOndeTxt,
   psOcupados, psConferir, psJanela, psGravar, psTentar, psAtualizar.
   ============================================================ */
const PS_MEET_NOVO = 'https://meet.google.com/new';
const psLinkOk = u => /^https:\/\/\S+$/i.test(String(u||'').trim());
const psSlot = id => PS.slots.find(s => s.id === id);
const psDiaLongo = d => { const t = new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' }); return t[0].toUpperCase() + t.slice(1); };
const psSemLink = s => PS.v31 && s.fase === 'entrevista' && !psOnline(s);
/* o último e-mail da fila para o candidato */
const PS_ENV_TIPO = {confirmacao:'Confirmação', reagendamento:'Reagendamento', link:'Link', cancelamento:'Cancelamento'};
function psUltimoEnvio(candId){
  const e = (PS.envios||[]).filter(x=>x.candidato_id===candId && x.tipo!=='resumo')[0];
  if(!e) return '';
  const t = PS_ENV_TIPO[e.tipo]||e.tipo;
  if(e.enviado_em) return `${t} por e-mail, ${UI.quando(e.enviado_em)}`;
  if(e.tentativas>=5) return `${t} não saiu: ${e.erro||'erro'}`;
  return `${t} na fila de e-mails`;
}
/* o banco diz qual campo recusou; a tela diz o que fazer */
const PS_RPC_MSG = { lotado:'Esse horário está cheio. Escolha outro.', indisponivel:'Esse horário não está mais disponível.',
  mesmo_horario:'O candidato já está nesse horário.', sem_permissao:'Só o Comitê de Seleção reagenda.' };
const PS_CAMPO_MSG = { hora_fim:'O fim precisa ser depois do início.', link_reuniao:'Informe um link que comece com https://.' };
const psMsgRPC = (data, error, padrao)=> data?.status==='invalido' ? (PS_CAMPO_MSG[data.campo] || 'Verifique os campos.')
  : PS_RPC_MSG[data?.status] || motivoRPC(data, error, padrao);
const psAvisados = n => n ? ` ${n === 1 ? 'O candidato recebe' : `${n} candidatos recebem`} o aviso por e-mail.` : '';

function psFaseAgenda(f){ PS.faseAgenda = f; psAgenda(); document.querySelector('#sel-corpo .n-recorte [aria-pressed="true"]')?.focus(); }
function psAgenda(){
  const fase = PS.faseAgenda, ent = fase === 'entrevista', h = hojeISO();
  /* os que vêm primeiro, em ordem; os que já passaram, do mais novo ao mais antigo */
  const linhas = PS.slots.filter(s => s.fase === fase).map(s => ({ ...s, foi:s.data < h, gente:PS.agends.filter(a => a.slot_id === s.id).map(a => psCand(a.candidato_id)).filter(Boolean) }))
    .sort((a, b) => a.foi - b.foi || (a.foi ? b.data.localeCompare(a.data) : a.data.localeCompare(b.data)) || a.hora_inicio.localeCompare(b.hora_inicio));
  const situacao = s => !s.ativo ? ['cancelado', 'Inativo'] : psOcupados(s) >= s.capacidade ? ['aprovado', ent ? 'Reservado' : 'Completo'] : s.foi ? ['cancelado', 'Encerrado'] : ['aberto', ent ? 'Livre' : `${psConta(s.capacidade - psOcupados(s), 'vaga', 'vagas')}`];
  $('#sel-corpo').innerHTML = `<div class="ps-barra">${UI.recorte([['dinamica', 'Dinâmicas em grupo'], ['entrevista', 'Entrevistas']], fase, 'psFaseAgenda', 'Fase')}<button type="button" class="btn solid" onclick="psAbrirHorarios('${fase}')">Abrir horários</button></div>
    ${ent && !PS.v31 ? UI.nota('atencao', '<b>As entrevistas online e os e-mails ao candidato não estão no banco.</b><p>Falta aplicar a migração <code>db/v31_ps_entrevistas.sql</code>. Avise a administração.</p>') : ''}`
    + UI.tabela({ id:'ps-slots-' + fase, rotulo:ent ? 'Horários de entrevista' : 'Horários de dinâmica', linhas, conta:['horário', 'horários'], nomeDe:s => `${UI.dataCurta(s.data)}, ${psHm(s.hora_inicio)}`,
      grupo:s => `${psDiaLongo(s.data)}${s.foi ? ', encerrado' : ''}`, abrir:s => psAbrirSlot(s.id), apagada:s => s.foi || !s.ativo,
      filtros:[{ chave:'vaga', nome:'Situação', todos:'Todas', opcoes:[['livre', ent ? 'Livres' : 'Com vaga'], ['ocupado', ent ? 'Reservados' : 'Completos'], ['inativo', 'Inativos'], ...(ent ? [['semlink', 'Sem link']] : [])],
        valor:s => [!s.ativo ? 'inativo' : psOcupados(s) >= s.capacidade ? 'ocupado' : !s.foi && 'livre', psSemLink(s) && 'semlink'].filter(Boolean) }],
      colunas:[
        { chave:'hora', nome:'Horário', cel:'nome', ordena:false, valor:s => psHoras(s) },
        { chave:'sit', nome:'Situação', ordena:false, valor:s => situacao(s)[1], html:s => UI.estado(...situacao(s)) },
        { chave:'gente', nome:ent ? 'Candidato' : 'Candidatos', ordena:false, valor:s => s.gente.map(c => c.nome).join(', '), html:s => s.gente.length > 2 ? `${esc(s.gente[0].nome)} e mais ${s.gente.length - 1}` : esc(s.gente.map(c => c.nome).join(', ')) },
        { chave:'onde', nome:ent ? 'Chamada' : 'Local', ordena:false, valor:psOndeTxt, html:s => psSemLink(s) ? UI.estado('vencido', 'Sem link') : esc(psOnline(s) ? 'Online' : s.local || '') },
        ent && { chave:'resp', nome:'Responsável', ordena:false, valor:s => s.criado_por || '' },
        !ent && { chave:'ocup', nome:'Ocupação', ordena:false, cel:'fim', num:true, valor:s => `${psOcupados(s)} de ${s.capacidade}` }].filter(Boolean),
      acoes:s => [{ texto:'Abrir', icone:'ver', fazer:() => psAbrirSlot(s.id) }, ent && PS.v31 && { texto:'Mudar horário ou link', icone:'editar', fazer:() => psEditarSlot(s.id) },
        { texto:s.ativo ? 'Desativar' : 'Reativar', icone:s.ativo ? 'pausar' : 'reproduzir', fazer:() => psToggleSlot(s.id, !s.ativo) }, { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => psExcluirSlot(s.id, psOcupados(s)) }],
      vazio:{ titulo:`Nenhum horário de ${ent ? 'entrevista' : 'dinâmica'} aberto.` } });
}

/* ---------- abrir vários horários de uma vez ---------- */
/* de quanto em quanto a faixa se divide; o que não cabe inteiro fica de fora */
function psFatiar(data, ini, fim, dur){
  const l = []; if (!data || !ini || !fim || !(dur > 0)) return l;
  let t = new Date(`${data}T${ini}:00`); const tf = new Date(`${data}T${fim}:00`), h = x => x.toTimeString().slice(0, 5);
  while (t < tf){ const prox = new Date(t.getTime() + dur * 60000); if (prox > tf) break; l.push([h(t), h(prox)]); t = prox; }
  return l;
}
const psCampoLink = (id, valor) => UI.campo({ id, rotulo:'Link da chamada', info:'"Criar no Meet" abre uma sala nova no Google. Copie o endereço dela e cole aqui. A sala fica com a conta que a criou: use a conta com que as entrevistas serão conduzidas.',
  controleHtml:`<span class="ps-junto"><input id="${id}" type="url" value="${esc(valor || '')}" placeholder="https://meet.google.com/abc-defg-hij" aria-describedby="${id}-er"><a class="btn ghost" href="${PS_MEET_NOVO}" target="_blank" rel="noopener">Criar no Meet</a></span>` });
function psAbrirHorarios(fase){
  const ent = fase === 'entrevista', online = ent && PS.v31, eu = (state.membros||[]).find(m => m.registro === state.perfil?.registro);
  const d = psJanela({ titulo:ent ? 'Novos horários de entrevista' : 'Novos horários de dinâmica', botao:'Criar horários',
    info:online ? 'Todos os horários usam o mesmo link. Quem abre fica como responsável: as entrevistas reservadas entram na agenda dessa pessoa, o resumo do dia chega a ela na véspera, e o nome aparece para o candidato.' : 'O candidato escolhe um dos horários no site.',
    corpoHtml:`<div class="form-grid">${UI.campo({ id:'ps-sl-data', rotulo:'Data', tipo:'date' })}${UI.campo({ id:'ps-sl-dur', rotulo:'Duração (min)', tipo:'number', valor:ent ? 30 : 90, extra:{ min:5 } })}
        ${UI.campo({ id:'ps-sl-ini', rotulo:'Início', tipo:'time', valor:ent ? '14:00' : '18:00' })}${UI.campo({ id:'ps-sl-fim', rotulo:'Fim', tipo:'time', valor:ent ? '18:00' : '21:00' })}
        ${ent ? '' : UI.campo({ id:'ps-sl-cap', rotulo:'Vagas por horário', tipo:'number', valor:8, extra:{ min:1 } })}
        ${online ? '' : UI.campo({ id:'ps-sl-local', rotulo:'Local', opcional:true, exemplo:'LABBIO, sala de reunião' })}</div>
      ${online ? psCampoLink('ps-sl-link') : ''}
      <p class="ps-previa" id="ps-sl-previa" aria-live="polite"></p>
      ${online ? (eu ? `<p class="n-ajuda">Responsável: ${esc(eu.nome)}.</p>` : UI.nota('atencao', 'A sua conta não tem registro no quadro: os horários ficam sem responsável, e ninguém recebe o resumo da véspera.')) : ''}`,
    aoSalvar:() => psCriarSlots(fase) });
  const previa = () => { const l = psFatiar(psV('ps-sl-data') || hojeISO(), psV('ps-sl-ini'), psV('ps-sl-fim'), parseInt(psV('ps-sl-dur'), 10));
    d.querySelector('#ps-sl-previa').innerHTML = l.length ? `<b>${psConta(l.length, 'horário', 'horários')}</b>, de ${l[0][0]} às ${l[l.length - 1][1]}` : 'Nenhum horário cabe nesta faixa.'; };
  d.addEventListener('input', previa); previa();
}
async function psCriarSlots(fase){
  const online = fase==='entrevista' && PS.v31;
  const data = psV('ps-sl-data'), ini = psV('ps-sl-ini'), fim = psV('ps-sl-fim');
  /* a entrevista é individual: um candidato por horário, sempre */
  const dur = parseInt(psV('ps-sl-dur'),10), cap = fase==='entrevista' ? 1 : parseInt(psV('ps-sl-cap'),10);
  const local = online ? '' : psV('ps-sl-local'), link = online ? psV('ps-sl-link') : '';
  const faixas = psFatiar(data, ini, fim, dur);
  if (!psConferir([['ps-sl-data', !!data, 'Informe a data.'], ['ps-sl-dur', dur > 0, 'Informe a duração.'], ['ps-sl-ini', !!ini, 'Informe o início.'],
    ['ps-sl-fim', !!fim && (!data || !ini || !(dur > 0) || faixas.length > 0), fim ? 'Nenhum horário cabe até aqui.' : 'Informe o fim.'],
    ...(fase === 'entrevista' ? [] : [['ps-sl-cap', cap > 0, 'Informe as vagas.']]), ...(online ? [['ps-sl-link', psLinkOk(link), PS_CAMPO_MSG.link_reuniao]] : [])])) return false;
  await psGravar(sb.from('ps_slots').insert(faixas.map(([hora_inicio, hora_fim]) => ({ edicao_id:PS.ed.id, fase, data, hora_inicio, hora_fim, capacidade:cap,
    ...(online ? { link_reuniao:link, local:null } : { local:local||null }) }))), `${psConta(faixas.length, 'horário criado', 'horários criados')}.`);
}

/* ---------- um horário: quem vem, presença e o que muda ---------- */
let psFolhaSlot = null;
function psAbrirSlot(id){
  const s = psSlot(id); if(!s) return;
  const ags = PS.agends.filter(a=>a.slot_id===id), ent = s.fase==='entrevista', v31 = PS.v31;
  const corpo = (ent && v31 && !psOnline(s) ? UI.nota('atencao', '<b>Sem link de chamada.</b><p>O candidato não recebe onde entrar.</p>') : '')
    + UI.pares([
      psOnline(s) && ['Chamada', `<a href="${esc(s.link_reuniao)}" target="_blank" rel="noopener">${esc(s.link_reuniao.replace(/^https?:\/\//,''))}</a> <button type="button" class="n-bic" aria-label="Copiar o link" onclick="copiar('${esc(s.link_reuniao)}')">${UI.ic('copiar', 'p')}</button>`],
      ['Local', psOnline(s) ? '' : esc(s.local || (ent ? '' : 'Sem local'))],
      ent && v31 && ['Responsável', s.criado_por ? esc(s.criado_por) : `Sem responsável ${UI.info('Assumir põe você como responsável: o resumo da véspera passa a chegar para você.', 'Sobre o responsável')} <button type="button" class="btn ghost mini" onclick="psAssumirSlot('${esc(s.id)}')">Assumir</button>`],
      !ent && ['Ocupação', `${ags.length} de ${s.capacidade}`]].filter(Boolean))
    + UI.secao({ titulo:ent ? 'Candidato' : 'Candidatos', corpoHtml:UI.lista(ags.map(a => { const c = psCand(a.candidato_id), envio = ent && v31 && psUltimoEnvio(a.candidato_id);
        return `<div class="ps-agend" data-ag="${esc(a.id)}">${UI.item({ quebra:true, iconeHtml:UI.retrato(c), titulo:c?.nome || 'Candidato excluído', detalheHtml:[[c?.telefone, c?.email].filter(Boolean).map(esc).join(', '), envio && esc(envio), a.reagendado_por && `Reagendado por ${esc(a.reagendado_por)}`].filter(Boolean).join('<br>') })}
          <div class="ps-agend-pe">${UI.escolhas({ nome:`ps-pres-${a.id}`, rotulo:`Presença de ${c?.nome || 'candidato'}`, valor:a.compareceu === true ? 'sim' : a.compareceu === false ? 'nao' : '', itens:[['sim', 'Compareceu'], ['nao', 'Faltou']], aoMudar:`psPresenca('${a.id}',this.value==='sim')` })}
          <span class="n-acoes">${c ? `<button type="button" class="btn ghost mini" onclick="psAbrirFicha('${esc(c.id)}')">Ficha</button>` : ''}${ent && v31 ? `<button type="button" class="btn ghost mini" onclick="psReagendarCand('${esc(a.id)}')">Reagendar</button>` : ''}</span></div></div>`; }),
      UI.vazio({ titulo:'Ninguém agendado neste horário.' })) });
  const pe = `${ent && v31 ? `<button type="button" class="btn solid" onclick="psEditarSlot('${esc(s.id)}')">Mudar horário ou link</button>` : ''}<button type="button" class="btn ghost" onclick="NRO.ocupado(this,()=>psToggleSlot('${esc(s.id)}',${!s.ativo}))">${s.ativo?'Desativar':'Reativar'}</button><button type="button" class="btn perigo" onclick="psExcluirSlot('${esc(s.id)}',${ags.length})">Excluir</button>`;
  if (psFolhaSlot?.dataset.slot === id && psFolhaSlot.isConnected){ psFolhaSlot.querySelector('.n-folha-corpo').innerHTML = corpo; psFolhaSlot.querySelector('.n-folha-pe').innerHTML = pe; return; }
  psFecharSlot();
  psFolhaSlot = NRO.folha({ titulo:`${ent ? 'Entrevista' : 'Dinâmica'}, ${UI.dataCurta(s.data)}`, subtitulo:`${psHoras(s)}${s.ativo ? '' : ', inativo'}`, corpoHtml:corpo, peHtml:pe });
  psFolhaSlot.dataset.slot = id;
}
function psFecharSlot(){ if (psFolhaSlot?.isConnected) psFolhaSlot.close(); psFolhaSlot = null; }
const psPresenca = (agId, vl) => psTentar(async () => {
  const {error} = await sb.from('ps_agendamentos').update({compareceu:vl}).eq('id', agId); if(error) throw error;
  const a = PS.agends.find(x=>x.id===agId); if (a) a.compareceu = vl;
  toast(vl ? 'Presença registrada.' : 'Falta registrada.');
}, 'Não foi possível registrar a presença');
const psToggleSlot = (id, ativo) => psTentar(async () => {
  await psGravar(sb.from('ps_slots').update({ativo}).eq('id', id), ativo ? 'Horário reativado.' : 'Horário desativado e fora do site.'); psFecharSlot();
}, 'Não foi possível atualizar o horário');

async function psExcluirSlot(id, qtd){
  const s = psSlot(id), avisa = PS.v31 && s?.fase==='entrevista' && qtd;
  if(!await NRO.perguntar({ titulo:'Excluir o horário?', perigo:true, botao:'Excluir', texto:qtd ? `${psConta(qtd, 'agendamento sai', 'agendamentos saem')} junto.${avisa ? ' O candidato recebe um e-mail para escolher outro horário no site.' : ''}` : 'Ninguém está agendado nele.' })) return;
  await psTentar(async () => {
    if(PS.v31){
      const {data, error} = await sb.rpc('ps_slot_excluir', {p_slot:id, p_motivo:null});
      if(error || data?.status!=='ok') return toast(psMsgRPC(data, error, 'Não foi possível excluir'), true);
      toast('Horário excluído.' + psAvisados(data.avisados)); await psAtualizar();
    } else await psGravar(sb.from('ps_slots').delete().eq('id', id), 'Horário excluído.');
    psFecharSlot();
  }, 'Não foi possível excluir');
}
async function psAssumirSlot(id){
  const {data, error} = await sb.rpc('ps_slot_editar', {p_slot:id, p:{assumir:true, avisar:false}});
  if(error || data?.status!=='ok') return toast(psMsgRPC(data, error, 'Não foi possível assumir'), true);
  toast('Você é o responsável por este horário.'); await psAtualizar(); psAbrirSlot(id);
}
/* mudar o dia, a hora ou o link do horário: quem está nele é avisado */
function psEditarSlot(id){
  const s = psSlot(id); if(!s) return;
  const n = PS.agends.filter(a=>a.slot_id===id).length;
  psJanela({ titulo:'Horário e link', persistente:true, texto:n ? '' : 'Ninguém reservou este horário.',
    corpoHtml:`<div class="form-grid">${UI.campo({ id:'pe-data', rotulo:'Data', tipo:'date', valor:s.data })}${UI.campo({ id:'pe-ini', rotulo:'Início', tipo:'time', valor:psHm(s.hora_inicio) })}${UI.campo({ id:'pe-fim', rotulo:'Fim', tipo:'time', valor:psHm(s.hora_fim) })}</div>
      ${psCampoLink('pe-link', s.link_reuniao)}
      ${n ? `<label class="check"><input type="checkbox" id="pe-avisar" checked> Avisar ${n > 1 ? `os ${n} candidatos` : 'o candidato'} por e-mail</label>${UI.campo({ id:'pe-motivo', rotulo:'Motivo no e-mail', opcional:true, exemplo:'Conflito de agenda do entrevistador' })}` : ''}`,
    aoSalvar:async () => {
      const p = { data:psV('pe-data'), hora_inicio:psV('pe-ini'), hora_fim:psV('pe-fim'), link_reuniao:psV('pe-link'), motivo:psV('pe-motivo') || null, avisar:$('#pe-avisar') ? $('#pe-avisar').checked : false };
      if (!psConferir([['pe-data', !!p.data, 'Informe a data.'], ['pe-ini', !!p.hora_inicio, 'Informe o início.'], ['pe-fim', !!p.hora_fim, 'Informe o fim.'], ['pe-link', psLinkOk(p.link_reuniao), PS_CAMPO_MSG.link_reuniao]])) return false;
      const {data, error} = await sb.rpc('ps_slot_editar', {p_slot:id, p});
      if(error || data?.status!=='ok'){ const campo = data?.status === 'invalido' && { hora_fim:'pe-fim', link_reuniao:'pe-link' }[data.campo], m = psMsgRPC(data, error, 'Não foi possível salvar');
        campo ? UI.erroNoCampo(campo, m) : $('#ps-jan-er').textContent = m; return false; }
      toast('Horário atualizado.' + psAvisados(data.avisados));
      psFecharSlot(); await psAtualizar();
    } });
}
/* mover um candidato para outro horário aberto da mesma fase */
function psReagendarCand(agId){
  const a = PS.agends.find(x=>x.id===agId); if(!a) return;
  const c = psCand(a.candidato_id), hoje = hojeISO(), porDia = new Map();
  PS.slots.filter(s=>s.fase===a.fase && s.ativo && s.id!==a.slot_id && s.data>=hoje && psOcupados(s) < s.capacidade).sort((x, y) => (x.data + x.hora_inicio).localeCompare(y.data + y.hora_inicio))
    .forEach(s => porDia.set(s.data, [...(porDia.get(s.data) || []), s]));
  const atual = a.slot ? `Horário atual: ${UI.dataCurta(a.slot.data)}, ${psHoras(a.slot)}.` : '';
  if (!porDia.size) return void NRO.janela(`<h3>Reagendar ${esc(c?.nome||'candidato')}</h3><p>${esc(atual)}</p>${UI.vazio({ titulo:'Nenhum outro horário livre.' })}<div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button></div>`);
  psJanela({ titulo:`Reagendar ${c?.nome||'candidato'}`, info:'O candidato recebe o novo horário e o link por e-mail, e a página de acompanhamento mostra a mudança.', texto:atual, botao:'Reagendar e avisar', persistente:true,
    corpoHtml:`<div class="ps-reag" id="pr-dias" tabindex="-1">${[...porDia].map(([d, l]) => `<div><b class="n-rot">${esc(psDiaLongo(d))}</b>${UI.escolhas({ nome:'pr-slot', rotulo:psDiaLongo(d), itens:l.map(s => [s.id, `${psHm(s.hora_inicio)}${s.criado_por ? `, ${s.criado_por.trim().split(/\s+/)[0]}` : ''}`]) })}</div>`).join('')}</div>
      ${UI.campo({ id:'pr-motivo', rotulo:'Motivo no e-mail', opcional:true, exemplo:'Imprevisto na agenda do entrevistador' })}`,
    aoSalvar:async () => {
      const slot = document.querySelector('input[name="pr-slot"]:checked')?.value;
      if(!slot){ $('#ps-jan-er').textContent = 'Escolha o novo horário.'; document.querySelector('input[name="pr-slot"]').focus(); return false; }
      const {data, error} = await sb.rpc('ps_reagendar', {p_agendamento:agId, p_slot:slot, p_motivo:psV('pr-motivo') || null});
      if(error || data?.status!=='ok'){ $('#ps-jan-er').textContent = psMsgRPC(data, error, 'Não foi possível reagendar'); return false; }
      toast('Candidato reagendado.' + (data.email ? ' O novo horário segue por e-mail.' : ''));
      psFecharSlot(); await psAtualizar();
    } });
}
