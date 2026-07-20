import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
//import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/common/PageHeader";
import { Download, FileText, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export default function StudentsByClass() {
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedYear, setSelectedYear] = useState("2024-2025");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data: payments = [] } = useQuery({
    queryKey: ["payments"],
    queryFn: () => base44.entities.Payment.list("-payment_date")
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students"],
    queryFn: () => base44.entities.Student.list()
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes"],
    queryFn: () => base44.entities.Class.list()
  });

  // Filtrer les paiements par date
  const filteredPayments = payments.filter(p => {
    if (!dateFrom && !dateTo) return true;
    const paymentDate = new Date(p.payment_date);
    if (dateFrom && paymentDate < new Date(dateFrom)) return false;
    if (dateTo && paymentDate > new Date(dateTo)) return false;
    return true;
  });

  // Filtrer les élèves
  const filteredStudents = students.filter(s => 
    s.status === "Actif" &&
    (selectedClass === "all" || s.class_id === selectedClass) &&
    (s.school_year === selectedYear || !s.school_year)
  );

  // Calculer les statistiques par élève
  const studentStats = filteredStudents.map(student => {
    const cls = classes.find(c => c.id === student.class_id);
    const tuitionFee = cls?.tuition_fee || 0;
    
    const studentPayments = filteredPayments.filter(p => 
      p.student_id === student.id && p.payment_type === "Scolarité"
    );
    
    const totalPaid = studentPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const remaining = tuitionFee - totalPaid;
    const paymentPercentage = tuitionFee > 0 ? (totalPaid / tuitionFee) * 100 : 0;
    
    return {
      student,
      class: cls,
      tuitionFee,
      totalPaid,
      remaining: Math.max(0, remaining),
      paymentPercentage,
      status: remaining <= 0 ? "Payé" : remaining < tuitionFee ? "Partiel" : "Non payé",
      paymentsCount: studentPayments.length
    };
  });

  // Statistiques globales
  const totalExpected = studentStats.reduce((sum, s) => sum + s.tuitionFee, 0);
  const totalPaid = studentStats.reduce((sum, s) => sum + s.totalPaid, 0);
  const totalRemaining = studentStats.reduce((sum, s) => sum + s.remaining, 0);

  const exportPDF = () => {
    const doc = new jsPDF();
    
    // En-tête
    doc.setFontSize(20);
    doc.setTextColor(30, 58, 95);
    doc.text("LISTE DES ÉLÈVES PAR CLASSE", 105, 20, { align: "center" });
    
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text(`Année scolaire: ${selectedYear}`, 105, 30, { align: "center" });
    const className = selectedClass === "all" 
      ? "Toutes les classes" 
      : classes.find(c => c.id === selectedClass)?.name || "";
    doc.text(`Classe: ${className}`, 105, 36, { align: "center" });
    doc.text(`Date: ${new Date().toLocaleDateString("fr-FR")}`, 105, 42, { align: "center" });
    
    if (dateFrom || dateTo) {
      const period = `Période: ${dateFrom ? new Date(dateFrom).toLocaleDateString("fr-FR") : '...'} au ${dateTo ? new Date(dateTo).toLocaleDateString("fr-FR") : '...'}`;
      doc.text(period, 105, 48, { align: "center" });
    }

    // Statistiques globales
    doc.setFontSize(12);
    doc.setTextColor(0);
    doc.text("RÉSUMÉ FINANCIER", 14, dateFrom || dateTo ? 60 : 54);
    
    doc.autoTable({
      startY: dateFrom || dateTo ? 65 : 59,
      head: [['Indicateur', 'Montant']],
      body: [
        ['Total attendu', `${totalExpected.toLocaleString()} FCFA`],
        ['Total encaissé', `${totalPaid.toLocaleString()} FCFA`],
        ['Reste à payer', `${totalRemaining.toLocaleString()} FCFA`],
        ['Nombre d\'élèves', `${studentStats.length}`],
        ['Taux de recouvrement', `${totalExpected > 0 ? ((totalPaid / totalExpected) * 100).toFixed(1) : 0}%`]
      ],
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 95] }
    });

    // Liste des élèves
    doc.setFontSize(12);
    doc.text("DÉTAIL PAR ÉLÈVE", 14, doc.lastAutoTable.finalY + 12);
    
    const tableData = studentStats.map(stat => [
      stat.student.matricule || '-',
      `${stat.student.first_name} ${stat.student.last_name}`,
      stat.class?.name || '-',
      `${stat.tuitionFee.toLocaleString()} F`,
      `${stat.totalPaid.toLocaleString()} F`,
      `${stat.remaining.toLocaleString()} F`,
      `${Math.round(stat.paymentPercentage)}%`,
      stat.status
    ]);

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 17,
      head: [['Matricule', 'Nom complet', 'Classe', 'Frais', 'Payé', 'Reste', '%', 'Statut']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 95] },
      styles: { fontSize: 8 },
      columnStyles: {
        0: { cellWidth: 20 },
        1: { cellWidth: 35 },
        2: { cellWidth: 20 },
        3: { cellWidth: 22 },
        4: { cellWidth: 22 },
        5: { cellWidth: 22 },
        6: { cellWidth: 15 },
        7: { cellWidth: 20 }
      }
    });

    doc.save(`eleves-classe-${className.replace(/\s/g, '-')}-${Date.now()}.pdf`);
  };

  const exportCSV = () => {
    const headers = ['Matricule', 'Prénom', 'Nom', 'Classe', 'Frais annuels', 'Payé', 'Reste', 'Pourcentage', 'Statut'];
    const rows = studentStats.map(stat => [
      stat.student.matricule || '',
      stat.student.first_name,
      stat.student.last_name,
      stat.class?.name || '',
      stat.tuitionFee,
      stat.totalPaid,
      stat.remaining,
      Math.round(stat.paymentPercentage),
      stat.status
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `eleves-classe-${Date.now()}.csv`;
    link.click();
  };

  return (
    <div>
      <PageHeader
        title="Élèves par classe"
        subtitle="Vue détaillée des paiements par classe"
      />

      {/* Filtres */}
      <Card className="p-6 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <div>
            <label className="text-sm font-medium text-slate-700 mb-2 block">Année scolaire</label>
            <Select value={selectedYear} onValueChange={setSelectedYear}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2024-2025">2024-2025</SelectItem>
                <SelectItem value="2023-2024">2023-2024</SelectItem>
                <SelectItem value="2022-2023">2022-2023</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700 mb-2 block">Classe</label>
            <Select value={selectedClass} onValueChange={setSelectedClass}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les classes</SelectItem>
                {classes.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700 mb-2 block">Date début</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700 mb-2 block">Date fin</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            />
          </div>
        </div>

        <div className="flex gap-2">
          <Button onClick={exportPDF} className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
            <FileText className="w-4 h-4 mr-2" />
            Exporter PDF
          </Button>
          <Button onClick={exportCSV} variant="outline">
            <Download className="w-4 h-4 mr-2" />
            Exporter CSV
          </Button>
        </div>
      </Card>

      {/* Résumé */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-6">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 mb-1">Total attendu</p>
              <p className="text-2xl font-bold text-slate-800">{totalExpected.toLocaleString()} F</p>
            </div>
            <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
              <Users className="w-6 h-6 text-blue-600" />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 mb-1">Total encaissé</p>
              <p className="text-2xl font-bold text-emerald-600">{totalPaid.toLocaleString()} F</p>
            </div>
            <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center">
              <FileText className="w-6 h-6 text-emerald-600" />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 mb-1">Reste à payer</p>
              <p className="text-2xl font-bold text-orange-600">{totalRemaining.toLocaleString()} F</p>
            </div>
            <div className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center">
              <Download className="w-6 h-6 text-orange-600" />
            </div>
          </div>
        </Card>
      </div>

      {/* Liste des élèves */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-4">
          Liste des élèves ({studentStats.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Matricule</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Nom complet</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Classe</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-slate-700">Frais</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-slate-700">Payé</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-slate-700">Reste</th>
                <th className="text-center py-3 px-4 text-sm font-semibold text-slate-700">Progression</th>
                <th className="text-center py-3 px-4 text-sm font-semibold text-slate-700">Statut</th>
              </tr>
            </thead>
            <tbody>
              {studentStats.map((stat, index) => (
                <tr key={index} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4 text-slate-600">{stat.student.matricule || '-'}</td>
                  <td className="py-3 px-4">
                    <span className="font-medium text-slate-800">
                      {stat.student.first_name} {stat.student.last_name}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600">{stat.class?.name || '-'}</td>
                  <td className="py-3 px-4 text-right text-slate-700">{stat.tuitionFee.toLocaleString()} F</td>
                  <td className="py-3 px-4 text-right font-medium text-emerald-600">{stat.totalPaid.toLocaleString()} F</td>
                  <td className="py-3 px-4 text-right font-medium text-orange-600">{stat.remaining.toLocaleString()} F</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <Progress value={stat.paymentPercentage} className="flex-1 h-2" />
                      <span className="text-sm font-medium text-slate-600 w-12 text-right">
                        {Math.round(stat.paymentPercentage)}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <Badge className={
                      stat.status === "Payé" 
                        ? "bg-emerald-100 text-emerald-700" 
                        : stat.status === "Partiel" 
                        ? "bg-amber-100 text-amber-700" 
                        : "bg-red-100 text-red-700"
                    }>
                      {stat.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}