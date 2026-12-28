/* ============================================================
   SELEÇÃO: O SITE E A EDIÇÃO
     #/selecao/publicacoes  edital, avisos e resultados
     #/selecao/faq          perguntas frequentes do site
     #/selecao/config       a edição, o cronograma e o comitê

   Desce com qualquer uma das três (PS_PARTES, em mod-selecao.js) e usa
   de lá: PS, PS_SETS, PS_TIPO_PUB, psConta, psV, psConferir, psJanela,
   psGravar, psTentar, psFaltaV11, psTab.
   ============================================================ */
const PS_FASES_ETAPA = [['divulgacao', 'Divulgação'], ['inscricao', 'Inscrição'], ['dinamica', 'Dinâmica'], ['entrevista', 'Entrevista'], ['trainee', 'Trainee'], ['resultado', 'Resultado'], ['outro', 'Outro']];
const PS_ST_EDICAO = [['rascunho', 'Rascunho'], ['publicada', 'Publicada'], ['encerrada', 'Encerrada']];
const psNoAr = (on, fora) => UI.estado(on ? 'aprovado' : 'rascunho', on ? 'No ar' : fora);

/* ============================================================
   PUBLICAÇÕES
   ============================================================ */
const psNomesNaLista = p => PS_SETS[p.tipo] ? PS.candidatos.filter(c => PS_SETS[p.tipo].includes(c.status)).length : null;
function psPublicacoes(){
  $('#sel-corpo').innerHTML = UI.tabela({ id:'ps-pubs', rotulo:'Publicações', linhas:PS.pubs, conta:['publicação', 'publicações'], nomeDe:p => p.titulo, abrir:p => psEditarPub(p.id), sempreBarra:true,
    extraHtml:'<button type="button" class="btn solid" onclick="psEditarPub()">Nova publicação</button>',
    colunas:[
      { chave:'titulo', nome:'Publicação', cel:'nome', valor:p => p.titulo, html:p => `${esc(p.titulo)}<small>${esc(PS_TIPO_PUB[p.tipo] || p.tipo)}</small>` },
      { chave:'nomes', nome:'Nomes na lista', cel:'rot', num:true, valor:p => psNomesNaLista(p) ?? '' },
      { chave:'data', nome:'Data', valor:p => p.publicado_em || p.criado_em || '', html:p => esc(p.publicado ? UI.dataCurta(p.publicado_em) : `Criada em ${UI.dataCurta(p.criado_em)}`) },
      { chave:'sit', nome:'Situação', cel:'fim', valor:p => p.publicado ? 'No ar' : 'Rascunho', html:p => psNoAr(p.publicado, 'Rascunho') },
      { chave:'pub', nome:'', cel:'nao', ordena:false, html:p => p.publicado ? '' : `<button type="button" class="btn ghost mini" onclick="psPublicar('${esc(p.id)}',true)">Publicar</button>` }],
    acoes:p => [{ texto:'Editar', icone:'editar', fazer:() => psEditarPub(p.id) }, { texto:p.publicado ? 'Tirar do site' : 'Publicar', icone:p.publicado ? 'ocultar' : 'megafone', fazer:() => psPublicar(p.id, !p.publicado) },
      { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => psExcluirPub(p.id) }],
    vazio:{ titulo:'Nenhuma publicação criada.' } });
}
function psEditarPub(id){
  const p = id ? PS.pubs.find(x=>x.id===id) : null;
  psJanela({ titulo:p ? 'Editar publicação' : 'Nova publicação', persistente:true,
    corpoHtml:UI.campo({ id:'ps-pb-tipo', rotulo:'Tipo', valor:p?.tipo, opcoes:Object.entries(PS_TIPO_PUB), info:'Nos resultados, a lista de nomes sai da situação dos candidatos no momento em que o site é aberto. Mude as situações antes de publicar.' })
      + UI.campo({ id:'ps-pb-titulo', rotulo:'Título', valor:p?.titulo, exemplo:'Edital nº 01/2026' })
      + UI.campo({ id:'ps-pb-corpo', rotulo:'Texto', opcional:true, linhas:5, valor:p?.corpo })
      + UI.campo({ id:'ps-pb-anexo', rotulo:'Endereço do documento', opcional:true, tipo:'url', valor:p?.url_anexo, exemplo:'https://' }),
    aoSalvar:() => psSalvarPub(id) });
}
async function psSalvarPub(id){
  const linha = { tipo:psV('ps-pb-tipo'), titulo:psV('ps-pb-titulo'), corpo:psV('ps-pb-corpo')||null, url_anexo:psV('ps-pb-anexo')||null };
  if (!psConferir([['ps-pb-titulo', !!linha.titulo, 'Informe o título.']])) return false;
  await psGravar(id ? sb.from('ps_publicacoes').update(linha).eq('id', id) : sb.from('ps_publicacoes').insert({...linha, edicao_id:PS.ed.id, criado_por:quemSouEu()}), id ? 'Publicação salva.' : 'Publicação salva como rascunho.');
}
async function psPublicar(id, publicar){
  const p = PS.pubs.find(x=>x.id===id), qtd = psNomesNaLista(p);
  if(publicar && !await NRO.perguntar({ titulo:`Publicar ${p.titulo}?`, botao:'Publicar', confirma:true,
    texto:qtd != null ? `Entra no site agora, com ${psConta(qtd, 'nome', 'nomes')} na lista, e libera o resultado desta fase para os candidatos.` : 'Entra no site agora.' })) return;
  await psTentar(() => psGravar(sb.from('ps_publicacoes').update({publicado:publicar, publicado_em: publicar?new Date().toISOString():null}).eq('id', id), publicar ? 'Publicado no site.' : 'Fora do site.'), 'Não foi possível publicar');
}
async function psExcluirPub(id){
  const p = PS.pubs.find(x=>x.id===id);
  if(!await NRO.perguntar({ titulo:`Excluir ${p.titulo}?`, texto:p.publicado ? 'Sai do site agora e não volta.' : 'O rascunho não volta.', botao:'Excluir', perigo:true })) return;
  await psTentar(() => psGravar(sb.from('ps_publicacoes').delete().eq('id', id), 'Publicação excluída.'), 'Não foi possível excluir');
}

