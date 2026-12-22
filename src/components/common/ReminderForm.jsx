import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { BellPlus } from "lucide-react";
import { notify } from "@/lib/notify";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

export default function ReminderForm({ open, onClose, reminder, onSave }) {
  const [form, setForm] = useState({ title: "", message: "", date: "", time: "" });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (open) {
      if (reminder) {
        const [date, time] = (reminder.remind_at || "").split("T");
        setForm({
          title: reminder.title || "",
          message: reminder.message || "",
          date: date || "",
          time: time || "08:00"
        });
      } else {
        const now = new Date();
        setForm({
          title: "",
          message: "",
          date: now.toISOString().split("T")[0],
          time: "08:00"
        });
      }
    }
    setErrors({});
  }, [open, reminder]);

  const validate = () => {
    const newErrors = {};
    if (!form.title.trim()) newErrors.title = "Le titre est obligatoire";
    if (!form.date) newErrors.date = "La date est obligatoire";
    if (!form.time) newErrors.time = "L'heure est obligatoire";
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = validate();
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      notify("Veuillez remplir les champs obligatoires");
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const dataToSave = {
        title: form.title.trim(),
        message: form.message.trim() || null,
        type: 'custom_reminder',
        priority: 'medium',
        is_read: 0,
        remind_at: `${form.date}T${form.time}`
      };

      if (reminder?.id) {
        const { error } = await supabase.from('notifications').update(dataToSave).eq('id', reminder.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('notifications').insert([dataToSave]);
        if (error) throw error;
      }

      onSave();
      onClose();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de l'enregistrement du rappel", { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BellPlus className="w-5 h-5" />
            {reminder ? "Modifier le rappel" : "Nouveau rappel"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Titre *</Label>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ex: Inscrire le nouvel élève"
              className={cn(errors.title && "border-red-500 focus-visible:ring-red-500")}
            />
            <FieldError message={errors.title} />
          </div>

          <div>
            <Label>Note (optionnel)</Label>
            <textarea
              className="w-full border rounded-md p-2 min-h-[70px] text-sm"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Détails du rappel..."
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Date *</Label>
              <Input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={cn(errors.date && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.date} />
            </div>
            <div>
              <Label>Heure *</Label>
              <Input
                type="time"
                value={form.time}
                onChange={(e) => setForm({ ...form, time: e.target.value })}
                className={cn(errors.time && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.time} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
