/* ============================================================
   UM PEDIDO: ver, decidir, responder e liberar
   Uma peça só para a Caixa, os quadros e a tela do pedido.

     abrirDecisao(protocolo, aoDecidir, op)
       Abre a folha lateral. Devolve o <dialog>.

     desenharDecisao(el, protocolo, aoDecidir, op)
       A mesma peça desenhada dentro de el: o painel ao lado da lista da
       Caixa (.n-duas-detalhe) ou qualquer superfície. el é da peça: ela
       reescreve o conteúdo e cuida dos cliques. Devolve uma promessa com
       o pedido lido, ou null.

   aoDecidir({ protocolo, decisao, estado, proxima }) é chamada quando algo
   muda no pedido. decisao: 'aprovar' | 'recusar' | 'pedir_info' |
   'encaminhar' | 'conceder' | 'responder' | 'comentar' | 'assumir' |
   'cobrar' | 'cancelar'. A peça já mostra o resultado e já avisa; quem
   chamou só atualiza a sua lista.

   op.proximo   função: põe o botão "Próximo pedido" depois da decisão
   op.pagina    a forma da tela inteira, com uma superfície por assunto, e
                op.aoLer(pedido) a cada leitura (só #/pedidos/<protocolo>)

   Quem pode o quê vem do banco, em pedido.posso. Sem poder nenhum, a peça
   só mostra. O protocolo pode ser também o id da solicitação.

   PEDIDO.* são as palavras de um pedido (com quem está, em que pé, as
   etapas), para as listas dizerem o mesmo que a peça diz.
   ============================================================ */
