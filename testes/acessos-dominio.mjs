/* O domínio de acessos e pedidos (3.0.0) no navegador, com o portal de
   verdade aberto e o banco falso de testes/stub-acessos.js: o caminho
   inteiro de um pedido trocando de pessoa, as regras que as telas mostram
   e as formas que o DOMINIO.md promete.
   Uso: node testes/acessos-dominio.mjs   (portal em localhost:8765) */
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'; import { readFileSync } from 'node:fs';
const M = new URL('.', import.meta.url).pathname, PORTAL = process.env.PORTAL || 'http://localhost:8765';
const b = await chromium.launch(), p = await b.newPage({ viewport:{ width:1280, height:800 }, reducedMotion:'reduce' });
let feitas = 0, falhas = 0; const erros = [];
const ok = (cond, texto, extra) => { feitas++; if (!cond){ falhas++; console.log('FALHOU', texto, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); } };
p.on('pageerror', e => erros.push(e.message));
await p.route('**/supabase-js@2/**', r => r.fulfill({ contentType:'text/javascript', body:readFileSync(M + 'stub-supabase.js', 'utf8') + '\n' + readFileSync(M + 'stub-acessos.js', 'utf8') }));
await p.route(/^https?:\/\/(?!localhost)/, r => r.request().url().includes('supabase-js') ? r.fallback() : r.abort());
await p.goto(PORTAL + '/index.html'); await p.waitForFunction(() => window.__dominio && typeof state !== 'undefined' && state.perfil, null, { timeout:15000 });

const rpc = (nome, args) => p.evaluate(async ([n, a]) => { const r = await sb.rpc(n, a); return r.error ? { erro:r.error.code } : r.data; }, [nome, args]);
const f = (nome, x) => rpc(nome, { p:x || {} }), como = r => p.evaluate(x => window.__demo.entrarComo(x), r), demo = x => p.evaluate(y => Object.assign(window.__demo, y), x);
const tem = (o, campos, nome) => { const falta = campos.filter(c => !(c in (o || {}))); ok(o && !falta.length, `${nome} tem a forma do contrato`, falta); };
const RESUMO = ['id', 'protocolo', 'servico', 'titulo', 'motivo', 'estado', 'item', 'nivel', 'nivel_nome', 'dias', 'de', 'para', 'com', 'criado_em', 'vence_em', 'atrasado', 'etapa', 'atendente', 'alertas', 'lote', 'posso', 'antigo', 'href'];
const ACESSO = ['id', 'item', 'pessoa', 'nivel', 'nivel_nome', 'situacao', 'origem', 'origem_nome', 'desde', 'vence_em', 'url', 'pedido', 'renovacao', 'motivo_fim', 'tarefas', 'posso'];

