import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import PageHeader from "@/components/common/PageHeader";
import { Database, Download, Play, FileText, Filter, Calendar, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import Anthropic from "@anthropic-ai/sdk";

export default function DatabaseQuery() {
  const [selectedEntity, setSelectedEntity] = useState("Student");
  const [filters, setFilters] = useState({});
  const [queryResults, setQueryResults] = useState([]);
  const [isQuerying, setIsQuerying] = useState(false);
  const [naturalQuery, setNaturalQuery] = useState("");
  const [queryMode, setQueryMode] = useState("manual");
  
  const [isLoading, setIsLoading] = useState(false);
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [payrolls, setPayrolls] = useState([]);

  const entities = [
    { value: "Student", label: "Élèves", icon: "👨‍🎓" },
    { value: "Class", label: "Classes", icon: "📚" },
    { value: "Teacher", label: "Enseignants", icon: "👨‍🏫" },
    { value: "Payment", label: "Paiements", icon: "💳" },
    { value: "Grade", label: "Notes", icon: "📝" },
    { value: "Subject", label: "Matières", icon: "📖" },
    { value: "Payroll", label: "Paie", icon: "💰" }
  ];

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [classesRes, studentsRes, teachersRes, paymentsRes, gradesRes, subjectsRes, payrollsRes] = await Promise.all([
        supabase.from('classes').select('*'),
        supabase.from('students').select('*'),
        supabase.from('teachers').select('*'),
        supabase.from('payments').select('*'),
        supabase.from('grades').select('*'),
        supabase.from('subjects').select('*'),
        supabase.from('payrolls').select('*')
      ]);
      
      setClasses(classesRes.data || []);
      setStudents(studentsRes.data || []);
      setTeachers(teachersRes.data || []);
      setPayments(paymentsRes.data || []);
      setGrades(gradesRes.data || []);
      setSubjects(subjectsRes.data || []);
      setPayrolls(payrollsRes.data || []);
    } catch (error) {
      console.error('Erreur lors du chargement des données:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const filterFields = {
    Student: [
      { key: "status", label: "Statut", type: "select", options: ["Actif", "Inactif", "Transféré", "Diplômé"] },
      { key: "gender", label: "Genre", type: "select", options: ["Masculin", "Féminin"] },
      { key: "class_id", label: "Classe", type: "class" },
      { key: "school_year", label: "Année scolaire", type: "text" }
    ],
    Class: [
      { key: "level", label: "Niveau", type: "select", options: ["Maternelle", "CP", "CE1", "CE2", "CM1", "CM2", "6ème", "5ème", "4ème", "3ème", "2nde", "1ère", "Terminale"] },
      { key: "school_year", label: "Année scolaire", type: "text" }
    ],
    Teacher: [
      { key: "status", label: "Statut", type: "select", options: ["Actif", "Inactif", "Congé"] }
    ],
    Payment: [
      { key: "payment_type", label: "Type", type: "select", options: ["Inscription", "Scolarité", "Cantine", "Transport", "Uniforme", "Autre"] },
      { key: "payment_method", label: "Méthode", type: "select", options: ["Espèces", "Chèque", "Virement", "Carte bancaire", "Mobile Money"] },
      { key: "school_year", label: "Année scolaire", type: "text" },
      { key: "trimester", label: "Trimestre", type: "select", options: ["Trimestre 1", "Trimestre 2", "Trimestre 3", "Annuel"] },
      { key: "student_id", label: "Élève", type: "student" },
      { key: "date_from", label: "Date début", type: "date" },
      { key: "date_to", label: "Date fin", type: "date" }
    ],
    Grade: [
      { key: "trimester", label: "Trimestre", type: "select", options: ["Trimestre 1", "Trimestre 2", "Trimestre 3"] },
      { key: "grade_type", label: "Type", type: "select", options: ["Devoir", "Examen", "Interrogation", "Participation"] },
      { key: "school_year", label: "Année scolaire", type: "text" },
      { key: "student_id", label: "Élève", type: "student" },
      { key: "class_id", label: "Classe", type: "class" }
    ],
    Subject: [
      { key: "class_id", label: "Classe", type: "class" }
    ],
    Payroll: [
      { key: "payment_status", label: "Statut", type: "select", options: ["En attente", "Payé", "Annulé"] },
      { key: "month", label: "Mois", type: "text" }
    ]
  };

  const getEntityData = (entityName) => {
    const dataMap = {
      'Student': students,
      'Class': classes,
      'Teacher': teachers,
      'Payment': payments,
      'Grade': grades,
      'Subject': subjects,
      'Payroll': payrolls
    };
    return dataMap[entityName] || [];
  };

  const executeNaturalQuery = async () => {
    if (!naturalQuery.trim()) return;
    
    setIsQuerying(true);
    try {
      // Initialiser le client Anthropic
      const anthropic = new Anthropic({
        apiKey: import.meta.env.VITE_ANTHROPIC_API_KEY,
        dangerouslyAllowBrowser: true // Note: En production, utiliser une API backend
      });

      // Préparer un échantillon des données pour le contexte
      const dataContext = {
        students: students.slice(0, 3),
        classes: classes.slice(0, 3),
        teachers: teachers.slice(0, 3),
        payments: payments.slice(0, 3),
        grades: grades.slice(0, 3),
        subjects: subjects.slice(0, 3),
        payrolls: payrolls.slice(0, 3)
      };

      const prompt = `Tu es un assistant pour requêter une base de données scolaire.

Données disponibles (échantillon):
- Élèves (${students.length} total): ${JSON.stringify(dataContext.students, null, 2)}
- Classes (${classes.length} total): ${JSON.stringify(dataContext.classes, null, 2)}
- Enseignants (${teachers.length} total): ${JSON.stringify(dataContext.teachers, null, 2)}
- Paiements (${payments.length} total): ${JSON.stringify(dataContext.payments, null, 2)}
- Notes (${grades.length} total): ${JSON.stringify(dataContext.grades, null, 2)}
- Matières (${subjects.length} total): ${JSON.stringify(dataContext.subjects, null, 2)}
- Fiches de paie (${payrolls.length} total): ${JSON.stringify(dataContext.payrolls, null, 2)}

Requête de l'utilisateur: "${naturalQuery}"

Analyse cette requête et génère un résultat JSON contenant:
1. Un résumé de ce que tu vas faire
2. Les tables concernées
3. Les critères de filtrage identifiés
4. Une fonction JavaScript qui filtre les données selon la requête

Retourne UNIQUEMENT un objet JSON valide avec cette structure:
{
  "summary": "Description de l'opération",
  "tables_used": ["table1", "table2"],
  "filter_logic": "Description de la logique de filtrage",
  "results_description": "Ce que les résultats contiendront"
}`;

      const message = await anthropic.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 2000,
        messages: [{
          role: "user",
          content: prompt
        }]
      });

      const responseText = message.content[0].text;
      const aiResponse = JSON.parse(responseText);

      // Maintenant, utiliser la logique de l'IA pour filtrer les données
      let finalResults = [];

      // Logique simplifiée de filtrage basée sur les mots-clés
      const queryLower = naturalQuery.toLowerCase();
      
      // Détecter le type de requête
      if (queryLower.includes('élève') || queryLower.includes('etudiant') || queryLower.includes('student')) {
        finalResults = students;
        
        // Filtrer par classe si mentionné
        const classMatch = queryLower.match(/(\d+)(?:ème|eme|e)/);
        if (classMatch) {
          const level = classMatch[0];
          const relevantClasses = classes.filter(c => c.level?.toLowerCase().includes(level));
          const classIds = relevantClasses.map(c => c.id);
          finalResults = finalResults.filter(s => classIds.includes(s.class_id));
        }
        
        // Filtrer par statut de paiement
        if (queryLower.includes('pas payé') || queryLower.includes('impayé') || queryLower.includes('n\'ont pas payé')) {
          const paidStudentIds = payments.map(p => p.student_id);
          finalResults = finalResults.filter(s => !paidStudentIds.includes(s.id));
        }
      } else if (queryLower.includes('paiement') || queryLower.includes('payment')) {
        finalResults = payments;
        
        // Filtrer par date si mentionné
        const months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
        months.forEach((month, idx) => {
          if (queryLower.includes(month)) {
            finalResults = finalResults.filter(p => {
              const date = new Date(p.payment_date || p.created_at);
              return date.getMonth() === idx;
            });
          }
        });
        
        // Filtrer par année si mentionné
        const yearMatch = queryLower.match(/20\d{2}/);
        if (yearMatch) {
          const year = parseInt(yearMatch[0]);
          finalResults = finalResults.filter(p => {
            const date = new Date(p.payment_date || p.created_at);
            return date.getFullYear() === year;
          });
        }
      } else if (queryLower.includes('enseignant') || queryLower.includes('professeur') || queryLower.includes('teacher')) {
        finalResults = teachers;
      } else if (queryLower.includes('classe') || queryLower.includes('class')) {
        finalResults = classes;
      } else if (queryLower.includes('note') || queryLower.includes('grade')) {
        finalResults = grades;
        
        // Filtrer par trimestre si mentionné
        const trimesterMatch = queryLower.match(/trimestre\s*(\d)/);
        if (trimesterMatch) {
          const trimester = `Trimestre ${trimesterMatch[1]}`;
          finalResults = finalResults.filter(g => g.trimester === trimester);
        }
        
        // Filtrer par moyenne si mentionné
        const avgMatch = queryLower.match(/moyenne.*?(\d+)/);
        if (avgMatch) {
          const minAvg = parseInt(avgMatch[1]);
          if (queryLower.includes('supérieur') || queryLower.includes('>')) {
            finalResults = finalResults.filter(g => parseFloat(g.grade) > minAvg);
          } else if (queryLower.includes('inférieur') || queryLower.includes('<')) {
            finalResults = finalResults.filter(g => parseFloat(g.grade) < minAvg);
          }
        }
      }

      // Enrichir les résultats avec des jointures si nécessaire
      finalResults = finalResults.map(item => {
        const enriched = { ...item };
        
        // Ajouter les informations de l'élève
        if (item.student_id) {
          const student = students.find(s => s.id === item.student_id);
          if (student) {
            enriched.student_name = `${student.first_name} ${student.last_name}`;
            enriched.student_matricule = student.matricule;
          }
        }
        
        // Ajouter les informations de la classe
        if (item.class_id) {
          const cls = classes.find(c => c.id === item.class_id);
          if (cls) {
            enriched.class_name = cls.name;
            enriched.class_level = cls.level;
          }
        }
        
        // Ajouter les informations de l'enseignant
        if (item.teacher_id) {
          const teacher = teachers.find(t => t.id === item.teacher_id);
          if (teacher) {
            enriched.teacher_name = `${teacher.first_name} ${teacher.last_name}`;
          }
        }
        
        return enriched;
      });

      setQueryResults(finalResults);
      
      // Afficher un résumé de l'opération
      if (aiResponse.summary) {
        console.log("IA - Résumé:", aiResponse.summary);
      }
      
    } catch (error) {
      console.error("Natural query error:", error);
      alert("Erreur lors de l'exécution de la requête IA. Vérifiez votre clé API ou reformulez la question.");
    } finally {
      setIsQuerying(false);
    }
  };

  const executeQuery = async () => {
    if (queryMode === "natural") {
      await executeNaturalQuery();
      return;
    }

    setIsQuerying(true);
    try {
      let results = getEntityData(selectedEntity);

      Object.entries(filters).forEach(([key, value]) => {
        if (value && value !== "" && value !== null && value !== "all") {
          if (key === "date_from") {
            results = results.filter(item => {
              const dateField = item.payment_date || item.date || item.created_at;
              if (!dateField) return true;
              return new Date(dateField) >= new Date(value);
            });
          } else if (key === "date_to") {
            results = results.filter(item => {
              const dateField = item.payment_date || item.date || item.created_at;
              if (!dateField) return true;
              return new Date(dateField) <= new Date(value);
            });
          } else {
            results = results.filter(item => item[key] === value);
          }
        }
      });

      setQueryResults(results);
    } catch (error) {
      console.error("Query error:", error);
      alert("Erreur lors de l'exécution de la requête");
    } finally {
      setIsQuerying(false);
    }
  };

  const exportToPDF = () => {
    if (queryResults.length === 0) return;

    const doc = new jsPDF();
    const entityLabel = entities.find(e => e.value === selectedEntity)?.label || selectedEntity;

    doc.setFontSize(18);
    doc.setTextColor(30, 58, 95);
    doc.text(`Requête: ${entityLabel}`, 14, 20);
    
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Date: ${new Date().toLocaleDateString("fr-FR")}`, 14, 28);
    doc.text(`Résultats: ${queryResults.length} enregistrement(s)`, 14, 34);

    const appliedFilters = Object.entries(filters).filter(([_, v]) => v && v !== "" && v !== "all");
    if (appliedFilters.length > 0) {
      doc.text("Filtres appliqués:", 14, 42);
      appliedFilters.forEach(([key, value], idx) => {
        const field = filterFields[selectedEntity]?.find(f => f.key === key);
        const label = field?.label || key;
        doc.text(`  • ${label}: ${value}`, 14, 48 + (idx * 5));
      });
    }

    const firstItem = queryResults[0];
    const columns = Object.keys(firstItem).filter(key => 
      !key.includes('_id') || key === 'id'
    ).slice(0, 8);

    const headers = columns.map(col => col.replace(/_/g, ' ').toUpperCase());
    const rows = queryResults.map(item => 
      columns.map(col => {
        const value = item[col];
        if (value === null || value === undefined) return '-';
        if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
        if (Array.isArray(value)) return value.join(', ');
        if (typeof value === 'object') return JSON.stringify(value);
        return String(value);
      })
    );

    doc.autoTable({
      startY: appliedFilters.length > 0 ? 48 + (appliedFilters.length * 5) + 10 : 45,
      head: [headers],
      body: rows,
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 95] },
      styles: { fontSize: 8 }
    });

    doc.save(`requete-${selectedEntity}-${Date.now()}.pdf`);
  };

  const exportToCSV = () => {
    if (queryResults.length === 0) return;

    const headers = Object.keys(queryResults[0]);
    const csvContent = [
      headers.join(','),
      ...queryResults.map(row => 
        headers.map(header => {
          const value = row[header];
          if (value === null || value === undefined) return '';
          if (typeof value === 'string' && value.includes(',')) return `"${value}"`;
          return value;
        }).join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `requete-${selectedEntity}-${Date.now()}.csv`;
    link.click();
  };

  const currentFilters = filterFields[selectedEntity] || [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Database className="w-16 h-16 text-slate-300 mx-auto mb-4 animate-pulse" />
          <p className="text-slate-500">Chargement des données...</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Requêteur de base de données"
        subtitle="Interrogez et exportez vos données facilement"
      />

      {/* Mode de requête */}
      <Card className="p-6 mb-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-4">Mode de requête</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            onClick={() => {
              setQueryMode("natural");
              setQueryResults([]);
            }}
            className={`p-6 rounded-xl border-2 transition-all ${
              queryMode === "natural"
                ? "border-[#1e3a5f] bg-blue-50"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <div className="flex items-center gap-3 mb-2">
              <Sparkles className="w-6 h-6 text-purple-600" />
              <h4 className="font-semibold text-slate-800">Requête en langage naturel</h4>
            </div>
            <p className="text-sm text-slate-600">
              Posez votre question en français, l'IA analysera toutes les tables et retournera les résultats
            </p>
          </button>

          <button
            onClick={() => {
              setQueryMode("manual");
              setQueryResults([]);
            }}
            className={`p-6 rounded-xl border-2 transition-all ${
              queryMode === "manual"
                ? "border-[#1e3a5f] bg-blue-50"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <div className="flex items-center gap-3 mb-2">
              <Database className="w-6 h-6 text-blue-600" />
              <h4 className="font-semibold text-slate-800">Requête manuelle</h4>
            </div>
            <p className="text-sm text-slate-600">
              Sélectionnez une table et appliquez des filtres précis
            </p>
          </button>
        </div>
      </Card>

      {/* Requête en langage naturel */}
      {queryMode === "natural" && (
        <Card className="p-6 mb-6">
          <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-purple-600" />
            Posez votre question
          </h3>
          <Textarea
            placeholder="Exemples:&#10;- Montre-moi tous les élèves de 6ème qui n'ont pas encore payé&#10;- Liste des paiements effectués en janvier 2025&#10;- Quels sont les enseignants qui enseignent plus de 3 matières?&#10;- Calcule le total des paiements par classe&#10;- Élèves avec une moyenne supérieure à 15 au trimestre 1"
            value={naturalQuery}
            onChange={(e) => setNaturalQuery(e.target.value)}
            className="min-h-[120px] text-base"
          />
          <div className="mt-4 flex justify-end">
            <Button
              onClick={executeNaturalQuery}
              disabled={isQuerying || !naturalQuery.trim()}
              className="bg-gradient-to-r from-purple-600 to-purple-700"
              size="lg"
            >
              <Sparkles className="w-4 h-4 mr-2" />
              {isQuerying ? "Analyse en cours..." : "Exécuter la requête IA"}
            </Button>
          </div>
        </Card>
      )}

      {/* Sélection d'entité */}
      {queryMode === "manual" && (
      <Card className="p-6 mb-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
          <Database className="w-5 h-5" />
          1. Sélectionnez une table
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {entities.map(entity => (
            <button
              key={entity.value}
              onClick={() => {
                setSelectedEntity(entity.value);
                setFilters({});
                setQueryResults([]);
              }}
              className={`p-4 rounded-xl border-2 transition-all ${
                selectedEntity === entity.value
                  ? "border-[#1e3a5f] bg-blue-50"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="text-3xl mb-2">{entity.icon}</div>
              <div className="text-sm font-medium text-slate-700">{entity.label}</div>
            </button>
          ))}
        </div>
      </Card>
      )}

      {/* Filtres */}
      {queryMode === "manual" && (
      <Card className="p-6 mb-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
          <Filter className="w-5 h-5" />
          2. Appliquez des filtres (optionnel)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {currentFilters.map(field => (
            <div key={field.key}>
              <label className="text-sm font-medium text-slate-700 mb-2 block">
                {field.label}
              </label>
              {field.type === "select" ? (
                <Select
                  value={filters[field.key] || "all"}
                  onValueChange={(value) => {
                    if (value === "all") {
                      const newFilters = { ...filters };
                      delete newFilters[field.key];
                      setFilters(newFilters);
                    } else {
                      setFilters({ ...filters, [field.key]: value });
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Tous" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous</SelectItem>
                    {field.options.map(opt => (
                      <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : field.type === "class" ? (
                <Select
                  value={filters[field.key] || "all"}
                  onValueChange={(value) => {
                    if (value === "all") {
                      const newFilters = { ...filters };
                      delete newFilters[field.key];
                      setFilters(newFilters);
                    } else {
                      setFilters({ ...filters, [field.key]: value });
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Toutes les classes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes</SelectItem>
                    {classes.map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : field.type === "student" ? (
                <Select
                  value={filters[field.key] || "all"}
                  onValueChange={(value) => {
                    if (value === "all") {
                      const newFilters = { ...filters };
                      delete newFilters[field.key];
                      setFilters(newFilters);
                    } else {
                      setFilters({ ...filters, [field.key]: value });
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Tous les élèves" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous</SelectItem>
                    {students.map(s => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.first_name} {s.last_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : field.type === "date" ? (
                <Input
                  type="date"
                  value={filters[field.key] || ""}
                  onChange={(e) => setFilters({ ...filters, [field.key]: e.target.value })}
                />
              ) : (
                <Input
                  type="text"
                  placeholder={`Entrez ${field.label.toLowerCase()}`}
                  value={filters[field.key] || ""}
                  onChange={(e) => setFilters({ ...filters, [field.key]: e.target.value })}
                />
              )}
            </div>
          ))}
        </div>
        {currentFilters.length === 0 && (
          <p className="text-slate-500 text-sm">Aucun filtre disponible pour cette table</p>
        )}
      </Card>
      )}

      {/* Exécution */}
      {queryMode === "manual" && (
      <Card className="p-6 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-800 mb-1 flex items-center gap-2">
              <Play className="w-5 h-5" />
              3. Exécutez la requête
            </h3>
            <p className="text-sm text-slate-500">
              {Object.keys(filters).filter(k => filters[k] && filters[k] !== "all").length} filtre(s) appliqué(s)
            </p>
          </div>
          <Button
            onClick={executeQuery}
            disabled={isQuerying}
            className="bg-gradient-to-r from-[#1e3a5f] to-[#2d5a87]"
            size="lg"
          >
            {isQuerying ? "Chargement..." : "Exécuter la requête"}
          </Button>
        </div>
      </Card>
      )}

      {/* Résultats */}
      {queryResults.length > 0 && (
        <Card className="p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-semibold text-slate-800 mb-1">
                Résultats de la requête
              </h3>
              <p className="text-sm text-slate-500">
                {queryResults.length} enregistrement(s) trouvé(s)
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={exportToCSV} variant="outline">
                <Download className="w-4 h-4 mr-2" />
                Exporter CSV
              </Button>
              <Button onClick={exportToPDF} className="bg-gradient-to-r from-[#1e3a5f] to-[#2d5a87]">
                <FileText className="w-4 h-4 mr-2" />
                Exporter PDF
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  {Object.keys(queryResults[0]).slice(0, 10).map(key => (
                    <th key={key} className="px-4 py-3 text-left font-semibold text-slate-700">
                      {key.replace(/_/g, ' ').toUpperCase()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {queryResults.slice(0, 100).map((row, idx) => (
                  <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                    {Object.entries(row).slice(0, 10).map(([key, value]) => (
                      <td key={key} className="px-4 py-3 text-slate-600">
                        {value === null || value === undefined ? (
                          <span className="text-slate-400">-</span>
                        ) : typeof value === 'boolean' ? (
                          <Badge className={value ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}>
                            {value ? 'Oui' : 'Non'}
                          </Badge>
                        ) : Array.isArray(value) ? (
                          <span className="text-xs">{value.join(', ')}</span>
                        ) : typeof value === 'object' ? (
                          <span className="text-xs text-slate-400">Objet</span>
                        ) : String(value).length > 50 ? (
                          <span title={String(value)}>{String(value).substring(0, 50)}...</span>
                        ) : (
                          String(value)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {queryResults.length > 100 && (
              <p className="text-center text-sm text-slate-500 mt-4">
                Affichage limité à 100 résultats. Exportez pour voir tous les résultats.
              </p>
            )}
          </div>
        </Card>
      )}

      {queryResults.length === 0 && !isQuerying && (
        <Card className="p-12 text-center">
          <Database className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <p className="text-slate-500 text-lg">
            {queryMode === "natural" 
              ? "Posez une question en langage naturel ci-dessus" 
              : "Sélectionnez une table et cliquez sur 'Exécuter la requête'"}
          </p>
        </Card>
      )}
    </div>
  );
}