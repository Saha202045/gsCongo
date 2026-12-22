-- ============================================================================
-- À l'auto-inscription (Register.jsx), le nom d'établissement saisi ne
-- servait qu'à nommer la fiche "schools" en interne — aucune ligne
-- app_settings n'était créée, donc ce nom n'apparaissait nulle part dans
-- l'interface (barre latérale, documents) tant que l'admin ne le retapait
-- pas manuellement dans Paramètres. On pré-remplit maintenant app_settings
-- dès la création du compte, avec le même nom.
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
  v_school_name text;
  v_resources text[] := array['students', 'classes', 'subjects', 'teachers',
    'timetable', 'grades', 'payments', 'report_cards', 'settings',
    'database_query', 'users'];
begin
  if new.raw_user_meta_data ? 'school_id' then
    -- Compte provisionné par l'admin d'une école existante (Edge Function create-user)
    insert into public.profiles (id, school_id, role_id, full_name, email)
    values (
      new.id,
      (new.raw_user_meta_data->>'school_id')::uuid,
      (new.raw_user_meta_data->>'role_id')::uuid,
      new.raw_user_meta_data->>'full_name',
      new.email
    );
  else
    -- Auto-inscription (Register.jsx) : nouvelle école + rôle Admin plein-accès
    v_school_name := coalesce(new.raw_user_meta_data->>'school_name', 'Mon école');

    insert into public.schools (name)
    values (v_school_name)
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

    -- Pré-remplit le nom affiché dans l'interface (modifiable ensuite dans Paramètres)
    insert into public.app_settings (school_id, school_name)
    values (v_school_id, v_school_name);
  end if;

  return new;
end;
$$;
