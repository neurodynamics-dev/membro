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
  const dias = n => n == null ? 'sem data para acabar' : n === 365 ? '1 ano' : n === 180 ? '6 meses' : n === 1 ? '1 dia' : `${n} dias`;
  const sla = h => h == null ? '' : h < 24 ? UI.horas(h) : h < 48 ? '1 dia útil' : `${Math.round(h / 24)} dias úteis`;
  const automatico = i => ['grupo', 'link'].includes(i?.provisao);
  const andando = p => ['em_aprovacao', 'aguarda_resposta', 'concedendo'].includes(p.estado);
  const desde = p => p.etapas?.find(e => ['aberta', 'aguarda_resposta'].includes(e.estado))?.aberta_em || p.criado_em;

  /* o estado em uma marca e poucas palavras, do ponto de vista de quem olha */
  const estado = p => {
    if (p.estado === 'em_aprovacao') return comigo(p) ? UI.estado('espera', 'Espera você') : UI.estado('andamento1', 'Com ' + (p.com?.length ? nomes(p.com) : p.etapa?.nome || 'o Pessoal'));
    if (p.estado === 'aguarda_resposta') return meu(p) ? UI.estado('espera', 'Falta responder') : UI.estado('andamento1', `Espera ${primeiro(p.para)}`);
    if (p.estado === 'concedendo') return UI.estado(comigo(p) ? 'espera' : 'andamento3', 'Falta liberar');
    if (p.estado === 'concluido') return UI.estado('aprovado', p.item ? 'Acesso concedido' : 'Atendido');
    if (p.estado === 'recusado') return UI.estado('recusado', 'Recusado');
    if (p.estado === 'expirado') return UI.estado('vencido', 'Encerrado sem resposta');
    return UI.estado('cancelado', 'Cancelado');
  };
  /* a frase que responde "quem está com isto?" */
  const agora = p => {
    const e = p.etapas?.find(x => ['aberta', 'aguarda_resposta'].includes(x.estado)), quem = nomes(p.com), prazo = p.vence_em ? (p.atrasado ? `O prazo passou ${ate(p.vence_em)}.` : `Tem até ${ate(p.vence_em)}.`) : '';
    const k = p.etapas ? p.etapas.indexOf(e) : -1, prox = p.etapas?.slice(k + 1).find(x => x.estado === 'espera'), depois = prox ? ` Depois, ${prox.pessoas?.length ? nomes(prox.pessoas) : prox.nome}.` : '';
    if (p.estado === 'em_aprovacao') return comigo(p) ? { titulo:'Espera a sua decisão', texto:`Com você desde ${UI.quando(desde(p))}. ${prazo}`, pessoa:p.para } : { titulo:`Com ${quem || p.etapa?.nome || 'o Depto. de Pessoal'}`, texto:`Desde ${UI.quando(desde(p))}. ${prazo}${depois}`, pessoa:p.com?.[0] };
    if (p.estado === 'aguarda_resposta') return meu(p) ? { titulo:'Falta a sua resposta', texto:'O pedido volta a andar assim que você responder.', pessoa:null } : { titulo:`Com ${p.para.nome}`, texto:'Alguém fez uma pergunta, e o prazo está parado até a resposta.', pessoa:p.para };
    if (p.estado === 'concedendo') return { titulo:comigo(p) ? 'Aprovado, falta você liberar' : 'Aprovado, falta liberar', texto:`${comigo(p) ? '' : `${quem || 'Quem cuida do sistema'} faz isso em ${p.item?.pai?.nome || p.item?.nome || 'seguida'}. `}${prazo}`, pessoa:p.com?.[0] };
    if (p.estado === 'concluido') return p.item ? { titulo:'Acesso concedido', texto:p.concessao?.vence_em ? `Vale até ${ate(p.concessao.vence_em, true)}. O portal avisa uma semana antes.` : 'Não tem data para acabar.', feito:true } : { titulo:'Pedido atendido', texto:`Terminou ${UI.quando(p.concluida_em)}.`, feito:true };
    const r = p.etapas?.find(x => x.estado === 'recusada');
    if (p.estado === 'recusado') return { titulo:'Pedido recusado', texto:r?.decidida_por ? `Por ${nomes([r.decidida_por])}, ${UI.quando(r.decidida_em)}.` : '', pessoa:r?.decidida_por };
    if (p.estado === 'expirado') return { titulo:'Encerrado sem resposta', texto:'A pergunta ficou quatorze dias sem resposta. Dá para refazer sem perder o que já foi escrito.' };
    return { titulo:'Pedido cancelado', texto:p.concluida_em ? `Terminou ${UI.quando(p.concluida_em)}.` : '' };
  };
  /* as etapas para UI.caminho: o pedido, quem decide e, num acesso, a liberação */
  const etapas = p => {
    const l = [{ nome:'Pedido', situacao:'feito', pessoa:p.de, texto:UI.quando(p.criado_em) }], morto = ['cancelado', 'expirado', 'recusado'].includes(p.estado);
    (p.etapas || []).forEach(e => { const quem = nomes(e.pessoas, e.regra === 'todos' ? 'e' : 'ou'), uma = e.pessoas?.length === 1 ? e.pessoas[0] : null;
      if (e.estado === 'aprovada') return l.push({ nome:e.nome, situacao:'feito', pessoa:e.decidida_por, texto:e.repetida ? 'Já tinha decidido' : UI.quando(e.decidida_em) });
      if (e.estado === 'recusada') return l.push({ nome:e.nome, situacao:'parou', pessoa:e.decidida_por, texto:UI.quando(e.decidida_em) });
      if (e.estado === 'aberta') return l.push({ nome:e.nome, situacao:'agora', pessoa:uma, texto:uma ? UI.prazo(e.vence_em) : `${quem}, ${UI.prazo(e.vence_em)}` });
      if (e.estado === 'aguarda_resposta') return l.push({ nome:e.nome, situacao:'agora', pessoa:p.para, texto:'Falta responder' });
      l.push({ nome:e.nome, situacao:morto && e.estado === 'pulada' ? 'parou' : 'falta', pessoa:morto ? null : uma, texto:morto ? 'Não chegou aqui' : uma ? `Até ${sla(e.sla_horas)}` : quem }); });
    if (p.item && !['recusado', 'cancelado', 'expirado'].includes(p.estado)) l.push(p.estado === 'concluido' ? { nome:'Liberação', situacao:'feito', pessoa:(p.eventos || []).findLast(e => e.tipo === 'concedeu')?.autor, texto:UI.quando(p.concluida_em) }
      : p.estado === 'concedendo' ? { nome:'Liberação', situacao:'agora', pessoa:p.com?.length === 1 ? p.com[0] : null, texto:p.com?.length === 1 ? UI.prazo(p.vence_em) : `${nomes(p.com)}, ${UI.prazo(p.vence_em)}` } : { nome:'Liberação', situacao:'falta', texto:automatico(p.item) ? 'Na hora' : 'Quem cuida do sistema' });
    return l;
  };
  /* o que foi preenchido, em pares. O motivo aparece à parte. */
  const RESERVA = { data_inicio:'De', data_fim:'Até', data_prevista:'Último dia', preferencia:'Melhores horários', urgencia:'Para quando', tema:'Tema', descricao:'Descrição', titulo:'Assunto', observacoes:'Observações', justificativa:'Para quê', tempo_necessario:'Por quanto tempo', item:'Acesso' };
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
  const DIZ = { sem_permissao:'Você não decide neste pedido. Ele pode ter mudado de mãos; recarregue a página.', proprio_pedido:'Este pedido é seu: outra pessoa decide.', so_no_portal:'Isto só uma pessoa faz, aqui no portal.', nao_encontrado:'Não achei este pedido, ou ele não é seu para ver.',
    precisa_aal2:'Este ato pede a segunda etapa do login. Entre de novo com ela e tente outra vez.', sem_ficha:'A sua conta ainda não está ligada a uma ficha. Fale com o Depto. de Pessoal.', conta_bloqueada:'Esta conta está bloqueada. Fale com o Depto. de Pessoal.', sem_sessao:'A sessão acabou. Entre de novo.',
    encerrado:'Este pedido já terminou.', muitos:'Muitos pedidos em pouco tempo. Espere uma hora e tente de novo.', usar_fluxo:'Este pedido anda pelas etapas dele.', um_por_vez:'Este precisa ser aberto e decidido sozinho.' };
  const motivo = (d, e, padrao = 'Não deu certo') => e ? (semFuncao(e) ? 'Esta parte chega com a próxima atualização do banco (3.0.0).' : `${padrao}. ${/fetch|network/i.test(e.message || '') ? 'Confira a conexão e tente de novo.' : e.message || 'Tente de novo.'}`)
    : d?.status === 'ja_decidida' ? (d.por ? `${nomes([d.por])} já decidiu isto, ${UI.quando(d.em)}.` : 'Este pedido já mudou de etapa.') : d?.status === 'cedo' ? `Você já cobrou. Dá para cobrar de novo ${ate(d.pode_em)}.` : d?.status === 'invalido' ? d.motivo || 'Confira o que foi preenchido.' : DIZ[d?.status] || `${padrao} (${d?.status || 'sem resposta'}).`;
  const chamar = async (nome, args) => { const r = await sb.rpc(nome, args).then(x => x, e => ({ data:null, error:e })); return { ok:!r.error && r.data?.status === 'ok', data:r.data, error:r.error, falta:semFuncao(r.error) }; };

  return { eu, nomes, primeiro, comigo, meu, ate, dias, sla, automatico, andando, desde, estado, agora, etapas, dados, icone, semFuncao, motivo, chamar };
})();

