/* ============================================================
   PEDIDOS (3.0.0): pedir, acompanhar, atender e ver os caminhos

     #/pedidos                             o que dá para pedir, com busca
     #/pedidos/novo/<serviço>[/<item>]     um pedido, uma pergunta por vez
     #/pedidos/meus[/encerrados]           os meus
     #/pedidos/<protocolo>                 um pedido (a peça de nucleo/decidir.js)
     #/pedidos/atendimento[/<recorte>]     a fila de quem decide e libera
     #/pedidos/fluxos[/<id>]               por onde cada tipo de pedido passa

   As palavras de um pedido (com quem está, em que pé, as etapas) são
   PEDIDO.*, as mesmas da Caixa. Sem as funções da 3.0.0 no banco, pedir e
   acompanhar seguem pelo caminho de antes (portal_abrir_solicitacao,
   portal_solicitacoes, portal_cancelar_solicitacao).
   ============================================================ */
const ped = { servicos:null, semNovo:false, novo:null, busca:'', fila:null, fluxos:null, sim:null };

async function pagePedidos(sub, sub2, sub3){
  if (sub === 'novo') return pedNovo(sub2 || 'acesso', sub3 === 'geral' ? null : sub3);
  if (sub === 'meus') return pedMeus(sub2 === 'encerrados' ? 'encerrados' : 'andamento');
  if (sub === 'atendimento') return pedAtendimento(sub2);
  if (sub === 'fluxos') return pedFluxos(sub2);
  if (sub) return pedUm(sub);
  return pedPedir();
}
const pedParam = k => new URLSearchParams(location.hash.split('?')[1] || '').get(k) || '';
const pedNoLugar = h => { history.replaceState(null, '', location.pathname + location.search + h); return render(route()); };
/* no celular o menu fica guardado: as seções aparecem no alto da tela */
const pedSecoes = atual => `<div class="ped-secoes">${UI.secoes([['pedir', 'Pedir', '#/pedidos'], ['meus', 'Meus pedidos', '#/pedidos/meus'], docGestor() || can() || state.contagens?.atender || state.membros.some(m => m.gestor_registro && m.gestor_registro === state.perfil.registro) ? ['atendimento', 'Atendimento', '#/pedidos/atendimento', state.contagens?.atender] : null, ['fluxos', 'Fluxos', '#/pedidos/fluxos']], atual, 'Pedidos')}</div>`;

/* ---------- o catálogo ----------
   A reserva é o que o portal já oferecia: vale enquanto o banco não tem o
   catálogo (3.0.0). Os campos seguem a forma de servicos_lista(). */
const PED_GRUPOS = ['Entrar em um sistema ou lugar', 'Comprovar o que faço aqui', 'Mudar algo no meu vínculo', 'Falar com quem cuida'];
const pedCampo = (chave, nome, tipo, x) => ({ chave, nome, tipo, obrigatorio:true, ...x });
const PED_RESERVA = [
  { chave:'acesso', nome:'Pedir um acesso', grupo:PED_GRUPOS[0], resumo:'Repositório, pasta, sistema, conta ou sala', tipo:'acesso', icone:'acessos' },
  { chave:'biometria', nome:'Biometria do LABBIO', grupo:PED_GRUPOS[0], resumo:'A porta do laboratório pela digital, com foto', rota:'#/servicos/biometria', icone:'biometria' },
  { chave:'cofre', nome:'Senha de uma conta da equipe', grupo:PED_GRUPOS[0], resumo:'Usuário, senha e código de duas etapas, no cofre', rota:'#/acessos/cofre', icone:'cofre' },
  { chave:'declaracao', nome:'Declaração de vínculo', grupo:PED_GRUPOS[1], resumo:'Sai na hora, em PDF, com código verificador', rota:'#/servicos/declaracao', icone:'certificado' },
  { chave:'eventos', nome:'Participação em evento', grupo:PED_GRUPOS[1], resumo:'Congresso, feira ou palestra, com declaração para cada um', rota:'#/servicos/eventos/novo', icone:'evento' },
  { chave:'aproveitamento', nome:'Aproveitamento de AACC', grupo:PED_GRUPOS[1], resumo:'A participação na equipe como atividade complementar do curso', rota:'#/servicos/aproveitamento', icone:'capelo' },
  { chave:'afastamento', nome:'Afastamento temporário', grupo:PED_GRUPOS[2], resumo:'Provas, viagem, saúde: um período fora', icone:'afastar', campos:[pedCampo('data_inicio', 'De', 'data'), pedCampo('data_fim', 'Até', 'data', { depois_de:'data_inicio' }), pedCampo('motivo', 'O que está acontecendo?', 'paragrafo', { minimo:5, ajuda:'Só quem decide lê.' }), pedCampo('observacoes', 'O que precisa ser coberto enquanto isso?', 'paragrafo', { obrigatorio:false })] },
  { chave:'reuniao_1_1', nome:'Conversa com o gestor', grupo:PED_GRUPOS[2], resumo:'Uma reunião só dos dois, marcada para você', icone:'conversa', campos:[pedCampo('tema', 'Sobre o que você quer conversar?', 'paragrafo', { minimo:5 }), pedCampo('urgencia', 'Para quando?', 'escolha', { obrigatorio:false, opcoes:['Esta semana', 'Próximas 2 semanas', 'Sem pressa'] }), pedCampo('preferencia', 'Melhores horários', 'texto', { obrigatorio:false, ajuda:'Por exemplo: terças e quintas à tarde.' })] },
  { chave:'desligamento', nome:'Sair da equipe', grupo:PED_GRUPOS[2], resumo:'Formaliza a saída e começa a transição', icone:'sair', campos:[pedCampo('data_prevista', 'Até que dia você fica?', 'data'), pedCampo('motivo', 'O que levou à decisão?', 'paragrafo', { minimo:5 }), pedCampo('observacoes', 'Algo mais que ajude na transição?', 'paragrafo', { obrigatorio:false }), pedCampo('confirmo', 'Este pedido formaliza a minha intenção de sair.', 'sim_nao')] },
  { chave:'outro', nome:'Outro assunto com o Pessoal', grupo:PED_GRUPOS[3], resumo:'O que não está nesta lista', icone:'pedido', campos:[pedCampo('titulo', 'Em poucas palavras', 'texto', { obrigatorio:false }), pedCampo('descricao', 'O que você precisa?', 'paragrafo', { minimo:5 })] },
  { chave:'ouvidoria', nome:'Ouvidoria anônima', grupo:PED_GRUPOS[3], resumo:'Ninguém fica sabendo quem escreveu', rota:'#/pedidos/novo/ouvidoria', icone:'conversa' },
  { chave:'indicar', nome:'Indicar um contato ou evento', grupo:PED_GRUPOS[3], resumo:'Alguém que pode ajudar a NRO, ou onde vale estar', rota:'#/servicos/indicar', icone:'rede' }];
async function pedServicos(){
  if (ped.servicos) return ped.servicos;
  const r = await PEDIDO.chamar('servicos_lista', {});
  ped.semNovo = !r.ok; ped.servicos = r.ok && r.data.servicos?.length ? r.data.servicos : PED_RESERVA; return ped.servicos;
}
const pedLugar = s => s.rota || `#/pedidos/novo/${s.chave}`;
/* os itens do catálogo de acessos, na forma nova ou na de antes */
async function pedItens(p){
  if (!ped.semNovo){ const r = await PEDIDO.chamar('itens_para_pedir', { p }); if (r.ok) return r.data.itens || []; if (r.falta) ped.semNovo = true; else return null; }
  const q = norm(p.busca); return (state.itensAcesso || []).filter(i => i.ativo !== false && !p.pai && (!q || norm(i.nome).includes(q))).map(i => ({ ...i, antigo:true, tipo:i.categoria, descricao:CAT_ACESSO[i.categoria] || '', rota:i.chave === 'labbio_biometria' ? '#/servicos/biometria' : null }));
}
function pedLinhaItem(i){
  const tem = i.tenho, fim = i.pedido_aberto ? UI.estado('andamento1', 'Já pedido') : tem ? `<span>${esc(`Você tem: ${tem.nivel_nome || 'sim'}${tem.vence_em ? ', até ' + UI.dataCurta(tem.vence_em) : ''}`)}</span>` : i.colegas?.length ? UI.pessoas(i.colegas, 3) : '';
  return UI.item({ href:i.pedido_aberto ? '#/pedidos/' + i.pedido_aberto : i.rota || `#/pedidos/novo/acesso/${encodeURIComponent(i.chave || i.id)}`, iconeHtml:PEDIDO.icone({ ...i, niveis:i.niveis || [] }), titulo:i.pai ? `${i.pai.nome}, ${i.nome}` : i.nome, detalhe:i.descricao || '', fimHtml:fim });
}
const pedLinhaServico = s => UI.item({ href:pedLugar(s), iconeHtml:PEDIDO.icone(s), titulo:s.nome, detalhe:s.resumo });

