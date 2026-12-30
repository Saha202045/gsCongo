import React, { useState, useEffect } from "react";
import { supabase, supabaseUrl } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useSchoolYear } from "@/contexts/SchoolYearContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { THEMES } from "@/lib/themes";
import { buildBackup, restoreBackup, validateBackup } from "@/lib/backup";
import PageHeader from "@/components/common/PageHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Camera, X, Check, SlidersHorizontal, Calendar, Download, Upload, Server, RefreshCw } from "lucide-react";
import { notify } from "@/lib/notify";

export default function Settings() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const { settings, refreshSettings } = useSettings();
  const { sharedYear, availableYears, setSelectedYear, isPersonalOverride, clearPersonalOverride } = useSchoolYear();
  const [schoolName, setSchoolName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [headerImageUrl, setHeaderImageUrl] = useState("");
  const [themeKey, setThemeKey] = useState("navy");
  const [yearDraft, setYearDraft] = useState(sharedYear);
  const [loading, setLoading] = useState(false);
  const [savingYear, setSavingYear] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [serverUrl, setServerUrl] = useState(supabaseUrl || "");
  const [serverKey, setServerKey] = useState("");
  const [savingServer, setSavingServer] = useState(false);
  const [updateStatus, setUpdateStatus] = useState(null);

  useEffect(() => {
    if (!window.electronAPI?.update) return;
    return window.electronAPI.update.onStatus(setUpdateStatus);
  }, []);

  const handleCheckUpdate = () => {
    setUpdateStatus({ status: 'checking' });
    window.electronAPI.update.check();
  };

  useEffect(() => {
    setSchoolName(settings.school_name || "");
    setLogoUrl(settings.logo_url || "");
    setHeaderImageUrl(settings.header_image_url || "");
    setThemeKey(settings.theme_key || "navy");
  }, [settings]);

  useEffect(() => {
    setYearDraft(sharedYear);
  }, [sharedYear]);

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

  const handleHeaderImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        notify("L'en-tête ne doit pas dépasser 2MB");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => setHeaderImageUrl(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const removeHeaderImage = () => setHeaderImageUrl("");

  const handleExportBackup = async () => {
    setExporting(true);
    try {
      const backup = await buildBackup();
      const content = JSON.stringify(backup, null, 2);
      const result = await window.electronAPI.file.save({
        content,
        defaultName: `gsCongo-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`,
        filterName: 'Sauvegarde gsCongo',
        filterExtensions: ['json']
      });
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

  const handleImportBackup = async () => {
    setImporting(true);
    try {
      const opened = await window.electronAPI.file.open({
        filterName: 'Sauvegarde gsCongo',
        filterExtensions: ['json']
      });
      if (opened.canceled) return;
      if (!opened.success) {
        notify(opened.error || "Erreur lors de l'ouverture du fichier", { variant: 'destructive' });
        return;
      }

      let backup;
      try {
        backup = JSON.parse(opened.content);
      } catch {
        notify("Ce fichier n'est pas une sauvegarde JSON valide", { variant: 'destructive' });
        return;
      }

      const validationError = validateBackup(backup);
      if (validationError) {
        notify(validationError, { variant: 'destructive' });
        return;
      }

      const rowCount = Object.values(backup.tables).reduce((sum, rows) => sum + (rows?.length || 0), 0);
      const dateLabel = backup.exported_at ? new Date(backup.exported_at).toLocaleString('fr-FR') : 'date inconnue';
      if (!(await confirm(
        `Restaurer cette sauvegarde (${dateLabel}, ${rowCount} enregistrement(s)) ? ` +
        `Les données existantes portant les mêmes identifiants seront écrasées. Rien ne sera supprimé.`
      ))) {
        return;
      }

      const results = await restoreBackup(backup);
      const errors = results.filter(r => r.status === 'error');
      if (errors.length > 0) {
        notify(`Restauration terminée avec des erreurs sur : ${errors.map(e => e.table).join(', ')}`, { variant: 'destructive' });
      } else {
        notify('Sauvegarde restaurée avec succès');
      }
    } catch (error) {
      console.error('Erreur import:', error);
      notify("Erreur lors de la restauration", { variant: 'destructive' });
    } finally {
      setImporting(false);
    }
  };

  const handleSaveServer = async () => {
    const url = serverUrl.trim().replace(/\/$/, "");
    const anonKey = serverKey.trim();

    if (!url) {
      notify("Veuillez renseigner l'adresse du serveur", { variant: 'destructive' });
      return;
    }
    if (!(await confirm(
      "Changer l'adresse du serveur redémarre l'application. Confirmer ?"
    ))) {
      return;
    }

    setSavingServer(true);
    try {
      // Si la clé n'est pas modifiée, on garde l'actuelle configuration (le
      // champ reste vide à l'affichage pour ne pas l'exposer en clair).
      const current = await window.electronAPI.config.get();
      const result = await window.electronAPI.config.set({
        url,
        anonKey: anonKey || current?.anonKey || ""
      });
      if (!result?.success) {
        throw new Error(result?.error || "Échec de l'enregistrement");
      }
      await window.electronAPI.restartApp();
    } catch (error) {
      console.error('Erreur configuration serveur:', error);
      notify("Erreur lors de l'enregistrement de la configuration serveur", { variant: 'destructive' });
      setSavingServer(false);
    }
  };

  const applyYear = async (scope) => {
    setSavingYear(true);
    try {
      await setSelectedYear(yearDraft, scope);
    } finally {
      setSavingYear(false);
    }
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      const dataToSave = {
        school_name: schoolName.trim() || null,
        logo_url: logoUrl || null,
        header_image_url: headerImageUrl || null,
        theme_key: themeKey
      };

      // RLS limite déjà la visibilité à l'école de l'utilisateur connecté, et
      // une seule ligne app_settings par école est garantie côté base (unique(school_id)).
      const { data: existing } = await supabase.from('app_settings').select('id').maybeSingle();

      if (existing) {
        const { error } = await supabase.from('app_settings').update(dataToSave).eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('app_settings').insert([dataToSave]);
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

          <div className="mt-4 pt-4 border-t">
            <Label>En-tête personnalisé des documents</Label>
            <p className="text-xs text-slate-500 mt-1 mb-3">
              Si vous importez votre propre en-tête (ex: bandeau avec logo et coordonnées de l'école), il remplacera le logo/nom ci-dessus en haut de tous les documents PDF et imprimés (reçus, bulletins, listes...).
            </p>
            {headerImageUrl ? (
              <div className="relative inline-block">
                <img src={headerImageUrl} alt="En-tête" className="max-h-24 border border-slate-200 rounded-lg bg-white p-2" />
                <button
                  type="button"
                  onClick={removeHeaderImage}
                  className="absolute -top-2 -right-2 w-7 h-7 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600 shadow-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="w-full max-w-sm h-20 rounded-lg bg-gradient-to-br from-slate-200 to-slate-300 flex items-center justify-center mb-3">
                <Camera className="w-6 h-6 text-slate-400" />
              </div>
            )}
            <div>
              <label className="cursor-pointer">
                <input type="file" accept="image/*" onChange={handleHeaderImageChange} className="hidden" />
                <span className="px-4 py-2 bg-white border border-slate-300 rounded-lg text-sm hover:bg-slate-50 inline-block mt-3">
                  {headerImageUrl ? "Changer l'en-tête" : "Importer un en-tête"}
                </span>
              </label>
            </div>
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

        {/* Année scolaire */}
        <div className="bg-white rounded-2xl border border-slate-100 p-6">
          <h3 className="font-semibold text-slate-800 mb-1 flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            Année scolaire active
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Détermine l'année sous laquelle les nouvelles inscriptions, notes et paiements sont enregistrés.
          </p>

          {can('settings', 'edit') ? (
            <>
              <Select value={yearDraft} onValueChange={setYearDraft}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Année scolaire" />
                </SelectTrigger>
                <SelectContent>
                  {availableYears.map(year => (
                    <SelectItem key={year} value={year}>{year}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="flex flex-wrap gap-3 mt-4">
                <Button onClick={() => applyYear('school')} disabled={savingYear} className="bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-light)]">
                  Appliquer à toute l'école
                </Button>
                <Button onClick={() => applyYear('me')} disabled={savingYear} variant="outline">
                  Appliquer seulement pour moi (consultation)
                </Button>
                {isPersonalOverride && (
                  <Button onClick={clearPersonalOverride} variant="ghost" className="text-slate-500">
                    Revenir à l'année de l'école ({sharedYear})
                  </Button>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-3">
                "Toute l'école" change l'année pour tous les utilisateurs. "Seulement pour moi" vous laisse consulter une autre année sans rien changer pour les autres.
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-700">
              Année active : <span className="font-semibold">{sharedYear}</span>
            </p>
          )}
        </div>

        {/* Mises à jour */}
        <div className="bg-white rounded-2xl border border-slate-100 p-6">
          <h3 className="font-semibold text-slate-800 mb-1 flex items-center gap-2">
            <RefreshCw className="w-4 h-4" />
            Mises à jour
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Version actuelle : v{window.electronAPI?.appVersion || '1.0.0'}. La vérification automatique a lieu au
            démarrage ; utilisez ce bouton si vous pensez qu'une mise à jour est disponible et n'a pas été détectée
            (nécessite une connexion Internet).
          </p>

          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={handleCheckUpdate}
              disabled={updateStatus?.status === 'checking' || updateStatus?.status === 'downloading'}
              className="gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Vérifier les mises à jour
            </Button>

            {updateStatus?.status === 'downloaded' && (
              <Button type="button" onClick={() => window.electronAPI.update.install()}>
                Redémarrer et installer
              </Button>
            )}
          </div>

          {updateStatus && (
            <p className="text-xs text-slate-500 mt-3">
              {updateStatus.status === 'checking' && "Vérification en cours..."}
              {updateStatus.status === 'available' && `Nouvelle version ${updateStatus.version || ''} disponible, téléchargement en cours...`}
              {updateStatus.status === 'not-available' && "L'application est à jour."}
              {updateStatus.status === 'downloading' && `Téléchargement en cours... ${Math.round(updateStatus.percent || 0)}%`}
              {updateStatus.status === 'downloaded' && `Version ${updateStatus.version || ''} téléchargée, prête à installer.`}
              {updateStatus.status === 'error' && `Erreur lors de la vérification (vérifiez la connexion Internet de ce PC) : ${updateStatus.message || ''}`}
            </p>
          )}
        </div>

        {/* Connexion au serveur */}
        {can('settings', 'edit') && (
          <div className="bg-white rounded-2xl border border-slate-100 p-6">
            <h3 className="font-semibold text-slate-800 mb-1 flex items-center gap-2">
              <Server className="w-4 h-4" />
              Connexion au serveur
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Adresse du serveur de l'école (PC administrateur sur le réseau local). Changer cette valeur redémarre l'application.
            </p>

            <div className="space-y-4">
              <div>
                <Label>Adresse du serveur</Label>
                <Input
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="http://192.168.1.50:8000"
                />
              </div>
              <div>
                <Label>Clé du serveur</Label>
                <Input
                  value={serverKey}
                  onChange={(e) => setServerKey(e.target.value)}
                  placeholder="Laisser vide pour conserver la clé actuelle"
                />
              </div>
              <Button type="button" onClick={handleSaveServer} disabled={savingServer} variant="outline">
                {savingServer ? "Enregistrement..." : "Enregistrer et redémarrer"}
              </Button>
            </div>
          </div>
        )}

        {/* Sauvegarde & Restauration */}
        {can('settings', 'edit') && (
          <div className="bg-white rounded-2xl border border-slate-100 p-6">
            <h3 className="font-semibold text-slate-800 mb-1">Sauvegarde & Restauration</h3>
            <p className="text-xs text-slate-500 mb-4">
              Exportez une copie de toutes les données de l'école (élèves, notes, paiements...) dans un fichier,
              à garder en lieu sûr. En cas de besoin, importez-le pour réinjecter ces données.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button type="button" variant="outline" onClick={handleExportBackup} disabled={exporting} className="gap-2">
                <Download className="w-4 h-4" />
                {exporting ? "Export en cours..." : "Exporter mes données"}
              </Button>
              <Button type="button" variant="outline" onClick={handleImportBackup} disabled={importing} className="gap-2">
                <Upload className="w-4 h-4" />
                {importing ? "Import en cours..." : "Importer une sauvegarde"}
              </Button>
            </div>
            <p className="text-xs text-amber-600 mt-3">
              L'import réinsère/met à jour les données du fichier choisi. Les enregistrements déjà existants
              portant les mêmes identifiants sont écrasés — rien n'est supprimé.
            </p>
          </div>
        )}

        {can('settings', 'edit') && (
          <div className="flex justify-end">
            <Button onClick={handleSave} disabled={loading} className="bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-light)]">
              {loading ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
