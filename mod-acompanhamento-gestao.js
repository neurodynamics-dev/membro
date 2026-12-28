/* ============================================================
   GESTÃO DE UMA FERRAMENTA · #/acompanhamento/gestao/<ferramenta>[/<ref>]
   A aba do Depto. de Pessoal e de quem administra, dentro de cada ferramenta: quem está em dia, o
   prazo de cada um e tudo que muda a aplicação. Reagendar para todos ou
   para alguns, enviar um link com prazo próprio, dispensar, lembrar,
   agendar, encerrar, cancelar, ativar e desativar. E os e-mails automáticos
   da ferramenta: ver cada um, receber um exemplo e ligar ou desligar o envio.

   <ref> é a rodada (PCM, PERMA), a semana (reporte) ou a campanha
   (recadastro). Aqui só entra quem respondeu e quando: o conteúdo das
   pesquisas não passa por esta tela. O banco confere a permissão a cada ato.
   ============================================================ */
const acg = { d:null, f:null, ref:null };
const ACG_ORDEM = ['reporte', 'pcm', 'perma', 'recadastro', 'inventario'];
const ACG_NOME = { reporte:'Reporte de liderança', pcm:'PCM', perma:'PERMA', recadastro:'Recadastro', inventario:'Inventário' };
const ACG_DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const ACG_ESTADO = { agendada:['rascunho', 'Agendada'], aberta:['andamento', 'Aberta'], encerrada:['aprovado', 'Encerrada'], cancelada:['cancelado', 'Cancelada'] };
/* o que falta responder: só estes aceitam prazo próprio, dispensa e lembrete */
const ACG_FALTA = ['pendente', 'vencido', 'agendada', 'ausente', 'dispensado'];

/* inativa não é fechada: o que continua valendo em cada uma */
const ACG_INATIVA = { reporte:'Sem prazo, aviso ou cobrança. Quem lidera ainda pode enviar.', pcm:'Sem rodada, aviso ou cobrança. Cada pessoa ainda pode responder uma vez no mês.', perma:'Sem rodada, aviso ou cobrança. Cada pessoa ainda pode responder uma vez no semestre.',
  recadastro:'Sem aviso e sem cobrança. Cada pessoa ainda pode atualizar os próprios dados.', inventario:'Sem nova campanha automática. As que já estão abertas continuam.' };
