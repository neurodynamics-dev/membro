/* O modo restrito (2.22.0): a conta de Desligado e Egresso entra no
   portal. Confere, com asserção (sai com código 1 se algo falhar):
     1. a egressa: a casca abre com "Modo restrito", o menu só com o
        Aproveitamento de AACC e o feed; o início com o quadro de avisos,
        o calendário da equipe (só para ler, sem a Agenda), as publicações
        do site e os links úteis, e o vidro sobre o placar, as tarefas e os
        abertos por último; nenhuma tabela é lida; a busca, o sino e o
        rodapé vivo não aparecem; as outras telas voltam ao início;
     2. o Aproveitamento de AACC: a ficha sem a data de saída e o pedido
        de correção, que sai pela função do modo restrito, uma vez; e o
        feed só com o que está no site;
     3. no celular, sem rolagem horizontal;
     4. a conta Sob demanda (inicio_restrito diz nao_restrita) continua
        com "Acesso encerrado.";
     5. a conta ativa não vê vidro nenhum.
   Rode com o portal servido da raiz: python3 -m http.server 8765
   CAPTURAS=pasta grava as telas do início (escuro, claro e celular). */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const STUB = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('./stub-aacc.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium', env:{ ...process.env, LANG:'C.UTF-8', LC_ALL:'C.UTF-8' } });
const CAPTURAS = process.env.CAPTURAS || '';

let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
const AVISO = { id:'av1', titulo:'Inscrições abertas para o Cybathlon', corpo:'Até sexta.', layout:'padrao', publicado:true, ordem:1 };
const RESTRITA = { restrita:{ status:'Egresso', avisos:[AVISO] } };
async function abrir({ hash = '#/', teste = RESTRITA, casca = true, largura = 1440, altura = 960, tema, antes } = {}){
  const ctx = await nav.newContext({ viewport:{ width:largura, height:altura } });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:STUB }));
  await p.route('**/fonts.googleapis.com/**', r => r.abort());
  await p.route('**/raw.githubusercontent.com/**', r => r.abort());
  await p.addInitScript(([t, tm]) => { window.__teste = t || {};
    try { localStorage.setItem('nd.menu', 'aberto'); if (tm) localStorage.setItem('nd.tema', tm); } catch(e){} }, [teste, tema]);
  if (antes) await p.addInitScript(antes);
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  if (casca) await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(1200);
  return { ctx, p, erros };
}
const ir = async (p, hash, espera = 900) => { await p.evaluate(h => location.hash = h, hash); await p.waitForTimeout(espera); };
const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);
const chamadas = p => p.evaluate(() => window.__chamadas || []);
const visivel = (p, s) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false;
  const c = getComputedStyle(e); return !e.hidden && c.display !== 'none' && c.visibility !== 'hidden' && e.getClientRects().length > 0; }, s);

