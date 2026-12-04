-- Avancado do produto (pronta entrega, grupo de tamanhos, peso da vaga) e categorias.

create or replace function public.admin_get_product_advanced()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'product_id', p.id,
      'is_ready_made', p.is_ready_made,
      'product_group', p.product_group,
      'slot_weight', p.slot_weight
    )), '[]'::jsonb)
    from public.products p
    where p.deleted_at is null
  );
end;
$function$;

create or replace function public.admin_update_product_advanced(
  p_product_id uuid,
  p_is_ready_made boolean default null,
  p_product_group text default null,
  p_slot_weight integer default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_group text := btrim(p_product_group);
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  if p_slot_weight is not null and (p_slot_weight < 0 or p_slot_weight > 100) then
    raise exception 'O peso da vaga deve ficar entre 0 e 100.';
  end if;

  if v_group is not null and v_group <> ''
     and (char_length(v_group) > 60 or v_group !~ '^[a-z0-9]+(-[a-z0-9]+)*$') then
    raise exception 'Grupo invalido: use letras minusculas, numeros e hifen.';
  end if;

  update public.products
     set is_ready_made = coalesce(p_is_ready_made, is_ready_made),
         product_group = case when p_product_group is null then product_group
                              else nullif(v_group, '') end,
         slot_weight = coalesce(p_slot_weight, slot_weight),
         updated_at = now()
   where id = p_product_id
     and deleted_at is null;

  if not found then
    raise exception 'Produto nao encontrado.';
  end if;

  return jsonb_build_object('product_id', p_product_id, 'updated', true);
end;
$function$;

create or replace function public.admin_list_categories()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'description', c.description,
      'active', c.active,
      'sort_order', c.sort_order,
      'products', (select count(*) from public.products p
                    where p.category_id = c.id and p.deleted_at is null)
    ) order by c.sort_order, c.name), '[]'::jsonb)
    from public.categories c
  );
end;
$function$;

create or replace function public.admin_save_category(
  p_category_id uuid default null,
  p_name text default null,
  p_description text default null,
  p_active boolean default null,
  p_sort_order integer default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_id uuid;
  v_name text := btrim(p_name);
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  if v_name is not null and (char_length(v_name) < 2 or char_length(v_name) > 60) then
    raise exception 'O nome da categoria deve ter entre 2 e 60 caracteres.';
  end if;

  if char_length(btrim(p_description)) > 300 then
    raise exception 'A descricao pode ter no maximo 300 caracteres.';
  end if;

  if p_sort_order is not null and (p_sort_order < 0 or p_sort_order > 1000) then
    raise exception 'A ordem deve ficar entre 0 e 1000.';
  end if;

  if p_category_id is null then
    if v_name is null then
      raise exception 'Informe o nome da categoria.';
    end if;

    insert into public.categories (name, description, active, sort_order)
    values (
      v_name,
      nullif(btrim(p_description), ''),
      coalesce(p_active, true),
      coalesce(p_sort_order, (select coalesce(max(sort_order), 0) + 10 from public.categories))
    )
    returning id into v_id;

    return jsonb_build_object('category_id', v_id, 'created', true);
  end if;

  update public.categories
     set name = coalesce(v_name, name),
         description = case when p_description is null then description
                            else nullif(btrim(p_description), '') end,
         active = coalesce(p_active, active),
         sort_order = coalesce(p_sort_order, sort_order)
   where id = p_category_id;

  if not found then
    raise exception 'Categoria nao encontrada.';
  end if;

  return jsonb_build_object('category_id', p_category_id, 'updated', true);
end;
$function$;

revoke all on function public.admin_get_product_advanced() from public, anon;
grant execute on function public.admin_get_product_advanced() to authenticated;

revoke all on function public.admin_update_product_advanced(uuid, boolean, text, integer) from public, anon;
grant execute on function public.admin_update_product_advanced(uuid, boolean, text, integer) to authenticated;

revoke all on function public.admin_list_categories() from public, anon;
grant execute on function public.admin_list_categories() to authenticated;

revoke all on function public.admin_save_category(uuid, text, text, boolean, integer) from public, anon;
grant execute on function public.admin_save_category(uuid, text, text, boolean, integer) to authenticated;