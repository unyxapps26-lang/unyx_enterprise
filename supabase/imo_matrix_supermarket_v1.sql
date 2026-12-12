-- IMO: matriz Supermercado, versão 1 (seção 4 do plano). Gerado; 65 requisitos.
-- Idempotente: só cria se a matriz ainda não existe.
do $$
declare v_matrix uuid;
begin
  if exists (select 1 from public.imo_matrices where code = 'supermarket_core') then return; end if;

  insert into public.imo_matrices (code, segment, version, title, changelog)
  values ('supermarket_core', 'supermarket', 1, 'Supermercado — operação', 'Versão inicial a partir do plano IMO 1.0.')
  returning id into v_matrix;

  insert into public.imo_requirements
    (matrix_id, code, dimension, area, title, priority, applicability, critical, app_route, sort)
  select v_matrix, r.* from (values
  ('SUP-B-GO-01', 'gestao', 'Gestão e organização', 'Cadastro do estabelecimento', 'basic', 'mandatory', false, '/app/settings', 10),
  ('SUP-B-GO-02', 'gestao', 'Gestão e organização', 'Cadastro de departamentos e setores', 'basic', 'mandatory', false, '/app/branches', 20),
  ('SUP-B-GO-03', 'pessoas', 'Gestão e organização', 'Cadastro de funcionários e responsáveis', 'basic', 'mandatory', false, '/app/employees', 30),
  ('SUP-B-GO-04', 'pessoas', 'Gestão e organização', 'Definição de funções e responsabilidades', 'basic', 'mandatory', false, '/app/employees', 40),
  ('SUP-B-GO-05', 'gestao', 'Gestão e organização', 'Cadastro de fornecedores', 'basic', 'mandatory', false, '/app/purchases', 50),
  ('SUP-B-GO-06', 'processos', 'Gestão e organização', 'Cadastro de produtos, categorias e unidades de medida', 'basic', 'mandatory', false, '/app/pos/products', 60),
  ('SUP-B-GO-07', 'processos', 'Gestão e organização', 'Organização de rotinas operacionais', 'basic', 'mandatory', false, '/app/checklists', 70),
  ('SUP-B-GO-08', 'processos', 'Gestão e organização', 'Registro de ocorrências e tarefas', 'basic', 'mandatory', false, '/app/notes', 80),
  ('SUP-B-PE-01', 'processos', 'Produtos e estoque', 'Cadastro de produtos com descrição, código e categoria', 'basic', 'mandatory', false, '/app/pos/products', 90),
  ('SUP-B-PE-02', 'processos', 'Produtos e estoque', 'Registro de entradas e saídas', 'basic', 'mandatory', false, '/app/stock', 100),
  ('SUP-B-PE-03', 'processos', 'Produtos e estoque', 'Controle de estoque disponível', 'basic', 'mandatory', false, '/app/stock', 110),
  ('SUP-B-PE-04', 'processos', 'Produtos e estoque', 'Registro de recebimento de mercadorias', 'basic', 'mandatory', false, '/app/purchases', 120),
  ('SUP-B-PE-05', 'qualidade', 'Produtos e estoque', 'Identificação de produtos avariados', 'basic', 'mandatory', false, '/app/stock', 130),
  ('SUP-B-PE-06', 'processos', 'Produtos e estoque', 'Registro de transferências entre setores', 'basic', 'conditional', false, '/app/stock', 140),
  ('SUP-B-VA-01', 'financeiro', 'Vendas e atendimento', 'Registro ou importação de dados de vendas', 'basic', 'mandatory', false, '/app/pos/sales', 150),
  ('SUP-B-VA-02', 'financeiro', 'Vendas e atendimento', 'Acompanhamento de vendas por período', 'basic', 'mandatory', false, '/app/reports', 160),
  ('SUP-B-VA-03', 'recursos', 'Vendas e atendimento', 'Identificação dos caixas e pontos de atendimento', 'basic', 'mandatory', false, '/app/allocation', 170),
  ('SUP-B-VA-04', 'qualidade', 'Vendas e atendimento', 'Registro de ocorrências de atendimento', 'basic', 'mandatory', false, '/app/notes', 180),
  ('SUP-B-VA-05', 'qualidade', 'Vendas e atendimento', 'Acompanhamento básico de filas e atendimento', 'basic', 'conditional', false, '/app/dashboard', 190),
  ('SUP-B-PS-01', 'pessoas', 'Pessoas', 'Cadastro de colaboradores', 'basic', 'mandatory', false, '/app/employees', 200),
  ('SUP-B-PS-02', 'pessoas', 'Pessoas', 'Registro de escala e presença', 'basic', 'conditional', false, '/app/schedules', 210),
  ('SUP-B-PS-03', 'pessoas', 'Pessoas', 'Associação de colaboradores aos setores', 'basic', 'mandatory', false, '/app/employees', 220),
  ('SUP-B-PS-04', 'processos', 'Pessoas', 'Registro de tarefas e responsáveis', 'basic', 'mandatory', false, '/app/checklists', 230),
  ('SUP-E-GE-01', 'processos', 'Gestão de estoque', 'Controle de estoque mínimo e máximo', 'essential', 'mandatory', false, '/app/stock', 240),
  ('SUP-E-GE-02', 'processos', 'Gestão de estoque', 'Sugestão de reposição', 'essential', 'mandatory', false, '/app/stock', 250),
  ('SUP-E-GE-03', 'gestao', 'Gestão de estoque', 'Planejamento de compras', 'essential', 'mandatory', false, '/app/purchases', 260),
  ('SUP-E-GE-04', 'financeiro', 'Gestão de estoque', 'Controle de giro de estoque', 'essential', 'mandatory', false, '/app/stock', 270),
  ('SUP-E-GE-05', 'processos', 'Gestão de estoque', 'Inventários periódicos', 'essential', 'mandatory', false, '/app/stock', 280),
  ('SUP-E-GE-06', 'qualidade', 'Gestão de estoque', 'Identificação de divergências', 'essential', 'mandatory', false, '/app/stock', 290),
  ('SUP-E-GE-07', 'qualidade', 'Gestão de estoque', 'Controle de produtos próximos do vencimento', 'essential', 'mandatory', false, '/app/stock', 300),
  ('SUP-E-GE-08', 'processos', 'Gestão de estoque', 'Acompanhamento de rupturas', 'essential', 'mandatory', false, '/app/stock', 310),
  ('SUP-E-PP-01', 'financeiro', 'Perdas e prevenção', 'Registro de perdas por vencimento', 'essential', 'mandatory', false, '/app/stock', 320),
  ('SUP-E-PP-02', 'financeiro', 'Perdas e prevenção', 'Registro de perdas por avaria', 'essential', 'mandatory', false, '/app/stock', 330),
  ('SUP-E-PP-03', 'financeiro', 'Perdas e prevenção', 'Registro de perdas operacionais', 'essential', 'mandatory', false, '/app/stock', 340),
  ('SUP-E-PP-04', 'qualidade', 'Perdas e prevenção', 'Classificação das causas de perda', 'essential', 'mandatory', false, null, 350),
  ('SUP-E-PP-05', 'financeiro', 'Perdas e prevenção', 'Acompanhamento de perdas por setor e categoria', 'essential', 'mandatory', false, '/app/reports', 360),
  ('SUP-E-PP-06', 'gestao', 'Perdas e prevenção', 'Plano de ação para reduzir perdas', 'essential', 'mandatory', false, null, 370),
  ('SUP-E-DC-01', 'financeiro', 'Desempenho comercial', 'Acompanhamento de faturamento', 'essential', 'mandatory', false, '/app/reports', 380),
  ('SUP-E-DC-02', 'financeiro', 'Desempenho comercial', 'Acompanhamento do ticket médio', 'essential', 'mandatory', false, '/app/reports', 390),
  ('SUP-E-DC-03', 'financeiro', 'Desempenho comercial', 'Vendas por setor e categoria', 'essential', 'mandatory', false, '/app/reports', 400),
  ('SUP-E-DC-04', 'financeiro', 'Desempenho comercial', 'Margem por produto ou categoria', 'essential', 'conditional', false, '/app/commercial', 410),
  ('SUP-E-DC-05', 'gestao', 'Desempenho comercial', 'Comparação entre períodos', 'essential', 'mandatory', false, '/app/reports', 420),
  ('SUP-E-DC-06', 'gestao', 'Desempenho comercial', 'Acompanhamento de metas comerciais', 'essential', 'mandatory', false, '/app/commercial', 430),
  ('SUP-E-PA-01', 'pessoas', 'Produtividade e atendimento', 'Vendas por colaborador ou equipe', 'essential', 'conditional', false, '/app/reports', 440),
  ('SUP-E-PA-02', 'pessoas', 'Produtividade e atendimento', 'Acompanhamento de produtividade por setor', 'essential', 'mandatory', false, '/app/dashboard', 450),
  ('SUP-E-PA-03', 'qualidade', 'Produtividade e atendimento', 'Tempo de atendimento nos caixas', 'essential', 'conditional', false, null, 460),
  ('SUP-E-PA-04', 'qualidade', 'Produtividade e atendimento', 'Acompanhamento de filas', 'essential', 'conditional', false, '/app/dashboard', 470),
  ('SUP-E-PA-05', 'pessoas', 'Produtividade e atendimento', 'Distribuição de tarefas e carga de trabalho', 'essential', 'mandatory', false, '/app/allocation', 480),
  ('SUP-E-PA-06', 'pessoas', 'Produtividade e atendimento', 'Comparação entre escala planejada e necessidade operacional', 'essential', 'mandatory', false, '/app/schedules', 490),
  ('SUP-E-CF-01', 'gestao', 'Compras e fornecedores', 'Histórico de compras', 'essential', 'mandatory', false, '/app/purchases', 500),
  ('SUP-E-CF-02', 'financeiro', 'Compras e fornecedores', 'Comparação de preços de aquisição', 'essential', 'mandatory', false, '/app/purchases', 510),
  ('SUP-E-CF-03', 'gestao', 'Compras e fornecedores', 'Acompanhamento de prazo de entrega', 'essential', 'mandatory', false, '/app/purchases', 520),
  ('SUP-E-CF-04', 'qualidade', 'Compras e fornecedores', 'Registro de divergências no recebimento', 'essential', 'mandatory', false, '/app/purchases', 530),
  ('SUP-E-CF-05', 'qualidade', 'Compras e fornecedores', 'Avaliação de fornecedores', 'essential', 'mandatory', false, '/app/purchases', 540),
  ('SUP-I-01', 'conformidade', 'Controles indispensáveis', 'Procedimentos de higiene e conservação das áreas e produtos', 'indispensable', 'mandatory', true, '/app/checklists', 550),
  ('SUP-I-02', 'qualidade', 'Controles indispensáveis', 'Controle das condições de armazenamento', 'indispensable', 'mandatory', true, '/app/checklists', 560),
  ('SUP-I-03', 'qualidade', 'Controles indispensáveis', 'Monitoramento de temperatura em equipamentos e produtos que exigem', 'indispensable', 'conditional', true, '/app/forms', 570),
  ('SUP-I-04', 'qualidade', 'Controles indispensáveis', 'Identificação e segregação de produtos vencidos, avariados ou impróprios', 'indispensable', 'mandatory', true, '/app/stock', 580),
  ('SUP-I-05', 'conformidade', 'Controles indispensáveis', 'Rastreabilidade de produtos e lotes', 'indispensable', 'conditional', true, '/app/stock', 590),
  ('SUP-I-06', 'conformidade', 'Controles indispensáveis', 'Procedimento para recolhimento ou retirada de produtos', 'indispensable', 'mandatory', true, null, 600),
  ('SUP-I-07', 'processos', 'Controles indispensáveis', 'Registros de limpeza e higienização', 'indispensable', 'mandatory', true, '/app/checklists', 610),
  ('SUP-I-08', 'conformidade', 'Controles indispensáveis', 'Controle de pragas e registros correspondentes', 'indispensable', 'conditional', true, null, 620),
  ('SUP-I-09', 'pessoas', 'Controles indispensáveis', 'Procedimentos de segurança do trabalho e prevenção de acidentes', 'indispensable', 'mandatory', true, null, 630),
  ('SUP-I-10', 'conformidade', 'Controles indispensáveis', 'Controles fiscais, documentais e regulatórios', 'indispensable', 'mandatory', true, '/app/pos/fiscal', 640),
  ('SUP-I-11', 'conformidade', 'Controles indispensáveis', 'Registro e tratamento de ocorrências críticas', 'indispensable', 'mandatory', true, '/app/notes', 650)
  ) as r(code, dimension, area, title, priority, applicability, critical, app_route, sort);

  update public.imo_matrices set status = 'published', published_at = now() where id = v_matrix;
end;
$$;
