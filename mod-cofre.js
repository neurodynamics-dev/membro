/* ============================================================
   COFRE DE SENHAS: as senhas e os códigos das contas da equipe
   Cada sistema do catálogo pode ter contas no cofre: o endereço, o
   usuário, a senha, o segredo do código de duas etapas e as notas que
   também são segredo. O segredo não desce com a lista: sai uma conta por
   vez, pelo botão, e sai registrado (quem viu, quem copiou, quando). O
   código de duas etapas é calculado no banco, a cada pedido: o segredo
   dele não vem para o navegador depois de guardado.

   Quem usa uma conta: os grupos dela e quem tem o acesso concedido na
   ficha. Quem mantém (troca a senha, o código, as notas): os responsáveis
   e quem gere o cofre. A troca tem prazo, e a senha anterior fica guardada
   por um tempo, para ninguém ficar trancado do lado de fora.

     #/acessos/cofre[/<id>]            as contas que você usa         aqui
     #/acessos/cofre/gestao            todas, e os sistemas sem conta  mod-acessos-cofre.js
     #/acessos/cofre/uso               quem usou o quê                 mod-acessos-cofre.js
     #/acessos/cofre/config            quem gere e os prazos           mod-acessos-cofre.js
     #/acessos/cofre/nova[/<item>]     cadastrar uma conta             mod-acessos-cofre.js
     #/acessos/cofre/editar/<id>       mudar uma conta                 mod-acessos-cofre.js

   Precisa da migração db/v27_cofre.sql. Usa de mod-acessos.js: acs, acsAqui,
   acsEspera e as palavras do espaço.
   ============================================================ */
const cof = { lista:null, erro:null, gestor:false, cfg:null, lembrou:false, form:null, limpeza:null, esconde:new Map() };

/* a situação da senha: marca, palavra e se pede alguma coisa de quem mantém */
const COF_SIT = { em_dia:['aprovado', 'Em dia'], vence_logo:['espera', 'Troca vence logo', 1], vencida:['vencido', 'Troca vencida', 1], exposta:['vencido', 'Trocar: exposta', 1], sem_troca:['rascunho', 'Sem prazo de troca'], sem_senha:['rascunho', 'Sem senha'], desativada:['cancelado', 'Desativada'] };
const cofEstado = c => { const s = COF_SIT[c.situacao] || ['rascunho', c.situacao]; return UI.estado(s[0], s[1]); };
const COF_VIA = { gestao:'você gere o cofre', responsavel:'você mantém', grupo:'pelo seu grupo', acesso:'pelo acesso concedido' };
const COF_ACAO = {
  criou:'cadastrou a conta', editou:'mudou', trocou:'trocou a senha', excluiu:'excluiu a conta',
  viu_senha:'viu a senha', copiou_senha:'copiou a senha', viu_anterior:'viu a senha anterior',
  copiou_anterior:'copiou a senha anterior', viu_notas:'viu as notas secretas', copiou_notas:'copiou as notas secretas',
  codigo:'gerou um código de duas etapas' };
const COF_CAMPO = {
  item_id:'Escolha o sistema a que a conta pertence.', url:'O endereço começa com https:// ou http://.',
  rotulo:'O nome passou de 80 caracteres.', usuario:'O usuário passou de 200 caracteres.',
  instrucoes:'As instruções passaram de 2.000 caracteres.', notas:'As notas passaram de 5.000 caracteres.',
  senha:'A senha tem de 1 a 500 caracteres.', rotacao_dias:'O prazo de troca não vale.',
  totp:'A chave do código de duas etapas não parece válida: são letras de A a Z e números de 2 a 7, 16 ou mais.' };
const COF_MOTIVO = { vazio:'Não há nada guardado aqui.', sem_totp:'Esta conta não tem código de duas etapas.', totp_invalido:'A chave do código de duas etapas não vale. Quem mantém a conta precisa cadastrar de novo.' };
const cofMotivo = (data, error, padrao) => error ? motivoRPC(null, error, padrao) : COF_MOTIVO[data?.status] || motivoRPC(data, null, padrao);
const cofNome = c => c ? `${c.item_nome}${c.rotulo ? ` (${c.rotulo})` : ''}` : '';
const cofHost = url => String(url || '').replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '');
const cofPorId = id => (cof.lista || []).find(c => c.id === id) || null;
const cofItem = c => (state.itensAcesso || []).find(i => i.id === c.item_id);

