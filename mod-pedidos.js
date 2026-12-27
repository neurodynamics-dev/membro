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

/* ---------- o catálogo ----------
   A reserva é o que o portal já oferecia: vale enquanto o banco não tem o
   catálogo (3.0.0). Os campos seguem a forma de servicos_lista(). */
const PED_GRUPOS = ['Acessos', 'Declarações e participação', 'Vínculo', 'Contato'];
const pedCampo = (chave, nome, tipo, x) => ({ chave, nome, tipo, obrigatorio:true, ...x });
const PED_RESERVA = [
  { chave:'acesso', nome:'Solicitar acesso', grupo:PED_GRUPOS[0], resumo:'Repositório, pasta, sistema, conta ou sala', tipo:'acesso', icone:'acessos' },
  { chave:'biometria', nome:'Biometria do LABBIO', grupo:PED_GRUPOS[0], resumo:'Entrada no laboratório', rota:'#/servicos/biometria', icone:'biometria' },
  { chave:'cofre', nome:'Senha de conta da equipe', grupo:PED_GRUPOS[0], resumo:'Contas compartilhadas, no cofre', rota:'#/acessos/cofre', icone:'cofre' },
  { chave:'declaracao', nome:'Declaração de vínculo', grupo:PED_GRUPOS[1], resumo:'PDF com código verificador', rota:'#/servicos/declaracao', icone:'certificado' },
  { chave:'eventos', nome:'Participação em evento', grupo:PED_GRUPOS[1], resumo:'Congresso, feira ou palestra', rota:'#/servicos/eventos/novo', icone:'evento' },
  { chave:'aproveitamento', nome:'Aproveitamento de AACC', grupo:PED_GRUPOS[1], resumo:'Atividade complementar do curso', rota:'#/servicos/aproveitamento', icone:'capelo' },
  { chave:'afastamento', nome:'Afastamento temporário', grupo:PED_GRUPOS[2], resumo:'Provas, viagem ou saúde', icone:'afastar', campos:[pedCampo('data_inicio', 'De', 'data'), pedCampo('data_fim', 'Até', 'data', { depois_de:'data_inicio' }), pedCampo('motivo', 'Motivo', 'paragrafo', { minimo:5, info:'Só quem decide a solicitação lê o motivo.' }), pedCampo('observacoes', 'Trabalho a cobrir no período', 'paragrafo', { obrigatorio:false })] },
  { chave:'reuniao_1_1', nome:'Reunião com o gestor', grupo:PED_GRUPOS[2], resumo:'Conversa individual', icone:'conversa', campos:[pedCampo('tema', 'Assunto', 'paragrafo', { minimo:5 }), pedCampo('urgencia', 'Prazo', 'escolha', { obrigatorio:false, opcoes:['Esta semana', 'Próximas 2 semanas', 'Sem pressa'] }), pedCampo('preferencia', 'Melhores horários', 'texto', { obrigatorio:false, exemplo:'Terças e quintas à tarde' })] },
  { chave:'desligamento', nome:'Desligamento', grupo:PED_GRUPOS[2], resumo:'Saída da equipe', icone:'sair', campos:[pedCampo('data_prevista', 'Último dia', 'data'), pedCampo('motivo', 'Motivo', 'paragrafo', { minimo:5 }), pedCampo('observacoes', 'Observações para a transição', 'paragrafo', { obrigatorio:false }), pedCampo('confirmo', 'Formalizo a minha intenção de sair da equipe.', 'sim_nao')] },
  { chave:'outro', nome:'Outra solicitação', grupo:PED_GRUPOS[3], resumo:'Assunto fora desta lista', icone:'pedido', campos:[pedCampo('titulo', 'Título', 'texto', { obrigatorio:false }), pedCampo('descricao', 'Descrição', 'paragrafo', { minimo:5 })] },
  { chave:'ouvidoria', nome:'Ouvidoria anônima', grupo:PED_GRUPOS[3], resumo:'Mensagem sem identificação', rota:'#/pedidos/novo/ouvidoria', icone:'conversa' },
  { chave:'indicar', nome:'Indicar contato ou evento', grupo:PED_GRUPOS[3], resumo:'Parceiro, patrocinador ou evento', rota:'#/servicos/indicar', icone:'rede' }];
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
  const tem = i.tenho, fim = i.pedido_aberto ? UI.estado('andamento1', 'Em andamento') : tem ? `<span>${esc(`Você tem: ${tem.nivel_nome || 'sim'}${tem.vence_em ? ', até ' + UI.dataCurta(tem.vence_em) : ''}`)}</span>` : i.colegas?.length ? UI.pessoas(i.colegas, 3) : '';
  return UI.item({ href:i.pedido_aberto ? '#/pedidos/' + i.pedido_aberto : i.rota || `#/pedidos/novo/acesso/${encodeURIComponent(i.chave || i.id)}`, iconeHtml:PEDIDO.icone({ ...i, niveis:i.niveis || [] }), titulo:i.pai ? `${i.pai.nome}, ${i.nome}` : i.nome, detalhe:i.descricao || '', fimHtml:fim, quebra:true });
}
const pedLinhaServico = s => UI.item({ href:pedLugar(s), iconeHtml:PEDIDO.icone(s), titulo:s.nome, detalhe:s.resumo });

/* ---------- pedir ---------- */
async function pedPedir(){
  $('#main').innerHTML = `${UI.cab({ titulo:'Solicitações' })}
    <div class="n-widgets">
      <section class="n-widget w8 luz ped-luz"><label for="ped-q">Nova solicitação</label>
        <div class="ped-q">${UI.ic('buscar')}<input id="ped-q" type="search" autocomplete="off" placeholder="Sistema, pasta ou serviço" aria-controls="ped-res" value="${esc(ped.busca)}"></div>
        <p class="ped-ex">${['GitHub', 'Drive', 'declaração', 'laboratório'].map(x => `<button type="button" onclick="pedExemplo('${x}')">${x}</button>`).join('')}</p></section>
      <section class="n-widget w4" id="ped-meus"><header><h2>Minhas solicitações</h2><a href="#/pedidos/meus">Ver todas</a></header>${UI.esqueleto(2)}</section>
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
  cat.innerHTML = `${!state.perfil.registro ? UI.nota('atencao', 'Conta sem vínculo com uma ficha. Só a ouvidoria está disponível: fale com o Depto. de Pessoal.') : ''}
    ${equipe.length ? UI.secao({ titulo:'Usados pela equipe', corpoHtml:`<div class="n-lista ped-duas">${equipe.slice(0, 6).map(pedLinhaItem).join('')}</div>` }) : ''}
    <div class="ped-grupos">${grupos.map(g => UI.secao({ titulo:g, acaoHtml:g === PED_GRUPOS[0] && resto.length ? '<a href="#/pedidos/novo/acesso">Ver todos os sistemas</a>' : '', corpoHtml:UI.lista(sv.filter(s => (s.grupo || 'Outros') === g).map(pedLinhaServico)) })).join('')}</div>
    <p class="n-guia ped-pe"><a class="ir" href="#/pedidos/fluxos">Fluxos de aprovação</a></p>`;
  if (ped.busca) pedBuscar();
}
function pedExemplo(t){ const q = $('#ped-q'); if (!q) return; q.value = t; q.focus(); pedBuscar(); }
async function pedMeusResumo(){
  const l = await pedLerMeus('andamento'), el = $('#ped-meus'); if (!el) return;
  const topo = el.querySelector('header').outerHTML;
  el.innerHTML = topo + (l.erro ? UI.nota('erro', esc(l.erro)) : l.length ? UI.lista(l.slice(0, 3).map(p => UI.item({ href:'#/pedidos/' + p.protocolo, iconeHtml:PEDIDO.icone(p), titulo:p.item?.nome || p.titulo, detalheHtml:p.antigo ? esc(p.rotulo) : pedResumoEstado(p) }))) : UI.vazio({ titulo:'Nenhuma em andamento.' }));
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
  res.innerHTML = UI.secao({ titulo:achou ? (achou === 1 ? 'Um resultado' : `${achou} resultados`) : 'Nenhum resultado', corpoHtml:`<div class="n-lista">${[...achados.map(pedLinhaItem), ...servicos.map(pedLinhaServico),
    UI.item({ href:'#/pedidos/novo/outro?texto=' + encodeURIComponent(q), iconeHtml:UI.quadro('escrever', { tom:'cortex' }), titulo:`Solicitar "${q}"`, detalhe:'Encaminhado pelo Depto. de Pessoal' })].join('')}</div>` });
}

/* ---------- novo pedido ---------- */
async function pedNovo(chave, itemChave){
  if (chave === 'ouvidoria') return pedOuvidoria();
  $('#main').innerHTML = UI.cab({ voltar:['Solicitações', '#/pedidos'], titulo:'Nova solicitação' }) + UI.esqueleto(4);
  const sv = await pedServicos(), s = sv.find(x => x.chave === chave) || PED_RESERVA.find(x => x.chave === chave);
  if (!s) return pedNoLugar('#/pedidos');
  if (s.rota) return pedNoLugar(s.rota);
  if (!state.perfil.registro){ $('#main').innerHTML = UI.cab({ voltar:['Solicitações', '#/pedidos'], titulo:s.nome }) + UI.nota('atencao', 'Conta sem vínculo com uma ficha. Fale com o Depto. de Pessoal.'); return; }
  const refaz = pedParam('refaz'), antes = refaz ? await PEDIDO.chamar('pedido_ver', { p_protocolo:refaz }) : null, de = antes?.ok ? antes.data.pedido : null;
  ped.novo = { s, refaz:de ? refaz : null, de, dados:{ ...(de?.dados || {}) }, motivo:de?.motivo || '', nivel:de?.nivel || null, dias:de?.dias || null, passo:null, para:null, previa:null };
  if (s.chave === 'outro' && pedParam('texto')) Object.assign(ped.novo.dados, { titulo:pedParam('texto').slice(0, 120) }, pedParam('descricao') && { descricao:pedParam('descricao').slice(0, 2000) });
  return s.chave === 'acesso' ? pedAcesso(itemChave) : pedServico();
}

/* 1. qual acesso: a lista inteira, com busca */
async function pedEscolher(){
  const itens = await pedItens({});
  $('#main').innerHTML = UI.cab({ voltar:['Solicitações', '#/pedidos'], titulo:'Solicitar acesso' }) + (itens ? UI.tabela({ id:'ped-itens', rotulo:'Sistemas e lugares', linhas:itens, chave:i => String(i.id), lembrar:false, conta:['sistema', 'sistemas'],
    busca:{ exemplo:'Nome ou finalidade', texto:i => [i.nome, i.descricao, ...(i.apelidos || [])].join(' ') },
    href:i => i.pedido_aberto ? '#/pedidos/' + i.pedido_aberto : i.rota || `#/pedidos/novo/acesso/${encodeURIComponent(i.chave || i.id)}`,
    colunas:[{ chave:'nome', nome:'Nome', cel:'nome', valor:i => i.nome, html:i => `<span class="n-pessoa">${PEDIDO.icone({ ...i, niveis:i.niveis || [] })}<span><b>${esc(i.nome)}</b><small>${esc(i.descricao || '')}</small></span></span>` },
      { chave:'usam', nome:'Usado por', valor:i => i.usam ?? 0, html:i => i.colegas?.length ? `${UI.pessoas(i.colegas, 3)}` : '<span class="dim">Ninguém</span>', cel:'nao' },
      { chave:'eu', nome:'Você', valor:i => i.tenho ? 1 : 0, html:i => i.pedido_aberto ? UI.estado('andamento1', 'Em andamento') : i.tenho ? esc(`${i.tenho.nivel_nome || 'Tem'}${i.tenho.vence_em ? ', até ' + UI.dataCurta(i.tenho.vence_em) : ''}`) : '<span class="dim">Não tem</span>' }] })
    : UI.nota('erro', 'Não consegui ler a lista de sistemas. <button type="button" class="ir" onclick="pedEscolher()">Tentar de novo</button>'));
}

