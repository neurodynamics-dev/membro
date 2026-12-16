begin;

-- ============================================================
-- 2.40.0: as pílulas das funções novas e as datas comemorativas
--
-- 1. email_roteiros ganha data_anual ('12-24') e hora_anual: o roteiro
--    datado não entra na série das pílulas; ele sai uma vez por ano, na
--    data, e a tela de Pílulas avisa quando a data se aproxima sem envio
--    na fila. No texto, {{ano}} e {{ano_seguinte}} viram o ano da data
--    do envio (o mailer troca ao montar o e-mail).
-- 2. As pílulas das funções que chegaram depois de setembro: patrimônio,
--    movimentação, campanhas de inventário, aproveitamento de AACC,
--    trabalhos, galeria de fotos, capas do LinkedIn, artes prontas no
--    Studio, notificações no aparelho, grupos na agenda e os avisos do
--    NRO Docs.
-- 3. Os e-mails de fim de ano: Natal (24/12, 9h) e Ano Novo (31/12, 10h),
--    assinados pela Leadership, para a equipe toda.
-- 4. fila_situacao() conta também as filas do patrimônio e do NRO Docs.
--
-- Os roteiros entram com "on conflict do nothing": quem já editou uma
-- pílula de mesmo código não perde o texto.
-- ============================================================

