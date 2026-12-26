-- ============================================================================
-- Sur Supabase Cloud, les rôles anon/authenticated reçoivent automatiquement
-- les privilèges de base (SELECT/INSERT/UPDATE/DELETE) sur les tables créées
-- via l'éditeur ou les migrations CLI. En auto-hébergé, en créant les tables
-- "à la main" via le SQL Editor, ces privilèges ne sont jamais accordés : les
-- policies RLS ci-dessus filtrent les lignes, mais sans ce GRANT, Postgres
-- refuse la requête avant même d'évaluer RLS ("permission denied for table",
-- renvoyé par l'API comme 403 sur toutes les tables, y compris profiles).
-- À exécuter après 0001_init.sql (et sans risque à réexécuter après).
-- ============================================================================

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on all tables in schema public to anon;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to anon, authenticated;
grant all on all sequences in schema public to service_role;

-- Pour que les tables créées par de futures migrations héritent aussi de ces
-- privilèges automatiquement, sans avoir à les redonner à chaque fois.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant select on tables to anon;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated;
alter default privileges in schema public grant all on sequences to service_role;
