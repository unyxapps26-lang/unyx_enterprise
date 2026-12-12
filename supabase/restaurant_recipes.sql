-- Fichas técnicas (plano IMO, seção 6.6): o prato vendido consome ingredientes conforme a receita.
-- - recipes / recipe_items: receita atual de cada prato (rendimento, ingredientes, perda %).
-- - recipe_versions: histórico de cada alteração (controle de alterações nas receitas).
-- - Venda de prato com ficha dá baixa nos ingredientes (movimento 'out', ref_type 'sale_recipe').
-- - recipe_consumption: consumo previsto (fichas) x real (perdas e acertos de inventário).
-- - recipe_cmv: faturamento, CMV teórico e margem por prato no período.
-- Gravação só pelas funções (security definer); leitura pela RLS. Idempotente.

-- ---------------------------------------------------------------- tabelas
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  yield_portions numeric(12,3) not null default 1 check (yield_portions > 0),
  instructions text,
  version integer not null default 1,
  active boolean not null default true,
  updated_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id)
);
create index if not exists recipes_org_idx on public.recipes (organization_id);

create table if not exists public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  ingredient_id uuid not null references public.products(id) on delete restrict,
  quantity numeric(14,4) not null check (quantity > 0),
  waste_pct numeric(5,2) not null default 0 check (waste_pct >= 0 and waste_pct <= 90),
  sort integer not null default 0,
  unique (recipe_id, ingredient_id)
);
create index if not exists recipe_items_recipe_idx on public.recipe_items (recipe_id);
create index if not exists recipe_items_ingredient_idx on public.recipe_items (ingredient_id);

create table if not exists public.recipe_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  version integer not null,
  yield_portions numeric(12,3) not null,
  instructions text,
  items jsonb not null,
  note text,
  changed_by uuid references public.user_profiles(id) on delete set null,
  changed_by_name text,
  changed_at timestamptz not null default now(),
  unique (recipe_id, version)
);

alter table public.recipes enable row level security;
alter table public.recipe_items enable row level security;
alter table public.recipe_versions enable row level security;

