import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/database";
import { useSettings } from "@/contexts/SettingsContext";
import { THEMES } from "@/lib/themes";
import PageHeader from "@/components/common/PageHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Camera, X, Check, SlidersHorizontal, Download, Upload } from "lucide-react";
import { notify } from "@/lib/notify";

export default function Settings() {
  const { settings, refreshSettings } = useSettings();
  const [schoolName, setSchoolName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [themeKey, setThemeKey] = useState("navy");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    setSchoolName(settings.school_name || "");
    setLogoUrl(settings.logo_url || "");
    setThemeKey(settings.theme_key || "navy");
  }, [settings]);

  const handleLogoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        notify('Le logo ne doit pas dépasser 2MB');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => setLogoUrl(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const removeLogo = () => setLogoUrl("");

  const handleExport = async () => {
    setExporting(true);
    try {
      const result = await window.electronAPI.db.export();
      if (result.success) {
        notify(`Sauvegarde enregistrée : ${result.path}`);
      } else if (!result.canceled) {
        notify(result.error || "Erreur lors de l'export", { variant: 'destructive' });
      }
    } catch (error) {
      console.error('Erreur export:', error);
      notify("Erreur lors de l'export", { variant: 'destructive' });
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    try {
      const result = await window.electronAPI.db.import();
      // En cas de succès, l'application redémarre automatiquement côté Electron
      if (!result.success && !result.canceled) {
        notify(result.error || "Erreur lors de l'import", { variant: 'destructive' });
      }
    } catch (error) {
      console.error('Erreur import:', error);
      notify("Erreur lors de l'import", { variant: 'destructive' });
    } finally {
      setImporting(false);
    }
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      const dataToSave = {
        school_name: schoolName.trim() || null,
        logo_url: logoUrl || null,
        theme_key: themeKey
      };

      const { data: existing } = await supabase.from('app_settings').select('id').eq('id', 'default').maybeSingle();

      if (existing) {
        const { error } = await supabase.from('app_settings').update(dataToSave).eq('id', 'default');
        if (error) throw error;
      } else {
        const { error } = await supabase.from('app_settings').insert([{ id: 'default', ...dataToSave }]);
        if (error) throw error;
      }

      await refreshSettings();
      notify('Paramètres enregistrés');
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de l'enregistrement des paramètres", { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Paramètres"
        subtitle="Identité de l'école et thème de l'application"
      />

      <div className="max-w-2xl space-y-6">
        {/* École */}
        <div className="bg-white rounded-2xl border border-slate-100 p-6">
          <h3 className="font-semibold text-slate-800 mb-4">École</h3>

          <div className="flex flex-col items-center gap-4 p-4 bg-slate-50 rounded-lg mb-4">
            <Label>Logo de l'école</Label>
            {logoUrl ? (
              <div className="relative">
                <img src={logoUrl} alt="Logo" className="w-24 h-24 rounded-xl object-cover border-4 border-white shadow-lg" />
                <button
                  type="button"
                  onClick={removeLogo}
                  className="absolute -top-2 -right-2 w-7 h-7 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600 shadow-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="w-24 h-24 rounded-xl bg-gradient-to-br from-slate-200 to-slate-300 flex items-center justify-center">
                <Camera className="w-8 h-8 text-slate-400" />
              </div>
            )}
            <label className="cursor-pointer">
              <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
              <span className="px-4 py-2 bg-white border border-slate-300 rounded-lg text-sm hover:bg-slate-50 inline-block">
                {logoUrl ? "Changer le logo" : "Ajouter un logo"}
              </span>
            </label>
          </div>

          <div>
            <Label>Nom de l'école</Label>
            <Input
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="Ex: Complexe Scolaire Bon Berger"
            />
            <p className="text-xs text-slate-500 mt-1">
              Apparaît dans la barre latérale (sous "EduGestion") et en en-tête de tous les documents téléchargés (bulletins, factures, emploi du temps...).
            </p>
          </div>
        </div>

        {/* Thème */}
        <div className="bg-white rounded-2xl border border-slate-100 p-6">
          <h3 className="font-semibold text-slate-800 mb-1 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4" />
            Thème de couleurs
          </h3>
          <p className="text-xs text-slate-500 mb-4">S'applique à toute l'application, y compris les documents téléchargés.</p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {Object.values(THEMES).map(theme => {
              const isSelected = themeKey === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setThemeKey(theme.id)}
                  className={`text-left rounded-xl border-2 overflow-hidden transition-all ${isSelected ? "border-slate-800 shadow-md" : "border-slate-100 hover:border-slate-300"}`}
                >
                  <div
                    className="h-12 flex items-center justify-end px-2"
                    style={{ background: `linear-gradient(to right, ${theme.primary}, ${theme.primaryLight})` }}
                  >
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center">
                        <Check className="w-3 h-3" style={{ color: theme.primary }} />
                      </span>
                    )}
                  </div>
                  <div className="p-2 flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: theme.accent }} />
                    <span className="text-xs font-medium text-slate-700">{theme.label}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sauvegarde & Restauration */}
        <div className="bg-white rounded-2xl border border-slate-100 p-6">
          <h3 className="font-semibold text-slate-800 mb-1">Sauvegarde & Restauration</h3>
          <p className="text-xs text-slate-500 mb-4">
            Les données sont stockées uniquement sur cet ordinateur. Exportez une sauvegarde pour la garder en lieu sûr
            ou la transférer sur un autre PC, puis importez-la là-bas pour retrouver tout votre travail.
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <Button type="button" variant="outline" onClick={handleExport} disabled={exporting} className="gap-2">
              <Download className="w-4 h-4" />
              {exporting ? "Export en cours..." : "Exporter la base de données"}
            </Button>
            <Button type="button" variant="outline" onClick={handleImport} disabled={importing} className="gap-2">
              <Upload className="w-4 h-4" />
              {importing ? "Import en cours..." : "Importer une sauvegarde"}
            </Button>
          </div>
          <p className="text-xs text-amber-600 mt-3">
            L'import remplace toutes les données actuelles par celles du fichier choisi et redémarre l'application.
          </p>
        </div>

        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={loading} className="bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-light)]">
            {loading ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </div>
      </div>
    </div>
  );
}
