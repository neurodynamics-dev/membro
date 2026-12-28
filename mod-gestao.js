/* ============================================================
   A FICHA DA PESSOA
   Carregado sob demanda por mod-pessoas.js (#/pessoas/<registro>). Script
   clássico: os botões chamam funções globais.

     #/pessoas/<registro>                resumo              de todos
     #/pessoas/<registro>/dados          vínculo e contato   quem vê a ficha
     #/pessoas/<registro>/pessoais       dados sob a LGPD    quem vê a ficha
     #/pessoas/<registro>/acessos        em que entra        a pessoa, o gestor, quem cuida
     #/pessoas/<registro>/trabalho       projetos, trabalhos e habilidades
     #/pessoas/<registro>/treinamentos   obrigatórios e certificados
     #/pessoas/<registro>/avaliacoes     ciclos e reporte semanal
     #/pessoas/<registro>/ocorrencias    o que foi registrado         quem cuida
     #/pessoas/<registro>/historico      a linha do tempo

   Quem não tem papel de gestão abre só o que o banco devolve em
   pessoa_ver. Acesso não se escreve mais na tabela: concede, renova e
   retira por função, sempre com o motivo.

   Usam daqui: mod-relatorios (gestao.ficha, membroAtual, CAMPOS_MEMBRO,
   camposPess, enderecoPess) e mod-pessoas (pageFicha, modalMembro).
   O registro do que mudou é #/acessos/registro (mod-acessos-contas.js).
   ============================================================ */
const gestao = { pronto:false, tiposOcorrencia:[], ficha:null, patrimonioVisto:null };

/* ---------- a carga ----------
   A casca carrega membros com as colunas que o portal inteiro usa; a ficha
   precisa da linha toda. Só quem vê a ficha pede. */
async function gestaoCarregar(){
  if (gestao.pronto) return;
  const [m, t] = await Promise.all([
    sb.from('membros').select('*').order('nome'),
    sb.from('tipos_ocorrencia').select('*').eq('ativo', true).order('nome')]);
  if (m.error) throw m.error;
  state.membros = m.data || [];
  gestao.tiposOcorrencia = t.error ? [] : (t.data || []);
  gestao.pronto = true;
}
const membroAtual = () => pesMembro(gestao.ficha?.reg);
async function carregarFicha(){
  const f = gestao.ficha, reg = f.reg;
  /* A linha é relida a cada abertura: quem pôs a pessoa num grupo noutra
     tela, ou noutra sessão, vê o grupo aqui. */
  const linha = await sb.from('membros').select('*').eq('registro', reg).maybeSingle();
  if (!linha.error && linha.data){ const m = pesMembro(reg); if (m) Object.assign(m, linha.data); else state.membros.push(linha.data); }
  /* A ficha é de quem tem o quadro, liderança inclusive; ocorrência, só de
     admin e pessoal. O papel de consulta nem chega a pedi-las. */
  const q = {
    acessos:sb.from('acessos_concedidos').select('*').eq('registro', reg),
    avals:sb.from('avaliacoes').select('*').eq('registro', reg).order('data', { ascending:false }),
    aponts:sb.from('apontamento_itens').select('*').eq('registro', reg).order('data', { ascending:false }).limit(12),
    pess:sb.from('dados_pessoais').select('*').eq('registro', reg).maybeSingle() };
  if (can()) q.ocorr = sb.from('ocorrencias').select('*').eq('registro', reg).order('data', { ascending:false }).order('criado_em', { ascending:false });
  const chaves = Object.keys(q), res = await Promise.all(chaves.map(k => q[k])), out = Object.fromEntries(chaves.map((k, i) => [k, res[i]]));
  const falhou = res.find(r => r?.error); if (falhou) throw falhou.error;
  f.ocorr = out.ocorr?.data || []; f.acessos = out.acessos.data || []; f.avals = out.avals.data || []; f.pess = out.pess.data || null;
  f.aponts = await juntarCabecalhos(out.aponts.data || []);
  /* os treinamentos vêm à parte: sem a migração, a ficha abre sem a seção */
  const [tr, co] = await Promise.all([sb.rpc('treinamentos_de', { p_reg:reg }), sb.from('treinamento_conclusoes').select('*').eq('registro', reg).order('concluido_em', { ascending:false })]);
  f.treinos = tr.error || !Array.isArray(tr.data) ? null : tr.data;
  f.concl = co.error ? [] : (co.data || []);
}
/* as ocorrências do Acompanhamento, com os acordos e os processos. O banco diz o que cada um lê; aqui só se evita a chamada de quem não tem nada a ver. */
async function ficDisciplina(f){
  const m = pesMembro(f.reg); if (!(can() || f.reg === pesEu() || m?.gestor_registro === pesEu())){ f.disc = null; return; }
  const r = await pesRpc('disciplina_da_pessoa', { p_registro:f.reg }); f.disc = r.ok && r.pontos && r.processos ? r : null;
}
/* Junta {apont:{grupo,responsavel}} aos itens pelo id. A junção é aqui
   porque a consulta aninhada depende da chave estrangeira declarada: sem
   ela, a consulta inteira falhava e a ficha vinha sem os resultados. */
async function juntarCabecalhos(itens){
  const ids = [...new Set(itens.map(x => x.apontamento_id).filter(Boolean))];
  if (!ids.length) return itens.map(x => ({ apont:null, ...x }));
  const { data, error } = await sb.from('apontamentos').select('id,grupo,responsavel').in('id', ids);
  if (error) throw error;
  const por = new Map((data || []).map(c => [c.id, c]));
  return itens.map(x => ({ ...x, apont:por.get(x.apontamento_id) || null }));
}

/* ============================================================
   A PÁGINA
   ============================================================ */
const FIC_PARTES = ['dados', 'pessoais', 'acessos', 'trabalho', 'treinamentos', 'avaliacoes', 'ocorrencias', 'progresso', 'historico'];
/* as chaves de antes, para quem mandou o link ou ainda chama por elas */
const FIC_ANTIGAS = { ocorr:'ocorrencias', avals:'avaliacoes', pess:'pessoais', treinos:'treinamentos', trabalhos:'trabalho' };
const ficHref = (parte = gestao.ficha.tab, reg = gestao.ficha.reg) => `#/pessoas/${reg}${parte ? '/' + parte : ''}`;
const ficAqui = f => gestao.ficha === f && new RegExp(`^#/pessoas/${f.reg}(/|$|\\?)`).test(location.hash);

async function pageFicha(reg, parte){
  pes.deFicha = true;
  const tab = FIC_PARTES.includes(parte) ? parte : FIC_ANTIGAS[parte] || '';
  if (gestao.ficha?.reg === reg && gestao.ficha.eu === pesEu() && gestao.ficha.pronta && Date.now() - gestao.ficha.em < 90e3){ gestao.ficha.tab = tab; gestao.ficha.editando = false; return renderFicha(); }
  const f = gestao.ficha = { reg, eu:pesEu(), tab, ocorr:[], acessos:[], avals:[], aponts:[], concl:[], treinos:null, pess:null, editando:false, em:Date.now() };
  const m = pesMembro(reg);
  $('#main').innerHTML = UI.cab({ voltar:['Pessoas', '#/pessoas'], titulo:m?.nome || 'Ficha' }) + UI.esqueleto(6);
  try {
    const [v] = await Promise.all([pesRpc('pessoa_ver', { p_registro:reg }), pesAgora(), (async () => { if (podeVerFicha()){ await gestaoCarregar(); await carregarFicha(); } })(), ficDisciplina(f)]);
    f.v = v;
  } catch(e){
    if (!ficAqui(f)) return;
    console.error('ficha', e);
    $('#main').innerHTML = UI.cab({ voltar:['Pessoas', '#/pessoas'], titulo:m?.nome || 'Ficha' }) + UI.nota('erro', `<b>Não foi possível carregar a ficha.</b><p>${esc(e.message || 'Confira a conexão e tente de novo.')}</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="pesDeNovo()">Tentar de novo</button></div>`);
    return;
  }
  if (!ficAqui(f)) return;
  f.pronta = true; renderFicha();
}
/* quem chama de outra tela: o endereço é a fonte, a página se desenha por ele */
function abrirFicha(reg, parte = ''){
  const h = ficHref(parte, reg);
  if (location.hash.split('?')[0] !== h){ location.hash = h; return; }
  gestao.ficha = null; return pageFicha(reg, parte);
}
/* depois de um ato: relê e desenha onde a pessoa estava */
async function ficReler(){
  const f = gestao.ficha; f.acs = f.reg_ev = null;
  const [v] = await Promise.all([pesRpc('pessoa_ver', { p_registro:f.reg }), podeVerFicha() ? carregarFicha() : null, ficDisciplina(f)]);
  if (!ficAqui(f)) return;
  f.v = v; f.em = Date.now(); renderFicha();
}
const ficPosso = () => gestao.ficha.v?.posso || {};
/* a aba Progresso: a própria pessoa, quem está acima dela na gestão e o Depto. de Pessoal. O banco confere de novo. */
const ficVeProgresso = m => ficNaLinha(m) || !!state.obrigacao?.acomp?.pessoal && !ficSaiu(m);
function ficNaLinha(m){ const eu = pesEu(), visto = new Set(); if (!eu || ficSaiu(m)) return false; for (let x = m; x && !visto.has(x.registro); x = pesMembro(x.gestor_registro)){ if (x.registro === eu) return true; visto.add(x.registro); } return false; }
async function ficProgresso(){
  const f = gestao.ficha, el = $('#ficha-body'); if (typeof prgAba !== 'function') el.innerHTML = UI.esqueleto(6);
  try { await carregarModulo('progresso'); } catch(e){ if (ficAqui(f)) el.innerHTML = UI.nota('erro', `<b>Não foi possível carregar o progresso.</b><p>Confira a conexão e recarregue a página.</p>`); return; }
  if (ficAqui(f) && f.tab === 'progresso') prgAba(f.reg);
}
const ficSaiu = m => ['Desligado', 'Egresso'].includes(m?.status);