async function cofCarregar(){
  const [l, g, c] = await Promise.all([ sb.rpc('cofre_lista'), sb.rpc('cofre_gestor'), sb.from('cofre_config').select('*').maybeSingle() ].map(x => Promise.resolve(x).catch(e => ({ error:e }))));
  if (l.error || !Array.isArray(l.data)){ cof.erro = l.error || { message:'cofre_lista não devolveu a lista' }; return false; }
  cof.lista = l.data; cof.gestor = g.data === true; cof.cfg = c.data || null; cof.erro = null;
  /* sem o pg_cron, o lembrete da troca sai quando alguém abre o cofre */
  if (!cof.lembrou){ cof.lembrou = true; sb.rpc('cofre_lembretes').then(() => {}, () => {}); }
  return true;
}
const COF_PARTES = { gestao:'cofGestao', uso:'cofUsoTodos', config:'cofConfig', nova:'cofFormulario', editar:'cofFormulario' };
async function pageCofre(sub, extra){
  const vez = acs.vez, s = String(sub || ''), parte = COF_PARTES[s];
  acsEspera(UI.cab({ titulo:'Cofre de senhas', guia:'Abrindo o cofre.' }) + UI.esqueleto(5));
  const lido = await cofCarregar(); if (!acsAqui(vez)) return;
  if (!lido){ $('#main').innerHTML = UI.cab({ titulo:'Cofre de senhas' }) + (caixaFaltaFuncao(cof.erro) ? UI.nota('atencao', '<b>O cofre ainda não está no banco.</b><p>Quem administra precisa aplicar a migração <code>db/v27_cofre.sql</code>, com o Vault do Supabase ligado antes dela.</p>') : acsSemLeitura({ status:'erro' }, 'o cofre')); return; }
  if (!parte) return cofMinhas(/^[0-9a-f-]{36}$/i.test(s) ? s : null);
  if (s !== 'editar' && !cof.gestor){ location.hash = '#/acessos/cofre'; return; }
  if (typeof window[parte] !== 'function'){ await carregarModulo('acessos-cofre'); if (!acsAqui(vez)) return; }
  return s === 'editar' ? cofFormulario(extra) : s === 'nova' ? cofFormulario(null, extra) : window[parte]();
}
const cofSecoes = atual => !cof.gestor ? '' : UI.secoes([['minhas', 'As suas contas', '#/acessos/cofre'], ['gestao', 'Todas', '#/acessos/cofre/gestao'], ['uso', 'Quem usou', '#/acessos/cofre/uso'], ['config', 'Regras', '#/acessos/cofre/config']], atual, 'Cofre');

/* ============================================================
   AS CONTAS QUE VOCÊ USA
   Entrar e copiar é o gesto que mais se repete: usuário, senha e código
   ficam na própria linha, sem abrir nada.
   ============================================================ */
