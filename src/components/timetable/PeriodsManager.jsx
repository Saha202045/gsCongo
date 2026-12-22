import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Clock, Plus, Trash2, Edit } from "lucide-react";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/contexts/ConfirmContext";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

export default function PeriodsManager({ open, onClose, onChange }) {
  const confirm = useConfirm();
  const [periods, setPeriods] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ label: "", start_time: "", end_time: "" });
  const [deleteBlocked, setDeleteBlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (open) loadPeriods();
  }, [open]);

  const loadPeriods = async () => {
    const { data } = await supabase.from('time_periods').select('*').order('start_time');
    setPeriods(data || []);
  };

  const resetForm = () => {
    setForm({ label: "", start_time: "", end_time: "" });
    setEditingId(null);
    setErrors({});
  };

  const startEdit = (period) => {
    setEditingId(period.id);
    setForm({ label: period.label, start_time: period.start_time, end_time: period.end_time });
    setErrors({});
  };

  const validate = () => {
    const newErrors = {};
    if (!form.start_time) newErrors.start_time = "L'heure de début est obligatoire";
    if (!form.end_time) newErrors.end_time = "L'heure de fin est obligatoire";
    if (form.start_time && form.end_time && form.end_time <= form.start_time) {
      newErrors.end_time = "L'heure de fin doit être après l'heure de début";
    }
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = validate();
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      notify("Veuillez renseigner les heures de début et de fin");
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      // ✅ Le libellé est accessoire : si laissé vide, l'heure sert elle-même de libellé
      const dataToSave = {
        label: form.label.trim() || `${form.start_time} – ${form.end_time}`,
        start_time: form.start_time,
        end_time: form.end_time
      };

      if (editingId) {
        const { error } = await supabase.from('time_periods').update(dataToSave).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('time_periods').insert([dataToSave]);
        if (error) throw error;
      }

      resetForm();
      await loadPeriods();
      onChange?.();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de l'enregistrement", { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const requestDelete = async (period) => {
    const [slotUsages, overrideUsages] = await Promise.all([
      supabase.from('timetable_slots').select('id').eq('period_id', period.id),
      supabase.from('timetable_overrides').select('id').eq('period_id', period.id)
    ]);

    if ((slotUsages.data?.length || 0) > 0 || (overrideUsages.data?.length || 0) > 0) {
      setDeleteBlocked(true);
      return;
    }

    if (!(await confirm(`Supprimer le créneau "${period.label}" ?`))) return;

    try {
      const { error } = await supabase.from('time_periods').delete().eq('id', period.id);
      if (error) throw error;
      await loadPeriods();
      onChange?.();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de la suppression", { variant: 'destructive' });
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => { if (!v) { resetForm(); onClose(); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clock className="w-5 h-5" />
              Gérer les créneaux horaires
            </DialogTitle>
          </DialogHeader>

          {periods.length > 0 && (
            <div className="space-y-2">
              {periods.map(period => {
                const autoLabel = `${period.start_time} – ${period.end_time}`;
                const hasCustomLabel = period.label !== autoLabel;
                return (
                <div key={period.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border">
                  <div>
                    <span className="font-medium text-slate-800">{autoLabel}</span>
                    {hasCustomLabel && <span className="text-sm text-slate-500 ml-2">({period.label})</span>}
                  </div>
                  <div className="flex gap-1">
                    <Button type="button" variant="ghost" size="icon" onClick={() => startEdit(period)}>
                      <Edit className="w-4 h-4 text-slate-500" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" onClick={() => requestDelete(period)}>
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </Button>
                  </div>
                </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleSubmit} className="border-t pt-4 space-y-3">
            <h4 className="font-semibold text-slate-700">{editingId ? "Modifier le créneau" : "Ajouter un créneau horaire"}</h4>
            <div>
              <Label>Libellé (optionnel)</Label>
              <Input
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="Laissez vide pour utiliser l'heure (ex: 07:30 – 08:20)"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Heure de début *</Label>
                <Input
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  className={cn(errors.start_time && "border-red-500 focus-visible:ring-red-500")}
                />
                <FieldError message={errors.start_time} />
              </div>
              <div>
                <Label>Heure de fin *</Label>
                <Input
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                  className={cn(errors.end_time && "border-red-500 focus-visible:ring-red-500")}
                />
                <FieldError message={errors.end_time} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              {editingId && (
                <Button type="button" variant="outline" onClick={resetForm}>
                  Annuler
                </Button>
              )}
              <Button type="submit" disabled={loading}>
                <Plus className="w-4 h-4 mr-2" />
                {editingId ? "Enregistrer" : "Ajouter"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteBlocked} onOpenChange={() => setDeleteBlocked(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Impossible de supprimer ce créneau</AlertDialogTitle>
            <AlertDialogDescription>
              Il est utilisé dans l'emploi du temps (planning de base ou exception ponctuelle) d'au moins une classe. Retirez d'abord ce qui l'utilise.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setDeleteBlocked(false)}>Compris</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
