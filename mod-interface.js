/* ============================================================
   A BIBLIOTECA DE INTERFACE, VIVA (3.0.0)
   #/interface[/<parte>]: cada bloco desenhado pelo próprio código que
   o portal usa, com o trecho para copiar. Não é uma cópia da
   biblioteca: se um bloco mudar, esta página muda junto.
   ============================================================ */
const IF_PARTES = [['', 'Regras', '#/interface'], ['texto', 'Texto', '#/interface/texto'], ['cor', 'Cor', '#/interface/cor'], ['icones', 'Ícones e estados', '#/interface/icones'],
  ['blocos', 'Blocos', '#/interface/blocos'], ['padroes', 'Padrões', '#/interface/padroes'], ['graficos', 'Gráficos', '#/interface/graficos']];
const ifGente = () => (state.membros || []).slice(0, 5);
/* um exemplo: o nome com o uso no (i), o botão que copia o código e o resultado ao lado */
const ifMeta = { id:'if-a', nome:'Entregas no prazo', valor:82, un:'%', sentido:'mais', antes:75, quando:'novembro', ate:100, metas:[{ chave:'equipe', nome:'Melhores 10% da equipe', valor:80 }], serie:[64, 58, 71, 75, 82].map((valor, k) => ({ rotulo:['ago', 'set', 'out', 'nov', 'dez'][k], longo:['Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'][k], valor })) };
function ifExemplo(titulo, quando, html, codigo){
  return `<section class="n-secao if-ex"><div class="if-ex-tx"><div class="n-tit"><h3>${esc(titulo)}</h3>${UI.info(quando, `Uso: ${titulo}`)}</div>${codigo ? `<button type="button" class="btn mini ghost" onclick="ifCopiar(this)" data-codigo="${esc(codigo)}">Copiar código</button>` : ''}</div>
    <div class="if-ex-mostra">${html}</div></section>`;
}
async function ifCopiar(bt){
  try { await navigator.clipboard.writeText(bt.dataset.codigo); toast('Código copiado.'); } catch(e){ toast('Cópia bloqueada pelo navegador.', true); }
}
function pageInterface(parte = ''){
  const atual = IF_PARTES.some(p => p[0] === parte) ? parte : '';
  $('#main').innerHTML = UI.cab({ titulo:'Interface', info:'Os blocos do SOMA, do Projects e das próximas plataformas. Cada exemplo é desenhado pelo mesmo código que as telas usam.' })
    + UI.secoes(IF_PARTES, atual, 'Partes da biblioteca') + `<div class="if">${{ '':ifRegras, texto:ifTexto, cor:ifCor, icones:ifIcones, blocos:ifBlocos, padroes:ifPadroes, graficos:ifGraficos }[atual]()}</div>`;
  if ($('#if-escala')) ifEscala();
}
function ifEscala(){
  const h = [[540, 'completa', ['Ana', 'Bruno'], ''], [600, 'parcial', ['Ana'], 'Falta 1'], [660, 'vazia', [], ''], [720, 'livre', [], '']];
  NRO.escala($('#if-escala'), { rotulo:'Escala de exemplo', colunas:[{ chave:'a', nome:'Estande A' }, { chave:'b', nome:'Estande B' }],
    casas:['a', 'b'].flatMap((c, i) => h.map(([de], j) => { const [, nivel, nomes, nota] = h[(j + i) % 4];
      return { chave:`${c}${de}`, coluna:c, de, ate:de + 60, nivel, nomes, nota, minha:!i && !j, texto:`Estande ${c.toUpperCase()}, ${minHHMM(de)}` }; })), aoEscolher:() => {} });
}