/* ---------- a volta completa: do envio ao "Acesso concedido" ---------- */
await como(12);
ok(await p.evaluate(() => state.perfil.registro) === 12, 'entrarComo troca a pessoa no portal aberto');
let r = await f('itens_para_pedir', { busca:'touca' }); ok(r.itens?.some(i => i.chave === 'nebula-firmware'), 'a busca acha pelo apelido', r.itens?.map(i => i.chave));
r = await f('itens_para_pedir', {}); ok(r.itens.every(i => !i.pai) && r.itens.find(i => i.chave === 'github').filhos === 3, 'sem busca, só os de primeiro nível, com quantos filhos cada um tem');
tem(r.itens[0], ['id', 'chave', 'nome', 'sensibilidade', 'niveis', 'usam', 'colegas', 'da_equipe', 'tenho', 'pedido_aberto', 'filhos', 'rota', 'dono', 'dono_grupo', 'apelidos'], 'item para pedir');
r = await f('pedido_previa', { servico:'acesso', item_id:'ortese-controle', nivel:'escrita', dias:60 });
tem(r, ['etapas', 'prazo_tipico_horas', 'automatico', 'manual', 'provisao', 'avisos', 'ja_tem', 'pedido_aberto', 'precisa_conta', 'nivel', 'dias', 'vence_em', 'fluxo'], 'prévia');
ok(r.etapas.length === 1 && r.etapas[0].pessoas[0].registro === 11, 'a prévia diz quem decide antes do envio', r.etapas);
r = await f('pedido_abrir', { servico:'acesso', item_id:'ortese-controle', nivel:'escrita', dias:60, motivo:'' }); ok(r.status === 'invalido' && r.campo === 'motivo', 'sem motivo não abre', r);
r = await f('pedido_abrir', { servico:'acesso', item_id:'ortese-controle', nivel:'escrita', dias:60, motivo:'Ligar o filtro novo no controle.' }); const prot = r.protocolo, id = r.id;
ok(r.status === 'ok' && r.estado === 'em_aprovacao', 'o pedido abre', r);
r = await f('pedido_abrir', { servico:'acesso', item_id:'ortese-controle', motivo:'De novo.' }); ok(r.status === 'ja_pedido' && r.protocolo === prot, 'o segundo pedido igual aponta o primeiro', r);
r = await f('pedido_decidir', { id, etapa:'gestor', decisao:'aprovar' }); ok(r.status === 'proprio_pedido', 'ninguém decide o próprio pedido', r);
r = await rpc('pedido_ver', { p_protocolo:prot }); tem(r.pedido, [...RESUMO, 'dados', 'campos', 'fluxo', 'etapas', 'eventos', 'concessao', 'precisa_resposta', 'instrucoes', 'refaz', 'cobrar_em', 'contexto'], 'pedido');
ok(r.pedido.contexto === null && r.pedido.posso.cancelar && r.pedido.posso.cobrar && !r.pedido.posso.decidir, 'quem pediu cancela e cobra, não decide, e não vê o contexto', r.pedido.posso);
await como(26); r = await rpc('pedido_ver', { p_protocolo:prot }); ok(r.status === 'nao_encontrado', 'quem não é parte não lê', r);
await como(11);
r = await rpc('caixa_minha'); const item = r.itens.find(i => i.acao?.protocolo === prot); ok(item?.acao.etapa === 'gestor' && item.verbo === 'Decidir', 'o pedido chega à Caixa do gestor', item); ok(item?.servico?.chave && item.servico.nome && item.servico.icone && r.itens.every(i => 'servico' in i && (['pedido', 'responder'].includes(i.tipo) ? i.servico : true)), 'com o serviço do pedido: chave, nome e ícone', item?.servico);
r = await rpc('pedido_ver', { p_protocolo:prot }); tem(r.pedido.contexto, ['acessos_atuais', 'perfis', 'grupos', 'gestor', 'na_equipe_desde', 'outros_do_grupo', 'usam', 'anteriores', 'conta_externa', 'filhos', 'alertas'], 'contexto de quem decide');
r = await f('pedido_decidir', { id, etapa:'gestor', decisao:'recusar' }); ok(r.status === 'invalido' && r.campo === 'nota', 'recusar exige a nota', r);
r = await f('pedido_decidir', { id, etapa:'gestor', decisao:'aprovar', nivel:'manutencao' }); ok(r.status === 'invalido' && r.campo === 'nivel', 'quem decide não aumenta o nível', r);
r = await f('pedido_decidir', { id, etapa:'gestor', decisao:'pedir_info', nota:'Em qual ramo?' }); ok(r.estado === 'aguarda_resposta', 'pedir informação para o relógio', r);
await como(12); r = await rpc('caixa_minha'); ok(r.itens.some(i => i.tipo === 'responder' && i.detalhe === 'Em qual ramo?'), 'a pergunta vira item da Caixa de quem pediu');
r = await f('pedido_responder', { id, texto:'No ramo de testes.' }); ok(r.status === 'ok', 'a pessoa responde', r);
await como(11); r = await f('pedido_decidir', { id, etapa:'gestor', decisao:'aprovar', nivel:'leitura', dias:30 }); ok(r.estado === 'concedendo' && r.proxima === null, 'aprovado, falta liberar', r);
await como(4); r = await f('pedido_decidir', { id, etapa:'gestor', decisao:'recusar', nota:'Não.' }); ok(r.status === 'ja_decidida' && r.por.registro === 11, 'a segunda decisão diz quem decidiu antes', r);
r = await rpc('pedido_ver', { p_protocolo:prot }); const tarefas = r.pedido.concessao.tarefas; ok(r.pedido.concessao.situacao === 'preparando' && r.pedido.nivel === 'leitura' && r.pedido.dias === 30, 'nível e prazo reduzidos valem', r.pedido.concessao);
r = await f('pedido_conceder', { id, tarefas:tarefas.map((t, k) => ({ ...t, feito:k === 0 })) }); ok(r.status === 'invalido' && r.campo === 'tarefas', 'não libera com tarefa por fazer', r);
r = await f('pedido_conceder', { id, tarefas:tarefas.map((t, k) => ({ ...t, feito:k === 0 })), parcial:true }); ok(r.status === 'ok' && r.faltam === 1 && r.situacao === 'preparando', 'o que já foi feito fica guardado', r);
r = await f('pedido_conceder', { id, tarefas:tarefas.map(t => ({ ...t, feito:true })), nota:'Convite enviado.' }); ok(r.estado === 'concluido' && r.situacao === 'ativo', 'com a última tarefa, o acesso vale', r);
await como(12); r = await rpc('acessos_meus'); const meu = r.acessos.find(a => a.item.chave === 'ortese-controle'); tem(meu, ACESSO, 'acesso'); ok(meu.situacao === 'ativo' && meu.pedido === prot && meu.tarefas === null, 'o acesso aparece para a pessoa, sem as tarefas de quem cuida', meu);
r = await rpc('pedido_ver', { p_protocolo:prot }); ok(r.pedido.eventos.map(e => e.tipo).join() === 'criou,pediu_info,respondeu,aprovou,concedeu' && r.pedido.concessao.comprovante === 'Convite enviado.', 'a linha do tempo conta tudo', r.pedido.eventos.map(e => e.tipo));

