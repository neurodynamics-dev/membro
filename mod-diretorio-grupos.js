/* ============================================================
   DIRETÓRIO ATIVO: OS GRUPOS · #/diretorio/grupos[/<prefixo>[/<parte>]]
   Os grupos formam uma árvore: quem está num grupo está também nos de
   cima. À esquerda a árvore; à direita o grupo, em partes com endereço:
   pessoas, recursos, conexoes, config, historico.

   Todos leem quem está e o que o grupo dá. Inclui e retira quem responde
   pelo grupo (ou por um de cima) e quem cuida do diretório; nome, posição e
   conexão, só quem cuida; papel no portal, só a administração. O banco
   (diretorio_grupo) diz o que cada um pode.

   Regras que vêm de antes:
   - o prefixo abre o código de toda atividade (ORT-14) e não muda para trás;
   - renomear corrige a ficha de quem está no grupo, na mesma transação;
   - quadro fechado só abre para quem está no grupo e para quem recebeu acesso;
   - sem a parte 9 da 3.0.0 no banco, valem os grupos da ficha, sem prazo.
   ============================================================ */
const gru = { lista:[], acessos:[], perfis:null, em:0, sel:null, fechados:new Set(), filtro:'', marcados:new Set(), resp:[], temPapeis:false, aberto:false, d:null, parte:'pessoas' };
const GRU_PAPEIS = ['pessoal', 'lideranca', 'selecao'];
const GRU_NIVEIS = [['leitura', 'Leitura', 'ver as atividades'], ['edicao', 'Edição', 'criar, mover e comentar']];
const GRU_PARTES = ['pessoas', 'recursos', 'conexoes', 'config', 'historico'];

async function pageDirGrupos(chave, parte){
  const vez = diret.vez, alvo = chave ? decodeURIComponent(chave).toUpperCase() : '';
  if (!gru.lista.length) $('#main').innerHTML = UI.cab({ titulo:'Grupos' }) + UI.esqueleto(6);
  if (Date.now() - gru.em > 3e4 || !gru.lista.length){
    const e = await gruCarregar(); if (!dirAqui(vez)) return;
    if (e){ $('#main').innerHTML = UI.cab({ titulo:'Grupos' }) + dirSemLeitura({ status:'erro' }, 'os grupos'); return; }
  }
  /* o endereço aceita o prefixo e, vindo de Acessos, o número do grupo */
  const g = alvo && gru.lista.find(x => x.prefixo === alvo || String(x.id) === alvo);
  if (g && g.prefixo !== alvo) history.replaceState(null, '', location.pathname + location.search + gruHref(g, parte));
  if (g && g.id !== gru.sel){ gru.sel = g.id; gru.marcados.clear(); }
  if (!gruPor(gru.sel) || !gruVejo(gruPor(gru.sel))) gru.sel = gruRaizes()[0]?.id ?? null;
  if (gru.d?.grupo?.id !== gru.sel) gru.d = null;
  gru.parte = GRU_PARTES.includes(parte) ? parte : 'pessoas'; gru.aberto = !!g; gruCaminho(gruPor(gru.sel)).forEach(x => gru.fechados.delete(x.id));
  gruDesenhar(); return gruLer(vez);
}
async function gruCarregar(){
  const [g, a, pp, pf] = await Promise.all([sb.from('grupos').select('*').order('ordem').order('nome'), can() ? sb.from('grupo_acessos').select('*') : { data:[] }, sb.from('grupo_papeis').select('grupo_id,papel'), pesPerfis(true)]);
  if (g.error) return g.error;
  Object.assign(gru, { lista:g.data || [], acessos:a.data || [], temPapeis:!pp.error, perfis:pf, em:Date.now() });
  if (!pp.error) state.grupoPapeis = pp.data || [];
  return null;
}
/* o grupo por inteiro, com origem, prazo e o que cada um pode */
async function gruLer(vez = diret.vez){
  const g = gruPor(gru.sel); if (!g) return;
  const [r, regra] = await Promise.all([pesRpc('diretorio_grupo', { p_grupo:g.prefixo }), pesRpc('grupo_regra', { p_grupo:g.id })]); if (!dirAqui(vez) || gru.sel !== g.id) return;
  gru.d = r.status === 'falta' ? gruDeAntes(g) : r; gru.d.regra = regra.ok ? regra : null; gruRedetalhar();
}
const gruReler = async () => { await pesReler(); gruArvore(); return gruLer(); };
function gruDeAntes(g){
  const mexe = gruPosso(g), ps = gruPessoas(g);
  return { ok:true, antes:true, gere:mexe, cuida:can(), grupo:{ id:g.id, nome:g.nome, prefixo:g.prefixo, cor:g.cor, entrada:'fechada' }, estou:ps.some(p => p.m.registro === pesEu()), fluxo:[], solicitacoes:[], ligacoes:[], historico:[],
    responsaveis:gruCaminho(g).reverse().map(x => (x.responsaveis || []).map(pesMembro).filter(Boolean)).find(l => l.length) || [],
    pessoas:ps.map(({ m, via }) => ({ pessoa:m, origem:'direto', via:via === g.nome ? null : { nome:via }, posso:{ revogar:mexe } })),
    recursos:[...pesDaoOs([g.nome], gru.perfis).values()].filter(x => x.tipo === 'acesso').map(x => ({ item:x.item, nivel_nome:x.detalhe, de:x.por === g.nome ? null : { nome:x.por } })) };
}

/* ---------- a árvore, por conta própria: aqui entram os inativos, que a casca não guarda ---------- */
const gruPor = id => gru.lista.find(g => g.id === id) || null;
const gruVejo = g => !!g && (g.ativo !== false || can());
const gruOrdem = (a, b) => (a.ordem || 0) - (b.ordem || 0) || a.nome.localeCompare(b.nome, 'pt-BR');
const gruFilhos = id => gru.lista.filter(g => g.pai_id === id && gruVejo(g)).sort(gruOrdem);
const gruRaizes = () => gru.lista.filter(g => gruVejo(g) && (!g.pai_id || !gruPor(g.pai_id))).sort(gruOrdem);
const gruTemArvore = () => gru.lista.some(g => 'quadro' in g);
const gruHref = (g, parte) => dirHref(g, parte && parte !== 'pessoas' ? parte : '');
function gruCaminho(g){ const out = [], v = new Set(); for (let x = g; x && !v.has(x.id); x = gruPor(x.pai_id)){ v.add(x.id); out.unshift(x); } return out; }
/* o grupo e todos os de baixo: nenhum deles pode virar pai dele */
function gruAbaixo(id){ const out = new Set([id]); for (let n = true; n; ){ n = false; gru.lista.forEach(g => { if (g.pai_id && out.has(g.pai_id) && !out.has(g.id)){ out.add(g.id); n = true; } }); } return out; }
/* quem está no grupo, com a regra do banco: o próprio, e os de baixo só por grupo ativo.
   via é o grupo da ficha pelo qual a pessoa chegou */
