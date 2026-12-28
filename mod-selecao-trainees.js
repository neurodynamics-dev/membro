/* ============================================================
   SELEÇÃO: OS TRAINEES · #/selecao/trainees
   (2.19.1, ficha T2; contrato em fichas/CONTRATO-TRAINEES.md)
   A admitir: os candidatos em "trainee" que ainda não estão no quadro,
   com área, gestor, grupos e registro conferidos antes de gravar. No
   quadro: quem tem o cargo Trainee, com efetivar e dispensar.

   Desce com a seção Trainees (PS_PARTES, em mod-selecao.js) e usa de lá:
   PS, psTags, psConta, psV, psConferir, psJanela, psRelerMembros.
   ============================================================ */
const PS_TR_ERRO = {
  nao_encontrado:'O candidato não está mais na lista.', status_invalido:'O candidato não está como trainee.',
  email_de_membro:'Já existe um membro com este e-mail.', registro_em_uso:'Este registro já está em uso.',
  area_obrigatoria:'Escolha a área de alocação.', gestor_invalido:'Escolha um gestor ativo.',
  grupo_invalido:'Um dos grupos não existe ou está inativo.'
};
/* o erro que tem campo próprio na janela */
const PS_TR_CAMPO = { registro_em_uso:'reg', area_obrigatoria:'area', gestor_invalido:'gestor' };
const PS_SEM_GRUPO = 'Crie o grupo NRO_TRAINEE no Diretório Ativo antes de admitir.';
const psTr = { pend:null, quadro:null, previa:[] };
const psTrGestao = () => tenhoPapel('admin') || tenhoPapel('pessoal');

async function psTrainees(){
  const aqui = () => PS.tab === 'trainees' && psAqui() && $('#sel-corpo');
  if (!psTr.quadro) $('#sel-corpo').innerHTML = UI.esqueleto(5);
  try{
    const [a, b] = await Promise.all([sb.rpc('ps_trainees_pendentes', { p_edicao: PS.ed?.id || null }), sb.rpc('trainees_quadro', { p_area_interesse: null })]);
    if (a.error) throw a.error; if (b.error) throw b.error;
    psTr.pend = a.data?.status === 'ok' ? a.data : null;
    psTr.quadro = b.data?.status === 'ok' ? b.data.trainees || [] : [];
    if (aqui()) psTrDesenhar();
  }catch(e){
    if (aqui()) $('#sel-corpo').innerHTML = UI.nota('erro', `<b>Os trainees não abriram.</b><p>${esc(e.message || 'Erro do banco')}. Se continuar, avise a administração: pode faltar a migração 2.19.1.</p><div class="n-acoes"><button type="button" class="btn ghost" onclick="psTrainees()">Tentar de novo</button></div>`);
  }
}

