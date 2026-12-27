/* O cartão de atividade por dentro: de onde ele veio e a decisão do pedido, a
   checklist, as pessoas e etiquetas, a descrição, o @, os comentários,
   espelhar, mover, arquivar. Depois, os grupos na ficha e a preferência de
   e-mail, que nasceram na mesma leva. O quadro está em quadro-e-acesso.mjs. */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const ler = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const stub = ler('./stub-supabase.js') + '\n' + ler('./stub-acessos.js');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0, n = 0;
const confere = (nome, ok, detalhe) => { n++; if (!ok) falhas++; console.log(`${ok ? 'ok     ' : 'FALHOU '}${nome}${ok || detalhe === undefined ? '' : ', veio ' + JSON.stringify(detalhe)}`); };
async function abrir({ vp = { width:1440, height:960 }, hash = '#/', cheio } = {}){
  const ctx = await nav.newContext({ viewport:vp, reducedMotion:'reduce' }), p = await ctx.newPage(), erros = [];
  p.on('pageerror', e => erros.push('PAGEERROR: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/net::|Failed to load resource/.test(m.text())) erros.push('CONSOLE: ' + m.text()); });
  await p.route('**/*supabase*.js', r => /stub/.test(r.request().url()) ? r.continue() : r.fulfill({ status:200, contentType:'application/javascript', body:stub + (cheio ? '\n' + ler('./stub-atividades.js') : '') }));
  await p.route(/^https?:\/\/(?!localhost)(?!.*supabase.*\.js)/, r => r.abort());
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])', { timeout:9000 }); await p.waitForTimeout(900);
  return { ctx, p, erros };
}
const ir = async (p, h, espera = 900) => { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(espera); };
const hash = p => p.evaluate(() => location.hash);
const texto = (p, s) => p.locator(s).first().textContent({ timeout:2500 }).then(t => t.replace(/\s+/g, ' ').trim()).catch(() => null);
const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(r => r.nome === n).map(r => r.p?.p || r.p), nome);
const semRolagemLateral = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/* ---------- 1. o selo de origem no quadro ---------- */
{
  const { ctx, p, erros } = await abrir({ hash:'#/atividades/DEP', cheio:true });
  confere('o cartão que veio de solicitação diz isso', /de solicitação/.test(await texto(p, '.n-kan-cartao:has(.n-cod:text-is("DEP-1"))') || ''));
  await ir(p, '#/atividades/ORT');
  confere('o que não veio não diz', !/de solicitação/.test(await texto(p, '#kanban') || ''));

  /* ---------- 2. o bloco de origem ---------- */
  await ir(p, '#/atividades/card/DEP-1');
  const o = await p.evaluate(() => ({ t:document.querySelector('#cd-origem h3')?.textContent, tx:document.querySelector('#cd-origem').textContent, campos:[...document.querySelectorAll('#cd-origem dt')].map(x => x.textContent), html:document.querySelector('#cd-origem').innerHTML }));
  confere('a origem: que tipo de pedido, de quem e o protocolo', /acesso/i.test(o.t || '') && /Carla Mendonça/.test(o.tx) && /SOL26-0001/.test(o.tx), o);
  confere('os campos do pedido, sem os códigos internos', ['Solicitante', 'Solicitação', 'Situação', 'Item solicitado', 'Justificativa', 'Prazo'].every(c => o.campos.includes(c)) && !o.campos.some(c => /_id/.test(c)), o.campos);
  confere('o texto que a pessoa escreveu aparece literal, e não como HTML', o.html.includes('&lt;b&gt;nova') && await p.locator('#cd-origem b:text-is("nova")').count() === 0);

  /* ---------- 3. decidir pela peça do pedido ---------- */
  confere('o próximo passo é decidir o pedido', await texto(p, '#cd-proximo') === 'Decidir solicitação');
  await p.click('#cd-proximo'); await p.waitForSelector('.dec-folha[open] [data-dec="recusar"]');
  await p.click('.dec-folha [data-dec="recusar"]'); await p.click('.dec-folha [data-dec="recusar-ok"]'); await p.waitForTimeout(250);
  confere('recusar sem dizer por quê é barrado', /motivo/i.test(await texto(p, '#dec-nota-er') || ''), await texto(p, '#dec-nota-er'));
  confere('e nada foi decidido', await p.evaluate(() => window.__dominio.pedidos.find(q => q.protocolo === 'SOL26-0001').estado) === 'em_aprovacao');
  await p.click('.dec-folha [data-dec="voltar"]'); await p.click('.dec-folha [data-dec="aprovar"]'); await p.waitForTimeout(900);

  /* ---------- 4. aprovar, e o cartão acompanhar ---------- */
  const d = (await rpcs(p, 'pedido_decidir')).at(-1);
  confere('aprovar vai com o pedido, a etapa e a decisão', d?.id === 's1' && !!d.etapa && d.decisao === 'aprovar', d);
  confere('pelo caminho novo, nunca pelo antigo', (await rpcs(p, 'pessoal_solicitacao_decidir')).length === 0 && await p.evaluate(() => window.__decisao === undefined));
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  confere('fechar a decisão devolve o cartão, que já conta o resultado', await p.locator('.cd-folha[open]').count() === 1 && /Aprovada/.test(await texto(p, '#cd-origem') || '') && await texto(p, '#cd-proximo') !== 'Decidir solicitação', [await texto(p, '#cd-origem'), await texto(p, '#cd-proximo')]);
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}

