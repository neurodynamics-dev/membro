/* ============================================================
   MÓDULO · CAIXA (3.0.0)
   O lugar único do que espera a pessoa. Carregado sob demanda em #/caixa.

     #/caixa              decidir: outra pessoa depende da resposta
     #/caixa/fazer        o que é da própria pessoa: liberar, responder, tarefa
     #/caixa/avisos       notificações. Não contam no número
     #/caixa/resolvidos   o que ela já decidiu
     #/caixa/<id>         abre a seção certa com aquele item à mostra
     #/caixa/email/<id>   o rascunho de e-mail do assistente, para revisar e enviar
     ?tipo=evento,pedido  em decidir e em fazer, mostra só esses tipos

   No computador, a lista fica à esquerda e o detalhe à direita: escolher uma
   linha mostra o que pesa na decisão sem sair daqui. Em tela estreita a linha
   é um link para a tela do assunto.

   Os dados vêm de nucleo/caixa.js (lerCaixa) e de nucleo/avisos.js. Decidir
   um pedido é sempre a peça de nucleo/decidir.js. Aprovar vários de baixo
   risco de uma vez é pedidos_decidir, que só aprova.
   ============================================================ */
const CX_SECOES = { decidir:['Para decidir', '#/caixa'], fazer:['Para fazer', '#/caixa/fazer'], avisos:['Avisos', '#/caixa/avisos'], resolvidos:['Encerradas', '#/caixa/resolvidos'] };
const CX_LARGA = window.matchMedia('(min-width:1081px)');
/* sel: o item escolhido em cada seção. lote: null, ou os ids marcados. vez: descarta resposta que chegou tarde */
const cxM = { sec:'decidir', sel:{}, tipos:null, lote:null, lidos:{}, prox:null, resolvidos:null, filtro:'todos', vez:0 };

/* só onde a consequência não se vê no título nem no prazo */
const CX_DEPOIS = {
  retirada:'Acesso já revogado no SOMA. Retire a pessoa do sistema de origem e confirme.',
  sistema_sem_dono:'Sem responsável, as solicitações deste sistema vão para a Administração.',
  termo:'Etapas: baixar, assinar no gov.br e enviar.' };

