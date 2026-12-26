import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Server, Loader2, AlertCircle, GraduationCap } from "lucide-react";

export default function ServerSetup() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [formData, setFormData] = useState({ url: "", anonKey: "" });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const url = formData.url.trim().replace(/\/$/, "");
    const anonKey = formData.anonKey.trim();

    if (!url || !anonKey) {
      setError("Veuillez renseigner l'adresse du serveur et la clé.");
      return;
    }

    setLoading(true);
    try {
      const result = await window.electronAPI.config.set({ url, anonKey });
      if (!result?.success) {
        throw new Error(result?.error || "Échec de l'enregistrement de la configuration");
      }
      // Le client Supabase est créé au chargement du module src/lib/supabase.js :
      // un redémarrage complet est nécessaire pour qu'il prenne en compte la
      // nouvelle adresse (même contrainte que les autres changements côté Electron).
      await window.electronAPI.restartApp();
    } catch (err) {
      console.error("Erreur configuration serveur:", err);
      setError(err.message || "Impossible d'enregistrer la configuration");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-8">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] mb-4">
            <GraduationCap className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-slate-800 mb-2">Connexion au serveur</h1>
          <p className="text-slate-600">
            Indiquez l'adresse du serveur de l'école (PC administrateur sur le réseau local)
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <Label htmlFor="url" className="text-slate-700 font-medium">
              Adresse du serveur
            </Label>
            <div className="relative mt-2">
              <Server className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <Input
                id="url"
                type="text"
                required
                placeholder="http://192.168.1.50:8000"
                className="pl-11 h-12 border-slate-300 focus:border-[var(--brand-primary)] focus:ring-[var(--brand-primary)]"
                value={formData.url}
                onChange={(e) => setFormData({ ...formData, url: e.target.value })}
              />
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Demandez cette adresse à l'administrateur de l'école.
            </p>
          </div>

          <div>
            <Label htmlFor="anonKey" className="text-slate-700 font-medium">
              Clé du serveur
            </Label>
            <div className="relative mt-2">
              <Input
                id="anonKey"
                type="text"
                required
                placeholder="Clé fournie par l'administrateur"
                className="h-12 border-slate-300 focus:border-[var(--brand-primary)] focus:ring-[var(--brand-primary)]"
                value={formData.anonKey}
                onChange={(e) => setFormData({ ...formData, anonKey: e.target.value })}
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-12 bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)] hover:from-[var(--brand-primary-light)] hover:to-[var(--brand-primary)] text-white font-semibold transition-all"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                Connexion...
              </>
            ) : (
              "Se connecter au serveur"
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
