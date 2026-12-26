/* ============================================================
   ACESSOS · SISTEMAS
   O catálogo de tudo em que a equipe entra (sistemas, repositórios, pastas,
   contas e lugares) e a ficha de cada um. A ficha responde uma pergunta:
   quem entra aqui, por quê e quem deixou.

   Usa de mod-acessos.js: acs, acsRpc, acsFazer e as palavras do espaço.
   A matriz e o formulário descem quando alguém abre.
   ============================================================ */
async function pageAcsSistemas(chave, extra){
  const parte = chave === 'matriz' ? ['acessos-matriz', 'pageAcsMatriz'] : chave === 'novo' || extra === 'editar' ? ['acessos-editar', 'pageAcsEditar'] : null;
  if (!parte) return chave ? pageAcsSistema(chave) : pageAcsCatalogo();
  const vez = acs.vez;
  if (typeof window[parte[1]] !== 'function'){ $('#main').innerHTML = UI.cab({ titulo:chave === 'matriz' ? 'Quem tem o quê' : 'Sistema' }) + UI.esqueleto(5); await carregarModulo(parte[0]); if (!acsAqui(vez)) return; }
  return window[parte[1]](chave === 'novo' ? null : chave);
}
/* as seções só aparecem para quem cuida de algo; o menu já leva a quem administra */
const acsSecoes = (atual, gere) => !gere ? '' : UI.secoes([['catalogo', 'Catálogo', '#/acessos/sistemas'], ['matriz', 'Quem tem o quê', '#/acessos/sistemas/matriz'],
  ...(acsCuida() ? [] : [['revisoes', 'Revisões', '#/acessos/revisoes'], ['registro', 'Registro', '#/acessos/registro']])], atual, 'Sistemas');

/* ============================================================
   O CATÁLOGO
   ============================================================ */
