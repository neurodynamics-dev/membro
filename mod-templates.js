/* ============================================================
   #/dev/templates: as telas-modelo, montadas com a biblioteca (UI.*, NRO.*).
   Fora do menu, só admin. Para uma tela nova: ache aqui a que tem a mesma
   forma, copie a composição e troque os dados. Nenhum CSS é daqui.
   As pessoas e os números são fictícios.
   ============================================================ */
const TPL_SECOES = [['', 'Lista'], ['objeto', 'Objeto'], ['fluxo', 'Formulário'], ['painel', 'Painel'], ['leitura', 'Leitura'], ['ajustes', 'Ajustes'], ['trabalho', 'Quadro'], ['estados', 'Estados']];
const tplNav = atual => UI.secoes(TPL_SECOES.map(([k, l]) => [k, l, '#/dev/templates' + (k ? '/' + k : '')]), atual, 'Telas-modelo');
const TPL_PESSOAS = [['004', 'Ana Figueiredo', 'Engenharia', 'Gerente de projeto', 'Ativo'], ['011', 'Bruno Tavares', 'Pesquisa', 'Pesquisador', 'Ativo'], ['017', 'Carla Mendonça', 'Engenharia', 'Desenvolvedora', 'Em pausa']]
  .map(([registro, nome, departamento, cargo, situacao]) => ({ registro, nome, departamento, cargo, situacao }));
const tplSituacao = p => UI.estado(p.situacao === 'Ativo' ? 'aprovado' : 'espera', p.situacao);

/* #/dev/templates[/<seção>]: a rota é dev, o sub é "templates", o sub2 a seção */
function pageDevTemplates(sub, sub2){
  if (sub !== 'templates'){ location.hash = '#/dev/templates'; return; }
  const k = sub2 || '';
  const [topo, corpo, depois] = ({ '':tplLista, objeto:tplObjeto, fluxo:tplFluxo, painel:tplPainel, leitura:tplLeitura, ajustes:tplAjustes, trabalho:tplTrabalho, estados:tplEstados }[k] || tplLista)();
  $('#main').innerHTML = UI.cab(topo) + tplNav(k) + corpo;
  depois?.();
}

function tplLista(){
  return [{ titulo:'Quadro de pessoal', guia:'3 pessoas, 1 em pausa.', acoes:[`<button type="button" class="btn solid">${UI.ic('mais')}Novo membro</button>`] },
    UI.tabela({ id:'tpl-pessoas', rotulo:'Pessoas', linhas:TPL_PESSOAS, chave:p => p.registro, conta:['pessoa', 'pessoas'], ordem:['nome', 1], lembrar:false, nomeDe:p => p.nome, href:() => '#/dev/templates/objeto',
      busca:{ exemplo:'Nome, cargo ou registro', texto:p => Object.values(p).join(' ') }, filtros:[{ chave:'situacao', nome:'Situação', opcoes:[['Ativo', 'Ativos'], ['Em pausa', 'Em pausa']], valor:p => p.situacao }],
      colunas:[{ chave:'nome', nome:'Pessoa', valor:p => p.nome, html:p => UI.pessoa({ nome:p.nome, registro:p.registro }) }, { chave:'departamento', nome:'Departamento', valor:p => p.departamento },
        { chave:'cargo', nome:'Cargo', valor:p => p.cargo }, { chave:'situacao', nome:'Situação', valor:p => p.situacao, html:tplSituacao }], vazio:'Nenhuma pessoa com esse filtro.' })];
}

function tplObjeto(){
  return [{ titulo:'Ana Figueiredo', voltar:['Quadro de pessoal', '#/dev/templates'], meta:['<span class="n-cod">004</span>', UI.estado('aprovado', 'Ativo'), 'Engenharia, gerente de projeto'],
      acoes:['<button type="button" class="btn ghost">Declaração</button>', '<button type="button" class="btn solid">Editar ficha</button>'] },
    `<div class="n-objeto"><div class="tpl-principal">${UI.secao({ titulo:'Ocorrências', acaoHtml:'<button type="button" class="btn ghost mini">Registrar</button>', corpoHtml:UI.vazio({ titulo:'Nenhuma ocorrência neste ano.' }) })}
      ${UI.secao({ titulo:'Histórico', corpoHtml:UI.tempo([{ autor:{ nome:'Bruno Tavares' }, textoHtml:'registrou a entrada', quando:'2025-02-03T09:10:00-03:00', icone:'pessoa-mais' }, { autor:{ nome:'Ana Figueiredo' }, textoHtml:'atualizou o endereço', quando:'2025-03-12T14:32:00-03:00', icone:'editar' }]) })}</div>
     <aside class="n-lateral">${UI.pares([['Entrada', '03/02/2025'], ['Departamento', 'Engenharia'], ['Gestor', '<a href="#/dev/templates/objeto">Bruno Tavares</a>'], ['E-mail', 'ana@neurodynamics.dev']])}</aside></div>`];
}