function cofMinhas(destaque){
  const l = (cof.lista || []).filter(c => c.ativo || c.mantem), cat = c => c.item_categoria || 'outros', cats = [...new Set(l.map(cat))].sort((a, b) => (a === 'sistema' ? -1 : b === 'sistema' ? 1 : a.localeCompare(b, 'pt')));
  const pede = l.filter(c => c.mantem && COF_SIT[c.situacao]?.[2]);
  $('#main').innerHTML = UI.cab({ titulo:'Cofre de senhas', guia:l.length ? 'As contas que a equipe divide. Cada vez que alguém vê ou copia uma senha, fica registrado.' : 'Ainda não há conta para você.', acoes:cof.gestor ? [`<a class="btn solid" href="#/acessos/cofre/nova">${UI.ic('mais')}Nova conta</a>`] : [] }) + cofSecoes('minhas')
    + (pede.length ? `<div class="n-nota atencao" id="cof-pede"><b>${pede.length === 1 ? 'Uma senha que você mantém precisa ser trocada.' : `${acsNumero(pede.length, '', 'senhas que você mantém precisam ser trocadas', true)}.`}</b><div class="n-acoes">${pede.map(c => `<button type="button" class="btn ghost mini" onclick="cofTrocar('${esc(c.id)}')">${esc(cofNome(c))}</button>`).join('')}</div></div>` : '')
    + (l.length ? `<section class="n-superficie cof-topo"><div class="n-barra"><div class="n-busca">${UI.ic('buscar')}<input id="cof-busca" type="search" placeholder="Buscar por nome, usuário ou endereço" aria-label="Buscar no cofre" autocomplete="off" oninput="cofFiltrar(this.value)"></div><span class="total" id="cof-n" aria-live="polite">${l.length === 1 ? 'Uma conta' : `${l.length} contas`}</span></div>
      ${cats.map(k => `<section class="cof-sec" data-cat="${esc(k)}"><h2>${esc(CAT_ACESSO[k] || (k === 'outros' ? 'Outros' : k))}</h2><div class="cof-lista">${l.filter(c => cat(c) === k).map(cofCartao).join('')}</div></section>`).join('')}
      <div id="cof-nada" hidden>${UI.vazio({ titulo:'Nenhuma conta com esse nome', texto:'Se ela existe e não aparece, peça o acesso ao sistema.', acaoHtml:`<a class="btn ghost" href="${acsPedir()}">Pedir um acesso</a>` })}</div></section>`
    : UI.vazio({ titulo:'Nenhuma conta para você no cofre', texto:'As contas aparecem para quem está em um dos grupos delas e para quem tem o acesso ao sistema.', acaoHtml:`<a class="btn ghost" href="${acsPedir()}">Pedir um acesso</a>${cof.gestor ? ' <a class="btn solid" href="#/acessos/cofre/gestao">Cadastrar as contas</a>' : ''}` }));
  const el = destaque && document.getElementById('cof-' + destaque); if (el){ el.classList.add('destaque'); el.scrollIntoView({ block:'center' }); }
}
function cofFiltrar(t){
  const q = norm(t || ''); let n = 0;
  document.querySelectorAll('.cof-card').forEach(el => { el.hidden = !!q && !norm(el.dataset.busca || '').includes(q); n += !el.hidden; });
  document.querySelectorAll('.cof-sec').forEach(s => { s.hidden = ![...s.querySelectorAll('.cof-card')].some(el => !el.hidden); });
  $('#cof-nada').hidden = n > 0; $('#cof-n').textContent = n === 1 ? 'Uma conta' : `${n} contas`;
}
function cofPrazo(c){
  if (!c.tem_senha) return c.mantem ? 'Sem senha no cofre. Use "Pôr a senha".' : 'Sem senha no cofre.';
  const troca = c.trocada_em ? `Trocada em ${UI.dataCurta(c.trocada_em)}${c.trocada_nome ? ` por ${c.trocada_nome}` : ''}` : '';
  return `${[troca, c.vence_em ? `${new Date(c.vence_em) < new Date() ? 'a troca venceu em' : 'troca até'} ${UI.dataCurta(c.vence_em)}` : 'sem prazo de troca'].filter(Boolean).join(', ')}.`;
}
const COF_PONTOS = '••••••••••••';
function cofCartao(c){
  const id = esc(c.id), nome = esc(cofNome(c)), url = linkSeguro(c.url) ? c.url : null;
  const bt = (ic, rot, faz, x = '') => `<button type="button" class="n-bic" aria-label="${rot}" data-dica="${rot}" onclick="${faz}"${x}>${UI.ic(ic)}</button>`;
  return `<article class="cof-card${c.ativo ? '' : ' off'}" id="cof-${id}" data-busca="${esc([c.item_nome, c.rotulo, c.usuario, cofHost(c.url)].filter(Boolean).join(' '))}">
    <div class="cof-hd">${UI.quadro(c.item_categoria === 'local' ? 'porta' : 'cofre', { tom:'lumen' })}<div><h3>${esc(c.item_nome)}${c.rotulo ? `<span class="rot">${esc(c.rotulo)}</span>` : ''}</h3>
      <p class="mt">${url ? `<a class="acs-liga" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(cofHost(url))}</a>` : ''}<span>${esc(maiuscula(COF_VIA[c.via] || ''))}</span></p>${c.instrucoes ? `<p class="cof-instr">${esc(c.instrucoes)}</p>` : ''}</div></div>
    <div class="cof-campos">
      <div class="cof-campo"><span class="lb">Usuário</span><span class="vl">${c.usuario ? `<span class="v">${esc(c.usuario)}</span>${bt('copiar', 'Copiar o usuário', `cofCopiarUsuario('${id}')`)}` : '<span class="v dim">nenhum</span>'}</span></div>
      <div class="cof-campo"><span class="lb">Senha</span><span class="vl">${c.tem_senha ? `<span class="v cof-sen" id="cofs-${id}">${COF_PONTOS}</span><span class="cof-anel" hidden><b></b></span>${bt('ver', 'Mostrar a senha', `cofVer('${id}')`, ` id="cofv-${id}"`)}${bt('copiar', 'Copiar a senha', `cofCopiar('${id}','senha')`)}` : '<span class="v dim">nenhuma no cofre</span>'}</span></div>
      ${c.tem_totp ? `<div class="cof-campo" id="cofc-${id}"><span class="lb">Código de duas etapas</span><span class="vl"><button type="button" class="btn ghost mini" onclick="cofCodigo('${id}')">Gerar o código</button></span></div>` : ''}
    </div>
    <div class="cof-pe"><span class="cof-sit">${cofEstado(c)}<small>${esc(cofPrazo(c))}</small></span><span class="n-acoes">${c.tem_notas ? `<button type="button" class="btn mini" onclick="cofNotas('${id}')">Notas secretas</button>` : ''}${c.mantem ? `<button type="button" class="btn ${COF_SIT[c.situacao]?.[2] || !c.tem_senha ? 'ghost ' : ''}mini" onclick="cofTrocar('${id}')">${c.tem_senha ? 'Trocar a senha' : 'Pôr a senha'}</button><button type="button" class="n-bic" aria-label="Mais ações de ${nome}" onclick="cofMenu(this,'${id}')">${UI.ic('opcoes')}</button>` : ''}</span></div>
  </article>`;
}
function cofMenu(bt, id){
  const c = cofPorId(id), i = cofItem(c); NRO.menu(bt, [{ texto:'Editar', icone:'editar', href:'#/acessos/cofre/editar/' + id }, { texto:'Quem usou', icone:'historico', fazer:() => cofUso(id) }, c.tem_anterior && { texto:'Senha anterior', icone:'desfazer', fazer:() => cofAnterior(id) }, i?.chave && { texto:'Ver o sistema', icone:'sistema', href:'#/acessos/sistemas/' + encodeURIComponent(i.chave) }].filter(Boolean));
}

