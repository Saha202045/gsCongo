import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useSettings } from '@/contexts/SettingsContext';
import PageHeader from "@/components/common/PageHeader";
import { Receipt, Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { drawPdfHeader, drawPdfFooter, hexToRgb } from "@/lib/pdfBranding";
import PrintableTable from "@/components/common/PrintableTable";
import { getTheme } from "@/lib/themes";

export default function ReportCards() {
  const { selectedYear } = useSchoolYear();
  const { settings } = useSettings();

  const [selectedClass, setSelectedClass] = useState("");
  const [selectedTrimester, setSelectedTrimester] = useState("Trimestre 1");
  const [selectedStudent, setSelectedStudent] = useState("");
  
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [printTableData, setPrintTableData] = useState(null);

  useEffect(() => {
    loadData();
  }, [selectedYear]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [classesRes, studentsRes, gradesRes, classSubjectsRes, catalogRes] = await Promise.all([
        supabase.from('classes').select('*').order('name'),
        supabase.from('students').select('*').eq('school_year', selectedYear).eq('status', 'Actif'),
        supabase.from('grades').select('*').eq('school_year', selectedYear),
        supabase.from('class_subjects').select('*').eq('school_year', selectedYear),
        supabase.from('subjects').select('*')
      ]);

      const catalog = catalogRes.data || [];
      // ✅ Une matière affectée à une classe, avec son coefficient pour l'année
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

      setClasses(classesRes.data || []);
      setStudents(studentsRes.data || []);
      setGrades(gradesRes.data || []);
      setSubjects(mergedSubjects);
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredStudents = selectedClass
    ? students.filter(s => s.class_id === selectedClass)
    : [];

  // Formater les montants
  const formatAmount = (amount) => {
    if (!amount && amount !== 0) return '0';
    return Math.floor(Number(amount)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  };

  // Calculer la moyenne d'un tableau de notes
  const calculateAverage = (gradesList) => {
    if (gradesList.length === 0) return null;
    const sum = gradesList.reduce((acc, g) => acc + g, 0);
    return (sum / gradesList.length).toFixed(2);
  };

  // Calculer le rang de l'élève dans la classe
  const calculateClassRank = (studentId, trimester) => {
    const classStudents = students.filter(s => s.class_id === selectedClass);
    
    const studentAverages = classStudents.map(student => {
      const studentGrades = grades.filter(
        g => g.student_id === student.id && 
             g.trimester === trimester &&
             g.class_id === selectedClass
      );

      if (studentGrades.length === 0) return { studentId: student.id, average: 0 };

      let totalWeighted = 0;
      let totalCoef = 0;

      const subjectIds = [...new Set(studentGrades.map(g => g.subject_id))];
      
      subjectIds.forEach(subjectId => {
        const subject = subjects.find(s => s.id === subjectId && s.class_id === selectedClass);
        const subjectGradesList = studentGrades.filter(g => g.subject_id === subjectId);
        
        if (subjectGradesList.length > 0 && subject) {
          const avg = calculateAverage(subjectGradesList.map(g => g.grade));
          if (avg) {
            totalWeighted += parseFloat(avg) * (subject.coefficient || 1);
            totalCoef += (subject.coefficient || 1);
          }
        }
      });

      const average = totalCoef > 0 ? totalWeighted / totalCoef : 0;
      return { studentId: student.id, average };
    });

    studentAverages.sort((a, b) => b.average - a.average);
    const rank = studentAverages.findIndex(s => s.studentId === studentId) + 1;
    return { rank, total: classStudents.length };
  };

  const getAppreciation = (average) => {
    if (average >= 16) return "Excellent";
    if (average >= 14) return "Très bien";
    if (average >= 12) return "Bien";
    if (average >= 10) return "Assez bien";
    return "Insuffisant";
  };

  const generateReportCard = () => {
    if (!selectedStudent) return null;

    const student = students.find(s => s.id === selectedStudent);
    const studentGrades = grades.filter(
      g => g.student_id === selectedStudent && 
           g.trimester === selectedTrimester &&
           g.class_id === selectedClass
    );

    if (studentGrades.length === 0) return null;

    const subjectIds = [...new Set(studentGrades.map(g => g.subject_id))];
    
    const reportData = subjectIds.map(subjectId => {
      const subject = subjects.find(s => s.id === subjectId && s.class_id === selectedClass);
      const subjectGradesList = studentGrades.filter(g => g.subject_id === subjectId);
      
      // Grouper par type avec limite de colonnes
      const interrogations = subjectGradesList.filter(g => g.grade_type === 'Interrogation').map(g => g.grade).slice(0, 3);
      const devoirs = subjectGradesList.filter(g => g.grade_type === 'Devoir').map(g => g.grade).slice(0, 2);
      const examens = subjectGradesList.filter(g => g.grade_type === 'Examen').map(g => g.grade).slice(0, 2);
      
      const allGrades = subjectGradesList.map(g => g.grade);
      const subjectAverage = calculateAverage(allGrades);

      return {
        subject: subject?.name || "-",
        coefficient: subject?.coefficient || 1,
        interrogations,
        devoirs,
        examens,
        average: subjectAverage,
        weighted: subjectAverage ? (parseFloat(subjectAverage) * (subject?.coefficient || 1)).toFixed(2) : 0
      };
    });

    const totalWeighted = reportData.reduce((sum, r) => sum + parseFloat(r.weighted || 0), 0);
    const totalCoef = reportData.reduce((sum, r) => sum + r.coefficient, 0);
    const generalAverage = totalCoef > 0 ? (totalWeighted / totalCoef).toFixed(2) : 0;

    const classRank = calculateClassRank(selectedStudent, selectedTrimester);

    return { 
      student, 
      reportData, 
      generalAverage, 
      totalCoef,
      classRank
    };
  };

  const report = generateReportCard();

  const handlePrintBulletin = () => {
    if (!report) return;
    setPrintTableData({
      title: "Bulletin scolaire",
      subtitleLines: [
        `${report.student.first_name} ${report.student.last_name}`,
        `${selectedTrimester} — Année ${selectedYear}`,
        `Moyenne générale: ${report.generalAverage}/20`,
        report.classRank ? `Rang: ${report.classRank}` : null
      ].filter(Boolean),
      headers: ['Matière', 'Coeff.', 'Interrogations', 'Devoirs', 'Examens', 'Moyenne', 'Points'],
      rows: report.reportData.map(r => [
        r.subject,
        r.coefficient,
        r.interrogations.join(', ') || '-',
        r.devoirs.join(', ') || '-',
        r.examens.join(', ') || '-',
        r.average ? `${r.average}/20` : '-',
        r.weighted
      ])
    });
  };

  // ✅ Génération PDF du bulletin
  const generateBulletinPDF = () => {
    if (!report) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    drawPdfHeader(doc, {
      title: "BULLETIN SCOLAIRE",
      subtitleLines: [`${selectedTrimester} - Année ${selectedYear}`],
      settings
    });

    // Informations élève + moyenne (côte à côte)
    doc.setFontSize(9);
    doc.setTextColor(0);
    
    // Colonne gauche - Info élève
    doc.setFont(undefined, 'bold');
    doc.text("Nom:", 15, 32);
    doc.setFont(undefined, 'normal');
    doc.text(`${report.student.first_name} ${report.student.last_name}`, 35, 32);
    
    doc.setFont(undefined, 'bold');
    doc.text("Matricule:", 15, 37);
    doc.setFont(undefined, 'normal');
    doc.text(report.student.matricule || "N/A", 35, 37);
    
    doc.setFont(undefined, 'bold');
    doc.text("Classe:", 15, 42);
    doc.setFont(undefined, 'normal');
    doc.text(classes.find(c => c.id === selectedClass)?.name || "-", 35, 42);
    
    // Colonne droite - Moyenne générale (encadré)
    const [themeR, themeG, themeB] = hexToRgb(getTheme(settings?.theme_key).primary);
    doc.setFillColor(themeR, themeG, themeB);
    doc.rect(130, 28, 65, 18, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.text("Moyenne Générale", 162.5, 33, { align: "center" });
    
    doc.setFontSize(18);
    doc.setFont(undefined, 'bold');
    doc.text(`${report.generalAverage}/20`, 162.5, 41, { align: "center" });
    
    doc.setFontSize(7);
    doc.setFont(undefined, 'normal');
    doc.text(`Rang: ${report.classRank.rank}/${report.classRank.total}`, 162.5, 45, { align: "center" });
    
    // Tableau des notes (compact)
    const tableData = report.reportData.map(r => [
      r.subject,
      r.coefficient,
      r.interrogations[0] || "-",
      r.interrogations[1] || "-",
      r.interrogations[2] || "-",
      r.devoirs[0] || "-",
      r.devoirs[1] || "-",
      r.examens[0] || "-",
      r.examens[1] || "-",
      r.average || "-"
    ]);
    
    autoTable(doc, {
      startY: 50,
      head: [
        ['Matière', 'Coef', 'I1', 'I2', 'I3', 'D1', 'D2', 'E1', 'E2', 'Moy.']
      ],
      body: tableData,
      foot: [
        ['MOYENNE GÉNÉRALE', `Total: ${report.totalCoef}`, '', '', '', '', '', '', '', report.generalAverage]
      ],
      theme: 'grid',
      headStyles: { 
        fillColor: [200, 200, 200],
        textColor: [0, 0, 0],
        fontSize: 7,
        fontStyle: 'bold',
        halign: 'center'
      },
      bodyStyles: {
        fontSize: 7,
        halign: 'center'
      },
      footStyles: {
        fillColor: [themeR, themeG, themeB],
        textColor: [255, 255, 255],
        fontSize: 8,
        fontStyle: 'bold'
      },
      columnStyles: {
        0: { halign: 'left', cellWidth: 35 },
        1: { cellWidth: 12 },
        2: { cellWidth: 12 },
        3: { cellWidth: 12 },
        4: { cellWidth: 12 },
        5: { cellWidth: 12 },
        6: { cellWidth: 12 },
        7: { cellWidth: 12 },
        8: { cellWidth: 12 },
        9: { cellWidth: 15, fontStyle: 'bold', fillColor: [245, 245, 245] }
      },
      margin: { left: 10, right: 10 }
    });
    
    const finalY = doc.lastAutoTable.finalY + 5;
    
    // Appréciation (compact)
    doc.setFillColor(245, 245, 245);
    doc.rect(10, finalY, 190, 15, 'F');
    
    doc.setFontSize(8);
    doc.setTextColor(0);
    doc.setFont(undefined, 'bold');
    doc.text("Appréciation:", 12, finalY + 5);
    
    doc.setFont(undefined, 'normal');
    const appreciation = `${getAppreciation(parseFloat(report.generalAverage))} - Classement: ${report.classRank.rank}e sur ${report.classRank.total} élèves`;
    doc.text(appreciation, 12, finalY + 10);
    
    // Signatures (compact)
    const sigY = finalY + 22;
    doc.setFontSize(8);
    doc.setTextColor(100);
    
    doc.text("Le Directeur", 30, sigY);
    doc.line(20, sigY + 10, 60, sigY + 10);
    
    doc.text("Le Professeur", 95, sigY);
    doc.line(85, sigY + 10, 125, sigY + 10);
    
    doc.text("Les Parents", 165, sigY);
    doc.line(155, sigY + 10, 195, sigY + 10);
    
    // Footer
    doc.setFontSize(7);
    doc.setTextColor(150);
    doc.text(
      `Document généré le ${new Date().toLocaleDateString("fr-FR")}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 10,
      { align: "center" }
    );
    
    drawPdfFooter(doc);

    const fileName = `bulletin-${report.student.last_name}-${selectedTrimester.replace(' ', '')}-${selectedYear}.pdf`;
    doc.save(fileName);
  };

  return (
    <div>
      <PageHeader
        title="Bulletins de notes"
        subtitle={`Consultez et téléchargez les bulletins scolaires • Année ${selectedYear}`}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Classe *</label>
          <Select value={selectedClass} onValueChange={(val) => {
            setSelectedClass(val);
            setSelectedStudent("");
          }}>
            <SelectTrigger>
              <SelectValue placeholder="Sélectionner une classe" />
            </SelectTrigger>
            <SelectContent>
              {classes.map(c => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Élève *</label>
          <Select value={selectedStudent} onValueChange={setSelectedStudent} disabled={!selectedClass}>
            <SelectTrigger>
              <SelectValue placeholder="Sélectionner un élève" />
            </SelectTrigger>
            <SelectContent>
              {filteredStudents.length === 0 ? (
                <div className="p-4 text-sm text-slate-500">
                  {selectedClass ? `Aucun élève actif dans cette classe pour ${selectedYear}` : "Sélectionnez d'abord une classe"}
                </div>
              ) : (
                filteredStudents.map(s => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.first_name} {s.last_name}
                    {s.matricule && ` (${s.matricule})`}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Trimestre *</label>
          <Select value={selectedTrimester} onValueChange={setSelectedTrimester}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Trimestre 1">Trimestre 1</SelectItem>
              <SelectItem value="Trimestre 2">Trimestre 2</SelectItem>
              <SelectItem value="Trimestre 3">Trimestre 3</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {report ? (
        <>
          <div className="mb-4 flex gap-2">
            <Button
              onClick={generateBulletinPDF}
              className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]"
            >
              <Download className="w-4 h-4 mr-2" />
              Télécharger le bulletin (PDF)
            </Button>
            <Button
              onClick={handlePrintBulletin}
              variant="outline"
            >
              <Printer className="w-4 h-4 mr-2" />
              Imprimer
            </Button>
          </div>

          {/* Aperçu du bulletin */}
          <Card className="p-8 bg-white">
            <div className="text-center mb-6 pb-4 border-b-2 border-[var(--brand-primary)]">
              <h1 className="text-2xl font-bold text-[var(--brand-primary)] mb-1">BULLETIN SCOLAIRE</h1>
              <p className="text-sm text-slate-600">{selectedTrimester} - Année {selectedYear}</p>
            </div>

            <div className="grid grid-cols-2 gap-6 mb-6 text-sm">
              <div>
                <p><strong>Nom:</strong> {report.student.first_name} {report.student.last_name}</p>
                <p><strong>Matricule:</strong> {report.student.matricule || "N/A"}</p>
                <p><strong>Classe:</strong> {classes.find(c => c.id === selectedClass)?.name}</p>
              </div>
              <div className="text-right">
                <div className="inline-block bg-[var(--brand-primary)] text-white px-4 py-2 rounded">
                  <p className="text-xs opacity-90">Moyenne Générale</p>
                  <p className="text-3xl font-bold">{report.generalAverage}/20</p>
                  <p className="text-xs">Rang: {report.classRank.rank}/{report.classRank.total}</p>
                </div>
              </div>
            </div>

            <table className="w-full border-collapse text-xs mb-4">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 px-2 py-1 text-left" rowSpan="2">Matière</th>
                  <th className="border border-slate-300 px-1 py-1 text-center" rowSpan="2">Coef</th>
                  <th className="border border-slate-300 px-2 py-1 text-center" colSpan="3">Interrogations</th>
                  <th className="border border-slate-300 px-2 py-1 text-center" colSpan="2">Devoirs</th>
                  <th className="border border-slate-300 px-2 py-1 text-center" colSpan="2">Examens</th>
                  <th className="border border-slate-300 px-2 py-1 text-center bg-slate-200" rowSpan="2">Moy.</th>
                </tr>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 px-1 py-1 text-center">I1</th>
                  <th className="border border-slate-300 px-1 py-1 text-center">I2</th>
                  <th className="border border-slate-300 px-1 py-1 text-center">I3</th>
                  <th className="border border-slate-300 px-1 py-1 text-center">D1</th>
                  <th className="border border-slate-300 px-1 py-1 text-center">D2</th>
                  <th className="border border-slate-300 px-1 py-1 text-center">E1</th>
                  <th className="border border-slate-300 px-1 py-1 text-center">E2</th>
                </tr>
              </thead>
              <tbody>
                {report.reportData.map((r, i) => (
                  <tr key={i}>
                    <td className="border border-slate-300 px-2 py-1 font-medium">{r.subject}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center font-bold">{r.coefficient}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.interrogations[0] || "-"}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.interrogations[1] || "-"}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.interrogations[2] || "-"}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.devoirs[0] || "-"}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.devoirs[1] || "-"}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.examens[0] || "-"}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.examens[1] || "-"}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-bold bg-slate-50">{r.average}</td>
                  </tr>
                ))}
                <tr className="bg-[var(--brand-primary)] text-white font-bold">
                  <td className="border border-slate-300 px-2 py-1" colSpan="2">MOYENNE GÉNÉRALE</td>
                  <td className="border border-slate-300 px-1 py-1 text-center" colSpan="7">
                    Total Coef: {report.totalCoef}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-center text-lg">{report.generalAverage}</td>
                </tr>
              </tbody>
            </table>

            <div className="border border-slate-300 p-2 mb-4 text-xs bg-slate-50">
              <strong>Appréciation:</strong> {getAppreciation(parseFloat(report.generalAverage))} - 
              Classement: {report.classRank.rank}e sur {report.classRank.total} élèves
            </div>

            <div className="grid grid-cols-3 gap-8 text-xs text-center mt-6 pt-4 border-t">
              <div>
                <p className="mb-8 text-slate-600">Le Directeur</p>
                <div className="border-t border-slate-800 w-20 mx-auto"></div>
              </div>
              <div>
                <p className="mb-8 text-slate-600">Le Professeur</p>
                <div className="border-t border-slate-800 w-20 mx-auto"></div>
              </div>
              <div>
                <p className="mb-8 text-slate-600">Les Parents</p>
                <div className="border-t border-slate-800 w-20 mx-auto"></div>
              </div>
            </div>
          </Card>
        </>
      ) : (
        <Card className="p-12 text-center">
          <Receipt className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <p className="text-slate-500 text-lg mb-2">Aucun bulletin à afficher</p>
          <p className="text-slate-400 text-sm">
            Sélectionnez une classe, un élève et un trimestre pour générer le bulletin
          </p>
        </Card>
      )}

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