/* As entrevistas do processo seletivo online (v31), em Seleção › Agenda.
   Confere, com asserção (sai com código 1 se algo falhar):
     Abrir janela — a entrevista pede o link da chamada no lugar do local,
                    com o atalho "Criar no Meet"; sem link ou sem https://
                    não cria; cria os horários com o link e sem local; quem
                    abre aparece como responsável; a dinâmica continua com
                    local;
     Os horários  — a linha diz livre ou reservado, online e quem abriu; o
                    horário antigo, sem link, avisa;
     O horário    — o link, quem abriu, o último e-mail do candidato;
                    reagendar o candidato (o que vai ao banco, com o motivo);
                    mudar hora e link avisando; link inválido recusado;
                    assumir o horário antigo; excluir avisando;
     A ficha      — a entrevista com a chamada e quem conduz;
     A agenda     — a entrevista com candidato entra na agenda de quem
                    abriu o horário, na camada Entrevistas do PS (o horário
                    livre, não); a janela com a chamada e a ficha; a camada
                    desliga; o mês e a semana do início também a mostram;
                    quem não é do comitê não tem a camada (2.17.1);
     e: sem erro de página, sem rolagem horizontal no celular.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const dia = d => { const x = new Date(); x.setDate(x.getDate() + d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
/* o horário antigo (s2, sem link) precisa estar no futuro para ser destino
   de um reagendamento: com data fixa, o teste passava só até 20/10/2026 */
const stub = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8').replace(/(id:'s2'[^\n]*?data:)'[\d-]+'/, `$1'${dia(20)}'`);
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', env:{ ...process.env, LANG:'C.UTF-8', LC_ALL:'C.UTF-8' } });

let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir({ vp = { width:1440, height:960 }, hash = '#/selecao/agenda', papel = 'admin' } = {}){
  const ctx = await nav.newContext({ viewport: vp });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  const corpo = papel === 'admin' ? stub : stub.replace("papel:'admin'", `papel:'${papel}'`);
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:corpo }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent/, r => r.abort());
  await p.addInitScript(() => { window.__teste = { ps31:true }; try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} });
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(1300);
  return { ctx, p, erros };
}
const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);
const escritas = (p, tabela) => p.evaluate(t => (window.__escritas || []).filter(x => x.tabela === t), tabela);
const texto = async (p, sel) => { const l = p.locator(sel).first();
  return (await l.count()) ? ((await l.textContent()) || '').replace(/\s+/g, ' ').trim() : ''; };
const aviso = async p => ((await p.locator('.toast').last().textContent().catch(() => '')) || '').trim();
const semRolagem = p => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
/* 3.0: os horários são uma UI.tabela; abrir, mudar e reagendar são NRO.janela, e o horário, NRO.folha */
const FOLHA = 'dialog.n-folha[open]', JANELA = 'dialog.n-janela[open]';
const entrevistas = async p => { await p.click('#sel-corpo .n-recorte button:has-text("Entrevistas")'); await p.waitForTimeout(300); };
const slot = id => `[data-n-tab="ps-slots-entrevista"] tr[data-l="${id}"]`;
const abrirSlot = async (p, id) => { await p.click(`${slot(id)} .c-nome`); await p.waitForSelector(FOLHA); };
const janela = async p => { await p.click('#sel-corpo button:has-text("Abrir horários")'); await p.waitForSelector(JANELA); };
const erroDe = (p, id) => texto(p, `#${id}-er`);

