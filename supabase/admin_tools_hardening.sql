-- Ferramentas do Admin da plataforma: estender teste e liberar módulo para uma empresa.
--
-- As versões de novembro não conferiam quem chamava (por isso só o service_role podia
-- executá-las). Aqui elas passam a exigir is_platform_admin() e ficam disponíveis para a
-- tela /app/platform. Seguro rodar mais de uma vez.

create or replace function public.admin_extend_trial(p_org uuid, p_days integer, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Acesso negado.';
  end if;
  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception 'Informe de 1 a 365 dias.';
  end if;

  update public.subscriptions
  set status = 'trial',
      trial_ends_at = greatest(coalesce(trial_ends_at, now()), now()) + make_interval(days => p_days),
      updated_at = now()
  where organization_id = p_org;
  if not found then raise exception 'Empresa sem assinatura.'; end if;

  insert into public.audit_logs (organization_id, action, entity_type, new_value)
  values (p_org, 'admin_trial_extended', 'subscriptions',
          jsonb_build_object('days', p_days, 'note', p_note, 'by', auth.uid()));
end;
$$;

create or replace function public.admin_set_module_grant(p_org uuid, p_module_key text, p_granted boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_module uuid;
begin
  if not public.is_platform_admin() and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Acesso negado.';
  end if;

  select id into v_module from public.modules where key = p_module_key;
  if v_module is null then raise exception 'Modulo % nao existe.', p_module_key; end if;

  insert into public.organization_modules (organization_id, module_id, enabled, granted)
  values (p_org, v_module, true, p_granted)
  on conflict (organization_id, module_id) do update set granted = excluded.granted;

  insert into public.audit_logs (organization_id, action, entity_type, entity_id, new_value)
  values (p_org, 'admin_module_grant', 'organization_modules', v_module,
          jsonb_build_object('module', p_module_key, 'granted', p_granted, 'note', p_note, 'by', auth.uid()));
end;
$$;

-- Módulos liberados manualmente de cada empresa, para a tela do admin.
create or replace function public.admin_list_module_grants(p_org uuid)
returns table(module_key text, granted boolean)
language sql
stable
security definer
set search_path = public
as $$
  select m.key, coalesce(om.granted, false)
  from public.modules m
  left join public.organization_modules om on om.module_id = m.id and om.organization_id = p_org
  where m.active and public.is_platform_admin()
  order by m.key;
$$;

revoke all on function public.admin_extend_trial(uuid, integer, text) from public, anon;
revoke all on function public.admin_set_module_grant(uuid, text, boolean, text) from public, anon;
revoke all on function public.admin_list_module_grants(uuid) from public, anon;
grant execute on function public.admin_extend_trial(uuid, integer, text) to authenticated;
grant execute on function public.admin_set_module_grant(uuid, text, boolean, text) to authenticated;
grant execute on function public.admin_list_module_grants(uuid) to authenticated;

notify pgrst, 'reload schema';