/* ---------------- o segredo sai ----------------
   Visto, some sozinho em 20 segundos, com a contagem à vista. Copiado, a
   área de transferência é limpa em 60; com o portal em segundo plano o
   navegador não deixa, e a limpeza sai quando a pessoa volta. */
const COF_MOSTRA_S = 20, COF_LIMPA_S = 60;
async function cofRevelar(id, campo, acao){
  const { data, error } = await sb.rpc('cofre_revelar', { p_id:id, p_campo:campo, p_acao:acao }).then(x => x, e => ({ error:e }));
  if (error || data?.status !== 'ok'){ toast(cofMotivo(data, error, 'Não foi possível abrir o cofre'), true); return null; }
  return data.valor;
}
async function cofCopiarTexto(texto){
  try { await navigator.clipboard.writeText(texto); }
  catch(e){ const ta = document.createElement('textarea'); ta.value = texto; ta.setAttribute('readonly', ''); ta.className = 'sr'; (document.querySelector('dialog[open]') || document.body).appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
}
function cofLimpar(){
  if (!document.hasFocus()) return window.addEventListener('focus', cofLimpar, { once:true });
  navigator.clipboard?.writeText('').catch(() => {});
}
async function cofParaAreaDeTransferencia(texto, feito){
  await cofCopiarTexto(texto); clearTimeout(cof.limpeza); window.removeEventListener('focus', cofLimpar);
  cof.limpeza = setTimeout(cofLimpar, COF_LIMPA_S * 1000);
  toast(`${feito}. A área de transferência é limpa em ${COF_LIMPA_S} segundos.`);
}
async function cofCopiar(id, campo){
  const v = await cofRevelar(id, campo, 'copiar');
  if (v != null) cofParaAreaDeTransferencia(v, campo === 'anterior' ? 'Senha anterior copiada' : campo === 'notas' ? 'Notas copiadas' : 'Senha copiada');
}
async function cofCopiarUsuario(id){ const c = cofPorId(id); if (!c?.usuario) return; await cofCopiarTexto(c.usuario); toast('Usuário copiado.'); }
async function cofVer(id){
  const el = document.getElementById('cofs-' + id), bt = document.getElementById('cofv-' + id); if (!el) return;
  if (el.classList.contains('aberta')) return cofEsconder(id);
  const v = await cofRevelar(id, 'senha', 'ver'); if (v == null || !el.isConnected) return;
  el.textContent = v; el.classList.add('aberta'); if (bt){ bt.innerHTML = UI.ic('ocultar'); bt.setAttribute('aria-label', 'Esconder a senha'); bt.dataset.dica = 'Esconder a senha'; }
  cofContar(el.nextElementSibling, COF_MOSTRA_S, COF_MOSTRA_S);
  clearTimeout(cof.esconde.get(id)); cof.esconde.set(id, setTimeout(() => cofEsconder(id), COF_MOSTRA_S * 1000));
}
function cofEsconder(id){
  const el = document.getElementById('cofs-' + id), bt = document.getElementById('cofv-' + id); clearTimeout(cof.esconde.get(id)); cof.esconde.delete(id);
  if (el){ el.textContent = COF_PONTOS; el.classList.remove('aberta'); const an = el.nextElementSibling; if (an?.matches('.cof-anel')) an.hidden = true; }
  if (bt){ bt.innerHTML = UI.ic('ver'); bt.setAttribute('aria-label', 'Mostrar a senha'); bt.dataset.dica = 'Mostrar a senha'; }
}
/* o anel que esvazia: quanto falta para a senha sumir ou o código vencer */
function cofContar(anel, resta, total, fim){
  if (!anel?.matches('.cof-anel')) return; const ate = Date.now() + resta * 1000; clearInterval(anel._t); anel.hidden = false;
  const passo = () => { const r = Math.max(0, Math.round((ate - Date.now()) / 1000)); if (!anel.isConnected || anel.hidden) return clearInterval(anel._t); anel.style.setProperty('--p', String(r / total)); anel.querySelector('b').textContent = r; anel.title = `Mais ${r} segundos`; if (r <= 0){ clearInterval(anel._t); fim?.(); } };
  passo(); anel._t = setInterval(passo, 1000);
}
async function cofNotas(id){
  const v = await cofRevelar(id, 'notas', 'ver'); if (v == null) return;
  const d = NRO.janela(`<h3>Notas secretas de ${esc(cofNome(cofPorId(id)))}</h3><p>Códigos de recuperação e perguntas de segurança. Você ter aberto ficou registrado.</p><pre class="cof-notas">${esc(v)}</pre>
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button><button type="button" class="btn solid" id="cof-nt">${UI.ic('copiar')}Copiar</button></div>`);
  d.querySelector('#cof-nt').onclick = () => cofCopiar(id, 'notas');
}
function cofAnterior(id){
  const c = cofPorId(id); if (!c) return;
  NRO.janela(`<h3>Senha anterior de ${esc(cofNome(c))}</h3><p>Guardada até ${esc(UI.dataCurta(c.anterior_ate))}, para o caso de o serviço não ter aceitado a troca. Se a nova já funciona, esta não serve para mais nada.</p>
    <div class="cof-campo solto"><span class="lb">Senha anterior</span><span class="vl"><span class="v cof-sen" id="cofant">${COF_PONTOS}</span><span class="cof-anel" hidden><b></b></span><button type="button" class="n-bic" aria-label="Mostrar" onclick="cofVerAnterior('${esc(id)}')">${UI.ic('ver')}</button><button type="button" class="n-bic" aria-label="Copiar a senha anterior" onclick="cofCopiar('${esc(id)}','anterior')">${UI.ic('copiar')}</button></span></div>
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Fechar</button></div>`);
}
async function cofVerAnterior(id){
  const v = await cofRevelar(id, 'anterior', 'ver'), el = $('#cofant'); if (v == null || !el) return;
  el.textContent = v; el.classList.add('aberta'); cofContar(el.nextElementSibling, COF_MOSTRA_S, COF_MOSTRA_S, () => { el.textContent = COF_PONTOS; el.classList.remove('aberta'); el.nextElementSibling.hidden = true; });
}

/* ---------------- o código de duas etapas ----------------
   Cada código pedido é um registro no uso da conta: não se renova sozinho.
   Vencido, o botão pede outro. */
const cofCodigoFmt = c => String(c || '').length === 8 ? c.slice(0, 4) + ' ' + c.slice(4) : String(c || '').replace(/^(\d{3})(\d+)$/, '$1 $2');
async function cofCodigo(id){
  const vl = document.querySelector(`#cofc-${id} .vl`); if (!vl) return; const bt = vl.querySelector('.btn');
  const { data, error } = await NRO.ocupado(bt, () => sb.rpc('cofre_codigo', { p_id:id }).then(x => x, e => ({ error:e })));
  if (error || data?.status !== 'ok') return toast(cofMotivo(data, error, 'Não foi possível gerar o código'), true);
  const cod = esc(cofCodigoFmt(data.codigo));
  vl.innerHTML = `<span class="v cof-cod" data-cod="${esc(data.codigo)}">${cod}</span><span class="cof-anel"><b></b></span><button type="button" class="n-bic" aria-label="Copiar o código" data-dica="Copiar o código" onclick="cofCopiarCodigo('${id}')">${UI.ic('copiar')}</button>`;
  cofContar(vl.querySelector('.cof-anel'), Number(data.restante), Number(data.periodo) || 30, () => { vl.innerHTML = `<span class="v cof-cod venceu">${cod}</span><button type="button" class="btn ghost mini" onclick="cofCodigo('${id}')">Outro código</button>`; });
}
function cofCopiarCodigo(id){ const cod = document.querySelector(`#cofc-${id} .cof-cod:not(.venceu)`)?.dataset.cod; if (cod) cofParaAreaDeTransferencia(cod, 'Código copiado'); }

/* ---------------- quem usou uma conta ---------------- */
async function cofUso(id){
  const d = NRO.folha({ titulo:'Quem usou', subtitulo:cofNome(cofPorId(id)), corpoHtml:UI.esqueleto(4) }), { data, error } = await sb.rpc('cofre_log_ler', { p_id:id, p_limite:100 }).then(x => x, e => ({ error:e })); if (!d.isConnected) return;
  d.querySelector('.n-folha-corpo').innerHTML = error ? acsSemLeitura({ status:'erro' }, 'o registro de uso') : (data || []).length ? UI.tempo(data.map(l => ({ autor:cofPessoa(l), quando:l.criado_em, icone:'cofre', textoHtml:`<b>${esc(l.nome || 'Alguém')}</b> ${esc(COF_ACAO[l.acao] || l.acao)}${l.detalhe ? `: ${esc(l.detalhe)}` : ''}` }))) : UI.vazio({ titulo:'Ninguém usou esta conta ainda', texto:'Cada senha vista, copiada ou trocada aparece aqui.' });
}
const cofPessoa = l => { const m = (state.membros || []).find(x => x.registro === l.registro || x.nome === l.nome); return m ? { registro:m.registro, nome:m.nome, foto_url:m.foto_url } : l.nome ? { nome:l.nome } : null; };

/* ============================================================
   O GERADOR DE SENHAS
   Sorteio do crypto do navegador, sem viés (rejeição), com ao menos um
   caractere de cada conjunto marcado. "Sem parecidos" tira os que se
   confundem ao ditar ou digitar: 0 e O, 1, l e I.
   ============================================================ */
const COF_CONJ = {
  mai: ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'IO'], min: ['abcdefghijkmnopqrstuvwxyz', 'l'],
  num: ['23456789', '01'], sim: ['!@#$%&*+-=?_.:', '']
};
const cofGer = { tam:20, mai:true, min:true, num:true, sim:true, claros:true };
function cofSorteio(n){
  const lim = Math.floor(0x100000000 / n) * n, b = new Uint32Array(1);
  do { crypto.getRandomValues(b); } while (b[0] >= lim);
  return b[0] % n;
}
function cofGerarSenha(o = cofGer){
  const conj = Object.keys(COF_CONJ).filter(k => o[k]).map(k => COF_CONJ[k][0] + (o.claros ? '' : COF_CONJ[k][1]));
  if (!conj.length) conj.push(COF_CONJ.min[0]);
  const tam = Math.max(8, Math.min(128, Number(o.tam) || 20));
  const todos = conj.join('');
  const s = conj.map(c => c[cofSorteio(c.length)]);
  while (s.length < tam) s.push(todos[cofSorteio(todos.length)]);
  for (let i = s.length - 1; i > 0; i--){ const j = cofSorteio(i + 1); [s[i], s[j]] = [s[j], s[i]]; }
  return s.join('');
}
/* a força, em bits: o tamanho vezes o log2 do alfabeto que se vê */
function cofForca(senha){
  const s = String(senha || '');
  if (!s) return { bits:0, l:'' };
  let n = 0;
  if (/[a-z]/.test(s)) n += 26; if (/[A-Z]/.test(s)) n += 26; if (/\d/.test(s)) n += 10; if (/[^a-zA-Z\d]/.test(s)) n += 20;
  const bits = Math.round(s.length * Math.log2(Math.max(n, 2)));
  return { bits, l: bits >= 100 ? 'muito forte' : bits >= 75 ? 'forte' : bits >= 55 ? 'razoável' : 'fraca',
           c: bits >= 75 ? 'ok' : bits >= 55 ? 'warn' : 'bad' };
}
/* o campo com o gerador: alvo é o id do <input> */
function cofGerador(alvo){
  return `<div class="cof-ger"><div class="cof-ger-cp"><input id="${alvo}" autocomplete="off" spellcheck="false" autocapitalize="off" data-lpignore="true" data-1p-ignore oninput="cofMedir('${alvo}')" aria-label="Senha">
      <button type="button" class="n-bic" aria-label="Gerar outra senha" data-dica="Gerar outra" onclick="cofNova('${alvo}')">${UI.ic('atualizar')}</button><button type="button" class="n-bic" aria-label="Copiar a senha gerada" data-dica="Copiar" onclick="cofCopiarCampo('${alvo}')">${UI.ic('copiar')}</button></div>
    <p class="cof-forca" id="${alvo}-forca" aria-live="polite"></p>
    <div class="cof-ger-op"><label class="cof-tam">Tamanho <input type="range" min="12" max="64" value="${cofGer.tam}" aria-label="Tamanho da senha" oninput="cofGer.tam = +this.value; this.nextElementSibling.textContent = this.value; cofNova('${alvo}')"><b>${cofGer.tam}</b></label>
      ${[['mai', 'A–Z'], ['min', 'a–z'], ['num', '0–9'], ['sim', '!@#'], ['claros', 'Sem parecidos']].map(([k, r]) => `<label class="check"><input type="checkbox" ${cofGer[k] ? 'checked' : ''} onchange="cofGer.${k} = this.checked; cofNova('${alvo}')"> ${r}</label>`).join('')}</div></div>`;
}
function cofNova(alvo){ const el = document.getElementById(alvo); if (!el) return; el.value = cofGerarSenha(); cofMedir(alvo); }
function cofMedir(alvo){
  const el = document.getElementById(alvo), f = cofForca(el?.value), out = document.getElementById(alvo + '-forca');
  if (out) out.innerHTML = f.bits ? `${UI.medida(f.bits >= 100 ? 4 : f.bits >= 75 ? 3 : f.bits >= 55 ? 2 : 1, 4, maiuscula(f.l), { cls:f.c })}, ${f.bits} bits, ${el.value.length} caracteres` : '';
}
function cofCopiarCampo(alvo){ const v = document.getElementById(alvo)?.value; if (v) cofParaAreaDeTransferencia(v, 'Senha copiada'); }