function gruPessoas(g){
  const nomes = new Map([[g.nome, g.id]]);
  for (let n = true; n; ){ n = false; gru.lista.forEach(x => { if (x.ativo !== false && x.pai_id && [...nomes.values()].includes(x.pai_id) && !nomes.has(x.nome)){ nomes.set(x.nome, x.id); n = true; } }); }
  return orgAtivos().map(m => { const gs = m.grupos || [], via = gs.includes(g.nome) ? g.nome : gs.find(n => nomes.has(n)); return via ? { m, via } : null; }).filter(Boolean).sort((a, b) => pesPorNome(a.m, b.m));
}
const gruColide = g => gru.lista.some(o => o.id !== g.id && o.prefixo.replace(/\d+$/, '') === g.prefixo.replace(/\d+$/, ''));
/* responde pelo grupo quem está em responsaveis dele ou de um de cima */
const gruPosso = g => can() || gruCaminho(g).some(x => (x.responsaveis || []).includes(pesEu()));

function gruDesenhar(){
  const g = gruPor(gru.sel), y = $('.n-duas-lista')?.scrollTop || 0;
  $('#main').innerHTML = UI.cab({ titulo:'Grupos', info:'Quem está num grupo está também nos de cima, com o quadro, o papel e os recursos deles.', acoes:[can() && `<button type="button" class="btn ${g ? 'ghost' : 'solid'}" onclick="gruEditar()">${UI.ic('mais')}Novo grupo</button>`].filter(Boolean) })
    + (gru.lista.length ? `<div class="n-duas org-lay${gru.aberto ? ' aberto' : ''}" id="gr-area"><div class="n-duas-lista"><div class="org-topo"><label class="sr" for="gr-filtro">Filtrar grupos</label><input id="gr-filtro" type="search" placeholder="Filtrar grupos" autocomplete="off" value="${esc(gru.filtro)}" oninput="gru.filtro=this.value;gruArvore()" onkeydown="if(event.key==='ArrowDown'){event.preventDefault();$('#gr-arvore .org-p')?.focus()}"></div>
        <nav id="gr-arvore" class="gru-no" aria-label="Árvore de grupos"></nav></div><div class="n-duas-detalhe" id="gr-detalhe" tabindex="-1">${g ? gruDetalhe(g) : ''}</div></div>`
      : UI.vazio({ titulo:'Nenhum grupo.', acaoHtml:can() ? '<button type="button" class="btn solid" onclick="gruEditar()">Criar grupo</button>' : '' }));
  if (gru.lista.length){ gruArvore(); $('.n-duas-lista').scrollTop = y; }
}
function gruArvore(){
  const q = norm(gru.filtro), casa = g => !q || norm(g.nome).includes(q) || norm(g.prefixo).includes(q), algum = g => casa(g) || gruFilhos(g.id).some(algum);
  const no = g => {
    if (!algum(g)) return '';
    const f = gruFilhos(g.id), aberto = q ? f.some(algum) : !gru.fechados.has(g.id), n = gruPessoas(g).length;
    return `<li><div class="org-no">${f.length ? `<button type="button" class="org-abre" tabindex="-1" aria-expanded="${aberto}" aria-label="${aberto ? 'Recolher' : 'Abrir'} ${esc(g.nome)}" onclick="gruAlternar(${g.id})">${UI.ic('direita', 'p')}</button>` : '<span class="org-abre" aria-hidden="true"></span>'}
      <a class="org-p${g.ativo === false ? ' off' : ''}" data-ramo="${f.length ? g.id : ''}" href="${gruHref(g)}"${g.id === gru.sel ? ' aria-current="page"' : ''}><i class="gru-cor"${g.cor ? ` style="background:${esc(g.cor)}"` : ''} aria-hidden="true"></i><span><b>${esc(g.nome)}${g.reservado && g.quadro !== false ? `<span class="sr">, quadro fechado</span>${UI.ic('cadeado')}` : ''}</b>${g.ativo === false ? '<small>Inativo</small>' : ''}</span><span class="n" aria-label="${n === 1 ? 'uma pessoa' : `${n} pessoas`}, contando os subgrupos">${n}</span></a></div>${f.length && aberto ? `<ul>${f.map(no).join('')}</ul>` : ''}</li>`;
  };
  const el = $('#gr-arvore'), html = gruRaizes().map(no).join('');
  el.innerHTML = html ? `<ul class="org-arv">${html}</ul>` : '<p class="pes-nada">Nenhum grupo com este nome.</p>';
  el.onkeydown = ev => pesTeclas(ev, id => { gruAlternar(+id); $(`#gr-arvore [data-ramo="${id}"]`)?.focus(); });
}
function gruAlternar(id){ gru.fechados.has(id) ? gru.fechados.delete(id) : gru.fechados.add(id); gruArvore(); }
const gruRedetalhar = () => { const g = gruPor(gru.sel), d = $('#gr-detalhe'); if (g && d) d.innerHTML = gruDetalhe(g); };