/* ---------- pedir ---------- */
async function pedPedir(){
  $('#main').innerHTML = `${pedSecoes('pedir')}${UI.cab({ titulo:'Pedidos', guia:'Peça o que falta para trabalhar e acompanhe com quem está cada pedido.' })}
    <div class="n-widgets">
      <section class="n-widget w8 luz ped-luz"><label for="ped-q">De que você precisa?</label>
        <div class="ped-q">${UI.ic('buscar')}<input id="ped-q" type="search" autocomplete="off" placeholder="Um sistema, uma pasta, uma declaração" aria-controls="ped-res" value="${esc(ped.busca)}"></div>
        <p class="ped-ex">Por exemplo: ${['GitHub', 'Drive', 'declaração', 'laboratório'].map(x => `<button type="button" onclick="pedExemplo('${x}')">${x}</button>`).join('')}</p></section>
      <section class="n-widget w4" id="ped-meus"><header><h2>Os seus pedidos</h2><a href="#/pedidos/meus">Ver todos</a></header>${UI.esqueleto(2)}</section>
    </div>
    <div id="ped-res" aria-live="polite" hidden></div>
    <div id="ped-cat">${UI.esqueleto(4)}</div>`;
  const q = $('#ped-q'); let t;
  q.oninput = () => { clearTimeout(t); t = setTimeout(pedBuscar, 160); };
  q.onkeydown = e => { const l = [...document.querySelectorAll('#ped-res .n-item')]; if (e.key === 'ArrowDown' && l.length){ e.preventDefault(); l[0].focus(); } if (e.key === 'Enter'){ e.preventDefault(); clearTimeout(t); pedBuscar().then(() => document.querySelector('#ped-res .n-item')?.click()); } if (e.key === 'Escape' && q.value){ q.value = ''; pedBuscar(); } };
  $('#ped-res').onkeydown = e => { if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return; const l = [...document.querySelectorAll('#ped-res .n-item')], i = l.indexOf(document.activeElement); e.preventDefault(); e.key === 'ArrowUp' && i <= 0 ? q.focus() : l[i + (e.key === 'ArrowDown' ? 1 : -1)]?.focus(); };
  if (matchMedia('(pointer:fine)').matches) q.focus({ preventScroll:true });
  pedMeusResumo();
  const [sv, itens] = [await pedServicos(), await pedItens({})], cat = $('#ped-cat'); if (!cat) return;
  const equipe = (itens || []).filter(i => i.da_equipe && !i.tenho && !i.pedido_aberto), resto = (itens || []).filter(i => !equipe.includes(i)), grupos = [...new Set([...PED_GRUPOS, ...sv.map(s => s.grupo || 'Outros')])].filter(g => sv.some(s => (s.grupo || 'Outros') === g));
  cat.innerHTML = `${!state.perfil.registro ? UI.nota('atencao', 'A sua conta ainda não está ligada a uma ficha, então os pedidos ficam bloqueados. A ouvidoria continua aberta.') : ''}
    ${equipe.length ? UI.secao({ titulo:'A sua equipe usa, e você ainda não tem', corpoHtml:`<div class="n-lista ped-duas">${equipe.slice(0, 6).map(pedLinhaItem).join('')}</div>` }) : ''}
    <div class="ped-grupos">${grupos.map(g => UI.secao({ titulo:g, acaoHtml:g === PED_GRUPOS[0] && resto.length ? '<a href="#/pedidos/novo/acesso">Ver todos os sistemas</a>' : '', corpoHtml:UI.lista(sv.filter(s => (s.grupo || 'Outros') === g).map(pedLinhaServico)) })).join('')}</div>
    <p class="n-guia ped-pe"><a class="ir" href="#/pedidos/fluxos">Quem decide cada pedido, e em quanto tempo</a></p>`;
  if (ped.busca) pedBuscar();
}
function pedExemplo(t){ const q = $('#ped-q'); if (!q) return; q.value = t; q.focus(); pedBuscar(); }
async function pedMeusResumo(){
  const l = await pedLerMeus('andamento'), el = $('#ped-meus'); if (!el) return;
  const topo = el.querySelector('header').outerHTML;
  el.innerHTML = topo + (l.erro ? UI.nota('erro', esc(l.erro)) : l.length ? UI.lista(l.slice(0, 3).map(p => UI.item({ href:'#/pedidos/' + p.protocolo, iconeHtml:PEDIDO.icone(p), titulo:p.item?.nome || p.titulo, detalheHtml:p.antigo ? esc(p.rotulo) : pedResumoEstado(p) }))) : UI.vazio({ titulo:'Nenhum em andamento', texto:'Procure ao lado. Antes de enviar, você vê quem decide e em quanto tempo.' }));
}
const pedResumoEstado = p => { const a = PEDIDO.agora(p); return `<span class="${p.estado === 'aguarda_resposta' && PEDIDO.meu(p) ? 'ped-falta' : ''}">${esc(a.titulo)}${p.vence_em ? ', ' + esc(UI.prazo(p.vence_em)) : ''}</span>`; };
async function pedBuscar(){
  const q = ($('#ped-q')?.value || '').trim(), res = $('#ped-res'), cat = $('#ped-cat'); if (!res) return; ped.busca = q;
  if (q.length < 2){ res.hidden = true; res.innerHTML = ''; cat.hidden = false; return; }
  const [sv, itens] = await Promise.all([pedServicos(), pedItens({ busca:q })]); if (($('#ped-q')?.value || '').trim() !== q) return;
  /* começa a palavra vale mais que estar no meio dela: "git" é GitHub, não "digital" */
  const n = norm(q), nota = (nome, resto) => { const a = ' ' + norm(nome).replace(/[^a-z0-9]+/g, ' '), b = ' ' + norm(resto).replace(/[^a-z0-9]+/g, ' '); return a.startsWith(' ' + n) ? 4 : a.includes(' ' + n) ? 3 : b.includes(' ' + n) ? 2 : a.includes(n) ? 1 : 0; };
  const filtra = (l, f) => l.map(x => [x, f(x)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const achados = filtra(itens || [], i => nota(i.nome, [i.descricao, i.pai?.nome, ...(i.apelidos || [])].join(' '))), servicos = filtra(sv.filter(s => s.chave !== 'acesso'), s => nota(s.nome, `${s.resumo} ${s.chave}`)), achou = achados.length + servicos.length;
  cat.hidden = true; res.hidden = false;
  res.innerHTML = UI.secao({ titulo:achou ? (achou === 1 ? 'Um resultado' : `${achou} resultados`) : 'Nada com esse nome', corpoHtml:`<div class="n-lista">${[...achados.map(pedLinhaItem), ...servicos.map(pedLinhaServico),
    UI.item({ href:'#/pedidos/novo/outro?texto=' + encodeURIComponent(q), iconeHtml:UI.quadro('escrever', { tom:'cortex' }), titulo:`Pedir "${q}" com as suas palavras`, detalhe:'O Depto. de Pessoal lê e encaminha para quem cuida' })].join('')}</div>` });
}

/* ---------- novo pedido ---------- */
async function pedNovo(chave, itemChave){
  if (chave === 'ouvidoria') return pedOuvidoria();
  $('#main').innerHTML = UI.cab({ voltar:['Pedidos', '#/pedidos'], titulo:'Novo pedido' }) + UI.esqueleto(4);
  const sv = await pedServicos(), s = sv.find(x => x.chave === chave) || PED_RESERVA.find(x => x.chave === chave);
  if (!s) return pedNoLugar('#/pedidos');
  if (s.rota) return pedNoLugar(s.rota);
  if (!state.perfil.registro){ $('#main').innerHTML = UI.cab({ voltar:['Pedidos', '#/pedidos'], titulo:s.nome }) + UI.nota('atencao', 'A sua conta ainda não está ligada a uma ficha, e o pedido precisa dela. Fale com o Depto. de Pessoal.'); return; }
  const refaz = pedParam('refaz'), antes = refaz ? await PEDIDO.chamar('pedido_ver', { p_protocolo:refaz }) : null, de = antes?.ok ? antes.data.pedido : null;
  ped.novo = { s, refaz:de ? refaz : null, de, dados:{ ...(de?.dados || {}) }, motivo:de?.motivo || '', nivel:de?.nivel || null, dias:de?.dias || null, passo:null, para:null, previa:null };
  if (s.chave === 'outro' && pedParam('texto')) ped.novo.dados.titulo = pedParam('texto').slice(0, 120);
  return s.chave === 'acesso' ? pedAcesso(itemChave) : pedServico();
}

/* 1. qual acesso: a lista inteira, com busca */
async function pedEscolher(){
  const itens = await pedItens({});
  $('#main').innerHTML = UI.cab({ voltar:['Pedidos', '#/pedidos'], titulo:'Pedir um acesso', guia:'Escolha o sistema, a pasta ou o lugar. Antes de enviar, você vê quem decide.' }) + (itens ? UI.tabela({ id:'ped-itens', rotulo:'Sistemas e lugares', linhas:itens, chave:i => String(i.id), lembrar:false, conta:['sistema', 'sistemas'],
    busca:{ exemplo:'Nome ou para que serve', texto:i => [i.nome, i.descricao, ...(i.apelidos || [])].join(' ') },
    href:i => i.pedido_aberto ? '#/pedidos/' + i.pedido_aberto : i.rota || `#/pedidos/novo/acesso/${encodeURIComponent(i.chave || i.id)}`,
    colunas:[{ chave:'nome', nome:'Nome', cel:'nome', valor:i => i.nome, html:i => `<span class="n-pessoa">${PEDIDO.icone({ ...i, niveis:i.niveis || [] })}<span><b>${esc(i.nome)}</b><small>${esc(i.descricao || '')}</small></span></span>` },
      { chave:'usam', nome:'Quem já usa', valor:i => i.usam ?? 0, html:i => i.colegas?.length ? `${UI.pessoas(i.colegas, 3)}` : '<span class="dim">Ninguém ainda</span>', cel:'nao' },
      { chave:'eu', nome:'Você', valor:i => i.tenho ? 1 : 0, html:i => i.pedido_aberto ? UI.estado('andamento1', 'Já pedido') : i.tenho ? esc(`${i.tenho.nivel_nome || 'Tem'}${i.tenho.vence_em ? ', até ' + UI.dataCurta(i.tenho.vence_em) : ''}`) : '<span class="dim">Não tem</span>' }] })
    : UI.nota('erro', 'Não consegui ler a lista de sistemas. <button type="button" class="ir" onclick="pedEscolher()">Tentar de novo</button>'));
}

async function pedAcesso(chave){
  if (!chave) return pedEscolher();
  if (ped.semNovo) return pedAcessoAntigo(chave);
  const N = ped.novo, r = await PEDIDO.chamar('sistema_ver', { p_chave:chave });
  if (r.falta){ ped.semNovo = true; return pedAcessoAntigo(chave); }
  if (!r.ok){ $('#main').innerHTML = UI.cab({ voltar:['Pedidos', '#/pedidos'], titulo:'Pedir um acesso' }) + UI.vazio({ titulo:'Não achei este sistema', texto:PEDIDO.motivo(r.data, r.error), acaoHtml:'<a class="btn ghost" href="#/pedidos/novo/acesso">Ver todos os sistemas</a>' }); return; }
  const i = r.data.item; if (i.rota) return pedNoLugar(i.rota);
  if (N.item?.id !== i.id && N.de?.item?.id !== i.id){ N.nivel = null; N.dias = null; }
  Object.assign(N, { raiz:i, filhos:(r.data.filhos || []).filter(f => f.ativo !== false), item:i, tenho:r.data.tenho, aberto:r.data.pedido_aberto, naoSei:!!N.dados.nao_sei, descricao:N.dados.nao_sei ? N.dados.descricao || '' : '' });
  /* sistema com partes: a primeira pergunta é qual delas */
  N.passos = [N.filhos.length ? 'qual' : null, 'como', 'porque'].filter(Boolean); N.passo = N.passos[0];
  if (N.naoSei) N.passo = 'como';
  $('#main').innerHTML = UI.cab({ voltar:['Pedidos', '#/pedidos'], titulo:`Pedir acesso: ${i.pai ? `${i.pai.nome}, ` : ''}${i.nome}`, guia:i.descricao || '' })
    + pedRefeito(N) + `<div class="n-objeto"><div class="dec-col" id="ped-passos"></div><aside class="n-lateral" id="ped-lado" aria-label="O caminho do pedido"></aside></div>`;
  pedNivelPadrao(); pedPassos(); pedPrevia();
}
const pedRefeito = N => { const e = N.de?.etapas?.find(x => x.estado === 'recusada'); return e?.nota ? UI.nota('atencao', `<p><b>O que ${esc(PEDIDO.primeiro(e.decidida_por))} respondeu no ${esc(N.refaz)}</b></p><p>${esc(e.nota)}</p>`) : N.de ? UI.nota('', `Refeito a partir do ${esc(N.refaz)}. Mude o que precisar.`) : ''; };
function pedNivelPadrao(){ const N = ped.novo, i = N.item; if (!(i.niveis || []).some(n => n.chave === N.nivel)) N.nivel = N.tenho?.nivel && i.id === N.raiz.id ? N.tenho.nivel : i.niveis?.[0]?.chave || null; if (!N.dias || (i.prazo_maximo_dias && N.dias > i.prazo_maximo_dias)) N.dias = i.prazo_padrao_dias || 90; }
const pedPrazos = i => [...new Set([7, 30, 90, 180, 365].filter(n => !i.prazo_maximo_dias || n <= i.prazo_maximo_dias).concat(i.prazo_padrao_dias || 90, ped.novo.dias || []))].sort((a, b) => a - b);

/* cada pergunta é uma superfície. A respondida se recolhe em uma linha, a de
   agora fica aberta, e a que falta aparece hachurada. */
function pedPassos(foco){
  const N = ped.novo, el = $('#ped-passos'), i = N.item; if (!el) return;
  const TIT = { qual:`Qual ${N.raiz.nome}?`, como:(i.niveis || []).length > 1 ? 'Quanto acesso, e até quando?' : 'Até quando você precisa?', porque:'Para que você precisa?' }, nv = i.niveis?.find(n => n.chave === N.nivel);
  const DISSE = { qual:N.naoSei ? 'Não sei qual' : i.nome, como:[(i.niveis || []).length > 1 && nv?.nome, PEDIDO.dias(N.dias)].filter(Boolean).join(', por '), porque:'' };
  const ix = N.passos.indexOf(N.passo);
  if (N.aberto && !N.filhos.length){ el.innerHTML = UI.secao({ titulo:'Você já pediu isto', corpoHtml:`<p>O pedido ${esc(N.aberto)} ainda está andando. Se mudou alguma coisa, escreva na conversa dele.</p><div class="n-acoes dec-links"><a class="btn solid" href="#/pedidos/${esc(N.aberto)}">Ver o pedido</a></div>` }); return; }
  el.innerHTML = N.passos.map((k, n) => n < ix ? `<section class="n-superficie ped-dito"><span>${esc(TIT[k])}</span><b>${esc(DISSE[k])}</b><button type="button" class="btn mini ghost" onclick="pedIr('${k}')" aria-label="Mudar: ${esc(TIT[k])}">Mudar</button></section>`
    : n > ix ? `<section class="n-superficie ped-espera"><span>${esc(TIT[k])}</span></section>` : `<section class="n-superficie ped-passo" id="ped-passo"><h2 tabindex="-1">${esc(TIT[k])}</h2>${pedPergunta(k)}</section>`).join('');
  if (foco) (el.querySelector('#ped-passo input:checked,#ped-passo textarea,#ped-passo input') || el.querySelector('#ped-passo h2'))?.focus({ preventScroll:false });
}
function pedPergunta(k){
  const N = ped.novo, i = N.item;
  if (k === 'qual') return `${UI.opcoes({ nome:'ped-qual', rotulo:'Escolha um', valor:N.naoSei ? 'nao_sei' : i.id !== N.raiz.id ? i.id : null, aoMudar:'pedQual(this.value)', itens:[...(N.raiz.tipo === 'conta' ? [{ valor:N.raiz.id, nome:N.raiz.nome, detalhe:N.raiz.descricao || '' }] : []), ...N.filhos.map(f => ({ valor:f.id, nome:f.nome, detalhe:f.descricao || '' })), { valor:'nao_sei', nome:'Não sei qual', detalhe:'Conte do que se trata, e quem decide escolhe' }] }).replace('class="n-rot"', 'class="sr"')}
      <div id="ped-ns"${N.naoSei ? '' : ' hidden'}>${UI.campo({ id:'ped-desc', rotulo:'Do que se trata?', linhas:3, valor:N.descricao, ajuda:'O projeto, quem falou dele, o que tem lá dentro.' })}</div>
      <div class="n-acoes"><button type="button" class="btn solid" onclick="pedContinuar()">Continuar</button></div>`;
  if (k === 'como'){ const t = i.id === N.raiz.id ? N.tenho : null, niveis = i.niveis || [];
    return `${t ? UI.nota('', `Você já tem: ${esc(t.nivel_nome || t.nivel)}${t.vence_em ? `, até ${esc(PEDIDO.ate(t.vence_em, true))}` : ''}. Peça mais tempo ou outro nível.`) : ''}
      ${niveis.length > 1 ? UI.opcoes({ nome:'ped-nivel', rotulo:'O que você vai fazer', valor:N.nivel, aoMudar:'pedMuda()', itens:niveis.map((n, x) => ({ valor:n.chave, nome:n.nome, detalhe:n.descricao || '', fim:x === 0 ? 'Basta para começar' : '' })) }) : ''}
      <fieldset class="fld ped-prazo"><legend class="n-rot">Por quanto tempo</legend>${UI.escolhas({ nome:'ped-dias', itens:pedPrazos(i).map(n => [n, PEDIDO.dias(n)]), valor:N.dias, aoMudar:'pedMuda()' })}<p class="n-ajuda" id="ped-ate" aria-live="polite">${pedAte()}</p></fieldset>
      <div class="n-acoes"><button type="button" class="btn solid" onclick="pedContinuar()">Continuar</button></div>`; }
  const gente = pedPodePorOutro();
  return `${UI.campo({ id:'ped-motivo', rotulo:'Conte em uma ou duas frases', linhas:3, valor:N.motivo, exemplo:'Em que projeto ou tarefa você vai usar', ajuda:'É o que mais pesa na decisão.' }).replace('<textarea', '<textarea oninput="ped.novo.motivo=this.value"')}
    <div id="ped-conta">${pedConta()}</div>
    ${gente.length ? `<details class="ped-outro"${N.para ? ' open' : ''}><summary>É para outra pessoa</summary>${UI.campo({ id:'ped-para', rotulo:'Para quem', valor:N.para || '', opcoes:[['', 'Para mim'], ...gente.map(m => [m.registro, m.nome])] }).replace('<select', '<select onchange="pedPara(this.value)"')}</details>` : ''}
    <div class="ped-envio"><button type="button" class="btn solid grande" id="ped-envia" onclick="pedEnviar()">Enviar o pedido</button><p id="ped-quem">${pedQuemDecide()}</p></div>`;
}
const pedPodePorOutro = () => { const eu = state.perfil.registro; return state.membros.filter(m => m.registro !== eu && ['Ativo', 'Sob demanda'].includes(m.status) && (can() || m.gestor_registro === eu)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')); };
const pedAte = () => { const N = ped.novo, v = N.previa?.vence_em || new Date(Date.now() + N.dias * 864e5).toISOString(); return `Vale até ${esc(PEDIDO.ate(v, true))}. O portal avisa uma semana antes, e dá para renovar.`; };
/* a conta no provedor, só quando falta e só para quem pede para si */
function pedConta(){ const N = ped.novo; if (N.previa?.precisa_conta !== 'github' || N.para) return '';
  return `${UI.campo({ id:'ped-gh', rotulo:'O seu usuário no GitHub', valor:N.gh || '', exemplo:'o nome que vem depois de github.com/', extra:{ autocapitalize:'off', autocorrect:'off', spellcheck:'false', oninput:'ped.novo.gh=this.value.trim()' } })}<label class="n-marca ped-semconta"><input type="checkbox" id="ped-sem-gh"${N.semGh ? ' checked' : ''} onchange="ped.novo.semGh=this.checked;UI.erroNoCampo('ped-gh','')">Ainda não tenho conta lá</label>`; }
function pedQuemDecide(){ const v = ped.novo.previa; if (!v) return ''; if (v.automatico) return 'Não depende de ninguém: vale assim que você enviar.'; const e = v.etapas.filter(x => !x.repetida); return e.length ? `Vai para <b>${esc(PEDIDO.nomes(e[0].pessoas))}</b>, que tem até ${esc(PEDIDO.ate(e[0].vence_em))}.` : ''; }

function pedIr(k){ ped.novo.passo = k; pedPassos(true); }
function pedQual(v){ const N = ped.novo; N.naoSei = v === 'nao_sei'; N.item = N.filhos.find(f => f.id === v) || N.raiz; $('#ped-ns').hidden = !N.naoSei; pedNivelPadrao(); pedPrevia(); if (N.naoSei) $('#ped-desc').focus(); }
function pedMuda(){ const N = ped.novo; N.nivel = document.querySelector('[name="ped-nivel"]:checked')?.value || N.nivel; N.dias = +(document.querySelector('[name="ped-dias"]:checked')?.value || N.dias); pedPrevia(); }
function pedPara(v){ ped.novo.para = v ? +v : null; pedPrevia(); }
function pedContinuar(){
  const N = ped.novo;
  if (N.passo === 'qual'){ if (!document.querySelector('[name="ped-qual"]:checked')) return toast(`Escolha um, ou diga que não sabe qual.`, true);
    if (N.naoSei){ N.descricao = $('#ped-desc').value.trim(); if (N.descricao.length < 5) return UI.erroNoCampo('ped-desc', 'Escreva o que você sabe: o projeto, ou quem falou dele.'); }
    /* a parte escolhida pode já estar com a pessoa, ou já pedida */
    if (N.item.id !== N.raiz.id && N.previa?.pedido_aberto) return location.hash = '#/pedidos/' + N.previa.pedido_aberto; }
  N.passo = N.passos[N.passos.indexOf(N.passo) + 1]; pedPassos(true);
}

/* a prévia do banco: quem decide, em quanto tempo, e o que acontece depois */
async function pedPrevia(){
  const N = ped.novo, lado = $('#ped-lado'), vez = N.vez = (N.vez || 0) + 1; if (!lado) return;
  if (!lado.innerHTML) lado.innerHTML = UI.secao({ titulo:'O caminho deste pedido', corpoHtml:UI.esqueleto(3) });
  const r = await PEDIDO.chamar('pedido_previa', { p:{ servico:N.s.chave, item_id:N.item?.id || null, nivel:N.nivel, dias:N.dias, para_registro:N.para } });
  if (N !== ped.novo || vez !== N.vez || !$('#ped-lado')) return;
  N.previa = r.ok ? r.data : null; $('#ped-lado').innerHTML = pedLado(N, r);
  if ($('#ped-ate')) $('#ped-ate').innerHTML = pedAte();
  if ($('#ped-quem')) $('#ped-quem').innerHTML = pedQuemDecide();
  const c = $('#ped-conta'); if (c && !!c.innerHTML !== !!pedConta()) c.innerHTML = pedConta();
}
function pedEtapasPrevia(v, quem, item){
  const e = v.etapas.filter(x => !x.repetida), dobra = v.etapas.filter(x => x.repetida);
  return [{ nome:'Pedido', situacao:'agora', pessoa:quem, texto:'Agora' },
    ...e.map(x => { const uma = x.pessoas?.length === 1, junto = dobra.find(d => d.pessoas?.[0]?.registro === x.pessoas?.[0]?.registro); return { nome:junto ? `${x.nome} e ${junto.nome.charAt(0).toLowerCase() + junto.nome.slice(1)}` : x.nome, situacao:'falta', pessoa:uma ? x.pessoas[0] : null, texto:uma ? `Até ${PEDIDO.ate(x.vence_em)}` : `${PEDIDO.nomes(x.pessoas, x.regra === 'todos' ? 'e' : 'ou')}, até ${PEDIDO.ate(x.vence_em)}` }; }),
    ...(item ? [{ nome:'Liberação', situacao:'falta', texto:v.manual ? 'Quem cuida do sistema, em até um dia' : 'Na hora' }] : [])];
}
function pedLado(N, r){
  if (!r.ok) return UI.secao({ titulo:'O caminho deste pedido', corpoHtml:`<p class="n-ajuda">${r.falta ? 'O Depto. de Pessoal recebe e responde por aqui.' : esc(PEDIDO.motivo(r.data, r.error, 'Não consegui ver quem decide'))}</p>` });
  const v = r.data, para = state.membros.find(m => m.registro === (N.para || state.perfil.registro)) || { nome:state.perfil.nome }, h = v.prazo_tipico_horas, tempo = !h ? '' : h <= 24 ? 'Costuma levar menos de um dia útil.' : `Costuma levar ${Math.round(h / 24)} dias úteis.`;
  return UI.secao({ titulo:'O caminho deste pedido', corpoHtml:v.automatico ? `<p>Este acesso não depende de ninguém: ${N.item?.provisao === 'grupo' ? 'você entra no grupo' : 'o endereço chega'} assim que enviar.</p>`
      : `${UI.caminho(pedEtapasPrevia(v, para, N.item), 'Por onde o pedido passa', { dePe:true })}${tempo ? `<p class="n-ajuda">${tempo}</p>` : ''}` })
    + ((v.avisos || []).length ? UI.secao({ titulo:'Bom saber', corpoHtml:`<ul class="dec-fatos">${v.avisos.map(a => `<li>${UI.ic(/fora até/.test(a) ? 'pausar' : /crítico/.test(a) ? 'escudo' : 'info', 'p')}<span>${esc(a)}</span></li>`).join('')}</ul>` }) : '')
    + (v.automatico ? '' : UI.secao({ titulo:'Depois de enviar', corpoHtml:`<ul class="dec-fatos"><li>${UI.ic('sino', 'p')}<span>Você recebe um aviso a cada etapa${N.item ? ' e, no fim, as instruções para entrar' : ''}.</span></li><li>${UI.ic('relogio', 'p')}<span>Passou do prazo, dá para cobrar com um toque.</span></li><li>${UI.ic('conversa', 'p')}<span>Se alguém tiver uma dúvida, ela aparece no pedido e na sua caixa.</span></li></ul>` }));
}

async function pedEnviar(){
  const N = ped.novo, bt = $('#ped-envia'); let dados = {}, motivo = null;
  if (N.s.chave === 'acesso'){ motivo = $('#ped-motivo').value.trim();
    if (motivo.length < 10) return UI.erroNoCampo('ped-motivo', 'Conte um pouco mais: em que projeto ou tarefa você vai usar.'); UI.erroNoCampo('ped-motivo', '');
    if ($('#ped-gh') && !N.semGh){ const g = $('#ped-gh').value.trim().replace(/^@|^https?:\/\/github\.com\//, ''); if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(g)) return UI.erroNoCampo('ped-gh', g ? 'Só letras, números e hífen, como aparece no seu perfil do GitHub.' : 'Escreva o usuário, ou marque que ainda não tem conta.'); N.gh = g; }
    if (N.naoSei) dados = { nao_sei:true, descricao:N.descricao }; }
  else { dados = pedLerCampos(); if (!dados) return; motivo = dados.motivo || null; }
  await NRO.ocupado(bt, async () => {
    if (N.gh && $('#ped-gh') && !N.semGh){ const c = await PEDIDO.chamar('conta_externa_salvar', { p:{ provedor:'github', identificador:N.gh } }); if (!c.ok) return UI.erroNoCampo('ped-gh', PEDIDO.motivo(c.data, c.error, 'Não consegui guardar o usuário')); }
    const p = { servico:N.s.chave, dados, motivo, ...(N.item ? { item_id:N.item.id, nivel:N.nivel, dias:N.dias } : {}), ...(N.para ? { para_registro:N.para } : {}), ...(N.refaz ? { refaz:N.refaz } : {}) };
    let r = ped.semNovo ? { falta:true } : await PEDIDO.chamar('pedido_abrir', { p });
    if (r.falta) r = await PEDIDO.chamar('portal_abrir_solicitacao', { p:{ tipo:N.s.chave, dados } });
    if (!r.ok){ const d = r.data; if (d?.status === 'ja_pedido'){ toast('Você já tem um pedido aberto para isto.'); return location.hash = '#/pedidos/' + d.protocolo; }
      if (d?.status === 'ja_tem') return toast(`Você já tem este acesso${d.ja_tem?.vence_em ? `, até ${PEDIDO.ate(d.ja_tem.vence_em, true)}` : ''}. Peça mais tempo ou outro nível.`, true);
      if (d?.status === 'sem_vinculo') return toast('A sua conta não está ligada a uma ficha ativa. Fale com o Depto. de Pessoal.', true);
      const c = d?.status === 'invalido' && ({ motivo:'ped-motivo', dias:null, nivel:null }[d.campo] ?? `ped-c-${d.campo}`); if (c && document.getElementById(c)) return UI.erroNoCampo(c, d.motivo || 'Confira este campo.'); return toast(PEDIDO.motivo(d, r.error, 'O pedido não foi enviado'), true); }
    ped.novo = null; ped.busca = ''; ped.enviado = r.data.protocolo; pedNoLugar('#/pedidos/' + r.data.protocolo); window.scrollTo({ top:0, behavior:'instant' });
  });
}

/* os outros serviços: um formulário curto, com o caminho ao lado */
function pedServico(){
  const N = ped.novo, s = N.s, eu = state.membros.find(m => m.registro === state.perfil.registro), gestor = eu?.gestor_registro && state.membros.find(m => m.registro === eu.gestor_registro);
  const antes = { reuniao_1_1:gestor ? `<div class="n-miolo ped-com">${UI.pessoa(gestor, 'Quem conversa com você')}</div>` : UI.nota('atencao', 'A sua ficha ainda não diz quem é o seu gestor. O Depto. de Pessoal indica alguém.'), desligamento:'<p class="ped-antes">O Depto. de Pessoal conversa com você sobre a transição, a devolução dos acessos e o certificado.</p>', afastamento:'<p class="ped-antes">Os acessos continuam seus. Quem cobre o seu trabalho é combinado com o gestor.</p>' }[s.chave] || '';
  const datas = (s.campos || []).filter(c => c.tipo === 'data'), par = datas.length === 2;
  $('#main').innerHTML = UI.cab({ voltar:['Pedidos', '#/pedidos'], titulo:s.nome, guia:s.resumo }) + pedRefeito(N) + `<div class="n-objeto"><section class="n-superficie">${antes}
      ${par ? `<div class="dupla">${datas.map(pedCampoHtml).join('')}</div>` : ''}${(s.campos || []).filter(c => !par || c.tipo !== 'data').map(pedCampoHtml).join('')}
      <div class="ped-envio"><button type="button" class="btn solid grande" id="ped-envia" onclick="pedEnviar()">Enviar o pedido</button><p id="ped-quem"></p></div></section>
    <aside class="n-lateral" id="ped-lado" aria-label="O caminho do pedido"></aside></div>`;
  pedPrevia();
}
function pedCampoHtml(c){
  const id = 'ped-c-' + c.chave, v = ped.novo.dados[c.chave] ?? '', base = { id, rotulo:c.nome, valor:v, ajuda:c.ajuda || '', opcional:!c.obrigatorio };
  if (c.tipo === 'paragrafo') return UI.campo({ ...base, linhas:3 });
  if (c.tipo === 'data') return UI.campo({ ...base, tipo:'date', extra:{ min:hojeISO() } });
  if (c.tipo === 'escolha') return `<fieldset class="fld ped-prazo" id="${id}" tabindex="-1"><legend class="n-rot">${esc(c.nome)}${c.obrigatorio ? '' : ' <span class="n-opcional">opcional</span>'}</legend>${UI.escolhas({ nome:id, itens:(c.opcoes || []).map(o => [o, o]), valor:v })}<p class="n-erro" id="${id}-er"></p></fieldset>`;
  if (c.tipo === 'pessoa') return UI.campo({ ...base, opcoes:[['', 'Escolha uma pessoa'], ...state.membros.filter(m => ['Ativo', 'Sob demanda'].includes(m.status)).map(m => [m.registro, m.nome])] });
  if (c.tipo === 'sim_nao') return `<div class="fld"><label class="n-marca"><input type="checkbox" id="${id}"${String(v) === 'true' ? ' checked' : ''}>${esc(c.nome)}</label><p class="n-erro" id="${id}-er"></p></div>`;
  return UI.campo({ ...base, tipo:{ numero:'number', email:'email' }[c.tipo] || 'text' });
}
function pedLerCampos(){
  const N = ped.novo, d = {}; let ruim = null;
  for (const c of N.s.campos || []){ const id = 'ped-c-' + c.chave, el = document.getElementById(id), v = c.tipo === 'sim_nao' ? (el.checked ? 'true' : '') : c.tipo === 'escolha' ? document.querySelector(`[name="${id}"]:checked`)?.value || '' : (el?.value || '').trim();
    const erro = c.obrigatorio && !v ? (c.tipo === 'data' ? 'Escolha a data.' : c.tipo === 'sim_nao' ? 'Marque para confirmar.' : c.tipo === 'escolha' || c.tipo === 'pessoa' ? 'Escolha uma opção.' : 'Falta escrever aqui.') : c.obrigatorio && v.length < (c.minimo || 1) ? 'Conte um pouco mais.' : v && c.depois_de && d[c.depois_de] && v < d[c.depois_de] ? 'O fim vem antes do começo.' : c.tipo === 'email' && v && !/^[^@\s]+@[^@\s]+\.\w+$/.test(v) ? 'Confira o e-mail.' : '';
    UI.erroNoCampo(id, erro, false); if (erro && !ruim) ruim = el; d[c.chave] = c.tipo === 'sim_nao' ? v === 'true' : v || null; }
  if (ruim){ ruim.focus(); return null; }
  if (N.s.chave === 'reuniao_1_1') d.gestor_registro = state.membros.find(m => m.registro === state.perfil.registro)?.gestor_registro || null;
  return d;
}

/* o pedido de acesso de antes: sem catálogo, sem caminho */
async function pedAcessoAntigo(chave){
  const i = (state.itensAcesso || []).find(x => String(x.id) === chave || x.chave === chave); if (i?.chave === 'labbio_biometria') return pedNoLugar('#/servicos/biometria');
  const N = ped.novo; N.s = { chave:'acesso-antigo', nome:'Pedir um acesso' };
  $('#main').innerHTML = UI.cab({ voltar:['Todos os sistemas', '#/pedidos/novo/acesso'], titulo:`Pedir acesso: ${i?.nome || 'outro'}`, guia:'O Depto. de Pessoal analisa e concede.' }) + `<div class="n-superficie n-coluna">
      ${i ? '' : UI.campo({ id:'ped-item', rotulo:'A que você precisa de acesso?' })}${UI.campo({ id:'ped-motivo', rotulo:'Para que você precisa?', linhas:3 })}
      <fieldset class="fld ped-prazo" id="ped-tempo" tabindex="-1"><legend class="n-rot">Por quanto tempo</legend>${UI.escolhas({ nome:'ped-tempo', itens:TEMPOS.map(t => [t, t]) })}<p class="n-erro" id="ped-tempo-er"></p></fieldset>${UI.campo({ id:'ped-obs', rotulo:'Observações', linhas:2, opcional:true })}
      <div class="ped-envio"><button type="button" class="btn solid grande" id="ped-envia">Enviar o pedido</button></div></div>`;
  $('#ped-envia').onclick = () => { const nome = i?.nome || $('#ped-item').value.trim(), just = $('#ped-motivo').value.trim(), tempo = document.querySelector('[name="ped-tempo"]:checked')?.value;
    if (nome.length < 2) return UI.erroNoCampo('ped-item', 'Diga qual acesso você precisa.'); if (just.length < 10) return UI.erroNoCampo('ped-motivo', 'Conte um pouco mais: em que projeto ou tarefa você vai usar.'); if (!tempo) return UI.erroNoCampo('ped-tempo', 'Escolha por quanto tempo.');
    NRO.ocupado($('#ped-envia'), async () => { const r = await PEDIDO.chamar('portal_abrir_solicitacao', { p:{ tipo:'acesso', dados:{ item:nome, item_id:i?.id || null, categoria:i?.categoria || null, justificativa:just, tempo_necessario:tempo, observacoes:$('#ped-obs').value.trim() || null } } });
      if (!r.ok) return toast(r.data?.status === 'sem_vinculo' ? 'A sua conta não está ligada a uma ficha ativa. Fale com o Depto. de Pessoal.' : PEDIDO.motivo(r.data, r.error, 'O pedido não foi enviado'), true); toast('Pedido enviado.'); location.hash = '#/pedidos/meus'; }); };
}

/* a ouvidoria: sem nome, sem protocolo */
function pedOuvidoria(){
  $('#main').innerHTML = UI.cab({ voltar:['Pedidos', '#/pedidos'], titulo:'Ouvidoria anônima', guia:'Uma mensagem para a Gestão de Pessoas, sem dizer quem escreveu.' }) + `<div class="n-objeto"><section class="n-superficie">
      <fieldset class="fld ped-prazo"><legend class="n-rot">Assunto</legend>${UI.escolhas({ nome:'ped-ouv', valor:'gestao_pessoas', itens:[['gestao_pessoas', 'Gestão de pessoas'], ['conduta', 'Conduta'], ['sugestao', 'Sugestão'], ['outro', 'Outro']] })}</fieldset>
      ${UI.campo({ id:'ped-ouv-msg', rotulo:'O que você quer contar?', linhas:7, ajuda:'Para continuar anônimo, não escreva nada que diga quem você é.' })}
      <div class="ped-envio"><button type="button" class="btn solid grande" id="ped-ouv-bt">Enviar sem me identificar</button></div></section>
    <aside class="n-lateral">${UI.secao({ titulo:'O que fica guardado', corpoHtml:`<ul class="dec-fatos"><li>${UI.ic('ocultar', 'p')}<span>Só a mensagem e o dia. Nem nome, nem e-mail, nem registro, nem a hora.</span></li><li>${UI.ic('pessoas', 'p')}<span>Quem lê é a Gestão de Pessoas.</span></li><li>${UI.ic('conversa', 'p')}<span>Não há resposta, porque ninguém sabe a quem responder. Quer retorno? <a class="ir" href="#/pedidos/novo/outro">Peça com o seu nome</a>.</span></li></ul>` })}</aside></div>`;
  $('#ped-ouv-bt').onclick = () => { const t = $('#ped-ouv-msg').value.trim(); if (t.length < 15) return UI.erroNoCampo('ped-ouv-msg', 'Escreva um pouco mais, ao menos 15 letras.');
    NRO.ocupado($('#ped-ouv-bt'), async () => { const r = await PEDIDO.chamar('portal_ouvidoria_enviar', { p_categoria:document.querySelector('[name="ped-ouv"]:checked')?.value || 'outro', p_mensagem:t }); if (!r.ok) return toast(PEDIDO.motivo(r.data, r.error, 'A mensagem não foi enviada'), true);
      $('#main').innerHTML = UI.feito({ titulo:'Mensagem enviada', texto:'Chegou à Gestão de Pessoas sem dizer quem escreveu.', acaoHtml:'<a class="btn ghost" href="#/">Voltar ao início</a>' }); document.querySelector('.n-feito h1')?.focus(); }); };
}

/* ---------- meus pedidos ---------- */
const PED_ANTIGO = { aberta:['andamento1', 'Aberto'], em_analise:['andamento2', 'Em análise'], aprovada:['aprovado', 'Aprovado'], recusada:['recusado', 'Recusado'], concluida:['aprovado', 'Atendido'], cancelada:['cancelado', 'Cancelado'] };
async function pedLerMeus(qual){
  if (!state.perfil.registro) return Object.assign([], { conta:{} });
  const r = ped.semNovo ? { falta:true } : await PEDIDO.chamar('pedidos_meus', { p_estado:qual });
  if (r.ok) return Object.assign(r.data.pedidos || [], { conta:r.data.contagem || {} });
  if (!r.falta) return Object.assign([], { erro:PEDIDO.motivo(r.data, r.error, 'Não consegui ler os seus pedidos'), conta:{} });
  const { data, error } = await sb.from('portal_solicitacoes').select('*').eq('registro', state.perfil.registro).order('criado_em', { ascending:false });
  if (error) return Object.assign([], { erro:'Não consegui ler os seus pedidos. ' + error.message, conta:{} });
  const todos = (data || []).map(p => ({ ...p, antigo:true, servico:{ chave:p.tipo }, rotulo:(PED_ANTIGO[p.status] || [0, p.status])[1], anda:['aberta', 'em_analise'].includes(p.status) }));
  return Object.assign(todos.filter(p => p.anda === (qual === 'andamento')), { conta:{ andamento:todos.filter(p => p.anda).length, encerrados:todos.filter(p => !p.anda).length } });
}
async function pedMeus(qual){
  const topo = c => pedSecoes('meus') + UI.cab({ titulo:'Meus pedidos', guia:c == null ? '' : c.aguarda_resposta ? (c.aguarda_resposta === 1 ? 'Um pedido espera uma resposta sua.' : `${c.aguarda_resposta} pedidos esperam uma resposta sua.`) : c.andamento ? (c.andamento === 1 ? 'Um pedido em andamento.' : `${c.andamento} pedidos em andamento.`) : 'Nenhum pedido em andamento.', acoes:['<a class="btn solid" href="#/pedidos">Fazer um pedido</a>'] });
  $('#main').innerHTML = topo(null) + UI.esqueleto(4);
  const l = await pedLerMeus(qual); if (!/^#\/pedidos\/meus/.test(location.hash)) return;
  const linha = p => p.antigo ? UI.item({ href:'#/pedidos/' + encodeURIComponent(p.protocolo || p.id), iconeHtml:PEDIDO.icone(p), titulo:p.titulo, detalhe:`Pedido ${UI.quando(p.criado_em)}`, fimHtml:UI.estado((PED_ANTIGO[p.status] || ['aberto'])[0], p.rotulo), quebra:true })
    : UI.item({ href:'#/pedidos/' + p.protocolo, quebra:true, classe:'ped-linha', iconeHtml:PEDIDO.icone(p), titulo:p.titulo, detalhe:[p.para?.registro !== state.perfil.registro ? `Para ${p.para.nome}` : '', p.item ? [p.nivel_nome, PEDIDO.dias(p.dias)].filter(Boolean).join(' por ') : '', `pedido ${UI.quando(p.criado_em)}`].filter(Boolean).join(', '),
        fimHtml:`${PEDIDO.andando(p) && p.vence_em && !PEDIDO.comigo(p) ? `<span class="${p.atrasado ? 'cx-atraso' : ''}">${esc(UI.prazo(p.vence_em))}</span>` : !PEDIDO.andando(p) ? `<span>${esc(UI.quando(p.concluida_em))}</span>` : ''}${PEDIDO.estado(p)}` });
  $('#main').innerHTML = topo(l.conta) + `<section class="n-superficie"><div class="n-barra">${UI.recorte([['andamento', `Em andamento${l.conta.andamento ? ` ${l.conta.andamento}` : ''}`], ['encerrados', `Encerrados${l.conta.encerrados ? ` ${l.conta.encerrados}` : ''}`]], qual, 'pedMeusRecorte')}</div>
    ${l.erro ? UI.nota('erro', esc(l.erro)) : l.length ? UI.lista([...l].sort((a, b) => (b.estado === 'aguarda_resposta') - (a.estado === 'aguarda_resposta')).map(linha)) : UI.vazio(qual === 'andamento' ? { titulo:'Nada em andamento', texto:'Quando você pedir alguma coisa, é aqui que se vê com quem está e até quando.', acaoHtml:'<a class="btn ghost" href="#/pedidos">Ver o que dá para pedir</a>' } : { titulo:'Nenhum pedido encerrado', texto:'O que terminar fica guardado aqui, com a resposta que você recebeu.' })}</section>`;
}
function pedMeusRecorte(v){ location.hash = v === 'encerrados' ? '#/pedidos/meus/encerrados' : '#/pedidos/meus'; }

/* ---------- um pedido ---------- */
async function pedUm(protocolo){
  const novo = ped.enviado === protocolo; ped.enviado = null;
  $('#main').innerHTML = `<div id="ped-cab">${UI.cab({ voltar:['Meus pedidos', '#/pedidos/meus'], titulo:'Pedido' })}</div><div id="ped-um">${UI.esqueleto(5)}</div>`;
  if (ped.semNovo) return pedUmAntigo(protocolo);
  const cab = p => { const c = $('#ped-cab'); if (!c) return; const meu = PEDIDO.meu(p);
    c.innerHTML = UI.cab({ voltar:meu ? ['Meus pedidos', PEDIDO.andando(p) ? '#/pedidos/meus' : '#/pedidos/meus/encerrados'] : ['Atendimento', '#/pedidos/atendimento'], titulo:p.titulo, meta:[PEDIDO.estado(p), `<span>${esc(p.item ? 'Pedido de acesso' : p.servico?.nome || 'Pedido')}${meu ? '' : ` de ${esc(p.para.nome)}`}</span>`, `<span class="n-cod">${esc(p.protocolo)}</span>`] }); document.title = `${p.titulo}, SOMA`; };
  const p = await desenharDecisao($('#ped-um'), protocolo, () => { if (typeof lerCaixa === 'function') lerCaixa(); }, { pagina:true, aoLer:cab, aviso:novo ? 'Pedido enviado. Você recebe um aviso a cada etapa.' : '' });
  if (!p && ped.semNovo === false){ const r = await PEDIDO.chamar('pedidos_meus', {}); if (r.falta){ ped.semNovo = true; return pedUmAntigo(protocolo); } }
}
async function pedUmAntigo(protocolo){
  const { data } = await sb.from('portal_solicitacoes').select('*').eq('registro', state.perfil.registro).then(x => x, () => ({})), p = (data || []).find(x => x.protocolo === protocolo || String(x.id) === protocolo), el = $('#ped-um'); if (!el) return;
  if (!p){ el.innerHTML = UI.vazio({ titulo:'Não achei este pedido', texto:'Ele pode ser de outra pessoa.', acaoHtml:'<a class="btn ghost" href="#/pedidos/meus">Ver os meus pedidos</a>' }); return; }
  const [m, t] = PED_ANTIGO[p.status] || ['aberto', p.status];
  $('#ped-cab').innerHTML = UI.cab({ voltar:['Meus pedidos', '#/pedidos/meus'], titulo:p.titulo, meta:[UI.estado(m, t), `<span class="n-cod">${esc(p.protocolo || '')}</span>`] });
  el.innerHTML = `${p.resposta ? UI.secao({ titulo:'A resposta', corpoHtml:`<blockquote class="n-miolo dec-fala">${esc(p.resposta)}</blockquote><p class="n-ajuda">${esc(p.respondido_por || 'Depto. de Pessoal')}${p.respondido_em ? ', ' + esc(UI.quando(p.respondido_em)) : ''}</p>` }) : ''}
    ${UI.secao({ titulo:'O que você pediu', corpoHtml:UI.pares([...PEDIDO.dados({ dados:p.dados }), p.dados?.motivo ? ['Motivo', esc(p.dados.motivo)] : null, ['Pedido', esc(UI.quando(p.criado_em))]]) + (['aberta', 'em_analise'].includes(p.status) ? '<div class="n-acoes dec-links"><button type="button" class="btn perigo" id="ped-cancela">Cancelar o pedido</button></div>' : '') })}`;
  const b = $('#ped-cancela'); if (b) b.onclick = async () => { if (!await NRO.perguntar({ titulo:'Cancelar este pedido?', texto:'O Depto. de Pessoal deixa de tratar dele.', botao:'Cancelar o pedido', cancelar:'Manter o pedido', perigo:true })) return;
    const r = await PEDIDO.chamar('portal_cancelar_solicitacao', { p_id:p.id }); if (!r.ok) return toast(PEDIDO.motivo(r.data, r.error, 'O pedido não foi cancelado'), true); toast('Pedido cancelado.'); pedUmAntigo(protocolo); };
}

/* ---------- atendimento ----------
   Quatro recortes, cada um uma pergunta: o que eu decido, o que falta
   liberar, o que está com outra pessoa e o que já acabou. Aprovado não é
   concedido: o que falta liberar tem a sua própria conta. */
const PED_FILA = { decidir:'Para decidir', conceder:'Falta liberar', outros:'Com outra pessoa', encerrados:'Encerrados' };
async function pedAtendimento(qual){
  const pedido = PED_FILA[qual] ? qual : null;
  $('#main').innerHTML = pedSecoes('atendimento') + UI.cab({ titulo:'Atendimento' }) + `<div id="ped-fila">${UI.esqueleto(6)}</div>`;
  const r = await PEDIDO.chamar('pedidos_atendimento', { p:{ estado:'todos', limite:300 } }); if (!/^#\/pedidos\/atendimento/.test(location.hash)) return;
  if (!r.ok){ $('#ped-fila').innerHTML = r.falta ? UI.vazio({ titulo:'A fila nova chega com a atualização do banco', texto:'Até lá, os pedidos continuam no quadro do Depto. de Pessoal, em Atividades.', acaoHtml:'<a class="btn ghost" href="#/atividades">Abrir Atividades</a>' })
      : r.data?.status === 'sem_permissao' ? UI.vazio({ titulo:'Nada para atender', texto:'Aqui aparecem os pedidos que você decide ou libera.' }) : UI.nota('erro', `${esc(PEDIDO.motivo(r.data, r.error, 'Não consegui ler a fila'))} <button type="button" class="ir" onclick="render(route())">Tentar de novo</button>`); return; }
  pedFilaLer(r.data); const c = ped.fila.conta;
  ped.fila.qual = pedido || (c.decidir ? 'decidir' : c.conceder ? 'conceder' : c.outros ? 'outros' : 'decidir'); pedFilaDesenhar();
}
const pedOnde = p => !PEDIDO.andando(p) ? 'encerrados' : p.estado === 'em_aprovacao' && PEDIDO.comigo(p) ? 'decidir' : p.estado === 'concedendo' && p.posso?.conceder ? 'conceder' : 'outros';
function pedFilaLer(d){ const l = d.pedidos || [], conta = d.contagem || {}; l.forEach(p => { p.onde = pedOnde(p); }); ped.fila = { ...ped.fila, linhas:l, conta, vejo:d.vejo_todos }; contar({ atender:(conta.decidir || 0) + (conta.conceder || 0) }); }
function pedFilaDesenhar(){
  const F = ped.fila, c = F.conta, atrasa = k => F.linhas.filter(p => p.onde === k && p.atrasado).length, el = $('#ped-fila'); if (!el) return;
  const frase = [c.decidir ? (c.decidir === 1 ? 'Um pedido espera a sua decisão' : `${c.decidir} pedidos esperam a sua decisão`) : '', c.conceder ? (c.conceder === 1 ? 'um acesso aprovado falta liberar' : `${c.conceder} acessos aprovados faltam liberar`) : ''].filter(Boolean).join(' e ');
  const g = $('#main .n-cab'); if (g) g.outerHTML = UI.cab({ titulo:'Atendimento', guia:frase ? maiuscula(frase) + '.' : 'Nada espera por você agora.' });
  const num = (k, sub) => { const n = c[k] ?? 0, a = atrasa(k); return `<a class="n-metrica" href="#/pedidos/atendimento/${k}"${F.qual === k ? ' aria-current="true"' : ''}><b>${n}</b><span>${PED_FILA[k]}</span><small class="${a ? 'ped-atraso' : ''}">${a ? (a === 1 ? '1 passou do prazo' : `${a} passaram do prazo`) : sub}</small></a>`; };
  el.innerHTML = `<nav class="n-metricas ped-num" aria-label="Recortes da fila">${num('decidir', 'Todos no prazo')}${num('conceder', 'Aprovados')}${num('outros', 'Em andamento')}${num('encerrados', 'Já terminaram')}</nav><div id="ped-tab"></div>`;
  pedTabela();
}
function pedTabela(){
  const F = ped.fila, k = F.qual, linhas = F.linhas.filter(p => p.onde === k), servicos = [...new Map(F.linhas.map(p => [p.servico.chave, p.servico.nome])).entries()], eu = state.perfil.registro;
  const nivelN = p => (p.item?.niveis || []).findIndex(n => n.chave === p.nivel) + 1;
  $('#ped-tab').innerHTML = UI.tabela({ id:'ped-fila-' + k, rotulo:PED_FILA[k], linhas, chave:p => p.id, nomeDe:p => `${p.para.nome}, ${p.titulo}`, conta:['pedido', 'pedidos'], sempreBarra:F.linhas.length > 0,
    busca:{ exemplo:'Pessoa, sistema ou protocolo', texto:p => [p.para.nome, p.de?.nome, p.titulo, p.protocolo, p.motivo].join(' ') },
    filtros:[{ chave:'servico', nome:'Tipo', opcoes:servicos, valor:p => p.servico.chave }, ...(k === 'encerrados' ? [] : [{ chave:'quem', nome:'Quem atende', opcoes:[['eu', 'Eu'], ['ninguem', 'Ninguém ainda'], ['outro', 'Outra pessoa']], valor:p => !p.atendente ? 'ninguem' : p.atendente.registro === eu ? 'eu' : 'outro' }])],
    abrir:p => pedAbrir(p.id), marcar:k === 'decidir' && linhas.some(p => p.lote) ? { pode:p => p.lote, acoes:[{ texto:'Aprovar os marcados', classe:'confirma', fazer:pedLote }] } : null,
    colunas:[
      { chave:'quem', nome:'Quem pede', cel:'nome', largura:'24%', valor:p => p.para.nome, html:p => UI.pessoa(p.para) },
      { chave:'oque', nome:'O que pede', cel:'sub', valor:p => p.titulo, html:p => `<span class="ped-oque"><b>${esc(p.titulo)}</b>${p.item && DEC_SENSIVEL[p.item.sensibilidade] ? `<span class="n-tag">${DEC_SENSIVEL[p.item.sensibilidade]}</span>` : ''}${(p.alertas || []).length ? `<span class="ped-alerta" data-dica="${esc(p.alertas.join(' '))}">${UI.ic('alerta', 'p')}<span class="sr">${esc(p.alertas.join(' '))}</span></span>` : ''}</span><small>${esc(p.motivo || '')}</small>` },
      { chave:'nivel', nome:'Nível', cel:'sub', valor:p => nivelN(p) || '', html:p => p.item && nivelN(p) ? UI.medida(nivelN(p), p.item.niveis.length, p.nivel_nome) : '' },
      ...(k === 'outros' ? [{ chave:'com', nome:'Com quem está', cel:'sub', valor:p => PEDIDO.nomes(p.com), html:p => p.com?.length === 1 ? UI.pessoa(p.com[0], false, 'p') : esc(PEDIDO.nomes(p.com)) }] : k === 'encerrados' ? [{ chave:'como', nome:'Como acabou', cel:'fim', valor:p => p.estado, html:p => PEDIDO.estado(p) }] : []),
      k === 'encerrados' ? { chave:'fim', nome:'Quando', cel:'sub', valor:p => p.concluida_em, html:p => esc(UI.quando(p.concluida_em)) } : { chave:'prazo', nome:'Prazo', cel:'fim', valor:p => p.vence_em || '9', html:p => p.vence_em ? `<span class="${p.atrasado ? 'cx-atraso' : ''}">${esc(maiuscula(UI.prazo(p.vence_em)))}</span>` : 'Espera resposta' },
      { chave:'desde', nome:'Pedido', cel:'nao', valor:p => p.criado_em, html:p => `<span class="dim">${esc(UI.quando(p.criado_em))}</span>` }],
    ordem:k === 'encerrados' ? ['fim', -1] : ['prazo', 1],
    vazio:{ decidir:{ titulo:'Nada para decidir', texto:'Quando um pedido chegar a você, ele aparece aqui e na sua caixa.' }, conceder:{ titulo:'Nada para liberar', texto:'O que foi aprovado e depende de alguém no sistema de fora aparece aqui.' }, outros:{ titulo:'Nada andando com outras pessoas' }, encerrados:{ titulo:'Nenhum pedido encerrado ainda' } }[k] });
}
async function pedFilaReler(){ const r = await PEDIDO.chamar('pedidos_atendimento', { p:{ estado:'todos', limite:300 } }); if (!r.ok || !$('#ped-fila')) return; pedFilaLer(r.data); pedFilaDesenhar(); }
/* a folha; decidido um, o próximo da mesma fila fica a um toque */
function pedAbrir(id){
  const visiveis = NRO.tabela('ped-fila-' + ped.fila.qual)?.visiveis() || [], ix = visiveis.findIndex(p => p.id === id), p = visiveis[ix]; if (!p) return;
  let folha; const prox = visiveis.slice(ix + 1).concat(visiveis.slice(0, ix)).find(x => ['decidir', 'conceder'].includes(x.onde));
  folha = abrirDecisao(p.protocolo, () => { pedFilaReler(); if (typeof lerCaixa === 'function') lerCaixa(); }, prox && ['decidir', 'conceder'].includes(p.onde) ? { proximo:() => { folha.close(); pedAbrir(prox.id); } } : {});
}
async function pedLote(linhas, bt){
  const n = linhas.length, ok = await NRO.perguntar({ titulo:n === 1 ? 'Aprovar este pedido?' : `Aprovar ${n} pedidos?`, textoHtml:`Cada um é aprovado como foi pedido.</p><ul class="ped-lote">${linhas.map(p => `<li>${UI.retrato(p.para, 'p')}<span>${esc(p.para.nome)}: ${esc(p.titulo)}${p.nivel_nome ? `, ${esc(p.nivel_nome)}` : ''}${p.dias ? ` por ${esc(PEDIDO.dias(p.dias))}` : ''}</span></li>`).join('')}</ul><p>`, botao:n === 1 ? 'Aprovar o pedido' : `Aprovar ${n} pedidos`, confirma:true }); if (!ok) return;
  await NRO.ocupado(bt, async () => { const r = await PEDIDO.chamar('pedidos_decidir', { p:{ ids:linhas.map(p => p.id) } }); if (!r.ok) return toast(PEDIDO.motivo(r.data, r.error, 'Nada foi aprovado'), true);
    const foi = r.data.aprovados, fora = (r.data.resultados || []).filter(x => x.status !== 'ok'); toast(`${foi === 1 ? 'Um pedido aprovado' : `${foi} pedidos aprovados`}.${fora.length ? ` ${fora.map(x => x.protocolo).join(', ')} ${fora.length === 1 ? 'precisa' : 'precisam'} ser aberto um a um.` : ''}`, !foi); });
  await pedFilaReler(); if (typeof lerCaixa === 'function') lerCaixa();
}

/* ---------- fluxos ---------- */
const PED_PAPEL = { admin:'Administração', pessoal:'Depto. de Pessoal', lideranca:'Liderança', selecao:'Comitê de Seleção' };
const pedQuemE = q => q?.tipo === 'gestor' ? 'O gestor de quem pede' : q?.tipo === 'dono' ? 'O dono do sistema' : q?.tipo === 'papel' ? PED_PAPEL[q.valor] || q.valor : q?.tipo === 'grupo' ? (state.grupos || []).find(g => String(g.id) === String(q.valor))?.nome || 'Um grupo' : q?.tipo === 'pessoa' ? nomeDe(+q.valor) : 'Escolha quem decide';
const PED_SENS = { aberto:'aberto', interno:'interno', restrito:'restrito', critico:'crítico' };
const pedQuando = s => !s || !Object.keys(s).length ? '' : [s.sensibilidade?.length ? `sistema ${s.sensibilidade.map(x => PED_SENS[x] || x).join(' ou ')}` : '', s.nivel?.length ? `nível ${s.nivel.join(' ou ')}` : '', s.dias_acima ? `mais de ${PEDIDO.dias(s.dias_acima)}` : ''].filter(Boolean).join(', e ');
const pedTextoEtapa = e => `${pedQuemE(e.quem)}${e.regra === 'todos' ? ', todos' : ''}, em até ${UI.horas(e.sla_horas)}${pedQuando(e.se) ? `. Só em ${pedQuando(e.se)}` : ''}`;
const pedDesenhoFluxo = (f, op) => UI.caminho([...(f.etapas || []).map(e => ({ nome:e.nome || 'Sem nome', texto:pedTextoEtapa(e) }))], `Etapas de ${f.nome || 'fluxo'}`, op);
async function pedFluxos(id){
  $('#main').innerHTML = pedSecoes('fluxos') + UI.cab({ titulo:'Fluxos', guia:'Por onde cada pedido passa, quem decide em cada etapa e em quanto tempo.' }) + `<div id="ped-fl">${UI.esqueleto(4)}</div>`;
  const r = await PEDIDO.chamar('fluxos_lista', {}), el = $('#ped-fl'); if (!el) return;
  if (!r.ok){ el.innerHTML = r.falta ? UI.vazio({ titulo:'Os fluxos chegam com a atualização do banco', texto:'Por enquanto, todo pedido vai para o Depto. de Pessoal.' }) : UI.nota('erro', `${esc(PEDIDO.motivo(r.data, r.error, 'Não consegui ler os fluxos'))} <button type="button" class="ir" onclick="render(route())">Tentar de novo</button>`); return; }
  ped.fluxos = r.data.fluxos || []; ped.podeFluxo = !!r.data.pode_editar;
  if (id && ped.podeFluxo){ const f = id === 'novo' ? { id:null, nome:'', descricao:'', etapas:[{ chave:'gestor', nome:'Gestor', quem:{ tipo:'gestor' }, regra:'um', sla_horas:48 }], versao:0, ativo:true } : ped.fluxos.find(x => x.id === id); if (f) return pedFluxo(structuredClone(f)); }
  if (ped.podeFluxo) $('#main .n-cab').outerHTML = UI.cab({ titulo:'Fluxos', guia:'Por onde cada pedido passa, quem decide em cada etapa e em quanto tempo.', acoes:['<a class="btn ghost" href="#/pedidos/fluxos/novo">Criar um fluxo</a>'] });
  const onde = f => [f.sistemas ? (f.sistemas === 1 ? 'um sistema' : `${f.sistemas} sistemas`) : '', f.servicos ? (f.servicos === 1 ? 'um serviço' : `${f.servicos} serviços`) : ''].filter(Boolean).join(' e ');
  el.innerHTML = `<section class="luz ped-sim" id="ped-sim">${UI.esqueleto(1)}</section>
    <div class="ped-fluxos">${ped.fluxos.map(f => `<section class="n-superficie${f.ativo ? '' : ' ped-desligado'}" id="fluxo-${esc(f.id)}"><div class="n-sup-topo"><h2>${esc(f.nome)}</h2>${ped.podeFluxo ? `<a href="#/pedidos/fluxos/${esc(f.id)}">Mudar</a>` : ''}</div><p class="ped-fl-desc">${esc(f.descricao || '')}</p>${pedDesenhoFluxo(f)}
      <p class="n-ajuda">${esc([f.ativo ? (onde(f) ? `Vale para ${onde(f)}` : 'Ainda não vale para nada') : 'Desligado', f.em_andamento ? (f.em_andamento === 1 ? 'um pedido andando agora' : `${f.em_andamento} pedidos andando agora`) : ''].filter(Boolean).join(', com '))}.</p></section>`).join('')}</div>`;
  if (id) document.getElementById('fluxo-' + id)?.scrollIntoView({ block:'center' });
  pedSimMontar();
}
/* a simulação: uma frase com as escolhas dentro dela */
async function pedSimMontar(){
  const topo = await pedItens({}) || [], comFilhos = topo.filter(i => i.filhos), filhos = (await Promise.all(comFilhos.map(i => pedItens({ pai:i.id })))).flat().filter(Boolean), el = $('#ped-sim'); if (!el) return;
  const itens = [...topo.filter(i => !i.rota), ...filhos.map(f => ({ ...f, nome:`${f.pai?.nome || ''}, ${f.nome}` }))].sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  if (!itens.length){ el.remove(); return; }
  const gente = state.membros.filter(m => ['Ativo', 'Sob demanda'].includes(m.status)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), S = ped.sim ||= { para:state.perfil.registro || gente[0]?.registro, item:(itens.find(i => i.sensibilidade === 'restrito') || itens[0]).id, nivel:null, dias:null };
  ped.simItens = itens; const i = itens.find(x => x.id === S.item) || itens[0]; S.nivel = i.niveis?.some(n => n.chave === S.nivel) ? S.nivel : i.niveis?.[0]?.chave; S.dias = i.prazo_padrao_dias && (!S.dias || (i.prazo_maximo_dias && S.dias > i.prazo_maximo_dias)) ? i.prazo_padrao_dias : S.dias || 90;
  const sel = (k, rot, op, v) => `<select aria-label="${rot}" onchange="pedSimMuda('${k}', this.value)">${op.map(([a, b]) => `<option value="${esc(a)}"${String(a) === String(v) ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  el.innerHTML = `<h2>Simular um pedido</h2><p class="ped-frase">Se ${sel('para', 'Quem pede', gente.map(m => [m.registro, m.nome]), S.para)} pedir ${sel('item', 'O que pede', itens.map(x => [x.id, x.nome]), S.item)}${(i.niveis || []).length > 1 ? ` para ${sel('nivel', 'Nível', i.niveis.map(n => [n.chave, n.nome.toLowerCase()]), S.nivel)}` : ''} por ${sel('dias', 'Por quanto tempo', [...new Set([7, 30, 90, 180, 365, S.dias])].filter(n => !i.prazo_maximo_dias || n <= i.prazo_maximo_dias).sort((a, b) => a - b).map(n => [n, PEDIDO.dias(n)]), S.dias)}, o pedido passa por:</p><div id="ped-sim-res" aria-live="polite"></div>`;
  pedSimular(i);
}
function pedSimMuda(k, v){ const S = ped.sim; S[k] = k === 'para' || k === 'dias' ? +v : v; if (k === 'item'){ S.nivel = null; S.dias = null; return pedSimMontar().then(() => document.querySelector('#ped-sim select[aria-label="O que pede"]')?.focus()); } pedSimular(ped.simItens.find(x => x.id === S.item)); }
async function pedSimular(i){
  const S = ped.sim, vez = S.vez = (S.vez || 0) + 1, r = await PEDIDO.chamar('pedido_previa', { p:{ servico:'acesso', item_id:S.item, nivel:S.nivel, dias:S.dias, para_registro:S.para } }), el = $('#ped-sim-res'); if (!el || vez !== S.vez) return;
  if (!r.ok){ el.innerHTML = `<p>${esc(PEDIDO.motivo(r.data, r.error, 'Não consegui simular'))}</p>`; return; }
  const v = r.data, quem = state.membros.find(m => m.registro === S.para);
  el.innerHTML = v.automatico ? `<p class="ped-sim-na">Ninguém. ${esc(primeiroNome(quem?.nome))} entra na hora.</p>` : UI.caminho(pedEtapasPrevia(v, quem, i).map(e => ({ ...e, situacao:'' })).slice(1), 'Por onde passa') + ((v.avisos || []).length ? `<ul class="dec-fatos">${v.avisos.map(a => `<li>${UI.ic('info', 'p')}<span>${esc(a)}</span></li>`).join('')}</ul>` : '');
}

/* um fluxo, aberto para mudar */
function pedFluxo(f){
  ped.fluxo = f; const novo = !f.id;
  $('#main').innerHTML = UI.cab({ voltar:['Fluxos', '#/pedidos/fluxos'], titulo:novo ? 'Criar um fluxo' : f.nome, guia:novo ? 'Diga quem decide, em que ordem e em quanto tempo.' : f.em_andamento ? `${f.em_andamento === 1 ? 'Um pedido já enviado segue' : `${f.em_andamento} pedidos já enviados seguem`} como estava. A mudança vale para os próximos.` : 'A mudança vale para os próximos pedidos.' }) + `<div class="n-objeto"><div class="dec-col">
      <section class="n-superficie">${UI.campo({ id:'fl-nome', rotulo:'Nome', valor:f.nome })}${UI.campo({ id:'fl-desc', rotulo:'Quando usar', valor:f.descricao || '', opcional:true })}</section>
      <section class="n-superficie" id="fl-etapas"></section>
      <section class="n-superficie"><div class="n-ajuste ped-aj"><div><h3 id="fl-duas-t">Em sistema crítico, uma segunda pessoa confirma</h3><p>Acrescenta uma etapa da Administração, que só entra quando o sistema é crítico.</p></div><input type="checkbox" class="n-chave" id="fl-duas" aria-labelledby="fl-duas-t" onchange="pedFlDuas(this.checked)"></div>
        ${novo ? '' : `<div class="n-ajuste ped-aj"><div><h3 id="fl-ativo-t">Em uso</h3><p>Desligado, ele não vale para pedidos novos.</p></div><input type="checkbox" class="n-chave" id="fl-ativo" aria-labelledby="fl-ativo-t"${f.ativo ? ' checked' : ''} onchange="ped.fluxo.ativo=this.checked"></div>`}</section></div>
    <aside class="n-lateral"><section class="n-superficie"><div class="n-sup-topo"><h2>Como fica</h2></div><div id="fl-previa"></div><div class="n-acoes dec-links"><button type="button" class="btn solid" id="fl-salvar" onclick="pedFlSalvar()">${novo ? 'Criar o fluxo' : 'Salvar'}</button><a class="btn" href="#/pedidos/fluxos">Voltar sem mudar</a></div></section></aside></div>`;
  pedFlEtapas();
}
const pedFlSegunda = e => e.se?.sensibilidade?.length === 1 && e.se.sensibilidade[0] === 'critico' && !e.se.nivel && !e.se.dias_acima;
function pedFlEtapas(foco){
  const E = ped.fluxo.etapas, el = $('#fl-etapas'); if (!el) return;
  const QUEM = [['gestor', 'O gestor de quem pede'], ['dono', 'O dono do sistema'], ['papel:pessoal', 'Depto. de Pessoal'], ['papel:admin', 'Administração'], ['papel:lideranca', 'Liderança'], ['papel:selecao', 'Comitê de Seleção'], ['grupo', 'Um grupo'], ['pessoa', 'Uma pessoa']], v = q => q.tipo === 'papel' ? 'papel:' + q.valor : q.tipo;
  const SE = [['', 'Sempre'], ['critico', 'Só em sistema crítico'], ['restrito,critico', 'Só em restrito e crítico'], ['dias:90', 'Só acima de 90 dias'], ['dias:180', 'Só acima de 6 meses']], seV = s => s?.sensibilidade?.length ? s.sensibilidade.join(',') : s?.dias_acima ? 'dias:' + s.dias_acima : '';
  const sel = (n, k, rot, op, val) => { const id = `fl-${k}-${n}`; return UI.campo({ id, rotulo:rot, valor:val, opcoes:op.some(o => String(o[0]) === String(val)) ? op : [...op, [val, 'Outra combinação']] }).replace('<select', `<select onchange="pedFlMuda(${n},'${k}',this.value)"`); };
  el.innerHTML = `<div class="n-sup-topo"><h2>Etapas</h2><span class="n-ajuda">${E.length} de 6</span></div><ol class="fl-lista">${E.map((e, n) => `<li class="n-miolo"><div class="fl-topo"><b>${n + 1}. ${esc(e.nome || 'Sem nome')}</b><span>
        <button type="button" class="n-bic p" ${n ? '' : 'disabled'} aria-label="Subir a etapa ${n + 1}" onclick="pedFlMove(${n},-1)">${UI.ic('seta-cima')}</button><button type="button" class="n-bic p" ${n < E.length - 1 ? '' : 'disabled'} aria-label="Descer a etapa ${n + 1}" onclick="pedFlMove(${n},1)">${UI.ic('seta-baixo')}</button><button type="button" class="n-bic p" ${E.length > 1 ? '' : 'disabled'} aria-label="Tirar a etapa ${n + 1}" onclick="pedFlTira(${n})">${UI.ic('fechar')}</button></span></div>
      <div class="dupla">${sel(n, 'quem', 'Quem decide', QUEM, v(e.quem))}${e.quem.tipo === 'grupo' ? sel(n, 'valor', 'Qual grupo', [['', 'Escolha'], ...(state.grupos || []).map(g => [g.id, g.nome])], e.quem.valor || '') : e.quem.tipo === 'pessoa' ? sel(n, 'valor', 'Quem', [['', 'Escolha'], ...state.membros.filter(m => m.status === 'Ativo').map(m => [m.registro, m.nome])], e.quem.valor || '') : ''}
        ${UI.campo({ id:`fl-nome-${n}`, rotulo:'Como a etapa se chama', valor:e.nome }).replace('<input', `<input oninput="pedFlMuda(${n},'nome',this.value)"`)}${sel(n, 'sla_horas', 'Prazo', [[24, '1 dia útil'], [48, '2 dias úteis'], [72, '3 dias úteis'], [120, '5 dias úteis'], [240, '10 dias úteis']], e.sla_horas)}
        ${sel(n, 'se', 'Quando entra', SE, seV(e.se))}${['grupo', 'papel'].includes(e.quem.tipo) ? sel(n, 'regra', 'Quantos decidem', [['um', 'Basta uma pessoa'], ['todos', 'Todos precisam concordar']], e.regra || 'um') : ''}</div></li>`).join('')}</ol>
    ${E.length < 6 ? '<button type="button" class="btn ghost" onclick="pedFlMais()">Acrescentar uma etapa</button>' : ''}`;
  $('#fl-duas').checked = E.some(pedFlSegunda); pedFlPrevia(); if (foco != null) document.getElementById(`fl-quem-${foco}`)?.focus();
}
function pedFlPrevia(){ const el = $('#fl-previa'); if (el) el.innerHTML = pedDesenhoFluxo(ped.fluxo, { dePe:true }); }
const PED_NOME_ETAPA = { gestor:'Gestor', dono:'Dono do sistema', 'papel:pessoal':'Depto. de Pessoal', 'papel:admin':'Administração', 'papel:lideranca':'Liderança', 'papel:selecao':'Comitê de Seleção' };
function pedFlMuda(n, k, v){
  const e = ped.fluxo.etapas[n], era = e.quem.tipo === 'papel' ? 'papel:' + e.quem.valor : e.quem.tipo;
  if (k === 'nome'){ e.nome = v; const b = document.querySelectorAll('.fl-topo b')[n]; if (b) b.textContent = `${n + 1}. ${v || 'Sem nome'}`; return pedFlPrevia(); }
  if (k === 'quem'){ const [tipo, valor] = v.split(':'); if (!e.nome || e.nome === PED_NOME_ETAPA[era]) e.nome = PED_NOME_ETAPA[v] || ''; e.quem = valor ? { tipo, valor } : { tipo }; }
  else if (k === 'valor'){ e.quem.valor = v; if (!e.nome) e.nome = e.quem.tipo === 'grupo' ? pedQuemE(e.quem) : primeiroNome(nomeDe(+v)); }
  else if (k === 'se') e.se = !v ? null : v.startsWith('dias:') ? { dias_acima:+v.slice(5) } : { sensibilidade:v.split(',') };
  else if (k === 'sla_horas') e.sla_horas = +v; else e[k] = v;
  pedFlEtapas(); document.getElementById(`fl-${k}-${n}`)?.focus();
}
const pedFlChave = () => { const E = ped.fluxo.etapas; let n = E.length + 1; while (E.some(e => e.chave === 'etapa-' + n)) n++; return 'etapa-' + n; };
function pedFlMais(){ ped.fluxo.etapas.push({ chave:pedFlChave(), nome:'Depto. de Pessoal', quem:{ tipo:'papel', valor:'pessoal' }, regra:'um', sla_horas:48, se:null }); pedFlEtapas(ped.fluxo.etapas.length - 1); }
function pedFlTira(n){ const [e] = ped.fluxo.etapas.splice(n, 1); pedFlEtapas(); toast(`Etapa "${e.nome}" tirada.`, false, { rotulo:'Desfazer', fazer:() => { ped.fluxo.etapas.splice(n, 0, e); pedFlEtapas(); } }); }
function pedFlMove(n, d){ const E = ped.fluxo.etapas; [E[n], E[n + d]] = [E[n + d], E[n]]; pedFlEtapas(); document.querySelectorAll('.fl-lista>li')[n + d]?.querySelector(`[onclick="pedFlMove(${n + d},${d})"]:not([disabled]),.n-bic:not([disabled])`)?.focus(); }
function pedFlDuas(sim){ const E = ped.fluxo.etapas; if (sim){ if (E.length >= 6){ toast('Um fluxo tem no máximo seis etapas.', true); return pedFlEtapas(); } E.push({ chave:E.some(e => e.chave === 'segunda') ? pedFlChave() : 'segunda', nome:'Segunda confirmação', quem:{ tipo:'papel', valor:'admin' }, regra:'um', sla_horas:24, se:{ sensibilidade:['critico'] } }); } else ped.fluxo.etapas = E.filter(e => !pedFlSegunda(e)); pedFlEtapas(); $('#fl-duas').focus(); }
async function pedFlSalvar(){
  const f = ped.fluxo; f.nome = $('#fl-nome').value.trim(); f.descricao = $('#fl-desc').value.trim();
  if (f.nome.length < 3) return UI.erroNoCampo('fl-nome', 'Dê um nome que diga quando este caminho vale.');
  for (const [n, e] of f.etapas.entries()){ if (!e.nome?.trim()) return UI.erroNoCampo(`fl-nome-${n}`, 'Toda etapa precisa de um nome.'); if (['grupo', 'pessoa'].includes(e.quem.tipo) && !e.quem.valor) return UI.erroNoCampo(`fl-valor-${n}`, 'Escolha quem decide.'); }
  if (!f.etapas.length) return toast('Um fluxo precisa de ao menos uma etapa.', true);
  await NRO.ocupado($('#fl-salvar'), async () => { const r = await PEDIDO.chamar('fluxo_salvar', { p:{ id:f.id, nome:f.nome, descricao:f.descricao || null, ativo:f.ativo, etapas:f.etapas.map(({ chave, nome, quem, regra, sla_horas, se }) => ({ chave, nome:nome.trim(), quem, regra:regra || 'um', sla_horas, ...(se ? { se } : {}) })) } });
    if (!r.ok) return toast(r.data?.status === 'em_uso' ? 'Este fluxo está em uso. Troque o fluxo dos sistemas antes de desligar.' : PEDIDO.motivo(r.data, r.error, 'O fluxo não foi salvo'), true); toast(f.id ? 'Fluxo salvo. Vale para os próximos pedidos.' : 'Fluxo criado. Escolha onde ele vale na página de cada sistema.'); location.hash = '#/pedidos/fluxos'; });
}

registrarBusca({ fonte:'pedidos', rotulo:'Pedir', buscar:t => (ped.servicos || PED_RESERVA).filter(s => norm(s.nome + ' ' + s.resumo).includes(norm(t))).slice(0, 4).map(s => ({ ic:'pedidos', titulo:s.nome, sub:s.resumo, href:pedLugar(s) })) });
