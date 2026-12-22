-- ============================================================================
-- gsCongo / EduGestion — schéma multi-écoles (multi-tenant) avec rôles et
-- permissions par action, pour un projet Supabase neuf.
--
-- À exécuter en une fois dans l'éditeur SQL de Supabase (Database > SQL
-- Editor) sur un projet tout juste créé. Idempotent-friendly via IF NOT
-- EXISTS / OR REPLACE là où c'est possible, mais pensé pour tourner une
-- seule fois sur une base vierge.
-- ============================================================================

create extension if not exists "pgcrypto"; -- pour gen_random_uuid()

-- ============================================================================
-- 1. Tenant, rôles, permissions
-- ============================================================================

create table schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table roles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  name text not null,
  is_owner_role boolean not null default false, -- rôle "Admin" auto-créé, protégé (non supprimable)
  created_at timestamptz not null default now(),
  unique (school_id, name)
);

-- Un module de l'appli par ligne, pour un rôle donné. La liste des valeurs
-- possibles pour `resource` (documentée ici, pas contrainte en base pour
-- rester facile à étendre) :
--   students, classes, subjects, teachers, timetable, grades, payments,
--   report_cards, settings, database_query, users
create table role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references roles(id) on delete cascade,
  resource text not null,
  can_view boolean not null default false,
  can_create boolean not null default false,
  can_edit boolean not null default false,
  can_delete boolean not null default false,
  unique (role_id, resource)
);

-- Un profil par utilisateur Supabase Auth, qui le rattache à une école et un rôle.
-- email est recopié à la création (on ne peut pas lire auth.users depuis le client).
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  role_id uuid not null references roles(id) on delete restrict,
  full_name text,
  email text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. Fonctions utilitaires utilisées par les policies RLS
-- ============================================================================

-- ⚠️ security definer + set search_path = public + noms qualifiés : sans ça,
-- une fonction appelée depuis le trigger sur auth.users (ou dans certains
-- contextes RLS) peut échouer à résoudre les tables du schéma public.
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

-- ============================================================================
-- 3. Création automatique école + rôle Admin + profil à l'inscription
--    (Register.jsx envoie school_name/full_name dans les métadonnées du signUp)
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

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ============================================================================
-- 4. Tables métier (traduites du schéma SQLite local), chacune rattachée à
--    une école. Le DEFAULT sur school_id permet aux insert() existants dans
--    le code (qui ne précisent pas school_id) de continuer à fonctionner
--    sans modification.
-- ============================================================================

create table classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  name text not null,
  level text,
  section text,
  capacity integer default 30,
  main_teacher_id uuid,
  school_year text,
  tuition_fee numeric,
  created_at timestamptz not null default now()
);

create table teachers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  employee_id text,
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text,
  subjects jsonb default '[]'::jsonb,
  hire_date date,
  salary numeric,
  status text default 'Actif',
  photo_url text,
  address text,
  created_at timestamptz not null default now(),
  unique (school_id, email)
);

create table students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  gender text,
  matricule text,
  birth_date date,
  class_id uuid references classes(id) on delete set null,
  photo_url text,
  address text,
  parent_name text,
  parent_phone text,
  parent_email text,
  status text default 'Actif',
  school_year text,
  enrollment_date date,
  created_at timestamptz not null default now(),
  unique (school_id, matricule)
);

create table subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  name text not null,
  code text,
  hours_per_week integer,
  created_at timestamptz not null default now()
);

create table class_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  subject_id uuid not null references subjects(id) on delete cascade,
  teacher_id uuid references teachers(id) on delete set null,
  coefficient numeric not null,
  school_year text,
  created_at timestamptz not null default now(),
  unique (class_id, subject_id, school_year)
);

create table grades (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  student_id uuid references students(id) on delete cascade,
  subject_id uuid references subjects(id) on delete cascade,
  class_id uuid references classes(id) on delete cascade,
  grade numeric not null,
  grade_type text,
  trimester text,
  school_year text,
  date date,
  comment text,
  created_at timestamptz not null default now()
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  student_id uuid references students(id) on delete cascade,
  amount numeric not null,
  payment_date date,
  payment_method text,
  payment_type text,
  school_year text,
  trimester text,
  months jsonb default '[]'::jsonb,
  receipt_number text,
  notes text,
  created_at timestamptz not null default now()
);

create table payrolls (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  teacher_id uuid references teachers(id) on delete cascade,
  month text not null,
  base_salary numeric not null,
  bonuses numeric default 0,
  deductions numeric default 0,
  net_salary numeric not null,
  payment_date date,
  payment_status text default 'En attente',
  payment_method text default 'Virement',
  notes text,
  created_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  title text not null,
  message text,
  type text,
  priority text,
  is_read boolean default false,
  student_id uuid references students(id) on delete cascade,
  trimester text,
  school_year text,
  remind_at timestamptz,
  user_email text,
  created_at timestamptz not null default now()
);

