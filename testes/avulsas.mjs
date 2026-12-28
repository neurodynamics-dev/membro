/* As páginas que abrem de um e-mail, sem login (rsvp.html e descadastrar.html),
   e o endereço antigo do painel (admin.html). Sem banco: a API é respondida aqui.
   Confere, com asserção:
     convite      ?r= responde na hora, com o token e a resposta; sem ?r= só lê;
                  trocar de resposta; evento cancelado não pergunta; token que não
                  existe; sem rede, diz o que fazer;
     descadastro  só chama o banco depois do botão; link sem token não tem botão;
                  a falha deixa tentar de novo;
     painel       leva para #/admin;
     celular      sem rolagem lateral, alvo de 44 px, e nada baixado de fora.
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });
const T = '11111111-2222-4333-8444-555555555555', B = 'http://localhost:8765/';
let falhas = 0;
const confere = (nome, ok, detalhe) => { console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || detalhe === undefined ? '' : '  → ' + JSON.stringify(detalhe)}`); if (!ok) falhas++; };
const EV = { status:'ok', titulo:'Reunião geral de julho', quando:'quinta, 16 de julho, às 19h', local:'Sala 1012, Escola de Engenharia', meet_url:'https://meet.google.com/abc-defg-hij',
  organizador:'Ana Figueiredo', nome:'Bruno Tavares', membro:true, evento_id:'e1', resposta:null };
async function abrir(url, responde){
  const ctx = await nav.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true }), p = await ctx.newPage(), erros = [], pedidos = [], fora = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/^https?:\/\/(?!localhost)/, r => {
    const u = r.request().url(); if (!/\/rest\/v1\/rpc\//.test(u)){ fora.push(u); return r.abort(); }
    const corpo = JSON.parse(r.request().postData()); pedidos.push({ fn:u.split('/').pop(), corpo });
    const d = responde(corpo, pedidos.length); return d === null ? r.abort() : r.fulfill({ status:d.http || 200, contentType:'application/json', body:JSON.stringify(d) });
  });
  await p.goto(B + url, { waitUntil:'load' }); await p.waitForTimeout(350);
  return { ctx, p, erros, pedidos, fora, tx:() => p.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, ' ')) };
}
async function celular(t, nome){
  confere(`${nome}: sem rolagem lateral`, await t.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const baixos = await t.p.evaluate(() => [...document.querySelectorAll('main button, main a.btn, .av-pe a')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 44).map(b => b.textContent));
  confere(`${nome}: alvo de 44 px`, !baixos.length, baixos);
  confere(`${nome}: nada baixado de fora e nenhum erro`, !t.fora.length && !t.erros.length, [t.fora, t.erros]);
  await t.ctx.close();
}
const resposta = c => ({ ...EV, resposta:c.p_resposta });

{
  console.log('\nConvite');
  let t = await abrir(`rsvp.html?t=${T}&r=vou`, resposta);
  confere('o botão do e-mail responde na hora', JSON.stringify(t.pedidos) === JSON.stringify([{ fn:'agenda_rsvp_token', corpo:{ p_token:T, p_resposta:'vou' } }]), t.pedidos);
  confere('e diz a resposta, o evento e quem', /Reunião geral de julho/.test(await t.tx()) && /Resposta registrada: Vou\./.test(await t.tx()) && /Resposta de Bruno Tavares/.test(await t.tx()), await t.tx());
  await t.p.click('[data-r=nao]'); await t.p.waitForTimeout(200);
  confere('trocar a resposta registra a nova', t.pedidos.at(-1).corpo.p_resposta === 'nao' && await t.p.getAttribute('[data-r=nao]', 'aria-pressed') === 'true' && await t.p.getAttribute('[data-r=vou]', 'aria-pressed') === 'false');
  confere('quem é da equipe tem o evento no SOMA', await t.p.getAttribute('.av-pe a', 'href') === 'https://membro.neurodynamics.dev/#/agenda/evento/e1');
  await celular(t, 'convite');

  t = await abrir(`rsvp.html?t=${T}`, resposta);
  confere('sem resposta no link, só lê', t.pedidos.length === 1 && t.pedidos[0].corpo.p_resposta === null && !/registrada/.test(await t.tx()) && await t.p.locator('.av-resp [aria-pressed=true]').count() === 0);
  await t.ctx.close();
  t = await abrir(`rsvp.html?t=${T}&r=vou`, () => ({ ...EV, status:'cancelado' }));
  confere('evento cancelado não pergunta', /Evento cancelado/.test(await t.tx()) && await t.p.locator('.av-resp').count() === 0);
  await t.ctx.close();
  t = await abrir(`rsvp.html?t=${T}`, () => ({ status:'nao_encontrado' }));
  confere('token que não existe', /Convite não encontrado/.test(await t.tx())); await t.ctx.close();
  t = await abrir('rsvp.html?t=x', resposta);
  confere('link incompleto não chama o banco', /Convite não encontrado/.test(await t.tx()) && !t.pedidos.length); await t.ctx.close();
  t = await abrir(`rsvp.html?t=${T}`, () => null);
  confere('sem rede, diz o que fazer', /Confira a conexão/.test(await t.tx()) && await t.p.locator('button:has-text("Tentar de novo")').count() === 1); await t.ctx.close();
  t = await abrir(`rsvp.html?t=${T}`, () => ({ ...EV, titulo:'<img src=x onerror=alert(1)>' }));
  confere('o nome do evento não vira HTML', await t.p.locator('main section img').count() === 0); await t.ctx.close();
}
{
  console.log('\nDescadastro');
  let t = await abrir(`descadastrar.html?t=${T}`, () => ({ status:'ok' }));
  confere('abrir o link não descadastra', !t.pedidos.length && await t.p.isVisible('#confirmar'));
  await t.p.click('#confirmar'); await t.p.waitForTimeout(250);
  confere('o botão descadastra, com o token', JSON.stringify(t.pedidos) === JSON.stringify([{ fn:'comunidade_descadastrar', corpo:{ p_token:T } }]), t.pedidos);
  confere('e a página diz que terminou', /Descadastro concluído/.test(await t.tx()) && await t.p.isHidden('#confirmar'));
  await celular(t, 'descadastro');
  t = await abrir(`descadastrar.html?t=${T}`, (c, n) => n === 1 ? { http:500 } : { status:'ok' });
  await t.p.click('#confirmar'); await t.p.waitForTimeout(250);
  confere('a falha diz o que fazer e deixa tentar de novo', /tente de novo/.test(await t.tx()) && await t.p.isEnabled('#confirmar'), await t.tx());
  await t.p.click('#confirmar'); await t.p.waitForTimeout(250); confere('e a segunda vez termina', /Descadastro concluído/.test(await t.tx())); await t.ctx.close();
  t = await abrir('descadastrar.html', () => ({}));
  confere('link sem token não tem botão', /Link inválido/.test(await t.tx()) && await t.p.isHidden('#confirmar')); await t.ctx.close();
}
{
  console.log('\nPainel antigo');
  const t = await abrir('admin.html', () => ({}));
  confere('o botão leva a #/admin', await t.p.getAttribute('main a.btn', 'href') === './#/admin');
  await celular(t, 'painel antigo');
  /* sem sessão, o portal manda para a entrada única com o endereço de volta: o que se confere é a passagem por #/admin */
  const u = await abrir('admin.html', () => ({})), por = []; u.p.on('framenavigated', f => { if (f === u.p.mainFrame()) por.push(f.url()); });
  await u.p.waitForURL(x => x.pathname !== '/admin.html', { timeout:6000 }).catch(() => {});
  confere('e a página vai sozinha', por[0] === B + '#/admin', por); await u.ctx.close();
}
await nav.close();
console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
