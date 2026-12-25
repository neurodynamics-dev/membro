/* ============================================================
   A BIBLIOTECA DE INTERFACE, VIVA (3.0.0)
   #/interface[/<parte>]: cada bloco desenhado pelo próprio código que
   o portal usa, com o trecho para copiar. Não é uma cópia da
   biblioteca: se um bloco mudar, esta página muda junto.
   ============================================================ */
const IF_PARTES = [['', 'Regras', '#/interface'], ['texto', 'Texto', '#/interface/texto'], ['cor', 'Cor', '#/interface/cor'], ['icones', 'Ícones e estados', '#/interface/icones'],
  ['blocos', 'Blocos', '#/interface/blocos'], ['padroes', 'Padrões', '#/interface/padroes']];
const ifGente = () => (state.membros || []).slice(0, 5);
/* um exemplo: o resultado em cima, o código embaixo, recolhido */
function ifExemplo(titulo, quando, html, codigo){
  return `<section class="if-ex"><div class="if-ex-tx"><h3>${esc(titulo)}</h3><p>${esc(quando)}</p>${codigo ? `<button type="button" class="btn mini ghost" onclick="ifCopiar(this)" data-codigo="${esc(codigo)}">Copiar o código</button>` : ''}</div>
    <div class="if-ex-mostra">${html}</div></section>`;
}
async function ifCopiar(bt){
  try { await navigator.clipboard.writeText(bt.dataset.codigo); toast('Código copiado'); } catch(e){ toast('O navegador não deixou copiar. Selecione o texto do código.', true); }
}
function pageInterface(parte = ''){
  const atual = IF_PARTES.some(p => p[0] === parte) ? parte : '';
  $('#main').innerHTML = UI.cab({ titulo:'Interface', guia:'Os blocos que montam o SOMA, o Projects e as próximas plataformas. Tudo o que aparece numa tela sai daqui.' })
    + UI.secoes(IF_PARTES, atual, 'Partes da biblioteca') + `<div class="if">${{ '':ifRegras, texto:ifTexto, cor:ifCor, icones:ifIcones, blocos:ifBlocos, padroes:ifPadroes }[atual]()}</div>`;
}

/* ---------- regras ---------- */
function ifRegras(){
  const r = [
    ['Linhas, não caixas', 'A hierarquia vem do tamanho do título e do espaço. Uma linha de um pixel separa; uma moldura só existe em campo, botão e camada.'],
    ['Um traço', 'A linha que pulsa é a assinatura. Ela aparece em três lugares: a etapa cumprida de um pedido, o compromisso do dia e a conclusão. Em nenhum outro.'],
    ['Synapse é uma decisão', 'A cor da marca aparece no botão que confirma: aprovar, conceder, assinar, concluir. Uma vez por tela.'],
    ['Título humano, texto direto', 'NRO Serif fala com a pessoa: a saudação, o vazio, a conquista. Nome de coisa, tela e seção é Archivo.'],
    ['Diz com quem está', 'Todo estado responde quem está com aquilo e desde quando. "Em análise" sozinho não responde nada.'],
    ['Conta só o que é verdade', 'Aprovado não é concedido. A tela mostra o que já aconteceu no sistema de fora, não o que deveria.'],
    ['Termina no próximo passo', 'Vazio, erro e sucesso dizem o que fazer agora. Nenhuma tela é um beco.']];
  return `<ol class="if-regras">${r.map(([t, d]) => `<li><h2>${esc(t)}</h2><p>${esc(d)}</p></li>`).join('')}</ol>`;
}

