import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import PageHeader from "@/components/common/PageHeader";
import { Receipt, Printer, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";

export default function ReportCards() {
  const { selectedYear } = useSchoolYear();
  
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedTrimester, setSelectedTrimester] = useState("Trimestre 1");
  const [selectedStudent, setSelectedStudent] = useState("");
  
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [selectedYear]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [classesRes, studentsRes, gradesRes, subjectsRes] = await Promise.all([
        supabase.from('classes').select('*').order('name'),
        supabase.from('students').select('*').eq('school_year', selectedYear).eq('status', 'Actif'),
        supabase.from('grades').select('*').eq('school_year', selectedYear),
        supabase.from('subjects').select('*').eq('school_year', selectedYear)
      ]);

      setClasses(classesRes.data || []);
      setStudents(studentsRes.data || []);
      setGrades(gradesRes.data || []);
      setSubjects(subjectsRes.data || []);
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredStudents = selectedClass
    ? students.filter(s => s.class_id === selectedClass)
    : [];

  // ✅ Calculer la moyenne d'un tableau de notes
  const calculateAverage = (gradesList) => {
    if (gradesList.length === 0) return null;
    const sum = gradesList.reduce((acc, g) => acc + g, 0);
    return (sum / gradesList.length).toFixed(2);
  };

  // ✅ Calculer le rang de l'élève dans la classe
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
        const subject = subjects.find(s => s.id === subjectId);
        const subjectGrades = studentGrades.filter(g => g.subject_id === subjectId);
        
        if (subjectGrades.length > 0 && subject) {
          const avg = calculateAverage(subjectGrades.map(g => g.grade));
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
      const subject = subjects.find(s => s.id === subjectId);
      const subjectGrades = studentGrades.filter(g => g.subject_id === subjectId);
      
      // Grouper par type avec limite de colonnes
      const interrogations = subjectGrades.filter(g => g.grade_type === 'Interrogation').map(g => g.grade).slice(0, 3);
      const devoirs = subjectGrades.filter(g => g.grade_type === 'Devoir').map(g => g.grade).slice(0, 2);
      const examens = subjectGrades.filter(g => g.grade_type === 'Examen').map(g => g.grade).slice(0, 2);
      
      // Moyenne de la matière (toutes notes confondues)
      const allGrades = subjectGrades.map(g => g.grade);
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

  const getAppreciation = (average) => {
    if (average >= 16) return "Excellent";
    if (average >= 14) return "Très bien";
    if (average >= 12) return "Bien";
    if (average >= 10) return "Assez bien";
    return "Insuffisant";
  };

  const report = generateReportCard();

  const handlePrint = () => {
    window.print();
  };

  return (
    <div>
      <PageHeader
        title="Bulletins de notes"
        subtitle={`Consultez et imprimez les bulletins scolaires • Année ${selectedYear}`}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 no-print">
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
              {filteredStudents.map(s => (
                <SelectItem key={s.id} value={s.id}>
                  {s.first_name} {s.last_name}
                </SelectItem>
              ))}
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

      {report && (
        <>
          <div className="mb-4 flex gap-2 no-print">
            <Button onClick={handlePrint} className="bg-gradient-to-r from-[#1e3a5f] to-[#2d5a87]">
              <Printer className="w-4 h-4 mr-2" />
              Imprimer
            </Button>
          </div>

          <Card className="p-6 bg-white" id="bulletin-print">
            <style>
              {`
                @media print {
                  body * { visibility: hidden; }
                  #bulletin-print, #bulletin-print * { visibility: visible; }
                  #bulletin-print { 
                    position: absolute; 
                    left: 0; 
                    top: 0; 
                    width: 100%;
                  }
                  .no-print { display: none !important; }
                  @page { 
                    size: A4;
                    margin: 0.5cm;
                  }
                  #bulletin-print {
                    padding: 0.5cm !important;
                  }
                }
              `}
            </style>

            {/* ✅ EN-TÊTE COMPACT */}
            <div className="text-center mb-4 pb-3 border-b-2 border-[#1e3a5f]">
              <h1 className="text-2xl font-bold text-[#1e3a5f] mb-1">BULLETIN SCOLAIRE</h1>
              <p className="text-sm text-slate-600">{selectedTrimester} - Année {selectedYear}</p>
            </div>

            {/* ✅ INFORMATIONS ÉLÈVE + MOYENNE (sur une ligne) */}
            <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
              <div>
                <p><strong>Nom:</strong> {report.student.first_name} {report.student.last_name}</p>
                <p><strong>Matricule:</strong> {report.student.matricule || "N/A"}</p>
                <p><strong>Classe:</strong> {classes.find(c => c.id === selectedClass)?.name}</p>
              </div>
              <div className="text-right">
                <div className="inline-block bg-[#1e3a5f] text-white px-4 py-2 rounded">
                  <p className="text-xs opacity-90">Moyenne Générale</p>
                  <p className="text-3xl font-bold">{report.generalAverage}/20</p>
                  <p className="text-xs">Rang: {report.classRank.rank}/{report.classRank.total}</p>
                </div>
              </div>
            </div>

            {/* ✅ TABLEAU COMPACT AVEC TOUTES LES NOTES */}
            <table className="w-full border-collapse text-xs mb-3">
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
                    
                    {/* Interrogations (max 3) */}
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.interrogations[0] || "-"}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.interrogations[1] || "-"}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.interrogations[2] || "-"}</td>
                    
                    {/* Devoirs (max 2) */}
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.devoirs[0] || "-"}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.devoirs[1] || "-"}</td>
                    
                    {/* Examens (max 2) */}
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.examens[0] || "-"}</td>
                    <td className="border border-slate-300 px-1 py-1 text-center">{r.examens[1] || "-"}</td>
                    
                    {/* Moyenne */}
                    <td className="border border-slate-300 px-2 py-1 text-center font-bold bg-slate-50">
                      {r.average}
                    </td>
                  </tr>
                ))}
                
                {/* Ligne totale */}
                <tr className="bg-[#1e3a5f] text-white font-bold">
                  <td className="border border-slate-300 px-2 py-1" colSpan="2">MOYENNE GÉNÉRALE</td>
                  <td className="border border-slate-300 px-1 py-1 text-center" colSpan="7">
                    Total Coef: {report.totalCoef}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-center text-lg">
                    {report.generalAverage}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* ✅ APPRÉCIATION COMPACT */}
            <div className="border border-slate-300 p-2 mb-3 text-xs">
              <strong>Appréciation:</strong> {getAppreciation(parseFloat(report.generalAverage))} - 
              Classement: {report.classRank.rank}e sur {report.classRank.total} élèves
            </div>

            {/* ✅ SIGNATURES COMPACT */}
            <div className="grid grid-cols-3 gap-4 text-xs text-center mt-4">
              <div>
                <p className="mb-8">Le Directeur</p>
                <div className="border-t border-slate-800 w-20 mx-auto"></div>
              </div>
              <div>
                <p className="mb-8">Le Professeur</p>
                <div className="border-t border-slate-800 w-20 mx-auto"></div>
              </div>
              <div>
                <p className="mb-8">Les Parents</p>
                <div className="border-t border-slate-800 w-20 mx-auto"></div>
              </div>
            </div>

            {/* Footer minimaliste */}
            <div className="text-center text-[10px] text-slate-500 mt-2">
              Document généré le {new Date().toLocaleDateString("fr-FR")}
            </div>
          </Card>
        </>
      )}

      {!report && !isLoading && (
        <Card className="p-12 text-center">
          <Receipt className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <p className="text-slate-500">Sélectionnez une classe, un élève et un trimestre</p>
        </Card>
      )}
    </div>
  );
}
