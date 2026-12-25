/* ============================================================
   MEUS PEDIDOS
   ============================================================ */
const pedAbertos = new Set();
async function pagePedidos(){
  $('#main').innerHTML = cabecalho({ espaco:'Serviços', titulo:'Meus pedidos', voltar:['Serviços', '#/servicos'],
      lead:'Solicitações ao Depto. de Pessoal. A ouvidoria é anônima e não aparece aqui.' }) + `
    <div id="ped-lista"><div class="carregando"><span class="spin"></span> Carregando…</div></div>`;
  if (!state.perfil.registro){
    $('#ped-lista').innerHTML = `<div class="aviso-box warn">Sua conta ainda não está vinculada a um
      registro de membro, então não há pedidos para mostrar.</div>`;
    return;
  }
  const { data, error } = await sb.from('portal_solicitacoes').select('*')
    .eq('registro', state.perfil.registro).order('criado_em', {ascending:false});
  if (error){ $('#ped-lista').innerHTML = `<div class="empty">Erro ao carregar: ${esc(error.message)}</div>`; return; }
  state.pedidos = data || [];
  desenhaPedidos();
}
function desenhaPedidos(){
  const el = $('#ped-lista'); if(!el) return;
  if (!state.pedidos.length){
    el.innerHTML = `<div class="empty">Nenhuma solicitação. <a href="#/servicos" style="text-decoration:underline">Serviços</a></div>`;
    return;
  }
  el.innerHTML = state.pedidos.map(p=>{
    const st = STATUS_SOL[p.status] || {l:p.status, c:'#8E8E93'}; // auditar: ok, cor de dado ou de canvas, precisa ser literal
    const aberto = pedAbertos.has(p.id);
    return `<div class="ped" onclick="togglePedido('${p.id}')">
      <div class="top">
        <span class="prot">${esc(p.protocolo||'—')}</span>
        <span class="t">${esc(p.titulo)}</span>
        <span class="pill"><span class="dt" style="background:${st.c}"></span>${st.l}</span>
        <span class="quando">${new Date(p.criado_em).toLocaleDateString('pt-BR')}</span>
      </div>
      ${aberto ? `<div class="det" onclick="event.stopPropagation()">
        <div class="dl">${dadosPedido(p)}</div>
        ${p.resposta ? `<div class="resposta">${esc(p.resposta)}
          <div class="quem">${esc(p.respondido_por||'Depto. de Pessoal')}${p.respondido_em?', '+new Date(p.respondido_em).toLocaleDateString('pt-BR'):''}</div></div>` : ''}
        ${['aberta','em_analise'].includes(p.status) ? `<div class="acts">
          <button class="btn perigo" onclick="cancelarPedido('${p.id}')">Cancelar solicitação</button></div>` : ''}
      </div>` : ''}
    </div>`;
  }).join('');
}
function togglePedido(id){
  pedAbertos.has(id) ? pedAbertos.delete(id) : pedAbertos.add(id);
  desenhaPedidos();
}
function dadosPedido(p){
  const d = p.dados || {};
  const it = (dt, dd, full) => dd ? `<div class="it ${full?'full':''}"><dt>${dt}</dt><dd>${esc(dd)}</dd></div>` : '';
  if (p.tipo==='acesso') return [
    it('Acesso', d.item), it('Categoria', CAT_ACESSO[d.categoria]||d.categoria),
    it('Tempo necessário', d.tempo_necessario),
    it('Justificativa', d.justificativa, true), it('Observações', d.observacoes, true)].join('');
  if (p.tipo==='afastamento') return [
    it('Período', `${fmtD(d.data_inicio)} a ${fmtD(d.data_fim)}`),
    it('Motivo', d.motivo, true), it('Observações', d.observacoes, true)].join('');
  if (p.tipo==='desligamento') return [
    it('Data pretendida', fmtD(d.data_prevista)),
    it('Motivo', d.motivo, true), it('Observações', d.observacoes, true)].join('');
  if (p.tipo==='reuniao_1_1') return [
    it('Gestor', d.gestor_registro ? nomeDe(d.gestor_registro) : null),
    it('Urgência', d.urgencia), it('Preferência', d.preferencia),
    it('Tema', d.tema, true)].join('');
  return it('Descrição', d.descricao || '—', true);
}
async function cancelarPedido(id){
  const p = state.pedidos.find(x=>x.id===id);
  abreModal(`<h3>Cancelar solicitação</h3>
    <p style="font-size:13.5px;color:var(--muted)">Cancelar a solicitação
      <b class="mono">${esc(p?.protocolo||'')}</b> (${esc(p?.titulo||'')})?
      O Depto. de Pessoal deixa de tratá-la.</p>
    <div class="acts">
      <button class="btn ghost" onclick="fechaModal()">Manter</button>
      <button class="btn perigo" onclick="confirmarCancelamento('${id}')">Cancelar solicitação</button></div>`);
}
async function confirmarCancelamento(id){
  fechaModal();
  const { data, error } = await sb.rpc('portal_cancelar_solicitacao', { p_id: id });
  if (error || data?.status!=='ok'){ toast('Não foi possível cancelar: '+(error?.message||data?.status), true); return; }
  toast('Solicitação cancelada.');
  pagePedidos();
}

