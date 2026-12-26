/* ============================================================
   ACESSOS · REVISÕES E REGISTRO
   Revisão: de tempos em tempos, quem cuida de cada sistema diz quem fica e
   quem sai. Registro: o que aconteceu com acessos, contas e agentes, em
   frases, e só de acrescentar. A trilha antiga (campo a campo, das fichas)
   continua ao lado, para quem administra.
   ============================================================ */
const acsR = { ver:null, mostra:'' };
async function pageAcsRevisoes(id){
  if (id) return pageAcsRevisao(decodeURIComponent(id));
  const vez = acs.vez, cuida = acsCuida(), cab = guia => UI.cab({ titulo:'Revisões', guia, acoes:cuida ? [`<button type="button" class="btn solid" onclick="acsRevisaoAbrir()">${UI.ic('mais')}Abrir uma revisão</button>`] : [] });
  acsEspera(cab('Lendo as revisões.') + UI.esqueleto(4));
  const [r, gere] = await Promise.all([acsRpc('revisoes_lista'), cuida ? false : acsGereAlgum()]); if (!acsAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = UI.cab({ titulo:'Revisões' }) + acsSemLeitura(r, 'a lista de revisões'); return; }
  const l = r.revisoes, ab = l.filter(v => v.estado === 'aberta').sort((a, b) => String(a.prazo).localeCompare(String(b.prazo))), fim = l.filter(v => v.estado !== 'aberta'), minhas = ab.reduce((n, v) => n + (v.minhas || 0), 0);
  const linha = v => UI.item({ href:'#/acessos/revisoes/' + v.id, iconeHtml:UI.quadro('visto', { tom:'nexo' }), titulo:v.nome, quebra:true, classe:'acs-rv',
    detalheHtml:v.estado === 'aberta' ? `${v.atrasada ? `<span class="acs-logo">${esc(UI.prazo(v.prazo))}</span>` : esc(maiuscula(UI.prazo(v.prazo)))}. ${v.feitos} de ${v.total} conferidos${v.automatica ? ', aberta sozinha porque alguém mudou de grupo' : ''}.${acsRevisaoBarra(v.feitos, v.total)}` : `${v.estado === 'cancelada' ? 'Cancelada' : 'Concluída'}${v.total ? `. ${v.total === 1 ? 'Um acesso conferido' : `${v.total} acessos conferidos`}` : ''}${v.aberta_em ? `, aberta em ${esc(UI.dataCurta(v.aberta_em))}` : ''}.`,
    fimHtml:`${v.minhas ? `<span class="n-n cheio">${v.minhas} com você</span>` : ''}${UI.ic('ir', 'n-seta')}` });
  $('#main').innerHTML = cab(minhas ? `${acsNumero(minhas, 'acesso espera', 'acessos esperam')} você dizer se fica ou sai.` : ab.length ? 'Nada espera você. Acompanhe o que os outros ainda precisam conferir.' : 'De tempos em tempos, quem cuida de cada sistema confirma quem continua entrando.') + acsSecoes('revisoes', gere)
    + (l.length ? `${ab.length ? UI.secao({ titulo:'Abertas', corpoHtml:UI.lista(ab.map(linha)) }) : ''}${fim.length ? UI.secao({ titulo:'Encerradas', corpoHtml:UI.lista(fim.map(linha)) }) : ''}`
      : UI.vazio({ titulo:'Nenhuma revisão até agora', texto:cuida ? 'Abra a primeira com os sistemas restritos e críticos: é onde um acesso esquecido faz mais falta.' : 'Quando houver um acesso seu para conferir, ele aparece aqui e na Caixa.', acaoHtml:cuida ? '<button type="button" class="btn ghost" onclick="acsRevisaoAbrir()">Abrir uma revisão</button>' : '' }));
}
const acsRevisaoBarra = (feitos, total, tira = 0) => `<span class="acs-prog">${UI.partes([[feitos - tira, 'ok', 'ficam'], [tira, 'erro', 'saem'], [total - feitos, 'falta', 'por conferir']])}</span>`;

