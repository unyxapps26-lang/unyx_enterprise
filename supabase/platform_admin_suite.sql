-- Módulo de administração da plataforma (equipe Unyx), 2026-12-12.
-- Idempotente. Tudo aqui é lido direto das tabelas da plataforma: nada é digitado à mão.
-- Empresas cujo dono é da equipe Unyx (platform_admins) são "internas" e ficam fora das métricas.
--
-- Funções (só is_platform_admin()):
--   admin_platform_overview()        Visão geral
--   admin_platform_live()            Tempo real
--   admin_list_organizations()       Empresas (agora com fase, uso e última atividade)
--   admin_organization_detail(org)   Ficha da empresa
--   admin_platform_finance()         Financeiro
--   admin_platform_reports()         Relatórios
--   admin_platform_audit(limit)      Auditoria da equipe Unyx
-- Tabelas:
--   platform_announcements           Comunicados para as empresas clientes
--   platform_audit_logs              Ações da equipe sem empresa (preços, PIX, comunicados)

-- ---------------------------------------------------------------- retrato de cada empresa
create or replace function public.admin_org_snapshot()
returns table (
  id uuid,
  name text,
  trade_name text,
  document text,
  segment text,
  created_at timestamptz,
  plan text,
  status text,
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  legacy_until timestamptz,
  internal boolean,
  phase text,
  price_cents integer,
  owner_name text,
  owner_email text,
  users integer,
  branches integer,
  employees integer,
  last_seen_at timestamptz,
  paid_ever boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with members as (
    select
      up.organization_id,
      count(*) filter (where up.active) as users,
      coalesce(bool_or(pa.auth_user_id is not null and up.role = 'owner'), false) as internal,
      max(greatest(u.last_sign_in_at, ss.last_session)) as last_seen_at
    from public.user_profiles up
    left join auth.users u on u.id = up.auth_user_id
    left join lateral (
      select max(greatest(se.updated_at, se.refreshed_at at time zone 'UTC')) as last_session
      from auth.sessions se
      where se.user_id = up.auth_user_id
    ) ss on true
    left join public.platform_admins pa on pa.auth_user_id = up.auth_user_id
    group by up.organization_id
  )
  select
    o.id, o.name, o.trade_name, o.document, o.segment::text, o.created_at,
    s.plan::text, s.status::text, s.trial_ends_at, s.current_period_end, s.legacy_until,
    coalesce(m.internal, false) as internal,
    case
      when coalesce(m.internal, false) then 'internal'
      when s.id is null then 'no_subscription'
      when s.legacy_until is not null and s.legacy_until > now() then 'legacy'
      when s.status = 'trial' and (s.trial_ends_at is null or s.trial_ends_at > now()) then 'trial'
      when s.status = 'trial' then 'trial_expired'
      when s.status = 'cancelled' then 'cancelled'
      when s.status = 'suspended' then 'suspended'
      when s.current_period_end is not null and s.current_period_end <= now() then 'overdue'
      else 'active'
    end as phase,
    p.price_cents,
    (select up.name from public.user_profiles up
      where up.organization_id = o.id and up.role = 'owner' order by up.created_at limit 1),
    (select up.email from public.user_profiles up
      where up.organization_id = o.id and up.role = 'owner' order by up.created_at limit 1),
    coalesce(m.users, 0)::integer,
    (select count(*) from public.branches b where b.organization_id = o.id)::integer,
    (select count(*) from public.employees e where e.organization_id = o.id and e.active)::integer,
    m.last_seen_at,
    exists (select 1 from public.payment_requests pr where pr.organization_id = o.id and pr.status = 'approved')
  from public.organizations o
  left join public.subscriptions s on s.organization_id = o.id
  left join public.plans p on p.plan = s.plan
  left join members m on m.organization_id = o.id
$$;

revoke all on function public.admin_org_snapshot() from public, anon, authenticated;

-- ---------------------------------------------------------------- visão geral
create or replace function public.admin_platform_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz constant text := 'America/Sao_Paulo';
  v_month_start timestamptz := date_trunc('month', now() at time zone v_tz) at time zone v_tz;
  v_prev_start timestamptz := (date_trunc('month', now() at time zone v_tz) - interval '1 month') at time zone v_tz;
  v_result jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;

  with o as (select * from public.admin_org_snapshot() where phase <> 'internal'),
  clients as (select id from o)
  select jsonb_build_object(
    'generated_at', now(),
    'clients_total', (select count(*) from o),
    'phases', (select coalesce(jsonb_object_agg(phase, n), '{}'::jsonb)
               from (select phase, count(*) as n from o group by phase) x),
    'mrr_cents', (select coalesce(sum(price_cents), 0) from o where phase = 'active'),
    'signups_7d', (select count(*) from o where created_at > now() - interval '7 days'),
    'signups_30d', (select count(*) from o where created_at > now() - interval '30 days'),
    'signups_prev_30d', (select count(*) from o
                         where created_at <= now() - interval '30 days' and created_at > now() - interval '60 days'),
    'revenue_month_cents', (select coalesce(sum(amount_cents), 0) from public.payment_requests
                            where status = 'approved' and reviewed_at >= v_month_start
                              and organization_id in (select id from clients)),
    'revenue_prev_month_cents', (select coalesce(sum(amount_cents), 0) from public.payment_requests
                                 where status = 'approved' and reviewed_at >= v_prev_start and reviewed_at < v_month_start
                                   and organization_id in (select id from clients)),
    'proofs_waiting', (select count(*) from public.payment_requests
                       where status = 'proof_sent' and organization_id in (select id from clients)),
    'payments_pending', (select count(*) from public.payment_requests
                         where status = 'pending' and organization_id in (select id from clients)),
    'paid_clients', (select count(*) from o where paid_ever),
    'trials_ever', (select count(*) from o) + (select count(*) from public.deleted_organizations),
    'trials_ending', (select coalesce(jsonb_agg(t order by t.trial_ends_at), '[]'::jsonb) from (
        select id, coalesce(trade_name, name) as name, owner_email, trial_ends_at,
               ceil(extract(epoch from (trial_ends_at - now())) / 86400)::integer as days_left
        from o where phase = 'trial' and trial_ends_at < now() + interval '7 days'
        order by trial_ends_at limit 10) t),
    'attention', (select coalesce(jsonb_agg(t order by t.due_at), '[]'::jsonb) from (
        select id, coalesce(trade_name, name) as name, owner_email, phase,
               case when phase = 'trial_expired' then trial_ends_at else current_period_end end as due_at,
               case when phase = 'trial_expired' then trial_ends_at + interval '14 days' end as delete_at
        from o where phase in ('overdue', 'trial_expired', 'suspended')
        order by due_at limit 10) t),
    'recent_signups', (select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
        select id, coalesce(trade_name, name) as name, owner_email, segment, created_at, phase
        from o order by created_at desc limit 8) t)
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------- tempo real
create or replace function public.admin_platform_live()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz constant text := 'America/Sao_Paulo';
  v_today timestamptz := date_trunc('day', now() at time zone v_tz) at time zone v_tz;
  v_result jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;

  with clients as (select id, coalesce(trade_name, name) as name from public.admin_org_snapshot() where phase <> 'internal'),
  activity as (
    select up.organization_id, up.auth_user_id,
           max(greatest(se.updated_at, se.refreshed_at at time zone 'UTC', u.last_sign_in_at)) as seen_at
    from public.user_profiles up
    join clients c on c.id = up.organization_id
    left join auth.users u on u.id = up.auth_user_id
    left join auth.sessions se on se.user_id = up.auth_user_id
    group by up.organization_id, up.auth_user_id
  ),
  today_sales as (
    select s.organization_id, count(*) as n, coalesce(sum(s.total_amount), 0) as total
    from public.sales s
    join clients c on c.id = s.organization_id
    where s.status = 'completed' and s.sold_at >= v_today
    group by s.organization_id
  )
  select jsonb_build_object(
    'generated_at', now(),
    'users_15m', (select count(*) from activity where seen_at > now() - interval '15 minutes'),
    'users_60m', (select count(*) from activity where seen_at > now() - interval '60 minutes'),
    'users_24h', (select count(*) from activity where seen_at > now() - interval '24 hours'),
    'orgs_60m', (select count(distinct organization_id) from activity where seen_at > now() - interval '60 minutes'),
    'sales_today_count', (select coalesce(sum(n), 0) from today_sales),
    'sales_today_total', (select coalesce(sum(total), 0) from today_sales),
    'active_orgs', (select coalesce(jsonb_agg(t order by t.last_seen_at desc), '[]'::jsonb) from (
        select a.organization_id as id, c.name,
               count(*) filter (where a.seen_at > now() - interval '60 minutes') as users_online,
               max(a.seen_at) as last_seen_at,
               coalesce(ts.n, 0) as sales_today, coalesce(ts.total, 0) as sales_today_total
        from activity a
        join clients c on c.id = a.organization_id
        left join today_sales ts on ts.organization_id = a.organization_id
        group by a.organization_id, c.name, ts.n, ts.total
        having max(a.seen_at) > now() - interval '24 hours'
        order by max(a.seen_at) desc limit 25) t),
    'events', (select coalesce(jsonb_agg(e order by e.at desc), '[]'::jsonb) from (
        select * from (
          select o.created_at as at, 'signup' as kind, coalesce(o.trade_name, o.name) as organization, null::integer as amount_cents
          from public.organizations o join clients c on c.id = o.id
          union all
          select pr.created_at, 'payment_requested', c.name, pr.amount_cents
          from public.payment_requests pr join clients c on c.id = pr.organization_id
          union all
          select pr.proof_sent_at, 'proof_sent', c.name, pr.amount_cents
          from public.payment_requests pr join clients c on c.id = pr.organization_id where pr.proof_sent_at is not null
          union all
          select pr.reviewed_at, 'payment_' || pr.status, c.name, pr.amount_cents
          from public.payment_requests pr join clients c on c.id = pr.organization_id
          where pr.reviewed_at is not null and pr.status in ('approved', 'rejected')
          union all
          select d.deleted_at, 'org_deleted', d.name, null
          from public.deleted_organizations d
        ) all_events
        where at > now() - interval '30 days'
        order by at desc limit 30) e)
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------- empresas
create or replace function public.admin_list_organizations()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_result jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.internal, t.days_to_due nulls last), '[]'::jsonb) into v_result
  from (
    select
      o.id, o.name, o.trade_name, o.document, o.segment, o.created_at,
      b.contact_name, b.phone, b.email as contact_email,
      o.owner_name, o.owner_email,
      o.plan, o.status, o.legacy_until, o.trial_ends_at,
      case when o.status = 'trial' then o.trial_ends_at else o.current_period_end end as due_at,
      ceil(extract(epoch from (
        case when o.status = 'trial' then o.trial_ends_at else o.current_period_end end - now()
      )) / 86400)::integer as days_to_due,
      (select count(*) from public.payment_requests pr
        where pr.organization_id = o.id and pr.status = 'proof_sent') as proofs_waiting,
      o.users, o.branches, o.employees, o.internal, o.phase, o.price_cents, o.last_seen_at, o.paid_ever
    from public.admin_org_snapshot() o
    left join public.org_billing_profile b on b.organization_id = o.id
  ) t;

  return v_result;
