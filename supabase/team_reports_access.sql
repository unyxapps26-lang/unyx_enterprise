-- Relatórios da aba Equipe: treinamentos concluídos e comunicados lidos.
--
-- Antes, cada usuário só via o próprio progresso de treinamento e as próprias leituras.
-- Aqui, dono/admin passam a ver os da empresa toda e gerente/supervisor os da sua filial.
-- Só leitura: inserir e alterar continua permitido apenas para o próprio usuário.
-- Idempotente: pode rodar mais de uma vez.

drop policy if exists "Managers can view team training progress" on public.training_progress;
create policy "Managers can view team training progress"
on public.training_progress
for select
using (
  exists (
    select 1
    from public.user_profiles up
    where up.id = training_progress.user_id
      and up.organization_id = public.current_organization_id()
      and (
        public.is_org_admin()
        or (up.branch_id is not null and public.can_manage_branch(up.branch_id))
      )
  )
);

drop policy if exists "Managers can view team comms reads" on public.comms_post_reads;
create policy "Managers can view team comms reads"
on public.comms_post_reads
for select
using (
  exists (
    select 1
    from public.user_profiles up
    where up.id = comms_post_reads.user_id
      and up.organization_id = public.current_organization_id()
      and (
        public.is_org_admin()
        or (up.branch_id is not null and public.can_manage_branch(up.branch_id))
      )
  )
);

-- A tela chama esta função para saber se este script já foi aplicado
-- (sem ele, os números mostrariam só os dados de quem está consultando).
create or replace function public.team_reports_access_enabled()
returns boolean
language sql
stable
as $$
  select true;
$$;

grant execute on function public.team_reports_access_enabled() to authenticated;
