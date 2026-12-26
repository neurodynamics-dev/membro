/* ============================================================
   A BIBLIOTECA DE INTERFACE, VIVA (3.0.0)
   #/interface[/<parte>]: cada bloco desenhado pelo próprio código que
   o portal usa, com o trecho para copiar. Não é uma cópia da
   biblioteca: se um bloco mudar, esta página muda junto.
   ============================================================ */
const IF_PARTES = [['', 'Regras', '#/interface'], ['texto', 'Texto', '#/interface/texto'], ['cor', 'Cor', '#/interface/cor'], ['icones', 'Ícones e estados', '#/interface/icones'],
  ['blocos', 'Blocos', '#/interface/blocos'], ['padroes', 'Padrões', '#/interface/padroes'], ['graficos', 'Gráficos', '#/interface/graficos']];
const ifGente = () => (state.membros || []).slice(0, 5);
/* um exemplo: o resultado em cima, o código embaixo, recolhido */
function ifExemplo(titulo, quando, html, codigo){
  return `<section class="n-secao if-ex"><div class="if-ex-tx"><h3>${esc(titulo)}</h3><p>${esc(quando)}</p>${codigo ? `<button type="button" class="btn mini ghost" onclick="ifCopiar(this)" data-codigo="${esc(codigo)}">Copiar o código</button>` : ''}</div>
    <div class="if-ex-mostra">${html}</div></section>`;
}
async function ifCopiar(bt){
  try { await navigator.clipboard.writeText(bt.dataset.codigo); toast('Código copiado'); } catch(e){ toast('O navegador não deixou copiar. Selecione o texto do código.', true); }
}
function pageInterface(parte = ''){
  const atual = IF_PARTES.some(p => p[0] === parte) ? parte : '';
  $('#main').innerHTML = UI.cab({ titulo:'Interface', guia:'Os blocos que montam o SOMA, o Projects e as próximas plataformas. Tudo o que aparece numa tela sai daqui.' })
    + UI.secoes(IF_PARTES, atual, 'Partes da biblioteca') + `<div class="if">${{ '':ifRegras, texto:ifTexto, cor:ifCor, icones:ifIcones, blocos:ifBlocos, padroes:ifPadroes, graficos:ifGraficos }[atual]()}</div>`;
}

/* ---------- regras ---------- */
function ifRegras(){
  const r = [
    ['Um assunto, uma superfície', 'Cada informação começa e acaba numa folha clara sobre a mesa. Um grupo dentro dela é um recorte. Nunca uma folha dentro de outra.'],
    ['O mesmo espaço em tudo', 'Doze pixels entre duas superfícies, sempre. Na mesma fileira, elas têm a mesma altura e as bordas se alinham.'],
    ['A cor diz o assunto', 'Agenda em Íon, atividades em Retina, pessoas em Neuron, acessos em Nexo. A mesma família em todas as telas, no quadro do ícone.'],
    ['Cortex age, Axon aponta', 'Cortex é o botão principal e a etapa atual. Axon é o link, o item aberto e o dia de hoje.'],
    ['Synapse chama', 'O número do que espera, o agora e o botão que confirma: aprovar, conceder, assinar, concluir.'],
    ['Uma luz por tela', 'A área verde com meio-tom guarda a pergunta principal. Lista e formulário passam sem ela.'],
    ['A luz acompanha, não informa', 'As pinturas ficam atrás dos avisos e dos widgets, na cor do assunto. O número ou o nome vai sempre escrito, e a luz sai de trás do texto.'],
    ['Quatro cantos', 'Catorze pixels na folha, dez no recorte, oito no que se aperta, cinco na etiqueta. Pílula só quando se escolhem várias opções, como grupos de acesso.'],
    ['A onda é uma conta', 'A frente de onda mostra quanto já andou de um total. A conta vai escrita ao lado. Sem total, não há onda.'],
    ['Cheio aconteceu, hachurado falta', 'Vale para etapa, previsão e reserva. Ninguém precisa de legenda.'],
    ['Diz com quem está', 'Todo estado responde quem está com aquilo e desde quando. "Em análise" sozinho não responde nada.'],
    ['Termina no próximo passo', 'Vazio, erro e sucesso dizem o que fazer agora. Nenhuma tela é um beco.']];
  return `<ol class="if-regras">${r.map(([t, d]) => `<li><h2>${esc(t)}</h2><p>${esc(d)}</p></li>`).join('')}</ol>`;
}

