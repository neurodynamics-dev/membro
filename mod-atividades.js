/* ============================================================
   MÓDULO · ATIVIDADES
   O trabalho da equipe em cartões. Carregado sob demanda em
   #/atividades. Script clássico, não módulo ES: os handlers são
   onclick="…" e dependem de escopo global.

   Rotas:
     #/atividades                       as minhas, de todos os quadros
     #/atividades/equipe                as de todo mundo, por pessoa
     #/atividades/<prefixo>             o quadro de um grupo (ORT, SIN…)
     #/atividades/<prefixo>/arquivadas  os cartões arquivados do quadro, para reabrir
     #/atividades/carga                 quanto cada pessoa está carregando
     #/atividades/card/<codigo>         um cartão (ORT-14), em folha lateral

   O quadro é o bloco NRO.quadro da biblioteca (colunas, lista, busca,
   arrastar, teclado). Este módulo diz o que vai em cada cartão, quem
   pode mover e o que gravar. O cartão abre em folha sobre a tela que
   já estava ali (atividades.base); em link direto, sobre o quadro dele.

   mod-trabalhos desenha o mesmo quadro na tela de um trabalho: usa
   atvCarregar, posso, avisoSemMigracao, atividades.grupoAtual,
   atividades.filtro e desenhaColunas(), que monta em #kanban.

   Cartão que nasceu de um pedido se decide pela peça da casca:
   abrirDecisao(protocolo, aoDecidir), em nucleo/decidir.js.

   Depende da casca para: sb, $, esc, norm, state, can, toast,
   abreModal, fechaModal, confirma, copiar, fmtD, hojeISO, avatarFoto,
   md, mdInline, mdBarra, rotuloMencao, ic, ibtn, dica, motivoRPC,
   cabecalho, estado, marcarMenu, registrarBusca, filtrarSimples,
   carregarNotificacoes, gruposEfetivos.
   ============================================================ */

const atividades = {
  pronto:false, grupos:[], itens:[], grupoAtual:null, erro:null,
  filtro:{ q:'', pessoa:null, so:'', etiqueta:'' },   /* so: '' | 'minhas' | 'atrasadas' | 'sinalizadas' | 'semdono' */
  quadro:null,        /* o NRO.quadro da tela, e onde ele está: { el, gid, itens } */
  base:null,          /* a tela por baixo do cartão: { hash, el } */
  folha:null,         /* o <dialog> do cartão aberto */
  card:null, origem:null, comentarios:[],
  rascunhos:{},       /* comentário escrito e não enviado, por código */
  checks:null,        /* as checklists do cartão aberto: [{ ...lista, itens:[] }], ou null sem a 2.17.0 */
  mudouPessoas:false, /* o seletor mexeu no cartão: ao fechar, ele é relido */
  novasEtiquetas:[]
};

const COLUNAS = [
  ['backlog',   'Backlog'],
  ['a_fazer',   'A fazer'],
  ['fazendo',   'Em andamento'],
  ['revisao',   'Em revisão'],
  ['concluida', 'Concluída']
];
/* a marca de cada etapa, das que a biblioteca desenha */
const ATV_MARCA = { backlog:'rascunho', a_fazer:'aberto', fazendo:'andamento2', revisao:'espera', concluida:'aprovado' };
const PRIORIDADES = [['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta'], ['urgente', 'Urgente']];
/* de onde o cartão veio */
const ROTULO_ORIGEM = { reporte:'reporte', newsletter:'newsletter', solicitacao:'pedido', apontamento:'apontamento', ocorrencia:'ocorrência' };
const rotuloStatus = s => (COLUNAS.find(c => c[0] === s) || [,s])[1];
const rotuloPrioridade = p => (PRIORIDADES.find(x => x[0] === p) || [,p])[1];
const atvN = (n, um, varios) => n === 1 ? um : `${n} ${varios}`;

/* ============================================================
   ETIQUETAS, PESSOAS E PRAZO
   A cor da etiqueta sai do nome: a mesma etiqueta tem a mesma cor em
   todo quadro, sem ninguém precisar escolher. São famílias da marca.
   ============================================================ */