{
  console.log('\nAbrir janela');
  const { ctx, p, erros } = await abrir();
  await janela(p);
  confere('a dinâmica continua com local e vagas por horário', await p.locator('#ps-sl-local').count() === 1
    && await p.locator('#ps-sl-link').count() === 0 && await p.inputValue('#ps-sl-cap') === '8');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await entrevistas(p); await janela(p);
  confere('a entrevista pede o link da chamada no lugar do local',
    await p.locator('#ps-sl-link').count() === 1 && await p.locator('#ps-sl-local').count() === 0);
  confere('entrevista é individual: sem o campo de vagas', await p.locator('#ps-sl-cap').count() === 0);
  confere('com o atalho para criar a sala no Meet',
    await p.getAttribute(`${JANELA} a:has-text("Criar no Meet")`, 'href') === 'https://meet.google.com/new');
  confere('e quem abre fica como responsável', (await texto(p, JANELA)).includes('Responsável: Ana Figueiredo'));
  confere('e o (i) diz que a entrevista reservada vai para a agenda dele',
    /as entrevistas reservadas entram na agenda/.test(await p.getAttribute(`${JANELA} .n-tit .n-info`, 'data-dica')));
  confere('a prévia conta os horários antes de criar', (await texto(p, '#ps-sl-previa')) === '8 horários, de 14:00 às 18:00', await texto(p, '#ps-sl-previa'));
  await p.fill('#ps-sl-data', dia(3));
  await p.click('#ps-ok'); await p.waitForTimeout(300);
  confere('sem link, não cria, e o erro fica no campo', /https:\/\//.test(await erroDe(p, 'ps-sl-link')) && (await escritas(p, 'ps_slots')).length === 0, await erroDe(p, 'ps-sl-link'));
  await p.fill('#ps-sl-link', 'meet.google.com/abc-defg-hij');
  await p.click('#ps-ok'); await p.waitForTimeout(300);
  confere('sem https://, também não', (await escritas(p, 'ps_slots')).length === 0);
  await p.fill('#ps-sl-link', 'https://meet.google.com/nov-sala-xyz');
  await p.click('#ps-ok'); await p.waitForTimeout(800);
  const ins = (await escritas(p, 'ps_slots')).find(x => x.op === 'insert')?.dados || [];
  confere('cria os oito horários das 14h às 18h, com o link e sem local',
    ins.length === 8 && ins.every(x => x.link_reuniao === 'https://meet.google.com/nov-sala-xyz' && x.local === null && x.fase === 'entrevista'
      && x.capacidade === 1),
    ins.slice(0, 2));

  console.log('\nOs horários');
  const s3 = await texto(p, slot('s3')), s4 = await texto(p, slot('s4'));
  confere('a linha diz reservado ou livre, online, e quem abriu',
    /14:00 às 14:30/.test(s3) && /Reservado/.test(s3) && /Lia Moreira/.test(s3) && /Online/.test(s3) && /Ana Figueiredo/.test(s3)
    && /14:30 às 15:00/.test(s4) && /Livre/.test(s4) && /Online/.test(s4), [s3, s4]);
  confere('o horário antigo, sem link, avisa', /Sem link/.test(await texto(p, slot('s2'))) && await p.locator('[data-n-tab="ps-slots-entrevista"] tr:has-text("Sem link")').count() === 1);

  console.log('\nO horário');
  await abrirSlot(p, 's3');
  const m = await texto(p, FOLHA);
  confere('mostra o link e quem abriu', m.includes('meet.google.com/abc-defg-hij') && /Responsável\s*Ana Figueiredo/.test(m), m);
  confere('e o último e-mail do candidato', m.includes('Lia Moreira') && m.includes('Confirmação por e-mail'), m);
  await p.click(`${FOLHA} button:has-text("Reagendar")`); await p.waitForSelector(`${JANELA} #pr-dias`);
  confere('reagendar lista os horários livres da fase', await p.locator(`${JANELA} input[name="pr-slot"]`).count() === 2);
  await p.click('#ps-ok'); await p.waitForTimeout(200);
  confere('sem escolher, não reagenda', (await texto(p, '#ps-jan-er')).includes('Escolha o novo horário') && (await rpcs(p, 'ps_reagendar')).length === 0);
  await p.click(`${JANELA} .n-escolha:has(input[value="s4"])`);
  await p.fill('#pr-motivo', 'Conflito na agenda da entrevistadora');
  await p.click('#ps-ok'); await p.waitForTimeout(900);
  const re = (await rpcs(p, 'ps_reagendar')).at(-1);
  confere('reagendar manda o agendamento, o novo horário e o motivo',
    re?.p_agendamento === 'ag2' && re?.p_slot === 's4' && re?.p_motivo === 'Conflito na agenda da entrevistadora', re);
  confere('e avisa que o novo horário segue por e-mail', (await aviso(p)).includes('novo horário segue por e-mail'), await aviso(p));

  await abrirSlot(p, 's4');
  confere('a Lia está no horário novo', (await texto(p, FOLHA)).includes('Lia Moreira'));
  await p.click(`${FOLHA} button:has-text("Mudar horário ou link")`); await p.waitForSelector(`${JANELA} #pe-link`);
  confere('mudar oferece o aviso a quem está no horário, já ligado', (await texto(p, JANELA)).includes('Avisar o candidato por e-mail') && await p.isChecked('#pe-avisar'));
  await p.fill('#pe-link', 'http://zoom.us/x'); await p.click('#ps-ok'); await p.waitForTimeout(200);
  confere('link sem https:// é recusado no campo', /https:\/\//.test(await erroDe(p, 'pe-link')) && (await rpcs(p, 'ps_slot_editar')).length === 0);
  await p.fill('#pe-link', 'https://meet.google.com/out-ra-sala');
  await p.fill('#pe-ini', '15:00'); await p.fill('#pe-fim', '15:30'); await p.fill('#pe-motivo', 'Sala remarcada');
  await p.click('#ps-ok'); await p.waitForTimeout(900);
  const ed = (await rpcs(p, 'ps_slot_editar')).at(-1);
  confere('mudar manda hora, link, motivo e o aviso ligado',
    ed?.p_slot === 's4' && ed.p.hora_inicio === '15:00' && ed.p.hora_fim === '15:30' && ed.p.link_reuniao === 'https://meet.google.com/out-ra-sala'
    && ed.p.motivo === 'Sala remarcada' && ed.p.avisar === true, ed);
  confere('e diz que o candidato recebe o aviso', (await aviso(p)).includes('O candidato recebe o aviso por e-mail'), await aviso(p));

  await abrirSlot(p, 's2');
  confere('o horário antigo avisa que está sem link e sem responsável',
    /Sem link de chamada/.test(await texto(p, FOLHA)) && /Sem responsável/.test(await texto(p, FOLHA)));
  await p.click(`${FOLHA} button:has-text("Assumir")`); await p.waitForTimeout(800);
  const as = (await rpcs(p, 'ps_slot_editar')).at(-1);
  confere('assumir põe você como responsável, sem mandar e-mail', as?.p_slot === 's2' && as.p.assumir === true && as.p.avisar === false, as);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  await abrirSlot(p, 's4');
  await p.click(`${FOLHA} button:has-text("Excluir")`); await p.waitForSelector('#n-perg-ok');
  confere('excluir avisa que o candidato recebe o e-mail', (await texto(p, JANELA)).includes('recebe um e-mail para escolher outro horário'));
  await p.click('#n-perg-ok'); await p.waitForTimeout(900);
  confere('excluir usa a função que avisa', JSON.stringify(await rpcs(p, 'ps_slot_excluir')) === '[{"p_slot":"s4","p_motivo":null}]'
    && (await aviso(p)).includes('O candidato recebe o aviso por e-mail'), await aviso(p));

  console.log('\nA ficha');
  await p.evaluate(() => location.hash = '#/selecao/candidatos/c5'); await p.waitForTimeout(1000);
  confere('a ficha da candidata abre', (await texto(p, FOLHA)).includes('Lia Moreira'));
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}
{
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 } });
  await entrevistas(p);
  confere('no celular, sem rolagem horizontal', await semRolagem(p));
  await abrirSlot(p, 's3');
  confere('nem com o horário aberto', await semRolagem(p));
  confere('sem erro de página no celular', erros.length === 0, erros);
  await ctx.close();
}
{
  /* a ficha: com a chamada e quem conduz */
  const { ctx, p } = await abrir({ hash:'#/selecao/candidatos/c5' });
  const f = await texto(p, FOLHA);
  confere('a ficha traz a entrevista com a chamada e quem conduz', /Entrevista.*com Ana Figueiredo.*chamada/.test(f), f.slice(0, 400));
  await ctx.close();
}

