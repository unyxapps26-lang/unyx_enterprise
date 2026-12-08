-- Intervalo sem posto: registra a saída para o intervalo de quem chegou mas não está
-- alocado em um posto (repositor, fiscal, ou operador que saiu antes de ser posto no mapa).
-- Aceita o horário real da saída (registro feito depois), e o retorno previsto passa a ser
-- saída real + duração do intervalo da escala. Não aplica cobertura mínima nem a regra de
-- um por setor: a pessoa não ocupa posto, e muitas vezes já saiu.
-- Idempotente: pode rodar mais de uma vez no SQL Editor.

create or replace function public.start_break_without_post(
  p_schedule_id uuid,
  p_started_at  timestamptz default null,
  p_notes       text default null
)
returns public.operational_breaks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auth_user_id   uuid := auth.uid();
  v_profile        public.user_profiles%rowtype;
  v_schedule       public.schedules%rowtype;
  v_employee       public.employees%rowtype;
  v_settings       public.operational_break_settings%rowtype;
  v_break          public.operational_breaks%rowtype;
  v_current_status public.operational_status_type;
  v_now            timestamptz := now();
  v_start          timestamptz := coalesce(p_started_at, now());
  v_duration       integer;
  v_reason         text;
begin
  if v_auth_user_id is null then
    raise exception 'Usuario autenticado nao encontrado.';
  end if;

  select * into v_profile
  from public.user_profiles
  where auth_user_id = v_auth_user_id and active = true
  limit 1;

  if not found then
    raise exception 'Perfil do usuario nao encontrado.';
  end if;

  select * into v_schedule
  from public.schedules
  where id = p_schedule_id
    and organization_id = v_profile.organization_id
  for update;

  if not found then
    raise exception 'Escala nao encontrada.';
  end if;

  if not public.can_manage_branch(v_schedule.branch_id) then
    raise exception 'Usuario sem permissao para operar esta filial.';
  end if;

  if v_schedule.status::text in ('cancelled', 'day_off', 'banked_hours', 'absent', 'finished') then
    raise exception 'Esta escala nao pode receber acoes operacionais.';
  end if;

  if v_schedule.status::text in ('on_break', 'returned') then
    raise exception 'O intervalo desta escala ja foi registrado.';
  end if;

  select * into v_employee
  from public.employees
  where id = v_schedule.employee_id
    and organization_id = v_profile.organization_id
    and branch_id = v_schedule.branch_id
    and active = true;

  if not found then
    raise exception 'Colaborador ativo nao encontrado nesta filial.';
  end if;

  if v_start > v_now + interval '1 minute' then
    raise exception 'O horario de saida nao pode ser no futuro.';
  end if;

  if v_start < v_now - interval '4 hours' then
    raise exception 'O horario de saida e de mais de 4 horas atras. Use "Confirmar intervalo realizado".';
  end if;

  if exists (
    select 1 from public.post_allocations pa
    where pa.organization_id = v_profile.organization_id
      and pa.employee_id = v_schedule.employee_id
      and pa.ended_at is null
      and pa.status in ('alocado', 'aguardando_troca', 'em_troca')
  ) then
    raise exception 'Colaborador esta em um posto. Use "Liberar intervalo".';
  end if;

  if exists (
    select 1 from public.operational_breaks ob
    where ob.organization_id = v_profile.organization_id
      and ob.employee_id = v_schedule.employee_id
      and ob.status in ('pendente', 'liberado', 'atrasado')
  ) then
    raise exception 'Este colaborador ja possui uma liberacao em andamento.';
  end if;

  select os.current_status into v_current_status
  from public.operational_status os
  where os.employee_id = v_schedule.employee_id
    and os.schedule_id = v_schedule.id;

  if coalesce(v_current_status::text, 'aguardando_evento') in ('aguardando_evento', 'finalizado', 'folga')
    and v_schedule.status::text <> 'working'
  then
    raise exception 'Confirme a entrada antes de registrar o intervalo.';
  end if;

  insert into public.operational_break_settings (organization_id, branch_id)
  values (v_profile.organization_id, v_schedule.branch_id)
  on conflict (organization_id, branch_id) do nothing;

  select * into v_settings
  from public.operational_break_settings
  where organization_id = v_profile.organization_id
    and branch_id = v_schedule.branch_id
  limit 1;

  -- Duração = a do intervalo da escala; sem horário na escala, 60 min.
  if v_schedule.break_start is not null and v_schedule.break_end is not null then
    v_duration := (extract(epoch from (v_schedule.break_end - v_schedule.break_start)) / 60)::integer;
    if v_duration <= 0 then
      v_duration := v_duration + 24 * 60;
    end if;
  end if;
  if v_duration is null or v_duration <= 0 then
    v_duration := 60;
  end if;

  v_reason := 'Intervalo iniciado sem posto as ' || to_char(v_start at time zone 'America/Sao_Paulo', 'HH24:MI') || '.';

  insert into public.operational_breaks (
    organization_id, branch_id, employee_id, schedule_id, post_id, allocation_id,
    break_type, planned_start, planned_end, actual_start, status, released_by, notes
  )
  values (
    v_profile.organization_id, v_schedule.branch_id, v_schedule.employee_id, v_schedule.id,
    null, null, 'intervalo', v_start, v_start + make_interval(mins => v_duration),
    v_start, 'liberado', v_profile.id, coalesce(nullif(trim(p_notes), ''), v_reason)
  )
  returning * into v_break;

  update public.schedules
  set status = 'on_break'
  where id = v_schedule.id;

  insert into public.operational_status (
    organization_id, branch_id, employee_id, schedule_id,
    current_status, priority_level, delay_minutes, status_reason
  )
  values (
    v_profile.organization_id, v_schedule.branch_id, v_schedule.employee_id, v_schedule.id,
    'em_intervalo', 2, 0, v_reason
  )
  on conflict (employee_id, schedule_id) do update
  set current_status = excluded.current_status,
      priority_level = excluded.priority_level,
      delay_minutes = excluded.delay_minutes,
      status_reason = excluded.status_reason,
      updated_at = now();

  insert into public.attendance_events (
    organization_id, branch_id, employee_id, schedule_id, event_type, created_by, notes
  )
  values (
    v_profile.organization_id, v_schedule.branch_id, v_schedule.employee_id, v_schedule.id,
    'intervalo_iniciado', v_profile.id, coalesce(nullif(trim(p_notes), ''), v_reason)
  );

  insert into public.audit_logs (
    organization_id, branch_id, user_id, action, entity_type, entity_id, old_value, new_value
  )
  values (
    v_profile.organization_id, v_schedule.branch_id, v_profile.id,
    'operational_break_started_without_post', 'operational_breaks', v_break.id,
    null, to_jsonb(v_break)
  );

  return v_break;
end;
$$;

revoke all on function public.start_break_without_post(uuid, timestamptz, text) from public;
revoke all on function public.start_break_without_post(uuid, timestamptz, text) from anon;
grant execute on function public.start_break_without_post(uuid, timestamptz, text) to authenticated;
