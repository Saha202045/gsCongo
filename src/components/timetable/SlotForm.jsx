import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/database";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarClock, Trash2 } from "lucide-react";
import { findConflictingSlot } from "@/lib/timetableConflict";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/contexts/ConfirmContext";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

export default function SlotForm({
  open,
  onClose,
  className,
  dayLabel,
  period,
  schoolYear,
  classSubjectsForClass, // class_subjects de CETTE classe, déjà fusionnés avec name/code/teacherName
  allTimetableSlots,     // tous les créneaux de l'année (toutes classes) pour la détection de conflit
  allClassSubjects,      // tous les class_subjects de l'année (toutes classes) pour résoudre les enseignants
  classes,               // pour nommer la classe en conflit
  classId,
  dayOfWeek,
  existingSlot,          // le créneau existant si la case est déjà occupée, sinon null
  onSave
}) {
  const confirm = useConfirm();
  const [classSubjectId, setClassSubjectId] = useState("");
  const [room, setRoom] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (open) {
      setClassSubjectId(existingSlot?.class_subject_id || "");
      setRoom(existingSlot?.room || "");
    }
    setErrors({});
  }, [open, existingSlot]);

  const selectedClassSubject = classSubjectsForClass.find(cs => cs.id === classSubjectId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!classSubjectId) {
      setErrors({ classSubjectId: "La matière est obligatoire" });
      notify("Veuillez sélectionner une matière");
      return;
    }
    setErrors({});

    setLoading(true);
    try {
      // ✅ Vérification de conflit : l'enseignant de cette matière n'est-il pas déjà
      // occupé sur ce jour/période dans une autre classe, cette même année scolaire ?
      const conflict = findConflictingSlot({
        slots: allTimetableSlots,
        classSubjects: allClassSubjects,
        classes,
        dayOfWeek,
        periodId: period.id,
        teacherId: selectedClassSubject?.teacher_id,
        classId,
        excludeSlotId: existingSlot?.id
      });

      if (conflict) {
        notify(`❌ Conflit : cet enseignant est déjà occupé sur ${dayLabel} - ${period.label} dans la classe "${conflict.className}".`, { variant: 'destructive' });
        setLoading(false);
        return;
      }

      const dataToSave = {
        class_id: classId,
        class_subject_id: classSubjectId,
        day_of_week: dayOfWeek,
        period_id: period.id,
        school_year: schoolYear,
        room: room.trim() || null
      };

      if (existingSlot) {
        const { error } = await supabase.from('timetable_slots').update(dataToSave).eq('id', existingSlot.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('timetable_slots').insert([dataToSave]);
        if (error) throw error;
      }

      onSave();
      onClose();
    } catch (error) {
      console.error('Erreur:', error);
      notify('Erreur lors de l\'enregistrement: ' + error.message, { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!existingSlot) return;
    if (!(await confirm("Retirer cette matière de ce créneau ?"))) return;

    setLoading(true);
    try {
      const { error } = await supabase.from('timetable_slots').delete().eq('id', existingSlot.id);
      if (error) throw error;
      onSave();
      onClose();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de la suppression", { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="w-5 h-5" />
            {className} — {dayLabel} — {period?.label}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {classSubjectsForClass.length === 0 ? (
            <p className="text-sm text-slate-500">
              Aucune matière n'est encore affectée à cette classe pour l'année {schoolYear}. Ajoutez-en depuis la fiche de la classe (onglet Matières).
            </p>
          ) : (
            <>
              <div>
                <Label>Matière *</Label>
                <Select value={classSubjectId} onValueChange={(value) => { setClassSubjectId(value); setErrors({}); }}>
                  <SelectTrigger className={cn(errors.classSubjectId && "border-red-500 focus:ring-red-500")}>
                    <SelectValue placeholder="Sélectionner une matière" />
                  </SelectTrigger>
                  <SelectContent>
                    {classSubjectsForClass.map(cs => (
                      <SelectItem key={cs.id} value={cs.id}>
                        {cs.subjectName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError message={errors.classSubjectId} />
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border text-sm">
                <span className="text-slate-500">Enseignant : </span>
                <span className="font-medium text-slate-800">
                  {selectedClassSubject
                    ? (selectedClassSubject.teacherName || "Non assigné à cette matière dans la fiche classe")
                    : "—"}
                </span>
              </div>

              <div>
                <Label>Salle</Label>
                <Input
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="Optionnel, ex: Salle 12"
                />
              </div>
            </>
          )}

          <div className="flex justify-between gap-2 pt-4 border-t">
            {existingSlot ? (
              <Button type="button" variant="ghost" onClick={handleDelete} className="text-red-500 hover:text-red-700">
                <Trash2 className="w-4 h-4 mr-2" />
                Retirer
              </Button>
            ) : <div />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Annuler
              </Button>
              <Button type="submit" disabled={loading || classSubjectsForClass.length === 0}>
                {loading ? "Enregistrement..." : "Enregistrer"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
