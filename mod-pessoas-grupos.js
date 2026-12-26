/* ============================================================
   OS GRUPOS · #/pessoas/grupos[/<prefixo>]
   Os grupos formam uma árvore: quem está num grupo está também nos de
   cima. Pôr alguém em NRO_PROJECT_NEBULA põe em NRO_PROJECTS. À esquerda
   a árvore; à direita o grupo escolhido: o que ele dá, quem está nele pela
   ficha, quem chegou por um subgrupo e quem responde por ele.

   Todos leem. Põe e tira gente quem cuida e quem responde pelo grupo (ou
   por um de cima); nome, posição, papel e acessos, só quem cuida. Antes de
   entrar ou sair, a tela mostra o que a pessoa ganha e perde.

   Veio de Administração › Grupos (mod-admin.js), e guarda as regras dela:
   - o prefixo entra no código de toda atividade (ORT-14) e não muda para trás;
   - renomear corrige a ficha de quem está no grupo, na mesma transação;
   - quadro fechado só abre para quem está no grupo e para quem recebeu acesso;
   - sem a v19 no banco, a lista é plana e a tela diz por quê.
   ============================================================ */
const gru = { lista:[], acessos:[], perfis:null, em:0, sel:null, fechados:new Set(), filtro:'', ver:'todas', marcados:new Set(), resp:[], temPapeis:false, aberto:false };
const GRU_PAPEIS = ['pessoal', 'lideranca', 'selecao'];
const GRU_NIVEIS = [['leitura', 'Leitura', 'acompanha as atividades, sem mexer'], ['edicao', 'Edição', 'cria, move e comenta, como quem está no grupo']];

async function pagePesGrupos(prefixo){
  const vez = pes.vez, alvo = prefixo ? decodeURIComponent(prefixo).toUpperCase() : '';
  if (!gru.lista.length) $('#main').innerHTML = UI.cab({ titulo:'Grupos' }) + UI.esqueleto(6);
  if (Date.now() - gru.em > 3e4 || !gru.lista.length){
    const e = await gruCarregar(); if (!pesAqui(vez)) return;
    if (e){ $('#main').innerHTML = UI.cab({ titulo:'Grupos' }) + UI.nota('erro', `<b>Os grupos não chegaram.</b><p>${esc(e.message)}</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="pesDeNovo()">Tentar de novo</button></div>`); return; }
  }
  const g = alvo && gru.lista.find(x => x.prefixo === alvo);
  if (g && g.id !== gru.sel){ gru.sel = g.id; gru.marcados.clear(); gru.ver = 'todas'; }
  if (!gruPor(gru.sel) || !gruVejo(gruPor(gru.sel))) gru.sel = gruRaizes()[0]?.id ?? null;
  gru.aberto = !!g; gruCaminho(gruPor(gru.sel)).forEach(x => gru.fechados.delete(x.id));
  gruDesenhar();
}
async function gruCarregar(){
  const [g, a, pp, pf] = await Promise.all([sb.from('grupos').select('*').order('ordem').order('nome'), can() ? sb.from('grupo_acessos').select('*') : { data:[] }, sb.from('grupo_papeis').select('grupo_id,papel'), pesPerfis(true)]);
  if (g.error) return g.error;
  Object.assign(gru, { lista:g.data || [], acessos:a.data || [], temPapeis:!pp.error, perfis:pf, em:Date.now() });
  if (!pp.error) state.grupoPapeis = pp.data || [];
  return null;
}

