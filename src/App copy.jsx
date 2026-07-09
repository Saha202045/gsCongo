import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { SchoolYearProvider } from '@/contexts/SchoolYearContext';
import { AuthProvider } from "./contexts/AuthContext";
import AuthGuard from "./components/auth/AuthGuard";
import Layout from './Layout'
import Dashboard from './pages/Dashboard'
import Students from './pages/Students'
import Classes from './pages/Classes'
import Teachers from './pages/Teachers'
import Grades from './pages/Grades'
import Payments from './pages/Payments'
import ReportCards from './pages/ReportCards'
import StudentPaymentHistory from './pages/StudentPaymentHistory'
import DatabaseQuery from './pages/DatabaseQuery'
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ForgotPassword from "./pages/auth/ForgotPassword";
import InstallPWA from './components/common/InstallPWA';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SchoolYearProvider>
          <InstallPWA/>
          <Routes>
            {/* Routes publiques */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            
            {/* Routes protégées */}
            <Route path="/*" element={
              <AuthGuard>
                <Layout>
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/students" element={<Students />} />
                    <Route path="/classes" element={<Classes />} />
                    <Route path="/teachers" element={<Teachers />} />
                    <Route path="/grades" element={<Grades />} />
                    <Route path="/payments" element={<Payments />} />
                    <Route path="/report-cards" element={<ReportCards />} />
                    <Route path="/student-payment-history" element={<StudentPaymentHistory />} />
                    <Route path="/database-query" element={<DatabaseQuery />} />
                  </Routes>
                </Layout>
              </AuthGuard>
            } />
          </Routes>
        </SchoolYearProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App