-- ============================================================================
-- Unyx Enterprise - objetos que existiam apenas no banco Supabase
-- Exportado do projeto tctyxfedbbuycyvhafwk (somente leitura) em 2026-11-30.
-- Origem: trabalho de 2026-11-04/05 (planos/cobranca PIX, admin da plataforma,
-- financeiro, estoque, compras, comercial, permissoes) que nao foi enviado ao git.
-- Idempotente: pode ser reexecutado. Nao inclui dados de clientes nem pagamentos.
-- ============================================================================

set check_function_bodies = off;

-- ---------------------------------------------------------------- tabelas
create table if not exists public.bank_accounts (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  name text not null,
  active boolean default true not null,
  constraint bank_accounts_pkey PRIMARY KEY (id)
);

create table if not exists public.bank_statement_lines (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  account_id uuid not null,
  line_date date not null,
  description text,
  amount numeric(12,2) not null,
  matched_type text,
  matched_id uuid,
  reconciled boolean default false not null,
  created_at timestamp with time zone default now() not null,
  constraint bank_statement_lines_pkey PRIMARY KEY (id),
  constraint bank_statement_lines_matched_type_check CHECK ((matched_type = ANY (ARRAY['receivable'::text, 'payable'::text, 'entry'::text])))
);

create table if not exists public.billing_settings (
  id boolean default true not null,
  enforce boolean default false not null,
  updated_at timestamp with time zone default now() not null,
  constraint billing_settings_pkey PRIMARY KEY (id),
  constraint billing_settings_id_check CHECK (id)
);

create table if not exists public.commission_rules (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  profile_id uuid,
  percent numeric(5,2) not null,
  constraint commission_rules_pkey PRIMARY KEY (id),
  constraint commission_rules_percent_check CHECK (((percent >= (0)::numeric) AND (percent <= (100)::numeric)))
);

create table if not exists public.finance_entries (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  kind text not null,
  category text not null,
  description text,
  amount numeric(12,2) not null,
  entry_date date default CURRENT_DATE not null,
  status text default 'paid'::text not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint finance_entries_pkey PRIMARY KEY (id),
  constraint finance_entries_amount_check CHECK ((amount > (0)::numeric)),
  constraint finance_entries_kind_check CHECK ((kind = ANY (ARRAY['income'::text, 'expense'::text]))),
  constraint finance_entries_status_check CHECK ((status = ANY (ARRAY['paid'::text, 'pending'::text])))
);

create table if not exists public.operational_posters (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  sector_id uuid,
  created_by uuid,
  title text not null,
  subtitle text,
  body text not null,
  footer text,
  template_key text,
  product_name text,
  product_description text,
  price_text text,
  sale_unit text,
  product_name_size integer default 32 not null,
  description_size integer default 18 not null,
  price_size integer default 72 not null,
  sale_unit_size integer default 18 not null,
  tone text default 'attention'::text not null,
  format text default 'a4'::text not null,
  active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  layout_config jsonb,
  constraint operational_posters_pkey PRIMARY KEY (id),
  constraint operational_posters_format_check CHECK ((format = ANY (ARRAY['a2'::text, 'a3'::text, 'a4'::text, 'a5'::text, 'a6'::text, 'thermal'::text]))),
  constraint operational_posters_tone_check CHECK ((tone = ANY (ARRAY['neutral'::text, 'info'::text, 'attention'::text, 'urgent'::text, 'success'::text])))
);

create table if not exists public.org_billing_profile (
  organization_id uuid not null,
  contact_name text,
  phone text,
  email text,
  updated_at timestamp with time zone default now() not null,
  constraint org_billing_profile_pkey PRIMARY KEY (organization_id)
);

create table if not exists public.payables (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  supplier_id uuid,
  purchase_order_id uuid,
  description text not null,
  category text,
  installment_no integer default 1 not null,
  installments_total integer default 1 not null,
  amount numeric(12,2) not null,
  due_date date not null,
  status text default 'open'::text not null,
  paid_at timestamp with time zone,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint payables_pkey PRIMARY KEY (id),
  constraint payables_amount_check CHECK ((amount > (0)::numeric)),
  constraint payables_status_check CHECK ((status = ANY (ARRAY['open'::text, 'paid'::text, 'cancelled'::text])))
);

create table if not exists public.payment_requests (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  plan subscription_plan not null,
  amount_cents integer not null,
  period_days integer default 30 not null,
  status text default 'pending'::text not null,
  txid text not null,
  requested_by uuid,
  proof_path text,
  proof_sent_at timestamp with time zone,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  review_note text,
  created_at timestamp with time zone default now() not null,
  constraint payment_requests_pkey PRIMARY KEY (id),
  constraint payment_requests_amount_cents_check CHECK ((amount_cents > 0)),
  constraint payment_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'proof_sent'::text, 'approved'::text, 'rejected'::text, 'cancelled'::text])))
);

create table if not exists public.plan_modules (
  plan subscription_plan not null,
  module_key text not null,
  level text not null,
  constraint plan_modules_pkey PRIMARY KEY (plan, module_key),
  constraint plan_modules_level_check CHECK ((level = ANY (ARRAY['none'::text, 'optional'::text, 'basic'::text, 'full'::text])))
);

create table if not exists public.plans (
  plan subscription_plan not null,
  label text not null,
  price_cents integer,
  billing_cycle text default 'monthly'::text not null,
  max_branches integer,
  max_employees integer,
  trial_days integer default 14 not null,
  constraint plans_pkey PRIMARY KEY (plan)
);

create table if not exists public.platform_admins (
  auth_user_id uuid not null,
  constraint platform_admins_pkey PRIMARY KEY (auth_user_id)
);

create table if not exists public.platform_settings (
  id boolean default true not null,
  pix_key text,
  pix_name text,
  pix_city text,
  support_phone text,
  updated_at timestamp with time zone default now() not null,
  constraint platform_settings_pkey PRIMARY KEY (id),
  constraint platform_settings_id_check CHECK (id)
);

create table if not exists public.price_tables (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  name text not null,
  kind text default 'custom'::text not null,
  active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  constraint price_tables_pkey PRIMARY KEY (id),
  constraint price_tables_kind_check CHECK ((kind = ANY (ARRAY['retail'::text, 'wholesale'::text, 'custom'::text])))
);

create table if not exists public.product_packagings (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  product_id uuid not null,
  name text not null,
  units numeric(12,3) not null,
  barcode text,
  price numeric(12,2),
  active boolean default true not null,
  constraint product_packagings_pkey PRIMARY KEY (id),
  constraint product_packagings_units_check CHECK ((units > (0)::numeric))
);

create table if not exists public.product_prices (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  product_id uuid not null,
  price_table_id uuid not null,
  min_quantity numeric(12,3) default 1 not null,
  price numeric(12,2) not null,
  constraint product_prices_product_id_price_table_id_min_quantity_key UNIQUE (product_id, price_table_id, min_quantity),
  constraint product_prices_pkey PRIMARY KEY (id),
  constraint product_prices_min_quantity_check CHECK ((min_quantity > (0)::numeric)),
  constraint product_prices_price_check CHECK ((price >= (0)::numeric))
);

create table if not exists public.purchase_order_items (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  purchase_order_id uuid not null,
  product_id uuid not null,
  product_name text not null,
  quantity numeric(12,3) not null,
  unit_cost numeric(12,4) not null,
  received_quantity numeric(12,3) default 0 not null,
  constraint purchase_order_items_pkey PRIMARY KEY (id),
  constraint purchase_order_items_quantity_check CHECK ((quantity > (0)::numeric)),
  constraint purchase_order_items_unit_cost_check CHECK ((unit_cost >= (0)::numeric))
);

create table if not exists public.purchase_orders (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  number bigint generated always as identity not null,
  supplier_id uuid not null,
  status text default 'draft'::text not null,
  expected_date date,
  total_amount numeric(12,2) default 0 not null,
  notes text,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint purchase_orders_pkey PRIMARY KEY (id),
  constraint purchase_orders_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'sent'::text, 'partial'::text, 'received'::text, 'cancelled'::text])))
);

create table if not exists public.purchase_requests (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  product_id uuid,
  product_name text not null,
  quantity numeric(12,3) not null,
  status text default 'open'::text not null,
  notes text,
  requested_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint purchase_requests_pkey PRIMARY KEY (id),
  constraint purchase_requests_quantity_check CHECK ((quantity > (0)::numeric)),
  constraint purchase_requests_status_check CHECK ((status = ANY (ARRAY['open'::text, 'ordered'::text, 'cancelled'::text])))
);

create table if not exists public.quote_items (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  quote_id uuid not null,
  product_id uuid,
  product_name text not null,
  packaging_name text,
  units_per_pack numeric(12,3) default 1 not null,
  quantity numeric(12,3) not null,
  unit_price numeric(12,2) not null,
  total_amount numeric(12,2) not null,
  constraint quote_items_pkey PRIMARY KEY (id),
  constraint quote_items_quantity_check CHECK ((quantity > (0)::numeric))
);

create table if not exists public.quotes (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  branch_id uuid,
  number bigint generated always as identity not null,
  customer_id uuid,
  customer_name text,
  price_table_id uuid,
  status text default 'draft'::text not null,
  valid_until date,
  subtotal numeric(12,2) default 0 not null,
  discount_amount numeric(12,2) default 0 not null,
  total_amount numeric(12,2) default 0 not null,
  notes text,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint quotes_pkey PRIMARY KEY (id),
  constraint quotes_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'sent'::text, 'approved'::text, 'rejected'::text, 'expired'::text])))
);

create table if not exists public.receivable_payments (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  receivable_id uuid not null,
  amount numeric(12,2) not null,
  method text default 'cash'::text not null,
  paid_at timestamp with time zone default now() not null,
  created_by uuid,
  constraint receivable_payments_pkey PRIMARY KEY (id),
  constraint receivable_payments_amount_check CHECK ((amount > (0)::numeric)),
  constraint receivable_payments_method_check CHECK ((method = ANY (ARRAY['cash'::text, 'pix'::text, 'debit_card'::text, 'credit_card'::text, 'transfer'::text, 'other'::text])))
);

create table if not exists public.receivables (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  branch_id uuid,
  customer_id uuid not null,
  sale_id uuid,
  description text,
  installment_no integer default 1 not null,
  installments_total integer default 1 not null,
  amount numeric(12,2) not null,
  paid_amount numeric(12,2) default 0 not null,
  due_date date not null,
  status text default 'open'::text not null,
  paid_at timestamp with time zone,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint receivables_pkey PRIMARY KEY (id),
  constraint receivables_amount_check CHECK ((amount > (0)::numeric)),
  constraint receivables_status_check CHECK ((status = ANY (ARRAY['open'::text, 'paid'::text, 'cancelled'::text])))
);

create table if not exists public.role_permissions (
  role user_role not null,
  permission text not null,
  constraint role_permissions_pkey PRIMARY KEY (role, permission)
);

create table if not exists public.sale_return_items (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  return_id uuid not null,
  sale_item_id uuid not null,
  product_id uuid,
  product_name text not null,
  quantity numeric(12,3) not null,
  unit_price numeric(12,2) not null,
  total_amount numeric(12,2) not null,
  constraint sale_return_items_pkey PRIMARY KEY (id),
  constraint sale_return_items_quantity_check CHECK ((quantity > (0)::numeric))
);

create table if not exists public.sale_returns (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  branch_id uuid,
  sale_id uuid not null,
  customer_id uuid,
  kind text default 'return'::text not null,
  reason text,
  refund_method text default 'none'::text not null,
  refund_amount numeric(12,2) default 0 not null,
  restocked boolean default true not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint sale_returns_pkey PRIMARY KEY (id),
  constraint sale_returns_kind_check CHECK ((kind = ANY (ARRAY['return'::text, 'exchange'::text]))),
  constraint sale_returns_refund_method_check CHECK ((refund_method = ANY (ARRAY['cash'::text, 'pix'::text, 'card'::text, 'store_credit'::text, 'none'::text])))
);

create table if not exists public.seller_goals (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  profile_id uuid not null,
  month date not null,
  target_amount numeric(12,2) not null,
  constraint seller_goals_profile_id_month_key UNIQUE (profile_id, month),
  constraint seller_goals_pkey PRIMARY KEY (id),
  constraint seller_goals_target_amount_check CHECK ((target_amount > (0)::numeric))
);

create table if not exists public.stock_lots (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  product_id uuid not null,
  warehouse_id uuid not null,
  lot_code text not null,
  expires_on date,
  quantity numeric(12,3) default 0 not null,
  created_at timestamp with time zone default now() not null,
  constraint stock_lots_product_id_warehouse_id_lot_code_key UNIQUE (product_id, warehouse_id, lot_code),
  constraint stock_lots_pkey PRIMARY KEY (id)
);