/* ---------- a árvore, por conta própria: aqui entram os inativos, que a casca não guarda ---------- */
const gruPor = id => gru.lista.find(g => g.id === id) || null;
const gruVejo = g => !!g && (g.ativo !== false || can());
const gruOrdem = (a, b) => (a.ordem || 0) - (b.ordem || 0) || a.nome.localeCompare(b.nome, 'pt-BR');
const gruFilhos = id => gru.lista.filter(g => g.pai_id === id && gruVejo(g)).sort(gruOrdem);
const gruRaizes = () => gru.lista.filter(g => gruVejo(g) && (!g.pai_id || !gruPor(g.pai_id))).sort(gruOrdem);
const gruTemArvore = () => gru.lista.some(g => 'quadro' in g);
const gruHref = g => '#/pessoas/grupos/' + encodeURIComponent(g.prefixo);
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
  $('#main').innerHTML = UI.cab({ titulo:'Grupos', guia:'Entrar num grupo dá o quadro, o papel e os acessos dele, e dos que estão acima.', acoes:[can() && `<button type="button" class="btn solid" onclick="gruEditar()">${UI.ic('mais')}Novo grupo</button>`].filter(Boolean) })
    + (gruTemArvore() || !gru.lista.length ? '' : UI.nota('atencao', '<b>A árvore de grupos ainda não está no banco.</b><p>Falta a migração db/v19_grupos_hierarquia.sql. Até lá a lista é plana: dá para editar e pôr gente, mas não aninhar.</p>'))
    + (gru.lista.length ? `<div class="n-duas org-lay${gru.aberto ? ' aberto' : ''}" id="gr-area"><div class="n-duas-lista"><div class="org-topo"><label class="sr" for="gr-filtro">Filtrar grupos</label><input id="gr-filtro" type="search" placeholder="Filtrar grupos" autocomplete="off" value="${esc(gru.filtro)}" oninput="gru.filtro=this.value;gruArvore()" onkeydown="if(event.key==='ArrowDown'){event.preventDefault();$('#gr-arvore .org-p')?.focus()}"></div>
        <nav id="gr-arvore" class="gru-no" aria-label="Árvore de grupos"></nav></div><div class="n-duas-detalhe" id="gr-detalhe" tabindex="-1">${g ? gruDetalhe(g) : ''}</div></div>`
      : UI.vazio({ titulo:'Nenhum grupo ainda', texto:'Um grupo junta pessoas, um quadro em Atividades e os acessos que todas elas usam.', acaoHtml:can() ? '<button type="button" class="btn solid" onclick="gruEditar()">Criar o primeiro</button>' : '' }));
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
  const cam = gruCaminho(g), filhos = gruFilhos(g.id), ps = gruPessoas(g), dir = ps.filter(p => p.via === g.nome), her = ps.filter(p => p.via !== g.nome), mexe = gruPosso(g), resp = (g.responsaveis || []).map(pesMembro).filter(Boolean);
  const lista = gru.ver === 'ficha' ? dir : gru.ver === 'sub' ? her : ps, papel = papelDoGrupo(g.id), especial = { pessoal:'Depto. de Pessoal', projetos:'Pai dos projetos', pmo:'PMO' }[g.chave];
  const da = g.ativo === false ? [] : [...pesDaoOs([g.nome], gru.perfis).values()];
  return `<button type="button" class="btn ghost mini org-volta" onclick="gru.aberto=false;$('#gr-area').classList.remove('aberto');$('#gr-arvore [aria-current]')?.focus()">${UI.ic('voltar')}Ver os grupos</button>
    ${cam.length > 1 ? `<ol class="org-cadeia" aria-label="Caminho">${cam.slice(0, -1).map(x => `<li><a class="pes-ln" href="${gruHref(x)}">${esc(x.nome)}</a>${UI.ic('direita')}</li>`).join('')}<li aria-current="true">${esc(g.nome)}</li></ol>` : ''}
    <div class="gru-topo"><div><h2>${esc(g.nome)}</h2><div class="gru-marcas"><span class="n-tag n-cod" data-dica="${gruColide(g) ? 'Outro grupo começa com o mesmo prefixo' : 'O começo do código das atividades'}">${esc(g.prefixo)}</span>${gruColide(g) ? '<span class="pes-logo">Prefixo parecido com o de outro grupo</span>' : ''}
        ${especial ? `<span class="n-tag">${especial}</span>` : ''}${g.ativo === false ? UI.estado('cancelado', 'Inativo') : ''}<span class="pes-fraco">${g.quadro === false ? 'Sem quadro em Atividades' : g.reservado ? 'Quadro fechado: só o grupo abre' : 'Quadro aberto para a equipe ler'}</span></div></div>
      ${can() ? `<button type="button" class="n-bic" aria-label="Ações do grupo ${esc(g.nome)}" aria-haspopup="menu" onclick="gruMais(this)">${UI.ic('opcoes')}</button>` : ''}</div>
    ${g.descricao ? `<p class="gru-desc">${esc(g.descricao)}</p>` : ''}
    <section class="gru-parte" id="gr-da"><div class="gru-barra"><h3>O que o grupo dá <span>${da.length || ''}</span></h3>${can() && gru.perfis ? `<button type="button" class="btn ghost mini" onclick="gruPerfil()">Mudar os acessos</button>` : ''}</div>
      ${da.length ? `<ul class="pes-da">${da.map(x => pesDaLinha(x.por === g.nome ? x : { ...x, detalhe:`${x.detalhe ? x.detalhe + ', ' : ''}por ${x.por}` })).join('')}</ul>` : '<p class="pes-nada">Nada além de estar no grupo.</p>'}
      ${gru.perfis ? '' : '<p class="n-ajuda">Os sistemas que o grupo libera aparecem para a liderança e para quem cuida.</p>'}</section>
    <section class="gru-parte" id="gr-pessoas"><div class="gru-barra"><h3>Pessoas <span>${ps.length}</span></h3>${mexe && g.ativo !== false ? `<button type="button" class="btn solid mini" id="gr-por" onclick="gruPorGente()">${UI.ic('pessoa-mais')}Pôr pessoas</button>` : ''}</div>
      ${her.length ? UI.recorte([['todas', `Todas, ${ps.length}`], ['ficha', `Pela ficha, ${dir.length}`], ['sub', `Por subgrupo, ${her.length}`]], gru.ver, 'gruVer', 'Quais pessoas') : ''}
      ${lista.length ? `<ul class="gru-gente">${lista.map(({ m, via }) => `<li><a class="pes-liga" href="${pesHref(m)}">${pesPessoa(m, `${m.cargo || 'Sem cargo'}${m.status !== 'Ativo' ? ', em pausa' : ''}`)}</a>${via === g.nome ? mexe ? `<button type="button" class="n-bic" aria-label="Tirar ${esc(m.nome)} de ${esc(g.nome)}" onclick="gruTirar(${m.registro}, this)">${UI.ic('fechar')}</button>` : '' : `<a class="n-tag pes-g herdado" href="${gruHref(gru.lista.find(x => x.nome === via) || g)}" data-dica="Está aqui por estar em ${esc(via)}">por ${esc(via)}</a>`}</li>`).join('')}</ul>`
        : `<p class="pes-nada">${gru.ver === 'sub' ? 'Ninguém chegou por um subgrupo.' : 'Ninguém neste grupo ainda.'}</p>`}</section>
    ${gru.temPapeis && can() ? gruPapelHtml(g, cam, papel) : ''}
    ${gruTemArvore() && (filhos.length || can()) ? `<section class="gru-parte"><div class="gru-barra"><h3>Subgrupos <span>${filhos.length || ''}</span></h3>${can() ? `<button type="button" class="btn ghost mini" onclick="gruEditar(null, ${g.id})">Novo subgrupo</button>` : ''}</div>${filhos.length ? `<span class="pes-gs">${filhos.map(f => `<a class="n-tag pes-g" href="${gruHref(f)}">${esc(f.nome)}, ${gruPessoas(f).length}</a>`).join('')}</span>` : `<p class="pes-nada">Quem entrar num subgrupo passa a estar também em ${esc(g.nome)}.</p>`}</section>` : ''}
    ${gruTemArvore() ? `<section class="gru-parte"><h3>Quem responde pelo grupo</h3>${resp.length ? `<div class="pes-varios">${resp.map(m => `<a class="pes-liga" href="${pesHref(m)}">${pesPessoa(m, false, 'p')}</a>`).join('')}</div><p class="n-ajuda">Põe e tira gente daqui e dos grupos de baixo.</p>` : '<p class="pes-nada">Só a administração e o Depto. de Pessoal mexem em quem está aqui.</p>'}</section>` : ''}`;
}
function gruVer(k){ gru.ver = k; gruRedetalhar(); $(`#gr-pessoas .n-recorte [aria-pressed="true"]`)?.focus(); }
function gruMais(bt){
  const g = gruPor(gru.sel);
  NRO.menu(bt, [{ texto:'Editar', icone:'editar', fazer:() => gruEditar(g.id) }, g.quadro !== false && { texto:'Quem enxerga o quadro', icone:'ver', fazer:() => gruQuemVe(g.id) },
    gru.lista.length > 1 && { texto:'Juntar com outro grupo', icone:'fluxo', perigo:true, fazer:() => gruFundir(g.id) }].filter(Boolean), { rotulo:`Ações do grupo ${g.nome}` });
}
/* o papel do grupo: quem está nele, ou num de baixo, recebe. Só admin define */
function gruPapelHtml(g, cam, atual){
  const deCima = cam.slice(0, -1).reverse().find(x => papelDoGrupo(x.id));
  return `<section class="gru-parte"><h3>Papel no portal</h3>${souAdmin() ? UI.campo({ id:'gr-papel', rotulo:'Quem está no grupo passa a ser', valor:atual || '', opcoes:[['', 'Nenhum papel a mais'], ...GRU_PAPEIS.map(k => [k, PAPEIS[k]])], ajuda:'Depto. de Pessoal cuida de pessoas, contas e grupos. Liderança abre todos os módulos e a ficha, sem as ocorrências. Comitê de Seleção cuida do processo seletivo.', extra:{ onchange:`gruPapel(${g.id}, this)` } }) : `<p>${atual ? esc(PAPEIS[atual]) : '<span class="pes-fraco">Nenhum papel a mais</span>'}</p>`}
    ${deCima ? `<p class="n-ajuda">Por estar abaixo de ${esc(deCima.nome)}, quem está aqui também é ${esc(PAPEIS[papelDoGrupo(deCima.id)])}.</p>` : ''}</section>`;
}
async function gruPapel(id, sel){
  const papel = sel.value, n = gruPessoas(gruPor(id)).length;
  if (papel && n && !await NRO.perguntar({ titulo:`Dar o papel ${PAPEIS[papel]}?`, texto:`Vale agora para ${n === 1 ? 'a pessoa que está' : `as ${n} pessoas que estão`} no grupo e para quem entrar depois.`, botao:'Dar o papel', confirma:true })) return gruRedetalhar();
  const r = await pesFazer(null, 'grupo_papel_definir', { p:{ grupo_id:id, papel:papel || null } });
  if (r.ok){ state.grupoPapeis = (state.grupoPapeis || []).filter(x => x.grupo_id !== id); if (papel) state.grupoPapeis.push({ grupo_id:id, papel }); toast(papel ? `Papel do grupo: ${PAPEIS[papel]}.` : 'O grupo ficou sem papel.'); }
  gruRedetalhar();
}

