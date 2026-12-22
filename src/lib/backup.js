import { supabase } from "@/lib/supabase";

// Ordre d'insertion : tables "parentes" d'abord, pour que les clés étrangères
// (ex: students.class_id, grades.student_id) résolvent correctement.
export const BACKUP_TABLES = [
  'teachers', 'subjects', 'classes', 'students', 'class_subjects',
  'time_periods', 'holidays', 'grades', 'payments', 'payrolls',
  'class_payment_deadlines', 'timetable_slots', 'timetable_overrides', 'notifications'
];

export async function buildBackup() {
  const tables = {};
  for (const table of BACKUP_TABLES) {
    const { data, error } = await supabase.from(table).select('*');
    if (error) throw new Error(`Erreur lecture ${table}: ${error.message}`);
    tables[table] = data || [];
  }

  return {
    version: 1,
    exported_at: new Date().toISOString(),
    tables
  };
}

export function validateBackup(backup) {
  if (!backup || typeof backup !== 'object') return "Fichier invalide : format non reconnu";
  if (!backup.tables || typeof backup.tables !== 'object') return "Fichier invalide : aucune donnée de sauvegarde trouvée";
  const hasKnownTable = BACKUP_TABLES.some(t => Array.isArray(backup.tables[t]));
  if (!hasKnownTable) return "Ce fichier ne semble pas être une sauvegarde gsCongo";
  return null;
}

// Restauration par fusion (upsert), pas par remplacement total : les lignes de
// la sauvegarde sont réinsérées/mises à jour, mais rien n'est supprimé au
// préalable. Si la restauration échoue en cours de route, les données déjà
// en place restent intactes — contrairement à un "vider puis réinsérer" qui
// laisserait l'école sans données en cas de coupure au milieu du processus.
// school_id est retiré de chaque ligne : la colonne se re-remplit automatiquement
// avec l'école de la personne qui restaure (utile si la sauvegarde provient
// d'une autre installation ou d'une école recréée après incident).
export async function restoreBackup(backup) {
  const results = [];

  for (const table of BACKUP_TABLES) {
    const rows = backup.tables[table];
    if (!Array.isArray(rows) || rows.length === 0) {
      results.push({ table, count: 0, status: 'skipped' });
      continue;
    }

    const sanitizedRows = rows.map(row => {
      const copy = { ...row };
      delete copy.school_id;
      return copy;
    });

    try {
      const { error } = await supabase.from(table).upsert(sanitizedRows, { onConflict: 'id' });
      if (error) throw error;
      results.push({ table, count: sanitizedRows.length, status: 'ok' });
    } catch (error) {
      console.error(`Erreur restauration ${table}:`, error);
      results.push({ table, count: sanitizedRows.length, status: 'error', error: error.message });
    }
  }

  return results;
}