const PEDIDO = (() => {
  const eu = () => state.perfil?.registro;
  const primeiro = p => primeiroNome(p?.nome);
  /* "Ana Figueiredo", "Ana ou Gabi", "Ana, Gabi e mais 2" */
  const nomes = (l, e = 'ou') => { l = (l || []).filter(Boolean); if (!l.length) return ''; if (l.length === 1) return l[0].registro === eu() ? 'você' : l[0].nome;
    const n = l.map(p => p.registro === eu() ? 'você' : primeiro(p)); return n.length > 3 ? `${n.slice(0, 2).join(', ')} e mais ${n.length - 2}` : `${n.slice(0, -1).join(', ')} ${e} ${n.at(-1)}`; };
  const comigo = p => (p.com || []).some(x => x.registro === eu());
  const meu = p => [p.de?.registro, p.para?.registro].includes(eu());
  /* uma data no meio de uma frase: "hoje, 18:00", "terça, 10:00", "25 de março" */
  const ate = (v, semHora) => { const d = UI.data(v); if (!d) return ''; const z = x => new Date(x).setHours(0, 0, 0, 0), dif = Math.round((z(d) - z(Date.now())) / 864e5), h = semHora || UI.hora(d) === '23:59' ? '' : ', ' + UI.hora(d);
    if (dif === 0) return 'hoje' + h; if (dif === 1) return 'amanhã' + h; if (dif === -1) return 'ontem' + h; if (dif > 1 && dif < 7) return d.toLocaleDateString('pt-BR', { weekday:'long' }).replace('-feira', '') + h;
    return d.toLocaleDateString('pt-BR', { day:'numeric', month:'long', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year:'numeric' }) }); };
  const dias = n => n == null ? 'sem prazo' : n === 365 ? '1 ano' : n === 180 ? '6 meses' : n === 1 ? '1 dia' : `${n} dias`;
  const sla = h => h == null ? '' : h < 24 ? UI.horas(h) : h < 48 ? '1 dia útil' : `${Math.round(h / 24)} dias úteis`;
  const automatico = i => ['grupo', 'link'].includes(i?.provisao);
  const andando = p => ['em_aprovacao', 'aguarda_resposta', 'concedendo'].includes(p.estado);
  const desde = p => p.etapas?.find(e => ['aberta', 'aguarda_resposta'].includes(e.estado))?.aberta_em || p.criado_em;

  /* o estado em uma marca e poucas palavras, do ponto de vista de quem olha */
  const estado = p => {
    if (p.estado === 'em_aprovacao') return comigo(p) ? UI.estado('espera', 'Aguarda você') : UI.estado('andamento1', 'Com ' + (p.com?.length ? nomes(p.com) : p.etapa?.nome || 'o Pessoal'));
    if (p.estado === 'aguarda_resposta') return meu(p) ? UI.estado('espera', 'Aguarda resposta') : UI.estado('andamento1', `Aguarda ${primeiro(p.para)}`);
    if (p.estado === 'concedendo') return UI.estado(comigo(p) ? 'espera' : 'andamento3', 'Para liberar');
    if (p.estado === 'concluido') return UI.estado('aprovado', p.item ? 'Acesso concedido' : 'Atendida');
    if (p.estado === 'recusado') return UI.estado('recusado', 'Recusada');
    if (p.estado === 'expirado') return UI.estado('vencido', 'Encerrada sem resposta');
    return UI.estado('cancelado', 'Cancelada');
  };
  /* a frase que responde "quem está com isto?" */
  const agora = p => {
    const e = p.etapas?.find(x => ['aberta', 'aguarda_resposta'].includes(x.estado)), quem = nomes(p.com), prazo = p.vence_em ? (p.atrasado ? `Prazo vencido ${ate(p.vence_em)}.` : `Prazo: ${ate(p.vence_em)}.`) : '';
    const k = p.etapas ? p.etapas.indexOf(e) : -1, prox = p.etapas?.slice(k + 1).find(x => x.estado === 'espera'), depois = prox ? ` Próxima etapa: ${prox.pessoas?.length ? nomes(prox.pessoas) : prox.nome}.` : '';
    if (p.estado === 'em_aprovacao') return comigo(p) ? { titulo:'Aguarda a sua decisão', texto:`Desde ${UI.quando(desde(p))}. ${prazo}`, pessoa:p.para } : { titulo:`Com ${quem || p.etapa?.nome || 'o Depto. de Pessoal'}`, texto:`Desde ${UI.quando(desde(p))}. ${prazo}${depois}`, pessoa:p.com?.[0] };
    if (p.estado === 'aguarda_resposta') return meu(p) ? { titulo:'Aguarda a sua resposta', texto:'Prazo suspenso até a resposta.', pessoa:null } : { titulo:`Com ${p.para.nome}`, texto:'Aguarda resposta, com o prazo suspenso.', pessoa:p.para };
    if (p.estado === 'concedendo') return { titulo:comigo(p) ? 'Aprovada, para você liberar' : 'Aprovada, para liberar', texto:`${comigo(p) ? '' : `Com ${quem || 'o responsável'}. `}${prazo}`, pessoa:p.com?.[0] };
    if (p.estado === 'concluido') return p.item ? { titulo:'Acesso concedido', texto:p.concessao?.vence_em ? `Vale até ${ate(p.concessao.vence_em, true)}.` : 'Sem prazo.', feito:true } : { titulo:'Solicitação atendida', texto:`Encerrada ${UI.quando(p.concluida_em)}.`, feito:true };
    const r = p.etapas?.find(x => x.estado === 'recusada');
    if (p.estado === 'recusado') return { titulo:'Solicitação recusada', texto:r?.decidida_por ? `Por ${nomes([r.decidida_por])}, ${UI.quando(r.decidida_em)}.` : '', pessoa:r?.decidida_por };
    if (p.estado === 'expirado') return { titulo:'Encerrada sem resposta', texto:'Quatorze dias sem resposta.' };
    return { titulo:'Solicitação cancelada', texto:p.concluida_em ? `Encerrada ${UI.quando(p.concluida_em)}.` : '' };
  };
  /* as etapas para UI.caminho: o pedido, quem decide e, num acesso, a liberação */
  const etapas = p => {
    const l = [{ nome:'Solicitação', situacao:'feito', pessoa:p.de, texto:UI.quando(p.criado_em) }], morto = ['cancelado', 'expirado', 'recusado'].includes(p.estado);
    (p.etapas || []).forEach(e => { const quem = nomes(e.pessoas, e.regra === 'todos' ? 'e' : 'ou'), uma = e.pessoas?.length === 1 ? e.pessoas[0] : null;
      if (e.estado === 'aprovada') return l.push({ nome:e.nome, situacao:'feito', pessoa:e.decidida_por, texto:e.repetida ? 'Já decidida' : UI.quando(e.decidida_em) });
      if (e.estado === 'recusada') return l.push({ nome:e.nome, situacao:'parou', pessoa:e.decidida_por, texto:UI.quando(e.decidida_em) });
      if (e.estado === 'aberta') return l.push({ nome:e.nome, situacao:'agora', pessoa:uma, texto:uma ? UI.prazo(e.vence_em) : `${quem}, ${UI.prazo(e.vence_em)}` });
      if (e.estado === 'aguarda_resposta') return l.push({ nome:e.nome, situacao:'agora', pessoa:p.para, texto:'Aguarda resposta' });
      l.push({ nome:e.nome, situacao:morto && e.estado === 'pulada' ? 'parou' : 'falta', pessoa:morto ? null : uma, texto:morto ? 'Não iniciada' : uma ? `Até ${sla(e.sla_horas)}` : quem }); });
    if (p.item && !['recusado', 'cancelado', 'expirado'].includes(p.estado)) l.push(p.estado === 'concluido' ? { nome:'Liberação', situacao:'feito', pessoa:(p.eventos || []).findLast(e => e.tipo === 'concedeu')?.autor, texto:UI.quando(p.concluida_em) }
      : p.estado === 'concedendo' ? { nome:'Liberação', situacao:'agora', pessoa:p.com?.length === 1 ? p.com[0] : null, texto:p.com?.length === 1 ? UI.prazo(p.vence_em) : `${nomes(p.com)}, ${UI.prazo(p.vence_em)}` } : { nome:'Liberação', situacao:'falta', texto:automatico(p.item) ? 'Automática' : 'Pelo responsável' });
    return l;
  };
  /* o que foi preenchido, em pares. O motivo aparece à parte. */
  const RESERVA = { data_inicio:'De', data_fim:'Até', data_prevista:'Último dia', preferencia:'Melhores horários', urgencia:'Prazo', tema:'Tema', descricao:'Descrição', titulo:'Assunto', observacoes:'Observações', justificativa:'Finalidade', tempo_necessario:'Prazo', item:'Acesso' };
  const valor = (c, v) => v == null || v === '' ? '' : c.tipo === 'data' || /^\d{4}-\d\d-\d\d$/.test(v) ? esc(UI.data(v)?.toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' }) || v) : c.tipo === 'sim_nao' || typeof v === 'boolean' ? (String(v) === 'true' ? 'Sim' : 'Não') : c.tipo === 'pessoa' ? esc(nomeDe(+v)) : esc(v).replace(/\n/g, '<br>');
  const dados = p => { const d = p.dados || {}, campos = p.campos?.length ? p.campos : Object.keys(RESERVA).filter(k => k in d).map(k => ({ chave:k, nome:RESERVA[k] }));
    return campos.filter(c => c.chave !== 'motivo' && c.chave !== 'confirmo' && d[c.chave] != null && d[c.chave] !== '').map(c => [RESERVA[c.chave] || c.nome, valor(c, d[c.chave])]); };
  const ICONE = { afastamento:'pausar', reuniao_1_1:'conversa', desligamento:'sair', outro:'pedidos', ouvidoria:'ocultar', cofre:'cofre', biometria:'biometria', declaracao:'certificado', eventos:'evento', aproveitamento:'capelo', indicar:'rede' };
  const TOM = { afastamento:'neuron', reuniao_1_1:'neuron', desligamento:'neuron', ouvidoria:'neuron', biometria:'nexo', indicar:'plexo' };
  const TIPO = { repositorio:'codigo', pasta:'pasta', documento:'documento', local:'local', conta:'conta', sistema:'sistema' };
  /* o quadro na cor do assunto: acesso é Nexo; o resto segue a família do ícone */
  const icone = p => { const i = p.item || (p.niveis ? p : null); if (i){ const n = NRO_ICONES[i.icone] ? i.icone : TIPO[i.tipo] || 'acessos'; return UI.quadro(n, { tom:UI.tomDe(n) || 'nexo' }); }
    const s = p.servico || p, n = ICONE[s.chave] || (NRO_ICONES[s.icone] ? s.icone : 'pedidos'); return UI.quadro(n, { tom:TOM[s.chave] || UI.tomDe(n) || 'cortex' }); };

  /* ---------- falar com o banco ---------- */
  const semFuncao = e => !!e && (e.code === 'PGRST202' || /could not find the function|does not exist|schema cache/i.test(e.message || ''));
  const DIZ = { sem_permissao:'Sem permissão para decidir esta solicitação.', proprio_pedido:'A sua própria solicitação é decidida por outra pessoa.', so_no_portal:'Ação permitida só no portal, por uma pessoa.', nao_encontrado:'Solicitação não encontrada.',
    precisa_aal2:'Esta ação exige a segunda etapa do login.', sem_ficha:'Conta sem vínculo com uma ficha. Fale com o Depto. de Pessoal.', conta_bloqueada:'Conta bloqueada. Fale com o Depto. de Pessoal.', sem_sessao:'Sessão encerrada. Entre de novo.',
    encerrado:'Solicitação já encerrada.', muitos:'Limite de solicitações por hora atingido.', usar_fluxo:'Esta solicitação segue as etapas do fluxo.', um_por_vez:'Esta solicitação exige decisão individual.' };
  const motivo = (d, e, padrao = 'Não foi possível concluir') => e ? (semFuncao(e) ? 'Indisponível até a atualização do banco (3.0.0).' : `${padrao}. ${/fetch|network/i.test(e.message || '') ? 'Confira a conexão e tente de novo.' : e.message || 'Tente de novo.'}`)
    : d?.status === 'ja_decidida' ? (d.por ? `Já decidida por ${nomes([d.por])}, ${UI.quando(d.em)}.` : 'A solicitação mudou de etapa.') : d?.status === 'cedo' ? `Nova cobrança disponível ${ate(d.pode_em)}.` : d?.status === 'invalido' ? d.motivo || 'Confira os campos.' : DIZ[d?.status] || `${padrao} (${d?.status || 'sem resposta'}).`;
  const chamar = async (nome, args) => { const r = await sb.rpc(nome, args).then(x => x, e => ({ data:null, error:e })); return { ok:!r.error && r.data?.status === 'ok', data:r.data, error:r.error, falta:semFuncao(r.error) }; };

  return { eu, nomes, primeiro, comigo, meu, ate, dias, sla, automatico, andando, desde, estado, agora, etapas, dados, icone, semFuncao, motivo, chamar };
})();

