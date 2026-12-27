/* ============================================================
   RELAÇÕES INSTITUCIONAIS: FINANCIAMENTO (2.19.2, telas da 3.0)
     #/ri/financiamento            os editais, com prazo e checklist à vista
     #/ri/financiamento/importar   colar ou abrir um .md e conferir antes de criar
     #/ri/financiamento/<id>       um edital: prazo, cronograma, checklist,
                                   arranjo e descrição
   Cada edital nasce de um texto em Markdown, do jeito dos Treinamentos e do
   Studio: um agente (ou alguém) lê o edital e escreve no formato abaixo
   (FIN_README); o portal monta a página. "Editar texto" devolve o mesmo
   formato, com o que já foi marcado. O banco é db/2.19.2_ri.sql (ri_edital_*).

   Desce pela rota (mod-ri.js) e usa de lá: riCarregar, riTopo, riFalhou,
   riEspera, riJanela.
   ============================================================ */
const FIN_TIPOS = [['pesquisa', 'Pesquisa'], ['inovacao', 'Inovação'], ['subvencao', 'Subvenção econômica'], ['bolsa', 'Bolsas'],
  ['infraestrutura', 'Infraestrutura e equipamentos'], ['evento', 'Eventos'], ['premio', 'Prêmio'], ['aceleracao', 'Aceleração'], ['outro', 'Outro']];
const FIN_STATUS = [['radar', 'No radar'], ['avaliando', 'Avaliando'], ['preparando', 'Preparando a proposta'], ['submetido', 'Submetido'],
  ['aprovado', 'Aprovado'], ['nao_aprovado', 'Não aprovado'], ['execucao', 'Em execução'], ['prestacao', 'Prestação de contas'],
  ['encerrado', 'Encerrado'], ['descartado', 'Descartado']];
const FIN_PROPONENTES = [['coordenador', 'O coordenador'], ['fundacao', 'A fundação de apoio'], ['ufmg', 'A UFMG (pró-reitoria ou CTIT)'],
  ['outro_grupo', 'O coordenador de outro grupo'], ['empresa', 'A empresa parceira'], ['nro', 'A NeuroDynamics'], ['outro', 'Outro']];
const FIN_GRUPOS = [
  ['Em aberto', ['radar', 'avaliando', 'preparando']],
  ['Submetidos', ['submetido']],
  ['Aprovados e em execução', ['aprovado', 'execucao', 'prestacao']],
  ['Encerrados', ['encerrado', 'nao_aprovado', 'descartado']]];
const finRot = (l, k) => (l.find(x => x[0] === k) || [k, k])[1];
const finMoeda = v => v == null || v === '' ? '' : Number(v).toLocaleString('pt-BR', { style:'currency', currency:'BRL', maximumFractionDigits:0 });
const finDias = d => d ? Math.round((new Date(d + 'T12:00:00') - new Date(hojeISO() + 'T12:00:00')) / 864e5) : null;
const FIN = { lista:null };