/* ---------- uma revisão ---------- */
async function pageAcsRevisao(id){
  const vez = acs.vez; if (acsR.ver?.revisao.id !== id) acsR.mostra = '';
  acsEspera(UI.cab({ voltar:['Revisões', '#/acessos/revisoes'], titulo:'Revisão' }) + UI.esqueleto(6));
  const r = await acsRpc('revisao_ver', { p_id:id }); if (!acsAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = UI.cab({ voltar:['Revisões', '#/acessos/revisoes'], titulo:'Revisão' }) + (r.status === 'nao_encontrado' ? UI.vazio({ titulo:'Esta revisão não é sua', texto:'Ela não existe, ou nenhum dos sistemas dela é seu.', acaoHtml:'<a class="btn ghost" href="#/acessos/revisoes">Ver as revisões</a>' }) : acsSemLeitura(r, 'esta revisão')); return; }
  acsR.ver = r; const v = r.revisao, eu = state.perfil?.registro, l = r.itens, comigo = l.filter(i => !i.decisao && i.posso && i.revisores.some(p => p.registro === eu)), saem = l.filter(i => i.decisao === 'retirar').length, aberta = v.estado === 'aberta';
  const formas = [comigo.length && ['meus', `Com você, ${comigo.length}`], l.some(i => !i.decisao) && ['falta', `Por conferir, ${l.filter(i => !i.decisao).length}`], ['tudo', 'Todos']].filter(Boolean); if (!formas.some(([k]) => k === acsR.mostra)) acsR.mostra = formas[0][0];
  $('#main').innerHTML = UI.cab({ voltar:['Revisões', '#/acessos/revisoes'], titulo:v.nome, guia:aberta ? 'Para cada pessoa, diga se ela continua. Quem sai recebe o motivo, e o acesso é retirado.' : 'Encerrada. O que saiu está no registro.',
      meta:[aberta ? UI.estado(v.atrasada ? 'vencido' : 'andamento2', v.atrasada ? 'Atrasada' : 'Aberta') : UI.estado(v.estado === 'cancelada' ? 'cancelado' : 'aprovado', v.estado === 'cancelada' ? 'Cancelada' : 'Concluída'), aberta ? `<span>${esc(UI.prazo(v.prazo))}</span>` : '', v.aberta_por ? `<span>aberta por ${esc(v.aberta_por.nome)}</span>` : v.automatica ? '<span>aberta sozinha</span>' : ''].filter(Boolean) })
    + `<section class="n-superficie acs-rev-p"><p><b>${v.feitos} de ${v.total}</b> ${v.total === 1 ? 'conferido' : 'conferidos'}${saem ? `, ${saem} ${saem === 1 ? 'sai' : 'saem'}` : ''}</p>${acsRevisaoBarra(v.feitos, v.total, saem)}</section>
    <section class="n-superficie">${formas.length > 1 ? `<div class="n-barra">${UI.recorte(formas, acsR.mostra, 'acsRevisaoMostra', 'Mostrar')}</div>` : ''}<div id="acs-rev">${acsRevisaoTabela()}</div></section>`;
}
function acsRevisaoMostra(k){ acsR.mostra = k; document.querySelectorAll('.acs-rev-p + .n-superficie .n-recorte button').forEach(b => b.setAttribute('aria-pressed', b.getAttribute('onclick').includes(`'${k}'`))); $('#acs-rev').innerHTML = acsRevisaoTabela(); }
const ACS_ORIGEM = { pedido:'Por pedido', perfil:'Pelo perfil do grupo', direto:'Dado sem pedido', grupo:'Pelo grupo' };
function acsRevisaoTabela(){
  const eu = state.perfil?.registro, l = acsR.ver.itens.filter(i => acsR.mostra === 'tudo' || (!i.decisao && (acsR.mostra === 'falta' || (i.posso && i.revisores.some(p => p.registro === eu))))).sort((a, b) => acsNome(a.item).localeCompare(acsNome(b.item), 'pt') || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt'));
  const decide = l.some(i => i.posso && !i.decisao);
  return UI.tabela({ id:'acs-revt', rotulo:'Acessos por conferir', linhas:l, chave:i => i.acesso_id, lembrar:false, porVez:100, nomeDe:i => `${i.pessoa.nome} em ${acsNome(i.item)}`, grupo:i => acsNome(i.item),
    marcar:decide ? { pode:i => i.posso && !i.decisao, acoes:[{ texto:'Tirar', classe:'perigo', fazer:x => acsRevisaoDecide(x, 'retirar') }, { texto:'Ficam', classe:'confirma', fazer:(x, bt) => acsRevisaoDecide(x, 'manter', bt) }] } : null,
    colunas:[{ chave:'pessoa', nome:'Pessoa', ordena:false, largura:'30%', html:i => UI.pessoa(i.pessoa) }, { chave:'nivel', nome:'O que pode', ordena:false, html:i => acsNivel(acs.sistemas?.get(i.item.id) || i.item, i.nivel, i.nivel_nome) },
      { chave:'desde', nome:'Desde', ordena:false, html:i => `<span class="acs-fraco">${esc(UI.dataCurta(i.desde))}<small>${esc(ACS_ORIGEM[i.origem] || i.origem || '')}</small></span>` }, { chave:'ate', nome:'Até quando', ordena:false, cel:'nao', html:i => acsAte(i.vence_em) },
      { chave:'fica', nome:'', ordena:false, html:i => i.decisao ? `${UI.estado(i.decisao === 'manter' ? 'aprovado' : 'recusado', i.decisao === 'manter' ? 'Fica' : 'Sai')}<small class="acs-quem">${i.nota ? esc(i.nota) + ', ' : ''}${esc(i.decidido_por ? primeiroNome(i.decidido_por.nome) : '')}</small>`
        : i.posso ? `<span class="acs-par"><button type="button" class="btn ghost mini" onclick="acsRevisaoUm('${esc(i.acesso_id)}','manter',this)" aria-label="${esc(i.pessoa.nome)} fica">Fica</button><button type="button" class="btn mini" onclick="acsRevisaoUm('${esc(i.acesso_id)}','retirar',this)" aria-label="Tirar ${esc(i.pessoa.nome)}">Tirar</button></span>`
        : `<span class="acs-fraco">Com ${esc(i.revisores.length ? i.revisores.map(p => primeiroNome(p.nome)).join(' ou ') : 'o Depto. de Pessoal')}</span>` }],
    vazio:{ titulo:'Tudo conferido', texto:'Não falta mais nada nesta parte.' } });
}
const acsRevisaoUm = (id, d, bt) => acsRevisaoDecide(acsR.ver.itens.filter(i => i.acesso_id === id), d, bt);
async function acsRevisaoDecide(l, decisao, bt){
  if (!l.length) return; let nota = null; const quem = l.length === 1 ? primeiroNome(l[0].pessoa.nome) : `${l.length} acessos`;
  if (decisao === 'retirar'){ const x = await NRO.perguntar({ titulo:l.length === 1 ? `Tirar ${quem} de ${acsNome(l[0].item)}?` : `Tirar ${quem}?`, texto:l.length === 1 ? 'A pessoa recebe um aviso com o motivo.' : `${l.slice(0, 4).map(i => `${primeiroNome(i.pessoa.nome)} em ${i.item.nome}`).join(', ')}${l.length > 4 ? ` e mais ${l.length - 4}` : ''}. Cada pessoa recebe um aviso com o motivo.`, botao:'Tirar', perigo:true, campoTexto:'Por que sai', obrigatorio:true }); if (!x) return; nota = x.texto; }
  const r = await acsFazer(bt, 'revisao_decidir', { id:acsR.ver.revisao.id, itens:l.map(i => ({ acesso_id:i.acesso_id, decisao, nota })) }, { certo:x => x.estado !== 'aberta' ? 'Revisão concluída.' : decisao === 'manter' ? (l.length === 1 ? `${quem} fica.` : `${quem} ficam.`) : (l.length === 1 ? `${quem} sai.` : `${quem} saem.`) }); if (r.ok) acsDeNovo();
}
/* abrir: por cuidado, que é o comum, ou escolhendo os sistemas */
async function acsRevisaoAbrir(){
  if (!acs.sistemas?.size){ const s = await acsRpc('sistemas_lista'); if (s.ok) acs.sistemas = new Map(s.sistemas.map(x => [x.id, x])); }
  const sis = [...(acs.sistemas?.values() || [])].filter(s => s.ativo !== false && !s.rota).sort((a, b) => acsNome(a).localeCompare(acsNome(b), 'pt')), mes = new Date().toLocaleDateString('pt-BR', { month:'long' });
  const d = NRO.janela(`<h3>Abrir uma revisão</h3><p>Quem cuida de cada sistema recebe na Caixa a lista de quem entra e diz se cada pessoa continua.</p><form class="acs-form">${UI.campo({ id:'acs-rv-n', rotulo:'Nome', valor:`Conferência de ${mes}` })}
    <div class="fld"><span class="n-rot">O que conferir</span>${UI.escolhas({ nome:'acs-rv-s', varias:true, rotulo:'O que conferir', valor:['restrito', 'critico'], itens:Object.entries(ACS_SENS).map(([k, v]) => [k, v[1]]) })}<p class="n-erro" id="acs-rv-er"></p></div>
    <details class="acs-antes"><summary>Escolher os sistemas em vez disso${UI.ic('baixo')}</summary>${UI.escolhas({ nome:'acs-rv-i', varias:true, rotulo:'Sistemas', valor:[], itens:sis.map(s => [s.id, s.nome]) })}</details>
    <div class="fld"><span class="n-rot">Prazo</span>${UI.escolhas({ nome:'acs-rv-p', itens:[[7, 'Uma semana'], [14, 'Duas semanas'], [30, 'Um mês']], valor:14 })}</div>
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn solid" id="acs-ok">Abrir</button></div></form>`);
  const marcados = n => [...d.querySelectorAll(`[name=${n}]:checked`)].map(x => x.value);
  d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const nome = d.querySelector('#acs-rv-n').value.trim(), itens = marcados('acs-rv-i'), sensibilidade = marcados('acs-rv-s'), er = d.querySelector('#acs-rv-er'); er.textContent = ''; if (nome.length < 3) return UI.erroNoCampo('acs-rv-n', 'Dê um nome.'); if (!itens.length && !sensibilidade.length){ er.textContent = 'Escolha ao menos um cuidado, ou os sistemas.'; return; }
    const r = await acsFazer(d.querySelector('#acs-ok'), 'revisao_abrir', { nome, ...(itens.length ? { itens } : { sensibilidade }), prazo_dias:+marcados('acs-rv-p')[0] }, { campos:{ nome:'acs-rv-n' }, certo:x => `Revisão aberta, com ${x.total === 1 ? 'um acesso' : `${x.total} acessos`}.` }); if (r.ok){ d.close(); location.hash = '#/acessos/revisoes/' + r.id; } };
}

