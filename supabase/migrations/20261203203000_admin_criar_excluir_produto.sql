-- Criar e excluir produto pelo painel.
-- Produto novo nasce INATIVO: so aparece no cardapio depois de ativado.
-- Excluir = soft delete (deleted_at), pedidos antigos continuam com o nome certo.

create or replace function public.admin_create_product(
  p_name text,
  p_category_id uuid,
  p_price_cents integer,
  p_price_on_request boolean default false,
  p_exclusive_slot boolean default false,
  p_production_points integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_price integer := coalesce(p_price_cents, 0);
  v_on_request boolean := coalesce(p_price_on_request, false);
  v_exclusive boolean := coalesce(p_exclusive_slot, false);
  v_points integer := coalesce(p_production_points, 1);
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'O nome deve ter entre 2 e 120 caracteres.';
  end if;

  if p_category_id is null
     or not exists (select 1 from public.categories where id = p_category_id) then
    raise exception 'Categoria nao encontrada.';
  end if;

  if v_on_request then
    v_price := 0;
  elsif v_price < 0 or v_price > 1000000 then
    raise exception 'Preco invalido.';
  end if;

  if v_points < 0 or v_points > 100 then
    raise exception 'A capacidade deve ficar entre 0 e 100.';
  end if;

  insert into public.products (
    category_id, name, price_cents, price_on_request, exclusive_slot,
    production_type, production_points, lead_days,
    preparation_lead_time_hours, active
  ) values (
    p_category_id, v_name, v_price, v_on_request, v_exclusive,
    'simple', v_points, 1,
    24, false
  )
  returning id into v_id;

  if v_exclusive then
    update public.products
       set production_type = 'special'
     where id = v_id;
  end if;

  return jsonb_build_object('product_id', v_id, 'created', true);
end;
$function$;

create or replace function public.admin_delete_product(p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not (select public.is_admin()) then
    raise exception 'Acesso negado.';
  end if;

  update public.products
     set deleted_at = now(),
         active = false,
         updated_at = now()
   where id = p_product_id
     and deleted_at is null;

  if not found then
    raise exception 'Produto nao encontrado.';
  end if;

  return jsonb_build_object('product_id', p_product_id, 'deleted', true);
end;
$function$;

revoke all on function public.admin_create_product(text, uuid, integer, boolean, boolean, integer) from public, anon;
grant execute on function public.admin_create_product(text, uuid, integer, boolean, boolean, integer) to authenticated;

revoke all on function public.admin_delete_product(uuid) from public, anon;
grant execute on function public.admin_delete_product(uuid) to authenticated;