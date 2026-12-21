import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/database";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarOff, Plus, Trash2, Edit } from "lucide-react";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/contexts/ConfirmContext";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

const COUNTRY_STORAGE_KEY = "edugestion_country";

// ✅ Suggestions à date fixe uniquement (pas de fêtes mobiles type Pâques/Ascension,
// trop incertaines sans confirmation officielle) — l'utilisateur les valide une par une.
const SUGGESTIONS_BY_COUNTRY = {
  roc: [
    { label: "Jour de l'An", month_day: "01-01" },
    { label: "Fête du Travail", month_day: "05-01" },
    { label: "Fête Nationale", month_day: "08-15" },
    { label: "Toussaint", month_day: "11-01" },
    { label: "Noël", month_day: "12-25" }
  ],
  rdc: [
    { label: "Jour de l'An", month_day: "01-01" },
    { label: "Jour des Martyrs", month_day: "01-04" },
    { label: "Fête du Travail", month_day: "05-01" },
    { label: "Fête de l'Indépendance", month_day: "06-30" },
    { label: "Toussaint", month_day: "11-01" },
    { label: "Noël", month_day: "12-25" }
  ]
};

export default function HolidaysManager({ open, onClose, onChange, referenceYear }) {
  const confirm = useConfirm();
  const [country, setCountry] = useState(() => localStorage.getItem(COUNTRY_STORAGE_KEY) || "");
  const [holidays, setHolidays] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ label: "", start_date: "", end_date: "" });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (open) loadHolidays();
  }, [open]);

  const loadHolidays = async () => {
    const { data } = await supabase.from('holidays').select('*').order('start_date');
    setHolidays(data || []);
  };

  const handleCountryChange = (value) => {
    setCountry(value);
    localStorage.setItem(COUNTRY_STORAGE_KEY, value);
  };

  const resetForm = () => {
    setForm({ label: "", start_date: "", end_date: "" });
    setEditingId(null);
    setErrors({});
  };

  const startEdit = (holiday) => {
    setEditingId(holiday.id);
    setForm({ label: holiday.label, start_date: holiday.start_date, end_date: holiday.end_date || "" });
    setErrors({});
  };

  const validate = () => {
    const newErrors = {};
    if (!form.label.trim()) newErrors.label = "Le libellé est obligatoire";
    if (!form.start_date) newErrors.start_date = "La date de début est obligatoire";
    if (form.end_date && form.start_date && form.end_date < form.start_date) {
      newErrors.end_date = "La date de fin doit être après la date de début";
    }
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = validate();
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      notify("Veuillez renseigner le libellé et la date");
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const dataToSave = {
        label: form.label.trim(),
        start_date: form.start_date,
        end_date: form.end_date || null
      };

      if (editingId) {
        const { error } = await supabase.from('holidays').update(dataToSave).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('holidays').insert([dataToSave]);
        if (error) throw error;
      }

      resetForm();
      await loadHolidays();
      onChange?.();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de l'enregistrement", { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (holiday) => {
    if (!(await confirm(`Supprimer "${holiday.label}" ?`))) return;
    try {
      const { error } = await supabase.from('holidays').delete().eq('id', holiday.id);
      if (error) throw error;
      await loadHolidays();
      onChange?.();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de la suppression", { variant: 'destructive' });
    }
  };

  // ✅ Année de référence pour dater les suggestions (l'année scolaire couvre 2 années civiles)
  const [refStartYear] = (referenceYear || "").split("-");

  const addSuggestion = async (suggestion) => {
    const [month] = suggestion.month_day.split("-");
    // Sept-Déc → première année civile de l'année scolaire ; Jan-Août → seconde
    const year = Number(month) >= 9 ? refStartYear : Number(refStartYear) + 1;
    const startDate = `${year}-${suggestion.month_day}`;

    try {
      const { error } = await supabase.from('holidays').insert([{ label: suggestion.label, start_date: startDate, end_date: null }]);
      if (error) throw error;
      await loadHolidays();
      onChange?.();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de l'ajout", { variant: 'destructive' });
    }
  };

  const suggestions = SUGGESTIONS_BY_COUNTRY[country] || [];
  const alreadyAdded = (suggestion) => {
    const [month] = suggestion.month_day.split("-");
    const year = Number(month) >= 9 ? refStartYear : Number(refStartYear) + 1;
    const startDate = `${year}-${suggestion.month_day}`;
    return holidays.some(h => h.start_date === startDate && h.label === suggestion.label);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) { resetForm(); onClose(); } }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarOff className="w-5 h-5" />
            Gérer les jours fériés
          </DialogTitle>
        </DialogHeader>

        <div>
          <Label>Pays de l'établissement</Label>
          <Select value={country} onValueChange={handleCountryChange}>
            <SelectTrigger>
              <SelectValue placeholder="Sélectionner un pays" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="roc">République du Congo (Brazzaville)</SelectItem>
              <SelectItem value="rdc">RD Congo (Kinshasa)</SelectItem>
              <SelectItem value="other">Autre</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {suggestions.length > 0 && (
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-xs text-blue-800 mb-2">
              Suggestions à date fixe pour l'année {referenceYear} — à vérifier, non garanties officielles :
            </p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map(s => (
                <Button
                  key={s.label}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={alreadyAdded(s)}
                  onClick={() => addSuggestion(s)}
                  className="text-xs h-7"
                >
                  {alreadyAdded(s) ? "✓ " : <Plus className="w-3 h-3 mr-1" />}
                  {s.label}
                </Button>
              ))}
            </div>
          </div>
        )}

        {holidays.length > 0 && (
          <div className="space-y-2">
            {holidays.map(holiday => (
              <div key={holiday.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border">
                <div>
                  <span className="font-medium text-slate-800">{holiday.label}</span>
                  <span className="text-sm text-slate-500 ml-2">
                    {holiday.start_date}{holiday.end_date && holiday.end_date !== holiday.start_date ? ` → ${holiday.end_date}` : ""}
                  </span>
                </div>
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="icon" onClick={() => startEdit(holiday)}>
                    <Edit className="w-4 h-4 text-slate-500" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => handleDelete(holiday)}>
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="border-t pt-4 space-y-3">
          <h4 className="font-semibold text-slate-700">{editingId ? "Modifier" : "Ajouter manuellement"}</h4>
          <div>
            <Label>Libellé *</Label>
            <Input
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              placeholder="Ex: Vacances de Noël"
              className={cn(errors.label && "border-red-500 focus-visible:ring-red-500")}
            />
            <FieldError message={errors.label} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Date de début *</Label>
              <Input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className={cn(errors.start_date && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.start_date} />
            </div>
            <div>
              <Label>Date de fin</Label>
              <Input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                placeholder="Optionnel, pour une plage"
                className={cn(errors.end_date && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.end_date} />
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
  );
}
