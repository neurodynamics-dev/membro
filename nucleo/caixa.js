/* ============================================================
   A CAIXA: os dados
   Tudo que espera a pessoa, numa lista só. O banco responde por
   caixa_minha() (3.0.0); sem ela, a lista se monta com o que as telas de
   antes já sabiam, para nada sumir enquanto a migração não chega.
   Cada item: { id, tipo, verbo, titulo, detalhe, de, desde, vence_em,
   atrasado, href, acao, peso }.
   ============================================================ */
const CAIXA_DECIDIR = ['pedido', 'revisao_arquivo', 'revisao_acesso', 'evento', 'aacc', 'patrimonio'];
const CAIXA_ICONE = { pedido:'pedido', concessao:'acessos', retirada:'acessos', responder:'pedido', tarefa:'atividades', revisao_arquivo:'documento', revisao_acesso:'acessos', evento:'agenda', aacc:'treinamento', cofre:'cofre',
  treinamento:'treinamento', patrimonio:'patrimonio', reporte:'documento', recadastro:'pessoa', termo:'assinatura', jornada:'pessoas', acesso_vencendo:'relogio', convite:'agenda', pcm:'conversa', perma:'sol', reuniao:'calendario', ocorrencia:'alerta', foto:'pessoa', conta_pendente:'pessoa', sistema_sem_dono:'sistema', email:'email' };
/* cada tipo pelo nome, um e vários: a Caixa e o Início dizem igual */
const CAIXA_NOME = { pedido:['solicitação', 'solicitações'], concessao:['acesso para liberar', 'acessos para liberar'], retirada:['acesso para revogar', 'acessos para revogar'], responder:['pergunta', 'perguntas'], tarefa:['atividade', 'atividades'],
  revisao_arquivo:['documento para revisar', 'documentos para revisar'], revisao_acesso:['revisão de acessos', 'revisões de acessos'], evento:['evento', 'eventos'], aacc:['relatório de AACC', 'relatórios de AACC'], cofre:['senha do cofre', 'senhas do cofre'],
  treinamento:['treinamento', 'treinamentos'], patrimonio:['solicitação de patrimônio', 'solicitações de patrimônio'], reporte:['relatório da equipe', 'relatórios da equipe'], recadastro:['recadastro', 'recadastros'], termo:['termo para assinar', 'termos para assinar'], jornada:['etapa de entrada ou saída', 'etapas de entrada ou saída'],
  acesso_vencendo:['acesso vencendo', 'acessos vencendo'], convite:['convite', 'convites'], pcm:['PCM', 'PCM'], perma:['PERMA', 'PERMA'], reuniao:['reunião geral', 'reuniões gerais'], ocorrencia:['ocorrência', 'ocorrências'], foto:['foto para enviar', 'fotos para enviar'], conta_pendente:['conta nova', 'contas novas'], sistema_sem_dono:['sistema sem responsável', 'sistemas sem responsável'], email:['rascunho de e-mail', 'rascunhos de e-mail'] };
const caixaNome = (tipo, n = 2) => (CAIXA_NOME[tipo] || ['item', 'itens'])[n === 1 ? 0 : 1];
/* reunião e ocorrência trazem os dois: a minha justificativa e a que espera a minha decisão */
const caixaDecide = i => CAIXA_DECIDIR.includes(i.tipo) || (['reuniao', 'ocorrencia'].includes(i.tipo) && i.verbo === 'Decidir');
/* a função ainda não chegou ao banco: é diferente de o banco não responder */
const caixaFaltaFuncao = e => !!e && /PGRST202|42883|find the function|does not exist/i.test(`${e.code || ''} ${e.message || ''}`);
/* duas telas pedindo ao mesmo tempo leem uma vez só */
let caixaLendo = null;
const lerCaixa = () => caixaLendo ||= caixaLer().finally(() => { caixaLendo = null; });
/* o que a lista mostra, em texto: serve para saber se mudou */
const caixaMarca = () => JSON.stringify([!!state.caixaErro, (state.caixa || []).map(i => [i.id, i.titulo, i.detalhe, i.verbo, i.vence_em, i.atrasado, i.href]), !!state.caixa]);
async function caixaLer(){
  const eu = state.perfil?.registro; if (!eu) return [];
  const r = await sb.rpc('caixa_minha').then(x => x, e => ({ error:e || {} }));
  const itens = !r.error && Array.isArray(r.data?.itens) ? r.data.itens : await caixaDeAntes();
  if (state.perfil?.registro !== eu) return [];   /* a conta mudou enquanto a resposta vinha */
  const antes = caixaMarca();
  /* sem resposta do banco, a tela diz que não leu, em vez de "tudo em dia" */
  state.caixaErro = r.error && !caixaFaltaFuncao(r.error) ? r.error : null;
  state.caixaEm = Date.now(); state.caixaDe = eu;
  state.caixa = itens.sort((a, b) => (b.atrasado || 0) - (a.atrasado || 0) || (b.peso || 0) - (a.peso || 0) || String(a.vence_em || '9').slice(0, 16).localeCompare(String(b.vence_em || '9').slice(0, 16)) || String(a.titulo).localeCompare(String(b.titulo)) || String(a.ref ?? a.id).localeCompare(String(b.ref ?? b.id)));
  if (!state.caixaErro || itens.length) contar({ decidir: itens.filter(caixaDecide).length, fazer: itens.filter(i => !caixaDecide(i)).length });
  /* quem mostra a lista se redesenha: o Início, a Caixa */
  if (caixaMarca() !== antes) document.dispatchEvent(new CustomEvent('caixa', { detail:state.caixa }));
  return state.caixa;
}
/* O número do menu em qualquer tela, sem disputar a primeira pintura: espera
   a folga do navegador e só lê se ninguém leu há pouco. */
