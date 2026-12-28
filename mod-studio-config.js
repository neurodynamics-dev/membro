/* ============================================================
   MÓDULO · STUDIO: configurações
   Sob demanda, chamado pelo mod-studio.
     #/studio/config/acesso     quem usa e quem aprova
     #/studio/config/contas     contas das redes e chaves dos bancos de imagem
     #/studio/config/imprensa   a imprensa do site
     #/studio/config/recursos   onde estão as fotos e os vídeos

   Acesso e contas são da gestão do Studio (admin e quem aprova). A
   imprensa, dela e de admin/pessoal (como o painel do site). Os recursos,
   de todos que entram no Studio.
   ============================================================ */
const ST_ABAS_CONFIG = [['acesso', 'Acesso e aprovação'], ['contas', 'Contas e integrações'], ['imprensa', 'Imprensa do site'], ['recursos', 'Recursos de imagem']];
const stGestor = () => podeAprovarStudio();
const stEditaImprensa = () => podeAprovarStudio() || can();
const stSoLeitura = quem => UI.nota('neutra', `Somente leitura. Edição: ${quem}.`);
async function stConfig(aba){
  if (!ST_ABAS_CONFIG.some(a => a[0] === aba)) aba = 'acesso';
  const nova = (fn, texto) => `<button type="button" class="btn solid" onclick="${fn}">${UI.ic('mais')}${texto}</button>`, impr = aba === 'imprensa' && stEditaImprensa();
  $('#main').innerHTML = stTopo('Configurações', { info:{ imprensa:'Aparece em “Quem somos”, no site institucional, e no site do processo seletivo. A ordem daqui é a ordem dos sites.', recursos:'Para usar uma foto daqui no criador, baixe a imagem e envie pelo editor.' }[aba],
      acoes:aba === 'recursos' ? [nova('stRecModal()', 'Novo recurso')] : impr ? [`<button type="button" class="btn ghost" onclick="stImpModal('materia')">${UI.ic('mais')}Nova matéria</button>`, nova("stImpModal('video')", 'Novo vídeo')] : [] })
    + stNav('config') + UI.secoes(ST_ABAS_CONFIG.map(([k, l]) => [k, l, '#/studio/config/' + k]), aba, 'Configurações do Studio') + `<div id="st-cfg">${stEsqueleto(4)}</div>`;
  return { acesso:stCfgAcesso, contas:stCfgContas, imprensa:stCfgImprensa, recursos:stCfgRecursos }[aba]();
}

