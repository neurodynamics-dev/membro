/* ============================================================
   ARQUIVOS · QUEM ENTRA
   Em cada pasta: quem tem acesso, o que pode, por quê e como pedir.

   Pasta de emissor e de série: ninguém recebe acesso a uma delas. O acesso
   sai das regras do banco (doc_pode_ler, doc_pode_editar e doc_pode_revisar),
   que olham a classe da série e os grupos da pessoa; aqui se faz a mesma conta
   com o que a tela já tem. Quem decide é sempre o banco.
   Pasta do Drive: é um item do catálogo de Acessos (tipo 'pasta'), com nível,
   motivo e prazo por pessoa. A lista de gente só vem para quem cuida dela.
   Pedir passa pelos Pedidos.

     #/arquivos/<PES>[/<SN>]/acesso    #/arquivos/pasta/<chave>
   ============================================================ */

/* o que cada um pode, do menor para o maior: o número é a ordem */
const arqPode = p => p.cuida ? [5, 'Administra'] : p.envia && p.revisa ? [4, 'Envia e revisa'] : p.envia ? [3, 'Envia versões'] : p.revisa ? [2, 'Revisa'] : [1, 'Lê'];
const ARQ_PODE_FRASE = { 5:'Lê tudo, configura as séries e aprova o que não tem grupo revisor.', 4:'Lê, cria PNs, envia versões e aprova as dos outros.', 3:'Lê, cria PNs e envia versões. Quem aprova é o grupo revisor.', 2:'Lê e decide sobre as versões novas.', 1:'Abre e baixa o que está em vigor.' };

/* a conta de uma pessoa sobre um conjunto de arquivos */
function arqAcessoDaPessoa(m, linhas, admin){
  const meus = gruposEfetivos(m), nome = arqGrupoNome, tem = id => id != null && !!nome(id) && meus.has(nome(id)), pmo = (state.grupos || []).find(g => g.chave === 'pmo');
  const via = id => { const n = nome(id), v = viaDoGrupo(m, n); return v && v !== n ? `Grupo ${n}, por ${v}` : `Grupo ${n}`; };
  const p = { pessoa:m, le:0, envia:0, revisa:0, cuida:false, motivos:new Map(), codigos:new Set() };
  const porque = (texto, tipo, r) => { const x = p.motivos.get(texto) || p.motivos.set(texto, { texto, tipo, n:0 }).get(texto); x.n++; p.codigos.add(r.codigo); };
  const noPmo = !!pmo && tem(pmo.id);
  p.cuida = noPmo || !!admin;
  for (const r of linhas){
    const emi = arqEmissor(r.prefixo), pj = arqProjeto(r.projeto_id), autor = r.autor != null && r.autor === m.registro, revisor = tem(r.grupo_revisor), leitura = (r.grupos_leitura || []).filter(tem);
    const doEmissor = tem(emi?.grupo_id), doProjeto = tem(pj?.grupo_id), aberto = r.classe === 'publico', controlado = r.classe === 'controlado';
    if (p.cuida){ p.le++; p.envia++; if (!r.grupo_revisor || revisor) p.revisa++; porque(noPmo ? `${via(pmo.id)}, que administra a documentação` : 'Administração do portal', noPmo ? 'grupo' : 'papel', r); continue; }
    const le = aberto || autor || revisor || leitura.length || (controlado && (doEmissor || doProjeto));
    if (!le) continue;
    p.le++;
    if (autor || doEmissor || doProjeto) p.envia++;
    if (r.grupo_revisor ? revisor : false) p.revisa++;
    if (doEmissor && (aberto || controlado || leitura.length || revisor || autor)) porque(`${via(emi.grupo_id)}, responsável pela pasta`, 'grupo', r);
    if (doProjeto) porque(`Equipe do projeto ${pj.nome}`, 'projeto', r);
    if (revisor) porque(`${via(r.grupo_revisor)}, que revisa`, 'grupo', r);
    leitura.filter(g => g !== emi?.grupo_id).forEach(g => porque(`${via(g)}, com leitura`, 'grupo', r));
    if (autor) porque('Direto, autor do arquivo', 'direto', r);
  }
  return p;
}
const arqEscopo = (pref, sn, r) => r ? [r] : arq.rol.filter(x => x.prefixo === pref && (sn == null || x.sn === sn));
const arqNaEquipe = m => ['Ativo', 'Em pausa / avaliação'].includes(m.status);
/* só quem tem algo além do que toda a equipe já lê */
const arqQuemPode = linhas => (state.membros || []).filter(arqNaEquipe).map(m => arqAcessoDaPessoa(m, linhas)).filter(p => p.motivos.size);
const arqEuPosso = linhas => { const m = arqEu(); return m || souAdmin() ? arqAcessoDaPessoa(m || { grupos:[] }, linhas, souAdmin()) : null; };
/* de quem é o acesso, para a lista e para o pedido */
function arqClasses(linhas){
  const s = new Map(); linhas.forEach(r => s.set(r.serie_id, r.classe));
  const n = c => [...s.values()].filter(x => x === c).length;
  return { series:s.size, publico:n('publico'), controlado:n('controlado'), confidencial:n('confidencial') };
}
function arqClasseFrase(linhas, r){
  const c = arqClasses(linhas); if (r || c.series === 1) return `${ARQ_CLASSES[linhas[0].classe][0]}: ${ARQ_CLASSES[linhas[0].classe][1]}.`;
  const x = [[c.publico, 'pública, que toda a equipe lê', 'públicas, que toda a equipe lê'], [c.controlado, 'controlada', 'controladas'], [c.confidencial, 'confidencial', 'confidenciais']].filter(y => y[0]);
  return `${arqConta(c.series, 'série', 'séries')}: ${x.map(([n, um, muitos]) => `${n} ${n === 1 ? um : muitos}`).join('; ')}.`;
}

