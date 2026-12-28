/* Ferramentas de acompanhamento (3.1.0) no Supabase falso. Vem DEPOIS do
   stub-acessos.js. Não reescreve as regras em JavaScript: responde com o que
   as funções de verdade responderam.

   window.__ponte = 'demo_x'   cada chamada vai ao PostgreSQL local, por db/testes/ponte-banco.mjs
   window.__amostras = {…}     respostas gravadas (testes/amostras-acompanhamento.json)

   A gravação guarda cada leitura com o número de atos feitos até ali, e os
   atos na ordem. Assim a repetição responde "depois de salvar" com o que o
   banco respondeu depois de salvar. */
(function(){
  const N = window.__acessosInterno; if (!N) return;
  const MINHA = /^(acomp_|pcm_|perma_|disciplina_|reuniao_|reunioes_|agenda_responder$|grupo_regra|progresso_|soma_batida|doc_aberto|inventario_acao|recadastro_campanha_salvar|reporte_semana_salvar|reporte_configurar|reporte_historico)/;
  const LE = /^(acomp_(estado|inicio|painel|formulario|link)|pcm_resultados|perma_resultados|disciplina_(painel|processo)|reunioes_inicio|reuniao_(ver|qr)|grupo_regra|progresso_(ver|dia)|reporte_historico|caixa_minha)$/, SOLTA = /^(soma_batida|doc_aberto)$/;
  const base = window.supabase.createClient, G = window.__gravadas = { l:{}, a:[] }; let atos = 0;
  const leitura = (nome, args) => LE.test(nome) || (nome === 'grupo_regra_salvar' && !args?.p?.salvar && !args?.p?.incluir_de_novo);
  const pergunta = (nome, args) => {
    const reg = N.eu(), le = leitura(nome, args), chave = `${reg}|${nome}|${JSON.stringify(args || {})}`;
    (window.__rpcs ||= []).push({ nome, p:args, reg });
    if (SOLTA.test(nome)) return Promise.resolve({ status:'ok' });
    if (window.__amostras){
      if (!le) return Promise.resolve(structuredClone(window.__amostras.a[atos++]?.[1] ?? { status:'ERRO', codigo:'X', erro:'ato sem gravação: ' + nome }));
      const v = window.__amostras.l[chave] || {}, k = Object.keys(v).map(Number).filter(n => n <= atos).sort((a, b) => b - a)[0] ?? Object.keys(v)[0];
      if (k == null) (window.__semGravacao ||= []).push(chave);
      return Promise.resolve(structuredClone(v[k] ?? { status:'nao_encontrado' }));
    }
    const vez = atos; window.__emVoo = (window.__emVoo || 0) + 1;
    return fetch('http://localhost:8766/', { method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ reg, nome, args, db:window.__ponte, grupo:/^grupo_regra/.test(nome) ? N.D.grupos.find(g => g.id === (args.p_grupo ?? args.p?.grupo_id))?.nome : undefined }) }).then(r => r.json()).then(d => {
      if (le) (G.l[chave] ||= {})[vez] = d; else { G.a.push([nome, d]); atos++; }
      return d; }).finally(() => { window.__emVoo--; });
  };
  window.supabase.createClient = function(){
    const k = base.apply(this, arguments), rpc0 = k.rpc;
    k.rpc = (nome, args) => {
      if (!(window.__ponte || window.__amostras)) return rpc0.call(k, nome, args);
      /* a Caixa junta as duas: os itens do portal falso e os que só existem na 3.1.0 */
      if (nome === 'caixa_minha') return Promise.all([rpc0.call(k, nome, args), pergunta(nome, args)]).then(([r, d]) => {
        const t = structuredClone(r.data) || { status:'ok' }; (t.itens ||= []).push(...(d?.itens || []).filter(i => ['pcm', 'perma', 'reuniao', 'ocorrencia'].includes(i.tipo))); return { data:t, error:null }; });
      if (!MINHA.test(nome)) return rpc0.call(k, nome, args);
      return pergunta(nome, args).then(d => d?.status === 'ERRO' ? { data:null, error:{ code:d.codigo, message:d.erro } } : { data:d, error:null });
    };
    return k;
  };
})();
