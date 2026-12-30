import React from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { School } from "lucide-react";
import { useSettings } from '@/contexts/SettingsContext';

export default function InvoicePrint({ payment, student, classData, totalPaid, balance, onClose }) {
  const { settings } = useSettings();
  const schoolName = settings.school_name || "EduGestion";

  const printInvoice = () => {
    window.print();
  };

  return (
    <div className="max-w-4xl mx-auto">
      <style>
        {`
          @media print {
            body * {
              visibility: hidden;
            }
            #invoice-print, #invoice-print * {
              visibility: visible;
            }
            #invoice-print {
              position: absolute;
              left: 0;
              top: 0;
              width: 100%;
            }
            .no-print {
              display: none !important;
            }
          }
        `}
      </style>

      <div id="invoice-print" className="bg-white p-8 rounded-lg border border-slate-200">
        {/* En-tête */}
        {settings.header_image_url ? (
          <div className="mb-8 pb-6 border-b-2 border-[var(--brand-primary)]">
            <img src={settings.header_image_url} alt="En-tête" className="w-full object-contain" />
            <div className="flex justify-end mt-3">
              <div className="text-right">
                <h2 className="text-xl font-bold text-[var(--brand-primary)] mb-2">REÇU DE PAIEMENT</h2>
                <p className="text-sm text-slate-600">N° {payment?.receipt_number}</p>
                <p className="text-sm text-slate-600">
                  {payment?.payment_date && format(new Date(payment.payment_date), "dd MMMM yyyy", { locale: fr })}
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
              <h2 className="text-xl font-bold text-[var(--brand-primary)] mb-2">REÇU DE PAIEMENT</h2>
              <p className="text-sm text-slate-600">N° {payment?.receipt_number}</p>
              <p className="text-sm text-slate-600">
                {payment?.payment_date && format(new Date(payment.payment_date), "dd MMMM yyyy", { locale: fr })}
              </p>
            </div>
          </div>
        )}

        {/* Informations élève */}
        <div className="grid grid-cols-2 gap-8 mb-8">
          <div>
            <h3 className="text-sm font-semibold text-slate-500 mb-3 uppercase">Informations Élève</h3>
            <div className="space-y-2">
              <p className="text-slate-800">
                <span className="font-medium">Nom complet:</span> {student?.first_name} {student?.last_name}
              </p>
              <p className="text-slate-800">
                <span className="font-medium">Matricule:</span> {student?.matricule}
              </p>
              <p className="text-slate-800">
                <span className="font-medium">Classe:</span> {classData?.name || "-"}
              </p>
              {student?.parent_name && (
                <p className="text-slate-800">
                  <span className="font-medium">Parent/Tuteur:</span> {student.parent_name}
                </p>
              )}
            </div>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-500 mb-3 uppercase">Détails Paiement</h3>
            <div className="space-y-2">
              <p className="text-slate-800">
                <span className="font-medium">Type:</span> {payment?.payment_type}
              </p>
              <p className="text-slate-800">
                <span className="font-medium">Période:</span> {payment?.trimester}
              </p>
              <p className="text-slate-800">
                <span className="font-medium">Année scolaire:</span> {payment?.school_year}
              </p>
              <p className="text-slate-800">
                <span className="font-medium">Mode:</span> {payment?.payment_method}
              </p>
            </div>
          </div>
        </div>

        {/* Tableau récapitulatif */}
        <div className="mb-8">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="border border-slate-200 px-4 py-3 text-left text-sm font-semibold text-slate-700">
                  Désignation
                </th>
                <th className="border border-slate-200 px-4 py-3 text-right text-sm font-semibold text-slate-700">
                  Montant
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-slate-200 px-4 py-3 text-slate-800">
                  <div>
                    <p className="font-semibold">{payment?.payment_type} - {payment?.trimester}</p>
                    {payment?.months && payment.months.length > 0 && (
                      <p className="text-sm text-slate-600 mt-1">
                        Mois: {payment.months.join(", ")}
                      </p>
                    )}
                  </div>
                </td>
                <td className="border border-slate-200 px-4 py-3 text-right font-semibold text-slate-800">
                  {payment?.amount?.toLocaleString()} FCFA
                </td>
              </tr>
              <tr>
                <td className="border border-slate-200 px-4 py-3 text-right font-bold text-slate-800">
                  TOTAL
                </td>
                <td className="border border-slate-200 px-4 py-3 text-right font-bold text-lg text-[var(--brand-primary)]">
                  {payment?.amount?.toLocaleString()} FCFA
                </td>
              </tr>
            </tbody>
          </table>

          {/* Reste à payer */}
          {totalPaid !== undefined && balance !== undefined && (
            <div className="mt-4 p-4 bg-slate-50 rounded-lg border-2 border-slate-200">
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-sm text-slate-600 mb-1">Frais annuels</p>
                  <p className="text-xl font-bold text-slate-800">{classData?.tuition_fee?.toLocaleString() || 0} FCFA</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600 mb-1">Total payé</p>
                  <p className="text-xl font-bold text-emerald-600">{totalPaid?.toLocaleString() || 0} FCFA</p>
                </div>
                <div>
                  <p className="text-sm text-slate-600 mb-1">Reste à payer</p>
                  <p className="text-xl font-bold text-orange-600">{Math.max(0, balance)?.toLocaleString() || 0} FCFA</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Notes */}
        {payment?.notes && (
          <div className="mb-8 p-4 bg-slate-50 rounded-lg">
            <p className="text-sm font-semibold text-slate-700 mb-1">Notes:</p>
            <p className="text-sm text-slate-600">{payment.notes}</p>
          </div>
        )}

        {/* Signature */}
        <div className="flex justify-between items-end mt-12 pt-6 border-t border-slate-200">
          <div className="text-sm text-slate-600">
            <p className="mb-1">Merci pour votre confiance</p>
            <p className="text-xs text-slate-500">Ce reçu fait foi de paiement</p>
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

      <div className="mt-6 text-center no-print">
        <button
          onClick={printInvoice}
          className="px-6 py-3 bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)] text-white rounded-lg font-medium hover:shadow-lg transition-shadow"
        >
          🖨️ Imprimer le reçu
        </button>
      </div>
    </div>
  );
}