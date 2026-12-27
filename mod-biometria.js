/* ============================================================
   MÓDULO · ACESSO BIOMÉTRICO AO LABBIO (2.19.1, ficha L6)
   O pedido do membro (#/servicos/biometria): pedido, dados e foto.
   Também serve o bloco do Pessoal no card da solicitação.
   Contrato: fichas/CONTRATO-LABBIO.md ("Pedido de biometria").

   Depende da casca para: UI, NRO, sb, $, esc, state, toast, falha,
   fmtDT, etapas, TEMPOS, motivoRPC.
   ============================================================ */
const bio = { d:null, passo:'pedido', just:'', tempo:'', stream:null, blob:null, enviando:false,
  vez:0, timer:null, origem:null, semVerificacao:false };   // 2.19.2: a verificação ao vivo (mod-biometria-rosto.js)
const BIO_PASSOS = [['pedido', 'Pedido'], ['dados', 'Dados'], ['foto', 'Foto']];
const BIO_EVENTO = { pessoal:'Enviado ao Pessoal', labbio:'Encaminhado ao LABBIO', devolvido:'Devolvido para correção', negado_pessoal:'Negado',
  negado_labbio:'Negado', concedido:'Acesso cadastrado', cancelado:'Cancelado', rascunho:'Em rascunho' };
const BIO_CAMPOS = { nome_civil:'Nome civil', cpf:'CPF', matricula:'Matrícula', nome:'Nome', confirmado_em:'Dados conferidos em' };
const BIO_ABERTO = ['rascunho', 'pessoal', 'labbio', 'devolvido'];
const BIO_ERRO = { foto_pendente:'A foto não chegou. Tente de novo.', dados_pendentes:'Confira seus dados antes de enviar.',
  conflito:'O pedido mudou em outra tela. Recarregue.', encerrado:'Este pedido já foi encerrado.' };

/* a trilha: uma linha por movimento, o último em destaque (também no card do Pessoal) */
const BIO_ICONE = { rascunho:'formulario', pessoal:'enviar', labbio:'labbio', devolvido:'desfazer', negado_pessoal:'fechar', negado_labbio:'fechar', concedido:'visto', cancelado:'fechar' };
function bioTrilha(p){
  const ev = (p?.eventos || []);
  if (!ev.length) return '<p class="n-ajuda">Nenhum movimento ainda.</p>';
  return `<ol class="n-tempo bio-trilha">${ev.map((e, i) => `<li${i === ev.length - 1 ? ' class="atual" aria-current="step"' : ''}><span class="n-marco">${UI.ic(BIO_ICONE[e.para] || 'registro')}</span>
    <div><p><b>${esc(BIO_EVENTO[e.para] || e.para)}</b>${e.ator_nome ? ` por ${esc(e.ator_nome)}` : ''} <time datetime="${esc(e.quando)}">${esc(UI.quando(e.quando))}</time></p>
    ${e.motivo ? `<div class="fala">${esc(e.motivo)}</div>` : ''}</div></li>`).join('')}</ol>`;
}
function bioParar(){
  try { bio.stream?.getTracks().forEach(t => t.stop()); } catch(_){}
  bio.stream = null;
  clearTimeout(bio.timer); bio.vez++;   // para a verificação ao vivo
}
window.addEventListener('hashchange', bioParar);

async function pageBiometria(sub2){
  bioParar();
  const topo = UI.cab({ titulo:'Acesso biométrico ao LABBIO', voltar:['Solicitações', '#/pedidos'] });
  $('#main').innerHTML = topo + UI.esqueleto(4);
  try{
    const { data, error } = await sb.rpc('labbio_pedido_meu');
    if (error) throw error;
    if (data?.status !== 'ok'){ $('#main').innerHTML = topo + `<section class="n-superficie">${data?.status === 'sem_registro'
      ? UI.vazio({ titulo:'Sua conta ainda não está ligada a uma ficha', texto:'Fale com o Depto. de Pessoal, que faz a ligação.' }) : UI.vazio({ titulo:'O pedido não abriu', texto:'Não foi possível abrir o pedido agora.' })}</section>`; return; }
    bio.d = data;
    if (data.tem_acesso){ $('#main').innerHTML = topo + UI.feito({ titulo:'Você já tem acesso biométrico ao LABBIO', texto:'Não há nada a pedir.', acaoHtml:'<a class="btn ghost" href="#/acessos">Ver os meus acessos</a>' }); return; }
    const p = data.pedido, aberto = p && BIO_ABERTO.includes(p.etapa);
    /* pedido que já está com o Pessoal ou com o LABBIO: só a trilha */
    if (aberto && ['pessoal', 'labbio'].includes(p.etapa)) return bioAcompanhar(topo, p);
    if (!bio.just && p?.justificativa) bio.just = p.justificativa;
    if (!bio.tempo && p?.tempo) bio.tempo = p.tempo;
    bio.passo = BIO_PASSOS.some(([k]) => k === sub2) ? sub2 : 'pedido';
    bioFluxo(topo, aberto ? p : null);
  }catch(e){
    $('#main').innerHTML = topo + UI.nota('erro', `<b>O pedido não carregou.</b> ${esc(e.message)}. <div class="n-acoes"><button type="button" class="btn ghost mini" onclick="pageBiometria()">Tentar de novo</button></div>`);
  }
}

