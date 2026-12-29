/* ============================================================
   MÓDULO · CONTA (3.0.0)
   Quem a pessoa é para a organização e o que é só dela. Carregado sob
   demanda em #/conta.

     #/conta              quem eu sou, meu cadastro, contas de fora, quem
                          decide no meu lugar
     #/conta/seguranca    senha, segunda etapa, aparelhos e assistentes de IA
     #/conta/avisos       neste aparelho, por assunto, e o teste de envio
     #/conta/aparencia    tema, mesa e letra, com a amostra ao lado

   Meus dados, Recadastro e Termo de sigilo são telas à parte
   (mod-cadastro, mod-termo), em #/conta/dados, /recadastro e /termo.
   ============================================================ */
const CTA_SECOES = [['conta', 'Conta', '#/conta'], ['seguranca', 'Segurança', '#/conta/seguranca'], ['avisos', 'Avisos', '#/conta/avisos'], ['aparencia', 'Aparência', '#/conta/aparencia']];
const CTA_SENHA_MINIMA = 12;
const ctaM = { ficha:null, sessoes:null, agentes:null, canais:null, fatores:null };

async function pageConta(sub){
  const sec = CTA_SECOES.some(([k]) => k === sub) ? sub : 'conta';
  $('#main').innerHTML = UI.cab({ titulo:'Conta' }) + UI.secoes(CTA_SECOES, sec, 'Seções da conta') + `<div id="cta" data-sec="${sec}">${UI.esqueleto(5)}</div>`;
  const nav = $('#main .n-secoes'), a = nav?.querySelector('[aria-current]'); if (a) nav.scrollLeft = a.offsetLeft - 16;
  await { conta:ctaConta, seguranca:ctaSeguranca, avisos:ctaAvisos, aparencia:ctaAparencia }[sec]();
  /* o aviso do Início traz direto para o envio; o endereço volta a ser o da conta, para o recarregar não reabrir a janela */
  if (sub === 'foto' && ctaEl('conta')){ history.replaceState(null, '', location.pathname + location.search + '#/conta'); modalFoto(state.perfil?.registro); }
}
const ctaEl = sec => { const e = $('#cta'); return e?.dataset.sec === sec ? e : null; };
/* chama o banco e devolve sempre a mesma forma. falta: a função ainda não chegou */
const ctaRpc = async (nome, p) => { const r = await sb.rpc(nome, p).then(x => x, e => ({ error:e || {} })); return { ok:!r.error && r.data?.status === 'ok', d:r.data, erro:r.error, falta:caixaFaltaFuncao(r.error) }; };
const CTA_CHEGA = 'Indisponível até a atualização do banco.';
const ctaPorque = (r, padrao) => r.falta ? CTA_CHEGA : r.d?.status && MOTIVO_RPC[r.d.status] ? MOTIVO_RPC[r.d.status] : `${padrao} Confira a conexão e tente de novo.`;

/* ============================================================
   CONTA
   ============================================================ */
