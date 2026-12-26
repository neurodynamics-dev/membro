/* ============================================================
   ACESSOS · QUEM TEM O QUÊ
   Pessoas por sistemas, para conferir a equipe inteira de uma vez. Tudo sai
   de uma leitura só (acessos_exportar), que o banco registra: a barra do
   alto filtra as três formas.

     matriz    pessoas nas linhas, sistemas nas colunas (tela larga)
     pessoa    uma pessoa por linha, e a folha dela com tudo o que tem
     sistema   um sistema por linha, e a ficha dele
     lista     uma linha por acesso, a que vai para a planilha
   ============================================================ */
const acsM = { linhas:[], sis:new Map(), busca:'', grupos:[], sens:'', ver:'', forma:null };
const ACS_VER = { vence:['Vencem em duas semanas', l => l.situacao === 'ativo' && !!l.vence_em && acsDias(l.vence_em) <= ACS_LOGO], retirando:['Falta retirar', l => l.situacao === 'retirando'], preparando:['Falta liberar', l => l.situacao === 'preparando'],
  critico:['Em sistema crítico', l => acsM.sis.get(l.chave)?.sensibilidade === 'critico'], direto:['Dados sem pedido', l => l.origem === 'direto'], semprazo:['Sem prazo', l => !l.vence_em && l.origem !== 'grupo'] };
const acsEstreito = () => matchMedia('(max-width:760px)').matches;

