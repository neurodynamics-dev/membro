/* Controle de arquivos (v20), na tela. Dono: recursos.
   Era a primeira parte de arquivos-e-projetos.mjs (3.0.0).
   Confere, com asserção (sai com código 1 se algo falhar):
     Arquivos — a visão geral conta e mostra o que aguarda você; o rol de
       um emissor é lista de cabeças, com os PNs a um clique, filtro e
       ordenação; a tela de um arquivo tem a barra de status, o template
       de origem, as relações, o registro de alterações em ordem, e à
       direita baixar (com o nome do NRO-PUB-002), aprovar e devolver;
       enviar uma revisão sobe o arquivo e exige o que mudou e a
       conferência dos relacionados — e, se o banco recusa, apaga o que
       subiu; template tem fundo de planta e diz onde é usado; registro
       não oferece revisão; configurações mudam o grupo revisor e o padrão;
       a exportação sai no formato da planilha NRO-PUB-001;
     A estrutura (v22) — a coluna ao lado do título na NRO-PUB-001: o rol
       conta e filtra por estrutura, cada linha e cada tela dizem o que o
       arquivo é (template ou arquivo real; com PN ou único; se altera),
       "Adicionar" pergunta o que é antes de criar, a série escolhe a
       estrutura, e a exportação tem a coluna;
   E: quem não é gestor não vê configurações nem aprova; celular sem
       rolagem horizontal; nenhum erro de página.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const stubAcessos = readFileSync(new URL('./stub-acessos.js', import.meta.url), 'utf8');
const stubDe = papel => stubAdmin.replace("papel:'admin'", `papel:'${papel}'`);
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });

let falhas = 0;
function confere(nome, ok, detalhe){
  console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`);
  if (!ok) falhas++;
}
/* uma planilha de mentira: o teste confere o formato, não a biblioteca */
const XLSX_FALSO = () => { window.XLSX = {
  utils: { book_new: () => ({ abas:[] }), aoa_to_sheet: a => ({ a }),
           book_append_sheet: (wb, ws, n) => wb.abas.push({ n, a: ws.a, merges: ws['!merges'] }) },
  writeFile: (wb, nome) => { window.__planilha = { nome, abas: wb.abas }; } }; };
async function abrir({ vp = { width:1440, height:960 }, hash = '#/', stub = stubAdmin } = {}){
  const ctx = await nav.newContext({ viewport: vp });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route('**/fonts.googleapis.com/**', r => r.abort());
  await p.route('**/raw.githubusercontent.com/**', r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} });
  /* 2.23.0: as pastas são o padrão de Arquivos; este teste confere a lista (trabalhos.mjs confere as pastas) */
  await p.addInitScript(() => { try { localStorage.setItem('nd.arq.visao', 'lista'); } catch(e){} });
  await p.addInitScript(XLSX_FALSO);
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(1000);
  return { ctx, p, erros };
}
const ir = async (p, h, espera = 900) => { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(espera); };
const linhas = p => p.evaluate(() => [...document.querySelectorAll('[data-n-tab^="arq-"] tbody tr[data-l]')].map(tr => ({
  cod: tr.querySelector('.cod')?.textContent.trim(), rev: tr.querySelector('.arq-rev')?.textContent.replace(/\s+/g, ' ').trim(),
  pn: tr.classList.contains('filha'), previsto: tr.classList.contains('apagada'),
  status: tr.querySelector('.n-estado')?.textContent.trim() })));
const toasts = p => p.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '));
const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);
const semRolagem = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const atual = p => p.evaluate(() => [...document.querySelectorAll('#lt-nav [aria-current="page"]')]
  .map(a => (a.querySelector('.rot') || a).firstChild.textContent.trim()));
/* as seções dentro da tela: desde a 3.0.0 o menu só mostra o espaço e os lugares dele */
const secoes = (p, nome) => p.evaluate(n => [...document.querySelectorAll(`#main nav[aria-label="${n}"] a, #main nav[aria-label="${n}"] button`)]
  .map(a => a.firstChild.textContent.trim()), nome);