/* ---------- 1: a egressa no início ---------- */
console.log('O início do modo restrito');
{
  const { ctx, p, erros } = await abrir();
  confere('a casca abre, com o nome e "Modo restrito"', (await p.textContent('#u-nome')).trim() === 'Kátia Dias'
    && (await p.textContent('#u-papel')).trim() === 'Modo restrito');
  confere('o corpo da página marca o modo', await p.evaluate(() => document.body.classList.contains('modo-restrito')));
  const menu = await p.evaluate(() => [...document.querySelectorAll('#lt-nav .n-espaco')].map(a => [a.querySelector('.rot').textContent, a.getAttribute('href')]));
  confere('o menu é só o início, o aproveitamento e as publicações',
    JSON.stringify(menu) === JSON.stringify([['Início', '#/'], ['Aproveitamento de AACC', '#/servicos/aproveitamento'], ['Publicações', '#/servicos/feed']])
    && await p.locator('#lt-nav .n-filhos').count() === 0, menu);
  confere('a tela diz que o modo é restrito, e a área de cor leva ao aproveitamento', await visivel(p, '#pend-restrito')
    && (await p.getAttribute('#pend-restrito', 'href')) === '#/servicos/aproveitamento'
    && /modo restrito/.test(await p.getAttribute('#main .n-cab .n-info', 'data-dica')) && await p.locator('#sec-pend.luz #pend-restrito').count() === 1);
  confere('o quadro de avisos aparece', /Inscrições abertas para o Cybathlon/.test(await p.textContent('#sec-board')));
  const vidros = await p.evaluate(() => [...document.querySelectorAll('.ini-vidro')].map(c => [c.id,
    c.querySelector('header h2')?.textContent.trim(), c.querySelector('.vidro')?.textContent.trim()]));
  /* 3.0.0: "Abertos por último" saiu do início de todo mundo e mora na busca, que esta conta não tem */
  confere('o vidro está sobre o placar e as tarefas', JSON.stringify(vidros) === JSON.stringify([
    ['card-placar', 'No LABBIO', 'Exclusivo da equipe'], ['card-tarefas', 'Minhas atividades', 'Exclusivo da equipe']]), vidros);
  const vidro = await p.evaluate(() => { const v = document.querySelector('#card-placar .vidro'), r = v.getBoundingClientRect(),
    c = v.closest('.n-widget').getBoundingClientRect(), b = getComputedStyle(v);
    return { cobre: r.left <= c.left + 1 && r.right >= c.right - 1 && r.bottom >= c.bottom - 1, fosco: /blur/.test(b.backdropFilter || b.webkitBackdropFilter || ''),
      titulo: document.querySelector('#card-placar header').getBoundingClientRect().top >= c.top && +getComputedStyle(document.querySelector('#card-placar header')).zIndex > 0 }; });
  confere('o vidro cobre o card, fosco, e o título fica legível', vidro.cobre && vidro.fosco && vidro.titulo, vidro);
  confere('embaixo do vidro, só a forma do widget (nada do banco)', await p.evaluate(() =>
    [...document.querySelectorAll('.ini-vidro')].every(c => c.querySelector('.vidro-forma[aria-hidden="true"]') && !c.querySelector('a, .avx, li'))));
  const feed = await p.evaluate(() => [...document.querySelectorAll('#card-feed .feed-ini-i .tt')].map(x => x.textContent.trim()));
  confere('as publicações do site, e só elas', feed.length >= 1 && feed.includes('Órtese passa no teste de bancada') && !feed.includes('Seminário na sexta'), feed);
  const links = await p.evaluate(() => [...document.querySelectorAll('#card-links .ini-lk b')].map(x => x.textContent.trim()));
  confere('os links úteis, sem o endereço perigoso nem o atalho do portal que essa conta não abre',
    JSON.stringify(links) === JSON.stringify(['Drive da equipe', 'Site institucional']), links);
  confere('sem o lápis de editar os links', await p.locator('#card-links .ini-cfg').count() === 0);
  const sem = await p.evaluate(() => ({ titulos: inicio.itens.map(i => i.titulo), camadas: [...new Set(inicio.itens.map(i => i.camada))],
    links: document.querySelectorAll('#card-semana a').length, dias: document.querySelectorAll('#card-semana .ini-dh').length }));
  confere('o calendário da equipe: os eventos abertos e os marcos', sem.titulos.includes('Reunião geral') && sem.titulos.includes('Prazo UFMG: trancamento parcial')
    && !sem.titulos.includes('Revisão da órtese') && sem.camadas.every(c => ['eventos', 'marcos'].includes(c)), sem);
  confere('só para ler: nenhum link para a Agenda', sem.links === 0 && sem.dias === 7, sem);
  confere('o calendário ainda anda de semana', await p.locator('#card-semana button[aria-label="Próxima semana"]').count() === 1);
  confere('nenhuma tabela lida', JSON.stringify(await p.evaluate(() => window.__tabelas || [])) === '[]', await p.evaluate(() => window.__tabelas));
  const ch = await chamadas(p);
  confere('nem o que é de quem está na equipe', !['recadastro_estado', 'treinamentos_meus', 'labbio_placar', 'aacc_pendentes', 'feed_editor',
    'eventos_ext_pendentes', 'cofre_pendencias'].some(n => ch.includes(n)), ch);
  confere('a busca não aparece', !(await visivel(p, '#busca-abre')));
  await p.keyboard.press('/'); await p.waitForTimeout(200);
  confere('nem abre pelo teclado', await p.evaluate(() => !document.getElementById('paleta').open));
  confere('o sino não aparece', !(await visivel(p, '#topo-avisos')));
  confere('o rodapé só com a versão, e o tema continua à mão',
    await p.evaluate(() => [...document.querySelectorAll('#ft .so-equipe')].every(e => getComputedStyle(e).display === 'none'))
    && await p.locator('#ft .so-equipe').count() === 3 && await visivel(p, '#topo-tema'));
  confere('e a versão sem link para as notas', await p.evaluate(() => !document.getElementById('ft-ver').hasAttribute('href')));
  confere('a foto não se troca pelo menu', await p.evaluate(() => !document.getElementById('lt-avatar').classList.contains('lt-foto')));

  await ir(p, '#/equipe');
  confere('Equipe volta ao início', await p.evaluate(() => location.hash) === '#/' && await p.locator('#pend-restrito').count() === 1);
  await ir(p, '#/agenda/semana');
  confere('a Agenda também', await p.evaluate(() => location.hash) === '#/');
  await ir(p, '#/admin');
  confere('e a Administração', await p.evaluate(() => location.hash) === '#/');
  await ir(p, '#/servicos/declaracao');
  confere('e os outros serviços', await p.evaluate(() => location.hash) === '#/');
  await ir(p, '#/servicos');
  confere('Serviços leva ao aproveitamento', await p.evaluate(() => location.hash) === '#/servicos/aproveitamento');
  confere('o rodapé aparece depois da tela, e não leva a lugar nenhum', await p.evaluate(() => { const f = $('#ft'); return getComputedStyle(f).visibility === 'visible' && ![...f.querySelectorAll('a[href]')].some(a => a.offsetParent); }));
  if (CAPTURAS){ await ir(p, '#/', 1400); await p.evaluate(() => document.documentElement.dataset.tema === 'escuro' || alternarTema()); await p.waitForTimeout(300); await p.screenshot({ path: join(CAPTURAS, 'restrito-escuro.png'), fullPage:true }); }
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 2: o aproveitamento e o feed ---------- */
console.log('\nO aproveitamento e o feed');
{
  const { ctx, p, erros } = await abrir({ hash:'#/servicos/aproveitamento' });
  await p.waitForSelector('#aac-p1');
  confere('a página do aproveitamento abre', /Aproveitamento de AACC/.test(await p.textContent('#main h1')));
  confere('os cinco passos, parados na ficha', await p.locator('.aac-onde .n-caminho>li').count() === 5
    && /^Ficha/.test(await p.textContent('.aac-onde li[aria-current="step"]')));
  confere('sem "Para aprovar" nem configurações', await p.locator('#main .n-secoes').count() === 0
    && await p.locator('#main a[href*="/aprovar"], #main a[href*="/todos"], #main a[href*="/config"]').count() === 0);
  confere('o voltar leva ao Início, e nada aponta para Pedidos', await p.getAttribute('#main .n-voltar', 'href') === '#/'
    && await p.locator('#main a[href^="#/pedidos"]').count() === 0);
  confere('a ficha mostra a egressa sem a data de saída', /A data de saída da equipe não está na ficha/.test(await p.textContent('#main')));
  await p.click('button:has-text("Solicitar correção")');
  await p.waitForSelector('#aac-cor');
  confere('a solicitação de correção abre aqui mesmo, sem sair da página', await p.evaluate(() => location.hash) === '#/servicos/aproveitamento'
    && /saída em branco/.test(await p.inputValue('#aac-cor')));
  await p.fill('#aac-cor', 'A minha saída foi em 20/12/2025.');
  await p.click('dialog[open] #aac-cor-bt'); await p.waitForTimeout(400);
  const cor = await rpcs(p, 'aacc_pedir_correcao');
  confere('e sai pela função do modo restrito', cor.length === 1 && cor[0].p_texto === 'A minha saída foi em 20/12/2025.', cor);
  confere('com o protocolo no aviso', /SOL26-0042/.test(await p.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' '))));
  await p.click('button:has-text("Solicitar correção")'); await p.waitForSelector('#aac-cor');
  await p.click('dialog[open] #aac-cor-bt'); await p.waitForTimeout(400);
  confere('uma de cada vez, dito no campo', /Já há uma solicitação de correção aberta: SOL26-0042/.test(await p.textContent('#aac-cor-er')));
  await p.click('dialog[open] button:has-text("Cancelar")'); await p.waitForTimeout(300);
  confere('e a janela fecha', await p.locator('dialog[open]').count() === 0);
  confere('a solicitação "outro" não foi chamada', (await rpcs(p, 'portal_abrir_solicitacao')).length === 0
    && !(await chamadas(p)).some(n => ['portal_abrir_solicitacao', 'pedido_abrir'].includes(n)), await chamadas(p));
  await ir(p, '#/servicos/aproveitamento/config');
  confere('o endereço das configurações volta ao pedido', await p.evaluate(() => location.hash) === '#/servicos/aproveitamento' && await p.locator('#aac-cfg-btn').count() === 0);
  confere('nenhuma tabela lida no aproveitamento, só as funções dele', JSON.stringify(await p.evaluate(() => window.__tabelas || [])) === '[]', await p.evaluate(() => window.__tabelas));

  await ir(p, '#/servicos/feed', 1400);
  const feed = await p.evaluate(() => [...document.querySelectorAll('#feed-lista article h2')].map(x => x.textContent.trim()));
  confere('o feed abre só com o que está no site', feed.length >= 1 && feed.every(t => t !== 'Seminário na sexta'), feed);
  confere('sem a mesa editorial nem o botão de ocultar', await p.locator('a:has-text("Mesa editorial")').count() === 0
    && await p.locator('#feed-lista button[aria-label="Ocultar publicação"], #feed-lista button[aria-label="Retirar publicação"]').count() === 0);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 3: no celular e no tema claro ---------- */
