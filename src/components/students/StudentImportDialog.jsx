import React, { useState, forwardRef, useImperativeHandle } from "react";
import { supabase } from "@/lib/supabase";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { parseCSV, csvRowsToObjects, downloadCSV } from "@/lib/csv";
import { Download, Upload, Loader2, CheckCircle2, AlertTriangle, XCircle, Pencil } from "lucide-react";
import { notify } from "@/lib/notify";

const TEMPLATE_HEADERS = [
  "Prénom*", "Nom*", "Genre", "Matricule", "Date de naissance (AAAA-MM-JJ)",
  "Classe", "Nom du parent", "Téléphone parent", "Email parent", "Adresse"
];

const TEMPLATE_EXAMPLE_ROW = [
  "Jean", "Dupont", "Masculin", "E2024001", "2015-03-12",
  "6ème A", "Paul Dupont", "+243 812 345 678", "parent@email.com", "12 avenue de la Paix"
];

const StudentImportDialog = forwardRef(function StudentImportDialog(
  { open, onClose, classes, selectedYear, onImported, onEditStudent },
  ref
) {
  const [parsedRows, setParsedRows] = useState(null);
  const [fileName, setFileName] = useState("");
  const [processing, setProcessing] = useState(false);
  const [results, setResults] = useState(null);

  const reset = () => {
    setParsedRows(null);
    setFileName("");
    setResults(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  // Permet au parent de signaler qu'un élève de cette liste vient d'être
  // complété (via le formulaire ouvert par "Compléter"), pour l'afficher
  // comme résolu sans perdre le reste du récapitulatif.
  useImperativeHandle(ref, () => ({
    markResolved(studentId) {
      setResults(prev => prev && prev.map(r =>
        r.status === "inserted" && r.student?.id === studentId
          ? { ...r, missing: [] }
          : r
      ));
    }
  }));

  const downloadTemplate = () => {
    downloadCSV("modele-import-eleves.csv", TEMPLATE_HEADERS, [TEMPLATE_EXAMPLE_ROW]);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setResults(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rows = csvRowsToObjects(parseCSV(reader.result));
        if (rows.length === 0) {
          notify("Le fichier ne contient aucune ligne de données");
          setParsedRows(null);
          return;
        }
        setParsedRows(rows);
      } catch (error) {
        console.error("Erreur lecture CSV:", error);
        notify("Impossible de lire ce fichier", { variant: "destructive" });
        setParsedRows(null);
      }
    };
    reader.readAsText(file, "UTF-8");
  };

  const getField = (row, ...keys) => {
    for (const key of keys) {
      if (row[key]) return row[key].trim();
    }
    return "";
  };

  const handleImport = async () => {
    if (!parsedRows) return;
    setProcessing(true);

    const rowResults = [];

    for (let i = 0; i < parsedRows.length; i++) {
      const row = parsedRows[i];
      const rowNumber = i + 2; // +1 en-tête, +1 index 0-based
      const firstName = getField(row, "Prénom*", "Prénom");
      const lastName = getField(row, "Nom*", "Nom");

      if (!firstName || !lastName) {
        rowResults.push({
          rowNumber, firstName, lastName,
          status: "skipped",
          reason: "Prénom ou nom manquant — ligne ignorée"
        });
        continue;
      }

      const className = getField(row, "Classe");
      const matchedClass = className
        ? classes.find(c => c.name.toLowerCase() === className.toLowerCase())
        : null;

      const missing = [];
      if (!className) missing.push("classe non précisée");
      else if (!matchedClass) missing.push(`classe "${className}" introuvable`);

      const parentName = getField(row, "Nom du parent");
      const parentPhone = getField(row, "Téléphone parent");
      const parentEmail = getField(row, "Email parent");
      if (!parentName && !parentPhone && !parentEmail) missing.push("informations du parent");

      const payload = {
        first_name: firstName,
        last_name: lastName,
        gender: getField(row, "Genre") || null,
        matricule: getField(row, "Matricule") || null,
        birth_date: getField(row, "Date de naissance (AAAA-MM-JJ)", "Date de naissance") || null,
        class_id: matchedClass?.id || null,
        parent_name: parentName || null,
        parent_phone: parentPhone || null,
        parent_email: parentEmail || null,
        address: getField(row, "Adresse") || null,
        status: "Actif",
        school_year: selectedYear,
        enrollment_date: new Date().toISOString().split("T")[0]
      };

      try {
        const { data, error } = await supabase.from("students").insert([payload]).select().single();
        if (error) throw error;
        rowResults.push({ rowNumber, firstName, lastName, status: "inserted", missing, student: data });
      } catch (error) {
        console.error("Erreur import ligne", rowNumber, error);
        const isDuplicateMatricule = error.code === "23505";
        rowResults.push({
          rowNumber, firstName, lastName,
          status: "error",
          reason: isDuplicateMatricule ? "Ce matricule est déjà utilisé par un autre élève" : (error.message || "Erreur inconnue")
        });
      }
    }

    setResults(rowResults);
    setProcessing(false);
    onImported?.();
  };

  const insertedCount = results?.filter(r => r.status === "inserted").length || 0;
  const totalCount = results?.length || 0;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importer des élèves</DialogTitle>
        </DialogHeader>

        {!results ? (
          <div className="space-y-5">
            <div className="p-4 bg-blue-50 rounded-lg border border-blue-200 space-y-2">
              <p className="text-sm text-blue-800">
                Téléchargez le modèle, remplissez-le (une ligne par élève), puis importez-le ici.
                Seuls <strong>Prénom</strong> et <strong>Nom</strong> sont obligatoires — les autres champs sont facultatifs.
              </p>
              <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>
                <Download className="w-4 h-4 mr-2" />
                Télécharger le modèle (CSV)
              </Button>
            </div>

            <div>
              <label className="cursor-pointer">
                <input type="file" accept=".csv" onChange={handleFileChange} className="hidden" />
                <span className="px-4 py-2 bg-white border border-slate-300 rounded-lg text-sm hover:bg-slate-50 inline-flex items-center gap-2">
                  <Upload className="w-4 h-4" />
                  {fileName || "Choisir un fichier CSV"}
                </span>
              </label>
              {parsedRows && (
                <p className="text-sm text-slate-600 mt-2">{parsedRows.length} ligne(s) détectée(s) dans le fichier.</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button type="button" variant="outline" onClick={handleClose}>Annuler</Button>
              <Button type="button" onClick={handleImport} disabled={!parsedRows || processing}>
                {processing && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Importer
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-lg border bg-slate-50 text-center">
              <p className="text-2xl font-bold text-slate-800">{insertedCount}/{totalCount} ajoutés</p>
              <p className="text-sm text-slate-500 mt-1">
                {results.filter(r => r.status === "skipped").length} ignoré(s) (nom/prénom manquant),{" "}
                {results.filter(r => r.status === "error").length} en erreur
              </p>
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto">
              {results.map(r => (
                <div key={r.rowNumber} className="flex items-start gap-3 p-3 rounded-lg border bg-white">
                  {r.status === "inserted" && r.missing.length === 0 && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
                  )}
                  {r.status === "inserted" && r.missing.length > 0 && (
                    <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                  )}
                  {(r.status === "skipped" || r.status === "error") && (
                    <XCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                  )}

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800">
                      Ligne {r.rowNumber} — {r.firstName || "?"} {r.lastName || ""}
                    </p>
                    {r.status === "inserted" && r.missing.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {r.missing.map((m, i) => (
                          <Badge key={i} variant="outline" className="text-amber-700 border-amber-300">{m}</Badge>
                        ))}
                      </div>
                    )}
                    {(r.status === "skipped" || r.status === "error") && (
                      <p className="text-xs text-red-600 mt-1">{r.reason}</p>
                    )}
                  </div>

                  {r.status === "inserted" && r.missing.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-shrink-0"
                      onClick={() => onEditStudent(r.student)}
                    >
                      <Pencil className="w-4 h-4 mr-1" />
                      Compléter
                    </Button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button type="button" variant="outline" onClick={reset}>Importer un autre fichier</Button>
              <Button type="button" onClick={handleClose}>Fermer</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
});

export default StudentImportDialog;
