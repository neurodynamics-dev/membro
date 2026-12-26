/* Os cartões de Atividades (saiu de versoes-fotos-e-cartoes.mjs na 3.0.0, para rodar em paralelo). Confere, com asserção
   (sai com código 1 se algo falhar):
     no quadro   — etiquetas com cor, pessoas e a conta da checklist, o filtro e a busca por etiqueta;
     no cartão   — a descrição em Markdown (com a barra e o "Ver"), a checklist (marcar, somar, colar uma lista, lista
                   nova), as outras pessoas e as etiquetas pelo seletor (criar uma), os campos que salvam sem redesenhar,
                   o @ que marca e avisa, corrigir o próprio comentário e a menção antiga;
     entre quadros — espelhar, tirar o espelho, mover (arquiva o original), os arquivados e restaurar;
     a atividade nova com pessoas e etiquetas, e o que quem só lê não vê.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const stubDe = papel => stubAdmin.replace("papel:'admin'", `papel:'${papel}'`);
/* a versão no ar é a da casca (nucleo/config.js, desde a 3.0.0): o teste não quebra a cada versão nova */
const NO_AR = readFileSync(new URL('../nucleo/config.js', import.meta.url), 'utf8').match(/const VERSAO = '([^']+)'/)[1];
const NO_AR_RE = NO_AR.replace(/\./g, '\\.');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });

let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir({ vp = { width:1440, height:960 }, hash = '#/', stub = stubAdmin, antes } = {}){
  const ctx = await nav.newContext({ viewport: vp });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route('**/fonts.googleapis.com/**', r => r.abort());
  await p.route('**/raw.githubusercontent.com/**', r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} });
  /* 2.23.0: as pastas são o padrão de Arquivos; este teste confere a lista (trabalhos.mjs confere as pastas) */
  await p.addInitScript(() => { try { localStorage.setItem('nd.arq.visao', 'lista'); } catch(e){} });
  if (antes) await p.addInitScript(antes);
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(900);
  return { ctx, p, erros };
}
const ir = async (p, h, espera = 900) => { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(espera); };
const hash = p => p.evaluate(() => location.hash);
const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(r => r.nome === n).map(r => r.p), nome);
const semRolagemLateral = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const texto = (p, sel) => p.evaluate(s => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? null, sel);
const aceitar = async p => { await p.waitForSelector('#modal.open .btn.solid'); await p.click('#modal.open .acts .btn.solid'); await p.waitForTimeout(500); };

