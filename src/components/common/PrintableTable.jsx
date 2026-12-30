import React from "react";
import { School, Printer, X } from "lucide-react";
import { useSettings } from "@/contexts/SettingsContext";
import { Button } from "@/components/ui/button";

// Vue imprimable générique (en-tête école + tableau) : utilise le même mécanisme que
// InvoicePrint (masquer tout sauf #printable-content puis window.print()), qui ouvre
// la vraie boîte de dialogue d'impression du système directement dans l'app.
export default function PrintableTable({ title, subtitleLines = [], headers, rows, onClose }) {
  const { settings } = useSettings();
  const schoolName = settings.school_name || "EduGestion";

  return (
    <div className="max-w-5xl mx-auto">
      <style>
        {`
          @media print {
            body * {
              visibility: hidden;
            }
            #printable-content, #printable-content * {
              visibility: visible;
            }
            #printable-content {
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

      <div id="printable-content" className="bg-white p-8 rounded-lg border border-slate-200">
        {settings.header_image_url ? (
          <div className="mb-6 pb-4 border-b-2 border-[var(--brand-primary)]">
            <img src={settings.header_image_url} alt="En-tête" className="w-full object-contain" />
            <div className="text-center mt-2">
              <h2 className="text-sm font-semibold text-[var(--brand-primary)] uppercase">{title}</h2>
              {subtitleLines.length > 0 && (
                <p className="text-xs text-slate-500">{subtitleLines.join(" • ")}</p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 mb-6 pb-4 border-b-2 border-[var(--brand-primary)]">
            {settings.logo_url ? (
              <img src={settings.logo_url} alt="Logo" className="w-14 h-14 rounded-xl object-cover flex-shrink-0" />
            ) : (
              <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center flex-shrink-0">
                <School className="w-7 h-7 text-white" />
              </div>
            )}
            <div>
              <h1 className="text-xl font-bold text-slate-800">{schoolName}</h1>
              <h2 className="text-sm font-semibold text-[var(--brand-primary)] uppercase">{title}</h2>
              {subtitleLines.length > 0 && (
                <p className="text-xs text-slate-500">{subtitleLines.join(" • ")}</p>
              )}
            </div>
          </div>
        )}

        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50">
              {headers.map((h, i) => (
                <th key={i} className="border border-slate-200 px-3 py-2 text-left font-semibold text-slate-700">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length} className="border border-slate-200 px-3 py-6 text-center text-slate-500">
                  Aucune donnée
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j} className="border border-slate-200 px-3 py-2 text-slate-800">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>

        <p className="text-[10px] text-slate-400 text-center mt-6">Généré par EduGestion</p>
      </div>

      <div className="mt-6 flex justify-center gap-3 no-print">
        <Button onClick={() => window.print()} className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
          <Printer className="w-4 h-4 mr-2" />
          Imprimer
        </Button>
        <Button variant="outline" onClick={onClose}>
          <X className="w-4 h-4 mr-2" />
          Fermer
        </Button>
      </div>
    </div>
  );
}
