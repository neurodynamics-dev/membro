/* T2: Seleção › Trainees (admitir com prévia, quadro, efetivar, dispensar)
   e o chip/filtro de trainee no quadro de pessoal. Sem banco. */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const troca = (s, velho, novo) => { if (!s.includes(velho)) throw new Error('o stub mudou: ' + velho.slice(0, 60)); return s.replace(velho, novo); };
const comPapel = papel => troca(stubAdmin, "papel:'admin'", `papel:'${papel}'`);
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
let falhas = 0, checks = 0;
function confere(nome, ok, detalhe){
  checks++; console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : ' → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir(hash, stub){
  const ctx = await nav.newContext({ viewport:{ width:1440, height:960 } }); ctx.setDefaultTimeout(10000);
  const p = await ctx.newPage(), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.clock.setFixedTime(new Date('2026-10-11T12:00:00Z'));
  await p.route('**/*supabase*.js', r => r.fulfill({ contentType:'application/javascript', body:stub }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent/, r => r.abort());
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  return { ctx, p, erros };
}
async function fechar({ ctx, erros }){ confere('sem erro de página', erros.length === 0, erros); await ctx.close(); }
const rpcs = (p, n) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n), n);

try{
  console.log('Admitir');
  {
    const t = await abrir('#/selecao/trainees', comPapel('pessoal')), { p } = t;
    /* 3.0: as duas listas são UI.tabela; a admissão, a efetivação e a dispensa, NRO.janela */
    const PEND = '[data-n-tab="ps-tr-pend"]', QUADRO = '[data-n-tab="ps-tr-quadro"]', JAN = 'dialog.n-janela[open]';
    const pessoa = (tab, nome) => p.locator(`${tab} tbody tr[data-l]`, { hasText:nome });
    const acao = async (nome, item) => { await pessoa(QUADRO, nome).locator('[data-n-acoes]').click(); await p.locator('#n-menu-aberto [role=menuitem]', { hasText:item }).click(); await p.waitForSelector(JAN); };
    await p.waitForSelector(`${PEND} tbody tr[data-l]`);
    confere('três pendentes', await p.locator(`${PEND} tbody tr[data-l]`).count() === 3);
    const bruno = p.locator(`${PEND} tr[data-l="c3"]`);
    confere('Bruno sem caixa para marcar e com o aviso', await bruno.locator('[data-n-marca]').count() === 0
      && (await bruno.innerText()).includes('E-mail igual ao do registro 11'));
    confere('sem seleção, não há "Admitir"', await p.locator(`${PEND} [data-n-lote]:visible`).count() === 0);
    await pessoa(PEND, 'Paula Nunes').locator('[data-n-marca]').check(); await pessoa(PEND, 'Rafael Dias').locator('[data-n-marca]').check();
    await p.click(`${PEND} [data-n-lote="0"]`);
    await p.waitForSelector(`${JAN} #ps-tr-p-0`);
    confere('a prévia tem uma parte por pessoa', await p.locator('.ps-tr-p').count() === 2);
    confere('NRO_TRAINEE fixo: dito no rótulo e fora das escolhas', (await p.locator('#ps-tr-p-0 .ps-tr-grupos legend').innerText()).includes('NRO_TRAINEE')
      && await p.locator('#ps-tr-p-0 [name="ps-tr-grupo-0"][value="NRO_TRAINEE"]').count() === 0);
    confere('área pré-escolhida pela primeira de interesse', await p.locator('#ps-tr-area-0').inputValue() === 'Mecânica');
    await p.click('#ps-ok');
    await p.waitForFunction(() => document.querySelector('#ps-tr-gestor-0-er')?.textContent.trim());
    confere('sem gestor: erro no campo da pessoa', (await p.locator('#ps-tr-gestor-0-er').innerText()).trim() === 'Escolha um gestor ativo.');
    confere('e nada foi admitido', await p.evaluate(() => window.__trn.quadro.length) === 1);
    await p.selectOption('#ps-tr-gestor-0', '4'); await p.selectOption('#ps-tr-gestor-1', '4');
    await p.locator('#ps-tr-p-0 .n-escolha', { hasText:'Sinais' }).click();
    await p.click('#ps-ok');
    await p.waitForFunction(() => !document.querySelector('dialog[open]'));
    const ult = (await rpcs(p, 'ps_admitir_trainees')).at(-1).p.p_itens;
    confere('ps_admitir_trainees com os dois, área, gestor e grupos', ult.length === 2 && ult[0].area === 'Mecânica' && ult[0].gestor === 4
      && ult[0].grupos.join() === 'NRO_TRAINEE,Sinais' && ult[1].grupos.join() === 'NRO_TRAINEE' && !('registro' in ult[0]), ult);
    await p.waitForFunction(() => document.querySelectorAll('[data-n-tab="ps-tr-pend"] tbody tr[data-l]').length === 1);
    confere('"A admitir" fica com o Bruno', await bruno.count() === 1);

    console.log('No quadro');
    await p.selectOption(`${QUADRO} [data-n-filtro="area"]`, 'Simulação');
    await p.waitForFunction(() => document.querySelectorAll('[data-n-tab="ps-tr-quadro"] tbody tr[data-l]').length === 1);
    const linha = p.locator(`${QUADRO} tbody tr[data-l]`).first();
    confere('o filtro de interesse deixa só a Paula', (await linha.innerText()).includes('Paula Nunes'));
    confere('a alocação é a escolhida, não a de interesse', (await linha.locator('.ps-tr-aloc').innerText()) === 'Mecânica');
    await p.selectOption(`${QUADRO} [data-n-filtro="area"]`, '');
    await p.waitForFunction(() => document.querySelectorAll('[data-n-tab="ps-tr-quadro"] tbody tr[data-l]').length === 3);

    console.log('Efetivar e dispensar');
    await acao('Sara Lopes', 'Efetivar');
    await p.fill('#ps-tr-cargo', 'Trainee'); await p.click('#ps-ok');
    confere('cargo Trainee não efetiva', (await p.locator('#ps-tr-cargo-er').innerText()).includes('não pode ser Trainee')
      && (await rpcs(p, 'trainee_efetivar')).length === 0);
    await p.fill('#ps-tr-cargo', 'Engenheira de projetos'); await p.click('#ps-ok');
    await p.waitForFunction(() => ![...document.querySelectorAll('[data-n-tab="ps-tr-quadro"] tbody tr')].some(r => r.innerText.includes('Sara Lopes')));
    confere('efetivada some do quadro', (await rpcs(p, 'trainee_efetivar')).at(-1)?.p.p_cargo === 'Engenheira de projetos');
    const antes = (await rpcs(p, 'trainee_dispensar')).length;
    await p.waitForFunction(() => !document.querySelector('dialog[open]'));
    await acao('Paula Nunes', 'Dispensar'); await p.click('#ps-ok');
    confere('sem motivo não chama', (await rpcs(p, 'trainee_dispensar')).length === antes
      && (await p.locator('#ps-tr-motivo-er').innerText()).includes('motivo'));
    await p.fill('#ps-tr-motivo', 'Não compareceu às atividades'); await p.click('#ps-ok');
    await p.waitForSelector('.toast:has-text("PES-31")');
    confere('com motivo: toast com a atividade', (await p.locator('.toast').last().innerText()).includes('PES-31'));
    await fechar(t);
  }

  console.log('Ficha do candidato, papel sem acesso, chip no quadro');
  {
    const t = await abrir('#/selecao/candidatos', comPapel('pessoal')), { p } = t;
    await p.waitForFunction(() => typeof psCand === 'function' && PS.pronto);
    const id = await p.evaluate(() => PS.candidatos.find(c => c.status === 'trainee')?.id);
    await p.evaluate(id => psAbrirFicha(id), id);
    await p.waitForSelector('dialog.n-folha[open] a[href="#/selecao/trainees"]', { state:'attached' });
    confere('ficha de trainee aponta para a seção Trainees', /ficam em\s+Trainees/.test(await p.locator('dialog.n-folha[open]').textContent()));
    await fechar(t);
  }
  {
    const t = await abrir('#/selecao/trainees', comPapel('leitura')), { p } = t;
    await p.waitForTimeout(500);
    confere('papel leitura: sem a aba Trainees', await p.locator('a[href="#/selecao/trainees"]').count() === 0);
    confere('e a tela não abre', !(await p.locator('#main').innerText()).includes('A admitir'));
    await fechar(t);
  }
  {
    const stub = troca(stubAdmin, "cargo:'Pesquisador'", "cargo:'Trainee'");
    const t = await abrir('#/equipe/quadro', stub), { p } = t;
    await p.waitForSelector('[data-n-tab="pessoas"] tbody tr');
    const bruno = p.locator('[data-n-tab="pessoas"] tr', { hasText:'Bruno Tavares' });
    confere('chip Trainee no quadro', await bruno.locator('.pes-trainee', { hasText:'Trainee' }).count() === 1);
    await p.selectOption('[data-n-tab="pessoas"] [data-n-filtro="situacao"]', 'trainee'); await p.waitForTimeout(200);
    const nomes = await p.locator('[data-n-tab="pessoas"] tbody .c-nome').allInnerTexts();
    confere('filtro Trainees deixa só o trainee', nomes.length === 1 && nomes[0].includes('Bruno Tavares'), nomes);
    await p.evaluate(() => { location.hash = '#/equipe/11'; });
    await p.waitForSelector('#ficha-body');
    confere('Trainee na ficha', await p.locator('#main .pes-trainee').count() === 1);
    await fechar(t);
  }
}catch(e){ console.error(e); falhas++; }
await nav.close();
if (falhas){ console.log(`\n${falhas} falha(s) em ${checks} verificações.`); process.exit(1); }
console.log(`\nTudo certo. ${checks} verificações passaram.`);
