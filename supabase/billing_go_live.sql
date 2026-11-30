-- Liga a cobrança (2026-11-30).
--
-- Regra: 14 dias de teste grátis com tudo liberado; depois do vencimento, 24h de aviso
-- "vencido" + 24h de "último aviso" e então somente leitura até o pagamento ser aprovado.
-- Comprovante enviado adia o bloqueio por 72h. Os dados nunca são apagados.
--
-- Para desligar em emergência: update public.billing_settings set enforce = false where id;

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

update public.billing_settings set enforce = true, updated_at = now() where id;

notify pgrst, 'reload schema';
