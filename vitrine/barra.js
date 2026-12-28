/* A barra da vitrine: por quem se vê o portal, e caminhos prontos para
   percorrer. Só existe no pacote que scripts/vitrine.mjs monta; o portal de
   verdade nunca carrega este arquivo. O banco é o falso dos testes: o que uma
   pessoa faz, a outra vê, até recarregar a página. */
(() => {
  'use strict';
  const PESSOAS = [
    [4, 'Ana Figueiredo', 'Administra o portal', 'escudo'],
    [21, 'Gabi Rocha', 'Depto. de Pessoal: concede e revoga acessos', 'atendimento'],
    [11, 'Bruno Tavares', 'Gestor e responsável pelo GitHub: aprova', 'carimbo'],
    [12, 'Fábio Lins', 'Membro da equipe: solicita e acompanha', 'pessoa'],
    [31, 'Elisa Nogueira', 'Há vinte dias na equipe: entrada em andamento', 'entrada']];
  const CAMINHOS = [
    ['Solicitar acesso', 'Fábio escolhe o sistema e o nível', 12, '#/pedidos/novo'],
    ['Decidir solicitação', 'Bruno aprova ou recusa na Caixa', 11, '#/caixa'],
    ['Conceder acesso', 'Gabi libera o que foi aprovado', 21, '#/caixa/fazer'],
    ['Solicitar inclusão em grupo', 'Fábio solicita, o gestor e o responsável aprovam', 12, '#/diretorio/solicitar'],
    ['Grupo e recursos', 'Pessoas, prazos e o que o grupo concede', 4, '#/diretorio/grupos/ORT'],
    ['Conexões com o Drive e o GitHub', 'Diferenças entre o grupo e a pasta ou o time', 4, '#/diretorio/conexoes'],
    ['Registrar conta', 'Ana convida e vincula a conta à ficha', 4, '#/acessos/contas'],
    ['Matriz de acessos', 'Pessoas e sistemas', 4, '#/acessos/matriz'],
    ['Quadro de atividades', 'Etapas, filtros e detalhe', 4, '#/atividades/ORT'],
    ['Painel da gestão', 'Pendências, responsáveis e tempo de resposta', 4, '#/admin']];
  let quem = 4;
  const barra = document.createElement('div'); barra.className = 'vt'; barra.setAttribute('role', 'region'); barra.setAttribute('aria-label', 'Vitrine');
  barra.innerHTML = '<span class="vt-frase">Vitrine com pessoas e dados inventados</span><button type="button" class="btn ghost mini" id="vt-quem" aria-haspopup="menu"></button><button type="button" class="btn ghost mini" id="vt-ir" aria-haspopup="menu"></button>';
  const curto = r => (PESSOAS.find(p => p[0] === r)?.[1] || '').split(' ')[0];
  const nomes = () => { barra.querySelector('#vt-quem').innerHTML = `${UI.ic('pessoa')}<span>Como ${UI.esc(curto(quem))}</span>`; barra.querySelector('#vt-ir').innerHTML = `${UI.ic('fluxo')}<span>Percorrer</span>`; };
  const como = async r => { if (r === quem) return; quem = r; nomes(); await window.__demo.entrarComo(r); };
  const ir = async (r, h) => { await como(r); if (location.hash === h) render(route()); else location.hash = h; };
  barra.querySelector('#vt-quem').onclick = e => NRO.menu(e.currentTarget, PESSOAS.map(([r, nome, papel, icone]) => ({ texto:nome, detalhe:papel, icone, marcado:r === quem, fazer:() => como(r).then(() => { location.hash = '#/'; }) })), { rotulo:'Ver o portal como' });
  barra.querySelector('#vt-ir').onclick = e => NRO.menu(e.currentTarget, CAMINHOS.map(([texto, detalhe, r, h]) => ({ texto, detalhe, fazer:() => ir(r, h) })), { rotulo:'Percorrer' });
  nomes(); document.body.prepend(barra);
})();
