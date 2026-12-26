/* ============================================================
   ENTRADAS E SAÍDAS · #/pessoas/entrada[/<id>|/trilha|/nova]
   Entrar, mudar de grupo e sair viram uma jornada: passos com dono e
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
const JOR_ATO = { entrada:'Registrar entrada', mudanca:'Registrar mudança de grupo', saida:'Registrar saída' };
const JOR_ESTADO = { marcada:['espera', 'Marcada'], aberta:['andamento', 'Em andamento'], concluida:['aprovado', 'Concluída'], cancelada:['cancelado', 'Cancelada'] };
const jorEstado = j => { const [k, t] = JOR_ESTADO[j.estado] || ['rascunho', j.estado]; return UI.estado(k, t, { fraco:j.estado !== 'marcada' }); };
const jorAnda = j => ['aberta', 'marcada'].includes(j.estado);
/* onde cada passo se resolve, quando o banco não mandou o endereço */
const JOR_ONDE = { sistemas:['#/acessos/sistemas', 'Ver sistemas'], cofre:['#/acessos/cofre', 'Abrir cofre'], patrimonio:['#/recursos/patrimonio', 'Ver bens'], treinamentos:['#/treinamentos', 'Abrir'], google:['', ''] };

async function pagePesEntrada(id){
  if (id === 'trilha') return jorTrilha();
  if (id && id !== 'nova') return jorVer(id);
  const vez = pes.vez, topo = guia => UI.cab({ titulo:'Entradas e saídas', guia, acoes:can() ? [`<button type="button" class="btn solid" aria-haspopup="menu" onclick="jorMenu(this)">${UI.ic('mais')}Registrar</button>`] : [] }) + jorSecoes('');
  $('#main').innerHTML = topo() + UI.esqueleto(4);
  const r = await pesRpc('jornadas_lista'); if (!pesAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = topo() + pesSemLeitura(r, 'as entradas e saídas'); return; }
  const l = r.jornadas || [], andam = l.filter(jorAnda), tarde = andam.filter(j => j.atrasados).length, q = new URLSearchParams(location.hash.split('?')[1] || '');
  $('#main').innerHTML = topo(andam.length ? `${andam.length} em andamento${tarde ? `, ${tarde} com atraso` : ''}.` : '') + UI.tabela({ id:'jornadas', rotulo:'Entradas e saídas', linhas:l, chave:j => j.id, conta:['jornada', 'jornadas'], ordem:['data', -1], href:j => '#/pessoas/entrada/' + j.id, apagada:j => !jorAnda(j),
    inicial:{ busca:'', filtros:l.some(jorAnda) ? { estado:'anda' } : {} },
    colunas:[{ chave:'nome', nome:'Pessoa', valor:j => j.pessoa.nome, html:j => pesPessoa({ ...pesMembro(j.pessoa.registro), ...j.pessoa }), cel:'nome' },
      { chave:'tipo', nome:'Tipo', valor:j => PES_JORNADA[j.tipo][0], cel:'sub' },
      { chave:'proximo', nome:'Passo atual', valor:j => j.proximo?.vence_em || '9', html:j => j.proximo && jorAnda(j) ? `<span class="jor-prox"><span>${esc(j.proximo.nome)}</span><small class="pes-sub">${j.proximo.pessoas?.length ? esc(jorNomes(j.proximo.pessoas)) : '<span class="pes-logo">sem responsável</span>'}${j.proximo.vence_em ? `, ${esc(UI.prazo(j.proximo.vence_em))}` : ''}</small></span>` : '', cel:'nao' },
      { chave:'feitos', nome:'Passos', valor:j => j.total ? j.feitos / j.total : 0, html:j => `${j.feitos} de ${j.total}${j.atrasados && jorAnda(j) ? `<small class="pes-sub"><span class="pes-logo">${j.atrasados === 1 ? '1 atrasado' : `${j.atrasados} atrasados`}</span></small>` : ''}`, cel:'nao' },
      { chave:'data', nome:'Data', valor:j => j.data, html:j => `${esc(UI.dataCurta(j.data))}${j.estado === 'marcada' && j.quando === 'fim_do_dia' ? '<small class="pes-sub">no fim do dia</small>' : ''}`, cel:'nao' },
      { chave:'estado', nome:'Situação', valor:j => JOR_ESTADO[j.estado]?.[1] || '', html:jorEstado, cel:'fim' }],
    busca:{ exemplo:'Nome da pessoa', texto:j => `${j.pessoa.nome} ${PES_JORNADA[j.tipo][0]}` },
    filtros:[{ chave:'estado', nome:'Situação', opcoes:[['anda', 'Em andamento'], ['meus', 'Sob minha responsabilidade'], ['concluida', 'Concluídas'], ['cancelada', 'Canceladas']], valor:j => [jorAnda(j) && 'anda', j.meus && jorAnda(j) && 'meus', j.estado].filter(Boolean) },
      { chave:'tipo', nome:'Tipo', opcoes:Object.entries(PES_JORNADA).map(([k, v]) => [k, v[0]]), valor:j => j.tipo }],
    vazio:{ titulo:'Nenhuma entrada ou saída.', acaoHtml:can() ? '<button type="button" class="btn solid" onclick="jorAbrir(\'entrada\')">Registrar entrada</button>' : '' } });
  if (id === 'nova'){ history.replaceState(null, '', location.pathname + location.search + '#/pessoas/entrada'); if (can()) jorAbrir(PES_JORNADA[q.get('tipo')] ? q.get('tipo') : 'entrada', +q.get('para') || null); }
}
const jorSecoes = atual => can() ? UI.secoes([['', 'Jornadas', '#/pessoas/entrada'], ['trilha', 'Trilha de início', '#/pessoas/entrada/trilha']], atual, 'Entradas e saídas') : '';
const jorNomes = l => l.length > 2 ? `${primeiroNome(l[0].nome)} e mais ${l.length - 1}` : l.map(p => p.registro === pesEu() ? 'você' : primeiroNome(p.nome)).join(' ou ');
function jorMenu(bt){ NRO.menu(bt, Object.entries(PES_JORNADA).map(([k, [nome, icone]]) => ({ texto:nome, icone, perigo:k === 'saida', fazer:() => jorAbrir(k) })), { rotulo:'Registrar' }); }

