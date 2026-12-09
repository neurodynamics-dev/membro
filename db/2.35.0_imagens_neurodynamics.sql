-- ============================================================
-- SOMA 2.35.0, MIGRAÇÃO, NeuroDynamics
-- AS IMAGENS DA NEURODYNAMICS NA FILA DO BANCO DE IMAGENS.
--
-- As 36 imagens geradas pela NeuroDynamics (conceitos de produto,
-- laboratório, reabilitação, abstratos), publicadas no manual da
-- marca em brand.neurodynamics.dev/downloads/banco, entram na FILA
-- de curadoria: nenhuma é aprovada por esta migração, quem decide
-- é a gestão (Studio, Banco de imagens, Para avaliar).
--
--   banco 'link', banco_id 'neurodynamics/<nome>', imagem e página no
--   endereço do manual, autor NeuroDynamics, tag 'gerada com IA'.
--
-- Uma que a gestão já tenha aprovado ou rejeitado mantém a decisão;
-- só volta para a fila a que ainda leva a marca decidida_por
-- 'NeuroDynamics' (versão antiga desta migração).
--
-- Pré-requisito: a 2.26.0. Idempotente.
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
select 'link', 'neurodynamics/' || v.slug,
       'https://brand.neurodynamics.dev/downloads/banco/' || v.slug || '.jpg',
       'https://brand.neurodynamics.dev/downloads/banco/' || v.slug || '.jpg',
       v.descricao, v.tema, v.tags, 'NeuroDynamics',
       'Imagem da NeuroDynamics, gerada com IA. Conceito de design, sem pacientes reais; uso livre nas peças da marca.',
       'link', 'fila', false
