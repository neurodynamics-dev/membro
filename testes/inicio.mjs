/* O Início, o rodapé e os links úteis (v29). Dono: o líder.
   Era a terceira parte de agenda-e-inicio.mjs (3.0.0). Confere, com
   asserção (sai com código 1 se algo falhar): a semana (sete dias, o
   convite sem resposta respondido ali), a barra
   de avisos, o mosaico de pendências que se arruma pelo peso, o placar, os links úteis (sem javascript:), os abertos por
   último, que moram na busca; o rodapé; os atalhos;
   o painel de links na Administração; sem erro de página, sem rolagem
   horizontal no celular.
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
  /* sempre às 8h de hoje: o que o mosaico põe na frente depende da hora do dia */
  const oito = new Date(); oito.setHours(8, 0, 0, 0); await ctx.clock.install({ time:oito });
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

/* ================= Início, rodapé e links ================= */
{
  console.log('\nInício');
  const { ctx, p, erros } = await abrir({ hash:'#/' });
  confere('sem aviso, o quadro de avisos não ocupa espaço', await p.evaluate(() => document.getElementById('sec-board').getClientRects().length === 0));
  const d = await p.evaluate(() => { const el = document.querySelector('#mz-agenda'); const rel = document.createElement('div'); rel.innerHTML = corpoAgenda('g');
    return { n:eventosDeHoje().length, tit:el?.querySelector('h2').innerText, caminho:el?.querySelector('h2 a').getAttribute('href'), dia:rel.innerText || rel.textContent, riscos:rel.querySelectorAll('.n-dia a').length, arcos:el?.querySelectorAll('.n-anel .a.ini, .n-dia a').length }; });
  confere('o dia: a data, o caminho para a agenda e cada compromisso no desenho', d.n === 2 && d.tit?.includes(String(new Date().getDate())) && d.caminho === '#/agenda/dia' && d.arcos === 2, d);
  confere('grande, o dia diz quantos compromissos há e dá um caminho para cada um', /2 compromissos/.test(d.dia) && d.riscos === 2, d);
  confere('a semana: sete dias, com hoje marcado', await p.locator('#card-semana .ini-dia').count() === 7
    && await p.locator('#card-semana .ini-dia.hoje').count() === 1);
  confere('a carga de cada dia', await p.locator('#card-semana .ini-carga').count() === 7);
  confere('a carga inclui madrugada e noite sem duplicar sobreposição', await p.evaluate(() => minutosOcupados([{hi:60,hf:120},{hi:90,hf:150},{hi:1260,hf:1380}])) === 210);
  confere('um dia cheio tem 1440 minutos', await p.evaluate(() => minutosOcupados([{hi:0,hf:1440}])) === 1440);
  confere('o convite sem resposta aparece tracejado na semana', await p.locator('#card-semana .ini-ev.pend:has-text("Revisão da órtese")').count() === 1);
  await p.click('#card-semana .ini-conv:has-text("Revisão da órtese") button:has-text("Sim")'); await p.waitForTimeout(500);
  const r = (await rpcs(p, 'agenda_responder')).pop();
  confere('e responde ali mesmo', r?.p_id === 'e2' && r.p_resposta === 'vou'
    && await p.locator('#card-semana .ini-conv:has-text("Revisão da órtese")').count() === 0, r);
  const dias = () => p.evaluate(() => [...document.querySelectorAll('#card-semana .ini-dn, #card-semana .dn')].map(x => x.textContent).join());
  const s0 = await dias(), t0 = await texto(p, '#card-semana h2');
  await p.click('#card-semana button[aria-label="Próxima semana"]'); await p.waitForTimeout(700);
  confere('a próxima semana: outros dias, e o título deixa de ser "Esta semana"', await dias() !== s0 && t0 === 'Esta semana' && await texto(p, '#card-semana h2') !== t0,
    [t0, await texto(p, '#card-semana h2'), await dias()]);

  confere('o placar no lugar do check-in: o ranking com cinco no máximo e as sequências',
    await p.locator('#card-placar .plc-l').count() === 2 && await p.locator('#card-placar .plc-cols > div:first-child .plc-l li').count() <= 5
    && /3 no LABBIO agora/.test(await texto(p, '#card-placar .plc-agora')));
  /* 3.0.0: as pendências num mosaico que se arruma pelo peso (NRO.mosaico) */
  const mosaico = () => p.evaluate(() => { const l = [...document.querySelectorAll('#sec-pend > [data-mz]')], bl = blocosDoInicio(), peso = id => bl.find(b => b.id === id).peso;
    return { ids:l.map(x => x.dataset.mz), pesos:l.map(x => peso(x.dataset.mz)), luz:l.map(x => x.classList.contains('luz')), nome:document.querySelector('#sec-pend').getAttribute('aria-label'),
      total:state.contagens.caixa, somados:bl.filter(b => ['aprovar', 'liberar', 'responder', 'cuidados'].includes(b.id)).reduce((s, b) => s + b.n, 0), zero:document.querySelector('.n-mz-zero')?.innerText || '' }; });
  const m0 = await mosaico();
  confere('o mosaico tem nome e vai do que pesa mais ao que pesa menos', m0.nome === 'Pendências' && m0.ids.length >= 3 && m0.pesos.every((x, i) => !i || m0.pesos[i - 1] >= x), m0);
  confere('uma área de cor só, no primeiro bloco', m0.luz[0] === true && m0.luz.filter(Boolean).length === 1, m0.luz);
  confere('o menu mostra o mesmo total da Caixa', (await texto(p, '#lt-nav a[href="#/caixa"] .n-n')) === (m0.total ? String(m0.total) : ''), m0.total);
  confere('as suas tarefas abertas, com a vencida dita por extenso', await p.locator('#mz-tarefas').count() === 1 && /ORT-|prazo|vence|venceu/.test(await texto(p, '#mz-tarefas')), await texto(p, '#mz-tarefas'));
  /* chega uma decisão atrasada: ela vai para a frente, sem recarregar e sem perder o foco */
  await p.focus('#mz-tarefas h2 a');
  await p.evaluate(() => { state.caixa = [...(state.caixa || []), { id:'t1', tipo:'pedido', verbo:'Decidir', titulo:'Pedido de teste', detalhe:'Bruno pede', href:'#/pedidos/P-1', atrasado:true, vence_em:'2020-01-01T10:00:00Z', acao:null },
    { id:'t2', tipo:'evento', verbo:'Aprovar', titulo:'Evento de teste', detalhe:'Carla propõe', href:'#/caixa', atrasado:false, acao:null }]; document.dispatchEvent(new CustomEvent('caixa', { detail:state.caixa })); });
  await p.waitForTimeout(700);
  const m1 = await mosaico();
  confere('uma aprovação atrasada passa à frente', m1.ids[0] === 'aprovar' && m1.luz[0] && m1.pesos.every((x, i) => !i || m1.pesos[i - 1] >= x), m1);
  confere('e o foco continua no bloco em que estava', await p.evaluate(() => document.activeElement.closest('[data-mz]')?.dataset.mz) === 'tarefas');
  const tipos = await p.evaluate(() => [...document.querySelectorAll('#mz-aprovar .n-tipos a')].map(a => [a.innerText.trim(), a.getAttribute('href')]));
  confere('quantas aprovações de cada tipo, e o caminho para só aquele tipo', tipos.some(t => /solicitaç/.test(t[0]) && t[1] === '#/caixa?tipo=pedido') && tipos.some(t => /evento/.test(t[0]) && t[1] === '#/caixa?tipo=evento'), tipos);
  await p.evaluate(() => { state.caixa = state.caixa.filter(i => !['t1', 't2'].includes(i.id) && !caixaDecide(i)); document.dispatchEvent(new CustomEvent('caixa', { detail:state.caixa })); }); await p.waitForTimeout(500);
  const m2 = await mosaico();
  confere('resolvidas todas, o bloco sai e a linha de baixo diz que está em dia', !m2.ids.includes('aprovar') && /Em dia:.*aprovações/.test(m2.zero), m2);
  await p.locator('#mz-tarefas .n-mz-op').click(); await p.locator('[role^="menuitem"]:has-text("Fixar em primeiro")').click(); await p.waitForTimeout(500);
  confere('fixar em primeiro vale na hora e fica guardado', (await mosaico()).ids[0] === 'tarefas' && await p.evaluate(() => localStorage.getItem(chaveFixo())) === 'tarefas');
  await p.locator('#mz-tarefas .n-mz-op').click(); await p.locator('[role^="menuitem"]:has-text("ordem automática")').click(); await p.waitForTimeout(300);
  confere('e a ordem automática volta', await p.evaluate(() => localStorage.getItem(chaveFixo())) === null);
  const perto = await p.evaluate(() => { const antes = pesoAgenda(), g = window.minutosAgora, ev = eventosDeHoje()[0], real = Date; const alvo = new Date(); alvo.setHours(0, ev.hi - 10, 0, 0);
    window.Date = class extends real { constructor(...a){ a.length ? super(...a) : super(alvo); } static now(){ return +alvo; } }; const agora = pesoAgenda(), outros = blocosDoInicio().filter(b => b.id !== 'agenda').map(b => b.peso); window.Date = real; return { antes, agora, max:Math.max(...outros) }; });
  confere('a dez minutos do compromisso, a agenda passa à frente de tudo', perto.agora > perto.max, perto);
  /* com avisos, a barra aparece antes das pendências, anda sozinha e para quando se pede */
  await p.evaluate(() => { window.__agenda.portal_avisos.push({ id:'q1', titulo:'Primeiro', corpo:'Um', layout:'padrao', ordem:1, publicado:true }, { id:'q2', titulo:'Segundo', corpo:'Dois', layout:'evento', data_evento:'2030-01-05', ordem:2, publicado:true }); return carregarBoard(); });
  const bar = await p.evaluate(() => { const b = document.getElementById('sec-board'), m = document.getElementById('sec-pend'); return { vis:!b.hidden && b.offsetHeight > 0, antes:b.getBoundingClientRect().bottom <= m.getBoundingClientRect().top + 1, inertes:document.querySelectorAll('#board .slide[inert]').length, timer:!!state.board.timer, pausa:document.getElementById('board-pausa')?.getAttribute('aria-label') }; });
  confere('a barra de avisos fica no alto, um aviso por vez, o outro fora do Tab', bar.vis && bar.antes && bar.inertes === 1 && bar.timer && bar.pausa === 'Parar os avisos', bar);
  await p.click('#board-pausa'); await p.mouse.move(5, 5); await p.waitForTimeout(150);
  confere('parar vale mesmo depois de o mouse sair', await p.evaluate(() => !state.board.timer && document.getElementById('board-pausa').getAttribute('aria-label') === 'Passar os avisos sozinho'));
  await p.click('#sec-board button[aria-label="Próximo aviso"]'); await p.waitForTimeout(100);
  confere('e as setas trocam o aviso', await p.locator('#board .slide.on').getAttribute('data-ix') === '1');
  const links = await p.evaluate(() => [...document.querySelectorAll('#card-links a.ini-lk')].map(a => a.getAttribute('href')));
  confere('os links úteis da Administração, sem o javascript:', links.length > 0 && !links.some(u => /javascript/i.test(u))
    && links.includes('https://neurodynamics.dev') && links.some(u => /^#\/(equipe|pessoas)\/presenca$/.test(u)), links);
  const rotulos = await p.evaluate(() => [...document.querySelectorAll('#card-links a.ini-lk small')].map(x => x.textContent.trim()));
  confere('o nível de acesso vem por extenso, não pela chave do banco', !rotulos.some(x => /^(administracao|gestao|uso|leitura|edicao)$/.test(x)), rotulos);

  /* 3.0.0: "Recentes" saiu do início e mora na busca, antes de se escrever qualquer coisa. */
  const recentes = async () => { await p.keyboard.press('/'); await p.waitForSelector('#paleta[open]');
    const r = await p.evaluate(() => { const g = document.querySelector('#pl-res [aria-label="Recentes"]');
      return g ? [...g.querySelectorAll('[role=option] b')].map(x => x.textContent.trim()) : null; });
    await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.getElementById('paleta').open); return r; };
  confere('abertos por último, na busca: nada no começo', await recentes() === null, await recentes());
  await ir(p, '#/projetos/objetivos', 1200); await ir(p, '#/pessoas/presenca', 1200);
  const rec = await recentes();
  confere('abertos por último: o mais recente primeiro, com o nome da tela', rec?.length === 2 && rec[0] === 'Presença' && rec[1] !== 'Presença', rec);
  confere('Esc fecha a busca e o foco volta para a página', await p.evaluate(() => !document.activeElement.closest('#paleta')));

  /* 3.0.0: o rodapé vivo (próximo compromisso, LABBIO e sequência) saiu: a informação é do início. */
  const ft = await p.evaluate(() => [...document.querySelectorAll('#ft a')].filter(a => a.getClientRects().length).map(a => a.getAttribute('href')));
  confere('o rodapé: a versão, relatar um problema, o tour e a ouvidoria', ft.length === 4 && ft[0] === '#/versoes' && ft[1] === '#/versoes/comentarios' && ft[2] === 'tour'
    && /ouvidoria$/.test(ft[3]), ft);
  await p.click('#lt-conta'); await p.waitForTimeout(250);
  await p.locator('[role^="menuitem"]:has-text("Atalhos do teclado")').click(); await p.waitForTimeout(300);
  confere('os atalhos do teclado, pelo menu da conta', await p.locator('#modal[open] kbd').count() >= 8);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.keyboard.press('?'); await p.waitForTimeout(300);
  confere('e pela tecla que o menu promete (?)', await p.locator('#modal[open] kbd').count() >= 8);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);

  await ir(p, '#/admin/links', 1200);
  confere('Administração › Links úteis', await p.locator('#sec-links tbody tr').count() === 4);
  await p.click('#sec-links button:has-text("Novo link")'); await p.waitForTimeout(200);
  await p.fill('#lk-tit', 'Planilha de horas'); await p.fill('#lk-url', 'ftp://exemplo');
  await p.click('#modal.open button:has-text("Salvar")'); await p.waitForTimeout(300);
  confere('endereço que não é http nem do portal é recusado', /https:\/\/ ou #\//.test(await texto(p, '#lk-erro')));
  await p.fill('#lk-url', 'https://docs.google.com/spreadsheets'); await p.fill('#lk-grp', 'Ferramentas');
  await p.click('#modal.open button:has-text("Salvar")'); await p.waitForTimeout(500);
  const lw = (await escritas(p, 'portal_links')).pop();
  confere('o link novo entra no fim, no grupo', lw?.op === 'insert' && lw.dados.url === 'https://docs.google.com/spreadsheets'
    && lw.dados.grupo === 'Ferramentas' && lw.dados.ordem === 50, lw);
  confere('nenhum erro de página (início)', !erros.length, erros);
  await ctx.close();
}
{
  console.log('\nCelular');
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/' });
  confere('celular: o início sem rolagem horizontal', await semRolagem(p));
  confere('celular: a semana vira lista', await p.evaluate(() => getComputedStyle(document.querySelector('.ini-semana')).gridTemplateColumns.split(' ').length === 1));
  confere('nenhum erro de página (celular)', !erros.length, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
