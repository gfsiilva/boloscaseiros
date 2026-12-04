-- Teto global de pedidos pendentes (protege contra reservas falsas com telefones diferentes).

alter table public.business_settings
  add column if not exists max_pending_orders_total integer not null default 15;

alter table public.business_settings
  drop constraint if exists business_settings_max_pending_total_check;
alter table public.business_settings
  add constraint business_settings_max_pending_total_check
  check (max_pending_orders_total between 1 and 200);

-- funcao pequena que o create_order chama (nao exposta a ninguem alem do banco)
create or replace function public.pending_orders_total()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.orders
   where status = 'pending'
     and hold_expires_at > now();
$$;

revoke all on function public.pending_orders_total() from public, anon, authenticated;