/* ================= ARQUIVOS ================= */
console.log('\nArquivos — o rol primeiro, a visão geral depois');
{
  const { ctx, p, erros } = await abrir({ hash:'#/arquivos' });
  await p.waitForSelector('#n-tab-arq-rol');
  confere('a primeira tela é o rol inteiro: todas as séries, de todos os emissores, em ordem de código',
    (await p.textContent('main h1')) === 'Todos os arquivos'
    && (await linhas(p)).map(l => l.cod).join() === 'NRO-PES-004,NRO-PES-005,NRO-PES-007,NRO-PES-014,NRO-PRO-001,NRO-PRO-003,NRO-PRO-004,NRO-PUB-002,NRO-PUB-003',
    (await linhas(p)).map(l => l.cod));
  const nav = await p.evaluate(() => [...document.querySelectorAll('#main nav[aria-label="Arquivos"] a')].map(a => ({
    t: a.textContent.replace(/\s+/g, ' ').trim(), on: a.getAttribute('aria-current') === 'page' })));
  confere('revisar, templates, visão geral e configurações ficam como secundários, numa linha abaixo do título',
    nav.map(x => x.t).join('|') === 'Todos os arquivos|Para revisar1|Templates|Visão geral|Configurações'
    && nav[0].on, nav);
  confere('e o menu acende Recursos, Arquivos', JSON.stringify(await atual(p)) === '["Arquivos"]', await atual(p));
  await p.click('#arq-fb .fb-btn:has-text("Emissor")'); await p.click('#arq-fb [role=option][data-v="PES"]'); await p.waitForTimeout(900);
  confere('filtrar por emissor é o mesmo rol, com o endereço do emissor',
    await p.evaluate(() => location.hash) === '#/arquivos/PES'
    && (await linhas(p)).map(l => l.cod).join() === 'NRO-PES-004,NRO-PES-005,NRO-PES-007,NRO-PES-014'
    && (await atual(p)).includes('Arquivos'), await atual(p));
  confere('o emissor vira tag removível na barra de filtros', (await p.textContent('#arq-fb .fb-ativos')).includes('Emissor:NRO-PES Pessoal'));
  await p.click('#arq-fb .fb-tag button'); await p.waitForTimeout(900);
  confere('e "Todos" volta para o rol inteiro', await p.evaluate(() => location.hash) === '#/arquivos'
    && (await linhas(p)).length === 9);

  await ir(p, '#/arquivos/visao');
  await p.waitForSelector('.n-metricas');
  confere('a visão geral mora em #/arquivos/visao, com a navegação marcada nela',
    (await p.textContent('main h1')) === 'Visão geral' && (await p.textContent('#main nav[aria-label="Arquivos"] [aria-current="page"]')).trim() === 'Visão geral');
  const met = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.n-metrica:not(.arq-leg)')]
    .map(m => [m.querySelector('span').textContent.trim(), m.querySelector('b').textContent.trim()])));
  confere('métricas: 10 ativos, 1 em revisão, 2 em rascunho, 1 para você', met['Ativos'] === '10' && met['Em revisão'] === '1'
    && met['Rascunhos'] === '2' && met['Para você revisar'] === '1', met);
  confere('"Para você revisar" traz o procedimento, com quem enviou',
    (await p.textContent('.n-secao:has(h2:text-is("Para você revisar"))')).includes('NRO-PES-007')
    && (await p.textContent('.n-secao:has(h2:text-is("Para você revisar"))')).includes('Bruno Tavares'));
  confere('os três emissores aparecem, com o que está em revisão', await p.locator('.arq-emi').count() === 3
    && (await p.textContent('.arq-emi:has-text("NRO-PES")')).includes('1 em revisão'));
  const sec = await secoes(p, 'Arquivos');
  confere('na tela: o rol, e depois revisar, templates, visão geral, configurações',
    sec.join('|') === 'Todos os arquivos|Para revisar|Templates|Visão geral|Configurações', sec);

  await ir(p, '#/arquivos/PES');
  let ls = await linhas(p);
  confere('o rol do Pessoal lista as cabeças, em ordem de código',
    ls.map(l => l.cod).join() === 'NRO-PES-004,NRO-PES-005,NRO-PES-007,NRO-PES-014', ls.map(l => l.cod));
  const pes7 = ls.find(l => l.cod === 'NRO-PES-007');
  confere('o procedimento mostra a Rev. B em vigor e a C em revisão, e segue ativo',
    pes7.rev === 'Rev. BC em revisão' && pes7.status === 'Ativo', pes7);
  confere('e o menu continua em Arquivos', JSON.stringify(await atual(p)) === '["Arquivos"]', await atual(p));
  await p.click('th:has-text("Status")'); await p.waitForTimeout(150);
  confere('ordenar por status põe o rascunho primeiro', (await linhas(p))[0].cod === 'NRO-PES-004'
    && await p.getAttribute('th:has-text("Status")', 'aria-sort') === 'ascending');
  await p.click('#arq-fb .fb-btn:has-text("Revisão")'); await p.click('#arq-fb [role=option][data-v="sim"]'); await p.waitForTimeout(150);
  ls = await linhas(p);
  confere('"só com versão em revisão" deixa só o procedimento', ls.length === 1 && ls[0].cod === 'NRO-PES-007', ls);
  confere('com o total de resultados', (await p.textContent('#arq-fb .fb-total')).trim() === '1 resultado');
  await p.click('#arq-fb .fb-limpa'); await p.waitForTimeout(150);
  await p.click('#arq-fb .fb-btn:has-text("Status")');
  await p.click('#arq-fb [role=option][data-v="rascunho"]'); await p.click('#arq-fb [role=option][data-v="ativo"]');
  ls = await linhas(p);
  confere('dois status no mesmo grupo somam (OU), com a contagem no botão', ls.length > 4 && ls.every(l => /^(Rascunho|Ativo)$/.test(l.status)) && ls.some(l => l.status === 'Rascunho')
    && await p.evaluate(() => location.hash) === '#/arquivos'
    && (await p.textContent('#arq-fb .fb-btn.ativo .n')) === '2' && await p.locator('#arq-fb .fb-tag').count() === 2, ls.map(l => l.cod + ' ' + l.status));
  await p.keyboard.press('Escape');
  confere('Esc fecha a lista', await p.locator('#arq-fb .fb-pop:not([hidden])').count() === 0);
  await p.click('#arq-fb .fb-limpa'); await p.waitForTimeout(150);
  await p.fill('#arq-q', 'offboard'); await p.waitForTimeout(350);
  ls = await linhas(p);
  confere('a busca acha pelo título', ls.length === 1 && ls[0].cod === 'NRO-PES-014', ls);
  await p.fill('#arq-q', ''); await p.waitForTimeout(350);

  await ir(p, '#/arquivos/PUB');
  ls = await linhas(p);
  confere('no rol, a série com PN aparece fechada: só a cabeça', !ls.some(l => l.cod === 'NRO-PUB-003-1'), ls.map(l => l.cod));
  await p.click('#arq-rol tr[data-l="NRO-PUB-003"] [data-n-galho]'); await p.waitForTimeout(200);
  ls = await linhas(p);
  const ata = ls.find(l => l.cod === 'NRO-PUB-003-1');
  confere('um clique abre os PNs, debaixo do template, com a revisão do template', ata?.pn && /Rev\. A, tpl/.test(ata.rev), ata);
  await p.click('#arq-rol tr[data-l="NRO-PUB-003-1"]'); await p.waitForTimeout(900);
  confere('clicar na linha abre o arquivo', await p.evaluate(() => location.hash) === '#/arquivos/NRO-PUB-003-1');
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}