/* ---------- pôr e tirar gente ---------- */
/* quem pode entrar: ativos e em pausa que não estão no grupo pela ficha. Quem já
   está por um subgrupo aparece com o aviso: pôr direto segura a pessoa aqui se
   ela sair do subgrupo */
function gruPorGente(){
  const g = gruPor(gru.sel), ja = new Map(gruPessoas(g).filter(p => p.via !== g.nome).map(p => [p.m.registro, p.via])), cands = orgAtivos().filter(m => !(m.grupos || []).includes(g.nome)).sort(pesPorNome);
  gru.marcados.clear();
  const outros = gru.lista.filter(x => x.id !== g.id && x.ativo !== false).sort(gruOrdem);
  const d = pesForma({ titulo:`Pôr pessoas em ${g.nome}`, tamanho:'larga', botao:'Pôr no grupo',
    corpoHtml:`<div class="pes-campos"><div>${UI.campo({ id:'gr-busca', rotulo:'Buscar', tipo:'search', exemplo:'Nome, cargo, departamento ou grupo', extra:{ autocomplete:'off' } })}</div><div>${UI.campo({ id:'gr-de', rotulo:'Marcar todos de um grupo', opcoes:[['', 'Escolha'], ...outros.map(x => [x.id, x.nome])] })}</div></div>
      <ul class="gru-sel" id="gr-cands">${cands.map(m => `<li data-busca="${esc(norm([m.nome, m.cargo, m.departamento, ...(m.grupos || [])].filter(Boolean).join(' ')))}"><label><input type="checkbox" value="${m.registro}">${pesRetrato(m)}<span><b>${esc(m.nome)}</b><small>${esc(m.cargo || 'Sem cargo')}${ja.has(m.registro) ? `, já está por ${esc(ja.get(m.registro))}` : ''}</small></span></label></li>`).join('')}</ul>
      <p class="pes-nada" id="gr-nada" hidden>Ninguém com esta busca.</p><div id="gr-ganha" aria-live="polite"></div>`,
    enviar:async (f, bt) => {
      const regs = [...gru.marcados]; if (!regs.length){ toast('Marque quem entra.', true); return false; }
      const r = await pesFazer(bt, 'grupo_membros_salvar', { p:{ grupo_id:g.id, adicionar:regs } }); if (!r.ok) return false;
      await pesReler(); const n = r.adicionados ?? regs.length, acima = gruCaminho(g).slice(0, -1).map(x => x.nome).reverse();
      toast(`${n === 1 ? 'Uma pessoa entrou' : `${n} pessoas entraram`} em ${g.nome}${acima.length ? `, e por ele em ${acima.join(' e ')}` : ''}.`); gruDesenhar();
    } });
  const q = s => d.querySelector(s), bt = q('.n-acoes .btn:last-child');
  const conta = () => {
    const n = gru.marcados.size, um = n === 1 && pesMembro([...gru.marcados][0]), ef = um ? pesEfeito(um.grupos || [], [...(um.grupos || []), g.nome], gru.perfis) : pesEfeito([], [g.nome], gru.perfis);
    bt.textContent = n ? `Pôr ${n === 1 ? 'uma pessoa' : `${n} pessoas`}` : 'Pôr no grupo'; bt.disabled = !n;
    q('#gr-ganha').innerHTML = !n ? '' : (n > 1 ? '<p class="n-ajuda">Quem já tinha algo disto por outro grupo continua como está.</p>' : '') + pesEfeitoHtml(ef, 'Nada muda nos acessos: a pessoa já tinha tudo isto por outro grupo.');
  };
  q('#gr-busca').oninput = ev => { const t = norm(ev.target.value); let n = 0; d.querySelectorAll('#gr-cands>li').forEach(li => { li.hidden = !!t && !li.dataset.busca.includes(t); n += !li.hidden; }); q('#gr-nada').hidden = !!n; };
  q('#gr-cands').onchange = ev => { const r = +ev.target.value; ev.target.checked ? gru.marcados.add(r) : gru.marcados.delete(r); conta(); };
  q('#gr-de').onchange = ev => {
    const o = gruPor(+ev.target.value); if (!o) return; const vem = gruPessoas(o).map(p => p.m.registro).filter(r => cands.some(m => m.registro === r));
    vem.forEach(r => { gru.marcados.add(r); const c = d.querySelector(`#gr-cands input[value="${r}"]`); if (c) c.checked = true; }); ev.target.value = ''; conta();
    toast(vem.length ? `${vem.length === 1 ? 'Uma pessoa' : `${vem.length} pessoas`} de ${o.nome} ${vem.length === 1 ? 'marcada' : 'marcadas'}.` : `Todo mundo de ${o.nome} já está em ${g.nome}.`);
  };
  conta(); q('#gr-busca').focus();
}
async function gruTirar(reg, bt){
  const g = gruPor(gru.sel), m = pesMembro(reg), depois = (m.grupos || []).filter(n => n !== g.nome), fica = gruposEfetivos({ grupos:depois }), sai = gruCaminho(g).slice(0, -1).map(x => x.nome).filter(n => !fica.has(n));
  if (!await NRO.perguntar({ titulo:`Tirar ${primeiroNome(m.nome)} de ${g.nome}?`, textoHtml:`${sai.length ? `Sai também de ${esc(sai.join(', '))}.` : fica.has(g.nome) ? 'Continua aqui por um subgrupo.' : 'A pessoa deixa o grupo agora.'}${pesEfeitoHtml(pesEfeito(m.grupos || [], depois, gru.perfis))}`, botao:'Tirar do grupo', perigo:true })) return;
  const r = await pesFazer(bt, 'grupo_membros_salvar', { p:{ grupo_id:g.id, remover:[reg] } }, { certo:`${m.nome} saiu de ${g.nome}.` }); if (!r.ok) return;
  await pesReler(); gruDesenhar();
}