/* ---------- o grupo escolhido ---------- */
function gruDetalhe(g){
  const d = gru.d, cam = gruCaminho(g), n = d ? d.pessoas.length : gruPessoas(g).length, especial = { pessoal:'Depto. de Pessoal', projetos:'Pai dos projetos', pmo:'PMO' }[g.chave], cuido = !!d && (d.gere || d.cuida);
  const partes = [['pessoas', 'Pessoas', gruHref(g), n], ['recursos', 'Recursos', gruHref(g, 'recursos'), d?.recursos.length], ...(cuido && !d.antes ? [['conexoes', 'Conexões', gruHref(g, 'conexoes'), d.ligacoes.length], ['config', 'Configuração', gruHref(g, 'config')], ['historico', 'Histórico', gruHref(g, 'historico')]] : can() ? [['config', 'Configuração', gruHref(g, 'config')]] : [])];
  const parte = partes.some(p => p[0] === gru.parte) ? gru.parte : 'pessoas', mais = gruMaisItens(g).length;
  return `<button type="button" class="btn ghost mini org-volta" onclick="gru.aberto=false;$('#gr-area').classList.remove('aberto');$('#gr-arvore [aria-current]')?.focus()">${UI.ic('voltar')}Grupos</button>
    ${cam.length > 1 ? `<ol class="org-cadeia" aria-label="Caminho">${cam.slice(0, -1).map(x => `<li><a class="pes-ln" href="${gruHref(x)}">${esc(x.nome)}</a>${UI.ic('direita')}</li>`).join('')}<li aria-current="true">${esc(g.nome)}</li></ol>` : ''}
    <div class="gru-topo">${dirMarca(g)}<div class="gru-nome"><h2>${esc(g.nome)}</h2>${g.descricao ? `<p class="gru-desc">${esc(g.descricao)}</p>` : ''}</div>
      <div class="gru-atos">${gruAtoPrincipal(g)}${mais ? `<button type="button" class="n-bic" aria-label="Ações do grupo ${esc(g.nome)}" aria-haspopup="menu" onclick="gruMais(this)">${UI.ic('opcoes')}</button>` : ''}</div></div>
    ${UI.pares([['Prefixo', `<span class="n-cod">${esc(g.prefixo)}</span>${gruColide(g) ? ` <span class="pes-logo">Parecido com o de outro grupo</span>` : ''}`],
      g.ativo === false && ['Situação', UI.estado('cancelado', 'Inativo')], especial && ['Função', esc(especial)],
      d && !d.antes && ['Entrada', `${esc(dirEntrada(d.grupo)[0])}${UI.info(d.grupo.entrada === 'aprovacao' && d.fluxo.length ? `Etapas: ${d.fluxo.join(', ')}.` : dirEntrada(d.grupo)[1], 'Sobre a entrada')}`],
      d?.regra?.texto && ['Inclusão automática', esc(d.regra.texto)],
      ['Quadro de atividades', g.quadro === false ? 'Sem quadro' : g.reservado ? 'Fechado' : 'Aberto para leitura'],
      d && ['Responsáveis', d.responsaveis.length ? d.responsaveis.map(m => `<a class="pes-ln" href="${pesHref(m)}">${esc(m.nome)}</a>`).join(', ') : 'Depto. de Pessoal']])}
    ${UI.secoes(partes, parte, `Partes de ${g.nome}`)}
    <div class="gru-corpo" id="gr-corpo">${!d ? UI.esqueleto(4) : !d.ok ? dirSemLeitura(d, 'o grupo') : GRU_CORPO[parte](g, d)}</div>`;
}
function gruAtoPrincipal(g){
  const d = gru.d; if (!d?.ok || g.ativo === false) return '';
  if (d.gere) return `<button type="button" class="btn solid" id="gr-por" onclick="gruIncluir()">${UI.ic('pessoa-mais')}Incluir pessoas</button>`;
  if (d.aberta) return `<a class="btn ghost" href="#/pedidos/${esc(d.aberta)}">Solicitação em andamento</a>`;
  return !d.antes && !d.estou && d.grupo.entrada !== 'fechada' && pesEu() ? `<a class="btn solid" href="${dirPedir(g)}">Solicitar inclusão</a>` : '';
}
/* a própria participação direta, para sair */
const gruMinha = () => (gru.d?.pessoas || []).find(p => p.pessoa.registro === pesEu() && !p.via && p.acesso_id && p.posso?.revogar);
function gruMaisItens(g){
  const m = gruMinha(), d = gru.d;
  return [can() && { texto:'Editar', icone:'editar', fazer:() => gruEditar(g.id) }, can() && gruTemArvore() && { texto:'Novo subgrupo', icone:'mais', fazer:() => gruEditar(null, g.id) }, can() && g.quadro !== false && { texto:'Acesso ao quadro', icone:'ver', fazer:() => gruQuemVe(g.id) },
    d?.gere && d.grupo.entrada !== 'fechada' && !d.estou && !d.aberta && !d.antes && pesEu() && { texto:'Solicitar a minha inclusão', icone:'pedido', fazer:() => { location.hash = dirPedir(g); } },
    m && { texto:'Sair do grupo', icone:'sair', perigo:true, fazer:() => dirSair({ ...m, grupo:d.grupo }) }, can() && gru.lista.length > 1 && { texto:'Unir a outro grupo', icone:'fluxo', perigo:true, fazer:() => gruFundir(g.id) }].filter(Boolean);
}
function gruMais(bt){ const g = gruPor(gru.sel); NRO.menu(bt, gruMaisItens(g), { rotulo:`Ações do grupo ${g.nome}` }); }

