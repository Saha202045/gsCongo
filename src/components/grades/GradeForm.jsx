import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, Award } from "lucide-react";
import { notify } from "@/lib/notify";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

const gradeTypes = ["Devoir", "Examen", "Interrogation", "Participation"];
const trimesters = ["Trimestre 1", "Trimestre 2", "Trimestre 3"];

export default function GradeForm({ open, onClose, grade, onSave }) {
  const { selectedYear } = useSchoolYear();
  
  const [formData, setFormData] = useState({
    class_id: "",      // ✅ Classe en premier
    student_id: "",    // ✅ Ensuite l'élève
    subject_id: "",    // ✅ Puis la matière
    grade: "",
    grade_type: "",
    trimester: "",
    school_year: selectedYear,
    date: new Date().toISOString().split('T')[0],
    comment: ""
  });
  
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [allStudents, setAllStudents] = useState([]); // ✅ Tous les élèves
  const [allSubjects, setAllSubjects] = useState([]); // ✅ Toutes les matières
  const [classes, setClasses] = useState([]);
  
  const [filteredStudents, setFilteredStudents] = useState([]); // ✅ Élèves filtrés par classe
  const [filteredSubjects, setFilteredSubjects] = useState([]); // ✅ Matières filtrées par classe

  useEffect(() => {
    if (open) {
      loadData();
    }
  }, [open, selectedYear]);

  useEffect(() => {
    if (grade) {
      setFormData({
        class_id: grade.class_id || "",
        student_id: grade.student_id || "",
        subject_id: grade.subject_id || "",
        grade: grade.grade || "",
        grade_type: grade.grade_type || "",
        trimester: grade.trimester || "",
        school_year: grade.school_year || selectedYear,
        date: grade.date || new Date().toISOString().split('T')[0],
        comment: grade.comment || ""
      });
    } else {
      setFormData({
        class_id: "",
        student_id: "",
        subject_id: "",
        grade: "",
        grade_type: "",
        trimester: "",
        school_year: selectedYear,
        date: new Date().toISOString().split('T')[0],
        comment: ""
      });
    }
    setErrors({});
  }, [grade, open, selectedYear]);

  // ✅ Filtrer les élèves et matières quand la classe change
  useEffect(() => {
    if (formData.class_id) {
      // Filtrer les élèves de cette classe
      const studentsInClass = allStudents.filter(s => s.class_id === formData.class_id);
      setFilteredStudents(studentsInClass);
      
      // Filtrer les matières de cette classe
      const subjectsInClass = allSubjects.filter(s => 
        s.class_id === formData.class_id && 
        s.school_year === selectedYear
      );
      setFilteredSubjects(subjectsInClass);
      
      // Réinitialiser l'élève et la matière si changement de classe
      if (formData.student_id && !studentsInClass.find(s => s.id === formData.student_id)) {
        setFormData(prev => ({ ...prev, student_id: "", subject_id: "" }));
      }
    } else {
      setFilteredStudents([]);
      setFilteredSubjects([]);
    }
  }, [formData.class_id, allStudents, allSubjects, selectedYear]);

  const loadData = async () => {
    const [studentsRes, classSubjectsRes, catalogRes, classesRes] = await Promise.all([
      // Tous les élèves actifs de l'année
      supabase
        .from('students')
        .select('*')
        .eq('school_year', selectedYear)
        .eq('status', 'Actif')
        .order('last_name'),

      // Matières affectées aux classes pour l'année active
      supabase
        .from('class_subjects')
        .select('*')
        .eq('school_year', selectedYear),

      // Catalogue des matières (noms/codes)
      supabase
        .from('subjects')
        .select('*'),

      // Toutes les classes
      supabase
        .from('classes')
        .select('*')
        .order('name')
    ]);

    const catalog = catalogRes.data || [];
    // ✅ Une matière du catalogue affectée à une classe, avec son coefficient/enseignant pour l'année
    const mergedSubjects = (classSubjectsRes.data || []).map(cs => {
      const catalogSubject = catalog.find(s => s.id === cs.subject_id);
      return {
        id: cs.subject_id,
        name: catalogSubject?.name || "Matière supprimée",
        code: catalogSubject?.code,
        coefficient: cs.coefficient,
        teacher_id: cs.teacher_id,
        class_id: cs.class_id,
        school_year: cs.school_year
      };
    });

    setAllStudents(studentsRes.data || []);
    setAllSubjects(mergedSubjects);
    setClasses(classesRes.data || []);
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.class_id) newErrors.class_id = "La classe est obligatoire";
    if (!formData.student_id) newErrors.student_id = "L'élève est obligatoire";
    if (!formData.subject_id) newErrors.subject_id = "La matière est obligatoire";
    if (formData.grade === "" || formData.grade === null) {
      newErrors.grade = "La note est obligatoire";
    } else {
      const gradeValue = parseFloat(formData.grade);
      if (isNaN(gradeValue) || gradeValue < 0 || gradeValue > 20) newErrors.grade = "La note doit être entre 0 et 20";
    }
    if (!formData.grade_type) newErrors.grade_type = "Le type est obligatoire";
    if (!formData.trimester) newErrors.trimester = "Le trimestre est obligatoire";
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = validate();
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      notify('Veuillez remplir les champs obligatoires', { variant: 'destructive' });
      return;
    }
    setErrors({});
    setLoading(true);

    try {
      const dataToSave = {
        student_id: formData.student_id,
        subject_id: formData.subject_id,
        class_id: formData.class_id,
        grade: parseFloat(formData.grade),
        grade_type: formData.grade_type,
        trimester: formData.trimester,
        school_year: formData.school_year,
        date: formData.date || null,
        comment: formData.comment || null
      };

      if (grade?.id) {
        const { error } = await supabase
          .from('grades')
          .update(dataToSave)
          .eq('id', grade.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('grades')
          .insert([dataToSave]);

        if (error) throw error;
      }

      onSave();
      onClose();
    } catch (error) {
      console.error('Erreur:', error);
      notify('Erreur lors de l\'enregistrement: ' + error.message, { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Award className="w-5 h-5" />
            {grade ? "Modifier la note" : "Nouvelle note"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Année scolaire - GRISÉE */}
          <div className="p-4 bg-gradient-to-r from-blue-50 to-blue-100 rounded-lg border-2 border-blue-200">
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-blue-600" />
              <div className="flex-1">
                <Label className="text-blue-900 font-semibold">Année scolaire</Label>
                <Input
                  value={formData.school_year}
                  disabled
                  className="mt-1 bg-white border-blue-300 text-blue-900 font-semibold cursor-not-allowed"
                />
              </div>
            </div>
            <p className="text-xs text-blue-700 mt-2">
              {grade ? "L'année scolaire ne peut pas être modifiée" : "La note sera enregistrée pour l'année scolaire active"}
            </p>
          </div>

          {/* ✅ 1. CLASSE EN PREMIER */}
          <div>
            <Label>1. Classe *</Label>
            <Select
              value={formData.class_id}
              onValueChange={(value) => setFormData({ ...formData, class_id: value, student_id: "", subject_id: "" })}
            >
              <SelectTrigger className={cn("border-2 border-[var(--brand-primary)]", errors.class_id && "border-red-500 focus:ring-red-500")}>
                <SelectValue placeholder="Sélectionnez d'abord une classe" />
              </SelectTrigger>
              <SelectContent>
                {classes.length === 0 ? (
                  <div className="p-4 text-sm text-slate-500">
                    Aucune classe disponible
                  </div>
                ) : (
                  classes.map(cls => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.name} - {cls.level}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            {errors.class_id ? (
              <FieldError message={errors.class_id} />
            ) : (
              <p className="text-xs text-slate-500 mt-1">
                Commencez par sélectionner la classe
              </p>
            )}
          </div>

          {/* ✅ 2. ÉLÈVE (filtré par classe) */}
          <div>
            <Label>2. Élève *</Label>
            <Select
              value={formData.student_id}
              onValueChange={(value) => setFormData({ ...formData, student_id: value })}
              disabled={!formData.class_id}
            >
              <SelectTrigger className={cn(errors.student_id && "border-red-500 focus:ring-red-500")}>
                <SelectValue placeholder={formData.class_id ? "Sélectionner un élève" : "Sélectionnez d'abord une classe"} />
              </SelectTrigger>
              <SelectContent>
                {!formData.class_id ? (
                  <div className="p-4 text-sm text-slate-500">
                    Veuillez d'abord sélectionner une classe
                  </div>
                ) : filteredStudents.length === 0 ? (
                  <div className="p-4 text-sm text-slate-500">
                    Aucun élève actif dans cette classe pour {selectedYear}. Vérifiez que l'élève est bien inscrit pour cette année scolaire et que son statut est "Actif".
                  </div>
                ) : (
                  filteredStudents.map(student => (
                    <SelectItem key={student.id} value={student.id}>
                      {student.first_name} {student.last_name}
                      {student.matricule && ` (${student.matricule})`}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <FieldError message={errors.student_id} />
            {formData.class_id && !errors.student_id && (
              <p className="text-xs text-slate-500 mt-1">
                {filteredStudents.length} élève(s) dans cette classe
              </p>
            )}
          </div>

          {/* ✅ 3. MATIÈRE (filtrée par classe) */}
          <div>
            <Label>3. Matière *</Label>
            <Select
              value={formData.subject_id}
              onValueChange={(value) => setFormData({ ...formData, subject_id: value })}
              disabled={!formData.class_id}
            >
              <SelectTrigger className={cn(errors.subject_id && "border-red-500 focus:ring-red-500")}>
                <SelectValue placeholder={formData.class_id ? "Sélectionner une matière" : "Sélectionnez d'abord une classe"} />
              </SelectTrigger>
              <SelectContent>
                {!formData.class_id ? (
                  <div className="p-4 text-sm text-slate-500">
                    Veuillez d'abord sélectionner une classe
                  </div>
                ) : filteredSubjects.length === 0 ? (
                  <div className="p-4 text-sm text-slate-500">
                    Aucune matière configurée pour cette classe
                  </div>
                ) : (
                  filteredSubjects.map(subject => (
                    <SelectItem key={subject.id} value={subject.id}>
                      {subject.name}
                      {subject.code && ` (${subject.code})`}
                      {subject.coefficient && ` - Coef. ${subject.coefficient}`}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <FieldError message={errors.subject_id} />
            {formData.class_id && !errors.subject_id && (
              <p className="text-xs text-slate-500 mt-1">
                {filteredSubjects.length} matière(s) dans cette classe
              </p>
            )}
          </div>

          {/* Note, Type et Trimestre */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label>Note /20 *</Label>
              <Input
                type="number"
                step="0.25"
                min="0"
                max="20"
                value={formData.grade}
                onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                placeholder="15.5"
                className={cn(errors.grade && "border-red-500 focus-visible:ring-red-500")}
              />
              {errors.grade ? (
                <FieldError message={errors.grade} />
              ) : (
                <p className="text-xs text-slate-500 mt-1">
                  Entre 0 et 20
                </p>
              )}
            </div>

            <div>
              <Label>Type *</Label>
              <Select
                value={formData.grade_type}
                onValueChange={(value) => setFormData({ ...formData, grade_type: value })}
              >
                <SelectTrigger className={cn(errors.grade_type && "border-red-500 focus:ring-red-500")}>
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  {gradeTypes.map(type => (
                    <SelectItem key={type} value={type}>{type}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError message={errors.grade_type} />
            </div>

            <div>
              <Label>Trimestre *</Label>
              <Select
                value={formData.trimester}
                onValueChange={(value) => setFormData({ ...formData, trimester: value })}
              >
                <SelectTrigger className={cn(errors.trimester && "border-red-500 focus:ring-red-500")}>
                  <SelectValue placeholder="Trimestre" />
                </SelectTrigger>
                <SelectContent>
                  {trimesters.map(tri => (
                    <SelectItem key={tri} value={tri}>{tri}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError message={errors.trimester} />
            </div>
          </div>

          {/* Date */}
          <div>
            <Label>Date de l'évaluation</Label>
            <Input
              type="date"
              value={formData.date}
              onChange={(e) => setFormData({ ...formData, date: e.target.value })}
            />
            <p className="text-xs text-slate-500 mt-1">
              Date à laquelle l'évaluation a eu lieu
            </p>
          </div>

          {/* Commentaire */}
          <div>
            <Label>Commentaire</Label>
            <textarea
              className="w-full border rounded-md p-2 min-h-[80px]"
              value={formData.comment}
              onChange={(e) => setFormData({ ...formData, comment: e.target.value })}
              placeholder="Commentaire sur la performance de l'élève..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button 
              type="submit" 
              disabled={loading}
              className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]"
            >
              {loading ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
