/* ============================================================
   MÓDULO · APROVEITAMENTO DE AACC
   O pedido de aproveitamento da participação na equipe como Atividade
   Acadêmica Curricular Complementar, nos termos da Resolução nº 02/2019
   da Congregação da Escola de Engenharia da UFMG. O relatório é escrito
   no template LaTeX do brand (templates/aacc); o portal conduz o resto:

   1. A FICHA. Os campos do recadastro (com os pronomes, com que o
      relatório concorda) e os dados acadêmicos: o curso, de uma lista
      (AAC_CURSOS, a mesma de nro/competencias.tex, que escolhe as
      competências do relatório), a matrícula e o semestre de ingresso.
      A entrada e a saída da equipe são do Depto. de Pessoal: é por elas
      que se contam os semestres.
   2. O ENQUADRAMENTO. O painel com o que a resolução permite (CATALOGO,
      o mesmo de nro/aproveitamento.tex e do DocNRO.AACC) e os semestres
      letivos que contam, pela mesma regra da classe LaTeX. O OUT é para
      o curso que segue a norma de outro Colegiado. Guardar cria o
      pedido, AAC-7, cujo relatório é o NRO-PES-020-7.
   3. O RELATÓRIO. O ZIP do template com o soma.tex do pedido (o que o
      SOMA sabe da pessoa), para abrir no Overleaf.
   4. O ENVIO. O PDF compilado em modo final: a tela lê os metadados que
      o template escreve (pdf-lib), confere o que o banco vai conferir,
      calcula o SHA-256, sobe para o bucket "aproveitamento" e envia.
   Depois, as etapas (uma pessoa de cada grupo, na ordem da
   configuração), o professor orientador indicado na última, pelo link
   pessoal (aproveitamento/index.html), e a folha de aprovação, que a
   tela põe no lugar da folha reservada do relatório na hora de baixar.

   Rotas (nucleo/servicos.js desce este módulo e chama):
     #/servicos/aproveitamento             o meu pedido
     #/servicos/aproveitamento/aprovar     os que esperam a minha decisão
     #/servicos/aproveitamento/todos       os que posso ver
     #/servicos/aproveitamento/config      as etapas e o professor (admin e Depto. de Pessoal)
     #/servicos/aproveitamento/AAC-7       um pedido
   membro.neurodynamics.dev/aproveitamento leva para a primeira.

   Precisa da migração db/2.20.0_aproveitamento.sql.

   Desenha com a biblioteca (UI e NRO). Depende da casca para: sb, $, esc,
   norm, state, toast, fmtD, falha, motivoRPC, carregarLib, registrarBusca,
   precisaDocNRO, hojeISO. Vale também no modo restrito (quem saiu da equipe).
   ============================================================ */

const aac = { meu:null, lista:null, atual:null, cfg:null, pdf:null, sel:null, ficha:false, abertos:new Set() };

/* local, como o jsPDF e o pdf-lib do termo (2.19.1): nada de CDN de terceiros */
const AAC_CDN_PDFLIB = 'vendor/pdf-lib-1.17.1.min.js';
const AAC_CDN_JSZIP  = 'vendor/jszip-3.10.1.min.js';
const AAC_EXEMPLO    = 'https://brand.neurodynamics.dev/assets/exemplo-relatorio-aacc.pdf';

/* a marca de UI.estado e a palavra */
const AAC_STATUS = { preparacao:['rascunho', 'Em preparação'], analise:['espera', 'Em análise'], devolvido:['recusado', 'Devolvido'],
  professor:['andamento2', 'Com o professor'], concluido:['aprovado', 'Aprovado'], cancelado:['cancelado', 'Cancelado'] };
const aacEstado = st => UI.estado(...(AAC_STATUS[st] || ['aberto', st]));

/* O que a resolução permite pela participação na equipe, e o OUT, para
   quem é de curso fora da Escola de Engenharia. É o catálogo do template
   (nro/aproveitamento.tex): mudou lá, muda aqui e no DocNRO.AACC. As
   atividades que contam à parte se indicam no próprio relatório,
   atividade por atividade. */
const AAC_CATALOGO = {
  EQC: { nome:'Participação em equipe de competição estudantil', disp:'art. 1º, II, c; art. 11', base:'semestre', cred:3,
         regra:'3 créditos por semestre letivo', quando:'A equipe compete no Cybathlon com a tecnologia que concebe, projeta e monta, e a participação está registrada no SIEX (Competição Cybathlon 2024, nº 205234).' },
  EXT: { nome:'Projeto de extensão com vínculo formal', disp:'art. 1º, I, c; arts. 3º e 8º', base:'semestre', cred:3, sem:'siex',
         regra:'3 créditos por semestre com registro na ação do SIEX', quando:'Só nos semestres com registro na equipe da ação de extensão Competição Cybathlon 2024 (SIEX nº 205234).' },
  VPC: { nome:'Vivência profissional complementar', disp:'art. 1º, IV, a; art. 17', base:'horas', cred:1, unidade:300,
         regra:'1 crédito a cada 300 horas', quando:'A alternativa para o Colegiado que não acolher as anteriores; rende menos créditos.' },
  OUT: { nome:'Outro enquadramento', disp:'a norma do Colegiado', base:'colegiado', fora:true,
         regra:'Créditos definidos pelo Colegiado', quando:'Para curso que não segue a Resolução 02/2019 da Escola de Engenharia: o relatório cita a norma do seu Colegiado, e ele define os créditos. Sem alternativas.' }
};
/* Os cursos: as engenharias da UFMG e os cursos da EEFFTO, da Faculdade
   de Medicina, da Escola de Enfermagem, do ICEx e da FACE. É a lista de
   nro/competencias.tex: o nome escolhe as competências da Parte IV do
   relatório. Curso fora dela usa as competências gerais. */
const AAC_CURSOS = [
  ['Escola de Engenharia', ['Engenharia Aeroespacial', 'Engenharia Ambiental', 'Engenharia Civil', 'Engenharia de Computação',
    'Engenharia de Controle e Automação', 'Engenharia de Materiais', 'Engenharia de Minas', 'Engenharia de Produção', 'Engenharia de Sistemas',
    'Engenharia Elétrica', 'Engenharia Mecânica', 'Engenharia Metalúrgica', 'Engenharia Química']],
  ['Instituto de Ciências Agrárias', ['Engenharia Agrícola e Ambiental', 'Engenharia de Alimentos', 'Engenharia Florestal']],
  ['EEFFTO', ['Educação Física', 'Fisioterapia', 'Terapia Ocupacional']],
  ['Faculdade de Medicina', ['Fonoaudiologia', 'Medicina', 'Tecnologia em Radiologia']],
  ['Escola de Enfermagem', ['Enfermagem', 'Gestão de Serviços de Saúde', 'Nutrição']],
  ['ICEx', ['Ciência da Computação', 'Ciência de Dados', 'Estatística', 'Física', 'Matemática', 'Matemática Computacional', 'Química',
    'Química Tecnológica', 'Sistemas de Informação']],
  ['FACE', ['Administração', 'Ciências Atuariais', 'Ciências Contábeis', 'Ciências Econômicas', 'Controladoria e Finanças',
    'Relações Econômicas Internacionais']]
];
const AAC_CURSO_LISTA = AAC_CURSOS.flatMap(([, l]) => l);
const AAC_UNIDADES = ['Escola de Engenharia', 'Instituto de Ciências Exatas (ICEx)', 'Escola de Educação Física, Fisioterapia e Terapia Ocupacional (EEFFTO)',
  'Faculdade de Medicina', 'Escola de Enfermagem', 'Faculdade de Ciências Econômicas (FACE)', 'Instituto de Ciências Biológicas (ICB)',
  'Instituto de Ciências Agrárias (ICA)'];
/* os pronomes: a forma masculina, a feminina e a neutra */
const aacPron = (p, m, f, n) => { const x = String(p || '').toLowerCase(); return x === 'ela' ? f : x === 'elu' ? n : m; };
const AAC_ITENS = 'Contam à parte, indicadas atividade por atividade no relatório (art. 7º): publicação (1 a 3 créditos, art. 9º), '
  + 'organização de evento técnico-científico (1 crédito a cada 7,5 h de evento, art. 14), participação em evento (1 a cada 15 h, art. 14), '
  + 'curso presencial ou a distância (1 a cada 15 h, art. 15) e voluntariado (1 a cada 15 h, art. 12).';

/* os campos da ficha que a página confere: os obrigatórios travam o
   download do template */
const AAC_CAMPOS = [
  { k:'email_pessoal', l:'E-mail pessoal', t:'email' },
  { k:'telefone', l:'Telefone', ph:'(31) 99999-0000' },
  { k:'cpf', l:'CPF', ph:'000.000.000-00' },
  { k:'data_nascimento', l:'Data de nascimento', t:'date' },
  { k:'endereco', l:'Endereço', full:true },
  { k:'cidade_origem', l:'Cidade de origem' },
  { k:'instituicao', l:'Instituição de ensino', ph:'UFMG' },
  { k:'curso', l:'Curso', curso:true },
  { k:'matricula', l:'Matrícula' },
  { k:'periodo_ingresso', l:'Semestre de ingresso no curso', ph:'2022/2' },
  { k:'genero', l:'Gênero' },
  { k:'pronomes', l:'Pronomes', opcoes:[['ela', 'ela/dela'], ['ele', 'ele/dele'], ['elu', 'elu/delu']] },
  { k:'autodeclaracao_racial', l:'Autodeclaração racial', lista:['Branca','Preta','Parda','Amarela','Indígena','Prefiro não declarar'] }
];
const AAC_ROT_CAMPO = Object.fromEntries(AAC_CAMPOS.map(c => [c.k, c.l]));