-- Leitura: quem cuida de produtos ou da produção (cozinha). Escrita: só pelas funções abaixo.
do $$
declare t text;
begin
  foreach t in array array['recipes', 'recipe_items', 'recipe_versions'] loop
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated
                    using (organization_id = public.current_organization_id()
                           and (public.has_permission(''pos_products'') or public.has_permission(''production_orders'')))',
                   t || '_read', t);
    execute format('drop policy if exists billing_module_guard on public.%I', t);
    execute format('create policy billing_module_guard on public.%I as restrictive for all to authenticated
                    using (public.has_module(organization_id, %L))', t, 'unyx_pos');
  end loop;
end;
$$;

-- ---------------------------------------------------------------- gravar / excluir
create or replace function public.save_recipe(
  p_product uuid,
  p_yield numeric,
  p_instructions text,
  p_items jsonb,
  p_note text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_organization_id();
  v_profile uuid := public.current_profile_id();
  v_recipe public.recipes;
  v_item jsonb;
  v_ingredient uuid;
  v_qty numeric;
  v_waste numeric;
  v_seen uuid[] := '{}';
  v_sort integer := 0;
  v_snapshot jsonb;
  v_name text;
begin
  if v_org is null or not public.has_permission('pos_products') then
    raise exception 'Sem permissão para editar fichas técnicas.';
  end if;
  if not public.org_is_writable(v_org) or not public.has_module(v_org, 'unyx_pos') then
    raise exception 'Seu plano não permite alterar fichas técnicas agora.';
  end if;
  if not exists (select 1 from public.products where id = p_product and organization_id = v_org) then
    raise exception 'Prato não encontrado.';
  end if;
  if p_yield is null or p_yield <= 0 then raise exception 'Informe o rendimento (porções que a receita rende).'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Inclua ao menos um ingrediente.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_ingredient := nullif(v_item->>'ingredient_id', '')::uuid;
    v_qty := (v_item->>'quantity')::numeric;
    v_waste := coalesce((v_item->>'waste_pct')::numeric, 0);
    if v_ingredient is null then raise exception 'Escolha o ingrediente de cada linha.'; end if;
    if v_ingredient = p_product then raise exception 'O prato não pode ser ingrediente dele mesmo.'; end if;
    if v_ingredient = any(v_seen) then raise exception 'Ingrediente repetido na ficha.'; end if;
    if not exists (select 1 from public.products where id = v_ingredient and organization_id = v_org) then
      raise exception 'Ingrediente não encontrado.';
    end if;
    if exists (select 1 from public.recipes where product_id = v_ingredient and active) then
      select name into v_name from public.products where id = v_ingredient;
      raise exception '"%" tem ficha técnica própria e não pode ser usado como ingrediente.', v_name;
    end if;
    if v_qty is null or v_qty <= 0 then raise exception 'A quantidade de cada ingrediente deve ser maior que zero.'; end if;
    if v_waste < 0 or v_waste > 90 then raise exception 'A perda deve ficar entre 0 e 90%%.'; end if;
    v_seen := v_seen || v_ingredient;
  end loop;

  -- Um prato com ficha não pode ser ingrediente de outra ficha.
  if exists (select 1 from public.recipe_items ri join public.recipes r on r.id = ri.recipe_id
             where ri.ingredient_id = p_product and r.product_id <> p_product and r.organization_id = v_org) then
    raise exception 'Este produto já é ingrediente de outra ficha técnica.';
  end if;

  select * into v_recipe from public.recipes where product_id = p_product and organization_id = v_org for update;
  if v_recipe.id is null then
    insert into public.recipes (organization_id, product_id, yield_portions, instructions, version, updated_by)
    values (v_org, p_product, p_yield, nullif(btrim(p_instructions), ''), 1, v_profile)
    returning * into v_recipe;
  else
    update public.recipes
       set yield_portions = p_yield, instructions = nullif(btrim(p_instructions), ''), version = version + 1,
           active = true, updated_by = v_profile, updated_at = now()
     where id = v_recipe.id
    returning * into v_recipe;
  end if;

  delete from public.recipe_items where recipe_id = v_recipe.id;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_sort := v_sort + 10;
    insert into public.recipe_items (organization_id, recipe_id, ingredient_id, quantity, waste_pct, sort)
    values (v_org, v_recipe.id, (v_item->>'ingredient_id')::uuid, (v_item->>'quantity')::numeric,
            coalesce((v_item->>'waste_pct')::numeric, 0), v_sort);
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object(
           'ingredient_id', ri.ingredient_id, 'name', p.name, 'unit', p.unit,
           'quantity', ri.quantity, 'waste_pct', ri.waste_pct, 'unit_cost', p.cost_price) order by ri.sort), '[]'::jsonb)
    into v_snapshot
    from public.recipe_items ri join public.products p on p.id = ri.ingredient_id
   where ri.recipe_id = v_recipe.id;

  insert into public.recipe_versions (organization_id, recipe_id, version, yield_portions, instructions, items, note,
                                      changed_by, changed_by_name)
  values (v_org, v_recipe.id, v_recipe.version, v_recipe.yield_portions, v_recipe.instructions, v_snapshot,
          nullif(btrim(p_note), ''), v_profile, (select name from public.user_profiles where id = v_profile));

  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, new_value)
  values (v_org, v_profile, 'recipe_saved', 'recipes', v_recipe.id,
          jsonb_build_object('product', (select name from public.products where id = p_product),
                             'version', v_recipe.version, 'note', nullif(btrim(p_note), '')));

  return v_recipe.id;
end;
$$;

create or replace function public.delete_recipe(p_product uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_organization_id();
  v_id uuid;
begin
  if v_org is null or not public.has_permission('pos_products') then
    raise exception 'Sem permissão para editar fichas técnicas.';
  end if;
  if not public.org_is_writable(v_org) then raise exception 'Seu plano não permite alterar fichas técnicas agora.'; end if;
  delete from public.recipes where product_id = p_product and organization_id = v_org returning id into v_id;
  if v_id is null then raise exception 'Ficha técnica não encontrada.'; end if;
  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, new_value)
  values (v_org, public.current_profile_id(), 'recipe_deleted', 'recipes', v_id,
          jsonb_build_object('product', (select name from public.products where id = p_product)));
end;
$$;

