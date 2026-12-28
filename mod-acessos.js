/* ============================================================
   ACESSOS
   Quem tem o quê, por quê, até quando, quem deixou e como se tira.

     #/acessos                       o que eu tenho                    aqui
     #/acessos/sistemas[/<chave>]    o catálogo e a ficha              mod-acessos-sistemas.js
     #/acessos/sistemas/matriz       pessoas por sistemas              mod-acessos-matriz.js
     #/acessos/sistemas/novo         o formulário (e /<chave>/editar)  mod-acessos-editar.js
     #/acessos/contas · agentes      quem entra no portal              mod-acessos-contas.js
     #/acessos/revisoes · registro   a conferência e a trilha          mod-acessos-revisoes.js
     #/acessos/cofre                 as senhas da equipe               mod-cofre.js

   Quem pode o quê é decidido no banco: a tela só deixa de oferecer o que
   ele negaria. Toda chamada passa por acsRpc e todo ato, por acsFazer: um
   lugar só para dizer por que não deu e o que fazer.
   ============================================================ */
const acs = { vez:0, meus:null, sistemas:null, ver:null };
const ACS_PARTES = { sistemas:['acessos-sistemas', 'pageAcsSistemas'], contas:['acessos-contas', 'pageAcsContas'], agentes:['acessos-contas', 'pageAcsAgentes'],
  revisoes:['acessos-revisoes', 'pageAcsRevisoes'], registro:['acessos-revisoes', 'pageAcsRegistro'], cofre:['cofre', 'pageCofre'] };

async function pageAcessos(sub, sub2, ...mais){
  const vez = ++acs.vez;
  if (!sub) return pageAcsMeus();
  const parte = ACS_PARTES[sub];
  if (!parte){ history.replaceState(null, '', location.pathname + location.search + '#/acessos'); return pageAcsMeus(); }
  if (typeof window[parte[1]] !== 'function'){
    $('#main').innerHTML = UI.cab({ titulo:{ sistemas:'Sistemas', contas:'Contas', agentes:'Agentes de IA', revisoes:'Revisões', registro:'Registro', cofre:'Cofre de senhas' }[sub] }) + UI.esqueleto(5);
    try { await carregarModulo(parte[0]); }
    catch(e){ if (acsAqui(vez)) $('#main').innerHTML = UI.cab({ titulo:'Tela indisponível' }) + UI.nota('erro', `<b>Não foi possível carregar esta tela.</b><p>${esc(e.message)}. Confira a conexão e recarregue a página.</p>`); return; }
    if (!acsAqui(vez)) return;
  }
  return window[parte[1]](sub2, ...mais);
}
/* a resposta de uma tela que já saiu da frente não desenha por cima da nova */
const acsAqui = vez => vez === acs.vez && /^#\/(acessos|servicos\/cofre)(\/|$|\?)/.test(location.hash);
/* reler depois de um ato: o que está na tela fica até a resposta chegar */
const acsDeNovo = () => { const r = route(); acs.calmo = true; const fim = pageAcessos(r.sub, r.sub2, ...(r.mais || [])); acs.calmo = false; return fim; };
const acsEspera = html => { if (!acs.calmo) $('#main').innerHTML = html; };
const acsCuida = () => can();   /* admin e Depto. de Pessoal */

/* as seções só aparecem para quem cuida de algo; o menu já leva a quem administra */
const acsSecoes = (atual, gere) => !gere ? '' : UI.secoes([['catalogo', 'Catálogo', '#/acessos/sistemas'], ['matriz', 'Matriz de acessos', '#/acessos/sistemas/matriz'],
  ...(acsCuida() ? [] : [['revisoes', 'Revisões', '#/acessos/revisoes'], ['registro', 'Registro', '#/acessos/registro']])], atual, 'Sistemas');
/* dono de sistema que não administra: as abas só aparecem para quem cuida de algum */
async function acsGereAlgum(){
  if (!acs.sistemas?.size){ const s = await acsRpc('sistemas_lista'); if (s.ok) acs.sistemas = new Map(s.sistemas.map(x => [x.id, x])); }
  return [...(acs.sistemas?.values() || [])].some(s => s.gere);
}