async function pageAcsCatalogo(){
  const vez = acs.vez, cuida = acsCuida(), cab = guia => UI.cab({ titulo:'Sistemas', guia, acoes:[...(cuida ? [`<a class="btn ghost" href="#/acessos/sistemas/novo">${UI.ic('mais')}Novo sistema</a>`] : []), `<a class="btn solid" href="${acsPedir()}">Pedir um acesso</a>`] });
  $('#main').innerHTML = cab('Lendo o catálogo.') + UI.esqueleto(6);
  let r = await acsRpc('sistemas_lista'), nota = ''; if (!acsAqui(vez)) return;
  if (r.status === 'falta'){ nota = UI.nota('atencao', 'Donos, níveis e prazos aparecem quando o banco receber a versão 3.0. Por ora, esta é a lista de antes.');
    r = { ok:true, sistemas:(state.itensAcesso || []).map(i => ({ ...i, tipo:ACS_TIPO[i.tipo] ? i.tipo : ACS_TIPO[i.categoria] ? i.categoria : 'sistema', niveis:[], ativo:i.ativo !== false })) }; }
  if (!r.ok){ $('#main').innerHTML = cab() + acsSemLeitura(r, 'o catálogo'); return; }
  const l = r.sistemas.filter(s => s.ativo !== false || s.gere), gere = l.some(s => s.gere), semDono = l.filter(s => s.sem_dono && s.ativo !== false), esperam = l.reduce((n, s) => n + (s.pedidos_abertos || 0), 0);
  acs.sistemas = new Map(l.map(s => [s.id, s]));
  const guia = [`${acsNumero(l.filter(s => s.ativo !== false).length, 'lugar em que a equipe entra', 'lugares em que a equipe entra')}.`,
    gere && semDono.length ? `${semDono.length === 1 ? `${semDono[0].nome} está sem dono` : `${semDono.length} estão sem dono`}.` : '', gere && esperam ? `${acsNumero(esperam, 'pedido espera', 'pedidos esperam')} decisão.` : '', !gere ? 'Abra um para ver o que cada nível permite.' : ''].filter(Boolean).join(' ');
  $('#main').innerHTML = cab(guia) + nota + acsSecoes('catalogo', gere) + acsCatalogoTabela(l, gere);
}
const acsTenho = s => !s.tenho ? '' : s.tenho.situacao === 'preparando' ? UI.estado('andamento3', 'Em preparo') : s.tenho.situacao === 'retirando' ? UI.estado('andamento1', 'Saindo') : acsNivel(s, s.tenho.nivel, s.tenho.nivel_nome);
const acsVoce = s => acsTenho(s) || (s.ativo === false ? '' : s.pedido_aberto ? `<a class="acs-liga" href="#/pedidos/${esc(s.pedido_aberto)}">Pedido em curso</a>` : `<a class="btn ghost mini" href="${esc(s.rota || acsPedir(s))}">Pedir</a>`);
function acsCatalogoTabela(l, gere){
  const chaves = new Set(l.map(s => s.chave || s.id)), meu = state.perfil?.registro;
  return UI.tabela({ id:'acs-sis', rotulo:'Sistemas', linhas:l, chave:s => s.chave || s.id, pai:s => s.pai && chaves.has(s.pai.chave) ? s.pai.chave : null, conta:['lugar', 'lugares'], ordem:['nome', 1], porVez:80,
    nomeDe:s => s.nome, href:acsHref, apagada:s => s.ativo === false,
    busca:{ exemplo:'Buscar sistema, pasta ou sala', texto:s => [s.nome, s.descricao, s.pai?.nome, s.dono?.nome, ...(s.apelidos || [])].join(' ') },
    filtros:[
      { chave:'tipo', nome:'Tipo', opcoes:Object.entries(ACS_TIPO).filter(([k]) => l.some(s => s.tipo === k)).map(([k, v]) => [k, v[1]]), valor:s => s.tipo },
      { chave:'sens', nome:'Cuidado', opcoes:Object.entries(ACS_SENS).map(([k, v]) => [k, v[1]]), valor:s => s.sensibilidade },
      { chave:'ver', nome:'Mostrar', opcoes:[['tenho', 'O que eu tenho'], ...(gere ? [['cuido', 'O que eu cuido'], ['semdono', 'Sem dono'], ['espera', 'Com pedido esperando'], ...(l.some(s => s.ativo === false) ? [['fora', 'Fora de uso']] : [])] : [])],
        passa:(s, v) => v === 'tenho' ? !!s.tenho : v === 'cuido' ? s.dono?.registro === meu || (s.gere && !acsCuida()) : v === 'semdono' ? s.sem_dono : v === 'espera' ? s.pedidos_abertos > 0 : s.ativo === false }],
    colunas:[
      { chave:'nome', nome:'Nome', largura:'34%', valor:s => s.nome, html:s => `<span class="acs-onde">${acsQuadro(s)}<span><b>${esc(s.nome)}</b>${s.descricao ? `<small>${esc(s.descricao)}</small>` : ''}</span></span>` },
      { chave:'dono', nome:'Quem cuida', valor:s => s.dono?.nome || '', html:s => s.ativo === false ? UI.estado('cancelado', 'Fora de uso') : s.sem_dono ? UI.estado('vencido', 'Sem dono') : s.dono ? `<span class="acs-gente">${UI.retrato(s.dono, 'p')}${esc(s.dono.nome)}</span>` : esc(s.dono_grupo?.nome || '') },
      { chave:'sens', nome:'Cuidado', valor:s => ACS_SENS[s.sensibilidade]?.[0] || 0, html:s => s.sensibilidade ? acsSens(s.sensibilidade) : '' },
      ...(gere ? [{ chave:'pessoas', nome:'Entram', num:true, cel:'nao', valor:s => s.pessoas, html:s => s.pessoas == null ? '' : String(s.pessoas) },
        { chave:'espera', nome:'Esperam', num:true, cel:'nao', valor:s => s.pedidos_abertos || null, html:s => s.pedidos_abertos ? `<span class="n-n cheio">${s.pedidos_abertos}</span>` : '' }] : []),
      { chave:'voce', nome:'Você', ordena:false, valor:s => s.tenho?.nivel_nome || '', html:acsVoce }],
    acoes:s => [{ texto:'Ver a ficha', icone:'sistema', href:acsHref(s) }, s.url && linkSeguro(s.url) && { texto:'Abrir', icone:'abrir-fora', href:s.url, fora:true }, s.gere && s.ativo !== false && !s.rota && { texto:'Dar acesso a alguém', icone:'pessoa-mais', fazer:() => acsDarAcesso(s.chave) },
      s.gere && { texto:'Editar', icone:'editar', href:acsHref(s) + '/editar' }] });
}

/* ============================================================
   A FICHA
   ============================================================ */
