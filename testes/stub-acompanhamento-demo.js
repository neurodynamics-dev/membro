/* As telas de acompanhamento com dados, para os auditores do brand: junta as
   gravações de amostras-acompanhamento.json na conta da demonstração (4). O que
   é do Depto. de Pessoal vem da Gabi (21); o formulário, do Fábio (12).
   Só carrega quando a tela é uma delas: não pesa na medida das outras. */
(function(){
  const TELA = /^#\/(acompanhamento|pessoas\/\d+\/progresso)/, DE = { 21:/^(acomp_(inicio|estado|painel)|reunioes_inicio|reuniao_ver|reporte_historico|disciplina_painel)$/, 12:/^acomp_formulario$/ };
  let guardado;
  const ler = () => {
    const x = new XMLHttpRequest(); x.open('GET', '/testes/amostras-acompanhamento.json', false); x.send();
    const l = {}, partes = Object.values(JSON.parse(x.responseText)).flatMap(p => Object.entries(p.l)).map(([chave, v]) => { const [reg, nome, ...a] = chave.split('|'); return { reg, nome, args:a.join('|'), v:Object.values(v)[0] }; });
    const vale = p => p.v?.status === 'ok' || Array.isArray(p.v?.pendencias);
    for (const p of partes) if (vale(p) && p.reg === '4' && !Object.values(DE).some(r => r.test(p.nome))) l[`4|${p.nome}|${p.args}`] ||= { 0:p.v };
    for (const p of partes) if (vale(p) && DE[p.reg]?.test(p.nome)) l[`4|${p.nome}|${p.args}`] ||= { 0:p.v };
    return { l, a:[] };
  };
  Object.defineProperty(window, '__amostras', { configurable:true, get:() => guardado || (TELA.test(location.hash) ? guardado = ler() : null), set:v => { guardado = v; } });
})();