const AAC_MOTIVO = {
  incompleto: 'A ficha está incompleta: complete o passo 1.',
  em_andamento: 'O pedido está em análise: o enquadramento não muda agora.',
  fora_de_envio: 'O pedido não está esperando o envio do relatório.',
  sem_grupo: 'Uma etapa da aprovação está sem grupo. Avise o Depto. de Pessoal.',
  sem_arquivo: 'O PDF não chegou ao armazenamento. Envie de novo.',
  nao_template: 'Este PDF não foi gerado pelo template do relatório de AACC.',
  exemplo: 'Este é o PDF do exemplo, não o seu relatório.',
  outro_pedido: 'O PDF é de outro pedido: baixe o soma.tex deste pedido e compile de novo.',
  rascunho: 'O PDF está em rascunho: troque "rascunho" por "final" na linha do \\documentclass e compile de novo.',
  pendencias: 'O PDF ainda tem pendências: a lista está logo depois dos quadros do pedido.',
  outro_enquadramento: 'O enquadramento do PDF é outro: baixe o soma.tex de novo e compile.',
  sem_folha: 'O PDF não tem a folha reservada ao SOMA: compile de novo com o template.',
  fora_de_aprovacao: 'O pedido não está nesta etapa.',
  propria: 'Quem pediu não decide o próprio pedido.',
  ja_aprovou: 'Você já aprovou esta versão em outra etapa: outra pessoa do grupo decide esta.',
  dominio: 'O e-mail do professor precisa ser institucional.',
  fora_do_professor: 'O pedido não está com o professor.',
  nao_concluido: 'Só se reabre um pedido aprovado.',
  outro_aberto: 'Há outro pedido em aberto desta pessoa.',
  fechado: 'O pedido já está fechado.',
  em_uso: 'Há pedido em análise numa etapa que deixaria de existir.',
  nao_emitido: 'A folha de aprovação ainda não foi emitida.'
};
const AAC_CAMPO_MSG = {
  principal: 'Escolha o enquadramento principal.', alternativas: 'Alternativa inválida.',
  siex: 'Marque os semestres com registro no SIEX (só os que contam).',
  outro: 'Informe o nome do enquadramento na norma do seu Colegiado.', norma: 'Informe a norma do seu Colegiado.',
  normacurta: 'A forma curta da norma tem até 80 caracteres.',
  pronomes: 'Escolha os pronomes: ela, ele ou elu.',
  professor_nome: 'Informe o nome completo do professor.', professor_titulo: 'Informe o título do professor.',
  professor_departamento: 'Informe o departamento do professor.', professor_unidade: 'Informe a unidade acadêmica do professor.',
  professor_email: 'Informe um e-mail válido.', pdf_url: 'Não foi possível gerar o link do PDF.',
  parecer: 'Informe o motivo (até 1.200 caracteres).', motivo: 'Informe o motivo.', etapas: 'Confira as etapas.'
};
const aacMotivo = (data, error, padrao) => {
  if (error) return motivoRPC(null, error, padrao);
  if (data?.status === 'invalido' && data.campo)
    return AAC_CAMPO_MSG[data.campo] || (AAC_ROT_CAMPO[data.campo] ? `Confira o campo ${AAC_ROT_CAMPO[data.campo]}.` : motivoRPC(data, null, padrao));
  if (data?.status === 'dominio') return `O e-mail do professor precisa ser @${data.dominio}.`;
  if (data?.status === 'pendencias' && data.pendencias && data.pendencias !== '?') return `O PDF ainda tem ${data.pendencias} ${data.pendencias === '1' ? 'pendência' : 'pendências'}.`;
  return AAC_MOTIVO[data?.status] || motivoRPC(data, null, padrao);
};

/* quem está no modo restrito não tem Pedidos: volta ao Início */
const AAC_TITULO = 'Aproveitamento de AACC', aacVoltar = () => state.restrito ? ['Início', '#/'] : ['Pedidos', '#/pedidos'], AAC_VOLTAR = [AAC_TITULO, '#/servicos/aproveitamento'];
const aacEspera = (titulo = AAC_TITULO, voltar = aacVoltar()) => { $('#main').innerHTML = UI.cab({ voltar, titulo }) + UI.esqueleto(4); };
function aacSemLeitura(erro){
  const falta = /PGRST20[25]|42883|42P01/.test(erro?.code || '') || /could not find|does not exist/i.test(erro?.message || '');
  $('#main').innerHTML = UI.cab({ voltar:aacVoltar(), titulo:AAC_TITULO }) + UI.nota('erro', falta
    ? '<b>Esta parte espera uma atualização do banco.</b> Avise o administrador: falta aplicar db/2.20.0_aproveitamento.sql.'
    : `<b>Não consegui ler agora.</b> ${esc(erro?.message || '')} Confira a conexão e tente de novo.<div class="n-acoes"><button type="button" class="btn ghost" onclick="location.reload()">Tentar de novo</button></div>`);
}
const aacN = (n, um, muitos) => `${n} ${Number(n) === 1 ? um : muitos}`;
const aacMesAno = iso => { if (!/^\d{4}-\d{2}/.test(String(iso || ''))) return 'sem data';
  const [a, m] = String(iso).split('-'); return `${['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][+m - 1]}/${a}`; };
const aacGere = () => ['admin', 'pessoal'].includes(state.perfil?.papel);
const aacVirgula = n => String(n == null ? '' : n).replace('.', ',');

/* ---------------- a rota ---------------- */
async function pageAproveitamento(sub2){
  const s = String(sub2 || '');
  if (/^aac-\d+$/i.test(s)) return aacPagina(s.toUpperCase());
  if (s === 'config') return aacGere() ? aacConfig() : (location.hash = '#/servicos/aproveitamento');
  if (s === 'aprovar' || s === 'todos') return aacLista(s);
  return aacMeu();
}
function aacSecoes(atual){
  const m = aac.meu || {}, aprova = m.aprovador || m.gere || aacGere();
  return aprova ? UI.secoes([['meu', 'Meu pedido', '#/servicos/aproveitamento'],
    ['aprovar', 'Para aprovar', '#/servicos/aproveitamento/aprovar', (aac.lista || []).filter(p => p.posso_decidir).length],
    ['todos', 'Todos', '#/servicos/aproveitamento/todos'], aacGere() && ['config', 'Configurações', '#/servicos/aproveitamento/config']], atual, AAC_TITULO) : '';
}
async function aacCarregarLista(){
  const { data, error } = await sb.rpc('aacc_lista');
  aac.lista = !error && Array.isArray(data) ? data : [];
  return !error;
}

/* ============================================================
   O MEU PEDIDO: os quatro passos
   ============================================================ */
async function aacMeu(){
  const aqui = location.hash; if (!$('#aac-p1')) aacEspera();
  const [m] = await Promise.all([sb.rpc('aacc_meu'), aacCarregarLista()]);
  if (location.hash !== aqui) return;
  if (m.error) return aacSemLeitura(m.error);
  aac.meu = m.data || {};
  if (aac.meu.status !== 'ok'){
    $('#main').innerHTML = UI.cab({ voltar:aacVoltar(), titulo:AAC_TITULO }) + aacSecoes('meu') + UI.nota(aac.meu.status === 'sem_registro' ? 'atencao' : 'erro',
      esc(aac.meu.status === 'sem_registro' ? MOTIVO_RPC.sem_registro : aacMotivo(aac.meu, null, 'Não foi possível ler a ficha')));
    return;
  }
  /* o cancelado vai para os anteriores: a pessoa pode abrir outro */
  if (aac.meu.pedido?.status === 'cancelado'){
    const x = aac.meu.pedido;
    aac.meu.anteriores = [{ id:x.id, codigo:x.codigo, status:x.status, concluido_em:null, emitido:null }, ...(aac.meu.anteriores || [])];
    aac.meu.pedido = null;
  }
  const p = aac.meu.pedido;
  aac.sel = aacSelecaoDe(p);
  aac.pdf = null; aac.abertos.clear();
  aacMeuDesenhar();
}
/* o enquadramento na tela: o do pedido, ou a sugestão (EQC, com VPC de alternativa) */
function aacSelecaoDe(p){
  const ped = p?.pedido || {};
  return { principal: ped.principal || 'EQC', alternativas: ped.alternativas || (p ? [] : ['VPC']),
           siex: ped.siex || [], colegiado: ped.colegiado || '',
           outro: ped.outro || '', norma: ped.norma || '', normacurta: ped.normacurta && ped.normacurta !== ped.norma ? ped.normacurta : '' };
}
const aacConta = () => (aac.meu.semestres || []).filter(s => s.situacao === 'conta');

/* onde o pedido está, dos cinco passos */
const aacAgora = (p, bl) => bl.length ? 0 : !p || aac.editandoEnq ? 1 : p.status === 'preparacao' ? (aac.pdf ? 3 : 2) : p.status === 'devolvido' ? 3 : 4;
function aacMeuDesenhar(){
  const m = aac.meu, d = m.membro || {}, p = m.pedido, bl = m.bloqueios || [], st = p?.status;
  const andando = ['analise', 'professor', 'concluido'].includes(st), pode = !p || ['preparacao', 'devolvido'].includes(st);
  const passo1 = bl.length === 0, passo2 = !!p && !!p.pedido?.principal;
  const ped = p?.pedido || {}, enq = ped.principal === 'OUT' ? (ped.outro || 'Outro enquadramento') : AAC_CATALOGO[ped.principal]?.nome || '';
  $('#main').innerHTML = `${UI.cab({ voltar:aacVoltar(), titulo:AAC_TITULO, guia:'A sua participação na equipe como atividade complementar do curso, pela Resolução 02/2019 da Escola de Engenharia.' })}
    ${aacSecoes('meu')}
    <div class="n-objeto"><div class="dec-col">
      ${aacOnde(d, p, bl)}
      ${aacPasso(1, 'A ficha e os dados acadêmicos', passo1 ? 'feito' : 'atual', () => aacPassoFicha(d, bl, pode), [d.curso, d.matricula].filter(Boolean).join(', ') || 'Completa')}
      ${aacPasso(2, 'O enquadramento', !passo1 ? 'trava' : passo2 && !aac.editandoEnq ? 'feito' : 'atual', () => aacPassoEnquadramento(pode && passo1), `${ped.principal || ''}, ${enq}`)}
      ${aacPasso(3, 'O relatório', !passo2 ? 'trava' : andando ? 'feito' : 'atual', () => aacPassoRelatorio(p, passo2), `Template do ${p?.codigo || ''}`)}
      ${aacPasso(4, 'O envio do PDF', !passo2 ? 'trava' : andando ? 'feito' : 'atual', () => aacPassoEnvio(p, passo2 && pode), p?.versao ? `Versão ${p.versao}, enviada ${UI.quando(p.enviado_em)}` : '')}
    </div>
    <aside class="n-lateral">
      ${UI.secao({ titulo:'Como funciona', corpoHtml:`<ul class="dec-fatos">
        <li>${UI.ic('formulario', 'p')}<span>Confira a ficha e escolha o enquadramento.</span></li>
        <li>${UI.ic('baixar', 'p')}<span>Baixe o template e escreva o relatório no Overleaf.</span></li>
        <li>${UI.ic('visto', 'p')}<span>O PDF final passa por uma pessoa de cada etapa da equipe e pelo professor orientador.</span></li>
        <li>${UI.ic('certificado', 'p')}<span>Aprovado, ele sai com a folha de aprovação, que se confere em auth.neurodynamics.dev, para entregar ao Colegiado.</span></li></ul>` })}
      ${(m.anteriores || []).length ? UI.secao({ titulo:'Pedidos anteriores', corpoHtml:UI.lista(m.anteriores.map(x => UI.item({ href:'#/servicos/aproveitamento/' + x.codigo, quebra:true, titulo:x.codigo,
        detalhe:x.concluido_em ? `Aprovado ${UI.quando(x.concluido_em)}` : '', fimHtml:aacEstado(x.status) }))) }) : ''}
      ${p ? `<div class="n-acoes">${st === 'concluido' ? `<button type="button" class="btn ghost" onclick="aacPedeMotivo('reabrir','${esc(p.id)}')">Reabrir o pedido</button>`
        : ['preparacao', 'devolvido', 'analise', 'professor'].includes(st) ? `<button type="button" class="btn perigo" onclick="aacPedeMotivo('cancelar','${esc(p.id)}')">Cancelar o pedido</button>` : ''}</div>` : ''}
    </aside></div>`;
  aacLigarEnvio();
}
/* feito vira uma linha, com o que ficou; o que falta é hachurado; o de agora
   ocupa a superfície */