async function pageAcsSistema(chave){
  const vez = acs.vez, sabido = [...(acs.sistemas?.values() || [])].find(s => s.chave === chave);
  $('#main').innerHTML = UI.cab({ trilha:[['Sistemas', '#/acessos/sistemas'], [sabido?.nome || 'Ficha']], titulo:sabido?.nome || 'Sistema', guia:sabido?.descricao }) + UI.esqueleto(6);
  const r = await acsRpc('sistema_ver', { p_chave:chave }); if (!acsAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = UI.cab({ voltar:['Sistemas', '#/acessos/sistemas'], titulo:sabido?.nome || 'Sistema' }) + (r.status === 'nao_encontrado' ? UI.vazio({ titulo:'Este sistema não está no catálogo', texto:'O endereço mudou ou ele foi retirado.', acaoHtml:'<a class="btn ghost" href="#/acessos/sistemas">Ver o catálogo</a>' }) : acsSemLeitura(r, 'esta ficha')); return; }
  acs.ver = r;
  const i = r.item, pede = i.ativo !== false && !i.rota;
  acsFichaDesenha();
  if (pede){ const p = await acsRpc('pedido_previa', { p:{ servico:'acesso', item_id:i.id } }); if (acsAqui(vez) && acs.ver === r){ const el = $('#acs-caminho'); if (el) el.innerHTML = acsCaminho(p, i); } }
}
function acsFichaDesenha(){
  const r = acs.ver, i = r.item, fora = i.ativo === false, abre = i.url && linkSeguro(i.url) ? i.url : null, pode = r.tenho?.situacao === 'ativo';
  const pedir = fora || r.pedido_aberto ? '' : `<a class="btn ${r.gere || pode ? 'ghost' : 'solid'}" href="${esc(i.rota || acsPedir(i))}">${pode ? 'Pedir outro nível' : 'Pedir acesso'}</a>`;
  const acoes = [
    abre ? `<a class="btn ${pode && !r.gere ? 'solid' : 'ghost'}" href="${esc(abre)}" target="_blank" rel="noopener">${UI.ic('abrir-fora')}Abrir</a>` : '',
    r.gere ? `<a class="btn ghost" href="${acsHref(i)}/editar">Editar</a>` : (pode && !(i.niveis?.length > 1) ? '' : pedir),
    r.gere && !fora && !i.rota ? `<button type="button" class="btn solid" onclick="acsDarAcesso('${esc(i.chave)}')">Dar acesso</button>` : '',
    r.gere ? `<button type="button" class="n-bic" aria-label="Mais ações" onclick="acsFichaMenu(this)">${UI.ic('opcoes')}</button>` : ''].filter(Boolean);
  $('#main').innerHTML = UI.cab({ trilha:[['Sistemas', '#/acessos/sistemas'], ...(i.pai ? [[i.pai.nome, '#/acessos/sistemas/' + i.pai.chave]] : []), [i.nome]], titulo:i.nome, guia:i.descricao, acoes,
      meta:[`<span class="n-tag">${esc(acsTipo(i)[0])}</span>`, `<span title="${esc(ACS_SENS[i.sensibilidade]?.[2] || '')}">${acsSens(i.sensibilidade)}</span>`, fora ? UI.estado('cancelado', 'Fora de uso') : '', !i.dono ? UI.estado('vencido', 'Sem dono') : ''].filter(Boolean) })
    + `<div class="n-objeto"><div>${acsFichaVoce(r)}${r.gere ? acsFichaFazer(r) + acsFichaPedidos(r) + acsFichaQuem(r) : ''}${acsFichaNiveis(r)}${acsFichaDentro(r)}${r.gere ? acsFichaHistorico(r) : ''}</div>
      <aside class="n-lateral">${acsFichaDados(r)}${fora || i.rota ? '' : UI.secao({ titulo:'Por onde passa um pedido', corpoHtml:`<div id="acs-caminho">${UI.esqueleto(2)}</div>` })}${acsFichaLibera(r)}</aside></div>`;
}
function acsFichaMenu(bt){
  const r = acs.ver, i = r.item;
  NRO.menu(bt, [!r.tenho && !r.pedido_aberto && !i.rota && i.ativo !== false && { texto:'Pedir para mim', icone:'pedido', href:acsPedir(i) }, { texto:'Ver no registro', icone:'historico', href:'#/acessos/registro?item=' + encodeURIComponent(i.chave) },
    { texto:'Copiar o endereço da ficha', icone:'link', fazer:() => copiar(location.href) }, ...(acsCuida() ? ['-', i.ativo === false ? { texto:'Voltar a usar', icone:'desfazer', fazer:() => acsUso(true) } : { texto:'Tirar de uso', icone:'arquivar', perigo:true, fazer:() => acsUso(false) }] : [])].filter(Boolean));
}
async function acsUso(ativo){
  const i = acs.ver.item;
  if (!ativo && !await NRO.perguntar({ titulo:`Tirar ${i.nome} de uso?`, texto:'Ele some do catálogo de quem pede e ninguém entra de novo por aqui. O registro continua.', botao:'Tirar de uso', perigo:true })) return;
  const r = await acsFazer(null, 'sistema_salvar', { id:i.id, ativo }, { certo:ativo ? 'De volta ao catálogo.' : 'Fora de uso.' }); if (r.ok) acsDeNovo();
}
/* você e este sistema */
function acsFichaVoce(r){
  const a = r.tenho, i = r.item;
  if (!a && !r.pedido_aberto) return '';
  if (!a) return UI.secao({ titulo:'O seu pedido', corpoHtml:UI.lista([UI.item({ href:'#/pedidos/' + r.pedido_aberto, iconeHtml:UI.quadro('pedido'), titulo:'Em curso', detalhe:`Veja com quem está o ${r.pedido_aberto}` })]) });
  const frase = a.situacao === 'preparando' ? 'Aprovado. Falta quem cuida liberar.' : a.situacao === 'retirando' ? 'Está saindo: falta quem cuida confirmar.' : a.situacao === 'suspenso' ? 'Suspenso por enquanto.' : i.niveis?.find(n => n.chave === a.nivel)?.descricao || '';
  return UI.secao({ titulo:'Você', corpoHtml:`<div class="n-miolo acs-voce"><div><b>${acsNivel(i, a.nivel, a.nivel_nome)}</b><small>${esc(frase)}</small></div><div><span>${acsAte(a.vence_em)}</span><small>${acsOrigem(a)}</small></div>
    <span class="n-acoes">${a.renovacao ? `<a class="btn ghost mini" href="#/pedidos/${esc(a.renovacao)}">Renovação pedida</a>` : a.posso?.renovar ? `<button type="button" class="btn ghost mini" onclick="acsRenovar('${esc(a.id)}')">Renovar</button>` : ''}${a.posso?.revogar ? `<button type="button" class="btn mini" onclick="acsDevolver('${esc(a.id)}')">Devolver</button>` : ''}</span></div>` });
}
/* o que alguém precisa fazer com as mãos no sistema de verdade */
function acsFichaFazer(r){
  const libera = (r.pessoas || []).filter(a => a.situacao === 'preparando'), tira = r.retirando || []; if (!libera.length && !tira.length) return '';
  return UI.secao({ titulo:'Falta fazer', corpoHtml:UI.lista([
    ...libera.map(a => UI.item({ iconeHtml:UI.retrato(a.pessoa), titulo:`Liberar ${a.pessoa.nome}`, quebra:true, detalhe:`Nível ${a.nivel_nome}, ${acsFeitos(a.tarefas)}`, fimHtml:`<button type="button" class="btn ghost mini" onclick="acsLiberar('${esc(a.id)}')">Liberar</button>` })),
    ...tira.map(a => UI.item({ iconeHtml:UI.retrato(a.pessoa), titulo:`Tirar ${a.pessoa.nome}`, quebra:true, detalhe:`Tinha o nível ${a.nivel_nome}. ${a.motivo_fim || ''}`, fimHtml:`<button type="button" class="btn ghost mini" onclick="acsJaTirei('${esc(a.id)}')">Já tirei</button>` }))]) });
}
const acsFeitos = t => !t?.length ? 'falta confirmar' : `${t.filter(x => x.feito).length} de ${t.length} ${t.length === 1 ? 'passo feito' : 'passos feitos'}`;
const acsFichaPedidos = r => { const l = (r.pedidos_abertos || []).filter(p => p.estado !== 'concedendo'); return !l.length ? '' : UI.secao({ titulo:'Esperando decisão', corpoHtml:UI.lista(l.map(p => UI.item({ onclick:`abrirDecisao('${esc(p.protocolo)}', acsDeNovo)`, iconeHtml:UI.retrato(p.para), titulo:`${p.para.nome} pede ${p.nivel_nome || 'acesso'}`, detalhe:p.motivo || '', fimHtml:PEDIDO.estado(p) }))) }); };

