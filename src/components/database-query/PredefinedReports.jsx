import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useSchoolYear } from "@/contexts/SchoolYearContext";
import { useSettings } from "@/contexts/SettingsContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Wallet, Users, GraduationCap, Briefcase, ArrowLeft, Printer, FileText, Download, Play } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import PrintableTable from "@/components/common/PrintableTable";
import PrintPreviewModal from "@/components/common/PrintPreviewModal";
import { drawPdfHeader, drawPdfFooter, hexToRgb } from "@/lib/pdfBranding";
import { getTheme } from "@/lib/themes";
import { downloadCSV } from "@/lib/csv";
import { formatAmount } from "@/lib/formatNumber";

const TRIMESTERS = ["Trimestre 1", "Trimestre 2", "Trimestre 3"];
const PAYMENT_METHODS = ["Espèces", "Chèque", "Virement", "Carte bancaire", "Mobile Money"];
const STUDENT_STATUSES = ["Actif", "Inactif", "Transféré", "Diplômé"];
const TEACHER_STATUSES = ["Actif", "Inactif", "Congé"];
const TRIMESTER_DEADLINE_FIELDS = {
  "Trimestre 1": "trimester1_deadline",
  "Trimestre 2": "trimester2_deadline",
  "Trimestre 3": "trimester3_deadline"
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function firstDayOfMonthStr() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

function parseLocalDate(dateStr) {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day);
}

const REPORT_CATEGORIES = [
  {
    key: "payments",
    label: "Paiements",
    icon: Wallet,
    reports: [
      {
        key: "payments_received",
        label: "Paiements encaissés",
        description: "Liste des paiements enregistrés sur une période, avec total et répartition par mode de paiement.",
        filters: ["dateRange", "class", "method"]
      },
      {
        key: "unpaid",
        label: "Impayés / échéances",
        description: "Élèves pour qui aucun paiement de scolarité n'est enregistré sur un trimestre dont l'échéance est fixée.",
        filters: ["trimester", "class"]
      }
    ]
  },
  {
    key: "students",
    label: "Élèves",
    icon: Users,
    reports: [
      {
        key: "class_counts",
        label: "Effectifs par classe",
        description: "Nombre d'élèves actifs par classe, comparé à la capacité d'accueil.",
        filters: []
      },
      {
        key: "student_list",
        label: "Liste des élèves",
        description: "Liste filtrable des élèves (classe, statut).",
        filters: ["class", "status"]
      }
    ]
  },
  {
    key: "grades",
    label: "Notes / moyennes",
    icon: GraduationCap,
    reports: [
      {
        key: "class_averages",
        label: "Moyennes par classe",
        description: "Moyenne générale pondérée de chaque élève d'une classe pour un trimestre, classée par rang.",
        filters: ["classRequired", "trimesterRequired"]
      }
    ]
  },
  {
    key: "teachers",
    label: "Enseignants",
    icon: Briefcase,
    reports: [
      {
        key: "teacher_list",
        label: "Liste des enseignants",
        description: "Liste des enseignants avec coordonnées, statut et nombre de matières assignées.",
        filters: ["teacherStatus"]
      }
    ]
  }
];

const ALL_REPORTS = REPORT_CATEGORIES.flatMap(c => c.reports.map(r => ({ ...r, categoryKey: c.key, categoryLabel: c.label })));