/* ---------- as partes ---------- */
const GRU_CORPO = {
  pessoas(g, d){
    const cols = [{ chave:'nome', nome:'Pessoa', valor:p => p.pessoa.nome, html:p => pesPessoa(pesMembro(p.pessoa.registro) || p.pessoa) }, { chave:'origem', nome:'Origem', valor:dirOrigem, html:p => `${esc(dirOrigem(p))}${p.por && !p.via ? UI.info(`Por ${p.por}.`, `Quem incluiu ${p.pessoa.nome}`) : ''}` }];
    if (!d.antes) cols.push({ chave:'desde', nome:'Desde', valor:p => p.desde, html:p => esc(UI.dataCurta(p.desde)), cel:'nao' }, { chave:'vence', nome:'Prazo', valor:p => p.vence_em || (p.via ? null : '9999'), html:p => p.via ? '' : p.renovacao ? `<a class="pes-ln" href="#/pedidos/${esc(p.renovacao)}">Em renovação</a>` : dirPrazo(p.vence_em), cel:'fim' });
    return (d.solicitacoes.length ? `<section class="gru-parte" id="gr-abertas"><h3>Solicitações <span>${d.solicitacoes.length}</span></h3>${UI.lista(d.solicitacoes.map(q => UI.item({ href:'#/pedidos/' + encodeURIComponent(q.protocolo), iconeHtml:pesRetrato(pesMembro(q.para.registro) || q.para), titulo:q.para.nome, detalhe:q.motivo || '', fimHtml:PEDIDO.estado(q), quebra:true })))}</section>` : '')
      + UI.tabela({ id:`gr-t-${g.id}`, rotulo:`Pessoas de ${g.nome}`, linhas:d.pessoas, chave:p => p.pessoa.registro, conta:['pessoa', 'pessoas'], ordem:['nome', 1], colunas:cols, href:p => pesHref(p.pessoa), nomeDe:p => p.pessoa.nome,
        busca:{ exemplo:'Nome ou cargo', texto:p => `${p.pessoa.nome} ${p.pessoa.cargo || ''}` },
        filtros:d.pessoas.some(p => p.via) ? [{ chave:'como', nome:'Origem', opcoes:[['direta', 'Direta'], ['sub', 'Por subgrupo']], valor:p => p.via ? 'sub' : 'direta' }] : [],
        ...(d.gere ? { acoes:p => p.via ? [] : [p.acesso_id && !p.renovacao && p.vence_em && p.pessoa.registro !== pesEu() && { texto:'Renovar', icone:'recalcular', fazer:() => gruRenovar(p) }, p.posso?.revogar && { texto:p.pessoa.registro === pesEu() ? 'Sair do grupo' : 'Retirar do grupo', icone:'sair', perigo:true, fazer:() => gruRetirar(p) }] } : {}),
        ...(d.gere ? { csv:`grupo-${g.prefixo.toLowerCase()}.csv` } : {}), vazio:{ titulo:'Nenhuma pessoa no grupo.' } });
  },
  recursos(g, d){
    const mexe = d.cuida && !d.antes, da = [...pesDaoOs([g.nome], gru.perfis).values()].filter(x => x.tipo !== 'acesso');
    return `<div class="gru-barra"><h3>Recursos do grupo${UI.info('Valem para quem está no grupo e saem com quem sai.', 'Sobre os recursos')}</h3>${mexe && g.ativo !== false ? `<button type="button" class="btn ghost mini" onclick="dirRecurso({ grupo:${g.id}, depois:gruLer })">${UI.ic('mais')}Incluir recurso</button>` : ''}</div>
      ${UI.lista(d.recursos.map((x, i) => UI.item({ href:x.item.chave ? '#/acessos/sistemas/' + encodeURIComponent(x.item.chave) : null, iconeHtml:pesQuadro(x.item), titulo:dirNomeItem(x.item), detalhe:[x.nivel_nome, x.de && `pelo grupo ${x.de.nome}`].filter(Boolean).join(', '), quebra:true,
        fimHtml:`${x.pela_ligacao ? dirNoProvedor(x.situacao) : ''}${mexe && !x.de ? `<button type="button" class="n-bic" aria-haspopup="menu" aria-label="Ações de ${esc(x.item.nome)}" onclick="gruRecursoMais(this, ${i})">${UI.ic('opcoes')}</button>` : ''}` })), '<p class="pes-nada">Nenhum recurso.</p>')}
      ${da.length ? `<section class="gru-parte" id="gr-da"><h3>No portal</h3><ul class="pes-da">${da.map(x => pesDaLinha(x.por === g.nome ? x : { ...x, detalhe:`${x.detalhe ? x.detalhe + ', ' : ''}por ${x.por}` })).join('')}</ul></section>` : ''}`;
  },
  conexoes(g, d){
    return `<div class="gru-barra"><h3>Conexões${UI.info('A conexão leva a lista do grupo para um Grupo do Google ou um time do GitHub.', 'Sobre as conexões')}</h3>${d.cuida ? `<button type="button" class="btn ghost mini" onclick="gruConectar()">${UI.ic('mais')}Nova conexão</button>` : ''}</div>
      ${UI.lista(d.ligacoes.map(l => UI.item({ href:d.cuida ? '#/diretorio/conexoes/' + l.id : null, iconeHtml:UI.quadro((DIR_PROVEDOR[l.provedor] || DIR_PROVEDOR.google)[1], { tom:'iris' }), titulo:l.alvo, detalhe:(DIR_PROVEDOR[l.provedor] || [])[2], fimHtml:dirLigEstado(l), quebra:true })), '<p class="pes-nada">Nenhuma conexão.</p>')}`;
  },
  config(g, d){
    const cam = gruCaminho(g), filhos = gruFilhos(g.id), x = d.grupo, prazos = v => [...new Set([30, 90, 180, 365, 730, v || 365])].sort((a, b) => a - b).map(n => [n, dirDias(n)]);
    return `${d.antes ? '' : `<form class="gru-politica" onsubmit="event.preventDefault();gruPolitica(this)">${x.da_papel ? UI.nota('neutra', 'Grupo com papel no portal: a entrada exige o responsável e o Depto. de Pessoal.') : UI.opcoes({ nome:'gp-entrada', rotulo:'Entrada no grupo', valor:x.entrada, itens:Object.entries(DIR_ENTRADA).map(([valor, [nome, detalhe]]) => ({ valor, nome, detalhe })) })}
        <div class="pes-campos"><div>${UI.campo({ id:'gp-padrao', rotulo:'Prazo sugerido', valor:x.prazo_padrao_dias || 365, opcoes:prazos(x.prazo_padrao_dias) })}</div><div>${UI.campo({ id:'gp-maximo', rotulo:'Prazo máximo', valor:x.prazo_maximo_dias || 730, opcoes:prazos(x.prazo_maximo_dias) })}</div></div>
        <div class="n-acoes"><button class="btn solid">Salvar entrada</button></div></form>`}
      ${d.regra?.pode ? gruRegraHtml(d.regra) : ''}
      ${gru.temPapeis && can() ? gruPapelHtml(g, cam, papelDoGrupo(g.id)) : ''}
      ${gruTemArvore() ? `<section class="gru-parte"><div class="gru-barra"><h3>Subgrupos <span>${filhos.length || ''}</span></h3>${can() ? `<button type="button" class="btn ghost mini" onclick="gruEditar(null, ${g.id})">${UI.ic('mais')}Novo subgrupo</button>` : ''}</div>${UI.lista(filhos.map(f => UI.item({ href:gruHref(f), iconeHtml:dirMarca(f), titulo:f.nome, detalhe:dirPlural(gruPessoas(f).length, 'pessoa', 'pessoas') })), '<p class="pes-nada">Nenhum subgrupo.</p>')}</section>` : ''}`;
  },
  historico:(g, d) => d.historico.length ? UI.tempo(d.historico.map(h => ({ icone:'historico', quando:h.em, textoHtml:`<b>${esc(h.autor || 'Portal')}</b>: ${esc(h.texto)}` }))) : '<p class="pes-nada">Nenhum registro.</p>'
};
/* ---------- a inclusão automática (3.1.0) ----------
   Uma regra por grupo. O banco aplica na entrada, na mudança de cargo ou de
   gestão e toda madrugada; quem alguém retirou à mão não volta sozinho. */
const GRU_REGRAS = [['', 'Nenhuma', 'A inclusão é por solicitação ou de pessoa a pessoa.'], ['todos', 'Toda a equipe', 'Quem está na equipe e quem entrar.'], ['novos', 'Quem entrar na equipe', 'Só a partir de agora.'],
  ['gestores', 'Gestores', 'Quem tem pelo menos um liderado.'], ['cargo', 'Por cargo', 'Quem tem um dos cargos escolhidos.'], ['departamento', 'Por departamento', 'Quem é de um dos departamentos escolhidos.']];
const gruRegraHtml = x => `<section class="gru-parte"><div class="gru-barra"><h3>Inclusão automática</h3>${x.aceita ? `<button type="button" class="btn ghost mini" onclick="gruRegra()">${x.regra ? 'Mudar regra' : 'Criar regra'}</button>` : ''}</div>
  ${UI.pares([['Regra', esc(x.texto || (x.aceita ? 'Nenhuma' : 'Não disponível: o grupo concede administração'))], ['Incluídos pela regra', x.regra ? String(x.pela_regra ?? 0) : ''], ['Quem deixar de atender', x.regra && x.regra.tipo !== 'novos' ? x.regra.sai === false ? 'Continua no grupo' : 'Sai do grupo' : '']])}
  ${x.fora?.length ? `<h4 class="n-rot">Retirados à mão</h4>${UI.lista(x.fora.map(p => UI.item({ iconeHtml:pesRetrato(p), titulo:p.nome, fimHtml:`<button type="button" class="btn ghost mini" onclick="gruRegraVoltar(${p.registro}, this)">Incluir de novo</button>` })))}` : ''}</section>`;
