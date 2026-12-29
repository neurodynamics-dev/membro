/* ============================================================
   ACESSOS · CONTAS E AGENTES
   Quem entra no portal: as pessoas, com a conta e o papel de cada uma, e os
   agentes de IA, que entram em nome de alguém.

   Conta é de quem administra e do Depto. de Pessoal. Agente, cada pessoa vê
   e suspende os seus. Mudar o papel e a ficha de uma conta é só da
   administração, como sempre foi.
   ============================================================ */
const acsC = { contas:[], convites:[], agentes:[], sem:[] };
const ACS_PAPEL_CONTA = ['admin', 'leitura'], ACS_PAPEL_LEGADO = ['pessoal', 'selecao'];

async function pageAcsContas(){
  const vez = acs.vez, cab = (guia, convida = true) => UI.cab({ titulo:'Contas', guia, acoes:convida ? [`<button type="button" class="btn solid" onclick="acsConvidar()">${UI.ic('mais')}Convidar</button>`] : [] });
  acsEspera(cab() + UI.esqueleto(6));
  const [r, pend, conv] = await Promise.all([acsRpc('contas_lista'), acsRpc('contas_pendentes'), acsRpc('convites_lista')]); if (!acsAqui(vez)) return;
  let d = r, nota = ''; const antiga = r.status === 'falta';
  if (antiga){ d = await acsContasDeAntes(); if (!acsAqui(vez)) return; nota = UI.nota('atencao', 'Convite, aparelhos e bloqueio indisponíveis até a atualização do banco. A pessoa cria a conta na entrada, com o e-mail da ficha.'); }
  if (!d.ok){ $('#main').innerHTML = cab(null, false) + acsSemLeitura(d, 'as contas'); return; }
  acsC.contas = d.contas; acsC.convites = conv.ok ? conv.convites : []; acsC.antiga = antiga;
  const espera = pend.ok ? pend.contas : [], comConta = new Set(d.contas.filter(c => c.pessoa).map(c => c.pessoa.registro)), abertos = new Set(acsC.convites.filter(c => c.situacao === 'aberto').map(c => c.pessoa?.registro)), sem = acsC.sem = acsPessoas().filter(m => !comConta.has(m.registro)), bloq = d.contas.filter(c => c.bloqueada).length, falta = sem.filter(m => !abertos.has(m.registro)).length;
  const ativas = d.contas.length - bloq, guia = [`${ativas} ${ativas === 1 ? 'conta ativa' : 'contas ativas'}`, espera.length ? `${espera.length} sem ficha` : '', falta ? `${falta} ${falta === 1 ? 'pessoa' : 'pessoas'} sem conta nem convite` : ''].filter(Boolean).join(', ') + '.';
  $('#main').innerHTML = cab(guia, !antiga) + nota + `<div class="n-objeto"><div>${acsContasEspera(espera)}${acsContasTabela()}</div><aside class="n-lateral">${acsContasConvites()}${acsContasSem(sem, abertos)}</aside></div>`;
}
/* antes da 3.0.0: perfis e o papel efetivo, sem sessão nem bloqueio */
async function acsContasDeAntes(){
  if (!acsCuida()) return { ok:false, status:'sem_permissao' };
  const [r, ef] = await Promise.all([sb.from('perfis').select('id,email,nome,papel,registro').order('email').then(x => x, e => ({ error:e })), acsRpc('contas_papeis')]); if (r.error) return { ok:false, status:'erro', erro:r.error };
  const pap = new Map((ef.ok ? ef.contas : []).map(c => [c.id, c]));
  return { ok:true, contas:(r.data || []).map(p => ({ conta:p.id, email:p.email, nome:p.nome, papel:p.papel, papeis:pap.get(p.id)?.papeis || [{ papel:p.papel, via:'conta' }], pessoa:p.registro ? acsPessoaPor(p.registro) : null, ultima_entrada:null, bloqueada:!!pap.get(p.id)?.bloqueada, bloqueio:null, sessoes:null })) };
}
const acsPessoaPor = reg => { const m = (state.membros || []).find(x => x.registro === +reg); return m ? { registro:m.registro, nome:m.nome, cargo:m.cargo || null, foto_url:m.foto_url || null } : { registro:+reg, nome:`Registro ${reg}`, cargo:null, foto_url:null }; };
const acsContaDe = id => acsC.contas.find(c => c.conta === id);
const acsContaNome = c => c.pessoa?.nome || c.nome || c.email;
const acsVia = v => !v ? '' : v === 'conta' ? 'na conta' : v === 'legado' ? 'na conta, anterior aos grupos' : `pelo grupo ${v}`;
const acsPapeisFortes = c => (c.papeis || []).filter(x => x.papel !== 'leitura');

