/* ============================================================
   PROJETOS
   Um projeto é uma equipe e uma lista de arquivos. A equipe é um grupo,
   dentro de NRO_PROJECTS: quem entra nela entra também lá. Um membro dela
   é o supervisor e cuida de quem está. Os arquivos seguem o padrão de
   projeto (Arquivos, Configurações): o PMO põe uma série no padrão e todo
   projeto passa a tê-la. O plano (cronograma, horas, riscos) mora na
   plataforma Projects, no endereço com o mesmo código.

     #/projetos                    a carteira
     #/projetos/novo               a carteira, com o projeto novo aberto
     #/projetos/<CÓDIGO>           o projeto: os trabalhos, a equipe, os
                                   arquivos e a página dele no site (mod-site.js)
     #/projetos/<CÓDIGO>/arquivos  os arquivos do projeto (mod-arquivos.js)
     #/projetos/trabalhos, /alocacao e /TRB-5[/quadro|documentos]
                                   mod-trabalhos.js, que desce aqui
     #/projetos/objetivos          mod-okrs.js, pelo roteador

   Precisa da migração db/v20_projetos_arquivos.sql.
   ============================================================ */

const projetosM = { lista:[], arquivos:[], padrao:[], erro:null, ver:null, status:'ativo', vez:0, novo:null, equipe:null };
const STATUS_PROJETO = { ativo:['Ativo', 'andamento'], pausado:['Pausado', 'espera'], encerrado:['Encerrado', 'cancelado'] };
const PJ_TRABALHO = { a_iniciar:['aberto', 'A iniciar'], em_andamento:['andamento', 'Em andamento'], pausado:['espera', 'Pausado'],
  concluido:['aprovado', 'Concluído'], cancelado:['cancelado', 'Cancelado'] };
const ATIVOS_PJ = ['Ativo', 'Em pausa / avaliação'];
const pjN = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/* o plano no Projects: abre pelo código, e o Projects cria se ainda não houver */
const pjPlano = codigo => `${PLATAFORMAS.find(p => p.nome === 'Projects').href}/#/p/${encodeURIComponent(codigo)}`;

const pjEu = () => (state.membros || []).find(m => m.registro === state.perfil?.registro);
const pjGrupo = p => grupoPorId(p.grupo_id);
/* A equipe: quem está no grupo do projeto, contando subgrupos. */
function pjEquipe(p){
  const g = pjGrupo(p); if (!g) return [];
  return (state.membros || []).filter(m => ATIVOS_PJ.includes(m.status) && gruposEfetivos(m).has(g.nome))
    .map(m => ({ m, via: viaDoGrupo(m, g.nome) }))
    .sort((a, b) => (b.m.registro === p.supervisor) - (a.m.registro === p.supervisor) || a.m.nome.localeCompare(b.m.nome, 'pt-BR'));
}
const pjSouDaEquipe = p => { const g = pjGrupo(p), eu = pjEu(); return !!g && !!eu && gruposEfetivos(eu).has(g.nome); };
const pjPodeEditar = p => docGestor() || (p.supervisor != null && p.supervisor === state.perfil?.registro);
/* Pôr e tirar gente da equipe: admin, pessoal, e quem é responsável pelo
   grupo do projeto ou por um grupo acima dele (o supervisor é). */
function pjPodeEquipe(p){
  if (can()) return true;
  const eu = state.perfil?.registro; if (eu == null) return false;
  return gruposAcima(pjGrupo(p)).some(g => (g.responsaveis || []).includes(eu));
}
const pjEstado = s => { const [t, k] = STATUS_PROJETO[s] || STATUS_PROJETO.ativo; return UI.estado(k, t); };
const pjTrabalhos = p => (state.trabalhos || []).filter(t => t.projeto_id === p.id).sort((a, b) => TRB_ABERTO(b) - TRB_ABERTO(a) || a.numero - b.numero);
const pjRostos = (l, max = 5) => `<span class="pj-rostos" role="img" aria-label="${esc(l.map(m => m.nome).join(', '))}" title="${esc(l.map(m => m.nome).join(', '))}">${
  l.slice(0, max).map(m => avatarFoto(m, 24, 9)).join('')}${l.length > max ? `<span class="mais">e mais ${l.length - max}</span>` : ''}</span>`;

async function pjCarregar(){
  const [pj, ar, pd] = await Promise.all([
    sb.from('projetos').select('*').order('nome'),
    sb.from('doc_arquivos').select('id,projeto_id,serie_id,status,rev_pendente'),
    sb.from('doc_padrao_projeto').select('serie_id,quantidade')
  ]);
  if (pj.error){ projetosM.erro = pj.error; return; }
  projetosM.erro = null;
  projetosM.lista = pj.data || [];
  projetosM.arquivos = (ar.data || []).filter(a => a.projeto_id);
  projetosM.padrao = pd.data || [];
}
/* Quanto do padrão o projeto já tem em vigor: uma série do padrão conta
   quando o projeto tem ao menos um PN dela ativo. */
