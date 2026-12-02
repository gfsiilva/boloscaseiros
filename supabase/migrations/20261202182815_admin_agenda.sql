-- Agenda do painel: abrir/fechar dias e horarios, criar dias e horarios.
-- Todas conferem is_admin() e trancam production_days como o create_order.

-- 1. Lista a agenda ------------------------------------------------------
create or replace function public.admin_list_agenda(
  p_from date default null,
  p_to date default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_from date := coalesce(p_from, (now() at time zone 'America/Sao_Paulo')::date);
  v_to date := coalesce(p_to, coalesce(p_from, (now() at time zone 'America/Sao_Paulo')::date) + 90);
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if v_to < v_from or v_to - v_from > 366 then
    raise exception 'Periodo invalido.';
  end if;

  select coalesce(jsonb_agg(d.obj order by d.dt), '[]'::jsonb)
    into v_result
    from (
      select pd.production_date as dt,
             jsonb_build_object(
               'day_id', pd.id,
               'production_date', pd.production_date,
               'is_open', pd.is_open,
               'notes', pd.notes,
               'capacity_points', pd.capacity_points,
               'slots', coalesce((
                 select jsonb_agg(
                          jsonb_build_object(
                            'slot_id', s.id,
                            'slot_time', s.slot_time,
                            'active', s.active,
                            'active_orders', (
                              select count(*)::integer
                                from public.orders o
                               where o.pickup_slot_id = s.id
                                 and (o.status = 'confirmed'
                                      or (o.status = 'pending' and o.hold_expires_at > now()))
                            )
                          )
                          order by s.slot_time
                        )
                   from public.pickup_slots s
                  where s.production_day_id = pd.id
               ), '[]'::jsonb)
             ) as obj
        from public.production_days pd
       where pd.production_date between v_from and v_to
    ) d;

  return v_result;
end;
$$;

revoke all on function public.admin_list_agenda(date, date) from public, anon;
grant execute on function public.admin_list_agenda(date, date) to authenticated;

-- 2. Abre/fecha um dia ---------------------------------------------------
create or replace function public.admin_set_day_open(
  p_day_id uuid,
  p_is_open boolean,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_day record;
  v_orders integer;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if p_is_open is null then
    raise exception 'Informe se o dia deve abrir ou fechar.';
  end if;

  select id, production_date, is_open
    into v_day
    from public.production_days
   where id = p_day_id
     for update;

  if not found then
    raise exception 'Dia nao encontrado.';
  end if;

  if not p_is_open and not coalesce(p_force, false) then
    select count(*)::integer
      into v_orders
      from public.orders o
      join public.pickup_slots s on s.id = o.pickup_slot_id
     where s.production_day_id = p_day_id
       and (o.status = 'confirmed'
            or (o.status = 'pending' and o.hold_expires_at > now()));

    if v_orders > 0 then
      raise exception 'Esse dia tem % pedido(s) em andamento. Fechar nao cancela os pedidos.', v_orders;
    end if;
  end if;

  update public.production_days
     set is_open = p_is_open
   where id = p_day_id;

  return jsonb_build_object(
    'day_id', p_day_id,
    'production_date', v_day.production_date,
    'is_open', p_is_open
  );
end;
$$;

revoke all on function public.admin_set_day_open(uuid, boolean, boolean) from public, anon;
grant execute on function public.admin_set_day_open(uuid, boolean, boolean) to authenticated;

-- 3. Liga/desliga um horario ----------------------------------------------
create or replace function public.admin_set_slot_active(
  p_slot_id uuid,
  p_active boolean,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_slot record;
  v_orders integer;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if p_active is null then
    raise exception 'Informe se o horario deve ligar ou desligar.';
  end if;

  select s.id, s.production_day_id, s.slot_time
    into v_slot
    from public.pickup_slots s
   where s.id = p_slot_id;

  if not found then
    raise exception 'Horario nao encontrado.';
  end if;

  -- mesma tranca do create_order
  perform 1 from public.production_days where id = v_slot.production_day_id for update;

  if not p_active and not coalesce(p_force, false) then
    select count(*)::integer
      into v_orders
      from public.orders o
     where o.pickup_slot_id = p_slot_id
       and (o.status = 'confirmed'
            or (o.status = 'pending' and o.hold_expires_at > now()));

    if v_orders > 0 then
      raise exception 'Esse horario tem % pedido(s) em andamento. Desligar nao cancela os pedidos.', v_orders;
    end if;
  end if;

  update public.pickup_slots
     set active = p_active
   where id = p_slot_id;

  return jsonb_build_object(
    'slot_id', p_slot_id,
    'slot_time', v_slot.slot_time,
    'active', p_active
  );
end;
$$;

revoke all on function public.admin_set_slot_active(uuid, boolean, boolean) from public, anon;
grant execute on function public.admin_set_slot_active(uuid, boolean, boolean) to authenticated;

-- 4. Cria um dia com horarios ---------------------------------------------
create or replace function public.admin_add_day(
  p_date date,
  p_slot_times time[] default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_day_id uuid;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if p_date is null then
    raise exception 'Informe a data.';
  end if;

  if p_date < v_today then
    raise exception 'Nao da para criar um dia no passado.';
  end if;

  if exists (select 1 from public.production_days where production_date = p_date) then
    raise exception 'Esse dia ja existe na agenda.';
  end if;

  insert into public.production_days (production_date, is_open)
  values (p_date, true)
  returning id into v_day_id;

  insert into public.pickup_slots (production_day_id, slot_time, active)
  select v_day_id, t, true
    from (select distinct unnest(coalesce(p_slot_times, '{}'::time[])) as t) x
   where t is not null;

  return jsonb_build_object('day_id', v_day_id, 'production_date', p_date);
end;
$$;

revoke all on function public.admin_add_day(date, time[]) from public, anon;
grant execute on function public.admin_add_day(date, time[]) to authenticated;

-- 5. Acrescenta um horario a um dia ----------------------------------------
create or replace function public.admin_add_slot(
  p_day_id uuid,
  p_slot_time time
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_slot_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if p_slot_time is null then
    raise exception 'Informe o horario.';
  end if;

  perform 1 from public.production_days where id = p_day_id for update;

  if not found then
    raise exception 'Dia nao encontrado.';
  end if;

  if exists (
    select 1 from public.pickup_slots
     where production_day_id = p_day_id and slot_time = p_slot_time
  ) then
    raise exception 'Esse horario ja existe nesse dia.';
  end if;

  insert into public.pickup_slots (production_day_id, slot_time, active)
  values (p_day_id, p_slot_time, true)
  returning id into v_slot_id;

  return jsonb_build_object('slot_id', v_slot_id, 'slot_time', p_slot_time);
end;
$$;

revoke all on function public.admin_add_slot(uuid, time) from public, anon;
grant execute on function public.admin_add_slot(uuid, time) to authenticated;