/* ---------- quem está fora, a mesma pessoa, o crítico, "não sei qual" ---------- */
await como(33); r = await f('pedido_previa', { servico:'acesso', item_id:'altium', nivel:'administracao' }); ok(r.etapas[0].troca[0]?.de.registro === 17 && r.etapas[0].pessoas[0].registro === 4 && r.avisos.some(a => /está fora até/.test(a)), 'gestora fora: quem decide é a próxima da linha, e a tela diz até quando', r);
await como(12); r = await f('pedido_previa', { servico:'acesso', item_id:'nebula-firmware', nivel:'leitura' }); ok(r.etapas.length === 2 && r.etapas[1].repetida, 'a mesma pessoa em duas etapas decide uma vez', r.etapas);
await como(26); r = await f('pedido_previa', { servico:'acesso', item_id:'servidor-calculo', nivel:'edicao' }); ok(r.etapas.length === 2 && !r.etapas[1].repetida && r.etapas[1].pessoas.every(x => x.registro !== 11), 'no crítico são duas pessoas', r.etapas);
await como(31); r = await f('pedido_previa', { servico:'acesso', item_id:'site', nivel:'leitura' }); ok(r.precisa_conta === 'github', 'falta o usuário do GitHub, e a prévia pergunta'); ok((await f('conta_externa_salvar', { provedor:'github', identificador:'elisa-n' })).status === 'ok' && (await f('pedido_previa', { servico:'acesso', item_id:'site', nivel:'leitura' })).precisa_conta === null, 'depois de dizer, não pergunta mais');
ok((await f('conta_externa_salvar', { provedor:'google', identificador:'outra@neurodynamics.dev' })).status === 'sem_permissao', 'a conta do Google não é a pessoa que escreve');
r = await rpc('pedidos_meus', { p_estado:'andamento' }); const nsq = r.pedidos.find(x => x.item?.chave === 'github');
await como(11); r = await f('pedido_decidir', { id:nsq.id, etapa:'gestor', decisao:'aprovar' }); ok(r.status === 'invalido' && r.campo === 'item_id', '"não sei qual" pede a escolha antes', r);
r = await rpc('pedido_ver', { p_protocolo:nsq.protocolo }); ok(r.pedido.contexto.filhos.length === 3, 'e mostra as opções');
r = await f('pedido_decidir', { id:nsq.id, etapa:'gestor', decisao:'aprovar', item_id:'nebula-firmware' }); ok(r.status === 'ok' && r.estado === 'concedendo', 'escolhido, anda', r);

/* ---------- o atendimento ---------- */
await como(4); r = await f('pedidos_atendimento'); tem(r.contagem, ['decidir', 'conceder', 'outros', 'encerrados', 'atrasados', 'todos'], 'contagem do atendimento'); tem(r.pedidos[0], RESUMO, 'resumo');
const lote = r.pedidos.filter(x => x.lote).map(x => x.id), fora = r.pedidos.find(x => x.posso.decidir && !x.lote); ok(lote.length >= 2, 'há pedidos para aprovar juntos', lote);
r = await f('pedidos_decidir', { ids:[...lote, fora.id] }); ok(r.aprovados === lote.length && r.resultados.at(-1).status === 'um_por_vez', 'o lote aprova os simples e devolve o que pede atenção', r);
await como(12); r = await f('pedidos_atendimento'); ok(!r.vejo_todos && r.pedidos.length === 0, 'quem não decide nada vê a fila vazia');

