/* ============================================================
   TREINAMENTOS: O FORMATO DE TEXTO
   O que o agente escreve e o que o portal lê. Chega com a gestão e com
   o editor (TRE_PARTES, em mod-treinamentos.js).
     ---                              o cabeçalho: titulo, resumo,
     titulo: Agenda no SOMA           categoria, carga_horaria (min),
     carga_horaria: 45                nota_minima, validade_meses
     ---
     # Título do módulo               cada "# " abre um módulo
     corpo em Markdown…
     ## Links relacionados            - [título](link): descrição
     ## Verificação de conhecimento   1. Enunciado {multipla}
                                         - [x] certa   - [ ] errada
                                         - [V] / [F]   (verdadeiro ou falso)
                                         > explicação
   treLerTexto devolve { meta, conteudo, avisos } e nunca quebra: o
   que não entende vira aviso, para a pessoa ver antes de importar.
   ============================================================ */
const TRE_SECAO_LINKS = ['links relacionados', 'links', 'para saber mais', 'leituras', 'referencias', 'materiais'];
const TRE_SECAO_VERIF = ['verificacao de conhecimento', 'verificacao', 'verificacao do conhecimento', 'quiz',
  'questionario', 'perguntas', 'questoes', 'teste seus conhecimentos', 'avaliacao'];