from (values
  ('nd01-modulo', 'módulo de estimulação ND-01, squircle cinza com a luz Synapse acesa, fundo preto', 'dispositivos', array['ND-01','módulo','produto','fundo preto','gerada com IA','conceito']::text[]),
  ('nd01-anel-de-luz', 'anel de luz translúcido do módulo ND-01, peça isolada', 'dispositivos', array['ND-01','peça','luz','fundo preto','gerada com IA','conceito']::text[]),
  ('nd01-placa', 'placa de circuito do módulo ND-01, vista de cima', 'eletronica', array['ND-01','placa','PCB','fundo preto','gerada com IA','conceito']::text[]),
  ('nd01-bateria', 'bateria plana do módulo ND-01, peça isolada', 'eletronica', array['ND-01','bateria','peça','fundo preto','gerada com IA','conceito']::text[]),
  ('nd01-chassi-bobina', 'chassi do módulo ND-01 com a bobina de carga sem fio', 'eletronica', array['ND-01','bobina','chassi','fundo preto','gerada com IA','conceito']::text[]),
  ('nd01-base', 'base inferior do módulo ND-01 com os contatos dos eletrodos', 'dispositivos', array['ND-01','peça','eletrodos','fundo preto','gerada com IA','conceito']::text[]),
  ('nd01-guia-eletrodos', 'guia transparente com quatro eletrodos do ND-01', 'dispositivos', array['ND-01','eletrodos','fundo preto','gerada com IA','conceito']::text[]),
  ('nd01-eletrodos', 'quatro eletrodos de gel do ND-01 sobre fundo preto', 'dispositivos', array['ND-01','eletrodos','gel','fundo preto','gerada com IA','conceito']::text[]),
  ('nd01-peliculas', 'películas protetoras dos eletrodos do ND-01', 'dispositivos', array['ND-01','eletrodos','fundo preto','gerada com IA','conceito']::text[]),
  ('nd01-detalhe-luz', 'detalhe do canto do ND-01 com a borda de luz Synapse e o botão', 'dispositivos', array['ND-01','detalhe','luz','macro','gerada com IA','conceito']::text[]),
  ('nd01-detalhe-grade', 'detalhe da grade perfurada do ND-01 com a luz por trás', 'dispositivos', array['ND-01','detalhe','textura','macro','gerada com IA','conceito']::text[]),
  ('nd01-detalhe-chip', 'detalhe do chip ND-01 na placa, com o LED aceso', 'eletronica', array['ND-01','chip','PCB','macro','gerada com IA','conceito']::text[]),
  ('nd01-detalhe-adesivo', 'detalhe do contato metálico sob o adesivo do eletrodo', 'dispositivos', array['ND-01','eletrodos','detalhe','macro','gerada com IA','conceito']::text[]),
  ('nd01-detalhe-conector', 'detalhe do conector do cabo encaixado no módulo, com luz verde', 'dispositivos', array['ND-01','conector','cabo','macro','gerada com IA','conceito']::text[]),
  ('ns4-rotulo', 'rótulo gravado no fundo do módulo NS-4', 'dispositivos', array['NS-4','rótulo','gravação','gerada com IA','conceito']::text[]),
  ('ns4-logo-tampa', 'logo NeuroDynamics gravada na tampa do módulo', 'dispositivos', array['NS-4','logo','gravação','gerada com IA','conceito']::text[]),
  ('nx3-controle', 'controle de mão NX-3 da família de dispositivos', 'dispositivos', array['NX-3','controle','produto','gerada com IA','conceito']::text[]),
  ('cr200-base-de-carga', 'base de carga CR-200 com a luz Synapse, sobre a mesa', 'dispositivos', array['CR-200','base de carga','casa','gerada com IA','conceito']::text[]),
  ('ns4-translucido', 'módulo NS-4 com carcaça translúcida mostrando a placa e o anel de luz', 'eletronica', array['NS-4','translúcido','placa','fundo preto','gerada com IA','conceito']::text[]),
  ('nd-link', 'ND-Link, o receptor da família de dispositivos', 'dispositivos', array['ND-Link','produto','gerada com IA','conceito']::text[]),
  ('materiais', 'amostras de materiais e acabamentos da família de dispositivos', 'dispositivos', array['materiais','acabamento','vertical','gerada com IA','conceito']::text[]),
  ('ns4-grafite', 'módulo NS-4 em grafite com a gravação técnica no fundo', 'dispositivos', array['NS-4','grafite','gravação','gerada com IA','conceito']::text[]),
  ('ns4-prata', 'módulo NS-4 em prata com a gravação técnica no fundo', 'dispositivos', array['NS-4','prata','gravação','gerada com IA','conceito']::text[]),
  ('ortese-branca', 'órtese de punho impressa em branco com o módulo de EMG', 'reabilitacao', array['órtese','EMG','impressão 3D','punho','gerada com IA','conceito']::text[]),
  ('ortese-teal', 'órtese de punho impressa em verde-petróleo com o módulo de EMG', 'reabilitacao', array['órtese','EMG','impressão 3D','punho','gerada com IA','conceito']::text[]),
  ('tablet-painel-pt', 'tablet com o painel da sessão de reabilitação, em português, ao lado do módulo', 'digital', array['tablet','interface','português','reabilitação','gerada com IA','conceito']::text[]),
  ('tablet-painel-en', 'tablet com o painel da sessão de reabilitação, em inglês, ao lado do módulo', 'digital', array['tablet','interface','inglês','reabilitação','gerada com IA','conceito']::text[]),
  ('celular-app-pt', 'celular com o acompanhamento da sessão, em português, ao lado do módulo', 'digital', array['celular','app','interface','português','gerada com IA','conceito']::text[]),
  ('celular-app-en', 'celular com o acompanhamento da sessão, em inglês, ao lado do módulo', 'digital', array['celular','app','interface','inglês','gerada com IA','conceito']::text[]),
  ('ortese-em-uso-claro', 'pessoa usando a órtese de punho com o módulo, fundo claro', 'reabilitacao', array['órtese','pessoa','perfil','fundo claro','gerada com IA','conceito']::text[]),
  ('ortese-em-uso-escuro', 'pessoa usando a órtese de punho com o módulo, fundo escuro', 'reabilitacao', array['órtese','pessoa','fundo escuro','vertical','gerada com IA','conceito']::text[]),
  ('emg-antebraco-pt', 'eletrodos de EMG no antebraço, preensão e a tela de sinais em português', 'reabilitacao', array['EMG','eletrodos','antebraço','interface','português','gerada com IA','conceito']::text[]),
  ('emg-antebraco-en', 'eletrodos de EMG no antebraço, preensão e a tela de sinais em inglês', 'reabilitacao', array['EMG','eletrodos','antebraço','interface','inglês','gerada com IA','conceito']::text[]),
  ('touca-eeg', 'pessoa com touca de EEG e o módulo no ombro', 'neuro', array['EEG','touca','pessoa','neuro','gerada com IA','conceito']::text[]),
  ('tdcs-em-casa', 'pessoa lendo em casa com a faixa de tDCS e o módulo ao lado', 'neuro', array['tDCS','estimulação','casa','pessoa','gerada com IA','conceito']::text[]),
  ('gvs-equilibrio', 'pessoa em pé numa plataforma de equilíbrio com estimulação vestibular (GVS)', 'reabilitacao', array['GVS','equilíbrio','pessoa','vestibular','gerada com IA','conceito']::text[])
) as v(slug, descricao, tema, tags)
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
  ('2.35.0_imagens_neurodynamics', 'As 36 imagens geradas pela NeuroDynamics entram na fila do banco de imagens (banco link, nenhuma aprovada sem a gestão)')
on conflict (id) do nothing;

select (select count(*) from fotos where status = 'fila') as "para avaliar",
       (select count(*) from fotos where banco_id like 'neurodynamics/%' and status = 'fila') as "da NeuroDynamics na fila",
       (select count(*) from fotos where status = 'aprovada') as "no banco";
