import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
//import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import { FileText, Download, TrendingUp, Users, DollarSign, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export default function FinancialReport() {
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedYear, setSelectedYear] = useState("2024-2025");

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

  // Filtrer par classe et année
  const filteredStudents = students.filter(s => 
    (selectedClass === "all" || s.class_id === selectedClass) &&
    (s.school_year === selectedYear || !s.school_year)
  );

  const filteredPayments = payments.filter(p => {
    const student = students.find(s => s.id === p.student_id);
    return (selectedClass === "all" || student?.class_id === selectedClass) &&
           (p.school_year === selectedYear || !p.school_year);
  });

  // Calculer les statistiques
  const totalExpected = filteredStudents.reduce((sum, student) => {
    const classData = classes.find(c => c.id === student.class_id);
    return sum + (classData?.tuition_fee || 0);
  }, 0);

  const totalCollected = filteredPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const balance = totalExpected - totalCollected;
  
  const studentsPaid = filteredStudents.filter(student => {
    const studentPayments = filteredPayments.filter(p => p.student_id === student.id);
    const totalPaid = studentPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const classData = classes.find(c => c.id === student.class_id);
    return totalPaid >= (classData?.tuition_fee || 0);
  }).length;

  // Rapport par classe
  const classReport = classes.map(classData => {
    const classStudents = filteredStudents.filter(s => s.class_id === classData.id);
    const classPayments = filteredPayments.filter(p => {
      const student = students.find(s => s.id === p.student_id);
      return student?.class_id === classData.id;
    });
    
    const expected = classStudents.length * (classData.tuition_fee || 0);
    const collected = classPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const percentage = expected > 0 ? (collected / expected) * 100 : 0;

    return {
      class: classData,
      studentCount: classStudents.length,
      expected,
      collected,
      balance: expected - collected,
      percentage
    };
  }).filter(r => r.studentCount > 0);

  // Export PDF
  const exportPDF = () => {
    const doc = new jsPDF();
    
    // En-tête
    doc.setFontSize(20);
    doc.setTextColor(30, 58, 95);
    doc.text("RAPPORT FINANCIER", 105, 20, { align: "center" });
    
    doc.setFontSize(12);
    doc.setTextColor(100);
    doc.text(`Année scolaire: ${selectedYear}`, 105, 30, { align: "center" });
    doc.text(`Date: ${new Date().toLocaleDateString("fr-FR")}`, 105, 37, { align: "center" });

    // Statistiques globales
    doc.setFontSize(14);
    doc.setTextColor(0);
    doc.text("STATISTIQUES GLOBALES", 14, 50);
    
    doc.autoTable({
      startY: 55,
      head: [['Indicateur', 'Montant']],
      body: [
        ['Total attendu', `${totalExpected.toLocaleString()} FCFA`],
        ['Total encaissé', `${totalCollected.toLocaleString()} FCFA`],
        ['Reste à payer', `${balance.toLocaleString()} FCFA`],
        ['Taux de recouvrement', `${totalExpected > 0 ? ((totalCollected / totalExpected) * 100).toFixed(1) : 0}%`],
        ['Élèves à jour', `${studentsPaid} / ${filteredStudents.length}`]
      ],
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 95] }
    });

    // Rapport par classe
    doc.setFontSize(14);
    doc.text("RAPPORT PAR CLASSE", 14, doc.lastAutoTable.finalY + 15);
    
    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 20,
      head: [['Classe', 'Élèves', 'Attendu', 'Encaissé', 'Reste', 'Taux']],
      body: classReport.map(r => [
        r.class.name,
        r.studentCount,
        `${r.expected.toLocaleString()} FCFA`,
        `${r.collected.toLocaleString()} FCFA`,
        `${r.balance.toLocaleString()} FCFA`,
        `${r.percentage.toFixed(1)}%`
      ]),
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 95] }
    });

    // Paiements récents
    doc.addPage();
    doc.setFontSize(14);
    doc.text("PAIEMENTS RÉCENTS", 14, 20);
    
    const recentPayments = filteredPayments.slice(0, 20).map(p => {
      const student = students.find(s => s.id === p.student_id);
      return [
        new Date(p.payment_date).toLocaleDateString("fr-FR"),
        `${student?.first_name || ""} ${student?.last_name || ""}`,
        p.payment_type,
        `${p.amount?.toLocaleString()} FCFA`,
        p.payment_method
      ];
    });

    doc.autoTable({
      startY: 25,
      head: [['Date', 'Élève', 'Type', 'Montant', 'Mode']],
      body: recentPayments,
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 95] },
      styles: { fontSize: 9 }
    });

    doc.save(`rapport-financier-${selectedYear}.pdf`);
  };

  return (
    <div>
      <PageHeader
        title="Bilan financier"
        subtitle="Vue d'ensemble des paiements et recouvrements"
      />

      {/* Filtres et export */}
      <div className="flex flex-wrap gap-4 mb-6">
        <Select value={selectedYear} onValueChange={setSelectedYear}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="2024-2025">2024-2025</SelectItem>
            <SelectItem value="2023-2024">2023-2024</SelectItem>
            <SelectItem value="2022-2023">2022-2023</SelectItem>
          </SelectContent>
        </Select>

        <Select value={selectedClass} onValueChange={setSelectedClass}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Toutes les classes" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les classes</SelectItem>
            {classes.map(c => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button onClick={exportPDF} className="ml-auto bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
          <Download className="w-4 h-4 mr-2" />
          Exporter en PDF
        </Button>
      </div>

      {/* Statistiques */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard
          title="Total attendu"
          value={`${totalExpected.toLocaleString()} FCFA`}
          icon={DollarSign}
          color="blue"
        />
        <StatCard
          title="Total encaissé"
          value={`${totalCollected.toLocaleString()} FCFA`}
          icon={TrendingUp}
          color="green"
        />
        <StatCard
          title="Reste à payer"
          value={`${balance.toLocaleString()} FCFA`}
          icon={AlertCircle}
          color="orange"
        />
        <StatCard
          title="Élèves à jour"
          value={`${studentsPaid}/${filteredStudents.length}`}
          icon={Users}
          color="purple"
        />
      </div>

      {/* Taux de recouvrement */}
      <Card className="p-6 mb-8">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-800">Taux de recouvrement</h3>
          <Badge className="bg-emerald-100 text-emerald-700 text-lg px-4 py-2">
            {totalExpected > 0 ? ((totalCollected / totalExpected) * 100).toFixed(1) : 0}%
          </Badge>
        </div>
        <div className="h-4 bg-slate-100 rounded-full overflow-hidden">
          <div 
            className="h-full bg-gradient-to-r from-emerald-500 to-emerald-600 transition-all duration-500"
            style={{ width: `${totalExpected > 0 ? (totalCollected / totalExpected) * 100 : 0}%` }}
          />
        </div>
      </Card>

      {/* Rapport par classe */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-4">Rapport par classe</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-slate-700">Classe</th>
                <th className="text-center py-3 px-4 text-sm font-semibold text-slate-700">Élèves</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-slate-700">Attendu</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-slate-700">Encaissé</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-slate-700">Reste</th>
                <th className="text-center py-3 px-4 text-sm font-semibold text-slate-700">Taux</th>
              </tr>
            </thead>
            <tbody>
              {classReport.map((report, index) => (
                <tr key={index} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <span className="font-medium text-slate-800">{report.class.name}</span>
                  </td>
                  <td className="py-3 px-4 text-center text-slate-600">{report.studentCount}</td>
                  <td className="py-3 px-4 text-right text-slate-600">{report.expected.toLocaleString()} FCFA</td>
                  <td className="py-3 px-4 text-right font-medium text-emerald-600">{report.collected.toLocaleString()} FCFA</td>
                  <td className="py-3 px-4 text-right font-medium text-orange-600">{report.balance.toLocaleString()} FCFA</td>
                  <td className="py-3 px-4 text-center">
                    <Badge className={report.percentage >= 80 ? "bg-emerald-100 text-emerald-700" : report.percentage >= 50 ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"}>
                      {report.percentage.toFixed(1)}%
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