/* A agenda no modelo do Google (v28). Dono: atividades-agenda.
   Era a primeira parte de agenda-e-inicio.mjs (3.0.0). Confere, com
   asserção (sai com código 1 se algo falhar): a semana com as camadas
   (eventos, tarefas, publicações); os atalhos do teclado (M, D, T);
   criar rápido; a página de um evento novo com o predefinido e um
   convidado; reagendar sem apagar, perguntando se avisa os convidados;
   responder ao convite; os eventos predefinidos nas configurações; sem
   erro de página, sem rolagem horizontal no celular.
   3.0: a grade é o bloco NRO.calendario da biblioteca (.n-cal). Os
   seletores mudaram com ela e nenhuma conferência saiu. Entraram: criar e
   mover arrastando e pelo teclado, esticar o fim, a recusa que devolve o
   compromisso, os atalhos mortos com um diálogo aberto ou num campo, a
   lista, os calendários, o convite respondido daqui, e no celular nada
   em cima da barra de baixo.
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
/* os dias perto de feriado (3.1.1): o aviso ao marcar, os tipos do marco e a reunião prevista */
{
  console.log('\nDias perto de feriado');
  const m = (id, tipo, titulo, d, x = {}) => ({ id, tipo, titulo, data_inicio:dia(d), data_fim:dia(d), observacao:null, registro:null, ...x });
  const { ctx, p, erros } = await abrir({ hash:'#/agenda', teste:{ calendario:[m('f1', 'emenda', 'Véspera de teste', 40), m('f2', 'feriado', 'Feriado de teste', 41), m('f3', 'emenda', 'Emenda junto', 41), m('f4', 'facultativo', 'Carnaval de teste', 43), m('f5', 'ufmg', 'Semana de provas', 44), m('f6', 'feriado', 'Folga de uma pessoa', 45, { registro:999 }), m('f7', 'reuniao_geral', 'Reunião geral de teste (prevista)', 46)] } });
  const aviso = async d => { await p.fill('#ev-data', dia(d)); await p.waitForTimeout(250); return await p.locator('#ev-folga').isVisible() ? texto(p, '#ev-folga') : ''; };
  await ir(p, `#/agenda/novo/${dia(40)}T14:00~15:00`, 1200);
  confere('evento novo perto de feriado: a data não recomendada, com o motivo', await texto(p, '#ev-folga') === 'Data não recomendada (perto de feriado): Véspera de teste.', await texto(p, '#ev-folga'));
  confere('feriado e emenda no mesmo dia: vale o feriado', await aviso(41) === 'Data não recomendada (feriado): Feriado de teste.');
  confere('dia comum: sem aviso', await aviso(42) === '');
  confere('ponto facultativo também avisa', await aviso(43) === 'Data não recomendada (ponto facultativo): Carnaval de teste.');
  confere('marco de outro tipo e folga de uma pessoa não avisam', await aviso(44) === '' && await aviso(45) === '');
  await p.fill('#ev-data', dia(42)); await p.check('#ev-dia'); await p.fill('#ev-data-fim', dia(43)); await p.waitForTimeout(250);
  confere('vários dias: basta um deles', /Carnaval de teste/.test(await texto(p, '#ev-folga')) && await p.locator('#ev-folga').isVisible());
  await p.uncheck('#ev-dia'); await p.fill('#ev-tit', 'Teste perto de feriado'); await aviso(40); const antes = (await rpcs(p, 'agenda_evento_salvar')).length;
  await p.click('#ev-salvar'); await p.waitForTimeout(900); confere('o aviso não impede salvar', (await rpcs(p, 'agenda_evento_salvar')).length === antes + 1);
  /* a tela de Reuniões gerais é de testes/acompanhamento.mjs: aqui, só para onde o item leva */
  confere('a reunião prevista leva a Reuniões gerais, no ano dela', await p.evaluate(async d => (await carregarAgendaPessoal(d, d)).itens.find(i => i.bruto?.tipo === 'reuniao_geral')?.href, dia(46)) === '#/acompanhamento/reunioes/' + dia(46).slice(0, 4));
  await ir(p, '#/agenda'); await p.evaluate(() => agModalMarco()); await p.waitForTimeout(300);
  confere('o marco tem os dois tipos novos', (await p.locator('#mk-tipo option').allTextContents()).filter(x => ['Ponto facultativo', 'Perto de feriado'].includes(x)).length === 2);
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}
{
  console.log('\nAgenda');
  const { ctx, p, erros } = await abrir({ hash:'#/agenda/semana/' + dia(0) });
  confere('a semana: a grade de horas com os eventos', await p.locator('.n-cal-col .n-cal-ev').count() >= 2);
  confere('a barra do calendário: Hoje, as setas, o título e a visão', await p.locator('.n-cal-barra .n-cal-tit').count() === 1
    && await p.locator('.n-cal-barra [data-n-hoje]').count() === 1 && await p.locator('.n-cal-barra [data-n-passo]').count() === 2
    && await texto(p, '.n-cal-barra [data-n-visao][aria-pressed="true"]') === 'Semana');
  await ir(p, '#/agenda/semana/' + dia(1), 1200);
  const corpo = await texto(p, '#agx-corpo');
  confere('as outras camadas: a tarefa com prazo (ORT-14)', /ORT-14/.test(corpo), corpo.slice(0, 200));
  await ir(p, '#/agenda/semana/' + dia(0), 1200);

  await p.keyboard.press('m'); await p.waitForTimeout(900);
  confere('M: a visão do mês', /^#\/agenda\/mes\//.test(await p.evaluate(() => location.hash)) && await p.locator('.n-cal-mes').count() === 1);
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
  await p.click('.evp-disp-topo .btn'); await p.waitForTimeout(700);
  const l1 = await lido();
  await p.click('.evp-disp-topo .btn'); await p.waitForTimeout(700);
  const l2 = await lido();
  await p.click('.evp-disp-topo .btn'); await p.waitForTimeout(700);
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
  await p.click('#ev-conv-lista button:is([title="Remover Carla Mendonça"],[aria-label="Remover Carla Mendonça"])'); await p.waitForTimeout(300);
  confere('tirar quem está no grupo pede para desvincular o grupo', /Desvincule o grupo/.test(await texto(p, '#toast'))
    && /Carla/.test(await texto(p, '#ev-conv-lista')));
  await p.selectOption('#ev-rep', 'Semanal'); await p.waitForTimeout(100);
  await p.click('#ev-salvar'); await p.waitForTimeout(900);
  const comGrupo = (await rpcs(p, 'agenda_evento_salvar')).pop();
  confere('o evento novo grava o grupo pelo id, com a lista', JSON.stringify(comGrupo?.grupos) === '[6]'
    && comGrupo.obrigatorios.includes(17) && comGrupo.recorrencia === 'Semanal', comGrupo);

  await ir(p, '#/agenda/evento/e4', 1200);
  const daily = await texto(p, '#ev-conv-lista');
  const doGrupo = await p.locator('#ev-conv-lista .n-info').evaluateAll(l => l.map(x => x.dataset.dica).join(' | '));
  confere('a série aberta mostra o grupo ligado, e o (i) diz que quem entrar é convidado para as próximas', /Órtese/.test(daily) && /Quem entrar no grupo é convidado para as próximas ocorrências/.test(doGrupo), [daily, doGrupo]);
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
  confere('as configurações listam os predefinidos', pds.length === 3 && /Reunião geral/.test(pds[0]) && /Reunião de gerência/.test(pds[1]) && /Evento com escalas\s*Com escala/.test(pds[2]), pds);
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

/* ================= a grade: mouse e teclado ================= */
{
  console.log('\nA grade: arrastar, teclado e atalhos');
  const { ctx, p, erros } = await abrir({ hash:'#/agenda/semana/' + dia(2) });
  const hash = () => p.evaluate(() => location.hash);
  const ult = async () => (await rpcs(p, 'agenda_evento_salvar')).pop();
  const quantos = async () => (await rpcs(p, 'agenda_evento_salvar')).length;
  const nada = async () => { await p.evaluate(() => document.activeElement?.blur?.()); };
  /* o ponto da tela de um dia e uma hora, com a grade rolada até ele */
  const ponto = (d, min, folga = 0.5) => p.evaluate(([d, min, folga]) => {
    const g = document.querySelector('.n-cal-grade'), c = document.querySelector(`.n-cal-col[data-dia="${d}"]`);
    const y0 = c.getBoundingClientRect().height * min / 1440; if (y0 < g.scrollTop + 60 || y0 > g.scrollTop + g.clientHeight - 200) g.scrollTop = Math.max(0, y0 - 160);
    const r = c.getBoundingClientRect(); return [r.left + r.width * folga, r.top + r.height * min / 1440]; }, [d, min, folga]);
  const arrasta = async (de, ate) => { await p.mouse.move(...de); await p.mouse.down(); await p.mouse.move(de[0] + 6, de[1] + 8, { steps:2 }); await p.mouse.move(...ate, { steps:8 }); };
  const ev = nome => p.locator('.n-cal-col .n-cal-ev', { hasText:nome }).first();

  /* criar arrastando num espaço vazio */
  let a = await ponto(dia(2), 18 * 60), b = await ponto(dia(2), 19 * 60 + 30);
  await arrasta(a, b);
  confere('arrastar num espaço vazio mostra a sombra com o horário', /18:00 a 19:30/.test(await texto(p, '.n-cal-sombra')), await texto(p, '.n-cal-sombra'));
  await p.mouse.up(); await p.waitForTimeout(250);
  confere('ao soltar, abre o criar rápido com o foco no nome', await p.evaluate(() => document.activeElement?.id) === 'agr-tit');
  await p.keyboard.type('Ensaio'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  let g = await ult();
  confere('e grava no dia e no horário do arrasto', g?.titulo === 'Ensaio' && g.data === dia(2) && g.hora_inicio === '18:00' && g.hora_fim === '19:30', g);
  confere('o evento novo aparece na grade, e a sombra sai', await ev('Ensaio').count() === 1 && await p.locator('.n-cal-sombra').count() === 0);

  /* mover com o mouse: sem convidados, não pergunta */
  let r = await ev('Ensaio').boundingBox();
  let de = [r.x + r.width / 2, r.y + 12], [x2, y2] = await ponto(dia(2), 20 * 60); const [, y1] = await ponto(dia(2), 18 * 60);
  await arrasta(de, [de[0], de[1] + (y2 - y1)]); await p.mouse.up(); await p.waitForTimeout(700);
  g = await ult();
  confere('arrastar o compromisso muda o horário e guarda a duração', g?.id && !('titulo' in g) && g.data === dia(2) && g.hora_inicio === '20:00' && g.hora_fim === '21:30', g);
  confere('soltar não abre a página do evento', /^#\/agenda\/semana/.test(await hash()));

  /* esticar pela borda de baixo */
  r = await ev('Ensaio').boundingBox(); de = [r.x + r.width / 2, r.y + r.height - 3];
  await arrasta(de, [de[0], de[1] - (y2 - y1) / 4]); await p.mouse.up(); await p.waitForTimeout(700);
  g = await ult();
  confere('puxar a borda de baixo muda só o fim', g?.hora_inicio === '20:00' && g.hora_fim === '21:00', g);

  /* Esc no meio do arrasto não grava */
  let n = await quantos(); r = await ev('Ensaio').boundingBox();
  await arrasta([r.x + r.width / 2, r.y + 10], [r.x + r.width / 2, r.y - 90]); await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(300);
  confere('Esc no meio do arrasto devolve o compromisso, sem gravar', await quantos() === n && await p.locator('.n-cal-sombra').count() === 0);

  /* pelo teclado: espaço pega, setas levam, espaço solta */
  await ev('Ensaio').focus(); await p.keyboard.press('Space'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Shift+ArrowDown');
  confere('na mão pelo teclado, a voz diz o dia e o horário', /20:30 a 21:45/.test(await texto(p, '.n-cal-voz')), await texto(p, '.n-cal-voz'));
  await p.keyboard.press('Space'); await p.waitForTimeout(700); g = await ult();
  confere('espaço, setas e espaço movem o compromisso', g?.hora_inicio === '20:30' && g.hora_fim === '21:45', g);

  /* com convidados, pergunta; desistir devolve */
  await ponto(dia(2), 14 * 60); n = await quantos();
  await ev('Reunião geral').focus(); await p.keyboard.press('Space'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Space'); await p.waitForTimeout(400);
  confere('com convidados, mover pergunta se avisa', await p.locator('#modal.open #ag-notif').count() === 1);
  await p.click('#modal.open .acts .btn.ghost'); await p.waitForTimeout(500);
  confere('desistir não grava, e o compromisso volta para a hora dele', await quantos() === n && /^14:00/.test(await texto(p, '.n-cal-ev:has-text("Reunião geral")')), await texto(p, '.n-cal-ev:has-text("Reunião geral")'));

  /* criar pelo teclado, na grade */
  await p.focus('.n-cal-cols'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
  confere('na grade, setas e Enter abrem o criar rápido', await p.locator('#agx-rapido').count() === 1 && await p.inputValue('#agr-hi') === '09:30', await p.locator('#agx-rapido').count() && await p.inputValue('#agr-hi'));
  const h0 = await hash();
  await p.keyboard.type('mjtdslc');
  confere('escrevendo o nome, nenhum atalho dispara', await hash() === h0 && await p.inputValue('#agr-tit') === 'mjtdslc');
  await p.focus('#agr-ok'); await p.keyboard.press('m'); await p.waitForTimeout(200);
  confere('com o criar rápido aberto, M no botão também não', await hash() === h0);
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  confere('Esc fecha o criar rápido e devolve o foco à grade', await p.locator('#agx-rapido').count() === 0 && await p.evaluate(() => document.activeElement?.classList.contains('n-cal-cols')));

  /* atalhos mortos com qualquer coisa aberta por cima */
  await nada(); await p.keyboard.press('Control+k'); await p.waitForTimeout(350);
  const palAberta = await p.evaluate(() => !!document.querySelector('dialog[open]'));
  await p.evaluate(() => document.activeElement?.blur?.()); for (const k of ['m', 'd', 'j', 'l', 'c']) await p.keyboard.press(k);
  await p.waitForTimeout(300);
  confere('com a busca da casca aberta, nenhum atalho dispara', palAberta && await hash() === h0, [palAberta, await hash()]);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.evaluate(() => agModalAusencia()); await p.waitForTimeout(300); await p.evaluate(() => document.activeElement?.blur?.());
  for (const k of ['m', 'd', 'j', 'l', 'c']) await p.keyboard.press(k); await p.waitForTimeout(300);
  confere('com uma janela aberta, nenhum atalho dispara', await p.locator('#modal.open').count() === 1 && await hash() === h0, await hash());
  await p.evaluate(() => fechaModal()); await p.waitForTimeout(250);
  await p.click('#agx-mais'); await p.waitForTimeout(250); const menu = await texto(p, '#n-menu-aberto');
  confere('o menu ao lado de Novo evento traz ausência, marco e o Google', /Ausência/.test(menu) && /Marco da equipe/.test(menu) && /Google/.test(menu), menu);
  await p.keyboard.press('j'); await p.waitForTimeout(250);
  confere('com um menu aberto, nenhum atalho dispara', await hash() === h0);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); await nada();
  await p.keyboard.press('l'); await p.waitForTimeout(700);
  confere('L: a lista, e os atalhos voltam a valer', /^#\/agenda\/lista\//.test(await hash()) && await p.locator('.n-cal-lista .n-cal-ev').count() > 2);

  /* o lado: hoje, o mês pequeno, os calendários e o convite */
  await ir(p, '#/agenda/semana/' + dia(0), 1200);
  confere('o mês pequeno cabe na coluna dele', await p.evaluate(() => { const c = document.querySelector('.agx-lado').getBoundingClientRect(); return [...document.querySelectorAll('.n-calm-g button')].every(b => { const r = b.getBoundingClientRect(); return r.left >= c.left - 1 && r.right <= c.right + 1; }); }));
  confere('uma pintura só na tela, e ela não fica atrás do calendário', await p.locator('#main n-pintura').count() === 1 && await p.locator('.n-cal n-pintura').count() === 0);
  await p.click(`.n-calm-g button[data-d="${dia(2)}"]`); await p.waitForTimeout(800);
  confere('escolher um dia no mês pequeno leva a visão até ele', await hash() === '#/agenda/semana/' + dia(2), await hash());
  await p.uncheck('.agx-camadas [data-camada="eventos"]'); await p.waitForTimeout(300);
  confere('desmarcar o calendário tira os eventos dele, e só eles', await ev('Reunião geral').count() === 0 && await p.locator('.n-cal-ev').count() > 0);
  await p.check('.agx-camadas [data-camada="eventos"]'); await p.waitForTimeout(300);
  await p.click('#agx-conv .rsvp button:has-text("Talvez")'); await p.waitForTimeout(800);
  const rs = (await rpcs(p, 'agenda_responder')).pop();
  confere('responder ao convite daqui grava, e ele sai da lista', rs?.p_id === 'e2' && rs.p_resposta === 'talvez' && !(await p.locator('#agx-conv').isVisible()), rs);

  /* no mês: arrastar um evento de um dia para o outro */
  await ir(p, '#/agenda/mes/' + dia(2).slice(0, 7), 1200);
  const cel = d => p.locator(`.n-cal-cel[data-dia="${d}"]`).boundingBox();
  const chip = p.locator('.n-cal-cel .n-cal-ev', { hasText:'Ensaio' }).first(); await chip.scrollIntoViewIfNeeded();
  const dest = await p.evaluate(d => { const l = [...document.querySelectorAll('.n-cal-cel')].map(c => c.dataset.dia), i = l.indexOf(d); return l[i % 7 ? i - 1 : i + 1]; }, dia(2));
  r = await chip.boundingBox(); const c2 = await cel(dest);
  await arrasta([r.x + 30, r.y + 10], [c2.x + 40, c2.y + 50]);
  confere('no mês, o dia embaixo do compromisso fica marcado', await p.evaluate(d => document.querySelector('.n-cal-cel.alvo')?.dataset.dia === d, dest));
  await p.mouse.up(); await p.waitForTimeout(700); g = await ult();
  confere('soltar noutro dia do mês muda só a data', g?.data === dest && !('hora_inicio' in g), g);
  confere('nenhum erro de página (grade)', !erros.length, erros);
  await ctx.close();
}


{
  console.log('\nCelular');
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/agenda' });
  confere('celular: a agenda abre no dia, sem rolagem horizontal', /^#\/agenda/.test(await p.evaluate(() => location.hash)) && await semRolagem(p));
  confere('celular: a semana em cima, um dia por vez', await p.locator('.n-cal-tira button').count() === 7 && await p.locator('.n-cal-col').count() === 1);
  /* nada da agenda fica por cima da barra de baixo */
  const cobre = () => p.evaluate(() => { const l = [...document.querySelectorAll('body *')].filter(n => getComputedStyle(n).position === 'fixed' && n.closest('nav')); const barra = l.map(n => n.closest('nav')).find(n => n && n.getBoundingClientRect().bottom > innerHeight - 40) || [...document.querySelectorAll('nav')].find(n => { const r = n.getBoundingClientRect(); return r.top > innerHeight - 120 && r.width > 300; });
    if (!barra) return 'sem barra'; return [...barra.querySelectorAll('a,button')].filter(b => b.offsetWidth).filter(b => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !t || !barra.contains(t); }).length; });
  confere('celular: nada cobre a barra de baixo', await cobre() === 0, await cobre());
  const outro = await p.evaluate(() => { const b = [...document.querySelectorAll('.n-cal-tira button')].find(x => x.getAttribute('aria-pressed') !== 'true'); b.click(); return true; }); await p.waitForTimeout(700);
  confere('celular: tocar num dia da tira troca o dia', outro && await p.locator('.n-cal-tira button[aria-pressed="true"]').count() === 1 && await p.evaluate(h => location.hash !== '#/agenda/dia/' + h, dia(0)));
  for (const v of ['semana', 'mes', 'lista']){ await p.click(`.n-cal-barra [data-n-visao="${v}"]`); await p.waitForTimeout(800); confere(`celular: ${v} sem rolagem horizontal na página`, await semRolagem(p)); }
  await p.click('.agx-ver'); await p.waitForTimeout(500);
  confere('celular: os calendários abrem numa folha', await p.locator('dialog[open] [data-camada="eventos"]').count() === 1);
  confere('nenhum erro de página (celular)', !erros.length, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