/* ---------- texto ---------- */
function ifTexto(){
  const par = `O pedido foi aprovado por Bruno Tavares hoje, às 14:32. Falta a equipe de pessoal liberar o repositório, o que costuma levar até um dia útil. Você recebe um aviso quando o acesso estiver funcionando.`;
  const am = (id, nome, nota, fam, peso, forte) => `<article class="if-letra" style="--if-f:${fam};--if-p:${peso};--if-n:${forte}"><header><h3>${nome}</h3><p>${nota}</p></header>
      <p class="corpo">${par}</p><ul><li><b>Escrita no repositório firmware</b><span>Vence em 30 de junho</span></li><li><b>Pasta de ensaios clínicos</b><span>Leitura, sem vencimento</span></li></ul>
      <button type="button" class="btn ${NRO_textoAtual() === id ? 'solid' : 'ghost'}" onclick="NRO.texto('${id}');pageInterface('texto')" aria-pressed="${NRO_textoAtual() === id}">${NRO_textoAtual() === id ? 'Em uso' : 'Usar no portal'}</button></article>`;
  const esc_ = [['--t-capa', 'Número da luz', 'if-num', '14:30'], ['--t-1', 'Título da tela', '', 'Sistemas'], ['--t-2', 'Número e título menor', '', 'Acesso de escrita'], ['--t-3', 'Seção', '', 'Espera por você'], ['--t-4', 'Bloco', '', 'Quem tem acesso'], ['--t-guia', 'Guia', 'txt', 'Cinco coisas esperam por você.'], ['--t-base', 'Texto', 'txt', 'O pedido está com Bruno desde ontem.'], ['--t-menor', 'Apoio', 'txt', 'vence em 30 de junho'], ['--t-nota', 'Nota', 'txt', 'há 12 min']];
  return `<section class="n-secao if-sec"><h2>A letra do texto corrido</h2><p class="n-guia">As duas leem bem. A Instrument Sans é a escolha atual; a troca vale na hora e só no seu navegador.</p>
      <div class="if-letras">${am('', 'Instrument Sans', 'Mais aberta e calma, contrasta com os títulos', "'Instrument Sans'", 400, 600)}${am('archivo', 'Archivo leve', 'Uma família só, mais técnica e compacta', "'Archivo'", 350, 550)}</div></section>
    <section class="n-secao if-sec"><h2>A escala</h2><div class="if-escala">${esc_.map(([v, n, c, t]) => `<div><span class="if-n">${n}</span><span class="${c}" style="font-size:var(${v})">${esc(t)}</span></div>`).join('')}</div></section>`;
}
const NRO_textoAtual = () => document.documentElement.dataset.texto || '';

