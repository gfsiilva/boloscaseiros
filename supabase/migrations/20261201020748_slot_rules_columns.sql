alter table public.business_settings
  add column if not exists morning_end_time time not null default '13:00',
  add column if not exists eve_cutoff_time time not null default '19:00',
  add column if not exists slot_capacity_weight integer not null default 11
    check (slot_capacity_weight > 0);

alter table public.products
  add column if not exists slot_weight integer not null default 0
    check (slot_weight >= 0);
