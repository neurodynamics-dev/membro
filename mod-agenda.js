/* ============================================================
   MÓDULO · AGENDA
   A agenda da equipe no modelo do Google Agenda (revisão 28): dia,
   semana e mês numa tela só, a página de cada evento e as
   configurações. Ficou de fora, de propósito, o que o Google Agenda
   não faz: checklist de preparação, dossiê, presença por evento.

   Rotas:
     #/agenda                          a semana (o dia, no celular)
     #/agenda/dia|semana|lista/AAAA-MM-DD
     #/agenda/mes/AAAA-MM
     #/agenda/evento/<id>              um evento: ver, responder, editar
     #/agenda/editar/<id>              o formulário de um evento com escala
     #/agenda/novo[/AAAA-MM-DD[THH:MM[~HH:MM]][@sala]]
     #/agenda/config[/predefinidos|google]

   Camadas, como as agendas da coluna do Google: os eventos, o
   calendário da equipe (marcos, UFMG, feriados, prazos), as ausências
   e as que têm data sem serem da agenda: as entrevistas do PS que você
   conduz (Seleção, só para o comitê), as suas tarefas com prazo
   (Atividades), as suas publicações (Studio) e os seus treinamentos
   que vencem.

   Escreve pelas funções da 28.0: agenda_evento_salvar,
   agenda_evento_excluir e agenda_responder. Marcos e ausências pelas
   da 15.0 (agenda_marco_salvar, agenda_ausencia_salvar).

   O evento com escalas (3.3.0): o painel e a parte do formulário que é
   dele estão em mod-escala.js, carregado só quando o evento tem escala.

   Depende da casca para: sb, $, esc, norm, state, toast, abreModal,
   fechaModal, ic, ibtn, confirma, falha, motivoRPC, avatarFoto, nomeDe,
   primeiroNome, hojeISO, isoDia, isoDow, dataHora, hhmmMin, minHHMM,
   fmtD, gruposEfetivos, membrosDoGrupo, gruposDaEquipe, grupoPorNome,
   podeStudio, podeSelecao, can, navNivel1, dica, registrarBusca, filtrarSimples,
   carregarItens, carregarAgendaPessoal, CAMADAS_AGENDA, AUSENCIAS_AGENDA,
   corDoItem, horaDoItem, horaAgora, ceuAgora; da biblioteca: NRO.calendario,
   NRO.calendarioMini, NRO.menu, NRO.folha, UI.pintura;
   inicioDaSemana, maiuscula, DIAS_SEMANA, MESES_LONGOS, EXPEDIENTE, DIAS_LB,
   CONFIG, carregarTreinamentosMeus, copiar, carregarModulo.
   ============================================================ */

const agenda = {
  visao:null, ref:null, itens:[], erro:null, janela:null,
  camadas:null, predef:null, espacos:null, pref:null, agendas:null,
  ev:null, rascunho:null, linkEntrevista:null,
  cal:null, mini:null, perto:null, vez:0, rap:null   /* o bloco, o mês pequeno, os próximos 30 dias */
};
const AG_CAMADAS = CAMADAS_AGENDA;
const AG_CORES = ['#2DD4BF', '#CEDC00', '#4ADE97', '#7FA7F2', '#A78BFA', '#F5C36A', '#F1806F', '#8E8E93']; // auditar: ok, cor de dado ou de canvas, precisa ser literal
const AG_REPETE = [['Única', 'Não repete'], ['Diária', 'Todos os dias'], ['Dias úteis', 'Dias úteis (seg. a sex.)'],
  ['Semanal', 'Semanal'], ['Quinzenal', 'Quinzenal'], ['Mensal', 'Mensal'], ['Anual', 'Anual']];
const AG_LEMBRETES = [0, 5, 10, 15, 30, 60, 120, 1440, 2880, 10080];
const AG_VIS = { equipe:'Toda a equipe', convidados:'Só convidados', privado:'Privado' };
const AG_RESP = { vou:['Vou', 'aprovado'], talvez:['Talvez', 'espera'], nao:['Não vou', 'recusado'], pendente:['Sem resposta', 'aberto'] };
const AG_AUSENCIAS = AUSENCIAS_AGENDA;
const AG_MARCOS = { equipe:'Marco da equipe', ufmg:'Calendário da UFMG', prazo:'Prazo', feriado:'Feriado', facultativo:'Ponto facultativo', emenda:'Perto de feriado', evento:'Evento externo' };
const FEED_BASE = CONFIG.SUPABASE_URL + '/functions/v1/agenda-ics?t=';