function abrirDecisao(protocolo, aoDecidir, op = {}){
  const d = NRO.folha({ titulo:'Pedido', corpoHtml:UI.esqueleto(5) });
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
  if (!r.ok){ el.onclick = null; el.innerHTML = UI.vazio({ titulo:r.data?.status === 'nao_encontrado' ? 'Não achei este pedido' : 'O pedido não abriu', texto:PEDIDO.motivo(r.data, r.error, 'Não consegui ler o pedido'),
      acaoHtml:r.falta || r.data?.status === 'nao_encontrado' ? '<a class="btn ghost" href="#/pedidos/meus" data-fecha="">Ver os meus pedidos</a>' : '<button type="button" class="btn ghost" data-dec="recarregar">Tentar de novo</button>' });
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
  const pede = `${PEDIDO.primeiro(p.para)} pede ${i ? titulo : (p.servico?.nome || 'algo').toLowerCase()}`;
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
    po.refazer ? `<a class="btn solid" href="#/pedidos/novo/${esc(p.servico?.chave || 'acesso')}${i ? '/' + esc(i.chave || i.id) : ''}?refaz=${esc(p.protocolo)}">Refazer o pedido</a>` : '',
    po.cobrar && (p.atrasado || Date.now() - new Date(PEDIDO.desde(p)) > 864e5) ? '<button type="button" class="btn ghost" data-dec="cobrar">Cobrar uma resposta</button>' : p.cobrar_em && new Date(p.cobrar_em) > Date.now() && PEDIDO.meu(p) && p.estado === 'em_aprovacao' ? `<span class="dec-nota">Você já cobrou. Dá para cobrar de novo ${esc(PEDIDO.ate(p.cobrar_em))}.</span>` : '',
    po.renovar && p.concessao?.vence_em && new Date(p.concessao.vence_em) - Date.now() < 30 * 864e5 ? `<a class="btn ghost" href="#/pedidos/novo/acesso/${esc(i.chave || i.id)}">Pedir mais tempo</a>` : ''].filter(Boolean).join('');
  const parou = ['recusado', 'cancelado', 'expirado'].includes(p.estado);
  const agora = `<section class="n-superficie ${parou ? '' : 'luz '}dec-agora" aria-live="polite">
      <div class="dec-agora-tx">${ag.pessoa ? UI.retrato(ag.pessoa, 'g') : ''}<div><h2>${esc(ag.titulo)}</h2><p>${esc(ag.texto)}</p></div>${acoes ? `<div class="n-acoes">${acoes}</div>` : ''}</div>
      ${p.resposta && parou ? `<blockquote class="n-miolo dec-fala">${esc(p.resposta)}</blockquote>` : ''}
      ${caminho}${(p.etapas || []).flatMap(e => e.troca || []).map(t => `<p class="dec-nota">${esc(t.de.nome)} está fora até ${esc(PEDIDO.ate(t.ate, true))}; quem decide é ${esc(PEDIDO.nomes(t.por))}.</p>`).join('')}</section>`;

  /* quem pediu e foi perguntado responde aqui */
  const responder = po.responder ? UI.secao({ titulo:'A pergunta', corpoHtml:`<blockquote class="n-miolo dec-fala">${esc(p.precisa_resposta || '')}</blockquote>
      <div class="dec-resp">${UI.campo({ id:'dec-resposta', rotulo:'A sua resposta', linhas:3 })}<div class="n-acoes"><button type="button" class="btn solid" data-dec="responder" data-envia>Responder</button></div></div>` }) : '';

  /* o pedido em si. Quem decide pode reduzir o nível e o prazo ali mesmo. */
  const decide = po.decidir, naoSei = !!p.dados?.nao_sei, nivelIx = i ? (i.niveis || []).findIndex(n => n.chave === p.nivel) : -1, nv = (i?.niveis || [])[nivelIx];
  const prazos = [...new Set([7, 30, 60, 90, 180, 365].filter(n => p.dias == null || n < p.dias).concat(p.dias ?? []))];
  const oque = i ? `<div class="n-miolo dec-oque">${PEDIDO.icone(p)}<div><b>${esc(i.pai ? `${i.pai.nome}, ${i.nome}` : i.nome)}</b>${etiqueta}
        <small>${esc(naoSei ? 'Não sabe qual. ' : '')}${esc(nv ? `${nv.nome}${nv.descricao ? ': ' + nv.descricao.charAt(0).toLowerCase() + nv.descricao.slice(1) : ''}` : p.nivel_nome || '')}</small></div></div>
      ${naoSei ? `<div class="dec-porque"><h3>Como descreveu</h3><p>${esc(p.dados.descricao || '')}</p></div>` : ''}
      ${decide && naoSei ? UI.opcoes({ nome:'dec-item', rotulo:'Qual é o certo?', itens:(x?.filhos || []).map(f => ({ valor:f.id, nome:f.nome, detalhe:f.descricao || '' })) }) + '<p class="n-erro dec-qual-er" id="dec-item-er" role="alert"></p>' : ''}
      ${decide && (nivelIx > 0 || prazos.length > 1) ? `<div class="dec-ajuste">${nivelIx > 0 ? UI.campo({ id:'dec-nivel', rotulo:'Nível', valor:p.nivel, opcoes:i.niveis.slice(0, nivelIx + 1).map(n => [n.chave, n.nome]).reverse() }) : ''}${prazos.length > 1 ? UI.campo({ id:'dec-dias', rotulo:'Vale por', valor:p.dias ?? '', opcoes:prazos.sort((a, b) => b - a).map(n => [n, PEDIDO.dias(n)]) }) : ''}
        <p class="n-ajuda">Dá para reduzir o que foi pedido, nunca aumentar.</p></div>`
      : op.pagina || po.conceder ? '' : UI.pares([['Vale por', esc(p.concessao?.vence_em ? `${PEDIDO.dias(p.dias)}, até ${PEDIDO.ate(p.concessao.vence_em, true)}` : PEDIDO.dias(p.dias))]])}` : '';
  const texto = naoSei ? p.motivo : p.motivo && p.motivo !== p.dados?.descricao && p.motivo !== p.dados?.tema ? p.motivo : p.motivo && !PEDIDO.dados(p).length ? p.motivo : '';
  const linhas = PEDIDO.dados(p).filter(([k]) => !(naoSei && k === 'Descrição'));
  const pedido = UI.secao({ titulo:gestor ? (i ? 'O que pede' : p.servico?.nome || 'O pedido') : 'O que você pediu', corpoHtml:`${oque}
      ${texto ? `<div class="dec-porque"><h3>${i ? 'Para quê' : 'Motivo'}</h3><p>${esc(texto)}</p></div>` : ''}
      ${linhas.length ? UI.pares(linhas) : ''}
      ${gestor && PEDIDO.andando(p) ? (p.alertas || []).filter(a => !(naoSei && /não sabe qual/.test(a))).map(a => UI.nota('atencao', esc(a))).join('') : ''}` });

  /* a lista de verificação de quem libera no sistema de fora */
  const correio = state.membros.find(g => g.registro === p.para?.registro)?.email_nro, copia = v => `<span class="dec-conta"><code class="n-cod">${esc(v)}</code><button type="button" class="btn mini ghost" data-dec="copiar" data-v="${esc(v)}" aria-label="Copiar ${esc(v)}">Copiar</button></span>`;
  const cta = x?.conta_externa, ondeN = i?.pai?.nome || i?.nome || '';
  const liberar = po.conceder ? UI.secao({ titulo:`O que fazer em ${ondeN}`, acaoHtml:i?.url ? `<a href="${esc(i.url)}" target="_blank" rel="noopener">Abrir ${esc(ondeN)}</a>` : '', corpoHtml:`
      <div class="dec-tarefas">${(p.concessao?.tarefas || []).map((t, k) => `<label class="dec-tf"><input type="checkbox" class="dec-tarefa" value="${k}"${m.tarefas[k] ? ' checked' : ''}><span>${esc(t.texto)}</span></label>`).join('') || '<p class="n-ajuda">Nada a fazer fora do portal.</p>'}</div>
      ${UI.pares([['Pessoa', esc(p.para?.nome)], correio ? ['E-mail', copia(correio)] : null, ['Nível aprovado', esc(p.nivel_nome || '')], ['Vale até', p.concessao?.vence_em ? esc(PEDIDO.ate(p.concessao.vence_em, true)) : 'Sem data para acabar'],
        cta ? [`Conta no ${cta.provedor === 'github' ? 'GitHub' : 'Google'}`, cta.identificador ? copia(cta.identificador) : 'A pessoa ainda não disse qual é. Pergunte na conversa.'] : null])}
      ${UI.campo({ id:'dec-prova', rotulo:'Comprovante', opcional:true, valor:p.concessao?.comprovante || '', ajuda:'O link do convite, o número do chamado ou o que ajudar a achar isto depois. Fica no registro.' })}` }) : '';

  /* depois de concedido: como entrar e o que ficou registrado */
  const concedeu = (p.eventos || []).findLast(e => e.tipo === 'concedeu');
  const entrar = p.estado === 'concluido' && i ? UI.secao({ titulo:PEDIDO.meu(p) ? (p.instrucoes ? 'Como entrar' : 'O seu acesso') : 'O que ficou registrado', corpoHtml:`${p.instrucoes && PEDIDO.meu(p) ? `<p class="dec-instr">${esc(p.instrucoes)}</p>` : ''}
      ${UI.pares([['Nível', esc(p.nivel_nome || '')], ['Vale até', p.concessao?.vence_em ? esc(PEDIDO.ate(p.concessao.vence_em, true)) : 'Sem data para acabar'], ['Liberado por', concedeu?.autor ? `${esc(concedeu.autor.nome)}, ${esc(UI.quando(concedeu.criado_em))}` : 'O próprio portal, na hora'], p.concessao?.comprovante ? ['Comprovante', /^https?:\/\//.test(p.concessao.comprovante) ? `<a class="ir" href="${esc(p.concessao.comprovante)}" target="_blank" rel="noopener">${esc(p.concessao.comprovante)}</a>` : esc(p.concessao.comprovante)] : null])}
      <div class="n-acoes dec-links">${PEDIDO.meu(p) ? '<a class="ir" href="#/acessos">Ver os meus acessos</a>' : `<a class="ir" href="#/acessos/sistemas/${esc(i.chave || i.id)}">Quem usa ${esc(i.nome)}</a>`}</div>` }) : '';

  /* o que pesa na decisão */
  const fato = (ic, html) => `<li>${UI.ic(ic, 'p')}<span>${html}</span></li>`, ant = (x?.anteriores || []);
  const contexto = x && (po.decidir || gestor) && !po.conceder && i ? UI.secao({ titulo:'O que pesa', corpoHtml:`<ul class="dec-fatos">
      ${x.perfis?.filter(f => f.da_este).map(f => fato('visto', `O perfil ${esc(f.nome)} já dá este acesso.`)).join('') || ''}
      ${fato('pessoas', x.outros_do_grupo ? `${x.outros_do_grupo === 1 ? 'Uma pessoa' : `${x.outros_do_grupo} pessoas`} do mesmo grupo já ${x.outros_do_grupo === 1 ? 'usa' : 'usam'}; ao todo, ${x.usam}.` : x.usam ? `${x.usam === 1 ? 'Uma pessoa usa' : `${x.usam} pessoas usam`}, nenhuma do mesmo grupo.` : 'Ninguém usa ainda.')}
      ${ant.map(a => fato(a.estado === 'recusado' ? 'fechar' : 'historico', `<a class="ir" href="#/pedidos/${esc(a.protocolo)}" data-fecha="">${{ recusado:'Recusado', concluido:'Concedido', cancelado:'Cancelado', expirado:'Encerrado sem resposta' }[a.estado] || 'Pedido'}</a> ${esc(UI.quando(a.criado_em))}${a.por ? ` por ${esc(a.por.nome)}` : ''}${a.nota ? `: <q>${esc(a.nota)}</q>` : ''}`)).join('') || fato('historico', 'Nunca tinha pedido isto.')}
      ${x.gestor && !op.pagina ? fato('organograma', `Gestor: ${esc(x.gestor.nome)}`) : ''}</ul>
      ${x.acessos_atuais?.length ? `<details class="dec-atuais"><summary>${x.acessos_atuais.length === 1 ? 'Já tem um acesso' : `Já tem ${x.acessos_atuais.length} acessos`}</summary>${UI.pares(x.acessos_atuais.map(a => [a.item?.nome || '', `${esc(a.nivel_nome || '')}${a.vence_em ? `, até ${esc(UI.dataCurta(a.vence_em))}` : ''}`]))}</details>` : ''}` }) : '';

  const VERBO = { criou:'pediu', aprovou:'aprovou', recusou:'recusou', pediu_info:'perguntou', respondeu:'respondeu', comentou:'comentou', assumiu:'ficou com o pedido', encaminhou:'passou adiante', cobrou:'cobrou uma resposta', concedeu:'liberou o acesso', cancelou:'cancelou', venceu:'encerrou por falta de resposta', falhou:'não conseguiu liberar' };
  const ICO = { concedeu:'visto', venceu:'relogio', cancelou:'fechar', falhou:'alerta' };
  const linha = e => { const d = e.dados || {}, reduziu = d.antes && d.depois ? `, reduzindo para ${esc([d.antes.nivel !== d.depois.nivel && (i?.niveis || []).find(n => n.chave === d.depois.nivel)?.nome, d.antes.dias !== d.depois.dias && PEDIDO.dias(d.depois.dias)].filter(Boolean).join(' e '))}` : '';
    return { autor:e.autor, icone:ICO[e.tipo] || 'registro', quando:e.criado_em, fala:e.texto && !['criou', 'concedeu'].includes(e.tipo) && !(op.pagina && [p.resposta, p.precisa_resposta].includes(e.texto)) ? e.texto : '', textoHtml:`<b>${esc(e.autor ? (e.autor.registro === PEDIDO.eu() ? 'Você' : e.autor.nome) : 'O portal')}</b> ${VERBO[e.tipo] || esc(e.tipo)}${reduziu}${d.para?.nome ? `, para ${esc(d.para.nome)}` : ''}${e.via_conector ? `, por ${esc(e.via_conector)}` : ''}` }; };
  const conversa = UI.secao({ titulo:'O que aconteceu', corpoHtml:`${UI.tempo((p.eventos || []).slice().sort((a, b) => String(a.criado_em).localeCompare(String(b.criado_em)) || a.id - b.id).map(linha))}
      ${po.comentar && !po.responder ? `<div class="dec-coment"><label class="sr" for="dec-com">Comentário</label><textarea id="dec-com" rows="1" placeholder="Escrever para quem está no pedido"></textarea><button type="button" class="btn ghost" data-dec="comentar" data-envia>Enviar</button><p class="n-erro" id="dec-com-er"></p></div>` : ''}` });

  /* a ficha do pedido, ao lado */
  const ficha = UI.secao({ titulo:'Ficha', corpoHtml:`${UI.pares([i ? ['Prazo pedido', esc(PEDIDO.dias(p.dias))] : null, ['Protocolo', `<span class="n-cod">${esc(p.protocolo)}</span>`], ['Pedido', esc(UI.quando(p.criado_em))],
      p.de?.registro !== p.para?.registro ? ['Quem abriu', esc(p.de?.nome)] : null, p.atendente ? ['Quem atende', esc(p.atendente.nome)] : null, p.fluxo ? ['Caminho', `<a class="ir" href="#/pedidos/fluxos/${esc(p.fluxo.id)}">${esc(p.fluxo.nome)}</a>`] : null, p.refaz ? ['Refaz', `<a class="ir n-cod" href="#/pedidos/${esc(p.refaz)}">${esc(p.refaz)}</a>`] : null])}
      ${po.cancelar || po.assumir ? `<div class="n-acoes dec-links">${po.assumir ? '<button type="button" class="btn ghost" data-dec="assumir">Ficar com este pedido</button>' : ''}${po.cancelar ? '<button type="button" class="btn perigo" data-dec="cancelar">Cancelar o pedido</button>' : ''}</div>` : ''}` });
  const pessoa = gestor ? UI.secao({ titulo:'Quem pede', corpoHtml:`${UI.pessoa(p.para, p.para?.cargo)}${UI.pares([x?.gestor ? ['Gestor', esc(x.gestor.nome)] : null, x?.na_equipe_desde ? ['Na equipe desde', esc(UI.data(x.na_equipe_desde)?.toLocaleDateString('pt-BR', { month:'long', year:'numeric' }))] : null, x?.grupos?.length ? ['Grupos', esc(x.grupos.join(', '))] : null])}<div class="n-acoes dec-links"><a class="ir" href="#/pessoas/${esc(p.para?.registro)}">Abrir a ficha</a></div>` }) : '';
  return { aviso:m.aviso ? UI.nota('ok', esc(m.aviso)) : '', topo, agora, responder, pedido, liberar, entrar, contexto, conversa, ficha, pessoa, caminho:`<section class="n-secao dec-cam"><div class="n-secao-topo"><h2>Por onde passa</h2></div>${UI.caminho(PEDIDO.etapas(p), null, { dePe:true })}</section>` };
}

