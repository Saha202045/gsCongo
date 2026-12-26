import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ClassForm from "@/components/classes/ClassForm";
import { BookOpen, Users, Edit, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { notify } from "@/lib/notify";

export default function Classes() {
  const { can, schoolId } = useAuth();
  const { selectedYear } = useSchoolYear();
  const [showForm, setShowForm] = useState(false);
  const [selectedClass, setSelectedClass] = useState(null);
  const [deleteClass, setDeleteClass] = useState(null);
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [selectedYear]); // ✅ Recharger les effectifs quand l'année scolaire change

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [classesRes, studentsRes, teachersRes] = await Promise.all([
        supabase.from('classes').select('*').order('name'),
        // ✅ Seuls les élèves inscrits pour l'année scolaire active comptent dans les effectifs de la classe
        supabase.from('students').select('*').eq('school_year', selectedYear),
        supabase.from('teachers').select('*')
      ]);

      setClasses(classesRes.data || []);
      setStudents(studentsRes.data || []);
      setTeachers(teachersRes.data || []);
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useRealtimeRefresh(['classes', 'students', 'teachers'], schoolId, loadData);

  const handleDelete = async () => {
    try {
      const { error } = await supabase
        .from('classes')
        .delete()
        .eq('id', deleteClass.id);

      if (error) throw error;

      loadData();
      setDeleteClass(null);
    } catch (error) {
      console.error('Erreur:', error);
      notify('Erreur lors de la suppression', { variant: 'destructive' });
    }
  };

  const getStudentCount = (classId) => students.filter(s => s.class_id === classId).length;
  
  const getTeacherName = (teacherId) => {
    if (!teacherId) return null;
    const teacher = teachers.find(t => t.id === teacherId);
    return teacher ? `${teacher.first_name} ${teacher.last_name}` : null;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-lg text-slate-600">Chargement...</div>
      </div>
    );
  }

  if (!isLoading && classes.length === 0) {
    return (
      <div>
        <PageHeader title="Classes" subtitle="Organisez les classes et les niveaux de votre établissement" />
        <EmptyState
          icon={BookOpen}
          title="Aucune classe créée"
          description="Créez votre première classe pour organiser vos élèves par niveau."
          action={can('classes', 'create') ? () => setShowForm(true) : undefined}
          actionLabel="Créer une classe"
        />
        <ClassForm
          open={showForm}
          onClose={() => { setShowForm(false); setSelectedClass(null); }}
          classData={selectedClass}
          onSave={loadData}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Classes"
        subtitle={`${classes.length} classe${classes.length > 1 ? "s" : ""}`}
        action={can('classes', 'create') ? () => setShowForm(true) : undefined}
        actionLabel="Nouvelle classe"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {classes.map((cls) => {
          const studentCount = getStudentCount(cls.id);
          const teacherName = getTeacherName(cls.main_teacher_id);
          const percentage = cls.capacity ? (studentCount / cls.capacity) * 100 : 0;

          return (
            <div
              key={cls.id}
              className="bg-white rounded-2xl border border-slate-100 p-6 hover:shadow-lg transition-shadow"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center">
                  <BookOpen className="w-6 h-6 text-white" />
                </div>
                <div className="flex gap-1">
                  {can('classes', 'edit') && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => { setSelectedClass(cls); setShowForm(true); }}
                    >
                      <Edit className="w-4 h-4 text-slate-500" />
                    </Button>
                  )}
                  {can('classes', 'delete') && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteClass(cls)}
                    >
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </Button>
                  )}
                </div>
              </div>

              <h3 className="text-xl font-bold text-slate-800 mb-1">{cls.name}</h3>
              {cls.level && <Badge variant="secondary" className="mb-4">{cls.level}</Badge>}

              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-400" />
                  <span className="text-slate-600">{studentCount} / {cls.capacity || "∞"} élèves</span>
                </div>
                {cls.capacity && (
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)] rounded-full"
                      style={{ width: `${Math.min(percentage, 100)}%` }}
                    />
                  </div>
                )}
                {teacherName && (
                  <p className="text-slate-500">Prof. principal: <span className="text-slate-700 font-medium">{teacherName}</span></p>
                )}
                {cls.tuition_fee && (
                  <p className="text-slate-500">Scolarité: <span className="text-emerald-600 font-semibold">{cls.tuition_fee.toLocaleString()} FCFA</span></p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <ClassForm
        open={showForm}
        onClose={() => { setShowForm(false); setSelectedClass(null); }}
        classData={selectedClass}
        onSave={loadData}
      />

      <AlertDialog open={!!deleteClass} onOpenChange={() => setDeleteClass(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette classe ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. La classe "{deleteClass?.name}" sera définitivement supprimée.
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