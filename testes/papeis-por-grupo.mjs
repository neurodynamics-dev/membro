/* Os papéis por grupo (2.18.0), na tela. Confere, com asserção de verdade
   (sai com código 1 se algo falhar):
     1. liderança: Administração só com os painéis da lista de escrita,
        o quadro de pessoal, a Seleção, e a ficha com dados pessoais e
        avaliações, sem ocorrências e sem editar;
     2. conta bloqueada (Desligado, Egresso, Sob demanda): o portal não
        abre, a sessão termina e a entrada única diz "Acesso encerrado";
     3. sem a 2.18.0 no banco, vale o papel da conta, como antes;
     4. Diretório Ativo › Grupos: o papel do grupo, que só admin muda;
     5. Acessos › Contas (era Administração › Contas): o papel efetivo com a origem, e o
        papel na conta só admin ou consulta.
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
async function abrir({ hash = '#/', stub = stubAdmin, teste, casca = true } = {}){
  const ctx = await nav.newContext({ viewport:{ width:1440, height:960 } });
  const p = await ctx.newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*supabase*.js', r => r.fulfill({ status:200, contentType:'application/javascript', body:stub }));
  await p.route('**/fonts.googleapis.com/**', r => r.abort());
  await p.route('**/raw.githubusercontent.com/**', r => r.abort());
  await p.addInitScript(t => { window.__teste = t || {}; try { localStorage.setItem('nd.menu', 'aberto'); } catch(e){} }, teste);
  await p.goto('http://localhost:8765/index.html' + hash, { waitUntil:'domcontentloaded' });
  if (casca) await p.waitForSelector('#topo:not([hidden])');
  await p.waitForTimeout(900);
  return { ctx, p, erros };
}
const ir = async (p, hash, espera = 900) => { await p.evaluate(h => location.hash = h, hash); await p.waitForTimeout(espera); };
/* os lugares dentro de um espaço do menu, e os ajustes: desde a 3.0.0, #/admin é o Painel com os números, e a lista
   do que cada papel ajusta fica em Gestão › Configurações */
const filhos = (p, k) => p.evaluate(k => [...document.querySelectorAll(`#lt-nav .lt-sec[data-k="${k}"] .n-filhos a`)].map(x => x.firstChild.textContent.trim()), k);
const paineis = async p => { await ir(p, '#/admin/config', 1200); return p.evaluate(() => [...document.querySelectorAll('#main .adm-config a')].map(x => x.innerText.trim().split('\n')[0])); };
const rpcs = (p, nome) => p.evaluate(n => (window.__rpcs || []).filter(x => x.nome === n).map(x => x.p), nome);

