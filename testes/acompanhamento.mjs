/* As ferramentas de acompanhamento (3.1.0) no navegador, com o portal de
   verdade e as respostas das funções de verdade. Cada ato é feito com cliques
   e conferido na tela que volta do banco:
     pesquisa     responder a PCM, faltar resposta, envio único, quem vê resultado
     todos        as cinco inativas: à vista, o aviso, a resposta livre, quem administra
     painel       reagendar, link separado, dispensar, lembrar, agendar, encerrar, ligar
     reporte      configurar o período, desativar e mudar uma semana
     recadastro   periodicidade e campanha; repetição do inventário
     bloqueio     pendência vencida tranca o portal, menos o que não pode esperar
     reunioes     criar, confirmar, QR e check-in, presença à mão, justificativa
     ocorrencias  advertência, contestação, segunda ocorrência abre processo
     processo     defesa, decisão, recurso e julgamento
     progresso    metas, análise, dia do check-in cruzado com a agenda, quem vê, período
     regra        inclusão automática num grupo, com a prévia
     nucleo       menu, busca, Caixa e endereços antigos

   node testes/acompanhamento.mjs [parte ...]     repete com testes/amostras-acompanhamento.json
   GRAVAR=1 node testes/acompanhamento.mjs        contra o PostgreSQL local, e grava as amostras:
     o banco `demo` pronto (db/testes/3.1.0_demo.sql) e db/testes/ponte-banco.mjs no ar */
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'; import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const M = new URL('.', import.meta.url).pathname, PORTAL = process.env.PORTAL || 'http://localhost:8765', GRAVAR = !!process.env.GRAVAR, ARQ = M + 'amostras-acompanhamento.json';
const LIB = ['stub-supabase.js', 'stub-acessos.js', 'stub-diretorio.js', 'stub-acompanhamento.js'].map(f => readFileSync(M + f, 'utf8')).join('\n');
const guardadas = existsSync(ARQ) ? JSON.parse(readFileSync(ARQ, 'utf8')) : {};
const b = await chromium.launch(); let falhas = 0, certas = 0;
const J = 'dialog[open]:last-of-type';

async function parte(nome, { antes, como, hash = '#/acompanhamento', w = 1440, h = 900 }, faz){
  const linhas = [`\n${nome}`], confere = (texto, cond, extra) => { cond ? certas++ : falhas++; linhas.push(`${cond ? '  ok   ' : '  FALHA'} ${texto}${cond || extra === undefined ? '' : ' ' + JSON.stringify(extra).slice(0, 500)}`); };
  const db = 'demo_' + nome.replace(/\W/g, ''), am = guardadas[nome], quando = GRAVAR ? new Date() : new Date(am?.em || Date.now());
  const sql = q => GRAVAR && execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', q]).toString().trim();
  if (GRAVAR){ execFileSync('dropdb', ['--if-exists', '--force', db], { stdio:'ignore' }); execFileSync('createdb', ['-T', 'demo', db]); if (antes) sql(antes); }
  const ctx = await b.newContext({ viewport:{ width:w, height:h }, hasTouch:w < 700, isMobile:w < 700, reducedMotion:'reduce', timezoneId:'America/Sao_Paulo', locale:'pt-BR', permissions:['clipboard-read', 'clipboard-write'] }), p = await ctx.newPage(), erros = []; p.setDefaultTimeout(7000);
  p.on('pageerror', e => erros.push(e.message)); if (!GRAVAR) await p.clock.setFixedTime(quando);
  await p.route(/supabase-js[@-]/, r => r.fulfill({ contentType:'text/javascript', body:LIB })); await p.route(/^https?:\/\/(?!localhost)/, r => r.request().url().includes('supabase-js') ? r.fallback() : r.abort());
  await p.addInitScript(([db, am]) => { if (am) window.__amostras = am; else window.__ponte = db; try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} }, [db, GRAVAR ? null : am || { l:{}, a:[] }]);
  await p.goto(`${PORTAL}/index.html#/ajuda`); await p.waitForFunction(() => window.__demo?.entrarComo && document.querySelector('#main h1'), null, { timeout:15000 });
  const pronta = async () => { await p.waitForTimeout(250); await p.waitForFunction(() => document.querySelector('#main h1') && !document.querySelector('#main [aria-busy=true],#main .n-esq') && !window.__emVoo, null, { timeout:9000 }).catch(() => {}); await p.waitForTimeout(250); await p.waitForFunction(() => !window.__emVoo, null, { timeout:9000 }).catch(() => {}); await p.waitForTimeout(100); };
  const c = { p, sql, confere, pronta,
    ir:async x => { await p.evaluate(v => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); if (location.hash === v) render(route()); else location.hash = v; }, x); await pronta(); },
    como:async (r, x) => { await p.evaluate(() => { location.hash = '#/ajuda'; }); await p.evaluate(v => window.__demo.entrarComo(v), r); await p.waitForTimeout(300); if (GRAVAR) await p.evaluate(async () => { await sb.rpc('caixa_minha'); });   /* o contador da Caixa relê quando quer: a gravação tem sempre a leitura de cada conta */
      if (x) await c.ir(x); },
    t:async (s = '#main') => ((await p.locator(s).first().innerText({ timeout:4000 }).catch(() => '')) || '').replace(/\s+/g, ' ').trim(), n:s => p.locator(s).count(),
    clica:async (texto, onde = '#main') => { await p.locator(`${onde} :is(button,a):has-text("${texto}")`).first().click(); await p.waitForTimeout(350); },
    envia:async () => { await p.locator(`${J} .n-acoes .btn`).last().click(); await p.waitForTimeout(600); await pronta(); },
    toast:() => p.evaluate(() => [...document.querySelectorAll('.toast,#toast,[role=status]')].map(x => x.textContent).join(' | ')),
    menu:async (linha, item) => { await p.locator('#main tbody tr', { hasText:linha }).first().locator('button[data-n-acoes]').click(); await p.locator('[role=menuitem]', { hasText:item }).first().click(); await p.waitForTimeout(350); },
    linha:l => c.t(`#main tbody tr:has-text("${l}")`), hash:() => p.evaluate(() => location.hash),
    ato:nome => p.evaluate(x => (window.__rpcs || []).filter(c => c.nome === x).map(c => c.p).at(-1) || null, nome) };
  if (como) await c.como(como, hash);
  try { await faz(c); } catch(e){ confere('a parte vai até o fim', false, e.message.split('\n').slice(0, 4).join(' ')); if (process.env.FOTO) await p.screenshot({ path:`${process.env.FOTO}/${db}.png` }); }
  if (GRAVAR){ await p.waitForTimeout(900); await pronta(); }   /* os contadores do menu leem por trás */
  confere('sem erro na página', !erros.length, erros); confere('sem rolar de lado', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (GRAVAR){
    const g = await p.evaluate(() => window.__gravadas);   /* leitura igual à anterior não precisa ir de novo */
    for (const v of Object.values(g.l)){ let antes; for (const k of Object.keys(v).map(Number).sort((a, b) => a - b)){ const x = JSON.stringify(v[k]); if (x === antes) delete v[k]; antes = x; } }
    guardadas[nome] = { em:quando.toISOString(), ...g };
  }
  else { const sem = await p.evaluate(() => window.__semGravacao || []); confere('toda leitura tem gravação', !sem.length, sem.slice(0, 3)); }
  await ctx.close(); if (GRAVAR) execFileSync('dropdb', ['--if-exists', '--force', db], { stdio:'ignore' }); console.log(linhas.join('\n'));
}
const HOJE = "(now() at time zone 'America/Sao_Paulo')";