/* quem entra, por quê e quem deixou */
const acsDeixou = (r, a) => a.concedido_por || (r.historico || []).find(e => e.tipo === 'acesso' && e.acao === 'concedeu' && e.pessoa?.registro === a.pessoa?.registro)?.autor || null;
function acsFichaQuem(r){
  const l = [...(r.pessoas || []).filter(a => a.situacao !== 'preparando'), ...(r.pelo_grupo || []).map(g => ({ ...g, id:`g-${g.pessoa.registro}`, situacao:'grupo' }))], i = r.item;
  const alguemDeixou = l.some(a => acsDeixou(r, a));
  return UI.secao({ titulo:'Quem entra aqui', acaoHtml:l.length && l.length <= 6 ? `<span class="acs-fraco">${l.length === 1 ? '1 pessoa' : `${l.length} pessoas`}</span>` : '', corpoHtml:UI.tabela({ id:'acs-quem', rotulo:`Quem entra em ${i.nome}`, linhas:l, chave:a => a.id, lembrar:false, conta:l.length > 6 ? ['pessoa', 'pessoas'] : null, ordem:['nome', 1], nomeDe:a => a.pessoa.nome, abrir:a => acsAbrirAcesso(a.pessoa.registro, i.chave),
    busca:l.length > 6 ? { exemplo:'Buscar pessoa', texto:a => `${a.pessoa.nome} ${a.pessoa.cargo || ''}` } : null,
    filtros:l.length > 6 && i.niveis?.length > 1 ? [{ chave:'nivel', nome:'Nível', opcoes:i.niveis.map(n => [n.chave, n.nome]), valor:a => a.nivel }] : [],
    colunas:[
      { chave:'nome', nome:'Pessoa', valor:a => a.pessoa.nome, html:a => UI.pessoa(a.pessoa) },
      { chave:'nivel', nome:'O que pode', valor:a => acsOrdem(i, a.nivel), html:a => a.situacao === 'suspenso' ? UI.estado('espera', 'Suspenso') : acsNivel(i, a.nivel, a.nivel_nome) },
      { chave:'origem', nome:'Por quê', valor:a => a.grupo ? 'Grupo ' + a.grupo.nome : a.origem_nome || '', html:a => `<span class="acs-fraco">${acsOrigem(a)}</span>` },
      ...(alguemDeixou ? [{ chave:'deixou', nome:'Quem deixou', valor:a => acsDeixou(r, a)?.nome || '', html:a => { const p = acsDeixou(r, a); return p ? `<span class="acs-fraco"><span class="acs-so-cel">por </span>${esc(p.nome)}</span>` : ''; } }] : []),
      { chave:'ate', nome:'Até quando', valor:a => a.vence_em || null, html:a => a.renovacao ? `<a class="acs-liga" href="#/pedidos/${esc(a.renovacao)}">Renovação pedida</a>` : acsAte(a.vence_em, a.grupo ? 'Com o grupo' : 'Sem prazo') }],
    acoes:a => acsAcoesDe(a, i, r), vazio:{ titulo:'Ninguém entra aqui', texto:i.ativo === false ? 'Este sistema está fora de uso.' : 'Quando um pedido for aprovado, a pessoa aparece nesta lista.' } }) });
}
const acsMeuEste = a => a.pessoa?.registro === state.perfil?.registro;
/* ninguém muda o próprio nível, salvo a administração; devolver, todo mundo pode */
const acsPodeNivel = (a, i, r) => r.gere && ['ativo', 'suspenso'].includes(a.situacao) && i.niveis?.length > 1 && (!acsMeuEste(a) || souAdmin());
const acsAcoesDe = (a, i, r) => [{ texto:'Ver por quê', icone:'info', fazer:() => acsAbrirAcesso(a.pessoa.registro, i.chave) }, { texto:'Ver a pessoa', icone:'pessoa', href:'#/pessoas/' + a.pessoa.registro },
  a.posso?.renovar && { texto:'Renovar', icone:'atualizar', fazer:() => acsRenovar(a.id) }, acsPodeNivel(a, i, r) && { texto:'Mudar o nível', icone:'editar', fazer:() => acsDarAcesso(i.chave, a.pessoa.registro) },
  a.posso?.revogar && '-', a.posso?.revogar && (acsMeuEste(a) ? { texto:'Devolver', icone:'sair', fazer:() => acsDevolver(a.id) } : { texto:'Retirar o acesso', icone:'pessoa-menos', perigo:true, fazer:() => acsRetirar(a.id) })];
