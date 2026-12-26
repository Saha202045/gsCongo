import React, { useState, useEffect } from "react";
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from "@/lib/supabase";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import PageHeader from "@/components/common/PageHeader";
import TeacherForm from "@/components/teachers/TeacherForm";
import { Users, Mail, Phone, Edit, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { notify } from "@/lib/notify";

const statusColors = {
  Actif: "bg-emerald-100 text-emerald-700",
  Inactif: "bg-slate-100 text-slate-700",
  Congé: "bg-amber-100 text-amber-700"
};

export default function Teachers() {
  const { can, schoolId } = useAuth();
  const [teachers, setTeachers] = useState([]);
  const [catalogSubjects, setCatalogSubjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [deleteTeacher, setDeleteTeacher] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [teachersRes, subjectsRes] = await Promise.all([
        supabase.from('teachers').select('*').order('last_name'),
        supabase.from('subjects').select('*')
      ]);

      setTeachers(teachersRes.data || []);
      setCatalogSubjects(subjectsRes.data || []);
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useRealtimeRefresh(['teachers', 'subjects'], schoolId, loadData);

  // ✅ Résout les ids stockés dans teacher.subjects en noms du catalogue (ignore les références obsolètes)
  const getTeacherSubjectNames = (teacher) => {
    if (!Array.isArray(teacher.subjects) || teacher.subjects.length === 0) return "-";
    const names = teacher.subjects
      .map(id => catalogSubjects.find(s => s.id === id)?.name)
      .filter(Boolean);
    return names.length > 0 ? names.join(", ") : "-";
  };

  const handleDelete = async () => {
    try {
      const { error } = await supabase
        .from('teachers')
        .delete()
        .eq('id', deleteTeacher.id);

      if (error) throw error;

      loadData();
      setDeleteTeacher(null);
    } catch (error) {
      console.error('Erreur:', error);
      notify('Erreur lors de la suppression', { variant: 'destructive' });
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
        title="Enseignants"
        subtitle={`${teachers.length} enseignant${teachers.length > 1 ? "s" : ""} actif${teachers.length > 1 ? "s" : ""}`}
        action={can('teachers', 'create') ? () => setShowForm(true) : undefined}
        actionLabel="Ajouter un enseignant"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {teachers.map((teacher) => (
          <div key={teacher.id} className="bg-white rounded-2xl border border-slate-100 p-6 hover:shadow-lg transition-shadow">
            <div className="flex items-start gap-4">
              {teacher.photo_url ? (
                <img 
                  src={teacher.photo_url} 
                  alt="" 
                  className="w-16 h-16 rounded-full object-cover flex-shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center text-white font-bold text-xl flex-shrink-0">
                  {teacher.first_name?.[0]}{teacher.last_name?.[0]}
                </div>
              )}
              
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">{teacher.first_name} {teacher.last_name}</h3>
                    <p className="text-sm text-slate-600">
                      {getTeacherSubjectNames(teacher)}
                    </p>
                  </div>
                  <Badge className={statusColors[teacher.status] || statusColors.Actif}>
                    {teacher.status || 'Actif'}
                  </Badge>
                </div>
                
                <div className="space-y-2 mt-4">
                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <Mail className="w-4 h-4 flex-shrink-0" />
                    <span className="truncate">{teacher.email}</span>
                  </div>
                  {teacher.phone && (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <Phone className="w-4 h-4 flex-shrink-0" />
                      <span>{teacher.phone}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 mt-4 pt-4 border-t border-slate-100">
                  {can('teachers', 'edit') && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => { setSelectedTeacher(teacher); setShowForm(true); }}
                    >
                      <Edit className="w-4 h-4 mr-2" />
                      Modifier
                    </Button>
                  )}
                  {can('teachers', 'delete') && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTeacher(teacher)}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Supprimer
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <TeacherForm
        open={showForm}
        onClose={() => { setShowForm(false); setSelectedTeacher(null); }}
        teacher={selectedTeacher}
        onSave={loadData}
      />

      <AlertDialog open={!!deleteTeacher} onOpenChange={() => setDeleteTeacher(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cet enseignant ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. Toutes les données de {deleteTeacher?.first_name} {deleteTeacher?.last_name} seront supprimées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-500 hover:bg-red-600">
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}