alter table public.email_roteiros
  add column if not exists data_anual text,
  add column if not exists hora_anual time not null default '09:00';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'email_roteiros_data_anual_ck') then
    alter table public.email_roteiros add constraint email_roteiros_data_anual_ck
      check (data_anual is null or data_anual ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$');
  end if;
end $$;
comment on column public.email_roteiros.data_anual is
  'MM-DD (2.40.0): o roteiro é de data comemorativa, sai uma vez por ano nesta data e fica fora da série das pílulas.';
comment on column public.email_roteiros.hora_anual is
  'A hora do envio da data comemorativa, no fuso de quem programa (2.40.0).';

-- ---------------- as pílulas novas ----------------
insert into public.email_roteiros (codigo, remetente, grupos, assunto, preheader, titulo, corpo, cta_rotulo, cta_link, ordem) values
('PIL-17', 'leadership', '{}', 'Patrimônio: os bens da equipe no SOMA', 'Registro, ID e consulta pública de cada bem.',
 'Os bens da NeuroDynamics estão no SOMA',
 E'Olá, {{primeiro_nome}}.\n\nOs bens da NeuroDynamics ficam registrados no SOMA, em Patrimônio. Cada bem tem um registro (PAT-0042), foto, local e responsável.\n\nCada peça leva um ID na etiqueta. O QR Code do ID abre a consulta pública em patrimonio.neurodynamics.dev, com o bem e o histórico dele.\n\nPara cadastrar um bem, use Patrimônio › Novo. O SOMA pergunta primeiro o tipo: da equipe, pessoal ou em comodato. Bens da equipe passam pela aprovação da coordenação.\n\nAchou um bem fora do lugar? A consulta pública tem um botão para avisar a coordenação.',
 'Abrir o patrimônio', '#/patrimonio', 170),
('PIL-18', 'leadership', '{}', 'Levar um bem para fora do laboratório', 'Movimentação, manifesto autenticado e retorno.',
 'Movimentação de bens, com manifesto',
 E'Olá, {{primeiro_nome}}.\n\nPara levar um bem da equipe para outro lugar, peça a movimentação no SOMA, na página do bem ou em Patrimônio › Movimentações. Informe o destino, quem leva e o prazo de retorno, de até seis meses.\n\nO pedido passa pelo responsável pelo bem e pela coordenação. Aprovado, sai o manifesto: um PDF que declara que os bens são da NeuroDynamics, autenticado em auth.neurodynamics.dev. Ele facilita a saída pelas portarias.\n\nAo levar os bens, registre a saída. Na volta, registre o retorno. Se precisar de mais tempo, peça a prorrogação antes do prazo.',
 'Ver as movimentações', '#/patrimonio/movimentacoes', 180),
('PIL-19', 'leadership', '{}', 'Quando chegar a conferência de inventário', 'Como conferir os bens de uma campanha.',
 'Campanhas de inventário',
 E'Olá, {{primeiro_nome}}.\n\nDe tempos em tempos, a coordenação abre uma campanha de inventário e designa quem confere cada bem. Quem foi designado recebe um e-mail com a lista.\n\nPara conferir, abra Patrimônio › Campanhas e digite o ID de cada bem. Registre onde ele está e o estado de conservação. Se não encontrar o bem, registre isso também: a coordenação decide o que fazer.\n\nOs lembretes ficam mais frequentes perto do prazo e param quando a conferência termina.',
 'Abrir as campanhas', '#/patrimonio/inventario', 190),
('PIL-20', 'pessoal', '{}', 'Aproveitamento de AACC pelo SOMA', 'A participação na equipe como atividade complementar.',
 'A equipe conta como atividade complementar',
 E'Olá, {{primeiro_nome}}.\n\nA participação na NeuroDynamics pode contar como atividade complementar no seu curso. O pedido de aproveitamento de AACC é feito no SOMA, em Serviços › Aproveitamento de AACC.\n\nA página confere a sua ficha, mostra os semestres que contam e o que cada enquadramento rende, e gera o template do relatório com os seus dados.\n\nO relatório passa pelo PMO, pelo Depto. de Pessoal e pela Diretoria. Depois, o professor orientador avalia pelo barema num link pessoal, sem precisar de conta. Aprovado, o SOMA emite a folha de aprovação com código verificador.\n\nEgressos também podem pedir: a conta continua entrando no SOMA, no modo restrito.',
 'Pedir o aproveitamento', '#/servicos/aproveitamento', 200),
('PIL-21', 'pd', '{NRO_PROJECTS,NRO_TRABALHOS}', 'Trabalhos: projetos pequenos com ficha e quadro', 'Estudos, etapas e campanhas, cada um com o seu número.',
 'Trabalhos, em Projetos',
 E'Olá, {{primeiro_nome}}.\n\nEm Projetos › Trabalhos ficam os projetos pequenos: estudos de viabilidade, inícios e etapas de projeto e campanhas. Cada um tem um número, como TRB-5.\n\nA ficha do trabalho reúne a origem, as datas, a alocação, o escopo, os entregáveis e os critérios de sucesso. O quadro do trabalho funciona como o de Atividades, com as tarefas T5-1, T5-2 e assim por diante.\n\nOs documentos do trabalho são os arquivos do rol ligados a ele. Os arquivos também se organizam em pastas.',
 'Abrir os trabalhos', '#/projetos/trabalhos', 210),
('PIL-22', 'marketing', '{}', 'Fotos da NeuroDynamics para usar', 'A galeria de fotos aprovadas, em Marca.',
 'A galeria de fotos da marca',
 E'Olá, {{primeiro_nome}}.\n\nA Marca tem uma galeria com as fotos aprovadas da NeuroDynamics, em Marca › Fotos. Elas servem para apresentações, pôsteres e publicações.\n\nCada foto traz o tema, o autor e a licença. Baixe no tamanho de que precisar.\n\nAs fotos chegam pela curadoria do banco de imagens, no Studio. Tem uma boa foto da equipe ou de um projeto? Envie para o Marketing.',
 'Abrir a galeria', '#/marca/fotos', 220),
('PIL-23', 'marketing', '{}', 'Uma capa da NeuroDynamics no seu LinkedIn', 'Capas prontas para o perfil e para a página.',
 'Capas do LinkedIn',
 E'Olá, {{primeiro_nome}}.\n\nEm Marca › Capas do LinkedIn há capas prontas, feitas com as fotos do banco de imagens.\n\nCada capa vem em dois tamanhos. Perfil é para o banner do seu perfil, com a logo. Página da empresa é para a página da NeuroDynamics.\n\nOs arquivos já saem no tamanho e com o nome certos. Basta baixar e subir no LinkedIn.',
 'Escolher uma capa', '#/marca/linkedin', 230),
('PIL-24', 'marketing', '{NRO_BACKOFFICE,NRO_LEADERSHIP,NRO_MARKETING}', 'Studio: suba artes prontas', 'Artes do Figma ou do Canva entram como estão.',
 'Artes prontas no Studio',
 E'Olá, {{primeiro_nome}}.\n\nArtes feitas fora do criador do Studio, no Figma ou no Canva, entram no Studio como estão. No topo do Studio, use Subir artes prontas.\n\nNa mesma janela vão o plano da publicação (nome, data, rede e legenda) e as imagens. Salvar e mandar para aprovação faz tudo de uma vez.\n\nAs imagens entram na ordem do nome do arquivo. O Studio avisa quando os tamanhos não batem com a rede.',
 'Abrir o Studio', '#/studio', 240),
('PIL-25', 'pessoal', '{}', 'Avisos do SOMA no celular', 'Notificações no aparelho e a frequência dos e-mails.',
 'Os avisos chegam no seu aparelho',
 E'Olá, {{primeiro_nome}}.\n\nOs avisos do sino podem chegar como notificação no celular e no computador, mesmo com o SOMA fechado.\n\nPara ligar, abra o sino no topo do portal, clique em Preferências de avisos e ative as notificações neste aparelho. Repita em cada aparelho que quiser usar.\n\nNas mesmas preferências, escolha por categoria como os avisos chegam por e-mail: na hora, num resumo diário, num resumo semanal ou nunca.\n\nNo celular, instale o SOMA na tela inicial para receber as notificações. O tour mostra como.',
 'Ver como instalar', 'https://membro.neurodynamics.dev/tour#celular', 250),
('PIL-26', 'ri', '{NRO_LEADERSHIP,NRO_MANAGERS}', 'Convide um grupo inteiro para um evento', 'A agenda acompanha quem entra e quem sai do grupo.',
 'Grupos convidados na agenda',
 E'Olá, {{primeiro_nome}}.\n\nAo criar um evento na agenda, convide um grupo em vez de pessoa por pessoa. O grupo fica ligado ao evento e aparece na lista de convidados.\n\nNos eventos que se repetem, quem entrar no grupo depois passa a ser convidado das próximas ocorrências. Quem sai da equipe deixa de ser convidado dos eventos futuros, sem receber cancelamento.\n\nPara tirar uma pessoa que veio pelo grupo, desvincule o grupo antes. As pessoas continuam convidadas.',
 'Abrir a agenda', '#/agenda', 260),
('PIL-27', 'pd', '{}', 'Os avisos do NRO Docs chegam por e-mail', 'Assinaturas, ciência de revisão e prazos do Docs.',
 'O NRO Docs avisa por e-mail',
 E'Olá, {{primeiro_nome}}.\n\nO NRO Docs, em docs.neurodynamics.dev, é o repositório da informação da NeuroDynamics: procedimentos, especificações e registros, com revisões controladas.\n\nEle avisa por e-mail, pelo SOMA, quando algo depende de você: uma Change Order para assinar, uma revisão nova para registrar ciência, uma revisão periódica a vencer ou um prazo de CAPA.\n\nOs e-mails vêm de Docs | NeuroDynamics, em amarelo, e o botão leva direto ao ponto no Docs.',
 'Abrir o NRO Docs', 'https://docs.neurodynamics.dev', 270)
on conflict (codigo) do nothing;

-- ---------------- as datas comemorativas ----------------
insert into public.email_roteiros (codigo, remetente, grupos, assunto, preheader, titulo, corpo, cta_rotulo, cta_link, ordem, data_anual, hora_anual) values
('FES-01', 'leadership', '{}', 'Feliz Natal da NeuroDynamics', 'Obrigado por {{ano}}. Boas festas para você e para quem você ama.',
 'Feliz Natal',
 E'Olá, {{primeiro_nome}}.\n\nEm nome da Leadership, desejamos a você um Natal de descanso, com tempo para as pessoas de quem gosta.\n\n{{ano}} foi um ano de muito trabalho na NeuroDynamics. Cada projeto que avançou, cada evento que aconteceu e cada processo que melhorou teve a sua parte.\n\nAproveite a pausa. Em janeiro, seguimos juntos.\n\nBoas festas!',
 null, null, 900, '12-24', '09:00'),
('FES-02', 'leadership', '{}', 'Feliz {{ano_seguinte}}, da NeuroDynamics', 'Obrigado por {{ano}}. Que {{ano_seguinte}} venha com novos projetos.',
 'Feliz {{ano_seguinte}}',
 E'Olá, {{primeiro_nome}}.\n\n{{ano}} termina hoje. Obrigado por fazer parte da NeuroDynamics neste ano.\n\nQue {{ano_seguinte}} traga saúde, bons projetos e boas conquistas, na equipe e fora dela.\n\nNos vemos em janeiro, com a agenda e os quadros à nossa espera no SOMA.\n\nFeliz Ano Novo!',
 null, null, 910, '12-31', '10:00')
on conflict (codigo) do nothing;

-- ---------------- a situação da fila, com o patrimônio e o NRO Docs ----------------
create or replace function public.fila_situacao()
returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare
  e public.fila_estado; v_agendada boolean := false; v_pend jsonb := '{}'::jsonb; n bigint;
begin
  if not (public.eh_gestao() or public.tenho_papel('selecao')) then
    return jsonb_build_object('status', 'sem_permissao');
  end if;
  select * into e from fila_estado where id;
  if to_regnamespace('cron') is not null then
    begin execute 'select exists (select 1 from cron.job where jobname = ''soma-fila'' and active)' into v_agendada;
    exception when others then v_agendada := false; end;
  end if;
  select coalesce(sum(jsonb_array_length(x->'itens')),0) into n from jsonb_array_elements(notificacoes_email_lote(1000000)) x;
  v_pend := v_pend || jsonb_build_object('avisos', n);
  if to_regclass('public.agenda_envios') is not null then
    execute 'select count(*) from agenda_envios where enviado_em is null and tentativas < 5' into n;
    v_pend := v_pend || jsonb_build_object('agenda', n);
  end if;
  if to_regclass('public.doc_envios') is not null then
    execute 'select count(*) from doc_envios where enviado_em is null and tentativas < 5' into n;
    v_pend := v_pend || jsonb_build_object('declaracoes', n);
  end if;
  if to_regclass('public.ps_envios') is not null then
    execute 'select count(*) from ps_envios where enviado_em is null and tentativas < 5' into n;
    v_pend := v_pend || jsonb_build_object('selecao', n);
  end if;
  if to_regclass('public.email_programados') is not null then
    execute 'select count(*) from email_programados where status = ''programado'' and enviar_em <= now()' into n;
    v_pend := v_pend || jsonb_build_object('programados', n);
  end if;
  if to_regclass('public.patrimonio_envios') is not null then
    execute 'select count(*) from patrimonio_envios where enviado_em is null and tentativas < 5' into n;
    v_pend := v_pend || jsonb_build_object('patrimonio', n);
  end if;
  if to_regclass('public.nrodocs_envios') is not null then
    execute 'select count(*) from nrodocs_envios where enviado_em is null and tentativas < 5' into n;
    v_pend := v_pend || jsonb_build_object('nrodocs', n);
  end if;
  return jsonb_build_object(
    'status', 'ok',
    'agendada', v_agendada,
    'em_curso_desde', e.em_curso_desde, 'em_curso_origem', e.em_curso_origem,
    'ultima_inicio', e.ultima_inicio, 'ultima_fim', e.ultima_fim,
    'ultimo_chamado', e.ultimo_chamado, 'ultimo_empurrao', e.ultimo_empurrao,
    'por_origem', coalesce((select jsonb_object_agg(origem, ultima)
                              from (select origem, max(inicio) as ultima from fila_passadas group by origem) x), '{}'::jsonb),
    'ultimo_erro', (select jsonb_build_object('quando', inicio, 'origem', origem, 'resultado', resultado)
                      from fila_passadas
                     where resultado is not null and coalesce(resultado->>'status', '') not in ('ok', 'ocupada')
                     order by id desc limit 1),
    'pendentes', v_pend);
end $function$;

insert into public.migracoes(id, descricao) values ('2.40.0_emails_datas_e_pilulas',
  'Pílulas das funções novas (PIL-17 a PIL-27), datas comemorativas em email_roteiros (data_anual, hora_anual; Natal e Ano Novo) e fila_situacao com patrimônio e NRO Docs')
on conflict (id) do nothing;
commit;