/* quem criou a conta e ainda não tem ficha: só vê a tela de espera */
function acsContasEspera(l){
  if (!l.length) return '';
  return UI.secao({ titulo:'Contas sem ficha', info:'A sugestão compara o e-mail e o nome da conta com as fichas.', corpoHtml:UI.lista(l.map(c => { const s = c.sugestoes?.[0], quem = c.nome || c.email;
    return UI.item({ iconeHtml:UI.retrato({ nome:quem }), titulo:quem, quebra:true, detalheHtml:`${c.nome ? `${esc(c.email)}. ` : ''}Conta criada ${esc(UI.quando(c.criada_em))}.${c.mensagem ? `<q class="acs-fala">${esc(c.mensagem)}</q>` : ''}${s ? `<span class="acs-suger">Sugestão: ${esc(s.nome)}${s.cargo ? `, ${esc(s.cargo)}` : ''}.</span>` : ''}`,
      fimHtml:`<span class="n-acoes">${s ? `<button type="button" class="btn solid mini" onclick="acsLigar('${esc(c.conta)}',${s.registro},this)">Vincular</button>` : ''}<button type="button" class="btn ghost mini" onclick="acsLigarOutra('${esc(c.conta)}','${esc(quem)}')">${s ? 'Outra ficha' : 'Escolher ficha'}</button><button type="button" class="btn mini" onclick="acsRecusarConta('${esc(c.conta)}','${esc(quem)}')">Recusar</button></span>` }); })) });
}
async function acsLigar(conta, registro, bt){ const r = await acsFazer(bt, 'conta_vincular', { conta, registro }, { certo:'Conta vinculada.' }); if (r.ok) acsDeNovo(); return r; }
function acsLigarOutra(conta, quem){
  const d = NRO.janela(`<h3>Vincular conta</h3><p>${esc(quem)}</p><form class="acs-form">${UI.campo({ id:'acs-fic', rotulo:'Ficha', opcoes:[['', 'Escolha a pessoa'], ...acsC.sem.map(m => [m.registro, m.cargo ? `${m.nome}, ${m.cargo}` : m.nome])], info:'A lista exclui pessoas que já têm conta.' })}
    <p class="n-ajuda"><a href="#/pessoas">Cadastrar pessoa</a></p><div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn confirma" id="acs-ok">Vincular</button></div></form>`);
  d.querySelector('a').onclick = () => d.close();
  d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const reg = +d.querySelector('#acs-fic').value; if (!reg) return UI.erroNoCampo('acs-fic', 'Escolha a pessoa.'); if ((await acsLigar(conta, reg, d.querySelector('#acs-ok'))).ok) d.close(); };
}
async function acsRecusarConta(conta, quem){
  const r = await NRO.perguntar({ titulo:`Recusar a conta de ${quem}?`, texto:'A conta fica bloqueada, e a pessoa recebe o motivo.', botao:'Recusar', perigo:true, campoTexto:'Motivo', obrigatorio:true }); if (!r) return;
  if ((await acsFazer(null, 'conta_recusar', { conta, motivo:r.texto }, { certo:'Conta recusada.' })).ok) acsDeNovo();
}

/* ---------- todas as contas ---------- */
const acsPapelHtml = c => { const f = acsPapeisFortes(c); return !f.length ? `<span class="acs-fraco">${esc(PAPEIS.leitura)}</span>` : f.map(x => `<span class="acs-papel">${esc(PAPEIS[x.papel] || x.papel)}<small>${esc(acsVia(x.via))}</small></span>`).join(''); };
function acsContasTabela(){
  const l = acsC.contas, papeis = [...new Set(l.flatMap(c => (c.papeis || []).map(p => p.papel)))].filter(p => p !== 'leitura'), parada = c => !c.bloqueada && !!c.ultima_entrada && acsDias(c.ultima_entrada) < -90;
  return UI.secao({ titulo:'Todas as contas', corpoHtml:UI.tabela({ id:'acs-contas', rotulo:'Contas', linhas:l, chave:c => c.conta, conta:['conta', 'contas'], ordem:['nome', 1], porVez:40, nomeDe:acsContaNome, abrir:c => acsAbrirConta(c.conta), apagada:c => c.bloqueada,
    busca:{ exemplo:'Buscar por nome ou e-mail', texto:c => `${acsContaNome(c)} ${c.email} ${c.pessoa?.cargo || ''}` },
    filtros:[{ chave:'papel', nome:'Papel', opcoes:papeis.map(p => [p, PAPEIS[p] || p]), passa:(c, v) => (c.papeis || []).some(p => p.papel === v) },
      { chave:'ver', nome:'Mostrar', opcoes:[['entra', 'Ativas'], ['bloqueada', 'Bloqueadas'], ['ficha', 'Sem ficha'], ...(l.some(parada) ? [['parada', 'Sem entrada há três meses']] : [])], passa:(c, v) => v === 'entra' ? !c.bloqueada : v === 'bloqueada' ? c.bloqueada : v === 'ficha' ? !c.pessoa : parada(c) }],
    colunas:[{ chave:'nome', nome:'Conta', largura:'40%', valor:acsContaNome, html:c => UI.pessoa(c.pessoa || { nome:acsContaNome(c) }, c.email) },
      { chave:'papel', nome:'Papel', valor:c => acsPapeisFortes(c).map(p => PAPEIS[p.papel] || p.papel).join(', '), html:c => c.bloqueada ? UI.estado('cancelado', 'Bloqueada') : c.pessoa ? acsPapelHtml(c) : UI.estado('espera', 'Sem ficha') },
      ...(acsC.antiga ? [] : [{ chave:'entrou', nome:'Última entrada', valor:c => c.ultima_entrada, html:c => c.ultima_entrada ? `<span class="acs-fraco">${esc(maiuscula(UI.quando(c.ultima_entrada)))}</span>` : '<span class="acs-fraco">Nunca</span>' },
        { chave:'sessoes', nome:'Aparelhos', num:true, cel:'nao', valor:c => c.sessoes || null, html:c => c.sessoes ? String(c.sessoes) : '' }])],
    acoes:acsContaAcoes }) });
}
/* o que se faz com uma conta; o banco recusa a própria e a do último admin */
const acsContaAcoes = c => { const eu = c.conta === state.perfil?.id, id = c.conta, dela = acsPapeisFortes(c).some(p => p.papel === 'admin') && !souAdmin(); return [{ texto:'Ver a conta', icone:'info', fazer:() => acsAbrirConta(id) }, c.pessoa && { texto:'Ver a ficha', icone:'pessoa', href:'#/pessoas/' + c.pessoa.registro },
  !c.bloqueada && { texto:'Enviar link de troca de senha', icone:'email', fazer:() => acsContaSenha(id) }, !acsC.antiga && !dela && c.sessoes > 0 && { texto:'Encerrar aparelhos', icone:'sair', fazer:() => acsContaSair(id) },
  !acsC.antiga && !eu && !dela && '-', !acsC.antiga && !eu && !dela && (c.bloqueada ? { texto:'Desbloquear', icone:'desfazer', fazer:() => acsContaBloqueia(id, false) } : { texto:'Bloquear', icone:'cadeado', perigo:true, fazer:() => acsContaBloqueia(id, true) })]; };

