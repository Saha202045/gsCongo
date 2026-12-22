-- ============================================================================
-- 1. Les profils doivent stocker l'email (affiché dans la page Utilisateurs &
--    Rôles) : on ne peut pas lire auth.users depuis le client, donc on le
--    recopie à la création du compte.
-- ============================================================================

alter table public.profiles add column if not exists email text;

-- Rattrape les profils déjà créés avant l'ajout de cette colonne.
update public.profiles p
set email = u.email
from auth.users u
where p.id = u.id and p.email is null;

-- ============================================================================
-- 2. handle_new_user() doit distinguer deux cas :
--    a) Auto-inscription (Register.jsx) : raw_user_meta_data contient
--       school_name -> on crée une nouvelle école + rôle Admin, comme avant.
--    b) Compte créé par l'admin d'une école existante (Edge Function
--       create-user) : raw_user_meta_data contient déjà school_id + role_id
--       -> on rattache simplement le profil à cette école/ce rôle, sans
--       créer d'école ni de rôle supplémentaire.
-- ============================================================================

create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_school_id uuid;
  v_role_id uuid;
  v_resource text;
  v_resources text[] := array['students', 'classes', 'subjects', 'teachers',
    'timetable', 'grades', 'payments', 'report_cards', 'settings',
    'database_query', 'users'];
begin
  if new.raw_user_meta_data ? 'school_id' then
    -- (b) Compte provisionné par l'admin d'une école existante
    insert into public.profiles (id, school_id, role_id, full_name, email)
    values (
      new.id,
      (new.raw_user_meta_data->>'school_id')::uuid,
      (new.raw_user_meta_data->>'role_id')::uuid,
      new.raw_user_meta_data->>'full_name',
      new.email
    );
  else
    -- (a) Auto-inscription : nouvelle école + rôle Admin plein-accès
    insert into public.schools (name)
    values (coalesce(new.raw_user_meta_data->>'school_name', 'Mon école'))
    returning id into v_school_id;

    insert into public.roles (school_id, name, is_owner_role)
    values (v_school_id, 'Admin', true)
    returning id into v_role_id;

    foreach v_resource in array v_resources loop
      insert into public.role_permissions (role_id, resource, can_view, can_create, can_edit, can_delete)
      values (v_role_id, v_resource, true, true, true, true);
    end loop;

    insert into public.profiles (id, school_id, role_id, full_name, email)
    values (new.id, v_school_id, v_role_id, new.raw_user_meta_data->>'full_name', new.email);
  end if;

  return new;
end;
$$;
