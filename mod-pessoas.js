/* ============================================================
   PESSOAS
   Quem é cada um, onde está, em que trabalha e com quem falar.

     #/pessoas                        o diretório                      aqui
     #/pessoas/<registro>[/<parte>]   a ficha                          mod-gestao.js
     #/pessoas/organograma            quem responde a quem             mod-pessoas-organograma.js
     #/pessoas/presenca               quem está no LABBIO              mod-presenca.js
     #/pessoas/entrada[/<id>]         entrada, mudança e saída         mod-pessoas-entrada.js
     #/pessoas/publicacoes            ainda na tela de antes (nucleo/rotas.js)

   O diretório é de todos. O que cada um vê a mais é decidido no banco:
   a tela só deixa de oferecer o que ele negaria. Toda chamada passa por
   pesRpc e todo ato, por pesFazer.
   ============================================================ */
const pes = { vez:0, agora:null, agoraEm:0, folha:null, rola:0, deFicha:false,
  modo:(() => { try { return localStorage.getItem('pes.modo') || 'lista'; } catch(_){ return 'lista'; } })(), quem:'equipe' };
const PES_PARTES = { organograma:['pessoas-organograma', 'pagePesOrganograma', 'Organograma'],
  presenca:['presenca', 'pagePresenca', 'Presença'], entrada:['pessoas-entrada', 'pagePesEntrada', 'Entradas e saídas'] };

async function pagePessoas(sub, sub2, ...mais){
  const vez = ++pes.vez;
  if (!sub) return pagePesDiretorio();
  const ficha = /^\d+$/.test(sub), parte = ficha ? ['gestao', 'pageFicha', 'Ficha'] : PES_PARTES[sub];
  if (!parte){ history.replaceState(null, '', location.pathname + location.search + '#/pessoas'); return pagePesDiretorio(); }
  if (typeof window[parte[1]] !== 'function'){
    $('#main').innerHTML = UI.cab({ titulo:ficha ? pesMembro(+sub)?.nome || 'Ficha' : parte[2] }) + UI.esqueleto(5);
    try { await carregarModulo(parte[0]); }
    catch(e){ if (pesAqui(vez)) $('#main').innerHTML = UI.cab({ titulo:'Tela indisponível' }) + UI.nota('erro', `<b>Não foi possível carregar esta tela.</b><p>${esc(e.message)}. Confira a conexão e recarregue a página.</p>`); return; }
    if (!pesAqui(vez)) return;
  }
  return ficha ? window[parte[1]](+sub, sub2) : window[parte[1]](sub2, ...mais);
}
/* a resposta de uma tela que já saiu da frente não desenha por cima da nova */
const pesAqui = vez => vez === pes.vez && /^#\/pessoas(\/|$|\?)/.test(location.hash);
const pesDeNovo = () => { const r = route(); return pagePessoas(r.sub, r.sub2, ...(r.mais || [])); };

/* ---------- falar com o banco ---------- */
async function pesRpc(nome, args){
  const r = await sb.rpc(nome, args).then(x => x, e => ({ error:e || {} }));
  if (r.error) return { ok:false, status:caixaFaltaFuncao(r.error) ? 'falta' : 'erro', erro:r.error };
  return { ...(r.data || {}), ok:r.data?.status === 'ok', status:r.data?.status || 'erro' };
}
const PES_MOTIVO = {
  sem_sessao:'Sessão encerrada. Entre de novo.', conta_bloqueada:'Conta bloqueada. Fale com o Depto. de Pessoal.', sem_ficha:'Conta sem vínculo com uma ficha. Fale com o Depto. de Pessoal.',
  sem_permissao:'Ato restrito ao Depto. de Pessoal e à administração.', so_no_portal:'Ato vedado a agentes de IA. Entre no portal com a sua conta.', precisa_aal2:'Este ato exige a segunda etapa de verificação.',
  nao_encontrado:'Registro não encontrado. Recarregue a página.', proprio:'Este ato não se aplica à própria ficha.', proprio_pedido:'Ninguém decide sobre o próprio acesso. Abra uma solicitação.',
  ultimo_admin:'Esta é a única conta de administração. Defina outra antes.', usar_fluxo:'Sistema crítico exige solicitação, com duas confirmações.', ja_pedido:'Já existe um registro em andamento.', ja_tem:'A pessoa já tem este acesso.',
  ja_vinculada:'Já existe uma conta vinculada a esta ficha.', encerrado:'Registro já encerrado.', ciclo:'Um grupo não pode ficar dentro de um subgrupo dele.', em_uso:'Registro ainda em uso.',
  falta:'Indisponível até a atualização do banco.', invalido:'Confira os campos.', erro:'Não foi possível concluir. Tente de novo.' };
const pesMotivo = r => r?.motivo || PES_MOTIVO[r?.status] || PES_MOTIVO.erro;
/* um ato: trava o botão, chama e diz o que aconteceu. Devolve a resposta.
   campos liga o nome do campo no banco ao id dele na tela */
