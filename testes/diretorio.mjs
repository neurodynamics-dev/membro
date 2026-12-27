/* O Diretório Ativo (3.0.0) no navegador, com o portal de verdade e os bancos
   falsos de testes/stub-acessos.js e testes/stub-diretorio.js. Cada ato é
   feito com cliques e conferido na tela e no banco:
     1. solicitar inclusão: escolher o grupo, prazo, etapas, enviar; o gestor e
        o responsável aprovam na Caixa, e a pessoa entra no grupo;
     2. entrada livre, grupo fechado, solicitação que já existe;
     3. meus grupos: renovar, sair;
     4. o grupo: incluir com prazo, renovar, retirar com motivo, política de
        entrada, recurso incluído e retirado, histórico;
     5. recursos e conexões: nova, aplicar, retirada bloqueada, conta de fora;
     6. quem não gere só lê; menu, endereços antigos, celular.
   Uso: node testes/diretorio.mjs   (portal em localhost:8765) */
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'; import { readFileSync } from 'node:fs';
const M = new URL('.', import.meta.url).pathname, PORTAL = process.env.PORTAL || 'http://localhost:8765';
const LIB = ['stub-supabase.js', 'stub-acessos.js', 'stub-diretorio.js'].map(f => readFileSync(M + f, 'utf8')).join('\n');
const b = await chromium.launch(); let falhas = 0;
const confere = (texto, cond, extra) => { if (!cond) falhas++; console.log(cond ? '  ok   ' : '  FALHA', texto, cond || extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); };
async function abrir(hash, { w = 1440, h = 900, teste = {}, como } = {}){
  const ctx = await b.newContext({ viewport:{ width:w, height:h }, hasTouch:w < 700, isMobile:w < 700, reducedMotion:'reduce' }), p = await ctx.newPage(), erros = []; p.setDefaultTimeout(6000);
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/supabase-js[@-]/, r => r.fulfill({ contentType:'text/javascript', body:LIB }));
  await p.route(/^https?:\/\/(?!localhost)/, r => r.request().url().includes('supabase-js') ? r.fallback() : r.abort());
  await p.addInitScript(t => { window.__teste = t; try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} }, teste);
  await p.goto(`${PORTAL}/index.html#/ajuda`); await p.waitForFunction(() => window.__demo?.entrarComo && document.querySelector('#main h1'), null, { timeout:15000 });
  const pronta = async () => { await p.waitForTimeout(250); await p.waitForFunction(() => document.querySelector('#main h1') && !document.querySelector('#main [aria-busy=true],#main .n-esq'), null, { timeout:9000 }).catch(() => {}); await p.waitForTimeout(350); };
  const ir = async x => { await p.evaluate(v => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); location.hash = v; }, x); await pronta(); };
  const comoQuem = async (r, x) => { await p.evaluate(v => window.__demo.entrarComo(v), r); await p.waitForTimeout(500); if (x){ await ir('#/ajuda'); await ir(x); } };
  if (como) await comoQuem(como); await ir(hash);
  const fecha = async () => { confere('sem erro na página', !erros.length, erros); confere('sem rolar de lado', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await ctx.close(); };
  return { p, ir, como:comoQuem, fecha };
}
const J = 'dialog[open]:last-of-type';
const t = async (p, s) => ((await p.locator(s).first().innerText({ timeout:4000 }).catch(() => '')) || '').replace(/\s+/g, ' ').trim();
const n = (p, s) => p.locator(s).count(), espera = p => p.waitForTimeout(800);
const toast = p => p.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | '));
const grupos = (p, r) => p.evaluate(x => window.__stubDados.membros.find(m => m.registro === x).grupos, r);
const pedidoDe = (p, r, g) => p.evaluate(([x, y]) => window.__dominio.pedidos.filter(q => q.para === x && q.item === y).map(q => ({ protocolo:q.protocolo, estado:q.estado, dias:q.dias, motivo:q.motivo, etapas:q.etapas.map(e => [e.chave, e.estado, e.decidida_por]) }))[0] || null, [r, g]);
const chamou = (p, nome) => p.evaluate(x => (window.__rpcs || []).filter(c => c.nome === x).map(c => c.p).at(-1) || null, nome);
const fato = (p, nome) => p.evaluate(x => [...document.querySelectorAll('#main .n-pares dt')].find(d => d.textContent.trim() === x)?.nextElementSibling?.textContent.trim() || null, nome);
const linha = (p, texto) => p.locator('#main tbody tr', { hasText:texto });
const menuDaLinha = async (p, texto, item) => { await linha(p, texto).locator('button[data-n-acoes]').click(); await p.locator('[role=menuitem]', { hasText:item }).click(); await p.waitForTimeout(300); };

