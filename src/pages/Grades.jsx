import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useSettings } from '@/contexts/SettingsContext';
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { drawPdfHeader, drawPdfFooter, hexToRgb } from "@/lib/pdfBranding";
import PrintableTable from "@/components/common/PrintableTable";
import { getTheme } from "@/lib/themes";
import PageHeader from "@/components/common/PageHeader";
import DataTable from "@/components/common/DataTable";
import EmptyState from "@/components/common/EmptyState";
import GradeForm from "@/components/grades/GradeForm";
import ColumnCustomizer from "@/components/common/ColumnCustomizer";
import { ClipboardList, Search, Edit, Trash2, Download, FileText, Printer } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { format } from "date-fns";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { notify } from "@/lib/notify";

export default function Grades() {
  const { can, schoolId } = useAuth();
  const { selectedYear } = useSchoolYear(); //  Année scolaire active
  const { settings } = useSettings();
  
  const [showForm, setShowForm] = useState(false);
  const [selectedGrade, setSelectedGrade] = useState(null);
  const [deleteGrade, setDeleteGrade] = useState(null);
  const [classFilter, setClassFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [trimesterFilter, setTrimesterFilter] = useState("all");
  const [gradeTypeFilter, setGradeTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  
  const [grades, setGrades] = useState([]);
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [classes, setClasses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [printTableData, setPrintTableData] = useState(null);

  // Gestion des colonnes visibles
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const saved = localStorage.getItem("grades_columns");
    return saved ? JSON.parse(saved) : ["student", "class", "subject", "grade", "type", "trimester", "actions"];
  });

  useEffect(() => {
    localStorage.setItem("grades_columns", JSON.stringify(visibleColumns));
  }, [visibleColumns]);

  useEffect(() => {
    loadData();
  }, [selectedYear]); //  Recharger quand l'année change

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [gradesRes, studentsRes, classSubjectsRes, catalogRes, classesRes] = await Promise.all([
        // Notes de l'année scolaire active
        supabase
          .from('grades')
          .select('*')
          .eq('school_year', selectedYear)
          .order('created_at', { ascending: false }),

        //  Élèves de l'année scolaire active
        supabase
          .from('students')
          .select('*')
          .eq('school_year', selectedYear),

        //  Matières affectées aux classes pour l'année active
        supabase
          .from('class_subjects')
          .select('*')
          .eq('school_year', selectedYear),

        //  Catalogue des matières (noms/codes)
        supabase
          .from('subjects')
          .select('*'),

        //  Toutes les classes (permanentes)
        supabase
          .from('classes')
          .select('*')
          .order('name')
      ]);

      const catalog = catalogRes.data || [];
      // ✅ Une matière affectée à une classe, avec son coefficient/enseignant pour l'année
      const mergedSubjects = (classSubjectsRes.data || []).map(cs => {
        const catalogSubject = catalog.find(s => s.id === cs.subject_id);
        return {
          id: cs.subject_id,
          name: catalogSubject?.name || "Matière supprimée",
          code: catalogSubject?.code,
          coefficient: cs.coefficient,
          teacher_id: cs.teacher_id,
          class_id: cs.class_id
        };
      });

      setGrades(gradesRes.data || []);
      setStudents(studentsRes.data || []);
      setSubjects(mergedSubjects);
      setClasses(classesRes.data || []);
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useRealtimeRefresh(['grades', 'students', 'class_subjects', 'subjects', 'classes'], schoolId, loadData);

  const handleDelete = async () => {
    try {
      const { error } = await supabase
        .from('grades')
        .delete()
        .eq('id', deleteGrade.id);

      if (error) throw error;

      loadData();
      setDeleteGrade(null);
    } catch (error) {
      console.error('Erreur:', error);
      notify('Erreur lors de la suppression', { variant: 'destructive' });
    }
  };

  const getStudent = (id) => students.find(s => s.id === id);
  // ✅ Le coefficient d'une matière dépend de la classe, il faut donc filtrer aussi par class_id
  const getSubject = (subjectId, classId) => subjects.find(s => s.id === subjectId && s.class_id === classId);
  const getClass = (id) => classes.find(c => c.id === id);

  // ✅ Liste dédupliquée par matière pour le filtre (une même matière peut être affectée à plusieurs classes)
  const subjectFilterOptions = Array.from(
    new Map(subjects.map(s => [s.id, s])).values()
  );

  const filteredGrades = grades.filter(g => {
    const student = getStudent(g.student_id);
    const subject = getSubject(g.subject_id, g.class_id);
    
    const matchesSearch = student 
      ? `${student.first_name} ${student.last_name}`.toLowerCase().includes(search.toLowerCase())
      : false;
    
    const matchesClass = classFilter === "all" || g.class_id === classFilter;
    const matchesSubject = subjectFilter === "all" || g.subject_id === subjectFilter;
    const matchesTrimester = trimesterFilter === "all" || g.trimester === trimesterFilter;
    const matchesType = gradeTypeFilter === "all" || g.grade_type === gradeTypeFilter;
    
    return matchesSearch && matchesClass && matchesSubject && matchesTrimester && matchesType;
  });

  const getGradeColor = (value) => {
    if (value >= 16) return "bg-emerald-100 text-emerald-700";
    if (value >= 14) return "bg-blue-100 text-blue-700";
    if (value >= 10) return "bg-amber-100 text-amber-700";
    return "bg-red-100 text-red-700";
  };

  const getGradeAppreciation = (value) => {
    if (value >= 18) return "Excellent";
    if (value >= 16) return "Très bien";
    if (value >= 14) return "Bien";
    if (value >= 12) return "Assez bien";
    if (value >= 10) return "Passable";
    if (value >= 8) return "Insuffisant";
    return "Très insuffisant";
  };

  //  Définition de toutes les colonnes possibles
  const allColumns = [
    {
      key: "student",
      label: "Élève",
      header: "Élève",
      cell: (row) => {
        const student = getStudent(row.student_id);
        return student ? (
          <div className="flex items-center gap-3">
            {student.photo_url ? (
              <img src={student.photo_url} alt="" className="w-8 h-8 rounded-full object-cover" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center text-white font-semibold text-xs">
                {student.first_name?.[0]}{student.last_name?.[0]}
              </div>
            )}
            <span className="font-medium text-slate-800">
              {student.first_name} {student.last_name}
            </span>
          </div>
        ) : "-";
      }
    },
    {
      key: "matricule",
      label: "Matricule",
      header: "Matricule",
      cell: (row) => {
        const student = getStudent(row.student_id);
        return <span className="text-sm text-slate-500">{student?.matricule || "-"}</span>;
      }
    },
    {
      key: "class",
      label: "Classe",
      header: "Classe",
      cell: (row) => {
        const classInfo = getClass(row.class_id);
        return <span className="text-slate-700">{classInfo?.name || "-"}</span>;
      }
    },
    {
      key: "subject",
      label: "Matière",
      header: "Matière",
      cell: (row) => {
        const subject = getSubject(row.subject_id, row.class_id);
        return (
          <div>
            <span className="text-slate-800 font-medium">{subject?.name || "-"}</span>
            {subject?.code && (
              <span className="text-xs text-slate-500 ml-2">({subject.code})</span>
            )}
          </div>
        );
      }
    },
    {
      key: "coefficient",
      label: "Coefficient",
      header: "Coef.",
      cell: (row) => {
        const subject = getSubject(row.subject_id, row.class_id);
        return subject?.coefficient ? (
          <Badge variant="outline" className="text-xs">
            × {subject.coefficient}
          </Badge>
        ) : "-";
      }
    },
    {
      key: "grade",
      label: "Note",
      header: "Note /20",
      cell: (row) => (
        <Badge className={getGradeColor(row.grade)}>
          {row.grade}/20
        </Badge>
      )
    },
    {
      key: "appreciation",
      label: "Appréciation",
      header: "Appréciation",
      cell: (row) => (
        <span className="text-slate-700">{getGradeAppreciation(row.grade)}</span>
      )
    },
    {
      key: "type",
      label: "Type",
      header: "Type d'évaluation",
      cell: (row) => (
        <Badge variant="outline">{row.grade_type || "-"}</Badge>
      )
    },
    {
      key: "trimester",
      label: "Trimestre",
      header: "Trimestre",
      cell: (row) => (
        <span className="text-slate-700">{row.trimester || "-"}</span>
      )
    },
    {
      key: "date",
      label: "Date",
      header: "Date",
      cell: (row) => row.date ? format(new Date(row.date), "dd/MM/yyyy") : "-"
    },
    {
      key: "school_year",
      label: "Année scolaire",
      header: "Année",
      cell: (row) => (
        <span className="text-slate-700">{row.school_year || "-"}</span>
      )
    },
    {
      key: "comment",
      label: "Commentaire",
      header: "Commentaire",
      cell: (row) => (
        <span className="text-sm text-slate-600 truncate max-w-xs block">
          {row.comment || "-"}
        </span>
      )
    },
    {
      key: "actions",
      label: "Actions",
      header: "Actions",
      cell: (row) => (
        <div className="flex items-center gap-2">
          {can('grades', 'edit') && (
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => { e.stopPropagation(); setSelectedGrade(row); setShowForm(true); }}
            >
              <Edit className="w-4 h-4 text-slate-500" />
            </Button>
          )}
          {can('grades', 'delete') && (
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => { e.stopPropagation(); setDeleteGrade(row); }}
            >
              <Trash2 className="w-4 h-4 text-red-500" />
            </Button>
          )}
        </div>
      )
    }
  ];

  //  Filtrer les colonnes à afficher
  const columns = allColumns.filter(col => visibleColumns.includes(col.key));

  const buildGradesTableRows = () => filteredGrades.map(g => {
    const student = getStudent(g.student_id);
    const subject = getSubject(g.subject_id, g.class_id);
    const classInfo = getClass(g.class_id);

    return [
      student ? `${student.first_name} ${student.last_name}` : '-',
      classInfo?.name || '-',
      subject?.name || '-',
      `${g.grade}/20`,
      getGradeAppreciation(g.grade),
      g.grade_type || '-',
      g.trimester || '-',
      g.date ? format(new Date(g.date), "dd/MM/yyyy") : '-'
    ];
  });

  const handlePrintTable = () => {
    setPrintTableData({
      title: "Relevé de notes",
      subtitleLines: [
        `Année scolaire: ${selectedYear}`,
        `Moyenne: ${stats.average}/20`,
        `Note max: ${stats.highest}/20`,
        `Note min: ${stats.lowest}/20`
      ],
      headers: ['Élève', 'Classe', 'Matière', 'Note', 'Appréciation', 'Type', 'Trim.', 'Date'],
      rows: buildGradesTableRows()
    });
  };

  //  Export PDF
  const exportPDF = () => {
    const doc = new jsPDF();

    drawPdfHeader(doc, {
      title: "RELEVÉ DE NOTES",
      subtitleLines: [
        `Date: ${new Date().toLocaleDateString("fr-FR")}`,
        `Année scolaire: ${selectedYear}`,
        `Total: ${filteredGrades.length} note(s)`
      ],
      settings
    });

    // Statistiques
    doc.setFontSize(9);
    doc.setTextColor(0);
    doc.text(`Moyenne: ${stats.average}/20`, 20, 48);
    doc.text(`Note max: ${stats.highest}/20`, 80, 48);
    doc.text(`Note min: ${stats.lowest}/20`, 140, 48);

    const tableData = buildGradesTableRows();

    const [themeR, themeG, themeB] = hexToRgb(getTheme(settings?.theme_key).primary);
    autoTable(doc, {
      startY: 54,
      head: [['Élève', 'Classe', 'Matière', 'Note', 'Appréciation', 'Type', 'Trim.', 'Date']],
      body: tableData,
      theme: 'grid',
      headStyles: {
        fillColor: [themeR, themeG, themeB],
        textColor: [255, 255, 255],
        fontSize: 9,
        fontStyle: 'bold'
      },
      bodyStyles: {
        fontSize: 8
      },
      alternateRowStyles: {
        fillColor: [245, 245, 245]
      },
      columnStyles: {
        3: { halign: 'center', fontStyle: 'bold' },
        4: { halign: 'center' },
        5: { halign: 'center' },
        6: { halign: 'center' },
        7: { halign: 'center' }
      }
    });

    drawPdfFooter(doc);
    doc.save(`notes-${selectedYear}-${Date.now()}.pdf`);
  };

  // ✅ Export CSV corrigé
  const exportCSV = () => {
    const headers = ['Élève', 'Matricule', 'Classe', 'Matière', 'Coefficient', 'Note', 'Appréciation', 'Type', 'Trimestre', 'Date', 'Année scolaire', 'Commentaire'];
    
    const rows = filteredGrades.map(g => {
      const student = getStudent(g.student_id);
      const subject = getSubject(g.subject_id, g.class_id);
      const classInfo = getClass(g.class_id);
      
      return [
        student ? `${student.first_name} ${student.last_name}` : '',
        student?.matricule || '',
        classInfo?.name || '',
        subject?.name || '',
        subject?.coefficient || '',
        g.grade,
        getGradeAppreciation(g.grade),
        g.grade_type || '',
        g.trimester || '',
        g.date ? format(new Date(g.date), "dd/MM/yyyy") : '',
        g.school_year || '',
        g.comment || ''
      ];
    });

    // ✅ Ajouter le BOM UTF-8 au début pour Excel
    const BOM = '\uFEFF';
    const csvContent = BOM + [
      headers.join(';'),
      ...rows.map(row => row.map(cell => {
        const cellStr = String(cell);
        // Échapper les caractères spéciaux
        if (cellStr.includes(';') || cellStr.includes('"') || cellStr.includes('\n')) {
          return `"${cellStr.replace(/"/g, '""')}"`;
        }
        return cellStr;
      }).join(';'))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `notes-${selectedYear}-${Date.now()}.csv`;
    link.click();
  };

  //  Calculer les statistiques
  const stats = {
    average: filteredGrades.length > 0 
      ? (filteredGrades.reduce((sum, g) => sum + g.grade, 0) / filteredGrades.length).toFixed(2)
      : 0,
    highest: filteredGrades.length > 0 
      ? Math.max(...filteredGrades.map(g => g.grade))
      : 0,
    lowest: filteredGrades.length > 0 
      ? Math.min(...filteredGrades.map(g => g.grade))
      : 0
  };

  if (!isLoading && grades.length === 0) {
    return (
      <div>
        <PageHeader title="Notes" subtitle={`Année scolaire ${selectedYear}`} />
        <EmptyState
          icon={ClipboardList}
          title="Aucune note saisie"
          description={`Aucune note enregistrée pour l'année ${selectedYear}. Commencez par saisir les notes des élèves.`}
          action={can('grades', 'create') ? () => setShowForm(true) : undefined}
          actionLabel="Ajouter une note"
        />
        <GradeForm
          open={showForm}
          onClose={() => { setShowForm(false); setSelectedGrade(null); }}
          grade={selectedGrade}
          onSave={loadData}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Notes"
        subtitle={`${grades.length} note${grades.length > 1 ? "s" : ""} enregistrée${grades.length > 1 ? "s" : ""} • Année ${selectedYear}`}
        action={() => setShowForm(true)}
        actionLabel="Ajouter une note"
      />

      {/*  Statistiques */}
      {filteredGrades.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-xl border border-blue-200">
            <p className="text-sm text-blue-700 font-medium">Moyenne générale</p>
            <p className="text-2xl font-bold text-blue-900">{stats.average}/20</p>
          </div>
          <div className="bg-gradient-to-br from-green-50 to-green-100 p-4 rounded-xl border border-green-200">
            <p className="text-sm text-green-700 font-medium">Note la plus haute</p>
            <p className="text-2xl font-bold text-green-900">{stats.highest}/20</p>
          </div>
          <div className="bg-gradient-to-br from-orange-50 to-orange-100 p-4 rounded-xl border border-orange-200">
            <p className="text-sm text-orange-700 font-medium">Note la plus basse</p>
            <p className="text-2xl font-bold text-orange-900">{stats.lowest}/20</p>
          </div>
        </div>
      )}

      {/*  Filtres */}
      <div className="flex flex-col sm:flex-row flex-wrap gap-3 mb-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Rechercher un élève..."
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="Classe" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les classes</SelectItem>
            {classes.map(c => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={subjectFilter} onValueChange={setSubjectFilter}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="Matière" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les matières</SelectItem>
            {subjectFilterOptions.map(s => (
              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={trimesterFilter} onValueChange={setTrimesterFilter}>
          <SelectTrigger className="w-full sm:w-32">
            <SelectValue placeholder="Trimestre" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous</SelectItem>
            <SelectItem value="Trimestre 1">Trim. 1</SelectItem>
            <SelectItem value="Trimestre 2">Trim. 2</SelectItem>
            <SelectItem value="Trimestre 3">Trim. 3</SelectItem>
          </SelectContent>
        </Select>

        <Select value={gradeTypeFilter} onValueChange={setGradeTypeFilter}>
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous types</SelectItem>
            <SelectItem value="Devoir">Devoir</SelectItem>
            <SelectItem value="Examen">Examen</SelectItem>
            <SelectItem value="Interrogation">Interro.</SelectItem>
            <SelectItem value="Participation">Particip.</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap gap-2 mb-6 sm:justify-end">
        <ColumnCustomizer
          columns={allColumns}
          visibleColumns={visibleColumns}
          onColumnsChange={setVisibleColumns}
        />

        <Button onClick={exportCSV} variant="outline">
          <Download className="w-4 h-4 mr-2" />
          CSV
        </Button>

        <Button onClick={exportPDF} className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
          <FileText className="w-4 h-4 mr-2" />
          PDF
        </Button>
        <Button onClick={handlePrintTable} variant="outline">
          <Printer className="w-4 h-4 mr-2" />
          Imprimer
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={filteredGrades}
        isLoading={isLoading}
        emptyMessage="Aucune note trouvée"
      />

      <GradeForm
        open={showForm}
        onClose={() => { setShowForm(false); setSelectedGrade(null); }}
        grade={selectedGrade}
        onSave={loadData}
      />

      <AlertDialog open={!!deleteGrade} onOpenChange={() => setDeleteGrade(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette note ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. La note sera définitivement supprimée.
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

      {printTableData && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4" onClick={() => setPrintTableData(null)}>
          <div className="bg-white rounded-lg max-w-5xl w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <PrintableTable
              title={printTableData.title}
              subtitleLines={printTableData.subtitleLines}
              headers={printTableData.headers}
              rows={printTableData.rows}
              onClose={() => setPrintTableData(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}