/* ---------- regras ---------- */
function ifRegras(){
  const r = [
    ['Superfície por assunto', 'Folha clara sobre a mesa, com recortes para os grupos. Nunca uma folha dentro de outra.'],
    ['Espaço constante', 'Doze pixels entre duas superfícies. Na mesma fileira, mesma altura e bordas alinhadas.'],
    ['Cor por assunto', 'Agenda em Íon, atividades em Retina, pessoas em Neuron, acessos em Nexo, no quadro do ícone.'],
    ['Cortex age, Axon aponta', 'Cortex no botão principal e na etapa atual. Axon no link, no item aberto e no dia de hoje.'],
    ['Synapse chama', 'O número do que espera, o agora e o botão que confirma.'],
    ['Luz única por tela', 'A área verde com meio-tom guarda o que mais importa. Lista e formulário ficam sem ela.'],
    ['Luz acompanha, não informa', 'Pintura atrás de avisos e widgets, na cor do assunto, com o número ou o nome sempre escrito.'],
    ['Quatro cantos', '14 px na folha, 10 no recorte, 8 no botão, 5 na etiqueta. Pílula só na escolha múltipla.'],
    ['Onda com a conta', 'Mostra quanto já andou de um total, com a conta escrita ao lado. Sem total, sem onda.'],
    ['Cheio aconteceu, hachurado falta', 'Vale para etapa, previsão e reserva.'],
    ['Estado com responsável', 'Todo estado traz com quem está e desde quando. "Em análise" sozinho não basta.'],
    ['Título é o nome', 'O nome da coisa ou o ato, sem artigo e sem pergunta: "Solicitar acesso", "Pendências".'],
    ['Guia com número ou prazo', 'A linha sob o título só existe com um fato que muda. Frase igual todo dia sai.'],
    ['Explicação no (i)', 'Regra ou consequência que não se vê, em até duas frases. O resto sai da tela.'],
    ['Próximo passo no botão', 'Vazio em uma linha. Erro com a correção. O que fazer agora é um botão.']];
  return `<ol class="if-regras">${r.map(([t, d]) => `<li><h2>${esc(t)}</h2><p>${esc(d)}</p></li>`).join('')}</ol>`;
}

/* ---------- texto ---------- */
function ifTexto(){
  const par = `Solicitação aprovada por Bruno Tavares hoje, às 14:32. Falta a equipe de pessoal liberar o repositório, com prazo de um dia útil. O aviso chega quando o acesso estiver ativo.`;
  const am = (id, nome, nota, fam, peso, forte) => `<article class="if-letra" style="--if-f:${fam};--if-p:${peso};--if-n:${forte}"><header><h3>${nome}</h3><p>${nota}</p></header>
      <p class="corpo">${par}</p><ul><li><b>Escrita no repositório firmware</b><span>Vence em 30 de junho</span></li><li><b>Pasta de ensaios clínicos</b><span>Leitura, sem vencimento</span></li></ul>
      <button type="button" class="btn ${NRO_textoAtual() === id ? 'solid' : 'ghost'}" onclick="NRO.texto('${id}');pageInterface('texto')" aria-pressed="${NRO_textoAtual() === id}">${NRO_textoAtual() === id ? 'Em uso' : 'Usar'}</button></article>`;
  const esc_ = [['--t-capa', 'Número da luz', 'if-num', '14:30'], ['--t-1', 'Título da tela', '', 'Sistemas'], ['--t-2', 'Número e título menor', '', 'Acesso de escrita'], ['--t-3', 'Seção', '', 'Pendências'], ['--t-4', 'Bloco', '', 'Quem tem acesso'], ['--t-guia', 'Guia', 'txt', '5 pendências, 1 vence hoje.'], ['--t-base', 'Texto', 'txt', 'Com Bruno desde ontem.'], ['--t-menor', 'Apoio', 'txt', 'vence em 30 de junho'], ['--t-nota', 'Nota', 'txt', 'há 12 min']];
  return `${ifSec('Fonte do texto', 'A troca vale na hora, só neste navegador.')}
      <div class="if-letras">${am('', 'Instrument Sans', 'Mais aberta, contrasta com os títulos', "'Instrument Sans'", 400, 600)}${am('archivo', 'Archivo leve', 'Uma família só, mais técnica e compacta', "'Archivo'", 350, 550)}</div></section>
    ${ifSec('Escala')}<div class="if-escala">${esc_.map(([v, n, c, t]) => `<div><span class="if-n">${n}</span><span class="${c}" style="font-size:var(${v})">${esc(t)}</span></div>`).join('')}</div></section>`;
}
/* o começo de uma seção: título e, se houver regra, o (i) */
const ifSec = (t, sobre) => `<section class="n-secao if-sec"><div class="n-secao-topo"><div class="n-tit"><h2>${t}</h2>${UI.info(sobre, `Sobre ${t}`)}</div></div>`;
const NRO_textoAtual = () => document.documentElement.dataset.texto || '';

