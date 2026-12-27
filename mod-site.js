/* ============================================================
   MÓDULO · SITE (neurodynamics.dev)
   As páginas dos projetos do site: o texto nos três idiomas, a
   família de cor, a animação, o projeto do SOMA a que a página
   corresponde, os números e a produção (artigos, apresentações,
   estudos, parcerias...).

   Dois lugares usam este módulo:
   - Administração › Site institucional (#/admin/site[/numeros|
     /producao]): a gestão escreve e publica tudo;
   - a página do projeto no portal (#/projetos/<CÓDIGO>): o
     supervisor acrescenta números e produção da página dele, que
     chegam como rascunho; a gestão do site publica. Quem vê a
     página do projeto vê o que está no site e o que está esperando.

   A regra mora no banco (2.21.0_site_projetos.sql): o supervisor não
   publica, e o que está no ar só a gestão altera. A tela só não
   oferece o botão que o banco recusaria.

   Depende da casca para: sb, $, esc, toast, falha, abreModal,
   fechaModal, nomeDe, podeGerir, podeStudio, state; da biblioteca, UI e
   NRO. O estilo (.si-*) fica em css/fotos.css.
   ============================================================ */

const siteM = { projetos:[], somaProjetos:[], numeros:[], saidas:[], sel:null, idioma:'pt',
                aba:'', alvo:null, contexto:null, ed:null };

const SITE_URL_PUB = 'https://neurodynamics.dev';
/* o português primeiro; o inglês é a coluna base (o site abre em inglês) */
const SITE_IDIOMAS = [ { k:'pt', lb:'PT', sf:'_pt' }, { k:'en', lb:'EN', sf:'' }, { k:'fr', lb:'FR', sf:'_fr' } ];
const SITE_FAMILIAS = [['ion','Ion'],['neuron','Neuron'],['glia','Glia'],['retina','Retina'],['nexo','Nexo'],
  ['dendrito','Dendrito'],['lumen','Lúmen'],['ritmo','Ritmo'],['impulso','Impulso'],['plexo','Plexo'],['iris','Íris']];
/* as animações que o site tem em anim/<nome>.html */
const SITE_ANIMACOES = [['opalina','Opalina: diafragma na UTI'],['orion','Órion: pedalada no leito da UTI'],
  ['calima','Calima: triciclo com eletroestimulação'],['nebula','Nebula: EEG e eletroestimulação'],
  ['gaia','Gaia: revisão sistemática'],['equio','Équio: tDCS e GVS'],['zefiro','Zéfiro: controle pelo olhar'],
  ['aurora','Aurora: digitalização 3D']];
const SITE_STATUS = [['In progress','Em andamento'],['Ready to start','Pronto para iniciar'],['Completed','Concluído'],
  ['On hold','Em pausa'],['Concept','Conceito'],['Applied research','Pesquisa aplicada'],['Prototype','Protótipo'],
  ['In development','Em desenvolvimento'],['Field pilot','Piloto em campo']];
const SITE_UNIDADES = [['','sem unidade'],['%','% (porcentagem)'],['pp','pontos percentuais'],['h','horas'],['dias','dias'],
  ['semanas','semanas'],['meses','meses'],['min','minutos'],['s','segundos'],['ms','milissegundos'],['mA','mA'],['Hz','Hz'],
  ['x','vezes (×)'],['mil','mil'],['milhoes','milhões'],['ano','ano (sem ponto de milhar)']];
const SITE_PREFIXOS = [['','nenhum'],['mais_de','mais de'],['ate','até'],['cerca_de','cerca de'],
  ['menos','sinal de menos (−)'],['mais','sinal de mais (+)']];
const SITE_TIPOS = [['artigo','Artigo'],['apresentacao','Apresentação'],['estudo','Estudo'],['parceria','Parceria'],
  ['premio','Prêmio'],['patente','Patente'],['software','Software']];
const SITE_SITUACOES = [['planejado','Planejado'],['em_andamento','Em andamento'],['submetido','Submetido'],['aceito','Aceito'],
  ['publicado','Publicado'],['apresentado','Apresentado'],['concluido','Concluído']];
const rotuloDe = (lista, k) => (lista.find(x => x[0] === k) || [k, k])[1];
const siteGestor = () => podeGerir();

/* o texto em três idiomas: o recorte troca qual deles aparece */
const siteRecorte = (id, atual, fazer) => `<div id="${id}">${UI.recorte(SITE_IDIOMAS.map(l => [l.k, l.lb]), atual, fazer, 'Idioma do texto')}</div>`;
const siteMarca = (id, k) => $('#' + id)?.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', SITE_IDIOMAS[i].k === k));
/* erro no campo, com o foco nele; antes de conferir de novo, limpa os de antes */
const siteFalta = (id, texto) => UI.erroNoCampo(id, texto);
const siteLimpa = () => document.querySelectorAll('#modal [aria-invalid], #site-painel [aria-invalid]').forEach(c => UI.erroNoCampo(c.id, '', false));
const siteFora = p => p.publicado ? `<a class="btn ghost" href="${SITE_URL_PUB}/#/projects/${encodeURIComponent(p.slug)}" target="_blank" rel="noopener">Ver no site${UI.ic('externo')}</a>` : UI.estado('rascunho', 'Fora do site');
const siteEspera = id => siteNumerosDe(id).filter(n => !n.publicado).length + siteSaidasDe(id).filter(s => !s.publicado).length;
const siteEsperando = n => n === 1 ? '1 item aguarda publicação' : `${n} itens aguardam publicação`;