function gruRegra(){
  const g = gruPor(gru.sel), x = gru.d.regra, r = x.regra || {}; let vez = 0;
  const marcas = (tipo, l) => `<fieldset class="fld" data-tipo="${tipo}"${r.tipo === tipo ? '' : ' hidden'}><legend class="n-rot">${tipo === 'cargo' ? 'Cargos' : 'Departamentos'}</legend><div class="gru-regra-l">${(l || []).map(c => `<label class="check"><input type="checkbox" value="${esc(c)}"${(r.valores || []).some(v => norm(v) === norm(c)) ? ' checked' : ''}><span>${esc(c)}</span></label>`).join('')}</div></fieldset>`;
  const d = pesForma({ titulo:'Inclusão automática', guia:g.nome, tamanho:'media', botao:'Salvar regra', corpoHtml:UI.opcoes({ nome:'rg-tipo', rotulo:'Quem entra', valor:r.tipo || '', itens:GRU_REGRAS.map(([valor, nome, detalhe]) => ({ valor, nome, detalhe })) }) + marcas('cargo', x.cargos) + marcas('departamento', x.departamentos)
      + `<label class="check pes-check" id="rg-sai-l"><input type="checkbox" id="rg-sai"${r.sai === false ? '' : ' checked'}><span>Retirar quem deixar de atender à regra</span></label><div id="rg-previa" aria-live="polite"></div>`,
    enviar:async (_, bt) => { const z = await pesFazer(bt, 'grupo_regra_salvar', { p:{ grupo_id:g.id, regra:ler(), salvar:true } }, { certo:y => ler() ? `Regra salva${y.mudaram ? `, com ${dirPlural(y.mudaram, 'mudança', 'mudanças')}` : ''}.` : 'Regra desligada. Ninguém saiu do grupo.' }); if (z.ok) await gruReler(); return z.ok; } });
  const f = d.querySelector('form'), tipo = () => f.querySelector('[name="rg-tipo"]:checked')?.value || '';
  const ler = () => tipo() ? { tipo:tipo(), sai:f.querySelector('#rg-sai').checked, ...(['cargo', 'departamento'].includes(tipo()) ? { valores:[...f.querySelectorAll(`[data-tipo="${tipo()}"] input:checked`)].map(c => c.value) } : {}) } : null;
  const nomes = l => l.length > 6 ? `${l.slice(0, 5).map(p => p.nome).join(', ')} e mais ${l.length - 5}` : l.map(p => p.nome).join(', ');
  const previa = async () => {
    const t = tipo(), k = ++vez, el = f.querySelector('#rg-previa'); f.querySelectorAll('[data-tipo]').forEach(e => { e.hidden = e.dataset.tipo !== t; }); f.querySelector('#rg-sai-l').hidden = !t || t === 'novos';
    const v = ler(); if (!v || (v.valores && !v.valores.length)){ el.innerHTML = ''; return; }
    const z = await pesRpc('grupo_regra_salvar', { p:{ grupo_id:g.id, regra:v } }); if (k !== vez || !el.isConnected) return;
    el.innerHTML = !z.ok ? UI.nota('atencao', esc(pesMotivo(z))) : UI.nota('neutra', `<b>${z.entram.length ? `${dirPlural(z.entram.length, 'pessoa entra', 'pessoas entram')} agora` : 'Ninguém entra agora'}${z.saem.length ? `, ${dirPlural(z.saem.length, 'pessoa sai', 'pessoas saem')}` : ''}</b>${z.entram.length ? `<p>Entram: ${esc(nomes(z.entram))}.</p>` : ''}${z.saem.length ? `<p>Saem: ${esc(nomes(z.saem))}.</p>` : ''}`);
  };
  f.addEventListener('change', previa); previa();
}
async function gruRegraVoltar(reg, bt){ const z = await pesFazer(bt, 'grupo_regra_salvar', { p:{ grupo_id:gru.sel, incluir_de_novo:reg } }, { certo:'Pessoa incluída de novo.' }); if (z.ok) gruReler(); }
function gruRecursoMais(bt, i){
  const g = gruPor(gru.sel), x = gru.d.recursos[i];
  NRO.menu(bt, [(x.item.niveis || []).length > 1 && { texto:'Mudar o nível', icone:'editar', fazer:() => dirRecurso({ grupo:g.id, item:x.item.id, nivel:x.nivel, dias:x.dias, depois:gruLer }) },
    { texto:'Retirar do grupo', icone:'fechar', perigo:true, fazer:() => gruRecursoTirar(g, x) }].filter(Boolean), { rotulo:`Ações de ${x.item.nome}` });
}
async function gruRecursoTirar(g, x){
  const n = gru.d.pessoas.length;
  if (!await NRO.perguntar({ titulo:`Retirar ${x.item.nome} de ${g.nome}?`, texto:n ? `${dirPlural(n, 'pessoa perde', 'pessoas perdem')} o acesso recebido pelo grupo.` : '', botao:'Retirar do grupo', perigo:true })) return;
  const r = await pesFazer(null, 'grupo_recurso_salvar', { p:{ grupo_id:g.id, item_id:x.item.id, tirar:true } }, { certo:'Recurso retirado do grupo.' }); if (!r.ok) return;
  gru.perfis = await pesPerfis(true); gruLer();
}
async function gruConectar(){ if (typeof dirConexaoForma !== 'function') await carregarModulo('diretorio-conexoes'); dirConexaoForma({ grupo:gru.sel, depois:gruLer }); }
async function gruPolitica(f){
  const g = gruPor(gru.sel), padrao = +f.querySelector('#gp-padrao').value, maximo = +f.querySelector('#gp-maximo').value || null, entrada = f.querySelector('[name="gp-entrada"]:checked')?.value || gru.d.grupo.entrada;
  if (maximo && padrao > maximo) return UI.erroNoCampo('gp-padrao', 'Escolha um prazo até o máximo.');
  const r = await pesFazer(f.querySelector('.btn'), 'grupo_politica_salvar', { p:{ grupo_id:g.id, entrada, prazo_padrao_dias:padrao, prazo_maximo_dias:maximo } }, { certo:'Entrada do grupo salva.', campos:{ prazo_padrao_dias:'gp-padrao', prazo_maximo_dias:'gp-maximo' } });
  if (r.ok){ g.entrada = entrada; gruLer(); }
}
/* o papel do grupo: quem está nele, ou num de baixo, recebe. Só admin define */
function gruPapelHtml(g, cam, atual){
  const deCima = cam.slice(0, -1).reverse().find(x => papelDoGrupo(x.id));
  return `<section class="gru-parte"><h3>Papel no portal</h3>${souAdmin() ? UI.campo({ id:'gr-papel', rotulo:'Papel de quem está no grupo', valor:atual || '', opcoes:[['', 'Nenhum'], ...GRU_PAPEIS.map(k => [k, PAPEIS[k]])], info:'Depto. de Pessoal: pessoas, contas e grupos. Liderança: todos os módulos e a ficha, sem as ocorrências. Comitê de Seleção: processo seletivo.', extra:{ onchange:`gruPapel(${g.id}, this)` } }) : `<p>${atual ? esc(PAPEIS[atual]) : '<span class="pes-fraco">Nenhum</span>'}</p>`}
    ${deCima ? `<p class="n-ajuda">Pelo grupo ${esc(deCima.nome)}: ${esc(PAPEIS[papelDoGrupo(deCima.id)])}.</p>` : ''}</section>`;
}
async function gruPapel(id, sel){
  const papel = sel.value, n = gruPessoas(gruPor(id)).length;
  if (papel && n && !await NRO.perguntar({ titulo:`Atribuir o papel ${PAPEIS[papel]}?`, texto:`Vale para ${n === 1 ? 'a pessoa que está' : `as ${n} pessoas que estão`} no grupo e para quem entrar.`, botao:'Atribuir papel', confirma:true })) return gruRedetalhar();
  const r = await pesFazer(null, 'grupo_papel_definir', { p:{ grupo_id:id, papel:papel || null } });
  if (r.ok){ state.grupoPapeis = (state.grupoPapeis || []).filter(x => x.grupo_id !== id); if (papel) state.grupoPapeis.push({ grupo_id:id, papel }); toast(papel ? `Papel do grupo: ${PAPEIS[papel]}.` : 'Papel do grupo retirado.'); }
  gruRedetalhar();
}

