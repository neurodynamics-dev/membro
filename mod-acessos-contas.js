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
  acsEspera(cab('Lendo as contas.') + UI.esqueleto(6));
  const [r, pend, conv] = await Promise.all([acsRpc('contas_lista'), acsRpc('contas_pendentes'), acsRpc('convites_lista')]); if (!acsAqui(vez)) return;
  let d = r, nota = ''; const antiga = r.status === 'falta';
  if (antiga){ d = await acsContasDeAntes(); if (!acsAqui(vez)) return; nota = UI.nota('atencao', 'Convite, aparelhos conectados e bloqueio aparecem quando o banco receber a versão 3.0. Por ora, a pessoa cria a conta na entrada e a ficha é ligada pelo e-mail.'); }
  if (!d.ok){ $('#main').innerHTML = cab(null, false) + acsSemLeitura(d, 'a lista de contas'); return; }
  acsC.contas = d.contas; acsC.convites = conv.ok ? conv.convites : []; acsC.antiga = antiga;
  const espera = pend.ok ? pend.contas : [], comConta = new Set(d.contas.filter(c => c.pessoa).map(c => c.pessoa.registro)), abertos = new Set(acsC.convites.filter(c => c.situacao === 'aberto').map(c => c.pessoa?.registro)), sem = acsC.sem = acsPessoas().filter(m => !comConta.has(m.registro)), bloq = d.contas.filter(c => c.bloqueada).length, falta = sem.filter(m => !abertos.has(m.registro)).length;
  const guia = [`${acsNumero(d.contas.length - bloq, 'conta entra', 'contas entram', true)} no portal.`, espera.length ? `${acsNumero(espera.length, 'espera', 'esperam', true)} uma ficha.` : '', falta ? `${acsNumero(falta, 'pessoa ainda não tem', 'pessoas ainda não têm', true)} conta nem convite.` : ''].filter(Boolean).join(' ');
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
const acsVia = v => !v ? '' : v === 'conta' ? 'na conta' : v === 'legado' ? 'na conta, de antes dos grupos' : `pelo grupo ${v}`;
const acsPapeisFortes = c => (c.papeis || []).filter(x => x.papel !== 'leitura');

/* quem criou a conta e ainda não tem ficha: só vê a tela de espera */
function acsContasEspera(l){
  if (!l.length) return '';
  return UI.secao({ titulo:'Esperando uma ficha', corpoHtml:UI.lista(l.map(c => { const s = c.sugestoes?.[0], quem = c.nome || c.email;
    return UI.item({ iconeHtml:UI.retrato({ nome:quem }), titulo:quem, quebra:true, detalheHtml:`${c.nome ? `${esc(c.email)}. ` : ''}Criou a conta ${esc(UI.quando(c.criada_em))}.${c.mensagem ? `<q class="acs-fala">${esc(c.mensagem)}</q>` : ''}${s ? `<span class="acs-suger">Parece ser ${esc(s.nome)}${s.cargo ? `, ${esc(s.cargo)}` : ''}, pelo e-mail e pelo nome.</span>` : ''}`,
      fimHtml:`<span class="n-acoes">${s ? `<button type="button" class="btn solid mini" onclick="acsLigar('${esc(c.conta)}',${s.registro},this)">Ligar</button>` : ''}<button type="button" class="btn ghost mini" onclick="acsLigarOutra('${esc(c.conta)}','${esc(quem)}')">${s ? 'É outra pessoa' : 'Escolher a ficha'}</button><button type="button" class="btn mini" onclick="acsRecusarConta('${esc(c.conta)}','${esc(quem)}')">Recusar</button></span>` }); })) });
}
async function acsLigar(conta, registro, bt){ const r = await acsFazer(bt, 'conta_vincular', { conta, registro }, { certo:`Ligada. ${primeiroNome(acsPessoaPor(registro).nome)} já entra no portal.` }); if (r.ok) acsDeNovo(); return r; }
function acsLigarOutra(conta, quem){
  const d = NRO.janela(`<h3>De quem é esta conta?</h3><p>${esc(quem)}. Quem já tem conta não aparece na lista.</p><form class="acs-form">${UI.campo({ id:'acs-fic', rotulo:'Ficha', opcoes:[['', 'Escolha a pessoa'], ...acsC.sem.map(m => [m.registro, m.cargo ? `${m.nome}, ${m.cargo}` : m.nome])] })}
    <p class="n-ajuda">Não achou? A ficha se cria em <a href="#/pessoas">Pessoas</a>, e depois a conta aparece aqui de novo.</p><div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn confirma" id="acs-ok">Ligar</button></div></form>`);
  d.querySelector('a').onclick = () => d.close();
  d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const reg = +d.querySelector('#acs-fic').value; if (!reg) return UI.erroNoCampo('acs-fic', 'Escolha uma pessoa.'); if ((await acsLigar(conta, reg, d.querySelector('#acs-ok'))).ok) d.close(); };
}
async function acsRecusarConta(conta, quem){
  const r = await NRO.perguntar({ titulo:`Recusar a conta de ${quem}?`, texto:'A conta fica bloqueada e quem a criou lê o motivo.', botao:'Recusar', perigo:true, campoTexto:'Motivo', obrigatorio:true }); if (!r) return;
  if ((await acsFazer(null, 'conta_recusar', { conta, motivo:r.texto }, { certo:'Conta recusada.' })).ok) acsDeNovo();
}