/* ---------- 5. o cartão por dentro ---------- */
{
  const { ctx, p, erros } = await abrir({ hash:'#/atividades/ORT' });
  const c1 = await p.evaluate(() => { const c = [...document.querySelectorAll('.n-kan-cartao')].find(x => x.querySelector('.n-cod').textContent === 'ORT-1');
    return { ets:[...c.querySelectorAll('.n-kan-et')].map(e => e.textContent), rostos:c.querySelectorAll('.avx').length, cores:[...c.querySelectorAll('.n-kan-et')].map(e => getComputedStyle(e).backgroundColor), t:c.textContent }; });
  confere('o cartão mostra as etiquetas, cada uma com cor', c1.ets.join() === 'Firmware,Bancada 2' && c1.cores[0] !== c1.cores[1] && !c1.cores.includes('rgba(0, 0, 0, 0)'), c1);
  confere('as duas pessoas (responsável e incluída) e a checklist 1/3', c1.rostos === 2 && /1\/3/.test(c1.t), c1);
  const cods = () => p.evaluate(() => [...document.querySelectorAll('.n-kan-cartao .n-cod')].map(x => x.textContent).sort().join());
  await p.selectOption('[data-n-filtro="etiqueta"]', { label:'Bancada 2' }).catch(() => p.selectOption('[data-n-filtro="etiqueta"]', 'Bancada 2')); await p.waitForTimeout(200);
  confere('o quadro filtra por etiqueta', await cods() === 'ORT-1', await cods());
  await p.selectOption('[data-n-filtro="etiqueta"]', ''); await p.fill('[data-n-busca]', 'firmware'); await p.waitForTimeout(200);
  confere('a busca acha pela etiqueta', await cods() === 'ORT-1,ORT-2', await cods());
  await p.fill('[data-n-busca]', ''); await p.waitForTimeout(100);

  await ir(p, '#/atividades/card/ORT-1', 1200);
  const card = await p.evaluate(() => ({
    negrito:document.querySelector('#cd-desc strong')?.textContent, tarefas:[...document.querySelectorAll('#cd-desc li.tarefa')].map(l => l.className),
    pessoas:[...document.querySelectorAll('#cd-pessoas .pessoa-chip .nm')].map(x => x.textContent), ets:[...document.querySelectorAll('#cd-etiquetas .atv-et')].map(x => x.dataset.et),
    itens:document.querySelectorAll('#ck-corpo .ck-item').length, conta:document.querySelector('.ck-topo .n')?.textContent,
    link:document.querySelector('#ck-corpo .ck-item a.md-cod')?.getAttribute('href'), marcou:document.querySelector('#cm-c1 .cm-marcou')?.textContent.replace(/\s+/g, ' ').trim() }));
  confere('a descrição se lê em Markdown, com as tarefas', card.negrito === 'multímetro' && card.tarefas.join() === 'tarefa feita,tarefa', card);
  confere('as outras pessoas e as etiquetas no cartão', card.pessoas.join() === 'Ana Figueiredo' && card.ets.join() === 'Firmware,Bancada 2', card);
  confere('a checklist com a conta, e o código no item vira link', card.itens === 3 && card.conta === '1/3' && card.link === '#/arquivos/NRO-PES-007', card);
  confere('a menção antiga (sem @ no texto) aparece como "Marcou"', card.marcou === 'Marcou: @Bruno Tavares', card.marcou);

  /* a checklist */
  await p.click('#ck-corpo .ck-item:nth-child(2) input[type=checkbox]'); await p.waitForTimeout(500);
  confere('marcar um item grava e soma', JSON.stringify((await rpcs(p, 'atividade_checklist')).at(-1)) === '{"acao":"item_marcar","item_id":"ci2","feito":true}'
    && await texto(p, '.ck-topo .n') === '2/3', await texto(p, '.ck-topo .n'));
  await p.fill('#ck-corpo textarea.ck-in', '- [x] Pedir o cabo\n- [ ] Trocar o conector');
  await p.press('#ck-corpo textarea.ck-in', 'Enter'); await p.waitForTimeout(700);
  confere('colar uma lista cria um item por linha, com o marcado', await texto(p, '.ck-topo .n') === '3/5'
    && await p.evaluate(() => document.querySelectorAll('#ck-corpo .ck-item').length) === 5, await texto(p, '.ck-topo .n'));
  await p.click('#cd-checks .cd-sec-topo .btn'); await p.waitForTimeout(300);
  await p.fill('#ckn-tit', 'Depois de ligar'); await p.fill('#ckn-itens', 'Anotar a leitura'); await p.click('#ckn-btn'); await p.waitForTimeout(800);
  confere('uma checklist nova, com o título e o item', (await p.evaluate(() => [...document.querySelectorAll('.ck-topo h4')].map(h => h.textContent))).join() === 'Antes de ligar,Depois de ligar');

  /* as pessoas e as etiquetas, pelo seletor */
  await p.click('#cd-add-pessoa'); await p.waitForTimeout(200);
  await p.fill('#sel-q', 'carla'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  const pes = (await rpcs(p, 'atividade_editar')).at(-1);
  confere('o seletor inclui a Carla', JSON.stringify(pes?.pessoas) === '[4,17]', pes);
  await p.mouse.click(1000, 105); await p.waitForTimeout(1000);
  confere('ao fechar, o cartão volta com ela', (await p.evaluate(() => [...document.querySelectorAll('#cd-pessoas .pessoa-chip .nm')].map(x => x.textContent))).join() === 'Ana Figueiredo,Carla Mendonça');
  await p.click('#cd-add-etiqueta'); await p.waitForTimeout(200);
  const opcoes = await p.evaluate(() => [...document.querySelectorAll('.sel-op .nm')].map(x => x.textContent));
  confere('as etiquetas do quadro são as opções', opcoes.includes('Firmware') && opcoes.includes('Bancada 2'), opcoes);
  await p.fill('#sel-q', 'Urgente'); await p.waitForTimeout(150);
  confere('o que não existe se cria', await p.locator('.sel-op:has-text("Criar \\"Urgente\\"")').count() === 1);
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  confere('e entra no cartão', JSON.stringify((await rpcs(p, 'atividade_editar')).at(-1)?.etiquetas) === '["Firmware","Bancada 2","Urgente"]');
  await p.keyboard.press('Escape'); await p.waitForTimeout(1000);

  /* a descrição */
  await p.click('#cd-desc p'); await p.waitForTimeout(200);
  confere('editar a descrição tem a barra de formatação', await p.locator('#cd-desc .md-barra .md-bt').count() >= 6);
  await p.fill('#cd-desc-in', 'Trocar o **conector** e ver ORT-2.');
  await p.click('#cd-desc-alt'); await p.waitForTimeout(100);
  confere('"Ver" mostra o texto desenhado, com o código como link', await p.evaluate(() => document.querySelector('#cd-desc-ver strong')?.textContent === 'conector'
    && document.querySelector('#cd-desc-ver a.md-cod')?.getAttribute('href') === '#/atividades/card/ORT-2'));
  await p.click('#cd-desc .btn.solid'); await p.waitForTimeout(900);
  confere('salvar grava o Markdown', (await rpcs(p, 'atividade_editar')).at(-1)?.descricao === 'Trocar o **conector** e ver ORT-2.');

  /* campos do cartão: salvam sem redesenhar, e o de texto espera ~1,5 s */
  await p.evaluate(() => { const i = document.querySelector('.cd-campos input[type=number]'); i.dataset.marca = '1'; i.focus(); });
  await p.keyboard.type('7');
  const nAntes = (await rpcs(p, 'atividade_editar')).length;
  await p.waitForTimeout(600);
  confere('o texto não salva a cada tecla', (await rpcs(p, 'atividade_editar')).length === nAntes);
  await p.waitForTimeout(1500);
  confere('salva ~1,5 s após a última tecla, sem trocar o campo nem tirar o foco', (await rpcs(p, 'atividade_editar')).at(-1)?.estimativa_h === '74'
    && await p.evaluate(() => document.activeElement?.dataset.marca === '1'));
  await p.selectOption('.cd-campos label:has-text("Prioridade") select', 'baixa'); await p.waitForTimeout(500);
  confere('o campo de escolha salva na hora e continua o mesmo', await p.evaluate(() => document.querySelector('.cd-campos input[type=number]')?.dataset.marca === '1'));

  /* o @ */
  await p.click('#cd-coment'); await p.keyboard.type('Pode ver isso, @bru');
  await p.waitForSelector('.menc-pop', { timeout:3000 }).catch(() => {});
  /* a conversa pode terminar de carregar com a lista aberta, e o campo anda: a lista vai atrás no quadro seguinte */
  await p.waitForFunction(() => { const r = q => document.querySelector(q)?.getBoundingClientRect(), a = r('.menc-pop'), t = r('#cd-coment'), o = `${t?.top},${a?.top}`, igual = window.__ondeMenc === o; window.__ondeMenc = o; return a && igual; }, null, { timeout:3000, polling:120 }).catch(() => {});
  const pop = await p.evaluate(() => ({ nomes: [...document.querySelectorAll('.menc-pop .menc-op .nm')].map(x => x.textContent),
    perto: (() => { const a = document.querySelector('.menc-pop')?.getBoundingClientRect(), t = document.getElementById('cd-coment').getBoundingClientRect();
      /* sem espaço embaixo, a lista abre em cima da linha do cursor */
      return a ? (a.top >= t.top && a.top <= t.bottom + 30) || (a.bottom <= t.bottom && a.bottom >= t.top - 30) : false; })(), caixas: (() => { const f = q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && [r.top, r.bottom].map(Math.round); }; return [f('.menc-pop'), f('#cd-coment'), innerHeight]; })() }));
  confere('digitar @ abre a lista, filtrada, perto do cursor', pop.nomes.join() === 'Bruno Tavares' && pop.perto, pop);
  /* com a lista aberta, o que vem acima do campo cresce: a lista acompanha */
  const anda = await p.evaluate(async () => { const q = x => document.querySelector(x).getBoundingClientRect(), dist = () => Math.round(q('.menc-pop').top - q('#cd-coment').top), y0 = q('#cd-coment').top, d0 = dist();
    const n = document.createElement('div'); n.style.height = '60px'; document.querySelector('#cd-sec-conversa').prepend(n); await new Promise(r => setTimeout(r, 120));
    const y1 = q('#cd-coment').top, b = q('.menc-pop'), t = q('#cd-coment'), perto = (b.top >= t.top && b.top <= t.bottom + 30) || (b.bottom <= t.bottom && b.bottom >= t.top - 30); n.remove(); await new Promise(r => setTimeout(r, 60)); return { andou:Math.round(y1 - y0), perto, d0 }; });
  confere('se o campo anda com a lista aberta, ela vai junto', anda.andou !== 0 && anda.perto, anda);
  await p.keyboard.press('Enter');
  confere('Enter põe o nome no texto', await p.inputValue('#cd-coment') === 'Pode ver isso, @Bruno Tavares ');
  await p.keyboard.type('e a @Carla Mendonça?'); await p.keyboard.press('Escape');
  await p.click('#cd-btn'); await p.waitForTimeout(900);
  const marcados = await p.evaluate(() => window.__comentario?.mencionados);
  confere('comentar manda quem foi marcado', JSON.stringify(marcados) === '[11,17]', marcados);
  const mencs = await p.evaluate(() => [...document.querySelectorAll('.cd-coments .cm:last-child .cm-cp a.mencao')].map(a => [a.textContent, a.getAttribute('href')]));
  confere('e o comentário mostra as menções destacadas, com link', JSON.stringify(mencs) === '[["@Bruno Tavares","#/pessoas/11"],["@Carla Mendonça","#/pessoas/17"]]', mencs);

  /* corrigir o próprio comentário */
  await p.click('.cd-coments .cm:last-child .cm-acs button:text("Editar")'); await p.waitForTimeout(200);
  await p.fill('.cd-coments textarea', 'Pode ver isso, @Carla Mendonça?');
  await p.click('.cd-coments .btn.solid'); await p.waitForTimeout(900);
  const ed = (await rpcs(p, 'atividade_comentario_editar'))[0];
  confere('corrigir o comentário grava o texto e as menções novas', ed?.corpo === 'Pode ver isso, @Carla Mendonça?' && JSON.stringify(ed?.mencionados) === '[17]', ed);
  confere('e ele fica marcado como editado', /editado/.test(await texto(p, '.cd-coments .cm:last-child .cm-tp')));

  /* espelhar em outro quadro (2.18.0): o mesmo cartão nos dois */
  await p.click('#cd-mais'); await p.click('#n-menu-aberto button:has-text("Espelhar")'); await p.waitForTimeout(300);
  const destinos = await p.evaluate(() => [...document.querySelectorAll('#cp-grupo option')].map(o => o.textContent.trim()));
  confere('o destino é um quadro que você edita, fora os do cartão', destinos.join() === 'DEP Depto de Pessoal', destinos);
  await p.selectOption('#cp-grupo', '3');
  await p.click('#cp-btn'); await p.waitForTimeout(1500);
  const es = (await rpcs(p, 'atividade_espelhar'))[0];
  confere('espelhar é a opção padrão e manda o cartão e o quadro', es?.grupo_id === 3 && !!es?.id && !(await rpcs(p, 'atividade_mover')).length, es);
  const qds = await p.evaluate(() => [...document.querySelectorAll('#cd-quadros .cd-quadro')].map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  confere('o cartão mostra os quadros, o principal primeiro', qds.length === 2 && /ORT Órtese, principal/.test(qds[0]) && /DEP Depto de Pessoal/.test(qds[1]), qds);
  await ir(p, '#/atividades/DEP', 1100);
  confere('e aparece no quadro do espelho, marcado', await p.locator('.n-kan-cartao:has(.n-cod:text-is("ORT-1")) .n-kan-sinal[data-dica^="Também em"]').count() === 1);
  await ir(p, '#/atividades/card/ORT-1', 1100);
  await p.click('#cd-quadros .cd-quadro .x'); await p.waitForTimeout(300);
  await p.click('#modal .btn.solid'); await p.waitForTimeout(1200);
  const tira = (await rpcs(p, 'atividade_espelho_remover'))[0];
  confere('tirar o espelho manda o quadro', tira?.grupo_id === 3 && await p.locator('#cd-quadros').count() === 0, tira);

  /* mover: o cartão passa para o outro quadro e este fica arquivado */
  await p.click('#cd-mais'); await p.click('#n-menu-aberto button:has-text("Espelhar")'); await p.waitForTimeout(300);
  await p.selectOption('#cp-grupo', '3'); await p.check('#cp-modo-mover');
  await p.click('#cp-btn'); await p.waitForTimeout(1500);
  const mv = (await rpcs(p, 'atividade_mover'))[0];
  confere('mover manda o destino', mv?.grupo_id === 3, mv);
  confere('e abre o cartão novo, que diz de onde veio', await hash(p) === '#/atividades/card/DEP-2' && /Cópia de ORT-1/.test(await texto(p, '.cd-copia') || ''), [await hash(p), await texto(p, '.cd-copia')]);

  /* os arquivados */
  await ir(p, '#/atividades/ORT/arquivadas', 1100);
  const arq = await p.evaluate(() => [...document.querySelectorAll('#arq-lista .arq .n-cod')].map(x => x.textContent));
  confere('o ORT-1 (movido, arquivado) e o ORT-4 estão nos arquivados', arq.sort().join() === 'ORT-1,ORT-4', arq);
  await p.click('.arq:has(.n-cod:text-is("ORT-4")) .btn'); await p.waitForTimeout(900);
  confere('restaurar devolve ao quadro', JSON.stringify((await rpcs(p, 'atividade_editar')).at(-1)) === '{"id":"t5","arquivada":false}'
    && !(await p.evaluate(() => [...document.querySelectorAll('#arq-lista .arq .n-cod')].map(x => x.textContent))).includes('ORT-4'));
  await ir(p, '#/atividades/card/ORT-1', 1100);
  confere('o cartão arquivado abre pelo código, com o aviso e o restaurar', /Arquivada/.test(await texto(p, '.cd-folha .n-nota') || '')
    && await p.locator('.cd-folha .n-nota .btn:text("Restaurar")').count() === 1);

  /* atividade nova com pessoas e etiquetas */
  await ir(p, '#/atividades/ORT', 1000);
  await p.evaluate(() => modalNovaAtividade('a_fazer', '', atividades.quadro.gid)); await p.waitForTimeout(300);
  await p.fill('#na-tit', 'Montar o suporte novo');
  await p.check('#na-pes input[value="17"]', { force:true });
  await p.click('#na-ets-sug [data-et="Firmware"]');
  await p.fill('#na-ets-in', 'firmware'); await p.press('#na-ets-in', 'Enter');
  await p.fill('#na-ets-in', 'Mecânica'); await p.press('#na-ets-in', 'Enter');
  confere('as etiquetas entram uma vez só, com a grafia do quadro', (await p.evaluate(() => [...document.querySelectorAll('.atv-ets .atv-et')].map(x => x.firstChild.textContent.trim()))).join() === 'Firmware,Mecânica');
  await p.click('#na-btn'); await p.waitForTimeout(900);
  const cr = (await rpcs(p, 'atividade_criar')).at(-1);
  confere('a atividade nova vai com as outras pessoas e as etiquetas', JSON.stringify(cr?.pessoas) === '[17]' && JSON.stringify(cr?.etiquetas) === '["Firmware","Mecânica"]', cr);
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}
{
  /* quem só lê o quadro vê tudo, sem os controles */
  const { ctx, p, erros } = await abrir({ hash:'#/atividades/card/SIN-1' });
  await p.click('#cd-mais'); const menu = (await p.locator('#n-menu-aberto [role^=menuitem]').allTextContents()).join('|');
  const v = await p.evaluate(() => ({ addPessoa:!!document.getElementById('cd-add-pessoa'), addEt:!!document.getElementById('cd-add-etiqueta'), novaCk:!!document.querySelector('#cd-checks .cd-sec-topo .btn'), etapa:!!document.querySelector('.cd-etapas button') }));
  confere('no quadro que só lê: sem pôr pessoa, etiqueta, checklist, etapa ou arquivar', !v.addPessoa && !v.addEt && !v.novaCk && !v.etapa && !/Arquivar|Espelhar/.test(menu), [v, menu]);
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ vp:{ width:390, height:844 }, hash:'#/atividades/card/ORT-1' });
  confere('no celular, o cartão aberto sem rolagem lateral', await semRolagemLateral(p) && await p.evaluate(() => { const c = document.querySelector('.cd-folha .n-folha-corpo'); return c.scrollWidth <= c.clientWidth; }));
  await ctx.close();
}

