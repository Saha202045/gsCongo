import { useState, useEffect } from 'react';
import { supabase } from "@/lib/database";
import { useSchoolYear } from '@/contexts/SchoolYearContext';

export const useAllSchoolData = () => {
  const { selectedYear } = useSchoolYear();
  const [allData, setAllData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchAllData = async () => {
      setLoading(true);
      setError(null);

      try {
        const tablesWithYear = [
          'students',
          'classes',
          'payments',
          'grades',
          'class_subjects'
        ];

        const tablesWithoutYear = [
          'teachers',
          'payrolls',
          'subjects'
        ];

        const withYearPromises = tablesWithYear.map(table =>
          supabase
            .from(table)
            .select('*')
            .eq('school_year', selectedYear)
        );

        const withoutYearPromises = tablesWithoutYear.map(table =>
          supabase.from(table).select('*')
        );

        const results = await Promise.all([
          ...withYearPromises,
          ...withoutYearPromises
        ]);

        const dataObj = {};
        
        tablesWithYear.forEach((table, index) => {
          dataObj[table] = results[index].data || [];
        });

        tablesWithoutYear.forEach((table, index) => {
          dataObj[table] = results[tablesWithYear.length + index].data || [];
        });

        setAllData(dataObj);
      } catch (err) {
        console.error('Erreur chargement données:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchAllData();
  }, [selectedYear]);

  return { allData, loading, error };
};