/* ---------- incluir, renovar e retirar ---------- */
/* candidatos: ativos e em pausa que não estão no grupo pela ficha. Quem já
   está por um subgrupo aparece com o aviso: a inclusão direta segura a pessoa
   aqui se ela sair do subgrupo */
function gruIncluir(){
  const g = gruPor(gru.sel), d0 = gru.d, ja = new Map(gruPessoas(g).filter(p => p.via !== g.nome).map(p => [p.m.registro, p.via])), cands = orgAtivos().filter(m => !(m.grupos || []).includes(g.nome) && (can() || m.registro !== pesEu())).sort(pesPorNome);
  gru.marcados.clear();
  const outros = gru.lista.filter(x => x.id !== g.id && x.ativo !== false).sort(gruOrdem), prazos = dirPrazos(d0.grupo.prazo_maximo_dias, d0.grupo.prazo_padrao_dias);
  const d = pesForma({ titulo:`Incluir pessoas em ${g.nome}`, tamanho:'larga', botao:'Incluir no grupo', classe:'confirma',
    corpoHtml:`<div class="pes-campos"><div>${UI.campo({ id:'gr-busca', rotulo:'Buscar', tipo:'search', exemplo:'Nome, cargo, departamento ou grupo', extra:{ autocomplete:'off' } })}</div><div>${UI.campo({ id:'gr-de', rotulo:'Marcar todos de um grupo', opcoes:[['', 'Escolha'], ...outros.map(x => [x.id, x.nome])] })}</div></div>
      <ul class="gru-sel" id="gr-cands">${cands.map(m => `<li data-busca="${esc(norm([m.nome, m.cargo, m.departamento, ...(m.grupos || [])].filter(Boolean).join(' ')))}"><label><input type="checkbox" value="${m.registro}">${pesRetrato(m)}<span><b>${esc(m.nome)}</b><small>${esc(m.cargo || 'Sem cargo')}${ja.has(m.registro) ? `, já está por ${esc(ja.get(m.registro))}` : ''}</small></span></label></li>`).join('')}</ul>
      <p class="pes-nada" id="gr-nada" hidden>Ninguém com esta busca.</p>
      ${d0.antes ? '' : `<div class="pes-campos"><div>${UI.campo({ id:'gr-dias', rotulo:'Prazo', valor:d0.grupo.prazo_padrao_dias || 365, opcoes:[...(d0.grupo.prazo_maximo_dias ? [] : [['', 'Sem prazo']]), ...prazos.map(n => [n, dirDias(n)])] })}</div><div>${UI.campo({ id:'gr-motivo', rotulo:'Motivo', opcional:true })}</div></div>`}<div id="gr-ganha" aria-live="polite"></div>`,
    enviar:async (f, bt) => {
      const regs = [...gru.marcados]; if (!regs.length){ toast('Escolha ao menos uma pessoa.', true); return false; }
      const r = d0.antes ? await pesFazer(bt, 'grupo_membros_salvar', { p:{ grupo_id:g.id, adicionar:regs } })
        : await pesFazer(bt, 'grupo_incluir', { p:{ grupo_id:g.id, registros:regs, dias:+f.querySelector('#gr-dias').value || null, motivo:f.querySelector('#gr-motivo').value.trim() || null } }, { campos:{ dias:'gr-dias', motivo:'gr-motivo' }, calado:true });
      if (!r.ok){ if (r.status === 'usar_fluxo') toast('Grupo com papel no portal: a inclusão exige solicitação.', true, { rotulo:'Solicitar', fazer:() => { d.close(); location.hash = dirPedir(g); } }); else if (!d0.antes && r.status !== 'invalido') toast(pesMotivo(r), true); return false; }
      const n = r.incluidos ?? r.adicionados ?? regs.length; toast(`${n === 1 ? 'Uma pessoa incluída' : `${n} pessoas incluídas`} em ${g.nome}.`); await gruReler();
    } });
  const q = s => d.querySelector(s), bt = q('.n-acoes .btn:last-child');
  const conta = () => {
    const n = gru.marcados.size, um = n === 1 && pesMembro([...gru.marcados][0]), ef = um ? pesEfeito(um.grupos || [], [...(um.grupos || []), g.nome], gru.perfis) : pesEfeito([], [g.nome], gru.perfis);
    bt.textContent = n ? `Incluir ${n === 1 ? 'uma pessoa' : `${n} pessoas`}` : 'Incluir no grupo'; bt.disabled = !n;
    q('#gr-ganha').innerHTML = !n ? '' : pesEfeitoHtml(ef, 'Nenhuma mudança nos acessos.');
  };
  q('#gr-busca').oninput = ev => { const t = norm(ev.target.value); let n = 0; d.querySelectorAll('#gr-cands>li').forEach(li => { li.hidden = !!t && !li.dataset.busca.includes(t); n += !li.hidden; }); q('#gr-nada').hidden = !!n; };
  q('#gr-cands').onchange = ev => { const r = +ev.target.value; ev.target.checked ? gru.marcados.add(r) : gru.marcados.delete(r); conta(); };
  q('#gr-de').onchange = ev => {
    const o = gruPor(+ev.target.value); if (!o) return; const vem = gruPessoas(o).map(p => p.m.registro).filter(r => cands.some(m => m.registro === r));
    vem.forEach(r => { gru.marcados.add(r); const c = d.querySelector(`#gr-cands input[value="${r}"]`); if (c) c.checked = true; }); ev.target.value = ''; conta();
    toast(vem.length ? `${dirPlural(vem.length, 'pessoa marcada', 'pessoas marcadas')} de ${o.nome}.` : `Todos de ${o.nome} já estão em ${g.nome}.`);
  };
  conta(); q('#gr-busca').focus();
}
function gruRenovar(p){
  const x = gru.d.grupo;
  pesForma({ titulo:`Renovar ${primeiroNome(p.pessoa.nome)} em ${x.nome}`, botao:'Renovar', classe:'confirma', tamanho:'pequena', corpoHtml:UI.campo({ id:'gr-rn', rotulo:'Prazo a partir de hoje', valor:x.prazo_padrao_dias || 365, opcoes:dirPrazos(x.prazo_maximo_dias, x.prazo_padrao_dias).map(n => [n, dirDias(n)]) }),
    enviar:async (f, bt) => { const r = await pesFazer(bt, 'acesso_renovar', { p:{ id:p.acesso_id, dias:+f.querySelector('#gr-rn').value } }, { certo:'Prazo renovado.', campos:{ dias:'gr-rn' } }); if (!r.ok) return false; gruLer(); } });
}
async function gruRetirar(p){
  const g = gruPor(gru.sel), m = pesMembro(p.pessoa.registro) || p.pessoa, eu = m.registro === pesEu(); if (eu && p.acesso_id) return dirSair({ ...p, grupo:gru.d.grupo });
  const depois = (m.grupos || []).filter(n => n !== g.nome), fica = gruposEfetivos({ grupos:depois }), sai = gruCaminho(g).slice(0, -1).map(x => x.nome).filter(n => !fica.has(n));
  const r0 = await NRO.perguntar({ titulo:`Retirar ${primeiroNome(m.nome)} de ${g.nome}?`, textoHtml:`${sai.length ? `Sai também de ${esc(sai.join(', '))}.` : fica.has(g.nome) ? 'Continua no grupo por um subgrupo.' : ''}${pesEfeitoHtml(pesEfeito(m.grupos || [], depois, gru.perfis))}`, botao:'Retirar do grupo', perigo:true, ...(p.acesso_id ? { campoTexto:'Motivo', obrigatorio:true } : {}) }); if (!r0) return;
  const r = p.acesso_id ? await pesFazer(null, 'acesso_revogar', { p:{ id:p.acesso_id, motivo:r0.texto } }, { certo:`${m.nome} saiu de ${g.nome}.` }) : await pesFazer(null, 'grupo_membros_salvar', { p:{ grupo_id:g.id, remover:[m.registro] } }, { certo:`${m.nome} saiu de ${g.nome}.` });
  if (r.ok) await gruReler();
}