/* ---------- criar, editar e juntar ---------- */
/* o prefixo sai do fim do nome, sem o NRO: NRO_PROJECT_NEBULA vira NEB. Só enquanto ninguém digitou */
function gruSugerir(nome, id){
  const base = (String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[\s_\-.]+/).filter(p => p && p.toUpperCase() !== 'NRO').pop() || '').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
  if (base.length < 2) return ''; let t = base, n = 1; while (gru.lista.some(o => o.id !== id && o.prefixo === t)) t = base + (++n); return t;
}
function gruRespHtml(){
  const l = gru.resp.map(pesMembro).filter(Boolean), fora = orgAtivos().filter(m => !gru.resp.includes(m.registro)).sort(pesPorNome);
  return `<div class="pills-ed">${l.map(m => `<span class="pill-ed">${esc(m.nome)}<button type="button" aria-label="Tirar ${esc(m.nome)}" data-tira="${m.registro}">${UI.ic('fechar')}</button></span>`).join('')}</div><select id="gr-rp" aria-label="Pôr quem responde pelo grupo"><option value="">${l.length ? 'Pôr mais alguém' : 'Escolha quem'}</option>${fora.map(m => `<option value="${m.registro}">${esc(m.nome)}</option>`).join('')}</select>`;
}
function gruEditar(id, pai){
  const g = gruPor(id) || { nome:'', prefixo:'', reservado:false, ativo:true, quadro:true, pai_id:pai ?? null, responsaveis:[] }, arv = gruTemArvore() || !gru.lista.length, fora = id ? gruAbaixo(id) : new Set();
  gru.resp = [...(g.responsaveis || [])];
  const d = pesForma({ titulo:id ? `Editar ${g.nome}` : pai ? `Novo subgrupo de ${gruPor(pai).nome}` : 'Novo grupo', tamanho:'larga', botao:id ? 'Salvar' : 'Criar o grupo',
    corpoHtml:`<div class="pes-campos"><div class="todo">${UI.campo({ id:'gr-nome', rotulo:'Nome', valor:g.nome, exemplo:'NRO_PROJECT_NEBULA', ajuda:id ? 'Renomear corrige a ficha de quem está no grupo.' : '' })}</div>
        <div>${UI.campo({ id:'gr-pref', rotulo:'Prefixo do código', valor:g.prefixo, exemplo:'NEB', ajuda:'De 2 a 6 letras ou números. Abre o código de cada atividade: NEB-14.', extra:{ maxlength:6, autocapitalize:'characters', 'data-codigo':true } })}</div><div>${UI.campo({ id:'gr-ordem', rotulo:'Ordem na lista', tipo:'number', valor:g.ordem ?? 0 })}</div>
        ${arv ? `<div class="todo">${UI.campo({ id:'gr-pai', rotulo:'Dentro de', valor:g.pai_id ?? '', opcoes:[['', 'Nenhum, fica na raiz'], ...gru.lista.filter(x => !fora.has(x.id)).sort(gruOrdem).map(x => [x.id, gruCaminho(x).map(y => y.nome).join(', ')])], ajuda:'Quem estiver neste grupo passa a estar também no de cima.' })}</div>
        <div class="todo">${UI.campo({ id:'gr-desc', rotulo:'Para que serve', valor:g.descricao || '', linhas:2, opcional:true })}</div>` : ''}</div>
      ${arv ? `<label class="check pes-check"><input type="checkbox" id="gr-quadro" ${g.quadro !== false ? 'checked' : ''}><span><b>Tem quadro em Atividades</b><small>Desmarque para grupo guarda-chuva, que existe só para dar acesso.</small></span></label>` : ''}
      <label class="check pes-check" id="gr-vis"${g.quadro === false ? ' hidden' : ''}><input type="checkbox" id="gr-res" ${g.reservado ? 'checked' : ''}><span><b>Quadro fechado</b><small>Só o grupo e quem receber acesso abrem as atividades. Os outros veem que o quadro existe.</small></span></label>
      ${arv ? `<div class="fld"><label for="gr-rp">Quem responde pelo grupo</label><div id="gr-resp">${gruRespHtml()}</div></div>` : ''}
      ${id ? UI.campo({ id:'gr-ativo', rotulo:'Situação', valor:g.ativo === false ? 'nao' : 'sim', opcoes:[['sim', 'Ativo'], ['nao', 'Inativo: some das listas e deixa de passar gente para cima']] }) : ''}`,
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
  if (!p.nome){ UI.erroNoCampo('gr-nome', 'Escreva o nome.'); return false; }
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(p.prefixo)){ UI.erroNoCampo('gr-pref', 'Comece por letra e use de 2 a 6 caracteres, como ORT ou DP2.'); return false; }
  const r = await pesFazer(bt, 'grupo_salvar', { p }, { campos:{ nome:'gr-nome', prefixo:'gr-pref' }, calado:true });
  if (r.status === 'duplicado'){ UI.erroNoCampo(r.campo === 'nome' ? 'gr-nome' : 'gr-pref', `Já existe outro grupo com este ${r.campo === 'nome' ? 'nome' : 'prefixo'}.`); return false; }
  if (!r.ok){ if (r.status !== 'invalido') toast(pesMotivo(r), true); return false; }
  if (arv){
    const e = await pesFazer(bt, 'grupo_estrutura_salvar', { p:{ id:r.id, pai_id:v('#gr-pai') ? +v('#gr-pai') : null, quadro:f.querySelector('#gr-quadro').checked, descricao:v('#gr-desc'), responsaveis:gru.resp } }, { calado:true });
    if (e.status === 'ciclo'){ UI.erroNoCampo('gr-pai', 'Esse grupo está abaixo deste e não pode ficar por cima.'); return false; }
    if (!e.ok){ toast(e.status === 'falta' ? 'O nome foi salvo. Para a árvore, falta a migração db/v19_grupos_hierarquia.sql.' : 'O grupo foi salvo, mas a posição na árvore não.', true); }
  }
  toast(r.renomeados ? `Salvo. A ficha de ${r.renomeados === 1 ? 'uma pessoa' : `${r.renomeados} pessoas`} foi corrigida junto.` : id ? 'Grupo salvo.' : 'Grupo criado.');
  await Promise.all([gruCarregar(), pesReler(), carregarGrupos()]); gru.sel = r.id;
  const g = gruPor(r.id); if (g && location.hash !== gruHref(g)) location.hash = gruHref(g); else gruDesenhar();
}
function gruFundir(id){
  const g = gruPor(id), filhos = gruFilhos(id), pai = gruPor(g.pai_id);
  pesForma({ titulo:`Juntar ${g.nome} com outro grupo`, guia:`Atividades e pessoas passam para o grupo escolhido, com códigos novos no prefixo dele. ${g.nome} deixa de existir.`, botao:'Juntar os grupos', classe:'perigo',
    corpoHtml:`${UI.campo({ id:'fu-alvo', rotulo:'Juntar em', opcoes:[['', 'Escolha o grupo que fica'], ...gru.lista.filter(x => x.id !== id).sort(gruOrdem).map(x => [x.id, `${x.nome} (${x.prefixo})`])] })}
      ${filhos.length ? UI.nota('neutra', `<p>Os subgrupos ${esc(filhos.map(f => f.nome).join(', '))} sobem um nível e ficam ${pai ? `em ${esc(pai.nome)}` : 'na raiz'}.</p>`) : ''}
      ${UI.nota('atencao', `<b>Não dá para desfazer.</b><p>O código antigo fica no histórico de cada atividade, mas quem anotou ${esc(g.prefixo)}-7 não acha mais por esse nome.</p>`)}`,
    enviar:async (f, bt) => {
      const para = +f.querySelector('#fu-alvo').value; if (!para){ UI.erroNoCampo('fu-alvo', 'Escolha o grupo que fica.'); return false; }
      const r = await pesFazer(bt, 'grupo_fundir', { p:{ de:id, para } }, { certo:x => `Agora é ${x.nome}: ${x.atividades} ${x.atividades === 1 ? 'atividade' : 'atividades'} e ${x.pessoas} ${x.pessoas === 1 ? 'pessoa' : 'pessoas'} passaram.` }); if (!r.ok) return false;
      await Promise.all([gruCarregar(), pesReler(), carregarGrupos()]); gru.sel = para; const n = gruPor(para); if (n && location.hash !== gruHref(n)) location.hash = gruHref(n); else gruDesenhar();
    } });
}

/* ---------- quem enxerga o quadro ---------- */
function gruQuemVe(id){
  const g = gruPor(id), corpo = () => {
    const dentro = gruPessoas(g), ids = new Set(dentro.map(p => p.m.registro)), conc = gru.acessos.filter(x => x.grupo_id === id), fora = orgAtivos().filter(m => !ids.has(m.registro) && !conc.some(c => c.registro === m.registro)).sort(pesPorNome);
    return `<h3>Quem enxerga o quadro de ${esc(g.nome)}</h3><p>${g.reservado ? 'Quadro fechado: além do grupo, só quem está na lista abre as atividades.' : 'Quadro aberto: toda a equipe lê. Aqui se dá edição a quem não está no grupo.'}</p>
      <section class="org-parte"><h3>De fora do grupo <span>${conc.length || ''}</span></h3><div id="ac-lista">${UI.lista(conc.map(c => { const m = pesMembro(c.registro) || { nome:`Registro ${c.registro}` }; return UI.item({ iconeHtml:pesRetrato(m), titulo:m.nome, detalhe:m.cargo || '', fimHtml:`<select aria-label="Nível de ${esc(m.nome)}" onchange="gruAcesso(${c.registro}, this.value)">${GRU_NIVEIS.map(([k, t]) => `<option value="${k}"${c.nivel === k ? ' selected' : ''}>${t}</option>`).join('')}</select><button type="button" class="n-bic" aria-label="Tirar o acesso de ${esc(m.nome)}" onclick="gruAcesso(${c.registro}, 'nenhum')">${UI.ic('fechar')}</button>` }); }), '<p class="pes-nada">Ninguém de fora tem acesso.</p>')}</div></section>
      <section class="org-parte"><h3>Dar acesso</h3><div class="pes-campos"><div>${UI.campo({ id:'ac-quem', rotulo:'Pessoa', opcoes:[['', 'Escolha'], ...fora.map(m => [m.registro, m.nome])] })}</div><div>${UI.campo({ id:'ac-nivel', rotulo:'Nível', opcoes:GRU_NIVEIS.map(([k, t, d]) => [k, `${t}: ${d}`]) })}</div></div></section>
      <section class="org-parte"><h3>No grupo <span>${dentro.length}</span></h3><p class="pes-fraco">${esc(dentro.map(p => pesCurto(p.m)).join(', ')) || 'Ninguém ainda.'}</p></section>
      <div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button><button type="button" class="btn solid" id="ac-btn" onclick="gruDarAcesso()">Dar acesso</button></div>`;
  };
  gru.veId = id; gru.veCorpo = corpo; gru.veD = NRO.janela(corpo(), { tamanho:'larga', aoFechar:() => { gru.veD = null; } });
}
function gruDarAcesso(){ const r = +$('#ac-quem').value; if (!r) return UI.erroNoCampo('ac-quem', 'Escolha a pessoa.'); return gruAcesso(r, $('#ac-nivel').value); }
async function gruAcesso(registro, nivel){
  const r = await pesFazer($('#ac-btn'), 'grupo_acesso_salvar', { p:{ grupo_id:gru.veId, registro, nivel } }, { certo:nivel === 'nenhum' ? 'Acesso ao quadro retirado.' : 'Acesso ao quadro salvo.' }); if (!r.ok) return;
  const a = await sb.from('grupo_acessos').select('*'); if (!a.error) gru.acessos = a.data || [];
  if (gru.veD?.open) gru.veD.innerHTML = gru.veCorpo();
}

/* ---------- os acessos que o grupo dá ----------
   Um perfil é a lista de sistemas que entra junto com o grupo. Crítico não
   entra em perfil: só por pedido, com duas confirmações. */
async function gruPerfil(){
  const g = gruPor(gru.sel), pf = (gru.perfis || []).find(f => f.grupo?.id === g.id), r = await pesRpc('sistemas_lista'); if (!r.ok) return toast(pesMotivo(r), true);
  const sis = r.sistemas.filter(i => i.sensibilidade !== 'critico').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), por = id => r.sistemas.find(i => i.id === id), itens = (pf?.itens || []).map(x => ({ item_id:x.item.id, nivel:x.nivel, dias:x.dias || null }));
  const linhas = () => itens.map((x, i) => { const s = por(x.item_id); return `<li>${pesQuadro(s)}<span><b>${esc(s?.nome || 'Fora do catálogo')}</b></span>${s?.niveis?.length ? `<select aria-label="Nível em ${esc(s.nome)}" data-nivel="${i}">${s.niveis.map(n => `<option value="${esc(n.chave)}"${n.chave === x.nivel ? ' selected' : ''}>${esc(n.nome)}</option>`).join('')}</select>` : ''}<button type="button" class="n-bic" data-tira="${i}" aria-label="Tirar ${esc(s?.nome || 'o item')}">${UI.ic('fechar')}</button></li>`; }).join('') || '<li class="pes-nada">Nenhum sistema ainda.</li>';
  const n = gruPessoas(g).length, d = pesForma({ titulo:`Acessos de ${g.nome}`, guia:`Entram com o grupo e saem com ele. Vale para ${n === 1 ? 'a pessoa que está' : `as ${n} pessoas que estão`} nele e para quem chegar.`, botao:'Salvar os acessos', classe:'confirma',
    corpoHtml:`<ul class="pes-da gru-perfil" id="pf-l">${linhas()}</ul>${UI.campo({ id:'pf-i', rotulo:'Pôr um sistema', opcoes:[['', 'Escolha'], ...sis.map(i => [i.id, i.nome])], ajuda:'Sistema crítico só entra por pedido.' })}`,
    enviar:async (f, bt) => {
      const x = await pesFazer(bt, 'perfil_salvar', { p:{ id:pf?.id || null, nome:pf?.nome || g.nome, descricao:pf?.descricao || null, grupo_id:g.id, cargo:pf?.cargo || null, ativo:true, itens } }, { certo:'Acessos do grupo salvos.', campos:{ itens:'pf-i', nome:'pf-i' } }); if (!x.ok) return false;
      gru.perfis = await pesPerfis(true); gruRedetalhar();
    } });
  const l = d.querySelector('#pf-l'), de = () => { l.innerHTML = linhas(); };
  d.querySelector('#pf-i').onchange = ev => { const s = por(ev.target.value) || sis.find(i => String(i.id) === ev.target.value); if (s && !itens.some(x => x.item_id === s.id)) itens.push({ item_id:s.id, nivel:s.niveis?.[0]?.chave || null, dias:s.prazo_padrao_dias || null }); ev.target.value = ''; de(); };
  l.addEventListener('change', ev => { if (ev.target.dataset.nivel) itens[+ev.target.dataset.nivel].nivel = ev.target.value; });
  l.addEventListener('click', ev => { const b = ev.target.closest('[data-tira]'); if (b){ itens.splice(+b.dataset.tira, 1); de(); } });
}

registrarBusca({ fonte:'grupos-pessoas', rotulo:'Grupos', buscar:t => filtrarSimples((state.grupos || []).map(g => ({ codigo:g.prefixo, titulo:g.nome, sub:gruposAcima(g).slice(1).map(x => x.nome).join(', '), href:gruHref(g) })), t, 5) });