async function acsAbrirConta(id){
  const c = acsContaDe(id); if (!c) return; const eu = c.conta === state.perfil?.id, adm = souAdmin(), p0 = (c.papeis || []).find(p => p.via === 'conta' || p.via === 'legado')?.papel || (ACS_PAPEL_LEGADO.includes(c.papel) || c.papel === 'admin' ? c.papel : 'leitura');
  const naConta = [...ACS_PAPEL_CONTA, ...(ACS_PAPEL_LEGADO.includes(p0) ? [p0] : [])].map(k => [k, (PAPEIS[k] || k) + (ACS_PAPEL_LEGADO.includes(k) ? ', anterior aos grupos' : '')]), pode = acsPapeisFortes(c);
  const d = NRO.folha({ titulo:acsContaNome(c), subtitulo:c.email, peHtml:' ', corpoHtml:`${c.bloqueada ? UI.nota('atencao', `<b>Conta bloqueada.</b><p>${esc(c.bloqueio?.motivo || 'Sem motivo registrado')}${c.bloqueio?.por ? `, por ${esc(c.bloqueio.por.nome)}` : ''}${c.bloqueio?.em ? `, ${esc(UI.quando(c.bloqueio.em))}` : ''}.</p>`) : ''}
    ${UI.pares([['Papéis', pode.length ? pode.map(x => `${esc(PAPEIS[x.papel] || x.papel)} <span class="acs-fraco">${esc(acsVia(x.via))}</span>`).join('<br>') : 'Consulta'], ['Ficha', c.pessoa ? `<a class="acs-liga" href="#/pessoas/${c.pessoa.registro}">${esc(c.pessoa.nome)}</a>` : 'Nenhuma'],
      !acsC.antiga && ['Última entrada', c.ultima_entrada ? esc(UI.quando(c.ultima_entrada)) : 'Nunca'], !acsC.antiga && ['Aparelhos', c.sessoes ? `${c.sessoes} com sessão aberta` : 'Nenhum com sessão aberta']])}
    ${adm ? `<h3 class="acs-tit">Papel e ficha</h3><form class="acs-form" id="acs-pf">${UI.campo({ id:'acs-pf-p', rotulo:'Papel na conta', valor:p0, opcoes:naConta, extra:eu ? { disabled:true } : {}, info:eu ? 'O próprio papel é alterado por outra pessoa da administração.' : 'Os papéis de liderança, Pessoal e Seleção vêm dos grupos da pessoa.' })}
      ${UI.campo({ id:'acs-pf-r', rotulo:'Ficha vinculada', valor:c.pessoa?.registro || '', opcoes:[['', 'Sem ficha'], ...(state.membros || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map(m => [m.registro, m.nome])] })}<button class="btn ghost" id="acs-pf-s">Salvar</button></form>` : ''}<div id="acs-pf-h"></div>` });
  const pe = d.querySelector('.n-folha-pe'), l = acsContaAcoes(c).filter(x => x && x !== '-' && x.fazer).slice(1);
  if (l.length){ pe.innerHTML = l.map((x, k) => `<button type="button" class="btn ${x.perigo ? 'perigo acs-dir' : 'ghost'}" data-k="${k}">${esc({ 'Enviar link de troca de senha':'Link de senha' }[x.texto] || x.texto)}</button>`).join(''); pe.addEventListener('click', ev => { const k = ev.target.closest('[data-k]')?.dataset.k; if (k !== undefined){ d.close(); l[k].fazer(); } }); } else pe.hidden = true;
  d.addEventListener('click', ev => { if (ev.target.closest('a[href^="#/"]')) d.close(); });
  if (adm) d.querySelector('#acs-pf').onsubmit = async ev => { ev.preventDefault(); const papel = d.querySelector('#acs-pf-p').value, reg = +d.querySelector('#acs-pf-r').value || null, muda = {};
    if (!eu && papel !== p0) muda.papel = papel; if (reg !== (c.pessoa?.registro || null)){ if (reg && acsC.contas.some(x => x.conta !== c.conta && x.pessoa?.registro === reg)) return UI.erroNoCampo('acs-pf-r', 'Já existe outra conta vinculada a esta ficha.'); muda.registro = reg; if (reg) muda.nome = acsPessoaPor(reg).nome; }
    if (!Object.keys(muda).length) return toast('Nenhuma alteração.');
    if (muda.papel === 'admin' && !await NRO.perguntar({ titulo:`Conceder administração a ${acsContaNome(c)}?`, texto:'A pessoa passa a ver e alterar todo o portal, inclusive as contas.', botao:'Conceder administração', perigo:true })) return;
    const { error } = await NRO.ocupado(d.querySelector('#acs-pf-s'), () => sb.from('perfis').update(muda).eq('id', c.conta).then(x => x, e => ({ error:e }))); if (error) return falha(error, 'Não foi possível salvar'); toast('Conta salva.'); d.close(); acsDeNovo(); };
  if (acsC.antiga || !c.pessoa) return;
  const h = await acsRpc('registro_buscar', { p:{ pessoa:c.pessoa.registro, tipo:'conta', limite:8 } }), el = d.querySelector('#acs-pf-h'); if (el && h.ok && h.eventos.length) el.innerHTML = `<h3 class="acs-tit">Histórico</h3>${UI.tempo(h.eventos.map(acsEvento))}`;
}
async function acsContaSenha(id){
  const c = acsContaDe(id); if (!c || !await NRO.perguntar({ titulo:'Enviar link de troca de senha?', texto:`Para ${c.email}. A senha atual vale até a troca.`, botao:'Enviar link' })) return;
  const { error } = await sb.auth.resetPasswordForEmail(c.email, { redirectTo:URL_APP() }).then(x => x || {}, e => ({ error:e })); if (error) return falha(error, 'Não foi possível enviar o link'); toast(`Link enviado para ${c.email}.`);
}
async function acsContaSair(id){
  const c = acsContaDe(id); if (!c) return; const r = await NRO.perguntar({ titulo:`Encerrar os aparelhos de ${acsContaNome(c)}?`, texto:'A pessoa sai do portal em até uma hora e precisa entrar de novo.', botao:'Encerrar', perigo:true, campoTexto:'Motivo', obrigatorio:true }); if (!r) return;
  if ((await acsFazer(null, 'conta_sessoes_encerrar', { conta:id, motivo:r.texto }, { certo:x => x.encerradas === 1 ? '1 aparelho encerrado.' : `${x.encerradas} aparelhos encerrados.` })).ok) acsDeNovo();
}
async function acsContaBloqueia(id, bloquear){
  const c = acsContaDe(id); if (!c) return; const nome = acsContaNome(c);
  const r = await NRO.perguntar({ titulo:bloquear ? `Bloquear a conta de ${nome}?` : `Desbloquear a conta de ${nome}?`, texto:bloquear ? 'A pessoa sai de todos os aparelhos, mas mantém os acessos aos sistemas até o registro da saída, em Pessoas.' : 'A pessoa volta a entrar com a mesma senha.', botao:bloquear ? 'Bloquear' : 'Desbloquear', perigo:bloquear, campoTexto:'Motivo', obrigatorio:true }); if (!r) return;
  if ((await acsFazer(null, 'conta_bloquear', { conta:id, bloquear, motivo:r.texto }, { certo:bloquear ? 'Conta bloqueada.' : 'Conta desbloqueada.' })).ok) acsDeNovo();
}

/* ---------- convites ---------- */
function acsContasConvites(){
  if (acsC.antiga) return ''; const l = acsC.convites, ab = l.filter(c => c.situacao === 'aberto'), nome = { usado:'Aceito', vencido:'Vencido', cancelado:'Cancelado' }, fora = l.filter(c => c.situacao !== 'aberto').slice(0, 6);
  return UI.secao({ titulo:'Convites', corpoHtml:UI.lista(ab.map(c => UI.item({ iconeHtml:UI.retrato(c.pessoa), titulo:c.pessoa?.nome || c.email, quebra:true, detalhe:`${c.email}, ${UI.prazo(c.vence_em)}`, fimHtml:`<button type="button" class="n-bic" aria-label="Mais ações do convite de ${esc(c.pessoa?.nome || c.email)}" onclick="NRO.menu(this,[{texto:'Gerar novo link',icone:'link',fazer:()=>acsConvidar(${c.pessoa?.registro || 0},'${esc(c.email)}')},'-',{texto:'Cancelar convite',icone:'fechar',perigo:true,fazer:()=>acsConviteCancela('${esc(c.id)}')}])">${UI.ic('opcoes')}</button>` })), '<p class="acs-fraco">Nenhum convite aberto.</p>')
    + (fora.length ? `<details class="acs-antes"><summary>Convites anteriores${UI.ic('baixo')}</summary>${UI.pares(fora.map(c => [c.pessoa?.nome || c.email, `${esc(nome[c.situacao] || c.situacao)}, ${esc(UI.dataCurta(c.situacao === 'usado' ? c.criado_em : c.vence_em))}`]))}</details>` : '') });
}
async function acsConviteCancela(id){ if (!await NRO.perguntar({ titulo:'Cancelar este convite?', texto:'O link deixa de funcionar.', botao:'Cancelar convite', cancelar:'Voltar', perigo:true })) return; if ((await acsFazer(null, 'convite_cancelar', { p_id:id }, { certo:'Convite cancelado.' })).ok) acsDeNovo(); }
function acsContasSem(sem, abertos){
  const l = sem.filter(m => !abertos.has(m.registro)); if (!l.length) return '';
  return UI.secao({ titulo:'Pessoas sem conta', acaoHtml:`<span class="acs-fraco">${l.length}</span>`, corpoHtml:UI.lista(l.slice(0, 8).map(m => UI.item({ iconeHtml:UI.retrato(m), titulo:m.nome, detalhe:m.cargo || '', fimHtml:acsC.antiga ? '' : `<button type="button" class="btn ghost mini" onclick="acsConvidar(${m.registro})">Convidar</button>` })))
    + (l.length > 8 ? `<p class="acs-fraco">E mais ${l.length - 8}.</p>` : '') + (acsC.antiga ? '<div class="n-acoes"><button type="button" class="btn ghost" onclick="acsCopiarComoEntrar()">Copiar instruções de cadastro</button></div>' : '') });
}
const acsCopiarComoEntrar = () => copiar(`Acesso ao SOMA, NeuroDynamics\n1. Abra ${URL_APP()}\n2. Escolha "Primeiro acesso" e use o e-mail que está na sua ficha (NRO ou pessoal).\n3. Confirme pelo link que chega no e-mail e entre.\nA conta começa com o papel de consulta. Os demais vêm dos grupos.`);
function acsConvidar(reg, email){
  const l = acsC.sem.map(m => [m.registro, m.cargo ? `${m.nome}, ${m.cargo}` : m.nome]), emailDe = r => { const m = (state.membros || []).find(x => x.registro === +r); return m?.email_nro || m?.email_pessoal || ''; };
  const d = NRO.janela(`<div class="n-tit"><h3>Convidar para o portal</h3>${UI.info('O link vale por sete dias e já vincula a conta à ficha.', 'Sobre o convite')}</div><form class="acs-form">${UI.campo({ id:'acs-cv-r', rotulo:'Pessoa', valor:reg || '', opcoes:[['', l.length ? 'Escolha a pessoa' : 'Nenhuma pessoa sem conta'], ...l], info:'A lista mostra pessoas com ficha e sem conta.' })}
    ${UI.campo({ id:'acs-cv-e', rotulo:'E-mail', tipo:'email', valor:email || emailDe(reg), info:'O convite só funciona com este endereço.', extra:{ autocomplete:'off' } })}<div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn solid" id="acs-ok">Criar convite</button></div></form>`);
  d.querySelector('#acs-cv-r').onchange = ev => { d.querySelector('#acs-cv-e').value = emailDe(ev.target.value); };
  d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const registro = +d.querySelector('#acs-cv-r').value, e = d.querySelector('#acs-cv-e').value.trim(); if (!registro) return UI.erroNoCampo('acs-cv-r', 'Escolha a pessoa.'); if (!/^[^@\s]+@[^@\s]+\.\w+$/.test(e)) return UI.erroNoCampo('acs-cv-e', 'Confira o endereço.');
    const r = await acsFazer(d.querySelector('#acs-ok'), 'convite_criar', { registro, email:e }, { campos:{ registro:'acs-cv-r', email:'acs-cv-e' } }); if (!r.ok) return; d.close(); acsConvitePronto(acsPessoaPor(registro), e, r); };
}
function acsConvitePronto(p, email, r){
  const d = NRO.janela(`<h3>Convite de ${esc(p.nome)}</h3><p>Envie o link para ${esc(email)}. Ele aparece só agora e ${esc(UI.prazo(r.vence_em))}.</p><div class="n-miolo acs-link"><code>${esc(r.link)}</code></div>
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button><button type="button" class="btn solid" id="acs-cp">${UI.ic('copiar')}Copiar link</button></div>`);
  d.querySelector('#acs-cp').onclick = () => copiar(r.link); d.addEventListener('close', acsDeNovo, { once:true });
}