function abrirDecisao(protocolo, aoDecidir, op = {}){
  const d = NRO.folha({ titulo:'Solicitação', corpoHtml:UI.esqueleto(5) });
  d.classList.add('dec-folha');
  desenharDecisao(d.querySelector('.n-folha-corpo'), protocolo, aoDecidir, { ...op, folha:d });
  window.addEventListener('hashchange', () => { if (d.open) d.close(); }, { once:true });   /* o voltar do celular fecha a folha */
  return d;
}

async function desenharDecisao(el, protocolo, aoDecidir, op = {}){
  const vez = el._decVez = (el._decVez || 0) + 1;
  el.classList.add('dec'); el.innerHTML = op.pagina ? '' : UI.esqueleto(5);
  const r = await PEDIDO.chamar('pedido_ver', { p_protocolo:protocolo });
  if (el._decVez !== vez || !el.isConnected) return null;   /* já pediram outro */
  if (!r.ok){ el.onclick = null; el.innerHTML = UI.vazio({ titulo:r.data?.status === 'nao_encontrado' ? 'Solicitação não encontrada.' : 'A solicitação não abriu', texto:r.data?.status === 'nao_encontrado' ? '' : PEDIDO.motivo(r.data, r.error),
      acaoHtml:r.falta || r.data?.status === 'nao_encontrado' ? '<a class="btn ghost" href="#/pedidos/meus" data-fecha="">Minhas solicitações</a>' : '<button type="button" class="btn ghost" data-dec="recarregar">Tentar de novo</button>' });
    el.onclick = ev => { if (ev.target.closest('[data-dec]')) desenharDecisao(el, protocolo, aoDecidir, op); }; return null; }
  const p = r.data.pedido, m = { el, p, op, aoDecidir, modo:null, tarefas:(p.concessao?.tarefas || []).map(t => !!t.feito) };
  /* depois de aprovar, quem também libera segue direto para a lista do que fazer */
  m.redesenhar = aviso => { m.aviso = aviso; decPintar(m); };
  m.aviso = op.aviso; op.aviso = ''; op.aoLer?.(p);
  decPintar(m);
  el.onclick = ev => { const b = ev.target.closest('[data-dec]'); if (b && el.contains(b)) decAgir(m, b.dataset.dec, b); };
  el.onchange = ev => { if (ev.target.matches('.dec-tarefa')){ m.tarefas[+ev.target.value] = ev.target.checked; decBarra(m); } if (ev.target.name === 'dec-item'){ const er = el.querySelector('#dec-item-er'); if (er) er.textContent = ''; } };
  el.onkeydown = ev => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey) && ev.target.matches('textarea')){ const b = ev.target.closest('.dec-escreve,.dec-coment,.dec-resp')?.querySelector('[data-dec][data-envia]'); if (b){ ev.preventDefault(); b.click(); } } };
  return p;
}