/* ---------- cor ---------- */
function ifCor(){
  const g = (t, d, l) => `${ifSec(t, d)}<div class="if-cores">${l.map(([v, n, q]) => `<div><span style="background:var(${v})"></span><b>${n}</b><small>${q}</small><code class="n-cod">${v}</code></div>`).join('')}</div></section>`;
  const fams = [['ion', 'Íon', 'Agenda, projetos'], ['retina', 'Retina', 'Atividades'], ['cortex', 'Cortex', 'Solicitações'], ['neuron', 'Neuron', 'Pessoas'], ['nexo', 'Nexo', 'Acessos'], ['lumen', 'Lúmen', 'Cofre, prazos'], ['dendrito', 'Dendrito', 'Treinamentos'], ['glia', 'Glia', 'Documentos'], ['ritmo', 'Ritmo', 'Patrimônio, LABBIO'], ['plexo', 'Plexo', 'Publicações, marca'], ['iris', 'Íris', 'Agentes, seleção'], ['impulso', 'Impulso', 'Alerta']];
  return g('Planos', 'Trocam juntos entre claro e escuro. Use o nome, nunca o valor.', [['--fundo', 'Mesa', 'A página inteira'], ['--superficie', 'Superfície', 'Um assunto'], ['--miolo', 'Miolo', 'Um grupo dentro dele'], ['--camada', 'Camada', 'Janela, folha lateral, menu']])
    + g('Cor por função', 'No tema escuro muda o tom, não a função.', [['--marca', 'Marca', 'Botão principal, etapa atual'], ['--acento', 'Acento', 'Link, item aberto, hoje'], ['--acento-fundo', 'Fundo de acento', 'O dia de hoje, a escolha marcada'], ['--destaque', 'Synapse', 'O que espera, o agora, confirmar']])
    + `${ifSec('Famílias', 'Fundo claro com o tom escuro da mesma família. No tema escuro, o contrário.')}<div class="if-fams">${fams.map(([k, n, q]) => `<div class="tom-${k}"><i></i><span><b>${n}</b><small>${q}</small></span></div>`).join('')}</div></section>`
    + g('Situação', 'Sempre junto de uma palavra: cor sozinha não informa.', [['--ok', 'Certo', 'Concedido, em dia'], ['--atencao', 'Atenção', 'Vence logo, aguardando'], ['--erro', 'Problema', 'Venceu, recusado, falhou'], ['--info', 'Em curso', 'Em andamento']])
    + `${ifSec('Mesa', 'Pia é a mesa da marca, Medula é mais quente. A troca vale na hora, só neste navegador.')}<div class="n-acoes">${[['', 'Pia'], ['medula', 'Medula']].map(([v, n]) => { const on = (document.documentElement.dataset.base || '') === v; return `<button type="button" class="btn ${on ? 'solid' : 'ghost'}" aria-pressed="${on}" onclick="NRO.base('${v}');pageInterface('cor')">${n}</button>`; }).join('')}</div></section>`;
}

/* ---------- ícones ---------- */
function ifIcones(){
  const nomes = Object.keys(window.NRO_ICONES || {}).sort((a, b) => a.localeCompare(b, 'pt-BR')), est = Object.keys(window.NRO_ESTADOS || {});
  const rot = { rascunho:'Rascunho', aberto:'Aberto', andamento:'Em andamento', andamento1:'Um quarto', andamento2:'Metade', andamento3:'Quase lá', espera:'Com Bruno', aprovado:'Aprovado', recusado:'Recusado', cancelado:'Cancelado', vencido:'Vencido' };
  return `${ifSec('Estados', 'A marca se enche conforme o andamento. A palavra diz com quem está.')}<div class="if-estados">${est.map(e => UI.estado(e, rot[e] || e)).join('')}</div></section>
    ${ifSec('Ícones', 'Um desenho por ideia, junto de uma palavra. Sozinho, só em botão com nome para leitor de tela.')}
      <div class="if-busca"><label class="sr" for="if-q">Procurar ícone</label><input id="if-q" type="search" placeholder="Procurar entre ${nomes.length}" oninput="ifFiltrar(this.value)"></div>
      <div class="if-icones" id="if-icones">${nomes.map(n => `<button type="button" data-n="${esc(n)}" data-codigo="${esc(`UI.ic('${n}')`)}" onclick="ifCopiar(this)">${UI.ic(n, 'g')}<span>${esc(n)}</span></button>`).join('')}</div></section>`;
}
function ifFiltrar(q){ const t = norm(q).trim(); document.querySelectorAll('#if-icones [data-n]').forEach(b => b.hidden = !!t && !norm(b.dataset.n).includes(t)); }

