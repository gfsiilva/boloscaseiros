-- Financeiro: pedido cancelado fica fora das entradas/resultado e aparece so como "cancelado".

create or replace function public.admin_finance_overview(p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from date;
  v_to date;
  v_received bigint;
  v_orders integer;
  v_canc_cents bigint;
  v_canc_orders integer;
  v_expenses bigint;
  v_cats jsonb;
  v_series jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  if p_month is null then
    raise exception 'Informe o mes.';
  end if;

  v_from := date_trunc('month', p_month)::date;
  v_to := (v_from + interval '1 month' - interval '1 day')::date;

  -- entradas: so pedidos que NAO foram cancelados
  select coalesce(sum(p.amount_cents), 0), count(distinct p.order_id)::integer
    into v_received, v_orders
    from public.payments p
    join public.orders o on o.id = p.order_id
   where p.status = 'confirmed'
     and o.status <> 'cancelled'
     and (p.confirmed_at at time zone 'America/Sao_Paulo')::date between v_from and v_to;

  -- cancelados (so informativo)
  select coalesce(sum(p.amount_cents), 0), count(distinct p.order_id)::integer
    into v_canc_cents, v_canc_orders
    from public.payments p
    join public.orders o on o.id = p.order_id
   where p.status = 'confirmed'
     and o.status = 'cancelled'
     and (p.confirmed_at at time zone 'America/Sao_Paulo')::date between v_from and v_to;

  select coalesce(sum(e.amount_cents), 0)
    into v_expenses
    from public.expenses e
   where e.spent_on between v_from and v_to;

  select coalesce(jsonb_agg(x.obj order by x.cents desc), '[]'::jsonb)
    into v_cats
    from (
      select sum(e.amount_cents) as cents,
             jsonb_build_object(
               'key', e.category,
               'name', coalesce(k.name, e.category),
               'cents', sum(e.amount_cents)
             ) as obj
        from public.expenses e
        left join public.expense_categories k on k.key = e.category
       where e.spent_on between v_from and v_to
       group by e.category, k.name
    ) x;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'month', t.d,
             'received_cents', t.rec,
             'expenses_cents', t.desp
           ) order by t.d
         ), '[]'::jsonb)
    into v_series
    from (
      select s.d,
             (select coalesce(sum(p.amount_cents), 0)
                from public.payments p
                join public.orders o on o.id = p.order_id
               where p.status = 'confirmed'
                 and o.status <> 'cancelled'
                 and (p.confirmed_at at time zone 'America/Sao_Paulo')::date >= s.d
                 and (p.confirmed_at at time zone 'America/Sao_Paulo')::date < (s.d + interval '1 month')::date
             ) as rec,
             (select coalesce(sum(e.amount_cents), 0)
                from public.expenses e
               where e.spent_on >= s.d
                 and e.spent_on < (s.d + interval '1 month')::date
             ) as desp
        from (
          select (v_from - make_interval(months => g.i))::date as d
            from generate_series(0, 5) as g(i)
        ) s
    ) t;

  return jsonb_build_object(
    'month', v_from,
    'received_cents', v_received,
    'expenses_cents', v_expenses,
    'result_cents', v_received - v_expenses,
    'orders', v_orders,
    'cancelled_cents', v_canc_cents,
    'cancelled_orders', v_canc_orders,
    'by_category', v_cats,
    'series', v_series
  );
end;
$$;

create or replace function public.admin_finance_entries(p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from date;
  v_to date;
  v_result jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  if p_month is null then
    raise exception 'Informe o mes.';
  end if;

  v_from := date_trunc('month', p_month)::date;
  v_to := (v_from + interval '1 month' - interval '1 day')::date;

  select coalesce(jsonb_agg(x.obj order by x.dt desc, x.created desc), '[]'::jsonb)
    into v_result
    from (
      -- entradas e cancelados (mesma origem, o status do pedido separa)
      select (p.confirmed_at at time zone 'America/Sao_Paulo')::date as dt,
             p.created_at as created,
             jsonb_build_object(
               'kind', case when o.status = 'cancelled' then 'cancelado' else 'entrada' end,
               'date', (p.confirmed_at at time zone 'America/Sao_Paulo')::date,
               'description', 'Pedido de ' || c.name,
               'category', 'Vendas'::text,
               'amount_cents', p.amount_cents,
               'expense_id', null::uuid
             ) as obj
        from public.payments p
        join public.orders o on o.id = p.order_id
        join public.customers c on c.id = o.customer_id
       where p.status = 'confirmed'
         and (p.confirmed_at at time zone 'America/Sao_Paulo')::date between v_from and v_to
      union all
      select e.spent_on as dt,
             e.created_at as created,
             jsonb_build_object(
               'kind', 'despesa'::text,
               'date', e.spent_on,
               'description', e.description,
               'category', coalesce(k.name, e.category),
               'amount_cents', e.amount_cents,
               'expense_id', e.id
             ) as obj
        from public.expenses e
        left join public.expense_categories k on k.key = e.category
       where e.spent_on between v_from and v_to
    ) x;

  return v_result;
end;
$$;