// ✅ Résolution du planning "effectif" pour une date précise : priorité
// jour férié > exception ponctuelle (timetable_overrides) > planning de base récurrent (timetable_slots).
// Partagé entre la vue Calendrier et la détection de conflit par date.

export function getHolidayForDate(holidays, dateStr) {
  return holidays.find(h => dateStr >= h.start_date && dateStr <= (h.end_date || h.start_date)) || null;
}

export function getEffectiveEntry({ classId, dateStr, dayOfWeek, periodId, baseSlots, overrides, holidays }) {
  const holiday = getHolidayForDate(holidays, dateStr);
  if (holiday) return { type: 'holiday', holiday };

  const override = overrides.find(o => o.class_id === classId && o.date === dateStr && o.period_id === periodId);
  if (override) return { type: 'override', override };

  const slot = baseSlots.find(s => s.class_id === classId && s.day_of_week === dayOfWeek && s.period_id === periodId);
  if (slot) return { type: 'base', slot };

  return { type: 'empty' };
}

// ✅ Un enseignant est-il déjà occupé ailleurs (autre classe) sur cette date/période précise,
// en tenant compte des exceptions ponctuelles de ces autres classes ?
export function findConflictForDate({ dateStr, dayOfWeek, periodId, teacherId, classId, classes, classSubjects, baseSlots, overrides, holidays }) {
  if (!teacherId) return null;

  for (const cls of classes) {
    if (cls.id === classId) continue;

    const entry = getEffectiveEntry({
      classId: cls.id,
      dateStr,
      dayOfWeek,
      periodId,
      baseSlots,
      overrides,
      holidays
    });

    let entryClassSubjectId = null;
    if (entry.type === 'override' && entry.override.class_subject_id) entryClassSubjectId = entry.override.class_subject_id;
    if (entry.type === 'base') entryClassSubjectId = entry.slot.class_subject_id;
    if (!entryClassSubjectId) continue;

    const entryClassSubject = classSubjects.find(cs => cs.id === entryClassSubjectId);
    if (entryClassSubject?.teacher_id === teacherId) {
      return { className: cls.name };
    }
  }

  return null;
}