/* ---------- texto ---------- */
function ifTexto(){
  const par = `O pedido foi aprovado por Bruno Tavares hoje, às 14:32. Falta a equipe de pessoal liberar o repositório, o que costuma levar até um dia útil. Você recebe um aviso quando o acesso estiver funcionando.`;
  const am = (id, nome, nota, fam, peso, forte) => `<article class="if-letra" style="--if-f:${fam};--if-p:${peso};--if-n:${forte}"><header><h3>${nome}</h3><p>${nota}</p></header>
      <p class="corpo">${par}</p><ul><li><b>Escrita no repositório firmware</b><span>Vence em 30 de junho</span></li><li><b>Pasta de ensaios clínicos</b><span>Leitura, sem vencimento</span></li></ul>
      <button type="button" class="btn ${NRO_textoAtual() === id ? 'solid' : 'ghost'}" onclick="NRO.texto('${id}');pageInterface('texto')" aria-pressed="${NRO_textoAtual() === id}">${NRO_textoAtual() === id ? 'Em uso' : 'Usar no portal'}</button></article>`;
  const esc_ = [['--t-capa', 'Capa', 'n-humano', 'Bom dia, Ana.'], ['--t-1', 'Título da tela', '', 'Sistemas'], ['--t-2', 'Número e título menor', '', 'Acesso de escrita'], ['--t-3', 'Seção', '', 'Espera por você'], ['--t-4', 'Bloco', '', 'Quem tem acesso'], ['--t-guia', 'Guia', 'txt', 'Cinco coisas esperam por você.'], ['--t-base', 'Texto', 'txt', 'O pedido está com Bruno desde ontem.'], ['--t-menor', 'Apoio', 'txt', 'vence em 30 de junho'], ['--t-nota', 'Nota', 'txt', 'há 12 min']];
  return `<section class="if-sec"><h2>A letra do texto corrido</h2><p class="n-guia">As duas leem bem. A Instrument Sans é a escolha atual; a troca vale na hora e só no seu navegador.</p>
      <div class="if-letras">${am('', 'Instrument Sans', 'Mais aberta e calma, contrasta com os títulos', "'Instrument Sans'", 400, 600)}${am('archivo', 'Archivo leve', 'Uma família só, mais técnica e compacta', "'Archivo'", 350, 550)}</div></section>
    <section class="if-sec"><h2>A escala</h2><div class="if-escala">${esc_.map(([v, n, c, t]) => `<div><span class="if-n">${n}</span><span class="${c}" style="font-size:var(${v})">${esc(t)}</span></div>`).join('')}</div></section>`;
}
const NRO_textoAtual = () => document.documentElement.dataset.texto || '';

/* ---------- cor ---------- */
function ifCor(){
  const g = (t, d, l) => `<section class="if-sec"><h2>${t}</h2><p class="n-guia">${d}</p><div class="if-cores">${l.map(([v, n, q]) => `<div><span style="background:var(${v})"></span><b>${n}</b><small>${q}</small><code class="n-cod">${v}</code></div>`).join('')}</div></section>`;
  return g('Fundo e tinta', 'Trocam juntas entre Papel e Noite. A tela só usa estes nomes, nunca o valor.', [['--fundo', 'Fundo', 'A folha inteira'], ['--folha', 'Folha', 'Campo e área de escrita'], ['--camada', 'Camada', 'Janela, folha lateral, menu'], ['--tinta', 'Tinta', 'Título, texto e a ação principal'], ['--tinta-2', 'Tinta média', 'Texto longo'], ['--tinta-3', 'Tinta leve', 'Apoio e datas'], ['--linha-2', 'Linha forte', 'Topo de seção, borda de botão'], ['--linha', 'Linha', 'Entre itens']])
    + g('O que aconteceu', 'Sempre junto de uma palavra. Cor sozinha não informa.', [['--ok', 'Certo', 'Concedido, em dia'], ['--atencao', 'Atenção', 'Vence logo, espera alguém'], ['--erro', 'Problema', 'Venceu, recusado, falhou'], ['--info', 'Em curso', 'Andando']])
    + g('A marca', 'Synapse só no ato que confirma. Medula é o papel, Sulco é a tinta.', [['--synapse', 'Synapse', 'Aprovar, conceder, concluir'], ['--cortex', 'Cortex', 'O texto sobre Synapse'], ['--medula', 'Medula', 'O papel'], ['--sulco', 'Sulco', 'A tinta']])
    + g('Dados', 'Séries, projetos e emissores. Chapadas, na ordem abaixo.', [['--retina', 'Retina', '1ª série'], ['--ritmo', 'Ritmo', '2ª série'], ['--ion', 'Íon', '3ª série'], ['--plexo', 'Plexo', '4ª série'], ['--dendrito', 'Dendrito', '5ª série'], ['--glia', 'Glia', '6ª série']]);
}

