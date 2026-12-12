-- IMO — Índice de Maturidade Operacional, Fase 1: fundação (2026-12-12).
-- Plano: PLANO_Matriz_Operacional_por_Segmento.md.
--
-- Matrizes de requisitos com versão, por segmento: globais, editadas só pela equipe Unyx.
-- Publicada, a matriz fica imutável; cada avaliação guarda a versão que usou.
-- Avaliações por filial (diagnóstico ou auditoria), com situação 0–100, aplicabilidade,
-- evidências e responsável. Notas calculadas aqui no banco (fonte única).
-- Plano de ação com verificação de eficácia.
-- Dados sementes: supabase/imo_matrix_supermarket_v1.sql.

-- ---------------------------------------------------------------- permissão
insert into public.role_permissions (role, permission)
select r::public.user_role, 'imo'
from unnest(array['owner', 'admin', 'branch_manager', 'supervisor']) r
where not exists (
  select 1 from public.role_permissions rp where rp.role = r::public.user_role and rp.permission = 'imo'
);

-- ---------------------------------------------------------------- matrizes
create table if not exists public.imo_matrices (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[a-z0-9_]+$'),
  segment public.business_segment not null,
  version integer not null check (version > 0),
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  changelog text,
  published_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (code, version)
);

-- No máximo uma versão publicada por matriz.
create unique index if not exists imo_matrices_one_published
  on public.imo_matrices (code) where status = 'published';

create table if not exists public.imo_requirements (
  id uuid primary key default gen_random_uuid(),
  matrix_id uuid not null references public.imo_matrices(id) on delete cascade,
  code text not null,
  dimension text not null check (dimension in
    ('gestao', 'pessoas', 'processos', 'recursos', 'financeiro', 'qualidade', 'conformidade')),
  area text not null,
  title text not null,
  description text,
  priority text not null check (priority in ('basic', 'essential', 'indispensable')),
  applicability text not null default 'mandatory'
    check (applicability in ('mandatory', 'conditional', 'recommended')),
  critical boolean not null default false,
  app_route text,
  sort integer not null default 0,
  unique (matrix_id, code)
);

create index if not exists imo_requirements_matrix on public.imo_requirements (matrix_id, sort);

-- Matriz publicada não muda: nem ela (exceto aposentar), nem os requisitos.
create or replace function public.imo_guard_published_matrix()
returns trigger
language plpgsql
set search_path = public
as $$
declare v_status text;
begin
  if tg_table_name = 'imo_matrices' then
    if old.status <> 'draft' and not (
      old.status = 'published' and new.status = 'retired'
      and (new.code, new.segment, new.version, new.title) is not distinct from
          (old.code, old.segment, old.version, old.title)
    ) then
      raise exception 'Matriz publicada não pode ser alterada. Crie uma nova versão.';
    end if;
    return new;
  end if;

  select status into v_status from public.imo_matrices
  where id = coalesce(new.matrix_id, old.matrix_id);
  if v_status <> 'draft' then
    raise exception 'Matriz publicada não pode ser alterada. Crie uma nova versão.';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_imo_matrices_guard on public.imo_matrices;
create trigger trg_imo_matrices_guard
before update on public.imo_matrices
for each row execute function public.imo_guard_published_matrix();

drop trigger if exists trg_imo_requirements_guard on public.imo_requirements;
create trigger trg_imo_requirements_guard
before insert or update or delete on public.imo_requirements
for each row execute function public.imo_guard_published_matrix();

drop trigger if exists trg_imo_matrices_updated_at on public.imo_matrices;
create trigger trg_imo_matrices_updated_at
before update on public.imo_matrices
for each row execute function public.set_updated_at();

alter table public.imo_matrices enable row level security;
alter table public.imo_requirements enable row level security;

drop policy if exists imo_matrices_read on public.imo_matrices;
create policy imo_matrices_read on public.imo_matrices for select to authenticated
using (status <> 'draft' or public.is_platform_admin());

drop policy if exists imo_matrices_write on public.imo_matrices;
create policy imo_matrices_write on public.imo_matrices for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists imo_requirements_read on public.imo_requirements;
create policy imo_requirements_read on public.imo_requirements for select to authenticated
using (exists (
  select 1 from public.imo_matrices m
  where m.id = matrix_id and (m.status <> 'draft' or public.is_platform_admin())
));

