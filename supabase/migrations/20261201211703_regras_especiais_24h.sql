-- Especiais: prazo em dias de calendario (lead_days) e 1 pedido por horario (exclusive_slot).
alter table public.products
  add column if not exists lead_days integer
  check (lead_days between 0 and 30);

alter table public.products
  add column if not exists exclusive_slot boolean not null default false;

create or replace function public.earliest_pickup(
  p_product_ids uuid[],
  p_now timestamptz default now()
)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lead integer;
  v_days integer;
  v_cutoff time;
  v_local timestamp;
  v_result timestamp;
begin
  select coalesce(max(case when lead_days is null then preparation_lead_time_hours end), 0),
         max(lead_days),
         min(daily_cutoff_time)
    into v_lead, v_days, v_cutoff
    from public.products
   where id = any(p_product_ids);

  v_local := p_now at time zone 'America/Sao_Paulo';

  if v_cutoff is not null and v_local::time > v_cutoff then
    v_local := date_trunc('day', v_local) + interval '1 day';
  end if;

  v_result := v_local + make_interval(hours => v_lead);

  if v_days is not null then
    v_result := greatest(
      v_result,
      date_trunc('day', v_local) + make_interval(days => v_days)
    );
  end if;

  return v_result at time zone 'America/Sao_Paulo';
end;
$$;

create or replace function public.slot_rule_problem(
  p_slot_id uuid,
  p_items jsonb,
  p_now timestamptz default now()
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_slot_time time;
  v_date date;
  v_morning_end time;
  v_eve_cutoff time;
  v_capacity integer;
  v_cart_weight integer;
  v_quick boolean;
  v_used integer;
  v_cart_exclusive boolean;
  v_exclusive_used integer;
begin
  select s.slot_time, d.production_date
    into v_slot_time, v_date
    from public.pickup_slots s
    join public.production_days d on d.id = s.production_day_id
   where s.id = p_slot_id;

  if not found then
    return null;
  end if;

  select morning_end_time, eve_cutoff_time, slot_capacity_weight
    into v_morning_end, v_eve_cutoff, v_capacity
    from public.business_settings
   limit 1;

  -- 1 pedido com produto exclusivo (Especial) por horario
  select coalesce(bool_or(p.exclusive_slot), false)
    into v_cart_exclusive
    from (
      select distinct (e->>'product_id')::uuid as pid
        from jsonb_array_elements(p_items) e
    ) i
    join public.products p on p.id = i.pid;

  if v_cart_exclusive then
    select count(distinct o.id)::integer
      into v_exclusive_used
      from public.orders o
      join public.order_items oi on oi.order_id = o.id
      join public.products p on p.id = oi.product_id
     where o.pickup_slot_id = p_slot_id
       and p.exclusive_slot
       and (o.status = 'confirmed'
            or (o.status = 'pending' and o.hold_expires_at > now()));

    if v_exclusive_used >= 1 then
      return 'horario_cheio';
    end if;
  end if;

  select coalesce(sum(p.slot_weight * i.qty), 0)::integer,
         coalesce(bool_or(p.slot_weight > 0), false)
    into v_cart_weight, v_quick
    from (
      select (e->>'product_id')::uuid as product_id,
             sum((e->>'quantity')::integer)::integer as qty
        from jsonb_array_elements(p_items) e
       group by 1
    ) i
    join public.products p on p.id = i.product_id;

  if not v_quick then
    return null;
  end if;

  if v_slot_time < v_morning_end
     and p_now > (((v_date - 1) + v_eve_cutoff) at time zone 'America/Sao_Paulo') then
    return 'manha_encerrada';
  end if;

  select coalesce(sum(oi.quantity * p.slot_weight), 0)::integer
    into v_used
    from public.orders o
    join public.order_items oi on oi.order_id = o.id
    join public.products p on p.id = oi.product_id
   where o.pickup_slot_id = p_slot_id
     and (o.status = 'confirmed'
          or (o.status = 'pending' and o.hold_expires_at > now()));

  if v_used + v_cart_weight > v_capacity then
    return 'horario_cheio';
  end if;

  return null;
end;
$$;

revoke all on function public.slot_rule_problem(uuid, jsonb, timestamptz) from public, anon, authenticated;