/* "57%", "mais de 15 milhões", "−1,78 dia", "13 a 30 Hz", "2025": como o site mostra, em português */
function siteNumeroTexto(n){
  const casas = Math.min(2, Math.max(0, +n.casas || 0));
  const f = v => Number(v).toLocaleString('pt-BR', { minimumFractionDigits:casas, maximumFractionDigits:casas, useGrouping:n.unidade !== 'ano' });
  const ate = n.valor_ate != null && n.valor_ate !== '' ? Number(n.valor_ate) : null;
  const plural = Math.abs(ate ?? Number(n.valor)) >= 2;
  const UN = { '%':'%', pp:' p.p.', h:' h', dias:plural ? ' dias' : ' dia', semanas:plural ? ' semanas' : ' semana',
    meses:plural ? ' meses' : ' mês', min:' min', s:' s', ms:' ms', mA:' mA', Hz:' Hz', x:'×', mil:' mil',
    milhoes:plural ? ' milhões' : ' milhão' };
  const pre = { mais_de:'mais de ', ate:'até ', cerca_de:'cerca de ', menos:'−', mais:'+' }[n.prefixo] || '';
  return pre + f(n.valor) + (ate != null ? ' a ' + f(ate) : '') + (UN[n.unidade] || '');
}
const siteSituacao = it => it.publicado ? UI.estado('aprovado', 'No site') : UI.estado('rascunho', 'Rascunho');
/* o supervisor mexe só no que ainda não foi publicado; a gestão, em tudo */
const sitePodeItem = (it, pode) => pode && (siteGestor() || !it.publicado);
const siteErro = e => /no_ar/.test(e?.message || '') ? 'só a gestão do site altera o que foi publicado'
  : /row-level security|42501/.test(e?.message || '') ? 'sem permissão para editar esta página' : (e?.message || 'erro inesperado');

/* ============================================================
   CARGA
   ============================================================ */
async function siteCarregar(){
  const [sp, pj, nu, sa] = await Promise.all([
    sb.from('site_projetos').select('*').order('ordem', { ascending:true }).order('nome', { ascending:true }),
    sb.from('projetos').select('id,codigo,nome,supervisor,status').order('nome', { ascending:true }),
    sb.from('site_projeto_numeros').select('*').order('ordem', { ascending:true }),
    sb.from('site_projeto_saidas').select('*').order('ordem', { ascending:true })
  ]);
  if (sp.error) throw sp.error;
  siteM.projetos = sp.data || [];
  siteM.somaProjetos = pj.error ? [] : (pj.data || []);
  /* sem a 2.21.0 as duas tabelas não existem: a tela avisa, o resto funciona */
  siteM.semMigracao = !!(nu.error || sa.error);
  siteM.numeros = nu.error ? [] : (nu.data || []);
  siteM.saidas = sa.error ? [] : (sa.data || []);
}
const siteNumerosDe = id => siteM.numeros.filter(n => n.site_projeto_id === id)
  .sort((a, b) => (a.ordem - b.ordem) || String(a.criado_em).localeCompare(String(b.criado_em)));
const siteSaidasDe = id => siteM.saidas.filter(s => s.site_projeto_id === id)
  .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')) || (a.ordem - b.ordem));

/* ============================================================
   ADMINISTRAÇÃO › SITE INSTITUCIONAL
   ============================================================ */
async function siteAdmin(el, aba){
  siteM.alvo = el; siteM.contexto = 'admin'; siteM.aba = ['numeros','producao'].includes(aba) ? aba : '';
  el.innerHTML = UI.secao({ corpoHtml:UI.esqueleto(4) });
  try{ await siteCarregar(); }
  catch(e){
    el.innerHTML = UI.nota('erro', `<b>As páginas do site não carregaram.</b><p>${esc(e.message)}. Confira se as migrações <code>soma_v09_site.sql</code>, <code>soma_v13_site_idiomas.sql</code> e <code>2.21.0_site_projetos.sql</code> foram aplicadas.</p>`);
    return;
  }
  if (!siteM.sel || !siteM.projetos.find(p => p.id === siteM.sel)) siteM.sel = siteM.projetos[0]?.id || null;
  siteDesenharAdmin();
}

