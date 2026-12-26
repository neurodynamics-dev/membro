/* ============================================================
   GESTÃO · PAINEL (#/admin)
   Quatro perguntas, nesta ordem:
     1. o que está parado, e com quem;
     2. quanto a equipe resolve, e em quanto tempo;
     3. quem entra e quem sai;
     4. quais acessos pedem cuidado.

   Só lê, e só o que as outras telas já leem: os pedidos do Atendimento, as
   jornadas de Pessoas, as revisões, os sistemas e os agentes de Acessos.
   Nada é estimado. O que o banco não guarda, ou não entrega a esta pessoa,
   a tela diz qual dado falta.

   Não chama acessos_exportar: ela anota no registro que alguém baixou a
   lista. Os vencimentos vêm da tabela, que a RLS abre para a gestão.
   ============================================================ */
const adp = { vez:0, dados:null };
const ADP_SEMANAS = 10, ADP_MESES = 12, ADP_TETO = 200, ADP_DIA = 864e5;
const adpQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const adpNum = v => v.toLocaleString('pt-BR', { maximumFractionDigits:1 });
const adpLista = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0] || '';
const adpMes = d => MES_CURTO[d.getMonth()].toLowerCase();
const adpZero = v => { const d = /^\d{4}-\d\d-\d\d$/.test(v) ? new Date(v + 'T00:00') : new Date(v); d.setHours(0, 0, 0, 0); return d; };
const adpSeg = v => { const d = adpZero(v); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
const adpMediana = l => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/* corridos, do pedido ao fim dele */
const adpDias = p => Math.max(0, (new Date(p.concluida_em) - new Date(p.criado_em)) / ADP_DIA);
const adpTempo = d => d == null ? '' : d < 1 ? `${Math.max(1, Math.round(d * 24))} h` : `${adpNum(d)} ${adpNum(d) === '1' ? 'dia' : 'dias'}`;

async function adpRpc(nome, args){
  const r = await sb.rpc(nome, args).then(x => x, e => ({ error:e || {} }));
  if (r.error) return { ok:false, status:caixaFaltaFuncao(r.error) ? 'falta' : 'erro' };
  return { ...(r.data || {}), ok:r.data?.status === 'ok', status:r.data?.status || 'erro' };
}

async function pageAdmPainel(){
  const vez = ++adp.vez;
  $('#main').innerHTML = admCab('', 'O que está parado, quanto se resolve, quem entra e sai, e os acessos que pedem cuidado.')
    + `<div id="adp" aria-busy="true"><div class="n-widgets">${['w4', 'w8', 'w12'].map(w => `<div class="n-widget ${w}">${UI.esqueleto(3)}</div>`).join('')}</div></div>`;
  const d = await adpLer(); if (vez !== adp.vez || !$('#adp')) return;
  adp.dados = d;
  const el = $('#adp'); el.removeAttribute('aria-busy');
  el.innerHTML = [['parado', 'O que está parado, e com quem', adpParado], ['resolve', 'Quanto a equipe resolve, e em quanto tempo', adpResolve],
    ['gente', 'Quem entra e quem sai', adpGente], ['acessos', 'Quais acessos pedem cuidado', adpAcessos]]
    .map(([id, titulo, fn]) => UI.secao({ id:'adp-' + id, titulo, solta:true, corpoHtml:`<div class="n-widgets">${fn(d)}</div>` })).join('');
}

/* ============================================================
   LER
   ============================================================ */
async function adpLer(){
  const ler = q => q.then(r => r.error ? null : r.data || [], () => null), dp = can();
  const [abertos, fim, jornadas, revisoes, sistemas, agentes, contas, acessos, datas] = await Promise.all([
    adpRpc('pedidos_atendimento', { p:{ limite:ADP_TETO } }), adpRpc('pedidos_atendimento', { p:{ estado:'encerrados', limite:ADP_TETO } }),
    adpRpc('jornadas_lista'), adpRpc('revisoes_lista'), adpRpc('sistemas_lista'), adpRpc('agentes_lista'),
    dp ? adpRpc('contas_pendentes') : { ok:false, status:'sem_permissao' },
    ler(sb.from('acessos_concedidos').select('registro,item_id,situacao,vence_em').in('situacao', ['ativo', 'retirando'])),
    ler(sb.from('membros').select('registro,status,data_ingresso,data_desligamento'))]);
  const d = { jornadas, revisoes, sistemas, agentes, contas, acessos, datas, antigo:false, teto:false, contagem:abertos.contagem || null, vejoTodos:abertos.vejo_todos !== false };
  if (abertos.ok){ d.abertos = abertos.pedidos || []; d.fim = fim.ok ? fim.pedidos || [] : null; d.teto = !!d.fim && (abertos.contagem?.encerrados || 0) > d.fim.length; }
  /* antes da 3.0 os pedidos moram só na tabela, sem prazo e sem responsável */
  else if (abertos.status === 'falta' && dp){
    const l = await ler(sb.from('portal_solicitacoes').select('*')); d.antigo = true;
    const c = (l || []).map(s => ({ id:s.id, protocolo:s.protocolo, titulo:s.titulo, servico:{ chave:s.tipo, nome:TIPOS_SOL[s.tipo] || s.tipo }, estado:{ aberta:'em_aprovacao', em_analise:'em_aprovacao', aprovada:'concluido', concluida:'concluido', recusada:'recusado', cancelada:'cancelado' }[s.status] || s.status,
      para:{ registro:s.registro, nome:nomeDe(s.registro) }, com:[], criado_em:s.criado_em, concluida_em:s.respondido_em || null, vence_em:null, atrasado:false, href:'#/pedidos/' + s.protocolo }));
    d.abertos = l && c.filter(p => p.estado === 'em_aprovacao'); d.fim = l && c.filter(p => p.estado !== 'em_aprovacao');
  } else { d.abertos = null; d.fim = null; d.porque = abertos.status; }
  return d;
}

/* ============================================================
   AS CONTAS (sem tela: recebem os dados, devolvem números)
   ============================================================ */
const ADP_JORNADA = { entrada:'Entrada', mudanca:'Mudança', saida:'Saída' };
/* tudo o que espera alguém, na mesma forma */
function adpEspera(d){
  const agora = Date.now(), l = (d.abertos || []).map(p => ({ id:p.id, tipo:'Pedido', titulo:p.titulo, detalhe:`${p.protocolo}, para ${p.para?.nome || 'a equipe'}`, com:p.com || [], desde:p.criado_em, vence:p.vence_em, tarde:!!p.atrasado, href:p.href }));
  if (d.jornadas.ok) (d.jornadas.jornadas || []).filter(j => ['aberta', 'marcada'].includes(j.estado) && j.proximo).forEach(j => l.push({ id:'j-' + j.id, tipo:ADP_JORNADA[j.tipo] || 'Entrada', titulo:j.proximo.nome, detalhe:`${ADP_JORNADA[j.tipo] || 'Entrada'} de ${j.pessoa?.nome || 'alguém'}`, com:j.proximo.pessoas || [], desde:j.criado_em,
    vence:j.proximo.vence_em, tarde:j.atrasados > 0 || (!!j.proximo.vence_em && new Date(j.proximo.vence_em) < agora), href:'#/pessoas/entrada/' + j.id }));
  if (d.revisoes.ok) (d.revisoes.revisoes || []).filter(r => r.estado === 'aberta' && r.feitos < r.total).forEach(r => l.push({ id:'r-' + r.id, tipo:'Revisão', titulo:r.nome, detalhe:`${r.feitos} de ${adpQtd(r.total, 'acesso conferido', 'acessos conferidos')}`, com:[], desde:r.aberta_em, vence:r.prazo, tarde:!!r.atrasada, href:'#/acessos/revisoes/' + r.id }));
  return l.sort((a, b) => b.tarde - a.tarde || String(a.vence || '9').localeCompare(String(b.vence || '9')) || String(a.desde).localeCompare(String(b.desde)));
}
/* por pessoa: o que passa por duas conta para as duas */
function adpPorPessoa(l){
  const m = new Map(); l.forEach(x => x.com.forEach(p => { const k = m.get(p.registro) || { pessoa:p, n:0, tarde:0 }; k.n++; if (x.tarde) k.tarde++; m.set(p.registro, k); }));
  return [...m.values()].sort((a, b) => b.tarde - a.tarde || b.n - a.n || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt-BR'));
}
const adpDecidido = p => ['concluido', 'recusado'].includes(p.estado) && p.concluida_em;
/* as últimas semanas inteiras de que há dado, até esta */
function adpSemanas(d){
  const todos = [...d.abertos, ...d.fim], hoje = adpSeg(Date.now()), k = v => Math.round((hoje - adpSeg(v)) / ADP_DIA / 7);
  /* com o teto atingido, a lista só é completa a partir do mais antigo que veio */
  const base = d.teto ? d.fim : todos, antigo = base.map(p => p.criado_em).sort()[0], n = antigo ? Math.min(ADP_SEMANAS, Math.max(2, k(antigo) + (d.teto ? 0 : 1))) : 0;
  const seg = Array.from({ length:n }, (_, i) => { const x = new Date(hoje); x.setDate(x.getDate() - (n - 1 - i) * 7); return x; }), casa = v => n - 1 - k(v);
  const entraram = Array(n).fill(0), decididos = Array.from({ length:n }, () => []), dentro = [];
  todos.forEach(p => { const i = casa(p.criado_em); if (i >= 0 && i < n) entraram[i]++; });
  d.fim.forEach(p => { if (!p.concluida_em) return; const i = casa(p.concluida_em); if (i < 0 || i >= n) return; dentro.push(p); if (adpDecidido(p)) decididos[i].push(adpDias(p)); });
  return { n, pontos:seg.map(x => `${x.getDate()} ${adpMes(x)}`), entraram, resolvidos:decididos.map(l => l.length), tempo:decididos.map(l => { const m = adpMediana(l); return m == null ? null : Math.round(m * 10) / 10; }), dentro, dias:decididos.flat() };
}
function adpPorServico(l){
  const m = new Map(); l.filter(adpDecidido).forEach(p => { const k = p.servico?.chave || 'outro', x = m.get(k) || { nome:adpServico(p.servico), dias:[] }; x.dias.push(adpDias(p)); m.set(k, x); });
  return [...m.values()].map(x => ({ nome:x.nome, n:x.dias.length, v:adpMediana(x.dias) })).sort((a, b) => b.v - a.v);
}
const adpServico = s => ({ acesso:'Acesso', outro:'Outro pedido' })[s?.chave] || s?.nome || 'Outro pedido';
/* por mês, do que está escrito na ficha */
function adpMeses(l){
  const h = new Date(), m = Array.from({ length:ADP_MESES }, (_, i) => new Date(h.getFullYear(), h.getMonth() - (ADP_MESES - 1 - i), 1)), k = v => { const x = adpZero(v); return ADP_MESES - 1 - ((h.getFullYear() - x.getFullYear()) * 12 + h.getMonth() - x.getMonth()); };
  const conta = campo => { const r = Array(ADP_MESES).fill(0); l.forEach(x => { if (!x[campo] || adpZero(x[campo]) > h) return; const i = k(x[campo]); if (i >= 0 && i < ADP_MESES) r[i]++; }); return r; };
  const saiu = x => ['Desligado', 'Egresso'].includes(x.status), fora = x => saiu(x) || x.status === 'Sob demanda';
  return { pontos:m.map(x => adpMes(x) + (x.getMonth() === 0 ? ` ${x.getFullYear()}` : '')), entraram:conta('data_ingresso'), sairam:conta('data_desligamento'), hoje:l.filter(x => !fora(x)).length,
    semEntrada:l.filter(x => !fora(x) && !x.data_ingresso).length, semSaida:l.filter(x => saiu(x) && !x.data_desligamento).length };
}
/* quantos acessos vencem em cada uma das próximas semanas, a começar por esta */
function adpVencimentos(l, n = 8){
  const seg = adpSeg(Date.now()), r = Array(n).fill(0), agora = Date.now(); let depois = 0, sem = 0, passou = 0;
  l.filter(a => a.situacao === 'ativo').forEach(a => { if (!a.vence_em) return sem++; if (new Date(a.vence_em) < agora) return passou++; const i = Math.round((adpSeg(a.vence_em) - seg) / ADP_DIA / 7); i < n ? r[i]++ : depois++; });
  return { pontos:r.map((_, i) => { const x = new Date(seg); x.setDate(x.getDate() + i * 7); return `${x.getDate()} ${adpMes(x)}`; }), valores:r, depois, sem, passou };
}

/* ============================================================
   DESENHAR
   ============================================================ */
/* dentro de uma seção com título, o do bloco desce um nível */
const adpBloco = o => UI.widget(o).replace('<h2>', '<h3>').replace('</h2>', '</h3>');
const adpFalta = (r, oque) => UI.vazio({ titulo:'Falta o dado', texto:r?.status === 'falta' ? `${oque} quando o banco receber a versão 3.0.` : r?.status === 'sem_permissao' ? 'O banco não entrega esta conta ao seu papel.' : 'Não foi possível ler agora. Abra o Painel de novo em alguns minutos.' });

/* ---------- 1. o que está parado, e com quem ---------- */
function adpParado(d){
  if (!d.abertos && !d.jornadas.ok) return adpBloco({ titulo:'Fora do prazo', tam:'w12', corpoHtml:adpFalta({ status:d.porque }, 'A conta aparece') });
  const l = adpEspera(d), tarde = l.filter(x => x.tarde), por = adpPorPessoa(l), tipo = (n, nome, href) => [n, nome, href, ''];
  const de = t => tarde.filter(t).length, pri = tarde.find(x => x.vence), ha = pri ? Math.max(1, Math.round((adpZero(Date.now()) - adpZero(pri.vence)) / ADP_DIA)) : 0;
  const luz = `<section class="n-widget w4 luz adp-luz">${UI.pintura('seda', { noite:true })}<header><h3>${d.antigo ? 'Em aberto' : 'Fora do prazo'}</h3></header><div class="n-widget-corpo">
    <p class="n-mz-n">${d.antigo ? `${l.length}<small>${l.length === 1 ? 'pedido' : 'pedidos'}</small>` : `${tarde.length}<small>de ${adpQtd(l.length, 'coisa em aberto', 'coisas em aberto')}</small>`}</p>
    <p class="adp-frase">${d.antigo ? 'Quantos passaram do prazo, o portal ainda não sabe: os pedidos ganham prazo quando o banco receber a versão 3.0.' : !tarde.length ? 'Nada passou do prazo.' : pri ? `O mais antigo venceu há ${adpQtd(ha, 'dia', 'dias')}${pri.com.length ? ` e está com ${esc(adpLista(pri.com.map(p => p.nome)))}` : ''}.` : ''}</p>
    ${UI.tipos([tipo(de(x => x.tipo === 'Pedido'), 'dos pedidos', '#/pedidos/atendimento'), tipo(de(x => ['Entrada', 'Mudança', 'Saída'].includes(x.tipo)), 'das entradas e saídas', '#/pessoas/entrada'), tipo(de(x => x.tipo === 'Revisão'), 'das revisões', '#/acessos/revisoes')])}</div></section>`;
  const semDono = l.filter(x => !x.com.length && x.tipo !== 'Revisão').length, mais = por.slice(6);
  const quem = adpBloco({ titulo:'Com quem está o que espera?', tam:'w8', corpoHtml:!por.length ? UI.vazio(d.antigo ? { titulo:'Falta o dado', texto:'O portal passa a dizer com quem está cada pedido quando o banco receber a versão 3.0.' } : { titulo:'Ninguém com nada em aberto', texto:'Quando um pedido ou uma entrada esperar alguém, o nome aparece aqui.' })
    : UI.barras(por.slice(0, 6).map(x => ({ nome:x.pessoa.nome, v:x.n, sub:x.tarde ? `${x.tarde} fora do prazo` : '', href:'#/pessoas/' + x.pessoa.registro })), { un:'em aberto', rotulo:'Coisas em aberto com cada pessoa' })
      + `<p class="n-ajuda">${[mais.length ? `Mais ${adpQtd(mais.length, 'pessoa tem', 'pessoas têm')} algo em aberto.` : '', semDono ? `${adpQtd(semDono, 'está', 'estão')} sem responsável.` : '', 'O que espera duas pessoas conta para as duas.', d.vejoTodos ? '' : 'Aqui entram só os pedidos que passam por você.'].filter(Boolean).join(' ')}</p>` });
  const tabela = UI.tabela({ id:'adp-espera', rotulo:'O que está em aberto', linhas:l, chave:x => x.id, conta:['em aberto', 'em aberto'], href:x => x.href, nomeDe:x => x.titulo, porVez:8, ordem:null,
    inicial:{ filtros:{ prazo:tarde.length ? 'tarde' : '' } }, busca:{ exemplo:'Buscar pedido ou pessoa', texto:x => `${x.titulo} ${x.detalhe} ${x.com.map(p => p.nome).join(' ')}` },
    filtros:[{ chave:'prazo', nome:'Prazo', opcoes:[['', 'Todos'], ['tarde', 'Fora do prazo']], passa:(x, v) => v === 'tarde' ? x.tarde : true }, { chave:'tipo', nome:'O que é', opcoes:[['', 'Tudo'], ...[...new Set(l.map(x => x.tipo))].map(t => [t, t])], valor:x => x.tipo }],
    colunas:[{ chave:'titulo', nome:'O que espera', largura:'38%', valor:x => x.titulo, html:x => `<span class="adp-tit"><b>${esc(x.titulo)}</b><small>${esc(x.detalhe)}</small></span>` },
      { chave:'com', nome:'Com quem', valor:x => x.com.map(p => p.nome).join(', '), html:x => x.com.length === 1 ? UI.pessoa(x.com[0], false, 'p') : x.com.length ? `<span class="adp-com">${UI.pessoas(x.com, 3)}<span>${esc(adpLista(x.com.map(p => p.nome)))}</span></span>` : `<span class="adp-fraco">${x.tipo === 'Revisão' ? 'Quem cuida de cada sistema' : 'Sem responsável'}</span>` },
      { chave:'desde', nome:'Desde', cel:'nao', valor:x => x.desde, html:x => esc(UI.dataCurta(x.desde)) },
      { chave:'vence', nome:'Prazo', cel:'fim', valor:x => x.vence, html:x => !x.vence ? '<span class="adp-fraco">Sem prazo</span>' : x.tarde ? `<span class="adp-tarde">${esc(maiuscula(UI.prazo(x.vence)))}</span>` : esc(maiuscula(UI.prazo(x.vence))) }],
    vazio:{ titulo:'Nada em aberto', texto:'Pedidos, entradas, saídas e revisões aparecem aqui enquanto esperam alguém.' } });
  return luz + quem + adpBloco({ titulo:'O que espera, do mais atrasado ao mais recente', tam:'w12', acaoHtml:d.antigo ? '<a href="#/admin/solicitacoes">Abrir as solicitações</a>' : '<a href="#/pedidos/atendimento">Abrir o atendimento</a>', corpoHtml:tabela });
}

/* ---------- 2. quanto a equipe resolve, e em quanto tempo ---------- */
function adpResolve(d){
  if (!d.abertos || !d.fim) return adpBloco({ titulo:'Pedidos resolvidos', tam:'w12', corpoHtml:adpFalta({ status:d.abertos ? 'erro' : d.porque }, 'A conta aparece') });
  const s = adpSemanas(d), dec = s.dentro.filter(adpDecidido), entrou = s.entraram.reduce((a, b) => a + b, 0), q = [...s.dias].sort((a, b) => a - b), p90 = q.length >= 10 ? q[Math.ceil(q.length * .9) - 1] : null, med = adpMediana(q);
  if (!dec.length) return adpBloco({ titulo:'Pedidos resolvidos', tam:'w12', corpoHtml:UI.vazio({ titulo:'Nenhum pedido resolvido ainda', texto:'Com o primeiro pedido decidido, as semanas e o tempo de resposta aparecem aqui.' }) });
  const jan = `Nas últimas ${s.n} semanas`, teto = d.teto ? ` O banco entrega os ${ADP_TETO} últimos encerrados, por isso a conta começa em ${s.pontos[0]}.` : '';
  const como = [['concluido', 'Atendidos', 'ok'], ['recusado', 'Recusados', 'erro'], ['cancelado', 'Cancelados por quem pediu', 'neutro'], ['expirado', 'Encerrados por falta de resposta', 'atencao']].map(([k, nome, tom]) => ({ nome, tom, v:s.dentro.filter(p => p.estado === k).length })).filter(x => x.v);
  const serv = adpPorServico(s.dentro);
  return adpBloco({ titulo:'Quantos pedidos entram e quantos se resolvem por semana?', tam:'w7', corpoHtml:`<p class="adp-frase">${jan}, ${adpQtd(entrou, 'entrou', 'entraram')} e ${adpQtd(dec.length, 'foi resolvido', 'foram resolvidos')}.${teto}</p>`
      + UI.colunas({ rotulo:'Pedidos por semana, pela segunda-feira', pontos:s.pontos, un:'pedidos', series:[{ nome:'Entraram', valores:s.entraram, cor:3 }, { nome:'Resolvidos', valores:s.resolvidos, cor:1 }] }) })
    + adpBloco({ id:'adp-tempo', titulo:'Em quantos dias um pedido se resolve?', tam:'w5', corpoHtml:`<p class="adp-frase">Metade sai em até ${adpTempo(med)}${p90 != null ? `, e nove em cada dez em até ${adpTempo(p90)}` : ''}.</p>`
      + UI.linhas({ rotulo:'Tempo do meio, por semana em que o pedido foi resolvido', pontos:s.pontos, un:'dias', area:true, series:[{ nome:'Tempo do meio', valores:s.tempo, cor:1 }] }) + '<p class="n-ajuda">Dias corridos. Semana sem pedido resolvido fica sem ponto.</p>' })
    + adpBloco({ titulo:'Que pedido demora mais?', tam:'w7', corpoHtml:UI.barras(serv.slice(0, 6).map(x => ({ nome:x.nome, v:Math.round(x.v * 10) / 10, texto:adpTempo(x.v), sub:adpQtd(x.n, 'pedido', 'pedidos') })), { rotulo:'Tempo do meio de cada tipo de pedido' }) })
    + adpBloco({ titulo:'Como os pedidos terminam?', tam:'w5', corpoHtml:UI.fatias(como, { rotulo:`Como terminaram os ${s.dentro.length} pedidos encerrados`, un:'pedidos' }) });
}

/* ---------- 3. quem entra e quem sai ---------- */
function adpGente(d){
  let html = '';
  if (!d.datas) html += adpBloco({ titulo:'Quantas pessoas entram e saem por mês?', tam:'w7', corpoHtml:adpFalta({ status:'erro' }) });
  else { const m = adpMeses(d.datas), ent = m.entraram.reduce((a, b) => a + b, 0), sai = m.sairam.reduce((a, b) => a + b, 0), faltam = [m.semEntrada ? `${adpQtd(m.semEntrada, 'ficha está', 'fichas estão')} sem a data de entrada` : '', m.semSaida ? `${adpQtd(m.semSaida, 'está', 'estão')} sem a data de saída` : ''].filter(Boolean);
    html += adpBloco({ titulo:'Quantas pessoas entram e saem por mês?', tam:'w7', acaoHtml:'<a href="#/pessoas">Ver as pessoas</a>', corpoHtml:`<p class="adp-frase">${m.hoje} na equipe hoje. Em 12 meses, ${adpQtd(ent, 'entrou', 'entraram')} e ${adpQtd(sai, 'saiu', 'saíram')}.</p>`
      + (ent + sai ? UI.colunas({ rotulo:'Pessoas por mês, pelas datas da ficha', pontos:m.pontos, un:'pessoas', series:[{ nome:'Entraram', valores:m.entraram, cor:5 }, { nome:'Saíram', valores:m.sairam, cor:2 }] }) : UI.vazio({ titulo:'Nenhuma entrada ou saída com data', texto:'As datas vêm da ficha de cada pessoa.' }))
      + (faltam.length ? `<p class="n-ajuda">Fora da conta: ${adpLista(faltam)}. Escreva a data na ficha para elas entrarem.</p>` : '') }); }
  const j = d.jornadas, l = j.ok ? (j.jornadas || []).filter(x => ['aberta', 'marcada'].includes(x.estado)) : [];
  return html + adpBloco({ titulo:'Quem está entrando ou saindo agora?', tam:'w5', acaoHtml:j.ok ? '<a href="#/pessoas/entrada">Ver todas</a>' : '', corpoHtml:!j.ok ? adpFalta(j, 'As entradas e saídas aparecem') : !l.length ? UI.vazio({ titulo:'Ninguém entrando nem saindo', texto:'Uma entrada, uma mudança de grupo ou uma saída aberta aparece aqui, com o próximo passo.' })
    : UI.lista(l.slice(0, 5).map(x => UI.item({ href:'#/pessoas/entrada/' + x.id, iconeHtml:UI.retrato(x.pessoa), titulo:x.pessoa.nome, quebra:true,
        detalheHtml:`<span class="${x.atrasados ? 'adp-tarde' : ''}">${esc(ADP_JORNADA[x.tipo] || 'Entrada')} em ${esc(UI.dataCurta(x.data))}${x.atrasados ? `, ${adpQtd(x.atrasados, 'passo atrasado', 'passos atrasados')}` : ''}</span>${x.proximo ? `<span class="adp-passo">Agora: ${esc(x.proximo.nome)}, com ${esc(adpLista((x.proximo.pessoas || []).map(p => p.nome)) || 'ninguém definido')}</span>` : ''}${adpAndou(x.feitos, x.total, 'passos')}` }))) }) + '';
}
const adpAndou = (feitos, total, un) => `<span class="adp-andou">${UI.partes([[feitos, ''], [total - feitos, 'falta']], `${feitos} de ${total} ${un}`)}<span>${feitos} de ${total}</span></span>`;

/* ---------- 4. quais acessos pedem cuidado ---------- */
function adpCuidados(d){
  const l = [], poe = (icone, titulo, detalhe, href, tom) => l.push({ icone, titulo, detalhe, href, tom }), sis = d.sistemas.ok ? (d.sistemas.sistemas || []).filter(s => s.ativo !== false) : [], nomeSis = id => sis.find(s => s.id === id)?.nome || 'um sistema';
  const st = new Map((d.datas || state.membros || []).map(m => [m.registro, m.status])), saiu = r => ['Desligado', 'Egresso'].includes(st.get(r)), nomes = (l, n = 3) => { const u = [...new Set(l)]; return adpLista(u.length > n ? [...u.slice(0, n), `mais ${u.length - n}`] : u); };
  if (d.acessos){
    const ex = d.acessos.filter(a => a.situacao === 'ativo' && saiu(a.registro)), ret = d.acessos.filter(a => a.situacao === 'retirando');
    if (ex.length) poe('alerta', `${adpQtd(ex.length, 'acesso ativo de quem já saiu', 'acessos ativos de quem já saiu')}`, nomes(ex.map(a => nomeDe(a.registro))), `#/pessoas/${ex[0].registro}/acessos`);
    if (ret.length) poe('chave', `${adpQtd(ret.length, 'acesso espera ser retirado', 'acessos esperam ser retirados')}`, nomes(ret.map(a => `${nomeDe(a.registro)} em ${nomeSis(a.item_id)}`)), '#/acessos/sistemas');
  }
  sis.filter(s => s.sem_dono).forEach(s => poe('sistema', `${s.nome} está sem dono`, s.pessoas ? `${adpQtd(s.pessoas, 'pessoa entra', 'pessoas entram')}, e ninguém responde pelo sistema` : 'Ninguém responde pelo sistema', '#/acessos/sistemas/' + (s.chave || s.id)));
  if (d.agentes.ok){ const v = (d.agentes.agentes || []).filter(a => a.situacao === 'vencido'), sem = d.agentes.sem_cadastro || [];
    if (sem.length) poe('agente', `${adpQtd(sem.length, 'agente entra', 'agentes entram')} sem cadastro`, 'Diga de quem é e o que ele pode fazer, ou desconecte', '#/acessos/agentes');
    if (v.length) poe('agente', `${adpQtd(v.length, 'agente está', 'agentes estão')} com o prazo vencido`, nomes(v.map(a => a.nome)), '#/acessos/agentes'); }
  if (d.contas.ok && d.contas.contas?.length) poe('conta', `${adpQtd(d.contas.contas.length, 'conta', 'contas')} sem ficha`, 'Alguém entrou e ainda não está ligado a uma pessoa da equipe', '#/acessos/contas');
  return l;
}
function adpAcessos(d){
  if (!d.sistemas.ok && !d.acessos && !d.revisoes.ok) return adpBloco({ titulo:'Acessos', tam:'w12', corpoHtml:adpFalta(d.sistemas, 'Donos, prazos e revisões aparecem') });
  const c = adpCuidados(d), v = d.acessos && adpVencimentos(d.acessos), total = v ? v.valores.reduce((a, b) => a + b, 0) : 0;
  const sens = d.sistemas.ok ? (d.sistemas.sistemas || []).filter(s => s.ativo !== false && !s.pai && ['critico', 'restrito'].includes(s.sensibilidade) && s.pessoas).sort((a, b) => (b.sensibilidade === 'critico') - (a.sensibilidade === 'critico') || b.pessoas - a.pessoas) : [];
  const rev = d.revisoes.ok ? (d.revisoes.revisoes || []).filter(r => r.estado === 'aberta') : [], ultima = d.revisoes.ok ? (d.revisoes.revisoes || []).filter(r => r.estado !== 'aberta').map(r => r.prazo).sort().at(-1) : null;
  return adpBloco({ titulo:'O que alguém precisa resolver?', tam:'w5', corpoHtml:UI.lista(c.map(x => UI.item({ href:x.href, iconeHtml:UI.quadro(x.icone), titulo:x.titulo, detalhe:x.detalhe, quebra:true })), UI.vazio({ titulo:'Nada pede cuidado', texto:'Sistema sem dono, conta sem ficha, agente vencido e acesso de quem saiu aparecem aqui.' }))
      + (d.agentes.ok && d.sistemas.ok ? '' : `<p class="n-ajuda">${[!d.sistemas.ok && 'Sistemas sem dono', !d.agentes.ok && 'Agentes vencidos'].filter(Boolean).join(' e ')} aparecem quando o banco receber a versão 3.0.</p>`) })
    + adpBloco({ titulo:'Quantos acessos vencem nas próximas semanas?', tam:'w7', corpoHtml:!v ? adpFalta({ status:'falta' }, 'Os acessos passam a ter prazo') : `<p class="adp-frase">${total ? `${adpQtd(total, 'acesso vence', 'acessos vencem')} em até ${v.valores.length} semanas.` : `Nenhum acesso vence em até ${v.valores.length} semanas.`}${v.passou ? ` ${adpQtd(v.passou, 'já passou', 'já passaram')} da data e ${v.passou === 1 ? 'espera' : 'esperam'} a baixa.` : ''}</p>`
      + UI.colunas({ rotulo:'Acessos que vencem, pela segunda-feira da semana', pontos:v.pontos, un:'acessos', series:[{ nome:'Vencem', valores:v.valores, previsto:0, cor:6 }] }) + `<p class="n-ajuda">${[v.depois ? `${adpQtd(v.depois, 'vence', 'vencem')} depois disso` : '', v.sem ? `${adpQtd(v.sem, 'não tem', 'não têm')} prazo` : ''].filter(Boolean).join(' e ') || 'Todos os acessos com prazo estão no gráfico'}.</p>` })
    + adpBloco({ titulo:'Quanto falta conferir?', tam:'w5', acaoHtml:d.revisoes.ok ? '<a href="#/acessos/revisoes">Ver as revisões</a>' : '', corpoHtml:!d.revisoes.ok ? adpFalta(d.revisoes, 'As revisões aparecem') : !rev.length ? UI.vazio({ titulo:'Nenhuma revisão aberta', texto:ultima ? `A última terminou em ${UI.dataCurta(ultima)}.` : 'Uma revisão pergunta, acesso por acesso, se ele fica ou sai.' })
      : UI.lista(rev.map(r => UI.item({ href:'#/acessos/revisoes/' + r.id, titulo:r.nome, quebra:true, detalheHtml:`<span class="${r.atrasada ? 'adp-tarde' : ''}">${esc(maiuscula(UI.prazo(r.prazo)))}</span>${adpAndou(r.feitos, r.total, 'acessos conferidos')}` }))) })
    + adpBloco({ titulo:'Quantas pessoas entram no que é mais sensível?', tam:'w7', acaoHtml:'<a href="#/acessos/sistemas">Ver os sistemas</a>', corpoHtml:!d.sistemas.ok ? adpFalta(d.sistemas, 'A lista aparece') : !sens.length ? UI.vazio({ titulo:'Nenhum sistema crítico ou restrito', texto:'A sensibilidade de cada sistema é escolhida na ficha dele.' })
      : UI.barras(sens.slice(0, 7).map(s => ({ nome:s.nome, v:s.pessoas, sub:s.sensibilidade === 'critico' ? 'crítico' : 'restrito', tom:'serie-6', href:'#/acessos/sistemas/' + (s.chave || s.id) })), { un:'pessoas', rotulo:'Pessoas em cada sistema crítico ou restrito' }) });
}
