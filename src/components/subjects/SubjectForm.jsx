import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/database";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { BookMarked } from "lucide-react";
import { notify } from "@/lib/notify";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

export default function SubjectForm({ open, onClose, subject, onSave }) {
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    hours_per_week: ""
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (subject) {
      setFormData({
        name: subject.name || "",
        code: subject.code || "",
        hours_per_week: subject.hours_per_week || ""
      });
    } else {
      setFormData({ name: "", code: "", hours_per_week: "" });
    }
    setErrors({});
  }, [subject, open]);

  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = "Le nom de la matière est obligatoire";
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = validate();
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      notify('Veuillez remplir les champs obligatoires', { variant: 'destructive' });
      return;
    }
    setErrors({});
    setLoading(true);

    try {
      const dataToSave = {
        name: formData.name.trim(),
        code: formData.code.trim() || null,
        hours_per_week: formData.hours_per_week ? parseInt(formData.hours_per_week) : null
      };

      if (subject?.id) {
        const { error } = await supabase
          .from('subjects')
          .update(dataToSave)
          .eq('id', subject.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('subjects')
          .insert([dataToSave]);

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

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookMarked className="w-5 h-5" />
            {subject ? "Modifier la matière" : "Nouvelle matière"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Nom de la matière *</Label>
            <Input
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Ex: Mathématiques"
              className={cn(errors.name && "border-red-500 focus-visible:ring-red-500")}
            />
            <FieldError message={errors.name} />
          </div>

          <div>
            <Label>Code</Label>
            <Input
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value })}
              placeholder="Ex: MATH"
            />
          </div>

          <div>
            <Label>Heures par semaine</Label>
            <Input
              type="number"
              min="0"
              max="40"
              value={formData.hours_per_week}
              onChange={(e) => setFormData({ ...formData, hours_per_week: e.target.value })}
              placeholder="Ex: 4"
            />
            <p className="text-xs text-slate-500 mt-1">
              Optionnel - Volume horaire indicatif de la matière
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]"
            >
              {loading ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