console.log('\nNo celular e no tema claro');
{
  const { ctx, p, erros } = await abrir({ largura:390, altura:844 });
  const larg = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  confere('o início sem rolagem horizontal', larg[0] <= larg[1], larg);
  confere('os dois vidros aparecem', await p.locator('.ini-vidro .vidro').count() === 2);
  confere('a busca do topo do celular não aparece', !(await visivel(p, '#busca-abre-m')));
  if (CAPTURAS) await p.screenshot({ path: join(CAPTURAS, 'restrito-celular.png'), fullPage:true });
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}
{
  const { ctx, p, erros } = await abrir({ tema:'claro' });
  const fundo = await p.evaluate(() => getComputedStyle(document.querySelector('#card-placar .vidro')).backgroundColor);
  const canais = (fundo.match(/[\d.]+/g) || []).slice(0, 3).map(Number), teto = /^color\(/.test(fundo) ? 1 : 255;
  confere('no tema claro, o vidro é claro', canais.length === 3 && canais.every(c => c / teto > .95), fundo);
  if (CAPTURAS) await p.screenshot({ path: join(CAPTURAS, 'restrito-claro.png'), fullPage:true });
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 4: Sob demanda ---------- */
console.log('\nSob demanda');
{
  /* desde a 3.0.0 quem diz é a entrada única: o portal deixa anotado como estava ao sair da tela */
  const { ctx, p, erros } = await abrir({ teste:{ bloqueada:true }, casca:false, antes:() => addEventListener('pagehide', () => {
    if (document.getElementById('hd')) sessionStorage.setItem('__portal', JSON.stringify({ fechado:document.getElementById('hd').hidden,
      restrito:(window.__rpcs || []).filter(x => x.nome === 'inicio_restrito').length })); }) });
  await p.waitForURL(/auth\/entrar/); await p.waitForSelector('#passo form');
  const portal = await p.evaluate(() => JSON.parse(sessionStorage.getItem('__portal')));
  confere('o portal não abre', portal?.fechado === true, portal);
  confere('a entrada diz "Acesso encerrado"', /Acesso encerrado: a conta é de uma pessoa sem vínculo ativo/.test(await p.textContent('#passo')), await p.textContent('#passo'));
  confere('depois de perguntar pelo modo restrito', portal?.restrito === 1, portal);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 5: a conta ativa ---------- */
console.log('\nA conta ativa');
{
  const { ctx, p, erros } = await abrir({ teste:{} });
  confere('não pergunta pelo modo restrito', (await rpcs(p, 'inicio_restrito')).length === 0);
  confere('nem vê vidro', await p.locator('.ini-vidro').count() === 0 && await p.locator('#pend-restrito').count() === 0);
  confere('e o início é o de sempre', await p.evaluate(() => !document.body.classList.contains('modo-restrito'))
    && await p.locator('#card-placar header a[href$="/presenca"]').count() === 1 && await p.locator('#sec-pend [data-mz]').count() > 0);
  confere('com a Agenda no calendário', await p.locator('#card-semana a[href^="#/agenda"]').count() > 0);
  confere('o rodapé inteiro e a versão com link', await p.evaluate(() => [...document.querySelectorAll('#ft .so-equipe')].filter(e => e.getClientRects().length).length === 3)
    && await p.evaluate(() => document.getElementById('ft-ver').getAttribute('href') === '#/versoes'));
  confere('e os links do portal nos links úteis', (await p.evaluate(() => [...document.querySelectorAll('#card-links .ini-lk b')].map(x => x.textContent.trim()))).includes('Presença'));
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