function aacPasso(n, titulo, estado, corpo, resumo){
  const aberto = estado === 'atual' || aac.abertos.has(n);
  if (estado === 'trava') return `<section class="n-superficie ped-espera aac-passo trava" id="aac-p${n}"><span>${esc(titulo)}</span></section>`;
  if (!aberto) return `<section class="n-superficie ped-dito aac-passo feito" id="aac-p${n}"><span>${esc(titulo)}</span><b>${esc(resumo)}</b><button type="button" class="btn ghost" aria-label="Ver ${esc(titulo.toLowerCase())}" onclick="aac.abertos.add(${n});aacMeuDesenhar()">Ver</button></section>`;
  return `<section class="n-superficie aac-passo ${estado}" id="aac-p${n}"><div class="n-sup-topo"><h2>${esc(titulo)}</h2>${estado === 'feito' ? `<button type="button" onclick="aac.abertos.delete(${n});aacMeuDesenhar()">Recolher</button>` : ''}</div>
    <div class="aac-corpo">${corpo()}</div></section>`;
}
/* a área de cor: o que falta fazer, e os cinco passos */
function aacOnde(d, p, bl){
  const st = p?.status, ped = p?.pedido || {}, falta = (d.faltam || []).length, agora = aacAgora(p, bl), prof = `${p?.prof_titulo || ''} ${p?.prof_nome || 'professor orientador'}`.trim();
  const [h, tx] = st === 'concluido' ? [`Aprovado, nota ${aacVirgula(p.nota)} de 100`, 'Entregue o PDF final ao Colegiado do curso.']
    : st === 'analise' ? ['Em análise', `Com ${p.etapa_rotulo || 'a equipe'}, etapa ${p.etapa} de ${p.n_etapas}.`] : st === 'professor' ? ['Com o professor', `${prof} recebeu o link por e-mail.`]
    : st === 'devolvido' ? ['Devolvido para ajuste', p.motivo || ''] : [
      ['Complete a ficha', falta ? (falta === 1 ? 'Falta um campo.' : `Faltam ${falta} campos.`) : 'Falta um dado da equipe.'], ['Escolha o enquadramento', 'É ele que define os créditos.'],
      ['Escreva o relatório', 'O template já sai com os seus dados.'], ['Envie o PDF', 'Compilado em modo final, sem pendência.']][agora] || ['', ''];
  const sub = [bl.length ? (falta ? aacN(falta, 'campo falta', 'campos faltam') : 'Falta um dado da equipe') : 'Completa',
    p && ped.principal ? (ped.principal === 'OUT' ? (ped.outro || 'Outro enquadramento') : ped.principal) : 'A escolher', p ? 'Template pronto' : 'Depois do enquadramento',
    p?.versao ? `Versão ${p.versao}, ${UI.dataCurta(p.enviado_em)}` : 'O PDF final',
    st === 'analise' ? `Etapa ${p.etapa} de ${p.n_etapas}` : st === 'professor' ? 'Com o professor' : st === 'concluido' ? UI.dataCurta(p.concluido_em) : st === 'devolvido' ? 'Recomeça da primeira etapa' : 'Equipe e professor'];
  return `<section class="n-superficie luz dec-agora aac-onde"><div class="dec-agora-tx"><div><h2>${esc(h)}</h2>${tx ? `<p>${esc(tx)}</p>` : ''}${p ? `<p class="aac-cod">Pedido <a class="ir" href="#/servicos/aproveitamento/${esc(p.codigo)}">${esc(p.codigo)}</a>${p.emitido ? `, folha de aprovação <span class="n-cod">${esc(p.emitido)}</span>` : ''}</p>` : ''}</div>
      ${st === 'concluido' ? `<div class="n-acoes"><button type="button" class="btn solid" onclick="aacBaixarFinal('${esc(p.id)}')">Baixar o PDF final</button></div>` : ''}</div>
    ${UI.caminho(['Ficha', 'Enquadramento', 'Relatório', 'Envio', 'Aprovação'].map((nome, i) => ({ nome, texto:sub[i], situacao:i < agora || st === 'concluido' ? 'feito' : i === agora ? 'agora' : 'falta' })), 'Passos do pedido')}</section>`;
}

/* ---------------- 1. a ficha ---------------- */
function aacPassoFicha(d, bl, pode){
  const falta = d.faltam || [];
  const valor = k => k === 'email_pessoal' || k === 'telefone' ? d[k] : (d.perfil || {})[k];
  const mostrar = aac.ficha ? AAC_CAMPOS : AAC_CAMPOS.filter(c => falta.includes(c.k));
  const eg = d.situacao === 'egresso';
  const avisos = [];
  if (bl.includes('entrada')) avisos.push('A data de entrada na equipe não está na ficha.');
  if (bl.includes('saida')) avisos.push('A data de saída da equipe não está na ficha.');
  return `${UI.pares([['Curso', esc(d.curso || 'Não informado')], ['Matrícula', esc(d.matricula || 'Não informada')], ['Ingresso no curso', esc(d.ingresso || d.periodo_ingresso || 'Não informado')],
      ['Situação', eg ? aacPron(d.pronomes, 'Egresso', 'Egressa', 'Egresse') : 'Membro ativo'], ['Entrada na equipe', d.inicio ? UI.dataCurta(d.inicio) : 'Não informada'],
      eg ? ['Saída da equipe', d.fim ? UI.dataCurta(d.fim) : 'Não informada'] : ['Cargo', esc(d.cargo || '')]])}
    ${avisos.length ? UI.nota('atencao', `${avisos.map(esc).join(' ')} Quem registra a entrada e a saída é o Depto. de Pessoal.<div class="n-acoes"><button type="button" class="btn ghost" onclick="aacPedirCorrecao()">Pedir a correção</button></div>`) : ''}
    ${mostrar.length ? `<div class="aac-ficha">${falta.length && !aac.ficha ? `<p class="aac-falta">${falta.length === 1 ? 'Falta um campo' : `Faltam ${falta.length} campos`} do recadastro.</p>` : ''}
      <div class="dupla aac-campos">${mostrar.map(c => aacCampo(c, valor(c.k) || '')).join('')}</div>
      <div class="n-acoes"><button type="button" class="btn solid" id="aac-ficha-btn" onclick="aacSalvarFicha()">Salvar a ficha</button></div></div>`
    : pode ? `<div class="n-acoes"><button type="button" class="btn ghost" onclick="aac.ficha=true;aacMeuDesenhar()">Editar a ficha</button></div>` : ''}`;
}
/* um campo da ficha: o curso vem da lista (ou "Outro curso", escrito);
   os pronomes, de um seletor */