/* ---------- 6. a preferência de e-mail (em Conta, e grava na hora) ---------- */
{
  const { ctx, p, erros } = await abrir({ vp:{ width:1340, height:1100 }, hash:'#/conta/avisos' });
  await p.waitForSelector('#pn-canais [data-cat]', { timeout:5000 });
  confere('uma linha por assunto', await p.locator('#pn-canais [data-cat]').count() === 9, await p.locator('#pn-canais [data-cat]').count());
  const em = '#pn-canais [data-cat="atividades"] select'; confere('atividades chega na hora', /hora|imediat/i.test(await p.locator(em + ' option:checked').textContent()), await p.inputValue(em));
  await p.selectOption(em, 'nunca'); await p.waitForTimeout(500);
  const pr = await p.evaluate(() => window.__canais?.canais?.find(c => c.categoria === 'atividades') ?? null); confere('escolher "nunca" grava', pr?.email === 'nunca', pr);
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}

/* ---------- 7. os grupos na ficha ----------
   Por último: é tela de Pessoas, e uma quebra lá não pode esconder as conferências das atividades. */
{
  const { ctx, p, erros } = await abrir({ vp:{ width:1340, height:1100 }, hash:'#/pessoas/4' });
  await p.waitForSelector('#ficha-body', { timeout:9000 });
  /* na 3.0 editar troca de parte: ficEditar abre os dados, e os grupos estão lá */
  await p.waitForFunction(() => gestao.ficha?.pronta, null, { timeout:9000 }); await p.click('button:has-text("Editar dados")'); await p.waitForSelector('.pills-ed', { timeout:9000 });
  const g = () => p.inputValue('#f-grupos');
  confere('os grupos da pessoa entram como pílulas', (await p.locator('.pill-ed').allTextContents()).length === 2 && await g() === 'Órtese, Gestão', await g());
  confere('o campo sugere os grupos do catálogo', await p.locator('#dl-grupos-ed option').count() > 3);
  await p.fill('#pe-in', 'sinais'); await p.press('#pe-in', 'Enter'); confere('escrito de outro jeito, casa com o catálogo', await g() === 'Órtese, Gestão, Sinais', await g());
  await p.fill('#pe-in', 'ÓRTESE'); await p.press('#pe-in', 'Enter'); confere('repetir não duplica', await g() === 'Órtese, Gestão, Sinais', await g());
  await p.fill('#pe-in', 'Firmware, Marca'); await p.press('#pe-in', 'Enter'); confere('colar uma lista com vírgulas vira várias', await p.locator('.pill-ed').count() === 5, await g());
  await p.locator('.pill-ed button').first().click(); confere('o x tira', !/Órtese/.test(await g()), await g());
  await p.press('#pe-in', 'Backspace'); confere('Backspace no campo vazio tira a última', await p.locator('.pill-ed').count() === 3, await g());
  confere('sem erro de página na ficha', !erros.length, erros);
  await ctx.close();
}
console.log(falhas ? `\n${falhas} de ${n} falharam` : `\n${n} verificações passaram`);
await nav.close(); process.exit(falhas ? 1 : 0);