/* ============================================================
   REGISTRO
   ============================================================ */
const acsG = { f:{}, eventos:[], proximo:null, onde:'', vez:0 };
const ACS_ASSUNTO = { acesso:['Acessos', 'acessos'], pedido:['Pedidos', 'pedido'], sistema:['Sistemas', 'sistema'], conta:['Contas', 'conta'], agente:['Agentes de IA', 'agente'], revisao:['Revisões', 'visto'], jornada:['Entradas e saídas', 'pessoas'], fluxo:['Caminhos de aprovação', 'fluxo'] };
const ACS_PERIODO = [['', 'Desde sempre'], ['0', 'Hoje'], ['7', 'Sete dias'], ['30', 'Trinta dias'], ['90', 'Três meses'], ['datas', 'Escolher datas']];
const acsDiaISO = d => isoDia(new Date(d));
async function pageAcsRegistro(){
  const vez = acs.vez, q = new URLSearchParams(location.hash.split('?')[1] || ''); acsG.onde = q.get('ver') === 'fichas' && acsCuida() ? 'fichas' : '';
  acsG.f = { texto:q.get('texto') || '', tipo:q.get('tipo') || '', pessoa:q.get('pessoa') || '', item:q.get('item') || '', agente:q.get('agente') || '', periodo:q.get('periodo') || '', de:q.get('de') || '', ate:q.get('ate') || '' };
  const f = acsG.f, fichas = acsG.onde === 'fichas', gere = !acsCuida() && await acsGereAlgum(); if (!acsAqui(vez)) return;
  $('#main').innerHTML = UI.cab({ titulo:'Registro', guia:fichas ? 'Cada campo mudado nas fichas e nos cadastros, com o valor de antes e o de depois.' : acsCuida() ? 'O que aconteceu com acessos, contas e agentes. Nada aqui se apaga.' : 'O que aconteceu com os seus acessos e com o que você cuida. Nada aqui se apaga.', acoes:[`<button type="button" class="btn ghost" id="acs-rg-csv" onclick="acsRegistroBaixar(this)">${UI.ic('baixar')}Baixar planilha</button>`] }) + acsSecoes('registro', gere)
    + `<section class="n-superficie" id="acs-rg"><div class="n-barra"><div class="n-busca">${UI.ic('buscar')}<input type="search" id="acs-rg-q" placeholder="${fichas ? 'Campo, valor ou pessoa' : 'Pessoa, sistema ou pedido'}" aria-label="Buscar no registro" autocomplete="off" value="${esc(f.texto)}"></div>
      ${fichas ? '' : UI.filtro({ id:'acs-rg-t', nome:'Assunto', valor:f.tipo, opcoes:[['', 'Todos'], ...Object.entries(ACS_ASSUNTO).map(([k, v]) => [k, v[0]])] }) + UI.filtro({ id:'acs-rg-i', nome:'Sistema', valor:f.item, opcoes:[['', 'Todos'], ...(f.item ? [[f.item, f.item]] : [])] })}
      ${UI.filtro({ id:'acs-rg-p', nome:'Pessoa', valor:f.pessoa, opcoes:[['', 'Todas'], ...(state.membros || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map(m => [m.registro, m.nome])] })}${UI.filtro({ id:'acs-rg-d', nome:'Quando', valor:f.periodo, opcoes:ACS_PERIODO })}
      ${acsCuida() ? UI.recorte([['', 'Acessos e contas'], ['fichas', 'Fichas']], acsG.onde, 'acsRegistroOnde', 'Qual registro') : ''}</div>
      <div class="acs-datas" id="acs-rg-ds"${f.periodo === 'datas' ? '' : ' hidden'}><label for="acs-rg-de">De</label><input type="date" id="acs-rg-de" value="${esc(f.de)}"><label for="acs-rg-ate">até</label><input type="date" id="acs-rg-ate" value="${esc(f.ate)}"></div>
      <p class="acs-fraco" id="acs-rg-ag" hidden></p><div id="acs-rg-c" aria-live="polite">${UI.esqueleto(6)}</div></section>`;
  let espera; const liga = (id, k, ev = 'change') => $(id)?.addEventListener(ev, e => { f[k] = e.target.value; if (k === 'periodo') $('#acs-rg-ds').hidden = f.periodo !== 'datas'; clearTimeout(espera); espera = setTimeout(() => acsRegistroLer(), ev === 'input' ? 300 : 0); });
  liga('#acs-rg-q', 'texto', 'input'); liga('#acs-rg-t', 'tipo'); liga('#acs-rg-i', 'item'); liga('#acs-rg-p', 'pessoa'); liga('#acs-rg-d', 'periodo'); liga('#acs-rg-de', 'de'); liga('#acs-rg-ate', 'ate');
  acsRegistroLer();
  if (!fichas) acsRpc('sistemas_lista').then(s => { const el = $('#acs-rg-i'); if (!s.ok || !el || !acsAqui(vez)) return; el.innerHTML = [['', 'Todos'], ...s.sistemas.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map(x => [x.chave, x.nome])].map(([v, t]) => `<option value="${esc(v)}"${v === f.item ? ' selected' : ''}>${esc(t)}</option>`).join(''); });
}
const acsRegistroOnde = o => { location.hash = '#/acessos/registro' + (o ? '?ver=' + o : ''); };
function acsRegistroP(){
  const f = acsG.f, p = {}, ha = n => acsDiaISO(Date.now() - n * 864e5); ['texto', 'tipo', 'item', 'agente'].forEach(k => { if (f[k]) p[k] = f[k]; }); if (f.pessoa) p.pessoa = +f.pessoa;
  if (f.periodo === 'datas'){ if (f.de) p.de = f.de; if (f.ate) p.ate = f.ate; } else if (f.periodo) p.de = ha(+f.periodo); return p;
}
async function acsRegistroLer(mais, bt){
  const eu = ++acsG.vez, f = acsG.f, c = $('#acs-rg-c'); if (!c) return;
  /* o endereço acompanha o filtro: dá para mandar o link do que se achou */
  const q = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && (!['de', 'ate'].includes(k) || f.periodo === 'datas'))); if (acsG.onde) q.set('ver', acsG.onde); history.replaceState(null, '', `${location.pathname}${location.search}#/acessos/registro${String(q) ? '?' + q : ''}`);
  document.querySelectorAll('#acs-rg .n-filtro select').forEach(s => s.parentElement.classList.toggle('on', !!s.value)); const ag = $('#acs-rg-ag'); ag.hidden = !f.agente; if (f.agente) ag.innerHTML = `Só o que um agente fez. <button type="button" class="acs-liga" onclick="acsG.f.agente='';acsRegistroLer()">Mostrar tudo</button>`;
  if (acsG.onde === 'fichas') return acsFichasLer(eu);
  const ler = () => acsRpc('registro_buscar', { p:{ ...acsRegistroP(), limite:50, ...(mais ? { antes_de:acsG.proximo } : {}) } }), r = bt ? await NRO.ocupado(bt, ler) : await ler(); if (eu !== acsG.vez || !$('#acs-rg-c')) return;
  if (!r.ok){ c.innerHTML = r.status === 'falta' && acsCuida() ? UI.nota('atencao', '<b>O registro novo chega com a versão 3.0.</b><p>O que mudou nas fichas e nos cadastros já está guardado.</p><div class="n-acoes"><a class="btn ghost" href="#/acessos/registro?ver=fichas">Ver as fichas</a></div>') : acsSemLeitura(r, 'o registro'); return; }
  acsG.eventos = mais ? [...acsG.eventos, ...r.eventos] : r.eventos; acsG.proximo = r.proximo; acsRegistroDesenha();
}
const acsDiaNome = v => { const n = -acsDias(v), d = new Date(v); return n === 0 ? 'Hoje' : n === 1 ? 'Ontem' : maiuscula(d.toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long', ...(d.getFullYear() !== new Date().getFullYear() ? { year:'numeric' } : {}) })); };
const acsHora = v => new Date(v).toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });
function acsRegistroDesenha(){
  const l = acsG.eventos, c = $('#acs-rg-c'), filtra = Object.values(acsG.f).some(Boolean);
  if (!l.length){ c.innerHTML = UI.vazio({ titulo:filtra ? 'Nada com estes filtros' : 'Nada aconteceu ainda', texto:filtra ? 'Tente outro período ou tire um filtro.' : 'Cada acesso dado, renovado ou retirado aparece aqui.', acaoHtml:filtra ? '<a class="btn ghost" href="#/acessos/registro" onclick="setTimeout(pageAcsRegistro)">Limpar os filtros</a>' : '' }); return; }
  const dias = []; l.forEach(e => { const d = acsDiaNome(e.quando); if (dias.at(-1)?.[0] !== d) dias.push([d, []]); dias.at(-1)[1].push(e); });
  c.innerHTML = dias.map(([d, x]) => `<h2 class="acs-dia">${esc(d)}</h2><ul class="acs-reg">${x.map(acsRegistroLinha).join('')}</ul>`).join('') + (acsG.proximo ? '<div class="n-acoes acs-mais"><button type="button" class="btn ghost" onclick="acsRegistroLer(true,this)">Mostrar mais</button></div>' : '');
}
const ACS_CAMPO = { nivel:'Nível', vence_em:'Até quando', situacao:'Situação', prazo_maximo_dias:'Prazo máximo, em dias', prazo_padrao_dias:'Prazo comum, em dias', dono_registro:'Quem cuida', dono_grupo_id:'Grupo que cuida', sensibilidade:'Cuidado', ativo:'Em uso', nome:'Nome', descricao:'Para que serve', url:'Endereço', niveis:'Níveis', provisao:'Como se concede', papel:'Papel' };
function acsMudancas(e, sis){
  const a = e.antes || {}, d = e.depois || {}, dizer = (k, v) => v == null || v === '' ? 'nada' : k === 'dono_registro' ? acsNomeDeReg(v) : k === 'sensibilidade' ? ACS_SENS[v]?.[1] || v : k === 'nivel' ? sis?.niveis?.find(n => n.chave === v)?.nome || v : k === 'vence_em' ? UI.dataCurta(v) : typeof v === 'boolean' ? (v ? 'sim' : 'não') : Array.isArray(v) ? v.map(x => x?.nome || x?.texto || x).join(', ') : typeof v === 'object' ? '' : String(v);
  return [...new Set([...Object.keys(a), ...Object.keys(d)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(d[k])).map(k => [ACS_CAMPO[k] || maiuscula(k.replaceAll('_', ' ')), k in a ? dizer(k, a[k]) : '', k in d ? dizer(k, d[k]) : '']);
}
const acsNomeDeReg = r => (state.membros || []).find(m => m.registro === +r)?.nome || `registro ${r}`;
function acsRegistroLinha(e){
  const eu = state.perfil?.registro, m = acsMudancas(e, e.item).filter(x => x[1] || x[2]), liga = [e.item && `<a class="acs-liga" href="${acsHref(e.item)}">${esc(acsNome(e.item))}</a>`, e.pessoa && e.pessoa.registro !== e.autor?.registro && `<a class="acs-liga" href="#/pessoas/${e.pessoa.registro}">${esc(e.pessoa.nome)}</a>`, e.pedido && acsProtocolo(e.pedido), e.via_conector && `<span class="acs-via">${UI.ic('agente')}${esc(e.via_conector)}</span>`].filter(Boolean);
  return `<li>${e.autor ? UI.retrato(e.autor) : `<span class="n-marco">${UI.ic(ACS_ASSUNTO[e.tipo]?.[1] || 'historico')}</span>`}<div><p>${esc(e.texto)}</p><p class="acs-reg-d"><span>${e.autor ? esc(e.autor.registro === eu ? 'Você' : e.autor.nome) : 'O portal, sozinho'}, ${esc(acsHora(e.quando))}</span>${liga.join('')}</p>
    ${m.length ? `<details class="acs-mud"><summary>O que mudou</summary>${UI.pares(m.map(([k, a, d]) => [k, a && d ? `<s>${esc(a)}</s> <b>${esc(d)}</b>` : `${d ? 'Ficou' : 'Era'} ${esc(d || a)}`]))}</details>` : ''}</div></li>`;
}
/* a planilha leva tudo o que o filtro alcança, não só o que está na tela */
async function acsRegistroBaixar(bt){
  const c = (nome, valor) => ({ nome, valor }), quando = c('Quando', e => new Date(e.quando).toLocaleString('pt-BR'));
  if (acsG.onde === 'fichas'){ const l = acsFichasFiltra(); if (!l.length) return toast('Não há nada para baixar com estes filtros.', true); return NRO.baixar(`registro-fichas-${acsDiaISO(Date.now())}.csv`, UI.csv([c('Quando', e => new Date(e.ocorrido_em).toLocaleString('pt-BR')), c('Quem', e => e.responsavel_email || 'sistema'), c('Onde', e => acsTabelaNome(e.tabela)), c('De quem', acsFichaDe), c('O que', e => ACS_OP[e.operacao] || e.operacao), c('Campo', e => e.campo), c('Antes', e => e.valor_anterior), c('Depois', e => e.valor_novo)], l)); }
  const l = []; let antes = null; const ok = await NRO.ocupado(bt, async () => { for (let k = 0; k < 40; k++){ const r = await acsRpc('registro_buscar', { p:{ ...acsRegistroP(), limite:200, ...(antes ? { antes_de:antes } : {}) } }); if (!r.ok){ toast(acsMotivo(r), true); return false; } l.push(...r.eventos); antes = r.proximo; if (!antes) break; } return true; });
  if (!ok) return; if (!l.length) return toast('Não há nada para baixar com estes filtros.', true);
  NRO.baixar(`registro-${acsDiaISO(Date.now())}.csv`, UI.csv([quando, c('Quem', e => e.autor?.nome || 'O portal'), c('Assunto', e => ACS_ASSUNTO[e.tipo]?.[0] || e.tipo), c('O que aconteceu', e => e.texto), c('Pessoa', e => e.pessoa?.nome || ''), c('Sistema', e => e.item ? acsNome(e.item) : ''), c('Pedido', e => e.pedido || ''), c('Por agente', e => e.via_conector || ''), c('Mudanças', e => acsMudancas(e, e.item).map(([k, a, d]) => `${k}: ${a || 'nada'} para ${d || 'nada'}`))], l));
  toast(`Planilha com ${l.length === 1 ? 'uma linha' : `${l.length} linhas`}${antes ? '. Há mais: escolha um período menor' : ''}.`);
}

/* ---------- a trilha das fichas (tabela auditoria, de antes) ---------- */
const ACS_OP = { INSERT:'Criou', UPDATE:'Mudou', DELETE:'Apagou' };
const ACS_TABELA = { membros:'Ficha', dados_pessoais:'Dados pessoais', acessos_concedidos:'Acessos', perfis:'Contas', itens_de_acesso:'Sistemas', grupos:'Grupos', membro_grupos:'Grupos', treinamentos:'Treinamentos' };
const acsFichaValor = v => v == null || v === '' ? '' : esc({ true:'sim', false:'não' }[v] || v);
const acsTabelaNome = t => ACS_TABELA[t] || maiuscula(String(t || '').replaceAll('_', ' '));
const acsFichaDe = e => { const m = (state.membros || []).find(x => String(x.registro) === String(e.registro_ref)); return m?.nome || ''; };
function acsFichasFiltra(){
  const f = acsG.f, q = norm(f.texto), p = acsRegistroP(); return (acsG.fichas || []).filter(e => (!f.pessoa || String(e.registro_ref) === f.pessoa) && (!p.de || acsDiaISO(e.ocorrido_em) >= p.de) && (!p.ate || acsDiaISO(e.ocorrido_em) <= p.ate) && (!q || norm([e.campo, e.valor_anterior, e.valor_novo, e.responsavel_email, acsFichaDe(e), acsTabelaNome(e.tabela)].join(' ')).includes(q)));
}
async function acsFichasLer(eu){
  if (!acsG.fichas){ const r = await sb.from('auditoria').select('*').order('ocorrido_em', { ascending:false }).limit(400).then(x => x, e => ({ error:e })); if (eu !== acsG.vez || !$('#acs-rg-c')) return; if (r.error){ $('#acs-rg-c').innerHTML = acsSemLeitura({ status:'erro' }, 'a trilha das fichas'); return; } acsG.fichas = r.data || []; }
  const quem = e => (state.membros || []).find(m => e.responsavel_email && [m.email_nro, m.email_pessoal].some(x => x && norm(x) === norm(e.responsavel_email)))?.nome || e.responsavel_email || 'O portal';
  $('#acs-rg-c').innerHTML = UI.tabela({ id:'acs-fichas', rotulo:'Mudanças nas fichas', linhas:acsFichasFiltra(), chave:e => e.id ?? `${e.ocorrido_em}${e.campo}${e.registro_ref}`, porVez:50, lembrar:false, ordem:['quando', -1], colunas:[
    { chave:'oque', nome:'O que mudou', valor:e => e.campo || '', html:e => `<b>${esc(e.campo ? maiuscula(String(e.campo).replaceAll('_', ' ')) : ACS_OP[e.operacao] || '')}</b><small>${esc([acsTabelaNome(e.tabela), acsFichaDe(e)].filter(Boolean).join(', '))}</small>` },
    { chave:'antes', nome:'Antes', ordena:false, cel:'rot', html:e => acsFichaValor(e.valor_anterior) }, { chave:'depois', nome:'Depois', ordena:false, cel:'rot', html:e => acsFichaValor(e.valor_novo) },
    { chave:'quem', nome:'Quem', valor:quem }, { chave:'quando', nome:'Quando', valor:e => e.ocorrido_em, html:e => `<span class="acs-fraco">${esc(maiuscula(UI.quando(e.ocorrido_em)))}</span>` }], vazio:{ titulo:'Nada com estes filtros', texto:'Aqui ficam as últimas 400 mudanças.' } });
}
