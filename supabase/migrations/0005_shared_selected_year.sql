-- ============================================================================
-- L'année scolaire active était gérée en local (localStorage du navigateur),
-- donc propre à chaque appareil — incohérent avec le reste de l'app qui est
-- maintenant partagé par école. On la stocke dans app_settings, comme le
-- nom/logo/thème de l'école.
-- ============================================================================

alter table public.app_settings add column if not exists selected_year text;