function acsFichaNiveis(r){
  const i = r.item, n = i.niveis || []; if (!n.length) return '';
  const quantos = k => r.gere ? [...(r.pessoas || []), ...(r.pelo_grupo || [])].filter(a => a.nivel === k).length : null;
  return UI.secao({ titulo:'O que cada nível permite', corpoHtml:`<ul class="acs-niveis">${n.map((x, k) => `<li>${n.length > 1 ? UI.medida(k + 1, n.length, x.nome) : `<span class="n-medida">${esc(x.nome)}</span>`}<span>${esc(x.descricao || '')}</span>${quantos(x.chave) != null ? `<small>${quantos(x.chave) === 1 ? '1 pessoa' : quantos(x.chave) ? `${quantos(x.chave)} pessoas` : 'ninguém'}</small>` : r.tenho?.nivel === x.chave ? '<small>o seu</small>' : ''}</li>`).join('')}</ul>` });
}
const acsFichaDentro = r => !r.filhos?.length ? '' : UI.secao({ titulo:`O que há dentro`, corpoHtml:UI.lista(r.filhos.map(f => UI.item({ href:acsHref(f), iconeHtml:acsQuadro(f), titulo:f.nome, detalhe:f.descricao, fimHtml:acsSens(f.sensibilidade) + UI.ic('ir', 'n-seta') }))) });
const acsFichaHistorico = r => !r.historico?.length ? '' : UI.secao({ titulo:'O que aconteceu', acaoHtml:`<a href="#/acessos/registro?item=${encodeURIComponent(r.item.chave)}">Ver o registro</a>`, corpoHtml:UI.tempo(r.historico.slice(0, 6).map(acsEvento)) });
/* um ato do registro na linha do tempo; a frase já vem pronta do banco */
const acsEvento = e => ({ autor:e.autor, icone:'historico', quando:e.quando, textoHtml:`${e.autor ? `<b>${esc(e.autor.registro === state.perfil?.registro ? 'Você' : e.autor.nome)}</b>: ` : '<b>O portal</b>: '}${esc(e.texto)}` });
function acsFichaDados(r){
  const i = r.item, host = (() => { try { return new URL(i.url).host.replace(/^www\./, ''); } catch(_){ return null; } })(), dias = n => n === 365 ? '1 ano' : `${n} dias`;
  return UI.secao({ titulo:'Quem cuida', corpoHtml:`${i.dono ? `<a class="acs-dono" href="#/pessoas/${i.dono.registro}">${UI.pessoa(i.dono)}</a>` : UI.nota('atencao', `<b>Ninguém cuida deste sistema.</b><p>${i.dono_grupo ? `Quem decide é o grupo ${esc(i.dono_grupo.nome)}.` : 'Os pedidos vão para o Depto. de Pessoal.'}</p>${acsCuida() ? `<div class="n-acoes"><a class="btn ghost mini" href="${acsHref(i)}/editar">Escolher quem cuida</a></div>` : ''}`)}
    ${UI.pares([i.dono_grupo && ['E o grupo', esc(i.dono_grupo.nome)], i.pai && ['Fica dentro de', `<a class="acs-liga" href="#/acessos/sistemas/${esc(i.pai.chave)}">${esc(i.pai.nome)}</a>`], ['Cuidado', `${esc(ACS_SENS[i.sensibilidade]?.[2] || '')}`],
      i.prazo_padrao_dias && !i.rota && ['Vale por', `${dias(i.prazo_padrao_dias)}${i.prazo_maximo_dias && i.prazo_maximo_dias !== i.prazo_padrao_dias ? `, até ${dias(i.prazo_maximo_dias)}` : ''}`], host && ['Endereço', `<a class="acs-liga" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(host)}</a>`], i.apelidos?.length && ['Também chamam de', esc(i.apelidos.join(', '))]])}` });
}
const acsTextoPasso = x => typeof x === 'string' ? x : x?.texto || '';
function acsFichaLibera(r){
  const i = r.item, p = ACS_PROVISAO[i.provisao]; if (!p || i.rota) return '';
  const passos = (t, titulo) => t?.length ? `<h3 class="acs-sub">${titulo}</h3><ol class="acs-passos">${t.map(x => `<li>${esc(acsTextoPasso(x))}</li>`).join('')}</ol>` : '';
  return UI.secao({ titulo:'Depois do sim', corpoHtml:`<p>${esc(p[1])}${r.provisao_grupo ? ` O grupo é ${esc(r.provisao_grupo.nome)}.` : ''}</p>${passos(r.tarefas, 'Para liberar')}${passos(r.tarefas_retirar, 'Para retirar')}${i.instrucoes ? `<h3 class="acs-sub">O que a pessoa lê ao entrar</h3><p class="acs-instr">${esc(i.instrucoes)}</p>` : ''}` });
}
function acsCaminho(p, i){
  if (!p.ok && !p.etapas) return `<p class="acs-fraco">${esc(p.status === 'tela_propria' ? 'Este acesso tem uma tela só dele.' : acsMotivo(p))}</p>`;
  if (p.automatico || !p.etapas?.length) return '<p>Ninguém precisa decidir: quem pede entra na hora.</p>';
  return UI.caminho([...p.etapas.filter(e => !e.repetida).map(e => ({ nome:e.nome, situacao:'falta', pessoa:e.pessoas?.length === 1 ? e.pessoas[0] : null, texto:e.pessoas?.length === 1 ? '' : PEDIDO.nomes(e.pessoas) })), { nome:'Liberação', situacao:'falta', texto:PEDIDO.automatico(i) ? 'Na hora' : 'Quem cuida' }], 'Por onde passa um pedido', { dePe:true })
    + `<p class="acs-fraco acs-tipico">${p.prazo_tipico_horas ? `Costuma levar ${esc(UI.horas(p.prazo_tipico_horas))}. ` : ''}Só gente decide: agente de IA, nunca.</p>`;
}