console.log('\nA tela de um arquivo');
{
  const { ctx, p, erros } = await abrir({ hash:'#/arquivos/NRO-PES-007' });
  await p.waitForSelector('.arq-etapas');
  const etapas = await p.evaluate(() => [...document.querySelectorAll('.arq-etapas .n-caminho > li')].map(e => ({
    t: e.querySelector('b').textContent.trim(), agora: e.getAttribute('aria-current') === 'step', feita: e.classList.contains('feito'),
    sub: e.querySelector('.n-etapa-d')?.textContent.trim() })));
  confere('a barra está em "Em revisão", com a Rev. C com o PMO', etapas[1].agora && etapas[1].sub === 'Rev. C com PMO', etapas);
  confere('e "Ativo" aceso ao mesmo tempo: a Rev. B segue em vigor', etapas[2].feita && etapas[2].sub === 'Rev. B segue em vigor', etapas[2]);
  confere('diz de qual template nasceu, e em qual revisão', /Feito sobre o template NRO-PUB-002, Rev\. A/.test(await p.textContent('.arq-nasce')));
  const rel = await p.evaluate(() => ({ foco: document.querySelector('.arq-no.foco .cd').textContent,
    outros: [...document.querySelectorAll('.arq-rel .arq-no a .cd')].map(x => x.textContent) }));
  confere('as relações mostram o procedimento no meio e o checklist como filho',
    rel.foco.startsWith('NRO-PES-007') && rel.outros.length === 1 && rel.outros[0].startsWith('NRO-PES-014'), rel);
  const log = await p.evaluate(() => [...document.querySelectorAll('.arq-ev .tx')].map(x => x.textContent.trim()));
  confere('o registro de alterações começa na criação e termina no que está pendente',
    log[0] === 'NRO-PES-007 criado por Ana Figueiredo' && log.at(-1) === 'Rev. C aguarda a revisão de PMO', log);
  confere('e traz o template usado, quem enviou e quem aprovou cada revisão',
    log.includes('Template NRO-PUB-002 Rev. A, redigido por BRUNO.TAVARES') && log.includes('Rev. C enviada por Bruno Tavares')
    && log.includes('Rev. B aprovada por Carla Mendonça'), log);
  confere('a conferência de cada envio fica à vista', (await p.textContent('.arq-log')).includes('NRO-PES-014, sem mudança'));
  confere('o menu acende Arquivos na tela de um arquivo', JSON.stringify(await atual(p)) === '["Arquivos"]', await atual(p));

  await p.evaluate(() => { window.__baixados = []; });
  await p.click('.n-cab button:has-text("Baixar a Rev. B")'); await p.waitForTimeout(300);
  const b = await p.evaluate(() => window.__baixados);
  confere('baixar pede um link assinado da Rev. B, com o nome do padrão NRO-PUB-002',
    b.length === 1 && b[0].caminho === 'a-pes7/u4/desligamento-b.docx'
    && b[0].op.download === 'NRO-PES-007 PROCEDIMENTO DE DESLIGAMENTO REV. B.docx', b);

  await p.click('.arq-pendente button:has-text("Devolver com parecer")'); await p.waitForSelector('#ad-par');
  await p.click('#ad-btn'); await p.waitForTimeout(200);
  confere('devolver sem parecer não chama o banco', (await rpcs(p, 'doc_revisao_decidir')).length === 0
    && /parecer/.test(await toasts(p)));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.click('.arq-pendente button:has-text("Aprovar")'); await p.waitForSelector('#ad-par');
  await p.fill('#ad-par', 'Conferido com a política.'); await p.click('#ad-btn'); await p.waitForTimeout(1200);
  const dec = await rpcs(p, 'doc_revisao_decidir');
  confere('aprovar manda a revisão pendente, com o parecer', dec.length === 1 && dec[0].revisao_id === 'r-pes7-c'
    && dec[0].decisao === 'aprovar' && dec[0].parecer === 'Conferido com a política.', dec);
  confere('e a tela volta com a Rev. C em vigor, sem pendência',
    await p.locator('.arq-pendente').count() === 0 && /Rev\. C em vigor/.test(await p.textContent('.arq-etapas')));
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}