const cxTudo = () => (state.caixa || []).filter(i => caixaDecide(i) === (cxM.sec === 'decidir'));
const cxLista = () => cxM.sec === 'resolvidos' ? cxM.resolvidos || [] : cxM.tipos ? cxTudo().filter(i => cxM.tipos.includes(i.tipo)) : cxTudo();
/* lê a Caixa por conta própria, sem o ouvinte redesenhar por cima */
async function cxLer(){ cxM.lendo = true; try { return await lerCaixa(); } finally { cxM.lendo = false; } }
const cxAtual = () => { const l = cxLista(); return l.find(i => i.id === cxM.sel[cxM.sec]) || l[0] || null; };
/* o banco manda o protocolo na ação; no que já foi resolvido, ele está no endereço */
const cxProtocolo = i => i?.acao?.protocolo || (/^#\/pedidos\/([^/?]+)$/.exec(i?.href || '') || [])[1] || null;
const cxTemPedido = i => !!i && ['pedido', 'concessao', 'responder'].includes(i.tipo) && !!cxProtocolo(i);
const cxDeLote = i => !!i?.acao?.lote && i.acao.tipo === 'decidir';

/* ============================================================
   A TELA
   ============================================================ */
async function pageCaixa(sub, sub2){
  if (sub === 'email') return cxEmail(sub2);
  const id = sub && !CX_SECOES[sub] ? sub : null;
  cxM.lote = null; cxM.sec = id ? cxM.sec : sub || 'decidir';
  const pede = new URLSearchParams(location.hash.split('?')[1] || '').get('tipo');
  cxM.tipos = pede && !id ? pede.split(',').filter(t => CAIXA_NOME[t]) : null; if (!cxM.tipos?.length) cxM.tipos = null;
  /* um tipo só mora numa seção: quem errou o endereço cai na certa */
  if (cxM.tipos && ['decidir', 'fazer'].includes(cxM.sec)){
    const certa = cxM.tipos.every(t => caixaDecide({ tipo:t })) ? 'decidir' : cxM.tipos.some(t => caixaDecide({ tipo:t })) ? cxM.sec : 'fazer';
    if (certa !== cxM.sec){ cxM.sec = certa; history.replaceState(null, '', `${location.pathname}${location.search}${CX_SECOES[certa][1]}?tipo=${cxM.tipos.join(',')}`); marcarMenu(); }
  }
  if (id){
    const i = (state.caixa?.length ? state.caixa : await cxLer()).find(x => x.id === id);
    if (i && !CX_LARGA.matches) return location.replace(i.href);
    cxM.sec = i ? (caixaDecide(i) ? 'decidir' : 'fazer') : 'decidir';
    if (i) cxM.sel[cxM.sec] = id;
    history.replaceState(null, '', location.pathname + location.search + CX_SECOES[cxM.sec][1]); marcarMenu();
  }
  $('#main').innerHTML = `<div id="cx" data-sec="${cxM.sec}"></div>`;
  if (cxM.sec === 'avisos'){ cxAvisos(); return carregarNotificacoes(); }
  if (cxM.sec === 'resolvidos'){ cxDesenhar(!cxM.resolvidos); return cxLerResolvidos(); }
  /* o que já se sabe aparece na hora; a leitura nova só redesenha se mudou */
  const tinha = state.caixaDe === state.perfil?.registro ? JSON.stringify(state.caixa) : null;
  cxDesenhar(tinha == null);
  await cxLer();
  if ($('#cx') && ['decidir', 'fazer'].includes(cxM.sec) && (JSON.stringify(state.caixa) !== tinha || state.caixaErro)) cxDesenhar();
}
/* as seções (Decidir, Fazer, Avisos, Resolvidos) são da casca: no menu, ou em #lugar quando ele está recolhido */
const cxTopo = guia => UI.cab({ titulo:'Caixa', guia });
/* uma frase com o que importa agora */
function cxFrase(l){
  const at = l.filter(i => i.atrasado).length;
  if (cxM.sec === 'resolvidos' || !l.length) return '';
  return `${l.length} ${cxM.sec === 'decidir' ? 'para decidir' : 'para fazer'}${at ? `, ${at} fora do prazo` : ''}.`;
}

function cxDesenhar(carregando, manter){
  const cx = $('#cx'); if (!cx) return;
  const l = cxLista(), a = cxAtual(), erro = cxM.sec === 'resolvidos' ? cxM.resolvidosErro : state.caixaErro;
  cx.dataset.sec = cxM.sec;
  const nota = erro ? UI.nota('erro', `<b>Caixa incompleta.</b> O servidor não respondeu. <div class="n-acoes"><button type="button" class="btn ghost mini" onclick="cxDeNovo(this)">Tentar de novo</button></div>`) : '';
  if (carregando){ cx.innerHTML = cxTopo('') + `<div class="n-duas" aria-busy="true"><div class="n-duas-lista">${UI.esqueleto(6)}</div><div class="n-duas-detalhe">${UI.esqueleto(3)}</div></div>`; return; }
  const lado = manter && $('#cx-lado');
  if (!l.length && !lado){ cx.innerHTML = cxTopo('') + nota + (erro ? '' : cxVazio()); return; }
  const lotaveis = l.filter(cxDeLote), tudo = cxM.sec === 'resolvidos' ? [] : cxTudo(), foco = document.activeElement?.closest?.('#cx-lista [data-id]')?.dataset.id;
  const recorte = cxM.tipos ? `<div class="cx-recorte"><p>Só ${esc(cxE(cxM.tipos.map(t => caixaNome(t))))}: ${l.length} de ${tudo.length}</p><a class="btn mini" href="${CX_SECOES[cxM.sec][1]}">${UI.ic('fechar', 'p')}Limpar</a></div>` : '';
  cx.innerHTML = cxTopo(cxFrase(l)) + nota + `<div class="n-duas" id="cx-duas">
    <div class="n-duas-lista" id="cx-lista">
      <div class="n-sup-topo"><h2>${esc(CX_SECOES[cxM.sec][0])} <span class="q">${l.length}</span></h2>${cxM.sec !== 'decidir' || lotaveis.length < 2 ? ''
        : cxM.lote ? '<button type="button" onclick="cxLote(false)">Cancelar</button>' : '<button type="button" onclick="cxLote(true)">Aprovar em lote</button>'}${!cxM.lote && !cxM.tipos && tudo.length > 4 && new Set(tudo.map(i => i.tipo)).size > 1 ? `<button type="button" class="n-bic p" id="cx-filtrar" onclick="cxTipos(this)" aria-label="Filtrar por tipo" aria-haspopup="menu" data-dica="Filtrar por tipo">${UI.ic('filtrar')}</button>` : ''}</div>${recorte}
      ${l.length ? UI.lista(l.map(i => cxLinha(i, i === a && cxM.sel[cxM.sec] !== 0))) : UI.vazio({ titulo:'Nenhuma pendência.' })}
      ${cxM.sec === 'resolvidos' || cxM.lote || !l.length ? '' : `<p class="cx-teclas"><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span>${cxM.sec === 'decidir' && l.some(cxTemPedido) ? '<span><kbd>A</kbd> aprovar</span>' : ''}</p>`}
    </div>
    <div class="cx-lado" id="cx-lado" aria-live="polite"></div></div>`;
  if (lado) $('#cx-lado').replaceWith(lado); else cxDetalhe();
  if (foco) $(`#cx-lista [data-id="${CSS.escape(foco)}"]`)?.focus({ preventScroll:true });
}
const cxE = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0];
/* o mesmo recorte do endereço, escolhido daqui */
function cxTipos(bt){
  const n = {}; cxTudo().forEach(i => { n[i.tipo] = (n[i.tipo] || 0) + 1; });
  NRO.menu(bt, Object.entries(n).map(([t, q]) => ({ texto:`${maiuscula(caixaNome(t, q))} (${q})`, icone:CAIXA_ICONE[t] || 'caixa', fazer:() => { location.hash = `${CX_SECOES[cxM.sec][1]}?tipo=${t}`; } })));
}
/* a lista mudou por fora (voltou à aba, decidiu noutra tela): só ela se redesenha */
document.addEventListener('caixa', () => { if (!cxM.lendo && !cxM.lote && $('#cx-duas') && ['decidir', 'fazer'].includes(cxM.sec)) cxDesenhar(false, true); });
function cxVazio(){
  if (cxM.tipos && cxM.sec !== 'resolvidos' && cxTudo().length) return `<section class="n-superficie">${UI.vazio({ titulo:'Nenhuma pendência com este filtro.', acaoHtml:`<a class="btn solid" href="${CX_SECOES[cxM.sec][1]}">Ver todas (${cxTudo().length})</a>` })}</section>`;
  const c = state.contagens || {}, o = cxM.sec === 'decidir' ? ['fazer', c.fazer] : ['decidir', c.decidir];
  if (cxM.sec === 'resolvidos') return `<section class="n-superficie">${UI.vazio({ titulo:'Nenhuma pendência encerrada.' })}</section>`;
  const resto = o[1] ? `<a class="btn solid" href="${CX_SECOES[o[0]][1]}">${o[0] === 'fazer' ? 'Para fazer' : 'Para decidir'} (${o[1]})</a>` : '<a class="btn ghost" href="#/caixa/resolvidos">Encerradas</a>';
  return UI.feito({ titulo:cxM.sec === 'decidir' ? 'Nenhuma decisão pendente' : 'Nenhuma pendência', acaoHtml:resto });
}
/* a linha é um link de verdade: em tela estreita abre a tela, e no
   computador o clique só mostra o detalhe ao lado */
