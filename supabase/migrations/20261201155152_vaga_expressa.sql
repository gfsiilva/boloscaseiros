-- Vaga expressa: 1 pedido por dia de retirada pode levar um Especial em 24 h (em vez de 72 h).
alter table public.business_settings
  add column if not exists express_lead_time_hours integer not null default 24
  check (express_lead_time_hours between 1 and 168);

alter table public.business_settings
  add column if not exists express_slots_per_day integer not null default 1
  check (express_slots_per_day between 0 and 20);

alter table public.orders
  add column if not exists is_express boolean not null default false;

-- Primeiro instante possivel usando a vaga expressa. null = nada a acelerar.
create or replace function public.express_earliest_pickup(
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
  v_hours integer;
  v_slots integer;
  v_max_lead integer;
  v_capped integer;
  v_cutoff time;
  v_local timestamp;
begin
  select express_lead_time_hours, express_slots_per_day
    into v_hours, v_slots
    from public.business_settings
   limit 1;

  if not found or v_slots < 1 then
    return null;
  end if;

  select coalesce(max(preparation_lead_time_hours), 0),
         coalesce(max(least(preparation_lead_time_hours, v_hours)), 0),
         min(daily_cutoff_time)
    into v_max_lead, v_capped, v_cutoff
    from public.products
   where id = any(p_product_ids);

  if v_max_lead <= v_hours then
    return null;
  end if;

  v_local := p_now at time zone 'America/Sao_Paulo';

  if v_cutoff is not null and v_local::time > v_cutoff then
    v_local := date_trunc('day', v_local) + interval '1 day';
  end if;

  return (v_local + make_interval(hours => v_capped)) at time zone 'America/Sao_Paulo';
end;
$$;

revoke all on function public.express_earliest_pickup(uuid[], timestamptz) from public, anon, authenticated;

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
  v_day_id uuid;
  v_morning_end time;
  v_eve_cutoff time;
  v_capacity integer;
  v_express_slots integer;
  v_cart_weight integer;
  v_quick boolean;
  v_used integer;
  v_ids uuid[];
  v_pickup_at timestamptz;
  v_normal timestamptz;
  v_express timestamptz;
  v_express_used integer;
begin
  select s.slot_time, d.production_date, d.id
    into v_slot_time, v_date, v_day_id
    from public.pickup_slots s
    join public.production_days d on d.id = s.production_day_id
   where s.id = p_slot_id;

  if not found then
    return null;
  end if;

  select morning_end_time, eve_cutoff_time, slot_capacity_weight, express_slots_per_day
    into v_morning_end, v_eve_cutoff, v_capacity, v_express_slots
    from public.business_settings
   limit 1;

  v_pickup_at := ((v_date + v_slot_time) at time zone 'America/Sao_Paulo');

  select coalesce(array_agg(p.id), '{}'::uuid[])
    into v_ids
    from (
      select distinct (e->>'product_id')::uuid as pid
        from jsonb_array_elements(p_items) e
    ) i
    join public.products p on p.id = i.pid
   where not p.is_ready_made;

  v_normal := public.earliest_pickup(v_ids, p_now);

  if v_pickup_at < v_normal then
    v_express := public.express_earliest_pickup(v_ids, p_now);

    if v_express is not null and v_pickup_at >= v_express then
      select count(*)::integer
        into v_express_used
        from public.orders o
        join public.pickup_slots s2 on s2.id = o.pickup_slot_id
       where s2.production_day_id = v_day_id
         and o.is_express
         and (o.status = 'confirmed'
              or (o.status = 'pending' and o.hold_expires_at > now()));

      if v_express_used >= v_express_slots then
        return 'expressa_ocupada';
      end if;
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

create or replace function public.create_order(
  p_name text,
  p_phone text,
  p_pickup_slot_id uuid,
  p_items jsonb,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_hold_hours integer;
  v_max_pending integer;
  v_slot record;
  v_item record;
  v_stock record;
  v_line record;
  v_stock_left integer;
  v_product_ids uuid[] := '{}';
  v_lines jsonb := '[]'::jsonb;
  v_unit integer;
  v_total integer := 0;
  v_points integer := 0;
  v_pickup_at timestamptz;
  v_earliest timestamptz;
  v_customer_id uuid;
  v_pending integer;
  v_available integer;
  v_order_id uuid;
  v_order_item_id uuid;
  v_expires timestamptz;
  v_addon_count integer;
  v_addon_sum integer;
  v_addon_json jsonb;
  v_slot_problem text;
  v_express_at timestamptz;
  v_is_express boolean := false;
begin
  -- 1. nome e telefone
  if length(v_name) < 2 or length(v_name) > 100 then
    raise exception 'Informe seu nome.';
  end if;

  if length(v_phone) >= 12 and left(v_phone, 2) = '55' then
    v_phone := substr(v_phone, 3);
  end if;

  if length(v_phone) not in (10, 11) then
    raise exception 'Informe um telefone valido com DDD.';
  end if;

  if length(coalesce(p_notes, '')) > 500 then
    raise exception 'As observacoes passaram de 500 caracteres.';
  end if;

  -- 2. carrinho
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'O carrinho esta invalido.';
  end if;

  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'O carrinho esta vazio ou grande demais.';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_items) e
     where (e->>'product_id') is null
        or coalesce((e->>'quantity')::integer, 0) < 1
  ) then
    raise exception 'Cada item precisa de produto e quantidade maior que zero.';
  end if;

  -- addon_ids, quando existe, precisa ser uma lista (ou null)
  if exists (
    select 1
      from jsonb_array_elements(p_items) e
     where jsonb_typeof(e->'addon_ids') not in ('array', 'null')
  ) then
    raise exception 'Os adicionais do carrinho estao invalidos.';
  end if;

  -- 3. regras da loja
  select reservation_hold_hours, max_pending_orders_per_phone
    into v_hold_hours, v_max_pending
    from public.business_settings
   limit 1;

  if not found then
    raise exception 'Configuracao da loja ausente.';
  end if;

  -- 4. horario e dia
  select s.active as slot_active, s.slot_time, d.id as day_id, d.production_date, d.is_open
    into v_slot
    from public.pickup_slots s
    join public.production_days d on d.id = s.production_day_id
   where s.id = p_pickup_slot_id;

  if not found then
    raise exception 'Esse horario de retirada nao existe.';
  end if;

  if not v_slot.slot_active or not v_slot.is_open then
    raise exception 'Esse horario de retirada nao esta disponivel.';
  end if;

  -- 5. produtos, sabores e adicionais: preco, pontos e limites vem do banco
  for v_item in
    select i.product_id, i.flavor_id, i.addon_ids, i.qty,
           sum(i.qty) over (partition by i.product_id)::integer as product_qty,
           p.id as found_id, p.name, p.price_cents, p.production_points,
           p.max_per_order, p.active, p.deleted_at, p.is_ready_made,
           f.id as found_flavor_id, f.name as flavor_name,
           f.price_cents as flavor_price, f.active as flavor_active,
           f.product_id as flavor_product_id,
           exists (
             select 1 from public.product_flavors x
              where x.product_id = i.product_id and x.active
           ) as has_flavors
      from (
        select x.product_id, x.flavor_id, x.addon_ids,
               sum(x.qty)::integer as qty
          from (
            select (e->>'product_id')::uuid as product_id,
                   nullif(e->>'flavor_id', '')::uuid as flavor_id,
                   coalesce(
                     (select array_agg(t.v::uuid order by t.v::uuid)
                        from jsonb_array_elements_text(
                               case when jsonb_typeof(e->'addon_ids') = 'array'
                                    then e->'addon_ids' else '[]'::jsonb end
                             ) as t(v)),
                     '{}'::uuid[]
                   ) as addon_ids,
                   (e->>'quantity')::integer as qty
              from jsonb_array_elements(p_items) e
          ) x
         group by x.product_id, x.flavor_id, x.addon_ids
      ) i
      left join public.products p on p.id = i.product_id
      left join public.product_flavors f on f.id = i.flavor_id
  loop
    if v_item.found_id is null or not v_item.active or v_item.deleted_at is not null then
      raise exception 'Um dos produtos nao esta mais disponivel.';
    end if;

    if v_item.product_qty > v_item.max_per_order then
      raise exception 'Quantidade acima do maximo por pedido para %.', v_item.name;
    end if;

    if v_item.has_flavors and v_item.flavor_id is null then
      raise exception 'Escolha o sabor de %.', v_item.name;
    end if;

    if v_item.flavor_id is not null and (
      v_item.found_flavor_id is null
      or v_item.flavor_product_id <> v_item.product_id
      or not v_item.flavor_active
    ) then
      raise exception 'Um dos sabores nao esta disponivel.';
    end if;

    -- adicionais deste item: existem, ativos, aceitos pelo produto, sem repeticao
    v_addon_count := 0;
    v_addon_sum := 0;
    v_addon_json := '[]'::jsonb;

    if cardinality(v_item.addon_ids) > 0 then
      if cardinality(v_item.addon_ids) > 10 then
        raise exception 'Adicionais demais em %.', v_item.name;
      end if;

      if (select count(distinct u) from unnest(v_item.addon_ids) u)
         <> cardinality(v_item.addon_ids) then
        raise exception 'Adicional repetido em %.', v_item.name;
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
          on pa.addon_id = a.id and pa.product_id = v_item.product_id
       where a.id = any (v_item.addon_ids) and a.active;

      if v_addon_count <> cardinality(v_item.addon_ids) then
        raise exception 'Um dos adicionais nao esta disponivel para %.', v_item.name;
      end if;
    end if;

    v_unit := coalesce(v_item.flavor_price, v_item.price_cents) + v_addon_sum;
    v_total := v_total + v_unit * v_item.qty;

    -- pronta entrega nao gasta pontos e nao entra no calculo do prazo
    -- (adicionais nunca gastam pontos)
    if not v_item.is_ready_made then
      v_points := v_points + v_item.production_points * v_item.qty;
      v_product_ids := v_product_ids || v_item.product_id;
    end if;

    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'product_id', v_item.product_id,
      'product_name', v_item.name,
      'flavor_name', v_item.flavor_name,
      'unit_price_cents', v_unit,
      'quantity', v_item.qty,
      'points', v_item.production_points,
      'ready_made', v_item.is_ready_made,
      'addons', v_addon_json
    ));
  end loop;

  -- 6. prazo minimo (so das encomendas; sem encomenda, vale "nao pode ser no passado")
  v_pickup_at := (v_slot.production_date + v_slot.slot_time) at time zone 'America/Sao_Paulo';
  v_earliest := public.earliest_pickup(v_product_ids);
  v_express_at := public.express_earliest_pickup(v_product_ids);

  if v_express_at is not null and v_express_at < v_earliest then
    v_is_express := v_pickup_at >= v_express_at and v_pickup_at < v_earliest;
    v_earliest := v_express_at;
  end if;

  if v_pickup_at < v_earliest then
    raise exception 'Prazo insuficiente. A primeira retirada possivel e %.',
      to_char(v_earliest at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI');
  end if;

  -- 7. cliente (um telefone = um cliente) e limite de pendentes
  insert into public.customers (name, phone)
  values (v_name, v_phone)
  on conflict (phone) do update set phone = excluded.phone
  returning id into v_customer_id;

  select count(*) into v_pending
    from public.orders
   where customer_id = v_customer_id
     and status = 'pending'
     and hold_expires_at > now();

  if v_pending >= v_max_pending then
    raise exception 'Voce ja tem pedidos aguardando confirmacao. Aguarde a resposta da loja.';
  end if;

  -- 8. TRANCA O DIA; so depois olha pontos e estoque
  perform 1 from public.production_days where id = v_slot.day_id for update;

  -- regras de horario (manha com limite de vespera e capacidade); o dia ja esta trancado
  v_slot_problem := public.slot_rule_problem(p_pickup_slot_id, p_items, now());

  if v_slot_problem = 'manha_encerrada' then
    raise exception 'Esse horario so aceita pedidos feitos ate as 19h do dia anterior.';
  elsif v_slot_problem = 'horario_cheio' then
    raise exception 'Esse horario ja esta cheio. Escolha outro horario.';
  elsif v_slot_problem = 'expressa_ocupada' then
    raise exception 'A vaga de encomenda rapida desse dia ja foi reservada. Escolha uma data mais adiante.';
  end if;


  if v_points > 0 then
    v_available := public.day_available_points(v_slot.day_id);

    if v_points > v_available then
      raise exception 'Nao ha vagas suficientes nesse dia. Pontos livres: %, necessarios: %.',
        v_available, v_points;
    end if;
  end if;

  for v_stock in
    select (l->>'product_id')::uuid as product_id,
           min(l->>'product_name') as product_name,
           sum((l->>'quantity')::integer)::integer as qty
      from jsonb_array_elements(v_lines) l
     where (l->>'ready_made')::boolean
     group by 1
  loop
    v_stock_left := public.ready_available(v_slot.day_id, v_stock.product_id);

    if v_stock.qty > v_stock_left then
      raise exception 'Pronta entrega insuficiente para %. Restam: %.',
        v_stock.product_name, greatest(v_stock_left, 0);
    end if;
  end loop;

  -- 9. grava tudo
  v_expires := now() + make_interval(hours => v_hold_hours);

  insert into public.orders (customer_id, pickup_slot_id, total_cents, notes, hold_expires_at, is_express)
  values (v_customer_id, p_pickup_slot_id, v_total,
          nullif(btrim(coalesce(p_notes, '')), ''), v_expires, v_is_express)
  returning id into v_order_id;

  -- um item por vez, para ligar o recibo dos adicionais ao item certo
  for v_line in
    select t.line from jsonb_array_elements(v_lines) as t(line)
  loop
    insert into public.order_items
      (order_id, product_id, product_name, flavor_name, unit_price_cents, quantity, points_per_unit)
    values (v_order_id,
            (v_line.line->>'product_id')::uuid,
            v_line.line->>'product_name',
            v_line.line->>'flavor_name',
            (v_line.line->>'unit_price_cents')::integer,
            (v_line.line->>'quantity')::integer,
            (v_line.line->>'points')::integer)
    returning id into v_order_item_id;

    insert into public.order_item_addons (order_item_id, addon_id, addon_name, unit_price_cents)
    select v_order_item_id,
           (a->>'addon_id')::uuid,
           a->>'name',
           (a->>'price_cents')::integer
      from jsonb_array_elements(v_line.line->'addons') a;
  end loop;

  if v_points > 0 then
    insert into public.production_reservations (order_id, production_day_id, points)
    values (v_order_id, v_slot.day_id, v_points);
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'total_cents', v_total,
    'deposit_cents', (v_total + 1) / 2,
    'hold_expires_at', v_expires
  );