revoke all on function public.save_recipe(uuid, numeric, text, jsonb, text) from public, anon;
revoke all on function public.delete_recipe(uuid) from public, anon;
grant execute on function public.save_recipe(uuid, numeric, text, jsonb, text) to authenticated;
grant execute on function public.delete_recipe(uuid) to authenticated;

-- ---------------------------------------------------------------- baixa na venda
-- Cada item vendido com ficha dá baixa nos ingredientes controlados em estoque:
-- quantidade vendida x quantidade da receita x (1 + perda) / rendimento.
create or replace function public.consume_recipe_on_sale()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_wh uuid;
  v_qty numeric;
  v_prev text;
begin
  if new.product_id is null or coalesce(new.quantity, 0) <= 0 then return new; end if;
  if not exists (select 1 from public.recipes where product_id = new.product_id and active) then return new; end if;

  v_prev := coalesce(current_setting('unyx.skip_stock_log', true), '');
  v_wh := public.get_default_warehouse(new.organization_id);

  for r in
    select ri.ingredient_id, ri.quantity, ri.waste_pct, rc.yield_portions, p.cost_price
      from public.recipes rc
      join public.recipe_items ri on ri.recipe_id = rc.id
      join public.products p on p.id = ri.ingredient_id
     where rc.product_id = new.product_id and rc.organization_id = new.organization_id and rc.active
       and coalesce(p.track_inventory, true)
  loop
    v_qty := round(new.quantity * r.quantity * (1 + r.waste_pct / 100) / r.yield_portions, 4);
    if v_qty <= 0 then continue; end if;
    perform set_config('unyx.skip_stock_log', '1', true);
    update public.products
       set stock_quantity = greatest(0, stock_quantity - v_qty), updated_at = now()
     where id = r.ingredient_id;
    perform set_config('unyx.skip_stock_log', v_prev, true);
    insert into public.stock_movements
      (organization_id, product_id, warehouse_id, kind, quantity, unit_cost, reason, ref_type, ref_id)
    values (new.organization_id, r.ingredient_id, v_wh, 'out', -v_qty, r.cost_price,
            left('Consumo pela ficha técnica: ' || coalesce(new.product_name, ''), 200), 'sale_recipe', new.sale_id);
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_consume_recipe_on_sale on public.sale_items;
create trigger trg_consume_recipe_on_sale
after insert on public.sale_items
for each row execute function public.consume_recipe_on_sale();

-- Venda cancelada devolve os ingredientes baixados por ela.
create or replace function public.restore_recipe_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  m record;
  v_prev text;
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' then return new; end if;
  v_prev := coalesce(current_setting('unyx.skip_stock_log', true), '');
  for m in
    select product_id, warehouse_id, sum(quantity) as qty, max(unit_cost) as unit_cost
      from public.stock_movements
     where ref_type = 'sale_recipe' and ref_id = new.id and organization_id = new.organization_id
     group by product_id, warehouse_id
  loop
    if m.qty >= 0 then continue; end if;
    perform set_config('unyx.skip_stock_log', '1', true);
    update public.products set stock_quantity = stock_quantity - m.qty, updated_at = now() where id = m.product_id;
    perform set_config('unyx.skip_stock_log', v_prev, true);
    insert into public.stock_movements
      (organization_id, product_id, warehouse_id, kind, quantity, unit_cost, reason, ref_type, ref_id)
    values (new.organization_id, m.product_id, m.warehouse_id, 'return', -m.qty, m.unit_cost,
            'Venda cancelada: ingredientes devolvidos', 'sale_recipe_cancel', new.id);
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_restore_recipe_on_cancel on public.sales;
create trigger trg_restore_recipe_on_cancel
after update of status on public.sales
for each row execute function public.restore_recipe_on_cancel();

-- ---------------------------------------------------------------- relatórios
-- Custo atual da porção de cada prato com ficha (custo dos ingredientes x perda / rendimento).
create or replace function public.recipe_portion_costs()
returns table (product_id uuid, cost_per_portion numeric, missing_costs integer)
language sql
stable
security invoker
set search_path = public
as $$
  select rc.product_id,
         round(sum(ri.quantity * (1 + ri.waste_pct / 100) * coalesce(p.cost_price, 0)) / rc.yield_portions, 4),
         count(*) filter (where coalesce(p.cost_price, 0) <= 0)::integer
    from public.recipes rc
    join public.recipe_items ri on ri.recipe_id = rc.id
    join public.products p on p.id = ri.ingredient_id
   where rc.organization_id = public.current_organization_id() and rc.active
   group by rc.product_id, rc.yield_portions;
