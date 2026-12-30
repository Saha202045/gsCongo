import React, { useState, useEffect, useRef } from "react";
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useSettings } from '@/contexts/SettingsContext';
import { drawPdfHeader, drawPdfFooter, hexToRgb } from "@/lib/pdfBranding";
import PrintableTable from "@/components/common/PrintableTable";
import { getTheme } from "@/lib/themes";
import { supabase } from "@/lib/supabase";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import PageHeader from "@/components/common/PageHeader";
import DataTable from "@/components/common/DataTable";
import EmptyState from "@/components/common/EmptyState";
import StudentForm from "@/components/students/StudentForm";
import StudentImportDialog from "@/components/students/StudentImportDialog";
import ColumnCustomizer from "@/components/common/ColumnCustomizer";
import { GraduationCap, Search, Edit, Trash2, Download, FileText, Printer, Upload } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { format } from "date-fns";
import {jsPDF} from "jspdf";
import autoTable from "jspdf-autotable";
import { notify } from "@/lib/notify";
import { formatAmount } from "@/lib/formatNumber";

export default function Students() {
  const { can, schoolId } = useAuth();
  const { selectedYear } = useSchoolYear();
  const { settings } = useSettings();
  const [showForm, setShowForm] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [deleteStudent, setDeleteStudent] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  
  // États pour les données
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [payments, setPayments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [printTableData, setPrintTableData] = useState(null);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const importDialogRef = useRef(null);

  // Gestion des colonnes visibles
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const saved = localStorage.getItem("students_columns");
    return saved ? JSON.parse(saved) : ["photo", "last_name", "first_name", "matricule", "class", "parent", "status", "actions"];
  });

  useEffect(() => {
    localStorage.setItem("students_columns", JSON.stringify(visibleColumns));
  }, [visibleColumns]);

  useEffect(() => {
    loadData();
  }, [selectedYear]); // ✅ Recharger quand l'année change

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [studentsRes, classesRes, paymentsRes] = await Promise.all([
      supabase.from('students').select('*').eq('school_year', selectedYear).order('last_name'),
      supabase.from('classes').select('*').order('name'), // ✅ RETIRER le filtre school_year
      supabase.from('payments').select('*').eq('school_year', selectedYear)
    ]);

      setStudents(studentsRes.data || []);
      setClasses(classesRes.data || []);
      setPayments(paymentsRes.data || []);
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useRealtimeRefresh(['students', 'classes', 'payments'], schoolId, loadData);

  const handleDelete = async () => {
    try {
      const { error } = await supabase
        .from('students')
        .delete()
        .eq('id', deleteStudent.id);

      if (error) throw error;

      loadData();
      setDeleteStudent(null);
    } catch (error) {
      console.error('Erreur:', error);
      notify('Erreur lors de la suppression', { variant: 'destructive' });
    }
  };

  const toggleSelectOne = (id, checked) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  };

  const toggleSelectAll = (checked) => {
    setSelectedIds(checked ? new Set(filteredStudents.map(s => s.id)) : new Set());
  };

  const handleBulkDelete = async () => {
    try {
      const { error } = await supabase
        .from('students')
        .delete()
        .in('id', [...selectedIds]);

      if (error) throw error;

      setSelectedIds(new Set());
      setShowBulkDeleteDialog(false);
      loadData();
    } catch (error) {
      console.error('Erreur:', error);
      notify('Erreur lors de la suppression', { variant: 'destructive' });
    }
  };

  const filteredStudents = students.filter(s => {
    const matchesSearch = `${s.first_name} ${s.last_name} ${s.matricule || ''}`.toLowerCase().includes(search.toLowerCase());
    const matchesClass = classFilter === "all" || s.class_id === classFilter;
    return matchesSearch && matchesClass;
  });

  useEffect(() => {
    setSelectedIds(new Set());
  }, [search, classFilter, selectedYear]);

  const getClassName = (classId) => {
    if (!classId) return "-";
    const cls = classes.find(c => c.id === classId);
    return cls?.name || "-";
  };

  const statusColors = {
    Actif: "bg-emerald-100 text-emerald-700",
    Inactif: "bg-slate-100 text-slate-700",
    Transféré: "bg-amber-100 text-amber-700",
    Diplômé: "bg-blue-100 text-blue-700"
  };

  // ✅ Calcul des paiements d'un élève
  /*const getStudentPayments = (studentId) => {
    const studentPayments = payments.filter(p => p.student_id === studentId && p.payment_type === "Scolarité");
    const totalPaid = studentPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const cls = classes.find(c => c.id === students.find(s => s.id === studentId)?.class_id);
    const expected = cls?.tuition_fee || 0;
    return {
      totalPaid,
      expected,
      remaining: Math.max(0, expected - totalPaid)
    };
  };*/

    const getStudentPayments = (studentId) => {
    const studentPayments = payments.filter(p => p.student_id === studentId && p.payment_type === "Scolarité");
    
    // ✅ DÉBOGAGE TEMPORAIRE
    if (studentPayments.length > 0) {
      console.log("Paiements trouvés pour élève:", studentId);
      console.log("Nombre de paiements:", studentPayments.length);
      console.log("Détails:", studentPayments);
    }
    
    const totalPaid = studentPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const cls = classes.find(c => c.id === students.find(s => s.id === studentId)?.class_id);
    const expected = cls?.tuition_fee || 0;
    
    console.log("Total payé calculé:", totalPaid); // ✅ DÉBOGAGE
    
    return {
      totalPaid,
      expected,
      remaining: Math.max(0, expected - totalPaid)
    };
  };

  // ✅ Définition de toutes les colonnes possibles
  const allColumns = [
    {
      key: "photo",
      label: "Photo",
      header: "Photo",
      cell: (row) => (
        row.photo_url ? (
          <img src={row.photo_url} alt="" className="w-10 h-10 rounded-full object-cover" />
        ) : (
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center text-white font-semibold text-sm">
            {row.first_name?.[0]}{row.last_name?.[0]}
          </div>
        )
      )
    },
    {
      key: "last_name",
      label: "Nom",
      header: "Nom",
      cell: (row) => <span className="font-medium text-slate-800">{row.last_name}</span>
    },
    {
      key: "first_name",
      label: "Prénom",
      header: "Prénom",
      cell: (row) => <span className="text-slate-700">{row.first_name}</span>
    },
    {
      key: "name",
      label: "Nom complet",
      header: "Nom complet",
      cell: (row) => <span className="font-medium text-slate-800">{row.first_name} {row.last_name}</span>
    },
    {
      key: "matricule",
      label: "Matricule",
      header: "Matricule",
      cell: (row) => <span className="text-sm text-slate-500">{row.matricule || "-"}</span>
    },
    {
      key: "class",
      label: "Classe",
      header: "Classe",
      cell: (row) => <span className="text-slate-600">{getClassName(row.class_id)}</span>
    },
    {
      key: "gender",
      label: "Genre",
      header: "Genre",
      cell: (row) => <span className="text-slate-600">{row.gender}</span>
    },
    {
      key: "birth_date",
      label: "Date de naissance",
      header: "Date de naissance",
      cell: (row) => row.birth_date ? format(new Date(row.birth_date), "dd/MM/yyyy") : "-"
    },
    {
      key: "parent",
      label: "Parent",
      header: "Parent",
      cell: (row) => (
        <div>
          <p className="text-slate-800">{row.parent_name || "-"}</p>
          <p className="text-sm text-slate-500">{row.parent_phone}</p>
        </div>
      )
    },
    {
      key: "parent_name",
      label: "Nom parent",
      header: "Nom parent",
      cell: (row) => <span className="text-slate-700">{row.parent_name || "-"}</span>
    },
    {
      key: "parent_phone",
      label: "Tél. parent",
      header: "Téléphone parent",
      cell: (row) => <span className="text-slate-700">{row.parent_phone || "-"}</span>
    },
    {
      key: "parent_email",
      label: "Email parent",
      header: "Email parent",
      cell: (row) => <span className="text-slate-700">{row.parent_email || "-"}</span>
    },
    {
      key: "address",
      label: "Adresse",
      header: "Adresse",
      cell: (row) => <span className="text-slate-700">{row.address || "-"}</span>
    },
    {
      key: "total_paid",
      label: "Total payé",
      header: "Total payé",
      cell: (row) => {
        const { totalPaid } = getStudentPayments(row.id);
        return <span className="font-medium text-emerald-600">{formatAmount(totalPaid)} F</span>;
      }
    },
    {
      key: "remaining",
      label: "Reste à payer",
      header: "Reste à payer",
      cell: (row) => {
        const { remaining } = getStudentPayments(row.id);
        return <span className="font-medium text-orange-600">{formatAmount(remaining)} F</span>;
      }
    },
    {
      key: "enrollment_date",
      label: "Date d'inscription",
      header: "Date d'inscription",
      cell: (row) => row.enrollment_date ? format(new Date(row.enrollment_date), "dd/MM/yyyy") : "-"
    },
    {
      key: "school_year",
      label: "Année scolaire",
      header: "Année scolaire",
      cell: (row) => <span className="text-slate-700">{row.school_year || "-"}</span>
    },
    {
      key: "status",
      label: "Statut",
      header: "Statut",
      cell: (row) => <Badge className={statusColors[row.status]}>{row.status}</Badge>
    },
    {
      key: "actions",
      label: "Actions",
      header: "Actions",
      cell: (row) => (
        <div className="flex items-center gap-2">
          {can('students', 'edit') && (
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => { e.stopPropagation(); setSelectedStudent(row); setShowForm(true); }}
            >
              <Edit className="w-4 h-4 text-slate-500" />
            </Button>
          )}
          {can('students', 'delete') && (
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => { e.stopPropagation(); setDeleteStudent(row); }}
            >
              <Trash2 className="w-4 h-4 text-red-500" />
            </Button>
          )}
        </div>
      )
    }
  ];

  // ✅ Filtrer les colonnes à afficher
  const columns = allColumns.filter(col => visibleColumns.includes(col.key));

  const allFilteredSelected = filteredStudents.length > 0 && filteredStudents.every(s => selectedIds.has(s.id));
  const someFilteredSelected = filteredStudents.some(s => selectedIds.has(s.id));

  const tableColumns = can('students', 'delete') ? [
    {
      key: "select",
      header: (
        <Checkbox
          checked={allFilteredSelected ? true : (someFilteredSelected ? "indeterminate" : false)}
          onCheckedChange={(checked) => toggleSelectAll(!!checked)}
          aria-label="Tout sélectionner"
        />
      ),
      cell: (row) => (
        <Checkbox
          checked={selectedIds.has(row.id)}
          onCheckedChange={(checked) => toggleSelectOne(row.id, !!checked)}
          onClick={(e) => e.stopPropagation()}
          aria-label="Sélectionner"
        />
      )
    },
    ...columns
  ] : columns;

  // ✅ Colonnes/lignes texte partagées entre l'export PDF et l'impression
  const buildStudentsExportColumns = () => columns.filter(col => col.key !== 'actions' && col.key !== 'photo');

  const buildStudentsTableRows = (exportColumns) => filteredStudents.map(student => {
    return exportColumns.map(col => {
      // Extraire le texte de la cellule
      const cellContent = col.cell(student);

      // Gérer différents types de contenu
      if (typeof cellContent === 'string' || typeof cellContent === 'number') {
        return cellContent;
      }

      // Pour les éléments React, extraire le texte
      if (cellContent?.props?.children) {
        const children = cellContent.props.children;
        if (Array.isArray(children)) {
          return children.map(child => {
            if (typeof child === 'string' || typeof child === 'number') return child;
            if (child?.props?.children) return child.props.children;
            return '';
          }).join(' ');
        }
        return String(children);
      }

      return '-';
    });
  });

  const handlePrintTable = () => {
    const exportColumns = buildStudentsExportColumns();
    setPrintTableData({
      title: "Liste des élèves",
      subtitleLines: [`Année scolaire: ${selectedYear}`, `Total: ${filteredStudents.length} élève(s)`],
      headers: exportColumns.map(col => col.label),
      rows: buildStudentsTableRows(exportColumns)
    });
  };

  // ✅ Export PDF corrigé
  const exportPDF = () => {
    const doc = new jsPDF();

    drawPdfHeader(doc, {
      title: "LISTE DES ÉLÈVES",
      subtitleLines: [
        `Date: ${new Date().toLocaleDateString("fr-FR")}`,
        `Année scolaire: ${selectedYear}`,
        `Total: ${filteredStudents.length} élève(s)`
      ],
      settings
    });

    const exportColumns = buildStudentsExportColumns();
    const headers = exportColumns.map(col => col.label);
    const tableData = buildStudentsTableRows(exportColumns);
    // ✅ Configuration autoTable améliorée
    // ✅ Générer le PDF avec autoTable
    const [themeR, themeG, themeB] = hexToRgb(getTheme(settings?.theme_key).primary);
    autoTable(doc, {
      startY: 46,
      head: [headers],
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
      }
    });

    drawPdfFooter(doc);
    doc.save(`eleves-${selectedYear}-${Date.now()}.pdf`);
  };

    // ✅ Export CSV avec colonnes personnalisées
  const exportCSV = () => {
    // ✅ Utiliser les colonnes visibles (sans "actions" et "photo")
    const exportColumns = columns.filter(col => col.key !== 'actions' && col.key !== 'photo');
    
    // ✅ En-têtes dynamiques
    const headers = exportColumns.map(col => col.label);
    
    // ✅ Données dynamiques
    const rows = filteredStudents.map(student => {
      return exportColumns.map(col => {
        // Extraire le texte de la cellule
        const cellContent = col.cell(student);
        
        // Gérer différents types de contenu
        if (typeof cellContent === 'string' || typeof cellContent === 'number') {
          return cellContent;
        }
        
        // Pour les éléments React, extraire le texte
        if (cellContent?.props?.children) {
          const children = cellContent.props.children;
          if (Array.isArray(children)) {
            return children.map(child => {
              if (typeof child === 'string' || typeof child === 'number') return child;
              if (child?.props?.children) return child.props.children;
              return '';
            }).join(' ');
          }
          return String(children);
        }
        
        return '';
      });
    });

    // ✅ Ajouter le BOM UTF-8 au début pour Excel
    const BOM = '\uFEFF';
    const csvContent = BOM + [
      headers.join(';'),
      ...rows.map(row => row.map(cell => {
        const cellStr = String(cell);
        if (cellStr.includes(';') || cellStr.includes('"') || cellStr.includes('\n')) {
          return `"${cellStr.replace(/"/g, '""')}"`;
        }
        return cellStr;
      }).join(';'))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `eleves-${selectedYear}-${Date.now()}.csv`;
    link.click();
  };
  // ✅ EmptyState si pas d'élèves
  if (!isLoading && students.length === 0) {
    return (
      <div>
        <PageHeader title="Élèves" subtitle={`Année scolaire ${selectedYear}`} />
        <EmptyState
          icon={GraduationCap}
          title="Aucun élève inscrit"
          description={`Aucun élève trouvé pour l'année ${selectedYear}. Commencez par ajouter votre premier élève, ou importez-en plusieurs à la fois.`}
          action={can('students', 'create') ? () => setShowForm(true) : undefined}
          actionLabel="Ajouter un élève"
        />
        {can('students', 'create') && (
          <div className="flex justify-center mt-4">
            <Button variant="outline" onClick={() => setShowImportDialog(true)}>
              <Upload className="w-4 h-4 mr-2" />
              Importer plusieurs élèves (CSV)
            </Button>
          </div>
        )}
        <StudentForm
          open={showForm}
          onClose={() => { setShowForm(false); setSelectedStudent(null); }}
          student={selectedStudent}
          onSave={() => { loadData(); importDialogRef.current?.markResolved(selectedStudent?.id); }}
        />
        <StudentImportDialog
          ref={importDialogRef}
          open={showImportDialog}
          onClose={() => setShowImportDialog(false)}
          classes={classes}
          selectedYear={selectedYear}
          onImported={loadData}
          onEditStudent={(student) => {
            // Ne pas fermer la fenêtre d'import : on y revient après avoir complété cet élève,
            // pour pouvoir enchaîner sur les autres lignes incomplètes.
            setSelectedStudent(student);
            setShowForm(true);
          }}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Élèves"
        subtitle={`${students.length} élève${students.length > 1 ? "s" : ""} inscrit${students.length > 1 ? "s" : ""} • Année ${selectedYear}`}
        action={can('students', 'create') ? () => setShowForm(true) : undefined}
        actionLabel="Ajouter un élève"
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-3">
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
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue placeholder="Filtrer par classe" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les classes</SelectItem>
            {classes.map(c => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap gap-2 mb-6 sm:justify-end">
        <ColumnCustomizer
          columns={allColumns}
          visibleColumns={visibleColumns}
          onColumnsChange={setVisibleColumns}
        />
        {can('students', 'create') && (
          <Button onClick={() => setShowImportDialog(true)} variant="outline">
            <Upload className="w-4 h-4 mr-2" />
            Importer
          </Button>
        )}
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
        {can('students', 'delete') && selectedIds.size > 0 && (
          <Button onClick={() => setShowBulkDeleteDialog(true)} variant="destructive">
            <Trash2 className="w-4 h-4 mr-2" />
            Supprimer la sélection ({selectedIds.size})
          </Button>
        )}
      </div>

      <DataTable
        columns={tableColumns}
        data={filteredStudents}
        isLoading={isLoading}
        emptyMessage="Aucun élève trouvé"
      />

      <StudentForm
        open={showForm}
        onClose={() => { setShowForm(false); setSelectedStudent(null); }}
        student={selectedStudent}
        onSave={() => { loadData(); importDialogRef.current?.markResolved(selectedStudent?.id); }}
      />

      <StudentImportDialog
        ref={importDialogRef}
        open={showImportDialog}
        onClose={() => setShowImportDialog(false)}
        classes={classes}
        selectedYear={selectedYear}
        onImported={loadData}
        onEditStudent={(student) => {
          // Ne pas fermer la fenêtre d'import : on y revient après avoir complété cet élève,
          // pour pouvoir enchaîner sur les autres lignes incomplètes.
          setSelectedStudent(student);
          setShowForm(true);
        }}
      />

      <AlertDialog open={!!deleteStudent} onOpenChange={() => setDeleteStudent(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cet élève ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. Toutes les données de {deleteStudent?.first_name} {deleteStudent?.last_name} seront supprimées.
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

      <AlertDialog open={showBulkDeleteDialog} onOpenChange={setShowBulkDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {selectedIds.size} élève{selectedIds.size > 1 ? "s" : ""} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. Toutes les données des élèves sélectionnés seront supprimées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkDelete} className="bg-red-500 hover:bg-red-600">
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