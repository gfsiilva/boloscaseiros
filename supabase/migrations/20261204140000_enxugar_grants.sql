-- Enxuga os grants: anon so le o que e publico; ninguem usa TRUNCATE/TRIGGER/REFERENCES.

-- anon: tira tudo e devolve so a leitura das tabelas com policy publica
revoke all on all tables in schema public from anon;
grant select on
  public.addons,
  public.categories,
  public.pickup_slots,
  public.product_addons,
  public.product_flavors,
  public.production_days,
  public.products
to anon;

-- authenticated: tira so o que nao passa por RLS (o resto continua mandado pelas policies)
revoke truncate, trigger, references on all tables in schema public from authenticated;

-- admins: so a funcao is_admin() mexe, ninguem acessa direto
revoke all on public.admins from authenticated;

-- tabelas novas daqui pra frente nao nascem com tudo liberado
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;