$$;

-- Consumo previsto x real por ingrediente no período.
-- previsto = baixas pelas fichas; perdas = saídas manuais (descarte, quebra, consumo interno);
-- inventario = acertos de contagem (negativo = faltou). real = previsto + perdas + falta no inventário.
create or replace function public.recipe_consumption(p_from date, p_to date)
returns table (
  product_id uuid,
  product_name text,
  unit text,
  unit_cost numeric,
  planned numeric,
  losses numeric,
  inventory_gap numeric,
  actual numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with ingredients as (
    select distinct ri.ingredient_id as id
      from public.recipe_items ri
     where ri.organization_id = public.current_organization_id()
  ),
  moves as (
    select m.product_id,
           sum(-m.quantity) filter (where m.ref_type = 'sale_recipe') as planned_raw,
           sum(-m.quantity) filter (where m.ref_type = 'sale_recipe_cancel') as cancelled,
           sum(-m.quantity) filter (where m.kind = 'out' and m.ref_type is distinct from 'sale_recipe') as losses,
           sum(-m.quantity) filter (where m.kind in ('adjust', 'inventory')) as gap
      from public.stock_movements m
      join ingredients i on i.id = m.product_id
     where m.organization_id = public.current_organization_id()
       and m.created_at >= p_from::timestamptz
       and m.created_at < (p_to + 1)::timestamptz
     group by m.product_id
  )
  select p.id, p.name, p.unit, p.cost_price,
         round(coalesce(mv.planned_raw, 0) + coalesce(mv.cancelled, 0), 4) as planned,
         round(coalesce(mv.losses, 0), 4) as losses,
         round(coalesce(mv.gap, 0), 4) as inventory_gap,
         round(coalesce(mv.planned_raw, 0) + coalesce(mv.cancelled, 0) + coalesce(mv.losses, 0)
               + greatest(coalesce(mv.gap, 0), 0), 4) as actual
    from ingredients i
    join public.products p on p.id = i.id
    left join moves mv on mv.product_id = i.id
   order by p.name;
$$;

-- Faturamento, CMV teórico e margem por prato no período (vendas concluídas).
create or replace function public.recipe_cmv(p_from date, p_to date, p_branch uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with costs as (select * from public.recipe_portion_costs()),
  sold as (
    select si.product_id, max(si.product_name) as name,
           sum(si.quantity) as qty, sum(si.total_amount) as revenue
      from public.sale_items si
      join public.sales s on s.id = si.sale_id
     where s.organization_id = public.current_organization_id()
       and s.status = 'completed'
       and (p_branch is null or s.branch_id = p_branch)
       and s.sold_at >= p_from::timestamptz and s.sold_at < (p_to + 1)::timestamptz
     group by si.product_id
  ),
  dishes as (
    select sd.product_id, sd.name, sd.qty, sd.revenue, c.cost_per_portion,
           round(sd.qty * c.cost_per_portion, 2) as cost
      from sold sd join costs c on c.product_id = sd.product_id
  )
  select jsonb_build_object(
    'revenue', coalesce((select sum(revenue) from sold), 0),
    'recipe_revenue', coalesce((select sum(revenue) from dishes), 0),
    'theoretical_cost', coalesce((select sum(cost) from dishes), 0),
    'orders', (select count(*) from public.sales s
                where s.organization_id = public.current_organization_id() and s.status = 'completed'
                  and (p_branch is null or s.branch_id = p_branch)
                  and s.sold_at >= p_from::timestamptz and s.sold_at < (p_to + 1)::timestamptz),
    'dishes', coalesce((select jsonb_agg(jsonb_build_object(
                  'product_id', product_id, 'name', name, 'qty', qty, 'revenue', revenue,
                  'cost_per_portion', cost_per_portion, 'cost', cost) order by revenue desc) from dishes), '[]'::jsonb)
  );
$$;

grant execute on function public.recipe_portion_costs() to authenticated;
grant execute on function public.recipe_consumption(date, date) to authenticated;
grant execute on function public.recipe_cmv(date, date, uuid) to authenticated;