end;
$$;

create or replace function public.admin_organization_detail(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_result jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;

  select jsonb_build_object(
    'organization', (select row_to_json(o) from public.admin_org_snapshot() o where o.id = p_org),
    'billing_profile', (select row_to_json(b) from public.org_billing_profile b where b.organization_id = p_org),
    'users', (select coalesce(jsonb_agg(t order by t.role, t.name), '[]'::jsonb) from (
        select up.name, up.email, up.role, up.active, up.login_code is not null as staff,
               u.last_sign_in_at
        from public.user_profiles up
        left join auth.users u on u.id = up.auth_user_id
        where up.organization_id = p_org) t),
    'branches', (select coalesce(jsonb_agg(t order by t.name), '[]'::jsonb) from (
        select name, active from public.branches where organization_id = p_org) t),
    'usage', jsonb_build_object(
      'customers', (select count(*) from public.customers where organization_id = p_org),
      'products', (select count(*) from public.products where organization_id = p_org),
      'sales_30d', (select count(*) from public.sales
                    where organization_id = p_org and status = 'completed' and sold_at > now() - interval '30 days'),
      'sales_30d_total', (select coalesce(sum(total_amount), 0) from public.sales
                          where organization_id = p_org and status = 'completed' and sold_at > now() - interval '30 days'),
      'schedules_30d', (select count(*) from public.schedules
                        where organization_id = p_org and created_at > now() - interval '30 days')
    ),
    'payments', (select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
        select id, plan, amount_cents, period_days, status, created_at, proof_sent_at, reviewed_at, review_note
        from public.payment_requests where organization_id = p_org
        order by created_at desc limit 30) t),
    'admin_actions', (select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
        select action, new_value, created_at from public.audit_logs
        where organization_id = p_org
          and (action like 'admin\_%' or action in ('payment_approved', 'payment_rejected'))
        order by created_at desc limit 30) t)
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------- financeiro
create or replace function public.admin_platform_finance()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz constant text := 'America/Sao_Paulo';
  v_result jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;

  with o as (select * from public.admin_org_snapshot() where phase <> 'internal'),
  approved as (
    select pr.*, (pr.reviewed_at at time zone v_tz) as local_at,
           row_number() over (partition by pr.organization_id order by pr.reviewed_at) as nth
    from public.payment_requests pr
    where pr.status = 'approved' and pr.organization_id in (select id from o)
  ),
  months as (
    select generate_series(
      date_trunc('month', now() at time zone v_tz) - interval '11 months',
      date_trunc('month', now() at time zone v_tz),
      interval '1 month') as m
  )
  select jsonb_build_object(
    'generated_at', now(),
    'mrr_cents', (select coalesce(sum(price_cents), 0) from o where phase = 'active'),
    'active_count', (select count(*) from o where phase = 'active'),
    'revenue_year_cents', (select coalesce(sum(amount_cents), 0) from approved
                           where local_at >= date_trunc('year', now() at time zone v_tz)),
    'revenue_total_cents', (select coalesce(sum(amount_cents), 0) from approved),
    'months', (select jsonb_agg(jsonb_build_object(
                  'month', to_char(m, 'YYYY-MM'),
                  'revenue_cents', (select coalesce(sum(amount_cents), 0) from approved a
                                    where a.local_at >= m and a.local_at < m + interval '1 month'),
                  'payments', (select count(*) from approved a
                               where a.local_at >= m and a.local_at < m + interval '1 month'),
                  'new_paying', (select count(*) from approved a
                                 where a.nth = 1 and a.local_at >= m and a.local_at < m + interval '1 month')
                ) order by m) from months),
    'upcoming', (select coalesce(jsonb_agg(t order by t.due_at), '[]'::jsonb) from (
        select id, coalesce(trade_name, name) as name, plan, price_cents, current_period_end as due_at
        from o where phase = 'active' and current_period_end < now() + interval '30 days'
        order by current_period_end) t),
    'overdue', (select coalesce(jsonb_agg(t order by t.due_at), '[]'::jsonb) from (
        select id, coalesce(trade_name, name) as name, plan, price_cents, current_period_end as due_at,
               floor(extract(epoch from (now() - current_period_end)) / 86400)::integer as days_late
        from o where phase in ('overdue', 'suspended')
        order by current_period_end) t),
    'open_requests', (select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (
        select pr.id, coalesce(o.trade_name, o.name) as name, pr.plan, pr.amount_cents, pr.status, pr.created_at, pr.proof_sent_at
        from public.payment_requests pr join o on o.id = pr.organization_id
        where pr.status in ('pending', 'proof_sent')) t),
    'recent_payments', (select coalesce(jsonb_agg(t order by t.reviewed_at desc), '[]'::jsonb) from (
        select a.id, coalesce(o.trade_name, o.name) as name, a.plan, a.amount_cents, a.period_days, a.reviewed_at
        from approved a join o on o.id = a.organization_id
        order by a.reviewed_at desc limit 20) t)
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------- relatórios
create or replace function public.admin_platform_reports()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz constant text := 'America/Sao_Paulo';
  v_since timestamptz := now() - interval '30 days';
  v_result jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;

  with o as (select * from public.admin_org_snapshot() where phase <> 'internal'),
  first_paid as (
    select organization_id, min(reviewed_at at time zone v_tz) as local_at
    from public.payment_requests
    where status = 'approved' and organization_id in (select id from o)
    group by organization_id
  ),
  months as (
    select generate_series(
      date_trunc('month', now() at time zone v_tz) - interval '11 months',
      date_trunc('month', now() at time zone v_tz),
      interval '1 month') as m
  ),
  usage as (
    select 'Vendas (PDV)' as label, organization_id from public.sales where created_at > v_since
    union all select 'Escalas', organization_id from public.schedules where created_at > v_since
    union all select 'Alocação de postos', organization_id from public.post_allocations where created_at > v_since
    union all select 'Checklists', organization_id from public.checklist_runs where created_at > v_since
    union all select 'Anotações', organization_id from public.operational_notes where created_at > v_since
    union all select 'Formulários', organization_id from public.operational_form_responses where created_at > v_since
    union all select 'Cartazes', organization_id from public.operational_posters where created_at > v_since
    union all select 'Entregas', organization_id from public.delivery_orders where created_at > v_since
    union all select 'Produção', organization_id from public.production_orders where created_at > v_since
    union all select 'Documentos fiscais', organization_id from public.fiscal_documents where created_at > v_since
    union all select 'Clientes', organization_id from public.customers where created_at > v_since
    union all select 'Financeiro', organization_id from public.finance_entries where created_at > v_since
    union all select 'Comunicados internos', organization_id from public.comms_posts where created_at > v_since
    union all select 'Estoque', organization_id from public.stock_movements where created_at > v_since
    union all select 'Compras', organization_id from public.purchase_orders where created_at > v_since
    union all select 'Orçamentos', organization_id from public.quotes where created_at > v_since
    union all select 'Assistente IA', organization_id from public.ai_agent_snapshots where created_at > v_since
  ),
  labels(label) as (
    values ('Vendas (PDV)'), ('Escalas'), ('Alocação de postos'), ('Checklists'), ('Anotações'), ('Formulários'),
           ('Cartazes'), ('Entregas'), ('Produção'), ('Documentos fiscais'), ('Clientes'), ('Financeiro'),
           ('Comunicados internos'), ('Estoque'), ('Compras'), ('Orçamentos'), ('Assistente IA')
  )
  select jsonb_build_object(
    'generated_at', now(),
    'clients_total', (select count(*) from o),
    'months', (select jsonb_agg(jsonb_build_object(
                  'month', to_char(m, 'YYYY-MM'),
                  'signups', (select count(*) from o where (o.created_at at time zone v_tz) >= m
                              and (o.created_at at time zone v_tz) < m + interval '1 month')
                             + (select count(*) from public.deleted_organizations d
                                where d.trial_ended_at is not null
                                  and (d.trial_ended_at at time zone v_tz) - interval '14 days' >= m
                                  and (d.trial_ended_at at time zone v_tz) - interval '14 days' < m + interval '1 month'),
                  'conversions', (select count(*) from first_paid f where f.local_at >= m and f.local_at < m + interval '1 month'),
                  'deletions', (select count(*) from public.deleted_organizations d
                                where (d.deleted_at at time zone v_tz) >= m
                                  and (d.deleted_at at time zone v_tz) < m + interval '1 month')
                ) order by m) from months),
    'phases', (select coalesce(jsonb_object_agg(phase, n), '{}'::jsonb)
               from (select phase, count(*) as n from o group by phase) x),
    'plans', (select coalesce(jsonb_object_agg(plan, n), '{}'::jsonb)
              from (select coalesce(plan, 'sem plano') as plan, count(*) as n from o where phase = 'active' group by 1) x),
    'segments', (select coalesce(jsonb_object_agg(seg, n), '{}'::jsonb)
                 from (select coalesce(segment, 'não informado') as seg, count(*) as n from o group by 1) x),
    'funnel', jsonb_build_object(
      'trials_ever', (select count(*) from o) + (select count(*) from public.deleted_organizations),
      'in_trial', (select count(*) from o where phase = 'trial'),
      'converted', (select count(*) from first_paid),
      'expired', (select count(*) from o where phase = 'trial_expired') + (select count(*) from public.deleted_organizations)
    ),
    'module_usage', (select jsonb_agg(jsonb_build_object('label', l.label, 'organizations', coalesce(u.n, 0))
                                      order by coalesce(u.n, 0) desc, l.label)
                     from labels l
                     left join (select label, count(distinct organization_id) as n from usage
                                where organization_id in (select id from o) group by label) u on u.label = l.label)
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------- auditoria da equipe Unyx
create table if not exists public.platform_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor uuid default auth.uid(),
  action text not null,
  entity text,
  details jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_platform_audit_logs_created on public.platform_audit_logs(created_at desc);
alter table public.platform_audit_logs enable row level security;
revoke all on public.platform_audit_logs from public, anon, authenticated;

create or replace function public.log_platform_settings_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'plans' then
    if new.price_cents is distinct from old.price_cents then
      insert into public.platform_audit_logs (action, entity, details)
      values ('plan_price_changed', 'plans',
              jsonb_build_object('plan', new.plan, 'from_cents', old.price_cents, 'to_cents', new.price_cents));
    end if;
  elsif tg_table_name = 'platform_settings' then
    insert into public.platform_audit_logs (action, entity, details)
    values ('payment_settings_changed', 'platform_settings',
            jsonb_build_object('fields', (
              select coalesce(jsonb_agg(key), '[]'::jsonb)
              from jsonb_each(to_jsonb(new)) n
              where n.value is distinct from to_jsonb(old) -> n.key)));
  elsif tg_table_name = 'platform_announcements' then
    if tg_op = 'DELETE' then
      insert into public.platform_audit_logs (action, entity, details)
      values ('announcement_delete', 'platform_announcements', jsonb_build_object('title', old.title));
    else
      insert into public.platform_audit_logs (action, entity, details)
      values ('announcement_' || lower(tg_op), 'platform_announcements',
              jsonb_build_object('title', new.title, 'active', new.active, 'level', new.level));
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.log_platform_settings_change() from public, anon, authenticated;

drop trigger if exists trg_log_plan_price on public.plans;
create trigger trg_log_plan_price after update on public.plans
for each row execute function public.log_platform_settings_change();

drop trigger if exists trg_log_platform_settings on public.platform_settings;
create trigger trg_log_platform_settings after update on public.platform_settings
for each row execute function public.log_platform_settings_change();

-- Recusa de pagamento passa a ficar na auditoria (a aprovação já ficava).
create or replace function public.admin_reject_payment(p_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_req public.payment_requests;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;
  update public.payment_requests
  set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note
  where id = p_id and status in ('pending', 'proof_sent')
  returning * into v_req;
  if not found then raise exception 'Pedido nao encontrado ou ja encerrado.'; end if;

  insert into public.audit_logs (organization_id, action, entity_type, entity_id, new_value)
  values (v_req.organization_id, 'payment_rejected', 'payment_requests', p_id,
          jsonb_build_object('plan', v_req.plan, 'amount_cents', v_req.amount_cents, 'note', p_note, 'by', auth.uid()));
end;
$$;

create or replace function public.admin_platform_audit(p_limit integer default 200)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_result jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;

  select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) into v_result
  from (
    select * from (
      select a.created_at, a.action, coalesce(o.trade_name, o.name) as organization,
             a.new_value as details,
             (select u.email from auth.users u
               where u.id = coalesce(nullif(a.new_value ->> 'by', '')::uuid, pr.reviewed_by)) as actor_email
      from public.audit_logs a
      left join public.organizations o on o.id = a.organization_id
      left join public.payment_requests pr on pr.id = a.entity_id and a.entity_type = 'payment_requests'
      where a.action like 'admin\_%' or a.action in ('payment_approved', 'payment_rejected')
      union all
      select p.created_at, p.action, null, p.details,
             (select u.email from auth.users u where u.id = p.actor)
      from public.platform_audit_logs p
    ) x
    order by created_at desc
    limit greatest(1, least(coalesce(p_limit, 200), 1000))
  ) t;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------- comunicados
create table if not exists public.platform_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 3 and 120),
  body text not null default '' check (length(body) <= 2000),
  level text not null default 'info' check (level in ('info', 'warning', 'critical')),
  audience text not null default 'all' check (audience in ('all', 'admins')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  active boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);

create index if not exists idx_platform_announcements_window on public.platform_announcements(active, starts_at, ends_at);
alter table public.platform_announcements enable row level security;

revoke all on public.platform_announcements from public, anon;
grant select, insert, update, delete on public.platform_announcements to authenticated;

drop policy if exists "Clients read current announcements" on public.platform_announcements;
create policy "Clients read current announcements"
on public.platform_announcements
for select
to authenticated
using (
  public.is_platform_admin()
  or (
    active
    and starts_at <= now()
    and (ends_at is null or ends_at > now())
    and (audience = 'all' or public.is_org_admin())
  )
);

drop policy if exists "Platform admins manage announcements" on public.platform_announcements;
create policy "Platform admins manage announcements"
on public.platform_announcements
for all
to authenticated
using (public.is_platform_admin())
with check (public.is_platform_admin());

drop trigger if exists trg_platform_announcements_updated_at on public.platform_announcements;
create trigger trg_platform_announcements_updated_at
before update on public.platform_announcements
for each row execute function public.set_updated_at();

drop trigger if exists trg_log_platform_announcements on public.platform_announcements;
create trigger trg_log_platform_announcements
after insert or update or delete on public.platform_announcements
for each row execute function public.log_platform_settings_change();

-- ---------------------------------------------------------------- permissões
do $$
declare f text;
begin
  foreach f in array array[
    'admin_platform_overview()', 'admin_platform_live()', 'admin_list_organizations()',
    'admin_organization_detail(uuid)', 'admin_platform_finance()', 'admin_platform_reports()',
    'admin_platform_audit(integer)', 'admin_reject_payment(uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
