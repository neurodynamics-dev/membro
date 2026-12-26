/* ============================================================
   ACESSOS · CRIAR E EDITAR UM SISTEMA
   Um assunto por superfície: o que é, quem cuida, quanto cuidado pede, o que
   cada nível permite e o que se faz depois do sim. Quem é dono muda a parte
   dele (descrição, endereço, níveis, passos e instruções); o resto é da
   administração e do Depto. de Pessoal, e a tela diz isso.
   Só vai para o banco o que mudou.
   ============================================================ */
const acsE = { era:null, niveis:[], cuida:false, fluxos:[] };
/* os níveis de cada tipo quando ninguém escreveu outros: os mesmos do banco */
const ACS_NIVEIS = {
  repositorio:[['leitura', 'Ler', 'Ver o código e abrir relatos'], ['escrita', 'Escrever', 'Enviar mudanças e abrir revisões'], ['manutencao', 'Manter', 'Aprovar mudanças e cuidar das versões'], ['administracao', 'Administrar', 'Mudar as regras e quem entra']],
  pasta:[['leitura', 'Ler', 'Abrir e baixar'], ['comentario', 'Comentar', 'Ler e deixar comentários'], ['edicao', 'Editar', 'Criar, mudar e apagar arquivos'], ['gestao', 'Gerir', 'Editar e escolher quem entra']],
  documento:[['leitura', 'Ler', 'Abrir o documento'], ['edicao', 'Editar', 'Propor e fazer mudanças']], local:[['acompanhado', 'Acompanhado', 'Entrar com alguém que já tem acesso'], ['autonomo', 'Sozinho', 'Entrar e trabalhar sem acompanhante'], ['responsavel', 'Responsável', 'Abrir, fechar e receber visitas']],
  conta:[['uso', 'Usar', 'Entrar com a conta da equipe'], ['gestao', 'Cuidar', 'Trocar a senha e os dados da conta']], sistema:[['leitura', 'Ver', 'Entrar e consultar'], ['edicao', 'Editar', 'Criar e mudar o que é do seu trabalho'], ['administracao', 'Administrar', 'Mudar as configurações e quem entra']] };
const acsNiveisDe = t => (ACS_NIVEIS[t] || ACS_NIVEIS.sistema).map(([chave, nome, descricao]) => ({ chave, nome, descricao }));
const ACS_PRAZOS = { aberto:[365, null], interno:[180, 365], restrito:[90, 365], critico:[30, 90] };
const ACS_FLUXO_DE = { aberto:null, interno:'gestor', restrito:'dono', critico:'critico' };