function cxLinha(i, atual){
  const icone = i.de ? UI.retrato(i.de) : UI.quadro(CAIXA_ICONE[i.tipo] || 'caixa');
  if (cxM.lote && cxM.sec === 'decidir'){
    const pode = cxDeLote(i), sim = cxM.lote.has(i.id);
    return `<label class="n-item cx-marca${pode ? ' clica' : ''}" data-id="${esc(i.id)}"><span class="cx-caixa"><input type="checkbox" ${sim ? 'checked' : ''} ${pode ? '' : 'disabled'} onchange="cxMarcar('${esc(i.id)}', this.checked)"></span>
      <span class="n-item-tx"><b>${esc(i.titulo)}</b><small>${esc(i.detalhe || '')}</small></span>${pode ? '' : '<span class="n-item-fim">decisão individual</span>'}</label>`;
  }
  const fim = i.resolvido_em ? UI.estado(/recus/i.test(i.resultado || '') ? 'recusado' : 'aprovado', i.resultado || 'Encerrada', { fraco:true })
    : i.vence_em ? `<span class="${i.atrasado ? 'cx-atraso' : ''}">${esc(UI.prazo(i.vence_em))}</span>` : '';
  return UI.item({ href:i.href, iconeHtml:icone, titulo:i.titulo, detalhe:i.resolvido_em ? [i.detalhe, UI.quando(i.resolvido_em)].filter(Boolean).join(', ') : i.detalhe,
    fimHtml:fim + UI.ic('ir', 'n-seta'), atual:atual && CX_LARGA.matches, dados:{ 'data-id':i.id, 'data-tipo':i.tipo }, classe:'cx-linha' });
}
document.addEventListener('click', e => {
  const a = e.target.closest?.('#cx-lista a.cx-linha'); if (!a) return;
  /* com o teclado (detail 0), com Ctrl e em tela estreita, o link segue o caminho dele */
  if (!CX_LARGA.matches || e.detail === 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault(); cxEscolher(a.dataset.id);
});
function cxEscolher(id, focar){
  cxM.sel[cxM.sec] = id;
  document.querySelectorAll('#cx-lista .cx-linha').forEach(a => { const e = a.dataset.id === id; e ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    if (e && focar){ a.focus({ preventScroll:true }); a.scrollIntoView({ block:'nearest' }); } });
  cxDetalhe();
}
async function cxDeNovo(bt){ await NRO.ocupado(bt, () => cxM.sec === 'resolvidos' ? cxLerResolvidos() : cxLer()); cxDesenhar(); }
async function cxLerResolvidos(){
  const r = await sb.rpc('caixa_resolvidos', { p_limite:50 }).then(x => x, e => ({ error:e || {} }));
  const falta = caixaFaltaFuncao(r.error) || (!r.error && !r.data);
  cxM.resolvidosErro = r.error && !falta ? r.error : null;
  if (!cxM.resolvidosErro) cxM.resolvidos = r.data?.itens || [];
  if (cxM.sec !== 'resolvidos' || !$('#cx')) return;
  cxDesenhar();
  if (falta) $('#cx .n-superficie')?.insertAdjacentHTML('beforebegin', UI.nota('neutra', 'Histórico indisponível até a atualização do banco.'));
}

/* ============================================================
   O DETALHE
   Um pedido é a peça de nucleo/decidir.js, desenhada aqui ao lado: ela
   mostra, decide e diz o que aconteceu. O resto da lista se resolve na
   tela dele, e o painel diz o que é e para onde ir.
   ============================================================ */
async function cxDetalhe(){
  const el = $('#cx-lado'), i = cxAtual(), vez = ++cxM.vez; if (!el || !i || !CX_LARGA.matches) return;
  if (cxM.lote) return cxDetalheLote();
  /* a peça nova se monta escondida: andar pela lista não pisca */
  const novo = document.createElement('div'); novo.className = 'n-duas-detalhe'; novo.hidden = true; el.append(novo);
  const troca = () => { if (vez !== cxM.vez) return novo.remove(); novo.hidden = false; if (el.children.length > 1) el.replaceChildren(novo); };
  if (!cxTemPedido(i)){ cxOutro(novo, i, vez); return troca(); }
  const op = {}, t = setTimeout(troca, 160);
  await desenharDecisao(novo, cxProtocolo(i), r => {
    const outros = cxLista().filter(x => x.id !== i.id && cxTemPedido(x));
    op.proximo = outros.length ? () => cxEscolher(cxM.prox, true) : null;
    cxDecidiu(i.id, r);
  }, op);
  clearTimeout(t); troca();
}
/* a lista relê e o painel fica, com o que acabou de acontecer */
async function cxDecidiu(id, r){
  const l = cxLista(), k = l.findIndex(i => i.id === id);
  cxM.prox = [...l.slice(k + 1), ...l.slice(0, Math.max(k, 0))].find(cxTemPedido)?.id || null;
  cxM.resolvidos = cxM.sec === 'resolvidos' ? cxM.resolvidos : null;
  if (caixaLendo) await caixaLendo.catch(() => {});   /* a leitura que já corria não viu a decisão */
  await cxLer();
  if (!$('#cx-lado') || !['decidir', 'fazer'].includes(cxM.sec)) return;
  if (!cxLista().some(i => i.id === id)) cxM.sel[cxM.sec] = 0;   /* 0: nenhuma linha escolhida, o painel mostra o resultado */
  cxDesenhar(false, true);
}

/* um item que se resolve na tela dele: o que é, para quando e para onde ir */
function cxOutro(el, i, vez){
  const p = i.de ? state.membros.find(m => m.registro === i.de.registro) || i.de : null;
  el.innerHTML = `<header class="cx-dt">${UI.quadro(CAIXA_ICONE[i.tipo] || 'caixa')}<div><h2>${esc(i.titulo)}</h2><p>${esc(i.detalhe || '')}</p></div></header>
    ${CX_DEPOIS[i.tipo] ? `<p class="n-miolo cx-fala">${esc(CX_DEPOIS[i.tipo])}</p>` : ''}<div id="cx-mais"></div>
    ${UI.pares([['Prazo', i.vence_em ? `<span class="${i.atrasado ? 'cx-atraso' : ''}">${esc(maiuscula(UI.prazo(i.vence_em)))}</span>` : null], [i.tipo === 'jornada' ? 'Pessoa' : 'Solicitante', p ? UI.pessoa(p, p.cargo) : null], ['Desde', i.desde ? esc(maiuscula(UI.quando(i.desde))) : null]])}
    <div class="n-acoes cx-ir"><a class="btn solid" href="${esc(i.href)}">${esc(i.verbo || 'Abrir')}</a></div>`;
  if (i.tipo === 'tarefa') cxTarefa(i, vez);
}
async function cxTarefa(i, vez){
  const cod = decodeURIComponent((/\/card\/([^/?]+)/.exec(i.href) || [])[1] || ''); if (!cod) return;
  const { data:t } = await sb.from('atividades').select('codigo,descricao').eq('codigo', cod).maybeSingle().then(r => r, () => ({}));
  const el = $('#cx-mais'); if (!t?.descricao || !el || vez !== cxM.vez) return;
  el.innerHTML = `<div class="cx-texto">${typeof md === 'function' ? md(String(t.descricao).slice(0, 1200)) : esc(t.descricao)}</div>`;
}

/* ============================================================
   O RASCUNHO DE E-MAIL (3.2.0)
   O assistente de IA de quem está no NRO_LEADERSHIP escreve; aqui a pessoa lê e
   envia. O banco recusa o envio de um conector e a versão que não é a da tela.
   A prévia é isolada (sandbox sem scripts): o HTML veio de fora do portal.
   ============================================================ */
const CX_EMAIL = { sem_permissao:'Os rascunhos de e-mail são do NRO_LEADERSHIP.', nao_encontrado:'Rascunho não encontrado.', ja_enviado:'Este e-mail já foi enviado.',
  sem_destinatarios:'Não foi possível enviar: ninguém do destino tem e-mail.', conflito:'O rascunho mudou depois que a tela abriu. Confira a versão nova.' };
const cxEmailPara = r => r.todos ? 'Equipe toda' : [...r.grupos, ...r.pessoas].map(x => x.nome).join(', ');
async function cxEmail(id){
  const topo = (titulo, o = {}) => UI.cab({ voltar:['Caixa', '#/caixa/fazer'], titulo, ...o });
  $('#main').innerHTML = topo('Rascunho de e-mail') + UI.esqueleto(5);
  const { data, error } = await sb.rpc('email_rascunhos_meus', { p_id:id }).then(x => x, e => ({ error:e || {} }));
  if (!$('#main') || !location.hash.startsWith('#/caixa/email/')) return;
  const r = data?.rascunhos?.[0];
  if (!r){
    const caiu = error && !caixaFaltaFuncao(error) && error.code !== '22P02';
    $('#main').innerHTML = topo('Rascunho de e-mail') + `<section class="n-superficie">${UI.vazio({ titulo:caiu ? 'O servidor não respondeu.' : CX_EMAIL[data?.status] || CX_EMAIL.nao_encontrado,
      acaoHtml:caiu ? '<button type="button" class="btn solid" onclick="render()">Tentar de novo</button>' : '<a class="btn solid" href="#/caixa/fazer">Ver a Caixa</a>' })}</section>`;
    return;
  }
  cxM.email = r;
  const n = r.destinatarios;
  $('#main').innerHTML = topo('Rascunho de e-mail', { info:'Para mudar o texto ou o destino, solicite ao assistente. Depois do envio, o e-mail não volta.',
      acoes:[`<button type="button" class="btn ghost" onclick="cxEmailExcluir(this)">${UI.ic('excluir')}Excluir</button>`, `<button type="button" class="btn solid" id="cx-email-enviar" onclick="cxEmailEnviar(this)" ${n ? '' : 'disabled'}>${UI.ic('enviar')}Enviar</button>`] })
    + UI.secao({ corpoHtml:UI.pares([['Assunto', esc(r.assunto)], ['Para', esc(`${cxEmailPara(r)}, ${n === 1 ? '1 pessoa' : `${n} pessoas`}`)], ['Remetente', esc(r.remetente_nome)],
      ['Atualizado', esc([UI.quando(r.atualizado_em), r.via_conector ? `via ${r.via_conector}` : ''].filter(Boolean).join(', '))]]) })
    + UI.secao({ titulo:'Prévia', info:'O nome aparece como no e-mail que você receberia.', corpoHtml:'<iframe class="cx-email" title="Prévia do e-mail" sandbox="" tabindex="0"></iframe>' });
  const nome = String(state.perfil?.nome || '').trim();
  $('.cx-email').srcdoc = String(r.html).replace(/\{\{\s*(primeiro_nome|nome)\s*\}\}/g, (_, k) => esc(k === 'nome' ? nome : nome.split(/\s+/)[0]));
}
async function cxEmailAto(fn, args, feito){
  const { data, error } = await sb.rpc(fn, args).then(x => x, e => ({ error:e || {} }));
  if (data?.status === 'ok'){ toast(feito); location.hash = '#/caixa/fazer'; return lerCaixa(); }
  toast(error ? 'O servidor não respondeu. Tente de novo.' : CX_EMAIL[data?.status] || 'Não foi possível concluir. Tente de novo.', true);
  if (['conflito', 'nao_encontrado', 'ja_enviado'].includes(data?.status)) return cxEmail(cxM.email.id);
}
async function cxEmailEnviar(bt){
  const r = cxM.email, n = r.destinatarios;
  if (!await NRO.perguntar({ titulo:'Enviar o e-mail?', texto:`"${r.assunto}" vai para ${n === 1 ? '1 pessoa' : `${n} pessoas`} (${cxEmailPara(r)}). O envio não tem volta.`, botao:'Enviar', confirma:true })) return;
  await NRO.ocupado(bt, () => cxEmailAto('email_rascunho_enviar', { p_id:r.id, p_versao:r.versao }, 'E-mail na fila de envio.'));
}
async function cxEmailExcluir(bt){
  const r = cxM.email;
  if (!await NRO.perguntar({ titulo:'Excluir o rascunho?', texto:`"${r.assunto}" sai da Caixa e não é enviado.`, botao:'Excluir', perigo:true })) return;
  await NRO.ocupado(bt, () => cxEmailAto('email_rascunho_excluir', { p_id:r.id }, 'Rascunho excluído.'));
}

/* ============================================================
   APROVAR VÁRIOS
   Só entra o que o banco aceita junto: sistema aberto ou interno, sem alerta.
   ============================================================ */
const CX_RECUSA = { um_por_vez:'exige decisão individual', ja_decidida:'já decidida por outra pessoa', proprio_pedido:'é sua, e outra pessoa decide', sem_permissao:'está com outra pessoa', nao_encontrado:'não encontrada', so_no_portal:'exige decisão no portal' };
async function cxAprovar(bt){
  const itens = cxLista().filter(i => cxM.lote?.has(i.id)), n = itens.length; if (!n) return;
  const lista = `<ul class="cx-conf">${itens.map(i => `<li>${i.de ? UI.retrato(i.de, 'p') : ''}<span>${esc(i.titulo)}<small>${esc(i.detalhe || '')}</small></span></li>`).join('')}</ul>`;
  if (!await NRO.perguntar({ titulo:n > 1 ? `Aprovar ${n} solicitações?` : 'Aprovar a solicitação?', textoHtml:lista, botao:'Aprovar', confirma:true })) return;
  await NRO.ocupado(bt?.isConnected ? bt : null, async () => {
    const r = await PEDIDO.chamar('pedidos_decidir', { p:{ ids:itens.map(i => i.acao.solicitacao_id) } });
    if (!r.ok) return toast(PEDIDO.motivo(r.data, r.error, 'A aprovação não chegou ao servidor'), true);
    const nao = (r.data.resultados || []).filter(x => x.status !== 'ok'), foi = r.data.aprovados ?? n - nao.length;
    toast([foi ? (foi === 1 ? '1 solicitação aprovada.' : `${foi} solicitações aprovadas.`) : '', ...nao.map(x => `${x.protocolo} ${CX_RECUSA[x.status] || 'não foi aprovada'}.`)].filter(Boolean).join(' '), nao.length > 0);
    cxM.lote = null; cxM.resolvidos = null; if (caixaLendo) await caixaLendo.catch(() => {}); await cxLer();
    if ($('#cx') && cxM.sec === 'decidir') cxDesenhar();
  });
}
function cxLote(liga){ cxM.lote = liga ? new Set() : null; cxM.lidos = {}; cxDesenhar(); if (liga) $('#cx-lista input:not(:disabled)')?.focus(); }
function cxMarcar(id, sim){ if (!cxM.lote) return; sim ? cxM.lote.add(id) : cxM.lote.delete(id); cxDetalheLote(); }
function cxDetalheLote(){
  const el = $('#cx-lado'); if (!el) return;
  const l = cxLista().filter(i => cxM.lote.has(i.id)), n = l.length;
  el.innerHTML = `<div class="n-duas-detalhe"><div class="n-sup-topo"><h2>Aprovação em lote <span class="q">${n || ''}</span></h2>${UI.info('Só sistemas abertos e internos, sem alerta. As demais exigem decisão individual.', 'Sobre a aprovação em lote')}</div>
    ${n ? UI.lista(l.map(i => UI.item({ iconeHtml:i.de ? UI.retrato(i.de) : UI.quadro('pedido'), titulo:i.titulo, detalheHtml:`${esc(i.detalhe || '')}<span class="cx-mot" data-mot="${esc(cxProtocolo(i))}"></span>` })))
      : UI.vazio({ titulo:'Nenhuma solicitação marcada.' })}</div>
    <div class="n-decisao cx-barra"><button type="button" class="btn" onclick="cxLote(false)">Cancelar</button><span class="dir n-acoes"><button type="button" class="btn confirma" id="cx-ok" ${n ? '' : 'disabled'} onclick="cxAprovar(this)">${n > 1 ? `Aprovar ${n}` : 'Aprovar'}</button></span></div>`;
  /* o motivo de cada um, para ninguém aprovar sem ler */
  l.forEach(async i => { const k = cxProtocolo(i), p = cxM.lidos[k] ||= (await PEDIDO.chamar('pedido_ver', { p_protocolo:k })).data?.pedido;
    const s = document.querySelector(`[data-mot="${CSS.escape(k)}"]`); if (s && p) s.textContent = [p.motivo, p.dias ? `Prazo: ${PEDIDO.dias(p.dias)}.` : ''].filter(Boolean).join(' '); });
}

/* ---------- teclado ---------- */
document.addEventListener('keydown', e => {
  if (!$('#cx-lista') || !CX_LARGA.matches || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open], .n-menu')) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable) return;
  const passo = { ArrowDown:1, j:1, ArrowUp:-1, k:-1 }[e.key], l = cxLista(), a = cxAtual(); if (!l.length) return;
  if (passo && !cxM.lote){ e.preventDefault(); return cxEscolher(cxM.sel[cxM.sec] === 0 ? cxM.prox || a.id : l[Math.max(0, Math.min(l.length - 1, l.indexOf(a) + passo))].id, true); }
  /* Enter num botão ou link faz o que ele faz; fora deles, abre o escolhido */
  if (e.key === 'Enter' && !e.target.closest?.('a,button') && !cxM.lote){ e.preventDefault(); location.hash = a.href.replace(/^#/, ''); return; }
  /* uma tecla solta não decide sozinha: A pergunta antes */
  if (e.key.toLowerCase() === 'a' && !e.shiftKey && !e.repeat){
    if (cxM.lote) return void cxAprovar($('#cx-ok'));
    const b = $('#cx-lado [data-dec="aprovar"]'); if (b && cxM.sel[cxM.sec] !== 0){ e.preventDefault(); cxTeclaAprova(a, b); }
  }
});
async function cxTeclaAprova(i, b){
  const sim = NRO.perguntar({ titulo:`Aprovar ${i.titulo}?`, texto:`${i.detalhe}.`, botao:'Aprovar', confirma:true });
  document.querySelector('dialog[open] .btn.confirma')?.focus();   /* A e Enter: quem usa o teclado não precisa andar até o botão */
  if (await sim && b.isConnected) b.click();
}
CX_LARGA.addEventListener('change', () => { if ($('#cx-duas')) cxDesenhar(); });

/* ============================================================
   AVISOS
   ============================================================ */
/* o tipo gravado pelo banco vira o assunto, e o assunto dá a cor do quadro */
const CX_AVISO = [[/^(atividade_|quadro_|projeto_)/, 'atividades'], [/^doc_/, 'documento'], [/^(agenda_|evento_)/, 'agenda'], [/^studio_/, 'studio'], [/^(pessoal_|solicitacao|pedido)/, 'pedido'], [/^treinamento/, 'treinamento'],
  [/^(acesso|sistema_|revisao)/, 'acessos'], [/^cofre/, 'cofre'], [/^(reporte_|newsletter)/, 'relatorio'], [/^patrimonio/, 'patrimonio'], [/^feedback_/, 'conversa']];
const cxIconeAviso = t => (CX_AVISO.find(([re]) => re.test(t || '')) || [, 'aviso'])[1];
function cxDiaDoAviso(iso){
  const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 864e5);
  return d <= 0 ? 'Hoje' : d === 1 ? 'Ontem' : d < 7 ? 'Nesta semana' : 'Antes';
}
function cxAvisos(){
  const cx = $('#cx'); if (!cx || cxM.sec !== 'avisos') return;
  const ns = state.notifs, novos = (ns || []).filter(n => !n.lida).length, lidos = (ns || []).length - novos, l = (ns || []).filter(n => cxM.filtro === 'todos' || !n.lida);
  const foco = document.activeElement?.closest?.('#cx-avisos')?.contains(document.activeElement);
  const linha = n => UI.item({ onclick:`irNotificacao(${+n.id}, '${esc(n.href || '')}')`, iconeHtml:UI.quadro(cxIconeAviso(n.tipo)),
    tituloHtml:`${n.lida ? '' : '<span class="cx-novo"></span><span class="sr">Novo: </span>'}${esc(String(n.titulo || '').replace(/\s—\s/g, ': '))}`, detalhe:n.corpo, classe:n.lida ? 'cx-lido' : '', dados:{ 'data-aviso':n.id }, quebra:false,
    fimHtml:`<time datetime="${esc(n.criado_em)}">${esc(UI.quando(n.criado_em))}</time><button type="button" class="n-bic p" onclick="apagarNotificacao(${+n.id}, event)" aria-label="Excluir o aviso" data-dica="Excluir">${UI.ic('fechar')}</button>` });
  const dias = ['Hoje', 'Ontem', 'Nesta semana', 'Antes'].map(d => [d, l.filter(n => cxDiaDoAviso(n.criado_em) === d)]).filter(([, x]) => x.length);
  const topo = cxTopo(!ns ? '' : novos ? `${novos} não lido${novos === 1 ? '' : 's'}.` : '');
  cx.innerHTML = topo + (state.notifsErro && !ns ? UI.nota('erro', '<b>Os avisos não carregaram.</b> O servidor não respondeu. <div class="n-acoes"><button type="button" class="btn ghost mini" onclick="NRO.ocupado(this, carregarNotificacoes)">Tentar de novo</button></div>')
    : !ns ? UI.esqueleto(5)
    : !ns.length ? `<section class="n-superficie" id="cx-avisos">${UI.vazio({ titulo:'Nenhum aviso.' })}</section>`
    : `<section class="n-superficie" id="cx-avisos" tabindex="-1"><div class="n-barra">${UI.recorte([['todos', 'Todos'], ['novos', 'Não lidos']], cxM.filtro, 'cxFiltro', 'Mostrar avisos')}
        <span class="cx-av-acoes">${novos ? '<button type="button" class="btn mini" id="cx-marcar" onclick="NRO.ocupado(this, marcarTudoLido)">Marcar tudo como lido</button>' : ''}${lidos ? '<button type="button" class="btn mini" id="cx-limpar" onclick="NRO.ocupado(this, limparLidas)">Excluir lidos</button>' : ''}${UI.info('Avisos lidos são excluídos depois de 30 dias.', 'Sobre os avisos')}</span>
        <a class="n-bic" href="#/conta/avisos" aria-label="Configurar avisos" data-dica="Configurar avisos">${UI.ic('ajustes')}</a></div>
        ${dias.length ? dias.map(([d, x]) => `<h3 class="cx-dia">${d}</h3>${UI.lista(x.map(linha))}`).join('') : UI.vazio({ titulo:'Nenhum aviso não lido.' })}</section>`);
  if (foco) $('#cx-avisos')?.focus({ preventScroll:true });
}
function cxFiltro(v){ cxM.filtro = v; cxAvisos(); document.querySelector('#cx-avisos .n-recorte [aria-pressed="true"]')?.focus(); }
