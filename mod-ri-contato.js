/* ============================================================
   RELAÇÕES INSTITUCIONAIS: UM CONTATO
     #/ri/<id>          a ficha: o próximo passo primeiro, depois a história
     #/ri/<id>/editar   o formulário
     #/ri/novo          o formulário, com os dados de um membro se for da equipe

   Desce pela rota (mod-ri.js) e usa de lá: RI, riCarregar, riCampoFichas,
   riConferir, riRecusou, riRelacaoModal, riInteracaoModal.
   ============================================================ */
const RI_VOLTAR = ['Conexões', '#/ri/conexoes'];
const RI_SINAL = { positiva:'Positiva', neutra:'Neutra', negativa:'Negativa' };
const RI_FORCA = ['', 'Fraca', 'Ocasional', 'Regular', 'Forte', 'Muito forte'];
const riSemContato = () => { $('#main').innerHTML = UI.cab({ titulo:'Contato', voltar:RI_VOLTAR })
  + UI.vazio({ titulo:'Contato não encontrado.', texto:'O link pode estar errado ou o contato foi excluído.', acaoHtml:'<a class="btn ghost" href="#/ri/tabela">Abrir contatos</a>' }); };

/* ---------- a ficha de uma pessoa ou organização ---------- */
async function riFicha(id){
  const aqui = $('#ri-ficha')?.dataset.id === String(id) ? () => location.hash === '#/ri/' + id : riEspera(UI.cab({ titulo:'Contato', voltar:RI_VOLTAR }));
  let data;
  try {
    const [, r] = await Promise.all([riCarregar(), sb.rpc('ri_contato_ler', { p_id:id })]);
    if (!aqui()) return;
    if (r.data?.status === 'nao_encontrado') return riSemContato();
    if (r.error || r.data?.status !== 'ok') return riFalhou(r.error, r.data);
    data = r.data;
  } catch(e){ return aqui() && riFalhou(e); }
  const c = data.contato, org = c.natureza === 'organizacao', nome = x => RI.porId.get(x)?.nome || 'Contato excluído';
  const editar = (dados, rotulo) => `<button type="button" class="n-bic" ${dados} aria-label="${esc(rotulo)}">${UI.ic('editar')}</button>`;
  const historico = data.interacoes.slice().sort((a, b) => b.data.localeCompare(a.data));

  const principal = UI.secao({ id:'ri-passo-atual', titulo:'Próximo passo', corpoHtml:c.proximo_passo
      ? `<div class="ri-passo"><p>${esc(c.proximo_passo)}</p>${c.proximo_em ? riQuando(c.proximo_em) : '<span class="n-ajuda">sem prazo</span>'}</div>${c.responsavel_nome ? `<p class="n-ajuda">Com ${esc(c.responsavel_nome)}</p>` : ''}`
      : `<div class="ri-passo">${riNada('Nenhum próximo passo combinado.')}<a class="btn ghost mini" href="#/ri/${id}/editar">Definir próximo passo</a></div>` })
    + UI.secao({ titulo:'Histórico', id:'ri-historico', corpoHtml:historico.length ? `<ol class="n-tempo">${historico.map(i => { const outros = i.contatos.filter(x => x !== id);
        return `<li>${UI.retrato({ nome:i.autor_nome })}<div><div class="ri-tempo-cab"><p><b>${esc(riRot(RI_INTER, i.tipo))}</b>${i.autor_nome ? ` com ${esc(i.autor_nome)}` : ''} <time datetime="${esc(i.data)}">${esc(UI.dataCurta(i.data))}</time></p>${editar(`data-inter="${i.id}"`, `Editar a interação de ${UI.dataCurta(i.data)}`)}</div>
          <div class="fala">${esc(i.resumo)}</div>${outros.length || i.missao ? `<p class="n-ajuda">${[outros.length ? `Também ${outros.length === 1 ? 'participou' : 'participaram'}: ${outros.map(x => `<a href="#/ri/${x}">${esc(nome(x))}</a>`).join(', ')}` : '', i.missao ? `Missão: <a href="#/ri/missoes/${i.missao_id}">${esc(i.missao)}</a>` : ''].filter(Boolean).join('. ')}</p>` : ''}</div></li>`; }).join('')}</ol>`
      : riNada('Nenhuma interação registrada.') })
    + UI.secao({ titulo:'Relações', id:'ri-relacoes', acaoHtml:'<button type="button" class="btn ghost mini" id="ri-f-rel">Nova relação</button>', corpoHtml:UI.lista(data.relacoes.map(r => { const o = r.a === id ? r.b : r.a, oc = RI.porId.get(o) || {};
        return UI.item({ href:'#/ri/' + o, quebra:true, iconeHtml:riBola(oc), titulo:nome(o), detalhe:r.tags.join(', ') || r.nota || '', fimHtml:`<span class="n-tag ri-sinal ${esc(r.sinal)}">${RI_SINAL[r.sinal] || ''}</span>${UI.medida(r.forca, 5, RI_FORCA[r.forca] || '')}${editar(`data-rel="${r.id}"`, `Editar a relação com ${nome(o)}`)}` }); }),
      riNada('Nenhuma relação registrada.')) })
    + (org ? UI.secao({ titulo:'Pessoas da organização', corpoHtml:UI.lista(data.membros.map(m => UI.item({ href:'#/ri/' + m.id, iconeHtml:UI.retrato(m), titulo:m.nome, detalhe:m.cargo || '' })), riNada('Nenhuma pessoa vinculada.')) }) : '')
    + (data.missoes.length ? UI.secao({ titulo:'Missões', corpoHtml:UI.lista(data.missoes.map(e => UI.item({ href:'#/ri/missoes/' + e.id, iconeHtml:UI.quadro('evento'), titulo:e.nome, detalhe:[e.inicio && UI.dataCurta(e.inicio), e.local].filter(Boolean).join(', '), fimHtml:UI.estado(RI_EV_ESTADO[e.status], riRot(RI_EV_STATUS, e.status)) }))) }) : '')
    + (c.notas ? UI.secao({ titulo:'Notas', corpoHtml:`<p class="ri-prosa">${esc(c.notas)}</p>` }) : '');

  const lateral = UI.secao({ titulo:'Dados', corpoHtml:(c.resumo ? `<p class="ri-prosa ri-resumo">${esc(c.resumo)}</p>` : '') + UI.pares([
      ['Função', `<span class="ri-nome">${riBola(c)}<span>${esc(riRot(RI_FUNCOES, c.funcao))}</span></span>`],
      [org ? 'Tipo' : 'Cargo', esc(c.cargo || '')], !org && c.organizacao_id ? ['Organização', `<a href="#/ri/${c.organizacao_id}">${esc(c.organizacao)}</a>`] : null,
      ['Proximidade', UI.medida(c.proximidade, 5, RI_PROX[c.proximidade] || '')], ['Influência', c.influencia ? UI.medida(c.influencia, 5, `${c.influencia} de 5`) : ''], ['Interesse', c.interesse ? UI.medida(c.interesse, 5, `${c.interesse} de 5`) : ''],
      ['Conexões', String(RI.grau.get(id) || 0)], ['Responsável', esc(c.responsavel_nome || '')], ['Cidade', esc(c.cidade || '')], ['Origem', esc(c.origem || '')],
      ['Temas', (c.tags || []).map(t => `<span class="n-tag">${esc(t)}</span>`).join(' ')],
      ['Atualizado', `${esc(UI.quando(c.atualizado_em))}${c.atualizado_por_nome ? ', por ' + esc(c.atualizado_por_nome) : ''}`]]) })
    + (c.canais?.length ? UI.secao({ titulo:'Canais', corpoHtml:UI.lista(c.canais.map(k => UI.item({ quebra:false, tituloHtml:riCanalLink(k), detalhe:riRot(RI_CANAIS, k.tipo), fimHtml:`<button type="button" class="n-bic" data-copiar="${esc(k.valor)}" aria-label="Copiar ${esc(riRot(RI_CANAIS, k.tipo).toLowerCase())}">${UI.ic('copiar')}</button>` }))) }) : '');

  $('#main').innerHTML = UI.cab({ titulo:c.nome, voltar:RI_VOLTAR,
      meta:[UI.estado(RI_ESTADO[c.estagio], riRot(RI_ESTAGIOS, c.estagio)), !org && c.organizacao ? `<span>${esc(c.organizacao)}</span>` : '', c.ultima_interacao ? `<span>Última conversa ${esc(UI.quando(c.ultima_interacao))}</span>` : '', c.ativo ? '' : '<span class="n-tag">Inativo</span>'].filter(Boolean),
      acoes:[`<a class="btn ghost" href="#/ri/${id}/editar" id="ri-editar">Editar</a>`, '<button type="button" class="btn solid" id="ri-f-inter">Registrar interação</button>'] })
    + `<div class="n-objeto" id="ri-ficha" data-id="${id}"><div>${principal}</div><aside class="n-lateral">${lateral}</aside></div>`;
  $('#ri-f-inter').addEventListener('click', () => riInteracaoModal([id]));
  $('#ri-f-rel').addEventListener('click', () => riEscolherPar(id));
  $('#ri-ficha').addEventListener('click', e => {
    const i = e.target.closest('[data-inter]'), r = e.target.closest('[data-rel]'), k = e.target.closest('[data-copiar]');
    if (i) riInteracaoModal(null, data.interacoes.find(x => x.id === +i.dataset.inter));
    else if (r) riRelacaoModal(null, null, +r.dataset.rel);
    else if (k){ navigator.clipboard?.writeText(k.dataset.copiar); toast('Copiado.'); }
  });
}
const riMembroRotulo = m => `${m.nome} (${String(m.registro).padStart(3, '0')})`;
function riCanalLink(k){
  const v = esc(k.valor);
  if (k.tipo === 'email') return `<a href="mailto:${v}">${v}</a>`;
  if (k.tipo === 'telefone') return `<a href="tel:${esc(k.valor.replace(/[^\d+]/g, ''))}">${v}</a>`;
  if (/^https?:\/\//i.test(k.valor)) return `<a href="${v}" target="_blank" rel="noopener">${v}</a>`;
  return v;
}
/* a relação a partir da ficha: escolher o outro lado */
function riEscolherPar(id){
  const opcoes = riPorNome(RI.d.contatos.filter(c => c.id !== id));
  let par = null;
  riJanela({ titulo:'Nova relação', botao:'Continuar', tamanho:'pequena',
    corpoHtml:UI.campo({ id:'ri-par', rotulo:'Com quem', exemplo:'Pessoa ou organização', extra:{ list:'ri-par-ops', autocomplete:'off' } }) + `<datalist id="ri-par-ops">${opcoes.map(c => `<option value="${esc(c.nome)}">`).join('')}</datalist>`,
    aoSalvar:async d => {
      par = opcoes.find(c => norm(c.nome) === norm(riV('ri-par')));
      if (!riConferir([['ri-par', !!par, 'Escolha um nome da lista.']])) return false;
      d.addEventListener('close', () => riRelacaoModal(id, par.id), { once:true });
    } });
}

/* ---------- o formulário de contato ---------- */
async function riFormulario(id){
  const titulo = id ? 'Editar contato' : 'Novo contato', voltar = id ? ['Ficha', '#/ri/' + id] : RI_VOLTAR;
  const aqui = riEspera(UI.cab({ titulo, voltar }));
  let c = { natureza:'pessoa', nome:'', cargo:'', organizacao_id:null, funcao:'stakeholder', proximidade:2, estagio:'identificado', influencia:null, interesse:null,
    tags:[], canais:[], cidade:'', resumo:'', notas:'', origem:'', responsavel:state.perfil?.registro || null, proximo_passo:'', proximo_em:null, ativo:true };
  try {
    const [, r] = await Promise.all([riCarregar(), id ? sb.rpc('ri_contato_ler', { p_id:id }) : null]);
    if (!aqui()) return;
    if (r?.data?.status === 'nao_encontrado') return riSemContato();
    if (r && (r.error || r.data?.status !== 'ok')) return riFalhou(r.error, r.data);
    if (r) c = r.data.contato;
  } catch(e){ return aqui() && riFalhou(e); }
  const orgs = riPorNome(RI.d.contatos.filter(o => o.natureza === 'organizacao' && o.id !== id));
  const escala = [['', 'Não informado'], ...[1, 2, 3, 4, 5].map(n => [n, `${n} de 5`])];
  const tags = new Set(c.tags || []); let canais = (c.canais || []).map(x => ({ ...x }));
  const ehOrg = c.natureza === 'organizacao', rotCargo = o => o ? 'Tipo' : 'Cargo';
  $('#main').innerHTML = UI.cab({ titulo, voltar, guia:id ? c.nome : '' }) + `
    <form class="ri-form" id="ri-form" novalidate>
      ${UI.secao({ titulo:'Identificação', corpoHtml:`
        <div class="fld"><span class="n-rot">Natureza</span>${UI.escolhas({ nome:'ri-nat', rotulo:'Natureza', valor:c.natureza, itens:[['pessoa', 'Pessoa'], ['organizacao', 'Organização']] })}</div>
        ${id ? '' : `<div id="ri-eq-fld"${ehOrg ? ' hidden' : ''}>${UI.campo({ id:'ri-eq', rotulo:'Membro da NRO', opcional:true, info:'Escolha um membro para preencher o nome, o cargo e o e-mail com os dados da ficha.', exemplo:'Nome ou registro', extra:{ list:'ri-eq-ops', autocomplete:'off' } })}
          <datalist id="ri-eq-ops">${riPorNome(state.membros || []).map(m => `<option value="${esc(riMembroRotulo(m))}">`).join('')}</datalist><p class="ri-eq-msg" id="ri-eq-msg" aria-live="polite"></p></div>`}
        <div class="form-grid">${UI.campo({ id:'ri-nome', rotulo:'Nome', valor:c.nome, extra:{ maxlength:160, autocomplete:'off' } })}
          ${UI.campo({ id:'ri-cargo', rotulo:rotCargo(ehOrg), opcional:true, valor:c.cargo, extra:{ maxlength:160 } })}
          <div id="ri-org-fld"${ehOrg ? ' hidden' : ''}>${UI.campo({ id:'ri-org', rotulo:'Organização', opcional:true, valor:c.organizacao_id, opcoes:[['', 'Nenhuma'], ...orgs.map(o => [o.id, o.nome])] })}</div>
          ${UI.campo({ id:'ri-cidade', rotulo:'Cidade', opcional:true, valor:c.cidade, extra:{ maxlength:120 } })}</div>
        ${UI.campo({ id:'ri-resumo', rotulo:'Resumo', opcional:true, info:'Quem é e por que importa para a NRO. Aparece no mapa.', linhas:2, valor:c.resumo, extra:{ maxlength:600 } })}` })}
      ${UI.secao({ titulo:'Relação com a NRO', corpoHtml:`<div class="form-grid tres">
        ${UI.campo({ id:'ri-funcao', rotulo:'Função', info:'O papel do contato para a NRO. É a cor do ponto no mapa.', valor:c.funcao, opcoes:RI_FUNCOES.map(x => [x[0], x[1]]) })}
        ${UI.campo({ id:'ri-estagio', rotulo:'Estágio', info:RI_ESTAGIOS.map(([, n, d]) => `${n}: ${d}`).join(' '), valor:c.estagio, opcoes:RI_ESTAGIOS.map(x => [x[0], x[1]]) })}
        ${UI.campo({ id:'ri-prox', rotulo:'Proximidade', info:'De 1, distante, a 5, aliado. É a opacidade do ponto no mapa.', valor:c.proximidade, opcoes:[1, 2, 3, 4, 5].map(n => [n, `${n}, ${RI_PROX[n].toLowerCase()}`]) })}
        ${UI.campo({ id:'ri-infl', rotulo:'Influência', opcional:true, info:'Quanto o contato pode afetar os objetivos da NRO, em decisão ou recursos.', valor:c.influencia, opcoes:escala })}
        ${UI.campo({ id:'ri-inter', rotulo:'Interesse', opcional:true, info:'Quanto o contato se interessa pelo trabalho da NRO.', valor:c.interesse, opcoes:escala })}
        ${UI.campo({ id:'ri-resp', rotulo:'Responsável', valor:c.responsavel, opcoes:[['', 'Ninguém'], ...RI.d.equipe.map(m => [m.registro, m.nome])] })}</div>
        ${riCampoFichas({ id:'ri-tag', rotulo:'Temas', opcional:true, exemplo:'Reabilitação', info:'Tecle Enter ou vírgula para incluir cada tema.' })}` })}
      ${UI.secao({ titulo:'Canais', acaoHtml:'<button type="button" class="btn ghost mini" id="ri-canal-mais">Incluir canal</button>', corpoHtml:'<div id="ri-canais"></div>' })}
      ${UI.secao({ titulo:'Acompanhamento', corpoHtml:`<div class="form-grid">
        ${UI.campo({ id:'ri-passo', rotulo:'Próximo passo', opcional:true, exemplo:'Enviar a proposta', valor:c.proximo_passo, extra:{ maxlength:300 } })}
        ${UI.campo({ id:'ri-passo-em', rotulo:'Prazo', opcional:true, tipo:'date', valor:c.proximo_em })}</div>
        ${UI.campo({ id:'ri-origem', rotulo:'Origem', opcional:true, info:'De onde veio o contato: quem indicou ou em qual evento. A LGPD garante à pessoa saber de onde vieram os dados dela.', valor:c.origem, extra:{ maxlength:300 } })}
        ${UI.campo({ id:'ri-notas', rotulo:'Notas', opcional:true, linhas:4, valor:c.notas, extra:{ maxlength:20000 } })}
        <div class="n-tit"><label class="check"><input type="checkbox" id="ri-ativo"${c.ativo ? ' checked' : ''}><span>Contato ativo</span></label>${UI.info('Inativo sai das listas e continua no banco.', 'Sobre contato ativo')}</div>` })}
      <p class="n-erro" id="ri-erro" role="alert"></p>
      <div class="n-acoes ri-form-pe">${id ? '<button type="button" class="btn perigo" id="ri-excluir">Excluir</button>' : ''}<a class="btn" href="${id ? '#/ri/' + id : '#/ri/conexoes'}">Cancelar</a><button class="btn solid" id="ri-salvar">Salvar</button></div>
    </form>`;
  const pintarCanais = () => { $('#ri-canais').innerHTML = canais.length ? canais.map((k, i) => `<div class="ri-canal">
      <select aria-label="Tipo do canal ${i + 1}" data-i="${i}" data-k="tipo">${RI_CANAIS.map(([v, t]) => `<option value="${v}"${k.tipo === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <input aria-label="Canal ${i + 1}" data-i="${i}" data-k="valor" maxlength="300" value="${esc(k.valor || '')}">
      <button type="button" class="n-bic" data-tira="${i}" aria-label="Retirar o canal ${i + 1}">${UI.ic('fechar')}</button></div>`).join('') : riNada('Nenhum canal registrado.'); };
  const temas = riLigarFichas('ri-tag', tags); pintarCanais();
  $('#ri-canal-mais').addEventListener('click', () => { canais.push({ tipo:'email', valor:'' }); pintarCanais(); $('#ri-canais').querySelector('.ri-canal:last-child input')?.focus(); });
  $('#ri-canais').addEventListener('input', e => { const el = e.target.closest('[data-i]'); if (el) canais[+el.dataset.i][el.dataset.k] = el.value; });
  $('#ri-canais').addEventListener('click', e => { const x = e.target.closest('[data-tira]'); if (x){ canais.splice(+x.dataset.tira, 1); pintarCanais(); $('#ri-canal-mais').focus(); } });
  $('#ri-form').querySelectorAll('[name="ri-nat"]').forEach(r => r.addEventListener('change', () => { const o = r.value === 'organizacao';
    $('#ri-org-fld').hidden = o; if ($('#ri-eq-fld')) $('#ri-eq-fld').hidden = o;
    $('label[for="ri-cargo"]').firstChild.textContent = rotCargo(o) + ' '; }));
  /* um membro: o nome, o cargo e o e-mail vêm da ficha; a função vira "Membro da NRO" (ou "Ex-membro") */
  $('#ri-eq')?.addEventListener('input', e => {
    const q = e.target.value.trim(), msg = $('#ri-eq-msg'); msg.innerHTML = ''; if (!q) return;
    const m = (state.membros || []).find(x => riMembroRotulo(x) === q || String(x.registro) === q.replace(/^0+/, ''));
    if (!m) return;
    const saiu = ['Desligado', 'Egresso'].includes(m.status);
    $('#ri-nome').value = m.nome;
    $('#ri-cargo').value = m.cargo || m.departamento || '';
    $('#ri-funcao').value = saiu ? 'ex_membro' : 'membro';
    $('#ri-prox').value = saiu ? '3' : '5';
    if (!saiu) $('#ri-estagio').value = 'parceria';
    if (!$('#ri-origem').value.trim()) $('#ri-origem').value = `Membro da NRO, registro ${String(m.registro).padStart(3, '0')}`;
    [m.email_nro, m.email].filter(Boolean).forEach(em => { if (!canais.some(k => norm(k.valor) === norm(em))) canais.push({ tipo:'email', valor:em }); });
    pintarCanais();
    const ja = RI.d.contatos.find(x => norm(x.nome) === norm(m.nome));
    msg.innerHTML = ja ? UI.nota('atencao', `${esc(m.nome)} já está em Conexões. <a href="#/ri/${ja.id}">Abrir ficha</a>`)
      : `<span class="n-ajuda">Dados preenchidos com a ficha de ${esc(m.nome)}${saiu ? ', que já saiu da equipe' : ''}.</span>`;
  });
  $('#ri-form').addEventListener('submit', async e => {
    e.preventDefault(); const bt = $('#ri-salvar'); if (bt.getAttribute('aria-busy')) return;
    temas.incluir(); $('#ri-erro').textContent = '';
    if (!riConferir([['ri-nome', !!riV('ri-nome'), 'Informe o nome.']])) return;
    const v = s => $('#' + s).value, num = s => v(s) ? +v(s) : null;
    const p = { id, natureza:riMarcados('ri-nat')[0], nome:v('ri-nome'), cargo:v('ri-cargo'), organizacao_id:num('ri-org'), cidade:v('ri-cidade'),
      resumo:v('ri-resumo'), funcao:v('ri-funcao'), estagio:v('ri-estagio'), proximidade:num('ri-prox'), influencia:num('ri-infl'), interesse:num('ri-inter'),
      responsavel:num('ri-resp'), tags:[...tags], canais:canais.filter(k => (k.valor || '').trim()), proximo_passo:v('ri-passo'), proximo_em:v('ri-passo-em') || null,
      origem:v('ri-origem'), notas:v('ri-notas'), ativo:$('#ri-ativo').checked };
    await NRO.ocupado(bt, async () => {
      const { data, error } = await sb.rpc('ri_contato_salvar', { p });
      if (error || data?.status !== 'ok') return riRecusou(data, error, { nome:'ri-nome', funcao:'ri-funcao', estagio:'ri-estagio', proximidade:'ri-prox', influencia:'ri-infl', interesse:'ri-inter', notas:'ri-notas', organizacao_id:'ri-org' }, '#ri-erro');
      RI.d = null; toast(id ? 'Contato salvo.' : 'Contato criado.');
      const destino = '#/ri/' + data.id;
      if (state.telaAnterior === destino) history.back(); else location.replace(destino);
    });
  });
  $('#ri-excluir')?.addEventListener('click', async e => {
    if (!await NRO.perguntar({ titulo:`Excluir ${c.nome}?`, texto:'A ficha, as relações e a participação em interações e missões somem de vez. Para só tirar das listas, desmarque "Contato ativo".', botao:'Excluir', perigo:true })) return;
    NRO.ocupado(e.target, async () => {
      const { data, error } = await sb.rpc('ri_contato_excluir', { p_id:id });
      if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível excluir'), true);
      RI.d = null; try { const pos = JSON.parse(localStorage.getItem('ri.pos') || '{}'); delete pos[id]; localStorage.setItem('ri.pos', JSON.stringify(pos)); } catch(_){} if (RI.pos) delete RI.pos[id];
      toast('Contato excluído.'); location.replace('#/ri/conexoes');
    });
  });
}