/* ---------- acessos, retirada, conferência, exportar ---------- */
await como(13); r = await rpc('sistema_ver', { p_chave:'instagram' }); ok(r.dono && r.gere && r.retirando.length === 1, 'a dona vê quem falta tirar do sistema de verdade', r.retirando); tem(r, ['item', 'dono', 'gere', 'tenho', 'pedido_aberto', 'filhos', 'pessoas', 'pelo_grupo', 'pedidos_abertos', 'proximos_vencimentos', 'retirando', 'historico'], 'sistema');
const sai = r.retirando[0].id; r = await rpc('caixa_minha'); ok(r.itens.some(i => i.tipo === 'retirada'), 'a retirada está na Caixa dela'); r = await f('acesso_retirar_feito', { id:sai }); ok(r.situacao === 'revogado', 'confirmada, fecha', r);
r = await rpc('sistema_ver', { p_chave:'instagram' }); r = await f('acesso_revogar', { id:r.pessoas.find(a => a.pessoa.registro === 15).id, motivo:'Mudou de função' }); ok(r.situacao === 'retirando', 'revogar um acesso manual passa por "retirando"', r);
r = await rpc('sistema_ver', { p_chave:'instagram' }); ok(r.tarefas.length && Array.isArray(r.tarefas_retirar) && r.fluxo?.nome && r.provisao_grupo === null && r.pessoas[0].concedido_por?.nome, 'quem gere vê as tarefas, o caminho e quem liberou cada um', r.fluxo);
await como(12); r = await rpc('sistema_ver', { p_chave:'instagram' }); ok(r.pessoas === null && r.historico === null && r.tarefas === null && r.fluxo === null, 'quem não cuida não vê a lista de gente nem o caminho');
/* devolver: o titular abre mão do que é dele, e só isso */
await como(12); r = await rpc('acessos_meus'); const meuA = r.acessos.find(a => a.item.chave === 'drive-projetos'); ok(meuA.posso.revogar, 'o titular pode devolver o que é dele'); const doBruno = await p.evaluate(() => window.__dominio.acessos.find(a => a.registro === 11 && a.situacao === 'ativo').id);
ok((await f('acesso_revogar', { id:doBruno, motivo:'não é meu' })).status === 'sem_permissao', 'e não o de outra pessoa');
r = await f('acesso_revogar', { id:meuA.id, nivel:'gestao', dias:900, vence_em:'2030-01-01', registro:11 }); ok(r.status === 'ok' && r.situacao === 'retirando', 'devolver não pede motivo e passa pela retirada', r);
r = (await rpc('acessos_meus')).acessos.find(a => a.id === meuA.id); ok(r.nivel === meuA.nivel && r.vence_em === meuA.vence_em && r.pessoa.registro === 12 && /^Devolvido pelo titular/.test(r.motivo_fim), 'o nível, o prazo e a pessoa não mudam por aí', r);
ok(await p.evaluate(() => window.__dominio.registro[0].acao === 'devolveu'), 'fica no registro como devolvido');
await como(17); r = await rpc('sistema_ver', { p_chave:'lista-firmware' }); ok(r.pelo_grupo.length >= 2 && r.pelo_grupo[0].grupo.nome === 'Firmware', 'o que vem do grupo é calculado e diz de onde vem');
await como(4); r = await f('acessos_exportar'); ok(r.linhas.some(l => l.origem === 'grupo') && r.linhas.some(l => l.origem === 'pedido'), 'a matriz traz o que vem do grupo'); tem(r.linhas[0], ['registro', 'nome', 'item_id', 'item', 'chave', 'nivel', 'nivel_nome', 'situacao', 'origem', 'origem_nome', 'desde', 'vence_em'], 'linha da matriz');
await como(12); ok((await f('acessos_exportar')).status === 'sem_permissao', 'membro comum não exporta');
await como(11); r = await rpc('revisoes_lista'); const rv = r.revisoes.find(x => x.id === 'rv-1'); r = await rpc('revisao_ver', { p_id:'rv-1' }); const linha = r.itens.find(x => x.posso); ok(rv.minhas > 0 && linha, 'a conferência espera o dono');
ok((await f('revisao_decidir', { id:'rv-1', itens:[{ acesso_id:linha.acesso_id, decisao:'retirar' }] })).campo === 'nota', 'retirar pede o motivo'); r = await f('revisao_decidir', { id:'rv-1', itens:[{ acesso_id:linha.acesso_id, decisao:'manter' }] }); ok(r.status === 'ok' && r.feitos === rv.feitos + 1, 'confirmar conta', r);