function pjProgresso(p){
  const doPj = projetosM.arquivos.filter(a => a.projeto_id === p.id);
  const series = projetosM.padrao.map(pd => doPj.filter(a => a.serie_id === pd.serie_id));
  return {
    total: projetosM.padrao.length,
    ativos: series.filter(s => s.some(a => a.status === 'ativo')).length,
    revisao: series.filter(s => !s.some(a => a.status === 'ativo') && s.some(a => a.rev_pendente || a.status === 'em_revisao')).length,
    rascunho: series.filter(s => s.length && s.every(a => a.status === 'rascunho' && !a.rev_pendente)).length
  };
}
const pjFalta = pr => Math.max(0, pr.total - pr.ativos - pr.revisao - pr.rascunho);
/* o que já vale é cheio; o que falta criar é hachurado */
const pjBarra = pr => pr.total ? UI.partes([[pr.ativos, 'ok', 'em vigor'], [pr.revisao, 'atencao', 'em revisão'], [pr.rascunho, 'fraco', 'em rascunho'], [pjFalta(pr), 'falta', 'a criar']]) : '';

/* ---------------- rota ---------------- */
const pjAqui = vez => vez === projetosM.vez && /^#\/projetos(\/|$|\?)/.test(location.hash);
async function pageProjetos(sub, sub2){
  const vez = ++projetosM.vez;
  if (sub === 'trabalhos' || sub === 'alocacao' || /^TRB-\d+$/i.test(sub || '')){
    if (typeof pageTrabalhos !== 'function'){
      $('#main').innerHTML = UI.cab({ titulo:sub === 'alocacao' ? 'Pessoas e trabalhos' : 'Trabalhos' }) + `<div class="n-superficie">${UI.esqueleto(5)}</div>`;
      try { await carregarModulo('trabalhos'); }
      catch(e){ if (pjAqui(vez)) $('#main').innerHTML = UI.cab({ titulo:'Não carregou' }) + UI.nota('erro', `Os trabalhos não chegaram (${esc(e.message)}). Confira a conexão e recarregue a página.`); return; }
      if (!pjAqui(vez)) return;
    }
    return pageTrabalhos(sub, sub2);
  }
  /* só a primeira visita espera de tela vazia: depois a lista já está na mão */
  if (!projetosM.lista.length) $('#main').innerHTML = UI.cab({ titulo:'Carteira de projetos' }) + `<div class="n-superficie">${UI.esqueleto(4)}</div>`;
  await pjCarregar();
  if (!pjAqui(vez)) return;
  if (projetosM.erro){
    $('#main').innerHTML = UI.cab({ titulo:'Carteira de projetos' }) + UI.nota('erro', `<b>Os projetos não carregaram.</b><p>${esc(projetosM.erro.message || '')} Confira a conexão e recarregue a página. Se faltar uma tabela no banco, aplique <code>db/v20_projetos_arquivos.sql</code>.</p>`);
    return;
  }
  if (!sub || sub === 'novo'){
    pjLista();
    if (sub === 'novo' && docGestor()) pjModalNovo();
    return;
  }
  const p = projetosM.lista.find(x => x.codigo === String(sub).toUpperCase());
  if (!p){
    $('#main').innerHTML = UI.cab({ voltar:['Carteira de projetos', '#/projetos'], titulo:'Projeto não encontrado' })
      + UI.vazio({ titulo:`Nenhum projeto com o código ${String(sub).toUpperCase()}`, acaoHtml:'<a class="btn ghost" href="#/projetos">Ver a carteira</a>' });
    return;
  }
  return pjPagina(p, sub2 === 'arquivos' ? 'arquivos' : '');
}