/* ---------- todas as contas ---------- */
const acsPapelHtml = c => { const f = acsPapeisFortes(c); return !f.length ? `<span class="acs-fraco">${esc(PAPEIS.leitura)}</span>` : f.map(x => `<span class="acs-papel">${esc(PAPEIS[x.papel] || x.papel)}<small>${esc(acsVia(x.via))}</small></span>`).join(''); };
function acsContasTabela(){
  const l = acsC.contas, papeis = [...new Set(l.flatMap(c => (c.papeis || []).map(p => p.papel)))].filter(p => p !== 'leitura'), parada = c => !c.bloqueada && !!c.ultima_entrada && acsDias(c.ultima_entrada) < -90;
  return UI.secao({ titulo:'Todas as contas', corpoHtml:UI.tabela({ id:'acs-contas', rotulo:'Contas', linhas:l, chave:c => c.conta, conta:['conta', 'contas'], ordem:['nome', 1], porVez:40, nomeDe:acsContaNome, abrir:c => acsAbrirConta(c.conta), apagada:c => c.bloqueada,
    busca:{ exemplo:'Buscar por nome ou e-mail', texto:c => `${acsContaNome(c)} ${c.email} ${c.pessoa?.cargo || ''}` },
    filtros:[{ chave:'papel', nome:'Papel', opcoes:papeis.map(p => [p, PAPEIS[p] || p]), passa:(c, v) => (c.papeis || []).some(p => p.papel === v) },
      { chave:'ver', nome:'Mostrar', opcoes:[['entra', 'Quem entra'], ['bloqueada', 'Bloqueadas'], ['ficha', 'Sem ficha'], ...(l.some(parada) ? [['parada', 'Paradas há três meses']] : [])], passa:(c, v) => v === 'entra' ? !c.bloqueada : v === 'bloqueada' ? c.bloqueada : v === 'ficha' ? !c.pessoa : parada(c) }],
    colunas:[{ chave:'nome', nome:'Conta', largura:'40%', valor:acsContaNome, html:c => UI.pessoa(c.pessoa || { nome:acsContaNome(c) }, c.email) },
      { chave:'papel', nome:'Papel', valor:c => acsPapeisFortes(c).map(p => PAPEIS[p.papel] || p.papel).join(', '), html:c => c.bloqueada ? UI.estado('cancelado', 'Bloqueada') : c.pessoa ? acsPapelHtml(c) : UI.estado('espera', 'Sem ficha') },
      ...(acsC.antiga ? [] : [{ chave:'entrou', nome:'Entrou', valor:c => c.ultima_entrada, html:c => c.ultima_entrada ? `<span class="acs-fraco">${esc(maiuscula(UI.quando(c.ultima_entrada)))}</span>` : '<span class="acs-fraco">Nunca</span>' },
        { chave:'sessoes', nome:'Aparelhos', num:true, cel:'nao', valor:c => c.sessoes || null, html:c => c.sessoes ? String(c.sessoes) : '' }])],
    acoes:acsContaAcoes }) });
}
/* o que se faz com uma conta; o banco recusa a própria e a do último admin */
const acsContaAcoes = c => { const eu = c.conta === state.perfil?.id, id = c.conta, dela = acsPapeisFortes(c).some(p => p.papel === 'admin') && !souAdmin(); return [{ texto:'Ver a conta', icone:'info', fazer:() => acsAbrirConta(id) }, c.pessoa && { texto:'Ver a ficha', icone:'pessoa', href:'#/pessoas/' + c.pessoa.registro },
  !c.bloqueada && { texto:'Enviar link para trocar a senha', icone:'email', fazer:() => acsContaSenha(id) }, !acsC.antiga && !dela && c.sessoes > 0 && { texto:'Encerrar os aparelhos', icone:'sair', fazer:() => acsContaSair(id) },
  !acsC.antiga && !eu && !dela && '-', !acsC.antiga && !eu && !dela && (c.bloqueada ? { texto:'Desbloquear', icone:'desfazer', fazer:() => acsContaBloqueia(id, false) } : { texto:'Bloquear', icone:'cadeado', perigo:true, fazer:() => acsContaBloqueia(id, true) })]; };

