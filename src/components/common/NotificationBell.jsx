import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, AlertCircle, Check, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from "@/lib/database";
import { useSchoolYear } from '@/contexts/SchoolYearContext';

const MAX_VISIBLE = 8;
const WARNING_WINDOW_DAYS = 30; // ✅ Alerte dès 1 mois avant l'échéance (et au-delà, en retard)
const REFRESH_INTERVAL_MS = 30 * 60 * 1000; // ✅ Revérifie périodiquement (rappels arrivés à échéance, etc.)
const TRIMESTER_FIELDS = [
  { key: 'trimester1_deadline', label: 'Trimestre 1' },
  { key: 'trimester2_deadline', label: 'Trimestre 2' },
  { key: 'trimester3_deadline', label: 'Trimestre 3' }
];
const SNOOZE_PRESETS = [
  { label: '3 jours', days: 3 },
  { label: '1 semaine', days: 7 },
  { label: '2 semaines', days: 14 },
  { label: '3 semaines', days: 21 },
  { label: '1 mois', days: 30 }
];

// ✅ Parsing manuel en heure locale (new Date("YYYY-MM-DD") interprète en UTC,
// ce qui peut décaler le calcul/l'affichage d'un jour selon le fuseau horaire)
function parseLocalDate(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function today() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function daysUntil(dateStr) {
  return Math.round((parseLocalDate(dateStr) - today()) / (1000 * 60 * 60 * 24));
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export default function NotificationBell() {
  const { selectedYear } = useSchoolYear();
  const navigate = useNavigate();
  const [showDropdown, setShowDropdown] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [snoozeMenuFor, setSnoozeMenuFor] = useState(null);

  useEffect(() => {
    syncNotifications();
    const interval = setInterval(syncNotifications, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [selectedYear]);

  // ✅ Régénère les notifications de paiement de trimestre non enregistré à partir des données
  // réelles, puis nettoie celles devenues obsolètes (payé, ou échéance retirée).
  const syncNotifications = async () => {
    setIsLoading(true);
    try {
      const [studentsRes, classesRes, paymentsRes, deadlinesRes, existingRes] = await Promise.all([
        supabase.from('students').select('*').eq('school_year', selectedYear).eq('status', 'Actif'),
        supabase.from('classes').select('*'),
        supabase.from('payments').select('*').eq('school_year', selectedYear).eq('payment_type', 'Scolarité'),
        supabase.from('class_payment_deadlines').select('*').eq('school_year', selectedYear),
        // ✅ Tous les statuts (y compris "OK"/lu) : un accusé de réception doit bloquer
        // définitivement la régénération de la même alerte (élève, trimestre).
        supabase.from('notifications').select('*').eq('school_year', selectedYear).eq('type', 'unpaid_tuition')
      ]);

      const students = studentsRes.data || [];
      const classes = classesRes.data || [];
      const payments = paymentsRes.data || [];
      const deadlines = deadlinesRes.data || [];
      const existing = existingRes.data || [];

      // ✅ Calcule les couples (élève, trimestre) qui doivent déclencher une alerte maintenant :
      // aucun paiement "Scolarité" enregistré pour ce trimestre précis, à moins d'un mois de l'échéance.
      const qualifyingKeys = new Set();
      const toInsert = [];

      students.forEach(student => {
        const cls = classes.find(c => c.id === student.class_id);
        const tuitionFee = cls?.tuition_fee || 0;
        if (tuitionFee <= 0) return; // Pas de frais configurés, rien à réclamer

        const classDeadlines = deadlines.find(d => d.class_id === student.class_id);
        if (!classDeadlines) return;

        TRIMESTER_FIELDS.forEach(({ key, label }) => {
          const deadlineValue = classDeadlines[key];
          if (!deadlineValue) return;

          const diff = daysUntil(deadlineValue);
          if (diff > WARNING_WINDOW_DAYS) return; // Trop tôt, pas encore d'alerte

          const hasPayment = payments.some(p => p.student_id === student.id && p.trimester === label);
          if (hasPayment) return; // Paiement déjà enregistré pour ce trimestre

          const dedupeKey = `${student.id}__${label}`;
          qualifyingKeys.add(dedupeKey);

          const alreadyExists = existing.some(n => n.student_id === student.id && n.trimester === label);
          if (!alreadyExists) {
            const isOverdue = diff < 0;
            toInsert.push({
              title: isOverdue ? 'Paiement en retard' : 'Échéance de paiement proche',
              message: `${student.first_name} ${student.last_name}${cls?.name ? ` (${cls.name})` : ''} — ${label} : aucun paiement enregistré, échéance le ${parseLocalDate(deadlineValue).toLocaleDateString('fr-FR')}`,
              type: 'unpaid_tuition',
              priority: isOverdue ? 'high' : 'medium',
              is_read: 0,
              student_id: student.id,
              trimester: label,
              school_year: selectedYear
            });
          }
        });
      });

      // ✅ Nettoie les notifications devenues obsolètes (payé depuis, ou échéance retirée/modifiée)
      const staleIds = existing
        .filter(n => !qualifyingKeys.has(`${n.student_id}__${n.trimester}`))
        .map(n => n.id);

      await Promise.all([
        ...toInsert.map(n => supabase.from('notifications').insert([n])),
        ...staleIds.map(id => supabase.from('notifications').delete().eq('id', id))
      ]);

      const { data: finalNotifications } = await supabase
        .from('notifications')
        .select('*')
        .eq('school_year', selectedYear)
        .eq('type', 'unpaid_tuition')
        .eq('is_read', 0)
        .order('created_at', { ascending: false });

      // ✅ Masque celles reportées ("me le rappeler plus tard") tant que la date choisie n'est pas atteinte
      const todayStr = today().toISOString().split('T')[0];
      const visible = (finalNotifications || []).filter(n => !n.snoozed_until || n.snoozed_until <= todayStr);

      // ✅ Tri : les retards ("high") d'abord
      visible.sort((a, b) => (a.priority === b.priority ? 0 : a.priority === 'high' ? -1 : 1));

      setNotifications(visible);
    } catch (error) {
      console.error('Erreur synchronisation notifications:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const acknowledge = async (e, id) => {
    e.stopPropagation();
    try {
      await supabase.from('notifications').update({ is_read: 1 }).eq('id', id);
      setNotifications(prev => prev.filter(n => n.id !== id));
    } catch (error) {
      console.error('Erreur:', error);
    }
  };

  const snooze = async (e, id, days) => {
    e.stopPropagation();
    setSnoozeMenuFor(null);
    try {
      const snoozedUntil = addDays(today(), days);
      await supabase.from('notifications').update({ snoozed_until: snoozedUntil }).eq('id', id);
      setNotifications(prev => prev.filter(n => n.id !== id));
    } catch (error) {
      console.error('Erreur:', error);
    }
  };

  const goToPayments = () => {
    setShowDropdown(false);
    navigate('/payments');
  };

  const toggleDropdown = () => {
    if (!showDropdown) syncNotifications(); // ✅ Toujours à jour à l'ouverture
    setSnoozeMenuFor(null);
    setShowDropdown(!showDropdown);
  };

  const count = notifications.length;

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleDropdown}
        className="relative"
      >
        <Bell className="w-5 h-5" />
        {count > 0 && (
          <Badge className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center p-0 bg-red-500 text-white text-xs">
            {count > 9 ? '9+' : count}
          </Badge>
        )}
      </Button>

      {showDropdown && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setShowDropdown(false)}
          />

          <div className="absolute right-0 mt-2 w-96 bg-white rounded-lg shadow-lg border border-slate-200 z-20">
            <div className="p-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-800">Notifications</h3>
              <p className="text-xs text-slate-500">Paiements de trimestre en attente • {selectedYear}</p>
            </div>

            <div className="max-h-96 overflow-y-auto">
              {isLoading ? (
                <div className="p-8 text-center text-slate-500 text-sm">Chargement...</div>
              ) : count === 0 ? (
                <div className="p-8 text-center text-slate-500">
                  <Bell className="w-12 h-12 mx-auto mb-2 text-slate-300" />
                  <p>Aucune notification</p>
                  <p className="text-xs mt-1">Aucune échéance proche ou dépassée</p>
                </div>
              ) : (
                notifications.slice(0, MAX_VISIBLE).map(notif => (
                  <div
                    key={notif.id}
                    className="border-b border-slate-100"
                  >
                    <div
                      onClick={goToPayments}
                      className="w-full text-left p-4 hover:bg-slate-50 transition-colors flex items-start gap-3 cursor-pointer"
                    >
                      <AlertCircle className={`w-4 h-4 mt-0.5 flex-shrink-0 ${notif.priority === 'high' ? 'text-red-500' : 'text-amber-500'}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800">{notif.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{notif.message}</p>
                      </div>
                    </div>

                    <div className="px-4 pb-3 flex items-center gap-2 relative">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={(e) => acknowledge(e, notif.id)}
                      >
                        <Check className="w-3 h-3 mr-1" />
                        OK
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={(e) => { e.stopPropagation(); setSnoozeMenuFor(snoozeMenuFor === notif.id ? null : notif.id); }}
                      >
                        <Clock className="w-3 h-3 mr-1" />
                        Me le rappeler...
                      </Button>

                      {snoozeMenuFor === notif.id && (
                        <div
                          className="absolute left-4 bottom-full mb-1 bg-white border border-slate-200 rounded-lg shadow-lg z-30 py-1 w-40"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {SNOOZE_PRESETS.map(preset => (
                            <button
                              key={preset.days}
                              onClick={(e) => snooze(e, notif.id, preset.days)}
                              className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                            >
                              Dans {preset.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {count > MAX_VISIBLE && (
              <div className="p-3 border-t border-slate-200 text-center">
                <button onClick={goToPayments} className="text-sm text-[#1e3a5f] hover:underline">
                  +{count - MAX_VISIBLE} autre{count - MAX_VISIBLE > 1 ? "s" : ""} — voir tous les paiements
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
