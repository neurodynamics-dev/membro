/* Projetos (v20), na tela. Dono: projetos-treinamentos.
   Era a segunda parte de arquivos-e-projetos.mjs (3.0.0). Confere, com
   asserção (sai com código 1 se algo falhar): a lista, a logo (a mesma
   semente, a mesma logo), a página com a equipe e o supervisor, o rol pelo
   padrão com "a criar", criar um projeto (código e logo sugeridos) e
   mexer na equipe; celular sem rolagem horizontal; nenhum erro de página.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const stubAdmin = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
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
const linhas = p => p.evaluate(() => [...document.querySelectorAll('#n-tab-arq-projeto tbody tr[data-l]')].map(tr => ({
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
/* ================= PROJETOS ================= */
console.log('\nProjetos');
{
  const { ctx, p, erros } = await abrir({ hash:'#/projetos' });
  await p.waitForSelector('.n-cab');
  confere('quem não está em equipe nenhuma abre em "Todos", e o cabeçalho não conta projeto com você',
    /projetos? ativos?/.test(await p.textContent('.n-cab .n-guia')) && !/com você/.test(await p.textContent('.n-cab')) && /^Todos/.test((await p.textContent('.pj-barra [aria-pressed="true"]')).trim()));
  await p.click('.pj-barra button:has-text("Meus")'); await p.waitForTimeout(200);
  confere('"Meus" fica vazio, explica e aponta para todos',
    /^Nenhum projeto na sua equipe\./.test((await p.textContent('.n-vazio')).trim()) && await p.locator('.pj-card').count() === 0);
  await p.click('.n-vazio button:has-text("Ver todos")'); await p.waitForTimeout(300);
  confere('em "Todos", o NEBULA, com o Pokémon e o progresso do padrão',
    await p.locator('.pj-card').count() === 1 && await p.locator('.pj-card .logo-pj.pkm').count() === 1
    && /1 de 3/.test(await p.textContent('.pj-card .pj-prog')));
  confere('e o caminho para o plano na plataforma Projects',
    await p.getAttribute('.pj-card a[target="_blank"]', 'href') === 'https://projects.neurodynamics.dev/#/p/NEBULA');
  const logos = await p.evaluate(() => ({
    igual: logoProjeto('nebula', 40) === logoProjeto('nebula', 40),
    escolhido: pokemonDaSemente('pkm:6') === 6 && /Charizard/.test(logoProjeto('pkm:6', 40)),
    antigo: POKEMON.basicos.includes(pokemonDaSemente('orion')),
    catalogo: POKEMON.porId.size > 300 && POKEMON.familias.every(f => f.estagios.every(e => e.length))
  }));
  confere('o Pokémon: a mesma semente dá o mesmo; "pkm:6" é o Charizard; semente antiga sorteia um primeiro estágio',
    logos.igual && logos.escolhido && logos.antigo && logos.catalogo, logos);

  await ir(p, '#/projetos/NEBULA');
  confere('a página do projeto: nome, código, supervisor marcado na equipe',
    (await p.textContent('.n-cab h1')).trim() === 'Nebula' && /NEBULA/.test(await p.textContent('.n-cab'))
    && /Bruno Tavares/.test(await p.textContent('.pj-membro:has(.pj-sup)')));
  confere('diz que a equipe é o grupo NRO_PROJECT_NEBULA, dentro de NRO_PROJECTS',
    /NRO_PROJECT_NEBULA.*NRO_PROJECTS/.test(await p.getAttribute('#pj-equipe .n-info', 'data-dica')));
  confere('e leva ao quadro de atividades do projeto', await p.getAttribute('.n-cab-acoes a:has-text("Quadro")', 'href') === '#/atividades/NEB');

  await ir(p, '#/projetos/NEBULA/arquivos', 1300);
  const rol = await linhas(p);
  confere('o rol segue o padrão: o termo (rascunho), o USRS a criar, o relatório e mais um a criar',
    rol.map(l => (l.previsto ? '·' : '') + (l.cod || '')).join() === 'NRO-PRO-001-1,·NRO-PRO-004-?,NRO-PRO-003-1,·NRO-PRO-003-?', rol);
  await p.click('#n-tab-arq-projeto tr:has-text("NRO-PRO-004-?") button:has-text("Criar")'); await p.waitForTimeout(1100);
  const cri = await rpcs(p, 'doc_arquivo_criar');
  confere('"Criar" cria o PN para o projeto e abre o arquivo novo',
    cri.length === 1 && cri[0].serie_id === 's-pro4' && cri[0].projeto_id === 'pj1'
    && await p.evaluate(() => location.hash) === '#/arquivos/NRO-PRO-004-1', cri);

  /* a equipe: a administração põe a Ana, e o menu passa a listar o projeto */
  await ir(p, '#/projetos/NEBULA');
  await p.click('button:has-text("Gerenciar")'); await p.waitForSelector('#pq-busca');
  await p.check('.gr-cand:has-text("Ana Figueiredo") input');
  await p.click('#pq-btn'); await p.waitForTimeout(900);
  const eq = await p.evaluate(() => (window.__membrosSalvos || []));
  confere('pôr na equipe é pôr no grupo do projeto', eq.length === 1 && eq[0].grupo_id === 8 && eq[0].adicionar[0] === 4, eq);
  confere('e o projeto passa a ser de quem entrou', (await p.evaluate(() => meusProjetos().map(x => x.nome))).includes('Nebula'));
  confere('o menu acende Projetos, Carteira', JSON.stringify(await atual(p)) === '["Carteira"]', await atual(p));
  await p.keyboard.press('Escape');

  /* projeto novo */
  await ir(p, '#/projetos/novo');
  await p.waitForSelector('#pn-nome');
  await p.fill('#pn-nome', 'Órion II');
  confere('o código sai do nome, sem acento nem espaço', await p.inputValue('#pn-cod') === 'ORIONII');
  await p.click('#pn-pkm button:has-text("Escolher")'); await p.waitForSelector('#pkm-q');
  await p.fill('#pkm-q', 'charm'); await p.waitForTimeout(150);
  const fam = await p.$$eval('#pkm-lista .pkm-op', b => b.map(x => x.textContent.replace(/#\d+/, '').trim()));
  confere('a galeria acha pelo nome e mostra a família inteira', fam.join() === 'Charmander,Charmeleon,Charizard', fam);
  await p.click('#pkm-lista .pkm-op:has-text("Charmeleon")'); await p.waitForTimeout(100);
  confere('escolher põe o Pokémon no projeto', /Charmeleon/.test(await p.textContent('#pn-pkm .pkm-ed b'))
    && await p.evaluate(() => projetosM.novo.semente) === 'pkm:5');
  await p.selectOption('#pn-sup', '17');
  await p.check('#pn-lista .gr-cand:has-text("Ana Figueiredo") input');
  await p.click('#pn-btn'); await p.waitForTimeout(1500);
  const pj = await rpcs(p, 'projeto_salvar');
  confere('criar manda código, supervisor, equipe e o Pokémon',
    pj.length === 1 && pj[0].codigo === 'ORIONII' && pj[0].supervisor === 17 && pj[0].equipe.includes(4) && pj[0].logo_semente === 'pkm:5', pj);
  await p.click('.pkm-linha button:has-text("Charizard")'); await p.waitForTimeout(900);
  confere('a linha evolutiva evolui o Pokémon', (await rpcs(p, 'projeto_salvar')).at(-1).logo_semente === 'pkm:6');
  confere('e abre o projeto novo, com a supervisora na equipe',
    await p.evaluate(() => location.hash) === '#/projetos/ORIONII' && /Carla Mendonça/.test(await p.textContent('.pj-membro:has(.pj-sup)')));
  const pj2 = await p.evaluate(() => (state.projetos || []).map(x => x.nome));
  confere('a casca já conhece o projeto novo, sem recarregar', pj2.includes('Órion II'), pj2);

  await p.click('.n-cab-acoes button:has-text("Editar")'); await p.waitForSelector('#pe-st');
  await p.selectOption('#pe-st', 'pausado'); await p.click('#pe-btn'); await p.waitForTimeout(900);
  const ed = (await rpcs(p, 'projeto_salvar')).at(-1);
  confere('editar manda o status', ed.status === 'pausado' && ed.id === 'pj-ORIONII', ed);
  confere('nenhum erro de página', erros.length === 0, erros);
  await ctx.close();
}

console.log('\nCelular');
{
  for (const h of ['#/projetos/NEBULA', '#/projetos/NEBULA/arquivos']){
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
