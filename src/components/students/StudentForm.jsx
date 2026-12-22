import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Camera, X, Calendar } from "lucide-react";
import { notify } from "@/lib/notify";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

export default function StudentForm({ open, onClose, student, onSave }) {
  const { selectedYear } = useSchoolYear(); // ✅ Récupérer l'année scolaire active
  
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    gender: "Masculin",
    matricule: "",
    birth_date: "",
    class_id: "",
    parent_name: "",
    parent_phone: "",
    parent_email: "",
    address: "",
    status: "Actif",
    photo_url: "",
    school_year: selectedYear, // ✅ Initialiser avec l'année active
    enrollment_date: new Date().toISOString().split('T')[0] // ✅ Date d'inscription = aujourd'hui
  });
  
  const [loading, setLoading] = useState(false);
  const [classes, setClasses] = useState([]);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    loadClasses();
  }, [selectedYear]); // ✅ Recharger les classes quand l'année change

  useEffect(() => {
    if (student) {
      // ✅ Mode édition : garder l'année scolaire de l'élève
      setFormData({
        first_name: student.first_name || "",
        last_name: student.last_name || "",
        gender: student.gender || "Masculin",
        matricule: student.matricule || "",
        birth_date: student.birth_date || "",
        class_id: student.class_id || "",
        parent_name: student.parent_name || "",
        parent_phone: student.parent_phone || "",
        parent_email: student.parent_email || "",
        address: student.address || "",
        status: student.status || "Actif",
        photo_url: student.photo_url || "",
        school_year: student.school_year || selectedYear, // ✅ Garder l'année de l'élève ou l'année active
        enrollment_date: student.enrollment_date || new Date().toISOString().split('T')[0]
      });
      setPhotoPreview(student.photo_url || null);
    } else {
      // ✅ Mode création : utiliser l'année scolaire active
      setFormData({
        first_name: "",
        last_name: "",
        gender: "Masculin",
        matricule: "",
        birth_date: "",
        class_id: "",
        parent_name: "",
        parent_phone: "",
        parent_email: "",
        address: "",
        status: "Actif",
        photo_url: "",
        school_year: selectedYear, // ✅ Année scolaire active
        enrollment_date: new Date().toISOString().split('T')[0]
      });
      setPhotoPreview(null);
    }
    setErrors({});
  }, [student, open, selectedYear]);

  const loadClasses = async () => {
    // ✅ Charger TOUTES les classes (elles ne changent pas selon l'année)
    const { data } = await supabase
      .from('classes')
      .select('*')
      .order('name');
    setClasses(data || []);
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        notify('La photo ne doit pas dépasser 2MB');
        return;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result);
        setFormData({ ...formData, photo_url: reader.result });
      };
      reader.readAsDataURL(file);
    }
  };

  const removePhoto = () => {
    setPhotoPreview(null);
    setFormData({ ...formData, photo_url: "" });
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.first_name.trim()) newErrors.first_name = "Le prénom est obligatoire";
    if (!formData.last_name.trim()) newErrors.last_name = "Le nom est obligatoire";
    if (!formData.class_id) newErrors.class_id = "La classe est obligatoire";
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
      // Postgres refuse '' pour une colonne date (contrairement à l'ancien schéma SQLite,
      // où ces champs étaient du texte libre) — on convertit les dates vides en null.
      const payload = {
        ...formData,
        birth_date: formData.birth_date || null,
        enrollment_date: formData.enrollment_date || null
      };

      if (student?.id) {
        // ✅ Modifier
        const { error } = await supabase
          .from('students')
          .update(payload)
          .eq('id', student.id);

        if (error) throw error;
      } else {
        // ✅ Créer - L'année scolaire est automatiquement incluse
        const { error } = await supabase
          .from('students')
          .insert([payload]);

        if (error) throw error;
      }

      onSave();
      onClose();
    } catch (error) {
      console.error('Erreur:', error);
      notify('Erreur lors de l\'enregistrement', { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{student ? "Modifier l'élève" : "Nouvel élève"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* ✅ Année scolaire - GRISÉE et NON MODIFIABLE */}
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
              {student ? "L'année scolaire ne peut pas être modifiée" : "L'élève sera inscrit pour l'année scolaire active"}
            </p>
          </div>

          {/* Photo de l'élève */}
          <div className="flex flex-col items-center gap-4 p-4 bg-slate-50 rounded-lg">
            <Label>Photo de l'élève</Label>
            {photoPreview ? (
              <div className="relative">
                <img 
                  src={photoPreview} 
                  alt="Aperçu" 
                  className="w-32 h-32 rounded-full object-cover border-4 border-white shadow-lg"
                />
                <button
                  type="button"
                  onClick={removePhoto}
                  className="absolute -top-2 -right-2 w-8 h-8 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600 shadow-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="w-32 h-32 rounded-full bg-gradient-to-br from-slate-200 to-slate-300 flex items-center justify-center">
                <Camera className="w-12 h-12 text-slate-400" />
              </div>
            )}
            <label className="cursor-pointer">
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />
              <span className="px-4 py-2 bg-white border border-slate-300 rounded-lg text-sm hover:bg-slate-50 inline-block">
                {photoPreview ? "Changer la photo" : "Ajouter une photo"}
              </span>
            </label>
            <p className="text-xs text-slate-500">JPG, PNG ou GIF (max 2MB)</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Prénom *</Label>
              <Input
                value={formData.first_name}
                onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                placeholder="Jean"
                className={cn(errors.first_name && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.first_name} />
            </div>

            <div>
              <Label>Nom *</Label>
              <Input
                value={formData.last_name}
                onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                placeholder="Dupont"
                className={cn(errors.last_name && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.last_name} />
            </div>
          </div>

          {/* ✅ Genre ajouté */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Genre *</Label>
              <Select 
                value={formData.gender} 
                onValueChange={(value) => setFormData({ ...formData, gender: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Masculin">Masculin</SelectItem>
                  <SelectItem value="Féminin">Féminin</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Matricule</Label>
              <Input
                value={formData.matricule}
                onChange={(e) => setFormData({ ...formData, matricule: e.target.value })}
                placeholder="E2024001"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Date de naissance</Label>
              <Input
                type="date"
                value={formData.birth_date}
                onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })}
              />
            </div>

            <div>
              <Label>Date d'inscription</Label>
              <Input
                type="date"
                value={formData.enrollment_date}
                onChange={(e) => setFormData({ ...formData, enrollment_date: e.target.value })}
              />
            </div>
          </div>

          <div>
            <Label>Classe *</Label>
            <Select
              value={formData.class_id}
              onValueChange={(value) => setFormData({ ...formData, class_id: value })}
            >
              <SelectTrigger className={cn(errors.class_id && "border-red-500 focus:ring-red-500")}>
                <SelectValue placeholder="Sélectionner une classe" />
              </SelectTrigger>
              <SelectContent>
                {classes.length === 0 ? (
                  <div className="p-4 text-sm text-slate-500">
                    Aucune classe disponible pour {formData.school_year}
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
            <FieldError message={errors.class_id} />
          </div>

          <div>
            <Label>Nom du parent</Label>
            <Input
              value={formData.parent_name}
              onChange={(e) => setFormData({ ...formData, parent_name: e.target.value })}
              placeholder="Paul Dupont"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Téléphone parent</Label>
              <Input
                type="tel"
                value={formData.parent_phone}
                onChange={(e) => setFormData({ ...formData, parent_phone: e.target.value })}
                placeholder="+243 812 345 678"
              />
            </div>

            <div>
              <Label>Email parent</Label>
              <Input
                type="email"
                value={formData.parent_email}
                onChange={(e) => setFormData({ ...formData, parent_email: e.target.value })}
                placeholder="parent@email.com"
              />
            </div>
          </div>

          <div>
            <Label>Adresse</Label>
            <textarea
              className="w-full border rounded-md p-2 min-h-[80px]"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="Adresse complète"
            />
          </div>

          <div>
            <Label>Statut</Label>
            <Select 
              value={formData.status} 
              onValueChange={(value) => setFormData({ ...formData, status: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Actif">Actif</SelectItem>
                <SelectItem value="Inactif">Inactif</SelectItem>
                <SelectItem value="Transféré">Transféré</SelectItem>
                <SelectItem value="Diplômé">Diplômé</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex justify-end gap-2 pt-4">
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