/* ---------- blocos ---------- */
function ifBlocos(){
  const [a, b] = ifGente(), am = new Date(Date.now() + 864e5).toISOString();
  return [
    ifExemplo('Botão', 'Um cheio por tela. Synapse só no ato que decide.', `<div class="n-acoes"><button class="btn solid">Enviar solicitação</button><button class="btn ghost">Salvar rascunho</button><button class="btn">Cancelar</button><button class="btn perigo">Revogar acesso</button><button class="btn confirma">Aprovar</button></div>`, `<button class="btn solid">Enviar solicitação</button>\n<button class="btn confirma">Aprovar</button>`),
    ifExemplo('Informação no (i)', 'Regra ou consequência que não se vê, em até duas frases. Abre com o mouse, o foco e o toque.', UI.cab({ titulo:'Solicitar acesso', info:'Sistema crítico exige duas aprovações.' }) + UI.secao({ titulo:'Sistemas', info:'Só entram os sistemas do seu grupo.', solta:true, corpoHtml:UI.lista([UI.item({ titulo:'GitHub', detalhe:'Escrita, até 30 de junho' })]) }) + `<div class="n-tit"><b>Vencimentos</b>${UI.info('Acesso vencido é revogado no dia seguinte.', 'Sobre os vencimentos')}</div>`, `UI.cab({ titulo:'Solicitar acesso', info:'Sistema crítico exige duas aprovações.' })\nUI.secao({ titulo:'Sistemas', info, corpoHtml })\n<div class="n-tit"><h3>Vencimentos</h3>\${UI.info(texto, 'Sobre os vencimentos')}</div>`),
    ifExemplo('Linha sob o título', 'Só com número, prazo ou com quem está. Sem fato, sem linha.', UI.cab({ titulo:'Solicitações', guia:'7 para decidir, 1 fora do prazo.' }), `UI.cab({ titulo:'Solicitações', guia:'7 para decidir, 1 fora do prazo.' })`),
    ifExemplo('Campo', 'Rótulo sempre à vista, formato no exemplo, regra no (i) e erro com a correção.', UI.campo({ id:'if-c1', rotulo:'Motivo', linhas:3, exemplo:'Corrigir o driver do encoder', info:'Visível para quem decide e no histórico da solicitação.' }) + UI.campo({ id:'if-c2', rotulo:'Vencimento', tipo:'date', opcional:true, info:'Em branco, vale o prazo máximo do sistema.' }), `UI.campo({ id:'motivo', rotulo:'Motivo', linhas:3, exemplo:'Corrigir o driver do encoder', info:'Visível para quem decide.' })\nUI.erroNoCampo('motivo', 'Informe o motivo.')`),
    ifExemplo('Opções', 'Quando o detalhe distingue uma escolha da outra. Sem detalhe, use a escolha rápida.', UI.opcoes({ nome:'if-n', rotulo:'Nível', info:'O nível pode mudar depois, em uma nova solicitação.', valor:'l', itens:[{ valor:'l', nome:'Leitura', detalhe:'Ver e baixar', fim:'na hora' }, { valor:'e', nome:'Escrita', detalhe:'Alterar arquivos e abrir revisões', fim:'até 1 dia' }] }) + UI.escolhas({ nome:'if-e', valor:'3', itens:[['1', '1 mês'], ['3', '3 meses'], ['6', '6 meses'], ['0', 'Sem prazo']] }), `UI.opcoes({ nome:'nivel', rotulo:'Nível', info, valor:'leitura', itens:[{ valor, nome, detalhe, fim }] })\nUI.escolhas({ nome:'prazo', valor:'3', itens:[['1','1 mês'],['3','3 meses']] })`),
    ifExemplo('Linha e lista', 'A linha inteira leva ao destino. À direita, prazo ou situação.', UI.lista([UI.item({ href:'#/interface/blocos', iconeHtml:UI.retrato(a), titulo:'Escrita no repositório firmware', detalhe:a?.nome || 'Ana', fimHtml:`<span>${esc(UI.prazo(am))}</span>${UI.ic('ir', 'n-seta')}` }), UI.item({ href:'#/interface/blocos', iconeHtml:UI.retrato(b), titulo:'Pasta de ensaios clínicos', detalhe:b?.nome || 'Bruno', fimHtml:`${UI.estado('espera', 'Com você')}${UI.ic('ir', 'n-seta')}` })]), `UI.lista([UI.item({ href, iconeHtml:UI.retrato(pessoa), titulo, detalhe, fimHtml:UI.estado('espera', 'Com você') })], UI.vazio({ titulo:'Nenhuma pendência.' }))`),
    ifExemplo('Galeria', 'De três a doze escolhas que precisam de mais que uma linha. O bloco inteiro é o link; as ações ficam dentro de cada uma.', UI.galeria([{ href:'#/interface', icone:'conversa', tom:'cortex', titulo:'Pesquisa mensal', detalhe:'Dezembro, vence sexta', fimHtml:UI.estado('espera', 'Pendente') }, { href:'#/interface', icone:'documento', tom:'ion', titulo:'Reporte', detalhe:'Semanal', fimHtml:UI.estado('aprovado', 'Enviado') }], { rotulo:'Ferramentas' }), `UI.galeria([{ href, icone, tom, titulo, detalhe, fimHtml }], { rotulo })`),
    ifExemplo('Seções e recorte', 'Seção muda de lugar e tem endereço. Recorte filtra a mesma lista.', UI.secoes([['a', 'Meus acessos', '#/interface/blocos'], ['b', 'Sistemas', '#/interface/blocos', 15], ['c', 'Revisões', '#/interface/blocos', 2]], 'a') + UI.recorte([['a', 'Todos'], ['b', 'Vencidos'], ['c', 'Sem responsável']], 'a', 'void'), `UI.secoes([['meus','Meus acessos','#/acessos'], ['sistemas','Sistemas','#/acessos/sistemas', 15]], 'meus')\nUI.recorte([['todos','Todos'],['vencidos','Vencidos']], 'todos', 'filtrar')`),
    ifExemplo('Pessoa', 'Foto, nome e grupo.', `<div class="n-acoes" style="gap:28px">${UI.pessoa(a)}${UI.pessoas(ifGente(), 3)}</div>`, `UI.pessoa(p)\nUI.pessoas(lista, 3)`),
    ifExemplo('Nota', 'Erro, prazo ou consequência que não se desfaz. Regra vai no (i).', UI.nota('atencao', '<b>Acesso vence amanhã.</b>') + UI.nota('erro', '<b>Solicitação não enviada.</b> Confira a conexão e tente de novo.'), `UI.nota('erro', '<b>Solicitação não enviada.</b> Confira a conexão e tente de novo.')`),
    ifExemplo('Números', 'Só quando o número muda uma decisão.', UI.metricas([['14', 'Aguardando decisão', { peHtml:UI.partes([[9, '', 'no prazo'], [3, 'erro', 'fora do prazo'], [2, 'falta', 'sem responsável']]) }], ['1', 'Tempo até conceder', { un:'dia', sub:'média de dezembro', peHtml:UI.riscos([3, 2, 4, 2, 3, 1, 2, 1, 1]) }], ['31', 'Contas com acesso', { un:'de 34' }]]), `UI.metricas([['14','Aguardando decisão'], ['3','Fora do prazo']])`),
    ifExemplo('Pares', 'Nome e valor, em ficha.', UI.pares([['Responsável', UI.pessoa(a, false, 'p')], ['Nível', 'Escrita'], ['Desde', UI.dataCurta(new Date())]]), `UI.pares([['Responsável', UI.pessoa(p)], ['Nível', 'Escrita']])`),
    ifExemplo('Vazio e carregando', 'Vazio em uma linha, com o próximo passo no botão. Esqueleto na forma do que vem.', UI.vazio({ titulo:'Nenhuma atividade aberta.', acaoHtml:'<button type="button" class="btn solid">Nova atividade</button>' }) + UI.esqueleto(2), `UI.vazio({ titulo:'Nenhuma atividade aberta.', acaoHtml })\nUI.esqueleto(4)`),
    ifExemplo('Camadas', 'Janela para confirmar, folha para abrir um item sem sair da lista, menu para as ações de uma linha.', `<div class="n-acoes"><button class="btn ghost" onclick="ifJanela()">Janela</button><button class="btn ghost" onclick="ifFolha()">Folha lateral</button><button class="btn ghost" onclick="ifMenu(this)">Menu</button><button class="btn ghost" onclick="toast('Acesso devolvido', false, { rotulo:'Desfazer', fazer:() => {} })">Recado</button></div>`, `await NRO.perguntar({ titulo, texto, botao:'Aprovar', confirma:true })\nNRO.folha({ titulo, corpoHtml, peHtml })\nNRO.menu(botao, [{ texto, icone, fazer }])\ntoast('Acesso devolvido', false, { rotulo:'Desfazer', fazer })`)
  ].join('') + (window.IF_MAIS || []).map(f => ifExemplo(...f())).join('');
}
const ifJanela = () => NRO.perguntar({ titulo:'Aprovar a solicitação de Bruno?', texto:'Escrita no repositório firmware, até 30 de junho.', botao:'Aprovar', confirma:true });
const ifFolha = () => NRO.folha({ titulo:'Escrita no repositório firmware', subtitulo:'Solicitação de Bruno, ontem', corpoHtml:ifCaminho() + UI.pares([['Motivo', 'Corrigir o driver do encoder da bancada 2'], ['Vence', '30 de junho']]), peHtml:'<button class="btn confirma" data-fecha="">Aprovar</button><button class="btn" data-fecha="">Solicitar informação</button>' });
const ifMenu = bt => NRO.menu(bt, [{ texto:'Renovar', icone:'atualizar', fazer(){} }, { texto:'Alterar nível', icone:'editar', fazer(){} }, '-', { texto:'Revogar acesso', icone:'excluir', perigo:true, fazer(){} }]);