/* ============================================================
   AGENTES DE IA
   Um agente entra em nome de uma pessoa e vê só o que ela vê. O banco
   recusa dele todo ato que muda quem entra em quê; a tela diz isso antes.
   ============================================================ */
const ACS_NUNCA = ['Aprovar ou recusar solicitação', 'Conceder, renovar ou revogar acesso', 'Enviar e-mail ou publicar no feed', 'Excluir atividade ou cancelar evento', 'Convidar, vincular ou bloquear conta', 'Alterar sistema, fluxo de aprovação ou revisão', 'Ver senha, e-mail pessoal ou telefone de colega'];
/* a integração: o que o conector (função mcp) faz, para quem, e como conectar. Mudou uma ferramenta lá? Mude também aqui e em oauth/consent/ */
const ACS_CONECTOR = 'https://rxzmkyjttzzpwtodqkve.supabase.co/functions/v1/mcp';
const ACS_FAZ = [['Agenda', 'Consulta, eventos dos próximos 30 dias e resposta a convites'], ['Atividades', 'Criação, descrição, status e comentários, nos seus quadros'], ['Solicitações', 'Abertura, acompanhamento e resposta'], ['Treinamentos', 'Consulta e criação, com revisão de quem gere'],
  ['Check-ins', 'Os seus, dos últimos 60 dias, e a sequência'], ['Reuniões gerais', 'As suas presenças e justificativas'], ['Presença no LABBIO', 'Quem está agora e quem planeja ir, até 14 dias'], ['Avisos e resumo', 'Os seus, com resumo diário ou semanal, se ligado'], ['Marca', 'Guia, fotos aprovadas e revisão de layout'],
  ['Reporte semanal', 'Para quem tem liderados'], ['Feed', 'Textos para a mesa editorial, de quem edita, entra no Studio ou tem liderados'], ['Peças e cronograma', 'Para quem entra no Studio'], ['Rascunho de e-mail', 'Para quem está no NRO_LEADERSHIP']];
