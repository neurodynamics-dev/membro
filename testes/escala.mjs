/* O evento com escalas (3.3.0). Dono: atividades-agenda.
   Confere, com asserção (sai com código 1 se algo falhar): o painel (a
   grade com quem está e o que falta, os seus horários, a cobertura, as
   pessoas); escolher com clique, arraste e teclado; confirmar e retirar a
   própria presença e a de um colega, com as pessoas recomendadas pela
   agenda; o número de pessoas de um horário; criar pelo predefinido, com
   os dias, os horários e as colunas; editar; o que não passa; o registro
   de participação preenchido; quem não organiza; e o celular.
   Rode com o portal servido da raiz: python3 -m http.server 8765
   Com CAPTURAS=pasta, guarda as telas nos dois temas. */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const stubDe = papel => stubAdmin.replace("papel:'admin'", `papel:'${papel}'`);
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', env:{ ...process.env, LANG:'C.UTF-8', LC_ALL:'C.UTF-8' } });
let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
async function abrir({ vp = { width:1440, height:1000 }, hash = '#/', stub = stubAdmin, teste = null, tema = 'claro', toque = false } = {}){
  const ctx = await nav.newContext({ viewport:vp, hasTouch:toque, isMobile:toque }), p = await ctx.newPage(), erros = []; p.setDefaultTimeout(5000);
  p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route(/fonts\.googleapis|raw\.githubusercontent/, r => r.abort());
  await p.addInitScript(t => { try { localStorage.setItem('nd.menu', 'aberto'); localStorage.setItem('nro.tema', t); localStorage.setItem('nd.tema', t); } catch(e){} }, tema);
  if (teste) await p.addInitScript(t => { window.__teste = { ...(window.__teste || {}), ...t }; }, teste);
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])'); await p.waitForTimeout(1300);
  return { ctx, p, erros };
}
const ir = async (p, h, espera = 1000) => { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(espera); };
const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);
const texto = async (p, sel) => { const l = p.locator(sel).first(); return (await l.count()) ? ((await l.textContent()) || '').replace(/\s+/g, ' ').trim() : ''; };
const dia = d => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const casa = (posto, d, h) => `[data-k="${posto}|${dia(d)}|${h * 60}"]`;
const foto = (p, nome) => process.env.CAPTURAS ? p.screenshot({ path:`${process.env.CAPTURAS}/${nome}.png`, fullPage:true }) : null;
const cls = (p, sel) => p.locator(sel).getAttribute('class');