create table class_payment_deadlines (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  school_year text not null,
  trimester1_deadline date,
  trimester2_deadline date,
  trimester3_deadline date,
  created_at timestamptz not null default now()
);

create table time_periods (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  label text not null,
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now()
);

create table timetable_slots (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  class_subject_id uuid not null references class_subjects(id) on delete cascade,
  day_of_week integer not null,
  period_id uuid not null references time_periods(id) on delete cascade,
  school_year text not null,
  room text,
  created_at timestamptz not null default now(),
  unique (class_id, day_of_week, period_id, school_year)
);

create table holidays (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  start_date date not null,
  end_date date,
  label text not null,
  created_at timestamptz not null default now()
);

create table timetable_overrides (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  date date not null,
  period_id uuid not null references time_periods(id) on delete cascade,
  class_subject_id uuid references class_subjects(id) on delete set null,
  room text,
  created_at timestamptz not null default now(),
  unique (class_id, date, period_id)
);

-- Une ligne par école (la convention locale id='default' n'a de sens que
-- pour une seule école ; ici l'unicité est portée par school_id). Settings.jsx
-- devra donc faire un simple .select('*').maybeSingle() sans filtrer sur id.
create table app_settings (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default current_school_id() references schools(id) on delete cascade,
  school_name text,
  logo_url text,
  theme_key text default 'navy',
  updated_at timestamptz not null default now(),
  unique (school_id)
);

-- ============================================================================
-- 5. RLS : activation + policies
--
-- Chaque table métier : lecture filtrée par école, écritures filtrées par
-- école ET par permission du rôle sur le module correspondant.
-- ============================================================================

-- --- schools / roles / role_permissions / profiles --------------------------
-- Un utilisateur ne voit que sa propre école / ses propres rôles / son profil.
alter table schools enable row level security;
create policy "select own school" on schools for select
  using (id = current_school_id());

alter table roles enable row level security;
create policy "select own school roles" on roles for select
  using (school_id = current_school_id());
create policy "manage own school roles" on roles for all
  using (school_id = current_school_id() and has_permission('users', 'edit'))
  with check (school_id = current_school_id() and has_permission('users', 'edit'));

alter table role_permissions enable row level security;
create policy "select own school role_permissions" on role_permissions for select
  using (role_id in (select id from roles where school_id = current_school_id()));
create policy "manage own school role_permissions" on role_permissions for all
  using (role_id in (select id from roles where school_id = current_school_id()) and has_permission('users', 'edit'))
  with check (role_id in (select id from roles where school_id = current_school_id()) and has_permission('users', 'edit'));

alter table profiles enable row level security;
create policy "select own school profiles" on profiles for select
  using (school_id = current_school_id());
create policy "manage own school profiles" on profiles for update
  using (school_id = current_school_id() and has_permission('users', 'edit'))
  with check (school_id = current_school_id() and has_permission('users', 'edit'));

-- --- helper générique pour les 14 tables métier ------------------------------
-- (pas de fonction générique possible pour CREATE POLICY ; on répète le
-- pattern par table, resource par resource)

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('classes', 'classes'),
      ('teachers', 'teachers'),
      ('students', 'students'),
      ('subjects', 'subjects'),
      ('class_subjects', 'classes'),       -- rattaché au module Classes (fiche classe)
      ('grades', 'grades'),
      ('payments', 'payments'),
      ('payrolls', 'teachers'),            -- rattaché au module Enseignants (paie)
      ('notifications', 'students'),       -- rappels liés aux élèves
      ('class_payment_deadlines', 'classes'),
      ('time_periods', 'timetable'),
      ('timetable_slots', 'timetable'),
      ('holidays', 'timetable'),
      ('timetable_overrides', 'timetable'),
      ('app_settings', 'settings')
    ) as x(table_name, resource)
  loop
    execute format('alter table %I enable row level security;', t.table_name);

    execute format(
      'create policy "select own school" on %I for select using (school_id = current_school_id());',
      t.table_name
    );
    execute format(
      'create policy "insert own school" on %I for insert with check (school_id = current_school_id() and has_permission(%L, ''create''));',
      t.table_name, t.resource
    );
    execute format(
      'create policy "update own school" on %I for update using (school_id = current_school_id()) with check (school_id = current_school_id() and has_permission(%L, ''edit''));',
      t.table_name, t.resource
    );
    execute format(
      'create policy "delete own school" on %I for delete using (school_id = current_school_id() and has_permission(%L, ''delete''));',
      t.table_name, t.resource
    );
  end loop;
end $$;

-- ============================================================================
-- Fin. Rappel des prochaines étapes :
--   1. Récupérer l'URL + la clé anon du projet pour src/lib/supabase.js
--   2. Configurer la clé service_role UNIQUEMENT comme secret d'une Edge
--      Function (jamais dans le code de l'app) pour la création d'utilisateurs
--      par l'admin
--   3. Activer l'envoi d'email (confirmation de compte / reset mot de passe)
--      dans Authentication > Providers si besoin
-- ============================================================================