async function pedAcesso(chave){
  if (!chave) return pedEscolher();
  if (ped.semNovo) return pedAcessoAntigo(chave);
  const N = ped.novo, r = await PEDIDO.chamar('sistema_ver', { p_chave:chave });
  if (r.falta){ ped.semNovo = true; return pedAcessoAntigo(chave); }
  if (!r.ok){ $('#main').innerHTML = UI.cab({ voltar:['Solicitações', '#/pedidos'], titulo:'Solicitar acesso' }) + UI.vazio({ titulo:'Sistema não encontrado.', texto:PEDIDO.motivo(r.data, r.error), acaoHtml:'<a class="btn ghost" href="#/pedidos/novo/acesso">Ver todos os sistemas</a>' }); return; }
  const i = r.data.item; if (i.rota) return pedNoLugar(i.rota);
  if (N.item?.id !== i.id && N.de?.item?.id !== i.id){ N.nivel = null; N.dias = null; }
  Object.assign(N, { raiz:i, filhos:(r.data.filhos || []).filter(f => f.ativo !== false), item:i, tenho:r.data.tenho, aberto:r.data.pedido_aberto, naoSei:!!N.dados.nao_sei, descricao:N.dados.nao_sei ? N.dados.descricao || '' : '' });
  /* sistema com partes: a primeira pergunta é qual delas */
  N.passos = [N.filhos.length ? 'qual' : null, 'como', 'porque'].filter(Boolean); N.passo = N.passos[0];
  if (N.naoSei) N.passo = 'como';
  $('#main').innerHTML = UI.cab({ voltar:['Solicitações', '#/pedidos'], titulo:`Solicitar acesso: ${i.pai ? `${i.pai.nome}, ` : ''}${i.nome}`, guia:i.descricao || '' })
    + pedRefeito(N) + `<div class="n-objeto"><div class="dec-col" id="ped-passos"></div><aside class="n-lateral" id="ped-lado" aria-label="Etapas da solicitação"></aside></div>`;
  pedNivelPadrao(); pedPassos(); pedPrevia();
}
const pedRefeito = N => { const e = N.de?.etapas?.find(x => x.estado === 'recusada'); return e?.nota ? UI.nota('atencao', `<p><b>Resposta de ${esc(PEDIDO.primeiro(e.decidida_por))} na ${esc(N.refaz)}</b></p><p>${esc(e.nota)}</p>`) : N.de ? UI.nota('', `Cópia da ${esc(N.refaz)}.`) : ''; };
function pedNivelPadrao(){ const N = ped.novo, i = N.item; if (!(i.niveis || []).some(n => n.chave === N.nivel)) N.nivel = N.tenho?.nivel && i.id === N.raiz.id ? N.tenho.nivel : i.niveis?.[0]?.chave || null; if (!N.dias || (i.prazo_maximo_dias && N.dias > i.prazo_maximo_dias)) N.dias = i.prazo_padrao_dias || 90; }
const pedPrazos = i => [...new Set([7, 30, 90, 180, 365].filter(n => !i.prazo_maximo_dias || n <= i.prazo_maximo_dias).concat(i.prazo_padrao_dias || 90, ped.novo.dias || []))].sort((a, b) => a - b);

/* cada pergunta é uma superfície. A respondida se recolhe em uma linha, a de
   agora fica aberta, e a que falta aparece hachurada. */
