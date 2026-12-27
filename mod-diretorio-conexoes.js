/* ============================================================
   DIRETÓRIO ATIVO: AS CONEXÕES · #/diretorio/conexoes[/<id>]
   Um grupo do SOMA ligado a um Grupo do Google ou a um time do GitHub.
   Toda conexão começa em Conferir, que só relata diferenças. Em Aplicar,
   inclui quem falta e retira quem o próprio SOMA incluiu; conta de fora só
   sai por decisão de uma pessoa, e retirada em massa espera confirmação.
   Quem fala com os provedores é a função provisionar, de tempos em tempos:
   a tela pede a vez e mostra o que ela viu. Só quem cuida do diretório.
   ============================================================ */
const DIR_MODO = { conferir:['Conferir', 'Só relata as diferenças.'], aplicar:['Aplicar', 'Inclui quem falta e retira quem o SOMA incluiu.'] };
const DIR_CONTA = { dentro:['aprovado', 'Incluída'], convite:['andamento2', 'Convite enviado'], falta:['espera', 'A incluir'], sobra:['espera', 'A retirar'], estranha:['andamento1', 'Fora do SOMA'], alta:['andamento1', 'Administra no provedor'], erro:['vencido', 'Com erro'] };
const DIR_CODIGO = { nao_encontrado:'Não encontrado no provedor. Confira o endereço.', sem_permissao:'O SOMA não tem permissão neste grupo.', sem_credencial:'Credencial ausente. Fale com a administração.', limite:'Limite do provedor. Nova tentativa automática.', indisponivel:'Provedor fora do ar. Nova tentativa automática.' };

async function pageDirConexoes(id){
  const vez = diret.vez, cab = (r, x = {}) => UI.cab({ titulo:'Conexões', info:'Cada conexão leva a lista de um grupo para o Google ou o GitHub. A conferência completa acontece a cada seis horas.', acoes:[r?.ok && `<button type="button" class="btn solid" onclick="dirConexaoForma()">${UI.ic('mais')}Nova conexão</button>`].filter(Boolean), ...x });
  if (!can()){ $('#main').innerHTML = cab() + dirSemLeitura({ status:'sem_permissao' }); return; }
  dirEspera(cab() + UI.esqueleto(5));
  const r = await pesRpc('diretorio_conexoes'); if (!dirAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = cab() + dirSemLeitura(r, 'as conexões'); return; }
  diret.conexoes = r;
  if (id){ const l = r.ligacoes.find(x => x.id === id); if (l) return dirConexao(l); }
  $('#main').innerHTML = cab(r)
    + UI.secao({ id:'dir-ligs', titulo:'Grupos conectados', corpoHtml:r.ligacoes.length ? UI.lista(r.ligacoes.map(dirConexaoLinha)) : UI.vazio({ titulo:'Nenhuma conexão.', acaoHtml:'<button type="button" class="btn solid" onclick="dirConexaoForma()">Conectar um grupo</button>' }) })
    + (r.sem_conta.length ? UI.secao({ id:'dir-semconta', titulo:'Contas a informar', info:'Sem a conta na ficha, a pessoa não recebe a pasta nem o repositório do grupo. Cada um informa a sua em Conta.', corpoHtml:UI.lista(r.sem_conta.map(x => UI.item({ href:pesHref(x.pessoa), iconeHtml:pesRetrato(pesMembro(x.pessoa.registro) || x.pessoa), titulo:x.pessoa.nome, detalhe:x.provedores.map(p => (DIR_PROVEDOR[p] || [p])[0]).join(' e ') }))) }) : '');
}
const dirDiferencas = c => (c.falta || 0) + (c.sobra || 0) + (c.erro || 0);
function dirConexaoLinha(l){
  const [nome, ic] = DIR_PROVEDOR[l.provedor], c = l.contagem, dif = dirDiferencas(c), dentro = c.dentro + c.convite;
  return UI.item({ href:'#/diretorio/conexoes/' + l.id, iconeHtml:UI.quadro(ic, { tom:'iris' }), titulo:l.grupo.nome, detalhe:[`${nome}, ${l.alvo}`, l.sincronizada_em && `${dentro} de ${dentro + c.falta + c.erro}`].filter(Boolean).join(', '), quebra:true,
    fimHtml:`${dif && l.estado !== 'travada' ? `<span>${dirPlural(dif, 'diferença', 'diferenças')}</span>` : ''}${dirLigEstado(l)}` });
}