async function acsAbrirConta(id){
  const c = acsContaDe(id); if (!c) return; const eu = c.conta === state.perfil?.id, adm = souAdmin(), p0 = (c.papeis || []).find(p => p.via === 'conta' || p.via === 'legado')?.papel || (ACS_PAPEL_LEGADO.includes(c.papel) || c.papel === 'admin' ? c.papel : 'leitura');
  const naConta = [...ACS_PAPEL_CONTA, ...(ACS_PAPEL_LEGADO.includes(p0) ? [p0] : [])].map(k => [k, (PAPEIS[k] || k) + (ACS_PAPEL_LEGADO.includes(k) ? ', de antes dos grupos' : '')]), pode = acsPapeisFortes(c);
  const d = NRO.folha({ titulo:acsContaNome(c), subtitulo:c.email, peHtml:' ', corpoHtml:`${c.bloqueada ? UI.nota('atencao', `<b>Esta conta não entra.</b><p>${esc(c.bloqueio?.motivo || 'Bloqueada')}${c.bloqueio?.por ? `, por ${esc(c.bloqueio.por.nome)}` : ''}${c.bloqueio?.em ? `, ${esc(UI.quando(c.bloqueio.em))}` : ''}.</p>`) : ''}
    ${UI.pares([['O que pode', pode.length ? pode.map(x => `${esc(PAPEIS[x.papel] || x.papel)} <span class="acs-fraco">${esc(acsVia(x.via))}</span>`).join('<br>') : 'Consulta, como toda a equipe'], ['Ficha', c.pessoa ? `<a class="acs-liga" href="#/pessoas/${c.pessoa.registro}">${esc(c.pessoa.nome)}</a>` : 'Nenhuma ainda'],
      !acsC.antiga && ['Última entrada', c.ultima_entrada ? esc(UI.quando(c.ultima_entrada)) : 'Nunca entrou'], !acsC.antiga && ['Aparelhos', c.sessoes ? `${c.sessoes} com a sessão aberta` : 'Nenhum com a sessão aberta']])}
    ${adm ? `<h3 class="acs-tit">Papel e ficha</h3><form class="acs-form" id="acs-pf">${UI.campo({ id:'acs-pf-p', rotulo:'Papel na conta', valor:p0, opcoes:naConta, extra:eu ? { disabled:true } : {}, ajuda:eu ? 'O próprio papel, outra pessoa da administração muda.' : 'Liderança, Pessoal e seleção vêm dos grupos da pessoa, não daqui.' })}
      ${UI.campo({ id:'acs-pf-r', rotulo:'Ficha ligada', valor:c.pessoa?.registro || '', opcoes:[['', 'Sem ficha'], ...(state.membros || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map(m => [m.registro, m.nome])] })}<button class="btn ghost" id="acs-pf-s">Salvar</button></form>` : ''}<div id="acs-pf-h"></div>` });
  const pe = d.querySelector('.n-folha-pe'), l = acsContaAcoes(c).filter(x => x && x !== '-' && x.fazer).slice(1);
  if (l.length){ pe.innerHTML = l.map((x, k) => `<button type="button" class="btn ${x.perigo ? 'perigo acs-dir' : 'ghost'}" data-k="${k}">${esc({ 'Enviar link para trocar a senha':'Link de senha', 'Encerrar os aparelhos':'Encerrar aparelhos' }[x.texto] || x.texto)}</button>`).join(''); pe.addEventListener('click', ev => { const k = ev.target.closest('[data-k]')?.dataset.k; if (k !== undefined){ d.close(); l[k].fazer(); } }); } else pe.hidden = true;
  d.addEventListener('click', ev => { if (ev.target.closest('a[href^="#/"]')) d.close(); });
  if (adm) d.querySelector('#acs-pf').onsubmit = async ev => { ev.preventDefault(); const papel = d.querySelector('#acs-pf-p').value, reg = +d.querySelector('#acs-pf-r').value || null, muda = {};
    if (!eu && papel !== p0) muda.papel = papel; if (reg !== (c.pessoa?.registro || null)){ if (reg && acsC.contas.some(x => x.conta !== c.conta && x.pessoa?.registro === reg)) return UI.erroNoCampo('acs-pf-r', 'Esta pessoa já tem outra conta.'); muda.registro = reg; if (reg) muda.nome = acsPessoaPor(reg).nome; }
    if (!Object.keys(muda).length) return toast('Nada mudou.');
    if (muda.papel === 'admin' && !await NRO.perguntar({ titulo:`Dar a administração a ${acsContaNome(c)}?`, texto:'Ela passa a ver tudo e a mudar tudo no portal, inclusive as contas.', botao:'Dar a administração', perigo:true })) return;
    const { error } = await NRO.ocupado(d.querySelector('#acs-pf-s'), () => sb.from('perfis').update(muda).eq('id', c.conta).then(x => x, e => ({ error:e }))); if (error) return falha(error, 'Não foi possível salvar'); toast('Salvo.'); d.close(); acsDeNovo(); };
  if (acsC.antiga || !c.pessoa) return;
  const h = await acsRpc('registro_buscar', { p:{ pessoa:c.pessoa.registro, tipo:'conta', limite:8 } }), el = d.querySelector('#acs-pf-h'); if (el && h.ok && h.eventos.length) el.innerHTML = `<h3 class="acs-tit">O que aconteceu</h3>${UI.tempo(h.eventos.map(acsEvento))}`;
}
async function acsContaSenha(id){
  const c = acsContaDe(id); if (!c || !await NRO.perguntar({ titulo:'Enviar o link para trocar a senha?', texto:`Vai para ${c.email}. A senha de hoje continua valendo até a troca.`, botao:'Enviar' })) return;
  const { error } = await sb.auth.resetPasswordForEmail(c.email, { redirectTo:URL_APP() }).then(x => x || {}, e => ({ error:e })); if (error) return falha(error, 'Não foi possível enviar o link'); toast(`Link enviado para ${c.email}.`);
}
async function acsContaSair(id){
  const c = acsContaDe(id); if (!c) return; const r = await NRO.perguntar({ titulo:`Encerrar os aparelhos de ${acsContaNome(c)}?`, texto:'A pessoa sai do portal em todos e precisa entrar de novo. Pode levar até uma hora.', botao:'Encerrar', perigo:true, campoTexto:'Motivo', obrigatorio:true }); if (!r) return;
  if ((await acsFazer(null, 'conta_sessoes_encerrar', { conta:id, motivo:r.texto }, { certo:x => x.encerradas === 1 ? 'Um aparelho encerrado.' : `${x.encerradas} aparelhos encerrados.` })).ok) acsDeNovo();
}
async function acsContaBloqueia(id, bloquear){
  const c = acsContaDe(id); if (!c) return; const nome = acsContaNome(c);
  const r = await NRO.perguntar({ titulo:bloquear ? `Bloquear a conta de ${nome}?` : `Desbloquear a conta de ${nome}?`, texto:bloquear ? 'Ela sai de todos os aparelhos e não entra mais. Os acessos aos sistemas continuam na ficha: se a pessoa saiu da equipe, use a saída em Pessoas.' : 'Ela volta a entrar com a mesma senha.', botao:bloquear ? 'Bloquear' : 'Desbloquear', perigo:bloquear, campoTexto:'Motivo', obrigatorio:true }); if (!r) return;
  if ((await acsFazer(null, 'conta_bloquear', { conta:id, bloquear, motivo:r.texto }, { certo:bloquear ? 'Conta bloqueada.' : 'Conta desbloqueada.' })).ok) acsDeNovo();
}

/* ---------- convites ---------- */
function acsContasConvites(){
  if (acsC.antiga) return ''; const l = acsC.convites, ab = l.filter(c => c.situacao === 'aberto'), nome = { usado:'Entrou', vencido:'Venceu', cancelado:'Cancelado' }, fora = l.filter(c => c.situacao !== 'aberto').slice(0, 6);
  return UI.secao({ titulo:'Convites', corpoHtml:UI.lista(ab.map(c => UI.item({ iconeHtml:UI.retrato(c.pessoa), titulo:c.pessoa?.nome || c.email, quebra:true, detalhe:`${c.email}, ${UI.prazo(c.vence_em)}`, fimHtml:`<button type="button" class="n-bic" aria-label="Mais sobre o convite de ${esc(c.pessoa?.nome || c.email)}" onclick="NRO.menu(this,[{texto:'Fazer outro link',icone:'link',fazer:()=>acsConvidar(${c.pessoa?.registro || 0},'${esc(c.email)}')},'-',{texto:'Cancelar o convite',icone:'fechar',perigo:true,fazer:()=>acsConviteCancela('${esc(c.id)}')}])">${UI.ic('opcoes')}</button>` })), '<p class="acs-fraco">Nenhum convite esperando resposta.</p>')
    + (fora.length ? `<details class="acs-antes"><summary>Convites anteriores${UI.ic('baixo')}</summary>${UI.pares(fora.map(c => [c.pessoa?.nome || c.email, `${esc(nome[c.situacao] || c.situacao)}, ${esc(UI.dataCurta(c.situacao === 'usado' ? c.criado_em : c.vence_em))}`]))}</details>` : '') });
}
async function acsConviteCancela(id){ if (!await NRO.perguntar({ titulo:'Cancelar este convite?', texto:'O link deixa de funcionar na hora.', botao:'Cancelar o convite', perigo:true })) return; if ((await acsFazer(null, 'convite_cancelar', { p_id:id }, { certo:'Convite cancelado.' })).ok) acsDeNovo(); }
function acsContasSem(sem, abertos){
  const l = sem.filter(m => !abertos.has(m.registro)); if (!l.length) return '';
  return UI.secao({ titulo:'Ainda sem conta', acaoHtml:`<span class="acs-fraco">${l.length}</span>`, corpoHtml:UI.lista(l.slice(0, 8).map(m => UI.item({ iconeHtml:UI.retrato(m), titulo:m.nome, detalhe:m.cargo || '', fimHtml:acsC.antiga ? '' : `<button type="button" class="btn ghost mini" onclick="acsConvidar(${m.registro})">Convidar</button>` })))
    + (l.length > 8 ? `<p class="acs-fraco">E mais ${l.length - 8}: use Convidar, no alto.</p>` : '') + (acsC.antiga ? '<div class="n-acoes"><button type="button" class="btn ghost" onclick="acsCopiarComoEntrar()">Copiar como se cria a conta</button></div>' : '') });
}
const acsCopiarComoEntrar = () => copiar(`Acesso ao SOMA, NeuroDynamics\n1. Abra ${URL_APP()}\n2. Escolha "Criar conta" e use o e-mail que está na sua ficha (NRO ou pessoal).\n3. Confirme pelo link que chega no e-mail e entre.\nA conta começa com consulta. O resto vem dos seus grupos.`);
function acsConvidar(reg, email){
  const l = acsC.sem.map(m => [m.registro, m.cargo ? `${m.nome}, ${m.cargo}` : m.nome]), emailDe = r => { const m = (state.membros || []).find(x => x.registro === +r); return m?.email_nro || m?.email_pessoal || ''; };
  const d = NRO.janela(`<h3>Convidar para o portal</h3><p>A pessoa recebe um link que vale por sete dias e já entra ligada à ficha dela.</p><form class="acs-form">${UI.campo({ id:'acs-cv-r', rotulo:'Pessoa', valor:reg || '', opcoes:[['', l.length ? 'Escolha a pessoa' : 'Todo mundo já tem conta'], ...l], ajuda:'Só quem tem ficha e ainda não tem conta.' })}
    ${UI.campo({ id:'acs-cv-e', rotulo:'E-mail', tipo:'email', valor:email || emailDe(reg), ajuda:'O convite só funciona com este endereço.', extra:{ autocomplete:'off' } })}<div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn solid" id="acs-ok">Criar o convite</button></div></form>`);
  d.querySelector('#acs-cv-r').onchange = ev => { d.querySelector('#acs-cv-e').value = emailDe(ev.target.value); };
  d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const registro = +d.querySelector('#acs-cv-r').value, e = d.querySelector('#acs-cv-e').value.trim(); if (!registro) return UI.erroNoCampo('acs-cv-r', 'Escolha quem você quer convidar.'); if (!/^[^@\s]+@[^@\s]+\.\w+$/.test(e)) return UI.erroNoCampo('acs-cv-e', 'Confira o endereço.');
    const r = await acsFazer(d.querySelector('#acs-ok'), 'convite_criar', { registro, email:e }, { campos:{ registro:'acs-cv-r', email:'acs-cv-e' } }); if (!r.ok) return; d.close(); acsConvitePronto(acsPessoaPor(registro), e, r); };
}
function acsConvitePronto(p, email, r){
  const d = NRO.janela(`<h3>Convite de ${esc(p.nome)}</h3><p>Mande este link para ${esc(email)}. Ele aparece só agora: o portal não guarda uma cópia. ${esc(maiuscula(UI.prazo(r.vence_em)))}.</p><div class="n-miolo acs-link"><code>${esc(r.link)}</code></div>
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button><button type="button" class="btn solid" id="acs-cp">${UI.ic('copiar')}Copiar o link</button></div>`);
  d.querySelector('#acs-cp').onclick = () => copiar(r.link); d.addEventListener('close', acsDeNovo, { once:true });
}