/* ---------- padrões ---------- */
const ifCaminho = () => { const [a, b, c] = ifGente(); return UI.caminho([{ nome:'Solicitação enviada', situacao:'feito', texto:'ontem, 16:10', pessoa:b }, { nome:'Gestão', situacao:'agora', texto:'desde ontem, vence hoje', pessoa:a }, { nome:'Liberação', situacao:'falta', texto:'até 1 dia depois', pessoa:c }]); };
function ifPadroes(){
  const h = hojeISO(), ev = (i, f, titulo) => ({ inicio:`${h}T${i}:00`, fim:`${h}T${f}:00`, titulo }), [a, b] = ifGente();
  return [
    ifExemplo('Etapas', 'Cumprida com visto, atual cheia, futura hachurada.', ifCaminho(), `UI.caminho([{ nome:'Gestão', situacao:'agora', texto:'desde ontem', pessoa }])`),
    ifExemplo('Dia em riscos', 'Um risco a cada 15 minutos. Alto é compromisso, baixo é tempo livre.', UI.dia({ eventos:[ev('09:00', '10:00', 'Reunião geral'), ev('14:00', '16:00', 'Ensaio na bancada')] }), `UI.dia({ eventos:[{ inicio, fim, titulo, href }] })`),
    ifExemplo('Histórico', 'O que aconteceu, com quem e quando.', UI.tempo([{ autor:b, textoHtml:`<b>${esc(b?.nome || '')}</b> solicitou escrita no repositório firmware`, quando:new Date(Date.now() - 9e7), fala:'Preciso corrigir o driver do encoder.' }, { autor:a, textoHtml:`<b>${esc(a?.nome || '')}</b> aprovou`, quando:new Date(Date.now() - 36e5) }]), `UI.tempo([{ autor, textoHtml, quando, fala }])`),
    ifExemplo('Índice', 'Catálogo com nome e o detalhe que distingue cada item.', UI.indice([{ titulo:'Acesso a um sistema', detalhe:'Repositório, pasta, ferramenta', href:'#/interface/padroes' }, { titulo:'Declaração', detalhe:'Participação e horas, em PDF', href:'#/interface/padroes' }]), `UI.indice([{ titulo, detalhe, href }])`)
  ].join('');
}

