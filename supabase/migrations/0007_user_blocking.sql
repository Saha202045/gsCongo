-- ============================================================================
-- Permet de bloquer temporairement l'accès d'un utilisateur sans supprimer
-- son compte. Le vrai blocage (empêcher la connexion) se fait côté
-- Supabase Auth par l'Edge Function (service_role, banned_until) ; cette
-- colonne n'est qu'un miroir lisible côté client pour afficher le statut
-- dans l'interface (on ne peut pas lire auth.users.banned_until depuis le client).
-- ============================================================================

alter table public.profiles add column if not exists is_blocked boolean not null default false;
