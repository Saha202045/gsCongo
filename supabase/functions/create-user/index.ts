// Edge Function : crée un compte utilisateur pour un employé de l'école de
// l'admin appelant (ex: comptable, enseignant), avec un rôle donné.
//
// Nécessaire car créer un compte pour QUELQU'UN D'AUTRE (pas soi-même) exige
// l'API admin de Supabase Auth, qui elle-même exige la clé service_role —
// une clé qui ne doit JAMAIS être envoyée au client. Elle n'existe qu'ici,
// comme secret de cette fonction (configuré automatiquement par Supabase :
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont déjà disponibles en
// variables d'environnement pour toute Edge Function, pas besoin de les
// définir à la main).
//
// Déploiement (Dashboard Supabase, pas de CLI nécessaire) :
//   Edge Functions > Create a new function > nom "create-user" > coller ce
//   fichier tel quel.

import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Non authentifié" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

    // Client "appelant" : respecte RLS, sert uniquement à vérifier qui appelle et ses droits.
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) {
      return new Response(JSON.stringify({ error: "Session invalide" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: callerProfile, error: profileError } = await callerClient
      .from("profiles")
      .select("school_id, roles(is_owner_role, role_permissions(resource, can_create))")
      .eq("id", caller.id)
      .single();

    if (profileError || !callerProfile) {
      return new Response(JSON.stringify({ error: "Profil introuvable" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const canCreateUsers =
      callerProfile.roles?.is_owner_role ||
      callerProfile.roles?.role_permissions?.some(
        (p) => p.resource === "users" && p.can_create
      );

    if (!canCreateUsers) {
      return new Response(JSON.stringify({ error: "Droits insuffisants pour créer un utilisateur" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { email, password, full_name, role_id } = await req.json();
    if (!email || !password || !role_id) {
      return new Response(JSON.stringify({ error: "email, password et role_id sont obligatoires" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Client admin (service_role) : seul capable de créer un compte pour quelqu'un d'autre.
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Le rôle choisi doit appartenir à la même école que l'admin appelant
    // (sinon on pourrait rattacher un nouvel utilisateur à l'école de quelqu'un d'autre).
    const { data: targetRole, error: roleError } = await adminClient
      .from("roles")
      .select("id, school_id")
      .eq("id", role_id)
      .eq("school_id", callerProfile.school_id)
      .single();

    if (roleError || !targetRole) {
      return new Response(JSON.stringify({ error: "Rôle invalide pour cette école" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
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

    if (createError) {
      return new Response(JSON.stringify({ error: createError.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ user: created.user }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message || "Erreur inconnue" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