function tplFluxo(){
  return [{ titulo:'Reporte semanal', voltar:['Reportes', '#/dev/templates'], guia:'Semana de 06/10, prazo em 1 dia.' },
    `<div class="n-coluna tpl-f">${UI.secao({ corpoHtml:UI.caminho([{ nome:'Apontamentos', situacao:'agora' }, { nome:'Escalonamentos', situacao:'falta' }, { nome:'Revisão e envio', situacao:'falta' }], 'Etapas do reporte') })}
     ${UI.secao({ titulo:'Carla Mendonça', corpoHtml:UI.opcoes({ nome:'tpl-as', rotulo:'Assiduidade', valor:'i', info:'Duas semanas seguidas insuficientes abrem uma conversa com a liderança.', itens:[{ valor:'s', nome:'Suficiente' }, { valor:'i', nome:'Insuficiente' }] })
       + UI.campo({ id:'tpl-j', rotulo:'Justificativa', linhas:3, exemplo:'Duas faltas sem aviso na semana.' }) })}
     <div class="n-decisao"><p role="status">Salvo às 14:32</p><button type="button" class="btn ghost">Salvar rascunho</button><button type="button" class="btn solid">Continuar</button></div></div>`];
}

function tplPainel(){
  return [{ titulo:'Presença' }, `<div class="n-widgets">
    ${UI.widget({ titulo:'Agora', tam:'w12', corpoHtml:UI.metricas([['14', 'no LABBIO', { un:'de 40' }], ['09:12', 'chegada média', { sub:'Nesta semana' }], ['12', 'dias seguidos', { sub:'Maior sequência' }]]) })}
    ${UI.widget({ titulo:'Chegadas por dia', tam:'w7', corpoHtml:UI.colunas({ rotulo:'Chegadas por dia', pontos:['Seg', 'Ter', 'Qua', 'Qui', 'Sex'], series:[{ nome:'Pessoas', valores:[18, 21, 16, 24, 14] }] }) })}
    ${UI.widget({ titulo:'Presentes', tam:'w5', corpoHtml:UI.lista(TPL_PESSOAS.map(p => UI.item({ iconeHtml:UI.retrato({ nome:p.nome, registro:p.registro }), titulo:p.nome, detalhe:p.cargo }))) })}</div>`];
}

function tplLeitura(){
  const artigo = (autor, quando, titulo, texto) => UI.secao({ titulo, corpoHtml:`<p class="n-ajuda">${autor}, ${quando}</p><p>${texto}</p>` });
  return [{ titulo:'Publicações' }, `<div class="n-coluna tpl-leitura">${artigo('Bruno Tavares', '10 de outubro', 'Bancada de testes da órtese montada', 'A primeira rodada de medições sai na sexta.')}${artigo('Ana Figueiredo', '8 de outubro', 'Três pessoas chegaram ao time', 'Boas-vindas a Carla, Diego e Sofia.')}
    <button type="button" class="btn ghost">Carregar mais</button></div>`];
}

function tplAjustes(){
  const ajuste = (titulo, info, controle) => `<div class="n-ajuste"><div><h3>${esc(titulo)}${UI.info(info, `Sobre ${titulo}`)}</h3></div><div>${controle}</div></div>`;
  return [{ titulo:'Configurações da agenda' }, `<div class="n-ajustes">${ajuste('Início da semana', '', UI.escolhas({ nome:'tpl-sem', rotulo:'Início da semana', itens:[['s', 'Segunda'], ['d', 'Domingo']], valor:'s' }))}
    ${ajuste('Lembrete padrão', 'Vale para eventos novos. Cada evento pode mudar o seu.', '<select aria-label="Antecedência do lembrete"><option>15 minutos</option><option>1 hora</option></select>')}</div>
    <div class="n-acoes"><button type="button" class="btn solid">Salvar</button></div>`];
}

function tplTrabalho(){
  const cartoes = [['a', 'fazer', 'Desenhar o suporte do sensor', 'Ana Figueiredo'], ['b', 'fazer', 'Revisar o protocolo de medição', 'Bruno Tavares'], ['c', 'fazendo', 'Montar a bancada', 'Carla Mendonça'], ['d', 'feito', 'Comprar os eletrodos', 'Ana Figueiredo']]
    .map(([id, coluna, titulo, pessoa]) => ({ id, coluna, titulo, pessoa }));
  return [{ titulo:'Órteses', guia:'3 abertas, 1 concluída.', acoes:[`<button type="button" class="btn solid">${UI.ic('mais')}Nova atividade</button>`] }, '<div id="tpl-quadro"></div>',
    () => NRO.quadro($('#tpl-quadro'), { id:'tpl-quadro', rotulo:'Órteses', cartoes, chave:c => c.id, coluna:c => c.coluna, barra:false, colunas:[{ chave:'fazer', nome:'A fazer', estado:'aberto' }, { chave:'fazendo', nome:'Fazendo', estado:'andamento' }, { chave:'feito', nome:'Concluída', estado:'aprovado' }],
      cartao:c => ({ titulo:c.titulo, href:'#/dev/templates/trabalho', pessoas:[{ nome:c.pessoa }] }), podeMover:() => true, aoMover:async (c, { coluna }) => { c.coluna = coluna; return true; } })];
}

function tplEstados(){
  return [{ titulo:'Estados de tela' }, UI.secao({ titulo:'Carregando', corpoHtml:UI.esqueleto(3) })
    + UI.secao({ titulo:'Vazio', corpoHtml:UI.vazio({ titulo:'Nenhuma atividade com esse filtro.', acaoHtml:'<button type="button" class="btn ghost">Limpar filtros</button>' }) })
    + UI.secao({ titulo:'Erro', corpoHtml:UI.nota('erro', '<b>Os arquivos não carregaram.</b><p>Confira a conexão e tente de novo.</p><div class="n-acoes"><button type="button" class="btn ghost">Tentar de novo</button></div>') })];
}