{
  /* a agenda de quem conduz (2.17.1): a Ana abriu os horários de amanhã,
     e a Lia reservou o das 14:00; o das 14:30 está livre */
  console.log('\nNa agenda de quem conduz');
  const { ctx, p, erros } = await abrir({ hash:'#/agenda/dia/' + dia(1) });
  await p.waitForSelector('.n-cal-col'); await p.waitForTimeout(300);
  confere('a coluna tem a camada Entrevistas do PS', (await p.locator('.agx-camada').allTextContents()).some(t => t.includes('Entrevistas do PS')));
  /* 3.0: a grade é o NRO.calendario; o nome lido diz o título e o horário */
  const evs = await p.$$eval('.n-cal-col .n-cal-ev', l => l.map(e => `${e.getAttribute('aria-label') || ''} ${e.textContent}`.replace(/\s+/g, ' ').trim()));
  const ent = evs.filter(e => /Entrevista/.test(e));
  confere('só a entrevista reservada aparece, das 14:00 às 14:30', ent.length === 1 && /Entrevista: Lia Moreira/.test(ent[0]) && /14:00/.test(ent[0]) && /14:30/.test(ent[0]), evs);
  await p.locator('.n-cal-col .n-cal-ev', { hasText:'Entrevista: Lia Moreira' }).click(); await p.waitForTimeout(400);
  const JAN = '#modal.open, dialog[open]', m = await texto(p, JAN);
  confere('clicar abre a entrevista com o dia, a hora e a chamada', /Entrevista: Lia Moreira/.test(m) && /14:00 a 14:30/.test(m)
    && m.includes('meet.google.com/abc-defg-hij'), m);
  const chamada = p.locator(`:is(${JAN}) a:has-text("Entrar na chamada")`).first();
  confere('com "Entrar na chamada" no link do Meet',
    await chamada.getAttribute('href') === 'https://meet.google.com/abc-defg-hij' && await chamada.getAttribute('target') === '_blank');
  confere('e leva aonde se muda horário, link e candidato', await p.locator(`:is(${JAN}) a[href="#/selecao/agenda"]`).count() === 1);
  await p.click(`:is(${JAN}) a[href="#/selecao/candidatos/c5"]`); await p.waitForTimeout(1200);
  confere('o nome leva à ficha da candidata', await p.evaluate(() => location.hash) === '#/selecao/candidatos/c5'
    && (await texto(p, FOLHA)).includes('Lia Moreira'));

  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.evaluate(d => { location.hash = '#/agenda/dia/' + d; }, dia(1)); await p.waitForTimeout(900);
  await p.locator('.agx-camadas .agx-camada', { hasText:'Entrevistas do PS' }).first().click(); await p.waitForTimeout(300);
  confere('desligar a camada tira a entrevista da grade', await p.locator('.n-cal-col .n-cal-ev', { hasText:'Entrevista' }).count() === 0);
  await p.locator('.agx-camadas .agx-camada', { hasText:'Entrevistas do PS' }).first().click(); await p.waitForTimeout(300);
  confere('e religar a traz de volta', await p.locator('.n-cal-col .n-cal-ev', { hasText:'Entrevista: Lia Moreira' }).count() === 1);

  await p.evaluate(d => location.hash = '#/agenda/mes/' + d.slice(0, 7), dia(1)); await p.waitForTimeout(900);
  confere('no mês também', (await p.locator('#main .n-cal-mes .n-cal-ev').allTextContents()).some(t => t.includes('Entrevista: Lia Moreira')));

  await p.evaluate(() => location.hash = '#/'); await p.waitForTimeout(1500);
  if (new Date(dia(1) + 'T12:00:00').getDay() === 1){ await p.click('#card-semana button:is([title="Próxima semana"],[aria-label="Próxima semana"])'); await p.waitForTimeout(900); }
  const sem = await p.evaluate(() => ({ chips: [...document.querySelectorAll('#card-semana .ini-ev')].map(a => ({ t: a.textContent.replace(/\s+/g, ' ').trim(),
    href: a.getAttribute('href') })), res: document.querySelector('#card-semana .ini-sem-res')?.textContent }));
  const chip = sem.chips.find(c => c.t.includes('Entrevista: Lia Moreira'));
  confere('a semana do início mostra a entrevista, com a ficha no link', chip?.href === '#/selecao/candidatos/c5' && /14:00/.test(chip.t), sem.chips);
  confere('e a conta da semana diz a entrevista', /1 entrevista/.test(sem.res || ''), sem.res);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}
{
  /* quem não é do comitê não lê as tabelas do PS: nem a camada aparece */
  const { ctx, p, erros } = await abrir({ hash:'#/agenda/dia/' + dia(1), papel:'leitura' });
  await p.waitForSelector('.n-cal-col'); await p.waitForTimeout(300);
  confere('fora do comitê, a agenda não tem a camada', !(await p.locator('.agx-camada').allTextContents()).some(t => t.includes('Entrevistas do PS')));
  confere('nem a entrevista', await p.locator('.n-cal-col .n-cal-ev', { hasText:'Entrevista' }).count() === 0);
  confere('sem erro de página fora do comitê', erros.length === 0, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exitCode = falhas ? 1 : 0;
