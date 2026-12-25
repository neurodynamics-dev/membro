/* Os pedidos da 3.0 no Supabase falso: catálogo, prévia do caminho, etapas,
   conversa, decisão, liberação manual e fluxos, com as regras do
   DOMINIO.md e das emendas E1 a E18. Vem DEPOIS do stub-supabase.js.
   Se o stub-acessos.js (do agente do banco) já trouxe as mesmas funções,
   este só põe a gente e a fila de exemplo que faltarem.

   Quem é quem: Elisa (31) é a novata, liderada pelo Bruno (11); a Gabi
   (21) é do Depto. de Pessoal; a Ana (4) administra. A Carla (17) está
   fora hoje, e quem decide no lugar dela é a Ana.
   window.__demo.entrarComo(31) troca de pessoa sem recarregar. */
(function(){
  const D = window.__stubDados, base = window.supabase.createClient;
  const H = 36e5, DIA = 24 * H, agora = () => new Date().toISOString(), ha = h => new Date(Date.now() - h * H).toISOString();
  const util = d => ![0, 6].includes(d.getDay());
  const maisUteis = (de, h) => { const d = new Date(de); while (h > 0){ d.setTime(d.getTime() + H); if (util(d)) h--; } return d.toISOString(); };
  const fimDoDia = n => { const d = new Date(Date.now() + n * DIA); d.setHours(23, 59, 0, 0); return d.toISOString(); };
  const novo = (l, x) => l.some(y => y.registro === x.registro) || l.push(x);
  const g = (nome, prefixo) => D.grupos.find(x => x.nome === nome) || (D.grupos.push({ id:40 + D.grupos.length, nome, prefixo, ativo:true, cor:null, chave:null, reservado:false, ordem:20, pai_id:null, quadro:true, responsaveis:[], descricao:null }), D.grupos.at(-1));
  g('Firmware', 'FIR'); g('NRO_PMO', 'PMO');
  [{ registro:12, nome:'Fábio Lins', cargo:'Pesquisador', departamento:'Pesquisa', status:'Ativo', grupos:['Sinais'], gestor_registro:11, email_nro:'fabio@neurodynamics.dev' },
   { registro:21, nome:'Gabi Rocha', cargo:'Analista de pessoal', departamento:'Pessoal', status:'Ativo', grupos:['Depto de Pessoal'], gestor_registro:4, email_nro:'gabi@neurodynamics.dev' },
   { registro:22, nome:'Iara Souza', cargo:'Analista de projetos', departamento:'PMO', status:'Ativo', grupos:['NRO_PMO'], gestor_registro:4, email_nro:'iara@neurodynamics.dev' },
   { registro:31, nome:'Elisa Nogueira', cargo:'Trainee de firmware', departamento:'Engenharia', status:'Ativo', grupos:['Firmware'], gestor_registro:11, email_nro:'elisa@neurodynamics.dev' },
   { registro:33, nome:'Renata Prates', cargo:'Engenheira de hardware', departamento:'Engenharia', status:'Ativo', grupos:['Órtese'], gestor_registro:17, email_nro:'renata@neurodynamics.dev' }].forEach(m => novo(D.membros, m));
  const M = r => D.membros.find(m => m.registro === r), P = r => { const m = M(r); return m ? { registro:m.registro, nome:m.nome, cargo:m.cargo || null, foto_url:m.foto_url || null } : null; };
  const eu = () => D.perfis[0].registro, adm = () => D.perfis[0].papel === 'admin', dp = r => (M(r)?.grupos || []).includes('Depto de Pessoal'), cuida = () => adm() || dp(eu());
  window.__demo ||= {};
  window.__demo.entrarComo ||= async reg => { const m = M(+reg); Object.assign(D.perfis[0], { nome:m.nome, email:m.email_nro, registro:m.registro, papel: m.registro === 4 ? 'admin' : 'leitura' }); await window.abrirPortal?.(); };

  /* ---------- catálogo ---------- */
  const N = { repositorio:[['leitura', 'Ler', 'Ver o código e abrir relatos'], ['escrita', 'Escrever', 'Enviar mudanças e abrir revisões'], ['manutencao', 'Manter', 'Aprovar mudanças e cuidar das versões']],
    pasta:[['leitura', 'Ler', 'Abrir e baixar'], ['edicao', 'Editar', 'Criar, mudar e apagar arquivos']],
    sistema:[['leitura', 'Ver', 'Entrar e consultar'], ['edicao', 'Editar', 'Criar e mudar o que é do seu trabalho'], ['administracao', 'Administrar', 'Mudar as configurações e quem entra']],
    local:[['acompanhado', 'Acompanhado', 'Entrar com alguém que já tem acesso'], ['autonomo', 'Sozinho', 'Entrar e trabalhar sem acompanhante']] };
  const niveis = t => (N[t] || N.sistema).map(([chave, nome, descricao]) => ({ chave, nome, descricao }));
  const it = (chave, nome, tipo, x) => ({ id:'it-' + chave, chave, nome, tipo, categoria:tipo === 'local' ? 'local' : 'sistema', ativo:true, ordem:20, descricao:null, icone:null, sensibilidade:'interno', niveis:niveis(tipo),
    prazo_padrao_dias:90, prazo_maximo_dias:365, provisao:'manual', pai:null, usam:[], apelidos:[], fluxo:'comum', dono:null, passos:[], instrucoes:null, url:null, rota:null, ...x });
  const I = [
    it('github', 'GitHub', 'sistema', { icone:'codigo', descricao:'O código da equipe, em repositórios', sensibilidade:'restrito', niveis:niveis('repositorio'), provisao:'github', apelidos:['git', 'código', 'repositório', 'repo'], fluxo:'restrito', dono:11, usam:[4, 11, 17, 12],
      url:'https://github.com', passos:['Convidar o usuário para a organização no GitHub', 'Conferir se o convite chegou ao e-mail da NRO'], instrucoes:'Aceite o convite que chega por e-mail e entre com a sua conta do GitHub.' }),
    it('nebula-firmware', 'nebula-firmware', 'repositorio', { icone:'codigo', descricao:'O firmware da touca Nebula', pai:'github', sensibilidade:'restrito', provisao:'github', apelidos:['touca', 'nebula'], fluxo:'restrito', dono:11, usam:[11, 17],
      url:'https://github.com', passos:['Abrir o repositório no GitHub, em Settings, Collaborators', 'Convidar a conta da pessoa com o nível aprovado', 'Colar aqui o link do convite'], instrucoes:'Aceite o convite que chega por e-mail e entre com a sua conta do GitHub.' }),
    it('ortese-controle', 'ortese-controle', 'repositorio', { icone:'codigo', descricao:'O controle da órtese ativa', pai:'github', provisao:'github', apelidos:['órtese'], fluxo:'restrito', dono:4, usam:[4], passos:['Convidar a conta da pessoa no repositório', 'Colar aqui o link do convite'] }),
    it('site', 'site', 'repositorio', { icone:'codigo', descricao:'O código de neurodynamics.dev', pai:'github', sensibilidade:'aberto', provisao:'github', apelidos:['neurodynamics.dev', 'página'], usam:[4, 17], passos:['Convidar a conta da pessoa no repositório'] }),
    it('drive-projetos', 'Drive de projetos', 'pasta', { icone:'pasta', descricao:'Documentos, atas e entregas de cada projeto', apelidos:['google drive', 'pasta', 'arquivos'], usam:[4, 11, 12, 17, 22, 33], url:'https://drive.google.com', passos:['Compartilhar a pasta com o e-mail da NRO, no nível aprovado'] }),
    it('figma', 'Figma', 'sistema', { icone:'imagem', descricao:'Telas, peças e protótipos', sensibilidade:'aberto', apelidos:['design', 'protótipo'], usam:[17, 22], passos:['Convidar o e-mail da NRO para a equipe no Figma'], url:'https://www.figma.com' }),
    it('servidor-calculo', 'Servidor de cálculo', 'sistema', { icone:'computador', descricao:'A máquina com GPU, por SSH', sensibilidade:'critico', apelidos:['gpu', 'ssh', 'simulação'], fluxo:'critico', dono:11, prazo_padrao_dias:30, prazo_maximo_dias:90, usam:[11], passos:['Criar o usuário no servidor', 'Instalar a chave pública da pessoa', 'Enviar o endereço por mensagem direta'] }),
    it('bancada', 'Bancada de testes', 'local', { icone:'local', descricao:'A sala de ensaio, com os instrumentos', usam:[4, 33], apelidos:['laboratório', 'osciloscópio'], passos:['Pôr o nome na lista da portaria', 'Entregar a chave na recepção'] }),
    it('labbio-biometria', 'Acesso biométrico ao LABBIO', 'local', { icone:'biometria', descricao:'A porta do laboratório, pela digital', rota:'#/servicos/biometria', apelidos:['laboratório', 'porta', 'digital'], usam:[4, 11, 17] }),
    it('lista-firmware', 'Lista de e-mail Firmware', 'sistema', { icone:'email', descricao:'As conversas do grupo de firmware', sensibilidade:'aberto', provisao:'grupo', apelidos:['email', 'lista'], usam:[17, 31], niveis:[] })];
  const F = [
    { id:'f-comum', chave:'comum', nome:'Acesso comum', descricao:'Sistemas abertos e internos', versao:2, ativo:true, etapas:[{ chave:'gestor', nome:'Gestor', quem:{ tipo:'gestor' }, regra:'um', sla_horas:48 }] },
    { id:'f-restrito', chave:'restrito', nome:'Acesso restrito', descricao:'Código e dados de projeto', versao:3, ativo:true, etapas:[{ chave:'gestor', nome:'Gestor', quem:{ tipo:'gestor' }, regra:'um', sla_horas:48 }, { chave:'dono', nome:'Dono do sistema', quem:{ tipo:'dono' }, regra:'um', sla_horas:48, se:{ nivel:['escrita', 'manutencao', 'edicao', 'administracao'] } }] },
    { id:'f-critico', chave:'critico', nome:'Acesso crítico', descricao:'O que para a equipe se der errado', versao:1, ativo:true, etapas:[{ chave:'gestor', nome:'Gestor', quem:{ tipo:'gestor' }, regra:'um', sla_horas:24 }, { chave:'dono', nome:'Dono do sistema', quem:{ tipo:'dono' }, regra:'um', sla_horas:24 }, { chave:'segunda', nome:'Segunda confirmação', quem:{ tipo:'papel', valor:'admin' }, regra:'um', sla_horas:24, se:{ sensibilidade:['critico'] } }] },
    { id:'f-pessoal', chave:'pessoal', nome:'Depto. de Pessoal', descricao:'Mudanças de vínculo e outros assuntos', versao:1, ativo:true, etapas:[{ chave:'pessoal', nome:'Depto. de Pessoal', quem:{ tipo:'papel', valor:'pessoal' }, regra:'um', sla_horas:48 }] },
    { id:'f-gestor-pessoal', chave:'gestor-pessoal', nome:'Gestor e Pessoal', descricao:'O gestor concorda e o Pessoal registra', versao:1, ativo:true, etapas:[{ chave:'gestor', nome:'Gestor', quem:{ tipo:'gestor' }, regra:'um', sla_horas:48 }, { chave:'pessoal', nome:'Depto. de Pessoal', quem:{ tipo:'papel', valor:'pessoal' }, regra:'um', sla_horas:48 }] }];
  const c = (chave, nome, tipo, x) => ({ chave, nome, tipo, obrigatorio:true, ...x });
  const S = [
    { chave:'acesso', nome:'Pedir um acesso', grupo:'Entrar em um sistema ou lugar', resumo:'Repositório, pasta, sistema, conta ou sala', fluxo:'comum', ordem:10, icone:'acessos', prazo_tipico_horas:48 },
    { chave:'biometria', nome:'Biometria do LABBIO', grupo:'Entrar em um sistema ou lugar', resumo:'A porta do laboratório pela digital, com foto', rota:'#/servicos/biometria', ordem:11, icone:'biometria' },
    { chave:'cofre', nome:'Senha de uma conta da equipe', grupo:'Entrar em um sistema ou lugar', resumo:'Usuário, senha e código de duas etapas, no cofre', rota:'#/acessos/cofre', ordem:12, icone:'cofre' },
    { chave:'declaracao', nome:'Declaração de vínculo', grupo:'Comprovar o que faço aqui', resumo:'Sai na hora, em PDF, com código verificador', rota:'#/servicos/declaracao', ordem:20, icone:'certificado' },
    { chave:'eventos', nome:'Participação em evento', grupo:'Comprovar o que faço aqui', resumo:'Congresso, feira ou palestra, com declaração para cada um', rota:'#/servicos/eventos/novo', ordem:21, icone:'evento' },
    { chave:'aproveitamento', nome:'Aproveitamento de AACC', grupo:'Comprovar o que faço aqui', resumo:'A participação na equipe como atividade complementar do curso', rota:'#/servicos/aproveitamento', ordem:22, icone:'capelo' },
    { chave:'afastamento', nome:'Afastamento temporário', grupo:'Mudar algo no meu vínculo', resumo:'Provas, viagem, saúde: um período fora', fluxo:'gestor-pessoal', ordem:30, icone:'pausar', prazo_tipico_horas:96,
      campos:[c('data_inicio', 'De', 'data'), c('data_fim', 'Até', 'data'), c('motivo', 'O que está acontecendo?', 'paragrafo', { minimo:5, ajuda:'Só quem decide lê.' }), c('observacoes', 'O que precisa ser coberto enquanto isso?', 'paragrafo', { obrigatorio:false })] },
    { chave:'reuniao_1_1', nome:'Conversa com o gestor', grupo:'Mudar algo no meu vínculo', resumo:'Uma reunião só dos dois, marcada para você', fluxo:'pessoal', ordem:31, icone:'conversa',
      campos:[c('tema', 'Sobre o que você quer conversar?', 'paragrafo', { minimo:5 }), c('urgencia', 'Para quando?', 'escolha', { opcoes:['Esta semana', 'Próximas 2 semanas', 'Sem pressa'], obrigatorio:false }), c('preferencia', 'Melhores horários', 'texto', { obrigatorio:false, ajuda:'Por exemplo: terças e quintas à tarde.' })] },
    { chave:'desligamento', nome:'Sair da equipe', grupo:'Mudar algo no meu vínculo', resumo:'Formaliza a saída e começa a transição', fluxo:'gestor-pessoal', ordem:32, icone:'sair',
      campos:[c('data_prevista', 'Até que dia você fica?', 'data'), c('motivo', 'O que levou à decisão?', 'paragrafo', { minimo:5 }), c('confirmo', 'Este pedido formaliza a minha intenção de sair.', 'sim_nao')] },
    { chave:'outro', nome:'Outro assunto com o Pessoal', grupo:'Falar com quem cuida', resumo:'O que não está nesta lista', fluxo:'pessoal', ordem:40, icone:'conversa',
      campos:[c('titulo', 'Em poucas palavras', 'texto', { obrigatorio:false }), c('descricao', 'O que você precisa?', 'paragrafo', { minimo:5 })] },
    { chave:'ouvidoria', nome:'Ouvidoria anônima', grupo:'Falar com quem cuida', resumo:'Ninguém fica sabendo quem escreveu', rota:'#/pedidos/novo/ouvidoria', ordem:41, icone:'ocultar' },
    { chave:'indicar', nome:'Indicar um contato ou evento', grupo:'Falar com quem cuida', resumo:'Alguém que pode ajudar a NRO, ou onde vale estar', rota:'#/servicos/indicar', ordem:42, icone:'rede' }];
  S.forEach(s => { s.campos ||= []; s.rota ||= null; s.ativo = true; });
  D.itens_de_acesso.push(...I.filter(i => !D.itens_de_acesso.some(x => x.chave === i.chave)));

  /* ---------- quem decide ---------- */
  const FORA = { 17:{ ate:new Date(Date.now() + 9 * DIA), no_lugar:4 } }, contas = { 4:'ana-figueiredo', 11:'btavares', 12:'fabiolins' };
  const nomeFluxo = i => F.find(f => f.chave === (i || 'pessoal') || f.id === i);
  const item = x => I.find(i => i.id === x || i.chave === x) || null, papelDe = v => v === 'pessoal' ? [21] : v === 'admin' ? [4] : [4];
  const ordem = (i, n) => (i?.niveis || []).findIndex(x => x.chave === n);
  function resolver(q, i, para){
    const avisos = []; let l = q.tipo === 'gestor' ? [M(para)?.gestor_registro].filter(Boolean) : q.tipo === 'dono' ? [i?.dono || 4] : q.tipo === 'papel' ? papelDe(q.valor)
      : q.tipo === 'grupo' ? D.membros.filter(m => (m.grupos || []).includes(D.grupos.find(x => x.id === +q.valor)?.nome)).map(m => m.registro) : [+q.valor];
    if (q.tipo === 'gestor' && !l.length) avisos.push('Sua ficha ainda não diz quem é o seu gestor; quem decide é o Depto. de Pessoal.'), l = [21];
    l = l.flatMap(r => { const f = FORA[r]; if (!f) return [r]; avisos.push(`${M(r).nome} está fora até ${f.ate.toLocaleDateString('pt-BR', { day:'numeric', month:'long' })}; quem decide é ${P(f.no_lugar).nome}.`); return [f.no_lugar]; });
    l = l.filter(r => r !== para); if (!l.length) l = para === 4 ? [21] : [4];
    return { l:[...new Set(l)], avisos };
  }
  function montar(p){
    const sv = S.find(s => s.chave === (p.servico || 'acesso')), i = item(p.item_id), para = +(p.para_registro || eu()), f = nomeFluxo(i ? i.fluxo : sv?.fluxo), avisos = [], etapas = [];
    if (i?.provisao === 'grupo' && (M(para)?.grupos || []).includes('Firmware')) return { sv, i, para, f, avisos, etapas, automatico:true };
    for (const e of f.etapas){
      const s = e.se; if (s?.sensibilidade && !s.sensibilidade.includes(i?.sensibilidade)) continue; if (s?.nivel && !s.nivel.includes(p.nivel)) continue; if (s?.dias_acima && !(p.dias > s.dias_acima)) continue;
      const r = resolver(e.quem, i, para); avisos.push(...r.avisos);
      if (i?.sensibilidade !== 'critico' && etapas.some(x => x.l.length === 1 && r.l.length === 1 && x.l[0] === r.l[0])) continue;   /* E3: decide uma vez só */
      etapas.push({ chave:e.chave, nome:e.nome, regra:e.regra || 'um', sla_horas:e.sla_horas, l:r.l });
    }
    if (i?.sensibilidade === 'critico') avisos.push('Este sistema é crítico: duas pessoas diferentes confirmam, e o acesso vale por menos tempo.');
    return { sv, i, para, f, avisos:[...new Set(avisos)], etapas, automatico:false };
  }
  /* ---------- pedidos ---------- */
  const T = []; let seq = 40, sEv = 0;
  const ev = (p, tipo, autor, texto, quando) => p.eventos.push({ id:++sEv, tipo, autor, texto:texto || null, criado_em:quando || agora() });
  const teve = [];   /* acessos */
  const dar = (registro, i, nivel, dias, h) => teve.push({ id:'ac' + teve.length, registro, item:i, nivel, desde:ha(h || 0), vence_em:fimDoDia(dias), situacao:'ativo' });
  dar(11, 'github', 'manutencao', 120, 900); dar(31, 'drive-projetos', 'leitura', 6, 700); dar(12, 'github', 'leitura', 40, 700);
  function abrir(p, op = {}){
    const m = montar({ ...p, para_registro:p.para_registro || op.de }), de = op.de || eu(), n = ++seq, t0 = op.quando || agora();
    const x = { id:'s-' + n, protocolo:`SOL26-${String(n).padStart(4, '0')}`, servico:m.sv.chave, item:m.i?.chave || null, nivel:p.nivel || null, dias:p.dias || null, motivo:p.motivo || p.dados?.motivo || null, dados:p.dados || {}, de, para:m.para,
      criado_em:t0, estado:'em_aprovacao', atendente:null, eventos:[], etapas:m.etapas.map((e, k) => ({ id:`e-${n}-${k}`, ordem:k + 1, estado:'espera', nota:null, decidida_por:null, decidida_em:null, vence_em:null, ...e })), concessao:null, refaz:p.refaz || null,
      titulo:m.i ? (m.i.pai ? `${item(m.i.pai).nome}, ${m.i.nome}` : m.i.nome) : (p.dados?.titulo || m.sv.nome) };
    if (p.refaz) ev(x, 'comentou', de, `Refeito a partir do ${p.refaz}.`, t0); ev(x, 'criou', de, null, t0); T.unshift(x);
    if (m.automatico){ x.estado = 'concluido'; ev(x, 'concedeu', null, 'O grupo da pessoa já dá este acesso.'); dar(x.para, x.item, x.nivel, x.dias || 365); } else abrirEtapa(x, t0);
    return x;
  }
  function abrirEtapa(x, de){ const e = x.etapas.find(y => y.estado === 'espera'); if (e){ e.estado = 'aberta'; e.vence_em = maisUteis(de || agora(), e.sla_horas); return; }
    const i = item(x.item), passos = i?.passos || [];
    if (i && passos.length){ x.estado = 'concedendo'; x.concessao = { situacao:'preparando', tarefas:passos.map(texto => ({ texto, feito:false })), vence_em:fimDoDia(x.dias || 90), prazo:maisUteis(de || agora(), 24) }; }
    else if (i){ x.estado = 'concluido'; dar(x.para, x.item, x.nivel, x.dias || 90); ev(x, 'concedeu', null, null, de); }
    else { x.estado = 'concluido'; } }
  const aberta = x => x.etapas.find(e => ['aberta', 'aguarda_resposta'].includes(e.estado));
  const posso = x => { const e = aberta(x), r = eu(), meu = [x.de, x.para].includes(r); return { decidir:x.estado === 'em_aprovacao' && !!e && (e.l.includes(r) || adm()) && (!meu || adm()), responder:x.estado === 'aguarda_resposta' && meu, comentar:meu || !!e?.l.includes(r) || cuida(),
    cancelar:meu && ['em_aprovacao', 'aguarda_resposta', 'concedendo'].includes(x.estado), cobrar:meu && x.estado === 'em_aprovacao' && !(x.cobrado > Date.now() - DIA), assumir:cuida() && !x.atendente && ['em_aprovacao', 'concedendo'].includes(x.estado),
    conceder:x.estado === 'concedendo' && cuida(), refazer:meu && ['recusado', 'cancelado', 'expirado'].includes(x.estado), renovar:meu && x.estado === 'concluido' && !!x.item }; };
  const breve = i => i && ({ id:i.id, chave:i.chave, nome:i.nome, tipo:i.tipo, icone:i.icone, sensibilidade:i.sensibilidade, niveis:i.niveis, provisao:i.provisao, url:i.url, instrucoes:i.instrucoes, prazo_maximo_dias:i.prazo_maximo_dias, pai:i.pai ? { id:item(i.pai).id, chave:i.pai, nome:item(i.pai).nome } : null });
  const comQuem = x => x.estado === 'concedendo' ? (x.atendente ? [P(x.atendente)] : [P(21)]) : x.estado === 'aguarda_resposta' ? [P(x.para)] : (aberta(x)?.l || []).map(P);
  const venceEm = x => x.estado === 'concedendo' ? x.concessao.prazo : x.estado === 'em_aprovacao' ? aberta(x)?.vence_em : null;
  const anteriores = x => T.filter(y => y !== x && y.para === x.para && y.item === x.item && y.item);
  const alertas = x => { const a = [], i = item(x.item), r = anteriores(x).find(y => y.estado === 'recusado'); if (r) a.push(`Um pedido igual foi recusado ${new Date(r.etapas.find(e => e.estado === 'recusada').decidida_em).toLocaleDateString('pt-BR', { day:'numeric', month:'short' })}.`);
    if (i?.sensibilidade === 'critico') a.push('Sistema crítico: quem confirmar depois precisa ser outra pessoa.'); if (x.dados.nao_sei) a.push('A pessoa não sabe qual repositório: escolha antes de aprovar.'); if (M(x.para)?.status !== 'Ativo') a.push('A pessoa não está ativa na equipe.'); return a; };
  const sv = x => { const s = S.find(y => y.chave === x.servico); return { chave:s.chave, nome:s.nome, icone:s.icone }; };
  const resumo = x => ({ id:x.id, protocolo:x.protocolo, titulo:x.titulo, servico:sv(x), estado:x.estado, item:breve(item(x.item)), nivel:x.nivel, dias:x.dias, motivo:x.motivo || x.dados.descricao || x.dados.tema || null, de:P(x.de), para:P(x.para), criado_em:x.criado_em, vence_em:venceEm(x),
    atrasado:!!venceEm(x) && venceEm(x) < agora(), com:comQuem(x), atendente:P(x.atendente), etapa:aberta(x)?.nome || null, alertas:alertas(x), lote:posso(x).decidir && ['aberto', 'interno'].includes(item(x.item)?.sensibilidade) && !x.dados.nao_sei && !alertas(x).length, posso:posso(x) });
  const ver = x => ({ ...resumo(x), motivo:x.motivo, dados:x.dados, campos:S.find(s => s.chave === x.servico).campos, refaz:x.refaz, posso:posso(x), etapas:x.etapas.map(({ l, ...e }) => ({ ...e, pessoas:l.map(P), decidida_por:P(e.decidida_por) })), eventos:x.eventos.map(e => ({ ...e, autor:P(e.autor) })),
    concessao:x.concessao && { ...x.concessao, comprovante:x.comprovante || null }, precisa_resposta:x.estado === 'aguarda_resposta' ? x.eventos.findLast(e => e.tipo === 'pediu_info')?.texto : null,
    contexto:posso(x).decidir || posso(x).conceder || cuida() ? { acessos_atuais:teve.filter(a => a.registro === x.para).map(a => ({ item:breve(item(a.item)), nivel:a.nivel, vence_em:a.vence_em, situacao:a.situacao })), perfis:M(x.para)?.grupos || [], outros_do_grupo:(item(x.item)?.usam || []).filter(r => (M(r)?.grupos || []).some(n => (M(x.para)?.grupos || []).includes(n))).length,
      usam:(item(x.item)?.usam || []).length, alertas:alertas(x), anteriores:anteriores(x).map(y => ({ protocolo:y.protocolo, titulo:y.titulo, estado:y.estado, criado_em:y.criado_em, nota:y.etapas.find(e => e.estado === 'recusada')?.nota || null })),
      conta_externa:/github/.test(item(x.item)?.provisao) ? { provedor:'github', identificador:contas[x.para] || null } : null, gestor:P(M(x.para)?.gestor_registro) } : null });

  /* ---------- a fila de exemplo: segunda de manhã, quatorze pedidos ---------- */
  const ac = (de, i, nivel, dias, motivo, h, x) => abrir({ servico:'acesso', item_id:i, nivel, dias, motivo, ...x }, { de, quando:ha(h) }), ok = (x, r, h, nota) => { const e = aberta(x); Object.assign(e, { estado:'aprovada', decidida_por:r, decidida_em:ha(h), nota:nota || null }); ev(x, 'aprovou', r, nota, ha(h)); abrirEtapa(x, ha(h)); return x; };
  contas[31] = undefined;
  let x = ac(12, 'servidor-calculo', 'leitura', 30, 'Rodar as simulações do artigo.', 700); { const e = aberta(x); Object.assign(e, { estado:'recusada', decidida_por:11, decidida_em:ha(650), nota:'O servidor está cheio até dezembro. Peça de novo quando a fila de simulações baixar, com a estimativa de horas de GPU.' }); x.estado = 'recusado'; ev(x, 'recusou', 11, e.nota, ha(650)); }
  x = ok(ac(22, 'figma', 'edicao', 180, 'Desenhar o painel de acompanhamento dos projetos.', 200), 4, 190); x.estado = 'concluido'; x.concessao.situacao = 'ativo'; x.concessao.tarefas.forEach(t => t.feito = true); ev(x, 'concedeu', 21, null, ha(180)); dar(22, 'figma', 'edicao', 172, 180);
  ok(ac(12, 'nebula-firmware', 'leitura', 90, 'Ler o driver do ADS1299 para casar os filtros da bancada com os do firmware.', 120, { }), 11, 96, 'Só leitura por enquanto.');
  ok(ac(33, 'drive-projetos', 'edicao', 365, 'Guardar os esquemáticos da placa de potência junto dos outros documentos do projeto.', 90), 4, 60);
  abrir({ servico:'afastamento', dados:{ data_inicio:new Date(Date.now() + 10 * DIA).toISOString().slice(0, 10), data_fim:new Date(Date.now() + 24 * DIA).toISOString().slice(0, 10), motivo:'Semana de provas e o vestibular da minha irmã.', observacoes:'O Fábio cobre os ensaios de terça.' } }, { de:33, quando:ha(100) });
  abrir({ servico:'outro', dados:{ titulo:'Carta para o intercâmbio', descricao:'Preciso de uma carta em inglês dizendo o que faço na equipe, para a universidade de destino. O prazo deles é dia 15.' } }, { de:12, quando:ha(130) });
  abrir({ servico:'reuniao_1_1', dados:{ tema:'Quero mudar de grupo no próximo semestre.', urgencia:'Próximas 2 semanas' } }, { de:22, quando:ha(20) });
  ac(33, 'figma', 'leitura', 90, 'Conferir as medidas da carcaça na prancha da Iara.', 52); ac(33, 'bancada', 'autonomo', 180, 'Ensaios de potência depois das 18 h, quando a bancada está livre.', 44);
  ac(12, 'servidor-calculo', 'leitura', 30, 'Agora com a estimativa: 40 horas de GPU, em quatro noites.', 30); ac(22, 'drive-projetos', 'leitura', 365, 'Acompanhar as entregas da carteira.', 26); ac(12, 'site', 'escrita', 60, 'Publicar a página do projeto de sinais.', 5);
  { const y = ac(33, 'ortese-controle', 'escrita', 120, 'Mexer no driver do motor.', 74); aberta(y).estado = 'aguarda_resposta'; y.estado = 'aguarda_resposta'; ev(y, 'pediu_info', 4, 'Em qual branch? A versão 2 está congelada até a apresentação.', ha(50)); }

  /* ---------- as funções ---------- */
  const r = d => ({ data:d, error:null }), st = (s, m) => r({ status:s, ...m }), achar = id => T.find(y => y.id === id || y.protocolo === id), n2 = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const linhaItem = i => { const me = eu(), meus = M(me)?.grupos || [], usam = i.usam.filter(z => z !== me), dela = usam.some(z => M(z)?.gestor_registro === M(me)?.gestor_registro || M(me)?.gestor_registro === z || (M(z)?.grupos || []).some(q => meus.includes(q))), a = teve.find(t => t.registro === me && t.item === i.chave);
    return { ...breve(i), descricao:i.descricao, prazo_padrao_dias:i.prazo_padrao_dias, prazo_maximo_dias:i.prazo_maximo_dias, rota:i.rota, filhos:I.filter(k => k.pai === i.chave).length, usam:usam.length, colegas:usam.slice(0, 4).map(P), da_equipe:dela, tenho:a ? { nivel:a.nivel, vence_em:a.vence_em } : null,
      pedido_aberto:T.find(t => t.para === me && t.item === i.chave && ['em_aprovacao', 'aguarda_resposta', 'concedendo'].includes(t.estado))?.protocolo || null }; };
  const RPC = {
    servicos_lista:() => st('ok', { servicos:S.map(({ fluxo, ...s }) => s) }),
    itens_para_pedir:({ p = {} }) => { const q = n2(p.busca), l = I.filter(i => (p.pai ? i.pai === p.pai || item(i.pai)?.id === p.pai : q ? true : !i.pai) && (!q || [i.nome, i.descricao, item(i.pai)?.nome, ...i.apelidos].some(t => n2(t).includes(q)))).map(linhaItem);
      return st('ok', { itens:l.sort((a, b) => b.da_equipe - a.da_equipe || b.usam - a.usam) }); },
    pedido_previa:({ p }) => { const m = montar(p), t = teve.find(a => a.registro === m.para && a.item === m.i?.chave); let de = agora();
      return st('ok', { etapas:m.etapas.map(({ l, ...e }) => ({ ...e, pessoas:l.map(P), vence_em:(de = maisUteis(de, e.sla_horas)) })), prazo_tipico_horas:m.automatico ? 0 : m.etapas.reduce((s, e) => s + e.sla_horas, 0) / 2 + (m.i ? 24 : 0), automatico:m.automatico, provisao:m.i?.provisao || null, manual:!!m.i?.passos.length,
        avisos:m.avisos, vence_em:m.i ? fimDoDia(p.dias || m.i.prazo_padrao_dias) : null, precisa_conta:m.i?.provisao === 'github' && !contas[m.para] ? 'github' : null, ja_tem:t ? { nivel:t.nivel, vence_em:t.vence_em } : null, fluxo:{ id:m.f.id, nome:m.f.nome, versao:m.f.versao } }); },
    conta_externa_salvar:({ p }) => /^[a-z0-9](?:[a-z0-9-]{0,38})$/i.test(p.identificador || '') ? (contas[p.registro || eu()] = p.identificador, st('ok')) : st('invalido', { campo:'identificador' }),
    pedido_abrir:({ p }) => { const s = S.find(z => z.chave === p.servico); if (!s) return st('invalido', { campo:'servico' }); if (s.chave === 'acesso'){ if (!item(p.item_id)) return st('invalido', { campo:'item_id' }); if (String(p.motivo || '').trim().length < 10) return st('invalido', { campo:'motivo' }); }
      for (const k of s.campos) if (k.obrigatorio && String(p.dados?.[k.chave] ?? '').trim().length < (k.minimo || 1)) return st('invalido', { campo:k.chave });
      const q = abrir(p); return st('ok', { protocolo:q.protocolo, id:q.id }); },
    pedido_ver:({ p_protocolo }) => { const q = achar(p_protocolo); if (!q || !([q.de, q.para].includes(eu()) || cuida() || q.etapas.some(e => e.l.includes(eu())))) return st('nao_encontrado'); return st('ok', { pedido:structuredClone(ver(q)) }); },
    pedidos_meus:({ p_estado }) => { const l = T.filter(q => [q.de, q.para].includes(eu())), and = q => ['em_aprovacao', 'aguarda_resposta', 'concedendo'].includes(q.estado); return st('ok', { pedidos:l.filter(q => p_estado === 'encerrados' ? !and(q) : p_estado === 'andamento' ? and(q) : true).map(resumo), contagem:{ andamento:l.filter(and).length, encerrados:l.filter(q => !and(q)).length } }); },
    pedidos_atendimento:({ p = {} }) => { if (!cuida()) return st('sem_permissao'); const G = { decidir:q => q.estado === 'em_aprovacao' && posso(q).decidir, conceder:q => q.estado === 'concedendo', outros:q => (q.estado === 'em_aprovacao' && !posso(q).decidir) || q.estado === 'aguarda_resposta', encerrados:q => ['concluido', 'recusado', 'cancelado', 'expirado'].includes(q.estado) };
      const f = T.filter(q => (!p.servico || q.servico === p.servico) && (!p.atendente || (p.atendente === 'ninguem' ? !q.atendente : p.atendente === 'eu' ? q.atendente === eu() : q.atendente === +p.atendente)) && (!p.busca || n2([q.titulo, M(q.para).nome, q.protocolo, q.motivo].join(' ')).includes(n2(p.busca))));
      return st('ok', { pedidos:f.filter(G[p.estado] || (() => true)).map(resumo).sort((a, b) => b.atrasado - a.atrasado || String(a.vence_em || '9').localeCompare(String(b.vence_em || '9'))), contagem:Object.fromEntries(Object.entries(G).map(([k, t]) => [k, T.filter(t).length])) }); },
    pedido_decidir:({ p }) => { const q = achar(p.id), e = q && aberta(q); if (!q) return st('nao_encontrado'); if (!posso(q).decidir){ const u = q.etapas.findLast(z => z.decidida_por); return !adm() && [q.de, q.para].includes(eu()) ? st('proprio_pedido') : u ? st('ja_decidida', { por:P(u.decidida_por), em:u.decidida_em }) : st('sem_permissao'); }
      if (p.decisao !== 'aprovar' && p.decisao !== 'encaminhar' && String(p.nota || '').trim().length < 3) return st('invalido', { campo:'nota' });
      if (p.decisao === 'pedir_info'){ e.estado = 'aguarda_resposta'; q.estado = 'aguarda_resposta'; ev(q, 'pediu_info', eu(), p.nota); return st('ok', { estado:q.estado, proxima:null }); }
      if (p.decisao === 'encaminhar'){ e.l = [+p.para]; ev(q, 'encaminhou', eu(), `Para ${M(+p.para).nome}. ${p.nota || ''}`.trim()); return st('ok', { estado:q.estado, proxima:{ nome:e.nome, pessoas:e.l.map(P) } }); }
      if (p.item_id && item(p.item_id)) { q.item = item(p.item_id).chave; delete q.dados.nao_sei; q.titulo = `GitHub, ${item(p.item_id).nome}`; }
      if (p.nivel && ordem(item(q.item), p.nivel) > ordem(item(q.item), q.nivel) || p.dias > q.dias) return st('invalido', { campo:'nivel' });
      if (p.nivel) q.nivel = p.nivel; if (p.dias) q.dias = p.dias;
      Object.assign(e, { decidida_por:eu(), decidida_em:agora(), nota:p.nota || null });
      if (p.decisao === 'recusar'){ e.estado = 'recusada'; q.estado = 'recusado'; ev(q, 'recusou', eu(), p.nota); return st('ok', { estado:q.estado, proxima:null }); }
      e.estado = 'aprovada'; ev(q, 'aprovou', eu(), p.nota); abrirEtapa(q); const pr = aberta(q); return st('ok', { estado:q.estado, proxima:pr ? { nome:pr.nome, pessoas:pr.l.map(P) } : null }); },
    pedidos_decidir:({ p }) => st('ok', { resultados:p.ids.slice(0, 20).map(id => { const q = achar(id); if (!resumo(q).lote) return { id, protocolo:q.protocolo, status:'sem_permissao' }; const z = RPC.pedido_decidir({ p:{ id, decisao:'aprovar', nota:p.nota } }).data; return { id, protocolo:q.protocolo, status:z.status }; }) }),
    pedido_responder:({ p }) => { const q = achar(p.id), e = aberta(q); ev(q, 'respondeu', eu(), p.texto); if (q.estado === 'aguarda_resposta'){ q.estado = 'em_aprovacao'; e.estado = 'aberta'; e.vence_em = maisUteis(agora(), 24); } return st('ok'); },
    pedido_comentar:({ p }) => { ev(achar(p.id), 'comentou', eu(), p.texto); return st('ok'); },
    pedido_cancelar:({ p_id }) => { const q = achar(p_id); q.estado = 'cancelado'; const e = aberta(q); if (e) e.estado = 'pulada'; ev(q, 'cancelou', eu()); return st('ok'); },
    pedido_cobrar:({ p_id }) => { const q = achar(p_id); if (!posso(q).cobrar) return st('cedo_demais'); q.cobrado = Date.now(); ev(q, 'cobrou', eu()); return st('ok'); },
    pedido_assumir:({ p_id }) => { const q = achar(p_id); q.atendente = eu(); ev(q, 'assumiu', eu()); return st('ok'); },
    pedido_conceder:({ p }) => { const q = achar(p.id); if (!posso(q).conceder) return st('sem_permissao'); q.concessao.tarefas.forEach((t, k) => t.feito = !!(p.tarefas?.[k]?.feito ?? p.tarefas?.[k])); if (q.concessao.tarefas.some(t => !t.feito)) return p.parcial ? st('ok', { estado:q.estado }) : st('invalido', { campo:'tarefas' });
      q.estado = 'concluido'; q.concessao.situacao = 'ativo'; q.comprovante = p.nota || null; ev(q, 'concedeu', eu(), p.nota); dar(q.para, q.item, q.nivel, q.dias || 90); return st('ok', { estado:'concluido', vence_em:q.concessao.vence_em }); },
    fluxos_lista:() => st('ok', { pode_editar:cuida(), fluxos:F.map(f => ({ ...f, sistemas:I.filter(i => i.fluxo === f.chave).length, servicos:S.filter(s => s.fluxo === f.chave).length, em_andamento:T.filter(q => ['em_aprovacao', 'aguarda_resposta'].includes(q.estado) && nomeFluxo(item(q.item)?.fluxo || S.find(s => s.chave === q.servico).fluxo) === f).length })) }),
    fluxo_salvar:({ p }) => { if (!cuida()) return st('sem_permissao'); if (!(p.etapas || []).every(e => e.nome?.trim())) return st('invalido', { campo:'etapas', motivo:'Toda etapa precisa de um nome.' }); let f = F.find(y => y.id === p.id); if (!f){ if (!p.nome) return st('invalido', { campo:'nome' }); f = { id:'f-' + (F.length + 1), chave:null, versao:0, ativo:true }; F.push(f); }
      Object.assign(f, p, { id:f.id, versao:f.versao + 1 }); return st('ok', { id:f.id, versao:f.versao }); },
    /* a Caixa, com o que este domínio sabe */
    caixa_minha:() => { const m = eu(), L = []; T.forEach(q => { const e = aberta(q), w = posso(q);
      if (q.estado === 'em_aprovacao' && e.l.includes(m) && w.decidir) L.push({ id:'ped-' + q.id, tipo:'pedido', verbo:'Decidir', titulo:q.titulo, detalhe:`${M(q.para).nome} pede ${(item(q.item)?.niveis.find(z => z.chave === q.nivel)?.nome || S.find(s => s.chave === q.servico).nome).toLowerCase()}`, de:P(q.para), desde:q.criado_em, vence_em:e.vence_em, atrasado:e.vence_em < agora(), href:'#/pedidos/' + q.protocolo, acao:{ tipo:'decidir', solicitacao_id:q.id, protocolo:q.protocolo, etapa:e.chave }, peso:80 });
      if (q.estado === 'concedendo' && dp(m)) L.push({ id:'con-' + q.id, tipo:'concessao', verbo:'Liberar', titulo:q.titulo, detalhe:`Aprovado para ${M(q.para).nome}`, de:P(q.para), desde:q.criado_em, vence_em:q.concessao.prazo, atrasado:q.concessao.prazo < agora(), href:'#/pedidos/' + q.protocolo, acao:{ tipo:'decidir', solicitacao_id:q.id, protocolo:q.protocolo }, peso:75 });
      if (w.responder) L.push({ id:'resp-' + q.id, tipo:'responder', verbo:'Responder', titulo:q.titulo, detalhe:q.eventos.findLast(z => z.tipo === 'pediu_info')?.texto, de:P(e.l[0]), desde:q.eventos.at(-1).criado_em, vence_em:null, atrasado:false, href:'#/pedidos/' + q.protocolo, acao:null, peso:85 }); });
      return st('ok', { itens:L }); }
  };
  RPC.portal_cancelar_solicitacao = a => RPC.pedido_cancelar(a);
  window.__pedidos = { T, I, F, S, teve, contas, RPC };
  window.supabase.createClient = function(){
    const k = base.apply(this, arguments), rpc0 = k.rpc;
    k.rpc = async (nome, args) => { if (window.__teste?.semPedidos || !RPC[nome] || (window.__semStubPedidos || []).includes(nome)) return window.__teste?.semPedidos && RPC[nome] && nome !== 'portal_cancelar_solicitacao' ? { data:null, error:{ code:'PGRST202', message:`Could not find the function public.${nome}` } } : rpc0(nome, args);
      (window.__rpcs ||= []).push({ nome, p:args?.p ?? args }); return structuredClone(await RPC[nome](args || {})); };
    return k;
  };
})();
