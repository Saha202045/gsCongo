import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useSettings } from '@/contexts/SettingsContext';
import { drawPdfHeader, drawPdfFooter, hexToRgb } from "@/lib/pdfBranding";
import PrintableTable from "@/components/common/PrintableTable";
import { getTheme } from "@/lib/themes";
import { findConflictingSlot } from "@/lib/timetableConflict";
import { getEffectiveEntry, getHolidayForDate, findConflictForDate } from "@/lib/timetableSchedule";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import PeriodsManager from "@/components/timetable/PeriodsManager";
import HolidaysManager from "@/components/timetable/HolidaysManager";
import SlotForm from "@/components/timetable/SlotForm";
import OverrideForm from "@/components/timetable/OverrideForm";
import { CalendarClock, Clock, CalendarOff, Plus, X, GripVertical, ChevronLeft, ChevronRight, Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { addDays, addWeeks, addMonths, addYears, startOfWeek, startOfMonth, endOfWeek, eachDayOfInterval, format, isSameMonth, isToday } from "date-fns";
import { fr } from "date-fns/locale";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/contexts/ConfirmContext";

const DAYS = [
  { value: 1, label: "Lundi" },
  { value: 2, label: "Mardi" },
  { value: 3, label: "Mercredi" },
  { value: 4, label: "Jeudi" },
  { value: 5, label: "Vendredi" },
  { value: 6, label: "Samedi" }
];

export default function Timetable() {
  const { can, schoolId } = useAuth();
  // Clic sur une case (créer/modifier) et glisser-déposer exigent le même
  // niveau de droit ; le retrait exige spécifiquement le droit "Supprimer".
  const canEditTimetable = can('timetable', 'edit') || can('timetable', 'create');
  const canDeleteTimetable = can('timetable', 'delete');
  const { selectedYear } = useSchoolYear();
  const { settings } = useSettings();
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState("base"); // "base" | "calendar" | "teacher"
  const [isLoading, setIsLoading] = useState(true);
  const [printTableData, setPrintTableData] = useState(null);

  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [classSubjects, setClassSubjects] = useState([]); // fusionné avec subjectName/teacherName
  const [baseSlots, setBaseSlots] = useState([]);
  const [overrides, setOverrides] = useState([]);
  const [holidays, setHolidays] = useState([]);

  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedTeacherId, setSelectedTeacherId] = useState("");

  const [showPeriodsManager, setShowPeriodsManager] = useState(false);
  const [showHolidaysManager, setShowHolidaysManager] = useState(false);
  const [activeCell, setActiveCell] = useState(null); // planning de base : { dayOfWeek, dayLabel, period, existingSlot }
  const [dragOverCell, setDragOverCell] = useState(null);

  // ✅ État du calendrier
  const [calendarView, setCalendarView] = useState("week"); // "week" | "month" | "year"
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [activeOverrideCell, setActiveOverrideCell] = useState(null); // { dateStr, dayOfWeek, dateLabel, period, existingOverride }
  const [calendarDragOverCell, setCalendarDragOverCell] = useState(null);

  useEffect(() => {
    loadData();
  }, [selectedYear]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [classesRes, teachersRes, subjectsRes, classSubjectsRes, slotsRes, periodsRes, overridesRes, holidaysRes] = await Promise.all([
        supabase.from('classes').select('*').order('name'),
        supabase.from('teachers').select('*'),
        supabase.from('subjects').select('*'),
        supabase.from('class_subjects').select('*').eq('school_year', selectedYear),
        supabase.from('timetable_slots').select('*').eq('school_year', selectedYear),
        supabase.from('time_periods').select('*').order('start_time'),
        supabase.from('timetable_overrides').select('*'),
        supabase.from('holidays').select('*').order('start_date')
      ]);

      const teachersData = teachersRes.data || [];
      const subjectsData = subjectsRes.data || [];

      // ✅ Fusion class_subjects + catalogue matières + enseignants (pas de jointure SQL disponible)
      const mergedClassSubjects = (classSubjectsRes.data || []).map(cs => {
        const subject = subjectsData.find(s => s.id === cs.subject_id);
        const teacher = teachersData.find(t => t.id === cs.teacher_id);
        return {
          ...cs,
          subjectName: subject?.name || "Matière supprimée",
          teacherName: teacher ? `${teacher.first_name} ${teacher.last_name}` : null
        };
      });

      setClasses(classesRes.data || []);
      setTeachers(teachersData);
      setPeriods(periodsRes.data || []);
      setClassSubjects(mergedClassSubjects);
      setBaseSlots(slotsRes.data || []);
      setOverrides(overridesRes.data || []);
      setHolidays(holidaysRes.data || []);

      setSelectedClassId(prev => prev || (classesRes.data?.[0]?.id ?? ""));
      setSelectedTeacherId(prev => prev || (teachersData?.[0]?.id ?? ""));
    } catch (error) {
      console.error('Erreur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useRealtimeRefresh(
    ['classes', 'teachers', 'subjects', 'class_subjects', 'timetable_slots', 'time_periods', 'timetable_overrides', 'holidays'],
    schoolId,
    loadData
  );

  const periodLabel = (period) => {
    const autoLabel = `${period.start_time} – ${period.end_time}`;
    return period.label && period.label !== autoLabel ? `${autoLabel} (${period.label})` : autoLabel;
  };

  // ========================= Planning de base =========================

  const getBaseSlot = (classId, dayOfWeek, periodId) =>
    baseSlots.find(s => s.class_id === classId && s.day_of_week === dayOfWeek && s.period_id === periodId);

  const openCell = (dayOfWeek, dayLabel, period, existingSlot) => {
    setActiveCell({ dayOfWeek, dayLabel, period, existingSlot: existingSlot || null });
  };

  const assignSlot = async (dayOfWeek, dayLabel, period, classSubjectId, existingSlot) => {
    const classSubject = classSubjects.find(cs => cs.id === classSubjectId);
    if (!classSubject) return;

    const conflict = findConflictingSlot({
      slots: baseSlots,
      classSubjects,
      classes,
      dayOfWeek,
      periodId: period.id,
      teacherId: classSubject.teacher_id,
      classId: selectedClassId,
      excludeSlotId: existingSlot?.id
    });

    if (conflict) {
      notify(`❌ Conflit : cet enseignant est déjà occupé sur ${dayLabel} - ${period.label} dans la classe "${conflict.className}".`, { variant: 'destructive' });
      return;
    }

    try {
      if (existingSlot) {
        const { error } = await supabase.from('timetable_slots').update({ class_subject_id: classSubjectId }).eq('id', existingSlot.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('timetable_slots').insert([{
          class_id: selectedClassId,
          class_subject_id: classSubjectId,
          day_of_week: dayOfWeek,
          period_id: period.id,
          school_year: selectedYear,
          room: null
        }]);
        if (error) throw error;
      }
      await loadData();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de l'affectation", { variant: 'destructive' });
    }
  };

  const removeSlot = async (e, slotId) => {
    e.stopPropagation();
    if (!(await confirm("Retirer cette matière de ce créneau ?"))) return;
    try {
      const { error } = await supabase.from('timetable_slots').delete().eq('id', slotId);
      if (error) throw error;
      await loadData();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de la suppression", { variant: 'destructive' });
    }
  };

  const handleDrop = (e, dayOfWeek, dayLabel, period, existingSlot) => {
    e.preventDefault();
    setDragOverCell(null);
    const classSubjectId = e.dataTransfer.getData('text/plain');
    if (!classSubjectId) return;
    assignSlot(dayOfWeek, dayLabel, period, classSubjectId, existingSlot);
  };

  // ========================= Calendrier (dates réelles) =========================

  const goPrev = () => {
    if (calendarView === "week") setCalendarDate(d => addWeeks(d, -1));
    else if (calendarView === "month") setCalendarDate(d => addMonths(d, -1));
    else setCalendarDate(d => addYears(d, -1));
  };
  const goNext = () => {
    if (calendarView === "week") setCalendarDate(d => addWeeks(d, 1));
    else if (calendarView === "month") setCalendarDate(d => addMonths(d, 1));
    else setCalendarDate(d => addYears(d, 1));
  };
  const goToday = () => setCalendarDate(new Date());

  const jumpToWeek = (date) => {
    setCalendarDate(date);
    setCalendarView("week");
  };
  const jumpToMonth = (date) => {
    setCalendarDate(date);
    setCalendarView("month");
  };

  const openOverrideCell = (dateStr, dayOfWeek, dateLabel, period, existingOverride) => {
    setActiveOverrideCell({ dateStr, dayOfWeek, dateLabel, period, existingOverride: existingOverride || null });
  };

  const assignOverride = async (dateStr, dayOfWeek, dateLabel, period, classSubjectId, existingOverride) => {
    const classSubject = classSubjects.find(cs => cs.id === classSubjectId);
    if (!classSubject) return;

    const conflict = findConflictForDate({
      dateStr, dayOfWeek, periodId: period.id,
      teacherId: classSubject.teacher_id,
      classId: selectedClassId,
      classes, classSubjects, baseSlots, overrides, holidays
    });

    if (conflict) {
      notify(`❌ Conflit : cet enseignant est déjà occupé sur ${dateLabel} - ${period.label} dans la classe "${conflict.className}".`, { variant: 'destructive' });
      return;
    }

    try {
      if (existingOverride) {
        const { error } = await supabase.from('timetable_overrides').update({ class_subject_id: classSubjectId }).eq('id', existingOverride.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('timetable_overrides').insert([{
          class_id: selectedClassId,
          date: dateStr,
          period_id: period.id,
          class_subject_id: classSubjectId,
          room: null
        }]);
        if (error) throw error;
      }
      await loadData();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur lors de l'affectation", { variant: 'destructive' });
    }
  };

  // ✅ Retire un créneau du calendrier : supprime l'exception si elle existe,
  // sinon crée une exception "pas de cours" pour neutraliser le planning de base ce jour-là
  const quickRemoveFromCalendar = async (e, entry, dateStr, period) => {
    e.stopPropagation();
    try {
      if (entry.type === 'override') {
        if (!(await confirm("Retirer cette exception (revenir au planning de base) ?"))) return;
        const { error } = await supabase.from('timetable_overrides').delete().eq('id', entry.override.id);
        if (error) throw error;
      } else if (entry.type === 'base') {
        if (!(await confirm("Marquer « pas de cours » pour cette date uniquement ?"))) return;
        const { error } = await supabase.from('timetable_overrides').insert([{
          class_id: selectedClassId,
          date: dateStr,
          period_id: period.id,
          class_subject_id: null,
          room: null
        }]);
        if (error) throw error;
      }
      await loadData();
    } catch (error) {
      console.error('Erreur:', error);
      notify("Erreur", { variant: 'destructive' });
    }
  };

  const handleCalendarDrop = (e, dateStr, dayOfWeek, dateLabel, period, existingOverride) => {
    e.preventDefault();
    setCalendarDragOverCell(null);
    const classSubjectId = e.dataTransfer.getData('text/plain');
    if (!classSubjectId) return;
    assignOverride(dateStr, dayOfWeek, dateLabel, period, classSubjectId, existingOverride);
  };

  // ========================= Export PDF =========================

  const cellText = (cs) => (cs ? `${cs.subjectName}${cs.teacherName ? `\n${cs.teacherName}` : ''}` : '-');

  const pdfTable = (doc, startY, head, body) => {
    const [r, g, b] = hexToRgb(getTheme(settings?.theme_key).primary);
    autoTable(doc, {
      startY,
      head: [head],
      body,
      theme: 'grid',
      headStyles: { fillColor: [r, g, b], textColor: [255, 255, 255], fontSize: 9, fontStyle: 'bold', halign: 'center' },
      bodyStyles: { fontSize: 8, halign: 'center', valign: 'middle' },
      columnStyles: { 0: { fontStyle: 'bold', halign: 'left', cellWidth: 35 } }
    });
  };

  const buildBasePlanningTable = () => {
    const head = ["Créneau", ...DAYS.map(d => d.label)];
    const body = periods.map(period => {
      const row = [periodLabel(period)];
      DAYS.forEach(day => {
        const slot = getBaseSlot(selectedClassId, day.value, period.id);
        const cs = slot ? classSubjects.find(c => c.id === slot.class_subject_id) : null;
        row.push(cellText(cs));
      });
      return row;
    });
    return { head, body };
  };

  const handlePrintBasePlanning = () => {
    const cls = classes.find(c => c.id === selectedClassId);
    if (!cls) return;
    const { head, body } = buildBasePlanningTable();
    setPrintTableData({
      title: `Emploi du temps — ${cls.name}`,
      subtitleLines: [`Année scolaire ${selectedYear} — Planning de base`],
      headers: head,
      rows: body
    });
  };

  const exportBasePlanningPDF = () => {
    const cls = classes.find(c => c.id === selectedClassId);
    if (!cls) return;

    const doc = new jsPDF({ orientation: 'landscape' });
    const startY = drawPdfHeader(doc, {
      title: `Emploi du temps — ${cls.name}`,
      subtitleLines: [`Année scolaire ${selectedYear} — Planning de base`],
      settings
    });

    const { head, body } = buildBasePlanningTable();

    pdfTable(doc, startY, head, body);
    drawPdfFooter(doc);
    doc.save(`emploi-du-temps-${cls.name.replace(/\s+/g, '-')}-${selectedYear}.pdf`);
  };

  const buildWeekPlanningTable = () => {
    const head = ["Créneau", ...weekDates.map(d => format(d, "EEE d MMM", { locale: fr }))];
    const body = periods.map(period => {
      const row = [periodLabel(period)];
      weekDates.forEach((date, i) => {
        const dateStr = format(date, 'yyyy-MM-dd');
        const dayOfWeek = i + 1;
        const entry = getEffectiveEntry({ classId: selectedClassId, dateStr, dayOfWeek, periodId: period.id, baseSlots, overrides, holidays });

        if (entry.type === 'holiday') {
          row.push(`Férié${entry.holiday.label ? ` - ${entry.holiday.label}` : ''}`);
          return;
        }
        if (entry.type === 'override' && !entry.override.class_subject_id) {
          row.push('Pas de cours');
          return;
        }
        const csId = entry.type === 'override' ? entry.override.class_subject_id : entry.type === 'base' ? entry.slot.class_subject_id : null;
        const cs = csId ? classSubjects.find(c => c.id === csId) : null;
        row.push(cellText(cs));
      });
      return row;
    });
    return { head, body };
  };

  const handlePrintWeek = () => {
    const cls = classes.find(c => c.id === selectedClassId);
    if (!cls) return;
    const { head, body } = buildWeekPlanningTable();
    setPrintTableData({
      title: `Emploi du temps — ${cls.name}`,
      subtitleLines: [`Semaine du ${format(weekDates[0], "d MMMM", { locale: fr })} au ${format(weekDates[5], "d MMMM yyyy", { locale: fr })}`],
      headers: head,
      rows: body
    });
  };

  const exportWeekPDF = () => {
    const cls = classes.find(c => c.id === selectedClassId);
    if (!cls) return;

    const doc = new jsPDF({ orientation: 'landscape' });
    const startY = drawPdfHeader(doc, {
      title: `Emploi du temps — ${cls.name}`,
      subtitleLines: [`Semaine du ${format(weekDates[0], "d MMMM", { locale: fr })} au ${format(weekDates[5], "d MMMM yyyy", { locale: fr })}`],
      settings
    });

    const { head, body } = buildWeekPlanningTable();

    pdfTable(doc, startY, head, body);
    drawPdfFooter(doc);
    doc.save(`emploi-du-temps-${cls.name.replace(/\s+/g, '-')}-semaine-${format(weekDates[0], 'yyyy-MM-dd')}.pdf`);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-lg text-slate-600">Chargement...</div>
      </div>
    );
  }

  const classSubjectsForSelectedClass = classSubjects.filter(cs => cs.class_id === selectedClassId);

  const teacherClassSubjectIds = classSubjects
    .filter(cs => cs.teacher_id === selectedTeacherId)
    .map(cs => cs.id);
  const teacherSlots = baseSlots.filter(s => teacherClassSubjectIds.includes(s.class_subject_id));

  // ✅ Palette de matières à glisser, réutilisée par les 2 onglets éditables
  const renderPalette = () => {
    if (!canEditTimetable) return null;
    return (
      <div className="lg:w-60 flex-shrink-0">
        <div className="bg-white rounded-2xl border border-slate-100 p-4 lg:sticky lg:top-20">
          <h4 className="font-semibold text-slate-700 mb-1">Matières de la classe</h4>
          <p className="text-xs text-slate-500 mb-3">Glissez une matière sur une case pour l'affecter.</p>
          <div className="space-y-2">
            {classSubjectsForSelectedClass.map(cs => (
              <div
                key={cs.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', cs.id)}
                className="flex items-center gap-2 p-3 bg-purple-50 border border-purple-200 rounded-lg cursor-grab active:cursor-grabbing"
              >
                <GripVertical className="w-4 h-4 text-purple-300 flex-shrink-0" />
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 text-sm truncate">{cs.subjectName}</p>
                  <p className="text-xs text-slate-500 truncate">{cs.teacherName || "Non assigné"}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // ✅ Semaine du calendrier : 6 vraies dates Lundi→Samedi
  const weekStart = startOfWeek(calendarDate, { weekStartsOn: 1 });
  const weekDates = Array.from({ length: 6 }, (_, i) => addDays(weekStart, i));

  // ✅ Mois du calendrier : grille complète (semaines entières, 7 colonnes Lundi→Dimanche)
  const monthStart = startOfMonth(calendarDate);
  const monthGridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const monthGridEnd = endOfWeek(new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 0), { weekStartsOn: 1 });
  const monthDays = eachDayOfInterval({ start: monthGridStart, end: monthGridEnd });

  // ✅ Année scolaire sélectionnée → 12 mois (septembre → août)
  const [startYearStr] = selectedYear.split('-');
  const startYear = Number(startYearStr);
  const yearMonths = Array.from({ length: 12 }, (_, i) => {
    const monthIndex = (8 + i) % 12;
    const year = i < 4 ? startYear : startYear + 1;
    return new Date(year, monthIndex, 1);
  });

  const dayOfWeekOf = (date) => {
    const d = date.getDay(); // 0=Dim..6=Sam
    return d === 0 ? null : d; // notre échelle 1=Lun..6=Sam ; dimanche = pas classe
  };

  const renderMiniMonth = (monthDate) => {
    const mStart = startOfMonth(monthDate);
    const gridStart = startOfWeek(mStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0), { weekStartsOn: 1 });
    const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

    return (
      <button
        type="button"
        key={monthDate.toISOString()}
        onClick={() => jumpToMonth(monthDate)}
        className="bg-white rounded-xl border border-slate-100 p-3 hover:shadow-md transition-shadow text-left"
      >
        <p className="font-semibold text-slate-800 text-sm mb-2 capitalize">{format(monthDate, "MMMM yyyy", { locale: fr })}</p>
        <div className="grid grid-cols-7 gap-0.5 text-[10px] text-center">
          {days.map(day => {
            const inMonth = isSameMonth(day, monthDate);
            const holiday = getHolidayForDate(holidays, format(day, 'yyyy-MM-dd'));
            return (
              <div
                key={day.toISOString()}
                className={`rounded-sm py-0.5 ${!inMonth ? "text-slate-300" : holiday ? "bg-red-100 text-red-700 font-medium" : "text-slate-600"}`}
                title={holiday?.label}
              >
                {format(day, "d")}
              </div>
            );
          })}
        </div>
      </button>
    );
  };

  return (
    <div>
      <PageHeader
        title="Emploi du temps"
        subtitle={`Année scolaire ${selectedYear}`}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="flex gap-2 border-b">
          <button type="button" onClick={() => setActiveTab("base")} className={`px-4 py-2 font-medium transition-colors ${activeTab === "base" ? "text-[var(--brand-primary)] border-b-2 border-[var(--brand-primary)]" : "text-slate-500 hover:text-slate-700"}`}>
            Planning de base
          </button>
          <button type="button" onClick={() => setActiveTab("calendar")} className={`px-4 py-2 font-medium transition-colors ${activeTab === "calendar" ? "text-[var(--brand-primary)] border-b-2 border-[var(--brand-primary)]" : "text-slate-500 hover:text-slate-700"}`}>
            Calendrier
          </button>
          <button type="button" onClick={() => setActiveTab("teacher")} className={`px-4 py-2 font-medium transition-colors ${activeTab === "teacher" ? "text-[var(--brand-primary)] border-b-2 border-[var(--brand-primary)]" : "text-slate-500 hover:text-slate-700"}`}>
            Par enseignant
          </button>
        </div>

        <div className="flex gap-2">
          {can('timetable', 'edit') && (
            <Button variant="outline" onClick={() => setShowHolidaysManager(true)}>
              <CalendarOff className="w-4 h-4 mr-2" />
              Jours fériés
            </Button>
          )}
          {can('timetable', 'edit') && (
            <Button variant="outline" onClick={() => setShowPeriodsManager(true)}>
              <Clock className="w-4 h-4 mr-2" />
              Créneaux horaires
            </Button>
          )}
        </div>
      </div>

      {periods.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="Aucun créneau horaire défini"
          description="Définissez d'abord les créneaux horaires de l'établissement (ex: 7h30-8h20) avant de composer un emploi du temps."
          action={can('timetable', 'edit') ? () => setShowPeriodsManager(true) : undefined}
          actionLabel="Gérer les créneaux horaires"
        />
      ) : classes.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Aucune classe créée"
          description="Créez d'abord vos classes pour pouvoir composer leur emploi du temps."
        />
      ) : activeTab === "base" ? (
        <>
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="max-w-xs w-full">
              <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                <SelectTrigger><SelectValue placeholder="Sélectionner une classe" /></SelectTrigger>
                <SelectContent>
                  {classes.map(cls => <SelectItem key={cls.id} value={cls.id}>{cls.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button variant="outline" onClick={exportBasePlanningPDF} disabled={!selectedClassId}>
              <Download className="w-4 h-4 mr-2" />
              Télécharger PDF
            </Button>
            <Button variant="outline" onClick={handlePrintBasePlanning} disabled={!selectedClassId}>
              <Printer className="w-4 h-4 mr-2" />
              Imprimer
            </Button>
          </div>

          {classSubjectsForSelectedClass.length === 0 ? (
            <div className="p-4 mb-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
              Aucune matière n'est affectée à cette classe pour l'année {selectedYear}. Ajoutez-en depuis la fiche de la classe (onglet Matières).
            </div>
          ) : (
            <div className="flex flex-col lg:flex-row gap-4">
              {renderPalette()}
              <div className="flex-1 bg-white rounded-2xl border border-slate-100 overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50">
                      <th className="border border-slate-200 px-3 py-2 text-left w-40">Créneau</th>
                      {DAYS.map(day => <th key={day.value} className="border border-slate-200 px-3 py-2 text-center">{day.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {periods.map(period => (
                      <tr key={period.id}>
                        <td className="border border-slate-200 px-3 py-2 align-top font-medium text-slate-800">
                          {periodLabel(period)}
                        </td>
                        {DAYS.map(day => {
                          const slot = getBaseSlot(selectedClassId, day.value, period.id);
                          const cs = slot ? classSubjects.find(c => c.id === slot.class_subject_id) : null;
                          const cellKey = `${day.value}-${period.id}`;
                          const isDragOver = dragOverCell === cellKey;
                          return (
                            <td
                              key={day.value}
                              className={`border border-slate-200 px-2 py-2 align-top transition-colors group relative ${canEditTimetable ? "cursor-pointer" : "cursor-default"} ${isDragOver ? "bg-purple-100" : "hover:bg-slate-50"}`}
                              onClick={canEditTimetable ? () => openCell(day.value, day.label, period, slot) : undefined}
                              onDragOver={canEditTimetable ? (e) => e.preventDefault() : undefined}
                              onDragEnter={canEditTimetable ? () => setDragOverCell(cellKey) : undefined}
                              onDragLeave={canEditTimetable ? () => setDragOverCell(prev => (prev === cellKey ? null : prev)) : undefined}
                              onDrop={canEditTimetable ? (e) => handleDrop(e, day.value, day.label, period, slot) : undefined}
                            >
                              {cs ? (
                                <div>
                                  <div className="flex items-start justify-between gap-1">
                                    <p className="font-medium text-slate-800">{cs.subjectName}</p>
                                    {canDeleteTimetable && (
                                      <button type="button" onClick={(e) => removeSlot(e, slot.id)} className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-opacity flex-shrink-0" title="Retirer">
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-500">{cs.teacherName || "Non assigné"}</p>
                                </div>
                              ) : canEditTimetable ? (
                                <div className="flex items-center justify-center text-slate-300 py-2"><Plus className="w-4 h-4" /></div>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : activeTab === "calendar" ? (
        <>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
            <div className="max-w-xs w-full">
              <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                <SelectTrigger><SelectValue placeholder="Sélectionner une classe" /></SelectTrigger>
                <SelectContent>
                  {classes.map(cls => <SelectItem key={cls.id} value={cls.id}>{cls.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
                {[["week", "Semaine"], ["month", "Mois"], ["year", "Année"]].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setCalendarView(value)}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${calendarView === value ? "bg-white shadow text-[var(--brand-primary)]" : "text-slate-500"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Button variant="outline" size="icon" onClick={goPrev}><ChevronLeft className="w-4 h-4" /></Button>
              <Button variant="outline" onClick={goToday}>Aujourd'hui</Button>
              <Button variant="outline" size="icon" onClick={goNext}><ChevronRight className="w-4 h-4" /></Button>
              {calendarView === "week" && (
                <>
                  <Button variant="outline" onClick={exportWeekPDF} disabled={!selectedClassId}>
                    <Download className="w-4 h-4 mr-2" />
                    PDF
                  </Button>
                  <Button variant="outline" onClick={handlePrintWeek} disabled={!selectedClassId}>
                    <Printer className="w-4 h-4 mr-2" />
                    Imprimer
                  </Button>
                </>
              )}
            </div>
          </div>

          {classSubjectsForSelectedClass.length === 0 && (
            <div className="p-4 mb-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
              Aucune matière n'est affectée à cette classe pour l'année {selectedYear}.
            </div>
          )}

          {calendarView === "week" && (
            <div className="flex flex-col lg:flex-row gap-4">
              {renderPalette()}
              <div className="flex-1 bg-white rounded-2xl border border-slate-100 overflow-x-auto">
                <div className="px-4 py-3 border-b border-slate-100 font-medium text-slate-700 capitalize">
                  Semaine du {format(weekDates[0], "d MMMM", { locale: fr })} au {format(weekDates[5], "d MMMM yyyy", { locale: fr })}
                </div>
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50">
                      <th className="border border-slate-200 px-3 py-2 text-left w-40">Créneau</th>
                      {weekDates.map((date, i) => (
                        <th key={i} className={`border border-slate-200 px-3 py-2 text-center capitalize ${isToday(date) ? "bg-blue-50 text-[var(--brand-primary)]" : ""}`}>
                          {format(date, "EEE d MMM", { locale: fr })}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {periods.map(period => (
                      <tr key={period.id}>
                        <td className="border border-slate-200 px-3 py-2 align-top font-medium text-slate-800">
                          {periodLabel(period)}
                        </td>
                        {weekDates.map((date, i) => {
                          const dateStr = format(date, 'yyyy-MM-dd');
                          const dayOfWeek = i + 1;
                          const entry = getEffectiveEntry({ classId: selectedClassId, dateStr, dayOfWeek, periodId: period.id, baseSlots, overrides, holidays });
                          const cellKey = `${dateStr}-${period.id}`;
                          const isDragOver = calendarDragOverCell === cellKey;
                          const dateLabel = format(date, "EEEE d MMMM", { locale: fr });

                          if (entry.type === 'holiday') {
                            return (
                              <td key={i} className="border border-slate-200 px-2 py-2 align-top bg-red-50 text-center text-xs text-red-600">
                                Jour férié{entry.holiday.label ? ` — ${entry.holiday.label}` : ""}
                              </td>
                            );
                          }

                          const cs = entry.type === 'override'
                            ? (entry.override.class_subject_id ? classSubjects.find(c => c.id === entry.override.class_subject_id) : null)
                            : entry.type === 'base' ? classSubjects.find(c => c.id === entry.slot.class_subject_id) : null;
                          const isCancelled = entry.type === 'override' && !entry.override.class_subject_id;

                          return (
                            <td
                              key={i}
                              className={`border border-slate-200 px-2 py-2 align-top transition-colors group relative ${canEditTimetable ? "cursor-pointer" : "cursor-default"} ${isDragOver ? "bg-purple-100" : "hover:bg-slate-50"}`}
                              onClick={canEditTimetable ? () => openOverrideCell(dateStr, dayOfWeek, dateLabel, period, entry.type === 'override' ? entry.override : null) : undefined}
                              onDragOver={canEditTimetable ? (e) => e.preventDefault() : undefined}
                              onDragEnter={canEditTimetable ? () => setCalendarDragOverCell(cellKey) : undefined}
                              onDragLeave={canEditTimetable ? () => setCalendarDragOverCell(prev => (prev === cellKey ? null : prev)) : undefined}
                              onDrop={canEditTimetable ? (e) => handleCalendarDrop(e, dateStr, dayOfWeek, dateLabel, period, entry.type === 'override' ? entry.override : null) : undefined}
                            >
                              {isCancelled ? (
                                <p className="text-xs text-slate-400 italic text-center py-2">Pas de cours</p>
                              ) : cs ? (
                                <div>
                                  <div className="flex items-start justify-between gap-1">
                                    <p className="font-medium text-slate-800">{cs.subjectName}</p>
                                    {canDeleteTimetable && (
                                      <button type="button" onClick={(e) => quickRemoveFromCalendar(e, entry, dateStr, period)} className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-opacity flex-shrink-0" title="Retirer">
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-500">{cs.teacherName || "Non assigné"}</p>
                                  {entry.type === 'override' && <Badge variant="outline" className="mt-1 text-[10px]">modifié</Badge>}
                                </div>
                              ) : canEditTimetable ? (
                                <div className="flex items-center justify-center text-slate-300 py-2"><Plus className="w-4 h-4" /></div>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {calendarView === "month" && (
            <div className="bg-white rounded-2xl border border-slate-100 p-4">
              <p className="font-semibold text-slate-800 capitalize mb-3">{format(calendarDate, "MMMM yyyy", { locale: fr })}</p>
              <div className="grid grid-cols-7 gap-1 text-xs">
                {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map(d => (
                  <div key={d} className="text-center font-medium text-slate-500 pb-1">{d}</div>
                ))}
                {monthDays.map(day => {
                  const inMonth = isSameMonth(day, calendarDate);
                  const dateStr = format(day, 'yyyy-MM-dd');
                  const holiday = getHolidayForDate(holidays, dateStr);
                  const dow = dayOfWeekOf(day);
                  const count = inMonth && dow && !holiday
                    ? periods.filter(p => {
                        const entry = getEffectiveEntry({ classId: selectedClassId, dateStr, dayOfWeek: dow, periodId: p.id, baseSlots, overrides, holidays });
                        if (entry.type === 'base') return true;
                        if (entry.type === 'override') return !!entry.override.class_subject_id;
                        return false;
                      }).length
                    : 0;

                  return (
                    <button
                      type="button"
                      key={day.toISOString()}
                      onClick={() => jumpToWeek(day)}
                      className={`aspect-square rounded-lg border p-1.5 text-left transition-colors ${
                        !inMonth ? "border-transparent text-slate-300" :
                        holiday ? "bg-red-50 border-red-200" :
                        "border-slate-100 hover:bg-slate-50"
                      } ${isToday(day) ? "ring-2 ring-[var(--brand-primary)]" : ""}`}
                      title={holiday?.label}
                    >
                      <div className="font-medium">{format(day, "d")}</div>
                      {inMonth && holiday && <div className="text-[10px] text-red-600 truncate">{holiday.label}</div>}
                      {inMonth && !holiday && count > 0 && <div className="text-[10px] text-slate-400">{count} cours</div>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {calendarView === "year" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {yearMonths.map(m => renderMiniMonth(m))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="mb-4 max-w-xs">
            <Select value={selectedTeacherId} onValueChange={setSelectedTeacherId}>
              <SelectTrigger><SelectValue placeholder="Sélectionner un enseignant" /></SelectTrigger>
              <SelectContent>
                {teachers.map(teacher => (
                  <SelectItem key={teacher.id} value={teacher.id}>{teacher.first_name} {teacher.last_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50">
                  <th className="border border-slate-200 px-3 py-2 text-left w-40">Créneau</th>
                  {DAYS.map(day => <th key={day.value} className="border border-slate-200 px-3 py-2 text-center">{day.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {periods.map(period => (
                  <tr key={period.id}>
                    <td className="border border-slate-200 px-3 py-2 align-top font-medium text-slate-800">
                      {periodLabel(period)}
                    </td>
                    {DAYS.map(day => {
                      const slot = teacherSlots.find(s => s.day_of_week === day.value && s.period_id === period.id);
                      const cs = slot ? classSubjects.find(c => c.id === slot.class_subject_id) : null;
                      const cls = slot ? classes.find(c => c.id === slot.class_id) : null;
                      return (
                        <td key={day.value} className="border border-slate-200 px-2 py-2 align-top">
                          {cs ? (
                            <div>
                              <p className="font-medium text-slate-800">{cs.subjectName}</p>
                              <p className="text-xs text-slate-500">{cls?.name}</p>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-300 text-center py-2">Libre</p>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <PeriodsManager open={showPeriodsManager} onClose={() => setShowPeriodsManager(false)} onChange={loadData} />
      <HolidaysManager open={showHolidaysManager} onClose={() => setShowHolidaysManager(false)} onChange={loadData} referenceYear={selectedYear} />

      {activeCell && (
        <SlotForm
          open={!!activeCell}
          onClose={() => setActiveCell(null)}
          className={classes.find(c => c.id === selectedClassId)?.name}
          dayLabel={activeCell.dayLabel}
          dayOfWeek={activeCell.dayOfWeek}
          period={activeCell.period}
          schoolYear={selectedYear}
          classId={selectedClassId}
          classSubjectsForClass={classSubjectsForSelectedClass}
          allTimetableSlots={baseSlots}
          allClassSubjects={classSubjects}
          classes={classes}
          existingSlot={activeCell.existingSlot}
          onSave={loadData}
        />
      )}

      {activeOverrideCell && (
        <OverrideForm
          open={!!activeOverrideCell}
          onClose={() => setActiveOverrideCell(null)}
          className={classes.find(c => c.id === selectedClassId)?.name}
          dateLabel={activeOverrideCell.dateLabel}
          dateStr={activeOverrideCell.dateStr}
          dayOfWeek={activeOverrideCell.dayOfWeek}
          period={activeOverrideCell.period}
          classId={selectedClassId}
          classSubjectsForClass={classSubjectsForSelectedClass}
          classSubjects={classSubjects}
          baseSlots={baseSlots}
          overrides={overrides}
          holidays={holidays}
          classes={classes}
          existingOverride={activeOverrideCell.existingOverride}
          onSave={loadData}
        />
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
