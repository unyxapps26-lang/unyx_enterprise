-- Anotações: cada filial vê e mexe só nas suas.
-- * Leitura: admin vê todas; os demais veem a própria filial (e as antigas sem filial,
--   para não sumirem).
-- * Criar: sempre com filial. Admin em qualquer uma; gerente, supervisor e operador
--   (fiscal) só na própria.
-- * Editar e mover: mesma regra de criar.
-- * Excluir: admin, ou gerente/supervisor da própria filial.
-- * Resolução: quem resolveu e o que foi feito.

alter table public.operational_notes
  add column if not exists resolved_by uuid references public.user_profiles(id) on delete set null;
alter table public.operational_notes
  add column if not exists resolution_note text;

drop policy if exists "Users can view operational notes" on public.operational_notes;
create policy "Users can view operational notes"
on public.operational_notes
for select
using (
  organization_id = public.current_organization_id()
  and active = true
  and (
    public.is_org_admin()
    or branch_id is null
    or branch_id = public.current_branch_id()
  )
);

drop policy if exists "Users can manage operational notes" on public.operational_notes;

drop policy if exists "Users can create operational notes" on public.operational_notes;
create policy "Users can create operational notes"
on public.operational_notes
for insert
with check (
  organization_id = public.current_organization_id()
  and public.current_user_role() in ('owner', 'admin', 'branch_manager', 'supervisor', 'operator')
  and branch_id is not null
  and (public.is_org_admin() or branch_id = public.current_branch_id())
  and created_by = public.current_user_profile_id()
);

drop policy if exists "Users can update operational notes" on public.operational_notes;
create policy "Users can update operational notes"
on public.operational_notes
for update
using (
  organization_id = public.current_organization_id()
  and public.current_user_role() in ('owner', 'admin', 'branch_manager', 'supervisor', 'operator')
  and (
    public.is_org_admin()
    or (branch_id is not null and branch_id = public.current_branch_id())
  )
)
with check (
  organization_id = public.current_organization_id()
  and public.current_user_role() in ('owner', 'admin', 'branch_manager', 'supervisor', 'operator')
  and (
    public.is_org_admin()
    or (branch_id is not null and branch_id = public.current_branch_id())
  )
);

drop policy if exists "Managers can delete operational notes" on public.operational_notes;
create policy "Managers can delete operational notes"
on public.operational_notes
for delete
using (
  organization_id = public.current_organization_id()
  and (
    public.is_org_admin()
    or (
      public.current_user_role() in ('branch_manager', 'supervisor')
      and branch_id is not null
      and branch_id = public.current_branch_id()
    )
  )
);