/* ============================================================
   UM ACESSO: por que esta pessoa entra aqui
   A mesma folha na ficha e na matriz. Junta o acesso, o motivo escrito no
   pedido, quem aprovou e o que aconteceu depois.
   ============================================================ */
async function acsAbrirAcesso(reg, chave){
  const p = (state.membros || []).find(m => m.registro === +reg) || { nome:'Registro ' + reg };
  const d = NRO.folha({ titulo:p.nome, subtitulo:'Lendo o acesso', corpoHtml:UI.esqueleto(4), peHtml:' ' }), corpo = d.querySelector('.n-folha-corpo'), pe = d.querySelector('.n-folha-pe'); pe.hidden = true;
  const r = acs.ver?.item.chave === chave ? acs.ver : await acsRpc('sistema_ver', { p_chave:chave }); if (!d.isConnected) return;
  if (!r.item){ corpo.innerHTML = acsSemLeitura(r, 'este acesso'); return; }
  acs.ver = r; const i = r.item, a = [...(r.pessoas || []), ...(r.retirando || [])].find(x => x.pessoa.registro === +reg) || (r.pelo_grupo || []).find(x => x.pessoa.registro === +reg);
  d.querySelector('.n-folha-topo .n-ajuda').textContent = acsNome(i);
  if (!a){ corpo.innerHTML = UI.vazio({ titulo:'Não entra mais aqui', texto:'O acesso terminou enquanto a lista estava aberta.' }); return; }
  const [h, ped] = await Promise.all([acsRpc('registro_buscar', { p:{ pessoa:+reg, item:i.id, limite:12 } }), a.pedido ? acsRpc('pedido_ver', { p_protocolo:a.pedido }) : null]); if (!d.isConnected) return;
  const pd = ped?.ok ? ped.pedido : null, sim = (pd?.etapas || []).filter((e, k, l) => e.estado === 'aprovada' && e.decidida_por && l.findIndex(z => z.decidida_por?.registro === e.decidida_por.registro) === k), deixou = acsDeixou(r, a), nivel = i.niveis?.find(n => n.chave === a.nivel);
  corpo.innerHTML = `<div class="n-miolo acs-voce"><div><b>${acsNivel(i, a.nivel, a.nivel_nome)}</b><small>${esc(nivel?.descricao || '')}</small></div><div><span>${acsAte(a.vence_em, a.grupo ? 'Enquanto estiver no grupo' : 'Sem prazo')}</span><small>${a.desde ? 'desde ' + esc(UI.dataCurta(a.desde)) : ''}</small></div></div>
    ${a.situacao === 'retirando' ? UI.nota('atencao', `<b>Está saindo.</b><p>${esc(a.motivo_fim || '')} Falta alguém tirar no sistema de verdade e confirmar.</p>`) : a.situacao === 'preparando' ? UI.nota('atencao', `<b>Ainda não entra.</b><p>Foi concedido, e falta liberar no sistema: ${esc(acsFeitos(a.tarefas))}.</p>`) : ''}
    ${UI.pares([['Por quê', a.grupo ? `Está no grupo ${esc(a.grupo.nome)}, e o grupo dá este acesso.` : `${pd?.motivo ? esc(pd.motivo) : esc(a.origem === 'direto' ? 'Dado direto, sem pedido.' : a.origem === 'perfil' ? 'O perfil do grupo ou do cargo inclui este acesso.' : 'Veio de antes de o portal guardar o motivo.')}`],
      a.pedido && ['Pedido', acsProtocolo(a.pedido)], sim.length ? ['Quem aprovou', sim.map(e => `${esc(e.decidida_por.nome)}, ${esc(UI.dataCurta(e.decidida_em))}`).join('<br>')] : null, deixou && ['Quem deixou', esc(deixou.nome)], a.renovacao && ['Renovação', acsProtocolo(a.renovacao)]])}
    ${h.ok && h.eventos.length ? `<h3 class="acs-tit">O que aconteceu</h3>${UI.tempo(h.eventos.map(acsEvento))}` : ''}`;
  const meu = acsMeuEste(a), b = [a.grupo?.id ? `<a class="btn ghost" href="#/pessoas/grupos/${a.grupo.id}">Ver o grupo</a>` : '', a.posso?.renovar ? `<button type="button" class="btn ghost" data-ato="renovar">Renovar</button>` : '', acsPodeNivel(a, i, r) ? '<button type="button" class="btn ghost" data-ato="nivel">Mudar o nível</button>' : '',
    a.situacao === 'preparando' && r.gere ? '<button type="button" class="btn solid" data-ato="liberar">Liberar</button>' : '', a.situacao === 'retirando' && r.gere ? '<button type="button" class="btn solid" data-ato="tirei">Já tirei</button>' : '', a.posso?.revogar ? `<button type="button" class="btn perigo acs-dir" data-ato="${meu ? 'devolver' : 'retirar'}">${meu ? 'Devolver' : 'Retirar'}</button>` : ''].filter(Boolean);
  if (b.length){ pe.innerHTML = b.join(''); pe.hidden = false; }
  const atos = { renovar:() => acsRenovar(a.id), nivel:() => acsDarAcesso(i.chave, +reg), liberar:() => acsLiberar(a.id), tirei:() => acsJaTirei(a.id), retirar:() => acsRetirar(a.id), devolver:() => acsDevolver(a.id) };
  d.addEventListener('click', ev => { const ato = ev.target.closest('[data-ato]')?.dataset.ato; if (ev.target.closest('a[href^="#/"]')) d.close(); if (ato){ d.close(); atos[ato](); } });
}

