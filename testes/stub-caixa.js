/* Caixa e Conta (3.0.0): o que falta no stub-supabase.js e no stub-acessos.js.
   Carregue depois dos dois. Só gente e dado inventado.

     - avisos de vários assuntos, uns lidos, de hoje até a semana passada;
     - auth.oauth: os assistentes de IA autorizados pela pessoa (o consentimento
       é de oauth/consent; aqui só listar e revogar);
     - auth.mfa: a segunda etapa do login;
     - auth.updateUser e auth.signOut anotados em window.__auth.

   window.__teste.caixa = 'vazia' | 'erro'      a Caixa sem nada, ou o servidor fora
   window.__teste.avisos = 'vazios' | 'erro'
   window.__teste.mfa = true                    a segunda etapa já ligada
   window.__teste.emails = true                 um rascunho de e-mail do assistente na Caixa
   window.__teste.semOauth = true               biblioteca sem auth.oauth */
(function(){
  const D = window.__stubDados, base = window.supabase.createClient, T = () => window.__teste || {}, ha = h => new Date(Date.now() - h * 36e5).toISOString();
  const av = (id, tipo, titulo, corpo, href, h, lida) => ({ id, registro:4, tipo, titulo, corpo, href, lida:!!lida, criado_em:ha(h), email_em:null, push_em:null });
  D.notificacoes = [
    av(31, 'pedido_respondido', 'Seu pedido de acesso ao Figma foi aprovado', 'Helena Vaz liberou agora há pouco.', '#/pedidos/SOL26-0042', 1),
    av(30, 'atividade_sinalizada', 'ORT-1 — Calibrar o encoder', 'Bloqueada pelo fornecedor.', '#/atividades/card/ORT-1', 3),
    av(29, 'agenda_convite', 'Convite para a Reunião geral', 'Domingo, às 14h.', '#/agenda', 26),
    av(28, 'doc_revisao', 'NRO-PES-004 tem uma versão nova', 'Manual do membro, revisão 3.', '#/arquivos/NRO-PES-004', 30, true),
    av(27, 'treinamento_atribuido', 'Segurança no laboratório', 'Treinamento obrigatório, atribuído pelo Depto. de Pessoal.', '#/treinamentos', 80, true),
    av(26, 'cofre_troca', 'A senha do perfil no Instagram foi trocada', 'Por Helena Vaz.', '#/acessos/cofre', 200, true),
    av(25, 'studio_lembrete', 'POST-5 sai amanhã', 'Artigo publicado na JNER.', '#/studio/POST-5', 260, true)];
  const GRANTS = [{ client:{ id:'cli-claude', name:'Claude' }, granted_at:ha(700) }, { client:{ id:'cli-muse', name:'Muse' }, granted_at:ha(2300) }];
  const FATORES = T().mfa ? [{ id:'fa-1', factor_type:'totp', status:'verified', friendly_name:'Aplicativo autenticador', created_at:ha(900) }] : [];
  const RASC = T().emails ? [{ id:'8c3d8f3e-1b2a-4c5d-9e8f-0a1b2c3d4e5f', versao:2, estado:'rascunho', assunto:'Recesso de fim de ano', remetente:'leadership', remetente_nome:'Leadership | NeuroDynamics', todos:false,
    grupos:[{ id:20, nome:'NRO_LEADERSHIP' }], pessoas:[{ registro:3, nome:'Dora Alves' }], destinatarios:9, atualizado_em:ha(2), via_conector:'Claude', dados:{},
    html:'<!DOCTYPE html><html lang="pt-BR"><body style="font-family:Arial;padding:28px"><h1>O LABBIO fecha de 24/12 a 4/1</h1><p>Olá, {{primeiro_nome}}.</p><script>parent.__invadiu = 1</' + 'script></body></html>' }] : [];
  const PREF = { conector_id:'cli-claude', so_leitura:false, avisos:true, resumo:'nao', vale_ate:new Date(Date.now() + 40 * 864e5).toISOString(), recebe:false };
  const nota = (nome, p) => (window.__auth ||= []).push({ nome, p });
  window.supabase.createClient = function(){
    const k = base.apply(this, arguments), rpc0 = k.rpc, from0 = k.from;
    const caiu = { data:null, error:{ message:'Failed to fetch' } };
    k.rpc = async (nome, a) => {
      if (/^caixa_/.test(nome) && T().caixa === 'vazia') return { data:{ status:'ok', itens:[] }, error:null };
      if (/^caixa_/.test(nome) && T().caixa === 'erro') return caiu;
      if (nome === 'conector_preferencias_minhas') return { data:{ status:'ok', conectores:[{ ...PREF }] }, error:null };
      if (nome === 'conector_preferencias_salvar'){ nota(nome, a.p); Object.assign(PREF, a.p); return { data:{ status:'ok' }, error:null }; }
      if (nome === 'email_rascunhos_meus'){ const l = RASC.filter(r => !a?.p_id || r.id === a.p_id); return { data:a?.p_id && !l.length ? { status:'nao_encontrado' } : { status:'ok', rascunhos:l }, error:null }; }
      if (/^email_rascunho_(enviar|excluir)$/.test(nome)){ nota(nome, a); const i = RASC.findIndex(r => r.id === a.p_id);
        if (i < 0) return { data:{ status:'nao_encontrado' }, error:null }; if (nome.endsWith('enviar') && a.p_versao !== RASC[i].versao) return { data:{ status:'conflito' }, error:null };
        RASC.splice(i, 1); return { data:{ status:'ok', destinatarios:9 }, error:null }; }
      if (nome === 'caixa_minha' && RASC.length){ const r = await rpc0(nome, a); r.data.itens.push(...RASC.map(e => ({ id:'email-' + e.id, tipo:'email', verbo:'Revisar', peso:64, titulo:e.assunto, detalhe:'Rascunho de e-mail, falta confirmar o envio',
        href:'#/caixa/email/' + e.id, de:null, servico:null, desde:e.atualizado_em, vence_em:null, atrasado:false, acao:null }))); return r; }
      return rpc0(nome, a); };
    k.from = t => { if (t !== 'notificacoes' || !['vazios', 'erro'].includes(T().avisos)) return from0(t);
      const r = T().avisos === 'erro' ? caiu : { data:[], error:null }, q = { select:() => q, order:() => q, limit:() => q, eq:() => q, then:(ok, nao) => Promise.resolve(r).then(ok, nao) }; return q; };
    const sai = k.auth.signOut?.bind(k.auth), muda = k.auth.updateUser?.bind(k.auth);
    k.auth.signOut = async o => { nota('signOut', o); return o?.scope === 'others' ? { error:null } : sai ? sai(o) : { error:null }; };
    k.auth.updateUser = async o => { nota('updateUser', Object.keys(o || {})); return muda ? muda(o) : { data:{}, error:null }; };
    k.auth.mfa = { listFactors:async () => ({ data:{ all:FATORES, totp:FATORES }, error:null }), unenroll:async p => { nota('unenroll', p); FATORES.length = 0; return { data:{}, error:null }; } };
    if (!T().semOauth) k.auth.oauth = { listGrants:async () => ({ data:GRANTS.slice(), error:null }), revokeGrant:async p => { nota('revokeGrant', p); const i = GRANTS.findIndex(g => g.client.id === p.clientId); if (i >= 0) GRANTS.splice(i, 1); return { data:{}, error:null }; } };
    return k;
  };
})();