async function pesFazer(bt, nome, args, { certo, campos = {}, calado } = {}){
  const r = await NRO.ocupado(bt, () => pesRpc(nome, args));
  if (r.ok){ if (certo) toast(typeof certo === 'function' ? certo(r) : certo); if (state.caixaEm) caixaEmDia(); return r; }
  if (r.status === 'erro') console.error(nome, r.erro);
  if (r.status === 'invalido' && campos[r.campo]) UI.erroNoCampo(campos[r.campo], r.motivo || 'Confira este campo.');
  else if (r.status === 'precisa_aal2') toast(pesMotivo(r), true, { rotulo:'Verificar', fazer:() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); location.hash = '#/conta/seguranca'; } });
  else if (!calado) toast(pesMotivo(r), true);
  return r;
}
/* a tela que não pôde ler: diz por quê e o próximo passo */
function pesSemLeitura(r, oque){
  if (r.status === 'sem_permissao') return UI.nota('neutra', '<b>Acesso restrito à administração.</b>');
  if (r.status === 'precisa_aal2') return UI.nota('atencao', `<b>Segunda etapa de verificação necessária.</b><div class="n-acoes"><a class="btn solid" href="#/conta/seguranca">Verificar</a></div>`);
  if (r.status === 'falta') return UI.nota('atencao', '<b>Indisponível até a atualização do banco.</b>');
  return UI.nota('erro', `<b>Não foi possível carregar ${esc(oque)}.</b><p>Confira a conexão e tente de novo.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="pesDeNovo()">Tentar de novo</button></div>`);
}

/* ---------- a gente ---------- */
const PES_FORA = ['Desligado', 'Egresso', 'Sob demanda'];
const pesNaEquipe = m => !!m && !PES_FORA.includes(m.status);
const pesMembro = r => (state.membros || []).find(m => m.registro === +r) || null;
const pesEu = () => state.perfil?.registro ?? null;
const pesPorNome = (a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR');
const pesEquipe = () => (state.membros || []).filter(pesNaEquipe).sort(pesPorNome);
const pesLidera = r => pesEquipe().filter(m => m.gestor_registro === +r);
const pesOpcoes = (vazio = 'Escolha', filtro = () => true) => [['', vazio], ...pesEquipe().filter(filtro).map(m => [m.registro, m.cargo ? `${m.nome}, ${m.cargo}` : m.nome])];
const pesHref = m => '#/pessoas/' + (m.registro ?? m);
/* a foto da ficha ou a do repositório, na extensão que existir; sem nenhuma, as iniciais */
function pesRetrato(m, tam){
  const u = m?.foto_url || (m?.registro != null ? `${FOTOS_BASE}${m.registro}.jpg` : null), i = primeirasLetras(m?.nome);
  return `<span class="n-retrato${tam ? ' ' + tam : ''}" aria-hidden="true">${u ? `<img src="${esc(u)}" alt="" loading="lazy" data-i="${esc(i)}"${m.foto_url ? '' : ` data-reg="${m.registro}"`} onerror="pesFotoErro(this)">` : esc(i)}</span>`;
}
function pesFotoErro(img){
  const i = +(img.dataset.ext || 0) + 1;
  if (img.dataset.reg && i < FOTO_EXTS.length){ img.dataset.ext = i; img.src = FOTOS_BASE + img.dataset.reg + '.' + FOTO_EXTS[i]; }
  else img.replaceWith(img.dataset.i);
}
const pesPessoa = (m, sub, tam) => m ? `<span class="n-pessoa">${pesRetrato(m, tam)}<span><b>${esc(m.nome)}</b>${sub === false || !(sub ?? m.cargo) ? '' : `<small>${esc(sub ?? m.cargo)}</small>`}</span></span>` : '';
const pesTrainee = m => ehTrainee(m) ? '<span class="n-tag pes-trainee">Trainee</span>' : '';
const pesItem = (m, op = {}) => UI.item({ href:pesHref(m), iconeHtml:pesRetrato(m, op.tam), titulo:m.nome, detalhe:op.detalhe ?? m.cargo, detalheHtml:op.detalheHtml, fimHtml:op.fimHtml, onclick:op.onclick });
/* os grupos da pessoa, os postos na ficha antes dos que vêm por um subgrupo */
function pesGrupos(m){
  const ordem = new Map((state.grupos || []).map((g, i) => [g.nome, i]));
  return [...gruposEfetivos(m)].map(nome => ({ nome, direto:(m.grupos || []).includes(nome), via:viaDoGrupo(m, nome), prefixo:grupoPorNome(nome)?.prefixo }))
    .sort((a, b) => b.direto - a.direto || (ordem.get(a.nome) ?? 1e6) - (ordem.get(b.nome) ?? 1e6) || a.nome.localeCompare(b.nome, 'pt-BR'));
}
const pesEtiqueta = g => `<${g.prefixo ? `a href="#/diretorio/grupos/${encodeURIComponent(g.prefixo)}"` : 'span'} class="n-tag pes-g${g.direto ? '' : ' herdado'}" data-dica="${esc(g.direto ? 'Na ficha' : `Pelo grupo ${g.via}`)}">${esc(g.nome)}</${g.prefixo ? 'a' : 'span'}>`;
const pesEtiquetas = (m, vazio = 'Sem grupo') => { const l = pesGrupos(m); return l.length ? `<span class="pes-gs">${l.map(pesEtiqueta).join('')}</span>` : `<span class="pes-fraco">${esc(vazio)}</span>`; };

/* ---------- onde cada um está hoje ----------
   O check-in das últimas quatro horas, o status do dia e os intervalos da
   agenda. Quem está fora aparece só com "até quando": o motivo é da
   pessoa e de quem decide. */
async function pesAgora(forcar){
  if (pes.agora && !forcar && Date.now() - pes.agoraEm < 60e3) return pes.agora;
  const ler = q => q.then(r => r.error ? [] : r.data || [], () => []), agora = new Date(), iso = agora.toISOString();
  const [ck, st, au] = await Promise.all([
    ler(sb.from('presencas').select('registro,registrado_em').gte('registrado_em', new Date(Date.now() - 4 * 36e5).toISOString()).order('registrado_em', { ascending:false }).limit(300)),
    ler(sb.from('status_membro').select('registro,tipo,local,definido_em')),
    ler(sb.from('agenda_ausencias').select('registro,tipo,inicio,fim').lte('inicio', iso).gte('fim', iso))]);
  const lab = new Map(), dia = new Map(), int = new Map();
  ck.filter(r => new Date(r.registrado_em) > Date.now() - 4 * 36e5).forEach(r => { if (!lab.has(r.registro)) lab.set(r.registro, r.registrado_em); });
  st.filter(s => new Date(s.definido_em).toDateString() === agora.toDateString()).forEach(s => dia.set(s.registro, s));
  au.filter(a => a.inicio <= iso && a.fim >= iso).forEach(a => int.set(a.registro, a));
  pes.agoraEm = Date.now();
  return pes.agora = { lab, dia, int };
}
const pesAte = v => { const d = new Date(v); return d.toDateString() === new Date().toDateString() ? `até ${presHoraCurta(d)}` : `até ${d.toLocaleDateString('pt-BR', { day:'numeric', month:'long' })}`; };
const presHoraCurta = d => new Date(d).toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });
function pesOnde(m){
  const a = pes.agora; if (!a || !pesNaEquipe(m)) return null;
  const st = a.dia.get(m.registro), int = a.int.get(m.registro), nota = st ? st.tipo === 'nao_perturbe' ? 'Não perturbe' : st.local || '' : '';
  if (a.lab.has(m.registro)) return { chave:'lab', texto:'No LABBIO', nota:nota || `desde ${presHoraCurta(a.lab.get(m.registro))}` };
  if (int?.tipo === 'no_lab') return { chave:'lab', texto:'No LABBIO', nota:nota || pesAte(int.fim) };
  if (int?.tipo === 'remoto') return { chave:'remoto', texto:'Remoto', nota:nota || pesAte(int.fim) };
  if (int) return { chave:'fora', texto:'Fora', nota:pesAte(int.fim) };
  if (nota) return { chave:'dia', texto:nota, nota:'' };
  return null;
}
const pesOndeHtml = (m, vazio = '') => { const o = pesOnde(m); return o ? `<span class="pes-onde ${o.chave}"><i aria-hidden="true"></i><span>${esc(o.texto)}${o.nota ? ` <small>${esc(o.nota)}</small>` : ''}</span></span>` : vazio; };
const PES_ESTADO = { 'Ativo':['aprovado', 'Ativo'], 'Em pausa / avaliação':['espera', 'Em pausa'], 'Sob demanda':['aberto', 'Sob demanda'], 'Desligado':['cancelado', 'Desligado'], 'Egresso':['cancelado', 'Egresso'] };
const pesEstado = m => { const [k, t] = PES_ESTADO[m.status] || ['rascunho', m.status || 'Sem situação']; return UI.estado(k, t); };

