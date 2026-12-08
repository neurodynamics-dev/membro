-- ============================================================
-- SOMA 2.36.0, MIGRAÇÃO, NeuroDynamics
-- TODAS AS IMAGENS GERADAS PELA NEURODYNAMICS, NA FILA DE CURADORIA.
--
-- Nenhuma imagem gerada entra aprovada: a gestão decide uma a uma no
-- Studio, Banco de imagens (aprovar ou rejeitar). Esta migração:
--   1. põe na FILA as 31 imagens que ainda não estavam no banco:
--      3 conceitos (tomógrafo, circuito flexível, touca de EEG),
--      7 cenas do hero do site (EEG de perfil, corredor com prótese,
--      encaixe da prótese, tomografia, microscópio, cirurgia, envase)
--      e 21 imagens de dispositivos (as 9 camadas do ND-01 e o detalhe
--      da lateral, o ND-01 fechado, a órtese em fundo claro, o fundo do
--      NS-4 com e sem gravação, o celular e o tablet com o painel da
--      sessão, a bicicleta com FES e os 4 rótulos Investigational
--      Device);
--   2. devolve para a FILA as 36 que a 2.35.0 tinha deixado aprovadas
--      (as que a gestão ainda não tocou: decidida_por = NeuroDynamics).
-- Os arquivos estão em brand.neurodynamics.dev/downloads/banco.
--
--   banco 'link', banco_id 'neurodynamics/<nome>', imagem e página no
--   endereço do manual, autor NeuroDynamics, tag 'gerada com IA'.
--
-- O que a gestão já decidiu (aprovada ou rejeitada) mantém a decisão.
--
-- A imagem 'hero-microscopio' usa o rosto de um membro da equipe a
-- partir de uma foto de referência: confirme a autorização da pessoa.
--
-- Pré-requisito: a 2.26.0 (e a 2.35.0, que traz as outras 36). Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.foto_decidir(uuid,text,text,text)') is null then
    raise exception using message = 'Falta aplicar a 2.26.0 antes desta migração.',
      detail = 'Esta migração põe fotos no banco de imagens (db/2.26.0_banco_de_imagens.sql).';
  end if;
end $$;

insert into public.fotos as f (banco, banco_id, pagina, imagem, descricao, tema, tags, autor, licenca,
                               origem, status, manual)
select 'link', v.banco_id, v.pagina, v.imagem, v.descricao, v.tema, v.tags, v.autor, v.licenca,
       'link', 'fila', false