console.log('\nEnviar uma revisão');
{
  const { ctx, p, erros } = await abrir({ hash:'#/arquivos/NRO-PES-014' });
  await p.waitForSelector('.arq-lado');
  await p.click('button:has-text("Submeter nova revisão")'); await p.waitForSelector('#ae-btn');
  confere('o modal diz que a Rev. B fica pendente até o PMO aprovar',
    /A Rev\. B fica pendente até a aprovação de PMO/.test((await p.textContent('#modal')).replace(/\s+/g, ' ')));
  confere('e lista o pai para conferir', (await p.textContent('#ae-conf')).includes('NRO-PES-007'));
  await p.click('#ae-btn'); await p.waitForTimeout(150);
  confere('sem arquivo, não envia', /Escolha o arquivo/.test(await toasts(p)));
  await p.setInputFiles('#ae-arq', { name:'checklist-B.xlsx', mimeType:'application/vnd.ms-excel', buffer: Buffer.from('planilha') });
  await p.click('#ae-btn'); await p.waitForTimeout(150);
  confere('revisão sem dizer o que mudou, não envia', /Informe as mudanças/.test(await toasts(p)));
  await p.fill('#ae-mud', 'Inclui a devolução do crachá.');
  await p.click('#ae-btn'); await p.waitForTimeout(150);
  confere('sem a conferência do pai, não envia — e o pai fica marcado',
    /Falta conferir NRO-PES-007/.test(await toasts(p)) && await p.locator('.arq-conf-l.falta').count() === 1);
  confere('nada subiu até aqui', (await p.evaluate(() => (window.__uploads || []).length)) === 0);
  await p.click('.arq-conf-l button:has-text("Sem mudança")');
  await p.click('#ae-btn'); await p.waitForTimeout(1200);
  const up = await p.evaluate(() => window.__uploads || []);
  confere('o arquivo sobe para a pasta do arquivo no bucket "arquivos"',
    up.length === 1 && up[0].bucket === 'arquivos' && /^a-pes14\/[0-9a-f-]{36}\/checklist-B\.xlsx$/.test(up[0].caminho), up);
  const env = await rpcs(p, 'doc_revisao_enviar');
  confere('e vira revisão com o que mudou e a conferência',
    env.length === 1 && env[0].arquivo_id === 'a-pes14' && env[0].caminho === up[0].caminho
    && env[0].mudancas === 'Inclui a devolução do crachá.'
    && JSON.stringify(env[0].relacionados) === JSON.stringify([{ arquivo_id:'a-pes7', decisao:'sem_mudanca' }]), env);
  confere('depois de enviar, a tela mostra a Rev. B aguardando', /Rev\. B aguarda revisão/.test(await p.textContent('.arq-pendente')));

  /* o banco recusa: o que subiu é apagado */
  await ir(p, '#/arquivos/NRO-PES-004');
  await p.evaluate(() => { window.__teste = { envio:'ja_pendente' }; window.__uploads = []; window.__removidos = []; });
  await p.click('button:has-text("Enviar a primeira versão")'); await p.waitForSelector('#ae-btn');
  await p.setInputFiles('#ae-arq', { name:'manual.docx', mimeType:'application/msword', buffer: Buffer.from('x') });
  await p.click('#ae-btn'); await p.waitForTimeout(800);
  const sobra = await p.evaluate(() => ({ up: window.__uploads.map(u => u.caminho), rm: window.__removidos }));
  confere('se o banco recusa o envio, o arquivo que subiu é apagado do Storage',
    sobra.up.length === 1 && sobra.rm.includes(sobra.up[0]), sobra);
  confere('e a pessoa lê por quê', /Já há uma versão aguardando revisão/.test(await toasts(p)));
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}