/* ---------- criar, editar e juntar ---------- */
/* o prefixo sai do fim do nome, sem o NRO: NRO_PROJECT_NEBULA vira NEB. Só enquanto ninguém digitou */
function gruSugerir(nome, id){
  const base = (String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[\s_\-.]+/).filter(p => p && p.toUpperCase() !== 'NRO').pop() || '').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
  if (base.length < 2) return ''; let t = base, n = 1; while (gru.lista.some(o => o.id !== id && o.prefixo === t)) t = base + (++n); return t;
}
function gruRespHtml(){
  const l = gru.resp.map(pesMembro).filter(Boolean), fora = orgAtivos().filter(m => !gru.resp.includes(m.registro)).sort(pesPorNome);
  return `<div class="pills-ed">${l.map(m => `<span class="pill-ed">${esc(m.nome)}<button type="button" aria-label="Retirar ${esc(m.nome)}" data-tira="${m.registro}">${UI.ic('fechar')}</button></span>`).join('')}</div><select id="gr-rp" aria-label="Incluir responsável"><option value="">${l.length ? 'Incluir outra pessoa' : 'Escolha'}</option>${fora.map(m => `<option value="${m.registro}">${esc(m.nome)}</option>`).join('')}</select>`;
}
function gruEditar(id, pai){
  const g = gruPor(id) || { nome:'', prefixo:'', reservado:false, ativo:true, quadro:true, pai_id:pai ?? null, responsaveis:[] }, arv = gruTemArvore() || !gru.lista.length, fora = id ? gruAbaixo(id) : new Set();
  gru.resp = [...(g.responsaveis || [])];
  const d = pesForma({ titulo:id ? `Editar ${g.nome}` : pai ? `Novo subgrupo de ${gruPor(pai).nome}` : 'Novo grupo', tamanho:'larga', botao:id ? 'Salvar' : 'Criar grupo',
    corpoHtml:`<div class="pes-campos"><div class="todo">${UI.campo({ id:'gr-nome', rotulo:'Nome', valor:g.nome, exemplo:'NRO_PROJECT_NEBULA', info:id ? 'O nome novo entra na ficha de quem está no grupo.' : '' })}</div>
        <div>${UI.campo({ id:'gr-pref', rotulo:'Prefixo do código', valor:g.prefixo, exemplo:'NEB', ajuda:'De 2 a 6 letras ou números.', info:'Abre o código das atividades: NEB-14. As antigas mantêm o código.', extra:{ maxlength:6, autocapitalize:'characters', 'data-codigo':true } })}</div><div>${UI.campo({ id:'gr-ordem', rotulo:'Ordem na lista', tipo:'number', valor:g.ordem ?? 0 })}</div>
        ${arv ? `<div class="todo">${UI.campo({ id:'gr-pai', rotulo:'Grupo acima', valor:g.pai_id ?? '', opcoes:[['', 'Nenhum'], ...gru.lista.filter(x => !fora.has(x.id)).sort(gruOrdem).map(x => [x.id, gruCaminho(x).map(y => y.nome).join(', ')])], info:'Quem está neste grupo passa a estar também no de cima.' })}</div>
        <div class="todo">${UI.campo({ id:'gr-desc', rotulo:'Descrição', valor:g.descricao || '', linhas:2, opcional:true })}</div>` : ''}</div>
      ${arv ? `<label class="check pes-check"><input type="checkbox" id="gr-quadro" ${g.quadro !== false ? 'checked' : ''}><span><b>Quadro de atividades</b><small>Sem ele, o grupo serve só para conceder acesso.</small></span></label>` : ''}
      <label class="check pes-check" id="gr-vis"${g.quadro === false ? ' hidden' : ''}><input type="checkbox" id="gr-res" ${g.reservado ? 'checked' : ''}><span><b>Quadro fechado</b><small>Atividades visíveis só para o grupo e para quem receber acesso.</small></span></label>
      ${arv ? `<div class="fld"><label for="gr-rp">Responsáveis</label><div id="gr-resp">${gruRespHtml()}</div></div>` : ''}
      ${id ? UI.campo({ id:'gr-ativo', rotulo:'Situação', valor:g.ativo === false ? 'nao' : 'sim', opcoes:[['sim', 'Ativo'], ['nao', 'Inativo']] }) : ''}`,
    enviar:(f, bt) => gruSalvar(f, bt, id, arv) });
  const q = s => d.querySelector(s), pf = q('#gr-pref');
  pf.oninput = () => { pf.dataset.mexido = 1; }; if (!id) q('#gr-nome').oninput = ev => { if (!pf.dataset.mexido) pf.value = gruSugerir(ev.target.value, null); };
  if (!arv) return;
  q('#gr-quadro').onchange = ev => { q('#gr-vis').hidden = !ev.target.checked; };
  q('#gr-resp').addEventListener('change', ev => { const r = +ev.target.value; if (r) gru.resp.push(r); q('#gr-resp').innerHTML = gruRespHtml(); q('#gr-rp').focus(); });
  q('#gr-resp').addEventListener('click', ev => { const b = ev.target.closest('[data-tira]'); if (!b) return; gru.resp = gru.resp.filter(x => x !== +b.dataset.tira); q('#gr-resp').innerHTML = gruRespHtml(); q('#gr-rp').focus(); });
}
async function gruSalvar(f, bt, id, arv){
  const v = s => f.querySelector(s)?.value.trim() ?? '', p = { id:id ?? null, nome:v('#gr-nome'), prefixo:v('#gr-pref').toUpperCase(), ordem:parseInt(v('#gr-ordem'), 10) || 0, reservado:f.querySelector('#gr-res').checked };
  if (id) p.ativo = v('#gr-ativo') === 'sim';
  if (!p.nome){ UI.erroNoCampo('gr-nome', 'Informe o nome.'); return false; }
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(p.prefixo)){ UI.erroNoCampo('gr-pref', 'Use de 2 a 6 letras ou números, a primeira uma letra.'); return false; }
  const r = await pesFazer(bt, 'grupo_salvar', { p }, { campos:{ nome:'gr-nome', prefixo:'gr-pref' }, calado:true });
  if (r.status === 'duplicado'){ UI.erroNoCampo(r.campo === 'nome' ? 'gr-nome' : 'gr-pref', `Já existe outro grupo com este ${r.campo === 'nome' ? 'nome' : 'prefixo'}.`); return false; }
  if (!r.ok){ if (r.status !== 'invalido') toast(pesMotivo(r), true); return false; }
  if (arv){
    const e = await pesFazer(bt, 'grupo_estrutura_salvar', { p:{ id:r.id, pai_id:v('#gr-pai') ? +v('#gr-pai') : null, quadro:f.querySelector('#gr-quadro').checked, descricao:v('#gr-desc'), responsaveis:gru.resp } }, { calado:true });
    if (e.status === 'ciclo'){ UI.erroNoCampo('gr-pai', 'Este grupo está abaixo do que você edita.'); return false; }
    if (!e.ok){ toast(e.status === 'falta' ? 'Nome salvo. Posição na árvore indisponível até a atualização do banco.' : 'Grupo salvo, sem a posição na árvore.', true); }
  }
  toast(r.renomeados ? `Grupo salvo, com ${r.renomeados === 1 ? 'uma ficha atualizada' : `${r.renomeados} fichas atualizadas`}.` : id ? 'Grupo salvo.' : 'Grupo criado.');
  await Promise.all([gruCarregar(), pesReler(), carregarGrupos()]); gru.sel = r.id;
  const g = gruPor(r.id); if (g && location.hash !== gruHref(g)) location.hash = gruHref(g); else gruDesenhar();
}
function gruFundir(id){
  const g = gruPor(id), filhos = gruFilhos(id), pai = gruPor(g.pai_id);
  pesForma({ titulo:`Unir ${g.nome} a outro grupo`, guia:`Atividades e pessoas passam para o grupo escolhido, com códigos novos. ${g.nome} deixa de existir.`, botao:'Unir grupos', classe:'perigo',
    corpoHtml:`${UI.campo({ id:'fu-alvo', rotulo:'Grupo que fica', opcoes:[['', 'Escolha'], ...gru.lista.filter(x => x.id !== id).sort(gruOrdem).map(x => [x.id, `${x.nome} (${x.prefixo})`])] })}
      ${filhos.length ? UI.nota('neutra', `<p>Subgrupos que passam para ${pai ? esc(pai.nome) : 'a raiz'}: ${esc(filhos.map(f => f.nome).join(', '))}.</p>`) : ''}
      ${UI.nota('atencao', `<b>Esta ação não se desfaz.</b><p>Os códigos ${esc(g.prefixo)} ficam só no histórico das atividades.</p>`)}`,
    enviar:async (f, bt) => {
      const para = +f.querySelector('#fu-alvo').value; if (!para){ UI.erroNoCampo('fu-alvo', 'Escolha o grupo.'); return false; }
      const r = await pesFazer(bt, 'grupo_fundir', { p:{ de:id, para } }, { certo:x => `${dirPlural(x.atividades, 'atividade', 'atividades')} e ${dirPlural(x.pessoas, 'pessoa', 'pessoas')} em ${x.nome}.` }); if (!r.ok) return false;
      await Promise.all([gruCarregar(), pesReler(), carregarGrupos()]); gru.sel = para; const n = gruPor(para); if (n && location.hash !== gruHref(n)) location.hash = gruHref(n); else gruDesenhar();
    } });
}

