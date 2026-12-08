-- ============================================================
-- SOMA 2.39.0, MIGRAÇÃO, NeuroDynamics
-- DETALHES DE EQUIPAMENTO E VÍDEOS CURTOS, NA FILA DE CURADORIA.
--
-- Nenhuma imagem entra aprovada: a gestão decide uma a uma no Studio,
-- Banco de imagens (aprovar ou rejeitar). Esta migração põe na FILA
-- 11 itens novos, para composições, posts, pôsteres, apresentações e site:
--   * 8 recortes de equipamento hospitalar e de hardware, sempre só uma
--     parte da peça, nunca um produto inteiro: base de pod sensor de
--     beira-leito, chapa perfurada de carrinho de posto de enfermagem,
--     dissipador com cabo de rede, base de dock de tablet, junta de
--     órtese, painel de sliders de monitor de leito, microfone de
--     transcrição num carrinho e mão robótica de reabilitação;
--   * 3 vídeos curtos de varredura lateral com luz em movimento. O Banco
--     de imagens ainda não toca vídeo: cada vídeo entra pelo quadro de
--     capa (imagem) e a página aponta para o mp4, em
--     brand.neurodynamics.dev/downloads/banco/video.
--
--   banco 'link', banco_id 'neurodynamics/<nome>', autor NeuroDynamics.
--
-- O que a gestão já decidiu (aprovada ou rejeitada) mantém a decisão.
--
-- Pré-requisito: a 2.26.0 (as 96 anteriores estão na 2.35.0, 2.36.0 e 2.37.0).
-- Idempotente. COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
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
  ('neurodynamics/nd-detalhe-pod-sensor', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-pod-sensor.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-pod-sensor.jpg', 'detalhe da base de um pod sensor de beira-leito: alça de tecido passando pelo encaixe, alívio de cabo e a marca gravada; só um recorte da peça, fundo cinza claro', 'dispositivos', array['detalhe','sensor','beira-leito','pod','alívio de cabo','alça','macro','horizontal','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd-detalhe-chapa-carrinho', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-chapa-carrinho.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-chapa-carrinho.jpg', 'canto de chapa perfurada de um carrinho de posto de enfermagem, com o chicote de cabos preso por uma fita de velcro com detalhe verde-limão; só um recorte', 'dispositivos', array['detalhe','posto de enfermagem','carrinho','chapa perfurada','cabos','macro','horizontal','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd-detalhe-dissipador-rj45', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-dissipador-rj45.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-dissipador-rj45.jpg', 'face de aletas de uma unidade de computação de leito, com cabo de rede no conector RJ45 e luzes de estado; só um recorte', 'eletronica', array['detalhe','computação de leito','dissipador','rede','RJ45','macro','horizontal','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd-detalhe-base-dock', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-base-dock.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-base-dock.jpg', 'base de um dock de tablet de enfermagem, em branco fosco com relevos em pílula, rótulo gravado e cabo com alívio; só um recorte, sem tablet', 'dispositivos', array['detalhe','posto de enfermagem','tablet','dock','base','macro','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd-detalhe-junta-ortese', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-junta-ortese.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-junta-ortese.jpg', 'junta articulada de uma órtese de reabilitação, com disco perfurado, parafusos, tira e cabo de sensor; só um recorte, sem pessoa', 'reabilitacao', array['detalhe','órtese','junta','reabilitação','sensor','macro','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd-detalhe-painel-sliders', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-painel-sliders.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-painel-sliders.jpg', 'painel de controle de um monitor de leito, com sliders (um deles verde-limão), grade perfurada e ícones em relevo; só um recorte', 'dispositivos', array['detalhe','monitor de leito','painel','sliders','macro','horizontal','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd-detalhe-microfone-carrinho', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-microfone-carrinho.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-microfone-carrinho.jpg', 'haste flexível de microfone presa à alça de um carrinho de posto de enfermagem, para ditado e transcrição da evolução clínica, com o botão de gravação aceso e a borda de uma tela; só um recorte', 'dispositivos', array['detalhe','transcrição','microfone','carrinho','posto de enfermagem','horizontal','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd-detalhe-mao-reabilitacao', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-mao-reabilitacao.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd-detalhe-mao-reabilitacao.jpg', 'mão robótica de reabilitação com cabos de tendão e juntas pequenas, um detalhe verde-limão no nó do dedo; só um recorte, sem pessoa', 'reabilitacao', array['detalhe','mão robótica','reabilitação','tendões','macro','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd-video-dissipador-rj45', 'https://brand.neurodynamics.dev/downloads/banco/video/nd-video-dissipador-rj45.mp4', 'https://brand.neurodynamics.dev/downloads/banco/nd-video-dissipador-rj45.jpg', 'vídeo curto (5 s) de varredura lateral sobre as aletas do dissipador de uma unidade de computação de leito, com luz percorrendo as aletas e luzes de estado piscando. O arquivo mp4 está em https://brand.neurodynamics.dev/downloads/banco/video/nd-video-dissipador-rj45.mp4 (a imagem é o quadro de capa)', 'eletronica', array['vídeo','detalhe','computação de leito','dissipador','varredura','luz em movimento','horizontal','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd-video-chapa-carrinho', 'https://brand.neurodynamics.dev/downloads/banco/video/nd-video-chapa-carrinho.mp4', 'https://brand.neurodynamics.dev/downloads/banco/nd-video-chapa-carrinho.jpg', 'vídeo curto (5 s) de varredura lateral sobre uma chapa perfurada de carrinho de posto de enfermagem, com luz atravessando as perfurações e pulsos de luz nos cabos. O arquivo mp4 está em https://brand.neurodynamics.dev/downloads/banco/video/nd-video-chapa-carrinho.mp4 (a imagem é o quadro de capa)', 'dispositivos', array['vídeo','detalhe','posto de enfermagem','chapa perfurada','varredura','luz em movimento','horizontal','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd-video-microfone-carrinho', 'https://brand.neurodynamics.dev/downloads/banco/video/nd-video-microfone-carrinho.mp4', 'https://brand.neurodynamics.dev/downloads/banco/nd-video-microfone-carrinho.jpg', 'vídeo curto (5 s) de varredura lateral sobre a alça de um carrinho de posto de enfermagem e a haste do microfone de transcrição, com a lâmpada de gravação pulsando. O arquivo mp4 está em https://brand.neurodynamics.dev/downloads/banco/video/nd-video-microfone-carrinho.mp4 (a imagem é o quadro de capa)', 'dispositivos', array['vídeo','detalhe','transcrição','microfone','varredura','luz em movimento','horizontal','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.')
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

-- As que ninguém decidiu ainda continuam na fila.
update public.fotos
   set status = 'fila', manual = false, enquadramento = null, paleta = null,
       decidida_em = null, decidida_por = null, atualizado_em = now()
 where banco = 'link' and banco_id like 'neurodynamics/%' and decidida_por = 'NeuroDynamics';

insert into public.migracoes (id, descricao) values
  ('2.39.0_imagens_neurodynamics_4', '{N} itens novos (8 detalhes de equipamento e 3 vídeos curtos) ficam na fila de curadoria do banco de imagens, nenhum aprovado sem a gestão')
on conflict (id) do nothing;

-- ------------------------------------------------------------
-- O QUE O SQL EDITOR MOSTRA NO FIM
-- ------------------------------------------------------------
select (select count(*) from fotos where status = 'fila') as "para avaliar",
       (select count(*) from fotos where banco_id like 'neurodynamics/%' and status = 'fila') as "da NeuroDynamics na fila",
       (select count(*) from fotos where status = 'aprovada') as "no banco";

-- ============================================================
-- FIM, SOMA 2.39.0
-- ============================================================
