-- Agenda de producao: visao por dia, pedidos do dia, capacidade, observacoes e encaixe manual.

alter table public.orders add column if not exists is_manual boolean not null default false;

-- 1. visao dos dias (calendario e cartoes)
create or replace function public.admin_agenda_overview(p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_default integer;
  v_days jsonb;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'Periodo invalido.';
  end if;

  select default_daily_capacity_points into v_default from public.business_settings limit 1;

  select coalesce(jsonb_agg(x.obj order by x.dt), '[]'::jsonb)
    into v_days
    from (
      select pd.production_date as dt,
             jsonb_build_object(
               'day_id', pd.id,
               'production_date', pd.production_date,
               'is_open', pd.is_open,
               'capacity', public.day_capacity(pd.id),
               'used', public.day_used_points(pd.id),
               'orders', (
                 select count(*)::integer
                   from public.orders o
                   join public.pickup_slots s on s.id = o.pickup_slot_id
                  where s.production_day_id = pd.id
                    and (o.status = 'confirmed'
                         or (o.status = 'pending' and o.hold_expires_at > now()))
               )
             ) as obj
        from public.production_days pd
       where pd.production_date between p_from and p_to
    ) x;

  return jsonb_build_object('default_capacity', v_default, 'days', v_days);
end;
$$;

-- 2. pedidos de um dia
create or replace function public.admin_agenda_day_orders(p_day_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'order_id', o.id,
             'status', o.status,
             'production_stage', o.production_stage,
             'is_manual', o.is_manual,
             'slot_time', s.slot_time,
             'customer_name', c.name,
             'customer_phone', c.phone,
             'total_cents', o.total_cents,
             'notes', o.notes,
             'points', (
               select coalesce(sum(r.points), 0)::integer
                 from public.production_reservations r
                where r.order_id = o.id
             ),
             'items', (
               select coalesce(jsonb_agg(
                        jsonb_build_object(
                          'product_name', oi.product_name,
                          'flavor_name', oi.flavor_name,
                          'quantity', oi.quantity,
                          'image_path', p.image_path
                        ) order by oi.created_at
                      ), '[]'::jsonb)
                 from public.order_items oi
                 left join public.products p on p.id = oi.product_id
                where oi.order_id = o.id
             )
           ) order by s.slot_time, o.created_at
         ), '[]'::jsonb)
    into v_result
    from public.orders o
    join public.pickup_slots s on s.id = o.pickup_slot_id
    join public.customers c on c.id = o.customer_id
   where s.production_day_id = p_day_id
     and (o.status in ('confirmed', 'completed')
          or (o.status = 'pending' and o.hold_expires_at > now()));

  return v_result;
end;
$$;

-- 3. capacidade do dia (nulo = volta ao padrao)
create or replace function public.admin_set_day_capacity(p_day_id uuid, p_capacity integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if p_capacity is not null and (p_capacity < 0 or p_capacity > 200) then
    raise exception 'A capacidade deve ficar entre 0 e 200 pontos.';
  end if;

  update public.production_days
     set capacity_points = p_capacity
   where id = p_day_id;

  if not found then
    raise exception 'Dia nao encontrado.';
  end if;

  return jsonb_build_object('day_id', p_day_id, 'capacity', public.day_capacity(p_day_id));
end;
$$;

-- 4. observacoes do dia
create or replace function public.admin_set_day_notes(p_day_id uuid, p_notes text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if length(coalesce(p_notes, '')) > 500 then
    raise exception 'As observacoes passaram de 500 caracteres.';
  end if;

  update public.production_days
     set notes = nullif(btrim(coalesce(p_notes, '')), '')
   where id = p_day_id;

  if not found then
    raise exception 'Dia nao encontrado.';
  end if;

  return jsonb_build_object('day_id', p_day_id);
end;
$$;

-- 5. catalogo para o encaixe
create or replace function public.admin_agenda_catalog()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'product_id', p.id,
             'name', p.name,
             'size_label', p.size_label,
             'price_cents', p.price_cents,
             'points', p.production_points,
             'is_ready_made', p.is_ready_made,
             'flavors', (
               select coalesce(jsonb_agg(
                        jsonb_build_object('flavor_id', f.id, 'name', f.name, 'price_cents', f.price_cents)
                        order by f.name
                      ), '[]'::jsonb)
                 from public.product_flavors f
                where f.product_id = p.id and f.active
             ),
             'addons', (
               select coalesce(jsonb_agg(
                        jsonb_build_object('addon_id', a.id, 'name', a.name, 'price_cents', a.price_cents)
                        order by a.sort_order, a.name
                      ), '[]'::jsonb)
                 from public.addons a
                 join public.product_addons pa on pa.addon_id = a.id
                where pa.product_id = p.id and a.active
             )
           ) order by p.name
         ), '[]'::jsonb)
    into v_result
    from public.products p
   where p.active
     and p.deleted_at is null
     and not coalesce(p.price_on_request, false);

  return v_result;