const ETIQUETA_TONS = ['ion', 'retina', 'cortex', 'neuron', 'nexo', 'lumen', 'dendrito', 'glia', 'ritmo', 'plexo', 'iris'];
function tomEtiqueta(nome){
  let h = 0;
  for (const c of norm(nome)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ETIQUETA_TONS[h % ETIQUETA_TONS.length];
}
const etiquetaHTML = (e, extra, attrs) => `<span class="n-kan-et atv-et tom-${tomEtiqueta(e)}"${attrs || ''}>${esc(e)}${extra || ''}</span>`;
/* as etiquetas em uso num quadro, as mais usadas primeiro: são as opções
   que o seletor oferece */
function etiquetasDoQuadro(grupoId){
  const n = new Map();
  atividades.itens.filter(a => grupoId == null || noQuadro(a, grupoId)).forEach(a => (a.etiquetas || []).forEach(e => n.set(e, (n.get(e) || 0) + 1)));
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt')).map(([e]) => e);
}
const atvPessoa = r => (state.membros || []).find(m => m.registro === r) || { registro:r, nome:'Registro ' + r };
/* todas as pessoas do cartão, o responsável primeiro */
const pessoasDoCartao = a => [...new Set([a.responsavel, ...(a.pessoas || [])].filter(r => r != null))].map(atvPessoa);
const noCartao = (a, reg) => reg != null && (a.responsavel === reg || (a.pessoas || []).includes(reg));
const rostosHTML = (ps, max, px) => ps.length ? `<span class="atv-rostos" role="img" aria-label="${esc(ps.map(m => m.nome).join(', '))}" data-dica="${esc(ps.map(m => m.nome).join(', '))}">${
  ps.slice(0, max).map(m => avatarFoto(m, px, 9)).join('')}${ps.length > max ? `<span class="mais">e mais ${ps.length - max}</span>` : ''}</span>` : '';

const atvDias = iso => Math.round((new Date(iso + 'T12:00:00') - new Date(hojeISO() + 'T12:00:00')) / 864e5);
/* o prazo em palavras, e o tom só quando ele pede atenção */
function atvPrazo(a){
  if (!a.prazo || a.status === 'concluida') return null;
  const d = atvDias(a.prazo), dia = new Date(a.prazo + 'T12:00:00');
  if (d < 0) return { texto: d === -1 ? 'venceu ontem' : d > -30 ? `venceu há ${-d} dias` : `venceu em ${UI.dataCurta(a.prazo)}`, tom:'erro' };
  if (d < 2) return { texto: d ? 'vence amanhã' : 'vence hoje', tom:'atencao' };
  return { texto: d < 7 ? 'vence ' + dia.toLocaleDateString('pt-BR', { weekday:'long' }).replace('-feira', '') : 'até ' + (d < 300 ? UI.dataCurta(a.prazo).replace(/ \d{4}$/, '') : UI.dataCurta(a.prazo)), tom:'' };
}
const atvAtrasada = a => a.status !== 'concluida' && !!a.prazo && atvDias(a.prazo) < 0;

/* ============================================================
   CARGA
   ============================================================ */
async function atvCarregar(forcar){
  if (atividades.pronto && !forcar) return;
  const [g, a] = await Promise.all([
    /* grupos_visiveis traz TODO grupo ativo, inclusive os que eu não
       posso abrir, com o meu nível em cada um. A lista ser completa é
       de propósito: quadro que some não é quadro fechado, é quadro que
       ninguém sabe que precisa pedir acesso. */
    sb.from('grupos_visiveis').select('*').order('ordem').order('nome'),
    sb.from('atividades_quadro').select('*').eq('arquivada', false).order('ordem')
  ]);
  if (g.error || a.error){ atividades.erro = (g.error || a.error); return; }
  atividades.erro = null;
  atividades.grupos = g.data || [];
  atividades.itens  = a.data || [];
  atividades.pronto = true;
}

/* Todo grupo aparece para todo mundo. O que muda é o NÍVEL, que o
   banco calcula em meu_nivel_no_grupo() e manda junto:

     edicao   cria, move, comenta
     leitura  acompanha, não mexe
     nenhum   sabe que o quadro existe e nada mais

   A regra de verdade é a do banco; isto aqui só evita oferecer porta
   fechada. */
const nivelNoGrupo = g => g?.meu_nivel || 'nenhum';
const posso = {
  ver:    g => nivelNoGrupo(g) !== 'nenhum',
  editar: g => nivelNoGrupo(g) === 'edicao'
};
const grupoDoCartao = a => atividades.grupos.find(g => g.id === a?.grupo_id) || null;
/* Card espelhado (2.18.0): o mesmo cartão em mais de um quadro. O dono é
   grupo_id (dá o código); os outros vêm em espelhos, cada um com a sua
   ordem na coluna. Edita quem edita qualquer um deles. */
const quadroAtv = id => atividades.grupos.find(g => g.id === id) || null;
const noQuadro = (a, gid) => a.grupo_id === gid || (a.espelhos || []).includes(gid);
const ordemNo = (a, gid) => a.grupo_id === gid ? a.ordem : Number((a.espelhos_ordem || {})[gid] ?? a.ordem);
const quadrosDoCartao = a => [a.grupo_id, ...(a.espelhos || [])].map(quadroAtv).filter(Boolean);
const editoCartao = a => quadrosDoCartao(a).some(g => posso.editar(g));
/* A ordem é SEMPRE a configurada em Administração, em Grupos: uma
   hierarquia que a equipe decidiu. Uma lista que se reordena conforme
   quem está olhando obriga a procurar o item toda vez. */
const meusGrupos = () => [...atividades.grupos].sort((a, b) =>
  (a.ordem || 0) - (b.ordem || 0) || a.nome.localeCompare(b.nome, 'pt'));
/* O quadro que abre por padrão é outra pergunta: o primeiro em que eu
   trabalho (edito), depois o primeiro que acompanho, e só então o
   primeiro da lista, que diz a quem pedir acesso. */
function grupoPadrao(){
  const gs = meusGrupos();
  return gs.find(g => posso.editar(g)) || gs.find(g => posso.ver(g)) || gs[0];
}

function avisoSemMigracao(){
  return UI.nota('erro', `<b>Atividades ainda não está disponível.</b>
    A migração <span class="mono">db/v15_atividades.sql</span> precisa ser aplicada no Supabase.
    ${atividades.erro ? `<br>Detalhe: ${esc(atividades.erro.message)}` : ''}`);
}
const MIGRACAO_217 = 'Falta aplicar a migração db/2.17.0_notas_fotos_e_cartoes.sql.';
const semMigracao217 = (e) => /atividade_(checklist|copiar|comentario_)|pessoas|etiquetas|does not exist|schema cache/i.test(e?.message || '');

/* ============================================================
   ROTA
   ============================================================ */
const atvEhCartao = h => /^#\/atividades\/card\//.test(h || location.hash);
const atvBaseViva = () => !!atividades.base?.el?.isConnected;
async function pageAtividades(sub, sub2){
  const cartao = sub === 'card' && sub2, y = window.scrollY;
  if (!cartao) atvFecharFolha();
  /* do cartão de volta à tela em que ele abriu: ela ainda está ali */
  const mesma = atvBaseViva() && (cartao || atividades.base.hash === location.hash);
  if (!mesma) $('#main').innerHTML = estado.carregando();
  await atvCarregar(true);
  if (atividades.erro){
    atvFecharFolha(); $('#main').innerHTML = cabecalho({ titulo:'Atividades' }) + avisoSemMigracao();
    return;
  }
  if (mesma){ window.scrollTo({ top:y, behavior:'instant' }); atvRefazer(); }
  if (cartao) return telaCard(sub2);
  if (mesma) return;
  if (sub === 'carga')  return telaCarga();
  if (sub === 'equipe') return telaEquipe();

  const gs = meusGrupos();
  if (!gs.length){
    $('#main').innerHTML = cabecalho({ titulo:'Atividades' })
      + `<div class="n-superficie">${UI.vazio({ titulo:'Nenhum quadro', texto:'Os quadros são por grupo. Quem cria é a Administração, em Grupos.' })}</div>`;
    return;
  }
  if (!sub || sub === 'minhas') return telaMinhas();
  atividades.grupoAtual = gs.find(g => g.prefixo === sub.toUpperCase())
    || gs.find(g => g.id === atividades.grupoAtual?.id) || grupoPadrao();
  if (sub2 === 'arquivadas' && posso.ver(atividades.grupoAtual)) return telaArquivadas();
  /* endereço de quadro que não existe: a barra passa a dizer o que abriu */
  const aqui = '#/atividades/' + (atividades.grupoAtual.prefixo || '');
  if (atividades.grupoAtual.prefixo && location.hash !== aqui)
    history.replaceState(null, '', location.pathname + location.search + aqui);
  telaQuadro();
}
const atvQuadroDaNavegacao = () => atividades.grupoAtual || grupoPadrao();
function atvSecoes(atual){
  const n = atividades.itens.filter(a => a.status !== 'concluida' && noCartao(a, state.perfil?.registro)).length;
  return '<div class="atv-secoes">' + UI.secoes([['minhas', 'Minhas', '#/atividades', n || ''], ['quadros', 'Quadros', '#/atividades/' + (atvQuadroDaNavegacao()?.prefixo || '')],
    ['equipe', 'Da equipe', '#/atividades/equipe'], ['carga', 'Carga da equipe', '#/atividades/carga']], atual, 'Atividades') + '</div>';
}
/* "Doze abertas, duas atrasadas e uma sinalizada", em uma frase */
function atvResumo(l){
  const ab = l.filter(a => a.status !== 'concluida'), at = ab.filter(atvAtrasada).length, hj = ab.filter(a => a.prazo && atvDias(a.prazo) === 0).length, si = ab.filter(a => a.sinalizada).length;
  if (!ab.length) return 'Nada aberto agora.';
  const p = [atvN(ab.length, 'Uma aberta', 'abertas'), at && atvN(at, 'uma atrasada', 'atrasadas'), hj && atvN(hj, 'uma vence hoje', 'vencem hoje'), si && atvN(si, 'uma sinalizada', 'sinalizadas')].filter(Boolean);
  return p.length > 1 ? `${p.slice(0, -1).join(', ')} e ${p.at(-1)}.` : p[0] + '.';
}
/* a frase do cabeçalho acompanha o que muda no quadro */
const atvLead = l => `<span id="atv-resumo-frase">${esc(atvResumo(l))}</span>`;

/* ============================================================
   O QUADRO: o que cada cartão mostra e o que cada gesto grava
   ============================================================ */
/* gid é o quadro aberto; sem ele (as minhas, as da equipe), o cartão diz de
   que quadro é */
function atvCartao(a, gid){
  const feita = a.status === 'concluida', ps = pessoasDoCartao(a), ck = Number(a.check_total) || 0, ckf = Number(a.check_feitos) || 0;
  const outros = quadrosDoCartao(a).filter(q => q.id !== (gid ?? a.grupo_id)).map(q => q.nome);
  return {
    href:'#/atividades/card/' + a.codigo, codigo:a.codigo, titulo:a.titulo, apagado:feita,
    de: gid == null ? a.grupo : a.origem_tipo ? 'de ' + (ROTULO_ORIGEM[a.origem_tipo] || a.origem_tipo) : '',
    nivel: !feita && ['alta', 'urgente'].includes(a.prioridade) ? { texto:rotuloPrioridade(a.prioridade), tom:a.prioridade === 'urgente' ? 'erro' : 'atencao' } : null,
    alerta: a.sinalizada && !feita ? a.sinalizada_motivo || 'Precisa de atenção' : '',
    etiquetas: (a.etiquetas || []).map(e => ({ nome:e, tom:tomEtiqueta(e) })),
    pessoasHtml: ps.length ? rostosHTML(ps, 3, 24) : feita ? '' : '<span class="atv-sem">sem responsável</span>',
    prazo: atvPrazo(a),
    sinais: [ck ? { icone:'checklist', texto:`${ckf}/${ck}`, dica:`Checklist: ${ckf} de ${ck}` } : null,
      a.comentarios ? { icone:'conversa', texto:a.comentarios, dica:atvN(a.comentarios, 'Um comentário', 'comentários') } : null,
      gid != null && outros.length ? { icone:'camadas', texto:'', dica:'Também em ' + outros.join(', ') } : null]
  };
}
const atvBusca = a => [a.codigo, a.titulo, a.grupo, a.responsavel_nome, ...pessoasDoCartao(a).map(m => m.nome), ...(a.etiquetas || [])].filter(Boolean).join(' ');
const PESO_PRIORIDADE = { urgente:0, alta:1, media:2, baixa:3 };
const atvPorPrazo = (a, b) => (a.prazo || '9999').localeCompare(b.prazo || '9999') || (PESO_PRIORIDADE[a.prioridade] ?? 2) - (PESO_PRIORIDADE[b.prioridade] ?? 2) || (a.ordem || 0) - (b.ordem || 0);
const ATV_FEITAS = { chave:'feitas', nome:'Concluídas', ordem:99, recolhe:true };
const atvAgrupar = {
  prazo: { chave:'prazo', nome:'Prazo', ordenar:atvPorPrazo, de:a => {
    if (a.status === 'concluida') return ATV_FEITAS;
    if (!a.prazo) return { chave:'sem', nome:'Sem prazo', ordem:5 };
    const d = atvDias(a.prazo);
    return d < 0 ? { chave:'atrasadas', nome:'Atrasadas', ordem:1 } : d === 0 ? { chave:'hoje', nome:'Hoje', ordem:2 }
      : d < 7 ? { chave:'semana', nome:'Nos próximos sete dias', ordem:3 } : { chave:'depois', nome:'Depois', ordem:4 }; } },
  pessoa: { chave:'pessoa', nome:'Pessoa', move:true, ordenar:atvPorPrazo, de:(a, lista) => { if (lista && a.status === 'concluida') return ATV_FEITAS; const p = a.responsavel != null ? atvPessoa(a.responsavel) : null;
    return p ? { chave:p.registro, nome:p.nome, ordem:p.registro === state.perfil?.registro ? 0 : 1, html:`${avatarFoto(p, 24, 9)}<b>${esc(p.nome)}</b>` } : { chave:'', nome:'Sem responsável', ordem:9 }; } },
  quadro: { chave:'quadro', nome:'Quadro', ordenar:atvPorPrazo, de:(a, lista) => lista && a.status === 'concluida' ? ATV_FEITAS : ({ chave:a.grupo_id, nome:a.grupo, ordem:quadroAtv(a.grupo_id)?.ordem || 0 }) },
  origem: { chave:'origem', nome:'Origem', ordenar:atvPorPrazo, de:a => a.origem_tipo ? { chave:a.origem_tipo, nome:'De ' + (ROTULO_ORIGEM[a.origem_tipo] || a.origem_tipo), ordem:1 } : { chave:'', nome:'Criadas aqui', ordem:2 } },
  etiqueta: { chave:'etiqueta', nome:'Etiqueta', ordenar:atvPorPrazo, de:a => { const e = (a.etiquetas || [])[0]; return e ? { chave:norm(e), nome:e, ordem:1, html:etiquetaHTML(e) } : { chave:'', nome:'Sem etiqueta', ordem:9 }; } }
};

/* Põe um quadro em el. itens() devolve os cartões, sempre relidos do estado:
   é o que atvRefazer() usa quando algo muda na folha. */
function atvQuadro(el, { id, gid = null, itens, rotulo, edito = true, agrupar, inicial = {}, filtros, atalhos, criar, vazio, aoFiltrar }){
  atividades.base = { hash:location.hash, el };
  const lim = quadroAtv(gid)?.limites || {};
  atividades.quadro = { el, gid, itens, ctl: NRO.quadro(el, {
    id, rotulo, inicial, filtros, vazio, aoFiltrar,
    colunas: COLUNAS.map(([chave, nome]) => ({ chave, nome, estado:ATV_MARCA[chave], recolhe:chave === 'concluida', limite:lim[chave] })),
    cartoes: itens(), coluna:a => a.status, cartao:a => atvCartao(a, gid),
    aoAbrir: a => atvAbrir(a.codigo),
    aoMover: edito ? (a, d) => atvMover(a, d, gid) : null,
    podeMover: a => gid != null ? edito : editoCartao(a),
    acoes: a => [{ texto:'Copiar link', icone:'link', fazer:() => atvCopiarLink(a.codigo) }],
    busca: { exemplo:'Buscar', rotulo:'Buscar por código, título, pessoa ou etiqueta', texto:atvBusca },
    atalhos: atalhos || [
      { chave:'atrasadas', nome:'Atrasadas', passa:atvAtrasada, tom:'erro' },
      { chave:'sinalizadas', nome:'Sinalizadas', passa:a => a.sinalizada && a.status !== 'concluida', tom:'atencao' },
      { chave:'semdono', nome:'Sem responsável', passa:a => a.status !== 'concluida' && !pessoasDoCartao(a).length }],
    agrupar, criar
  }) };
  return atividades.quadro.ctl;
}
/* os cartões mudaram: o quadro da tela e a frase de cima acompanham */
function atvRefazer(){
  const q = atividades.quadro; if (!q?.el.isConnected) return;
  const l = q.itens(); q.ctl.cartoes(l);
  const f = $('#atv-resumo-frase'); if (f) f.textContent = atvResumo(l);
}

/* O cartão mudou de lugar. No quadro de um grupo a posição é a ordem dele
   ali (no espelho, a do espelho): a média entre os vizinhos. Nas listas de
   vários quadros só a etapa e o responsável mudam. Devolver false desfaz. */
async function atvMover(a, d, gid){
  const p = { id:a.id };
  if (d.coluna !== d.deColuna || gid != null) p.status = d.coluna;
  if (gid != null){
    const ord = x => ordemNo(x, gid), antes = d.depoisDe && ord(d.depoisDe), depois = d.antesDe && ord(d.antesDe);
    const fim = Math.max(0, ...atividades.itens.filter(x => x !== a && noQuadro(x, gid) && x.status === d.coluna).map(ord));
    p.ordem = d.depoisDe && d.antesDe && depois > antes ? (antes + depois) / 2 : d.antesDe ? depois - 1000 : d.depoisDe ? antes + 1000 : fim + 1000;
    p.quadro = gid;
  }
  if (atividades.quadro?.ctl.estado.agrupar === 'pessoa' && d.grupo !== d.deGrupo) p.responsavel = d.grupo ? +d.grupo : null;
  if (Object.keys(p).length === 1) return false;
  const { data, error } = await sb.rpc('atividade_editar', { p });
  if (error || data?.status !== 'ok'){
    toast(data?.status === 'sem_permissao' ? 'Só quem está no grupo move as atividades dele.' : 'Não foi possível mover' + (error ? ': ' + error.message : '.'), true);
    return false;
  }
  await atvCarregar(true); atvRefazer(); carregarNotificacoes();
  return true;
}

/* ============================================================
   AS TELAS
   ============================================================ */
const atvAcaoNova = `<button type="button" class="btn solid" onclick="atividades.quadro?.ctl.compor()">${UI.ic('mais')}Nova atividade</button>`;

/* ---- as minhas: tudo o que está comigo, pelo que vence primeiro ---- */
function telaMinhas(){
  const eu = state.perfil?.registro, l = () => atividades.itens.filter(a => noCartao(a, eu)), destino = atvDestino();
  $('#main').innerHTML = cabecalho({ titulo:'Minhas atividades', lead:atvLead(l()), acoes:[destino ? atvAcaoNova : ''], secoes:atvSecoes('minhas') }) + '<div id="atv-q"></div>';
  atvQuadro($('#atv-q'), { id:'atv-minhas', rotulo:'Minhas atividades', itens:l, inicial:{ modo:'lista', agrupar:'prazo' },
    agrupar:[atvAgrupar.prazo, atvAgrupar.quadro, atvAgrupar.origem, atvAgrupar.etiqueta],
    filtros:[{ chave:'quadro', nome:'Quadro', todos:'Todos', opcoes:atvQuadrosDe(l()), valor:a => a.grupo_id }],
    atalhos:[{ chave:'atrasadas', nome:'Atrasadas', passa:atvAtrasada, tom:'erro' }, { chave:'sinalizadas', nome:'Sinalizadas', passa:a => a.sinalizada && a.status !== 'concluida', tom:'atencao' }],
    criar: destino && atvCriarNoQuadro(null, { responsavel:eu }),
    vazio:{ titulo:'Nada com você agora', texto:'O que for atribuído a você em qualquer quadro aparece aqui.' } });
}
const atvQuadrosDe = l => meusGrupos().filter(g => l.some(a => a.grupo_id === g.id)).map(g => [g.id, g.nome]);

/* ---- as da equipe: quem está com o quê ---- */
function telaEquipe(){
  const l = () => atividades.itens, pessoa = atividades.verPessoa; atividades.verPessoa = null;
  const com = new Map(); l().forEach(a => pessoasDoCartao(a).forEach(p => com.set(p.registro, p.nome)));
  $('#main').innerHTML = cabecalho({ titulo:'Da equipe', lead:atvLead(l()), acoes:[atvDestino() ? atvAcaoNova : ''], secoes:atvSecoes('equipe') }) + '<div id="atv-q"></div>';
  atvQuadro($('#atv-q'), { id:'atv-equipe', rotulo:'Atividades da equipe', itens:l, inicial:{ modo:'lista', agrupar:'pessoa', filtros:pessoa ? { pessoa:String(pessoa) } : {} },
    agrupar:[atvAgrupar.pessoa, atvAgrupar.prazo, atvAgrupar.quadro, atvAgrupar.origem],
    filtros:[{ chave:'pessoa', nome:'Pessoa', todos:'Todas', opcoes:[...com].sort((a, b) => a[1].localeCompare(b[1], 'pt')), valor:a => pessoasDoCartao(a).map(p => p.registro) },
      { chave:'quadro', nome:'Quadro', todos:'Todos', opcoes:atvQuadrosDe(l()), valor:a => a.grupo_id }],
    criar: atvDestino() && atvCriarNoQuadro(null, {}),
    vazio:{ titulo:'Nenhuma atividade aberta na equipe' } });
}
function atvVerPessoa(reg){ atividades.verPessoa = reg; location.hash = '#/atividades/equipe'; }

/* ---- o quadro de um grupo ---- */
const atvDoQuadro = gid => atividades.itens.filter(a => noQuadro(a, gid)).sort((a, b) => ordemNo(a, gid) - ordemNo(b, gid));
function topoQuadro(g, visivel){
  const edito = posso.editar(g);
  return cabecalho({ titulo:g.nome, meta: visivel && !edito ? [`<span class="atv-leitura">${UI.ic('ver', 'p')}Você acompanha este quadro, sem mexer</span>`] : [],
    lead: visivel ? atvLead(atvDoQuadro(g.id)) : '', secoes:atvSecoes('quadros'),
    acoes:[`<button type="button" class="btn ghost" id="atv-trocar" onclick="atvTrocar(this)" aria-haspopup="menu" aria-label="${esc(g.prefixo)} Trocar de quadro">${UI.ic('quadro')}<span class="atv-pf">${esc(g.prefixo)}</span> <span class="atv-largo">Trocar de quadro</span></button>`,
      visivel ? `<button type="button" class="n-bic" onclick="atvMaisQuadro(this)" aria-haspopup="menu" aria-label="Mais do quadro" data-dica="Mais">${UI.ic('opcoes')}</button>` : '',
      visivel && edito ? atvAcaoNova : ''] });
}
/* todo quadro aparece na lista; o fechado diz que é fechado */
function atvTrocar(bt){
  const eu = atividades.grupoAtual?.id;
  NRO.menu(bt, meusGrupos().map(g => ({ texto:g.nome, detalhe:posso.ver(g) ? posso.editar(g) ? g.prefixo : g.prefixo + ', só leitura' : g.prefixo + ', fechado', marcado:g.id === eu, href:'#/atividades/' + g.prefixo })), { rotulo:'Trocar de quadro' });
}
const atvMaisQuadro = bt => { const g = atividades.grupoAtual;
  NRO.menu(bt, [posso.editar(g) && { texto:'Nova atividade com todos os campos', icone:'mais', fazer:() => modalNovaAtividade() },
    { texto:'Arquivadas', icone:'arquivar', href:`#/atividades/${g.prefixo}/arquivadas` },
    { texto:'Copiar o link do quadro', icone:'link', fazer:() => copiar(`${location.origin}${location.pathname}#/atividades/${g.prefixo}`) }].filter(Boolean), { rotulo:'Mais do quadro' }); };

function telaQuadro(){
  const g = atividades.grupoAtual;
  /* Quadro que eu não posso abrir: a tela diz o que é, de quem é e a quem
     pedir. Sumir seria pior: ninguém pede acesso ao que não sabe que existe. */
  if (!posso.ver(g)){
    $('#main').innerHTML = topoQuadro(g, false) + `<div class="n-superficie atv-fechado">${UI.vazio({ titulo:`${g.nome} é um quadro fechado`,
      texto:`${atvN(g.pessoas || 0, 'Uma pessoa trabalha', 'pessoas trabalham')} nele. Para acompanhar, peça acesso: é uma permissão por quadro, sem entrar no grupo.`,
      acaoHtml:`<a class="btn solid" href="#/pedidos/novo/outro?texto=${encodeURIComponent(`Acompanhar o quadro ${g.nome} em Atividades`)}">Pedir acesso</a>` })}</div>`;
    return;
  }
  $('#main').innerHTML = topoQuadro(g, true) + '<div id="kanban"></div>';
  desenhaColunas();
}
/* monta o quadro do grupo aberto em #kanban: daqui e da tela de um trabalho */
function desenhaColunas(){
  const el = $('#kanban'), g = atividades.grupoAtual, f = atividades.filtro; if (!el || !g) return;
  if (atividades.quadro?.el === el && atividades.quadro.gid === g.id) return atvRefazer();
  const edito = posso.editar(g), eu = state.perfil?.registro, itens = () => atvDoQuadro(g.id), ets = etiquetasDoQuadro(g.id), nomes = new Map();
  pessoasDoGrupo().forEach(m => nomes.set(m.registro, m.nome)); itens().forEach(a => pessoasDoCartao(a).forEach(m => nomes.set(m.registro, m.nome)));
  /* a etiqueta escolhida em outro quadro não vale neste */
  if (f.etiqueta && !ets.includes(f.etiqueta)) f.etiqueta = '';
  atvQuadro(el, { id:'atv-quadro', gid:g.id, itens, edito, rotulo:'Quadro ' + g.nome,
    inicial:{ busca:f.q, atalho:f.so, filtros:{ pessoa:f.pessoa ? String(f.pessoa) : '', etiqueta:f.etiqueta } },
    agrupar:[atvAgrupar.pessoa, atvAgrupar.prazo, atvAgrupar.etiqueta, atvAgrupar.origem],
    filtros:[{ chave:'pessoa', nome:'Pessoa', todos:'Todas', opcoes:[...nomes].sort((a, b) => a[1].localeCompare(b[1], 'pt')), valor:a => pessoasDoCartao(a).map(p => p.registro) },
      ...(ets.length ? [{ chave:'etiqueta', nome:'Etiqueta', todos:'Todas', opcoes:ets.map(e => [e, e]), valor:a => a.etiquetas || [] }] : [])],
    atalhos:[{ chave:'minhas', nome:'Minhas', passa:a => a.status !== 'concluida' && noCartao(a, eu) }, { chave:'atrasadas', nome:'Atrasadas', passa:atvAtrasada, tom:'erro' },
      { chave:'sinalizadas', nome:'Sinalizadas', passa:a => a.sinalizada && a.status !== 'concluida', tom:'atencao' },
      { chave:'semdono', nome:'Sem responsável', passa:a => a.status !== 'concluida' && !pessoasDoCartao(a).length }],
    criar: edito ? atvCriarNoQuadro(g.id, {}) : null,
    aoFiltrar: e => Object.assign(f, { q:e.busca, so:e.atalho, pessoa:e.filtros.pessoa ? +e.filtros.pessoa : null, etiqueta:e.filtros.etiqueta || '' }) });
}
/* o bloco cuida da própria altura; mod-trabalhos ainda chama */
function ajustarAlturaQuadro(){}

/* quem está no grupo do quadro, contando quem chegou por um subgrupo */
const pessoasDoGrupo = () => pessoasDoGrupoDe(atividades.grupoAtual?.id);

/* ---- os arquivados: arquivar tira o cartão do quadro, não do portal ---- */
async function telaArquivadas(){
  const g = atividades.grupoAtual, edito = posso.editar(g);
  $('#main').innerHTML = cabecalho({ titulo:'Arquivadas', voltar:[g.nome, '#/atividades/' + g.prefixo], lead:'Restaurar devolve o cartão à etapa em que ele estava.' })
    + `<div id="arq-lista" class="n-superficie">${UI.esqueleto(4)}</div>`;
  atividades.base = { hash:location.hash, el:$('#arq-lista') }; atividades.quadro = null;
  const { data, error } = await sb.from('atividades_quadro').select('*').eq('grupo_id', g.id).eq('arquivada', true)
    .order('atualizado_em', { ascending:false }).limit(200);
  const el = $('#arq-lista'); if (!el) return;
  if (error){ el.innerHTML = UI.nota('erro', `Não foi possível ler os arquivados: ${esc(error.message)} <div class="n-acoes"><button class="btn ghost mini" onclick="telaArquivadas()">Tentar de novo</button></div>`); return; }
  const lista = (data || []).filter(a => a.grupo_id === g.id && a.arquivada);
  el.innerHTML = UI.lista(lista.map(a => UI.item({ href:'#/atividades/card/' + a.codigo, titulo:a.titulo, classe:'arq',
    detalheHtml:`<span class="n-cod">${esc(a.codigo)}</span> ${esc(rotuloStatus(a.status))}, arquivada ${esc(fmtQuando(a.atualizado_em || a.criado_em))}`,
    fimHtml: edito ? `<button type="button" class="btn ghost mini" onclick="restaurarAtividade('${a.id}','${esc(a.codigo)}',true)">Restaurar</button>` : '' })),
    UI.vazio({ titulo:'Nenhuma atividade arquivada neste quadro' }));
}
async function restaurarAtividade(id, codigo, naLista){
  const { data, error } = await sb.rpc('atividade_editar', { p:{ id, arquivada:false } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível restaurar'), true);
  toast(`${codigo} de volta ao quadro.`);
  await atvCarregar(true);
  if (naLista) telaArquivadas(); else telaCard(codigo);
}

/* ---- a carga da equipe: quem está com muito e quem tem folga ---- */
async function telaCarga(){
  $('#main').innerHTML = cabecalho({ titulo:'Carga da equipe', lead:'O que está aberto com cada pessoa, como responsável ou incluída.', secoes:atvSecoes('carga') })
    + `<div class="n-superficie" id="atv-carga">${UI.esqueleto(5)}</div>`;
  atividades.base = { hash:location.hash, el:$('#atv-carga') }; atividades.quadro = null;
  const { data, error } = await sb.from('atividades_carga').select('*').order('abertas', { ascending:false }), el = $('#atv-carga'); if (!el) return;
  if (error){ el.outerHTML = avisoSemMigracao(); return; }
  const l = (data || []).filter(x => x.abertas > 0 || x.atrasadas > 0), max = Math.max(1, ...l.map(x => x.abertas));
  el.innerHTML = l.length ? `<ul class="atv-carga" role="list">${l.map(x => { const at = Math.min(x.abertas, x.atrasadas || 0), resto = x.abertas - at, h = Number(x.horas_abertas) || 0, p = x.registro != null ? atvPessoa(x.registro) : x;
      return `<li>${avatarFoto({ ...p, nome:x.nome }, 32, 11)}<div class="q"><button type="button" class="n-cobre" onclick="atvVerPessoa(${Number(x.registro)})">${esc(x.nome)}</button>
        <small>${[atvN(x.abertas, 'uma aberta', 'abertas'), at && `<b class="erro">${atvN(at, 'uma atrasada', 'atrasadas')}</b>`, x.sinalizadas && `<b class="atencao">${atvN(x.sinalizadas, 'uma sinalizada', 'sinalizadas')}</b>`, h && `${String(h).replace('.', ',')} h estimadas`].filter(Boolean).join(', ')}</small></div>
        <span class="atv-carga-b" style="--v:${Math.round(x.abertas / max * 100)}%">${UI.partes([[at, 'erro', 'atrasadas'], [resto, '', 'em dia']])}</span></li>`; }).join('')}</ul>`
    : UI.vazio({ titulo:'Ninguém com atividade aberta' });
}

/* ============================================================
   CRIAR EM UMA LINHA
   "Trocar o cabo @bruno #bancada !alta sexta" já é um cartão completo.
   A data só vale no fim da frase: "Reunião de segunda com o fornecedor"
   continua sendo título.
   ============================================================ */
const ATV_SEMANA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
/* o quadro em que nasce o cartão de quem não escolheu */
const atvDestino = () => [atividades.grupoAtual, grupoPadrao()].find(g => g && posso.editar(quadroAtv(g.id) || g)) || null;
const atvIso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function atvLerLinha(texto, gid){
  const r = { titulo:'', grupo_id:gid, prioridade:'media', prazo:null, responsavel:null, pessoas:[], etiquetas:[] }; let t = ' ' + String(texto || '').replace(/\s+/g, ' ').trim() + ' ';
  /* "SIN: filtrar" põe em outro quadro, quando nenhum está aberto */
  if (gid == null){ const m = t.match(/^ ([A-Za-z]{2,6}): /), g = m && meusGrupos().find(x => x.prefixo === m[1].toUpperCase() && posso.editar(x)); r.grupo_id = (g || atvDestino())?.id; if (g) t = ' ' + t.slice(m[0].length); }
  const gente = r.grupo_id != null ? pessoasMencionaveis(r.grupo_id) : [], donos = [];
  t = t.replace(/ @([\p{L}\p{N}._-]+)(?: (\p{Lu}[\p{L}-]+))?(?= )/gu, (tudo, n, sobrenome) => {
    const q = norm(n), ps = q === 'eu' || q === 'mim' ? [atvPessoa(state.perfil?.registro)] : gente.filter(m => norm(m.nome).split(/\s+/)[0].startsWith(q)).concat(gente.filter(m => norm(m.nome).split(/\s+/).slice(1).some(w => w.startsWith(q))));
    const comSobre = sobrenome && ps.find(m => norm(m.nome).split(/\s+/).includes(norm(sobrenome))), p = comSobre || ps[0];
    if (!p) return tudo; donos.push(p.registro); return sobrenome && !comSobre ? ' ' + sobrenome : ''; });
  [r.responsavel = null, ...r.pessoas] = [...new Set(donos)];
  const conhecidas = etiquetasDoQuadro(null);
  t = t.replace(/ #([\p{L}\p{N}_-]+)(?= )/gu, (_, e) => { const q = norm(e).replace(/[_-]/g, ' '); const c = conhecidas.find(x => norm(x) === q || norm(x).replace(/\s/g, '') === norm(e)) || e.replace(/[_-]/g, ' '); if (!r.etiquetas.includes(c)) r.etiquetas.push(c); return ''; });
  t = t.replace(/ !(urgente|alta|m[eé]dia|baixa)(?= )/giu, (_, p) => { r.prioridade = norm(p); return ''; });
  const hoje = new Date(hojeISO() + 'T12:00:00'), em = n => { const d = new Date(hoje); d.setDate(d.getDate() + n); return atvIso(d); };
  t = t.replace(/ (?:(?:at[eé]|para|pra|em|n[oa]|vence) )?(hoje|amanh[aã]|depois de amanh[aã]|domingo|(?:segunda|ter[cç]a|quarta|quinta|sexta)(?:-feira)?|s[aá]bado|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?) $/iu, (tudo, q) => {
    const k = norm(q).replace('-feira', ''), s = ATV_SEMANA.indexOf(k);
    if (k === 'hoje') r.prazo = em(0); else if (k === 'amanha') r.prazo = em(1); else if (k === 'depois de amanha') r.prazo = em(2); else if (s >= 0) r.prazo = em((s - hoje.getDay() + 7) % 7 || 7);
    else { const [d, m, a] = k.split('/').map(Number), x = new Date(a ? (a < 100 ? 2000 + a : a) : hoje.getFullYear(), m - 1, d, 12); if (x.getDate() !== d || x.getMonth() !== m - 1) return tudo; if (!a && x < hoje) x.setFullYear(x.getFullYear() + 1); r.prazo = atvIso(x); }
    return ' '; });
  r.titulo = t.trim(); return r;
}
function atvPrevia(texto, gid, padrao = {}){
  const l = atvLerLinha(texto.split('\n').at(-1), gid), dono = l.responsavel ?? padrao.responsavel, g = quadroAtv(l.grupo_id), pz = atvPrazo({ prazo:l.prazo });
  return [gid == null && g ? `<span>em <b>${esc(g.nome)}</b></span>` : '', dono != null ? `<span>com <b>${esc(atvPessoa(dono).nome)}</b></span>` : '<span>sem responsável</span>', l.pessoas.length ? `<span>e ${esc(l.pessoas.map(r => atvPessoa(r).nome).join(', '))}</span>` : '',
    pz ? `<span class="n-kan-prazo ${pz.tom}">${esc(pz.texto)}</span>` : '', l.prioridade !== 'media' ? `<span>prioridade ${esc(rotuloPrioridade(l.prioridade).toLowerCase())}</span>` : '', ...l.etiquetas.map(e => etiquetaHTML(e))].join('');
}
const atvCriarNoQuadro = (gid, padrao) => ({ texto:'Nova atividade', exemplo:'O que precisa ser feito', coluna:'a_fazer',
  ajuda:'No fim da frase: @pessoa, #etiqueta, !alta e uma data' + (gid == null ? '. Comece com SIN: para outro quadro' : ''),
  previa: s => atvPrevia(s, gid, padrao),
  mais: (s, { coluna }) => modalNovaAtividade(coluna, s, gid, padrao),
  aoCriar: async (s, { coluna, grupo }) => {
    const l = atvLerLinha(s, gid), porPessoa = atividades.quadro?.ctl.estado.agrupar === 'pessoa' && grupo ? +grupo : null; if (!l.titulo){ toast('Falta dizer o que precisa ser feito.', true); return false; }
    const p = { grupo_id:l.grupo_id, titulo:l.titulo, descricao:null, responsavel:l.responsavel ?? porPessoa ?? padrao.responsavel ?? null, prazo:l.prazo, prioridade:l.prioridade, status:coluna };
    if (l.pessoas.length) p.pessoas = l.pessoas; if (l.etiquetas.length) p.etiquetas = l.etiquetas;
    const { data, error } = await sb.rpc('atividade_criar', { p });
    if (error || data?.status !== 'ok'){ toast(data?.status === 'sem_permissao' ? 'Só quem está no grupo cria atividades nele.' : 'Não foi possível criar' + (error ? ': ' + error.message : '.'), true); return false; }
    toast(`${data.codigo} criada.`); await atvCarregar(true); atvRefazer(); carregarNotificacoes(); return true; } });

/* ============================================================
   NOVA ATIVIDADE, com todos os campos
   ============================================================ */
function modalNovaAtividade(status, texto, gid, padrao = {}){
  const g = quadroAtv(gid) || atvDestino() || atividades.grupoAtual, l = texto ? atvLerLinha(texto, gid ?? null) : {}, escolher = gid === null;
  const grupo = quadroAtv(l.grupo_id) || g; atividades.novaEm = grupo.id;
  atividades.novasEtiquetas = [...(l.etiquetas || [])];
  const dono = l.responsavel ?? padrao.responsavel ?? state.perfil?.registro, ets = etiquetasDoQuadro(grupo.id);
  abreModal(`<h3>Nova atividade</h3>
    <div class="form-grid atv-form">
      ${escolher ? `<div class="fld full"><label for="na-grupo">Quadro</label><select id="na-grupo" onchange="naGrupoMudou(+this.value)">${meusGrupos().filter(posso.editar).map(x => `<option value="${x.id}"${x.id === grupo.id ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></div>` : `<p class="n-ajuda full">Em ${esc(grupo.nome)}. O código sai na hora de salvar.</p>`}
      <div class="fld full"><label for="na-tit">O que precisa ser feito</label>
        <input id="na-tit" value="${esc(l.titulo || '')}" placeholder="Calibrar o encoder do protótipo"></div>
      <div class="fld full"><label for="na-desc">Detalhes (opcional)</label>${mdBarra('na-desc')}
        <textarea id="na-desc" rows="4" placeholder="Contexto, critério de pronto, links"></textarea></div>
      <div class="fld"><label for="na-resp">Responsável</label>
        <select id="na-resp">${naPessoasHTML(grupo.id, dono)}</select></div>
      <div class="fld"><label for="na-prazo">Prazo</label><input id="na-prazo" type="date" value="${esc(l.prazo || '')}"></div>
      <div class="fld"><label for="na-pri">Prioridade</label>
        <select id="na-pri">${PRIORIDADES.map(([k, r]) => `<option value="${k}" ${k === (l.prioridade || 'media') ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      <div class="fld"><label for="na-status">Etapa</label>
        <select id="na-status">${COLUNAS.map(([k, r]) => `<option value="${k}" ${k === (status || 'a_fazer') ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      <fieldset class="fld full"><legend class="n-rot">Outras pessoas ${dica('Além do responsável. Quem entra é avisado, segue o cartão e o vê em Minhas.')}</legend>
        <div id="na-pes" class="atv-outras">${naOutrasHTML(grupo.id, l.pessoas)}</div></fieldset>
      <div class="fld full"><label for="na-ets-in">Etiquetas</label>
        <div class="atv-ets" onclick="if(event.target===this)document.getElementById('na-ets-in').focus()">
          <span id="na-ets-lista"></span>
          <input id="na-ets-in" list="na-ets-dl" autocomplete="off" placeholder="Digite e tecle Enter" onkeydown="naEtTecla(event)" onblur="naEtAdicionar()">
        </div>
        <datalist id="na-ets-dl">${ets.map(e => `<option value="${esc(e)}">`).join('')}</datalist>
        ${ets.length ? `<div class="cd-linha" id="na-ets-sug">${ets.slice(0, 8).map(e => `<button type="button" class="n-kan-et tom-${tomEtiqueta(e)}" onclick="naEtAdicionar(this.dataset.et)" data-et="${esc(e)}">${esc(e)}</button>`).join('')}</div>` : ''}</div>
    </div>
    <p class="err-msg" id="na-erro" role="alert"></p>
    <div class="acts"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button type="button" class="btn solid" id="na-btn" onclick="salvarNovaAtividade()">Criar</button></div>`, true, true);
  naEtDesenhar();
  setTimeout(() => $('#na-tit')?.focus(), 50);
}
const naPessoasHTML = (gid, dono) => `<option value="">Ninguém ainda</option>${pessoasDoGrupoDe(gid, dono).map(m => `<option value="${m.registro}" ${m.registro === dono ? 'selected' : ''}>${esc(m.nome)}</option>`).join('')}`;
const naOutrasHTML = (gid, marcadas = []) => UI.escolhas({ nome:'na-pes', varias:true, rotulo:'Outras pessoas', valor:marcadas, itens:pessoasMencionaveis(gid).map(m => [m.registro, m.nome]) });
function naGrupoMudou(gid){ const dono = +$('#na-resp').value; atividades.novaEm = gid; $('#na-resp').innerHTML = naPessoasHTML(gid, dono); $('#na-pes').innerHTML = naOutrasHTML(gid); }
/* as etiquetas da atividade nova: Enter (ou vírgula) põe, o x tira, e a
   sugestão do quadro entra com a grafia de lá */
function naEtDesenhar(){
  const l = $('#na-ets-lista'); if (!l) return;
  l.innerHTML = atividades.novasEtiquetas.map((e, i) => etiquetaHTML(e, `<button type="button" class="x" onclick="naEtTirar(${i})" aria-label="Tirar a etiqueta ${esc(e)}">${UI.ic('fechar')}</button>`)).join('');
  document.querySelectorAll('#na-ets-sug [data-et]').forEach(b => { b.hidden = atividades.novasEtiquetas.some(x => norm(x) === norm(b.dataset.et)); });
}
function naEtAdicionar(valor){
  const inp = $('#na-ets-in'); if (!inp) return;
  const lista = atividades.novasEtiquetas, conhecidas = etiquetasDoQuadro(null);
  String(valor ?? inp.value).split(',').map(x => x.trim().replace(/\s+/g, ' ').slice(0, 32)).filter(Boolean).forEach(e => {
    const can = conhecidas.find(x => norm(x) === norm(e)) || e;
    if (!lista.some(x => norm(x) === norm(can)) && lista.length < 10) lista.push(can);
  });
  if (valor == null) inp.value = '';
  naEtDesenhar();
}
function naEtTirar(i){ atividades.novasEtiquetas.splice(i, 1); naEtDesenhar(); $('#na-ets-in')?.focus(); }
function naEtTecla(ev){
  if (ev.key === 'Enter' || ev.key === ','){ ev.preventDefault(); naEtAdicionar(); return; }
  if (ev.key === 'Backspace' && !ev.target.value && atividades.novasEtiquetas.length){ ev.preventDefault(); atividades.novasEtiquetas.pop(); naEtDesenhar(); }
}
async function salvarNovaAtividade(){
  const tit = $('#na-tit').value.trim();
  if (!tit){ $('#na-erro').textContent = 'Diga o que precisa ser feito.'; $('#na-tit').focus(); return; }
  naEtAdicionar();   /* o que ficou digitado sem Enter também vale */
  const pessoas = [...document.querySelectorAll('#na-pes input:checked')].map(x => +x.value), etiquetas = [...atividades.novasEtiquetas];
  $('#na-btn').disabled = true;
  try{
    const p = { grupo_id:atividades.novaEm, titulo:tit, descricao:$('#na-desc').value.trim() || null, responsavel:$('#na-resp').value || null,
      prazo:$('#na-prazo').value || null, prioridade:$('#na-pri').value, status:$('#na-status').value };
    /* sem a 2.17.0 a função não conhece os dois campos, e os ignora */
    if (pessoas.length) p.pessoas = pessoas;
    if (etiquetas.length) p.etiquetas = etiquetas;
    const { data, error } = await sb.rpc('atividade_criar', { p });
    if (error || data?.status !== 'ok'){
      $('#na-erro').textContent = data?.status === 'sem_permissao' ? 'Só quem está no grupo cria atividades nele.' : 'Não foi possível criar' + (error ? ': ' + error.message : '.');
      return;
    }
    fechaModal(); toast(`${data.codigo} criada.`);
    await atvCarregar(true); atvRefazer(); carregarNotificacoes();
  }catch(e){ falha(e, 'Não foi possível salvar'); }
  finally{ const b = $('#na-btn'); if (b) b.disabled = false; }
}

/* ============================================================
   O CARTÃO: folha lateral em #/atividades/card/<codigo>
   Responde o que é, com quem está, o que falta e qual é o próximo
   passo. Fechar devolve a tela que estava por baixo, no mesmo lugar.
   ============================================================ */
/* do quadro: o endereço muda e a tela por baixo fica como está */
function atvAbrir(codigo){
  if (!atvEhCartao()) state.telaAnterior = location.hash;
  history.pushState(null, '', '#/atividades/card/' + codigo);
  marcarMenu(); telaCard(codigo);
}
function atvFecharFolha(){ if (atividades.folha) atividades.folha.close(); }
window.addEventListener('hashchange', () => { if (atividades.folha && !atvEhCartao()) atvFecharFolha(); });

async function telaCard(codigo){
  codigo = String(codigo).toUpperCase();
  /* o cartão vai ser redesenhado: o seletor aberto perderia o botão */
  if (seletor.el){ seletor.el.remove(); seletor.el = null; seletor.cfg = null; }
  atividades.mudouPessoas = false; mencaoFechar(); atvGuardaRascunho();
  const conhecida = atividades.itens.find(x => x.codigo === codigo), aberta = atividades.folha?.dataset.codigo === codigo;
  if (atvBaseViva() && conhecida && !aberta) cdFolha(conhecida);
  await atvCarregar(true);
  if (!atvEhCartao()) return;
  let a = atividades.itens.find(x => norm(x.codigo) === norm(codigo));
  /* arquivada não está no quadro: busca-se pelo código */
  if (!a){
    const r = await sb.from('atividades_quadro').select('*').eq('codigo', codigo).maybeSingle();
    if (!r.error && r.data?.arquivada) a = r.data;
  }
  if (!a){
    atvFecharFolha();
    $('#main').innerHTML = cabecalho({ titulo:codigo + ' não encontrada', voltar:['Atividades', '#/atividades'],
      lead:'O código não existe, ou você não tem acesso ao quadro dela.' });
    return;
  }
  /* aberto por um link: o quadro do cartão fica por baixo */
  if (!atvBaseViva()){
    atividades.grupoAtual = grupoDoCartao(a) || grupoPadrao(); telaQuadro();
    atividades.base = { hash:'#/atividades/' + (atividades.grupoAtual?.prefixo || ''), el:$('#kanban') || $('#main').firstElementChild };
  } else atvRefazer();
  if (!aberta) cdFolha(a);
  atividades.card = a;
  const [c, l, s, o] = await Promise.all([
    sb.from('atividade_comentarios').select('*').eq('atividade_id', a.id).order('criado_em'),
    sb.from('atividade_log').select('*').eq('atividade_id', a.id).order('criado_em', { ascending:false }).limit(40),
    sb.from('atividade_seguidores').select('registro').eq('atividade_id', a.id),
    a.origem_tipo ? sb.rpc('atividade_origem_detalhe', { p_codigo: a.codigo }) : Promise.resolve({ data:null }),
    ckCarregar(a)
  ]);
  if (atividades.card !== a || !atividades.folha) return;
  atividades.origem = o.data || null;
  desenhaCard(a, c.data || [], l.data || [], (s.data || []).map(x => x.registro), o.data || null);
}
/* a folha, uma só: abrir outro cartão troca o que está nela */
function cdFolha(a){
  if (!atividades.folha){
    atividades.folha = NRO.folha({ titulo:a.titulo, corpoHtml:'', peHtml:' ', larga:true, rotulo:`Atividade ${a.codigo}`, aoFechar:() => {
      atvGuardaRascunho(); atividades.folha = null; atividades.card = null; mencaoFechar();
      if (atvEhCartao() && atividades.base){ history.replaceState(null, '', atividades.base.hash); marcarMenu(); }
    } });
    atividades.folha.classList.add('cd-folha');
    /* o primeiro Esc sai do campo em que se escrevia; o segundo fecha */
    atividades.folha.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && e.target.matches('textarea') && e.target.value.trim()){ e.preventDefault(); e.stopPropagation(); e.target.blur(); } });
  }
  const f = atividades.folha; f.dataset.codigo = a.codigo; f.setAttribute('aria-label', `Atividade ${a.codigo}`);
  f.querySelector('.n-folha-topo>div').innerHTML = cdTopoHTML(a);
  f.querySelector('.n-folha-corpo').innerHTML = `<div class="n-esq cd-esq"></div><div class="n-esq cd-esq g"></div><div class="n-esq cd-esq"></div>`;
  f.querySelector('.n-folha-corpo').scrollTop = 0; f.querySelector('.n-folha-pe').innerHTML = '';
}
/* o que estava escrito e não foi enviado volta quando o cartão reabre */
/* lê da folha, e não da página: ao fechar, a folha já saiu de lá */
function atvGuardaRascunho(){ const t = atividades.folha?.querySelector('#cd-coment'), k = atividades.card?.codigo; if (t && k){ if (t.value.trim()) atividades.rascunhos[k] = t.value; else delete atividades.rascunhos[k]; } }

const cdTopoHTML = a => `<p class="cd-onde"><span class="n-cod">${esc(a.codigo)}</span><a href="#/atividades/${esc(a.grupo_prefixo)}">${esc(a.grupo)}</a></p>
  <h2 id="cd-titulo"${editoCartao(a) ? ' class="editavel" onclick="editarTitulo()"' : ''}>${esc(a.titulo)}</h2>`;

/* onde está: as cinco etapas, e cada uma é o botão que leva para ela */
function cdEtapasHTML(a, edito){
  const k = COLUNAS.findIndex(c => c[0] === a.status);
  return `<ol class="n-caminho cd-etapas" aria-label="Etapas">${COLUNAS.map(([st, nome], i) => { const s = i < k || (st === 'concluida' && i === k) ? 'feito' : i === k ? 'agora' : 'falta', dentro = `<b>${nome}</b>${s === 'feito' ? UI.ic('visto') : ''}`;
    return `<li class="${s}"${i === k ? ' aria-current="step"' : ''}>${edito && i !== k ? `<button type="button" class="n-etapa" onclick="mudarCampo('status','${st}')" aria-label="Passar para ${nome}">${dentro}</button>` : `<span class="n-etapa">${dentro}</span>`}</li>`; }).join('')}</ol>`;
}
/* com quem está e o que falta, em uma frase */
function cdAgoraHTML(a){
  if (a.arquivada) return '';
  const p = a.responsavel != null ? atvPessoa(a.responsavel) : null, pz = atvPrazo(a), t = (atividades.checks || []).flatMap(l => l.itens), falta = t.filter(i => !i.feito).length, eu = p?.registro === state.perfil?.registro;
  const quem = a.status === 'concluida' ? 'Concluída' + (p ? `, por ${eu ? 'você' : esc(p.nome)}` : '') : p ? (eu ? 'Está com você' : `Está com ${esc(p.nome)}`) : 'Ninguém é responsável ainda';
  return `${p ? avatarFoto(p, 28, 10) : ''}<span>${quem}${pz ? `, <b class="${pz.tom}">${esc(pz.texto)}</b>` : ''}.${falta && a.status !== 'concluida' ? ` ${falta === 1 ? 'Falta um item' : `Faltam ${falta} itens`} da checklist.` : ''}</span>`;
}
/* o próximo passo: um botão cheio, e no máximo um ao lado */
function cdPassos(a, o){
  const dec = cdDecide(o), ir = (st, t, cls, ic) => ({ t, cls, ic, onclick:`mudarCampo('status','${st}')` });
  if (dec) return [{ t:dec, cls:'solid', ic:'pedido', onclick:'cdDecidir()' }];
  if (a.origem_tipo === 'newsletter') return [{ t:'Revisar newsletter', cls:'solid', href:'#/servicos/newsletter/' + a.origem_id }];
  if (a.status === 'concluida') return [ir('fazendo', 'Reabrir', 'ghost', 'desfazer')];
  if (a.status === 'revisao') return [ir('concluida', 'Concluir', 'confirma', 'visto'), ir('fazendo', 'Devolver', 'ghost')];
  if (a.status === 'fazendo') return [ir('revisao', 'Mandar para revisão', 'solid'), ir('concluida', 'Concluir', 'ghost')];
  return [ir('fazendo', 'Começar', 'solid'), a.responsavel == null ? { t:'Assumir', cls:'ghost', onclick:`mudarCampo('responsavel',${state.perfil?.registro})` } : null].filter(Boolean);
}
function cdPeHTML(a, edito){
  const l = edito && !a.arquivada ? cdPassos(a, atividades.origem) : cdDecide(atividades.origem) ? cdPassos(a, atividades.origem) : [];
  return `<button type="button" class="n-bic" id="cd-mais" onclick="cdMais(this)" aria-haspopup="menu" aria-label="Mais ações">${UI.ic('opcoes')}</button><span class="cd-passos">${l.map((p, i) => p.href ? `<a class="btn ${p.cls}" href="${esc(p.href)}">${esc(p.t)}</a>`
    : `<button type="button" class="btn ${p.cls}"${i ? '' : ' id="cd-proximo"'} onclick="${esc(p.onclick)}">${p.ic ? UI.ic(p.ic) : ''}${esc(p.t)}</button>`).reverse().join('')}</span>`;
}
function cdMais(bt){
  const a = atividades.card, edito = editoCartao(a), dono = posso.editar(grupoDoCartao(a)), sigo = atividades.sigo;
  NRO.menu(bt, [edito && !a.arquivada && { texto:'Mudar o título', icone:'editar', fazer:editarTitulo },
    { texto:sigo ? 'Deixar de seguir' : 'Seguir', icone:'sino', detalhe:sigo ? 'Você é avisado do que muda aqui' : 'Receber aviso do que mudar aqui', fazer:() => alternarSeguir(sigo) },
    edito && !a.arquivada && { texto:a.sinalizada ? 'Tirar a sinalização' : 'Sinalizar', icone:'bandeira', detalhe:a.sinalizada ? '' : 'Avisa quem segue e o gestor', fazer:modalSinalizar },
    { texto:'Copiar link', icone:'link', fazer:() => copiarLinkCartao() },
    a.pessoas !== undefined && dono && !a.arquivada && { texto:'Espelhar ou mover de quadro', icone:'trocar', fazer:modalOutroQuadro },
    dono && !a.arquivada && '-', dono && !a.arquivada && { texto:'Arquivar', icone:'arquivar', fazer:arquivarAtividade }].filter(Boolean), { rotulo:'Mais ações' });
}
/* o que muda de lugar quando um campo é salvo, sem tocar no resto da folha */
function cdAtualizar(){
  const a = atividades.card, f = atividades.folha; if (!a || !f) return; const edito = editoCartao(a) && !a.arquivada, por = (id, h) => { const e = $(id); if (e) e.innerHTML = h; };
  por('#cd-etapas', cdEtapasHTML(a, edito)); por('#cd-agora', cdAgoraHTML(a)); f.querySelector('.n-folha-pe').innerHTML = cdPeHTML(a, editoCartao(a)); cdEtapaNaVista();
}
function cdEtapaNaVista(){ const o = $('.cd-etapas'), l = o?.querySelector('[aria-current]'); if (o && l && o.scrollWidth > o.clientWidth) o.scrollLeft = l.offsetLeft - (o.clientWidth - l.offsetWidth) / 2; }

const cdSecao = (id, titulo, acaoHtml, corpoHtml) => `<section class="cd-sec" id="${id}"><div class="cd-sec-topo"><h3>${titulo}</h3>${acaoHtml || ''}</div>${corpoHtml}</section>`;
function desenhaCard(a, comentarios, log, seguidores, origem){
  const f = atividades.folha; if (!f) return;
  const edito = editoCartao(a) && !a.arquivada, dono = posso.editar(grupoDoCartao(a)), corpo = f.querySelector('.n-folha-corpo'), y = corpo.scrollTop, foco = f.contains(document.activeElement) ? document.activeElement.id : '';
  const copias = [...new Set(log.filter(e => e.tipo === 'copiou_para' && e.para).map(e => e.para))];
  Object.assign(atividades, { comentarios, sigo:seguidores.includes(state.perfil?.registro) });

  f.querySelector('.n-folha-topo>div').innerHTML = cdTopoHTML(a);
  corpo.innerHTML = `
    ${a.arquivada ? `<div class="n-nota atencao"><b>Arquivada.</b> Está fora do quadro.${dono ? `<div class="n-acoes"><button type="button" class="btn ghost mini" onclick="restaurarAtividade('${a.id}','${esc(a.codigo)}')">Restaurar</button></div>` : ''}</div>` : ''}
    ${a.sinalizada ? `<div class="n-nota atencao"><b>Precisa de atenção.</b> ${esc(a.sinalizada_motivo || '')}${edito ? '<div class="n-acoes"><button type="button" class="btn ghost mini" onclick="salvarSinal(false)">Resolvido</button></div>' : ''}</div>` : ''}
    <p class="cd-agora" id="cd-agora">${cdAgoraHTML(a)}</p>
    <div id="cd-etapas">${cdEtapasHTML(a, edito)}</div>
    <div class="cd-grade">
      <div class="cd-principal">
        ${blocoOrigem(a, origem)}
        ${cdSecao('cd-sec-desc', 'Descrição', edito ? `<button type="button" class="btn mini" onclick="editarDescricao()">${a.descricao ? 'Editar' : 'Escrever'}</button>` : '',
          `<div id="cd-desc" class="cd-desc md${edito ? ' editavel' : ''}" ${edito ? 'onclick="editarDescricao(event)"' : ''}>${a.descricao ? md(a.descricao) : `<span class="muted">${edito ? 'O que precisa sair, e como saber que ficou pronto.' : 'Sem descrição.'}</span>`}</div>`)}
        ${ckCartaoHTML(a, edito)}
        ${cdSecao('cd-sec-conversa', 'Conversa', '', `<div class="cd-coments" id="cd-coments">${comentarios.map(comentarioHTML).join('')}</div>
          <div class="cd-novo"><textarea id="cd-coment" rows="2" aria-label="Comentário" placeholder="Escreva um comentário. Com @ você marca alguém, que é avisado">${esc(atividades.rascunhos[a.codigo] || '')}</textarea>
            <div class="cd-novo-pe"><button type="button" class="btn mini" onclick="mencaoIniciar('cd-coment')">${UI.ic('mencao')}Marcar</button>
              <button type="button" class="btn solid mini" id="cd-btn" onclick="enviarComentario()">Comentar</button></div></div>`)}
      </div>
      <aside class="cd-ficha" aria-label="Ficha">${cdFichaHTML(a, edito, copias)}
        <details class="cd-hist" ontoggle="this.open&&cdHistorico()"><summary>Histórico</summary><ol id="cd-hist">${cdLogHTML(log)}</ol></details></aside>
    </div>`;
  f.querySelector('.n-folha-pe').innerHTML = cdPeHTML(a, editoCartao(a));
  corpo.scrollTop = y; cdEtapaNaVista();
  if (foco) document.getElementById(foco)?.focus({ preventScroll:true });
  ligarMencoes('cd-coment', a.grupo_id);
  ckLigarArraste(edito);
}
/* a ficha: quem edita vê o campo; quem só lê, o valor */
function cdFichaHTML(a, edito, copias){
  const pes = pessoasDoGrupoDe(a.grupo_id, a.responsavel), h = a.estimativa_h, extras = [];
  if (a.pessoas !== undefined) extras.push(`<div class="cd-bloco"><span class="n-rot">Outras pessoas</span><div class="cd-linha" id="cd-pessoas">${pessoasChipsHTML(a, edito)}</div></div>`,
    `<div class="cd-bloco"><span class="n-rot">Etiquetas</span><div class="cd-linha" id="cd-etiquetas">${etiquetasChipsHTML(a, edito)}</div></div>`);
  const campos = edito ? `<div class="cd-campos">
      <label><span>Responsável</span><select id="cd-responsavel" onchange="mudarCampo('responsavel', this.value)"><option value="">Ninguém</option>${pes.map(m => `<option value="${m.registro}" ${m.registro === a.responsavel ? 'selected' : ''}>${esc(m.nome)}</option>`).join('')}</select></label>
      <label><span>Prazo</span><input type="date" id="cd-prazo" value="${esc(a.prazo || '')}" onchange="mudarCampo('prazo', this.value)"></label>
      <label><span>Prioridade</span><select id="cd-prioridade" onchange="mudarCampo('prioridade', this.value)">${PRIORIDADES.map(([k, l]) => `<option value="${k}" ${k === a.prioridade ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label><span>Estimativa</span><span class="cd-h"><input type="number" id="cd-estimativa" step="0.5" min="0" value="${h ?? ''}" oninput="cdEstimativa(this)" onblur="cdEstimativa(this, true)"> horas</span></label></div>`
    : UI.pares([['Responsável', a.responsavel != null ? esc(atvPessoa(a.responsavel).nome) : 'Ninguém'], ['Prazo', a.prazo ? fmtD(a.prazo) : 'Sem prazo'], ['Prioridade', esc(rotuloPrioridade(a.prioridade))], h != null && ['Estimativa', `${String(h).replace('.', ',')} horas`]]);
  return `${campos}${extras.join('')}${quadrosHTML(a)}
    <p class="cd-copia">${a.criado_por_nome ? `Criada por ${esc(a.criado_por_nome)} em ` : 'Criada em '}${fmtD(String(a.criado_em).slice(0, 10))}.${
      a.copia_de_codigo ? ` Cópia de <a href="#/atividades/card/${esc(a.copia_de_codigo)}">${esc(a.copia_de_codigo)}</a>.` : ''}${
      copias.length ? ` Cópias: ${copias.map(c => `<a href="#/atividades/card/${esc(c)}">${esc(c)}</a>`).join(', ')}.` : ''}</p>`;
}
const cdLogHTML = log => log.map(e => `<li>${esc(frasesLog(e))}<small>${esc((state.membros || []).find(m => m.registro === e.registro)?.nome || 'O portal')}, ${fmtQuando(e.criado_em)} ${viaConector(e)}</small></li>`).join('') || '<li>Sem histórico.</li>';
async function cdHistorico(){
  const a = atividades.card; if (!a) return;
  const { data } = await sb.from('atividade_log').select('*').eq('atividade_id', a.id).order('criado_em', { ascending:false }).limit(40), el = $('#cd-hist');
  if (el && data && atividades.card === a) el.innerHTML = cdLogHTML(data);
}

/* ============================================================
   DE ONDE VEIO O CARTÃO
   Um cartão pode ter nascido de um pedido, de um apontamento, de uma
   ocorrência, do reporte ou da newsletter. Este bloco mostra o fato;
   a decisão de um pedido é a da casca (abrirDecisao), a mesma da
   Caixa e da tela do pedido.
   ============================================================ */
/* rótulos dos campos que cada tipo de solicitação guarda em "dados" */
const ROTULO_DADOS = {
  item:'Item pedido', justificativa:'Justificativa', tempo_necessario:'Por quanto tempo',
  observacoes:'Observações', data_inicio:'Início', data_fim:'Fim', motivo:'Motivo',
  data_prevista:'Data prevista', gestor_registro:'Gestor', tema:'Tema',
  preferencia:'Preferência', urgencia:'Urgência', descricao:'Descrição'
};
const cdOrigem = (titulo, corpo, acao) => `<section class="cd-origem" id="cd-origem"><div class="cd-sec-topo"><h3>${titulo}</h3>${acao || ''}</div>${corpo}</section>`;
function blocoOrigem(a, o){
  if (!a.origem_tipo) return '';
  if (a.origem_tipo === 'newsletter') return cdOrigem('Newsletter para revisar', '<p>A edição está na revisão da newsletter, com o texto e a prévia.</p>', `<a href="#/servicos/newsletter/${esc(a.origem_id)}">Abrir</a>`);
  if (a.origem_tipo === 'reporte') return cdOrigem('Sinalização do reporte semanal', '<p>Acompanhe o caso neste cartão. Ocorrência se registra na ficha da pessoa.</p>');
  if (!o) return cdOrigem('De onde veio', `<p>Este cartão nasceu de ${esc(ROTULO_ORIGEM[a.origem_tipo] || a.origem_tipo)}, mas o registro de origem não foi encontrado.</p>`);
  if (o.status === 'sem_permissao') return cdOrigem('De onde veio', '<p>Você não tem acesso ao conteúdo da origem.</p>');
  return { solicitacao:origemSolicitacao, ocorrencia:origemOcorrencia, apontamento:origemApontamento }[o.tipo]?.(o) || '';
}
const cdFechado = o => ['aprovada', 'recusada', 'concluida', 'cancelada'].includes(o.status);
const cdMeuPedido = o => o.registro === state.perfil?.registro && state.perfil?.papel !== 'admin';
/* o texto do botão que decide, ou '' quando esta pessoa não decide aqui */
const cdDecide = o => o?.tipo === 'solicitacao' && o.protocolo && !cdFechado(o) && can() && !cdMeuPedido(o) && !(o.dados || {}).labbio_pedido_id ? 'Decidir o pedido' : '';
function cdDecidir(){
  const o = atividades.origem, a = atividades.card; if (!o?.protocolo || !a) return;
  abrirDecisao(o.protocolo, () => { carregarNotificacoes(); if (atividades.card?.codigo === a.codigo) telaCard(a.codigo); });
}
const cdPessoa = o => `<a href="#/pessoas/${o.registro}">${esc(o.membro || ('Registro ' + o.registro))}</a>`;
function origemSolicitacao(o){
  const dados = o.dados || {}, fechada = cdFechado(o), bio = dados.labbio_pedido_id;
  const campos = Object.keys(dados).filter(k => !['item_id', 'labbio_pedido_id'].includes(k) && dados[k] != null && String(dados[k]).trim() !== '')
    .map(k => [ROTULO_DADOS[k] || k, esc(String(dados[k]))]);
  return cdOrigem(`${esc(TIPOS_SOL[o.especie] || o.especie)}`, `
    ${UI.pares([['Quem pediu', cdPessoa(o)], ['Pedido', `<span class="n-cod">${esc(o.protocolo || '')}</span>, de ${fmtD(String(o.criado_em).slice(0, 10))}`], ['Situação', esc(STATUS_SOL[o.status]?.l || o.status)], ...campos,
      o.resposta && ['Resposta', `${esc(o.resposta)}${o.respondido_por ? `<br><small>${esc(o.respondido_por)}${o.respondido_em ? ', ' + fmtD(String(o.respondido_em).slice(0, 10)) : ''}</small>` : ''}`]])}
    ${!fechada && cdMeuPedido(o) ? '<p class="n-ajuda">Este pedido é seu: outra pessoa do Depto. de Pessoal decide.</p>'
      : bio ? blocoBiometria(bio) : !fechada && !can() ? '<p class="n-ajuda">Só o Depto. de Pessoal decide este pedido.</p>' : ''}`,
    o.protocolo && !bio && (fechada || !cdDecide(o)) ? `<button type="button" class="btn mini" onclick="cdDecidir()">${fechada ? 'Ver a decisão' : 'Ver o pedido'}</button>` : '');
}
/* pedido de acesso biométrico (2.19.1): o Pessoal vê os dados e a foto e encaminha ao LABBIO */
function blocoBiometria(id){
  if (!can()) return '<p class="n-ajuda">Só o Depto. de Pessoal decide este pedido.</p>';
  carregarModulo('biometria').then(() => bioPessoalBloco(id)).catch(() => {
    const el = document.getElementById('bio-pessoal'); if (el) el.innerHTML = UI.nota('erro', 'Não foi possível carregar o pedido de biometria.'); });
  return `<div id="bio-pessoal" class="cd-bio">${estado.carregando()}</div>`;
}
const origemOcorrencia = o => cdOrigem('Ocorrência registrada na ficha', UI.pares([['Pessoa', cdPessoa(o)], ['Tipo', esc(o.especie || 'Sem tipo')], ['Data', o.data ? fmtD(String(o.data).slice(0, 10)) : 'Sem data'],
  ['Registrada por', esc(o.responsavel || 'Sem registro')], o.descricao && ['Descrição', esc(o.descricao)]]), `<a href="#/pessoas/${o.registro}">Abrir a ficha</a>`);
function origemApontamento(o){
  const itens = o.itens || [], sin = itens.filter(i => i.sinalizado).length;
  return cdOrigem(`Apontamento semanal de ${esc(o.grupo || 'um grupo')}`, `
    ${UI.pares([o.data && ['Semana', fmtD(String(o.data).slice(0, 10))], ['Entregue por', esc(o.responsavel || 'Sem registro')], ['Pessoas', String(itens.length)], ['Sinalizadas', sin ? `<b class="atencao">${sin}</b>` : 'Nenhuma']])}
    ${itens.length ? `<div class="n-rola"><table class="tabela trabalho"><thead><tr><th>Membro</th><th>Assiduidade</th><th>Entregas</th><th>Sinalização</th></tr></thead>
      <tbody>${itens.map(i => `<tr><td>${esc(i.membro || ('Registro ' + i.registro))}</td><td>${esc(i.assiduidade || '')}</td><td>${esc(i.entregas || '')}</td>
        <td>${i.sinalizado ? `${UI.estado('espera', 'Sim')}${i.justificativa ? `<div class="small muted">${esc(i.justificativa)}</div>` : ''}` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}`);
}

/* As pessoas que podem responder por uma atividade do grupo, mais quem
   já responde por ela. Sem essa segunda parte, alguém que saiu do grupo
   sumia da lista, o seletor caía em "ninguém" e o próximo salvamento
   apagava o responsável sem ninguém pedir. */
function pessoasDoGrupoDe(grupoId, incluirRegistro){
  const g = atividades.grupos.find(x => x.id === grupoId);
  const lista = (state.membros || []).filter(m => gruposEfetivos(m).has(g?.nome)
    && ['Ativo','Em pausa / avaliação'].includes(m.status));
  if (incluirRegistro != null && !lista.some(m => m.registro === incluirRegistro)){
    const fora = (state.membros || []).find(m => m.registro === incluirRegistro);
    if (fora) lista.unshift({ ...fora, nome: fora.nome + ' (fora do grupo)' });
  }
  return lista;
}
/* Quem se pode marcar e atribuir num quadro: num quadro reservado, só
   quem está no grupo (os outros nem leem o cartão); nos abertos, a equipe
   ativa, com o grupo primeiro. */
function pessoasMencionaveis(grupoId){
  const g = atividades.grupos.find(x => x.id === grupoId);
  const doGrupo = pessoasDoGrupoDe(grupoId);
  if (g?.reservado) return doGrupo;
  const ja = new Set(doGrupo.map(m => m.registro));
  return [...doGrupo, ...(state.membros || []).filter(m => !ja.has(m.registro)
    && ['Ativo','Em pausa / avaliação','Sob demanda'].includes(m.status))];
}

function frasesLog(e){
  switch (e.tipo){
    case 'criou':        return 'Criou a atividade';
    case 'moveu':        return `Moveu de "${rotuloStatus(e.de)}" para "${rotuloStatus(e.para)}"`;
    case 'atribuiu':     return e.para ? `Atribuiu a ${e.para}` : 'Removeu o responsável';
    case 'incluiu':      return `Incluiu ${e.para}`;
    case 'retirou':      return `Retirou ${e.para}`;
    case 'etiquetas':    return e.para ? `Etiquetas: ${e.para}` : 'Tirou as etiquetas';
    case 'prazo':        return e.para ? `Prazo para ${fmtD(e.para)}` : 'Removeu o prazo';
    case 'prioridade':   return `Mudou a prioridade de ${rotuloPrioridade(e.de).toLowerCase()} para ${rotuloPrioridade(e.para).toLowerCase()}`;
    case 'sinalizou':    return e.para ? `Sinalizou: ${e.para}` : 'Sinalizou como precisando de atenção';
    case 'dessinalizou': return 'Tirou a sinalização';
    case 'comentou':     return 'Comentou';
    case 'apagou_comentario': return 'Apagou um comentário';
    case 'checklist':    return `Criou a checklist "${e.para}"`;
    case 'checklist_excluida': return `Excluiu a checklist "${e.para}"`;
    case 'concluiu_item':return `Concluiu "${e.para}"`;
    case 'copiou_de':    return `Copiada de ${e.para}`;
    case 'copiou_para':  return `Copiada para ${e.para}`;
    case 'espelhou':     return `Espelhou no quadro ${e.para}`;
    case 'tirou_espelho':return `Tirou o espelho do quadro ${e.para}`;
    case 'arquivou':     return e.para ? `Arquivou (a cópia seguiu em ${e.para})` : 'Arquivou';
    case 'restaurou':    return 'Restaurou ao quadro';
    case 'decidiu':      return `Decidiu o pedido: de ${e.de || 'aberta'} para ${e.para}`;
    case 'concedeu':     return `Concedeu acesso: ${e.para}`;
    case 'editou':       return e.campo === 'grupo' ? `Mudou de quadro, de ${e.de} para ${e.para}` : 'Editou o conteúdo';
    default:             return e.tipo;
  }
}

/* ---- edições no lugar ---- */
function editarTitulo(){
  const a = atividades.card, el = $('#cd-titulo');
  /* clicar dentro do campo (mover o cursor) chega aqui pelo onclick do
     título: o campo já existe, então não recria nem salva */
  if (!a || !el || $('#cd-tit-in')) return;
  el.innerHTML = `<input id="cd-tit-in" class="cd-in" aria-label="Título" value="${esc(a.titulo)}">`;
  const i = $('#cd-tit-in'); i.focus(); i.select();
  const volta = () => { el.textContent = a.titulo; };
  i.onblur = async () => { const v = i.value.trim(); if (!v || v === a.titulo) return volta(); if (await mudarCampo('titulo', v)) volta(); };
  i.onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); i.blur(); }
                       if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); i.onblur = null; volta(); } };
}
/* A descrição em Markdown: a barra de formatação, escrever e ver antes
   de salvar. Um link dentro da descrição continua sendo link — clicar
   nele não abre o editor. */
function editarDescricao(ev){
  if (ev?.target?.closest('a')) return;
  const a = atividades.card, el = $('#cd-desc');
  if ($('#cd-desc-in')) return $('#cd-desc-in').focus();
  el.classList.remove('editavel', 'md'); el.onclick = null;
  $('#cd-sec-desc .cd-sec-topo .btn')?.remove();
  el.innerHTML = `${mdBarra('cd-desc-in')}
    <textarea id="cd-desc-in" rows="8" aria-label="Descrição"
      placeholder="Contexto, critério de pronto, links. **negrito**, - lista, - [ ] tarefa">${esc(a.descricao||'')}</textarea>
    <div class="md md-ver" id="cd-desc-ver" hidden></div>
    <div class="acts">
      <button type="button" class="btn solid mini" onclick="salvarDescricao()">Salvar</button>
      <button type="button" class="btn mini" id="cd-desc-alt" onclick="alternarVerDescricao()">Ver</button>
      <button type="button" class="btn mini" onclick="clearTimeout(cdTimers.descricao);telaCard('${esc(a.codigo)}')">Cancelar</button></div>`;
  $('#cd-desc-in').focus();
  cdAutoSalvar('descricao', $('#cd-desc-in'), '#cd-desc');
}
function cdEstimativa(el, agora){
  const a = atividades.card, grava = () => mudarCampo('estimativa_h', el.value, { cartao:a, quieto:true });
  clearTimeout(cdTimers.estimativa_h);
  if (agora) grava(); else cdTimers.estimativa_h = setTimeout(grava, 1500);
}
function alternarVerDescricao(){
  const ta = $('#cd-desc-in'), ver = $('#cd-desc-ver'), bt = $('#cd-desc-alt');
  const vendo = !ver.hidden;
  if (!vendo) ver.innerHTML = ta.value.trim() ? md(ta.value) : '<span class="muted">Nada escrito.</span>';
  ver.hidden = vendo; ta.hidden = !vendo;
  document.querySelector('#cd-desc .md-barra')?.toggleAttribute('hidden', !vendo);
  bt.textContent = vendo ? 'Ver' : 'Escrever';
  if (vendo) ta.focus();
}
function salvarDescricao(){ clearTimeout(cdTimers.descricao); mudarCampo('descricao', $('#cd-desc-in').value, { redesenha:true }); }

/* Salvar um campo do cartão. Não redesenha o cartão: o campo que a pessoa
   está editando continua o mesmo elemento, com o foco. As etapas, a frase de
   cima e o próximo passo acompanham. Só a descrição, que termina a edição ao
   salvar, pede o redesenho. */
async function mudarCampo(campo, valor, opc = {}){
  const a = opc.cartao || atividades.card;
  const v = valor === '' ? null : valor;
  if (opc.quieto && String(v ?? '') === String(a[campo] ?? '')) return;
  const p = { id: a.id }; p[campo] = v;
  const { data, error } = await sb.rpc('atividade_editar', { p });
  const ativo = atividades.card === a;
  if (error || data?.status !== 'ok'){
    toast(data?.status === 'sem_permissao'
      ? 'Só quem está no grupo edita as atividades dele.'
      : 'Não foi possível salvar' + (error ? ': ' + error.message : '.'), true);
    if (ativo && !opc.quieto) telaCard(a.codigo);
    return false;
  }
  a[campo] = ['estimativa_h','responsavel'].includes(campo) && v !== null ? Number(v) : v;
  if (campo === 'responsavel') a.responsavel_nome = a.responsavel != null ? atvPessoa(a.responsavel).nome : null;
  a.atrasada = atvAtrasada(a);
  toast(campo === 'status' ? `${a.codigo} em ${rotuloStatus(v)}.` : 'Salvo.');
  carregarNotificacoes(); atvRefazer();
  if (ativo && opc.redesenha) telaCard(a.codigo);
  else if (ativo && ['status', 'responsavel', 'prazo'].includes(campo)){ cdAtualizar(); const r = $('#cd-responsavel'); if (r && campo === 'responsavel') r.value = a.responsavel ?? ''; if (campo === 'status') $('#cd-proximo')?.focus({ preventScroll:true }); }
  return true;
}
/* Campo de texto do cartão: salva ~1,5 s depois da última tecla e ao sair
   do campo (menos para um botão do próprio editor, que decide por si). */
const cdTimers = {};
function cdAutoSalvar(campo, el, aoSair){
  const a = atividades.card;
  const gravar = () => { clearTimeout(cdTimers[campo]); mudarCampo(campo, el.value, { cartao:a, quieto:true }); };
  el.addEventListener('input', () => { clearTimeout(cdTimers[campo]); cdTimers[campo] = setTimeout(gravar, 1500); });
  el.addEventListener('blur', ev => {
    if (aoSair && ev.relatedTarget && ev.relatedTarget.closest(aoSair)) return;
    gravar();
  });
}

/* ============================================================
   OUTRAS PESSOAS E ETIQUETAS (2.17.0)
   Um seletor só, que abre embaixo do botão: marcar e desmarcar salva
   na hora, e ao fechar o cartão é relido (o histórico ganhou a linha).
   ============================================================ */
function pessoasChipsHTML(a, edito){
  const ps = (a.pessoas || []).map(r => (state.membros || []).find(m => m.registro === r) || { registro:r, nome:'Registro ' + r });
  return ps.map(m => `<span class="pessoa-chip">${avatarFoto(m, 20, 8)}<span class="nm">${esc(m.nome)}</span>${
      edito ? `<button type="button" onclick="pessoaTirar(${m.registro})" aria-label="Tirar ${esc(m.nome)} do cartão">${UI.ic('fechar')}</button>` : ''}</span>`).join('')
    + (edito ? `<button type="button" class="cd-add" id="cd-add-pessoa" onclick="seletorPessoas(event)">${UI.ic('mais')}Pessoa</button>`
             : (ps.length ? '' : '<span class="small muted">Ninguém além do responsável.</span>'));
}
function etiquetasChipsHTML(a, edito){
  const ets = a.etiquetas || [];
  return ets.map(e => etiquetaHTML(e, edito ? `<button type="button" class="x" onclick="etiquetaTirar(this.parentNode.dataset.et)" aria-label="Tirar a etiqueta ${esc(e)}">${UI.ic('fechar')}</button>` : '',
      ` data-et="${esc(e)}"`)).join('')
    + (edito ? `<button type="button" class="cd-add" id="cd-add-etiqueta" onclick="seletorEtiquetas(event)">${UI.ic('mais')}Etiqueta</button>`
             : (ets.length ? '' : '<span class="small muted">Nenhuma.</span>'));
}
async function cartaoSalvar(p, desfaz){
  const a = atividades.card;
  const { data, error } = await sb.rpc('atividade_editar', { p:{ id:a.id, ...p } });
  if (error || data?.status !== 'ok'){
    desfaz?.();
    toast(semMigracao217(error) ? MIGRACAO_217 : data?.status === 'sem_permissao'
      ? 'Só quem está no grupo edita as atividades dele.' : motivoRPC(data, error, 'Não foi possível salvar'), true);
    return false;
  }
  atividades.mudouPessoas = true;
  return true;
}
function pessoasRedesenhar(){
  const el = $('#cd-pessoas'), a = atividades.card; if (el && a) el.innerHTML = pessoasChipsHTML(a, true);
  const e2 = $('#cd-etiquetas'); if (e2 && a) e2.innerHTML = etiquetasChipsHTML(a, true);
}
async function pessoaTirar(reg){
  const a = atividades.card, antes = [...(a.pessoas || [])];
  a.pessoas = antes.filter(r => r !== reg); pessoasRedesenhar();
  if (await cartaoSalvar({ pessoas:a.pessoas }, () => { a.pessoas = antes; pessoasRedesenhar(); })) telaCard(a.codigo);
}
async function etiquetaTirar(e){
  const a = atividades.card, antes = [...(a.etiquetas || [])];
  a.etiquetas = antes.filter(x => x !== e); pessoasRedesenhar();
  if (await cartaoSalvar({ etiquetas:a.etiquetas }, () => { a.etiquetas = antes; pessoasRedesenhar(); })) telaCard(a.codigo);
}

/* o que abre sobre a folha nasce dentro dela: fora do diálogo não recebe
   clique nem teclado. Em popover, não é cortado pela borda da folha. */
function atvPorCima(el, ancora){ el.popover = 'manual'; (ancora.closest('dialog') || document.body).append(el); el.showPopover(); }
/* o seletor genérico: itens [{ id, rotulo, sub, pre, grupo }] */
const seletor = { el:null, cfg:null, ativo:0 };
function seletorAbrir(ancora, cfg){
  seletorFechar();
  const el = document.createElement('div');
  el.className = 'sel-pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', cfg.titulo);
  el.innerHTML = `<input id="sel-q" placeholder="${esc(cfg.busca || 'Buscar')}" autocomplete="off"><div class="sel-lista" id="sel-lista" role="listbox"></div>`;
  atvPorCima(el, ancora);
  Object.assign(seletor, { el, cfg, ativo:0, ancora });
  const r = ancora.getBoundingClientRect();
  el.style.left = Math.max(12, Math.min(r.left, innerWidth - 332)) + 'px';
  const alto = 340, embaixo = r.bottom + 6 + alto <= innerHeight;
  el.style.top = (embaixo ? r.bottom + 6 : Math.max(12, r.top - 6 - alto)) + 'px';
  const q = el.querySelector('#sel-q');
  q.oninput = () => { seletor.ativo = 0; seletorDesenhar(); };
  q.onkeydown = e => {
    const ops = [...el.querySelectorAll('.sel-op')];
    if (e.key === 'ArrowDown'){ e.preventDefault(); seletor.ativo = Math.min(ops.length - 1, seletor.ativo + 1); seletorDesenhar(); }
    else if (e.key === 'ArrowUp'){ e.preventDefault(); seletor.ativo = Math.max(0, seletor.ativo - 1); seletorDesenhar(); }
    else if (e.key === 'Enter'){ e.preventDefault(); ops[seletor.ativo]?.click(); }
    else if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); seletorFechar(); ancora.focus?.(); }
  };
  seletorDesenhar();
  q.focus();
}
function seletorDesenhar(){
  const { el, cfg } = seletor; if (!el) return;
  const q = norm(el.querySelector('#sel-q').value.trim());
  const itens = cfg.itens().filter(i => !q || norm(i.rotulo + ' ' + (i.sub || '')).includes(q));
  const marcados = cfg.marcados();
  const criar = cfg.criar && q && !cfg.itens().some(i => norm(i.rotulo) === q) ? el.querySelector('#sel-q').value.trim() : null;
  let grupo = null, k = 0;
  const ops = [];
  itens.forEach(i => {
    if (i.grupo && i.grupo !== grupo){ grupo = i.grupo; ops.push(`<div class="sel-grp">${esc(grupo)}</div>`); }
    ops.push(`<button type="button" class="sel-op${k === seletor.ativo ? ' ativo' : ''}" role="option" aria-selected="${marcados.has(i.id)}"
      data-id="${esc(String(i.id))}" onclick="seletorEscolher(this.dataset.id)">${i.pre || ''}<span class="nm">${esc(i.rotulo)}</span>${
        i.sub ? `<span class="sub">${esc(i.sub)}</span>` : ''}${marcados.has(i.id) ? UI.ic('visto', 'ok') : ''}</button>`);
    k++;
  });
  if (criar) ops.push(`<button type="button" class="sel-op${k === seletor.ativo ? ' ativo' : ''}" onclick="seletorCriar()">${UI.ic('mais')}
    <span class="nm">Criar "${esc(criar)}"</span></button>`);
  el.querySelector('#sel-lista').innerHTML = ops.join('') || `<div class="sel-vazio">${esc(cfg.vazio || 'Nada encontrado.')}</div>`;
  el.querySelector('.sel-op.ativo')?.scrollIntoView({ block:'nearest' });
}
function seletorEscolher(id){
  const { cfg } = seletor; if (!cfg) return;
  const i = cfg.itens().find(x => String(x.id) === id); if (!i) return;
  cfg.alternar(i.id);
  seletorDesenhar();
}
function seletorCriar(){
  const { el, cfg } = seletor; if (!cfg?.criar) return;
  const t = el.querySelector('#sel-q').value.trim(); if (!t) return;
  cfg.criar(t); el.querySelector('#sel-q').value = ''; seletorDesenhar();
}
function seletorFechar(){
  if (!seletor.el) return;
  seletor.el.remove(); seletor.el = null; seletor.cfg = null;
  if (atividades.mudouPessoas && atividades.card){ atividades.mudouPessoas = false; telaCard(atividades.card.codigo); }
}
document.addEventListener('mousedown', e => {
  if (seletor.el && !seletor.el.contains(e.target) && !e.target.closest('.cd-add')) seletorFechar();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && seletor.el) seletorFechar(); });

function seletorPessoas(ev){
  ev?.stopPropagation();
  const a = atividades.card, g = grupoDoCartao(a);
  const doGrupo = new Set(pessoasDoGrupoDe(a.grupo_id).map(m => m.registro));
  seletorAbrir(ev.currentTarget, {
    titulo:'Outras pessoas', busca:'Buscar pessoa', vazio:'Ninguém com esse nome.',
    itens: () => pessoasMencionaveis(a.grupo_id).filter(m => m.registro !== a.responsavel).map(m => ({
      id:m.registro, rotulo:m.nome, sub:m.cargo || '', pre:avatarFoto(m, 22, 9),
      grupo: g?.reservado ? null : (doGrupo.has(m.registro) ? 'Do grupo ' + g?.nome : 'Outras pessoas') })),
    marcados: () => new Set(a.pessoas || []),
    alternar: async (reg) => {
      const antes = [...(a.pessoas || [])];
      a.pessoas = antes.includes(reg) ? antes.filter(r => r !== reg) : [...antes, reg];
      pessoasRedesenhar();
      await cartaoSalvar({ pessoas:a.pessoas }, () => { a.pessoas = antes; pessoasRedesenhar(); seletorDesenhar(); });
    }
  });
}
function seletorEtiquetas(ev){
  ev?.stopPropagation();
  const a = atividades.card;
  /* as opções: as do quadro, e as de toda a equipe depois */
  const doQuadro = etiquetasDoQuadro(a.grupo_id);
  const outras = [...new Set(atividades.itens.flatMap(x => x.etiquetas || []))].filter(e => !doQuadro.includes(e))
    .sort((x, y) => x.localeCompare(y, 'pt'));
  const alternar = async (e) => {
    const antes = [...(a.etiquetas || [])];
    const tem = antes.some(x => norm(x) === norm(e));
    if (!tem && antes.length >= 10) return toast('Até dez etiquetas por cartão.', true);
    a.etiquetas = tem ? antes.filter(x => norm(x) !== norm(e)) : [...antes, e];
    pessoasRedesenhar();
    await cartaoSalvar({ etiquetas:a.etiquetas }, () => { a.etiquetas = antes; pessoasRedesenhar(); seletorDesenhar(); });
  };
  seletorAbrir(ev.currentTarget, {
    titulo:'Etiquetas', busca:'Buscar ou criar etiqueta', vazio:'Digite para criar a primeira.',
    itens: () => [...new Set([...(a.etiquetas || []), ...doQuadro, ...outras])].map(e => ({
      id:e, rotulo:e, pre:`<span class="atv-cor tom-${tomEtiqueta(e)}"></span>`,
      grupo: doQuadro.includes(e) || (a.etiquetas || []).includes(e) ? 'Deste quadro' : 'De outros quadros' })),
    marcados: () => new Set(a.etiquetas || []),
    alternar,
    criar: (t) => alternar(t.replace(/\s+/g, ' ').slice(0, 32))
  });
}

/* ============================================================
   CHECKLISTS (2.17.0)
   Uma ou mais por cartão. Marcar salva na hora; colar uma lista cria um
   item por linha (e "- [x]" já entra marcado); arrastar reordena, e leva
   o item de uma lista para outra do mesmo cartão.
   ============================================================ */
async function ckCarregar(a){
  atividades.checks = null;
  const l = await sb.from('atividade_checklists').select('*').eq('atividade_id', a.id).order('ordem');
  if (l.error) return;   /* sem a 2.17.0 */
  const listas = l.data || [];
  const ids = listas.map(x => x.id);
  const i = ids.length ? await sb.from('atividade_checklist_itens').select('*').in('checklist_id', ids).order('ordem') : { data:[] };
  const itens = i.data || [];
  atividades.checks = listas.map(x => ({ ...x, itens: itens.filter(y => y.checklist_id === x.id).sort((p, q) => p.ordem - q.ordem) }));
}
function ckCartaoHTML(a, edito){
  const ls = atividades.checks;
  if (!ls || (!ls.length && !edito)) return '';
  return `<section class="cd-sec" id="cd-checks"><div class="cd-sec-topo head"><h3>Checklist</h3>${edito ? `<button type="button" class="btn mini" onclick="ckNovaLista()">Nova lista</button>` : ''}</div>
    <div id="ck-corpo">${ckListasHTML(edito)}</div></section>`;
}
function ckListasHTML(edito){
  const ls = atividades.checks || [];
  if (!ls.length) return '<p class="n-ajuda">Nenhuma lista. Serve para dividir o cartão em passos.</p>';
  return ls.map(l => {
    const t = l.itens.length, f = l.itens.filter(i => i.feito).length, pct = t ? Math.round(100 * f / t) : 0;
    return `<div class="ck-lista" data-lista="${l.id}">
      <div class="ck-topo">
        <h4 id="ck-tit-${l.id}" class="${edito ? 'editavel' : ''}" ${edito ? `onclick="ckRenomear('${l.id}')"` : ''}>${esc(l.titulo)}</h4>
        <span class="n">${f}/${t}</span>
        ${edito ? `<button type="button" class="n-bic p" onclick="ckExcluirLista('${l.id}')" aria-label="Excluir a checklist ${esc(l.titulo)}" data-dica="Excluir a checklist">${UI.ic('excluir')}</button>` : ''}</div>
      <div class="ck-barra${t && f === t ? ' cheia' : ''}" style="--v:${pct}%"></div>
      <div class="ck-itens" data-lista="${l.id}">${l.itens.map(i => `<div class="ck-item${i.feito ? ' feito' : ''}" data-id="${i.id}"${edito ? ' draggable="true"' : ''}>
          <input type="checkbox" ${i.feito ? 'checked' : ''} ${edito ? '' : 'disabled'} onchange="ckMarcar('${i.id}', this.checked)" aria-label="${esc(i.texto)}">
          <span class="tx${edito ? ' editavel' : ''}" id="ck-tx-${i.id}" ${edito ? `onclick="ckEditarItem(event,'${i.id}')"` : ''}>${mdInline(i.texto)}</span>
          ${edito ? `<span class="acs">${`<button type="button" class="n-bic p" onclick="ckMoverItem(this,'${i.id}')" aria-haspopup="menu" aria-label="Mover ${esc(i.texto)}" data-dica="Mover">${UI.ic('arrastar')}</button><button type="button" class="n-bic p" onclick="ckExcluirItem('${i.id}')" aria-label="Excluir ${esc(i.texto)}" data-dica="Excluir">${UI.ic('excluir')}</button>`}</span>` : ''}
        </div>`).join('')}</div>
      ${edito ? `<div class="ck-novo">
        <textarea id="ck-novo-${l.id}" class="ck-in" rows="1" aria-label="Novo item" placeholder="Novo item, ou uma lista colada"
          onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();ckAdicionar('${l.id}')}"
          oninput="this.style.height='auto';this.style.height=this.scrollHeight+'px'"></textarea>
        <button class="btn ghost mini" onclick="ckAdicionar('${l.id}')">Adicionar</button></div>` : ''}
    </div>`;
  }).join('');
}
function ckRedesenhar(focarLista){
  const el = $('#ck-corpo'), edito = editoCartao(atividades.card); if (!el) return;
  el.innerHTML = ckListasHTML(edito);
  ckLigarArraste(edito);
  const ag = $('#cd-agora'); if (ag) ag.innerHTML = cdAgoraHTML(atividades.card);
  if (focarLista) $('#ck-novo-' + focarLista)?.focus();
}
async function ckAcao(p, msg){
  const { data, error } = await sb.rpc('atividade_checklist', { p });
  if (error || data?.status !== 'ok'){
    toast(semMigracao217(error) ? MIGRACAO_217 : data?.status === 'sem_permissao'
      ? 'Só quem está no grupo mexe na checklist.' : motivoRPC(data, error, msg || 'Não foi possível salvar'), true);
    return null;
  }
  return data;
}
async function ckRecarregar(focarLista){ await ckCarregar(atividades.card); ckRedesenhar(focarLista); }
async function ckNovaLista(){
  const a = atividades.card;
  abreModal(`<h3>Nova checklist</h3>
    <div class="form-grid">
      <div class="fld full"><label for="ckn-tit">Título</label><input id="ckn-tit" maxlength="80" placeholder="Checklist"></div>
      <div class="fld full"><label for="ckn-itens">Itens (opcional) ${dica('Um por linha. Uma lista colada em Markdown também serve: "- [x]" entra marcado.')}</label>
        <textarea id="ckn-itens" rows="5" placeholder="Conferir a fonte&#10;Aterrar a bancada"></textarea></div>
    </div>
    <div class="acts"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" id="ckn-btn" onclick="ckCriarLista()">Criar</button></div>`);
  setTimeout(() => $('#ckn-tit')?.focus(), 50);
  atividades.ckPara = a.id;
}
async function ckCriarLista(){
  const bt = $('#ckn-btn'); if (bt) bt.disabled = true;
  const d = await ckAcao({ acao:'lista_criar', atividade_id:atividades.ckPara, titulo:$('#ckn-tit').value.trim() || null,
    texto:$('#ckn-itens').value || null }, 'Não foi possível criar a checklist');
  if (bt) bt.disabled = false;
  if (!d) return;
  fechaModal();
  await ckRecarregar(d.id);
}
async function ckAdicionar(listaId){
  const ta = $('#ck-novo-' + listaId), t = (ta?.value || '').trim(); if (!t) return;
  ta.disabled = true;
  const d = await ckAcao({ acao:'item_criar', checklist_id:listaId, texto:t });
  ta.disabled = false;
  if (!d) return;
  ta.value = '';
  await ckRecarregar(listaId);
}
async function ckMarcar(itemId, feito){
  const l = (atividades.checks || []).find(x => x.itens.some(i => i.id === itemId));
  const i = l?.itens.find(x => x.id === itemId); if (!i) return;
  const antes = i.feito; i.feito = feito; ckRedesenhar();
  const d = await ckAcao({ acao:'item_marcar', item_id:itemId, feito });
  if (!d){ i.feito = antes; ckRedesenhar(); }
}
async function ckExcluirItem(itemId){
  if (await ckAcao({ acao:'item_excluir', item_id:itemId })) await ckRecarregar();
}
async function ckExcluirLista(listaId){
  const l = (atividades.checks || []).find(x => x.id === listaId); if (!l) return;
  if (!await confirma(`Excluir a checklist <b>${esc(l.titulo)}</b>${l.itens.length ? ` e os ${l.itens.length} itens dela` : ''}?`, 'Excluir')) return;
  if (await ckAcao({ acao:'lista_excluir', checklist_id:listaId })) telaCard(atividades.card.codigo);
}
function ckEditarTexto(el, valor, salvar){
  el.onclick = null; el.classList.remove('editavel');
  el.innerHTML = `<input class="cd-in" value="${esc(valor)}">`;
  const i = el.querySelector('input'); i.focus(); i.select();
  let feito = false;
  const fim = async (grava) => { if (feito) return; feito = true;
    const v = i.value.trim();
    if (grava && v && v !== valor) await salvar(v);
    ckRedesenhar(); };
  i.onblur = () => fim(true);
  i.onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); i.blur(); } if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); fim(false); } };
}
function ckEditarItem(ev, itemId){
  if (ev?.target?.closest('a')) return;
  const l = (atividades.checks || []).find(x => x.itens.some(i => i.id === itemId));
  const i = l?.itens.find(x => x.id === itemId); if (!i) return;
  ckEditarTexto($('#ck-tx-' + itemId), i.texto, async v => { if (await ckAcao({ acao:'item_editar', item_id:itemId, texto:v })) i.texto = v; });
}
function ckRenomear(listaId){
  const l = (atividades.checks || []).find(x => x.id === listaId); if (!l) return;
  ckEditarTexto($('#ck-tit-' + listaId), l.titulo, async v => { if (await ckAcao({ acao:'lista_renomear', checklist_id:listaId, titulo:v })) l.titulo = v; });
}
/* sem arrastar: subir, descer ou levar para outra lista, pelo menu */
function ckMoverItem(bt, itemId){
  const ls = atividades.checks || [], l = ls.find(x => x.itens.some(i => i.id === itemId)), k = l.itens.findIndex(i => i.id === itemId), n = l.itens;
  const ir = async (lista, ordem) => { if (await ckAcao({ acao:'item_mover', item_id:itemId, checklist_id:lista, ordem })) await ckRecarregar(); };
  const entre = (p, q) => p && q ? (p.ordem + q.ordem) / 2 : p ? p.ordem + 1 : q.ordem - 1;
  NRO.menu(bt, [k > 0 && { texto:'Subir', icone:'cima', fazer:() => ir(l.id, entre(n[k - 2], n[k - 1])) }, k < n.length - 1 && { texto:'Descer', icone:'baixo', fazer:() => ir(l.id, entre(n[k + 1], n[k + 2])) },
    ...ls.filter(x => x !== l).map(x => ({ texto:`Levar para ${x.titulo}`, icone:'trocar', fazer:() => ir(x.id, (x.itens.at(-1)?.ordem || 0) + 1) }))].filter(Boolean).concat(n.length < 2 && ls.length < 2 ? [{ titulo:'É o único item' }] : []), { rotulo:'Mover o item' });
}
/* arrastar um item: solta antes do item de baixo, ou no fim da lista */
function ckLigarArraste(edito){
  if (!edito) return;
  let arrastado = null;
  document.querySelectorAll('#ck-corpo .ck-item[draggable]').forEach(el => {
    el.addEventListener('dragstart', e => { arrastado = el.dataset.id; e.dataTransfer.effectAllowed = 'move'; el.classList.add('indo'); });
    el.addEventListener('dragend', () => { el.classList.remove('indo'); });
  });
  document.querySelectorAll('#ck-corpo .ck-itens').forEach(box => {
    box.addEventListener('dragover', e => { if (arrastado){ e.preventDefault(); } });
    box.addEventListener('drop', async e => {
      if (!arrastado) return; e.preventDefault();
      const listaId = box.dataset.lista, l = atividades.checks.find(x => x.id === listaId);
      const sobre = e.target.closest('.ck-item');
      const outros = l.itens.filter(i => i.id !== arrastado);
      let ordem;
      if (sobre && sobre.dataset.id !== arrastado){
        const ix = outros.findIndex(i => i.id === sobre.dataset.id);
        const r = sobre.getBoundingClientRect(), depois = e.clientY > r.top + r.height / 2;
        const a1 = depois ? outros[ix] : outros[ix - 1], b1 = depois ? outros[ix + 1] : outros[ix];
        ordem = a1 && b1 ? (a1.ordem + b1.ordem) / 2 : a1 ? a1.ordem + 1 : (b1 ? b1.ordem - 1 : 1);
      } else ordem = (outros.length ? outros[outros.length - 1].ordem : 0) + 1;
      const id = arrastado; arrastado = null;
      if (await ckAcao({ acao:'item_mover', item_id:id, checklist_id:listaId, ordem })) await ckRecarregar();
    });
  });
}