/* ============================================================
   FAQ
   ============================================================ */
function psFaq(){
  if(!PS.v11){ $('#sel-corpo').innerHTML = psFaltaV11('As perguntas frequentes'); return; }
  const edicao = f => f.edicao_id ? PS.edicoes.find(e=>e.id===f.edicao_id)?.nome || 'Outra edição' : 'Todas as edições';
  $('#sel-corpo').innerHTML = UI.tabela({ id:'ps-faq', rotulo:'Perguntas frequentes', linhas:PS.faq, conta:['pergunta', 'perguntas'], nomeDe:f => f.pergunta, abrir:f => psEditarFaq(f.id), sempreBarra:true, apagada:f => !f.publicada,
    extraHtml:'<button type="button" class="btn solid" onclick="psEditarFaq()">Nova pergunta</button>',
    colunas:[
      { chave:'perg', nome:'Pergunta', cel:'nome', ordena:false, valor:f => f.pergunta },
      { chave:'ordem', nome:'Ordem', cel:'rot', num:true, valor:f => f.ordem },
      { chave:'ed', nome:'Edição', ordena:false, valor:edicao },
      { chave:'sit', nome:'Site', cel:'fim', ordena:false, valor:f => f.publicada ? 'No ar' : 'Oculta', html:f => psNoAr(f.publicada, 'Oculta') }],
    acoes:f => [{ texto:'Editar', icone:'editar', fazer:() => psEditarFaq(f.id) }, { texto:f.publicada ? 'Ocultar' : 'Publicar', icone:f.publicada ? 'ocultar' : 'ver', fazer:() => psPublicarFaq(f.id, !f.publicada) },
      { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => psExcluirFaq(f.id) }],
    vazio:{ titulo:'Nenhuma pergunta cadastrada.' } });
}
function psEditarFaq(id){
  const f = id ? PS.faq.find(x=>x.id===id) : null, prox = Math.max(0, ...PS.faq.map(x=>x.ordem)) + 10;
  psJanela({ titulo:f ? 'Editar pergunta' : 'Nova pergunta', tamanho:'larga', persistente:true,
    corpoHtml:UI.campo({ id:'ps-fq-perg', rotulo:'Pergunta', valor:f?.pergunta })
      + UI.campo({ id:'ps-fq-resp', rotulo:'Resposta', linhas:7, valor:f?.resposta, ajuda:'Aceita *negrito*, [texto](https://link) e linha em branco entre parágrafos.' })
      + `<div class="form-grid">${UI.campo({ id:'ps-fq-ordem', rotulo:'Ordem no site', tipo:'number', valor:f?.ordem ?? prox, extra:{ step:10 } })}${UI.campo({ id:'ps-fq-edicao', rotulo:'Edição', valor:f?.edicao_id || '', opcoes:[['', 'Todas as edições'], ...PS.edicoes.map(e => [e.id, e.nome])], info:'Em todas as edições, a pergunta segue nos próximos processos.' })}</div>`,
    aoSalvar:() => psSalvarFaq(id) });
}
async function psSalvarFaq(id){
  const linha = { pergunta:psV('ps-fq-perg'), resposta:psV('ps-fq-resp'), ordem: Number($('#ps-fq-ordem').value) || 100, edicao_id: psV('ps-fq-edicao') || null };
  if (!psConferir([['ps-fq-perg', !!linha.pergunta, 'Escreva a pergunta.'], ['ps-fq-resp', !!linha.resposta, 'Escreva a resposta.']])) return false;
  await psGravar(id ? sb.from('ps_faq').update(linha).eq('id', id) : sb.from('ps_faq').insert(linha), 'Pergunta salva.');
}
const psPublicarFaq = (id, publicar) => psTentar(() => psGravar(sb.from('ps_faq').update({publicada:publicar}).eq('id', id), publicar ? 'Pergunta no ar.' : 'Pergunta oculta no site.'), 'Não foi possível atualizar');
async function psExcluirFaq(id){
  const f = PS.faq.find(x=>x.id===id);
  if(!await NRO.perguntar({ titulo:'Excluir a pergunta?', texto:f?.pergunta || '', botao:'Excluir', perigo:true })) return;
  await psTentar(() => psGravar(sb.from('ps_faq').delete().eq('id', id), 'Pergunta excluída.'), 'Não foi possível excluir');
}

