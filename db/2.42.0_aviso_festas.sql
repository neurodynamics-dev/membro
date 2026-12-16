begin;
-- ============================================================
-- 2.42.0: o layout "festas" no quadro de avisos (a árvore de neurônios)
-- e o aviso de boas festas de 2026, até 6 de janeiro.
-- ============================================================
alter table public.portal_avisos drop constraint if exists portal_aviso_layout;
alter table public.portal_avisos add constraint portal_aviso_layout check (layout in
  ('padrao','destaque','urgente','evento','conquista','hero','numero','contagem','lista','citacao','progresso','festas'));

-- o rascunho "Boas festas!" sem texto, se houver, vira o aviso; senão, entra um novo
with rasc as (
  update public.portal_avisos set titulo = 'Boas *festas*, equipe!',
         corpo = 'Obrigado por cada sinapse de 2026. Agora é hora de descansar e recarregar: o reporte semanal e as reuniões ficam suspensos nas férias. Nos vemos em 2027.',
         layout = 'festas', familia = null, data_inicio = date '2026-12-16', data_fim = date '2027-01-06', ordem = 0, publicado = true, atualizado_em = now()
   where id = (select id from public.portal_avisos where titulo ilike 'boas festas%' and coalesce(corpo,'') = '' and not publicado
                order by criado_em desc limit 1)
  returning id)
insert into public.portal_avisos (titulo, corpo, layout, data_inicio, data_fim, ordem, publicado, criado_por)
select 'Boas *festas*, equipe!',
       'Obrigado por cada sinapse de 2026. Agora é hora de descansar e recarregar: o reporte semanal e as reuniões ficam suspensos nas férias. Nos vemos em 2027.',
       'festas', date '2026-12-16', date '2027-01-06', 0, true, 'Leadership'
 where not exists (select 1 from rasc)
   and not exists (select 1 from public.portal_avisos where layout = 'festas' and data_inicio = date '2026-12-16');

insert into public.migracoes(id, descricao) values ('2.42.0_aviso_festas',
  'Quadro de avisos: layout festas (árvore de neurônios com sinais e neve) e o aviso de boas festas de 2026')
on conflict (id) do nothing;
commit;