/* ---------- a barra: o que dá para fazer agora ---------- */
function decBarra(m){
  const b = m.el.querySelector('.dec-barra'); if (!b) return;
  const { p, op } = m, po = p.posso || {}, falta = m.tarefas.filter(t => !t).length, quem = PEDIDO.primeiro(p.para);
  let h = '';
  if (m.modo === 'recusar' || m.modo === 'pedir_info'){ const rec = m.modo === 'recusar';
    h = `<div class="dec-escreve">${UI.campo({ id:'dec-nota', rotulo:rec ? 'Por que não, e o que mudaria a resposta?' : `O que você precisa saber?`, linhas:3, ajuda:rec ? `${quem} vai ler e pode refazer o pedido a partir daqui.` : `O prazo para enquanto ${quem} não responde.` })}
      <div class="n-acoes"><button type="button" class="btn" data-dec="voltar">Voltar</button><button type="button" class="btn ${rec ? 'perigo solid' : 'solid'}" data-dec="${rec ? 'recusar-ok' : 'pedir_info-ok'}" data-envia>${rec ? 'Recusar o pedido' : 'Enviar a pergunta'}</button></div></div>`; }
  else if (m.modo === 'encaminhar'){ const gente = state.membros.filter(g => ['Ativo', 'Sob demanda'].includes(g.status) && ![p.de?.registro, p.para?.registro, PEDIDO.eu()].includes(g.registro)).sort((a, c) => a.nome.localeCompare(c.nome, 'pt'));
    h = `<div class="dec-escreve">${UI.campo({ id:'dec-para', rotulo:'Quem decide no seu lugar?', opcoes:[['', 'Escolha uma pessoa'], ...gente.map(g => [g.registro, g.nome])] })}${UI.campo({ id:'dec-nota', rotulo:'Recado', opcional:true, linhas:2 })}
      <div class="n-acoes"><button type="button" class="btn" data-dec="voltar">Voltar</button><button type="button" class="btn solid" data-dec="encaminhar-ok" data-envia>Passar adiante</button></div></div>`; }
  else if (po.decidir) h = `<p>${PEDIDO.comigo(p) ? esc(p.vence_em ? maiuscula(UI.prazo(p.vence_em)) : '') : `Está com ${esc(PEDIDO.nomes(p.com))}, e você também pode decidir.`}</p>
      <div class="n-acoes dir"><button type="button" class="n-bic" data-dec="mais" aria-label="Mais opções" aria-haspopup="menu">${UI.ic('opcoes')}</button><button type="button" class="btn perigo" data-dec="recusar">Recusar</button><button type="button" class="btn ghost" data-dec="pedir_info">Perguntar</button><button type="button" class="btn confirma" data-dec="aprovar">Aprovar</button></div>`;
  else if (po.conceder) h = `<p>${falta ? (falta === 1 ? 'Falta uma tarefa.' : `Faltam ${falta} tarefas.`) : 'Tudo feito. O acesso passa a valer agora.'}</p>
      <div class="n-acoes dir">${po.assumir ? '<button type="button" class="btn" data-dec="assumir">Ficar com este</button>' : ''}${falta && falta < m.tarefas.length ? '<button type="button" class="btn ghost" data-dec="guardar">Guardar o que fiz</button>' : ''}<button type="button" class="btn confirma" data-dec="conceder"${falta ? ' disabled' : ''}>Conceder acesso</button></div>`;
  else if (!op.pagina && p.protocolo) h = `<div class="n-acoes"><a class="btn ghost" href="#/pedidos/${esc(p.protocolo)}" data-fecha="">Abrir o pedido</a></div>`;
  const tinha = b.contains(document.activeElement); b.hidden = !h; b.classList.toggle('escrevendo', !!m.modo); b.innerHTML = h;
  if (m.modo) b.querySelector('textarea,select')?.focus(); else if (tinha) b.querySelector('.btn')?.focus();
}

