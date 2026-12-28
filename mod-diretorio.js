/* ============================================================
   DIRETÓRIO ATIVO
   Pessoa entra em grupo, grupo recebe recurso, e o recurso é aplicado no
   Google e no GitHub. O desenho está em _3.0/DIRETORIO.md.

     #/diretorio                              Meus grupos              aqui
     #/diretorio/solicitar[/<prefixo>]        a inclusão, com etapas   aqui, com o formulário de mod-pedidos.js
     #/diretorio/recursos                     o que cada grupo recebe  aqui
     #/diretorio/grupos[/<prefixo>[/<parte>]] a árvore e o grupo       mod-diretorio-grupos.js
     #/diretorio/conexoes[/<id>]              Google e GitHub          mod-diretorio-conexoes.js

   Participar de um grupo é um acesso como os outros: tem origem, prazo,
   renovação e histórico. Quem pode o quê é decidido no banco. As peças da
   gente (pesRpc, pesFazer, pesForma, pesPessoa) vêm de mod-pessoas.js.
   ============================================================ */
/* não se chama "dir": num onclick ou oninput, dir é a propriedade HTML do próprio elemento */
const diret = { vez:0, busca:'', grupos:null, recursos:null, conexoes:null };
const DIR_PARTES = { solicitar:[['pedidos'], 'pageDirSolicitar', 'Solicitar inclusão'], recursos:[[], 'pageDirRecursos', 'Recursos'],
  grupos:[['diretorio-grupos'], 'pageDirGrupos', 'Grupos'], conexoes:[['diretorio-conexoes'], 'pageDirConexoes', 'Conexões'] };

async function pageDiretorio(sub, sub2, ...mais){
  const vez = ++diret.vez, parte = sub ? DIR_PARTES[sub] : [[], 'pageDirMeus', 'Meus grupos'];
  if (!parte){ history.replaceState(null, '', location.pathname + location.search + '#/diretorio'); return pageDiretorio(); }
  if (typeof pesRpc !== 'function' || typeof window[parte[1]] !== 'function' || (sub === 'solicitar' && typeof pedPassos !== 'function')){
    $('#main').innerHTML = UI.cab({ titulo:parte[2] }) + UI.esqueleto(5);
    try { await Promise.all(['pessoas', ...parte[0]].map(carregarModulo)); }
    catch(e){ if (dirAqui(vez)) $('#main').innerHTML = UI.cab({ titulo:'Tela indisponível' }) + UI.nota('erro', `<b>Não foi possível carregar esta tela.</b><p>${esc(e.message)}. Confira a conexão e recarregue a página.</p>`); return; }
    if (!dirAqui(vez)) return;
  }
  return window[parte[1]](sub2, ...mais);
}
/* a resposta de uma tela que já saiu da frente não desenha por cima da nova */
const dirAqui = vez => vez === diret.vez && /^#\/diretorio(\/|$|\?)/.test(location.hash);
/* reler depois de um ato: o que está na tela fica até a resposta chegar */
const dirDeNovo = () => { const r = route(); diret.calmo = true; const fim = pageDiretorio(r.sub, r.sub2, ...(r.mais || [])); diret.calmo = false; return fim; };
const dirEspera = html => { if (!diret.calmo) $('#main').innerHTML = html; };
function dirSemLeitura(r, oque){
  if (r.status === 'sem_permissao') return UI.nota('neutra', '<b>Acesso restrito ao Depto. de Pessoal e à administração.</b><div class="n-acoes"><a class="btn ghost" href="#/diretorio">Meus grupos</a></div>');
  if (r.status === 'erro') return UI.nota('erro', `<b>Não foi possível carregar ${esc(oque)}.</b><p>Confira a conexão e tente de novo.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="dirDeNovo()">Tentar de novo</button></div>`);
  return UI.nota('atencao', `<b>${esc(pesMotivo(r))}</b>`);
}

