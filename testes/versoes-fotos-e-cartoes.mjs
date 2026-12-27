/* A 2.17.0: a versão nova, as notas de versão com os bugs e sugestões,
   a foto enviada pelo portal, os OKRs maiores com zoom na roda e os
   cartões de Atividades mais completos. Confere, com asserção (sai com
   código 1 se algo falhar):
     versão  — o rodapé diz a versão no ar e leva às notas; a versão nova
               não abre aviso sozinha, nem para quem já usava (2.17.1);
     notas   — a versão no ar em cima, o número antigo ao lado, a versão
               em foco pelo endereço, as antigas recolhidas, a busca;
     relatos — em aberto por votos, filtros, votar, a página do relato em
               Markdown, comentar, o andamento pela administração,
               relatar com a tela de onde se veio e os parecidos;
     foto    — o aviso no início para quem não tem foto, escolher,
               enquadrar e enviar (o arquivo no bucket, a ficha com o
               endereço), a câmera na ficha só para quem pode;
     OKRs    — o título inteiro no cartão, a mesma altura na linha, a roda
               dá zoom e o Shift com a roda move;
     cartões — moram em cartoes.mjs desde a 3.0.0;
     e o celular, sem rolagem lateral, e nenhum erro de página.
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
  const p = await ctx.newPage();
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

/* ================= VERSÃO E NOTAS ================= */
console.log('\nA versão e as notas de versão');
{
  /* quem já usava o portal (tem recentes e viu uma versão antiga): nada
     abre sozinho; as notas ficam no rodapé, para quem procurar (2.17.1) */
  const { ctx, p, erros } = await abrir({ antes: () => { try {
    localStorage.setItem('nd.versao', '2.16.0');
    localStorage.setItem('nd.recentes.4', JSON.stringify([{ h:'#/agenda', t:'Agenda', s:'', i:'agenda', em:Date.now() }]));
  } catch(e){} } });
  await p.waitForTimeout(600);
  const toasts = await p.evaluate(() => [...document.querySelectorAll('#toast .toast')].map(t => t.textContent.replace(/\s+/g, ' ').trim()));
  confere('a versão nova não abre aviso sozinha, nem para quem já usava', !toasts.some(t => /SOMA|mudou/.test(t)), toasts);
  const ft = await p.evaluate(() => ({ txt: document.getElementById('ft-ver').textContent, href: document.getElementById('ft-ver').getAttribute('href'),
    links: [...document.querySelectorAll('#ft a')].map(a => a.getAttribute('href')) }));
  confere('o rodapé diz a versão no ar e leva às notas', ft.txt === 'SOMA ' + NO_AR && ft.href === '#/versoes', ft);
  confere('a ajuda do rodapé tem as notas e os bugs e sugestões', ft.links.includes('#/versoes') && ft.links.includes('#/versoes/comentarios'), ft.links);

  await p.click('#ft-ver'); await p.waitForTimeout(900);
  const notas = await p.evaluate(() => ({
    h1: document.querySelector('#main h1')?.textContent,
    primeira: document.querySelector('.vs-item .vs-num')?.textContent,
    noAr: document.querySelector('.vs-item.atual .n-estado')?.textContent.trim(),
    antes: [...document.querySelectorAll('.vs-item')].find(x => x.querySelector('.vs-num')?.textContent === '2.16.0')?.querySelector('.vs-antes')?.textContent,
    /* os tipos e o Markdown, na 2.17.0, que tem de tudo */
    tipos: [...new Set([...([...document.querySelectorAll('.vs-item')].find(x => x.querySelector('.vs-num')?.textContent === '2.17.0')
      ?.querySelectorAll('.vs-tipo') || [])].map(x => x.textContent))],
    md: [...document.querySelectorAll('.vs-item')].find(x => x.querySelector('.vs-num')?.textContent === '2.17.0')
      ?.querySelectorAll('.md code, .md strong').length || 0,
    antigasFechadas: !document.querySelector('.vs-antigas')?.open,
    dica: /quando a versão corrige/.test(document.querySelector('#main .n-cab .n-info')?.dataset.dica || '')
  }));
  confere('as notas abrem pela versão no ar, marcada', notas.h1 === 'Notas de versão' && notas.primeira === NO_AR && notas.noAr === 'No ar', notas);
  confere('a 2.16.0 diz o número antigo (32.0)', notas.antes === 'antes 32.0', notas.antes);
  confere('os itens dizem o tipo e se leem em Markdown', notas.tipos.includes('Novo') && notas.tipos.includes('Melhoria') && notas.md > 5, notas);
  confere('as versões antigas ficam recolhidas, e a regra da numeração num ícone', notas.antigasFechadas && notas.dica, notas);
  await ir(p, '#/versoes/2.2.0', 1200);
  const foco = await p.evaluate(() => ({ aberta: document.querySelector('.vs-antigas')?.open,
    foco: document.querySelector('.vs-item.foco .vs-num')?.textContent }));
  confere('#/versoes/2.2.0 abre as antigas e põe a versão em foco', foco.aberta && foco.foco === '2.2.0', foco);
  await p.keyboard.press('Control+k'); await p.keyboard.type('notas de'); await p.waitForTimeout(300);
  const achou = await p.evaluate(() => [...document.querySelectorAll('#pl-res a, #pl-res .pl-item')].map(x => x.textContent.replace(/\s+/g, ' ').trim()).slice(0, 4));
  confere('a busca acha as notas de versão', achou.some(t => /Notas de versão/.test(t)), achou);
  await p.keyboard.press('Escape');
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}