/* ---------- o desenho ---------- */
const DEC_SENSIVEL = { restrito:'Restrito', critico:'Crítico' };
function decPintar(m){
  const { el, p, op } = m, po = p.posso || {}, x = p.contexto, i = p.item, titulo = i ? i.nome : p.titulo;
  const pede = `${PEDIDO.primeiro(p.para)} solicita ${i ? titulo : (p.servico?.nome || 'algo').toLowerCase()}`;
  if (op.folha){ const h = op.folha.querySelector('h2'); if (h) h.textContent = PEDIDO.meu(p) ? p.titulo : pede; }
  const partes = { el:'', ...decPartes(m) };
  el.innerHTML = op.pagina ? `
    ${partes.aviso}
    <div class="n-objeto"><div class="dec-col">${partes.agora}${partes.responder}${partes.liberar}${partes.entrar}${partes.pedido}${partes.conversa}</div>
      <aside class="n-lateral" aria-label="Sobre o pedido">${partes.pessoa}${partes.contexto}${partes.ficha}</aside></div>
    <div class="n-decisao dec-barra" hidden></div>`
  : `${partes.aviso}${partes.topo}${partes.responder}${partes.liberar}${partes.pedido}${partes.contexto}${partes.caminho}${partes.entrar}${partes.conversa}<div class="dec-barra" hidden></div>`;
  decBarra(m);
}