from (values
  ('neurodynamics/hero-eeg-perfil', 'https://brand.neurodynamics.dev/downloads/banco/hero-eeg-perfil.jpg', 'https://brand.neurodynamics.dev/downloads/banco/hero-eeg-perfil.jpg', 'mulher de perfil com a touca de EEG, luz roxa lateral sobre fundo escuro', 'neuro', array['EEG','perfil','roxo','cena do hero','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/hero-corredor-protese', 'https://brand.neurodynamics.dev/downloads/banco/hero-corredor-protese.jpg', 'https://brand.neurodynamics.dev/downloads/banco/hero-corredor-protese.jpg', 'corredor com prótese de lâmina na esteira, luz verde e a marca Synapse no piso', 'reabilitacao', array['prótese','corrida','esteira','cena do hero','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/hero-protese-encaixe', 'https://brand.neurodynamics.dev/downloads/banco/hero-protese-encaixe.jpg', 'https://brand.neurodynamics.dev/downloads/banco/hero-protese-encaixe.jpg', 'mãos encaixando uma prótese de mão cinza com fios de luz Synapse, bancada escura', 'reabilitacao', array['prótese','mãos','encaixe','cena do hero','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/hero-tomografia', 'https://brand.neurodynamics.dev/downloads/banco/hero-tomografia.jpg', 'https://brand.neurodynamics.dev/downloads/banco/hero-tomografia.jpg', 'paciente deitado entrando no tomógrafo, anel de luz branca e laser vermelho', 'neuro', array['tomografia','exame','cena do hero','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/hero-microscopio', 'https://brand.neurodynamics.dev/downloads/banco/hero-microscopio.jpg', 'https://brand.neurodynamics.dev/downloads/banco/hero-microscopio.jpg', 'pesquisador jovem ao microscópio em laboratório escuro, luz ciano e violeta', 'neuro', array['laboratório','microscópio','pesquisa','cena do hero','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA a partir da foto de referência de um membro da equipe. Confirmar a autorização da pessoa antes de usar fora do site.'),
  ('neurodynamics/hero-cirurgia', 'https://brand.neurodynamics.dev/downloads/banco/hero-cirurgia.jpg', 'https://brand.neurodynamics.dev/downloads/banco/hero-cirurgia.jpg', 'equipe cirúrgica de máscara e avental verde sob a luz do centro cirúrgico', 'dispositivos', array['cirurgia','centro cirúrgico','cena do hero','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/hero-envase-frascos', 'https://brand.neurodynamics.dev/downloads/banco/hero-envase-frascos.jpg', 'https://brand.neurodynamics.dev/downloads/banco/hero-envase-frascos.jpg', 'braço robótico com pipetas sobre frascos em bancada azul, laser vermelho', 'eletronica', array['automação','laboratório','frascos','cena do hero','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/tomografo-sala-escura', 'https://brand.neurodynamics.dev/downloads/banco/tomografo-sala-escura.jpg', 'https://brand.neurodynamics.dev/downloads/banco/tomografo-sala-escura.jpg', 'sala escura com um tomógrafo grande, anel com a luz Synapse acesa e a maca vazia', 'dispositivos', array['tomografia','sala de exames','equipamento','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/circuito-flexivel-ns4', 'https://brand.neurodynamics.dev/downloads/banco/circuito-flexivel-ns4.jpg', 'https://brand.neurodynamics.dev/downloads/banco/circuito-flexivel-ns4.jpg', 'placa flexível do módulo de estimulação, microcontrolador, bobina de cobre e fio de luz Synapse, fundo preto', 'dispositivos', array['firmware','eletrônica embarcada','macro','produto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/toca-eeg-no-laboratorio', 'https://brand.neurodynamics.dev/downloads/banco/toca-eeg-no-laboratorio.jpg', 'https://brand.neurodynamics.dev/downloads/banco/toca-eeg-no-laboratorio.jpg', 'touca de EEG branca sobre um suporte no laboratório, luz roxa lateral e pontos de luz Synapse', 'dispositivos', array['EEG','touca','laboratório','roxo','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-tampa', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-tampa.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-tampa.jpg', 'tampa superior do módulo ND-01, cinza com o botão central e o logo gravado, sobre fundo preto', 'dispositivos', array['ND-01','tampa','peça','fundo preto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-placa', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-placa.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-placa.jpg', 'placa de circuito verde do módulo ND-01, com microcontrolador, capacitores e conector, vista em perspectiva', 'eletronica', array['ND-01','placa','PCB','fundo preto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-base', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-base.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-base.jpg', 'base cinza do módulo ND-01 com a borda elevada, peça isolada em perspectiva', 'dispositivos', array['ND-01','base','peça','fundo preto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-bateria', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-bateria.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-bateria.jpg', 'bateria plana do módulo ND-01 com a fita flexível dos contatos, peça isolada', 'eletronica', array['ND-01','bateria','peça','fundo preto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-bobina', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-bobina.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-bobina.jpg', 'bobina de cobre da carga sem fio do ND-01, peça isolada', 'eletronica', array['ND-01','bobina','cobre','fundo preto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-chassi', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-chassi.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-chassi.jpg', 'chassi escuro do módulo ND-01 com os quatro pinos de fixação, peça isolada', 'dispositivos', array['ND-01','chassi','peça','fundo preto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-eletrodos', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-eletrodos.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-eletrodos.jpg', 'quatro eletrodos de gel translúcidos do ND-01, peças isoladas', 'dispositivos', array['ND-01','eletrodos','gel','fundo preto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-filme', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-filme.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-filme.jpg', 'filme flexível dourado com as trilhas dos quatro eletrodos do ND-01', 'eletronica', array['ND-01','filme flexível','trilhas','fundo preto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-peliculas', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-peliculas.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-peliculas.jpg', 'quatro películas brancas protetoras dos eletrodos do ND-01', 'dispositivos', array['ND-01','eletrodos','películas','fundo preto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-detalhe-lateral', 'https://brand.neurodynamics.dev/downloads/banco/nd01-detalhe-lateral.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-detalhe-lateral.jpg', 'detalhe da lateral do ND-01, borda arredondada e grade perfurada', 'dispositivos', array['ND-01','detalhe','textura','macro','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-fechado-luz', 'https://brand.neurodynamics.dev/downloads/banco/nd01-fechado-luz.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-fechado-luz.jpg', 'módulo ND-01 fechado em perspectiva, com a borda de luz Synapse acesa e o logo na tampa', 'dispositivos', array['ND-01','módulo','produto','luz','fundo preto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/ortese-fundo-claro', 'https://brand.neurodynamics.dev/downloads/banco/ortese-fundo-claro.jpg', 'https://brand.neurodynamics.dev/downloads/banco/ortese-fundo-claro.jpg', 'órtese de punho em treliça branca com o módulo de EMG, fundo claro e sombra suave', 'reabilitacao', array['órtese','EMG','impressão 3D','punho','fundo claro','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/ns4-gravacao', 'https://brand.neurodynamics.dev/downloads/banco/ns4-gravacao.jpg', 'https://brand.neurodynamics.dev/downloads/banco/ns4-gravacao.jpg', 'fundo do módulo NS-4 em grafite com a gravação técnica, o código QR e os quatro pés, sobre fundo claro', 'dispositivos', array['NS-4','gravação','rótulo','fundo claro','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/ns4-fundo-limpo', 'https://brand.neurodynamics.dev/downloads/banco/ns4-fundo-limpo.jpg', 'https://brand.neurodynamics.dev/downloads/banco/ns4-fundo-limpo.jpg', 'fundo do módulo NS-4 em grafite com o logo e os anéis concêntricos, sem texto', 'dispositivos', array['NS-4','logo','gravação','fundo claro','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/celular-painel-sessao', 'https://brand.neurodynamics.dev/downloads/banco/celular-painel-sessao.jpg', 'https://brand.neurodynamics.dev/downloads/banco/celular-painel-sessao.jpg', 'celular com o painel da sessão em verde ao lado do módulo, sobre fundo claro', 'digital', array['celular','app','interface','reabilitação','fundo claro','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/tablet-painel-sessao', 'https://brand.neurodynamics.dev/downloads/banco/tablet-painel-sessao.jpg', 'https://brand.neurodynamics.dev/downloads/banco/tablet-painel-sessao.jpg', 'tablet com o gráfico da sessão em verde, no suporte e ao lado do módulo', 'digital', array['tablet','interface','reabilitação','fundo claro','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/fes-bicicleta', 'https://brand.neurodynamics.dev/downloads/banco/fes-bicicleta.jpg', 'https://brand.neurodynamics.dev/downloads/banco/fes-bicicleta.jpg', 'mulher pedalando numa bicicleta ergométrica na clínica, com o módulo de estimulação elétrica funcional (FES) no joelho', 'reabilitacao', array['FES','bicicleta','pessoa','clínica','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/rotulo-nd01', 'https://brand.neurodynamics.dev/downloads/banco/rotulo-nd01.jpg', 'https://brand.neurodynamics.dev/downloads/banco/rotulo-nd01.jpg', 'rótulo Investigational Device do ND-01, com a tabela de especificações e o código QR', 'dispositivos', array['rótulo','ND-01','etiqueta','gravação','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/rotulo-ns4', 'https://brand.neurodynamics.dev/downloads/banco/rotulo-ns4.jpg', 'https://brand.neurodynamics.dev/downloads/banco/rotulo-ns4.jpg', 'rótulo Investigational Device do NS-4, com a tabela de especificações e o código QR', 'dispositivos', array['rótulo','NS-4','etiqueta','gravação','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/rotulo-lb4', 'https://brand.neurodynamics.dev/downloads/banco/rotulo-lb4.jpg', 'https://brand.neurodynamics.dev/downloads/banco/rotulo-lb4.jpg', 'rótulo Investigational Device da estação LB-4, com a tabela de especificações e o código QR', 'dispositivos', array['rótulo','LB-4','etiqueta','gravação','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/rotulo-fk2', 'https://brand.neurodynamics.dev/downloads/banco/rotulo-fk2.jpg', 'https://brand.neurodynamics.dev/downloads/banco/rotulo-fk2.jpg', 'rótulo Investigational Device do kit de campo FK-2, com a tabela de especificações e o código QR', 'dispositivos', array['rótulo','FK-2','etiqueta','gravação','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.')
) as v(banco_id, pagina, imagem, descricao, tema, tags, autor, licenca)
on conflict (banco, banco_id) do update
  set pagina = excluded.pagina, imagem = excluded.imagem, descricao = excluded.descricao,
      tema = excluded.tema, tags = excluded.tags, autor = excluded.autor, licenca = excluded.licenca,
      status        = case when f.decidida_por = 'NeuroDynamics' then 'fila' else f.status end,
      manual        = case when f.decidida_por = 'NeuroDynamics' then false else f.manual end,
      enquadramento = case when f.decidida_por = 'NeuroDynamics' then null else f.enquadramento end,
      paleta        = case when f.decidida_por = 'NeuroDynamics' then null else f.paleta end,
      decidida_em   = case when f.decidida_por = 'NeuroDynamics' then null else f.decidida_em end,
      decidida_por  = case when f.decidida_por = 'NeuroDynamics' then null else f.decidida_por end,
      atualizado_em = now();

-- As 36 da 2.35.0 que ninguém decidiu ainda voltam para a fila.
update public.fotos
   set status = 'fila', manual = false, enquadramento = null, paleta = null,
       decidida_em = null, decidida_por = null, atualizado_em = now()
 where banco = 'link' and banco_id like 'neurodynamics/%' and decidida_por = 'NeuroDynamics';

insert into public.migracoes (id, descricao) values
  ('2.36.0_imagens_neurodynamics_2', 'Todas as imagens geradas pela NeuroDynamics (67) ficam na fila de curadoria do banco de imagens, nenhuma aprovada sem a gestão')
on conflict (id) do nothing;

-- ------------------------------------------------------------
-- O QUE O SQL EDITOR MOSTRA NO FIM
-- ------------------------------------------------------------
select (select count(*) from fotos where status = 'fila') as "para avaliar",
       (select count(*) from fotos where banco_id like 'neurodynamics/%' and status = 'fila') as "da NeuroDynamics na fila",
       (select count(*) from fotos where status = 'aprovada') as "no banco";

-- ============================================================
-- FIM, SOMA 2.36.0
-- ============================================================