function pedPassos(foco){
  const N = ped.novo, el = $('#ped-passos'), i = N.item; if (!el) return;
  const TIT = { qual:N.raiz.nome, como:(i.niveis || []).length > 1 ? 'Nível e prazo' : 'Prazo', porque:'Justificativa' }, nv = i.niveis?.find(n => n.chave === N.nivel);
  const DISSE = { qual:N.naoSei ? 'Não sei qual' : i.nome, como:[(i.niveis || []).length > 1 && nv?.nome, PEDIDO.dias(N.dias)].filter(Boolean).join(', por '), porque:'' };
  const ix = N.passos.indexOf(N.passo);
  if (N.aberto && !N.filhos.length){ el.innerHTML = UI.secao({ titulo:'Solicitação em andamento', corpoHtml:`<p>${esc(N.aberto)}</p><div class="n-acoes dec-links"><a class="btn solid" href="#/pedidos/${esc(N.aberto)}">Abrir a solicitação</a></div>` }); return; }
  el.innerHTML = N.passos.map((k, n) => n < ix ? `<section class="n-superficie ped-dito"><span>${esc(TIT[k])}</span><b>${esc(DISSE[k])}</b><button type="button" class="btn mini ghost" onclick="pedIr('${k}')" aria-label="Mudar: ${esc(TIT[k])}">Mudar</button></section>`
    : n > ix ? `<section class="n-superficie ped-espera"><span>${esc(TIT[k])}</span></section>` : `<section class="n-superficie ped-passo" id="ped-passo"><h2 tabindex="-1">${esc(TIT[k])}</h2>${pedPergunta(k)}</section>`).join('');
  if (foco){ (el.querySelector('#ped-passo input:checked,#ped-passo textarea,#ped-passo input') || el.querySelector('#ped-passo h2'))?.focus({ preventScroll:true }); el.querySelector('#ped-passo')?.scrollIntoView({ block:'nearest' }); }
}
function pedPergunta(k){
  const N = ped.novo, i = N.item;
  if (k === 'qual') return `${UI.opcoes({ nome:'ped-qual', rotulo:'Escolha um', valor:N.naoSei ? 'nao_sei' : i.id !== N.raiz.id ? i.id : null, aoMudar:'pedQual(this.value)', itens:[...(N.raiz.tipo === 'conta' ? [{ valor:N.raiz.id, nome:N.raiz.nome, detalhe:N.raiz.descricao || '' }] : []), ...N.filhos.map(f => ({ valor:f.id, nome:f.nome, detalhe:f.descricao || '' })), { valor:'nao_sei', nome:'Não sei qual', detalhe:'Quem decide escolhe pela descrição' }] }).replace('class="n-rot"', 'class="sr"')}
      <div id="ped-ns"${N.naoSei ? '' : ' hidden'}>${UI.campo({ id:'ped-desc', rotulo:'Descrição', linhas:3, valor:N.descricao, exemplo:'Projeto, conteúdo ou quem indicou' })}</div>
      <div class="n-acoes"><button type="button" class="btn solid" onclick="pedContinuar()">Continuar</button></div>`;
  if (k === 'como'){ const t = i.id === N.raiz.id ? N.tenho : null, niveis = i.niveis || [];
    return `${t ? UI.nota('', `Acesso atual: ${esc(t.nivel_nome || t.nivel)}${t.vence_em ? `, até ${esc(PEDIDO.ate(t.vence_em, true))}` : ''}.`) : ''}
      ${niveis.length > 1 ? UI.opcoes({ nome:'ped-nivel', rotulo:'Nível', valor:N.nivel, aoMudar:'pedMuda()', itens:niveis.map((n, x) => ({ valor:n.chave, nome:n.nome, detalhe:n.descricao || '', fim:x === 0 ? 'Recomendado' : '' })) }) : ''}
      <fieldset class="fld ped-prazo"><legend class="${niveis.length > 1 ? 'n-rot' : 'sr'}">Prazo</legend>${UI.escolhas({ nome:'ped-dias', itens:pedPrazos(i).map(n => [n, PEDIDO.dias(n)]), valor:N.dias, aoMudar:'pedMuda()' })}<p class="n-ajuda"><span id="ped-ate" aria-live="polite">${pedAte()}</span>${UI.info('O portal avisa uma semana antes do fim. A renovação é por solicitação.', 'Sobre o prazo')}</p></fieldset>
      <div class="n-acoes"><button type="button" class="btn solid" onclick="pedContinuar()">Continuar</button></div>`; }
  const gente = pedPodePorOutro();
  return `${UI.campo({ id:'ped-motivo', rotulo:'Finalidade', linhas:3, valor:N.motivo, exemplo:'Projeto ou atividade em que será usado' }).replace('<textarea', '<textarea oninput="ped.novo.motivo=this.value"')}
    <div id="ped-conta">${pedConta()}</div>
    ${gente.length ? `<details class="ped-outro"${N.para ? ' open' : ''}><summary>Solicitar para outra pessoa</summary>${UI.campo({ id:'ped-para', rotulo:'Pessoa', valor:N.para || '', opcoes:[['', 'Para mim'], ...gente.map(m => [m.registro, m.nome])] }).replace('<select', '<select onchange="pedPara(this.value)"')}</details>` : ''}
    <div class="ped-envio"><button type="button" class="btn solid grande" id="ped-envia" onclick="pedEnviar()">Enviar solicitação</button><p id="ped-quem">${pedQuemDecide()}</p></div>`;
}
const pedPodePorOutro = () => { const eu = state.perfil.registro; return state.membros.filter(m => m.registro !== eu && ['Ativo', 'Sob demanda'].includes(m.status) && (can() || m.gestor_registro === eu)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')); };
const pedAte = () => { const N = ped.novo, v = N.previa?.vence_em || new Date(Date.now() + N.dias * 864e5).toISOString(); return `Vale até ${esc(PEDIDO.ate(v, true))}.`; };
/* a conta no provedor, só quando falta e só para quem pede para si */
function pedConta(){ const N = ped.novo; if (N.previa?.precisa_conta !== 'github' || N.para) return '';
  return `${UI.campo({ id:'ped-gh', rotulo:'Usuário no GitHub', valor:N.gh || '', exemplo:'github.com/usuario', extra:{ autocapitalize:'off', autocorrect:'off', spellcheck:'false', oninput:'ped.novo.gh=this.value.trim()' } })}<label class="n-marca ped-semconta"><input type="checkbox" id="ped-sem-gh"${N.semGh ? ' checked' : ''} onchange="ped.novo.semGh=this.checked;UI.erroNoCampo('ped-gh','')">Ainda não tenho conta</label>`; }
function pedQuemDecide(){ const v = ped.novo.previa; if (!v) return ''; if (v.automatico) return 'Liberação automática.'; const e = v.etapas.filter(x => !x.repetida); return e.length ? `Primeira etapa: <b>${esc(PEDIDO.nomes(e[0].pessoas))}</b>, até ${esc(PEDIDO.ate(e[0].vence_em))}.` : ''; }

function pedIr(k){ ped.novo.passo = k; pedPassos(true); }
function pedQual(v){ const N = ped.novo; N.naoSei = v === 'nao_sei'; N.item = N.filhos.find(f => f.id === v) || N.raiz; $('#ped-ns').hidden = !N.naoSei; pedNivelPadrao(); pedPrevia(); if (N.naoSei) $('#ped-desc').focus(); }
function pedMuda(){ const N = ped.novo; N.nivel = document.querySelector('[name="ped-nivel"]:checked')?.value || N.nivel; N.dias = +(document.querySelector('[name="ped-dias"]:checked')?.value || N.dias); pedPrevia(); }
function pedPara(v){ ped.novo.para = v ? +v : null; pedPrevia(); }
function pedContinuar(){
  const N = ped.novo;
  if (N.passo === 'qual'){ if (!document.querySelector('[name="ped-qual"]:checked')) return toast('Escolha uma opção.', true);
    if (N.naoSei){ N.descricao = $('#ped-desc').value.trim(); if (N.descricao.length < 5) return UI.erroNoCampo('ped-desc', 'Informe a descrição.'); }
    /* a parte escolhida pode já estar com a pessoa, ou já pedida */
    if (N.item.id !== N.raiz.id && N.previa?.pedido_aberto) return location.hash = '#/pedidos/' + N.previa.pedido_aberto; }
  N.passo = N.passos[N.passos.indexOf(N.passo) + 1]; pedPassos(true);
}

/* a prévia do banco: quem decide, em quanto tempo, e o que acontece depois */
async function pedPrevia(){
  const N = ped.novo, lado = $('#ped-lado'), vez = N.vez = (N.vez || 0) + 1; if (!lado || (N.aberto && !N.filhos?.length)) return;
  if (!lado.innerHTML) lado.innerHTML = UI.secao({ titulo:'Etapas', corpoHtml:UI.esqueleto(3) });
  const r = await PEDIDO.chamar('pedido_previa', { p:{ servico:N.s.chave, item_id:N.item?.id || null, nivel:N.nivel, dias:N.dias, para_registro:N.para } });
  if (N !== ped.novo || vez !== N.vez || !$('#ped-lado')) return;
  N.previa = r.ok ? r.data : null; $('#ped-lado').innerHTML = pedLado(N, r);
  if ($('#ped-ate')) $('#ped-ate').innerHTML = pedAte();
  if ($('#ped-quem')) $('#ped-quem').innerHTML = pedQuemDecide();
  const c = $('#ped-conta'); if (c && !!c.innerHTML !== !!pedConta()) c.innerHTML = pedConta();
}
function pedEtapasPrevia(v, quem, item){
  const e = v.etapas.filter(x => !x.repetida), dobra = v.etapas.filter(x => x.repetida);
  return [{ nome:'Solicitação', situacao:'agora', pessoa:quem, texto:'Agora' },
    ...e.map(x => { const uma = x.pessoas?.length === 1, junto = dobra.find(d => d.pessoas?.[0]?.registro === x.pessoas?.[0]?.registro); return { nome:junto ? `${x.nome} e ${junto.nome.charAt(0).toLowerCase() + junto.nome.slice(1)}` : x.nome, situacao:'falta', pessoa:uma ? x.pessoas[0] : null, texto:uma ? `Até ${PEDIDO.ate(x.vence_em)}` : `${PEDIDO.nomes(x.pessoas, x.regra === 'todos' ? 'e' : 'ou')}, até ${PEDIDO.ate(x.vence_em)}` }; }),
    ...(item ? [{ nome:'Liberação', situacao:'falta', texto:v.manual ? 'Pelo responsável, em até um dia' : 'Automática' }] : [])];
}
function pedLado(N, r){
  if (!r.ok) return UI.secao({ titulo:'Etapas', corpoHtml:`<p class="n-ajuda">${r.falta ? 'Analisada pelo Depto. de Pessoal.' : esc(PEDIDO.motivo(r.data, r.error, 'Não foi possível carregar as etapas.'))}</p>` });
  const v = r.data, para = state.membros.find(m => m.registro === (N.para || state.perfil.registro)) || { nome:state.perfil.nome }, h = v.prazo_tipico_horas, tempo = !h ? '' : h <= 24 ? 'Tempo médio: menos de um dia útil.' : `Tempo médio: ${Math.round(h / 24)} dias úteis.`;
  return UI.secao({ titulo:'Etapas', corpoHtml:v.automatico ? '<p>Liberação automática.</p>'
      : `${UI.caminho(pedEtapasPrevia(v, para, N.item), 'Etapas da solicitação', { dePe:true })}${tempo ? `<p class="n-ajuda">${tempo}</p>` : ''}` })
    + ((v.avisos || []).length ? UI.secao({ titulo:'Observações', corpoHtml:`<ul class="dec-fatos">${v.avisos.map(a => `<li>${UI.ic(/fora até/.test(a) ? 'pausar' : /crítico/.test(a) ? 'escudo' : 'info', 'p')}<span>${esc(a)}</span></li>`).join('')}</ul>` }) : '');
}

async function pedEnviar(){
  const N = ped.novo, bt = $('#ped-envia'); let dados = {}, motivo = null;
  if (['acesso', 'grupo'].includes(N.s.chave)){ motivo = $('#ped-motivo').value.trim();
    if (motivo.length < 10) return UI.erroNoCampo('ped-motivo', 'Informe o projeto ou a atividade, com ao menos 10 letras.'); UI.erroNoCampo('ped-motivo', '');
    if ($('#ped-gh') && !N.semGh){ const g = $('#ped-gh').value.trim().replace(/^@|^https?:\/\/github\.com\//, ''); if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(g)) return UI.erroNoCampo('ped-gh', g ? 'Use só letras, números e hífen.' : 'Informe o usuário ou marque "Ainda não tenho conta".'); N.gh = g; }
    if (N.naoSei) dados = { nao_sei:true, descricao:N.descricao }; }
  else { dados = pedLerCampos(); if (!dados) return; motivo = dados.motivo || null; }
  await NRO.ocupado(bt, async () => {
    if (N.gh && $('#ped-gh') && !N.semGh){ const c = await PEDIDO.chamar('conta_externa_salvar', { p:{ provedor:'github', identificador:N.gh } }); if (!c.ok) return UI.erroNoCampo('ped-gh', PEDIDO.motivo(c.data, c.error, 'Não foi possível salvar o usuário')); }
    const p = { servico:N.s.chave, dados, motivo, ...(N.item ? { item_id:N.item.id, nivel:N.nivel, dias:N.dias } : {}), ...(N.para ? { para_registro:N.para } : {}), ...(N.refaz ? { refaz:N.refaz } : {}) };
    let r = ped.semNovo ? { falta:true } : await PEDIDO.chamar('pedido_abrir', { p });
    if (r.falta) r = await PEDIDO.chamar('portal_abrir_solicitacao', { p:{ tipo:N.s.chave, dados } });
    if (!r.ok){ const d = r.data; if (d?.status === 'ja_pedido'){ toast('Solicitação já em andamento.'); return location.hash = '#/pedidos/' + d.protocolo; }
      if (d?.status === 'ja_tem') return toast(`Acesso já concedido${d.ja_tem?.vence_em ? `, até ${PEDIDO.ate(d.ja_tem.vence_em, true)}` : ''}.`, true);
      if (d?.status === 'sem_vinculo') return toast('Conta sem vínculo com uma ficha ativa. Fale com o Depto. de Pessoal.', true);
      const c = d?.status === 'invalido' && ({ motivo:'ped-motivo', dias:null, nivel:null }[d.campo] ?? `ped-c-${d.campo}`); if (c && document.getElementById(c)) return UI.erroNoCampo(c, d.motivo || 'Confira este campo.'); return toast(PEDIDO.motivo(d, r.error, 'A solicitação não foi enviada'), true); }
    ped.novo = null; ped.busca = ''; ped.enviado = r.data.protocolo; pedNoLugar('#/pedidos/' + r.data.protocolo); window.scrollTo({ top:0, behavior:'instant' });
  });
}

/* os outros serviços: um formulário curto, com o caminho ao lado */
function pedServico(){
  const N = ped.novo, s = N.s, eu = state.membros.find(m => m.registro === state.perfil.registro), gestor = eu?.gestor_registro && state.membros.find(m => m.registro === eu.gestor_registro);
  const antes = { reuniao_1_1:gestor ? `<div class="n-miolo ped-com">${UI.pessoa(gestor, 'Gestor')}</div>` : UI.nota('atencao', 'Ficha sem gestor. O Depto. de Pessoal indica alguém.'), desligamento:'', afastamento:'' }[s.chave] || '';
  const datas = (s.campos || []).filter(c => c.tipo === 'data'), par = datas.length === 2;
  $('#main').innerHTML = UI.cab({ voltar:['Solicitações', '#/pedidos'], titulo:s.nome, info:{ desligamento:'O Depto. de Pessoal conduz a transição, a devolução dos acessos e o certificado.', afastamento:'Os acessos são mantidos durante o afastamento.' }[s.chave] }) + pedRefeito(N) + `<div class="n-objeto"><section class="n-superficie">${antes}
      ${par ? `<div class="dupla">${datas.map(pedCampoHtml).join('')}</div>` : ''}${(s.campos || []).filter(c => !par || c.tipo !== 'data').map(pedCampoHtml).join('')}
      <div class="ped-envio"><button type="button" class="btn solid grande" id="ped-envia" onclick="pedEnviar()">Enviar solicitação</button><p id="ped-quem"></p></div></section>
    <aside class="n-lateral" id="ped-lado" aria-label="Etapas da solicitação"></aside></div>`;
  pedPrevia();
}
function pedCampoHtml(c){
  const id = 'ped-c-' + c.chave, v = ped.novo.dados[c.chave] ?? '', base = { id, rotulo:c.nome, valor:v, ajuda:c.ajuda || '', info:c.info || '', exemplo:c.exemplo || null, opcional:!c.obrigatorio };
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
    const erro = c.obrigatorio && !v ? (c.tipo === 'data' ? 'Escolha a data.' : c.tipo === 'sim_nao' ? 'Marque para confirmar.' : c.tipo === 'escolha' || c.tipo === 'pessoa' ? 'Escolha uma opção.' : 'Preencha este campo.') : c.obrigatorio && v.length < (c.minimo || 1) ? `Escreva ao menos ${c.minimo} letras.` : v && c.depois_de && d[c.depois_de] && v < d[c.depois_de] ? 'O fim é anterior ao início.' : c.tipo === 'email' && v && !/^[^@\s]+@[^@\s]+\.\w+$/.test(v) ? 'Confira o e-mail.' : '';
    UI.erroNoCampo(id, erro, false); if (erro && !ruim) ruim = el; d[c.chave] = c.tipo === 'sim_nao' ? v === 'true' : v || null; }
  if (ruim){ ruim.focus(); return null; }
  if (N.s.chave === 'reuniao_1_1') d.gestor_registro = state.membros.find(m => m.registro === state.perfil.registro)?.gestor_registro || null;
  return d;
}

/* o pedido de acesso de antes: sem catálogo, sem caminho */
async function pedAcessoAntigo(chave){
  const i = (state.itensAcesso || []).find(x => String(x.id) === chave || x.chave === chave); if (i?.chave === 'labbio_biometria') return pedNoLugar('#/servicos/biometria');
  const N = ped.novo; N.s = { chave:'acesso-antigo', nome:'Solicitar acesso' };
  $('#main').innerHTML = UI.cab({ voltar:['Todos os sistemas', '#/pedidos/novo/acesso'], titulo:`Solicitar acesso: ${i?.nome || 'outro'}` }) + `<div class="n-superficie n-coluna">
      ${i ? '' : UI.campo({ id:'ped-item', rotulo:'Sistema ou lugar' })}${UI.campo({ id:'ped-motivo', rotulo:'Finalidade', linhas:3 })}
      <fieldset class="fld ped-prazo" id="ped-tempo" tabindex="-1"><legend class="n-rot">Prazo</legend>${UI.escolhas({ nome:'ped-tempo', itens:TEMPOS.map(t => [t, t]) })}<p class="n-erro" id="ped-tempo-er"></p></fieldset>${UI.campo({ id:'ped-obs', rotulo:'Observações', linhas:2, opcional:true })}
      <div class="ped-envio"><button type="button" class="btn solid grande" id="ped-envia">Enviar solicitação</button></div></div>`;
  $('#ped-envia').onclick = () => { const nome = i?.nome || $('#ped-item').value.trim(), just = $('#ped-motivo').value.trim(), tempo = document.querySelector('[name="ped-tempo"]:checked')?.value;
    if (nome.length < 2) return UI.erroNoCampo('ped-item', 'Informe o sistema ou o lugar.'); if (just.length < 10) return UI.erroNoCampo('ped-motivo', 'Informe o projeto ou a atividade, com ao menos 10 letras.'); if (!tempo) return UI.erroNoCampo('ped-tempo', 'Escolha o prazo.');
    NRO.ocupado($('#ped-envia'), async () => { const r = await PEDIDO.chamar('portal_abrir_solicitacao', { p:{ tipo:'acesso', dados:{ item:nome, item_id:i?.id || null, categoria:i?.categoria || null, justificativa:just, tempo_necessario:tempo, observacoes:$('#ped-obs').value.trim() || null } } });
      if (!r.ok) return toast(r.data?.status === 'sem_vinculo' ? 'Conta sem vínculo com uma ficha ativa. Fale com o Depto. de Pessoal.' : PEDIDO.motivo(r.data, r.error, 'A solicitação não foi enviada'), true); toast('Solicitação enviada.'); location.hash = '#/pedidos/meus'; }); };
}

/* a ouvidoria: sem nome, sem protocolo */
function pedOuvidoria(){
  $('#main').innerHTML = UI.cab({ voltar:['Solicitações', '#/pedidos'], titulo:'Ouvidoria anônima', info:'Só a mensagem e a data ficam registradas, e a Gestão de Pessoas lê. Não há resposta: para ter retorno, use Outra solicitação.' }) + `<section class="n-superficie n-coluna">
      <fieldset class="fld ped-prazo"><legend class="n-rot">Assunto</legend>${UI.escolhas({ nome:'ped-ouv', valor:'gestao_pessoas', itens:[['gestao_pessoas', 'Gestão de pessoas'], ['conduta', 'Conduta'], ['sugestao', 'Sugestão'], ['outro', 'Outro']] })}</fieldset>
      ${UI.campo({ id:'ped-ouv-msg', rotulo:'Mensagem', linhas:7, exemplo:'Sem nomes ou dados que identifiquem você' })}
      <div class="ped-envio"><button type="button" class="btn solid grande" id="ped-ouv-bt">Enviar anonimamente</button></div></section>`;
  $('#ped-ouv-bt').onclick = () => { const t = $('#ped-ouv-msg').value.trim(); if (t.length < 15) return UI.erroNoCampo('ped-ouv-msg', 'Escreva ao menos 15 letras.');
    NRO.ocupado($('#ped-ouv-bt'), async () => { const r = await PEDIDO.chamar('portal_ouvidoria_enviar', { p_categoria:document.querySelector('[name="ped-ouv"]:checked')?.value || 'outro', p_mensagem:t }); if (!r.ok) return toast(PEDIDO.motivo(r.data, r.error, 'A mensagem não foi enviada'), true);
      $('#main').innerHTML = UI.feito({ titulo:'Mensagem enviada', acaoHtml:'<a class="btn ghost" href="#/">Voltar ao início</a>' }); document.querySelector('.n-feito h1')?.focus(); }); };
}

/* ---------- meus pedidos ---------- */
const PED_ANTIGO = { aberta:['andamento1', 'Aberto'], em_analise:['andamento2', 'Em análise'], aprovada:['aprovado', 'Aprovado'], recusada:['recusado', 'Recusado'], concluida:['aprovado', 'Atendido'], cancelada:['cancelado', 'Cancelado'] };
async function pedLerMeus(qual){
  if (!state.perfil.registro) return Object.assign([], { conta:{} });
  const r = ped.semNovo ? { falta:true } : await PEDIDO.chamar('pedidos_meus', { p_estado:qual });
  if (r.ok) return Object.assign(r.data.pedidos || [], { conta:r.data.contagem || {} });
  if (!r.falta) return Object.assign([], { erro:PEDIDO.motivo(r.data, r.error, 'Não foi possível carregar as solicitações'), conta:{} });
  const { data, error } = await sb.from('portal_solicitacoes').select('*').eq('registro', state.perfil.registro).order('criado_em', { ascending:false });
  if (error) return Object.assign([], { erro:'Não foi possível carregar as solicitações. ' + error.message, conta:{} });
  const todos = (data || []).map(p => ({ ...p, antigo:true, servico:{ chave:p.tipo }, rotulo:(PED_ANTIGO[p.status] || [0, p.status])[1], anda:['aberta', 'em_analise'].includes(p.status) }));
  return Object.assign(todos.filter(p => p.anda === (qual === 'andamento')), { conta:{ andamento:todos.filter(p => p.anda).length, encerrados:todos.filter(p => !p.anda).length } });
}
async function pedMeus(qual){
  const topo = c => UI.cab({ titulo:'Minhas solicitações', guia:c == null ? '' : c.aguarda_resposta ? (c.aguarda_resposta === 1 ? '1 aguarda a sua resposta.' : `${c.aguarda_resposta} aguardam a sua resposta.`) : c.andamento ? `${c.andamento} em andamento.` : '', acoes:['<a class="btn solid" href="#/pedidos">Nova solicitação</a>'] });
  $('#main').innerHTML = topo(null) + UI.esqueleto(4);
  const l = await pedLerMeus(qual); if (!/^#\/pedidos\/meus/.test(location.hash)) return;
  const linha = p => p.antigo ? UI.item({ href:'#/pedidos/' + encodeURIComponent(p.protocolo || p.id), iconeHtml:PEDIDO.icone(p), titulo:p.titulo, detalhe:`Enviada ${UI.quando(p.criado_em)}`, fimHtml:UI.estado((PED_ANTIGO[p.status] || ['aberto'])[0], p.rotulo), quebra:true })
    : UI.item({ href:'#/pedidos/' + p.protocolo, quebra:true, classe:'ped-linha', iconeHtml:PEDIDO.icone(p), titulo:p.titulo, detalhe:[p.para?.registro !== state.perfil.registro ? `Para ${p.para.nome}` : '', p.item ? [p.nivel_nome, PEDIDO.dias(p.dias)].filter(Boolean).join(' por ') : '', `enviada ${UI.quando(p.criado_em)}`].filter(Boolean).join(', '),
        fimHtml:`${PEDIDO.andando(p) && p.vence_em && !PEDIDO.comigo(p) ? `<span class="${p.atrasado ? 'cx-atraso' : ''}">${esc(UI.prazo(p.vence_em))}</span>` : !PEDIDO.andando(p) ? `<span>${esc(UI.quando(p.concluida_em))}</span>` : ''}${PEDIDO.estado(p)}` });
  $('#main').innerHTML = topo(l.conta) + `<section class="n-superficie"><div class="n-barra">${UI.recorte([['andamento', `Em andamento${l.conta.andamento ? ` ${l.conta.andamento}` : ''}`], ['encerrados', `Encerradas${l.conta.encerrados ? ` ${l.conta.encerrados}` : ''}`]], qual, 'pedMeusRecorte')}</div>
    ${l.erro ? UI.nota('erro', esc(l.erro)) : l.length ? UI.lista([...l].sort((a, b) => (b.estado === 'aguarda_resposta') - (a.estado === 'aguarda_resposta')).map(linha)) : UI.vazio(qual === 'andamento' ? { titulo:'Nenhuma solicitação em andamento.' } : { titulo:'Nenhuma solicitação encerrada.' })}</section>`;
}
function pedMeusRecorte(v){ location.hash = v === 'encerrados' ? '#/pedidos/meus/encerrados' : '#/pedidos/meus'; }

/* ---------- um pedido ---------- */
async function pedUm(protocolo){
  const novo = ped.enviado === protocolo; ped.enviado = null;
  $('#main').innerHTML = `<div id="ped-cab">${UI.cab({ voltar:['Minhas solicitações', '#/pedidos/meus'], titulo:'Solicitação' })}</div><div id="ped-um">${UI.esqueleto(5)}</div>`;
  if (ped.semNovo) return pedUmAntigo(protocolo);
  const cab = p => { const c = $('#ped-cab'); if (!c) return; const meu = PEDIDO.meu(p);
    c.innerHTML = UI.cab({ voltar:meu ? ['Minhas solicitações', PEDIDO.andando(p) ? '#/pedidos/meus' : '#/pedidos/meus/encerrados'] : ['Atendimento', '#/pedidos/atendimento'], titulo:p.titulo, meta:[`<span>${esc(p.item ? 'Solicitação de acesso' : p.servico?.nome || 'Solicitação')}${meu ? '' : ` de ${esc(p.para.nome)}`}</span>`, `<span class="n-cod">${esc(p.protocolo)}</span>`] }); document.title = `${p.titulo}, SOMA`; };
  const p = await desenharDecisao($('#ped-um'), protocolo, () => { if (typeof lerCaixa === 'function') lerCaixa(); }, { pagina:true, aoLer:cab, aviso:novo ? 'Solicitação enviada.' : '' });
  if (!p && ped.semNovo === false){ const r = await PEDIDO.chamar('pedidos_meus', {}); if (r.falta){ ped.semNovo = true; return pedUmAntigo(protocolo); } }
}
async function pedUmAntigo(protocolo){
  const { data } = await sb.from('portal_solicitacoes').select('*').eq('registro', state.perfil.registro).then(x => x, () => ({})), p = (data || []).find(x => x.protocolo === protocolo || String(x.id) === protocolo), el = $('#ped-um'); if (!el) return;
  if (!p){ el.innerHTML = UI.vazio({ titulo:'Solicitação não encontrada.', acaoHtml:'<a class="btn ghost" href="#/pedidos/meus">Minhas solicitações</a>' }); return; }
  const [m, t] = PED_ANTIGO[p.status] || ['aberto', p.status];
  $('#ped-cab').innerHTML = UI.cab({ voltar:['Minhas solicitações', '#/pedidos/meus'], titulo:p.titulo, meta:[UI.estado(m, t), `<span class="n-cod">${esc(p.protocolo || '')}</span>`] });
  el.innerHTML = `${p.resposta ? UI.secao({ titulo:'Resposta', corpoHtml:`<blockquote class="n-miolo dec-fala">${esc(p.resposta)}</blockquote><p class="n-ajuda">${esc(p.respondido_por || 'Depto. de Pessoal')}${p.respondido_em ? ', ' + esc(UI.quando(p.respondido_em)) : ''}</p>` }) : ''}
    ${UI.secao({ titulo:'Dados da solicitação', corpoHtml:UI.pares([...PEDIDO.dados({ dados:p.dados }), p.dados?.motivo ? ['Motivo', esc(p.dados.motivo)] : null, ['Enviada', esc(UI.quando(p.criado_em))]]) + (['aberta', 'em_analise'].includes(p.status) ? '<div class="n-acoes dec-links"><button type="button" class="btn perigo" id="ped-cancela">Cancelar solicitação</button></div>' : '') })}`;
  const b = $('#ped-cancela'); if (b) b.onclick = async () => { if (!await NRO.perguntar({ titulo:'Cancelar a solicitação?', texto:'', botao:'Cancelar solicitação', cancelar:'Voltar', perigo:true })) return;
    const r = await PEDIDO.chamar('portal_cancelar_solicitacao', { p_id:p.id }); if (!r.ok) return toast(PEDIDO.motivo(r.data, r.error, 'A solicitação não foi cancelada'), true); toast('Solicitação cancelada.'); pedUmAntigo(protocolo); };
}

/* ---------- atendimento ----------
   Quatro recortes, cada um uma pergunta: o que eu decido, o que falta
   liberar, o que está com outra pessoa e o que já acabou. Aprovado não é
   concedido: o que falta liberar tem a sua própria conta. */
const PED_FILA = { decidir:'Para decidir', conceder:'Para liberar', outros:'Com outras pessoas', encerrados:'Encerradas' };
async function pedAtendimento(qual){
  const pedido = PED_FILA[qual] ? qual : null;
  $('#main').innerHTML = UI.cab({ titulo:'Atendimento' }) + `<div id="ped-fila">${UI.esqueleto(6)}</div>`;
  const r = await PEDIDO.chamar('pedidos_atendimento', { p:{ estado:'todos', limite:300 } }); if (!/^#\/pedidos\/atendimento/.test(location.hash)) return;
  if (!r.ok){ $('#ped-fila').innerHTML = r.falta ? UI.vazio({ titulo:'Atendimento indisponível até a atualização do banco.', acaoHtml:'<a class="btn ghost" href="#/atividades">Abrir Atividades</a>' })
      : r.data?.status === 'sem_permissao' ? UI.vazio({ titulo:'Nenhuma solicitação para atender.' }) : UI.nota('erro', `${esc(PEDIDO.motivo(r.data, r.error, 'Não foi possível carregar a fila'))} <button type="button" class="ir" onclick="render(route())">Tentar de novo</button>`); return; }
  pedFilaLer(r.data); const c = ped.fila.conta;
  ped.fila.qual = pedido || (c.decidir ? 'decidir' : c.conceder ? 'conceder' : c.outros ? 'outros' : 'decidir'); pedFilaDesenhar();
}
const pedOnde = p => !PEDIDO.andando(p) ? 'encerrados' : p.estado === 'em_aprovacao' && PEDIDO.comigo(p) ? 'decidir' : p.estado === 'concedendo' && p.posso?.conceder ? 'conceder' : 'outros';
function pedFilaLer(d){ const l = d.pedidos || [], conta = d.contagem || {}; l.forEach(p => { p.onde = pedOnde(p); }); ped.fila = { ...ped.fila, linhas:l, conta, vejo:d.vejo_todos }; contar({ atender:(conta.decidir || 0) + (conta.conceder || 0) }); }
function pedFilaDesenhar(){
  const F = ped.fila, c = F.conta, atrasa = k => F.linhas.filter(p => p.onde === k && p.atrasado).length, el = $('#ped-fila'); if (!el) return;
  const frase = [c.decidir ? `${c.decidir} para decidir` : '', c.conceder ? `${c.conceder} para liberar` : ''].filter(Boolean).join(' e ');
  const g = $('#main .n-cab'); if (g) g.outerHTML = UI.cab({ titulo:'Atendimento', guia:frase ? frase + '.' : '' });
  const num = (k, sub) => { const n = c[k] ?? 0, a = atrasa(k); return `<a class="n-metrica" href="#/pedidos/atendimento/${k}"${F.qual === k ? ' aria-current="true"' : ''}><b>${n}</b><span>${PED_FILA[k]}</span><small class="${a ? 'ped-atraso' : ''}">${a ? `${a} fora do prazo` : sub}</small></a>`; };
  el.innerHTML = `<nav class="n-metricas ped-num" aria-label="Recortes da fila">${num('decidir', 'Todos no prazo')}${num('conceder', 'Aprovadas')}${num('outros', 'Em andamento')}${num('encerrados', '')}</nav><div id="ped-tab"></div>`;
  pedTabela();
}
function pedTabela(){
  const F = ped.fila, k = F.qual, linhas = F.linhas.filter(p => p.onde === k), servicos = [...new Map(F.linhas.map(p => [p.servico.chave, p.servico.nome])).entries()], eu = state.perfil.registro;
  const nivelN = p => (p.item?.niveis || []).findIndex(n => n.chave === p.nivel) + 1;
  $('#ped-tab').innerHTML = UI.tabela({ id:'ped-fila-' + k, rotulo:PED_FILA[k], linhas, chave:p => p.id, nomeDe:p => `${p.para.nome}, ${p.titulo}`, conta:['solicitação', 'solicitações'], sempreBarra:F.linhas.length > 0,
    busca:{ exemplo:'Pessoa, sistema ou protocolo', texto:p => [p.para.nome, p.de?.nome, p.titulo, p.protocolo, p.motivo].join(' ') },
    filtros:[{ chave:'servico', nome:'Tipo', opcoes:servicos, valor:p => p.servico.chave }, ...(k === 'encerrados' ? [] : [{ chave:'quem', nome:'Atendente', opcoes:[['eu', 'Eu'], ['ninguem', 'Ninguém'], ['outro', 'Outra pessoa']], valor:p => !p.atendente ? 'ninguem' : p.atendente.registro === eu ? 'eu' : 'outro' }])],
    abrir:p => pedAbrir(p.id), marcar:k === 'decidir' && linhas.some(p => p.lote) ? { pode:p => p.lote, acoes:[{ texto:'Aprovar os marcados', classe:'confirma', fazer:pedLote }] } : null,
    colunas:[
      { chave:'quem', nome:'Solicitante', cel:'nome', largura:'24%', valor:p => p.para.nome, html:p => UI.pessoa(p.para) },
      { chave:'oque', nome:'Solicitação', cel:'sub', valor:p => p.titulo, html:p => `<span class="ped-oque"><b>${esc(p.titulo)}</b>${p.item && DEC_SENSIVEL[p.item.sensibilidade] ? `<span class="n-tag">${DEC_SENSIVEL[p.item.sensibilidade]}</span>` : ''}${(p.alertas || []).length ? `<span class="ped-alerta" data-dica="${esc(p.alertas.join(' '))}">${UI.ic('alerta', 'p')}<span class="sr">${esc(p.alertas.join(' '))}</span></span>` : ''}</span><small>${esc(p.motivo || '')}</small>` },
      { chave:'nivel', nome:'Nível', cel:'sub', valor:p => nivelN(p) || '', html:p => p.item && nivelN(p) ? UI.medida(nivelN(p), p.item.niveis.length, p.nivel_nome) : '' },
      ...(k === 'outros' ? [{ chave:'com', nome:'Responsável', cel:'sub', valor:p => PEDIDO.nomes(p.com), html:p => p.com?.length === 1 ? UI.pessoa(p.com[0], false, 'p') : esc(PEDIDO.nomes(p.com)) }] : k === 'encerrados' ? [{ chave:'como', nome:'Resultado', cel:'fim', valor:p => p.estado, html:p => PEDIDO.estado(p) }] : []),
      k === 'encerrados' ? { chave:'fim', nome:'Encerrada', cel:'sub', valor:p => p.concluida_em, html:p => esc(UI.quando(p.concluida_em)) } : { chave:'prazo', nome:'Prazo', cel:'fim', valor:p => p.vence_em || '9', html:p => p.vence_em ? `<span class="${p.atrasado ? 'cx-atraso' : ''}">${esc(maiuscula(UI.prazo(p.vence_em)))}</span>` : 'Aguarda resposta' },
      { chave:'desde', nome:'Enviada', cel:'nao', valor:p => p.criado_em, html:p => `<span class="dim">${esc(UI.quando(p.criado_em))}</span>` }],
    ordem:k === 'encerrados' ? ['fim', -1] : ['prazo', 1],
    vazio:{ decidir:{ titulo:'Nenhuma solicitação para decidir.' }, conceder:{ titulo:'Nenhum acesso para liberar.' }, outros:{ titulo:'Nenhuma solicitação com outras pessoas.' }, encerrados:{ titulo:'Nenhuma solicitação encerrada.' } }[k] });
}
async function pedFilaReler(){ const r = await PEDIDO.chamar('pedidos_atendimento', { p:{ estado:'todos', limite:300 } }); if (!r.ok || !$('#ped-fila')) return; pedFilaLer(r.data); pedFilaDesenhar(); }
/* a folha; decidido um, o próximo da mesma fila fica a um toque */
function pedAbrir(id){
  const visiveis = NRO.tabela('ped-fila-' + ped.fila.qual)?.visiveis() || [], ix = visiveis.findIndex(p => p.id === id), p = visiveis[ix]; if (!p) return;
  let folha; const prox = visiveis.slice(ix + 1).concat(visiveis.slice(0, ix)).find(x => ['decidir', 'conceder'].includes(x.onde));
  folha = abrirDecisao(p.protocolo, () => { pedFilaReler(); if (typeof lerCaixa === 'function') lerCaixa(); }, prox && ['decidir', 'conceder'].includes(p.onde) ? { proximo:() => { folha.close(); pedAbrir(prox.id); } } : {});
}
async function pedLote(linhas, bt){
  const n = linhas.length, ok = await NRO.perguntar({ titulo:n === 1 ? 'Aprovar a solicitação?' : `Aprovar ${n} solicitações?`, textoHtml:`</p><ul class="ped-lote">${linhas.map(p => `<li>${UI.retrato(p.para, 'p')}<span>${esc(p.para.nome)}: ${esc(p.titulo)}${p.nivel_nome ? `, ${esc(p.nivel_nome)}` : ''}${p.dias ? ` por ${esc(PEDIDO.dias(p.dias))}` : ''}</span></li>`).join('')}</ul><p>`, botao:n === 1 ? 'Aprovar' : `Aprovar ${n}`, confirma:true }); if (!ok) return;
  await NRO.ocupado(bt, async () => { const r = await PEDIDO.chamar('pedidos_decidir', { p:{ ids:linhas.map(p => p.id) } }); if (!r.ok) return toast(PEDIDO.motivo(r.data, r.error, 'Nenhuma solicitação foi aprovada'), true);
    const foi = r.data.aprovados, fora = (r.data.resultados || []).filter(x => x.status !== 'ok'); toast(`${foi === 1 ? '1 solicitação aprovada' : `${foi} solicitações aprovadas`}.${fora.length ? ` Decisão individual: ${fora.map(x => x.protocolo).join(', ')}.` : ''}`, !foi); });
  await pedFilaReler(); if (typeof lerCaixa === 'function') lerCaixa();
}

/* ---------- fluxos ---------- */
const PED_PAPEL = { admin:'Administração', pessoal:'Depto. de Pessoal', lideranca:'Liderança', selecao:'Comitê de Seleção' };
const pedQuemE = q => q?.tipo === 'gestor' ? 'Gestor do solicitante' : q?.tipo === 'dono' ? 'Responsável pelo sistema' : q?.tipo === 'papel' ? PED_PAPEL[q.valor] || q.valor : q?.tipo === 'grupo' ? (state.grupos || []).find(g => String(g.id) === String(q.valor))?.nome || 'Um grupo' : q?.tipo === 'pessoa' ? nomeDe(+q.valor) : 'Escolha quem decide';
const PED_SENS = { aberto:'aberto', interno:'interno', restrito:'restrito', critico:'crítico' };
const pedQuando = s => !s || !Object.keys(s).length ? '' : [s.sensibilidade?.length ? `sistema ${s.sensibilidade.map(x => PED_SENS[x] || x).join(' ou ')}` : '', s.nivel?.length ? `nível ${s.nivel.join(' ou ')}` : '', s.dias_acima ? `mais de ${PEDIDO.dias(s.dias_acima)}` : ''].filter(Boolean).join(', e ');
const pedTextoEtapa = e => `${pedQuemE(e.quem)}${e.regra === 'todos' ? ', todos' : ''}, em até ${PEDIDO.sla(e.sla_horas)}${pedQuando(e.se) ? `. Só em ${pedQuando(e.se)}` : ''}`;
const pedDesenhoFluxo = (f, op) => UI.caminho([...(f.etapas || []).map(e => ({ nome:e.nome || 'Sem nome', texto:pedTextoEtapa(e) }))], `Etapas de ${f.nome || 'fluxo'}`, op);
async function pedFluxos(id){
  $('#main').innerHTML = UI.cab({ titulo:'Fluxos de aprovação' }) + `<div id="ped-fl">${UI.esqueleto(4)}</div>`;
  const r = await PEDIDO.chamar('fluxos_lista', {}), el = $('#ped-fl'); if (!el) return;
  if (!r.ok){ el.innerHTML = r.falta ? UI.vazio({ titulo:'Fluxos indisponíveis até a atualização do banco.' }) : UI.nota('erro', `${esc(PEDIDO.motivo(r.data, r.error, 'Não foi possível carregar os fluxos'))} <button type="button" class="ir" onclick="render(route())">Tentar de novo</button>`); return; }
  ped.fluxos = r.data.fluxos || []; ped.podeFluxo = !!r.data.pode_editar;
  if (id && ped.podeFluxo){ const f = id === 'novo' ? { id:null, nome:'', descricao:'', etapas:[{ chave:'gestor', nome:'Gestor', quem:{ tipo:'gestor' }, regra:'um', sla_horas:48 }], versao:0, ativo:true } : ped.fluxos.find(x => x.id === id || x.chave === id); if (f) return pedFluxo(structuredClone(f)); }
  if (ped.podeFluxo) $('#main .n-cab').outerHTML = UI.cab({ titulo:'Fluxos de aprovação', acoes:['<a class="btn ghost" href="#/pedidos/fluxos/novo">Novo fluxo</a>'] });
  const onde = f => [f.sistemas ? (f.sistemas === 1 ? 'um sistema' : `${f.sistemas} sistemas`) : '', f.servicos ? (f.servicos === 1 ? 'um serviço' : `${f.servicos} serviços`) : ''].filter(Boolean).join(' e ');
  el.innerHTML = `<section class="luz ped-sim" id="ped-sim">${UI.esqueleto(1)}</section>
    <section class="n-superficie"><div class="n-sup-topo"><h2>Fluxos</h2></div><ul class="ped-fluxos">${ped.fluxos.map(f => `<li class="${f.ativo ? '' : 'ped-desligado'}" id="fluxo-${esc(f.id)}"><div><h3>${esc(f.nome)}</h3>${ped.podeFluxo ? `<a class="btn mini ghost" href="#/pedidos/fluxos/${esc(f.id)}" aria-label="Mudar o fluxo ${esc(f.nome)}">Mudar</a>` : ''}<p>${esc(f.descricao || '')}</p></div>${pedDesenhoFluxo(f)}
      <p class="n-ajuda">${esc([f.ativo ? (onde(f) ? `Em uso em ${onde(f)}` : 'Sem uso') : 'Desligado', f.em_andamento ? `${f.em_andamento} em andamento` : ''].filter(Boolean).join(', '))}</p></li>`).join('')}</ul></section>`;
  if (id) (document.getElementById('fluxo-' + id) || document.getElementById('fluxo-' + ped.fluxos.find(x => x.chave === id)?.id))?.scrollIntoView({ block:'center' });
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
  el.innerHTML = `<h2>Simulação</h2><p class="ped-frase">Se ${sel('para', 'Solicitante', gente.map(m => [m.registro, m.nome]), S.para)} solicitar ${sel('item', 'Sistema', itens.map(x => [x.id, x.nome]), S.item)}${(i.niveis || []).length > 1 ? ` para ${sel('nivel', 'Nível', i.niveis.map(n => [n.chave, n.nome.toLowerCase()]), S.nivel)}` : ''} por ${sel('dias', 'Prazo', [...new Set([7, 30, 90, 180, 365, S.dias])].filter(n => !i.prazo_maximo_dias || n <= i.prazo_maximo_dias).sort((a, b) => a - b).map(n => [n, PEDIDO.dias(n)]), S.dias)}, a solicitação passa por:</p><div id="ped-sim-res" aria-live="polite"></div>`;
  pedSimular(i);
}
function pedSimMuda(k, v){ const S = ped.sim; S[k] = k === 'para' || k === 'dias' ? +v : v; if (k === 'item'){ S.nivel = null; S.dias = null; return pedSimMontar().then(() => document.querySelector('#ped-sim select[aria-label="Sistema"]')?.focus()); } pedSimular(ped.simItens.find(x => x.id === S.item)); }
async function pedSimular(i){
  const S = ped.sim, vez = S.vez = (S.vez || 0) + 1, r = await PEDIDO.chamar('pedido_previa', { p:{ servico:'acesso', item_id:S.item, nivel:S.nivel, dias:S.dias, para_registro:S.para } }), el = $('#ped-sim-res'); if (!el || vez !== S.vez) return;
  if (!r.ok){ el.innerHTML = `<p>${esc(PEDIDO.motivo(r.data, r.error, 'Não foi possível simular'))}</p>`; return; }
  const v = r.data, quem = state.membros.find(m => m.registro === S.para);
  el.innerHTML = v.automatico ? '<p class="ped-sim-na">Liberação automática.</p>' : UI.caminho(pedEtapasPrevia(v, quem, i).map(e => ({ ...e, situacao:'' })).slice(1), 'Etapas') + ((v.avisos || []).length ? `<ul class="dec-fatos">${v.avisos.map(a => `<li>${UI.ic('info', 'p')}<span>${esc(a)}</span></li>`).join('')}</ul>` : '');
}

/* um fluxo, aberto para mudar */
function pedFluxo(f){
  ped.fluxo = f; const novo = !f.id;
  $('#main').innerHTML = UI.cab({ voltar:['Fluxos', '#/pedidos/fluxos'], titulo:novo ? 'Novo fluxo' : f.nome, guia:f.em_andamento ? `${f.em_andamento} em andamento.` : '', info:novo ? '' : 'A alteração vale para as próximas solicitações. As já enviadas seguem o fluxo anterior.' }) + `<div class="n-objeto"><div class="dec-col">
      <section class="n-superficie">${UI.campo({ id:'fl-nome', rotulo:'Nome', valor:f.nome })}${UI.campo({ id:'fl-desc', rotulo:'Quando usar', valor:f.descricao || '', opcional:true })}</section>
      <section class="n-superficie" id="fl-etapas"></section>
      <section class="n-superficie"><div class="n-ajuste ped-aj"><div><h3 id="fl-duas-t">Segunda confirmação em sistema crítico ${UI.info('Acrescenta uma etapa da Administração, só para sistemas críticos.')}</h3></div><input type="checkbox" class="n-chave" id="fl-duas" aria-labelledby="fl-duas-t" onchange="pedFlDuas(this.checked)"></div>
        ${novo ? '' : `<div class="n-ajuste ped-aj"><div><h3 id="fl-ativo-t">Em uso ${UI.info('Desligado, não vale para novas solicitações.')}</h3></div><input type="checkbox" class="n-chave" id="fl-ativo" aria-labelledby="fl-ativo-t"${f.ativo ? ' checked' : ''} onchange="ped.fluxo.ativo=this.checked"></div>`}</section></div>
    <aside class="n-lateral"><section class="n-superficie"><div class="n-sup-topo"><h2>Prévia</h2></div><div id="fl-previa"></div><div class="n-acoes dec-links"><button type="button" class="btn solid" id="fl-salvar" onclick="pedFlSalvar()">${novo ? 'Criar fluxo' : 'Salvar'}</button><a class="btn" href="#/pedidos/fluxos">Cancelar</a></div></section></aside></div>`;
  pedFlEtapas();
}
const pedFlSegunda = e => e.se?.sensibilidade?.length === 1 && e.se.sensibilidade[0] === 'critico' && !e.se.nivel && !e.se.dias_acima;
function pedFlEtapas(foco){
  const E = ped.fluxo.etapas, el = $('#fl-etapas'); if (!el) return;
  const QUEM = [['gestor', 'Gestor do solicitante'], ['dono', 'Responsável pelo sistema'], ['papel:pessoal', 'Depto. de Pessoal'], ['papel:admin', 'Administração'], ['papel:lideranca', 'Liderança'], ['papel:selecao', 'Comitê de Seleção'], ['grupo', 'Grupo'], ['pessoa', 'Pessoa']], v = q => q.tipo === 'papel' ? 'papel:' + q.valor : q.tipo;
  const SE = [['', 'Sempre'], ['critico', 'Sistema crítico'], ['restrito,critico', 'Sistema restrito ou crítico'], ['dias:90', 'Acima de 90 dias'], ['dias:180', 'Acima de 6 meses']], seV = s => s?.sensibilidade?.length ? s.sensibilidade.join(',') : s?.dias_acima ? 'dias:' + s.dias_acima : '';
  const sel = (n, k, rot, op, val) => { const id = `fl-${k}-${n}`; return UI.campo({ id, rotulo:rot, valor:val, opcoes:op.some(o => String(o[0]) === String(val)) ? op : [...op, [val, 'Outra combinação']] }).replace('<select', `<select onchange="pedFlMuda(${n},'${k}',this.value)"`); };
  el.innerHTML = `<div class="n-sup-topo"><h2>Etapas</h2><span class="n-ajuda">${E.length} de 6</span></div><ol class="fl-lista">${E.map((e, n) => `<li class="n-miolo"><div class="fl-topo"><b>${n + 1}. ${esc(e.nome || 'Sem nome')}</b><span>
        <button type="button" class="n-bic p" ${n ? '' : 'disabled'} aria-label="Subir a etapa ${n + 1}" onclick="pedFlMove(${n},-1)">${UI.ic('seta-cima')}</button><button type="button" class="n-bic p" ${n < E.length - 1 ? '' : 'disabled'} aria-label="Descer a etapa ${n + 1}" onclick="pedFlMove(${n},1)">${UI.ic('seta-baixo')}</button><button type="button" class="n-bic p" ${E.length > 1 ? '' : 'disabled'} aria-label="Excluir a etapa ${n + 1}" onclick="pedFlTira(${n})">${UI.ic('fechar')}</button></span></div>
      <div class="dupla">${sel(n, 'quem', 'Quem decide', QUEM, v(e.quem))}${e.quem.tipo === 'grupo' ? sel(n, 'valor', 'Grupo', [['', 'Escolha'], ...(state.grupos || []).map(g => [g.id, g.nome])], e.quem.valor || '') : e.quem.tipo === 'pessoa' ? sel(n, 'valor', 'Pessoa', [['', 'Escolha'], ...state.membros.filter(m => m.status === 'Ativo').map(m => [m.registro, m.nome])], e.quem.valor || '') : ''}
        ${UI.campo({ id:`fl-nome-${n}`, rotulo:'Nome da etapa', valor:e.nome }).replace('<input', `<input oninput="pedFlMuda(${n},'nome',this.value)"`)}${sel(n, 'sla_horas', 'Prazo', [[24, '1 dia útil'], [48, '2 dias úteis'], [72, '3 dias úteis'], [120, '5 dias úteis'], [240, '10 dias úteis']], e.sla_horas)}
        ${sel(n, 'se', 'Condição', SE, seV(e.se))}${['grupo', 'papel'].includes(e.quem.tipo) ? sel(n, 'regra', 'Decisão', [['um', 'De uma pessoa'], ['todos', 'De todos']], e.regra || 'um') : ''}</div></li>`).join('')}</ol>
    ${E.length < 6 ? '<button type="button" class="btn ghost" onclick="pedFlMais()">Nova etapa</button>' : ''}`;
  $('#fl-duas').checked = E.some(pedFlSegunda); pedFlPrevia(); if (foco != null) document.getElementById(`fl-quem-${foco}`)?.focus();
}
function pedFlPrevia(){ const el = $('#fl-previa'); if (el) el.innerHTML = pedDesenhoFluxo(ped.fluxo, { dePe:true }); }
const PED_NOME_ETAPA = { gestor:'Gestor', dono:'Responsável pelo sistema', 'papel:pessoal':'Depto. de Pessoal', 'papel:admin':'Administração', 'papel:lideranca':'Liderança', 'papel:selecao':'Comitê de Seleção' };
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
  if (f.nome.length < 3) return UI.erroNoCampo('fl-nome', 'Informe o nome.');
  for (const [n, e] of f.etapas.entries()){ if (!e.nome?.trim()) return UI.erroNoCampo(`fl-nome-${n}`, 'Informe o nome da etapa.'); if (['grupo', 'pessoa'].includes(e.quem.tipo) && !e.quem.valor) return UI.erroNoCampo(`fl-valor-${n}`, 'Escolha quem decide.'); }
  if (!f.etapas.length) return toast('Inclua ao menos uma etapa.', true);
  await NRO.ocupado($('#fl-salvar'), async () => { const r = await PEDIDO.chamar('fluxo_salvar', { p:{ id:f.id, nome:f.nome, descricao:f.descricao || null, ativo:f.ativo, etapas:f.etapas.map(({ chave, nome, quem, regra, sla_horas, se }) => ({ chave, nome:nome.trim(), quem, regra:regra || 'um', sla_horas, ...(se ? { se } : {}) })) } });
    if (!r.ok) return toast(r.data?.status === 'em_uso' ? 'Fluxo em uso. Troque o fluxo dos sistemas antes de desligar.' : PEDIDO.motivo(r.data, r.error, 'O fluxo não foi salvo'), true); toast(f.id ? 'Fluxo salvo.' : 'Fluxo criado. Associe-o na página de cada sistema.'); location.hash = '#/pedidos/fluxos'; });
}

registrarBusca({ fonte:'pedidos', rotulo:'Pedir', buscar:t => (ped.servicos || PED_RESERVA).filter(s => norm(s.nome + ' ' + s.resumo).includes(norm(t))).slice(0, 4).map(s => ({ ic:'pedidos', titulo:s.nome, sub:s.resumo, href:pedLugar(s) })) });