/* ---------- abrir ---------- */
function jorAbrir(tipo, para){
  const sai = tipo === 'saida';
  const d = pesForma({ titulo:JOR_ATO[tipo], botao:JOR_ATO[tipo], classe:sai ? 'perigo' : 'confirma',
    corpoHtml:`${UI.campo({ id:'jo-p', rotulo:'Pessoa', valor:para || '', opcoes:pesOpcoes('Escolha', m => !sai || m.registro !== pesEu()) })}<div class="pes-campos"><div>${UI.campo({ id:'jo-d', rotulo:sai ? 'Último dia' : 'Primeiro dia', tipo:'date', valor:hojeISO() })}</div>${sai ? `<div>${UI.campo({ id:'jo-f', rotulo:'Situação final', valor:'Desligado', opcoes:[['Desligado', 'Desligado'], ['Egresso', 'Egresso: vínculo concluído'], ['Sob demanda', 'Sob demanda: participação eventual']] })}</div>` : ''}</div>
      ${sai ? UI.opcoes({ nome:'jo-q', rotulo:'Encerramento dos acessos', valor:'fim_do_dia', itens:[{ valor:'fim_do_dia', titulo:'No fim do último dia', texto:'Os acessos valem até lá.', nome:'No fim do último dia', detalhe:'Os acessos valem até lá.' }, { valor:'agora', titulo:'Agora', texto:'Grupos, acessos e conta encerrados na confirmação.', nome:'Agora', detalhe:'Grupos, acessos e conta encerrados na confirmação.' }] }) : ''}<div id="jo-antes" aria-live="polite"></div>`,
    enviar:async (f, bt) => {
      const registro = +f.querySelector('#jo-p').value; if (!registro){ UI.erroNoCampo('jo-p', 'Escolha a pessoa.'); return false; }
      const quando = f.querySelector('[name="jo-q"]:checked')?.value, m = pesMembro(registro);
      if (quando === 'agora' && !await NRO.perguntar({ titulo:`Encerrar os acessos de ${primeiroNome(m.nome)} agora?`, texto:'A pessoa perde os grupos, os acessos e a conta em definitivo.', botao:'Encerrar agora', perigo:true })) return false;
      const r = await pesFazer(bt, 'jornada_abrir', { p:{ tipo, registro, data:f.querySelector('#jo-d').value || hojeISO(), ...(sai ? { quando, status_final:f.querySelector('#jo-f').value } : {}) } }, { campos:{ registro:'jo-p', data:'jo-d', quando:'jo-p', status_final:'jo-f' }, calado:true });
      if (r.status === 'ja_pedido' && r.id){ toast('Já existe um registro aberto para esta pessoa.'); location.hash = '#/pessoas/entrada/' + r.id; return; }
      if (!r.ok){ if (r.status !== 'invalido') toast(pesMotivo(r), true); return false; }
      toast({ entrada:'Entrada registrada. Responsáveis avisados.', mudanca:'Mudança de grupo registrada.', saida:r.estado === 'marcada' ? 'Saída marcada para o fim do dia.' : 'Saída registrada. Acessos em revogação.' }[tipo]);
      if (r.estado !== 'marcada' && sai) await Promise.all([pesReler(), jorReler(registro)]);
      location.hash = '#/pessoas/entrada/' + r.id;
    } });
  /* antes de confirmar uma saída: o que está no nome da pessoa */
  const antes = async () => { const reg = +d.querySelector('#jo-p').value, el = d.querySelector('#jo-antes'); if (!sai || !reg){ el.innerHTML = ''; return; }
    const lid = pesLidera(reg), [a, b] = await Promise.all([pesRpc('acessos_da_pessoa', { p_registro:reg }), pesRpc('patrimonio_responsaveis_membro', { p_registro:reg })]); if (+d.querySelector('#jo-p').value !== reg) return;
    const l = [lid.length && `lidera ${lid.length === 1 ? '1 pessoa' : `${lid.length} pessoas`}`, a.ok && a.acessos.length && `tem ${a.acessos.length === 1 ? '1 acesso' : `${a.acessos.length} acessos`}`, b.ok && b.itens?.length && `guarda ${b.itens.length === 1 ? '1 bem' : `${b.itens.length} bens`} da equipe`].filter(Boolean);
    el.innerHTML = l.length ? UI.nota('neutra', `<p>${esc(primeiroNome(pesMembro(reg).nome))} ${esc(l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0])}. A saída só termina com tudo transferido.</p>`) : ''; };
  d.querySelector('#jo-p').onchange = antes; antes();
}
async function jorReler(reg){ const r = await sb.from('membros').select('registro,status,gestor_registro').eq('registro', reg).maybeSingle(), m = pesMembro(reg); if (r.data && m) Object.assign(m, r.data); }

