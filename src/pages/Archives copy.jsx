import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import PageHeader from "@/components/common/PageHeader";
import { Archive, Download, AlertCircle, CheckCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export default function Archives() {
  const [selectedYear, setSelectedYear] = useState("2025-2026");
  const [showConfirm, setShowConfirm] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);

  const [students, setStudents] = useState([]);
  const [payments, setPayments] = useState([]);
  const [grades, setGrades] = useState([]);
  const [classes, setClasses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [studentsRes, paymentsRes, gradesRes, classesRes] = await Promise.all([
        supabase.from('students').select('*'),
        supabase.from('payments').select('*'),
        supabase.from('grades').select('*'),
        supabase.from('classes').select('*')
      ]);

      setStudents(studentsRes.data || []);
      setPayments(paymentsRes.data || []);
      setGrades(gradesRes.data || []);
      setClasses(classesRes.data || []);
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Calculer les statistiques par année
  const yearStats = {
    students: students.filter(s => s.school_year === selectedYear).length,
    payments: payments.filter(p => p.school_year === selectedYear).length,
    grades: grades.filter(g => g.school_year === selectedYear).length,
    totalRevenue: payments
      .filter(p => p.school_year === selectedYear)
      .reduce((sum, p) => sum + (p.amount || 0), 0)
  };

  const handleArchive = async () => {
    setIsArchiving(true);
    try {
      // Exporter toutes les données avant archivage
      await exportCompleteArchive();

      // Marquer tous les élèves de cette année comme "Diplômé" ou "Transféré"
      const yearStudents = students.filter(s => s.school_year === selectedYear);
      
      for (const student of yearStudents) {
        await supabase
          .from('students')
          .update({
            status: student.status === "Actif" ? "Diplômé" : student.status
          })
          .eq('id', student.id);
      }

      alert(`Archivage terminé! ${yearStudents.length} élèves ont été archivés.`);
      setShowConfirm(false);
      loadData(); // Recharger les données
    } catch (error) {
      console.error("Erreur lors de l'archivage:", error);
      alert("Une erreur est survenue lors de l'archivage.");
    } finally {
      setIsArchiving(false);
    }
  };

  const exportCompleteArchive = async () => {
    const doc = new jsPDF();
    
    // Page de garde
    doc.setFontSize(24);
    doc.setTextColor(30, 58, 95);
    doc.text("ARCHIVE SCOLAIRE", 105, 40, { align: "center" });
    
    doc.setFontSize(18);
    doc.text(selectedYear, 105, 55, { align: "center" });
    
    doc.setFontSize(12);
    doc.setTextColor(100);
    doc.text(`Date d'archivage: ${new Date().toLocaleDateString("fr-FR")}`, 105, 70, { align: "center" });

    // Statistiques globales
    doc.setFontSize(14);
    doc.setTextColor(0);
    doc.text("STATISTIQUES GLOBALES", 14, 90);
    
    doc.autoTable({
      startY: 95,
      head: [['Indicateur', 'Valeur']],
      body: [
        ['Nombre d\'élèves', yearStats.students],
        ['Nombre de paiements', yearStats.payments],
        ['Nombre de notes', yearStats.grades],
        ['Revenus totaux', `${yearStats.totalRevenue.toLocaleString()} FCFA`]
      ],
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 95] }
    });

    // Liste des élèves
    const yearStudents = students.filter(s => s.school_year === selectedYear);
    if (yearStudents.length > 0) {
      doc.addPage();
      doc.setFontSize(14);
      doc.text("LISTE DES ÉLÈVES", 14, 20);
      
      const studentData = yearStudents.map(s => {
        const cls = classes.find(c => c.id === s.class_id);
        return [
          s.matricule || '-',
          `${s.first_name} ${s.last_name}`,
          cls?.name || '-',
          s.gender || '-',
          s.status
        ];
      });

      doc.autoTable({
        startY: 25,
        head: [['Matricule', 'Nom', 'Classe', 'Genre', 'Statut']],
        body: studentData,
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 95] },
        styles: { fontSize: 9 }
      });
    }

    // Paiements
    const yearPayments = payments.filter(p => p.school_year === selectedYear);
    if (yearPayments.length > 0) {
      doc.addPage();
      doc.setFontSize(14);
      doc.text("PAIEMENTS", 14, 20);
      
      const paymentData = yearPayments.slice(0, 50).map(p => {
        const student = students.find(s => s.id === p.student_id);
        return [
          new Date(p.payment_date).toLocaleDateString("fr-FR"),
          student ? `${student.first_name} ${student.last_name}` : '-',
          p.payment_type,
          `${p.amount?.toLocaleString()} FCFA`,
          p.payment_method
        ];
      });

      doc.autoTable({
        startY: 25,
        head: [['Date', 'Élève', 'Type', 'Montant', 'Mode']],
        body: paymentData,
        theme: 'grid',
        headStyles: { fillColor: [30, 58, 95] },
        styles: { fontSize: 8 }
      });
    }

    doc.save(`archive-${selectedYear.replace(/\s/g, '-')}.pdf`);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-lg text-slate-600">Chargement...</div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Archivage des données"
        subtitle="Archivez les données d'une année scolaire terminée"
      />

      {/* Sélection année */}
      <Card className="p-6 mb-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-4">Sélectionnez l'année scolaire à archiver</h3>
        <div className="flex items-center gap-4">
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger className="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="2025-2026">2025-2026</SelectItem>
              <SelectItem value="2024-2025">2024-2025</SelectItem>
              <SelectItem value="2023-2024">2023-2024</SelectItem>
              <SelectItem value="2022-2023">2022-2023</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={exportCompleteArchive} variant="outline">
            <Download className="w-4 h-4 mr-2" />
            Télécharger l'archive
          </Button>
        </div>
      </Card>

      {/* Statistiques */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 mb-1">Élèves</p>
              <p className="text-3xl font-bold text-slate-800">{yearStats.students}</p>
            </div>
            <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
              <Archive className="w-6 h-6 text-blue-600" />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 mb-1">Paiements</p>
              <p className="text-3xl font-bold text-slate-800">{yearStats.payments}</p>
            </div>
            <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center">
              <CheckCircle className="w-6 h-6 text-emerald-600" />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 mb-1">Notes</p>
              <p className="text-3xl font-bold text-slate-800">{yearStats.grades}</p>
            </div>
            <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
              <Clock className="w-6 h-6 text-purple-600" />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 mb-1">Revenus totaux</p>
              <p className="text-2xl font-bold text-emerald-600">{yearStats.totalRevenue.toLocaleString()} FCFA</p>
            </div>
            <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center">
              <Download className="w-6 h-6 text-amber-600" />
            </div>
          </div>
        </Card>
      </div>

      {/* Zone d'avertissement */}
      <Card className="p-6 mb-6 bg-amber-50 border-amber-200">
        <div className="flex gap-4">
          <AlertCircle className="w-6 h-6 text-amber-600 flex-shrink-0 mt-1" />
          <div>
            <h3 className="font-semibold text-amber-900 mb-2">⚠️ Important - Comment fonctionne l'archivage</h3>
            <ul className="text-sm text-amber-800 space-y-2">
              <li>• L'archivage va exporter toutes les données de l'année scolaire sélectionnée en PDF</li>
              <li>• Les élèves actifs de cette année seront marqués comme "Diplômé"</li>
              <li>• Les données resteront dans la base mais ne seront plus visibles dans les listes actives</li>
              <li>• Vous pourrez toujours consulter les archives via le PDF téléchargé</li>
              <li>• Cette action permettra de garder votre application propre pour la nouvelle année scolaire</li>
            </ul>
          </div>
        </div>
      </Card>

      {/* Action d'archivage */}
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-800 mb-2">Lancer l'archivage</h3>
            <p className="text-slate-600">
              Cliquez sur le bouton pour archiver toutes les données de l'année {selectedYear}
            </p>
          </div>
          <Button
            onClick={() => setShowConfirm(true)}
            className="bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800"
            size="lg"
          >
            <Archive className="w-5 h-5 mr-2" />
            Archiver {selectedYear}
          </Button>
        </div>
      </Card>

      {/* Dialog de confirmation */}
      <AlertDialog open={showConfirm} onOpenChange={setShowConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer l'archivage ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action va :
              <br /><br />
              • Exporter toutes les données de l'année {selectedYear} en PDF
              <br />
              • Marquer {yearStats.students} élève(s) comme "Diplômé"
              <br />
              • Nettoyer votre application pour la nouvelle année
              <br /><br />
              Voulez-vous continuer ?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleArchive}
              disabled={isArchiving}
              className="bg-amber-600 hover:bg-amber-700"
            >
              {isArchiving ? "Archivage en cours..." : "Oui, archiver"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}