/* ============================================================
   CONFIGURAÇÕES
   ============================================================ */
function psConfig(){
  const e = PS.ed;
  $('#sel-corpo').innerHTML = UI.secao({ titulo:'Edição', acaoHtml:'<button type="button" class="btn ghost mini" onclick="psNovaEdicao()">Nova edição</button>',
      corpoHtml:`<form class="ps-form" novalidate onsubmit="event.preventDefault();NRO.ocupado(this.querySelector('.btn.solid'),psSalvarEdicao)">
        <div class="form-grid">${UI.campo({ id:'ps-ed-nome', rotulo:'Nome', valor:e.nome })}${UI.campo({ id:'ps-ed-status', rotulo:'Situação', valor:e.status, opcoes:PS_ST_EDICAO, info:'O site mostra a edição publicada mais recente. Rascunho não aparece, e encerrada sai do ar.' })}
          ${UI.campo({ id:'ps-ed-ini', rotulo:'Início das inscrições', tipo:'date', valor:e.inscricoes_inicio })}${UI.campo({ id:'ps-ed-fim', rotulo:'Fim das inscrições', tipo:'date', valor:e.inscricoes_fim })}</div>
        ${UI.campo({ id:'ps-ed-desc', rotulo:'Descrição no site', opcional:true, linhas:3, valor:e.descricao })}
        <div class="form-grid">${UI.campo({ id:'ps-ed-edital', rotulo:'Endereço do edital em PDF', opcional:true, tipo:'url', valor:e.edital_url, exemplo:'https://' })}${UI.campo({ id:'ps-ed-areas', rotulo:'Áreas do formulário', valor:(e.areas||[]).join(', '), ajuda:'Separadas por vírgula' })}</div>
        <div class="n-acoes"><button class="btn solid">Salvar edição</button></div></form>` })
    + UI.secao({ titulo:'Cronograma', acaoHtml:'<button type="button" class="btn ghost mini" onclick="psEditarEtapa()">Novo marco</button>',
      corpoHtml:UI.tabela({ id:'ps-etapas', rotulo:'Cronograma', linhas:PS.etapas, lembrar:false, nomeDe:t => t.titulo, abrir:t => psEditarEtapa(t.id), apagada:t => (t.data_fim || t.data_inicio) < hojeISO(),
        colunas:[
          { chave:'titulo', nome:'Marco', cel:'nome', ordena:false, valor:t => t.titulo },
          { chave:'fase', nome:'Fase', ordena:false, valor:t => (PS_FASES_ETAPA.find(f => f[0] === t.fase) || [0, t.fase])[1] },
          { chave:'per', nome:'Período', cel:'fim', ordena:false, valor:t => t.data_inicio, html:t => esc(t.data_fim && t.data_fim !== t.data_inicio ? `${UI.dataCurta(t.data_inicio)} a ${UI.dataCurta(t.data_fim)}` : UI.dataCurta(t.data_inicio)) }],
        acoes:t => [{ texto:'Editar', icone:'editar', fazer:() => psEditarEtapa(t.id) }, { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => psExcluirEtapa(t.id) }],
        vazio:{ titulo:'Nenhum marco cadastrado.' } }) })
    + psComiteHTML();
}
/* O comitê vem dos grupos (2.18.0). As contas com o papel "selecao"
   gravado nelas ainda valem nesta versão: admin as tira daqui. */
