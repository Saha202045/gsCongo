import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useSearchParams, useNavigate } from "react-router-dom";
import PageHeader from "@/components/common/PageHeader";
import InvoicePrint from "@/components/payments/InvoicePrint";
import FamilyInvoicePrint from "@/components/payments/FamilyInvoicePrint";
import PrintPreviewModal from "@/components/common/PrintPreviewModal";
import PaymentForm from "@/components/payments/PaymentForm";
import { ArrowLeft, Receipt, Calendar, DollarSign, CreditCard, Printer, Pencil, FileText, Users, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useSettings } from '@/contexts/SettingsContext';
import { drawPdfHeader, drawPdfFooter, hexToRgb } from "@/lib/pdfBranding";
import { getTheme } from "@/lib/themes";
import { formatAmount } from "@/lib/formatNumber";

export default function StudentPaymentHistory() {
  const { can } = useAuth();
  const { selectedYear } = useSchoolYear();
  const { settings } = useSettings();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const studentId = searchParams.get("studentId");

  const [student, setStudent] = useState(null);
  const [payments, setPayments] = useState([]);
  const [classData, setClassData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [printPayment, setPrintPayment] = useState(null);
  const [editingPayment, setEditingPayment] = useState(null);
  const [authorsById, setAuthorsById] = useState({});
  const [groupReceiptNumbers, setGroupReceiptNumbers] = useState(new Set());
  const [familyReceipt, setFamilyReceipt] = useState(null);

  useEffect(() => {
    if (studentId) {
      loadData();
    }
  }, [studentId, selectedYear]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      // Charger l'élève
      const { data: studentData, error: studentError } = await supabase
        .from('students')
        .select('*')
        .eq('id', studentId)
        .single();

      if (studentError) throw studentError;
      setStudent(studentData);

      // Charger la classe
      if (studentData?.class_id) {
        const { data: classRes } = await supabase
          .from('classes')
          .select('*')
          .eq('id', studentData.class_id)
          .single();
        setClassData(classRes);
      }

      // Charger les paiements
      const { data: paymentsData } = await supabase
        .from('payments')
        .select('*')
        .eq('student_id', studentId)
        .eq('school_year', selectedYear)
        .order('payment_date', { ascending: false });

      setPayments(paymentsData || []);

      // Auteur de chaque paiement (discret, pour que l'admin voie qui a encaissé quoi)
      const authorIds = [...new Set((paymentsData || []).map(p => p.created_by).filter(Boolean))];
      if (authorIds.length > 0) {
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', authorIds);
        const map = {};
        (profilesData || []).forEach(p => { map[p.id] = p.full_name; });
        setAuthorsById(map);
      } else {
        setAuthorsById({});
      }

      // Détecter les paiements qui font partie d'un reçu groupé (fratrie) pour
      // proposer de revoir le reçu familial complet plutôt que ce seul paiement.
      const receiptNumbers = [...new Set((paymentsData || []).map(p => p.receipt_number).filter(Boolean))];
      if (receiptNumbers.length > 0) {
        const { data: sameReceipts } = await supabase
          .from('payments')
          .select('receipt_number, student_id')
          .in('receipt_number', receiptNumbers);
        const byReceipt = {};
        (sameReceipts || []).forEach(p => {
          byReceipt[p.receipt_number] = byReceipt[p.receipt_number] || new Set();
          byReceipt[p.receipt_number].add(p.student_id);
        });
        setGroupReceiptNumbers(new Set(
          Object.entries(byReceipt).filter(([, ids]) => ids.size > 1).map(([rn]) => rn)
        ));
      } else {
        setGroupReceiptNumbers(new Set());
      }
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const viewGroupReceipt = async (payment) => {
    try {
      const { data: rows, error } = await supabase
        .from('payments')
        .select('*')
        .eq('receipt_number', payment.receipt_number);
      if (error) throw error;

      const studentIds = [...new Set((rows || []).map(p => p.student_id).filter(Boolean))];
      const { data: studentsData } = await supabase.from('students').select('*').in('id', studentIds);
      const classIds = [...new Set((studentsData || []).map(s => s.class_id).filter(Boolean))];
      const { data: classesData } = classIds.length
        ? await supabase.from('classes').select('*').in('id', classIds)
        : { data: [] };

      setFamilyReceipt({ paymentRows: rows || [], students: studentsData || [], classes: classesData || [] });
    } catch (error) {
      console.error('Erreur:', error);
    }
  };

  // ✅ Génération PDF pour un paiement individuel
  const generatePaymentPDF = (payment) => {
    const doc = new jsPDF();
    const [r, g, b] = hexToRgb(getTheme(settings?.theme_key).primary);

    drawPdfHeader(doc, {
      title: "REÇU DE PAIEMENT",
      subtitleLines: [`N° ${payment.receipt_number || 'N/A'}`],
      settings
    });

    // Date du reçu
    doc.setFontSize(11);
    doc.setTextColor(0);
    const dateStr = new Date(payment.payment_date).toLocaleDateString("fr-FR");
    doc.text(`Date: ${dateStr}`, 20, 45);
    doc.text(`Année scolaire: ${payment.school_year || selectedYear}`, 130, 45);

    // Informations élève
    doc.setFillColor(240, 240, 240);
    doc.rect(20, 55, 170, 35, 'F');

    doc.setFontSize(12);
    doc.setTextColor(r, g, b);
    doc.setFont(undefined, 'bold');
    doc.text("INFORMATIONS DE L'ÉLÈVE", 25, 63);
    
    doc.setFontSize(10);
    doc.setTextColor(0);
    doc.setFont(undefined, 'normal');
    doc.text(`Nom: ${student.first_name} ${student.last_name}`, 25, 71);
    doc.text(`Matricule: ${student.matricule || 'N/A'}`, 25, 78);
    doc.text(`Classe: ${classData?.name || '-'}`, 120, 71);
    doc.text(`Parent: ${student.parent_name || '-'}`, 120, 78);
    
    // Détails du paiement
    doc.setFontSize(12);
    doc.setTextColor(r, g, b);
    doc.setFont(undefined, 'bold');
    doc.text("DÉTAILS DU PAIEMENT", 20, 102);
    
    const paymentData = [
      ['Type de paiement', payment.payment_type],
      ['Montant', `${formatAmount(payment.amount)} FCFA`],
      ['Mode de paiement', payment.payment_method],
      ['Trimestre', payment.trimester || '-']
    ];
    
    autoTable(doc, {
      startY: 107,
      body: paymentData,
      theme: 'striped',
      headStyles: { fillColor: [r, g, b] },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 60, fillColor: [245, 245, 245] },
        1: { cellWidth: 'auto' }
      },
      styles: {
        fontSize: 10
      }
    });
    
    let currentY = doc.lastAutoTable.finalY + 10;
    
    // Mois payés
    if (payment.months && payment.months.length > 0) {
      doc.setFontSize(10);
      doc.setTextColor(0);
      doc.setFont(undefined, 'bold');
      doc.text("Mois payés:", 20, currentY);
      
      doc.setFont(undefined, 'normal');
      const monthsText = payment.months.join(', ');
      const lines = doc.splitTextToSize(monthsText, 170);
      doc.text(lines, 20, currentY + 6);
      currentY += 6 + (lines.length * 5) + 5;
    }
    
    // Notes
    if (payment.notes) {
      currentY += 5;
      doc.setFontSize(10);
      doc.setTextColor(0);
      doc.setFont(undefined, 'bold');
      doc.text("Notes:", 20, currentY);
      
      doc.setFont(undefined, 'normal');
      const notesLines = doc.splitTextToSize(payment.notes, 170);
      doc.text(notesLines, 20, currentY + 6);
      currentY += 6 + (notesLines.length * 5) + 10;
    }
    
    // Résumé financier avec encadré
    currentY += 10;
    
    // Encadré pour le résumé
    doc.setDrawColor(r, g, b);
    doc.setLineWidth(0.5);
    doc.rect(20, currentY, 170, 35);

    // En-tête du résumé
    doc.setFillColor(r, g, b);
    doc.rect(20, currentY, 170, 8, 'F');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.setFont(undefined, 'bold');
    doc.text("RÉSUMÉ FINANCIER", doc.internal.pageSize.getWidth() / 2, currentY + 5.5, { align: "center" });
    
    // Contenu du résumé
    doc.setFontSize(10);
    doc.setTextColor(0);
    doc.setFont(undefined, 'normal');
    
    doc.text("Frais annuels:", 25, currentY + 16);
    doc.setFont(undefined, 'bold');
    doc.text(`${formatAmount(expectedFee)} FCFA`, 150, currentY + 16);
    
    doc.setFont(undefined, 'normal');
    doc.text("Total payé:", 25, currentY + 23);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(16, 185, 129);
    doc.text(`${formatAmount(totalPaid)} FCFA`, 150, currentY + 23);
    
    doc.setFont(undefined, 'normal');
    doc.setTextColor(0);
    doc.text("Reste à payer:", 25, currentY + 30);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(remaining > 0 ? 239 : 16, remaining > 0 ? 68 : 185, remaining > 0 ? 68 : 129);
    doc.text(`${formatAmount(remaining)} FCFA`, 150, currentY + 30);
    
    // Signatures
    currentY += 55;
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.setFont(undefined, 'normal');
    
    doc.text("Signature du Caissier", 40, currentY);
    doc.text("Signature du Parent", 140, currentY);
    
    doc.setDrawColor(0);
    doc.setLineWidth(0.5);
    doc.line(30, currentY + 15, 90, currentY + 15);
    doc.line(130, currentY + 15, 190, currentY + 15);
    
    // Footer
    doc.setFontSize(8);
    doc.setTextColor(150);
    const footerDate = new Date().toLocaleDateString("fr-FR");
    const footerTime = new Date().toLocaleTimeString("fr-FR");
    doc.text(
      `Document généré le ${footerDate} à ${footerTime}`,
      doc.internal.pageSize.getWidth() / 2,
      doc.internal.pageSize.getHeight() - 10,
      { align: "center" }
    );

    // Ligne de sécurité en bas
    doc.setDrawColor(r, g, b);
    doc.setLineWidth(1);
    doc.line(20, doc.internal.pageSize.getHeight() - 20, 190, doc.internal.pageSize.getHeight() - 20);

    drawPdfFooter(doc);

    const fileName = `recu-${student.last_name}-${payment.receipt_number || payment.id}.pdf`;
    doc.save(fileName);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-lg text-slate-600">Chargement...</div>
      </div>
    );
  }

  if (!student) {
    return (
      <div>
        <PageHeader title="Historique des paiements" subtitle="Élève introuvable" />
        <div className="text-center py-12">
          <p className="text-slate-500">Aucun élève trouvé avec cet identifiant</p>
          <Button onClick={() => navigate("/payments")} className="mt-4">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Retour aux paiements
          </Button>
        </div>
      </div>
    );
  }

  const totalPaid = payments
    .filter(p => p.payment_type === "Scolarité")
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  const expectedFee = classData?.tuition_fee || 0;
  const remaining = Math.max(0, expectedFee - totalPaid);
  const paymentPercentage = expectedFee > 0 ? (totalPaid / expectedFee) * 100 : 0;

  const paymentsByType = payments.reduce((acc, p) => {
    acc[p.payment_type] = (acc[p.payment_type] || 0) + p.amount;
    return acc;
  }, {});

  const paymentTypeColors = {
    Inscription: "bg-purple-100 text-purple-700",
    Scolarité: "bg-blue-100 text-blue-700",
    Cantine: "bg-orange-100 text-orange-700",
    Transport: "bg-green-100 text-green-700",
    Uniforme: "bg-pink-100 text-pink-700",
    Autre: "bg-slate-100 text-slate-700"
  };

  return (
    <div>
      <div className="mb-6">
        <Button 
          onClick={() => navigate("/payments")} 
          variant="outline" 
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Retour aux paiements
        </Button>

        <PageHeader
          title="Historique des paiements"
          subtitle={`${student.first_name} ${student.last_name} • Année ${selectedYear}`}
        />
      </div>

      {/* Informations élève */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card className="p-6">
          <div className="flex items-center gap-4">
            {student.photo_url ? (
              <img 
                src={student.photo_url} 
                alt="" 
                className="w-16 h-16 rounded-full object-cover" 
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center text-white font-bold text-xl">
                {student.first_name?.[0]}{student.last_name?.[0]}
              </div>
            )}
            <div>
              <h3 className="font-semibold text-lg text-slate-800">
                {student.first_name} {student.last_name}
              </h3>
              <p className="text-sm text-slate-500">{student.matricule}</p>
              <p className="text-sm text-slate-600">{classData?.name || "-"}</p>
              <p className="text-xs text-slate-500 mt-1">Parent: {student.parent_name || "-"}</p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-600">Frais annuels</span>
            <CreditCard className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-blue-600">
            {formatAmount(expectedFee)} F
          </p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-600">Total payé</span>
            <DollarSign className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-600">
            {formatAmount(totalPaid)} F
          </p>
          <div className="mt-2">
            <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
              <span>Progression</span>
              <span>{Math.round(paymentPercentage)}%</span>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-2">
              <div
                className="bg-emerald-500 h-2 rounded-full transition-all"
                style={{ width: `${Math.min(paymentPercentage, 100)}%` }}
              />
            </div>
          </div>
        </Card>
      </div>

      {/* Résumé par type */}
      {Object.keys(paymentsByType).length > 0 && (
        <Card className="p-6 mb-8">
          <h3 className="font-semibold text-slate-800 mb-4">Paiements par type</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Object.entries(paymentsByType).map(([type, amount]) => (
              <div key={type} className="p-4 bg-slate-50 rounded-lg">
                <p className="text-sm text-slate-600 mb-1">{type}</p>
                <p className="text-lg font-semibold text-slate-800">
                  {formatAmount(amount)} F
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Reste à payer */}
      {remaining > 0 && (
        <Card className="p-6 mb-8 bg-gradient-to-r from-orange-50 to-red-50 border-orange-200">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-orange-900 mb-1">Reste à payer</h3>
              <p className="text-3xl font-bold text-orange-700">
                {formatAmount(remaining)} FCFA
              </p>
            </div>
            <Receipt className="w-12 h-12 text-orange-300" />
          </div>
        </Card>
      )}

      {/* Historique des paiements */}
      <Card className="p-6">
        <h3 className="font-semibold text-slate-800 mb-4">
          Historique complet ({payments.length} paiement{payments.length > 1 ? "s" : ""})
        </h3>

        {payments.length === 0 ? (
          <div className="text-center py-12">
            <Receipt className="w-16 h-16 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500">Aucun paiement enregistré pour l'année {selectedYear}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {payments.map((payment) => (
              <Card key={payment.id} className="p-3 hover:shadow-sm transition-shadow">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Badge className={paymentTypeColors[payment.payment_type]}>
                      {payment.payment_type}
                    </Badge>
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {payment.payment_date && format(new Date(payment.payment_date), "dd MMM yyyy", { locale: fr })}
                    </span>
                    {payment.trimester && (
                      <Badge variant="outline" className="text-xs">{payment.trimester}</Badge>
                    )}
                    <span className="text-lg font-bold text-emerald-600 ml-1">
                      {formatAmount(payment.amount)} FCFA
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {groupReceiptNumbers.has(payment.receipt_number) && (
                      <Button
                        variant="outline"
                        size="icon"
                        title="Revoir le reçu familial"
                        onClick={() => viewGroupReceipt(payment)}
                      >
                        <Users className="w-4 h-4" />
                      </Button>
                    )}
                    {can('payments', 'edit') && (
                      <Button
                        variant="outline"
                        size="icon"
                        title="Modifier"
                        onClick={() => setEditingPayment(payment)}
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="icon"
                      title="Télécharger en PDF"
                      onClick={() => generatePaymentPDF(payment)}
                    >
                      <FileText className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      title="Imprimer"
                      onClick={() => setPrintPayment({ payment, student, classData, totalPaid, balance: remaining })}
                    >
                      <Printer className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-500">
                  <span>Mode: {payment.payment_method}</span>
                  <span>N° {payment.receipt_number || "-"}</span>
                  {payment.created_by && (
                    <span className="flex items-center gap-1">
                      <User className="w-3 h-3" />
                      {authorsById[payment.created_by] || "Utilisateur"}
                    </span>
                  )}
                  {payment.months && payment.months.length > 0 && (
                    <span>Mois: {payment.months.join(", ")}</span>
                  )}
                </div>

                {payment.notes && (
                  <p className="mt-1 text-xs text-slate-500 italic">{payment.notes}</p>
                )}
              </Card>
            ))}
          </div>
        )}
      </Card>

      {/* Formulaire de modification d'un paiement */}
      <PaymentForm
        open={!!editingPayment}
        onClose={() => setEditingPayment(null)}
        payment={editingPayment}
        studentId={studentId}
        onSave={loadData}
      />

      {/* Modal d'impression */}
      <PrintPreviewModal open={!!printPayment} onClose={() => setPrintPayment(null)} className="max-w-4xl">
        {printPayment && (
          <InvoicePrint
            payment={printPayment.payment}
            student={printPayment.student}
            classData={printPayment.classData}
            totalPaid={printPayment.totalPaid}
            balance={printPayment.balance}
            onClose={() => setPrintPayment(null)}
          />
        )}
      </PrintPreviewModal>

      {familyReceipt && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4" onClick={() => setFamilyReceipt(null)}>
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <FamilyInvoicePrint
              paymentRows={familyReceipt.paymentRows}
              students={familyReceipt.students}
              classes={familyReceipt.classes}
              onClose={() => setFamilyReceipt(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}