async function pageAcpGestao(f, ref){
  const vez = acp.vez; f = ACG_ORDEM.includes(f) ? f : 'reporte'; ref = ref ? decodeURIComponent(ref) : null;
  acpEspera(acgCab(f) + UI.esqueleto(6));
  const [d, i, semanasHtml] = await Promise.all([pesRpc('acomp_painel', { p_ferramenta:f, p_ref:ref }), pesRpc('acomp_inicio'), f === 'reporte' ? acpReporteSemanas() : '']); if (!acpAqui(vez)) return;
  d.semanasHtml = semanasHtml;
  if (i.ok) acp.inicio = i;
  if (!d.ok){ $('#main').innerHTML = UI.cab({ voltar:['Ferramentas', '#/acompanhamento'], titulo:ACG_NOME[f] }) + acpSemLeitura(d, 'o painel'); return; }
  Object.assign(acg, { d, f, ref }); acg.regs = null;
  $('#main').innerHTML = acgCab(f, d) + (d.ferramenta.ativa ? '' : UI.nota('neutra', `<b>Ferramenta inativa</b><p>${ACG_INATIVA[f]}</p>`)) + ACG_TELA[f](d) + acgEmails(d);
}
function acgCab(f, d){
  return UI.cab({ voltar:['Ferramentas', '#/acompanhamento'], titulo:d?.ferramenta.nome || ACG_NOME[f], info:'Aba do Depto. de Pessoal e de quem administra o portal.', acoes:d ? [
      f !== 'inventario' ? `<button type="button" class="btn ghost" onclick="acgConfigurar()">${UI.ic('ajustes')}Configurar</button>` : `<button type="button" class="btn ghost" onclick="acgConfigurar()">${UI.ic('ajustes')}Repetição</button>`,
      ACG_EMAILS[f] && `<button type="button" class="btn ghost" onclick="acgEmailsIr()">${UI.ic('email')}E-mails ${d.ferramenta.emails ? 'ligados' : 'desligados'}</button>`,
      `<button type="button" class="btn ghost" onclick="acgLigar(this)">${d.ferramenta.ativa ? 'Desativar' : 'Ativar'}</button>`,
      f === 'pcm' || f === 'perma' ? `<button type="button" class="btn solid" onclick="acgRodada()">Agendar rodada</button>` : f === 'recadastro' ? `<button type="button" class="btn solid" onclick="acgCampanha()">Nova campanha</button>` : f === 'inventario' ? `<a class="btn solid" href="#/patrimonio/inventario/nova">Nova campanha</a>` : ''].filter(Boolean) : null })
    + acpFerrTopo(f, 'gestao');
}
const acgFeito = async (bt, nome, args, op) => { const r = await pesFazer(bt, nome, args, op); if (r.ok){ await acpDeNovo(); carregarObrigacoes(); } return r; };
const acgAvisados = r => r.avisados === 1 ? 'Lembrete enviado a uma pessoa.' : r.avisados ? `Lembrete enviado a ${r.avisados} pessoas.` : 'Ninguém para lembrar.';
/* data e hora num par de campos; a volta é ISO, no fuso do aparelho */
const acgIso = v => { const d = UI.data(v); if (!d) return ['', '']; const p = n => String(n).padStart(2, '0'); return [`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, `${p(d.getHours())}:${p(d.getMinutes())}`]; };
const acgPar = (id, rotulo, v, hora = '23:59', op = {}) => { const [d, h] = acgIso(v); return `<div class="acg-par"><div>${UI.campo({ id, rotulo, tipo:'date', valor:d, opcional:op.opcional, info:op.info, extra:op.trava ? { disabled:true } : {} })}</div><div>${UI.campo({ id:id + '-h', rotulo:'Horário', tipo:'time', valor:h || hora, extra:op.trava ? { disabled:true } : {} })}</div></div>`; };
const acgLer = id => { const d = document.getElementById(id).value; return d ? new Date(`${d}T${document.getElementById(id + '-h').value || '23:59'}:00`).toISOString() : null; };

/* ---------- as pessoas da rodada, da semana ou da campanha ---------- */
function acgPessoas(l, { ref, id, conta = ['pessoa', 'pessoas'], colunas = [], atos = true, extraHtml = '' }){
  acg.ref = ref; const falta = p => atos && ACG_FALTA.includes(p.situacao);
  return UI.tabela({ id, rotulo:'Situação de cada pessoa', linhas:l, chave:p => p.registro, conta, ordem:['nome', 1], extraHtml,
    colunas:[{ chave:'nome', nome:'Pessoa', valor:p => p.nome, html:p => pesPessoa(p, undefined, 'p') },
      { chave:'sit', nome:'Situação', cel:'fim', valor:p => ACP_SIT[p.situacao]?.[1] || '', html:p => acpSit(p.situacao) }, ...colunas,
      { chave:'prazo', nome:'Prazo', valor:p => p.prazo, html:p => p.excecao?.tipo === 'dispensa' ? '' : `${esc(acpQuando(p.prazo))}${p.excecao ? UI.info(`Prazo próprio${p.excecao.motivo ? `: ${p.excecao.motivo}` : '.'}`, `Sobre o prazo de ${p.nome}`) : ''}` },
      { chave:'env', nome:'Enviado em', valor:p => p.enviado_em || p.confirmado_em, html:p => esc(acpDia(p.enviado_em || p.confirmado_em)), cel:'nao' }],
    busca:{ exemplo:'Nome', texto:p => p.nome }, filtros:[{ chave:'sit', nome:'Situação', opcoes:[...new Set(l.map(p => ACP_SIT[p.situacao]?.[1]).filter(Boolean))].map(t => [t, t]), valor:p => ACP_SIT[p.situacao]?.[1] }],
    ...(atos ? { marcar:{ pode:falta, acoes:[{ texto:'Reagendar', fazer:ls => acgPrazo(ls) }, { texto:'Dispensar', fazer:ls => acgDispensar(ls) }] },
      acoes:p => !falta(p) ? [] : [{ texto:p.excecao?.tipo === 'prazo' ? 'Mudar prazo próprio' : 'Reagendar', icone:'relogio', fazer:() => acgPrazo([p]) },
        p.excecao?.tipo === 'prazo' && { texto:'Copiar link', icone:'link', fazer:() => acgCopiar(p.excecao.id, p.nome) }, { texto:'Enviar link separado', icone:'enviar', fazer:() => acgPrazo([p], true) },
        p.situacao !== 'dispensado' && p.situacao !== 'ausente' && p.situacao !== 'agendada' && { texto:'Enviar lembrete', icone:'sino', fazer:() => acgLembrar(null, p.registro) },
        !p.excecao || p.excecao.tipo !== 'dispensa' ? { texto:'Dispensar', icone:'afastar', perigo:true, fazer:() => acgDispensar([p]) } : null,
        p.excecao && { texto:p.excecao.tipo === 'dispensa' ? 'Retirar dispensa' : 'Voltar ao prazo geral', icone:'desfazer', fazer:() => acgFeito(null, 'acomp_excecao_excluir', { p_id:p.excecao.id }, { certo:p.excecao.tipo === 'dispensa' ? 'Dispensa retirada.' : 'Prazo geral de volta.' }) }].filter(Boolean) } : {}),
    csv:`${acg.f}.csv`, vazio:{ titulo:'Nenhuma pessoa nesta lista.' } });
}
const acgUrl = id => `${location.origin}${location.pathname}#/acompanhamento/link/${id}`;
async function acgCopiar(id, nome){ try { await navigator.clipboard.writeText(acgUrl(id)); toast(nome ? `Link de ${nome} copiado.` : 'Links copiados.'); } catch(e){ NRO.janela(`<h3>Link</h3>${UI.campo({ id:'acg-link', rotulo:'Endereço', valor:acgUrl(id), extra:{ readonly:true } })}<div class="n-acoes"><button type="button" class="btn solid" data-fecha="">Fechar</button></div>`, { tamanho:'pequena' }); } }
/* um prazo só para quem foi escolhido; o link leva a pessoa direto ao que falta */
function acgPrazo(l, link){
  const um = l.length === 1 ? l[0] : null, amanha = new Date(Date.now() + 2 * 864e5); amanha.setHours(23, 59);
  pesForma({ titulo:link ? 'Enviar link separado' : 'Reagendar', guia:um ? um.nome : `${l.length} pessoas`, botao:link ? 'Criar link' : 'Reagendar',
    corpoHtml:acgPar('ac-prazo', 'Novo prazo', um?.excecao?.prazo || amanha) + UI.campo({ id:'ac-motivo', rotulo:'Motivo', opcional:true, exemplo:'Viagem de campo', valor:um?.excecao?.motivo || '', extra:{ maxlength:300 } })
      + `<label class="check pes-check"><input type="checkbox" id="ac-avisar" checked><span>${acg.d.ferramenta.emails ? 'Avisar por e-mail e no portal' : 'Avisar no portal'}</span></label>`,
    enviar:async (f, bt) => {
      const r = await pesFazer(bt, 'acomp_excecao_salvar', { p:{ ferramenta:acg.f, referencia:acg.ref, registros:l.map(p => p.registro), tipo:'prazo', prazo:acgLer('ac-prazo'), motivo:$('#ac-motivo').value, avisar:$('#ac-avisar').checked } }, { certo:link ? null : l.length > 1 ? `${l.length} prazos reagendados.` : 'Prazo reagendado.', campos:{ prazo:'ac-prazo' } });
      if (!r.ok) return false; await acpDeNovo(); if (link || l.length === 1) acgLinks(r.links); return true; } });
}
function acgLinks(ls){
  NRO.janela(`<h3>${ls.length > 1 ? 'Links separados' : 'Link separado'}</h3><p>Cada link abre só na conta da pessoa.</p><ul class="acg-links">${ls.map(x => `<li><span><b>${esc(x.nome)}</b><small>${esc(acgUrl(x.id))}</small></span><button type="button" class="btn ghost mini" onclick="acgCopiar('${esc(x.id)}', ${esc(JSON.stringify(x.nome))})">${UI.ic('copiar')}Copiar</button></li>`).join('')}</ul><div class="n-acoes"><button type="button" class="btn solid" data-fecha="">Fechar</button></div>`);
}
async function acgDispensar(l){
  const r = await NRO.perguntar({ titulo:l.length > 1 ? `Dispensar ${l.length} pessoas?` : `Dispensar ${l[0].nome}?`, texto:'Sem cobrança e sem bloqueio nesta rodada.', botao:'Dispensar', campoTexto:'Motivo' }); if (!r) return;
  acgFeito(null, 'acomp_excecao_salvar', { p:{ ferramenta:acg.f, referencia:acg.ref, registros:l.map(p => p.registro), tipo:'dispensa', motivo:r.texto } }, { certo:l.length > 1 ? `${l.length} pessoas dispensadas.` : 'Pessoa dispensada.' });
}
async function acgLembrar(bt, reg){
  if (!reg && !await NRO.perguntar({ titulo:'Enviar lembrete a todos os pendentes?', texto:acg.d.ferramenta.emails ? 'Vai por e-mail e no portal.' : 'Vai só no portal: os e-mails desta ferramenta estão desligados.', botao:'Enviar lembrete' })) return;
  const f = acg.f, c = { certo:acgAvisados };
  if (f === 'pcm' || f === 'perma') return acgFeito(bt, 'acomp_rodada_acao', { p:{ id:acg.d.rodada.id, acao:'lembrar', registro:reg || null } }, c);
  return acgFeito(bt, 'acomp_lembrar_agora', { p:{ ferramenta:f, referencia:acg.ref, registro:reg || null } }, c);
}
/* quantos, em partes: em dia, com atraso, dispensados e o que falta */
function acgNumeros(l, enviadoComo = 'Enviados'){
  const n = (...s) => l.filter(p => s.includes(p.situacao)).length, env = n('enviado', 'em_dia'), atr = n('atrasado'), fora = n('dispensado', 'ausente'), venc = n('vencido', 'nao_enviou'), pend = n('pendente', 'agendada');
  return UI.metricas([[env + atr, enviadoComo, { un:`de ${l.length}`, peHtml:UI.partes([[env, 'ok', 'em dia'], [atr, 'atencao', 'com atraso'], [fora, 'fraco', 'dispensados ou ausentes'], [venc, 'erro', 'fora do prazo'], [pend, 'falta', 'pendentes']]) }], [pend, 'Pendentes'], [venc, 'Fora do prazo'], [fora, 'Dispensados ou ausentes']]);
}

/* quantos responderam no prazo, rodada a rodada, contra a mediana das encerradas */
function acgRodadas(d){
  const l = [d.rodada, ...d.passadas].filter((x, i, a) => x && x.estado !== 'cancelada' && !x.espontanea && a.findIndex(y => y?.id === x.id) === i).sort((a, b) => a.referencia < b.referencia ? -1 : 1).slice(-12); if (l.length < 2) return '';
  return `<div class="n-widgets acp-w">${UI.widget({ tam:'w12', id:'acg-rodadas', titulo:'Respostas no prazo, por rodada', corpoHtml:acpEvolucao(l.map(x => { const t = x.total - x.dispensados, n = x.enviados - x.atrasados; return { rotulo:acpMes(x.titulo), longo:x.titulo, valor:t > 0 ? Math.round(n / t * 100) : null, aberta:x.estado === 'aberta', dica:`${t > 0 ? Math.round(n / t * 100) : 0}%, ${n} de ${t}${x.estado === 'aberta' ? ', em andamento' : ''}` }; }), { titulo:'Respostas no prazo', un:'%', ate:100 }) })}</div>`;
}

/* ---------- ativar, desativar e configurar ---------- */
async function acgLigar(bt){
  const { f, d } = acg, a = d.ferramenta.ativa, T = { pcm:'A primeira rodada abre depois da próxima reunião geral realizada.', perma:'Agende a rodada depois de ativar.', reporte:'Volta a cobrar as lideranças nesta semana, com aviso no portal.', recadastro:'Volta a cobrar quem está pendente.', inventario:'Volta a repetir as campanhas no período definido.' };
  if (!await NRO.perguntar({ titulo:`${a ? 'Desativar' : 'Ativar'} ${d.ferramenta.nome}?`, texto:a ? 'Para os avisos, a cobrança e o bloqueio. A ferramenta continua aberta à equipe.' : T[f], botao:a ? 'Desativar' : 'Ativar', perigo:a })) return;
  acgFeito(bt, 'acomp_configurar', { p:{ ferramenta:f, ativa:!a } }, { certo:`Ferramenta ${a ? 'inativa' : 'ativa'}.` });
}
const acgDiaHora = (id, rotulo, dia, hora, op = {}) => `<div class="acg-par"><div>${UI.campo({ id, rotulo, opcoes:[...(op.vazio ? [['', op.vazio]] : []), ...ACG_DIAS.map((x, i) => [i, x])], valor:dia ?? '', info:op.info })}</div><div>${UI.campo({ id:id + '-h', rotulo:'Horário', tipo:'time', valor:String(hora || op.hora || '').slice(0, 5) })}</div></div>`;
const acgBloqueia = v => `<label class="check pes-check"><input type="checkbox" id="cf-bloqueia"${v ? ' checked' : ''}><span>Exigir antes das outras telas quando o prazo terminar</span></label>`;
function acgConfigurar(){
  const { f, d } = acg, c = d.ferramenta.cfg || {}, v = id => $('#' + id).value, manda = p => ({ p:{ ferramenta:f, ...p } });
  if (f === 'reporte'){
    const r = d.config;
    return pesForma({ titulo:'Configurar reporte', tamanho:'media', corpoHtml:acgDiaHora('cf-abre', 'Início do período', r.dia_abre, r.hora_abre) + acgDiaHora('cf-prazo', 'Prazo', r.dia_prazo, r.hora_prazo)
        + acgDiaHora('cf-fecha', 'Fim do período', r.dia_fecha, r.hora_fecha, { vazio:'Sem fim', hora:'23:59', info:'Entre o prazo e o fim, o envio sai como atrasado. Depois do fim, não é mais aceito.' }) + acgDiaHora('cf-reuniao', 'Reunião da gerência', r.dia_reuniao, r.hora_reuniao)
        + `<div class="acg-par"><div>${UI.campo({ id:'cf-susp', rotulo:'Suspenso de', tipo:'date', valor:r.suspenso_desde || '', opcional:true, info:'Para uma semana só, use a lista de semanas.' })}</div><div>${UI.campo({ id:'cf-susp-ate', rotulo:'Até', tipo:'date', valor:r.suspenso_ate || '', opcional:true })}</div></div>` + acgBloqueia(d.ferramenta.bloqueia),
      enviar:async (_, bt) => { const a = await pesFazer(bt, 'reporte_configurar', { p:{ dia_abre:+v('cf-abre'), hora_abre:v('cf-abre-h'), dia_prazo:+v('cf-prazo'), hora_prazo:v('cf-prazo-h'), dia_fecha:v('cf-fecha') === '' ? null : +v('cf-fecha'), hora_fecha:v('cf-fecha') === '' ? null : v('cf-fecha-h'), dia_reuniao:+v('cf-reuniao'), hora_reuniao:v('cf-reuniao-h'), suspenso_desde:v('cf-susp') || null, suspenso_ate:v('cf-susp') ? v('cf-susp-ate') || null : null } }, { campos:{ prazo:'cf-prazo', suspenso_ate:'cf-susp-ate' } });
        if (!a.ok) return false; return (await acgFeito(bt, 'acomp_configurar', manda({ bloqueia:$('#cf-bloqueia').checked }), { certo:'Reporte configurado.' })).ok; } });
  }
  const pesq = f === 'pcm' || f === 'perma';
  return pesForma({ titulo:f === 'inventario' ? 'Repetição do inventário' : `Configurar ${d.ferramenta.nome}`, corpoHtml:pesq
      ? `<div class="acg-par"><div>${UI.campo({ id:'cf-abre', rotulo:'Abre às', tipo:'time', valor:c.hora_abre || '08:00', info:f === 'pcm' ? 'Na segunda-feira depois da reunião geral.' : 'No dia útil depois do fim do período.' })}</div></div>` + acgDiaHora('cf-prazo', 'Prazo na semana', c.dia_prazo ?? 4, c.hora_prazo || '23:59')
        + `<div class="acg-par"><div>${UI.campo({ id:'cf-fecha', rotulo:'Dias aceitos após o prazo', tipo:'number', valor:c.dias_fecha ?? 9, extra:{ min:0, max:60 } })}</div><div>${UI.campo({ id:'cf-minimo', rotulo:'Mínimo de respostas', tipo:'number', valor:c.minimo ?? (f === 'pcm' ? 3 : 10), info:'Abaixo disso, o resultado não aparece. Protege quem respondeu.', extra:{ min:f === 'pcm' ? 3 : 10, max:50 } })}</div></div>`
        + (f === 'pcm' ? UI.campo({ id:'cf-sem', rotulo:'Mês sem reunião geral', opcoes:[['primeira_segunda', 'Abrir na primeira segunda do mês seguinte'], ['pular', 'Não abrir']], valor:c.sem_reuniao }) : '') + acgBloqueia(d.ferramenta.bloqueia)
      : UI.campo({ id:'cf-periodo', rotulo:f === 'recadastro' ? 'Recadastro de cada pessoa' : 'Nova campanha', opcoes:[['', 'Só por campanha'], ...[3, 6, 12, 18, 24].map(n => [n, `A cada ${n} meses`])], valor:c.periodo_meses ?? '', info:f === 'recadastro' ? 'Conta do último recadastro ou, sem ele, da entrada na equipe.' : 'Conta do fim da última campanha.' })
        + (f === 'recadastro' ? UI.campo({ id:'cf-dias', rotulo:'Prazo, em dias', tipo:'number', valor:c.prazo_dias ?? 14, extra:{ min:1, max:90 } }) + acgBloqueia(d.ferramenta.bloqueia) : ''),
    enviar:async (_, bt) => (await acgFeito(bt, 'acomp_configurar', manda(pesq ? { bloqueia:$('#cf-bloqueia').checked, cfg:{ hora_abre:v('cf-abre'), dia_prazo:+v('cf-prazo'), hora_prazo:v('cf-prazo-h'), dias_fecha:+v('cf-fecha'), minimo:+v('cf-minimo'), ...(f === 'pcm' ? { sem_reuniao:v('cf-sem') } : {}) } }
      : { ...(f === 'recadastro' ? { bloqueia:$('#cf-bloqueia').checked } : {}), cfg:{ periodo_meses:v('cf-periodo') ? +v('cf-periodo') : null, ...(f === 'recadastro' ? { prazo_dias:+v('cf-dias') } : {}) } }), { certo:'Configuração salva.', campos:{ minimo:'cf-minimo', dias_fecha:'cf-fecha', prazo_dias:'cf-dias', periodo_meses:'cf-periodo', dia_prazo:'cf-prazo' } })).ok });
}

/* ---------- os e-mails automáticos ----------
   Os modelos vivem em supabase/functions/notificar-email/acompanhamento.ts;
   as amostras, em mailer/acompanhamento/, saem de lá. O envio nasce
   desligado e só liga com a ferramenta ativa. O inventário usa os e-mails
   do patrimônio. */
const ACG_EMAIL = { abertura:'Abertura', lembrete:'Lembrete', ultimo_dia:'Último dia', atraso:'Prazo encerrado', prazo:'Prazo próprio', resultado:'Resultado' };
const ACG_EMAILS = {
  reporte:{ abertura:'No início do período, a quem tem liderados', ultimo_dia:'Às 8h do dia do prazo, a quem falta enviar', atraso:'Às 8h do dia seguinte ao prazo, a quem falta enviar', prazo:'Ao reagendar uma pessoa ou enviar o link separado', lembrete:'Ao lembrar os pendentes antes do dia do prazo' },
  pcm:{ abertura:'Quando a rodada abre, a toda a equipe', ultimo_dia:'Às 8h do dia do prazo, a quem falta responder', atraso:'Às 8h do dia seguinte ao prazo, a quem falta responder', resultado:'Quando a rodada encerra, a quem lidera e tem respostas suficientes', prazo:'Ao reagendar uma pessoa ou enviar o link separado', lembrete:'Ao lembrar os pendentes antes do dia do prazo' },
  perma:{ abertura:'Quando a rodada abre, a toda a equipe', ultimo_dia:'Às 8h do dia do prazo, a quem falta responder', atraso:'Às 8h do dia seguinte ao prazo, a quem falta responder', resultado:'Quando a rodada encerra, a toda a equipe', prazo:'Ao reagendar uma pessoa ou enviar o link separado', lembrete:'Ao lembrar os pendentes antes do dia do prazo' },
  recadastro:{ abertura:'Quando a campanha começa ou chega a vez da pessoa', prazo:'Ao reagendar uma pessoa ou enviar o link separado', lembrete:'Ao lembrar os pendentes antes do dia do prazo', ultimo_dia:'Ao lembrar os pendentes no dia do prazo', atraso:'Ao lembrar os pendentes depois do prazo' } };
function acgEmails(d){
  const f = acg.f, m = ACG_EMAILS[f], on = d.ferramenta.emails, e = d.emails || {}; if (!m) return '';
  const saiu = e.enviados ? `${e.enviados} ${e.enviados === 1 ? 'enviado' : 'enviados'} nos últimos 30 dias${e.falhas ? `, ${e.falhas} com falha` : ''}.` : '';
  return UI.secao({ id:'acg-emails', titulo:'E-mails automáticos', info:'O aviso no portal e no celular sai com a ferramenta ativa. O e-mail depende também desta chave.',
    acaoHtml:UI.estado(on ? 'aprovado' : 'cancelado', on ? 'Ligados' : 'Desligados'),
    corpoHtml:`<div class="acg-emails-topo"><p class="n-ajuda">${on ? esc(saiu || 'Nenhum enviado ainda.') : d.ferramenta.ativa ? 'Só o aviso no portal e no celular.' : 'Ative a ferramenta para ligar o envio.'}</p><button type="button" class="btn ghost" onclick="acgEmailsLigar(this)"${!on && !d.ferramenta.ativa ? ' disabled' : ''}>${on ? 'Desligar e-mails' : 'Ligar e-mails'}</button></div>`
      + UI.lista(Object.entries(m).map(([k, quando]) => UI.item({ iconeHtml:UI.quadro('email', { tom:ACP_COR[ACP_FERR[f][0]] || UI.tomDe(ACP_FERR[f][0]) }), titulo:ACG_EMAIL[k], detalhe:quando, fimHtml:`<button type="button" class="btn ghost mini" aria-label="Ver o e-mail ${esc(ACG_EMAIL[k])}" onclick="acgEmailVer('${k}')">Ver</button>` }))) });
}
function acgEmailsIr(){ const s = document.getElementById('acg-emails'); if (!s) return; s.scrollIntoView({ block:'start' }); s.querySelector('button.btn:not([disabled])')?.focus({ preventScroll:true }); }
async function acgEmailsLigar(bt){
  const { f, d } = acg, on = d.ferramenta.emails;
  if (!await NRO.perguntar(on ? { titulo:`Desligar os e-mails de ${d.ferramenta.nome}?`, texto:'Os avisos continuam no portal e no celular.', botao:'Desligar e-mails' }
    : { titulo:`Ligar os e-mails de ${d.ferramenta.nome}?`, texto:'Valem do próximo aviso em diante. O que já passou não é enviado.', botao:'Ligar e-mails' })) return;
  acgFeito(bt, 'acomp_configurar', { p:{ ferramenta:f, emails:!on } }, { certo:on ? 'E-mails desligados.' : 'E-mails ligados.' });
}
/* a amostra vai por srcdoc e sem script: os links dela não saem da janela */
async function acgEmailVer(k){
  const f = acg.f, le = (n, como) => fetch(`mailer/acompanhamento/${n}?v=${CARIMBO}`).then(r => { if (!r.ok) throw new Error(r.status); return r[como](); });
  let html, assuntos; try { [html, assuntos] = await Promise.all([le(`${f}-${k}.html`, 'text'), le('assuntos.json', 'json')]); } catch(e){ return toast('Não foi possível carregar a amostra. Confira a conexão.'); }
  const j = NRO.janela(`<h3>${esc(ACG_EMAIL[k])}</h3><p>${esc(assuntos[f][k])}</p><div class="acg-email"><iframe title="Amostra do e-mail ${esc(ACG_EMAIL[k])}" sandbox="allow-same-origin" tabindex="-1"></iframe></div>
    <div class="n-acoes"><button type="button" class="btn ghost" data-fecha="">Fechar</button><button type="button" class="btn solid" id="acg-email-teste">Enviar exemplo para mim</button></div>`, { tamanho:'grande' });
  const q = document.querySelector('.acg-email iframe');
  q.onload = () => { try { q.style.height = `${q.contentDocument.documentElement.scrollHeight}px`; } catch(e){} };
  q.srcdoc = html;
  document.getElementById('acg-email-teste').onclick = e => pesFazer(e.currentTarget, 'acomp_email_teste', { p_ferramenta:f, p_tipo:k }, { certo:'Exemplo enviado para o seu e-mail.' });
  return j;
}

/* ============================================================
   CADA FERRAMENTA
   ============================================================ */
const acgTopo = (titulo, estado, guia, acoes) => `<div class="acg-topo"><div><h2>${esc(titulo)}</h2>${estado}<p class="n-ajuda">${esc(guia)}</p></div><div class="acg-atos">${acoes.filter(Boolean).join('')}</div></div>`;
const acgBt = (texto, onclick, classe = 'ghost') => `<button type="button" class="btn ${classe} mini" onclick="${esc(onclick)}">${esc(texto)}</button>`;
const acgSeletor = (l, atual) => l.length > 1 ? `<div class="acp-barra">${UI.campo({ id:'acg-ref', rotulo:'Mostrar', opcoes:l, valor:atual, extra:{ onchange:"location.hash='#/acompanhamento/gestao/' + acg.f + '/' + encodeURIComponent(this.value)" } })}</div>` : '';
const ACG_TELA = {
  pcm:d => acgTelaRodada(d), perma:d => acgTelaRodada(d),
  reporte(d){
    /* inativa, a semana segue aberta a quem quiser enviar: a lista mostra só quem enviou */
    const livre = !d.ferramenta.ativa && !d.ciclo?.fechado, vieram = d.pessoas?.filter(p => p.enviado_em) || [];
    const c = d.ciclo, sem = d.semanas.find(s => s.semana === c?.semana), passadas = d.semanas.filter(s => s.enviados != null || s.semana === d.semana), fut = d.semanas.filter(s => new Date(s.semana + 'T12:00') > Date.now() - 6 * 864e5);
    return acgSeletor(passadas.slice().reverse().map(s => [s.semana, acgSemana(s.semana)]), d.semana)
      + (c ? `<section class="n-secao">${acgTopo(`Semana de ${acgSemana(c.semana)}`, d.suspensa && !livre ? acpSit('suspensa') : '', d.suspensa ? livre ? 'Envio livre.' : 'Sem cobrança nesta semana.' : `Início ${acpQuando(c.abre_em || sem?.abre_em)}. Prazo ${acpQuando(c.prazo)}.${c.fecha_em ? ` Fim ${acpQuando(c.fecha_em)}.` : ''}`, [!d.suspensa && d.pessoas.some(p => ['pendente', 'vencido'].includes(p.situacao)) && acgBt('Lembrar pendentes', 'acgLembrar(this)'), acgFutura(c.semana) && acgBt('Mudar a semana', `acgSemanaMudar('${c.semana}')`)])}</section>`
        + (d.suspensa ? vieram.length ? acgPessoas(vieram, { ref:c.semana, id:'acg-reporte', atos:false, conta:['liderança', 'lideranças'] }) : '' : acgNumeros(d.pessoas) + (d.semanasHtml ? `<div class="n-widgets acp-w">${d.semanasHtml}</div>` : '') + acgPessoas(d.pessoas, { ref:c.semana, id:'acg-reporte', conta:['liderança', 'lideranças'], colunas:[{ chave:'lid', nome:'Liderados', num:true, valor:p => p.liderados, cel:'nao' }] })) : '')
      + UI.secao({ id:'acg-semanas', solta:true, titulo:'Semanas', corpoHtml:UI.tabela({ id:'acg-semanas', rotulo:'Semanas do reporte', linhas:fut, chave:s => s.semana, conta:['semana', 'semanas'], porVez:14, colunas:[
          { chave:'semana', nome:'Semana', valor:s => s.semana, html:s => `${esc(acgSemana(s.semana))}${s.propria ? ` <span class="n-tag">Alterada</span>` : ''}${s.motivo ? UI.info(s.motivo, 'Motivo') : ''}` },
          { chave:'ativa', nome:'Reporte', cel:'fim', valor:s => acgSemEstado(s, d)[1], html:s => UI.estado(...acgSemEstado(s, d)) },
          { chave:'abre', nome:'Início', valor:s => s.abre_em, html:s => s.ativa ? esc(acpQuando(s.abre_em)) : '', cel:'nao' }, { chave:'prazo', nome:'Prazo', valor:s => s.prazo, html:s => s.ativa ? esc(acpQuando(s.prazo)) : '' }, { chave:'fecha', nome:'Fim', valor:s => s.fecha_em, html:s => s.ativa ? esc(s.fecha_em ? acpQuando(s.fecha_em) : 'Sem fim') : '', cel:'nao' }],
        acoes:s => [{ texto:s.ativa ? 'Desativar na semana' : 'Ativar na semana', icone:s.ativa ? 'pausar' : 'reproduzir', fazer:() => acgSemanaLigar(s) }, { texto:'Mudar horários', icone:'relogio', fazer:() => acgSemanaMudar(s.semana) },
          s.propria && { texto:'Voltar ao padrão', icone:'desfazer', fazer:() => acgFeito(null, 'reporte_semana_salvar', { p:{ semana:s.semana, padrao:true } }, { certo:'Semana de volta ao padrão.' }) }].filter(Boolean) }) });
  },
  recadastro(d){
    const c = d.campanha, per = d.ferramenta.cfg?.periodo_meses, camps = d.campanhas, est = x => x.termina_em && new Date(x.termina_em) < Date.now() ? 'encerrada' : x.ativa ? 'aberta' : x.comeca_em ? 'agendada' : 'encerrada';
    return `<section class="n-secao">${acgTopo(c && !c.periodica ? c.titulo : 'Recadastro periódico', c && !c.periodica ? UI.estado(...ACG_ESTADO[est(c)]) : '', [per ? `Cada pessoa, a cada ${per} meses.` : 'Sem repetição: só por campanha.', c && !c.periodica && c.prazo ? `Prazo ${acpQuando(c.prazo)}.` : ''].filter(Boolean).join(' '),
        [d.pessoas.some(p => ['pendente', 'vencido'].includes(p.situacao)) && acgBt('Lembrar pendentes', 'acgLembrar(this)'), c && !c.periodica && est(c) !== 'encerrada' && acgBt('Reagendar', `acgCampanha('${esc(c.id)}')`), c && !c.periodica && est(c) === 'aberta' && acgBt('Encerrar', `acgCampanhaFim('${esc(c.id)}')`)])}</section>`
      + acgNumeros(d.pessoas, 'Em dia') + acgPessoas(d.pessoas, { ref:c?.id || 'periodico', id:'acg-recadastro', colunas:[{ chave:'ing', nome:'Na equipe desde', valor:p => p.ingresso, html:p => esc(UI.dataCurta(p.ingresso)), cel:'nao' }] })
      + (camps.length ? UI.secao({ titulo:'Campanhas', corpoHtml:UI.lista(camps.map(x => UI.item({ titulo:x.titulo, detalhe:[x.comeca_em && !x.ativa ? `começa ${acpQuando(x.comeca_em)}` : x.ativada_em ? `aberta em ${acpDia(x.ativada_em)}` : '', `${x.concluidos} ${x.concluidos === 1 ? 'recadastro' : 'recadastros'}`].filter(Boolean).join(', '),
          fimHtml:UI.estado(...ACG_ESTADO[est(x)]) + (est(x) !== 'encerrada' ? acgBt('Reagendar', `acgCampanha('${esc(x.id)}')`) : '') }))) }) : '');
  },
  inventario(d){
    if (!d.campanhas.length) return UI.vazio({ titulo:'Nenhuma campanha de inventário.', acaoHtml:'<a class="btn ghost" href="#/patrimonio/inventario">Ver patrimônio</a>' });
    return d.campanhas.map(c => { const viva = ['aberta', 'agendada'].includes(c.estado);
      return `<section class="n-secao">${acgTopo(c.titulo, UI.estado(...ACG_ESTADO[c.estado]), `${acpDia(c.inicia_em)} a ${acpDia(c.termina_em)}. ${c.conferidos} de ${c.total} bens conferidos.`, viva ? [c.estado === 'aberta' && acgBt('Lembrar pendentes', `acgInventario('lembrar', '${c.id}')`), c.estado === 'agendada' && acgBt('Abrir agora', `acgInventario('abrir', '${c.id}')`), acgBt('Reagendar', `acgInventarioDatas('${c.id}')`), acgBt(c.estado === 'agendada' ? 'Cancelar' : 'Encerrar', `acgInventario('encerrar', '${c.id}')`)] : [])}
        ${viva || c === d.campanhas[0] ? UI.lista(c.pessoas.map(p => UI.item({ iconeHtml:pesRetrato(p), titulo:p.nome, detalhe:`${p.conferidos} de ${p.total} ${p.total === 1 ? 'bem' : 'bens'}`, fimHtml:acpSit(p.situacao) + (viva && p.situacao !== 'enviado' && c.estado === 'aberta' ? acgBt('Lembrar', `acgInventario('lembrar', '${c.id}', ${p.registro})`) : '') }))) : ''}</section>`; }).join('');
  }
};
const acgSemana = s => { const a = UI.data(s), b = new Date(a); b.setDate(b.getDate() + 6); return `${UI.dataCurta(a)} a ${UI.dataCurta(b)}`; };
/* com a ferramenta inativa, a semana só passa a valer quando alguém ativar */
const acgSemEstado = (s, d) => !s.ativa ? ['cancelado', 'Inativo'] : d.ferramenta.ativa ? ['aprovado', 'Ativo'] : ['rascunho', 'Ao ativar'];
const acgFutura = s => { const f = UI.data(s); f.setDate(f.getDate() + 7); return f > Date.now(); };
function acgTelaRodada(d){
  const r = d.rodada, ag = d.agendadas, todas = [r?.estado === 'aberta' && r, ...d.passadas].filter(Boolean), viva = r?.estado === 'aberta', livre = !!r?.espontanea;
  return (ag.length ? UI.secao({ id:'acg-agendadas', titulo:'Agendadas', corpoHtml:UI.lista(ag.map(x => UI.item({ titulo:x.titulo, detalhe:`abre ${acpQuando(x.abre_em)}, prazo ${acpQuando(x.prazo)}`, quebra:true, fimHtml:acgBt('Reagendar', `acgRodada('${x.id}')`) + acgBt('Abrir agora', `acgRodadaAcao('${x.id}', 'abrir')`) + acgBt('Cancelar', `acgRodadaAcao('${x.id}', 'cancelar')`) }))) }) : '')
    + (r ? acgSeletor(todas.map(x => [x.id, `${x.titulo}${x.estado === 'aberta' ? ', aberta' : x.estado === 'cancelada' ? ', cancelada' : ''}`]), r.id)
      + `<section class="n-secao">${acgTopo(r.titulo, UI.estado(...ACG_ESTADO[r.estado]), `Aberta em ${acpQuando(r.aberta_em || r.abre_em)}. Prazo ${acpQuando(r.prazo)}. ${viva ? 'Aceita' : 'Aceitou'} respostas até ${acpQuando(r.estado === 'encerrada' ? r.encerrada_em || r.fecha_em : r.fecha_em)}.`,
          viva ? [!livre && acgBt('Lembrar pendentes', 'acgLembrar(this)'), !livre && acgBt('Reagendar', `acgRodada('${r.id}')`), acgBt('Encerrar', `acgRodadaAcao('${r.id}', 'encerrar')`), acgBt('Cancelar', `acgRodadaAcao('${r.id}', 'cancelar')`)] : [])}</section>`
      + (r.estado === 'cancelada' ? '' : (livre ? '' : acgNumeros(d.pessoas)) + acgRodadas(d) + acgPessoas(d.pessoas, { ref:r.id, id:'acg-' + acg.f, atos:viva && !livre }))
      : ag.length ? '' : UI.vazio({ titulo:'Nenhuma rodada.' }));
}
function acgRodada(id){
  const f = acg.f, r = id && [acg.d.rodada, ...acg.d.agendadas].find(x => x?.id === id), aberta = r?.estado === 'aberta';
  pesForma({ titulo:r ? `Reagendar ${r.titulo}` : 'Agendar rodada', botao:r ? 'Reagendar' : 'Agendar rodada', info:aberta ? 'Vale para todos, menos quem tem prazo próprio.' : '',
    corpoHtml:UI.campo({ id:'rd-tit', rotulo:'Título', valor:r?.titulo || '', opcional:!r, exemplo:f === 'pcm' ? 'Janeiro de 2027' : '2026/2', extra:{ maxlength:80 } }) + acgPar('rd-abre', 'Abre em', r?.abre_em, '08:00', { trava:aberta }) + acgPar('rd-prazo', 'Prazo', r?.prazo, '23:59', { opcional:!r, info:r ? '' : 'Em branco, vale o prazo da configuração.' }) + acgPar('rd-fecha', 'Aceita respostas até', r?.fecha_em, '23:59', { opcional:!r }),
    enviar:async (_, bt) => (await acgFeito(bt, 'acomp_rodada_salvar', { p:{ ...(r ? { id:r.id } : { ferramenta:f }), titulo:$('#rd-tit').value, abre_em:acgLer('rd-abre'), prazo:acgLer('rd-prazo'), fecha_em:acgLer('rd-fecha') } }, { certo:r ? 'Rodada reagendada.' : 'Rodada agendada.', campos:{ prazo:'rd-prazo', abre_em:'rd-abre', referencia:'rd-abre' } })).ok });
}
async function acgRodadaAcao(id, acao){
  const r = [acg.d.rodada, ...acg.d.agendadas].find(x => x?.id === id), T = { abrir:['Abrir agora?', 'Todos recebem o aviso.', 'Abrir rodada', 'Rodada aberta.'], encerrar:['Encerrar a rodada?', 'Ninguém mais responde, e o resultado é publicado.', 'Encerrar rodada', 'Rodada encerrada.'], cancelar:['Cancelar a rodada?', r.estado === 'aberta' ? 'As respostas já enviadas são excluídas.' : '', 'Cancelar rodada', 'Rodada cancelada.'] }[acao];
  if (await NRO.perguntar({ titulo:T[0], texto:T[1], botao:T[2], cancelar:'Voltar', perigo:acao === 'cancelar' })) acgFeito(null, 'acomp_rodada_acao', { p:{ id, acao } }, { certo:T[3] });
}

/* ---------- as semanas do reporte ---------- */
async function acgSemanaLigar(s){
  const r = s.ativa ? await NRO.perguntar({ titulo:`Desativar o reporte na semana de ${acgSemana(s.semana)}?`, texto:'Sem aviso e sem cobrança.', botao:'Desativar', campoTexto:'Motivo' }) : true; if (!r) return;
  acgFeito(null, 'reporte_semana_salvar', { p:{ semana:s.semana, ativa:!s.ativa, motivo:r.texto || null } }, { certo:s.ativa ? 'Semana inativa.' : 'Semana ativa.' });
}
function acgSemanaMudar(semana){
  const s = acg.d.semanas.find(x => x.semana === semana);
  pesForma({ titulo:`Semana de ${acgSemana(semana)}`, corpoHtml:acgPar('sm-abre', 'Início do período', s.abre_em, '00:00') + acgPar('sm-prazo', 'Prazo', s.prazo) + acgPar('sm-fecha', 'Fim do período', s.fecha_em, '23:59', { opcional:true, info:'Em branco, aceita envio atrasado sem limite.' }) + UI.campo({ id:'sm-motivo', rotulo:'Motivo', opcional:true, valor:s.motivo || '', exemplo:'Feriado na quinta' }),
    enviar:async (_, bt) => (await acgFeito(bt, 'reporte_semana_salvar', { p:{ semana, ativa:s.ativa, abre_em:acgLer('sm-abre'), prazo:acgLer('sm-prazo'), fecha_em:acgLer('sm-fecha'), motivo:$('#sm-motivo').value } }, { certo:'Semana alterada.', campos:{ prazo:'sm-prazo', fecha_em:'sm-fecha' } })).ok });
}
/* ---------- campanhas de recadastro e de inventário ---------- */
function acgCampanha(id){
  const c = id && [acg.d.campanha, ...acg.d.campanhas].find(x => x?.id === id), termos = acg.d.termos || [];
  pesForma({ titulo:c ? `Reagendar ${c.titulo}` : 'Nova campanha', botao:c ? 'Reagendar' : 'Salvar campanha', guia:c ? '' : 'Todos da equipe conferem os dados.', corpoHtml:UI.campo({ id:'rc-tit', rotulo:'Título', valor:c?.titulo || '', exemplo:'Recadastro 2027/1', extra:{ maxlength:120 } })
      + acgPar('rc-de', 'Começa em', c?.comeca_em, '08:00', { opcional:true, trava:c?.ativa, info:'Em branco, começa agora.' }) + acgPar('rc-prazo', 'Prazo', c?.prazo, '23:59', { opcional:true }) + acgPar('rc-fim', 'Termina em', c?.termina_em, '23:59', { opcional:true, info:'Depois do fim, ninguém mais é cobrado.' })
      + (termos.length ? UI.campo({ id:'rc-termo', rotulo:'Termo para assinar', opcoes:[['', 'Nenhum'], ...termos.map(t => [t.id, t.titulo || t.id])], valor:c?.termo || '' }) : ''),
    enviar:async (_, bt) => (await acgFeito(bt, 'recadastro_campanha_salvar', { p:{ ...(c ? { id:c.id } : {}), titulo:$('#rc-tit').value, comeca_em:acgLer('rc-de'), prazo:acgLer('rc-prazo'), termina_em:acgLer('rc-fim'), ...($('#rc-termo') ? { termo:$('#rc-termo').value || null } : {}) } }, { certo:c ? 'Campanha reagendada.' : 'Campanha salva.', campos:{ titulo:'rc-tit', prazo:'rc-prazo', termina_em:'rc-fim' } })).ok });
}
async function acgCampanhaFim(id){
  const c = [acg.d.campanha, ...acg.d.campanhas].find(x => x?.id === id);
  if (await NRO.perguntar({ titulo:`Encerrar ${c.titulo}?`, texto:'Quem está pendente deixa de ser cobrado.', botao:'Encerrar campanha' })) acgFeito(null, 'recadastro_campanha_salvar', { p:{ id, titulo:c.titulo, prazo:null, termina_em:new Date(Date.now() + 1000).toISOString() } }, { certo:'Campanha encerrada.' });
}
async function acgInventario(acao, id, registro){
  const T = { encerrar:['Encerrar a campanha?', 'Os bens que faltam ficam sem conferência.', 'Encerrar campanha', 'Campanha encerrada.'], abrir:['Abrir a campanha agora?', 'Todos os responsáveis recebem o aviso.', 'Abrir campanha', 'Campanha aberta.'], lembrar:['Enviar lembrete aos pendentes?', 'Vai por e-mail e no portal.', 'Enviar lembrete', acgAvisados] }[acao];
  if (registro || await NRO.perguntar({ titulo:T[0], texto:T[1], botao:T[2] })) acgFeito(null, 'inventario_acao', { p:{ id, acao, registro:registro || null } }, { certo:T[3] });
}
function acgInventarioDatas(id){
  const c = acg.d.campanhas.find(x => x.id === id);
  pesForma({ titulo:`Reagendar ${c.titulo}`, botao:'Reagendar', corpoHtml:`<div class="acg-par"><div>${UI.campo({ id:'iv-de', rotulo:'Começa em', tipo:'date', valor:c.inicia_em, extra:c.estado === 'aberta' ? { disabled:true } : {} })}</div><div>${UI.campo({ id:'iv-ate', rotulo:'Termina em', tipo:'date', valor:c.termina_em })}</div></div>`,
    enviar:async (_, bt) => (await acgFeito(bt, 'inventario_acao', { p:{ id, acao:'reagendar', inicia_em:$('#iv-de').value, termina_em:$('#iv-ate').value } }, { certo:'Campanha reagendada.', campos:{ termina_em:'iv-ate' } })).ok });
}
