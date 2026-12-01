-- Horarios da regra de retirada que o site pode mostrar (sem abrir business_settings).
create or replace function public.store_pickup_rules()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'morning_end_time', to_char(morning_end_time, 'HH24:MI'),
    'eve_cutoff_time', to_char(eve_cutoff_time, 'HH24:MI')
  )
  from public.business_settings
  limit 1;
$$;

revoke all on function public.store_pickup_rules() from public, anon, authenticated;
grant execute on function public.store_pickup_rules() to anon, authenticated;