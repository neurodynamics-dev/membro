/* A barra da vitrine: por quem se vê o portal, e caminhos prontos para
   percorrer. Só existe no pacote que scripts/vitrine.mjs monta; o portal de
   verdade nunca carrega este arquivo. O banco é o falso dos testes: o que uma
   pessoa faz, a outra vê, até recarregar a página. */
(() => {
  'use strict';
  const PESSOAS = [
    [4, 'Ana Figueiredo', 'Administra o portal', 'escudo'],
    [21, 'Gabi Rocha', 'Depto. de Pessoal: concede e retira acessos', 'atendimento'],
    [11, 'Bruno Tavares', 'Gestor e dono do GitHub: decide pedidos', 'carimbo'],
    [12, 'Fábio Lins', 'Membro da equipe: pede e acompanha', 'pessoa'],
    [31, 'Elisa Nogueira', 'Entrou há vinte dias: jornada de entrada', 'entrada']];
  const CAMINHOS = [
    ['Pedir um acesso', 'Fábio procura o sistema, escolhe o nível e envia', 12, '#/pedidos/novo'],
    ['Decidir um pedido', 'Bruno abre a Caixa e aprova ou recusa', 11, '#/caixa'],
    ['Conceder o acesso', 'Gabi libera o que foi aprovado e confirma', 21, '#/caixa/fazer'],
    ['Registrar uma conta', 'Ana convida e liga a conta à ficha', 4, '#/acessos/contas'],
    ['Quem tem acesso a quê', 'A matriz de pessoas e sistemas', 4, '#/acessos/matriz'],
    ['O quadro de atividades', 'Arrastar, filtrar e abrir um cartão', 4, '#/atividades/ORT'],
    ['O painel da gestão', 'O que está parado, com quem e em quanto tempo', 4, '#/admin']];
  let quem = 4;
  const barra = document.createElement('div'); barra.className = 'vt'; barra.setAttribute('role', 'region'); barra.setAttribute('aria-label', 'Vitrine');
  barra.innerHTML = '<span class="vt-frase">Vitrine com pessoas e dados inventados</span><button type="button" class="btn ghost mini" id="vt-quem" aria-haspopup="menu"></button><button type="button" class="btn ghost mini" id="vt-ir" aria-haspopup="menu"></button>';
  const curto = r => (PESSOAS.find(p => p[0] === r)?.[1] || '').split(' ')[0];
  const nomes = () => { barra.querySelector('#vt-quem').innerHTML = `${UI.ic('pessoa')}<span>Como ${UI.esc(curto(quem))}</span>`; barra.querySelector('#vt-ir').innerHTML = `${UI.ic('rota')}<span>Percorrer</span>`; };
  const como = async r => { if (r === quem) return; quem = r; nomes(); await window.__demo.entrarComo(r); };
  const ir = async (r, h) => { await como(r); if (location.hash === h) render(route()); else location.hash = h; };
  barra.querySelector('#vt-quem').onclick = e => NRO.menu(e.currentTarget, PESSOAS.map(([r, nome, papel, icone]) => ({ texto:nome, detalhe:papel, icone, marcado:r === quem, fazer:() => como(r).then(() => { location.hash = '#/'; }) })), { rotulo:'Ver o portal como' });
  barra.querySelector('#vt-ir').onclick = e => NRO.menu(e.currentTarget, CAMINHOS.map(([texto, detalhe, r, h]) => ({ texto, detalhe, fazer:() => ir(r, h) })), { rotulo:'Percorrer' });
  nomes(); document.body.prepend(barra);
})();