/* ---------- uma jornada ---------- */
async function jorVer(id, mudo){
  const vez = pes.vez, topo = t => UI.cab({ voltar:['Entradas e saídas', '#/pessoas/entrada'], titulo:t });
  if (!mudo) $('#main').innerHTML = topo('') + UI.esqueleto(6);
  const r = await pesRpc('jornada_ver', { p_id:id }); if (!pesAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = topo('Entrada ou saída') + (r.status === 'nao_encontrado' ? UI.vazio({ titulo:'Jornada não encontrada.', acaoHtml:'<a class="btn solid" href="#/pessoas/entrada">Ver entradas e saídas</a>' }) : pesSemLeitura(r, 'esta jornada')); return; }
  const j = jor.j = r.jornada, m = { ...pesMembro(j.pessoa.registro), ...j.pessoa }, [nome, , tom] = PES_JORNADA[j.tipo], anda = jorAnda(j), falta = j.total - j.feitos;
  const fases = [...new Set(j.passos.map(p => p.fase))], agora = anda ? j.passos.find(p => !p.feito) : null;
  const daFase = f => j.passos.filter(p => p.fase === f), sitFase = f => { const l = daFase(f); return l.every(p => p.feito) ? 'feito' : !anda ? 'parou' : l.some(p => p.feito) || l.includes(agora) ? 'agora' : 'falta'; };
  const y = window.scrollY;
  $('#main').innerHTML = UI.cab({ voltar:['Entradas e saídas', '#/pessoas/entrada'], titulo:`${nome} de ${pesCurto(m)}`, acoes:[`<a class="btn ghost" href="${pesHref(m)}">Abrir ficha</a>`,
      can() && anda && `<button type="button" class="n-bic" aria-label="Mais ações" aria-haspopup="menu" onclick="jorMais(this)">${UI.ic('opcoes')}</button>`].filter(Boolean) })
    + `<section class="n-superficie jor-topo" aria-label="Andamento"><div><a class="pes-liga" href="${pesHref(m)}">${pesPessoa(m, [m.cargo, m.departamento].filter(Boolean).join(', '), 'g')}</a>
        <p class="jor-conta"><b>${j.feitos}</b><span>de ${j.total} passos</span></p>
        <p>${esc(jorDiz(j, falta))}</p></div><div class="jor-luz noite tom-${tom}" aria-hidden="true">${UI.pintura('veu', { v:j.total ? j.feitos / j.total : 0, noite:true })}</div></section>
      ${UI.secao({ corpoHtml:UI.caminho(fases.map(f => { const l = daFase(f), n = l.filter(p => p.feito).length; return { nome:f, situacao:sitFase(f), texto:`${n} de ${l.length}` }; }), `Fases da ${nome.toLowerCase()}`) })}
      <div class="jor-fases">${fases.map(f => UI.secao({ titulo:f, corpoHtml:`<ol class="jor-passos">${daFase(f).map(p => jorPasso(p, p === agora, anda, j)).join('')}</ol>` })).join('')}</div>`;
  if (mudo) window.scrollTo({ top:y, behavior:'instant' });
}
function jorDiz(j, falta){
  if (j.estado === 'concluida') return 'Todos os passos concluídos.';
  if (j.estado === 'cancelada') return 'Cancelada.';
  if (j.estado === 'marcada') return `Marcada para ${j.quando === 'fim_do_dia' ? 'o fim do dia ' : ''}${UI.dataCurta(j.data)}. Acessos válidos até lá.`;
  return `${j.tipo === 'saida' ? 'Último dia' : 'Primeiro dia'} em ${UI.dataCurta(j.data)}. ${falta === 1 ? 'Falta 1 passo' : `Faltam ${falta} passos`}${j.atrasados ? `, ${j.atrasados === 1 ? '1 atrasado' : `${j.atrasados} atrasados`}` : ''}.`;
}
function jorPasso(p, agora, anda, j){
  const onde = p.href ? [p.href, JOR_ONDE[p.chave]?.[1] || 'Abrir'] : JOR_ONDE[p.chave], donos = p.pessoas || [], lid = p.chave === 'liderados' && can() && !p.feito ? pesLidera(j.pessoa.registro) : [];
  return `<li class="jor-passo${p.feito ? ' feito' : ''}${agora ? ' agora' : ''}"${agora ? ' aria-current="step"' : ''}><span class="jor-marca" aria-hidden="true">${UI.ic('visto', 'p')}</span>
    <div><b>${esc(p.nome)}</b><span class="sr">${p.feito ? ', feito' : ', por fazer'}</span>${p.detalhe ? `<p>${esc(p.detalhe)}</p>` : ''}${p.nota ? `<p>${esc(p.nota)}</p>` : ''}
      <div class="jor-dono">${p.feito ? `<span>${p.feito_por ? `Por ${esc(p.feito_por.registro === pesEu() ? 'você' : p.feito_por.nome)}` : 'Automático'}${p.feito_em ? `, ${esc(UI.quando(p.feito_em))}` : ''}</span>`
        : `${donos.length ? donos.slice(0, 3).map(d => pesPessoa(d, false, 'p')).join('') : p.automatico ? '<span>Automático</span>' : '<span class="sem">Sem responsável</span>'}${p.vence_em && anda ? `<span class="${p.atrasado ? 'erro' : ''}">${esc(maiuscula(UI.prazo(p.vence_em)))}</span>` : ''}`}</div></div>
    <div class="jor-fim">${!anda ? '' : p.feito ? p.posso && !p.automatico ? `<button type="button" class="btn ghost mini" onclick="jorMarcar('${esc(p.chave)}', false, this)">Reabrir</button>` : ''
      : `${lid.length ? '<button type="button" class="btn ghost mini" onclick="jorPassarEquipe()">Definir gestor</button>' : onde?.[0] ? `<a class="btn ghost mini" href="${esc(onde[0])}">${esc(onde[1])}</a>` : ''}${p.posso ? `<button type="button" class="btn ${agora ? 'solid' : 'ghost'} mini" onclick="jorMarcar('${esc(p.chave)}', true, this)">Concluir</button><button type="button" class="n-bic" aria-label="Concluir ${esc(p.nome)} com uma observação" data-dica="Concluir com observação" onclick="jorMarcar('${esc(p.chave)}', true, this, true)">${UI.ic('conversa')}</button>` : ''}`}</div></li>`;
}
async function jorMarcar(passo, feito, bt, comNota){
  let nota; const j = jor.j;
  if (comNota){ const r = await NRO.perguntar({ titulo:'Concluir com observação', campoTexto:'Observação', obrigatorio:true, botao:'Concluir' }); if (!r) return; nota = r.texto; }
  const r = await pesFazer(bt, 'jornada_passo', { p:{ id:j.id, passo, feito, ...(nota ? { nota } : {}) } }); if (!r.ok) return;
  if (r.estado === 'concluida') toast(`${PES_JORNADA[j.tipo][0]} concluída.`); else if (feito) toast('Passo concluído.', false, { rotulo:'Desfazer', fazer:() => jorMarcar(passo, false) });
  if (location.hash.split('?')[0] === '#/pessoas/entrada/' + j.id) await jorVer(j.id, true);
}
/* a equipe de quem sai ganha outro gestor na ficha: é o que o passo confere */
function jorPassarEquipe(){
  const j = jor.j, lid = pesLidera(j.pessoa.registro), ops = [['', 'Escolha'], ...pesEquipe().filter(m => m.status === 'Ativo' && m.registro !== j.pessoa.registro).map(m => [m.registro, m.nome])];
  const d = pesForma({ titulo:`Novo gestor da equipe de ${primeiroNome(j.pessoa.nome)}`, info:'Altera o gestor imediato na ficha de cada pessoa.', botao:'Definir gestor', classe:'confirma',
    corpoHtml:`${lid.length > 1 ? UI.campo({ id:'jo-todos', rotulo:'Todas as pessoas', opcoes:ops }) : ''}${lid.map(m => UI.campo({ id:`jo-l${m.registro}`, rotulo:m.nome, opcoes:ops.filter(([v]) => v !== m.registro) })).join('')}`,
    enviar:async (f, bt) => {
      const l = lid.map(m => [m, +f.querySelector(`#jo-l${m.registro}`).value || null]), ruim = l.find(([, g]) => !g); if (ruim){ UI.erroNoCampo(`jo-l${ruim[0].registro}`, 'Escolha o gestor.'); return false; }
      try { await NRO.ocupado(bt, async () => { for (const [m, g] of l){
        const a = await sb.from('membros').update({ gestor_registro:g }).eq('registro', m.registro); if (a.error) throw a.error;
        await sb.from('ocorrencias').insert({ registro:m.registro, tipo:'Mudança de gestão', descricao:`De "${j.pessoa.nome}" para "${nomeDe(g)}".`, responsavel:quemSouEu(), data:hojeISO() }); m.gestor_registro = g; } }); }
      catch(e){ falha(e, 'Não foi possível definir o gestor'); return false; }
      toast('Gestor definido.'); await jorVer(j.id, true);
    } });
  if (d.querySelector('#jo-todos')) d.querySelector('#jo-todos').onchange = ev => lid.forEach(m => { const s = d.querySelector(`#jo-l${m.registro}`); if ([...s.options].some(o => o.value === ev.target.value)) s.value = ev.target.value; });
}
function jorMais(bt){
  const j = jor.j, m = pesMembro(j.pessoa.registro);
  NRO.menu(bt, [j.tipo === 'entrada' && { texto:'Convidar para o portal', icone:'email', fazer:() => pesConvidar(j.pessoa.registro, () => jorVer(j.id, true)) }, m && { texto:'Alterar grupos', icone:'grupo', fazer:() => { location.hash = `${pesHref(m)}/dados`; } },
    (j.tipo !== 'saida' || j.estado === 'marcada') && { texto:`Cancelar ${PES_JORNADA[j.tipo][0].toLowerCase()}`, icone:'revogar', perigo:true, fazer:jorCancelar }].filter(Boolean), { rotulo:'Ações da jornada' });
}
async function jorCancelar(){
  const j = jor.j, nome = PES_JORNADA[j.tipo][0].toLowerCase();
  if (!await NRO.perguntar({ titulo:`Cancelar a ${nome} de ${primeiroNome(j.pessoa.nome)}?`, texto:j.tipo === 'saida' ? 'A pessoa continua na equipe, com os acessos atuais.' : 'Os passos concluídos continuam válidos, e os pendentes são cancelados.', botao:`Cancelar ${nome}`, cancelar:'Voltar', perigo:true })) return;
  const r = await pesFazer(null, 'jornada_cancelar', { p_id:j.id }, { certo:`${PES_JORNADA[j.tipo][0]} cancelada.` }); if (r.ok) await jorVer(j.id, true);
}