function renderFicha(){
  const f = gestao.ficha, m = membroAtual();
  if (!m || (!pesNaEquipe(m) && !podeVerFicha() && f.v?.status === 'nao_encontrado')){
    $('#main').innerHTML = UI.cab({ voltar:['Pessoas', '#/pessoas'], titulo:'Ficha não encontrada' }) + UI.vazio({ titulo:'Nenhuma pessoa com este registro.', acaoHtml:'<a class="btn solid" href="#/pessoas">Ver diretório</a>' });
    return;
  }
  const v = f.v || {}, ve = podeVerFicha(), eu = m.registro === pesEu();
  const pjs = projetosDe(m).filter(p => p.status !== 'encerrado'), tbs = trabalhosDe(m).filter(TRB_ABERTO);
  const nAc = v.acessos ? v.acessos.length + (v.pelo_grupo?.length || 0) : f.acessos.filter(a => a.ativo).length;
  f.tab = FIC_ANTIGAS[f.tab] || f.tab;
  const abas = [['', 'Resumo'], ficVeProgresso(m) && ['progresso', 'Progresso'], ve && ['dados', 'Dados'], ve && ['pessoais', 'Dados pessoais'], (v.acessos || ve) && ['acessos', 'Acessos', nAc], ['trabalho', 'Trabalhos', pjs.length + tbs.length],
    f.treinos && ['treinamentos', 'Treinamentos', f.concl.length], ve && ['avaliacoes', 'Avaliações', f.avals.length], (can() || ficTemOcorr(f)) && ['ocorrencias', 'Ocorrências', f.ocorr.length + (f.disc ? f.disc.pontos.length : 0)], (ve || eu) && ['historico', 'Linha do tempo']].filter(Boolean);
  if (!abas.some(([k]) => k === f.tab)) f.tab = '';
  $('#main').innerHTML = UI.cab({ voltar:['Pessoas', '#/pessoas'], titulo:m.nome, acoes:[
      ve && `<button type="button" class="btn ghost" onclick="relatorioDoMembro(this)">${UI.ic('relatorio')}Relatório</button>`,
      can() && !f.editando && `<button type="button" class="btn ghost" onclick="ficEditar('dados')">${UI.ic('editar')}Editar dados</button>`,
      !can() && eu && `<a class="btn ghost" href="#/conta/dados">${UI.ic('editar')}Meus dados</a>`,
      `<button type="button" class="n-bic" aria-label="Mais ações" aria-haspopup="menu" onclick="ficMais(this)">${UI.ic('opcoes')}</button>`].filter(Boolean) })
    + ficCapa(m, v)
    + UI.secoes(abas.map(([k, t, n]) => [k, t, ficHref(k), n]), f.tab, 'Ficha')
    + `<div id="ficha-body" class="fic-corpo"></div>${ve ? datalistsHTML() : ''}`;
  ({ '':ficResumo, dados:renderTabDados, pessoais:renderTabPess, acessos:ficAcessos, trabalho:renderTabTrabalhos, treinamentos:renderTabTreinos, avaliacoes:renderTabAvals, ocorrencias:renderTabOcorr, progresso:ficProgresso, historico:ficHistorico }[f.tab])();
  const on = document.querySelector('.n-secoes[aria-label="Ficha"] [aria-current]'); if (on && on.parentElement.scrollWidth > on.parentElement.clientWidth) on.parentElement.scrollLeft = on.offsetLeft - 24;
}
/* quem é, em uma olhada: a única pintura da tela */
function ficCapa(m, v){
  const onde = pesOndeHtml(m), jor = (v.jornadas || []).find(j => ['aberta', 'marcada'].includes(j.estado));
  return `<section class="fic-capa noite tom-${m.status === 'Ativo' ? 'cortex' : ficSaiu(m) ? 'neuron' : 'ion'}" aria-label="Identificação">${UI.pintura('seda', { noite:true, semente:1 + m.registro * 7 % 23 / 4 })}
    <span class="fic-foto">${pesRetrato(m, 'gg')}${podeFotoDe(m.registro) ? `<button type="button" class="fic-camera" onclick="modalFoto(${m.registro})" aria-label="${m.foto_url ? 'Trocar foto' : 'Enviar foto'}">${UI.ic('camera')}</button>` : ''}</span>
    <div class="fic-quem"><p class="fic-cargo">${esc(m.cargo || 'Sem cargo')}</p><p>${esc(m.departamento || 'Sem departamento')}</p></div>
    <div class="fic-hoje">${onde}${m.status !== 'Ativo' || !onde ? pesEstado(m) : ''}${ehTrainee(m) ? '<span class="n-tag pes-trainee">Trainee</span>' : ''}
      ${jor ? `<a class="fic-jor" href="#/pessoas/entrada/${esc(jor.id)}">${esc(PES_JORNADA[jor.tipo][0])}, ${jor.feitos} de ${jor.total}</a>` : ''}</div></section>`;
}
function ficMais(bt){
  const m = membroAtual(), p = ficPosso(), v = gestao.ficha.v || {}, ir = h => () => { location.hash = h; };
  NRO.menu(bt, [{ texto:'Ver no organograma', icone:'organograma', fazer:() => { state.orgFoco = m.registro; location.hash = '#/pessoas/organograma'; } },
    m.email_nro && { texto:'Copiar e-mail', icone:'copiar', fazer:() => copiar(m.email_nro) },
    podeFotoDe(m.registro) && { texto:m.foto_url ? 'Trocar foto' : 'Enviar foto', icone:'camera', fazer:() => modalFoto(m.registro) },
    gestao.ficha.disc?.registra && { texto:'Registrar ocorrência', icone:'alerta', fazer:() => ficOcorrencia(() => acrRegistrar(m.registro)) },
    can() && { texto:'Anotar na ficha', icone:'registro', fazer:() => modalOcorrencia(m.registro) },
    p.convidar && !v.conta?.tem && { texto:'Convidar para o portal', icone:'email', fazer:() => pesConvidar(m.registro, ficReler) },
    p.conceder && pesNaEquipe(m) && { texto:'Conceder acesso', icone:'chave', fazer:() => ficConceder() },
    p.jornada && pesNaEquipe(m) && { texto:'Registrar entrada', icone:'pessoa-mais', fazer:ir(`#/pessoas/entrada/nova?tipo=entrada&para=${m.registro}`) },
    p.jornada && pesNaEquipe(m) && { texto:'Registrar saída', icone:'sair', perigo:true, fazer:ir(`#/pessoas/entrada/nova?tipo=saida&para=${m.registro}`) }].filter(Boolean), { rotulo:`Ações sobre ${m.nome}` });
}

/* ---------- resumo ---------- */
function ficResumo(){
  const f = gestao.ficha, m = membroAtual(), v = f.v || {}, ve = podeVerFicha(), eu = m.registro === pesEu();
  const gestor = pesMembro(m.gestor_registro), lid = pesLidera(m.registro), sub = v.pessoa?.substituto, desde = m.data_ingresso || v.pessoa?.na_equipe_desde;
  const pjs = projetosDe(m).filter(p => p.status !== 'encerrado'), tbs = trabalhosDe(m).filter(TRB_ABERTO), jor = (v.jornadas || []).filter(j => ['aberta', 'marcada'].includes(j.estado));
  const vivos = v.acessos ? v.acessos.filter(a => ['ativo', 'suspenso', 'preparando', 'retirando'].includes(a.situacao)) : null, vence = (vivos || []).filter(a => a.vence_em && new Date(a.vence_em) < Date.now() + 14 * 864e5).length;
  const obrig = (f.treinos || []).filter(t => t.obrigatorio), emDia = obrig.filter(t => t.situacao === 'concluido').length;
  const met = [vivos && [vivos.length + (v.pelo_grupo?.length || 0), 'Acessos', { href:ficHref('acessos'), sub:vence ? `${vence} ${vence === 1 ? 'vence' : 'vencem'} em até duas semanas` : v.pelo_grupo?.length ? `${v.pelo_grupo.length} pelos grupos` : 'nenhum vencimento próximo' }],
    f.treinos && [obrig.length ? emDia : 0, 'Treinamentos em dia', { href:ficHref('treinamentos'), un:obrig.length ? `de ${obrig.length}` : '', sub:obrig.length ? emDia === obrig.length ? 'todos em dia' : `${obrig.length - emDia} por fazer` : 'nenhum obrigatório' }],
    [pjs.length + tbs.length, 'Projetos e trabalhos', { href:ficHref('trabalho'), sub:tbs.length ? `${tbs.length} ${tbs.length === 1 ? 'trabalho aberto' : 'trabalhos abertos'}` : 'nenhum trabalho aberto' }],
    ve && [f.avals.length, 'Avaliações', { href:ficHref('avaliacoes'), sub:f.avals[0] ? `última no ciclo ${f.avals[0].ciclo}` : '' }]].filter(Boolean);
  const ativosDeQuemSaiu = ficSaiu(m) ? vivos ? vivos.length : f.acessos.filter(a => a.ativo).length : 0;
  $('#ficha-body').innerHTML = `${ativosDeQuemSaiu ? UI.nota('erro', `<b>Fora da equipe com ${ativosDeQuemSaiu} ${ativosDeQuemSaiu === 1 ? 'acesso ativo' : 'acessos ativos'}.</b><div class="n-acoes"><a class="btn solid" href="${ficHref('acessos')}">Ver acessos</a></div>`) : ''}
    ${met.length > 1 ? UI.metricas(met) : ''}
    <div class="n-objeto"><div class="fic-coluna">
      ${jor.length ? UI.secao({ titulo:'Em andamento', corpoHtml:UI.lista(jor.map(j => { const [nome, ic, tom] = PES_JORNADA[j.tipo]; return UI.item({ href:`#/pessoas/entrada/${j.id}`, iconeHtml:UI.quadro(ic, { tom }), titulo:nome, quebra:true,
          detalhe:j.proximo ? `Passo atual: ${j.proximo.nome}${j.proximo.pessoas?.length ? `, com ${j.proximo.pessoas.map(p => primeiroNome(p.nome)).join(' e ')}` : ', sem responsável'}` : 'Todos os passos concluídos', fimHtml:`<span class="pes-fraco">${j.feitos} de ${j.total} passos</span>` }); })) }) : ''}
      ${UI.secao({ titulo:'Projetos e trabalhos', acaoHtml:pjs.length + tbs.length ? `<a href="${ficHref('trabalho')}">Ver habilidades</a>` : '', corpoHtml:UI.lista(ficTrabalhos(m, pjs, tbs), UI.vazio({ titulo:'Nenhum projeto ou trabalho em andamento.' })) })}
      ${lid.length ? UI.secao({ titulo:`Equipe, ${lid.length} ${lid.length === 1 ? 'pessoa' : 'pessoas'}`, corpoHtml:UI.lista(lid.map(x => pesItem(x, { fimHtml:pesOndeHtml(x) }))) }) : ''}
      <div id="fic-bens"></div>
    </div><aside class="n-lateral">
      ${UI.secao({ titulo:'Contato', corpoHtml:'<div class="fic-contato">' + UI.pares([['E-mail da NRO', m.email_nro ? `<a class="pes-ln" href="mailto:${esc(m.email_nro)}">${esc(m.email_nro)}</a>` : '<span class="pes-fraco">Sem e-mail</span>'],
        (ve || eu) && m.telefone && ['Telefone', `<a class="pes-ln" href="tel:${esc(String(m.telefone).replace(/[^\d+]/g, ''))}">${esc(m.telefone)}</a>`], (ve || eu) && m.email_pessoal && ['E-mail pessoal', `<a class="pes-ln" href="mailto:${esc(m.email_pessoal)}">${esc(m.email_pessoal)}</a>`]]) + '</div>' })}
      ${UI.secao({ titulo:'Vínculo', corpoHtml:UI.pares([['Gestor', gestor ? `<a class="pes-liga" href="${pesHref(gestor)}">${pesPessoa(gestor, false, 'p')}</a>` : '<span class="pes-fraco">Nenhum</span>'],
        sub && ['Substituto', `<a class="pes-liga" href="${pesHref(sub)}">${pesPessoa(sub, false, 'p')}</a>`],
        ['Grupos', pesEtiquetas(m)], desde && ['Desde', esc(fmtD(desde))], ['Registro', `<span class="n-cod">${pad3(m.registro)}</span>`]]) })}
    </aside></div>`;
  if (can()) ficBens(f);
}
const ficTrabalhos = (m, pjs, tbs) => [...tbs.map(t => UI.item({ classe:'ficha-trb', href:`#/projetos/${t.codigo}`, iconeHtml:UI.quadro('tarefa', { tom:'cortex' }), titulo:t.referencia, detalhe:`${t.codigo}, ${(t.responsaveis || []).includes(m.registro) ? 'responsável' : 'na equipe'}`, fimHtml:typeof trbPill === 'function' ? trbPill(t.status) : '' })),
  ...pjs.map(p => UI.item({ href:`#/projetos/${p.codigo}`, iconeHtml:logoProjeto(p.logo_semente, 40, p.nome), titulo:p.nome, detalhe:`${p.codigo}, ${p.supervisor === m.registro ? 'supervisão' : 'na equipe'}`, fimHtml:p.status && p.status !== 'ativo' ? UI.estado('espera', maiuscula(p.status), { fraco:true }) : '' }))];