/* ---------- cor ---------- */
function ifCor(){
  const g = (t, d, l) => `<section class="n-secao"><div class="n-secao-topo"><h2>${t}</h2></div><p class="n-guia">${d}</p><div class="if-cores">${l.map(([v, n, q]) => `<div><span style="background:var(${v})"></span><b>${n}</b><small>${q}</small><code class="n-cod">${v}</code></div>`).join('')}</div></section>`;
  const fams = [['ion', 'Íon', 'Agenda, projetos'], ['retina', 'Retina', 'Atividades'], ['cortex', 'Cortex', 'Pedidos'], ['neuron', 'Neuron', 'Pessoas'], ['nexo', 'Nexo', 'Acessos'], ['lumen', 'Lúmen', 'Cofre, prazos'], ['dendrito', 'Dendrito', 'Treinamentos'], ['glia', 'Glia', 'Documentos'], ['ritmo', 'Ritmo', 'Patrimônio, LABBIO'], ['plexo', 'Plexo', 'Publicações, marca'], ['iris', 'Íris', 'Agentes, seleção'], ['impulso', 'Impulso', 'Alerta']];
  return g('Os três planos', 'Trocam juntos entre claro e escuro. A tela usa o nome, nunca o valor.', [['--fundo', 'Mesa', 'A página inteira'], ['--superficie', 'Superfície', 'Um assunto'], ['--miolo', 'Miolo', 'Um grupo dentro dele'], ['--camada', 'Camada', 'Janela, folha lateral, menu']])
    + g('A cor da casa, por função', 'A mesma paleta do manual. O que muda no escuro é o tom, não o serviço.', [['--marca', 'Marca', 'Botão principal, etapa atual'], ['--acento', 'Acento', 'Link, item aberto, hoje'], ['--acento-fundo', 'Fundo de acento', 'O dia de hoje, a escolha marcada'], ['--destaque', 'Synapse', 'O que espera, o agora, confirmar']])
    + `<section class="n-secao"><div class="n-secao-topo"><h2>Um assunto, uma família</h2></div><p class="n-guia">Fundo claro com o tom escuro da mesma família; no tema escuro, o contrário.</p><div class="if-fams">${fams.map(([k, n, q]) => `<div class="tom-${k}"><i></i><span><b>${n}</b><small>${q}</small></span></div>`).join('')}</div></section>`
    + g('O que aconteceu', 'Sempre junto de uma palavra. Cor sozinha não informa.', [['--ok', 'Certo', 'Concedido, em dia'], ['--atencao', 'Atenção', 'Vence logo, espera alguém'], ['--erro', 'Problema', 'Venceu, recusado, falhou'], ['--info', 'Em curso', 'Alguém está cuidando']])
    + `<section class="n-secao"><div class="n-secao-topo"><h2>A mesa</h2></div><p class="n-guia">Pia é a mesa da marca. Medula é a opção mais quente, do papel. A troca vale na hora e só no seu navegador.</p><div class="n-acoes">${[['', 'Pia'], ['medula', 'Medula']].map(([v, n]) => { const on = (document.documentElement.dataset.base || '') === v; return `<button type="button" class="btn ${on ? 'solid' : 'ghost'}" aria-pressed="${on}" onclick="NRO.base('${v}');pageInterface('cor')">${n}</button>`; }).join('')}</div></section>`;
}

/* ---------- ícones ---------- */
function ifIcones(){
  const nomes = Object.keys(window.NRO_ICONES || {}).sort((a, b) => a.localeCompare(b, 'pt-BR')), est = Object.keys(window.NRO_ESTADOS || {});
  const rot = { rascunho:'Rascunho', aberto:'Aberto', andamento:'Em andamento', andamento1:'Um quarto', andamento2:'Metade', andamento3:'Quase lá', espera:'Espera alguém', aprovado:'Aprovado', recusado:'Recusado', cancelado:'Cancelado', vencido:'Vencido' };
  return `<section class="n-secao if-sec"><h2>Estados</h2><p class="n-guia">A marca se enche conforme anda. A palavra diz com quem está.</p><div class="if-estados">${est.map(e => UI.estado(e, rot[e] || e)).join('')}</div></section>
    <section class="n-secao if-sec"><h2>Ícones</h2><p class="n-guia">Um desenho por ideia. Acompanha palavra; sozinho, só em botão com nome para leitor de tela.</p>
      <div class="if-busca"><label class="sr" for="if-q">Procurar ícone</label><input id="if-q" type="search" placeholder="Procurar entre ${nomes.length}" oninput="ifFiltrar(this.value)"></div>
      <div class="if-icones" id="if-icones">${nomes.map(n => `<button type="button" data-n="${esc(n)}" data-codigo="${esc(`UI.ic('${n}')`)}" onclick="ifCopiar(this)">${UI.ic(n, 'g')}<span>${esc(n)}</span></button>`).join('')}</div></section>`;
}
function ifFiltrar(q){ const t = norm(q).trim(); document.querySelectorAll('#if-icones [data-n]').forEach(b => b.hidden = !!t && !norm(b.dataset.n).includes(t)); }

