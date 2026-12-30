-- ============================================================================
-- Restriction d'un rôle à certaines classes (ex: une secrétaire qui ne voit et
-- ne peut agir que sur les élèves de "6ème A"). Optionnelle par rôle :
-- restrict_to_classes = false (valeur par défaut) = comportement actuel,
-- aucun changement pour les rôles existants.
--
-- L'attribution se fait PAR ANNÉE SCOLAIRE (role_classes.school_year), sans
-- report automatique d'une année sur l'autre : les classes ne sont pas
-- recréées chaque année dans ce schéma (une fiche "6ème A" peut être réutilisée
-- d'une année à l'autre), donc c'est l'année scolaire de la ligne elle-même
-- (students.school_year, grades.school_year, etc.) qui détermine si
-- l'attribution de cette année-là s'applique. Chaque nouvelle année scolaire,
-- l'admin doit donc réattribuer les classes autorisées à un rôle restreint.
-- ============================================================================

alter table roles add column if not exists restrict_to_classes boolean not null default false;

create table if not exists role_classes (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references roles(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  school_year text not null,
  created_at timestamptz not null default now(),
  unique (role_id, class_id, school_year)
);

alter table role_classes enable row level security;

create policy "select own school role_classes" on role_classes for select
  using (role_id in (select id from roles where school_id = current_school_id()));
create policy "manage own school role_classes" on role_classes for all
  using (role_id in (select id from roles where school_id = current_school_id()) and has_permission('users', 'edit'))
  with check (role_id in (select id from roles where school_id = current_school_id()) and has_permission('users', 'edit'));

-- Un rôle non restreint (restrict_to_classes = false) a accès à toutes les
-- classes/années, comme avant. Un rôle restreint n'a accès qu'aux couples
-- (classe, année scolaire) listés dans role_classes pour lui. Un p_class_id ou
-- p_school_year null (donnée pas encore rattachée à une classe/année) est
-- refusé pour un rôle restreint : rien à vérifier, donc pas d'accès.
create or replace function has_class_access(p_class_id uuid, p_school_year text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    (
      select case
        when not r.restrict_to_classes then true
        when p_class_id is null or p_school_year is null then false
        else exists (
          select 1 from role_classes rc
          where rc.role_id = r.id and rc.class_id = p_class_id and rc.school_year = p_school_year
        )
      end
      from public.profiles p
      join public.roles r on r.id = p.role_id
      where p.id = auth.uid()
    ),
    false
  );
$$;

-- --- classes : la fiche de la classe elle-même -------------------------------
drop policy if exists "select own school" on classes;
drop policy if exists "update own school" on classes;
drop policy if exists "delete own school" on classes;

create policy "select own school" on classes for select
  using (school_id = current_school_id() and has_permission('classes', 'view') and has_class_access(id, school_year));
create policy "update own school" on classes for update
  using (school_id = current_school_id() and has_class_access(id, school_year))
  with check (school_id = current_school_id() and has_permission('classes', 'edit') and has_class_access(id, school_year));
create policy "delete own school" on classes for delete
  using (school_id = current_school_id() and has_permission('classes', 'delete') and has_class_access(id, school_year));

-- --- class_subjects : rattaché à une classe ----------------------------------
drop policy if exists "select own school" on class_subjects;
drop policy if exists "update own school" on class_subjects;
drop policy if exists "delete own school" on class_subjects;
drop policy if exists "insert own school" on class_subjects;

create policy "select own school" on class_subjects for select
  using (school_id = current_school_id() and has_permission('classes', 'view') and has_class_access(class_id, school_year));
create policy "insert own school" on class_subjects for insert
  with check (school_id = current_school_id() and has_permission('classes', 'create') and has_class_access(class_id, school_year));
create policy "update own school" on class_subjects for update
  using (school_id = current_school_id() and has_class_access(class_id, school_year))
  with check (school_id = current_school_id() and has_permission('classes', 'edit') and has_class_access(class_id, school_year));
create policy "delete own school" on class_subjects for delete
  using (school_id = current_school_id() and has_permission('classes', 'delete') and has_class_access(class_id, school_year));

-- --- class_payment_deadlines : rattaché à une classe -------------------------
drop policy if exists "select own school" on class_payment_deadlines;
drop policy if exists "update own school" on class_payment_deadlines;
drop policy if exists "delete own school" on class_payment_deadlines;
drop policy if exists "insert own school" on class_payment_deadlines;

create policy "select own school" on class_payment_deadlines for select
  using (school_id = current_school_id() and has_permission('classes', 'view') and has_class_access(class_id, school_year));
create policy "insert own school" on class_payment_deadlines for insert
  with check (school_id = current_school_id() and has_permission('classes', 'create') and has_class_access(class_id, school_year));
create policy "update own school" on class_payment_deadlines for update
  using (school_id = current_school_id() and has_class_access(class_id, school_year))
  with check (school_id = current_school_id() and has_permission('classes', 'edit') and has_class_access(class_id, school_year));
create policy "delete own school" on class_payment_deadlines for delete
  using (school_id = current_school_id() and has_permission('classes', 'delete') and has_class_access(class_id, school_year));

-- --- students : accès direct via class_id + school_year ----------------------
drop policy if exists "select own school" on students;
drop policy if exists "insert own school" on students;
drop policy if exists "update own school" on students;
drop policy if exists "delete own school" on students;

create policy "select own school" on students for select
  using (school_id = current_school_id() and has_permission('students', 'view') and has_class_access(class_id, school_year));
create policy "insert own school" on students for insert
  with check (school_id = current_school_id() and has_permission('students', 'create') and has_class_access(class_id, school_year));
create policy "update own school" on students for update
  using (school_id = current_school_id() and has_class_access(class_id, school_year))
  with check (school_id = current_school_id() and has_permission('students', 'edit') and has_class_access(class_id, school_year));
create policy "delete own school" on students for delete
  using (school_id = current_school_id() and has_permission('students', 'delete') and has_class_access(class_id, school_year));

-- --- grades : a aussi directement class_id + school_year ---------------------
drop policy if exists "select own school" on grades;
drop policy if exists "insert own school" on grades;
drop policy if exists "update own school" on grades;
drop policy if exists "delete own school" on grades;

create policy "select own school" on grades for select
  using (school_id = current_school_id() and has_permission('grades', 'view') and has_class_access(class_id, school_year));
create policy "insert own school" on grades for insert
  with check (school_id = current_school_id() and has_permission('grades', 'create') and has_class_access(class_id, school_year));
create policy "update own school" on grades for update
  using (school_id = current_school_id() and has_class_access(class_id, school_year))
  with check (school_id = current_school_id() and has_permission('grades', 'edit') and has_class_access(class_id, school_year));
create policy "delete own school" on grades for delete
  using (school_id = current_school_id() and has_permission('grades', 'delete') and has_class_access(class_id, school_year));

-- --- payments : classe retrouvée via l'élève, année = celle du paiement -----
drop policy if exists "select own school" on payments;
drop policy if exists "insert own school" on payments;
drop policy if exists "update own school" on payments;
drop policy if exists "delete own school" on payments;

create policy "select own school" on payments for select
  using (
    school_id = current_school_id() and has_permission('payments', 'view')
    and has_class_access((select class_id from students where id = payments.student_id), payments.school_year)
  );
create policy "insert own school" on payments for insert
  with check (
    school_id = current_school_id() and has_permission('payments', 'create')
    and has_class_access((select class_id from students where id = payments.student_id), payments.school_year)
  );
create policy "update own school" on payments for update
  using (school_id = current_school_id())
  with check (
    school_id = current_school_id() and has_permission('payments', 'edit')
    and has_class_access((select class_id from students where id = payments.student_id), payments.school_year)
  );
create policy "delete own school" on payments for delete
  using (
    school_id = current_school_id() and has_permission('payments', 'delete')
    and has_class_access((select class_id from students where id = payments.student_id), payments.school_year)
  );

-- --- notifications : classe retrouvée via l'élève, année = celle du rappel -
drop policy if exists "select own school" on notifications;
drop policy if exists "insert own school" on notifications;
drop policy if exists "update own school" on notifications;
drop policy if exists "delete own school" on notifications;

create policy "select own school" on notifications for select
  using (
    school_id = current_school_id() and has_permission('students', 'view')
    and has_class_access((select class_id from students where id = notifications.student_id), notifications.school_year)
  );
create policy "insert own school" on notifications for insert
  with check (
    school_id = current_school_id() and has_permission('students', 'create')
    and has_class_access((select class_id from students where id = notifications.student_id), notifications.school_year)
  );
create policy "update own school" on notifications for update
  using (school_id = current_school_id())
  with check (
    school_id = current_school_id() and has_permission('students', 'edit')
    and has_class_access((select class_id from students where id = notifications.student_id), notifications.school_year)
  );
create policy "delete own school" on notifications for delete
  using (
    school_id = current_school_id() and has_permission('students', 'delete')
    and has_class_access((select class_id from students where id = notifications.student_id), notifications.school_year)
  );