async function ctaConta(){
  const reg = state.perfil.registro, eu = state.membros.find(m => m.registro === reg);
  if (!reg) return void (ctaEl('conta').innerHTML = `<section class="n-superficie">${UI.vazio({ titulo:'Conta sem vínculo com uma ficha: fale com o Depto. de Pessoal.', acaoHtml:'<a class="btn ghost" href="#/pessoas">Pessoas</a>' })}</section>`);
  const r = await ctaRpc('pessoa_ver', { p_registro:reg }); if (!ctaEl('conta')) return;
  /* sem a 3.0 no banco, a ficha se monta com o que o portal já sabe */
  ctaM.ficha = r.ok ? r.d : { pessoa:{ ...eu, situacao:eu?.status, grupos:(eu?.grupos || []).map(nome => ({ nome })), gestor:state.membros.find(m => m.registro === eu?.gestor_registro) || null, liderados:state.membros.filter(m => m.gestor_registro === reg && m.status === 'Ativo') }, contas_externas:null, acessos:null };
  ctaDesenharConta(r);
}
function ctaDesenharConta(r){
  const el = ctaEl('conta'); if (!el) return;
  const f = ctaM.ficha, p = f.pessoa, eu = state.membros.find(m => m.registro === p.registro) || p, ob = state.obrigacao || {}, papeis = (state.perfil.papeis || []).filter(x => x !== 'leitura').map(x => PAPEIS[x]).filter(Boolean);
  const seta = UI.ic('ir', 'n-seta');
  const conferido = ob.recadastro?.dados_confirmados_em || ob.termo?.dados_confirmados_em;
  const cadastro = [
    UI.item({ href:'#/conta/dados', iconeHtml:UI.quadro('pessoa'), titulo:'Meus dados', detalhe:conferido ? `Conferidos em ${fmtD(conferido)}` : 'Documento, endereço, curso e contato', fimHtml:seta }),
    UI.item({ href:'#/conta/recadastro', iconeHtml:UI.quadro('checklist'), titulo:'Recadastro', detalhe:{ pendente:ob.recadastro?.titulo || 'Semestre atual', concluido:'Semestre atual' }[ob.recadastro?.status] || 'Nenhum em andamento', fimHtml:(ob.recadastro?.status === 'pendente' ? UI.estado('espera', 'Falta concluir') : ob.recadastro?.status === 'concluido' ? UI.estado('aprovado', 'Em dia') : '') + seta }),
    ob.termo && ob.termo.status !== 'nenhum' ? UI.item({ href:'#/conta/termo', iconeHtml:UI.quadro('assinatura'), titulo:'Termo de sigilo do LABBIO', detalhe:ob.termo.status === 'devolvido' ? 'Arquivo devolvido pelo Depto. de Pessoal' : ob.termo.enviado_em ? `Enviado em ${fmtD(ob.termo.enviado_em)}` : 'Baixar, assinar no gov.br e enviar',
      fimHtml:({ conferido:UI.estado('aprovado', 'Conferido'), enviado:UI.estado('andamento2', 'Em conferência'), devolvido:UI.estado('recusado', 'Devolvido') }[ob.termo.status] || UI.estado('espera', 'Falta enviar')) + seta }) : ''];
  el.innerHTML = `<div class="n-objeto"><div class="cta-col">
    <section class="n-superficie cta-eu"><div class="cta-eu-topo">
        <button type="button" class="cta-foto" onclick="modalFoto(${+p.registro})" aria-label="Trocar foto" data-dica="Trocar foto">${UI.retrato(eu, 'gg')}<span>${UI.ic('camera')}</span></button>
        <div><h2>${esc(p.nome)}</h2><p>${esc([p.cargo, p.departamento || eu.departamento].filter(Boolean).join(', '))}</p>${papeis.length ? `<p class="cta-papeis">${papeis.map(x => `<span class="n-tag">${esc(x)}</span>`).join('')}</p>` : ''}</div>
      </div>
      ${UI.pares([['Registro', `<span class="n-cod">NRO-${String(p.registro).padStart(3, '0')}</span>`], ['Situação', esc(p.situacao || '')], ['E-mail da NRO', p.email_nro || eu.email_nro ? `<a href="mailto:${esc(p.email_nro || eu.email_nro)}">${esc(p.email_nro || eu.email_nro)}</a>` : null],
        ['E-mail de acesso', esc(state.perfil.email || f.conta?.email || '')], ['Gestor', p.gestor ? `<a class="cta-pessoa" href="#/pessoas/${+p.gestor.registro}">${UI.pessoa(p.gestor, p.gestor.cargo)}</a>` : 'Sem gestor'],
        ['Grupos', p.grupos?.length ? p.grupos.map(g => esc(gNomeCurto(g.nome))).join(', ') : 'Nenhum'], ['Na equipe desde', p.na_equipe_desde ? esc(UI.data(p.na_equipe_desde).toLocaleDateString('pt-BR', { month:'long', year:'numeric' })) : null]])}
      <div class="n-acoes cta-pe"><a class="btn ghost" href="#/pessoas/${+p.registro}">Ver meu perfil</a></div></section>
    ${UI.secao({ titulo:'Meu cadastro', corpoHtml:UI.lista(cadastro.filter(Boolean)) })}
    ${UI.secao({ titulo:'Contas em outros sistemas', info:'Os convites dos repositórios vão para a conta do GitHub. A do Google é criada pelo Depto. de Pessoal.', id:'cta-ext', corpoHtml:ctaExternas(f, r) })}
  </div><aside class="n-lateral" aria-label="Na organização">
    ${UI.secao({ titulo:'Meus acessos', acaoHtml:'<a href="#/acessos">Abrir</a>', corpoHtml:ctaAcessos(f) })}
    ${UI.secao({ titulo:'Substituto', info:'Durante um afastamento aprovado, recebe as solicitações que chegarem para você.', id:'cta-sub', corpoHtml:ctaSubstituto(p, r) })}
    ${p.liderados?.length ? UI.secao({ titulo:'Liderados', corpoHtml:UI.lista(p.liderados.slice(0, 6).map(m => UI.item({ href:`#/pessoas/${+m.registro}`, iconeHtml:UI.retrato(m), titulo:m.nome, detalhe:m.cargo }))) + (p.liderados.length > 6 ? `<p class="n-ajuda cta-mais">Mais ${p.liderados.length - 6} no organograma.</p>` : '') }) : ''}
  </aside></div>`;
}
/* o nome do grupo como as pessoas falam, sem o prefixo do cadastro */
const gNomeCurto = n => maiuscula(String(n || '').replace(/^NRO_/, '').replace(/_/g, ' ').toLowerCase().replace(/\b(ti|ri|ia|ufmg|okrs?|pmo)\b/g, x => x.toUpperCase()));
function ctaAcessos(f){
  if (!f.acessos) return '<p class="n-ajuda">Não foi possível carregar os acessos.</p>';
  const n = f.acessos.length, logo = f.acessos.filter(a => a.vence_em && new Date(a.vence_em) - Date.now() < 14 * 864e5);
  return `<p class="cta-num"><b>${n}</b> ${n === 1 ? 'acesso ativo' : 'acessos ativos'}${f.pelo_grupo?.length ? ` e ${f.pelo_grupo.length} pelo grupo` : ''}</p>${logo.length ? UI.lista(logo.slice(0, 3).map(a => UI.item({ href:'#/acessos', iconeHtml:UI.quadro('relogio'), titulo:a.item?.nome, detalhe:maiuscula(UI.prazo(a.vence_em)) }))) : '<p class="n-ajuda">Nenhum vence nos próximos 14 dias.</p>'}`;
}
/* ---------- contas de fora ---------- */
function ctaExternas(f, r){
  if (!f.contas_externas) return `<p class="n-ajuda">${r?.falta ? CTA_CHEGA : 'Não foi possível carregar as contas.'}</p>`;
  const de = p => f.contas_externas.find(c => c.provedor === p), gh = de('github'), go = de('google');
  const marca = c => c?.identificador ? c.verificada ? UI.estado('aprovado', 'Conferida', { fraco:true }) : UI.estado('andamento1', 'Falta conferir', { fraco:true }) : '';
  return UI.lista([
    UI.item({ iconeHtml:UI.quadro('codigo'), titulo:'GitHub', detalhe:gh?.identificador ? `@${gh.identificador}` : 'Não informado', fimHtml:`${marca(gh)}<button type="button" class="btn ghost mini" onclick="ctaGithub()">${gh?.identificador ? 'Trocar' : 'Informar'}</button>` }),
    UI.item({ iconeHtml:UI.quadro('email'), titulo:'Google', detalhe:go?.identificador || 'Não criada', fimHtml:marca(go) })]);
}
function ctaGithub(){
  const atual = ctaM.ficha?.contas_externas?.find(c => c.provedor === 'github')?.identificador || '';
  const j = NRO.janela(`<h2>Conta do GitHub</h2><form id="cta-gh">${UI.campo({ id:'cta-gh-u', rotulo:'Usuário', valor:atual, exemplo:'nome-de-usuario', info:'Recebe os convites dos repositórios.', extra:{ autocomplete:'off', autocapitalize:'none', spellcheck:'false', maxlength:39 } })}
    <div class="n-acoes"><button type="button" class="btn" data-fecha>Cancelar</button><button type="submit" class="btn solid">Salvar</button></div></form>`, { rotulo:'Conta do GitHub' });
  j.querySelector('input').focus();
  j.querySelector('form').onsubmit = async ev => {
    ev.preventDefault();
    const u = $('#cta-gh-u').value.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/^@/, '').replace(/\/.*$/, '');
    if (!/^[a-z0-9](?:[a-z0-9-]{0,38})$/i.test(u)) return UI.erroNoCampo('cta-gh-u', 'Informe só o nome de usuário: letras, números e hífen, até 39.');
    await NRO.ocupado(j.querySelector('.solid'), async () => {
      const r = await ctaRpc('conta_externa_salvar', { p:{ provedor:'github', identificador:u } });
      if (!r.ok) return UI.erroNoCampo('cta-gh-u', r.d?.status === 'invalido' ? r.d.motivo || 'Nome de usuário recusado pelo GitHub.' : ctaPorque(r, 'Não foi possível salvar.'));
      j.close(); toast('Conta do GitHub salva.'); if (ctaEl('conta')) ctaConta();
    });
  };
}
/* ---------- quem decide no meu lugar ---------- */
function ctaSubstituto(p, r){
  if (!r.ok) return `<p class="n-ajuda">${r.falta ? CTA_CHEGA : 'Não foi possível carregar.'}</p>`;
  const gente = state.membros.filter(m => m.status === 'Ativo' && m.registro !== p.registro).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  return UI.campo({ id:'cta-subst', rotulo:'Decide no meu lugar', valor:p.substituto?.registro || '', opcoes:[['', p.gestor ? `Ninguém, passa para ${primeiroNome(p.gestor.nome)}` : 'Ninguém'], ...gente.map(m => [m.registro, m.nome])],
    extra:{ onchange:'ctaSalvarSubstituto(this)' } });
}
async function ctaSalvarSubstituto(s){
  const antes = ctaM.ficha.pessoa.substituto, reg = s.value ? +s.value : null;
  const r = await NRO.ocupado(s, () => ctaRpc('substituto_salvar', { p:{ registro:reg } }));
  if (!r.ok){ s.value = antes?.registro || ''; return void UI.erroNoCampo('cta-subst', ctaPorque(r, 'Não foi possível salvar.')); }
  ctaM.ficha.pessoa.substituto = reg ? state.membros.find(m => m.registro === reg) : null;
  toast(reg ? `Substituto: ${ctaM.ficha.pessoa.substituto.nome}.` : 'Substituto retirado.');
}

/* ============================================================
   SEGURANÇA
   ============================================================ */
async function ctaSeguranca(){
  const nada = { data:null, error:{} };
  const [s, f, g, a, pr] = await Promise.all([ctaRpc('sessoes_minhas'), sb.auth.mfa?.listFactors?.().then(x => x, () => nada) ?? nada, sb.auth.oauth?.listGrants?.().then(x => x, () => nada) ?? null, state.perfil.registro ? ctaRpc('agentes_lista') : null, ctaRpc('conector_preferencias_minhas')]);
  const el = ctaEl('seguranca'); if (!el) return;
  ctaM.sessoes = s; ctaM.grants = g; ctaM.agentes = a?.ok ? a.d.agentes || [] : []; ctaM.conectores = pr?.ok ? pr.d.conectores || [] : [];
  ctaM.fatores = f.error ? null : (f.data?.all || []).filter(x => x.status === 'verified');
  const falta = s.ok && s.d.nivel?.exigido && !s.d.nivel.ok;
  el.innerHTML = `<div class="cta-col">
    ${falta ? UI.nota('atencao', `<b>Segunda etapa obrigatória para decidir e conceder.</b> Ligue a segunda etapa e entre de novo.`) : ''}
    ${UI.secao({ titulo:'Entrada', corpoHtml:ctaEntrada() })}
    ${UI.secao({ titulo:'Aparelhos', info:'Um aparelho encerrado pode levar até uma hora para sair.', id:'cta-ses', acaoHtml:'<button type="button" onclick="ctaSairDosOutros(this)">Sair dos outros aparelhos</button>', corpoHtml:ctaSessoes(s) })}
    ${UI.secao({ titulo:'Assistentes de IA', info:'Um assistente lê e prepara em seu nome. Aprovar, conceder e revogar acesso continua só com você. Cada conexão vale 60 dias; depois, conecte de novo.', id:'cta-ia', acaoHtml:'<a href="#/acessos/agentes">Agentes</a>', corpoHtml:ctaAssistentes() })}</div>`;
}
/* a segunda etapa se liga na entrada única, que já sabe fazer isso, e volta para cá */
const ctaEntradaUnica = () => `auth/entrar/?nivel=aal2&voltar=${encodeURIComponent(location.origin + location.pathname + '#/conta/seguranca')}`;
function ctaEntrada(){
  const fa = ctaM.fatores, tem = fa?.length, chave = fa?.some(x => x.factor_type === 'webauthn');
  return UI.lista([
    UI.item({ iconeHtml:UI.quadro('senha'), titulo:'Senha', detalhe:state.perfil.email || '', fimHtml:'<button type="button" class="btn ghost mini" onclick="ctaSenha()">Trocar</button>' }),
    UI.item({ iconeHtml:UI.quadro('escudo'), titulo:'Segunda etapa', detalhe:fa === null ? 'Não foi possível carregar. Recarregue a página.' : tem ? `${chave ? 'Chave de acesso' : 'Código do aplicativo autenticador'}, desde ${fmtD(fa[0].created_at)}` : 'Código no celular, além da senha',
      fimHtml:fa === null ? '' : tem ? `${UI.estado('aprovado', 'Ligada', { fraco:true })}<button type="button" class="btn ghost mini" onclick="ctaDesligarEtapa(this)">Desligar</button>` : `<a class="btn solid mini" href="${esc(ctaEntradaUnica())}">Ligar</a>` })]);
}
async function ctaDesligarEtapa(bt){
  if (!await NRO.perguntar({ titulo:'Desligar a segunda etapa?', texto:'A conta passa a depender só da senha, e você pode deixar de aprovar e conceder acessos.', botao:'Desligar', perigo:true })) return;
  await NRO.ocupado(bt, async () => {
    for (const f of ctaM.fatores){ const { error } = await sb.auth.mfa.unenroll({ factorId:f.id }).then(x => x, e => ({ error:e }));
      if (error) return /aal2|insufficient/i.test(`${error.code} ${error.message}`) ? toast('Entre de novo com o código para desligar.', true, { rotulo:'Entrar com o código', fn:() => { location.href = ctaEntradaUnica(); } }) : toast('Não foi possível desligar. Tente de novo.', true); }
    toast('Segunda etapa desligada.'); await ctaSeguranca();
  });
}
function ctaSenha(){
  const olho = id => `<div class="cta-senha"><input type="password" id="${id}" name="${id}" autocomplete="new-password" aria-describedby="${id}-aj ${id}-er"></div>`;
  const j = NRO.janela(`<h2>Trocar senha</h2><form id="cta-sn"><input type="email" autocomplete="username" value="${esc(state.perfil.email || '')}" readonly hidden>
    ${UI.campo({ id:'cta-s1', rotulo:'Senha nova', controleHtml:olho('cta-s1'), ajuda:`Mínimo de ${CTA_SENHA_MINIMA} caracteres` })}
    <label class="n-marca"><input type="checkbox" id="cta-ver" onchange="$('#cta-s1').type = this.checked ? 'text' : 'password'"> Mostrar senha</label>
    <label class="n-marca"><input type="checkbox" id="cta-outros" checked> Sair dos outros aparelhos</label>
    <div class="n-acoes"><button type="button" class="btn" data-fecha>Cancelar</button><button type="submit" class="btn solid">Salvar</button></div></form>`, { rotulo:'Trocar senha' });
  $('#cta-s1').focus();
  j.querySelector('form').onsubmit = async ev => {
    ev.preventDefault(); const v = $('#cta-s1').value, falta = CTA_SENHA_MINIMA - v.length;
    if (falta > 0) return UI.erroNoCampo('cta-s1', `${falta === 1 ? 'Falta 1 caractere' : `Faltam ${falta} caracteres`}.`);
    await NRO.ocupado(j.querySelector('.solid'), async () => {
      const { error } = await sb.auth.updateUser({ password:v }).then(x => x, e => ({ error:e })), t = `${error?.code} ${error?.message}`;
      if (error) return UI.erroNoCampo('cta-s1', /same_password|different from the old/i.test(t) ? 'A senha nova é igual à atual. Escolha outra.' : /weak_password|pwned/i.test(t) ? 'Esta senha é fraca ou apareceu em vazamentos. Escolha outra.' : /aal2|insufficient/i.test(t) ? 'Entre de novo com o código da segunda etapa antes de trocar a senha.' : /reauth/i.test(t) ? 'Saia, entre de novo e troque a senha.' : 'O servidor não respondeu. Confira a internet e tente de novo.');
      if ($('#cta-outros').checked) await sb.auth.signOut({ scope:'others' }).catch(() => {});
      j.close(); toast('Senha trocada.'); if (ctaEl('seguranca')) ctaSeguranca();
    });
  };
}
/* ---------- aparelhos ---------- */
function ctaSessoes(s){
  if (!s.ok) return `<p class="n-ajuda">${s.falta ? CTA_CHEGA : 'Não foi possível carregar os aparelhos.'}</p>`;
  const l = (s.d.sessoes || []).filter(x => !x.conector).sort((a, b) => b.atual - a.atual || String(b.vista_em).localeCompare(String(a.vista_em)));
  return UI.lista(l.map(x => UI.item({ iconeHtml:UI.quadro(/iphone|android|ipad|celular/i.test(x.aparelho || '') ? 'celular' : 'computador'), titulo:x.aparelho || 'Aparelho sem nome',
    detalhe:[x.atual ? null : `Usado ${UI.quando(x.vista_em)}`, `entrou ${UI.quando(x.criada_em)}`, x.ip ? `endereço ${x.ip}` : null].filter(Boolean).map((t, i) => i ? t : maiuscula(t)).join(', '),
    fimHtml:x.atual ? '<span class="n-tag">Este aparelho</span>' : `<button type="button" class="btn ghost mini" onclick="ctaEncerrar('${esc(x.id)}', this)" aria-label="Encerrar ${esc(x.aparelho || 'este aparelho')}">Encerrar</button>` })),
    '<p class="n-ajuda">Só este aparelho está conectado.</p>');
}
async function ctaEncerrar(id, bt){
  const r = await NRO.ocupado(bt, () => ctaRpc('sessao_encerrar', { p_id:id }));
  if (!r.ok && r.d?.status !== 'nao_encontrado') return toast(ctaPorque(r, 'Não foi possível encerrar.'), true);
  toast('Aparelho encerrado.'); if (ctaEl('seguranca')) ctaSeguranca();
}
async function ctaSairDosOutros(bt){
  if (!await NRO.perguntar({ titulo:'Sair dos outros aparelhos?', texto:'Este aparelho continua conectado.', botao:'Sair dos outros' })) return;
  const { error } = await NRO.ocupado(bt, () => sb.auth.signOut({ scope:'others' }).then(x => x || {}, e => ({ error:e })));
  if (error) return toast('Não foi possível sair dos outros aparelhos. Confira a conexão e tente de novo.', true);
  toast('Outros aparelhos desconectados.'); if (ctaEl('seguranca')) ctaSeguranca();
}
/* ---------- assistentes de IA que entram em nome da pessoa ---------- */
function ctaAssistentes(){
  const g = ctaM.grants;
  if (!g || g.error) return `<p class="n-ajuda">${g ? 'Não foi possível carregar os assistentes. Recarregue a página.' : 'Lista indisponível.'}</p>`;
  const l = g.data || [];
  return UI.lista(l.map(x => { const a = ctaM.agentes.find(y => y.conector_id === x.client?.id), c = ctaM.conectores.find(y => y.conector_id === x.client?.id && y.vale_ate), nome = a?.chave ? `${a.nome}, no ${x.client?.name || 'assistente'}` : x.client?.name || 'Assistente sem nome';
    return UI.item({ iconeHtml:UI.quadro('agente'), titulo:nome, detalhe:[a?.para_que, `Autorizado em ${fmtD(x.granted_at)}`, a?.ultimo_uso ? `usado ${UI.quando(a.ultimo_uso)}` : null, c ? `vale até ${fmtD(c.vale_ate)}` : null, c?.so_leitura ? 'só leitura' : null].filter(Boolean).join(', '),
      fimHtml:`${c ? `<button type="button" class="btn ghost mini" onclick="ctaAjustarAssistente('${esc(c.conector_id)}', '${esc(nome.replace(/[\\'"]/g, ''))}')" aria-label="Ajustar ${esc(nome)}">Ajustar</button>` : ''}<button type="button" class="btn ghost mini" data-cliente="${esc(x.client?.id)}" data-nome="${esc(nome)}" onclick="ctaTirarAssistente(this)" aria-label="Revogar ${esc(nome)}">Revogar</button>` }); }),
    '<p class="n-ajuda">Nenhum assistente autorizado.</p>');
}
const CTA_RESUMO = [['nao', 'Desligado'], ['diario', 'Dias úteis, às 8h'], ['semanal', 'Segunda-feira, às 8h']];
function ctaAjustarAssistente(id, nome){
  const c = ctaM.conectores.find(x => x.conector_id === id); if (!c) return;
  const marca = (campo, texto, info) => `<label class="n-marca"><input type="checkbox" id="cta-as-${campo}" ${c[campo] ? 'checked' : ''}> ${texto}${UI.info(info, texto)}</label>`;
  const j = NRO.janela(`<h2>${esc(nome)}</h2><form id="cta-as">
    ${marca('so_leitura', 'Só leitura', 'O assistente consulta o SOMA e não grava nada.')}
    ${marca('avisos', 'Avisos do SOMA', 'As notificações importantes. No ChatGPT, chegam sozinhas quando você pede para acompanhar; nos outros, junto da próxima resposta. Acompanhamento e ocorrências chegam sem o conteúdo.')}
    ${UI.campo({ id:'cta-as-resumo', rotulo:'Resumo', valor:c.resumo, opcoes:CTA_RESUMO, info:'Eventos, prazos e avisos não lidos.' })}
    <div class="n-acoes"><button type="button" class="btn" data-fecha>Cancelar</button><button type="submit" class="btn solid">Salvar</button></div></form>`, { rotulo:`Ajustar ${nome}` });
  j.querySelector('form').onsubmit = async ev => {
    ev.preventDefault();
    const p = { conector_id:id, so_leitura:$('#cta-as-so_leitura').checked, avisos:$('#cta-as-avisos').checked, resumo:$('#cta-as-resumo').value };
    const r = await NRO.ocupado(j.querySelector('.solid'), () => ctaRpc('conector_preferencias_salvar', { p }));
    if (!r.ok) return toast(ctaPorque(r, 'Não foi possível salvar.'), true);
    j.close(); toast('Assistente ajustado.'); if (ctaEl('seguranca')) ctaSeguranca();
  };
}
async function ctaTirarAssistente(bt){
  const { cliente, nome } = bt.dataset;
  if (!await NRO.perguntar({ titulo:`Revogar ${nome}?`, texto:`${nome} deixa de ler e de agir em seu nome.`, botao:'Revogar', perigo:true })) return;
  const { error } = await NRO.ocupado(bt, () => sb.auth.oauth.revokeGrant({ clientId:cliente }).then(x => x || {}, e => ({ error:e })));
  if (error) return toast('Não foi possível revogar. Tente de novo.', true);
  toast(`${nome} revogado.`); if (ctaEl('seguranca')) ctaSeguranca();
}

/* ============================================================
   AVISOS
   A Caixa recebe tudo. Fora dela, cada assunto tem o seu aviso no aparelho
   (na hora) e o seu e-mail (desligado, na hora, resumo do dia ou da
   semana). Sem escolha, vale o padrão: aparelho ligado e resumo semanal.
   Quem guarda é o banco (notificacao_canais); cada mudança salva na hora.
   Convites de evento e pílulas saem sempre por e-mail.
   ============================================================ */
const FREQ_EMAIL = [['nunca', 'Desligado'], ['instantaneo', 'Na hora'], ['diario', 'Resumo do dia'], ['semanal', 'Resumo da semana']];
const CTA_ASSUNTO = { atividades:['atividades', 'Atribuições, comentários e mudanças de etapa'], bugs_melhorias:['conversa', 'Respostas ao seu relato'], documentos:['documento', 'Revisões solicitadas e versões novas'], studio:['studio', 'Publicações que dependem de você'], reporte:['relatorio', 'Relatório da semana'],
  agenda:['agenda', 'Convites, mudanças de horário e lembretes'], pessoal:['pedido', 'Solicitações, acessos e respostas do Pessoal'], treinamentos:['treinamento', 'Atribuições e prazos'], sistema:['sistema', 'Manutenção e novidades do portal'] };
async function ctaAvisos(){
  const el = ctaEl('avisos');
  el.innerHTML = `<div class="cta-col">
    ${UI.secao({ titulo:'Neste aparelho', info:'Os avisos chegam mesmo com o SOMA fechado, e param quando você sai da conta.', corpoHtml:`<div id="pn-push" aria-live="polite">${UI.esqueleto(1)}</div>` })}
    ${UI.secao({ titulo:'Por assunto', info:'O resumo do dia sai às 8h, e o da semana, na segunda-feira às 8h. Convites de evento e pílulas de conhecimento chegam sempre por e-mail, e a Caixa recebe tudo.', acaoHtml:'<span class="n-ajuda" id="cta-salvo" role="status"></span>', corpoHtml:`<div id="pn-canais">${UI.esqueleto(5)}</div>` })}
    ${UI.secao({ titulo:'Teste de e-mail', corpoHtml:`<button type="button" class="btn ghost" id="pn-tbtn" onclick="testarEmail()">Enviar e-mail de teste</button><div id="pn-teste" role="status"></div>` })}</div>`;
  desenharPush();
  const r = await ctaRpc('notificacao_canais_meus'), cx = $('#pn-canais'); if (!cx) return;
  if (!r.ok || !Array.isArray(r.d.categorias)){
    cx.innerHTML = `<p class="n-ajuda">${r.d?.status === 'sem_registro' ? esc(MOTIVO_RPC.sem_registro) : 'Não foi possível carregar as preferências.'}</p>${r.d?.status === 'sem_registro' ? '' : '<div class="n-acoes"><button type="button" class="btn ghost mini" onclick="ctaAvisos()">Tentar de novo</button></div>'}`; return; }
  ctaM.canais = r.d.categorias; ctaDesenharCanais();
}
function ctaDesenharCanais(){
  $('#pn-canais').innerHTML = `<div class="cta-canais"><div class="cta-canal cta-canal-t" aria-hidden="true"><span></span><span>No aparelho</span><span>Por e-mail</span></div>
    ${ctaM.canais.map(c => { const [ic, tx] = CTA_ASSUNTO[c.chave] || ['aviso', '']; return `<div class="cta-canal" data-cat="${esc(c.chave)}">
      <div class="cta-canal-n">${UI.quadro(ic)}<div><b>${esc(c.nome)}</b><small>${esc(tx)}</small></div></div>
      <label class="cta-toque"><span class="cta-rot" aria-hidden="true">No aparelho</span><input type="checkbox" class="n-chave" role="switch" ${c.push ? 'checked' : ''} aria-label="${esc(c.nome)}, no aparelho" onchange="ctaCanal(this, 'push', this.checked)"></label>
      <label class="cta-email"><span class="cta-rot" aria-hidden="true">Por e-mail</span><select aria-label="${esc(c.nome)}, por e-mail" onchange="ctaCanal(this, 'email', this.value)">${FREQ_EMAIL.map(([k, t]) => `<option value="${k}"${k === c.email ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>`; }).join('')}</div>`;
}
/* cada mudança grava a lista inteira, uma de cada vez e na ordem */
let ctaFila = Promise.resolve();
function ctaCanal(el, campo, valor){
  const c = ctaM.canais.find(x => x.chave === el.closest('[data-cat]').dataset.cat), antes = c[campo], diz = t => { const s = $('#cta-salvo'); if (s) s.textContent = t; };
  c[campo] = valor; diz('Salvando');
  ctaFila = ctaFila.then(async () => {
    const r = await ctaRpc('notificacao_canais_salvar', { p:{ canais:ctaM.canais.map(x => ({ categoria:x.chave, push:x.push, email:x.email })) } });
    if (r.ok) return diz('Salvo');
    diz(''); if (c[campo] === valor){ c[campo] = antes; if (el.isConnected) campo === 'push' ? el.checked = antes : el.value = antes; }
    toast(ctaPorque(r, 'A escolha não foi salva.'), true);
  });
}

/* ---------- as notificações neste aparelho ---------- */
async function desenharPush(){
  const el = $('#pn-push'); if (!el) return;
  const st = await estadoPush();
  const [tx, bt] = {
    sem_registro:['Conta sem vínculo com uma ficha.', ''],
    sem_suporte:['Navegador sem suporte a notificações. No computador, use Chrome, Edge, Firefox ou Safari; no celular, o SOMA instalado na tela inicial.', ''],
    ios_instalar:['Instale o <b>SOMA na tela de início</b>: no Safari, toque em Compartilhar e em Adicionar à Tela de Início, e abra pelo ícone novo. <a class="lk" href="tour#celular">Passo a passo</a>', ''],
    bloqueado:['Notificações <b>bloqueadas</b> neste navegador. Libere nas permissões do site, no cadeado ao lado do endereço.', ''],
    inativo:['Notificações desligadas neste aparelho.', '<button type="button" class="btn solid" id="pn-ativar" onclick="ativarPush(this)">Ligar</button>'],
    ativo:[`${UI.estado('aprovado', 'Ligadas neste aparelho')}`, '<button type="button" class="btn ghost" onclick="testarPush(this)">Enviar teste</button><button type="button" class="btn" onclick="desativarPush(this)">Desligar</button>']
  }[st];
  el.innerHTML = `<div class="cta-linha"><p>${tx}</p>${bt ? `<div class="n-acoes">${bt}</div>` : ''}</div><div id="pn-aps"></div>`;
  if (st === 'sem_registro') return;
  const { data } = await sb.rpc('push_meus').then(r => r, () => ({}));
  const meu = aparelhoPush.sub?.endpoint ? aparelhoPush.sub.endpoint.slice(-12) : null, aps = $('#pn-aps');
  const outros = (Array.isArray(data) ? data : []).filter(a => a.endpoint_fim !== meu);
  if (aps && outros.length) aps.innerHTML = `<h3 class="cta-sub">Outros aparelhos</h3>${UI.lista(outros.map(a => UI.item({ iconeHtml:UI.quadro(/iphone|android|ipad/i.test(a.aparelho || '') ? 'celular' : 'computador'), titulo:a.aparelho || 'Aparelho sem nome', detalhe:`Desde ${fmtD(String(a.criado_em).slice(0, 10))}`,
    fimHtml:`<button type="button" class="btn ghost mini" onclick="removerAparelho('${esc(a.id)}')" aria-label="Remover ${esc(a.aparelho || 'aparelho')}">Remover</button>` })))}`;
}
async function ativarPush(bt){
  await NRO.ocupado(bt, async () => { try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted'){ toast('Sem a permissão do navegador, as notificações não chegam.', true); return; }
    const reg = (await registrarSW()) || await navigator.serviceWorker.getRegistration();
    if (!reg) throw new Error('o service worker não registrou');
    await navigator.serviceWorker.ready;
    const chave = await chavePublicaPush();
    if (!chave) throw new Error('o servidor de notificações ainda não tem chave. Aplique a migração 32.0 e publique a função notificar-email');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deb64u(chave) });
    await salvarInscricao(sub);
    aparelhoPush.sub = sub;
    toast('Notificações ligadas neste aparelho.');
  } catch(e){ falha(e, 'Não foi possível ligar'); } });
  desenharPush();
}
async function desativarPush(bt){
  await NRO.ocupado(bt, async () => { try {
    const sub = await inscricaoAtual();
    if (sub){ await sb.rpc('push_cancelar', { p_endpoint: sub.endpoint }).then(x => x, () => {}); await sub.unsubscribe(); }
    aparelhoPush.sub = null;
    toast('Este aparelho deixou de receber as notificações.');
  } catch(e){ falha(e, 'Não foi possível desligar'); } });
  desenharPush();
}
async function removerAparelho(id){
  const { error } = await sb.rpc('push_cancelar', { p_endpoint: null, p_id: id });
  if (error) return toast('Não foi possível remover: ' + error.message, true);
  toast('Aparelho removido.'); desenharPush();
}
const testarPush = bt => NRO.ocupado(bt, async () => { try {
  const { data, error } = await sb.rpc('push_teste');
  if (error) throw error;
  if (data?.status === 'sem_inscricao') return toast('Nenhum aparelho com notificações ligadas.', true);
  if (data?.status !== 'ok') return toast(MOTIVO_RPC[data?.status] || 'Não foi possível testar.', true);
  const { data: r, error: e2 } = await sb.functions.invoke('notificar-email', { body: { origem: 'teste' } });
  if (e2) return toast('Notificação na fila: a função de envio não respondeu.', true);
  /* a passada do agendamento pode ter levado o aviso antes desta */
  let jaFoi = false;
  if (!(r?.push > 0) && r?.status !== 'ocupada' && data.id){
    const { data: n } = await sb.from('notificacoes').select('push_em').eq('id', data.id).maybeSingle();
    jaFoi = !!n?.push_em;
  }
  toast((typeof r?.push === 'number' && r.push > 0) || jaFoi ? 'Notificação enviada.'
    : r?.status === 'ocupada' ? 'Notificação na fila, em envio.'
    : r?.push_detalhe ? 'O serviço de notificação recusou: ' + r.push_detalhe : 'Notificação na fila.');
} catch(e){ falha(e, 'Não foi possível testar'); } });

/* ============================================================
   O TESTE DE ENVIO
   Fecha o ciclo inteiro num clique: cria um aviso para mim, manda
   a função rodar agora e conta o que aconteceu em cada etapa.

   Seis coisas podem falhar: vínculo, endereço, função, segredo, SMTP
   ou caixa de spam. Cada uma tem um recado próprio aqui.
   ============================================================ */
/* Por que não basta olhar a mensagem do erro: o supabase-js devolve
   "Failed to send a request to the Edge Function" tanto para função que
   não existe quanto para função que existe mas não autorizou a origem
   (CORS) — e "Edge Function returned a non-2xx status code" para
   qualquer resposta de erro, escondendo o motivo real.

   Quem sabe a diferença é a RESPOSTA, que vem em error.context. Ler
   dali é o que separa "falta publicar" de "publicada, mas com outro
   problema" — e foi exatamente essa confusão que mandou procurar
   defeito no lugar errado. */
async function motivoDaFuncao(e){
  const ctx  = e?.context;
  const http = typeof ctx?.status === 'number' ? ctx.status : null;

  if (http === 404) return `A função <code>notificar-email</code> não foi
    encontrada. Publique-a conforme o passo 5 do README, com esse nome exato.`;

  /* desde a 32.0 a própria função confere quem chama e diz o motivo no
     corpo (nao_autorizado + detalhe); o 401 do painel só aparece com a
     verificação de JWT ligada e uma sessão que ele não reconhece */
  if (http === 401 || http === 403){
    let corpo = null;
    try { corpo = await ctx.clone().json(); } catch(_) { /* o 401 do painel não é JSON */ }
    return `A função recusou a autenticação (${http}${corpo?.detalhe ? `: <code>${esc(corpo.detalhe)}</code>` : ''}).
      Saia e entre no portal de novo.<br>
      <span class="cta-quebra">Persistindo, republique a função com a versão atual e deixe desligada a verificação
      de JWT (Edge Functions, notificar-email, Details, Enforce JWT verification).</span>`;
  }

  if (http){
    let corpo = null;
    try { corpo = await ctx.clone().json(); } catch(_) { /* nem toda resposta é JSON */ }
    if (corpo?.status) return `A função respondeu <code>${esc(corpo.status)}</code>`
      + (corpo.detalhe ? `: ${esc(corpo.detalhe)}` : '.')
      + `<br><span class="cta-quebra">Veja Edge Functions,
         notificar-email, Logs.</span>`;
    return `A função respondeu com erro ${http}. Veja Edge Functions,
      notificar-email, Logs.`;
  }

  /* sem resposta nenhuma: o pedido não chegou a ser aceito */
  return `O navegador não conseguiu falar com a função. As duas causas são:
    ela não está publicada, <b>ou</b> está publicada numa versão sem a
    liberação de origem (CORS).<br>
    <span class="cta-quebra">Confira em Edge Functions se <code>notificar-email</code>
    aparece como <b>Active</b>. Se aparecer, republique com a versão atual do
    arquivo.</span>`;
}

async function testarEmail(){
  const b = $('#pn-tbtn'), cx = $('#pn-teste');
  const diz = (txt, classe) => { if (cx) cx.innerHTML = UI.nota(classe === 'err' ? 'erro' : classe || 'neutra', txt); };

  b?.setAttribute('aria-busy', 'true');
  try{
    /* 1. o aviso. Aqui já se descobre vínculo e endereço. */
    const { data: t, error: e1 } = await sb.rpc('notificacao_teste');
    if (e1) return diz(`Não foi possível criar o aviso de teste: ${esc(e1.message)}<br>
      <span class="cta-quebra">Se o erro citar função inexistente, falta aplicar a migração
      <code>db/v18_teste_email.sql</code>.</span>`, 'err');
    if (t?.status === 'sem_registro') return diz(MOTIVO_RPC.sem_registro, 'err');
    if (t?.status === 'sem_email')    return diz(
      `Ficha sem e-mail. O Depto. de Pessoal preenche
       <b>E-mail NRO</b> ou <b>E-mail pessoal</b> na sua ficha.`, 'err');
    if (t?.status !== 'ok')           return diz('Não foi possível criar o aviso de teste.', 'err');

    diz(`Enviando para <b>${esc(t.email)}</b>.`);

    /* 2. a função de envio, agora — sem esperar o agendamento. */
    const { data: r, error: e2 } = await sb.functions.invoke('notificar-email', { body: { origem: 'teste' } });
    if (e2) return diz(await motivoDaFuncao(e2), 'err');
    /* outra passada da fila estava rodando e continuou rodando: o aviso
       de teste entra nela ou na próxima, em até um minuto */
    if (r?.status === 'ocupada') return diz(`Teste na fila de envio, que está passando agora.
      Confira a caixa de <b>${esc(t.email)}</b> em um minuto.`);

    /* 3. o que ela respondeu. */
    if (r?.status === 'smtp_nao_configurado') return diz(
      `Função publicada, mas <b>sem servidor de envio</b>.<br>
       ${r.detalhe ? esc(r.detalhe) : 'Faltam os segredos do provedor de e-mail.'}<br>
       <span class="cta-quebra">Defina o segredo conforme o passo 4 do README.</span>`, 'err');
    if (r?.status === 'erro_no_lote') return diz(
      `A função não conseguiu ler a lista no banco. A migração
       <code>db/v16_pessoal.sql</code> foi aplicada?`, 'err');
    if (r?.status !== 'ok') return diz(
      `A função respondeu <code>${esc(r?.status || 'sem status')}</code>.`, 'err');
    /* a passada do agendamento pode ter levado o aviso antes desta, que
       então não encontra nada: o próprio aviso diz se o e-mail já saiu */
    let jaSaiu = false;
    if (!r.enviadas && t.id){
      const { data: n } = await sb.from('notificacoes').select('email_em').eq('id', t.id).maybeSingle();
      jaSaiu = !!n?.email_em;
    }
    if (!r.enviadas && !jaSaiu) return diz(
      `A função rodou mas não enviou nada (${r.falhas || 0} falha(s)).<br>
       ${r.detalhe
         ? `O provedor respondeu: <b>${esc(r.detalhe)}</b>`
         : 'Veja Edge Functions, notificar-email, Logs.'}
       ${r.de ? `<br><span class="cta-quebra">Remetente: <b>${esc(r.de)}</b>. Se todos os envios falham, verifique o remetente.</span>` : ''}`, 'err');

    diz(`<b>Enviado.</b> Destino: <b>${esc(t.email)}</b>.
      Se não chegar em um minuto, verifique a caixa de spam e o endereço.`, 'ok');
  }catch(e){
    diz('Não foi possível testar: ' + esc(e?.message || e), 'err');
  }finally{
    $('#pn-tbtn')?.removeAttribute('aria-busy');
  }
}

/* ============================================================
   APARÊNCIA
   O tema, a mesa e a letra ficam neste aparelho e valem na hora. Ao lado,
   um pedaço de verdade do portal: o que está na Caixa da pessoa.
   ============================================================ */
function ctaAparencia(){
  const r = document.documentElement.dataset, el = ctaEl('aparencia'); if (!el) return;
  el.innerHTML = `<div class="n-objeto cta-ap"><section class="n-superficie">
      ${UI.opcoes({ nome:'cta-tema', rotulo:'Tema', info:'As escolhas desta página valem só neste aparelho.', valor:NRO.temaEscolhido(), aoMudar:'aplicarTema(this.value)', itens:[{ valor:'claro', nome:'Claro' }, { valor:'escuro', nome:'Escuro' }, { valor:'sistema', nome:'Igual ao aparelho' }] })}
      ${UI.opcoes({ nome:'cta-base', rotulo:'Cor do fundo no tema claro', valor:r.base || 'pia', aoMudar:'NRO.base(this.value)', itens:[{ valor:'pia', nome:'Fria', detalhe:'Cinza esverdeado' }, { valor:'medula', nome:'Quente', detalhe:'Tom de papel' }] })}
      ${UI.opcoes({ nome:'cta-texto', rotulo:'Fonte do texto', valor:r.texto || 'instrument', aoMudar:'NRO.texto(this.value)', itens:[{ valor:'instrument', nome:'Instrument Sans', detalhe:'Padrão' }, { valor:'archivo', nome:'Archivo leve', detalhe:'A mesma dos títulos' }] })}
      <div class="cta-anim">${UI.opcoes({ nome:'cta-anim', rotulo:'Animações', info:'Com a opção de reduzir movimento ligada no aparelho, tudo já fica parado.', valor:NRO.pinturas?.movimento === false ? 'nao' : 'sim', aoMudar:"NRO.pinturas.movimento = this.value === 'sim'", itens:[{ valor:'sim', nome:'Ligadas' }, { valor:'nao', nome:'Desligadas' }] })}</div></section>
    <aside class="cta-amostra" aria-label="Prévia">
      <section class="n-superficie"><div class="n-sup-topo"><h2>Para decidir${state.contagens?.decidir ? ` <span class="q">${state.contagens.decidir}</span>` : ''}</h2></div>${UI.lista(ctaAmostra())}</section>
      <section class="n-superficie"><h2 class="cta-am-t">Texto corrido</h2><p>A NeuroDynamics pesquisa interfaces entre o corpo e a máquina. O SOMA reúne as atividades, as solicitações e os documentos da equipe.</p>
        <div class="n-acoes"><span class="btn solid" aria-hidden="true">Botão principal</span><span class="btn ghost" aria-hidden="true">Outro botão</span></div></section></aside></div>`;
}
function ctaAmostra(){
  const l = (state.caixa || []).filter(caixaDecide).slice(0, 3);
  if (l.length) return l.map(i => UI.item({ iconeHtml:i.de ? UI.retrato(i.de) : UI.quadro(CAIXA_ICONE[i.tipo] || 'caixa'), titulo:i.titulo, detalhe:i.detalhe, fimHtml:i.vence_em ? `<span class="${i.atrasado ? 'cx-atraso' : ''}">${esc(UI.prazo(i.vence_em))}</span>` : '' }));
  return [UI.item({ iconeHtml:UI.quadro('documento'), titulo:'Documento para revisar', detalhe:'Revisão 3', fimHtml:UI.estado('espera', 'Com você') }), UI.item({ iconeHtml:UI.quadro('agenda'), titulo:'Reunião geral', detalhe:'Domingo, às 14h', fimHtml:UI.estado('aprovado', 'Confirmada') })];
}
/* o botão de tema do alto também muda a escolha daqui */
document.addEventListener('nro:tema', () => { const r = document.querySelector(`#cta [name="cta-tema"][value="${NRO.temaEscolhido()}"]`); if (r) r.checked = true; });
document.addEventListener('caixa', () => { const l = document.querySelector('.cta-amostra .n-lista'); if (l) l.outerHTML = UI.lista(ctaAmostra()); });
