import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from '@/contexts/AuthContext';
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import EmptyState from "@/components/common/EmptyState";
import PaymentForm from "@/components/payments/PaymentForm";
import InvoicePrint from "@/components/payments/InvoicePrint";
import FamilyPaymentForm from "@/components/payments/FamilyPaymentForm";
import FamilyInvoicePrint from "@/components/payments/FamilyInvoicePrint";
import DailyPaymentsSummary from "@/components/payments/DailyPaymentsSummary";
import { CreditCard, Search, DollarSign, AlertCircle, CheckCircle, Plus, History, Download, FileText, Printer, Users, Calendar, Receipt } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useSettings } from '@/contexts/SettingsContext';
import { drawPdfHeader, drawPdfFooter, hexToRgb } from "@/lib/pdfBranding";
import PrintableTable from "@/components/common/PrintableTable";
import { getTheme } from "@/lib/themes";
import { formatAmount } from "@/lib/formatNumber";

// Fonction pour créer les URLs des pages (comme dans Base44)
const createPageUrl = (pageName) => {
  const routes = {
    StudentPaymentHistory: "/student-payment-history"
  };
  return routes[pageName] || "/";
};

export default function Payments() {
  const { can, schoolId } = useAuth();
  const { selectedYear } = useSchoolYear();
  const { settings } = useSettings();
  const [showForm, setShowForm] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [printPayment, setPrintPayment] = useState(null);
  const [printTableData, setPrintTableData] = useState(null);
  const [showFamilyForm, setShowFamilyForm] = useState(false);
  const [familyReceipt, setFamilyReceipt] = useState(null);
  const [showGroupReceiptsDialog, setShowGroupReceiptsDialog] = useState(false);
  const [showDailySummary, setShowDailySummary] = useState(false);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  
  const [payments, setPayments] = useState([]);
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [selectedYear]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [paymentsRes, studentsRes, classesRes] = await Promise.all([
        supabase.from('payments').select('*').eq('school_year', selectedYear).order('payment_date', { ascending: false }), // ✅ Filtrer par année
        supabase.from('students').select('*').eq('school_year', selectedYear), // ✅ Filtrer par année
        supabase.from('classes').select('*').order('name')
      ]);

      setPayments(paymentsRes.data || []);
      setStudents(studentsRes.data || []);
      setClasses(classesRes.data || []);
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useRealtimeRefresh(['payments', 'students', 'classes'], schoolId, loadData);

  // Calculer les statistiques par élève
  const studentPaymentStats = students.map(student => {
    const cls = classes.find(c => c.id === student.class_id);
    const tuitionFee = cls?.tuition_fee || 0;
    
    const studentPayments = payments.filter(p => 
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
      remaining,
      paymentPercentage,
      status: remaining <= 0 ? "paid" : remaining < tuitionFee ? "partial" : "unpaid",
      lastPayment: studentPayments[0]
    };
  });

// Filtrage
  const filteredStats = studentPaymentStats.filter(stat => {
    const matchesSearch = `${stat.student.first_name} ${stat.student.last_name} ${stat.student.matricule || ""}`
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesClass = classFilter === "all" || stat.student.class_id === classFilter;
    const matchesStatus = statusFilter === "all" || stat.status === statusFilter;
    return matchesSearch && matchesClass && matchesStatus && stat.student.status === "Actif";
  });

  //  Statistiques globales (BASÉES SUR LES FILTRES)
  const totalExpected = filteredStats.reduce((sum, s) => sum + s.tuitionFee, 0);
  const totalPaid = filteredStats.reduce((sum, s) => sum + s.totalPaid, 0);
  const totalRemaining = totalExpected - totalPaid;
  const paidStudents = filteredStats.filter(s => s.status === "paid").length;
  const totalStudents = filteredStats.length; // ✅ Nombre d'élèves filtrés

  const getStatusBadge = (status, remaining) => {
    if (status === "paid") {
      return <Badge className="bg-emerald-100 text-emerald-700"><CheckCircle className="w-3 h-3 mr-1" />Payé</Badge>;
    } else if (status === "partial") {
      return <Badge className="bg-amber-100 text-amber-700"><AlertCircle className="w-3 h-3 mr-1" />Partiel</Badge>;
    } else {
      return <Badge className="bg-red-100 text-red-700"><AlertCircle className="w-3 h-3 mr-1" />Non payé</Badge>;
    }
  };

  const handleAddPayment = (studentId) => {
    setSelectedStudentId(studentId);
    setShowForm(true);
  };

  const handlePrintInvoice = (stat) => {
    setPrintPayment({
      payment: stat.lastPayment || {
        amount: stat.totalPaid,
        payment_date: new Date(),
        payment_type: "Scolarité",
        payment_method: "Espèces",
        trimester: "Annuel",
        school_year: "2025-2026",
        receipt_number: `REC-${Date.now()}`
      },
      student: stat.student,
      classData: stat.class,
      totalPaid: stat.totalPaid,
      balance: stat.remaining
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-lg text-slate-600">Chargement...</div>
      </div>
    );
  }

  if (!isLoading && students.length === 0) {
    return (
      <div>
        <PageHeader title="Paiements" subtitle="Gérez les frais de scolarité et les paiements" />
        <EmptyState
          icon={CreditCard}
          title="Aucun élève inscrit"
          description="Vous devez d'abord inscrire des élèves avant de gérer les paiements."
        />
      </div>
    );
  }

  const buildPaymentsTableRows = () => filteredStats.map(stat => [
    stat.student.matricule || '-',
    `${stat.student.first_name} ${stat.student.last_name}`,
    stat.class?.name || '-',
    `${formatAmount(stat.tuitionFee)} F`,
    `${formatAmount(stat.totalPaid)} F`,
    `${formatAmount(Math.max(0, stat.remaining))} F`,
    `${Math.round(stat.paymentPercentage)}%`,
    stat.status === 'paid' ? 'Payé' : stat.status === 'partial' ? 'Partiel' : 'Non payé'
  ]);

  const handlePrintTable = () => {
    setPrintTableData({
      title: "Suivi des paiements",
      subtitleLines: [`Année scolaire: ${selectedYear}`, `Total élèves: ${filteredStats.length}`],
      headers: ['Matricule', 'Élève', 'Classe', 'Frais annuels', 'Payé', 'Reste', 'Prog.', 'Statut'],
      rows: buildPaymentsTableRows()
    });
  };

    // ✅ Export PDF des paiements
  const exportPDF = () => {
    const doc = new jsPDF();

    drawPdfHeader(doc, {
      title: "SUIVI DES PAIEMENTS",
      subtitleLines: [
        `Date: ${new Date().toLocaleDateString("fr-FR")}`,
        `Année scolaire: ${selectedYear}`,
        `Total élèves: ${filteredStats.length}`
      ],
      settings
    });

    // Statistiques globales
    const totalExpected = filteredStats.reduce((sum, s) => sum + s.tuitionFee, 0);
    const totalPaid = filteredStats.reduce((sum, s) => sum + s.totalPaid, 0);
    const totalRemaining = totalExpected - totalPaid;

    doc.setFontSize(9);
    doc.setTextColor(0);
    doc.text(`Total attendu: ${formatAmount(totalExpected)} FCFA`, 15, 48);
    doc.text(`Total encaissé: ${formatAmount(totalPaid)} FCFA`, 75, 48);
    doc.text(`Reste à payer: ${formatAmount(totalRemaining)} FCFA`, 140, 48);

    const tableData = buildPaymentsTableRows();

    const [themeR, themeG, themeB] = hexToRgb(getTheme(settings?.theme_key).primary);
    autoTable(doc, {
      startY: 54,
      head: [['Matricule', 'Élève', 'Classe', 'Frais annuels', 'Payé', 'Reste', 'Prog.', 'Statut']],
      body: tableData,
      theme: 'grid',
      headStyles: {
        fillColor: [themeR, themeG, themeB],
        textColor: [255, 255, 255],
        fontSize: 9,
        fontStyle: 'bold'
      },
      bodyStyles: {
        fontSize: 8
      },
      alternateRowStyles: {
        fillColor: [245, 245, 245]
      },
      columnStyles: {
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'center' }
      }
    });

    drawPdfFooter(doc);
    doc.save(`paiements-${selectedYear}-${Date.now()}.pdf`);
  };

  // ✅ Export CSV des paiements
  const exportCSV = () => {
    const headers = ['Matricule', 'Prénom', 'Nom', 'Classe', 'Frais annuels (FCFA)', 'Payé (FCFA)', 'Reste (FCFA)', 'Progression (%)', 'Statut', 'Dernier paiement'];
    
    const rows = filteredStats.map(stat => [
      stat.student.matricule || '',
      stat.student.first_name,
      stat.student.last_name,
      stat.class?.name || '',
      stat.tuitionFee,
      stat.totalPaid,
      Math.max(0, stat.remaining),
      Math.round(stat.paymentPercentage),
      stat.status === 'paid' ? 'Payé' : stat.status === 'partial' ? 'Partiel' : 'Non payé',
      stat.lastPayment?.payment_date ? format(new Date(stat.lastPayment.payment_date), "dd/MM/yyyy") : ''
    ]);

    // Ajouter le BOM UTF-8 au début pour Excel
    const BOM = '\uFEFF';
    const csvContent = BOM + [
      headers.join(';'),
      ...rows.map(row => row.map(cell => {
        const cellStr = String(cell);
        if (cellStr.includes(';') || cellStr.includes('"') || cellStr.includes('\n')) {
          return `"${cellStr.replace(/"/g, '""')}"`;
        }
        return cellStr;
      }).join(';'))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `paiements-${selectedYear}-${Date.now()}.csv`;
    link.click();
  };

  // Reçus groupés (paiements famille) : plusieurs paiements partageant le même
  // N° de reçu sur des élèves différents — pour pouvoir en revoir un à tout
  // moment, même après avoir fermé la fenêtre d'origine.
  const groupedReceiptsByNumber = {};
  payments.forEach(p => {
    if (!p.receipt_number) return;
    groupedReceiptsByNumber[p.receipt_number] = groupedReceiptsByNumber[p.receipt_number] || [];
    groupedReceiptsByNumber[p.receipt_number].push(p);
  });
  const groupedReceiptsList = Object.entries(groupedReceiptsByNumber)
    .filter(([, rows]) => new Set(rows.map(r => r.student_id)).size > 1)
    .map(([receiptNumber, rows]) => ({
      receiptNumber,
      rows,
      date: rows[0]?.payment_date,
      total: rows.reduce((sum, r) => sum + (r.amount || 0), 0),
      studentCount: new Set(rows.map(r => r.student_id)).size
    }))
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

  return (
    <div>
      <PageHeader
        title="Paiements des frais de scolarité"
        subtitle={`${students.filter(s => s.status === "Actif").length} élève(s) actif(s)`}
      />

      {/* Statistiques */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard
          title="Total encaissé"
          value={`${totalPaid.toLocaleString()} FCFA`}
          icon={DollarSign}
          color="green"
        />
        <StatCard
          title="Total attendu"
          value={`${totalExpected.toLocaleString()} FCFA`}
          icon={CreditCard}
          color="blue"
        />
        <StatCard
          title="Reste à payer"
          value={`${totalRemaining.toLocaleString()} FCFA`}
          icon={AlertCircle}
          color="rose"
        />
        <StatCard
          title="Élèves à jour"
          value={`${paidStudents}/${totalStudents}`} // ✅ APRÈS - utilise filteredStats
          icon={CheckCircle}
          color="gold"
        />
      </div>

      {/* Filtres */}
      <div className="flex flex-col sm:flex-row gap-3 mb-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Rechercher un élève..."
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue placeholder="Classe" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les classes</SelectItem>
            {classes.map(c => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue placeholder="Statut" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les statuts</SelectItem>
            <SelectItem value="paid">Payé</SelectItem>
            <SelectItem value="partial">Paiement partiel</SelectItem>
            <SelectItem value="unpaid">Non payé</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap gap-2 mb-6 sm:justify-end">
        {can('payments', 'create') && (
          <Button onClick={() => setShowFamilyForm(true)} variant="outline">
            <Users className="w-4 h-4 mr-2" />
            Paiement famille
          </Button>
        )}
        <Button onClick={() => setShowDailySummary(true)} variant="outline">
          <Calendar className="w-4 h-4 mr-2" />
          Récap du jour
        </Button>
        {groupedReceiptsList.length > 0 && (
          <Button onClick={() => setShowGroupReceiptsDialog(true)} variant="outline">
            <Receipt className="w-4 h-4 mr-2" />
            Reçus groupés
          </Button>
        )}
        <Button onClick={exportCSV} variant="outline">
          <Download className="w-4 h-4 mr-2" />
          CSV
        </Button>
        <Button onClick={exportPDF} className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
          <FileText className="w-4 h-4 mr-2" />
          PDF
        </Button>
        <Button onClick={handlePrintTable} variant="outline">
          <Printer className="w-4 h-4 mr-2" />
          Imprimer
        </Button>
      </div>

      {/* Tableau des élèves */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700">Élève</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700">Classe</th>
                <th className="px-6 py-4 text-right text-sm font-semibold text-slate-700">Frais annuels</th>
                <th className="px-6 py-4 text-right text-sm font-semibold text-slate-700">Payé</th>
                <th className="px-6 py-4 text-right text-sm font-semibold text-slate-700">Reste</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700">Progression</th>
                <th className="px-6 py-4 text-center text-sm font-semibold text-slate-700">Statut</th>
                <th className="px-6 py-4 text-center text-sm font-semibold text-slate-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredStats.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-6 py-12 text-center text-slate-500">
                    Aucun élève trouvé
                  </td>
                </tr>
              ) : (
                filteredStats.map(stat => (
                  <tr key={stat.student.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {stat.student.photo_url ? (
                          <img src={stat.student.photo_url} alt="" className="w-10 h-10 rounded-full object-cover" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center text-white font-semibold text-sm">
                            {stat.student.first_name?.[0]}{stat.student.last_name?.[0]}
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-slate-800">
                            {stat.student.first_name} {stat.student.last_name}
                          </p>
                          <p className="text-sm text-slate-500">{stat.student.matricule}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-700">{stat.class?.name || "-"}</td>
                    <td className="px-6 py-4 text-right font-medium text-slate-800">
                      {stat.tuitionFee.toLocaleString()} FCFA
                    </td>
                    <td className="px-6 py-4 text-right font-medium text-emerald-600">
                      {stat.totalPaid.toLocaleString()} FCFA
                    </td>
                    <td className="px-6 py-4 text-right font-medium text-rose-600">
                      {Math.max(0, stat.remaining).toLocaleString()} FCFA
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Progress value={stat.paymentPercentage} className="flex-1 h-2" />
                        <span className="text-sm font-medium text-slate-600 w-12 text-right">
                          {Math.round(stat.paymentPercentage)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      {getStatusBadge(stat.status, stat.remaining)}
                    </td>
                    <td className="px-6 py-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-center gap-2">
                          {can('payments', 'create') && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleAddPayment(stat.student.id)}
                            >
                              <Plus className="w-4 h-4 mr-1" />
                              Payer
                            </Button>
                          )}
                          <Link to={createPageUrl("StudentPaymentHistory") + `?studentId=${stat.student.id}`}>
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Voir l'historique"
                            >
                              <History className="w-4 h-4" />
                            </Button>
                          </Link>
                        </div>
                        {stat.lastPayment?.months && stat.lastPayment.months.length > 0 && (
                          <p className="text-xs text-slate-500 text-center">
                            Dernier: {stat.lastPayment.months.slice(0, 2).join(", ")}
                            {stat.lastPayment.months.length > 2 && ` +${stat.lastPayment.months.length - 2}`}
                          </p>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Formulaire de paiement */}
      <PaymentForm
        open={showForm}
        onClose={() => { setShowForm(false); setSelectedPayment(null); setSelectedStudentId(null); }}
        payment={selectedPayment}
        studentId={selectedStudentId}
        onSave={() => {
          loadData();
          setSelectedStudentId(null);
        }}
      />

      {/* Dialog d'impression */}
      {printPayment && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4" onClick={() => setPrintPayment(null)}>
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <InvoicePrint
              payment={printPayment.payment}
              student={printPayment.student}
              classData={printPayment.classData}
              totalPaid={printPayment.totalPaid}
              balance={printPayment.balance}
              onClose={() => setPrintPayment(null)}
            />
          </div>
        </div>
      )}

      {/* Dialog d'impression du tableau */}
      {printTableData && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4" onClick={() => setPrintTableData(null)}>
          <div className="bg-white rounded-lg max-w-5xl w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <PrintableTable
              title={printTableData.title}
              subtitleLines={printTableData.subtitleLines}
              headers={printTableData.headers}
              rows={printTableData.rows}
              onClose={() => setPrintTableData(null)}
            />
          </div>
        </div>
      )}

      {/* Paiement groupé (fratrie) */}
      <FamilyPaymentForm
        open={showFamilyForm}
        onClose={() => setShowFamilyForm(false)}
        students={students.filter(s => s.status === "Actif")}
        onSaved={(rows) => {
          setShowFamilyForm(false);
          loadData();
          setFamilyReceipt(rows);
        }}
      />

      {familyReceipt && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4" onClick={() => setFamilyReceipt(null)}>
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <FamilyInvoicePrint
              paymentRows={familyReceipt}
              students={students}
              classes={classes}
              onClose={() => setFamilyReceipt(null)}
            />
          </div>
        </div>
      )}

      {/* Liste des reçus groupés (fratrie) pour pouvoir en revoir un */}
      <Dialog open={showGroupReceiptsDialog} onOpenChange={setShowGroupReceiptsDialog}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Reçus groupés (fratrie)</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {groupedReceiptsList.map(g => (
              <div key={g.receiptNumber} className="flex items-center justify-between p-3 border rounded-lg">
                <div>
                  <p className="text-sm font-medium text-slate-800">
                    {g.date && format(new Date(g.date), "dd/MM/yyyy")} — {g.studentCount} élève{g.studentCount > 1 ? "s" : ""}
                  </p>
                  <p className="text-xs text-slate-500">N° {g.receiptNumber} • {formatAmount(g.total)} FCFA</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFamilyReceipt(g.rows);
                    setShowGroupReceiptsDialog(false);
                  }}
                >
                  Revoir
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Récapitulatif journalier */}
      <DailyPaymentsSummary
        open={showDailySummary}
        onClose={() => setShowDailySummary(false)}
        payments={payments}
        students={students}
        classes={classes}
        settings={settings}
      />
    </div>
  );
}