const agEu = () => state.perfil?.registro ?? null;
const agLer = (k, d) => { try { const v = localStorage.getItem('nd.agenda.' + k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } };
const agGuardar = (k, v) => { try { localStorage.setItem('nd.agenda.' + k, JSON.stringify(v)); } catch(e){} };
const agMovel = () => window.matchMedia('(max-width:700px)').matches;
const agCamada = k => agenda.camadas[k] !== false;
function agRotuloLembrete(m){
  if (!m) return 'no horário do evento';
  if (m % 10080 === 0) return (m / 10080) + (m === 10080 ? ' semana' : ' semanas') + ' antes';
  if (m % 1440 === 0) return (m / 1440) + (m === 1440 ? ' dia' : ' dias') + ' antes';
  if (m % 60 === 0) return (m / 60) + (m === 60 ? ' hora' : ' horas') + ' antes';
  return m + ' minutos antes';
}
const agDataLonga = (iso, comAno) => dataHora(iso, 12*60).toLocaleDateString('pt-BR',
  { weekday:'long', day:'numeric', month:'long', ...(comAno ? { year:'numeric' } : {}) });
const agCap = maiuscula;

/* ============================================================
   ROTA
   ============================================================ */
async function pageAgenda(sub, sub2){
  agenda.camadas ||= agLer('camadas', {});
  if (sub === 'evento' && sub2) return agEventoPagina(sub2);
  if (sub === 'editar' && sub2) return agEventoPagina(sub2, true);
  if (/^[0-9a-f-]{36}$/i.test(sub || '')) return agEventoPagina(sub);   /* #/agenda/<id>, o endereço antigo */
  if (sub === 'novo') return agEventoNovo(sub2);
  if (sub === 'config') return agConfig(sub2);
  const visao = ['dia', 'semana', 'mes', 'lista'].includes(sub) ? sub : (agMovel() ? 'dia' : agLer('visao', 'semana'));
  return agCalendario(visao, agLerData(sub2, visao) || new Date());
}
function agLerData(s, visao){
  if (!s) return null;
  if (visao === 'mes' && /^\d{4}-\d{2}$/.test(s)){
    /* o mês guarda o dia em que se estava (ou hoje, se for o mês de hoje):
       voltar para o dia ou a semana cai nele, não no dia 1 */
    const d = dataHora(s + '-01', 12*60), mesmo = x => x && x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth();
    return mesmo(agenda.ref) ? new Date(agenda.ref) : mesmo(new Date()) ? dataHora(hojeISO(), 12*60) : d;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return dataHora(s, 12*60);
  return null;
}
const agHref = (visao, d) => `#/agenda/${visao}/${visao === 'mes' ? isoDia(d).slice(0, 7) : isoDia(d)}`;

async function agPreparar(){
  const tarefas = [];
  if (!agenda.predef) tarefas.push(sb.from('agenda_predefinidos').select('*').eq('ativo', true).order('ordem')
    .then(r => { agenda.predef = r.error ? [] : (r.data || []); }, () => { agenda.predef = []; }));
  if (!agenda.espacos) tarefas.push(sb.from('espacos').select('id,nome').eq('ativo', true).order('ordem')
    .then(r => { agenda.espacos = r.error ? [] : (r.data || []); }, () => { agenda.espacos = []; }));
  if (!agenda.pref && agEu()) tarefas.push(sb.from('agenda_preferencias').select('*').eq('registro', agEu()).maybeSingle()
    .then(r => { agenda.pref = r.data || { emails:true, lembretes:[30] }; }, () => { agenda.pref = { emails:true, lembretes:[30] }; }));
  if (!state.treMeus) tarefas.push(carregarTreinamentosMeus());
  await Promise.all(tarefas);
  agenda.pref ||= { emails:true, lembretes:[30] };
}

/* ============================================================
   OS ITENS — a agenda e as outras camadas, num formato só
   (carregarAgendaPessoal, na casca: o início lê os mesmos)
   ============================================================ */
async function agCarregar(de, ate){
  const { itens, erro } = await carregarAgendaPessoal(de, ate);
  agenda.itens = itens; agenda.erro = erro;
  agenda.janela = { de, ate };
  return itens;
}
/* as camadas que a pessoa alcança: publicações é do Studio; entrevistas, do comitê de seleção */
const agCamadaMinha = k => (k !== 'publicacoes' || podeStudio()) && (k !== 'entrevistas' || podeSelecao());
const agVisiveis = () => agenda.itens.filter(i => agCamada(i.camada) && agCamadaMinha(i.camada));

/* ============================================================
   A TELA — o calendário (o bloco NRO.calendario da biblioteca) e, ao
   lado, o dia de hoje, o mês pequeno, os convites e os calendários.
   Trocar de dia não remonta nada: o bloco anda e os itens chegam.
   ============================================================ */
const AG_PERTO = 30;                  /* dias à frente para hoje e os convites */
function agVisao(v){ if (!agMovel()) agGuardar('visao', v); location.hash = agHref(v, agenda.ref); }
const agPasso = n => agenda.cal?.passo(n);
const agVivo = () => !!agenda.cal && !!$('#agx-corpo');

/* os atalhos do Google Agenda, na grade: T hoje; D, S, M e L a visão; J e K
   ou as setas para andar; C cria. Com um diálogo ou um menu aberto, ou
   escrevendo num campo, a tecla é de quem está na frente. */
function agAtalhoLivre(e){
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return false;
  if (!agVivo() || !/^#\/agenda(\/(dia|semana|mes|lista)(\/|$)|$)/.test(location.hash)) return false;
  if (e.target?.closest?.('input,textarea,select,[contenteditable],[role=menu],[role=dialog]') || e.target?.isContentEditable) return false;
  return !document.querySelector('dialog[open],#modal.open,#agx-rapido,#n-menu-aberto') && !agenda.cal.ocupado();
}
document.addEventListener('keydown', e => {
  if (!agAtalhoLivre(e)) return;
  const acao = { t: () => agenda.cal.hoje(), d: () => agVisao('dia'), s: () => agVisao('semana'), w: () => agVisao('semana'), m: () => agVisao('mes'), l: () => agVisao('lista'),
    j: () => agPasso(1), n: () => agPasso(1), arrowright: () => agPasso(1), k: () => agPasso(-1), p: () => agPasso(-1), arrowleft: () => agPasso(-1),
    c: () => agEu() && agNovoEvento(agenda.visao === 'mes' || agenda.cal.foco() !== isoDia(agenda.ref) ? agenda.cal.foco() : null) }[e.key.toLowerCase()];
  if (acao){ e.preventDefault(); acao(); }
});

async function agCalendario(visao, ref){
  const dia = isoDia(ref);
  agenda.visao = visao; agenda.ref = ref; agFecharRapido();
  if (agVivo()) agenda.cal.ir(visao, dia); else agMontar(visao, dia);
  agMiniAndar();
  await agRecarregar();
}
function agMontar(visao, dia){
  $('#main').innerHTML = cabecalho({ titulo:'Agenda', lead:'<span id="agx-frase">&nbsp;</span>', acoes: agEu() ? [
      `<button type="button" class="n-bic" id="agx-mais" aria-label="Outros tipos e configurações" aria-haspopup="menu" onclick="agMenuCriar(this)">${UI.ic('opcoes')}</button>`,
      `<button type="button" class="btn solid" id="agx-novo" onclick="agNovoEvento()">${UI.ic('mais')}Novo evento</button>`] : '' }) + `
    ${!agEu() ? UI.nota('', 'Conta sem vínculo com uma ficha: somente leitura.') : ''}
    <div class="agx">
      <aside class="agx-lado" aria-label="Hoje e os calendários">
        <div id="agx-hoje"></div>
        <div class="n-superficie agx-mini"><div id="agx-mini"></div></div>
        <section class="n-superficie agx-conv" id="agx-conv" hidden></section>
        <section class="n-superficie agx-camadas"><h2>Calendários</h2>${agCamadasHTML()}</section>
      </aside>
      <section id="agx-corpo"></section></div>`;
  agenda.cal = NRO.calendario($('#agx-corpo'), { id:'agenda', rotulo:'Agenda da equipe', visao, ref:dia, itens:[], carregando:true,
    barraHtml: `<button type="button" class="n-bic agx-ver" onclick="agVerCalendarios()" aria-label="Escolher calendários" data-dica="Calendários">${UI.ic('camadas')}</button>`,
    vazio: { titulo:'Nenhum evento no período.', acaoHtml: agEu() ? '<button type="button" class="btn ghost" onclick="agNovoEvento()">Novo evento</button>' : '' },
    aoIr: (v, r) => { if (v !== agenda.visao) agVisaoIr(v, r); else agLugar(v, dataHora(r, 720)); },
    aoAbrir: i => agAbrirItem(i.id), aoRefazer: () => agRecarregar(),
    ...(agEu() ? { aoCriar: o => o.diaTodo ? agRapido(o.dia, null, null, o.x, o.y, o.ate) : agRapido(o.dia, o.hi ?? 540, o.hf ?? 600, o.x, o.y) } : {}),
    podeMover: i => { const x = agItem(i.id); return !!x && x.editavel && x.origem === 'evento' && x.de === x.ate; },
    aoMover: (i, p) => agReagendar(agItem(i.id), p.dia, p.hi ?? null, p.hf ?? null) });
  agenda.mini = NRO.calendarioMini($('#agx-mini'), { ref:dia, aoEscolher: d => agLugar(agenda.visao === 'mes' ? 'dia' : agenda.visao, dataHora(d, 720)) });
  agHojeDesenhar();
}
/* ir ao mesmo endereço não dispara nada: nesse caso só se redesenha */
function agLugar(v, d){ const h = agHref(v, d); if (h === location.hash){ agenda.ref = d; agenda.cal.ir(v, isoDia(d)); } else if (v === 'mes' && isoDia(d).slice(0, 7) === isoDia(agenda.ref).slice(0, 7) && agenda.visao === 'mes'){ agenda.ref = d; agenda.cal.ir(v, isoDia(d)); } else { agenda.ref = d; location.hash = h; } }
function agVisaoIr(v, r){ if (!agMovel()) agGuardar('visao', v); agLugar(v, dataHora(r, 720)); }
const agItem = k => agenda.itens.find(x => x.k === k) || (agenda.perto || []).find(x => x.k === k);
/* um item da agenda no formato do bloco */
const agBloco = i => ({ id:i.k, titulo:i.titulo, cor:i.cor, de:i.de, ate:i.ate, hi:i.hi, hf:i.hf, dia:i.dia, href:i.origem === 'entrevista' ? null : i.href,
  pend: !!i.convidado && i.resposta === 'pendente', nao: i.resposta === 'nao', sub: i.bruto?.local || (i.camada === 'eventos' ? '' : AG_CAMADAS.find(c => c[0] === i.camada)?.[1] || '') });

async function agRecarregar(){
  const vez = agenda.vez = (agenda.vez || 0) + 1, per = agenda.cal.periodo();
  const vale = () => agenda.vez === vez && agVivo();
  await agPreparar();
  try { await agCarregar(per.de, per.ate); } catch(e){ agenda.erro = e; }
  if (!vale()) return;
  if (agenda.erro) agenda.cal.erro({ texto: /agenda_itens/.test(agenda.erro.message || '') ? 'Falta aplicar a migração da agenda no banco.' : agenda.erro.message || 'Confira a conexão e tente de novo.' });
  else agenda.cal.itens(agVisiveis().map(agBloco));
  agMiniMarcar();
  /* hoje e os convites não dependem do período que está aberto */
  const hoje = hojeISO(), fim = dataHora(hoje, 720); fim.setDate(fim.getDate() + AG_PERTO);
  try { const r = await carregarAgendaPessoal(hoje, isoDia(fim)); if (vale() && !r.erro) agenda.perto = r.itens; } catch(e){}
  if (vale()){ agHojeDesenhar(); agConvitesDesenhar(); agMiniMarcar(); }
}
function agDesenharCorpo(){ if (!agVivo()) return; agenda.cal.itens(agVisiveis().map(agBloco)); agHojeDesenhar(); agMiniMarcar(); }

/* ---------- hoje: o céu desta hora, o dia e o que vem ---------- */
const agDeHoje = () => { const h = hojeISO(); return (agenda.perto || []).filter(i => i.de <= h && i.ate >= h && agCamada(i.camada) && agCamadaMinha(i.camada) && i.resposta !== 'nao'); };
function agHojeDesenhar(){
  const el = $('#agx-hoje'); if (!el) return;
  const d = new Date(), l = agDeHoje(), m = d.getHours() * 60 + d.getMinutes();
  const hora = l.filter(i => !i.dia && i.hi != null).sort((a, b) => a.hi - b.hi), vem = hora.find(i => i.hi > m), agora = hora.find(i => i.hi <= m && i.hf > m);
  const frase = !agenda.perto ? '' : agora ? `Agora, <b>${esc(agora.titulo)}</b>, até ${minHHMM(agora.hf)}.` : vem ? `Às ${minHHMM(vem.hi)}, <b>${esc(vem.titulo)}</b>.` : hora.length ? 'Nenhum outro horário hoje.' : l.length ? 'Nenhum horário marcado.' : 'Nenhum compromisso.';
  const novo = `<a class="agx-hoje tom-ion${ceuAgora() === 'noite' ? ' noite' : ''}" href="#/agenda/dia/${hojeISO()}">${el.querySelector('n-pintura') ? '' : UI.pintura('ceu', { hora:horaAgora(), semente:3 })}
    <span class="dia"><b>${d.getDate()}</b><span>${d.toLocaleDateString('pt-BR', { weekday:'long' }).replace('-feira', '')}<small>${MESES_LONGOS[d.getMonth()]}</small></span></span><p>${frase}</p></a>`;
  const pintura = el.querySelector('n-pintura'); el.innerHTML = novo; if (pintura) el.firstElementChild.prepend(pintura);
  const f = $('#agx-frase'); if (!f || !agenda.perto) return;
  const n = l.length, conv = agConvites().length;
  f.textContent = `${n ? `${n} ${n === 1 ? 'compromisso' : 'compromissos'} hoje` : 'Nenhum compromisso hoje'}${conv ? `, ${conv} ${conv === 1 ? 'convite' : 'convites'} sem resposta` : ''}.`;
}

/* ---------- os convites sem resposta ---------- */
const agConvites = () => (agenda.perto || []).filter(i => i.camada === 'eventos' && i.convidado && i.resposta === 'pendente').sort((a, b) => a.de.localeCompare(b.de) || (a.hi ?? 0) - (b.hi ?? 0));
function agConvitesDesenhar(){
  const el = $('#agx-conv'); if (!el) return; const l = agConvites();
  el.hidden = !l.length;
  el.innerHTML = l.length ? `<h2>Convites sem resposta</h2><ul>${l.slice(0, 4).map(i => `<li><a href="${esc(i.href)}">${esc(i.titulo)}</a><small>${esc(UI.dataCurta(i.de))}${i.dia ? '' : ', ' + minHHMM(i.hi)}</small>
    <span class="rsvp" role="group" aria-label="Resposta para ${esc(i.titulo)}">${['vou', 'talvez', 'nao'].map(r => `<button type="button" onclick="agResponderDaqui('${esc(i.ref)}','${r}',this)">${AG_RESP[r][0]}</button>`).join('')}</span></li>`).join('')}</ul>${l.length > 4 ? `<p class="n-ajuda">Mais ${l.length - 4} nos próximos ${AG_PERTO} dias.</p>` : ''}` : '';
}
async function agResponderDaqui(id, r, bt){
  bt.parentElement.querySelectorAll('button').forEach(b => { b.disabled = true; });
  const { data, error } = await sb.rpc('agenda_responder', { p_id:id, p_resposta:r });
  if (error || data?.status !== 'ok'){ bt.parentElement.querySelectorAll('button').forEach(b => { b.disabled = false; }); return toast(motivoRPC(data, error, 'Não foi possível responder'), true); }
  toast(`Resposta registrada: ${AG_RESP[r][0]}.`); agRecarregar();
}

/* ---------- os calendários ---------- */
const agCamadasHTML = () => AG_CAMADAS.filter(([k]) => agCamadaMinha(k)).map(([k, l, c]) => `<label class="agx-camada" style="--cc:${c}"><input type="checkbox" data-camada="${k}"${agCamada(k) ? ' checked' : ''} onchange="agAlternarCamada('${k}', this.checked)"><span>${l}</span></label>`).join('');
function agAlternarCamada(k, on){ agenda.camadas[k] = on; agGuardar('camadas', agenda.camadas); document.querySelectorAll(`[data-camada="${k}"]`).forEach(x => { x.checked = on; }); agDesenharCorpo(); }
function agVerCalendarios(){
  const f = NRO.folha({ titulo:'Calendários', corpoHtml:`<div class="agx-camadas">${agCamadasHTML()}</div><div class="agx-mini" id="agx-mini-f"></div>` });
  NRO.calendarioMini(f.querySelector('#agx-mini-f'), { ref:isoDia(agenda.ref), marcas:agMarcas(), aoEscolher: d => { f.close(); agLugar(agenda.visao === 'mes' ? 'dia' : agenda.visao, dataHora(d, 720)); } });
}
const agMarcas = () => { const s = new Set(); [...agVisiveis(), ...(agenda.perto || []).filter(i => agCamada(i.camada))].forEach(i => { for (let d = dataHora(i.de, 720), n = 0; isoDia(d) <= i.ate && n < 62; d.setDate(d.getDate() + 1), n++) s.add(isoDia(d)); }); return s; };
const agMiniMarcar = () => agenda.mini?.marcar(agMarcas());
function agMiniAndar(){ const p = agenda.cal.periodo(), v = agenda.visao, dia = isoDia(agenda.ref); agenda.mini?.ir(dia, v === 'mes' ? null : v === 'dia' ? dia : p.de, v === 'mes' ? null : v === 'dia' ? dia : p.ate); }

/* ---------- criar ---------- */
function agMenuCriar(bt){
  NRO.menu(bt, [{ titulo:'Outros tipos' }, { texto:'Ausência', detalhe:'Fora, férias ou afastamento', icone:'pausar', fazer:() => agModalAusencia() },
    podeGerir() && { texto:'Marco da equipe', detalhe:'Feriado, prazo ou data da UFMG', icone:'bandeira', fazer:() => agModalMarco() }, '-',
    { texto:'Eventos predefinidos', icone:'lista', href:'#/agenda/config/predefinidos' }, { texto:'Google Agenda', icone:'enlace', href:'#/agenda/config/google' }, { texto:'Configurações', icone:'ajustes', href:'#/agenda/config' }].filter(Boolean));
}
function agNovoEvento(iso, ini, fim){
  const d = iso || (agenda.ref && agenda.visao !== 'mes' ? isoDia(agenda.ref) : hojeISO());
  if (ini == null){ const a = new Date(); ini = Math.min(Math.ceil((a.getHours() * 60 + a.getMinutes()) / 30) * 30, 22*60); }
  location.hash = `#/agenda/novo/${d}T${minHHMM(ini)}~${minHHMM(Math.min(fim ?? ini + 60, 24*60 - 1))}`;
}

/* Abrir um item: o evento tem página; a entrevista, a janela com a
   chamada; o resto abre onde mora. */
function agAbrirItem(k){
  const it = agItem(k); if (!it) return;
  if (it.origem === 'entrevista') return agModalEntrevista(it);
  if (it.href){ location.hash = it.href; return; }
  if (it.origem === 'marco') return agModalMarco(it);
  if (it.origem === 'ausencia') return agModalAusencia(it);
}

/* A entrevista do PS (2.17.1): quem abriu o horário em Seleção › Agenda
   conduz. Daqui, a chamada e a ficha do candidato; mudar o horário, o
   link ou o candidato é lá, onde o candidato é avisado por e-mail. */
function agModalEntrevista(it){
  const s = it.bruto || {}, cands = s.candidatos || [];
  const link = /^https:\/\/\S+$/i.test(s.link_reuniao || '') ? s.link_reuniao : null;
  agenda.linkEntrevista = link;
  abreModal(`<div class="n-tit"><h3>${esc(it.titulo)}</h3>${UI.info('Horário, link e candidato se alteram na agenda da Seleção, que avisa o candidato por e-mail.', 'Sobre a entrevista')}</div>
    <p class="small muted">${esc(agCap(agDataLonga(it.de)))}, ${minHHMM(it.hi)} a ${minHHMM(it.hf)}</p>
    <div class="ps-slot-info">
      <div>${ic(link ? 'video' : 'local')} ${link
        ? `<a href="${esc(link)}" target="_blank" rel="noopener">${esc(link.replace(/^https:\/\//i, ''))}</a>
           ${ibtn('copy', 'Copiar link', 'copiar(agenda.linkEntrevista)', 'sm')}`
        : `<span>${esc(s.local || 'Sem link de chamada')}</span>`}</div>
      ${cands.map(c => `<div>${ic('users')} <b>${esc(c.nome)}</b>
        <a class="btn ghost mini" href="#/selecao/candidatos/${esc(c.id)}" onclick="fechaModal()">Ver ficha</a></div>`).join('')}
    </div>
    <div class="acts"><a class="btn ghost" href="#/selecao/agenda" onclick="fechaModal()" autofocus>Agenda da Seleção</a>
      ${link ? `<a class="btn solid" href="${esc(link)}" target="_blank" rel="noopener">${ic('video')} Entrar na chamada</a>` : ''}</div>`);
}

/* ---------- reagendar arrastando ou pelo teclado ----------
   Devolve se salvou: quando não, o bloco põe o compromisso de volta. */
async function agReagendar(it, dia, hi, hf){
  if (!it) return false;
  const conv = (it.bruto?.convidados || 0) > 1;
  const escolha = await agPerguntarSalvar({ serie: it.serie, convidados: conv, verbo:'Mover', quando: `${agCap(agDataLonga(dia))}${hi == null ? '' : `, ${minHHMM(hi)} a ${minHHMM(Math.min(hf, 24*60 - 1))}`}` });
  if (!escolha) return false;
  const p = { id: it.ref, data: dia, ...(hi == null ? {} : { hora_inicio: minHHMM(hi), hora_fim: minHHMM(Math.min(hf, 24*60 - 1)) }),
    aplicar: escolha.aplicar, notificar: escolha.notificar };
  const { data, error } = await sb.rpc('agenda_evento_salvar', { p });
  if (error || data?.status !== 'ok'){ toast(motivoRPC(data, error, 'Não foi possível mover o evento'), true); return false; }
  toast(`Movido para ${fmtD(dia)}${hi == null ? '' : ', ' + minHHMM(hi)}.`);
  if (agVivo()) await agRecarregar();
  return true;
}
/* A pergunta do Google: este ou os seguintes, e avisar os convidados. */
function agPerguntarSalvar({ serie, convidados, verbo, quando }){
  if (!serie && !convidados) return Promise.resolve({ aplicar:'este', notificar:true });
  return new Promise(ok => {
    agenda._resolver = v => { agenda._resolver = null; clearInterval(vigia); fechaModal(); ok(v); };
    abreModal(`<h3>${esc(verbo || 'Salvar')} evento</h3>${quando ? `<p class="small muted">${esc(quando)}</p>` : ''}
      ${serie ? `<div class="fld"><label>Aplicar a</label>
        <label class="check"><input type="radio" name="ag-apl" value="este" checked> <span>Este evento</span></label>
        <label class="check"><input type="radio" name="ag-apl" value="seguintes"> <span>Este e os seguintes</span></label></div>` : ''}
      ${convidados ? `<label class="check"><input type="checkbox" id="ag-notif" checked> <span>Enviar e-mail aos convidados</span></label>` : ''}
      <div class="acts"><button class="btn ghost" onclick="agenda._resolver(null)">Cancelar</button>
        <button class="btn solid" onclick="agenda._resolver({ aplicar: document.querySelector('input[name=ag-apl]:checked')?.value || 'este',
          notificar: document.getElementById('ag-notif') ? document.getElementById('ag-notif').checked : true })">${esc(verbo || 'Salvar')}</button></div>`);
    /* fechar por fora (Esc, o véu) é desistir */
    const vigia = setInterval(() => { if (!$('#modal')?.classList.contains('open') && agenda._resolver) agenda._resolver(null); }, 250);
  });
}

/* ---------- criar rápido: o nome, e pronto ---------- */
function agRapido(dia, m0, m1, x, y, ate){
  agFecharRapido();
  const pd = agenda.predef || [], tudo = m0 == null, r = agenda.rap = { dia, ate: ate && ate > dia ? ate : '', tudo, m0: m0 ?? 540, m1: Math.min(m1 ?? 600, 24*60 - 1), volta: document.activeElement };
  const div = document.createElement('div');
  div.id = 'agx-rapido'; div.className = 'agx-rapido'; div.setAttribute('role', 'dialog'); div.setAttribute('aria-label', 'Novo evento');
  div.innerHTML = `<input id="agr-tit" placeholder="Título do evento" maxlength="160" aria-label="Título" autocomplete="off">
    <p class="agr-quando">${esc(agCap(agDataLonga(dia)))}${r.ate ? ' a ' + esc(agDataLonga(r.ate)) : ''}</p>
    <div class="agr-horas"><span id="agr-hs"${tudo ? ' hidden' : ''}><input type="time" id="agr-hi" step="900" value="${minHHMM(r.m0)}" aria-label="Início"><span>até</span><input type="time" id="agr-hf" step="900" value="${minHHMM(r.m1)}" aria-label="Fim"></span>
      <label class="check"><input type="checkbox" id="agr-dia"${tudo ? ' checked' : ''}> <span>Dia inteiro</span></label></div>
    ${pd.length ? `<select id="agr-pd" aria-label="Evento predefinido"><option value="">Evento comum</option>${pd.map(p =>
      `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('')}</select>` : ''}
    <div class="acts"><button type="button" class="btn mini" onclick="agRapidoMais()">Mais opções</button>
      <button type="button" class="btn solid mini" id="agr-ok" onclick="agRapidoSalvar()">Criar</button></div>`;
  document.body.appendChild(div);
  if (!agMovel()){ const w = div.offsetWidth, h = div.offsetHeight, col = document.querySelector(`.n-cal-col[data-dia="${dia}"]`)?.getBoundingClientRect();
    /* ao lado do dia, para não cobrir o horário escolhido */
    const px = col && !tudo && col.width < innerWidth * .5 ? (col.right + w + 20 < innerWidth ? col.right + 8 : col.left - w - 8) : x + 12;
    div.style.left = Math.max(16, Math.min(px, innerWidth - w - 16)) + 'px'; div.style.top = Math.max(16, Math.min(y - 20, innerHeight - h - 16)) + 'px'; }
  const sombra = () => { if (agVivo()) agenda.cal.sombra(r.dia, r.m0, r.m1, { titulo: $('#agr-tit').value, diaTodo:r.tudo, ate:r.ate || r.dia }); };
  sombra();
  const t = $('#agr-tit'); t.focus({ preventScroll:true }); t.oninput = sombra;
  $('#agr-hi').onchange = e => { if (!e.target.value) return; const dur = r.m1 - r.m0; r.m0 = hhmmMin(e.target.value); r.m1 = Math.min(r.m0 + Math.max(dur, 15), 24*60 - 1); $('#agr-hf').value = minHHMM(r.m1); sombra(); };
  $('#agr-hf').onchange = e => { if (!e.target.value) return; r.m1 = hhmmMin(e.target.value); sombra(); };
  $('#agr-dia').onchange = e => { r.tudo = e.target.checked; $('#agr-hs').hidden = r.tudo; sombra(); };
  div.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input') && !e.isComposing){ e.preventDefault(); agRapidoSalvar(); } if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); agFecharRapido(true); } });
  setTimeout(() => document.addEventListener('pointerdown', agFecharFora, true));
}
window.addEventListener('hashchange', () => agFecharRapido());
function agFecharFora(e){ if (!e.target.closest('#agx-rapido')) agFecharRapido(); }
function agFecharRapido(foco){
  document.removeEventListener('pointerdown', agFecharFora, true);
  if (!$('#agx-rapido')) return;
  $('#agx-rapido').remove(); agenda.cal?.semSombra(); if (foco && agenda.rap?.volta?.isConnected) agenda.rap.volta.focus();
}
function agRapidoMais(){
  const r = agenda.rap;
  agenda.rascunho = { titulo: $('#agr-tit')?.value.trim() || '', predefinido_id: $('#agr-pd')?.value || '', data_fim: r.tudo ? r.ate : '' };
  agFecharRapido();
  location.hash = `#/agenda/novo/${r.dia}${r.tudo ? '' : `T${minHHMM(r.m0)}~${minHHMM(r.m1)}`}`;
}
async function agRapidoSalvar(){
  const b = $('#agr-ok'), r = agenda.rap; if (!b || b.disabled) return;
  const pd = (agenda.predef || []).find(p => p.id === $('#agr-pd')?.value);
  if (pd?.escala) return agRapidoMais();   /* os dias, os horários e as colunas são do formulário */
  const titulo = $('#agr-tit').value.trim() || pd?.titulo || pd?.nome || '';
  if (!r.tudo && r.m1 <= r.m0) return toast('O fim precisa ser depois do início.', true);
  b.disabled = true;
  const p = { titulo, data: r.dia, ...(r.tudo ? { dia_inteiro:true, hora_inicio:'', hora_fim:'', ...(r.ate ? { data_fim:r.ate } : {}) } : { hora_inicio: minHHMM(r.m0), hora_fim: minHHMM(r.m1) }),
    lembretes: pd?.lembretes || agenda.pref?.lembretes || [30], visibilidade: pd?.visibilidade || 'convidados' };
  if (pd){ p.predefinido_id = pd.id; Object.assign(p, agConvidadosDoPredefinido(pd)); }
  const { data, error } = await sb.rpc('agenda_evento_salvar', { p });
  if (error || data?.status !== 'ok'){ b.disabled = false; return toast(motivoRPC(data, error, 'Não foi possível criar o evento'), true); }
  agFecharRapido(true);
  toast(data.convidados > 1 ? `Evento criado. Convite enviado a ${data.convidados - 1} pessoa${data.convidados > 2 ? 's' : ''}.` : 'Evento criado.');
  if (agVivo()) agRecarregar();
}
/* Os convidados de um evento predefinido: a equipe toda, os grupos
   (com quem está abaixo deles) e as pessoas escolhidas. */
function agConvidadosDoPredefinido(pd){
  const regs = new Set(pd.convidados || []);
  const ativos = (state.membros || []).filter(m => ['Ativo', 'Em pausa / avaliação'].includes(m.status));
  if (pd.todos) ativos.forEach(m => regs.add(m.registro));
  (pd.grupos || []).forEach(id => { const g = grupoPorId(id); if (g) membrosDoGrupo(g.nome).forEach(m => regs.add(m.registro)); });
  return { obrigatorios: [...regs] };
}

/* ============================================================
   AUSÊNCIA E MARCO — o que não é evento
   ============================================================ */
function agModalAusencia(it){
  const b = it?.bruto, d0 = b ? b.data_inicio : (agenda.ref && agenda.visao !== 'mes' ? isoDia(agenda.ref) : hojeISO());
  const pode = !it || it.editavel;
  abreModal(`<div class="n-tit"><h3>${it ? esc(it.titulo) : 'Ausência'}</h3>${UI.info('Só você e o Depto. de Pessoal veem férias e afastamento. Para a equipe, o horário aparece ocupado.', 'Sobre a ausência')}</div>
    <div class="fld"><label for="au-tipo">Tipo</label><select id="au-tipo" ${pode ? 'autofocus' : 'disabled'}>${Object.entries(AG_AUSENCIAS).map(([k, l]) =>
      `<option value="${k}" ${b?.tipo === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <label class="check"><input type="checkbox" id="au-dia" ${!b || b.dia_inteiro ? 'checked' : ''} ${pode ? '' : 'disabled'}
      onchange="document.getElementById('au-horas').hidden=this.checked"> <span>Dia inteiro</span></label>
    <div class="dupla"><div class="fld"><label for="au-d1">De</label><input id="au-d1" type="date" value="${esc(d0)}" ${pode ? '' : 'disabled'}></div>
      <div class="fld"><label for="au-d2">Até</label><input id="au-d2" type="date" value="${esc(b?.data_fim || d0)}" ${pode ? '' : 'disabled'}></div></div>
    <div class="dupla" id="au-horas" ${!b || b.dia_inteiro ? 'hidden' : ''}>
      <div class="fld"><label for="au-h1">Das</label><input id="au-h1" type="time" step="900" value="${esc((b?.hora_inicio || '09:00').slice(0, 5))}" ${pode ? '' : 'disabled'}></div>
      <div class="fld"><label for="au-h2">Às</label><input id="au-h2" type="time" step="900" value="${esc((b?.hora_fim || '18:00').slice(0, 5))}" ${pode ? '' : 'disabled'}></div></div>
    <div class="fld"><label for="au-obs">Observação</label><input id="au-obs" maxlength="120" value="${esc(b?.pauta || '')}" ${pode ? '' : 'disabled'}></div>
    <p class="err-msg" id="au-erro"></p>
    <div class="acts">${it && pode ? `<button class="btn perigo" onclick="agRemoverAusencia('${esc(it.ref)}')">Excluir</button>` : ''}
      <button class="btn ghost" onclick="fechaModal()"${pode ? '' : ' autofocus'}>${pode ? 'Cancelar' : 'Fechar'}</button>
      ${pode ? `<button class="btn solid" onclick="agSalvarAusencia(${it ? `'${esc(it.ref)}'` : 'null'})">Salvar</button>` : ''}</div>`);
}
/* gravou por cima do calendário: ele se atualiza sem remontar */
const agDepois = v => agVivo() ? agRecarregar() : agCalendario(agenda.visao || v || 'semana', agenda.ref || new Date());
async function agSalvarAusencia(id){
  const dia = $('#au-dia').checked, d1 = $('#au-d1').value, d2 = $('#au-d2').value || d1;
  const erro = t => { $('#au-erro').textContent = t; };
  if (!d1 || d2 < d1) return erro('Informe um período válido.');
  let ini, fim;
  if (dia){ ini = dataHora(d1, 0); fim = dataHora(d2, 0); fim.setDate(fim.getDate() + 1); }
  else { const h1 = $('#au-h1').value, h2 = $('#au-h2').value; if (!h1 || !h2 || (d1 === d2 && h2 <= h1)) return erro('O fim precisa ser depois do início.');
    ini = dataHora(d1, hhmmMin(h1)); fim = dataHora(d2, hhmmMin(h2)); }
  const { data, error } = await sb.rpc('agenda_ausencia_salvar', { p: { id, tipo: $('#au-tipo').value, inicio: ini.toISOString(),
    fim: fim.toISOString(), dia_inteiro: dia, observacao: $('#au-obs').value.trim() } });
  if (error || data?.status !== 'ok') return erro(motivoRPC(data, error, 'Não foi possível salvar.'));
  fechaModal(); toast('Ausência salva.'); agDepois('semana');
}
async function agRemoverAusencia(id){
  if (!await confirma('Excluir a ausência?', 'Excluir')) return;
  const { error } = await sb.from('agenda_ausencias').delete().eq('id', id);
  if (error) return toast('Não foi possível excluir: ' + error.message, true);
  toast('Ausência excluída.'); agDepois();
}
function agModalMarco(it){
  const b = it?.bruto, pode = !it || it.editavel, d0 = b?.data_inicio || (agenda.ref ? isoDia(agenda.ref) : hojeISO());
  abreModal(`<h3>${it ? esc(it.titulo) : 'Marco da equipe'}</h3>
    <div class="fld"><label for="mk-tit">Título</label><input id="mk-tit" maxlength="160" value="${esc(b?.titulo || '')}" ${pode ? '' : 'disabled'}></div>
    <div class="fld"><div class="n-tit"><label for="mk-tipo">Tipo</label>${UI.info('Feriado, ponto facultativo e perto de feriado: a agenda avisa ao marcar um evento no dia, e a falta não quebra a sequência de check-in.', 'Sobre Tipo')}</div><select id="mk-tipo" ${pode ? '' : 'disabled'}>${Object.entries(AG_MARCOS).map(([k, l]) =>
      `<option value="${k}" ${b?.tipo === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="dupla"><div class="fld"><label for="mk-d1">De</label><input id="mk-d1" type="date" value="${esc(d0)}" ${pode ? '' : 'disabled'}></div>
      <div class="fld"><label for="mk-d2">Até</label><input id="mk-d2" type="date" value="${esc(b?.data_fim || d0)}" ${pode ? '' : 'disabled'}></div></div>
    <div class="fld"><label for="mk-obs">Observação</label><textarea id="mk-obs" rows="2" ${pode ? '' : 'disabled'}>${esc(b?.pauta || '')}</textarea></div>
    <p class="err-msg" id="mk-erro"></p>
    <div class="acts">${it && pode ? `<button class="btn perigo" onclick="agRemoverMarco('${esc(it.ref)}')">Excluir</button>` : ''}
      <button class="btn ghost" onclick="fechaModal()">${pode ? 'Cancelar' : 'Fechar'}</button>
      ${pode ? `<button class="btn solid" onclick="agSalvarMarco(${it ? `'${esc(it.ref)}'` : 'null'})">Salvar</button>` : ''}</div>`);
}
async function agSalvarMarco(id){
  const p = { id, titulo: $('#mk-tit').value.trim(), tipo: $('#mk-tipo').value, data_inicio: $('#mk-d1').value,
    data_fim: $('#mk-d2').value || $('#mk-d1').value, observacao: $('#mk-obs').value.trim() };
  if (!p.titulo) return $('#mk-erro').textContent = 'Informe o título.';
  const { data, error } = await sb.rpc('agenda_marco_salvar', { p });
  if (error || data?.status !== 'ok') return $('#mk-erro').textContent = motivoRPC(data, error, 'Não foi possível salvar.');
  fechaModal(); toast('Marco salvo.'); agDepois('mes');
}
async function agRemoverMarco(id){
  if (!await confirma('Excluir o marco?', 'Excluir')) return;
  const { data, error } = await sb.rpc('agenda_marco_remover', { p: { id } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível excluir'), true);
  toast('Marco excluído.'); agDepois();
}

/* ============================================================
   UM EVENTO — #/agenda/evento/<id> e #/agenda/novo
   Quem organiza (e a gestão) edita; quem foi convidado lê e responde.
   ============================================================ */
function agModeloVazio(){
  return { titulo:'', data:hojeISO(), data_fim:'', dia_inteiro:false, hi:'09:00', hf:'10:00', recorrencia:'Única', repetir_ate:'',
    local:'', espaco_id:'', meet_url:'', descricao:'', visibilidade:'convidados', cor:'', predefinido_id:'',
    lembretes: [...(agenda.pref?.lembretes || [30])] };
}
async function agEventoNovo(s){
  if (!agEu()){ location.hash = '#/agenda'; return; }
  $('#main').innerHTML = estado.carregando();
  await agPreparar();
  const f = agModeloVazio();
  /* @<id> no fim já escolhe a sala (2.19.2: o "Reservar um horário" da sala no celular) */
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2})(?:~(\d{2}:\d{2}))?)?(?:@(\d+))?$/.exec(s || '');
  if (m){ f.data = m[1]; if (m[2]){ f.hi = m[2]; f.hf = m[3] || minHHMM(Math.min(hhmmMin(m[2]) + 60, 24*60 - 1)); } else f.dia_inteiro = true;
    if (m[4] && (agenda.espacos || []).some(e => String(e.id) === m[4])) f.espaco_id = m[4]; }
  else { const a = new Date(); const ini = Math.min(Math.ceil((a.getHours() * 60 + a.getMinutes()) / 30) * 30, 22*60); f.hi = minHHMM(ini); f.hf = minHHMM(ini + 60); }
  const eu = (state.membros || []).find(x => x.registro === agEu());
  agenda.ev = { novo:true, pode:true, f, orig:null, conv:new Map([[agEu(), { nome: eu?.nome || 'Você', opcional:false, resposta:'vou' }]]),
    ext:[], grupos:new Set(), dono: agEu(), organizador: eu?.nome, ocup:null, busca:'' };
  const r = agenda.rascunho; agenda.rascunho = null;
  if (r?.titulo) f.titulo = r.titulo;
  if (r?.data_fim) f.data_fim = r.data_fim;
  agenda.ev.comHora = !!(m && m[2] && m[3]);
  if (r?.predefinido_id) await agAplicarPredefinido(r.predefinido_id, true);
  agEventoDesenhar();
  focarAoAbrir('#ev-tit');
}
async function agEventoPagina(id, editar){
  $('#main').innerHTML = estado.carregando();
  await agPreparar();
  const { data, error } = await sb.rpc('agenda_evento', { p_id: id });
  if (error || data?.status !== 'ok'){
    $('#main').innerHTML = cabecalho({ titulo:'Evento não encontrado', voltar:['Agenda', '#/agenda'] }) + `<section class="n-superficie">${UI.vazio({
      titulo: error ? `Não foi possível carregar o evento: ${error.message}` : 'Evento cancelado ou não compartilhado com você.', acaoHtml:'<a class="btn ghost" href="#/agenda">Voltar à agenda</a>' })}</section>`;
    return;
  }
  const e = data.evento;
  /* o rastro do conector (2.43.0): a última mudança veio de um assistente? */
  const { data: rastro } = await sb.from('eventos').select('via_conector').eq('id', id).maybeSingle();
  const f = { titulo:e.titulo || '', data:e.data, data_fim:e.data_fim || '', dia_inteiro:!e.hora_inicio,
    hi:e.hora_inicio || '09:00', hf:e.hora_fim || (e.hora_inicio ? minHHMM(Math.min(hhmmMin(e.hora_inicio) + 60, 24*60 - 1)) : '10:00'),
    recorrencia:e.recorrencia || 'Única', repetir_ate:e.serie_ate || '', local:e.local || '', espaco_id:e.espaco_id ? String(e.espaco_id) : '',
    meet_url:e.meet_url || '', descricao:e.descricao || '', visibilidade:e.visibilidade, cor:e.cor_propria || '', predefinido_id:e.predefinido_id || '',
    lembretes:[...(e.lembretes || [])] };
  agenda.ev = { id, novo:false, pode:!!data.pode_editar && !e.cancelado, cancelado:e.cancelado, numero:e.numero, serie:!!e.serie_id && e.recorrencia !== 'Única',
    f, orig: JSON.parse(JSON.stringify(f)), minha:data.minha_resposta, dono:e.owner_registro, organizador:e.organizador,
    via: rastro?.via_conector || null,
    conv: new Map(data.participantes.map(p => [p.registro, { nome:p.nome, opcional:p.papel === 'opcional', resposta:p.resposta }])),
    ext: (data.externos || []).map(x => ({ ...x })), grupos: new Set(e.grupos || []), ocup:null, busca:'', corEvento: e.cor };
  agenda.ev.convOrig = JSON.stringify([...agenda.ev.conv].map(([r, v]) => [r, v.opcional]).sort());
  agenda.ev.gruposOrig = JSON.stringify([...agenda.ev.grupos].sort());
  agenda.ev.extOrig = JSON.stringify(agenda.ev.ext.map(x => x.email).sort());
  if (data.escala){
    const aqui = location.hash;
    if (!await agEscalaCarregar() || location.hash !== aqui) return;
    if (!editar || !agenda.ev.pode) return escaPainel(agenda.ev, agVolta());
    if (!(agenda.ev.esc = await escaAbrir(id)) || location.hash !== aqui) return;
    agenda.ev.escOrig = JSON.stringify(escaPayload());
  }
  agEventoDesenhar();
  agConsultaLabbioCarregar(agenda.ev);
}
async function agEscalaCarregar(){
  if (typeof escaPainel === 'function') return true;
  try { await carregarModulo('escala'); return true; }
  catch(e){ $('#main').innerHTML = UI.vazio({ titulo:'Escala não carregada', texto:'Verifique a conexão e recarregue a página.', acaoHtml:'<button type="button" class="btn ghost" onclick="location.reload()">Recarregar</button>' }); return false; }
}
const agVolta = () => agenda.visao ? agHref(agenda.visao, agenda.ref || new Date()) : '#/agenda';

function agEventoDesenhar(){
  const ev = agenda.ev, f = ev.f;
  const volta = ev.esc && !ev.novo ? `#/agenda/evento/${ev.id}` : agVolta();
  if (!ev.pode) return agEventoLeitura(volta);
  const pd = agenda.predef || [];
  $('#main').innerHTML = `<div class="evp">
    <a class="cab-voltar" href="${volta}" data-voltar${ev.esc && !ev.novo ? ' data-aba="Editar"' : ''}>${UI.ic('voltar', 'p')}${ev.esc && !ev.novo ? 'Escala' : 'Agenda'}</a>
    <h1 class="sr">${ev.novo ? 'Novo evento' : esc(f.titulo || 'Evento sem título')}</h1>
    <div class="evp-topo">
      <input id="ev-tit" class="evp-tit" placeholder="Título do evento" maxlength="160" value="${esc(f.titulo)}" oninput="agenda.ev.f.titulo=this.value" aria-label="Título">
      <span class="evp-acoes">
        ${agAtaBotao()}
        ${ev.novo ? '' : `<button class="btn perigo" onclick="agEventoExcluir()">Excluir</button>`}
        <button class="btn solid" id="ev-salvar" onclick="agEventoSalvar()">Salvar</button></span>
    </div>
    <div class="evp-cols">
      <div class="n-superficie evp-det">
    ${ev.esc ? escaForma() : `<div class="evp-quando">
      <input type="date" id="ev-data" value="${esc(f.data)}" onchange="agEvData(this.value)" aria-label="Data">
      <span id="ev-horas" ${f.dia_inteiro ? 'hidden' : ''}><input type="time" id="ev-hi" step="900" value="${esc(f.hi)}" onchange="agEvHora('hi',this.value)" aria-label="Início">
        <span class="ate">até</span><input type="time" id="ev-hf" step="900" value="${esc(f.hf)}" onchange="agEvHora('hf',this.value)" aria-label="Fim"></span>
      <span class="ate" id="ev-ate-d" ${f.data_fim || f.dia_inteiro ? '' : 'hidden'}>até</span>
      <input type="date" id="ev-data-fim" value="${esc(f.data_fim || f.data)}" ${f.data_fim || f.dia_inteiro ? '' : 'hidden'} onchange="agenda.ev.f.data_fim=this.value;agEvFolga()" aria-label="Último dia">
      <label class="check"><input type="checkbox" id="ev-dia" ${f.dia_inteiro ? 'checked' : ''} onchange="agEvDiaInteiro(this.checked)"> <span>Dia inteiro</span></label>
      <select id="ev-rep" onchange="agenda.ev.f.recorrencia=this.value;document.getElementById('ev-rep-ate').hidden=this.value==='Única'" aria-label="Repetição">
        ${AG_REPETE.map(([k, l]) => `<option value="${k}" ${f.recorrencia === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span id="ev-rep-ate" ${f.recorrencia === 'Única' ? 'hidden' : ''}><span class="ate">até</span><input type="date" value="${esc(f.repetir_ate)}"
        onchange="agenda.ev.f.repetir_ate=this.value" aria-label="Repetir até"></span>
    </div>`}
    <p class="n-nota atencao evp-folga" id="ev-folga" role="status" hidden></p>
        ${pd.length ? `<div class="evp-lin">${ic('agenda')}<select id="ev-pd" onchange="agAplicarPredefinido(this.value)" aria-label="Evento predefinido">
          <option value="">Sem evento predefinido</option>${pd.map(p => `<option value="${esc(p.id)}" ${f.predefinido_id === p.id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
          ${dica('Preenche duração, local, convidados e notificações.', 'Sobre o evento predefinido')}</div>` : ''}
        <div class="evp-lin">${ic('local')}<div class="evp-local">
          ${(agenda.espacos || []).length ? `<select id="ev-esp" onchange="agenda.ev.f.espaco_id=this.value;document.getElementById('ev-local').hidden=!!this.value" aria-label="Sala">
            <option value="">Outro local</option>${agenda.espacos.map(e => `<option value="${e.id}" ${String(f.espaco_id) === String(e.id) ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</select>` : ''}
          <input id="ev-local" placeholder="Local" value="${esc(f.local)}" ${f.espaco_id ? 'hidden' : ''} oninput="agenda.ev.f.local=this.value" aria-label="Local"></div></div>
        <div id="ag-labbio-consulta">${agConsultaLabbioHTML(ev)}</div>
        <div class="evp-lin">${ic('video')}<input id="ev-meet" type="url" placeholder="Link da chamada (Meet)" value="${esc(f.meet_url)}" oninput="agenda.ev.f.meet_url=this.value" aria-label="Link da chamada">
          <a class="btn ghost mini" href="https://meet.google.com/new" target="_blank" rel="noopener">Criar no Meet</a></div>
        <div class="evp-lin top">${ic('sino')}<div class="evp-lemb" id="ev-lemb">${agLembretesHTML()}</div></div>
        <div class="evp-lin">${ic('eye')}<select id="ev-vis" onchange="agenda.ev.f.visibilidade=this.value" aria-label="Visibilidade">
          ${Object.entries(AG_VIS).map(([k, l]) => `<option value="${k}" ${f.visibilidade === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <span class="evp-cores" role="group" aria-label="Cor">${['', ...AG_CORES].map(c => `<button type="button" class="${(f.cor || '') === c ? 'on' : ''}"
            style="--cc:${c || 'transparent'}" title="${c ? 'Cor ' + c : 'Cor do tipo'}" aria-label="${c ? 'Cor ' + c : 'Cor do tipo'}" onclick="agEvCor('${c}', this)">${c ? '' : 'A'}</button>`).join('')}</span></div>
        <div class="evp-lin top">${ic('texto')}<textarea id="ev-desc" rows="6" placeholder="Descrição" oninput="agenda.ev.f.descricao=this.value" aria-label="Descrição">${esc(f.descricao)}</textarea></div>
        ${ev.novo ? '' : `<p class="evp-rodape">${ev.numero ? `EVT-${String(ev.numero).padStart(3, '0')}. ` : ''}Organização: ${esc(ev.organizador || 'não informada')}.${ev.via ? ` Última mudança ${viaConector({ via_conector: ev.via })}.` : ''}
          <a href="${esc(agLinkGoogle())}" target="_blank" rel="noopener">Adicionar ao Google Agenda</a></p>`}
        ${ev.esc ? '' : agRsvpHTML()}
      </div>
      <aside class="n-superficie evp-conv">
        <h2>Convidados <span class="n" id="ev-conv-n"></span></h2>
        <div class="evp-add"><input id="ev-busca" placeholder="Pessoa, grupo ou e-mail" autocomplete="off" oninput="agBuscaConv(this.value)"
          onkeydown="if(event.key==='Enter'){event.preventDefault();agAddPrimeiro()}" aria-label="Adicionar convidados">
          <div class="evp-res" id="ev-res" hidden></div></div>
        <div id="ev-conv-lista"></div>
        ${ev.esc ? '' : `<div class="evp-disp"><div class="evp-disp-topo"><div class="n-tit"><h3>Disponibilidade</h3>${UI.info('O horário escolhido na faixa passa a ser o início do evento.', 'Sobre a disponibilidade')}</div>
          <button class="btn ghost mini" onclick="agProximoLivre()">Próximo horário livre</button></div>
          <div id="ev-disp">${UI.esqueleto(2)}</div></div>`}
      </aside>
    </div></div>`;
  agConvDesenhar();
  agEvFolga(); agDispCarregar();
}

/* ---------- a leitura, para quem foi convidado ---------- */
function agEventoLeitura(volta){
  const ev = agenda.ev, f = ev.f;
  const quando = (f.data_fim && f.data_fim !== f.data ? `${agCap(agDataLonga(f.data))} a ${agDataLonga(f.data_fim)}` : agCap(agDataLonga(f.data, true)))
    + (f.dia_inteiro ? '' : `, ${f.hi} a ${f.hf}`);
  const esp = (agenda.espacos || []).find(e => String(e.id) === String(f.espaco_id))?.nome;
  const conv = [...ev.conv];
  const conta = k => conv.filter(([, v]) => v.resposta === k).length + ev.ext.filter(x => x.resposta === k).length;
  $('#main').innerHTML = cabecalho({ espaco:'Agenda', titulo:f.titulo || '(sem título)', voltar:['Agenda', volta],
      h1Attrs:ev.cancelado ? 'class="riscado"' : '', meta:[ev.cancelado ? UI.estado('cancelado', 'Cancelado') : ''], acoes:agAtaBotao() }) + `<div class="evp leitura">
    <div class="evp-cols"><div class="n-superficie evp-det">
      ${agRsvpHTML()}
      <div class="evp-lin">${ic('relogio')}<span>${esc(quando)}${f.recorrencia !== 'Única' ? `<span class="evp-sub">${esc(AG_REPETE.find(r => r[0] === f.recorrencia)?.[1] || f.recorrencia)}</span>` : ''}</span></div>
      ${esp || f.local ? `<div class="evp-lin">${ic('local')}<span>${esc(esp || f.local)}</span></div>` : ''}
      <div id="ag-labbio-consulta">${agConsultaLabbioHTML(ev)}</div>
      ${f.meet_url ? `<div class="evp-lin">${ic('video')}<a class="btn solid mini" href="${esc(f.meet_url)}" target="_blank" rel="noopener">Entrar na chamada</a>
        <span class="evp-sub">${esc(f.meet_url.replace(/^https?:\/\//, ''))}</span></div>` : ''}
      ${f.lembretes.length ? `<div class="evp-lin">${ic('sino')}<span>${f.lembretes.map(agRotuloLembrete).join(', ')}</span></div>` : ''}
      <div class="evp-lin">${ic('eye')}<span>${AG_VIS[f.visibilidade]}</span></div>
      ${f.descricao ? `<div class="evp-lin top">${ic('texto')}<div class="evp-desc">${esc(f.descricao)}</div></div>` : ''}
      <p class="evp-rodape">${ev.numero ? `EVT-${String(ev.numero).padStart(3, '0')}. ` : ''}Organização: ${esc(ev.organizador || 'não informada')}.${ev.via ? ` Última mudança ${viaConector({ via_conector: ev.via })}.` : ''}
        <a href="${esc(agLinkGoogle())}" target="_blank" rel="noopener">Adicionar ao Google Agenda</a></p>
    </div>
    <aside class="n-superficie evp-conv"><h2>Convidados <span class="n">${conv.length + ev.ext.length}</span></h2>
      <p class="evp-sub">${[['vou', 'sim'], ['talvez', 'talvez'], ['nao', 'não'], ['pendente', 'aguardando']].map(([k, l]) => conta(k) ? `${conta(k)} ${l}` : '').filter(Boolean).join(', ')}</p>
      ${[...ev.grupos].map(g => agGrupoLinha(g, false)).join('')}
      ${conv.map(([r, v]) => agConvLinha(r, v, false)).join('')}
      ${ev.ext.map(x => agExtLinha(x, false)).join('')}</aside></div></div>`;
}
/* A resposta de quem foi convidado — organizador não responde. */
function agRsvpHTML(){
  const ev = agenda.ev;
  if (ev.novo || !ev.minha || ev.cancelado || ev.dono === agEu()) return '';
  return `<div class="evp-rsvp${ev.minha === 'pendente' ? ' espera' : ''}"><span>Sua resposta</span><div class="n-recorte" role="group" aria-label="Resposta">${['vou', 'talvez', 'nao'].map(r =>
    `<button class="${ev.minha === r ? 'on' : ''}" aria-pressed="${ev.minha === r}" onclick="agResponder('${r}')">${AG_RESP[r][0]}</button>`).join('')}</div></div>`;
}
async function agResponder(r){
  const { data, error } = await sb.rpc('agenda_responder', { p_id: agenda.ev.id, p_resposta: r });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível responder'), true);
  agenda.ev.minha = r; const eu = agenda.ev.conv.get(agEu()); if (eu) eu.resposta = r;
  toast(`Resposta registrada: ${AG_RESP[r][0]}.`); agEventoDesenhar();
}
function agLinkGoogle(){
  const f = agenda.ev.f, dia = s => String(s || '').replace(/-/g, '');
  const p = new URLSearchParams({ action:'TEMPLATE', text: f.titulo || 'Evento' });
  if (f.dia_inteiro){ const fim = dataHora(f.data_fim || f.data, 12*60); fim.setDate(fim.getDate() + 1); p.set('dates', `${dia(f.data)}/${dia(isoDia(fim))}`); }
  else { p.set('dates', `${dia(f.data)}T${f.hi.replace(':', '')}00/${dia(f.data_fim || f.data)}T${f.hf.replace(':', '')}00`); p.set('ctz', 'America/Sao_Paulo'); }
  const esp = (agenda.espacos || []).find(e => String(e.id) === String(f.espaco_id))?.nome;
  if (esp || f.local) p.set('location', esp || f.local);
  const det = [f.descricao, f.meet_url].filter(Boolean).join('\n\n'); if (det) p.set('details', det);
  return 'https://calendar.google.com/calendar/render?' + p.toString();
}

/* ---------- os campos ---------- */
function agEvData(v){
  const f = agenda.ev.f, dur = f.data_fim ? (dataHora(f.data_fim, 0) - dataHora(f.data, 0)) / 864e5 : 0;
  f.data = v;
  if (dur > 0){ const d = dataHora(v, 720); d.setDate(d.getDate() + dur); f.data_fim = isoDia(d); const x = $('#ev-data-fim'); if (x) x.value = f.data_fim; }
  agEvFolga(); agDispCarregar();
}
/* só no que ainda vai acontecer: na data passada não há o que mudar */
function agEvFolga(){ const f = agenda.ev.f, ate = f.data_fim > f.data ? f.data_fim : f.data; if (ate >= hojeISO()) avisarFolga('ev-folga', f.data, ate); else $('#ev-folga').hidden = true; }
function agEvHora(k, v){
  const f = agenda.ev.f;
  if (k === 'hi'){ const dur = hhmmMin(f.hf) - hhmmMin(f.hi); f.hi = v; f.hf = minHHMM(Math.min(hhmmMin(v) + Math.max(dur, 15), 24*60 - 1)); $('#ev-hf').value = f.hf; }
  else f.hf = v;
  agDispDesenhar();
}
function agEvDiaInteiro(on){
  const f = agenda.ev.f; f.dia_inteiro = on;
  $('#ev-horas').hidden = on; $('#ev-data-fim').hidden = !on && !f.data_fim; $('#ev-ate-d').hidden = !on && !f.data_fim;
  if (on && !f.data_fim) f.data_fim = '';
  agDispDesenhar();
}
function agEvCor(c, bt){ agenda.ev.f.cor = c; bt.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === bt)); }
function agLembretesHTML(){
  const l = agenda.ev.f.lembretes;
  return l.map((m, i) => `<span class="evp-lemb-l">E-mail e notificação: <select onchange="agenda.ev.f.lembretes[${i}]=+this.value" aria-label="Notificação">
      ${[...new Set([...AG_LEMBRETES, m])].sort((a, b) => a - b).map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${agRotuloLembrete(x)}</option>`).join('')}</select>
      ${ibtn('x', 'Remover a notificação', `agenda.ev.f.lembretes.splice(${i},1);document.getElementById('ev-lemb').innerHTML=agLembretesHTML()`, 'sm')}</span>`).join('')
    + (l.length < 5 ? `<button type="button" class="evp-link" onclick="agenda.ev.f.lembretes.push(${l.length ? 1440 : 30});document.getElementById('ev-lemb').innerHTML=agLembretesHTML()">Adicionar notificação</button>` : '');
}
async function agAplicarPredefinido(id, silencioso){
  const ev = agenda.ev, f = ev.f, pd = (agenda.predef || []).find(p => p.id === id);
  /* a escala de um evento que já existe fica; no novo, vem e vai com o predefinido */
  if (ev.novo && ev.esc && !pd?.escala) delete ev.esc;
  if (pd?.escala && !ev.esc){
    if (ev.serie){ agEventoDesenhar(); return toast('Um evento que se repete não tem escala. Crie um evento novo.', true); }
    if (!await agEscalaCarregar() || agenda.ev !== ev) return;
  }
  f.predefinido_id = id || '';
  if (!pd){ if (!silencioso) agEventoDesenhar(); return; }
  if (!f.titulo || (agenda.predef || []).some(p => f.titulo === (p.titulo || p.nome))) f.titulo = pd.titulo || pd.nome;
  f.dia_inteiro = !!pd.dia_inteiro;
  if (pd.hora_inicio) f.hi = pd.hora_inicio.slice(0, 5);
  if (!f.dia_inteiro) f.hf = minHHMM(Math.min(hhmmMin(f.hi) + (pd.duracao_min || 60), 24*60 - 1));
  if (pd.local) f.local = pd.local;
  if (pd.espaco_id) f.espaco_id = String(pd.espaco_id);
  if (pd.meet_url) f.meet_url = pd.meet_url;
  if (pd.descricao && !f.descricao) f.descricao = pd.descricao;
  f.visibilidade = pd.visibilidade || f.visibilidade;
  f.lembretes = [...(pd.lembretes || [])];
  if (pd.recorrencia && pd.recorrencia !== 'Única') f.recorrencia = pd.recorrencia;
  agConvidadosDoPredefinido(pd).obrigatorios.forEach(r => { if (!ev.conv.has(r)) ev.conv.set(r, { nome: nomeDe(r), opcional:false, resposta:'pendente' }); });
  (pd.grupos || []).forEach(id => { const g = grupoPorId(id); if (g) ev.grupos.add(g.nome); });
  if (pd.escala && !ev.esc){ ev.esc = escaNova(f, ev.comHora || !!pd.hora_inicio || !ev.novo); escaSincronizar(); }
  if (!silencioso) agEventoDesenhar();
}

/* ---------- convidados ---------- */
function agConvLinha(r, v, pode){
  const m = (state.membros || []).find(x => x.registro === r) || { registro:r, nome:v.nome };
  const [rot, est] = AG_RESP[v.resposta || 'pendente'] || AG_RESP.pendente;
  return `<div class="evp-p">${avatarFoto(m, 32, 11)}
    <span class="tx"><span class="nm">${esc(m.nome)}</span><span class="sb">${r === agenda.ev.dono ? 'Organiza' : UI.estado(est, rot) + (v.opcional ? '<span>opcional</span>' : '')}</span></span>
    ${pode && r !== agenda.ev.dono ? `<button type="button" class="evp-op" onclick="agConvOpcional(${r})">${v.opcional ? 'Tornar obrigatório' : 'Tornar opcional'}</button>
      ${ibtn('x', 'Remover ' + esc(m.nome), `agConvTirar(${r})`, 'sm')}` : ''}</div>`;
}
function agExtLinha(x, pode, i){
  const [rot, est] = AG_RESP[x.resposta || 'pendente'] || AG_RESP.pendente;
  return `<div class="evp-p"><span class="evp-av">${esc((x.nome || x.email || '?').slice(0, 2).toUpperCase())}</span>
    <span class="tx"><span class="nm">${esc(x.nome || x.email)}</span><span class="sb">${UI.estado(est, rot)}<span>${x.nome && x.email ? esc(x.email) + ', ' : ''}externo</span></span></span>
    ${pode ? ibtn('x', 'Remover ' + esc(x.email), `agenda.ev.ext.splice(${i},1);agConvDesenhar()`, 'sm') : ''}</div>`;
}
/* Um grupo ligado ao evento (2.31.1): todos os dele são convidados e,
   num evento que se repete, quem entrar no grupo passa a ser convidado
   das próximas ocorrências. Desligado sai dos convites sozinho. */
function agGrupoLinha(nome, pode){
  const n = membrosDoGrupo(nome).length, rep = agenda.ev.f.recorrencia !== 'Única';
  return `<div class="evp-p"><span class="evp-av">${ic('users')}</span>
    <span class="tx"><span class="nm">${esc(nome)}</span><span class="sb quebra">Grupo, ${n} pessoa${n === 1 ? '' : 's'}</span></span>${rep ? UI.info('Quem entrar no grupo é convidado para as próximas ocorrências.', `Sobre o grupo ${nome}`) : ''}
    ${pode ? ibtn('x', 'Desvincular ' + esc(nome) + ', mantendo os convidados', `agGrupoTirar(${esc(JSON.stringify(nome))})`, 'sm') : ''}</div>`;
}
function agGrupoTirar(nome){ agenda.ev.grupos.delete(nome); agConvDesenhar(); }
/* O grupo ligado em que a pessoa está, se houver: tirá-la sozinha não
   adianta, o banco a convida de novo pelo grupo. */
function agGrupoDe(r){
  return [...agenda.ev.grupos].find(g => membrosDoGrupo(g).some(x => x.registro === r)) || null;
}
function agConvDesenhar(){
  const ev = agenda.ev, conv = [...ev.conv].sort(([a], [b]) => (b === ev.dono) - (a === ev.dono) || nomeDe(a).localeCompare(nomeDe(b), 'pt-BR'));
  const n = $('#ev-conv-n'); if (n) n.textContent = conv.length + ev.ext.length;
  const el = $('#ev-conv-lista'); if (!el) return;
  el.innerHTML = [...ev.grupos].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(g => agGrupoLinha(g, true)).join('')
    + conv.map(([r, v]) => agConvLinha(r, v, true)).join('') + ev.ext.map((x, i) => agExtLinha(x, true, i)).join('');
  agDispDesenhar();
}
function agConvOpcional(r){ const v = agenda.ev.conv.get(r); v.opcional = !v.opcional; agConvDesenhar(); }
function agConvTirar(r){
  const g = agGrupoDe(r);
  if (g) return toast(`${nomeDe(r)} está no grupo ${g}. Desvincule o grupo para remover a pessoa.`, true);
  agenda.ev.conv.delete(r); agConvDesenhar(); agDispCarregar();
}
function agOpcoesConv(q){
  const t = norm(q).trim(); if (!t) return [];
  const ev = agenda.ev, out = [];
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(q.trim()) && !ev.ext.some(x => x.email === q.trim().toLowerCase()))
    out.push({ tipo:'email', id:q.trim().toLowerCase(), rot:q.trim(), sub:'Convidado externo, por e-mail' });
  gruposDaEquipe().filter(g => norm(g).includes(t) && !ev.grupos.has(g)).slice(0, 4).forEach(g => {
    const n = membrosDoGrupo(g).filter(m => !ev.conv.has(m.registro)).length;
    out.push({ tipo:'grupo', id:g, rot:g, sub: n ? `Grupo, mais ${n} pessoa${n === 1 ? '' : 's'}` : 'Grupo, todos já convidados' });
  });
  (state.membros || []).filter(m => ['Ativo', 'Em pausa / avaliação', 'Sob demanda'].includes(m.status) && !ev.conv.has(m.registro)
    && (norm(m.nome).includes(t) || norm(m.email_nro || '').includes(t))).slice(0, 7)
    .forEach(m => out.push({ tipo:'pessoa', id:m.registro, rot:m.nome, sub:m.cargo || m.departamento || '', m }));
  return out;
}
function agBuscaConv(q){
  const el = $('#ev-res'), op = agOpcoesConv(q);
  agenda.ev.busca = q; agenda.ev.opcoes = op;
  el.hidden = !q.trim();
  el.innerHTML = op.map((o, i) => `<button type="button" onmousedown="event.preventDefault()" onclick="agAddConv(${i})">
      ${o.m ? avatarFoto(o.m, 24, 9) : `<span class="ic-o">${ic(o.tipo === 'grupo' ? 'users' : 'email')}</span>`}
      <span class="tx"><span class="nm">${esc(o.rot)}</span><span class="sb">${esc(o.sub)}</span></span></button>`).join('')
    || '<p class="evp-sub">Nenhuma pessoa ou grupo encontrado.</p>';
}
function agAddPrimeiro(){ if ((agenda.ev.opcoes || []).length) agAddConv(0); }
function agAddConv(i){
  const ev = agenda.ev, o = ev.opcoes[i]; if (!o) return;
  if (o.tipo === 'pessoa') ev.conv.set(o.id, { nome:o.rot, opcional:false, resposta:'pendente' });
  if (o.tipo === 'grupo'){
    ev.grupos.add(o.id);
    membrosDoGrupo(o.id).forEach(m => { if (!ev.conv.has(m.registro)) ev.conv.set(m.registro, { nome:m.nome, opcional:false, resposta:'pendente' }); });
  }
  if (o.tipo === 'email') ev.ext.push({ email:o.id, nome:'', resposta:'pendente' });
  const b = $('#ev-busca'); b.value = ''; $('#ev-res').hidden = true; b.focus();
  agConvDesenhar(); agDispCarregar();
}

/* ---------- disponibilidade: a ocupação de cada convidado no dia ---------- */
const AG_D0 = 0, AG_D1 = 24;
async function agDispCarregar(){
  const ev = agenda.ev, el = $('#ev-disp'); if (!el) return;
  const regs = [...ev.conv.keys()];
  const de = dataHora(ev.f.data, 0), ate = new Date(de.getTime() + 864e5);
  if (!agenda.agendas) await sb.from('portal_agendas').select('registro,conectado,ativo,expediente_inicio,expediente_fim,dias_uteis')
    .then(r => { agenda.agendas = {}; (r.data || []).forEach(a => agenda.agendas[a.registro] = a); }, () => { agenda.agendas = {}; });
  const { data, error } = await sb.rpc('portal_agenda_ocupacao', { p_registros: regs, p_de: de.toISOString(), p_ate: ate.toISOString() });
  ev.ocup = {}; regs.forEach(r => ev.ocup[r] = []);
  if (!error) (data || []).forEach(b => (ev.ocup[b.registro] ||= []).push({ i:new Date(b.inicio).getTime(), f:new Date(b.fim).getTime(), t:b.titulo, o:b.origem }));
  ev.ocupDia = ev.f.data; ev.ocupErro = error?.message || null;
  agDispDesenhar();
}
function agDispDesenhar(){
  const ev = agenda.ev, el = $('#ev-disp'); if (!el || !ev.ocup) return;
  const pct = m => ((m - AG_D0 * 60) / ((AG_D1 - AG_D0) * 60)) * 100;
  const d0 = dataHora(ev.f.data, 0).getTime();
  const selI = ev.f.dia_inteiro ? AG_D0 * 60 : hhmmMin(ev.f.hi), selF = ev.f.dia_inteiro ? AG_D1 * 60 : hhmmMin(ev.f.hf);
  const linha = r => {
    const blocos = (ev.ocup[r] || []).filter(b => !(agenda.ev.id && b.o === 'soma' && b.t === ev.orig?.titulo && ev.ocupDia === ev.orig?.data));
    const conflito = blocos.some(b => b.i < d0 + selF * 6e4 && b.f > d0 + selI * 6e4);
    return `<div class="evd-l${conflito ? ' ocupado' : ''}"><span class="evd-n" title="${esc(nomeDe(r))}">${esc(primeiroNome(nomeDe(r)))}${conflito ? '<span class="sr">, ocupado neste horário</span>' : ''}</span>
      <span class="evd-t">${blocos.map(b => { const a = Math.max(AG_D0 * 60, (b.i - d0) / 6e4), z = Math.min(AG_D1 * 60, (b.f - d0) / 6e4);
        return z > a ? `<i class="${b.o || ''}" style="left:${pct(a)}%;width:${pct(z) - pct(a)}%" title="${esc(b.t || 'Ocupado')}"></i>` : ''; }).join('')}</span></div>`;
  };
  const regs = [...ev.conv.keys()];
  el.innerHTML = `<div class="evd" onclick="agDispClique(event)">
    <div class="evd-regua">${Array.from({ length: AG_D1 - AG_D0 + 1 }, (_, i) => i % 2 === 0 ? `<span style="left:${pct((AG_D0 + i) * 60)}%">${AG_D0 + i}h</span>` : '').join('')}</div>
    <div class="evd-corpo">${regs.map(linha).join('')}
      <div class="evd-sel" style="--i:${pct(selI) / 100};--l:${(pct(selF) - pct(selI)) / 100}"></div></div></div>
    <p class="evp-sub">${esc(agCap(agDataLonga(ev.f.data)))}.${ev.ocupErro ? ' Sem dados de ocupação.' : ''}</p>`;
}
function agDispClique(e){
  const corpo = e.currentTarget.querySelector('.evd-corpo'), r = corpo.getBoundingClientRect();
  const nomes = corpo.querySelector('.evd-t'); if (!nomes) return;
  const t = nomes.getBoundingClientRect();
  if (e.clientX < t.left) return;
  const m = Math.round(((e.clientX - t.left) / t.width * (AG_D1 - AG_D0) * 60 + AG_D0 * 60) / 15) * 15;
  const f = agenda.ev.f; if (f.dia_inteiro) return;
  const dur = hhmmMin(f.hf) - hhmmMin(f.hi);
  f.hi = minHHMM(m); f.hf = minHHMM(Math.min(m + dur, 24*60 - 1));
  $('#ev-hi').value = f.hi; $('#ev-hf').value = f.hf; agDispDesenhar();
}
/* Varre a agenda: cada clique traz o próximo horário em que todos os
   obrigatórios estão livres, depois do último sugerido, a qualquer hora
   do dia, nos dez dias seguintes. Recomeça de agora quando mudam os
   participantes, a duração ou a data/hora escolhida. */
async function agProximoLivre(){
  const ev = agenda.ev, f = ev.f;
  const dur = f.dia_inteiro ? 60 : Math.max(15, hhmmMin(f.hf) - hhmmMin(f.hi));
  const regs = [...ev.conv].filter(([, v]) => !v.opcional).map(([r]) => r).sort((a, b) => a - b);
  const s0 = ev.sug, chave = regs.join() + '|' + dur;
  const segue = s0 && s0.chave === chave && s0.data === f.data && s0.hi === f.hi;
  const de = segue ? new Date(s0.fim) : new Date();
  const ate = new Date(de.getTime() + 10 * 864e5);
  const { data, error } = await sb.rpc('portal_agenda_ocupacao', { p_registros: regs, p_de: de.toISOString(), p_ate: ate.toISOString() });
  if (error) return toast('Não foi possível consultar a disponibilidade.', true);
  const blocos = (data || []).map(b => [new Date(b.inicio).getTime(), new Date(b.fim).getTime()]);
  const passo = 15 * 6e4, dia0 = new Date(de); dia0.setHours(0, 0, 0, 0);
  for (let a = dia0.getTime(); a < ate.getTime(); a += passo){
    if (a < de.getTime() || a < Date.now()) continue;
    const z = a + dur * 6e4;
    if (blocos.some(([i, fb]) => i < z && fb > a)) continue;
    const ini = new Date(a), fimD = new Date(z);
    if (fimD.getDate() !== ini.getDate()) continue;
    const iso = isoDia(ini), m = ini.getHours() * 60 + ini.getMinutes();
    f.data = iso; f.dia_inteiro = false; f.hi = minHHMM(m); f.hf = minHHMM(m + dur);
    ev.sug = { chave, data: f.data, hi: f.hi, fim: z };
    agEventoDesenhar(); toast(`Todos livres: ${fmtD(iso)}, ${f.hi}.`); return;
  }
  toast('Nenhum horário comum nos próximos 10 dias.', true);
}

/* ---------- salvar e excluir ---------- */
function agPayload(){
  const ev = agenda.ev, f = ev.f, o = ev.orig || {};
  const p = {};
  const deEscala = ['data', 'data_fim', 'dia_inteiro', 'hi', 'hf', 'recorrencia', 'repetir_ate'];   /* com escala, quem diz é ela */
  const muda = k => !(ev.esc && deEscala.includes(k)) && (ev.novo || JSON.stringify(f[k]) !== JSON.stringify(o[k]));
  if (muda('titulo')) p.titulo = f.titulo.trim();
  if (muda('data')) p.data = f.data;
  if (muda('dia_inteiro') || muda('hi') || muda('hf')){
    if (f.dia_inteiro){ p.dia_inteiro = true; p.hora_inicio = ''; p.hora_fim = ''; }
    else { p.hora_inicio = f.hi; p.hora_fim = f.hf; }
  }
  if (muda('data_fim') || muda('dia_inteiro')) p.data_fim = f.data_fim && f.data_fim > f.data ? f.data_fim : '';
  if (muda('recorrencia')) p.recorrencia = f.recorrencia;
  if (muda('repetir_ate') || muda('recorrencia')) p.repetir_ate = f.recorrencia === 'Única' ? '' : f.repetir_ate;
  if (muda('local') || muda('espaco_id')){ p.local = f.espaco_id ? '' : f.local; p.espaco_id = f.espaco_id || ''; }
  if (muda('meet_url')) p.meet_url = f.meet_url.trim();
  if (muda('descricao')) p.descricao = f.descricao;
  if (muda('visibilidade')) p.visibilidade = f.visibilidade;
  if (muda('cor')) p.cor = f.cor;
  if (muda('predefinido_id')) p.predefinido_id = f.predefinido_id;
  if (muda('lembretes')) p.lembretes = [...new Set(f.lembretes)];
  const convAgora = JSON.stringify([...ev.conv].map(([r, v]) => [r, v.opcional]).sort());
  if (ev.novo || convAgora !== ev.convOrig || JSON.stringify([...ev.grupos].sort()) !== ev.gruposOrig){
    p.obrigatorios = [...ev.conv].filter(([, v]) => !v.opcional).map(([r]) => r);
    p.opcionais = [...ev.conv].filter(([, v]) => v.opcional).map(([r]) => r);
    p.grupos = [...ev.grupos].map(n => grupoPorNome(n)?.id).filter(Boolean);
  }
  if (ev.novo || JSON.stringify(ev.ext.map(x => x.email).sort()) !== ev.extOrig) p.externos = ev.ext.map(x => ({ email:x.email, nome:x.nome }));
  return p;
}
async function agEventoSalvar(){
  const ev = agenda.ev, f = ev.f;
  const erroEscala = ev.esc && escaErro(); if (erroEscala) return toast(erroEscala, true);
  if (!f.data) return toast('Escolha a data.', true);
  if (!ev.esc && !f.dia_inteiro && hhmmMin(f.hf) <= hhmmMin(f.hi) && !(f.data_fim > f.data)) return toast('O fim precisa ser depois do início.', true);
  const p = agPayload();
  const escMudou = ev.esc && JSON.stringify(escaPayload()) !== ev.escOrig;
  if (!ev.novo && !Object.keys(p).length && !escMudou){ toast('Nenhuma alteração.'); return; }
  const outros = ev.conv.size + ev.ext.length > 1;
  let escolha = { aplicar:'este', notificar:true };
  if (!ev.novo){ escolha = await agPerguntarSalvar({ serie: ev.serie && !('recorrencia' in p), convidados: outros, verbo:'Salvar' }); if (!escolha) return; }
  Object.assign(p, { notificar: escolha.notificar, aplicar: escolha.aplicar });
  if (!ev.novo) p.id = ev.id;
  const b = $('#ev-salvar'); if (b){ b.disabled = true; b.textContent = 'Salvando…'; }
  const { data, error } = ev.esc ? await sb.rpc('escala_evento_salvar', { p:{ evento:p, escala:escaPayload() } }) : await sb.rpc('agenda_evento_salvar', { p });
  if (b){ b.disabled = false; b.textContent = 'Salvar'; }
  const msg = { dias:'Verifique a data e os horários de cada dia.', dias_repetidos:'Há dois horários que se cruzam no mesmo dia.', colunas:'Dê um nome a cada coluna da escala.', passo:'Escolha horários mais longos: a escala passou do limite.', data:'Escolha a data.', horario:'O fim precisa ser depois do início.', recorrencia:'Repetição inválida.', cor:'Cor inválida.' };
  if (error || data?.status !== 'ok') return toast(msg[data?.campo] || motivoRPC(data, error, 'Não foi possível salvar'), true);
  if (ev.esc && data.fora) setTimeout(() => toast(`${data.fora} ${data.fora === 1 ? 'confirmação ficou' : 'confirmações ficaram'} fora dos horários novos.`), 3200);
  const convidou = ev.novo ? (data.convidados || 1) - 1 + ev.ext.length : (data.entraram || 0);
  toast(ev.novo ? (convidou && escolha.notificar ? `Evento criado. Convite enviado a ${convidou} pessoa${convidou === 1 ? '' : 's'}.` : 'Evento criado.')
    : data.mudou?.length && escolha.notificar && outros ? 'Evento salvo. Convidados avisados.' : 'Evento salvo.');
  location.hash = ev.esc ? `#/agenda/evento/${data.id}` : agHref(agenda.visao || (agMovel() ? 'dia' : 'semana'), dataHora(f.data, 720));
}
async function agEventoExcluir(){
  const ev = agenda.ev;
  const outros = ev.conv.size + ev.ext.length > 1;
  const escolha = ev.serie || outros ? await agPerguntarSalvar({ serie: ev.serie, convidados: outros, verbo:'Excluir' })
    : (await confirma('Excluir o evento?', 'Excluir')) && { aplicar:'este', notificar:true };
  if (!escolha) return;
  const { data, error } = await sb.rpc('agenda_evento_excluir', { p: { id: ev.id, aplicar: escolha.aplicar, notificar: escolha.notificar } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível excluir'), true);
  toast(data.eventos > 1 ? `${data.eventos} eventos excluídos.` : 'Evento excluído.');
  location.hash = agHref(agenda.visao || 'semana', agenda.ref || dataHora(ev.f.data, 720));
}

/* ============================================================
   CONFIGURAÇÕES — #/agenda/config[/predefinidos|google]
   ============================================================ */
async function agConfig(aba){
  aba = ['predefinidos', 'google'].includes(aba) ? aba : '';
  $('#main').innerHTML = estado.carregando();
  agenda.predef = null; await agPreparar();
  const topo = cabecalho({ titulo:'Configurações da agenda', voltar:['Agenda', '#/agenda'] }) + `
    ${navNivel1([['', 'Geral', '#/agenda/config'], ['predefinidos', 'Eventos predefinidos', '#/agenda/config/predefinidos'],
      ['google', 'Google Agenda', '#/agenda/config/google']], aba, 'Configurações da agenda')}
    <div id="agc-corpo"></div>`;
  $('#main').innerHTML = topo;
  if (aba === 'predefinidos') return agCfgPredefinidos();
  if (aba === 'google') return agCfgGoogle();
  agCfgGeral();
}
function agCfgGeral(){
  const p = agenda.pref, l = [...(p.lembretes || [])];
  agenda._lembPadrao = l;
  $('#agc-corpo').innerHTML = !agEu() ? UI.nota('', 'Conta sem vínculo com uma ficha.') : `<div class="agc-grid">
    <div class="card"><div class="n-tit"><h3>E-mails da agenda</h3>${UI.info('Sem e-mail, os avisos continuam no portal.', 'Sobre os e-mails da agenda')}</div>
      <label class="check"><input type="checkbox" id="agc-emails" ${p.emails !== false ? 'checked' : ''}>
        <span>Convites, alterações, cancelamentos e lembretes</span></label></div>
    <div class="card"><div class="n-tit"><h3>Notificação padrão</h3>${UI.info('Vale para os eventos que você criar.', 'Sobre a notificação padrão')}</div>
      <div class="evp-lemb" id="agc-lemb">${agLembPadraoHTML()}</div></div>
    <div class="card"><div class="n-tit"><h3>Visão inicial</h3>${UI.info('No celular, a agenda abre sempre no dia.', 'Sobre a visão inicial')}</div>
      <div class="n-recorte" role="group" aria-label="Visão inicial">${[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['lista', 'Lista']].map(([k, lb]) =>
        `<button type="button" aria-pressed="${agLer('visao', 'semana') === k}" onclick="agGuardar('visao','${k}');this.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===this))">${lb}</button>`).join('')}</div></div>
  </div>
  <div class="acts"><button class="btn solid" onclick="agCfgSalvarGeral()">${ic('check')} Salvar</button></div>`;
}
function agLembPadraoHTML(){
  const l = agenda._lembPadrao;
  return l.map((m, i) => `<span class="evp-lemb-l"><select onchange="agenda._lembPadrao[${i}]=+this.value" aria-label="Notificação">
      ${AG_LEMBRETES.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${agRotuloLembrete(x)}</option>`).join('')}</select>
      ${ibtn('x', 'Remover', `agenda._lembPadrao.splice(${i},1);document.getElementById('agc-lemb').innerHTML=agLembPadraoHTML()`, 'sm')}</span>`).join('')
    + (l.length < 5 ? `<button type="button" class="evp-link" onclick="agenda._lembPadrao.push(30);document.getElementById('agc-lemb').innerHTML=agLembPadraoHTML()">Adicionar notificação</button>` : '');
}
async function agCfgSalvarGeral(){
  const d = { registro: agEu(), emails: $('#agc-emails').checked, lembretes: [...new Set(agenda._lembPadrao)], atualizado_em: new Date().toISOString() };
  const { error } = await sb.from('agenda_preferencias').upsert(d, { onConflict:'registro' });
  if (error) return toast('Não foi possível salvar: ' + error.message, true);
  agenda.pref = d; toast('Configurações salvas.');
}

/* ---------- eventos predefinidos ---------- */
function agCfgPredefinidos(){
  const lista = agenda.predef || [];
  const grupos = ids => (ids || []).map(id => grupoPorId(id)?.nome).filter(Boolean);
  $('#agc-corpo').innerHTML = `<div class="card"><div class="agc-topo">
      <div class="n-tit"><h3>Eventos predefinidos</h3>${UI.info('Preenchem duração, local, convidados e notificações de um evento novo.', 'Sobre os eventos predefinidos')}</div>
      ${podeGerir() ? `<button class="btn solid mini" onclick="agPdEditar()">${ic('plus')} Novo</button>` : ''}</div>
    ${lista.length ? `<div class="wrap"><table class="tabela trabalho"><thead><tr><th>Nome</th><th>Duração</th><th>Convidados</th><th>Notificações</th><th>Local</th><th></th></tr></thead>
      <tbody>${lista.map(p => `<tr class="${podeGerir() ? 'click' : ''}" ${podeGerir() ? `tabindex="0" onclick="agPdEditar('${p.id}')" onkeydown="if(event.key==='Enter')this.click()"` : ''}>
        <td class="nome"><span class="agc-pt" style="--cc:${esc(p.cor)}"></span>${esc(p.nome)}</td>
        <td>${p.escala ? 'Com escala' : p.dia_inteiro ? 'Dia inteiro' : (p.duracao_min >= 60 && p.duracao_min % 60 === 0 ? p.duracao_min / 60 + ' h' : p.duracao_min + ' min')}${p.hora_inicio ? ', ' + p.hora_inicio.slice(0, 5) : ''}</td>
        <td class="quebra">${p.todos ? 'Toda a equipe' : [...grupos(p.grupos), ...(p.convidados || []).map(r => primeiroNome(nomeDe(r)))].map(esc).join(', ') || '<span class="dim">ninguém</span>'}</td>
        <td>${(p.lembretes || []).map(agRotuloLembrete).join(', ') || '<span class="dim">nenhuma</span>'}</td>
        <td>${esc((agenda.espacos || []).find(e => e.id === p.espaco_id)?.nome || p.local || 'sem local')}</td>
        <td>${podeGerir() ? ic('chevron') : ''}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="vazio"><h3>Nenhum evento predefinido.</h3>${podeGerir() ? `<button class="btn solid" onclick="agPdEditar()">Novo evento predefinido</button>` : ''}</div>`}</div>`;
}
function agPdEditar(id){
  if (!podeGerir()) return;
  const p = (agenda.predef || []).find(x => x.id === id) || { nome:'', titulo:'', duracao_min:60, dia_inteiro:false, hora_inicio:null, local:'',
    espaco_id:null, meet_url:'', descricao:'', visibilidade:'convidados', cor:'#2DD4BF', todos:false, grupos:[], convidados:[], lembretes:[30], recorrencia:'Única', ordem:100 }; // auditar: ok, cor de dado ou de canvas, precisa ser literal
  agenda.pd = { id: p.id || null, grupos:new Set(p.grupos || []), pessoas:new Set(p.convidados || []), lembretes:[...(p.lembretes || [])], cor:p.cor };
  const ativos = (state.membros || []).filter(m => ['Ativo', 'Em pausa / avaliação'].includes(m.status)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  abreModal(`<h3>${p.id ? esc(p.nome) : 'Novo evento predefinido'}</h3>
    <div class="form-grid">
      <div class="fld"><label for="pd-nome">Nome</label><input id="pd-nome" maxlength="80" value="${esc(p.nome)}" placeholder="Reunião de gerência"></div>
      <div class="fld"><label for="pd-tit">Título padrão</label><input id="pd-tit" maxlength="160" value="${esc(p.titulo || '')}" placeholder="Igual ao nome"></div>
      <div class="fld"><label for="pd-dur">Duração (min)</label><input id="pd-dur" type="number" min="5" max="1440" step="5" value="${p.duracao_min}"></div>
      <div class="fld"><label for="pd-hora">Início sugerido</label><input id="pd-hora" type="time" step="900" value="${esc((p.hora_inicio || '').slice(0, 5))}"></div>
      <div class="fld full"><label class="check"><input type="checkbox" id="pd-dia" ${p.dia_inteiro ? 'checked' : ''}> <span>Dia inteiro</span></label></div>
      <div class="fld"><label for="pd-esp">Sala</label><select id="pd-esp"><option value="">Nenhuma</option>${(agenda.espacos || []).map(e =>
        `<option value="${e.id}" ${p.espaco_id === e.id ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></div>
      <div class="fld"><label for="pd-local">Outro local</label><input id="pd-local" value="${esc(p.local || '')}"></div>
      <div class="fld full"><label for="pd-meet">Link da chamada</label><input id="pd-meet" type="url" value="${esc(p.meet_url || '')}"></div>
      <div class="fld"><label for="pd-vis">Visibilidade</label><select id="pd-vis">${Object.entries(AG_VIS).map(([k, l]) =>
        `<option value="${k}" ${p.visibilidade === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="fld"><label for="pd-rep">Repetição</label><select id="pd-rep">${AG_REPETE.map(([k, l]) =>
        `<option value="${k}" ${p.recorrencia === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="fld full"><label>Cor</label><span class="evp-cores" id="pd-cores">${AG_CORES.map(c => `<button type="button" class="${p.cor === c ? 'on' : ''}"
        style="--cc:${c}" aria-label="Cor ${c}" onclick="agenda.pd.cor='${c}';this.parentElement.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===this))"></button>`).join('')}</span></div>
      <div class="fld full"><label>Notificações</label><div class="evp-lemb" id="pd-lemb">${agPdLembHTML()}</div></div>
      <div class="fld full"><div class="n-tit"><span class="n-rot">Convidados</span>${UI.info('Um grupo inclui os grupos abaixo dele. Use Ctrl ou Cmd para marcar várias pessoas.', 'Sobre os convidados')}</div>
        <label class="check"><input type="checkbox" id="pd-todos" ${p.todos ? 'checked' : ''}> <span>Toda a equipe ativa</span></label>
        <div class="n-escolhas varias" role="group" aria-label="Grupos">${(state.grupos || []).map(g => `<button type="button" class="n-escolha" aria-pressed="${agenda.pd.grupos.has(g.id)}"
          onclick="agenda.pd.grupos.has(${g.id})?agenda.pd.grupos.delete(${g.id}):agenda.pd.grupos.add(${g.id});this.setAttribute('aria-pressed',agenda.pd.grupos.has(${g.id}))">${esc(g.nome)}</button>`).join('')}</div>
        <select id="pd-pessoas" multiple size="5" aria-label="Pessoas">${ativos.map(m =>
          `<option value="${m.registro}" ${agenda.pd.pessoas.has(m.registro) ? 'selected' : ''}>${esc(m.nome)}</option>`).join('')}</select></div>
      <div class="fld full"><span class="n-tit"><label class="check"><input type="checkbox" id="pd-escala" ${p.escala ? 'checked' : ''}> <span>Com escala</span></label>${UI.info('O evento ganha dias, horários e colunas, e a equipe confirma presença em cada horário.', 'Sobre o evento com escala')}</span></div>
      <div class="fld full"><label class="check"><input type="checkbox" id="pd-ata" ${p.gera_ata ? 'checked' : ''}> Gerar ata na série NRO-PUB-003</label></div>
      <div class="fld full"><label for="pd-desc">Descrição</label><textarea id="pd-desc" rows="3">${esc(p.descricao || '')}</textarea></div>
      <div class="fld"><label for="pd-ordem">Ordem na lista</label><input id="pd-ordem" type="number" value="${p.ordem ?? 100}"></div>
    </div>
    <p class="err-msg" id="pd-erro"></p>
    <div class="acts">${p.id ? `<button class="btn perigo" onclick="agPdDesativar('${p.id}')">Excluir</button>` : ''}
      <button class="btn ghost" onclick="fechaModal()">Cancelar</button><button class="btn solid" onclick="agPdSalvar()">Salvar</button></div>`, 'largo');
}
function agPdLembHTML(){
  const l = agenda.pd.lembretes;
  return l.map((m, i) => `<span class="evp-lemb-l"><select onchange="agenda.pd.lembretes[${i}]=+this.value" aria-label="Notificação">
      ${AG_LEMBRETES.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${agRotuloLembrete(x)}</option>`).join('')}</select>
      ${ibtn('x', 'Remover', `agenda.pd.lembretes.splice(${i},1);document.getElementById('pd-lemb').innerHTML=agPdLembHTML()`, 'sm')}</span>`).join('')
    + (l.length < 5 ? `<button type="button" class="evp-link" onclick="agenda.pd.lembretes.push(${l.length ? 1440 : 30});document.getElementById('pd-lemb').innerHTML=agPdLembHTML()">Adicionar notificação</button>` : '');
}
async function agPdSalvar(){
  const x = agenda.pd, nome = $('#pd-nome').value.trim();
  if (!nome) return $('#pd-erro').textContent = 'Informe o nome.';
  const d = { nome, gera_ata: $('#pd-ata').checked, escala: $('#pd-escala').checked, titulo: $('#pd-tit').value.trim() || null, duracao_min: Math.max(5, Math.min(1440, +$('#pd-dur').value || 60)),
    hora_inicio: $('#pd-hora').value || null, dia_inteiro: $('#pd-dia').checked, espaco_id: $('#pd-esp').value ? +$('#pd-esp').value : null,
    local: $('#pd-local').value.trim() || null, meet_url: $('#pd-meet').value.trim() || null, visibilidade: $('#pd-vis').value,
    recorrencia: $('#pd-rep').value, cor: x.cor, lembretes: [...new Set(x.lembretes)], todos: $('#pd-todos').checked,
    grupos: [...x.grupos], convidados: [...$('#pd-pessoas').selectedOptions].map(o => +o.value),
    descricao: $('#pd-desc').value.trim() || null, ordem: +$('#pd-ordem').value || 100,
    atualizado_por: state.perfil?.nome || state.perfil?.email, atualizado_em: new Date().toISOString() };
  const q = x.id ? sb.from('agenda_predefinidos').update(d).eq('id', x.id) : sb.from('agenda_predefinidos').insert(d);
  const { error } = await q;
  if (error) return $('#pd-erro').textContent = /duplicate|unique/i.test(error.message) ? 'Já existe um evento predefinido com esse nome.' : 'Não foi possível salvar: ' + error.message;
  fechaModal(); toast('Evento predefinido salvo.'); agConfig('predefinidos');
}
async function agPdDesativar(id){
  if (!await confirma('Excluir o evento predefinido? Os eventos já criados com ele continuam.', 'Excluir')) return;
  const { error } = await sb.from('agenda_predefinidos').update({ ativo:false }).eq('id', id);
  if (error) return toast('Não foi possível excluir: ' + error.message, true);
  fechaModal(); toast('Excluído.'); agConfig('predefinidos');
}

/* ---------- o Google Agenda, nos dois sentidos ----------
   Sai: o feed da agenda da equipe, para assinar no Google.
   Entra: o endereço secreto do Google de cada um, para os colegas
   verem quando a pessoa está ocupada (sem ver do quê). */
async function agCarregarAgendas(){
  const { data } = await sb.from('portal_agendas')
    .select('registro,conectado,ativo,fuso,expediente_inicio,expediente_fim,dias_uteis,ultima_sync,ultimo_erro,blocos_sync,feed_token,compartilha_titulos');
  agenda.agendas = {}; (data || []).forEach(a => agenda.agendas[a.registro] = a);
}
async function agCfgGoogle(){
  const el = $('#agc-corpo');
  if (!agEu()){ el.innerHTML = UI.nota('', 'Conta sem vínculo com uma ficha.'); return; }
  await agCarregarAgendas();
  const meu = agenda.agendas[agEu()] || null;
  const seg = await sb.from('portal_agenda_segredo').select('ics_url').eq('registro', agEu()).maybeSingle();
  const url = seg.data?.ics_url || '', conectado = !!meu?.conectado;
  const ex = { ini: meu?.expediente_inicio || EXPEDIENTE.inicio, fim: meu?.expediente_fim || EXPEDIENTE.fim,
    dias: meu?.dias_uteis?.length ? meu.dias_uteis : EXPEDIENTE.dias };
  const feed = meu?.feed_token ? FEED_BASE + meu.feed_token : null;
  const fusos = ['America/Sao_Paulo', 'America/Manaus', 'America/Belem', 'America/Fortaleza', 'America/Cuiaba', 'America/Rio_Branco', 'Europe/Lisbon', 'UTC'];
  let st = ['espera', 'Não conectado.'];
  if (conectado && meu.ultimo_erro) st = ['erro', 'Erro na última sincronização: ' + meu.ultimo_erro];
  else if (conectado && meu.ultima_sync) st = ['ok', `Sincronizado em ${fmtD(meu.ultima_sync.slice(0, 10))}, ${new Date(meu.ultima_sync).toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' })}. ${meu.blocos_sync ?? 0} compromissos nos próximos 60 dias.`];
  else if (conectado) st = ['espera', 'Aguardando a primeira sincronização.'];
  el.innerHTML = `<div class="agc-grid dois">
    <div class="card"><div class="n-tit"><h3>Assinatura da agenda da equipe</h3>${UI.info('No Google Agenda, abra Outras agendas, Inscrever-se no URL, e cole o endereço. O Google atualiza a cada poucas horas.', 'Sobre a assinatura')}</div>
      ${feed ? `<div class="feed-url"><input id="fd-url" readonly value="${esc(feed)}" onclick="this.select()" aria-label="Endereço da agenda">
          <button class="btn ghost" onclick="copiar(document.getElementById('fd-url').value)">Copiar</button></div>
        <button class="btn ghost mini" onclick="agGerarFeed(true)">Gerar outro endereço</button>`
      : `<div class="acts"><button class="btn solid" onclick="agGerarFeed(false)">Gerar endereço</button></div>`}</div>
    <div class="card"><div class="n-tit"><h3>Ocupação do Google Agenda</h3>${UI.info('No Google Agenda, abra Configurações, a sua agenda, Integrar agenda, e copie o Endereço secreto no formato iCal. Só você vê o endereço.', 'Sobre a ocupação')}</div>
      <div class="mag-status"><span class="dot ${st[0]}"></span><span>${esc(st[1])}</span>
        ${conectado ? `<button class="btn ghost mini" onclick="agSincronizar()">Sincronizar</button>` : ''}</div>
      <div class="fld"><label for="mag-url">Endereço secreto (iCal)</label><input id="mag-url" type="url" spellcheck="false" value="${esc(url)}"
        placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"></div>
      <label class="check"><input type="checkbox" id="mag-tit" ${meu?.compartilha_titulos ? 'checked' : ''}> <span>Mostrar o título dos compromissos aos colegas</span></label>
      <div class="dupla"><div class="fld"><label for="mag-ini">Expediente: início</label><input type="time" id="mag-ini" step="900" value="${esc(ex.ini.slice(0, 5))}"></div>
        <div class="fld"><label for="mag-fim">Fim</label><input type="time" id="mag-fim" step="900" value="${esc(ex.fim.slice(0, 5))}"></div></div>
      <div class="fld"><label>Dias</label><div class="mag-dias" id="mag-dias">${DIAS_LB.map((l, i) =>
        `<button type="button" class="${ex.dias.includes(i + 1) ? 'on' : ''}" data-d="${i + 1}" onclick="this.classList.toggle('on')">${l}</button>`).join('')}</div></div>
      <div class="fld"><label for="mag-fuso">Fuso horário</label><select id="mag-fuso">${fusos.map(f =>
        `<option ${f === (meu?.fuso || 'America/Sao_Paulo') ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></div>
      <p class="err-msg" id="mag-erro"></p>
      <div class="acts">${conectado ? `<button class="btn perigo" onclick="agDesconectar()">Desconectar</button>` : ''}
        <button class="btn solid" id="mag-btn" onclick="agSalvarGoogle()">Salvar</button></div></div></div>`;
}
async function agGerarFeed(rotacionar){
  if (rotacionar && !await confirma('Gerar outro endereço? O atual deixa de funcionar, e quem assinou precisa assinar de novo.', 'Gerar')) return;
  const { data, error } = await sb.rpc('agenda_feed_token', { p_rotacionar: !!rotacionar });
  if (error || !data) return toast('Não foi possível gerar o endereço.', true);
  toast(rotacionar ? 'Endereço novo gerado.' : 'Endereço gerado.'); agCfgGoogle();
}
async function agSalvarGoogle(){
  const erro = $('#mag-erro'); erro.textContent = '';
  const dias = [...document.querySelectorAll('#mag-dias button.on')].map(b => +b.dataset.d);
  if (!dias.length) return erro.textContent = 'Escolha ao menos um dia.';
  const url = $('#mag-url').value.trim();
  $('#mag-btn').disabled = true;
  const { data, error } = await sb.rpc('portal_agenda_salvar', { p: { ics_url:url, compartilha_titulos: $('#mag-tit').checked, fuso: $('#mag-fuso').value,
    expediente_inicio: $('#mag-ini').value, expediente_fim: $('#mag-fim').value, dias_uteis: dias, ativo:true } });
  $('#mag-btn').disabled = false;
  const msgs = { sem_vinculo:'Conta sem vínculo com uma ficha.', ics_url:'Informe o endereço secreto do Google Agenda, em formato iCal (termina em .ics).',
    expediente:'O fim do expediente precisa ser depois do início.', dias_uteis:'Escolha ao menos um dia.' };
  if (error) return erro.textContent = 'Não foi possível salvar: ' + error.message;
  if (data?.status !== 'ok') return erro.textContent = msgs[data?.campo] || msgs[data?.status] || 'Não foi possível salvar.';
  toast('Salvo.'); if (url) await agSincronizar(); else agCfgGoogle();
}
async function agSincronizar(){
  toast('Sincronizando…');
  try{
    const { data, error } = await sb.functions.invoke('agenda-sync', { body:{} });
    if (error) throw error;
    const meu = (data?.resultados || []).find(r => r.erro && r.registro === agEu());
    toast(meu ? 'O Google recusou: ' + meu.erro : 'Sincronizado.', !!meu);
  }catch(e){ toast(/404|not found|Failed to send/i.test(String(e?.message || e)) ? 'A sincronização (agenda-sync) não está publicada.' : 'Falha ao sincronizar.', true); }
  agCfgGoogle();
}
async function agDesconectar(){
  if (!await confirma('Desconectar o Google Agenda? O endereço e os horários importados são excluídos.', 'Desconectar')) return;
  const { error } = await sb.rpc('portal_agenda_desconectar');
  if (error) return toast('Não foi possível desconectar: ' + error.message, true);
  toast('Desconectado.'); agCfgGoogle();
}

/* ============================================================
   O QUE ESTE MÓDULO SABE ACHAR
   Os eventos do período aberto. O início e a busca da casca acham os
   da semana sem precisar deste módulo.
   ============================================================ */
registrarBusca({
  fonte:'agenda', rotulo:'Agenda',
  buscar: (t) => filtrarSimples(agenda.itens.filter(i => i.origem === 'evento').map(i => ({
    titulo: i.titulo, sub: `${fmtD(i.de)}${i.dia ? '' : ', ' + minHHMM(i.hi)}`, href: i.href })), t, 6)
});

function agAtaBotao(){
 const e=agenda.ev,p=(agenda.predef||[]).find(x=>x.id===e.f.predefinido_id);
 return !e.novo&&!e.cancelado&&p?.gera_ata&&(e.dono===agEu()||e.conv.has(agEu()))
 ? '<button class="btn ghost" onclick="agAbrirAta()">Gerar ata</button>' : '';
}
async function agAbrirAta(){
 const {data,error}=await sb.rpc('evento_ata_abrir',{p_evento:agenda.ev.id});
 if(error||data?.status!=='ok')return toast(motivoRPC(data,error,'Não foi possível abrir a ata'),true);
 location.hash='#/arquivos/'+data.codigo+'/escrever';
}

/* L8: a consulta é consultiva; o portal recebe só os horários sobrepostos. */
async function agConsultaLabbioCarregar(ev){
 if(ev.novo||!ev.f.espaco_id)return;
 try{
  const {data,error}=await sb.rpc('labbio_consulta_do_evento',{p_evento:ev.id});
  if(agenda.ev!==ev||!document.getElementById('ag-labbio-consulta'))return;
  if(error||data?.status!=='ok')return;
  ev.consultaLabbio=data;
  document.getElementById('ag-labbio-consulta').innerHTML=agConsultaLabbioHTML(ev);
 }catch(_){} // A indisponibilidade da consulta não impede abrir o evento.
}
function agConsultaLabbioHTML(ev){
 const d=ev.consultaLabbio,c=d?.consulta;if(!c)return '';
 const aviso=c.situacao==='conflito'?UI.nota('atencao',`Conflito apontado pelo LABBIO: ${esc(c.motivo)}. O evento continua marcado.`)
  :c.situacao==='pendente'?'<p class="evp-sub">LABBIO: consulta sem resposta.</p>'
  :c.situacao==='disponivel'?'<p class="evp-sub">LABBIO: disponível.</p>':'';
 return aviso+(d.sobreposicoes||[]).map(o=>`<p class="evp-sub">Outro evento usa este espaço das ${esc(o.hora_inicio)} às ${esc(o.hora_fim)}.</p>`).join('');
}
