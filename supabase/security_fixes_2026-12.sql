-- Correções da auditoria de segurança (2026-12-11).
-- Idempotente: pode rodar de novo no SQL Editor sem efeito colateral.
--
-- 1. update_current_user_profile: só owner/admin trocam a própria filial (antes qualquer usuário
--    se mudava de filial pela API e passava a ver/gerenciar outra loja).
-- 2. resolve_entrega_scope: deixa de ser chamável pela API (era aberta até sem login e revelava
--    organização/filial/perfil a partir de um e-mail ou nome). Continua usada pelos gatilhos.
-- 3. mark_invitation_accepted: só marca o convite do próprio e-mail de quem chama.
-- 4. Proprietário protegido: admin não rebaixa, desativa nem remove o owner, ninguém se promove a
--    owner sem ser owner, e nenhum perfil troca de organização ou de login pela API.
-- 5. audit_logs: o registro só pode ser gravado em nome de quem está logado (antes dava para
--    forjar entradas em nome de outro usuário).
-- 6. Senha do PDV: 5 erros seguidos bloqueiam o operador por 15 minutos.
-- 7. get_default_warehouse: não cria depósito em outra organização.
-- 8. org_entitlements: visitante sem login não consulta o plano de outras empresas.

-- ---------------------------------------------------------------- 1. filial do próprio perfil
create or replace function public.update_current_user_profile(
  p_name text,
  p_email text,
  p_branch_id uuid default null
)
returns public.user_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auth_user_id uuid := auth.uid();
  v_profile public.user_profiles%rowtype;
  v_previous jsonb;
  v_branch_org_id uuid;
  v_branch_id uuid;
  v_name text;
  v_email text;
begin
  if v_auth_user_id is null then
    raise exception 'Usuario autenticado nao encontrado.';
  end if;

  v_name := nullif(trim(p_name), '');
  v_email := lower(nullif(trim(p_email), ''));

  if v_name is null then
    raise exception 'Nome do usuario e obrigatorio.';
  end if;

  if v_email is null then
    raise exception 'Email do usuario e obrigatorio.';
  end if;

  select *
  into v_profile
  from public.user_profiles
  where auth_user_id = v_auth_user_id
    and active = true
  limit 1;

  if not found then
    raise exception 'Perfil do usuario nao encontrado.';
  end if;

  -- Filiais nunca se misturam: quem não é owner/admin fica na filial que o gestor definiu.
  if v_profile.role in ('owner', 'admin') then
    v_branch_id := p_branch_id;
  else
    v_branch_id := v_profile.branch_id;
  end if;

  if v_branch_id is not null and v_branch_id is distinct from v_profile.branch_id then
    select organization_id
    into v_branch_org_id
    from public.branches
    where id = v_branch_id
      and active = true;

    if v_branch_org_id is null or v_branch_org_id <> v_profile.organization_id then
      raise exception 'Filial invalida para este usuario.';
    end if;
  end if;

  v_previous := to_jsonb(v_profile);

  update public.user_profiles
  set
    name = v_name,
    email = v_email,
    branch_id = v_branch_id
  where id = v_profile.id
  returning * into v_profile;

  insert into public.audit_logs (
    organization_id, branch_id, user_id, action, entity_type, entity_id, old_value, new_value
  )
  values (
    v_profile.organization_id, v_profile.branch_id, v_profile.id,
    'current_user_profile_updated', 'user_profiles', v_profile.id, v_previous, to_jsonb(v_profile)
  );

  return v_profile;
end;
$$;

revoke all on function public.update_current_user_profile(text, text, uuid) from public, anon;
grant execute on function public.update_current_user_profile(text, text, uuid) to authenticated;