/* ---------- gráficos ---------- */
function ifGraficos(){
  const m = ['jul', 'ago', 'set', 'out', 'nov', 'dez'], h = hojeISO(), ev = (i, f, titulo) => ({ inicio:`${h}T${i}:00`, fim:`${h}T${f}:00`, titulo });
  const mes = { rotulo:'Solicitações por mês', pontos:m, series:[{ nome:'Atendidas', valores:[14, 18, 22, 19, 27, 24], previsto:5 }, { nome:'Recusadas', valores:[2, 1, 3, 2, 1, 2], previsto:5 }] };
  return [
    ifExemplo('Colunas', 'Quantidade por período, com o previsto hachurado.', UI.colunas(mes), `UI.colunas({ rotulo, pontos:['jul', 'ago'], series:[{ nome, valores:[14, 18], previsto:1 }] })`),
    ifExemplo('Linhas', 'Mudança ao longo do tempo, com o nome no fim da linha.', UI.linhas({ rotulo:'Horas no LABBIO por semana', pontos:m, un:'h', series:[{ nome:'Órtese', valores:[31, 28, 36, 42, 39, 47] }, { nome:'EEG', valores:[18, 22, 21, 26, 30, 29] }, { nome:'Exo', valores:[9, 12, 15, 11, 16, 20] }] }), `UI.linhas({ rotulo, pontos, series, un:'h' })`),
    ifExemplo('Barras', 'Comparação entre nomes, do maior para o menor.', UI.barras([{ nome:'GitHub', v:31 }, { nome:'Google Drive', v:28 }, { nome:'Figma', v:12 }, { nome:'Altium 365', v:7 }], { un:'acessos', rotulo:'Acessos por sistema' }), `UI.barras([{ nome:'GitHub', v:31, href }], { un:'acessos', rotulo })`),
    ifExemplo('Partes', 'Composição de um total, em até quatro partes.', UI.fatias([{ nome:'No prazo', v:18 }, { nome:'Vence hoje', v:3, tom:'atencao' }, { nome:'Fora do prazo', v:2, tom:'erro' }], { rotulo:'Solicitações abertas' }), `UI.fatias([{ nome:'No prazo', v:18 }, { nome:'Fora do prazo', v:2, tom:'erro' }], { rotulo })`),
    ifExemplo('Calor', 'Dia por hora, em uma cor só, do claro ao escuro.', UI.calor({ rotulo:'Uso da bancada', linhas:['seg', 'ter', 'qua', 'qui', 'sex'], colunas:['8 h', '10 h', '12 h', '14 h', '16 h', '18 h'], valores:[[1, 3, 0, 5, 4, 1], [2, 4, 1, 6, 5, 2], [0, 2, 0, 3, 6, 3], [1, 5, 2, 6, 7, 2], [0, 1, 0, 2, 3, 0]], un:'reservas' }), `UI.calor({ rotulo, linhas, colunas, valores, un })`),
    ifExemplo('Escala', 'Quem está em cada horário. Hachurado, sem ninguém. Clicar ou arrastar escolhe.', '<div id="if-escala"></div>', `NRO.escala(el, { colunas:[{ chave, nome, grupo }], casas:[{ chave, coluna, de:540, ate:600, nivel:'vazia', nomes:['Ana'], nota:'Falta 1', minha, texto }], aoEscolher })`),
    ifExemplo('Instrumentos', 'Uma medida em barrinhas, com o número. A cor muda no ponto em que é preciso agir.', `<div class="if-inst">${UI.instrumento({ rotulo:'Temperatura', valor:'37', un:'°C', arco:true, grafico:UI.barrinhas({ forma:'arco', v:37, de:20, ate:50, zonas:[[40, 'atencao'], [45, 'erro']] }) })}<div>${UI.instrumento({ rotulo:'Bateria', valor:'64', un:'%', nota:'1 h 36 min', grafico:UI.barrinhas({ forma:'regua', v:64, ate:100, zonas:[[20, 'atencao'], [10, 'erro']], inverso:true }) })}${UI.instrumento({ rotulo:'Vagas na bancada', valor:'3', un:'de 8', grafico:UI.barrinhas({ forma:'regua', v:3, ate:8, casas:8 }) })}</div></div>`, `UI.instrumento({ rotulo, valor:'64', un:'%', nota,\n  grafico:UI.barrinhas({ forma:'regua', v:64, ate:100, zonas:[[20, 'atencao'], [10, 'erro']], inverso:true }) })`),
    ifExemplo('Histórico em barrinhas', 'Uma medida no tempo, uma barrinha por leitura. O som é espelhado.', `<div class="if-inst">${UI.instrumento({ rotulo:'Envio', valor:'6,9', un:'Mb/s', grafico:UI.barrinhas({ forma:'historico', altura:56, de:0, ate:10, dados:Array.from({ length:160 }, (_, i) => 6.4 + Math.sin(i / 5) * 1.3 + (i * 7 % 5) / 6) }) })}${UI.instrumento({ rotulo:'Microfone', valor:'−12', un:'dB', grafico:UI.barrinhas({ forma:'onda', altura:56, dados:Array.from({ length:160 }, (_, i) => Math.abs(Math.sin(i / 3.1) * Math.cos(i / 7)) * .9 + .05) }) })}</div>`, `UI.barrinhas({ forma:'historico', dados:[6.4, 6.9], de:0, ate:10 })\nUI.barrinhas({ forma:'onda', dados })\nel.pinta({ dados })`),
    ifExemplo('Número contra a meta', 'Verde na meta, âmbar perto, vermelho longe. O rosto e a seta dizem o mesmo sem a cor; clicar abre a análise.', `<div class="if-inst"><div>${UI.meta.numero(ifMeta)}</div><div>${[ifMeta, { ...ifMeta, id:'if-b', nome:'Convites respondidos', valor:71, antes:78 }, { ...ifMeta, id:'if-c', nome:'Atrasos', un:'', valor:6, antes:4, sentido:'menos', metas:[{ chave:'antes', nome:'Mês anterior', valor:4 }], serie:[] }].map(UI.meta.linha).join('')}</div></div>`, `UI.meta.numero({ id, nome, valor:82, un:'%', sentido:'mais', antes:75, metas:[{ chave, nome, valor:80 }], serie })\nUI.meta.linha(i)`),
    ifExemplo('Medidas por período', 'Uma medida por coluna, com a meta tracejada.', UI.medidas.colunas(ifMeta.serie.map(x => ({ ...x, tom:x.valor >= 80 ? 'ok' : x.valor >= 64 ? 'atencao' : 'erro' })), { titulo:'Entregas no prazo', un:'%', ate:100, meta:{ valor:80, nome:'Meta' } }), `UI.medidas.colunas([{ rotulo, longo, valor, tom:'ok' }], { titulo, un:'%', meta:{ valor:80, nome } })`),
    ifExemplo('Sinóptico', 'O caminho de uma coisa, da entrada à saída. O fio corre, para ou aparece cortado.', `<div class="n-sinoptico if-sin" data-sinoptico>${[['camera', 'Câmera', 'Ligada'], 0, ['programa', 'Programa', 'Plano geral'], 1].map(x => Array.isArray(x) ? `<div><section class="n-miolo" data-no="${x[0]}"><b>${x[1]}</b><span>${x[2]}</span></section></div>` : UI.fios({ fios:x ? [{ de:'programa', para:'gravacao', estado:'vivo' }, { de:'programa', para:'transmissao', estado:'cortado', tom:'erro' }] : [{ de:'camera', para:'programa', estado:'vivo' }] })).join('')}<div><section class="n-miolo" data-no="gravacao"><b>Gravação</b><span>22 Mb/s</span></section><section class="n-miolo" data-no="transmissao"><b>Transmissão</b><span>Caiu</span></section></div></div>`, `<div class="n-sinoptico" data-sinoptico>\n  <div><section data-no="camera">…</section></div>\n  \${UI.fios({ fios:[{ de:'camera', para:'programa', estado:'vivo' }] })}\n  <div><section data-no="programa">…</section></div>\n</div>`),
    ifExemplo('Frente de onda', 'Quanto já andou de um total, com a conta escrita.', `<div class="tom-retina">${UI.onda(.62, { faixa:true, texto:'8 concluídas em 7 dias', fim:'8 de 13' })}</div>`, `UI.onda(8 / 13, { faixa:true, texto:'8 concluídas em 7 dias', fim:'8 de 13' })`),
    ifExemplo('Pinturas', 'Véu para meta, horizonte para data, fitas para o comum, seda para destaque, céu para a agenda.', `<div class="if-pinturas">${[['veu', { v:.72 }, 'cortex', 'Véu'], ['horizonte', { v:.6 }, 'ion', 'Horizonte'], ['fitas', { semente:4 }, 'nexo', 'Fitas'], ['seda', { noite:true }, 'cortex', 'Seda'], ['ceu', { hora:14.5 }, 'ion', 'Céu']].map(([c, o, t, n]) => `<figure class="tom-${t}" tabindex="0" data-pintura>${UI.pintura(c, o)}<figcaption>${n}</figcaption></figure>`).join('')}</div>`, `UI.pintura('veu', { v:.72, vivo:true })`),
    ifExemplo('Pontos', 'Um ponto por item, na cor do responsável. Vazado, sem responsável.', UI.pontos([[4, 'com você', 'cortex'], [2, 'com outra pessoa', 'nexo'], [7, 'sem responsável', 'cortex', true]]), `UI.pontos([[4, 'com você', 'cortex'], [7, 'sem responsável', 'cortex', true]])`),
    ifExemplo('Próximos dias', 'Vencimentos nos próximos 14 dias, com hoje contornado.', `<div class="tom-ritmo">${UI.proximosDias([0, 6, 6, 9].map(d => new Date(Date.now() + d * 864e5)))}</div>`, `UI.proximosDias([data, data], { dias:14 })`),
    ifExemplo('Relógio do dia', 'Compromissos em um mostrador de 12 horas.', `<div class="if-aneis tom-ion">${UI.relogio({ agora:new Date(`${h}T10:40`), eventos:[ev('09:00', '10:00', 'Reunião geral'), ev('14:00', '16:00', 'Ensaio na bancada')], centroHtml:'14:00<small>começa</small>' })}${UI.anel({ riscos:30, arcos:[[0, 12 / 30, 'on']], centroHtml:'12<small>dias</small>', rotulo:'Faltam 12 dias' })}</div>`, `UI.relogio({ eventos:[{ inicio, fim, titulo }], centroHtml })`)
  ].join('');
}
