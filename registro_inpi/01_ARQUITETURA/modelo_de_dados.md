# Modelo de dados

Banco PostgreSQL (Supabase). Fonte: scripts SQL versionados. Todas as tabelas de negócio têm
`organization_id` (separação por empresa) e políticas de Row Level Security.

Totais encontrados nos scripts: **92 tabelas** e **107 funções**.

## Tabelas por script de origem

| Script | Tabelas |
|---|---|
| `unyx_enterprise_supabase_schema.sql` | `attendance_events`, `audit_logs`, `branches`, `cash_movements`, `checklist_procedures`, `checklist_runs`, `comms_post_comments`, `comms_post_reads`, `comms_posts`, `delivery_orders`, `employees`, `modules`, `operational_posts`, `operational_settings`, `operational_status`, `organization_modules`, `organizations`, `post_allocations`, `schedules`, `sectors`, `subscriptions`, `training_items`, `training_progress`, `user_profiles` |
| `supabase/ai_agent_actions_setup.sql` | `ai_agent_actions`, `ai_agent_snapshots` |
| `supabase/ai_agent_snapshots.sql` | `ai_agent_actions`, `ai_agent_snapshots` |
| `supabase/allocation_rpcs.sql` | `cash_movements`, `operational_posts`, `post_allocations` |
| `supabase/atlas_bridge.sql` | `atlas_bridge_tokens`, `atlas_link_keys` |
| `supabase/cashier_discounts.sql` | `cashier_discounts` |
| `supabase/checklists_procedures.sql` | `checklist_procedures`, `checklist_runs` |
| `supabase/coin_exchanges.sql` | `coin_deposits`, `coin_exchange_settings`, `coin_exchanges` |
| `supabase/customer_orders.sql` | `customer_orders` |
| `supabase/customers_setup.sql` | `customer_code_counters`, `customers` |
| `supabase/deliveries_setup.sql` | `delivery_orders` |
| `supabase/entregas_app_bridge.sql` | `delivery_scope_defaults` |
| `supabase/fiscal_documents_setup.sql` | `fiscal_document_counters`, `fiscal_documents` |
| `supabase/front_store_support_setup.sql` | `operational_form_responses`, `operational_forms`, `operational_notes` |
| `supabase/onboarding_first_access.sql` | `attendance_events`, `audit_logs`, `branches`, `cash_movements`, `checklist_procedures`, `checklist_runs`, `comms_post_comments`, `comms_post_reads`, `comms_posts`, `delivery_orders`, `employees`, `modules`, `operational_posts`, `operational_queue`, `operational_settings`, `operational_status`, `organization_modules`, `organizations`, `post_allocations`, `schedules`, `sectors`, `subscriptions`, `training_items`, `training_progress`, `user_profiles` |
| `supabase/operational_breaks_setup.sql` | `operational_break_settings`, `operational_breaks` |
| `supabase/operational_fiscal_flow_setup.sql` | `operational_queue` |
| `supabase/pos_setup.sql` | `cash_sessions`, `employee_pos_credentials`, `pos_cash_movements`, `product_categories`, `product_variants`, `products`, `sale_items`, `sale_payments`, `sales` |
| `supabase/poster_assets_and_shared_templates.sql` | `poster_shared_templates` |
| `supabase/poster_editor_setup.sql` | `poster_editor_workspaces` |
| `supabase/production_orders_setup.sql` | `production_order_items`, `production_orders` |
| `supabase/recovered_db_only_objects_2026-11.sql` | `bank_accounts`, `bank_statement_lines`, `billing_settings`, `commission_rules`, `finance_entries`, `operational_posters`, `org_billing_profile`, `payables`, `payment_requests`, `plan_modules`, `plans`, `platform_admins`, `platform_settings`, `price_tables`, `product_packagings`, `product_prices`, `purchase_order_items`, `purchase_orders`, `purchase_requests`, `quote_items`, `quotes`, `receivable_payments`, `receivables`, `role_permissions`, `sale_return_items`, `sale_returns`, `seller_goals`, `stock_lots`, `stock_movements`, `supplier_quotes`, `suppliers`, `warehouses` |
| `supabase/trial_lifecycle.sql` | `deleted_organizations`, `trial_registry` |
| `supabase/users_management.sql` | `invitations` |

Alguns scripts repetem tabelas de scripts anteriores (por exemplo `onboarding_first_access.sql`
recria a base de forma idempotente). A ordem de aplicação está em `supabase/README.md`.

## Grupos principais

- **Empresa e acesso:** organizations, branches, sectors, user_profiles, invitations, role_permissions, platform_admins.
- **Operação:** employees, schedules, attendance_events, operational_posts, post_allocations, operational_status, operational_breaks, operational_queue, operational_settings, checklists, notas e formulários.
- **PDV:** products e variantes, sales, sale_items, sale_payments, cash_sessions, movimentos de caixa, descontos, moedas, encomendas, produção, documentos fiscais.
- **Gestão:** finance_entries, payables, receivables, bank_accounts, warehouses, stock_lots, stock_movements, suppliers, purchase_*, quotes, price_tables, seller_goals, commission_rules.
- **Plataforma:** plans, plan_modules, subscriptions, payment_requests, billing_settings, trial_registry, deleted_organizations.
- **Auditoria e IA:** audit_logs, ai_agent_actions, ai_agent_snapshots.