/* ---------- o formato de texto (o que o agente escreve e o portal lê) ---------- */
const FIN_README = `# Editais no SOMA: o formato do texto

Guia para transformar um edital de financiamento num texto que o SOMA lê, em **Relações institucionais, Financiamento**. Vale para quem escreve à mão e para agentes de IA: entregue este arquivo com o edital (PDF ou link). O texto que voltar é colado em **Importar edital**; o SOMA mostra a prévia antes de criar.

## Quem somos

A NeuroDynamics é uma iniciativa sem fins lucrativos de pesquisa e desenvolvimento em tecnologia para a saúde (engenharia biomédica, reabilitação, dispositivos médicos, sinais biomédicos), formada por estudantes da Escola de Engenharia da UFMG e sediada no LABBIO. Muitas vezes não submetemos em nome próprio: quem submete pode ser o professor coordenador, a fundação de apoio da universidade, a própria UFMG ou o coordenador de outro grupo de pesquisa.

## A estrutura

\`\`\`
---
titulo: Programa Centelha 3 MG
financiador: FAPEMIG
chamada: Chamada 05/2026
link: https://...
tipo: inovacao
situacao: avaliando
valor_maximo: R$ 80.000
contrapartida: 5% em economia
abertura: 01/10/2026
prazo: 30/11/2026
resultado: 15/02/2027
duracao_meses: 12
proponente: fundacao
responsavel_submissao: FUNDEP, com o prof. coordenador como responsável técnico
pela_ufmg: sim
outro_grupo: não
empresa: não
temas: Saúde, Dispositivos médicos, Inovação
---

Um parágrafo de resumo: o que o edital financia e por que interessa à NRO.

## Cronograma
- 01/10/2026: Abertura das inscrições
- 30/11/2026: Submissão da proposta, até 17h
- 15/02/2027: Resultado final

## Checklist
- [ ] Carta de anuência da UFMG
- [ ] Plano de trabalho
- [ ] Orçamento detalhado
- [ ] Cadastro do coordenador na plataforma

## Arranjo
- Exige CNPJ: não
- TRL mínimo: 3
- Contrapartida obrigatória: sim, 5%
- Pode ter bolsista de graduação: sim

## Elegibilidade
...

## O que financia
...

## Critérios de avaliação
...
\`\`\`

## O cabeçalho

| Campo | O que pôr |
|---|---|
| titulo | o nome do programa ou da chamada (obrigatório) |
| financiador | quem paga: FAPEMIG, CNPq, FINEP, CAPES, EMBRAPII, BNDES, uma empresa, uma fundação privada... |
| chamada | o número ou o nome oficial da chamada |
| link | a página oficial do edital (https) |
| tipo | pesquisa, inovacao, subvencao, bolsa, infraestrutura, evento, premio, aceleracao ou outro |
| situacao | radar, avaliando, preparando, submetido, aprovado, nao_aprovado, execucao, prestacao, encerrado ou descartado (em dúvida, radar) |
| valor_maximo | o teto por proposta, em reais |
| contrapartida | se exige, quanto e de que tipo |
| abertura, prazo, resultado | datas (dd/mm/aaaa); prazo é o fim da submissão |
| duracao_meses | a duração do projeto financiado |
| proponente | quem submete: coordenador, fundacao, ufmg, outro_grupo, empresa, nro ou outro |
| responsavel_submissao | quem, de fato, envia (nome do órgão ou da pessoa) |
| pela_ufmg | sim ou não: a submissão passa pela universidade? |
| outro_grupo | o grupo de pesquisa parceiro, ou não |
| empresa | a empresa envolvida, ou não |
| temas | áreas e linhas temáticas, separadas por vírgula |

## As seções

- **Cronograma**: uma etapa por linha, \`- dd/mm/aaaa: etapa\`. Inclua as etapas internas que o edital pede (anuência, assinatura da fundação) com a data-limite que faz sentido.
- **Checklist**: tudo o que precisa ser providenciado, \`- [ ] item\`. Documentos, cadastros, cartas, assinaturas.
- **Arranjo**: as regras que mudam de edital para edital, \`- Regra: valor\`. Ex.: exige CNPJ, TRL mínimo, quantos coordenadores, se aceita bolsista, se a empresa precisa ser de MG.
- Qualquer outra seção (\`## Elegibilidade\`, \`## O que financia\`, \`## Critérios de avaliação\`, \`## Itens não financiáveis\`) vira a descrição do edital.

## Regras

- Copie números, datas e nomes exatamente como estão no edital. Não invente: o que o edital não diz fica de fora.
- Datas em dd/mm/aaaa. Valores em reais.
- Português do Brasil, frases curtas, sem emoji.
- A resposta é **só o texto**, começando pelo \`---\` do cabeçalho.
`;
const FIN_PEDIDO = `Você vai transformar um edital de financiamento num texto que o SOMA, sistema da NeuroDynamics, lê.
Siga à risca o README anexo (README-editais.md): o cabeçalho, as seções Cronograma, Checklist e Arranjo, e as regras.

Edital: [anexe o PDF ou cole o link]
O que já sabemos do nosso arranjo: [ex.: submissão pela FUNDEP, com o prof. X; parceria com o grupo Y]

Devolva só o texto, em Markdown, começando pelo cabeçalho entre --- e ---.`;