function psComiteHTML(){
  const admin = souAdmin(), grupos = gruposComPapel('selecao');
  const pessoas = [...new Map(grupos.flatMap(g => membrosDoGrupo(g.nome).map(m => [m.registro, { m, via:g.nome }]))).values()].sort((a, b) => a.m.nome.localeCompare(b.m.nome, 'pt-BR'));
  const antigas = (PS.perfis || []).filter(p => p.papel === 'selecao');
  return UI.secao({ titulo:'Comitê de Seleção', info:'Entra na Seleção quem está num grupo com o papel Seleção, ou num grupo abaixo dele. Administração, Depto. de Pessoal e liderança também entram.',
      acaoHtml:admin ? '<a href="#/diretorio/grupos">Abrir grupos</a>' : '',
      corpoHtml:UI.lista(pessoas.map(({ m, via }) => UI.item({ href:`#/pessoas/${m.registro}`, iconeHtml:UI.retrato(m), titulo:m.nome, detalhe:via })), UI.vazio({ titulo:grupos.length ? 'Ninguém nos grupos com o papel Seleção.' : 'Nenhum grupo com o papel Seleção.' })) })
    + (antigas.length ? UI.secao({ titulo:'Papel na conta', info:'Contas com o papel Seleção gravado nelas, de antes dos papéis por grupo. Valem até a próxima versão: inclua a pessoa num grupo com o papel.',
      corpoHtml:UI.lista(antigas.map(p => UI.item({ iconeHtml:UI.retrato({ nome:p.nome || p.email }), titulo:p.nome || p.email, detalhe:p.nome ? p.email : '', fimHtml:admin ? `<button type="button" class="btn ghost mini" onclick="psTirarAcesso('${esc(p.id)}')">Retirar papel</button>` : '' }))) }) : '');
}
const psSalvarEdicao = () => psTentar(async () => {
  const linha = { nome:psV('ps-ed-nome'), descricao:psV('ps-ed-desc')||null, inscricoes_inicio:psV('ps-ed-ini'), inscricoes_fim:psV('ps-ed-fim'),
    status:psV('ps-ed-status'), edital_url:psV('ps-ed-edital')||null, areas:psV('ps-ed-areas').split(',').map(s=>s.trim()).filter(Boolean) };
  if (!psConferir([['ps-ed-nome', !!linha.nome, 'Informe o nome.'], ['ps-ed-ini', !!linha.inscricoes_inicio, 'Informe o início.'], ['ps-ed-fim', !!linha.inscricoes_fim, 'Informe o fim.']])) return;
  await psGravar(sb.from('ps_edicoes').update(linha).eq('id', PS.ed.id), 'Edição salva.');
}, 'Não foi possível salvar');