/* ============================================================
   AGENTES DE IA
   Um agente entra em nome de uma pessoa e vê só o que ela vê. O banco
   recusa dele todo ato que muda quem entra em quê; a tela diz isso antes.
   ============================================================ */
const ACS_NUNCA = ['Aprovar ou recusar um pedido', 'Dar, renovar ou retirar um acesso', 'Convidar, ligar ou bloquear uma conta', 'Mudar um sistema, um caminho de aprovação ou uma revisão'];
const ACS_ESCOPOS = ['ler', 'ler a agenda', 'abrir pedidos', 'comentar', 'criar cartão', 'escrever atas'];
const ACS_AG_EST = { ativo:['aprovado', 'Ativo'], suspenso:['espera', 'Suspenso'], vencido:['vencido', 'Vencido'], revogado:['cancelado', 'Revogado'] };
async function pageAcsAgentes(id){
  const vez = acs.vez, cab = guia => UI.cab({ titulo:'Agentes de IA', guia, acoes:[`<button type="button" class="btn solid" onclick="acsAgenteForm()">${UI.ic('mais')}Registrar um agente</button>`] });
  acsEspera(cab('Lendo os agentes.') + UI.esqueleto(4));
  const r = await acsRpc('agentes_lista'); if (!acsAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = UI.cab({ titulo:'Agentes de IA' }) + acsSemLeitura(r, 'a lista de agentes'); return; }
  const peso = a => ['vencido', 'ativo', 'suspenso', 'revogado'].indexOf(a.situacao), l = acsC.agentes = r.agentes.slice().sort((a, b) => peso(a) - peso(b) || a.nome.localeCompare(b.nome, 'pt')), sem = r.sem_cadastro || [], vivos = l.filter(a => a.situacao === 'ativo').length;
  $('#main').innerHTML = cab(l.length ? `${acsNumero(vivos, 'agente trabalha', 'agentes trabalham')} agora${acsCuida() ? '' : ' em seu nome'}. Cada um entra com a conta de uma pessoa, que responde por ele.` : 'Um assistente que lê e prepara em seu nome. Você responde pelo que ele faz.')
    + (sem.length ? UI.nota('atencao', `<b>${sem.length === 1 ? 'Um assistente entra' : `${sem.length} assistentes entram`} sem cadastro.</b><p>${sem.map(s => `${esc(s.conector || 'Sem nome')}, ligado à conta de ${s.pessoas === 1 ? 'uma pessoa' : `${s.pessoas} pessoas`}.`).join(' ')} Registre para que alguém responda por ele.</p><div class="n-acoes">${sem.map(s => `<button type="button" class="btn ghost mini" onclick="acsAgenteForm(null,'${esc(s.conector_id)}')">Registrar ${sem.length > 1 ? esc(s.conector || '') : ''}</button>`).join('')}</div>`) : '')
    + `<div class="n-objeto"><div>${l.length ? `<div class="acs-ags">${l.map(acsAgenteCartao).join('')}</div>` : UI.vazio({ titulo:'Nenhum agente registrado', texto:'Se você usa um assistente de IA ligado à sua conta, registre-o aqui: o que ele faz passa a aparecer com o nome dele.', acaoHtml:'<button type="button" class="btn ghost" onclick="acsAgenteForm()">Registrar um agente</button>' })}</div>
      <aside class="n-lateral">${UI.secao({ titulo:'O que nenhum agente faz', corpoHtml:`<ul class="acs-nunca">${ACS_NUNCA.map(t => `<li>${UI.ic('fechar')}<span>${esc(t)}</span></li>`).join('')}</ul><p class="acs-fraco acs-tipico">Quem decide é sempre uma pessoa, aqui no portal. O banco recusa quando um agente tenta.</p>` })}</aside></div>`;
  if (id) acsAgenteFez(decodeURIComponent(id));
}
const acsAgente = id => acsC.agentes.find(a => a.id === id);
function acsAgenteCartao(a){
  const e = ACS_AG_EST[a.situacao] || ACS_AG_EST.ativo, p = a.posso || {}, id = esc(a.id);
  return `<section class="n-superficie acs-ag${a.situacao === 'revogado' ? ' fora' : ''}"><div class="acs-ag-t"><span class="acs-onde">${UI.quadro('agente', { tom:'iris' })}<span><b>${esc(a.nome)}</b><small>${esc(a.para_que || '')}</small></span></span>${UI.estado(...e)}</div>
    ${UI.pares([['Responde por ele', `<span class="acs-gente">${UI.retrato(a.dono, 'p')}${esc(a.dono?.nome || '')}</span>`], ['Faz', esc(maiuscula((a.escopos || []).join(', '))) || '<span class="acs-fraco">Ninguém escreveu ainda</span>'], ['Entra por', a.conector ? esc(a.conector) : '<span class="acs-fraco">Nenhum conector</span>'], ['Usado', a.ultimo_uso ? esc(maiuscula(UI.quando(a.ultimo_uso))) : 'Ainda não'], a.situacao !== 'revogado' && ['Até quando', acsAte(a.vence_em)]])}
    <div class="n-acoes"><button type="button" class="btn ghost mini" onclick="acsAgenteFez('${id}')">O que fez</button>${p.suspender ? `<button type="button" class="btn mini" onclick="acsAgenteMuda('${id}','suspenso')">Suspender</button>` : ''}${p.reativar ? `<button type="button" class="btn ghost mini" onclick="acsAgenteMuda('${id}','ativo')">Reativar</button>` : ''}${a.situacao === 'vencido' && p.editar ? `<button type="button" class="btn ghost mini" onclick="acsAgenteForm('${id}')">Renovar</button>` : ''}
      ${p.editar || p.revogar ? `<button type="button" class="n-bic p acs-dir" aria-label="Mais ações de ${esc(a.nome)}" onclick="acsAgenteMenu(this,'${id}')">${UI.ic('opcoes')}</button>` : ''}</div></section>`;
}
function acsAgenteMenu(bt, id){ const p = acsAgente(id).posso || {}; NRO.menu(bt, [p.editar && { texto:'Editar', icone:'editar', fazer:() => acsAgenteForm(id) }, { texto:'Ver no registro', icone:'historico', href:'#/acessos/registro?agente=' + encodeURIComponent(id) }, p.revogar && '-', p.revogar && { texto:'Revogar de vez', icone:'fechar', perigo:true, fazer:() => acsAgenteMuda(id, 'revogado') }].filter(Boolean)); }
async function acsAgenteMuda(id, situacao){
  const a = acsAgente(id), t = { suspenso:['Suspender', 'Ele para na hora. Você pode reativar quando quiser.', 'Suspenso. Ele já não entra.'], ativo:['Reativar', 'Ele volta a entrar em nome de ' + (a.dono?.nome || 'quem responde por ele') + '.', 'Reativado.'], revogado:['Revogar', 'Ele para na hora e não volta. O que já fez continua no registro.', 'Revogado.'] }[situacao];
  const r = await NRO.perguntar({ titulo:`${t[0]} ${a.nome}?`, texto:t[1], botao:t[0], perigo:situacao === 'revogado', confirma:situacao === 'ativo', campoTexto:'Motivo', obrigatorio:situacao === 'revogado' }); if (!r) return;
  if ((await acsFazer(null, 'agente_situacao', { id, situacao, motivo:r.texto || null }, { certo:t[2] })).ok) acsDeNovo();
}
async function acsAgenteFez(id){
  const a = acsAgente(id); if (!a) return; const d = NRO.folha({ titulo:a.nome, subtitulo:`Em nome de ${a.dono?.nome || 'ninguém'}`, corpoHtml:UI.esqueleto(3), peHtml:`<a class="btn ghost" href="#/acessos/registro?agente=${encodeURIComponent(id)}">Ver no registro</a>` }), r = await acsRpc('registro_buscar', { p:{ agente:id, limite:30 } }); if (!d.isConnected) return;
  d.addEventListener('click', ev => { if (ev.target.closest('a[href^="#/"]')) d.close(); });
  d.querySelector('.n-folha-corpo').innerHTML = !r.ok ? acsSemLeitura(r, 'o que este agente fez') : r.eventos.length ? UI.tempo(r.eventos.map(acsEvento)) : UI.vazio({ titulo:'Nada no registro ainda', texto:'O que ele abrir, comentar ou criar em nome da pessoa aparece aqui.' });
}
/* os escopos são o combinado: quem limita de verdade é a conta da pessoa e
   a lista do que nenhum agente faz. A tela não promete o que não cumpre */
