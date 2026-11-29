-- Adicionais (extras do cardapio): prateleira, cracha e recibo.

-- 1) A prateleira de extras
create table public.addons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  group_name text not null check (btrim(group_name) <> ''),
  weight_grams integer check (weight_grams is null or weight_grams > 0),
  price_cents integer not null check (price_cents >= 0),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (group_name, name)
);

-- 2) O cracha: este produto aceita este adicional
create table public.product_addons (
  product_id uuid not null references public.products (id) on delete cascade,
  addon_id uuid not null references public.addons (id) on delete cascade,
  primary key (product_id, addon_id)
);
create index product_addons_addon_id_idx on public.product_addons (addon_id);

-- 3) O recibo: o que foi escolhido em cada item, com o preco da hora
create table public.order_item_addons (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  addon_id uuid not null references public.addons (id),
  addon_name text not null check (btrim(addon_name) <> ''),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  created_at timestamptz not null default now(),
  unique (order_item_id, addon_id)
);
create index order_item_addons_addon_id_idx on public.order_item_addons (addon_id);

-- Portaria (RLS) ligada nas tres
alter table public.addons enable row level security;
alter table public.product_addons enable row level security;
alter table public.order_item_addons enable row level security;

-- addons: publico le so os ativos; admin le e escreve tudo
create policy "Publico le adicionais ativos" on public.addons
  for select using (active);
create policy "Admin le todos os adicionais" on public.addons
  for select to authenticated using ((select public.is_admin()));
create policy "Admin cria adicionais" on public.addons
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admin edita adicionais" on public.addons
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admin apaga adicionais" on public.addons
  for delete to authenticated using ((select public.is_admin()));

-- product_addons: publico le; admin escreve
create policy "Publico le crachas de adicionais" on public.product_addons
  for select using (true);
create policy "Admin cria crachas de adicionais" on public.product_addons
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admin apaga crachas de adicionais" on public.product_addons
  for delete to authenticated using ((select public.is_admin()));

-- order_item_addons: so admin le (escrita so via funcao security definer)
create policy "Admin le adicionais dos itens" on public.order_item_addons
  for select to authenticated using ((select public.is_admin()));

-- Chaves da portaria (grants explicitos)
grant select on public.addons, public.product_addons to anon, authenticated;
grant insert, update, delete on public.addons to authenticated;
grant insert, delete on public.product_addons to authenticated;
grant select on public.order_item_addons to authenticated;