/* ---------- ícones ---------- */
function ifIcones(){
  const nomes = Object.keys(window.NRO_ICONES || {}).sort((a, b) => a.localeCompare(b, 'pt-BR')), est = Object.keys(window.NRO_ESTADOS || {});
  const rot = { rascunho:'Rascunho', aberto:'Aberto', andamento:'Em andamento', andamento1:'Um quarto', andamento2:'Metade', andamento3:'Quase lá', espera:'Espera alguém', aprovado:'Aprovado', recusado:'Recusado', cancelado:'Cancelado', vencido:'Vencido' };
  return `<section class="if-sec"><h2>Estados</h2><p class="n-guia">A marca se enche conforme anda. A palavra diz com quem está.</p><div class="if-estados">${est.map(e => UI.estado(e, rot[e] || e)).join('')}</div></section>
    <section class="if-sec"><h2>Ícones</h2><p class="n-guia">Um desenho por ideia. Acompanha palavra; sozinho, só em botão com nome para leitor de tela.</p>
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
    ifExemplo('Números', 'Só quando o número muda uma decisão.', UI.metricas([['14', 'esperam decisão'], ['3', 'fora do prazo'], ['1 dia', 'até conceder, em média']]), `UI.metricas([['14','esperam decisão'], ['3','fora do prazo']])`),
    ifExemplo('Pares', 'A ficha de qualquer coisa.', UI.pares([['Responsável', UI.pessoa(a, false, 'p')], ['Nível', 'Escrita'], ['Desde', UI.dataCurta(new Date())]]), `UI.pares([['Responsável', UI.pessoa(p)], ['Nível', 'Escrita']])`),
    ifExemplo('Vazio e carregando', 'O vazio fala em NRO Serif e dá o próximo passo. O esqueleto tem a forma do que vem.', UI.vazio({ titulo:'Tudo em dia', texto:'Quando algo precisar de você, aparece aqui primeiro.' }) + UI.esqueleto(2), `UI.vazio({ titulo:'Tudo em dia', texto:'…', acaoHtml })\nUI.esqueleto(4)`),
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
    ifExemplo('O caminho de um pedido', 'Onde está, com quem e o que vem depois. O pulso marca o que já se cumpriu.', ifCaminho(), `UI.caminho([{ nome:'Gestão', situacao:'agora', texto:'desde ontem', pessoa }])`),
    ifExemplo('O dia num traço', 'A linha é o expediente; cada compromisso é um pulso.', UI.dia({ eventos:[ev('09:00', '10:00', 'Reunião geral'), ev('14:00', '16:00', 'Ensaio na bancada')] }), `UI.dia({ eventos:[{ inicio, fim, titulo, href }] })`),
    ifExemplo('Histórico', 'O que aconteceu, em frases, com quem fez.', UI.tempo([{ autor:b, textoHtml:`<b>${esc(b?.nome || '')}</b> pediu escrita no repositório firmware`, quando:new Date(Date.now() - 9e7), fala:'Preciso corrigir o driver do encoder.' }, { autor:a, textoHtml:`<b>${esc(a?.nome || '')}</b> aprovou`, quando:new Date(Date.now() - 36e5) }]), `UI.tempo([{ autor, textoHtml, quando, fala }])`),
    ifExemplo('Índice', 'Catálogo do que se pode pedir ou abrir. Nome grande, uma frase, nenhum cartão.', UI.indice([{ titulo:'Acesso a um sistema', detalhe:'Repositório, pasta, ferramenta', href:'#/interface/padroes' }, { titulo:'Declaração', detalhe:'Participação e horas, em PDF', href:'#/interface/padroes' }]), `UI.indice([{ titulo, detalhe, href }])`)
  ].join('');
}