function acsAgenteForm(id, conector){
  const a = id ? acsAgente(id) : null, esc0 = a?.escopos || ['ler'], outros = esc0.filter(e => !ACS_ESCOPOS.includes(e)), eu = state.perfil?.registro, dias = a?.vence_em ? acsDias(a.vence_em) : null;
  const d = NRO.janela(`<h3>${a ? `Editar ${esc(a.nome)}` : 'Registrar um agente'}</h3><form class="acs-form">${UI.campo({ id:'acs-ag-n', rotulo:'Nome', valor:a?.nome, exemplo:'Resumo das reuniões' })}${UI.campo({ id:'acs-ag-p', rotulo:'Para que serve', valor:a?.para_que, linhas:2, exemplo:'Escrever a ata a partir da gravação' })}
    ${acsCuida() ? UI.campo({ id:'acs-ag-d', rotulo:'Quem responde por ele', valor:a?.dono?.registro || eu, opcoes:acsOpcoesPessoa('Escolha') }) : ''}
    <div class="fld"><span class="n-rot">O que ele faz</span>${UI.escolhas({ nome:'acs-ag-e', varias:true, rotulo:'O que ele faz', valor:esc0, itens:[...ACS_ESCOPOS, ...outros].map(e => [e, maiuscula(e)]) })}<p class="n-ajuda">É o combinado, e fica no registro. O limite de verdade é a conta da pessoa: ele nunca vê mais do que ela.</p></div>
    <div class="fld"><span class="n-rot">Até quando</span>${UI.escolhas({ nome:'acs-ag-v', itens:[...(a?.vence_em && dias > 0 ? [['', `Como está, ${UI.prazo(a.vence_em)}`]] : []), [30, '30 dias'], [90, '3 meses'], [180, '6 meses']], valor:a?.vence_em && dias > 0 ? '' : 90 })}</div>
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn solid" id="acs-ok">${a ? 'Salvar' : 'Registrar'}</button></div></form>`);
  d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const v = s => d.querySelector(s)?.value.trim(), nome = v('#acs-ag-n'), para_que = v('#acs-ag-p'), escopos = [...d.querySelectorAll('[name=acs-ag-e]:checked')].map(x => x.value), n = d.querySelector('[name=acs-ag-v]:checked')?.value;
    if (nome.length < 2) return UI.erroNoCampo('acs-ag-n', 'Dê um nome.'); if (para_que.length < 3) return UI.erroNoCampo('acs-ag-p', 'Diga em uma frase para que ele serve.');
    const p = { ...(id ? { id } : {}), ...(conector ? { conector_id:conector } : {}), nome, para_que, escopos, ...(v('#acs-ag-d') ? { dono:+v('#acs-ag-d') } : {}), ...(n ? { vence_em:new Date(Date.now() + n * 864e5).toISOString().slice(0, 10) } : {}) };
    if ((await acsFazer(d.querySelector('#acs-ok'), 'agente_salvar', p, { campos:{ nome:'acs-ag-n', para_que:'acs-ag-p', dono:'acs-ag-d' }, certo:a ? 'Salvo.' : 'Agente registrado.' })).ok){ d.close(); acsDeNovo(); } };
}