drop policy if exists imo_requirements_write on public.imo_requirements;
create policy imo_requirements_write on public.imo_requirements for all to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());

-- ---------------------------------------------------------------- avaliações
create table if not exists public.imo_assessments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  matrix_id uuid not null references public.imo_matrices(id),
  kind text not null default 'diagnostic' check (kind in ('diagnostic', 'audit')),
  title text not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  structural_score numeric(5, 1),
  classification text,
  critical_count integer,
  summary jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_by uuid default public.current_user_profile_id(),
  completed_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists imo_assessments_org_branch on public.imo_assessments (organization_id, branch_id, started_at desc);

create table if not exists public.imo_assessment_items (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.imo_assessments(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  requirement_id uuid not null references public.imo_requirements(id),
  applicability text not null
    check (applicability in ('mandatory', 'conditional', 'recommended', 'not_applicable')),
  status text check (status in ('not_implemented', 'partial', 'unproven', 'proven', 'monitored')),
  notes text check (length(notes) <= 2000),
  responsible text check (length(responsible) <= 120),
  verified_on date,
  evidence_paths text[] not null default '{}',
  updated_by uuid default public.current_user_profile_id(),
  updated_at timestamptz not null default now(),
  unique (assessment_id, requirement_id)
);

create index if not exists imo_items_assessment on public.imo_assessment_items (assessment_id);

create or replace function public.imo_status_score(p_status text)
returns integer
language sql
immutable
as $$
  select case p_status
    when 'not_implemented' then 0
    when 'partial' then 25
    when 'unproven' then 50
    when 'proven' then 75
    when 'monitored' then 100
  end;
$$;

create or replace function public.imo_priority_weight(p_priority text)
returns integer
language sql
immutable
as $$
  select case p_priority when 'basic' then 1 when 'essential' then 2 when 'indispensable' then 3 end;
$$;

create or replace function public.imo_classification(p_score numeric)
returns text
language sql
immutable
as $$
  select case
    when p_score is null then null
    when p_score < 40 then 'critical'
    when p_score < 60 then 'low'
    when p_score < 75 then 'developing'
    when p_score < 90 then 'controlled'
    else 'high'
  end;
$$;

-- Avaliação concluída não muda. Itens só mudam em avaliação aberta, e só os campos de resposta.
create or replace function public.imo_guard_assessment_items()
returns trigger
language plpgsql
set search_path = public
as $$
declare v_status text;
begin
  select status into v_status from public.imo_assessments where id = new.assessment_id;
  if v_status <> 'in_progress' then
    raise exception 'Avaliação concluída não pode ser alterada. Inicie uma nova avaliação.';
  end if;
  if tg_op = 'UPDATE' and (new.assessment_id, new.organization_id, new.branch_id, new.requirement_id)
       is distinct from (old.assessment_id, old.organization_id, old.branch_id, old.requirement_id) then
    raise exception 'Item de avaliação não pode mudar de avaliação ou requisito.';
  end if;
  new.updated_at := now();
  new.updated_by := public.current_user_profile_id();
  return new;
end;
$$;

drop trigger if exists trg_imo_items_guard on public.imo_assessment_items;
create trigger trg_imo_items_guard
before update on public.imo_assessment_items
for each row execute function public.imo_guard_assessment_items();

create or replace function public.imo_guard_assessment()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status = 'completed' then
    raise exception 'Avaliação concluída não pode ser alterada.';
  end if;
  if (new.organization_id, new.branch_id, new.matrix_id) is distinct from
     (old.organization_id, old.branch_id, old.matrix_id) then
    raise exception 'A filial e a matriz de uma avaliação não mudam.';
  end if;
  -- Conclusão só pela função imo_complete_assessment (que liga a marca abaixo).
  if new.status = 'completed' and coalesce(current_setting('unyx.imo_completing', true), '') <> 'on' then
    raise exception 'Use "Concluir avaliação" para fechar a avaliação.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_imo_assessments_guard on public.imo_assessments;
create trigger trg_imo_assessments_guard
before update on public.imo_assessments
for each row execute function public.imo_guard_assessment();

drop trigger if exists trg_imo_assessments_updated_at on public.imo_assessments;
create trigger trg_imo_assessments_updated_at
before update on public.imo_assessments
for each row execute function public.set_updated_at();

alter table public.imo_assessments enable row level security;
alter table public.imo_assessment_items enable row level security;

-- Leitura: mesma empresa, filial visível ao usuário, permissão imo. Escrita: quem gerencia a filial.
drop policy if exists imo_assessments_read on public.imo_assessments;
create policy imo_assessments_read on public.imo_assessments for select to authenticated
using (organization_id = public.current_organization_id() and public.can_read_branch(branch_id)
       and public.has_permission('imo'));

drop policy if exists imo_assessments_update on public.imo_assessments;
create policy imo_assessments_update on public.imo_assessments for update to authenticated
using (organization_id = public.current_organization_id() and public.can_manage_branch(branch_id)
       and public.has_permission('imo'))
with check (organization_id = public.current_organization_id() and public.can_manage_branch(branch_id));

drop policy if exists imo_assessments_delete on public.imo_assessments;
create policy imo_assessments_delete on public.imo_assessments for delete to authenticated
using (organization_id = public.current_organization_id() and public.can_manage_branch(branch_id)
       and public.has_permission('imo') and status = 'in_progress');

drop policy if exists imo_items_read on public.imo_assessment_items;
create policy imo_items_read on public.imo_assessment_items for select to authenticated
using (organization_id = public.current_organization_id() and public.can_read_branch(branch_id)
       and public.has_permission('imo'));

drop policy if exists imo_items_update on public.imo_assessment_items;
create policy imo_items_update on public.imo_assessment_items for update to authenticated
using (organization_id = public.current_organization_id() and public.can_manage_branch(branch_id)
       and public.has_permission('imo'))
with check (organization_id = public.current_organization_id() and public.can_manage_branch(branch_id));

-- Inserção só por imo_start_assessment (security definer); sem política de insert direto.

-- ---------------------------------------------------------------- plano de ação
create table if not exists public.imo_actions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  assessment_id uuid references public.imo_assessments(id) on delete set null,
  requirement_id uuid references public.imo_requirements(id),
  problem text not null check (length(trim(problem)) between 3 and 500),
  action text not null check (length(trim(action)) between 3 and 1000),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
  risk text check (length(risk) <= 500),
  responsible text check (length(responsible) <= 120),
  due_date date,
  status text not null default 'open' check (status in
    ('open', 'planned', 'in_progress', 'awaiting_verification', 'done', 'cancelled')),
  cancel_reason text,
  completion_evidence text check (length(completion_evidence) <= 2000),
  result_notes text check (length(result_notes) <= 2000),
  effective boolean,
  verified_at timestamptz,
  verified_by uuid,
  created_by uuid default public.current_user_profile_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'cancelled' or length(trim(coalesce(cancel_reason, ''))) >= 3),
  check (status not in ('awaiting_verification', 'done') or length(trim(coalesce(completion_evidence, ''))) >= 3),
  check (status <> 'done' or effective is true)
);