/* ---------------- a carteira ---------------- */
function pjLista(){
  const f = projetosM, meus = f.lista.filter(pjSouDaEquipe), ativos = f.lista.filter(p => p.status === 'ativo');
  /* quem não está em nenhum projeto começa vendo todos */
  if (!f.ver) f.ver = meus.length ? 'meus' : 'todos';
  const mostra = f.lista.filter(p => (f.ver === 'todos' || meus.includes(p)) && (!f.status || p.status === f.status));
  const meusAtivos = meus.filter(p => p.status === 'ativo').length;
  $('#main').innerHTML = UI.cab({ titulo:'Carteira de projetos',
      guia:f.lista.length ? `${pjN(ativos.length, 'projeto ativo', 'projetos ativos')}${meusAtivos ? `, ${meusAtivos} com você` : ''}.` : '',
      acoes:docGestor() ? [`<button type="button" class="btn solid" onclick="pjModalNovo()">${UI.ic('mais')}Novo projeto</button>`] : [] })
    + `<section class="n-superficie pj-carteira" aria-label="Projetos">
      ${f.lista.length ? `<div class="pj-barra">${UI.recorte([['meus', `Meus, ${meus.length}`], ['todos', `Todos, ${f.lista.length}`]], f.ver, 'pjVer', 'Quais projetos')}
        ${UI.recorte([['ativo', 'Ativos'], ['pausado', 'Pausados'], ['encerrado', 'Encerrados'], ['', 'Todas']], f.status, 'pjSituacao', 'Situação')}</div>` : ''}
      ${mostra.length ? `<div class="pj-grade">${mostra.map(pjCartao).join('')}</div>` : pjVazia(meus)}</section>`;
}
function pjVer(v){ projetosM.ver = v; pjLista(); $(`.pj-barra [aria-pressed="true"]`)?.focus(); }
function pjSituacao(v){ projetosM.status = v; pjLista(); $(`.pj-barra .n-recorte:last-child [aria-pressed="true"]`)?.focus(); }
function pjVazia(meus){
  const f = projetosM;
  if (!f.lista.length) return UI.vazio({ titulo:'Nenhum projeto.' });
  if (f.ver === 'meus' && !meus.length) return UI.vazio({ titulo:'Nenhum projeto na sua equipe.', acaoHtml:'<button type="button" class="btn ghost" onclick="pjVer(\'todos\')">Ver todos</button>' });
  return UI.vazio({ titulo:`Nenhum projeto ${{ ativo:'ativo', pausado:'pausado', encerrado:'encerrado' }[f.status] || ''}${f.ver === 'meus' ? ' com você' : ''}.`, acaoHtml:'<button type="button" class="btn ghost" onclick="pjSituacao(\'\')">Ver todas as situações</button>' });
}
function pjCartao(p){
  const eq = pjEquipe(p).map(x => x.m), sup = eq.find(m => m.registro === p.supervisor), pr = pjProgresso(p), ts = pjTrabalhos(p).filter(TRB_ABERTO);
  return `<article class="pj-card">
    <header>${logoProjeto(p.logo_semente, 56, p.nome)}<div><h2><a class="n-cobre" href="#/projetos/${esc(p.codigo)}">${esc(p.nome)}</a></h2><span class="n-cod">${esc(p.codigo)}</span></div>${p.status === 'ativo' ? '' : pjEstado(p.status)}</header>
    ${p.descricao ? `<p class="pj-desc">${esc(p.descricao)}</p>` : ''}
    <div class="pj-equipe">${eq.length ? `${pjRostos(eq)}<span>${sup ? `${esc(primeiroNome(sup.nome))} supervisiona` : 'Sem supervisor'}</span>` : '<span>Ninguém na equipe</span>'}</div>
    ${ts.length ? `<ul class="pj-trbs" aria-label="Trabalhos abertos">${ts.slice(0, 3).map(t => `<li><a href="#/projetos/${esc(t.codigo)}"><b>${t.numero}</b><span>${esc(t.referencia)}</span>${UI.estado(...(PJ_TRABALHO[t.status] || PJ_TRABALHO.a_iniciar))}</a></li>`).join('')}${ts.length > 3 ? `<li class="mais">e mais ${ts.length - 3}</li>` : ''}</ul>` : '<p class="pj-nada">Nenhum trabalho aberto</p>'}
    <footer><span class="pj-prog">${pr.total ? `<span>${pr.ativos} de ${pr.total} arquivos em vigor</span>${pjBarra(pr)}` : '<span>Sem padrão de arquivos</span>'}</span>
      <a class="btn mini" href="${esc(pjPlano(p.codigo))}" target="_blank" rel="noopener" aria-label="Abrir o plano de ${esc(p.nome)} no Projects">Plano${UI.ic('externo')}</a></footer>
  </article>`;
}