function decPartes(m){
  const { p, op } = m, po = p.posso || {}, x = p.contexto, i = p.item, ag = PEDIDO.agora(p), gestor = !PEDIDO.meu(p), sozinho = !op.pagina;
  const caminho = UI.caminho(PEDIDO.etapas(p));
  const etiqueta = i && DEC_SENSIVEL[i.sensibilidade] ? `<span class="n-tag">${DEC_SENSIVEL[i.sensibilidade]}</span>` : '';

  /* na folha e no painel: quem pede, o quê e em que pé está */
  const topo = sozinho ? `<div class="dec-topo">${UI.pessoa(p.para, [p.para?.cargo, x?.na_equipe_desde ? `na equipe desde ${UI.data(x.na_equipe_desde)?.toLocaleDateString('pt-BR', { month:'long', year:'numeric' })}` : ''].filter(Boolean).join(', '))}${PEDIDO.estado(p)}</div>` : '';

  /* na tela: a área de cor diz com quem está e até quando */
  const acoes = [
    p.estado === 'concluido' && p.item?.url && PEDIDO.meu(p) ? `<a class="btn solid" href="${esc(p.item.url)}" target="_blank" rel="noopener">Abrir ${esc(p.item.pai?.nome || p.item.nome)}</a>` : '',
    po.refazer ? `<a class="btn solid" href="#/pedidos/novo/${esc(p.servico?.chave || 'acesso')}${i ? '/' + esc(i.chave || i.id) : ''}?refaz=${esc(p.protocolo)}">Refazer</a>` : '',
    po.cobrar && (p.atrasado || Date.now() - new Date(PEDIDO.desde(p)) > 864e5) ? '<button type="button" class="btn ghost" data-dec="cobrar">Cobrar resposta</button>' : p.cobrar_em && new Date(p.cobrar_em) > Date.now() && PEDIDO.meu(p) && p.estado === 'em_aprovacao' ? `<span class="dec-nota">Nova cobrança disponível ${esc(PEDIDO.ate(p.cobrar_em))}.</span>` : '',
    po.renovar && p.concessao?.vence_em && new Date(p.concessao.vence_em) - Date.now() < 30 * 864e5 ? `<a class="btn ghost" href="#/pedidos/novo/acesso/${esc(i.chave || i.id)}">Renovar</a>` : ''].filter(Boolean).join('');
  const parou = ['recusado', 'cancelado', 'expirado'].includes(p.estado);
  const agora = `<section class="n-superficie ${parou ? '' : 'luz '}dec-agora" aria-live="polite">
      <div class="dec-agora-tx">${ag.pessoa ? UI.retrato(ag.pessoa, 'g') : ''}<div><h2>${esc(ag.titulo)}</h2><p>${esc(ag.texto)}</p></div>${acoes ? `<div class="n-acoes">${acoes}</div>` : ''}</div>
      ${p.resposta && parou ? `<blockquote class="n-miolo dec-fala">${esc(p.resposta)}</blockquote>` : ''}
      ${caminho}${(p.etapas || []).flatMap(e => e.troca || []).map(t => `<p class="dec-nota">${esc(t.de.nome)} ausente até ${esc(PEDIDO.ate(t.ate, true))}. Decisão de ${esc(PEDIDO.nomes(t.por))}.</p>`).join('')}</section>`;

  /* quem pediu e foi perguntado responde aqui */
  const responder = po.responder ? UI.secao({ titulo:'Pergunta', corpoHtml:`<blockquote class="n-miolo dec-fala">${esc(p.precisa_resposta || '')}</blockquote>
      <div class="dec-resp">${UI.campo({ id:'dec-resposta', rotulo:'Resposta', linhas:3 })}<div class="n-acoes"><button type="button" class="btn solid" data-dec="responder" data-envia>Responder</button></div></div>` }) : '';

  /* o pedido em si. Quem decide pode reduzir o nível e o prazo ali mesmo. */
  const decide = po.decidir, naoSei = !!p.dados?.nao_sei, nivelIx = i ? (i.niveis || []).findIndex(n => n.chave === p.nivel) : -1, nv = (i?.niveis || [])[nivelIx];
  const prazos = [...new Set([7, 30, 60, 90, 180, 365].filter(n => p.dias == null || n < p.dias).concat(p.dias ?? []))];
  const oque = i ? `<div class="n-miolo dec-oque">${PEDIDO.icone(p)}<div><b>${esc(i.pai ? `${i.pai.nome}, ${i.nome}` : i.nome)}</b>${etiqueta}
        <small>${esc(naoSei ? 'Recurso não informado. ' : '')}${esc(nv ? `${nv.nome}${nv.descricao ? ': ' + nv.descricao.charAt(0).toLowerCase() + nv.descricao.slice(1) : ''}` : p.nivel_nome || '')}</small></div></div>
      ${naoSei ? `<div class="dec-porque"><h3>Descrição</h3><p>${esc(p.dados.descricao || '')}</p></div>` : ''}
      ${decide && naoSei ? UI.opcoes({ nome:'dec-item', rotulo:'Recurso', itens:(x?.filhos || []).map(f => ({ valor:f.id, nome:f.nome, detalhe:f.descricao || '' })) }) + '<p class="n-erro dec-qual-er" id="dec-item-er" role="alert"></p>' : ''}
      ${decide && (nivelIx > 0 || prazos.length > 1) ? `<div class="dec-ajuste">${nivelIx > 0 ? UI.campo({ id:'dec-nivel', rotulo:'Nível', valor:p.nivel, opcoes:i.niveis.slice(0, nivelIx + 1).map(n => [n.chave, n.nome]).reverse() }) : ''}${prazos.length > 1 ? UI.campo({ id:'dec-dias', rotulo:'Prazo', valor:p.dias ?? '', opcoes:prazos.sort((a, b) => b - a).map(n => [n, PEDIDO.dias(n)]) }) : ''}${UI.info('O nível e o prazo podem ser reduzidos na aprovação, nunca aumentados.', 'Sobre o nível e o prazo')}</div>`
      : op.pagina || po.conceder ? '' : UI.pares([['Prazo', esc(p.concessao?.vence_em ? `${PEDIDO.dias(p.dias)}, até ${PEDIDO.ate(p.concessao.vence_em, true)}` : PEDIDO.dias(p.dias))]])}` : '';
  const texto = naoSei ? p.motivo : p.motivo && p.motivo !== p.dados?.descricao && p.motivo !== p.dados?.tema ? p.motivo : p.motivo && !PEDIDO.dados(p).length ? p.motivo : '';
  const linhas = PEDIDO.dados(p).filter(([k]) => !(naoSei && k === 'Descrição'));
  const pedido = UI.secao({ titulo:gestor && !i ? p.servico?.nome || 'Solicitação' : i ? 'Acesso solicitado' : 'Dados da solicitação', corpoHtml:`${oque}
      ${texto ? `<div class="dec-porque"><h3>${i ? 'Finalidade' : 'Motivo'}</h3><p>${esc(texto)}</p></div>` : ''}
      ${linhas.length ? UI.pares(linhas) : ''}
      ${gestor && PEDIDO.andando(p) ? (p.alertas || []).filter(a => !(naoSei && /não sabe qual/.test(a))).map(a => UI.nota('atencao', esc(a))).join('') : ''}` });

  /* a lista de verificação de quem libera no sistema de fora */
  const correio = state.membros.find(g => g.registro === p.para?.registro)?.email_nro, copia = v => `<span class="dec-conta"><code class="n-cod">${esc(v)}</code><button type="button" class="btn mini ghost" data-dec="copiar" data-v="${esc(v)}" aria-label="Copiar ${esc(v)}">Copiar</button></span>`;
  const cta = x?.conta_externa, ondeN = i?.pai?.nome || i?.nome || '';
  const liberar = po.conceder ? UI.secao({ titulo:`Liberação em ${ondeN}`, acaoHtml:i?.url ? `<a href="${esc(i.url)}" target="_blank" rel="noopener">Abrir ${esc(ondeN)}</a>` : '', corpoHtml:`
      <div class="dec-tarefas">${(p.concessao?.tarefas || []).map((t, k) => `<label class="dec-tf"><input type="checkbox" class="dec-tarefa" value="${k}"${m.tarefas[k] ? ' checked' : ''}><span>${esc(t.texto)}</span></label>`).join('') || '<p class="n-ajuda">Sem etapas fora do portal.</p>'}</div>
      ${UI.pares([['Pessoa', esc(p.para?.nome)], correio ? ['E-mail', copia(correio)] : null, ['Nível aprovado', esc(p.nivel_nome || '')], ['Vale até', p.concessao?.vence_em ? esc(PEDIDO.ate(p.concessao.vence_em, true)) : 'Sem prazo'],
        cta ? [`Conta no ${cta.provedor === 'github' ? 'GitHub' : 'Google'}`, cta.identificador ? copia(cta.identificador) : 'Não informada'] : null])}
      ${UI.campo({ id:'dec-prova', rotulo:'Comprovante', opcional:true, valor:p.concessao?.comprovante || '', exemplo:'Link do convite ou número do chamado' })}` }) : '';

  /* depois de concedido: como entrar e o que ficou registrado */
  const concedeu = (p.eventos || []).findLast(e => e.tipo === 'concedeu');
  const entrar = p.estado === 'concluido' && i ? UI.secao({ titulo:PEDIDO.meu(p) ? (p.instrucoes ? 'Instruções de acesso' : 'Acesso') : 'Concessão', corpoHtml:`${p.instrucoes && PEDIDO.meu(p) ? `<p class="dec-instr">${esc(p.instrucoes)}</p>` : ''}
      ${UI.pares([['Nível', esc(p.nivel_nome || '')], ['Vale até', p.concessao?.vence_em ? esc(PEDIDO.ate(p.concessao.vence_em, true)) : 'Sem prazo'], ['Liberado por', concedeu?.autor ? `${esc(concedeu.autor.nome)}, ${esc(UI.quando(concedeu.criado_em))}` : 'Liberação automática'], p.concessao?.comprovante ? ['Comprovante', /^https?:\/\//.test(p.concessao.comprovante) ? `<a class="ir" href="${esc(p.concessao.comprovante)}" target="_blank" rel="noopener">${esc(p.concessao.comprovante)}</a>` : esc(p.concessao.comprovante)] : null])}
      <div class="n-acoes dec-links">${PEDIDO.meu(p) ? '<a class="ir" href="#/acessos">Meus acessos</a>' : `<a class="ir" href="#/acessos/sistemas/${esc(i.chave || i.id)}">Acessos de ${esc(i.nome)}</a>`}</div>` }) : '';

  /* o que pesa na decisão */
  const fato = (ic, html) => `<li>${UI.ic(ic, 'p')}<span>${html}</span></li>`, ant = (x?.anteriores || []);
  const contexto = x && (po.decidir || gestor) && !po.conceder && i ? UI.secao({ titulo:'Contexto', corpoHtml:`<ul class="dec-fatos">
      ${x.perfis?.filter(f => f.da_este).map(f => fato('visto', `Incluído no perfil ${esc(f.nome)}.`)).join('') || ''}
      ${fato('pessoas', x.outros_do_grupo ? `${x.outros_do_grupo} de ${x.usam} com acesso ${x.outros_do_grupo === 1 ? 'é' : 'são'} do mesmo grupo.` : x.usam ? `${x.usam} com acesso, ninguém do mesmo grupo.` : 'Ninguém com acesso.')}
      ${ant.map(a => fato(a.estado === 'recusado' ? 'fechar' : 'historico', `<a class="ir" href="#/pedidos/${esc(a.protocolo)}" data-fecha="">${{ recusado:'Recusada', concluido:'Concedida', cancelado:'Cancelada', expirado:'Encerrada sem resposta' }[a.estado] || 'Solicitação'}</a> ${esc(UI.quando(a.criado_em))}${a.por ? ` por ${esc(a.por.nome)}` : ''}${a.nota ? `: <q>${esc(a.nota)}</q>` : ''}`)).join('') || fato('historico', 'Primeira solicitação.')}
      ${x.gestor && !op.pagina ? fato('organograma', `Gestor: ${esc(x.gestor.nome)}`) : ''}</ul>
      ${x.acessos_atuais?.length ? `<details class="dec-atuais"><summary>${`Acessos atuais (${x.acessos_atuais.length})`}</summary>${UI.pares(x.acessos_atuais.map(a => [a.item?.nome || '', `${esc(a.nivel_nome || '')}${a.vence_em ? `, até ${esc(UI.dataCurta(a.vence_em))}` : ''}`]))}</details>` : ''}` }) : '';

  const VERBO = { criou:'solicitou', aprovou:'aprovou', recusou:'recusou', pediu_info:'perguntou', respondeu:'respondeu', comentou:'comentou', assumiu:'assumiu', encaminhou:'encaminhou', cobrou:'cobrou resposta', concedeu:'liberou o acesso', cancelou:'cancelou', venceu:'encerrou por falta de resposta', falhou:'não conseguiu liberar' };
  const ICO = { concedeu:'visto', venceu:'relogio', cancelou:'fechar', falhou:'alerta' };
  const linha = e => { const d = e.dados || {}, reduziu = d.antes && d.depois ? `, com redução para ${esc([d.antes.nivel !== d.depois.nivel && (i?.niveis || []).find(n => n.chave === d.depois.nivel)?.nome, d.antes.dias !== d.depois.dias && PEDIDO.dias(d.depois.dias)].filter(Boolean).join(' e '))}` : '';
    return { autor:e.autor, icone:ICO[e.tipo] || 'registro', quando:e.criado_em, fala:e.texto && !['criou', 'concedeu'].includes(e.tipo) && !(op.pagina && [p.resposta, p.precisa_resposta].includes(e.texto)) ? e.texto : '', textoHtml:`<b>${esc(e.autor ? (e.autor.registro === PEDIDO.eu() ? 'Você' : e.autor.nome) : 'O portal')}</b> ${VERBO[e.tipo] || esc(e.tipo)}${reduziu}${d.para?.nome ? `, para ${esc(d.para.nome)}` : ''}${e.via_conector ? `, por ${esc(e.via_conector)}` : ''}` }; };
  const conversa = UI.secao({ titulo:'Histórico', corpoHtml:`${UI.tempo((p.eventos || []).slice().sort((a, b) => String(a.criado_em).localeCompare(String(b.criado_em)) || a.id - b.id).map(linha))}
      ${po.comentar && !po.responder ? `<div class="dec-coment"><label class="sr" for="dec-com">Comentário</label><textarea id="dec-com" rows="1" placeholder="Comentar"></textarea><button type="button" class="btn ghost" data-dec="comentar" data-envia>Enviar</button><p class="n-erro" id="dec-com-er"></p></div>` : ''}` });

  /* a ficha do pedido, ao lado */
  const ficha = UI.secao({ titulo:'Detalhes', corpoHtml:`${UI.pares([i ? ['Prazo solicitado', esc(PEDIDO.dias(p.dias))] : null, ['Protocolo', `<span class="n-cod">${esc(p.protocolo)}</span>`], ['Enviada', esc(UI.quando(p.criado_em))],
      p.de?.registro !== p.para?.registro ? ['Aberta por', esc(p.de?.nome)] : null, p.atendente ? ['Atendente', esc(p.atendente.nome)] : null, p.fluxo ? ['Fluxo', `<a class="ir" href="#/pedidos/fluxos/${esc(p.fluxo.id)}">${esc(p.fluxo.nome)}</a>`] : null, p.refaz ? ['Refaz', `<a class="ir n-cod" href="#/pedidos/${esc(p.refaz)}">${esc(p.refaz)}</a>`] : null])}
      ${po.cancelar || po.assumir ? `<div class="n-acoes dec-links">${po.assumir ? '<button type="button" class="btn ghost" data-dec="assumir">Assumir</button>' : ''}${po.cancelar ? '<button type="button" class="btn perigo" data-dec="cancelar">Cancelar solicitação</button>' : ''}</div>` : ''}` });
  const pessoa = gestor ? UI.secao({ titulo:'Solicitante', corpoHtml:`${UI.pessoa(p.para, p.para?.cargo)}${UI.pares([x?.gestor ? ['Gestor', esc(x.gestor.nome)] : null, x?.na_equipe_desde ? ['Na equipe desde', esc(UI.data(x.na_equipe_desde)?.toLocaleDateString('pt-BR', { month:'long', year:'numeric' }))] : null, x?.grupos?.length ? ['Grupos', esc(x.grupos.join(', '))] : null])}<div class="n-acoes dec-links"><a class="ir" href="#/pessoas/${esc(p.para?.registro)}">Abrir a ficha</a></div>` }) : '';
  return { aviso:m.aviso ? UI.nota('ok', esc(m.aviso)) : '', topo, agora, responder, pedido, liberar, entrar, contexto, conversa, ficha, pessoa, caminho:`<section class="n-secao dec-cam"><div class="n-secao-topo"><h2>Etapas</h2></div>${UI.caminho(PEDIDO.etapas(p), null, { dePe:true })}</section>` };
}