const ACS_COMO = [['Conta', 'A sua. O agente vê só o que você vê'], ['Responsável', 'Quem conectou, com registro automático para uso geral'], ['Autoria', 'O que ele escreve leva a marca do assistente'], ['Prazo', '60 dias por conexão, com aviso uma semana antes'], ['Só leitura', 'Opcional, ao conectar ou em Conta, Segurança'], ['Privacidade', 'O que ele lê passa pelo serviço do assistente']];
const ACS_IAS = {
  duet:['Claude e Duet', ['No Claude, em Customize, Connectors, adicione um conector personalizado com o endereço desta tela.', 'Entre com a conta do SOMA e escolha Permitir.', 'No Claude, use o SOMA em qualquer conversa. O Duet usa os mesmos conectores da sua conta.']],
  dot:['ChatGPT e Dot', ['No ChatGPT, pelo navegador, abra Plugins, o botão de mais e Add custom MCP server.', 'Cole o endereço desta tela e escolha Create as a plugin.', 'Entre com a conta do SOMA e escolha Permitir.', 'No ChatGPT, use o SOMA na conversa. Para o Dot, abra o perfil dele e ligue o SOMA em Customize, Plugins.']],
  muse:['Muse', ['Em Settings, Connectors, adicione um conector personalizado com o endereço desta tela. Sem essa opção, solicite a conexão ao Muse na conversa.', 'Entre com a conta do SOMA e escolha Permitir.', 'No WhatsApp, abra a conversa com o Muse, toque na foto dele e confira o SOMA em Connectors.']],
  outro:['Outro', ['Adicione um servidor MCP remoto com o endereço desta tela.', 'Entre com a conta do SOMA e escolha Permitir.']] };
