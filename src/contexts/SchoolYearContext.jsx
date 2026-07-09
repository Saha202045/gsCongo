import React, { createContext, useContext, useState, useEffect } from 'react';

const SchoolYearContext = createContext();

export const useSchoolYear = () => {
  const context = useContext(SchoolYearContext);
  if (!context) {
    throw new Error('useSchoolYear doit être utilisé dans SchoolYearProvider');
  }
  return context;
};

export const SchoolYearProvider = ({ children }) => {
  const getCurrentSchoolYear = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    
    if (month >= 8) {
      return `${year}-${year + 1}`;
    } else {
      return `${year - 1}-${year}`;
    }
  };

  const [selectedYear, setSelectedYear] = useState(() => {
    const saved = localStorage.getItem('edugestion_school_year');
    return saved || getCurrentSchoolYear();
  });

  useEffect(() => {
    localStorage.setItem('edugestion_school_year', selectedYear);
    console.log('📅 Année scolaire active:', selectedYear);
  }, [selectedYear]);

  const getAvailableYears = () => {
    const currentYear = new Date().getFullYear();
    const years = [];
    
    for (let i = -5; i <= 2; i++) {
      const startYear = currentYear + i;
      years.push(`${startYear}-${startYear + 1}`);
    }
    
    return years;
  };

  const value = {
    selectedYear,
    setSelectedYear,
    availableYears: getAvailableYears(),
    getCurrentSchoolYear
  };

  return (
    <SchoolYearContext.Provider value={value}>
      {children}
    </SchoolYearContext.Provider>
  );
};