function siteDesenharAdmin(){
  const el = siteM.alvo; if (!el) return;
  const itens = siteM.projetos.map(p => { const n = siteEspera(p.id);
    return UI.item({ onclick:`siteSelecionar('${p.id}')`, atual:p.id === siteM.sel, titulo:p.nome, dados:{ 'data-id':p.id },
      detalhe:[`/${p.slug}`, n ? siteEsperando(n) : ''].filter(Boolean).join(', '), fimHtml:p.publicado ? '' : UI.estado('rascunho', 'Fora do site') }); });
  el.innerHTML = `${siteM.semMigracao ? UI.nota('atencao', 'Números e produção dependem da migração <code>2.21.0_site_projetos.sql</code>. O texto das páginas continua editável.') : ''}
    <div class="si-grade">
      <div class="n-lateral">${UI.secao({ titulo:'Projetos', info:'Na ordem do site. Cada projeto publicado tem página própria em neurodynamics.dev.',
        acaoHtml:`<button type="button" class="btn ghost" onclick="siteNovoProjeto()">${UI.ic('mais')}Novo projeto</button>`,
        corpoHtml:`<div id="site-lista">${UI.lista(itens, UI.vazio({ texto:'Nenhum projeto.' }))}</div>` })}
        ${podeStudio() ? UI.secao({ solta:true, corpoHtml:UI.item({ href:'#/studio/config/imprensa', iconeHtml:UI.quadro('publicacao'), titulo:'Vídeos e matérias', detalhe:'Seção Quem somos, no Studio' }) }) : ''}</div>
      <div id="site-painel"></div>
    </div>`;
  siteDesenharPainel();
}
function siteSelecionar(id){
  siteM.sel = id; siteDesenharAdmin();
  document.querySelector('#site-lista [aria-current="true"]')?.focus({ preventScroll:true });
  /* em uma coluna, a página fica embaixo da lista */
  if (matchMedia('(max-width:1080px)').matches) $('#site-painel')?.scrollIntoView({ block:'start' });
}

function siteDesenharPainel(){
  const el = $('#site-painel'); if (!el) return;
  const p = siteM.projetos.find(x => x.id === siteM.sel);
  if (!p){ el.innerHTML = UI.secao({ corpoHtml:UI.vazio({ texto:'Nenhum projeto selecionado.' }) }); return; }
  const nn = siteNumerosDe(p.id).length, ns = siteSaidasDe(p.id).length;
  el.innerHTML = UI.secoes([['', 'Página', '#/admin/site'], ['numeros', 'Números', '#/admin/site/numeros', nn], ['producao', 'Produção', '#/admin/site/producao', ns]], siteM.aba, 'Partes da página')
    + UI.secao({ titulo:p.nome, acaoHtml:siteFora(p), corpoHtml:`${p.atualizado_em ? `<p class="n-ajuda si-quando">Atualizada ${esc(UI.quando(p.atualizado_em))}</p>` : ''}<div id="site-aba"></div>` });
  if (siteM.aba === 'numeros') return siteListaNumeros($('#site-aba'), p, true);
  if (siteM.aba === 'producao') return siteListaSaidas($('#site-aba'), p, true);
  siteFormPagina($('#site-aba'), p);
}

