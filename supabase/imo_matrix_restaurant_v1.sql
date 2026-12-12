-- IMO: matriz Restaurante, versão 1 (seção 6 do plano). Gerado; 77 requisitos.
-- Idempotente: só cria se a matriz ainda não existe.
do $$
declare v_matrix uuid;
begin
  if exists (select 1 from public.imo_matrices where code = 'restaurant_core') then return; end if;

  insert into public.imo_matrices (code, segment, version, title, changelog)
  values ('restaurant_core', 'restaurant', 1, 'Restaurante — operação', 'Versão inicial a partir do plano IMO 1.0.')
  returning id into v_matrix;

  insert into public.imo_requirements
    (matrix_id, code, dimension, area, title, priority, applicability, critical, app_route, sort)
  select v_matrix, r.* from (values
  ('RES-B-GO-01', 'gestao', 'Gestão e organização', 'Cadastro do estabelecimento', 'basic', 'mandatory', false, '/app/settings', 10),
  ('RES-B-GO-02', 'pessoas', 'Gestão e organização', 'Cadastro de funcionários e responsáveis', 'basic', 'mandatory', false, '/app/employees', 20),
  ('RES-B-GO-03', 'gestao', 'Gestão e organização', 'Definição de setores: cozinha, salão, atendimento, caixa e outros', 'basic', 'mandatory', false, '/app/branches', 30),
  ('RES-B-GO-04', 'gestao', 'Gestão e organização', 'Cadastro de fornecedores', 'basic', 'mandatory', false, '/app/purchases', 40),
  ('RES-B-GO-05', 'processos', 'Gestão e organização', 'Cadastro de ingredientes e insumos', 'basic', 'mandatory', false, '/app/pos/products', 50),
  ('RES-B-GO-06', 'processos', 'Gestão e organização', 'Cadastro de pratos, produtos e cardápio', 'basic', 'mandatory', false, '/app/pos/products', 60),
  ('RES-B-GO-07', 'pessoas', 'Gestão e organização', 'Definição de responsabilidades', 'basic', 'mandatory', false, '/app/employees', 70),
  ('RES-B-GO-08', 'processos', 'Gestão e organização', 'Registro de ocorrências', 'basic', 'mandatory', false, '/app/notes', 80),
  ('RES-B-AV-01', 'processos', 'Atendimento e vendas', 'Cadastro de itens do cardápio com preço', 'basic', 'mandatory', false, '/app/pos/products', 90),
  ('RES-B-AV-02', 'processos', 'Atendimento e vendas', 'Registro de pedidos', 'basic', 'mandatory', false, '/app/pos/sell', 100),
  ('RES-B-AV-03', 'recursos', 'Atendimento e vendas', 'Controle de mesas', 'basic', 'conditional', false, '/app/pos/sell', 110),
  ('RES-B-AV-04', 'processos', 'Atendimento e vendas', 'Controle de pedidos para retirada ou entrega', 'basic', 'conditional', false, '/app/deliveries', 120),
  ('RES-B-AV-05', 'financeiro', 'Atendimento e vendas', 'Registro de vendas por período', 'basic', 'mandatory', false, '/app/pos/sales', 130),
  ('RES-B-AV-06', 'financeiro', 'Atendimento e vendas', 'Controle básico de caixa', 'basic', 'mandatory', false, '/app/pos/cash', 140),
  ('RES-B-CP-01', 'processos', 'Cozinha e produção', 'Organização das atividades de preparo', 'basic', 'mandatory', false, '/app/pos/production', 150),
  ('RES-B-CP-02', 'pessoas', 'Cozinha e produção', 'Identificação dos responsáveis pelo preparo', 'basic', 'mandatory', false, '/app/schedules', 160),
  ('RES-B-CP-03', 'processos', 'Cozinha e produção', 'Registro de produção', 'basic', 'mandatory', false, '/app/pos/production', 170),
  ('RES-B-CP-04', 'processos', 'Cozinha e produção', 'Controle básico de ingredientes utilizados', 'basic', 'mandatory', false, '/app/recipes', 180),
  ('RES-B-CP-05', 'processos', 'Cozinha e produção', 'Registro de tarefas de abertura e fechamento', 'basic', 'mandatory', false, '/app/checklists', 190),
  ('RES-B-ES-01', 'processos', 'Estoque', 'Registro de recebimento de ingredientes', 'basic', 'mandatory', false, '/app/purchases', 200),
  ('RES-B-ES-02', 'processos', 'Estoque', 'Controle de entradas e saídas', 'basic', 'mandatory', false, '/app/stock', 210),
  ('RES-B-ES-03', 'processos', 'Estoque', 'Identificação de produtos e unidades', 'basic', 'mandatory', false, '/app/pos/products', 220),
  ('RES-B-ES-04', 'qualidade', 'Estoque', 'Registro de perdas e descartes', 'basic', 'mandatory', false, '/app/forms', 230),
  ('RES-E-FT-01', 'processos', 'Fichas técnicas e custos', 'Ficha técnica de cada prato', 'essential', 'mandatory', false, '/app/recipes', 240),
  ('RES-E-FT-02', 'processos', 'Fichas técnicas e custos', 'Quantidade de ingredientes por receita', 'essential', 'mandatory', false, '/app/recipes', 250),
  ('RES-E-FT-03', 'processos', 'Fichas técnicas e custos', 'Rendimento das receitas', 'essential', 'mandatory', false, '/app/recipes', 260),
  ('RES-E-FT-04', 'financeiro', 'Fichas técnicas e custos', 'Custo dos ingredientes atualizado', 'essential', 'mandatory', false, '/app/purchases', 270),
  ('RES-E-FT-05', 'financeiro', 'Fichas técnicas e custos', 'Custo estimado por porção', 'essential', 'mandatory', false, '/app/recipes', 280),
  ('RES-E-FT-06', 'processos', 'Fichas técnicas e custos', 'Controle de alterações nas receitas', 'essential', 'mandatory', false, '/app/recipes', 290),
  ('RES-E-FT-07', 'financeiro', 'Fichas técnicas e custos', 'Comparação entre custo previsto e custo real', 'essential', 'mandatory', false, '/app/recipes', 300),
  ('RES-E-EC-01', 'processos', 'Estoque e compras', 'Estoque mínimo e máximo', 'essential', 'mandatory', false, '/app/stock', 310),
  ('RES-E-EC-02', 'gestao', 'Estoque e compras', 'Planejamento de compras', 'essential', 'mandatory', false, '/app/purchases', 320),
  ('RES-E-EC-03', 'qualidade', 'Estoque e compras', 'Controle de validade', 'essential', 'mandatory', false, '/app/stock', 330),
  ('RES-E-EC-04', 'processos', 'Estoque e compras', 'Inventários periódicos', 'essential', 'mandatory', false, '/app/stock', 340),
  ('RES-E-EC-05', 'financeiro', 'Estoque e compras', 'Controle de perdas e desperdícios', 'essential', 'mandatory', false, '/app/forms', 350),
  ('RES-E-EC-06', 'qualidade', 'Estoque e compras', 'Registro de sobras e descartes', 'essential', 'mandatory', false, '/app/forms', 360),
  ('RES-E-EC-07', 'gestao', 'Estoque e compras', 'Controle de fornecedores', 'essential', 'mandatory', false, '/app/purchases', 370),
  ('RES-E-EC-08', 'financeiro', 'Estoque e compras', 'Comparação de preços de aquisição', 'essential', 'mandatory', false, '/app/purchases', 380),
  ('RES-E-PC-01', 'gestao', 'Produção e cozinha', 'Planejamento de produção', 'essential', 'mandatory', false, '/app/pos/production', 390),
  ('RES-E-PC-02', 'processos', 'Produção e cozinha', 'Controle de quantidade produzida', 'essential', 'mandatory', false, '/app/pos/production', 400),
  ('RES-E-PC-03', 'processos', 'Produção e cozinha', 'Controle de tempo de preparo', 'essential', 'mandatory', false, '/app/pos/production', 410),
  ('RES-E-PC-04', 'processos', 'Produção e cozinha', 'Acompanhamento de pedidos pendentes', 'essential', 'mandatory', false, '/app/pos/production', 420),
  ('RES-E-PC-05', 'qualidade', 'Produção e cozinha', 'Padronização das receitas', 'essential', 'mandatory', false, '/app/recipes', 430),
  ('RES-E-PC-06', 'pessoas', 'Produção e cozinha', 'Controle de produtividade da cozinha', 'essential', 'mandatory', false, '/app/reports', 440),
  ('RES-E-PC-07', 'gestao', 'Produção e cozinha', 'Planejamento conforme a demanda', 'essential', 'mandatory', false, '/app/reports', 450),
  ('RES-E-AT-01', 'qualidade', 'Atendimento', 'Tempo entre pedido e entrega', 'essential', 'mandatory', false, '/app/pos/production', 460),
  ('RES-E-AT-02', 'recursos', 'Atendimento', 'Tempo de ocupação de mesas', 'essential', 'conditional', false, '/app/pos/sell', 470),
  ('RES-E-AT-03', 'qualidade', 'Atendimento', 'Controle de pedidos atrasados', 'essential', 'mandatory', false, '/app/forms', 480),
  ('RES-E-AT-04', 'qualidade', 'Atendimento', 'Acompanhamento de reclamações', 'essential', 'mandatory', false, '/app/notes', 490),
  ('RES-E-AT-05', 'qualidade', 'Atendimento', 'Avaliação da satisfação dos clientes', 'essential', 'mandatory', false, '/app/forms', 500),
  ('RES-E-AT-06', 'financeiro', 'Atendimento', 'Desempenho por canal de atendimento', 'essential', 'conditional', false, '/app/reports', 510),
  ('RES-E-FC-01', 'financeiro', 'Financeiro e comercial', 'Faturamento por período', 'essential', 'mandatory', false, '/app/reports', 520),
  ('RES-E-FC-02', 'financeiro', 'Financeiro e comercial', 'Ticket médio', 'essential', 'mandatory', false, '/app/reports', 530),
  ('RES-E-FC-03', 'financeiro', 'Financeiro e comercial', 'Custo de mercadoria vendida (CMV)', 'essential', 'mandatory', false, '/app/recipes', 540),
  ('RES-E-FC-04', 'financeiro', 'Financeiro e comercial', 'Margem por prato', 'essential', 'mandatory', false, '/app/recipes', 550),
  ('RES-E-FC-05', 'financeiro', 'Financeiro e comercial', 'Despesas operacionais', 'essential', 'mandatory', false, '/app/finance', 560),
  ('RES-E-FC-06', 'financeiro', 'Financeiro e comercial', 'Resultado por categoria', 'essential', 'mandatory', false, '/app/reports', 570),
  ('RES-E-FC-07', 'financeiro', 'Financeiro e comercial', 'Comparação entre vendas e custos', 'essential', 'mandatory', false, '/app/recipes', 580),
  ('RES-E-FC-08', 'financeiro', 'Financeiro e comercial', 'Acompanhamento de promoções', 'essential', 'conditional', false, '/app/pos/discounts', 590),
  ('RES-E-PS-01', 'pessoas', 'Pessoas', 'Escalas e distribuição de funções', 'essential', 'mandatory', false, '/app/schedules', 600),
  ('RES-E-PS-02', 'pessoas', 'Pessoas', 'Produtividade por equipe', 'essential', 'mandatory', false, '/app/reports', 610),
  ('RES-E-PS-03', 'pessoas', 'Pessoas', 'Controle de presença', 'essential', 'conditional', false, '/app/schedules', 620),
  ('RES-E-PS-04', 'pessoas', 'Pessoas', 'Registro de treinamentos', 'essential', 'mandatory', false, '/app/academy', 630),
  ('RES-E-PS-05', 'pessoas', 'Pessoas', 'Acompanhamento de carga de trabalho', 'essential', 'mandatory', false, '/app/schedules', 640),
  ('RES-I-01', 'conformidade', 'Segurança dos alimentos', 'Boas práticas de manipulação de alimentos', 'indispensable', 'mandatory', true, '/app/checklists', 650),
  ('RES-I-02', 'pessoas', 'Segurança dos alimentos', 'Procedimentos de higiene pessoal e operacional', 'indispensable', 'mandatory', true, '/app/forms', 660),
  ('RES-I-03', 'qualidade', 'Segurança dos alimentos', 'Controle das condições de recebimento', 'indispensable', 'mandatory', true, '/app/forms', 670),
  ('RES-I-04', 'qualidade', 'Segurança dos alimentos', 'Armazenamento adequado dos alimentos', 'indispensable', 'mandatory', true, '/app/checklists', 680),
  ('RES-I-05', 'qualidade', 'Segurança dos alimentos', 'Controle de temperatura conforme o tipo de alimento', 'indispensable', 'mandatory', true, '/app/forms', 690),
  ('RES-I-06', 'qualidade', 'Segurança dos alimentos', 'Prevenção de contaminação cruzada', 'indispensable', 'mandatory', true, '/app/checklists', 700),
  ('RES-I-07', 'qualidade', 'Segurança dos alimentos', 'Separação e identificação de alimentos e insumos', 'indispensable', 'mandatory', true, '/app/checklists', 710),
  ('RES-I-08', 'processos', 'Segurança dos alimentos', 'Procedimentos de limpeza e higienização', 'indispensable', 'mandatory', true, '/app/forms', 720),
  ('RES-I-09', 'conformidade', 'Segurança dos alimentos', 'Controle de pragas', 'indispensable', 'conditional', true, '/app/forms', 730),
  ('RES-I-10', 'qualidade', 'Segurança dos alimentos', 'Identificação de alimentos impróprios para consumo', 'indispensable', 'mandatory', true, '/app/forms', 740),
  ('RES-I-11', 'conformidade', 'Segurança dos alimentos', 'Registros e procedimentos de segurança alimentar exigidos', 'indispensable', 'mandatory', true, '/app/forms', 750),
  ('RES-I-12', 'conformidade', 'Segurança dos alimentos', 'Rastreabilidade de ingredientes', 'indispensable', 'conditional', true, '/app/purchases', 760),
  ('RES-I-13', 'conformidade', 'Segurança dos alimentos', 'Atendimento às exigências sanitárias e demais regras aplicáveis', 'indispensable', 'mandatory', true, null, 770)
  ) as r(code, dimension, area, title, priority, applicability, critical, app_route, sort);

  update public.imo_matrices set status = 'published', published_at = now() where id = v_matrix;
end;
$$;