function aacCampo(c, v){
  const id = 'aac-f-' + c.k;
  if (c.curso){
    const outro = !!v && !AAC_CURSO_LISTA.includes(v);
    return UI.campo({ id:'aac-f-curso', rotulo:c.l, ajuda:'O curso escolhe as competências que o relatório mostra. Fora da lista, valem as gerais.', controleHtml:`
      <select id="aac-f-curso-sel" aria-label="Curso" onchange="const o=this.value==='__outro';$('#aac-f-curso').hidden=!o;if(!o)$('#aac-f-curso').value=this.value;else $('#aac-f-curso').focus()">
        <option value="">Escolha o curso</option>
        ${AAC_CURSOS.map(([u, l]) => `<optgroup label="${esc(u)}">${l.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</optgroup>`).join('')}
        <option value="__outro" ${outro ? 'selected' : ''}>Outro curso</option></select>
      <input id="aac-f-curso" class="aac-outro-curso" data-k="curso" aria-describedby="aac-f-curso-aj aac-f-curso-er" value="${esc(v)}" placeholder="O nome do curso, como no registro acadêmico" ${outro ? '' : 'hidden'}>` });
  }
  if (c.opcoes) return UI.campo({ id, rotulo:c.l, opcoes:[['', 'Escolha'], ...c.opcoes], valor:String(v).toLowerCase(), extra:{ 'data-k':c.k } });
  const campo = UI.campo({ id, rotulo:c.l, tipo:c.t || 'text', valor:v, exemplo:c.ph, extra:{ 'data-k':c.k, ...(c.lista ? { list:'aac-l-' + c.k } : {}) } });
  return (c.full ? `<div class="full">${campo}</div>` : campo) + (c.lista ? `<datalist id="aac-l-${c.k}">${c.lista.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : '');
}
async function aacSalvarFicha(){
  const o = {};
  document.querySelectorAll('.aac-campos [data-k]').forEach(i => { o[i.dataset.k] = i.value.trim(); });
  AAC_CAMPOS.forEach(c => UI.erroNoCampo('aac-f-' + c.k, ''));
  await NRO.ocupado($('#aac-ficha-btn'), async () => {
    const { data, error } = await sb.rpc('aacc_perfil_salvar', { p: o });
    if (error || data?.status !== 'ok'){
      const diz = aacMotivo(data, error, 'Não foi possível salvar a ficha');
      return data?.campo && $('#aac-f-' + data.campo) ? UI.erroNoCampo('aac-f-' + data.campo, diz) : toast(diz, true);
    }
    toast('Ficha salva.');
    aac.ficha = false;
    await aacMeu();
  });
}
const aacCorrecaoTexto = d => `A minha ficha está com entrada ${d.inicio ? fmtD(d.inicio) : 'em branco'}${d.situacao === 'egresso' ? ` e saída ${d.fim ? fmtD(d.fim) : 'em branco'}` : ''}. O certo é: `;
function aacPedirCorrecao(){
  const d = aac.meu?.membro || {};
  if (state.restrito) return aacCorrecaoRestrita(d);
  location.hash = '#/pedidos/novo/outro?texto=' + encodeURIComponent('Correção da entrada ou da saída na ficha') + '&descricao=' + encodeURIComponent('Para o pedido de aproveitamento de AACC. ' + aacCorrecaoTexto(d));
}
/* no modo restrito (2.22.0) a solicitação "outro" não abre: a mesma
   solicitação, com protocolo e card no quadro do Pessoal, sai por aqui */
function aacCorrecaoRestrita(d){
  const j = NRO.janela(`<h3>Pedir a correção da ficha</h3><p>Quem registra a entrada e a saída é o Depto. de Pessoal. O pedido vai para a fila dele, com protocolo.</p>
    ${UI.campo({ id:'aac-cor', rotulo:'O que corrigir', linhas:4, valor:aacCorrecaoTexto(d) })}
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button type="button" class="btn solid" id="aac-cor-bt">Enviar o pedido</button></div>`);
  j.querySelector('#aac-cor-bt').onclick = e => NRO.ocupado(e.currentTarget, async () => {
    const { data, error } = await sb.rpc('aacc_pedir_correcao', { p_texto: j.querySelector('#aac-cor').value || '' });
    if (data?.status === 'ja_pedido') return UI.erroNoCampo('aac-cor', `Já há um pedido de correção aberto, o ${data.protocolo}.`);
    if (error || data?.status !== 'ok') return UI.erroNoCampo('aac-cor', aacMotivo(data, error, 'Não foi possível enviar o pedido'));
    j.close();
    toast(`Pedido ${data.protocolo} enviado ao Depto. de Pessoal.`);
  });
}

/* ---------------- 2. o enquadramento ---------------- */
function aacEstimativa(k){
  const c = AAC_CATALOGO[k], s = aac.sel;
  if (c.base === 'horas') return 'Pelas horas declaradas';
  if (c.base === 'colegiado') return 'O Colegiado define';
  const n = c.sem === 'siex' ? s.siex.length : aacConta().length;
  return `${n * c.cred} ${n * c.cred === 1 ? 'crédito' : 'créditos'}`;
}
/* os semestres: os que contam, cheios; os outros, hachurados, com o porquê */
const AAC_SEM = { conta:'conta', parcial:'menos de 4 meses', antes:'antes do ingresso' };
const aacSemestres = l => `<ul class="aac-sems">${l.map(x => `<li class="aac-sem ${esc(x.situacao)}"><b>${esc(x.rotulo)}</b><span>${aacN(x.meses, 'mês', 'meses')}, ${esc(AAC_SEM[x.situacao] || x.situacao)}</span></li>`).join('')}</ul>`;
function aacPassoEnquadramento(pode){
  const sem = aac.meu.semestres || [], s = aac.sel, conta = aacConta(), off = pode ? '' : ' disabled';
  const usa = k => s.principal === k || s.alternativas.includes(k);
  return `${sem.length ? aacSemestres(sem) : UI.nota('atencao', 'Nenhum semestre: falta a entrada na equipe.')}
    <p class="n-ajuda aac-regra">${aacN(conta.length, 'semestre letivo conta', 'semestres letivos contam')}. Conta o semestre com ao menos quatro meses de participação, sem os afastamentos, depois do ingresso no curso (art. 5º).</p>
    <div class="aac-cat">${Object.entries(AAC_CATALOGO).map(([k, c]) => `<div class="aac-op${s.principal === k ? ' pri' : usa(k) ? ' alt' : ''}">
        <div class="aac-cab"><b>${esc(c.nome)}</b><span class="n-cod cod">${k}</span></div>
        <p class="est">${aacEstimativa(k)}</p>
        <p class="aac-diz">${esc(c.regra)}. ${c.fora ? '' : `Resolução, ${esc(c.disp)}. `}${esc(c.quando)}</p>
        <div class="esc"><label><input type="radio" name="aac-pri" value="${k}" ${s.principal === k ? 'checked' : ''}${off} onchange="aacPrincipal('${k}')"> Principal</label>
          ${c.fora ? '' : `<label><input type="checkbox" ${s.alternativas.includes(k) ? 'checked' : ''}${pode && s.principal !== k && s.principal !== 'OUT' ? '' : ' disabled'} onchange="aacAlternativa('${k}',this.checked)"> Alternativa</label>`}</div>
        ${c.sem && usa(k) ? `<div class="aac-siex"><p class="n-rot">Semestres com registro no SIEX</p>${pode ? UI.escolhas({ nome:'aac-siex', varias:true, rotulo:'Semestres com registro no SIEX', valor:s[c.sem], itens:conta.map(x => [x.rotulo, x.rotulo]), aoMudar:`aacMarcarSem('${c.sem}',this.value,this.checked)` })
          : `<p>${(s[c.sem] || []).map(esc).join(', ') || 'Nenhum'}</p>`}<p class="n-erro" id="aac-siex-er"></p></div>` : ''}
      </div>`).join('')}</div>
    ${s.principal === 'OUT' ? `<div class="dupla aac-out"><div class="full">${UI.campo({ id:'aac-outro', rotulo:'Enquadramento, como a norma do Colegiado o nomeia', valor:s.outro, exemplo:'Atividade complementar de extensão', extra:{ maxlength:200, oninput:'aac.sel.outro=this.value', ...(pode ? {} : { disabled:'' }) } })}</div>
      ${UI.campo({ id:'aac-norma', rotulo:'Norma do Colegiado', valor:s.norma, exemplo:'Resolução nº 05/2020, do Colegiado do Curso de Fisioterapia', extra:{ maxlength:200, oninput:'aac.sel.norma=this.value', ...(pode ? {} : { disabled:'' }) } })}
      ${UI.campo({ id:'aac-ncurta', rotulo:'Forma curta', opcional:true, valor:s.normacurta, exemplo:'Resolução nº 05/2020', extra:{ maxlength:80, oninput:'aac.sel.normacurta=this.value', ...(pode ? {} : { disabled:'' }) } })}</div>` : ''}
    <p class="aac-sugere">${esc(aacSugestao())}</p>
    <details class="aac-mais"><summary>As atividades que contam à parte</summary><p>${esc(AAC_ITENS)}</p></details>
    ${UI.campo({ id:'aac-col', rotulo:'Colegiado do curso', opcional:true, valor:s.colegiado, exemplo:'Colegiado do Curso de Graduação em Engenharia Elétrica', extra:{ oninput:'aac.sel.colegiado=this.value', ...(pode ? {} : { disabled:'' }) } })}
    ${pode ? `<div class="n-acoes"><button type="button" class="btn solid" id="aac-enq-btn" onclick="aacSalvarEnquadramento()">${aac.meu.pedido ? 'Atualizar o enquadramento' : 'Guardar e criar o pedido'}</button></div>` : ''}`;
}
function aacSugestao(){
  const s = aac.sel, n = aacConta().length;
  if (s.principal === 'OUT') return 'O relatório pede o aproveitamento nos termos da norma do seu Colegiado, que define os créditos.';
  if (!n) return 'Sem semestre que conta, o enquadramento por semestre não rende créditos: considere a vivência profissional.';
  if (s.principal === 'EQC') return `Com a equipe de competição, ${n * 3} créditos pelos ${n} semestres${s.alternativas.length ? `, e ${s.alternativas.join(' e ')} para o Colegiado que não a acolher` : ''}.`;
  return `O principal escolhido é ${s.principal}. A participação em equipe de competição (EQC) costuma ser o enquadramento direto da equipe.`;
}
function aacPrincipal(k){
  aac.sel.principal = k; aac.sel.alternativas = k === 'OUT' ? [] : aac.sel.alternativas.filter(x => x !== k);
  aac.editandoEnq = true; aacRedesenharEnquadramento();
}
function aacAlternativa(k, on){
  const a = aac.sel.alternativas.filter(x => x !== k); if (on && !AAC_CATALOGO[k].fora) a.push(k);
  aac.sel.alternativas = Object.keys(AAC_CATALOGO).filter(x => a.includes(x));
  aac.editandoEnq = true; aacRedesenharEnquadramento();
}
function aacMarcarSem(campo, rot, on){
  const l = aac.sel[campo].filter(x => x !== rot); if (on) l.push(rot);
  aac.sel[campo] = aacConta().map(x => x.rotulo).filter(x => l.includes(x));
  aac.editandoEnq = true; aacRedesenharEnquadramento();
}
function aacRedesenharEnquadramento(){
  const el = $('#aac-p2 .aac-corpo'); if (!el) return;
  const foco = document.activeElement?.closest?.('#aac-p2') ? [document.activeElement.name, document.activeElement.value, [...el.querySelectorAll('input')].indexOf(document.activeElement)] : null;
  const p = aac.meu.pedido, pode = (!p || ['preparacao', 'devolvido'].includes(p.status)) && !(aac.meu.bloqueios || []).length;
  el.innerHTML = aacPassoEnquadramento(pode);
  /* a tela foi refeita: o teclado continua de onde estava */
  if (foco) (foco[0] ? el.querySelector(`input[name="${foco[0]}"][value="${CSS.escape(foco[1])}"]`) : el.querySelectorAll('input')[foco[2]])?.focus({ preventScroll:true });
}
async function aacSalvarEnquadramento(){
  const s = aac.sel;
  const usa = k => s.principal === k || s.alternativas.includes(k);
  const out = s.principal === 'OUT';
  if (out && !UI.erroNoCampo('aac-outro', s.outro.trim() ? '' : AAC_CAMPO_MSG.outro)) return;
  if (out && !UI.erroNoCampo('aac-norma', s.norma.trim() ? '' : AAC_CAMPO_MSG.norma)) return;
  const p = { principal:s.principal, alternativas: out ? [] : s.alternativas, colegiado:s.colegiado || '',
              siex: usa('EXT') ? s.siex : [],
              ...(out ? { outro:s.outro.trim(), norma:s.norma.trim(), normacurta:s.normacurta.trim() } : {}) };
  await NRO.ocupado($('#aac-enq-btn'), async () => {
    const { data, error } = await sb.rpc('aacc_preparar', { p });
    if (error || data?.status !== 'ok'){
      const diz = aacMotivo(data, error, 'Não foi possível guardar o enquadramento'), er = data?.campo === 'siex' && $('#aac-siex-er');
      return er ? er.textContent = diz : toast(diz, true);
    }
    toast(aac.meu.pedido ? 'Enquadramento atualizado. Baixe o soma.tex de novo.' : `Pedido ${data.pedido?.codigo || ''} criado.`);
    aac.editandoEnq = false;
    await aacMeu();
  });
}

/* ---------------- 3. o relatório ---------------- */
function aacPassoRelatorio(p){
  return `<p class="aac-diz">O ZIP traz o template e o arquivo <b>soma.tex</b> do ${esc(p.codigo)}, com o que o SOMA sabe de você. No Overleaf, crie um projeto a partir do ZIP, escreva uma atividade por arquivo e troque "rascunho" por "final" quando terminar.</p>
    <div class="n-acoes aac-baixar"><button type="button" class="btn solid" id="aac-zip-btn" onclick="aacBaixarZip()">${UI.ic('baixar', 'p')}Baixar o template</button>
      <button type="button" class="btn ghost" onclick="aacBaixarSoma()">Só o soma.tex</button></div>
    <p class="n-ajuda">O soma.tex não se edita: corrija no SOMA e baixe só ele de novo. <a href="${AAC_EXEMPLO}" target="_blank" rel="noopener">Ver o exemplo</a> ou <a href="https://www.overleaf.com/project" target="_blank" rel="noopener">abrir o Overleaf</a>.</p>`;
}
/* o texto que o LaTeX aceita sem surpresa */
const aacTex = v => String(v == null ? '' : v).replace(/[\\{}$&#^_%~]/g, c => ({ '\\':'\\textbackslash{}', '{':'\\{', '}':'\\}', '$':'\\$',
  '&':'\\&', '#':'\\#', '^':'\\^{}', '_':'\\_', '%':'\\%', '~':'\\~{}' }[c])).replace(/\s+/g, ' ').trim();
function aacSomaTex(){
  const m = aac.meu, d = m.membro || {}, p = m.pedido, ped = p.pedido || {}, s = m.serie || {};
  const mes = iso => /^\d{4}-\d{2}/.test(String(iso || '')) ? String(iso).slice(0, 7) : '';
  const horas = min => { const h = Math.round((Number(min) || 0) / 6) / 10; return String(h).replace('.', ','); };
  const sup = d.supervisor && d.supervisor.nome ? `${d.supervisor.nome}${d.supervisor.cargo ? ', ' + d.supervisor.cargo : ''}` : '';
  const kv = o => Object.entries(o).map(([k, v]) => `  ${k.padEnd(12)} = {${aacTex(v)}},`).join('\n');
  const lista = l => (l || []).map(aacTex).join(', ');
  const af = (d.afastamentos || []).map(a => `  \\afastamento{${mes(a.inicio)}}{${mes(a.fim)}}{${aacTex((a.motivo || 'Afastamento') + ', aprovado no SOMA' + (a.protocolo ? ' (' + a.protocolo + ')' : ''))}.}%`);
  const tr = (d.treinamentos || []).map(t => `  \\treinamento{${aacTex(t.codigo)}}{${aacTex(t.titulo)}}{${horas(t.carga_horaria_min)}}{${aacTex(t.concluido_em)}}{${aacTex(t.certificado)}}%`);
  return `%% ============================================================
%% soma.tex: o que o SOMA sabe de você, para o pedido ${p.codigo}
%% Gerado em ${fmtD(hojeISO())}. Não edite: corrija no SOMA (Serviços,
%% Aproveitamento de AACC) e baixe de novo. Um campo vazio aqui o
%% relatório completa no preâmbulo.
%% ============================================================
\\documento{
  pn   = ${p.numero},
  soma = ${p.codigo},
}
\\serie{
${kv({ codigo: s.codigo || 'NRO-PES-020', revisao: s.revisao || 'A' })}
}
\\estudante{
${kv({ nome: d.nome, pronomes: d.pronomes || '', matricula: d.matricula, curso: d.curso, colegiado: ped.colegiado || '', email: d.email_pessoal || d.email, ingresso: d.ingresso })}
}
\\membro{
${kv({ registro: d.registro, situacao: d.situacao, inicio: mes(d.inicio), fim: d.situacao === 'egresso' ? mes(d.fim) : '',
       cargo: d.cargo, departamento: d.departamento, projetos: d.projetos, supervisor: sup })}
}
\\pedido{
  principal    = ${aacTex(ped.principal)},
  alternativas = {${lista(ped.alternativas)}},
  siex         = {${lista(ped.siex)}},
  outro        = {${aacTex(ped.outro || '')}},
}${ped.principal === 'OUT' && ped.norma ? `
%% a norma do seu Colegiado, no lugar da Resolução nº 02/2019
\\equipe{
  norma      = {${aacTex(ped.norma)}},
  normacurta = {${aacTex(ped.normacurta || ped.norma)}},
}` : ''}
\\afastamentosdosoma{%
${af.join('\n')}
}
\\treinamentosdosoma{%
${tr.join('\n')}
}
`;
}
function aacBaixarBlob(blob, nome){
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
function aacBaixarSoma(){
  if (!aac.meu?.pedido) return;
  aacBaixarBlob(new Blob([aacSomaTex()], { type:'application/x-tex' }), 'soma.tex');
}
const aacBaixarZip = () => NRO.ocupado($('#aac-zip-btn'), async () => {
  try{
    if (!window.JSZip) await carregarLib(AAC_CDN_JSZIP);
    const url = aac.meu.config?.template_url;
    const r = await fetch(url); if (!r.ok) throw new Error(`o template não veio (${r.status})`);
    const zip = await JSZip.loadAsync(await r.arrayBuffer());
    zip.file('soma.tex', aacSomaTex());
    const blob = await zip.generateAsync({ type:'blob', compression:'DEFLATE' });
    aacBaixarBlob(blob, `${aac.meu.pedido.codigo} relatorio-aacc.zip`);
    window.__aacZip = Object.keys(zip.files);
  }catch(e){ falha(e, 'Não foi possível montar o ZIP'); }
});

/* ---------------- 4. o envio ---------------- */
function aacPassoEnvio(p, pode){
  if (!pode) return `<p class="aac-diz">${p.status === 'concluido' ? 'Relatório aprovado.' : p.status === 'cancelado' ? 'Pedido cancelado.'
    : `Versão ${p.versao}, enviada ${esc(UI.quando(p.enviado_em))}.`}</p><div class="n-acoes"><a class="btn ghost" href="#/servicos/aproveitamento/${esc(p.codigo)}">Acompanhar o ${esc(p.codigo)}</a></div>`;
  const v = aac.pdf;
  return `<p class="aac-diz">O PDF compilado em modo final, sem pendência. A tela confere se é o relatório deste pedido, com o enquadramento guardado e a página que vai virar a folha de aprovação.</p>
    <label class="aac-arq" for="aac-pdf">${UI.ic('subir')}<span>${v ? esc(v.nome) : 'Escolher o PDF'}</span>
      <input type="file" id="aac-pdf" accept="application/pdf,.pdf"></label>
    ${v ? `<ul class="aac-checks" aria-live="polite">${v.checks.map(c => `<li class="${c.ok ? 'ok' : 'bad'}">${UI.ic(c.ok ? 'visto' : 'alerta', 'p')}<span>${esc(c.t)}</span></li>`).join('')}</ul>
      <div class="n-acoes"><button type="button" class="btn solid" id="aac-env-btn" ${v.ok ? '' : 'disabled'} onclick="aacEnviar()">Enviar para aprovação</button></div>` : ''}`;
}
function aacLigarEnvio(){
  const i = $('#aac-pdf'); if (!i) return;
  i.addEventListener('change', () => { const f = i.files && i.files[0]; if (f) aacLerPdf(f); });
}
/* "nro-aacc; documento=NRO-PES-020-7; modo=final; …" */
function aacLerMeta(kw){
  const s = String(kw || ''), o = { _template: s.split(';')[0].trim() === 'nro-aacc' };
  s.split(';').forEach(x => { const i = x.indexOf('='); if (i > 0) o[x.slice(0, i).trim()] = x.slice(i + 1).trim(); });
  return o;
}
async function aacLerPdf(f){
  const p = aac.meu.pedido;
  try{
    if (!window.PDFLib) await carregarLib(AAC_CDN_PDFLIB);
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (bytes.length > 50 * 1024 * 1024) throw new Error('o PDF passa de 50 MB');
    const pdf = await PDFLib.PDFDocument.load(bytes, { updateMetadata:false });
    const meta = aacLerMeta(pdf.getKeywords());
    const pags = pdf.getPageCount(), folha = parseInt(meta.folha, 10);
    const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');
    const checks = [
      { ok: meta._template, t: meta._template ? 'Gerado pelo template do relatório de AACC.' : AAC_MOTIVO.nao_template },
      { ok: meta.exemplo !== 'sim', t: meta.exemplo === 'sim' ? AAC_MOTIVO.exemplo : 'Não é o exemplo.' },
      { ok: meta.documento === p.documento, t: meta.documento === p.documento ? `Relatório ${p.documento}.` : `O PDF é ${meta.documento || 'sem código'}; este pedido é ${p.documento}. Baixe o soma.tex deste pedido.` },
      { ok: meta.modo === 'final', t: meta.modo === 'final' ? 'Em modo final.' : AAC_MOTIVO.rascunho },
      { ok: meta.pendencias === '0', t: meta.pendencias === '0' ? 'Sem pendência.' : meta.pendencias && meta.pendencias !== '?'
          ? `Com ${meta.pendencias} ${meta.pendencias === '1' ? 'pendência' : 'pendências'}: a lista está logo depois dos quadros do pedido.` : 'Compile de novo: as pendências não foram contadas.' },
      { ok: meta.principal === p.pedido?.principal, t: meta.principal === p.pedido?.principal ? `Enquadramento ${meta.principal}.` : AAC_MOTIVO.outro_enquadramento },
      { ok: folha >= 2 && folha <= pags, t: folha >= 2 && folha <= pags ? `Folha reservada ao SOMA na página ${folha} de ${pags}.` : AAC_MOTIVO.sem_folha }
    ];
    if (meta.creditos) checks.push({ ok:true, t:`${meta.creditos} ${meta.creditos === '1' ? 'crédito declarado' : 'créditos declarados'}.` });
    aac.pdf = { arquivo:f, nome:f.name, bytes, sha, paginas:pags, keywords:pdf.getKeywords() || '', meta, checks, ok: checks.every(c => c.ok) };
  }catch(e){
    aac.pdf = { nome:f.name, checks:[{ ok:false, t:`Não foi possível ler o PDF (${e.message || e}).` }], ok:false };
  }
  const el = $('#aac-p4 .aac-corpo'); if (el){ el.innerHTML = aacPassoEnvio(p, true); aacLigarEnvio(); }
}
async function aacEnviar(){
  const p = aac.meu.pedido, v = aac.pdf; if (!v?.ok) return;
  await NRO.ocupado($('#aac-env-btn'), async () => {
    try{
      const caminho = `${p.registro}/${p.id}/v${(p.versao || 0) + 1}-${v.sha.slice(0, 8)}.pdf`;
      const up = await sb.storage.from('aproveitamento').upload(caminho, v.arquivo, { contentType:'application/pdf', upsert:false });
      if (up.error && !/exist/i.test(up.error.message || '')) throw up.error;
      const { data, error } = await sb.rpc('aacc_enviar', { p: { id:p.id, caminho, sha256:v.sha, paginas:v.paginas, bytes:v.bytes.length, keywords:v.keywords } });
      if (error || data?.status !== 'ok') return toast(aacMotivo(data, error, 'Não foi possível enviar'), true);
      toast(data.avisados ? `Enviado. ${data.avisados === 1 ? 'Uma pessoa da primeira etapa foi avisada' : `${data.avisados} pessoas da primeira etapa foram avisadas`}.`
        : 'Enviado, mas a primeira etapa não tem ninguém para avisar. Informe o Depto. de Pessoal.', !data.avisados);
      aac.pdf = null;
      location.hash = `#/servicos/aproveitamento/${p.codigo}`;
    }catch(e){ falha(e, 'Não foi possível enviar'); }
  });
}

