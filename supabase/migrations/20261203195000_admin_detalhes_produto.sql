-- Edicao dos dados de vitrine de um produto pelo painel

create function public.admin_get_product_extras()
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

  return jsonb_build_object(
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('category_id', c.id, 'name', c.name)
                       order by c.sort_order, c.name)
        from public.categories c
    ), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
               'product_id', p.id,
               'category_id', p.category_id,
               'image_path', p.image_path))
        from public.products p
       where p.deleted_at is null
    ), '[]'::jsonb)
  );
end;
$$;

-- parametro nulo = manter; texto vazio em fatias ou foto = limpar
create function public.admin_update_product_details(
  p_product_id uuid,
  p_name text default null,
  p_size_label text default null,
  p_category_id uuid default null,
  p_exclusive_slot boolean default null,
  p_production_points integer default null,
  p_image_path text default null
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

  if p_name is not null
     and (char_length(btrim(p_name)) < 2 or char_length(btrim(p_name)) > 120) then
    raise exception 'O nome deve ter entre 2 e 120 caracteres.';
  end if;

  if char_length(btrim(p_size_label)) > 60 then
    raise exception 'O campo de fatias pode ter no maximo 60 caracteres.';
  end if;

  if p_category_id is not null
     and not exists (select 1 from public.categories where id = p_category_id) then
    raise exception 'Categoria nao encontrada.';
  end if;

  if p_production_points is not null
     and (p_production_points < 0 or p_production_points > 100) then
    raise exception 'A capacidade deve ficar entre 0 e 100.';
  end if;

  if char_length(p_image_path) > 300 then
    raise exception 'Nome de foto grande demais.';
  end if;

  update public.products
     set name = coalesce(btrim(p_name), name),
         size_label = case when p_size_label is null then size_label
                           else nullif(btrim(p_size_label), '') end,
         category_id = coalesce(p_category_id, category_id),
         exclusive_slot = coalesce(p_exclusive_slot, exclusive_slot),
         production_points = coalesce(p_production_points, production_points),
         image_path = case when p_image_path is null then image_path
                           else nullif(btrim(p_image_path), '') end,
         updated_at = now()
   where id = p_product_id
     and deleted_at is null;

  if not found then
    raise exception 'Produto nao encontrado.';
  end if;

  return jsonb_build_object('product_id', p_product_id, 'updated', true);
end;
$$;

revoke all on function public.admin_get_product_extras() from public, anon;
revoke all on function public.admin_update_product_details(uuid, text, text, uuid, boolean, integer, text) from public, anon;
grant execute on function public.admin_get_product_extras() to authenticated;
grant execute on function public.admin_update_product_details(uuid, text, text, uuid, boolean, integer, text) to authenticated;