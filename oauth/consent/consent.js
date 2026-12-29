/* O pedido de conexão de um aplicativo ou agente de IA. O que cada um pode
   está em supabase/functions/mcp: ferramenta nova lá é linha nova aqui. */
(function () {
  'use strict';
  const { esc, nota } = UI;
  const $ = s => document.querySelector(s);
  const ID = new URLSearchParams(location.search).get('authorization_id');
  const PORTAL = '../../';
  const LE = [
    'Seu nome, registro, cargo e papéis no SOMA',
    'Suas atividades e as dos quadros que você vê',
    'Agenda como você a vê: eventos, marcos e ausências',
    'Seus check-ins e a sua sequência no LABBIO',
    'Quem está no LABBIO agora e quem planeja ir, como na tela Presença',
    'Suas reuniões gerais: presença, faltas e justificativas',
    'Equipe: nome, cargo, grupos e e-mail institucional',
    'Suas notificações do SOMA, e o resumo do dia se você ligar',
    'Suas solicitações e o catálogo do que pode solicitar',
    'Treinamentos disponíveis para você e as suas propostas',
    'Reporte semanal dos seus liderados, se você tem equipe, e o cronograma do Studio, se você entra nele',
    'Publicações do feed da equipe',
    'Fotos aprovadas do banco de imagens da marca',
  ];
  const FAZ = [
    'Criar e comentar atividades nos quadros em que você participa, e mudar a descrição e o status delas',
    'Criar eventos nos próximos 30 dias, convidar pessoas e responder convites',
    'Justificar a sua ausência em reuniões gerais',
    'Abrir solicitações em seu nome, comentar e responder nas suas',
    'Criar treinamentos e enviar para a revisão',
    'Preencher e enviar o reporte semanal, com as sinalizações que você confirmar, se você tem equipe',
    'Guardar trackers seus',
  ];
  /* o que não existe entre as ferramentas da função mcp. Não é promessa sobre
     o token: quem o limita é o banco (_3.0/SSO.md, parte 6). */
  const NAO = [
    'Enviar e-mails, publicar no feed, excluir atividades ou cancelar eventos',
    'Aprovar ou recusar solicitações',
    'Conceder ou revogar acessos',
    'Ver senhas, e-mail pessoal ou telefone de colegas',
    'Mostrar o que está fechado para você',
  ];
  const ESCOPOS = { openid:'identidade', email:'e-mail da conta', profile:'nome do perfil', phone:'telefone da conta' };
  const SEM_RESPOSTA = 'O servidor não respondeu. Confira a internet e tente de novo.';
  const VENCIDO = /expired|not.?found|invalid|validation|already/i;

  /* dentro de um quadro de outro site, o botão de permitir seria isca para clique */
  if (window.top !== window.self) { document.body.textContent = 'Abra a solicitação numa aba própria.'; return; }

  let sso, sb, eu = null, cliente = null, modo = null;
  try { sso = NROSSO.iniciar({ lerEndereco:false }); sb = sso.sb; } catch (e) { console.error(e); }

  /* info: a regra que ninguém vê, no (i) ao lado do título */
  function desenhar(titulo, corpo, info) {
    $('#passo').innerHTML = `${info ? '<div class="n-tit">' : ''}<h1 id="titulo" tabindex="-1">${esc(titulo)}</h1>${info ? `${UI.info(info, `Sobre ${titulo}`)}</div>` : ''}${corpo}<div id="aviso-pe"></div>${eu ? `<p class="nota"><span>Conta ${esc(eu.email)}</span><button type="button" data-ir="outra">Usar outra conta</button></p>` : ''}`;
    document.title = `${titulo} | NeuroDynamics`; $('#titulo').focus({ preventScroll:true });
  }
  const avisar = (tipo, texto) => { $('#aviso-pe').innerHTML = texto ? nota(tipo, esc(texto)) : ''; if (tipo !== 'erro') $('#fala').textContent = texto || ''; };
  const guia = t => `<p class="hint">${t}</p>`;
  const lista = l => `<ul class="cs-lista">${l.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const bt = (rotulo, ir, classe = 'ghost') => `<button type="button" class="btn ${classe} grande cheio" data-ir="${ir}">${rotulo}</button>`;
  const semRede = e => e?.name === 'AuthRetryableFetchError' || e?.status === 0 || e?.status >= 500;
  const falhou = e => desenhar('Página indisponível', nota('erro', semRede(e) ? SEM_RESPOSTA : 'O servidor recusou. Tente de novo em instantes.') + bt('Tentar de novo', 'recarregar', 'confirma'));
  /* endereço de volta: https, ou o esquema próprio de um aplicativo instalado. Nunca código. */
  const seguro = v => { try { return !/^(javascript|data|blob|vbscript|file):$/i.test(new URL(v).protocol); } catch (_) { return false; } };
  const hostDe = v => { try { const u = new URL(v); return u.host || u.protocol.replace(':', ''); } catch (_) { return ''; } };
  const chamar = async (fn, a) => { try { const { data } = await sb.rpc(fn, a); return data; } catch (_) { return null; } };

  async function pedido() {
    const { data, error } = await sb.auth.oauth.getAuthorizationDetails(ID);
    if (error && !VENCIDO.test(`${error.code} ${error.message}`)) return falhou(error);
    if (error) return desenhar('Solicitação vencida', guia('Volte ao aplicativo e comece a conexão de novo.') + bt('Ver aplicativos conectados', 'lista'));
    if (!data.authorization_id && data.redirect_url) return voltar(data.redirect_url);

    cliente = data.client || {};
    const nome = cliente.name || 'aplicativo sem nome', host = hostDe(data.redirect_uri);
    const escopos = String(data.scope || '').split(/\s+/).filter(Boolean).map(s => ESCOPOS[s] || s);
    if (await chamar('conta_ativa') === false)
      return desenhar(`Conectar ${nome} ao SOMA`, nota('erro', 'Esta conta não pode conectar aplicativos: o vínculo foi encerrado, é sob demanda ou é de fora da equipe.') + `<div class="cs-acoes">${bt('Recusar', 'recusar')}</div>`);
    /* o rascunho de e-mail é só do NRO_LEADERSHIP e as peças, de quem entra no Studio: quem decide é o banco */
    const [email, studio, feed, pr, ped] = await Promise.all([chamar('email_rascunho_pode'), chamar('studio_pode_acessar'), chamar('feed_pode_propor'), chamar('conector_preferencias_minhas'), chamar('conector_pedido', { p_autorizacao:ID })]);
    /* o endereço de um agente só serve a quem o criou (db/3.3.0) */
    if (/^agente_/.test(ped?.status || '')) return desenhar('Agente indisponível', nota('erro', ped.status === 'agente_de_outra_pessoa' ? 'Este endereço é do agente de outra pessoa. Crie o seu no SOMA.' : 'Este agente foi revogado ou não existe. Crie outro no SOMA.') + `<div class="cs-acoes"><a class="btn ghost grande cheio" href="${PORTAL}#/acessos/agentes">Ver agentes</a>${bt('Recusar', 'recusar')}</div>`);
    const agente = ped?.agente || null;
    const faz = [...FAZ, ...(email === true ? ['Deixar rascunhos de e-mail na sua Caixa, sem enviar, porque você está no NRO_LEADERSHIP'] : []), ...(studio === true ? ['Criar ideias, publicações e peças da marca, porque você tem acesso ao Studio'] : []), ...(feed === true ? ['Escrever histórias e reportagens para a mesa editorial do feed'] : [])];
    modo = pr?.status === 'ok' ? (pr.conectores || []).find(c => c.conector_id === cliente.id)?.so_leitura === true : null;
    /* as listas e o endereço ficam à vista: são a decisão da pessoa, não explicação */
    desenhar(agente ? `Conectar ${nome} como ${agente.nome}` : `Conectar ${nome} ao SOMA`, `
      ${guia(`Endereço de volta: <b>${esc(host)}</b>. O nome é o que o aplicativo informou.`)}
      <h2>Leitura</h2>${lista(LE)}
      <h2>Ações em seu nome</h2>${lista(faz)}
      <h2>Não incluído no conector</h2>${lista(NAO)}
      <p class="cs-nota">${agente ? `O agente <b>${esc(agente.nome)}</b> é seu.` : 'O assistente é registrado em seu nome, para uso geral.'} Quem permite responde pelo que for feito, marcado como <b>via ${esc(agente?.nome || nome)}</b>.</p>
      <p class="cs-nota">O que for lido passa pelo serviço de ${esc(nome)}.${escopos.length ? ` Dados da conta incluídos: ${esc(escopos.join(', '))}.` : ''}</p>
      <p class="cs-nota">Para revogar: <a href="./">Aplicativos conectados</a>. A conexão vale 60 dias.</p>
      ${modo === null ? '' : `<label class="n-marca"><input type="checkbox" id="so-leitura" ${modo ? 'checked' : ''}> Só leitura, sem as ações em seu nome</label>`}
      <div class="cs-acoes">${bt('Recusar', 'recusar')}${bt('Permitir', 'permitir', 'confirma')}</div>`, 'Confira se o endereço é o do aplicativo em que a conexão começou. Em caso de dúvida, recuse.');
  }

  function voltar(href) {
    if (!seguro(href)) return desenhar('Endereço de volta inseguro', guia('Nada foi aberto: o endereço informado pelo aplicativo não é de uma página.') + bt('Ver aplicativos conectados', 'lista'));
    location.replace(href);
  }

  async function decidir(sim) {
    const botoes = [...document.querySelectorAll('.cs-acoes .btn')], soltar = () => botoes.forEach(b => { b.disabled = false; });
    botoes.forEach(b => { b.disabled = true; }); avisar();
    /* quem ligou a segunda etapa usa a segunda etapa: a senha sozinha não abre a conta a um agente */
    if (sim && (await sso.exigirNivel('aal2', { minutos:null, ir:false })).motivo === 'falta_codigo') return sso.irParaEntrada(undefined, { nivel:'aal2', troca:false });
    const quer = $('#so-leitura')?.checked;
    if (sim && modo !== null && quer !== modo) {
      if ((await chamar('conector_preferencias_salvar', { p:{ conector_id:cliente.id, so_leitura:quer } }))?.status !== 'ok') { soltar(); return avisar('erro', 'O modo só leitura não foi salvo, e nada foi permitido. Tente de novo.'); }
      modo = quer;
    }
    const o = sb.auth.oauth, { data, error } = await (sim ? o.approveAuthorization(ID, { skipBrowserRedirect:true }) : o.denyAuthorization(ID, { skipBrowserRedirect:true }));
    if (error) { soltar(); return avisar('erro', semRede(error) ? SEM_RESPOSTA : VENCIDO.test(`${error.code} ${error.message}`) ? 'A solicitação venceu. Volte ao aplicativo e comece de novo.' : 'O servidor recusou. Tente de novo em instantes.'); }
    if (data?.redirect_url) { avisar('ok', sim ? 'Permitido. Voltando ao aplicativo.' : 'Recusado. Voltando ao aplicativo.'); return voltar(data.redirect_url); }
    avisar('ok', sim ? 'Permitido. Pode fechar esta aba.' : 'Recusado. Pode fechar esta aba.');
  }

  async function conectados() {
    const { data, error } = await sb.auth.oauth.listGrants();
    if (error) return falhou(error);
    const l = Array.isArray(data) ? data : [];
    desenhar('Aplicativos conectados', (l.length ? guia(`${l.length} com acesso ao SOMA pela sua conta.`) + l.map(g => {
      const c = g.client || {};
      return `<div class="cs-linha"><span><b>${esc(c.name || c.id)}</b>${g.granted_at ? `<small>desde ${esc(new Date(g.granted_at).toLocaleDateString('pt-BR'))}</small>` : ''}</span><button type="button" class="btn ghost" data-ir="revogar" data-id="${esc(c.id)}" aria-label="Revogar ${esc(c.name || c.id)}">Revogar</button></div>`;
    }).join('') : guia('Nenhum aplicativo conectado.')) + `<p class="nota"><a href="${PORTAL}">Abrir SOMA</a></p>`, l.length ? 'Revogar desconecta na hora. Para voltar, conecte de novo pelo aplicativo.' : '');
  }
  async function revogar(b) {
    b.disabled = true; avisar();
    const { error } = await sb.auth.oauth.revokeGrant({ clientId:b.dataset.id });
    if (error) { b.disabled = false; return avisar('erro', semRede(error) ? SEM_RESPOSTA : 'O servidor recusou. Tente de novo em instantes.'); }
    await conectados(); avisar('ok', 'Aplicativo desconectado.');
  }

  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-ir]'); if (!b) return;
    const ir = b.dataset.ir;
    if (ir === 'permitir' || ir === 'recusar') decidir(ir === 'permitir');
    else if (ir === 'revogar') revogar(b);
    else if (ir === 'recarregar') location.reload();
    else if (ir === 'lista') location.href = './';
    else if (ir === 'outra') { await sso.sair({ ir:false }); sso.irParaEntrada(); }
  });

  (async () => {
    if (!sso) return desenhar('Página indisponível', nota('erro', 'Parte dela não chegou. Confira a internet e recarregue.') + bt('Recarregar', 'recarregar', 'confirma'));
    const s = await sso.exigirSessao(); if (!s) return;   // sem sessão: a entrada única, e de volta para este pedido
    eu = s.user;
    return ID ? pedido() : conectados();
  })().catch(e => { console.error(e); falhou(e); });
})();