/* ---------- a barra: o que dá para fazer agora ---------- */
function decBarra(m){
  const b = m.el.querySelector('.dec-barra'); if (!b) return;
  const { p, op } = m, po = p.posso || {}, falta = m.tarefas.filter(t => !t).length, quem = PEDIDO.primeiro(p.para);
  let h = '';
  if (m.modo === 'recusar' || m.modo === 'pedir_info'){ const rec = m.modo === 'recusar';
    h = `<div class="dec-escreve">${UI.campo({ id:'dec-nota', rotulo:rec ? 'Motivo da recusa' : 'Pergunta', linhas:3, info:rec ? `Enviado a ${quem}, que pode refazer a solicitação.` : `O prazo fica suspenso até a resposta de ${quem}.` })}
      <div class="n-acoes"><button type="button" class="btn" data-dec="voltar">Voltar</button><button type="button" class="btn ${rec ? 'perigo solid' : 'solid'}" data-dec="${rec ? 'recusar-ok' : 'pedir_info-ok'}" data-envia>${rec ? 'Recusar solicitação' : 'Enviar pergunta'}</button></div></div>`; }
  else if (m.modo === 'encaminhar'){ const gente = state.membros.filter(g => ['Ativo', 'Sob demanda'].includes(g.status) && ![p.de?.registro, p.para?.registro, PEDIDO.eu()].includes(g.registro)).sort((a, c) => a.nome.localeCompare(c.nome, 'pt'));
    h = `<div class="dec-escreve">${UI.campo({ id:'dec-para', rotulo:'Encaminhar para', opcoes:[['', 'Escolha uma pessoa'], ...gente.map(g => [g.registro, g.nome])] })}${UI.campo({ id:'dec-nota', rotulo:'Recado', opcional:true, linhas:2 })}
      <div class="n-acoes"><button type="button" class="btn" data-dec="voltar">Voltar</button><button type="button" class="btn solid" data-dec="encaminhar-ok" data-envia>Encaminhar</button></div></div>`; }
  else if (po.decidir) h = `<p>${PEDIDO.comigo(p) ? esc(p.vence_em ? maiuscula(UI.prazo(p.vence_em)) : '') : `Com ${esc(PEDIDO.nomes(p.com))}`}</p>
      <div class="n-acoes dir"><button type="button" class="n-bic" data-dec="mais" aria-label="Mais opções" aria-haspopup="menu">${UI.ic('opcoes')}</button><button type="button" class="btn perigo" data-dec="recusar">Recusar</button><button type="button" class="btn ghost" data-dec="pedir_info">Perguntar</button><button type="button" class="btn confirma" data-dec="aprovar">Aprovar</button></div>`;
  else if (po.conceder) h = `<p>${falta ? `${falta} de ${m.tarefas.length} pendente${falta === 1 ? '' : 's'}` : ''}</p>
      <div class="n-acoes dir">${po.assumir ? '<button type="button" class="btn" data-dec="assumir">Assumir</button>' : ''}${falta && falta < m.tarefas.length ? '<button type="button" class="btn ghost" data-dec="guardar">Salvar andamento</button>' : ''}<button type="button" class="btn confirma" data-dec="conceder"${falta ? ' disabled' : ''}>Conceder acesso</button></div>`;
  else if (!op.pagina && p.protocolo) h = `<div class="n-acoes"><a class="btn ghost" href="#/pedidos/${esc(p.protocolo)}" data-fecha="">Abrir a solicitação</a></div>`;
  const tinha = b.contains(document.activeElement); b.hidden = !h; b.classList.toggle('escrevendo', !!m.modo); b.innerHTML = h;
  if (m.modo) b.querySelector('textarea,select')?.focus(); else if (tinha) b.querySelector('.btn')?.focus();
}