/* ---------- as marcas do espaço ---------- */
/* a marca do grupo é o prefixo dele, o mesmo que abre o código das atividades */
const dirMarca = g => `<span class="dir-marca"${g?.cor ? ` style="--cor:${esc(g.cor)}"` : ''} aria-hidden="true">${esc(String(g?.prefixo || '').slice(0, 4))}</span>`;
const dirHref = (g, parte) => '#/diretorio/grupos/' + encodeURIComponent(g.prefixo) + (parte ? '/' + parte : '');
const dirPedir = g => '#/diretorio/solicitar' + (g ? '/' + encodeURIComponent(g.prefixo) : '');
const dirPlural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const DIR_ENTRADA = { aberta:['Livre', 'Entrada imediata, sem aprovação.'], aprovacao:['Com aprovação', 'Aprovação do gestor da pessoa e do responsável pelo grupo.'], fechada:['Só por inclusão', 'Inclusão feita pelo responsável, sem solicitação.'] };
const dirEntrada = g => DIR_ENTRADA[g?.entrada] || DIR_ENTRADA.aprovacao;
const dirFaltam = v => { const d = UI.data(v); if (!d) return null; const z = x => new Date(x).setHours(0, 0, 0, 0); return Math.round((z(d) - z(Date.now())) / 864e5); };
const DIR_LOGO = 14;   /* a partir de quantos dias o vencimento pede atenção */
const dirPrazo = v => !v ? '<span class="pes-fraco">Sem prazo</span>' : `<span class="${dirFaltam(v) <= DIR_LOGO ? 'dir-logo' : ''}">até ${esc(UI.dataCurta(v))}</span>`;
const dirOrigem = a => a.via ? `Pelo subgrupo ${a.via.nome || a.via}` : { pedido:'Por solicitação', perfil:'Pelo cargo' }[a.origem] || 'Inclusão direta';
const DIR_PRAZOS = [30, 90, 180, 365, 730];
const dirPrazos = (max, extra) => [...new Set([...DIR_PRAZOS.filter(n => !max || n <= max), ...(extra && (!max || extra <= max) ? [extra] : [])])].sort((a, b) => a - b);
const dirDias = n => n === 730 ? '2 anos' : PEDIDO.dias(n);
const DIR_PROVEDOR = { google:['Google', 'pasta', 'Grupo do Google'], github:['GitHub', 'codigo', 'Time do GitHub'] };
/* o papel, como o Google e o GitHub chamam, em português */
const DIR_PAPEL = { membro:'Membro', member:'Membro', manager:'Gerente', gerente:'Gerente', owner:'Proprietário', maintainer:'Mantenedor', admin:'Administrador' };
const DIR_NO_PROVEDOR = { dentro:['aprovado', 'Aplicado'], falta:['espera', 'A aplicar'], tirado:['cancelado', 'Retirado'], alta:['andamento1', 'Nível maior no provedor'], erro:['vencido', 'Com erro'] };
const DIR_LIG = { nova:['espera', 'Aguarda a conferência'], em_dia:['aprovado', 'Em dia'], diferente:['andamento1', 'Com diferenças'], travada:['espera', 'Retirada bloqueada'], erro:['vencido', 'Com erro'] };
const dirLigEstado = l => { const [k, t] = DIR_LIG[l.estado] || DIR_LIG.nova; return UI.estado(k, t); };
const dirNoProvedor = (s, codigo) => { const [k, t] = s === 'alta' && codigo === 'fora_do_soma' ? ['aprovado', 'Já compartilhado'] : DIR_NO_PROVEDOR[s] || ['espera', 'Aguarda sincronização']; return UI.estado(k, t); };

/* ============================================================
   MEUS GRUPOS
   ============================================================ */
