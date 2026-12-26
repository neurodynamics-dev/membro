/* ============================================================
   ENTRADAS E SAÍDAS · #/pessoas/entrada[/<id>|/trilha|/nova]
   Chegar, mudar de grupo e sair viram uma jornada: passos com dono e
   prazo. O banco monta os passos, marca sozinho o que ele mesmo faz
   (retirar os acessos, encerrar as sessões) e não deixa a saída terminar
   com sistema, equipe ou acesso ainda no nome da pessoa.

     /entrada                as que estão andando e as que já terminaram
     /entrada/<id>           uma jornada, fase por fase
     /entrada/nova?tipo=&para=   abre o formulário já preenchido
     /entrada/trilha         a trilha de início dos últimos 90 dias

   Quem cuida vê todas. O gestor, quem tem um passo e a própria pessoa
   (menos na saída) veem a que lhes toca.
   ============================================================ */
const jor = { j:null, soTrainees:false, trilha:null };
const JOR_TEXTO = { entrada:'Conta, termo, acessos do grupo, treinamentos e a primeira conversa.', mudanca:'O que sai com o grupo antigo, o que entra com o novo e a conversa com o gestor.', saida:'Quem assume o que é da pessoa, os acessos, os bens e o encerramento da conta.' };
const JOR_ESTADO = { marcada:['espera', 'Marcada'], aberta:['andamento', 'Andando'], concluida:['aprovado', 'Concluída'], cancelada:['cancelado', 'Cancelada'] };
const jorEstado = j => { const [k, t] = JOR_ESTADO[j.estado] || ['rascunho', j.estado]; return UI.estado(k, t, { fraco:j.estado !== 'marcada' }); };
const jorAnda = j => ['aberta', 'marcada'].includes(j.estado);
/* onde cada passo se resolve, quando o banco não mandou o endereço */
const JOR_ONDE = { sistemas:['#/acessos/sistemas', 'Ver os sistemas'], cofre:['#/acessos/cofre', 'Abrir o cofre'], patrimonio:['#/recursos/patrimonio', 'Ver os bens'], treinamentos:['#/treinamentos', 'Abrir'], google:['', ''] };