/* ---------------- a página: texto, cor, animação ---------------- */
function siteFormPagina(el, p){
  const pjs = [['', 'Nenhum'], ...siteM.somaProjetos.map(x => [x.id, `${x.codigo}, ${x.nome}`])], C = UI.campo, larga = h => `<div class="full">${h}</div>`;
  const fases = SITE_STATUS.some(s => s[0] === p.status) ? SITE_STATUS : [...SITE_STATUS, [p.status, p.status]];
  el.innerHTML = `
    <div class="form-grid">
      ${C({ id:'sp-nome', rotulo:'Nome', valor:p.nome })}
      ${C({ id:'sp-slug', rotulo:'Endereço', valor:p.slug, ajuda:'Minúsculas, números e hífen' })}
      ${C({ id:'sp-status', rotulo:'Fase', valor:p.status, opcoes:fases })}
      ${C({ id:'sp-ordem', rotulo:'Ordem no site', tipo:'number', valor:p.ordem })}
      ${C({ id:'sp-familia', rotulo:'Família de cor', valor:p.familia, opcoes:[['', 'Nenhuma'], ...SITE_FAMILIAS], info:'Cor secundária do manual da marca, usada na página inteira.' })}
      ${C({ id:'sp-anim', rotulo:'Animação', valor:p.animacao, opcoes:[['', 'Nenhuma'], ...SITE_ANIMACOES] })}
      ${larga(C({ id:'sp-projeto', rotulo:'Projeto do SOMA', valor:p.projeto_id, opcoes:pjs, info:'O supervisor deste projeto acrescenta números e produção pela página dele no portal.' }))}
      <div class="full si-textos"><div class="n-tit"><span class="n-rot">Textos</span>${UI.info('O site mostra o idioma de quem lê. Sem tradução, usa o inglês e depois o português.', 'Sobre os textos')}</div>
        ${siteRecorte('sp-idiomas', siteM.idioma, 'siteTrocaIdioma')}
        ${SITE_IDIOMAS.map(l => `<div data-idioma="${l.k}" ${l.k === siteM.idioma ? '' : 'hidden'}>
          ${C({ id:'sp-tagline' + l.sf, rotulo:`Frase (${l.lb})`, valor:p['tagline' + l.sf], info:'Fica sob o nome e diz o que o projeto faz.', extra:{ maxlength:140 } })}
          ${C({ id:'sp-resumo' + l.sf, rotulo:`Resumo (${l.lb})`, valor:p['resumo' + l.sf], linhas:3, info:'Uma ou duas frases, para o início do site e o topo da página.', extra:{ maxlength:400 } })}
          ${C({ id:'sp-descricao' + l.sf, rotulo:`Motivação (${l.lb})`, valor:p['descricao' + l.sf], linhas:6, info:'Seção “Por que existe”: até dois parágrafos curtos, separados por uma linha em branco. O primeiro sai em letra grande.', extra:{ maxlength:1200 } })}
        </div>`).join('')}
      </div>
      ${larga(C({ id:'sp-tags', rotulo:'Áreas, em inglês', valor:(p.tags || []).join(', '), ajuda:'Separadas por vírgula' }))}
      ${larga(C({ id:'sp-imagem', rotulo:'Imagem', tipo:'url', valor:p.imagem_url, exemplo:'https://…', info:'Em branco, o site usa o pôster da animação.' }))}
      <div class="fld full"><label class="check"><input id="sp-pub" type="checkbox" ${p.publicado ? 'checked' : ''}> Publicado no site</label></div>
    </div>
    <div class="n-acoes">
      <button type="button" class="btn perigo" onclick="siteExcluirProjeto('${p.id}')">Excluir</button>
      <button type="button" class="btn solid" id="sp-salvar" onclick="NRO.ocupado(this,()=>siteSalvarProjeto('${p.id}'))">Salvar alterações</button>
    </div>`;
}
function siteTrocaIdioma(k){
  siteM.idioma = k; siteMarca('sp-idiomas', k);
  document.querySelectorAll('[data-idioma]').forEach(d => d.hidden = d.dataset.idioma !== k);
}
function siteLerProjeto(){
  const v = {
    nome: $('#sp-nome').value.trim(),
    slug: $('#sp-slug').value.trim().toLowerCase(),
    status: $('#sp-status').value || 'In progress',
    ordem: parseInt($('#sp-ordem').value, 10) || 100,
    familia: $('#sp-familia').value || null,
    animacao: $('#sp-anim').value || null,
    projeto_id: $('#sp-projeto').value || null,
    tags: $('#sp-tags').value.split(',').map(s => s.trim()).filter(Boolean),
    imagem_url: $('#sp-imagem').value.trim() || null,
    publicado: $('#sp-pub').checked
  };
  SITE_IDIOMAS.forEach(l => ['tagline','resumo','descricao'].forEach(c => {
    v[c + l.sf] = $('#sp-' + c + l.sf).value.trim() || null;
  }));
  return v;
}
async function siteSalvarProjeto(id){
  const v = siteLerProjeto(); siteLimpa();
  if (!v.nome) return siteFalta('sp-nome', 'Informe o nome do projeto.');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.slug)) return siteFalta('sp-slug', 'Use só minúsculas, números e hífen, como nova-ideia.');
  if (v.imagem_url && !/^https:\/\//.test(v.imagem_url)) return siteFalta('sp-imagem', 'Use um endereço que comece com https://.');
  if (v.projeto_id && siteM.projetos.some(p => p.id !== id && p.projeto_id === v.projeto_id))
    return siteFalta('sp-projeto', 'Projeto já ligado a outra página. Desligue a outra antes.');
  try{
    const { error } = await sb.from('site_projetos').update(v).eq('id', id);
    if (error) throw error;
    toast(v.publicado ? 'Página salva e no ar.' : 'Página salva, fora do site.');
    await siteRecarregar();
  }catch(e){ toast('Página não salva: ' + siteErro(e) + '.', true); }
}
async function siteNovoProjeto(){
  abreModal(`<div class="n-tit"><h3>Novo projeto no site</h3>${UI.info('O projeto começa fora do site. Para publicar, marque “Publicado no site” na página dele.', 'Sobre o projeto novo')}</div>
    ${UI.campo({ id:'snp-nome', rotulo:'Nome', extra:{ maxlength:60, autocomplete:'off', autofocus:'' } })}
    <div class="n-acoes">
      <button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" onclick="NRO.ocupado(this,siteCriarProjeto)">Criar projeto</button></div>`);
  setTimeout(() => $('#snp-nome')?.focus(), 30);
}
async function siteCriarProjeto(){
  const nome = $('#snp-nome').value.trim(); siteLimpa();
  if (!nome) return siteFalta('snp-nome', 'Informe o nome do projeto.');
  const slug = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  if (siteM.projetos.some(p => p.slug === slug)) return siteFalta('snp-nome', `O endereço /projects/${slug} já está em uso. Informe outro nome.`);
  try{
    const { data, error } = await sb.from('site_projetos')
      .insert({ nome, slug, publicado:false, status:'Concept', ordem: 100 + siteM.projetos.length * 10 }).select().single();
    if (error) throw error;
    fechaModal();
    toast('Projeto criado, fora do site.');
    siteM.sel = data?.id || null; siteM.aba = '';
    if (location.hash !== '#/admin/site') location.hash = '#/admin/site'; else await siteRecarregar();
  }catch(e){ toast('Projeto não criado: ' + siteErro(e) + '.', true); }
}
async function siteExcluirProjeto(id){
  const p = siteM.projetos.find(x => x.id === id);
  const n = siteNumerosDe(id).length + siteSaidasDe(id).length;
  if (!await NRO.perguntar({ titulo:`Excluir ${p?.nome || 'o projeto'} do site?`, texto:`${n ? `${n === 1 ? 'O item de números ou produção também sai' : `Os ${n} itens de números e produção também saem`}. ` : ''}Não é possível desfazer. Para tirar do ar por um tempo, desmarque “Publicado no site”.`, botao:'Excluir projeto', perigo:true })) return;
  try{
    const { error } = await sb.from('site_projetos').delete().eq('id', id);
    if (error) throw error;
    toast('Projeto excluído.');
    siteM.sel = null;
    await siteRecarregar();
  }catch(e){ toast('Projeto não excluído: ' + siteErro(e) + '.', true); }
}

