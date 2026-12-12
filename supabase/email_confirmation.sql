-- Confirmação de e-mail obrigatória (mailer_autoconfirm = false, 2026-12-12).
-- O convite pendente só vira acesso à empresa depois que o dono do e-mail confirma o endereço:
-- quem cria conta com o e-mail de outra pessoa não herda o convite dela.
-- Contas de fiscal (staff-admin) já nascem confirmadas (email_confirm: true). Idempotente.

create or replace function public.link_pending_invitation(p_user_id uuid, p_email text, p_meta jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite record;
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(p_meta->>'full_name'), ''),
    nullif(trim(p_meta->>'name'), ''),
    split_part(p_email, '@', 1)
  );

  select organization_id, role, branch_id
    into v_invite
    from public.invitations
   where lower(email) = lower(p_email)
     and status = 'pending'
     and expires_at > now()
   order by created_at desc
   limit 1;

  if not found then return; end if;

  insert into public.user_profiles (auth_user_id, organization_id, name, email, role, branch_id, active)
  values (p_user_id, v_invite.organization_id, v_name, p_email, v_invite.role, v_invite.branch_id, true)
  on conflict (auth_user_id) do nothing;

  update public.invitations
     set status = 'accepted'
   where lower(email) = lower(p_email)
     and status = 'pending';
end;
$$;

revoke all on function public.link_pending_invitation(uuid, text, jsonb) from public, anon, authenticated;

-- Conta criada já confirmada (fiscal, convite pelo painel do Supabase): liga na hora.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is not null then
    perform public.link_pending_invitation(new.id, new.email, coalesce(new.raw_user_meta_data, '{}'::jsonb));
  end if;
  return new;
end;
$$;

-- Conta confirmada depois, pelo link do e-mail: liga nesse momento.
create or replace function public.handle_user_email_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.link_pending_invitation(new.id, new.email, coalesce(new.raw_user_meta_data, '{}'::jsonb));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists on_auth_user_email_confirmed on auth.users;
create trigger on_auth_user_email_confirmed
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_user_email_confirmed();