async function pageAcsEditar(chave){
  const vez = acs.vez, cuida = acsE.cuida = acsCuida(), novo = !chave;
  $('#main').innerHTML = UI.cab({ voltar:novo ? ['Sistemas', '#/acessos/sistemas'] : ['A ficha', '#/acessos/sistemas/' + chave], titulo:novo ? 'Novo sistema' : 'Editar' }) + UI.esqueleto(6);
  const [r, lista, fl] = await Promise.all([novo ? null : acsRpc('sistema_ver', { p_chave:chave }), acsRpc('sistemas_lista'), cuida ? acsRpc('fluxos_lista') : null]); if (!acsAqui(vez)) return;
  const barra = (st, oque) => { $('#main').innerHTML = UI.cab({ voltar:['Sistemas', '#/acessos/sistemas'], titulo:novo ? 'Novo sistema' : 'Editar' }) + acsSemLeitura(st, oque); };
  if (novo && !cuida) return barra({ status:'sem_permissao' }, 'criar sistemas');
  if (!novo && (!r.ok || !r.gere)) return barra(r.ok ? { status:'sem_permissao' } : r, 'editar este sistema');
  if (lista.status === 'falta') return barra(lista, 'o catálogo novo');
  const i = novo ? { tipo:'sistema', sensibilidade:'interno', provisao:'manual', prazo_padrao_dias:180, prazo_maximo_dias:365, niveis:acsNiveisDe('sistema'), apelidos:[] } : r.item;
  acsE.fluxos = fl?.ok ? fl.fluxos.filter(f => f.ativo) : []; acsE.niveis = structuredClone(i.niveis || []); acsE.novo = novo; acsE.id = i.id; acsE.chave = chave; acsE.mexeuNiveis = false;
  const txt = l => (l || []).map(acsTextoPasso).join('\n');
  acsE.era = { nome:i.nome || '', tipo:i.tipo, pai_id:i.pai?.id || '', descricao:i.descricao || '', url:i.url || '', apelidos:(i.apelidos || []).join(', '), dono_registro:i.dono?.registro || '', dono_grupo_id:i.dono_grupo?.id || '', sensibilidade:i.sensibilidade, fluxo_id:r?.fluxo?.id || '', prazo_padrao_dias:i.prazo_padrao_dias || '', prazo_maximo_dias:i.prazo_maximo_dias || '',
    provisao:i.provisao || 'manual', provisao_grupo_id:r?.provisao_grupo?.id || '', tarefas:txt(r?.tarefas), tarefas_retirar:txt(r?.tarefas_retirar), instrucoes:i.instrucoes || '' };
  const e = acsE.era, grupos = [['', 'Nenhum'], ...(state.grupos || []).slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map(g => [g.id, g.nome])], pais = lista.ok ? lista.sistemas.filter(s => !s.pai && s.id !== i.id && s.ativo !== false) : [], temFilhos = lista.ok && lista.sistemas.some(s => s.pai?.id === i.id && i.id);
  $('#main').innerHTML = UI.cab({ voltar:novo ? ['Sistemas', '#/acessos/sistemas'] : [i.nome, acsHref(i)], titulo:novo ? 'Novo sistema' : `Editar ${i.nome}`, guia:novo ? 'Tudo em que alguém entra: um site, um repositório, uma pasta, uma conta, uma sala.' : cuida ? null : 'Você cuida deste sistema. Nome, dono, cuidado e prazo são com o Depto. de Pessoal.' })
    + `<form class="n-objeto" id="acs-ed" onsubmit="return acsEditarSalvar(event)" novalidate><div>
      ${UI.secao({ titulo:'O que é', corpoHtml:`${cuida ? UI.campo({ id:'ed-nome', rotulo:'Nome', valor:e.nome, exemplo:'nebula-firmware' }) + `<div class="fld"><span class="n-rot">Tipo</span>${UI.escolhas({ nome:'ed-tipo', itens:Object.entries(ACS_TIPO).map(([k, v]) => [k, v[0]]), valor:e.tipo, aoMudar:'acsEditarTipo(this.value)' })}</div>
        ${temFilhos ? '' : UI.campo({ id:'ed-pai_id', rotulo:'Fica dentro de', valor:e.pai_id, opcional:true, opcoes:[['', 'De nenhum outro'], ...pais.map(s => [s.id, s.nome])], ajuda:'Um repositório fica dentro do GitHub; uma pasta, dentro do Drive.' })}` : ''}
        ${UI.campo({ id:'ed-descricao', rotulo:'Para que serve', valor:e.descricao, exemplo:'O firmware da touca Nebula', ajuda:'Uma frase curta, para quem nunca ouviu falar.' })}${UI.campo({ id:'ed-url', rotulo:'Endereço', tipo:'url', valor:e.url, opcional:true, exemplo:'https://' })}
        ${UI.campo({ id:'ed-apelidos', rotulo:'Também chamam de', valor:e.apelidos, opcional:true, exemplo:'touca, nebula', ajuda:'Separe por vírgula. Quem buscar por estes nomes acha o sistema.' })}` })}
      ${!cuida ? '' : UI.secao({ titulo:'Quem cuida', corpoHtml:`<div class="acs-dois">${UI.campo({ id:'ed-dono_registro', rotulo:'Pessoa', valor:e.dono_registro, opcoes:acsOpcoesPessoa('Ninguém ainda'), ajuda:'Decide os pedidos, libera e retira.' })}
        ${UI.campo({ id:'ed-dono_grupo_id', rotulo:'Grupo', valor:e.dono_grupo_id, opcoes:grupos, ajuda:'Responde quando a pessoa está fora ou sai da equipe.' })}</div>` })
      + UI.secao({ titulo:'Quanto cuidado pede', corpoHtml:`${UI.opcoes({ nome:'ed-sens', rotulo:'Quem entra, e com o sim de quem', valor:e.sensibilidade, aoMudar:'acsEditarSens(this.value)', itens:Object.entries(ACS_SENS).map(([k, v]) => ({ valor:k, nome:v[1], detalhe:v[2] })) })}
        <div class="acs-dois">${UI.campo({ id:'ed-prazo_padrao_dias', rotulo:'Vale por quantos dias', tipo:'number', valor:e.prazo_padrao_dias, extra:{ min:1, max:3650, inputmode:'numeric' }, ajuda:'O que vem sugerido no pedido.' })}${UI.campo({ id:'ed-prazo_maximo_dias', rotulo:'No máximo', tipo:'number', valor:e.prazo_maximo_dias, opcional:true, extra:{ min:1, max:3650, inputmode:'numeric' } })}</div>
        ${acsE.fluxos.length ? UI.campo({ id:'ed-fluxo_id', rotulo:'Caminho do pedido', valor:e.fluxo_id, opcoes:[['', 'O comum para este cuidado'], ...acsE.fluxos.map(f => [f.id, f.nome])] }) : ''}` })}
      ${UI.secao({ titulo:'O que cada nível permite', acaoHtml:`<button type="button" class="btn ghost mini" onclick="acsNivelMais()">${UI.ic('mais')}Nível</button>`, corpoHtml:`<p class="acs-fraco">Do menor para o maior. A pessoa escolhe um ao pedir, e quem decide só pode reduzir.</p><div id="ed-niveis"></div><p class="n-erro" id="ed-niveis-er"></p>` })}
      ${UI.secao({ titulo:'Depois do sim', corpoHtml:`${cuida ? UI.opcoes({ nome:'ed-prov', rotulo:'Como a pessoa passa a entrar', valor:e.provisao, aoMudar:'acsEditarProvisao(this.value)', itens:Object.entries(ACS_PROVISAO).map(([k, v]) => ({ valor:k, nome:v[0], detalhe:v[1] })) }) + `<div id="ed-grupo-prov"${e.provisao === 'grupo' ? '' : ' hidden'}>${UI.campo({ id:'ed-provisao_grupo_id', rotulo:'Qual grupo dá este acesso', valor:e.provisao_grupo_id, opcoes:grupos })}</div>` : ''}
        <div id="ed-passos"${['manual', 'google', 'github'].includes(e.provisao) ? '' : ' hidden'}><div class="acs-dois">${UI.campo({ id:'ed-tarefas', rotulo:'Passos para liberar', valor:e.tarefas, linhas:4, ajuda:'Um por linha. O acesso só vale depois do último.' })}${UI.campo({ id:'ed-tarefas_retirar', rotulo:'Passos para retirar', valor:e.tarefas_retirar, linhas:4, ajuda:'Um por linha.' })}</div></div>
        ${UI.campo({ id:'ed-instrucoes', rotulo:'O que a pessoa lê ao entrar', valor:e.instrucoes, linhas:3, opcional:true, ajuda:'Por onde entrar e com que conta. Nunca uma senha: senha mora no cofre.' })}` })}
      <div class="n-decisao"><p id="ed-falta" aria-live="polite"></p><a class="btn" href="${novo ? '#/acessos/sistemas' : acsHref(i)}">Cancelar</a><button class="btn solid" id="ed-salvar">${novo ? 'Criar' : 'Salvar'}</button></div></div>
      <aside class="n-lateral">${UI.secao({ titulo:'Como vai ficar', corpoHtml:'<div id="ed-previa"></div>' })}</aside></form>`;
  acsNiveisDesenha(); acsEditarPrevia();
  $('#acs-ed').addEventListener('input', acsEditarPrevia); $('#acs-ed').addEventListener('change', acsEditarPrevia);
}
/* o que está escrito agora */
function acsEditarLe(){
  const v = id => $('#ed-' + id)?.value?.trim(), marcado = n => $(`[name=ed-${n}]:checked`)?.value, x = {};
  ['nome', 'pai_id', 'descricao', 'url', 'apelidos', 'dono_registro', 'dono_grupo_id', 'prazo_padrao_dias', 'prazo_maximo_dias', 'fluxo_id', 'provisao_grupo_id', 'tarefas', 'tarefas_retirar', 'instrucoes'].forEach(k => { const y = v(k); if (y !== undefined) x[k] = y; });
  if (acsE.cuida) Object.assign(x, { tipo:marcado('tipo'), sensibilidade:marcado('sens'), provisao:marcado('prov') });
  return x;
}
function acsEditarPrevia(){
  const el = $('#ed-previa'); if (!el) return; const x = { ...acsE.era, ...acsEditarLe() }, m = (state.membros || []).find(p => String(p.registro) === String(x.dono_registro)), s = ACS_SENS[x.sensibilidade];
  const f = acsE.fluxos.find(k => k.id === x.fluxo_id) || acsE.fluxos.find(k => k.chave === ACS_FLUXO_DE[x.sensibilidade]), etapas = f?.etapas || [];
  el.innerHTML = `<span class="acs-onde">${acsQuadro({ tipo:x.tipo })}<span><b>${esc(x.nome || 'Sem nome')}</b><small>${esc(x.descricao || 'Falta dizer para que serve')}</small></span></span>
    ${UI.pares([['Cuidado', s ? acsSens(x.sensibilidade) : ''], ['Quem cuida', m ? esc(m.nome) : '<span class="acs-logo">Ninguém ainda</span>'], ['Vale por', x.prazo_padrao_dias ? `${esc(x.prazo_padrao_dias)} dias` : ''], ['Níveis', esc(acsE.niveis.map(n => n.nome).filter(Boolean).join(', '))]])}
    ${!acsE.cuida ? '' : etapas.length ? `<h3 class="acs-sub">Por onde passa um pedido</h3><div id="acs-caminho">${UI.caminho([...etapas.map(e => ({ nome:e.nome, situacao:'falta', texto:e.quem?.tipo === 'dono' && m ? m.nome : `Até ${UI.horas(e.sla_horas)}` })), { nome:'Liberação', situacao:'falta', texto:['grupo', 'link'].includes(x.provisao) ? 'Na hora' : 'Quem cuida' }], 'Por onde passa', { dePe:true })}</div>` : x.sensibilidade === 'aberto' ? '<p class="acs-fraco">Quem pede entra na hora.</p>' : ''}`;
  const falta = acsE.cuida && ['restrito', 'critico'].includes(x.sensibilidade) && !x.dono_grupo_id ? 'Sistema restrito ou crítico precisa também de um grupo que cuide.' : ''; $('#ed-falta').textContent = falta;
}
function acsEditarTipo(t){ if (acsE.novo && !acsE.mexeuNiveis){ acsE.niveis = acsNiveisDe(t); acsNiveisDesenha(); } }
/* o prazo acompanha o cuidado enquanto ninguém escreveu outro */
function acsEditarSens(s){ const era = acsE.sens || acsE.era.sensibilidade, [p, m] = $('#ed-prazo_padrao_dias') ? [$('#ed-prazo_padrao_dias'), $('#ed-prazo_maximo_dias')] : []; if (p && String(p.value) === String(ACS_PRAZOS[era]?.[0] ?? '') && String(m.value) === String(ACS_PRAZOS[era]?.[1] ?? '')){ p.value = ACS_PRAZOS[s][0] ?? ''; m.value = ACS_PRAZOS[s][1] ?? ''; } acsE.sens = s; }
function acsEditarProvisao(p){ $('#ed-grupo-prov').hidden = p !== 'grupo'; $('#ed-passos').hidden = ['grupo', 'link'].includes(p); }

