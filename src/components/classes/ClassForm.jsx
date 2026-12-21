import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/database";
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BookOpen, Plus, Trash2, BookMarked } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/contexts/ConfirmContext";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

const levels = [
  "Maternelle", "CP", "CE1", "CE2", "CM1", "CM2",
  "6ème", "5ème", "4ème", "3ème",
  "2nde", "1ère", "Terminale"
];

const sections = ["A", "B", "C", "D", "E"];

export default function ClassForm({ open, onClose, classData, onSave }) {
  const { selectedYear } = useSchoolYear();
  const confirm = useConfirm();
  
  const [formData, setFormData] = useState({
    name: "",
    level: "",
    section: "none",
    capacity: 30,
    tuition_fee: "",
    main_teacher_id: "none"
  });
  
  const [subjects, setSubjects] = useState([]); // ✅ Matières affectées à cette classe (class_subjects)
  const [catalogSubjects, setCatalogSubjects] = useState([]); // ✅ Catalogue global des matières
  const [newSubject, setNewSubject] = useState({
    subject_id: "",
    coefficient: "",
    teacher_id: "none"
  });

  // ✅ Échéances de paiement par trimestre - propres à cette classe ET à l'année scolaire active
  const [paymentDeadlines, setPaymentDeadlines] = useState({
    trimester1_deadline: "",
    trimester2_deadline: "",
    trimester3_deadline: ""
  });
  const [paymentDeadlinesId, setPaymentDeadlinesId] = useState(null); // id de la ligne class_payment_deadlines existante, si déjà créée pour cette année

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [newSubjectErrors, setNewSubjectErrors] = useState({});
  const [teachers, setTeachers] = useState([]);
  const [activeTab, setActiveTab] = useState("info"); // ✅ Onglets : info ou matières

  useEffect(() => {
    loadTeachers();
    loadCatalogSubjects();
  }, []);

  useEffect(() => {
    if (classData) {
      setFormData({
        name: classData.name || "",
        level: classData.level || "",
        section: classData.section || "none",
        capacity: classData.capacity || 30,
        tuition_fee: classData.tuition_fee || "",
        main_teacher_id: classData.main_teacher_id || "none"
      });
      
      // ✅ Charger les matières existantes
      if (classData.id) {
        loadSubjects(classData.id);
        loadPaymentDeadlines(classData.id);
      }
    } else {
      setFormData({
        name: "",
        level: "",
        section: "none",
        capacity: 30,
        tuition_fee: "",
        main_teacher_id: "none"
      });
      setSubjects([]);
      setPaymentDeadlines({ trimester1_deadline: "", trimester2_deadline: "", trimester3_deadline: "" });
      setPaymentDeadlinesId(null);
    }
    setErrors({});
    setNewSubjectErrors({});
    setActiveTab("info");
  }, [classData, open, selectedYear]);

  const loadTeachers = async () => {
    const { data } = await supabase
      .from('teachers')
      .select('*')
      .eq('status', 'Actif')
      .order('last_name');
    setTeachers(data || []);
  };

  const loadCatalogSubjects = async () => {
    const { data } = await supabase
      .from('subjects')
      .select('*')
      .order('name');
    setCatalogSubjects(data || []);
  };

  const loadSubjects = async (classId) => {
    const { data } = await supabase
      .from('class_subjects')
      .select('*')
      .eq('class_id', classId)
      .eq('school_year', selectedYear);

    const { data: catalog } = await supabase
      .from('subjects')
      .select('*')
      .order('name');
    setCatalogSubjects(catalog || []);

    const merged = (data || []).map(cs => {
      const catalogSubject = (catalog || []).find(s => s.id === cs.subject_id);
      return {
        id: cs.id,
        subject_id: cs.subject_id,
        name: catalogSubject?.name || "Matière supprimée",
        code: catalogSubject?.code,
        coefficient: cs.coefficient,
        teacher_id: cs.teacher_id
      };
    }).sort((a, b) => a.name.localeCompare(b.name));

    setSubjects(merged);
  };

  const loadPaymentDeadlines = async (classId) => {
    const { data } = await supabase
      .from('class_payment_deadlines')
      .select('*')
      .eq('class_id', classId)
      .eq('school_year', selectedYear)
      .maybeSingle();

    if (data) {
      setPaymentDeadlinesId(data.id);
      setPaymentDeadlines({
        trimester1_deadline: data.trimester1_deadline || "",
        trimester2_deadline: data.trimester2_deadline || "",
        trimester3_deadline: data.trimester3_deadline || ""
      });
    } else {
      setPaymentDeadlinesId(null);
      setPaymentDeadlines({ trimester1_deadline: "", trimester2_deadline: "", trimester3_deadline: "" });
    }
  };

  const addSubject = () => {
    const newSubjectValidation = {};
    if (!newSubject.subject_id) newSubjectValidation.subject_id = "La matière est obligatoire";
    if (!newSubject.coefficient) newSubjectValidation.coefficient = "Le coefficient est obligatoire";
    if (Object.keys(newSubjectValidation).length > 0) {
      setNewSubjectErrors(newSubjectValidation);
      notify("Veuillez sélectionner une matière et renseigner son coefficient");
      return;
    }
    setNewSubjectErrors({});

    // ✅ Vérifier si la matière est déjà affectée à cette classe
    if (subjects.find(s => s.subject_id === newSubject.subject_id)) {
      notify("Cette matière est déjà affectée à cette classe !");
      return;
    }

    const catalogSubject = catalogSubjects.find(s => s.id === newSubject.subject_id);

    setSubjects([...subjects, {
      id: `temp_${Date.now()}`, // ID temporaire
      subject_id: newSubject.subject_id,
      name: catalogSubject?.name,
      code: catalogSubject?.code,
      coefficient: newSubject.coefficient,
      teacher_id: newSubject.teacher_id === "none" ? null : newSubject.teacher_id,
      isNew: true // ✅ Marquer comme nouvelle affectation
    }]);

    // Réinitialiser le formulaire
    setNewSubject({
      subject_id: "",
      coefficient: "",
      teacher_id: "none"
    });
  };

  const removeSubject = async (subject) => {
    if (subject.isNew) {
      // ✅ Nouvelle affectation pas encore sauvegardée
      setSubjects(subjects.filter(s => s.id !== subject.id));
    } else {
      // ✅ Affectation existante - supprimer le lien classe/matière (le catalogue n'est pas touché)
      if (!(await confirm(`Retirer "${subject.name}" de cette classe ? Les notes déjà enregistrées seront conservées.`))) {
        return;
      }

      try {
        const { error } = await supabase
          .from('class_subjects')
          .delete()
          .eq('id', subject.id);

        if (error) throw error;

        setSubjects(subjects.filter(s => s.id !== subject.id));
      } catch (error) {
        console.error('Erreur:', error);
        notify('Erreur lors du retrait de la matière', { variant: 'destructive' });
      }
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = "Le nom de la classe est obligatoire";
    if (!formData.level) newErrors.level = "Le niveau est obligatoire";
    if (!formData.capacity || formData.capacity < 1) newErrors.capacity = "La capacité doit être supérieure à 0";
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = validate();
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      setActiveTab("info");
      notify('Veuillez remplir les champs obligatoires', { variant: 'destructive' });
      return;
    }
    setErrors({});
    setLoading(true);

    try {
      const sectionValue = formData.section === "none" ? null : formData.section;

      // ✅ Vérifier si une classe avec ce niveau + section existe déjà
      if (!classData?.id) {
        const { data: existingClass } = await supabase
          .from('classes')
          .select('id, name')
          .eq('level', formData.level)
          .is('section', sectionValue)
          .maybeSingle();

        if (existingClass) {
          const sectionText = sectionValue ? ` section ${sectionValue}` : ' (sans section)';
          notify(`❌ Une classe "${formData.level}${sectionText}" existe déjà !\n\nClasse existante : ${existingClass.name}`, { variant: 'destructive' });
          setLoading(false);
          return;
        }
      } else {
        const { data: existingClass } = await supabase
          .from('classes')
          .select('id, name')
          .eq('level', formData.level)
          .is('section', sectionValue)
          .neq('id', classData.id)
          .maybeSingle();

        if (existingClass) {
          const sectionText = sectionValue ? ` section ${sectionValue}` : ' (sans section)';
          notify(`❌ Une classe "${formData.level}${sectionText}" existe déjà !\n\nClasse existante : ${existingClass.name}`, { variant: 'destructive' });
          setLoading(false);
          return;
        }
      }

      const dataToSave = {
        name: formData.name,
        level: formData.level,
        section: sectionValue,
        capacity: formData.capacity,
        tuition_fee: formData.tuition_fee ? parseFloat(formData.tuition_fee) : null,
        main_teacher_id: formData.main_teacher_id === "none" ? null : formData.main_teacher_id
      };

      let classId;

      if (classData?.id) {
        // ✅ Modifier la classe
        const { error } = await supabase
          .from('classes')
          .update(dataToSave)
          .eq('id', classData.id);

        if (error) throw error;
        classId = classData.id;
      } else {
        // ✅ Créer la classe
        const { data, error } = await supabase
          .from('classes')
          .insert([dataToSave])
          .select()
          .single();

        if (error) throw error;
        classId = data.id;
      }

      // ✅ Sauvegarder les nouvelles affectations de matières
      const newSubjects = subjects.filter(s => s.isNew);
      if (newSubjects.length > 0) {
        const assignmentsToInsert = newSubjects.map(s => ({
          subject_id: s.subject_id,
          coefficient: parseFloat(s.coefficient),
          teacher_id: s.teacher_id,
          class_id: classId,
          school_year: selectedYear
        }));

        const { error } = await supabase
          .from('class_subjects')
          .insert(assignmentsToInsert);

        if (error) throw error;
      }

      // ✅ Sauvegarder les échéances de paiement de cette classe pour l'année active
      const deadlinesToSave = {
        trimester1_deadline: paymentDeadlines.trimester1_deadline || null,
        trimester2_deadline: paymentDeadlines.trimester2_deadline || null,
        trimester3_deadline: paymentDeadlines.trimester3_deadline || null
      };
      const hasAnyDeadline = Object.values(deadlinesToSave).some(v => v !== null);

      if (paymentDeadlinesId) {
        const { error } = await supabase
          .from('class_payment_deadlines')
          .update(deadlinesToSave)
          .eq('id', paymentDeadlinesId);

        if (error) throw error;
      } else if (hasAnyDeadline) {
        const { error } = await supabase
          .from('class_payment_deadlines')
          .insert([{ class_id: classId, school_year: selectedYear, ...deadlinesToSave }]);

        if (error) throw error;
      }

      onSave();
      onClose();
    } catch (error) {
      console.error('Erreur:', error);

      if (error.message?.includes('idx_unique_class_subject_year') || error.message?.includes('class_subjects')) {
        notify('❌ Cette matière est déjà affectée à cette classe pour cette année scolaire.', { variant: 'destructive' });
      } else if (error.message?.includes('unique_class_level_section')) {
        notify('❌ Une classe avec ce niveau et cette section existe déjà dans la base de données !', { variant: 'destructive' });
      } else if (error.code === '23505') {
        notify('❌ Cette classe existe déjà dans la base de données !', { variant: 'destructive' });
      } else {
        notify('Erreur lors de l\'enregistrement: ' + error.message, { variant: 'destructive' });
      }
    } finally {
      setLoading(false);
    }
  };

  // ✅ Matières du catalogue pas encore affectées à cette classe
  const availableCatalogSubjects = catalogSubjects.filter(
    cs => !subjects.find(s => s.subject_id === cs.id)
  );

  // ✅ Uniquement les enseignants ayant déclaré la matière sélectionnée comme spécialité
  const teachersForSelectedSubject = newSubject.subject_id
    ? teachers.filter(t => Array.isArray(t.subjects) && t.subjects.includes(newSubject.subject_id))
    : [];

  const getTeacherName = (teacherId) => {
    if (!teacherId) return "Non assigné";
    const teacher = teachers.find(t => t.id === teacherId);
    return teacher ? `${teacher.first_name} ${teacher.last_name}` : "Non assigné";
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookOpen className="w-5 h-5" />
            {classData ? "Modifier la classe" : "Nouvelle classe"}
          </DialogTitle>
        </DialogHeader>

        {/* ✅ Onglets */}
        <div className="flex gap-2 border-b mb-4">
          <button
            type="button"
            onClick={() => setActiveTab("info")}
            className={`px-4 py-2 font-medium transition-colors ${
              activeTab === "info"
                ? "text-[var(--brand-primary)] border-b-2 border-[var(--brand-primary)]"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Informations générales
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("subjects")}
            className={`px-4 py-2 font-medium transition-colors flex items-center gap-2 ${
              activeTab === "subjects"
                ? "text-[var(--brand-primary)] border-b-2 border-[var(--brand-primary)]"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <BookMarked className="w-4 h-4" />
            Matières
            {subjects.length > 0 && (
              <Badge variant="secondary">{subjects.length}</Badge>
            )}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* ✅ ONGLET : Informations générales */}
          {activeTab === "info" && (
            <>
              {/* Information importante */}
              <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                <p className="text-sm text-blue-800">
                  💡 <strong>Note :</strong> Les classes sont permanentes et utilisées d'année en année. 
                  Les élèves sont inscrits dans ces classes pour chaque année scolaire.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Nom de la classe *</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Ex: 6ème A"
                    className={cn(errors.name && "border-red-500 focus-visible:ring-red-500")}
                  />
                  {errors.name ? (
                    <FieldError message={errors.name} />
                  ) : (
                    <p className="text-xs text-slate-500 mt-1">
                      Le nom complet de la classe (ex: 6ème A, CM2 B)
                    </p>
                  )}
                </div>

                <div>
                  <Label>Niveau *</Label>
                  <Select
                    value={formData.level}
                    onValueChange={(value) => setFormData({ ...formData, level: value })}
                  >
                    <SelectTrigger className={cn(errors.level && "border-red-500 focus:ring-red-500")}>
                      <SelectValue placeholder="Sélectionner" />
                    </SelectTrigger>
                    <SelectContent>
                      {levels.map(level => (
                        <SelectItem key={level} value={level}>{level}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError message={errors.level} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Section</Label>
                  <Select 
                    value={formData.section} 
                    onValueChange={(value) => setFormData({ ...formData, section: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Aucune section" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucune</SelectItem>
                      {sections.map(section => (
                        <SelectItem key={section} value={section}>{section}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-slate-500 mt-1">
                    Optionnel - Pour diviser un niveau en sections
                  </p>
                </div>

                <div>
                  <Label>Capacité maximale *</Label>
                  <Input
                    type="number"
                    min="1"
                    max="100"
                    value={formData.capacity}
                    onChange={(e) => setFormData({ ...formData, capacity: parseInt(e.target.value) || 30 })}
                    className={cn(errors.capacity && "border-red-500 focus-visible:ring-red-500")}
                  />
                  {errors.capacity ? (
                    <FieldError message={errors.capacity} />
                  ) : (
                    <p className="text-xs text-slate-500 mt-1">
                      Nombre maximum d'élèves (par défaut: 30)
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Frais de scolarité annuels (FCFA)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.tuition_fee}
                    onChange={(e) => setFormData({ ...formData, tuition_fee: e.target.value })}
                    placeholder="150000"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Montant total de la scolarité pour l'année
                  </p>
                </div>

                <div>
                  <Label>Professeur principal</Label>
                  <Select 
                    value={formData.main_teacher_id} 
                    onValueChange={(value) => setFormData({ ...formData, main_teacher_id: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Aucun pour l'instant" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucun</SelectItem>
                      {teachers.length === 0 ? (
                        <div className="p-4 text-sm text-slate-500">
                          Aucun enseignant actif disponible
                        </div>
                      ) : (
                        teachers.map(teacher => (
                          <SelectItem key={teacher.id} value={teacher.id}>
                            {teacher.first_name} {teacher.last_name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-slate-500 mt-1">
                    Optionnel - Peut être défini plus tard
                  </p>
                </div>
              </div>

              {formData.level && (
                <div className="p-3 bg-gradient-to-r from-purple-50 to-blue-50 rounded-lg border border-purple-200">
                  <p className="text-sm font-medium text-purple-900">
                    🎯 Combinaison sélectionnée : <strong>{formData.level}</strong>
                    {formData.section && formData.section !== "none" && <strong> section {formData.section}</strong>}
                    {(!formData.section || formData.section === "none") && <strong> (sans section)</strong>}
                  </p>
                  <p className="text-xs text-purple-700 mt-1">
                    Cette combinaison doit être unique dans l'établissement
                  </p>
                </div>
              )}

              {/* ✅ Dates limites de paiement - propres à l'année scolaire active */}
              <div className="border-t pt-4">
                <h4 className="font-semibold text-slate-700 mb-1">
                  Dates limites de paiement — Année {selectedYear}
                </h4>
                <p className="text-xs text-slate-500 mb-3">
                  Contrairement au reste de la fiche classe (permanente), ces dates ne s'appliquent qu'à l'année scolaire active.
                  Une notification est envoyée à partir d'un mois avant l'échéance si aucun paiement n'a été enregistré pour ce trimestre.
                </p>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <Label>Trimestre 1</Label>
                    <Input
                      type="date"
                      value={paymentDeadlines.trimester1_deadline}
                      onChange={(e) => setPaymentDeadlines({ ...paymentDeadlines, trimester1_deadline: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Trimestre 2</Label>
                    <Input
                      type="date"
                      value={paymentDeadlines.trimester2_deadline}
                      onChange={(e) => setPaymentDeadlines({ ...paymentDeadlines, trimester2_deadline: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Trimestre 3</Label>
                    <Input
                      type="date"
                      value={paymentDeadlines.trimester3_deadline}
                      onChange={(e) => setPaymentDeadlines({ ...paymentDeadlines, trimester3_deadline: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ✅ ONGLET : Matières */}
          {activeTab === "subjects" && (
            <>
              <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
                <p className="text-sm text-purple-800">
                  📚 <strong>Matières de la classe :</strong> Définissez les matières enseignées dans cette classe pour l'année scolaire <strong>{selectedYear}</strong>.
                </p>
              </div>

              {/* Liste des matières existantes */}
              {subjects.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-semibold text-slate-700">Matières configurées</h4>
                  {subjects.map(subject => (
                    <div key={subject.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-800">{subject.name}</span>
                          {subject.code && (
                            <Badge variant="outline" className="text-xs">{subject.code}</Badge>
                          )}
                          <Badge className="bg-purple-100 text-purple-700">
                            Coef. {subject.coefficient}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Enseignant : {getTeacherName(subject.teacher_id)}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeSubject(subject)}
                        className="text-red-500 hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Formulaire d'ajout de matière */}
              <div className="border-t pt-4">
                <h4 className="font-semibold text-slate-700 mb-3">Affecter une matière du catalogue</h4>

                {availableCatalogSubjects.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    {catalogSubjects.length === 0
                      ? "Aucune matière dans le catalogue. Créez d'abord vos matières depuis l'onglet \"Matières\" de la barre latérale."
                      : "Toutes les matières du catalogue sont déjà affectées à cette classe."}
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label>Matière *</Label>
                        <Select
                          value={newSubject.subject_id}
                          onValueChange={(value) => setNewSubject({ ...newSubject, subject_id: value, teacher_id: "none" })}
                        >
                          <SelectTrigger className={cn(newSubjectErrors.subject_id && "border-red-500 focus:ring-red-500")}>
                            <SelectValue placeholder="Sélectionner une matière" />
                          </SelectTrigger>
                          <SelectContent>
                            {availableCatalogSubjects.map(catalogSubject => (
                              <SelectItem key={catalogSubject.id} value={catalogSubject.id}>
                                {catalogSubject.name}
                                {catalogSubject.code && ` (${catalogSubject.code})`}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FieldError message={newSubjectErrors.subject_id} />
                      </div>

                      <div>
                        <Label>Coefficient *</Label>
                        <Input
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="10"
                          value={newSubject.coefficient}
                          onChange={(e) => setNewSubject({ ...newSubject, coefficient: e.target.value })}
                          placeholder="Ex: 3"
                          className={cn(newSubjectErrors.coefficient && "border-red-500 focus-visible:ring-red-500")}
                        />
                        <FieldError message={newSubjectErrors.coefficient} />
                      </div>

                      <div>
                        <Label>Enseignant</Label>
                        <Select
                          value={newSubject.teacher_id}
                          onValueChange={(value) => setNewSubject({ ...newSubject, teacher_id: value })}
                          disabled={!newSubject.subject_id}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={newSubject.subject_id ? "Aucun" : "Sélectionnez d'abord une matière"} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Aucun</SelectItem>
                            {teachersForSelectedSubject.map(teacher => (
                              <SelectItem key={teacher.id} value={teacher.id}>
                                {teacher.first_name} {teacher.last_name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {newSubject.subject_id && teachersForSelectedSubject.length === 0 && (
                          <p className="text-xs text-amber-600 mt-1">
                            Aucun enseignant n'a déclaré cette matière comme spécialité. Ajoutez-la dans sa fiche (page Enseignants).
                          </p>
                        )}
                      </div>
                    </div>

                    <Button
                      type="button"
                      onClick={addSubject}
                      variant="outline"
                      className="mt-3 w-full"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Ajouter cette matière
                    </Button>
                  </>
                )}
              </div>

              {subjects.length === 0 && (
                <div className="text-center py-8 text-slate-500">
                  <BookMarked className="w-12 h-12 mx-auto mb-2 text-slate-300" />
                  <p>Aucune matière configurée pour cette classe</p>
                  <p className="text-sm mt-1">Ajoutez les matières enseignées ci-dessus</p>
                </div>
              )}
            </>
          )}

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