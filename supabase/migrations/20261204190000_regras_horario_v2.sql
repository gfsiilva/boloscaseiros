-- regras de horario v2: manha (ate 13h) so com pedido ate 17h do dia anterior;
-- ate 13h: 1 pedido por horario; depois das 13h: mini/tradicional dividem, especial 1 por horario

update public.business_settings set eve_cutoff_time = '17:00' where true;

create or replace function public.slot_rule_problem(
  p_slot_id uuid,
  p_items jsonb,
  p_now timestamp with time zone default now()
)
returns text
language plpgsql
stable
security definer
set search_path to ''
as $function$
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
  v_custom boolean;
  v_has_cake boolean;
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

  select coalesce(bool_or(p.exclusive_slot), false),
         coalesce(bool_or(p.price_on_request), false),
         coalesce(bool_or(not p.is_ready_made), false)
    into v_cart_exclusive, v_custom, v_has_cake
    from (
      select distinct (e->>'product_id')::uuid as pid
        from jsonb_array_elements(p_items) e
    ) i
    join public.products p on p.id = i.pid;

  -- manha (ate 13h inclusive): pedido ate 17h do dia anterior (menos personalizados)
  if not v_custom and v_has_cake
     and v_slot_time <= v_morning_end
     and p_now > (((v_date - 1) + v_eve_cutoff) at time zone 'America/Sao_Paulo') then
    return 'manha_encerrada';
  end if;

  -- 1 pedido com produto exclusivo (Especial/Personalizado) por horario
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

  if v_custom then
    return null;
  end if;

  -- manha: 1 pedido por horario, de qualquer tamanho
  if v_has_cake and v_slot_time <= v_morning_end then
    select count(distinct o.id)::integer
      into v_used
      from public.orders o
     where o.pickup_slot_id = p_slot_id
       and (o.status = 'confirmed'
            or (o.status = 'pending' and o.hold_expires_at > now()));

    if v_used >= 1 then
      return 'horario_cheio';
    end if;
    return null;
  end if;

  -- depois das 13h: mini e tradicional dividem o horario (capacidade por peso)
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
$function$;