/* ============================================================
   AS LISTAS: para aprovar e todos
   ============================================================ */
async function aacLista(filtro){
  const aqui = location.hash; aacEspera();
  const [ok, m] = await Promise.all([aacCarregarLista(), aac.meu ? Promise.resolve({ data:aac.meu }) : sb.rpc('aacc_meu')]);
  if (location.hash !== aqui) return;
  if (!ok){ const { error } = await sb.rpc('aacc_lista'); return aacSemLeitura(error); }
  aac.meu = m.data || aac.meu || {};
  const l = filtro === 'aprovar' ? aac.lista.filter(p => p.posso_decidir) : aac.lista.filter(p => p.versao > 0 || !p.meu);
  $('#main').innerHTML = `${UI.cab({ voltar:aacVoltar(), titulo:AAC_TITULO, guia:filtro === 'aprovar' ? 'Relatórios que esperam a sua decisão.' : 'Os pedidos que você pode ver.' })}${aacSecoes(filtro)}
    ${l.length ? `<section class="n-superficie">${UI.lista(l.map(aacLinha))}</section>`
      : UI.vazio(filtro === 'aprovar' ? { titulo:'Nada para aprovar', texto:'Quando um relatório chegar à etapa do seu grupo, ele aparece aqui e na sua Caixa.' } : { titulo:'Nenhum pedido enviado', texto:'Os pedidos aparecem aqui depois do primeiro envio.' })}`;
}
const aacLinha = p => UI.item({ href:'#/servicos/aproveitamento/' + p.codigo, quebra:true, classe:'aac-linha', iconeHtml:UI.retrato(aacQuem(p.nome, p.registro)), titulo:p.nome,
  detalhe:`${p.codigo}, ${AAC_CATALOGO[p.pedido?.principal]?.nome || p.pedido?.principal || 'sem enquadramento'}${p.versao ? `, versão ${p.versao}` : ''}${p.enviado_em ? `, enviado ${UI.quando(p.enviado_em)}` : ''}`,
  fimHtml:`<span>${esc(p.status === 'analise' ? `Etapa ${p.etapa} de ${p.n_etapas}, ${p.etapa_rotulo || ''}` : p.status === 'professor' ? `${p.prof_titulo || ''} ${p.prof_nome || ''}` : p.status === 'concluido' ? `Nota ${aacVirgula(p.nota)}` : '')}</span>${p.posso_decidir ? UI.estado('espera', 'Espera você') : aacEstado(p.status)}` });