/* ---------- as peças que as telas do espaço dividem ---------- */
/* um formulário numa janela. enviar(form, botao) devolve false para ficar aberta */
function pesForma({ titulo, info, guia, guiaHtml, corpoHtml, botao = 'Salvar', classe = 'solid', tamanho, antesHtml = '', enviar }){
  const d = NRO.janela(`${info ? `<div class="n-tit"><h3>${esc(titulo)}</h3>${UI.info(info, `Sobre ${titulo}`)}</div>` : `<h3>${esc(titulo)}</h3>`}${guiaHtml || guia ? `<p>${guiaHtml || esc(guia)}</p>` : ''}<form class="pes-forma" novalidate>${corpoHtml}
    <div class="n-acoes">${antesHtml}<button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn ${classe}">${esc(botao)}</button></div></form>`, { tamanho });
  const f = d.querySelector('form');
  f.onsubmit = async ev => { ev.preventDefault(); if (await enviar(f, f.querySelector('.n-acoes .btn:last-child')) !== false) d.close(); };
  return d;
}
const pesDobra = (titulo, n, corpo) => `<details class="n-superficie pes-dobra"><summary><h2>${esc(titulo)}</h2><span class="n-n">${n}</span>${UI.ic('baixo', 'p')}</summary>${corpo}</details>`;
const PES_JORNADA = { entrada:['Entrada', 'pessoa-mais', 'cortex'], mudanca:['Mudança', 'recalcular', 'ion'], saida:['Saída', 'sair', 'ritmo'] };
/* o quadro de um sistema, no tom do tipo dele */
const PES_TIPO = { sistema:['sistema', 'nexo'], repositorio:['codigo', 'iris'], pasta:['pasta', 'glia'], local:['local', 'ritmo'], documento:['documento', 'glia'], conta:['conta', 'nexo'] };
const pesQuadro = i => { const [ic, tom] = PES_TIPO[i?.tipo] || PES_TIPO.sistema; return UI.quadro(window.NRO_ICONES?.[i?.icone] ? i.icone : ic, { tom }); };

/* ---------- o que um grupo dá ----------
   Os acessos dos perfis ligados a ele, o papel no portal e o quadro. Quem
   está num grupo está nos de cima, então vale a conta toda de grupos.
   Os perfis são lidos uma vez; sem permissão, a lista vem nula e a tela
   mostra só o papel e os quadros. */