function psTrDesenhar(){
  const p = psTr.pend, cands = p?.candidatos || [], semGrupo = p && !p.grupo_trainee, gestao = psTrGestao();
  const areas = [...new Set([...(PS.ed?.areas || []), ...psTr.quadro.flatMap(t => t.areas_interesse || [])])];
  $('#sel-corpo').innerHTML = (p ? UI.secao({ id:'ps-tr-pend', titulo:'A admitir', info:'Candidatos com o resultado Trainee que ainda não estão no quadro.',
      corpoHtml:(semGrupo ? UI.nota('atencao', PS_SEM_GRUPO) : '') + UI.tabela({ id:'ps-tr-pend', rotulo:'Candidatos a admitir', linhas:cands, conta:cands.length > 1 ? ['candidato', 'candidatos'] : null, nomeDe:c => c.nome, lembrar:false,
        colunas:[
          { chave:'nome', nome:'Candidato', cel:'nome', ordena:false, valor:c => c.nome, html:c => `${esc(c.nome)}<small>${esc(c.email)}</small>` },
          { chave:'curso', nome:'Curso', ordena:false, valor:c => c.curso || '' },
          { chave:'areas', nome:'Áreas de interesse', ordena:false, valor:c => (c.areas_interesse || []).join(', ') },
          { chave:'aviso', nome:'Conferir', ordena:false, valor:c => c.membro_mesmo_email ? 'sim' : '', html:c => c.membro_mesmo_email ? UI.estado('vencido', `E-mail igual ao do registro ${Number(c.membro_mesmo_email)}`) : '' }],
        marcar:{ pode:c => !c.membro_mesmo_email && !semGrupo, acoes:[{ texto:'Admitir', classe:'solid', fazer:l => psTrPrevia(l) }] },
        vazio:{ titulo:'Ninguém aguardando admissão.' } }) }) : '')
    + UI.secao({ titulo:'No quadro', corpoHtml:UI.tabela({ id:'ps-tr-quadro', rotulo:'Trainees no quadro', linhas:psTr.quadro, chave:t => t.registro, conta:['trainee', 'trainees'], nomeDe:t => t.nome, href:t => `#/pessoas/${t.registro}`,
        filtros:areas.length ? [{ chave:'area', nome:'Interesse', todos:'Todas as áreas', opcoes:areas.map(a => [a, a]), valor:t => t.areas_interesse || [] }] : [],
        colunas:[
          { chave:'nome', nome:'Trainee', cel:'nome', valor:t => t.nome },
          { chave:'aloc', nome:'Alocação', valor:t => t.alocacao || '', html:t => `<span class="ps-tr-aloc">${esc(t.alocacao || 'Sem área')}</span>` },
          { chave:'areas', nome:'Interesse', cel:'rot', valor:t => (t.areas_interesse || []).join(', ') },
          { chave:'gestor', nome:'Gestor', cel:'rot', valor:t => t.gestor_nome || '', html:t => t.gestor_nome ? esc(t.gestor_nome) : UI.estado('vencido', 'Sem gestor') },
          { chave:'desde', nome:'Entrada', cel:'fim', valor:t => t.data_ingresso || '', html:t => esc(UI.dataCurta(t.data_ingresso)) }],
        ...(gestao ? { acoes:t => [{ texto:'Efetivar', icone:'visto', fazer:() => psTrEfetivar(t.registro) }, { texto:'Dispensar', icone:'sair', perigo:true, fazer:() => psTrDispensar(t.registro) }] } : {}),
        csv:'trainees.csv', vazio:{ titulo:'Nenhum trainee no quadro.' } }) });
}

/* a admissão: uma parte por pessoa, e nada é gravado até confirmar */
function psTrPrevia(cands){
  const areas = PS.ed?.areas || [];
  const gestores = state.membros.filter(m => m.status === 'Ativo').sort((a, b) => a.nome.localeCompare(b.nome));
  const grupos = (state.grupos || []).map(g => g.nome).filter(n => n !== 'NRO_TRAINEE').sort();
  psTr.previa = cands.map(c => ({ candidato:c.id, nome:c.nome, area:(c.areas_interesse || []).find(a => areas.includes(a)) || areas[0] || '' }));
  const parte = (x, i) => `<section class="ps-tr-p" id="ps-tr-p-${i}">${cands.length > 1 ? `<h4>${esc(x.nome)}</h4>` : ''}
      <div class="form-grid">${UI.campo({ id:`ps-tr-area-${i}`, rotulo:'Área de alocação', valor:x.area, opcoes:areas.map(a => [a, a]) })}${UI.campo({ id:`ps-tr-gestor-${i}`, rotulo:'Gestor direto', opcoes:[['', 'Escolha'], ...gestores.map(m => [m.registro, m.nome])] })}
        ${UI.campo({ id:`ps-tr-reg-${i}`, rotulo:'Registro', tipo:'number', opcional:true, exemplo:'Próximo livre', extra:{ min:1 } })}</div>
      <fieldset class="fld ps-tr-grupos"><legend class="n-rot">Grupos <span class="n-opcional">além de NRO_TRAINEE</span></legend>${UI.escolhas({ nome:`ps-tr-grupo-${i}`, varias:true, rotulo:`Grupos de ${x.nome}`, itens:grupos.map(g => [g, g]) })}</fieldset>
      <p class="n-erro" id="ps-tr-erro-${i}" role="alert"></p></section>`;
  psJanela({ titulo:cands.length === 1 ? `Admitir ${cands[0].nome}` : `Admitir ${cands.length} trainees`, info:cands.length > 1 ? 'Se uma pessoa tiver problema, ninguém entra até o ajuste.' : '', tamanho:'larga', persistente:true, botao:'Confirmar admissão', classe:'confirma',
    corpoHtml:psTr.previa.map(parte).join(''), aoSalvar:() => psTrConfirmar() });
}
async function psTrConfirmar(){
  psTr.previa.forEach((x, i) => { $('#ps-tr-erro-' + i).textContent = ''; ['area', 'gestor', 'reg'].forEach(k => UI.erroNoCampo(`ps-tr-${k}-${i}`, '')); });
  const itens = psTr.previa.map((x, i) => { const reg = psV('ps-tr-reg-' + i), gestor = psV('ps-tr-gestor-' + i); return { candidato:x.candidato, area:psV('ps-tr-area-' + i), gestor:gestor ? Number(gestor) : null,
    grupos:['NRO_TRAINEE', ...[...document.querySelectorAll(`[name="ps-tr-grupo-${i}"]:checked`)].map(c => c.value)], ...(reg ? { registro:Number(reg) } : {}) }; });
  const { data, error } = await sb.rpc('ps_admitir_trainees', { p_itens:itens });
  if (error) throw error;
  if (data?.status === 'invalido'){
    (data.erros || []).forEach((er, n) => {
      const i = psTr.previa.findIndex(x => x.candidato === er.candidato), texto = (PS_TR_ERRO[er.erro] || `Não foi possível admitir (${er.erro}).`) + (er.grupo ? ` (${er.grupo})` : '');
      if (i < 0) return; const campo = PS_TR_CAMPO[er.erro];
      campo ? UI.erroNoCampo(`ps-tr-${campo}-${i}`, texto, !n) : $('#ps-tr-erro-' + i).textContent = texto; });
    return false;
  }
  if (data?.status !== 'ok'){ $('#ps-jan-er').textContent = data?.status === 'sem_grupo_trainee' ? PS_SEM_GRUPO : motivoRPC(data, null, 'Não foi possível admitir'); return false; }
  toast(`${psConta((data.admitidos || []).length, 'trainee entrou', 'trainees entraram')} no quadro.`);
  await psRelerMembros(); await psTrainees();
}