async function pagePesEntrada(id){
  if (id === 'trilha') return jorTrilha();
  if (id && id !== 'nova') return jorVer(id);
  const vez = pes.vez, topo = UI.cab({ titulo:'Entradas e saídas', guia:'Quem chega, quem muda de grupo e quem sai, passo a passo.', acoes:can() ? [`<button type="button" class="btn solid" aria-haspopup="menu" onclick="jorMenu(this)">${UI.ic('mais')}Abrir</button>`] : [] }) + jorSecoes('');
  $('#main').innerHTML = topo + UI.esqueleto(4);
  const r = await pesRpc('jornadas_lista'); if (!pesAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = topo + pesSemLeitura(r, 'as entradas e saídas'); return; }
  const l = r.jornadas || [], q = new URLSearchParams(location.hash.split('?')[1] || '');
  $('#main').innerHTML = topo + UI.tabela({ id:'jornadas', rotulo:'Entradas e saídas', linhas:l, chave:j => j.id, conta:['jornada', 'jornadas'], ordem:['data', -1], href:j => '#/pessoas/entrada/' + j.id, apagada:j => !jorAnda(j),
    inicial:{ busca:'', filtros:l.some(jorAnda) ? { estado:'anda' } : {} },
    colunas:[{ chave:'nome', nome:'Pessoa', valor:j => j.pessoa.nome, html:j => pesPessoa({ ...pesMembro(j.pessoa.registro), ...j.pessoa }), cel:'nome' },
      { chave:'tipo', nome:'O que é', valor:j => PES_JORNADA[j.tipo][0], cel:'sub' },
      { chave:'proximo', nome:'Agora', valor:j => j.proximo?.vence_em || '9', html:j => j.proximo && jorAnda(j) ? `<span class="jor-prox"><span>${esc(j.proximo.nome)}</span><small class="pes-sub">${j.proximo.pessoas?.length ? esc(jorNomes(j.proximo.pessoas)) : '<span class="pes-logo">sem dono</span>'}${j.proximo.vence_em ? `, ${esc(UI.prazo(j.proximo.vence_em))}` : ''}</small></span>` : '', cel:'nao' },
      { chave:'feitos', nome:'Passos', valor:j => j.total ? j.feitos / j.total : 0, html:j => `${j.feitos} de ${j.total}${j.atrasados && jorAnda(j) ? `<small class="pes-sub"><span class="pes-logo">${j.atrasados === 1 ? 'um atrasado' : `${j.atrasados} atrasados`}</span></small>` : ''}`, cel:'nao' },
      { chave:'data', nome:'Data', valor:j => j.data, html:j => `${esc(UI.dataCurta(j.data))}${j.estado === 'marcada' && j.quando === 'fim_do_dia' ? '<small class="pes-sub">no fim do dia</small>' : ''}`, cel:'nao' },
      { chave:'estado', nome:'Situação', valor:j => JOR_ESTADO[j.estado]?.[1] || '', html:jorEstado, cel:'fim' }],
    busca:{ exemplo:'Nome da pessoa', texto:j => `${j.pessoa.nome} ${PES_JORNADA[j.tipo][0]}` },
    filtros:[{ chave:'estado', nome:'Situação', opcoes:[['anda', 'Em andamento'], ['meus', 'Com passo meu'], ['concluida', 'Concluídas'], ['cancelada', 'Canceladas']], valor:j => [jorAnda(j) && 'anda', j.meus && jorAnda(j) && 'meus', j.estado].filter(Boolean) },
      { chave:'tipo', nome:'O que é', opcoes:Object.entries(PES_JORNADA).map(([k, v]) => [k, v[0]]), valor:j => j.tipo }],
    vazio:{ titulo:'Ninguém chegando nem saindo', texto:can() ? 'Abra uma chegada quando alguém for entrar: os passos já vêm com dono e prazo.' : 'Quando houver um passo com você, ele aparece aqui e na sua caixa.', acaoHtml:can() ? '<button type="button" class="btn solid" onclick="jorAbrir(\'entrada\')">Abrir uma chegada</button>' : '' } });
  if (id === 'nova'){ history.replaceState(null, '', location.pathname + location.search + '#/pessoas/entrada'); if (can()) jorAbrir(PES_JORNADA[q.get('tipo')] ? q.get('tipo') : 'entrada', +q.get('para') || null); }
}
const jorSecoes = atual => can() ? UI.secoes([['', 'Jornadas', '#/pessoas/entrada'], ['trilha', 'Trilha de início', '#/pessoas/entrada/trilha']], atual, 'Entradas e saídas') : '';
const jorNomes = l => l.length > 2 ? `${primeiroNome(l[0].nome)} e mais ${l.length - 1}` : l.map(p => p.registro === pesEu() ? 'você' : primeiroNome(p.nome)).join(' ou ');
function jorMenu(bt){ NRO.menu(bt, Object.entries(PES_JORNADA).map(([k, [nome, icone]]) => ({ texto:nome, icone, perigo:k === 'saida', fazer:() => jorAbrir(k) })), { rotulo:'O que abrir' }); }