/* ---------- os atos ---------- */
async function decAgir(m, acao, bt){
  const { p, el } = m, v = id => (el.querySelector('#' + id)?.value || '').trim();
  const conta = (decisao, d) => m.aoDecidir?.({ protocolo:p.protocolo, id:p.id, decisao, estado:d?.estado || p.estado, proxima:d?.proxima || null });
  const reler = () => desenharDecisao(el, p.protocolo, m.aoDecidir, m.op);
  /* deu errado: diz o motivo; se outra pessoa decidiu antes, mostra o pedido como ficou */
  const errou = (r, campo) => { const t = PEDIDO.motivo(r.data, r.error); if (r.data?.status === 'invalido' && campo && el.querySelector('#' + campo)) return UI.erroNoCampo(campo, t); if (['ja_decidida', 'encerrado', 'sem_permissao'].includes(r.data?.status)) toast(t, true); else { m.erro = r.data?.status === 'precisa_aal2' ? `Decidir isto pede a segunda etapa do login. <a class="ir" href="#/conta/seguranca">Confirmar que é você</a>` : esc(t); if (!erroNaBarra()) toast(t, true); } if (['ja_decidida', 'encerrado', 'sem_permissao'].includes(r.data?.status)) reler(); };
  const erroNaBarra = () => { const b = el.querySelector('.dec-barra'); if (!b || b.hidden) return false; b.querySelector('.dec-erro')?.remove(); b.insertAdjacentHTML('afterbegin', `<p class="dec-erro" role="alert">${m.erro}</p>`); return true; };
  const decidir = async (decisao, extra) => NRO.ocupado(bt, async () => { const r = await PEDIDO.chamar('pedido_decidir', { p:{ id:p.id, etapa:p.etapa?.chave, decisao, ...extra } }); if (!r.ok) return errou(r, 'dec-nota'); conta(decisao, r.data); decFim(m, decisao, r.data); });
  if (acao === 'voltar'){ m.modo = null; return decBarra(m); }
  if (['recusar', 'pedir_info', 'encaminhar'].includes(acao)){ m.modo = acao; return decBarra(m); }
  if (acao === 'mais') return NRO.menu(bt, [{ texto:'Passar para outra pessoa', icone:'enviar', fazer:() => decAgir(m, 'encaminhar') }, p.posso?.assumir && { texto:'Ficar com este pedido', icone:'pessoa-visto', fazer:() => decAgir(m, 'assumir') }, !m.op.pagina && { texto:'Abrir em tela cheia', icone:'expandir', fazer:() => { m.op.folha?.close(); location.hash = '#/pedidos/' + p.protocolo; } }].filter(Boolean));
  if (acao === 'aprovar'){ const extra = {}, n = v('dec-nivel'), d = v('dec-dias');
    if (p.dados?.nao_sei){ const c = el.querySelector('[name="dec-item"]:checked'); if (!c){ const er = el.querySelector('#dec-item-er'); if (er) er.textContent = `Escolha qual antes de aprovar: ${PEDIDO.primeiro(p.para)} não sabia o nome.`; const um = el.querySelector('[name="dec-item"]'); um?.focus({ preventScroll:true }); return um?.closest('.n-item,label,div')?.scrollIntoView({ block:'center' }); } extra.item_id = c.value; }
    if (n && n !== p.nivel) extra.nivel = n; if (d && +d !== p.dias) extra.dias = +d; return decidir('aprovar', extra); }
  if (acao === 'recusar-ok' || acao === 'pedir_info-ok'){ const nota = v('dec-nota'), rec = acao === 'recusar-ok'; if (nota.length < 3) return UI.erroNoCampo('dec-nota', rec ? 'Escreva o motivo: a pessoa vai ler.' : 'Escreva a pergunta.'); return decidir(rec ? 'recusar' : 'pedir_info', { nota }); }
  if (acao === 'encaminhar-ok'){ const para = v('dec-para'); if (!para) return UI.erroNoCampo('dec-para', 'Escolha quem vai decidir.'); return decidir('encaminhar', { para:+para, nota:v('dec-nota') || null }); }
  if (acao === 'conceder' || acao === 'guardar') return NRO.ocupado(bt, async () => { const parcial = acao === 'guardar', r = await PEDIDO.chamar('pedido_conceder', { p:{ id:p.id, tarefas:(p.concessao?.tarefas || []).map((t, k) => ({ texto:t.texto, feito:!!m.tarefas[k] })), nota:v('dec-prova') || null, ...(parcial ? { parcial:true } : {}) } });
    if (!r.ok) return errou(r); if (parcial){ toast(r.data.faltam === 1 ? 'Guardado. Falta uma tarefa.' : `Guardado. Faltam ${r.data.faltam} tarefas.`); return conta('guardar', r.data); } conta('conceder', r.data); decFim(m, 'conceder', r.data); });
  if (acao === 'responder' || acao === 'comentar'){ const c = acao === 'responder' ? 'dec-resposta' : 'dec-com', t = v(c); if (t.length < 2) return UI.erroNoCampo(c, 'Escreva alguma coisa antes de enviar.');
    return NRO.ocupado(bt, async () => { const r = await PEDIDO.chamar(acao === 'responder' ? 'pedido_responder' : 'pedido_comentar', { p:{ id:p.id, texto:t } }); if (!r.ok) return errou(r, c); toast(acao === 'responder' ? 'Resposta enviada. O pedido voltou a andar.' : 'Comentário enviado.'); conta(acao, r.data); await reler(); }); }
  if (acao === 'copiar') return copiar(bt.dataset.v);
  const SIMPLES = { cobrar:['pedido_cobrar', `Cobrança enviada para ${PEDIDO.nomes(p.com)}.`], assumir:['pedido_assumir', 'O pedido está com você.'], cancelar:['pedido_cancelar', 'Pedido cancelado.'] }[acao]; if (!SIMPLES) return;
  if (acao === 'cancelar' && !await NRO.perguntar({ titulo:'Cancelar este pedido?', texto:'Quem estava com ele é avisado. Você pode refazer depois, com o que já escreveu.', botao:'Cancelar o pedido', cancelar:'Manter o pedido', perigo:true })) return;
  return NRO.ocupado(bt, async () => { const r = await PEDIDO.chamar(SIMPLES[0], { p_id:p.id }); if (!r.ok) return errou(r); toast(SIMPLES[1]); conta(acao, r.data); await reler(); });
}