/* ============================================================
   A TRILHA DE INÍCIO
   Quem entrou nos últimos 90 dias e os trainees, com o que falta em cada
   um (onboarding_painel). Veio de Administração › Onboarding.
   ============================================================ */
async function jorTrilha(){
  const vez = pes.vez, topo = UI.cab({ titulo:'Entradas e saídas', info:'A trilha mostra trainees e pessoas com entrada nos últimos 90 dias.', acoes:['<a class="btn ghost" href="tour.html?ensaio" target="_blank" rel="noopener" id="onb-ensaio">Testar trilha</a>'] }) + jorSecoes('trilha');
  $('#main').innerHTML = topo + UI.esqueleto(4);
  const r = await pesRpc('onboarding_painel'); if (!pesAqui(vez)) return;
  if (!r.ok){ $('#main').innerHTML = topo + pesSemLeitura(r, 'a trilha de início'); return; }
  $('#main').innerHTML = topo + UI.tabela({ id:'onb', rotulo:'Trilha de início', linhas:r.pessoas || [], chave:x => x.registro, conta:['pessoa', 'pessoas'], href:x => pesHref(x.registro),
    colunas:[{ chave:'nome', nome:'Pessoa', valor:x => x.nome, html:x => pesPessoa(pesMembro(x.registro) || x, [x.trainee && 'Trainee', x.gestor_nome && `com ${primeiroNome(x.gestor_nome)}`].filter(Boolean).join(', ') || false), cel:'nome' },
      { chave:'feitas', nome:'Andamento', valor:x => x.total ? x.feitas / x.total : 0, html:x => `<span class="jor-trilha">${UI.partes([[x.feitas, ''], [x.total - x.feitas, 'falta']], `${x.feitas} de ${x.total} etapas`)}<span>${x.feitas} de ${x.total}</span></span>`, cel:'fim' },
      { chave:'falta', nome:'Pendências', ordena:false, valor:x => (x.pendentes || []).join('; '), html:x => (x.pendentes || []).length ? `${esc(x.pendentes.slice(0, 3).join(', '))}${x.pendentes.length > 3 ? ` <span class="pes-fraco">e mais ${x.pendentes.length - 3}</span>` : ''}` : '<span class="pes-fraco">Nenhuma</span>', cel:'sub' }],
    busca:{ exemplo:'Nome', texto:x => `${x.nome} ${x.gestor_nome || ''}` }, filtros:[{ chave:'quem', nome:'Mostrar', opcoes:[['trainee', 'Trainees'], ['falta', 'Com pendência']], valor:x => [x.trainee && 'trainee', (x.pendentes || []).length && 'falta'].filter(Boolean) }],
    vazio:{ titulo:'Nenhuma pessoa na trilha.' } });
}