const aacQuem = (nome, registro) => state.membros.find(m => registro != null ? m.registro === registro : m.nome === nome) || { nome };

/* ============================================================
   UM PEDIDO
   ============================================================ */
const AAC_ACAO = { criou:'criou o pedido', preparou:'mudou o enquadramento', enviou:'enviou o relatório', aprovou:'aprovou',
  devolveu:'devolveu', indicou:'indicou o professor orientador', reenviou:'mandou o link ao professor de novo', abriu:'abriu o link',
  concluiu:'aprovou como professor orientador', reabriu:'reabriu', cancelou:'cancelou' };
async function aacPagina(codigo){
  const aqui = location.hash; aacEspera(codigo, AAC_VOLTAR);
  const { data, error } = await sb.rpc('aacc_ler', { p_codigo: codigo });
  if (location.hash !== aqui) return;
  if (error) return aacSemLeitura(error);
  if (data?.status !== 'ok'){
    $('#main').innerHTML = UI.cab({ voltar:AAC_VOLTAR, titulo:codigo }) + UI.vazio({ titulo:`Nenhum pedido ${codigo} para você`, texto:'O código pode estar errado, ou o pedido é de outra pessoa.', acaoHtml:'<a class="btn ghost" href="#/servicos/aproveitamento">Ver o meu pedido</a>' });
    return;
  }
  aac.atual = data;
  aacDesenharPagina();
}
/* o caminho: uma pessoa de cada etapa, e o professor no fim */
function aacCaminho(r){
  const p = r.pedido, dec = (r.decisoes || []).filter(x => x.versao === p.versao), prof = p.prof_nome ? { nome:p.prof_nome } : null;
  const passou = ['professor', 'concluido'].includes(p.status);
  return UI.caminho([...(r.etapas || []).map(e => {
    const a = dec.find(x => x.etapa === e.etapa && x.decisao === 'aprovada'), atual = p.status === 'analise' && p.etapa === e.etapa;
    return { nome:e.rotulo, situacao:a || passou ? 'feito' : atual ? 'agora' : 'falta', pessoa:a ? aacQuem(a.nome, a.registro) : null, texto:a ? UI.quando(a.criado_em) : e.grupo || 'Sem grupo' };
  }), { nome:aacProfessora(p.prof_titulo) ? 'Professora' : 'Professor', situacao:p.status === 'concluido' ? 'feito' : p.status === 'professor' ? 'agora' : 'falta', pessoa:prof,
    texto:p.status === 'concluido' ? UI.quando(p.concluido_em) : p.status === 'professor' ? (p.prof_visto_em ? 'Já abriu o link' : 'Ainda não abriu') : prof ? '' : 'Indicado na última etapa' }], 'Etapas da aprovação');
}
const aacHistoria = h => { const c = String(h.detalhe || '').replace(/\s*·\s*/g, ', '), curto = /^versão|^\d/i.test(c) && c.length < 40;
  return { autor:aacQuem(h.nome || 'SOMA', h.registro), textoHtml:`<b>${esc(h.nome || 'O SOMA')}</b> ${esc(AAC_ACAO[h.acao] || h.acao)}${curto ? `, ${esc(c.charAt(0).toLowerCase() + c.slice(1))}` : ''}`, quando:h.criado_em, fala:curto ? '' : c }; };
function aacDesenharPagina(){
  const r = aac.atual, p = r.pedido, pode = r.pode || {}, d = (p.dados || {}).membro || {}, ped = p.pedido || {}, meta = p.pdf_meta || {};
  const nE = (r.etapas || []).length, prof = ['professor', 'concluido'].includes(p.status) || p.prof_nome, minha = pode.enviar || p.registro === state.perfil?.registro;
  const pareceres = (r.decisoes || []).filter(x => x.versao === p.versao && x.decisao === 'aprovada' && x.parecer);
  const [h, tx] = pode.decidir ? ['Espera a sua decisão', `Etapa ${p.etapa} de ${nE}, ${esc(p.etapa_rotulo || '')}.`] : {
    preparacao:['Em preparação', 'O relatório ainda não foi enviado.'], analise:['Em análise', `Etapa ${p.etapa} de ${nE}, ${esc(p.etapa_rotulo || '')}.`],
    professor:[`Com ${aacProfessora(p.prof_titulo) ? 'a professora' : 'o professor'}`, `O link vale até ${UI.dataCurta(p.prof_expira)}.`],
    devolvido:['Devolvido para ajuste', esc(p.motivo || '')], cancelado:['Cancelado', esc(p.motivo || '')],
    concluido:[`Aprovado, nota ${esc(aacVirgula(p.nota))} de 100`, `Folha de aprovação <span class="n-cod">${esc(p.emitido || '')}</span>, no lugar da página ${p.folha}.`] }[p.status] || [p.status, ''];
  const bts = [pode.baixar_final ? `<button type="button" class="btn solid" onclick="aacBaixarFinal('${esc(p.id)}')">Baixar o PDF final</button>` : '',
    p.status === 'concluido' ? `<button type="button" class="btn ghost" onclick="aacBaixarFolha('${esc(p.id)}')">Só a folha</button>` : '',
    p.status === 'devolvido' && pode.enviar ? '<a class="btn solid" href="#/servicos/aproveitamento">Enviar de novo</a>' : ''].join('');
  $('#main').innerHTML = `${UI.cab({ voltar:minha ? AAC_VOLTAR : [AAC_TITULO, '#/servicos/aproveitamento/todos'], titulo:p.nome, meta:[AAC_TITULO, `<span class="n-cod">${esc(p.codigo)}</span>`, p.versao > 1 ? `versão ${p.versao}` : ''].filter(Boolean) })}
    <div class="n-objeto"><div class="dec-col">
      <section class="n-superficie dec-agora aac-agora ${p.status === 'cancelado' ? '' : 'luz'}"><div class="dec-agora-tx"><div><h2>${h}</h2>${tx ? `<p>${tx}</p>` : ''}</div>${bts ? `<div class="n-acoes">${bts}</div>` : ''}</div>${aacCaminho(r)}</section>
      ${UI.secao({ titulo:'O pedido', id:'aac-dados', corpoHtml:UI.pares([['Curso', esc(d.curso || '') + (d.ingresso ? `, ingresso em ${esc(d.ingresso)}` : '')], ['Matrícula', esc(d.matricula || '')],
        ['Na equipe', d.inicio ? `${aacMesAno(d.inicio)} a ${d.situacao === 'egresso' ? `${aacMesAno(d.fim)} (${aacPron(d.pronomes, 'egresso', 'egressa', 'egresse')})` : 'hoje'}` : ''],
        ['Enquadramento', `${esc(ped.principal === 'OUT' ? (ped.outro || '') : AAC_CATALOGO[ped.principal]?.nome || '')}${ped.principal ? ` (${esc(ped.principal)})` : ''}${ped.principal === 'OUT' && ped.norma ? `, nos termos da ${esc(ped.norma)}` : ''}`],
        ['Alternativas', (ped.alternativas || []).map(esc).join(', ')], ['Semestres no SIEX', (ped.siex || []).map(esc).join(', ')], ['Colegiado', esc(ped.colegiado || '')],
        ['Semestres letivos', (p.semestres || []).length ? aacSemestres(p.semestres) : ''],
        p.versao && ['Créditos declarados', `${esc(meta.creditos || 'Sem conta')}${meta.itens && meta.itens !== '0' ? `, com ${esc(meta.itens)} à parte` : ''}`],
        p.versao && ['Relatório', `Versão ${p.versao}, ${p.pdf_paginas} páginas, ${esc(UI.quando(p.enviado_em))}<br><button type="button" class="btn ghost mini aac-abre" onclick="aacAbrirPdf()">Abrir o PDF</button>`]]) })}
      ${pareceres.length ? UI.secao({ titulo:'O que a equipe escreveu', corpoHtml:UI.lista(pareceres.map(x => UI.item({ quebra:true, iconeHtml:UI.retrato(aacQuem(x.nome, x.registro)), titulo:x.nome, detalhe:x.parecer }))) }) : ''}
      ${prof ? UI.secao({ titulo:aacProfessora(p.prof_titulo) ? 'Professora orientadora' : 'Professor orientador', id:'aac-prof', corpoHtml:`${UI.pares([['Nome', esc(`${p.prof_titulo || ''} ${p.prof_nome || ''}`.trim())], ['E-mail', esc(p.prof_email || '')],
          ['Departamento', esc([p.prof_departamento, p.prof_unidade].filter(Boolean).join(', '))], ['Indicação', p.prof_indicado_nome ? `${esc(p.prof_indicado_nome)}, ${esc(UI.quando(p.prof_indicado_em))}` : ''],
          p.status === 'professor' && ['Link', p.prof_visto_em ? `Aberto ${esc(UI.quando(p.prof_visto_em))}` : 'Ainda não aberto']])}
        ${p.status === 'concluido' && Array.isArray(p.barema) ? `<div class="aac-rola"><table class="aac-barema"><thead><tr><th scope="col">Critério</th><th scope="col">Peso</th><th scope="col">Nota</th><th scope="col">Pontos</th></tr></thead>
          <tbody>${p.barema.map(b => `<tr><th scope="row">${esc(b.nome)}</th><td>${b.peso}</td><td>${aacVirgula(b.nota)}</td><td>${aacVirgula(b.pontos)}</td></tr>`).join('')}
          <tr class="tot"><th scope="row">Nota final</th><td>100</td><td></td><td>${aacVirgula(p.nota)}</td></tr></tbody></table></div>${p.parecer_prof ? `<p class="n-miolo aac-fala">${esc(p.parecer_prof)}</p>` : ''}` : ''}
        ${pode.trocar_professor ? '<div class="n-acoes"><button type="button" class="btn ghost" onclick="aacFolhaProfessor()">Trocar ou mandar o link de novo</button></div>' : ''}` }) : ''}
      ${pode.decidir ? `<div class="n-decisao" id="aac-decidir"><p>${pode.indicar ? 'É a última etapa da equipe: você indica o professor.' : 'Aprovado, segue para a próxima etapa.'}</p><div class="n-acoes dir"><button type="button" class="btn ghost" onclick="aacDevolver()">Devolver</button><button type="button" class="btn confirma" onclick="aacAprovar()">Aprovar</button></div></div>` : ''}
    </div>
    <aside class="n-lateral">
      ${(r.historico || []).length ? UI.secao({ titulo:'O que aconteceu', id:'aac-hist', corpoHtml:UI.tempo(r.historico.map(aacHistoria)) }) : ''}
      ${pode.reabrir || pode.cancelar ? `<div class="n-acoes">${pode.reabrir ? `<button type="button" class="btn ghost" onclick="aacPedeMotivo('reabrir','${esc(p.id)}')">Reabrir o pedido</button>` : ''}${pode.cancelar ? `<button type="button" class="btn perigo" onclick="aacPedeMotivo('cancelar','${esc(p.id)}')">Cancelar o pedido</button>` : ''}</div>` : ''}
    </aside></div>`;
}
async function aacAbrirPdf(){
  const p = aac.atual?.pedido; if (!p?.pdf_caminho) return;
  const janela = window.open('', '_blank');
  const { data, error } = await sb.storage.from('aproveitamento').createSignedUrl(p.pdf_caminho, 600);
  if (error || !data?.signedUrl){ if (janela) janela.close(); return toast('Não foi possível abrir o PDF.', true); }
  if (janela) janela.location.href = data.signedUrl; else location.href = data.signedUrl;
}