/* ---------- os atos ---------- */
async function decAgir(m, acao, bt){
  const { p, el } = m, v = id => (el.querySelector('#' + id)?.value || '').trim();
  const conta = (decisao, d) => m.aoDecidir?.({ protocolo:p.protocolo, id:p.id, decisao, estado:d?.estado || p.estado, proxima:d?.proxima || null });
  const reler = () => desenharDecisao(el, p.protocolo, m.aoDecidir, m.op);
  /* deu errado: diz o motivo; se outra pessoa decidiu antes, mostra o pedido como ficou */
  const errou = (r, campo) => { const t = PEDIDO.motivo(r.data, r.error); if (r.data?.status === 'invalido' && campo && el.querySelector('#' + campo)) return UI.erroNoCampo(campo, t); if (['ja_decidida', 'encerrado', 'sem_permissao'].includes(r.data?.status)) toast(t, true); else { m.erro = r.data?.status === 'precisa_aal2' ? `Esta decisão exige a segunda etapa do login. <a class="ir" href="#/conta/seguranca">Confirmar</a>` : esc(t); if (!erroNaBarra()) toast(t, true); } if (['ja_decidida', 'encerrado', 'sem_permissao'].includes(r.data?.status)) reler(); };
  const erroNaBarra = () => { const b = el.querySelector('.dec-barra'); if (!b || b.hidden) return false; b.querySelector('.dec-erro')?.remove(); b.insertAdjacentHTML('afterbegin', `<p class="dec-erro" role="alert">${m.erro}</p>`); return true; };
  const decidir = async (decisao, extra) => NRO.ocupado(bt, async () => { const r = await PEDIDO.chamar('pedido_decidir', { p:{ id:p.id, etapa:p.etapa?.chave, decisao, ...extra } }); if (!r.ok) return errou(r, 'dec-nota'); conta(decisao, r.data); decFim(m, decisao, r.data); });
  if (acao === 'voltar'){ m.modo = null; return decBarra(m); }
  if (['recusar', 'pedir_info', 'encaminhar'].includes(acao)){ m.modo = acao; return decBarra(m); }
  if (acao === 'mais') return NRO.menu(bt, [{ texto:'Encaminhar', icone:'enviar', fazer:() => decAgir(m, 'encaminhar') }, p.posso?.assumir && { texto:'Assumir', icone:'pessoa-visto', fazer:() => decAgir(m, 'assumir') }, !m.op.pagina && { texto:'Abrir em tela cheia', icone:'expandir', fazer:() => { m.op.folha?.close(); location.hash = '#/pedidos/' + p.protocolo; } }].filter(Boolean));
  if (acao === 'aprovar'){ const extra = {}, n = v('dec-nivel'), d = v('dec-dias');
    if (p.dados?.nao_sei){ const c = el.querySelector('[name="dec-item"]:checked'); if (!c){ const er = el.querySelector('#dec-item-er'); if (er) er.textContent = 'Escolha o recurso.'; const um = el.querySelector('[name="dec-item"]'); um?.focus({ preventScroll:true }); return um?.closest('.n-item,label,div')?.scrollIntoView({ block:'center' }); } extra.item_id = c.value; }
    if (n && n !== p.nivel) extra.nivel = n; if (d && +d !== p.dias) extra.dias = +d; return decidir('aprovar', extra); }
  if (acao === 'recusar-ok' || acao === 'pedir_info-ok'){ const nota = v('dec-nota'), rec = acao === 'recusar-ok'; if (nota.length < 3) return UI.erroNoCampo('dec-nota', rec ? 'Informe o motivo.' : 'Escreva a pergunta.'); return decidir(rec ? 'recusar' : 'pedir_info', { nota }); }
  if (acao === 'encaminhar-ok'){ const para = v('dec-para'); if (!para) return UI.erroNoCampo('dec-para', 'Escolha uma pessoa.'); return decidir('encaminhar', { para:+para, nota:v('dec-nota') || null }); }
  if (acao === 'conceder' || acao === 'guardar') return NRO.ocupado(bt, async () => { const parcial = acao === 'guardar', r = await PEDIDO.chamar('pedido_conceder', { p:{ id:p.id, tarefas:(p.concessao?.tarefas || []).map((t, k) => ({ texto:t.texto, feito:!!m.tarefas[k] })), nota:v('dec-prova') || null, ...(parcial ? { parcial:true } : {}) } });
    if (!r.ok) return errou(r); if (parcial){ toast(`Andamento salvo. ${r.data.faltam} pendente${r.data.faltam === 1 ? '' : 's'}.`); return conta('guardar', r.data); } conta('conceder', r.data); decFim(m, 'conceder', r.data); });
  if (acao === 'responder' || acao === 'comentar'){ const c = acao === 'responder' ? 'dec-resposta' : 'dec-com', t = v(c); if (t.length < 2) return UI.erroNoCampo(c, 'Preencha este campo.');
    return NRO.ocupado(bt, async () => { const r = await PEDIDO.chamar(acao === 'responder' ? 'pedido_responder' : 'pedido_comentar', { p:{ id:p.id, texto:t } }); if (!r.ok) return errou(r, c); toast(acao === 'responder' ? 'Resposta enviada.' : 'Comentário enviado.'); conta(acao, r.data); await reler(); }); }
  if (acao === 'copiar') return copiar(bt.dataset.v);
  const SIMPLES = { cobrar:['pedido_cobrar', `Cobrança enviada para ${PEDIDO.nomes(p.com)}.`], assumir:['pedido_assumir', 'Solicitação assumida.'], cancelar:['pedido_cancelar', 'Solicitação cancelada.'] }[acao]; if (!SIMPLES) return;
  if (acao === 'cancelar' && !await NRO.perguntar({ titulo:'Cancelar a solicitação?', texto:'', botao:'Cancelar solicitação', cancelar:'Voltar', perigo:true })) return;
  return NRO.ocupado(bt, async () => { const r = await PEDIDO.chamar(SIMPLES[0], { p_id:p.id }); if (!r.ok) return errou(r); toast(SIMPLES[1]); conta(acao, r.data); await reler(); });
}