/* onde cada assistente conversa; a conexão com o SOMA é uma só. Fonte: a ajuda da Anthropic, da OpenAI e da Meta, em 29/12/2026 */
const ACS_CANAIS = [['Claude', 'Aplicativo no celular e no computador e navegador'], ['Duet', 'Aplicativo no celular e no Mac, navegador e chamada de voz'], ['ChatGPT', 'Aplicativo no celular e no computador e navegador'], ['Dot', 'ChatGPT, chamada de voz, Slack, Teams e e-mail. Mensagem de texto, no plano Pro, nos Estados Unidos, no Canadá e no México'], ['Muse', 'Aplicativo, navegador, WhatsApp, Instagram, Messenger e Facebook']];
const acsIaRecorte = () => UI.recorte(Object.entries(ACS_IAS).map(([k, [n]]) => [k, n]), acsC.ia || 'duet', 'acsIa', 'Assistente'), acsIaPassos = () => ACS_IAS[acsC.ia || 'duet'][1].map(p => `<li>${esc(p)}</li>`).join('');
function acsIa(k){ acsC.ia = k; $('#acs-ia-qual').innerHTML = acsIaRecorte(); $('#acs-ia-passos').innerHTML = acsIaPassos(); document.querySelector('#acs-ia-qual [aria-pressed="true"]')?.focus(); }
const acsIntegracao = () => `<div class="n-objeto"><div>${UI.secao({ titulo:'Conexão geral', info:'Para usar o SOMA em qualquer conversa, sem agente. Conector personalizado depende do plano do assistente e de quem administra a conta. No ChatGPT, a OpenAI o oferece nos planos Business, Enterprise e Edu.', corpoHtml:`<div id="acs-ia-qual">${acsIaRecorte()}</div><div role="status"><ol class="acs-passos" id="acs-ia-passos">${acsIaPassos()}</ol></div>
      <p class="n-cod acs-endereco">${esc(ACS_CONECTOR)}</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="copiar(ACS_CONECTOR)">${UI.ic('copiar')}Copiar endereço</button><a class="btn ghost" href="#/conta/seguranca">Assistentes conectados</a></div>` })}
    ${UI.secao({ titulo:'Canais', info:'A conexão feita uma vez vale para os canais do mesmo assistente. Cada canal depende do plano e do país. No WhatsApp, o Muse lê só a conversa com ele.', corpoHtml:UI.pares(ACS_CANAIS) })}
    ${UI.secao({ titulo:'Recursos', corpoHtml:UI.pares(ACS_FAZ) })}</div>
  <aside class="n-lateral">${UI.secao({ titulo:'Funcionamento', corpoHtml:UI.pares(ACS_COMO) })}${UI.secao({ titulo:'Ações não permitidas', info:'Só uma pessoa, no portal, executa estas ações.', corpoHtml:`<ul class="acs-nunca">${ACS_NUNCA.map(t => `<li>${UI.ic('fechar')}<span>${esc(t)}</span></li>`).join('')}</ul>` })}</aside></div>`;
const ACS_AG_EST = { ativo:['aprovado', 'Ativo'], suspenso:['espera', 'Suspenso'], vencido:['vencido', 'Vencido'], revogado:['cancelado', 'Revogado'] };
async function pageAcsAgentes(id){
  const vez = acs.vez, cab = guia => UI.cab({ titulo:'Agentes de IA', guia, info:'Cada agente usa a conta de uma pessoa, que responde por ele. O agente vê só o que ela vê.', acoes:['<button type="button" class="btn solid" onclick="acsAgenteForm()">Criar agente</button>'] });
  acsEspera(cab() + UI.esqueleto(4));
  const r = await acsRpc('agentes_lista'); if (!acsAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = UI.cab({ titulo:'Agentes de IA' }) + acsSemLeitura(r, 'os agentes'); return; }
  const peso = a => ['vencido', 'ativo', 'suspenso', 'revogado'].indexOf(a.situacao), l = acsC.agentes = r.agentes.slice().sort((a, b) => peso(a) - peso(b) || a.nome.localeCompare(b.nome, 'pt')), sem = r.sem_cadastro || [], vivos = l.filter(a => a.situacao === 'ativo').length;
  $('#main').innerHTML = cab(l.length ? `${vivos} de ${l.length} registrados ${vivos === 1 ? 'está ativo' : 'estão ativos'}.` : '')
    + (sem.length ? UI.nota('atencao', `<b>${sem.length === 1 ? '1 assistente conectado' : `${sem.length} assistentes conectados`} em conta sem ficha.</b><p>${sem.map(s => `${esc(s.conector || 'Sem nome')}, em ${s.pessoas === 1 ? '1 conta' : `${s.pessoas} contas`}.`).join(' ')}</p><div class="n-acoes"><a class="btn ghost mini" href="#/acessos/contas">Contas</a></div>`) : '')
    + `<section class="acs-registrados"><div class="n-tit"><div class="n-tit"><h2>Agentes registrados</h2>${UI.info('Cada agente tem nome, instruções e endereço próprios, e assina o que grava. A conexão geral entra sozinha, no nome de quem conectou.', 'Sobre os agentes')}</div></div>${l.length ? `<div class="acs-ags">${l.map(acsAgenteCartao).join('')}</div>` : UI.vazio({ titulo:'Nenhum agente registrado.' })}</section>`
    + acsIntegracao();
  if (id) acsAgenteFez(decodeURIComponent(id));
}
const acsAgente = id => acsC.agentes.find(a => a.id === id);
function acsAgenteCartao(a){
  const solto = a.chave && !a.conector_id, e = solto && a.situacao === 'ativo' ? ['rascunho', 'Sem conexão'] : ACS_AG_EST[a.situacao] || ACS_AG_EST.ativo, p = a.posso || {}, id = esc(a.id);
  return `<section class="n-superficie acs-ag${a.situacao === 'revogado' ? ' fora' : ''}"><div class="acs-ag-t"><span class="acs-onde">${UI.quadro('agente', { tom:'iris' })}<span><b>${esc(a.nome)}</b><small>${esc(a.para_que || '')}</small></span></span>${UI.estado(...e)}</div>
    ${UI.pares([['Responsável', `<span class="acs-gente">${UI.retrato(a.dono, 'p')}${esc(a.dono?.nome || '')}</span>`], !solto && ['Permissões', esc(maiuscula((a.escopos || []).join(', ')))], !solto && ['Conector', esc(a.conector || '')], ['Último uso', a.ultimo_uso ? esc(maiuscula(UI.quando(a.ultimo_uso))) : 'Nunca'], a.situacao !== 'revogado' && !solto && ['Prazo', acsAte(a.vence_em)]])}
    <div class="n-acoes">${p.entregas && a.chave && (solto || a.situacao === 'vencido') ? `<button type="button" class="btn ghost mini" onclick="acsAgenteConexao(acsAgente('${id}'))">Conectar</button>` : ''}<button type="button" class="btn ghost mini" onclick="acsAgenteFez('${id}')">Histórico</button>${p.suspender ? `<button type="button" class="btn mini" onclick="acsAgenteMuda('${id}','suspenso')">Suspender</button>` : ''}${p.reativar ? `<button type="button" class="btn ghost mini" onclick="acsAgenteMuda('${id}','ativo')">Reativar</button>` : ''}
      ${p.editar || p.revogar ? `<button type="button" class="n-bic p acs-dir" aria-label="Mais ações de ${esc(a.nome)}" onclick="acsAgenteMenu(this,'${id}')">${UI.ic('opcoes')}</button>` : ''}</div></section>`;
}
function acsAgenteMenu(bt, id){ const p = acsAgente(id).posso || {}; NRO.menu(bt, [p.editar && { texto:'Editar', icone:'editar', fazer:() => acsAgenteForm(id) }, p.entregas && acsAgente(id).chave && { texto:'Conexão', icone:'copiar', fazer:() => acsAgenteConexao(acsAgente(id)) }, { texto:'Ver no registro', icone:'historico', href:'#/acessos/registro?agente=' + encodeURIComponent(id) }, p.revogar && '-', p.revogar && { texto:'Revogar', icone:'fechar', perigo:true, fazer:() => acsAgenteMuda(id, 'revogado') }].filter(Boolean)); }
async function acsAgenteMuda(id, situacao){
  const a = acsAgente(id), t = { suspenso:['Suspender', 'O agente perde o acesso até a reativação.', 'Agente suspenso.'], ativo:['Reativar', `O agente volta a usar a conta de ${a.dono?.nome || 'quem responde por ele'}.`, 'Agente reativado.'], revogado:['Revogar', !a.chave && a.dono?.registro === state.perfil?.registro ? 'O assistente é desconectado. Para voltar, conecte de novo.' : 'O agente perde o acesso em definitivo.', 'Agente revogado.'] }[situacao];
  const r = await NRO.perguntar({ titulo:`${t[0]} ${a.nome}?`, texto:t[1], botao:t[0], perigo:situacao === 'revogado', confirma:situacao === 'ativo', campoTexto:'Motivo', obrigatorio:situacao === 'revogado' }); if (!r) return;
  if ((await acsFazer(null, 'agente_situacao', { id, situacao, motivo:r.texto || null }, { certo:t[2] })).ok) acsDeNovo();
}
async function acsAgenteFez(id){
  const a = acsAgente(id); if (!a) return; const meu = a.posso?.entregas, d = NRO.folha({ titulo:a.nome, subtitulo:`Em nome de ${a.dono?.nome || 'ninguém'}`, corpoHtml:UI.esqueleto(3), peHtml:`<a class="btn ghost" href="#/acessos/registro?agente=${encodeURIComponent(id)}">Ver no registro</a>` });
  const r = meu ? await acsRpc('agente_entregas', { p:{ id, limite:100 } }) : await acsRpc('registro_buscar', { p:{ agente:id, limite:30 } }); if (!d.isConnected) return;
  d.addEventListener('click', ev => { if (ev.target.closest('a[href^="#/"]')) d.close(); });
  d.querySelector('.n-folha-corpo').innerHTML = !r.ok ? acsSemLeitura(r, 'o histórico deste agente') : meu ? UI.lista(r.entregas.map(acsEntrega), UI.vazio({ titulo:'Nada gravado por este agente.' })) : r.eventos.length ? UI.tempo(r.eventos.map(acsEvento)) : UI.vazio({ titulo:'Nenhum evento registrado.' });
}
const ACS_ENTREGA = { atividade:['atividades', 'Atividade'], comentario:['atividades', 'Comentário'], evento:['agenda', 'Evento'], rascunho:['caixa', 'Rascunho de e-mail'], solicitacao:['pedido', 'Solicitação'], feed:['feed', 'Texto para o feed'], falta:['agenda', 'Justificativa'], treinamento:['treinamentos', 'Treinamento'], publicacao:['studio', 'Publicação'] };
const acsEntrega = e => { const [ic, nome] = ACS_ENTREGA[e.tipo] || ['agente', 'Registro']; return UI.item({ href:e.href || undefined, iconeHtml:UI.quadro(ic), titulo:e.titulo, detalhe:`${nome}${e.acao === 'mudou' ? ', alteração' : ''}, ${UI.quando(e.em)}`, quebra:true }); };

