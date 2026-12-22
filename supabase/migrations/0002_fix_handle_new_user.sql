-- ============================================================================
-- Correctif : handle_new_user() échouait à l'inscription ("Database error
-- saving new user"). Cause classique Supabase : une fonction SECURITY DEFINER
-- déclenchée sur auth.users ne résout pas forcément les tables du schéma
-- public si elles ne sont pas qualifiées, selon le search_path actif au
-- moment du trigger. On qualifie tout avec public. et on fixe le search_path
-- explicitement, en ceinture et bretelles.
-- À exécuter dans le SQL Editor Supabase après 0001_init.sql.
-- ============================================================================

create or replace function current_school_id()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select school_id from public.profiles where id = auth.uid();
$$;

create or replace function has_permission(p_resource text, p_action text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    (
      select case p_action
        when 'view'   then rp.can_view
        when 'create' then rp.can_create
        when 'edit'   then rp.can_edit
        when 'delete' then rp.can_delete
        else false
      end
      from public.role_permissions rp
      join public.profiles p on p.role_id = rp.role_id
      where p.id = auth.uid() and rp.resource = p_resource
    ),
    false
  );
$$;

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

  insert into public.profiles (id, school_id, role_id, full_name)
  values (new.id, v_school_id, v_role_id, new.raw_user_meta_data->>'full_name');

  return new;
end;
$$;