console.log('\nTemplate, registro, fila e templates');
{
  const { ctx, p, erros } = await abrir({ hash:'#/arquivos/NRO-PUB-002' });
  await p.waitForSelector('.arq-folha');
  confere('o template diz o que ele é, no alto e na classificação',
    await p.locator('.arq-folha.tpl').count() === 1 && /Template de documento/.test(await p.textContent('.n-cab-meta')) && await p.textContent('.arq-oque .eixo b') === 'Template');
  const usos = await p.evaluate(() => [...document.querySelectorAll('#arq-usos tbody tr .cod')].map(x => x.textContent));
  confere('e diz onde é usado', usos.join() === 'NRO-PES-007,NRO-PUB-003', usos);
  confere('a tabela de dentro da tela é compacta (sem a coluna de última alteração)',
    await p.locator('#arq-usos th').count() === 4);
  confere('revisão aprovada na planilha, sem arquivo: o gestor pode anexar',
    await p.locator('button:has-text("Anexar o arquivo desta revisão")').count() === 1);

  await ir(p, '#/arquivos/NRO-PRO-003-1');
  confere('registro aprovado não oferece revisão', await p.locator('button:has-text("Submeter nova revisão")').count() === 0
    && /Registro aprovado não se altera/.test(await p.textContent('.arq-oque')));
  confere('e avisa que o template mudou — sem pedir revisão do registro',
    /, Rev\. A/.test(await p.textContent('.arq-nasce')) && /Template em vigor: Rev\. B/.test(await p.textContent('.arq-nasce')));
  confere('o registro de alterações concorda no masculino', (await p.textContent('.arq-log')).includes('Registro enviado por Bruno Tavares'));

  await ir(p, '#/arquivos/revisoes');
  confere('a fila mostra o que está com você', /Com você \(1\)/.test(await p.textContent('#main')));
  await ir(p, '#/arquivos/templates');
  const tpls = (await linhas(p)).map(l => l.cod);
  confere('a lista de templates tem os cinco (o quadro de pessoal é documento único)',
    tpls.join() === 'NRO-PRO-001,NRO-PRO-003,NRO-PRO-004,NRO-PUB-002,NRO-PUB-003', tpls);
  confere('e diz quem usa uma revisão velha', /1 numa revisão anterior/.test(await p.textContent('tr[data-l="NRO-PRO-003"] .sub')));
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}

console.log('\nConfigurações e exportação');
{
  const { ctx, p, erros } = await abrir({ hash:'#/arquivos/config' });
  await p.waitForSelector('#cfg-corpo table');
  confere('as séries estão todas na tabela', await p.locator('#cfg-corpo tbody tr').count() === 9);
  await p.click('#cfg-corpo tr:has-text("NRO-PES-007")'); await p.waitForSelector('#as-rev');
  await p.selectOption('#as-rev', { label:'NRO_MANAGERS' });
  await p.click('#as-btn'); await p.waitForTimeout(800);
  const ser = await rpcs(p, 'doc_serie_salvar');
  confere('configurar a série grava o grupo revisor', ser.length === 1 && ser[0].id === 's-pes7' && ser[0].grupo_revisor === 6, ser);

  await ir(p, '#/arquivos/config/padrao');
  confere('o padrão de projeto lista as três séries', await p.locator('#cfg-corpo .acc-row:has(select[aria-label="Quantos por projeto"])').count() === 3);
  const opc = await p.evaluate(() => [...document.querySelectorAll('#pd-add option')].map(o => o.value).filter(Boolean));
  confere('e oferece só série com PN que ainda não está nele', opc.sort().join() === 's-pub3', opc);
  await p.evaluate(() => { window.__escritas = []; });
  await p.selectOption('#pd-add', 's-pub3'); await p.click('button:has-text("Incluir no padrão")'); await p.waitForTimeout(600);
  const esc = await p.evaluate(() => window.__escritas.filter(e => e.tabela === 'doc_padrao_projeto'));
  confere('pôr no padrão grava direto na tabela (a RLS é que confere o gestor)',
    esc.length === 1 && esc[0].op === 'insert' && esc[0].dados.serie_id === 's-pub3', esc);

  await ir(p, '#/arquivos');
  await p.click('.n-cab button:has-text("Exportar")'); await p.waitForTimeout(900);
  const pl = await p.evaluate(() => window.__planilha);
  confere('a exportação sai no nome e nas abas da NRO-PUB-001',
    /^NRO-PUB-001 CONTROLE DE DOCUMENTOS E REGISTROS/.test(pl?.nome) && pl.abas.map(a => a.n).join() === 'NRO-PUB,NRO-PES,NRO-PRO', pl && { nome: pl.nome, abas: pl.abas.map(a => a.n) });
  const pes = pl.abas.find(a => a.n === 'NRO-PES');
  confere('com o mesmo cabeçalho de duas linhas — e a coluna sem cabeçalho ao lado do nome',
    pes.a[0].slice(0, 8).join('|') === 'CÓDIGO|NOME DO ARQUIVO||STATUS|TIPO|SUBTIPO|CLASSE|REDIGIDO POR'
    && pes.a[1][7] === 'AUTOR' && pes.a[0][13] === 'Rev. B', pes.a[0].slice(0, 14));
  const l7 = pes.a.find(r => r[0] === 'NRO-PES-007');
  confere('e cada revisão na coluna dela, com responsável, data e change log',
    l7[3] === 'EM VIGÊNCIA' && l7[5] === 'PROCEDIMENTO' && l7[13] === 'Ana Figueiredo' && l7[14] === '12/06/2026'
    && l7[15] === 'Inclui a devolução de crachá.', l7.slice(0, 16));
  const pub = pl.abas.find(a => a.n === 'NRO-PUB');
  const colC = Object.fromEntries(pub.a.slice(2).map(r => [r[0], r[2]]));
  confere('a coluna de estrutura sai com as frases da planilha (o NRO-PUB-002 em branco, como veio)',
    l7[2] === 'um documento para toda a equipe, sem template e sem filhos'
    && colC['NRO-PUB-003'] === 'um template, cada pn é um registro filho da série'
    && colC['NRO-PUB-003-1'] === 'um registro, pn da série NRO-PUB-003' && colC['NRO-PUB-002'] === '', colC);
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}

