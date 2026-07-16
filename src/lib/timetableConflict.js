// ✅ Vérifie si l'enseignant d'une matière est déjà occupé sur le même jour/période
// dans une autre classe, la même année scolaire. Partagé entre le glisser-déposer
// de la grille et le formulaire de case (SlotForm), pour ne pas dupliquer la règle.
export function findConflictingSlot({ slots, classSubjects, classes, dayOfWeek, periodId, teacherId, classId, excludeSlotId }) {
  if (!teacherId) return null;

  const conflictingSlot = slots.find(slot => {
    if (slot.id === excludeSlotId) return false; // le créneau qu'on est en train de remplacer
    if (slot.day_of_week !== dayOfWeek || slot.period_id !== periodId) return false;
    if (slot.class_id === classId) return false; // même classe = géré par la contrainte d'unicité
    const slotClassSubject = classSubjects.find(cs => cs.id === slot.class_subject_id);
    return slotClassSubject?.teacher_id === teacherId;
  });

  if (!conflictingSlot) return null;

  const conflictingClass = classes.find(c => c.id === conflictingSlot.class_id);
  return { slot: conflictingSlot, className: conflictingClass?.name || "classe inconnue" };
}
