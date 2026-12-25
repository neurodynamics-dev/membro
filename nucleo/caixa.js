/* ============================================================
   A CAIXA: os dados
   Tudo que espera a pessoa, numa lista só. O banco responde por
   caixa_minha() (3.0.0); sem ela, a lista se monta com o que as telas de
   antes já sabiam, para nada sumir enquanto a migração não chega.
   Cada item: { id, tipo, verbo, titulo, detalhe, de, desde, vence_em,
   atrasado, href, acao, peso }.
   ============================================================ */
const CAIXA_DECIDIR = ['pedido', 'revisao_arquivo', 'revisao_acesso', 'evento', 'aacc', 'patrimonio'];
const CAIXA_ICONE = { pedido:'pedido', concessao:'acessos', tarefa:'atividades', revisao_arquivo:'documento', revisao_acesso:'acessos', evento:'agenda', aacc:'treinamento', cofre:'cofre',
  treinamento:'treinamento', patrimonio:'patrimonio', reporte:'documento', recadastro:'pessoa', termo:'assinatura', jornada:'pessoas', acesso_vencendo:'relogio', convite:'agenda', foto:'pessoa' };
const caixaDecide = i => CAIXA_DECIDIR.includes(i.tipo);
async function lerCaixa(){
  if (!state.perfil?.registro) return [];
  const r = await sb.rpc('caixa_minha').then(x => x, () => ({ error:true }));
  const itens = !r.error && Array.isArray(r.data?.itens) ? r.data.itens : await caixaDeAntes();
  state.caixa = itens.sort((a, b) => (b.atrasado || 0) - (a.atrasado || 0) || (b.peso || 0) - (a.peso || 0) || String(a.vence_em || '9').localeCompare(String(b.vence_em || '9')));
  contar({ decidir: itens.filter(caixaDecide).length, fazer: itens.filter(i => !caixaDecide(i)).length });
  return state.caixa;
}
async function caixaDeAntes(){
  const conta = nome => sb.rpc(nome).then(r => r.error ? 0 : (Number(r.data) || 0), () => 0);
  const eu = state.perfil.registro, hoje = hojeISO();
  const [ev, cf, ac, tf] = await Promise.all([conta('eventos_ext_pendentes'), conta('cofre_pendencias'), conta('aacc_pendentes'),
    lerMinhasTarefas(eu).then(x => x.data || [], () => []), state.treMeusPronto || Promise.resolve()]);
  const pl = (n, um, varios) => n === 1 ? um : `${n} ${varios}`;
  return [
    ev && { id:'evento', tipo:'evento', verbo:'Decidir', titulo:pl(ev, 'Um evento aguarda aprovação', 'eventos aguardam aprovação'), detalhe:'Registro de participação da equipe', href:'#/servicos/eventos/aprovar', peso:60 },
    ac && { id:'aacc', tipo:'aacc', verbo:'Decidir', titulo:pl(ac, 'Um pedido de aproveitamento aguarda a sua decisão', 'pedidos de aproveitamento aguardam a sua decisão'), detalhe:'Relatório de AACC, na etapa do seu grupo', href:'#/servicos/aproveitamento/aprovar', peso:60 },
    cf && { id:'cofre', tipo:'cofre', verbo:'Trocar', titulo:pl(cf, 'Uma senha do cofre para trocar', 'senhas do cofre para trocar'), detalhe:'Prazo vencido, a vencer ou exposta por quem saiu', href:'#/acessos/cofre', peso:70 },
    ...(state.treMeus || []).filter(t => t.obrigatorio && t.situacao !== 'concluido').map(t => ({ id:'tre-' + t.codigo, tipo:'treinamento', verbo:t.situacao === 'andamento' ? 'Continuar' : 'Começar',
      titulo:t.titulo, detalhe:'Treinamento obrigatório', href:'#/treinamentos/' + t.codigo, peso:40 })),
    ...tf.filter(t => t.status !== 'backlog').map(t => { const pz = t.prazo ? String(t.prazo).slice(0, 10) : null;
      return { id:'atv-' + t.id, tipo:'tarefa', verbo:'Abrir', titulo:t.titulo, detalhe:`${t.codigo}, ${(STATUS_TAREFA[t.status] || t.status).toLowerCase()}`, vence_em:pz, atrasado:!!pz && pz < hoje,
        href:'#/atividades/card/' + encodeURIComponent(t.codigo), peso:{ urgente:55, alta:45, media:30 }[t.prioridade] || 20 }; })
  ].filter(Boolean);
}
/* uma linha da caixa: quem ou o quê, o assunto, quando e o verbo */
const linhaCaixa = i => UI.item({ href:i.href, iconeHtml: i.de ? UI.retrato(i.de) : `<span class="cx-ic">${UI.ic(CAIXA_ICONE[i.tipo] || 'caixa')}</span>`,
  titulo:i.titulo, detalhe:i.detalhe, dados:{ 'data-tipo':i.tipo, 'data-id':i.id },
  fimHtml:`${i.vence_em ? `<span class="${i.atrasado ? 'cx-atraso' : ''}">${esc(UI.prazo(i.vence_em))}</span>` : i.desde ? `<span>${esc(UI.quando(i.desde))}</span>` : ''}<span class="cx-verbo">${esc(i.verbo || 'Abrir')}</span>${UI.ic('ir', 'n-seta')}` });
