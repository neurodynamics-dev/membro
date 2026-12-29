/* ============================================================
   MÓDULO · ESCALA
   O evento com escalas (3.3.0): quem da equipe está em cada horário de
   um estande, sala ou grupo, por um ou mais dias. É uma parte da Agenda:
   mod-agenda.js lê o evento e carrega este arquivo quando ele tem escala.

   Telas:
     #/agenda/evento/<id>      o painel: a grade, os seus horários, a
                               cobertura e as pessoas (escaPainel)
     #/agenda/novo, #/agenda/editar/<id>
                               no formulário da agenda, os dias, os
                               horários e as colunas (escaForma)

   Lê por escala_ler e escreve por escala_evento_salvar, escala_confirmar,
   escala_retirar e escala_necessidade (db/3.3.0_evento_com_escalas.sql).
   O e-mail com os horários sai da fila da agenda, no banco.

   Quem falta é conta desta tela, a partir das regras de cada coluna. A
   tabela muda o tempo todo: aqui não há alerta nem bloqueio, só o que há
   e o que falta.

   Depende da casca para: sb, $, esc, state, toast, motivoRPC, dataHora,
   hojeISO, isoDia, minHHMM, hhmmMin, nomeDe, primeiroNome, maiuscula, norm; da biblioteca: UI, NRO.escala, NRO.folha,
   NRO.janela, NRO.menu, NRO.perguntar, NRO.ocupado.
   ============================================================ */

const escala = { ev:null, d:null, casas:[], dia:null, g:null, vez:0 };

