import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from '@/contexts/AuthContext';
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import PageHeader from "@/components/common/PageHeader";
//import { useSchoolYear } from "@/components/common/SchoolYearFilter"; // ✅ Hook ajouté
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import StatCard from "@/components/common/StatCard";
import { GraduationCap, Users, BookOpen, CreditCard, TrendingUp, Calendar } from "lucide-react";

export default function Dashboard() {
  const { can, profile, schoolId, loading: authLoading } = useAuth();
  const { selectedYear } = useSchoolYear(); // ✅ Récupère l'année sélectionnée

  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Dépend aussi de `profile` (pas seulement `authLoading`) : les droits
    // peuvent encore se corriger juste après que `loading` soit passé à false
    // (un second événement d'authentification peut réappliquer le profil) —
    // sans ça, le tableau de bord gardait les tableaux vides du tout premier
    // chargement et ne se relançait jamais avec les bons droits.
    if (authLoading) return;
    loadData();
  }, [authLoading, profile]);

  const loadData = async () => {
    try {
      // Ne charge que ce que le rôle connecté a le droit de voir
      const [studentsRes, teachersRes, classesRes, paymentsRes] = await Promise.all([
        can('students', 'view') ? supabase.from('students').select('*') : Promise.resolve({ data: [] }),
        can('teachers', 'view') ? supabase.from('teachers').select('*') : Promise.resolve({ data: [] }),
        can('classes', 'view') ? supabase.from('classes').select('*') : Promise.resolve({ data: [] }),
        can('payments', 'view') ? supabase.from('payments').select('*') : Promise.resolve({ data: [] })
      ]);

      setStudents(studentsRes.data || []);
      setTeachers(teachersRes.data || []);
      setClasses(classesRes.data || []);
      setPayments(paymentsRes.data || []);
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setLoading(false);
    }
  };

  useRealtimeRefresh(['students', 'teachers', 'classes', 'payments'], schoolId, loadData);

  // FILTRE PAR ANNÉE SCOLAIRE
  const yearStudents = students.filter(s => s.school_year === selectedYear);
  const yearPayments = payments.filter(p => p.school_year === selectedYear);

  const activeStudents = yearStudents.filter(s => s.status === "Actif").length;
  const activeTeachers = teachers.filter(t => t.status === "Actif").length;
  const totalPayments = yearPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

  const recentPayments = [...yearPayments]
    .sort((a, b) => new Date(b.payment_date) - new Date(a.payment_date))
    .slice(0, 5);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-lg text-slate-600">Chargement...</div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Tableau de bord"
        subtitle={`Année scolaire ${selectedYear}`} // ✅ Affiche l'année
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {can('students', 'view') && (
          <StatCard
            title="Élèves actifs"
            value={activeStudents}
            icon={GraduationCap}
            color="blue"
          />
        )}
        {can('teachers', 'view') && (
          <StatCard
            title="Enseignants"
            value={activeTeachers}
            icon={Users}
            color="gold"
          />
        )}
        {can('classes', 'view') && (
          <StatCard
            title="Classes"
            value={classes.length}
            icon={BookOpen}
            color="purple"
          />
        )}
        {can('payments', 'view') && (
          <StatCard
            title="Total paiements"
            value={`${totalPayments.toLocaleString()} FCFA`}
            icon={CreditCard}
            color="green"
          />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Payments */}
        {can('payments', 'view') && (
          <div className="bg-white rounded-2xl border border-slate-100 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-slate-800">Derniers paiements</h2>
              <TrendingUp className="w-5 h-5 text-emerald-500" />
            </div>
            {recentPayments.length === 0 ? (
              <p className="text-slate-500 text-center py-8">Aucun paiement enregistré</p>
            ) : (
              <div className="space-y-4">
                {recentPayments.map((payment) => {
                  const student = yearStudents.find(s => s.id === payment.student_id); // ✅ Filtre par année
                  return (
                    <div key={payment.id} className="flex items-center justify-between p-4 rounded-xl bg-slate-50">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-500 flex items-center justify-center text-white font-semibold text-sm">
                          {student?.first_name?.[0]}{student?.last_name?.[0]}
                        </div>
                        <div>
                          <p className="font-medium text-slate-800">
                            {student ? `${student.first_name} ${student.last_name}` : "Élève inconnu"}
                          </p>
                          <p className="text-sm text-slate-500">{payment.payment_type}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-emerald-600">+{payment.amount?.toLocaleString()} FCFA</p>
                        <p className="text-xs text-slate-500">{payment.payment_date}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Class Distribution */}
        {can('classes', 'view') && (
          <div className="bg-white rounded-2xl border border-slate-100 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-slate-800">Répartition par classe</h2>
              <Calendar className="w-5 h-5 text-[var(--brand-primary)]" />
            </div>
            {classes.length === 0 ? (
              <p className="text-slate-500 text-center py-8">Aucune classe créée</p>
            ) : (
              <div className="space-y-3">
                {classes.slice(0, 6).map((cls) => {
                  const classStudents = yearStudents.filter(s => s.class_id === cls.id).length; // ✅ Filtre par année
                  const percentage = cls.capacity ? (classStudents / cls.capacity) * 100 : 0;
                  return (
                    <div key={cls.id} className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="font-medium text-slate-700">{cls.name}</span>
                        <span className="text-slate-500">{classStudents}/{cls.capacity || "∞"}</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)] rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(percentage, 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}