/* ================= OS CARTÕES ================= */
console.log('\nAtividades: os cartões mais completos');
{
  const { ctx, p, erros } = await abrir({ hash:'#/atividades/ORT' });
  await p.waitForSelector('.n-kan-cartao');
  const c1 = await p.evaluate(() => { const c = [...document.querySelectorAll('.n-kan-cartao')].find(x => x.querySelector('.n-cod')?.textContent === 'ORT-1');
    return { ets: [...c.querySelectorAll('.n-kan-et')].map(e => e.textContent), rostos: c.querySelectorAll('.atv-rostos .avx').length,
      ck: c.querySelector('.n-kan-sinal[data-dica^="Checklist"]')?.dataset.dica, cores: [...c.querySelectorAll('.n-kan-et')].map(e => [...e.classList].find(x => x.startsWith('tom-'))) }; });
  confere('o cartão mostra as etiquetas, cada uma com cor', c1.ets.join() === 'Firmware,Bancada 2' && c1.cores.every(Boolean) && c1.cores[0] !== c1.cores[1], c1);
  confere('as duas pessoas (responsável e incluída) e a checklist 1/3', c1.rostos === 2 && c1.ck === 'Checklist: 1 de 3', c1);
  confere('o quadro filtra por etiqueta', await p.locator('[data-n-filtro="etiqueta"]').count() === 1);
  await p.selectOption('[data-n-filtro="etiqueta"]', 'Bancada 2'); await p.waitForTimeout(200);
  confere('só o que tem a etiqueta', (await p.evaluate(() => [...document.querySelectorAll('.n-kan-cartao .n-cod')].map(x => x.textContent))).join() === 'ORT-1');
  await p.selectOption('[data-n-filtro="etiqueta"]', ''); await p.waitForTimeout(100);
  await p.fill('[data-n-busca]', 'firmware'); await p.waitForTimeout(200);
  confere('a busca acha pela etiqueta', (await p.evaluate(() => [...document.querySelectorAll('.n-kan-cartao .n-cod')].map(x => x.textContent))).sort().join() === 'ORT-1,ORT-2');
  await p.fill('[data-n-busca]', ''); await p.waitForTimeout(100);

  await ir(p, '#/atividades/card/ORT-1', 1200);
  const card = await p.evaluate(() => ({
    negrito: document.querySelector('#cd-desc strong')?.textContent,
    tarefas: [...document.querySelectorAll('#cd-desc li.tarefa')].map(l => l.className),
    pessoas: [...document.querySelectorAll('#cd-pessoas .pessoa-chip .nm')].map(x => x.textContent),
    ets: [...document.querySelectorAll('#cd-etiquetas .atv-et')].map(x => x.dataset.et),
    itens: document.querySelectorAll('#ck-corpo .ck-item').length, conta: document.querySelector('.ck-topo .n')?.textContent,
    link: document.querySelector('#ck-corpo .ck-item a.md-cod')?.getAttribute('href'),
    marcou: document.querySelector('#cm-c1 .cm-marcou')?.textContent.replace(/\s+/g, ' ').trim()
  }));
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
  await p.click('#cd-checks .head .btn'); await p.waitForTimeout(300);
  await p.fill('#ckn-tit', 'Depois de ligar'); await p.fill('#ckn-itens', 'Anotar a leitura'); await p.click('#ckn-btn'); await p.waitForTimeout(800);
  confere('uma checklist nova, com o título e o item', (await p.evaluate(() => [...document.querySelectorAll('.ck-topo h4')].map(h => h.textContent))).join() === 'Antes de ligar,Depois de ligar');

  /* as pessoas e as etiquetas, pelo seletor */
  await p.click('#cd-add-pessoa'); await p.waitForTimeout(200);
  await p.fill('#sel-q', 'carla'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  const pes = (await rpcs(p, 'atividade_editar')).at(-1);
  confere('o seletor inclui a Carla', JSON.stringify(pes?.pessoas) === '[4,17]', pes);
  await p.mouse.click(1300, 120); await p.waitForTimeout(1000);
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
  await p.selectOption('#cd-prioridade', { index: 0 }); await p.waitForTimeout(500);
  confere('o campo de escolha salva na hora e continua o mesmo', await p.evaluate(() => document.querySelector('.cd-campos input[type=number]')?.dataset.marca === '1'));

  /* o @ */
  await p.click('#cd-coment'); await p.keyboard.type('Pode ver isso, @bru');
  await p.waitForSelector('.menc-pop', { timeout:3000 }).catch(() => {});
  const pop = await p.evaluate(() => ({ nomes: [...document.querySelectorAll('.menc-pop .menc-op .nm')].map(x => x.textContent),
    perto: (() => { const a = document.querySelector('.menc-pop')?.getBoundingClientRect(), t = document.getElementById('cd-coment').getBoundingClientRect();
      return a ? a.top >= t.top && a.top <= t.bottom + 30 : false; })() }));
  confere('digitar @ abre a lista, filtrada, perto do cursor', pop.nomes.join() === 'Bruno Tavares' && pop.perto, pop);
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
  await p.click('#cd-mais'); await p.click('.n-menu [role^=menuitem]:has-text("Espelhar ou mover")'); await p.waitForTimeout(300);
  const destinos = await p.evaluate(() => [...document.querySelectorAll('#cp-grupo option')].map(o => o.textContent.trim()));
  confere('o destino é um quadro que você edita, fora os do cartão', destinos.join() === 'DEP Depto de Pessoal', destinos);
  await p.selectOption('#cp-grupo', '3');
  await p.click('#cp-btn'); await p.waitForTimeout(1500);
  const es = (await rpcs(p, 'atividade_espelhar'))[0];
  confere('espelhar é a opção padrão e manda o cartão e o quadro', es?.grupo_id === 3 && !!es?.id && !(await rpcs(p, 'atividade_mover')).length, es);
  const qds = await p.evaluate(() => [...document.querySelectorAll('#cd-quadros .cd-quadro')].map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  confere('o cartão mostra os quadros, o dono primeiro', qds.length === 2 && /ORT Órtese, dono/.test(qds[0]) && /DEP Depto de Pessoal/.test(qds[1]), qds);
  await ir(p, '#/atividades/DEP', 1100);
  confere('e aparece no quadro do espelho, marcado', await p.locator('.n-kan-cartao:has(.n-cod:text-is("ORT-1")) .n-kan-sinal[data-dica^="Também em"]').count() === 1);
  await ir(p, '#/atividades/card/ORT-1', 1100);
  await p.click('#cd-quadros .cd-quadro .x'); await p.waitForTimeout(300);
  await p.click('#modal .btn.solid'); await p.waitForTimeout(1200);
  const tira = (await rpcs(p, 'atividade_espelho_remover'))[0];
  confere('tirar o espelho manda o quadro', tira?.grupo_id === 3 && await p.locator('#cd-quadros').count() === 0, tira);

  /* mover: o cartão passa para o outro quadro e este fica arquivado */
  await p.click('#cd-mais'); await p.click('.n-menu [role^=menuitem]:has-text("Espelhar ou mover")'); await p.waitForTimeout(300);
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
  confere('o cartão arquivado abre pelo código, com o aviso e o restaurar', /Arquivada/.test(await texto(p, '.cd-folha .n-nota.atencao') || '')
    && await p.locator('.cd-folha .n-nota.atencao .btn:text("Restaurar")').count() === 1);

  /* atividade nova com pessoas e etiquetas */
  await ir(p, '#/atividades/ORT', 1000);
  await p.click('[aria-label="Mais do quadro"]'); await p.click('.n-menu [role^=menuitem]:has-text("Nova atividade com todos os campos")'); await p.waitForTimeout(300);
  await p.fill('#na-tit', 'Montar o suporte novo');
  await p.click('#na-pes label:has(input[value="17"])');
  await p.click('#na-ets-sug [data-et="Firmware"]');
  await p.fill('#na-ets-in', 'firmware'); await p.press('#na-ets-in', 'Enter');
  await p.fill('#na-ets-in', 'Mecânica'); await p.press('#na-ets-in', 'Enter');
  confere('as etiquetas entram como pills, sem repetir a do quadro', (await p.evaluate(() =>
    [...document.querySelectorAll('#na-ets-lista .atv-et')].map(x => x.firstChild.textContent))).join() === 'Firmware,Mecânica');
  await p.click('#na-btn'); await p.waitForTimeout(900);
  const cr = (await rpcs(p, 'atividade_criar')).at(-1);
  confere('a atividade nova vai com as outras pessoas e as etiquetas', JSON.stringify(cr?.pessoas) === '[17]' && JSON.stringify(cr?.etiquetas) === '["Firmware","Mecânica"]', cr);
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}
{
  /* quem só lê o quadro vê tudo, sem os controles */
  const { ctx, p, erros } = await abrir({ hash:'#/atividades/card/SIN-1' });
  await p.waitForTimeout(700);
  const v = await p.evaluate(() => ({ addPessoa: !!document.getElementById('cd-add-pessoa'), addEt: !!document.getElementById('cd-add-etiqueta'),
    novaCk: !!document.querySelector('#cd-checks .head .btn') }));
  await p.click('#cd-mais'); await p.waitForTimeout(250);
  v.arquivar = await p.locator('.n-menu [role^=menuitem]').filter({ hasText:/^(Arquivar|Sinalizar|Mudar o título|Espelhar)/ }).count() > 0;
  confere('no quadro que só lê: sem pôr pessoa, etiqueta, checklist ou arquivar', !v.addPessoa && !v.addEt && !v.novaCk && !v.arquivar, v);
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
