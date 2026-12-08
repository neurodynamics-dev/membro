-- ============================================================
-- SOMA 2.37.0, MIGRAÇÃO, NeuroDynamics
-- AS IMAGENS GERADAS QUE FALTAVAM, NA FILA DE CURADORIA.
--
-- Nenhuma imagem entra aprovada: a gestão decide uma a uma no Studio,
-- Banco de imagens (aprovar ou rejeitar). Esta migração põe na FILA as
-- 30 imagens que a 2.36.0 ainda não trazia:
--   * 2 do ND-01 em fundo branco (vista explodida e módulo fechado);
--   * 3 conceitos de dispositivo que tinham ficado de lado: a estação
--     LB-4, o módulo DE-12 em titânio e a maleta de campo FK-2;
--   * 2 rascunhos da cena do corredor com a prótese;
--   * 6 telas de interface (EMG, celular e tablet), em inglês e em
--     português;
--   * 5 diagramas de posicionamento de eletrodos (FES, EMG, EEG, tDCS e
--     GVS). Estes foram desenhados em código, não gerados por IA: a
--     licença e as tags dizem isso;
--   * 4 versões anteriores de peças e painéis do ND-01 (placa, tampa,
--     tablet e celular);
--   * 8 imagens da primeira galeria do ND-01 (a versão anterior, ainda
--     com o código ND-01 nas imagens): o módulo no fundo verde, o rótulo,
--     o conector, a bandeja de espuma com as dez peças (inclui os eletrodos
--     de gel e as películas), a placa, a bobina, o eletrodo de gel com a
--     película e o logo na tampa.
-- Os arquivos estão em brand.neurodynamics.dev/downloads/banco.
--
--   banco 'link', banco_id 'neurodynamics/<nome>', imagem e página no
--   endereço do manual, autor NeuroDynamics.
--
-- O que a gestão já decidiu (aprovada ou rejeitada) mantém a decisão.
-- A cena do microscópio (rosto de um membro da equipe) continua de fora
-- até a pessoa autorizar o uso.
--
-- Pré-requisito: a 2.26.0 (a 2.35.0 e a 2.36.0 trazem as outras 66).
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
  ('neurodynamics/nd01-explodido', 'https://brand.neurodynamics.dev/downloads/banco/nd01-explodido.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-explodido.jpg', 'vista explodida do módulo ND-01, as camadas separadas uma sobre a outra, sobre fundo branco', 'dispositivos', array['ND-01','explodido','camadas','fundo branco','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-fechado-branco', 'https://brand.neurodynamics.dev/downloads/banco/nd01-fechado-branco.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-fechado-branco.jpg', 'módulo ND-01 fechado, em perspectiva, sobre fundo branco', 'dispositivos', array['ND-01','módulo','produto','fundo branco','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/lb4-estacao', 'https://brand.neurodynamics.dev/downloads/banco/lb4-estacao.jpg', 'https://brand.neurodynamics.dev/downloads/banco/lb4-estacao.jpg', 'estação de bancada LB-4: caixa de aço cinza com painel frontal perfurado, quatro conectores multipino e o rótulo Investigational Device', 'dispositivos', array['LB-4','estação','laboratório','conector','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/de12-titanio', 'https://brand.neurodynamics.dev/downloads/banco/de12-titanio.jpg', 'https://brand.neurodynamics.dev/downloads/banco/de12-titanio.jpg', 'módulo DE-12 em titânio com pinos de contato dourados, preso a uma pulseira verde-clara', 'dispositivos', array['DE-12','titânio','pinos','macro','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/fk2-maleta', 'https://brand.neurodynamics.dev/downloads/banco/fk2-maleta.jpg', 'https://brand.neurodynamics.dev/downloads/banco/fk2-maleta.jpg', 'kit de campo FK-2 numa maleta rígida: módulo, cabo, eletrodos adesivos e o rótulo Investigational Device', 'dispositivos', array['FK-2','kit de campo','maleta','rótulo','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/hero-corredor-rascunho-1', 'https://brand.neurodynamics.dev/downloads/banco/hero-corredor-rascunho-1.jpg', 'https://brand.neurodynamics.dev/downloads/banco/hero-corredor-rascunho-1.jpg', 'rascunho da cena do corredor: prótese de lâmina na esteira, fundo preto, luz laranja de contorno', 'reabilitacao', array['prótese','corredor','esteira','rascunho','hero','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/hero-corredor-rascunho-2', 'https://brand.neurodynamics.dev/downloads/banco/hero-corredor-rascunho-2.jpg', 'https://brand.neurodynamics.dev/downloads/banco/hero-corredor-rascunho-2.jpg', 'rascunho da cena do corredor: prótese de lâmina e perna natural na esteira, fundo preto, luz laranja de contorno', 'reabilitacao', array['prótese','corredor','esteira','rascunho','hero','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/tela-emg-en', 'https://brand.neurodynamics.dev/downloads/banco/tela-emg-en.jpg', 'https://brand.neurodynamics.dev/downloads/banco/tela-emg-en.jpg', 'tela de sinais de EMG por músculo e força de preensão, em inglês', 'digital', array['EMG','interface','inglês','tela','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/tela-emg-pt', 'https://brand.neurodynamics.dev/downloads/banco/tela-emg-pt.jpg', 'https://brand.neurodynamics.dev/downloads/banco/tela-emg-pt.jpg', 'tela de sinais de EMG por músculo e força de preensão, em português', 'digital', array['EMG','interface','português','tela','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/tela-celular-sessao-en', 'https://brand.neurodynamics.dev/downloads/banco/tela-celular-sessao-en.jpg', 'https://brand.neurodynamics.dev/downloads/banco/tela-celular-sessao-en.jpg', 'tela do celular com a sessão 14 e o tempo restante, em inglês', 'digital', array['celular','app','interface','inglês','tela','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/tela-celular-sessao-pt', 'https://brand.neurodynamics.dev/downloads/banco/tela-celular-sessao-pt.jpg', 'https://brand.neurodynamics.dev/downloads/banco/tela-celular-sessao-pt.jpg', 'tela do celular com a sessão 14 e o tempo restante, em português', 'digital', array['celular','app','interface','português','tela','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/tela-tablet-punho-en', 'https://brand.neurodynamics.dev/downloads/banco/tela-tablet-punho-en.jpg', 'https://brand.neurodynamics.dev/downloads/banco/tela-tablet-punho-en.jpg', 'tela do tablet com o painel de reabilitação de punho, em inglês', 'digital', array['tablet','interface','inglês','reabilitação','tela','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/tela-tablet-punho-pt', 'https://brand.neurodynamics.dev/downloads/banco/tela-tablet-punho-pt.jpg', 'https://brand.neurodynamics.dev/downloads/banco/tela-tablet-punho-pt.jpg', 'tela do tablet com o painel de reabilitação de punho, em português', 'digital', array['tablet','interface','português','reabilitação','tela','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/eletrodos-fes', 'https://brand.neurodynamics.dev/downloads/banco/eletrodos-fes.jpg', 'https://brand.neurodynamics.dev/downloads/banco/eletrodos-fes.jpg', 'diagrama do posicionamento dos eletrodos de FES na perna, no ciclismo', 'reabilitacao', array['FES','eletrodos','diagrama','perna','ilustração','conceito']::text[], 'NeuroDynamics', 'Ilustração da NeuroDynamics. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/eletrodos-emg', 'https://brand.neurodynamics.dev/downloads/banco/eletrodos-emg.jpg', 'https://brand.neurodynamics.dev/downloads/banco/eletrodos-emg.jpg', 'diagrama do posicionamento dos eletrodos de EMG no antebraço', 'reabilitacao', array['EMG','eletrodos','diagrama','antebraço','ilustração','conceito']::text[], 'NeuroDynamics', 'Ilustração da NeuroDynamics. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/eletrodos-eeg', 'https://brand.neurodynamics.dev/downloads/banco/eletrodos-eeg.jpg', 'https://brand.neurodynamics.dev/downloads/banco/eletrodos-eeg.jpg', 'diagrama do posicionamento dos eletrodos de EEG na cabeça', 'neuro', array['EEG','eletrodos','diagrama','cabeça','ilustração','conceito']::text[], 'NeuroDynamics', 'Ilustração da NeuroDynamics. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/eletrodos-tdcs', 'https://brand.neurodynamics.dev/downloads/banco/eletrodos-tdcs.jpg', 'https://brand.neurodynamics.dev/downloads/banco/eletrodos-tdcs.jpg', 'diagrama do posicionamento dos eletrodos de tDCS na cabeça, com a faixa', 'neuro', array['tDCS','eletrodos','diagrama','cabeça','ilustração','conceito']::text[], 'NeuroDynamics', 'Ilustração da NeuroDynamics. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/eletrodos-gvs', 'https://brand.neurodynamics.dev/downloads/banco/eletrodos-gvs.jpg', 'https://brand.neurodynamics.dev/downloads/banco/eletrodos-gvs.jpg', 'diagrama do posicionamento do eletrodo de GVS atrás da orelha, para o equilíbrio', 'reabilitacao', array['GVS','eletrodos','diagrama','equilíbrio','ilustração','conceito']::text[], 'NeuroDynamics', 'Ilustração da NeuroDynamics. Conceito de design, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-placa-v1', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-placa-v1.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-placa-v1.jpg', 'versão anterior da placa de circuito preta do ND-01, com chips e contatos dourados', 'eletronica', array['ND-01','placa','PCB','fundo preto','versão anterior','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-camada-tampa-v1', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-tampa-v1.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-camada-tampa-v1.jpg', 'versão anterior da tampa do ND-01, com o nome gravado em fonte com serifa', 'dispositivos', array['ND-01','tampa','peça','fundo preto','versão anterior','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/tablet-painel-sessao-v1', 'https://brand.neurodynamics.dev/downloads/banco/tablet-painel-sessao-v1.jpg', 'https://brand.neurodynamics.dev/downloads/banco/tablet-painel-sessao-v1.jpg', 'versão anterior do tablet com o gráfico da sessão em verde, no suporte e ao lado do módulo', 'digital', array['tablet','interface','reabilitação','versão anterior','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/celular-painel-sessao-v1', 'https://brand.neurodynamics.dev/downloads/banco/celular-painel-sessao-v1.jpg', 'https://brand.neurodynamics.dev/downloads/banco/celular-painel-sessao-v1.jpg', 'versão anterior do celular com o painel da sessão em verde, ao lado do módulo', 'digital', array['celular','app','interface','reabilitação','versão anterior','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-anterior-hero', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-hero.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-hero.jpg', 'versão anterior do ND-01 sobre fundo verde-escuro, com a faixa de luz Synapse e a etiqueta Investigational Device ao lado', 'dispositivos', array['ND-01','versão anterior','módulo','luz Synapse','fundo verde','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-anterior-rotulo', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-rotulo.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-rotulo.jpg', 'versão anterior do rótulo Investigational Device do ND-01, no fundo do módulo, com a tabela de especificações e o código QR', 'dispositivos', array['ND-01','versão anterior','rótulo','Investigational Device','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-anterior-conector', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-conector.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-conector.jpg', 'macro do conector circular multipino, com anel de luz, na lateral do ND-01 (versão anterior)', 'dispositivos', array['ND-01','versão anterior','conector','macro','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-anterior-bandeja', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-bandeja.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-bandeja.jpg', 'as dez peças do ND-01 (versão anterior) numeradas de 01 a 10 em uma bandeja de espuma preta: tampa, anel de luz, placa, bateria, chassi, bobina, base, filme condutor, eletrodos de gel e películas; nos encaixes 09 e 10 os eletrodos e as películas saíram misturados', 'dispositivos', array['ND-01','versão anterior','bandeja','espuma','eletrodos','gel','películas','peças','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-anterior-placa-macro', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-placa-macro.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-placa-macro.jpg', 'macro da placa de circuito verde do ND-01 (versão anterior): capacitores eletrolíticos, indutor, microcontrolador e um LED aceso', 'eletronica', array['ND-01','versão anterior','placa','PCB','macro','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-anterior-bobina-macro', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-bobina-macro.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-bobina-macro.jpg', 'macro da bobina de carga sem fio, em cobre, sobre o disco de ferrite preto do ND-01 (versão anterior)', 'eletronica', array['ND-01','versão anterior','bobina','cobre','macro','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-anterior-eletrodo-gel', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-eletrodo-gel.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-eletrodo-gel.jpg', 'macro de um eletrodo de gel do ND-01 (versão anterior), com a película protetora sendo retirada pela aba', 'dispositivos', array['ND-01','versão anterior','eletrodos','gel','hidrogel','película','macro','vertical','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.'),
  ('neurodynamics/nd01-anterior-logo-tampa', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-logo-tampa.jpg', 'https://brand.neurodynamics.dev/downloads/banco/nd01-anterior-logo-tampa.jpg', 'macro da tampa do ND-01 (versão anterior), com o logo NeuroDynamics gravado ao lado do botão', 'dispositivos', array['ND-01','versão anterior','tampa','logo','macro','gerada com IA','conceito']::text[], 'NeuroDynamics', 'Imagem da NeuroDynamics, gerada com IA. Pessoas fictícias, sem pacientes reais; uso livre nas peças da marca.')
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

-- As que a 2.35.0/2.36.0 deixaram e ninguém decidiu ainda continuam na fila.
update public.fotos
   set status = 'fila', manual = false, enquadramento = null, paleta = null,
       decidida_em = null, decidida_por = null, atualizado_em = now()
 where banco = 'link' and banco_id like 'neurodynamics/%' and decidida_por = 'NeuroDynamics';

insert into public.migracoes (id, descricao) values
  ('2.37.0_imagens_neurodynamics_3', 'As 30 imagens geradas que faltavam (96 no total) ficam na fila de curadoria do banco de imagens, nenhuma aprovada sem a gestão')
on conflict (id) do nothing;

-- ------------------------------------------------------------
-- O QUE O SQL EDITOR MOSTRA NO FIM
-- ------------------------------------------------------------
select (select count(*) from fotos where status = 'fila') as "para avaliar",
       (select count(*) from fotos where banco_id like 'neurodynamics/%' and status = 'fila') as "da NeuroDynamics na fila",
       (select count(*) from fotos where status = 'aprovada') as "no banco";

-- ============================================================
-- FIM, SOMA 2.37.0
-- ============================================================
