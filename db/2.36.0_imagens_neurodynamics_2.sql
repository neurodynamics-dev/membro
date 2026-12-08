-- ============================================================
-- SOMA 2.36.0, MIGRAÇÃO, NeuroDynamics
-- AS IMAGENS NOVAS DA NEURODYNAMICS, NA FILA DE CURADORIA.
--
-- 10 imagens geradas pela NeuroDynamics entram na FILA do banco de
-- imagens, para a gestão decidir no Studio (aprovar ou rejeitar):
--   3 conceitos (tomógrafo, circuito flexível, touca de EEG) e
--   7 cenas do hero do site (EEG de perfil, corredor com prótese,
--   encaixe da prótese, tomografia, microscópio, cirurgia, envase).
-- Os arquivos estão em brand.neurodynamics.dev/downloads/banco.
--
--   banco 'link', banco_id 'neurodynamics/<nome>', imagem e página no
--   endereço do manual, autor NeuroDynamics, tag 'gerada com IA'.
--
-- Nada entra aprovado. Uma que a gestão já tenha decidido (aprovada ou
-- rejeitada) mantém a decisão; as 3 que uma versão anterior desta
-- migração aprovou sozinha voltam para a fila.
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
  ('neurodynamics/toca-eeg-no-laboratorio', 'https://brand.neurodynamics.dev/downloads/banco/toca-eeg-no-laboratorio.jpg', 'https://brand.neurodynamics.dev/downloads/banco/toca-eeg-no-laboratorio.jpg', 'touca de EEG branca sobre um suporte no laboratório, luz roxa lateral e pontos de luz Synapse', 'dispositivos', array['EEG','touca','laboratório','roxo','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.')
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

insert into public.migracoes (id, descricao) values
  ('2.36.0_imagens_neurodynamics_2', '10 imagens geradas pela NeuroDynamics (3 conceitos e 7 cenas do hero) entram na fila de curadoria do banco de imagens')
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