function pesPerfis(forcar){
  if (!pes.perfis || forcar) pes.perfis = pesRpc('perfis_lista').then(r => r.ok ? (r.perfis || []).filter(f => f.ativo !== false) : null);
  return pes.perfis;
}
function pesDaoOs(grupos, perfis){
  const nomes = gruposEfetivos({ grupos }), d = new Map();
  (perfis || []).filter(f => f.grupo && nomes.has(f.grupo.nome)).forEach(f => f.itens.forEach(x => d.set(`a${x.item.id}`, { tipo:'acesso', item:x.item, nome:x.item.nome, detalhe:[x.nivel_nome, x.dias && `por ${x.dias} dias`].filter(Boolean).join(', '), por:f.grupo.nome, perfil:f.nome })));
  nomes.forEach(n => { const g = grupoPorNome(n), p = g && papelDoGrupo(g.id);
    if (p) d.set(`p${p}`, { tipo:'papel', nome:PAPEIS[p] || p, detalhe:'papel no portal', por:n });
    if (g && g.quadro !== false) d.set(`q${g.id}`, { tipo:'quadro', nome:`Quadro de ${n}`, detalhe:'cria e move atividades', por:n }); });
  return d;
}
function pesEfeito(antes, depois, perfis){
  const a = pesDaoOs(antes, perfis), b = pesDaoOs(depois, perfis);
  return { ganha:[...b].filter(([k]) => !a.has(k)).map(([, v]) => v), perde:[...a].filter(([k]) => !b.has(k)).map(([, v]) => v) };
}
const PES_DA = { acesso:x => pesQuadro(x.item), papel:() => UI.quadro('escudo', { tom:'nexo' }), quadro:() => UI.quadro('atividades', { tom:'cortex' }) };
const pesDaLinha = x => `<li>${PES_DA[x.tipo](x)}<span><b>${esc(x.nome)}</b>${x.detalhe ? `<small>${esc(x.detalhe)}</small>` : ''}</span></li>`;
function pesEfeitoHtml({ ganha, perde }, vazio = ''){
  const lado = (t, l, c) => l.length ? `<div class="${c}"><h4>${t}</h4><ul class="pes-da">${l.map(pesDaLinha).join('')}</ul></div>` : '';
  return ganha.length || perde.length ? `<div class="pes-efeito">${lado('Passa a ter', ganha, 'mais')}${lado(`Deixa de ter${perde.some(x => x.tipo === 'acesso') ? ' ' + UI.info('Acessos concedidos por solicitação continuam.', 'Sobre os acessos') : ''}`, perde, 'menos')}</div>` : vazio && `<p class="pes-fraco">${esc(vazio)}</p>`;
}
/* uma árvore pelo teclado: setas andam, direita abre, esquerda fecha ou sobe */
function pesTeclas(ev, alternar){
  const el = ev.target.closest('.org-p'); if (!el || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
  ev.preventDefault();
  const l = [...ev.currentTarget.querySelectorAll('.org-p')], i = l.indexOf(el), abre = el.previousElementSibling, aberto = abre?.getAttribute('aria-expanded');
  if (ev.key === 'ArrowRight'){ if (aberto === 'false') return alternar(el.dataset.ramo); if (aberto === 'true') l[i + 1]?.focus(); return; }
  if (ev.key === 'ArrowLeft'){ if (aberto === 'true') return alternar(el.dataset.ramo); el.closest('ul').closest('li')?.querySelector('.org-p')?.focus(); return; }
  (ev.key === 'Home' ? l[0] : ev.key === 'End' ? l.at(-1) : l[i + (ev.key === 'ArrowDown' ? 1 : -1)])?.focus();
}
/* depois de mexer em quem está onde, a memória e o menu acompanham o banco */
async function pesReler(){
  const r = await sb.from('membros').select('registro,grupos');
  (r.data || []).forEach(x => { const m = pesMembro(x.registro); if (m) m.grupos = x.grupos; });
  if (typeof desenharMenu === 'function') desenharMenu();
}
/* o convite aparece uma vez só: o portal não guarda o link */
function pesConvidar(reg, depois){
  const m = pesMembro(reg); if (!m) return;
  pesForma({ titulo:`Convidar ${primeiroNome(m.nome)} para o portal`, info:'O link vale por sete dias, só funciona com este e-mail e já vincula a conta à ficha.', botao:'Criar convite',
    corpoHtml:UI.campo({ id:'pes-cv', rotulo:'E-mail', tipo:'email', valor:m.email_nro || m.email_pessoal || '', extra:{ autocomplete:'off' } }),
    enviar:async (f, bt) => {
      const email = f.querySelector('#pes-cv').value.trim(); if (!/^[^@\s]+@[^@\s]+\.\w+$/.test(email)){ UI.erroNoCampo('pes-cv', 'Informe um e-mail completo.'); return false; }
      const r = await pesFazer(bt, 'convite_criar', { p:{ registro:reg, email } }, { campos:{ email:'pes-cv', registro:'pes-cv' } }); if (!r.ok) return false;
      const d = NRO.janela(`<h3>Convite de ${esc(m.nome)}</h3><p>Envie o link para ${esc(email)}. Ele aparece só agora e ${esc(UI.prazo(r.vence_em))}.</p><div class="n-miolo pes-link"><code>${esc(r.link)}</code></div>
        <div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button><button type="button" class="btn solid">${UI.ic('copiar')}Copiar link</button></div>`);
      d.querySelector('.btn.solid').onclick = () => copiar(r.link); if (depois) d.addEventListener('close', depois, { once:true });
    } });
}

/* ============================================================
   O DIRETÓRIO
   Uma superfície só, com a busca e os filtros; a mesma lista em linhas
   ou em cartões. Clicar abre a pessoa ao lado, sem sair da lista; com
   Ctrl, ou pelo botão da folha, abre a ficha inteira.
   ============================================================ */
async function pagePesDiretorio(){
  const vez = pes.vez, q = new URLSearchParams(location.hash.split('?')[1] || ''), gere = podeQuadro();
  pes.quem = gere && q.get('quem') === 'fora' ? 'fora' : 'equipe';
  pes.termo = null;
  $('#main').innerHTML = UI.cab({ titulo:'Pessoas', id:'pes-tit', guiaHtml:`<span id="pes-guia">${esc(pesGuia())}</span>`,
      acoes:[gere && `<button type="button" class="btn ghost" onclick="pesPlanilha()">${UI.ic('baixar')}Baixar planilha</button>`, can() && `<button type="button" class="btn solid" onclick="pesNova(this)">${UI.ic('pessoa-mais')}Nova pessoa</button>`].filter(Boolean) })
    + (gere ? UI.secoes([['equipe', 'Na equipe', '#/pessoas', pesEquipe().length], ['fora', 'Fora da equipe', '#/pessoas?quem=fora', (state.membros || []).filter(m => !pesNaEquipe(m)).length]], pes.quem, 'Pessoas') : '')
    + `${pes.quem === 'fora' ? '' : `<div id="pes-topo" class="n-widgets pes-topo">${pesTopo()}</div>`}${pesTabela(q)}${can() ? '<div id="pes-ocorr"></div>' : ''}`;
  pesPorCartoes();
  if (pes.deFicha){ const y = pes.rola; pes.deFicha = false; pes.rola = 0; requestAnimationFrame(() => window.scrollTo({ top:y, behavior:'instant' })); }
  await pesAgora(); if (!pesAqui(vez)) return;
  $('#pes-guia').textContent = pesGuia(); if ($('#pes-topo')) $('#pes-topo').innerHTML = pesTopo(); pesRelistar();
  if (can()) pesDeQuemCuida(vez);
}
const pesTodos = () => (state.membros || []).filter(m => pes.quem === 'fora' ? !pesNaEquipe(m) : pesNaEquipe(m));
function pesGuia(){
  const n = pesEquipe().length, a = pes.agora, lab = a ? pesEquipe().filter(m => pesOnde(m)?.chave === 'lab').length : null, fora = a ? pesEquipe().filter(m => pesOnde(m)?.chave === 'fora').length : 0;
  return `${n} ${n === 1 ? 'pessoa' : 'pessoas'} na equipe${lab == null ? '' : `, ${lab || 'nenhuma'} no LABBIO agora`}${fora ? `, ${fora} fora` : ''}.`;
}

/* ---------- no alto: quem está lá, quem está fora, o que espera ---------- */
function pesTopo(){
  const a = pes.agora, eq = pesEquipe(), lab = a ? eq.filter(m => pesOnde(m)?.chave === 'lab') : [], fora = a ? eq.filter(m => ['fora', 'remoto'].includes(pesOnde(m)?.chave)) : [];
  const deps = [...eq.reduce((x, m) => x.set(m.departamento || 'Sem departamento', (x.get(m.departamento || 'Sem departamento') || 0) + 1), new Map())].sort((x, y) => y[1] - x[1]);
  const rosto = m => `<li><button type="button" class="pes-rosto" onclick="pesEspiar(${m.registro})">${pesRetrato(m, 'g')}<b>${esc(primeiroNome(m.nome))}</b><small>${esc(pesOnde(m).nota)}</small></button></li>`;
  return UI.widget({ titulo:'No LABBIO agora', tam:'w5', luz:true, acaoHtml:'<a href="#/pessoas/presenca">Presença</a>', corpoHtml:!a ? UI.esqueleto(1)
      : lab.length ? `<div class="pes-lab"><b>${lab.length}<i>${lab.length === 1 ? 'pessoa' : 'pessoas'}</i></b><ul class="pes-rostos">${lab.slice(0, 6).map(rosto).join('')}${lab.length > 6 ? `<li><button type="button" class="pes-rosto mais" onclick="pesFiltrar('situacao','lab')"><span class="n-retrato g">${lab.length - 6}</span><b>e mais</b></button></li>` : ''}</ul></div>`
      : '<p class="pes-nada">Nenhum check-in nas últimas quatro horas.</p>' })
    + UI.widget({ titulo:'Fora do LABBIO hoje', tam:'w3', corpoHtml:!a ? UI.esqueleto(1) : fora.length ? `<ul class="pes-longe">${fora.slice(0, 4).map(m => `<li><button type="button" onclick="pesEspiar(${m.registro})">${pesRetrato(m, 'p')}<b>${esc(primeiroNome(m.nome))}</b><span>${esc(pesOnde(m).chave === 'remoto' ? `remoto ${pesOnde(m).nota}` : pesOnde(m).nota)}</span></button></li>`).join('')}</ul>${fora.length > 4 ? `<p class="fim pes-nada">E mais ${fora.length - 4}.</p>` : ''}`
      : '<p class="pes-nada">Nenhuma ausência marcada.</p>' })
    + UI.widget({ titulo:'Por departamento', tam:'w4', corpoHtml:`<ul class="pes-deps">${deps.slice(0, 6).map(([d, n]) => `<li><button type="button" onclick="pesFiltrar('departamento',${esc(JSON.stringify(d))})"><span>${esc(d)}</span><i style="--p:${Math.round(n / deps[0][1] * 100)}%" aria-hidden="true"></i><b>${n}</b></button></li>`).join('')}</ul>` });
}

/* ---------- a lista ---------- */
function pesTabela(q){
  const gere = podeQuadro(), deps = [...new Set((state.membros || []).filter(m => gere || pesNaEquipe(m)).map(m => m.departamento || 'Sem departamento'))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const usados = new Set((state.membros || []).filter(m => gere || pesNaEquipe(m)).flatMap(m => [...gruposEfetivos(m)]));
  /* o catálogo na ordem de Grupos, inclusive o guarda-chuva sem ninguém direto; no fim, o que só existe em ficha antiga */
  const grupos = [...(state.grupos || []).map(g => g.nome), ...[...usados].filter(n => !grupoPorNome(n)).sort((a, b) => a.localeCompare(b, 'pt-BR'))];
  const doLink = Object.fromEntries(['departamento', 'grupo', 'situacao'].map(k => [k, q?.get(k)]).filter(([, v]) => v));
  return UI.tabela({ id:'pessoas', rotulo:pes.quem === 'fora' ? 'Pessoas fora da equipe' : 'Pessoas da equipe', linhas:pesTodos(), chave:m => m.registro, conta:['pessoa', 'pessoas'], ordem:['nome', 1], porVez:60,
    ...(Object.keys(doLink).length || q?.get('q') ? { inicial:{ busca:q.get('q') || '', filtros:doLink } } : {}),
    colunas:pes.colunas = [
      { chave:'nome', nome:'Pessoa', valor:m => m.nome, html:m => `${pesPessoa(m)}${pesTrainee(m)}`, cel:'nome' },
      { chave:'departamento', nome:'Departamento', valor:m => m.departamento || '', cel:'sub' },
      { chave:'grupos', nome:'Grupos', ordena:false, valor:m => pesGrupos(m).map(g => g.nome).join(', '), html:m => { const l = pesGrupos(m); return l.length ? `<span class="pes-gs" title="${esc(l.map(g => g.nome).join(', '))}">${l.slice(0, 2).map(g => `<span class="n-tag">${esc(g.nome)}</span>`).join('')}${l.length > 2 ? `<span class="pes-fraco">e mais ${l.length - 2}</span>` : ''}</span>` : ''; }, cel:'nao' },
      { chave:'gestor', nome:'Gestor', valor:m => pesMembro(m.gestor_registro)?.nome || '', html:m => m.gestor_registro ? esc(pesCurto(pesMembro(m.gestor_registro))) : '', cel:'nao' },
      { chave:'agora', nome:'Hoje', valor:m => pesOnde(m)?.texto || '', html:m => pesNaEquipe(m) ? pesOndeHtml(m) || (m.status === 'Ativo' ? '' : pesEstado(m)) : pesEstado(m), cel:'fim' },
      ...(gere ? [{ chave:'registro', nome:'Registro', valor:m => m.registro, html:m => `<span class="n-cod">${pad3(m.registro)}</span>`, num:true, cel:'nao' },
        { chave:'status', nome:'Situação', valor:m => m.status, escondida:true }, { chave:'email_nro', nome:'E-mail da NRO', valor:m => m.email_nro || '', escondida:true }, { chave:'cargo', nome:'Cargo', valor:m => m.cargo || '', escondida:true }] : []),
      ...(pes.termo ? [{ chave:'termo', nome:'Termo', ordena:false, valor:m => PES_TERMO[pes.termo[m.registro]?.situacao]?.[1] || '', html:pesTermo, cel:'nao' }] : [])],
    busca:{ exemplo:gere ? 'Nome, cargo, e-mail ou registro' : 'Nome, cargo ou grupo', texto:m => [m.nome, m.cargo, m.departamento, m.email_nro, ...gruposEfetivos(m), ...(gere ? [m.email_pessoal, m.registro] : [])].join(' ') },
    filtros:[{ chave:'departamento', nome:'Departamento', opcoes:deps.map(d => [d, d]), valor:m => m.departamento || 'Sem departamento' },
      { chave:'grupo', nome:'Grupo', opcoes:grupos.map(g => [g, g]), valor:m => [...gruposEfetivos(m)] },
      { chave:'situacao', nome:'Situação', opcoes:pes.quem === 'fora' ? [['Desligado', 'Desligados'], ['Egresso', 'Egressos'], ['Sob demanda', 'Sob demanda']] : [['lab', 'No LABBIO agora'], ['remoto', 'Remoto hoje'], ['fora', 'Fora hoje'], ['trainee', 'Trainees'], ['Ativo', 'Ativos'], ['Em pausa / avaliação', 'Em pausa']],
        valor:m => [pesOnde(m)?.chave, ehTrainee(m) && 'trainee', m.status].filter(Boolean) }],
    href:pesHref, apagada:m => !pesNaEquipe(m), aoMudar:pesPorCartoes,
    extraHtml:`${UI.recorte([['lista', 'Lista'], ['cartoes', 'Grade']], pes.modo, 'pesModo', 'Exibição')}`,
    vazio:{ titulo:pes.quem === 'fora' ? 'Nenhuma pessoa fora da equipe.' : 'Nenhuma pessoa na equipe.' } });
}
const pesCurto = m => { const p = String(m?.nome || '').split(' ').filter(Boolean); return p.length > 1 ? `${p[0]} ${p[p.length - 1]}` : p[0] || ''; };
function pesRelistar(){ NRO.tabela('pessoas')?.linhas(pesTodos()); pesPorCartoes(); }
function pesModo(v){ pes.modo = v; try { localStorage.setItem('pes.modo', v); } catch(_){} pesMarcar('Exibição', v); pesPorCartoes(); }
const pesMarcar = (rotulo, v) => document.querySelectorAll(`#n-tab-pessoas .n-recorte[aria-label="${rotulo}"] button`).forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('onclick').includes(`'${v}'`))));
function pesFiltrar(k, v){ const t = NRO.tabela('pessoas'); if (!t) return; t.filtrar(k, v); pesPorCartoes(); $('#n-tab-pessoas').scrollIntoView({ block:'start', behavior:'smooth' }); }