/* ---------- blocos ---------- */
function ifBlocos(){
  const [a, b] = ifGente(), am = new Date(Date.now() + 864e5).toISOString();
  return [
    ifExemplo('Botão', 'Um cheio por tela. Confirma é o único em Synapse e fica no ato que decide.', `<div class="n-acoes"><button class="btn solid">Enviar pedido</button><button class="btn ghost">Salvar rascunho</button><button class="btn">Cancelar</button><button class="btn perigo">Retirar acesso</button><button class="btn confirma">Aprovar</button></div>`, `<button class="btn solid">Enviar pedido</button>\n<button class="btn confirma">Aprovar</button>`),
    ifExemplo('Campo', 'O rótulo nunca some. O erro diz o que fazer e fica ligado ao campo.', UI.campo({ id:'if-c1', rotulo:'Por que você precisa?', linhas:3, ajuda:'Quem decide lê isto. Uma frase basta.' }) + UI.campo({ id:'if-c2', rotulo:'Até quando', tipo:'date', opcional:true }), `UI.campo({ id:'motivo', rotulo:'Por que você precisa?', linhas:3, ajuda:'Quem decide lê isto.' })\nUI.erroNoCampo('motivo', 'Escreva o motivo.')`),
    ifExemplo('Opções', 'Quando cada escolha precisa de uma explicação. Sem explicação, use a escolha rápida.', UI.opcoes({ nome:'if-n', rotulo:'Nível', valor:'l', itens:[{ valor:'l', nome:'Leitura', detalhe:'Ver e baixar', fim:'na hora' }, { valor:'e', nome:'Escrita', detalhe:'Alterar arquivos e abrir revisões', fim:'até 1 dia' }] }) + UI.escolhas({ nome:'if-e', valor:'3', itens:[['1', '1 mês'], ['3', '3 meses'], ['6', '6 meses'], ['0', 'Sem prazo']] }), `UI.opcoes({ nome:'nivel', rotulo:'Nível', valor:'leitura', itens:[{ valor, nome, detalhe, fim }] })\nUI.escolhas({ nome:'prazo', valor:'3', itens:[['1','1 mês'],['3','3 meses']] })`),
    ifExemplo('Linha e lista', 'O bloco mais usado. A linha inteira leva ao destino; à direita, o que muda a decisão.', UI.lista([UI.item({ href:'#/interface/blocos', iconeHtml:UI.retrato(a), titulo:'Escrita no repositório firmware', detalhe:`Pedido de ${a?.nome || 'Ana'}`, fimHtml:`<span>${esc(UI.prazo(am))}</span>${UI.ic('ir', 'n-seta')}` }), UI.item({ href:'#/interface/blocos', iconeHtml:UI.retrato(b), titulo:'Pasta de ensaios clínicos', detalhe:`Pedido de ${b?.nome || 'Bruno'}`, fimHtml:`${UI.estado('espera', 'Com você')}${UI.ic('ir', 'n-seta')}` })]), `UI.lista([UI.item({ href, iconeHtml:UI.retrato(pessoa), titulo, detalhe, fimHtml:UI.estado('espera', 'Com você') })], UI.vazio({ titulo:'Tudo em dia' }))`),
    ifExemplo('Seções e recorte', 'Seções mudam de lugar e têm endereço. Recorte muda a mesma lista.', UI.secoes([['a', 'Meus acessos', '#/interface/blocos'], ['b', 'Sistemas', '#/interface/blocos', 15], ['c', 'Revisões', '#/interface/blocos', 2]], 'a') + UI.recorte([['a', 'Todos'], ['b', 'Vencidos'], ['c', 'Sem responsável']], 'a', 'void'), `UI.secoes([['meus','Meus acessos','#/acessos'], ['sistemas','Sistemas','#/acessos/sistemas', 15]], 'meus')\nUI.recorte([['todos','Todos'],['vencidos','Vencidos']], 'todos', 'filtrar')`),
    ifExemplo('Pessoa', 'Rosto, nome e o que ajuda a lembrar quem é.', `<div class="n-acoes" style="gap:28px">${UI.pessoa(a)}${UI.pessoas(ifGente(), 3)}</div>`, `UI.pessoa(p)\nUI.pessoas(lista, 3)`),
    ifExemplo('Nota', 'Dentro da página, quando a pessoa precisa saber antes de agir.', UI.nota('atencao', '<b>Este sistema guarda dado de participante.</b> Duas pessoas precisam aprovar.') + UI.nota('erro', '<b>Não foi enviado.</b> A conexão caiu; o que você escreveu continua aqui. Tente de novo.'), `UI.nota('atencao', '<b>Este sistema guarda dado de participante.</b> Duas pessoas precisam aprovar.')`),
    ifExemplo('Números', 'Só quando o número muda uma decisão.', UI.metricas([['14', 'Esperam decisão', { peHtml:UI.partes([[9, '', 'no prazo'], [3, 'erro', 'fora do prazo'], [2, 'falta', 'sem dono']]) }], ['1', 'Até conceder', { un:'dia', sub:'média de dezembro', peHtml:UI.riscos([3, 2, 4, 2, 3, 1, 2, 1, 1]) }], ['31', 'Contas com acesso', { un:'de 34' }]]), `UI.metricas([['14','esperam decisão'], ['3','fora do prazo']])`),
    ifExemplo('Pares', 'A ficha de qualquer coisa.', UI.pares([['Responsável', UI.pessoa(a, false, 'p')], ['Nível', 'Escrita'], ['Desde', UI.dataCurta(new Date())]]), `UI.pares([['Responsável', UI.pessoa(p)], ['Nível', 'Escrita']])`),
    ifExemplo('Vazio e carregando', 'O vazio diz o que houve e dá o próximo passo. O esqueleto tem a forma do que vem.', UI.vazio({ titulo:'Tudo em dia', texto:'Quando algo precisar de você, aparece aqui primeiro.' }) + UI.esqueleto(2), `UI.vazio({ titulo:'Tudo em dia', texto:'…', acaoHtml })\nUI.esqueleto(4)`),
    ifExemplo('Camadas', 'Janela para uma pergunta, folha para trabalhar sem perder a lista, menu para as ações de uma linha.', `<div class="n-acoes"><button class="btn ghost" onclick="ifJanela()">Janela</button><button class="btn ghost" onclick="ifFolha()">Folha lateral</button><button class="btn ghost" onclick="ifMenu(this)">Menu</button><button class="btn ghost" onclick="toast('Acesso devolvido', false, { rotulo:'Desfazer', fazer:() => {} })">Recado</button></div>`, `await NRO.perguntar({ titulo, texto, botao:'Aprovar', confirma:true })\nNRO.folha({ titulo, corpoHtml, peHtml })\nNRO.menu(botao, [{ texto, icone, fazer }])\ntoast('Acesso devolvido', false, { rotulo:'Desfazer', fazer })`)
  ].join('') + (window.IF_MAIS || []).map(f => ifExemplo(...f())).join('');
}
const ifJanela = () => NRO.perguntar({ titulo:'Aprovar o pedido de Bruno?', texto:'O acesso vale até 30 de junho e a equipe de pessoal recebe a tarefa de liberar.', botao:'Aprovar', confirma:true });
const ifFolha = () => NRO.folha({ titulo:'Escrita no repositório firmware', subtitulo:'Pedido de Bruno, ontem', corpoHtml:ifCaminho() + UI.pares([['Motivo', 'Corrigir o driver do encoder da bancada 2'], ['Vence', '30 de junho']]), peHtml:'<button class="btn confirma" data-fecha="">Aprovar</button><button class="btn" data-fecha="">Pedir informação</button>' });
const ifMenu = bt => NRO.menu(bt, [{ texto:'Renovar', icone:'atualizar', fazer(){} }, { texto:'Mudar o nível', icone:'editar', fazer(){} }, '-', { texto:'Retirar acesso', icone:'excluir', perigo:true, fazer(){} }]);