function finData(v){
  const t = String(v || '').trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m){ const a = m[3].length === 2 ? '20' + m[3] : m[3]; return `${a}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}
function finValor(v){
  let t = norm(v).replace(/r\$|\s/g, '');
  if (!t || /^(nao|sem|-|—)/.test(t)) return null;
  let mult = 1;
  if (/mil$/.test(t)){ mult = 1e3; t = t.replace(/mil$/, ''); }
  else if (/(mi|milhao|milhoes|mm)$/.test(t)){ mult = 1e6; t = t.replace(/(mi|milhao|milhoes|mm)$/, ''); }
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = parseFloat(t);
  return isFinite(n) ? Math.round(n * mult * 100) / 100 : undefined;
}
function finSimNao(v){
  const t = norm(v);
  if (/^(sim|s|yes|true|verdadeiro|obrigatori)/.test(t)) return true;
  if (/^(nao|n|no|false|falso|-)$/.test(t) || /^nao\b/.test(t)) return false;
  return undefined;
}
function finProponente(v){
  const t = norm(v);
  if (FIN_PROPONENTES.some(x => x[0] === t)) return t;
  if (/fund|fundep/.test(t)) return 'fundacao';
  if (/outro.*grupo|grupo/.test(t)) return 'outro_grupo';
  if (/ufmg|universidade|pro-?reitoria|prpq|ctit/.test(t)) return 'ufmg';
  if (/empresa/.test(t)) return 'empresa';
  if (/coorden|professor|prof/.test(t)) return 'coordenador';
  if (/nro|neurodynamics/.test(t)) return 'nro';
  return 'outro';
}
/* lê o texto e devolve { p, avisos }: nunca quebra, o que não entende vira aviso */
function finLerTexto(bruto){
  const avisos = [], p = { temas:[], arranjo:[], cronograma:[], checklist:[] };
  let txt = String(bruto || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
  const cercado = txt.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/i); if (cercado) txt = cercado[1].trim();
  const fm = txt.match(/^---\s*\n([\s\S]*?)\n---\s*(?:\n|$)/);
  const nomes = { contatos:[], equipe:[] };
  if (fm){
    txt = txt.slice(fm[0].length);
    fm[1].split('\n').forEach(l => {
      const m = l.match(/^\s*([^:#]+?)\s*:\s*(.*?)\s*$/); if (!m) return;
      const k = norm(m[1]).replace(/[\s-]+/g, '_'), v = m[2].replace(/^["']|["']$/g, '').trim();
      if (!v) return;
      const data = campo => { const d = finData(v); if (d) p[campo] = d; else avisos.push(`Data "${v}" (${m[1]}) não reconhecida: use dd/mm/aaaa.`); };
      const valor = campo => { const n = finValor(v); if (n === undefined) avisos.push(`Valor "${v}" (${m[1]}) não reconhecido.`); else if (n != null) p[campo] = n; };
      if (['titulo', 'title', 'nome', 'programa'].includes(k)) p.titulo = v;
      else if (['financiador', 'agencia', 'financiadora', 'entidade', 'fomento'].includes(k)) p.financiador = v;
      else if (['chamada', 'numero', 'edital'].includes(k)) p.chamada = v;
      else if (['link', 'url', 'pagina', 'site'].includes(k)){ if (/^https?:\/\//i.test(v)) p.link = v; else avisos.push(`O link "${v}" precisa começar por https://.`); }
      else if (k === 'tipo'){ const t = FIN_TIPOS.find(x => x[0] === norm(v) || norm(x[1]) === norm(v)); if (t) p.tipo = t[0]; else { p.tipo = 'outro'; avisos.push(`Tipo "${v}" não reconhecido: ficou "Outro".`); } }
      else if (['situacao', 'status', 'estagio'].includes(k)){ const s = FIN_STATUS.find(x => x[0] === norm(v).replace(/\s+/g, '_') || norm(x[1]) === norm(v)); if (s) p.status = s[0]; else avisos.push(`Situação "${v}" não reconhecida: ficou "No radar".`); }
      else if (['valor_maximo', 'teto', 'valor', 'valor_max'].includes(k)) valor('valor_maximo');
      else if (k === 'valor_solicitado') valor('valor_solicitado');
      else if (k === 'valor_aprovado') valor('valor_aprovado');
      else if (k === 'contrapartida') p.contrapartida = v;
      else if (k === 'abertura') data('abertura');
      else if (['prazo', 'submissao', 'prazo_submissao', 'encerramento', 'data_limite'].includes(k)) data('prazo');
      else if (['resultado', 'resultado_previsto'].includes(k)) data('resultado');
      else if (['duracao_meses', 'duracao', 'vigencia'].includes(k)){ const n = parseInt(v, 10); if (n > 0 && n <= 240) p.duracao_meses = n; else avisos.push(`Duração "${v}" não reconhecida: use meses.`); }
      else if (['proponente', 'quem_submete', 'submissao_por'].includes(k)){ p.proponente = finProponente(v); if (p.proponente === 'outro') avisos.push(`Proponente "${v}" ficou como "Outro".`); }
      else if (['responsavel_submissao', 'quem_envia', 'submetido_por'].includes(k)) p.responsavel_submissao = v;
      else if (['pela_ufmg', 'submissao_pela_ufmg', 'ufmg'].includes(k)){ const b = finSimNao(v); if (b === undefined) avisos.push(`"pela_ufmg: ${v}": use sim ou não.`); else p.pela_ufmg = b; }
      else if (['outro_grupo', 'grupo_parceiro', 'grupo'].includes(k)){ if (finSimNao(v) !== false) p.outro_grupo = v; }
      else if (['empresa', 'empresa_parceira'].includes(k)){ if (finSimNao(v) !== false) p.empresa = v; }
      else if (['temas', 'areas', 'linhas', 'tags'].includes(k)) p.temas = v.split(/[,;]/).map(x => x.trim()).filter(Boolean);
      else if (['responsavel', 'responsavel_nro'].includes(k)) nomes.responsavel = v;
      else if (k === 'contatos') nomes.contatos = v.split(/[,;]/).map(x => x.trim()).filter(Boolean);
      else if (k === 'equipe') nomes.equipe = v.split(/[,;]/).map(x => x.trim()).filter(Boolean);
      else avisos.push(`Campo "${m[1]}" do cabeçalho não é conhecido; foi para o Arranjo.`), p.arranjo.push({ rotulo:m[1].trim(), valor:v });
    });
  } else avisos.push('Sem cabeçalho entre linhas ---: os campos (financiador, prazo...) ficaram vazios.');
  /* as seções */
  const L = txt.split('\n'), corpo = [], resumo = [];
  let secao = null;
  for (const l of L){
    const h = l.match(/^##\s+(.+?)\s*$/);
    if (h){
      const n = norm(h[1]);
      secao = /^cronograma|^prazos|^datas/.test(n) ? 'cronograma' : /^checklist|^documentos|^pendencias|^a fazer/.test(n) ? 'checklist'
        : /^arranjo|^condicoes|^regras|^configuracao/.test(n) ? 'arranjo' : /^resumo/.test(n) ? 'resumo' : 'corpo';
      if (secao === 'corpo') corpo.push(l);
      continue;
    }
    if (/^#\s+/.test(l) && !p.titulo){ p.titulo = l.replace(/^#\s+/, '').trim(); continue; }
    if (secao === null || secao === 'resumo'){ resumo.push(l); continue; }
    if (secao === 'corpo'){ corpo.push(l); continue; }
    const it = l.match(/^\s*[-*]\s+(?:\[( |x|X)\]\s*)?(.+)$/); if (!it) continue;
    const feito = /x/i.test(it[1] || ''), t = it[2].trim();
    if (secao === 'checklist') p.checklist.push({ item:t, feito });
    else if (secao === 'arranjo'){ const m = t.match(/^\**(.+?)\**\s*:\s*(.*)$/); p.arranjo.push(m ? { rotulo:m[1].trim(), valor:m[2].trim() } : { rotulo:t, valor:'' }); }
    else {
      const m = t.match(/^\**([\d/-]{6,10})\**\s*[:–—-]\s*(.+)$/) || t.match(/^(.+?)\s*\(([\d/-]{6,10})\)\s*$/);
      if (m){ const [d, e] = /^[\d/-]+$/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]]; const dd = finData(d);
        if (!dd) avisos.push(`Data "${d}" do cronograma não reconhecida.`); p.cronograma.push({ data:dd, etapa:e.trim(), feito }); }
      else p.cronograma.push({ data:null, etapa:t, feito });
    }
  }
  p.resumo = resumo.join('\n').trim().slice(0, 1200) || null;
  p.corpo = corpo.join('\n').trim() || null;
  p.cronograma.sort((a, b) => (a.data || '9999').localeCompare(b.data || '9999'));
  if (!p.titulo) avisos.unshift('Falta o título. Inclua "titulo:" no cabeçalho.');
  if (!p.prazo) avisos.push('Sem prazo de submissão. Inclua "prazo:" no cabeçalho.');
  if (!p.checklist.length) avisos.push('Sem "## Checklist".');
  /* nomes que viram ligações: o responsável e a equipe (membros), os contatos (Conexões) */
  if (nomes.responsavel){ const m = (state.membros || []).find(x => norm(x.nome).includes(norm(nomes.responsavel))); if (m) p.responsavel = m.registro; else avisos.push(`Responsável "${nomes.responsavel}" não é um membro.`); }
  p.equipe = nomes.equipe.map(n => (state.membros || []).find(x => norm(x.nome).includes(norm(n)))?.registro).filter(Boolean);
  if (p.equipe.length < nomes.equipe.length) avisos.push('Alguém da equipe não foi encontrado entre os membros.');
  const contatos = typeof RI !== 'undefined' && RI.d ? RI.d.contatos : [];
  p.contatos = nomes.contatos.map(n => contatos.find(c => norm(c.nome) === norm(n))?.id).filter(Boolean);
  if (p.contatos.length < nomes.contatos.length) avisos.push('Algum contato não está em Conexões. Registre o contato e edite o texto depois.');
  if (p.financiador){ const o = contatos.find(c => c.natureza === 'organizacao' && norm(c.nome) === norm(p.financiador)); if (o) p.financiador_id = o.id; }
  return { p, avisos };
}
/* o caminho de volta: o edital em texto, já com o que foi marcado */
function finParaTexto(e){
  const d = x => x ? x.split('-').reverse().join('/') : '';
  const s = (k, v) => v == null || v === '' ? '' : `${k}: ${v}\n`;
  const sn = v => v == null ? '' : v ? 'sim' : 'não';
  return `---\n${s('titulo', e.titulo)}${s('financiador', e.financiador)}${s('chamada', e.chamada)}${s('link', e.link)}${s('tipo', e.tipo)}${s('situacao', e.status)}`
    + `${s('valor_maximo', e.valor_maximo)}${s('valor_solicitado', e.valor_solicitado)}${s('valor_aprovado', e.valor_aprovado)}${s('contrapartida', e.contrapartida)}`
    + `${s('abertura', d(e.abertura))}${s('prazo', d(e.prazo))}${s('resultado', d(e.resultado))}${s('duracao_meses', e.duracao_meses)}`
    + `${s('proponente', e.proponente)}${s('responsavel_submissao', e.responsavel_submissao)}${s('pela_ufmg', sn(e.pela_ufmg))}`
    + `${s('outro_grupo', e.outro_grupo || 'não')}${s('empresa', e.empresa || 'não')}${s('temas', (e.temas || []).join(', '))}`
    + `${s('responsavel', e.responsavel_nome)}${s('equipe', (e.equipe_nomes || []).map(m => m.nome).join(', '))}${s('contatos', (e.contatos_lista || []).map(c => c.nome).join(', '))}---\n\n`
    + (e.resumo ? e.resumo + '\n\n' : '')
    + `## Cronograma\n${(e.cronograma || []).map(c => `- ${c.feito ? '[x] ' : ''}${c.data ? d(c.data) + ': ' : ''}${c.etapa}`).join('\n')}\n\n`
    + `## Checklist\n${(e.checklist || []).map(c => `- [${c.feito ? 'x' : ' '}] ${c.item}`).join('\n')}\n\n`
    + `## Arranjo\n${(e.arranjo || []).map(a => `- ${a.rotulo}: ${a.valor}`).join('\n')}\n\n`
    + (e.corpo ? e.corpo + '\n' : '');
}