/* ============================================================
   COMENTÁRIOS: Markdown, @ para marcar, e o seu se corrige (2.17.0)
   ============================================================ */
const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function comentarioHTML(c){
  const q = (state.membros || []).find(m => m.registro === c.registro);
  const menc = (c.mencionados || []).map(r => (state.membros || []).find(m => m.registro === r)).filter(Boolean);
  /* marcado pelo jeito antigo (os botões com o nome) não tem @ no texto:
     a linha de baixo diz quem foi marcado */
  const foraDoTexto = menc.filter(m => !new RegExp('@(' + escRe(m.nome) + '|' + escRe(rotuloMencao(m)) + ')', 'u').test(c.corpo || ''));
  const meu = c.registro != null && c.registro === state.perfil?.registro;
  const g = grupoDoCartao(atividades.card);
  return `<div class="cm" id="cm-${c.id}">
    ${q ? avatarFoto(q, 28, 10) : ''}
    <div class="cm-cx"><div class="cm-tp"><b>${esc(q?.nome || 'Alguém')}</b>
      <span>${fmtQuando(c.criado_em)}</span>${c.editado_em ? '<span class="ed">editado</span>' : ''}${viaConector(c)}</div>
    <div class="cm-cp md" id="cm-cp-${c.id}">${md(c.corpo, { mencoes: menc })}</div>
    ${foraDoTexto.length ? `<div class="cm-marcou">Marcou: ${foraDoTexto.map(m =>
      `<a class="mencao${m.registro === state.perfil?.registro ? ' eu' : ''}" href="#/pessoas/${m.registro}">@${esc(rotuloMencao(m))}</a>`).join(' ')}</div>` : ''}
    ${(meu && editoCartao(atividades.card)) || can() ? `<div class="cm-acs">
      ${meu && editoCartao(atividades.card) ? `<button type="button" onclick="comentarioEditar('${c.id}')">Editar</button>` : ''}
      <button type="button" onclick="comentarioExcluir('${c.id}')">Excluir</button></div>` : ''}
    </div></div>`;
}
/* os marcados de um texto: quem do quadro aparece como @Nome */
function mencoesNoTexto(texto, grupoId){
  const t = String(texto || '');
  return pessoasMencionaveis(grupoId).filter(m => m.registro !== state.perfil?.registro
    && new RegExp('@(' + escRe(m.nome) + '|' + escRe(rotuloMencao(m)) + ')(?![\\p{L}\\p{N}])', 'u').test(t)).map(m => m.registro);
}

