-- Financeiro: categorias de despesa editaveis, visao do mes, extrato e serie de 6 meses.

create table if not exists public.expense_categories (
  key text primary key,
  name text not null,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists expense_categories_name_uidx
  on public.expense_categories (lower(name));

alter table public.expense_categories enable row level security;
revoke all on table public.expense_categories from anon, authenticated;

insert into public.expense_categories (key, name, sort_order) values
  ('ingredientes', U&'Ingredientes', 1),
  ('embalagem', U&'Embalagens', 2),
  ('gas_energia', U&'Utilidades (luz, \00e1gua, g\00e1s)', 3),
  ('transporte', U&'Transporte', 4),
  ('outros', U&'Outros', 5)
on conflict (key) do nothing;

-- tira o check antigo da coluna category (lista fixa) e liga na tabela de categorias
do $$
declare
  r record;
begin
  for r in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'public.expenses'::regclass
       and c.contype = 'c'
       and pg_get_constraintdef(c.oid) ilike '%category%'
  loop
    execute format('alter table public.expenses drop constraint %I', r.conname);
  end loop;
end
$$;

alter table public.expenses drop constraint if exists expenses_category_fkey;
alter table public.expenses
  add constraint expenses_category_fkey
  foreign key (category) references public.expense_categories (key);

-- 1. lancar despesa (mesma assinatura de antes, agora valida na tabela de categorias)
create or replace function public.admin_add_expense(
  p_spent_on date,
  p_category text,
  p_amount_cents integer,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  if p_spent_on is null
     or p_spent_on > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Informe uma data de hoje ou anterior.';
  end if;

  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'Informe um valor maior que zero.';
  end if;

  if p_category is null or not exists (
    select 1 from public.expense_categories k where k.key = p_category and k.active
  ) then
    raise exception 'Categoria invalida.';
  end if;

  if char_length(btrim(coalesce(p_description, ''))) > 200 then
    raise exception 'A descricao pode ter no maximo 200 caracteres.';
  end if;

  insert into public.expenses (spent_on, category, amount_cents, description, created_by)
  values (p_spent_on, p_category, p_amount_cents,
          nullif(btrim(coalesce(p_description, '')), ''), auth.uid())
  returning id into v_id;

  return v_id;
end;
$$;

-- 2. visao do mes (cartoes, rosca, serie de 6 meses)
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

  select coalesce(sum(p.amount_cents), 0), count(distinct p.order_id)::integer
    into v_received, v_orders
    from public.payments p
   where p.status = 'confirmed'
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
               where p.status = 'confirmed'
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
    'by_category', v_cats,
    'series', v_series
  );
end;
$$;

-- 3. extrato do mes (entradas + despesas, do mais novo pro mais antigo)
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
      select (p.confirmed_at at time zone 'America/Sao_Paulo')::date as dt,
             p.created_at as created,
             jsonb_build_object(
               'kind', 'entrada'::text,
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

-- 4. categorias de despesa
create or replace function public.admin_list_expense_categories()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  return coalesce((
    select jsonb_agg(
             jsonb_build_object(
               'key', c.key,
               'name', c.name,
               'active', c.active,
               'used', (select count(*)::integer from public.expenses e where e.category = c.key)
             ) order by c.sort_order, c.name
           )
      from public.expense_categories c
  ), '[]'::jsonb);
end;
$$;

-- p_key nulo = cria categoria nova
create or replace function public.admin_save_expense_category(
  p_key text,
  p_name text,
  p_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_key text;
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 40 then
    raise exception 'O nome da categoria deve ter de 2 a 40 letras.';
  end if;

  if exists (
    select 1 from public.expense_categories c
     where lower(c.name) = lower(v_name) and c.key is distinct from p_key
  ) then
    raise exception 'Ja existe uma categoria com esse nome.';
  end if;

  if p_key is null then
    v_key := 'cat_' || substr(md5(random()::text || clock_timestamp()::text), 1, 8);
    insert into public.expense_categories (key, name, active, sort_order)
    values (v_key, v_name, coalesce(p_active, true),
            (select coalesce(max(sort_order), 0) + 1 from public.expense_categories));
  else
    update public.expense_categories
       set name = v_name, active = coalesce(p_active, true)
     where key = p_key;

    if not found then
      raise exception 'Categoria nao encontrada.';
    end if;

    v_key := p_key;
  end if;

  return jsonb_build_object('key', v_key);
end;
$$;

-- permissoes
revoke all on function public.admin_finance_overview(date) from public, anon;
revoke all on function public.admin_finance_entries(date) from public, anon;
revoke all on function public.admin_list_expense_categories() from public, anon;
revoke all on function public.admin_save_expense_category(text, text, boolean) from public, anon;

grant execute on function public.admin_finance_overview(date) to authenticated;
grant execute on function public.admin_finance_entries(date) to authenticated;
grant execute on function public.admin_list_expense_categories() to authenticated;
grant execute on function public.admin_save_expense_category(text, text, boolean) to authenticated;