/* ---------- os atos ---------- */
async function acsRetirar(id){
  const a = acsAchar(id); if (!a) return; const i = a.item, auto = PEDIDO.automatico(i);
  const r = await NRO.perguntar({ titulo:`Retirar ${primeiroNome(a.pessoa.nome)} de ${acsNome(i)}?`, texto:auto ? 'A pessoa deixa de entrar agora e recebe um aviso com o motivo.' : 'A pessoa recebe um aviso com o motivo. Depois, alguém tira no sistema de verdade e confirma aqui.', botao:'Retirar', perigo:true, campoTexto:'Por que o acesso sai', obrigatorio:true }); if (!r) return;
  const x = await acsFazer(null, 'acesso_revogar', { id, motivo:r.texto }, { certo:y => y.situacao === 'retirando' ? 'Retirada aberta. Falta tirar no sistema e confirmar.' : 'Acesso retirado.' }); if (x.ok) acsDeNovo();
}
async function acsJaTirei(id){
  const a = acsAchar(id); if (!a) return;
  const r = await NRO.perguntar({ titulo:`${primeiroNome(a.pessoa.nome)} já não entra em ${acsNome(a.item)}?`, texto:(a.tarefas || []).map(t => t.texto).join('. ') || 'Confirme só depois de tirar no sistema de verdade.', botao:'Já tirei', confirma:true, campoTexto:'Alguma observação' }); if (!r) return;
  const x = await acsFazer(null, 'acesso_retirar_feito', { id, nota:r.texto || null }, { certo:'Retirada confirmada.' }); if (x.ok) acsDeNovo();
}
/* liberar: o que nasceu de um pedido usa a peça dos pedidos, com os mesmos
   passos. O que foi dado direto se confere aqui. */
