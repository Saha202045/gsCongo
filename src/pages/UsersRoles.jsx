import React, { useState, useEffect } from "react";
import { supabase, supabaseUrl, supabaseAnonKey } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldCheck, Trash2, Plus, Loader2, UserPlus } from "lucide-react";
import { notify } from "@/lib/notify";

const RESOURCES = [
  { key: "students", label: "Élèves" },
  { key: "classes", label: "Classes" },
  { key: "subjects", label: "Matières" },
  { key: "teachers", label: "Enseignants" },
  { key: "timetable", label: "Emploi du temps" },
  { key: "grades", label: "Notes" },
  { key: "payments", label: "Paiements" },
  { key: "report_cards", label: "Bulletins" },
  { key: "settings", label: "Paramètres" },
  { key: "database_query", label: "Requêteur" },
  { key: "users", label: "Utilisateurs & Rôles" },
];

const ACTIONS = [
  { key: "can_view", label: "Voir" },
  { key: "can_create", label: "Créer" },
  { key: "can_edit", label: "Modifier" },
  { key: "can_delete", label: "Supprimer" },
];

export default function UsersRoles() {
  const { schoolId } = useAuth();
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState("roles");
  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newRoleName, setNewRoleName] = useState("");
  const [creatingRole, setCreatingRole] = useState(false);
  const [inviteForm, setInviteForm] = useState({ full_name: "", email: "", password: "", role_id: "" });
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [rolesRes, usersRes] = await Promise.all([
        supabase
          .from("roles")
          .select("id, name, is_owner_role, role_permissions(id, resource, can_view, can_create, can_edit, can_delete)")
          .order("created_at"),
        supabase
          .from("profiles")
          .select("id, full_name, email, role_id, roles(name)")
          .order("created_at")
      ]);
      setRoles(rolesRes.data || []);
      setUsers(usersRes.data || []);
    } catch (error) {
      console.error("Erreur:", error);
      notify("Erreur lors du chargement", { variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const createRole = async () => {
    if (!newRoleName.trim()) {
      notify("Le nom du rôle est obligatoire");
      return;
    }
    setCreatingRole(true);
    try {
      const { data: role, error } = await supabase
        .from("roles")
        .insert([{ name: newRoleName.trim(), school_id: schoolId }])
        .select()
        .single();
      if (error) throw error;

      const permissionRows = RESOURCES.map(r => ({
        role_id: role.id,
        resource: r.key,
        can_view: false,
        can_create: false,
        can_edit: false,
        can_delete: false
      }));
      const { error: permError } = await supabase.from("role_permissions").insert(permissionRows);
      if (permError) throw permError;

      setNewRoleName("");
      await loadData();
      notify("Rôle créé");
    } catch (error) {
      console.error("Erreur:", error);
      notify("Erreur lors de la création du rôle", { variant: "destructive" });
    } finally {
      setCreatingRole(false);
    }
  };

  const togglePermission = async (permission, field, value) => {
    // Mise à jour optimiste pour une interface réactive
    setRoles(prev => prev.map(role => ({
      ...role,
      role_permissions: role.role_permissions.map(p =>
        p.id === permission.id ? { ...p, [field]: value } : p
      )
    })));

    const { error } = await supabase.from("role_permissions").update({ [field]: value }).eq("id", permission.id);
    if (error) {
      console.error("Erreur:", error);
      notify("Erreur lors de la mise à jour du droit", { variant: "destructive" });
      await loadData();
    }
  };

  const deleteRole = async (role) => {
    if (!(await confirm(`Supprimer le rôle "${role.name}" ?`))) return;
    try {
      const { error } = await supabase.from("roles").delete().eq("id", role.id);
      if (error) throw error;
      await loadData();
      notify("Rôle supprimé");
    } catch (error) {
      console.error("Erreur:", error);
      if (error.code === "23503") {
        notify("Impossible de supprimer : des utilisateurs ont encore ce rôle.", { variant: "destructive" });
      } else {
        notify("Erreur lors de la suppression", { variant: "destructive" });
      }
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteForm.email.trim() || !inviteForm.password || !inviteForm.role_id) {
      notify("Email, mot de passe et rôle sont obligatoires");
      return;
    }
    if (inviteForm.password.length < 6) {
      notify("Le mot de passe doit contenir au moins 6 caractères");
      return;
    }

    setInviting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch(`${supabaseUrl}/functions/v1/create-user`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.access_token}`,
          "apikey": supabaseAnonKey
        },
        body: JSON.stringify(inviteForm)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Erreur lors de la création");

      setInviteForm({ full_name: "", email: "", password: "", role_id: "" });
      await loadData();
      notify("Utilisateur créé");
    } catch (error) {
      console.error("Erreur:", error);
      notify(error.message || "Erreur lors de la création de l'utilisateur", { variant: "destructive" });
    } finally {
      setInviting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-lg text-slate-600">Chargement...</div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Utilisateurs & Rôles"
        subtitle="Gérez qui a accès à l'application et ce qu'ils peuvent y faire"
      />

      <div className="flex gap-2 border-b mb-6">
        <button
          type="button"
          onClick={() => setActiveTab("roles")}
          className={`px-4 py-2 font-medium transition-colors ${activeTab === "roles" ? "text-[var(--brand-primary)] border-b-2 border-[var(--brand-primary)]" : "text-slate-500 hover:text-slate-700"}`}
        >
          Rôles & permissions
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={`px-4 py-2 font-medium transition-colors ${activeTab === "users" ? "text-[var(--brand-primary)] border-b-2 border-[var(--brand-primary)]" : "text-slate-500 hover:text-slate-700"}`}
        >
          Utilisateurs ({users.length})
        </button>
      </div>

      {activeTab === "roles" && (
        <div className="space-y-6">
          {roles.map(role => (
            <div key={role.id} className="bg-white rounded-2xl border border-slate-100 p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[var(--brand-primary)]" />
                  <h3 className="font-semibold text-slate-800">{role.name}</h3>
                  {role.is_owner_role && (
                    <Badge className="bg-emerald-100 text-emerald-700">Accès complet</Badge>
                  )}
                </div>
                {!role.is_owner_role && (
                  <Button variant="ghost" size="icon" onClick={() => deleteRole(role)} className="text-red-500 hover:text-red-700">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
              </div>

              {role.is_owner_role ? (
                <p className="text-sm text-slate-500">Ce rôle a accès à tous les modules, sans restriction.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left py-2 pr-4 font-medium text-slate-600">Module</th>
                        {ACTIONS.map(a => (
                          <th key={a.key} className="text-center py-2 px-3 font-medium text-slate-600">{a.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {RESOURCES.map(resource => {
                        const permission = role.role_permissions.find(p => p.resource === resource.key);
                        if (!permission) return null;
                        return (
                          <tr key={resource.key} className="border-b border-slate-100">
                            <td className="py-2 pr-4 text-slate-700">{resource.label}</td>
                            {ACTIONS.map(a => (
                              <td key={a.key} className="text-center py-2 px-3">
                                <Checkbox
                                  checked={permission[a.key]}
                                  onCheckedChange={(value) => togglePermission(permission, a.key, !!value)}
                                />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}

          <div className="bg-white rounded-2xl border border-slate-100 p-6">
            <h3 className="font-semibold text-slate-800 mb-3">Nouveau rôle</h3>
            <div className="flex gap-3">
              <Input
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder="Ex: Comptable, Surveillant..."
              />
              <Button onClick={createRole} disabled={creatingRole} className="shrink-0">
                {creatingRole ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                Créer
              </Button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "users" && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Nom</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Email</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Rôle</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id} className="border-b border-slate-100">
                    <td className="px-6 py-3 text-slate-800">{u.full_name || "-"}</td>
                    <td className="px-6 py-3 text-slate-600">{u.email}</td>
                    <td className="px-6 py-3">
                      <Badge variant="outline">{u.roles?.name || "-"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 p-6">
            <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
              <UserPlus className="w-5 h-5" />
              Inviter un utilisateur
            </h3>
            <form onSubmit={handleInvite} className="space-y-4 max-w-lg">
              <div>
                <Label>Nom complet</Label>
                <Input
                  value={inviteForm.full_name}
                  onChange={(e) => setInviteForm({ ...inviteForm, full_name: e.target.value })}
                  placeholder="Jean Dupont"
                />
              </div>
              <div>
                <Label>Email *</Label>
                <Input
                  type="email"
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  placeholder="jean.dupont@ecole.cd"
                />
              </div>
              <div>
                <Label>Mot de passe temporaire *</Label>
                <Input
                  type="password"
                  value={inviteForm.password}
                  onChange={(e) => setInviteForm({ ...inviteForm, password: e.target.value })}
                  placeholder="Au moins 6 caractères"
                />
              </div>
              <div>
                <Label>Rôle *</Label>
                <Select value={inviteForm.role_id} onValueChange={(v) => setInviteForm({ ...inviteForm, role_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner un rôle" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map(role => (
                      <SelectItem key={role.id} value={role.id}>{role.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" disabled={inviting} className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
                {inviting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <UserPlus className="w-4 h-4 mr-2" />}
                Créer le compte
              </Button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