/* ================= BUGS E SUGESTÕES ================= */
console.log('\nBugs e sugestões');
{
  const { ctx, p, erros } = await abrir({ hash:'#/atividades/ORT' });
  await ir(p, '#/versoes/comentarios', 1300);
  const lista = () => p.evaluate(() => [...document.querySelectorAll('#n-tab-relatos tbody tr')].map(x => ({
    cod: x.querySelector('.n-cod')?.textContent, votos: +x.querySelector('.vs-voto b')?.textContent, on: x.querySelector('.vs-voto').getAttribute('aria-pressed') === 'true' })));
  let l = await lista();
  confere('em aberto, os mais votados primeiro (SUG-2 antes de BUG-1)', l.map(x => x.cod).join() === 'SUG-2,BUG-1', l);
  confere('a aba diz quantos estão em aberto', await texto(p, '.n-secoes a[href="#/versoes/comentarios"] .n') === '2', await texto(p, '.n-secoes'));
  await p.selectOption('[data-n-filtro=sit]', ''); await p.waitForTimeout(200);
  confere('"Todas" mostra o feito também', (await lista()).length === 3);
  await p.selectOption('[data-n-filtro=tipo]', 'bug'); await p.waitForTimeout(200);
  confere('o filtro de tipo deixa só os bugs', (await lista()).every(x => x.cod.startsWith('BUG')) && (await lista()).length === 2, await lista());
  await p.selectOption('[data-n-filtro=tipo]', ''); await p.selectOption('[data-n-filtro=sit]', 'abertos'); await p.waitForTimeout(200);
  await p.click('#n-tab-relatos tr:has(.n-cod:text("BUG-1")) .vs-voto'); await p.waitForTimeout(400);
  l = await lista();
  confere('votar soma um e acende o botão', l.find(x => x.cod === 'BUG-1')?.votos === 3 && l.find(x => x.cod === 'BUG-1')?.on, l);
  confere('e o voto vai ao banco', JSON.stringify(await rpcs(p, 'feedback_votar')) === '[{"id":1,"voto":true}]', await rpcs(p, 'feedback_votar'));

  await p.click('#n-tab-relatos a:text("O quadro não abre no celular")'); await p.waitForTimeout(1000);
  const det = await p.evaluate(() => ({
    hash: location.hash, h1: document.querySelector('#main h1')?.textContent,
    lista: document.querySelectorAll('#rl-corpo-card .md ol li').length, negrito: document.querySelector('#rl-corpo-card .md strong')?.textContent,
    coms: document.querySelectorAll('.vs-coms .vs-com').length, tela: document.querySelector('.n-lateral a[href="#/atividades/ORT"]')?.textContent,
    andamento: !!document.getElementById('rd-st'), votantes: document.querySelectorAll('.vs-votos .n-retrato').length
  }));
  confere('o relato abre pelo número, com o texto em Markdown', det.hash === '#/versoes/comentarios/1' && det.lista === 2 && det.negrito === 'Atividades', det);
  confere('mostra a tela de onde veio, o comentário e quem votou', det.tela === '#/atividades/ORT' && det.coms === 1 && det.votantes === 3, det);
  confere('admin vê o andamento', det.andamento);
  await p.fill('#rl-com', 'Reproduzi no **Chrome** também.'); await p.click('#rl-com-btn'); await p.waitForTimeout(700);
  confere('comentar grava e aparece', (await rpcs(p, 'feedback_comentar'))[0]?.corpo === 'Reproduzi no **Chrome** também.'
    && await p.evaluate(() => document.querySelectorAll('.vs-coms .vs-com').length) === 2);
  confere('andamento sem mudança: botão fechado e "Sem alterações"', await p.locator('#rd-btn').isDisabled() && /Sem alterações/.test(await texto(p, '#rd-salvo')));
  await p.selectOption('#rd-st', 'feito'); await p.waitForTimeout(100);
  confere('mexeu no andamento: o botão abre e avisa "Alterações não registradas"', await p.locator('#rd-btn').isEnabled() && /Alterações não registradas/.test(await texto(p, '#rd-salvo')));
  confere('"Feito" pede a versão', await p.isVisible('#rd-versao') && !(await p.isVisible('#rd-dup')));
  await p.fill('#rd-resp', 'Corrigido.'); await p.click('#rd-btn'); await p.waitForTimeout(800);
  const dec = (await rpcs(p, 'feedback_decidir'))[0];
  confere('depois de registrar: "Registrado agora" e o botão fechado de novo', /Registrado agora/.test(await texto(p, '#rd-salvo')) && await p.locator('#rd-btn').isDisabled());
  await p.fill('#rd-resp', 'Corrigido de novo.');
  confere('e voltando a editar, ele abre outra vez', await p.locator('#rd-btn').isEnabled() && /Alterações não registradas/.test(await texto(p, '#rd-salvo')));
  await p.fill('#rd-resp', 'Corrigido.');
  confere('desfazer a edição fecha o botão', await p.locator('#rd-btn').isDisabled());
  confere('registrar o andamento vai ao banco com a versão no ar', dec?.status === 'feito' && dec?.versao_feito === NO_AR && dec?.resposta === 'Corrigido.', dec);
  confere('e a página mostra a resposta', /Corrigido\./.test(await texto(p, '.vs-resposta')) && new RegExp('Feito na ' + NO_AR_RE).test(await texto(p, '.vs-resposta .quem')), await texto(p, '.vs-resposta'));

  /* relatar, vindo de uma tela */
  await ir(p, '#/agenda', 900);
  await ir(p, '#/versoes/comentarios/sugestao', 900);
  const form = await p.evaluate(() => ({ tela: document.getElementById('rl-tela')?.value,
    tipo: document.querySelector('[name=rl-tipo]:checked')?.parentElement.textContent.trim(), h1: document.querySelector('#main h1').textContent, vai: document.getElementById('rl-vai')?.textContent }));
  confere('relatar leva a tela de onde se veio e o tipo do endereço', form.tela === '#/agenda' && form.tipo === 'Sugestão' && form.h1 === 'Sugerir melhoria', form);
  confere('e diz o que vai junto (a versão e o aparelho)', new RegExp('SOMA ' + NO_AR_RE + ', Chrome').test(form.vai), form.vai);
  await p.fill('#rl-tit', 'Filtrar o quadro de atividades pela etiqueta'); await p.waitForTimeout(200);
  confere('um título parecido mostra o relato que já existe', /SUG-2/.test(await texto(p, '#rl-parecidos') || ''), await texto(p, '#rl-parecidos'));
  await p.click('.n-escolha:has([value=bug])'); confere('trocar o tipo troca o título', await texto(p, '#main h1') === 'Relatar bug');
  await p.fill('#rl-tit', 'O zoom dos OKRs pula'); await p.fill('#rl-corpo', 'Com o trackpad.');
  await p.click('#rl-btn'); await p.waitForTimeout(1000);
  const novo = (await rpcs(p, 'feedback_salvar')).at(-1);
  confere('enviar grava tipo, versão, tela e aparelho', novo?.tipo === 'bug' && novo?.versao === NO_AR && novo?.tela === '#/agenda' && /Chrome/.test(novo?.aparelho), novo);
  confere('e abre o relato novo', await hash(p) === '#/versoes/comentarios/4' && await texto(p, '#main h1') === 'O zoom dos OKRs pula', await hash(p));
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}
{
  /* quem não é admin não decide, e só edita o próprio relato aberto */
  const { ctx, p, erros } = await abrir({ stub: stubDe('leitura'), hash:'#/versoes/comentarios/2' });
  await p.waitForTimeout(600);
  const v = await p.evaluate(() => ({ andamento: !!document.getElementById('rd-st'), editar: [...document.querySelectorAll('#main .n-cab-acoes .btn')].map(b => b.textContent.trim()) }));
  confere('leitura: sem o andamento e sem editar o relato dos outros', !v.andamento && !v.editar.some(t => /Editar|Excluir/.test(t)), v);
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}