/* ---------------- decidir ---------------- */
/* Prof.ª, Dr.ª, Ma. (mestra) e Me. (mestre): as abreviaturas com o
   ordinal feminino, como a norma culta as escreve */
const AAC_TITULOS = ['Prof. Dr.', 'Prof.ª Dr.ª', 'Prof. Me.', 'Prof.ª Ma.', 'Prof.', 'Prof.ª'];
const aacProfessora = t => /^prof(a\b|\.?ª|essora)/i.test(String(t || '').trim());
const aacCamposProfessor = (pr = {}) => `<div class="dupla">
    ${UI.campo({ id:'aac-pt', rotulo:'Título', opcoes:AAC_TITULOS, valor:pr.titulo || AAC_TITULOS[0] })}
    ${UI.campo({ id:'aac-pn', rotulo:'Nome completo', valor:pr.nome, exemplo:'Henrique Exemplo Martins' })}
    <div class="full">${UI.campo({ id:'aac-pe', rotulo:'E-mail institucional', tipo:'email', valor:pr.email, exemplo:`nome@${aac.atual?.config?.dominio_professor || 'ufmg.br'}` })}</div>
    <div class="full">${UI.campo({ id:'aac-pd', rotulo:'Departamento', valor:pr.departamento, exemplo:'Departamento de Engenharia Elétrica', extra:{ maxlength:160 } })}</div>
    <div class="full">${UI.campo({ id:'aac-pu', rotulo:'Unidade acadêmica', valor:pr.unidade, exemplo:'Escola de Engenharia', extra:{ maxlength:160, list:'aac-l-unidades' } })}</div>
    <datalist id="aac-l-unidades">${AAC_UNIDADES.map(u => `<option value="${esc(u)}">`).join('')}</datalist></div>`;
const aacProfessorLido = () => ({ titulo: $('#aac-pt')?.value || '', nome: ($('#aac-pn')?.value || '').trim(), email: ($('#aac-pe')?.value || '').trim(),
  departamento: ($('#aac-pd')?.value || '').trim(), unidade: ($('#aac-pu')?.value || '').trim() });
/* o que o banco devolve sobre o professor: o campo certo, ou um recado */
const AAC_PROF_CAMPO = { professor_nome:'aac-pn', professor_departamento:'aac-pd', professor_unidade:'aac-pu', professor_email:'aac-pe', professor_titulo:'aac-pt' };
const aacErroProfessor = (data, error, padrao) => { const id = data?.status === 'dominio' ? 'aac-pe' : AAC_PROF_CAMPO[data?.campo], diz = aacMotivo(data, error, padrao); id ? UI.erroNoCampo(id, diz) : toast(diz, true); };
/* o link do PDF para o professor: assinado aqui, com validade de um
   pouco mais que o prazo dele (o banco confere que é o desta versão) */
async function aacLinkPdf(p){
  const dias = Number(aac.atual?.config?.prazo_professor_dias || 30) + 7;
  const { data, error } = await sb.storage.from('aproveitamento').createSignedUrl(p.pdf_caminho, dias * 86400);
  if (error || !data?.signedUrl) throw new Error(error?.message || 'sem link');
  return data.signedUrl;
}
/* devolver e aprovar numa etapa do meio são uma pergunta; a última etapa
   indica o professor, e aí é uma folha */
async function aacDevolver(){
  const p = aac.atual.pedido;
  const r = await NRO.perguntar({ titulo:`Devolver ${p.codigo}?`, texto:'O pedido volta para quem pediu, com o motivo. O envio seguinte recomeça da primeira etapa.', botao:'Devolver', campoTexto:'Motivo', obrigatorio:true });
  if (r) aacDecidir({ id:p.id, decisao:'devolver', parecer:r.texto });
}
async function aacAprovar(){
  const r = aac.atual, p = r.pedido;
  if (!r.pode?.indicar){
    const x = await NRO.perguntar({ titulo:`Aprovar ${p.codigo}?`, texto:`Etapa ${p.etapa_rotulo || p.etapa}. Aprovado, o pedido segue para a próxima.`, botao:'Aprovar', confirma:true, campoTexto:'Parecer' });
    return x && aacDecidir({ id:p.id, decisao:'aprovar', parecer:x.texto || '' });
  }
  const f = NRO.folha({ titulo:`Aprovar ${p.codigo}`, subtitulo:`É a última etapa da equipe. O professor recebe por e-mail um link pessoal, válido por ${r.config?.prazo_professor_dias || 30} dias, para avaliar pelo barema e aprovar.`,
    corpoHtml:aacCamposProfessor() + UI.campo({ id:'aac-par', rotulo:'Parecer', opcional:true, linhas:3, extra:{ maxlength:1200 } }),
    peHtml:'<button type="button" class="btn" data-fecha="">Cancelar</button><button type="button" class="btn confirma" id="aac-dbtn">Aprovar e mandar ao professor</button>' });
  f.querySelector('#aac-dbtn').onclick = e => NRO.ocupado(e.currentTarget, async () => {
    const professor = aacProfessorLido(); Object.values(AAC_PROF_CAMPO).forEach(id => UI.erroNoCampo(id, ''));
    if (professor.nome.length < 5) return UI.erroNoCampo('aac-pn', AAC_CAMPO_MSG.professor_nome);
    if (professor.departamento.length < 3) return UI.erroNoCampo('aac-pd', AAC_CAMPO_MSG.professor_departamento);
    if (professor.unidade.length < 3) return UI.erroNoCampo('aac-pu', AAC_CAMPO_MSG.professor_unidade);
    try{ if (await aacDecidir({ id:p.id, decisao:'aprovar', parecer:$('#aac-par').value.trim(), professor, pdf_url:await aacLinkPdf(p) }, true)) f.close(); }
    catch(err){ falha(err, 'Não foi possível registrar a decisão'); }
  });
}
async function aacDecidir(corpo, naFolha){
  const { data, error } = await sb.rpc('aacc_decidir', { p: corpo });
  if (error || data?.status !== 'ok'){ naFolha ? aacErroProfessor(data, error, 'Não foi possível registrar a decisão') : toast(aacMotivo(data, error, 'Não foi possível registrar a decisão'), true); return false; }
  toast(data.situacao === 'professor' ? 'Aprovado. O professor orientador recebe o link por e-mail.'
    : data.situacao === 'analise' ? `Aprovado. O pedido seguiu para a etapa ${data.etapa}.` : 'Devolvido para quem pediu.');
  aacPagina(aac.atual.pedido.codigo);
  return true;
}
function aacFolhaProfessor(){
  const p = aac.atual.pedido;
  const f = NRO.folha({ titulo:'Professor orientador', subtitulo:'Um link novo segue por e-mail, e o anterior deixa de valer.',
    corpoHtml:aacCamposProfessor({ titulo:p.prof_titulo, nome:p.prof_nome, email:p.prof_email, departamento:p.prof_departamento, unidade:p.prof_unidade }),
    peHtml:'<button type="button" class="btn" data-fecha="">Cancelar</button><button type="button" class="btn solid" id="aac-pbtn">Mandar o link</button>' });
  f.querySelector('#aac-pbtn').onclick = e => NRO.ocupado(e.currentTarget, async () => {
    try{
      const { data, error } = await sb.rpc('aacc_professor_trocar', { p: { id:p.id, professor:aacProfessorLido(), pdf_url: await aacLinkPdf(p) } });
      if (error || data?.status !== 'ok') return aacErroProfessor(data, error, 'Não foi possível mandar o link');
      f.close(); toast('Link enviado ao professor.'); aacPagina(p.codigo);
    }catch(err){ falha(err, 'Não foi possível mandar o link'); }
  });
}
async function aacPedeMotivo(acao, id){
  const reabrir = acao === 'reabrir';
  const r = await NRO.perguntar({ titulo:reabrir ? 'Reabrir o pedido?' : 'Cancelar o pedido?', texto:reabrir
      ? 'A folha de aprovação atual é revogada, e quem conferir o código vê isso. O relatório corrigido passa pelas aprovações outra vez.'
      : 'O pedido é encerrado sem aprovação. Você pode abrir outro depois.', botao:reabrir ? 'Reabrir' : 'Cancelar o pedido', cancelar:'Voltar', perigo:!reabrir, campoTexto:'Motivo', obrigatorio:true });
  if (!r) return;
  const { data, error } = await sb.rpc(reabrir ? 'aacc_reabrir' : 'aacc_cancelar', { p_id:id, p_motivo:r.texto });
  if (error || data?.status !== 'ok') return toast(aacMotivo(data, error, reabrir ? 'Não foi possível reabrir' : 'Não foi possível cancelar'), true);
  toast(reabrir ? 'Pedido reaberto. Corrija o relatório e envie de novo.' : 'Pedido cancelado.');
  if (aac.atual?.pedido?.id === id && location.hash.includes('/AAC-')) aacPagina(aac.atual.pedido.codigo); else aacMeu();
}

