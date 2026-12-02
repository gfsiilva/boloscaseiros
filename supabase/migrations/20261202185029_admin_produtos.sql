-- Produtos do painel: listar e editar preco, ativo, limite, descricao,
-- sabores e adicionais. Todas conferem is_admin().

-- 1. Lista produtos --------------------------------------------------------
create or replace function public.admin_list_products()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  select coalesce(jsonb_agg(x.obj order by x.nome), '[]'::jsonb)
    into v_result
    from (
      select p.name as nome,
             jsonb_build_object(
               'product_id', p.id,
               'name', p.name,
               'description', p.description,
               'price_cents', p.price_cents,
               'size_label', p.size_label,
               'active', p.active,
               'production_type', p.production_type::text,
               'production_points', p.production_points,
               'max_per_order', p.max_per_order,
               'is_ready_made', p.is_ready_made,
               'price_on_request', p.price_on_request,
               'exclusive_slot', p.exclusive_slot,
               'lead_days', p.lead_days,
               'preparation_lead_time_hours', p.preparation_lead_time_hours,
               'daily_cutoff_time', p.daily_cutoff_time,
               'flavors', coalesce((
                 select jsonb_agg(
                          jsonb_build_object(
                            'flavor_id', f.id,
                            'name', f.name,
                            'price_cents', f.price_cents,
                            'active', f.active
                          )
                          order by f.sort_order, f.name
                        )
                   from public.product_flavors f
                  where f.product_id = p.id
               ), '[]'::jsonb),
               'addon_ids', coalesce((
                 select jsonb_agg(pa.addon_id)
                   from public.product_addons pa
                  where pa.product_id = p.id
               ), '[]'::jsonb)
             ) as obj
        from public.products p
       where p.deleted_at is null
    ) x;

  return v_result;
end;
$$;

revoke all on function public.admin_list_products() from public, anon;
grant execute on function public.admin_list_products() to authenticated;

-- 2. Lista adicionais ------------------------------------------------------
create or replace function public.admin_list_addons()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'addon_id', a.id,
               'name', a.name,
               'group_name', a.group_name,
               'price_cents', a.price_cents,
               'active', a.active
             )
             order by a.group_name, a.sort_order, a.name
           ),
           '[]'::jsonb
         )
    into v_result
    from public.addons a;

  return v_result;
end;
$$;

revoke all on function public.admin_list_addons() from public, anon;
grant execute on function public.admin_list_addons() to authenticated;

-- 3. Edita produto (null = manter) -----------------------------------------
create or replace function public.admin_update_product(
  p_product_id uuid,
  p_price_cents integer default null,
  p_active boolean default null,
  p_max_per_order integer default null,
  p_description text default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_prod record;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  select id, price_on_request
    into v_prod
    from public.products
   where id = p_product_id
     and deleted_at is null
     for update;

  if not found then
    raise exception 'Produto nao encontrado.';
  end if;

  if p_price_cents is not null then
    if p_price_cents < 0 then
      raise exception 'O preco nao pode ser negativo.';
    end if;
    if v_prod.price_on_request and p_price_cents <> 0 then
      raise exception 'Esse produto e sob consulta: o preco precisa ficar em zero.';
    end if;
  end if;

  if p_max_per_order is not null and (p_max_per_order < 1 or p_max_per_order > 100) then
    raise exception 'O maximo por pedido deve ficar entre 1 e 100.';
  end if;

  if p_description is not null and length(p_description) > 1000 then
    raise exception 'A descricao passou de 1000 caracteres.';
  end if;

  update public.products
     set price_cents = coalesce(p_price_cents, price_cents),
         active = coalesce(p_active, active),
         max_per_order = coalesce(p_max_per_order, max_per_order),
         description = case when p_description is null then description
                            else nullif(btrim(p_description), '') end,
         updated_at = now()
   where id = p_product_id;

  return jsonb_build_object('product_id', p_product_id, 'updated', true);
end;
$$;

revoke all on function public.admin_update_product(uuid, integer, boolean, integer, text) from public, anon;
grant execute on function public.admin_update_product(uuid, integer, boolean, integer, text) to authenticated;

-- 4. Edita sabor (null = manter) -------------------------------------------
create or replace function public.admin_update_flavor(
  p_flavor_id uuid,
  p_price_cents integer default null,
  p_active boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_flavor record;
  v_other_active integer;
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  select id, product_id, active
    into v_flavor
    from public.product_flavors
   where id = p_flavor_id
     for update;

  if not found then
    raise exception 'Sabor nao encontrado.';
  end if;

  if p_price_cents is not null and p_price_cents < 0 then
    raise exception 'O preco nao pode ser negativo.';
  end if;

  -- sem nenhum sabor ativo o create_order trataria o produto como "sem sabor"
  if p_active is not null and not p_active and v_flavor.active then
    select count(*)::integer
      into v_other_active
      from public.product_flavors
     where product_id = v_flavor.product_id
       and active
       and id <> p_flavor_id;

    if v_other_active = 0 then
      raise exception 'Esse e o ultimo sabor ativo do produto. Desative o produto em vez do sabor.';
    end if;
  end if;

  update public.product_flavors
     set price_cents = coalesce(p_price_cents, price_cents),
         active = coalesce(p_active, active)
   where id = p_flavor_id;

  return jsonb_build_object('flavor_id', p_flavor_id, 'updated', true);
end;
$$;

revoke all on function public.admin_update_flavor(uuid, integer, boolean) from public, anon;
grant execute on function public.admin_update_flavor(uuid, integer, boolean) to authenticated;

-- 5. Edita adicional (null = manter) ---------------------------------------
create or replace function public.admin_update_addon(
  p_addon_id uuid,
  p_price_cents integer default null,
  p_active boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if p_price_cents is not null and p_price_cents < 0 then
    raise exception 'O preco nao pode ser negativo.';
  end if;

  perform 1 from public.addons where id = p_addon_id for update;

  if not found then
    raise exception 'Adicional nao encontrado.';
  end if;

  update public.addons
     set price_cents = coalesce(p_price_cents, price_cents),
         active = coalesce(p_active, active)
   where id = p_addon_id;

  return jsonb_build_object('addon_id', p_addon_id, 'updated', true);
end;
$$;

revoke all on function public.admin_update_addon(uuid, integer, boolean) from public, anon;
grant execute on function public.admin_update_addon(uuid, integer, boolean) to authenticated;

-- 6. Liga/desliga um adicional num produto ---------------------------------
create or replace function public.admin_set_product_addon(
  p_product_id uuid,
  p_addon_id uuid,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Acesso negado.';
  end if;

  if p_enabled is null then
    raise exception 'Informe se o adicional deve ligar ou desligar.';
  end if;

  if not exists (
    select 1 from public.products where id = p_product_id and deleted_at is null
  ) then
    raise exception 'Produto nao encontrado.';
  end if;

  if not exists (select 1 from public.addons where id = p_addon_id) then
    raise exception 'Adicional nao encontrado.';
  end if;

  if p_enabled then
    insert into public.product_addons (product_id, addon_id)
    values (p_product_id, p_addon_id)
    on conflict do nothing;
  else
    delete from public.product_addons
     where product_id = p_product_id and addon_id = p_addon_id;
  end if;

  return jsonb_build_object(
    'product_id', p_product_id,
    'addon_id', p_addon_id,
    'enabled', p_enabled
  );
end;
$$;

revoke all on function public.admin_set_product_addon(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_set_product_addon(uuid, uuid, boolean) to authenticated;