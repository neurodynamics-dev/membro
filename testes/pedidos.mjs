/* Pedidos (3.0.0): o caminho inteiro de um acesso e tudo o que sai dele.
   Dono: a área de pedidos.
   A pessoa pede (#/pedidos), quem lidera decide, quem cuida do sistema
   libera, e a pessoa vê "Acesso concedido". Também: recusar e refazer,
   perguntar e responder, passar adiante, "não sei qual", aprovar vários, os
   outros serviços, a ouvidoria, os fluxos e a simulação, os endereços antigos,
   o banco sem as funções da 3.0.0, e o celular.
   Rode com o portal servido da raiz: python3 -m http.server 8765
     node testes/pedidos.mjs [parte]   uma parte só: caminho, volta, qual,
                                       lote, servicos, fluxos, antigo, celular */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const ler = f => readFileSync(new URL(f, import.meta.url), 'utf8'), STUB = ler('./stub-supabase.js') + '\n' + ler('./stub-acessos.js'), SO = process.argv[2];
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', env:{ ...process.env, LANG:'C.UTF-8', LC_ALL:'C.UTF-8' } });
let falhas = 0;
const confere = (nome, ok, detalhe) => { console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`); if (!ok) falhas++; };
const ANA = 4, BRUNO = 11, FABIO = 12, HELENA = 13, GABI = 21, ELISA = 31, RENATA = 33;

async function abrir({ vp = { width:1440, height:960 }, hash = '#/pedidos', teste = null, quem = null, dia = null } = {}){
  const ctx = await nav.newContext({ viewport:vp, reducedMotion:'reduce', hasTouch:vp.width < 700 }), p = await ctx.newPage(), erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:STUB }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent|brand\.neurodynamics/, r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem('nd.menu', 'aberto'); } catch(_){} });
  if (dia) await p.clock.install({ time:new Date(dia) });
  if (teste) await p.addInitScript(t => { window.__teste = { ...(window.__teste || {}), ...t }; }, teste);
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])'); await p.waitForTimeout(900);
  /* as funções de antes não ficam em __rpcs: anota tudo o que o portal pede */
  await p.evaluate(() => { const r = sb.rpc.bind(sb); sb.rpc = (nome, a) => { (window.__todas ||= []).push({ nome, p:a?.p ?? a }); return r(nome, a); }; });
  if (quem) await como(p, quem, hash);
  return { ctx, p, erros };
}
const ir = async (p, h, espera = 700) => { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(espera); };
const como = async (p, r, h) => { await p.evaluate(x => window.__demo.entrarComo(x), r); await p.waitForTimeout(700); if (h) await ir(p, h, 900); };
const texto = (p, s = '#main') => p.locator(s).first().innerText().catch(() => '');
const pedido = (p, prot) => p.evaluate(x => { const q = __dominio.pedidos.find(y => y.protocolo === x); return q && { estado:q.estado, etapa:q.etapas.find(e => ['aberta', 'aguarda_resposta'].includes(e.estado))?.chave || null, nivel:q.nivel, dias:q.dias, item:q.item, para:q.para, dados:q.dados, motivo:q.motivo, refaz:q.refaz }; }, prot);
const chamadas = (p, nome) => p.evaluate(n => (window.__todas || []).filter(c => c.nome === n).map(c => c.p), nome);
const parte = async (nome, fazer) => { if (SO && SO !== nome) return; console.log(`\n${nome}`); await fazer(); };
const prot = p => p.evaluate(() => location.hash.split('/').pop());

/* ---------- o caminho inteiro ---------- */
await parte('caminho', async () => {
  const { ctx, p, erros } = await abrir({ quem:ELISA });
  confere('o título está na tela e o campo tem nome', await p.locator('label[for="ped-q"]').innerText() === 'Nova solicitação');
  confere('os serviços vêm em quatro grupos', await p.locator('.ped-grupos .n-secao').count() === 4);
  confere('o que a equipe usa e a pessoa não tem aparece primeiro', /Usados pela equipe/.test(await texto(p, '#ped-cat .n-secao')));
  await p.fill('#ped-q', 'altium'); await p.waitForTimeout(500);
  confere('a busca acha o sistema', /Altium 365/.test(await texto(p, '#ped-res .n-item')));
  confere('a busca termina numa solicitação com o que foi escrito', /altium[\s\S]*Encaminhado pelo Depto\. de Pessoal/.test(await texto(p, '#ped-res')));
  await p.fill('#ped-q', 'git'); await p.waitForTimeout(500);
  confere('"git" traz GitHub, não "digital"', /GitHub/.test(await texto(p, '#ped-res .n-item')) && !/biom/i.test(await texto(p, '#ped-res')));
  await p.fill('#ped-q', 'altium'); await p.waitForTimeout(500); await p.press('#ped-q', 'Enter'); await p.waitForTimeout(900);
  confere('Enter abre o primeiro resultado', /#\/pedidos\/novo\/acesso\/altium$/.test(p.url()), p.url());
  confere('uma pergunta de cada vez: a segunda espera', await p.locator('.ped-espera').count() === 1 && await p.locator('#ped-motivo').count() === 0);
  confere('o caminho aparece antes de enviar', /Bruno Tavares/.test(await texto(p, '#ped-lado')) && /Liberação/.test(await texto(p, '#ped-lado')));
  await p.click('#ped-passo .btn.solid'); await p.waitForTimeout(300);
  confere('a respondida vira uma linha com Mudar', await p.locator('.ped-dito .btn').count() === 1);
  await p.click('#ped-envia'); confere('sem motivo não envia, e diz o que falta', /Informe o projeto ou a atividade/.test(await texto(p, '#ped-motivo-er')));
  confere('diz para quem vai e até quando', /Primeira etapa: Bruno Tavares, até/.test(await texto(p, '#ped-quem')));
  await p.fill('#ped-motivo', 'Rever a placa do eletrodo seco com o Bruno.'); await p.click('#ped-envia'); await p.waitForTimeout(900);
  const n = await prot(p);
  confere('enviado: a página do pedido diz com quem está', /^SOL/.test(n) && /Solicitação enviada/.test(await texto(p)) && /Com Bruno Tavares/.test(await texto(p, '.dec-agora')), n);
  await ir(p, '#/pedidos/meus'); confere('Minhas solicitações mostra com quem está', /Altium 365[\s\S]*Com Bruno Tavares/.test(await texto(p)));

  await como(p, BRUNO, '#/pedidos/atendimento');
  confere('a fila abre em Para decidir', await p.locator('.ped-num a[aria-current]').innerText().then(t => /Para decidir/.test(t)));
  await p.locator('#ped-tab tbody tr', { hasText:'Altium' }).locator('.n-cobre').click(); await p.waitForTimeout(700);
  const folha = p.locator('.dec-folha');
  confere('a folha diz quem pede o quê', /Elisa solicita Altium 365/.test(await folha.innerText()) && /Rever a placa/.test(await folha.innerText()));
  await folha.locator('[data-dec="aprovar"]').click(); await p.waitForTimeout(800);
  confere('aprovado não é concedido: falta liberar', /Solicitação aprovada/.test(await folha.innerText()) && /Libere o acesso|Para liberar/.test(await folha.innerText()) && (await pedido(p, n)).estado === 'concedendo');
  confere('a decisão diz a etapa ao banco', (await chamadas(p, 'pedido_decidir')).at(-1).etapa === 'gestor');

  await como(p, GABI, '#/pedidos/atendimento/conceder');
  await p.locator('#ped-tab tbody tr', { hasText:'Altium' }).locator('.n-cobre').click(); await p.waitForTimeout(700);
  confere('Conceder só com tudo feito', await folha.locator('[data-dec="conceder"]').isDisabled());
  confere('a lista diz o que fazer lá fora e para quem', /Convidar o e-mail da NRO/.test(await folha.innerText()) && /elisa@/.test(await folha.innerText()));
  for (const c of await folha.locator('.dec-tarefa').all()) await c.check();
  await folha.locator('#dec-prova').fill('Convite 481'); await folha.locator('[data-dec="conceder"]').click(); await p.waitForTimeout(800);
  confere('Conceder acesso vira Acesso concedido', /Acesso concedido/.test(await folha.innerText()) && (await pedido(p, n)).estado === 'concluido');
  confere('a peça oferece o próximo da fila', await folha.locator('[data-dec="proximo"]').count() === 1);
  await folha.locator('[data-dec="proximo"]').click(); await p.waitForTimeout(700); confere('o próximo abre no lugar', await p.locator('.dec-folha[open]').count() === 1 && !/Altium/.test(await p.locator('.dec-folha[open] h2').first().innerText()));

  await como(p, ELISA, '#/pedidos/' + n);
  confere('quem pediu vê Acesso concedido, quem liberou e até quando', /Acesso concedido/.test(await texto(p, '.dec-agora')) && /Gabi Rocha/.test(await texto(p)) && /Vale até/.test(await texto(p)) && /Convite 481/.test(await texto(p)));
  await ir(p, '#/pedidos/novo/acesso/altium', 900); confere('pedir de novo avisa que já tem', /Acesso atual: Ver/.test(await texto(p, '#ped-passo')));
  confere('nenhum erro de página', !erros.length, erros); await ctx.close();
});

/* ---------- recusar, refazer, perguntar, responder, passar adiante, cancelar ---------- */
await parte('volta', async () => {
  const { ctx, p, erros } = await abrir({ quem:BRUNO });
  const achar = (de, item) => p.evaluate(([d, i]) => __dominio.pedidos.find(x => x.para === d && x.item === i && x.estado === 'em_aprovacao').protocolo, [de, item]);
  const n = await achar(26, 'nebula-firmware'), folha = p.locator('.dec-folha');
  await p.evaluate(x => { window.__visto = []; abrirDecisao(x, r => __visto.push(r)); }, n); await p.waitForTimeout(700);
  await folha.locator('[data-dec="recusar"]').click(); await folha.locator('[data-dec="recusar-ok"]').click();
  confere('recusar sem motivo não passa', /Informe o motivo/.test(await texto(p, '#dec-nota-er')) && (await pedido(p, n)).estado === 'em_aprovacao');
  await folha.locator('[data-dec="voltar"]').click(); await folha.locator('[data-dec="pedir_info"]').click();
  await folha.locator('#dec-nota').fill('Qual das duas placas?'); await folha.locator('[data-dec="pedir_info-ok"]').click(); await p.waitForTimeout(700);
  confere('perguntar para o prazo e avisa quem chamou', /Pergunta enviada/.test(await folha.innerText()) && (await pedido(p, n)).estado === 'aguarda_resposta' && (await p.evaluate(() => __visto.at(-1))).decisao === 'pedir_info');
  await como(p, 26, '#/pedidos/' + n);
  confere('a folha fecha quando a tela muda', await p.locator('.dec-folha[open]').count() === 0);
  confere('quem pediu vê a pergunta e onde responder', /Aguarda a sua resposta/.test(await texto(p, '.dec-agora')) && /Qual das duas placas/.test(await texto(p)));
  await p.fill('#dec-resposta', 'A versão 2.'); await p.click('[data-dec="responder"]'); await p.waitForTimeout(700);
  confere('responder devolve o pedido a quem decide', (await pedido(p, n)).estado === 'em_aprovacao' && /Com Bruno Tavares/.test(await texto(p, '.dec-agora')) && /A versão 2/.test(await texto(p)));
  await como(p, BRUNO, '#/pedidos/' + n); await p.click('[data-dec="recusar"]'); await p.fill('#dec-nota', 'Use a cópia pública do repositório.'); await p.click('[data-dec="recusar-ok"]'); await p.waitForTimeout(800);
  confere('recusado na página, com o motivo', (await pedido(p, n)).estado === 'recusado' && /Solicitação recusada[\s\S]*Use a cópia pública/.test(await texto(p, '.dec-agora')));
  await como(p, 26, '#/pedidos/' + n); await p.click('#main a:has-text("Refazer")'); await p.waitForTimeout(900);
  confere('refazer traz a resposta que veio e o motivo escrito', /Use a cópia pública/.test(await texto(p)) && /refaz=/.test(p.url()));
  if (await p.locator('#ped-passo >> text=Continuar').count()) await p.click('#ped-passo >> text=Continuar');
  confere('o motivo de antes volta preenchido', /ruído dos dois eletrodos/.test(await p.inputValue('#ped-motivo')));
  if (await p.locator('#ped-gh').count()) await p.fill('#ped-gh', 'hsales');
  await p.click('#ped-envia'); await p.waitForTimeout(900); const n2 = await prot(p); confere('o novo sabe de qual veio', (await pedido(p, n2)).refaz === n, await pedido(p, n2));
  await p.click('[data-dec="cancelar"]'); await p.waitForTimeout(300); await p.click('dialog[open] .btn.perigo'); await p.waitForTimeout(700); confere('cancelar pergunta e cancela', (await pedido(p, n2)).estado === 'cancelado');

  await como(p, BRUNO, '#/pedidos'); const m = await achar(16, 'ortese-controle'); await p.evaluate(x => { abrirDecisao(x); }, m); await p.waitForTimeout(600);
  await folha.locator('[data-dec="mais"]').click(); await p.click('text=Encaminhar'); await folha.locator('[data-dec="encaminhar-ok"]').click();
  confere('passar adiante pede para quem', /Escolha uma pessoa/.test(await texto(p, '#dec-para-er')));
  await folha.locator('#dec-para').selectOption(String(HELENA)); await folha.locator('[data-dec="encaminhar-ok"]').click(); await p.waitForTimeout(700);
  confere('passou para a Helena', /encaminhada/i.test(await folha.innerText()) && await p.evaluate(x => __dominio.pedidos.find(q => q.protocolo === x).etapas.find(e => e.estado === 'aberta').l.includes(13), m));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); confere('Esc fecha a folha', await p.locator('.dec-folha[open]').count() === 0);

  /* outra pessoa decidiu enquanto a folha estava aberta */
  await como(p, HELENA, '#/pedidos'); await p.evaluate(x => { abrirDecisao(x); }, m); await p.waitForTimeout(600);
  await p.evaluate(x => { const q = __dominio.pedidos.find(y => y.protocolo === x), e = q.etapas.find(y => y.estado === 'aberta'); Object.assign(e, { estado:'recusada', decidida_por:4, decidida_em:new Date().toISOString(), nota:'Já resolvido.' }); q.estado = 'recusado'; q.concluida_em = new Date().toISOString(); }, m);
  await folha.locator('[data-dec="aprovar"]').click(); await p.waitForTimeout(900);
  confere('se outra pessoa decidiu antes, a peça mostra como ficou', /Recusada/.test(await folha.innerText()) && await folha.locator('[data-dec="aprovar"]').count() === 0);
  /* no próprio lugar, como a Caixa usa */
  await p.keyboard.press('Escape'); const r = await p.evaluate(async x => { const d = document.createElement('div'); document.querySelector('#main').append(d); const q = await desenharDecisao(d, x); return [q?.protocolo === x, d.innerText.includes('Etapas')]; }, m); confere('desenharDecisao desenha no lugar e devolve o pedido', r[0] && r[1], r);
  confere('protocolo que não existe diz isso', await p.evaluate(async () => { const d = document.createElement('div'); document.querySelector('#main').append(d); const q = await desenharDecisao(d, 'SOL26-9999'); return q === null && /Solicitação não encontrada/.test(d.innerText); }));
  confere('nenhum erro de página', !erros.length, erros); await ctx.close();
});

/* ---------- "não sei qual", o usuário do GitHub e a redução ---------- */
await parte('qual', async () => {
  const { ctx, p, erros } = await abrir({ quem:RENATA, hash:'#/pedidos/novo/acesso/github' });
  confere('a primeira pergunta é qual', /GitHub[\s\S]*Não sei qual/.test(await texto(p, '#ped-passo')));
  await p.click('#ped-passo .n-acoes .btn'); confere('sem escolher não anda', await p.locator('#ped-motivo').count() === 0);
  await p.locator('input[value="nao_sei"]').check(); await p.waitForTimeout(300); await p.click('#ped-passo .n-acoes .btn');
  confere('"não sei qual" pede do que se trata', /Informe a descrição/.test(await texto(p, '#ped-desc-er')));
  await p.fill('#ped-desc', 'O código do controle do motor da órtese.'); await p.click('#ped-passo .n-acoes .btn'); await p.waitForTimeout(300);
  if (await p.locator('[name="ped-nivel"]').count()) await p.locator('[name="ped-nivel"]').nth(1).check(); await p.waitForTimeout(400); await p.click('#ped-passo .n-acoes .btn'); await p.waitForTimeout(300);
  await p.fill('#ped-motivo', 'Ajustar o driver de potência com o Otto.');
  confere('pede o usuário do GitHub de quem não disse', await p.locator('#ped-gh').count() === 1);
  await p.fill('#ped-gh', 'com espaço'); await p.click('#ped-envia'); confere('confere o usuário', /Use só letras, números e hífen/.test(await texto(p, '#ped-gh-er')));
  await p.fill('#ped-gh', '@renata-prates'); await p.click('#ped-envia'); await p.waitForTimeout(900);
  const n = await prot(p); confere('foi, com a descrição', (await pedido(p, n))?.dados.nao_sei === true && (await chamadas(p, 'conta_externa_salvar')).at(-1).identificador === 'renata-prates', n);
  confere('quem está fora hoje aparece em palavras', /ausente até/.test(await texto(p)), (await texto(p, '.dec-agora')).slice(0, 300));
  await como(p, ANA, '#/pedidos/' + n); await p.click('[data-dec="aprovar"]'); confere('quem decide escolhe qual antes de aprovar', /Escolha o recurso/.test(await texto(p, '#dec-item-er')));
  await p.locator('[name="dec-item"]').nth(1).check(); if (await p.locator('#dec-nivel').count()) await p.selectOption('#dec-nivel', { index:await p.locator('#dec-nivel option').count() - 1 }); await p.selectOption('#dec-dias', '30'); await p.click('[data-dec="aprovar"]'); await p.waitForTimeout(800);
  const q = await pedido(p, n); confere('aprovou o certo, com menos nível e menos tempo', q.item !== 'github' && q.dias === 30 && q.nivel === 'leitura', q);
  confere('nenhum erro de página', !erros.length, erros); await ctx.close();
});

/* ---------- aprovar vários e a segunda etapa do login ---------- */
await parte('lote', async () => {
  /* o prazo conta dias úteis: numa quarta, a fila do Bruno tem um vencido */
  const { ctx, p, erros } = await abrir({ quem:BRUNO, hash:'#/pedidos/atendimento/decidir', dia:'2026-12-23T12:00:00-03:00' });
  const linhas = await p.locator('#ped-tab tbody tr').count(), pode = await p.locator('#ped-tab [data-n-marca]').count();
  confere('só marca o que pode ir junto', pode > 0 && pode < linhas, [pode, linhas]);
  await p.fill('#ped-tab [data-n-busca]', 'zzz'); await p.waitForTimeout(300); confere('busca sem resultado diz isso', /Nada com esta busca/.test(await texto(p, '#ped-tab'))); await p.fill('#ped-tab [data-n-busca]', ''); await p.waitForTimeout(300);
  await p.locator('#ped-tab [data-n-marca]').first().check(); await p.click('text=Aprovar os marcados'); await p.waitForTimeout(400);
  confere('diz um a um o que será aprovado', /Tomás/.test(await texto(p, 'dialog[open]')), await texto(p, 'dialog[open]'));
  await p.click('dialog[open] .btn.confirma'); await p.waitForTimeout(900); confere('aprovou e a fila diminuiu', (await chamadas(p, 'pedidos_decidir')).length === 1 && await p.locator('#ped-tab tbody tr').count() === linhas - 1);
  confere('vencidos primeiro', /Venceu/.test(await texto(p, '#ped-tab tbody tr')));
  await como(p, FABIO, '#/pedidos/atendimento'); confere('quem não decide vê uma fila vazia, sem erro', /Nenhuma solicitação para (atender|decidir)/.test(await texto(p)));
  confere('nenhum erro de página', !erros.length, erros); await ctx.close();
});

/* ---------- os outros serviços ---------- */
await parte('servicos', async () => {
  const { ctx, p, erros } = await abrir({ quem:ELISA, hash:'#/pedidos/novo/afastamento' });
  await p.click('#ped-envia'); confere('afastamento: diz o que falta em cada campo', await p.locator('.n-erro:visible').count() === 3, await p.locator('.n-erro:visible').count());
  await p.fill('#ped-c-data_inicio', '2030-03-20'); await p.fill('#ped-c-data_fim', '2030-03-10'); await p.fill('#ped-c-motivo', 'Semana de provas.'); await p.click('#ped-envia');
  confere('o fim não vem antes do começo', /O fim é anterior ao início/.test(await texto(p))); await p.fill('#ped-c-data_fim', '2030-03-28'); await p.click('#ped-envia'); await p.waitForTimeout(900);
  confere('afastamento enviado, com as datas por extenso', /Com Bruno/.test(await texto(p, '.dec-agora')) && /20 de março/.test(await texto(p)), await prot(p));
  await ir(p, '#/pedidos/novo/reuniao_1_1'); confere('a conversa mostra o gestor', /Bruno Tavares/.test(await texto(p, '.ped-com'))); await p.fill('#ped-c-tema', 'O meu primeiro projeto.'); await p.click('#ped-envia'); await p.waitForTimeout(900); confere('conversa pedida', /^SOL/.test(await prot(p)));
  await ir(p, '#/pedidos/novo/desligamento'); await p.fill('#ped-c-data_prevista', '2030-03-20'); await p.fill('#ped-c-motivo', 'Intercâmbio.'); await p.click('#ped-envia'); confere('sair da equipe pede confirmação', /Marque para confirmar/.test(await texto(p)));
  await ir(p, '#/pedidos/novo/outro?texto=Ficha&descricao=A%20minha%20entrada'); confere('o endereço também traz a descrição', await p.inputValue('#ped-c-descricao') === 'A minha entrada');
  await ir(p, '#/pedidos/novo/outro?texto=crach%C3%A1'); confere('o que foi buscado vira o assunto', await p.inputValue('#ped-c-titulo') === 'crachá'); await p.fill('#ped-c-descricao', 'Perdi o meu.'); await p.click('#ped-envia'); await p.waitForTimeout(900); confere('outro assunto enviado', /^SOL/.test(await prot(p)));
  await ir(p, '#/pedidos/novo/ouvidoria'); await p.fill('#ped-ouv-msg', 'Curto.'); await p.click('#ped-ouv-bt'); confere('ouvidoria: mínimo de 15 letras', /ao menos 15 letras/.test(await texto(p, '#ped-ouv-msg-er')));
  await p.fill('#ped-ouv-msg', 'O laboratório está sem ventilação.'); await p.click('#ped-ouv-bt'); await p.waitForTimeout(700); const o = (await chamadas(p, 'portal_ouvidoria_enviar')).at(-1);
  confere('ouvidoria enviada sem nada que identifique', /Mensagem enviada/.test(await texto(p)) && Object.keys(o).sort().join() === 'p_categoria,p_mensagem', o);
  await como(p, 0, '#/pedidos'); confere('conta sem ficha: avisa, e a ouvidoria continua', /Conta sem vínculo com uma ficha/.test(await texto(p)) && /Ouvidoria/.test(await texto(p)));
  confere('nenhum erro de página', !erros.length, erros); await ctx.close();
});

/* ---------- os fluxos ---------- */
await parte('fluxos', async () => {
  const { ctx, p, erros } = await abrir({ quem:FABIO, hash:'#/pedidos/fluxos' }); await p.waitForTimeout(600);
  confere('todos leem os fluxos', await p.locator('.ped-fluxos>li').count() >= 5); confere('quem não administra não muda', await p.locator('.ped-fluxos .btn').count() === 0);
  await p.selectOption('#ped-sim select[aria-label="Sistema"]', { label:'Servidor de cálculo' }); await p.waitForTimeout(900);
  confere('a simulação segue o que se escolhe', /Bruno Tavares/.test(await texto(p, '#ped-sim-res')) && /crítico/i.test(await texto(p, '#ped-sim-res')), await texto(p, '#ped-sim-res'));
  await ir(p, '#/pedidos/fluxos/f-gestor', 900); confere('o endereço de um fluxo, para quem só lê, mostra a lista', await p.locator('#fl-salvar').count() === 0 && await p.locator('.ped-fluxos').count() === 1);
  await como(p, ANA, '#/pedidos/fluxos/f-gestor'); confere('avisa que os pedidos enviados seguem como estavam', /seguem o fluxo anterior/.test(await p.locator('.n-cab').innerHTML()));
  await p.click('text=Nova etapa'); await p.selectOption('#fl-quem-1', 'dono'); await p.waitForTimeout(200); confere('a prévia acompanha', /Responsável pelo sistema/.test(await texto(p, '#fl-previa')));
  await p.click('#fl-duas'); await p.waitForTimeout(200); confere('duas pessoas em sistema crítico vira uma etapa', /Segunda confirmação/.test(await texto(p, '#fl-previa')) && /sistema crítico/.test(await texto(p, '#fl-previa')));
  await p.locator('[aria-label="Excluir a etapa 2"]').click(); await p.click('text=Desfazer'); await p.waitForTimeout(200); confere('tirar uma etapa se desfaz', await p.locator('.fl-lista>li').count() === 3);
  await p.fill('#fl-nome', ''); await p.click('#fl-salvar'); confere('sem nome não salva', /Informe o nome/.test(await texto(p, '#fl-nome-er'))); await p.fill('#fl-nome', 'Gestor e dono'); await p.click('#fl-salvar'); await p.waitForTimeout(900);
  const f = (await chamadas(p, 'fluxo_salvar')).at(-1); confere('salvou as três etapas na ordem', f.etapas.length === 3 && f.etapas[1].quem.tipo === 'dono' && f.etapas[2].se.sensibilidade[0] === 'critico', f); confere('a lista mostra o novo nome', /Gestor e dono/.test(await texto(p, '.ped-fluxos')));
  await p.evaluate(() => { location.hash = '#/pedidos/fluxos/novo'; }); await p.waitForTimeout(700); confere('dá para criar um fluxo', /Novo fluxo/.test(await texto(p, '.n-cab')));
  confere('nenhum erro de página', !erros.length, erros); await ctx.close();
});

/* ---------- os endereços de antes e o banco sem a 3.0.0 ---------- */
await parte('antigo', async () => {
  const { ctx, p, erros } = await abrir({ quem:ELISA });
  for (const [de, para] of [['#/servicos', '#/pedidos'], ['#/servicos/solicitacoes', '#/pedidos/meus'], ['#/servicos/pedidos', '#/pedidos/meus'], ['#/servicos/acesso', '#/pedidos/novo/acesso'], ['#/servicos/afastamento', '#/pedidos/novo/afastamento'], ['#/servicos/ouvidoria', '#/pedidos/novo/ouvidoria'], ['#/servicos/naoexiste', '#/pedidos'], ['#/pedidos/novo/acesso/labbio_biometria', '#/servicos/biometria'], ['#/pedidos/novo/declaracao', '#/servicos/declaracao']]){ await ir(p, de, 900); confere(`${de} leva a ${para}`, new URL(p.url()).hash === para, new URL(p.url()).hash); }
  confere('nenhum erro de página', !erros.length, erros); await ctx.close();
  const b = await abrir({ teste:{ sem3:true } }), q = b.p; await q.waitForTimeout(600);
  confere('sem a 3.0.0 no banco: o catálogo continua', await q.locator('.ped-grupos .n-secao').count() === 4);
  await ir(q, '#/pedidos/novo/acesso', 900); await q.locator('#n-tab-ped-itens .n-cobre').first().click(); await q.waitForTimeout(800);
  if (/biometria/.test(q.url())){ await ir(q, '#/pedidos/novo/acesso', 900); await q.locator('#n-tab-ped-itens .n-cobre').nth(1).click(); await q.waitForTimeout(800); }
  await q.fill('#ped-motivo', 'Trabalhar no firmware da touca.'); await q.click('#ped-envia'); confere('sem a 3.0.0: pede por quanto tempo', /Escolha o prazo/.test(await texto(q))); await q.locator('label.n-escolha:has([name="ped-tempo"])').first().click(); await q.click('#ped-envia'); await q.waitForTimeout(900);
  const a = (await chamadas(q, 'portal_abrir_solicitacao')).at(-1); confere('sem a 3.0.0: usa o pedido de antes', a?.tipo === 'acesso' && a.dados.justificativa.length > 10 && !!a.dados.tempo_necessario, a);
  await ir(q, '#/pedidos/meus', 900); confere('sem a 3.0.0: Meus pedidos lê a tabela de sempre', await q.locator('#main .n-item').count() > 0 || /Nenhuma solicitação em andamento/.test(await texto(q)));
  for (const h of ['#/pedidos/atendimento', '#/pedidos/fluxos']){ await ir(q, h, 800); confere(`sem a 3.0.0: ${h} diz o que falta`, /atualização do banco/.test(await texto(q))); }
  confere('nenhum erro de página (sem a 3.0.0)', !b.erros.length, b.erros); await b.ctx.close();
});

/* ---------- celular ---------- */
await parte('celular', async () => {
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, quem:BRUNO }), sobra = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  confere('as seções de Solicitações ficam na faixa da casca', /Minhas solicitações/.test(await texto(p, '#lugar')) && await p.locator('.ped-secoes').count() === 0);
  for (const h of ['#/pedidos', '#/pedidos/novo/acesso', '#/pedidos/novo/acesso/figma', '#/pedidos/novo/afastamento', '#/pedidos/meus', '#/pedidos/atendimento', '#/pedidos/fluxos', '#/pedidos/novo/ouvidoria']){ await ir(p, h, 900); const x = await sobra(); confere(`${h} cabe em 390`, x <= 1, x); }
  await ir(p, '#/pedidos/atendimento', 900); await p.locator('#ped-tab tbody .n-cobre').first().click(); await p.waitForTimeout(700);
  const alto = await p.locator('.dec-folha .dec-barra .btn').evaluateAll(l => Math.min(...l.map(b => b.getBoundingClientRect().height))); confere('na folha, os botões têm 44 px', alto >= 44, alto);
  confere('nenhum erro de página (celular)', !erros.length, erros); await ctx.close();
});

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
