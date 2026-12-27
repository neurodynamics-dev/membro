/* O NeuroQuiz (quiz/), com banco falso: a entrada, o PIN, o celular em cada
   fase, a TV em cada fase (sem rolagem, em 1920 e em 1280) e o editor da
   gestão. O banco de verdade tem os seus testes em db/testes/2.29.0 e 2.30.0.
   QUIZ_CAPTURAS=<pasta> guarda as telas. Servir a raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' }), FOTOS = process.env.QUIZ_CAPTURAS;
if (FOTOS) mkdirSync(FOTOS, { recursive:true });
let falhas = 0, checks = 0;
const confere = (nome, ok, d) => { checks++; console.log(`${ok ? '  ok ' : 'FALHA'}  ${nome}${ok || d === undefined ? '' : ' → ' + JSON.stringify(d)}`); if (!ok) falhas++; };

const STUB = `(() => {
  const B = window.__b = Object.assign({ sessao:true, jogar:true, gerir:true, fase:'lobby', seq:1, chamadas:[], abre:-9000, prazo:8000 }, window.__b || {});
  const iso = d => new Date(Date.now() + d).toISOString();
  const gente = [['Ana', 2, 4210], ['Bruno', 1, 5630], ['Carla', 3, 3980], ['Diego', 4, 2100]].map(([curto, posicao, pontos], i) => ({ curto, nome:curto + ' Tavares', posicao, pontos, posicao_anterior:posicao + (i === 0 ? 1 : 0) }));
  const perg = () => ({ id:'q1', ordem:3, tipo:B.tipo || 'classica', texto:'Qual laboratório recebe a equipe toda semana?', tempo_s:8, pontos:1000, n_alt:4, mensagem:'Pessoal, alguém deixou o…', autor:{ curto:'Bruno' },
    alternativas:['LABBIO', 'Biblioteca central', 'Auditório da reitoria', 'Sala de estudos'].map((texto, letra) => ({ letra, texto })) });
  const sessao = () => ({ id:7, pin:'482913', titulo:'NeuroQuiz de integração', fase:B.fase, seq:B.seq, rodada:B.fase === 'lobby' ? 0 : 3, total:12, iniciada_em:iso(B.abre), prazo:iso(B.abre + B.prazo), liberada_em:iso(B.abre - 5000), mudou_em:iso(-1000), intervalo_s:300, placar_cada:3 });
  const perguntas = () => [
    { id:'a', tipo:'classica', texto:'Qual laboratório recebe a equipe toda semana?', tempo_s:8, pontos:1000, ativa:true, alternativas:[{ letra:0, texto:'LABBIO', correta:true }, { letra:1, texto:'Biblioteca central' }], problemas:[] },
    { id:'b', tipo:'quem', texto:'Quem cuida do patrimônio?', tempo_s:10, pontos:2000, ativa:false, alternativas:[{ letra:0, membro:{ curto:'Ana', registro:4 }, registro:4, correta:true }, { letra:1 }], problemas:['quem_sem_membro'] }];
  const F = { quiz_pode_jogar:() => B.jogar, quiz_pode_gerir:() => B.gerir, quiz_relogio:() => ({ agora:iso(0) }),
    quiz_entrar:a => a.p_pin === '482913' ? F.quiz_estado() : { status:'pin_invalido' },
    quiz_estado:() => ({ status:'ok', agora:iso(0), sessao:sessao(), pergunta:perg(), minha:B.minha || null, corretas:B.fase === 'revelacao' ? [0] : null, eu:{ ...gente[0], acertos:2, sequencia:2 }, atras_de:{ curto:'Bruno', diferenca:1420 } }),
    quiz_responder:a => { B.minha = { letra:a.p_letra, correta:a.p_letra === 0, pontos:a.p_letra === 0 ? 870 : 0 }; return { status:'ok', letra:a.p_letra }; },
    quiz_tv:() => ({ status:'ok', agora:iso(0), sessao:sessao(), pergunta:perg(), jogadores_n:4, ativos_n:4, respostas_n:2, jogadores:gente, corretas:[0], contagem:[2, 1, 0, 1], placar:[...gente].sort((a, b) => a.posicao - b.posicao) }),
    quiz_avancar:() => F.quiz_tv(), quiz_perguntas_lista:() => ({ perguntas:B.vazio ? [] : perguntas() }), quiz_membros:() => ({ membros:[{ registro:4, nome:'Ana Figueiredo', curto:'Ana', ativo:true }] }),
    quiz_sessoes_lista:() => ({ sessoes:[{ id:7, titulo:'NeuroQuiz de integração', pin:'482913', fase:'lobby', total:12, jogadores_n:4, criada_em:iso(-6e5), criada_por_nome:'Ana Figueiredo' }, { id:6, titulo:'Quiz de abril', pin:'102938', fase:'fim', rodada:10, total:10, jogadores_n:1, criada_em:iso(-6e8) }] }),
    quiz_sessao_criar:() => ({ status:'ok', id:7 }), quiz_pergunta_salvar:() => ({ status:'ok', problemas:[] }) };
  window.supabase = { createClient:() => ({ auth:{ getSession:async () => ({ data:{ session:B.sessao ? { user:{ id:'u1', email:'ana@exemplo.dev' } } : null } }), onAuthStateChange:() => ({ data:{ subscription:{ unsubscribe(){} } } }),
      signInWithPassword:async ({ password }) => { if (password !== 'certa') return { error:{ message:'invalid' } }; B.sessao = true; return { error:null }; }, signOut:async () => { B.sessao = false; }, resetPasswordForEmail:async () => ({}) },
    channel:() => { const c = { on:() => c, subscribe:f => { setTimeout(() => f && f('SUBSCRIBED'), 20); return c; } }; return c; }, removeChannel(){},
    rpc:async (n, a) => { B.chamadas.push([n, a]); if (B.cai) return { data:null, error:{ message:'Failed to fetch' } }; return { data:F[n] ? F[n](a || {}) : { status:'ok' }, error:null }; } }) };
})();`;
async function abrir(hash = '', b = {}, vp = { width:390, height:844 }, nome){
  const cel = vp.width < 500, ctx = await nav.newContext({ viewport:vp, hasTouch:cel, isMobile:cel, reducedMotion:'reduce', timezoneId:'America/Sao_Paulo', locale:'pt-BR' }), p = await ctx.newPage(), erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await p.route(/supabase-js.*\.js/, r => r.fulfill({ contentType:'text/javascript', body:STUB }));
  await p.addInitScript(x => { window.__b = x; }, b);
  await p.goto('http://localhost:8765/quiz/' + hash, { waitUntil:'load' }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
  const foto = async n => { if (FOTOS) await p.screenshot({ path:`${FOTOS}/quiz-${n}-${vp.width}.png` }); };
  if (nome) await foto(nome);
  return { p, erros, foto, texto:() => p.locator('#app').innerText(), fim:async () => {
    confere(`${nome || hash || 'entrada'} ${vp.width}: sem rolagem lateral nem erro de página`, !erros.length && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), erros); await ctx.close(); } };
}
try {
  console.log('A entrada');
  { const t = await abrir('', { sessao:false }, undefined, 'entrar');
    confere('sem sessão, pede a conta', await t.p.locator('#l-email').isVisible() && await t.p.locator('h1').innerText() === 'Entrar');
    await t.p.fill('#l-email', 'ana@exemplo.dev'); await t.p.fill('#l-senha', 'errada'); await t.p.click('#l-btn');
    await t.p.waitForFunction(() => document.querySelector('#l-msg').textContent);
    confere('senha errada: o erro no formulário', await t.p.locator('#l-msg').innerText() === 'E-mail ou senha incorretos.');
    await t.p.fill('#l-senha', 'certa'); await t.p.click('#l-btn'); await t.p.locator('#pin').waitFor();
    confere('entrando, pede o PIN', await t.p.locator('h1').innerText() === 'Entrar na partida'); await t.foto('pin');
    await t.p.fill('#pin', '111222'); await t.p.getByRole('button', { name:'Entrar', exact:true }).click();
    await t.p.locator('.nq-msg.ruim').waitFor();
    confere('PIN sem partida: diz onde conferir', /Nenhuma partida com este PIN/.test(await t.p.locator('.nq-msg').innerText())); await t.fim(); }
  { const t = await abrir('', { jogar:false }, undefined, 'sem-acesso'); confere('conta que não participa', /Conta sem acesso/.test(await t.texto())); await t.fim(); }
  { const t = await abrir('#editor', { gerir:false }); confere('o editor é da gestão', /Tela da gestão/.test(await t.texto()) && await t.p.evaluate(() => !window.__b.chamadas.some(c => c[0] === 'quiz_perguntas_lista'))); await t.fim(); }

  console.log('O celular');
  { const t = await abrir('#482913', {}, undefined, 'cel-lobby'); confere('na partida, com o nome e os pontos', /Na partida/.test(await t.texto()) && /Ana/.test(await t.texto()) && /482 913/.test(await t.texto())); await t.fim(); }
  { const t = await abrir('#482913', { fase:'pergunta', abre:-1000 }, undefined, 'cel-pergunta');
    const bts = await t.p.locator('.cel-bt').evaluateAll(l => l.map(b => [b.getAttribute('aria-label'), b.getBoundingClientRect().height]));
    confere('quatro alternativas, por cor, forma e letra, em alvos grandes', bts.length === 4 && bts[0][0] === 'A, quadrado' && bts.every(b => b[1] >= 120), bts);
    await t.p.locator('.cel-bt').first().click(); await t.p.waitForTimeout(400);
    confere('responde uma vez, com a letra e a rodada', await t.p.evaluate(() => { const c = window.__b.chamadas.filter(c => c[0] === 'quiz_responder'); return c.length === 1 && c[0][1].p_letra === 0 && c[0][1].p_rodada === 3; }) && /Resposta enviada/.test(await t.texto()));
    await t.foto('cel-enviada'); await t.fim(); }
  { const t = await abrir('#482913', { fase:'revelacao', minha:{ letra:0, correta:true, pontos:870 } }, undefined, 'cel-certa'); confere('a resposta certa e os pontos', /Resposta certa/.test(await t.texto()) && /\+870/.test(await t.texto())); await t.fim(); }
  { const t = await abrir('#482913', { fase:'revelacao', minha:{ letra:2, correta:false, pontos:0 } }, undefined, 'cel-errada'); confere('a resposta errada e a posição', /Resposta errada/.test(await t.texto()) && /1420 pontos atrás de Bruno/.test(await t.texto())); await t.fim(); }
  { const t = await abrir('#482913', { fase:'fim' }, undefined, 'cel-fim'); confere('o fim, com a posição', /No pódio/.test(await t.texto())); await t.fim(); }

  console.log('A TV');
  for (const vp of [{ width:1920, height:1080 }, { width:1280, height:720 }]){
    const cabe = t => t.p.evaluate(() => { const c = document.querySelector('.tv-corpo'); return c.scrollHeight <= c.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight; });
    for (const [nome, b, achar] of [['tv-lobby', {}, /482 913/], ['tv-leitura', { fase:'pergunta', abre:4000 }, /Pergunta 3 de 12/], ['tv-pergunta', { fase:'pergunta', abre:-1000 }, /Biblioteca central/], ['tv-mensagem', { fase:'pergunta', abre:-1000, tipo:'whatsapp' }, /Complete a mensagem de Bruno/],
      ['tv-revelacao', { fase:'revelacao' }, /LABBIO/], ['tv-placar', { fase:'placar' }, /Placar[\s\S]*Bruno/]]){
      const t = await abrir('#tv/7', b, vp, nome); confere(`${nome} ${vp.width}: o conteúdo, sem rolagem`, achar.test(await t.texto()) && await cabe(t), (await t.texto()).slice(0, 80)); await t.fim(); }
  }
  { const t = await abrir('#tv/7', { fase:'fim' }, { width:1920, height:1080 }); await t.p.keyboard.press('Space'); await t.p.waitForTimeout(700); await t.foto('tv-podio');
    confere('o pódio: espaço pula para o fim da animação, sem pedir outro passo', await t.p.locator('.degrau.on').count() === 3 && await t.p.evaluate(() => !window.__b.chamadas.some(c => c[0] === 'quiz_avancar'))); await t.fim(); }
  { const t = await abrir('#tv/7', {}, { width:1920, height:1080 }); await t.p.keyboard.press('Space'); await t.p.waitForTimeout(200);
    confere('espaço avança com o passo que a TV estava vendo', await t.p.evaluate(() => window.__b.chamadas.some(c => c[0] === 'quiz_avancar' && c[1].p_seq === 1))); await t.fim(); }

  console.log('O editor');
  for (const vp of [{ width:1440, height:900 }, { width:390, height:844 }]){
    const t = await abrir('#editor', {}, vp, 'editor');
    confere('as perguntas, com o que falta corrigir', await t.p.locator('.ed-q').count() === 2 && /Alternativa sem membro/.test(await t.texto()) && /2 perguntas, 1 ativa,/.test(await t.texto()));
    await t.p.getByRole('button', { name:'Nova pergunta' }).click(); await t.p.locator('#fq').waitFor(); await t.foto('editor-pergunta');
    await t.p.fill('#fq-texto', 'Onde fica o LABBIO?'); await t.p.fill('[data-txt="0"]', 'Na Escola de Engenharia'); await t.p.fill('[data-txt="1"]', 'Na reitoria');
    await t.p.locator('[data-tira="3"]').click(); await t.p.locator('[data-tira="2"]').click();
    confere('tirar alternativa mantém o que já foi escrito', await t.p.inputValue('#fq-texto') === 'Onde fica o LABBIO?' && await t.p.locator('[data-txt]').count() === 2);
    await t.p.getByRole('button', { name:'Salvar' }).click(); await t.p.waitForTimeout(300);
    confere('salvar envia a pergunta inteira e fecha', await t.p.evaluate(() => { const c = window.__b.chamadas.find(c => c[0] === 'quiz_pergunta_salvar'); return c && c[1].p.texto === 'Onde fica o LABBIO?' && c[1].p.alternativas.length === 2 && c[1].p.alternativas[0].correta === true; }) && await t.p.locator('dialog').count() === 0);
    await t.p.getByRole('button', { name:'Ações da pergunta 1' }).click(); await t.p.getByRole('menuitem', { name:'Excluir' }).click();
    confere('excluir pergunta antes', await t.p.getByRole('button', { name:'Excluir', exact:true }).isVisible() && await t.p.evaluate(() => !window.__b.chamadas.some(c => c[0] === 'quiz_pergunta_excluir')));
    await t.p.getByRole('button', { name:'Excluir', exact:true }).click(); await t.p.waitForTimeout(200);
    confere('e só depois exclui', await t.p.evaluate(() => window.__b.chamadas.some(c => c[0] === 'quiz_pergunta_excluir' && c[1].p_id === 'a')));
    await t.p.getByRole('button', { name:'Partidas' }).click(); await t.p.locator('.sess').first().waitFor(); await t.foto('editor-partidas');
    confere('as partidas: a aberta vai para a TV, a encerrada para o pódio', /PIN 482 913/.test(await t.texto()) && await t.p.getByRole('link', { name:'Abrir na TV' }).count() === 1 && await t.p.getByRole('link', { name:'Ver pódio' }).count() === 1);
    await t.p.getByRole('button', { name:'Nova partida' }).click(); await t.p.locator('#fp').waitFor(); await t.foto('editor-partida');
    await t.p.locator('#fp-placar [data-v="5"]').click(); await t.p.getByRole('button', { name:'Abrir na TV' }).click(); await t.p.locator('.tv').waitFor();
    confere('criar a partida leva as escolhas e abre a TV', await t.p.evaluate(() => { const c = window.__b.chamadas.find(c => c[0] === 'quiz_sessao_criar')[1].p; return c.placar_cada === 5 && c.leitura_s === 5 && c.intervalo_s === 5 && c.aleatoria === true && c.texto_no_celular === false; }) && await t.p.evaluate(() => location.hash) === '#tv/7');
    await t.fim(); }
} finally { await nav.close(); }
console.log(falhas ? `\n${falhas} falha(s) em ${checks} verificações.` : `\nTudo certo. ${checks} verificações passaram.`); process.exitCode = falhas ? 1 : 0;