const PARTES = {
pesquisa:() => parte('pesquisa', { como:18 }, async ({ p, ir, como, confere, t, n, clica, envia, toast }) => {
  const F = '#acp-ferramentas', falta = '#acp-form .acp-q.falta', botao = () => p.locator('#acp-form .n-decisao .btn.solid').click().then(() => p.waitForTimeout(350)), nota = async k => { const l = p.locator('#acp-form fieldset'), q = await l.count(); for (let i = 0; i < q; i++) await l.nth(i).locator('.acp-escala label').nth((i + k) % 5).click(); return q; };
  confere('a galeria diz o que falta responder', /2 para responder/.test(await t('#main .n-cab')) && /PCM.*Dezembro de 2026.*Pendente/.test(await t(F)), await t());
  confere('o ícone fica à esquerda do texto', await p.locator(`${F} a`).first().evaluate(a => { const [i, x] = ['.n-quadro', '.txt'].map(q => a.querySelector(q).getBoundingClientRect()); return i.right < x.left && a.getBoundingClientRect().height >= 110; }));
  confere('quem não é do Pessoal não vê gestão nenhuma', !/Inativa/.test(await t(F)) && await n('#main a[href*="/gestao/"], #lt-nav a[href*="/gestao/"]') === 0);
  await clica('PCM', F); await p.waitForTimeout(600); confere('a PCM abre na equipe, em três partes', /Equipe.*Gestão.*Reunião geral/.test(await t('#acp-form .n-caminho')) && /Sinto que faço parte da equipe/.test(await t('#acp-form')) && !/Meu gestor/.test(await t('#acp-form')), await t('#acp-form'));
  confere('diz como a resposta é guardada e quem lê o comentário', /sem o seu nome/.test(await t('#acp-form .n-nota')) && /Só o Depto. de Pessoal lê/.test(await t('#acp-form')));
  const caixa = q => p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return { x:r.left, y:r.top, l:r.width, dir:r.right, pe:r.bottom }; }, q), tamanho = p.viewportSize();
  const lado = async () => { const [perg, leg, esc1, bar, main] = await Promise.all(['.acp-perg', '.acp-q legend', '.acp-q .acp-reg', '#acp-form .n-decisao', '#main'].map(caixa)); return { perg, leg, esc1, bar, main }; };
  await p.setViewportSize({ width:1333, height:675 }); let v = await lado();
  confere('na tela larga, o formulário ocupa a largura e a escala fica na linha da pergunta', v.bar.dir - v.perg.x > v.main.l * .9 && v.esc1.x >= v.leg.dir && Math.abs(v.esc1.y - v.leg.y) < 12, v);
  confere('e os botões ficam ao lado, sem cobrir pergunta', v.bar.x >= v.perg.dir && v.bar.pe <= 675, v.bar);
  await p.setViewportSize({ width:390, height:844 }); v = await lado(); confere('no celular, a escala vai para baixo da pergunta e a barra para o pé, sem rolar de lado', v.esc1.y >= v.leg.pe && v.bar.y > 600 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), v);
  await p.setViewportSize(tamanho);
  await botao(); confere('faltando resposta, não segue e marca as perguntas', await n(falta) === 4 && await p.locator('#acp-form .n-erro', { hasText:'Escolha uma resposta.' }).count() === 4);
  await nota(0); await p.locator('#acp-form textarea').fill('Mais conversa entre os grupos.'); await botao(); confere('a segunda parte é a gestão, com o nome de quem lidera', /Ana Figueiredo/.test(await t('#acp-form')) && /Meu gestor se importa/.test(await t('#acp-form')), await t('#acp-form'));
  await clica('Voltar', '#acp-form'); confere('voltar não perde nada', await n('#acp-form input:checked') === 4 && await p.inputValue('#acp-form textarea') === 'Mais conversa entre os grupos.'); await botao();
  await nota(1); await botao(); confere('a terceira é a última reunião geral, com a data', /Reunião geral de dezembro/.test(await t('#acp-form')) && /Satisfação com a reunião/.test(await t('#acp-form')), await t('#acp-form'));
  await p.locator('#acp-form fieldset').first().locator('.acp-escala label').nth(4).click(); await p.locator('#acp-form fieldset').last().getByText('Prefiro não responder').click(); confere('a conta das respostas acompanha', /9 de 9/.test(await t('#acp-conta')), await t('#acp-conta'));
  await botao(); confere('a janela avisa que não tem volta', /Não é possível corrigir depois/.test(await t(J)), await t(J)); await envia();
  confere('depois do envio, o formulário sai', /Respostas enviadas/.test(await t()) && await n('#acp-form') === 0, await t());
  await ir('#/acompanhamento/pcm'); confere('e fica só o registro, sem as respostas', /Dezembro de 2026.*Enviado/i.test(await t()) && !/Mais conversa/.test(await t()), await t());
  await ir('#/acompanhamento'); confere('a ferramenta deixa de ser pendência', /1 para responder/.test(await t('#main .n-cab')) && /PCM.*Enviado.*PERMA/.test(await t(F)), await t('#main'));
  await como(12, '#/acompanhamento/pcm/resultados'); confere('quem não lidera não vê resultado da PCM', !/Resultados/.test(await t('#main .n-secoes')) && !/de 5/.test(await t()), await t());
  await como(4, '#/acompanhamento/pcm/resultados'); confere('quem lidera vê a própria gestão, a equipe, a reunião e os gestores abaixo', await n('#acp-b-gestao') === 1 && await n('#acp-b-equipe') === 1 && await n('#acp-b-reuniao') === 1 && /Bruno Tavares/.test(await t('#acp-abaixo')), await t());
  confere('cada número tem meta e rosto', /Meta \d+%/.test(await t('#acp-b-gestao')) && await n('#acp-b-gestao .n-rosto:is(.bom,.perto,.ruim)') === 1 && await n('#acp-corpo .n-meta-linha') === 9, await t('#acp-b-gestao'));
  confere('o que se escreve sobre a equipe não chega a quem lidera', !/Comentários sobre a equipe/.test(await t()) && /Comentários sobre a gestão/.test(await t()));
  await p.locator('#acp-corpo .n-meta-linha', { hasText:'Acolhimento' }).click(); await p.waitForTimeout(400); confere('a linha abre a análise, com a pergunta e o histórico', /Recebo respeito e acolhimento/.test(await t(J)) && /Histórico/.test(await t(J)) && /Rodada anterior/.test(await t(J)), await t(J));
  await p.locator(`${J} label`, { hasText:'Rodada anterior' }).click(); confere('e compara com outra base', /da base/.test(await t(`${J} .topo`)), await t(`${J} .topo`)); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await clica('Bruno Tavares', '#acp-abaixo'); await p.waitForTimeout(500); confere('o cartão abre só a gestão daquela pessoa', await n('#acp-b-gestao') === 1 && await n('#acp-b-equipe') === 0 && /Bruno Tavares/.test(await t('.acp-de')), await t());
  await como(21, '#/acompanhamento/pcm/resultados'); confere('o Pessoal vê a equipe, a reunião e os comentários, e não a gestão dos outros', /Comentários sobre a equipe/.test(await t()) && await n('#acp-b-reuniao') === 1 && !/Bruno Tavares|Helena Vaz/.test(await t('#acp-corpo')), await t());
  await como(12, '#/acompanhamento/perma/resultados'); confere('a PERMA mostra a equipe a todos, com metas', /Engajamento/.test(await t()) && /Butler/.test(await t()) && /na meta/.test(await t()) && await n('#acp-corpo .n-meta-linha') === 8, await t());
}),