/* ---------- padrões ---------- */
const ifCaminho = () => { const [a, b, c] = ifGente(); return UI.caminho([{ nome:'Pedido enviado', situacao:'feito', texto:'ontem, 16:10', pessoa:b }, { nome:'Gestão', situacao:'agora', texto:'desde ontem, vence hoje', pessoa:a }, { nome:'Liberação', situacao:'falta', texto:'até 1 dia depois', pessoa:c }]); };
function ifPadroes(){
  const h = hojeISO(), ev = (i, f, titulo) => ({ inicio:`${h}T${i}:00`, fim:`${h}T${f}:00`, titulo }), [a, b] = ifGente();
  return [
    ifExemplo('O caminho de um pedido', 'Cumprida leva o visto, a atual é a cheia, o que falta é hachurado.', ifCaminho(), `UI.caminho([{ nome:'Gestão', situacao:'agora', texto:'desde ontem', pessoa }])`),
    ifExemplo('O dia em riscos', 'Um risco a cada quarto de hora. Alto é compromisso, baixo é tempo livre.', UI.dia({ eventos:[ev('09:00', '10:00', 'Reunião geral'), ev('14:00', '16:00', 'Ensaio na bancada')] }), `UI.dia({ eventos:[{ inicio, fim, titulo, href }] })`),
    ifExemplo('Histórico', 'O que aconteceu, em frases, com quem fez.', UI.tempo([{ autor:b, textoHtml:`<b>${esc(b?.nome || '')}</b> pediu escrita no repositório firmware`, quando:new Date(Date.now() - 9e7), fala:'Preciso corrigir o driver do encoder.' }, { autor:a, textoHtml:`<b>${esc(a?.nome || '')}</b> aprovou`, quando:new Date(Date.now() - 36e5) }]), `UI.tempo([{ autor, textoHtml, quando, fala }])`),
    ifExemplo('Índice', 'Catálogo do que se pode pedir ou abrir. Nome, uma frase e a porta.', UI.indice([{ titulo:'Acesso a um sistema', detalhe:'Repositório, pasta, ferramenta', href:'#/interface/padroes' }, { titulo:'Declaração', detalhe:'Participação e horas, em PDF', href:'#/interface/padroes' }]), `UI.indice([{ titulo, detalhe, href }])`)
  ].join('');
}

