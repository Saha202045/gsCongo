import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from "@/lib/supabase";

const AuthContext = createContext({});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

// Charge le profil (école + rôle + permissions) d'un utilisateur. Lève en cas
// d'échec réel ; les abandons de requête (StrictMode, changement rapide de
// session) sont filtrés par l'appelant, pas ici.
async function fetchProfile(userId) {
  if (!userId) return { profile: null, permissions: {} };

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, school_id, roles(id, name, is_owner_role, role_permissions(resource, can_view, can_create, can_edit, can_delete))')
    .eq('id', userId)
    .single();

  if (error) throw error;

  const permissionsMap = {};
  for (const perm of data.roles?.role_permissions || []) {
    permissionsMap[perm.resource] = {
      view: perm.can_view,
      create: perm.can_create,
      edit: perm.can_edit,
      delete: perm.can_delete
    };
  }

  return { profile: data, permissions: permissionsMap };
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [permissions, setPermissions] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // En développement, StrictMode monte ce composant deux fois : le premier
    // passage est jeté avant que sa requête n'ait fini, ce qui l'annule
    // ("AbortError: signal is aborted"). `ignore` évite d'agir sur ce
    // résultat périmé, et de le logguer comme une vraie erreur.
    let ignore = false;

    const applySession = async (session) => {
      setUser(session?.user ?? null);
      try {
        const result = await fetchProfile(session?.user?.id);
        if (ignore) return;
        setProfile(result.profile);
        setPermissions(result.permissions);
      } catch (error) {
        if (ignore || error.name === 'AbortError') return;
        console.error('Erreur chargement profil:', error);
        setProfile(null);
        setPermissions({});
      } finally {
        if (!ignore) setLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!ignore) applySession(session);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!ignore) applySession(session);
    });

    return () => {
      ignore = true;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  const signIn = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });
    if (error) throw error;
    return data;
  };

  const signUp = async (email, password, metadata) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: metadata
      }
    });
    if (error) throw error;
    return data;
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setUser(null);
    setProfile(null);
    setPermissions({});
  };

  // Un rôle "Admin" (is_owner_role) a toujours tous les droits, même si la
  // table role_permissions n'a pas encore été modifiée pour ce rôle.
  const can = (resource, action) => {
    if (profile?.roles?.is_owner_role) return true;
    return !!permissions[resource]?.[action];
  };

  const value = {
    user,
    profile,
    role: profile?.roles || null,
    isAdmin: !!profile?.roles?.is_owner_role,
    schoolId: profile?.school_id || null,
    loading,
    can,
    signIn,
    signUp,
    signOut
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
