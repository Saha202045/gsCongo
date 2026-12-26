import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from '@/contexts/AuthContext';
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import SubjectForm from "@/components/subjects/SubjectForm";
import { BookMarked, Clock, Edit, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { notify } from "@/lib/notify";

export default function Subjects() {
  const { can, schoolId } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [deleteSubject, setDeleteSubject] = useState(null);
  const [deleteBlockedClasses, setDeleteBlockedClasses] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [subjectsRes, classesRes, teachersRes] = await Promise.all([
        supabase.from('subjects').select('*').order('name'),
        supabase.from('classes').select('*').order('name'),
        supabase.from('teachers').select('*')
      ]);

      setSubjects(subjectsRes.data || []);
      setClasses(classesRes.data || []);
      setTeachers(teachersRes.data || []);
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useRealtimeRefresh(['subjects', 'classes', 'teachers'], schoolId, loadData);

  const requestDelete = async (subject) => {
    const { data: usages } = await supabase
      .from('class_subjects')
      .select('*')
      .eq('subject_id', subject.id);

    // ✅ Bloquer aussi si un enseignant a déclaré cette matière comme spécialité
    const teachersUsingIt = teachers.filter(
      t => Array.isArray(t.subjects) && t.subjects.includes(subject.id)
    );

    if ((usages && usages.length > 0) || teachersUsingIt.length > 0) {
      const classNames = [...new Set((usages || []).map(u => {
        const cls = classes.find(c => c.id === u.class_id);
        return cls ? cls.name : "classe inconnue";
      }))];
      const teacherNames = teachersUsingIt.map(t => `${t.first_name} ${t.last_name}`);
      setDeleteBlockedClasses({ classNames, teacherNames });
      return;
    }

    setDeleteSubject(subject);
  };

  const handleDelete = async () => {
    try {
      const { error } = await supabase
        .from('subjects')
        .delete()
        .eq('id', deleteSubject.id);

      if (error) throw error;

      loadData();
      setDeleteSubject(null);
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

  if (!isLoading && subjects.length === 0) {
    return (
      <div>
        <PageHeader title="Matières" subtitle="Le catalogue des matières enseignées dans votre établissement" />
        <EmptyState
          icon={BookMarked}
          title="Aucune matière créée"
          description="Créez vos matières une bonne fois pour toutes, puis affectez-les à vos classes avec un coefficient et un enseignant."
          action={can('subjects', 'create') ? () => setShowForm(true) : undefined}
          actionLabel="Créer une matière"
        />
        <SubjectForm
          open={showForm}
          onClose={() => { setShowForm(false); setSelectedSubject(null); }}
          subject={selectedSubject}
          onSave={loadData}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Matières"
        subtitle={`${subjects.length} matière${subjects.length > 1 ? "s" : ""}`}
        action={can('subjects', 'create') ? () => setShowForm(true) : undefined}
        actionLabel="Nouvelle matière"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {subjects.map((subject) => (
          <div
            key={subject.id}
            className="bg-white rounded-2xl border border-slate-100 p-6 hover:shadow-lg transition-shadow"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center">
                <BookMarked className="w-6 h-6 text-white" />
              </div>
              <div className="flex gap-1">
                {can('subjects', 'edit') && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => { setSelectedSubject(subject); setShowForm(true); }}
                  >
                    <Edit className="w-4 h-4 text-slate-500" />
                  </Button>
                )}
                {can('subjects', 'delete') && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => requestDelete(subject)}
                  >
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </Button>
                )}
              </div>
            </div>

            <h3 className="text-xl font-bold text-slate-800 mb-1">{subject.name}</h3>
            {subject.code && <Badge variant="secondary" className="mb-4">{subject.code}</Badge>}

            {subject.hours_per_week && (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Clock className="w-4 h-4 text-slate-400" />
                <span>{subject.hours_per_week}h / semaine</span>
              </div>
            )}
          </div>
        ))}
      </div>

      <SubjectForm
        open={showForm}
        onClose={() => { setShowForm(false); setSelectedSubject(null); }}
        subject={selectedSubject}
        onSave={loadData}
      />

      <AlertDialog open={!!deleteSubject} onOpenChange={() => setDeleteSubject(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette matière ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. La matière "{deleteSubject?.name}" sera définitivement supprimée du catalogue.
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

      <AlertDialog open={!!deleteBlockedClasses} onOpenChange={() => setDeleteBlockedClasses(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Impossible de supprimer cette matière</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-1">
                {deleteBlockedClasses?.classNames.length > 0 && (
                  <p>
                    Encore affectée à {deleteBlockedClasses.classNames.length > 1 ? "ces classes" : "cette classe"} : {deleteBlockedClasses.classNames.join(", ")}.
                    Retirez-la d'abord de {deleteBlockedClasses.classNames.length > 1 ? "ces classes" : "cette classe"} (onglet "Matières" du formulaire de classe).
                  </p>
                )}
                {deleteBlockedClasses?.teacherNames.length > 0 && (
                  <p>
                    Encore déclarée comme spécialité par {deleteBlockedClasses.teacherNames.length > 1 ? "ces enseignants" : "cet enseignant"} : {deleteBlockedClasses.teacherNames.join(", ")}.
                    Décochez-la d'abord dans leur fiche.
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setDeleteBlockedClasses(null)}>
              Compris
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
