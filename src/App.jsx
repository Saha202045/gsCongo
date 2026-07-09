import { BrowserRouter, Routes, Route } from 'react-router-dom';
//import { SchoolYearProvider } from "@/components/common/SchoolYearFilter";
import { SchoolYearProvider } from '@/contexts/SchoolYearContext';
import Layout from './Layout'
import Dashboard from './pages/Dashboard'
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ForgotPassword from "./pages/auth/ForgotPassword";
import Students from './pages/Students'
import Classes from './pages/Classes'
import Teachers from './pages/Teachers'
import Grades from './pages/Grades'
import Payments from './pages/Payments'
//import Payroll from './pages/Payroll'
import ReportCards from './pages/ReportCards'
import StudentPaymentHistory from './pages/StudentPaymentHistory'
//import FinancialReport from './pages/FinancialReport'
import DatabaseQuery from './pages/DatabaseQuery'
import StudentsByClass from './pages/StudentsByClass'
//import ChatbotSaha from './pages/ChatbotSaha'
//import Archives from './pages/Archives'

function App() {
  return (
    <SchoolYearProvider>
      <BrowserRouter>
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
            <Route path="/students-by-class" element={<StudentsByClass />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </SchoolYearProvider>
  )
}

export default App