/* a barra de progresso da análise (2.19.2): enviado, Pessoal, LABBIO, acesso cadastrado */
const BIO_PROGRESSO = [['enviado', 'Enviado'], ['pessoal', 'Depto. de Pessoal'], ['labbio', 'LABBIO'], ['concedido', 'Acesso cadastrado']];
function bioProgresso(p){
  const atual = { pessoal:'pessoal', labbio:'labbio', concedido:'concedido', negado_pessoal:'pessoal', negado_labbio:'labbio',
    devolvido: p.devolvido_por === 'labbio' ? 'labbio' : 'pessoal' }[p.etapa] || 'enviado';
  const i = BIO_PROGRESSO.findIndex(([k]) => k === atual), parado = /^negado|devolvido/.test(p.etapa);
  const pct = Math.round((p.etapa === 'concedido' ? 1 : i / (BIO_PROGRESSO.length - 1)) * 100);
  const msg = { pessoal:'O Depto. de Pessoal está analisando o pedido.', labbio:'Aprovado pelo Pessoal. O LABBIO vai cadastrar a sua biometria.',
    concedido:'O LABBIO cadastrou a sua biometria.', negado_pessoal:'Negado pelo Depto. de Pessoal.', negado_labbio:'Negado pelo LABBIO.',
    devolvido:'Devolvido para correção.' }[p.etapa] || '';
  return `<div class="bio-prog${parado ? ' parado' : ''}" role="group" aria-label="Andamento do pedido">
    <div class="bio-prog-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-valuetext="${esc(msg)}"><span style="width:${pct}%"></span></div>
    <ol>${BIO_PROGRESSO.map(([k, rot], j) => `<li class="${j < i || p.etapa === 'concedido' ? 'feita' : j === i ? 'atual' : ''}"${j === i ? ' aria-current="step"' : ''}>${esc(rot)}</li>`).join('')}</ol>
    <p>${esc(msg)}</p></div>`;
}
function bioAcompanhar(topo, p){
  $('#main').innerHTML = topo + `<div class="n-objeto"><section class="n-superficie"><div class="n-sup-topo"><h2>${esc(BIO_EVENTO[p.etapa] || p.etapa)}</h2>${p.protocolo ? `<span class="n-cod">${esc(p.protocolo)}</span>` : ''}</div>
      ${bioProgresso(p)}
      <div class="n-acoes bio-pe"><button class="btn ghost" type="button" onclick="bioCancelar('${esc(p.id)}')">Cancelar o pedido</button></div></section>
    <aside class="n-lateral"><section class="n-superficie"><div class="n-sup-topo"><h2>O que aconteceu</h2></div>${bioTrilha(p)}</section></aside></div>`;
}
async function bioCancelar(id){
  if (!await NRO.perguntar({ titulo:'Cancelar o pedido?', texto:'O pedido deixa de andar. Você pode abrir outro depois.', botao:'Cancelar o pedido', cancelar:'Manter', perigo:true })) return;
  try{
    const { data, error } = await sb.rpc('labbio_pedido_cancelar', { p_id:id });
    if (error) throw error;
    if (data?.status !== 'ok') throw new Error(data?.status || 'falhou');
    bio.just = ''; bio.tempo = ''; toast('Pedido cancelado.'); pageBiometria();
  }catch(e){ falha(e, 'Não foi possível cancelar'); }
}