console.log('\nA estrutura de cada série — a coluna nova da NRO-PUB-001');
{
  const { ctx, p, erros } = await abrir({ hash:'#/arquivos/PRO' });
  await p.waitForSelector('.arq-legenda');
  const leg = await p.evaluate(() => [...document.querySelectorAll('.arq-leg')].map(b => ({
    k: b.dataset.est, n: b.querySelector('.n').textContent, fr: b.querySelector('span').textContent })));
  confere('o rol do emissor conta as séries por estrutura, com o nome de cada uma',
    leg.map(l => l.k + ':' + l.n).join() === 'unico:0,documentos:2,registros:1'
    && leg[1].fr === 'Template de documentos', leg);
  const subs = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#arq-rol tbody tr[data-l]')].map(tr =>
    [tr.querySelector('.cod').textContent.trim(), tr.querySelector('.sub').textContent.trim()])));
  confere('cada linha diz o que é: o template, e o que nasce dele',
    subs['NRO-PRO-003'].startsWith('Template, cada PN é um registro')
    && subs['NRO-PRO-004'].startsWith('Template, cada PN é um documento'), subs);
  await p.click('.arq-leg[data-est="registros"]'); await p.waitForTimeout(300);
  let ls = await linhas(p);
  confere('clicar numa estrutura filtra o rol — a cabeça e os PNs',
    ls.map(l => l.cod).join() === 'NRO-PRO-003,NRO-PRO-003-1'
    && await p.getAttribute('.arq-leg[data-est="registros"]', 'aria-pressed') === 'true', ls.map(l => l.cod));
  const pnSub = await p.textContent('#arq-rol tr[data-l="NRO-PRO-003-1"] .sub');
  confere('e o PN diz que é registro, e qual PN', pnSub.startsWith('Registro, PN 1'), pnSub);
  await p.click('.arq-leg[data-est="registros"]'); await p.waitForTimeout(300);
  confere('um segundo clique tira o filtro', (await linhas(p)).length === 3);

  const eixos = async h => { await ir(p, h); return p.evaluate(() => ({
    v: [...document.querySelectorAll('.arq-oque .eixo b')].map(b => b.textContent.trim()),
    fr: document.querySelector('.n-secao:has(.arq-oque) .n-info').dataset.dica })); };
  let e = await eixos('#/arquivos/NRO-PRO-003');
  confere('template de registros: template, cabeça da série sem PN, se altera (os registros dele, não)',
    e.v.join('|') === 'Template|Cabeça, sem PN|Com revisão' && /os registros não se alteram/.test(await p.textContent('.arq-oque'))
    && e.fr.includes('“um template, cada pn é um registro filho da série”'), e);
  const secs = await p.evaluate(() => [...document.querySelectorAll('.arq-main h2')].map(h => h.textContent.trim()));
  const usoPN = await p.textContent('#arq-usos tbody .sub');
  confere('no template, os PNs são onde ele é usado — uma lista só, com a revisão que cada um usou',
    secs.filter(x => /^Usos|PNs da série/.test(x)).length === 1
    && /Projeto Nebula, usa a Rev\. A, anterior à B/.test(usoPN), { secs, usoPN });
  e = await eixos('#/arquivos/NRO-PRO-003-1');
  confere('registro: arquivo real, integrante da série com PN, não se altera',
    e.v.join('|') === 'Arquivo real|Integrante, PN 1|Sem revisão', e);
  e = await eixos('#/arquivos/NRO-PRO-001-1');
  confere('documento com PN: arquivo real, integrante, se altera', e.v.join('|') === 'Arquivo real|Integrante, PN 1|Com revisão', e);
  e = await eixos('#/arquivos/NRO-PES-005');
  confere('documento único: arquivo real, único da série, se altera',
    e.v.join('|') === 'Arquivo real|Arquivo único, sem PN|Com revisão'
    && e.fr.includes('“um documento para toda a equipe, sem template e sem filhos”'), e);
  e = await eixos('#/arquivos/NRO-PUB-002');
  confere('o NRO-PUB-002 é template avulso: a coluna veio vazia para ele', e.v[0] === 'Template' && /sem estrutura na NRO-PUB-001/.test(e.fr), e);

  /* adicionar: primeiro, o que é */
  await ir(p, '#/arquivos/PRO');
  await p.click('.n-cab button:has-text("Adicionar")'); await p.waitForSelector('.arq-add');
  const ops = await p.evaluate(() => [...document.querySelectorAll('#aa-tpl option')].map(o => o.textContent));
  confere('"Adicionar" pergunta o que é: um arquivo real numa série (os templates do emissor) ou uma série nova',
    ops.length === 3 && ops[1] === 'NRO-PRO-003 Relatório de execução de testes (cada PN é um registro)'
    && await p.locator('.arq-add-op:has-text("Série nova") button').count() === 3, ops);
  await p.selectOption('#aa-tpl', 's-pro3'); await p.click('.arq-add button:has-text("Continuar")');
  await p.waitForSelector('#apn-btn');
  const nasce = (await p.textContent('.arq-nasce-pn')).replace(/\s+/g, ' ');
  confere('o PN novo diz o que vai nascer: o código, que é um registro, e de qual template',
    /NRO-PRO-003-2, registro da série/.test(nasce)
    && /Template NRO-PRO-003 Rev\. B/.test(nasce) && /Aprovado, o registro não se altera/.test(nasce), nasce);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.click('.n-cab button:has-text("Adicionar")'); await p.waitForSelector('.arq-add');
  await p.click('.arq-add-op button:has-text("Template de registros")'); await p.waitForSelector('#as-btn');
  confere('"Uma série nova" abre a série já com a estrutura escolhida',
    await p.evaluate(() => document.querySelector('input[name="as-est"]:checked')?.value) === 'registros'
    && await p.inputValue('#as-pref') === 'PRO');
  await p.fill('#as-tit', 'RELATÓRIO DE CALIBRAÇÃO'); await p.evaluate(() => { window.__rpcs = []; });
  await p.click('#as-btn'); await p.waitForTimeout(700);
  const nova = await rpcs(p, 'doc_serie_salvar');
  confere('e manda o tipo e o PN que a estrutura pede: registro, com PN',
    nova.length === 1 && nova[0].tipo === 'registro' && nova[0].multiplo === true && nova[0].prefixo === 'PRO', nova);

  /* configurar: a estrutura de cada série, e a que já tem PN não muda */
  await ir(p, '#/arquivos/config', 1200);
  const est = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#cfg-corpo tbody tr')]
    .map(tr => [tr.querySelector('.cod').textContent.trim(), tr.cells[2].textContent.trim()])));
  confere('na configuração, cada série mostra a estrutura',
    est['NRO-PES-007'] === 'Documento único' && est['NRO-PUB-003'] === 'Template de registros'
    && est['NRO-PRO-004'] === 'Template de documentos' && est['NRO-PUB-002'] === 'Template avulso', est);
  await p.click('#cfg-corpo tr:has-text("NRO-PRO-003")'); await p.waitForSelector('#as-btn');
  confere('série que já tem PN mostra a estrutura, mas não deixa mudar',
    await p.evaluate(() => [...document.querySelectorAll('input[name="as-est"]')].every(i => i.disabled))
    && /já tem PN/.test(await p.textContent('#modal')));
  await p.evaluate(() => { window.__rpcs = []; });
  await p.click('#as-btn'); await p.waitForTimeout(600);
  const semEst = await rpcs(p, 'doc_serie_salvar');
  confere('e salvar não manda tipo nem PN', semEst.length === 1 && !('tipo' in semEst[0]) && !('multiplo' in semEst[0]), semEst);
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}

