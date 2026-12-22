import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useSchoolYear } from '@/contexts/SchoolYearContext'; // ✅ Importer le hook
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Calendar } from "lucide-react"; // ✅ Ajouter Calendar
import { notify } from "@/lib/notify";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

const MONTHS = [
  "Septembre", "Octobre", "Novembre", "Décembre",
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août"
];

export default function PaymentForm({ open, onClose, payment, studentId, onSave }) {
  const { selectedYear } = useSchoolYear(); // ✅ Utiliser le hook
  
  const [formData, setFormData] = useState({
    student_id: studentId || "",
    amount: "",
    payment_date: new Date().toISOString().split("T")[0],
    payment_method: "Espèces",
    payment_type: "Scolarité",
    school_year: selectedYear, // ✅ Utiliser selectedYear
    trimester: "Trimestre 1",
    months: [],
    receipt_number: "",
    notes: ""
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [students, setStudents] = useState([]);

  // Charger les élèves
  useEffect(() => {
    if (open) {
      loadStudents();
    }
  }, [open]);

  const loadStudents = async () => {
    const { data } = await supabase
      .from('students')
      .select('*')
      .eq('status', 'Actif')
      .eq('school_year', selectedYear) // ✅ Filtrer par année active
      .order('last_name');
    setStudents(data || []);
  };

  useEffect(() => {
    if (payment) {
      setFormData({
        ...payment,
        payment_date: payment.payment_date?.split("T")[0] || "",
        amount: payment.amount?.toString() || "",
        months: payment.months || []
      });
    } else {
      setFormData({
        student_id: studentId || "",
        amount: "",
        payment_date: new Date().toISOString().split("T")[0],
        payment_method: "Espèces",
        payment_type: "Scolarité",
        school_year: selectedYear, // ✅ Utiliser selectedYear
        trimester: "Trimestre 1",
        months: [],
        receipt_number: `REC-${Date.now().toString().slice(-8)}`,
        notes: ""
      });
    }
    setErrors({});
  }, [payment, studentId, open, selectedYear]); // ✅ Ajouter selectedYear

  const toggleMonth = (month) => {
    const months = formData.months.includes(month)
      ? formData.months.filter(m => m !== month)
      : [...formData.months, month];
    setFormData({ ...formData, months });
  };

  const selectAllMonths = () => {
    setFormData({ ...formData, months: [...MONTHS] });
  };

  const clearAllMonths = () => {
    setFormData({ ...formData, months: [] });
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.student_id) newErrors.student_id = "L'élève est obligatoire";
    if (!formData.payment_type) newErrors.payment_type = "Le type de paiement est obligatoire";
    if (formData.amount === "" || formData.amount === null) {
      newErrors.amount = "Le montant est obligatoire";
    } else if (isNaN(parseFloat(formData.amount)) || parseFloat(formData.amount) <= 0) {
      newErrors.amount = "Le montant doit être un nombre positif";
    }
    if (!formData.payment_date) newErrors.payment_date = "La date est obligatoire";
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
      const data = {
        ...formData,
        amount: parseFloat(formData.amount),
        school_year: selectedYear // ✅ Forcer l'année active
      };

      if (payment?.id) {
        const { error } = await supabase
          .from('payments')
          .update(data)
          .eq('id', payment.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('payments')
          .insert([data]);

        if (error) throw error;
      }

      onSave();
      onClose();
    } catch (error) {
      console.error('Erreur:', error);
      notify('Erreur lors de l\'enregistrement', { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const selectedStudent = students.find(s => s.id === formData.student_id);

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{payment ? "Modifier le paiement" : "Nouveau paiement"}</SheetTitle>
        </SheetHeader>
        <form onSubmit={handleSubmit} className="space-y-6 mt-6">
          {/* ✅ ANNÉE SCOLAIRE GRISÉE (comme StudentForm) */}
          <div className="p-4 bg-gradient-to-r from-blue-50 to-blue-100 rounded-lg border-2 border-blue-200">
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-blue-600" />
              <div className="flex-1">
                <Label className="text-blue-900 font-semibold">Année scolaire</Label>
                <Input
                  value={selectedYear}
                  disabled
                  className="mt-1 bg-white border-blue-300 text-blue-900 font-semibold cursor-not-allowed"
                />
              </div>
            </div>
            <p className="text-xs text-blue-700 mt-2">
              {payment ? "L'année scolaire ne peut pas être modifiée" : "Le paiement sera enregistré pour l'année scolaire active"}
            </p>
          </div>

          <div className="space-y-2">
            <Label>Élève *</Label>
            <Select 
              value={formData.student_id} 
              onValueChange={(v) => setFormData({ ...formData, student_id: v })}
              disabled={!!studentId}
            >
              <SelectTrigger className={cn(errors.student_id && "border-red-500 focus:ring-red-500")}><SelectValue placeholder="Sélectionner un élève" /></SelectTrigger>
              <SelectContent>
                {students.length === 0 ? (
                  <div className="p-4 text-sm text-slate-500">
                    Aucun élève actif pour l'année {selectedYear}
                  </div>
                ) : (
                  students.map(s => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.first_name} {s.last_name} {s.matricule && `- ${s.matricule}`}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <FieldError message={errors.student_id} />
            {selectedStudent?.class_id && (
              <p className="text-sm text-slate-500">
                Classe: {selectedStudent?.class_id || "-"}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Type de paiement *</Label>
            <Select value={formData.payment_type} onValueChange={(v) => setFormData({ ...formData, payment_type: v })}>
              <SelectTrigger className={cn(errors.payment_type && "border-red-500 focus:ring-red-500")}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Inscription">Inscription</SelectItem>
                <SelectItem value="Scolarité">Scolarité</SelectItem>
                <SelectItem value="Cantine">Cantine</SelectItem>
                <SelectItem value="Transport">Transport</SelectItem>
                <SelectItem value="Uniforme">Uniforme</SelectItem>
                <SelectItem value="Autre">Autre</SelectItem>
              </SelectContent>
            </Select>
            <FieldError message={errors.payment_type} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Montant (FCFA) *</Label>
              <Input
                type="number"
                placeholder="50000"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                className={cn(errors.amount && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.amount} />
            </div>
            <div className="space-y-2">
              <Label>Date *</Label>
              <Input
                type="date"
                value={formData.payment_date}
                onChange={(e) => setFormData({ ...formData, payment_date: e.target.value })}
                className={cn(errors.payment_date && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.payment_date} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Mode de paiement</Label>
              <Select value={formData.payment_method} onValueChange={(v) => setFormData({ ...formData, payment_method: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Espèces">Espèces</SelectItem>
                  <SelectItem value="Chèque">Chèque</SelectItem>
                  <SelectItem value="Virement">Virement</SelectItem>
                  <SelectItem value="Carte bancaire">Carte bancaire</SelectItem>
                  <SelectItem value="Mobile Money">Mobile Money</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Trimestre</Label>
              <Select value={formData.trimester} onValueChange={(v) => setFormData({ ...formData, trimester: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Trimestre 1">Trimestre 1</SelectItem>
                  <SelectItem value="Trimestre 2">Trimestre 2</SelectItem>
                  <SelectItem value="Trimestre 3">Trimestre 3</SelectItem>
                  <SelectItem value="Annuel">Annuel</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>N° Reçu</Label>
            <Input
              value={formData.receipt_number}
              onChange={(e) => setFormData({ ...formData, receipt_number: e.target.value })}
              placeholder={`REC-${Date.now().toString().slice(-8)}`}
            />
          </div>

          {formData.payment_type === "Scolarité" && (
            <div className="space-y-3 p-4 border border-slate-200 rounded-lg bg-slate-50">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold">Mois payés</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={selectAllMonths}
                    className="h-7 text-xs"
                  >
                    Tout
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={clearAllMonths}
                    className="h-7 text-xs"
                  >
                    Effacer
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {MONTHS.map((month) => (
                  <div key={month} className="flex items-center space-x-2">
                    <Checkbox
                      id={month}
                      checked={formData.months.includes(month)}
                      onCheckedChange={() => toggleMonth(month)}
                    />
                    <label
                      htmlFor={month}
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                    >
                      {month}
                    </label>
                  </div>
                ))}
              </div>
              {formData.months.length > 0 && (
                <p className="text-sm text-slate-600 mt-2">
                  <span className="font-medium">{formData.months.length}</span> mois sélectionné{formData.months.length > 1 ? "s" : ""}
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label>Notes</Label>
            <Textarea
              placeholder="Commentaires..."
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            />
          </div>

          <div className="flex gap-3 pt-4">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={loading} className="flex-1 bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
              {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {payment ? "Mettre à jour" : "Enregistrer"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}