/* ---------- abrir ---------- */
function jorAbrir(tipo, para){
  const sai = tipo === 'saida', [nome] = PES_JORNADA[tipo];
  const d = pesForma({ titulo:{ entrada:'Abrir uma chegada', mudanca:'Abrir uma mudança de grupo', saida:'Abrir uma saída' }[tipo], guia:JOR_TEXTO[tipo], botao:sai ? 'Abrir a saída' : `Abrir a ${nome.toLowerCase()}`, classe:sai ? 'perigo' : 'confirma',
    corpoHtml:`${UI.campo({ id:'jo-p', rotulo:'Pessoa', valor:para || '', opcoes:pesOpcoes('Escolha', m => !sai || m.registro !== pesEu()) })}<div class="pes-campos"><div>${UI.campo({ id:'jo-d', rotulo:sai ? 'Último dia' : 'Primeiro dia', tipo:'date', valor:hojeISO() })}</div>${sai ? `<div>${UI.campo({ id:'jo-f', rotulo:'Como fica', valor:'Desligado', opcoes:[['Desligado', 'Desligado'], ['Egresso', 'Egresso: concluiu e saiu bem'], ['Sob demanda', 'Sob demanda: ajuda às vezes']] })}</div>` : ''}</div>
      ${sai ? UI.opcoes({ nome:'jo-q', rotulo:'Quando os acessos saem', valor:'fim_do_dia', itens:[{ valor:'fim_do_dia', titulo:'No fim do último dia', texto:'Até lá a pessoa entra normalmente e dá tempo de passar tudo adiante.', nome:'No fim do último dia', detalhe:'Até lá a pessoa entra normalmente e dá tempo de passar tudo adiante.' }, { valor:'agora', titulo:'Agora', texto:'Sai dos grupos, perde os acessos e a conta fecha assim que você confirmar.', nome:'Agora', detalhe:'Sai dos grupos, perde os acessos e a conta fecha assim que você confirmar.' }] }) : ''}<div id="jo-antes" aria-live="polite"></div>`,
    enviar:async (f, bt) => {
      const registro = +f.querySelector('#jo-p').value; if (!registro){ UI.erroNoCampo('jo-p', 'Escolha a pessoa.'); return false; }
      const quando = f.querySelector('[name="jo-q"]:checked')?.value, m = pesMembro(registro);
      if (quando === 'agora' && !await NRO.perguntar({ titulo:`Encerrar os acessos de ${primeiroNome(m.nome)} agora?`, texto:'A pessoa sai de todos os grupos e a conta fecha neste minuto. Isto não se desfaz.', botao:'Encerrar agora', perigo:true })) return false;
      const r = await pesFazer(bt, 'jornada_abrir', { p:{ tipo, registro, data:f.querySelector('#jo-d').value || hojeISO(), ...(sai ? { quando, status_final:f.querySelector('#jo-f').value } : {}) } }, { campos:{ registro:'jo-p', data:'jo-d', quando:'jo-p', status_final:'jo-f' }, calado:true });
      if (r.status === 'ja_pedido' && r.id){ toast('Já existe uma aberta para esta pessoa.'); location.hash = '#/pessoas/entrada/' + r.id; return; }
      if (!r.ok){ if (r.status !== 'invalido') toast(pesMotivo(r), true); return false; }
      toast({ entrada:'Chegada aberta. Cada dono já foi avisado.', mudanca:'Mudança aberta.', saida:r.estado === 'marcada' ? 'Saída marcada para o fim do dia.' : 'Saída aberta. Os acessos já estão saindo.' }[tipo]);
      if (r.estado !== 'marcada' && sai) await Promise.all([pesReler(), jorReler(registro)]);
      location.hash = '#/pessoas/entrada/' + r.id;
    } });
  /* antes de confirmar uma saída: o que está no nome da pessoa */
  const antes = async () => { const reg = +d.querySelector('#jo-p').value, el = d.querySelector('#jo-antes'); if (!sai || !reg){ el.innerHTML = ''; return; }
    const lid = pesLidera(reg), [a, b] = await Promise.all([pesRpc('acessos_da_pessoa', { p_registro:reg }), pesRpc('patrimonio_responsaveis_membro', { p_registro:reg })]); if (+d.querySelector('#jo-p').value !== reg) return;
    const l = [lid.length && `lidera ${lid.length === 1 ? 'uma pessoa' : `${lid.length} pessoas`}`, a.ok && a.acessos.length && `tem ${a.acessos.length === 1 ? 'um acesso' : `${a.acessos.length} acessos`}`, b.ok && b.itens?.length && `guarda ${b.itens.length === 1 ? 'um bem' : `${b.itens.length} bens`} da equipe`].filter(Boolean);
    el.innerHTML = l.length ? UI.nota('neutra', `<p>${esc(primeiroNome(pesMembro(reg).nome))} ${esc(l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0])}. A saída só termina quando tudo tiver outro dono.</p>`) : ''; };
  d.querySelector('#jo-p').onchange = antes; antes();
}
async function jorReler(reg){ const r = await sb.from('membros').select('registro,status,gestor_registro').eq('registro', reg).maybeSingle(), m = pesMembro(reg); if (r.data && m) Object.assign(m, r.data); }