/* ---------- falar com o banco ---------- */
async function acsRpc(nome, args){
  const r = await sb.rpc(nome, args).then(x => x, e => ({ error:e || {} }));
  if (r.error){ const falta = caixaFaltaFuncao(r.error); return { ok:false, status:falta ? 'falta' : 'erro', erro:r.error }; }
  return { ...(r.data || {}), ok:r.data?.status === 'ok', status:r.data?.status || 'erro' };
}
const ACS_MOTIVO = {
  sem_sessao:'Sessão encerrada. Entre de novo.', conta_bloqueada:'Conta bloqueada. Fale com o Depto. de Pessoal.', sem_ficha:'Conta sem vínculo com uma ficha. Fale com o Depto. de Pessoal.',
  sem_permissao:'Ato restrito ao responsável pelo sistema, ao Depto. de Pessoal e à administração.', so_no_portal:'Ato vedado a agentes de IA. Entre no portal com a sua conta.',
  precisa_aal2:'Este ato exige a segunda etapa de verificação.', nao_encontrado:'Registro não encontrado. Recarregue a página.', proprio_pedido:'Ninguém decide sobre o próprio acesso. Abra uma solicitação.',
  proprio:'Este ato não se aplica à própria conta.', ultimo_admin:'Esta é a única conta de administração. Defina outra antes.', usar_fluxo:'Sistema crítico exige solicitação, com duas confirmações.',
  ja_pedido:'Já existe uma solicitação aberta.', ja_tem:'A pessoa já tem este acesso.', ja_vinculada:'Já existe uma conta vinculada a esta ficha.', encerrado:'Registro já encerrado.',
  em_uso:'Há pessoas com acesso. Revogue os acessos antes.', ja_decidida:'Decisão já registrada por outra pessoa.', muitos:'Muitas tentativas seguidas. Aguarde alguns minutos.', cedo:'Prazo mínimo ainda não cumprido.',
  falta:'Indisponível até a atualização do banco.', invalido:'Confira os campos.', erro:'Não foi possível concluir. Tente de novo.' };
const acsMotivo = r => r?.motivo || ACS_MOTIVO[r?.status] || ACS_MOTIVO.erro;
/* um ato: trava o botão, chama, e diz o que aconteceu. Devolve a resposta.
   campos liga o nome do campo no banco ao id dele na tela */
async function acsFazer(bt, nome, p, { certo, campos = {}, calado } = {}){
  const r = await NRO.ocupado(bt, () => acsRpc(nome, 'p' in (p || {}) || p?.p_id !== undefined ? p : { p }));
  if (r.ok){ if (certo) toast(typeof certo === 'function' ? certo(r) : certo); if (state.caixaEm) caixaEmDia(); return r; }
  if (r.status === 'erro') console.error(nome, r.erro);
  if (r.status === 'invalido' && campos[r.campo]) UI.erroNoCampo(campos[r.campo], r.motivo || 'Confira este campo.');
  else if (r.status === 'precisa_aal2') toast(acsMotivo(r), true, { rotulo:'Verificar', fazer:() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); location.hash = '#/conta/seguranca'; } });
  else if (!calado) toast(acsMotivo(r), true, r.protocolo ? { rotulo:'Ver a solicitação', fazer:() => { location.hash = '#/pedidos/' + r.protocolo; } } : null);
  return r;
}
/* a tela que não pôde ler: diz por quê e o próximo passo */
function acsSemLeitura(r, oque = 'esta parte'){
  if (r.status === 'sem_permissao') return UI.nota('neutra', `<b>Acesso restrito à administração.</b><div class="n-acoes"><a class="btn ghost" href="#/acessos">Meus acessos</a></div>`);
  if (r.status === 'precisa_aal2') return UI.nota('atencao', `<b>Segunda etapa de verificação necessária.</b><div class="n-acoes"><a class="btn solid" href="#/conta/seguranca">Verificar</a></div>`);
  if (r.status === 'falta') return UI.nota('atencao', `<b>Indisponível até a atualização do banco.</b>`);
  if (r.status === 'erro') return UI.nota('erro', `<b>Não foi possível carregar ${esc(oque)}.</b><p>Confira a conexão e tente de novo.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="acsDeNovo()">Tentar de novo</button></div>`);
  return UI.nota('atencao', `<b>${esc(acsMotivo(r))}</b>`);
}

