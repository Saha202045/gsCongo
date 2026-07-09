import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { SchoolYearProvider } from './contexts/SchoolYearContext' // ✅ AJOUTER CETTE LIGNE

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SchoolYearProvider> {/* ✅ AJOUTER CE WRAPPER */}
      <App />
    </SchoolYearProvider> {/* ✅ FERMER LE WRAPPER */}
  </StrictMode>,
)