{
  console.log('\nO painel');
  const { ctx, p, erros } = await abrir({ hash:'#/agenda/evento/e6' });
  confere('o evento com escala abre no painel', await texto(p, '#main h1') === 'Mostra de projetos' && await p.locator('.n-esc').count() === 1, await texto(p, '#main h1'));
  confere('uma casa por horário: 4 e 3 horas em dois estandes', await p.locator('.n-esc-casa').count() === 14, await p.locator('.n-esc-casa').count());
  confere('com gente e completa', /completa/.test(await cls(p, casa('po1', 50, 13))) && /Bruno/.test(await texto(p, casa('po1', 50, 13))));
  confere('sem ninguém', /vazia/.test(await cls(p, casa('po1', 50, 15))));
  confere('incompleta diz o grupo que falta', /parcial/.test(await cls(p, casa('po2', 50, 13))) && /Falta Sinais/.test(await texto(p, casa('po2', 50, 13))), await texto(p, casa('po2', 50, 13)));
  confere('o horário que não precisa de ninguém fica neutro', /livre/.test(await cls(p, casa('po1', 50, 16))));
  confere('duas pessoas, uma do grupo: completa', /completa/.test(await cls(p, casa('po2', 51, 9))));
  confere('a cobertura conta os horários', /3 de 13/.test(await texto(p, '#esca-cobre')) && /9 horários sem ninguém/.test(await texto(p, '#esca-cobre')), await texto(p, '#esca-cobre'));
  confere('as pessoas, com as horas', /Bruno Tavares.*3 h/.test(await texto(p, '#esca-gente')) && /Carla Mendonça.*2 h/.test(await texto(p, '#esca-gente')), await texto(p, '#esca-gente'));
  confere('sem horário seu', /Nenhum horário seu/.test(await texto(p, '#esca-meus')));
  confere('sem escolha, sem barra', !await p.locator('#esca-barra').isVisible());
  await foto(p, 'painel-claro');

  console.log('\nEscolher e confirmar');
  await p.click(casa('po1', 50, 15)); await p.waitForTimeout(100);
  confere('um clique escolhe e mostra as ações', await p.locator('#esca-barra').isVisible() && /Estande A.*15:00 às 16:00/.test(await texto(p, '#esca-barra')), await texto(p, '#esca-barra'));
  const meio = async s => { const b = await p.locator(s).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await p.click(casa('po1', 50, 15));
  await p.mouse.move(...await meio(casa('po1', 51, 10))); await p.mouse.down(); await p.mouse.move(...await meio(casa('po2', 51, 10)), { steps:4 }); await p.mouse.move(...await meio(casa('po2', 51, 11)), { steps:4 }); await p.mouse.up(); await p.waitForTimeout(150);
  confere('arrastar escolhe o retângulo', await p.locator('.n-esc-casa[aria-pressed="true"]').count() === 4 && /4 horários, 4 h/.test(await texto(p, '#esca-barra')), await texto(p, '#esca-barra'));
  await foto(p, 'escolha-claro');
  await p.keyboard.press('Escape');
  confere('Esc limpa a escolha', await p.locator('.n-esc-casa[aria-pressed="true"]').count() === 0 && !await p.locator('#esca-barra').isVisible());
  await p.click(casa('po1', 50, 13)); await p.click('#esca-barra [aria-label="Limpar a escolha"]');
  await p.click(casa('po1', 50, 14)); await p.click(casa('po1', 50, 15)); await p.click('#esca-barra .btn.confirma'); await p.waitForTimeout(700);
  const c = (await rpcs(p, 'escala_confirmar')).pop();
  confere('confirmar a própria presença manda os trechos', c?.evento === 'e6' && !c.registros.length && c.faixas.length === 2 && c.faixas[0].posto === 'po1' && c.faixas[0].de === 840 && c.faixas[0].ate === 900, c);
  confere('a grade mostra você, com contorno', /minha/.test(await cls(p, casa('po1', 50, 15))) && /Você/.test(await texto(p, casa('po1', 50, 15))));
  confere('horários seguidos viram um só', /14:00 às 16:00/.test(await texto(p, '#esca-meus')) && /2 h no total/.test(await texto(p, '#esca-meus')), await texto(p, '#esca-meus'));
  confere('além do pedido tem tom próprio', /alem/.test(await cls(p, casa('po1', 50, 14))));
  confere('a escolha se limpa depois de confirmar', !await p.locator('#esca-barra').isVisible());
  confere('o aviso fala do e-mail', /e-mail/.test(await p.evaluate(() => document.body.innerText)) );
  await p.click(casa('po1', 50, 14)); await p.click('#esca-barra >> text=Retirar minha presença'); await p.waitForTimeout(700);
  confere('retirar só o horário escolhido', (await rpcs(p, 'escala_retirar')).length === 1 && /15:00 às 16:00/.test(await texto(p, '#esca-meus')), await texto(p, '#esca-meus'));

  console.log('\nTeclado');
  await p.focus(casa('po1', 50, 13)); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Shift+ArrowDown');
  confere('setas andam e Shift estende', await p.locator('.n-esc-casa[aria-pressed="true"]').count() === 2 && await p.evaluate(() => document.activeElement.dataset.k) === `po2|${dia(50)}|840`, await p.evaluate(() => document.activeElement.dataset.k));
  await p.keyboard.press('Escape'); confere('Esc na grade limpa', await p.locator('.n-esc-casa[aria-pressed="true"]').count() === 0);
  confere('a grade é uma parada só do Tab', await p.locator('.n-esc-casa[tabindex="0"]').count() === 1);

  console.log('\nUm colega');
  await p.click(casa('po2', 50, 14)); await p.click('#esca-barra >> text=Confirmar presença de um colega'); await p.waitForTimeout(600);
  const oc = (await rpcs(p, 'portal_agenda_ocupacao')).pop();
  confere('consulta a agenda compartilhada, só dos dias escolhidos', oc?.p_registros.includes(11) && !oc.p_registros.includes(4) && !oc.p_registros.includes(23) && new Date(oc.p_ate) - new Date(oc.p_de) === 864e5, oc);
  confere('quem tem compromisso não é recomendado', !/Recomendadas/.test(await texto(p, '#esca-op')) && /Bruno Tavares\s*Compromisso em conflito, Sinais/.test(await texto(p, '#esca-op')), await texto(p, '#esca-op'));
  await p.click('.n-folha [data-fecha]'); await p.waitForTimeout(200);
  await p.click(casa('po2', 50, 14)); await p.click(casa('po2', 50, 16)); await p.click('#esca-barra >> text=Confirmar presença de um colega'); await p.waitForTimeout(600);
  confere('livre e do grupo que falta: recomendado', /Recomendadas.*Bruno Tavares\s*Livre neste horário, Sinais.*Outras pessoas.*Carla/.test(await texto(p, '#esca-op')), await texto(p, '#esca-op'));
  await foto(p, 'colega-claro');
  confere('sem marcar ninguém, o botão espera', await p.locator('#esca-ok').isDisabled());
  await p.fill('#esca-q', 'carla'); await p.click('.esca-p >> text=Carla Mendonça'); await p.fill('#esca-q', ''); await p.click('.esca-p >> text=Bruno Tavares');
  confere('duas pessoas de uma vez, e a busca não perde a marca', await texto(p, '#esca-ok') === 'Confirmar presença de 2 pessoas', await texto(p, '#esca-ok'));
  await p.click('#esca-ok'); await p.waitForTimeout(700);
  const cc = (await rpcs(p, 'escala_confirmar')).pop();
  confere('confirma as duas e fecha', cc?.registros.slice().sort().join() === '11,17' && await p.locator('.n-folha').count() === 0 && /completa/.test(await cls(p, casa('po2', 50, 16))), cc);

  console.log('\nQuem organiza');
  await p.click(casa('po2', 50, 16)); await p.click('#esca-barra >> text=Mais ações'); await p.waitForTimeout(200);
  confere('retira uma pessoa pelo menu', /Retirar destes horários.*Bruno Tavares.*Carla Mendonça/.test(await texto(p, '#n-menu-aberto')), await texto(p, '#n-menu-aberto'));
  await p.click('#n-menu-aberto >> text=Carla Mendonça'); await p.waitForTimeout(700);
  confere('e ela sai da casa', !/Carla/.test(await texto(p, casa('po2', 50, 16))));
  await p.click(casa('po2', 50, 15)); await p.click('#esca-barra >> text=Mais ações'); await p.click('#n-menu-aberto >> text=Mudar o número de pessoas'); await p.waitForTimeout(200);
  await p.fill('#esca-min', '0'); await p.click('[data-esca-ok]'); await p.waitForTimeout(700);
  confere('zero deixa o horário fora da cobertura', /livre/.test(await cls(p, casa('po2', 50, 15))) && (await rpcs(p, 'escala_necessidade')).pop()?.minimo === 0);
  confere('sem rolagem horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));

  console.log('\nRegistrar a participação');
  await p.click('text=Registrar participação'); await p.waitForTimeout(1500);
  confere('abre o registro já preenchido', await p.evaluate(() => location.hash) === '#/servicos/eventos/novo/e6' || await p.locator('#ef-nome').inputValue() === 'Mostra de projetos', await p.evaluate(() => location.hash));
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}
{
  console.log('\nO registro, com um id de verdade');
  const id = '11111111-2222-4333-8444-555555555555', stub = stubAdmin.replaceAll("'e6'", `'${id}'`).replace('{ e6:{', `{ '${id}':{`);
  const { ctx, p, erros } = await abrir({ hash:`#/servicos/eventos/novo/${id}`, stub });
  confere('nome, local e datas do evento', await p.inputValue('#ef-nome') === 'Mostra de projetos' && await p.inputValue('#ef-local') === 'Praça de Serviços' && await p.inputValue('#ef-ini') === dia(50) && await p.inputValue('#ef-fim') === dia(51), await p.inputValue('#ef-nome'));
  const gente = await p.evaluate(() => docs.evForm.participantes.map(x => [x.nome, x.papel, x.horas].join('|')));
  confere('quem está na escala, com as horas de cada pessoa', gente.join() === 'Bruno Tavares|Expositor(a)|3,Carla Mendonça|Expositor(a)|2', gente);
  confere('as horas do evento são as de quem ficou mais', await p.inputValue('#ef-horas') === '3', await p.inputValue('#ef-horas'));
  await foto(p, 'registro-claro');
  confere('sem erro de página', !erros.length, erros); await ctx.close();
}
{
  console.log('\nCriar pelo predefinido');
  const { ctx, p, erros } = await abrir({ hash:`#/agenda/novo/${dia(20)}` });
  confere('evento comum: uma data só', await p.locator('#ev-data').count() === 1 && await p.locator('#esca-forma').count() === 0);
  await p.selectOption('#ev-pd', 'pd3'); await p.waitForTimeout(700);
  confere('com escalas: a matriz de dias no lugar da data', await p.locator('#esca-forma').count() === 1 && await p.locator('#ev-data').count() === 0 && await p.locator('.esca-dia').count() === 1);
  await p.selectOption('#ev-pd', 'pd1'); await p.waitForTimeout(300);
  confere('trocar o predefinido volta ao evento comum', await p.locator('#ev-data').count() === 1 && await p.locator('#esca-forma').count() === 0);
  await p.selectOption('#ev-pd', 'pd3'); await p.waitForTimeout(300);
  await p.fill('#ev-tit', 'Feira de ciências');
  await p.fill('.esca-dia input[aria-label="Início do dia 1"]', '10:00'); await p.click('text=Adicionar dia');
  confere('adicionar dia copia o horário do anterior', await p.inputValue('.esca-dia input[aria-label="Dia 2"]') === dia(21) && await p.inputValue('.esca-dia input[aria-label="Início do dia 2"]') === '10:00');
  await p.fill('.esca-dia input[aria-label="Término do dia 2"]', '09:00'); await p.click('#ev-salvar'); await p.waitForTimeout(300);
  confere('término antes do início não salva', !(await rpcs(p, 'escala_evento_salvar')).length);
  await p.fill('.esca-dia input[aria-label="Término do dia 2"]', '12:30');
  await p.fill('.esca-posto input[aria-label="Nome da coluna 1"]', 'Estande Opalina'); await p.click('text=Exigir pessoa de um grupo'); await p.click('text=Adicionar coluna');
  await p.click('#ev-salvar'); await p.waitForTimeout(300);
  confere('coluna sem nome não salva', !(await rpcs(p, 'escala_evento_salvar')).length);
  await p.fill('.esca-posto input[aria-label="Nome da coluna 2"]', 'Estande Nebula'); await p.fill('.esca-posto input[aria-label="Pessoas ao mesmo tempo na coluna 2"]', '2');
  await foto(p, 'formulario-claro');
  await p.click('#ev-salvar'); await p.waitForTimeout(1300);
  const s = (await rpcs(p, 'escala_evento_salvar')).pop();
  confere('salva o evento e a escala de uma vez', s?.evento.titulo === 'Feira de ciências' && s.evento.predefinido_id === 'pd3' && !('data' in s.evento) && s.escala.passo === 60 && s.escala.janelas.length === 2 && s.escala.janelas[1].fim === '12:30'
    && s.escala.postos[0].regras.length === 1 && s.escala.postos[1].minimo === 2, s);
  confere('e abre a escala', /^#\/agenda\/evento\//.test(await p.evaluate(() => location.hash)) && await p.locator('.n-esc-casa').count() > 0, await p.evaluate(() => location.hash));
  confere('o último horário pode ser mais curto', await p.locator('.n-esc-casa', { hasText:'12:00 às 12:30' }).count() === 2);

  console.log('\nEditar');
  await p.click('.n-cab >> text=Editar'); await p.waitForTimeout(900);
  confere('o formulário volta com os dias e as colunas', await p.locator('.esca-dia').count() === 2 && await p.inputValue('.esca-posto input[aria-label="Nome da coluna 2"]') === 'Estande Nebula');
  await p.click('#ev-salvar'); await p.waitForTimeout(300);
  confere('sem mudança não grava', (await rpcs(p, 'escala_evento_salvar')).length === 1);
  await p.click('[aria-label="Excluir o dia 2"]'); await p.click('#ev-salvar'); await p.waitForTimeout(400);
  confere('pergunta se avisa os convidados', await p.locator('#ag-notif').isChecked()); await p.click('#modal .btn.solid'); await p.waitForTimeout(1200);
  const e = (await rpcs(p, 'escala_evento_salvar')).pop();
  confere('tirar um dia, com as colunas pelo id', e?.escala.janelas.length === 1 && e.escala.postos.every(o => o.id), e?.escala);
  await ir(p, '#/agenda/config/predefinidos'); await p.click('text=Evento com escalas'); await p.waitForTimeout(400);
  confere('a opção Com escala no predefinido', await p.isChecked('#pd-escala'));
  confere('sem erro de página', !erros.length, erros); await ctx.close();
}
{
  console.log('\nCriar rápido e recusas');
  const { ctx, p, erros } = await abrir({ hash:'#/agenda', teste:{ escalaErro:{ escala_confirmar:'evento_cancelado' } } });
  await p.evaluate(d => agRapido(d, 600, 660, 500, 400), dia(1)); await p.waitForTimeout(200);
  await p.fill('#agr-tit', 'Mostra'); await p.selectOption('#agr-pd', 'pd3'); await p.click('#agr-ok'); await p.waitForTimeout(1200);
  confere('criar rápido com escalas leva ao formulário', /^#\/agenda\/novo\//.test(await p.evaluate(() => location.hash)) && await p.locator('#esca-forma').count() === 1 && await p.inputValue('#ev-tit') === 'Mostra' && await p.inputValue('.esca-dia input[aria-label="Início do dia 1"]') === '10:00');
  await ir(p, '#/agenda/evento/e6', 1300); await p.click(casa('po1', 50, 15)); await p.click('#esca-barra .btn.confirma'); await p.waitForTimeout(500);
  confere('recusa do banco vira aviso, e a escolha fica', /O evento foi cancelado/.test(await p.evaluate(() => document.body.innerText)) && await p.locator('.n-esc-casa[aria-pressed="true"]').count() === 1);
  confere('sem erro de página', !erros.length, erros); await ctx.close();
}
{
  console.log('\nQuem não organiza');
  const { ctx, p, erros } = await abrir({ hash:'#/agenda/evento/e6', stub:stubDe('leitura').replace("titulo:'Mostra de projetos', tipo:'Evento com escalas'", "titulo:'Mostra de projetos', tipo:'Evento com escalas', x:1").replace("status:'Preparação', owner_registro:4,\n      recorrencia:'Única', serie_id:null, visibilidade:'equipe', cor:null, predefinido_id:'pd3'", "status:'Preparação', owner_registro:11,\n      recorrencia:'Única', serie_id:null, visibilidade:'equipe', cor:null, predefinido_id:'pd3'") });
  confere('vê a escala e confirma, sem editar', await p.locator('.n-esc-casa').count() === 14 && await p.locator('.n-cab >> text=Editar').count() === 0 && await p.locator('.n-cab >> text=Registrar participação').count() === 0);
  await p.click(casa('po1', 50, 13)); confere('só retira quem confirmou', await p.locator('#esca-barra >> text=Mais ações').count() === 0 && await p.locator('#esca-barra .btn.confirma').count() === 1);
  await p.click(casa('po2', 50, 13)); confere('e pode desfazer a do colega que confirmou', await p.locator('#esca-barra >> text=Mais ações').count() === 1);
  await p.click('#esca-meus >> text=Não vou'); await p.waitForTimeout(600);
  confere('responder que não vai', (await rpcs(p, 'agenda_responder')).pop()?.p_resposta === 'nao' && /Você respondeu que não vai/.test(await texto(p, '#esca-meus')));
  confere('sem erro de página', !erros.length, erros); await ctx.close();
}
{
  console.log('\nCelular e tema escuro');
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/agenda/evento/e6', toque:true });
  confere('dois estandes em dois dias: um dia por vez', await p.locator('.n-esc-casa').count() === 8 && await p.locator('#esca-dias button').count() === 3, await p.locator('.n-esc-casa').count());
  await p.tap(casa('po1', 50, 15)); await p.tap(casa('po2', 50, 15)); await p.waitForTimeout(200);
  confere('o toque escolhe vários', await p.locator('.n-esc-casa[aria-pressed="true"]').count() === 2);
  if (process.env.CAPTURAS) await p.screenshot({ path:`${process.env.CAPTURAS}/celular-tela.png` });
  await foto(p, 'celular-claro');
  confere('sem rolagem horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  await p.locator('#esca-dias button').nth(2).tap(); await p.waitForTimeout(200);
  confere('trocar o dia limpa a escolha', await p.locator('.n-esc-casa').count() === 6 && !await p.locator('#esca-barra').isVisible());
  confere('sem erro de página', !erros.length, erros); await ctx.close();
  const e = await abrir({ hash:'#/agenda/evento/e6', tema:'escuro' }); await e.p.evaluate(() => NRO.aplicarTema?.('escuro')); await e.p.evaluate(() => { document.documentElement.dataset.tema = 'escuro'; }); await e.p.click(casa('po1', 50, 15)); await e.p.waitForTimeout(300);
  await foto(e.p, 'painel-escuro'); confere('tema escuro sem erro', !e.erros.length, e.erros); await e.ctx.close();
}
await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