/* ---------- pedir ----------
   O que falta é entrar num grupo: quem põe é quem responde por ele ou o
   Depto. de Pessoal. O pedido já sai dizendo qual. */
function arqPedir(pref, sn, linhas){
  const e = arqEmissor(pref), g = grupoPorId(e?.grupo_id), cab = sn != null ? linhas.find(r => r.pn == null) || linhas[0] : null, onde = cab ? `${cab.codigo} ${arqTitulo(cab.serie_titulo || cab.titulo)}` : `NRO-${pref} ${arqCurto(e?.nome)}`;
  const descricao = `Pasta em Arquivos: ${onde}.${g ? ` Grupo responsável: ${g.nome}.` : ''}\nMotivo: `;
  return { href:`#/pedidos/novo/outro?texto=${encodeURIComponent('Acesso à pasta ' + onde)}&descricao=${encodeURIComponent(descricao)}`, grupo:g, resp:(g?.responsaveis || []).map(x => (state.membros || []).find(m => m.registro === x)).filter(Boolean) };
}
function arqComoPedir(pref, sn, linhas, eu){
  const p = arqPedir(pref, sn, linhas), [n] = eu ? arqPode(eu) : [0];
  if (n >= 3 && eu.le === linhas.length) return '';
  const quem = p.grupo ? `Grupo ${p.grupo.nome}${p.resp.length ? `, com ${p.resp.map(m => m.nome).join(', ')}` : ''}.` : 'Pasta sem grupo responsável.';
  return `<p class="n-ajuda">${esc(quem)}</p>
    <div class="n-acoes"><a class="btn ghost" href="${esc(p.href)}">Solicitar acesso</a></div>`;
}

/* ---------- ao lado da pasta e da ficha ---------- */
function arqVoceHtml(eu, linhas, nada){
  if (!eu || !eu.le) return `<div class="n-miolo arq-voce"><small>Você</small><b>Sem acesso ao conteúdo</b>${nada ? `<span>${nada}</span>` : ''}</div>`;
  const [n, nome] = arqPode(eu), motivos = [...eu.motivos.values()].map(x => x.texto), parcial = eu.le < linhas.length;
  return `<div class="n-miolo arq-voce"><small>Você</small><b>${nome}${parcial ? `, em ${eu.le} de ${linhas.length} arquivos` : ''}</b><span>${esc(motivos.length ? motivos.join('. ') : 'Leitura de toda a equipe')}.</span></div>`;
}
function arqAcessoLado(pref, sn, r){
  const linhas = arqEscopo(pref, sn, r), eu = arqEuPosso(linhas), gente = arqQuemPode(linhas), href = `#/arquivos/${pref}${sn != null ? '/' + arqSnPasta(sn) : ''}/acesso`;
  if (!linhas.length) return UI.secao({ titulo:'Acesso', corpoHtml:'<p class="n-ajuda">Pasta vazia.</p>' });
  const faixas = [[p => p.cuida, 'Administram'], [p => !p.cuida && p.envia, 'Enviam versões'], [p => !p.cuida && p.revisa, 'Revisam'], [p => !p.cuida && !p.envia && !p.revisa, 'Leem o que não é público']];
  const todos = arqClasses(linhas).publico > 0;
  return UI.secao({ titulo:'Acesso', corpoHtml:arqVoceHtml(eu, linhas)
    + `<ul class="arq-faixas">${todos ? `<li><span>Toda a equipe</span><b>Lê${arqClasses(linhas).series > arqClasses(linhas).publico ? ' o que é público' : ''}</b></li>` : ''}${faixas.map(([f, nome]) => { const l = gente.filter(f); return l.length ? `<li><span>${nome}</span>${UI.pessoas(l.map(p => p.pessoa), 4)}</li>` : ''; }).join('')}</ul>
    <a class="arq-liga" href="${href}">Acesso por pessoa</a>` + arqComoPedir(pref, sn, linhas, eu) });
}