/* ================= A FOTO ================= */
console.log('\nA foto enviada pelo portal');
{
  const { ctx, p, erros } = await abrir();
  /* 3.0.0: o aviso é um bloco do mosaico do Início, e o botão dele abre o envio em Conta */
  await p.waitForSelector('[data-id="foto"]', { timeout:12000 }).catch(() => {});
  confere('o início avisa quem ainda não tem foto', /Perfil sem foto/.test(await texto(p, '[data-id="foto"]') || ''), await texto(p, '#main'));
  await p.click('[data-id="foto"] .btn'); await p.waitForSelector('#modal.open');
  confere('o aviso abre o envio', await texto(p, '#modal h3') === 'Sua foto' && !(await p.isEnabled('#fto-salvar')));
  const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 420;
    const x = c.getContext('2d'); x.fillStyle = '#00594F'; x.fillRect(0, 0, 640, 420); x.fillStyle = '#CEDC00'; x.beginPath(); x.arc(420, 210, 120, 0, 7); x.fill();
    return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await p.setInputFiles('#fto-arq', { name:'eu.png', mimeType:'image/png', buffer:png }); await p.waitForTimeout(500);
  const ed = await p.evaluate(() => ({ cv: !document.getElementById('fto-cv').hidden, zoom: !document.getElementById('fto-zoom-fld').hidden,
    salvar: !document.getElementById('fto-salvar').disabled, x: fotoEd.x }));
  confere('a imagem entra no enquadramento, com zoom, centrada', ed.cv && ed.zoom && ed.salvar && ed.x < 0, ed);
  const box = await p.locator('#fto-cv').boundingBox();
  await p.mouse.move(box.x + 110, box.y + 110); await p.mouse.down(); await p.mouse.move(box.x + 40, box.y + 110, { steps:4 }); await p.mouse.up();
  const x2 = await p.evaluate(() => fotoEd.x);
  confere('arrastar move o enquadramento', x2 < ed.x, [ed.x, x2]);
  await p.fill('#fto-zoom', '2'); await p.dispatchEvent('#fto-zoom', 'input');
  confere('a barra dá zoom', await p.evaluate(() => fotoEd.k) === 2);
  await p.click('#fto-salvar'); await p.waitForTimeout(900);
  const up = await p.evaluate(() => (window.__uploads || []).filter(u => u.bucket === 'fotos'));
  confere('a foto sobe para o bucket, na pasta do registro, em JPEG', up.length === 1 && /^4\/\d+\.jpg$/.test(up[0].caminho) && up[0].op?.contentType === 'image/jpeg', up);
  const def = (await rpcs(p, 'membro_foto_definir'))[0];
  confere('e a ficha grava o caminho', def?.registro === 4 && def?.caminho === up[0]?.caminho, def);
  await p.waitForTimeout(800);
  const depois = await p.evaluate(() => ({ menu: !!document.querySelector('#lt-avatar img'), camera: !!document.querySelector('.cta-foto img'),
    fechado: !document.getElementById('modal').classList.contains('open') }));
  confere('a foto aparece no menu e na conta, e o modal fecha', depois.menu && depois.camera && depois.fechado, depois);
  await ir(p, '#/', 1500);
  confere('e o aviso do início some', await p.locator('#mz-foto').count() === 0 && await p.locator('.n-mosaico').count() === 1);

  await ir(p, '#/equipe/11', 1200);
  confere('na ficha de outra pessoa, admin tem a câmera', await p.locator('.fic-foto .fic-camera').count() === 1);
  await p.click('.fic-foto .fic-camera'); await p.waitForTimeout(300);
  confere('e ela abre o envio da foto dessa pessoa', /Bruno Tavares/.test(await texto(p, '#modal h3')), await texto(p, '#modal h3'));
  await p.click('#modal .btn.ghost:text("Cancelar")');
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}
{
  const { ctx, p, erros } = await abrir({ stub: stubDe('leitura'), hash:'#/equipe/11' });
  await p.waitForTimeout(700);
  /* na 3.0.0 a ficha de um colega abre para todos, só com o que a equipe já via no organograma */
  confere('leitura: a ficha de um colega abre sem o que é da gestão, e sem a câmera', await hash(p) === '#/pessoas/11' && await p.locator('.fic-camera').count() === 0
    && !/Dados pessoais|Ocorrências|Avaliações/.test(await p.locator('nav[aria-label="Ficha"]').allTextContents().then(l => l.join())), await hash(p));
  await ir(p, '#/pessoas/organograma', 900);
  confere('no organograma, a câmera no próprio cartão', await p.locator('.org-foco .fic-foto .fic-camera').count() === 1);
  await p.evaluate(() => focarOrg(11)); await p.waitForTimeout(300);
  confere('e não no cartão de outra pessoa', await p.locator('.org-foco .fic-foto .fic-camera').count() === 0);
  /* 3.0.0: Sua conta saiu do rodapé e é o menu do retrato, no topo */
  await p.click('#lt-conta'); await p.waitForTimeout(300);
  confere('e a foto está em Sua conta, no menu do retrato', await p.locator('.n-menu [role^=menuitem]').filter({ hasText:/^(Enviar foto|Trocar a foto)$/ }).count() === 1);
  await p.keyboard.press('Escape');
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}

