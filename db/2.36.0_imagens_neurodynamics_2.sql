-- ============================================================
-- SOMA 2.36.0, MIGRAÇÃO, NeuroDynamics
-- AS IMAGENS DA NEURODYNAMICS NO BANCO DE IMAGENS.
--
-- Mais 3 imagens geradas pela NeuroDynamics (tomógrafo, circuito
-- flexível e touca de EEG), publicadas no manual da
-- marca em brand.neurodynamics.dev/downloads/banco, entram no banco
-- já aprovadas: cada uma foi escolhida na hora em que foi feita.
--
--   banco 'link', banco_id 'neurodynamics/<nome>', imagem e página no
--   endereço do manual, autor NeuroDynamics, tag 'gerada com IA'.
--
-- Aparecem em Studio, Banco de imagens, e em Marca, Galeria de
-- fotos, e saem também em fotos_banco_publico. Uma que a gestão já
-- tenha rejeitado continua rejeitada.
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
                               enquadramento, paleta, origem, status, manual, decidida_em, decidida_por)
select 'link', v.banco_id, v.pagina, v.imagem, v.descricao, v.tema, v.tags, v.autor, v.licenca,
       v.enquadramento, v.paleta, 'link', 'aprovada', true, now(), 'NeuroDynamics'
from (values
  ('neurodynamics/tomografo-sala-escura', 'https://brand.neurodynamics.dev/downloads/banco/tomografo-sala-escura.jpg', 'https://brand.neurodynamics.dev/downloads/banco/tomografo-sala-escura.jpg', 'sala escura com um tomógrafo grande, anel com a luz Synapse acesa e a maca vazia', 'dispositivos', array['tomografia','sala de exames','equipamento','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.', null, 'ion'),
  ('neurodynamics/circuito-flexivel-ns4', 'https://brand.neurodynamics.dev/downloads/banco/circuito-flexivel-ns4.jpg', 'https://brand.neurodynamics.dev/downloads/banco/circuito-flexivel-ns4.jpg', 'placa flexível do módulo de estimulação, microcontrolador, bobina de cobre e fio de luz Synapse, fundo preto', 'eletronica', array['firmware','eletrônica embarcada','macro','produto','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.', null, 'ion'),
  ('neurodynamics/toca-eeg-no-laboratorio', 'https://brand.neurodynamics.dev/downloads/banco/toca-eeg-no-laboratorio.jpg', 'https://brand.neurodynamics.dev/downloads/banco/toca-eeg-no-laboratorio.jpg', 'touca de EEG branca sobre um suporte no laboratório, luz roxa lateral e pontos de luz Synapse', 'dispositivos', array['EEG','touca','laboratório','roxo','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.', null, 'ion')
) as v(banco_id, pagina, imagem, descricao, tema, tags, autor, licenca, enquadramento, paleta)
on conflict (banco, banco_id) do update
  set pagina = excluded.pagina, imagem = excluded.imagem, descricao = excluded.descricao,
      tema = excluded.tema, tags = excluded.tags, autor = excluded.autor, licenca = excluded.licenca,
      status = case when f.status = 'descartada' then f.status else 'aprovada' end,
      atualizado_em = now();

insert into public.migracoes (id, descricao) values
  ('2.36.0_imagens_neurodynamics_2', 'Mais 3 imagens geradas pela NeuroDynamics (tomógrafo, circuito flexível, touca de EEG) entram no banco de imagens já aprovadas')
on conflict (id) do nothing;

-- ------------------------------------------------------------
-- O QUE O SQL EDITOR MOSTRA NO FIM
-- ------------------------------------------------------------
select (select count(*) from fotos where status = 'aprovada') as "no banco",
       (select count(*) from fotos where banco_id like 'neurodynamics/%' and status = 'aprovada') as "da NeuroDynamics";

-- ============================================================
-- FIM, SOMA 2.36.0
-- ============================================================