/* um ato do registro na linha do tempo: a frase já vem pronta do banco */
const acsEvento = e => ({ autor:e.autor, icone:'historico', quando:e.quando, textoHtml:`${e.autor ? `<b>${esc(e.autor.registro === state.perfil?.registro ? 'Você' : e.autor.nome)}</b>: ` : '<b>Portal</b>: '}${esc(e.texto)}` });

/* ---------- as palavras e as marcas do espaço ---------- */
const ACS_TIPO = { sistema:['Sistema', 'Sistemas', 'sistema', 'nexo'], repositorio:['Repositório', 'Repositórios', 'codigo', 'iris'], pasta:['Pasta', 'Pastas', 'pasta', 'glia'],
  local:['Lugar', 'Lugares', 'local', 'ritmo'], documento:['Documento', 'Documentos', 'documento', 'glia'], conta:['Conta', 'Contas', 'conta', 'nexo'] };
const ACS_SENS = { aberto:[1, 'Aberto', 'Liberação automática para a equipe.'], interno:[2, 'Interno', 'Aprovação do gestor.'],
  restrito:[3, 'Restrito', 'Aprovação do gestor e do responsável, que define o nível.'], critico:[4, 'Crítico', 'Aprovação de duas pessoas diferentes, com prazo curto.'] };
const ACS_PROVISAO = { manual:['Manual', 'O responsável libera e revoga, seguindo os passos.'], grupo:['Pelo grupo', 'A entrada no grupo libera o acesso, e a saída revoga.'], google:['Google', 'Liberação e revogação na conta do Google.'],
  github:['GitHub', 'Convite e revogação na conta do GitHub.'], link:['Por link', 'Endereço enviado após a aprovação.'] };