/* ---------- uma jornada ---------- */
async function jorVer(id, mudo){
  const vez = pes.vez, topo = t => UI.cab({ voltar:['Entradas e saídas', '#/pessoas/entrada'], titulo:t });
  if (!mudo) $('#main').innerHTML = topo('') + UI.esqueleto(6);
  const r = await pesRpc('jornada_ver', { p_id:id }); if (!pesAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = topo('Entrada ou saída') + (r.status === 'nao_encontrado' ? UI.vazio({ titulo:'Esta jornada não está com você', texto:'Ela pode ter sido cancelada, ou é de outra pessoa.', acaoHtml:'<a class="btn solid" href="#/pessoas/entrada">Ver as suas</a>' }) : pesSemLeitura(r, 'esta jornada')); return; }
  const j = jor.j = r.jornada, m = { ...pesMembro(j.pessoa.registro), ...j.pessoa }, [nome, , tom] = PES_JORNADA[j.tipo], anda = jorAnda(j), falta = j.total - j.feitos;
  const fases = [...new Set(j.passos.map(p => p.fase))], agora = anda ? j.passos.find(p => !p.feito) : null;
  const daFase = f => j.passos.filter(p => p.fase === f), sitFase = f => { const l = daFase(f); return l.every(p => p.feito) ? 'feito' : !anda ? 'parou' : l.some(p => p.feito) || l.includes(agora) ? 'agora' : 'falta'; };
  const y = window.scrollY;
  $('#main').innerHTML = UI.cab({ voltar:['Entradas e saídas', '#/pessoas/entrada'], titulo:`${nome} de ${pesCurto(m)}`, acoes:[`<a class="btn ghost" href="${pesHref(m)}">Abrir a ficha</a>`,
      can() && anda && `<button type="button" class="n-bic" aria-label="Mais ações" aria-haspopup="menu" onclick="jorMais(this)">${UI.ic('opcoes')}</button>`].filter(Boolean) })
    + `<section class="n-superficie jor-topo" aria-label="Quanto falta"><div><a class="pes-liga" href="${pesHref(m)}">${pesPessoa(m, [m.cargo, m.departamento].filter(Boolean).join(', '), 'g')}</a>
        <p class="jor-conta"><b>${j.feitos}</b><span>de ${j.total} passos</span></p>
        <p>${esc(jorDiz(j, falta))}</p></div><div class="jor-luz noite tom-${tom}" aria-hidden="true">${UI.pintura('veu', { v:j.total ? j.feitos / j.total : 0, noite:true })}</div></section>
      ${UI.secao({ corpoHtml:UI.caminho(fases.map(f => { const l = daFase(f), n = l.filter(p => p.feito).length; return { nome:f, situacao:sitFase(f), texto:`${n} de ${l.length}` }; }), `Fases da ${nome.toLowerCase()}`) })}
      <div class="jor-fases">${fases.map(f => UI.secao({ titulo:f, corpoHtml:`<ol class="jor-passos">${daFase(f).map(p => jorPasso(p, p === agora, anda, j)).join('')}</ol>` })).join('')}</div>`;
  if (mudo) window.scrollTo({ top:y, behavior:'instant' });
}
function jorDiz(j, falta){
  if (j.estado === 'concluida') return 'Tudo feito.';
  if (j.estado === 'cancelada') return 'Cancelada antes de terminar.';
  if (j.estado === 'marcada') return `Marcada para ${j.quando === 'fim_do_dia' ? 'o fim do dia ' : ''}${UI.dataCurta(j.data)}. Até lá os acessos continuam valendo.`;
  return `${j.tipo === 'saida' ? 'Último dia' : 'Primeiro dia'} em ${UI.dataCurta(j.data)}. ${falta === 1 ? 'Falta um passo' : `Faltam ${falta} passos`}${j.atrasados ? `, ${j.atrasados === 1 ? 'um atrasado' : `${j.atrasados} atrasados`}` : ''}.`;
}
function jorPasso(p, agora, anda, j){
  const onde = p.href ? [p.href, JOR_ONDE[p.chave]?.[1] || 'Abrir'] : JOR_ONDE[p.chave], donos = p.pessoas || [], lid = p.chave === 'liderados' && can() && !p.feito ? pesLidera(j.pessoa.registro) : [];
  return `<li class="jor-passo${p.feito ? ' feito' : ''}${agora ? ' agora' : ''}"${agora ? ' aria-current="step"' : ''}><span class="jor-marca" aria-hidden="true">${UI.ic('visto', 'p')}</span>
    <div><b>${esc(p.nome)}</b><span class="sr">${p.feito ? ', feito' : ', por fazer'}</span>${p.detalhe ? `<p>${esc(p.detalhe)}</p>` : ''}${p.nota ? `<p>${esc(p.nota)}</p>` : ''}
      <div class="jor-dono">${p.feito ? `<span>${p.feito_por ? `Por ${esc(p.feito_por.registro === pesEu() ? 'você' : p.feito_por.nome)}` : 'Feito pelo portal'}${p.feito_em ? `, ${esc(UI.quando(p.feito_em))}` : ''}</span>`
        : `${donos.length ? donos.slice(0, 3).map(d => pesPessoa(d, false, 'p')).join('') : p.automatico ? '<span>O portal faz sozinho</span>' : '<span class="sem">Sem dono</span>'}${p.vence_em && anda ? `<span class="${p.atrasado ? 'erro' : ''}">${esc(maiuscula(UI.prazo(p.vence_em)))}</span>` : ''}`}</div></div>
    <div class="jor-fim">${!anda ? '' : p.feito ? p.posso && !p.automatico ? `<button type="button" class="btn ghost mini" onclick="jorMarcar('${esc(p.chave)}', false, this)">Reabrir</button>` : ''
      : `${lid.length ? '<button type="button" class="btn ghost mini" onclick="jorPassarEquipe()">Escolher quem lidera</button>' : onde?.[0] ? `<a class="btn ghost mini" href="${esc(onde[0])}">${esc(onde[1])}</a>` : ''}${p.posso ? `<button type="button" class="btn ${agora ? 'solid' : 'ghost'} mini" onclick="jorMarcar('${esc(p.chave)}', true, this)">Concluir</button><button type="button" class="n-bic" aria-label="Concluir ${esc(p.nome)} com uma observação" data-dica="Concluir com observação" onclick="jorMarcar('${esc(p.chave)}', true, this, true)">${UI.ic('conversa')}</button>` : ''}`}</div></li>`;
}
async function jorMarcar(passo, feito, bt, comNota){
  let nota; const j = jor.j;
  if (comNota){ const r = await NRO.perguntar({ titulo:'Concluir com uma observação', campoTexto:'O que quem vier depois precisa saber', obrigatorio:true, botao:'Concluir' }); if (!r) return; nota = r.texto; }
  const r = await pesFazer(bt, 'jornada_passo', { p:{ id:j.id, passo, feito, ...(nota ? { nota } : {}) } }); if (!r.ok) return;
  if (r.estado === 'concluida') toast(`${PES_JORNADA[j.tipo][0]} concluída.`); else if (feito) toast('Passo concluído.', false, { rotulo:'Desfazer', fazer:() => jorMarcar(passo, false) });
  if (location.hash.split('?')[0] === '#/pessoas/entrada/' + j.id) await jorVer(j.id, true);
}
/* a equipe de quem sai ganha outro gestor na ficha: é o que o passo confere */
function jorPassarEquipe(){
  const j = jor.j, lid = pesLidera(j.pessoa.registro), ops = [['', 'Escolha'], ...pesEquipe().filter(m => m.status === 'Ativo' && m.registro !== j.pessoa.registro).map(m => [m.registro, m.nome])];
  const d = pesForma({ titulo:`Quem lidera a equipe de ${primeiroNome(j.pessoa.nome)}`, guia:'Vira o gestor imediato na ficha de cada pessoa.', botao:'Passar a equipe', classe:'confirma',
    corpoHtml:`${lid.length > 1 ? UI.campo({ id:'jo-todos', rotulo:'Para todas as pessoas', opcoes:ops }) : ''}${lid.map(m => UI.campo({ id:`jo-l${m.registro}`, rotulo:m.nome, opcoes:ops.filter(([v]) => v !== m.registro) })).join('')}`,
    enviar:async (f, bt) => {
      const l = lid.map(m => [m, +f.querySelector(`#jo-l${m.registro}`).value || null]), ruim = l.find(([, g]) => !g); if (ruim){ UI.erroNoCampo(`jo-l${ruim[0].registro}`, 'Escolha quem lidera.'); return false; }
      try { await NRO.ocupado(bt, async () => { for (const [m, g] of l){
        const a = await sb.from('membros').update({ gestor_registro:g }).eq('registro', m.registro); if (a.error) throw a.error;
        await sb.from('ocorrencias').insert({ registro:m.registro, tipo:'Mudança de gestão', descricao:`De "${j.pessoa.nome}" para "${nomeDe(g)}".`, responsavel:quemSouEu(), data:hojeISO() }); m.gestor_registro = g; } }); }
      catch(e){ falha(e, 'A equipe não foi passada'); return false; }
      toast('A equipe tem quem lidere.'); await jorVer(j.id, true);
    } });
  if (d.querySelector('#jo-todos')) d.querySelector('#jo-todos').onchange = ev => lid.forEach(m => { const s = d.querySelector(`#jo-l${m.registro}`); if ([...s.options].some(o => o.value === ev.target.value)) s.value = ev.target.value; });
}
function jorMais(bt){
  const j = jor.j, m = pesMembro(j.pessoa.registro);
  NRO.menu(bt, [j.tipo === 'entrada' && { texto:'Convidar para o portal', icone:'email', fazer:() => pesConvidar(j.pessoa.registro, () => jorVer(j.id, true)) }, m && { texto:'Mudar os grupos', icone:'grupo', fazer:() => { location.hash = `${pesHref(m)}/dados`; } },
    (j.tipo !== 'saida' || j.estado === 'marcada') && { texto:`Cancelar a ${PES_JORNADA[j.tipo][0].toLowerCase()}`, icone:'revogar', perigo:true, fazer:jorCancelar }].filter(Boolean), { rotulo:'Ações da jornada' });
}
async function jorCancelar(){
  const j = jor.j, nome = PES_JORNADA[j.tipo][0].toLowerCase();
  if (!await NRO.perguntar({ titulo:`Cancelar a ${nome} de ${primeiroNome(j.pessoa.nome)}?`, texto:j.tipo === 'saida' ? 'A pessoa continua na equipe, com os acessos de hoje.' : 'O que já foi feito continua valendo. Os passos que faltam saem da caixa de cada um.', botao:`Cancelar a ${nome}`, cancelar:'Voltar', perigo:true })) return;
  const r = await pesFazer(null, 'jornada_cancelar', { p_id:j.id }, { certo:`${PES_JORNADA[j.tipo][0]} cancelada.` }); if (r.ok) await jorVer(j.id, true);
}

