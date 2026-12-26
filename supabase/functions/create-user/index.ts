// Edge Function : gère tout ce qui touche à un compte utilisateur d'un
// employé de l'école de l'admin appelant — création, suppression, blocage
// temporaire. Regroupé dans une seule fonction (au lieu d'une par action)
// pour éviter d'avoir à déployer/configurer plusieurs fonctions séparément.
//
// Nécessaire car agir sur le compte de QUELQU'UN D'AUTRE (pas soi-même) exige
// l'API admin de Supabase Auth, qui elle-même exige la clé service_role —
// une clé qui ne doit JAMAIS être envoyée au client. Elle n'existe qu'ici,
// comme secret de cette fonction (SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY
// sont déjà disponibles en variables d'environnement pour toute Edge
// Function, pas besoin de les définir à la main).
//
// Corps de requête attendu : { action: 'create' | 'delete' | 'block' | 'unblock' | 'reset-password', ... }
// (action omise = 'create', pour rester compatible avec l'appel existant)
//
// Déploiement (Dashboard Supabase, pas de CLI nécessaire) :
//   Edge Functions > create-user > coller ce fichier tel quel > Deploy.

import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonResponse({ error: "Non authentifié" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

    // Client "appelant" : respecte RLS, sert uniquement à vérifier qui appelle et ses droits.
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) return jsonResponse({ error: "Session invalide" }, 401);

    const { data: callerProfile, error: profileError } = await callerClient
      .from("profiles")
      .select("school_id, roles(is_owner_role, role_permissions(resource, can_create, can_edit, can_delete))")
      .eq("id", caller.id)
      .single();

    if (profileError || !callerProfile) return jsonResponse({ error: "Profil introuvable" }, 403);

    const hasPermission = (action) =>
      callerProfile.roles?.is_owner_role ||
      callerProfile.roles?.role_permissions?.some((p) => p.resource === "users" && p[action]);

    // Client admin (service_role) : seul capable d'agir sur le compte de quelqu'un d'autre.
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json();
    const action = body.action || "create";

    // ------------------------------------------------------------------
    // Suppression / blocage / déblocage / réinitialisation de mot de passe :
    // logique commune de vérification
    // ------------------------------------------------------------------
    if (action === "delete" || action === "block" || action === "unblock" || action === "reset-password") {
      const requiredPermission = action === "delete" ? "can_delete" : "can_edit";
      if (!hasPermission(requiredPermission)) {
        return jsonResponse({ error: "Droits insuffisants pour cette action" }, 403);
      }

      const { user_id } = body;
      if (!user_id) return jsonResponse({ error: "user_id est obligatoire" }, 400);
      if (user_id === caller.id) {
        return jsonResponse({ error: "Vous ne pouvez pas effectuer cette action sur votre propre compte" }, 400);
      }

      const { data: targetProfile, error: targetError } = await adminClient
        .from("profiles")
        .select("school_id, roles(is_owner_role)")
        .eq("id", user_id)
        .single();

      if (targetError || !targetProfile || targetProfile.school_id !== callerProfile.school_id) {
        return jsonResponse({ error: "Utilisateur introuvable pour cette école" }, 400);
      }

      // Empêche de supprimer/bloquer le dernier administrateur restant de l'école
      // (sinon l'école se retrouve sans personne capable de gérer les droits).
      if (targetProfile.roles?.is_owner_role && (action === "delete" || action === "block")) {
        const { count } = await adminClient
          .from("profiles")
          .select("id, roles!inner(is_owner_role)", { count: "exact", head: true })
          .eq("school_id", callerProfile.school_id)
          .eq("roles.is_owner_role", true);

        if ((count || 0) <= 1) {
          return jsonResponse({ error: "Impossible : c'est le dernier administrateur de l'école" }, 400);
        }
      }

      if (action === "delete") {
        const { error } = await adminClient.auth.admin.deleteUser(user_id);
        if (error) return jsonResponse({ error: error.message }, 400);
        return jsonResponse({ success: true });
      }

      if (action === "reset-password") {
        const { new_password } = body;
        if (!new_password || new_password.length < 6) {
          return jsonResponse({ error: "Le nouveau mot de passe doit contenir au moins 6 caractères" }, 400);
        }
        const { error } = await adminClient.auth.admin.updateUserById(user_id, { password: new_password });
        if (error) return jsonResponse({ error: error.message }, 400);
        return jsonResponse({ success: true });
      }

      // block / unblock : banned_until côté Auth (empêche la connexion), miroir
      // is_blocked côté profiles (lisible depuis le client pour l'affichage).
      const { error: banError } = await adminClient.auth.admin.updateUserById(user_id, {
        ban_duration: action === "block" ? "876000h" : "none", // ~100 ans = indéfini, "none" = lève le blocage
      });
      if (banError) return jsonResponse({ error: banError.message }, 400);

      const { error: profileUpdateError } = await adminClient
        .from("profiles")
        .update({ is_blocked: action === "block" })
        .eq("id", user_id);
      if (profileUpdateError) return jsonResponse({ error: profileUpdateError.message }, 400);

      return jsonResponse({ success: true });
    }

    // ------------------------------------------------------------------
    // Création d'un nouveau compte
    // ------------------------------------------------------------------
    if (!hasPermission("can_create")) {
      return jsonResponse({ error: "Droits insuffisants pour créer un utilisateur" }, 403);
    }

    const { email, password, full_name, role_id } = body;
    if (!email || !password || !role_id) {
      return jsonResponse({ error: "email, password et role_id sont obligatoires" }, 400);
    }

    // Le rôle choisi doit appartenir à la même école que l'admin appelant
    // (sinon on pourrait rattacher un nouvel utilisateur à l'école de quelqu'un d'autre).
    const { data: targetRole, error: roleError } = await adminClient
      .from("roles")
      .select("id, school_id")
      .eq("id", role_id)
      .eq("school_id", callerProfile.school_id)
      .single();

    if (roleError || !targetRole) {
      return jsonResponse({ error: "Rôle invalide pour cette école", debug: roleError, role_id, callerSchoolId: callerProfile.school_id }, 400);
    }

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // créé directement par l'admin : pas besoin de confirmation par email
      user_metadata: {
        full_name: full_name || null,
        school_id: callerProfile.school_id,
        role_id,
      },
    });

    if (createError) return jsonResponse({ error: createError.message }, 400);

    return jsonResponse({ user: created.user });
  } catch (error) {
    return jsonResponse({ error: error.message || "Erreur inconnue" }, 500);
  }
});