function acsLiberar(id){
  const a = acsAchar(id); if (!a) return; if (a.pedido) return abrirDecisao(a.pedido, acsDeNovo);
  const t = a.tarefas?.length ? a.tarefas : [{ texto:`Dar o nível ${a.nivel_nome} em ${acsNome(a.item)}`, feito:false }];
  const d = NRO.janela(`<h3>Liberar ${esc(a.pessoa.nome)}</h3><p>${esc(acsNome(a.item))}, nível ${esc(a.nivel_nome)}. O acesso só vale depois do último passo.</p>
    <form class="acs-form" onsubmit="return false"><ul class="acs-feitos">${t.map((x, k) => `<li><label><input type="checkbox" data-t="${k}"${x.feito ? ' checked' : ''}> ${esc(x.texto)}</label></li>`).join('')}</ul>
    ${UI.campo({ id:'acs-nota', rotulo:'Comprovante', opcional:true, ajuda:'O link do convite, por exemplo. Nunca uma senha.' })}
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn confirma" id="acs-ok">Liberar</button></div></form>`);
  const marcas = () => [...d.querySelectorAll('[data-t]')].map(c => c.checked), bt = d.querySelector('#acs-ok'), ver = () => { const tudo = marcas().every(Boolean); bt.textContent = tudo ? 'Liberar' : 'Guardar o que foi feito'; bt.className = 'btn ' + (tudo ? 'confirma' : 'solid'); }; ver(); d.addEventListener('change', ver);
  d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const m = marcas(), tudo = m.every(Boolean), r = await acsFazer(bt, 'pedido_conceder', { acesso_id:id, tarefas:t.map((x, k) => ({ texto:x.texto, feito:m[k] })), nota:d.querySelector('#acs-nota').value.trim() || null, parcial:!tudo }, { certo:tudo ? `${primeiroNome(a.pessoa.nome)} já pode entrar.` : 'Guardado. Ainda falta terminar.' }); if (r.ok){ d.close(); acsDeNovo(); } };
}
/* dar acesso direto: para quem cuida, sem pedido. Em sistema crítico só a
   administração; os outros abrem um pedido em nome da pessoa. */
async function acsDarAcesso(chave, reg){
  let r = acs.ver?.item.chave === chave ? acs.ver : null;
  if (!r){ r = await acsRpc('sistema_ver', { p_chave:chave }); if (!r.ok) return toast(acsMotivo(r), true); acs.ver = r; }
  const i = r.item, era = reg ? (r.pessoas || []).find(a => a.pessoa.registro === +reg) : null, max = i.prazo_maximo_dias, padrao = Math.min(i.prazo_padrao_dias || 180, max || 9999);
  if (i.sensibilidade === 'critico' && !souAdmin()){ if (await NRO.perguntar({ titulo:`${i.nome} é crítico`, texto:'Aqui ninguém entra sem que duas pessoas confirmem. Você pode abrir o pedido em nome da pessoa.', botao:'Abrir o pedido' })) location.hash = acsPedir(i); return; }
  const p = reg ? state.membros.find(m => m.registro === +reg) : null;
  const d = NRO.janela(`<h3>${p ? `Mudar o nível de ${esc(p.nome)}` : `Dar acesso a ${esc(i.nome)}`}</h3>${p ? `<p>Hoje: ${esc(era?.nivel_nome || 'sem acesso')}.</p>` : ''}
    <form class="acs-form" onsubmit="return false">
      ${p ? '' : UI.campo({ id:'acs-quem-c', rotulo:'Pessoa', opcoes:acsOpcoesPessoa('Escolha a pessoa') })}
      ${i.niveis?.length > 1 ? UI.opcoes({ nome:'acs-nivel', rotulo:'O que ela vai poder', valor:era?.nivel || i.niveis[0].chave, itens:i.niveis.map(n => ({ valor:n.chave, nome:n.nome, detalhe:n.descricao })) }) : ''}
      <div class="fld"><span class="n-rot">Por quanto tempo</span>${UI.escolhas({ nome:'acs-dur', itens:acsDuracoes(max, padrao), valor:padrao })}</div>
      ${UI.campo({ id:'acs-mot', rotulo:'Por quê', linhas:2, ajuda:'Fica no registro, e a pessoa recebe.' })}
      <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button class="btn confirma" id="acs-ok">${p ? 'Mudar' : 'Dar acesso'}</button></div></form>`);
  d.querySelector('form').onsubmit = async ev => { ev.preventDefault();
    const quem = +(reg || d.querySelector('#acs-quem-c').value), nivel = d.querySelector('[name=acs-nivel]:checked')?.value || i.niveis?.[0]?.chave || null, motivo = d.querySelector('#acs-mot').value.trim();
    if (!quem) return UI.erroNoCampo('acs-quem-c', 'Escolha quem vai entrar.'); if (motivo.length < 3) return UI.erroNoCampo('acs-mot', 'Escreva em uma frase.');
    const x = await acsFazer(d.querySelector('#acs-ok'), 'acesso_conceder', { registro:quem, item_id:i.id, nivel, dias:+d.querySelector('[name=acs-dur]:checked').value, motivo }, { campos:{ registro:'acs-quem-c', motivo:'acs-mot' }, certo:y => y.situacao === 'preparando' ? 'Concedido. Falta liberar no sistema: está em "Falta fazer".' : 'Acesso dado.' });
    if (x.ok){ d.close(); acs.ver = null; acsDeNovo(); } };
}