create table if not exists public.stock_movements (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  product_id uuid not null,
  warehouse_id uuid not null,
  kind text not null,
  quantity numeric(12,3) not null,
  unit_cost numeric(12,4),
  lot_code text,
  expires_on date,
  reason text,
  ref_type text,
  ref_id uuid,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  constraint stock_movements_pkey PRIMARY KEY (id),
  constraint stock_movements_kind_check CHECK ((kind = ANY (ARRAY['opening'::text, 'in'::text, 'out'::text, 'adjust'::text, 'inventory'::text, 'transfer_in'::text, 'transfer_out'::text, 'return'::text, 'auto'::text])))
);

create table if not exists public.supplier_quotes (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  product_id uuid not null,
  supplier_id uuid not null,
  unit_cost numeric(12,4) not null,
  min_quantity numeric(12,3) default 1 not null,
  valid_until date,
  quoted_at date default CURRENT_DATE not null,
  notes text,
  constraint supplier_quotes_pkey PRIMARY KEY (id),
  constraint supplier_quotes_unit_cost_check CHECK ((unit_cost > (0)::numeric))
);

create table if not exists public.suppliers (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  name text not null,
  document text,
  contact_name text,
  phone text,
  email text,
  notes text,
  active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  constraint suppliers_pkey PRIMARY KEY (id)
);

create table if not exists public.warehouses (
  id uuid default gen_random_uuid() not null,
  organization_id uuid default current_organization_id() not null,
  branch_id uuid,
  name text not null,
  is_default boolean default false not null,
  active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  constraint warehouses_pkey PRIMARY KEY (id)
);