async function pageDirMeus(){
  const vez = diret.vez, cab = () => UI.cab({ titulo:'Meus grupos', acoes:[`<a class="btn solid" href="${dirPedir()}">${UI.ic('mais')}Solicitar inclusão</a>`] });
  dirEspera(cab() + UI.esqueleto(5));
  let [r, ped] = await Promise.all([pesRpc('diretorio_meu'), pesRpc('pedidos_meus', { p_estado:'andamento' }), pesPerfis()]);
  if (!dirAqui(vez)) return;
  if (r.status === 'falta') r = dirMeuDeAntes();
  if (!r.ok){ $('#main').innerHTML = cab() + dirSemLeitura(r, 'os grupos'); return; }
  diret.meus = r;
  const abertas = (ped.pedidos || []).filter(p => p.servico?.chave === 'grupo'), meus = [...r.grupos].sort((a, b) => dirNoFim(b) - dirNoFim(a));
  $('#main').innerHTML = cab()
    + (abertas.length ? UI.secao({ id:'dir-abertas', titulo:'Solicitações em andamento', corpoHtml:UI.lista(abertas.map(p => UI.item({ href:'#/pedidos/' + encodeURIComponent(p.protocolo), iconeHtml:UI.quadro('grupo', { tom:'nexo' }), titulo:p.titulo,
        detalhe:[p.para?.registro !== pesEu() && `Para ${p.para?.nome}`, `enviada ${UI.quando(p.criado_em)}`].filter(Boolean).join(', '), fimHtml:PEDIDO.estado(p), quebra:true }))) }) : '')
    + (r.respondo?.length ? UI.secao({ id:'dir-respondo', titulo:'Sob minha responsabilidade', corpoHtml:UI.lista(r.respondo.map(x => UI.item({ href:dirHref(x.grupo), iconeHtml:dirMarca(x.grupo), titulo:x.grupo.nome, detalhe:dirPlural(x.pessoas, 'pessoa', 'pessoas'),
        fimHtml:x.abertas ? UI.estado('espera', dirPlural(x.abertas, 'solicitação', 'solicitações')) : '' }))) }) : '')
    + UI.secao({ id:'dir-meus', titulo:'Participação', corpoHtml:meus.length ? UI.lista(meus.map(dirMeuLinha)) : UI.vazio({ titulo:'Nenhum grupo.', acaoHtml:`<a class="btn solid" href="${dirPedir()}">Solicitar inclusão</a>` }) });
}
/* perto do fim e ainda sem renovação: vem primeiro, com o botão à vista */
const dirNoFim = a => !!a.vence_em && !a.renovacao && !!a.posso?.renovar && dirFaltam(a.vence_em) <= DIR_LOGO;
function dirMeuLinha(a){
  const acoes = [a.posso?.renovar && !a.renovacao && { t:'Renovar', f:'dirRenovar' }, a.posso?.revogar && !a.via && { t:'Sair', f:'dirSair' }].filter(Boolean);
  return UI.item({ href:dirHref(a.grupo), iconeHtml:dirMarca(a.grupo), titulo:a.grupo.nome, detalhe:[dirOrigem(a), a.desde && `desde ${UI.dataCurta(a.desde)}`].filter(Boolean).join(', '), classe:'dir-meu', quebra:true,
    fimHtml:`${a.renovacao ? `<a class="pes-ln" href="#/pedidos/${esc(a.renovacao)}">Renovação em andamento</a>` : a.via ? '' : dirPrazo(a.vence_em)}${dirNoFim(a) ? `<button type="button" class="btn solid mini" onclick="dirRenovar('${esc(a.acesso_id)}')">Renovar</button>` : ''}${acoes.length ? `<button type="button" class="n-bic" aria-haspopup="menu" aria-label="Ações de ${esc(a.grupo.nome)}" onclick="dirMeuMais(this, '${esc(a.acesso_id)}')">${UI.ic('opcoes')}</button>` : ''}` });
}
const dirMeuEste = id => (diret.meus?.grupos || []).find(a => a.acesso_id === id);
function dirMeuMais(bt, id){
  const a = dirMeuEste(id);
  NRO.menu(bt, [a.posso?.renovar && !a.renovacao && { texto:'Renovar', icone:'recalcular', fazer:() => dirRenovar(id) }, a.posso?.revogar && !a.via && { texto:'Sair do grupo', icone:'sair', perigo:true, fazer:() => dirSair(a) }].filter(Boolean), { rotulo:`Ações de ${a.grupo.nome}` });
}
/* renovar abre uma solicitação: quem decide é quem decidiu a entrada */
function dirRenovar(id, a = dirMeuEste(id)){
  if (!a) return;
  pesForma({ titulo:`Renovar ${a.grupo.nome}`, botao:'Enviar solicitação', classe:'confirma',
    corpoHtml:`<fieldset class="fld ped-prazo"><legend class="n-rot">Prazo</legend>${UI.escolhas({ nome:'dir-dias', itens:dirPrazos(a.grupo.prazo_maximo_dias).map(n => [n, dirDias(n)]), valor:365 })}</fieldset>${UI.campo({ id:'dir-motivo', rotulo:'Justificativa', linhas:3, exemplo:'Projeto ou atividade em que o grupo é usado' })}`,
    enviar:async (f, bt) => {
      const motivo = f.querySelector('#dir-motivo').value.trim(); if (motivo.length < 5){ UI.erroNoCampo('dir-motivo', 'Informe o projeto ou a atividade.'); return false; }
      const r = await pesFazer(bt, 'acesso_renovar', { p:{ id:a.acesso_id, dias:+(f.querySelector('[name="dir-dias"]:checked')?.value || 365), motivo } }, { campos:{ motivo:'dir-motivo' } }); if (!r.ok) return false;
      toast(r.protocolo ? 'Solicitação enviada.' : 'Prazo renovado.', false, r.protocolo ? { rotulo:'Abrir', fazer:() => { location.hash = '#/pedidos/' + r.protocolo; } } : null); dirDeNovo();
    } });
}
async function dirSair(a, bt){
  const eu = pesMembro(pesEu()), antes = eu?.grupos || [], perfis = await pesPerfis();
  if (!await NRO.perguntar({ titulo:`Sair de ${a.grupo.nome}?`, textoHtml:pesEfeitoHtml(pesEfeito(antes, antes.filter(n => n !== a.grupo.nome), perfis), 'Os acessos continuam por outros grupos.'), botao:'Sair do grupo', perigo:true })) return;
  const r = await pesFazer(bt || null, 'acesso_revogar', { p:{ id:a.acesso_id } }, { certo:`Saída de ${a.grupo.nome} registrada.` }); if (!r.ok) return;
  await pesReler(); dirDeNovo();
}
/* sem a parte 9 no banco: os grupos da ficha, sem prazo nem origem */
function dirMeuDeAntes(){
  const eu = pesMembro(pesEu()); if (!eu) return { ok:false, status:'sem_ficha' };
  return { ok:true, respondo:(state.grupos || []).filter(g => (g.responsaveis || []).includes(eu.registro)).map(grupo => ({ grupo, pessoas:pesEquipe().filter(m => gruposEfetivos(m).has(grupo.nome)).length, abertas:0 })),
    grupos:pesGrupos(eu).map(x => ({ grupo:grupoPorNome(x.nome), via:x.direto ? null : { nome:x.via }, origem:'direto' })).filter(x => x.grupo) };
}