/* a mesma lista em cartões: a busca e os filtros são os da tabela */
function pesPorCartoes(){
  const el = $('#n-tab-pessoas'); if (!el) return;
  let c = el.querySelector('.pes-cartoes'); if (!c){ c = document.createElement('ul'); c.className = 'pes-cartoes'; el.append(c); }
  const l = pes.modo === 'cartoes' ? NRO.tabela('pessoas').visiveis() : [];
  el.classList.toggle('em-cartoes', !!l.length);
  c.innerHTML = l.map(m => `<li class="pes-cartao${pesNaEquipe(m) ? '' : ' saiu'}">${pesRetrato(m, 'g')}<div><a class="n-cobre" href="${pesHref(m)}">${esc(m.nome)}</a><small>${esc(m.cargo || 'Sem cargo')}</small></div>
    <p>${esc(m.departamento || 'Sem departamento')}${pesTrainee(m)}</p><div class="pes-cartao-pe">${pesOndeHtml(m) || (m.status === 'Ativo' ? m.gestor_registro && pesMembro(m.gestor_registro) ? `<span class="pes-fraco">Gestor: ${esc(pesCurto(pesMembro(m.gestor_registro)))}</span>` : '' : pesEstado(m))}</div></li>`).join('');
}
/* clicar abre ao lado; Ctrl, Shift e o botão do meio seguem para a ficha */
document.addEventListener('click', ev => {
  const a = ev.target.closest?.('#n-tab-pessoas a.n-cobre'); if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
  ev.preventDefault(); pesEspiar(+a.getAttribute('href').split('/').pop());
});

