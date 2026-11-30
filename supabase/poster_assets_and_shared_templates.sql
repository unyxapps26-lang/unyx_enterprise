-- Editor de cartazes: imagens no Storage e templates compartilhados por filial.
-- Rode no SQL Editor do Supabase. Idempotente. Depende de poster_editor_setup.sql.
--
-- 1. Bucket privado "poster-assets" com as imagens do editor (templates importados, imagens
--    adicionadas ao cartaz, miniaturas das versões). Antes elas iam em base64 dentro do
--    espaço de trabalho (jsonb), reenviado inteiro a cada alteração.
--    Pastas:
--      {organização}/users/{auth.uid}/...     imagens de cada usuário (só ele lê e grava)
--      {organização}/branches/{filial}/...    templates compartilhados da filial
--
-- 2. Tabela poster_shared_templates: templates (imagem + layout) compartilhados com uma filial.
--    Filiais não se misturam: leitura por quem é da filial (admin vê todas); incluir e excluir
--    só admin, ou gerente/supervisor da própria filial.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'poster-assets',
  'poster-assets',
  false,
  26214400,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do nothing;

-- ------------------------------------------------------------- storage: pasta de cada usuário

drop policy if exists "poster_assets_user_select" on storage.objects;
create policy "poster_assets_user_select" on storage.objects for select to authenticated
using (
  bucket_id = 'poster-assets'
  and (storage.foldername(name))[1] = public.current_organization_id()::text
  and (storage.foldername(name))[2] = 'users'
  and (storage.foldername(name))[3] = (select auth.uid())::text
);

drop policy if exists "poster_assets_user_insert" on storage.objects;
create policy "poster_assets_user_insert" on storage.objects for insert to authenticated
with check (
  bucket_id = 'poster-assets'
  and (storage.foldername(name))[1] = public.current_organization_id()::text
  and (storage.foldername(name))[2] = 'users'
  and (storage.foldername(name))[3] = (select auth.uid())::text
);

drop policy if exists "poster_assets_user_delete" on storage.objects;
create policy "poster_assets_user_delete" on storage.objects for delete to authenticated
using (
  bucket_id = 'poster-assets'
  and (storage.foldername(name))[1] = public.current_organization_id()::text
  and (storage.foldername(name))[2] = 'users'
  and (storage.foldername(name))[3] = (select auth.uid())::text
);

-- ------------------------------------------------------------- storage: pasta da filial

drop policy if exists "poster_assets_branch_select" on storage.objects;
create policy "poster_assets_branch_select" on storage.objects for select to authenticated
using (
  bucket_id = 'poster-assets'
  and (storage.foldername(name))[1] = public.current_organization_id()::text
  and (storage.foldername(name))[2] = 'branches'
  and (
    public.is_org_admin()
    or (storage.foldername(name))[3] = public.current_branch_id()::text
  )
);

drop policy if exists "poster_assets_branch_insert" on storage.objects;
create policy "poster_assets_branch_insert" on storage.objects for insert to authenticated
with check (
  bucket_id = 'poster-assets'
  and (storage.foldername(name))[1] = public.current_organization_id()::text
  and (storage.foldername(name))[2] = 'branches'
  and (
    public.is_org_admin()
    or (
      public.current_user_role() in ('branch_manager', 'supervisor')
      and (storage.foldername(name))[3] = public.current_branch_id()::text
    )
  )
);

drop policy if exists "poster_assets_branch_delete" on storage.objects;
create policy "poster_assets_branch_delete" on storage.objects for delete to authenticated
using (
  bucket_id = 'poster-assets'
  and (storage.foldername(name))[1] = public.current_organization_id()::text
  and (storage.foldername(name))[2] = 'branches'
  and (
    public.is_org_admin()
    or (
      public.current_user_role() in ('branch_manager', 'supervisor')
      and (storage.foldername(name))[3] = public.current_branch_id()::text
    )
  )
);

-- ------------------------------------------------------------- templates compartilhados

create table if not exists public.poster_shared_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  image_path text not null,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  -- Layout do template: estilos dos campos, elementos extras, ordem das camadas e centavos a 50%.
  layout jsonb not null default '{}'::jsonb,
  created_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists poster_shared_templates_branch_idx
  on public.poster_shared_templates (organization_id, branch_id, name);

alter table public.poster_shared_templates enable row level security;
grant select, insert, update, delete on public.poster_shared_templates to authenticated;

drop policy if exists "poster shared templates read" on public.poster_shared_templates;
create policy "poster shared templates read" on public.poster_shared_templates
for select to authenticated
using (
  organization_id = public.current_organization_id()
  and (public.is_org_admin() or branch_id = public.current_branch_id())
);

drop policy if exists "poster shared templates insert" on public.poster_shared_templates;
create policy "poster shared templates insert" on public.poster_shared_templates
for insert to authenticated
with check (
  organization_id = public.current_organization_id()
  and created_by = public.current_user_profile_id()
  and (
    public.is_org_admin()
    or (
      public.current_user_role() in ('branch_manager', 'supervisor')
      and branch_id = public.current_branch_id()
    )
  )
);

drop policy if exists "poster shared templates update" on public.poster_shared_templates;
create policy "poster shared templates update" on public.poster_shared_templates
for update to authenticated
using (
  organization_id = public.current_organization_id()
  and (
    public.is_org_admin()
    or (
      public.current_user_role() in ('branch_manager', 'supervisor')
      and branch_id = public.current_branch_id()
    )
  )
)
with check (
  organization_id = public.current_organization_id()
  and (
    public.is_org_admin()
    or (
      public.current_user_role() in ('branch_manager', 'supervisor')
      and branch_id = public.current_branch_id()
    )
  )
);

drop policy if exists "poster shared templates delete" on public.poster_shared_templates;
create policy "poster shared templates delete" on public.poster_shared_templates
for delete to authenticated
using (
  organization_id = public.current_organization_id()
  and (
    public.is_org_admin()
    or (
      public.current_user_role() in ('branch_manager', 'supervisor')
      and branch_id = public.current_branch_id()
    )
  )
);