/* o que aconteceu depois da decisão, e o que vem agora */
async function decFim(m, decisao, d){
  const { p, el, op } = m, quem = PEDIDO.primeiro(p.para), prox = d?.proxima, item = p.item?.nome;
  const FRASE = { aprovar:['Pedido aprovado', prox ? `Agora ${PEDIDO.nomes(prox.pessoas)} decide. ${quem} acompanha pelo pedido.` : d?.estado === 'concedendo' ? `Falta liberar em ${p.item?.pai?.nome || item}. Só depois disso ${quem} entra.` : p.item ? `${quem} já entra em ${item}.` : `${quem} recebe o aviso agora.`],
    recusar:['Pedido recusado', `${quem} recebe o motivo e pode refazer o pedido.`], pedir_info:['Pergunta enviada', `O prazo fica parado. O pedido volta para você quando ${quem} responder.`], encaminhar:['Pedido passado adiante', `Agora ${PEDIDO.nomes(prox?.pessoas)} decide.`],
    conceder:['Acesso concedido', `${quem} já entra em ${item}${d?.vence_em ? `, até ${PEDIDO.ate(d.vence_em, true)}` : ''}, e recebeu as instruções.`] }[decisao];
  /* quem aprova e também libera continua no mesmo lugar */
  if (decisao === 'aprovar' && d?.estado === 'concedendo'){ const r = await PEDIDO.chamar('pedido_ver', { p_protocolo:p.protocolo }); if (r.ok && r.data.pedido.posso?.conceder && PEDIDO.comigo(r.data.pedido)){ m.p = r.data.pedido; m.modo = null; m.tarefas = (m.p.concessao?.tarefas || []).map(t => !!t.feito); m.redesenhar('Pedido aprovado. Agora é liberar o acesso, e isso também está com você.'); el.scrollTop = 0; return el.querySelector('.dec-tarefa')?.focus({ preventScroll:true }); } }
  if (op.pagina){ toast(FRASE[0] + '.'); return desenharDecisao(el, p.protocolo, m.aoDecidir, op); }
  if (op.folha){ const h = op.folha.querySelector('.n-folha-topo h2'); if (h) h.textContent = 'Pronto'; }
  el.innerHTML = `${UI.feito({ titulo:FRASE[0], texto:FRASE[1], acaoHtml:`${op.proximo ? '<button type="button" class="btn solid" data-dec="proximo">Próximo pedido</button>' : ''}<a class="btn ghost" href="#/pedidos/${esc(p.protocolo)}" data-fecha="">Ver o pedido</a>${op.folha ? '<button type="button" class="btn" data-fecha="">Fechar</button>' : ''}` })}`;
  el.querySelector('h1')?.focus({ preventScroll:true });
  el.onclick = ev => { if (ev.target.closest('[data-dec="proximo"]')) op.proximo(); };
}
