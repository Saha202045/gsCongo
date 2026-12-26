import { HashRouter, Routes, Route } from 'react-router-dom';
import { isServerConfigured } from '@/lib/supabase';
import { AuthProvider } from '@/contexts/AuthContext';
import { SchoolYearProvider } from '@/contexts/SchoolYearContext';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { ConfirmProvider } from '@/contexts/ConfirmContext';
import { Toaster } from '@/components/ui/toaster';
import AuthGuard from '@/components/auth/AuthGuard';
import ServerSetup from './pages/ServerSetup'
import Login from './pages/auth/Login'
import Register from './pages/auth/Register'
import ForgotPassword from './pages/auth/ForgotPassword'
import Layout from './Layout'
import Dashboard from './pages/Dashboard'
import Students from './pages/Students'
import Classes from './pages/Classes'
import Subjects from './pages/Subjects'
import Teachers from './pages/Teachers'
import Timetable from './pages/Timetable'
import Grades from './pages/Grades'
import Payments from './pages/Payments'
import ReportCards from './pages/ReportCards'
import StudentPaymentHistory from './pages/StudentPaymentHistory'
import DatabaseQuery from './pages/DatabaseQuery'
import Settings from './pages/Settings'
import UsersRoles from './pages/UsersRoles'

function App() {
  // Tant que l'app ne connaît pas l'adresse du serveur de l'école (PC admin en
  // réseau local), on ne peut rien faire d'autre que la configurer : pas de
  // routeur, pas d'auth, pas de données tant que ce n'est pas fait.
  if (!isServerConfigured) {
    return <ServerSetup />;
  }

  return (
    <HashRouter>
      <AuthProvider>
        <SettingsProvider>
          <SchoolYearProvider>
            <ConfirmProvider>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/*" element={
                  <AuthGuard>
                    <Layout>
                      <Routes>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/students" element={<Students />} />
                        <Route path="/classes" element={<Classes />} />
                        <Route path="/subjects" element={<Subjects />} />
                        <Route path="/teachers" element={<Teachers />} />
                        <Route path="/timetable" element={<Timetable />} />
                        <Route path="/grades" element={<Grades />} />
                        <Route path="/payments" element={<Payments />} />
                        <Route path="/report-cards" element={<ReportCards />} />
                        <Route path="/student-payment-history" element={<StudentPaymentHistory />} />
                        <Route path="/database-query" element={<DatabaseQuery />} />
                        <Route path="/settings" element={<Settings />} />
                        <Route path="/users" element={<UsersRoles />} />
                      </Routes>
                    </Layout>
                  </AuthGuard>
                } />
              </Routes>
              <Toaster />
            </ConfirmProvider>
          </SchoolYearProvider>
        </SettingsProvider>
      </AuthProvider>
    </HashRouter>
  )
}

export default App