/* ---------- acesso ao quadro ---------- */
function gruQuemVe(id){
  const g = gruPor(id), corpo = () => {
    const dentro = gruPessoas(g), ids = new Set(dentro.map(p => p.m.registro)), conc = gru.acessos.filter(x => x.grupo_id === id), fora = orgAtivos().filter(m => !ids.has(m.registro) && !conc.some(c => c.registro === m.registro)).sort(pesPorNome);
    return `<h3>Acesso ao quadro de ${esc(g.nome)}</h3><p>${g.reservado ? 'Quadro fechado: leitura só para o grupo e para a lista.' : 'Quadro aberto: leitura para toda a equipe.'}</p>
      <section class="org-parte"><h3>De fora do grupo <span>${conc.length || ''}</span></h3><div id="ac-lista">${UI.lista(conc.map(c => { const m = pesMembro(c.registro) || { nome:`Registro ${c.registro}` }; return UI.item({ iconeHtml:pesRetrato(m), titulo:m.nome, detalhe:m.cargo || '', fimHtml:`<select aria-label="Nível de ${esc(m.nome)}" onchange="gruAcesso(${c.registro}, this.value)">${GRU_NIVEIS.map(([k, t]) => `<option value="${k}"${c.nivel === k ? ' selected' : ''}>${t}</option>`).join('')}</select><button type="button" class="n-bic" aria-label="Revogar o acesso de ${esc(m.nome)}" onclick="gruAcesso(${c.registro}, 'nenhum')">${UI.ic('fechar')}</button>` }); }), '<p class="pes-nada">Nenhum acesso concedido.</p>')}</div></section>
      <section class="org-parte"><h3>Conceder acesso</h3><div class="pes-campos"><div>${UI.campo({ id:'ac-quem', rotulo:'Pessoa', opcoes:[['', 'Escolha'], ...fora.map(m => [m.registro, m.nome])] })}</div><div>${UI.campo({ id:'ac-nivel', rotulo:'Nível', opcoes:GRU_NIVEIS.map(([k, t, d]) => [k, `${t}: ${d}`]) })}</div></div></section>
      <section class="org-parte"><h3>No grupo <span>${dentro.length}</span></h3><p class="pes-fraco">${esc(dentro.map(p => pesCurto(p.m)).join(', ')) || 'Nenhuma pessoa.'}</p></section>
      <div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button><button type="button" class="btn solid" id="ac-btn" onclick="gruDarAcesso()">Conceder acesso</button></div>`;
  };
  gru.veId = id; gru.veCorpo = corpo; gru.veD = NRO.janela(corpo(), { tamanho:'larga', aoFechar:() => { gru.veD = null; } });
}
function gruDarAcesso(){ const r = +$('#ac-quem').value; if (!r) return UI.erroNoCampo('ac-quem', 'Escolha a pessoa.'); return gruAcesso(r, $('#ac-nivel').value); }
async function gruAcesso(registro, nivel){
  const r = await pesFazer($('#ac-btn'), 'grupo_acesso_salvar', { p:{ grupo_id:gru.veId, registro, nivel } }, { certo:nivel === 'nenhum' ? 'Acesso ao quadro revogado.' : 'Acesso ao quadro salvo.' }); if (!r.ok) return;
  const a = await sb.from('grupo_acessos').select('*'); if (!a.error) gru.acessos = a.data || [];
  if (gru.veD?.open) gru.veD.innerHTML = gru.veCorpo();
}

registrarBusca({ fonte:'grupos-pessoas', rotulo:'Grupos', buscar:t => filtrarSimples((state.grupos || []).map(g => ({ codigo:g.prefixo, titulo:g.nome, sub:gruposAcima(g).slice(1).map(x => x.nome).join(', '), href:dirHref(g) })), t, 5) });