/* ============================================================
   A TRILHA DE INÍCIO
   Quem entrou nos últimos 90 dias e os trainees, com o que falta em cada
   um (onboarding_painel). Veio de Administração › Onboarding.
   ============================================================ */
async function jorTrilha(){
  const vez = pes.vez, topo = UI.cab({ titulo:'Entradas e saídas', guia:'Os primeiros passos de quem entrou há pouco e de quem é trainee.', acoes:['<a class="btn ghost" href="tour.html?ensaio" target="_blank" rel="noopener" id="onb-ensaio">Testar a trilha</a>'] }) + jorSecoes('trilha');
  $('#main').innerHTML = topo + UI.esqueleto(4);
  const r = await pesRpc('onboarding_painel'); if (!pesAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = topo + pesSemLeitura(r, 'a trilha de início'); return; }
  $('#main').innerHTML = topo + UI.tabela({ id:'onb', rotulo:'Trilha de início', linhas:r.pessoas || [], chave:x => x.registro, conta:['pessoa', 'pessoas'], href:x => pesHref(x.registro),
    colunas:[{ chave:'nome', nome:'Pessoa', valor:x => x.nome, html:x => pesPessoa(pesMembro(x.registro) || x, [x.trainee && 'Trainee', x.gestor_nome && `com ${primeiroNome(x.gestor_nome)}`].filter(Boolean).join(', ') || false), cel:'nome' },
      { chave:'feitas', nome:'Andamento', valor:x => x.total ? x.feitas / x.total : 0, html:x => `<span class="jor-trilha">${UI.partes([[x.feitas, ''], [x.total - x.feitas, 'falta']], `${x.feitas} de ${x.total} etapas`)}<span>${x.feitas} de ${x.total}</span></span>`, cel:'fim' },
      { chave:'falta', nome:'O que falta', ordena:false, valor:x => (x.pendentes || []).join('; '), html:x => (x.pendentes || []).length ? `${esc(x.pendentes.slice(0, 3).join(', '))}${x.pendentes.length > 3 ? ` <span class="pes-fraco">e mais ${x.pendentes.length - 3}</span>` : ''}` : '<span class="pes-fraco">Nada pendente</span>', cel:'sub' }],
    busca:{ exemplo:'Nome', texto:x => `${x.nome} ${x.gestor_nome || ''}` }, filtros:[{ chave:'quem', nome:'Quem', opcoes:[['trainee', 'Só trainees'], ['falta', 'Com algo pendente']], valor:x => [x.trainee && 'trainee', (x.pendentes || []).length && 'falta'].filter(Boolean) }],
    vazio:{ titulo:'Ninguém começando agora', texto:'Quem entrou nos últimos 90 dias aparece aqui.' } });
}
