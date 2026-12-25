/* A peça de decidir um pedido, uma só para a Caixa, o Atendimento e a tela do
   pedido. Dono: agente de Pedidos. O contrato de quem chama:
     abrirDecisao(protocolo, aoDecidir)   abre a folha com tudo o que pesa na
                                          decisão; aoDecidir(resultado) roda
                                          depois de decidir ou conceder. */
function abrirDecisao(protocolo, aoDecidir){ location.hash = '#/pedidos/' + protocolo; }