/* ---------- a rota ---------- */
async function pageRIFin(sub){
  if (sub === 'importar') return finImportar();
  if (/^\d+$/.test(sub || '')) return finEdital(+sub);
  return finLista();
}
const FIN_VOLTAR = ['Financiamento', '#/ri/financiamento'];
const FIN_ABERTO = ['radar', 'avaliando', 'preparando'];
const FIN_ESTADO = { radar:'aberto', avaliando:'andamento1', preparando:'andamento2', submetido:'espera', aprovado:'aprovado', execucao:'andamento3', prestacao:'andamento3', nao_aprovado:'recusado', encerrado:'cancelado', descartado:'cancelado' };
const finGrupo = e => (FIN_GRUPOS.find(([, l]) => l.includes(e.status)) || FIN_GRUPOS[0])[0];
const finSubmete = e => e.responsavel_submissao || finRot(FIN_PROPONENTES, e.proponente);
/* quanto falta, só enquanto o edital está em aberto; depois, a data */
function finPrazo(e){
  const n = finDias(e.prazo);
  if (n == null) return '<span class="n-ajuda">Sem prazo</span>';
  if (!FIN_ABERTO.includes(e.status)) return `<span class="n-ajuda">${esc(UI.dataCurta(e.prazo))}</span>`;
  const t = n < 0 ? 'Prazo encerrado' : n === 0 ? 'Prazo hoje' : n === 1 ? 'Falta 1 dia' : `Faltam ${n.toLocaleString('pt-BR')} dias`;
  return `${n < 0 ? UI.estado('vencido', t) : n <= 30 ? UI.estado('espera', t, { tom:n <= 7 ? 'erro' : 'atencao' }) : `<b class="fin-falta">${t}</b>`} <span class="n-ajuda">${esc(UI.dataCurta(e.prazo))}</span>`;
}
const finProgresso = (feitos, total) => total ? `<span class="fin-prog"><span class="n-prog" aria-hidden="true"><i style="--p:${Math.round(feitos / total * 100)}%"></i></span>${feitos} de ${total}</span>` : '';