create index if not exists imo_actions_org_branch on public.imo_actions (organization_id, branch_id, status);

-- Verificação: quem marca eficácia fica registrado; ação ineficaz volta para "em andamento".
create or replace function public.imo_actions_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and (new.organization_id, new.branch_id) is distinct from (old.organization_id, old.branch_id) then
    raise exception 'A filial de uma ação não muda.';
  end if;
  -- Voltou para verificação: a verificação anterior deixa de valer.
  if tg_op = 'UPDATE' and new.status = 'awaiting_verification' and old.status <> 'awaiting_verification' then
    new.effective := null;
    new.verified_at := null;
    new.verified_by := null;
  end if;
  if new.effective is distinct from (case when tg_op = 'UPDATE' then old.effective end) and new.effective is not null then
    new.verified_at := now();
    new.verified_by := public.current_user_profile_id();
    if new.effective = false then
      new.status := 'in_progress';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_imo_actions_before on public.imo_actions;
create trigger trg_imo_actions_before
before insert or update on public.imo_actions
for each row execute function public.imo_actions_before_write();

drop trigger if exists trg_imo_actions_updated_at on public.imo_actions;
create trigger trg_imo_actions_updated_at
before update on public.imo_actions
for each row execute function public.set_updated_at();

alter table public.imo_actions enable row level security;