const escaCurta = iso => dataHora(iso, 720).toLocaleDateString('pt-BR', { weekday:'short', day:'numeric', month:'short' }).replace(/\./g, '').replace(/ de /g, ' ');
const escaHoras = min => { const h = Math.floor(min / 60), m = min % 60; return m ? `${h ? h + ' h ' : ''}${m} min` : `${h} h`; };
const escaFaixa = f => `${minHHMM(f.de)} às ${f.ate === 1440 ? '24:00' : minHHMM(f.ate)}`;
const escaLista = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`;
const escaPlural = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;
const escaDias = d => [...new Set(d.janelas.map(j => j.data))];
/* horários seguidos viram um só */
const escaJuntar = l => l.slice().sort((a, b) => a.de - b.de).reduce((s, x) => { const u = s.at(-1); if (u && x.de <= u.ate) u.ate = Math.max(u.ate, x.ate); else s.push({ de:x.de, ate:x.ate }); return s; }, []);

/* ============================================================
   A CONTA: cada casa da grade, com quem está e o que falta
   ============================================================ */
function escaCasas(d){
  const eu = d.eu, gr = new Map(d.grupos.map(g => [g.id, { nome:g.nome, tem:new Set(g.pessoas) }])), saida = [];
  /* duas pessoas com o mesmo primeiro nome: a inicial do sobrenome separa */
  const vezes = new Map(); new Map(d.presencas.map(p => [p.registro, p.nome])).forEach(n => { const k = primeiroNome(n); vezes.set(k, (vezes.get(k) || 0) + 1); });
  const curto = p => p.registro === eu ? 'Você' : vezes.get(primeiroNome(p.nome)) > 1 && p.nome.includes(' ') ? `${primeiroNome(p.nome)} ${p.nome.split(' ').at(-1)[0]}.` : primeiroNome(p.nome);
  d.postos.forEach(o => d.janelas.forEach(j => { for (let de = j.de; de < j.ate; de += d.passo){
    const ate = Math.min(de + d.passo, j.ate), aqui = d.presencas.filter(p => p.posto === o.id && p.data === j.data && p.de < ate && p.ate > de);
    const inteiros = aqui.filter(p => p.de <= de && p.ate >= ate).sort((a, b) => (b.registro === eu) - (a.registro === eu)), partes = aqui.filter(p => !inteiros.includes(p));
    const aj = d.ajustes.find(a => a.posto === o.id && a.data === j.data && a.de <= de && a.ate > de), minimo = aj ? aj.minimo : o.minimo;
    const semGrupo = minimo === 0 ? [] : (o.regras || []).map(r => ({ nome:gr.get(r.grupo)?.nome || 'grupo', n:r.minimo - inteiros.filter(p => gr.get(r.grupo)?.tem.has(p.registro)).length, id:r.grupo })).filter(x => x.n > 0);
    const falta = Math.max(0, minimo - inteiros.length), pede = minimo > 0 || semGrupo.length > 0, completa = !falta && !semGrupo.length;
    const nivel = !aqui.length ? (pede ? 'vazia' : 'livre') : !completa ? 'parcial' : pede && inteiros.length > minimo ? 'alem' : 'completa';
    const nota = semGrupo.length ? `Falta ${semGrupo[0].n > 1 ? semGrupo[0].n + ' de ' : ''}${semGrupo[0].nome}` : falta && (minimo > 1 || aqui.length) ? `Falta${falta > 1 ? 'm' : ''} ${falta}` : '';
    const diz = [aqui.length ? `${escaLista([...inteiros.map(p => p.registro === eu ? 'Você' : p.nome), ...partes.map(p => `${p.registro === eu ? 'Você' : p.nome} (${escaFaixa(p)})`)])}.` : 'Ninguém.',
      semGrupo.length ? `Falta ${escaLista(semGrupo.map(x => `${escaPlural(x.n, 'pessoa', 'pessoas')} de ${x.nome}`))}.` : falta ? `Falta${falta > 1 ? 'm' : ''} ${escaPlural(falta, 'pessoa', 'pessoas')}.` : ''].filter(Boolean).join(' ');
    saida.push({ chave:`${o.id}|${j.data}|${de}`, posto:o.id, nomePosto:o.nome, data:j.data, de, ate, nivel, nota, minimo, pede, completa, semGrupo, aqui, inteiros, texto:diz,
      nomes:[...inteiros.map(curto), ...partes.map(p => curto(p))], minha:aqui.some(p => p.registro === eu) });
  } }));
  return saida;
}

/* ============================================================
   O PAINEL
   ============================================================ */
async function escaPainel(ev, volta){
  const vez = ++escala.vez, aqui = location.hash;
  const { data, error } = await sb.rpc('escala_ler', { p_id:ev.id });
  if (vez !== escala.vez || location.hash !== aqui) return;
  if (error || data?.status !== 'ok'){ $('#main').innerHTML = UI.cab({ voltar:['Agenda', volta], titulo:ev.f.titulo }) + UI.vazio({ titulo:motivoRPC(data, error, 'Não foi possível abrir a escala') }); return; }
  Object.assign(escala, { ev, d:data, g:null });
  const f = ev.f, dias = escaDias(data), sala = (agenda.espacos || []).find(e => String(e.id) === String(f.espaco_id))?.nome || f.local;
  /* muitas colunas não cabem: abre no dia de hoje, ou no primeiro que vem */
  const cheias = dias.length * data.postos.length > (window.matchMedia('(max-width:900px)').matches ? 3 : 12);
  escala.dia = data.postos.length > 1 && dias.length > 1 && cheias ? dias.find(d => d >= hojeISO()) || dias[0] : null;
  $('#main').innerHTML = `${UI.cab({ voltar:['Agenda', volta], titulo:f.titulo || 'Evento sem título', guia:[escaQuando(dias), sala].filter(Boolean).join(', '),
      meta:[ev.cancelado ? UI.estado('cancelado', 'Cancelado') : ''].filter(Boolean),
      acoes:ev.pode ? [`<a class="btn ghost" href="#/servicos/eventos/novo/${esc(ev.id)}" data-dica="Declaração para quem está na escala">Registrar participação</a>`, `<a class="btn ghost" href="#/agenda/editar/${esc(ev.id)}">Editar</a>`] : [] })}
    <section class="n-secao esca-grade"><div class="n-secao-topo"><div class="n-tit"><h2>Escala</h2>${data.pode_confirmar ? UI.info('Escolha um horário ou arraste para escolher vários. No celular, segure e arraste.', 'Como escolher horários') : ''}</div><div id="esca-dias"></div></div>
      <div id="esca-mapa"></div><div id="esca-legenda"></div></section>
    <div class="n-decisao esca-barra" id="esca-barra" hidden></div>
    <div class="esca-lados"><div id="esca-meus"></div><div id="esca-cobre"></div><div id="esca-gente"></div>${escaEvento(ev, sala)}</div>`;
  escaDesenhar();
}
const escaQuando = dias => dias.length === 1 ? maiuscula(dataHora(dias[0], 720).toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' }))
  : `${dataHora(dias[0], 720).toLocaleDateString('pt-BR', dias[0].slice(0, 7) === dias.at(-1).slice(0, 7) ? { day:'numeric' } : { day:'numeric', month:'long' })} a ${dataHora(dias.at(-1), 720).toLocaleDateString('pt-BR', { day:'numeric', month:'long' })}`;
function escaDesenhar(){
  const { d, ev } = escala, casas = escala.casas = escaCasas(d), dias = escaDias(d), varios = d.postos.length > 1, vis = escala.dia ? [escala.dia] : dias;
  $('#esca-dias').innerHTML = varios && dias.length > 1 ? UI.recorte([['', 'Todos'], ...dias.map(x => [x, escaCurta(x)])], escala.dia || '', 'escaDia', 'Dia') : '';
  /* uma coluna por estande e um dia: o dia já está no título. Uma coluna só: as colunas são os dias */
  const colunas = varios ? vis.flatMap(x => d.postos.map(o => ({ chave:`${o.id}|${x}`, nome:o.nome, ...(vis.length > 1 ? { grupo:escaCurta(x) } : {}) }))) : dias.map(x => ({ chave:`${d.postos[0]?.id}|${x}`, nome:escaCurta(x) }));
  const daGrade = casas.map(k => ({ ...k, coluna:`${k.posto}|${k.data}` })), mapa = $('#esca-mapa');
  if (escala.g && mapa.contains(mapa.querySelector('.n-esc'))) escala.g.casas(daGrade, colunas);
  else escala.g = NRO.escala(mapa, { rotulo:`Escala de ${ev.f.titulo}`, colunas, casas:daGrade, ...(d.pode_confirmar ? { aoEscolher:escaBarra } : {}) });
  $('#esca-legenda').innerHTML = escala.g.legenda();
  escaMeus(); escaCobertura(); escaGente(); escaBarra(escala.g.escolhidas());
}
function escaDia(x){ escala.dia = x || null; escala.g?.limpar(); escaDesenhar(); }
async function escaRecarregar(){
  const id = escala.ev?.id; if (!id || !$('#esca-mapa')) return;
  const { data } = await sb.rpc('escala_ler', { p_id:id });
  if (data?.status !== 'ok' || escala.ev?.id !== id || !$('#esca-mapa')) return;
  escala.d = data; escaDesenhar();
}
/* outra pessoa pode ter mexido enquanto a aba estava escondida */
document.addEventListener('visibilitychange', () => { if (!document.hidden) escaRecarregar(); });

/* ---------- os quadros de baixo ---------- */
/* os horários de uma pessoa, por dia: [{ data, postos:[{ nome, faixas }] }] */
function escaDaPessoa(reg){
  const { d } = escala, por = new Map();
  d.presencas.filter(p => p.registro === reg).forEach(p => { const k = p.data; if (!por.has(k)) por.set(k, []); por.get(k).push(p); });
  return [...por].sort(([a], [b]) => a.localeCompare(b)).map(([data, l]) => ({ data, postos:d.postos.map(o => ({ nome:o.nome, faixas:escaJuntar(l.filter(p => p.posto === o.id)) })).filter(o => o.faixas.length) }));
}
function escaMeus(){
  const { d, ev } = escala, l = escaDaPessoa(d.eu), min = d.presencas.filter(p => p.registro === d.eu).reduce((s, p) => s + p.ate - p.de, 0);
  const naoVou = d.pode_confirmar && ev.minha && ev.dono !== d.eu ? (ev.minha === 'nao' ? '<span class="n-ajuda">Você respondeu que não vai.</span>' : '<button type="button" class="btn ghost mini" onclick="escaNaoVou(this)">Não vou</button>') : '';
  $('#esca-meus').innerHTML = UI.secao({ titulo:'Seus horários', acaoHtml:naoVou, corpoHtml:l.length ? UI.lista(l.map(x => UI.item({ quebra:true, titulo:maiuscula(escaCurta(x.data)),
      detalheHtml:x.postos.map(o => `${d.postos.length > 1 ? esc(o.nome) + ', ' : ''}${o.faixas.map(escaFaixa).join(' e ')}`).join('<br>') }))) + `<p class="n-ajuda">${escaHoras(min)} no total</p>` : UI.vazio({ titulo:'Nenhum horário seu.' }) });
}
function escaCobertura(){
  const { casas, d } = escala, dias = escaDias(d), pedem = casas.filter(k => k.pede), ok = l => l.filter(k => k.completa).length, sem = pedem.filter(k => k.nivel === 'vazia').length;
  const linha = x => { const l = pedem.filter(k => k.data === x), v = l.filter(k => k.nivel === 'vazia').length, i = l.length - ok(l) - v;
    return UI.item({ titulo:maiuscula(escaCurta(x)), detalhe:[v && `${v} sem ninguém`, i && escaPlural(i, 'incompleto', 'incompletos')].filter(Boolean).join(', ') || (l.length ? 'Completo' : 'Não precisa'), fimHtml:l.length ? `${ok(l)} de ${l.length}` : '' }); };
  $('#esca-cobre').innerHTML = UI.secao({ titulo:'Cobertura', corpoHtml:pedem.length ? `<div class="tom-ion">${UI.onda(ok(pedem) / pedem.length, { faixa:true, texto:sem ? `${escaPlural(sem, 'horário', 'horários')} sem ninguém` : ok(pedem) === pedem.length ? 'Todos os horários completos' : `${escaPlural(pedem.length - ok(pedem), 'horário incompleto', 'horários incompletos')}`, fim:`${ok(pedem)} de ${pedem.length}` })}</div>${dias.length > 1 ? UI.lista(dias.map(linha)) : ''}` : UI.vazio({ titulo:'Nenhum horário precisa de pessoas.' }) });
}
function escaGente(){
  const { d } = escala, por = new Map(); d.presencas.forEach(p => por.set(p.registro, { nome:p.nome, min:(por.get(p.registro)?.min || 0) + p.ate - p.de }));
  const l = [...por].sort(([, a], [, b]) => a.nome.localeCompare(b.nome, 'pt-BR'));
  $('#esca-gente').innerHTML = UI.secao({ titulo:'Pessoas', corpoHtml:l.length ? `<div class="esca-rola" tabindex="0" role="group" aria-label="Pessoas na escala">${UI.lista(l.map(([r, x]) => UI.item({ iconeHtml:UI.retrato(escaPessoa(r, x.nome)), titulo:x.nome, detalhe:escaDaPessoa(r).map(y => escaCurta(y.data)).join('; '), fimHtml:escaHoras(x.min) })))}</div>` : UI.vazio({ titulo:'Ninguém na escala.' }) });
}
const escaPessoa = (r, nome) => (state.membros || []).find(m => m.registro === r) || { registro:r, nome };
function escaEvento(ev, sala){
  const f = ev.f, d = escala.d;
  return UI.secao({ titulo:'Evento', corpoHtml:UI.pares([['Dias', escaDias(d).map(x => `${esc(maiuscula(escaCurta(x)))}, ${d.janelas.filter(j => j.data === x).map(escaFaixa).join(' e ')}`).join('<br>')],
    ['Local', esc(sala || '')], ['Chamada', f.meet_url ? `<a href="${esc(f.meet_url)}" target="_blank" rel="noopener">Entrar na chamada</a>` : ''],
    ['Organização', esc(ev.organizador || '')], ['Descrição', f.descricao ? `<span class="evp-desc">${esc(f.descricao)}</span>` : '']]) });
}
async function escaNaoVou(bt){
  const { d, ev } = escala, tem = d.presencas.some(p => p.registro === d.eu && p.data >= hojeISO());
  if (tem && !await NRO.perguntar({ titulo:'Responder que não vai?', texto:'Os seus próximos horários ficam livres para outra pessoa.', botao:'Não vou' })) return;
  await NRO.ocupado(bt, async () => {
    const { data, error } = await sb.rpc('agenda_responder', { p_id:ev.id, p_resposta:'nao' });
    if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível responder'), true);
    ev.minha = 'nao'; toast('Resposta registrada.'); await escaRecarregar();
  });
}

/* ============================================================
   A ESCOLHA: confirmar, retirar, pedir outro número
   ============================================================ */
const escaEscolhidas = () => { const s = new Set(escala.g?.escolhidas() || []); return escala.casas.filter(k => s.has(k.chave)); };
const escaTrechos = l => l.map(k => ({ posto:k.posto, data:k.data, de:k.de, ate:k.ate }));
/* a escolha em palavras: a casa, quando é uma; a conta e o tempo, quando são várias */
const escaResumo = l => l.length === 1 ? `${escala.d.postos.length > 1 ? l[0].nomePosto + ', ' : ''}${escaCurta(l[0].data)}, ${escaFaixa(l[0])}` : `${l.length} horários, ${escaHoras(l.reduce((s, k) => s + k.ate - k.de, 0))}`;
/* quem esta pessoa pode retirar nesta escolha */
const escaRetiraveis = l => { const { d } = escala, m = new Map(); l.forEach(k => k.aqui.forEach(p => { if (p.registro !== d.eu && (d.pode_editar || p.por === d.eu)) m.set(p.registro, p.nome); })); return [...m].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')); };
function escaBarra(){
  const el = $('#esca-barra'), l = escaEscolhidas(), { d } = escala; if (!el) return;
  el.hidden = !l.length; if (!l.length){ el.innerHTML = ''; return; }
  const euFalto = l.some(k => !k.inteiros.some(p => p.registro === d.eu)), euEstou = l.some(k => k.minha), mais = d.pode_editar || escaRetiraveis(l).length;
  el.innerHTML = `<div class="esca-dito" role="status"><b>${esc(maiuscula(escaResumo(l)))}</b>${l.length === 1 ? `<span>${esc(l[0].texto)}</span>` : ''}</div>
    <div class="n-acoes dir">${euEstou ? '<button type="button" class="btn" onclick="escaMudar(this,false)">Retirar minha presença</button>' : ''}
      ${mais ? `<button type="button" class="btn" aria-haspopup="menu" onclick="escaMais(this)">Mais ações</button>` : ''}
      <button type="button" class="btn ghost" onclick="escaColega()">Confirmar presença de um colega</button>
      ${euFalto ? '<button type="button" class="btn confirma" onclick="escaMudar(this,true)">Confirmar minha presença</button>' : ''}
      <button type="button" class="n-bic" data-dica="Limpar a escolha" aria-label="Limpar a escolha" onclick="escala.g.limpar()">${UI.ic('fechar')}</button></div>`;
}
/* confirma ou retira; registros vazio é a própria pessoa */
async function escaMudar(bt, entra, registros, trechos){
  const l = trechos || escaTrechos(escaEscolhidas()), eu = !registros?.length; if (!l.length) return false;
  return NRO.ocupado(bt, async () => {
    const { data, error } = await sb.rpc(entra ? 'escala_confirmar' : 'escala_retirar', { p:{ evento:escala.ev.id, registros:registros || [], faixas:l } });
    if (error || data?.status !== 'ok'){ toast(motivoRPC(data, error, entra ? 'Não foi possível confirmar' : 'Não foi possível retirar'), true); return false; }
    const nomes = eu ? '' : registros.length === 1 ? nomeDe(registros[0]) : `${registros.length} pessoas`, porEmail = l.some(x => x.data >= hojeISO()) && (!eu || agenda.pref?.emails !== false);
    if (eu && entra) escala.ev.minha = 'vou';
    escala.g?.limpar();
    toast(`${entra ? (eu ? 'Presença confirmada' : `Presença de ${nomes} confirmada`) : (eu ? 'Presença retirada' : `${nomes} fora destes horários`)}.${porEmail ? ` O e-mail com os horários sai em alguns minutos.` : ''}`);
    await escaRecarregar(); return true;
  });
}
function escaMais(bt){
  const l = escaEscolhidas(), { d } = escala, sair = escaRetiraveis(l);
  NRO.menu(bt, [...(d.pode_editar ? [{ texto:'Mudar o número de pessoas', fazer:escaNecessidade }] : []), ...(sair.length ? [{ titulo:'Retirar destes horários' }, ...sair.map(([r, n]) => ({ texto:n, fazer:() => escaMudar(null, false, [r]) }))] : [])], { rotulo:'Mais ações' });
}
function escaNecessidade(){
  const l = escaEscolhidas(), t = escaTrechos(l), igual = l.every(k => k.minimo === l[0].minimo) ? l[0].minimo : '';
  const j = NRO.janela(`<h3>Número de pessoas</h3><p class="n-ajuda">${esc(maiuscula(escaResumo(l)))}</p>
    ${UI.campo({ id:'esca-min', rotulo:'Pessoas ao mesmo tempo', tipo:'number', valor:String(igual), info:'Zero deixa o horário fora da cobertura.', extra:{ min:0, max:99, step:1 } })}
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button type="button" class="btn ghost" data-esca-volta>Voltar ao da coluna</button><button type="button" class="btn solid" data-esca-ok>Salvar</button></div>`, { tamanho:'pequena' });
  const salvar = async (bt, minimo) => NRO.ocupado(bt, async () => {
    const { data, error } = await sb.rpc('escala_necessidade', { p:{ evento:escala.ev.id, minimo, faixas:t } });
    if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível salvar'), true);
    j.close(); escala.g?.limpar(); toast('Número de pessoas salvo.'); await escaRecarregar(); });
  j.querySelector('[data-esca-volta]').onclick = e => salvar(e.currentTarget, null);
  j.querySelector('[data-esca-ok]').onclick = e => { const v = $('#esca-min').value.trim(); if (!/^\d{1,2}$/.test(v)) return UI.erroNoCampo('esca-min', 'Informe de 0 a 99.'); salvar(e.currentTarget, +v); };
}

/* ============================================================
   O COLEGA: quem está livre, pela agenda compartilhada
   ============================================================ */
async function escaColega(){
  const l = escaEscolhidas(), t = escaTrechos(l), { d } = escala; if (!l.length) return;
  const gente = (state.membros || []).filter(m => ['Ativo', 'Em pausa / avaliação', 'Sob demanda'].includes(m.status) && m.registro !== d.eu && !l.every(k => k.inteiros.some(p => p.registro === m.registro)));
  const marcadas = new Set();
  const f = NRO.folha({ titulo:'Confirmar presença de um colega', subtitulo:maiuscula(escaResumo(l)),
    corpoHtml:`<div class="n-busca">${UI.ic('buscar')}<input type="search" id="esca-q" placeholder="Nome" aria-label="Buscar pessoa" autocomplete="off"></div><div id="esca-op">${UI.esqueleto(5)}</div>`,
    peHtml:'<button type="button" class="btn" data-fecha="">Cancelar</button><button type="button" class="btn confirma" id="esca-ok" disabled>Confirmar presença</button>' });
  const quem = $('#esca-op'), ok = $('#esca-ok'), q = $('#esca-q');
  const ini = l.map(k => k.data).sort()[0], fim = l.map(k => k.data).sort().at(-1);
  const { data, error } = await sb.rpc('portal_agenda_ocupacao', { p_registros:gente.map(m => m.registro), p_de:dataHora(ini, 0).toISOString(), p_ate:new Date(dataHora(fim, 0).getTime() + 864e5).toISOString() });
  if (!f.isConnected) return;
  const blocos = new Map(); (data || []).forEach(b => { if (!blocos.has(b.registro)) blocos.set(b.registro, []); blocos.get(b.registro).push([Date.parse(b.inicio), Date.parse(b.fim), b.titulo]); });
  /* o grupo que falta nesta escolha vem na frente; depois quem tem menos horas na escala */
  const pedidos = [...new Map(l.flatMap(k => k.semGrupo).map(x => [x.id, x.nome]))], horas = new Map(); d.presencas.forEach(p => horas.set(p.registro, (horas.get(p.registro) || 0) + p.ate - p.de));
  const casos = gente.map(m => {
    const choca = l.map(k => { const de = dataHora(k.data, k.de).getTime(), ate = de + (k.ate - k.de) * 6e4; return (blocos.get(m.registro) || []).find(b => b[0] < ate && b[1] > de); }).filter(Boolean);
    return { m, ocupa:choca.length, com:choca.find(b => b[2])?.[2], do:pedidos.filter(([id]) => d.grupos.find(g => g.id === id)?.pessoas.includes(m.registro)).map(x => x[1]), h:horas.get(m.registro) || 0 };
  }).sort((a, b) => a.ocupa - b.ocupa || b.do.length - a.do.length || a.h - b.h || a.m.nome.localeCompare(b.m.nome, 'pt-BR'));
  const livre = c => error ? 'Agenda não consultada' : !c.ocupa ? (l.length === 1 ? 'Livre neste horário' : 'Livre nestes horários') : `Compromisso em ${l.length === 1 ? 'conflito' : `${c.ocupa} de ${l.length} horários`}${c.com ? `: ${c.com}` : ''}`;
  const linha = c => `<label class="esca-p"><input type="checkbox" value="${c.m.registro}"${marcadas.has(c.m.registro) ? ' checked' : ''}>${UI.retrato(c.m)}<span><b>${esc(c.m.nome)}</b><small>${esc([livre(c), ...c.do, c.h ? `${escaHoras(c.h)} nesta escala` : ''].filter(Boolean).join(', '))}</small></span></label>`;
  const desenhar = () => {
    const b = norm(q.value.trim()), passa = casos.filter(c => !b || norm(c.m.nome).includes(b)), bons = b || error ? [] : passa.filter(c => !c.ocupa && (!pedidos.length || c.do.length)).slice(0, 6), resto = passa.filter(c => !bons.includes(c));
    if (!b) resto.sort((x, y) => x.m.nome.localeCompare(y.m.nome, 'pt-BR'));
    quem.innerHTML = (bons.length ? `<div class="n-tit esca-t"><h3>Recomendadas</h3>${UI.info('Livres na agenda do SOMA e no Google Agenda de quem conectou, primeiro quem tem menos horas nesta escala.', 'Sobre as pessoas recomendadas')}</div>${bons.map(linha).join('')}` : '')
      + (resto.length ? `${bons.length ? '<h3 class="esca-t">Outras pessoas</h3>' : ''}${resto.map(linha).join('')}` : bons.length ? '' : UI.vazio({ titulo:'Nenhuma pessoa encontrada.' }));
  };
  const contar = () => { ok.disabled = !marcadas.size; ok.textContent = marcadas.size > 1 ? `Confirmar presença de ${marcadas.size} pessoas` : 'Confirmar presença'; };
  desenhar(); q.oninput = desenhar;
  quem.onchange = e => { const r = +e.target.value; e.target.checked ? marcadas.add(r) : marcadas.delete(r); contar(); };
  ok.onclick = async () => { if (await escaMudar(ok, true, [...marcadas], t)) f.close(); };
}

/* ============================================================
   O FORMULÁRIO: dias, duração e colunas
   ev.esc = { passo, janelas:[{ data, inicio, fim }], postos:[{ id, nome, minimo, regras:[{ grupo, minimo }] }] }
   ============================================================ */
const ESCA_PASSOS = [15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480];
/* a escala que nasce com o evento: os dias e as horas que a pessoa já tinha marcado */
function escaNova(f, comHora){
  const dias = [f.data]; if (f.data_fim > f.data) for (let d = dataHora(f.data, 720), n = 0; n < 29; n++){ d.setDate(d.getDate() + 1); const x = isoDia(d); if (x > f.data_fim) break; dias.push(x); }
  const [inicio, fim] = comHora ? [f.hi, f.hf] : ['09:00', '18:00'];
  return { passo:60, janelas:dias.map(data => ({ data, inicio, fim })), postos:[{ nome:'Estande', minimo:1, regras:[] }] };
}
async function escaAbrir(id){
  const { data, error } = await sb.rpc('escala_ler', { p_id:id });
  if (error || data?.status !== 'ok'){ toast(motivoRPC(data, error, 'Não foi possível abrir a escala'), true); return null; }
  const hm = m => m === 1440 ? '00:00' : minHHMM(m);
  return { passo:data.passo, janelas:data.janelas.map(j => ({ data:j.data, inicio:hm(j.de), fim:hm(j.ate) })), postos:data.postos.map(o => ({ ...o, regras:(o.regras || []).map(r => ({ ...r })) })) };
}
const escaForma = () => `<div class="evp-quando esca-f" id="esca-forma">${escaFormaDentro()}</div>`;
function escaFormaDentro(){
  const e = agenda.ev.esc, passos = [...new Set([...ESCA_PASSOS, e.passo])].sort((a, b) => a - b), grupos = (state.grupos || []).filter(g => g.ativo !== false);
  return `<div class="n-tit"><h2>Dias e horários</h2>${UI.info('Para uma pausa, repita o dia com outro horário.', 'Sobre os dias e horários')}</div>
    <div class="esca-dias">${e.janelas.map((j, i) => `<div class="esca-dia"><input type="date" value="${esc(j.data)}" onchange="escaPor(${i},'data',this.value)" aria-label="Dia ${i + 1}">
      <input type="time" step="300" value="${esc(j.inicio)}" onchange="escaPor(${i},'inicio',this.value)" aria-label="Início do dia ${i + 1}"><span class="ate">até</span>
      <input type="time" step="300" value="${esc(j.fim)}" onchange="escaPor(${i},'fim',this.value)" aria-label="Término do dia ${i + 1}">
      ${e.janelas.length > 1 ? `<button type="button" class="n-bic" data-dica="Excluir o dia" aria-label="Excluir o dia ${i + 1}" onclick="escaTirar('janelas',${i})">${UI.ic('fechar')}</button>` : ''}</div>`).join('')}</div>
    <div class="esca-pe"><button type="button" class="btn ghost mini" onclick="escaMaisDia()">Adicionar dia</button>
      <label>Cada horário dura <select onchange="agenda.ev.esc.passo=+this.value">${passos.map(p => `<option value="${p}"${p === e.passo ? ' selected' : ''}>${escaHoras(p)}</option>`).join('')}</select></label></div>
    <div class="n-tit"><h2>Estandes, salas ou grupos</h2>${UI.info('Cada um é uma coluna da escala. O número é de pessoas ao mesmo tempo.', 'Sobre as colunas da escala')}</div>
    <div class="esca-postos">${e.postos.map((o, i) => `<div class="esca-posto"><input value="${esc(o.nome)}" maxlength="60" placeholder="Estande principal" oninput="agenda.ev.esc.postos[${i}].nome=this.value" aria-label="Nome da coluna ${i + 1}">
      <label class="esca-num"><input type="number" min="0" max="99" value="${o.minimo}" onchange="agenda.ev.esc.postos[${i}].minimo=Math.max(0,Math.min(99,+this.value||0))" oninput="this.nextElementSibling.textContent=+this.value===1?'pessoa':'pessoas'" aria-label="Pessoas ao mesmo tempo na coluna ${i + 1}"> <span>${o.minimo === 1 ? 'pessoa' : 'pessoas'}</span></label>
      ${e.postos.length > 1 ? `<button type="button" class="n-bic" data-dica="Excluir a coluna" aria-label="Excluir a coluna ${i + 1}" onclick="escaTirar('postos',${i})">${UI.ic('fechar')}</button>` : ''}
      ${(o.regras || []).map((r, k) => `<span class="esca-regra">ao menos <input type="number" min="1" max="99" value="${r.minimo}" onchange="agenda.ev.esc.postos[${i}].regras[${k}].minimo=Math.max(1,Math.min(99,+this.value||1))" aria-label="Quantas pessoas do grupo"> de
        <select onchange="agenda.ev.esc.postos[${i}].regras[${k}].grupo=+this.value" aria-label="Grupo">${grupos.map(g => `<option value="${g.id}"${g.id === r.grupo ? ' selected' : ''}>${esc(g.nome)}</option>`).join('')}</select>
        <button type="button" class="n-bic" data-dica="Excluir o grupo" aria-label="Excluir o grupo" onclick="agenda.ev.esc.postos[${i}].regras.splice(${k},1);escaRefazer()">${UI.ic('fechar')}</button></span>`).join('')}
      ${grupos.length ? `<button type="button" class="evp-link" onclick="escaMaisRegra(${i})">Exigir pessoa de um grupo</button>` : ''}</div>`).join('')}</div>
    <div class="esca-pe"><button type="button" class="btn ghost mini" onclick="escaMaisPosto()">Adicionar coluna</button></div>`;
}
function escaRefazer(foco){ const el = $('#esca-forma'); if (!el) return; el.innerHTML = escaFormaDentro(); escaSincronizar(); if (foco) [...el.querySelectorAll(foco)].at(-1)?.focus(); }
function escaPor(i, k, v){ agenda.ev.esc.janelas[i][k] = v; escaSincronizar(); }
function escaTirar(qual, i){ agenda.ev.esc[qual].splice(i, 1); escaRefazer(); }
function escaMaisDia(){
  const l = agenda.ev.esc.janelas, u = l.reduce((a, j) => (j.data || '') > (a.data || '') ? j : a, l[0]), d = dataHora(u.data || hojeISO(), 720); d.setDate(d.getDate() + 1);
  const dia = isoDia(d), iguais = l.filter(j => j.data === u.data); l.push(...iguais.map(j => ({ ...j, data:dia }))); escaRefazer('.esca-dia input[type=date]');
}
function escaMaisPosto(){ const l = agenda.ev.esc.postos; l.push({ nome:'', minimo:l.at(-1)?.minimo ?? 1, regras:[] }); escaRefazer('.esca-posto>input'); }
function escaMaisRegra(i){ const o = agenda.ev.esc.postos[i], g = (state.grupos || []).find(x => x.ativo !== false && !o.regras?.some(r => r.grupo === x.id)); if (!g) return; (o.regras ||= []).push({ grupo:g.id, minimo:1 }); escaRefazer(); }
/* o resto do formulário lê o primeiro e o último dia */
function escaSincronizar(){
  const f = agenda.ev.f, l = agenda.ev.esc.janelas.filter(j => j.data).sort((a, b) => a.data.localeCompare(b.data) || a.inicio.localeCompare(b.inicio)); if (!l.length) return;
  f.data = l[0].data; f.data_fim = l.at(-1).data > f.data ? l.at(-1).data : ''; f.hi = l[0].inicio; f.hf = l.at(-1).fim; f.dia_inteiro = false; f.recorrencia = 'Única';
  if ($('#ev-folga')) agEvFolga();
}
/* o que está errado no formulário, ou nada */
function escaErro(){
  const e = agenda.ev.esc, m = v => v === '00:00' ? 1440 : hhmmMin(v), l = e.janelas;
  if (l.some(j => !j.data || !j.inicio || !j.fim)) return 'Preencha a data e os horários de cada dia.';
  const ruim = l.find(j => m(j.fim) <= hhmmMin(j.inicio)); if (ruim) return `Em ${escaCurta(ruim.data)}, o término precisa ser depois do início.`;
  const cruza = l.find((j, i) => l.some((k, n) => n > i && k.data === j.data && hhmmMin(k.inicio) < m(j.fim) && hhmmMin(j.inicio) < m(k.fim))); if (cruza) return `Em ${escaCurta(cruza.data)}, há dois horários que se cruzam.`;
  if (e.postos.some(o => !o.nome.trim())) return 'Dê um nome a cada coluna da escala.';
  return '';
}
const escaPayload = () => { const e = agenda.ev.esc; return { passo:e.passo, janelas:e.janelas, postos:e.postos.map(o => ({ ...(o.id ? { id:o.id } : {}), nome:o.nome.trim(), minimo:o.minimo, regras:o.regras || [] })) }; };
