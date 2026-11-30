-- Formulários: histórico preservado.
-- 1) Formulário excluído vira "desativado" (active = false). A leitura passa a incluir os
--    desativados para que as respostas antigas continuem mostrando título e perguntas.
--    A tela de Formulários e o envio de respostas seguem filtrando active = true.
-- 2) Ao renomear uma pergunta, as respostas já enviadas passam a usar o novo rótulo
--    (as respostas guardam o rótulo da pergunta como chave).

drop policy if exists "Users can view operational forms" on public.operational_forms;
create policy "Users can view operational forms"
on public.operational_forms
for select
using (organization_id = public.current_organization_id());

create or replace function public.rename_operational_form_answers(
  p_form_id uuid,
  p_renames jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_form public.operational_forms;
  v_count integer;
begin
  if jsonb_typeof(p_renames) is distinct from 'object' then
    raise exception 'Renomeações inválidas.';
  end if;

  select * into v_form
  from public.operational_forms
  where id = p_form_id
    and organization_id = public.current_organization_id();

  if not found then
    raise exception 'Formulário não encontrado.';
  end if;

  -- Mesma regra de escrita da policy "Users can manage operational forms".
  if not (
    public.is_org_admin()
    or (v_form.branch_id is not null and public.can_manage_branch(v_form.branch_id))
  ) then
    raise exception 'Sem permissão para alterar este formulário.';
  end if;

  update public.operational_form_responses r
  set answers = (
    select coalesce(jsonb_object_agg(coalesce(p_renames ->> e.key, e.key), e.value), '{}'::jsonb)
    from jsonb_each(r.answers) e
  )
  where r.form_id = p_form_id
    and r.answers ?| array(select jsonb_object_keys(p_renames));

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.rename_operational_form_answers(uuid, jsonb) from public, anon;
grant execute on function public.rename_operational_form_answers(uuid, jsonb) to authenticated;