end;
$$;

revoke all on function public.create_order(text, text, uuid, jsonb, text) from public;
grant execute on function public.create_order(text, text, uuid, jsonb, text) to anon, authenticated;


create or replace function public.available_pickup_options(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window integer;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_product_ids uuid[] := '{}';
  v_points integer := 0;
  v_ready jsonb := '[]'::jsonb;
  v_item record;
  v_earliest timestamptz;
  v_result jsonb;
  v_express timestamptz;
begin
  -- carrinho (mesmas conferencias da create_order; sabor nao muda pontos nem prazo)
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'O carrinho esta invalido.';
  end if;

  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'O carrinho esta vazio ou grande demais.';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_items) e
     where (e->>'product_id') is null
        or coalesce((e->>'quantity')::integer, 0) < 1
  ) then
    raise exception 'Cada item precisa de produto e quantidade maior que zero.';
  end if;

  select booking_window_days into v_window from public.business_settings limit 1;

  if not found then
    raise exception 'Configuracao da loja ausente.';
  end if;

  -- produtos: encomenda gasta pontos e entra no prazo; pronta entrega usa estoque
  for v_item in
    select i.product_id, i.qty, p.id as found_id, p.name, p.production_points,
           p.active, p.deleted_at, p.is_ready_made
      from (
        select (e->>'product_id')::uuid as product_id,
               sum((e->>'quantity')::integer)::integer as qty
          from jsonb_array_elements(p_items) e
         group by 1
      ) i
      left join public.products p on p.id = i.product_id
  loop
    if v_item.found_id is null or not v_item.active or v_item.deleted_at is not null then
      raise exception 'Um dos produtos nao esta mais disponivel.';
    end if;

    if v_item.is_ready_made then
      v_ready := v_ready || jsonb_build_array(jsonb_build_object(
        'product_id', v_item.product_id, 'qty', v_item.qty));
    else
      v_points := v_points + v_item.production_points * v_item.qty;
      v_product_ids := v_product_ids || v_item.product_id;
    end if;
  end loop;

  -- primeiro instante possivel (mesma regra da create_order)
  v_earliest := public.earliest_pickup(v_product_ids);
  v_express := public.express_earliest_pickup(v_product_ids);

  if v_express is not null and v_express < v_earliest then
    v_earliest := v_express;
  end if;
  v_express := public.express_earliest_pickup(v_product_ids);

  if v_express is not null and v_express < v_earliest then
    v_earliest := v_express;
  end if;

  -- dias e horarios, cada horario com ok e motivo
  select coalesce(jsonb_agg(y.day_json order by y.production_date), '[]'::jsonb)
    into v_result
    from (
      select x.production_date,
             jsonb_build_object(
               'date', x.production_date,
               'slots', (
                 select jsonb_agg(jsonb_build_object(
                          'slot_id', s.id,
                          'time', to_char(s.slot_time, 'HH24:MI'),
                          'ok', r.reason is null,
                          'reason', r.reason
                        ) order by s.slot_time)
                   from public.pickup_slots s
                  cross join lateral (
                    select case
                      when ((x.production_date + s.slot_time) at time zone 'America/Sao_Paulo') < v_earliest then 'prazo'
                      when not x.points_ok then 'sem_pontos'
                      when not x.stock_ok then 'sem_estoque'
                      else public.slot_rule_problem(s.id, p_items)
                    end as reason
                  ) r
                  where s.production_day_id = x.day_id and s.active
               )
             ) as day_json
        from (
          select d.id as day_id, d.production_date,
                 (v_points = 0 or public.day_available_points(d.id) >= v_points) as points_ok,
                 not exists (
                   select 1 from jsonb_array_elements(v_ready) rd
                    where public.ready_available(d.id, (rd->>'product_id')::uuid)
                          < (rd->>'qty')::integer
                 ) as stock_ok
            from public.production_days d
           where d.is_open
             and d.production_date between v_today and v_today + v_window
             and exists (select 1 from public.pickup_slots s2
                          where s2.production_day_id = d.id and s2.active)
        ) x
    ) y;

  return v_result;
end;
$$;

revoke all on function public.available_pickup_options(jsonb) from public, anon;
grant execute on function public.available_pickup_options(jsonb) to anon, authenticated;




