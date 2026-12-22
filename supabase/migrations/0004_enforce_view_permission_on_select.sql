-- ============================================================================
-- Correctif de sécurité : les policies SELECT ne vérifiaient que l'école
-- (school_id = current_school_id()), jamais la permission "Voir" du rôle.
-- Un utilisateur dont le rôle n'a pas "Voir" sur un module pouvait donc
-- quand même lire ces données en appelant directement la table (le masquage
-- de menu/boutons n'était qu'un confort d'interface, pas une vraie barrière).
--
-- app_settings reste volontairement filtré uniquement par école (pas par
-- permission) : c'est le nom/logo/thème affichés dans toute l'interface pour
-- tout le monde, peu importe le rôle — pas une donnée sensible à restreindre.
-- ============================================================================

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
      ('class_subjects', 'classes'),
      ('grades', 'grades'),
      ('payments', 'payments'),
      ('payrolls', 'teachers'),
      ('notifications', 'students'),
      ('class_payment_deadlines', 'classes'),
      ('time_periods', 'timetable'),
      ('timetable_slots', 'timetable'),
      ('holidays', 'timetable'),
      ('timetable_overrides', 'timetable')
    ) as x(table_name, resource)
  loop
    execute format('drop policy if exists "select own school" on %I;', t.table_name);
    execute format(
      'create policy "select own school" on %I for select using (school_id = current_school_id() and has_permission(%L, ''view''));',
      t.table_name, t.resource
    );
  end loop;
end $$;