/* ---------- 1: liderança ---------- */
console.log('Liderança');
{
  const { ctx, p, erros } = await abrir({ stub: stubDe('lideranca') });
  confere('o papel aparece no menu', (await p.textContent('#u-papel')).trim() === 'Liderança');
  const adm = await paineis(p);
  confere('Configurações: avisos, links, e-mails e site, e mais nada',
    ['Quadro de avisos', 'Links úteis', 'E-mails', 'Site institucional'].every(x => adm.includes(x)) && adm.length === 4, adm);
  confere('Relatórios está no menu, em Gestão', (await filhos(p, 'gestao')).includes('Relatórios'), await filhos(p, 'gestao'));
  confere('e não contas, grupos, solicitações, ouvidoria, catálogo de acessos',
    !['Contas', 'Sistemas', 'Grupos', 'Registro', 'Solicitações', 'Ouvidoria', 'Importar planilha'].some(x => adm.includes(x)), adm);
  confere('Pessoas tem o que é de quem gere: entradas e saídas', (await filhos(p, 'pessoas')).includes('Entradas e saídas'), await filhos(p, 'pessoas'));
  confere('e a Seleção aparece, em Gestão', (await filhos(p, 'gestao')).includes('Seleção'), await filhos(p, 'gestao'));
  await ir(p, '#/pessoas/11', 1500);
  confere('a ficha firma o endereço, sem ficar trocando de um para o outro', await p.evaluate(async () => { let n = 0; const f = () => n++; addEventListener('hashchange', f); await new Promise(r => setTimeout(r, 400)); removeEventListener('hashchange', f); return n; }) === 0);
  const abas = await p.evaluate(() => [...document.querySelectorAll('#main nav[aria-label="Ficha"] a')].map(a => a.textContent.trim()));
  confere('a ficha abre, com dados pessoais e avaliações', abas.some(a => /Dados pessoais/.test(a)) && abas.some(a => /Avaliações/.test(a)), abas);
  confere('sem a aba de ocorrências', !abas.some(a => /Ocorrências/.test(a)), abas);
  await p.locator('#main nav[aria-label="Ficha"] a', { hasText:'Dados pessoais' }).click({ timeout:4000 }).catch(() => confere('a aba Dados pessoais está ao alcance', false)); await p.waitForTimeout(500);
  const grupos = await p.evaluate(() => [...document.querySelectorAll('#ficha-body .pess-grupo')].map(h => h.textContent));
  confere('a aba Dados pessoais mostra tudo o que o recadastro grava, em grupos', grupos.join('|') === 'Identificação|Contato e endereço|Vínculo acadêmico|Perfil'
    || (await p.locator('#ficha-body .n-vazio').count()) === 1, grupos);
  confere('e sem editar a ficha', await p.locator('#main button:has-text("Editar dados")').count() === 0);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 2: conta bloqueada ---------- */
console.log('\nConta bloqueada');
{
  /* desde a 3.0.0 quem diz é a entrada única: o portal deixa anotado como estava ao sair da tela */
  const comSaida = stubAdmin + `;(() => { const criar = supabase.createClient; supabase.createClient = (...a) => { const c = criar(...a), sair = c.auth.signOut;
    c.auth.signOut = o => { window.__saiu = o?.scope || 'global'; return sair(o); }; return c; }; })();
    addEventListener('pagehide', () => sessionStorage.setItem('__portal', JSON.stringify({ fechado:document.getElementById('app').hidden, perfil:!!state.perfil,
      saiu:window.__saiu || null, pedidos:(window.__rpcs || []).filter(x => x.nome === 'contas_papeis').length })));`;
  const { ctx, p, erros } = await abrir({ stub:comSaida, teste:{ bloqueada:true }, casca:false });
  await p.waitForURL(/auth\/entrar/); await p.waitForSelector('#passo form');
  const portal = await p.evaluate(() => JSON.parse(sessionStorage.getItem('__portal')));
  confere('o portal não abre', portal?.fechado === true, portal);
  confere('a sessão termina, só neste aparelho', portal?.saiu === 'local', portal);
  confere('a entrada diz "Acesso encerrado"', /Acesso encerrado: a conta é de uma pessoa sem vínculo ativo/.test(await p.textContent('#passo')),
    await p.textContent('#passo'));
  confere('e nada do portal foi pedido', portal?.pedidos === 0 && !portal.perfil, portal);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 3: sem a 2.18.0 no banco ---------- */
console.log('\nSem a 2.18.0');
{
  const { ctx, p, erros } = await abrir({ stub: stubDe('pessoal'), teste:{ v218:'falta' } });
  confere('vale o papel da conta', JSON.stringify(await p.evaluate(() => state.perfil.papeis)) === '["pessoal","leitura"]',
    await p.evaluate(() => state.perfil.papeis));
  confere('e as Configurações são as de sempre, com Contas, Ouvidoria e Importar', ((l) => ['Contas', 'Ouvidoria', 'Importar planilha'].every(x => l.includes(x)))(await paineis(p)), await paineis(p));
  /* sem a 2.18.0 a tabela grupo_papeis também não existe; o stub só apagava as funções */
  await p.evaluate(() => { const de = sb.from.bind(sb); sb.from = t => t === 'grupo_papeis' ? { select:async () => ({ data:null, error:{ message:'relation "public.grupo_papeis" does not exist' } }) } : de(t); });
  await ir(p, '#/diretorio/grupos/DEP/config', 1500);
  confere('Grupos sem a seção do papel', await p.locator('#gr-papel').count() === 0 && !/Papel no portal/.test(await p.textContent('#gr-detalhe')));
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

/* ---------- 4: Diretório Ativo › Grupos (era Administração › Grupos) ---------- */
console.log('\nGrupos');
{
  const { ctx, p, erros } = await abrir({ hash:'#/diretorio/grupos/DEP/config' });
  await p.waitForSelector('#gr-papel', { timeout:9000 }).catch(() => {});
  confere('o grupo mostra o papel (Depto de Pessoal: pessoal)', await p.inputValue('#gr-papel').catch(() => null) === 'pessoal'
    && /Depto\. de Pessoal/.test(await p.textContent('#gr-detalhe')));
  await ir(p, '#/diretorio/grupos/ORT/config', 1200);
  await p.selectOption('#gr-papel', 'lideranca'); await p.waitForTimeout(400);
  confere('atribuir papel a um grupo com gente pede confirmação', await p.locator('dialog[open]:has-text("Atribuir o papel")').count() === 1);
  await p.click('dialog[open] button:has-text("Atribuir papel")'); await p.waitForTimeout(800);
  const def = (await rpcs(p, 'grupo_papel_definir')).at(-1);
  confere('admin define o papel', def?.grupo_id === 1 && def?.papel === 'lideranca', def);
  confere('e a tela mostra', await p.inputValue('#gr-papel') === 'lideranca');
  await p.selectOption('#gr-papel', ''); await p.waitForTimeout(800);
  confere('e tira', (await rpcs(p, 'grupo_papel_definir')).at(-1)?.papel === null);
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}
{
  const { ctx, p } = await abrir({ hash:'#/diretorio/grupos/DEP/config', stub: stubDe('pessoal') });
  confere('pessoal vê o papel, sem mudar', await p.locator('#gr-papel').count() === 0
    && /Depto\. de Pessoal/.test(await p.textContent('#gr-detalhe')));
  await ctx.close();
}

/* ---------- 5: Acessos › Contas (era Administração › Contas) ---------- */
console.log('\nContas');
{
  const { ctx, p, erros } = await abrir({ hash:'#/admin/contas' });
  await p.waitForTimeout(800);
  confere('o endereço antigo leva a Acessos › Contas', await p.evaluate(() => location.hash) === '#/acessos/contas');
  /* 3.0.0: uma coluna Papel, com o papel que vale e de onde ele vem; o da conta muda na folha de cada uma */
  const l = await p.evaluate(() => [...document.querySelectorAll('.acs-papel')].map(x => [x.firstChild.textContent.trim(), x.querySelector('small')?.textContent.trim()]));
  confere('a tabela tem o papel que vale, e cada um diz de onde vem', l.length > 0 && l.every(([papel, via]) => papel && via), l);
  await p.evaluate(() => acsAbrirConta(acsC.contas[0].conta)); await p.waitForSelector('#acs-pf-p');
  confere('o próprio papel não se muda', await p.locator('#acs-pf-p').isDisabled());
  const ops = await p.evaluate(() => [...(document.querySelector('#acs-pf-p')?.options || [])].map(o => o.value));
  confere('o papel na conta é só admin ou consulta', JSON.stringify([...ops].sort()) === '["admin","leitura"]', ops);
  confere('a origem aparece ("na conta")', /na conta/.test(await p.evaluate(() => document.body.innerText)));
  confere('sem erro de página', erros.length === 0, erros);
  await ctx.close();
}

await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exitCode = falhas ? 1 : 0;
