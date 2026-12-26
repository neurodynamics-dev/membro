/* ============================================================
   COFRE · CADASTRAR E GERIR
   Desce só para quem mantém uma conta ou gere o cofre. O segredo entra por
   aqui e não volta: depois de guardado, a senha sai pela lista, uma vez por
   pedido, e o código de duas etapas é calculado no banco.
   Usa de mod-cofre.js: cof, cofNome, cofPorId, cofGerador e as palavras.
   ============================================================ */

/* ============================================================
   A CHAVE DO CÓDIGO DE DUAS ETAPAS
   Chega colada, num link otpauth:// ou lida de uma imagem do QR Code. Aqui
   ela só é conferida: o código de agora, calculado no navegador, é o que o
   serviço pede para terminar de ligar.
   ============================================================ */
const COF_ALFA32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function cofBase32(s){
  const t = String(s || '').toUpperCase().replace(/[\s=-]/g, '');
  if (!t || /[^A-Z2-7]/.test(t)) return null;
  const out = []; let buf = 0, bits = 0;
  for (const ch of t){ buf = (buf << 5) | COF_ALFA32.indexOf(ch); bits += 5;
    if (bits >= 8){ bits -= 8; out.push((buf >>> bits) & 255); buf &= (1 << bits) - 1; } }
  return new Uint8Array(out);
}
async function cofTotp(segredo, o = {}){
  const chave = cofBase32(segredo); if (!chave || !crypto.subtle) return null;
  const periodo = Number(o.periodo) || 30, digitos = Number(o.digitos) || 6;
  const hash = { SHA1:'SHA-1', SHA256:'SHA-256', SHA512:'SHA-512' }[String(o.algoritmo || 'SHA1').toUpperCase()] || 'SHA-1';
  const t = Math.floor(Date.now() / 1000 / periodo);
  const msg = new ArrayBuffer(8), v = new DataView(msg);
  v.setUint32(0, Math.floor(t / 0x100000000)); v.setUint32(4, t >>> 0);
  const k = await crypto.subtle.importKey('raw', chave, { name:'HMAC', hash }, false, ['sign']);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', k, msg));
  const x = h[h.length - 1] & 15;
  const bin = ((h[x] & 127) << 24) | (h[x + 1] << 16) | (h[x + 2] << 8) | h[x + 3];
  return String(bin % 10 ** digitos).padStart(digitos, '0');
}
/* "otpauth://totp/Conta?secret=…&issuer=…" ou a chave solta */
function cofOtpauth(txt){
  const s = String(txt || '').trim();
  if (!s) return null;
  if (!/^otpauth:\/\//i.test(s)) return { segredo: s.toUpperCase().replace(/[\s=-]/g, ''), digitos:6, periodo:30, algoritmo:'SHA1' };
  let u; try { u = new URL(s); } catch(e){ return { erro:'link' }; }
  if (u.host.toLowerCase() !== 'totp') return { erro:'hotp' };
  const q = u.searchParams, rot = decodeURIComponent(u.pathname.replace(/^\//, ''));
  return { segredo:(q.get('secret') || '').toUpperCase().replace(/[\s=-]/g, ''), digitos:Number(q.get('digits') || 6),
    periodo:Number(q.get('period') || 30), algoritmo:(q.get('algorithm') || 'SHA1').toUpperCase(),
    emissor: q.get('issuer') || (rot.includes(':') ? rot.split(':')[0] : ''), conta: rot.includes(':') ? rot.split(':').slice(1).join(':').trim() : rot };
}
function cofTotpValido(o){
  return !!o && !o.erro && (cofBase32(o.segredo)?.length || 0) >= 10 && o.segredo.length >= 16
    && [6, 7, 8].includes(o.digitos) && [15, 30, 60].includes(o.periodo) && ['SHA1','SHA256','SHA512'].includes(o.algoritmo);
}
let cofTotpTimer = null;
async function cofTotpConferir(){
  const el = $('#cf-totp'), out = $('#cf-totp-ok'); if (!el || !out) return; clearInterval(cofTotpTimer);
  const o = cofOtpauth(el.value), ruim = t => { out.innerHTML = `<span class="ruim">${esc(t)}</span>`; };
  if (!o){ out.innerHTML = ''; return; } if (o.erro) return ruim(o.erro === 'hotp' ? 'Código por contador não aceito. Use código por tempo.' : 'Link inválido. Cole a chave.'); if (!cofTotpValido(o)) return ruim(COF_CAMPO.totp);
  const mostra = async () => {
    if (!out.isConnected) return clearInterval(cofTotpTimer);
    const cod = await cofTotp(o.segredo, o), r = o.periodo - Math.floor(Date.now() / 1000) % o.periodo;
    out.innerHTML = `<span class="bom">${UI.ic('visto')}Chave válida</span><span>${[o.emissor, o.conta, `${o.digitos} dígitos a cada ${o.periodo} segundos`, o.algoritmo !== 'SHA1' && o.algoritmo].filter(Boolean).map(esc).join(', ')}</span><span class="cof-agora">Código agora: <b>${esc(cofCodigoFmt(cod))}</b> por mais ${r} s</span>`; };
  await mostra(); cofTotpTimer = setInterval(mostra, 1000);
}
/* ler o QR de um print: o jsQR, sob demanda, do jsDelivr */
const COF_JSQR = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
async function cofLerQR(inp){
  const f = inp.files?.[0]; inp.value = '';
  if (!f) return;
  try{
    if (typeof window.jsQR !== 'function') await carregarLib(COF_JSQR);
    const url = URL.createObjectURL(f);
    const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = url; });
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0); URL.revokeObjectURL(url);
    const px = cx.getImageData(0, 0, cv.width, cv.height);
    const r = window.jsQR(px.data, cv.width, cv.height, { inversionAttempts:'attemptBoth' });
    if (!r?.data) return toast('QR Code não encontrado na imagem. Recorte o QR ou cole a chave.', true);
    if (!/^otpauth:\/\//i.test(r.data)) return toast('Este QR Code não é de duas etapas. Envie a imagem do serviço.', true);
    $('#cf-totp').value = r.data; cofTotpConferir();
    toast('QR Code lido. Confira o código no serviço.');
  }catch(e){ falha(e, 'Não foi possível ler a imagem'); }
}

/* ============================================================
   CADASTRAR E MUDAR UMA CONTA
   ============================================================ */
function cofFormulario(id, itemId){
  const c = id ? cofPorId(id) : null, gest = cof.gestor;
  if (id && !c?.mantem){ toast('Edição restrita aos responsáveis pela conta.', true); location.hash = '#/acessos/cofre'; return; }
  const itens = (state.itensAcesso || []).filter(i => i.ativo !== false || i.id === c?.item_id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  cof.form = { id:c?.id || null, totp:c?.tem_totp ? 'manter' : 'novo', notas:c?.tem_notas ? 'manter' : 'novas' };
  const padrao = cof.cfg?.rotacao_padrao_dias ?? 180, prazos = [['', `Padrão (${padrao ? padrao + ' dias' : 'sem troca'})`], [30, '30 dias'], [60, '60 dias'], [90, '90 dias'], [180, '180 dias'], [365, '1 ano'], [0, 'Sem troca']], atual = c && !c.rotacao_padrao ? c.rotacao_dias : '';
  if (atual !== '' && atual != null && !prazos.some(([v]) => v === atual)) prazos.push([atual, `${atual} dias`]);
  const resp = new Set(c?.responsaveis || []), gs = (state.grupos || []).filter(g => g.ativo !== false).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  const ms = (state.membros || []).filter(m => !['Desligado', 'Egresso'].includes(m.status) || resp.has(m.registro)).slice().sort((a, b) => resp.has(b.registro) - resp.has(a.registro) || a.nome.localeCompare(b.nome, 'pt')), sec = (titulo, corpoHtml, info) => UI.secao({ titulo, info, corpoHtml });
  $('#main').innerHTML = UI.cab({ voltar:gest ? ['Todas as contas', '#/acessos/cofre/gestao'] : ['Cofre de senhas', '#/acessos/cofre'], titulo:c ? `Editar ${cofNome(c)}` : 'Nova conta', info:c ? 'Para trocar a senha, use Trocar senha na lista. A anterior fica disponível por um período.' : '' })
    + `<form class="cof-form" onsubmit="cofSalvar();return false" novalidate>
      ${sec('Identificação', `<div class="acs-dois">${UI.campo({ id:'cf-item', rotulo:'Sistema', valor:c?.item_id || itemId, opcoes:[['', 'Escolha'], ...itens.map(i => [i.id, i.nome])], info:'Quem tem acesso ao sistema usa esta conta.', extra:gest ? {} : { disabled:true } })}${UI.campo({ id:'cf-rot', rotulo:'Nome da conta', opcional:true, valor:c?.rotulo, exemplo:'Conta principal', info:'Necessário quando o sistema tem mais de uma conta.', extra:{ maxlength:80 } })}
        ${UI.campo({ id:'cf-url', rotulo:'Endereço de acesso', opcional:true, valor:c?.url, exemplo:'https://accounts.google.com', extra:{ maxlength:500 } })}${UI.campo({ id:'cf-usu', rotulo:'Usuário', opcional:true, valor:c?.usuario, exemplo:'equipe@neurodynamics.dev', extra:{ maxlength:200, autocomplete:'off' } })}</div>
        ${c ? '' : UI.campo({ id:'cf-senha', rotulo:'Senha', info:'Cadastre a mesma senha no serviço.', controleHtml:`${cofGerador('cf-senha')}<label class="check cof-sem-s"><input type="checkbox" id="cf-sem-senha" onchange="$('#cf-senha').disabled = this.checked"> Cadastrar sem senha</label>` })}
        ${UI.campo({ id:'cf-instr', rotulo:'Instruções', opcional:true, linhas:3, valor:c?.instrucoes, exemplo:'Entre pelo navegador do laboratório. Não troque o e-mail de recuperação.', info:'Visíveis na lista para quem usa a conta. Não informe senha.', extra:{ maxlength:2000 } })}`)}
      ${sec('Código de duas etapas', '<div id="cf-2fa"></div>')}${sec('Notas secretas', '<div id="cf-notas-w"></div>')}
      ${gest ? sec('Grupos com acesso', UI.escolhas({ nome:'cf-g', varias:true, rotulo:'Grupos com acesso', valor:c?.grupos || [], itens:gs.map(g => [g.id, g.nome]) }), 'Inclui os subgrupos. Quem tem acesso ao sistema já usa a conta.')
        + sec('Responsáveis', `<div class="n-busca cof-busca-p">${UI.ic('buscar')}<input type="search" placeholder="Buscar pessoa" aria-label="Buscar pessoa" oninput="cofFiltrarPessoas(this.value)"></div>
          <div class="cof-resp" id="cf-resp">${ms.map(m => `<label class="check" data-n="${esc(norm(m.nome))}"><input type="checkbox" name="cf-r" value="${m.registro}"${resp.has(m.registro) ? ' checked' : ''}> ${esc(m.nome)}</label>`).join('')}</div>
          <div class="acs-dois">${UI.campo({ id:'cf-prazo', rotulo:'Prazo de troca da senha', valor:atual, opcoes:prazos, info:`Aviso ${cof.cfg?.aviso_dias ?? 14} dias antes.` })}</div>${c ? `<div class="n-tit"><label class="check"><input type="checkbox" id="cf-ativo"${c.ativo ? ' checked' : ''}> Conta ativa</label>${UI.info('Desativada, a conta sai da lista de quem usa. Os dados ficam guardados.', 'Sobre a conta ativa')}</div>` : ''}`, 'Trocam a senha e recebem o lembrete. Sem responsável, o lembrete vai para a gestão do cofre.')
        : UI.nota('neutra', 'Grupos, responsáveis e prazo de troca são definidos pela gestão do cofre.')}
      <div class="n-decisao"><p class="n-erro" id="cf-erro" role="alert"></p>${c && gest ? `<button type="button" class="btn perigo" onclick="cofExcluir('${esc(c.id)}')">Excluir conta</button>` : ''}<a class="btn dir" href="#/acessos/cofre${gest ? '/gestao' : ''}">Cancelar</a><button class="btn solid" id="cf-salvar">${c ? 'Salvar' : 'Cadastrar conta'}</button></div></form>`;
  if (!c) cofNova('cf-senha'); cofDesenharTotp(); cofDesenharNotas();
}
function cofFiltrarPessoas(t){ const q = norm(t || ''); document.querySelectorAll('#cf-resp label').forEach(l => { l.hidden = !!q && !l.dataset.n.includes(q); }); }
/* o que já está guardado aparece como guardado: ficar, substituir ou tirar */
const cofGuardado = (texto, botoes, avisa) => `<div class="n-miolo cof-ja${avisa ? ' avisa' : ''}"><p>${texto}</p><span class="n-acoes">${botoes.map(([t, faz]) => `<button type="button" class="btn ghost mini" onclick="${faz}">${t}</button>`).join('')}</span></div>`;
const cofFormVira = (campo, v) => { cof.form[campo] = v; campo === 'totp' ? cofDesenharTotp() : cofDesenharNotas(); };
function cofDesenharTotp(){
  const el = $('#cf-2fa'), f = cof.form, c = f.id ? cofPorId(f.id) : null; if (!el) return; clearInterval(cofTotpTimer);
  if (f.totp === 'manter') el.innerHTML = cofGuardado(`Ativo, com ${c?.totp_digitos || 6} dígitos a cada ${c?.totp_periodo || 30} segundos.`, [['Substituir', "cofFormVira('totp','novo')"], ['Desativar', "cofFormVira('totp','tirar')"]]);
  else if (f.totp === 'tirar') el.innerHTML = cofGuardado('Ao salvar, o código é excluído do cofre. Desative também no serviço.', [['Desfazer', "cofFormVira('totp','manter')"]], true);
  else el.innerHTML = `${UI.campo({ id:'cf-totp', rotulo:'Chave de configuração', opcional:true, exemplo:'JBSW Y3DP EHPK 3PXP', info:'Exibida pelo serviço, junto do QR Code, ao ativar as duas etapas.', extra:{ autocomplete:'off', spellcheck:'false', oninput:'cofTotpConferir()' } })}<div class="cof-totp-ok" id="cf-totp-ok" aria-live="off"></div>
    <div class="n-acoes"><label class="btn ghost mini cof-qr">${UI.ic('qr')}Ler QR Code de uma imagem<input type="file" accept="image/*" class="sr" onchange="cofLerQR(this)"></label>${c?.tem_totp ? `<button type="button" class="btn mini" onclick="cofFormVira('totp','manter')">Manter atual</button>` : ''}</div>`;
}
function cofDesenharNotas(){
  const el = $('#cf-notas-w'), f = cof.form; if (!el) return;
  el.innerHTML = f.notas === 'manter' ? cofGuardado('Notas guardadas no cofre.', [['Substituir', "cofFormVira('notas','novas')"], ['Excluir', "cofFormVira('notas','tirar')"]]) : f.notas === 'tirar' ? cofGuardado('Ao salvar, as notas são excluídas do cofre.', [['Desfazer', "cofFormVira('notas','manter')"]], true)
    : UI.campo({ id:'cf-notas', rotulo:'Códigos de recuperação e perguntas de segurança', opcional:true, linhas:3, extra:{ maxlength:5000, autocomplete:'off', spellcheck:'false' } });
}
async function cofSalvar(){
  const f = cof.form, err = $('#cf-erro'), v = id => $(id)?.value ?? '', marcados = n => [...document.querySelectorAll(`input[name=${n}]:checked`)].map(x => Number(x.value)); err.textContent = '';
  document.querySelectorAll('.cof-form [aria-invalid]').forEach(x => { x.removeAttribute('aria-invalid'); const e = document.getElementById(x.id + '-er'); if (e) e.textContent = ''; });
  const nao = (campo, texto) => { const id = { item_id:'cf-item', url:'cf-url', rotulo:'cf-rot', usuario:'cf-usu', instrucoes:'cf-instr', notas:'cf-notas', senha:'cf-senha', totp:'cf-totp', rotacao_dias:'cf-prazo' }[campo]; if (id && $('#' + id)) UI.erroNoCampo(id, texto); err.textContent = texto; };
  let url = v('#cf-url').trim(); if (url && !/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = 'https://' + url;
  const p = { rotulo:v('#cf-rot').trim(), url, usuario:v('#cf-usu').trim(), instrucoes:v('#cf-instr').trim() }; if (f.id) p.id = f.id;
  if (cof.gestor){
    p.item_id = v('#cf-item'); if (!p.item_id) return nao('item_id', COF_CAMPO.item_id);
    p.grupos = marcados('cf-g'); p.responsaveis = marcados('cf-r'); p.rotacao_dias = v('#cf-prazo') === '' ? null : Number(v('#cf-prazo')); if (f.id && $('#cf-ativo')) p.ativo = $('#cf-ativo').checked;
  }
  if (!f.id && !$('#cf-sem-senha')?.checked){ p.senha = v('#cf-senha'); if (!p.senha) return nao('senha', 'Gere a senha ou marque Cadastrar sem senha.'); }
  if (f.totp === 'novo' && v('#cf-totp').trim()){ const o = cofOtpauth(v('#cf-totp')); if (!cofTotpValido(o)) return nao('totp', COF_CAMPO.totp); p.totp = { segredo:o.segredo, digitos:o.digitos, periodo:o.periodo, algoritmo:o.algoritmo }; } else if (f.totp === 'tirar') p.totp = null;
  if (f.notas === 'novas' && v('#cf-notas').trim()) p.notas = v('#cf-notas'); else if (f.notas === 'tirar') p.notas = '';
  const { data, error } = await NRO.ocupado($('#cf-salvar'), () => sb.rpc('cofre_salvar', { p }).then(x => x, e => ({ error:e })));
  if (error) return err.textContent = cofMotivo(null, error, 'Não foi possível salvar');
  if (data?.status === 'invalido') return nao(data.campo, COF_CAMPO[data.campo] || 'Confira os campos.');
  if (data?.status !== 'ok') return err.textContent = data?.campo === 'gestao' ? 'Grupos, responsáveis e prazo de troca são definidos pela gestão do cofre.' : cofMotivo(data, null, 'Não foi possível salvar');
  clearInterval(cofTotpTimer); toast(f.id ? 'Conta salva.' : 'Conta cadastrada.'); location.hash = '#/acessos/cofre/' + data.id;
}
async function cofExcluir(id){
  const c = cofPorId(id); if (!await NRO.perguntar({ titulo:`Excluir ${cofNome(c)} do cofre?`, texto:'A senha, o código de duas etapas e as notas são excluídos em definitivo.', botao:'Excluir', perigo:true })) return;
  const { data, error } = await sb.rpc('cofre_excluir', { p_id:id }).then(x => x, e => ({ error:e })); if (error || data?.status !== 'ok') return toast(cofMotivo(data, error, 'Não foi possível excluir'), true);
  toast('Conta excluída.'); location.hash = '#/acessos/cofre/gestao';
}

/* ============================================================
   TODAS AS CONTAS, e os sistemas ainda sem conta
   ============================================================ */
const cofQuemUsa = c => maiuscula([...(c.grupos || []).map(id => grupoPorId(id)?.nome).filter(Boolean), 'pessoas com acesso ao sistema'].join(', '));
function cofGestao(){
  const l = cof.lista || [], com = new Set(l.map(c => c.item_id)), sem = (state.itensAcesso || []).filter(i => i.ativo !== false && !com.has(i.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), pede = l.filter(c => COF_SIT[c.situacao]?.[2]).length;
  $('#main').innerHTML = UI.cab({ titulo:'Cofre de senhas', guia:`${l.length} ${l.length === 1 ? 'conta' : 'contas'}${pede ? `, ${pede} com senha para trocar` : ''}.`, acoes:[`<button type="button" class="btn ghost" onclick="cofExportar(this)">${UI.ic('baixar')}Exportar registro</button>`, `<a class="btn solid" href="#/acessos/cofre/nova">${UI.ic('mais')}Nova conta</a>`] }) + cofSecoes('gestao')
    + UI.tabela({ id:'cof-todas', rotulo:'Contas no cofre', linhas:l, chave:c => c.id, conta:['conta', 'contas'], ordem:['nome', 1], nomeDe:cofNome, href:c => '#/acessos/cofre/editar/' + c.id, apagada:c => !c.ativo,
      busca:{ exemplo:'Buscar conta, usuário ou responsável', texto:c => [cofNome(c), c.usuario, cofHost(c.url), ...(c.responsaveis_nomes || [])].join(' ') },
      filtros:[{ chave:'sit', nome:'Situação', opcoes:Object.entries(COF_SIT).filter(([k]) => l.some(c => c.situacao === k)).map(([k, s]) => [k, s[1]]), valor:c => c.situacao }],
      colunas:[{ chave:'nome', nome:'Conta', largura:'26%', valor:cofNome, html:c => `<b>${esc(c.item_nome)}</b><small>${esc([c.rotulo, c.usuario].filter(Boolean).join(', '))}</small>` }, { chave:'usa', nome:'Com acesso', cel:'nao', valor:cofQuemUsa },
        { chave:'mantem', nome:'Responsáveis', valor:c => (c.responsaveis_nomes || []).join(', '), html:c => esc((c.responsaveis_nomes || []).join(', ')) || '<span class="acs-fraco">Gestão do cofre</span>' },
        { chave:'troca', nome:'Troca', valor:c => c.vence_em, html:c => `${cofEstado(c)}${c.vence_em ? `<small>${esc(UI.prazo(c.vence_em))}</small>` : ''}` }, { chave:'etapas', nome:'Duas etapas', cel:'nao', valor:c => c.tem_totp ? 'Sim' : 'Não', html:c => c.tem_totp ? 'Sim' : '<span class="acs-fraco">Não</span>' },
        { chave:'uso', nome:'Último uso', cel:'nao', valor:c => c.ultimo_uso, html:c => `<span class="acs-fraco">${c.ultimo_uso ? esc(maiuscula(UI.quando(c.ultimo_uso))) : 'Nunca'}</span>` }],
      acoes:c => [{ texto:'Editar', icone:'editar', href:'#/acessos/cofre/editar/' + c.id }, { texto:c.tem_senha ? 'Trocar senha' : 'Cadastrar senha', icone:'atualizar', fazer:() => cofTrocar(c.id) }, { texto:'Ver uso', icone:'historico', fazer:() => cofUso(c.id) }],
      vazio:{ titulo:'Nenhuma conta no cofre.' } })
    + UI.secao({ titulo:'Sistemas sem conta no cofre', corpoHtml:sem.length ? `<div class="cof-sem">${sem.map(i => `<a class="btn ghost mini" href="#/acessos/cofre/nova/${esc(i.id)}">${UI.ic('mais')}${esc(i.nome)}</a>`).join('')}</div>` : '<p class="acs-fraco">Nenhum sistema sem conta.</p>' });
}
/* O registro de contas digitais (NRO-DIR-003 do rol), no modelo da NRO: que
   conta existe, quem usa, quem mantém, se tem duas etapas e quando a senha
   foi trocada. Segredo nenhum sai. */
async function cofExportar(bt){
  await NRO.ocupado(bt, async () => { try {
    await precisaDocNRO(); const [rol, em] = await Promise.all([ sb.from('doc_rol').select('codigo,rev_vigente,prefixo').eq('codigo', 'NRO-DIR-003').maybeSingle(), sb.from('doc_emissores').select('nome').eq('prefixo', 'DIR').maybeSingle() ]);
    DocNRO.baixar(DocNRO.registroContas((cof.lista || []).map(c => ({ ...c, quem_usa:cofQuemUsa(c) })), { codigo:rol.data?.codigo || undefined, rev:rol.data?.rev_vigente || null, emissor:em.data?.nome || 'Diretoria', data:hojeISO(), autor:state.perfil?.nome || '' }));
  } catch(e){ falha(e, 'Não foi possível gerar o PDF'); } });
}

/* ---------------- quem usou o quê ---------------- */
const cofTipoUso = a => /^(viu|copiou)_/.test(a) ? 'segredo' : a === 'codigo' ? 'codigo' : 'gestao';
async function cofUsoTodos(){
  const vez = acs.vez, { data, error } = await sb.rpc('cofre_log_ler', { p_id:null, p_limite:500 }).then(x => x, e => ({ error:e })); if (!acsAqui(vez)) return;
  const l = (data || []).map((x, k) => ({ ...x, id:x.id ?? k })), contas = [...new Set(l.map(x => x.conta).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  $('#main').innerHTML = UI.cab({ titulo:'Cofre de senhas', info:'Exibe os 500 registros mais recentes.' }) + cofSecoes('uso') + (error ? acsSemLeitura({ status:'erro' }, 'o registro de uso') : UI.tabela({ id:'cof-uso', rotulo:'Uso do cofre', linhas:l, chave:x => x.id, conta:['registro', 'registros'], ordem:['quando', -1], csv:'cofre-uso.csv',
    busca:{ exemplo:'Buscar pessoa ou conta', texto:x => `${x.nome || ''} ${x.conta || ''} ${x.detalhe || ''}` }, filtros:[{ chave:'conta', nome:'Conta', opcoes:contas.map(c => [c, c]), valor:x => x.conta }, { chave:'acao', nome:'Ação', opcoes:[['segredo', 'Segredo visto ou copiado'], ['codigo', 'Código gerado'], ['gestao', 'Conta alterada']], valor:x => cofTipoUso(x.acao) }],
    colunas:[{ chave:'nome', nome:'Pessoa', valor:x => x.nome, html:x => { const p = cofPessoa(x); return p ? UI.pessoa(p, false) : '<span class="acs-fraco">Pessoa fora da equipe</span>'; } }, { chave:'acao', nome:'Ação', valor:x => COF_ACAO[x.acao] || x.acao, html:x => `${esc(maiuscula(COF_ACAO[x.acao] || x.acao))}${x.detalhe ? `<small>${esc(x.detalhe)}</small>` : ''}` }, { chave:'conta', nome:'Conta', valor:x => x.conta || '' },
      { chave:'quando', nome:'Quando', valor:x => x.criado_em, html:x => `<span class="acs-fraco">${esc(maiuscula(UI.quando(x.criado_em)))}</span>` }], vazio:{ titulo:'Nenhum uso registrado.' } }));
}

/* ---------------- as regras ---------------- */
function cofConfig(){
  const c = cof.cfg || {}, adm = souAdmin(), gs = (state.grupos || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), escolhidos = (c.grupos_gestores || []).map(Number), numero = (id, rotulo, valor, info, min, max) => UI.campo({ id, rotulo, tipo:'number', valor, info, extra:{ min, max, inputmode:'numeric' } });
  $('#main').innerHTML = UI.cab({ titulo:'Cofre de senhas' }) + cofSecoes('config') + `<form class="cof-cfg" onsubmit="cofConfigSalvar();return false" novalidate>
    ${UI.secao({ titulo:'Gestão do cofre', info:`A administração e os grupos escolhidos, com os subgrupos, cadastram e excluem contas, definem acessos e leem o uso.${adm ? '' : ' Só a administração altera a lista.'}`, corpoHtml:`${adm ? UI.escolhas({ nome:'cc-g', varias:true, rotulo:'Grupos gestores', valor:escolhidos, itens:gs.map(g => [g.id, g.nome]) }) : `<p>${esc(gs.filter(g => escolhidos.includes(g.id)).map(g => g.nome).join(', ') || 'Administração')}</p>`}` })}
    ${UI.secao({ titulo:'Troca de senhas', corpoHtml:`<div class="cof-tres">${numero('cc-rot', 'Prazo de troca, em dias', c.rotacao_padrao_dias ?? 180, 'Vale para contas sem prazo próprio. Zero desativa a troca.', 0, 3650)}${numero('cc-aviso', 'Antecedência do aviso, em dias', c.aviso_dias ?? 14, 'Enviado na Caixa e por e-mail, e repetido a cada semana.', 1, 90)}${numero('cc-ant', 'Guarda da senha anterior, em dias', c.anterior_dias ?? 30, 'Zero exclui a senha anterior na troca.', 0, 365)}</div>` })}
    <div class="n-decisao"><p></p><button class="btn solid" id="cc-salvar">Salvar</button></div></form>`;
}
async function cofConfigSalvar(){
  const n = (id, min, max, texto) => { const x = Number($(id).value); return Number.isInteger(x) && $(id).value !== '' && x >= min && x <= max ? (UI.erroNoCampo(id.slice(1), ''), x) : (UI.erroNoCampo(id.slice(1), texto), null); };
  const d = { rotacao_padrao_dias:n('#cc-rot', 0, 3650, 'De 0 a 3650 dias.'), aviso_dias:n('#cc-aviso', 1, 90, 'De 1 a 90 dias.'), anterior_dias:n('#cc-ant', 0, 365, 'De 0 a 365 dias.') };
  if (Object.values(d).some(x => x == null)) return toast('Confira os números marcados.', true);
  if (souAdmin()) d.grupos_gestores = [...document.querySelectorAll('input[name=cc-g]:checked')].map(x => Number(x.value));
  const { error } = await NRO.ocupado($('#cc-salvar'), () => sb.from('cofre_config').update(d).eq('id', true).then(x => x, e => ({ error:e }))); if (error) return falha(error, /cofre_so_admin/.test(error.message || '') ? 'Só a administração altera a gestão do cofre' : 'Não foi possível salvar');
  toast('Regras do cofre salvas.'); acsDeNovo();
}
