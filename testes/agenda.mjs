/* A agenda no modelo do Google (v28). Dono: atividades-agenda.
   Era a primeira parte de agenda-e-inicio.mjs (3.0.0). Confere, com
   asserção (sai com código 1 se algo falhar): a semana com as camadas
   (eventos, tarefas, publicações); os atalhos do teclado (M, D, T);
   criar rápido; a página de um evento novo com o predefinido e um
   convidado; reagendar sem apagar, perguntando se avisa os convidados;
   responder ao convite; os eventos predefinidos nas configurações; sem
   erro de página, sem rolagem horizontal no celular.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const stubDe = papel => stubAdmin.replace("papel:'admin'", `papel:'${papel}'`);
const JSPDF = readFileSync(new URL('./node_modules/jspdf/dist/jspdf.umd.min.js', import.meta.url), 'utf8');
const QR = readFileSync(new URL('./node_modules/qrcode-generator/qrcode.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', env:{ ...process.env, LANG:'C.UTF-8', LC_ALL:'C.UTF-8' } });

let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir({ vp = { width:1440, height:960 }, hash = '#/', stub = stubAdmin, busca = '', geo = null, teste = null, init = null } = {}){
  /* geo: a posição do celular (a 2.19.2 confere o local no check-in pela folha); sem ela, a permissão fica negada */
  const ctx = await nav.newContext({ viewport: vp, acceptDownloads: true, ...(geo ? { geolocation: geo, permissions: ['geolocation'] } : {}) });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route('**/cdnjs.cloudflare.com/**/jspdf.umd.min.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:JSPDF }));
  await p.route('**/cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:QR }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent/, r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} });
  if (init) await p.addInitScript(init);
  if (teste) await p.addInitScript(t => { window.__teste = { ...(window.__teste || {}), ...t }; }, teste);
  await p.goto('http://localhost:8765/index.html' + busca + hash, { waitUntil:'domcontentloaded' });
  if (!busca) await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(1100);
  return { ctx, p, erros };
}
const ir = async (p, h, espera = 1000) => { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(espera); };
const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);
const escritas = (p, tabela) => p.evaluate(t => (window.__escritas || []).filter(x => x.tabela === t), tabela);
const texto = async (p, sel) => { const l = p.locator(sel).first();
  return (await l.count()) ? ((await l.textContent()) || '').replace(/\s+/g, ' ').trim() : ''; };