end;
$$;

-- 6. encaixe: pedido manual ja confirmado, sem as regras de prazo/horario do site
create or replace function public.admin_create_manual_order(
  p_day_id uuid,
  p_time time without time zone,
  p_name text,
  p_phone text,
  p_items jsonb,
  p_notes text default null,
  p_deposit_cents integer default null,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_day record;
  v_slot_id uuid;
  v_customer_id uuid;
  v_order_id uuid;
  v_item_id uuid;
  v_el jsonb;
  v_prod record;
  v_qty integer;
  v_has_flavors boolean;
  v_flavor_name text;
  v_flavor_price integer;
  v_addon_ids uuid[];
  v_addon_count integer;
  v_addon_sum integer;
  v_addon_json jsonb;
  v_unit integer;
  v_lines jsonb := '[]'::jsonb;
  v_line jsonb;
  v_total integer := 0;
  v_points integer := 0;
  v_available integer;
  v_deposit integer := 0;
  v_over boolean := false;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if length(v_name) < 2 or length(v_name) > 100 then
    raise exception 'Informe o nome do cliente.';
  end if;

  if length(v_phone) >= 12 and left(v_phone, 2) = '55' then
    v_phone := substr(v_phone, 3);
  end if;

  if length(v_phone) not in (10, 11) then
    raise exception 'Informe um telefone valido com DDD.';
  end if;

  if p_time is null then
    raise exception 'Informe o horario de retirada.';
  end if;

  if length(coalesce(p_notes, '')) > 500 then
    raise exception 'As observacoes passaram de 500 caracteres.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'Adicione pelo menos um produto (ate 30 itens).';
  end if;

  -- tranca o dia (mesma tranca do create_order)
  select id, production_date, is_open
    into v_day
    from public.production_days
   where id = p_day_id
     for update;

  if not found then
    raise exception 'Dia nao encontrado.';
  end if;

  if not v_day.is_open then
    raise exception 'Esse dia esta fechado. Reabra o dia antes de encaixar.';
  end if;

  -- itens
  for v_el in select t.value from jsonb_array_elements(p_items) as t loop
    v_qty := coalesce((v_el->>'quantity')::integer, 0);

    if v_qty < 1 or v_qty > 100 then
      raise exception 'Quantidade invalida.';
    end if;

    select p.id, p.name, p.price_cents, p.production_points, p.is_ready_made,
           p.price_on_request, p.active, p.deleted_at
      into v_prod
      from public.products p
     where p.id = (v_el->>'product_id')::uuid;

    if not found or not v_prod.active or v_prod.deleted_at is not null then
      raise exception 'Um dos produtos nao esta mais disponivel.';
    end if;

    if coalesce(v_prod.price_on_request, false) then
      raise exception 'Bolo personalizado (valor a combinar) nao entra no encaixe.';
    end if;

    -- sabor
    v_flavor_name := null;
    v_flavor_price := null;

    select exists (
             select 1 from public.product_flavors x
              where x.product_id = v_prod.id and x.active
           )
      into v_has_flavors;

    if nullif(v_el->>'flavor_id', '') is not null then
      select f.name, f.price_cents
        into v_flavor_name, v_flavor_price
        from public.product_flavors f
       where f.id = (v_el->>'flavor_id')::uuid
         and f.product_id = v_prod.id
         and f.active;

      if not found then
        raise exception 'Um dos sabores nao esta disponivel para %.', v_prod.name;
      end if;
    elsif v_has_flavors then
      raise exception 'Escolha o sabor de %.', v_prod.name;
    end if;

    -- adicionais
    select coalesce(array_agg(t.v::uuid), '{}'::uuid[])
      into v_addon_ids
      from jsonb_array_elements_text(
             case when jsonb_typeof(v_el->'addon_ids') = 'array'
                  then v_el->'addon_ids' else '[]'::jsonb end
           ) as t(v);

    v_addon_count := 0;
    v_addon_sum := 0;
    v_addon_json := '[]'::jsonb;

    if cardinality(v_addon_ids) > 0 then
      if cardinality(v_addon_ids) > 10 then
        raise exception 'Adicionais demais em %.', v_prod.name;
      end if;

      select count(*)::integer,
             coalesce(sum(a.price_cents), 0)::integer,
             coalesce(
               jsonb_agg(
                 jsonb_build_object('addon_id', a.id, 'name', a.name, 'price_cents', a.price_cents)
                 order by a.sort_order, a.name
               ),
               '[]'::jsonb
             )
        into v_addon_count, v_addon_sum, v_addon_json
        from public.addons a
        join public.product_addons pa
          on pa.addon_id = a.id and pa.product_id = v_prod.id
       where a.id = any (v_addon_ids) and a.active;

      if v_addon_count <> (select count(distinct u) from unnest(v_addon_ids) u) then
        raise exception 'Um dos adicionais nao esta disponivel para %.', v_prod.name;
      end if;
    end if;

    v_unit := coalesce(v_flavor_price, v_prod.price_cents) + v_addon_sum;
    v_total := v_total + v_unit * v_qty;

    if not v_prod.is_ready_made then
      v_points := v_points + v_prod.production_points * v_qty;
    end if;

    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'product_id', v_prod.id,
      'product_name', v_prod.name,
      'flavor_name', v_flavor_name,
      'unit_price_cents', v_unit,
      'quantity', v_qty,
      'points', v_prod.production_points,
      'addons', v_addon_json
    ));
  end loop;

  -- capacidade: avisa (e so passa com p_force)
  if v_points > 0 then
    v_available := public.day_available_points(p_day_id);

    if v_points > v_available then
      if not coalesce(p_force, false) then
        raise exception 'Capacidade excedida: pontos livres %, necessarios %.', v_available, v_points;
      end if;
      v_over := true;
    end if;
  end if;

  -- sinal
  if v_total > 0 then
    v_deposit := coalesce(p_deposit_cents, (v_total + 1) / 2);

    if v_deposit < 0 or v_deposit > v_total then
      raise exception 'Sinal invalido. Deve ficar entre 0 e o total do pedido (% centavos).', v_total;
    end if;
  end if;

  -- horario (se nao existir, cria desligado para o site nao oferecer)
  select s.id into v_slot_id
    from public.pickup_slots s
   where s.production_day_id = p_day_id and s.slot_time = p_time;

  if not found then
    insert into public.pickup_slots (production_day_id, slot_time, active)
    values (p_day_id, p_time, false)
    returning id into v_slot_id;
  end if;

  -- cliente
  insert into public.customers (name, phone)
  values (v_name, v_phone)
  on conflict (phone) do update set phone = excluded.phone
  returning id into v_customer_id;

  -- pedido ja confirmado
  insert into public.orders (customer_id, pickup_slot_id, status, total_cents, notes,
                             hold_expires_at, is_express, price_on_request, is_manual)
  values (v_customer_id, v_slot_id, 'confirmed', v_total,
          nullif(btrim(coalesce(p_notes, '')), ''), null, false, false, true)
  returning id into v_order_id;

  for v_line in select t.l from jsonb_array_elements(v_lines) as t(l) loop
    insert into public.order_items
      (order_id, product_id, product_name, flavor_name, unit_price_cents, quantity, points_per_unit)
    values (v_order_id,
            (v_line->>'product_id')::uuid,
            v_line->>'product_name',
            v_line->>'flavor_name',
            (v_line->>'unit_price_cents')::integer,
            (v_line->>'quantity')::integer,
            (v_line->>'points')::integer)
    returning id into v_item_id;

    insert into public.order_item_addons (order_item_id, addon_id, addon_name, unit_price_cents)
    select v_item_id,
           (a->>'addon_id')::uuid,
           a->>'name',
           (a->>'price_cents')::integer
      from jsonb_array_elements(v_line->'addons') a;
  end loop;

  if v_points > 0 then
    insert into public.production_reservations (order_id, production_day_id, points)
    values (v_order_id, p_day_id, v_points);
  end if;

  if v_deposit > 0 then
    insert into public.payments (order_id, amount_cents, status, confirmed_at, confirmed_by)
    values (v_order_id, v_deposit, 'confirmed', now(), auth.uid());
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'total_cents', v_total,
    'paid_cents', v_deposit,
    'points', v_points,
    'over_capacity', v_over
  );
end;
$$;

-- permissoes
revoke all on function public.admin_agenda_overview(date, date) from public, anon;
revoke all on function public.admin_agenda_day_orders(uuid) from public, anon;
revoke all on function public.admin_set_day_capacity(uuid, integer) from public, anon;
revoke all on function public.admin_set_day_notes(uuid, text) from public, anon;
revoke all on function public.admin_agenda_catalog() from public, anon;
revoke all on function public.admin_create_manual_order(uuid, time without time zone, text, text, jsonb, text, integer, boolean) from public, anon;

grant execute on function public.admin_agenda_overview(date, date) to authenticated;
grant execute on function public.admin_agenda_day_orders(uuid) to authenticated;
grant execute on function public.admin_set_day_capacity(uuid, integer) to authenticated;
grant execute on function public.admin_set_day_notes(uuid, text) to authenticated;
grant execute on function public.admin_agenda_catalog() to authenticated;
grant execute on function public.admin_create_manual_order(uuid, time without time zone, text, text, jsonb, text, integer, boolean) to authenticated;