function psTrEfetivar(reg){
  const t = psTr.quadro.find(x => x.registro === reg); if (!t) return;
  const deptos = [...new Set(state.membros.map(m => m.departamento).filter(Boolean))].sort(), RUIM = 'Escolha o cargo de membro (não pode ser Trainee).';
  psJanela({ titulo:`Efetivar ${t.nome}`, info:'Deixa de ser trainee e passa a membro com o cargo escolhido.', botao:'Efetivar', classe:'confirma',
    corpoHtml:UI.campo({ id:'ps-tr-cargo', rotulo:'Cargo', exemplo:'Pesquisador', extra:{ autocomplete:'off' } }) + UI.campo({ id:'ps-tr-dep', rotulo:'Área', opcoes:[['', 'Manter a atual'], ...deptos.map(d => [d, d])] }),
    aoSalvar:async () => {
      const cargo = psV('ps-tr-cargo'); if (!psConferir([['ps-tr-cargo', !!cargo && !/^trainee$/i.test(cargo), RUIM]])) return false;
      const { data, error } = await sb.rpc('trainee_efetivar', { p_reg:reg, p_cargo:cargo, p_departamento:psV('ps-tr-dep') || null });
      if (error) throw error;
      if (data?.status !== 'ok') return UI.erroNoCampo('ps-tr-cargo', data?.status === 'invalido' ? RUIM : motivoRPC(data, null, 'Não foi possível efetivar'));
      toast(`${t.nome} agora é membro, como ${cargo}.`); await psTrainees();
    } });
}
function psTrDispensar(reg){
  const t = psTr.quadro.find(x => x.registro === reg); if (!t) return;
  psJanela({ titulo:`Dispensar ${t.nome}`, texto:'A conta perde o acesso ao SOMA na hora.', info:'O Pessoal recebe uma atividade para redistribuir o trabalho e revogar os acessos. O acesso físico ao LABBIO só sai quando o LABBIO confirmar.', botao:'Dispensar', classe:'perigo solid',
    corpoHtml:UI.campo({ id:'ps-tr-motivo', rotulo:'Motivo', linhas:3 }),
    aoSalvar:async () => {
      const motivo = psV('ps-tr-motivo'), FALTA = 'Escreva o motivo da dispensa.'; if (!psConferir([['ps-tr-motivo', !!motivo, FALTA]])) return false;
      const { data, error } = await sb.rpc('trainee_dispensar', { p_reg:reg, p_motivo:motivo });
      if (error) throw error;
      if (data?.status !== 'ok') return UI.erroNoCampo('ps-tr-motivo', data?.status === 'motivo_obrigatorio' ? FALTA : motivoRPC(data, null, 'Não foi possível dispensar'));
      toast(`${t.nome} saiu do quadro. O Pessoal recebeu a atividade ${data.card || ''} para redistribuir o trabalho e revogar os acessos.`.replace('atividade  ', 'atividade '));
      const m = state.membros.find(x => x.registro === reg); if (m) m.status = 'Desligado';
      await psTrainees();
    } });
}