-- ---------------------------------------------------------------- 2. resolve_entrega_scope
revoke all on function public.resolve_entrega_scope(text, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 3. convite só do próprio e-mail
create or replace function public.mark_invitation_accepted(p_email text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_caller_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if v_caller_email = '' or v_email is distinct from v_caller_email then
    return false;
  end if;

  update public.invitations
  set status = 'accepted'
  where lower(email) = v_email
    and status = 'pending'
    and expires_at > now();

  return found;
end;
$$;

revoke all on function public.mark_invitation_accepted(text) from public, anon;
grant execute on function public.mark_invitation_accepted(text) to authenticated;

-- ---------------------------------------------------------------- 4. proteção do proprietário
create or replace function public.guard_user_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_role text;
begin
  -- SQL Editor, chave de serviço (Edge Functions) e administradores da plataforma passam direto.
  if auth.uid() is null
     or coalesce(auth.role(), '') = 'service_role'
     or public.is_platform_admin() then
    return coalesce(new, old);
  end if;

  v_caller_role := public.current_user_role();

  if tg_op = 'INSERT' then
    -- Sem perfil ainda = onboarding criando a própria empresa.
    if new.role = 'owner' and v_caller_role is not null and v_caller_role <> 'owner' then
      raise exception 'Somente o proprietario pode criar outro proprietario.';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.role = 'owner' and v_caller_role is distinct from 'owner' then
      raise exception 'O proprietario nao pode ser removido por outro usuario.';
    end if;
    return old;
  end if;

  if new.organization_id is distinct from old.organization_id
     or new.auth_user_id is distinct from old.auth_user_id then
    raise exception 'Nao e permitido mover o perfil para outra empresa ou outro login.';
  end if;

  if old.role = 'owner' and v_caller_role is distinct from 'owner'
     and (new.role is distinct from old.role
          or new.active is distinct from old.active
          or new.custom_permissions is distinct from old.custom_permissions
          or new.branch_id is distinct from old.branch_id) then
    raise exception 'Somente o proprietario pode alterar o acesso do proprietario.';
  end if;

  if new.role = 'owner' and old.role is distinct from 'owner' and v_caller_role is distinct from 'owner' then
    raise exception 'Somente o proprietario pode promover alguem a proprietario.';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_user_profile_changes() from public, anon, authenticated;

drop trigger if exists trg_guard_user_profile_changes on public.user_profiles;
create trigger trg_guard_user_profile_changes
before insert or update or delete on public.user_profiles
for each row execute function public.guard_user_profile_changes();

-- ---------------------------------------------------------------- 5. auditoria em nome próprio
revoke all on function public.current_user_profile_id() from public, anon;
grant execute on function public.current_user_profile_id() to authenticated;

drop policy if exists "Authenticated users can create audit logs for own organization" on public.audit_logs;
create policy "Authenticated users can create audit logs for own organization"
on public.audit_logs
for insert
to authenticated
with check (
  organization_id = public.current_organization_id()
  and user_id = public.current_user_profile_id()
);

-- ---------------------------------------------------------------- 6. bloqueio da senha do PDV
alter table public.employee_pos_credentials
  add column if not exists failed_attempts integer not null default 0,
  add column if not exists locked_until timestamptz;

create or replace function public.pos_set_operator_password(
  p_employee_id uuid,
  p_password    text,
  p_active      boolean default true
)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_org_id uuid;
  v_user_id uuid;
  v_role text;
  v_employee record;
begin
  v_org_id := current_organization_id();
  v_role := current_user_role();
  if v_org_id is null then raise exception 'Usuario sem organizacao.'; end if;
  if v_role not in ('owner','admin','branch_manager','supervisor') then
    raise exception 'Sem permissao para definir senha do PDV.';
  end if;
  if p_password is null or length(btrim(p_password)) < 4 then
    raise exception 'A senha do PDV deve ter pelo menos 4 caracteres.';
  end if;

  select id into v_user_id from user_profiles
    where auth_user_id = auth.uid() and organization_id = v_org_id;

  select id, organization_id, branch_id, active
    into v_employee
  from employees
  where id = p_employee_id and organization_id = v_org_id;

  if not found then raise exception 'Colaborador nao encontrado.'; end if;
  if not v_employee.active then raise exception 'Colaborador inativo nao pode acessar o PDV.'; end if;
  if not (
    public.is_org_admin()
    or v_employee.branch_id = public.current_branch_id()
    or public.can_manage_branch(v_employee.branch_id)
  ) then
    raise exception 'Sem permissao para esta filial.';
  end if;

  insert into employee_pos_credentials (
    employee_id, organization_id, pin_hash, active, updated_by, updated_at, failed_attempts, locked_until
  ) values (
    p_employee_id, v_org_id, crypt(p_password, gen_salt('bf')), p_active, v_user_id, now(), 0, null
  )
  on conflict (employee_id) do update set
    pin_hash = excluded.pin_hash,
    active = excluded.active,
    updated_by = excluded.updated_by,
    updated_at = now(),
    failed_attempts = 0,
    locked_until = null;

  insert into audit_logs (organization_id, branch_id, user_id, action, entity_type, entity_id, old_value, new_value)
  values (v_org_id, v_employee.branch_id, v_user_id, 'pos_operator_password_set', 'employees', p_employee_id, null,
    jsonb_build_object('employee_id', p_employee_id, 'active', p_active));
end; $$;

-- Senha errada não levanta erro (o erro desfaria a contagem de tentativas): devolve zero linhas e o
-- app mostra "Senha do PDV invalida". Na 5ª tentativa errada o operador fica bloqueado 15 minutos.
create or replace function public.pos_verify_operator(
  p_session_id   uuid,
  p_employee_id  uuid,
  p_password     text
)
returns table(employee_id uuid, employee_name text)
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_org_id uuid;
  v_user_id uuid;
  v_session record;
  v_employee record;
  v_attempts integer;
begin
  v_org_id := current_organization_id();
  if v_org_id is null then raise exception 'Usuario sem organizacao.'; end if;

  select id into v_user_id from user_profiles
    where auth_user_id = auth.uid() and organization_id = v_org_id;

  select cs.id, cs.branch_id, cs.employee_id, cs.status
    into v_session
  from cash_sessions cs
  where cs.id = p_session_id and cs.organization_id = v_org_id;

  if not found or v_session.status <> 'open' then
    raise exception 'Caixa nao encontrado ou encerrado.';
  end if;
  if v_session.employee_id is null then
    raise exception 'Este caixa nao possui operador vinculado.';
  end if;
  if v_session.employee_id <> p_employee_id then
    raise exception 'Este caixa pertence a outro operador.';
  end if;

  select e.id, e.name, e.branch_id, e.active, c.pin_hash, c.active as credential_active, c.locked_until
    into v_employee
  from employees e
  left join employee_pos_credentials c on c.employee_id = e.id
  where e.id = p_employee_id and e.organization_id = v_org_id;

  if not found or not v_employee.active or v_employee.branch_id <> v_session.branch_id then
    raise exception 'Operador invalido para este caixa.';
  end if;
  if v_employee.pin_hash is null or not coalesce(v_employee.credential_active, false) then
    raise exception 'Operador sem senha de PDV configurada.';
  end if;
  if v_employee.locked_until is not null and v_employee.locked_until > now() then
    raise exception 'Senha do PDV bloqueada por excesso de tentativas. Tente de novo em % minuto(s) ou peca ao gestor para redefinir.',
      greatest(1, ceil(extract(epoch from (v_employee.locked_until - now())) / 60)::integer);
  end if;

  if crypt(coalesce(p_password, ''), v_employee.pin_hash) <> v_employee.pin_hash then
    update employee_pos_credentials
    set failed_attempts = failed_attempts + 1,
        locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else null end
    where employee_pos_credentials.employee_id = p_employee_id
    returning failed_attempts into v_attempts;

    if v_attempts >= 5 then
      update employee_pos_credentials set failed_attempts = 0
      where employee_pos_credentials.employee_id = p_employee_id;
      insert into audit_logs (organization_id, branch_id, user_id, action, entity_type, entity_id, old_value, new_value)
      values (v_org_id, v_session.branch_id, v_user_id, 'pos_operator_locked', 'cash_sessions', p_session_id, null,
        jsonb_build_object('employee_id', p_employee_id));
    end if;
    return;
  end if;

  update employee_pos_credentials
  set failed_attempts = 0, locked_until = null
  where employee_pos_credentials.employee_id = p_employee_id
    and (failed_attempts <> 0 or locked_until is not null);

  insert into audit_logs (organization_id, branch_id, user_id, action, entity_type, entity_id, old_value, new_value)
  values (v_org_id, v_session.branch_id, v_user_id, 'pos_operator_unlocked', 'cash_sessions', p_session_id, null,
    jsonb_build_object('employee_id', p_employee_id));

  return query select v_employee.id::uuid, v_employee.name::text;
end; $$;

revoke all on function public.pos_set_operator_password(uuid, text, boolean) from public, anon;
revoke all on function public.pos_verify_operator(uuid, uuid, text) from public, anon;
grant execute on function public.pos_set_operator_password(uuid, text, boolean) to authenticated;
grant execute on function public.pos_verify_operator(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------- 7. depósito padrão só da própria empresa
create or replace function public.get_default_warehouse(p_org uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if auth.uid() is not null
     and coalesce(auth.role(), '') <> 'service_role'
     and p_org is distinct from public.current_organization_id()
     and not public.is_platform_admin() then
    raise exception 'Acesso negado.';
  end if;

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
$$;

revoke all on function public.get_default_warehouse(uuid) from public, anon;
grant execute on function public.get_default_warehouse(uuid) to authenticated;

-- ---------------------------------------------------------------- 8. plano de outras empresas
-- has_module/org_is_writable continuam liberadas (são usadas dentro das políticas RLS e só devolvem
-- verdadeiro/falso); org_entitlements devolve o plano inteiro e não precisa ficar aberta a visitantes.
do $$
begin
  if exists (select 1 from pg_proc where proname = 'org_entitlements' and pronamespace = 'public'::regnamespace) then
    execute 'revoke execute on function public.org_entitlements(uuid) from public, anon';
    execute 'grant execute on function public.org_entitlements(uuid) to authenticated';
  end if;
end $$;

notify pgrst, 'reload schema';