/* ============================================================
   SOLICITAR INCLUSÃO
   Primeiro o grupo; depois prazo, justificativa e as etapas ao lado. O
   formulário é o de Solicitações: um só jeito de solicitar qualquer coisa.
   ============================================================ */
async function dirLerGrupos(){
  const r = await sb.from('grupos').select('*').order('ordem').order('nome').then(x => x, e => ({ error:e }));
  if (!r.error) diret.grupos = (r.data || []).filter(g => g.ativo !== false);
  return diret.grupos || (state.grupos || []);
}
async function pageDirSolicitar(chave){
  const vez = diret.vez; if (!chave) return dirEscolher(vez);
  dirEspera(UI.cab({ voltar:['Solicitar inclusão', dirPedir()], titulo:'Solicitar inclusão' }) + UI.esqueleto(4));
  const refaz = pedParam('refaz'), pre = String(chave).replace(/^grupo-/i, '').toUpperCase();
  const [l, antes, dg] = await Promise.all([dirLerGrupos(), refaz ? PEDIDO.chamar('pedido_ver', { p_protocolo:refaz }) : null, pesRpc('diretorio_grupo', { p_grupo:pre })]); if (!dirAqui(vez)) return;
  const g = l.find(x => x.prefixo === pre), de = antes?.ok ? antes.data.pedido : null, voltar = ['Solicitar inclusão', dirPedir()];
  if (!g){ $('#main').innerHTML = UI.cab({ voltar, titulo:'Solicitar inclusão' }) + UI.vazio({ titulo:'Grupo não encontrado.', acaoHtml:`<a class="btn ghost" href="${dirPedir()}">Ver os grupos</a>` }); return; }
  const cab = UI.cab({ voltar, titulo:`Solicitar inclusão: ${g.nome}`, guia:g.descricao || '' }), eu = pesMembro(pesEu());
  if (!eu){ $('#main').innerHTML = cab + UI.nota('atencao', 'Conta sem vínculo com uma ficha. Fale com o Depto. de Pessoal.'); return; }
  if ((eu.grupos || []).includes(g.nome) && !de){ $('#main').innerHTML = cab + UI.vazio({ titulo:'Você já participa deste grupo.', acaoHtml:`<a class="btn ghost" href="${dirHref(g)}">Abrir o grupo</a>` }); return; }
  if (g.entrada === 'fechada'){
    const resp = (g.responsaveis || []).map(pesMembro).filter(Boolean);
    $('#main').innerHTML = cab + UI.secao({ titulo:'Só por inclusão', corpoHtml:`<p>${resp.length ? 'Fale com o responsável pelo grupo.' : 'Fale com o Depto. de Pessoal.'}</p>${resp.length ? `<div class="pes-varios">${resp.map(m => `<a class="pes-liga" href="${pesHref(m)}">${pesPessoa(m)}</a>`).join('')}</div>` : ''}` }); return;
  }
  const item = { id:g.item_id || 'grupo-' + g.prefixo.toLowerCase(), chave:'grupo-' + g.prefixo.toLowerCase(), nome:g.nome, tipo:'grupo', niveis:[], provisao:'grupo', prazo_padrao_dias:dg.grupo?.prazo_padrao_dias || 365, prazo_maximo_dias:dg.grupo?.prazo_maximo_dias || 730 };
  ped.novo = { s:{ chave:'grupo', nome:'Inclusão em grupo' }, refaz:de ? refaz : null, de, dados:{}, motivo:de?.motivo || '', nivel:null, dias:de?.dias || null, para:null, previa:null, raiz:item, item, filhos:[], tenho:null, aberto:dg.aberta || null, passos:['como', 'porque'], passo:'como' };
  $('#main').innerHTML = cab + pedRefeito(ped.novo) + `<div class="n-objeto"><div class="dec-col" id="ped-passos"></div><aside class="n-lateral" id="ped-lado" aria-label="Etapas da solicitação"></aside></div>`;
  pedNivelPadrao(); pedPassos(); pedPrevia();
}
async function dirEscolher(vez){
  const cab = UI.cab({ voltar:['Meus grupos', '#/diretorio'], titulo:'Solicitar inclusão' });
  dirEspera(cab + UI.esqueleto(6));
  const [l, meus] = await Promise.all([dirLerGrupos(), pesRpc('pedidos_meus', { p_estado:'andamento' })]); if (!dirAqui(vez)) return;
  diret.abertos = new Map((meus.pedidos || []).filter(p => p.servico?.chave === 'grupo' && p.para?.registro === pesEu()).map(p => [p.item?.nome, p.protocolo]));
  $('#main').innerHTML = cab + `<section class="n-superficie"><label class="sr" for="dir-q">Buscar grupo</label><input id="dir-q" type="search" placeholder="Nome, prefixo ou responsável" autocomplete="off" value="${esc(diret.busca)}" oninput="diret.busca=this.value;dirEscolherLista()"><div id="dir-l" aria-live="polite"></div></section>`;
  dirEscolherLista(); if (matchMedia('(min-width:761px)').matches) $('#dir-q').focus({ preventScroll:true });
}
function dirEscolherLista(){
  const q = norm(diret.busca), eu = pesMembro(pesEu()), meus = eu ? gruposEfetivos(eu) : new Set(), resp = g => (g.responsaveis || []).map(pesMembro).filter(Boolean);
  const l = diret.grupos.filter(g => !q || norm([g.nome, g.prefixo, g.descricao, ...resp(g).map(m => m.nome)].join(' ')).includes(q)), pode = g => !meus.has(g.nome) && g.entrada !== 'fechada' && !diret.abertos.has(g.nome);
  $('#dir-l').innerHTML = UI.lista([...l].sort((a, b) => pode(b) - pode(a)).map(g => { const p = diret.abertos.get(g.nome), r = resp(g);
    return UI.item({ href:p ? '#/pedidos/' + p : pode(g) ? dirPedir(g) : dirHref(g), iconeHtml:dirMarca(g), titulo:g.nome, detalhe:g.descricao || (r.length ? `Responsável: ${PEDIDO.nomes(r, 'e')}` : ''), quebra:true,
      fimHtml:p ? UI.estado('andamento1', 'Solicitação em andamento') : meus.has(g.nome) ? UI.estado('aprovado', 'Participa') : g.entrada === 'aberta' ? 'Entrada imediata' : g.entrada === 'fechada' ? 'Só por inclusão' : '' }); }), '<p class="pes-nada">Nenhum grupo com esta busca.</p>');
}