/* ================= OKRs ================= */
console.log('\nOKRs: cartões maiores e a roda que dá zoom');
{
  const { ctx, p, erros } = await abrir({ hash:'#/okrs' });
  await p.waitForTimeout(600);
  const longo = 'Consolidar a equipe de pesquisa com vinte membros ativos, dois laboratórios parceiros e um processo seletivo por semestre';
  const m = await p.evaluate(t => {
    OKR.itens.find(o => o.id === 'k2').titulo = t; okrDesenharTela();
    const nos = [...document.querySelectorAll('#okr-mundo .okr-no')];
    const nm = document.querySelector('.okr-no[data-id="k2"] .nm');
    return { cortado: nm.scrollHeight > nm.clientHeight + 1, largura: nos[0].offsetWidth,
      alturas: nos.map(n => n.offsetHeight), topos: nos.map(n => n.style.top), linhas: getComputedStyle(nm).webkitLineClamp };
  }, longo);
  confere('o título longo aparece inteiro', !m.cortado && m.linhas === 'none', m);
  confere('o cartão ficou mais largo e mais alto', m.largura === 320 && Math.max(...m.alturas) > 172, m);
  confere('os cartões da mesma linha têm a mesma altura', new Set(m.alturas).size === 1 && new Set(m.topos).size === 1, m);
  const pct = () => p.evaluate(() => parseInt(document.getElementById('okr-pct').textContent));
  const tela = await p.locator('#okr-tela').boundingBox();
  const z0 = await pct(), t0 = await p.evaluate(() => document.getElementById('okr-mundo').style.transform);
  await p.mouse.move(tela.x + tela.width / 2, tela.y + tela.height / 2);
  await p.mouse.wheel(0, -200); await p.waitForTimeout(200);
  const z1 = await pct();
  confere('a roda sozinha dá zoom (para mais perto)', z1 > z0, [z0, z1]);
  await p.mouse.wheel(0, 300); await p.waitForTimeout(200);
  confere('e para longe', await pct() < z1, [z1, await pct()]);
  const zAntes = await pct();
  await p.keyboard.down('Shift'); await p.mouse.wheel(0, 200); await p.keyboard.up('Shift'); await p.waitForTimeout(200);
  const t1 = await p.evaluate(() => document.getElementById('okr-mundo').style.transform);
  confere('Shift e a roda movem, sem mudar o zoom', await pct() === zAntes && t1 !== t0, [zAntes, await pct()]);
  const fios = await p.evaluate(() => { OKR.abertos.add('k1'); okrDesenharTela();
    const f = document.querySelector('.okr-fios path')?.getAttribute('d') || '';
    const pai = document.querySelector('.okr-no[data-id="k1"]');
    return { d: f, base: parseFloat(pai.style.top) + pai.offsetHeight }; });
  confere('o fio sai do pé do cartão pai, qualquer que seja a altura', fios.d.startsWith(`M${160},${fios.base} `) || fios.d.includes(`,${fios.base} `), fios);
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}

/* ================= NO CELULAR ================= */
console.log('\nNo celular');
{
  const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:'#/atividades/card/ORT-1' });
  await p.waitForTimeout(900);
  confere('o cartão aberto sem rolagem lateral', await semRolagemLateral(p));
  await ir(p, '#/versoes', 900);
  confere('as notas de versão sem rolagem lateral', await semRolagemLateral(p));
  await ir(p, '#/versoes/comentarios/1', 1100);
  confere('o relato sem rolagem lateral', await semRolagemLateral(p));
  await ir(p, '#/versoes/comentarios/bug', 900);
  confere('o formulário do relato sem rolagem lateral', await semRolagemLateral(p));
  await ir(p, '#/', 900);
  await p.evaluate(() => modalFoto(4)); await p.waitForTimeout(300);
  confere('o envio da foto cabe na tela', await semRolagemLateral(p) && await p.evaluate(() => document.getElementById('modal').getBoundingClientRect().right <= innerWidth));
  confere('sem erro de página', !erros.length, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exitCode = falhas ? 1 : 0;
