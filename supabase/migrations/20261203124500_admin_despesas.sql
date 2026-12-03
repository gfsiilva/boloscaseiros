-- Despesas (saidas) e resumo de caixa do painel

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  spent_on date not null,
  category text not null
    check (category in ('ingredientes', 'embalagem', 'gas_energia', 'outros')),
  amount_cents integer not null check (amount_cents > 0),
  description text check (char_length(description) <= 200),
  created_by uuid,
  created_at timestamptz not null default now()
);

create index expenses_spent_on_idx on public.expenses (spent_on);

-- sem politicas: o acesso e somente pelas funcoes admin_*
alter table public.expenses enable row level security;
revoke all on table public.expenses from public, anon, authenticated;

create function public.admin_add_expense(
  p_spent_on date,
  p_category text,
  p_amount_cents integer,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path to ''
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

  if p_category is null
     or p_category not in ('ingredientes', 'embalagem', 'gas_energia', 'outros') then
    raise exception 'Categoria invalida.';
  end if;

  if char_length(btrim(p_description)) > 200 then
    raise exception 'A descricao pode ter no maximo 200 caracteres.';
  end if;

  insert into public.expenses
    (spent_on, category, amount_cents, description, created_by)
  values
    (p_spent_on, p_category, p_amount_cents,
     nullif(btrim(p_description), ''), auth.uid())
  returning id into v_id;

  return v_id;
end;
$$;

create function public.admin_delete_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  delete from public.expenses where id = p_expense_id;

  if not found then
    raise exception 'Despesa nao encontrada.';
  end if;
end;
$$;

create function public.admin_list_expenses(
  p_from date default null,
  p_to date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'expense_id', e.id,
             'spent_on', e.spent_on,
             'category', e.category,
             'amount_cents', e.amount_cents,
             'description', e.description
           ) order by e.spent_on desc, e.created_at desc)
      from public.expenses e
     where (p_from is null or e.spent_on >= p_from)
       and (p_to is null or e.spent_on <= p_to)
  ), '[]'::jsonb);
end;
$$;

create function public.admin_cash_summary(
  p_from date default null,
  p_to date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_in bigint;
  v_out bigint;
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  select coalesce(sum(x.amount_cents), 0)
    into v_in
    from (
      select p.amount_cents,
             (coalesce(p.confirmed_at, p.created_at)
               at time zone 'America/Sao_Paulo')::date as paid_on
        from public.payments p
       where p.status = 'confirmed'
    ) x
   where (p_from is null or x.paid_on >= p_from)
     and (p_to is null or x.paid_on <= p_to);

  select coalesce(sum(e.amount_cents), 0)
    into v_out
    from public.expenses e
   where (p_from is null or e.spent_on >= p_from)
     and (p_to is null or e.spent_on <= p_to);

  return jsonb_build_object(
    'received_cents', v_in,
    'expenses_cents', v_out,
    'result_cents', v_in - v_out
  );
end;
$$;

revoke all on function public.admin_add_expense(date, text, integer, text) from public, anon;
revoke all on function public.admin_delete_expense(uuid) from public, anon;
revoke all on function public.admin_list_expenses(date, date) from public, anon;
revoke all on function public.admin_cash_summary(date, date) from public, anon;

grant execute on function public.admin_add_expense(date, text, integer, text) to authenticated;
grant execute on function public.admin_delete_expense(uuid) to authenticated;
grant execute on function public.admin_list_expenses(date, date) to authenticated;
grant execute on function public.admin_cash_summary(date, date) to authenticated;