function bioFluxo(topo, p){
  const rota = k => '#/servicos/biometria/' + k;
  const dev = p?.etapa === 'devolvido'
    ? UI.nota('atencao', `<b>Devolvido para correção${p.devolvido_por === 'labbio' ? ' pelo LABBIO' : ' pelo Pessoal'}.</b> ${esc((p.eventos || []).filter(e => e.para === 'devolvido').at(-1)?.motivo || '')}`) : '';
  const i = BIO_PASSOS.findIndex(([k]) => k === bio.passo);
  const corpo = { pedido:bioPassoPedido, dados:bioPassoDados, foto:bioPassoFoto }[bio.passo](p);
  const acoes = [bio.passo === 'pedido' ? '<button class="btn solid" type="button" id="bio-continuar" onclick="bioContinuarPedido()">Continuar</button>'
    : bio.passo === 'dados' && bio.d.dados ? `<a class="btn solid" href="${rota('foto')}">Continuar</a>` : '',
    i > 0 ? `<a class="btn" href="${rota(BIO_PASSOS[i - 1][0])}">Voltar</a>` : ''].join('');
  const lado = (bio.passo === 'foto' ? `<section class="n-superficie bio-req"><div class="n-sup-topo"><h2>A foto precisa ter</h2></div><ul>${BIO_REQUISITOS.map(r => `<li>${UI.ic('visto', 'p')}<span>${esc(r)}</span></li>`).join('')}</ul></section>` : '')
    + (p ? `<section class="n-superficie"><div class="n-sup-topo"><h2>O que aconteceu</h2></div>${bioTrilha(p)}</section>` : '');
  $('#main').innerHTML = topo + dev + `<div class="n-objeto"><section class="n-superficie bio-passo">${etapas(BIO_PASSOS, bio.passo, rota)}${corpo}${acoes ? `<div class="n-acoes bio-pe">${acoes}</div>` : ''}</section>
    ${lado ? `<aside class="n-lateral">${lado}</aside>` : ''}</div>`;
  if (bio.passo === 'foto') bioCamera();
}
function bioPassoPedido(){
  return `<h2>Por que e por quanto tempo</h2>
    <div class="fld"><label for="bio-just">Justificativa</label>
      <textarea id="bio-just" rows="3" placeholder="Atividade ou projeto que exige acesso ao laboratório" aria-describedby="bio-just-aj bio-erro" oninput="bio.just=this.value">${esc(bio.just)}</textarea>
      <p class="n-ajuda" id="bio-just-aj">Pelo menos 10 caracteres.</p></div>
    <div class="fld" id="bio-tempo"><span class="n-rot">Tempo de acesso</span>${UI.escolhas({ nome:'bio-t', rotulo:'Tempo de acesso', valor:bio.tempo, aoMudar:'bio.tempo=this.value', itens:TEMPOS.filter(t => t !== 'Outro').map(t => [t, t]) })}</div>
    <p class="n-erro" id="bio-erro" role="alert"></p>`;
}
async function bioContinuarPedido(){
  const er = $('#bio-erro'), bt = $('#bio-continuar'); er.textContent = '';
  if ((bio.just || '').trim().length < 10){ er.textContent = 'Escreva uma justificativa de pelo menos 10 caracteres.'; return; }
  if (!bio.tempo){ er.textContent = 'Escolha por quanto tempo precisa do acesso.'; return; }
  const p = bio.d.pedido;
  if (p && BIO_ABERTO.includes(p.etapa)){ location.hash = '#/servicos/biometria/dados'; return; }
  bt.disabled = true;
  try{
    const { data, error } = await sb.rpc('labbio_pedido_criar', { p_justificativa:bio.just.trim(), p_tempo:bio.tempo });
    if (error) throw error;
    if (data?.status === 'invalido'){ er.textContent = data.campo === 'tempo' ? 'Escolha por quanto tempo precisa do acesso.' : 'Escreva uma justificativa de pelo menos 10 caracteres.'; return; }
    if (data?.status === 'ja_tem_acesso'){ pageBiometria(); return; }
    if (!['ok', 'ja_existe'].includes(data?.status)) throw new Error(data?.status || 'falhou');
    bio.d.pedido = data.pedido; location.hash = '#/servicos/biometria/dados';
  }catch(e){ falha(e, 'Não foi possível abrir o pedido'); }
  finally{ bt.disabled = false; }
}
function bioPassoDados(){
  const d = bio.d.dados;
  if (!d) return `<h2>Primeiro, confira seus dados</h2><p class="bio-guia-tx">O cadastro na biometria usa o nome civil, o CPF e a matrícula.</p>
    <div class="n-acoes bio-pe"><a class="btn solid" href="#/conta/dados?de=biometria">Conferir meus dados</a></div>`;
  return `<h2>O que vai para o LABBIO</h2><p class="bio-guia-tx">Ele usa estes dados só para cadastrar o seu acesso.</p>
    ${UI.pares((bio.d.campos || Object.keys(BIO_CAMPOS)).filter(k => k in d && k !== 'confirmado_em').map(k => [BIO_CAMPOS[k] || k, esc(d[k])]))}
    <p class="n-ajuda bio-conf">Conferidos em ${fmtDT(d.confirmado_em)}. <a href="#/conta/dados?de=biometria">Corrigir</a></p>`;
}