async function enviarComentario(){
  const a = atividades.card;
  const cx = $('#cd-coment'), b = $('#cd-btn');
  const corpo = (cx?.value || '').trim();
  if (!corpo || !a) return;
  const mencionados = mencoesNoTexto(corpo, a.grupo_id);

  /* O try/finally é o que evita o comentário "pendurado": sem ele, um erro
     em qualquer linha daqui deixava o botão desabilitado para sempre e o
     texto parado na caixa, sem toast nenhum — parecia que o portal tinha
     engolido o comentário. E o texto só sai da caixa depois de o banco
     confirmar, para nunca se perder no caminho. */
  if (b){ b.disabled = true; b.textContent = 'Enviando…'; }
  try{
    const { data, error } = await sb.rpc('atividade_comentar',
      { p: { atividade_id: a.id, corpo, mencionados } });
    if (error || data?.status !== 'ok'){
      toast(motivoRPC(data, error, 'Não foi possível comentar'), true);
      return;
    }
    if (cx) cx.value = '';
    delete atividades.rascunhos[a.codigo];
    carregarNotificacoes();
    await telaCard(a.codigo);
  }catch(e){
    toast('Não foi possível comentar: ' + (e?.message || e), true);
  }finally{
    const btn = $('#cd-btn');
    if (btn){ btn.disabled = false; btn.textContent = 'Comentar'; }
  }
}
function comentarioEditar(id){
  const c = (atividades.comentarios || []).find(x => x.id === id); if (!c) return;
  const el = $('#cm-cp-' + id); if (!el) return;
  el.classList.remove('md');
  el.innerHTML = `<textarea id="cm-ed-${id}" rows="3" aria-label="Comentário">${esc(c.corpo)}</textarea>
    <div class="acts"><button class="btn solid mini" onclick="comentarioSalvar('${id}')">Salvar</button>
      <button class="btn mini" onclick="telaCard(atividades.card.codigo)">Cancelar</button></div>`;
  ligarMencoes('cm-ed-' + id, atividades.card.grupo_id);
  $('#cm-ed-' + id).focus();
}
async function comentarioSalvar(id){
  const corpo = ($('#cm-ed-' + id)?.value || '').trim(); if (!corpo) return;
  const { data, error } = await sb.rpc('atividade_comentario_editar', { p:{ id, corpo,
    mencionados: mencoesNoTexto(corpo, atividades.card.grupo_id) } });
  if (error || data?.status !== 'ok')
    return toast(semMigracao217(error) ? MIGRACAO_217 : motivoRPC(data, error, 'Não foi possível salvar o comentário'), true);
  carregarNotificacoes();
  telaCard(atividades.card.codigo);
}
async function comentarioExcluir(id){
  if (!await confirma('Excluir este comentário?', 'Excluir')) return;
  const { data, error } = await sb.rpc('atividade_comentario_excluir', { p:{ id } });
  if (error || data?.status !== 'ok')
    return toast(semMigracao217(error) ? MIGRACAO_217 : motivoRPC(data, error, 'Não foi possível excluir o comentário'), true);
  toast('Comentário excluído.');
  telaCard(atividades.card.codigo);
}

