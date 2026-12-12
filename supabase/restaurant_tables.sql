-- Restaurante: mesas, comandas e tela da cozinha (2026-12-12).
--
-- Mesa (restaurant_tables) -> comanda aberta (table_orders) -> itens lançados pelo garçom
-- (table_order_items). Item de cozinha/bar aparece na tela da cozinha até ficar pronto.
-- Fechar a comanda gera uma venda normal pelo pos_complete_sale (caixa aberto + senha do
-- operador), com a taxa de serviço como item; a baixa de estoque e das fichas técnicas
-- acontece ali, como em qualquer venda.
--
-- Filiais nunca se misturam: toda leitura passa por can_read_branch e toda gravação é feita
-- por funções que conferem a filial do usuário (can_read_branch) e a da comanda.

-- ---------------------------------------------------------------- produtos: onde é preparado
alter table public.products add column if not exists prep_station text;
alter table public.products drop constraint if exists products_prep_station_check;
alter table public.products add constraint products_prep_station_check
  check (prep_station is null or prep_station in ('kitchen', 'bar', 'none'));
comment on column public.products.prep_station is
  'Para onde o item vai na comanda: kitchen, bar ou none. Vazio: alimento vai para a cozinha, o resto não.';

-- ---------------------------------------------------------------- tabelas
create table if not exists public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  label text not null check (length(btrim(label)) between 1 and 30),
  area text check (area is null or length(area) <= 40),
  seats integer not null default 4 check (seats between 1 and 99),
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists restaurant_tables_label_uq
  on public.restaurant_tables(branch_id, lower(btrim(label))) where active;
create index if not exists restaurant_tables_branch_idx on public.restaurant_tables(branch_id, sort);

create table if not exists public.table_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  table_id uuid references public.restaurant_tables(id) on delete set null,
  code integer not null,
  label text not null,
  status text not null default 'open' check (status in ('open', 'bill_requested', 'closed', 'cancelled')),
  guests integer not null default 1 check (guests between 1 and 99),
  customer_name text,
  notes text,
  opened_by uuid references public.user_profiles(id) on delete set null,
  opened_by_name text,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  sale_id uuid references public.sales(id) on delete set null,
  service_fee_pct numeric(5,2),
  cancel_reason text,
  updated_at timestamptz not null default now()
);
create index if not exists table_orders_branch_status_idx on public.table_orders(branch_id, status, opened_at desc);
-- Uma comanda aberta por mesa.
create unique index if not exists table_orders_one_open_per_table
  on public.table_orders(table_id) where table_id is not null and status in ('open', 'bill_requested');

create table if not exists public.table_order_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  order_id uuid not null references public.table_orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  quantity numeric(12,3) not null check (quantity > 0 and quantity <= 999),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  notes text check (notes is null or length(notes) <= 200),
  station text not null default 'none' check (station in ('kitchen', 'bar', 'none')),
  status text not null default 'pending' check (status in ('pending', 'preparing', 'ready', 'delivered', 'cancelled')),
  added_by uuid references public.user_profiles(id) on delete set null,
  added_by_name text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ready_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text
);
create index if not exists table_order_items_order_idx on public.table_order_items(order_id, created_at);
create index if not exists table_order_items_kitchen_idx
  on public.table_order_items(branch_id, station, status, created_at)
  where status in ('pending', 'preparing', 'ready');

-- ---------------------------------------------------------------- RLS: leitura por filial, gravação por função
alter table public.restaurant_tables enable row level security;
alter table public.table_orders enable row level security;
alter table public.table_order_items enable row level security;