/* ============================================================
   O PDF FINAL: o relatório com a folha de aprovação no lugar da
   folha reservada. A folha é desenhada por cima da página (a página
   continua a mesma, e os marcadores e links do relatório que apontam
   para ela continuam valendo); o link de validação vai sobre a
   legenda de autenticação. Na capa, o "Pendente" da avaliação da
   equipe vira a data da aprovação: o template grava onde ele está
   (avaliacao=x,y, em mm a partir do canto de baixo, à esquerda).
   ============================================================ */
async function aacFolhaDoc(id){
  const { data, error } = await sb.rpc('aacc_folha', { p_id:id });
  if (error || data?.status !== 'ok') throw new Error(aacMotivo(data, error, 'Não foi possível ler a folha'));
  await precisaDocNRO(); await DocNRO.precisa({ selo:true });
  return { f:data, doc: DocNRO.folhaAprovacaoAacc(data.emissao, { pagina:data.folha, paginas:data.paginas }) };
}
async function aacBaixarFolha(id){
  const t = setTimeout(() => toast('Preparando a folha…'), 350);
  try{ const { doc } = await aacFolhaDoc(id); DocNRO.baixar(doc); }
  catch(e){ falha(e, 'Não foi possível gerar a folha'); }
  finally{ clearTimeout(t); }
}
async function aacBaixarFinal(id){
  const t = setTimeout(() => toast('Montando o PDF final…'), 350);
  try{
    const [{ f, doc }] = await Promise.all([aacFolhaDoc(id), window.PDFLib ? null : carregarLib(AAC_CDN_PDFLIB)]);
    const { data:blob, error } = await sb.storage.from('aproveitamento').download(f.pdf_caminho);
    if (error || !blob) throw new Error(error?.message || 'o relatório não veio do armazenamento');
    const bytes = await aacMontarFinal(new Uint8Array(await blob.arrayBuffer()), new Uint8Array(doc.output('arraybuffer')), f, doc.__link);
    const e = f.emissao, nome = `${e.documento} RELATÓRIO DE ATIVIDADES PARA APROVEITAMENTO DE AACC - ${String(e.titular || '').replace(/[\\/:*?"<>|]+/g, '-')}.pdf`;
    window.__aacFinal = { nome, bytes:bytes.length, folha:f.folha, paginas:f.paginas, textos:doc.__textos.map(x => x.join(' ')) };
    aacBaixarBlob(new Blob([bytes], { type:'application/pdf' }), nome);
  }catch(e){ falha(e, 'Não foi possível montar o PDF final'); }
  finally{ clearTimeout(t); }
}
async function aacMontarFinal(relBytes, folhaBytes, f, link){
  const { PDFDocument, PDFName, PDFString, StandardFonts, rgb } = PDFLib;
  const rel = await PDFDocument.load(relBytes, { updateMetadata:false });
  const n = rel.getPageCount();
  if (f.folha < 1 || f.folha > n) throw new Error('a folha reservada não está no relatório');
  const pos = String(aacLerMeta(rel.getKeywords()).avaliacao || '').split(',').map(Number);
  if (pos.length === 2 && pos.every(v => Number.isFinite(v) && v > 0)){
    const capa = rel.getPage(0), mm = 72 / 25.4, x = pos[0] * mm, y = pos[1] * mm;
    const fonte = await rel.embedFont(StandardFonts.HelveticaBold);
    capa.drawRectangle({ x: x - 1, y: y - 3, width: 45 * mm, height: 12.5, color: rgb(1, 1, 1) });
    capa.drawText(`Aprovada em ${fmtD(f.emissao.dados?.data || f.emissao.emitido_em)}`, { x, y, size: 9, font: fonte, color: rgb(29 / 255, 29 / 255, 31 / 255) });
  }
  const [emb] = await rel.embedPdf(folhaBytes, [0]);
  const pg = rel.getPage(f.folha - 1);
  const { width, height } = pg.getSize();
  /* o que a folha reservada desenhava sai; a folha de aprovação entra no lugar */
  pg.node.set(PDFName.of('Contents'), rel.context.obj([]));
  pg.node.delete(PDFName.of('Annots'));
  pg.drawPage(emb, { x:0, y:0, width, height });
  if (link){
    const k = 72 / 25.4 * (width / 595.28);
    const annot = rel.context.obj({ Type:'Annot', Subtype:'Link', Border:[0, 0, 0],
      Rect:[link.x * k, height - (link.y + link.h) * k, (link.x + link.w) * k, height - link.y * k],
      A:{ Type:'Action', S:'URI', URI: PDFString.of(link.url) } });
    pg.node.set(PDFName.of('Annots'), rel.context.obj([rel.context.register(annot)]));
  }
  rel.setSubject(`${f.emissao.documento}, aprovado. Folha de aprovação ${f.emissao.codigo}, conferível em ${String(f.emissao.url_validacao || 'https://auth.neurodynamics.dev').replace(/^https?:\/\//, '')}`);
  rel.setKeywords([[String(rel.getKeywords() || '').trim(), `aprovacao=${f.emissao.codigo}`].filter(Boolean).join('; ')]);
  rel.setModificationDate(new Date());
  return rel.save();
}

/* ============================================================
   AS CONFIGURAÇÕES: as etapas e o professor
   ============================================================ */
async function aacConfig(){
  const aqui = location.hash; aacEspera();
  const [c] = await Promise.all([sb.from('aacc_config').select('*').maybeSingle(), aac.meu ? null : sb.rpc('aacc_meu').then(r => { aac.meu = r.data || {}; })]);
  if (location.hash !== aqui) return;
  if (c.error) return aacSemLeitura(c.error);
  aac.cfg = c.data || {};
  aac.cfgEtapas = (aac.cfg.grupos || []).map((g, i) => ({ grupo_id:g, rotulo:(aac.cfg.rotulos || [])[i] || '' }));
  aacConfigDesenhar();
}
/* mexer nas etapas refaz só a lista delas: o que está escrito embaixo fica */
function aacEtapasDesenhar(){
  const gs = [...(state.grupos || [])].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')), l = aac.cfgEtapas;
  $('#aac-etapas').innerHTML = `<ol class="aac-etapas-l">${l.map((e, i) => `<li class="aac-etapa-l"><span class="n">${i + 1}</span>
      <select aria-label="Grupo da etapa ${i + 1}" onchange="aac.cfgEtapas[${i}].grupo_id=Number(this.value)||null"><option value="">Escolha o grupo</option>${gs.map(g => `<option value="${g.id}" ${g.id === e.grupo_id ? 'selected' : ''}>${esc(g.nome)}</option>`).join('')}</select>
      <input aria-label="Nome da etapa ${i + 1} na folha" value="${esc(e.rotulo)}" placeholder="Nome na folha" oninput="aac.cfgEtapas[${i}].rotulo=this.value">
      <button type="button" class="n-bic" aria-label="Tirar a etapa ${i + 1}" onclick="aac.cfgEtapas.splice(${i},1);aacEtapasDesenhar()">${UI.ic('fechar')}</button></li>`).join('')}</ol>
    ${l.length < 5 ? `<button type="button" class="btn ghost" onclick="aac.cfgEtapas.push({grupo_id:null,rotulo:''});aacEtapasDesenhar()">${UI.ic('mais', 'p')}Acrescentar uma etapa</button>` : ''}`;
}
function aacConfigDesenhar(){
  const c = aac.cfg;
  $('#main').innerHTML = `${UI.cab({ voltar:aacVoltar(), titulo:AAC_TITULO, guia:'Por quem o relatório passa e o que o professor recebe.' })}${aacSecoes('config')}
    <div class="dec-col evx-cfg">
      ${UI.secao({ titulo:'Etapas da aprovação', corpoHtml:`<p class="n-ajuda aac-regra">Uma pessoa de cada grupo, nesta ordem, nunca a mesma em duas. A última indica o professor. Quem está num grupo abaixo do escolhido também decide, e o nome da etapa sai impresso na folha.</p><div id="aac-etapas"></div><p class="n-erro" id="aac-etapas-er"></p>` })}
      ${UI.secao({ titulo:'Professor orientador', corpoHtml:`${UI.campo({ id:'aac-dom', rotulo:'Domínio do e-mail', valor:c.dominio_professor, exemplo:'ufmg.br' })}
        ${UI.campo({ id:'aac-prazo', rotulo:'Validade do link, em dias', tipo:'number', valor:c.prazo_professor_dias || 30, extra:{ min:3, max:120 } })}
        ${UI.campo({ id:'aac-tpl', rotulo:'Endereço do template (ZIP)', valor:c.template_url })}
        <p class="n-ajuda aac-regra">Nota mínima ${esc(c.nota_minima || 60)} (art. 3º, II). Barema, o mesmo do template: ${(c.barema || []).map(b => `${esc(b.nome)} (${b.peso})`).join(', ')}.</p>` })}
      <div class="n-superficie"><div class="n-acoes"><button type="button" class="btn solid" id="aac-cfg-btn" onclick="aacConfigSalvar()">Salvar</button></div></div>
    </div>`;
  aacEtapasDesenhar();
}
async function aacConfigSalvar(){
  const et = aac.cfgEtapas, er = $('#aac-etapas-er'); er.textContent = '';
  if (!et.length || et.some(e => !e.grupo_id)) return er.textContent = et.length ? 'Escolha o grupo de cada etapa.' : 'Acrescente ao menos uma etapa.';
  await NRO.ocupado($('#aac-cfg-btn'), async () => {
    const { data, error } = await sb.rpc('aacc_config_salvar', { p: { etapas:et.map(e => ({ grupo_id:e.grupo_id, rotulo:e.rotulo.trim() })),
      dominio_professor: $('#aac-dom').value.trim(), prazo_professor_dias: Number($('#aac-prazo').value) || 30, template_url: $('#aac-tpl').value.trim() } });
    if (error || data?.status !== 'ok') return toast(aacMotivo(data, error, 'Não foi possível salvar'), true);
    toast('Configurações salvas.');
    aacConfig();
  });
}

/* a busca: os pedidos que a pessoa vê */
registrarBusca({
  fonte: 'aproveitamento',
  rotulo: 'Aproveitamento de AACC',
  buscar: termo => {
    const t = norm(termo);
    return (aac.lista || []).filter(p => norm(p.codigo).includes(t) || norm(p.nome).includes(t)).slice(0, 8)
      .map(p => ({ ic:'capelo', titulo: `${p.codigo} ${p.nome}`, sub: (AAC_STATUS[p.status] || [])[1] || p.status,
                   href: '#/servicos/aproveitamento/' + p.codigo, peso: norm(p.codigo) === t ? 10 : 4 }));
  }
});