/* ============================================================
   RECURSOS
   Cada sistema, pasta e repositório, e os grupos que o recebem. A pasta e
   o repositório de um grupo conectado são dados uma vez, ao grupo.
   ============================================================ */
const DIR_TIPO = { sistema:'Sistema', repositorio:'Repositório', pasta:'Pasta', local:'Lugar', documento:'Documento', conta:'Conta' };
const dirNomeItem = i => i?.pai ? `${i.pai.nome}, ${i.nome}` : i?.nome || '';
async function pageDirRecursos(){
  const vez = diret.vez, cab = r => UI.cab({ titulo:'Recursos', info:'O recurso de um grupo vale para quem está nele e sai com quem sai. Recurso crítico não entra em grupo: exige solicitação.', acoes:[r?.cuida && `<button type="button" class="btn solid" onclick="dirRecurso()">${UI.ic('mais')}Incluir em grupo</button>`].filter(Boolean) });
  dirEspera(cab() + UI.esqueleto(6));
  const r = await pesRpc('diretorio_recursos'); if (!dirAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = cab() + dirSemLeitura(r, 'os recursos'); return; }
  diret.recursos = r;
  const grupos = [...new Map(r.recursos.flatMap(i => i.grupos.map(x => [x.grupo.nome, x.grupo.nome]))).values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  $('#main').innerHTML = cab(r) + UI.tabela({ id:'dir-recursos', rotulo:'Recursos dos grupos', linhas:r.recursos, chave:i => i.id, conta:['recurso', 'recursos'], ordem:['nome', 1],
    colunas:[{ chave:'nome', nome:'Recurso', valor:dirNomeItem, html:i => `<span class="n-pessoa">${pesQuadro(i)}<span><b>${esc(i.nome)}</b>${i.pai ? `<small>${esc(i.pai.nome)}</small>` : ''}</span></span>` },
      { chave:'tipo', nome:'Tipo', valor:i => DIR_TIPO[i.tipo] || i.tipo },
      { chave:'grupos', nome:'Grupos', ordena:false, valor:i => i.grupos.map(x => `${x.grupo.nome} (${x.nivel_nome || 'Acesso'})`), html:i => i.grupos.length ? `<span class="pes-gs">${i.grupos.map(x => `<span class="n-tag">${esc(x.grupo.nome)}${x.nivel_nome ? `, ${esc(x.nivel_nome.toLowerCase())}` : ''}</span>`).join('')}</span>` : '<span class="pes-fraco">Nenhum</span>' },
      { chave:'alvo', nome:'Aplicação', valor:i => i.grupos.some(x => x.pela_ligacao) ? 'Pela conexão' : i.provisao === 'grupo' ? 'Pelo grupo' : 'Pelo responsável' }],
    busca:{ exemplo:'Recurso ou grupo', texto:i => [dirNomeItem(i), ...i.grupos.map(x => x.grupo.nome)].join(' ') },
    filtros:[{ chave:'tipo', nome:'Tipo', opcoes:Object.entries(DIR_TIPO).filter(([k]) => r.recursos.some(i => i.tipo === k)), valor:i => i.tipo }, { chave:'grupo', nome:'Grupo', opcoes:[['-', 'Nenhum'], ...grupos.map(n => [n, n])], valor:i => i.grupos.length ? i.grupos.map(x => x.grupo.nome) : ['-'] }],
    abrir:i => dirRecursoFolha(i.id), csv:'recursos-dos-grupos.csv', vazio:{ titulo:'Nenhum recurso cadastrado.' } });
}
function dirRecursoFolha(id){
  const i = diret.recursos.recursos.find(x => x.id === id), mexe = diret.recursos.cuida || i.gere;
  diret.folha = NRO.folha({ titulo:i.nome, subtitulo:[DIR_TIPO[i.tipo], i.pai?.nome].filter(Boolean).join(' de '),
    corpoHtml:UI.secao({ titulo:'Grupos', solta:true, corpoHtml:UI.lista(i.grupos.map(x => UI.item({ href:dirHref(x.grupo, 'recursos'), iconeHtml:dirMarca(x.grupo), titulo:x.grupo.nome, detalhe:x.nivel_nome || 'Acesso', fimHtml:x.pela_ligacao ? dirNoProvedor(x.situacao) : '' })), '<p class="pes-nada">Nenhum grupo com este recurso.</p>') }),
    peHtml:`<a class="btn ghost" href="#/acessos/sistemas/${encodeURIComponent(i.chave || i.id)}">Abrir a ficha</a>${mexe && i.sensibilidade !== 'critico' ? `<button type="button" class="btn solid" onclick="diret.folha.close();dirRecurso({ item:'${esc(i.id)}' })">Incluir em grupo</button>` : ''}` });
  diret.folha.addEventListener('click', ev => { if (ev.target.closest('a[href^="#/"]')) diret.folha.close(); });
}
/* incluir, mudar o nível ou retirar: vale para todos os que estão no grupo */
async function dirRecurso({ grupo, item, nivel, dias, depois } = {}){
  const [s, l] = await Promise.all([pesRpc('sistemas_lista'), dirLerGrupos()]); if (!s.ok) return toast(pesMotivo(s), true);
  const sis = s.sistemas.filter(i => i.sensibilidade !== 'critico' && i.ativo !== false && i.tipo !== 'grupo' && !i.rota && (can() || i.gere)).sort((a, b) => dirNomeItem(a).localeCompare(dirNomeItem(b), 'pt-BR')), muda = !!(grupo && item), g = grupo && l.find(x => x.id === grupo), i0 = item && s.sistemas.find(x => x.id === item);
  const niveis = i => (i?.niveis || []).length > 1 ? UI.opcoes({ nome:'dr-nivel', rotulo:'Nível', valor:nivel || i.niveis[0].chave, itens:i.niveis.map(n => ({ valor:n.chave, nome:n.nome, detalhe:n.descricao || '' })) }) : '';
  const d = pesForma({ titulo:muda ? `${i0?.nome} em ${g?.nome}` : g ? `Incluir recurso em ${g.nome}` : i0 ? `Incluir ${i0.nome} em grupo` : 'Incluir recurso em grupo', botao:muda ? 'Salvar' : 'Incluir recurso', classe:'confirma',
    corpoHtml:`${g ? '' : UI.campo({ id:'dr-grupo', rotulo:'Grupo', opcoes:[['', 'Escolha'], ...l.map(x => [x.id, x.nome])] })}${i0 ? '' : UI.campo({ id:'dr-item', rotulo:'Recurso', info:'Recurso crítico exige solicitação.', opcoes:[['', 'Escolha'], ...sis.map(i => [i.id, dirNomeItem(i)])] })}<div id="dr-niveis">${niveis(i0)}</div><p class="n-ajuda" id="dr-vale" aria-live="polite"></p>`,
    enviar:async (f, bt) => {
      const gid = g?.id || +f.querySelector('#dr-grupo').value, iid = i0?.id || f.querySelector('#dr-item').value;
      if (!gid){ UI.erroNoCampo('dr-grupo', 'Escolha o grupo.'); return false; } if (!iid){ UI.erroNoCampo('dr-item', 'Escolha o recurso.'); return false; }
      const r = await pesFazer(bt, 'grupo_recurso_salvar', { p:{ grupo_id:gid, item_id:iid, nivel:f.querySelector('[name="dr-nivel"]:checked')?.value || null, dias:dias || null } }, { certo:muda ? 'Nível salvo.' : 'Recurso incluído no grupo.', campos:{ item_id:'dr-item', grupo_id:'dr-grupo' } }); if (!r.ok) return false;
      pes.perfis = null; (depois || dirDeNovo)();
    } });
  const vale = () => { const x = g || l.find(y => y.id === +d.querySelector('#dr-grupo')?.value), n = x ? pesEquipe().filter(m => gruposEfetivos(m).has(x.nome)).length : 0; d.querySelector('#dr-vale').textContent = x ? `Vale para ${dirPlural(n, 'pessoa', 'pessoas')} do grupo.` : ''; };
  d.querySelector('#dr-grupo')?.addEventListener('change', vale); vale();
  d.querySelector('#dr-item')?.addEventListener('change', ev => { d.querySelector('#dr-niveis').innerHTML = niveis(sis.find(i => i.id === ev.target.value)); });
}

registrarBusca({ fonte:'diretorio', rotulo:'Diretório Ativo', buscar:t => filtrarSimples([['Meus grupos', 'Participação e prazos', '#/diretorio'], ['Solicitar inclusão em grupo', 'Equipe, projeto ou departamento', '#/diretorio/solicitar'], ['Recursos dos grupos', 'Pastas, repositórios e sistemas', '#/diretorio/recursos'],
  ...(can() ? [['Conexões', 'Google e GitHub', '#/diretorio/conexoes']] : [])].map(([titulo, sub, href]) => ({ titulo, sub, href })), t, 4) });
