/* O que sai do SOMA não muda quando a tela muda. Compara, byte a byte, o que
   se exporta ou envia com o de um commit de referência:
     as peças do criador (todo modelo, leiaute, tema, tamanho e opção de
       estilo, com e sem foto), pelo mesmo caminho do botão Baixar;
     o e-mail da equipe (todo remetente e tema) e as pílulas prontas;
     a assinatura de e-mail, completa e de resposta.
   Uso: node testes/pecas-iguais.mjs            compara com o HEAD
        REF=05894f4 node testes/pecas-iguais.mjs  com outro commit
   Rode com o portal servido da raiz: python3 -m http.server 8765 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const RAIZ = new URL('..', import.meta.url).pathname, REF = process.env.REF || 'HEAD';
const doGit = f => execFileSync('git', ['-C', RAIZ, 'show', `${REF}:${f}`], { encoding:'utf8', maxBuffer: 32e6 });
const stub = readFileSync(new URL('./stub-supabase.js', import.meta.url), 'utf8');
const nav = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });

async function gerar(antes){
  const p = await nav.newPage({ viewport:{ width:1440, height:900 } });
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route(/supabase-js[@-]|^https?:\/\/(?!localhost)/, r => /supabase-js[@-]/.test(r.request().url())
    ? r.fulfill({ contentType:'application/javascript', body:stub }) : r.abort());
  if (antes) for (const m of ['criador', 'mailer', 'marca']){
    const corpo = doGit(`mod-${m}.js`);
    await p.route(new RegExp(`/mod-${m}\\.js`), r => r.fulfill({ contentType:'application/javascript', body:corpo }));
  }
  await p.goto('http://localhost:8765/index.html#/', { waitUntil:'domcontentloaded' });
  await p.waitForSelector('#topo:not([hidden])');
  const r = await p.evaluate(async () => {
    for (const m of ['criador', 'mailer', 'marca']) await carregarModulo(m);
    await Promise.all([crCarregarMarcas(), crFontes()]);
    const hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
    const texto = t => hex(new TextEncoder().encode(t));
    const saida = {};
    /* uma foto desenhada aqui, igual nas duas rodadas */
    const foto = document.createElement('canvas'); foto.width = 900; foto.height = 1200;
    const x = foto.getContext('2d'); for (let i = 0; i < 24; i++){ x.fillStyle = `hsl(${i * 15},45%,${30 + i * 2}%)`; x.fillRect(0, i * 50, 900 - i * 9, 50); }
    const img = await crCarregaImg(foto.toDataURL('image/png'));
    criador.imgs = { a:{ img, origem:'upload', credito:'Lucas Andrade / Unsplash' }, b:{ img, origem:'upload', credito:'' } };
    const comFotos = peca => { peca.laminas.forEach(l => (CR_LAYOUTS[l.layout].fotos || []).forEach(([k, , modos], n) => {
      const modo = modos.find(m => m !== 'nenhuma'); if (modo) l.fotos[k] = { ref: n ? 'b' : 'a', modo, x:40, y:60, zoom:1.2 }; })); return peca; };
    const guarda = async (nome, peca, i, k) => { const a = await crArquivo(peca, i, k);
      saida['peça ' + nome] = `${a.w}x${a.h}.${a.ext} ${await hex(await a.blob.arrayBuffer())}`; };
    for (const m of Object.keys(CR_MODELOS)){
      const seco = crPecaNova(m), cheio = comFotos(crPecaNova(m));
      for (let i = 0; i < seco.laminas.length; i++) await guarda(`${m} ${i + 1}, sem foto`, seco, i, i ? .5 : 4 / 3);
      await guarda(`${m} 1, com foto`, cheio, 0, .75);
    }
    const exemplo = { olho:'Olho', titulo:'Um título com *destaque*\nem duas linhas', sub:'O apoio da peça', corpo:'Um parágrafo que explica o ponto da lâmina.',
      itens:'Primeiro: o que fazer\nSegundo: o que vem depois', valor:'42', autor:'Beatriz Lacerda', cargo:'Engenheira', data:'2026-10-02', hora:'14h', local:'LABBIO',
      cta:'Saiba mais', veiculo:'Jornal', tipo:'video', parceiro:'Parceiro', site:'neurodynamics.dev', revista:'Periódico', autores:'Andrade, L.', ano:'2026', doi:'10.0/x', selo:'Novo' };
    const uma = (layout, tamanho, estilo, comFoto) => { const p = crPecaNova('livre', tamanho); p.tamanho = tamanho; Object.assign(p.estilo, estilo);
      p.laminas = [crL(layout, { ...exemplo }, {}), crL('texto', { ...exemplo }, {})]; return comFoto ? comFotos(p) : p; };
    for (const l of Object.keys(CR_LAYOUTS)) for (const f of [false, true]) await guarda(`leiaute ${l}${f ? ', com foto' : ''}`, uma(l, 'feed', {}, f), 0, .5);
    for (const t of Object.keys(CR_TEMAS)) for (const l of ['faixa', 'lista', 'capa']) await guarda(`tema ${t}, ${l}`, uma(l, 'feed', { tema:t }, l === 'capa'), 0, .4);
    for (const t of Object.keys(CR_TAMANHOS)) await guarda(`tamanho ${t}`, uma('capa', t, {}, true), 0, .5);
    const opcoes = [...Object.keys(CR_ACENTOS).map(v => ({ acento:v })), { acentoLivre:'#AA3377' }, ...Object.keys(CR_DECORACOES).map(v => ({ decoracao:v })),
      ...Object.keys(CR_DESTAQUES).map(v => ({ destaque:v })), ...Object.keys(CR_FILTROS).map(v => ({ filtro:v })), { grade:true }, { cortes:true }, { alinhar:'centro' }, { escala:1.3 }, { caixaAlta:true },
      ...['topo', 'topo-centro', 'rodape', 'nenhum'].map(v => ({ logo:v })), { logoTam:1.6 }, { labbio:true }, { rodape:'@neurodynamics' }, { contador:false }, { escurecer:20 },
      { formatoArquivo:'png' }, { formatoArquivo:'jpg' }];
    for (const o of opcoes) await guarda('estilo ' + JSON.stringify(o), uma('capa', 'feed', o, 'filtro' in o || 'escurecer' in o), 0, .4);
    for (const b of Object.keys(CR_BARRAS)) await guarda('barra ' + b, uma('barra', 'video', { barra:b }), 0, .5);
    criador.titulo = 'Uma peça: teste'; criador.peca = crPecaNova('dicas');
    saida['nome do arquivo'] = crNomeArquivo(1, { w:1440, h:1800, ext:'png' });
    saida['contrato da importação'] = await texto(crREADME());
    /* o e-mail */
    const quando = '2026-10-02';
    for (const r of REMETENTES_MAILER) for (const t of Object.keys(THEMES_MAILER)){
      const cfg = mlCfg({ ...mlPadrao(), remetente:r.k, tema:t, titulo:'Um título', assunto:'Assunto', preheader:'Prévia', chamada:'A chamada', corpo:'Olá, {nome}.\n\nUm parágrafo com **negrito** e https://neurodynamics.dev.',
        ctaLabel:'Abrir', ctaUrl:'https://membro.neurodynamics.dev' });
      saida[`e-mail ${r.k}, ${t}`] = await texto(mlPersonalizar(construirMailerHTML(cfg), 'Lucas') + '\n' + mlTexto(cfg));
    }
    const { data } = await sb.from('email_roteiros').select('*');
    for (const rt of data || []){ const m = mlMontarRoteiro(rt, quando); saida['pílula ' + rt.id] = await texto(JSON.stringify(m)); }
    /* a assinatura */
    const pessoa = { nome:'Renata Brandão', cargo:'Engenheira, Órtese', email:'renata@exemplo.org', telefone:'31 90000-0000', pronomes:'ela/dela' };
    for (const [k, p] of [['completa', pessoa], ['sem contato', { ...pessoa, email:'', telefone:'', pronomes:'' }]]){
      saida[`assinatura ${k}`] = await texto(sigEmail(p)); saida[`assinatura de resposta ${k}`] = await texto(sigReply(p)); }
    return saida;
  });
  await p.close();
  return { r, erros };
}
const [a, b] = [await gerar(true), await gerar(false)];
await nav.close();
const nomes = [...new Set([...Object.keys(a.r), ...Object.keys(b.r)])];
const mudou = nomes.filter(n => a.r[n] !== b.r[n]);
mudou.forEach(n => console.log(`FALHA  ${n}: ${a.r[n] || 'não existia'} → ${b.r[n] || 'sumiu'}`));
[...a.erros, ...b.erros].forEach(e => console.log('ERRO  ' + e));
const de = r => nomes.filter(n => n.startsWith(r)).length;
console.log(`${nomes.length - mudou.length} de ${nomes.length} saídas iguais às de ${REF}: ${de('peça')} peças, ${de('e-mail')} e-mails, ${de('pílula')} pílulas, ${de('assinatura')} assinaturas.`);
process.exit(mudou.length || a.erros.length || b.erros.length || !de('peça') || !de('e-mail') ? 1 : 0);
