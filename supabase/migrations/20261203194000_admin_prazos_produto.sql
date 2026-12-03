-- Edicao dos prazos de um produto pelo painel

create function public.admin_update_product_schedule(
  p_product_id uuid,
  p_lead_days integer,
  p_lead_hours integer,
  p_cutoff time
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  if p_lead_days is not null and (p_lead_days < 1 or p_lead_days > 60) then
    raise exception 'Os dias de antecedencia devem ficar entre 1 e 60.';
  end if;

  if p_lead_days is null and p_lead_hours is null then
    raise exception 'Informe o prazo em dias ou em horas.';
  end if;

  if p_lead_hours is not null and (p_lead_hours < 0 or p_lead_hours > 720) then
    raise exception 'As horas de preparo devem ficar entre 0 e 720.';
  end if;

  if p_cutoff is null then
    raise exception 'Informe o horario de corte.';
  end if;

  update public.products
     set lead_days = p_lead_days,
         preparation_lead_time_hours = coalesce(p_lead_hours, preparation_lead_time_hours),
         daily_cutoff_time = p_cutoff,
         updated_at = now()
   where id = p_product_id
     and deleted_at is null;

  if not found then
    raise exception 'Produto nao encontrado.';
  end if;

  return jsonb_build_object('product_id', p_product_id, 'updated', true);
end;
$$;

revoke all on function public.admin_update_product_schedule(uuid, integer, integer, time) from public, anon;
grant execute on function public.admin_update_product_schedule(uuid, integer, integer, time) to authenticated;