/* ---- @ para marcar ----
   Digitar @ abre a lista de quem se pode marcar no quadro, filtrada pelo
   que vem depois (sem acento, pelo nome e pelo sobrenome). Setas e Enter
   (ou Tab) escolhem; Esc fecha. Entra no texto "@Nome Sobrenome", que é
   como a menção aparece no comentário e como o banco sabe quem avisar. */
const mencao = { el:null, ta:null, grupo:null, lista:[], ativo:0, ini:0 };
function ligarMencoes(id, grupoId){
  const ta = document.getElementById(id); if (!ta || ta.dataset.menc) return;
  ta.dataset.menc = '1';
  ta.addEventListener('input', () => mencaoAtualizar(ta, grupoId));
  ta.addEventListener('click', () => mencaoAtualizar(ta, grupoId));
  ta.addEventListener('keydown', e => {
    if (!mencao.el || mencao.ta !== ta) return;
    if (e.key === 'ArrowDown'){ e.preventDefault(); mencao.ativo = (mencao.ativo + 1) % mencao.lista.length; mencaoDesenhar(); }
    else if (e.key === 'ArrowUp'){ e.preventDefault(); mencao.ativo = (mencao.ativo - 1 + mencao.lista.length) % mencao.lista.length; mencaoDesenhar(); }
    else if (e.key === 'Enter' || e.key === 'Tab'){ e.preventDefault(); mencaoEscolher(mencao.ativo); }
    else if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); mencaoFechar(); }
  });
  ta.addEventListener('blur', () => setTimeout(() => { if (mencao.ta === ta && document.activeElement !== ta) mencaoFechar(); }, 150));
}
function mencaoAtualizar(ta, grupoId){
  const antes = ta.value.slice(0, ta.selectionStart);
  const m = antes.match(/(^|[\s(])@([\p{L}\p{N}._-]{0,30})$/u);
  if (!m) return mencaoFechar();
  const q = norm(m[2]);
  const lista = pessoasMencionaveis(grupoId).filter(p => p.registro !== state.perfil?.registro)
    .filter(p => !q || norm(p.nome).split(/\s+/).some(w => w.startsWith(q)) || norm(p.nome).startsWith(q)).slice(0, 8);
  if (!lista.length) return mencaoFechar();
  Object.assign(mencao, { ta, grupo:grupoId, lista, ini: ta.selectionStart - m[2].length - 1,
    ativo: mencao.ta === ta && mencao.el ? Math.min(mencao.ativo, lista.length - 1) : 0 });
  if (!mencao.el){
    mencao.el = document.createElement('div');
    mencao.el.className = 'menc-pop'; mencao.el.setAttribute('role', 'listbox'); mencao.el.setAttribute('aria-label', 'Marcar alguém');
    atvPorCima(mencao.el, ta);
  }
  mencaoDesenhar(); mencaoPousar(); mencaoSeguir(mencao.el);
}
function mencaoPousar(){
  const p = posicaoDoCursor(mencao.ta), w = 300, h = mencao.el.offsetHeight;
  mencao.el.style.left = Math.max(12, Math.min(p.x, innerWidth - w - 12)) + 'px';
  mencao.el.style.top = (p.y + 6 + h > innerHeight - 8 ? Math.max(8, p.y - p.alto - h - 6) : p.y + 6) + 'px';
}
/* o campo pode andar com a lista aberta (a conversa termina de carregar, a
   folha rola): a lista vai junto */
function mencaoSeguir(el){
  if (el.dataset.segue) return; el.dataset.segue = '1';
  const onde = () => { const r = mencao.ta?.getBoundingClientRect(); return r ? `${r.left},${r.top},${r.width}` : ''; };
  let antes = onde();
  const olha = () => { if (mencao.el !== el || !el.isConnected) return; const o = onde(); if (o !== antes){ antes = o; mencaoPousar(); } requestAnimationFrame(olha); };
  requestAnimationFrame(olha);
}
function mencaoDesenhar(){
  if (!mencao.el) return;
  const g = grupoDoCartao(atividades.card);
  const doGrupo = new Set(pessoasDoGrupoDe(mencao.grupo).map(m => m.registro));
  mencao.el.innerHTML = mencao.lista.map((m, i) => `<button type="button" class="menc-op${i === mencao.ativo ? ' ativo' : ''}" role="option"
    aria-selected="${i === mencao.ativo}" onmousedown="event.preventDefault();mencaoEscolher(${i})">${avatarFoto(m, 22, 9)}
    <span class="nm">${esc(m.nome)}</span><span class="sub">${doGrupo.has(m.registro) ? esc(g?.prefixo || '') : ''}</span></button>`).join('');
}
function mencaoEscolher(i){
  const m = mencao.lista[i], ta = mencao.ta; if (!m || !ta) return;
  const ins = '@' + rotuloMencao(m) + ' ';
  const fim = ta.selectionStart;
  ta.value = ta.value.slice(0, mencao.ini) + ins + ta.value.slice(fim);
  const pos = mencao.ini + ins.length;
  ta.setSelectionRange(pos, pos); ta.focus();
  mencaoFechar();
}
function mencaoFechar(){ mencao.el?.remove(); mencao.el = null; mencao.ta = null; mencao.ativo = 0; }
/* o botão "Marcar": põe o @ onde está o cursor e abre a lista */
function mencaoIniciar(id){
  const ta = document.getElementById(id); if (!ta) return;
  const p = ta.selectionStart ?? ta.value.length, antes = ta.value.slice(0, p);
  const ins = (antes && !/\s$/.test(antes) ? ' ' : '') + '@';
  ta.value = antes + ins + ta.value.slice(p);
  ta.focus(); ta.setSelectionRange(p + ins.length, p + ins.length);
  ta.dispatchEvent(new Event('input'));
}
/* onde está o cursor no textarea, na tela: um espelho invisível com o
   mesmo estilo mede até o cursor */
function posicaoDoCursor(ta){
  const cs = getComputedStyle(ta), d = document.createElement('div');
  ['boxSizing','width','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','paddingTop','paddingRight',
   'paddingBottom','paddingLeft','fontStyle','fontVariant','fontWeight','fontSize','lineHeight','fontFamily','textAlign',
   'textTransform','textIndent','letterSpacing','wordSpacing','tabSize'].forEach(k => d.style[k] = cs[k]);
  Object.assign(d.style, { position:'absolute', visibility:'hidden', whiteSpace:'pre-wrap', overflowWrap:'break-word', top:'0', left:'-9999px' });
  d.textContent = ta.value.slice(0, ta.selectionStart);
  const s = document.createElement('span'); s.textContent = ta.value.slice(ta.selectionStart) || '.'; d.appendChild(s);
  document.body.appendChild(d);
  const r = ta.getBoundingClientRect(), alto = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.45;
  const x = r.left + s.offsetLeft - ta.scrollLeft, y = r.top + s.offsetTop - ta.scrollTop + alto;
  d.remove();
  return { x, y: Math.min(y, r.bottom), alto };
}
window.addEventListener('scroll', e => { if (mencao.el && e.target !== mencao.ta) mencaoFechar(); }, true);

/* ============================================================
   ESPELHAR OU MOVER PARA OUTRO QUADRO (2.18.0)
   Espelhar põe o MESMO cartão no outro quadro: o que muda em um muda
   no outro, e quem edita qualquer um dos quadros edita o cartão.
   Mover cria o cartão no outro quadro, com o prefixo dele (o código
   leva o prefixo do grupo), e arquiva este; os espelhos vão junto.
   As duas pedem edição neste quadro e no de destino.
   ============================================================ */
/* Os quadros em que o cartão está: o dono e os espelhos, cada um com o
   botão de tirar para quem edita aquele quadro (ou o dono). */
function quadrosHTML(a){
  const qs = quadrosDoCartao(a);
  if (qs.length < 2) return '';
  const tiro = q => q.id !== a.grupo_id && !a.arquivada && (posso.editar(q) || posso.editar(grupoDoCartao(a)));
  return `<div class="cd-bloco"><span class="n-rot">Quadros ${dica('O mesmo cartão em todos: o que muda em um muda nos outros. O código vem do primeiro, o quadro dono.')}</span>
    <div class="cd-linha" id="cd-quadros">${qs.map(q => `<span class="cd-quadro">
      <a href="#/atividades/${esc(q.prefixo)}">${esc(q.prefixo)} ${esc(q.nome)}</a>${q.id === a.grupo_id ? '<span class="muted">, dono</span>' : ''}
      ${tiro(q) ? `<button type="button" class="x" onclick="espelhoTirar(${q.id})" aria-label="Tirar de ${esc(q.nome)}">${UI.ic('fechar')}</button>` : ''}</span>`).join(' ')}</div></div>`;
}
function modalOutroQuadro(){
  const a = atividades.card;
  const destinos = meusGrupos().filter(x => posso.editar(x) && !noQuadro(a, x.id));
  if (!destinos.length) return toast('Nenhum outro quadro com edição.', true);
  abreModal(`<h3>${esc(a.codigo)} em outro quadro</h3>
    <div class="form-grid">
      <div class="fld full"><label for="cp-grupo">Quadro</label>
        <select id="cp-grupo">${destinos.map(x => `<option value="${x.id}">${esc(x.prefixo)} ${esc(x.nome)}</option>`).join('')}</select></div>
      <div class="fld full"><label>Como ${dica('Espelhar: o mesmo cartão nos dois quadros, sincronizado. Mover: o cartão passa para o outro quadro com outro código, e este fica arquivado.')}</label>
        <div class="seg" role="radiogroup" aria-label="Como">
          <label class="check"><input type="radio" name="cp-modo" id="cp-modo-espelhar" value="espelhar" checked> Espelhar</label>
          <label class="check"><input type="radio" name="cp-modo" id="cp-modo-mover" value="mover"> Mover</label></div></div>
    </div>
    <p class="err-msg" id="cp-erro"></p>
    <div class="acts">
      <button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" id="cp-btn" onclick="outroQuadroSalvar()">Confirmar</button></div>`, true);
}
async function outroQuadroSalvar(){
  const a = atividades.card, bt = $('#cp-btn');
  const gid = +$('#cp-grupo').value, mover = $('#cp-modo-mover')?.checked;
  const destino = quadroAtv(gid);
  bt.disabled = true;
  try{
    const { data, error } = await sb.rpc(mover ? 'atividade_mover' : 'atividade_espelhar', { p:{ id:a.id, grupo_id:gid } });
    if (error || data?.status !== 'ok'){
      $('#cp-erro').textContent = /does not exist|schema cache/i.test(error?.message || '')
        ? 'O banco ainda não tem a versão 2.18.0.'
        : data?.status === 'sem_permissao' ? 'Sem edição num dos dois quadros.'
        : motivoRPC(data, error, mover ? 'Cartão não movido' : 'Cartão não espelhado');
      return;
    }
    fechaModal();
    await atvCarregar(true);
    if (mover){
      toast(`${a.codigo} movida para ${destino?.nome || 'o outro quadro'} como ${data.codigo}.`);
      location.hash = '#/atividades/card/' + data.codigo;
    } else {
      toast(`${a.codigo} também está em ${destino?.nome || 'outro quadro'}.`);
      telaCard(a.codigo);
    }
  } finally { const b = $('#cp-btn'); if (b) b.disabled = false; }
}
async function espelhoTirar(gid){
  const a = atividades.card, q = quadroAtv(gid);
  if (!await confirma(`Tirar ${esc(a.codigo)} do quadro ${esc(q?.nome || '')}? O cartão continua nos outros.`, 'Tirar')) return;
  const { data, error } = await sb.rpc('atividade_espelho_remover', { p:{ id:a.id, grupo_id:gid } });
  if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Espelho não retirado'), true);
  toast(`${a.codigo} saiu de ${q?.nome || 'um quadro'}.`);
  await atvCarregar(true);
  telaCard(a.codigo);
}
const atvCopiarLink = codigo => copiar(location.origin + location.pathname + '#/atividades/card/' + codigo);
const copiarLinkCartao = () => atvCopiarLink(atividades.card.codigo);

function modalSinalizar(){
  const a = atividades.card;
  if (a.sinalizada){
    abreModal(`<h3>Tirar a sinalização</h3>
      <p class="n-ajuda">${esc(a.sinalizada_motivo || '')}</p>
      <div class="acts">
        <button class="btn ghost" onclick="fechaModal()">Voltar</button>
        <button class="btn solid" onclick="salvarSinal(false)">Resolvido</button></div>`);
    return;
  }
  abreModal(`<h3>Sinalizar</h3>
    <p class="n-ajuda">Quem segue a atividade é avisado e, se houver responsável, o gestor dele também. É assim que se escala um problema.</p>
    <div class="fld"><label for="sn-motivo">O que está acontecendo</label>
      <textarea id="sn-motivo" rows="3" placeholder="Bloqueada pelo fornecedor, sem resposta há uma semana"></textarea></div>
    <div class="acts">
      <button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="salvarSinal(true)">Sinalizar</button></div>`);
}
async function salvarSinal(ligar){
  const a = atividades.card;
  const { data, error } = await sb.rpc('atividade_sinalizar', { p: {
    id: a.id, sinalizada: ligar, motivo: ligar ? ($('#sn-motivo')?.value.trim() || null) : null }});
  fechaModal();
  if (error || data?.status !== 'ok'){ toast('Não foi possível sinalizar.', true); return; }
  carregarNotificacoes();
  telaCard(a.codigo);
}
async function alternarSeguir(sigoAgora){
  const a = atividades.card;
  const { data, error } = await sb.rpc('atividade_seguir', { p: { id: a.id, seguir: !sigoAgora }});
  if (error || (data?.status && data.status !== 'ok')) return toast(motivoRPC(data, error, 'Não foi possível mudar'), true);
  toast(sigoAgora ? `Você deixou de seguir ${a.codigo}.` : `Você segue ${a.codigo}.`);
  telaCard(a.codigo);
}
async function arquivarAtividade(){
  const a = atividades.card;
  const { data } = await sb.rpc('atividade_editar', { p: { id: a.id, arquivada: true }});
  if (data?.status !== 'ok'){ toast('Não foi possível arquivar.', true); return; }
  toast(`${a.codigo} arquivada.`);
  await atvCarregar(true); atvRefazer();
  atvFecharFolha();
}

/* ============================================================
   O QUE ESTE MÓDULO SABE ACHAR
   ============================================================ */
registrarBusca({
  fonte:'atividades', rotulo:'Atividades',
  buscar: (t) => filtrarSimples(atividades.itens.map(a => ({
    titulo: a.titulo,
    sub: `${rotuloStatus(a.status)}, ${a.grupo}${a.responsavel_nome ? ', ' + a.responsavel_nome : ''}${
      (a.etiquetas || []).length ? ', ' + a.etiquetas.join(', ') : ''}`,
    codigo: a.codigo,
    href: '#/atividades/card/' + a.codigo
  })), t, 6)
});