function dirConexao(l){
  const [nome, , tipo] = DIR_PROVEDOR[l.provedor], c = l.contagem, aplica = l.modo === 'aplicar', erro = l.estado === 'erro' ? DIR_CODIGO[l.codigo] || l.detalhe || 'Falha na última sincronização.' : '', saem = l.pessoas.filter(p => p.situacao === 'sobra' || p.remover).length;
  $('#main').innerHTML = UI.cab({ voltar:['Conexões', '#/diretorio/conexoes'], titulo:`${l.grupo.nome} no ${nome}`, meta:[dirLigEstado(l), `<span>${l.sincronizada_em ? `Última conferência ${esc(UI.quando(l.sincronizada_em))}` : 'Primeira conferência pendente'}</span>`],
      acoes:[`<button type="button" class="btn ghost" id="dc-sinc" onclick="dirSincronizar('${esc(l.id)}', this)">${UI.ic('atualizar')}Sincronizar</button>`, !aplica && l.sincronizada_em && `<button type="button" class="btn confirma" onclick="dirAplicar('${esc(l.id)}')">Aplicar</button>`, `<button type="button" class="n-bic" aria-haspopup="menu" aria-label="Ações da conexão" onclick="dirConexaoMais(this, '${esc(l.id)}')">${UI.ic('opcoes')}</button>`].filter(Boolean) })
    + (erro ? UI.nota('erro', `<b>${esc(erro)}</b>`) : '')
    + (l.estado === 'travada' ? UI.nota('atencao', `<b>${dirPlural(saem, 'conta espera', 'contas esperam')} confirmação para sair.</b><p>Retiradas de mais de três contas e de mais de 20% do grupo ficam bloqueadas.</p><div class="n-acoes"><button type="button" class="btn solid" onclick="dirLiberar('${esc(l.id)}', ${saem}, this)">Confirmar retirada</button></div>`) : '')
    + UI.metricas([[c.dentro + c.convite, 'Incluídas', { sub:c.convite ? dirPlural(c.convite, 'convite enviado', 'convites enviados') : '' }], [c.falta + c.erro, 'A incluir'], [c.sobra, 'A retirar'], [c.estranha, 'Fora do SOMA'], [c.sem_conta, 'Sem conta informada']])
    + `<div class="n-objeto"><div class="dec-col">${l.pessoas.length ? UI.tabela({ id:'dir-contas', rotulo:`Contas de ${l.alvo}`, linhas:l.pessoas, chave:p => p.conta, nomeDe:p => p.pessoa?.nome || p.conta, conta:['conta', 'contas'],
          colunas:[{ chave:'conta', nome:'Conta', valor:p => p.pessoa?.nome || p.conta, html:p => p.pessoa ? pesPessoa(pesMembro(p.pessoa.registro) || p.pessoa, p.conta) : `<span class="n-pessoa">${UI.quadro('pessoa')}<span><b>${esc(p.conta)}</b></span></span>` },
            { chave:'situacao', nome:'Situação', valor:p => (DIR_CONTA[p.situacao] || [0, p.situacao])[1], html:p => { const [k, t] = DIR_CONTA[p.situacao] || ['aberto', p.situacao]; return UI.estado(p.remover ? 'espera' : k, p.remover ? 'A retirar' : t); }, cel:'fim' },
            { chave:'papel', nome:`Papel no ${nome}`, valor:p => DIR_PAPEL[p.papel] || p.papel || '', cel:'nao' }],
          filtros:[{ chave:'situacao', nome:'Situação', opcoes:Object.entries(DIR_CONTA).filter(([k]) => l.pessoas.some(p => p.situacao === k)).map(([k, v]) => [k, v[1]]), valor:p => p.situacao }],
          acoes:p => p.situacao === 'estranha' && !p.remover && aplica ? [{ texto:`Retirar do ${nome}`, icone:'sair', perigo:true, fazer:() => dirContaRetirar(l, p) }] : [], busca:{ exemplo:'Pessoa ou conta', texto:p => `${p.pessoa?.nome || ''} ${p.conta}` } }) : UI.secao({ titulo:'Contas', corpoHtml:UI.vazio({ titulo:'Primeira conferência pendente.' }) })}</div>
      <aside class="n-lateral" aria-label="Dados da conexão">${UI.secao({ titulo:'Conexão', corpoHtml:UI.pares([['Grupo', `<a class="pes-ln" href="${dirHref(l.grupo, 'conexoes')}">${esc(l.grupo.nome)}</a>`], [tipo, esc(l.alvo)], ['Modo', `${esc(DIR_MODO[l.modo][0])}${UI.info(DIR_MODO[l.modo][1], 'Sobre o modo')}`]]) })}
        ${UI.secao({ titulo:'Recursos', info:'Concedidos uma vez, ao grupo.', acaoHtml:`<a class="pes-ln" href="${dirHref(l.grupo, 'recursos')}">Editar</a>`, corpoHtml:UI.lista(l.recursos.map(x => UI.item({ iconeHtml:pesQuadro(x.item), titulo:x.item.nome, detalhe:x.nivel_nome || '', fimHtml:dirNoProvedor(x.situacao, x.codigo), quebra:true })), '<p class="pes-nada">Nenhum recurso.</p>') })}</aside></div>`;
}
const dirLig = id => diret.conexoes?.ligacoes.find(l => l.id === id);
function dirConexaoMais(bt, id){
  const l = dirLig(id);
  NRO.menu(bt, [{ texto:'Editar endereço', icone:'editar', fazer:() => dirConexaoForma({ id }) }, l.modo === 'aplicar' && { texto:'Voltar a só conferir', icone:'pausar', fazer:() => dirModo(id, 'conferir') }, { texto:'Excluir conexão', icone:'excluir', perigo:true, fazer:() => dirConexaoExcluir(l) }].filter(Boolean), { rotulo:'Ações da conexão' });
}
async function dirSincronizar(id, bt){ const r = await pesFazer(bt, 'ligacao_sincronizar', { p_id:id }, { certo:'Sincronização solicitada. O resultado chega em alguns minutos.' }); if (r.ok) dirDeNovo(); }
async function dirModo(id, modo, certo){ const r = await pesFazer(null, 'ligacao_salvar', { p:{ id, modo } }, { certo }); if (r.ok) dirDeNovo(); }
async function dirAplicar(id){
  const l = dirLig(id), c = l.contagem, partes = [c.falta && dirPlural(c.falta, 'conta será incluída', 'contas serão incluídas'), c.sobra && dirPlural(c.sobra, 'conta será retirada', 'contas serão retiradas')].filter(Boolean);
  if (await NRO.perguntar({ titulo:`Aplicar em ${l.alvo}?`, texto:`${partes.length ? partes.join(' e ') + '. ' : ''}Contas fora do SOMA e administradores continuam.`, botao:'Aplicar', confirma:true })) dirModo(id, 'aplicar', 'Conexão em Aplicar.');
}
async function dirLiberar(id, n, bt){
  if (!await NRO.perguntar({ titulo:`Retirar ${dirPlural(n, 'conta', 'contas')}?`, texto:'A confirmação vale por uma hora.', botao:'Confirmar retirada', perigo:true })) return;
  const r = await pesFazer(bt, 'ligacao_liberar', { p_id:id }, { certo:'Retirada confirmada.' }); if (r.ok) dirDeNovo();
}
async function dirContaRetirar(l, p){
  if (!await NRO.perguntar({ titulo:`Retirar ${p.pessoa?.nome || p.conta}?`, texto:`A conta sai de ${l.alvo} na próxima sincronização.`, botao:'Retirar', perigo:true })) return;
  const r = await pesFazer(null, 'ligacao_retirar', { p:{ ligacao_id:l.id, conta:p.conta } }, { certo:'Retirada agendada.' }); if (r.ok) dirDeNovo();
}
async function dirConexaoExcluir(l){
  if (!await NRO.perguntar({ titulo:'Excluir a conexão?', texto:`As pessoas continuam em ${l.alvo}. O SOMA deixa de incluir e de retirar.`, botao:'Excluir conexão', perigo:true })) return;
  const r = await pesFazer(null, 'ligacao_excluir', { p_id:l.id }, { certo:'Conexão excluída.' }); if (r.ok){ location.hash = '#/diretorio/conexoes'; }
}
/* nova conexão, ou o endereço de uma que existe. Sempre começa em Conferir */
async function dirConexaoForma({ id, grupo, depois } = {}){
  const l = id && dirLig(id), gs = l ? [] : await dirLerGrupos(), prov = l?.provedor || 'google';
  const alvo = p => p === 'github' ? { rotulo:'Time no GitHub', exemplo:'nome-do-time', info:'O nome que aparece no endereço do time na organização.' } : { rotulo:'E-mail do Grupo do Google', exemplo:'grupo@neurodynamics.dev', info:'Só vale grupo do domínio da equipe.' };
  const campo = p => UI.campo({ id:'dc-alvo', valor:l?.alvo || '', extra:{ autocomplete:'off', autocapitalize:'off', spellcheck:'false' }, ...alvo(p) });
  const d = pesForma({ titulo:l ? `Editar a conexão de ${l.grupo.nome}` : 'Nova conexão', botao:l ? 'Salvar' : 'Conectar', classe:'confirma', info:l ? '' : 'A conexão começa em Conferir: nada muda no provedor até alguém passar para Aplicar.',
    corpoHtml:`${l || grupo ? '' : UI.campo({ id:'dc-grupo', rotulo:'Grupo', opcoes:[['', 'Escolha'], ...gs.map(g => [g.id, g.nome])] })}${l ? '' : `<fieldset class="fld ped-prazo"><legend class="n-rot">Provedor</legend>${UI.escolhas({ nome:'dc-prov', itens:[['google', 'Google'], ['github', 'GitHub']], valor:prov })}</fieldset>`}<div id="dc-campo">${campo(prov)}</div>`,
    enviar:async (f, bt) => {
      const g = grupo || +f.querySelector('#dc-grupo')?.value, p = l?.provedor || f.querySelector('[name="dc-prov"]:checked')?.value, a = f.querySelector('#dc-alvo').value.trim();
      if (!l && !g){ UI.erroNoCampo('dc-grupo', 'Escolha o grupo.'); return false; } if (!a){ UI.erroNoCampo('dc-alvo', 'Informe o endereço.'); return false; }
      const r = await pesFazer(bt, 'ligacao_salvar', { p:l ? { id:l.id, alvo:a } : { grupo_id:g, provedor:p, alvo:a, modo:'conferir' } }, { certo:l ? 'Conexão salva.' : 'Grupo conectado. A primeira conferência chega em alguns minutos.', campos:{ alvo:'dc-alvo', grupo_id:'dc-grupo', provedor:'dc-alvo' } }); if (!r.ok) return false;
      if (depois) return void depois(); if (l) return void dirDeNovo(); location.hash = '#/diretorio/conexoes/' + r.id;
    } });
  d.addEventListener('change', ev => { if (ev.target.name === 'dc-prov') d.querySelector('#dc-campo').innerHTML = campo(ev.target.value); });
}
