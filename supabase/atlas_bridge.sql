-- Ponte Atlas <-> Unyx (mão dupla).
--
-- Atlas -> Unyx: o usuário gera aqui um código pessoal ("unyx_..."); o app Atlas o guarda e chama a
-- Edge Function atlas-bridge com ele. Só o hash fica no banco; gerar outro revoga o anterior.
-- Unyx -> Atlas: o usuário cola aqui a chave que o Atlas gerou ("atlas_..."); a Edge Function
-- ask-atlas a usa para perguntar ao Atlas. Nenhuma das duas tabelas é legível pelo app (só
-- service role); o app usa as funções abaixo.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.atlas_bridge_tokens (
  id uuid primary key default gen_random_uuid(),
  user_profile_id uuid not null references public.user_profiles(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists idx_atlas_bridge_tokens_profile on public.atlas_bridge_tokens(user_profile_id);

alter table public.atlas_bridge_tokens enable row level security;
revoke all on public.atlas_bridge_tokens from public, anon, authenticated;
grant all on public.atlas_bridge_tokens to service_role;

create table if not exists public.atlas_link_keys (
  user_profile_id uuid primary key references public.user_profiles(id) on delete cascade,
  atlas_key text not null,
  updated_at timestamptz not null default now()
);

alter table public.atlas_link_keys enable row level security;
revoke all on public.atlas_link_keys from public, anon, authenticated;
grant all on public.atlas_link_keys to service_role;

create or replace function public.atlas_bridge_current_profile()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.user_profiles where auth_user_id = auth.uid() and active limit 1
$$;

revoke all on function public.atlas_bridge_current_profile() from public, anon, authenticated;

create or replace function public.atlas_bridge_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile uuid := public.atlas_bridge_current_profile();
  v_token public.atlas_bridge_tokens%rowtype;
begin
  if v_profile is null then
    raise exception 'Perfil não encontrado';
  end if;
  select * into v_token from public.atlas_bridge_tokens
   where user_profile_id = v_profile and revoked_at is null
   order by created_at desc limit 1;
  return jsonb_build_object(
    'token_active', v_token.id is not null,
    'token_created_at', v_token.created_at,
    'token_last_used_at', v_token.last_used_at,
    'atlas_key_set', exists (select 1 from public.atlas_link_keys where user_profile_id = v_profile)
  );
end;
$$;

create or replace function public.create_atlas_bridge_token()
returns text
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_profile uuid := public.atlas_bridge_current_profile();
  v_token text;
begin
  if v_profile is null then
    raise exception 'Perfil não encontrado';
  end if;
  update public.atlas_bridge_tokens set revoked_at = now()
   where user_profile_id = v_profile and revoked_at is null;
  v_token := 'unyx_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.atlas_bridge_tokens (user_profile_id, token_hash)
  values (v_profile, encode(extensions.digest(v_token, 'sha256'), 'hex'));
  return v_token;
end;
$$;

create or replace function public.revoke_atlas_bridge_token()
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_profile uuid := public.atlas_bridge_current_profile();
begin
  if v_profile is null then
    raise exception 'Perfil não encontrado';
  end if;
  update public.atlas_bridge_tokens set revoked_at = now()
   where user_profile_id = v_profile and revoked_at is null;
end;
$$;

-- Vazio ou null apaga a chave.
create or replace function public.set_atlas_link_key(p_key text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_profile uuid := public.atlas_bridge_current_profile();
  v_key text := nullif(trim(coalesce(p_key, '')), '');
begin
  if v_profile is null then
    raise exception 'Perfil não encontrado';
  end if;
  if v_key is null then
    delete from public.atlas_link_keys where user_profile_id = v_profile;
    return;
  end if;
  if v_key !~ '^atlas_[0-9a-f]{48}$' then
    raise exception 'Chave do Atlas inválida (começa com atlas_)';
  end if;
  insert into public.atlas_link_keys (user_profile_id, atlas_key, updated_at)
  values (v_profile, v_key, now())
  on conflict (user_profile_id) do update set atlas_key = excluded.atlas_key, updated_at = now();
end;
$$;

revoke all on function public.atlas_bridge_status() from public, anon;
revoke all on function public.create_atlas_bridge_token() from public, anon;
revoke all on function public.revoke_atlas_bridge_token() from public, anon;
revoke all on function public.set_atlas_link_key(text) from public, anon;
grant execute on function public.atlas_bridge_status() to authenticated;
grant execute on function public.create_atlas_bridge_token() to authenticated;
grant execute on function public.revoke_atlas_bridge_token() to authenticated;
grant execute on function public.set_atlas_link_key(text) to authenticated;
