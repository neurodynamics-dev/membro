-- SOMA • NeuroDynamics Insight, edição 02 (dezembro de 2026).
-- A capa é um fotograma do vídeo. A página do item abre o MP4 integral.
-- Os dois endereços identificam a revisão exata submetida à curadoria.
begin;

insert into public.fotos
  (banco, banco_id, pagina, imagem, descricao, tags, autor, origem, status, manual)
values (
  'link', 'neurodynamics/reel-insight-2026-ed02',
  'https://raw.githubusercontent.com/neurodynamics-dev/membro/2793f4f4060a922d87bde40f54bcc1ff8a3579e4/db/fontes/insight-2026/insight-2026-reel.mp4',
  'https://raw.githubusercontent.com/neurodynamics-dev/membro/2793f4f4060a922d87bde40f54bcc1ff8a3579e4/db/fontes/insight-2026/insight-2026-capa.jpg',
  'O ano da equipe. Reel vertical da NeuroDynamics Insight, edição 02, com desenhos da revista e trilha instrumental original.',
  array['vídeo','reel','Insight','2026','retrospectiva'],
  'NeuroDynamics', 'link', 'fila', false
)
on conflict (banco, banco_id) do nothing;

insert into public.migracoes (id, descricao)
values ('2.38.0_reel_insight_2026', 'Reel da Insight 02 e fotograma de capa na fila de curadoria.')
on conflict (id) do nothing;

commit;