/* o que está sob a guarda da pessoa: a mesma conta que a saída usa */
async function ficBens(f){
  const r = await pesRpc('patrimonio_responsaveis_membro', { p_registro:f.reg }), el = $('#fic-bens'); if (!r.ok || !el || !ficAqui(f)) return;
  const l = r.itens || [], p = r.pessoais || []; if (!l.length && !p.length) return;
  el.innerHTML = UI.secao({ titulo:'Bens sob responsabilidade', corpoHtml:UI.lista([...l, ...p.map(i => ({ ...i, pessoal:true }))].slice(0, 8).map(i => UI.item({ iconeHtml:UI.quadro('patrimonio', { tom:'dendrito' }), titulo:i.descricao, detalhe:[i.codigo || 'Sem etiqueta', i.pessoal ? 'bem pessoal' : i.tipo === 'comodato' ? 'comodato' : 'bem da equipe', i.local].filter(Boolean).join(', ') }))) + (l.length + p.length > 8 ? `<p class="n-ajuda">Mais ${l.length + p.length - 8} em Patrimônio.</p>` : '') });
}

/* ============================================================
   DADOS
   ============================================================ */
const CAMPOS_MEMBRO = [
  {k:'nome', l:'Nome completo', t:'text'},
  {k:'status', l:'Situação', t:'select', opts:STATUS_LIST},
  {k:'departamento', l:'Departamento', t:'datalist', list:'dl-deptos'},
  {k:'cargo', l:'Cargo atual', t:'datalist', list:'dl-cargos'},
  {k:'gestor_registro', l:'Gestor imediato', t:'gestor'},
  {k:'grupos', l:'Grupos', t:'grupos', full:true},
  {k:'email_nro', l:'E-mail NRO', t:'text'},
  {k:'email_pessoal', l:'E-mail pessoal', t:'text'},
  {k:'telefone', l:'Telefone', t:'text'},
  {k:'foto_url', l:'Link da foto', t:'text', full:true},
  {k:'data_ingresso', l:'Data de ingresso', t:'date'},
  {k:'forma_ingresso', l:'Forma de ingresso', t:'datalist', list:'dl-formas'},
  {k:'data_desligamento', l:'Data de desligamento', t:'date'},
  {k:'projeto_fomento', l:'Projeto no sistema de fomento', t:'text'},
  {k:'classificacao', l:'Classificação', t:'text'},
  {k:'bolsa', l:'Bolsa', t:'text'},
  {k:'data_encerramento', l:'Data de encerramento da bolsa', t:'date'}
];
/* os mesmos campos, na ordem em que se lê e se preenche */
const FIC_BLOCOS = [['Vínculo', ['nome', 'status', 'departamento', 'cargo', 'gestor_registro', 'data_ingresso', 'forma_ingresso', 'data_desligamento']], ['Grupos', ['grupos']],
  ['Contato', ['email_nro', 'email_pessoal', 'telefone', 'foto_url']], ['Bolsa e fomento', ['bolsa', 'data_encerramento', 'projeto_fomento', 'classificacao']]];
const ficCampo = k => CAMPOS_MEMBRO.find(c => c.k === k);
/* tudo o que o recadastro (Meus dados) grava, em grupos. O endereço aparece
   numa linha, montado das partes; na edição, vão as partes. */
const CAMPOS_PESS = [
  {g:'Identificação'},
  {k:'nome_civil', l:'Nome civil', full:true}, {k:'cpf', l:'CPF'}, {k:'data_nascimento', l:'Data de nascimento', t:'date'},
  {k:'rg', l:'Carteira de identidade'}, {k:'rg_orgao', l:'Órgão expedidor'}, {k:'nacionalidade', l:'Nacionalidade'},
  {k:'estado_civil', l:'Estado civil'}, {k:'genero', l:'Gênero'}, {k:'autodeclaracao_racial', l:'Autodeclaração racial'},
  {g:'Contato e endereço'},
  {k:'telefone', l:'Telefone'}, {k:'cidade_origem', l:'Cidade de origem'},
  {k:'endereco', l:'Endereço', full:true, so:'ver'},
  {k:'end_logradouro', l:'Rua, avenida ou praça', full:true, so:'editar'}, {k:'end_numero', l:'Número', so:'editar'},
  {k:'end_complemento', l:'Complemento', so:'editar'}, {k:'end_bairro', l:'Bairro', so:'editar'}, {k:'end_cep', l:'CEP', so:'editar'},
  {k:'end_cidade', l:'Cidade', so:'editar'}, {k:'end_uf', l:'UF', so:'editar'},
  {g:'Vínculo acadêmico'},
  {k:'instituicao', l:'Instituição de ensino'}, {k:'curso', l:'Curso'}, {k:'matricula', l:'Matrícula'},
  {k:'periodo_ingresso', l:'Período de ingresso'}, {k:'tempo_deslocamento', l:'Tempo de deslocamento'},
  {k:'situacao_fump', l:'Situação junto à FUMP'},
  {g:'Perfil'},
  {k:'background', l:'Background', t:'textarea', full:true},
  {k:'lattes', l:'Currículo Lattes', full:true}, {k:'instagram', l:'Instagram'}, {k:'github', l:'GitHub'},
  {k:'acessibilidade', l:'Necessidades de acessibilidade', full:true},
  {k:'autorizacao_imagem', l:'Autorização de uso de imagem', t:'bool'}
];
const camposPess = modo => CAMPOS_PESS.filter(c => c.k && c.so !== (modo === 'ver' ? 'editar' : 'ver'));
/* o endereço de uma linha: das partes, quando existem (o recadastro), senão o que veio da planilha */
function enderecoPess(p){
  if (!p?.end_logradouro) return p?.endereco || null;
  const cep = String(p.end_cep || '').replace(/\D/g, '');
  return [`${p.end_logradouro}, ${p.end_numero || 's/n'}${p.end_complemento ? ' ' + p.end_complemento : ''}`, p.end_bairro,
    [p.end_cidade, p.end_uf].filter(Boolean).join('/'), cep.length === 8 ? `CEP ${cep.slice(0, 5)}-${cep.slice(5)}` : ''].filter(Boolean).join(', ');
}

