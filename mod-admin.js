/* ============================================================
   MÓDULO · GESTÃO
     #/admin                 o Painel                    mod-admin-painel.js
     #/admin/relatorios      listas e documentos         mod-relatorios.js
     #/admin/config          Configurações: um lugar para cada ajuste
     #/admin/avisos          a barra de avisos do Início mod-admin-avisos.js
     #/admin/importar        a planilha da equipe        mod-admin-importar.js
     #/admin/emails, site, recadastro, termo             cada um no seu módulo
     #/admin/links, ouvidoria, agendas, labbio, solicitacoes   aqui

   Contas, sistemas, grupos, a trilha de início e o registro mudaram de
   endereço na 3.0: nucleo/rotas.js leva os antigos aos novos. Os pedidos se
   decidem em Pedidos › Atendimento; o painel de solicitações só abre
   enquanto o banco não recebeu a 3.0.

   Quem abre cada painel está em PAINEIS (nucleo/dominio.js). A barreira é a
   RLS do banco; a rota só não oferece porta fechada.

   Depende da casca para: sb, $, esc, state, toast, falha, can, podeGerir,
   souAdmin, registrarBusca, filtrarSimples, quemSouEu, nomeDe, motivoRPC,
   carregarModulo, abreModal, fechaModal, UI, NRO, PAINEIS, painelPermitido.
   ============================================================ */
const adminP = { avisos:[], sel:null, sols:[], ouvidoria:[], ouvVer:'ler', agendas:[], links:[] };

/* o nome e a frase de cada painel, como a pessoa lê; quem abre continua em PAINEIS */
const ADM_TEXTO = {
  avisos:['Quadro de avisos', 'A barra no alto do Início: o que aparece, em que modelo e por quanto tempo.', 'megafone'],
  links:['Links úteis', 'A lista de endereços que fica à direita, no Início.', 'link'],
  emails:['E-mails', 'Escrever no padrão da casa, programar envios e cuidar das pílulas de conhecimento.', 'email'],
  ouvidoria:['Ouvidoria', 'As mensagens anônimas: sem nome, sem conta e só com o dia.', 'conversa'],
  site:['Site institucional', 'Os projetos que aparecem em neurodynamics.dev.', 'mundo'],
  recadastro:['Recadastro', 'A conferência semestral dos dados: abrir, encerrar e ver quem já fez.', 'pessoa-visto'],
  termo:['Termo de sigilo', 'O termo do LABBIO: quem enviou, conferir e devolver.', 'assinatura'],
  agendas:['Google Agenda da equipe', 'Quem conectou a agenda e se a última leitura funcionou.', 'agenda'],
  importar:['Importar planilha', 'Atualizar as fichas em massa, pela NRO-PES-005 ou pelo Excel do SOMA.', 'subir'],
  labbio:['Painel do LABBIO', 'Quem cuida do painel do laboratório: convidar, passar a responsabilidade e revogar.', 'labbio'],
  solicitacoes:['Solicitações', 'Os pedidos ao Depto. de Pessoal, como eram antes da versão 3.0.', 'pedidos'],
  relatorios:['Relatórios', 'As listas e os documentos que a gestão imprime, baixa ou envia.', 'relatorio']
};
const ADM_GRUPOS = [['No Início', ['avisos', 'links']], ['Mensagens e site', ['emails', 'ouvidoria', 'site']], ['Dados da equipe', ['recadastro', 'termo', 'agendas', 'importar', 'labbio']]];
/* o que se ajusta em outro espaço: o nome antigo continua achando o lugar novo */
const ADM_FORA = [['Contas', 'Quem entra no portal, com que papel e quem ainda não tem ficha.', '#/acessos/contas', 'conta'], ['Sistemas', 'O catálogo de acessos: dono, níveis, prazo e quem decide.', '#/acessos/sistemas', 'sistema'],
  ['Grupos', 'A árvore da equipe e o que cada grupo dá a quem entra.', '#/pessoas/grupos', 'grupo'], ['Trilha de início', 'O que cada pessoa nova faz nos primeiros dias.', '#/pessoas/entrada/trilha', 'bandeira'],
  ['Fluxos de aprovação', 'Quem decide cada tipo de pedido, e em quanto tempo.', '#/pedidos/fluxos', 'fluxo'], ['Registro', 'Quem mudou o quê, e quando.', '#/acessos/registro', 'historico']];