/* ---------- a pessoa ao lado da lista ---------- */
async function pesEspiar(reg){
  const m = pesMembro(reg); if (!m) return;
  const t = NRO.tabela('pessoas'), l = $('#n-tab-pessoas') ? t?.visiveis() || [] : [], i = l.findIndex(x => x.registro === reg);
  const sub = [m.cargo, m.departamento].filter(Boolean).join(', '), vizinho = (n, ic, nome) => `<button type="button" class="n-bic" aria-label="${nome}"${l[n] ? ` onclick="pesEspiar(${l[n].registro})"` : ' disabled'}>${UI.ic(ic)}</button>`;
  const pe = `<a class="btn solid" href="${pesHref(m)}" onclick="pesIrFicha()">Abrir ficha</a>${m.email_nro ? `<a class="btn ghost" href="mailto:${esc(m.email_nro)}">${UI.ic('email')}Enviar e-mail</a>` : ''}${i >= 0 && l.length > 1 ? `<span class="pes-vai"><span class="pes-fraco">${i + 1} de ${l.length}</span>${vizinho(i - 1, 'voltar', 'Pessoa anterior')}${vizinho(i + 1, 'direita', 'Próxima pessoa')}</span>` : ''}`;
  let d = pes.folha;
  if (d?.open){ const foco = document.activeElement?.getAttribute('aria-label'); d.querySelector('h2').textContent = m.nome; d.querySelector('.n-folha-topo .n-ajuda').textContent = sub; d.querySelector('.n-folha-corpo').innerHTML = pesEspiarCorpo(m); d.querySelector('.n-folha-pe').innerHTML = pe; if (foco) d.querySelector(`.n-folha-pe [aria-label="${foco}"]:not([disabled])`)?.focus(); }
  else d = pes.folha = NRO.folha({ titulo:m.nome, subtitulo:sub || 'Sem cargo', corpoHtml:pesEspiarCorpo(m), peHtml:pe, aoFechar:() => { pes.folha = null; } });
  d.dataset.reg = reg;
  if (!pes.agora){ await pesAgora(); if (d.open && +d.dataset.reg === reg) d.querySelector('.n-folha-corpo').innerHTML = pesEspiarCorpo(m); }
  const v = await pesRpc('pessoa_ver', { p_registro:reg });
  if (v.ok && d.open && +d.dataset.reg === reg) d.querySelector('.n-folha-corpo').innerHTML = pesEspiarCorpo(m, v);
}
function pesEspiarCorpo(m, v){
  const gestor = pesMembro(m.gestor_registro), lid = pesLidera(m.registro), trab = projetosETrabalhosHTML(m), sub = v?.pessoa?.substituto, ac = v?.acessos;
  const vence = (ac || []).filter(a => a.situacao === 'ativo' && a.vence_em && new Date(a.vence_em) < Date.now() + 14 * 864e5).length;
  return `<div class="pes-capa">${pesRetrato(m, 'gg')}<div>${pesOndeHtml(m) || pesEstado(m)}${m.status !== 'Ativo' && pesOndeHtml(m) ? pesEstado(m) : ''}${pesTrainee(m)}
      ${m.email_nro ? `<a class="pes-ln" href="mailto:${esc(m.email_nro)}">${esc(m.email_nro)}</a>` : '<span class="pes-fraco">Sem e-mail da NRO</span>'}</div></div>
    ${UI.pares([gestor && ['Gestor', `<button type="button" class="pes-liga" onclick="pesEspiar(${gestor.registro})">${pesPessoa(gestor, false, 'p')}</button>`],
      sub && ['Substituto', `<button type="button" class="pes-liga" onclick="pesEspiar(${sub.registro})">${pesPessoa(sub, false, 'p')}</button>`],
      lid.length && ['Equipe', `<span class="pes-varios">${lid.map(x => `<button type="button" class="pes-liga" onclick="pesEspiar(${x.registro})">${pesPessoa(x, false, 'p')}</button>`).join('')}</span>`],
      ['Grupos', pesEtiquetas(m)], trab && ['Projetos e trabalhos', trab],
      ac && ['Acessos', `<a class="pes-ln" href="${pesHref(m)}/acessos" onclick="pesIrFicha()">${ac.length === 1 ? '1 acesso' : `${ac.length} acessos`}</a>${vence ? `, ${vence === 1 ? '1 vence' : `${vence} vencem`} em até duas semanas` : ''}`],
      v?.jornadas?.some(j => ['aberta', 'marcada'].includes(j.estado)) && ['Em andamento', v.jornadas.filter(j => ['aberta', 'marcada'].includes(j.estado)).map(j => `<a class="pes-ln" href="#/pessoas/entrada/${esc(j.id)}">${esc(PES_JORNADA[j.tipo][0])}, ${j.feitos} de ${j.total} passos</a>`).join('<br>')]])}`;
}
/* a volta da ficha encontra a lista onde ela estava */
function pesIrFicha(){ pes.rola = window.scrollY; pes.folha?.close(); }