function opcoesDe(campo){ return [...new Set(state.membros.map(m => m[campo]).filter(Boolean))].sort(); }
function datalistsHTML(){
  const dl = (id, vals) => `<datalist id="${id}">${vals.map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
  return dl('dl-deptos', opcoesDe('departamento')) + dl('dl-cargos', opcoesDe('cargo')) + dl('dl-formas', opcoesDe('forma_ingresso'));
}
const ficVazio = '<span class="pes-fraco">Sem registro</span>';
/* um campo de edição: o rótulo ligado, o erro no lugar, a chave em f-<campo> */
function campoInput(c, val, regAtual){
  const id = 'f-' + c.k, op = { id, rotulo:c.l, valor:val ?? '' };
  if (c.t === 'select') return UI.campo({ ...op, opcoes:c.opts });
  if (c.t === 'date') return UI.campo({ ...op, tipo:'date' });
  if (c.t === 'textarea') return UI.campo({ ...op, linhas:3 });
  if (c.t === 'bool') return UI.campo({ ...op, valor:val == null ? '' : val ? 'sim' : 'nao', opcoes:[['', 'Sem resposta'], ['sim', 'Sim'], ['nao', 'Não']] });
  if (c.t === 'gestor') return UI.campo({ ...op, opcoes:[['', 'Sem gestor'], ...pesEquipe().filter(m => (m.status === 'Ativo' || m.registro === val) && m.registro !== regAtual).map(m => [m.registro, m.nome])] });
  if (c.t === 'grupos') return `<div class="fld"><label for="pe-in">${c.l}</label>${pillsGrupos(val)}</div>`;
  return UI.campo({ ...op, extra:c.list ? { list:c.list } : null });
}
function lerCampos(defs){
  const o = {};
  defs.forEach(c => {
    const el = document.getElementById('f-' + c.k); if (!el) return;
    const v = el.value;
    o[c.k] = c.t === 'grupos' ? v.split(',').map(x => x.trim()).filter(Boolean) : c.t === 'bool' ? v === '' ? null : v === 'sim' : c.t === 'gestor' ? v === '' ? null : parseInt(v, 10) : String(v).trim() || null;
  });
  return o;
}

/* ---------- os grupos, em etiquetas que se põem e tiram ----------
   O campo escondido é a fonte, no formato da coluna: quem escrevia
   "Órtese, ortese" ficava com dois grupos. Embaixo, o que a mudança dá e
   tira, antes de salvar. */
function gruposConhecidos(){
  const doCatalogo = (state.grupos || []).map(g => g.nome), soltos = [...new Set((state.membros || []).flatMap(m => m.grupos || []))].filter(n => !doCatalogo.includes(n)).sort((a, b) => a.localeCompare(b, 'pt'));
  return [...doCatalogo, ...soltos].filter(Boolean);
}
const chaveGrupo = g => norm(String(g).trim());
const grpValores = () => (document.getElementById('f-grupos')?.value || '').split(',').map(x => x.trim()).filter(Boolean);
function pillsGrupos(val){
  const atuais = (val || []).filter(Boolean);
  return `<input type="hidden" id="f-grupos" value="${esc(atuais.join(', '))}" data-antes="${esc(atuais.join(', '))}">
    <div class="pills-ed" onclick="if(event.target===this)document.getElementById('pe-in').focus()"><span id="pe-lista">${pillsGruposLista(atuais)}</span>
      <input id="pe-in" list="dl-grupos-ed" autocomplete="off" aria-describedby="pe-aj" placeholder="${atuais.length ? 'Adicionar grupo' : 'Nome do grupo'}" onkeydown="grpTecla(event)" onblur="grpAdicionar()"></div>
    <datalist id="dl-grupos-ed">${gruposConhecidos().map(g => `<option value="${esc(g)}"></option>`).join('')}</datalist>
    <p class="sr" id="pe-aj">Enter ou vírgula adiciona.</p><div id="grp-efeito" aria-live="polite"></div>`;
}
const pillsGruposLista = gs => gs.map((g, i) => `<span class="pill-ed">${esc(g)}<button type="button" onclick="grpRemover(${i})" aria-label="Remover grupo ${esc(g)}">${UI.ic('fechar')}</button></span>`).join('');
async function grpGravar(arr){
  const el = document.getElementById('f-grupos'); if (!el) return;
  el.value = arr.join(', ');
  const lista = document.getElementById('pe-lista'); if (lista) lista.innerHTML = pillsGruposLista(arr);
  const inp = document.getElementById('pe-in'); if (inp) inp.placeholder = arr.length ? 'Adicionar grupo' : 'Nome do grupo';
  const antes = el.dataset.antes.split(',').map(x => x.trim()).filter(Boolean), perfis = await pesPerfis(), ef = document.getElementById('grp-efeito');
  if (ef && el.value === arr.join(', ')) ef.innerHTML = antes.join() === arr.join() ? '' : pesEfeitoHtml(pesEfeito(antes, arr, perfis), 'Sem efeito em acessos, papel e quadros.');
}
function grpRemover(i){ const arr = grpValores(); arr.splice(i, 1); grpGravar(arr); document.getElementById('pe-in')?.focus(); }
/* o nome que já existe entra com a grafia do catálogo: o mesmo grupo não nasce duas vezes por acento */
const grpCanonico = nome => gruposConhecidos().find(g => chaveGrupo(g) === chaveGrupo(nome)) || String(nome).trim();
function grpAdicionar(){
  const inp = document.getElementById('pe-in'); if (!inp) return;
  const bruto = inp.value; inp.value = ''; if (!bruto.trim()) return;
  const arr = grpValores();
  bruto.split(',').map(x => x.trim()).filter(Boolean).forEach(nome => { const g = grpCanonico(nome); if (!arr.some(x => chaveGrupo(x) === chaveGrupo(g))) arr.push(g); });
  grpGravar(arr);
}
function grpTecla(ev){
  if (ev.key === 'Enter' || ev.key === ','){ ev.preventDefault(); grpAdicionar(); return; }
  if (ev.key === 'Backspace' && !ev.target.value){ const arr = grpValores(); if (arr.length){ ev.preventDefault(); arr.pop(); grpGravar(arr); } }
}

/* ---------- ver e editar ---------- */
function ficEditar(parte){
  if (!can()) return;
  const f = gestao.ficha; f.tab = parte; f.editando = true;
  history.replaceState(null, '', location.pathname + location.search + ficHref(parte));
  renderFicha(); document.querySelector('#ficha-body input:not([type=hidden])')?.focus({ preventScroll:true });
}
function ficCancelar(){ gestao.ficha.editando = false; renderFicha(); }
const ficBarra = salvar => `<div class="n-decisao"><button type="button" class="btn ghost dir" onclick="ficCancelar()">Cancelar</button><button type="button" class="btn solid" onclick="${salvar}">Salvar</button></div>`;
function renderTabDados(){
  const m = membroAtual(), el = $('#ficha-body');
  if (gestao.ficha.editando && can()){
    el.innerHTML = `<div class="n-coluna">${FIC_BLOCOS.map(([t, ks]) => UI.secao({ titulo:t, info:t === 'Vínculo' ? 'Alterações de situação, cargo, departamento, gestor ou grupos também registram uma ocorrência.' : '', corpoHtml:`<div class="pes-campos">${ks.map(ficCampo).map(c => `<div class="${c.full ? 'todo' : ''}">${campoInput(c, m[c.k], m.registro)}</div>`).join('')}</div>${t === 'Vínculo' && pesNaEquipe(m)
      ? `<p class="n-ajuda"><a class="pes-ln" href="#/pessoas/entrada/nova?tipo=saida&para=${m.registro}">Registrar saída</a></p>` : ''}` })).join('')}
      ${ficBarra('salvarMembro(this)')}</div>`;
    return;
  }
  const valor = c => { const v = m[c.k]; return c.t === 'grupos' ? pesEtiquetas(m) : c.k === 'status' ? pesEstado(m) : c.t === 'date' ? v ? esc(fmtD(v)) : ficVazio : c.t === 'gestor' ? v ? `<a class="pes-liga" href="${pesHref(v)}">${pesPessoa(pesMembro(v) || { nome:nomeDe(v) }, false, 'p')}</a>` : ficVazio : v ? esc(v) : ficVazio; };
  el.innerHTML = `<div class="fic-blocos">${FIC_BLOCOS.map(([t, ks]) => UI.secao({ titulo:t, corpoHtml:UI.pares(ks.filter(k => !['nome', 'foto_url'].includes(k) && !(k === 'data_desligamento' && !m[k])).map(ficCampo).map(c => [c.l, valor(c)])) })).join('')}</div>
    ${m.atualizado_em ? `<p class="n-ajuda">Cadastro atualizado em ${esc(fmtDT(m.atualizado_em))}.</p>` : ''}`;
}

async function salvarMembro(bt){
  grpAdicionar();
  const m = membroAtual(), novo = lerCampos(CAMPOS_MEMBRO);
  if (!novo.nome) return UI.erroNoCampo('f-nome', 'Informe o nome.');
  if (ficSaiu({ status:novo.status }) && !novo.data_desligamento) novo.data_desligamento = hojeISO();
  if (!ficSaiu(m) && ficSaiu({ status:novo.status }) && gestao.patrimonioVisto !== m.registro){
    try {
      const { data, error } = await sb.rpc('patrimonio_responsaveis_membro', { p_registro:m.registro });
      if (error) throw error;
      if (data?.status === 'ok' && (data.itens?.length || data.pessoais?.length)) return modalTransferenciaPatrimonio(m, data.itens || [], data.pessoais || []);
    } catch(e){ return falha(e, 'Não foi possível conferir os bens desta pessoa'); }
  }
  gestao.patrimonioVisto = null;
  await NRO.ocupado(bt, async () => {
    try {
      const { error } = await sb.from('membros').update(novo).eq('registro', m.registro); if (error) throw error;
      const ocs = [], oc = (tipo, descricao) => ocs.push({ registro:m.registro, tipo, descricao, responsavel:quemSouEu(), data:hojeISO() }), de = (a, b) => `De "${a || 'nada'}" para "${b || 'nada'}".`;
      if (novo.status !== m.status) oc(ficSaiu({ status:novo.status }) ? 'Desligamento' : 'Mudança de status', de(m.status, novo.status));
      if (novo.cargo !== m.cargo) oc('Mudança de cargo', de(m.cargo, novo.cargo));
      if (novo.departamento !== m.departamento) oc('Mudança de departamento', de(m.departamento, novo.departamento));
      if ((novo.gestor_registro || null) !== (m.gestor_registro || null)) oc('Mudança de gestão', de(m.gestor_registro && nomeDe(m.gestor_registro), novo.gestor_registro && nomeDe(novo.gestor_registro)));
      const antes = m.grupos || [], depois = novo.grupos || [], add = depois.filter(g => !antes.includes(g)), rem = antes.filter(g => !depois.includes(g));
      if (add.length) oc('Adição a grupo', add.join(', '));
      if (rem.length) oc('Remoção de grupo', rem.join(', '));
      if (ocs.length){ const r = await sb.from('ocorrencias').insert(ocs); if (r.error) throw r.error; }
      Object.assign(m, novo); gestao.ficha.editando = false;
      if (add.length || rem.length) desenharMenu();
      await ficReler(); toast('Dados salvos.');
    } catch(e){ falha(e, 'Não foi possível salvar'); }
  });
}

/* O desligamento começa pelo repasse dos itens da equipe e em comodato. Os
   bens pessoais só aparecem, para conferir: continuam da pessoa. A função
   agrupa os avisos: um e-mail por novo responsável, com todos os itens. */
function modalTransferenciaPatrimonio(m, itens, pessoais){
  const opcoes = [['', 'Escolha o responsável'], ['externo', 'Pessoa de fora'], ...pesEquipe().filter(x => x.status === 'Ativo' && x.registro !== m.registro).map(x => [x.registro, x.nome])].map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('');
  pesForma({ titulo:`Bens sob responsabilidade de ${primeiroNome(m.nome)}`, tamanho:'larga', info:itens.length ? 'Os acessórios seguem o item principal. Cada novo responsável recebe um e-mail com todos os itens.' : '', guia:itens.length ? '' : 'Nenhum bem da equipe para transferir.', botao:itens.length ? 'Transferir e concluir saída' : 'Concluir saída', classe:'confirma',
    corpoHtml:`${itens.length > 1 ? `<div class="fld"><label for="pat-dl-todos">Responsável por todos os itens</label><select id="pat-dl-todos" onchange="aplicarTransferenciaTodos(this)">${opcoes}</select></div>` : ''}
      ${itens.length ? `<div class="pat-desligamento">${itens.map(i => `<div class="pat-dl-row" data-item="${esc(i.id)}"><div><b>${esc(i.codigo || 'Sem etiqueta')} ${esc(i.descricao)}</b><small>${esc([i.tipo === 'comodato' ? 'Comodato' : 'Bem da equipe', i.local || 'Sem local', i.acessorios ? `${i.acessorios} ${i.acessorios == 1 ? 'acessório' : 'acessórios'}` : ''].filter(Boolean).join(', '))}</small></div>
        <select aria-label="Novo responsável por ${esc(i.descricao)}" data-pat-reg onchange="preencherContatoTransferencia(this)">${opcoes}</select>
        <input data-pat-nome placeholder="Nome da pessoa de fora" aria-label="Nome da pessoa de fora" disabled><input data-pat-email type="email" placeholder="E-mail" aria-label="E-mail do novo responsável"><input data-pat-tel type="tel" placeholder="WhatsApp" aria-label="WhatsApp do novo responsável"></div>`).join('')}</div>` : ''}
      ${pessoais.length ? `<h4 class="pat-subtitulo">Bens pessoais (${pessoais.length})</h4><p class="n-ajuda">Continuam em nome da pessoa.</p><ul class="small">${pessoais.map(i => `<li>${esc((i.codigo ? i.codigo + ' ' : '') + i.descricao)}, ${esc(i.local || 'sem local')}</li>`).join('')}</ul>` : ''}`,
    enviar:(f, bt) => confirmarTransferenciaPatrimonio(m.registro, itens.length, bt) });
}
function aplicarTransferenciaTodos(sel){ document.querySelectorAll('.pat-dl-row [data-pat-reg]').forEach(s => { s.value = sel.value; preencherContatoTransferencia(s); }); }
function preencherContatoTransferencia(sel){
  const row = sel.closest('[data-item]'), nome = row.querySelector('[data-pat-nome]'), m = state.membros.find(x => String(x.registro) === sel.value);
  nome.disabled = sel.value !== 'externo'; nome.value = '';
  row.querySelector('[data-pat-email]').value = m?.email_nro || ''; row.querySelector('[data-pat-tel]').value = m?.telefone || '';
}
async function confirmarTransferenciaPatrimonio(registro, n, bt){
  if (n){
    const t = [...document.querySelectorAll('.pat-dl-row')].map(row => { const s = row.querySelector('[data-pat-reg]'), externo = s.value === 'externo', m = state.membros.find(x => String(x.registro) === s.value);
      return { item_id:row.dataset.item, responsavel_registro:m?.registro || null, responsavel_externo:externo ? row.querySelector('[data-pat-nome]').value.trim() : null, email:row.querySelector('[data-pat-email]').value.trim(), telefone:row.querySelector('[data-pat-tel]').value.trim() }; });
    if (t.some(x => !x.responsavel_registro && !x.responsavel_externo)){ toast('Escolha o responsável por cada item.', true); return false; }
    if (t.some(x => x.responsavel_externo && !x.email)){ toast('Informe o e-mail de cada pessoa de fora.', true); return false; }
    try {
      const { data, error } = await NRO.ocupado(bt, () => sb.rpc('patrimonio_desligamento_transferir', { p_registro:registro, p_transferencias:t }));
      if (error) throw error;
      if (data?.status !== 'ok') throw new Error({ responsavel_invalido:'Uma das pessoas escolhidas não pode receber itens. Escolha outra.', item_alterado:'Os itens foram alterados. Abra a lista de novo.' }[data?.status] || 'Não foi possível transferir os itens.');
    } catch(e){ falha(e, 'Transferência não concluída'); return false; }
  }
  gestao.patrimonioVisto = registro; await salvarMembro();
}

/* ---------- pessoa nova ---------- */
async function modalMembro(){
  if (!can()) return;
  try { await gestaoCarregar(); } catch(e){ return falha(e, 'Não foi possível abrir o cadastro'); }
  const prox = state.membros.length ? Math.max(...state.membros.map(x => x.registro)) + 1 : 1, inicial = { status:'Ativo', data_ingresso:hojeISO() };
  pesForma({ titulo:'Nova pessoa', tamanho:'larga', botao:'Cadastrar',
    corpoHtml:`<div class="pes-campos"><div>${UI.campo({ id:'f-registro', rotulo:'Número de registro', tipo:'number', valor:prox })}</div>${CAMPOS_MEMBRO.filter(c => !['foto_url', 'data_desligamento', 'data_encerramento', 'classificacao', 'projeto_fomento'].includes(c.k)).map(c => `<div class="${c.full ? 'todo' : ''}">${campoInput(c, inicial[c.k] ?? null, null)}</div>`).join('')}</div>
      <label class="check pes-check"><input type="checkbox" id="f-chegada" checked><span><b>Registrar entrada</b><small>Conta, acessos, crachá e apresentação, com responsável e prazo.</small></span></label>${datalistsHTML()}`,
    enviar:(f, bt) => criarMembro(bt, f.querySelector('#f-chegada').checked) });
}
async function criarMembro(bt, chegada){
  grpAdicionar();
  const novo = lerCampos(CAMPOS_MEMBRO); novo.registro = parseInt(document.getElementById('f-registro').value, 10);
  if (!novo.registro){ UI.erroNoCampo('f-registro', 'Informe o número.'); return false; }
  if (state.membros.some(x => x.registro === novo.registro)){ UI.erroNoCampo('f-registro', 'Número já usado por outra pessoa.'); return false; }
  if (!novo.nome){ UI.erroNoCampo('f-nome', 'Informe o nome.'); return false; }
  try {
    await NRO.ocupado(bt, async () => {
      const { error } = await sb.from('membros').insert(novo); if (error) throw error;
      await sb.from('ocorrencias').insert({ registro:novo.registro, tipo:'Ingresso', descricao:`Ingresso via ${novo.forma_ingresso || 'cadastro manual'}.`, responsavel:quemSouEu(), data:novo.data_ingresso || hojeISO() });
      state.membros.push(novo); state.membros.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
    });
  } catch(e){ falha(e, 'Não foi possível salvar o cadastro'); return false; }
  if (chegada){
    const r = await pesRpc('jornada_abrir', { p:{ tipo:'entrada', registro:novo.registro, data:novo.data_ingresso || hojeISO() } });
    if (r.id){ toast('Pessoa cadastrada e entrada registrada.'); location.hash = '#/pessoas/entrada/' + r.id; return; }
    if (r.status !== 'falta') toast(`Pessoa cadastrada. Entrada não registrada: ${pesMotivo(r)}`, true);
  } else toast('Pessoa cadastrada.');
  abrirFicha(novo.registro);
}

/* ============================================================
   DADOS PESSOAIS
   ============================================================ */
function renderTabPess(){
  const p = gestao.ficha.pess, el = $('#ficha-body');
  if (gestao.ficha.editando && can()){
    el.innerHTML = `<div class="n-coluna">${UI.secao({ titulo:'Dados pessoais', corpoHtml:`<div class="pes-campos">${CAMPOS_PESS.filter(c => !c.k || c.so !== 'ver').map(c => c.g ? `<h3 class="todo pess-grupo">${esc(c.g)}</h3>` : `<div class="${c.full ? 'todo' : ''}">${campoInput(c, p ? p[c.k] : null, null)}</div>`).join('')}</div>` })}${ficBarra('salvarPess(this)')}</div>`;
    return;
  }
  const blocos = []; CAMPOS_PESS.filter(c => !c.k || c.so !== 'editar').forEach(c => c.g ? blocos.push([c.g, []]) : blocos.at(-1)[1].push(c));
  const valor = c => { const v = c.k === 'endereco' ? enderecoPess(p) : p[c.k]; return c.t === 'date' ? v ? esc(fmtD(v)) : ficVazio : c.t === 'bool' ? v === true ? 'Sim' : v === false ? 'Não' : ficVazio : v ? esc(v) : ficVazio; };
  el.innerHTML = UI.nota('atencao', '<b>Dados protegidos pela LGPD.</b>')
    + UI.secao({ titulo:'Dados pessoais', info:'Não copie estes dados para relatórios nem mensagens.', acaoHtml:can() ? `<button type="button" class="btn ghost mini" onclick="ficEditar('pessoais')">${UI.ic('editar')}Editar</button>` : '',
      corpoHtml:p ? `<div class="fic-pess">${blocos.map(([g, cs]) => `<div><h3 class="pess-grupo">${esc(g)}</h3>${UI.pares(cs.map(c => [c.l, valor(c)]))}</div>`).join('')}</div>` : UI.vazio({ titulo:'Nenhum dado pessoal preenchido.' }) });
}
async function salvarPess(bt){
  await NRO.ocupado(bt, async () => {
    try {
      const o = lerCampos(camposPess('editar')); o.registro = gestao.ficha.reg;
      if (o.end_logradouro) o.endereco = enderecoPess(o);   // a linha única acompanha as partes, como no recadastro
      const { error } = await sb.from('dados_pessoais').upsert(o, { onConflict:'registro' }); if (error) throw error;
      gestao.ficha.editando = false; await ficReler(); toast('Dados pessoais salvos.');
    } catch(e){ falha(e, 'Não foi possível salvar'); }
  });
}

/* ============================================================
   ACESSOS
   O que a pessoa tem, por qual caminho veio e até quando. Todo ato passa
   pela função do domínio e pede o motivo: é o que fica no registro. O que
   vem do grupo sai com o grupo, e a tela diz isso em vez de oferecer um
   botão que não funciona.
   ============================================================ */
const FIC_SIT = { preparando:['andamento', 'Aguarda liberação'], ativo:['aprovado', 'Ativo'], suspenso:['espera', 'Suspenso'], retirando:['andamento', 'Aguarda revogação'], revogado:['cancelado', 'Revogado'], vencido:['vencido', 'Vencido'] };
const ficSit = a => { const [k, t] = FIC_SIT[a.situacao] || ['rascunho', a.situacao]; return UI.estado(k, t, { fraco:a.situacao === 'ativo' }); };
async function ficAcessos(){
  const f = gestao.ficha, el = $('#ficha-body');
  if (!f.acs){ el.innerHTML = UI.esqueleto(4); f.acs = await pesRpc('acessos_da_pessoa', { p_registro:f.reg }); if (!ficAqui(f) || f.tab !== 'acessos') return; }
  const r = f.acs, m = membroAtual();
  if (!r.ok) return r.status === 'falta' && podeVerFicha() ? ficAcessosAntigos(m) : void (el.innerHTML = pesSemLeitura(r, 'os acessos'));
  const vivos = r.acessos || [], tira = vivos.filter(a => a.posso?.revogar), po = ficPosso();
  el.innerHTML = `${ficSaiu(m) && vivos.length ? UI.nota('erro', `<b>Fora da equipe com ${vivos.length} ${vivos.length === 1 ? 'acesso ativo' : 'acessos ativos'}.</b>${tira.length ? `<div class="n-acoes"><button type="button" class="btn perigo" onclick="ficRetirarTodos()">Revogar ${tira.length === 1 ? 'acesso' : `${tira.length} acessos`}</button></div>` : ''}`) : ''}
    ${UI.tabela({ id:'fic-acessos', rotulo:'Acessos', linhas:vivos, chave:a => a.id, conta:['acesso', 'acessos'], ordem:['nome', 1], lembrar:false,
      colunas:[{ chave:'nome', nome:'Sistema', valor:a => a.item.nome, html:a => `<span class="pes-onde-entra">${pesQuadro(a.item)}<span><b>${esc(a.item.nome)}</b>${a.nivel_nome ? `<small>${esc(a.nivel_nome)}</small>` : ''}</span></span>`, cel:'nome' },
        { chave:'origem', nome:'Origem', valor:a => a.origem_nome || '', html:a => `${esc(a.origem_nome || 'Direto')}${a.concedido_por ? `<small class="pes-sub">concedido por ${esc(primeiroNome(a.concedido_por.nome))}</small>` : ''}`, cel:'sub' },
        { chave:'desde', nome:'Desde', valor:a => a.desde || '', html:a => a.desde ? esc(UI.dataCurta(a.desde)) : '', cel:'nao' },
        { chave:'vence', nome:'Prazo', valor:a => a.vence_em || '9999', html:a => a.renovacao ? 'Renovação solicitada' : a.vence_em ? `<span class="${new Date(a.vence_em) < Date.now() + 14 * 864e5 ? 'pes-logo' : ''}">${esc(UI.dataCurta(a.vence_em))}</span>` : '<span class="pes-fraco">Sem prazo</span>', cel:'nao' },
        { chave:'situacao', nome:'Situação', valor:a => (FIC_SIT[a.situacao] || [])[1] || '', html:ficSit, cel:'fim' }],
      acoes:a => [a.posso?.renovar && { texto:'Renovar', icone:'recalcular', fazer:() => ficRenovar(a) }, a.posso?.retirar && { texto:'Confirmar revogação', icone:'visto', fazer:() => ficRetirado(a) },
        a.pedido && { texto:'Ver solicitação', icone:'pedidos', href:`#/pedidos/${a.pedido.protocolo || a.pedido}`, fazer:() => { location.hash = `#/pedidos/${a.pedido.protocolo || a.pedido}`; } }, a.posso?.revogar && { texto:'Revogar', icone:'revogar', perigo:true, fazer:() => ficRetirar(a) }],
      extraHtml:po.conceder && pesNaEquipe(m) ? `<button type="button" class="btn solid" onclick="ficConceder()">${UI.ic('chave')}Conceder acesso</button>` : m.registro === pesEu() ? '<a class="btn solid" href="#/acessos/sistemas">Solicitar acesso</a>' : '',
      vazio:{ titulo:'Nenhum acesso concedido.' } })}
    ${(r.pelo_grupo || []).length ? UI.secao({ titulo:'Acessos pelos grupos', info:'Estes acessos começam e terminam com a participação no grupo.', corpoHtml:`${UI.lista(r.pelo_grupo.map(x => { const g = x.grupo && grupoPorId(x.grupo.id); return UI.item({ iconeHtml:pesQuadro(x.item), titulo:x.item.nome, detalhe:x.nivel_nome || '', fimHtml:x.grupo ? g?.prefixo ? `<a class="n-tag pes-g" href="#/diretorio/grupos/${encodeURIComponent(g.prefixo)}">${esc(x.grupo.nome)}</a>` : `<span class="n-tag">${esc(x.grupo.nome)}</span>` : '' }); }))}` }) : ''}
    ${(f.v?.pedidos || []).length ? UI.secao({ titulo:'Solicitações recentes', corpoHtml:UI.lista(f.v.pedidos.slice(0, 6).map(q => UI.item({ href:`#/pedidos/${q.protocolo}`, iconeHtml:UI.quadro('pedidos', { tom:'nexo' }), titulo:q.titulo || q.item?.nome || q.protocolo, detalhe:[q.protocolo, q.criado_em && UI.quando(q.criado_em)].filter(Boolean).join(', '), fimHtml:q.estado_nome ? UI.estado(q.estado === 'concluido' ? 'aprovado' : ['recusado', 'cancelado'].includes(q.estado) ? q.estado : 'andamento', q.estado_nome, { fraco:true }) : '' }))) }) : ''}
    ${(r.encerrados || []).length ? pesDobra('Encerrados', r.encerrados.length, UI.lista(r.encerrados.map(a => UI.item({ iconeHtml:pesQuadro(a.item), titulo:a.item.nome, detalhe:[a.nivel_nome, a.motivo_fim].filter(Boolean).join('. '), quebra:true, fimHtml:ficSit(a) })))) : ''}`;
}
/* o banco ainda sem a 3.0: o que já estava concedido, só para ler */
function ficAcessosAntigos(m){
  const f = gestao.ficha, por = new Map((state.itensAcesso || []).map(i => [i.id, i])), l = f.acessos.filter(a => a.ativo);
  $('#ficha-body').innerHTML = UI.nota('atencao', '<b>Concessão e revogação indisponíveis até a atualização do banco.</b>')
    + UI.secao({ titulo:'Acessos concedidos', corpoHtml:UI.lista(l.map(a => UI.item({ iconeHtml:pesQuadro(por.get(a.item_id)), titulo:por.get(a.item_id)?.nome || 'Item fora do catálogo', detalhe:[a.concedido_em && `desde ${fmtD(a.concedido_em)}`, a.responsavel && `por ${a.responsavel}`].filter(Boolean).join(', ') })), UI.vazio({ titulo:'Nenhum acesso concedido.' })) });
}
const ficMotivo = (rotulo = 'Motivo', ajuda = '', valor = '') => UI.campo({ id:'fic-mot', rotulo, linhas:2, ajuda, valor });
/* lê o motivo e reclama no campo; devolve null quando falta */
function ficLerMotivo(f){ const t = f.querySelector('#fic-mot').value.trim(); if (t.length < 3){ UI.erroNoCampo('fic-mot', 'Informe o motivo.'); return null; } return t; }
const FIC_DIAS = [['30', '30 dias'], ['90', '90 dias'], ['180', '6 meses'], ['365', '1 ano']];
const ficPrazos = i => { const mx = i?.prazo_maximo_dias, l = FIC_DIAS.filter(([d]) => !mx || +d <= mx); if (mx && !l.some(([d]) => +d === mx)) l.push([String(mx), `${mx} dias, prazo máximo`]); return mx ? l : [['', 'Sem prazo'], ...l]; };

async function ficConceder(){
  const f = gestao.ficha, m = membroAtual(), r = await pesRpc('sistemas_lista');
  if (!r.ok) return toast(pesMotivo(r), true);
  const tem = new Set([...(f.v?.acessos || []), ...(f.v?.pelo_grupo || [])].map(a => a.item.id)), l = r.sistemas.filter(i => i.gere || souAdmin()), critico = i => i.sensibilidade === 'critico' && !souAdmin();
  if (!l.length) return toast('Nenhum sistema sob sua responsabilidade.', true);
  const achar = v => l.find(i => String(i.id) === String(v));
  const d = pesForma({ titulo:`Conceder acesso a ${primeiroNome(m.nome)}`, info:'O acesso vale na hora, sem solicitação. Os passos de liberação, quando existem, vão para a sua caixa.', botao:'Conceder acesso',
    corpoHtml:`${UI.campo({ id:'fic-it', rotulo:'Sistema', opcoes:[['', 'Escolha'], ...l.map(i => [i.id, `${i.nome}${tem.has(i.id) ? ' (já concedido)' : critico(i) ? ' (exige solicitação)' : ''}`])] })}<div id="fic-det"></div>${ficMotivo()}`,
    enviar:async (fm, bt) => {
      const i = achar(fm.querySelector('#fic-it').value); if (!i){ UI.erroNoCampo('fic-it', 'Escolha o sistema.'); return false; }
      const motivo = ficLerMotivo(fm); if (!motivo) return false;
      const x = await pesFazer(bt, 'acesso_conceder', { p:{ registro:m.registro, item_id:i.id, nivel:fm.querySelector('#fic-ni')?.value || null, dias:+fm.querySelector('#fic-di')?.value || null, motivo } },
        { certo:y => y.situacao === 'preparando' ? 'Acesso concedido. Falta liberar no sistema.' : 'Acesso concedido.', campos:{ item_id:'fic-it', nivel:'fic-ni', dias:'fic-di', motivo:'fic-mot', registro:'fic-it' } });
      if (!x.ok) return false; await ficReler();
    } });
  d.querySelector('#fic-it').onchange = ev => { const i = achar(ev.target.value), el = d.querySelector('#fic-det'); UI.erroNoCampo('fic-it', '', false);
    el.innerHTML = !i ? '' : critico(i) ? UI.nota('atencao', `<b>${esc(i.nome)} exige solicitação.</b><p>Sistema crítico, com confirmação de duas pessoas.</p>`) : `<div class="pes-campos">${i.niveis?.length ? `<div>${UI.campo({ id:'fic-ni', rotulo:'Nível', opcoes:i.niveis.map(n => [n.chave, n.nome]) })}</div>` : ''}<div>${UI.campo({ id:'fic-di', rotulo:'Prazo', valor:i.prazo_padrao_dias || '', opcoes:ficPrazos(i) })}</div></div>`; };
}
function ficRenovar(a){
  pesForma({ titulo:`Renovar ${a.item.nome}`, guia:a.vence_em ? `Prazo atual: ${UI.dataCurta(a.vence_em)}.` : '', botao:'Renovar', corpoHtml:UI.campo({ id:'fic-di', rotulo:'Novo prazo', valor:'90', opcoes:FIC_DIAS }) + ficMotivo(),
    enviar:async (f, bt) => { const motivo = ficLerMotivo(f); if (!motivo) return false; const r = await pesFazer(bt, 'acesso_renovar', { p:{ id:a.id, dias:+f.querySelector('#fic-di').value, motivo } }, { certo:'Prazo renovado.', campos:{ dias:'fic-di', motivo:'fic-mot' } }); if (!r.ok) return false; await ficReler(); } });
}
function ficRetirar(a){
  const m = membroAtual();
  pesForma({ titulo:`Revogar o acesso de ${primeiroNome(m.nome)} a ${a.item.nome}?`, guia:'A pessoa recebe o motivo.', botao:'Revogar', classe:'perigo', corpoHtml:ficMotivo('Motivo da revogação'),
    enviar:async (f, bt) => { const motivo = ficLerMotivo(f); if (!motivo) return false; const r = await pesFazer(bt, 'acesso_revogar', { p:{ id:a.id, motivo } }, { certo:x => x.situacao === 'retirando' ? 'Revogação registrada. Falta revogar no sistema.' : 'Acesso revogado.', campos:{ motivo:'fic-mot' } }); if (!r.ok) return false; await ficReler(); } });
}
function ficRetirado(a){
  pesForma({ titulo:`Confirmar revogação em ${a.item.nome}?`, guiaHtml:(a.tarefas || []).length ? `${a.tarefas.map(t => esc(t.texto)).join('. ')}.` : 'Confirme depois de revogar no próprio sistema.', botao:'Confirmar revogação', classe:'confirma', corpoHtml:UI.campo({ id:'fic-nota', rotulo:'Observação', opcional:true, linhas:2 }),
    enviar:async (f, bt) => { const r = await pesFazer(bt, 'acesso_retirar_feito', { p:{ id:a.id, nota:f.querySelector('#fic-nota').value.trim() || null } }, { certo:'Revogação confirmada.' }); if (!r.ok) return false; await ficReler(); } });
}
/* quem saiu: um a um, com o mesmo motivo, para cada retirada ter a sua linha no registro */
function ficRetirarTodos(){
  const m = membroAtual(), l = (gestao.ficha.acs?.acessos || []).filter(a => a.posso?.revogar);
  pesForma({ titulo:`Revogar ${l.length === 1 ? 'o acesso' : `os ${l.length} acessos`} de ${primeiroNome(m.nome)}?`, guia:l.map(a => a.item.nome).join(', ') + '.', botao:'Revogar todos', classe:'perigo', corpoHtml:ficMotivo('Motivo da revogação', '', 'Saída da equipe'),
    enviar:async (f, bt) => {
      const motivo = ficLerMotivo(f); if (!motivo) return false; const ruins = [];
      await NRO.ocupado(bt, async () => { for (const a of l){ const r = await pesRpc('acesso_revogar', { p:{ id:a.id, motivo } }); if (!r.ok) ruins.push(`${a.item.nome}: ${pesMotivo(r)}`); } });
      toast(ruins.length ? `${ruins.length} sem revogação. ${ruins[0]}` : 'Acessos revogados.', !!ruins.length); await ficReler();
    } });
}

/* ============================================================
   TRABALHOS E HABILIDADES
   As habilidades moram em mod-trabalhos, carregado aqui antes de desenhar.
   ============================================================ */
async function renderTabTrabalhos(){
  const f = gestao.ficha, m = membroAtual(), el = $('#ficha-body');
  if (typeof trbCarregar !== 'function') el.innerHTML = UI.esqueleto(4);
  try { await carregarModulo('trabalhos'); await trbCarregar(); }
  catch(e){ if (ficAqui(f)) el.innerHTML = UI.nota('erro', `<b>Não foi possível carregar os trabalhos.</b><p>${esc(e.message)}</p>`); return; }
  if (!ficAqui(f) || f.tab !== 'trabalho') return;
  const pjs = projetosDe(m), tbs = trabalhosDe(m), pode = m.registro === pesEu() || can();
  el.innerHTML = `<div class="n-objeto"><div class="fic-coluna">
      ${UI.secao({ titulo:'Trabalhos', acaoHtml:tbs.length ? `<span class="pes-fraco">${tbs.length}</span>` : '', corpoHtml:UI.lista(ficTrabalhos(m, [], tbs), UI.vazio({ titulo:'Nenhum trabalho.', acaoHtml:'<a class="btn ghost" href="#/projetos/alocacao">Ver alocação</a>' })) })}
      ${UI.secao({ titulo:'Projetos', acaoHtml:pjs.length ? `<span class="pes-fraco">${pjs.length}</span>` : '', corpoHtml:UI.lista(ficTrabalhos(m, pjs, []), UI.vazio({ titulo:'Nenhum projeto.' })) })}
    </div><aside class="n-lateral">${UI.secao({ titulo:'Habilidades', acaoHtml:pode ? `<button type="button" class="btn ghost mini" onclick="modalHabilidades(${m.registro}, renderTabTrabalhos)">${UI.ic('editar')}Editar</button>` : '', corpoHtml:trbHabilidadesHTML(m.registro) })}</aside></div>`;
}

/* ============================================================
   TREINAMENTOS
   O que é obrigatório para ela, onde está e os certificados. O PDF quem
   desenha é mod-treinamentos.
   ============================================================ */
const FIC_TREINO = { pendente:['rascunho', 'Não iniciado'], andamento:['andamento', 'Em andamento'], concluido:['aprovado', 'Concluído'], nova_revisao:['espera', 'Nova revisão'], vencido:['vencido', 'Vencido'] };
function renderTabTreinos(){
  const f = gestao.ficha, ts = (f.treinos || []).filter(t => t.obrigatorio != null || t.situacao !== 'pendente'), obrig = ts.filter(t => t.obrigatorio), emDia = obrig.filter(t => t.situacao === 'concluido').length;
  $('#ficha-body').innerHTML = `<p class="fic-resumo">${obrig.length ? `${emDia} de ${obrig.length} obrigatório${obrig.length === 1 ? '' : 's'} em dia` : 'Nenhum treinamento obrigatório'}</p>
    ${UI.tabela({ id:'fic-treinos', rotulo:'Treinamentos', linhas:ts, chave:t => t.codigo, conta:['treinamento', 'treinamentos'], lembrar:false,
      colunas:[{ chave:'titulo', nome:'Treinamento', valor:t => t.titulo, html:t => `<b>${esc(t.titulo)}</b><small class="pes-sub">${esc(t.codigo)}</small>`, cel:'nome' },
        { chave:'atrib', nome:'Exigência', valor:t => t.obrigatorio ? 'Obrigatório' : t.obrigatorio === false ? 'Opcional' : 'Livre', cel:'sub' },
        { chave:'feitos', nome:'Módulos', valor:t => t.situacao === 'concluido' ? t.n_modulos : t.feitos, html:t => `${t.situacao === 'concluido' ? t.n_modulos : t.feitos} de ${t.n_modulos}`, num:true, cel:'nao' },
        { chave:'quando', nome:'Concluído em', valor:t => t.concluido_em || '', html:t => t.concluido_em ? esc(fmtD(t.concluido_em)) : '', cel:'nao' },
        { chave:'sit', nome:'Situação', valor:t => (FIC_TREINO[t.situacao] || [])[1] || '', html:t => { const [k, n] = FIC_TREINO[t.situacao] || ['rascunho', t.situacao]; return UI.estado(k, n); }, cel:'fim' }],
      vazio:{ titulo:'Nenhum treinamento.' } })}
    ${UI.secao({ titulo:'Certificados', corpoHtml:UI.lista(f.concl.map(c => UI.item({ classe:'fic-cert', iconeHtml:UI.quadro('certificado', { tom:'plexo' }), titulo:c.titulo, detalhe:`${c.codigo}, revisão ${c.revisao}. ${fmtD(c.concluido_em)}${c.nota != null ? `, nota ${c.nota}%` : ''}`,
      fimHtml:`<span class="n-cod">${esc(c.certificado)}</span><button type="button" class="n-bic" aria-label="Baixar certificado de ${esc(c.titulo)}" onclick="fichaCertificado('${esc(c.certificado)}', this)">${UI.ic('baixar')}</button>` })), UI.vazio({ titulo:'Nenhum certificado.' })) })}`;
}
async function fichaCertificado(cod, bt){
  try { await carregarModulo('treinamentos'); } catch(e){ return falha(e, 'Não foi possível carregar os treinamentos'); }
  treBaixarCertificado(cod, bt);
}

/* ============================================================
   AVALIAÇÕES
   ============================================================ */
function cicloAtual(){ const d = new Date(); return d.getFullYear() + '/' + (d.getMonth() < 6 ? '1' : '2'); }
function renderTabAvals(){
  const f = gestao.ficha, nota = (n, l) => n == null ? '' : `<span class="fic-nota${n <= 2 ? ' baixa' : ''}">${UI.medida(n, 5, `${l} ${n} de 5`)}</span>`;
  const suf = v => v == null ? '<span class="pes-fraco">Sem nota</span>' : UI.estado(v === 'SUFICIENTE' ? 'aprovado' : 'recusado', v === 'SUFICIENTE' ? 'Suficiente' : 'Insuficiente', { fraco:true });
  const insuf = f.aponts.filter(a => a.assiduidade === 'INSUFICIENTE' || a.entregas === 'INSUFICIENTE').length;
  $('#ficha-body').innerHTML = UI.secao({ titulo:'Avaliações por ciclo', acaoHtml:can() ? `<button type="button" class="btn solid mini" onclick="modalAval(${f.reg})">Nova avaliação</button>` : '',
      corpoHtml:UI.lista(f.avals.map(a => UI.item({ quebra:true, iconeHtml:UI.quadro('revisao', { tom:'iris' }), titulo:`Ciclo ${a.ciclo}`, detalheHtml:`${esc(fmtD(a.data))}, por ${esc(a.responsavel || 'gestão')}${a.apontamentos ? `<span class="fic-fala">${esc(a.apontamentos)}</span>` : ''}`,
        fimHtml:`<span class="fic-notas">${nota(a.assiduidade, 'Assiduidade')}${nota(a.comprometimento, 'Comprometimento')}${a.encaminhar_pessoal ? UI.estado(a.tratado ? 'aprovado' : 'espera', a.tratado ? 'Tratado pelo Depto. de Pessoal' : 'Aguarda o Depto. de Pessoal', { fraco:true }) : ''}</span>` })), UI.vazio({ titulo:'Nenhuma avaliação.' })) })
    + UI.tabela({ id:'fic-aponts', rotulo:'Reporte semanal', linhas:f.aponts, chave:a => a.id, conta:['semana', 'semanas'], ordem:['data', -1], lembrar:false,
      extraHtml:f.aponts.length ? `<span class="${insuf ? 'pes-logo' : 'pes-fraco'}">${insuf ? `${insuf} de ${f.aponts.length} com resultado insuficiente` : `Todas as ${f.aponts.length} com resultado suficiente`}</span>` : '',
      colunas:[{ chave:'data', nome:'Semana', valor:a => a.data, html:a => esc(fmtD(a.data)), cel:'nome' }, { chave:'grupo', nome:'Grupo', valor:a => a.apont?.grupo || '', cel:'sub' }, { chave:'assid', nome:'Assiduidade', valor:a => a.assiduidade || '', html:a => suf(a.assiduidade) }, { chave:'entregas', nome:'Entregas', valor:a => a.entregas || '', html:a => suf(a.entregas) },
        { chave:'sinal', nome:'Sinalização', valor:a => a.sinalizado ? a.tratado ? 'Tratada' : 'Pendente' : '', html:a => a.sinalizado ? UI.estado(a.tratado ? 'aprovado' : 'recusado', a.tratado ? 'Tratada' : 'Pendente', { fraco:a.tratado }) : '', cel:'fim' }, { chave:'resp', nome:'Liderança', valor:a => a.apont?.responsavel || '', cel:'nao' }],
      vazio:{ titulo:'Nenhum reporte semanal.' } });
}
function modalAval(reg){
  const notas = [['', 'Sem nota'], ...[1, 2, 3, 4, 5].map(n => [n, String(n)])];
  pesForma({ titulo:'Nova avaliação', botao:'Registrar', corpoHtml:`<div class="pes-campos"><div class="todo">${UI.campo({ id:'av-ciclo', rotulo:'Ciclo', valor:cicloAtual() })}</div><div>${UI.campo({ id:'av-assid', rotulo:'Assiduidade, de 1 a 5', opcoes:notas })}</div><div>${UI.campo({ id:'av-comp', rotulo:'Comprometimento, de 1 a 5', opcoes:notas })}</div></div>
      ${UI.campo({ id:'av-apont', rotulo:'Observações', linhas:3, opcional:true })}<label class="check pes-check"><input type="checkbox" id="av-enc"><span><b>Encaminhar ao Depto. de Pessoal</b></span></label>`,
    enviar:async (f, bt) => {
      const n = id => { const x = f.querySelector(id).value; return x === '' ? null : parseInt(x, 10); };
      try {
        const { error } = await NRO.ocupado(bt, () => sb.from('avaliacoes').insert({ registro:reg, ciclo:f.querySelector('#av-ciclo').value.trim() || cicloAtual(), assiduidade:n('#av-assid'), comprometimento:n('#av-comp'), apontamentos:f.querySelector('#av-apont').value.trim() || null, encaminhar_pessoal:f.querySelector('#av-enc').checked, responsavel:quemSouEu() }));
        if (error) throw error;
      } catch(e){ falha(e, 'Não foi possível salvar a avaliação'); return false; }
      toast('Avaliação registrada.'); await ficReler();
    } });
}

/* ============================================================
   OCORRÊNCIAS E LINHA DO TEMPO
   ============================================================ */
/* Duas fontes: as ocorrências do Acompanhamento, que contam e têm conversa,
   e as anotações da ficha (ingresso, cargo, grupos, elogio). O módulo das
   ocorrências só desce quando há o que mostrar. */
const ficTemOcorr = f => !!f.disc && f.disc.pontos.length + f.disc.processos.length > 0;
async function ficOcorrencia(fazer){
  try { await Promise.all(['acompanhamento', 'acompanhamento-casos'].map(carregarModulo)); } catch(e){ return toast('Não foi possível carregar as ocorrências. Confira a conexão.', true); }
  const d = gestao.ficha.disc; acr.d = d; acr.pontos = d?.pontos || []; return fazer();
}
function ficOcorrencias(d){
  const fala = p => [p.relato, p.acordo && `Acordo de ${acpDia(p.acordo_em)}${p.acordo_por ? `, com ${p.acordo_por}` : ''}: ${p.acordo}`].filter(Boolean).map(t => `<span class="fic-fala">${esc(t)}</span>`).join('');
  return UI.secao({ id:'fic-ocorrencias', titulo:'Ocorrências', acaoHtml:d.registra ? '<button type="button" class="btn solid mini" onclick="ficOcorrencia(() => acrRegistrar(gestao.ficha.reg))">Registrar ocorrência</button>' : '',
    corpoHtml:UI.lista([...d.processos.map(p => UI.item({ href:'#/acompanhamento/processo/' + p.id, iconeHtml:UI.quadro('documento'), titulo:'Processo disciplinar', detalhe:`Aberto em ${acpDia(p.aberto_em)}`, fimHtml:UI.estado(...ACR_PROC[p.estado]) + UI.ic('ir', 'n-seta') })),
      ...d.pontos.map(p => UI.item({ classe:'fic-oc', quebra:true, iconeHtml:UI.quadro({ falta_reuniao:'calendario', sinalizacao:'documento', advertencia:'alerta' }[p.origem] || 'registro'), titulo:p.nome, detalheHtml:`${esc([acpDia(p.fato_em), p.por && `por ${p.por}`, p.situacao === 'valendo' && `conta até ${acpDia(p.vale_ate)}`].filter(Boolean).join(', '))}${fala(p)}`, fimHtml:UI.estado(...acrSit(p)) + UI.ic('ir', 'n-seta'), onclick:`acrPonto('${p.id}')` }))], '<p class="pes-nada">Nenhuma ocorrência.</p>') });
}
async function renderTabOcorr(){
  const f = gestao.ficha, d = f.disc, el = $('#ficha-body');
  el.innerHTML = (d ? '<div id="fic-disc"></div>' : '') + (can() ? ficAnotacoes(f) : '');
  if (!d) return; if (typeof acrPonto !== 'function') $('#fic-disc').innerHTML = UI.esqueleto(3);
  await ficOcorrencia(() => { if (ficAqui(f) && f.tab === 'ocorrencias' && $('#fic-disc')) $('#fic-disc').outerHTML = ficOcorrencias(d); });
}
function ficAnotacoes(f){
  return UI.secao({ id:'fic-anotacoes', titulo:'Anotações da ficha', acaoHtml:`<button type="button" class="btn ghost mini" onclick="modalOcorrencia(${f.reg})">Anotar na ficha</button>`,
    corpoHtml:UI.lista(f.ocorr.map(o => UI.item({ classe:'fic-oc', quebra:true, iconeHtml:UI.quadro('registro', { tom:'glia' }), titulo:o.tipo, detalheHtml:`${esc(fmtD(o.data))}, por ${esc(o.responsavel || 'gestão')}${o.descricao ? `<span class="fic-fala">${esc(o.descricao)}</span>` : ''}`,
      fimHtml:`<button type="button" class="n-bic" aria-label="Excluir anotação ${esc(o.tipo)} de ${esc(fmtD(o.data))}" onclick="excluirOcorrencia('${esc(o.id)}')">${UI.ic('excluir')}</button>` })), '<p class="pes-nada">Nenhuma anotação.</p>') });
}
function modalOcorrencia(reg){
  /* a advertência conta para o processo: quem pode registrá-la usa Registrar ocorrência */
  const tipos = gestao.tiposOcorrencia.map(t => t.nome).filter(t => t !== 'Advertência' || !gestao.ficha?.disc?.registra);
  pesForma({ titulo:'Anotar na ficha', botao:'Anotar', corpoHtml:`<div class="pes-campos"><div>${UI.campo({ id:'oc-tipo', rotulo:'Tipo', opcoes:tipos.length ? tipos : ['Outro'] })}</div><div>${UI.campo({ id:'oc-data', rotulo:'Data', tipo:'date', valor:hojeISO() })}</div></div>${UI.campo({ id:'oc-desc', rotulo:'Descrição', linhas:3, opcional:true, info:'Visível para o Depto. de Pessoal e a administração.' })}`,
    enviar:async (f, bt) => {
      try {
        const { error } = await NRO.ocupado(bt, () => sb.from('ocorrencias').insert({ registro:reg, tipo:f.querySelector('#oc-tipo').value, data:f.querySelector('#oc-data').value || hojeISO(), descricao:f.querySelector('#oc-desc').value.trim() || null, responsavel:quemSouEu() }));
        if (error) throw error;
      } catch(e){ falha(e, 'Não foi possível salvar a anotação'); return false; }
      toast('Anotação salva.'); await ficReler();
    } });
}
async function excluirOcorrencia(id){
  if (!await NRO.perguntar({ titulo:'Excluir esta anotação?', texto:'A anotação sai da ficha em definitivo.', botao:'Excluir', perigo:true })) return;
  try { const { error } = await sb.from('ocorrencias').delete().eq('id', id); if (error) throw error; await ficReler(); toast('Anotação excluída.'); }
  catch(e){ falha(e, 'Não foi possível excluir a anotação'); }
}
/* o que o portal anotou sobre a pessoa e, para quem cuida, as ocorrências no meio */
async function ficHistorico(mais){
  const f = gestao.ficha, el = $('#ficha-body');
  if (!f.reg_ev){ el.innerHTML = UI.esqueleto(5); f.reg_ev = { l:[], proximo:null }; mais = true; }
  if (mais === true){
    const r = await pesRpc('registro_buscar', { p:{ pessoa:f.reg, limite:40, ...(f.reg_ev.proximo ? { antes_de:f.reg_ev.proximo } : {}) } });
    if (r.ok){ f.reg_ev.l.push(...(r.eventos || [])); f.reg_ev.proximo = r.proximo || null; } else f.reg_ev.erro = r;
    if (!ficAqui(f) || f.tab !== 'historico') return;
  }
  const fim = f.reg_ev.proximo && f.reg_ev.l.length ? f.reg_ev.l.at(-1).quando : '';
  const oc = f.ocorr.map(o => ({ quando:o.criado_em || o.data + 'T12:00:00', icone:'registro', textoHtml:`<b>${esc(o.tipo)}</b>`, fala:o.descricao, dia:o.data })).filter(o => !fim || o.quando >= fim);
  /* a ocorrência e a conversa entram com o texto; o registro do ato, que só tem o nome, sai para não repetir */
  const disc = (f.disc?.pontos || []).flatMap(p => [{ quando:p.fato_em, icone:'alerta', textoHtml:`<b>${esc(p.nome)}</b>${p.por ? `, por ${esc(p.por)}` : ''}`, fala:p.relato }, p.acordo && { quando:p.acordo_em, icone:'conversa', textoHtml:`<b>Conversa registrada</b>${p.acordo_por ? `, por ${esc(p.acordo_por)}` : ''}`, fala:p.acordo }].filter(Boolean)).filter(o => !fim || o.quando >= fim);
  const l = [...disc, ...f.reg_ev.l.filter(e => !(f.disc && e.tipo === 'ocorrencia' && ['registrou', 'conversou', 'corrigiu'].includes(e.acao))).map(e => ({ autor:e.autor, icone:'historico', quando:e.quando, textoHtml:`<b>${esc(e.autor ? e.autor.registro === pesEu() ? 'Você' : e.autor.nome : 'Portal')}</b>: ${esc(e.texto)}` })), ...oc].sort((a, b) => String(b.quando).localeCompare(String(a.quando)));
  el.innerHTML = `${f.reg_ev.erro && f.reg_ev.erro.status !== 'falta' && !l.length ? pesSemLeitura(f.reg_ev.erro, 'a linha do tempo') : UI.secao({ titulo:'Linha do tempo', corpoHtml:l.length ? UI.tempo(l) : UI.vazio({ titulo:'Nenhum registro.' }) })}
    ${f.reg_ev.proximo ? '<div class="n-acoes"><button type="button" class="btn ghost" onclick="NRO.ocupado(this, () => ficHistorico(true))">Ver mais antigos</button></div>' : ''}`;
}

/* ============================================================
   O QUE ESTE MÓDULO SABE ACHAR
   ============================================================ */
registrarBusca({ fonte:'quadro', rotulo:'Fichas', buscar:t => podeQuadro() ? filtrarSimples(state.membros.map(m => ({ titulo:m.nome, sub:`${m.status}${m.cargo ? ', ' + m.cargo : ''}`, codigo:pad3(m.registro), href:'#/pessoas/' + m.registro })), t, 6) : [] });

/* O relatório em PDF mora em mod-relatorios, que carrega o jsPDF: a ficha
   só pede, e a biblioteca desce na primeira vez. */
async function relatorioDoMembro(bt){
  if (typeof gerarRelatorioMembro !== 'function'){
    try { await NRO.ocupado(bt, () => carregarModulo('relatorios')); }
    catch(e){ return toast('Não foi possível carregar o relatório. Tente de novo.', true); }
  }
  gerarRelatorioMembro();
}