do $$
declare t text;
begin
  foreach t in array array['restaurant_tables', 'table_orders', 'table_order_items'] loop
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated
                    using (organization_id = public.current_organization_id()
                           and public.can_read_branch(branch_id)
                           and (public.has_permission(''pos_sell'') or public.has_permission(''production_orders'')))',
                   t || '_read', t);
    execute format('drop policy if exists billing_module_guard on public.%I', t);
    execute format('create policy billing_module_guard on public.%I as restrictive for all to authenticated
                    using (public.has_module(organization_id, %L))', t, 'unyx_pos');
    execute format('revoke insert, update, delete on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------- auxiliares
create or replace function public.restaurant_actor(p_branch uuid, p_perm text default 'pos_sell')
returns table (org_id uuid, profile_id uuid, profile_name text)
language plpgsql stable security definer set search_path = public
as $$
declare v_org uuid := public.current_organization_id();
begin
  if v_org is null then raise exception 'Usuário sem organização.'; end if;
  if not public.has_permission(p_perm) then raise exception 'Sem permissão para esta ação.'; end if;
  if not public.has_module(v_org, 'unyx_pos') then raise exception 'Módulo de vendas não contratado.'; end if;
  if p_branch is null or not exists (select 1 from branches b where b.id = p_branch and b.organization_id = v_org) then
    raise exception 'Filial inválida.';
  end if;
  if not public.can_read_branch(p_branch) then raise exception 'Você só pode operar a sua filial.'; end if;
  return query
    select v_org, up.id, up.name from user_profiles up
     where up.auth_user_id = auth.uid() and up.organization_id = v_org and up.active
     limit 1;
end;
$$;

create or replace function public.restaurant_item_station(p_product uuid)
returns text language sql stable security definer set search_path = public
as $$
  select coalesce(p.prep_station, case when p.product_kind = 'food' then 'kitchen' else 'none' end)
    from products p where p.id = p_product;
$$;

-- ---------------------------------------------------------------- mesas (cadastro)
create or replace function public.save_restaurant_table(
  p_branch uuid, p_id uuid, p_label text, p_area text, p_seats integer, p_sort integer
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare a record; v_id uuid;
begin
  select * into a from public.restaurant_actor(p_branch, 'pos_cash');
  if length(btrim(coalesce(p_label, ''))) = 0 then raise exception 'Informe o nome ou número da mesa.'; end if;
  if exists (select 1 from restaurant_tables t where t.branch_id = p_branch and t.active
              and lower(btrim(t.label)) = lower(btrim(p_label)) and t.id is distinct from p_id) then
    raise exception 'Já existe uma mesa "%" nesta filial.', btrim(p_label);
  end if;
  if p_id is null then
    insert into restaurant_tables (organization_id, branch_id, label, area, seats, sort)
    values (a.org_id, p_branch, btrim(p_label), nullif(btrim(p_area), ''), coalesce(p_seats, 4),
            coalesce(p_sort, (select coalesce(max(sort), 0) + 1 from restaurant_tables where branch_id = p_branch)))
    returning id into v_id;
  else
    update restaurant_tables set label = btrim(p_label), area = nullif(btrim(p_area), ''),
           seats = coalesce(p_seats, seats), sort = coalesce(p_sort, sort), updated_at = now()
     where id = p_id and branch_id = p_branch and organization_id = a.org_id
    returning id into v_id;
    if v_id is null then raise exception 'Mesa não encontrada.'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.archive_restaurant_table(p_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare v_branch uuid; a record;
begin
  select branch_id into v_branch from restaurant_tables where id = p_id and organization_id = public.current_organization_id();
  if v_branch is null then raise exception 'Mesa não encontrada.'; end if;
  select * into a from public.restaurant_actor(v_branch, 'pos_cash');
  if exists (select 1 from table_orders where table_id = p_id and status in ('open', 'bill_requested')) then
    raise exception 'Feche a comanda desta mesa antes de removê-la.';
  end if;
  update restaurant_tables set active = false, updated_at = now() where id = p_id;
end;
$$;

-- ---------------------------------------------------------------- comandas
create or replace function public.open_table_order(
  p_branch uuid, p_table uuid, p_label text default null, p_guests integer default 1, p_customer_name text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare a record; v_label text; v_code integer; v_id uuid;
begin
  select * into a from public.restaurant_actor(p_branch);
  if p_table is not null then
    select label into v_label from restaurant_tables
     where id = p_table and branch_id = p_branch and organization_id = a.org_id and active;
    if v_label is null then raise exception 'Mesa não encontrada nesta filial.'; end if;
    if exists (select 1 from table_orders where table_id = p_table and status in ('open', 'bill_requested')) then
      raise exception 'A mesa % já tem uma comanda aberta.', v_label;
    end if;
    v_label := 'Mesa ' || v_label;
  else
    v_label := coalesce(nullif(btrim(p_label), ''), 'Balcão');
  end if;
  perform pg_advisory_xact_lock(hashtext('table_orders:' || p_branch::text));
  select coalesce(max(code), 0) + 1 into v_code from table_orders
   where branch_id = p_branch and opened_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  insert into table_orders (organization_id, branch_id, table_id, code, label, guests, customer_name,
                            opened_by, opened_by_name)
  values (a.org_id, p_branch, p_table, v_code, v_label, greatest(1, least(coalesce(p_guests, 1), 99)),
          nullif(btrim(p_customer_name), ''), a.profile_id, a.profile_name)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.table_order_for_update(p_order uuid, p_perm text default 'pos_sell')
returns table (order_id uuid, branch_id uuid, org_id uuid, status text, profile_id uuid, profile_name text)
language plpgsql security definer set search_path = public
as $$
declare o record; a record;
begin
  select t.id, t.branch_id, t.organization_id, t.status into o from table_orders t
   where t.id = p_order and t.organization_id = public.current_organization_id() for update;
  if o.id is null then raise exception 'Comanda não encontrada.'; end if;
  select * into a from public.restaurant_actor(o.branch_id, p_perm);
  return query select o.id, o.branch_id, o.organization_id, o.status, a.profile_id, a.profile_name;
end;
$$;

-- Itens: [{product_id, variant_id?, quantity, notes?}]. Preço vem do cadastro, nunca da tela.
create or replace function public.add_table_order_items(p_order uuid, p_items jsonb)
returns integer
language plpgsql security definer set search_path = public
as $$
declare o record; v_item jsonb; p record; v_qty numeric; v_count integer := 0;
        v_var_id uuid; v_var_name text; v_var_price numeric;
begin
  select * into o from public.table_order_for_update(p_order);
  if o.status not in ('open', 'bill_requested') then raise exception 'Esta comanda já foi encerrada.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Nenhum item informado.'; end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'Muitos itens de uma vez.'; end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := nullif(v_item->>'quantity', '')::numeric;
    if v_qty is null or v_qty <= 0 or v_qty > 999 then raise exception 'Quantidade inválida.'; end if;
    select pr.id, pr.name, pr.price, pr.allow_fractional_quantity into p from products pr
     where pr.id = nullif(v_item->>'product_id', '')::uuid and pr.organization_id = o.org_id and pr.active
       and (pr.branch_id is null or pr.branch_id = o.branch_id);
    if p.id is null then raise exception 'Produto não encontrado ou inativo.'; end if;
    if not p.allow_fractional_quantity and v_qty <> trunc(v_qty) then
      raise exception 'O produto % só aceita quantidade inteira.', p.name;
    end if;
    v_var_id := null; v_var_name := null; v_var_price := null;
    if nullif(v_item->>'variant_id', '') is not null then
      select v.id, v.name, v.price into v_var_id, v_var_name, v_var_price from product_variants v
       where v.id = (v_item->>'variant_id')::uuid and v.product_id = p.id and v.active;
      if v_var_id is null then raise exception 'Variação não encontrada para %.', p.name; end if;
    end if;
    insert into table_order_items (organization_id, branch_id, order_id, product_id, variant_id, product_name,
                                   quantity, unit_price, notes, station, added_by, added_by_name)
    values (o.org_id, o.branch_id, o.order_id, p.id, v_var_id,
            case when v_var_id is null then p.name else p.name || ' - ' || v_var_name end,
            v_qty, coalesce(v_var_price, p.price), nullif(left(btrim(v_item->>'notes'), 200), ''),
            public.restaurant_item_station(p.id), o.profile_id, o.profile_name);
    v_count := v_count + 1;
  end loop;

  update table_orders set status = 'open', updated_at = now() where id = o.order_id;
  return v_count;
end;
$$;

-- Cozinha/bar: pending -> preparing -> ready -> delivered. Garçom marca entregue.
create or replace function public.set_table_item_status(p_item uuid, p_status text)
returns void
language plpgsql security definer set search_path = public
as $$
declare i record; a record;
begin
  if p_status not in ('pending', 'preparing', 'ready', 'delivered') then raise exception 'Situação inválida.'; end if;
  select it.id, it.branch_id, it.status, o.status as order_status into i
    from table_order_items it join table_orders o on o.id = it.order_id
   where it.id = p_item and it.organization_id = public.current_organization_id() for update of it;
  if i.id is null then raise exception 'Item não encontrado.'; end if;
  if i.status = 'cancelled' then raise exception 'Item cancelado.'; end if;
  if public.has_permission('production_orders') then
    select * into a from public.restaurant_actor(i.branch_id, 'production_orders');
  else
    select * into a from public.restaurant_actor(i.branch_id, 'pos_sell');
  end if;
  update table_order_items set
    status = p_status,
    started_at = case when p_status = 'preparing' then coalesce(started_at, now()) when p_status = 'pending' then null else started_at end,
    ready_at = case when p_status in ('ready', 'delivered') then coalesce(ready_at, now()) else null end,
    delivered_at = case when p_status = 'delivered' then now() else null end
  where id = p_item;
end;
$$;

create or replace function public.cancel_table_item(p_item uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public
as $$
declare i record; o record;
begin
  select it.id, it.order_id, it.status, it.product_name, it.quantity, it.unit_price into i
    from table_order_items it where it.id = p_item and it.organization_id = public.current_organization_id();
  if i.id is null then raise exception 'Item não encontrado.'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Informe o motivo do cancelamento.'; end if;
  -- Item já preparado só sai com quem tem acesso ao caixa (desperdício precisa de responsável).
  select * into o from public.table_order_for_update(i.order_id,
    case when i.status in ('ready', 'delivered') then 'pos_cash' else 'pos_sell' end);
  if o.status not in ('open', 'bill_requested') then raise exception 'Esta comanda já foi encerrada.'; end if;
  if i.status = 'cancelled' then return; end if;
  update table_order_items set status = 'cancelled', cancelled_at = now(), cancel_reason = left(btrim(p_reason), 200)
   where id = p_item;
  insert into audit_logs (organization_id, branch_id, user_id, action, entity_type, entity_id, old_value, new_value)
  values (o.org_id, o.branch_id, o.profile_id, 'table_item_cancelled', 'table_order_items', p_item,
          jsonb_build_object('status', i.status, 'item', i.product_name, 'qty', i.quantity, 'price', i.unit_price),
          jsonb_build_object('reason', left(btrim(p_reason), 200)));
end;
$$;

create or replace function public.update_table_order(
  p_order uuid, p_table uuid default null, p_guests integer default null,
  p_customer_name text default null, p_bill_requested boolean default null
) returns void
language plpgsql security definer set search_path = public
as $$
declare o record; v_label text;
begin
  select * into o from public.table_order_for_update(p_order);
  if o.status not in ('open', 'bill_requested') then raise exception 'Esta comanda já foi encerrada.'; end if;
  if p_table is not null then
    select label into v_label from restaurant_tables where id = p_table and branch_id = o.branch_id and active;
    if v_label is null then raise exception 'Mesa não encontrada nesta filial.'; end if;
    if exists (select 1 from table_orders where table_id = p_table and status in ('open', 'bill_requested') and id <> p_order) then
      raise exception 'A mesa % já está ocupada.', v_label;
    end if;
    update table_orders set table_id = p_table, label = 'Mesa ' || v_label, updated_at = now() where id = p_order;
  end if;
  update table_orders set
    guests = coalesce(greatest(1, least(p_guests, 99)), guests),
    customer_name = case when p_customer_name is null then customer_name else nullif(btrim(p_customer_name), '') end,
    status = case when p_bill_requested is null then status when p_bill_requested then 'bill_requested' else 'open' end,
    updated_at = now()
  where id = p_order;
end;
$$;

create or replace function public.cancel_table_order(p_order uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public
as $$
declare o record; v_active integer;
begin
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Informe o motivo do cancelamento.'; end if;
  select * into o from public.table_order_for_update(p_order);
  if o.status not in ('open', 'bill_requested') then raise exception 'Esta comanda já foi encerrada.'; end if;
  select count(*) into v_active from table_order_items where order_id = p_order and status <> 'cancelled';
  if v_active > 0 then raise exception 'Cancele os itens lançados antes de cancelar a comanda.'; end if;
  update table_orders set status = 'cancelled', closed_at = now(), cancel_reason = left(btrim(p_reason), 200), updated_at = now()
   where id = p_order;
end;
$$;

-- Fecha a conta: vira venda no caixa aberto (senha do operador), com taxa de serviço como item.
create or replace function public.close_table_order(
  p_order uuid,
  p_session_id uuid,
  p_operator_employee_id uuid,
  p_operator_password text,
  p_payments jsonb,
  p_service_fee_pct numeric default 10,
  p_discount_amount numeric default 0,
  p_manager_authorization text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  o record; t record; v_items jsonb; v_subtotal numeric; v_fee numeric; v_total numeric;
  v_paid numeric := 0; v_pay jsonb; v_sale uuid; v_session_branch uuid; v_post uuid;
begin
  select * into o from public.table_order_for_update(p_order);
  if o.status not in ('open', 'bill_requested') then raise exception 'Esta comanda já foi encerrada.'; end if;
  select label, customer_name into t from table_orders where id = p_order;

  select branch_id, post_id into v_session_branch, v_post from cash_sessions
   where id = p_session_id and organization_id = o.org_id and status = 'open';
  if v_session_branch is null then raise exception 'Abra o caixa antes de fechar a conta.'; end if;
  if v_session_branch <> o.branch_id then raise exception 'O caixa escolhido é de outra filial.'; end if;

  if p_service_fee_pct is null or p_service_fee_pct < 0 or p_service_fee_pct > 20 then
    raise exception 'Taxa de serviço deve ficar entre 0%% e 20%%.';
  end if;

  select coalesce(sum(round(quantity * unit_price, 2)), 0),
         coalesce(jsonb_agg(jsonb_build_object(
           'product_id', product_id, 'variant_id', variant_id, 'product_name', product_name,
           'quantity', quantity, 'unit_price', unit_price, 'discount_amount', 0,
           'total_amount', round(quantity * unit_price, 2)) order by created_at), '[]'::jsonb)
    into v_subtotal, v_items
    from table_order_items where order_id = p_order and status <> 'cancelled';
  if jsonb_array_length(v_items) = 0 then raise exception 'A comanda não tem itens para cobrar.'; end if;

  v_fee := round(v_subtotal * p_service_fee_pct / 100, 2);
  if v_fee > 0 then
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'product_id', null, 'variant_id', null,
      'product_name', 'Taxa de serviço (' || replace(rtrim(rtrim(to_char(p_service_fee_pct, 'FM990.00'), '0'), '.'), '.', ',') || '%)',
      'quantity', 1, 'unit_price', v_fee, 'discount_amount', 0, 'total_amount', v_fee));
  end if;

  if coalesce(p_discount_amount, 0) < 0 or coalesce(p_discount_amount, 0) > v_subtotal + v_fee then
    raise exception 'Desconto inválido.';
  end if;
  v_total := v_subtotal + v_fee - coalesce(p_discount_amount, 0);

  for v_pay in select * from jsonb_array_elements(coalesce(p_payments, '[]'::jsonb)) loop
    v_paid := v_paid + coalesce((v_pay->>'amount')::numeric, 0) - coalesce((v_pay->>'change_amount')::numeric, 0);
  end loop;
  if abs(v_paid - v_total) > 0.009 then
    raise exception 'Os pagamentos (R$ %) não fecham com o total da conta (R$ %).',
      replace(to_char(v_paid, 'FM999999990.00'), '.', ','), replace(to_char(v_total, 'FM999999990.00'), '.', ',');
  end if;

  v_sale := public.pos_complete_sale(
    p_branch_id => o.branch_id, p_session_id => p_session_id, p_post_id => v_post,
    p_items => v_items, p_payments => p_payments,
    p_operator_employee_id => p_operator_employee_id, p_operator_password => p_operator_password,
    p_customer_id => null, p_customer_name => coalesce(t.customer_name, t.label),
    p_sale_mode => 'restaurant', p_manager_authorization => p_manager_authorization,
    p_discount_amount => coalesce(p_discount_amount, 0), p_notes => t.label);

  update table_orders set status = 'closed', closed_at = now(), sale_id = v_sale,
         service_fee_pct = p_service_fee_pct, updated_at = now()
   where id = p_order;
  -- O que ainda estava na cozinha sai da tela.
  update table_order_items set status = 'delivered', delivered_at = coalesce(delivered_at, now()),
         ready_at = coalesce(ready_at, now())
   where order_id = p_order and status in ('pending', 'preparing', 'ready');
  return v_sale;
end;
$$;

-- ---------------------------------------------------------------- permissões de execução
do $$
declare f text;
begin
  foreach f in array array[
    'restaurant_actor(uuid, text)', 'restaurant_item_station(uuid)', 'table_order_for_update(uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'save_restaurant_table(uuid, uuid, text, text, integer, integer)', 'archive_restaurant_table(uuid)',
    'open_table_order(uuid, uuid, text, integer, text)', 'add_table_order_items(uuid, jsonb)',
    'set_table_item_status(uuid, text)', 'cancel_table_item(uuid, text)',
    'update_table_order(uuid, uuid, integer, text, boolean)', 'cancel_table_order(uuid, text)',
    'close_table_order(uuid, uuid, uuid, text, jsonb, numeric, numeric, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- Tela da cozinha e mapa de mesas atualizam sozinhos.
do $$
begin
  begin execute 'alter publication supabase_realtime add table public.table_orders'; exception when others then null; end;
  begin execute 'alter publication supabase_realtime add table public.table_order_items'; exception when others then null; end;
end;
$$;

notify pgrst, 'reload schema';