/* ---------- gráficos ---------- */
function ifGraficos(){
  const m = ['jul', 'ago', 'set', 'out', 'nov', 'dez'], h = hojeISO(), ev = (i, f, titulo) => ({ inicio:`${h}T${i}:00`, fim:`${h}T${f}:00`, titulo });
  const mes = { rotulo:'Pedidos por mês', pontos:m, series:[{ nome:'Atendidos', valores:[14, 18, 22, 19, 27, 24], previsto:5 }, { nome:'Recusados', valores:[2, 1, 3, 2, 1, 2], previsto:5 }] };
  return `<p class="n-guia">Números de exemplo. Todo gráfico tem dica no mouse e nas setas do teclado, e uma tabela com os mesmos números.</p>` + [
    ifExemplo('Colunas', 'Quantidade por período. O previsto sai hachurado.', UI.colunas(mes), `UI.colunas({ rotulo, pontos:['jul', 'ago'], series:[{ nome, valores:[14, 18], previsto:1 }] })`),
    ifExemplo('Linhas', 'Mudança ao longo do tempo, com o nome no fim da linha.', UI.linhas({ rotulo:'Horas no LABBIO por semana', pontos:m, un:'h', series:[{ nome:'Órtese', valores:[31, 28, 36, 42, 39, 47] }, { nome:'EEG', valores:[18, 22, 21, 26, 30, 29] }, { nome:'Exo', valores:[9, 12, 15, 11, 16, 20] }] }), `UI.linhas({ rotulo, pontos, series, un:'h' })`),
    ifExemplo('Barras', 'Comparação entre nomes. Do maior para o menor.', UI.barras([{ nome:'GitHub', v:31 }, { nome:'Google Drive', v:28 }, { nome:'Figma', v:12 }, { nome:'Altium 365', v:7 }], { un:'acessos', rotulo:'Acessos por sistema' }), `UI.barras([{ nome:'GitHub', v:31, href }], { un:'acessos', rotulo })`),
    ifExemplo('Partes', 'De que é feito um total. Até quatro partes.', UI.fatias([{ nome:'No prazo', v:18 }, { nome:'Vence hoje', v:3, tom:'atencao' }, { nome:'Atrasado', v:2, tom:'erro' }], { rotulo:'Pedidos abertos' }), `UI.fatias([{ nome:'No prazo', v:18 }, { nome:'Atrasado', v:2, tom:'erro' }], { rotulo })`),
    ifExemplo('Calor', 'Quando algo acontece: dia por hora. Uma cor só, do claro ao escuro.', UI.calor({ rotulo:'Uso da bancada', linhas:['seg', 'ter', 'qua', 'qui', 'sex'], colunas:['8 h', '10 h', '12 h', '14 h', '16 h', '18 h'], valores:[[1, 3, 0, 5, 4, 1], [2, 4, 1, 6, 5, 2], [0, 2, 0, 3, 6, 3], [1, 5, 2, 6, 7, 2], [0, 1, 0, 2, 3, 0]], un:'reservas' }), `UI.calor({ rotulo, linhas, colunas, valores, un })`),
    ifExemplo('Frente de onda', 'Quanto já andou de um total. A conta fica escrita; a onda é o desenho dela.', `<div class="tom-retina">${UI.onda(.62, { faixa:true, texto:'8 concluídas em 7 dias', fim:'8 de 13' })}</div>`, `UI.onda(8 / 13, { faixa:true, texto:'8 concluídas em 7 dias', fim:'8 de 13' })`),
    ifExemplo('Pinturas', 'A luz da casa atrás de um aviso ou de um widget: véu para uma meta, horizonte para uma data, fitas para o comum, seda para o destaque e o céu da hora para a agenda.', `<div class="if-pinturas">${[['veu', { v:.72 }, 'cortex', 'Véu'], ['horizonte', { v:.6 }, 'ion', 'Horizonte'], ['fitas', { semente:4 }, 'nexo', 'Fitas'], ['seda', { noite:true }, 'cortex', 'Seda'], ['ceu', { hora:14.5 }, 'ion', 'Céu']].map(([c, o, t, n]) => `<figure class="tom-${t}" tabindex="0" data-pintura>${UI.pintura(c, o)}<figcaption>${n}</figcaption></figure>`).join('')}</div>`, `UI.pintura('veu', { v:.72, vivo:true })`),
    ifExemplo('Pontos', 'Um ponto por coisa, na cor de quem está com ela. O vazado ainda não tem dono.', UI.pontos([[4, 'com você', 'cortex'], [2, 'com outra pessoa', 'nexo'], [7, 'sem dono', 'cortex', true]]), `UI.pontos([[4, 'com você', 'cortex'], [7, 'sem dono', 'cortex', true]])`),
    ifExemplo('Próximos dias', 'Em quais dos próximos catorze dias algo vence. Hoje vem contornado.', `<div class="tom-ritmo">${UI.proximosDias([0, 6, 6, 9].map(d => new Date(Date.now() + d * 864e5)))}</div>`, `UI.proximosDias([data, data], { dias:14 })`),
    ifExemplo('Relógio do dia', 'O dia num mostrador de doze horas: o compromisso está onde o ponteiro vai passar.', `<div class="if-aneis tom-ion">${UI.relogio({ agora:new Date(`${h}T10:40`), eventos:[ev('09:00', '10:00', 'Reunião geral'), ev('14:00', '16:00', 'Ensaio na bancada')], centroHtml:'14:00<small>começa</small>' })}${UI.anel({ riscos:30, arcos:[[0, 12 / 30, 'on']], centroHtml:'12<small>dias</small>', rotulo:'Faltam 12 dias' })}</div>`, `UI.relogio({ eventos:[{ inicio, fim, titulo }], centroHtml })`)
  ].join('');
}