/* ---------- os níveis ---------- */
function acsNiveisDesenha(foco){
  const n = acsE.niveis;
  $('#ed-niveis').innerHTML = n.map((x, k) => `<div class="acs-nivel"><span class="acs-nivel-m">${UI.medida(k + 1, n.length, `Nível ${k + 1} de ${n.length}`, { so:true })}</span>
    <input type="text" value="${esc(x.nome)}" aria-label="Nome do nível ${k + 1}" placeholder="Nome" oninput="acsNivelMuda(${k},'nome',this.value)"><input type="text" value="${esc(x.descricao || '')}" aria-label="O que o nível ${k + 1} permite" placeholder="O que permite" oninput="acsNivelMuda(${k},'descricao',this.value)">
    <span class="acs-nivel-a"><button type="button" class="n-bic p" ${k ? '' : 'disabled'} onclick="acsNivelMove(${k},-1)" aria-label="Subir ${esc(x.nome)}">${UI.ic('cima')}</button><button type="button" class="n-bic p" ${k < n.length - 1 ? '' : 'disabled'} onclick="acsNivelMove(${k},1)" aria-label="Descer ${esc(x.nome)}">${UI.ic('baixo')}</button><button type="button" class="n-bic p" ${n.length > 1 ? '' : 'disabled'} onclick="acsNivelTira(${k})" aria-label="Tirar ${esc(x.nome || 'nível')}">${UI.ic('fechar')}</button></span></div>`).join('');
  if (foco != null) $('#ed-niveis').querySelectorAll('.acs-nivel')[foco]?.querySelector('input')?.focus();
}
function acsNivelMuda(k, campo, v){ acsE.niveis[k][campo] = v; acsE.mexeuNiveis = true; }
function acsNivelMove(k, d){ const n = acsE.niveis; [n[k], n[k + d]] = [n[k + d], n[k]]; acsE.mexeuNiveis = true; acsNiveisDesenha(k + d); acsEditarPrevia(); }
function acsNivelTira(k){ acsE.niveis.splice(k, 1); acsE.mexeuNiveis = true; acsNiveisDesenha(Math.max(0, k - 1)); acsEditarPrevia(); }
function acsNivelMais(){ if (acsE.niveis.length >= 8) return toast('Oito níveis é o máximo. Com tantos, ninguém escolhe direito.', true); acsE.niveis.push({ nome:'', descricao:'' }); acsE.mexeuNiveis = true; acsNiveisDesenha(acsE.niveis.length - 1); }