/* um agente é nome, finalidade e instruções, com endereço próprio (db/3.3.0).
   O aplicativo se conecta por ele, e o que grava sai com o nome do agente.
   Na conexão geral, só o nome é da pessoa: o resto vem da conexão */
const ACS_MODELOS = {
  '':['Em branco', '', '', ''],
  secretaria:['Secretaria', 'Secretaria', 'Organizar a agenda e as atividades', 'Pela manhã, resuma a agenda do dia, as atividades com prazo na semana, os convites sem resposta e as notificações importantes. Aponte conflitos de horário. Confirme comigo antes de criar evento com convidados, responder convite ou abrir solicitação.'],
  editais:['Editais', 'Editais', 'Encontrar editais de fomento abertos', 'Pesquise na web editais abertos nos temas [temas], com mais de 15 dias de prazo. Confirme prazo, valor e quem pode participar na página oficial. Antes de criar, procure no SOMA uma atividade com o mesmo edital. Para cada edital novo, crie uma atividade no quadro [quadro], com o prazo e, na descrição, o link, o valor, quem pode participar e por que ele serve. O que não achar, escreva "não informado".'],
  parceiros:['Parceiros', 'Parceiros', 'Mapear parceiros e patrocinadores', 'Pesquise na web empresas, laboratórios e instituições que trabalham com [temas] em [região]. Use só fontes públicas e institucionais, sem dados pessoais. Antes de criar, procure no SOMA uma atividade com o mesmo nome. Para cada parceiro novo, crie uma atividade no quadro [quadro] e, na descrição, diga o que a instituição faz, por que interessa, o canal institucional de contato, as fontes e o próximo passo. Não entre em contato com ninguém.'],
  atas:['Atas', 'Atas', 'Escrever atas e encaminhamentos', 'Ao receber a transcrição de uma reunião, consulte o evento na agenda para a data e os convidados. Escreva a ata com presentes, pauta, decisões e encaminhamentos, com responsável e prazo. Não deduza presença pela lista de convidados. Mostre a ata e, depois da minha confirmação, crie uma atividade para cada encaminhamento no quadro [quadro].'],
  conteudo:['Conteúdo', 'Conteúdo', 'Escrever para as redes sociais, o feed e a newsletter', 'Leia o guia da marca e o que já saiu no feed antes de escrever. Proponha pautas a partir de fatos confirmados, com as fontes. Para as redes, registre a ideia no Studio com título, legenda e texto alternativo. Para o feed, que alimenta a newsletter, escreva a história ou a reportagem, mostre o texto e as fontes e, depois da minha confirmação, mande para a mesa editorial. Não repita assunto recente.'],
  redes:['Redes sociais', 'Redes sociais', 'Acompanhar o cronograma de publicações', 'Toda semana, leia o cronograma e as ideias do Studio. Aponte dias sem publicação, publicações sem responsável, atrasos e assuntos repetidos. Sugira a próxima semana, com data, rede, formato e responsável. Depois da minha confirmação, registre no Studio as publicações novas e crie no quadro [quadro] uma atividade para cada pendência. Se eu enviar os números das redes, compare com o período anterior e não estime o que faltar.'],
  documentacao:['Documentação', 'Documentação', 'Conferir se o trabalho está documentado', 'Toda semana, leia as atividades concluídas e em andamento no quadro [quadro]. Confira se cada uma diz o que foi feito, por quem, a decisão tomada e onde está o arquivo, conforme o padrão: [padrão]. No que faltar, comente na atividade o que precisa ser completado. Não preencha pelo responsável nem invente registro. No fim, mostre a lista do que está completo e do que falta, por pessoa.'] };
