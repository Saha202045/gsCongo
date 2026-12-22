import React, { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Search, Loader2, Users } from "lucide-react";
import { notify } from "@/lib/notify";

const MONTHS = [
  "Septembre", "Octobre", "Novembre", "Décembre",
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août"
];

export default function FamilyPaymentForm({ open, onClose, students, onSaved }) {
  const { selectedYear } = useSchoolYear();
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [amounts, setAmounts] = useState({});
  const [paymentType, setPaymentType] = useState("Scolarité");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split("T")[0]);
  const [paymentMethod, setPaymentMethod] = useState("Espèces");
  const [trimester, setTrimester] = useState("Trimestre 1");
  const [months, setMonths] = useState([]);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);

  const filteredStudents = students.filter(s =>
    `${s.first_name} ${s.last_name} ${s.matricule || ""}`.toLowerCase().includes(search.toLowerCase())
  );

  const toggleStudent = (student) => {
    setSelectedIds(prev => {
      if (prev.includes(student.id)) {
        return prev.filter(id => id !== student.id);
      }
      setAmounts(a => ({ ...a, [student.id]: a[student.id] ?? "" }));
      return [...prev, student.id];
    });
  };

  const toggleMonth = (month) => {
    setMonths(prev => prev.includes(month) ? prev.filter(m => m !== month) : [...prev, month]);
  };

  const total = selectedIds.reduce((sum, id) => sum + (parseFloat(amounts[id]) || 0), 0);

  const resetForm = () => {
    setSearch("");
    setSelectedIds([]);
    setAmounts({});
    setPaymentType("Scolarité");
    setPaymentDate(new Date().toISOString().split("T")[0]);
    setPaymentMethod("Espèces");
    setTrimester("Trimestre 1");
    setMonths([]);
    setNotes("");
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (selectedIds.length < 2) {
      notify("Sélectionnez au moins deux élèves pour un paiement groupé");
      return;
    }
    const missingAmount = selectedIds.some(id => !amounts[id] || parseFloat(amounts[id]) <= 0);
    if (missingAmount) {
      notify("Renseignez un montant pour chaque élève sélectionné");
      return;
    }

    setLoading(true);
    try {
      const receiptNumber = `REC-${Date.now().toString().slice(-8)}`;
      const payloads = selectedIds.map(id => ({
        student_id: id,
        amount: parseFloat(amounts[id]),
        payment_date: paymentDate,
        payment_method: paymentMethod,
        payment_type: paymentType,
        school_year: selectedYear,
        trimester,
        months: paymentType === "Scolarité" ? months : [],
        receipt_number: receiptNumber,
        notes: notes || null
      }));

      const { data, error } = await supabase.from("payments").insert(payloads).select();
      if (error) throw error;

      notify(`${data.length} paiements enregistrés sous le reçu ${receiptNumber}`);
      onSaved(data);
      resetForm();
    } catch (error) {
      console.error("Erreur:", error);
      notify("Erreur lors de l'enregistrement du paiement groupé", { variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="w-5 h-5" />
            Paiement groupé (fratrie)
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          <p className="text-sm text-slate-500">
            Sélectionnez les enfants d'une même famille qui paient ensemble : un seul reçu sera généré pour tous.
          </p>

          <div>
            <Label>Élèves concernés *</Label>
            <div className="relative mt-1 mb-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Rechercher un élève..."
                className="pl-10"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="max-h-40 overflow-y-auto border rounded-lg divide-y">
              {filteredStudents.map(s => (
                <label key={s.id} className="flex items-center gap-3 p-2 cursor-pointer hover:bg-slate-50">
                  <Checkbox checked={selectedIds.includes(s.id)} onCheckedChange={() => toggleStudent(s)} />
                  <span className="text-sm">{s.first_name} {s.last_name} {s.matricule && `(${s.matricule})`}</span>
                </label>
              ))}
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="space-y-2">
              <Label>Montant par élève (FCFA) *</Label>
              {selectedIds.map(id => {
                const student = students.find(s => s.id === id);
                return (
                  <div key={id} className="flex items-center gap-3">
                    <span className="text-sm text-slate-700 flex-1 truncate">{student?.first_name} {student?.last_name}</span>
                    <Input
                      type="number"
                      className="w-32"
                      value={amounts[id] || ""}
                      onChange={(e) => setAmounts({ ...amounts, [id]: e.target.value })}
                      placeholder="0"
                    />
                  </div>
                );
              })}
              <p className="text-sm font-semibold text-slate-700 text-right">Total : {total.toLocaleString()} FCFA</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Type de paiement</Label>
              <Select value={paymentType} onValueChange={setPaymentType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Inscription">Inscription</SelectItem>
                  <SelectItem value="Scolarité">Scolarité</SelectItem>
                  <SelectItem value="Cantine">Cantine</SelectItem>
                  <SelectItem value="Transport">Transport</SelectItem>
                  <SelectItem value="Uniforme">Uniforme</SelectItem>
                  <SelectItem value="Autre">Autre</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Date *</Label>
              <Input type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Mode de paiement</Label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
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
            <div>
              <Label>Trimestre</Label>
              <Select value={trimester} onValueChange={setTrimester}>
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

          {paymentType === "Scolarité" && (
            <div className="space-y-2 p-3 border rounded-lg bg-slate-50">
              <Label className="text-sm">Mois payés (appliqués à tous les élèves sélectionnés)</Label>
              <div className="grid grid-cols-3 gap-2">
                {MONTHS.map(month => (
                  <div key={month} className="flex items-center gap-2">
                    <Checkbox checked={months.includes(month)} onCheckedChange={() => toggleMonth(month)} />
                    <span className="text-sm">{month}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Commentaires..." />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={handleClose}>Annuler</Button>
            <Button type="submit" disabled={loading} className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
              {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Enregistrer et générer le reçu
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