/* ---------------- um projeto ---------------- */
async function pjPagina(p, aba){
  const vez = projetosM.vez, g = pjGrupo(p), pr = pjProgresso(p), quadro = g && g.quadro !== false;
  $('#main').innerHTML = `<div class="pj-topo">${UI.cab({ voltar:['Carteira de projetos', '#/projetos'], titulo:p.nome, guia:p.descricao,
      meta:[`<span class="n-cod">${esc(p.codigo)}</span>`, pjEstado(p.status)],
      acoes:[pjPodeEditar(p) ? `<button type="button" class="btn ghost" onclick="pjModalEditar('${p.id}')">${UI.ic('editar')}Editar</button>` : '',
        quadro ? `<a class="btn ghost" href="#/atividades/${esc(g.prefixo)}">${UI.ic('quadro')}Quadro</a>` : '',
        `<a class="btn solid" href="${esc(pjPlano(p.codigo))}" target="_blank" rel="noopener">Abrir o plano no Projects${UI.ic('externo')}</a>`].filter(Boolean) })
        .replace('<div class="n-cab-linha">', `<div class="n-cab-linha">${logoProjeto(p.logo_semente, 72, p.nome)}`)}</div>
    ${UI.secoes([['', 'Visão geral', '#/projetos/' + p.codigo], ['arquivos', 'Arquivos', `#/projetos/${p.codigo}/arquivos`, pr.total ? `${pr.ativos} de ${pr.total}` : '']], aba, 'Projeto')}
    <div id="pj-corpo"></div>`;
  if (aba === 'arquivos') return pjArquivos(p, vez);

  $('#pj-corpo').innerHTML = `<div class="n-objeto"><div class="pj-coluna">${pjTrabalhosHTML(p)}<div id="pj-site"></div></div>
    <aside class="n-lateral">${pjEquipeHTML(p, g)}${pjArquivosHTML(p, pr)}${pkmLinhaHTML(p)}</aside></div>`;
  /* a página do projeto em neurodynamics.dev: números e produção */
  carregarModulo('site').then(() => { if (pjAqui(vez) && $('#pj-site')) siteNoProjeto($('#pj-site'), p); }).catch(() => {});
}
async function pjArquivos(p, vez){
  const pode = pjSouDaEquipe(p) || docGestor();
  $('#pj-corpo').innerHTML = `<div class="n-superficie">${UI.esqueleto(5)}</div>`;
  try { await carregarModulo('arquivos'); }
  catch(e){ if (pjAqui(vez)) $('#pj-corpo').innerHTML = UI.nota('erro', `Os arquivos não chegaram (${esc(e.message)}). Confira a conexão e recarregue a página.`); return; }
  const { html } = await arqRolDoProjeto(p, pode);
  if (!pjAqui(vez) || !$('#pj-corpo')) return;
  $('#pj-corpo').innerHTML = html;
}
function pjEquipeHTML(p, g){
  const eq = pjEquipe(p), sup = (state.membros || []).find(m => m.registro === p.supervisor), acima = gruposAcima(g).slice(1).map(x => x.nome).join(' e ');
  return UI.secao({ titulo:'Equipe', id:'pj-equipe',
    info:g ? `Formada pelo grupo ${g.nome}${acima ? `, dentro de ${acima}` : ''}. Dá leitura dos arquivos controlados do projeto.` : '',
    acaoHtml:pjPodeEquipe(p) ? `<button type="button" class="btn ghost mini" onclick="pjModalEquipe('${p.id}')">Gerenciar</button>` : '',
    corpoHtml:(!sup ? UI.nota('atencao', `Projeto sem supervisor.${docGestor() ? ' Escolha um em Editar.' : ''}`)
        : !eq.some(x => x.m.registro === sup.registro) ? UI.nota('atencao', `${esc(sup.nome)} supervisiona o projeto e está fora da equipe.`) : '')
      + UI.lista(eq.map(({ m, via }) => UI.item({ href:'#/pessoas/' + m.registro, classe:'pj-membro', iconeHtml:avatarFoto(m, 36, 12), titulo:m.nome,
          detalhe:`${m.cargo || 'Sem cargo'}${via && g && via !== g.nome ? `, por ${via}` : ''}`, fimHtml:m.registro === p.supervisor ? '<span class="pj-sup">Supervisão</span>' : '' })),
        '<p class="pj-nada">Ninguém na equipe.</p>') });
}
const pjArquivosHTML = (p, pr) => UI.secao({ titulo:'Arquivos', id:'pj-arquivos', acaoHtml:`<a href="#/projetos/${esc(p.codigo)}/arquivos">Ver todos</a>`,
  corpoHtml:pr.total ? `<p class="pj-conta"><b>${pr.ativos}</b> de ${pr.total} do padrão em vigor</p>${pjBarra(pr)}
      <ul class="pj-legenda">${[[pr.ativos, 'ok', 'em vigor'], [pr.revisao, 'atencao', 'em revisão'], [pr.rascunho, 'fraco', 'em rascunho'], [pjFalta(pr), 'falta', 'a criar']].filter(([n]) => n).map(([n, t, r]) => `<li><i class="${t}" aria-hidden="true"></i>${n} ${r}</li>`).join('')}</ul>`
    : '<p class="pj-nada">Nenhuma série no padrão de projeto.</p>' });

/* Os trabalhos ligados ao projeto: etapas, estudos, o começo dele. */
function pjTrabalhosHTML(p){
  const ts = pjTrabalhos(p), gente = t => { const g = grupoPorId(t.grupo_id); return g ? (state.membros || []).filter(m => ATIVOS_PJ.includes(m.status) && gruposEfetivos(m).has(g.nome)) : []; };
  return UI.secao({ titulo:'Trabalhos', id:'pj-trabalhos', info:'A ligação com o projeto é feita na ficha do trabalho.', acaoHtml:trabalhoGestor() ? '<a href="#/projetos/trabalhos/novo">Novo trabalho</a>' : '',
    corpoHtml:UI.lista(ts.map(t => { const ps = gente(t), resp = (t.responsaveis || []).map(r => primeiroNome(nomeDe(r)));
      return UI.item({ href:'#/projetos/' + t.codigo, classe:'pj-trb' + (TRB_ABERTO(t) ? '' : ' fora'), quebra:true, iconeHtml:`<span class="trb-num mini" aria-hidden="true">${t.numero}</span>`, titulo:t.referencia,
        detalhe:`${t.codigo}, ${resp.length ? `${resp.join(' e ')} ${resp.length > 1 ? 'respondem' : 'responde'}` : 'sem responsável'}`,
        fimHtml:`${ps.length ? pjRostos(ps, 4) : ''}${UI.estado(...(PJ_TRABALHO[t.status] || PJ_TRABALHO.a_iniciar))}` }); }),
      UI.vazio({ titulo:'Nenhum trabalho neste projeto.', acaoHtml:'<a class="btn ghost" href="#/projetos/trabalhos">Ver os trabalhos</a>' })) });
}

/* ---------------- novo projeto ---------------- */
const pjCodigoDe = nome => String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^[0-9]+/, '').slice(0, 16);

const pjPessoas = q => (state.membros || []).filter(m => ATIVOS_PJ.includes(m.status) && (!q || [m.nome, m.cargo, m.departamento].some(x => norm(x).includes(q))))
  .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
const pjCand = (m, marcado, aoMudar) => `<label class="gr-cand"><input type="checkbox"${marcado ? ' checked' : ''} onchange="${aoMudar}">
  ${avatarFoto(m, 24, 9)}<span class="tx"><span class="nm">${esc(m.nome)}</span><span class="cg">${esc(m.cargo || 'Sem cargo')}</span></span></label>`;
function pjModalNovo(){
  projetosM.novo = { semente:null, mexeuCodigo:false, equipe:new Set(), busca:'' };
  const livres = (state.grupos || []).filter(g => !(state.projetos || []).some(p => p.grupo_id === g.id));
  abreModal(`<h3>Novo projeto ${UI.info('A criação inclui o grupo da equipe, um quadro de atividades e os arquivos do padrão.', 'O que é criado com o projeto')}</h3>
    <div class="pj-campos">
      ${UI.campo({ id:'pn-nome', rotulo:'Nome', exemplo:'Nebula', extra:{ oninput:'pjNovoNome()', autocomplete:'off' } })}
      ${UI.campo({ id:'pn-cod', rotulo:'Código', exemplo:'NEBULA', ajuda:'De 2 a 16 letras e números.', info:'Aparece no endereço do projeto e no código dos arquivos.', extra:{ maxlength:16, 'data-codigo':'', autocomplete:'off', oninput:'projetosM.novo.mexeuCodigo=true;pjNovoLogo()' } })}
      <div class="fld todo"><span class="rot">Pokémon do projeto</span><div id="pn-pkm"></div></div>
      <div class="todo">${UI.campo({ id:'pn-desc', rotulo:'Descrição', linhas:2, opcional:true, exemplo:'Objetivo do projeto' })}</div>
      <div class="todo">${UI.campo({ id:'pn-sup', rotulo:'Supervisor', opcoes:[['', 'Escolha'], ...pjPessoas('').map(m => [m.registro, m.nome])], info:'Entra na equipe e pode incluir e retirar pessoas.' })}</div>
      <div class="fld todo"><label for="pn-busca">Equipe <span class="n-opcional">opcional</span></label>
        <input id="pn-busca" type="search" placeholder="Buscar por nome, cargo ou departamento" autocomplete="off" oninput="projetosM.novo.busca=this.value;pjNovoLista()">
        <div class="gr-cands pj-cands" id="pn-lista"></div></div>
      <div class="todo">${UI.campo({ id:'pn-grupo', rotulo:'Grupo da equipe', opcoes:[['', `Criar um grupo novo dentro de ${(state.grupos || []).find(g => g.chave === 'projetos')?.nome || 'NRO_PROJECTS'}`], ...livres.map(g => [g.id, `Usar ${g.nome}, já existente`])] })}</div>
    </div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="pn-btn" onclick="pjCriar()">Criar projeto</button></div>`, 'largo', true);
  projetosM.novo.semente = 'pkm:' + pkmSortear();
  pkmEdIniciar('pn-pkm');
  pjNovoLista(); $('#pn-nome').focus();
}
function pjNovoNome(){ if (!projetosM.novo.mexeuCodigo) $('#pn-cod').value = pjCodigoDe($('#pn-nome').value); pjNovoLogo(); }
function pjNovoLogo(){ pkmEdDesenhar(); }
function pjNovoLista(){
  const n = projetosM.novo, lista = pjPessoas(norm(n.busca));
  $('#pn-lista').innerHTML = lista.map(m => pjCand(m, n.equipe.has(m.registro), `this.checked?projetosM.novo.equipe.add(${m.registro}):projetosM.novo.equipe.delete(${m.registro})`)).join('')
    || '<p class="pj-nada">Ninguém com esta busca.</p>';
}
async function pjCriar(){
  const n = projetosM.novo;
  const p = { nome: $('#pn-nome').value.trim(), codigo: $('#pn-cod').value.trim().toUpperCase(),
    descricao: $('#pn-desc').value.trim(), supervisor: $('#pn-sup').value ? Number($('#pn-sup').value) : null,
    equipe: [...n.equipe], grupo_id: $('#pn-grupo').value ? Number($('#pn-grupo').value) : null };
  if (n.semente) p.logo_semente = n.semente;
  ['pn-nome', 'pn-cod', 'pn-sup'].forEach(id => UI.erroNoCampo(id, ''));
  if (!p.nome) return UI.erroNoCampo('pn-nome', 'Dê um nome ao projeto.');
  if (!/^[A-Z][A-Z0-9]{1,15}$/.test(p.codigo)) return UI.erroNoCampo('pn-cod', 'Use de 2 a 16 letras e números, começando por letra, como NEBULA ou ORION2.');
  /* os endereços de Projetos que não são projeto */
  if (['NOVO', 'TRABALHOS', 'ALOCACAO', 'OBJETIVOS'].includes(p.codigo)) return UI.erroNoCampo('pn-cod', `${p.codigo} já é um endereço do portal. Escolha outro código.`);
  if (!p.supervisor) return UI.erroNoCampo('pn-sup', 'Escolha quem supervisiona o projeto.');
  const b = $('#pn-btn'); if (b){ b.disabled = true; b.setAttribute('aria-busy', 'true'); }
  try{
    const { data, error } = await sb.rpc('projeto_salvar', { p });
    if (error) throw error;
    if (data?.status === 'duplicado')
      return toast({ codigo:'Já existe um projeto com esse código.', grupo_nome:`Já existe um grupo chamado NRO_PROJECT_${p.codigo}.`,
                     grupo_id:'Esse grupo já é a equipe de outro projeto.' }[data.campo] || 'Já existe.', true);
    if (data?.status !== 'ok') return toast(motivoRPC(data, null, 'Não foi possível criar o projeto'), true);
    fechaModal();
    await Promise.all([carregarGrupos(), carregarProjetosEArquivos(), pjRecarregarFichas()]);
    toast(`${p.nome} foi criado.`);
    location.hash = '#/projetos/' + data.codigo;
  }catch(e){ falha(e, 'Erro ao criar o projeto'); }
  finally{ const x = $('#pn-btn'); if (x){ x.disabled = false; x.removeAttribute('aria-busy'); } }
}
async function pjRecarregarFichas(){
  const r = await sb.from('membros').select('registro,grupos');
  (r.data || []).forEach(x => { const m = (state.membros || []).find(y => y.registro === x.registro); if (m) m.grupos = x.grupos; });
  desenharMenu();
}

/* ---------------- o Pokémon ----------------
   A escolha mora em projetosM.novo.semente ("pkm:<número>"): o mesmo
   campo que o projeto_salvar já grava. A galeria abre por família, com
   os estágios lado a lado, e busca por nome, número ou tipo. */
const pkmSortear = () => POKEMON.basicos[Math.floor(Math.random() * POKEMON.basicos.length)];
const pkmAtual = () => pokemonDe(projetosM.novo?.semente);
function pkmEdIniciar(alvo){
  projetosM.pkm = { alvo, aberta:false, q:'', tipo:'' };
  pkmEdDesenhar();
}
function pkmEdDesenhar(){
  const e = projetosM.pkm, el = e && $('#' + e.alvo); if (!el) return;
  const pk = pkmAtual(), fam = POKEMON.familias[pk.familia];
  el.innerHTML = `<div class="pkm-ed">${logoProjeto(projetosM.novo.semente, 64)}
      <span class="tx"><b>${esc(pk.nome)}</b><small>Número ${pk.id}, ${esc(TIPOS_POKEMON[pk.tipo])}${
        fam.estagios.length > 1 ? `, estágio ${pk.estagio + 1} de ${fam.estagios.length}` : ''}</small></span>
      <span class="n-acoes"><button type="button" class="btn ghost mini" onclick="pkmEscolher(pkmSortear())">${UI.ic('dado')}Sortear</button>
        <button type="button" class="btn ghost mini" aria-expanded="${e.aberta}" onclick="projetosM.pkm.aberta=!projetosM.pkm.aberta;pkmEdDesenhar()">${e.aberta ? 'Fechar a lista' : 'Escolher'}</button></span></div>
    ${e.aberta ? `<div class="pkm-gal">
      <div class="pkm-gal-topo"><input type="search" id="pkm-q" placeholder="Nome ou número" value="${esc(e.q)}"
          oninput="projetosM.pkm.q=this.value;pkmGalLista()" aria-label="Buscar Pokémon">
        <select id="pkm-tipo" aria-label="Tipo" onchange="projetosM.pkm.tipo=this.value;pkmGalLista()">
          <option value="">Todos os tipos</option>${Object.entries(TIPOS_POKEMON).filter(([k]) => POKEMON.familias.some(f => f.tipo === k))
            .map(([k, l]) => `<option value="${k}" ${e.tipo === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="pkm-lista" id="pkm-lista"></div></div>` : ''}`;
  if (e.aberta) pkmGalLista();
}
const pkmImagem = id => `<img src="${PKM_SPRITE(id)}" alt="" loading="lazy" onerror="this.remove()">`;
const pkmSeta = UI.ic('direita', 'pkm-seta');
function pkmOpcao(id, atual){
  const pk = POKEMON.porId.get(id);
  return `<button type="button" class="pkm-op" onclick="pkmEscolher(${id})" aria-pressed="${id === atual}">${pkmImagem(id)}<span>${esc(pk.nome)}</span></button>`;
}
function pkmGalLista(){
  const e = projetosM.pkm, el = $('#pkm-lista'); if (!el) return;
  const q = norm(e.q).replace(/^#?0*/, ''), atual = pkmAtual().id;
  const casa = id => { const pk = POKEMON.porId.get(id); return !q || norm(pk.nome).includes(q) || String(id) === q; };
  const fams = POKEMON.familias.filter(f => (!e.tipo || f.tipo === e.tipo) && f.estagios.flat().some(casa));
  el.innerHTML = fams.map(f => `<div class="pkm-fam">${f.estagios.map(est =>
      est.map(id => pkmOpcao(id, atual)).join('')).join(pkmSeta)}</div>`).join('')
    || '<p class="pj-nada">Nenhum Pokémon com esta busca.</p>';
}
function pkmEscolher(id){
  projetosM.novo.semente = 'pkm:' + id;
  pkmEdDesenhar();
  const f = $('#pkm-q'); if (f && projetosM.pkm.q){ f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
}
/* A linha evolutiva, na página do projeto. Quem edita o projeto troca
   o estágio com um clique (evoluir, ou voltar). */
function pkmLinhaHTML(p){
  const pk = pokemonDe(p.logo_semente), fam = POKEMON.familias[pk.familia];
  if (fam.estagios.flat().length < 2) return '';
  const pode = pjPodeEditar(p);
  return UI.secao({ titulo:'Pokémon do projeto', id:'pj-pkm', corpoHtml:`<div class="pkm-linha" role="group" aria-label="Linha evolutiva">${fam.estagios.map(est => est.map(id => {
      const x = POKEMON.porId.get(id), on = id === pk.id, corpo = `${pkmImagem(id)}<span>${esc(x.nome)}</span>`;
      return pode && !on
        ? `<button type="button" class="pkm-op" onclick="pkmEvoluir('${p.id}', ${id})" data-dica="${x.estagio > pk.estagio ? 'Evoluir para' : 'Voltar para'} ${esc(x.nome)}">${corpo}</button>`
        : `<span class="pkm-op"${on ? ' aria-current="true"' : ''}>${corpo}</span>`;
    }).join('')).join(pkmSeta)}</div>` });
}
async function pkmEvoluir(id, n){
  const p = projetosM.lista.find(x => x.id === id); if (!p) return;
  const de = pokemonDe(p.logo_semente), para = POKEMON.porId.get(n);
  const { data, error } = await sb.rpc('projeto_salvar', { p: { id, logo_semente: 'pkm:' + n } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível trocar o Pokémon'), true);
  toast(para.estagio > de.estagio ? `${de.nome} evoluiu para ${para.nome}.` : `${de.nome} voltou a ser ${para.nome}.`);
  await carregarProjetosEArquivos();
  pageProjetos(p.codigo);
}

/* ---------------- editar ---------------- */
function pjModalEditar(id){
  const p = projetosM.lista.find(x => x.id === id); if (!p) return;
  projetosM.novo = { semente: 'pkm:' + pokemonDe(p.logo_semente).id };
  const eq = pjEquipe(p).map(x => x.m), outros = pjPessoas('').filter(m => !eq.includes(m)), pmo = docGestor();
  const op = m => `<option value="${m.registro}"${m.registro === p.supervisor ? ' selected' : ''}>${esc(m.nome)}</option>`;
  abreModal(`<h3>Editar ${esc(p.nome)}</h3>
    <div class="pj-campos">
      ${UI.campo({ id:'pe-nome', rotulo:'Nome', valor:p.nome })}
      ${UI.campo({ id:'pe-st', rotulo:'Situação', valor:p.status, opcoes:Object.entries(STATUS_PROJETO).map(([k, v]) => [k, v[0]]) })}
      <div class="fld todo"><span class="rot">Pokémon do projeto</span><div id="pe-pkm"></div></div>
      <div class="todo">${UI.campo({ id:'pe-desc', rotulo:'Descrição', valor:p.descricao, linhas:3, opcional:true })}</div>
      <div class="todo">${UI.campo({ id:'pe-sup', rotulo:'Supervisor', info:pmo ? 'Entra na equipe, se ainda não estiver nela.' : 'Só o PMO troca o supervisor.',
        controleHtml:`<select id="pe-sup"${pmo ? '' : ' disabled'}><option value="">Sem supervisor</option>
          <optgroup label="Da equipe">${eq.map(op).join('')}</optgroup><optgroup label="Fora da equipe">${outros.map(op).join('')}</optgroup></select>` })}</div>
    </div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="pe-btn" onclick="pjSalvar('${p.id}')">Salvar</button></div>`, 'largo');
  pkmEdIniciar('pe-pkm');
}
async function pjSalvar(id){
  const p = projetosM.lista.find(x => x.id === id);
  const d = { id, nome: $('#pe-nome').value.trim(), status: $('#pe-st').value, descricao: $('#pe-desc').value.trim(),
    logo_semente: projetosM.novo.semente };
  if (!$('#pe-sup').disabled){ const s = $('#pe-sup').value ? Number($('#pe-sup').value) : null; if (s !== p.supervisor) d.supervisor = s; }
  if (!d.nome) return UI.erroNoCampo('pe-nome', 'Dê um nome ao projeto.');
  const b = $('#pe-btn'); if (b){ b.disabled = true; b.setAttribute('aria-busy', 'true'); }
  try{
    const { data, error } = await sb.rpc('projeto_salvar', { p: d });
    if (error) throw error;
    if (data?.status !== 'ok') return toast(motivoRPC(data, null, 'Não foi possível salvar'), true);
    fechaModal(); toast('Projeto salvo.');
    await Promise.all([carregarGrupos(), carregarProjetosEArquivos(), pjRecarregarFichas()]);
    pageProjetos(p.codigo);
  }catch(e){ falha(e, 'Erro ao salvar'); }
  finally{ const x = $('#pe-btn'); if (x){ x.disabled = false; x.removeAttribute('aria-busy'); } }
}

/* ---------------- a equipe ----------------
   Pôr e tirar gente é pôr e tirar do grupo do projeto — a mesma função
   da tela de Grupos, que confere se quem pede é responsável. */
function pjModalEquipe(id){
  const p = projetosM.lista.find(x => x.id === id); if (!p) return;
  projetosM.equipe = { id, marcados:new Set(), busca:'' };
  const acima = gruposAcima(pjGrupo(p)).slice(1).map(x => x.nome).join(' e ');
  abreModal(`<h3>Equipe de ${esc(p.nome)} ${UI.info(`Formada pelo grupo ${pjGrupo(p)?.nome || 'do projeto'}.${acima ? ` A entrada vale também para ${acima}.` : ''}`, 'Grupo da equipe')}</h3>
    
    <div id="pq-corpo"></div>`, 'largo', true);
  pjEquipeDesenhar();
}
const pjRotPor = n => n ? `Pôr ${n === 1 ? 'uma pessoa' : `${n} pessoas`}` : 'Pôr na equipe';
function pjEquipeDesenhar(){
  const e = projetosM.equipe, p = projetosM.lista.find(x => x.id === e.id), g = pjGrupo(p);
  const eq = pjEquipe(p), dentro = new Set(eq.map(x => x.m.registro)), cands = pjPessoas(norm(e.busca)).filter(m => !dentro.has(m.registro));
  $('#pq-corpo').innerHTML = `<h4 class="pj-sub">Na equipe${eq.length ? `, ${eq.length}` : ''}</h4>
    <div class="gr-pessoas pj-cands">${eq.map(({ m, via }) => `<div class="gr-pessoa">${avatarFoto(m, 28, 10)}
      <div class="tx"><div class="nm">${esc(m.nome)}</div><div class="cg">${esc(m.cargo || 'Sem cargo')}${via === g.nome ? '' : `, por ${esc(via)}`}</div></div>
      ${m.registro === p.supervisor ? '<span class="pj-sup">Supervisão</span>' : ''}
      ${via === g.nome ? `<button type="button" class="n-bic" aria-label="Tirar ${esc(m.nome)} da equipe" data-dica="Tirar" onclick="pjTirar(${m.registro})">${UI.ic('fechar')}</button>` : ''}</div>`).join('') || '<p class="pj-nada">Ninguém na equipe.</p>'}</div>
    <h4 class="pj-sub"><label for="pq-busca">Pôr na equipe</label></h4>
    <input type="search" id="pq-busca" placeholder="Buscar por nome, cargo ou departamento" autocomplete="off" value="${esc(e.busca)}"
      oninput="projetosM.equipe.busca=this.value;clearTimeout(window._pqT);window._pqT=setTimeout(()=>{pjEquipeDesenhar();const i=$('#pq-busca');i.focus();i.setSelectionRange(i.value.length,i.value.length)},120)">
    <div class="gr-cands pj-cands">${cands.map(m => pjCand(m, e.marcados.has(m.registro), `pjMarcar(${m.registro}, this.checked)`)).join('') || '<p class="pj-nada">Ninguém com esta busca.</p>'}</div>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Fechar</button>
      <button type="button" class="btn solid" id="pq-btn"${e.marcados.size ? '' : ' disabled'} onclick="pjPor()">${pjRotPor(e.marcados.size)}</button></div>`;
}
function pjMarcar(r, sim){
  const e = projetosM.equipe; sim ? e.marcados.add(r) : e.marcados.delete(r);
  const b = $('#pq-btn'); if (b){ b.disabled = !e.marcados.size; b.textContent = pjRotPor(e.marcados.size); }
}
async function pjMexerEquipe(p, corpo, ok){
  const { data, error } = await sb.rpc('grupo_membros_salvar', { p: { grupo_id: p.grupo_id, ...corpo } });
  if (error) return falha(error, 'Erro ao alterar a equipe');
  if (data?.status === 'sem_permissao') return toast('Só a supervisão do projeto, o Departamento de Pessoal e a administração alteram a equipe.', true);
  if (data?.status !== 'ok') return toast(motivoRPC(data, null, 'Não foi possível'), true);
  await pjRecarregarFichas();
  toast(ok(data));
  pjEquipeDesenhar();
}
async function pjPor(){
  const e = projetosM.equipe, p = projetosM.lista.find(x => x.id === e.id);
  const regs = [...e.marcados]; e.marcados.clear(); e.busca = '';
  await pjMexerEquipe(p, { adicionar: regs }, d => d.adicionados === 1 ? 'Uma pessoa entrou na equipe.' : `${d.adicionados} pessoas entraram na equipe.`);
}
async function pjTirar(reg){
  const e = projetosM.equipe, p = projetosM.lista.find(x => x.id === e.id);
  const m = (state.membros || []).find(x => x.registro === reg);
  if (reg === p.supervisor && !await NRO.perguntar({ titulo:`Tirar ${m?.nome || 'o supervisor'} da equipe?`, texto:'A supervisão do projeto continua com esta pessoa até o PMO trocar.', botao:'Tirar da equipe', perigo:true })) return;
  await pjMexerEquipe(p, { remover: [reg] }, () => `${m?.nome || 'A pessoa'} saiu da equipe.`);
}

registrarBusca({
  fonte:'projetos', rotulo:'Projetos',
  buscar: (t) => filtrarSimples(projetosM.lista.map(p => ({
    codigo: p.codigo, titulo: p.nome, sub: (STATUS_PROJETO[p.status] || [])[0] || '',
    href: '#/projetos/' + p.codigo })), t, 5)
});