/* ============================================================
   A PÁGINA: pessoa por pessoa
   ============================================================ */
function arqQuemEntra(pref, sn){
  const e = arqEmissor(pref), linhas = arqEscopo(pref, sn), cab = sn != null ? linhas.find(r => r.pn == null) : null;
  if (sn != null && !cab){ history.replaceState(null, '', location.pathname + '#/arquivos/' + pref); return arqPastas(pref); }
  const gente = arqQuemPode(linhas), eu = arqEuPosso(linhas), onde = cab ? arqTitulo(cab.serie_titulo) : arqCurto(e.nome), total = linhas.length;
  /* a série de um arquivo só não tem pasta: volta para a ficha */
  const trilha = cab && !cab.multiplo ? [...arqTrilha(e, null, cab.codigo).slice(0, 2), [cab.codigo, '#/arquivos/' + cab.codigo], ['Acesso']] : arqTrilha(e, cab, 'Acesso');
  $('#main').innerHTML = UI.cab({ trilha, titulo:`Acesso a ${onde}`, guia:total ? arqClasseFrase(linhas) : 'Pasta vazia.' })
    + `<div class="n-objeto"><div>${UI.tabela({ id:'arq-gente', rotulo:`Acesso a ${onde}`, linhas:gente, chave:p => String(p.pessoa.registro), nomeDe:p => p.pessoa.nome, lembrar:false, conta:['pessoa', 'pessoas'], ordem:['pode', -1],
        busca:gente.length > 6 ? { exemplo:'Buscar pessoa', texto:p => `${p.pessoa.nome} ${p.pessoa.cargo || ''}` } : null,
        filtros:gente.length > 6 ? [{ chave:'pode', nome:'Nível', opcoes:[...new Map(gente.map(p => arqPode(p))).entries()].sort((a, b) => b[0] - a[0]).map(([k, v]) => [String(k), v]), valor:p => String(arqPode(p)[0]) },
          { chave:'porque', nome:'Origem', opcoes:[['grupo', 'Pelo grupo'], ['projeto', 'Pelo projeto'], ['direto', 'Direto']].filter(([k]) => gente.some(p => [...p.motivos.values()].some(x => x.tipo === k))), valor:p => [...p.motivos.values()].map(x => x.tipo) }] : [],
        href:p => '#/pessoas/' + p.pessoa.registro,
        colunas:[
          { chave:'nome', nome:'Pessoa', cel:'nome', valor:p => p.pessoa.nome, html:p => UI.pessoa(p.pessoa) },
          { chave:'pode', nome:'Nível', cel:'rot', valor:p => arqPode(p)[0], html:p => `<span class="n-medida">${arqPode(p)[1]}</span>` },
          { chave:'porque', nome:'Origem', cel:'rot', valor:p => [...p.motivos.keys()].join('. '), html:p => `<span class="arq-porque">${[...p.motivos.values()].map(x => `<span>${esc(x.texto)}</span>`).join('')}</span>` },
          ...(total > 1 ? [{ chave:'onde', nome:'Arquivos', largura:'132px', cel:'rot', valor:p => p.codigos.size, html:p => p.codigos.size === total ? '<span class="dim">Em tudo</span>' : p.codigos.size === 1 ? `<span class="cod">${esc([...p.codigos][0])}</span>` : `<span title="${esc([...p.codigos].join(', '))}">${p.codigos.size} de ${total} arquivos</span>` }] : [])],
        vazio:{ titulo:'Nenhum acesso além da leitura comum.' } })}</div>
      <aside class="n-lateral">${UI.secao({ titulo:'Seu acesso', corpoHtml:arqVoceHtml(eu, linhas) + arqComoPedir(pref, sn, linhas, eu) })}
        ${UI.secao({ titulo:'Níveis', info:'Contas de administração do portal leem e alteram tudo, mesmo fora desta lista.', corpoHtml:`<dl class="arq-niveis">${[[1, 'Lê'], [2, 'Revisa'], [3, 'Envia versões'], [5, 'Administra']].map(([k, t]) => `<div><dt>${t}</dt><dd>${ARQ_PODE_FRASE[k]}</dd></div>`).join('')}</dl>${docGestor() ? `<div class="n-acoes"><a class="btn ghost" href="#/arquivos/config/${cab ? 'serie-' + cab.codigo : 'emissores'}">Configurar acesso</a></div>` : ''}` })}</aside></div>`;
}