const semRolagem = p => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const dia = d => { const x = new Date(); x.setDate(x.getDate() + d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

/* ================= Agenda ================= */
{
  console.log('\nAgenda');
  const { ctx, p, erros } = await abrir({ hash:'#/agenda/semana/' + dia(0) });
  confere('a semana: a grade de horas com os eventos', await p.locator('.agw-ev').count() >= 2);
  confere('a barra do calendário: Hoje, as setas, o título e a visão', await p.locator('.cal-barra .cal-tit').count() === 1
    && await texto(p, '.cal-barra .seg button.on') === 'Semana');
  await ir(p, '#/agenda/semana/' + dia(1), 1200);
  const corpo = await texto(p, '#agx-corpo');
  confere('as outras camadas: a tarefa com prazo (ORT-14)', /ORT-14/.test(corpo), corpo.slice(0, 200));
  await ir(p, '#/agenda/semana/' + dia(0), 1200);

  await p.keyboard.press('m'); await p.waitForTimeout(900);
  confere('M: a visão do mês', /^#\/agenda\/mes\//.test(await p.evaluate(() => location.hash)) && await p.locator('.calm').count() === 1);
  await p.keyboard.press('d'); await p.waitForTimeout(900);
  confere('D: a visão do dia', /^#\/agenda\/dia\//.test(await p.evaluate(() => location.hash)));
  confere('do mês para o dia, fica no dia em que estava (hoje)', await p.evaluate(() => location.hash) === '#/agenda/dia/' + dia(0), await p.evaluate(() => location.hash));
  await p.keyboard.press('j'); await p.waitForTimeout(900);
  confere('J: o dia seguinte', await p.evaluate(() => location.hash) === '#/agenda/dia/' + dia(1), await p.evaluate(() => location.hash));
  await p.keyboard.press('t'); await p.waitForTimeout(900);
  confere('T: volta a hoje', await p.evaluate(() => location.hash) === '#/agenda/dia/' + dia(0));
  await p.keyboard.press('s'); await p.waitForTimeout(900);

  /* criar rápido, como o clique numa hora vazia */
  await p.evaluate(d => agRapido(d, 600, 660, 500, 400), dia(1)); await p.waitForTimeout(200);
  await p.fill('#agr-tit', 'Café com a equipe'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  const rap = (await rpcs(p, 'agenda_evento_salvar')).pop();
  confere('criar rápido grava título, dia e horário', rap?.titulo === 'Café com a equipe' && rap.data === dia(1)
    && rap.hora_inicio === '10:00' && rap.hora_fim === '11:00', rap);

  /* a página de um evento novo */
  await ir(p, `#/agenda/novo/${dia(3)}T14:00~15:00`, 1200);
  await p.fill('#ev-tit', 'Revisão do protótipo');
  await p.selectOption('#ev-pd', 'pd2'); await p.waitForTimeout(300);
  await p.fill('#ev-busca', 'Carla'); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  await p.click('#ev-salvar'); await p.waitForTimeout(900);
  const novo = (await rpcs(p, 'agenda_evento_salvar')).pop();
  confere('o evento novo: título, horário, o predefinido e a Carla convidada', novo?.titulo === 'Revisão do protótipo'
    && novo.data === dia(3) && novo.hora_inicio === '14:00' && novo.predefinido_id === 'pd2'
    && [...(novo.obrigatorios || []), ...(novo.opcionais || [])].includes(17), novo);
  confere('o predefinido traz o Meet e o lembrete', novo?.meet_url === 'https://meet.google.com/ger-enc-ia' && JSON.stringify(novo.lembretes) === '[30]', novo);

  /* próximo horário livre varre a agenda, a qualquer hora do dia */
  await ir(p, `#/agenda/novo/${dia(3)}T14:00~15:00`, 1200);
  await p.fill('#ev-busca', 'Bruno'); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const lido = () => p.evaluate(() => document.querySelector('#ev-data').value + 'T' + document.querySelector('#ev-hi').value);
  await p.click('.evp-disp-topo button'); await p.waitForTimeout(700);
  const l1 = await lido();
  await p.click('.evp-disp-topo button'); await p.waitForTimeout(700);
  const l2 = await lido();
  await p.click('.evp-disp-topo button'); await p.waitForTimeout(700);
  const l3 = await lido();
  confere('cada clique em "Próximo horário livre" traz um horário depois do anterior', l1 < l2 && l2 < l3, [l1, l2, l3]);
  confere('a régua de disponibilidade cobre as 24 h', await p.evaluate(() => /^0h/.test(document.querySelector('.evd-regua span')?.textContent || '')
    && /22h/.test(document.querySelector('.evd-regua')?.textContent || '')));

  /* reagendar sem apagar */
  await ir(p, '#/agenda/evento/e1', 1200);
  await p.fill('#ev-data', dia(4)); await p.dispatchEvent('#ev-data', 'change'); await p.waitForTimeout(200);
  await p.click('#ev-salvar'); await p.waitForTimeout(400);
  confere('com convidados, pergunta se avisa por e-mail', await p.locator('#modal.open #ag-notif').count() === 1);
  await p.click('#modal.open .acts .btn.solid'); await p.waitForTimeout(900);
  const re = (await rpcs(p, 'agenda_evento_salvar')).pop();
  confere('reagendar grava só a data nova, no mesmo evento, e avisa', re?.id === 'e1' && re.data === dia(4) && re.notificar === true
    && !('titulo' in re), re);
  confere('nenhuma exclusão para reagendar', (await rpcs(p, 'agenda_evento_excluir')).length === 0);

  /* o grupo fica ligado ao evento (2.31.1): quem entrar nele depois é
     convidado das próximas, e tirar sozinha quem está nele não adianta */
  await ir(p, `#/agenda/novo/${dia(5)}T09:00~10:00`, 1200);
  await p.fill('#ev-tit', 'Reunião dos gestores');
  await p.fill('#ev-busca', 'NRO_MANAGERS'); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const lista = await texto(p, '#ev-conv-lista');
  confere('o grupo aparece na lista, com as pessoas dele', /NRO_MANAGERS/.test(lista) && /Grupo, 1 pessoa/.test(lista) && /Carla/.test(lista), lista);
  await p.click('#ev-conv-lista button:is([title="Tirar Carla Mendonça"],[aria-label="Tirar Carla Mendonça"])'); await p.waitForTimeout(300);
  confere('tirar quem está no grupo pede para desvincular o grupo', /desvincule o grupo/.test(await texto(p, '#toast'))
    && /Carla/.test(await texto(p, '#ev-conv-lista')));
  await p.selectOption('#ev-rep', 'Semanal'); await p.waitForTimeout(100);
  await p.click('#ev-salvar'); await p.waitForTimeout(900);
  const comGrupo = (await rpcs(p, 'agenda_evento_salvar')).pop();
  confere('o evento novo grava o grupo pelo id, com a lista', JSON.stringify(comGrupo?.grupos) === '[6]'
    && comGrupo.obrigatorios.includes(17) && comGrupo.recorrencia === 'Semanal', comGrupo);

  await ir(p, '#/agenda/evento/e4', 1200);
  const daily = await texto(p, '#ev-conv-lista');
  confere('a série aberta mostra o grupo ligado, e que quem entrar vem para as próximas', /Órtese/.test(daily) && /Quem entrar vem para as próximas/.test(daily), daily);
  const antesDe = (await rpcs(p, 'agenda_evento_salvar')).length;
  await p.click('#ev-conv-lista button:is([title^="Desvincular Órtese"],[aria-label^="Desvincular Órtese"])'); await p.waitForTimeout(200);
  await p.click('#ev-salvar'); await p.waitForTimeout(400);
  if (await p.locator('#modal.open .acts .btn.solid').count()) await p.click('#modal.open .acts .btn.solid');
  await p.waitForTimeout(900);
  const salvos = await rpcs(p, 'agenda_evento_salvar'), semGrupo = salvos.pop();
  confere('desvincular o grupo grava a lista sem ele, e as pessoas continuam', salvos.length === antesDe && semGrupo?.id === 'e4'
    && JSON.stringify(semGrupo.grupos) === '[]' && semGrupo.obrigatorios.includes(4), semGrupo);

  /* os eventos predefinidos */
  await ir(p, '#/agenda/config/predefinidos', 1200);
  const pds = await p.evaluate(() => [...document.querySelectorAll('#agc-corpo tbody tr')].map(t => t.textContent.replace(/\s+/g, ' ').trim()));
  confere('as configurações listam os predefinidos', pds.length === 2 && /Reunião geral/.test(pds[0]) && /Reunião de gerência/.test(pds[1]), pds);
  await p.click('#agc-corpo tbody tr:nth-child(2)'); await p.waitForTimeout(300);
  await p.fill('#pd-dur', '90'); await p.click('#modal.open button:has-text("Salvar")'); await p.waitForTimeout(700);
  const pdw = (await escritas(p, 'agenda_predefinidos')).pop();
  confere('editar o predefinido grava na tabela (a definição fica fora do código)', pdw?.op === 'update' && pdw.dados.duracao_min === 90, pdw);
  confere('nenhum erro de página (agenda)', !erros.length, erros);
  await ctx.close();
}
{
  console.log('\nAgenda (convidada, só leitura)');
  const { ctx, p, erros } = await abrir({ hash:'#/agenda/evento/e2', stub: stubDe('leitura') });
  confere('quem é convidado e não organiza vê a página de leitura', await p.locator('#ev-salvar').count() === 0
    && /Revisão da órtese/.test(await texto(p, 'main h1')));
  await p.click('.evp-rsvp button:has-text("Vou")'); await p.waitForTimeout(600);
  const r = (await rpcs(p, 'agenda_responder')).pop();
  confere('responder ao convite', r?.p_id === 'e2' && r.p_resposta === 'vou', r);
  confere('nenhum erro de página (convidada)', !erros.length, erros);
  await ctx.close();
}


{
  console.log('\nCelular');
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/agenda' });
  confere('celular: a agenda abre no dia, sem rolagem horizontal', /^#\/agenda/.test(await p.evaluate(() => location.hash)) && await semRolagem(p));
  confere('nenhum erro de página (celular)', !erros.length, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