/* ---------------- acesso e aprovação ---------------- */
function stGruposPicker(id, sel, pode){
  const gs = (state.grupos || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  return `<div class="st-gp" id="${id}" role="group">${gs.map(g => `<label class="check"><input type="checkbox" value="${g.id}"${sel.includes(g.id) ? ' checked' : ''}${pode ? '' : ' disabled'} onchange="stCfgResumo()">
      <span>${esc(g.nome)}${g.pai_id && grupoPorId(g.pai_id) ? ` <small>em ${esc(grupoPorId(g.pai_id).nome)}</small>` : ''}</span></label>`).join('') || '<p class="n-ajuda">Os grupos não carregaram.</p>'}</div>`;
}
const stMarcados = id => [...document.querySelectorAll(`#${id} input:checked`)].map(i => +i.value);
function stQuemEsta(ids){
  const nomes = new Set(ids.map(i => grupoPorId(i)?.nome).filter(Boolean));
  return (state.membros || []).filter(m => ['Ativo', 'Em pausa / avaliação'].includes(m.status)
    && [...gruposEfetivos(m)].some(n => nomes.has(n)));
}
function stCfgResumo(){
  const a = stMarcados('st-gp-acesso'), p = stMarcados('st-gp-aprov'), ea = stQuemEsta([...a, ...p]), ep = stQuemEsta(p);
  const bloco = (nome, l, sem) => `<div><h3>${nome}</h3><p>${l.length ? `${l.length} ${l.length === 1 ? 'pessoa' : 'pessoas'}` : sem}</p>${l.length ? UI.pessoas(l, 8) : ''}</div>`;
  $('#st-cfg-res').innerHTML = bloco('Entram', ea, 'Somente admin') + bloco('Aprovam', ep, 'Somente admin');
}
function stCfgAcesso(){
  const c = state.studioCfg || {}, pode = stGestor(), dis = pode ? {} : { disabled:'' };
  $('#st-cfg').innerHTML = `${pode ? '' : stSoLeitura('admin e aprovadores')}<div class="n-objeto"><div>
      ${UI.secao({ titulo:'Grupos que usam o Studio', info:'Quem está num subgrupo também entra. Admin e quem aprova entram sempre.', corpoHtml:stGruposPicker('st-gp-acesso', c.grupos_acesso || [], pode) })}
      ${UI.secao({ titulo:'Grupos que aprovam', info:'Aprovam antes de a publicação ficar pronta, exceto a que enviaram. Também configuram o Studio.', corpoHtml:stGruposPicker('st-gp-aprov', c.grupos_aprovadores || [], pode) })}
      ${UI.secao({ titulo:'Regras', corpoHtml:`<div class="form-grid">${UI.campo({ id:'st-min', rotulo:'Aprovações necessárias', opcoes:[[1, '1'], [2, '2'], [3, '3']], valor:c.aprovacoes_minimas || 1, extra:dis })}</div>
        <div class="st-chave"><label class="check"><input type="checkbox" id="st-lemb"${c.lembrete_email !== false ? ' checked' : ''}${pode ? '' : ' disabled'}><span>Lembrete por e-mail na véspera</span></label>${UI.info('Vai para o responsável e, se faltar a aprovação, para quem aprova. Chega também a quem escolheu receber só o resumo.', 'Sobre o lembrete')}</div>
        ${pode ? '<div class="n-acoes"><button type="button" class="btn solid" onclick="NRO.ocupado(this,stCfgSalvarAcesso)">Salvar</button></div>' : ''}` })}</div>
    <aside class="n-lateral">${UI.secao({ titulo:'Pessoas', corpoHtml:'<div class="st-cfg-res" id="st-cfg-res" role="status"></div>' })}</aside></div>`;
  $('#st-gp-acesso').setAttribute('aria-label', 'Grupos que usam o Studio'); $('#st-gp-aprov').setAttribute('aria-label', 'Grupos que aprovam');
  stCfgResumo();
}
async function stCfgSalvarAcesso(){
  const dados = { grupos_acesso: stMarcados('st-gp-acesso'), grupos_aprovadores: stMarcados('st-gp-aprov'),
    aprovacoes_minimas: +$('#st-min').value, lembrete_email: $('#st-lemb').checked };
  if (!dados.grupos_aprovadores.length && !await NRO.perguntar({ titulo:'Salvar sem grupo aprovador?', texto:'Somente admin poderá aprovar publicações.', botao:'Salvar' })) return;
  const eu = (state.membros || []).find(m => m.registro === stEu());
  const nomes = new Set(dados.grupos_aprovadores.map(i => grupoPorId(i)?.nome));
  if (!souAdmin() && !tenhoPapel('lideranca') && ![...gruposEfetivos(eu)].some(n => nomes.has(n))
      && !await NRO.perguntar({ titulo:'Perder o acesso a esta página?', texto:'Nenhum dos grupos aprovadores escolhidos inclui você. Depois de salvar, só um aprovador ou admin poderá mudar as configurações.', botao:'Salvar', perigo:true })) return;
  const { data, error } = await sb.from('studio_config').update(dados).eq('id', true).select();
  if (error || (Array.isArray(data) && !data.length)) return toast('Não foi possível salvar' + (error ? ': ' + error.message : ': sem permissão.'), true);
  await carregarStudioConfig();
  toast('Configuração salva.');
  if (!podeStudio()){ location.hash = '#/'; return; }
  stCfgAcesso();
}

/* ---------------- contas e integrações ---------------- */
/* O usuário vai nas artes (@neurodynamics); o link, no rodapé do Full
   mailer (v30). Sem link, o mailer monta o que der pelo usuário
   (linkDaConta, na casca): o exemplo do campo mostra o que vai sair. */
const ST_CONTAS = [['instagram', 'Instagram', '@neurodynamics'], ['linkedin', 'LinkedIn', 'NeuroDynamics'], ['youtube', 'YouTube', '@neurodynamics'],
  ['tiktok', 'TikTok', '@neurodynamics'], ['x', 'X', '@neurodynamics'], ['facebook', 'Facebook', 'NeuroDynamics'], ['site', 'Site', 'neurodynamics.dev']];
function stCfgContas(){
  const c = state.studioCfg || {}, contas = c.contas || {}, links = c.links || {}, pode = stGestor(), dis = pode ? '' : ' disabled';
  const fora = (url, texto) => `<a href="${url}" target="_blank" rel="noopener">${texto}</a>`;
  const chave = (titulo, id, rotulo, valor, info, passos) => UI.secao({ titulo, info, corpoHtml:`${UI.campo({ id, rotulo, valor:valor || '', extra:pode ? {} : { disabled:'' } })}<details class="st-passos-txt"><summary>Obter a chave</summary><ol>${passos.map(x => `<li>${x}</li>`).join('')}</ol></details>` });
  $('#st-cfg').innerHTML = `${pode ? '' : stSoLeitura('admin e aprovadores')}
    ${UI.secao({ titulo:'Contas da equipe', info:'O nome do perfil entra no rodapé das artes, e o link, no rodapé dos e-mails. Sem link, o e-mail usa o endereço montado pelo nome do perfil, exceto no LinkedIn e no Facebook.',
      corpoHtml:`<div class="st-contas"><div aria-hidden="true"><span>Rede</span><span>Perfil</span><span>Link</span></div>
        ${ST_CONTAS.map(([k, l, ph]) => `<div><b>${l}</b>
          <input id="ct-${k}" value="${esc(contas[k] || '')}" placeholder="${ph}"${dis} oninput="stCfgLinkPh('${k}')" aria-label="${l}: perfil">
          <input id="lk-${k}" type="url" value="${esc(links[k] || '')}" placeholder="${esc(linkDaConta(k, { contas }) || 'https://…')}"${dis} aria-label="${l}: link"></div>`).join('')}</div>` })}
    <div class="st-chaves">${chave('Unsplash', 'ct-us', 'Access Key', c.unsplash_chave, 'Com a chave, a busca acontece dentro do criador e o crédito do fotógrafo entra junto. Sem ela, a foto entra por link.',
      [`Entrar em ${fora('https://unsplash.com/oauth/applications', 'unsplash.com/oauth/applications')} com a conta da equipe.`, 'Em “New Application”, aceitar os termos e dar um nome.', 'Copiar a “Access Key”, e não a “Secret Key”. A chave de demonstração permite 50 buscas por hora.'])}
    ${chave('Pexels', 'ct-px', 'API Key', c.pexels_chave, 'Com a chave, o banco de imagens também busca no Pexels.',
      [`Entrar em ${fora('https://www.pexels.com/api/', 'pexels.com/api')} com a conta da equipe.`, 'Solicitar a chave e copiar a “API Key”.'])}</div>
    ${pode ? '<div class="n-acoes"><button type="button" class="btn solid" onclick="NRO.ocupado(this,stCfgSalvarContas)">Salvar</button></div>' : ''}`;
}
/* o exemplo do link acompanha o usuário digitado */
function stCfgLinkPh(k){
  const el = $('#lk-' + k); if (el) el.placeholder = linkDaConta(k, { contas: { [k]: $('#ct-' + k).value.trim() } }) || 'https://…';
}
async function stCfgSalvarContas(){
  const contas = Object.fromEntries(ST_CONTAS.map(([k]) => [k, $('#ct-' + k).value.trim()]).filter(([, v]) => v));
  const links = Object.fromEntries(ST_CONTAS.map(([k]) => [k, $('#lk-' + k).value.trim()]).filter(([, v]) => v));
  const ruim = Object.entries(links).find(([, v]) => !/^https?:\/\/\S+$/i.test(v));
  ST_CONTAS.forEach(([k]) => $('#lk-' + k).removeAttribute('aria-invalid'));
  if (ruim){ $('#lk-' + ruim[0]).setAttribute('aria-invalid', 'true'); $('#lk-' + ruim[0]).focus(); return toast(`O link de ${ST_CONTAS.find(([k]) => k === ruim[0])[1]} precisa começar com https://.`, true); }
  const dados = { contas, links, unsplash_chave: $('#ct-us').value.trim() || null, pexels_chave: $('#ct-px').value.trim() || null };
  let { data, error } = await sb.from('studio_config').update(dados).eq('id', true).select();
  let semLinks = false;
  /* sem a 2.24.0, a coluna da chave do Pexels não existe: salva o resto */
  if (error && /pexels/.test(error.message || '')){
    delete dados.pexels_chave;
    ({ data, error } = await sb.from('studio_config').update(dados).eq('id', true).select());
  }
  /* sem a v30, a coluna dos links não existe: salva o resto e avisa */
  if (error && /links/.test(error.message || '')){
    delete dados.links; semLinks = true;
    ({ data, error } = await sb.from('studio_config').update(dados).eq('id', true).select());
  }
  if (error || (Array.isArray(data) && !data.length)) return toast('Não foi possível salvar' + (error ? ': ' + error.message : ': sem permissão.'), true);
  await carregarStudioConfig();
  toast(semLinks ? 'Usuários salvos. Os links precisam da migração v30.' : 'Contas salvas.', semLinks);
  stCfgContas();
}

/* ---------------- imprensa do site ---------------- */
function stYoutubeId(v){
  const t = String(v || '').trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  const m = t.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/);
  return m ? m[1] : '';
}
async function stCfgImprensa(){
  const { data, error } = await sb.from('site_imprensa').select('*').order('ordem').order('criado_em');
  if (!$('#st-cfg')) return;
  if (error){ $('#st-cfg').innerHTML = stFalhou('A imprensa não carregou.', error, 'stCfgImprensa()'); return; }
  studioM.imprensa = data || [];
  const pode = stEditaImprensa(), lista = (tipo, titulo, vazio) => { const l = studioM.imprensa.filter(i => i.tipo === tipo);
    return UI.secao({ titulo, acaoHtml:`<span class="n-n">${l.length || ''}</span>`, corpoHtml:UI.lista(l.map((i, n) => stImpItem(i, n, l.length, pode)), UI.vazio({ titulo:vazio })) }); };
  $('#st-cfg').innerHTML = `${pode ? '' : stSoLeitura('gestão do Studio, admin e Depto. de Pessoal')}${lista('video', 'Vídeos', 'Nenhum vídeo. O carrossel não aparece no site.')}${lista('materia', 'Matérias', 'Nenhuma matéria. Os cartões não aparecem no site.')}`;
}
function stImpItem(i, n, tot, pode){
  const nome = i.titulo || i.veiculo || 'Sem título', bt = (icone, rot, d, off) => `<button type="button" class="n-bic p so-largo" aria-label="${rot} ${esc(nome)}" data-dica="${rot}" onclick="stImpOrdem('${i.id}',${d})"${off ? ' disabled' : ''}>${UI.ic(icone)}</button>`;
  return UI.item({ classe:'st-imp', titulo:nome, detalhe:[i.titulo ? i.veiculo : '', i.ano].filter(Boolean).join(', '),
    iconeHtml:i.tipo === 'video' && i.youtube ? `<img class="st-imp-th" src="https://img.youtube.com/vi/${esc(i.youtube)}/mqdefault.jpg" alt="" loading="lazy">` : UI.quadro(i.tipo === 'video' ? 'video' : 'documento'),
    fimHtml:`${i.publicado ? '' : UI.estado('rascunho', 'Fora do site')}${pode ? `${bt('cima', 'Subir', -1, !n)}${bt('baixo', 'Descer', 1, n === tot - 1)}<button type="button" class="n-bic p" aria-haspopup="menu" aria-label="Outras ações de ${esc(nome)}" onclick="stImpMenu(this,'${i.id}')">${UI.ic('opcoes')}</button>` : ''}` });
}
function stImpMenu(bt, id){
  const i = studioM.imprensa.find(x => x.id === id), l = studioM.imprensa.filter(x => x.tipo === i.tipo), n = l.indexOf(i);
  NRO.menu(bt, [{ texto:'Editar', icone:'editar', fazer:() => stImpModal(i.tipo, id) }, ...(n ? [{ texto:'Subir', icone:'cima', fazer:() => stImpOrdem(id, -1) }] : []), ...(n < l.length - 1 ? [{ texto:'Descer', icone:'baixo', fazer:() => stImpOrdem(id, 1) }] : []), { texto:i.publicado ? 'Tirar do site' : 'Publicar no site', icone:i.publicado ? 'fechar' : 'publicacao', fazer:() => stImpPublicar(id, !i.publicado) }, '-',
    { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => stImpApagar(id) }]);
}
function stImpModal(tipo, id){
  const i = studioM.imprensa?.find(x => x.id === id) || {}, video = tipo === 'video';
  abreModal(`<h3>${id ? 'Editar' : video ? 'Novo' : 'Nova'} ${video ? 'vídeo' : 'matéria'}</h3>
    ${video ? `${UI.campo({ id:'im-yt', rotulo:'Link do YouTube', valor:i.youtube ? 'https://youtu.be/' + i.youtube : '', exemplo:'https://www.youtube.com/watch?v=…', info:'O vídeo pode ser “não listado”, mas não “privado”, e o canal precisa permitir a incorporação.', extra:{ oninput:'stImpPrevia()' } })}<div id="im-prev" class="st-imp-prev"></div>` : ''}
    ${UI.campo({ id:'im-tit', rotulo:video ? 'Título' : 'Manchete, como foi publicada', valor:i.titulo || '', opcional:video, info:video ? 'Sem título, o veículo vira o rótulo.' : '' })}
    <div class="form-grid">${UI.campo({ id:'im-vei', rotulo:'Veículo', valor:i.veiculo || '', exemplo:'TV UFMG' })}${UI.campo({ id:'im-ano', rotulo:'Ano', valor:i.ano || '', exemplo:String(new Date().getFullYear()) })}</div>
    ${UI.campo({ id:'im-url', rotulo:'Link da matéria', tipo:'url', valor:i.url || '', exemplo:'https://…', opcional:video, info:video ? 'Vira o botão “Fonte” do vídeo.' : '' })}
    <label class="check"><input type="checkbox" id="im-pub"${i.publicado === false ? '' : ' checked'}><span>Publicar no site</span></label>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" onclick="NRO.ocupado(this,()=>stImpSalvar('${tipo}','${id || ''}'))">Salvar</button></div>`, '', true);
  if (video) stImpPrevia();
  $(video ? '#im-yt' : '#im-tit').focus();
}
function stImpPrevia(){
  const v = $('#im-yt')?.value.trim(), id = stYoutubeId(v), el = $('#im-prev'); if (!el) return;
  el.innerHTML = id ? `<img src="https://img.youtube.com/vi/${esc(id)}/mqdefault.jpg" alt="Miniatura do vídeo">` : '';
  UI.erroNoCampo('im-yt', v && !id ? 'O endereço não é de um vídeo do YouTube.' : '', false);
}
async function stImpSalvar(tipo, id){
  const d = { tipo, titulo: $('#im-tit').value.trim() || null, veiculo: $('#im-vei').value.trim() || null,
    ano: $('#im-ano').value.trim() || null, url: $('#im-url').value.trim() || null, publicado: $('#im-pub').checked };
  ['im-yt', 'im-tit', 'im-vei', 'im-url'].forEach(k => UI.erroNoCampo(k, ''));
  if (tipo === 'video'){ d.youtube = stYoutubeId($('#im-yt').value);
    if (!UI.erroNoCampo('im-yt', d.youtube ? '' : 'Informe o link do vídeo no YouTube.')) return;
    if (!UI.erroNoCampo('im-vei', d.titulo || d.veiculo ? '' : 'Informe o veículo ou o título.')) return; }
  else if (!UI.erroNoCampo('im-tit', d.titulo ? '' : 'Informe a manchete.') || !UI.erroNoCampo('im-url', d.url ? '' : 'Informe o link da matéria.')) return;
  if (!UI.erroNoCampo('im-url', d.url && !/^https?:\/\//i.test(d.url) ? 'O link precisa começar com https://.' : '')) return;
  if (!id) d.ordem = (Math.max(0, ...studioM.imprensa.filter(x => x.tipo === tipo).map(x => x.ordem || 0)) + 10);
  const q = id ? sb.from('site_imprensa').update(d).eq('id', id) : sb.from('site_imprensa').insert(d);
  const { error } = await q;
  if (error) return toast('Não foi possível salvar: ' + error.message, true);
  fechaModal(); toast(d.publicado ? 'Salvo e publicado no site.' : 'Salvo, fora do site.'); stCfgImprensa();
}
async function stImpOrdem(id, d){
  const i = studioM.imprensa.find(x => x.id === id);
  const lista = studioM.imprensa.filter(x => x.tipo === i.tipo);
  const n = lista.indexOf(i), outro = lista[n + d]; if (!outro) return;
  /* reescreve a ordem da lista inteira, de 10 em 10: nada empata */
  [lista[n], lista[n + d]] = [lista[n + d], lista[n]];
  const r = await Promise.all(lista.map((x, k) => (x.ordem === (k + 1) * 10) ? null : sb.from('site_imprensa').update({ ordem: (k + 1) * 10 }).eq('id', x.id)));
  if (r.some(x => x?.error)) toast('Parte da ordem não foi salva. Tente de novo.', true);
  await stCfgImprensa();
  document.querySelector(`.st-imp button[onclick="stImpOrdem('${id}',${d})"]:enabled, .st-imp button[onclick^="stImpOrdem('${id}'"]:enabled`)?.focus();
}
async function stImpPublicar(id, v){
  const { error } = await sb.from('site_imprensa').update({ publicado: v }).eq('id', id);
  if (error) return toast('Não foi possível mudar: ' + error.message, true);
  toast(v ? 'Publicado no site.' : 'Tirado do site.'); stCfgImprensa();
}
async function stImpApagar(id){
  if (!await NRO.perguntar({ titulo:'Excluir da imprensa?', texto:'Não é possível desfazer. Para esconder sem excluir, tire do site.', botao:'Excluir', perigo:true })) return;
  const { error } = await sb.from('site_imprensa').delete().eq('id', id);
  if (error) return toast('Não foi possível excluir: ' + error.message, true);
  toast('Excluído da imprensa.'); stCfgImprensa();
}

/* ---------------- recursos de imagem ---------------- */
const ST_RECURSO_TIPOS = { pasta:'Pasta do Drive', album:'Álbum compartilhado', repositorio:'Repositório', banco:'Banco de imagens', video:'Vídeos', marca:'Marca e logos', outro:'Outro' };
const ST_RECURSO_ICONE = { pasta:'pasta', album:'galeria', repositorio:'codigo', banco:'imagem', video:'video', marca:'marca', outro:'link' };
async function stCfgRecursos(){
  const { data, error } = await sb.from('studio_recursos').select('*').order('ordem').order('titulo');
  if (!$('#st-cfg')) return;
  if (error){ $('#st-cfg').innerHTML = stFalhou('Os recursos não carregaram.', error, 'stCfgRecursos()'); return; }
  studioM.recursos = data || [];
  const porTipo = Object.keys(ST_RECURSO_TIPOS).map(t => [t, studioM.recursos.filter(r => r.tipo === t)]).filter(([, l]) => l.length);
  $('#st-cfg').innerHTML = porTipo.length ? porTipo.map(([t, l]) => UI.secao({ titulo:ST_RECURSO_TIPOS[t], corpoHtml:UI.lista(l.map(stRecItem)) })).join('') : UI.secao({ corpoHtml:UI.vazio({ titulo:'Nenhum recurso.' }) });
}
function stRecItem(r){
  let host = ''; try { host = new URL(r.url).host.replace(/^www\./, ''); } catch(e){}
  const pode = r.criado_por === stEu() || stGestor();
  return UI.item({ classe:'st-rec', iconeHtml:UI.quadro(ST_RECURSO_ICONE[r.tipo] || 'link'), detalhe:[r.descricao, host].filter(Boolean).join(', '),
    tituloHtml:`<a class="n-cobre" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.titulo)}</a>`,
    fimHtml:`${UI.ic('abrir-fora')}${pode ? `<button type="button" class="n-bic p" aria-haspopup="menu" aria-label="Ações de ${esc(r.titulo)}" onclick="stRecMenu(this,'${r.id}')">${UI.ic('opcoes')}</button>` : ''}` });
}
const stRecMenu = (bt, id) => NRO.menu(bt, [{ texto:'Editar', icone:'editar', fazer:() => stRecModal(id) }, '-', { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => stRecApagar(id) }]);
function stRecModal(id){
  const r = (studioM.recursos || []).find(x => x.id === id) || {};
  abreModal(`<h3>${id ? 'Editar recurso' : 'Novo recurso'}</h3>
    ${UI.campo({ id:'rc-tit', rotulo:'Nome', valor:r.titulo || '', exemplo:'Fotos do Cybathlon 2024' })}
    <div class="form-grid">${UI.campo({ id:'rc-tipo', rotulo:'Tipo', opcoes:Object.entries(ST_RECURSO_TIPOS), valor:r.tipo || 'pasta' })}${UI.campo({ id:'rc-url', rotulo:'Link', tipo:'url', valor:r.url || '', exemplo:'https://drive.google.com/…' })}</div>
    ${UI.campo({ id:'rc-desc', rotulo:'Conteúdo', linhas:2, valor:r.descricao || '', opcional:true })}
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" onclick="NRO.ocupado(this,()=>stRecSalvar('${id || ''}'))">Salvar</button></div>`, '', true);
}
async function stRecSalvar(id){
  const d = { titulo: $('#rc-tit').value.trim(), tipo: $('#rc-tipo').value, url: $('#rc-url').value.trim(), descricao: $('#rc-desc').value.trim() || null };
  if (!UI.erroNoCampo('rc-tit', d.titulo ? '' : 'Informe o nome.')) return;
  if (!UI.erroNoCampo('rc-url', !d.url ? 'Informe o link.' : /^https?:\/\//i.test(d.url) ? '' : 'O link precisa começar com https://.')) return;
  const { error } = id ? await sb.from('studio_recursos').update(d).eq('id', id)
    : await sb.from('studio_recursos').insert({ ...d, criado_por: stEu() });
  if (error) return toast('Não foi possível salvar: ' + error.message, true);
  fechaModal(); toast('Recurso salvo.'); stCfgRecursos();
}
async function stRecApagar(id){
  if (!await NRO.perguntar({ titulo:'Excluir o recurso?', texto:'Ele sai desta lista. O conteúdo do link continua onde está.', botao:'Excluir', perigo:true })) return;
  const { error } = await sb.from('studio_recursos').delete().eq('id', id);
  if (error) return toast('Não foi possível excluir: ' + error.message, true);
  toast('Recurso excluído.'); stCfgRecursos();
}
