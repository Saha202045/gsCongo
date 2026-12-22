import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarClock, RotateCcw, Ban } from "lucide-react";
import { findConflictForDate } from "@/lib/timetableSchedule";
import { notify } from "@/lib/notify";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

export default function OverrideForm({
  open,
  onClose,
  className,
  dateLabel,
  period,
  dateStr,
  dayOfWeek,
  classId,
  classSubjectsForClass, // class_subjects de cette classe (fusionnés avec subjectName/teacherName)
  classSubjects,         // toutes les class_subjects (toutes classes) pour résoudre les enseignants en conflit
  baseSlots,             // planning de base (toutes classes)
  overrides,             // toutes les exceptions ponctuelles (toutes classes)
  holidays,
  classes,
  existingOverride,      // l'exception déjà enregistrée sur cette case, si elle existe
  onSave
}) {
  const [classSubjectId, setClassSubjectId] = useState("");
  const [room, setRoom] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (open) {
      setClassSubjectId(existingOverride?.class_subject_id || "");
      setRoom(existingOverride?.room || "");
    }
    setErrors({});
  }, [open, existingOverride]);

  const selectedClassSubject = classSubjectsForClass.find(cs => cs.id === classSubjectId);

  const saveOverride = async (classSubjectIdToSave) => {
    setLoading(true);
    try {
      if (classSubjectIdToSave) {
        const teacherId = classSubjectsForClass.find(cs => cs.id === classSubjectIdToSave)?.teacher_id;
        const conflict = findConflictForDate({
          dateStr,
          dayOfWeek,
          periodId: period.id,
          teacherId,
          classId,
          classes,
          classSubjects,
          baseSlots,
          overrides,
          holidays
        });

        if (conflict) {
          notify(`❌ Conflit : cet enseignant est déjà occupé sur ${dateLabel} - ${period.label} dans la classe "${conflict.className}".`, { variant: 'destructive' });
          setLoading(false);
          return;
        }
      }

      const dataToSave = {
        class_id: classId,
        date: dateStr,
        period_id: period.id,
        class_subject_id: classSubjectIdToSave,
        room: room.trim() || null
      };

      if (existingOverride) {
        const { error } = await supabase.from('timetable_overrides').update(dataToSave).eq('id', existingOverride.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('timetable_overrides').insert([dataToSave]);
        if (error) throw error;
      }

      onSave();
      onClose();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de l'enregistrement: " + error.message, { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!classSubjectId) {
      setErrors({ classSubjectId: "La matière est obligatoire" });
      notify("Veuillez sélectionner une matière (ou choisir « Pas de cours ce jour »)");
      return;
    }
    setErrors({});
    saveOverride(classSubjectId);
  };

  const markNoClass = () => saveOverride(null);

  const revertToBase = async () => {
    if (!existingOverride) return;
    setLoading(true);
    try {
      const { error } = await supabase.from('timetable_overrides').delete().eq('id', existingOverride.id);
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
            {className} — {dateLabel} — {period?.label}
          </DialogTitle>
        </DialogHeader>

        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
          Cette modification ne s'applique qu'à cette date précise, sans toucher au planning de base.
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {classSubjectsForClass.length === 0 ? (
            <p className="text-sm text-slate-500">
              Aucune matière n'est affectée à cette classe. Ajoutez-en depuis la fiche de la classe (onglet Matières).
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

          <div className="flex flex-col gap-2 pt-4 border-t">
            <div className="flex justify-between gap-2">
              <Button type="button" variant="outline" onClick={markNoClass} disabled={loading}>
                <Ban className="w-4 h-4 mr-2" />
                Pas de cours ce jour
              </Button>
              {existingOverride && (
                <Button type="button" variant="ghost" onClick={revertToBase} disabled={loading} className="text-slate-500">
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Revenir au planning de base
                </Button>
              )}
            </div>
            <div className="flex justify-end gap-2">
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