console.log('\nQuem não é gestor');
{
  const { ctx, p, erros } = await abrir({ hash:'#/arquivos/NRO-PES-007', stub: stubDe('leitura') });
  await p.waitForSelector('.arq-lado');
  const ofertas = await p.evaluate(() => document.querySelectorAll('a[href="#/arquivos/config"]').length);
  confere('nada na página oferece Configurações', ofertas === 0, ofertas);
  confere('a versão pendente aparece, mas sem aprovar nem baixar',
    await p.locator('.arq-pendente').count() === 1 && await p.locator('.arq-pendente button:has-text("Aprovar")').count() === 0
    && await p.locator('.arq-pendente button:has-text("Baixar para revisar")').count() === 0);
  await ir(p, '#/arquivos/NRO-PRO-003-1');
  confere('arquivo controlado: os metadados aparecem, o histórico não',
    await p.locator('.arq-meta').count() === 1 && await p.locator('.arq-log').count() === 0
    && /classe controlado/.test(await p.textContent('.arq-main')));
  await ir(p, '#/arquivos/NRO-PUB-003');
  confere('fora do grupo do emissor, o template não oferece "Novo PN" (o banco recusaria)',
    await p.locator('button:has-text("Novo PN")').count() === 0);
  await ir(p, '#/arquivos/PUB');
  confere('nem o rol oferece "Adicionar"', await p.locator('.n-cab button:has-text("Adicionar")').count() === 0);
  await ir(p, '#/arquivos/config');
  confere('#/arquivos/config devolve para o rol', await p.evaluate(() => location.hash) === '#/arquivos'
    && (await p.textContent('main h1')) === 'Todos os arquivos');
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}