/* ---------------- números ---------------- */
const siteRotulo = n => n.rotulo_pt || n.rotulo || n.rotulo_fr || '';
/* rascunho traz quem mandou: é o que a gestão confere antes de publicar */
const siteColSituacao = { chave:'situacao', nome:'Situação', ordena:false, valor:it => it.publicado ? 'No site' : 'Rascunho',
  html:it => siteSituacao(it) + (!it.publicado && it.criado_por ? `<small>de ${esc(nomeDe(it.criado_por))}</small>` : '') };
function siteListaNumeros(el, p, pode){
  const novo = pode ? `<button type="button" class="btn ghost" onclick="siteModalNumero('${p.id}')">${UI.ic('mais')}Novo número</button>` : '';
  el.innerHTML = UI.tabela({ id:'site-num', rotulo:`Números de ${p.nome}`, linhas:siteNumerosDe(p.id), chave:n => n.id, lembrar:false, nomeDe:siteNumeroTexto, extraHtml:novo,
    vazio:{ texto:'Nenhum número.', acaoHtml:novo }, acoes:siteTemAcao(siteNumerosDe(p.id), pode) ? n => siteAcoes('numero', n, pode) : undefined,
    colunas:[
      { chave:'numero', nome:'Número', ordena:false, largura:'24%', valor:siteNumeroTexto, html:n => `<b class="si-n">${esc(siteNumeroTexto(n))}</b>` },
      { chave:'diz', nome:'Descrição', ordena:false, largura:'38%', valor:siteRotulo, html:n => `${esc(siteRotulo(n))}${n.origem === 'literatura' && n.fonte ? `<small>${esc(n.fonte)}</small>` : ''}` },
      { chave:'origem', nome:'Origem', ordena:false, valor:n => n.origem === 'projeto' ? 'Projeto' : 'Literatura' }, siteColSituacao] });
}
/* sem nada para fazer em nenhuma linha, a coluna de ações nem aparece */
const siteTemAcao = (l, pode) => l.some(it => sitePodeItem(it, pode));
function siteAcoes(tipo, it, pode){
  if (!sitePodeItem(it, pode)) return [];
  const tab = tipo === 'numero' ? 'site_projeto_numeros' : 'site_projeto_saidas';
  return [{ texto:'Editar', icone:'editar', fazer:() => tipo === 'numero' ? siteModalNumero(it.site_projeto_id, it.id) : siteModalSaida(it.site_projeto_id, it.id) },
    siteGestor() ? { texto:it.publicado ? 'Retirar do site' : 'Publicar no site', icone:it.publicado ? 'ocultar' : 'mundo', fazer:() => sitePublicar(tab, it.id, !it.publicado) } : null,
    '-', { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => siteExcluirItem(tab, it.id) }].filter(Boolean);
}