function treMinutos(v){
  const t = norm(v).replace(/\s+/g, '');
  if (!t) return null;
  let m = t.match(/^(\d+)h(?:oras?)?(\d+)?(?:min)?$/);
  if (m) return (+m[1]) * 60 + (+m[2] || 0);
  m = t.match(/^(\d+)(?:min(?:utos?)?)?$/);
  return m ? +m[1] : null;
}
function treLerTexto(bruto, anteriores){
  const avisos = [];
  let txt = String(bruto || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
  /* agentes às vezes devolvem o arquivo inteiro dentro de ```markdown */
  const cercado = txt.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/i);
  if (cercado) txt = cercado[1].trim();
  const meta = {};
  const fm = txt.match(/^---\s*\n([\s\S]*?)\n---\s*(?:\n|$)/);
  if (fm){
    txt = txt.slice(fm[0].length);
    fm[1].split('\n').forEach(l => {
      const m = l.match(/^\s*([^:#]+?)\s*:\s*(.*?)\s*$/); if (!m) return;
      const k = norm(m[1]).replace(/\s+/g, '_'), v = m[2].replace(/^["']|["']$/g, '').trim();
      if (!v) return;
      if (['titulo', 'title', 'nome'].includes(k)) meta.titulo = v;
      else if (['resumo', 'descricao', 'objetivo', 'summary'].includes(k)) meta.resumo = v;
      else if (k === 'categoria') meta.categoria = v;
      else if (['carga_horaria', 'carga', 'duracao', 'tempo'].includes(k)){
        const n = treMinutos(v); if (n) meta.carga_horaria_min = n; else avisos.push(`Carga horária "${v}" não reconhecida: use minutos (45) ou horas (1h30).`); }
      else if (['nota_minima', 'nota', 'aprovacao'].includes(k)){
        const n = parseInt(v, 10); if (n >= 0 && n <= 100) meta.nota_minima = n; else avisos.push(`Nota mínima "${v}" fora de 0 a 100.`); }
      else if (['validade_meses', 'validade'].includes(k)){
        const a = norm(v).match(/^(\d+)\s*(anos?|meses|mes)?$/);
        if (a) meta.validade_meses = +a[1] * (/^ano/.test(a[2] || '') ? 12 : 1);
        else if (!/^(nao|sem|nenhuma|-)/.test(norm(v))) avisos.push(`Validade "${v}" não reconhecida: use meses (12).`); }
      else if (k === 'codigo') meta.codigo = v;
    });
  }
  const L = txt.split('\n');
  /* os módulos são os títulos de nível 1. Sem nenhum, mas com
     "## Módulo …", o nível 1 é o título do treinamento e os módulos
     estão um nível abaixo, o jeito que agentes às vezes escrevem. */
  const cercas = [];
  let dentro = false;
  L.forEach((l, k) => { if (/^\s*(```|~~~)/.test(l)) dentro = !dentro; cercas[k] = dentro || /^\s*(```|~~~)/.test(l); });
  const nivel = n => L.map((l, k) => !cercas[k] && new RegExp(`^#{${n}}\\s+\\S`).test(l) ? k : -1).filter(k => k >= 0);
  let marca = 1, cabecas = nivel(1);
  const h2mod = nivel(2).filter(k => /^##\s+m[oó]dulo\b/i.test(L[k]));
  if (cabecas.length <= 1 && h2mod.length >= 1){
    if (cabecas.length === 1 && !meta.titulo) meta.titulo = L[cabecas[0]].replace(/^#\s+/, '').trim();
    marca = 2; cabecas = h2mod;
  }
  if (!cabecas.length){
    avisos.push('Nenhum módulo: cada módulo começa com um título de nível 1 ("# Título do módulo").');
    return { meta, conteudo:{ modulos:[] }, avisos };
  }
  const antes = L.slice(0, cabecas[0]).join('\n').trim();
  if (antes && marca === 1) avisos.push('Havia texto antes do primeiro módulo; ele ficou de fora.');
  const usados = new Set();
  const modulos = cabecas.map((ini, n) => {
    const fim = cabecas[n + 1] ?? L.length;
    const titulo = L[ini].replace(/^#+\s+/, '').replace(/^m[oó]dulo\s*\d*\s*[—–:.-]\s*/i, '').trim();
    const corpo = L.slice(ini + 1, fim);
    const mod = treLerModulo(titulo, corpo, marca, n + 1, avisos);
    /* o id: o do módulo de mesmo título no rascunho (a volta do
       exportar/importar mantém o progresso), senão o título em slug */
    const velho = (anteriores || []).find(x => norm(x.titulo) === norm(titulo) && !usados.has(x.id));
    let id = velho?.id || 'm-' + (treSlug(titulo) || n + 1);
    while (usados.has(id)) id += '-' + (n + 1);
    usados.add(id);
    return { id, ...mod };
  });
  return { meta, conteudo:{ modulos }, avisos };
}
function treLerModulo(titulo, linhas, marca, n, avisos){
  const sub = '#'.repeat(marca + 1);
  const rx = new RegExp(`^${sub}\\s+(.+?)\\s*#*\\s*$`);
  const corpo = [], links = [], questoes = [];
  let secao = 'corpo', dentro = false;
  let q = null;
  const fechaQ = () => { if (q){ questoes.push(q); q = null; } };
  for (const l of linhas){
    if (/^\s*(```|~~~)/.test(l)) dentro = !dentro;
    const h = !dentro && l.match(rx);
    if (h){
      const nome = norm(h[1]).replace(/[^a-z ]/g, '').trim();
      if (TRE_SECAO_VERIF.includes(nome)){ fechaQ(); secao = 'verif'; continue; }
      if (TRE_SECAO_LINKS.includes(nome)){ fechaQ(); secao = 'links'; continue; }
      if (secao !== 'corpo'){ fechaQ(); secao = 'corpo'; }
    }
    if (secao === 'corpo'){ corpo.push(marca === 2 ? l.replace(/^#(#+\s)/, '$1') : l); continue; }
    if (secao === 'links'){
      const m = l.match(/^\s*[-*+]\s+\[([^\]]+)\]\(\s*<?([^)\s>]+)>?\s*\)\s*(?:[—–:-]\s*(.*))?$/);
      if (m){
        if (!treHref(m[2])) avisos.push(`Módulo ${n}: o link "${m[2]}" não abre no portal.`);
        links.push({ titulo:m[1].trim(), url:m[2].trim(), descricao:(m[3] || '').trim() });
      } else if (l.trim()) corpo.push(l);
      continue;
    }
    /* a verificação */
    let m;
    if ((m = l.match(/^\s{0,3}(?:\d{1,2}[.)]|#{3,5}\s*(?:quest[aã]o|pergunta)?\s*\d*[.:)]?|(?:quest[aã]o|pergunta)\s*\d+\s*[.:)-])\s*(.+)$/i))
        && !/^\s*[-*+]\s/.test(l)){
      fechaQ();
      q = { enunciado:m[1].trim(), opcoes:[], explicacao:'', marcas:new Set() };
      continue;
    }
    if (!q){ if (l.trim()) avisos.push(`Módulo ${n}: linha fora de uma questão na verificação ("${l.trim().slice(0, 40)}").`); continue; }
    if ((m = l.match(/^\s*[-*+]\s+\[\s*([ xX✓✔vVfF]?)\s*\]\s+(.+)$/))){
      const c = m[1].toLowerCase();
      const k = /[vf]/.test(c) ? 'vf' : 'x';
      q.marcas.add(k);
      q.opcoes.push({ texto:m[2].trim(), correta: c === 'x' || c === '✓' || c === '✔' || c === 'v', _k:k });
      continue;
    }
    if ((m = l.match(/^\s*>\s?(.*)$/))){
      const t = m[1].replace(/^\s*(?:\*\*)?(explica[çc][ãa]o|por qu[eê]|resposta|justificativa)\s*:?\s*(?:\*\*)?\s*:?\s*/i, '');
      q.explicacao = (q.explicacao ? q.explicacao + '\n' : '') + t;
      continue;
    }
    if (l.trim() && !q.opcoes.length) q.enunciado += '\n' + l.trim();
    else if (l.trim()) avisos.push(`Módulo ${n}: linha solta depois das alternativas ("${l.trim().slice(0, 40)}").`);
  }
  fechaQ();
  const qs = questoes.map((x, j) => {
    const pre = `Módulo ${n}, questão ${j + 1}`;
    let tipo = null;
    const mk = x.enunciado.match(/\s*\{\s*(unica|única|multipla|múltipla|varias|várias|vf|v\/f|verdadeiro ou falso)\s*\}\s*$/i);
    if (mk){ x.enunciado = x.enunciado.slice(0, mk.index).trim();
      const t = norm(mk[1]); tipo = t === 'unica' ? 'unica' : /^(multipla|varias)$/.test(t) ? 'multipla' : 'vf'; }
    if (!tipo) tipo = x.marcas.has('vf') ? 'vf' : x.opcoes.filter(o => o.correta).length > 1 ? 'multipla' : 'unica';
    if (x.marcas.size > 1) avisos.push(`${pre}: mistura [x] com [V]/[F]; use uma forma por questão.`);
    const opcoes = x.opcoes.map((o, k) => ({ id:String.fromCharCode(97 + k), texto:o.texto, correta:!!o.correta }));
    const nc = opcoes.filter(o => o.correta).length;
    if (tipo !== 'vf' && opcoes.length < 2) avisos.push(`${pre}: precisa de pelo menos duas alternativas.`);
    if (tipo === 'unica' && nc !== 1) avisos.push(`${pre}: questão de uma correta com ${nc} marcadas.`);
    if (tipo === 'multipla' && !nc) avisos.push(`${pre}: nenhuma alternativa marcada como correta.`);
    if (tipo === 'vf' && !opcoes.length) avisos.push(`${pre}: verdadeiro ou falso sem afirmações.`);
    if (!x.explicacao.trim()) avisos.push(`${pre}: sem explicação (a linha que começa com ">").`);
    return { id:'q' + (j + 1), tipo, enunciado:x.enunciado.trim(), opcoes, explicacao:x.explicacao.trim() };
  });
  const mod = { titulo, corpo: corpo.join('\n').replace(/^\n+|\n+$/g, '') };
  if (links.length) mod.links = links;
  if (qs.length) mod.verificacao = { questoes:qs };
  if (!titulo) avisos.push(`Módulo ${n}: sem título.`);
  if (!mod.corpo.trim()) avisos.push(`Módulo ${n}: o corpo está vazio.`);
  return mod;
}
/* O caminho de volta: o mesmo arquivo que treLerTexto lê. */
function treEscreverTexto(meta, conteudo){
  const fm = ['---', `titulo: ${meta.titulo || ''}`];
  if (meta.codigo) fm.push(`codigo: ${meta.codigo}`);
  if (meta.resumo) fm.push(`resumo: ${String(meta.resumo).replace(/\n+/g, ' ')}`);
  if (meta.categoria) fm.push(`categoria: ${meta.categoria}`);
  if (meta.carga_horaria_min) fm.push(`carga_horaria: ${meta.carga_horaria_min}`);
  if (meta.nota_minima != null && meta.nota_minima !== '') fm.push(`nota_minima: ${meta.nota_minima}`);
  if (meta.validade_meses) fm.push(`validade_meses: ${meta.validade_meses}`);
  fm.push('---');
  const blocos = (conteudo?.modulos || []).map(m => {
    const b = [`# ${m.titulo || ''}`, '', String(m.corpo || '').trim()];
    if ((m.links || []).length){
      b.push('', '## Links relacionados', '');
      m.links.forEach(k => b.push(`- [${k.titulo || k.url}](${k.url})${k.descricao ? ': ' + k.descricao : ''}`));
    }
    const qs = m.verificacao?.questoes || [];
    if (qs.length){
      b.push('', '## Verificação de conhecimento', '');
      qs.forEach((q, j) => {
        const marca = q.tipo === 'multipla' ? ' {multipla}' : q.tipo === 'vf' ? ' {vf}' : '';
        const en = String(q.enunciado || '').split('\n');
        b.push(`${j + 1}. ${en[0]}${en.length === 1 ? marca : ''}`);
        en.slice(1).forEach((x, k) => b.push(`   ${x}${k === en.length - 2 ? marca : ''}`));
        (q.opcoes || []).forEach(o => b.push(`   - [${q.tipo === 'vf' ? (o.correta ? 'V' : 'F') : (o.correta ? 'x' : ' ')}] ${o.texto}`));
        if (q.explicacao) String(q.explicacao).split('\n').forEach(x => b.push(`   > ${x}`));
        b.push('');
      });
    }
    return b.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  });
  return fm.join('\n') + '\n\n' + blocos.join('\n\n') + '\n';
}

/* Os problemas que impedem publicar: os mesmos da
   treinamento_problemas() do banco, que é quem decide, mais os
   que só o portal enxerga: vídeo sem link do YouTube, link que não
   abre e as marcas de pendência que o README manda deixar. */
function treProblemas(c){
  const out = [];
  const mods = c?.modulos || [];
  if (!mods.length) return ['O treinamento não tem nenhum módulo.'];
  const ids = new Set(), rx = /^[A-Za-z0-9_-]{1,64}$/;
  mods.forEach((m, i) => {
    const pre = `Módulo ${i + 1}`;
    if (!m.id) out.push(`${pre}: sem identificador.`);
    else if (!rx.test(m.id)) out.push(`${pre}: identificador inválido: use só letras, números, - e _.`);
    else if (ids.has(m.id)) out.push(`${pre}: identificador repetido (${m.id}).`); else ids.add(m.id);
    if (!String(m.titulo || '').trim()) out.push(`${pre}: sem título.`);
    if (!String(m.corpo || '').trim()) out.push(`${pre}: o corpo está vazio.`);
    const corpo = String(m.corpo || '');
    const pend = corpo.match(/\[(?:V[ÍI]DEO A GRAVAR|PENDENTE|CONFIRMAR[^\]]*)[^\]]*\]/gi);
    if (pend) out.push(`${pre}: ${pend.length === 1 ? 'uma pendência marcada' : pend.length + ' pendências marcadas'} no texto (${pend[0].slice(0, 48)}).`);
    let fora = false, exemplo = false;
    corpo.replace(/```\s*(?:video|youtube)\s*\n([\s\S]*?)```/gi, (_, b) => {
      const url = b.split('\n').map(x => x.trim()).map(x => x.replace(/^(url|link)\s*:\s*/i, '')).find(x => /^https?:|^[\w-]{11}$/.test(x));
      if (!treYoutubeId(url)) fora = true;
      else if (/^x{11}$/i.test(treYoutubeId(url))) exemplo = true;
      return '';
    });
    if (fora) out.push(`${pre}: há um bloco de vídeo sem link do YouTube.`);
    if (exemplo) out.push(`${pre}: um vídeo ainda está com o link de exemplo do README (XXXXXXXXXXX).`);
    const ruins = [...corpo.matchAll(/\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)].map(x => x[1]).filter(u => !treHref(u) && !/^https:/.test(u));
    (m.links || []).forEach(k => { if (!treHref(k.url)) ruins.push(k.url); });
    if (ruins.length) out.push(`${pre}: link que o portal não abre (${ruins[0]}).`);
    const qids = new Set();
    (m.verificacao?.questoes || []).forEach((q, j) => {
      const pq = `${pre}, questão ${j + 1}`;
      if (!q.id || qids.has(q.id) || !rx.test(q.id) || (q.opcoes || []).some(o => !rx.test(String(o.id || ''))))
        out.push(`${pq}: identificador vazio, repetido ou inválido.`);
      qids.add(q.id);
      if (!String(q.enunciado || '').trim()) out.push(`${pq}: sem enunciado.`);
      const ops = q.opcoes || [], nc = ops.filter(o => o.correta).length;
      if (ops.some(o => !String(o.texto || '').trim())) out.push(`${pq}: há uma alternativa sem texto.`);
      if (q.tipo === 'vf'){ if (!ops.length) out.push(`${pq}: verdadeiro ou falso sem nenhuma afirmação.`); }
      else {
        if (ops.length < 2) out.push(`${pq}: precisa de pelo menos duas alternativas.`);
        if (q.tipo === 'unica' && nc !== 1) out.push(`${pq}: apenas uma correta, há ${nc} marcadas.`);
        else if (q.tipo === 'multipla' && !nc) out.push(`${pq}: nenhuma alternativa marcada como correta.`);
      }
    });
  });
  return out;
}

/* ============================================================
   O README DE CONTEÚDO: o padrão
   É o guia que vai junto do pedido aos agentes de IA: estrutura,
   tom, vídeos, links, questões. Mora aqui, e não no banco, porque
   descreve o formato que treLerTexto() lê: mudar um sem o outro é
   ensinar o agente a escrever o que o portal não entende. A equipe
   pode reescrever o dela em Treinamentos, Configurações,
   README (treinamento_config.readme); vazio, vale este.
   ============================================================ */
const TRE_README_PADRAO = `# README: Treinamentos da NeuroDynamics

Guia para escrever os treinamentos do portal do membro (membro.neurodynamics.dev, em Treinamentos). Vale para quem escreve à mão e, principalmente, para os agentes de IA: entregue este arquivo junto com a solicitação. O texto que voltar é colado em **Novo treinamento**, na parte **De um texto**, ou em **Mais**, **Importar texto**, no editor de um que já existe. Ele vira o rascunho do treinamento, e alguém da equipe revisa e publica.

## 1. Quem somos e para quem se escreve

A NeuroDynamics é uma iniciativa sem fins lucrativos de pesquisa e desenvolvimento em tecnologia para a saúde, formada por estudantes da Escola de Engenharia da UFMG e sediada no LABBIO, o Laboratório de Bioengenharia da universidade. O SOMA é o sistema interno da equipe, e o portal do membro é onde ele mora: agenda, atividades, solicitações, pessoas, acessos, arquivos, projetos e treinamentos.

Quem faz os treinamentos são os membros: estudantes de engenharia, muitos no primeiro semestre na equipe. Sabem estudar; ainda não sabem como as coisas funcionam aqui. Escreva para essa pessoa.

## 2. O tom

- **Direto e em segunda pessoa.** "Abra a Agenda e escolha **Novo compromisso**", não "o membro deverá acessar o módulo de agenda".
- **Frase curta, voz ativa, uma ideia por parágrafo.** Parágrafo de até quatro linhas.
- **Diga o porquê.** Toda regra vem com o motivo, em uma frase. É o motivo que faz a regra ser lembrada.
- **Concreto.** Nomes de tela, de botão e de documento exatamente como aparecem no portal, em **negrito** na primeira vez. Exemplos do dia a dia da equipe, não genéricos.
- **Português do Brasil, sem jargão desnecessário.** Termo técnico, quando precisa, é explicado na primeira vez em que aparece.
- **Sem** emojis, pontos de exclamação em série, "Olá, pessoal!", "Neste módulo você vai aprender…" e conclusões que repetem o módulo.
- Os sistemas e os documentos se chamam pelo nome: *a Agenda*, *o quadro de atividades*, *a política de acesso ao LABBIO (NRO-PES-015)*.

## 3. A estrutura

Um treinamento é **um arquivo Markdown**: um cabeçalho e os módulos.

\`\`\`
---
titulo: Agenda no SOMA
resumo: Como marcar e responder compromissos, e acompanhar os da equipe.
categoria: Sistemas
carga_horaria: 30
---

# Primeiro módulo

…

# Segundo módulo

…
\`\`\`

**O cabeçalho**, entre as duas linhas \`---\`:

| Campo | O que é |
|---|---|
| \`titulo\` | o nome do treinamento, curto (até uns 60 caracteres), sem "Treinamento de" |
| \`resumo\` | uma ou duas frases: o que a pessoa vai saber fazer ao terminar |
| \`categoria\` | Integração, Sistemas, Laboratório, Segurança, Projetos, Gestão ou Comunicação |
| \`carga_horaria\` | o tempo estimado, em minutos, contando os vídeos e as verificações |
| \`nota_minima\` | opcional: a porcentagem para passar em cada verificação (o padrão é 70) |
| \`validade_meses\` | opcional: depois de quantos meses é preciso refazer (segurança, por exemplo) |

O código (NRO-TRE-XXX) e a revisão (Rev. A, B…) quem dá é o portal, não o texto.

**Os módulos.** Cada módulo começa com um título de nível 1 (\`# \`) e vai até o próximo. O portal numera os módulos: não escreva "Módulo 1" no título.

- de **3 a 7 módulos**; cada um com **3 a 8 minutos** de leitura (300 a 900 palavras), fora os vídeos;
- o módulo abre com **uma frase** dizendo o que a pessoa vai conseguir fazer ao fim dele;
- dentro do módulo, subtítulos com \`##\` e \`###\`: nunca \`#\`, que abre outro módulo;
- procedimento é **lista numerada**, um passo por item, começando pelo verbo;
- o módulo termina no último passo ou na última ideia. Sem resumo do que acabou de ser dito.

Dois subtítulos são reservados e, quando existem, fecham o módulo, nesta ordem: \`## Links relacionados\` e \`## Verificação de conhecimento\`.

## 4. O Markdown que o portal desenha

Use só isto. O resto aparece como texto:

- \`## Subtítulo\` e \`### Subtítulo menor\`;
- parágrafos, separados por uma linha em branco;
- \`**negrito**\` para nomes de tela e de botão; \`*itálico*\` para ênfase, com parcimônia;
- \`\` \`código\` \`\` para o que se digita (um endereço, um comando, um nome de arquivo);
- listas com \`-\`, ou numeradas com \`1.\`, que podem ter subitens (dois espaços de recuo);
- tabelas simples (\`| a | b |\`, com a linha \`|---|---|\` embaixo do cabeçalho), para comparar;
- \`---\` sozinho numa linha, para separar partes;
- as caixas: um parágrafo que começa com \`> **Dica:**\`, \`> **Atenção:**\`, \`> **Importante:**\` ou \`> **Nota:**\` vira uma caixa colorida. Uma ou duas por módulo, no máximo: caixa demais é caixa nenhuma.

**Não use** HTML, imagens de fora (a não ser que a solicitação traga o link), título de nível 1 dentro do módulo, nota de rodapé e emoji.

## 5. Vídeos

Os vídeos da equipe ficam no **YouTube** (pode ser "não listado"; privado não abre) e aparecem no portal no mesmo player do site institucional. Para pôr um vídeo, use um bloco \`video\`, em linha própria, no ponto do texto em que o vídeo cabe:

\`\`\`\`
\`\`\`video
https://www.youtube.com/watch?v=XXXXXXXXXXX
Como cadastrar a sua agenda no SOMA
\`\`\`
\`\`\`\`

A primeira linha é o link do vídeo; a segunda, o título que aparece embaixo do player.

- **Nunca invente link de vídeo.** Use só os que vieram na solicitação.
- O vídeo ainda não existe? Deixe a marca \`[VÍDEO A GRAVAR: o que o vídeo mostra, em uma frase]\`, num parágrafo só dela, no lugar dele. O portal não publica enquanto houver marca.
- Diga, no parágrafo antes, o que a pessoa vai ver no vídeo. E não repita no texto, passo a passo, o que o vídeo já mostra: o texto é para quem não pode ouvir agora e para quem volta para consultar.

## 6. Links

| Para | Escreva | Exemplo |
|---|---|---|
| um arquivo da equipe (Arquivos) | \`arquivo:\` e o código | \`[política de acesso ao LABBIO](arquivo:NRO-PES-015)\` |
| outro treinamento | \`treinamento:\` e o código | \`[Agenda no SOMA](treinamento:NRO-TRE-001)\` |
| uma tela do portal | o endereço dela | \`[Agenda](#/agenda)\`, \`[Solicitações](#/pedidos)\` |
| fora do portal | o endereço completo | \`[site institucional](https://neurodynamics.dev)\` |

As telas do portal que se pode citar: \`#/agenda\` (e \`#/agenda/mes\`, \`#/agenda/novo\`, \`#/agenda/config\`), \`#/atividades\`, \`#/pedidos\` (e \`#/pedidos/novo/acesso\`, \`#/pedidos/meus\`), \`#/pessoas\` (e \`#/pessoas/presenca\`), \`#/treinamentos\`, \`#/acessos\`, \`#/arquivos\`, \`#/patrimonio\`, \`#/biblioteca\` e \`#/projetos\` (e \`#/projetos/trabalhos\`, \`#/projetos/objetivos\`).

- **Nunca invente código de documento.** Use só os da lista de referências que acompanha este arquivo (quando acompanha) ou os que vieram na solicitação. Não sabe o código? Escreva o nome do documento e a marca \`[CONFIRMAR LINK: nome do documento]\`.
- O texto do link diz para onde ele leva: "a [política de acesso ao LABBIO](arquivo:NRO-PES-015)", nunca "clique [aqui](…)".

### Links relacionados

No fim do módulo, a seção \`## Links relacionados\` junta o que vale abrir depois: documentos, telas, outros treinamentos, a fonte do conteúdo. Uma linha por link, com uma descrição curta depois dos dois-pontos:

\`\`\`
## Links relacionados

- [Política de acesso ao LABBIO](arquivo:NRO-PES-015): quem entra, em que horário e com que acompanhamento.
- [Agenda do mês](#/agenda/mes): onde aparecem os horários reservados do laboratório.
\`\`\`

## 7. A verificação de conhecimento

É opcional em cada módulo: ponha onde há algo que vale conferir: um procedimento, uma regra, uma decisão. Módulo de apresentação pode não ter. Ela fica na seção \`## Verificação de conhecimento\`, a última do módulo, com **de 2 a 5 questões**.

Cada questão é um item numerado; as alternativas vêm logo abaixo, com recuo; a explicação, numa linha que começa com \`>\`:

\`\`\`
## Verificação de conhecimento

1. Onde você vê, lado a lado, o livre e o ocupado de várias pessoas?
   - [ ] Na aba Mês
   - [x] No assistente Agendar
   - [ ] Em Minha agenda
   > O assistente Agendar junta a agenda de cada pessoa escolhida e sugere os horários livres.

2. O que aparece na Agenda da equipe? {multipla}
   - [x] Os compromissos da equipe
   - [x] Os marcos do semestre
   - [ ] Os e-mails recebidos
   > A Agenda junta compromissos, marcos e ausências; e-mail não entra.

3. Verdadeiro ou falso: {vf}
   - [V] O portal lê o seu Google Agenda para saber quando você está ocupado.
   - [F] Todo compromisso novo se repete toda semana.
   > O padrão é não repetir: a repetição se escolhe ao criar o compromisso.
\`\`\`

**Os três tipos:**

| Tipo | Como marcar | Quando usar |
|---|---|---|
| uma correta | uma alternativa com \`[x]\`, as outras com \`[ ]\` | a pergunta tem uma resposta |
| várias corretas | \`{multipla}\` no fim do enunciado, e \`[x]\` em todas as corretas | uma lista de coisas que valem |
| verdadeiro ou falso | \`{vf}\` no fim do enunciado, e cada afirmação com \`[V]\` ou \`[F]\` | afirmações que a pessoa costuma confundir |

A correção é **tudo ou nada** por questão: em várias corretas, vale o conjunto exato; em verdadeiro ou falso, todas as afirmações. Por isso, use de **2 a 4 afirmações**.

**Boas questões:**

- testam **entender e aplicar**, não decorar: "o que você faz quando…" vale mais que "em que ano…";
- têm **3 ou 4 alternativas**, de tamanho parecido e todas plausíveis: alternativa boba não ensina nada;
- a correta muda de posição de uma questão para outra;
- **sem** "todas as anteriores", "nenhuma das anteriores" e pegadinha; negação, só em **negrito** ("qual **não**…");
- em verdadeiro ou falso, a afirmação é claramente verdadeira ou falsa pelo que o módulo disse, sem "sempre" e "nunca" para enganar;
- **toda questão tem explicação** (a linha com \`>\`), dizendo por que a certa é certa. Ela aparece para a pessoa depois que ela passa;
- a resposta está no módulo. Nada que o texto não tenha dito.

## 8. Transformar um link ou um documento em treinamento

Quando a solicitação traz uma fonte (uma página, um documento, um vídeo):

- **reorganize para quem aprende**: da tarefa mais comum para a exceção, não na ordem da fonte;
- **resuma com fidelidade**, sem nada que a fonte não diga. Onde ela é vaga, deixe a marca \`[CONFIRMAR: o que falta saber]\`;
- traga para o nosso contexto: os nomes das nossas telas, dos nossos documentos, do LABBIO;
- não copie trechos longos; cite a fonte em **Links relacionados**.

## 9. Antes de entregar

- [ ] o cabeçalho tem \`titulo\`, \`resumo\`, \`categoria\` e \`carga_horaria\`;
- [ ] cada módulo começa com \`# \` e com a frase do que a pessoa vai conseguir fazer;
- [ ] nenhum link, vídeo ou código de documento foi inventado; o que falta está marcado;
- [ ] cada vídeo é um bloco \`video\` com um link do YouTube que veio na solicitação;
- [ ] cada questão tem as alternativas marcadas e a explicação;
- [ ] a resposta é **só o texto do treinamento**, em Markdown, começando pelo \`---\` do cabeçalho, sem comentário antes nem depois.

## 10. Um exemplo inteiro

\`\`\`\`
---
titulo: Acesso ao LABBIO
resumo: Quem pode entrar no laboratório, em que horário e o que fazer antes de ir.
categoria: Laboratório
carga_horaria: 20
---

# Antes de ir ao laboratório

Ao fim deste módulo, você sabe o que precisa estar certo antes de ir ao LABBIO.

O LABBIO é o Laboratório de Bioengenharia da Escola de Engenharia, e a NeuroDynamics divide o espaço com outros grupos. Por isso o acesso segue a [política de acesso ao LABBIO](arquivo:NRO-PES-015).

1. Confira na [Agenda do mês](#/agenda/mes) se há horário reservado.
2. Ao chegar, faça o check-in pelo QR code da entrada.
3. Ao sair, deixe a bancada como encontrou.

> **Atenção:** sem o termo de acesso assinado, a portaria não libera a entrada.

No vídeo, o caminho da portaria até a bancada, e onde fica o QR code.

\`\`\`video
https://youtu.be/XXXXXXXXXXX
Como fazer o check-in na entrada do LABBIO
\`\`\`

## Links relacionados

- [Política de acesso ao LABBIO](arquivo:NRO-PES-015): as regras completas.
- [Presença e check-in](#/pessoas/presenca): quem está no laboratório agora.

## Verificação de conhecimento

1. O que você faz ao chegar ao LABBIO?
   - [ ] Avisa no grupo da equipe
   - [x] Faz o check-in pelo QR code da entrada
   - [ ] Assina a lista na portaria
   > O check-in pelo QR registra a sua presença no portal, e a equipe vê quem está no laboratório.
\`\`\`\`
`;
/* o que vai junto do README, para a pessoa completar */
const TRE_PEDIDO_MODELO = `Você vai escrever um treinamento da NeuroDynamics para o portal do membro.
Siga à risca o README anexo (README-treinamentos.md): a estrutura, o tom, o Markdown permitido, o jeito de pôr vídeos e links e o formato das questões.

Tema: [ex.: como marcar e responder compromissos na Agenda do SOMA]
Público: [ex.: membros novos, no primeiro mês na equipe]
Fontes: [links, documentos ou o que você já sabe sobre o assunto]
Vídeos disponíveis: [os links do YouTube, com o título de cada um, ou "nenhum"]
Tamanho: [ex.: de 3 a 5 módulos, uns 30 minutos no total]

Devolva só o texto do treinamento, em Markdown, começando pelo cabeçalho entre --- e ---.`;

const treReadme = () => treino.cfg?.readme || TRE_README_PADRAO;
/* o README que desce. Com as referências, ganha um anexo com os
   códigos que existem de verdade: é o que impede o agente de
   inventar um NRO-PES-042 que ninguém nunca escreveu. */
async function treBaixarReadme(comRefs){
  if (!treino.cfg) await treConfigCarregar();
  let txt = treReadme().trimEnd() + '\n';
  if (comRefs){
    const [a, t] = await Promise.all([
      sb.from('doc_rol').select('codigo,titulo,status').order('codigo'),
      sb.from('treinamentos').select('codigo,titulo,status').eq('status', 'publicado').order('numero')]);
    const arqs = (a.data || []).filter(x => x.status !== 'obsoleto' && x.status !== 'rascunho');
    const trs = t.data || [];
    txt += `\n## Anexo: as referências que existem\n\nGerado pelo portal em ${new Date().toLocaleDateString('pt-BR')}. Só estes códigos existem; qualquer outro é invenção.\n`;
    txt += `\n### Arquivos (use arquivo:CÓDIGO)\n\n${arqs.length ? arqs.map(x => `- ${x.codigo}: ${x.titulo}`).join('\n') : '- (nenhum arquivo em vigor)'}\n`;
    txt += `\n### Treinamentos publicados (use treinamento:CÓDIGO)\n\n${trs.length ? trs.map(x => `- ${x.codigo}: ${x.titulo}`).join('\n') : '- (nenhum treinamento publicado)'}\n`;
  }
  treBaixarTexto(comRefs ? 'README-treinamentos-com-referencias.md' : 'README-treinamentos.md', txt);
}