export default function PredefinedReports() {
  const { selectedYear } = useSchoolYear();
  const { settings } = useSettings();

  const [isLoading, setIsLoading] = useState(true);
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [classSubjects, setClassSubjects] = useState([]);
  const [payments, setPayments] = useState([]);
  const [grades, setGrades] = useState([]);
  const [deadlines, setDeadlines] = useState([]);

  const [selectedReportKey, setSelectedReportKey] = useState(null);
  const [filters, setFilters] = useState({});
  const [results, setResults] = useState(null);
  const [reportMessage, setReportMessage] = useState("");
  const [printData, setPrintData] = useState(null);

  useEffect(() => {
    loadData();
  }, [selectedYear]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [classesRes, studentsRes, teachersRes, subjectsRes, classSubjectsRes, paymentsRes, gradesRes, deadlinesRes] = await Promise.all([
        supabase.from("classes").select("*").order("name"),
        supabase.from("students").select("*").eq("school_year", selectedYear),
        supabase.from("teachers").select("*"),
        supabase.from("subjects").select("*"),
        supabase.from("class_subjects").select("*").eq("school_year", selectedYear),
        supabase.from("payments").select("*").eq("school_year", selectedYear),
        supabase.from("grades").select("*").eq("school_year", selectedYear),
        supabase.from("class_payment_deadlines").select("*").eq("school_year", selectedYear)
      ]);

      setClasses(classesRes.data || []);
      setStudents(studentsRes.data || []);
      setTeachers(teachersRes.data || []);
      setSubjects(subjectsRes.data || []);
      setClassSubjects(classSubjectsRes.data || []);
      setPayments(paymentsRes.data || []);
      setGrades(gradesRes.data || []);
      setDeadlines(deadlinesRes.data || []);
    } catch (error) {
      console.error("Erreur chargement rapports:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const getClassName = (classId) => classes.find(c => c.id === classId)?.name || "-";
  const getStudentName = (studentId) => {
    const s = students.find(x => x.id === studentId);
    return s ? `${s.first_name} ${s.last_name}` : "Élève inconnu";
  };

  const selectReport = (report) => {
    setSelectedReportKey(report.key);
    setResults(null);
    setReportMessage("");
    setFilters({
      dateFrom: firstDayOfMonthStr(),
      dateTo: todayStr(),
      classId: "all",
      method: "all",
      trimester: TRIMESTERS[0],
      status: "Actif",
      teacherStatus: "all"
    });
  };

  const backToList = () => {
    setSelectedReportKey(null);
    setResults(null);
    setReportMessage("");
  };

  const currentReport = ALL_REPORTS.find(r => r.key === selectedReportKey);

  const generatePaymentsReceived = () => {
    let rows = payments.filter(p => p.payment_date >= filters.dateFrom && p.payment_date <= filters.dateTo);
    if (filters.classId !== "all") {
      rows = rows.filter(p => {
        const student = students.find(s => s.id === p.student_id);
        return student?.class_id === filters.classId;
      });
    }
    if (filters.method !== "all") {
      rows = rows.filter(p => p.payment_method === filters.method);
    }

    const total = rows.reduce((sum, p) => sum + (p.amount || 0), 0);
    const byMethod = rows.reduce((acc, p) => {
      const key = p.payment_method || "Non précisé";
      acc[key] = (acc[key] || 0) + (p.amount || 0);
      return acc;
    }, {});

    const breakdownLine = Object.entries(byMethod).map(([m, amt]) => `${m}: ${formatAmount(amt)} F`).join(" • ");

    return {
      title: "Paiements encaissés",
      subtitleLines: [
        `Du ${parseLocalDate(filters.dateFrom).toLocaleDateString("fr-FR")} au ${parseLocalDate(filters.dateTo).toLocaleDateString("fr-FR")}`,
        `${rows.length} paiement(s) • Total: ${formatAmount(total)} FCFA`,
        breakdownLine
      ].filter(Boolean),
      headers: ["Élève", "Classe", "Type", "Mode", "Montant", "Date", "N° Reçu"],
      rows: rows.map(p => [
        getStudentName(p.student_id),
        getClassName(students.find(s => s.id === p.student_id)?.class_id),
        p.payment_type || "-",
        p.payment_method || "-",
        `${formatAmount(p.amount)} F`,
        parseLocalDate(p.payment_date).toLocaleDateString("fr-FR"),
        p.receipt_number || "-"
      ])
    };
  };

  const generateUnpaid = () => {
    const trimestersToCheck = filters.trimester === "all" ? TRIMESTERS : [filters.trimester];
    let targetStudents = students.filter(s => s.status === "Actif");
    if (filters.classId !== "all") {
      targetStudents = targetStudents.filter(s => s.class_id === filters.classId);
    }

    const rows = [];
    targetStudents.forEach(student => {
      const cls = classes.find(c => c.id === student.class_id);
      const tuitionFee = cls?.tuition_fee || 0;
      if (tuitionFee <= 0) return;

      const classDeadlines = deadlines.find(d => d.class_id === student.class_id);
      if (!classDeadlines) return;

      trimestersToCheck.forEach(trimester => {
        const deadlineValue = classDeadlines[TRIMESTER_DEADLINE_FIELDS[trimester]];
        if (!deadlineValue) return;

        const hasPayment = payments.some(p => p.student_id === student.id && p.trimester === trimester && p.payment_type === "Scolarité");
        if (hasPayment) return;

        const isOverdue = parseLocalDate(deadlineValue) < new Date(new Date().setHours(0, 0, 0, 0));
        rows.push([
          getStudentName(student.id),
          cls?.name || "-",
          trimester,
          parseLocalDate(deadlineValue).toLocaleDateString("fr-FR"),
          `${formatAmount(tuitionFee)} F`,
          isOverdue ? "En retard" : "À venir"
        ]);
      });
    });

    return {
      title: "Impayés / échéances",
      subtitleLines: [`${rows.length} échéance(s) non réglée(s)`],
      headers: ["Élève", "Classe", "Trimestre", "Échéance", "Montant attendu", "Statut"],
      rows
    };
  };

  const generateClassCounts = () => {
    const activeStudents = students.filter(s => s.status === "Actif");
    const rows = classes.map(cls => {
      const count = activeStudents.filter(s => s.class_id === cls.id).length;
      const remaining = cls.capacity ? Math.max(0, cls.capacity - count) : "-";
      return [cls.name, cls.level || "-", cls.capacity || "-", count, remaining];
    });

    return {
      title: "Effectifs par classe",
      subtitleLines: [`${classes.length} classe(s) • ${activeStudents.length} élève(s) actif(s)`],
      headers: ["Classe", "Niveau", "Capacité", "Effectif", "Places restantes"],
      rows
    };
  };

  const generateStudentList = () => {
    let rows = [...students];
    if (filters.classId !== "all") rows = rows.filter(s => s.class_id === filters.classId);
    if (filters.status !== "all") rows = rows.filter(s => s.status === filters.status);

    rows.sort((a, b) => `${a.last_name}${a.first_name}`.localeCompare(`${b.last_name}${b.first_name}`));

    return {
      title: "Liste des élèves",
      subtitleLines: [`${rows.length} élève(s)`],
      headers: ["Matricule", "Prénom", "Nom", "Genre", "Classe", "Statut"],
      rows: rows.map(s => [
        s.matricule || "-",
        s.first_name,
        s.last_name,
        s.gender || "-",
        getClassName(s.class_id),
        s.status
      ])
    };
  };

  const generateClassAverages = () => {
    if (!filters.classId || filters.classId === "all") {
      setReportMessage("Sélectionnez une classe pour générer ce rapport.");
      return null;
    }

    const classStudents = students.filter(s => s.class_id === filters.classId && s.status === "Actif");
    const classSubjectRows = classSubjects
      .filter(cs => cs.class_id === filters.classId)
      .map(cs => ({ ...cs, name: subjects.find(s => s.id === cs.subject_id)?.name || "Matière supprimée" }));

    const studentAverages = classStudents.map(student => {
      const studentGrades = grades.filter(g => g.student_id === student.id && g.trimester === filters.trimester && g.class_id === filters.classId);

      let totalWeighted = 0;
      let totalCoef = 0;
      const subjectIds = [...new Set(studentGrades.map(g => g.subject_id))];
      subjectIds.forEach(subjectId => {
        const subject = classSubjectRows.find(s => s.subject_id === subjectId);
        const subjectGrades = studentGrades.filter(g => g.subject_id === subjectId).map(g => g.grade);
        if (subjectGrades.length > 0 && subject) {
          const avg = subjectGrades.reduce((a, b) => a + b, 0) / subjectGrades.length;
          totalWeighted += avg * (subject.coefficient || 1);
          totalCoef += (subject.coefficient || 1);
        }
      });

      const average = totalCoef > 0 ? totalWeighted / totalCoef : null;
      return { student, average };
    });

    studentAverages.sort((a, b) => (b.average ?? -1) - (a.average ?? -1));

    const withAverage = studentAverages.filter(s => s.average !== null);
    const classAverage = withAverage.length > 0
      ? withAverage.reduce((sum, s) => sum + s.average, 0) / withAverage.length
      : null;

    return {
      title: "Moyennes par classe",
      subtitleLines: [
        `${getClassName(filters.classId)} • ${filters.trimester}`,
        classAverage !== null ? `Moyenne de classe: ${classAverage.toFixed(2)}/20` : "Aucune note enregistrée"
      ],
      headers: ["Rang", "Prénom", "Nom", "Moyenne /20"],
      rows: studentAverages.map((s, i) => [
        i + 1,
        s.student.first_name,
        s.student.last_name,
        s.average !== null ? s.average.toFixed(2) : "-"
      ])
    };
  };

  const generateTeacherList = () => {
    let rows = [...teachers];
    if (filters.teacherStatus !== "all") rows = rows.filter(t => t.status === filters.teacherStatus);
    rows.sort((a, b) => `${a.last_name}${a.first_name}`.localeCompare(`${b.last_name}${b.first_name}`));

    return {
      title: "Liste des enseignants",
      subtitleLines: [`${rows.length} enseignant(s)`],
      headers: ["Prénom", "Nom", "Email", "Téléphone", "Statut", "Matières assignées"],
      rows: rows.map(t => {
        const subjectCount = new Set(classSubjects.filter(cs => cs.teacher_id === t.id).map(cs => cs.subject_id)).size;
        return [t.first_name, t.last_name, t.email || "-", t.phone || "-", t.status, subjectCount];
      })
    };
  };

  const GENERATORS = {
    payments_received: generatePaymentsReceived,
    unpaid: generateUnpaid,
    class_counts: generateClassCounts,
    student_list: generateStudentList,
    class_averages: generateClassAverages,
    teacher_list: generateTeacherList
  };

  const handleGenerate = () => {
    setReportMessage("");
    const generator = GENERATORS[selectedReportKey];
    if (!generator) return;
    const output = generator();
    if (output) setResults(output);
  };

  const handlePrint = () => {
    if (!results) return;
    setPrintData(results);
  };

  const handlePDF = () => {
    if (!results) return;
    const doc = new jsPDF();
    const startY = drawPdfHeader(doc, { title: results.title.toUpperCase(), subtitleLines: results.subtitleLines, settings });
    const [themeR, themeG, themeB] = hexToRgb(getTheme(settings?.theme_key).primary);
    autoTable(doc, {
      startY,
      head: [results.headers],
      body: results.rows,
      theme: "grid",
      headStyles: { fillColor: [themeR, themeG, themeB], textColor: [255, 255, 255], fontSize: 9, fontStyle: "bold" },
      bodyStyles: { fontSize: 8 }
    });
    drawPdfFooter(doc);
    doc.save(`${selectedReportKey}-${Date.now()}.pdf`);
  };

  const handleCSV = () => {
    if (!results) return;
    downloadCSV(`${selectedReportKey}-${Date.now()}.csv`, results.headers, results.rows);
  };

  if (isLoading) {
    return <div className="text-center py-12 text-slate-500">Chargement...</div>;
  }

  if (!selectedReportKey) {
    return (
      <div className="space-y-6">
        {REPORT_CATEGORIES.map(category => {
          const Icon = category.icon;
          return (
            <Card key={category.key} className="p-6">
              <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
                <Icon className="w-5 h-5 text-[var(--brand-primary)]" />
                {category.label}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {category.reports.map(report => (
                  <button
                    key={report.key}
                    onClick={() => selectReport(report)}
                    className="text-left p-4 rounded-xl border-2 border-slate-200 hover:border-[var(--brand-primary)] hover:bg-blue-50 transition-all"
                  >
                    <p className="font-medium text-slate-800">{report.label}</p>
                    <p className="text-xs text-slate-500 mt-1">{report.description}</p>
                  </button>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Button variant="ghost" onClick={backToList} className="text-slate-500">
        <ArrowLeft className="w-4 h-4 mr-2" />
        Retour aux rapports
      </Button>

      <Card className="p-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-1">{currentReport.label}</h3>
        <p className="text-sm text-slate-500 mb-4">{currentReport.description}</p>

        <div className="flex flex-wrap items-end gap-4 mb-4">
          {currentReport.filters.includes("dateRange") && (
            <>
              <div>
                <Label>Du</Label>
                <Input type="date" value={filters.dateFrom} onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })} />
              </div>
              <div>
                <Label>Au</Label>
                <Input type="date" value={filters.dateTo} onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })} />
              </div>
            </>
          )}

          {(currentReport.filters.includes("class") || currentReport.filters.includes("classRequired")) && (
            <div>
              <Label>Classe</Label>
              <Select value={filters.classId} onValueChange={(v) => setFilters({ ...filters, classId: v })}>
                <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {currentReport.filters.includes("class") && <SelectItem value="all">Toutes les classes</SelectItem>}
                  {classes.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {(currentReport.filters.includes("trimester") || currentReport.filters.includes("trimesterRequired")) && (
            <div>
              <Label>Trimestre</Label>
              <Select value={filters.trimester} onValueChange={(v) => setFilters({ ...filters, trimester: v })}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {currentReport.filters.includes("trimester") && <SelectItem value="all">Tous</SelectItem>}
                  {TRIMESTERS.map(t => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {currentReport.filters.includes("method") && (
            <div>
              <Label>Mode de paiement</Label>
              <Select value={filters.method} onValueChange={(v) => setFilters({ ...filters, method: v })}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les modes</SelectItem>
                  {PAYMENT_METHODS.map(m => (
                    <SelectItem key={m} value={m}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {currentReport.filters.includes("status") && (
            <div>
              <Label>Statut</Label>
              <Select value={filters.status} onValueChange={(v) => setFilters({ ...filters, status: v })}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  {STUDENT_STATUSES.map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {currentReport.filters.includes("teacherStatus") && (
            <div>
              <Label>Statut</Label>
              <Select value={filters.teacherStatus} onValueChange={(v) => setFilters({ ...filters, teacherStatus: v })}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  {TEACHER_STATUSES.map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <Button onClick={handleGenerate} className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
            <Play className="w-4 h-4 mr-2" />
            Générer
          </Button>
        </div>

        {reportMessage && <p className="text-sm text-amber-600">{reportMessage}</p>}
      </Card>

      {results && (
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <div>
              <h3 className="font-semibold text-slate-800">{results.title}</h3>
              <p className="text-xs text-slate-500">{results.subtitleLines.join(" • ")}</p>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleCSV} variant="outline" size="sm">
                <Download className="w-4 h-4 mr-2" />
                CSV
              </Button>
              <Button onClick={handlePDF} variant="outline" size="sm">
                <FileText className="w-4 h-4 mr-2" />
                PDF
              </Button>
              <Button onClick={handlePrint} size="sm" className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
                <Printer className="w-4 h-4 mr-2" />
                Imprimer
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b">
                  {results.headers.map(h => (
                    <th key={h} className="px-3 py-2 text-left font-medium text-slate-600">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {results.rows.length === 0 ? (
                  <tr>
                    <td colSpan={results.headers.length} className="px-3 py-6 text-center text-slate-500">Aucune donnée</td>
                  </tr>
                ) : (
                  results.rows.map((row, i) => (
                    <tr key={i} className="border-b border-slate-100">
                      {row.map((cell, j) => (
                        <td key={j} className="px-3 py-2 text-slate-700">{cell}</td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <PrintPreviewModal open={!!printData} onClose={() => setPrintData(null)}>
        {printData && (
          <PrintableTable
            title={printData.title}
            subtitleLines={printData.subtitleLines}
            headers={printData.headers}
            rows={printData.rows}
            onClose={() => setPrintData(null)}
          />
        )}
      </PrintPreviewModal>
    </div>
  );
}
