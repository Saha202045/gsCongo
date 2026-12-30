import React from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { School, Printer, X } from "lucide-react";
import { useSettings } from '@/contexts/SettingsContext';
import { Button } from "@/components/ui/button";
import { formatAmount } from "@/lib/formatNumber";

export default function FamilyInvoicePrint({ paymentRows, students, classes, onClose }) {
  const { settings } = useSettings();
  const schoolName = settings.school_name || "EduGestion";

  if (!paymentRows || paymentRows.length === 0) return null;

  const first = paymentRows[0];
  const total = paymentRows.reduce((sum, p) => sum + (p.amount || 0), 0);

  const getStudent = (id) => students.find(s => s.id === id);
  const getClassName = (studentId) => {
    const student = getStudent(studentId);
    return classes.find(c => c.id === student?.class_id)?.name || "-";
  };

  return (
    <div className="max-w-4xl mx-auto">
      <style>
        {`
          @media print {
            body * { visibility: hidden; }
            #family-invoice-print, #family-invoice-print * { visibility: visible; }
            #family-invoice-print { position: absolute; left: 0; top: 0; width: 100%; }
            .no-print { display: none !important; }
          }
        `}
      </style>

      <div id="family-invoice-print" className="bg-white p-8 rounded-lg border border-slate-200">
        {settings.header_image_url ? (
          <div className="mb-8 pb-6 border-b-2 border-[var(--brand-primary)]">
            <img src={settings.header_image_url} alt="En-tête" className="w-full object-contain" />
            <div className="flex justify-end mt-3">
              <div className="text-right">
                <h2 className="text-xl font-bold text-[var(--brand-primary)] mb-2">REÇU DE PAIEMENT — FAMILLE</h2>
                <p className="text-sm text-slate-600">N° {first.receipt_number}</p>
                <p className="text-sm text-slate-600">
                  {first.payment_date && format(new Date(first.payment_date), "dd MMMM yyyy", { locale: fr })}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between mb-8 pb-6 border-b-2 border-[var(--brand-primary)]">
            <div className="flex items-center gap-3">
              {settings.logo_url ? (
                <img src={settings.logo_url} alt="Logo" className="w-16 h-16 rounded-xl object-cover flex-shrink-0" />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center flex-shrink-0">
                  <School className="w-8 h-8 text-white" />
                </div>
              )}
              <div>
                <h1 className="text-2xl font-bold text-slate-800">{schoolName}</h1>
                {!settings.school_name && <p className="text-sm text-slate-600">École d'Excellence</p>}
              </div>
            </div>
            <div className="text-right">
              <h2 className="text-xl font-bold text-[var(--brand-primary)] mb-2">REÇU DE PAIEMENT — FAMILLE</h2>
              <p className="text-sm text-slate-600">N° {first.receipt_number}</p>
              <p className="text-sm text-slate-600">
                {first.payment_date && format(new Date(first.payment_date), "dd MMMM yyyy", { locale: fr })}
              </p>
            </div>
          </div>
        )}

        <div className="mb-8">
          <h3 className="text-sm font-semibold text-slate-500 mb-3 uppercase">Détails du paiement</h3>
          <div className="grid grid-cols-2 gap-4 text-sm text-slate-800">
            <p><span className="font-medium">Type:</span> {first.payment_type}</p>
            <p><span className="font-medium">Période:</span> {first.trimester}</p>
            <p><span className="font-medium">Mode:</span> {first.payment_method}</p>
            <p><span className="font-medium">Année scolaire:</span> {first.school_year}</p>
          </div>
        </div>

        <div className="mb-8">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="border border-slate-200 px-4 py-3 text-left text-sm font-semibold text-slate-700">Élève</th>
                <th className="border border-slate-200 px-4 py-3 text-left text-sm font-semibold text-slate-700">Classe</th>
                <th className="border border-slate-200 px-4 py-3 text-right text-sm font-semibold text-slate-700">Montant</th>
              </tr>
            </thead>
            <tbody>
              {paymentRows.map(p => {
                const student = getStudent(p.student_id);
                return (
                  <tr key={p.id}>
                    <td className="border border-slate-200 px-4 py-3 text-slate-800">
                      {student ? `${student.first_name} ${student.last_name}` : "Élève inconnu"}
                    </td>
                    <td className="border border-slate-200 px-4 py-3 text-slate-600">{getClassName(p.student_id)}</td>
                    <td className="border border-slate-200 px-4 py-3 text-right font-medium text-slate-800">
                      {formatAmount(p.amount)} FCFA
                    </td>
                  </tr>
                );
              })}
              <tr>
                <td colSpan={2} className="border border-slate-200 px-4 py-3 text-right font-bold text-slate-800">
                  TOTAL ({paymentRows.length} élève{paymentRows.length > 1 ? "s" : ""})
                </td>
                <td className="border border-slate-200 px-4 py-3 text-right font-bold text-lg text-[var(--brand-primary)]">
                  {formatAmount(total)} FCFA
                </td>
              </tr>
            </tbody>
          </table>

          {first.months && first.months.length > 0 && (
            <p className="text-sm text-slate-600 mt-3">
              Mois payés: {first.months.join(", ")}
            </p>
          )}
        </div>

        {first.notes && (
          <div className="mb-8 p-4 bg-slate-50 rounded-lg">
            <p className="text-sm font-semibold text-slate-700 mb-1">Notes:</p>
            <p className="text-sm text-slate-600">{first.notes}</p>
          </div>
        )}

        <div className="flex justify-between items-end mt-12 pt-6 border-t border-slate-200">
          <div className="text-sm text-slate-600">
            <p className="mb-1">Merci pour votre confiance</p>
            <p className="text-xs text-slate-500">Ce reçu fait foi de paiement pour l'ensemble de la fratrie mentionnée ci-dessus</p>
          </div>
          <div className="text-center">
            <div className="border-t-2 border-slate-800 w-48 mb-2"></div>
            <p className="text-sm font-medium text-slate-700">Signature et Cachet</p>
          </div>
        </div>

        {settings.school_name && (
          <p className="text-[10px] text-slate-400 text-center mt-6">Généré par EduGestion</p>
        )}
      </div>

      <div className="mt-6 flex justify-center gap-3 no-print">
        <Button onClick={() => window.print()} className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
          <Printer className="w-4 h-4 mr-2" />
          Imprimer le reçu
        </Button>
        <Button variant="outline" onClick={onClose}>
          <X className="w-4 h-4 mr-2" />
          Fermer
        </Button>
      </div>
    </div>
  );
}