/* ---------- de quem cuida: o que espera, os termos e as últimas ocorrências ---------- */
async function pesDeQuemCuida(vez){
  const saiu = (state.membros || []).filter(m => ['Desligado', 'Egresso'].includes(m.status)).map(m => m.registro), ler = q => q.then(r => r.error ? [] : r.data || [], () => []);
  const [ac, sin, av, termo, notas, disc] = await Promise.all([
    saiu.length ? ler(sb.from('acessos_concedidos').select('registro').eq('ativo', true).in('registro', saiu)) : [],
    ler(sb.from('apontamento_itens').select('id').eq('sinalizado', true).eq('tratado', false)),
    ler(sb.from('avaliacoes').select('id').eq('encaminhar_pessoal', true).eq('tratado', false)),
    pesRpc('termo_painel'),
    ler(sb.from('ocorrencias').select('*, membro:membros(nome)').order('data', { ascending:false }).order('criado_em', { ascending:false }).limit(8)),
    state.obrigacao?.acomp?.pessoal ? pesRpc('disciplina_painel') : null]);
  if (!pesAqui(vez) || !$('#n-tab-pessoas')) return;
  const com = [...new Set(ac.map(a => a.registro))], pend = sin.length + av.length;
  if (com.length || pend) ($('#pes-topo') || $('#n-tab-pessoas')).insertAdjacentHTML('beforebegin', `<div id="pes-espera">${com.length ? UI.nota('erro', `<b>${com.length} ${com.length === 1 ? 'pessoa' : 'pessoas'} fora da equipe com acesso ativo.</b><div class="n-acoes">${com.slice(0, 5).map(r => `<a class="btn ghost" href="${pesHref(r)}/acessos">${esc(pesCurto(pesMembro(r)))}</a>`).join('')}</div>`) : ''}
    ${pend ? UI.nota('atencao', `<b>${pend} ${pend === 1 ? 'encaminhamento' : 'encaminhamentos'} para o Depto. de Pessoal.</b><p>${[sin.length && `${sin.length} do reporte semanal`, av.length && `${av.length} de avaliação`].filter(Boolean).join(' e ')}.</p>`) : ''}</div>`);
  if (termo.ok){
    pes.termo = Object.fromEntries((termo.pessoas || []).map(p => [p.registro, p]));
    const t = $('#n-tab-pessoas'); if (t && !t.contains(document.activeElement)){ t.outerHTML = pesTabela(); pesPorCartoes(); }
  }
  /* as do Acompanhamento e as anotações da ficha, na mesma linha do tempo */
  const oc = [...notas.map(o => ({ registro:o.registro, nome:o.membro?.nome, tipo:o.tipo, texto:o.descricao, data:o.data })),
    ...(disc?.pontos || []).filter(p => p.situacao !== 'anulado').map(p => ({ registro:p.pessoa.registro, nome:p.pessoa.nome, tipo:p.nome, texto:p.relato, data:p.fato_em }))].sort((a, b) => a.data < b.data ? 1 : -1).slice(0, 8);
  const el = $('#pes-ocorr'); if (!el || !oc.length) return;
  el.innerHTML = UI.secao({ titulo:'Últimas ocorrências', corpoHtml:UI.lista(oc.map(o => UI.item({ href:`${pesHref(o.registro)}/ocorrencias`, iconeHtml:pesRetrato(pesMembro(o.registro) || { nome:o.nome }), titulo:`${o.tipo}, ${o.nome || 'registro ' + o.registro}`, detalhe:o.texto || '', fimHtml:esc(UI.dataCurta(o.data)) }))) });
}
/* o termo de sigilo do LABBIO (2.19.1): só para quem confere */
const PES_TERMO = { conferido:['aprovado', 'Conferido'], enviado:['andamento', 'A conferir'], devolvido:['recusado', 'Devolvido'], pendente:['espera', 'Pendente'] };
function pesTermo(m){
  const t = pes.termo?.[m.registro]; if (!t) return '';
  const [k, nome] = PES_TERMO[t.situacao] || PES_TERMO.pendente, e = UI.estado(k, nome, { fraco:true });
  return t.arquivo ? `<button type="button" class="pes-termo" aria-label="${esc(nome)}: abrir o termo de ${esc(m.nome)}" onclick="pesAbrirTermo(${esc(JSON.stringify(t.arquivo))})">${e}</button>` : e;
}
async function pesAbrirTermo(caminho){
  const w = window.open('', '_blank'), { data, error } = await sb.storage.from('termos').createSignedUrl(caminho, 120);
  if (error || !data?.signedUrl){ w?.close(); return toast('Não foi possível abrir o termo.', true); }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
}
const pesPlanilha = () => NRO.baixar('pessoas.csv', UI.csv(pes.colunas.filter(c => c.valor), NRO.tabela('pessoas').visiveis()));
async function pesNova(bt){
  if (typeof modalMembro !== 'function') try { await NRO.ocupado(bt, () => carregarModulo('gestao')); } catch(e){ return falha(e, 'Não foi possível carregar o formulário'); }
  modalMembro();
}

registrarBusca({ fonte:'pessoas-telas', rotulo:'Pessoas', buscar:t => filtrarSimples([
  ['Diretório', 'Equipe, busca e filtros', '#/pessoas'], ['Organograma', 'Gestores e equipes', '#/pessoas/organograma'], ['Grupos', 'Pessoas e recursos por grupo', '#/diretorio/grupos'],
  ['Presença', 'Check-in, status do dia e intervalos', '#/pessoas/presenca']].map(([titulo, sub, href]) => ({ titulo, sub, href })), t, 4) });