/* ---------- salvar ---------- */
function acsEditarSalvar(ev){
  ev.preventDefault(); const x = acsEditarLe(), e = acsE.era, linhas = t => String(t || '').split('\n').map(s => s.trim()).filter(Boolean), campos = Object.fromEntries([...Object.keys(e), 'provisao_cfg'].map(k => [k, 'ed-' + (k === 'provisao_cfg' ? 'provisao_grupo_id' : k)]));
  document.querySelectorAll('#acs-ed .n-erro').forEach(z => { z.textContent = ''; }); document.querySelectorAll('#acs-ed [aria-invalid]').forEach(z => z.removeAttribute('aria-invalid'));
  if (acsE.cuida){
    if ((x.nome || '').length < 2) return UI.erroNoCampo('ed-nome', 'Escreva o nome.'), false;
    if (['restrito', 'critico'].includes(x.sensibilidade) && !x.dono_grupo_id) return UI.erroNoCampo('ed-dono_grupo_id', 'Sistema restrito ou crítico precisa também de um grupo.'), false;
    if (x.prazo_maximo_dias && +x.prazo_padrao_dias > +x.prazo_maximo_dias) return UI.erroNoCampo('ed-prazo_maximo_dias', 'O máximo não pode ser menor que o comum.'), false;
    if (x.provisao === 'grupo' && !x.provisao_grupo_id) return UI.erroNoCampo('ed-provisao_grupo_id', 'Escolha o grupo que dá este acesso.'), false;
  }
  if (x.url && !/^https?:\/\/\S+$/i.test(x.url)) return UI.erroNoCampo('ed-url', 'O endereço começa com https://'), false;
  if (acsE.niveis.some(n => !n.nome?.trim())){ $('#ed-niveis-er').textContent = 'Dê um nome a cada nível, ou tire o que ficou vazio.'; $('#ed-niveis').querySelectorAll('input[placeholder=Nome]')[acsE.niveis.findIndex(n => !n.nome?.trim())]?.focus(); return false; }
  /* só o que mudou: o dono não manda o que não é dele, e o registro fica limpo */
  const p = acsE.novo ? {} : { id:acsE.id }, numero = ['dono_registro', 'dono_grupo_id', 'prazo_padrao_dias', 'prazo_maximo_dias', 'provisao_grupo_id'];
  Object.entries(x).forEach(([k, v]) => { if (v === undefined || (!acsE.novo && String(v) === String(e[k])) || (acsE.novo && v === '')) return; p[k] = k === 'apelidos' ? v.split(',').map(s => s.trim()).filter(Boolean) : ['tarefas', 'tarefas_retirar'].includes(k) ? linhas(v) : v === '' ? null : numero.includes(k) ? +v : v; });
  if (acsE.novo || acsE.mexeuNiveis){ const usadas = new Set(); p.niveis = acsE.niveis.map(n => { let ch = n.chave || norm(n.nome).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36) || 'nivel'; for (let k = 2; usadas.has(ch); k++) ch = `${ch.replace(/_\d+$/, '')}_${k}`; usadas.add(ch); return { chave:ch, nome:n.nome.trim(), descricao:(n.descricao || '').trim() }; }); }
  if (!acsE.novo && Object.keys(p).length === 1){ toast('Nada mudou.'); return false; }
  acsFazer($('#ed-salvar'), 'sistema_salvar', p, { campos, certo:acsE.novo ? 'Sistema criado.' : 'Salvo.', calado:true }).then(r => {
    if (r.ok){ acs.ver = null; location.hash = '#/acessos/sistemas/' + encodeURIComponent(r.chave || acsE.chave); return; }
    if (r.campo === 'niveis') $('#ed-niveis-er').textContent = r.status === 'em_uso' ? 'Há gente num nível que você tirou. Mude o nível dessas pessoas antes.' : 'Confira os níveis.';
    if (r.status !== 'precisa_aal2' && !(r.status === 'invalido' && campos[r.campo])) toast(r.campo === 'niveis' ? 'Confira os níveis.' : acsMotivo(r), true); });
  return false;
}