const PARTES = {
async solicitar(){
  console.log('\nSolicitar inclusão');
  const { p, ir, como, fecha } = await abrir('#/diretorio', { como:12 });
  confere('a tela é Meus grupos, com o grupo da pessoa e o prazo', await t(p, '#main h1') === 'Meus grupos' && /Sinais.*até/.test(await t(p, '#dir-meus')), await t(p, '#dir-meus'));
  await p.click('#main .n-cab a:has-text("Solicitar inclusão")'); await espera(p);
  confere('a lista marca o grupo em que a pessoa já está', /Sinais.*Participa/.test(await t(p, '#dir-l .n-item:has-text("Sinais")')), await t(p, '#dir-l'));
  confere('e os fechados, que não aceitam solicitação', /Só por inclusão/.test(await t(p, '#dir-l .n-item:has-text("Gerência")')));
  await p.fill('#dir-q', 'carla'); await p.waitForTimeout(200);
  confere('buscar pelo responsável acha os grupos dele', await n(p, '#dir-l .n-item') === 2 && /Órtese/.test(await t(p, '#dir-l')), await t(p, '#dir-l'));
  await p.click('#dir-l .n-item:has-text("Órtese")'); await espera(p);
  confere('o endereço leva o prefixo', await p.evaluate(() => location.hash) === '#/diretorio/solicitar/ORT');
  confere('as etapas aparecem antes de enviar: gestor e responsável pelo grupo', /Gestor.*Bruno Tavares/.test(await t(p, '#ped-lado')) && /Responsável pelo grupo.*Ana Figueiredo/.test(await t(p, '#ped-lado')), await t(p, '#ped-lado'));
  await p.locator('#ped-passo label', { hasText:'90 dias' }).click(); await p.click('#ped-passo button:has-text("Continuar")'); await p.waitForTimeout(400);
  await p.click('#ped-envia'); await p.waitForTimeout(400);
  confere('sem justificativa, não envia', await pedidoDe(p, 12, 'grupo-ort') === null && await n(p, '#ped-motivo[aria-invalid="true"]') === 1);
  await p.fill('#ped-motivo', 'Ensaio da órtese com os sinais de EMG.'); await p.click('#ped-envia'); await p.waitForTimeout(1200);
  let q = await pedidoDe(p, 12, 'grupo-ort');
  confere('a solicitação abre com o prazo e a justificativa', q?.estado === 'em_aprovacao' && q.dias === 90 && /EMG/.test(q.motivo), q);
  confere('e a pessoa ainda não está no grupo', !(await grupos(p, 12)).includes('Órtese'));
  await ir('#/diretorio'); confere('ela aparece em Solicitações em andamento', /Órtese/.test(await t(p, '#dir-abertas')), await t(p, '#dir-abertas'));
  await ir('#/diretorio/solicitar/ORT'); confere('solicitar de novo mostra a que já existe', /em andamento/i.test(await t(p, '#ped-passos')) && (await t(p, '#ped-passos')).includes(q.protocolo), await t(p, '#ped-passos'));

  await como(11, '#/caixa');
  const item = p.locator('#cx-lista [data-id]', { hasText:'Fábio Lins solicita inclusão no grupo' }).filter({ hasText:'Órtese' });
  confere('o gestor recebe na Caixa, com o nome do grupo', await item.count() === 1, await t(p, '#cx-lista'));
  await item.first().click(); await espera(p); await p.click('#cx-lado [data-dec="aprovar"]'); await p.waitForTimeout(1100);
  q = await pedidoDe(p, 12, 'grupo-ort');
  confere('o gestor aprova, e passa ao responsável pelo grupo', q.etapas[0][1] === 'aprovada' && q.etapas[0][2] === 11 && q.etapas[1][1] === 'aberta', q);
  confere('uma aprovação só ainda não inclui ninguém', !(await grupos(p, 12)).includes('Órtese'));
  await como(4, '#/pedidos/' + q.protocolo);
  await p.locator('#main [data-dec="aprovar"],#main button:has-text("Aprovar")').first().click(); await p.waitForTimeout(500); if (await n(p, J)) await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  q = await pedidoDe(p, 12, 'grupo-ort');
  confere('com a segunda aprovação, a solicitação conclui sozinha', q.estado === 'concluido', q);
  confere('e a pessoa entra no grupo', (await grupos(p, 12)).includes('Órtese'), await grupos(p, 12));
  await como(12, '#/diretorio'); confere('Meus grupos mostra a origem e o prazo', /Órtese Por solicitação.*até/.test(await t(p, '#dir-meus')), await t(p, '#dir-meus'));
  await fecha();
},
async entradas(){
  console.log('\nEntrada livre e grupo fechado');
  const { p, ir, fecha } = await abrir('#/diretorio/solicitar/COM', { como:12 });
  confere('entrada livre não tem etapas', /Liberação automática/.test(await t(p, '#ped-lado')), await t(p, '#ped-lado'));
  await p.click('#ped-passo button:has-text("Continuar")'); await p.waitForTimeout(400); await p.fill('#ped-motivo', 'Peças do edital de março.'); await p.click('#ped-envia'); await p.waitForTimeout(1200);
  confere('e a pessoa entra na hora', (await pedidoDe(p, 12, 'grupo-com'))?.estado === 'concluido' && (await grupos(p, 12)).includes('Comunicação'), await pedidoDe(p, 12, 'grupo-com'));
  await ir('#/diretorio/solicitar/GER');
  confere('grupo fechado diz com quem falar, sem formulário', /Só por inclusão/.test(await t(p, '#main')) && await n(p, '#ped-passos') === 0, await t(p, '#main'));
  await ir('#/diretorio/solicitar/SIN'); confere('quem já participa não solicita de novo', /já participa/.test(await t(p, '#main')) && await n(p, '#ped-passos') === 0);
  await ir('#/pedidos/novo/grupo'); confere('o endereço de serviço leva à escolha do grupo', await p.evaluate(() => location.hash) === '#/diretorio/solicitar', await p.evaluate(() => location.hash));
  await ir('#/diretorio/solicitar/NADA'); confere('grupo que não existe tem saída', /não encontrado/.test(await t(p, '#main')) && await n(p, '#main a[href="#/diretorio/solicitar"]') >= 1);
  await fecha();
},
async meus(){
  console.log('\nRenovar e sair');
  const { p, ir, como, fecha } = await abrir('#/diretorio', { como:12 });
  confere('perto do fim, o grupo vem primeiro, com Renovar à vista', await n(p, '#dir-meus .n-item:first-child button:has-text("Renovar")') === 1, await t(p, '#dir-meus'));
  await p.click('#dir-meus button:has-text("Renovar")'); await p.waitForSelector(J);
  await p.click(`${J} .n-acoes .btn:last-child`); await p.waitForTimeout(300); confere('renovar também exige justificativa', await n(p, `${J} [aria-invalid="true"]`) === 1);
  await p.fill('#dir-motivo', 'Continuo na análise dos sinais.'); await p.click(`${J} .n-acoes .btn:last-child`); await p.waitForTimeout(1100);
  confere('e abre uma solicitação', (await pedidoDe(p, 12, 'grupo-sin'))?.estado === 'em_aprovacao' && /Renovação em andamento/.test(await t(p, '#dir-meus')), await t(p, '#dir-meus'));
  confere('sem perder o grupo enquanto isso', (await grupos(p, 12)).includes('Sinais'));
  await como(16, '#/diretorio');
  await p.locator('#dir-meus .n-item', { hasText:'Sinais' }).locator('button[aria-haspopup="menu"]').click(); await p.click('[role=menuitem]:has-text("Sair do grupo")'); await p.waitForSelector(J);
  await p.click(`${J} button:has-text("Sair do grupo")`); await p.waitForTimeout(1100);
  confere('sair não depende de ninguém', !(await grupos(p, 16)).includes('Sinais') && !/Sinais/.test(await t(p, '#dir-meus')), await grupos(p, 16));
  confere('e quem entra por subgrupo vê por qual', /NRO_PROJECTS Pelo subgrupo NRO_PROJECT_NEBULA/.test(await t(p, '#dir-meus')), await t(p, '#dir-meus'));
  await como(17, '#/diretorio'); confere('o responsável vê os grupos dele e o que espera decisão', /Firmware.*1 solicitação/.test(await t(p, '#dir-respondo')), await t(p, '#dir-respondo'));
  await fecha();
},
async grupo(){
  console.log('\nO grupo, para quem gere');
  const { p, ir, fecha } = await abrir('#/diretorio/grupos/PMO');
  confere('fatos do grupo: entrada, quadro, responsável', await fato(p, 'Entrada') === 'Com aprovação' && /Aberto/.test(await fato(p, 'Quadro de atividades')) && await fato(p, 'Responsáveis') === 'Iara Souza', await fato(p, 'Entrada'));
  await p.click('#gr-por'); await p.waitForSelector('#gr-cands');
  confere('o prazo sugerido vem escolhido', await p.inputValue('#gr-dias') === '365');
  await p.check('#gr-cands li:has-text("Otávio Reis") input'); await p.selectOption('#gr-dias', '90'); await p.fill('#gr-motivo', 'Reforço no planejamento.');
  confere('antes de confirmar, a janela diz o que a pessoa ganha', /Drive de projetos|quadro/i.test(await t(p, '#gr-ganha')), await t(p, '#gr-ganha'));
  await p.click(`${J} .n-acoes .btn:last-child`); await p.waitForTimeout(1100);
  let c = await chamou(p, 'grupo_incluir');
  confere('uma chamada, com prazo e motivo', c?.dias === 90 && c.registros.join() === '14' && /planejamento/.test(c.motivo), c);
  confere('e a pessoa aparece, com origem e prazo', /Inclusão direta/.test(await linha(p, 'Otávio Reis').textContent().catch(() => '')) && (await grupos(p, 14)).includes('NRO_PMO'));
  await menuDaLinha(p, 'Otávio Reis', 'Renovar'); await p.selectOption('#gr-rn', '730'); await p.click(`${J} .n-acoes .btn:last-child`); await p.waitForTimeout(900);
  confere('quem gere renova sem solicitação', (await chamou(p, 'acesso_renovar'))?.dias === 730);
  await menuDaLinha(p, 'Otávio Reis', 'Retirar do grupo'); await p.click(`${J} button:has-text("Retirar do grupo")`); await p.waitForTimeout(300);
  confere('retirar exige motivo', (await grupos(p, 14)).includes('NRO_PMO') && await n(p, J) === 1);
  await p.fill(`${J} textarea,${J} input[type=text]`, 'Fim do reforço.'); await p.click(`${J} button:has-text("Retirar do grupo")`); await p.waitForTimeout(1100);
  confere('e tira da ficha também', !(await grupos(p, 14)).includes('NRO_PMO') && await linha(p, 'Otávio Reis').count() === 0, await grupos(p, 14));

  await ir('#/diretorio/grupos/PMO/recursos');
  confere('Recursos mostra o que o grupo recebe, com o nível', /Drive de projetos Editar/.test(await t(p, '#gr-corpo')), await t(p, '#gr-corpo'));
  await p.click('#gr-corpo button:has-text("Incluir recurso")'); await p.waitForSelector('#dr-item');
  confere('recurso crítico não é oferecido', !(await p.evaluate(() => [...document.querySelectorAll('#dr-item option')].map(o => o.textContent))).some(x => /Servidor de cálculo|Nuvem/.test(x)));
  await p.selectOption('#dr-item', { label:'Figma' }); await p.waitForTimeout(150); confere('a janela diz para quantas pessoas vale', /Vale para 2 pessoas/.test(await t(p, '#dr-vale')), await t(p, '#dr-vale'));
  await p.click(`${J} .n-acoes .btn:last-child`); await p.waitForTimeout(900); confere('o recurso entra na lista', /Figma/.test(await t(p, '#gr-corpo')), await t(p, '#gr-corpo'));
  await p.locator('#gr-corpo .n-item', { hasText:'Figma' }).locator('button[aria-haspopup="menu"]').click(); await p.click('[role=menuitem]:has-text("Retirar do grupo")'); await p.waitForSelector(J);
  confere('retirar diz quantas pessoas perdem', /2 pessoas perdem/.test(await t(p, J)), await t(p, J)); await p.click(`${J} button:has-text("Retirar do grupo")`); await p.waitForTimeout(900);
  confere('e o recurso sai', !/Figma/.test(await t(p, '#gr-corpo')) && (await chamou(p, 'grupo_recurso_salvar'))?.tirar === true);

  await ir('#/diretorio/grupos/PMO/config'); await p.locator('.gru-politica label', { hasText:'Livre' }).click(); await p.selectOption('#gp-padrao', '730'); await p.selectOption('#gp-maximo', '365'); await p.click('.gru-politica button:has-text("Salvar entrada")'); await p.waitForTimeout(300);
  confere('o prazo sugerido não passa do máximo', await n(p, '#gp-padrao[aria-invalid="true"]') === 1 && await chamou(p, 'grupo_politica_salvar') === null);
  await p.selectOption('#gp-padrao', '180'); await p.click('.gru-politica button:has-text("Salvar entrada")'); await p.waitForTimeout(900);
  confere('a entrada muda, e o fato do grupo acompanha', await fato(p, 'Entrada') === 'Livre', await fato(p, 'Entrada'));
  await ir('#/diretorio/grupos/PMO/historico'); confere('o histórico guarda cada ato, com quem fez', /Ana Figueiredo: Entrada em NRO_PMO/.test(await t(p, '#gr-corpo')) && /Otávio Reis entrou/.test(await t(p, '#gr-corpo')), await t(p, '#gr-corpo'));
  await ir('#/diretorio/grupos/DEP/config'); confere('grupo com papel no portal não oferece entrada livre', await n(p, '.gru-politica input[type=radio]') === 0 && /exige o responsável e o Depto/.test(await t(p, '.gru-politica')), await t(p, '.gru-politica'));
  await fecha();
},
async conexoes(){
  console.log('\nRecursos e conexões');
  const { p, ir, fecha } = await abrir('#/diretorio/recursos');
  confere('cada recurso diz quais grupos o recebem', /Comunicação, editar/.test(await linha(p, 'Canva').textContent()));
  await linha(p, 'Drive de projetos').click(); await espera(p); confere('a ficha rápida leva ao grupo', await n(p, `${J} a[href="#/diretorio/grupos/PMO/recursos"]`) === 1); await p.keyboard.press('Escape');
  await ir('#/diretorio/conexoes');
  confere('a conexão bloqueada vem primeiro', /Órtese.*Retirada bloqueada/.test(await t(p, '#dir-ligs .n-item:first-child')), await t(p, '#dir-ligs'));
  confere('e quem não informou a conta aparece', /Elisa Nogueira GitHub/.test(await t(p, '#dir-semconta')), await t(p, '#dir-semconta'));
  await p.click('#main .n-cab button:has-text("Nova conexão")'); await p.waitForSelector('#dc-grupo'); await p.selectOption('#dc-grupo', { label:'Sinais' });
  await p.fill('#dc-alvo', 'sinais@gmail.com'); await p.click(`${J} .n-acoes .btn:last-child`); await p.waitForTimeout(600);
  confere('grupo de fora do domínio é recusado no campo', await n(p, '#dc-alvo[aria-invalid="true"]') === 1 && /domínio da equipe/.test(await t(p, J)), await t(p, J));
  await p.locator(`${J} label`, { hasText:'GitHub' }).click(); await p.waitForTimeout(150); confere('trocar o provedor troca o campo', /Time no GitHub/.test(await t(p, '#dc-campo')));
  await p.fill('#dc-alvo', 'sinais'); await p.click(`${J} .n-acoes .btn:last-child`); await p.waitForTimeout(1200);
  const nova = await chamou(p, 'ligacao_salvar'); confere('a conexão nasce em Conferir', nova?.modo === 'conferir' && nova.provedor === 'github' && await t(p, '#main h1') === 'Sinais no GitHub' && await fato(p, 'Modo') === 'Conferir', nova);
  confere('sem Aplicar antes da primeira conferência', await n(p, '#main button:has-text("Aplicar")') === 0 && /pendente/.test(await t(p, '#main')));
  await ir('#/diretorio/conexoes/lg-2'); await p.click('#main .n-cab button:has-text("Aplicar")'); await p.waitForSelector(J);
  confere('aplicar diz o que muda antes', /1 conta será incluída/.test(await t(p, J)), await t(p, J)); await p.click(`${J} button:has-text("Aplicar")`); await p.waitForTimeout(1000);
  confere('e passa a Aplicar', await fato(p, 'Modo') === 'Aplicar', await fato(p, 'Modo'));
  await menuDaLinha(p, 'dev-antigo', 'Retirar do GitHub'); await p.click(`${J} button:has-text("Retirar")`); await p.waitForTimeout(900);
  confere('conta de fora só sai por decisão de uma pessoa', (await chamou(p, 'ligacao_retirar'))?.conta === 'dev-antigo' && /A retirar/.test(await linha(p, 'dev-antigo').textContent()));
  await ir('#/diretorio/conexoes/lg-3'); confere('a retirada em massa espera confirmação', /4 contas esperam confirmação/.test(await t(p, '#main')), await t(p, '#main'));
  await p.click('#main button:has-text("Confirmar retirada")'); await p.waitForSelector(J); await p.click(`${J} button:has-text("Confirmar retirada")`); await p.waitForTimeout(1000);
  confere('confirmada, a conexão volta a Em dia', /Em dia/.test(await t(p, '#main .n-cab')) && !/esperam confirmação/.test(await t(p, '#main')), await t(p, '#main .n-cab'));
  await fecha();
},
async leitura(){
  console.log('\nQuem não gere, menu e endereços');
  const { p, ir, como, fecha } = await abrir('#/diretorio/grupos/ORT', { como:12 });
  confere('quem não gere lê as pessoas, sem ações', await n(p, '#gr-corpo tbody tr') >= 4 && await n(p, '#gr-corpo tbody button[data-n-acoes]') === 0 && await n(p, '#gr-por') === 0);
  confere('sem Conexões, Configuração e Histórico', (await p.evaluate(() => [...document.querySelectorAll('#gr-detalhe .n-secoes a')].map(a => a.firstChild.textContent.trim()))).join() === 'Pessoas,Recursos');
  confere('e solicita dali mesmo', await n(p, '#gr-detalhe a[href="#/diretorio/solicitar/ORT"]') === 1);
  confere('o menu tem Diretório Ativo, sem Conexões para quem não gere', (await p.evaluate(() => [...document.querySelectorAll('#lt-nav .lt-sec[data-k="diretorio"] .n-filhos a')].map(a => a.firstChild.textContent.trim()))).join() === 'Meus grupos,Grupos,Recursos', await t(p, '#lt-nav .lt-sec[data-k="diretorio"]'));
  await ir('#/diretorio/conexoes'); confere('Conexões recusa com o caminho de volta', /Acesso restrito/.test(await t(p, '#main')) && await n(p, '#main a[href="#/diretorio"]') >= 1);
  await como(17, '#/diretorio/grupos/FIR'); confere('o responsável inclui e retira no grupo dele', await n(p, '#gr-por') === 1 && await n(p, '#gr-corpo tbody button[data-n-acoes]') >= 2);
  await ir('#/pessoas/grupos/FIR'); confere('o endereço antigo leva ao novo', await p.evaluate(() => location.hash) === '#/diretorio/grupos/FIR');
  await fecha();
  for (const h of ['#/diretorio', '#/diretorio/solicitar/ORT', '#/diretorio/grupos/ORT', '#/diretorio/recursos', '#/diretorio/conexoes/lg-3']){ const { p, fecha } = await abrir(h, { w:390, h:844 }); confere(`no celular, ${h}`, !!(await t(p, '#main h1'))); await fecha(); }
  { const { p, fecha } = await abrir('#/diretorio', { teste:{ sem3:true } }); confere('sem a parte 9 no banco, os grupos da ficha aparecem', /Órtese/.test(await t(p, '#dir-meus')), await t(p, '#dir-meus')); await fecha(); }
} };
const quais = process.argv.slice(2).filter(k => PARTES[k]);
for (const k of quais.length ? quais : Object.keys(PARTES)) await PARTES[k]().catch(e => { falhas++; console.log('  FALHA parou em', k, e.message.split('\n').slice(0, 3).join(' ')); });
await b.close(); console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.'); process.exitCode = falhas ? 1 : 0;