/* ---------------- trocar a senha ---------------- */
function cofTrocar(id){
  const c = cofPorId(id); if (!c) return; const dias = cof.cfg?.anterior_dias ?? 30, url = linkSeguro(c.url) ? c.url : null;
  const d = NRO.janela(`<h3>${c.tem_senha ? 'Trocar a senha' : 'Pôr a senha'} de ${esc(cofNome(c))}</h3>
    <ol class="acs-passos cof-passos"><li><span>Copie a senha nova, que o cofre já gerou.</span></li><li><span>${c.tem_senha ? 'Troque no serviço' : 'Cadastre no serviço'}${url ? `: <a class="acs-liga" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(cofHost(url))}</a>` : ''}. ${c.tem_senha ? `Se ele pedir a atual, <button type="button" class="acs-liga" onclick="cofCopiar('${esc(id)}','senha')">copie a atual</button>.` : ''}</span></li>
      <li><span>Volte aqui e registre.${c.tem_senha && dias ? ` A atual fica guardada por ${dias} dias.` : ''}</span></li></ol>
    ${cofGerador('cof-nova')}<p class="n-erro" id="cof-t-erro" role="alert"></p>
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button><button type="button" class="btn solid" id="cof-t-btn">Já troquei, registrar</button></div>`);
  d.querySelector('#cof-t-btn').onclick = () => cofTrocarGrava(id, d); cofNova('cof-nova');
  d.querySelector('.cof-ger-cp button:last-child').focus();   // o primeiro passo é copiar
}
async function cofTrocarGrava(id, d){
  const nova = $('#cof-nova')?.value || '', err = $('#cof-t-erro'); err.textContent = ''; if (!nova) return err.textContent = 'Gere ou escreva a senha nova.';
  const { data, error } = await NRO.ocupado($('#cof-t-btn'), () => sb.rpc('cofre_trocar_senha', { p_id:id, p_nova:nova }).then(x => x, e => ({ error:e })));
  if (error) return err.textContent = cofMotivo(null, error, 'Não foi possível registrar');
  if (data?.status === 'invalido') return err.textContent = data.motivo === 'igual' ? 'É a mesma senha que já está no cofre.' : COF_CAMPO.senha;
  if (data?.status !== 'ok') return err.textContent = cofMotivo(data, null, 'Não foi possível registrar');
  d.close(); toast(data.vence_em ? `Senha registrada. A próxima troca é até ${UI.dataCurta(data.vence_em)}.` : 'Senha registrada.'); acsDeNovo();
}

/* ---------------- a busca ---------------- */
registrarBusca({
  fonte:'cofre', rotulo:'Cofre de senhas',
  buscar:termo => { const t = norm(termo); return (cof.lista || []).filter(c => norm(cofNome(c)).includes(t) || norm(c.usuario || '').includes(t) || norm(cofHost(c.url)).includes(t))
    .slice(0, 6).map(c => ({ ic:'cofre', titulo:cofNome(c), sub:[c.usuario, cofHost(c.url)].filter(Boolean).join(', ') || 'Cofre de senhas', href:'#/acessos/cofre/' + c.id, peso:3 })); }
});