/* a foto: câmera com verificação ao vivo, ou um arquivo sem verificação; prévia, refazer ou usar */
const BIO_REQUISITOS = ['Rosto de frente, inteiro, sem óculos escuros, boné ou máscara.',
  'Fundo claro e liso, de cor diferente da pele e do cabelo.',
  'Luz de frente, sem sombra de um lado só e sem contraluz.',
  'Só uma pessoa, sem filtros nem edição.',
  'JPEG ou PNG, até 5 MB. O centro da foto é recortado em um quadrado.'];
function bioPassoFoto(){
  return `<div class="bio-foto"><div class="bio-cena" id="bio-cena">
      <video id="bio-video" autoplay playsinline muted aria-label="Câmera"></video><span class="bio-guia" aria-hidden="true"></span>
      <canvas id="bio-canvas" width="720" height="720" hidden></canvas></div>
    <div class="bio-lado">
      <div id="bio-pela-camera"><h2>Pela câmera</h2>
        <div id="bio-sem-camera" hidden>${UI.nota('atencao', 'Não conseguimos usar a câmera. Libere o acesso no navegador, ou envie uma foto abaixo (o pedido fica salvo).')}</div>
        <div id="bio-verif"><p class="n-ajuda">Ela confere o rosto, o enquadramento, a luz e o contraste, no seu aparelho: a imagem não sai dele.</p>
          <div id="bio-checklist"></div><p class="bio-nota" id="bio-verif-nota" role="status"></p></div>
        <div class="n-acoes" id="bio-acoes"><button class="btn solid" type="button" id="bio-tirar" onclick="bioTirar()" disabled>${UI.ic('camera', 'p')}Tirar a foto</button></div></div>
      <div class="bio-upload" id="bio-upload"><h2>Ou envie uma foto</h2>
        <p class="n-ajuda">Sem verificação automática: o Pessoal e o LABBIO conferem os requisitos e podem devolver o pedido se a foto não servir.</p>
        <div class="fld"><label for="bio-arq">Escolher um arquivo</label><input id="bio-arq" type="file" accept="image/jpeg,image/png" onchange="bioArquivo(this.files[0])"></div></div>
      <p class="n-erro" id="bio-erro" role="alert"></p></div></div>`;
}
async function bioCamera(){
  bio.blob = null; bio.origem = null; bio.semVerificacao = false;
  try{
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('sem câmera');
    const s = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:'user' } });
    const v = $('#bio-video');
    if (!v || bio.passo !== 'foto'){ s.getTracks().forEach(t => t.stop()); return; }
    bio.stream = s; v.srcObject = s; await v.play().catch(() => {});
  }catch(_){
    $('#bio-sem-camera')?.removeAttribute('hidden');
    $('#bio-verif')?.setAttribute('hidden', ''); $('#bio-acoes')?.setAttribute('hidden', '');
    return;
  }
  /* a verificação ao vivo vem num módulo à parte; se ele não carregar, a câmera segue sem ela */
  try{
    await carregarModulo('biometria-rosto');
    $('#bio-checklist').innerHTML = bioChecklistHTML();
    bioVerificar();
  }catch(_){
    bio.semVerificacao = true;
    const n = $('#bio-verif-nota'); if (n) n.textContent = 'Não foi possível ligar a verificação automática. Confira os requisitos ao lado e tire a foto: o Pessoal e o LABBIO analisam o pedido.';
    const b = $('#bio-tirar'); if (b) b.disabled = false;
  }
}
function bioQuadro(origem, w, h){
  const c = $('#bio-canvas'), l = Math.min(w, h), ctx = c.getContext('2d');
  ctx.drawImage(origem, (w - l) / 2, (h - l) / 2, l, l, 0, 0, 720, 720);
}
function bioPrevia(){
  const c = $('#bio-canvas'), v = $('#bio-video'); if (!c) return;
  v.hidden = true; c.hidden = false; $('#bio-cena')?.classList.add('previa');
  ['#bio-verif', '#bio-upload', '#bio-sem-camera'].forEach(s => { const e = $(s); if (e) e.hidden = true; });
  const nota = bio.origem === 'arquivo' ? 'Foto enviada por arquivo, sem verificação automática. Confira os requisitos: o Pessoal e o LABBIO podem devolver o pedido se ela não servir.'
    : bio.semVerificacao ? 'Foto tirada sem a verificação automática. Confira os requisitos antes de usar.' : 'Foto tirada pela câmera, depois da verificação.';
  const a = $('#bio-acoes'); a.hidden = false;
  a.innerHTML = `<p class="n-ajuda" id="bio-origem-nota">${esc(nota)}</p>
    <button class="btn solid" type="button" id="bio-usar" onclick="bioUsar()">Usar esta foto</button>
    <button class="btn ghost" type="button" onclick="bioRefazer()">Refazer</button>`;
}
function bioTirar(){
  const v = $('#bio-video'); if (!v?.videoWidth) { $('#bio-erro').textContent = 'A câmera ainda não está pronta. Espere um instante.'; return; }
  bio.origem = 'camera'; bioQuadro(v, v.videoWidth, v.videoHeight); bioParar(); bioPrevia();
}
function bioArquivo(f){
  if (!f) return;
  if (!['image/jpeg', 'image/png'].includes(f.type) || f.size > 5 * 1024 * 1024){ $('#bio-erro').textContent = 'Use JPEG ou PNG de até 5 MB.'; return; }
  bioParar();   // o arquivo não passa pela verificação: a câmera e o laço ao vivo param
  const img = new Image(); img.onload = () => { bio.origem = 'arquivo'; bioQuadro(img, img.naturalWidth, img.naturalHeight); URL.revokeObjectURL(img.src); bioPrevia(); };
  img.onerror = () => { $('#bio-erro').textContent = 'Não foi possível ler a imagem.'; };
  img.src = URL.createObjectURL(f);
}
function bioRefazer(){ pageBiometria('foto'); }
async function bioUsar(){
  if (bio.enviando) return;
  const er = $('#bio-erro'), bt = $('#bio-usar'); er.textContent = ''; bio.enviando = true; bt.disabled = true;
  try{
    const p = bio.d.pedido, reg = state.perfil.registro;
    const blob = await new Promise(r => $('#bio-canvas').toBlob(r, 'image/jpeg', 0.9));
    if (!blob) throw new Error('não foi possível gerar a foto');
    const caminho = `${reg}/${p.id}/${p.versao}.jpg`;
    const up = await sb.storage.from('biometria').upload(caminho, blob, { contentType:'image/jpeg', upsert:true });
    if (up.error) throw up.error;
    const { data, error } = await sb.rpc('labbio_pedido_enviar', { p_id:p.id, p_versao:p.versao, p_foto_path:caminho,
      p_justificativa:(bio.just || '').trim() || null, p_tempo:bio.tempo || null });
    if (error) throw error;
    if (data?.status !== 'ok'){ er.textContent = BIO_ERRO[data?.status] || motivoRPC(data, null, 'Não foi possível enviar o pedido'); return; }
    bio.just = ''; bio.tempo = ''; toast('Pedido enviado ao Pessoal.'); pageBiometria();
  }catch(e){ er.textContent = 'Não foi possível enviar agora: ' + (e.message || e) + '.'; }
  finally{ bio.enviando = false; const b = $('#bio-usar'); if (b) b.disabled = false; }
}