/* ---------- pessoas, jornadas, contas, agentes, registro ---------- */
await como(21); r = await f('diretorio', { busca:'firmware' }); ok(r.pessoas.length >= 3 && r.pessoas.every(x => 'gestor' in x), 'o diretório busca por cargo e grupo'); ok((await f('diretorio', { situacao:'fora' })).pessoas.some(x => x.registro === 23), 'o Pessoal vê quem saiu');
r = await rpc('jornadas_lista'); ok(r.jornadas.length === 3, 'três jornadas'); r = await rpc('jornada_ver', { p_id:'jo-1' }); tem(r.jornada.passos[0], ['chave', 'nome', 'detalhe', 'fase', 'pessoas', 'vence_em', 'atrasado', 'feito', 'feito_em', 'feito_por', 'automatico', 'nota', 'href', 'dados', 'posso'], 'passo');
r = await f('jornada_abrir', { tipo:'saida', registro:26, quando:'agora' }); ok(r.status === 'ok' && r.estado === 'aberta', 'a saída abre', r); r = await rpc('acessos_da_pessoa', { p_registro:26 }); ok(r.acessos.length && r.acessos.every(a => a.situacao === 'retirando') && !r.pelo_grupo.length, 'e tudo o que a pessoa tinha está saindo', r.acessos.map(a => a.situacao));
r = await rpc('contas_lista'); tem(r.contas[0], ['conta', 'email', 'nome', 'papel', 'papeis', 'pessoa', 'ultima_entrada', 'bloqueada', 'bloqueio', 'sessoes'], 'conta'); ok(r.contas[0].papeis[0].papel === 'admin' && r.contas[0].papeis[0].via === 'conta', 'os papéis dizem por onde vieram');
ok((await f('conta_bloquear', { conta:'u21', bloquear:true, motivo:'teste' })).status === 'proprio' && (await f('conta_bloquear', { conta:'u1', bloquear:true, motivo:'teste' })).status === 'ultimo_admin', 'ninguém bloqueia a si nem o último admin');
r = await rpc('contas_pendentes'); const pend = r.contas[0]; r = await f('convite_criar', { registro:36, email:'teresa@exemplo.org' }); ok(/#convite=/.test(r.link), 'o convite traz o link, com o token no fragmento', r); ok((await f('convite_criar', { registro:35, email:'davi@exemplo.org' })).campo === 'registro', 'quem está sob demanda não tem conta, então não recebe convite');
ok(pend.sugestoes[0]?.registro === 36 && (await f('conta_vincular', { conta:'u91', registro:36 })).status === 'ok', 'a conta sem ficha é ligada');
r = await rpc('agentes_lista'); tem(r.agentes[0], ['id', 'nome', 'dono', 'para_que', 'escopos', 'conector', 'situacao', 'ultimo_uso', 'vence_em', 'posso'], 'agente'); r = await f('registro_buscar', { agente:'ag-1' }); ok(r.eventos.length === 1, 'o registro filtra por agente', r.eventos);
await como(12); r = await rpc('agentes_lista'); ok(r.agentes.length === 0 && (await rpc('contas_lista')).status === 'sem_permissao', 'membro comum vê só os agentes dele, e nenhuma conta');

/* ---------- barreiras ---------- */
await como(4); await demo({ conector:true }); ok((await f('pedido_decidir', { id })).status === 'so_no_portal' && (await rpc('pedidos_meus', {})).status === 'ok', 'o conector lê, e não decide'); await demo({ conector:false, aal2:true }); ok((await f('acesso_conceder', { registro:12 })).status === 'precisa_aal2', 'ato crítico pede a segunda etapa'); await demo({ aal2:false });
await como(0); ok((await rpc('caixa_minha')).status === 'sem_ficha' && (await rpc('conta_situacao')).status === 'sem_ficha', 'conta sem ficha não faz nada, e sabe o que dizer');
await p.evaluate(() => { window.__teste = { sem3:['caixa_minha'] }; }); ok((await rpc('caixa_minha')).erro === 'PGRST202', 'window.__teste.sem3 finge a função que falta');
ok(!erros.length, 'sem erro de página', erros);
await b.close(); console.log(`${feitas - falhas} de ${feitas} conferências`); process.exit(falhas ? 1 : 0);
