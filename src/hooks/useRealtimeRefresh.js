import { useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';

// Rafraîchit les données affichées quand un autre poste du réseau local
// ajoute/modifie/supprime une ligne sur une des tables écoutées — sans ce
// hook, un changement fait par un collègue n'apparaît qu'au rechargement
// manuel de la page. Le filtre school_id évite de recevoir les changements
// des autres écoles (le canal temps réel n'applique pas RLS par défaut).
export function useRealtimeRefresh(tables, schoolId, onChange) {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  const tablesKey = tables.join(',');

  useEffect(() => {
    if (!schoolId || !tablesKey) return;

    const channel = supabase.channel(`realtime-${tablesKey}-${schoolId}`);
    tablesKey.split(',').forEach(table => {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `school_id=eq.${schoolId}` },
        () => onChangeRef.current()
      );
    });
    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tablesKey, schoolId]);
}