/* ---------------- o Pessoal: o bloco no card da solicitação ---------------- */
async function bioPessoalBloco(id){
  const el = document.getElementById('bio-pessoal'); if (!el) return;
  try{
    const { data, error } = await sb.rpc('labbio_pedido_ler', { p_id:id });
    if (error || data?.status !== 'ok') throw error || new Error(data?.status);
    const p = data.pedido, env = p.enviada || {}, dados = env.dados || {};
    bio.pedidoPessoal = p;
    const meu = p.registro === state.perfil?.registro && state.perfil?.papel !== 'admin';
    const acoes = p.etapa === 'pessoal' && meu ? '<p class="n-ajuda">Este pedido é seu: outra pessoa do Depto. de Pessoal decide.</p>'
      : p.etapa === 'pessoal' ? `<p class="n-ajuda">Encaminhar não concede o acesso: o LABBIO cadastra a biometria e confirma no painel dele.</p>
      <div class="n-acoes"><button class="btn solid" type="button" onclick="bioPessoalAcao('encaminhar')">Encaminhar ao LABBIO</button>
        <button class="btn ghost" type="button" onclick="bioPessoalAcao('devolver')">Devolver para correção</button>
        <button class="btn perigo" type="button" onclick="bioPessoalAcao('negar')">Negar</button></div>`
      : `<p class="n-ajuda">Este pedido está em: ${esc(BIO_EVENTO[p.etapa] || p.etapa)}.</p>`;
    el.classList.add('bio-pessoal');
    el.innerHTML = `<h3>Pedido de acesso biométrico</h3>
      <div class="bio-pessoal-d"><div id="bio-pessoal-foto" class="n-ajuda">Carregando a foto…</div>
        ${UI.pares(Object.entries(dados).map(([k, v]) => [BIO_CAMPOS[k] || k, v == null || v === '' ? '' : esc(k === 'confirmado_em' ? fmtDT(v) : v)]))}</div>
      <h4>O que aconteceu</h4>${bioTrilha(p)}<div class="bio-pessoal-a">${acoes}</div>`;
    if (env.foto_path){
      const u = await sb.storage.from('biometria').createSignedUrl(env.foto_path, 120);
      const f = document.getElementById('bio-pessoal-foto');
      if (f) f.innerHTML = u.data?.signedUrl ? `<img src="${esc(u.data.signedUrl)}" alt="Foto enviada">` : 'Não foi possível abrir a foto agora.';
    } else document.getElementById('bio-pessoal-foto').textContent = 'Sem foto.';
  }catch(e){ el.innerHTML = UI.nota('erro', `<b>O pedido de biometria não carregou.</b>${e?.message ? ' ' + esc(e.message) + '.' : ''}`); }
}
function bioPessoalAcao(acao){
  if (acao === 'encaminhar') return bioPessoalEnviar(acao, null);
  const rot = acao === 'negar' ? 'Negar o pedido' : 'Devolver para correção';
  NRO.janela(`<h3>${rot}</h3><p>${acao === 'negar' ? 'A pessoa recebe o motivo, e o pedido se encerra.' : 'A pessoa recebe o motivo, corrige e envia de novo.'}</p>
    <form id="bio-motivo-f" onsubmit="event.preventDefault();bioPessoalEnviar('${acao}', $('#bio-motivo').value.trim())">
    <div class="fld"><label for="bio-motivo">Motivo</label><textarea id="bio-motivo" rows="3" aria-describedby="bio-motivo-erro"></textarea><p class="n-erro" id="bio-motivo-erro" role="alert"></p></div>
    <div class="n-acoes"><button type="button" class="btn" data-fecha="">Cancelar</button>
      <button type="submit" class="btn solid${acao === 'negar' ? ' perigo' : ''}">${rot}</button></div></form>`, { tamanho:'pequena' });
}
async function bioPessoalEnviar(acao, motivo){
  const p = bio.pedidoPessoal;
  if (acao !== 'encaminhar' && !motivo){ const e = $('#bio-motivo-erro'); if (e) e.textContent = 'Escreva o motivo.'; return; }
  try{
    const { data, error } = await sb.rpc('labbio_pedido_pessoal', { p_id:p.id, p_versao:p.versao, p_acao:acao, p_motivo:motivo || null });
    if (error) throw error;
    if (data?.status !== 'ok'){ const m = BIO_ERRO[data?.status] || motivoRPC(data, null, 'Não foi possível registrar'); const e = $('#bio-motivo-erro'); if (e) e.textContent = m; else toast(m, true); return; }
    $('#bio-motivo')?.closest('dialog')?.close(); toast(acao === 'encaminhar' ? 'Encaminhado ao LABBIO.' : acao === 'negar' ? 'Pedido negado.' : 'Pedido devolvido ao membro.');
    bioPessoalBloco(p.id);
  }catch(e){ falha(e, 'Não foi possível registrar'); }
}
