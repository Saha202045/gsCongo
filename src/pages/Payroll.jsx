import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
//import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/common/PageHeader";
import DataTable from "@/components/common/DataTable";
import EmptyState from "@/components/common/EmptyState";
import { Receipt, Search, Edit, Trash2, Printer, Calendar } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Loader2 } from "lucide-react";

function PayrollForm({ open, onClose, payroll, onSave }) {
  const [formData, setFormData] = useState({
    teacher_id: "",
    month: "",
    base_salary: "",
    bonuses: "0",
    deductions: "0",
    net_salary: "",
    payment_date: "",
    payment_status: "En attente",
    payment_method: "Virement",
    notes: ""
  });
  const [loading, setLoading] = useState(false);

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers"],
    queryFn: () => base44.entities.Teacher.list()
  });

  React.useEffect(() => {
    if (payroll) {
      setFormData({
        ...payroll,
        base_salary: payroll.base_salary?.toString() || "",
        bonuses: payroll.bonuses?.toString() || "0",
        deductions: payroll.deductions?.toString() || "0",
        net_salary: payroll.net_salary?.toString() || "",
        payment_date: payroll.payment_date?.split("T")[0] || ""
      });
    } else {
      const currentMonth = new Date().toISOString().slice(0, 7);
      setFormData({
        teacher_id: "",
        month: currentMonth,
        base_salary: "",
        bonuses: "0",
        deductions: "0",
        net_salary: "",
        payment_date: new Date().toISOString().split("T")[0],
        payment_status: "En attente",
        payment_method: "Virement",
        notes: ""
      });
    }
  }, [payroll, open]);

  React.useEffect(() => {
    const base = parseFloat(formData.base_salary) || 0;
    const bonus = parseFloat(formData.bonuses) || 0;
    const deduct = parseFloat(formData.deductions) || 0;
    const net = base + bonus - deduct;
    setFormData(prev => ({ ...prev, net_salary: net.toString() }));
  }, [formData.base_salary, formData.bonuses, formData.deductions]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const data = {
      ...formData,
      base_salary: parseFloat(formData.base_salary),
      bonuses: parseFloat(formData.bonuses),
      deductions: parseFloat(formData.deductions),
      net_salary: parseFloat(formData.net_salary)
    };
    if (payroll) {
      await base44.entities.Payroll.update(payroll.id, data);
    } else {
      await base44.entities.Payroll.create(data);
    }
    setLoading(false);
    onSave();
    onClose();
  };

  const selectedTeacher = teachers.find(t => t.id === formData.teacher_id);

  React.useEffect(() => {
    if (selectedTeacher?.salary && !payroll) {
      setFormData(prev => ({ ...prev, base_salary: selectedTeacher.salary.toString() }));
    }
  }, [selectedTeacher, payroll]);

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{payroll ? "Modifier la fiche" : "Nouvelle fiche de paie"}</SheetTitle>
        </SheetHeader>
        <form onSubmit={handleSubmit} className="space-y-6 mt-6">
          <div className="space-y-2">
            <Label>Enseignant *</Label>
            <Select value={formData.teacher_id} onValueChange={(v) => setFormData({ ...formData, teacher_id: v })}>
              <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
              <SelectContent>
                {teachers.filter(t => t.status === "Actif").map(t => (
                  <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Mois *</Label>
              <Input type="month" required value={formData.month} onChange={(e) => setFormData({ ...formData, month: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Date de paiement</Label>
              <Input type="date" value={formData.payment_date} onChange={(e) => setFormData({ ...formData, payment_date: e.target.value })} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Salaire de base (FCFA) *</Label>
            <Input type="number" required value={formData.base_salary} onChange={(e) => setFormData({ ...formData, base_salary: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Primes (FCFA)</Label>
              <Input type="number" value={formData.bonuses} onChange={(e) => setFormData({ ...formData, bonuses: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Retenues (FCFA)</Label>
              <Input type="number" value={formData.deductions} onChange={(e) => setFormData({ ...formData, deductions: e.target.value })} />
            </div>
          </div>

          <div className="space-y-2 p-4 bg-emerald-50 rounded-lg">
            <Label className="text-emerald-700">Salaire net</Label>
            <p className="text-2xl font-bold text-emerald-700">{parseFloat(formData.net_salary || 0).toLocaleString()} FCFA</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Statut</Label>
              <Select value={formData.payment_status} onValueChange={(v) => setFormData({ ...formData, payment_status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="En attente">En attente</SelectItem>
                  <SelectItem value="Payé">Payé</SelectItem>
                  <SelectItem value="Annulé">Annulé</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Mode de paiement</Label>
              <Select value={formData.payment_method} onValueChange={(v) => setFormData({ ...formData, payment_method: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Virement">Virement</SelectItem>
                  <SelectItem value="Chèque">Chèque</SelectItem>
                  <SelectItem value="Espèces">Espèces</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={loading} className="flex-1 bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
              {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {payroll ? "Mettre à jour" : "Créer"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export default function Payroll() {
  const [showForm, setShowForm] = useState(false);
  const [selectedPayroll, setSelectedPayroll] = useState(null);
  const [deletePayroll, setDeletePayroll] = useState(null);
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("all");
  const queryClient = useQueryClient();

  const { data: payrolls = [], isLoading } = useQuery({
    queryKey: ["payrolls"],
    queryFn: () => base44.entities.Payroll.list("-month")
  });

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers"],
    queryFn: () => base44.entities.Teacher.list()
  });

  const handleDelete = async () => {
    await base44.entities.Payroll.delete(deletePayroll.id);
    queryClient.invalidateQueries(["payrolls"]);
    setDeletePayroll(null);
  };

  const getTeacher = (id) => teachers.find(t => t.id === id);

  const filteredPayrolls = payrolls.filter(p => {
    const teacher = getTeacher(p.teacher_id);
    const matchesSearch = teacher ? `${teacher.first_name} ${teacher.last_name}`.toLowerCase().includes(search.toLowerCase()) : false;
    const matchesMonth = monthFilter === "all" || p.month === monthFilter;
    return matchesSearch && matchesMonth;
  });

  const statusColors = {
    "En attente": "bg-amber-100 text-amber-700",
    "Payé": "bg-emerald-100 text-emerald-700",
    "Annulé": "bg-red-100 text-red-700"
  };

  const columns = [
    {
      header: "Enseignant",
      cell: (row) => {
        const teacher = getTeacher(row.teacher_id);
        return teacher ? `${teacher.first_name} ${teacher.last_name}` : "-";
      }
    },
    {
      header: "Mois",
      cell: (row) => {
        const [year, month] = row.month.split("-");
        const date = new Date(year, month - 1);
        return date.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
      }
    },
    {
      header: "Salaire de base",
      cell: (row) => `${row.base_salary?.toLocaleString()} F`
    },
    {
      header: "Primes",
      cell: (row) => row.bonuses ? `+${row.bonuses.toLocaleString()} F` : "-"
    },
    {
      header: "Retenues",
      cell: (row) => row.deductions ? `-${row.deductions.toLocaleString()} F` : "-"
    },
    {
      header: "Net à payer",
      cell: (row) => <span className="font-semibold text-emerald-600">{row.net_salary?.toLocaleString()} F</span>
    },
    {
      header: "Statut",
      cell: (row) => <Badge className={statusColors[row.payment_status]}>{row.payment_status}</Badge>
    },
    {
      header: "Actions",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setSelectedPayroll(row); setShowForm(true); }}>
            <Edit className="w-4 h-4 text-slate-500" />
          </Button>
          <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setDeletePayroll(row); }}>
            <Trash2 className="w-4 h-4 text-red-500" />
          </Button>
        </div>
      )
    }
  ];

  if (!isLoading && payrolls.length === 0) {
    return (
      <div>
        <PageHeader title="Fiches de paie" subtitle="Gérez les salaires du personnel enseignant" />
        <EmptyState
          icon={Receipt}
          title="Aucune fiche de paie"
          description="Créez votre première fiche de paie pour gérer les salaires."
          action={() => setShowForm(true)}
          actionLabel="Créer une fiche"
        />
        <PayrollForm
          open={showForm}
          onClose={() => { setShowForm(false); setSelectedPayroll(null); }}
          payroll={selectedPayroll}
          onSave={() => queryClient.invalidateQueries(["payrolls"])}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Fiches de paie"
        subtitle={`${payrolls.length} fiche${payrolls.length > 1 ? "s" : ""}`}
        action={() => setShowForm(true)}
        actionLabel="Nouvelle fiche"
      />

      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Rechercher un enseignant..."
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Input
          type="month"
          value={monthFilter === "all" ? "" : monthFilter}
          onChange={(e) => setMonthFilter(e.target.value || "all")}
          className="w-full sm:w-48"
        />
      </div>

      <DataTable
        columns={columns}
        data={filteredPayrolls}
        isLoading={isLoading}
        emptyMessage="Aucune fiche trouvée"
      />

      <PayrollForm
        open={showForm}
        onClose={() => { setShowForm(false); setSelectedPayroll(null); }}
        payroll={selectedPayroll}
        onSave={() => queryClient.invalidateQueries(["payrolls"])}
      />

      <AlertDialog open={!!deletePayroll} onOpenChange={() => setDeletePayroll(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette fiche ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-500 hover:bg-red-600">
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}