const acsTipo = i => ACS_TIPO[i?.tipo] || ACS_TIPO.sistema;
const acsQuadro = (i, classe) => UI.quadro(window.NRO_ICONES?.[i?.icone] ? i.icone : acsTipo(i)[2], { tom:acsTipo(i)[3], classe });
const acsNome = i => i?.pai ? `${i.pai.nome}, ${i.nome}` : i?.nome || '';
const acsHref = i => '#/acessos/sistemas/' + encodeURIComponent(i.chave || i.id);
const acsPedir = i => '#/pedidos/novo/acesso' + (i ? '/' + encodeURIComponent(i.chave || i.id) : '');
const acsSens = (s, op) => { const x = ACS_SENS[s] || ACS_SENS.interno; return UI.medida(x[0], 4, x[1], op); };
/* o nível na escala do próprio sistema: "Escrever" é 2 de 4 no GitHub */
const acsOrdem = (i, nivel) => (i?.niveis || []).findIndex(n => n.chave === nivel) + 1;
const acsNivel = (i, nivel, nome, op) => { const n = i?.niveis?.length || 0; return n > 1 ? UI.medida(acsOrdem(i, nivel), n, nome || nivel, op) : `<span>${esc(nome || 'Tem acesso')}</span>`; };
const acsDias = v => { const d = UI.data(v); if (!d) return null; const z = x => new Date(x).setHours(0, 0, 0, 0); return Math.round((z(d) - z(Date.now())) / 864e5); };
const ACS_LOGO = 14;   /* a partir de quantos dias o vencimento pede atenção */
const acsVenceLogo = a => a.situacao === 'ativo' && !!a.vence_em && acsDias(a.vence_em) <= ACS_LOGO;
const acsAte = (v, semPrazo = 'Sem prazo') => !v ? `<span class="acs-fraco">${esc(semPrazo)}</span>` : `<span class="${acsDias(v) <= ACS_LOGO ? 'acs-logo' : ''}" title="${esc(new Date(v).toLocaleDateString('pt-BR', { day:'numeric', month:'long', year:'numeric' }))}">${esc(UI.prazo(v))}</span>`;
const acsProtocolo = p => p ? `<a class="n-cod" href="#/pedidos/${esc(p)}">${esc(p)}</a>` : '';
const acsOrigem = a => a.grupo ? `Grupo ${esc(a.grupo.nome)}` : `${esc(a.origem_nome || 'Direto')}${a.pedido ? ' ' + acsProtocolo(a.pedido) : ''}`;
/* por extenso até nove; fem concorda com conta, pessoa, ficha */
const acsNumero = (n, um, varios, fem) => `${n < 10 ? [fem ? 'Nenhuma' : 'Nenhum', fem ? 'Uma' : 'Um', fem ? 'Duas' : 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove'][n] : n} ${n === 1 ? um : varios}`;
const acsAbrirFora = i => i?.url && linkSeguro(i.url) ? `<a class="n-bic" href="${esc(i.url)}" ${/^#/.test(i.url) ? '' : 'target="_blank" rel="noopener"'} aria-label="Abrir ${esc(i.nome)}" data-dica="Abrir ${esc(i.nome)}">${UI.ic('abrir-fora')}</a>` : '';
const acsPessoas = () => (state.membros || []).filter(m => !['Desligado', 'Egresso', 'Sob demanda'].includes(m.status)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
const acsOpcoesPessoa = (vazio = 'Escolha') => [['', vazio], ...acsPessoas().map(m => [m.registro, m.cargo ? `${m.nome}, ${m.cargo}` : m.nome])];
const ACS_DURACAO = [[30, '30 dias'], [90, '3 meses'], [180, '6 meses'], [365, '1 ano']];
const acsDuracoes = (max, extra) => { const l = ACS_DURACAO.filter(([d]) => !max || d <= max); if (max && !l.some(([d]) => d === max)) l.push([max, `${max} dias`]); if (extra && !l.some(([d]) => d === extra)) l.push([extra, `${extra} dias`]); return l.sort((a, b) => a[0] - b[0]); };

/* ============================================================
   MEUS ACESSOS
   ============================================================ */
async function pageAcsMeus(){
  const vez = acs.vez, cab = guia => UI.cab({ titulo:'Meus acessos', guia, acoes:[`<a class="btn solid" href="${acsPedir()}">${UI.ic('mais')}Solicitar acesso</a>`] });
  acsEspera(cab() + UI.esqueleto(5));
  const [r, peds, sis, ags] = await Promise.all([acsRpc('acessos_meus'), acsRpc('pedidos_meus', { p_estado:'andamento' }), acsRpc('sistemas_lista'), acsRpc('agentes_lista')]);
  if (!acsAqui(vez)) return;
  let dados = r, nota = '';
  if (r.status === 'falta'){ dados = await acsMeusDeAntes(); if (!acsAqui(vez)) return; nota = UI.nota('atencao', 'Níveis, prazos e grupos indisponíveis até a atualização do banco.'); }
  if (!dados.ok){ $('#main').innerHTML = cab() + acsSemLeitura(dados, 'os acessos'); return; }
  acs.sistemas = sis.ok ? new Map(sis.sistemas.map(s => [s.id, s])) : new Map();
  const deTudo = i => ({ ...(acs.sistemas.get(i?.id) || {}), ...i }), vivos = (dados.acessos || []).map(a => ({ ...a, item:deTudo(a.item) }));
  const usa = vivos.filter(a => ['ativo', 'suspenso'].includes(a.situacao)), andando = vivos.filter(a => ['preparando', 'retirando'].includes(a.situacao));
  const grupo = (dados.pelo_grupo || []).map(g => ({ ...g, id:'g-' + g.item.id, item:deTudo(g.item), situacao:'grupo' })).filter(g => !usa.some(a => a.item.id === g.item.id));
  acs.meus = [...usa, ...grupo];
  const pedidos = peds.ok ? (peds.pedidos || []).filter(p => !p.item || !andando.some(a => a.pedido === p.protocolo)) : [];
  $('#main').innerHTML = cab(acsMeusResumo(acs.meus, andando)) + nota + `<div class="n-objeto"><div>${acsMeusTabela()}${acsMeusEncerrados(dados.encerrados || [], deTudo)}</div>
    <aside class="n-lateral">${acsMeusAndando(pedidos, andando)}${acsMeusAoLado(ags.ok ? ags.agentes : [])}</aside></div>`;
}
/* antes da 3.0.0, o que se sabia era só "tem" ou "não tem" */
async function acsMeusDeAntes(){
  const eu = state.perfil?.registro, r = await sb.from('acessos_concedidos').select('*').eq('registro', eu).then(x => x, e => ({ error:e }));
  if (r.error) return { ok:false, status:'erro', erro:r.error };
  const itens = state.itensAcesso || [];
  return { ok:true, status:'ok', pelo_grupo:[], encerrados:[], acessos:(r.data || []).filter(a => a.ativo !== false).map(a => { const i = itens.find(x => x.id === a.item_id); return i && { id:a.id, item:{ ...i, niveis:[] }, nivel:null, nivel_nome:'Tem acesso', situacao:'ativo', origem_nome:'Registro anterior', desde:a.concedido_em, vence_em:null, url:i.url, posso:{} }; }).filter(Boolean) };
}
function acsMeusResumo(l, andando){
  if (!l.length) return andando.length ? `${andando.length} em andamento.` : '';
  const logo = l.filter(acsVenceLogo).length;
  return `${l.length} ${l.length === 1 ? 'acesso' : 'acessos'}${logo ? `, ${logo} ${logo === 1 ? 'vence' : 'vencem'} em até duas semanas` : ''}.`;
}
const ACS_FAIXA = a => acsVenceLogo(a) ? [0, 'Vencem em até duas semanas'] : a.situacao === 'grupo' ? [3, 'Pelos grupos'] : a.vence_em ? [1, 'Com prazo'] : [2, 'Sem prazo'];
function acsMeusTabela(){
  const l = acs.meus.slice().sort((a, b) => ACS_FAIXA(a)[0] - ACS_FAIXA(b)[0] || String(a.vence_em || '9').localeCompare(String(b.vence_em || '9')) || acsNome(a.item).localeCompare(acsNome(b.item), 'pt'));
  const faixas = new Set(l.map(a => ACS_FAIXA(a)[0])).size > 1;
  return UI.tabela({ id:'acs-meus', rotulo:'Meus acessos', linhas:l, chave:a => a.id, conta:l.length > 8 ? ['acesso', 'acessos'] : null, lembrar:false,
    nomeDe:a => acsNome(a.item), href:a => acsHref(a.item), grupo:faixas ? a => ACS_FAIXA(a)[1] : null,
    busca:l.length > 8 ? { exemplo:'Buscar acesso', texto:a => [acsNome(a.item), a.item.descricao, a.nivel_nome, ...(a.item.apelidos || [])].join(' ') } : null,
    colunas:[
      { chave:'item', nome:'Sistema', ordena:false, largura:'42%', html:a => `<span class="acs-onde">${acsQuadro(a.item)}<span><b>${esc(acsNome(a.item))}</b>${a.item.descricao ? `<small>${esc(a.item.descricao)}</small>` : ''}</span></span>` },
      { chave:'nivel', nome:'Nível', ordena:false, html:a => a.situacao === 'suspenso' ? UI.estado('espera', 'Suspenso') : acsNivel(a.item, a.nivel, a.nivel_nome) },
      { chave:'origem', nome:'Origem', ordena:false, html:a => `<span class="acs-fraco">${acsOrigem(a)}</span>` },
      { chave:'ate', nome:'Prazo', ordena:false, html:a => a.renovacao ? `<a class="acs-liga" href="#/pedidos/${esc(a.renovacao)}">Renovação solicitada</a>` : `<span class="acs-ate">${acsAte(a.vence_em, a.situacao === 'grupo' ? 'Com o grupo' : 'Sem prazo')}${acsVenceLogo(a) && a.posso?.renovar ? `<button type="button" class="btn ghost mini" onclick="acsRenovar('${esc(a.id)}')">Renovar</button>` : ''}</span>` },
      { chave:'abrir', nome:'', ordena:false, cel:'fim', html:a => acsAbrirFora({ ...a.item, url:a.url || a.item.url || a.item.rota }) }],
    acoes:a => [
      a.url && linkSeguro(a.url) && { texto:'Abrir', icone:'abrir-fora', href:a.url, fora:!/^#/.test(a.url) }, { texto:'Ver a ficha', icone:'sistema', href:acsHref(a.item) },
      a.posso?.renovar && { texto:'Renovar', icone:'atualizar', fazer:() => acsRenovar(a.id) }, a.item.niveis?.length > 1 && { texto:'Solicitar outro nível', icone:'editar', href:acsPedir(a.item) },
      a.situacao === 'grupo' && a.grupo?.id && { texto:'Ver o grupo', icone:'grupo', href:'#/diretorio/grupos/' + a.grupo.id },
      a.posso?.revogar && '-', a.posso?.revogar && { texto:'Devolver', icone:'sair', fazer:() => acsDevolver(a.id) }],
    vazio:{ titulo:'Nenhum acesso.', acaoHtml:`<a class="btn ghost" href="${acsPedir()}">Solicitar acesso</a><a class="btn" href="#/acessos/sistemas">Ver sistemas</a>` } });
}
/* em andamento: o que foi pedido, o que foi aprovado e alguém ainda precisa
   liberar, e o que está saindo. "Pronto" só quando está pronto. */
function acsMeusAndando(pedidos, andando){
  const l = [
    ...andando.map(a => UI.item({ href:a.situacao === 'preparando' && a.pedido ? '#/pedidos/' + a.pedido : acsHref(a.item), iconeHtml:acsQuadro(a.item), titulo:acsNome(a.item), quebra:true,
      detalhe:a.situacao === 'preparando' ? 'Aguarda liberação.' : `Aguarda revogação.${a.motivo_fim ? ' ' + a.motivo_fim : ''}` })),
    ...pedidos.map(p => UI.item({ href:p.href || '#/pedidos/' + p.protocolo, iconeHtml:UI.quadro('pedido'), titulo:p.titulo, detalhe:acsPedidoFrase(p) }))];
  return UI.secao({ titulo:'Em andamento', acaoHtml:l.length ? '<a href="#/pedidos/meus">Ver solicitações</a>' : '', corpoHtml:UI.lista(l, '<p class="acs-fraco">Nenhuma solicitação em andamento.</p>') });
}
/* as mesmas palavras que a tela do pedido usa */
const acsPedidoFrase = p => PEDIDO.agora(p).titulo;
function acsMeusEncerrados(l, deTudo){
  if (!l.length) return '';
  return `<details class="n-superficie acs-dobra"><summary><h2>Encerrados</h2><span class="n-n">${l.length}</span>${UI.ic('baixo', 'p')}</summary>${UI.lista(l.map(a => { const i = deTudo(a.item); return UI.item({ iconeHtml:acsQuadro(i), titulo:acsNome(i), quebra:true,
    detalhe:`${a.nivel_nome || 'Acesso'}. ${a.situacao === 'vencido' ? 'Prazo encerrado' : a.motivo_fim || 'Revogado'}${a.vence_em && a.situacao === 'vencido' ? ` em ${UI.dataCurta(a.vence_em)}` : ''}.`, fimHtml:`<a class="btn ghost mini" href="${acsPedir(i)}">Solicitar de novo</a>` }); }))}</details>`;
}
const acsMeusAoLado = ags => UI.secao({ titulo:'Relacionados', corpoHtml:UI.lista([
  UI.item({ href:'#/acessos/cofre', iconeHtml:UI.quadro('cofre'), titulo:'Cofre de senhas' }),
  UI.item({ href:'#/acessos/agentes', iconeHtml:UI.quadro('agente'), titulo:'Agentes de IA', detalhe:!ags.length ? 'Nenhum em seu nome' : ags.filter(a => a.dono?.registro === state.perfil?.registro).length ? acsNumero(ags.filter(a => a.dono?.registro === state.perfil?.registro).length, 'em seu nome', 'em seu nome') : 'Os da equipe' }),
  UI.item({ href:'#/conta/seguranca', iconeHtml:UI.quadro('escudo'), titulo:'Segurança da conta', detalhe:'Sessões, senha e segunda etapa' })]) });

/* ---------- renovar e devolver ---------- */
/* o titular pede; quem cuida estica na hora. É a mesma janela. */
const acsAchar = id => [...(acs.meus || []), ...(acs.ver?.pessoas || []), ...(acs.ver?.retirando || []), acs.ver?.tenho].find(a => a?.id === id);
function acsRenovar(id, depois = acsDeNovo){
  const a = acsAchar(id); if (!a) return;
  const meu = !a.pessoa || a.pessoa.registro === state.perfil?.registro, i = a.item, s = acs.sistemas?.get(i.id) || (acs.ver?.item.id === i.id ? acs.ver.item : i), max = s.prazo_maximo_dias || null, padrao = Math.min(s.prazo_padrao_dias || 90, max || 9999);
  const d = NRO.janela(`<h3>${meu ? 'Renovar' : `Renovar o acesso de ${esc(primeiroNome(a.pessoa.nome))}`}</h3>
    <p>${esc(acsNome(i))}, nível ${esc(a.nivel_nome)}. ${a.vence_em ? esc(maiuscula(UI.prazo(a.vence_em))) + '.' : ''}</p>
    <form class="acs-form" onsubmit="return false">
      <div class="fld"><span class="n-rot" id="acs-dur-r">Prazo</span>${UI.escolhas({ nome:'acs-dur', itens:acsDuracoes(max, padrao), valor:padrao })}</div>
      ${UI.campo({ id:'acs-mot', rotulo:meu ? 'Finalidade' : 'Motivo', linhas:2 })}
      <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn solid" id="acs-ok">${meu ? 'Solicitar renovação' : 'Renovar'}</button></div></form>`, { tamanho:'pequena' });
  d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const motivo = d.querySelector('#acs-mot').value.trim(); if (motivo.length < 3) return UI.erroNoCampo('acs-mot', meu ? 'Informe a finalidade.' : 'Informe o motivo.');
    const r = await acsFazer(d.querySelector('#acs-ok'), 'acesso_renovar', { id:a.id, dias:+d.querySelector('[name=acs-dur]:checked').value, motivo }, { campos:{ motivo:'acs-mot' } });
    if (!r.ok) return; d.close(); toast(r.protocolo ? 'Renovação solicitada.' : `Acesso renovado, ${UI.prazo(r.vence_em)}.`, false, r.protocolo ? { rotulo:'Acompanhar', fazer:() => { location.hash = '#/pedidos/' + r.protocolo; } } : null); depois(); };
}
/* Devolver: a pessoa abre mão do que não usa. Reduzir o próprio acesso não
   espera ninguém; o que é manual ainda precisa que alguém tire de verdade. */
async function acsDevolver(id){
  const a = acsAchar(id); if (!a) return;
  const r = await NRO.perguntar({ titulo:`Devolver ${acsNome(a.item)}?`, texto:'Um novo acesso exige outra solicitação.', botao:'Devolver', campoTexto:'Motivo' }); if (!r) return;
  const x = await acsFazer(null, 'acesso_revogar', { id, motivo:r.texto || null }, { certo:y => y.situacao === 'retirando' ? 'Acesso devolvido. Aguarda a confirmação do responsável.' : 'Acesso devolvido.' }); if (x.ok) acsDeNovo();
}

registrarBusca({ fonte:'acessos', rotulo:'Meus acessos', buscar:t => (acs.meus || []).filter(a => norm(acsNome(a.item) + ' ' + (a.item.apelidos || []).join(' ')).includes(norm(t))).slice(0, 5).map(a => ({ ic:'acessos', titulo:acsNome(a.item), sub:a.nivel_nome || '', href:acsHref(a.item) })) });