function psJanelaEdicao(){
  psJanela({ titulo:'Nova edição', info:'A edição nasce como rascunho, fora do site.', botao:'Criar edição',
    corpoHtml:UI.campo({ id:'ps-ne-nome', rotulo:'Nome', exemplo:'Processo Seletivo 2027' }) + UI.campo({ id:'ps-ne-slug', rotulo:'Identificador', exemplo:'ps-2027', ajuda:'Letras minúsculas, números e hífen' })
      + `<div class="form-grid">${UI.campo({ id:'ps-ne-ini', rotulo:'Início das inscrições', tipo:'date' })}${UI.campo({ id:'ps-ne-fim', rotulo:'Fim das inscrições', tipo:'date' })}</div>`,
    aoSalvar:async () => {
      const nome = psV('ps-ne-nome'), slug = psV('ps-ne-slug').toLowerCase(), ini = psV('ps-ne-ini'), fim = psV('ps-ne-fim');
      if (!psConferir([['ps-ne-nome', !!nome, 'Informe o nome.'], ['ps-ne-slug', !!slug, 'Informe o identificador.'], ['ps-ne-ini', !!ini, 'Informe o início.'], ['ps-ne-fim', !!fim, 'Informe o fim.']])) return false;
      const {data, error} = await sb.from('ps_edicoes').insert({nome, slug, inscricoes_inicio:ini, inscricoes_fim:fim, areas:PS.ed?.areas||[]}).select().single();
      if(error) throw error;
      toast('Edição criada, em rascunho.'); PS.ed = data;
      if(route().sub === 'config') await psAtualizar(); else { PS.pronto = false; psTab('config'); }
    } });
}
function psEditarEtapa(id){
  const t = id ? PS.etapas.find(x=>x.id===id) : null;
  psJanela({ titulo:t ? 'Editar marco' : 'Novo marco',
    corpoHtml:UI.campo({ id:'ps-et-titulo', rotulo:'Título', valor:t?.titulo })
      + `<div class="form-grid">${UI.campo({ id:'ps-et-ini', rotulo:'Início', tipo:'date', valor:t?.data_inicio })}${UI.campo({ id:'ps-et-fim', rotulo:'Fim', opcional:true, tipo:'date', valor:t?.data_fim })}
        ${UI.campo({ id:'ps-et-fase', rotulo:'Fase', valor:t?.fase, opcoes:PS_FASES_ETAPA })}${UI.campo({ id:'ps-et-ordem', rotulo:'Ordem', tipo:'number', valor:t?.ordem ?? Math.max(0,...PS.etapas.map(x=>x.ordem))+10 })}</div>`
      + UI.campo({ id:'ps-et-desc', rotulo:'Descrição no site', opcional:true, linhas:3, valor:t?.descricao }),
    aoSalvar:async () => {
      const linha = { titulo:psV('ps-et-titulo'), data_inicio:psV('ps-et-ini'), data_fim:psV('ps-et-fim')||null, fase:psV('ps-et-fase'), ordem:parseInt(psV('ps-et-ordem'),10)||100, descricao:psV('ps-et-desc')||null };
      if (!psConferir([['ps-et-titulo', !!linha.titulo, 'Informe o título.'], ['ps-et-ini', !!linha.data_inicio, 'Informe a data.']])) return false;
      await psGravar(id ? sb.from('ps_etapas').update(linha).eq('id', id) : sb.from('ps_etapas').insert({...linha, edicao_id:PS.ed.id}), 'Cronograma atualizado.');
    } });
}
async function psExcluirEtapa(id){
  if(!await NRO.perguntar({ titulo:`Excluir ${PS.etapas.find(x=>x.id===id)?.titulo || 'o marco'}?`, texto:'Sai do cronograma no site.', botao:'Excluir', perigo:true })) return;
  await psTentar(() => psGravar(sb.from('ps_etapas').delete().eq('id', id), 'Marco excluído.'), 'Não foi possível excluir');
}
async function psTirarAcesso(uid){
  if(!await NRO.perguntar({ titulo:'Retirar o papel da conta?', texto:'A pessoa continua no comitê se estiver num grupo com o papel Seleção.', botao:'Retirar', perigo:true })) return;
  await psTentar(() => psGravar(sb.from('perfis').update({papel:'leitura'}).eq('id', uid), 'Papel retirado da conta.'), 'Não foi possível retirar');
}