/* ============================================================
   AS PASTAS DO DRIVE
   ============================================================ */
const arqDriveHref = s => '#/arquivos/pasta/' + encodeURIComponent(s.chave || s.id);
const arqPedirItem = i => i.rota || `#/pedidos/novo/acesso/${encodeURIComponent(i.chave || i.id)}`;
async function arqRpc(nome, args){
  const r = await sb.rpc(nome, args).then(x => x, e => ({ error:e || {} }));
  return r.error ? { ok:false, status:caixaFaltaFuncao(r.error) ? 'falta' : 'erro' } : { ...(r.data || {}), ok:r.data?.status === 'ok', status:r.data?.status || 'erro' };
}
async function arqPastasDoDrive(vez){
  const r = await arqRpc('sistemas_lista'), el = $('#arq-drive'); if (!el || !arqAqui(vez)) return;
  if (!r.ok){ if (r.status === 'erro') el.innerHTML = UI.nota('atencao', 'As pastas do Drive não carregaram. Recarregue a página.'); return; }
  const l = (r.sistemas || []).filter(s => s.tipo === 'pasta' && s.ativo !== false); if (!l.length) return;
  el.innerHTML = UI.secao({ titulo:'Pastas do Drive', acaoHtml:'<a href="#/acessos">Meus acessos</a>', corpoHtml:UI.lista(l.map(s => UI.item({ href:arqDriveHref(s), iconeHtml:UI.quadro(s.sensibilidade === 'restrito' ? 'cadeado' : 'pasta'), titulo:s.nome, detalhe:[s.descricao, s.dono ? `responsável: ${s.dono.nome}` : 'sem responsável'].filter(Boolean).join('; '),
    fimHtml:(s.tenho ? (s.tenho.situacao === 'preparando' ? UI.estado('andamento3', 'Em preparo') : `<span class="n-tag">${esc(s.tenho.nivel_nome || 'Entra')}</span>`) : s.pedido_aberto ? UI.estado('andamento1', 'Solicitação em curso') : '<span class="dim">Sem acesso</span>') + UI.ic('ir', 'n-seta') }))) });
}
/* por que a pessoa tem: o grupo, o pedido ou quem deu direto */
function arqOrigem(a){
  if (a.grupo) return `Grupo ${esc(a.grupo.nome)}`;
  if (a.pedido) return `Solicitação <a class="arq-liga" href="#/pedidos/${esc(a.pedido)}">${esc(a.pedido)}</a>`;
  return a.concedido_por?.nome ? `Direto, por ${esc(a.concedido_por.nome)}` : esc(a.origem_nome || 'Direto');
}
async function arqPastaDoDrive(chave){
  const vez = arq.vez;
  $('#main').innerHTML = UI.cab({ trilha:[['Arquivos', '#/arquivos'], ['Pasta do Drive']], titulo:'Pasta do Drive' }) + UI.esqueleto(4);
  const r = await arqRpc('sistema_ver', { p_chave:decodeURIComponent(chave) }); if (!arqAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = UI.cab({ voltar:['Arquivos', '#/arquivos'], titulo:'Pasta do Drive' }) + (r.status === 'nao_encontrado' || r.status === 'falta'
      ? UI.vazio({ titulo:'Pasta não encontrada.', acaoHtml:'<a class="btn ghost" href="#/arquivos">Ver as pastas</a>' }) : UI.nota('erro', 'A pasta não carregou. Recarregue a página.')); return; }
  const i = r.item, eu = r.tenho, niveis = i.niveis || [], ordem = k => niveis.findIndex(n => n.chave === k) + 1, medida = (k, t) => niveis.length > 1 && ordem(k) ? UI.medida(ordem(k), niveis.length, t || k) : `<span class="n-medida">${esc(t || k || 'Entra')}</span>`;
  const gente = r.gere ? [...(r.pessoas || []).map(a => ({ ...a, k:'p' + a.id })), ...(r.pelo_grupo || []).map(a => ({ ...a, k:'g' + a.pessoa.registro }))] : null, abre = eu?.situacao === 'ativo' && i.url && linkSeguro(i.url);
  const pedir = r.pedido_aberto ? `<a class="btn ghost" href="#/pedidos/${esc(r.pedido_aberto)}">Ver solicitação</a>` : `<a class="btn ${eu ? 'ghost' : 'solid'}" href="${esc(arqPedirItem(i))}">${eu ? 'Solicitar outro nível' : 'Solicitar acesso'}</a>`;
  $('#main').innerHTML = UI.cab({ trilha:[['Arquivos', '#/arquivos'], [i.nome]], titulo:i.nome, guia:i.descricao, acoes:[pedir, r.gere ? `<a class="btn ghost" href="#/acessos/sistemas/${esc(i.chave)}">Gerenciar acessos</a>` : '', abre ? `<a class="btn solid" href="${esc(i.url)}" target="_blank" rel="noopener">${UI.ic('abrir-fora')}Abrir no Drive</a>` : ''],
      meta:['<span class="n-tag">Pasta do Drive</span>', i.dono ? `<span>Responsável: ${esc(i.dono.nome)}</span>` : UI.estado('vencido', 'Sem responsável')] })
    + `<div class="n-objeto"><div>${gente ? UI.tabela({ id:'arq-gente-drive', rotulo:`Acesso a ${i.nome}`, linhas:gente, chave:a => a.k, nomeDe:a => a.pessoa.nome, lembrar:false, conta:['pessoa', 'pessoas'], ordem:['nome', 1], href:a => '#/pessoas/' + a.pessoa.registro,
        busca:gente.length > 6 ? { exemplo:'Buscar pessoa', texto:a => `${a.pessoa.nome} ${a.pessoa.cargo || ''}` } : null,
        filtros:gente.length > 6 && niveis.length > 1 ? [{ chave:'nivel', nome:'Nível', opcoes:niveis.map(n => [n.chave, n.nome]), valor:a => a.nivel }] : [],
        colunas:[{ chave:'nome', nome:'Pessoa', cel:'nome', valor:a => a.pessoa.nome, html:a => UI.pessoa(a.pessoa) }, { chave:'nivel', nome:'Nível', cel:'rot', valor:a => ordem(a.nivel), html:a => a.situacao === 'preparando' ? UI.estado('andamento3', 'Em preparo') : a.situacao === 'suspenso' ? UI.estado('espera', 'Suspenso') : medida(a.nivel, a.nivel_nome) },
          { chave:'porque', nome:'Origem', cel:'rot', valor:a => a.grupo?.nome || a.pedido || '', html:a => `<span class="arq-porque"><span>${arqOrigem(a)}</span></span>` }, { chave:'ate', nome:'Prazo', cel:'rot', valor:a => a.vence_em || null, html:a => a.vence_em ? esc(UI.prazo(a.vence_em)) : `<span class="dim">${a.grupo ? 'Enquanto estiver no grupo' : 'Sem prazo'}</span>` }],
        vazio:{ titulo:'Nenhuma pessoa com acesso.' } })
      : UI.secao({ titulo:'Acesso', info:'A lista de pessoas aparece só para o responsável pela pasta.', corpoHtml:`${i.dono ? UI.lista([UI.item({ href:'#/pessoas/' + i.dono.registro, iconeHtml:UI.retrato(i.dono), titulo:i.dono.nome, detalhe:'Responsável pela pasta', fimHtml:UI.ic('ir', 'n-seta') })]) : '<p class="n-ajuda">Pasta sem responsável.</p>'}` })}</div>
      <aside class="n-lateral">${UI.secao({ titulo:'Seu acesso', corpoHtml:`<div class="n-miolo arq-voce"><small>Você</small><b>${eu ? (eu.situacao === 'preparando' ? 'Aprovado, falta liberar' : esc(eu.nivel_nome || 'Entra')) : r.pedido_aberto ? 'Solicitação em curso' : 'Sem acesso'}</b>
          <span>${eu ? `${arqOrigem(eu)}. ${eu.vence_em ? esc(UI.prazo(eu.vence_em).replace(/^./, c => c.toUpperCase())) : 'Sem prazo'}.` : r.pedido_aberto ? 'Aguarda a decisão do responsável.' : ''}</span></div>` })}
        ${niveis.length ? UI.secao({ titulo:'Níveis', corpoHtml:`<dl class="arq-niveis">${niveis.map((n, k) => `<div><dt>${niveis.length > 1 ? UI.medida(k + 1, niveis.length, n.nome) : esc(n.nome)}</dt><dd>${esc(n.descricao || '')}</dd></div>`).join('')}</dl>` }) : ''}</aside></div>`;
}