/* todas inativas: à vista, abertas a quem é o público delas, sem cobrança */
todos:() => parte('todos', { como:12, antes:"update acomp_ferramentas set ativa = false; delete from acomp_rodadas where estado in ('aberta', 'agendada')" }, async ({ p, ir, como, confere, t, n, clica, envia, hash, ato, toast }) => {
  const F = '#acp-ferramentas', nota = async () => { const l = p.locator('#acp-form fieldset'), q = await l.count(); for (let i = 0; i < q; i++) await l.nth(i).locator('.acp-escala label').nth(3).click(); await p.locator('#acp-form .n-decisao .btn.solid').click(); await p.waitForTimeout(350); };
  confere('quem não lidera vê as cinco, com o estado', await n(`${F} a`) === 5 && await n(`${F} .n-estado:has-text("Inativa")`) === 5 && /Nenhuma pendência/.test(await t('#main .n-cab')), await t());
  confere('só o reporte fica claro', await n(`${F} a.inativo`) === 1 && /Reporte de liderança/.test(await t(`${F} a.inativo`)) && +await p.locator(`${F} a.inativo .n-quadro`).evaluate(x => getComputedStyle(x).opacity) < .6);
  await clica('Reporte de liderança', F); confere('o clique diz que não é para a pessoa, sem sair da tela', /não disponível para você/.test(await t(J)) && /ao menos um liderado/.test(await t(J)) && await hash() === '#/acompanhamento', await t(J));
  await p.locator(`${J} button:has-text("Fechar")`).click(); await p.waitForTimeout(250); confere('fechar volta à galeria', await n(J) === 0);
  await ir('#/acompanhamento/reporte'); confere('pelo endereço, a mesma resposta', /não disponível para você/.test(await t()) && await n('#rep-enviar') === 0, await t());
  await ir('#/acompanhamento'); await clica('PCM', F); await p.waitForTimeout(600); confere('a PCM inativa abre com o formulário', /PCM inativa/.test(await t('#acp-form .n-nota')) && /A resposta é livre/.test(await t('#acp-form .n-nota')) && !/responda até/.test(await t()), await t('#acp-form'));
  await nota(); await nota(); await envia(); confere('e recebe a resposta', /Respostas enviadas/.test(await t()) && (await ato('acomp_responder'))?.p.livre === true, await t());
  await ir('#/acompanhamento/pcm'); confere('uma vez no mês: fica o envio', await n('#acp-form') === 0 && /espontânea.*Enviado/.test(await t()), await t());
  await ir('#/acompanhamento/perma'); confere('a PERMA inativa também abre', /PERMA inativa/.test(await t('#acp-form .n-nota')), await t());
  await como(11, '#/acompanhamento'); confere('quem lidera não tem nenhuma clara', await n(`${F} a.inativo`) === 0);
  await clica('Reporte de liderança', F); await p.waitForTimeout(400); confere('e entra no reporte, sem aviso', /^#\/acompanhamento\/reporte/.test(await hash()) && await n(J) === 0, await hash());   /* o reporte inativo por dentro: testes/reporte-lider.mjs */
  await como(4, '#/acompanhamento'); await clica('Reporte de liderança', F); await p.waitForTimeout(500); confere('quem administra entra pela gestão', await hash() === '#/acompanhamento/gestao/reporte' && /Ferramenta inativa/.test(await t()) && /Envio livre/.test(await t()) && /Ao ativar/.test(await t('#acg-semanas')), (await t()).slice(0, 500));
  await ir('#/acompanhamento/gestao/pcm'); confere('a rodada espontânea mostra quem respondeu', /espontânea/.test(await t()) && /Fábio Lins/.test(await t()) && await n('#main button:has-text("Lembrar pendentes")') === 0, (await t()).slice(0, 600));
  await clica('Ativar'); await envia(); confere('e ativa a ferramenta', JSON.stringify((await ato('acomp_configurar'))?.p) === '{"ferramenta":"pcm","ativa":true}' && await n('#main button:has-text("Desativar")') === 1 && !/Ferramenta inativa/.test(await t()), (await t()).slice(0, 300));
}),

painel:() => parte('painel', { como:21, hash:'#/acompanhamento/gestao/pcm' }, async ({ p, ir, como, confere, t, n, clica, envia, menu, linha, hash, ato, toast }) => {
  confere('a gestão é uma aba da ferramenta', /Responder.*Resultados.*Meus envios.*Gestão/.test(await t('#main .n-secoes')) && /PCM/.test(await t('#main h1')), await t('#main .n-secoes'));
  await ir('#/acompanhamento'); confere('a galeria do Pessoal tem as cinco, sem botão de gestão à vista', await n('#acp-ferramentas a') === 5 && !/Gestão|Configurar/.test(await t('#acp-ferramentas')), await t('#acp-ferramentas'));
  await clica('Reporte de liderança', '#acp-ferramentas'); await p.waitForTimeout(500); confere('escolher a ferramenta abre as opções dela', await hash() === '#/acompanhamento/gestao/reporte' && /Configurar/.test(await t('#main .n-cab')) && /Meu reporte.*Gestão/.test(await t('#main .n-secoes')), await t());
  await ir('#/acompanhamento/gestao/pcm'); confere('a evolução das rodadas aparece com a meta', /mediana das encerradas/.test(await t('#acg-rodadas')), await t('#acg-rodadas'));
  await menu('Fábio Lins', 'Enviar link separado'); await p.fill('#ac-motivo', 'Viagem de campo'); await envia();
  const link = await t(`${J} .acg-links small`); confere('o link separado aparece para copiar, com o nome', /#\/acompanhamento\/link\/[0-9a-f-]{36}$/.test(link) && /Fábio Lins/.test(await t(J)), link);
  await clica('Copiar', J); confere('copiar leva o endereço inteiro', await p.evaluate(() => navigator.clipboard.readText()) === link);
  await p.locator(`${J} [data-fecha]`).click(); await p.waitForTimeout(300);
  await menu('Fábio Lins', 'Voltar ao prazo geral'); await p.waitForTimeout(500); confere('o prazo próprio sai', (await ato('acomp_excecao_excluir'))?.p_id && await n('#main tbody tr:has-text("Fábio Lins") .n-info') === 0);
  await menu('Fábio Lins', 'Reagendar'); await p.fill('#ac-prazo', '2027-01-20'); await envia(); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  confere('reagendar muda só o prazo da pessoa', /20 jan|20\/01|20 de jan/.test(await linha('Fábio Lins')) && !/20 jan|20\/01|20 de jan/.test(await linha('Rafael Moura')), [await linha('Fábio Lins'), await linha('Rafael Moura')]);
  await menu('Rafael Moura', 'Dispensar'); await p.locator(`${J} textarea, ${J} input`).first().fill('Entrou há uma semana'); await envia();
  confere('dispensar tira da cobrança', /Dispensad/.test(await linha('Rafael Moura')), await linha('Rafael Moura'));
  await menu('Rafael Moura', 'Retirar dispensa'); await p.waitForTimeout(500); confere('e a dispensa pode ser retirada', /Pendente/.test(await linha('Rafael Moura')), await linha('Rafael Moura'));
  await clica('Lembrar pendentes'); await envia(); confere('lembrar vai a todos os pendentes', (await ato('acomp_rodada_acao'))?.p.acao === 'lembrar');
  await clica('Agendar rodada'); await p.fill('#rd-tit', 'Rodada extra'); await p.fill('#rd-abre', '2027-03-01'); await envia();
  const extra = '#acg-agendadas .n-item:has-text("Rodada extra")', ag = () => t('#acg-agendadas');
  confere('a rodada agendada aparece com data', /Rodada extra.*abre 1 de março/i.test(await ag()), await ag());
  await clica('Reagendar', extra); await p.fill('#rd-abre', '2027-03-08'); await p.fill('#rd-prazo', '2027-03-12'); await p.fill('#rd-fecha', '2027-03-20'); await envia();
  confere('e pode ser reagendada', /Rodada extra.*8 de março.*prazo 12 de março/.test(await ag()), await ag());
  await clica('Cancelar', extra); await envia(); confere('e cancelada, sem mexer na outra', !/Rodada extra/.test(await ag()) && /Janeiro de 2027/.test(await ag()), await ag());
  await clica('Configurar'); await p.selectOption('#cf-prazo', '2'); await p.fill('#cf-prazo-h', '20:00'); await envia();
  confere('a configuração fica gravada', (await ato('acomp_configurar'))?.p.cfg.dia_prazo === 2); await clica('Configurar'); confere('e volta no formulário', await p.inputValue('#cf-prazo') === '2' && await p.inputValue('#cf-prazo-h') === '20:00'); await p.keyboard.press('Escape');
  const em = () => t('#acg-emails'), q = () => p.frameLocator(`${J} iframe`).locator('body').innerText();
  confere('os e-mails vêm desligados, com os seis modelos', /Desligados/.test(await em()) && /E-mails desligados/.test(await t('#main .n-cab')) && await n('#acg-emails .n-item') === 6, await em());
  await p.getByRole('button', { name:'Ver o e-mail Abertura' }).click(); await p.locator(`${J} iframe`).waitFor(); confere('ver mostra o assunto e o e-mail pronto', /PCM de dezembro de 2026: responda até/.test(await t(J)) && /guardada sem o seu nome/.test(await q()), await t(J));
  await clica('Enviar exemplo para mim', J); await p.waitForTimeout(400); confere('o exemplo vai só para quem pede', JSON.stringify(await ato('acomp_email_teste')) === '{"p_ferramenta":"pcm","p_tipo":"abertura"}'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await clica('Ligar e-mails'); await envia(); confere('ligar os e-mails é um ato à parte', JSON.stringify((await ato('acomp_configurar'))?.p) === '{"ferramenta":"pcm","emails":true}' && /Ligados/.test(await em()) && /Desligar e-mails/.test(await em()), await em());
  await clica('Encerrar'); await envia(); confere('encerrar fecha a rodada', /Encerrada/.test(await t()), (await t()).slice(200, 700));
  await clica('Desativar'); await envia(); confere('desativar muda o estado da ferramenta', /Inativa/i.test(await t()) && await n('#main button:has-text("Ativar")') > 0, (await t()).slice(0, 300));
  confere('e desliga os e-mails junto', /Desligados/.test(await em()) && await p.locator('#acg-emails button:has-text("Ligar e-mails")').isDisabled(), await em());
  await como(4, '#/acompanhamento/gestao/pcm'); confere('quem administra o portal também gere', await n('#main button:has-text("Configurar")') === 1, (await t()).slice(0, 300));
  await como(12, '#/acompanhamento/gestao/pcm'); confere('membro da equipe não abre o painel', await n('#main button:has-text("Configurar")') === 0 && /Acesso restrito/.test(await t()), await t());
}),

link:() => parte('link', { antes:"update acomp_rodadas set prazo = now() - interval '1 day', abre_em = now() - interval '6 days' where estado = 'aberta'; update acomp_ferramentas set bloqueia = false", como:21, hash:'#/acompanhamento/gestao/pcm' }, async ({ p, como, confere, t, menu, envia, hash }) => {
  await menu('Fábio Lins', 'Enviar link separado'); await envia(); const link = await t(`${J} .acg-links small`);
  await como(12, link.slice(link.indexOf('#'))); await p.waitForTimeout(700); confere('o link leva a pessoa direto ao formulário, com o prazo dela', await hash() === '#/acompanhamento/pcm' && /Responda até|responda até/.test(await t()), [await hash(), (await t()).slice(0, 300)]);
  await como(16, link.slice(link.indexOf('#'))); await p.waitForTimeout(500); confere('o link de outra pessoa não abre', /Link|só abre|outra pessoa|acesso/i.test(await t()) && await hash() !== '#/acompanhamento/pcm', [await hash(), await t()]);
}),

reporte:() => parte('reporte', { como:21, hash:'#/servicos/reporte/config' }, async ({ p, confere, t, n, clica, envia, menu, linha, hash, ato }) => {
  confere('o endereço antigo da configuração leva ao painel', await hash() === '#/acompanhamento/gestao/reporte', await hash());
  await clica('Configurar'); await p.selectOption('#cf-abre', '1'); await p.fill('#cf-abre-h', '09:00'); await p.selectOption('#cf-prazo', '3'); await p.fill('#cf-prazo-h', '18:00'); await p.selectOption('#cf-fecha', '6'); await envia();
  const c = (await ato('reporte_configurar'))?.p; confere('início, prazo e fim do período vão ao banco', c?.dia_abre === 1 && c.hora_abre === '09:00' && c.dia_prazo === 3 && c.dia_fecha === 6, c);
  await clica('Configurar'); confere('e voltam no formulário', await p.inputValue('#cf-abre') === '1' && await p.inputValue('#cf-prazo-h') === '18:00' && await p.inputValue('#cf-fecha') === '6');
  await p.selectOption('#cf-abre', '4'); await p.locator(`${J} .n-acoes .btn`).last().click(); await p.waitForTimeout(600); confere('início depois do prazo é recusado no campo', await n(`${J} [aria-invalid=true]`) === 1, await t(J)); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const sem = await p.locator('#acg-semanas tbody tr').nth(2).innerText(), nome = sem.split(/\t|\n/)[0].trim();
  await menu(nome, 'Desativar na semana'); await p.locator(`${J} textarea, ${J} input`).first().fill('Recesso'); await envia();
  confere('a semana escolhida fica inativa', /Inativo/.test(await linha(nome)) && /Alterada/.test(await linha(nome)), await linha(nome));
  await menu(nome, 'Ativar na semana'); await p.waitForTimeout(500); confere('e volta a valer', !/Inativo/.test(await linha(nome)), await linha(nome));
  await menu(nome, 'Mudar horários'); await p.fill('#sm-prazo-h', '12:00'); await envia(); confere('a semana aceita horário próprio', /12:00/.test(await linha(nome)) && /Alterada/.test(await linha(nome)), await linha(nome));
  await menu(nome, 'Voltar ao padrão'); await p.waitForTimeout(500); confere('e volta ao padrão', !/Alterada/.test(await linha(nome)) && /18:00/.test(await linha(nome)), await linha(nome));
}),

recadastro:() => parte('recadastro', { como:21, hash:'#/admin/recadastro' }, async ({ p, ir, confere, t, n, clica, envia, hash, ato }) => {
  confere('o endereço antigo leva ao painel', await hash() === '#/acompanhamento/gestao/recadastro', await hash());
  await clica('Configurar'); await p.selectOption('#cf-periodo', '6'); await p.fill('#cf-dias', '21'); await envia();
  confere('a periodicidade por pessoa fica à vista', /a cada 6 meses/i.test(await t()) && (await ato('acomp_configurar'))?.p.cfg.prazo_dias === 21, (await t()).slice(0, 500));
  await clica('Nova campanha'); await p.fill('#rc-tit', 'Recadastro de março'); await p.fill('#rc-de', '2027-03-01'); await p.fill('#rc-prazo', '2027-03-15'); await envia();
  confere('a campanha agendada entra na lista', /Recadastro de março.*Agendada/i.test(await t()), (await t()).slice(-700));
  await p.locator('#main .n-item, #main li', { hasText:'Recadastro de março' }).first().locator('button:has-text("Reagendar")').click(); await p.waitForTimeout(300); await p.fill('#rc-de', '2027-03-08'); await envia();
  confere('e pode ser reagendada', /começa.*8/.test(await t()) && (await ato('recadastro_campanha_salvar'))?.p.id, (await t()).slice(-700));
  await ir('#/acompanhamento/gestao/inventario'); await clica('Repetição'); await p.selectOption('#cf-periodo', '12'); await envia(); confere('o inventário aceita repetição', (await ato('acomp_configurar'))?.p.cfg.periodo_meses === 12);
}),

bloqueio:() => parte('bloqueio', { antes:"update acomp_rodadas set prazo = now() - interval '1 hour', abre_em = now() - interval '5 days' where estado = 'aberta'; update acomp_ferramentas set bloqueia = true", como:12, hash:'#/atividades' }, async ({ p, ir, confere, t, hash }) => {
  confere('com a PCM fora do prazo, o portal leva a ela', await hash() === '#/acompanhamento/pcm' && /prazo encerrado/i.test(await t()), [await hash(), (await t()).slice(0, 200)]);
  await ir('#/pessoas'); confere('as outras telas não abrem', await hash() === '#/acompanhamento/pcm', await hash());
  for (const h of ['#/acompanhamento/ocorrencias', '#/acompanhamento/reunioes', '#/pedidos/novo/ouvidoria', '#/pedidos/novo/afastamento', '#/conta/seguranca']){ await ir(h); confere(`${h} continua aberto`, (await hash()).startsWith(h), await hash()); }
  await ir('#/acompanhamento/pcm'); while (!await p.locator(J).count()){ const l = p.locator('#acp-form fieldset'), q = await l.count(); for (let k = 0; k < q; k++) await l.nth(k).locator('.acp-escala label').nth(3).click(); await p.locator('#acp-form .n-decisao .btn.solid').click(); await p.waitForTimeout(300); }
  await p.locator(`${J} .n-acoes .btn`).last().click(); await p.waitForTimeout(1200);
  await ir('#/atividades'); confere('respondeu, o portal volta', /^#\/atividades/.test(await hash()), await hash());
}),

reunioes:() => parte('reunioes', { como:21, hash:'#/acompanhamento/reunioes' }, async ({ p, ir, como, confere, t, n, clica, envia, linha, hash, ato, menu }) => {
  const M = '#acr-mes', bloco = m => p.locator(`.acr-bloco[data-mes="${m}"]`), ver = async m => { await bloco(m).click(); await p.waitForTimeout(150); };
  confere('o ano tem dez blocos, de fevereiro a dezembro, sem julho', JSON.stringify(await p.locator('.acr-bloco').evaluateAll(l => l.map(b => +b.dataset.mes))) === '[2,3,4,5,6,8,9,10,11,12]' && /Abertura/.test(await t('.acr-bloco[data-mes="2"]')) && /Fechamento/.test(await t('.acr-bloco[data-mes="12"]')));
  confere('abre no ano da próxima reunião, e as de fora dos dez meses ficam à parte', await p.inputValue('#acr-ano') === '2027' && /janeiro/.test(await t('#acr-outras')) && /extraordinária/.test(await t('#acr-outras')), await t('#acr-outras'));
  await clica('Marcar datas'); confere('a janela traz os meses sem data', await p.locator(`${J} input[type=date]`).count() === 10); await p.locator(`${J} .n-acoes .btn`).last().click(); await p.waitForTimeout(200); confere('sem data nenhuma, não marca', /Preencha pelo menos uma data/.test(await t(J)));
  await p.fill('#rd-2', '2027-03-20'); await p.locator(`${J} .n-acoes .btn`).last().click(); await p.waitForTimeout(200); confere('o dia precisa ser do mês', /Escolha um dia de fevereiro/.test(await t(J)));
  await p.evaluate(() => { window.__teste = { ...(window.__teste || {}), calendario:[{ id:'e1', tipo:'emenda', titulo:'Emenda de Carnaval', data_inicio:'2027-02-06', data_fim:'2027-02-07', observacao:null, registro:null }] }; });
  await p.fill('#rd-2', '2027-02-06'); await p.waitForTimeout(250); confere('a data perto de feriado é apontada', await t('#rd-2-folga') === 'Data não recomendada (perto de feriado): Emenda de Carnaval.');
  await p.fill('#rd-2', '2027-02-20'); await p.waitForTimeout(250); confere('e o aviso sai com outra data', await p.locator('#rd-2-folga').isHidden()); await p.fill('#rd-3', '2027-03-20'); await p.fill('#rd-12', '2027-12-11'); await envia();
  confere('as três nascem previstas', /20/.test(await t('.acr-bloco[data-mes="2"]')) && /Prevista/.test(await t('.acr-bloco[data-mes="3"]')) && /Prevista/.test(await t('.acr-bloco[data-mes="12"]')) && /Sem data/.test(await t('.acr-bloco[data-mes="4"]')) && await p.locator('.acr-bloco.prevista').count() === 3, await t('#acr-meses'));
  confere('a escolhida abre embaixo, com o prazo para confirmar', /Reunião geral de abertura/.test(await t(M)) && /Confirmar até 6 de fevereiro/.test(await t(M)) && /O convite sai com a confirmação/.test(await t(M)), await t(M));
  await ver(4); await clica('Marcar reunião', M); confere('marcar um mês já vem com o título', await p.inputValue('#ru-tit') === 'Reunião geral de abril'); await p.fill('#ru-data', '2027-04-17'); await envia(); confere('e o bloco dele se preenche', /17/.test(await t('.acr-bloco[data-mes="4"]')) && /17 de abril/.test(await t(M)), await t(M));
  await ver(2); await clica('Editar detalhes', M); await p.fill('#rt-ap', 'https://www.canva.com/design/DAF1/xyz/view'); await p.fill('#rt-pauta', 'Metas do ano'); await p.fill('#rt-obs', 'Confraternização logo após, no CEU'); await p.locator(`${J} .n-acoes .btn`).last().click(); await p.waitForTimeout(500); confere('o link que só permite ver é recusado', /só permite ver/.test(await t(J)), await t(J));
  await p.fill('#rt-ap', 'https://www.canva.com/design/DAF1/xyz/edit'); await envia(); confere('as observações aparecem com a reunião', /Observações Confraternização logo após, no CEU/.test(await t(M)), await t(M)); confere('a apresentação abre em outra aba, com a pauta', await p.locator(`${M} a:has-text("Abrir apresentação")`).getAttribute('href') === 'https://www.canva.com/design/DAF1/xyz/edit' && await p.locator(`${M} a:has-text("Abrir apresentação")`).getAttribute('target') === '_blank' && /Metas do ano/.test(await t(M)), await t(M));
  await clica('Abrir reunião', M); await p.waitForTimeout(500);
  confere('a reunião nasce prevista', /Reunião geral de abertura/.test(await t('#main h1')) && /Prevista/.test(await t('#main .n-cab')) && /Confirme até/.test(await t('#main .n-cab')), await t('#main .n-cab'));
  await clica('Confirmar reunião'); confere('confirmar avisa que os convites saem', /convite/.test(await t(J))); await envia();
  confere('confirmada, a falta conta', /Confirmada/.test(await t('#main .n-cab')) && /Conta para o processo/.test(await t('#acr-dados')), await t());
  confere('e a lista de convidados aparece', /Fábio Lins/.test(await t()) && await n('#acr-presenca, #main table') > 0);
  await clica('Editar'); await p.fill('#ru-ini', '15:00'); await p.fill('#ru-fim', '17:00'); await envia(); confere('editar muda o horário', /15:00 a 17:00/.test(await t('#acr-dados')), await t('#acr-dados'));
  await clica('Reuniões gerais', '#main .n-cab'); await p.waitForTimeout(500); confere('a volta é para o ano e o mês dela', await hash() === '#/acompanhamento/reunioes/2027' && await bloco(2).getAttribute('aria-pressed') === 'true' && /Confirmada/.test(await t('.acr-bloco[data-mes="2"]')), await hash());
  confere('confirmada, mostra quem respondeu o convite', /Vão 1 Talvez 0 Não vão 0 Sem resposta \d+/.test(await t(M)), await t(M));
  await como(12, '#/acompanhamento/reunioes/2027'); confere('quem não marca datas não vê os botões de gestão', !/Marcar datas|Nova reunião|Editar/.test(await t()) && /Abrir apresentação/.test(await t(M)), await t());
  await p.locator(`${M} .n-escolha`, { hasText:'Não vou' }).click(); await p.waitForTimeout(800); confere('responde ao convite ali mesmo', /Não vão 1/.test(await t(M)) && await p.locator(`${M} input[value=nao]`).isChecked(), await t(M));
  await clica('Avisar ausência', M); await p.fill('#rj-texto', 'Prova no mesmo horário.'); await envia(); confere('e avisa a ausência', /Ausência avisada, em análise/.test(await t()), await t());
  await como(21, '#/acompanhamento/reunioes/2027'); await ver(2); await clica('Abrir reunião', M); await p.waitForTimeout(500);
  await clica('Cancelar reunião'); await envia(); confere('e a reunião pode ser cancelada', /Cancelada/.test(await t('#main .n-cab')));
  await como(12, '#/acompanhamento/reunioes/2027'); confere('todos veem que foi cancelada', /Cancelada/.test(await t('.acr-bloco[data-mes="2"]')), await t('#acr-meses')); await como(21);
  /* a justificativa de Elisa espera o Pessoal; Fábio ainda precisa enviar a dele */
  await ir('#/acompanhamento/reunioes/2027'); await p.selectOption('#acr-ano', '2026'); await p.waitForTimeout(700); confere('o ano se troca no seletor e abre na última', await hash() === '#/acompanhamento/reunioes/2026' && await bloco(12).getAttribute('aria-pressed') === 'true' && await p.locator('.acr-bloco.realizada').count() === 4 && /18 de 22 presentes/.test(await t(M)) && /Abrir ata/.test(await t(M)), await t(M));
  await clica('Abrir reunião', M); await p.waitForTimeout(500); confere('o Pessoal vê a justificativa para decidir', /Elisa Nogueira/.test(await t('#acr-decidir')), await t('#acr-decidir'));
  await clica('Aceitar', '#acr-decidir'); await envia(); confere('aceita, sai da fila', await n('#acr-decidir') === 0 && /Falta justificada/.test(await linha('Elisa Nogueira')), await linha('Elisa Nogueira'));
  await menu('Igor', 'Marcar presença'); await p.waitForTimeout(500); confere('a presença pode ser marcada à mão, com o nome de quem marcou', /Presente/.test(await linha('Igor')) && /Gabi/.test(await linha('Igor')), await linha('Igor'));
  const h = await hash(); await como(12, h); confere('quem faltou vê o prazo e o botão', /Envie a justificativa até/.test(await t()) && !/Elisa Nogueira/.test(await t()), await t());
  await clica('Justificar falta'); await p.fill('#rj-texto', 'Estava em consulta médica no horário.'); await envia(); confere('a justificativa entra em análise', /Em análise/.test(await t()), await t());
  await como(21, h); await clica('Recusar', '#acr-decidir'); await p.locator(`${J} textarea, ${J} input`).first().fill('Sem comprovante.'); await envia(); confere('recusada, vira ocorrência', /recusada/.test(await linha('Fábio Lins')), await linha('Fábio Lins'));
  await como(12, '#/acompanhamento/ocorrencias'); confere('e a pessoa vê a ocorrência', /geral/i.test(await t('#acr-minhas')) && /Conversa pendente|Em processo/.test(await t('#acr-minhas')), await t('#acr-minhas'));
}),

checkin:() => parte('checkin', { antes:`update reunioes_gerais set data = ${HOJE}::date, hora_inicio = (${HOJE} - interval '10 minutes')::time, hora_fim = (${HOJE} + interval '50 minutes')::time where estado = 'confirmada'`, como:21, hash:'#/acompanhamento/reunioes' }, async ({ p, ir, como, confere, t, clica }) => {
  await clica('extraordinária'); await p.waitForTimeout(500); await clica('QR da presença'); await p.waitForTimeout(600);
  confere('o QR abre com o contador', await p.locator(`${J} svg[role=img]`).count() === 1 && /0 presentes/.test(await t(J)), await t(J));
  const cod = await p.evaluate(() => { const g = window.__gravadas, l = window.__amostras?.l || g.l; return Object.entries(l).filter(([k]) => k.includes('|reuniao_qr|')).flatMap(([, v]) => Object.values(v)).at(-1).codigo; });
  await p.locator(`${J} [data-fecha]`).click(); await como(12); await p.evaluate(c => registrarCheckin(c), cod); await p.waitForTimeout(700); confere('ler o QR registra a presença', /Boas-vindas, Fábio/.test(await t('body')) && /extraordinária/.test(await t('body')), (await t('body')).slice(0, 300));
  await p.evaluate(c => registrarCheckin(c), cod); await p.waitForTimeout(600); confere('ler de novo não duplica', /Presença já registrada/.test(await t('body')));
  await p.evaluate(() => registrarCheckin('R-00000000-0000-4000-8000-000000000000')); await p.waitForTimeout(600); confere('um QR qualquer é recusado', /QR inválido/.test(await t('body')));
  await p.locator('button:has-text("Ir para o portal")').click(); await p.waitForTimeout(900); confere('e a volta é para as reuniões', /Reuniões gerais/.test(await t('#main')), await t('#main'));
}),

/* a ocorrência e a ficha: a conversa registrada num lugar vale no outro */
conversa:() => parte('conversa', { como:21, hash:'#/acompanhamento/ocorrencias', antes:"select disciplina_pontuar('falta_reuniao', 'tela-1', 31, now() - interval '4 days', 'Faltou à reunião geral de dezembro.', null); select disciplina_pontuar('sinalizacao', 'tela-2', 32, now() - interval '2 days', 'Conversamos sobre as entregas de novembro. Volta a entregar às sextas.', 11); select disciplina_pontuar('advertencia', 'tela-3', 23, now() - interval '12 days', 'Material emprestado sem registro.', 21)" }, async ({ p, ir, como, confere, t, n, clica, envia, hash, toast }) => {
  const abre = async (onde, texto) => { await p.locator(`${onde} .n-item`, { hasText:texto }).first().click(); await p.waitForTimeout(350); }, item = (onde, texto) => p.locator(`${onde} .n-item`, { hasText:texto }).first().innerText({ timeout:4000 }).then(x => x.replace(/\s+/g, ' ')).catch(() => '');
  confere('a falta à reunião espera a conversa', /Conversa pendente/.test(await item('#acr-todas', 'Elisa Nogueira')), await t('#acr-todas'));
  confere('a sinalização e a advertência já vêm com ela', /Conversa registrada/.test(await item('#acr-todas', 'Rafael Moura')) && /Conversa registrada/.test(await item('#acr-todas', 'Vitor Nunes')), await t('#acr-todas'));
  confere('a de quem saiu da equipe está entre as encerradas', !/Diego Prado/.test(await t('#acr-todas')) && /Encerrada/.test(await item('#acr-encerradas', 'Diego Prado')), await t('#acr-encerradas'));
  await abre('#acr-todas', 'Rafael Moura'); confere('conversa registrada, sem botão para registrar de novo', /Volta a entregar às sextas/.test(await t(J)) && /Conversa.*com Bruno Tavares/.test(await t(J)) && !/Registrar (acordo|conversa)/.test(await t(J)), await t(J));
  await p.keyboard.press('Escape'); await p.waitForTimeout(250); await ir('#/pessoas/19/ocorrencias'); await ir('#/acompanhamento/ocorrencias'); await abre('#acr-todas', 'Vitor Nunes'); await clica('Anular', J); await p.fill('#pt-texto', 'Registro em duplicidade.'); await envia();
  await ir('#/pessoas/19/ocorrencias'); confere('o que muda em Ocorrências já está mudado na ficha aberta antes', /Anulada/.test(await item('#fic-ocorrencias', 'Advertência')), await t('#fic-ocorrencias'));
  await ir('#/acompanhamento/ocorrencias'); await abre('#acr-todas', 'Rafael Moura'); await clica('Ver ficha', J); await p.waitForTimeout(900); confere('a janela leva à ficha, nas ocorrências', await hash() === '#/pessoas/32/ocorrencias' && /Sinalização no reporte/.test(await t('#fic-ocorrencias')) && /Volta a entregar às sextas/.test(await t('#fic-ocorrencias')) && /Conversa registrada/.test(await t('#fic-ocorrencias')), [await hash(), await t('#ficha-body')]);
  await como(11, '#/acompanhamento/ocorrencias'); confere('o gestor vê quem lidera', /Elisa Nogueira/.test(await t('#acr-equipe')) && await n('#acr-todas') === 0, await t());
  await ir('#/pessoas/31/ocorrencias'); confere('e a mesma ocorrência na ficha, sem as anotações do Pessoal', /Conversa pendente/.test(await item('#fic-ocorrencias', 'reunião geral')) && await n('#fic-anotacoes') === 0 && await n('#ficha-body button:has-text("Registrar ocorrência")') === 0, await t('#ficha-body'));
  await abre('#fic-ocorrencias', 'reunião geral'); await clica('Registrar conversa', J); await p.fill('#pt-texto', 'Avisa até a véspera quando não puder ir.'); await envia();
  confere('registrada na ficha, a ficha muda na hora', /Conversa registrada/.test(await item('#fic-ocorrencias', 'reunião geral')) && /Acordo de .*com Bruno Tavares.*Avisa até a véspera/.test(await t('#fic-ocorrencias')), [await t('#fic-ocorrencias'), await toast()]);
  await abre('#fic-ocorrencias', 'reunião geral'); confere('quem escreveu só edita', /Editar acordo/.test(await t(J)) && !/Registrar conversa/.test(await t(J)), await t(J)); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  await ir('#/acompanhamento/ocorrencias'); confere('e Ocorrências diz o mesmo', /Conversa registrada/.test(await item('#acr-equipe', 'Elisa Nogueira')), await t('#acr-equipe'));
  await como(31, '#/pessoas/31/ocorrencias'); confere('a própria pessoa lê o acordo na ficha dela', /Avisa até a véspera/.test(await t('#fic-ocorrencias')) && await n('#fic-anotacoes') === 0, await t('#ficha-body'));
  await como(12, '#/pessoas/31/ocorrencias'); confere('um colega, não', !/Avisa até a véspera|Ocorrências/.test(await t()), (await t()).slice(0, 300));
  await como(21, '#/pessoas/31/ocorrencias'); await clica('Registrar ocorrência', '#fic-ocorrencias'); confere('o Pessoal registra da ficha, com a pessoa já escolhida', await p.inputValue('#oc-quem') === '31', await t(J));
  await p.keyboard.press('Escape'); await p.waitForTimeout(250); await clica('Anotar na ficha', '#fic-anotacoes'); confere('a anotação não oferece Advertência', !/Advertência/.test(await t(J)), await t(J)); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  await ir('#/pessoas/31/historico'); confere('a linha do tempo traz a ocorrência e a conversa, uma vez cada', /Falta à reunião geral/i.test(await t('#ficha-body')) && (await t('#ficha-body')).split('Avisa até a véspera').length === 2, (await t('#ficha-body')).slice(0, 600));
}),

ocorrencias:() => parte('ocorrencias', { como:21, hash:'#/acompanhamento/ocorrencias' }, async ({ p, ir, como, confere, t, n, clica, envia, hash }) => {
  const registra = async (reg, relato) => { await clica('Registrar ocorrência'); await p.selectOption('#oc-quem', String(reg)); await p.fill('#oc-relato', relato); };
  await registra(16, 'Deixou a bancada energizada ao sair do laboratório.'); await p.locator(`${J} .n-acoes .btn`).last().click(); await p.waitForTimeout(300);
  confere('sem ouvir a pessoa, não registra', /Ouça a pessoa antes/.test(await t(J)), await t(J)); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await registra(14, 'Deixou a bancada energizada ao sair do laboratório.'); await p.check('#oc-ouvida'); await envia(); confere('a advertência aparece na lista', /Otávio/.test(await t('#acr-todas')), await t('#acr-todas'));
  await como(14, '#/acompanhamento/ocorrencias'); confere('a pessoa vê a dela', /Advertência/.test(await t('#acr-minhas')) && await n('#acr-todas') === 0, await t());
  await clica('Advertência', '#acr-minhas'); await clica('Contestar', J); await p.fill('#pt-texto', 'A bancada estava em uso por outra pessoa.'); await envia(); confere('e contesta', /Contestada/.test(await t('#acr-minhas')), await t('#acr-minhas'));
  await como(24, '#/acompanhamento/ocorrencias'); await p.locator('#acr-todas .n-item', { hasText:'Otávio' }).first().click(); await p.waitForTimeout(300); await clica('Manter', J); await p.fill('#pt-texto', 'O registro da porta mostra a saída às 19h.'); await envia();
  confere('o Pessoal mantém', /Otávio.*Conversa registrada/.test(await t('#acr-todas')), await t('#acr-todas'));
  await registra(14, 'Voltou a deixar a bancada energizada, desta vez à noite.'); await p.check('#oc-ouvida'); await envia();
  confere('a segunda em 60 dias abre o processo', await hash().then(h => /processo\//.test(h)) || /Otávio/.test(await t('#acr-processos')), [await hash(), (await t()).slice(0, 500)]);
  await ir('#/acompanhamento/ocorrencias'); await registra(19, 'Ameaçou um colega durante a reunião do projeto.'); await p.selectOption('#oc-tipo', 'grave'); await p.selectOption('#oc-cat', 'violencia'); await envia(); confere('conduta grave abre direto', /processo\//.test(await hash()) && /Violência/.test(await t('#acr-motivo')), [await hash(), (await t()).slice(0, 400)]);
}),

processo:() => parte('processo', { como:28, hash:'#/acompanhamento/ocorrencias' }, async ({ p, ir, como, confere, t, n, clica, envia, hash, toast }) => {
  await clica('Ver processo'); await p.waitForTimeout(600); const h = await hash(); confere('a pessoa vê o prazo da defesa', /Envie a defesa até/.test(await t()), (await t()).slice(0, 400));
  await clica('Enviar defesa'); await p.fill('#pr-texto', 'Avisei a coordenação da minha ausência na véspera.'); await envia(); confere('defesa enviada, o processo segue', /Em decisão/.test(await t('#main .n-cab')) && /Avisei a coordenação/.test(await t()), await t('#main .n-cab'));
  await como(12, h); confere('quem não participa não abre o processo', !/Avisei/.test(await t()), (await t()).slice(0, 300));
  await como(18, h); await clica('Registrar decisão'); await p.locator(`${J} .n-acoes .btn`).last().click(); await p.waitForTimeout(300); confere('sem escolher, não decide', await n(J) === 1);
  await p.locator(`${J} label`, { hasText:'Desligar' }).click(); await p.fill('#pr-texto', 'Duas faltas sem aviso à equipe no período.'); await envia(); confere('a decisão abre o recurso', /Recurso/.test(await t('#main .n-cab')) && /Decisão: desligar/i.test(await t()), await t('#main .n-cab'));
  await como(28, h); await clica('Recorrer'); await p.fill('#pr-texto', 'Tenho o e-mail do aviso.'); await envia(); confere('a pessoa recorre', /Tenho o e-mail/.test(await t()), (await t()).slice(0, 500));
  await como(18, h); confere('quem decidiu não julga o recurso', await n('#main button:has-text("Julgar")') === 0);
  await como(4, h); await clica('Julgar recurso'); await p.locator(`${J} label`, { hasText:'com plano' }).click(); await p.fill('#pr-texto', 'O aviso existiu.'); await p.fill('#pr-plano', 'Avisar pela agenda, com 24 horas.'); await envia();
  confere('motivo curto demais é recusado no campo, com o porquê', /pelo menos 20 caracteres/.test(await t(J)), await t(J)); await p.fill('#pr-texto', 'O aviso existiu, e a coordenação confirmou.'); await envia();
  confere('quem dirige a equipe julga, e o plano começa', /Plano/.test(await t('#main .n-cab')) && /Avisar pela agenda/.test(await t()), [await t('#main .n-cab'), await toast(), await t(J)]);
}),

progresso:() => parte('progresso', { como:12, hash:'#/pessoas/12' }, async ({ p, ir, como, confere, t, n, clica, ato, sql }) => {
  await clica('Progresso'); await p.waitForTimeout(700); confere('a própria pessoa vê os indicadores, contra a meta', /\d+ de \d+ na meta/.test(await t('#prg-metas')) && /Check-in no horário reservado/.test(await t('#prg-indicadores')) && /GitHub/.test(await t()), (await t()).slice(0, 300));
  confere('melhores 10% da equipe, sem dizer de quem', await p.locator('#prg-indicadores .n-rosto:is(.bom,.perto,.ruim)').count() >= 6); await p.locator('#prg-indicadores .n-meta-linha', { hasText:'Convites respondidos' }).click(); await p.waitForTimeout(400);
  confere('a análise diz a base e entre quantas pessoas', /Melhores 10% da equipe/.test(await t(J)) && /Entre \d+ pessoas/.test(await t(J)) && !/Bruno|Ana|Tomás/.test(await t(J)), await t(J)); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  confere('sem dia escolhido, o resumo do mês', /Resumo do mês/.test(await t('#prg-dia')) && /Espontâneos/.test(await t('#prg-dia')), await t('#prg-dia'));
  /* um dia com check-in reservado, um só com espontâneo e um compromisso no LABBIO sem check-in: achados no próprio calendário */
  const acha = async de => { for (let k = 0; k < 6; k++){ const l = p.locator(`#prg-mes .n-me-dia${de}`); if (await l.count()) return l.first(); await p.locator('#prg-mes [aria-label="Mês anterior"]').click(); await p.waitForTimeout(150); } return null; };
  await (await acha('[data-val*="reservado"]')).click(); await p.waitForTimeout(500); await p.waitForFunction(() => !window.__emVoo); await p.waitForTimeout(150);
  confere('o dia mostra a hora, a forma e que estava reservado', /\d\d:\d\d (Folha com QR|Quiosque|QR da reunião geral)/.test(await t('#prg-dia')) && /Reservado/.test(await t('#prg-dia')), await t('#prg-dia'));
  confere('e o dia fica marcado no calendário', await n('#prg-mes [aria-pressed=true]') === 1); await p.locator('#prg-dia [aria-label="Fechar o dia"]').click(); confere('fechar volta ao resumo', /Resumo do mês/.test(await t('#prg-dia')));
  await (await acha('[data-val*="check-in"]:not([data-val*="reservado"]):not([data-val*="em check-in"]):not([data-val^="Nenhum"])')).click(); await p.waitForTimeout(500); await p.waitForFunction(() => !window.__emVoo); await p.waitForTimeout(150); confere('o espontâneo diz que não havia compromisso', /Espontâneo/.test(await t('#prg-dia')) && /Nenhum compromisso no laboratório/.test(await t('#prg-dia')), await t('#prg-dia'));
  await (await acha('[data-val*="sem check-in"]')).click(); await p.waitForTimeout(500); await p.waitForFunction(() => !window.__emVoo); await p.waitForTimeout(150); confere('compromisso aceito no LABBIO sem check-in aparece em vermelho', await n('#prg-dia .n-estado.erro') >= 1 && /Sem check-in/.test(await t('#prg-dia')), await t('#prg-dia'));
  for (const [nome, base] of [['Último mês', '1m'], ['6 meses', '6m'], ['Este ano', 'ano']]){ await p.locator('#prg-base :is(button,label)', { hasText:nome }).first().click(); await p.waitForTimeout(700); confere(`período: ${nome}`, JSON.stringify(await ato('progresso_ver')).includes(`"${base}"`), await ato('progresso_ver')); }
  for (const [reg, quem] of [[11, 'o gestor'], [4, 'o gestor do gestor'], [21, 'o Depto. de Pessoal']]){ await como(reg, '#/pessoas/12/progresso'); confere(`${quem} vê`, /na meta/.test(await t('#prg-metas')), (await t()).slice(0, 200)); }
  await como(32, '#/pessoas/12/progresso'); confere('um colega não vê a aba', await n('#prg-corpo') === 0 && !/Progresso/.test(await t('#main .n-secoes')), await t('#main .n-secoes'));
}),

regra:() => parte('regra', { como:21, hash:'#/diretorio/grupos/TRN/config' }, async ({ p, como, confere, t, n, clica, envia }) => {
  const previa = async () => { await p.waitForTimeout(500); await p.waitForFunction(() => !window.__emVoo); await p.waitForTimeout(100); };
  confere('o grupo começa sem regra', /Regra Nenhuma/.test(await t()) && await n('#main button:has-text("Criar regra")') === 1, await t());
  await clica('Criar regra'); await p.locator(`${J} label`, { hasText:'Por cargo' }).first().click(); await p.locator(`${J} [data-tipo=cargo] label`, { hasText:/^Trainee$/ }).click(); await previa();
  confere('antes de salvar, diz quem entra', /entra|Ninguém/.test(await t('#rg-previa')), await t('#rg-previa'));
  await p.locator(`${J} label`, { hasText:'Gestores' }).first().click(); await previa(); confere('trocar a regra refaz a prévia', /pessoas entram agora/.test(await t('#rg-previa')) && /Bruno Tavares/.test(await t('#rg-previa')), await t('#rg-previa')); await envia();
  confere('salva, conta quem entrou e deixa mudar', /Mudar regra/.test(await t()) && /Incluídos pela regra [1-9]/.test(await t()) && /Sai do grupo/.test(await t()), await t());
  await como(12, '#/diretorio/grupos/TRN/config'); confere('quem não administra não muda a regra', await n('#main button:has-text("regra")') === 0, await t());
}),

nucleo:() => parte('nucleo', { como:21, hash:'#/' }, async ({ p, ir, como, confere, t, n }) => {
  confere('o menu leva às ferramentas, às reuniões e às ocorrências, e a gestão fica dentro de cada uma', await p.evaluate(() => { const l = [...document.querySelectorAll('#lt-nav a')].map(a => a.getAttribute('href')).filter(h => /acompanhamento/.test(h)); return l.length >= 3 && !l.some(h => /gestao/.test(h)); }));
  confere('a busca acha as telas novas', await p.evaluate(() => ['Ferramentas de acompanhamento', 'PCM', 'PERMA', 'Reuniões gerais', 'Ocorrências', 'Meu progresso'].every(x => acoesDaCasca().some(a => a.titulo === x))));
  await ir('#/caixa'); confere('a justificativa entra em Para decidir', /justificativa de falta/.test(await t()), (await t()).slice(0, 500));
  await ir('#/caixa/fazer'); confere('e a PCM em Para fazer', /PCM, Dezembro de 2026/.test(await t()), (await t()).slice(0, 500));
  await como(18, '#/caixa'); confere('o processo entra em Para decidir de quem decide', /Processo disciplinar de Tomás/.test(await t()), (await t()).slice(0, 500));
  await como(12, '#/caixa/fazer'); confere('a falta entra em Para fazer de quem faltou', /geral/.test(await t()), (await t()).slice(0, 500));
}),

celular:() => parte('celular', { como:21, hash:'#/acompanhamento/gestao/reporte', w:390, h:844 }, async ({ p, ir, como, confere }) => {
  const larga = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  for (const h of ['#/acompanhamento', '#/acompanhamento/gestao/pcm', '#/acompanhamento/gestao/recadastro', '#/acompanhamento/gestao/inventario', '#/acompanhamento/reunioes', '#/acompanhamento/ocorrencias']){ await ir(h); confere(`${h} cabe em 390 px`, await larga()); }
  await como(4); for (const h of ['#/acompanhamento/pcm/resultados', '#/acompanhamento/perma/resultados', '#/pessoas/12/progresso']){ await ir(h); confere(`${h} cabe em 390 px`, await larga()); }
})
};
const pedidas = process.argv.slice(2).filter(x => PARTES[x]), lista = pedidas.length ? pedidas : Object.keys(PARTES), JUNTAS = 4;
await Promise.all(Array.from({ length:JUNTAS }, async () => { while (lista.length) await PARTES[lista.shift()](); }));
await b.close(); if (GRAVAR) writeFileSync(ARQ, JSON.stringify(guardadas));
console.log(`\n${certas} conferências certas, ${falhas} falhas`); process.exit(falhas ? 1 : 0);