-- ---------------------------------------------------------------- chaves estrangeiras
do $$ begin alter table public.bank_accounts add constraint bank_accounts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.bank_statement_lines add constraint bank_statement_lines_account_id_fkey FOREIGN KEY (account_id) REFERENCES bank_accounts(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.bank_statement_lines add constraint bank_statement_lines_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.commission_rules add constraint commission_rules_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.commission_rules add constraint commission_rules_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES user_profiles(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.finance_entries add constraint finance_entries_created_by_fkey FOREIGN KEY (created_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.finance_entries add constraint finance_entries_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.operational_posters add constraint operational_posters_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.operational_posters add constraint operational_posters_created_by_fkey FOREIGN KEY (created_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.operational_posters add constraint operational_posters_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.operational_posters add constraint operational_posters_sector_id_fkey FOREIGN KEY (sector_id) REFERENCES sectors(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.org_billing_profile add constraint org_billing_profile_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.payables add constraint payables_created_by_fkey FOREIGN KEY (created_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.payables add constraint payables_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.payables add constraint payables_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.payables add constraint payables_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.payment_requests add constraint payment_requests_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.payment_requests add constraint payment_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.plan_modules add constraint plan_modules_plan_fkey FOREIGN KEY (plan) REFERENCES plans(plan) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.platform_admins add constraint platform_admins_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.price_tables add constraint price_tables_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.product_packagings add constraint product_packagings_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.product_packagings add constraint product_packagings_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.product_prices add constraint product_prices_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.product_prices add constraint product_prices_price_table_id_fkey FOREIGN KEY (price_table_id) REFERENCES price_tables(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.product_prices add constraint product_prices_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.purchase_order_items add constraint purchase_order_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.purchase_order_items add constraint purchase_order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT; exception when duplicate_object then null; end $$;
do $$ begin alter table public.purchase_order_items add constraint purchase_order_items_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.purchase_orders add constraint purchase_orders_created_by_fkey FOREIGN KEY (created_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.purchase_orders add constraint purchase_orders_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.purchase_orders add constraint purchase_orders_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT; exception when duplicate_object then null; end $$;
do $$ begin alter table public.purchase_requests add constraint purchase_requests_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.purchase_requests add constraint purchase_requests_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.purchase_requests add constraint purchase_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.quote_items add constraint quote_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.quote_items add constraint quote_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.quote_items add constraint quote_items_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES quotes(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.quotes add constraint quotes_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.quotes add constraint quotes_created_by_fkey FOREIGN KEY (created_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.quotes add constraint quotes_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.quotes add constraint quotes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.quotes add constraint quotes_price_table_id_fkey FOREIGN KEY (price_table_id) REFERENCES price_tables(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.receivable_payments add constraint receivable_payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.receivable_payments add constraint receivable_payments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.receivable_payments add constraint receivable_payments_receivable_id_fkey FOREIGN KEY (receivable_id) REFERENCES receivables(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.receivables add constraint receivables_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.receivables add constraint receivables_created_by_fkey FOREIGN KEY (created_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.receivables add constraint receivables_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT; exception when duplicate_object then null; end $$;
do $$ begin alter table public.receivables add constraint receivables_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.receivables add constraint receivables_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.sale_return_items add constraint sale_return_items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.sale_return_items add constraint sale_return_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.sale_return_items add constraint sale_return_items_return_id_fkey FOREIGN KEY (return_id) REFERENCES sale_returns(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.sale_return_items add constraint sale_return_items_sale_item_id_fkey FOREIGN KEY (sale_item_id) REFERENCES sale_items(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.sale_returns add constraint sale_returns_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.sale_returns add constraint sale_returns_created_by_fkey FOREIGN KEY (created_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.sale_returns add constraint sale_returns_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.sale_returns add constraint sale_returns_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.sale_returns add constraint sale_returns_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.seller_goals add constraint seller_goals_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.seller_goals add constraint seller_goals_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES user_profiles(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.stock_lots add constraint stock_lots_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.stock_lots add constraint stock_lots_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.stock_lots add constraint stock_lots_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.stock_movements add constraint stock_movements_created_by_fkey FOREIGN KEY (created_by) REFERENCES user_profiles(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.stock_movements add constraint stock_movements_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.stock_movements add constraint stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.stock_movements add constraint stock_movements_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE RESTRICT; exception when duplicate_object then null; end $$;
do $$ begin alter table public.supplier_quotes add constraint supplier_quotes_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.supplier_quotes add constraint supplier_quotes_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.supplier_quotes add constraint supplier_quotes_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.suppliers add constraint suppliers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;
do $$ begin alter table public.warehouses add constraint warehouses_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;
do $$ begin alter table public.warehouses add constraint warehouses_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE; exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- colunas novas em tabelas existentes
alter table public.operational_settings add column if not exists coffee_break_enabled boolean default false not null;
alter table public.operational_settings add column if not exists coffee_break_duration_minutes integer default 10 not null;
alter table public.operational_settings add column if not exists coffee_window_start text default '15:00'::text;
alter table public.operational_settings add column if not exists coffee_window_end text default '17:30'::text;
alter table public.operational_settings add column if not exists coffee_order text default 'inverse'::text;
alter table public.customers add column if not exists credit_limit numeric(12,2) default 0 not null;
alter table public.customers add column if not exists customer_class text;
alter table public.customers add column if not exists payment_terms_days integer;
alter table public.customers add column if not exists special_terms text;
alter table public.customers add column if not exists price_table_id uuid;
alter table public.customers add column if not exists billing_postal_code text;
alter table public.customers add column if not exists billing_address_line text;
alter table public.customers add column if not exists billing_address_number text;
alter table public.customers add column if not exists billing_neighborhood text;
alter table public.customers add column if not exists billing_city text;
alter table public.customers add column if not exists billing_state text;
alter table public.subscriptions add column if not exists grace_until timestamp with time zone;
alter table public.subscriptions add column if not exists cancel_at_period_end boolean default false not null;
alter table public.subscriptions add column if not exists legacy_until timestamp with time zone;
alter table public.subscriptions add column if not exists gateway_customer_id text;
alter table public.subscriptions add column if not exists gateway_subscription_id text;
alter table public.products add column if not exists max_stock_quantity numeric(12,3);
alter table public.sales add column if not exists sale_channel text default 'retail'::text not null;
alter table public.sale_items add column if not exists unit_cost numeric(12,4);
alter table public.organization_modules add column if not exists granted boolean default false not null;

-- restrições das colunas novas em tabelas existentes
do $$ begin alter table public.sales add constraint sales_sale_channel_check CHECK ((sale_channel = ANY (ARRAY['retail'::text, 'wholesale'::text]))); exception when duplicate_object then null; end $$;
do $$ begin alter table public.customers add constraint customers_credit_limit_check CHECK ((credit_limit >= (0)::numeric)); exception when duplicate_object then null; end $$;
do $$ begin alter table public.customers add constraint customers_customer_class_check CHECK ((customer_class = ANY (ARRAY['A'::text, 'B'::text, 'C'::text]))); exception when duplicate_object then null; end $$;
do $$ begin alter table public.customers add constraint customers_payment_terms_days_check CHECK (((payment_terms_days IS NULL) OR (payment_terms_days >= 0))); exception when duplicate_object then null; end $$;
do $$ begin alter table public.customers add constraint customers_price_table_id_fkey FOREIGN KEY (price_table_id) REFERENCES public.price_tables(id) ON DELETE SET NULL; exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- indices
CREATE INDEX IF NOT EXISTS idx_bank_lines_account ON public.bank_statement_lines USING btree (account_id, line_date);
CREATE UNIQUE INDEX IF NOT EXISTS uq_commission_rules ON public.commission_rules USING btree (organization_id, COALESCE(profile_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX IF NOT EXISTS idx_finance_entries_org_date ON public.finance_entries USING btree (organization_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_operational_posters_branch ON public.operational_posters USING btree (branch_id);
CREATE INDEX IF NOT EXISTS idx_operational_posters_org_time ON public.operational_posters USING btree (organization_id, active, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payables_org_due ON public.payables USING btree (organization_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_payment_requests_org ON public.payment_requests USING btree (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_requests_status ON public.payment_requests USING btree (status);
CREATE INDEX IF NOT EXISTS idx_price_tables_org ON public.price_tables USING btree (organization_id);
CREATE INDEX IF NOT EXISTS idx_product_packagings_product ON public.product_packagings USING btree (product_id);
CREATE INDEX IF NOT EXISTS idx_product_prices_lookup ON public.product_prices USING btree (organization_id, product_id);
CREATE INDEX IF NOT EXISTS idx_po_items_po ON public.purchase_order_items USING btree (purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_org ON public.purchase_orders USING btree (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quote_items_quote ON public.quote_items USING btree (quote_id);
CREATE INDEX IF NOT EXISTS idx_quotes_org ON public.quotes USING btree (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_receivables_customer ON public.receivables USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_receivables_org_due ON public.receivables USING btree (organization_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_sale_returns_sale ON public.sale_returns USING btree (sale_id);
CREATE INDEX IF NOT EXISTS idx_stock_lots_org_exp ON public.stock_lots USING btree (organization_id, expires_on);
CREATE INDEX IF NOT EXISTS idx_stock_movements_org ON public.stock_movements USING btree (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON public.stock_movements USING btree (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_quotes_product ON public.supplier_quotes USING btree (product_id, quoted_at DESC);
CREATE INDEX IF NOT EXISTS idx_suppliers_org ON public.suppliers USING btree (organization_id);
CREATE INDEX IF NOT EXISTS idx_warehouses_org ON public.warehouses USING btree (organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_warehouses_default ON public.warehouses USING btree (organization_id) WHERE is_default;

-- ---------------------------------------------------------------- funcoes
CREATE OR REPLACE FUNCTION public.admin_approve_payment(p_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_req public.payment_requests;
  v_sub public.subscriptions;
  v_plan public.plans;
  v_base timestamptz;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;

  select * into v_req from public.payment_requests where id = p_id for update;
  if not found then raise exception 'Pedido nao encontrado.'; end if;
  if v_req.status in ('approved', 'cancelled') then raise exception 'Pedido ja encerrado.'; end if;

  select * into v_plan from public.plans where plan = v_req.plan;
  select * into v_sub from public.subscriptions where organization_id = v_req.organization_id for update;

  -- Renovacao antecipada soma ao periodo vigente; vencida ou em teste comeca agora.
  v_base := case
    when v_sub.status = 'active' and v_sub.current_period_end is not null and v_sub.current_period_end > now()
      then v_sub.current_period_end
    else now()
  end;

  update public.organizations set plan = v_req.plan where id = v_req.organization_id;

  update public.subscriptions
  set plan = v_req.plan,
      status = 'active',
      max_branches = coalesce(v_plan.max_branches, 0),
      max_employees = coalesce(v_plan.max_employees, 0),
      current_period_start = now(),
      current_period_end = v_base + make_interval(days => v_req.period_days),
      grace_until = null,
      legacy_until = null,
      updated_at = now()
  where organization_id = v_req.organization_id;

  update public.payment_requests
  set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note
  where id = p_id;

  insert into public.audit_logs (organization_id, action, entity_type, entity_id, new_value)
  values (v_req.organization_id, 'payment_approved', 'payment_requests', p_id,
          jsonb_build_object('plan', v_req.plan, 'amount_cents', v_req.amount_cents, 'note', p_note));
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_extend_trial(p_org uuid, p_days integer, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update public.subscriptions
  set status = 'trial',
      trial_ends_at = greatest(coalesce(trial_ends_at, now()), now()) + make_interval(days => p_days)
  where organization_id = p_org;

  insert into public.audit_logs (organization_id, action, entity_type, new_value)
  values (p_org, 'admin_trial_extended', 'subscriptions',
          jsonb_build_object('days', p_days, 'note', p_note));
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_organizations()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_result jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.days_to_due nulls last), '[]'::jsonb) into v_result
  from (
    select
      o.id, o.name, o.trade_name, o.document, o.segment, o.created_at,
      b.contact_name, b.phone, b.email as contact_email,
      (select up.name from public.user_profiles up
        where up.organization_id = o.id and up.role = 'owner' order by up.created_at limit 1) as owner_name,
      (select up.email from public.user_profiles up
        where up.organization_id = o.id and up.role = 'owner' order by up.created_at limit 1) as owner_email,
      s.plan, s.status, s.legacy_until,
      case when s.status = 'trial' then s.trial_ends_at else s.current_period_end end as due_at,
      ceil(extract(epoch from (
        case when s.status = 'trial' then s.trial_ends_at else s.current_period_end end - now()
      )) / 86400)::integer as days_to_due,
      (select count(*) from public.payment_requests pr
        where pr.organization_id = o.id and pr.status = 'proof_sent') as proofs_waiting,
      (select count(*) from public.user_profiles up where up.organization_id = o.id and up.active) as users
    from public.organizations o
    left join public.subscriptions s on s.organization_id = o.id
    left join public.org_billing_profile b on b.organization_id = o.id
  ) t;

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_payment_requests(p_status text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_result jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.created_at desc), '[]'::jsonb) into v_result
  from (
    select pr.*, o.name as organization_name, b.contact_name, b.phone, b.email as contact_email
    from public.payment_requests pr
    join public.organizations o on o.id = pr.organization_id
    left join public.org_billing_profile b on b.organization_id = pr.organization_id
    where p_status is null or pr.status = p_status
    limit 200
  ) t;

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_reject_payment(p_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;
  update public.payment_requests
  set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note
  where id = p_id and status in ('pending', 'proof_sent');
  if not found then raise exception 'Pedido nao encontrado ou ja encerrado.'; end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_module_grant(p_org uuid, p_module_key text, p_granted boolean, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_module uuid;
begin
  select id into v_module from public.modules where key = p_module_key;
  if v_module is null then raise exception 'Modulo % nao existe.', p_module_key; end if;

  insert into public.organization_modules (organization_id, module_id, enabled, granted)
  values (p_org, v_module, true, p_granted)
  on conflict (organization_id, module_id) do update set granted = excluded.granted;

  insert into public.audit_logs (organization_id, action, entity_type, entity_id, new_value)
  values (p_org, 'admin_module_grant', 'organization_modules', v_module,
          jsonb_build_object('module', p_module_key, 'granted', p_granted, 'note', p_note));
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_plan_price(p_plan subscription_plan, p_price_cents integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;
  if p_price_cents is not null and p_price_cents <= 0 then raise exception 'Preco invalido.'; end if;
  update public.plans set price_cents = p_price_cents where plan = p_plan;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_payment_settings(p_pix_key text, p_pix_name text, p_pix_city text, p_support_phone text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;
  update public.platform_settings
  set pix_key = nullif(trim(p_pix_key), ''), pix_name = nullif(trim(p_pix_name), ''),
      pix_city = nullif(trim(p_pix_city), ''), support_phone = nullif(trim(p_support_phone), ''),
      updated_at = now()
  where id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.apply_inventory(p_warehouse uuid, p_counts jsonb, p_reason text DEFAULT 'Inventario'::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.current_organization_id();
  v_item jsonb;
  v_product uuid;
  v_counted numeric;
  v_current numeric;
  v_delta numeric;
  v_changed integer := 0;
begin
  if v_org is null or not public.has_permission('pos_products') then raise exception 'Sem permissao.'; end if;
  if not exists (select 1 from public.warehouses where id = p_warehouse and organization_id = v_org) then
    raise exception 'Deposito nao encontrado.';
  end if;

  for v_item in select * from jsonb_array_elements(p_counts) loop
    v_product := (v_item ->> 'product_id')::uuid;
    v_counted := (v_item ->> 'counted')::numeric;
    if v_counted is null or v_counted < 0 then raise exception 'Contagem invalida.'; end if;
    if not exists (select 1 from public.products where id = v_product and organization_id = v_org) then continue; end if;

    select coalesce(sum(quantity), 0) into v_current
    from public.stock_movements where product_id = v_product and warehouse_id = p_warehouse;

    v_delta := v_counted - v_current;
    if v_delta <> 0 then
      perform set_config('unyx.skip_stock_log', '1', true);
      update public.products
      set stock_quantity = greatest(0, stock_quantity + v_delta), updated_at = now()
      where id = v_product and organization_id = v_org;
      perform set_config('unyx.skip_stock_log', '0', true);

      insert into public.stock_movements (organization_id, product_id, warehouse_id, kind, quantity, reason, created_by)
      values (v_org, v_product, p_warehouse, 'inventory', v_delta, p_reason, public.current_profile_id());
      v_changed := v_changed + 1;
    end if;
  end loop;

  return v_changed;
end;
$function$;

CREATE OR REPLACE FUNCTION public.attach_payment_proof(p_id uuid, p_path text)
 RETURNS payment_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.current_organization_id();
  v_row public.payment_requests;
begin
  if v_org is null or not public.is_org_admin() then
    raise exception 'Somente proprietario ou administrador pode enviar o comprovante.';
  end if;
  if split_part(p_path, '/', 1) <> v_org::text then
    raise exception 'Arquivo fora da pasta da empresa.';
  end if;

  update public.payment_requests
  set proof_path = p_path, proof_sent_at = coalesce(proof_sent_at, now()), status = 'proof_sent'
  where id = p_id and organization_id = v_org and status in ('pending', 'proof_sent')
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Pedido de pagamento nao encontrado ou ja encerrado.';
  end if;
  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.billing_enforced()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select coalesce((select enforce from public.billing_settings where id), false); $function$;

CREATE OR REPLACE FUNCTION public.can_read_branch(p_branch_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.is_org_admin()
    or p_branch_id is null
    or public.current_branch_id() is null
    or public.current_branch_id() = p_branch_id;
$function$;

CREATE OR REPLACE FUNCTION public.can_read_pos_financials(p_owner_profile_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.has_permission('pos_sales')
    or public.has_permission('fiscal_documents')
    or public.has_permission('reports')
    or (p_owner_profile_id is not null and p_owner_profile_id = public.current_user_profile_id());
$function$;

CREATE OR REPLACE FUNCTION public.cancel_receivable(p_receivable uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not (public.has_permission('pos_sales') or public.has_permission('customers')) then raise exception 'Sem permissao.'; end if;
  update public.receivables set status = 'cancelled'
  where id = p_receivable and organization_id = public.current_organization_id() and status = 'open' and paid_amount = 0;
  if not found then raise exception 'Conta nao encontrada, ja encerrada ou com pagamento.'; end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_payment_request(p_plan subscription_plan)
 RETURNS payment_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.current_organization_id();
  v_price integer;
  v_row public.payment_requests;
begin
  if v_org is null or not public.is_org_admin() then
    raise exception 'Somente proprietario ou administrador pode pedir um pagamento.';
  end if;

  select price_cents into v_price from public.plans where plan = p_plan;
  if v_price is null or v_price <= 0 then
    raise exception 'O preco deste plano ainda nao foi definido. Fale com o suporte.';
  end if;

  update public.payment_requests set status = 'cancelled'
  where organization_id = v_org and status = 'pending';

  insert into public.payment_requests (organization_id, plan, amount_cents, txid, requested_by)
  values (v_org, p_plan, v_price, 'UNYX' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 20),
          public.current_profile_id())
  returning * into v_row;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_receivables(p_customer uuid, p_amount numeric, p_installments integer DEFAULT 1, p_first_due date DEFAULT NULL::date, p_interval_days integer DEFAULT 30, p_description text DEFAULT NULL::text, p_sale uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.current_organization_id();
  v_cust public.customers%rowtype;
  v_open numeric;
  v_overdue numeric;
  v_each numeric;
  v_rest numeric;
  v_n integer := greatest(1, coalesce(p_installments, 1));
  v_first date := coalesce(p_first_due, current_date + coalesce(
    (select payment_terms_days from public.customers where id = p_customer), 30));
  i integer;
begin
  if v_org is null or not (public.has_permission('pos_sales') or public.has_permission('customers') or public.has_permission('pos_sell')) then
    raise exception 'Sem permissao.';
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Informe o valor.'; end if;

  select * into v_cust from public.customers where id = p_customer and organization_id = v_org;
  if not found then raise exception 'Cliente nao encontrado.'; end if;
  if v_cust.status is not null and v_cust.status <> 'active' then raise exception 'Cliente inativo.'; end if;

  select coalesce(sum(amount - paid_amount), 0),
         coalesce(sum(amount - paid_amount) filter (where due_date < current_date), 0)
  into v_open, v_overdue
  from public.receivables where customer_id = p_customer and status = 'open';

  if v_cust.credit_limit <= 0 then
    raise exception 'Este cliente nao tem limite de credito. Defina o limite no cadastro.';
  end if;
  if v_overdue > 0 then
    raise exception 'Cliente inadimplente: ha R$ % vencidos. Regularize antes de vender a prazo.', v_overdue;
  end if;
  if v_open + p_amount > v_cust.credit_limit then
    raise exception 'Limite de credito excedido: limite R$ %, em aberto R$ %, nova venda R$ %.',
      v_cust.credit_limit, v_open, p_amount;
  end if;

  v_each := trunc(p_amount / v_n, 2);
  v_rest := p_amount - v_each * v_n;
  for i in 1 .. v_n loop
    insert into public.receivables (organization_id, customer_id, sale_id, description, installment_no,
                                    installments_total, amount, due_date, created_by)
    values (v_org, p_customer, p_sale, p_description, i, v_n,
            case when i = v_n then v_each + v_rest else v_each end,
            v_first + (i - 1) * coalesce(p_interval_days, 30), public.current_profile_id());
  end loop;

  return v_n;
end;
$function$;

CREATE OR REPLACE FUNCTION public.current_profile_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select id
  from public.user_profiles
  where auth_user_id = auth.uid()
    and active = true
  limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.customer_credit(p_customer uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'credit_limit', c.credit_limit,
    'open_amount', coalesce((select sum(r.amount - r.paid_amount) from public.receivables r
                              where r.customer_id = c.id and r.status = 'open'), 0),
    'overdue_amount', coalesce((select sum(r.amount - r.paid_amount) from public.receivables r
                                 where r.customer_id = c.id and r.status = 'open' and r.due_date < current_date), 0)
  )
  from public.customers c
  where c.id = p_customer
    and c.organization_id = public.current_organization_id()
    and (public.has_permission('pos_sales') or public.has_permission('customers'));
$function$;

CREATE OR REPLACE FUNCTION public.enforce_plan_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_limit integer;
  v_count integer;
begin
  if not public.billing_enforced() then return new; end if;

  select case tg_table_name when 'branches' then p.max_branches else p.max_employees end
  into v_limit
  from public.subscriptions s
  join public.plans p on p.plan = case
    when s.status = 'trial' and (s.trial_ends_at is null or s.trial_ends_at > now())
      then 'enterprise'::public.subscription_plan
    else s.plan
  end
  where s.organization_id = new.organization_id;

  if v_limit is null then return new; end if;  -- sem assinatura ou plano ilimitado

  if tg_table_name = 'branches' then
    select count(*) into v_count from public.branches where organization_id = new.organization_id;
  else
    select count(*) into v_count from public.employees
    where organization_id = new.organization_id and active;
  end if;

  if v_count >= v_limit then
    raise exception 'Limite do plano atingido (% de %). Aumente o plano para cadastrar mais.', v_count, v_limit
      using errcode = 'P0001';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.fill_sale_item_cost()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.unit_cost is null and new.product_id is not null then
    select cost_price into new.unit_cost from public.products where id = new.product_id;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_default_warehouse(p_org uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id uuid;
begin
  select id into v_id from public.warehouses where organization_id = p_org and is_default;
  if v_id is null then
    insert into public.warehouses (organization_id, name, is_default)
    values (p_org, 'Principal', true)
    on conflict do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.warehouses where organization_id = p_org and is_default;
    end if;
  end if;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_payment_settings()
 RETURNS TABLE(pix_key text, pix_name text, pix_city text, support_phone text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select s.pix_key, s.pix_name, s.pix_city, s.support_phone from public.platform_settings s where s.id; $function$;

CREATE OR REPLACE FUNCTION public.has_module(p_org uuid, p_module_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when not public.billing_enforced() then true
    else coalesce((
      select (m ->> 'enabled')::boolean
      from jsonb_array_elements(public.org_entitlements(p_org) -> 'modules') m
      where m ->> 'key' = p_module_key
    ), false)
  end;
$function$;

CREATE OR REPLACE FUNCTION public.has_permission(p_permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.user_profiles up
    where up.auth_user_id = auth.uid()
      and up.active = true
      and case
        when p_permission = 'fiscal_documents'
          and not exists (
            select 1 from public.role_permissions rp
            where rp.role = up.role and rp.permission = p_permission
          )
        then false
        when up.custom_permissions is not null
          and coalesce(array_length(up.custom_permissions, 1), 0) > 0
        then p_permission = any (up.custom_permissions)
        else exists (
          select 1 from public.role_permissions rp
          where rp.role = up.role and rp.permission = p_permission
        )
      end
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_platform_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select exists (select 1 from public.platform_admins where auth_user_id = auth.uid()); $function$;

CREATE OR REPLACE FUNCTION public.log_stock_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_delta numeric;
begin
  if coalesce(current_setting('unyx.skip_stock_log', true), '') = '1' then return new; end if;
  v_delta := coalesce(new.stock_quantity, 0) - coalesce(old.stock_quantity, 0);
  if v_delta = 0 then return new; end if;
  insert into public.stock_movements (organization_id, product_id, warehouse_id, kind, quantity, reason)
  values (new.organization_id, new.id, public.get_default_warehouse(new.organization_id), 'auto', v_delta,
          'Alteracao de saldo (venda, cancelamento ou edicao)');
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.log_stock_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if coalesce(new.stock_quantity, 0) <> 0 then
    insert into public.stock_movements (organization_id, product_id, warehouse_id, kind, quantity, reason)
    values (new.organization_id, new.id, public.get_default_warehouse(new.organization_id), 'opening',
            new.stock_quantity, 'Saldo inicial do cadastro');
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.org_entitlements(p_org uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := coalesce(p_org, public.current_organization_id());
  v_sub public.subscriptions%rowtype;
  v_plan public.plans%rowtype;
  v_enforce boolean;
  v_legacy boolean;
  v_due timestamptz;
  v_elapsed interval;
  v_phase text;
  v_days integer;
  v_read_only boolean;
  v_modules jsonb;
  v_pending text;
  v_proof_at timestamptz;
  v_deferred boolean;
begin
  if v_org is null
     or (v_org is distinct from public.current_organization_id()
         and coalesce(auth.role(), '') <> 'service_role') then
    return null;
  end if;

  select * into v_sub from public.subscriptions where organization_id = v_org;
  if not found then
    return jsonb_build_object('plan', null, 'enforced', false, 'read_only', false, 'modules', '[]'::jsonb);
  end if;

  select * into v_plan from public.plans where plan = v_sub.plan;
  select enforce into v_enforce from public.billing_settings where id;

  v_legacy := v_sub.legacy_until is not null and v_sub.legacy_until > now();
  v_due := case when v_sub.status = 'trial' then v_sub.trial_ends_at else v_sub.current_period_end end;

  if v_legacy then
    v_phase := 'legacy';
  elsif v_due is null then
    v_phase := 'ok';
  else
    v_elapsed := now() - v_due;
    v_days := ceil(extract(epoch from (v_due - now())) / 86400)::integer;
    v_phase := case
      when v_elapsed < interval '0' and v_days <= 7 then 'upcoming'
      when v_elapsed < interval '0' then 'ok'
      when v_elapsed < interval '24 hours' then 'due'
      when v_elapsed < interval '48 hours' then 'final_warning'
      else 'blocked'
    end;
  end if;

  -- Comprovante enviado e ainda nao conferido adia o bloqueio por 72 horas (contadas do primeiro envio).
  select min(proof_sent_at) into v_proof_at
  from public.payment_requests
  where organization_id = v_org and status = 'proof_sent' and proof_sent_at is not null;
  v_deferred := v_proof_at is not null and v_proof_at > now() - interval '72 hours';

  v_read_only := not v_legacy and (
    v_sub.status in ('suspended', 'cancelled') or (v_phase = 'blocked' and not v_deferred)
  );

  select status into v_pending
  from public.payment_requests
  where organization_id = v_org and status in ('pending', 'proof_sent')
  order by created_at desc limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'key', m.key,
    'level', coalesce(pm.level, 'none'),
    'granted', coalesce(om.granted, false),
    'enabled',
      coalesce(om.enabled, true)
      and (v_legacy or coalesce(pm.level, 'none') in ('basic', 'full') or coalesce(om.granted, false))
  ) order by m.key), '[]'::jsonb)
  into v_modules
  from public.modules m
  left join public.plan_modules pm on pm.plan = v_sub.plan and pm.module_key = m.key
  left join public.organization_modules om on om.organization_id = v_org and om.module_id = m.id
  where m.active;

  return jsonb_build_object(
    'plan', v_sub.plan,
    'status', v_sub.status,
    'enforced', coalesce(v_enforce, false),
    'legacy', v_legacy,
    'legacy_until', v_sub.legacy_until,
    'trial_ends_at', v_sub.trial_ends_at,
    'due_at', v_due,
    'days_to_due', case when v_due is null then null else ceil(extract(epoch from (v_due - now())) / 86400)::integer end,
    'trial_days_left', case when v_sub.status = 'trial' and v_sub.trial_ends_at is not null
      then greatest(0, ceil(extract(epoch from (v_sub.trial_ends_at - now())) / 86400)::integer) else null end,
    'phase', v_phase,
    'pending_payment', v_pending,
    'proof_grace_until', case when v_deferred then v_proof_at + interval '72 hours' else null end,
    'read_only', v_read_only,
    'limits', jsonb_build_object('branches', v_plan.max_branches, 'employees', v_plan.max_employees),
    'usage', jsonb_build_object(
      'branches', (select count(*) from public.branches where organization_id = v_org),
      'employees', (select count(*) from public.employees where organization_id = v_org and active)
    ),
    'modules', v_modules
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.org_is_writable(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when not public.billing_enforced() then true
    else not coalesce((public.org_entitlements(p_org) ->> 'read_only')::boolean, false)
  end;
$function$;

CREATE OR REPLACE FUNCTION public.pay_payable(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.has_permission('pos_sales') then raise exception 'Sem permissao.'; end if;
  update public.payables set status = 'paid', paid_at = now()
  where id = p_id and organization_id = public.current_organization_id() and status = 'open';
  if not found then raise exception 'Conta nao encontrada ou ja encerrada.'; end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.pos_attach_commercial(p_sale uuid, p_channel text DEFAULT 'retail'::text, p_credit numeric DEFAULT 0, p_installments integer DEFAULT 1, p_first_due date DEFAULT NULL::date, p_interval_days integer DEFAULT 30)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.current_organization_id();
  v_sale public.sales%rowtype;
  v_n integer := 0;
begin
  if v_org is null or not public.has_permission('pos_sell') then
    raise exception 'Sem permissao.';
  end if;
  if p_channel not in ('retail', 'wholesale') then raise exception 'Canal invalido.'; end if;

  select * into v_sale from public.sales where id = p_sale and organization_id = v_org;
  if not found then raise exception 'Venda nao encontrada.'; end if;

  update public.sales set sale_channel = p_channel where id = p_sale;

  if coalesce(p_credit, 0) > 0 then
    if v_sale.customer_id is null then raise exception 'Venda a prazo exige cliente cadastrado.'; end if;
    v_n := public.create_receivables(v_sale.customer_id, p_credit, p_installments, p_first_due,
                                     p_interval_days, 'Venda no PDV', p_sale);
  end if;
  return v_n;
end;
$function$;

CREATE OR REPLACE FUNCTION public.product_cost_history(p_product uuid)
 RETURNS TABLE(source text, supplier_name text, unit_cost numeric, happened_on date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select * from (
    select 'cotacao'::text, s.name, q.unit_cost::numeric, q.quoted_at
    from public.supplier_quotes q join public.suppliers s on s.id = q.supplier_id
    where q.product_id = p_product and q.organization_id = public.current_organization_id()
    union all
    select 'compra'::text, s.name, i.unit_cost::numeric, po.created_at::date
    from public.purchase_order_items i
    join public.purchase_orders po on po.id = i.purchase_order_id
    join public.suppliers s on s.id = po.supplier_id
    where i.product_id = p_product and i.received_quantity > 0
      and i.organization_id = public.current_organization_id()
  ) h(source, supplier_name, unit_cost, happened_on)
  where public.has_permission('pos_products')
  order by happened_on desc;
$function$;

CREATE OR REPLACE FUNCTION public.receive_payment(p_receivable uuid, p_amount numeric, p_method text DEFAULT 'cash'::text)
 RETURNS receivables
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.current_organization_id();
  v_r public.receivables;
begin
  if v_org is null or not (public.has_permission('pos_sales') or public.has_permission('customers')) then
    raise exception 'Sem permissao.';
  end if;

  select * into v_r from public.receivables where id = p_receivable and organization_id = v_org for update;
  if not found then raise exception 'Conta nao encontrada.'; end if;
  if v_r.status <> 'open' then raise exception 'Esta conta ja foi encerrada.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Informe o valor recebido.'; end if;
  if p_amount > v_r.amount - v_r.paid_amount then raise exception 'Valor maior que o saldo da conta.'; end if;

  insert into public.receivable_payments (organization_id, receivable_id, amount, method, created_by)
  values (v_org, p_receivable, p_amount, p_method, public.current_profile_id());

  update public.receivables
  set paid_amount = paid_amount + p_amount,
      status = case when paid_amount + p_amount >= amount then 'paid' else 'open' end,
      paid_at = case when paid_amount + p_amount >= amount then now() else paid_at end
  where id = p_receivable
  returning * into v_r;

  return v_r;
end;
$function$;

CREATE OR REPLACE FUNCTION public.receive_purchase_order(p_po uuid, p_items jsonb, p_warehouse uuid DEFAULT NULL::uuid, p_first_due date DEFAULT NULL::date, p_installments integer DEFAULT 1)
 RETURNS purchase_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.current_organization_id();
  v_po public.purchase_orders%rowtype;
  v_entry jsonb;
  v_item public.purchase_order_items%rowtype;
  v_qty numeric;
  v_value numeric := 0;
  v_n integer := greatest(1, coalesce(p_installments, 1));
  v_each numeric;
  v_rest numeric;
  v_supplier text;
  i integer;
begin
  if v_org is null or not public.has_permission('pos_products') then raise exception 'Sem permissao.'; end if;

  select * into v_po from public.purchase_orders where id = p_po and organization_id = v_org for update;
  if not found then raise exception 'Pedido nao encontrado.'; end if;
  if v_po.status in ('received', 'cancelled') then raise exception 'Pedido ja encerrado.'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then raise exception 'Informe o que chegou.'; end if;

  for v_entry in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_entry ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then continue; end if;

    select * into v_item from public.purchase_order_items
    where id = (v_entry ->> 'item_id')::uuid and purchase_order_id = p_po and organization_id = v_org for update;
    if not found then raise exception 'Item nao pertence ao pedido.'; end if;
    if v_item.received_quantity + v_qty > v_item.quantity then
      raise exception 'Recebimento maior que o pedido de %.', v_item.product_name;
    end if;

    perform public.register_stock_movement(
      v_item.product_id, 'in', v_qty, p_warehouse,
      nullif(v_entry ->> 'lot_code', ''), nullif(v_entry ->> 'expires_on', '')::date,
      v_item.unit_cost, 'Entrada do pedido de compra ' || v_po.number, 'purchase_order', p_po);

    update public.purchase_order_items set received_quantity = received_quantity + v_qty where id = v_item.id;
    v_value := v_value + v_qty * v_item.unit_cost;
  end loop;

  update public.purchase_orders po
  set status = case when not exists (
        select 1 from public.purchase_order_items i
        where i.purchase_order_id = p_po and i.received_quantity < i.quantity) then 'received' else 'partial' end
  where po.id = p_po
  returning * into v_po;

  if v_value > 0 then
    select name into v_supplier from public.suppliers where id = v_po.supplier_id;
    v_each := trunc(v_value / v_n, 2);
    v_rest := round(v_value, 2) - v_each * v_n;
    for i in 1 .. v_n loop
      insert into public.payables (organization_id, supplier_id, purchase_order_id, description, category,
                                   installment_no, installments_total, amount, due_date, created_by)
      values (v_org, v_po.supplier_id, p_po, 'Compra ' || v_po.number || ' - ' || coalesce(v_supplier, ''), 'Compras',
              i, v_n, case when i = v_n then v_each + v_rest else v_each end,
              coalesce(p_first_due, current_date + 30) + (i - 1) * 30, public.current_profile_id());
    end loop;
  end if;

  return v_po;
end;
$function$;

CREATE OR REPLACE FUNCTION public.reconcile_statement_line(p_line uuid, p_type text, p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid := public.current_organization_id();
begin
  if v_org is null or not public.has_permission('reports') then raise exception 'Sem permissao.'; end if;
  if p_type not in ('receivable', 'payable', 'entry') then raise exception 'Tipo invalido.'; end if;

  if (p_type = 'receivable' and not exists (select 1 from public.receivables where id = p_id and organization_id = v_org))
     or (p_type = 'payable' and not exists (select 1 from public.payables where id = p_id and organization_id = v_org))
     or (p_type = 'entry' and not exists (select 1 from public.finance_entries where id = p_id and organization_id = v_org)) then
    raise exception 'Lancamento nao encontrado.';
  end if;

  update public.bank_statement_lines
  set matched_type = p_type, matched_id = p_id, reconciled = true
  where id = p_line and organization_id = v_org;
  if not found then raise exception 'Linha do extrato nao encontrada.'; end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.register_sale_return(p_sale uuid, p_items jsonb, p_reason text DEFAULT NULL::text, p_refund_method text DEFAULT 'none'::text, p_restock boolean DEFAULT true, p_kind text DEFAULT 'return'::text)
 RETURNS sale_returns
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.current_organization_id();
  v_sale public.sales%rowtype;
  v_ret public.sale_returns;
  v_item jsonb;
  v_si public.sale_items%rowtype;
  v_qty numeric;
  v_already numeric;
  v_total numeric := 0;
  v_unit numeric;
begin
  if v_org is null or not public.has_permission('pos_sales') then raise exception 'Sem permissao.'; end if;

  select * into v_sale from public.sales where id = p_sale and organization_id = v_org;
  if not found then raise exception 'Venda nao encontrada.'; end if;
  if v_sale.status not in ('completed', 'refunded') then raise exception 'So vendas concluidas podem ter devolucao.'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then raise exception 'Escolha ao menos um item.'; end if;

  insert into public.sale_returns (organization_id, branch_id, sale_id, customer_id, kind, reason,
                                   refund_method, restocked, created_by)
  values (v_org, v_sale.branch_id, p_sale, v_sale.customer_id, p_kind, p_reason,
          p_refund_method, p_restock, public.current_profile_id())
  returning * into v_ret;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'Quantidade invalida.'; end if;

    select * into v_si from public.sale_items
    where id = (v_item ->> 'sale_item_id')::uuid and sale_id = p_sale and organization_id = v_org;
    if not found then raise exception 'Item nao pertence a esta venda.'; end if;

    select coalesce(sum(quantity), 0) into v_already
    from public.sale_return_items where sale_item_id = v_si.id;
    if v_already + v_qty > v_si.quantity then
      raise exception 'Devolucao maior que a quantidade vendida de %.', v_si.product_name;
    end if;

    -- Valor devolvido proporcional ao total do item (ja com o desconto dele).
    v_unit := case when v_si.quantity > 0 then v_si.total_amount / v_si.quantity else 0 end;
    insert into public.sale_return_items (organization_id, return_id, sale_item_id, product_id, product_name,
                                          quantity, unit_price, total_amount)
    values (v_org, v_ret.id, v_si.id, v_si.product_id, v_si.product_name, v_qty, v_unit, round(v_unit * v_qty, 2));
    v_total := v_total + round(v_unit * v_qty, 2);

    if p_restock and v_si.product_id is not null then
      perform public.register_stock_movement(v_si.product_id, 'return', v_qty, null, null, null, null,
                                             'Devolucao da venda', 'sale_return', v_ret.id);
    end if;
  end loop;

  update public.sale_returns
  set refund_amount = case when p_refund_method = 'none' then 0 else v_total end
  where id = v_ret.id
  returning * into v_ret;

  -- Devolveu tudo? A venda passa a "refunded".
  if not exists (
    select 1 from public.sale_items si
    where si.sale_id = p_sale
      and si.quantity > (select coalesce(sum(quantity), 0) from public.sale_return_items where sale_item_id = si.id)
  ) then
    update public.sales set status = 'refunded', updated_at = now() where id = p_sale;
  end if;

  return v_ret;
end;
$function$;

CREATE OR REPLACE FUNCTION public.register_stock_movement(p_product uuid, p_kind text, p_quantity numeric, p_warehouse uuid DEFAULT NULL::uuid, p_lot_code text DEFAULT NULL::text, p_expires_on date DEFAULT NULL::date, p_unit_cost numeric DEFAULT NULL::numeric, p_reason text DEFAULT NULL::text, p_ref_type text DEFAULT NULL::text, p_ref_id uuid DEFAULT NULL::uuid)
 RETURNS stock_movements
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.current_organization_id();
  v_wh uuid;
  v_signed numeric;
  v_row public.stock_movements;
begin
  if v_org is null or not (public.has_permission('pos_products') or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Sem permissao para movimentar o estoque.';
  end if;
  if p_kind not in ('in', 'out', 'adjust', 'return') then raise exception 'Tipo de movimentacao invalido.'; end if;
  if p_quantity is null or p_quantity = 0 then raise exception 'Informe a quantidade.'; end if;
  if p_kind <> 'adjust' and p_quantity < 0 then raise exception 'A quantidade deve ser positiva.'; end if;
  if not exists (select 1 from public.products where id = p_product and organization_id = v_org) then
    raise exception 'Produto nao encontrado.';
  end if;

  v_wh := coalesce(p_warehouse, public.get_default_warehouse(v_org));
  if not exists (select 1 from public.warehouses where id = v_wh and organization_id = v_org) then
    raise exception 'Deposito nao encontrado.';
  end if;

  v_signed := case when p_kind = 'out' then -p_quantity else p_quantity end;

  perform set_config('unyx.skip_stock_log', '1', true);
  update public.products
  set stock_quantity = greatest(0, stock_quantity + v_signed),
      cost_price = case when p_kind = 'in' and p_unit_cost is not null and p_unit_cost > 0 then p_unit_cost else cost_price end,
      updated_at = now()
  where id = p_product and organization_id = v_org;
  perform set_config('unyx.skip_stock_log', '0', true);

  if nullif(trim(p_lot_code), '') is not null then
    insert into public.stock_lots (organization_id, product_id, warehouse_id, lot_code, expires_on, quantity)
    values (v_org, p_product, v_wh, trim(p_lot_code), p_expires_on, greatest(0, v_signed))
    on conflict (product_id, warehouse_id, lot_code) do update
      set quantity = greatest(0, public.stock_lots.quantity + v_signed),
          expires_on = coalesce(excluded.expires_on, public.stock_lots.expires_on);
  end if;

  insert into public.stock_movements
    (organization_id, product_id, warehouse_id, kind, quantity, unit_cost, lot_code, expires_on, reason, ref_type, ref_id, created_by)
  values (v_org, p_product, v_wh, p_kind, v_signed, p_unit_cost, nullif(trim(p_lot_code), ''), p_expires_on,
          p_reason, p_ref_type, p_ref_id, public.current_profile_id())
  returning * into v_row;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_billing_profile(p_contact_name text, p_phone text, p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid := public.current_organization_id();
begin
  if v_org is null or not public.is_org_admin() then
    raise exception 'Somente proprietario ou administrador pode alterar o contato.';
  end if;
  insert into public.org_billing_profile (organization_id, contact_name, phone, email)
  values (v_org, nullif(trim(p_contact_name), ''), nullif(trim(p_phone), ''), nullif(trim(p_email), ''))
  on conflict (organization_id) do update
    set contact_name = excluded.contact_name, phone = excluded.phone,
        email = excluded.email, updated_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public.stock_balances(p_warehouse uuid DEFAULT NULL::uuid)
 RETURNS TABLE(product_id uuid, warehouse_id uuid, quantity numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select m.product_id, m.warehouse_id, sum(m.quantity)
  from public.stock_movements m
  where m.organization_id = public.current_organization_id()
    and public.has_permission('pos_products')
    and (p_warehouse is null or m.warehouse_id = p_warehouse)
  group by m.product_id, m.warehouse_id;
$function$;

CREATE OR REPLACE FUNCTION public.transfer_stock(p_product uuid, p_from uuid, p_to uuid, p_quantity numeric, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid := public.current_organization_id();
begin
  if v_org is null or not public.has_permission('pos_products') then raise exception 'Sem permissao.'; end if;
  if p_from = p_to then raise exception 'Escolha depositos diferentes.'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'Informe a quantidade.'; end if;
  if not exists (select 1 from public.warehouses where id = p_from and organization_id = v_org)
     or not exists (select 1 from public.warehouses where id = p_to and organization_id = v_org) then
    raise exception 'Deposito nao encontrado.';
  end if;

  insert into public.stock_movements (organization_id, product_id, warehouse_id, kind, quantity, reason, created_by)
  values (v_org, p_product, p_from, 'transfer_out', -p_quantity, p_reason, public.current_profile_id()),
         (v_org, p_product, p_to, 'transfer_in', p_quantity, p_reason, public.current_profile_id());
end;
$function$;

-- update_organization_plan travada (versão de produção): a troca de plano só acontece
-- pela cobrança (pagamento aprovado pelo admin). A versão antiga em
-- onboarding_first_access.sql / unyx_enterprise_supabase_schema.sql deixava o dono
-- trocar de plano de graça; este arquivo deve rodar depois deles.
CREATE OR REPLACE FUNCTION public.update_organization_plan(p_plan subscription_plan)
 RETURNS organizations
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  raise exception 'A troca de plano e feita em Assinatura, com pagamento por Pix.'
    using errcode = 'P0001';
end;
$function$;

-- ---------------------------------------------------------------- permissoes das funcoes
grant execute on function public.admin_approve_payment(p_id uuid, p_note text) to authenticated;
grant execute on function public.admin_list_organizations() to authenticated;
grant execute on function public.admin_list_payment_requests(p_status text) to authenticated;
grant execute on function public.admin_reject_payment(p_id uuid, p_note text) to authenticated;
grant execute on function public.admin_set_plan_price(p_plan subscription_plan, p_price_cents integer) to authenticated;
grant execute on function public.admin_update_payment_settings(p_pix_key text, p_pix_name text, p_pix_city text, p_support_phone text) to authenticated;
grant execute on function public.apply_inventory(p_warehouse uuid, p_counts jsonb, p_reason text) to authenticated;
grant execute on function public.attach_payment_proof(p_id uuid, p_path text) to authenticated;
grant execute on function public.billing_enforced() to anon;
grant execute on function public.billing_enforced() to authenticated;
grant execute on function public.can_read_branch(p_branch_id uuid) to anon;
grant execute on function public.can_read_branch(p_branch_id uuid) to authenticated;
grant execute on function public.can_read_pos_financials(p_owner_profile_id uuid) to anon;
grant execute on function public.can_read_pos_financials(p_owner_profile_id uuid) to authenticated;
grant execute on function public.cancel_receivable(p_receivable uuid) to authenticated;
grant execute on function public.create_payment_request(p_plan subscription_plan) to authenticated;
grant execute on function public.create_receivables(p_customer uuid, p_amount numeric, p_installments integer, p_first_due date, p_interval_days integer, p_description text, p_sale uuid) to authenticated;
grant execute on function public.current_profile_id() to anon;
grant execute on function public.current_profile_id() to authenticated;
grant execute on function public.customer_credit(p_customer uuid) to authenticated;
grant execute on function public.enforce_plan_limit() to anon;
grant execute on function public.enforce_plan_limit() to authenticated;
grant execute on function public.fill_sale_item_cost() to anon;
grant execute on function public.fill_sale_item_cost() to authenticated;
grant execute on function public.get_default_warehouse(p_org uuid) to authenticated;
grant execute on function public.get_payment_settings() to authenticated;
grant execute on function public.has_module(p_org uuid, p_module_key text) to anon;
grant execute on function public.has_module(p_org uuid, p_module_key text) to authenticated;
grant execute on function public.has_permission(p_permission text) to anon;
grant execute on function public.has_permission(p_permission text) to authenticated;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.log_stock_change() to anon;
grant execute on function public.log_stock_change() to authenticated;
grant execute on function public.log_stock_insert() to anon;
grant execute on function public.log_stock_insert() to authenticated;
grant execute on function public.org_entitlements(p_org uuid) to anon;
grant execute on function public.org_entitlements(p_org uuid) to authenticated;
grant execute on function public.org_is_writable(p_org uuid) to anon;
grant execute on function public.org_is_writable(p_org uuid) to authenticated;
grant execute on function public.pay_payable(p_id uuid) to authenticated;
grant execute on function public.pos_attach_commercial(p_sale uuid, p_channel text, p_credit numeric, p_installments integer, p_first_due date, p_interval_days integer) to anon;
grant execute on function public.pos_attach_commercial(p_sale uuid, p_channel text, p_credit numeric, p_installments integer, p_first_due date, p_interval_days integer) to authenticated;
grant execute on function public.product_cost_history(p_product uuid) to authenticated;
grant execute on function public.receive_payment(p_receivable uuid, p_amount numeric, p_method text) to authenticated;
grant execute on function public.receive_purchase_order(p_po uuid, p_items jsonb, p_warehouse uuid, p_first_due date, p_installments integer) to authenticated;
grant execute on function public.reconcile_statement_line(p_line uuid, p_type text, p_id uuid) to authenticated;
grant execute on function public.register_sale_return(p_sale uuid, p_items jsonb, p_reason text, p_refund_method text, p_restock boolean, p_kind text) to authenticated;
grant execute on function public.register_stock_movement(p_product uuid, p_kind text, p_quantity numeric, p_warehouse uuid, p_lot_code text, p_expires_on date, p_unit_cost numeric, p_reason text, p_ref_type text, p_ref_id uuid) to authenticated;
grant execute on function public.save_billing_profile(p_contact_name text, p_phone text, p_email text) to authenticated;
grant execute on function public.stock_balances(p_warehouse uuid) to authenticated;
grant execute on function public.transfer_stock(p_product uuid, p_from uuid, p_to uuid, p_quantity numeric, p_reason text) to authenticated;

-- ---------------------------------------------------------------- triggers
drop trigger if exists trg_plan_limit_branches on public.branches;
CREATE TRIGGER trg_plan_limit_branches BEFORE INSERT ON public.branches FOR EACH ROW EXECUTE FUNCTION enforce_plan_limit();
drop trigger if exists trg_plan_limit_employees on public.employees;
CREATE TRIGGER trg_plan_limit_employees BEFORE INSERT ON public.employees FOR EACH ROW EXECUTE FUNCTION enforce_plan_limit();
drop trigger if exists trg_operational_posters_updated_at on public.operational_posters;
CREATE TRIGGER trg_operational_posters_updated_at BEFORE UPDATE ON public.operational_posters FOR EACH ROW EXECUTE FUNCTION set_updated_at();
drop trigger if exists trg_log_stock_change on public.products;
CREATE TRIGGER trg_log_stock_change AFTER UPDATE OF stock_quantity ON public.products FOR EACH ROW EXECUTE FUNCTION log_stock_change();
drop trigger if exists trg_log_stock_insert on public.products;
CREATE TRIGGER trg_log_stock_insert AFTER INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION log_stock_insert();
drop trigger if exists trg_fill_sale_item_cost on public.sale_items;
CREATE TRIGGER trg_fill_sale_item_cost BEFORE INSERT ON public.sale_items FOR EACH ROW EXECUTE FUNCTION fill_sale_item_cost();

-- ---------------------------------------------------------------- RLS e politicas
alter table public.bank_accounts enable row level security;
alter table public.bank_statement_lines enable row level security;
alter table public.billing_settings enable row level security;
alter table public.commission_rules enable row level security;
alter table public.finance_entries enable row level security;
alter table public.operational_posters enable row level security;
alter table public.org_billing_profile enable row level security;
alter table public.payables enable row level security;
alter table public.payment_requests enable row level security;
alter table public.plan_modules enable row level security;
alter table public.plans enable row level security;
alter table public.platform_admins enable row level security;
alter table public.platform_settings enable row level security;
alter table public.price_tables enable row level security;
alter table public.product_packagings enable row level security;
alter table public.product_prices enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_requests enable row level security;
alter table public.quote_items enable row level security;
alter table public.quotes enable row level security;
alter table public.receivable_payments enable row level security;
alter table public.receivables enable row level security;
alter table public.role_permissions enable row level security;
alter table public.sale_return_items enable row level security;
alter table public.sale_returns enable row level security;
alter table public.seller_goals enable row level security;
alter table public.stock_lots enable row level security;
alter table public.stock_movements enable row level security;
alter table public.supplier_quotes enable row level security;
alter table public.suppliers enable row level security;
alter table public.warehouses enable row level security;
drop policy if exists "billing_module_guard" on public.ai_agent_actions;
create policy "billing_module_guard" on public.ai_agent_actions as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_ai'::text))
  with check (has_module(organization_id, 'unyx_ai'::text));
drop policy if exists "billing_module_guard" on public.ai_agent_snapshots;
create policy "billing_module_guard" on public.ai_agent_snapshots as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_ai'::text))
  with check (has_module(organization_id, 'unyx_ai'::text));
drop policy if exists "billing_write_guard_del" on public.attendance_events;
create policy "billing_write_guard_del" on public.attendance_events as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.attendance_events;
create policy "billing_write_guard_ins" on public.attendance_events as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.attendance_events;
create policy "billing_write_guard_upd" on public.attendance_events as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "Authenticated users can create audit logs for own organization" on public.audit_logs;
create policy "Authenticated users can create audit logs for own organization" on public.audit_logs as permissive for insert to public
  with check (((organization_id = current_organization_id()) AND (user_id = current_profile_id())));
drop policy if exists "Users can view audit logs from own organization" on public.audit_logs;
create policy "Users can view audit logs from own organization" on public.audit_logs as permissive for select to public
  using (((organization_id = current_organization_id()) AND ( SELECT has_permission('audit'::text) AS has_permission)));
drop policy if exists "bank_accounts_all" on public.bank_accounts;
create policy "bank_accounts_all" on public.bank_accounts as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('reports'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('reports'::text)));
drop policy if exists "bank_statement_lines_all" on public.bank_statement_lines;
create policy "bank_statement_lines_all" on public.bank_statement_lines as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('reports'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('reports'::text)));
drop policy if exists "billing_settings_read" on public.billing_settings;
create policy "billing_settings_read" on public.billing_settings as permissive for select to authenticated
  using (true);
drop policy if exists "billing_module_guard" on public.cash_movements;
create policy "billing_module_guard" on public.cash_movements as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_allocation'::text))
  with check (has_module(organization_id, 'unyx_allocation'::text));
drop policy if exists "billing_write_guard_del" on public.cash_movements;
create policy "billing_write_guard_del" on public.cash_movements as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.cash_movements;
create policy "billing_write_guard_ins" on public.cash_movements as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.cash_movements;
create policy "billing_write_guard_upd" on public.cash_movements as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "cash_movements_select" on public.cash_movements;
create policy "cash_movements_select" on public.cash_movements as permissive for select to public
  using (((organization_id = current_organization_id()) AND can_read_branch(branch_id) AND (has_permission('pos_cash'::text) OR has_permission('pos_sales'::text) OR has_permission('reports'::text))));
drop policy if exists "billing_module_guard" on public.cash_sessions;
create policy "billing_module_guard" on public.cash_sessions as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.cash_sessions;
create policy "billing_write_guard_del" on public.cash_sessions as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.cash_sessions;
create policy "billing_write_guard_ins" on public.cash_sessions as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.cash_sessions;
create policy "billing_write_guard_upd" on public.cash_sessions as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "pos_sessions_insert" on public.cash_sessions;
create policy "pos_sessions_insert" on public.cash_sessions as permissive for insert to public
  with check (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role, 'operator'::user_role]))));
drop policy if exists "pos_sessions_read" on public.cash_sessions;
create policy "pos_sessions_read" on public.cash_sessions as permissive for select to public
  using (((organization_id = current_organization_id()) AND can_read_pos_financials(user_profile_id) AND can_read_branch(branch_id)));
drop policy if exists "pos_sessions_update" on public.cash_sessions;
create policy "pos_sessions_update" on public.cash_sessions as permissive for update to public
  using (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role, 'operator'::user_role]))))
  with check (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role, 'operator'::user_role]))));
drop policy if exists "billing_module_guard" on public.cashier_discounts;
create policy "billing_module_guard" on public.cashier_discounts as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.cashier_discounts;
create policy "billing_write_guard_del" on public.cashier_discounts as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.cashier_discounts;
create policy "billing_write_guard_ins" on public.cashier_discounts as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.cashier_discounts;
create policy "billing_write_guard_upd" on public.cashier_discounts as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_module_guard" on public.checklist_procedures;
create policy "billing_module_guard" on public.checklist_procedures as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_checklists'::text))
  with check (has_module(organization_id, 'unyx_checklists'::text));
drop policy if exists "billing_write_guard_del" on public.checklist_procedures;
create policy "billing_write_guard_del" on public.checklist_procedures as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.checklist_procedures;
create policy "billing_write_guard_ins" on public.checklist_procedures as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.checklist_procedures;
create policy "billing_write_guard_upd" on public.checklist_procedures as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_module_guard" on public.checklist_runs;
create policy "billing_module_guard" on public.checklist_runs as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_checklists'::text))
  with check (has_module(organization_id, 'unyx_checklists'::text));
drop policy if exists "billing_write_guard_del" on public.checklist_runs;
create policy "billing_write_guard_del" on public.checklist_runs as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.checklist_runs;
create policy "billing_write_guard_ins" on public.checklist_runs as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.checklist_runs;
create policy "billing_write_guard_upd" on public.checklist_runs as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_module_guard" on public.coin_deposits;
create policy "billing_module_guard" on public.coin_deposits as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.coin_deposits;
create policy "billing_write_guard_del" on public.coin_deposits as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.coin_deposits;
create policy "billing_write_guard_ins" on public.coin_deposits as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.coin_deposits;
create policy "billing_write_guard_upd" on public.coin_deposits as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_module_guard" on public.coin_exchanges;
create policy "billing_module_guard" on public.coin_exchanges as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.coin_exchanges;
create policy "billing_write_guard_del" on public.coin_exchanges as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.coin_exchanges;
create policy "billing_write_guard_ins" on public.coin_exchanges as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.coin_exchanges;
create policy "billing_write_guard_upd" on public.coin_exchanges as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "commission_rules_all" on public.commission_rules;
create policy "commission_rules_all" on public.commission_rules as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('reports'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('reports'::text)));
drop policy if exists "billing_module_guard" on public.comms_posts;
create policy "billing_module_guard" on public.comms_posts as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_comms'::text))
  with check (has_module(organization_id, 'unyx_comms'::text));
drop policy if exists "billing_write_guard_del" on public.comms_posts;
create policy "billing_write_guard_del" on public.comms_posts as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.comms_posts;
create policy "billing_write_guard_ins" on public.comms_posts as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.comms_posts;
create policy "billing_write_guard_upd" on public.comms_posts as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_module_guard" on public.customer_orders;
create policy "billing_module_guard" on public.customer_orders as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_customers'::text))
  with check (has_module(organization_id, 'unyx_customers'::text));
drop policy if exists "billing_write_guard_del" on public.customer_orders;
create policy "billing_write_guard_del" on public.customer_orders as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.customer_orders;
create policy "billing_write_guard_ins" on public.customer_orders as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.customer_orders;
create policy "billing_write_guard_upd" on public.customer_orders as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "customer_orders_select" on public.customer_orders;
create policy "customer_orders_select" on public.customer_orders as permissive for select to public
  using (((organization_id = current_organization_id()) AND (has_permission('pos_cash'::text) OR has_permission('pos_sell'::text) OR has_permission('pos_sales'::text) OR has_permission('customers'::text) OR has_permission('reports'::text))));
drop policy if exists "Users can view customers from own organization" on public.customers;
create policy "Users can view customers from own organization" on public.customers as permissive for select to public
  using (((organization_id = current_organization_id()) AND (has_permission('customers'::text) OR has_permission('deliveries'::text) OR has_permission('pos_sell'::text) OR has_permission('pos_cash'::text) OR has_permission('pos_sales'::text) OR has_permission('production_orders'::text) OR has_permission('fiscal_documents'::text) OR has_permission('reports'::text) OR has_permission('ai'::text))));
drop policy if exists "billing_module_guard" on public.customers;
create policy "billing_module_guard" on public.customers as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_customers'::text))
  with check (has_module(organization_id, 'unyx_customers'::text));
drop policy if exists "billing_write_guard_del" on public.customers;
create policy "billing_write_guard_del" on public.customers as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.customers;
create policy "billing_write_guard_ins" on public.customers as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.customers;
create policy "billing_write_guard_upd" on public.customers as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "Users can view delivery orders from own organization" on public.delivery_orders;
create policy "Users can view delivery orders from own organization" on public.delivery_orders as permissive for select to public
  using (((organization_id = current_organization_id()) AND (has_permission('deliveries'::text) OR has_permission('pos_sell'::text) OR has_permission('pos_cash'::text) OR has_permission('pos_sales'::text) OR has_permission('production_orders'::text) OR has_permission('fiscal_documents'::text) OR has_permission('reports'::text) OR has_permission('ai'::text))));
drop policy if exists "billing_module_guard" on public.delivery_orders;
create policy "billing_module_guard" on public.delivery_orders as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_deliveries'::text))
  with check (has_module(organization_id, 'unyx_deliveries'::text));
drop policy if exists "billing_write_guard_del" on public.delivery_orders;
create policy "billing_write_guard_del" on public.delivery_orders as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.delivery_orders;
create policy "billing_write_guard_ins" on public.delivery_orders as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.delivery_orders;
create policy "billing_write_guard_upd" on public.delivery_orders as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_module_guard" on public.delivery_scope_defaults;
create policy "billing_module_guard" on public.delivery_scope_defaults as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_deliveries'::text))
  with check (has_module(organization_id, 'unyx_deliveries'::text));
drop policy if exists "billing_write_guard_del" on public.employees;
create policy "billing_write_guard_del" on public.employees as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.employees;
create policy "billing_write_guard_ins" on public.employees as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.employees;
create policy "billing_write_guard_upd" on public.employees as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "finance_entries_all" on public.finance_entries;
create policy "finance_entries_all" on public.finance_entries as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('reports'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('reports'::text)));
drop policy if exists "billing_module_guard" on public.fiscal_documents;
create policy "billing_module_guard" on public.fiscal_documents as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.fiscal_documents;
create policy "billing_write_guard_del" on public.fiscal_documents as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.fiscal_documents;
create policy "billing_write_guard_ins" on public.fiscal_documents as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.fiscal_documents;
create policy "billing_write_guard_upd" on public.fiscal_documents as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_del" on public.operational_break_settings;
create policy "billing_write_guard_del" on public.operational_break_settings as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.operational_break_settings;
create policy "billing_write_guard_ins" on public.operational_break_settings as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.operational_break_settings;
create policy "billing_write_guard_upd" on public.operational_break_settings as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_del" on public.operational_breaks;
create policy "billing_write_guard_del" on public.operational_breaks as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.operational_breaks;
create policy "billing_write_guard_ins" on public.operational_breaks as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.operational_breaks;
create policy "billing_write_guard_upd" on public.operational_breaks as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_del" on public.operational_form_responses;
create policy "billing_write_guard_del" on public.operational_form_responses as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.operational_form_responses;
create policy "billing_write_guard_ins" on public.operational_form_responses as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.operational_form_responses;
create policy "billing_write_guard_upd" on public.operational_form_responses as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_del" on public.operational_forms;
create policy "billing_write_guard_del" on public.operational_forms as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.operational_forms;
create policy "billing_write_guard_ins" on public.operational_forms as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.operational_forms;
create policy "billing_write_guard_upd" on public.operational_forms as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_del" on public.operational_notes;
create policy "billing_write_guard_del" on public.operational_notes as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.operational_notes;
create policy "billing_write_guard_ins" on public.operational_notes as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.operational_notes;
create policy "billing_write_guard_upd" on public.operational_notes as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "Managers can manage operational posters" on public.operational_posters;
create policy "Managers can manage operational posters" on public.operational_posters as permissive for all to public
  using (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role])) AND (is_org_admin() OR (created_by = current_user_profile_id()) OR ((branch_id IS NOT NULL) AND can_manage_branch(branch_id)))))
  with check (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role])) AND (is_org_admin() OR ((branch_id IS NOT NULL) AND can_manage_branch(branch_id)))));
drop policy if exists "Users can view operational posters" on public.operational_posters;
create policy "Users can view operational posters" on public.operational_posters as permissive for select to public
  using (((organization_id = current_organization_id()) AND (active = true)));
drop policy if exists "billing_module_guard" on public.operational_posters;
create policy "billing_module_guard" on public.operational_posters as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.operational_posters;
create policy "billing_write_guard_del" on public.operational_posters as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.operational_posters;
create policy "billing_write_guard_ins" on public.operational_posters as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.operational_posters;
create policy "billing_write_guard_upd" on public.operational_posters as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_module_guard" on public.operational_posts;
create policy "billing_module_guard" on public.operational_posts as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_allocation'::text))
  with check (has_module(organization_id, 'unyx_allocation'::text));
drop policy if exists "billing_write_guard_del" on public.operational_queue;
create policy "billing_write_guard_del" on public.operational_queue as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.operational_queue;
create policy "billing_write_guard_ins" on public.operational_queue as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.operational_queue;
create policy "billing_write_guard_upd" on public.operational_queue as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_del" on public.operational_settings;
create policy "billing_write_guard_del" on public.operational_settings as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.operational_settings;
create policy "billing_write_guard_ins" on public.operational_settings as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.operational_settings;
create policy "billing_write_guard_upd" on public.operational_settings as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_del" on public.operational_status;
create policy "billing_write_guard_del" on public.operational_status as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.operational_status;
create policy "billing_write_guard_ins" on public.operational_status as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.operational_status;
create policy "billing_write_guard_upd" on public.operational_status as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "org_billing_profile_insert" on public.org_billing_profile;
create policy "org_billing_profile_insert" on public.org_billing_profile as permissive for insert to public
  with check (((organization_id = current_organization_id()) AND is_org_admin()));
drop policy if exists "org_billing_profile_select" on public.org_billing_profile;
create policy "org_billing_profile_select" on public.org_billing_profile as permissive for select to public
  using (((organization_id = current_organization_id()) AND is_org_admin()));
drop policy if exists "org_billing_profile_update" on public.org_billing_profile;
create policy "org_billing_profile_update" on public.org_billing_profile as permissive for update to public
  using (((organization_id = current_organization_id()) AND is_org_admin()))
  with check (((organization_id = current_organization_id()) AND is_org_admin()));
drop policy if exists "payables_select" on public.payables;
create policy "payables_select" on public.payables as permissive for select to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_sales'::text)));
drop policy if exists "payables_write" on public.payables;
create policy "payables_write" on public.payables as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_sales'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('pos_sales'::text)));
drop policy if exists "payment_requests_select" on public.payment_requests;
create policy "payment_requests_select" on public.payment_requests as permissive for select to public
  using (((organization_id = current_organization_id()) AND is_org_admin()));
drop policy if exists "plan_modules_read" on public.plan_modules;
create policy "plan_modules_read" on public.plan_modules as permissive for select to authenticated
  using (true);
drop policy if exists "plans_read" on public.plans;
create policy "plans_read" on public.plans as permissive for select to authenticated
  using (true);
drop policy if exists "billing_module_guard" on public.pos_cash_movements;
create policy "billing_module_guard" on public.pos_cash_movements as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.pos_cash_movements;
create policy "billing_write_guard_del" on public.pos_cash_movements as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.pos_cash_movements;
create policy "billing_write_guard_ins" on public.pos_cash_movements as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.pos_cash_movements;
create policy "billing_write_guard_upd" on public.pos_cash_movements as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "pos_movements_insert" on public.pos_cash_movements;
create policy "pos_movements_insert" on public.pos_cash_movements as permissive for insert to public
  with check (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role, 'operator'::user_role]))));
drop policy if exists "billing_module_guard" on public.post_allocations;
create policy "billing_module_guard" on public.post_allocations as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_allocation'::text))
  with check (has_module(organization_id, 'unyx_allocation'::text));
drop policy if exists "billing_write_guard_del" on public.post_allocations;
create policy "billing_write_guard_del" on public.post_allocations as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.post_allocations;
create policy "billing_write_guard_ins" on public.post_allocations as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.post_allocations;
create policy "billing_write_guard_upd" on public.post_allocations as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "price_tables_select" on public.price_tables;
create policy "price_tables_select" on public.price_tables as permissive for select to public
  using (((organization_id = current_organization_id()) AND (has_permission('pos_products'::text) OR has_permission('pos_sell'::text) OR has_permission('pos_cash'::text) OR has_permission('pos_sales'::text))));
drop policy if exists "price_tables_write" on public.price_tables;
create policy "price_tables_write" on public.price_tables as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "billing_module_guard" on public.product_categories;
create policy "billing_module_guard" on public.product_categories as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.product_categories;
create policy "billing_write_guard_del" on public.product_categories as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.product_categories;
create policy "billing_write_guard_ins" on public.product_categories as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.product_categories;
create policy "billing_write_guard_upd" on public.product_categories as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "product_packagings_select" on public.product_packagings;
create policy "product_packagings_select" on public.product_packagings as permissive for select to public
  using (((organization_id = current_organization_id()) AND (has_permission('pos_products'::text) OR has_permission('pos_sell'::text) OR has_permission('pos_cash'::text) OR has_permission('pos_sales'::text))));
drop policy if exists "product_packagings_write" on public.product_packagings;
create policy "product_packagings_write" on public.product_packagings as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "product_prices_select" on public.product_prices;
create policy "product_prices_select" on public.product_prices as permissive for select to public
  using (((organization_id = current_organization_id()) AND (has_permission('pos_products'::text) OR has_permission('pos_sell'::text) OR has_permission('pos_cash'::text) OR has_permission('pos_sales'::text))));
drop policy if exists "product_prices_write" on public.product_prices;
create policy "product_prices_write" on public.product_prices as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "billing_module_guard" on public.product_variants;
create policy "billing_module_guard" on public.product_variants as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.product_variants;
create policy "billing_write_guard_del" on public.product_variants as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.product_variants;
create policy "billing_write_guard_ins" on public.product_variants as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.product_variants;
create policy "billing_write_guard_upd" on public.product_variants as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_module_guard" on public.production_order_items;
create policy "billing_module_guard" on public.production_order_items as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.production_order_items;
create policy "billing_write_guard_del" on public.production_order_items as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.production_order_items;
create policy "billing_write_guard_ins" on public.production_order_items as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.production_order_items;
create policy "billing_write_guard_upd" on public.production_order_items as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_module_guard" on public.production_orders;
create policy "billing_module_guard" on public.production_orders as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.production_orders;
create policy "billing_write_guard_del" on public.production_orders as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.production_orders;
create policy "billing_write_guard_ins" on public.production_orders as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.production_orders;
create policy "billing_write_guard_upd" on public.production_orders as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_module_guard" on public.products;
create policy "billing_module_guard" on public.products as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.products;
create policy "billing_write_guard_del" on public.products as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.products;
create policy "billing_write_guard_ins" on public.products as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.products;
create policy "billing_write_guard_upd" on public.products as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "purchase_order_items_all" on public.purchase_order_items;
create policy "purchase_order_items_all" on public.purchase_order_items as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "purchase_orders_all" on public.purchase_orders;
create policy "purchase_orders_all" on public.purchase_orders as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "purchase_requests_all" on public.purchase_requests;
create policy "purchase_requests_all" on public.purchase_requests as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "quote_items_all" on public.quote_items;
create policy "quote_items_all" on public.quote_items as permissive for all to public
  using (((organization_id = current_organization_id()) AND (has_permission('pos_sell'::text) OR has_permission('pos_sales'::text))))
  with check (((organization_id = current_organization_id()) AND (has_permission('pos_sell'::text) OR has_permission('pos_sales'::text))));
drop policy if exists "quotes_all" on public.quotes;
create policy "quotes_all" on public.quotes as permissive for all to public
  using (((organization_id = current_organization_id()) AND (has_permission('pos_sell'::text) OR has_permission('pos_sales'::text))))
  with check (((organization_id = current_organization_id()) AND (has_permission('pos_sell'::text) OR has_permission('pos_sales'::text))));
drop policy if exists "receivable_payments_select" on public.receivable_payments;
create policy "receivable_payments_select" on public.receivable_payments as permissive for select to public
  using (((organization_id = current_organization_id()) AND (has_permission('pos_sales'::text) OR has_permission('customers'::text))));
drop policy if exists "receivables_select" on public.receivables;
create policy "receivables_select" on public.receivables as permissive for select to public
  using (((organization_id = current_organization_id()) AND (has_permission('pos_sales'::text) OR has_permission('customers'::text))));
drop policy if exists "billing_module_guard" on public.sale_items;
create policy "billing_module_guard" on public.sale_items as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.sale_items;
create policy "billing_write_guard_del" on public.sale_items as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.sale_items;
create policy "billing_write_guard_ins" on public.sale_items as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.sale_items;
create policy "billing_write_guard_upd" on public.sale_items as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "pos_sale_items_insert" on public.sale_items;
create policy "pos_sale_items_insert" on public.sale_items as permissive for insert to public
  with check (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role, 'operator'::user_role]))));
drop policy if exists "billing_module_guard" on public.sale_payments;
create policy "billing_module_guard" on public.sale_payments as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.sale_payments;
create policy "billing_write_guard_del" on public.sale_payments as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.sale_payments;
create policy "billing_write_guard_ins" on public.sale_payments as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.sale_payments;
create policy "billing_write_guard_upd" on public.sale_payments as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "pos_payments_insert" on public.sale_payments;
create policy "pos_payments_insert" on public.sale_payments as permissive for insert to public
  with check (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role, 'operator'::user_role]))));
drop policy if exists "sale_return_items_select" on public.sale_return_items;
create policy "sale_return_items_select" on public.sale_return_items as permissive for select to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_sales'::text)));
drop policy if exists "sale_returns_select" on public.sale_returns;
create policy "sale_returns_select" on public.sale_returns as permissive for select to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_sales'::text)));
drop policy if exists "billing_module_guard" on public.sales;
create policy "billing_module_guard" on public.sales as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_pos'::text))
  with check (has_module(organization_id, 'unyx_pos'::text));
drop policy if exists "billing_write_guard_del" on public.sales;
create policy "billing_write_guard_del" on public.sales as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.sales;
create policy "billing_write_guard_ins" on public.sales as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.sales;
create policy "billing_write_guard_upd" on public.sales as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "pos_sales_insert" on public.sales;
create policy "pos_sales_insert" on public.sales as permissive for insert to public
  with check (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role, 'operator'::user_role]))));
drop policy if exists "pos_sales_read" on public.sales;
create policy "pos_sales_read" on public.sales as permissive for select to public
  using (((organization_id = current_organization_id()) AND can_read_pos_financials(user_profile_id) AND can_read_branch(branch_id)));
drop policy if exists "pos_sales_update" on public.sales;
create policy "pos_sales_update" on public.sales as permissive for update to public
  using (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role, 'operator'::user_role]))))
  with check (((organization_id = current_organization_id()) AND (current_user_role() = ANY (ARRAY['owner'::user_role, 'admin'::user_role, 'branch_manager'::user_role, 'supervisor'::user_role, 'operator'::user_role]))));
drop policy if exists "billing_write_guard_del" on public.schedules;
create policy "billing_write_guard_del" on public.schedules as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.schedules;
create policy "billing_write_guard_ins" on public.schedules as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.schedules;
create policy "billing_write_guard_upd" on public.schedules as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_del" on public.sectors;
create policy "billing_write_guard_del" on public.sectors as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.sectors;
create policy "billing_write_guard_ins" on public.sectors as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.sectors;
create policy "billing_write_guard_upd" on public.sectors as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "seller_goals_all" on public.seller_goals;
create policy "seller_goals_all" on public.seller_goals as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('reports'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('reports'::text)));
drop policy if exists "stock_lots_select" on public.stock_lots;
create policy "stock_lots_select" on public.stock_lots as permissive for select to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "stock_movements_select" on public.stock_movements;
create policy "stock_movements_select" on public.stock_movements as permissive for select to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "supplier_quotes_all" on public.supplier_quotes;
create policy "supplier_quotes_all" on public.supplier_quotes as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "suppliers_all" on public.suppliers;
create policy "suppliers_all" on public.suppliers as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "billing_module_guard" on public.training_items;
create policy "billing_module_guard" on public.training_items as restrictive for all to authenticated
  using (has_module(organization_id, 'unyx_academy'::text))
  with check (has_module(organization_id, 'unyx_academy'::text));
drop policy if exists "billing_write_guard_del" on public.training_items;
create policy "billing_write_guard_del" on public.training_items as restrictive for delete to authenticated
  using (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_ins" on public.training_items;
create policy "billing_write_guard_ins" on public.training_items as restrictive for insert to authenticated
  with check (org_is_writable(organization_id));
drop policy if exists "billing_write_guard_upd" on public.training_items;
create policy "billing_write_guard_upd" on public.training_items as restrictive for update to authenticated
  using (org_is_writable(organization_id))
  with check (org_is_writable(organization_id));
drop policy if exists "warehouses_select" on public.warehouses;
create policy "warehouses_select" on public.warehouses as permissive for select to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));
drop policy if exists "warehouses_write" on public.warehouses;
create policy "warehouses_write" on public.warehouses as permissive for all to public
  using (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)))
  with check (((organization_id = current_organization_id()) AND has_permission('pos_products'::text)));

-- ---------------------------------------------------------------- dados de configuracao
insert into public.plans (plan, label, price_cents, billing_cycle, max_branches, max_employees, trial_days) values
  ('starter', 'Starter', 5999, 'monthly', 1, 30, 14),
  ('growth', 'Growth', 9999, 'monthly', 5, 150, 14),
  ('enterprise', 'Enterprise', 14999, 'monthly', null, null, 14)
on conflict do nothing;

insert into public.plan_modules (plan, module_key, level) values
  ('starter', 'unyx_ops', 'basic'),
  ('growth', 'unyx_ops', 'full'),
  ('enterprise', 'unyx_ops', 'full'),
  ('starter', 'unyx_allocation', 'basic'),
  ('growth', 'unyx_allocation', 'full'),
  ('enterprise', 'unyx_allocation', 'full'),
  ('starter', 'unyx_control', 'basic'),
  ('growth', 'unyx_control', 'full'),
  ('enterprise', 'unyx_control', 'full'),
  ('starter', 'unyx_customers', 'basic'),
  ('growth', 'unyx_customers', 'full'),
  ('enterprise', 'unyx_customers', 'full'),
  ('starter', 'unyx_pos', 'basic'),
  ('growth', 'unyx_pos', 'full'),
  ('enterprise', 'unyx_pos', 'full'),
  ('starter', 'unyx_insight', 'none'),
  ('growth', 'unyx_insight', 'basic'),
  ('enterprise', 'unyx_insight', 'full'),
  ('starter', 'unyx_comms', 'none'),
  ('growth', 'unyx_comms', 'optional'),
  ('enterprise', 'unyx_comms', 'full'),
  ('starter', 'unyx_game', 'none'),
  ('growth', 'unyx_game', 'optional'),
  ('enterprise', 'unyx_game', 'full'),
  ('starter', 'unyx_deliveries', 'none'),
  ('growth', 'unyx_deliveries', 'optional'),
  ('enterprise', 'unyx_deliveries', 'full'),
  ('starter', 'unyx_checklists', 'none'),
  ('growth', 'unyx_checklists', 'optional'),
  ('enterprise', 'unyx_checklists', 'full'),
  ('starter', 'unyx_academy', 'none'),
  ('growth', 'unyx_academy', 'optional'),
  ('enterprise', 'unyx_academy', 'full'),
  ('starter', 'unyx_ai', 'none'),
  ('growth', 'unyx_ai', 'none'),
  ('enterprise', 'unyx_ai', 'full'),
  ('starter', 'unyx_finance', 'none'),
  ('growth', 'unyx_finance', 'full'),
  ('enterprise', 'unyx_finance', 'full')
on conflict do nothing;

insert into public.role_permissions (role, permission) values
  ('owner', 'dashboard'),
  ('admin', 'dashboard'),
  ('branch_manager', 'dashboard'),
  ('supervisor', 'dashboard'),
  ('operator', 'dashboard'),
  ('employee', 'dashboard'),
  ('owner', 'operations'),
  ('admin', 'operations'),
  ('branch_manager', 'operations'),
  ('supervisor', 'operations'),
  ('operator', 'operations'),
  ('owner', 'alerts'),
  ('admin', 'alerts'),
  ('branch_manager', 'alerts'),
  ('supervisor', 'alerts'),
  ('owner', 'schedules'),
  ('admin', 'schedules'),
  ('branch_manager', 'schedules'),
  ('supervisor', 'schedules'),
  ('owner', 'checklists'),
  ('admin', 'checklists'),
  ('branch_manager', 'checklists'),
  ('supervisor', 'checklists'),
  ('operator', 'checklists'),
  ('employee', 'checklists'),
  ('owner', 'front_notes'),
  ('admin', 'front_notes'),
  ('branch_manager', 'front_notes'),
  ('supervisor', 'front_notes'),
  ('operator', 'front_notes'),
  ('owner', 'front_forms'),
  ('admin', 'front_forms'),
  ('branch_manager', 'front_forms'),
  ('supervisor', 'front_forms'),
  ('operator', 'front_forms'),
  ('owner', 'branches'),
  ('admin', 'branches'),
  ('branch_manager', 'branches'),
  ('owner', 'employees'),
  ('admin', 'employees'),
  ('branch_manager', 'employees'),
  ('supervisor', 'employees'),
  ('owner', 'customers'),
  ('admin', 'customers'),
  ('branch_manager', 'customers'),
  ('supervisor', 'customers'),
  ('operator', 'customers'),
  ('owner', 'users'),
  ('admin', 'users'),
  ('owner', 'settings'),
  ('owner', 'pos_sell'),
  ('admin', 'pos_sell'),
  ('branch_manager', 'pos_sell'),
  ('supervisor', 'pos_sell'),
  ('operator', 'pos_sell'),
  ('employee', 'pos_sell'),
  ('owner', 'pos_cash'),
  ('admin', 'pos_cash'),
  ('branch_manager', 'pos_cash'),
  ('supervisor', 'pos_cash'),
  ('operator', 'pos_cash'),
  ('owner', 'pos_products'),
  ('admin', 'pos_products'),
  ('branch_manager', 'pos_products'),
  ('owner', 'pos_posters'),
  ('admin', 'pos_posters'),
  ('branch_manager', 'pos_posters'),
  ('supervisor', 'pos_posters'),
  ('operator', 'pos_posters'),
  ('owner', 'pos_sales'),
  ('admin', 'pos_sales'),
  ('branch_manager', 'pos_sales'),
  ('supervisor', 'pos_sales'),
  ('owner', 'production_orders'),
  ('admin', 'production_orders'),
  ('branch_manager', 'production_orders'),
  ('supervisor', 'production_orders'),
  ('operator', 'production_orders'),
  ('employee', 'production_orders'),
  ('owner', 'fiscal_documents'),
  ('admin', 'fiscal_documents'),
  ('branch_manager', 'fiscal_documents'),
  ('supervisor', 'fiscal_documents'),
  ('owner', 'deliveries'),
  ('admin', 'deliveries'),
  ('branch_manager', 'deliveries'),
  ('supervisor', 'deliveries'),
  ('operator', 'deliveries'),
  ('employee', 'deliveries'),
  ('owner', 'reports'),
  ('admin', 'reports'),
  ('branch_manager', 'reports'),
  ('owner', 'audit'),
  ('admin', 'audit'),
  ('owner', 'comms'),
  ('admin', 'comms'),
  ('branch_manager', 'comms'),
  ('owner', 'game'),
  ('admin', 'game'),
  ('branch_manager', 'game'),
  ('supervisor', 'game'),
  ('operator', 'game'),
  ('employee', 'game'),
  ('owner', 'academy'),
  ('admin', 'academy'),
  ('branch_manager', 'academy'),
  ('supervisor', 'academy'),
  ('operator', 'academy'),
  ('employee', 'academy'),
  ('owner', 'ai'),
  ('admin', 'ai'),
  ('branch_manager', 'ai')
on conflict do nothing;

insert into public.billing_settings (id, enforce, updated_at) values
  (true, false, '2026-11-04 23:10:01.053558+00')
on conflict do nothing;


-- ---------------------------------------------------------------- storage: comprovantes de pagamento
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;
drop policy if exists "payment_proofs_insert" on storage.objects;
create policy "payment_proofs_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'payment-proofs'::text) AND ((storage.foldername(name))[1] = (current_organization_id())::text) AND is_org_admin()));
drop policy if exists "payment_proofs_select" on storage.objects;
create policy "payment_proofs_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'payment-proofs'::text) AND (is_platform_admin() OR (((storage.foldername(name))[1] = (current_organization_id())::text) AND is_org_admin()))));

reset check_function_bodies;