function caixaEmDia(idade = 10e3){
  const vez = () => { const eu = state.perfil?.registro; if (!eu || state.restrito || caixaLendo || (state.caixaDe === eu && Date.now() - state.caixaEm < idade)) return; lerCaixa().catch(() => {}); };
  window.requestIdleCallback ? requestIdleCallback(vez, { timeout:4000 }) : setTimeout(vez, 1200);
}
/* quem volta à aba, ou anda pelo portal, vê o número de agora */
document.addEventListener('visibilitychange', () => { if (document.hidden || !state.caixaEm || Date.now() - state.caixaEm < 2 * 60e3) return; caixaEmDia(2 * 60e3); carregarNotificacoes(); });
window.addEventListener('hashchange', () => { if (state.caixaEm) caixaEmDia(60e3); });
async function caixaDeAntes(){
  const conta = nome => sb.rpc(nome).then(r => r.error ? 0 : (Number(r.data) || 0), () => 0);
  const eu = state.perfil.registro, hoje = hojeISO();
  const [ev, cf, ac, tf] = await Promise.all([conta('eventos_ext_pendentes'), conta('cofre_pendencias'), conta('aacc_pendentes'),
    lerMinhasTarefas(eu).then(x => x.data || [], () => []), state.treMeusPronto || Promise.resolve()]);
  const pl = (n, um, varios) => n === 1 ? um : `${n} ${varios}`;
  return [
    ev && { id:'evento', tipo:'evento', verbo:'Decidir', titulo:pl(ev, '1 evento para aprovar', 'eventos para aprovar'), detalhe:'Participação da equipe', href:'#/servicos/eventos/aprovar', peso:60 },
    ac && { id:'aacc', tipo:'aacc', verbo:'Decidir', titulo:pl(ac, '1 aproveitamento para decidir', 'aproveitamentos para decidir'), detalhe:'Relatório de AACC', href:'#/servicos/aproveitamento/aprovar', peso:60 },
    cf && { id:'cofre', tipo:'cofre', verbo:'Trocar', titulo:pl(cf, '1 senha do cofre para trocar', 'senhas do cofre para trocar'), detalhe:'Troca periódica', href:'#/acessos/cofre', peso:70 },
    ...(state.treMeus || []).filter(t => t.obrigatorio && t.situacao !== 'concluido').map(t => ({ id:'tre-' + t.codigo, tipo:'treinamento', verbo:t.situacao === 'andamento' ? 'Continuar' : 'Começar',
      titulo:t.titulo, detalhe:'Treinamento obrigatório', href:'#/treinamentos/' + t.codigo, peso:40 })),
    ...tf.filter(t => t.status !== 'backlog').map(t => { const pz = t.prazo ? String(t.prazo).slice(0, 10) : null;
      return { id:'atv-' + t.id, tipo:'tarefa', verbo:'Abrir', titulo:t.titulo, detalhe:`${t.codigo}, ${(STATUS_TAREFA[t.status] || t.status).toLowerCase()}`, vence_em:pz, atrasado:!!pz && pz < hoje,
        href:'#/atividades/card/' + encodeURIComponent(t.codigo), peso:{ urgente:55, alta:45, media:30 }[t.prioridade] || 20 }; })
  ].filter(Boolean);
}
/* uma linha da caixa: quem ou o quê, o assunto, quando e o verbo */
const linhaCaixa = i => UI.item({ href:i.href, iconeHtml: i.de ? UI.retrato(i.de) : UI.quadro(CAIXA_ICONE[i.tipo] || 'caixa'),
  titulo:i.titulo, detalhe:i.detalhe, dados:{ 'data-tipo':i.tipo, 'data-id':i.id },
  fimHtml:`${i.vence_em ? `<span class="${i.atrasado ? 'cx-atraso' : ''}">${esc(UI.prazo(i.vence_em))}</span>` : i.desde ? `<span>${esc(UI.quando(i.desde))}</span>` : ''}<span class="cx-verbo">${esc(i.verbo || 'Abrir')}</span>${UI.ic('ir', 'n-seta')}` });
