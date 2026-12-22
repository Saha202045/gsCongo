import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Camera, X } from "lucide-react";
import { notify } from "@/lib/notify";
import FieldError from "@/components/common/FieldError";
import { cn } from "@/lib/utils";

export default function TeacherForm({ open, onClose, teacher, onSave }) {
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    subjects: [],
    hire_date: "",
    salary: "",
    status: "Actif",
    photo_url: "",
    address: "",
    employee_id: ""
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [photoPreview, setPhotoPreview] = useState(null);
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [catalogSubjects, setCatalogSubjects] = useState([]); // ✅ Catalogue global des matières (même source que la page Matières et les classes)

  useEffect(() => {
    loadCatalogSubjects();
  }, []);

  const loadCatalogSubjects = async () => {
    const { data } = await supabase.from('subjects').select('*').order('name');
    setCatalogSubjects(data || []);
  };

  useEffect(() => {
    if (teacher) {
      setFormData({
        first_name: teacher.first_name || "",
        last_name: teacher.last_name || "",
        email: teacher.email || "",
        phone: teacher.phone || "",
        subjects: teacher.subjects || [],
        hire_date: teacher.hire_date || "",
        salary: teacher.salary || "",
        status: teacher.status || "Actif",
        photo_url: teacher.photo_url || "",
        address: teacher.address || "",
        employee_id: teacher.employee_id || ""
      });
      setPhotoPreview(teacher.photo_url || null);
      setSelectedSubjects(Array.isArray(teacher.subjects) ? teacher.subjects : []);
    } else {
      setFormData({
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        subjects: [],
        hire_date: "",
        salary: "",
        status: "Actif",
        photo_url: "",
        address: "",
        employee_id: ""
      });
      setPhotoPreview(null);
      setSelectedSubjects([]);
    }
    setErrors({});
  }, [teacher, open]);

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

  const toggleSubject = (subject) => {
    const newSubjects = selectedSubjects.includes(subject)
      ? selectedSubjects.filter(s => s !== subject)
      : [...selectedSubjects, subject];
    
    setSelectedSubjects(newSubjects);
    setFormData({ ...formData, subjects: newSubjects });
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.first_name.trim()) newErrors.first_name = "Le prénom est obligatoire";
    if (!formData.last_name.trim()) newErrors.last_name = "Le nom est obligatoire";
    if (!formData.email.trim()) newErrors.email = "L'email est obligatoire";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) newErrors.email = "Format d'email invalide";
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
        ...formData,
        // ✅ Ne garder que des références valides vers le catalogue (nettoie au passage
        // d'éventuelles anciennes valeurs en texte libre ou des matières supprimées depuis)
        subjects: formData.subjects.filter(id => catalogSubjects.some(s => s.id === id)),
        salary: formData.salary ? parseFloat(formData.salary) : null,
        hire_date: formData.hire_date || null // Postgres refuse '' pour une colonne date
      };

      if (teacher?.id) {
        const { error } = await supabase
          .from('teachers')
          .update(dataToSave)
          .eq('id', teacher.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('teachers')
          .insert([dataToSave]);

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
          <DialogTitle>{teacher ? "Modifier l'enseignant" : "Nouvel enseignant"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Photo */}
          <div className="flex flex-col items-center gap-4 p-4 bg-slate-50 rounded-lg">
            <Label>Photo de l'enseignant</Label>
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
              <div className="w-32 h-32 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center">
                <Camera className="w-12 h-12 text-white" />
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
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Prénom *</Label>
              <Input
                value={formData.first_name}
                onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                placeholder="Sophie"
                className={cn(errors.first_name && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.first_name} />
            </div>

            <div>
              <Label>Nom *</Label>
              <Input
                value={formData.last_name}
                onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                placeholder="Leblanc"
                className={cn(errors.last_name && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.last_name} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Email *</Label>
              <Input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="sophie.leblanc@ecole.cd"
                className={cn(errors.email && "border-red-500 focus-visible:ring-red-500")}
              />
              <FieldError message={errors.email} />
            </div>

            <div>
              <Label>Téléphone</Label>
              <Input
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+243 812 345 678"
              />
            </div>
          </div>

          <div>
            <Label>Matières enseignées</Label>
            {catalogSubjects.length === 0 ? (
              <p className="text-sm text-slate-500 mt-2 p-4 border border-slate-200 rounded-lg">
                Aucune matière dans le catalogue. Créez d'abord vos matières depuis l'onglet "Matières" de la barre latérale.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2 mt-2 p-4 border border-slate-200 rounded-lg max-h-48 overflow-y-auto">
                {catalogSubjects.map(subject => (
                  <label key={subject.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedSubjects.includes(subject.id)}
                      onChange={() => toggleSubject(subject.id)}
                      className="rounded"
                    />
                    <span className="text-sm">{subject.name}</span>
                  </label>
                ))}
              </div>
            )}
            <p className="text-xs text-slate-500 mt-1">
              Les spécialités déclarées ici ; l'affectation réelle par classe et son coefficient se font dans la fiche de la classe.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>N° Employé</Label>
              <Input
                value={formData.employee_id}
                onChange={(e) => setFormData({ ...formData, employee_id: e.target.value })}
                placeholder="EMP001"
              />
            </div>

            <div>
              <Label>Date d'embauche</Label>
              <Input
                type="date"
                value={formData.hire_date}
                onChange={(e) => setFormData({ ...formData, hire_date: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Salaire mensuel (FCFA)</Label>
              <Input
                type="number"
                value={formData.salary}
                onChange={(e) => setFormData({ ...formData, salary: e.target.value })}
                placeholder="500000"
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
                  <SelectItem value="Congé">En congé</SelectItem>
                </SelectContent>
              </Select>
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

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}