/* ---------- a lista ---------- */
async function finLista(){
  const topo = () => riTopo('financiamento', '<a class="btn solid" href="#/ri/financiamento/importar" id="fin-importar">Importar edital</a>');
  const aqui = riEspera(topo());
  const [{ data, error }] = await Promise.all([sb.rpc('ri_editais_listar'), riCarregar().catch(() => null)]);
  if (!aqui()) return;
  if (error || data?.status !== 'ok') return riFalhou(error, data);
  FIN.lista = data.editais;
  const linhas = FIN_GRUPOS.flatMap(([g]) => FIN.lista.filter(e => finGrupo(e) === g).sort((a, b) => (a.prazo || '9999').localeCompare(b.prazo || '9999')));
  const financiadores = [...new Set(linhas.map(e => e.financiador).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  $('#main').innerHTML = topo() + UI.tabela({ id:'ri-editais', rotulo:'Editais', linhas, conta:['edital', 'editais'], nomeDe:e => e.titulo, href:e => '#/ri/financiamento/' + e.id, grupo:finGrupo,
    busca:{ exemplo:'Título, financiador ou tema', texto:e => [e.titulo, e.financiador, e.chamada, e.codigo, ...(e.temas || [])].filter(Boolean).join(' ') },
    filtros:[{ chave:'status', nome:'Situação', todos:'Todas', opcoes:FIN_STATUS.filter(([k]) => linhas.some(e => e.status === k)), valor:e => e.status }, { chave:'financiador', nome:'Financiador', todos:'Todos', opcoes:financiadores.map(f => [f, f]), valor:e => e.financiador || '' }],
    colunas:[
      { chave:'titulo', nome:'Edital', cel:'nome', ordena:false, valor:e => e.titulo, html:e => `${esc(e.titulo)}<small>${esc([e.financiador, finRot(FIN_TIPOS, e.tipo), e.codigo].filter(Boolean).join(', '))}</small>` },
      { chave:'prazo', nome:'Prazo', ordena:false, valor:e => e.prazo || '', html:finPrazo },
      { chave:'status', nome:'Situação', ordena:false, valor:e => finRot(FIN_STATUS, e.status), html:e => UI.estado(FIN_ESTADO[e.status], finRot(FIN_STATUS, e.status)) },
      { chave:'etapa', nome:'Próxima etapa', cel:'rot', ordena:false, valor:e => e.proxima_etapa?.etapa || '', html:e => e.proxima_etapa ? `${esc(e.proxima_etapa.etapa)} <span class="n-ajuda">${esc(UI.dataCurta(e.proxima_etapa.data))}</span>` : '' },
      { chave:'checklist', nome:'Checklist', cel:'rot', ordena:false, valor:e => e.checklist_total ? `${e.checklist_feitos} de ${e.checklist_total}` : '', html:e => finProgresso(e.checklist_feitos, e.checklist_total) },
      { chave:'valor', nome:'Valor máximo', num:true, cel:'rot', ordena:false, valor:e => e.valor_maximo ?? '', html:e => esc(finMoeda(e.valor_maximo)) },
      { chave:'submete', nome:'Quem submete', cel:'rot', ordena:false, valor:finSubmete },
      { chave:'chamada', nome:'Chamada', escondida:true, valor:e => e.chamada || '' }, { chave:'responsavel', nome:'Responsável', escondida:true, valor:e => e.responsavel_nome || '' }, { chave:'temas', nome:'Temas', escondida:true, valor:e => (e.temas || []).join(', ') }, { chave:'link', nome:'Página', escondida:true, valor:e => e.link || '' }],
    csv:'editais-ri.csv', vazio:{ titulo:'Nenhum edital registrado.', acaoHtml:'<a class="btn solid" href="#/ri/financiamento/importar">Importar edital</a>' } });
}

/* ---------- importar: colar ou abrir o .md, conferir, criar ---------- */
async function finImportar(){
  const cab = () => UI.cab({ titulo:'Importar edital', voltar:FIN_VOLTAR });
  const aqui = riEspera(cab());
  try { await riCarregar(); } catch(e){ return aqui() && riFalhou(e); }
  if (!aqui()) return;
  $('#main').innerHTML = cab() + `<div class="fin-imp"><div>${UI.secao({ titulo:'Texto do edital', info:'O texto segue o formato do README. Para gerar com um agente de IA, entregue o README, o edital e as instruções, e cole aqui a resposta.',
      acaoHtml:`<label class="btn ghost mini fin-abrir">Abrir arquivo<input type="file" id="fin-arq" class="sr" accept=".md,.markdown,.txt,text/markdown,text/plain"></label>`,
      corpoHtml:UI.campo({ id:'fin-texto', rotulo:'Texto em Markdown', linhas:22, exemplo:'---\ntitulo: Programa Centelha\nfinanciador: FAPEMIG\nprazo: 30/11/2026\n---', extra:{ spellcheck:'false', class:'fin-mono' } })
        + `<div class="n-acoes"><button type="button" class="btn ghost mini" id="fin-readme">Baixar README</button><button type="button" class="btn ghost mini" id="fin-pedido">Copiar instruções para IA</button></div>` })}</div>
      <div>${UI.secao({ titulo:'Prévia', corpoHtml:`<div id="fin-prev" aria-live="polite"></div><p class="n-erro" id="fin-erro" role="alert"></p><div class="n-acoes"><button type="button" class="btn solid" id="fin-criar" disabled>Criar edital</button></div>` })}</div></div>`;
  const ler = () => finPrevia($('#fin-texto').value); ler();
  $('#fin-texto').addEventListener('input', ler);
  $('#fin-arq').addEventListener('change', async e => { const f = e.target.files?.[0]; if (!f) return; $('#fin-texto').value = await f.text(); e.target.value = ''; ler(); });
  $('#fin-readme').addEventListener('click', () => NRO.baixar('README-editais.md', FIN_README, 'text/markdown;charset=utf-8'));
  $('#fin-pedido').addEventListener('click', () => { navigator.clipboard?.writeText(FIN_PEDIDO); toast('Instruções copiadas.'); });
  $('#fin-criar').addEventListener('click', e => NRO.ocupado(e.currentTarget, async () => {
    const texto = $('#fin-texto').value, { p } = finLerTexto(texto); $('#fin-erro').textContent = '';
    if (!p.titulo) return;
    p.fonte_md = texto;
    const { data, error } = await sb.rpc('ri_edital_salvar', { p });
    if (error || data?.status !== 'ok'){ $('#fin-erro').textContent = data?.campo ? `O edital não foi criado. Confira "${data.campo}" no texto.` : motivoRPC(data, error, 'Não foi possível criar o edital'); return; }
    toast('Edital criado.'); location.replace('#/ri/financiamento/' + data.id);
  }));
}
const finAvisos = avisos => avisos.length ? UI.nota('atencao', `<b>${riConta(avisos.length, 'aviso', 'avisos')}</b><ul class="fin-avisos">${avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`) : '';
function finPrevia(texto){
  const prev = $('#fin-prev'), bt = $('#fin-criar');
  if (!texto.trim()){ prev.innerHTML = riNada('Nenhum texto colado.'); bt.disabled = true; return; }
  const { p, avisos } = finLerTexto(texto), e = { ...p, status:p.status || 'radar', proponente:p.proponente || 'coordenador', tipo:p.tipo || 'pesquisa' };
  prev.innerHTML = finAvisos(avisos) + (p.titulo ? `<h3 class="fin-tit">${esc(p.titulo)}</h3>${UI.pares([['Financiador', esc(e.financiador || '')], ['Tipo', esc(finRot(FIN_TIPOS, e.tipo))], ['Situação', UI.estado(FIN_ESTADO[e.status], finRot(FIN_STATUS, e.status))], ['Prazo', finPrazo(e)],
      ['Valor máximo', esc(finMoeda(e.valor_maximo))], ['Quem submete', esc(finSubmete(e))], ['Cronograma', riConta(p.cronograma.length, 'etapa', 'etapas')], ['Checklist', riConta(p.checklist.length, 'item', 'itens')], ['Arranjo', riConta(p.arranjo.length, 'regra', 'regras')], ['Descrição', p.corpo ? 'Incluída' : '']])}` : '');
  bt.disabled = !p.titulo;
}

/* ---------- um edital ---------- */
async function finEdital(id, foco){
  const mesmo = $('#fin-edital')?.dataset.id === String(id), aqui = mesmo ? () => location.hash === '#/ri/financiamento/' + id : riEspera(UI.cab({ titulo:'Edital', voltar:FIN_VOLTAR }));
  let e;
  try {
    const [, r] = await Promise.all([riCarregar(), sb.rpc('ri_edital_ler', { p_id:id })]);
    if (!aqui()) return;
    if (r.data?.status === 'nao_encontrado'){ $('#main').innerHTML = UI.cab({ titulo:'Edital', voltar:FIN_VOLTAR }) + UI.vazio({ titulo:'Edital não encontrado.', texto:'O link pode estar errado ou o edital foi excluído.' }); return; }
    if (r.error || r.data?.status !== 'ok') return riFalhou(r.error, r.data);
    e = r.data.edital;
  } catch(x){ return aqui() && riFalhou(x); }
  const feitos = e.checklist.filter(c => c.feito).length, atrasada = c => !c.feito && c.data && c.data < hojeISO(), sn = v => v == null ? '' : v ? 'Sim' : 'Não';
  const marca = (lista, c, i, texto, fim) => `<li><label class="check"><input type="checkbox" data-marca="${lista}" data-i="${i}"${c.feito ? ' checked' : ''}><span class="t">${esc(texto)}</span></label>${fim || ''}</li>`;
  const principal = UI.secao({ id:'fin-prazo', titulo:'Prazo', corpoHtml:`<p class="fin-prazo">${finPrazo(e)}</p>${e.proxima_etapa ? `<p class="n-ajuda">Próxima etapa: ${esc(e.proxima_etapa.etapa)}, ${esc(UI.dataCurta(e.proxima_etapa.data))}</p>` : ''}` })
    + UI.secao({ titulo:'Checklist', id:'fin-checklist', acaoHtml:finProgresso(feitos, e.checklist.length), corpoHtml:e.checklist.length ? `<ul class="fin-marcas">${e.checklist.map((c, i) => marca('checklist', c, i, c.item)).join('')}</ul>` : riNada('Sem checklist no texto do edital.') })
    + UI.secao({ titulo:'Cronograma', id:'fin-cronograma', corpoHtml:e.cronograma.length ? `<ol class="fin-marcas crono">${e.cronograma.map((c, i) => marca('cronograma', c, i, c.etapa, `<span class="fin-dt">${atrasada(c) ? UI.estado('vencido', UI.dataCurta(c.data)) : `<span class="n-ajuda">${c.data ? esc(UI.dataCurta(c.data)) : 'Sem data'}</span>`}</span>`)).join('')}</ol>` : riNada('Sem cronograma no texto do edital.') })
    + (e.arranjo.length ? UI.secao({ titulo:'Arranjo', info:'As regras que mudam de edital para edital.', corpoHtml:UI.pares(e.arranjo.map(a => [a.rotulo, esc(a.valor)])) }) : '')
    + (e.corpo ? UI.secao({ titulo:'Descrição', corpoHtml:`<div class="fin-corpo">${md(e.corpo)}</div>` }) : '')
    + (e.notas ? UI.secao({ titulo:'Notas', corpoHtml:`<p class="ri-prosa">${esc(e.notas)}</p>` }) : '');
  const data = d => d ? esc(UI.dataCurta(d)) : '';
  const lateral = UI.secao({ corpoHtml:UI.campo({ id:'fin-status', rotulo:'Situação', valor:e.status, opcoes:FIN_STATUS }) })
    + UI.secao({ titulo:'Dados', corpoHtml:(e.resumo ? `<p class="ri-prosa ri-resumo">${esc(e.resumo)}</p>` : '') + UI.pares([['Financiador', e.financiador_id ? `<a href="#/ri/${e.financiador_id}">${esc(e.financiador)}</a>` : esc(e.financiador || '')],
        ['Chamada', esc(e.chamada || '')], ['Valor máximo', esc(finMoeda(e.valor_maximo))], ['Solicitado', esc(finMoeda(e.valor_solicitado))], ['Aprovado', esc(finMoeda(e.valor_aprovado))], ['Contrapartida', esc(e.contrapartida || '')],
        ['Abertura', data(e.abertura)], ['Resultado', data(e.resultado)], ['Duração', e.duracao_meses ? riConta(e.duracao_meses, 'mês', 'meses') : ''],
        ['Proponente', esc(finRot(FIN_PROPONENTES, e.proponente))], ['Quem envia', esc(e.responsavel_submissao || '')], ['Pela UFMG', sn(e.pela_ufmg)], ['Outro grupo', esc(e.outro_grupo || '')], ['Empresa', esc(e.empresa || '')],
        ['Responsável', esc(e.responsavel_nome || '')], ['Equipe', esc((e.equipe_nomes || []).map(m => m.nome).join(', '))], ['Temas', (e.temas || []).map(t => `<span class="n-tag">${esc(t)}</span>`).join(' ')],
        ['Atualizado', `${esc(UI.quando(e.atualizado_em))}${e.atualizado_por_nome ? ', por ' + esc(e.atualizado_por_nome) : ''}`]]) })
    + ((e.contatos_lista || []).length ? UI.secao({ titulo:'Contatos', corpoHtml:UI.lista(e.contatos_lista.map(c => UI.item({ href:'#/ri/' + c.id, iconeHtml:riBola(RI.porId.get(c.id) || {}), titulo:c.nome || 'Contato excluído' }))) }) : '');
  $('#main').innerHTML = UI.cab({ titulo:e.titulo, voltar:FIN_VOLTAR, meta:[UI.estado(FIN_ESTADO[e.status], finRot(FIN_STATUS, e.status)), ...[e.codigo, e.financiador, finRot(FIN_TIPOS, e.tipo)].filter(Boolean).map(x => `<span>${esc(x)}</span>`)],
      acoes:[e.link ? `<a class="btn ghost" href="${esc(e.link)}" target="_blank" rel="noopener">Abrir edital</a>` : '', '<button type="button" class="btn ghost" id="fin-editar">Editar texto</button>'] })
    + `<div class="n-objeto" id="fin-edital" data-id="${id}"><div>${principal}</div><aside class="n-lateral">${lateral}</aside></div>`;
  if (foco) $(foco)?.focus({ preventScroll:true });
  $('#fin-status').addEventListener('change', async ev => {
    const novo = ev.target.value, { data:d } = await sb.rpc('ri_edital_status', { p_id:id, p_status:novo });
    if (d?.status !== 'ok'){ ev.target.value = e.status; return toast('Não foi possível mudar a situação. Tente de novo.', true); }
    toast('Situação: ' + finRot(FIN_STATUS, novo).toLowerCase() + '.'); finEdital(id, '#fin-status');
  });
  $('#fin-edital').querySelectorAll('[data-marca]').forEach(cx => cx.addEventListener('change', async () => {
    const { data:d } = await sb.rpc('ri_edital_marcar', { p_id:id, p_lista:cx.dataset.marca, p_indice:+cx.dataset.i, p_feito:cx.checked });
    if (d?.status !== 'ok'){ cx.checked = !cx.checked; return toast('Não foi possível marcar. Tente de novo.', true); }
    finEdital(id, `[data-marca="${cx.dataset.marca}"][data-i="${cx.dataset.i}"]`);
  }));
  $('#fin-editar').addEventListener('click', () => finEditarTexto(e));
}
function finEditarTexto(e){
  const d = riJanela({ titulo:'Texto do edital', info:'Ao salvar, a página do edital é refeita com este texto. O que já foi marcado vem com [x].', tamanho:'imensa', persistente:true,
    extraHtml:'<button type="button" class="btn perigo" id="fin-excluir">Excluir</button>',
    corpoHtml:UI.campo({ id:'fin-ed-txt', rotulo:`Texto de ${e.codigo || e.titulo}`, linhas:20, valor:finParaTexto(e), extra:{ spellcheck:'false', class:'fin-mono' } }) + '<div id="fin-ed-avisos" aria-live="polite"></div>',
    aoSalvar:async () => {
      const t = $('#fin-ed-txt').value, { p } = finLerTexto(t);
      if (!riConferir([['fin-ed-txt', !!p.titulo, 'Falta o título. Inclua "titulo:" no cabeçalho.']])) return false;
      const { data, error } = await sb.rpc('ri_edital_salvar', { p:{ ...p, id:e.id, notas:e.notas, fonte_md:t } });
      if (error || data?.status !== 'ok'){ $('#ri-jan-er').textContent = data?.campo ? `O edital não foi salvo. Confira "${data.campo}" no texto.` : motivoRPC(data, error, 'Não foi possível salvar'); return false; }
      toast('Edital salvo.'); finEdital(e.id);
    } });
  const avisar = () => { $('#fin-ed-avisos').innerHTML = finAvisos(finLerTexto($('#fin-ed-txt').value).avisos); };
  $('#fin-ed-txt').addEventListener('input', avisar); avisar();
  d.querySelector('#fin-excluir').addEventListener('click', async () => {
    if (!await NRO.perguntar({ titulo:`Excluir ${e.titulo}?`, texto:'O cronograma, o checklist e a descrição somem de vez.', botao:'Excluir', perigo:true })) return;
    const { data, error } = await sb.rpc('ri_edital_excluir', { p_id:e.id });
    if (error || data?.status !== 'ok') return toast(motivoRPC(data, error, 'Não foi possível excluir'), true);
    d.close(); toast('Edital excluído.'); location.replace('#/ri/financiamento');
  });
}
