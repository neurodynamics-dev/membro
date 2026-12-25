/* ============================================================
   SERVIÇOS — solicitações ao Depto de Pessoal
   ============================================================ */
/* A declaração de vínculo e os eventos (mod-documentos, v25), o cofre
   (mod-cofre, v27) e o aproveitamento de AACC (mod-aproveitamento, 2.20.0)
   moram em módulos: descem na primeira visita, como qualquer outro
   espaço. */
const SERVICOS_MODULO = {
  reporte:        ['reporte',        'pageReporte'],
  declaracao:     ['documentos',     'pageDeclaracao'],
  eventos:        ['documentos',     'pageEventosExt'],
  cofre:          ['cofre',          'pageCofre'],
  aproveitamento: ['aproveitamento', 'pageAproveitamento'],
  dados:          ['cadastro',       'pageDados'],
  recadastro:     ['cadastro',       'pageRecadastro'],
  termo:          ['termo',          'pageTermo'],
  biometria:      ['biometria',      'pageBiometria'],
  feed:           ['feed',           'pageFeed'],
  newsletter:     ['feed',           'pageNewsletter'],
  indicar:        ['indicar',        'pageIndicar']
};
async function pageServicos(sub, sub2){
  if (sub === 'pedidos') return pagePedidos();
  if (sub === 'newsletter' && !(tenhoPapel('lideranca') || state.feedEditor)){ location.hash = '#/'; return; }
  const mod = SERVICOS_MODULO[sub];
  if (mod){
    if (typeof window[mod[1]] !== 'function'){
      $('#main').innerHTML = `<div class="carregando"><span class="spin"></span> Carregando…</div>`;
      try { await carregarModulo(mod[0]); }
      catch(e){
        $('#main').innerHTML = cabecalho({ titulo:'Não carregou', lead:`Esta parte do portal não pôde ser carregada (${esc(e.message)}). Verifique a conexão e recarregue a página.` });
        return;
      }
    }
    return window[mod[1]](sub2);
  }
  /* 2.19.2: a solicitação de acesso começa pela escolha do tipo; o acesso ao LABBIO tem pedido próprio */
  if (sub === 'acesso' && sub2 !== 'geral') return escolherAcesso();
  if (sub) return formServico(sub);
  const semReg = !state.perfil.registro;
  $('#main').innerHTML = cabecalho({ espaco:'Serviços', titulo:'Pedidos e documentos',
      lead:'Acompanhamento dos pedidos em <a href="#/servicos/pedidos" style="border-bottom:1px solid var(--line2)">Meus pedidos</a>.' }) + `
    ${semReg ? `<div class="aviso-box warn">Conta sem vínculo com um registro de membro: solicitações bloqueadas.
      A ouvidoria continua disponível.</div>` : ''}
    <h2 class="srv-bloco">Documentos e acessos</h2>
    <div class="srv-grid">
      <a class="srv agora" href="#/servicos/declaracao">
        <span class="lb">${ic('selo')} Emissão imediata</span>
        <h3>Declaração de vínculo</h3>
        <p>Dados da ficha, treinamentos concluídos e eventos.</p>
        <span class="go">Emitir →</span>
      </a>
      <a class="srv agora" href="#/servicos/eventos/novo">
        <span class="lb">${ic('evento')} Representando a equipe</span>
        <h3>Registrar evento</h3>
        <p>Congresso, feira ou palestra em que a equipe esteve. Gera a declaração de participação.</p>
        <span class="go">Registrar →</span>
      </a>
      <a class="srv agora" href="#/servicos/biometria">
        <span class="lb">${ic('selo')} Com foto</span>
        <h3>Acesso ao LABBIO</h3>
        <p>Pedido de acesso biométrico ao laboratório, com os seus dados e uma foto.</p>
        <span class="go">Pedir →</span>
      </a>
      <a class="srv agora" href="#/servicos/cofre">
        <span class="lb">${ic('cofre')} Contas da equipe</span>
        <h3>Cofre de senhas</h3>
        <p>Usuário, senha e código de duas etapas das contas da equipe.</p>
        <span class="go">Abrir →</span>
      </a>
      <a class="srv agora" href="#/servicos/aproveitamento">
        <span class="lb">${ic('capelo')} Membros e egressos</span>
        <h3>Aproveitamento de AACC</h3>
        <p>A participação na equipe como atividade complementar do curso, com o relatório e a folha de aprovação.</p>
        <span class="go">Começar →</span>
      </a>
    </div>
    <h2 class="srv-bloco">Relações institucionais</h2>
    <div class="srv-grid">
      <a class="srv" href="#/servicos/indicar">
        <span class="lb">${ic('rede')} Abra portas</span>
        <h3>Indicar contato ou evento</h3>
        <p>Alguém que pode ajudar a NRO, ou um evento em que valha estar. A equipe de RI analisa e você é avisado.</p>
        <span class="go">Indicar →</span>
      </a>
    </div>
    <h2 class="srv-bloco">Pedidos ao Depto. de Pessoal</h2>
    <div class="srv-grid">
      <a class="srv hero" href="#/servicos/acesso">
        <span class="lb">O mais pedido</span>
        <h3>Solicitação de acesso</h3>
        <p>Documento, sistema ou plataforma, com justificativa e prazo.</p>
        <span class="go">Abrir ticket →</span>
      </a>
      <a class="srv" href="#/servicos/afastamento">
        <span class="lb">Pausa programada</span>
        <h3>Afastamento temporário</h3>
        <p>Período e motivo.</p>
        <span class="go">Solicitar →</span>
      </a>
      <a class="srv" href="#/servicos/reuniao_1_1">
        <span class="lb">Conversa individual</span>
        <h3>Reunião 1:1 com o gestor</h3>
        <p>Conversa individual com o gestor imediato.</p>
        <span class="go">Agendar →</span>
      </a>
      <a class="srv" href="#/servicos/desligamento">
        <span class="lb">Saída da equipe</span>
        <h3>Pedido de desligamento</h3>
        <p>Formalização da saída e transição.</p>
        <span class="go">Solicitar →</span>
      </a>
      <a class="srv anon" href="#/servicos/ouvidoria">
        <span class="lb">Anônima</span>
        <h3>Ouvidoria</h3>
        <p>Mensagem à Gestão de Pessoas, sem identificação.</p>
        <span class="go">Enviar mensagem →</span>
      </a>
      <a class="srv" href="#/servicos/outro">
        <span class="lb">Outros</span>
        <h3>Outra solicitação</h3>
        <p>Pedido ao Depto. de Pessoal fora das opções acima.</p>
        <span class="go">Abrir pedido →</span>
      </a>
    </div>`;
}

