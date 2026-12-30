import React, { useState, useEffect } from "react";
import { supabase, supabaseUrl, supabaseAnonKey } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useSchoolYear } from "@/contexts/SchoolYearContext";
import PageHeader from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ShieldCheck, Trash2, Plus, Loader2, UserPlus, Pencil, Check, X, Lock, Unlock, ChevronDown, ChevronRight, KeyRound } from "lucide-react";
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
  const { schoolId, can, user: currentUser } = useAuth();
  const confirm = useConfirm();
  const { sharedYear, availableYears } = useSchoolYear();
  const [activeTab, setActiveTab] = useState("roles");
  const [roles, setRoles] = useState([]);
  const [classes, setClasses] = useState([]);
  const [roleClassYear, setRoleClassYear] = useState({});
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newRoleName, setNewRoleName] = useState("");
  const [creatingRole, setCreatingRole] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [editingRoleName, setEditingRoleName] = useState("");
  const [savingRoleName, setSavingRoleName] = useState(false);
  const [inviteForm, setInviteForm] = useState({ full_name: "", email: "", password: "", role_id: "" });
  const [inviting, setInviting] = useState(false);
  const [userActionLoadingId, setUserActionLoadingId] = useState(null);
  const [expandedRoleIds, setExpandedRoleIds] = useState({});
  const [resetPasswordUser, setResetPasswordUser] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [resettingPassword, setResettingPassword] = useState(false);

  const toggleRoleExpanded = (roleId) => {
    setExpandedRoleIds(prev => ({ ...prev, [roleId]: !prev[roleId] }));
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [rolesRes, usersRes, classesRes] = await Promise.all([
        supabase
          .from("roles")
          .select("id, name, is_owner_role, restrict_to_classes, role_permissions(id, resource, can_view, can_create, can_edit, can_delete), role_classes(id, class_id, school_year)")
          .order("created_at"),
        supabase
          .from("profiles")
          .select("id, full_name, email, role_id, is_blocked, roles(name)")
          .order("created_at"),
        supabase.from("classes").select("id, name").order("name")
      ]);
      setRoles(rolesRes.data || []);
      setUsers(usersRes.data || []);
      setClasses(classesRes.data || []);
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

  const startEditRoleName = (role) => {
    setEditingRoleId(role.id);
    setEditingRoleName(role.name);
  };

  const cancelEditRoleName = () => {
    setEditingRoleId(null);
    setEditingRoleName("");
  };

  const saveRoleName = async (role) => {
    const trimmed = editingRoleName.trim();
    if (!trimmed) {
      notify("Le nom du rôle est obligatoire");
      return;
    }
    if (trimmed === role.name) {
      cancelEditRoleName();
      return;
    }

    setSavingRoleName(true);
    try {
      const { error } = await supabase.from("roles").update({ name: trimmed }).eq("id", role.id);
      if (error) throw error;
      cancelEditRoleName();
      await loadData();
      notify("Rôle renommé");
    } catch (error) {
      console.error("Erreur:", error);
      if (error.code === "23505") {
        notify("Un rôle porte déjà ce nom", { variant: "destructive" });
      } else {
        notify("Erreur lors du renommage", { variant: "destructive" });
      }
    } finally {
      setSavingRoleName(false);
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

  const toggleRestrictToClasses = async (role, value) => {
    setRoles(prev => prev.map(r => r.id === role.id ? { ...r, restrict_to_classes: value } : r));
    const { error } = await supabase.from("roles").update({ restrict_to_classes: value }).eq("id", role.id);
    if (error) {
      console.error("Erreur:", error);
      notify("Erreur lors de la mise à jour", { variant: "destructive" });
      await loadData();
    }
  };

  const getRoleClassYear = (roleId) => roleClassYear[roleId] || sharedYear;

  const toggleRoleClass = async (role, classId, checked) => {
    const year = getRoleClassYear(role.id);
    if (checked) {
      const { data, error } = await supabase
        .from("role_classes")
        .insert([{ role_id: role.id, class_id: classId, school_year: year }])
        .select()
        .single();
      if (error) {
        console.error("Erreur:", error);
        notify("Erreur lors de l'attribution de la classe", { variant: "destructive" });
        return;
      }
      setRoles(prev => prev.map(r => r.id === role.id ? { ...r, role_classes: [...r.role_classes, data] } : r));
    } else {
      const existing = role.role_classes.find(rc => rc.class_id === classId && rc.school_year === year);
      if (!existing) return;
      const { error } = await supabase.from("role_classes").delete().eq("id", existing.id);
      if (error) {
        console.error("Erreur:", error);
        notify("Erreur lors du retrait de la classe", { variant: "destructive" });
        return;
      }
      setRoles(prev => prev.map(r => r.id === role.id ? { ...r, role_classes: r.role_classes.filter(rc => rc.id !== existing.id) } : r));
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

  const callUserAction = async (action, user_id, extra = {}) => {
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch(`${supabaseUrl}/functions/v1/create-user`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${session.access_token}`,
        "apikey": supabaseAnonKey
      },
      body: JSON.stringify({ action, user_id, ...extra })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Erreur lors de l'action");
    return result;
  };

  const handleChangeRole = async (u, newRoleId) => {
    if (!newRoleId || newRoleId === u.role_id) return;
    setUserActionLoadingId(u.id);
    try {
      const { error } = await supabase.from("profiles").update({ role_id: newRoleId }).eq("id", u.id);
      if (error) throw error;
      await loadData();
      notify("Rôle mis à jour");
    } catch (error) {
      console.error("Erreur:", error);
      notify("Erreur lors du changement de rôle", { variant: "destructive" });
    } finally {
      setUserActionLoadingId(null);
    }
  };

  const handleToggleBlock = async (u) => {
    const action = u.is_blocked ? "unblock" : "block";
    const label = u.is_blocked ? "débloquer" : "bloquer temporairement";
    if (!(await confirm(`Voulez-vous ${label} l'accès de "${u.full_name || u.email}" ?`))) return;
    setUserActionLoadingId(u.id);
    try {
      await callUserAction(action, u.id);
      await loadData();
      notify(u.is_blocked ? "Utilisateur débloqué" : "Accès bloqué");
    } catch (error) {
      console.error("Erreur:", error);
      notify(error.message || "Erreur lors de l'action", { variant: "destructive" });
    } finally {
      setUserActionLoadingId(null);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!(await confirm(`Supprimer définitivement le compte de "${u.full_name || u.email}" ? Cette action est irréversible.`))) return;
    setUserActionLoadingId(u.id);
    try {
      await callUserAction("delete", u.id);
      await loadData();
      notify("Utilisateur supprimé");
    } catch (error) {
      console.error("Erreur:", error);
      notify(error.message || "Erreur lors de la suppression", { variant: "destructive" });
    } finally {
      setUserActionLoadingId(null);
    }
  };

  const openResetPassword = (u) => {
    setResetPasswordUser(u);
    setNewPassword("");
  };

  const closeResetPassword = () => {
    setResetPasswordUser(null);
    setNewPassword("");
  };

  const handleResetPassword = async () => {
    if (newPassword.length < 6) {
      notify("Le mot de passe doit contenir au moins 6 caractères");
      return;
    }
    setResettingPassword(true);
    try {
      await callUserAction("reset-password", resetPasswordUser.id, { new_password: newPassword });
      notify("Mot de passe réinitialisé");
      closeResetPassword();
    } catch (error) {
      console.error("Erreur:", error);
      notify(error.message || "Erreur lors de la réinitialisation", { variant: "destructive" });
    } finally {
      setResettingPassword(false);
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
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <ShieldCheck className="w-5 h-5 text-[var(--brand-primary)] flex-shrink-0" />
                  {editingRoleId === role.id ? (
                    <>
                      <Input
                        value={editingRoleName}
                        onChange={(e) => setEditingRoleName(e.target.value)}
                        className="h-8 max-w-xs"
                        autoFocus
                      />
                      <Button size="icon" variant="ghost" onClick={() => saveRoleName(role)} disabled={savingRoleName} className="text-emerald-600 hover:text-emerald-700">
                        <Check className="w-4 h-4" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={cancelEditRoleName} disabled={savingRoleName} className="text-slate-400 hover:text-slate-600">
                        <X className="w-4 h-4" />
                      </Button>
                    </>
                  ) : (
                    <>
                      {!role.is_owner_role ? (
                        <button
                          type="button"
                          onClick={() => toggleRoleExpanded(role.id)}
                          className="flex items-center gap-1 text-left"
                        >
                          {expandedRoleIds[role.id] ? (
                            <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          )}
                          <h3 className="font-semibold text-slate-800">{role.name}</h3>
                        </button>
                      ) : (
                        <h3 className="font-semibold text-slate-800">{role.name}</h3>
                      )}
                      {role.is_owner_role && (
                        <Badge className="bg-emerald-100 text-emerald-700">Accès complet</Badge>
                      )}
                      {!role.is_owner_role && (
                        <Button size="icon" variant="ghost" onClick={() => startEditRoleName(role)} className="text-slate-400 hover:text-slate-600">
                          <Pencil className="w-4 h-4" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
                {!role.is_owner_role && editingRoleId !== role.id && (
                  <Button variant="ghost" size="icon" onClick={() => deleteRole(role)} className="text-red-500 hover:text-red-700">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
              </div>

              {role.is_owner_role ? (
                <p className="text-sm text-slate-500">Ce rôle a accès à tous les modules, sans restriction.</p>
              ) : !expandedRoleIds[role.id] ? (
                <p className="text-sm text-slate-400 italic">Cliquez sur le nom du rôle pour afficher/masquer les droits.</p>
              ) : (
                <>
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

                <div className="mt-6 pt-6 border-t border-slate-100">
                  <label className="flex items-center gap-2 cursor-pointer mb-3">
                    <Checkbox
                      checked={role.restrict_to_classes}
                      onCheckedChange={(value) => toggleRestrictToClasses(role, !!value)}
                    />
                    <span className="text-sm font-medium text-slate-700">Limiter ce rôle à certaines classes</span>
                  </label>

                  {role.restrict_to_classes && (
                    <div className="bg-slate-50 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Label className="text-xs text-slate-500 whitespace-nowrap">Pour l'année</Label>
                        <Select
                          value={getRoleClassYear(role.id)}
                          onValueChange={(v) => setRoleClassYear(prev => ({ ...prev, [role.id]: v }))}
                        >
                          <SelectTrigger className="h-8 w-40 text-sm">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {availableYears.map(y => (
                              <SelectItem key={y} value={y}>{y}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <p className="text-xs text-slate-500 mb-3">
                        Les classes cochées ici ne s'appliquent qu'à l'année sélectionnée — à refaire pour chaque nouvelle année scolaire.
                      </p>
                      {classes.length === 0 ? (
                        <p className="text-sm text-slate-400 italic">Aucune classe créée pour le moment.</p>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {classes.map(c => {
                            const year = getRoleClassYear(role.id);
                            const checked = role.role_classes.some(rc => rc.class_id === c.id && rc.school_year === year);
                            return (
                              <label key={c.id} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={(value) => toggleRoleClass(role, c.id, !!value)}
                                />
                                {c.name}
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                </>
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
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Statut</th>
                  <th className="px-6 py-3 text-right text-sm font-semibold text-slate-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => {
                  const isSelf = u.id === currentUser?.id;
                  const canEditUsers = can("users", "edit");
                  const canDeleteUsers = can("users", "delete");
                  const isLoadingRow = userActionLoadingId === u.id;
                  return (
                    <tr key={u.id} className="border-b border-slate-100">
                      <td className="px-6 py-3 text-slate-800">{u.full_name || "-"}</td>
                      <td className="px-6 py-3 text-slate-600">{u.email}</td>
                      <td className="px-6 py-3">
                        {canEditUsers && !isSelf ? (
                          <Select value={u.role_id || ""} onValueChange={(v) => handleChangeRole(u, v)} disabled={isLoadingRow}>
                            <SelectTrigger className="h-8 w-40">
                              <SelectValue placeholder="Rôle" />
                            </SelectTrigger>
                            <SelectContent>
                              {roles.map(role => (
                                <SelectItem key={role.id} value={role.id}>{role.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="outline">{u.roles?.name || "-"}</Badge>
                        )}
                      </td>
                      <td className="px-6 py-3">
                        {u.is_blocked ? (
                          <Badge className="bg-red-100 text-red-700">Bloqué</Badge>
                        ) : (
                          <Badge className="bg-emerald-100 text-emerald-700">Actif</Badge>
                        )}
                      </td>
                      <td className="px-6 py-3">
                        {!isSelf && (canEditUsers || canDeleteUsers) && (
                          <div className="flex justify-end gap-1">
                            {canEditUsers && (
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => openResetPassword(u)}
                                disabled={isLoadingRow}
                                title="Réinitialiser le mot de passe"
                                className="text-slate-500 hover:text-slate-700"
                              >
                                <KeyRound className="w-4 h-4" />
                              </Button>
                            )}
                            {canEditUsers && (
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleToggleBlock(u)}
                                disabled={isLoadingRow}
                                title={u.is_blocked ? "Débloquer" : "Bloquer temporairement"}
                                className="text-amber-600 hover:text-amber-700"
                              >
                                {u.is_blocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                              </Button>
                            )}
                            {canDeleteUsers && (
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleDeleteUser(u)}
                                disabled={isLoadingRow}
                                title="Supprimer"
                                className="text-red-500 hover:text-red-700"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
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

      <Dialog open={!!resetPasswordUser} onOpenChange={(open) => { if (!open) closeResetPassword(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="w-5 h-5" />
              Réinitialiser le mot de passe
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Nouveau mot de passe pour {resetPasswordUser?.full_name || resetPasswordUser?.email}. Communiquez-le-lui en lieu sûr.
          </p>
          <div>
            <Label>Nouveau mot de passe</Label>
            <Input
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Au moins 6 caractères"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeResetPassword} disabled={resettingPassword}>
              Annuler
            </Button>
            <Button onClick={handleResetPassword} disabled={resettingPassword}>
              {resettingPassword ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Réinitialiser
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