drop policy if exists imo_actions_read on public.imo_actions;
create policy imo_actions_read on public.imo_actions for select to authenticated
using (organization_id = public.current_organization_id() and public.can_read_branch(branch_id)
       and public.has_permission('imo'));

drop policy if exists imo_actions_write on public.imo_actions;
create policy imo_actions_write on public.imo_actions for all to authenticated
using (organization_id = public.current_organization_id() and public.can_manage_branch(branch_id)
       and public.has_permission('imo'))
with check (organization_id = public.current_organization_id() and public.can_manage_branch(branch_id)
            and public.has_permission('imo'));

-- Mesmas travas de cobrança das outras tabelas (módulo Unyx Insight e empresa com escrita liberada).
do $$
declare t text;
begin
  foreach t in array array['imo_assessments', 'imo_assessment_items', 'imo_actions'] loop
    execute format('drop policy if exists billing_module_guard on public.%I', t);
    execute format('create policy billing_module_guard on public.%I as restrictive for all to authenticated
                    using (public.has_module(organization_id, %L))', t, 'unyx_insight');
    execute format('drop policy if exists billing_write_guard_ins on public.%I', t);
    execute format('create policy billing_write_guard_ins on public.%I as restrictive for insert to authenticated
                    with check (public.org_is_writable(organization_id))', t);
    execute format('drop policy if exists billing_write_guard_upd on public.%I', t);
    execute format('create policy billing_write_guard_upd on public.%I as restrictive for update to authenticated
                    using (public.org_is_writable(organization_id))', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------- funções
-- Resumo calculado de uma avaliação: nota de estrutura (EO), cobertura, faixa,
-- notas por dimensão e alertas críticos (nunca escondidos pela nota geral).
create or replace function public.imo_assessment_summary(p_assessment uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_branch uuid;
  v_result jsonb;
begin
  select organization_id, branch_id into v_org, v_branch from public.imo_assessments where id = p_assessment;
  if v_org is null or v_org <> public.current_organization_id() or not public.can_read_branch(v_branch)
     or not public.has_permission('imo') then
    raise exception 'Avaliação não encontrada.';
  end if;

  with items as (
    select i.*, r.priority, r.dimension, r.critical, r.code, r.title, r.area,
           public.imo_priority_weight(r.priority) as weight,
           public.imo_status_score(i.status) as score
    from public.imo_assessment_items i
    join public.imo_requirements r on r.id = i.requirement_id
    where i.assessment_id = p_assessment
  ),
  applicable as (select * from items where applicability <> 'not_applicable'),
  evaluated as (select * from applicable where status is not null)
  select jsonb_build_object(
    'total', (select count(*) from items),
    'applicable', (select count(*) from applicable),
    'not_applicable', (select count(*) from items where applicability = 'not_applicable'),
    'evaluated', (select count(*) from evaluated),
    'pending', (select count(*) from applicable where status is null),
    'structural_score', (select round(sum(score * weight)::numeric / nullif(sum(weight), 0), 1) from evaluated),
    'by_priority', (select coalesce(jsonb_object_agg(priority, s), '{}'::jsonb) from (
        select priority, jsonb_build_object(
          'score', round(sum(score * weight)::numeric / nullif(sum(weight), 0), 1),
          'evaluated', count(*)) s
        from evaluated group by priority) x),
    'by_dimension', (select coalesce(jsonb_object_agg(dimension, s), '{}'::jsonb) from (
        select a.dimension, jsonb_build_object(
          'score', round(sum(a.score * a.weight) filter (where a.status is not null)::numeric
                         / nullif(sum(a.weight) filter (where a.status is not null), 0), 1),
          'applicable', count(*),
          'evaluated', count(*) filter (where a.status is not null)) s
        from applicable a group by a.dimension) x),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (
        select status, count(*) n from evaluated group by status) x),
    -- Crítico: requisito marcado como crítico, aplicável, ainda sem comprovação (até 50).
    -- Sem resposta também conta: não dá para afirmar que está sob controle.
    'critical', (select coalesce(jsonb_agg(jsonb_build_object(
          'requirement_id', requirement_id, 'code', code, 'title', title, 'area', area,
          'status', status, 'score', score) order by code), '[]'::jsonb)
        from applicable where critical and (status is null or score <= 50))
  ) into v_result;

  return v_result || jsonb_build_object(
    'classification', public.imo_classification((v_result ->> 'structural_score')::numeric)
  );
end;
$$;

create or replace function public.imo_start_assessment(p_branch uuid, p_kind text default 'diagnostic', p_title text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_organization_id();
  v_segment public.business_segment;
  v_matrix uuid;
  v_id uuid;
begin
  if v_org is null or not public.has_permission('imo') or not public.can_manage_branch(p_branch) then
    raise exception 'Sem permissão para avaliar esta filial.';
  end if;
  if not exists (select 1 from public.branches where id = p_branch and organization_id = v_org) then
    raise exception 'Filial não encontrada.';
  end if;
  if not public.has_module(v_org, 'unyx_insight') or not public.org_is_writable(v_org) then
    raise exception 'O plano atual não permite criar avaliações.';
  end if;
  if p_kind not in ('diagnostic', 'audit') then raise exception 'Tipo de avaliação inválido.'; end if;
  if exists (select 1 from public.imo_assessments
             where branch_id = p_branch and status = 'in_progress' and kind = p_kind) then
    raise exception 'Já existe uma avaliação deste tipo em andamento nesta filial.';
  end if;

  select segment into v_segment from public.organizations where id = v_org;
  select id into v_matrix from public.imo_matrices
  where segment = v_segment and status = 'published'
  order by published_at desc limit 1;
  if v_matrix is null then
    raise exception 'A matriz de avaliação do seu segmento ainda está em preparação.';
  end if;

  insert into public.imo_assessments (organization_id, branch_id, matrix_id, kind, title)
  values (v_org, p_branch, v_matrix, p_kind,
          coalesce(nullif(trim(p_title), ''),
                   case p_kind when 'audit' then 'Auditoria' else 'Diagnóstico' end
                   || ' ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY')))
  returning id into v_id;

  insert into public.imo_assessment_items (assessment_id, organization_id, branch_id, requirement_id, applicability)
  select v_id, v_org, p_branch, r.id, r.applicability
  from public.imo_requirements r where r.matrix_id = v_matrix;

  return v_id;
end;
$$;

create or replace function public.imo_complete_assessment(p_assessment uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.imo_assessments;
  v_summary jsonb;
begin
  select * into v_row from public.imo_assessments where id = p_assessment for update;
  if v_row.id is null or v_row.organization_id <> public.current_organization_id()
     or not public.can_manage_branch(v_row.branch_id) or not public.has_permission('imo') then
    raise exception 'Avaliação não encontrada.';
  end if;
  if v_row.status <> 'in_progress' then raise exception 'A avaliação já foi concluída.'; end if;
  if not public.org_is_writable(v_row.organization_id) then
    raise exception 'Empresa em modo somente leitura.';
  end if;

  v_summary := public.imo_assessment_summary(p_assessment);
  if (v_summary ->> 'pending')::int > 0 then
    raise exception 'Faltam % requisito(s) sem resposta. Responda ou marque como "não se aplica".',
      v_summary ->> 'pending';
  end if;

  perform set_config('unyx.imo_completing', 'on', true);
  update public.imo_assessments set
    status = 'completed',
    completed_at = now(),
    completed_by = public.current_user_profile_id(),
    structural_score = (v_summary ->> 'structural_score')::numeric,
    classification = v_summary ->> 'classification',
    critical_count = jsonb_array_length(v_summary -> 'critical'),
    summary = v_summary
  where id = p_assessment;
  perform set_config('unyx.imo_completing', 'off', true);

  return v_summary;
end;
$$;

-- Equipe Unyx: nova versão (rascunho) a partir de uma matriz, e publicação.
create or replace function public.imo_clone_matrix(p_matrix uuid, p_changelog text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_src public.imo_matrices;
  v_id uuid;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;
  select * into v_src from public.imo_matrices where id = p_matrix;
  if v_src.id is null then raise exception 'Matriz não encontrada.'; end if;
  if exists (select 1 from public.imo_matrices where code = v_src.code and status = 'draft') then
    raise exception 'Já existe um rascunho desta matriz.';
  end if;

  insert into public.imo_matrices (code, segment, version, title, changelog)
  select v_src.code, v_src.segment, max(version) + 1, v_src.title, p_changelog
  from public.imo_matrices where code = v_src.code
  returning id into v_id;

  insert into public.imo_requirements
    (matrix_id, code, dimension, area, title, description, priority, applicability, critical, app_route, sort)
  select v_id, code, dimension, area, title, description, priority, applicability, critical, app_route, sort
  from public.imo_requirements where matrix_id = p_matrix;

  return v_id;
end;
$$;

create or replace function public.imo_publish_matrix(p_matrix uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_row public.imo_matrices;
begin
  if not public.is_platform_admin() then raise exception 'Acesso negado.'; end if;
  select * into v_row from public.imo_matrices where id = p_matrix for update;
  if v_row.id is null or v_row.status <> 'draft' then raise exception 'Só rascunho pode ser publicado.'; end if;
  if not exists (select 1 from public.imo_requirements where matrix_id = p_matrix) then
    raise exception 'Matriz sem requisitos.';
  end if;

  update public.imo_matrices set status = 'retired' where code = v_row.code and status = 'published';
  update public.imo_matrices set status = 'published', published_at = now() where id = p_matrix;

  insert into public.platform_audit_logs (action, entity, details)
  values ('imo_matrix_published', 'imo_matrices',
          jsonb_build_object('title', v_row.title, 'version', v_row.version, 'segment', v_row.segment));
end;
$$;

-- ---------------------------------------------------------------- evidências
create or replace function public.imo_try_uuid(p_value text)
returns uuid
language plpgsql
immutable
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('imo-evidence', 'imo-evidence', false, 10485760)
on conflict (id) do nothing;

-- Caminho: <organização>/<filial>/<avaliação>/<arquivo>
drop policy if exists imo_evidence_select on storage.objects;
create policy imo_evidence_select on storage.objects for select to authenticated
using (bucket_id = 'imo-evidence'
       and (storage.foldername(name))[1] = public.current_organization_id()::text
       and public.can_read_branch(public.imo_try_uuid((storage.foldername(name))[2]))
       and public.has_permission('imo'));

drop policy if exists imo_evidence_insert on storage.objects;
create policy imo_evidence_insert on storage.objects for insert to authenticated
with check (bucket_id = 'imo-evidence'
       and (storage.foldername(name))[1] = public.current_organization_id()::text
       and public.can_manage_branch(public.imo_try_uuid((storage.foldername(name))[2]))
       and public.has_permission('imo'));

drop policy if exists imo_evidence_delete on storage.objects;
create policy imo_evidence_delete on storage.objects for delete to authenticated
using (bucket_id = 'imo-evidence'
       and (storage.foldername(name))[1] = public.current_organization_id()::text
       and public.can_manage_branch(public.imo_try_uuid((storage.foldername(name))[2]))
       and public.has_permission('imo'));

-- ---------------------------------------------------------------- permissões de execução
revoke all on function public.imo_assessment_summary(uuid) from public, anon;
revoke all on function public.imo_start_assessment(uuid, text, text) from public, anon;
revoke all on function public.imo_complete_assessment(uuid) from public, anon;
revoke all on function public.imo_clone_matrix(uuid, text) from public, anon;
revoke all on function public.imo_publish_matrix(uuid) from public, anon;
grant execute on function public.imo_assessment_summary(uuid) to authenticated;
grant execute on function public.imo_start_assessment(uuid, text, text) to authenticated;
grant execute on function public.imo_complete_assessment(uuid) to authenticated;
grant execute on function public.imo_clone_matrix(uuid, text) to authenticated;
grant execute on function public.imo_publish_matrix(uuid) to authenticated;
revoke all on function public.imo_guard_published_matrix() from public, anon, authenticated;
revoke all on function public.imo_guard_assessment_items() from public, anon, authenticated;
revoke all on function public.imo_guard_assessment() from public, anon, authenticated;
revoke all on function public.imo_actions_before_write() from public, anon, authenticated;
