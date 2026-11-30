-- Ciclo do teste grátis (2026-11-30)
--
-- 1. Teste grátis só uma vez: quem já usou (mesma conta do dono, mesmo e-mail ou mesmo
--    CNPJ/CPF) começa uma empresa nova SEM teste (já em somente leitura até pagar).
-- 2. Quem não aderiu a um plano tem 14 dias depois do fim do teste; depois a empresa é
--    excluída por uma rotina diária (pg_cron). Nunca exclui: quem tem pagamento aprovado,
--    comprovante aguardando conferência, plano de transição, ou com a cobrança desligada.
--
-- Seguro rodar mais de uma vez. Depende de billing_go_live.sql.

-- ---------------------------------------------------------------- registro de quem já testou
create table if not exists public.trial_registry (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('auth_user', 'email', 'document')),
  value text not null,
  organization_id uuid,             -- sem FK: o registro sobrevive à exclusão da empresa
  organization_name text,
  created_at timestamptz not null default now(),
  unique (kind, value)
);
alter table public.trial_registry enable row level security;

create table if not exists public.deleted_organizations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  name text,
  document text,
  owner_email text,
  plan text,
  trial_ended_at timestamptz,
  reason text not null,
  deleted_at timestamptz not null default now()
);
alter table public.deleted_organizations enable row level security;
drop policy if exists "deleted_organizations_admin_read" on public.deleted_organizations;
create policy "deleted_organizations_admin_read" on public.deleted_organizations
  for select to authenticated using (public.is_platform_admin());

-- E-mail normalizado: minúsculas, sem "+etiqueta" e, no Gmail, sem pontos.
create or replace function public.normalize_trial_email(p_email text)
returns text
language sql
immutable
as $$
  select case
    when p_email is null or position('@' in p_email) = 0 then null
    when lower(split_part(trim(p_email), '@', 2)) in ('gmail.com', 'googlemail.com')
      then replace(split_part(lower(split_part(trim(p_email), '@', 1)), '+', 1), '.', '') || '@gmail.com'
    else split_part(lower(split_part(trim(p_email), '@', 1)), '+', 1) || '@' || lower(split_part(trim(p_email), '@', 2))
  end
$$;

-- Identidades de uma empresa: conta e e-mail do dono, documento (só dígitos).
create or replace function public.trial_identities(p_org uuid)
returns table(kind text, value text)
language sql
stable
security definer
set search_path = public
as $$
  select 'auth_user'::text, up.auth_user_id::text
  from public.user_profiles up
  where up.organization_id = p_org and up.role = 'owner' and up.auth_user_id is not null
  union
  select 'email'::text, public.normalize_trial_email(up.email)
  from public.user_profiles up
  where up.organization_id = p_org and up.role = 'owner' and public.normalize_trial_email(up.email) is not null
  union
  select 'document'::text, regexp_replace(o.document, '\D', '', 'g')
  from public.organizations o
  where o.id = p_org and length(regexp_replace(coalesce(o.document, ''), '\D', '', 'g')) >= 11
$$;

create or replace function public.trial_already_used(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.trial_identities(p_org) i
    join public.trial_registry r on r.kind = i.kind and r.value = i.value
    where r.organization_id is distinct from p_org
  )
$$;