console.log('\nQuem entra em cada pasta');
{
  const { ctx, p, erros } = await abrir({ hash:'#/arquivos/PES', stub: stubAdmin + '\n' + stubAcessos });
  await p.evaluate(() => { localStorage.setItem('nd.arq.visao', 'pastas'); }); await ir(p, '#/arquivos'); await ir(p, '#/arquivos/PES');
  await p.waitForSelector('#arq-acesso .arq-voce');
  const lado = (await p.textContent('#arq-acesso')).replace(/\s+/g, ' ');
  confere('ao lado da pasta: o que a pessoa pode e por quê', /Você Administra Administração do portal/.test(lado.replace(/(Você)(Administra)(Administração)/, '$1 $2 $3')), lado);
  confere('o que é público, toda a equipe lê, e a pasta diz isso', /Toda a equipe\s*Lê o que é público/.test(lado), lado);
  await p.focus('#arq-acesso a.arq-liga'); await p.keyboard.press('Enter');
  await p.waitForSelector('#n-tab-arq-gente tbody tr');
  confere('com o teclado se chega a quem entra', await p.evaluate(() => location.hash) === '#/arquivos/PES/acesso');
  const gente = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#n-tab-arq-gente tbody tr[data-l]')].map(tr => [tr.cells[0].querySelector('b, .n-pessoa-nome, a')?.textContent.trim() || tr.cells[0].textContent.trim(), [...tr.cells].slice(1).map(c => c.textContent.replace(/\s+/g, ' ').trim())])));
  const de = nome => Object.entries(gente).find(([k]) => k.includes(nome))?.[1];
  confere('quem está no grupo do emissor envia versões, em tudo, e a linha diz por qual grupo',
    de('Gabi')?.[0] === 'Envia versões' && /Depto de Pessoal, responsável pela pasta/.test(de('Gabi')[1]) && de('Gabi')[2] === 'Em tudo', gente);
  confere('quem só está no grupo revisor de uma série revisa só ela', de('Carla')?.[0] === 'Revisa' && de('Carla')[2] === 'NRO-PES-005', de('Carla'));
  confere('quem criou o arquivo tem acesso direto a ele', /Direto, autor do arquivo/.test(de('Ana')?.[1] || ''), de('Ana'));

  await ir(p, '#/arquivos', 1200);
  confere('as pastas do Drive ficam embaixo, com o nível de cada uma', /Drive de projetos/.test(await p.textContent('#arq-drive')) && /Sem acesso/.test(await p.textContent('#arq-drive .n-item:has-text("Depto. de Pessoal")')));
  await ir(p, '#/arquivos/pasta/drive-projetos', 1200);
  confere('na pasta do Drive de quem cuida: pessoa, nível, motivo e prazo', await p.locator('#n-tab-arq-gente-drive tbody tr').count() > 3
    && await p.locator('#n-tab-arq-gente-drive a[href^="#/pedidos/SOL"]').count() > 0);
  await p.evaluate(() => window.__demo.entrarComo(12)); await p.waitForTimeout(1200);
  await ir(p, '#/arquivos/pasta/drive-pessoal', 1200);
  confere('na de outra pessoa: sem a lista de gente, com quem cuida e o caminho para pedir', await p.locator('#n-tab-arq-gente-drive').count() === 0
    && /Responsável pela pasta/.test(await p.textContent('#main')) && await p.locator('.n-info[data-dica="A lista de pessoas aparece só para o responsável pela pasta."]').count() === 1
    && await p.getAttribute('.n-cab a:has-text("Solicitar acesso")', 'href') === '#/pedidos/novo/acesso/drive-pessoal');
  await p.click('.n-cab a:has-text("Solicitar acesso")'); await p.waitForTimeout(1200);
  confere('e o pedido abre no item certo', /Drive do Depto\. de Pessoal/.test(await p.textContent('#main')));
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}
{
  const { ctx, p, erros } = await abrir({ hash:'#/arquivos/PRO', stub: stubDe('leitura') });
  await p.evaluate(() => { localStorage.setItem('nd.arq.visao', 'pastas'); }); await ir(p, '#/arquivos'); await ir(p, '#/arquivos/PRO');
  await p.waitForSelector('#arq-acesso .arq-voce');
  confere('quem não abre lê isso, e o que pedir', /Solicitar acesso/.test(await p.textContent('#arq-acesso')) && !/Administra/.test(await p.textContent('#arq-acesso .arq-voce')), await p.textContent('#arq-acesso'));
  const href = await p.getAttribute('#arq-acesso a:has-text("Solicitar acesso")', 'href');
  confere('o pedido já sai com o nome da pasta', href.startsWith('#/pedidos/novo/outro?texto=') && decodeURIComponent(href).includes('NRO-PRO Pesquisa e Desenvolvimento'), href);
  confere('sem Acessos no banco, as pastas do Drive não aparecem nem quebram a tela', (await ir(p, '#/arquivos'), await p.textContent('#arq-drive')) === '' && erros.length === 0, erros);
  await ctx.close();
}

console.log('\nCelular');
{
  for (const h of ['#/arquivos/PES', '#/arquivos/PES/acesso', '#/arquivos/NRO-PES-007', '#/arquivos/NRO-PRO-003', '#/arquivos/config/padrao']){
    const { ctx, p, erros } = await abrir({ vp:{ width:390, height:844 }, hash:h });
    await p.waitForTimeout(500);
    confere(`${h}: sem rolagem horizontal da página`, await semRolagem(p));
    confere(`${h}: nenhum erro de página`, erros.length === 0, erros);
    await ctx.close();
  }
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