/* o que aconteceu depois da decisão, e o que vem agora */
async function decFim(m, decisao, d){
  const { p, el, op } = m, quem = PEDIDO.primeiro(p.para), prox = d?.proxima, item = p.item?.nome;
  const FRASE = { aprovar:['Solicitação aprovada', prox ? `Próxima etapa: ${PEDIDO.nomes(prox.pessoas)}.` : d?.estado === 'concedendo' ? `Para liberar em ${p.item?.pai?.nome || item}.` : p.item ? `Acesso de ${quem} a ${item} liberado.` : ''],
    recusar:['Solicitação recusada', ''], pedir_info:['Pergunta enviada', 'Prazo suspenso até a resposta.'], encaminhar:['Solicitação encaminhada', `Com ${PEDIDO.nomes(prox?.pessoas)}.`],
    conceder:['Acesso concedido', `${quem}, ${item}${d?.vence_em ? `, até ${PEDIDO.ate(d.vence_em, true)}` : ''}.`] }[decisao];
  /* quem aprova e também libera continua no mesmo lugar */
  if (decisao === 'aprovar' && d?.estado === 'concedendo'){ const r = await PEDIDO.chamar('pedido_ver', { p_protocolo:p.protocolo }); if (r.ok && r.data.pedido.posso?.conceder && PEDIDO.comigo(r.data.pedido)){ m.p = r.data.pedido; m.modo = null; m.tarefas = (m.p.concessao?.tarefas || []).map(t => !!t.feito); m.redesenhar('Solicitação aprovada. Libere o acesso.'); el.scrollTop = 0; return el.querySelector('.dec-tarefa')?.focus({ preventScroll:true }); } }
  if (op.pagina){ toast(FRASE[0] + '.'); return desenharDecisao(el, p.protocolo, m.aoDecidir, op); }
  if (op.folha){ const h = op.folha.querySelector('.n-folha-topo h2'); if (h) h.textContent = 'Pronto'; }
  el.innerHTML = `${UI.feito({ titulo:FRASE[0], texto:FRASE[1], acaoHtml:`${op.proximo ? '<button type="button" class="btn solid" data-dec="proximo">Próxima</button>' : ''}<a class="btn ghost" href="#/pedidos/${esc(p.protocolo)}" data-fecha="">Abrir a solicitação</a>${op.folha ? '<button type="button" class="btn" data-fecha="">Fechar</button>' : ''}` })}`;
  el.querySelector('h1')?.focus({ preventScroll:true });
  el.onclick = ev => { if (ev.target.closest('[data-dec="proximo"]')) op.proximo(); };
}