create or replace function public.register_trial_identities(p_org uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.trial_registry (kind, value, organization_id, organization_name)
  select i.kind, i.value, p_org, (select o.name from public.organizations o where o.id = p_org)
  from public.trial_identities(p_org) i
  on conflict (kind, value) do nothing
$$;

-- ---------------------------------------------------------------- gatilhos
-- Assinatura nova em teste: se o dono/e-mail/documento já testou, começa sem teste.
create or replace function public.subscriptions_trial_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'trial' and public.trial_already_used(new.organization_id) then
    new.trial_ends_at := now() - interval '48 hours';
    insert into public.audit_logs (organization_id, action, entity_type, new_value)
    values (new.organization_id, 'trial_denied_already_used', 'subscriptions',
            jsonb_build_object('reason', 'Teste grátis já utilizado por este dono, e-mail ou documento.'));
  end if;
  return new;
end;
$$;

create or replace function public.subscriptions_trial_register()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'trial' then
    perform public.register_trial_identities(new.organization_id);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_subscriptions_trial_guard on public.subscriptions;
create trigger trg_subscriptions_trial_guard before insert on public.subscriptions
  for each row execute function public.subscriptions_trial_guard();

drop trigger if exists trg_subscriptions_trial_register on public.subscriptions;
create trigger trg_subscriptions_trial_register after insert on public.subscriptions
  for each row execute function public.subscriptions_trial_register();

-- Documento informado depois (Configurações): se já testou em outra empresa, encerra o teste atual.
create or replace function public.organizations_document_trial_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.trial_already_used(new.id) then
    update public.subscriptions
    set trial_ends_at = now() - interval '48 hours', updated_at = now()
    where organization_id = new.id and status = 'trial'
      and (trial_ends_at is null or trial_ends_at > now() - interval '48 hours');
    if found then
      insert into public.audit_logs (organization_id, action, entity_type, new_value)
      values (new.id, 'trial_denied_already_used', 'organizations',
              jsonb_build_object('reason', 'Documento já utilizado em outro teste grátis.'));
    end if;
  end if;
  if exists (select 1 from public.subscriptions s where s.organization_id = new.id and s.status = 'trial') then
    perform public.register_trial_identities(new.id);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_organizations_document_trial on public.organizations;
create trigger trg_organizations_document_trial after update of document on public.organizations
  for each row when (old.document is distinct from new.document)
  execute function public.organizations_document_trial_check();

-- Todas as empresas atuais já usaram o teste.
select public.register_trial_identities(o.id) from public.organizations o;

-- ---------------------------------------------------------------- aviso de exclusão no app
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
  v_trial_active boolean;
  v_effective_plan public.subscription_plan;
  v_delete_at timestamptz;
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

  -- Teste grátis válido: tudo liberado (módulos e limites do Enterprise), igual a enforce_plan_limit.
  v_trial_active := v_sub.status = 'trial' and (v_sub.trial_ends_at is null or v_sub.trial_ends_at > now());
  v_effective_plan := case when v_trial_active then 'enterprise'::public.subscription_plan else v_sub.plan end;

  select * into v_plan from public.plans where plan = v_effective_plan;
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

  -- Teste que nunca virou assinatura: excluída 14 dias depois do fim do teste.
  if v_sub.status = 'trial' and v_sub.trial_ends_at is not null and not v_legacy
     and not exists (select 1 from public.payment_requests pr
                     where pr.organization_id = v_org and pr.status = 'approved') then
    v_delete_at := v_sub.trial_ends_at + interval '14 days';
  end if;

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
  left join public.plan_modules pm on pm.plan = v_effective_plan and pm.module_key = m.key
  left join public.organization_modules om on om.organization_id = v_org and om.module_id = m.id
  where m.active;

  return jsonb_build_object(
    'plan', v_sub.plan,
    'trial_active', v_trial_active,
    'delete_at', v_delete_at,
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

-- ---------------------------------------------------------------- exclusão diária
create or replace function public.purge_expired_trial_organizations(p_dry_run boolean default false)
returns table(organization_id uuid, name text, trial_ended_at timestamptz, deleted boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  -- Trava de segurança: com a cobrança desligada nada é excluído.
  if not public.billing_enforced() then
    return;
  end if;

  for r in
    select o.id, o.name as org_name, o.document, s.plan::text as plan, s.trial_ends_at,
           (select up.email from public.user_profiles up
             where up.organization_id = o.id and up.role = 'owner' order by up.created_at limit 1) as owner_email
    from public.organizations o
    join public.subscriptions s on s.organization_id = o.id
    where s.status = 'trial'
      and s.trial_ends_at is not null
      and s.trial_ends_at < now() - interval '14 days'
      and (s.legacy_until is null or s.legacy_until < now())
      and not exists (select 1 from public.payment_requests pr
                      where pr.organization_id = o.id and pr.status in ('approved', 'proof_sent'))
  loop
    organization_id := r.id;
    name := r.org_name;
    trial_ended_at := r.trial_ends_at;
    deleted := not p_dry_run;

    if not p_dry_run then
      insert into public.deleted_organizations
        (organization_id, name, document, owner_email, plan, trial_ended_at, reason)
      values (r.id, r.org_name, r.document, r.owner_email, r.plan, r.trial_ends_at,
              'Teste grátis encerrado há mais de 14 dias sem adesão a um plano.');

      -- Relações com RESTRICT entre tabelas da empresa: apaga antes da cascata.
      delete from public.receivable_payments rp where rp.organization_id = r.id;
      delete from public.receivables rc where rc.organization_id = r.id;
      delete from public.purchase_order_items poi where poi.organization_id = r.id;
      delete from public.payables pb where pb.organization_id = r.id;
      delete from public.purchase_orders po where po.organization_id = r.id;
      delete from public.stock_movements sm where sm.organization_id = r.id;

      delete from public.organizations o where o.id = r.id;
    end if;

    return next;
  end loop;
end;
$$;

revoke all on function public.purge_expired_trial_organizations(boolean) from public, anon, authenticated;
revoke all on function public.trial_identities(uuid) from public, anon, authenticated;
revoke all on function public.trial_already_used(uuid) from public, anon, authenticated;
revoke all on function public.register_trial_identities(uuid) from public, anon, authenticated;

-- Admin vê o histórico de exclusões.
create or replace function public.admin_list_deleted_organizations()
returns setof public.deleted_organizations
language sql
stable
security definer
set search_path = public
as $$
  select * from public.deleted_organizations where public.is_platform_admin() order by deleted_at desc limit 200
$$;
revoke all on function public.admin_list_deleted_organizations() from public, anon;
grant execute on function public.admin_list_deleted_organizations() to authenticated;

-- ---------------------------------------------------------------- agendamento (todo dia 06:00 UTC = 03:00 Brasília)
create extension if not exists pg_cron;
select cron.unschedule(j.jobid) from cron.job j where j.jobname = 'purge-expired-trials';
select cron.schedule('purge-expired-trials', '0 6 * * *', 'select public.purge_expired_trial_organizations()');

notify pgrst, 'reload schema';
