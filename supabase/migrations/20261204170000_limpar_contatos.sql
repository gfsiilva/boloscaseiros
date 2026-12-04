-- Limpeza de contatos: apaga nome, telefone, email e observacoes de clientes
-- sem pedido em aberto e com ultima retirada ha mais de 30 dias.
-- Pedidos, valores e pagamentos continuam. p_apply = false apenas conta.

create or replace function public.admin_cleanup_contacts(p_apply boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_cutoff date := (now() at time zone 'America/Sao_Paulo')::date - 30;
  v_ids uuid[];
begin
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Acesso negado.';
  end if;

  -- candidatos (as linhas ficam travadas ate o fim da transacao)
  v_ids := array(
    select c.id
      from public.customers c
     where c.phone not like 'removido-%'
       and exists (select 1 from public.orders o where o.customer_id = c.id)
     for update
  );

  -- filtra depois da trava, para enxergar pedidos que acabaram de entrar
  v_ids := array(
    select u.id
      from unnest(v_ids) as u(id)
     where not exists (
       select 1
         from public.orders o
         join public.pickup_slots s on s.id = o.pickup_slot_id
         join public.production_days d on d.id = s.production_day_id
        where o.customer_id = u.id
          and (d.production_date >= v_cutoff
               or o.status = 'confirmed'
               or (o.status = 'pending' and o.hold_expires_at > now()))
     )
  );

  if coalesce(p_apply, false) then
    update public.orders
       set notes = null
     where customer_id = any (v_ids)
       and notes is not null;

    -- o codigo unico respeita a regra unique (phone)
    update public.customers
       set name = 'Cliente removido',
           phone = 'removido-' || id::text,
           email = null
     where id = any (v_ids);
  end if;

  return jsonb_build_object(
    'customers', cardinality(v_ids),
    'cutoff', v_cutoff,
    'applied', coalesce(p_apply, false)
  );
end;
$function$;

revoke all on function public.admin_cleanup_contacts(boolean) from public, anon;
grant execute on function public.admin_cleanup_contacts(boolean) to authenticated;