const srvState = { tempo:null, catAcesso:'', urg:null };
function escolherAcesso(){
  $('#main').innerHTML = cabecalho({ espaco:'Serviços', titulo:'Solicitação de acesso', voltar:['Todos os serviços', '#/servicos'],
      lead:'Escolha o tipo de acesso. Cada um tem o seu pedido e a sua análise.' }) + `
    <div class="srv-grid srv-escolha">
      <a class="srv agora" href="#/servicos/acesso/geral">
        <span class="lb">${ic('cofre')} Depto. de Pessoal</span>
        <h3>Sistema, documento ou plataforma</h3>
        <p>Drive, repositório, conta de ferramenta, pasta ou local, com justificativa e prazo. O Pessoal analisa e concede.</p>
        <span class="go">Pedir →</span>
      </a>
      <a class="srv agora" href="#/servicos/biometria">
        <span class="lb">${ic('selo')} Com foto</span>
        <h3>Acesso biométrico ao LABBIO</h3>
        <p>Seus dados e uma foto. O Pessoal analisa e encaminha; o LABBIO cadastra a biometria e confirma.</p>
        <span class="go">Pedir →</span>
      </a>
    </div>`;
}
function formServico(tipo){
  srvState.tempo = null; srvState.urg = null; srvState.catAcesso = '';
  const semReg = !state.perfil.registro;
  const bloqueio = (semReg && tipo!=='ouvidoria')
    ? `<div class="aviso-box warn">Sua conta ainda não está vinculada a um registro de membro.
        Fale com o Depto. de Pessoal para liberar as solicitações.</div>` : '';
  let corpo = '';
  if (tipo==='acesso'){
    /* o acesso biométrico ao LABBIO tem pedido próprio (2.19.2): não entra na lista comum */
    const itens = state.itensAcesso.filter(i => i.chave !== 'labbio_biometria');
    const cats = [...new Set(itens.map(i=>i.categoria))];
    const temCatalogo = itens.length > 0;
    corpo = `
      <h2>Solicitação de acesso</h2>
      <p class="desc">Documento, sistema, plataforma ou local. Analisada pelo Depto. de Pessoal.</p>
      ${temCatalogo ? `
      <div class="fld"><label>Acesso</label>
        <select id="f-item" onchange="srvItemMudou(this)">
          ${cats.map(c=>`<optgroup label="${esc(CAT_ACESSO[c]||c||'Outros')}">
            ${itens.filter(i=>i.categoria===c).map(i=>
              `<option value="${esc(i.id)}">${esc(i.nome)}</option>`).join('')}
          </optgroup>`).join('')}
          <option value="__outro">Outro (não está na lista)</option>
        </select></div>
      <div class="fld" id="f-item-outro-wrap" hidden><label>Descreva o acesso</label>
        <input id="f-item-outro" placeholder="ex.: pasta do projeto Órion no Drive"></div>`
      : `<div class="fld"><label>Acesso</label>
        <input id="f-item-outro" placeholder="ex.: repositório no GitHub, pasta do Drive…"></div>`}
      <div class="aviso-box info" id="f-bio-aviso" hidden>O acesso biométrico ao LABBIO tem um pedido próprio, com foto.
        <a href="#/servicos/biometria">Abrir o pedido de acesso ao LABBIO</a></div>
      <div id="f-resto-acesso">
      <div class="fld"><label>Justificativa</label>
        <textarea id="f-just" rows="3" placeholder="Atividade ou projeto em que o acesso será usado"></textarea>
        <p class="mini">Mínimo de 10 caracteres.</p></div>
      <div class="fld"><label>Prazo</label>
        <div class="chips" id="f-tempo">${TEMPOS.map(t=>
          `<button type="button" class="chip" data-t="${esc(t)}" onclick="selTempo(this)">${esc(t)}</button>`).join('')}
          <button type="button" class="chip" data-t="__outro" onclick="selTempo(this)">Outro…</button></div>
        <div style="margin-top:10px" hidden id="f-tempo-outro-wrap">
          <input id="f-tempo-outro" placeholder="ex.: até o fim do semestre"></div></div>
      <div class="fld"><label>Observações <span style="font-weight:400;text-transform:none">(opcional)</span></label>
        <textarea id="f-obs" rows="2"></textarea></div></div>`;
  }
  else if (tipo==='afastamento'){
    corpo = `
      <h2>Afastamento temporário</h2>
      <p class="desc">Período e motivo. A cobertura das atividades é definida com o gestor.</p>
      <div style="display:flex;gap:12px"><div class="fld" style="flex:1"><label>Início</label>
        <input id="f-ini" type="date" min="${hojeISO()}"></div>
      <div class="fld" style="flex:1"><label>Fim</label>
        <input id="f-fim" type="date" min="${hojeISO()}"></div></div>
      <div class="fld"><label>Motivo</label>
        <textarea id="f-motivo" rows="3" placeholder="ex.: semana de provas, intercâmbio, questões de saúde…"></textarea></div>
      <div class="fld"><label>Observações <span style="font-weight:400;text-transform:none">(opcional)</span></label>
        <textarea id="f-obs" rows="2" placeholder="Combinados de transição, contatos, pendências…"></textarea></div>`;
  }
  else if (tipo==='desligamento'){
    corpo = `
      <h2>Pedido de desligamento</h2>
      <p class="desc">O Depto. de Pessoal entra em contato para a transição: devolução de acessos e certificado.</p>
      <div class="fld"><label>Data pretendida de saída</label>
        <input id="f-data" type="date" min="${hojeISO()}"></div>
      <div class="fld"><label>Motivo</label>
        <textarea id="f-motivo" rows="3"></textarea></div>
      <div class="fld"><label>Observações <span style="font-weight:400;text-transform:none">(opcional)</span></label>
        <textarea id="f-obs" rows="2"></textarea></div>
      <label class="check"><input type="checkbox" id="f-confirmo">
        Este pedido formaliza a intenção de desligamento.</label>`;
  }
  else if (tipo==='reuniao_1_1'){
    const eu = state.membros.find(m=>m.registro===state.perfil.registro);
    const gestor = eu?.gestor_registro ? state.membros.find(m=>m.registro===eu.gestor_registro) : null;
    corpo = `
      <h2>Reunião 1:1 com o gestor</h2>
      <p class="desc">O Depto. de Pessoal agenda a conversa com o gestor imediato.</p>
      ${gestor ? `<div class="aviso-box info" style="display:flex;align-items:center;gap:12px">
        ${avatarFoto(gestor, 38, 12)}
        <span>Gestor imediato: <b>${esc(gestor.nome)}</b><br>
        <span style="font-size:12px">${esc(gestor.cargo||'')}${gestor.departamento?', '+esc(gestor.departamento):''}</span></span></div>`
      : `<div class="aviso-box warn">Ficha sem gestor imediato. O Depto. de Pessoal indica o responsável.</div>`}
      <div class="fld"><label>Tema da conversa</label>
        <textarea id="f-tema" rows="3" placeholder="ex.: feedback do último ciclo, mudança de grupo, plano de desenvolvimento…"></textarea></div>
      <div class="fld"><label>Preferência de horários <span style="font-weight:400;text-transform:none">(opcional)</span></label>
        <input id="f-pref" placeholder="ex.: terças e quintas à tarde"></div>
      <div class="fld"><label>Urgência</label>
        <div class="chips" id="f-urg">
          ${['Esta semana','Próximas 2 semanas','Sem pressa'].map(u=>
            `<button type="button" class="chip" data-u="${esc(u)}" onclick="selUrg(this)">${esc(u)}</button>`).join('')}
        </div></div>`;
  }
  else if (tipo==='ouvidoria'){
    corpo = `
      <h2>Ouvidoria anônima</h2>
      <p class="desc">Canal com a Gestão de Pessoas. ${dica('A mensagem é gravada sem vínculo com a conta: sem nome, e-mail ou registro, e com a data truncada para o dia. Não há resposta individual; para ter retorno, use Outra solicitação.', 'Sobre o anonimato')}</p>
      <div class="fld"><label>Assunto</label>
        <div class="chips" id="f-cat">
          <button type="button" class="chip on" data-c="gestao_pessoas" onclick="selCat(this)">Gestão de pessoas</button>
          <button type="button" class="chip" data-c="conduta" onclick="selCat(this)">Conduta</button>
          <button type="button" class="chip" data-c="sugestao" onclick="selCat(this)">Sugestão</button>
          <button type="button" class="chip" data-c="outro" onclick="selCat(this)">Outro</button>
        </div></div>
      <div class="fld"><label>Mensagem</label>
        <textarea id="f-msg" rows="6" placeholder="Não se identifique no texto para manter o anonimato."></textarea>
        <p class="mini">Mínimo de 15 caracteres.</p></div>`;
  }
  else if (tipo==='outro'){
    corpo = `
      <h2>Outra solicitação</h2>
      <p class="desc">Pedido ao Depto. de Pessoal fora das demais opções.</p>
      <div class="fld"><label>Título <span style="font-weight:400;text-transform:none">(opcional)</span></label>
        <input id="f-titulo" placeholder="ex.: Declaração de participação"></div>
      <div class="fld"><label>Descreva o pedido</label>
        <textarea id="f-desc" rows="4"></textarea></div>`;
  }
  else { location.hash = '#/servicos'; return; }

  $('#main').innerHTML = `
    <div style="max-width:640px;margin:26px auto 0">
      ${bloqueio}
      <div class="form-card">
        <a class="voltar" href="${tipo === 'acesso' ? '#/servicos/acesso' : '#/servicos'}">← ${tipo === 'acesso' ? 'Tipos de acesso' : 'Todos os serviços'}</a>
        ${corpo}
        <div class="acts">
          <button class="btn solid" id="f-enviar" ${semReg && tipo!=='ouvidoria' ? 'disabled' : ''}
            onclick="enviarServico('${tipo}')">${tipo==='ouvidoria'?'Enviar anonimamente':'Enviar solicitação'}</button>
          <a class="btn ghost" href="#/servicos">Cancelar</a>
        </div>
        <p class="err-msg" id="f-erro"></p>
      </div>
    </div>`;
}
/* o item da biometria não segue este formulário: tem pedido próprio (2.19.1, L6) */
function srvItemMudou(sel){
  const it = (state.itensAcesso || []).find(i => i.id === sel.value), bio = it?.chave === 'labbio_biometria';
  $('#f-item-outro-wrap').hidden = sel.value !== '__outro';
  $('#f-bio-aviso').hidden = !bio; $('#f-resto-acesso').hidden = bio;
  const b = $('#f-enviar'); if (b) b.hidden = bio;
}
function selTempo(btn){
  document.querySelectorAll('#f-tempo .chip').forEach(c=>c.classList.remove('on'));
  btn.classList.add('on');
  srvState.tempo = btn.dataset.t;
  $('#f-tempo-outro-wrap').hidden = btn.dataset.t !== '__outro';
}
function selUrg(btn){
  document.querySelectorAll('#f-urg .chip').forEach(c=>c.classList.remove('on'));
  btn.classList.add('on');
  srvState.urg = btn.dataset.u;
}
function selCat(btn){
  document.querySelectorAll('#f-cat .chip').forEach(c=>c.classList.remove('on'));
  btn.classList.add('on');
}
async function enviarServico(tipo){
  const err = $('#f-erro'); err.textContent = '';
  const val = id => ($(id)?.value || '').trim();

  if (tipo==='ouvidoria'){
    const cat = document.querySelector('#f-cat .chip.on')?.dataset.c || 'outro';
    const msg = val('#f-msg');
    if (msg.length < 15){ err.textContent = 'Escreva um pouco mais (mínimo de 15 caracteres).'; return; }
    $('#f-enviar').disabled = true;
    const { data, error } = await sb.rpc('portal_ouvidoria_enviar', { p_categoria:cat, p_mensagem:msg });
    $('#f-enviar').disabled = false;
    if (error || data?.status!=='ok'){
      err.textContent = 'Não foi possível enviar: ' + (error?.message || data?.status || 'erro'); return; }
    $('#main').innerHTML = `<div class="ok-page">
      <div class="circ"><svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/></svg></div>
      <h2>Mensagem enviada.</h2>
      <p>Ela chegou à Gestão de Pessoas <b>sem nenhuma identificação</b>. Obrigado por contribuir
        para uma equipe melhor.</p>
      <div class="acts" style="justify-content:center"><a class="btn ghost" href="#/">Voltar ao início</a></div></div>`;
    return;
  }

  let dados = {};
  if (tipo==='acesso'){
    let item = '', item_id = null, categoria = null;
    const sel = $('#f-item');
    if (sel && sel.value !== '__outro'){
      const it = state.itensAcesso.find(i=>String(i.id)===sel.value);
      item = it?.nome || sel.selectedOptions[0]?.text || '';
      item_id = sel.value; categoria = it?.categoria || null;
    } else item = val('#f-item-outro');
    const just = val('#f-just');
    let tempo = srvState.tempo === '__outro' ? val('#f-tempo-outro') : srvState.tempo;
    if (!item || item.length<2){ err.textContent = 'Diga qual acesso você precisa.'; return; }
    if (just.length<10){ err.textContent = 'A justificativa precisa de pelo menos 10 caracteres.'; return; }
    if (!tempo){ err.textContent = 'Escolha por quanto tempo você precisa do acesso.'; return; }
    dados = { item, item_id, categoria, justificativa:just, tempo_necessario:tempo,
              observacoes: val('#f-obs') || null };
  }
  else if (tipo==='afastamento'){
    const ini = val('#f-ini'), fim = val('#f-fim'), motivo = val('#f-motivo');
    if (!ini || !fim){ err.textContent = 'Informe o período completo.'; return; }
    if (fim < ini){ err.textContent = 'O fim precisa ser depois do início.'; return; }
    if (motivo.length<5){ err.textContent = 'Descreva o motivo do afastamento.'; return; }
    dados = { data_inicio:ini, data_fim:fim, motivo, observacoes: val('#f-obs') || null };
  }
  else if (tipo==='desligamento'){
    const data = val('#f-data'), motivo = val('#f-motivo');
    if (!data){ err.textContent = 'Informe a data pretendida.'; return; }
    if (motivo.length<5){ err.textContent = 'Conte brevemente o motivo.'; return; }
    if (!$('#f-confirmo').checked){ err.textContent = 'Confirme que entende o que este pedido formaliza.'; return; }
    dados = { data_prevista:data, motivo, observacoes: val('#f-obs') || null };
  }
  else if (tipo==='reuniao_1_1'){
    const tema = val('#f-tema');
    if (tema.length<5){ err.textContent = 'Descreva o tema da conversa.'; return; }
    const eu = state.membros.find(m=>m.registro===state.perfil.registro);
    dados = { tema, preferencia: val('#f-pref') || null, urgencia: srvState.urg || null,
              gestor_registro: eu?.gestor_registro || null };
  }
  else if (tipo==='outro'){
    const desc = val('#f-desc');
    if (desc.length<5){ err.textContent = 'Descreva o pedido.'; return; }
    dados = { titulo: val('#f-titulo') || null, descricao: desc };
  }

  $('#f-enviar').disabled = true;
  const { data, error } = await sb.rpc('portal_abrir_solicitacao', { p: { tipo, dados } });
  $('#f-enviar').disabled = false;
  if (error){ err.textContent = 'Não foi possível enviar: ' + error.message; return; }
  if (data?.status === 'sem_vinculo'){
    err.textContent = 'Sua conta não está vinculada a um registro de membro ativo. Fale com o Depto. de Pessoal.'; return; }
  if (data?.status !== 'ok'){
    err.textContent = 'Verifique o campo: ' + (data?.campo || data?.status || 'dados inválidos'); return; }
  $('#main').innerHTML = `<div class="ok-page">
    <div class="circ"><svg viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/></svg></div>
    <h2>Solicitação aberta.</h2>
    <div class="prot">${esc(data.protocolo)}</div>
    <p>O Depto. de Pessoal recebeu o seu pedido. Acompanhe o andamento e a resposta em
      <b>Meus pedidos</b>.</p>
    <div class="acts" style="justify-content:center">
      <a class="btn solid" href="#/servicos/pedidos">Ver meus pedidos</a>
      <a class="btn ghost" href="#/servicos">Novo pedido</a></div></div>`;
}