async function pageAcsMatriz(){
  const vez = acs.vez, calmo = acs.calmo, q = new URLSearchParams(location.hash.split('?')[1] || ''), cab = guia => UI.cab({ titulo:'Quem tem o quê', guia, acoes:[`<button type="button" class="btn ghost" onclick="acsMatrizBaixar()">${UI.ic('baixar')}Baixar planilha</button>`] });
  acsEspera(cab('Lendo os acessos da equipe.') + acsSecoes('matriz', true) + UI.esqueleto(6));
  const [e, s] = await Promise.all([acsRpc('acessos_exportar'), acsRpc('sistemas_lista')]); if (!acsAqui(vez)) return;
  let r = e, nota = '';
  if (e.status === 'falta'){ r = await acsMatrizDeAntes(); if (!acsAqui(vez)) return; nota = UI.nota('atencao', 'Níveis, prazos e grupos aparecem quando o banco receber a versão 3.0.'); }
  if (!r.ok){ $('#main').innerHTML = UI.cab({ titulo:'Quem tem o quê' }) + acsSecoes('matriz', !!s.ok && s.sistemas.some(x => x.gere)) + acsSemLeitura(r, 'a lista de quem tem o quê'); return; }
  acsM.sis = new Map((s.ok ? s.sistemas : r.sistemas || []).map(x => [x.chave, x])); acsM.linhas = r.linhas.map(l => ({ ...l, id:`${l.registro}:${l.chave}` }));
  acsM.linhas.forEach(l => { if (!acsM.sis.has(l.chave)) acsM.sis.set(l.chave, { chave:l.chave, id:l.item_id, nome:l.item, niveis:[] }); });
  acs.sistemas = new Map([...acsM.sis.values()].map(x => [x.id, x]));
  if (!calmo) Object.assign(acsM, { ver:ACS_VER[q.get('ver')] ? q.get('ver') : '', busca:'', grupos:[], sens:'' });
  const n = k => acsM.linhas.filter(ACS_VER[k][1]).length, gente = new Set(acsM.linhas.map(l => l.registro)).size, criticas = new Set(acsM.linhas.filter(ACS_VER.critico[1]).map(l => l.registro)).size;
  const grupos = [...new Set(acsM.linhas.flatMap(l => acsGruposDe(l.registro)))].sort((a, b) => a.localeCompare(b, 'pt'));
  $('#main').innerHTML = cab(`${acsNumero(gente, 'pessoa', 'pessoas', true)} e ${acsM.linhas.length} acessos${acsCuida() ? '' : ', nos sistemas de que você cuida'}. ${acsEstreito() ? 'Abra uma pessoa ou um sistema para ver por quê.' : 'Clique em um cruzamento para ver por quê.'}`) + nota + acsSecoes('matriz', true)
    + `<div class="acs-tiles">${UI.metricas([[n('vence'), 'Vencem em duas semanas', { href:'#vence' }], [n('retirando'), 'Falta retirar', { href:'#retirando' }], [n('preparando'), 'Falta liberar', { href:'#preparando' }], [criticas, 'Pessoas em sistema crítico', { href:'#critico' }]])}</div>
    <section class="n-superficie" id="acs-mat"><div class="n-barra">
      <div class="n-busca">${UI.ic('buscar')}<input type="search" id="acs-mat-q" placeholder="Pessoa ou sistema" aria-label="Buscar pessoa ou sistema" autocomplete="off" value="${esc(acsM.busca)}"></div>
      ${grupos.length ? `<button type="button" class="n-filtro acs-grupos" id="acs-mat-g" aria-expanded="${!!acsM.grupos.length}" aria-controls="acs-mat-gs" onclick="acsMatrizGrupos(this)">Grupos <b></b>${UI.ic('baixo')}</button>` : ''}${UI.filtro({ id:'acs-mat-s', nome:'Cuidado', valor:acsM.sens, opcoes:[['', 'Todos'], ...Object.entries(ACS_SENS).map(([k, v]) => [k, v[1]])] })}
      ${UI.filtro({ id:'acs-mat-v', nome:'Mostrar', valor:acsM.ver, opcoes:[['', 'Tudo'], ...Object.entries(ACS_VER).map(([k, v]) => [k, v[0]])] })}
      <span id="acs-mat-f"></span><span class="total" id="acs-mat-n" aria-live="polite"></span></div><div id="acs-mat-gs"${acsM.grupos.length ? '' : ' hidden'}>${UI.escolhas({ nome:'acs-mat-gr', varias:true, rotulo:'Mostrar quem está em', valor:acsM.grupos, itens:grupos.map(g => [g, g]), aoMudar:'acsMatrizEscolhe()' })}</div><div id="acs-mat-c"></div></section>`;
  const liga = (id, k) => { $(id).addEventListener(k === 'busca' ? 'input' : 'change', ev => { acsM[k] = ev.target.value; acsMatrizDesenha(); }); };
  liga('#acs-mat-q', 'busca'); liga('#acs-mat-s', 'sens'); liga('#acs-mat-v', 'ver');
  $('.acs-tiles').addEventListener('click', ev => { const a = ev.target.closest('a'); if (!a) return; ev.preventDefault(); const k = a.getAttribute('href').slice(1); acsM.ver = acsM.ver === k ? '' : k; $('#acs-mat-v').value = acsM.ver; acsMatrizDesenha(); });
  acsM.mq ||= (() => { const m = matchMedia('(max-width:760px)'); m.addEventListener('change', () => { if ($('#acs-mat-c')){ acsM.forma = null; acsMatrizDesenha(); } }); return m; })();
  acsMatrizDesenha();
}
/* antes da 3.0.0: a tabela de sempre, sem nível nem prazo */
async function acsMatrizDeAntes(){
  if (!acsCuida()) return { ok:false, status:'sem_permissao' };
  const r = await sb.from('acessos_concedidos').select('*').eq('ativo', true).then(x => x, e => ({ error:e })); if (r.error) return { ok:false, status:'erro', erro:r.error };
  const itens = (state.itensAcesso || []).map(i => ({ ...i, chave:i.chave || i.id, niveis:[] })), por = new Map(itens.map(i => [i.id, i]));
  return { ok:true, sistemas:itens, linhas:(r.data || []).filter(a => por.has(a.item_id)).map(a => ({ registro:a.registro, nome:nomeDe(a.registro), item_id:a.item_id, item:por.get(a.item_id).nome, chave:por.get(a.item_id).chave, nivel:null, nivel_nome:'Tem acesso', situacao:'ativo', origem:'direto', origem_nome:'Registro anterior', desde:a.concedido_em, vence_em:null })) };
}
const acsGruposDe = reg => (state.membros || []).find(m => m.registro === reg)?.grupos || [];
const acsPessoaDe = l => { const m = (state.membros || []).find(x => x.registro === l.registro); return { registro:l.registro, nome:l.nome, cargo:m?.cargo || null, foto_url:m?.foto_url || null }; };
function acsMatrizLinhas(){
  const q = norm(acsM.busca).split(/\s+/).filter(Boolean), ver = ACS_VER[acsM.ver]?.[1];
  return acsM.linhas.filter(l => (!acsM.grupos.length || acsGruposDe(l.registro).some(g => acsM.grupos.includes(g))) && (!acsM.sens || acsM.sis.get(l.chave)?.sensibilidade === acsM.sens) && (!ver || ver(l)) && (!q.length || (t => q.every(p => t.includes(p)))(norm(`${l.nome} ${l.item} ${acsM.sis.get(l.chave)?.pai?.nome || ''}`))));
}
function acsMatrizForma(f){ acsM.forma = f; acsMatrizDesenha(); }
function acsMatrizDesenha(){
  const c = $('#acs-mat-c'); if (!c) return;
  const formas = acsEstreito() ? [['pessoa', 'Por pessoa'], ['sistema', 'Por sistema']] : [['matriz', 'Matriz'], ['lista', 'Lista']]; if (!formas.some(([k]) => k === acsM.forma)) acsM.forma = formas[0][0];
  const l = acsMatrizLinhas(), pessoas = new Set(l.map(x => x.registro)).size;
  $('#acs-mat-f').innerHTML = UI.recorte(formas, acsM.forma, 'acsMatrizForma', 'Forma'); $('#acs-mat-n').textContent = `${pessoas} ${pessoas === 1 ? 'pessoa' : 'pessoas'}, ${l.length} ${l.length === 1 ? 'acesso' : 'acessos'}`;
  document.querySelectorAll('#acs-mat .n-filtro select').forEach(f => f.parentElement.classList.toggle('on', !!f.value)); const bg = $('#acs-mat-g'); if (bg){ bg.classList.toggle('on', !!acsM.grupos.length); bg.querySelector('b').textContent = acsM.grupos.length > 1 ? `${acsM.grupos.length} escolhidos` : acsM.grupos[0] || 'Todos'; }
  document.querySelectorAll('.acs-tiles a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + acsM.ver));
  if (!l.length){ c.innerHTML = UI.vazio({ titulo:acsM.linhas.length ? 'Nada com estes filtros' : 'Ninguém tem acesso ainda', texto:acsM.linhas.length ? 'Tire um filtro para voltar a ver a equipe.' : 'Os acessos aparecem aqui conforme os pedidos forem aprovados.', acaoHtml:acsM.linhas.length ? '<button type="button" class="btn ghost" onclick="acsMatrizLimpa()">Limpar</button>' : '' }); return; }
  c.innerHTML = { matriz:acsMatrizCruza, lista:acsMatrizLista, pessoa:acsMatrizPessoas, sistema:acsMatrizSistemas }[acsM.forma](l);
}
function acsMatrizLimpa(){ Object.assign(acsM, { busca:'', grupos:[], sens:'', ver:'' }); ['q', 's', 'v'].forEach(k => { $('#acs-mat-' + k).value = ''; }); document.querySelectorAll('[name=acs-mat-gr]').forEach(c => { c.checked = false; }); acsMatrizDesenha(); }
/* vários grupos de uma vez: é uma escolha múltipla, e só ela é pílula */
function acsMatrizGrupos(bt){ const el = $('#acs-mat-gs'); el.hidden = !el.hidden; bt.setAttribute('aria-expanded', !el.hidden); if (!el.hidden) el.querySelector('input')?.focus(); }
function acsMatrizEscolhe(){ acsM.grupos = [...document.querySelectorAll('[name=acs-mat-gr]:checked')].map(c => c.value); acsMatrizDesenha(); }
/* o que há dentro de um sistema fica ao lado dele; depois, o que pede mais cuidado */
function acsMatrizColunas(l){
  const usados = new Set(l.map(x => x.chave)), todos = [...acsM.sis.values()].filter(s => usados.has(s.chave)), raiz = s => s.pai?.chave || s.chave, peso = s => ACS_SENS[(acsM.sis.get(raiz(s)) || s).sensibilidade]?.[0] || 0, filhos = new Map();
  todos.forEach(s => filhos.set(raiz(s), (filhos.get(raiz(s)) || 0) + 1));
  return { colunas:todos.sort((a, b) => (filhos.get(raiz(b)) > 1) - (filhos.get(raiz(a)) > 1) || peso(b) - peso(a) || (acsM.sis.get(raiz(a))?.nome || a.nome).localeCompare(acsM.sis.get(raiz(b))?.nome || b.nome, 'pt') || !!a.pai - !!b.pai || a.nome.localeCompare(b.nome, 'pt')), faixa:s => filhos.get(raiz(s)) > 1 ? acsM.sis.get(raiz(s))?.nome || s.pai?.nome || '' : '' };
}
const acsMarca = l => l.situacao === 'preparando' ? 'prep' : l.situacao === 'retirando' ? 'sai' : l.situacao === 'suspenso' ? 'susp' : ACS_VER.vence[1](l) ? 'logo' : l.origem === 'grupo' ? 'grupo' : '';
const ACS_SITUACAO = { preparando:'falta liberar', retirando:'falta retirar', suspenso:'suspenso' };
const acsLinhaFrase = l => [l.nivel_nome || 'Tem acesso', ACS_SITUACAO[l.situacao] || (l.vence_em ? UI.prazo(l.vence_em) : l.origem === 'grupo' ? 'com o grupo' : 'sem prazo')].join(', ');
function acsMatrizCruza(l){
  const por = new Map(l.map(x => [x.id, x])), { colunas, faixa } = acsMatrizColunas(l), gente = [...new Map(l.map(x => [x.registro, x])).values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), n = (k, v) => l.filter(x => x[k] === v).length;
  return UI.cruzar({ rotulo:'Pessoas por sistemas. Role para os lados para ver o resto.', linhas:gente, colunas, chaveL:x => x.registro, chaveC:s => s.chave, faixa, canto:'Pessoa', aoClicar:'acsAbrirAcesso',
      linhaHtml:x => `<a class="acs-gente" href="#/pessoas/${x.registro}">${UI.retrato(acsPessoaDe(x), 'p')}<span>${esc(x.nome)}</span></a>`, colunaHtml:s => `<a href="${acsHref(s)}">${esc(s.nome)}</a>`,
      celulaHtml:(x, s) => { const a = por.get(`${x.registro}:${s.chave}`); return a ? `<span class="acs-cel ${acsMarca(a)}">${acsNivel(s, a.nivel, a.nivel_nome)}</span>` : ''; }, dicaDe:(x, s) => { const a = por.get(`${x.registro}:${s.chave}`); return `${x.nome}, ${s.nome}: ${acsLinhaFrase(a)}`; },
      totalL:x => n('registro', x.registro), totalC:s => n('chave', s.chave) })
    + `<ul class="acs-legenda"><li>${UI.medida(2, 4, 'Quanto a pessoa pode, do menor ao maior nível')}</li><li><i class="acs-cel logo"></i>Vence em duas semanas</li><li><i class="acs-cel prep"></i>Falta liberar</li><li><i class="acs-cel sai"></i>Falta retirar</li><li><i class="acs-cel grupo"></i>Vem do grupo</li></ul>`;
}
const acsAteLinha = l => ACS_SITUACAO[l.situacao] ? UI.estado(l.situacao === 'suspenso' ? 'cancelado' : 'espera', maiuscula(ACS_SITUACAO[l.situacao])) : acsAte(l.vence_em, l.origem === 'grupo' ? 'Com o grupo' : 'Sem prazo');
const acsMatrizLista = l => UI.tabela({ id:'acs-lista', rotulo:'Acessos', linhas:l, chave:x => x.id, ordem:['nome', 1], lembrar:false, nomeDe:x => `${x.nome}, ${x.item}`, abrir:x => acsAbrirAcesso(x.registro, x.chave), colunas:[
  { chave:'nome', nome:'Pessoa', valor:x => x.nome, html:x => UI.pessoa(acsPessoaDe(x)) }, { chave:'item', nome:'Onde', valor:x => x.item, html:x => { const s = acsM.sis.get(x.chave); return `${esc(x.item)}${s?.pai ? `<small>${esc(s.pai.nome)}</small>` : ''}`; } },
  { chave:'nivel', nome:'O que pode', valor:x => acsOrdem(acsM.sis.get(x.chave), x.nivel), html:x => acsNivel(acsM.sis.get(x.chave), x.nivel, x.nivel_nome) }, { chave:'origem', nome:'Por quê', valor:x => x.origem_nome || '' },
  { chave:'desde', nome:'Desde', valor:x => x.desde, html:x => esc(UI.dataCurta(x.desde)) }, { chave:'ate', nome:'Até quando', valor:x => x.vence_em, html:acsAteLinha }] });
/* no celular: uma pessoa por linha, com o que ela tem na folha */
const acsMatrizPessoas = l => { const por = new Map(); l.forEach(x => (por.get(x.registro) || por.set(x.registro, []).get(x.registro)).push(x));
  return UI.tabela({ id:'acs-por-p', rotulo:'Pessoas', linhas:[...por.values()], chave:g => g[0].registro, ordem:['nome', 1], lembrar:false, abrir:g => acsFolhaPessoa(g[0].registro), colunas:[
    { chave:'nome', nome:'Pessoa', ordena:false, valor:g => g[0].nome, html:g => UI.pessoa(acsPessoaDe(g[0]), acsResumoLinhas(g)) }, { chave:'n', nome:'Acessos', cel:'fim', ordena:false, valor:g => g.length, html:g => String(g.length) }] }); };
const acsMatrizSistemas = l => { const { colunas } = acsMatrizColunas(l);
  return UI.tabela({ id:'acs-por-s', rotulo:'Sistemas', linhas:colunas, chave:s => s.chave, lembrar:false, href:acsHref, colunas:[
    { chave:'nome', nome:'Sistema', ordena:false, valor:s => s.nome, html:s => `<span class="acs-onde">${acsQuadro(s)}<span><b>${esc(acsNome(s))}</b><small>${esc(acsResumoLinhas(l.filter(x => x.chave === s.chave)))}</small></span></span>` }, { chave:'n', nome:'Pessoas', cel:'fim', ordena:false, html:s => String(l.filter(x => x.chave === s.chave).length) }] }); };
const acsResumoLinhas = g => { const n = k => g.filter(ACS_VER[k][1]).length, p = [n('retirando') && `${n('retirando')} para retirar`, n('preparando') && `${n('preparando')} para liberar`, n('vence') && (n('vence') === 1 ? '1 vence logo' : `${n('vence')} vencem logo`)].filter(Boolean); return p.length ? maiuscula(p.join(', ')) : 'Em dia'; };
function acsFolhaPessoa(reg){
  const l = acsMatrizLinhas().filter(x => x.registro === reg).sort((a, b) => a.item.localeCompare(b.item, 'pt')); if (!l.length) return; const p = acsPessoaDe(l[0]);
  const d = NRO.folha({ titulo:p.nome, subtitulo:p.cargo, corpoHtml:UI.lista(l.map(x => { const s = acsM.sis.get(x.chave); return UI.item({ onclick:`acsAbrirAcesso(${x.registro},'${esc(x.chave)}')`, iconeHtml:acsQuadro(s), titulo:acsNome(s), detalheHtml:`${esc(x.nivel_nome || '')}. ${acsAte(x.vence_em, x.origem === 'grupo' ? 'Com o grupo' : 'Sem prazo')}`, fimHtml:UI.ic('ir', 'n-seta') }); })), peHtml:`<a class="btn ghost" href="#/pessoas/${p.registro}">Ver a ficha da pessoa</a>` });
  d.addEventListener('click', ev => { if (ev.target.closest('a[href^="#/"]')) d.close(); });
}
/* a planilha leva o que está na tela: com filtro, só o filtrado */
function acsMatrizBaixar(){
  const l = acsMatrizLinhas(); if (!l.length) return toast('Não há nada para baixar com estes filtros.', true);
  const c = (nome, valor) => ({ nome, valor }), dia = v => v ? new Date(v).toLocaleDateString('pt-BR') : '';
  NRO.baixar(`acessos-${hojeISO()}.csv`, UI.csv([c('Registro', x => x.registro), c('Pessoa', x => x.nome), c('Grupos', x => acsGruposDe(x.registro)), c('Sistema', x => x.item), c('Dentro de', x => acsM.sis.get(x.chave)?.pai?.nome || ''), c('Cuidado', x => ACS_SENS[acsM.sis.get(x.chave)?.sensibilidade]?.[1] || ''),
    c('Nível', x => x.nivel_nome), c('Situação', x => maiuscula(ACS_SITUACAO[x.situacao] || 'ativo')), c('Origem', x => x.origem_nome), c('Desde', x => dia(x.desde)), c('Até', x => dia(x.vence_em))], l)); toast(`Planilha com ${l.length} ${l.length === 1 ? 'acesso' : 'acessos'}.`);
}
