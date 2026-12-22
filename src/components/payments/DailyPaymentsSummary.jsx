import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Printer, FileText } from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import PrintableTable from "@/components/common/PrintableTable";
import PrintPreviewModal from "@/components/common/PrintPreviewModal";
import { drawPdfHeader, drawPdfFooter, hexToRgb } from "@/lib/pdfBranding";
import { getTheme } from "@/lib/themes";
import { formatAmount } from "@/lib/formatNumber";

export default function DailyPaymentsSummary({ open, onClose, payments, students, classes, settings }) {
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [printData, setPrintData] = useState(null);

  const getStudentName = (id) => {
    const s = students.find(x => x.id === id);
    return s ? `${s.first_name} ${s.last_name}` : "Élève inconnu";
  };

  const getClassName = (studentId) => {
    const s = students.find(x => x.id === studentId);
    const c = classes.find(x => x.id === s?.class_id);
    return c?.name || "-";
  };

  const dayPayments = payments.filter(p => p.payment_date === date);
  const total = dayPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

  const byMethod = dayPayments.reduce((acc, p) => {
    const key = p.payment_method || "Non précisé";
    acc[key] = (acc[key] || 0) + (p.amount || 0);
    return acc;
  }, {});

  const buildRows = () => dayPayments.map(p => [
    getStudentName(p.student_id),
    getClassName(p.student_id),
    p.payment_type || "-",
    p.payment_method || "-",
    `${formatAmount(p.amount)} F`,
    p.receipt_number || "-"
  ]);

  const dateLabel = format(new Date(date), "dd MMMM yyyy", { locale: fr });

  const handlePrint = () => {
    setPrintData({
      title: "Récapitulatif des paiements du jour",
      subtitleLines: [dateLabel, `${dayPayments.length} paiement(s)`, `Total: ${formatAmount(total)} FCFA`],
      headers: ["Élève", "Classe", "Type", "Mode", "Montant", "N° Reçu"],
      rows: buildRows()
    });
  };

  const handlePDF = () => {
    const doc = new jsPDF();
    const startY = drawPdfHeader(doc, {
      title: "RÉCAPITULATIF DES PAIEMENTS DU JOUR",
      subtitleLines: [dateLabel, `${dayPayments.length} paiement(s)`],
      settings
    });

    doc.setFontSize(9);
    doc.setTextColor(0);
    doc.text(`Total encaissé: ${formatAmount(total)} FCFA`, 15, startY - 2);

    const [themeR, themeG, themeB] = hexToRgb(getTheme(settings?.theme_key).primary);
    autoTable(doc, {
      startY: startY + 4,
      head: [["Élève", "Classe", "Type", "Mode", "Montant", "N° Reçu"]],
      body: buildRows(),
      theme: "grid",
      headStyles: { fillColor: [themeR, themeG, themeB], textColor: [255, 255, 255], fontSize: 9, fontStyle: "bold" },
      bodyStyles: { fontSize: 8 },
      columnStyles: { 4: { halign: "right" } }
    });

    let currentY = doc.lastAutoTable.finalY + 10;
    doc.setFontSize(10);
    doc.setFont(undefined, "bold");
    doc.text("Répartition par mode de paiement", 15, currentY);
    doc.setFont(undefined, "normal");
    currentY += 7;
    Object.entries(byMethod).forEach(([method, amount]) => {
      doc.text(`${method}: ${formatAmount(amount)} FCFA`, 15, currentY);
      currentY += 6;
    });

    drawPdfFooter(doc);
    doc.save(`recapitulatif-paiements-${date}.pdf`);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Récapitulatif des paiements du jour</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="max-w-xs">
              <Label>Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-slate-50 rounded-lg">
                <p className="text-sm text-slate-500">Total encaissé</p>
                <p className="text-xl font-bold text-emerald-600">{formatAmount(total)} FCFA</p>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg">
                <p className="text-sm text-slate-500">Nombre de paiements</p>
                <p className="text-xl font-bold text-slate-800">{dayPayments.length}</p>
              </div>
              {Object.entries(byMethod).map(([method, amount]) => (
                <div key={method} className="p-4 bg-slate-50 rounded-lg">
                  <p className="text-sm text-slate-500">{method}</p>
                  <p className="text-lg font-semibold text-slate-700">{formatAmount(amount)} F</p>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto border rounded-lg">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b">
                    <th className="px-3 py-2 text-left">Élève</th>
                    <th className="px-3 py-2 text-left">Classe</th>
                    <th className="px-3 py-2 text-left">Type</th>
                    <th className="px-3 py-2 text-left">Mode</th>
                    <th className="px-3 py-2 text-right">Montant</th>
                    <th className="px-3 py-2 text-left">N° Reçu</th>
                  </tr>
                </thead>
                <tbody>
                  {dayPayments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-slate-500">Aucun paiement ce jour-là</td>
                    </tr>
                  ) : (
                    dayPayments.map(p => (
                      <tr key={p.id} className="border-b border-slate-100">
                        <td className="px-3 py-2">{getStudentName(p.student_id)}</td>
                        <td className="px-3 py-2">{getClassName(p.student_id)}</td>
                        <td className="px-3 py-2">{p.payment_type}</td>
                        <td className="px-3 py-2">{p.payment_method}</td>
                        <td className="px-3 py-2 text-right font-medium">{formatAmount(p.amount)} F</td>
                        <td className="px-3 py-2 text-slate-500">{p.receipt_number || "-"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button variant="outline" onClick={onClose}>Fermer</Button>
              <Button variant="outline" onClick={handlePDF} disabled={dayPayments.length === 0}>
                <FileText className="w-4 h-4 mr-2" />
                PDF
              </Button>
              <Button onClick={handlePrint} disabled={dayPayments.length === 0} className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
                <Printer className="w-4 h-4 mr-2" />
                Imprimer
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <PrintPreviewModal open={!!printData} onClose={() => setPrintData(null)}>
        {printData && (
          <PrintableTable
            title={printData.title}
            subtitleLines={printData.subtitleLines}
            headers={printData.headers}
            rows={printData.rows}
            onClose={() => setPrintData(null)}
          />
        )}
      </PrintPreviewModal>
    </>
  );
}