function siteCamposIdioma(prefixo, it, campo, rotulo, max, info){
  return `<div class="si-textos">${siteRecorte('ed-idiomas', 'pt', 'siteEdIdioma')}
    ${SITE_IDIOMAS.map(l => `<div data-ed-idioma="${l.k}" ${l.k === 'pt' ? '' : 'hidden'}>${UI.campo({ id:`${prefixo}-${campo}${l.sf}`, rotulo:`${rotulo} (${l.lb})`, valor:it?.[campo + l.sf], linhas:2, info,
      extra:{ maxlength:max, oninput:prefixo === 'sn' ? 'sitePrevia()' : null } })}</div>`).join('')}</div>`;
}
function siteEdIdioma(k){
  siteMarca('ed-idiomas', k);
  document.querySelectorAll('[data-ed-idioma]').forEach(d => d.hidden = d.dataset.edIdioma !== k);
}
/* o idioma que está à vista na janela: é nele que o erro aparece */
const siteEdSf = () => SITE_IDIOMAS.find(l => l.k === document.querySelector('[data-ed-idioma]:not([hidden])')?.dataset.edIdioma)?.sf ?? '_pt';
const siteSoRascunho = () => siteGestor() ? '' : UI.info('Fica como rascunho até a gestão do site publicar.', 'Sobre a publicação');
const siteNum = s => { const t = String(s ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  /* 1.284,5 ou 1284.5: o último separador é o decimal quando há só um tipo com casas */
  const n = Number(/,/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) ? n : NaN; };

function siteModalNumero(siteId, id){
  const n = id ? siteM.numeros.find(x => x.id === id) : null;
  siteM.ed = { siteId, id:id || null };
  const fmt = v => v == null ? '' : String(v).replace('.', ',');
  const C = UI.campo, larga = (h, at = '') => `<div class="full" ${at}>${h}</div>`, previa = { oninput:'sitePrevia()' };
  abreModal(`<div class="n-tit"><h3>${n ? 'Editar número' : 'Novo número'}</h3>${siteSoRascunho()}</div>
    <p class="si-previa" id="sn-previa" aria-live="polite"></p>
    ${UI.opcoes({ nome:'sn-origem', rotulo:'Origem', valor:n?.origem || 'literatura', aoMudar:'siteOrigem(this.value)', itens:[
      { valor:'literatura', nome:'Literatura', detalhe:'Exige fonte' }, { valor:'projeto', nome:'Projeto', detalhe:'Medido ou definido pela equipe' }] })}
    <div class="form-grid">
      ${C({ id:'sn-pre', rotulo:'Antes do número', valor:n?.prefixo, opcoes:SITE_PREFIXOS, extra:{ onchange:'sitePrevia()' } })}
      ${C({ id:'sn-valor', rotulo:'Valor', valor:fmt(n?.valor), exemplo:'57 ou 1,78', extra:{ inputmode:'decimal', ...previa } })}
      ${C({ id:'sn-ate', rotulo:'Fim da faixa', opcional:true, valor:fmt(n?.valor_ate), exemplo:'30', extra:{ inputmode:'decimal', ...previa } })}
      ${C({ id:'sn-casas', rotulo:'Casas decimais', valor:String(n?.casas ?? 0), opcoes:['0', '1', '2'], extra:{ onchange:'sitePrevia()' } })}
      ${C({ id:'sn-uni', rotulo:'Unidade', valor:n?.unidade, opcoes:SITE_UNIDADES, extra:{ onchange:'sitePrevia()' } })}
      ${C({ id:'sn-ordem', rotulo:'Ordem', tipo:'number', valor:n?.ordem ?? (siteNumerosDe(siteId).length + 1) * 10 })}
      ${larga(siteCamposIdioma('sn', n, 'rotulo', 'Descrição', 240, 'A frase que vem depois do número, como “menor área das fibras do diafragma depois de 18 a 69 horas de ventilação”.'))}
      ${larga(C({ id:'sn-fonte', rotulo:'Fonte', valor:n?.fonte, exemplo:'Autor et al., Revista, ano', extra:{ maxlength:200 } }), 'data-so-lit')}
      ${larga(C({ id:'sn-url', rotulo:'Link da fonte', opcional:true, tipo:'url', valor:n?.fonte_url, exemplo:'https://doi.org/…' }), 'data-so-lit')}
      ${siteGestor() ? `<div class="fld full"><label class="check"><input id="sn-pub" type="checkbox" ${n?.publicado ? 'checked' : ''}> Publicado no site</label></div>` : ''}
    </div>
    <div class="n-acoes">
      <button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="sn-salvar" onclick="NRO.ocupado(this,siteSalvarNumero)">${n ? 'Salvar número' : 'Adicionar número'}</button></div>`, 'largo', true);
  siteOrigem(n?.origem || 'literatura');
}
function siteOrigem(k){
  document.querySelectorAll('[data-so-lit]').forEach(d => d.hidden = k !== 'literatura');
  sitePrevia();
}
function siteLerNumero(){
  const origem = document.querySelector('input[name="sn-origem"]:checked')?.value || 'literatura';
  const v = { origem, prefixo:$('#sn-pre').value, valor:siteNum($('#sn-valor').value), valor_ate:siteNum($('#sn-ate').value),
    casas:+$('#sn-casas').value || 0, unidade:$('#sn-uni').value, ordem:parseInt($('#sn-ordem').value, 10) || 100,
    fonte: origem === 'literatura' ? ($('#sn-fonte').value.trim() || null) : null,
    fonte_url: origem === 'literatura' ? ($('#sn-url').value.trim() || null) : null };
  SITE_IDIOMAS.forEach(l => { v['rotulo' + l.sf] = $('#sn-rotulo' + l.sf).value.trim() || null; });
  if ($('#sn-pub')) v.publicado = $('#sn-pub').checked;
  return v;
}
function sitePrevia(){
  const el = $('#sn-previa'); if (!el) return;
  const v = siteLerNumero();
  el.innerHTML = v.valor == null || Number.isNaN(v.valor) ? '' : `<b>${esc(siteNumeroTexto(v))}</b> ${esc(v.rotulo_pt || v.rotulo || '')}`;
}
async function siteSalvarNumero(){
  const v = siteLerNumero(), ed = siteM.ed; siteLimpa();
  if (v.valor == null || Number.isNaN(v.valor)) return siteFalta('sn-valor', 'Informe um número, como 57 ou 1,78.');
  if (Number.isNaN(v.valor_ate)) return siteFalta('sn-ate', 'Informe um número, como 30.');
  if (v.valor_ate != null && v.valor_ate <= v.valor) return siteFalta('sn-ate', 'O fim da faixa precisa ser maior que o valor.');
  if (!v.rotulo && !v.rotulo_pt && !v.rotulo_fr) return siteFalta('sn-rotulo' + siteEdSf(), 'Preencha a descrição em pelo menos um idioma.');
  if (v.origem === 'literatura' && !v.fonte) return siteFalta('sn-fonte', 'Informe a fonte: autor, revista e ano.');
  if (v.fonte_url && !/^https?:\/\//.test(v.fonte_url)) return siteFalta('sn-url', 'Use um endereço que comece com https://.');
  try{
    const q = ed.id ? sb.from('site_projeto_numeros').update(v).eq('id', ed.id)
                    : sb.from('site_projeto_numeros').insert({ ...v, site_projeto_id:ed.siteId });
    const { error } = await q;
    if (error) throw error;
    fechaModal();
    toast(siteGestor() ? (v.publicado ? 'Número salvo e publicado.' : 'Número salvo, fora do site.') : 'Número salvo como rascunho.');
    await siteRecarregar();
  }catch(e){ toast('Número não salvo: ' + siteErro(e) + '.', true); }
}

/* ---------------- produção ---------------- */
function siteListaSaidas(el, p, pode){
  const novo = pode ? `<button type="button" class="btn ghost" onclick="siteModalSaida('${p.id}')">${UI.ic('mais')}Novo item</button>` : '';
  el.innerHTML = UI.tabela({ id:'site-prod', rotulo:`Produção de ${p.nome}`, linhas:siteSaidasDe(p.id), chave:s => s.id, lembrar:false, nomeDe:s => s.titulo, extraHtml:novo,
    vazio:{ texto:'Nenhum item de produção.', acaoHtml:novo }, acoes:siteTemAcao(siteSaidasDe(p.id), pode) ? s => siteAcoes('saida', s, pode) : undefined,
    colunas:[
      { chave:'titulo', nome:'Título', ordena:false, largura:'42%', valor:s => s.titulo, html:s => `<b>${esc(s.titulo)}</b>${s.veiculo ? `<small>${esc(s.veiculo)}</small>` : ''}` },
      { chave:'tipo', nome:'Tipo', ordena:false, valor:s => rotuloDe(SITE_TIPOS, s.tipo), html:s => `${esc(rotuloDe(SITE_TIPOS, s.tipo))}<small>${esc(rotuloDe(SITE_SITUACOES, s.situacao))}</small>` },
      { chave:'data', nome:'Data', ordena:false, valor:s => s.data, html:s => s.data ? esc(UI.dataCurta(s.data)) : '' }, siteColSituacao] });
}
function siteModalSaida(siteId, id){
  const s = id ? siteM.saidas.find(x => x.id === id) : null;
  siteM.ed = { siteId, id:id || null };
  const C = UI.campo, larga = (h, at = '') => `<div class="full" ${at}>${h}</div>`;
  abreModal(`<div class="n-tit"><h3>${s ? 'Editar item de produção' : 'Novo item de produção'}</h3>${siteSoRascunho()}</div>
    <div class="form-grid si-form">
      ${C({ id:'ss-tipo', rotulo:'Tipo', valor:s?.tipo || 'artigo', opcoes:SITE_TIPOS, extra:{ onchange:'siteTipoSaida()' } })}
      ${C({ id:'ss-sit', rotulo:'Situação', valor:s?.situacao || 'em_andamento', opcoes:SITE_SITUACOES })}
      ${larga(C({ id:'ss-titulo', rotulo:'Título', valor:s?.titulo, extra:{ maxlength:300 } }))}
      ${larga(C({ id:'ss-veiculo', rotulo:'Revista, evento ou registro', valor:s?.veiculo, exemplo:'CBEB 2026, J Neural Eng, PROSPERO…', extra:{ maxlength:200 } }), 'data-nao-parc')}
      ${C({ id:'ss-data', rotulo:'Data', tipo:'date', valor:s?.data })}
      ${C({ id:'ss-ordem', rotulo:'Ordem', tipo:'number', valor:s?.ordem ?? 100, info:'Vale entre itens da mesma data ou sem data.' })}
      ${larga(C({ id:'ss-url', rotulo:'Link', opcional:true, tipo:'url', valor:s?.url, exemplo:'https://doi.org/…' }))}
      ${larga(C({ id:'ss-img', rotulo:'Logo', opcional:true, valor:s?.imagem_url, exemplo:'assets/visuri.png', ajuda:'Endereço https ou arquivo de assets/ do site' }), 'data-so-parc')}
      ${larga(siteCamposIdioma('ss', s, 'nota', 'Nota curta', 240))}
      ${siteGestor() ? `<div class="fld full"><label class="check"><input id="ss-pub" type="checkbox" ${s?.publicado ? 'checked' : ''}> Publicado no site</label></div>` : ''}
    </div>
    <div class="n-acoes">
      <button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="ss-salvar" onclick="NRO.ocupado(this,siteSalvarSaida)">${s ? 'Salvar item' : 'Adicionar item'}</button></div>`, 'largo', true);
  siteTipoSaida();
}
function siteTipoSaida(){
  const parc = $('#ss-tipo').value === 'parceria';
  document.querySelectorAll('[data-so-parc]').forEach(d => d.hidden = !parc);
  document.querySelectorAll('[data-nao-parc]').forEach(d => d.hidden = parc);
  document.querySelector('label[for="ss-titulo"]').textContent = parc ? 'Instituição parceira' : 'Título, como foi publicado';
  /* o exemplo diz o que cabe na nota: o papel da instituição ou o contexto do trabalho */
  SITE_IDIOMAS.forEach(l => { $('#ss-nota' + l.sf).placeholder = parc ? 'Estrutura e execução dos testes clínicos' : 'Revisão de escopo apresentada no CBEB'; });
}
async function siteSalvarSaida(){
  siteLimpa();
  const ed = siteM.ed, parc = $('#ss-tipo').value === 'parceria';
  const v = { tipo:$('#ss-tipo').value, situacao:$('#ss-sit').value, titulo:$('#ss-titulo').value.trim(),
    veiculo: parc ? null : ($('#ss-veiculo').value.trim() || null), data:$('#ss-data').value || null,
    ordem:parseInt($('#ss-ordem').value, 10) || 100, url:$('#ss-url').value.trim() || null,
    imagem_url: parc ? ($('#ss-img').value.trim() || null) : null };
  SITE_IDIOMAS.forEach(l => { v['nota' + l.sf] = $('#ss-nota' + l.sf).value.trim() || null; });
  if ($('#ss-pub')) v.publicado = $('#ss-pub').checked;
  if (!v.titulo) return siteFalta('ss-titulo', parc ? 'Informe o nome da instituição.' : 'Informe o título, como foi publicado.');
  if (v.url && !/^https?:\/\//.test(v.url)) return siteFalta('ss-url', 'Use um endereço que comece com https://.');
  if (v.imagem_url && !/^(https:\/\/|assets\/[a-z0-9._-]+$)/.test(v.imagem_url))
    return siteFalta('ss-img', 'Use um endereço https ou um arquivo de assets/ do site, como assets/visuri.png.');
  try{
    const q = ed.id ? sb.from('site_projeto_saidas').update(v).eq('id', ed.id)
                    : sb.from('site_projeto_saidas').insert({ ...v, site_projeto_id:ed.siteId });
    const { error } = await q;
    if (error) throw error;
    fechaModal();
    toast(siteGestor() ? (v.publicado ? 'Item salvo e publicado.' : 'Item salvo, fora do site.') : 'Item salvo como rascunho.');
    await siteRecarregar();
  }catch(e){ toast('Item não salvo: ' + siteErro(e) + '.', true); }
}

/* ---------------- publicar e excluir ---------------- */
async function sitePublicar(tabela, id, sim){
  try{
    const { error } = await sb.from(tabela).update({ publicado:sim }).eq('id', id);
    if (error) throw error;
    toast(sim ? 'Publicado no site.' : 'Retirado do site.');
    await siteRecarregar();
  }catch(e){ toast(`Não foi possível ${sim ? 'publicar' : 'retirar'}: ${siteErro(e)}.`, true); }
}
async function siteExcluirItem(tabela, id){
  const lista = tabela === 'site_projeto_numeros' ? siteM.numeros : siteM.saidas;
  const it = lista.find(x => x.id === id);
  const nome = tabela === 'site_projeto_numeros' ? siteNumeroTexto(it || {}) : (it?.titulo || '');
  if (!await NRO.perguntar({ titulo:'Excluir o item?', texto:`${nome}. ${it?.publicado ? 'Sai também do site. ' : ''}Não é possível desfazer.`, botao:'Excluir', perigo:true })) return;
  try{
    const { error } = await sb.from(tabela).delete().eq('id', id);
    if (error) throw error;
    toast('Item excluído.');
    await siteRecarregar();
  }catch(e){ toast('Item não excluído: ' + siteErro(e) + '.', true); }
}

async function siteRecarregar(){
  try{ await siteCarregar(); }catch(e){ return falha(e, 'Não foi possível recarregar'); }
  if (siteM.contexto === 'admin'){
    if (!siteM.sel || !siteM.projetos.find(p => p.id === siteM.sel)) siteM.sel = siteM.projetos[0]?.id || null;
    siteDesenharAdmin();
  } else if (siteM.contexto === 'projeto') siteDesenharNoProjeto();
}

/* ============================================================
   NA PÁGINA DO PROJETO (#/projetos/<CÓDIGO>)
   ============================================================ */
async function siteNoProjeto(el, pj){
  siteM.alvo = el; siteM.contexto = 'projeto'; siteM.pj = pj;
  try{ await siteCarregar(); }
  catch(_){ el.innerHTML = ''; return; }
  siteDesenharNoProjeto();
}
function siteDesenharNoProjeto(){
  const el = siteM.alvo, pj = siteM.pj; if (!el || !pj) return;
  const p = siteM.projetos.find(x => x.projeto_id === pj.id);
  const pode = siteGestor() || (pj.supervisor != null && pj.supervisor === state.perfil?.registro);
  if (!p){
    el.innerHTML = siteGestor() ? UI.secao({ titulo:'No site', info:'A ligação é feita no campo “Projeto do SOMA” da página do site.',
      corpoHtml:UI.vazio({ texto:'Nenhuma página ligada a este projeto.', acaoHtml:'<a class="btn ghost" href="#/admin/site">Abrir site institucional</a>' }) }) : '';
    return;
  }
  const espera = siteEspera(p.id);
  el.innerHTML = UI.secao({ id:'site-no-pj', titulo:'No site', acaoHtml:siteFora(p),
    info:pode && !siteGestor() ? 'O que o supervisor adiciona fica como rascunho até a gestão do site publicar.' : '',
    corpoHtml:`${espera ? `<p class="n-ajuda si-quando">${maiuscula(siteEsperando(espera))}</p>` : ''}
      <h3 class="si-sub">Números</h3><div id="site-pj-num"></div>
      <h3 class="si-sub">Produção</h3><div id="site-pj-saidas"></div>` });
  siteListaNumeros($('#site-pj-num'), p, pode);
  siteListaSaidas($('#site-pj-saidas'), p, pode);
}

/* ============================================================
   O QUE ESTE MÓDULO SABE ACHAR
   ============================================================ */
registrarBusca({
  fonte:'site', rotulo:'Site',
  buscar: (t) => siteGestor() ? filtrarSimples(siteM.projetos.map(p => ({ titulo:p.nome, sub:'Página do site', href:'#/admin/site' })), t, 6) : []
});