function acsAgenteForm(id){
  const a = id ? acsAgente(id) : null, geral = a && !a.chave;
  const d = NRO.janela(`<div class="n-tit"><h3>${a ? `Editar ${esc(a.nome)}` : 'Criar agente'}</h3>${geral ? UI.info('Responsável, permissões e prazo vêm da conexão.', 'Sobre o registro') : ''}</div><form class="acs-form">${a ? '' : UI.campo({ id:'acs-ag-m', rotulo:'Modelo', valor:'', opcoes:Object.entries(ACS_MODELOS).map(([k, [n]]) => [k, n]) })}${UI.campo({ id:'acs-ag-n', rotulo:'Nome', valor:a?.nome, exemplo:geral ? undefined : 'Editais', info:geral ? undefined : 'O que o agente grava no SOMA sai assinado com este nome.', extra:{ maxlength:60 } })}
    ${geral ? '' : UI.campo({ id:'acs-ag-p', rotulo:'Finalidade', valor:a?.para_que, exemplo:'Encontrar editais de fomento abertos', extra:{ maxlength:200 } }) + UI.campo({ id:'acs-ag-i', rotulo:'Instruções', valor:a?.instrucoes, linhas:7, opcional:true, info:'O assistente as recebe ao se conectar. Troque o que está entre colchetes.', extra:{ maxlength:4000 } })}
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn solid" id="acs-ok">${a ? 'Salvar' : 'Criar agente'}</button></div></form>`);
  const c = s => d.querySelector('#acs-ag-' + s), m = c('m');
  /* trocar de modelo não apaga o que a pessoa escreveu */
  if (m) m.onchange = () => ['n', 'p', 'i'].forEach((s, i) => { const v = c(s).value.trim(); if (!v || Object.values(ACS_MODELOS).some(x => x[i + 1] === v)) c(s).value = ACS_MODELOS[m.value][i + 1]; });
  d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const v = s => c(s)?.value.trim(), nome = v('n');
    if (nome.length < 2) return UI.erroNoCampo('acs-ag-n', 'Informe o nome.'); if (!geral && v('p').length < 3) return UI.erroNoCampo('acs-ag-p', 'Informe a finalidade.');
    const r = await acsFazer(d.querySelector('#acs-ok'), 'agente_salvar', { ...(id ? { id } : {}), nome, ...(geral ? {} : { para_que:v('p'), instrucoes:v('i') }) }, { campos:{ nome:'acs-ag-n', para_que:'acs-ag-p', instrucoes:'acs-ag-i' }, certo:a ? 'Agente salvo.' : 'Agente criado.' });
    if (!r.ok) return; d.close(); if (!a) acsAgenteConexao({ nome, chave:r.chave }); acsDeNovo(); };
}
/* o passo a passo é o da página, com o endereço do agente */
const acsAgenteEndereco = a => `${ACS_CONECTOR}/a/${a.chave}`;
function acsAgenteConexao(a){
  if (!a?.chave) return;
  const passos = k => [...ACS_IAS[k][1].filter(p => !/^No (Claude, use|ChatGPT, use)/.test(p)), 'No projeto, no agendamento ou na conversa deste agente, deixe ligado só este conector do SOMA.'].map(p => `<li>${esc(p.replace('desta tela', 'desta janela'))}</li>`).join('');
  const d = NRO.janela(`<div class="n-tit"><h3>Conectar ${esc(a.nome)}</h3>${UI.info('Cada agente tem o próprio endereço. Conectar em outro aplicativo encerra a conexão anterior deste agente.', 'Sobre a conexão')}</div>
    ${UI.campo({ id:'acs-con-ia', rotulo:'Assistente', valor:'duet', opcoes:Object.entries(ACS_IAS).map(([k, [n]]) => [k, n]) })}<div role="status"><ol class="acs-passos" id="acs-con-passos">${passos('duet')}</ol></div><p class="n-cod acs-endereco">${esc(acsAgenteEndereco(a))}</p>
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button><button type="button" class="btn solid" id="acs-con-cp">${UI.ic('copiar')}Copiar endereço</button></div>`);
  d.querySelector('#acs-con-ia').onchange = ev => { d.querySelector('#acs-con-passos').innerHTML = passos(ev.target.value); };
  d.querySelector('#acs-con-cp').onclick = () => copiar(acsAgenteEndereco(a));
}
