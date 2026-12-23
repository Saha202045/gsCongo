import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import PageHeader from "@/components/common/PageHeader";
import {
  Database, Download, Play, FileText, Filter, Plus, X,
  Trash2, Save, FolderOpen, Link2, Search, Eye, AlertCircle, Columns, Printer
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useSettings } from '@/contexts/SettingsContext';
import { drawPdfHeader, drawPdfFooter, hexToRgb } from "@/lib/pdfBranding";
import PrintableTable from "@/components/common/PrintableTable";
import PrintPreviewModal from "@/components/common/PrintPreviewModal";
import { getTheme } from "@/lib/themes";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/contexts/ConfirmContext";
import PredefinedReports from "@/components/database-query/PredefinedReports";

export default function DatabaseQuery() {
  const { settings } = useSettings();
  const confirm = useConfirm();
  // États principaux
  const [isLoading, setIsLoading] = useState(false);
  const [allData, setAllData] = useState({});

  // États de la requête
  const [activeTab, setActiveTab] = useState("reports");
  const [selectedTables, setSelectedTables] = useState([]);
  const [joins, setJoins] = useState([]);
  const [filters, setFilters] = useState([]);
  const [selectedColumns, setSelectedColumns] = useState([]); // ✅ Ajouté
  const [queryResults, setQueryResults] = useState([]);
  const [isQuerying, setIsQuerying] = useState(false);
  const [savedQueries, setSavedQueries] = useState([]);
  const [currentQueryName, setCurrentQueryName] = useState("");
  const [queryError, setQueryError] = useState("");
  const [printTableData, setPrintTableData] = useState(null);

  // Configuration des tables et colonnes
  const tableConfig = {
    students: {
      label: "Élèves",
      icon: "👨‍🎓",
      columns: [
        { key: "id", label: "ID", type: "uuid" },
        { key: "matricule", label: "Matricule", type: "text" },
        { key: "first_name", label: "Prénom", type: "text" },
        { key: "last_name", label: "Nom", type: "text" },
        { key: "gender", label: "Genre", type: "text" },
        { key: "birth_date", label: "Date de naissance", type: "date" },
        { key: "class_id", label: "ID Classe", type: "uuid" },
        { key: "status", label: "Statut", type: "text" },
        { key: "school_year", label: "Année scolaire", type: "text" }
      ],
      relations: {
        class_id: { table: "classes", column: "id" }
      }
    },
    classes: {
      label: "Classes",
      icon: "📚",
      columns: [
        { key: "id", label: "ID", type: "uuid" },
        { key: "name", label: "Nom", type: "text" },
        { key: "level", label: "Niveau", type: "text" },
        { key: "school_year", label: "Année scolaire", type: "text" },
        { key: "capacity", label: "Capacité", type: "number" }
      ],
      relations: {}
    },
    teachers: {
      label: "Enseignants",
      icon: "👨‍🏫",
      columns: [
        { key: "id", label: "ID", type: "uuid" },
        { key: "first_name", label: "Prénom", type: "text" },
        { key: "last_name", label: "Nom", type: "text" },
        { key: "email", label: "Email", type: "text" },
        { key: "phone", label: "Téléphone", type: "text" },
        { key: "status", label: "Statut", type: "text" }
      ],
      relations: {}
    },
    payments: {
      label: "Paiements",
      icon: "💳",
      columns: [
        { key: "id", label: "ID", type: "uuid" },
        { key: "student_id", label: "ID Élève", type: "uuid" },
        { key: "amount", label: "Montant", type: "number" },
        { key: "payment_date", label: "Date", type: "date" },
        { key: "payment_type", label: "Type", type: "text" },
        { key: "payment_method", label: "Méthode", type: "text" },
        { key: "school_year", label: "Année scolaire", type: "text" }
      ],
      relations: {
        student_id: { table: "students", column: "id" }
      }
    },
    grades: {
      label: "Notes",
      icon: "📝",
      columns: [
        { key: "id", label: "ID", type: "uuid" },
        { key: "student_id", label: "ID Élève", type: "uuid" },
        { key: "subject_id", label: "ID Matière", type: "uuid" },
        { key: "class_id", label: "ID Classe", type: "uuid" },
        { key: "grade", label: "Note", type: "number" },
        { key: "grade_type", label: "Type", type: "text" },
        { key: "trimester", label: "Trimestre", type: "text" },
        { key: "school_year", label: "Année scolaire", type: "text" }
      ],
      relations: {
        student_id: { table: "students", column: "id" },
        subject_id: { table: "subjects", column: "id" },
        class_id: { table: "classes", column: "id" }
      }
    },
    subjects: {
      label: "Matières",
      icon: "📖",
      columns: [
        { key: "id", label: "ID", type: "uuid" },
        { key: "name", label: "Nom", type: "text" },
        { key: "code", label: "Code", type: "text" },
        { key: "hours_per_week", label: "Heures/semaine", type: "number" }
      ],
      relations: {}
    },
    class_subjects: {
      label: "Matières par classe",
      icon: "🔗",
      columns: [
        { key: "id", label: "ID", type: "uuid" },
        { key: "class_id", label: "ID Classe", type: "uuid" },
        { key: "subject_id", label: "ID Matière", type: "uuid" },
        { key: "teacher_id", label: "ID Enseignant", type: "uuid" },
        { key: "coefficient", label: "Coefficient", type: "number" },
        { key: "school_year", label: "Année scolaire", type: "text" }
      ],
      relations: {
        class_id: { table: "classes", column: "id" },
        subject_id: { table: "subjects", column: "id" },
        teacher_id: { table: "teachers", column: "id" }
      }
    },
    payrolls: {
      label: "Fiches de paie",
      icon: "💰",
      columns: [
        { key: "id", label: "ID", type: "uuid" },
        { key: "teacher_id", label: "ID Enseignant", type: "uuid" },
        { key: "month", label: "Mois", type: "text" },
        { key: "year", label: "Année", type: "number" },
        { key: "base_salary", label: "Salaire de base", type: "number" },
        { key: "net_salary", label: "Salaire net", type: "number" },
        { key: "payment_status", label: "Statut", type: "text" }
      ],
      relations: {
        teacher_id: { table: "teachers", column: "id" }
      }
    }
  };

  useEffect(() => {
    loadData();
    loadSavedQueries();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const tables = Object.keys(tableConfig);
      const promises = tables.map(table => supabase.from(table).select('*'));
      const results = await Promise.all(promises);
      
      const dataObj = {};
      tables.forEach((table, index) => {
        dataObj[table] = results[index].data || [];
      });
      
      setAllData(dataObj);
    } catch (error) {
      console.error('Erreur chargement:', error);
      setQueryError("Erreur lors du chargement des données");
    } finally {
      setIsLoading(false);
    }
  };

  const loadSavedQueries = () => {
    const saved = localStorage.getItem('edugestion_saved_queries');
    if (saved) {
      setSavedQueries(JSON.parse(saved));
    }
  };

  const toggleTable = (tableName) => {
    if (selectedTables.includes(tableName)) {
      setSelectedTables(selectedTables.filter(t => t !== tableName));
      setJoins(joins.filter(j => j.table1 !== tableName && j.table2 !== tableName));
      setFilters(filters.filter(f => f.table !== tableName));
      setSelectedColumns(selectedColumns.filter(c => c.table !== tableName)); // ✅ Nettoyer les colonnes
    } else {
      setSelectedTables([...selectedTables, tableName]);
    }
  };

  const addJoin = () => {
    if (selectedTables.length < 2) return;
    
    const table1 = selectedTables[0];
    const table2 = selectedTables[selectedTables.length - 1];
    const relations = tableConfig[table1].relations;
    
    let suggestedJoin = {
      id: Date.now(),
      table1,
      column1: '',
      table2,
      column2: 'id',
      type: 'INNER'
    };

    for (const [col, rel] of Object.entries(relations)) {
      if (rel.table === table2) {
        suggestedJoin.column1 = col;
        suggestedJoin.column2 = rel.column;
        break;
      }
    }

    setJoins([...joins, suggestedJoin]);
  };

  const updateJoin = (id, field, value) => {
    setJoins(joins.map(j => j.id === id ? { ...j, [field]: value } : j));
  };

  const removeJoin = (id) => {
    setJoins(joins.filter(j => j.id !== id));
  };

  const addFilter = () => {
    if (selectedTables.length === 0) return;
    setFilters([...filters, {
      id: Date.now(),
      table: selectedTables[0],
      column: '',
      operator: '=',
      value: ''
    }]);
  };

  const updateFilter = (id, field, value) => {
    setFilters(filters.map(f => f.id === id ? { ...f, [field]: value } : f));
  };

  const removeFilter = (id) => {
    setFilters(filters.filter(f => f.id !== id));
  };

  // ✅ Gestion des colonnes
  const toggleColumn = (tableName, columnKey) => {
    const columnId = `${tableName}.${columnKey}`;
    const exists = selectedColumns.find(c => c.id === columnId);
    
    if (exists) {
      setSelectedColumns(selectedColumns.filter(c => c.id !== columnId));
    } else {
      const column = tableConfig[tableName].columns.find(c => c.key === columnKey);
      setSelectedColumns([...selectedColumns, {
        id: columnId,
        table: tableName,
        column: columnKey,
        label: `${tableConfig[tableName].label}.${column.label}`
      }]);
    }
  };

  const executeQuery = () => {
    if (selectedTables.length === 0) {
      setQueryError("Veuillez sélectionner au moins une table");
      return;
    }

    setIsQuerying(true);
    setQueryError("");
    
    try {
      let results = [];

      if (selectedTables.length === 1) {
        const tableName = selectedTables[0];
        results = [...(allData[tableName] || [])];
        
      } else {
        const primaryTable = selectedTables[0];
        results = [...(allData[primaryTable] || [])];

        joins.forEach(join => {
          if (!join.column1 || !join.column2) {
            setQueryError(`Jointure incomplète: ${join.table1} → ${join.table2}`);
            return;
          }

          const secondaryData = allData[join.table2] || [];
          const newResults = [];

          results.forEach(primaryRow => {
            const matches = secondaryData.filter(secondaryRow => 
              primaryRow[join.column1] === secondaryRow[join.column2]
            );

            if (matches.length > 0) {
              matches.forEach(match => {
                const merged = { ...primaryRow };
                Object.keys(match).forEach(key => {
                  merged[`${join.table2}__${key}`] = match[key];
                });
                newResults.push(merged);
              });
            } else if (join.type === 'LEFT') {
              newResults.push(primaryRow);
            }
          });

          results = newResults;
        });
      }

      // Appliquer les filtres
      filters.forEach(filter => {
        if (!filter.column || filter.value === '') return;

        results = results.filter(row => {
          let value = row[filter.column];
          if (value === undefined && selectedTables.length > 1) {
            value = row[`${filter.table}__${filter.column}`];
          }

          if (value === undefined || value === null) return false;

          const filterValue = filter.value;
          const valueStr = String(value).toLowerCase();
          const filterStr = String(filterValue).toLowerCase();

          switch (filter.operator) {
            case '=':
              return valueStr === filterStr;
            case '!=':
              return valueStr !== filterStr;
            case '>':
              return parseFloat(value) > parseFloat(filterValue);
            case '<':
              return parseFloat(value) < parseFloat(filterValue);
            case '>=':
              return parseFloat(value) >= parseFloat(filterValue);
            case '<=':
              return parseFloat(value) <= parseFloat(filterValue);
            case 'CONTAINS':
              return valueStr.includes(filterStr);
            case 'NOT CONTAINS':
              return !valueStr.includes(filterStr);
            default:
              return true;
          }
        });
      });

      // ✅ Filtrer les colonnes si des colonnes sont sélectionnées
      if (selectedColumns.length > 0) {
        results = results.map(row => {
          const filtered = {};
          selectedColumns.forEach(col => {
            // Chercher la colonne avec ou sans préfixe
            const key = selectedTables.length === 1 
              ? col.column 
              : `${col.table}__${col.column}`;
            
            const value = row[key] !== undefined ? row[key] : row[col.column];
            filtered[col.label] = value;
          });
          return filtered;
        });
      }

      setQueryResults(results);
      
      if (results.length === 0) {
        setQueryError("Aucun résultat trouvé avec ces critères");
      }

    } catch (error) {
      console.error("Query error:", error);
      setQueryError(`Erreur: ${error.message}`);
    } finally {
      setIsQuerying(false);
    }
  };

  const saveQuery = () => {
    const name = currentQueryName || prompt("Nom de la requête:");
    if (!name) return;

    const query = {
      id: Date.now(),
      name,
      selectedTables,
      joins,
      filters,
      selectedColumns, // ✅ Sauvegarder les colonnes
      createdAt: new Date().toISOString()
    };

    const updated = [...savedQueries, query];
    setSavedQueries(updated);
    localStorage.setItem('edugestion_saved_queries', JSON.stringify(updated));
    setCurrentQueryName(name);
    notify(`Requête "${name}" sauvegardée !`);
  };

  const loadQuery = (query) => {
    setSelectedTables(query.selectedTables);
    setJoins(query.joins);
    setFilters(query.filters);
    setSelectedColumns(query.selectedColumns || []); // ✅ Charger les colonnes
    setCurrentQueryName(query.name);
    setQueryResults([]);
    setActiveTab("builder");
  };

  const deleteQuery = async (id) => {
    if (!(await confirm("Supprimer cette requête ?"))) return;
    const updated = savedQueries.filter(q => q.id !== id);
    setSavedQueries(updated);
    localStorage.setItem('edugestion_saved_queries', JSON.stringify(updated));
  };

  const resetQuery = () => {
    setSelectedTables([]);
    setJoins([]);
    setFilters([]);
    setSelectedColumns([]); // ✅ Reset colonnes
    setQueryResults([]);
    setCurrentQueryName("");
    setQueryError("");
  };

  const buildQueryResultsTable = () => {
    const firstItem = queryResults[0];
    const columns = Object.keys(firstItem).slice(0, 8);
    const headers = columns.map(col => col.replace(/__/g, '.').replace(/_/g, ' ').toUpperCase());
    const rows = queryResults.map(item =>
      columns.map(col => {
        const value = item[col];
        if (value === null || value === undefined) return '-';
        return String(value).substring(0, 50);
      })
    );
    return { headers, rows };
  };

  const handlePrintTable = () => {
    if (queryResults.length === 0) return;
    const { headers, rows } = buildQueryResultsTable();
    setPrintTableData({
      title: 'Résultats de requête',
      subtitleLines: [`Résultats: ${queryResults.length} enregistrement(s)`],
      headers,
      rows
    });
  };

  const exportToPDF = () => {
    if (queryResults.length === 0) return;

    const doc = new jsPDF();

    const startY = drawPdfHeader(doc, {
      title: 'Résultats de requête',
      subtitleLines: [
        `Date: ${new Date().toLocaleDateString("fr-FR")}`,
        `Résultats: ${queryResults.length} enregistrement(s)`
      ],
      settings
    });

    const { headers, rows } = buildQueryResultsTable();

    const [themeR, themeG, themeB] = hexToRgb(getTheme(settings?.theme_key).primary);
    doc.autoTable({
      startY,
      head: [headers],
      body: rows,
      theme: 'grid',
      headStyles: { fillColor: [themeR, themeG, themeB] },
      styles: { fontSize: 8 }
    });

    drawPdfFooter(doc);
    doc.save(`requete-${Date.now()}.pdf`);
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
    link.download = `requete-${Date.now()}.csv`;
    link.click();
  };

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
        subtitle="Rapports prêts à l'emploi, ou requêtes personnalisées avec jointures et filtres"
      />

      {/* Système d'onglets */}
      <div className="mb-6">
        <div className="flex gap-2 border-b">
          <button
            onClick={() => setActiveTab("reports")}
            className={`px-6 py-3 font-medium transition-all ${
              activeTab === "reports"
                ? "text-[var(--brand-primary)] border-b-2 border-[var(--brand-primary)]"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Rapports
          </button>
          <button
            onClick={() => setActiveTab("builder")}
            className={`px-6 py-3 font-medium transition-all ${
              activeTab === "builder"
                ? "text-[var(--brand-primary)] border-b-2 border-[var(--brand-primary)]"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Requête avancée
          </button>
          <button
            onClick={() => setActiveTab("saved")}
            className={`px-6 py-3 font-medium transition-all ${
              activeTab === "saved"
                ? "text-[var(--brand-primary)] border-b-2 border-[var(--brand-primary)]"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Sauvegardées ({savedQueries.length})
          </button>
        </div>
      </div>

      {/* Onglet Rapports */}
      {activeTab === "reports" && <PredefinedReports />}

      {/* Onglet Builder */}
      {activeTab === "builder" && (
        <>
          {/* Sélection des tables */}
          <Card className="p-6 mb-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                <Database className="w-5 h-5" />
                1. Sélectionnez les tables
                {selectedTables.length > 0 && (
                  <Badge variant="secondary">{selectedTables.length}</Badge>
                )}
              </h3>
              {selectedTables.length > 0 && (
                <Button variant="outline" size="sm" onClick={resetQuery}>
                  <Trash2 className="w-4 h-4 mr-2" />
                  Réinitialiser
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {Object.entries(tableConfig).map(([name, config]) => (
                <button
                  key={name}
                  onClick={() => toggleTable(name)}
                  className={`p-4 rounded-xl border-2 transition-all ${
                    selectedTables.includes(name)
                      ? "border-[var(--brand-primary)] bg-blue-50 shadow-md"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="text-3xl mb-2">{config.icon}</div>
                  <div className="text-sm font-medium text-slate-700">{config.label}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    {allData[name]?.length || 0} lignes
                  </div>
                </button>
              ))}
            </div>
          </Card>

          {/* Jointures */}
          {selectedTables.length > 1 && (
            <Card className="p-6 mb-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                  <Link2 className="w-5 h-5" />
                  2. Jointures
                  <Badge variant="secondary">{joins.length}</Badge>
                </h3>
                <Button onClick={addJoin} size="sm">
                  <Plus className="w-4 h-4 mr-2" />
                  Ajouter
                </Button>
              </div>

              {joins.length === 0 ? (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <p className="text-amber-800 text-sm">
                    ⚠️ Sans jointure, les tables seront interrogées séparément. 
                    Ajoutez une jointure pour relier les données.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {joins.map((join, index) => (
                    <div key={join.id} className="flex items-center gap-3 p-4 bg-slate-50 rounded-lg flex-wrap">
                      <Badge className="bg-[var(--brand-primary)]">#{index + 1}</Badge>
                      
                      <Select value={join.table1} onValueChange={(v) => updateJoin(join.id, 'table1', v)}>
                        <SelectTrigger className="w-36">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {selectedTables.map(t => (
                            <SelectItem key={t} value={t}>
                              {tableConfig[t].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select value={join.column1} onValueChange={(v) => updateJoin(join.id, 'column1', v)}>
                        <SelectTrigger className="w-44">
                          <SelectValue placeholder="Colonne" />
                        </SelectTrigger>
                        <SelectContent>
                          {tableConfig[join.table1]?.columns.map(col => (
                            <SelectItem key={col.key} value={col.key}>{col.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <span className="text-slate-400">=</span>

                      <Select value={join.table2} onValueChange={(v) => updateJoin(join.id, 'table2', v)}>
                        <SelectTrigger className="w-36">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {selectedTables.map(t => (
                            <SelectItem key={t} value={t}>
                              {tableConfig[t].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select value={join.column2} onValueChange={(v) => updateJoin(join.id, 'column2', v)}>
                        <SelectTrigger className="w-44">
                          <SelectValue placeholder="Colonne" />
                        </SelectTrigger>
                        <SelectContent>
                          {tableConfig[join.table2]?.columns.map(col => (
                            <SelectItem key={col.key} value={col.key}>{col.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select value={join.type} onValueChange={(v) => updateJoin(join.id, 'type', v)}>
                        <SelectTrigger className="w-28">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="INNER">INNER</SelectItem>
                          <SelectItem value="LEFT">LEFT</SelectItem>
                        </SelectContent>
                      </Select>

                      <Button variant="ghost" size="icon" onClick={() => removeJoin(join.id)}>
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* Filtres */}
          {selectedTables.length > 0 && (
            <Card className="p-6 mb-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                  <Filter className="w-5 h-5" />
                  3. Filtres
                  <Badge variant="secondary">{filters.length}</Badge>
                </h3>
                <Button onClick={addFilter} size="sm">
                  <Plus className="w-4 h-4 mr-2" />
                  Ajouter
                </Button>
              </div>

              {filters.length === 0 ? (
                <p className="text-slate-500 text-sm">
                  Aucun filtre. Tous les résultats seront affichés.
                </p>
              ) : (
                <div className="space-y-3">
                  {filters.map((filter, index) => (
                    <div key={filter.id} className="flex items-center gap-3 p-4 bg-slate-50 rounded-lg flex-wrap">
                      {index > 0 && <span className="font-medium text-slate-600">ET</span>}

                      <Select value={filter.table} onValueChange={(v) => updateFilter(filter.id, 'table', v)}>
                        <SelectTrigger className="w-36">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {selectedTables.map(t => (
                            <SelectItem key={t} value={t}>
                              {tableConfig[t].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select value={filter.column} onValueChange={(v) => updateFilter(filter.id, 'column', v)}>
                        <SelectTrigger className="w-44">
                          <SelectValue placeholder="Colonne" />
                        </SelectTrigger>
                        <SelectContent>
                          {tableConfig[filter.table]?.columns.map(col => (
                            <SelectItem key={col.key} value={col.key}>{col.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select value={filter.operator} onValueChange={(v) => updateFilter(filter.id, 'operator', v)}>
                        <SelectTrigger className="w-36">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="=">=</SelectItem>
                          <SelectItem value="!=">≠</SelectItem>
                          <SelectItem value=">">{'>'}</SelectItem>
                          <SelectItem value="<">{'<'}</SelectItem>
                          <SelectItem value=">=">{'>='}</SelectItem>
                          <SelectItem value="<=">{'<='}</SelectItem>
                          <SelectItem value="CONTAINS">Contient</SelectItem>
                          <SelectItem value="NOT CONTAINS">Ne contient pas</SelectItem>
                        </SelectContent>
                      </Select>

                      <Input
                        placeholder="Valeur"
                        value={filter.value}
                        onChange={(e) => updateFilter(filter.id, 'value', e.target.value)}
                        className="flex-1 min-w-[200px]"
                      />

                      <Button variant="ghost" size="icon" onClick={() => removeFilter(filter.id)}>
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* ✅ Sélection des colonnes */}
          {selectedTables.length > 0 && (
            <Card className="p-6 mb-6">
              <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
                <Columns className="w-5 h-5" />
                4. Sélectionnez les colonnes à afficher (optionnel)
                {selectedColumns.length > 0 && (
                  <Badge variant="secondary">{selectedColumns.length} colonne(s)</Badge>
                )}
              </h3>
              <p className="text-sm text-slate-500 mb-4">
                Par défaut, toutes les colonnes sont affichées. Sélectionnez pour limiter l'affichage.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {selectedTables.map(tableName => {
                  const table = tableConfig[tableName];
                  return (
                    <div key={tableName} className="border rounded-lg p-4">
                      <h4 className="font-semibold text-slate-700 mb-3 flex items-center gap-2">
                        <span>{table.icon}</span>
                        {table.label}
                      </h4>
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {table.columns.map(col => (
                          <label key={col.key} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-slate-50 p-2 rounded">
                            <input
                              type="checkbox"
                              checked={selectedColumns.some(c => c.id === `${tableName}.${col.key}`)}
                              onChange={() => toggleColumn(tableName, col.key)}
                              className="rounded"
                            />
                            <span className="flex-1">{col.label}</span>
                            <Badge variant="outline" className="text-xs">{col.type}</Badge>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedColumns.length > 0 && (
                <div className="mt-4 flex items-center gap-2 flex-wrap">
                  <span className="text-sm text-slate-600 font-medium">Colonnes sélectionnées:</span>
                  {selectedColumns.map(col => (
                    <Badge key={col.id} variant="secondary" className="gap-1">
                      {col.label}
                      <X 
                        className="w-3 h-3 cursor-pointer hover:text-red-600" 
                        onClick={() => setSelectedColumns(selectedColumns.filter(c => c.id !== col.id))}
                      />
                    </Badge>
                  ))}
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setSelectedColumns([])}
                    className="text-red-600 hover:text-red-700"
                  >
                    <X className="w-4 h-4 mr-1" />
                    Tout effacer
                  </Button>
                </div>
              )}
            </Card>
          )}

          {/* Exécution */}
          {selectedTables.length > 0 && (
            <Card className="p-6 mb-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-slate-800 mb-1 flex items-center gap-2">
                    <Play className="w-5 h-5" />
                    5. Exécuter
                  </h3>
                  <p className="text-sm text-slate-500">
                    {selectedTables.length} table(s) • {joins.length} jointure(s) • {filters.length} filtre(s) • {selectedColumns.length || 'toutes'} colonne(s)
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button onClick={saveQuery} variant="outline" size="lg">
                    <Save className="w-4 h-4 mr-2" />
                    Sauvegarder
                  </Button>
                  <Button
                    onClick={executeQuery}
                    disabled={isQuerying}
                    className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]"
                    size="lg"
                  >
                    <Play className="w-4 h-4 mr-2" />
                    {isQuerying ? "Exécution..." : "Exécuter"}
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {/* Erreur */}
          {queryError && (
            <Card className="p-4 mb-6 bg-red-50 border-red-200">
              <div className="flex items-center gap-2 text-red-700">
                <AlertCircle className="w-5 h-5" />
                <p className="font-medium">{queryError}</p>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Onglet Saved */}
      {activeTab === "saved" && (
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <FolderOpen className="w-5 h-5" />
            Requêtes sauvegardées
          </h3>

          {savedQueries.length === 0 ? (
            <p className="text-slate-500 text-center py-8">
              Aucune requête sauvegardée.
            </p>
          ) : (
            <div className="space-y-3">
              {savedQueries.map(query => (
                <div key={query.id} className="flex items-center justify-between p-4 border rounded-lg hover:bg-slate-50">
                  <div className="flex-1">
                    <h4 className="font-semibold text-slate-800">{query.name}</h4>
                    <p className="text-sm text-slate-500">
                      {query.selectedTables.length} table(s) • {query.joins.length} jointure(s) • {query.filters.length} filtre(s)
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {new Date(query.createdAt).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={() => loadQuery(query)} variant="outline" size="sm">
                      <FolderOpen className="w-4 h-4 mr-2" />
                      Charger
                    </Button>
                    <Button onClick={() => deleteQuery(query.id)} variant="destructive" size="sm">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Résultats */}
      {queryResults.length > 0 && (
        <Card className="p-6 mt-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-semibold text-slate-800">
                ✅ {queryResults.length} résultat(s)
              </h3>
            </div>
            <div className="flex gap-2">
              <Button onClick={exportToCSV} variant="outline">
                <Download className="w-4 h-4 mr-2" />
                CSV
              </Button>
              <Button onClick={exportToPDF} className="bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)]">
                <FileText className="w-4 h-4 mr-2" />
                PDF
              </Button>
              <Button onClick={handlePrintTable} variant="outline">
                <Printer className="w-4 h-4 mr-2" />
                Imprimer
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-300">
                  {Object.keys(queryResults[0]).map(key => (
                    <th key={key} className="px-4 py-3 text-left font-semibold text-slate-700 bg-slate-50">
                      {key.replace(/__/g, '.').replace(/_/g, ' ').toUpperCase()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {queryResults.slice(0, 100).map((row, idx) => (
                  <tr key={idx} className="border-b border-slate-200 hover:bg-slate-50">
                    {Object.values(row).map((value, i) => (
                      <td key={i} className="px-4 py-3 text-slate-600">
                        {value === null || value === undefined ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          String(value).substring(0, 100)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {queryResults.length > 100 && (
              <p className="text-center text-sm text-slate-500 mt-4">
                📊 Affichage des 100 premiers résultats sur {queryResults.length} total
              </p>
            )}
          </div>
        </Card>
      )}

      <PrintPreviewModal open={!!printTableData} onClose={() => setPrintTableData(null)}>
        {printTableData && (
          <PrintableTable
            title={printTableData.title}
            subtitleLines={printTableData.subtitleLines}
            headers={printTableData.headers}
            rows={printTableData.rows}
            onClose={() => setPrintTableData(null)}
          />
        )}
      </PrintPreviewModal>
    </div>
  );
}