const admPainel = k => PAINEIS.find(p => p[0] === k), admAbre = k => !!admPainel(k) && painelPermitido(admPainel(k));
/* Painel e Relatórios estão no menu; Configurações se abre do Painel */
const admCab = (atual, guia) => UI.cab({ titulo:{ '':'Painel', relatorios:'Relatórios', config:'Configurações' }[atual], guia, voltar:atual === 'config' && podeGerir() ? ['Painel', '#/admin'] : undefined,
  acoes:atual === '' ? [`<a class="btn ghost" href="#/admin/config">${UI.ic('configuracoes')}Configurações</a>`] : [] });

/* ============================================================
   ROTA
   ============================================================ */
async function pageAdmin(sub, sub2){
  if (!sub && podeGerir()){
    if (typeof pageAdmPainel !== 'function'){ $('#main').innerHTML = admCab('') + UI.esqueleto(6); await carregarModulo('admin-painel'); if (!/^#\/admin\/?$/.test(location.hash)) return; }
    return pageAdmPainel();
  }
  if (!ADM_TEXTO[sub] || !admAbre(sub)) return admConfig();
  const [titulo, guia] = ADM_TEXTO[sub];
  $('#main').innerHTML = (sub === 'relatorios' ? admCab('relatorios', guia) : UI.cab({ voltar:['Configurações', '#/admin/config'], titulo, guia })) + `<div id="sec-${sub}">${UI.esqueleto(4)}</div>`;
  const no = () => $('#sec-' + sub), mod = { site:['site', () => siteAdmin(no(), sub2)], relatorios:['relatorios', () => pageRelatorios()], emails:['mailer', () => pageMailer(sub2)], recadastro:['cadastro', () => painelRecadastro(no())], termo:['termo', () => painelTermo(no())],
    avisos:['admin-avisos', () => admAvisos()], importar:['admin-importar', () => pageImportar()] }[sub];
  if (!mod) return { links:admCarregarLinks, solicitacoes:admSolicitacoes, ouvidoria:admCarregarOuvidoria, agendas:admCarregarAgendas, labbio:admCarregarLabbio }[sub]();
  try{ await carregarModulo(mod[0]); }catch(e){ if (no()) no().innerHTML = admErro(`Não foi possível abrir: ${e.message}.`); return; }
  if (no()) await mod[1]();
}
const admErro = texto => UI.nota('erro', `${esc(texto)} <button type="button" class="ir" onclick="render(route())">Tentar de novo</button>`);
const admFaltaTabela = (e, tabela, migracao) => new RegExp(tabela).test(e.message || '') ? `Falta aplicar a migração ${migracao}` : e.message || 'erro sem descrição';

/* ============================================================
   CONFIGURAÇÕES
   ============================================================ */
function admConfig(){
  const conta = { ouvidoria:adminP.ouvidoria.filter(m => !m.tratado).length };
  const linha = (href, titulo, detalhe, icone, n) => UI.item({ href, iconeHtml:UI.quadro(icone), titulo, detalhe, quebra:true, fimHtml:n ? `<span class="n-n" aria-label="${n} para ler">${n}</span>` : '' });
  const blocos = ADM_GRUPOS.map(([nome, ks]) => [nome, ks.filter(admAbre).map(k => linha('#/admin/' + k, ADM_TEXTO[k][0], ADM_TEXTO[k][1], ADM_TEXTO[k][2], conta[k]))]);
  if (can()) blocos.push(['Em outros espaços', ADM_FORA.map(([t, d, h, i]) => linha(h, t, d, i))]);
  $('#main').innerHTML = admCab('config', 'Um lugar para cada ajuste do portal.') + `<div class="adm-config">${blocos.filter(b => b[1].length).map(([titulo, l]) => UI.secao({ titulo, corpoHtml:UI.lista(l) })).join('')}</div>`;
  /* quantas mensagens da ouvidoria esperam: só a contagem, sem segurar a tela */
  if (can() && !adminP.contou){ adminP.contou = true; sb.from('portal_ouvidoria').select('*').order('dia', { ascending:false }).then(r => { if (r.error) return; adminP.ouvidoria = r.data || []; if ($('.adm-config')) admConfig(); }, () => {}); }
}

/* ============================================================
   LINKS ÚTEIS: a coluna da direita do Início
   Endereço http(s) ou do próprio portal (#/…); o banco recusa o resto.
   ============================================================ */
async function admCarregarLinks(){
  const { data, error } = await sb.from('portal_links').select('*').order('ordem').order('titulo'), el = $('#sec-links'); if (!el) return;
  if (error){ el.innerHTML = admErro(`Não foi possível ler os links. ${admFaltaTabela(error, 'portal_links', 'v29_presenca_e_inicio.sql')}.`); return; }
  adminP.links = data || []; const l = adminP.links, u = l.length - 1;
  el.innerHTML = UI.secao({ titulo:'Links', acaoHtml:`<button type="button" class="btn solid" onclick="admLinkEditar()">${UI.ic('mais')}Novo link</button>`, corpoHtml:UI.tabela({ id:'adm-links', rotulo:'Links do Início', linhas:l, chave:x => x.id, conta:['link', 'links'], nomeDe:x => x.titulo, abrir:x => admLinkEditar(x.id), apagada:x => !x.ativo,
    colunas:[{ chave:'titulo', nome:'Link', largura:'50%', ordena:false, valor:x => x.titulo, html:x => `<span class="adp-tit"><b>${esc(x.titulo)}</b><small>${esc(x.url)}</small></span>` },
      { chave:'grupo', nome:'Grupo', ordena:false, valor:x => x.grupo || '' }, { chave:'ativo', nome:'No Início', ordena:false, cel:'fim', valor:x => x.ativo ? 'Aparece' : 'Escondido', html:x => x.ativo ? UI.estado('aprovado', 'Aparece') : UI.estado('rascunho', 'Escondido') }],
    acoes:x => { const i = l.indexOf(x); return [{ texto:'Editar', icone:'editar', fazer:() => admLinkEditar(x.id) }, i > 0 && { texto:'Subir', icone:'seta-cima', fazer:() => admLinkMover(x.id, -1) }, i < u && { texto:'Descer', icone:'seta-baixo', fazer:() => admLinkMover(x.id, 1) }, '-', { texto:'Excluir', icone:'excluir', perigo:true, fazer:() => admLinkExcluir(x.id) }].filter(Boolean); },
    vazio:{ titulo:'Nenhum link', texto:'O primeiro link aparece à direita, no Início de todos.' } }) });
}
function admLinkEditar(id){
  const l = id ? adminP.links.find(x => x.id === id) : null, grupos = [...new Set(adminP.links.map(x => x.grupo).filter(Boolean))];
  abreModal(`<h3>${l ? 'Editar o link' : 'Novo link'}</h3>
    ${UI.campo({ id:'lk-tit', rotulo:'Título', valor:l?.titulo, extra:{ maxlength:60 } })}${UI.campo({ id:'lk-url', rotulo:'Endereço', valor:l?.url, exemplo:'https://… ou #/…', extra:{ maxlength:400 } })}
    ${UI.campo({ id:'lk-desc', rotulo:'Descrição', opcional:true, valor:l?.descricao, extra:{ maxlength:80 } })}${UI.campo({ id:'lk-grp', rotulo:'Grupo', opcional:true, valor:l?.grupo, extra:{ maxlength:40, list:'lk-grupos' } })}<datalist id="lk-grupos">${grupos.map(g => `<option value="${esc(g)}">`).join('')}</datalist>
    <label class="check"><input type="checkbox" id="lk-ativo" ${!l || l.ativo ? 'checked' : ''}> Aparece no Início</label>
    <p class="n-erro" id="lk-erro" role="alert"></p>
    <div class="n-acoes"><button type="button" class="btn ghost" onclick="fechaModal()">Cancelar</button><button type="button" class="btn solid" onclick="NRO.ocupado(this, () => admLinkSalvar(${l ? `'${esc(l.id)}'` : 'null'}))">Salvar o link</button></div>`);
  setTimeout(() => $('#lk-tit')?.focus(), 30);
}
async function admLinkSalvar(id){
  const d = { titulo:$('#lk-tit').value.trim(), url:$('#lk-url').value.trim(), descricao:$('#lk-desc').value.trim() || null, grupo:$('#lk-grp').value.trim() || null, ativo:$('#lk-ativo').checked, criado_por:quemSouEu(), atualizado_em:new Date().toISOString() };
  const diz = (campo, t) => { $('#lk-erro').textContent = t; $(campo)?.focus(); };
  if (!d.titulo) return diz('#lk-tit', 'Escreva o título.');
  if (!/^(https?:\/\/\S+|#\/\S*)$/i.test(d.url)) return diz('#lk-url', 'O endereço começa com https:// ou #/.');
  if (!id) d.ordem = Math.max(0, ...adminP.links.map(x => x.ordem || 0)) + 10;
  const { error } = id ? await sb.from('portal_links').update(d).eq('id', id) : await sb.from('portal_links').insert(d);
  if (error) return $('#lk-erro').textContent = 'Não foi possível salvar: ' + error.message;
  fechaModal(); toast('Link salvo.'); admCarregarLinks();
}
async function admLinkMover(id, passo){
  const ls = [...adminP.links], i = ls.findIndex(x => x.id === id), j = i + passo; if (i < 0 || j < 0 || j >= ls.length) return;
  [ls[i], ls[j]] = [ls[j], ls[i]];
  const r = await Promise.all(ls.map((l, k) => l.ordem === (k + 1) * 10 ? null : sb.from('portal_links').update({ ordem:(k + 1) * 10 }).eq('id', l.id)).filter(Boolean)), erro = r.find(x => x?.error);
  if (erro) toast('Não foi possível mudar a ordem: ' + erro.error.message, true);
  admCarregarLinks();
}
async function admLinkExcluir(id){
  const l = adminP.links.find(x => x.id === id);
  if (!await NRO.perguntar({ titulo:`Excluir o link "${l?.titulo || ''}"?`, texto:'Ele sai do Início de todos. Para tirar por um tempo, edite e desmarque "Aparece no Início".', botao:'Excluir', perigo:true })) return;
  const { error } = await sb.from('portal_links').delete().eq('id', id); if (error) return toast('Não foi possível excluir: ' + error.message, true);
  toast('Link excluído.'); admCarregarLinks();
}

/* ============================================================
   OUVIDORIA
   ============================================================ */
const CAT_OUV = { gestao_pessoas:'Gestão de pessoas', conduta:'Conduta', sugestao:'Sugestão', outro:'Outro assunto' };
async function admCarregarOuvidoria(){
  const { data, error } = await sb.from('portal_ouvidoria').select('*').order('dia', { ascending:false }), el = $('#sec-ouvidoria'); if (!el) return;
  if (error){ el.innerHTML = admErro(`Não foi possível ler as mensagens: ${error.message}.`); return; }
  adminP.ouvidoria = data || []; desenhaOuvidoria();
}
function admOuvVer(v){ adminP.ouvVer = v; desenhaOuvidoria(); }
function desenhaOuvidoria(){
  const el = $('#sec-ouvidoria'); if (!el) return;
  const ler = adminP.ouvidoria.filter(o => !o.tratado), feitas = adminP.ouvidoria.filter(o => o.tratado), v = adminP.ouvVer, l = v === 'ler' ? ler : feitas;
  el.innerHTML = UI.secao({ titulo:v === 'ler' ? 'Para ler' : 'Tratadas', acaoHtml:UI.recorte([['ler', `Para ler (${ler.length})`], ['tratadas', `Tratadas (${feitas.length})`]], v, 'admOuvVer', 'Mostrar mensagens'),
    corpoHtml:UI.lista(l.map(o => UI.item({ iconeHtml:UI.quadro('conversa'), quebra:true, classe:'adm-msg', titulo:CAT_OUV[o.categoria] || o.categoria, detalheHtml:`<span>${esc(o.mensagem)}</span><span class="adp-fraco">${esc(UI.dataCurta(o.dia))}${o.tratado && o.tratado_por ? `, tratada por ${esc(o.tratado_por)}` : ''}</span>`,
      fimHtml:`<button type="button" class="btn ghost mini" onclick="NRO.ocupado(this, () => marcarOuv('${esc(o.id)}', ${!o.tratado}))">${o.tratado ? 'Reabrir' : 'Marcar como tratada'}</button>` })),
      UI.vazio(v === 'ler' ? { titulo:'Nenhuma mensagem para ler', texto:'O que alguém escrever na ouvidoria anônima aparece aqui, sem nome.' } : { titulo:'Nenhuma mensagem tratada', texto:'As que você marcar como tratadas ficam guardadas aqui.' })) });
}
async function marcarOuv(id, tratado){
  const { error } = await sb.from('portal_ouvidoria').update({ tratado, tratado_por:tratado ? quemSouEu() : null }).eq('id', id);
  if (error) return toast('Não foi possível marcar: ' + error.message, true);
  await admCarregarOuvidoria(); toast(tratado ? 'Mensagem tratada.' : 'Mensagem reaberta.', false, { rotulo:'Desfazer', fazer:() => marcarOuv(id, !tratado) });
}

/* ============================================================
   GOOGLE AGENDA DA EQUIPE
   Quem conectou e se a leitura funciona. O endereço .ics não vem: a RLS só
   entrega ao dono. Aqui aparecem o estado e o erro da última tentativa.
   ============================================================ */
async function admCarregarAgendas(){
  const { data, error } = await sb.from('portal_agendas').select('registro,conectado,ativo,fuso,expediente_inicio,expediente_fim,dias_uteis,ultima_sync,ultimo_erro,blocos_sync'), el = $('#sec-agendas'); if (!el) return;
  if (error){ el.innerHTML = admErro(`Não foi possível ler as agendas. ${admFaltaTabela(error, 'portal_agendas', 'soma_v12_portal_agenda.sql')}.`); return; }
  adminP.agendas = data || []; desenhaAgendas();
}
const ADM_AG = { erro:['recusado', 'Falhou'], espera:['espera', 'Ainda não leu'], pausa:['cancelado', 'Pausada pela pessoa'], ok:['aprovado', 'Funcionando'], nao:['rascunho', 'Não conectou'] };
function desenhaAgendas(){
  const el = $('#sec-agendas'); if (!el) return;
  const por = new Map(adminP.agendas.map(a => [a.registro, a])), hora = v => String(v || '').slice(0, 5);
  const l = state.membros.filter(m => !['Desligado', 'Egresso'].includes(m.status) || por.get(m.registro)?.conectado).map(m => { const a = por.get(m.registro), s = !a?.conectado ? 'nao' : !a.ativo ? 'pausa' : a.ultimo_erro ? 'erro' : a.ultima_sync ? 'ok' : 'espera'; return { ...m, a:a || {}, s, peso:Object.keys(ADM_AG).indexOf(s) }; }).sort((a, b) => a.peso - b.peso || a.nome.localeCompare(b.nome, 'pt-BR'));
  const sim = l.filter(x => x.s !== 'nao').length, mal = l.filter(x => x.s === 'erro').length;
  el.innerHTML = `${mal ? UI.nota('atencao', `<b>${mal === 1 ? 'Uma agenda falhou' : `${mal} agendas falharam`} na última leitura.</b> O motivo está na linha de cada pessoa.`) : ''}`
    + UI.secao({ titulo:`${sim} de ${l.length} conectaram`, acaoHtml:'<button type="button" class="btn solid" id="ag-btn" onclick="sincronizarTodas()">Ler todas agora</button>', corpoHtml:UI.tabela({ id:'adm-agendas', rotulo:'Google Agenda da equipe', linhas:l, chave:x => x.registro, conta:['pessoa', 'pessoas'], nomeDe:x => x.nome, porVez:40,
      busca:{ exemplo:'Nome da pessoa', texto:x => `${x.nome} ${x.departamento || ''}` }, filtros:[{ chave:'s', nome:'Situação', opcoes:[['', 'Todas'], ...Object.entries(ADM_AG).map(([k, v]) => [k, v[1]])], valor:x => x.s }],
      colunas:[{ chave:'nome', nome:'Pessoa', largura:'34%', valor:x => x.nome, html:x => UI.pessoa(x, x.departamento || '') }, { chave:'s', nome:'Situação', cel:'fim', valor:x => ADM_AG[x.s][1], html:x => `${UI.estado(...ADM_AG[x.s])}${x.a.ultimo_erro ? `<small class="adm-ag-erro">${esc(x.a.ultimo_erro)}</small>` : ''}` },
        { chave:'lida', nome:'Última leitura', valor:x => x.a.ultima_sync || '', html:x => x.a.ultima_sync ? esc(maiuscula(UI.quando(x.a.ultima_sync))) : '' }, { chave:'n', nome:'Compromissos', num:true, cel:'nao', valor:x => x.a.blocos_sync ?? null, html:x => x.s === 'ok' ? String(x.a.blocos_sync ?? 0) : '' },
        { chave:'exp', nome:'Expediente', cel:'nao', valor:x => x.a.expediente_inicio || '', html:x => x.a.expediente_inicio ? `${hora(x.a.expediente_inicio)} às ${hora(x.a.expediente_fim)}` : '' }] }) + '<p class="n-ajuda">Cada pessoa conecta a própria agenda, em Agenda, Configurações, Google Agenda. O endereço secreto só aparece para ela.</p>' });
}
async function sincronizarTodas(){
  await NRO.ocupado($('#ag-btn'), async () => {
    try{
      const { data, error } = await sb.functions.invoke('agenda-sync', { body:{ todos:true } }); if (error) throw error;
      const n = data?.sincronizadas || 0, f = data?.falhas || 0; toast(`${n === 1 ? 'Uma agenda lida' : `${n} agendas lidas`}${f ? `, ${f} com erro` : ''}.`, !!f);
    }catch(e){ const m = String(e?.message || e); toast(/Function not found|404|Failed to send/i.test(m) ? 'A função "agenda-sync" ainda não foi publicada no Supabase.' : 'Não foi possível ler as agendas: ' + m, true); }
  });
  await admCarregarAgendas();
}

/* ============================================================
   PAINEL DO LABBIO: quem cuida dele, do lado do admin do SOMA. O painel
   mora em labbio/; aqui, a lista, o convite e quem é o responsável.
   ============================================================ */
const admLb = { gestores:[] };
const ADM_LB_SIT = { ativo:['aprovado', 'Ativo'], convidado:['espera', 'Convidado'], revogado:['cancelado', 'Revogado'] };
const ADM_LB_CONVITE = { email_invalido:['adm-lb-email', 'Confira o e-mail.'], nome_obrigatorio:['adm-lb-nome', 'Escreva o nome de quem vai receber o convite.'], email_de_membro:['adm-lb-email', 'Este e-mail é de um membro da NeuroDynamics. Use outro e-mail para o painel.'], ja_ativo:['adm-lb-email', 'Esta pessoa já cuida do painel.'] };
async function admCarregarLabbio(){
  const { data, error } = await sb.rpc('labbio_gestores_lista').then(x => x, e => ({ error:e })), el = $('#sec-labbio'); if (!el) return;
  if (error){ el.innerHTML = admErro(`Não foi possível ler quem cuida do painel: ${error.message || 'erro sem descrição'}. Confira se a migração 2.19.1_labbio_base foi aplicada.`); return; }
  if (data?.status !== 'ok'){ el.innerHTML = UI.vazio({ titulo:'Sem acesso', texto:'Só a administração do SOMA vê quem cuida do painel do LABBIO.' }); return; }
  admLb.gestores = data.gestores || []; admDesenharLabbio();
}
function admDesenharLabbio(){
  const el = $('#sec-labbio'); if (!el) return; const dia = v => v ? esc(maiuscula(UI.quando(v))) : '<span class="adp-fraco">Nunca</span>';
  el.innerHTML = UI.secao({ titulo:'Quem cuida do painel', acaoHtml:`<a href="labbio/" target="_blank" rel="noopener">Abrir o painel do LABBIO</a>`, corpoHtml:`<div id="adm-lb-tabela">${UI.tabela({ id:'adm-lb', rotulo:'Quem cuida do painel do LABBIO', linhas:admLb.gestores, chave:g => g.id, conta:['pessoa', 'pessoas'], nomeDe:g => g.nome, apagada:g => g.situacao === 'revogado',
      colunas:[{ chave:'nome', nome:'Pessoa', largura:'34%', valor:g => g.nome, html:g => UI.pessoa({ nome:g.nome }, `${g.email}${g.principal ? ', responsável' : ''}`) }, { chave:'situacao', nome:'Situação', cel:'fim', valor:g => ADM_LB_SIT[g.situacao]?.[1] || g.situacao, html:g => UI.estado(...(ADM_LB_SIT[g.situacao] || ['rascunho', g.situacao])) },
        { chave:'por', nome:'Convite de', cel:'nao', valor:g => g.convidado_por || '' }, { chave:'aceito', nome:'Aceitou', cel:'nao', valor:g => g.aceito_em || '', html:g => dia(g.aceito_em) }, { chave:'uso', nome:'Última entrada', valor:g => g.ultimo_acesso || '', html:g => dia(g.ultimo_acesso) }],
      acoes:g => [g.situacao === 'ativo' && !g.principal && { texto:'Passar a responsabilidade', icone:'estrela', fazer:() => admLbEstrela(g.id) }, g.situacao !== 'revogado' && { texto:'Revogar o acesso', icone:'revogar', perigo:true, fazer:() => admLbRevogar(g.id) }].filter(Boolean),
      vazio:{ titulo:'Ninguém cuida do painel ainda', texto:'Convide a primeira pessoa no formulário abaixo.' } })}</div>` })
    + UI.secao({ titulo:'Convidar', corpoHtml:`<div class="adm-dupla">${UI.campo({ id:'adm-lb-nome', rotulo:'Nome', extra:{ autocomplete:'off' } })}${UI.campo({ id:'adm-lb-email', rotulo:'E-mail', tipo:'email', extra:{ autocomplete:'off' }, ajuda:'De fora da equipe: quem é da NeuroDynamics entra pelo SOMA.' })}</div>
      <button type="button" class="btn solid" id="adm-lb-btn" onclick="NRO.ocupado(this, admLbConvidar)">Enviar o convite</button>` });
}
async function admLbConvidar(){
  const email = $('#adm-lb-email').value.trim(); ['adm-lb-nome', 'adm-lb-email'].forEach(c => UI.erroNoCampo(c, ''));
  try{
    const { data, error } = await sb.rpc('labbio_convidar', { p_email:email, p_nome:$('#adm-lb-nome').value.trim() }); if (error) throw error;
    if (data?.status !== 'ok'){ const [campo, t] = ADM_LB_CONVITE[data?.status] || ['adm-lb-email', motivoRPC(data, null, 'Não foi possível convidar')]; UI.erroNoCampo(campo, t); return; }
    toast(`Convite enviado para ${email}.`); await admCarregarLabbio();
  }catch(e){ falha(e, 'Não foi possível convidar'); }
}
async function admLbEstrela(id){
  const g = admLb.gestores.find(x => x.id === id); if (!g || !await NRO.perguntar({ titulo:`Passar a responsabilidade para ${g.nome}?`, texto:'Só uma pessoa é a responsável pelo painel. Quem é hoje continua com acesso.', botao:'Passar a responsabilidade' })) return;
  try{
    const { data, error } = await sb.rpc('labbio_principal', { p_id:id }); if (error) throw error;
    if (data?.status !== 'ok') return toast('Só quem já aceitou o convite pode ser responsável.', true);
    toast(`${g.nome} agora é responsável pelo painel.`); admCarregarLabbio();
  }catch(e){ falha(e, 'Não foi possível passar a responsabilidade'); }
}
async function admLbRevogar(id){
  const g = admLb.gestores.find(x => x.id === id); if (!g) return;
  const r = await NRO.perguntar({ titulo:`Revogar o acesso de ${g.nome}?`, texto:'O acesso ao painel do LABBIO acaba na hora.', botao:'Revogar', perigo:true, campoTexto:'Motivo' }); if (!r) return;
  try{
    const { data, error } = await sb.rpc('labbio_revogar', { p_id:id, p_motivo:r.texto || null }); if (error) throw error;
    if (data?.status === 'transfira_antes') return toast('Passe a responsabilidade para outra pessoa antes de revogar esta.', true);
    if (data?.status !== 'ok') return toast(motivoRPC(data, null, 'Não foi possível revogar'), true);
    toast('Acesso revogado.'); admCarregarLabbio();
  }catch(e){ falha(e, 'Não foi possível revogar'); }
}

/* ============================================================
   SOLICITAÇÕES, antes da 3.0. Com ela no banco, a tabela não aceita mais
   decisão por aqui (cada pedido tem etapas): a rota leva ao Atendimento.
   ============================================================ */
const ADM_SOL = { aberta:['aberto', 'Aberta'], em_analise:['andamento2', 'Em análise'], aprovada:['andamento3', 'Aprovada'], concluida:['aprovado', 'Concluída'], recusada:['recusado', 'Recusada'], cancelada:['cancelado', 'Cancelada'] };
async function admSolicitacoes(){
  const r = await sb.rpc('pedidos_atendimento', { p:{ limite:1 } }).then(x => x, e => ({ error:e })); if (!$('#sec-solicitacoes')) return;
  if (!caixaFaltaFuncao(r.error)) return location.replace('#/pedidos/atendimento');
  await admCarregarSols();
}
async function admCarregarSols(){
  const { data, error } = await sb.from('portal_solicitacoes').select('*').order('criado_em', { ascending:false }), el = $('#sec-solicitacoes'); if (!el) return;
  if (error){ el.innerHTML = admErro(`Não foi possível ler os pedidos: ${error.message}.`); return; }
  adminP.sols = data || [];
  const st = s => ADM_SOL[s.status] || ['rascunho', s.status];
  el.innerHTML = UI.secao({ corpoHtml:UI.tabela({ id:'adm-sols', rotulo:'Pedidos ao Depto. de Pessoal', linhas:adminP.sols, chave:s => s.id, conta:['pedido', 'pedidos'], nomeDe:s => s.titulo, abrir:s => admSolAbrir(s.id), porVez:40, inicial:{ filtros:{ st:'pendentes' } },
    busca:{ exemplo:'Pedido ou pessoa', texto:s => `${s.titulo} ${s.protocolo} ${nomeDe(s.registro)}` }, filtros:[{ chave:'st', nome:'Situação', opcoes:[['', 'Todas'], ['pendentes', 'Esperando decisão'], ...Object.entries(ADM_SOL).slice(2).map(([k, v]) => [k, v[1]])], passa:(s, v) => v === 'pendentes' ? ['aberta', 'em_analise'].includes(s.status) : s.status === v }],
    colunas:[{ chave:'titulo', nome:'Pedido', largura:'44%', valor:s => s.titulo, html:s => `<span class="adp-tit"><b>${esc(s.titulo)}</b><small>${esc(s.protocolo || '')}, ${esc(TIPOS_SOL[s.tipo] || s.tipo)}</small></span>` }, { chave:'quem', nome:'De', valor:s => nomeDe(s.registro) },
      { chave:'em', nome:'Enviado', valor:s => s.criado_em, html:s => esc(UI.dataCurta(s.criado_em)) }, { chave:'st', nome:'Situação', cel:'fim', valor:s => st(s)[1], html:s => UI.estado(...st(s)) }],
    vazio:{ titulo:'Nenhum pedido', texto:'Os pedidos ao Depto. de Pessoal aparecem aqui.' } }) });
}
function admSolAbrir(id){
  const s = adminP.sols.find(x => x.id === id); if (!s) return; const d = s.dados || {}, t = v => v == null || v === '' ? null : esc(v);
  const campos = { acesso:[['Acesso', t(d.item)], ['Categoria', t(CAT_ACESSO[d.categoria] || d.categoria)], ['Por quanto tempo', t(d.tempo_necessario)], ['Justificativa', t(d.justificativa)]], afastamento:[['Período', `${fmtD(d.data_inicio)} a ${fmtD(d.data_fim)}`], ['Motivo', t(d.motivo)]], desligamento:[['Data pretendida', fmtD(d.data_prevista)], ['Motivo', t(d.motivo)]],
    reuniao_1_1:[['Gestor', d.gestor_registro ? esc(nomeDe(d.gestor_registro)) : null], ['Urgência', t(d.urgencia)], ['Preferência', t(d.preferencia)], ['Tema', t(d.tema)]] }[s.tipo] || [['Descrição', t(d.descricao)]];
  const bt = (novo, texto, classe = 'ghost') => `<button type="button" class="btn ${classe}" onclick="NRO.ocupado(this, () => mudarStatus('${esc(s.id)}', '${novo}'))">${texto}</button>`;
  adminP.folha = NRO.folha({ titulo:s.titulo, subtitulo:`${s.protocolo || ''}, de ${nomeDe(s.registro)}`, corpoHtml:UI.pares([['Situação', UI.estado(...(ADM_SOL[s.status] || ['rascunho', s.status]))], ...campos, ['Observações', t(d.observacoes)], ['Última resposta', s.respondido_por ? `${esc(s.respondido_por)}${s.respondido_em ? `, ${esc(UI.quando(s.respondido_em))}` : ''}` : null]])
      + UI.campo({ id:'resp-' + s.id, rotulo:'Resposta à pessoa', linhas:3, valor:s.resposta, exemplo:'O que foi feito, o que vem agora ou por que não', ajuda:s.tipo === 'acesso' ? 'Aprovar aqui só registra a decisão. O acesso se dá na ficha da pessoa, em Acessos.' : '' }),
    peHtml:`<button type="button" class="btn ghost" onclick="NRO.ocupado(this, () => salvarResposta('${esc(s.id)}'))">Salvar a resposta</button>${s.status === 'aberta' ? bt('em_analise', 'Marcar em análise') : ''}${['aberta', 'em_analise'].includes(s.status) ? bt('recusada', 'Recusar', 'perigo') + bt('aprovada', 'Aprovar', 'solid') : ''}${s.status === 'aprovada' ? bt('concluida', 'Concluir', 'solid') : ''}` });
}
const admSolResposta = id => document.getElementById('resp-' + id)?.value.trim() || null;
async function admSolGravar(id, dados, feito){
  const { error } = await sb.from('portal_solicitacoes').update({ ...dados, resposta:admSolResposta(id), respondido_por:quemSouEu(), respondido_em:new Date().toISOString() }).eq('id', id);
  if (error) return toast('Não foi possível salvar: ' + error.message, true);
  adminP.folha?.close(); toast(feito); await admCarregarSols();
}
const mudarStatus = (id, novo) => admSolGravar(id, { status:novo }, `Pedido: ${(ADM_SOL[novo]?.[1] || novo).toLowerCase()}.`);
const salvarResposta = id => admSolGravar(id, {}, 'Resposta salva.');

registrarBusca({ fonte:'admin', rotulo:'Gestão', buscar:t => filtrarSimples([
  ...Object.keys(ADM_TEXTO).filter(k => k !== 'solicitacoes' && admAbre(k)).map(k => ({ titulo:ADM_TEXTO[k][0], sub:ADM_TEXTO[k][1], href:'#/admin/' + k })),
  ...(podeGerir() ? adminP.avisos.map(a => ({ titulo:String(a.titulo || '').replace(/\*/g, ''), sub:'Aviso', href:'#/admin/avisos' })) : [])], t, 6) });
