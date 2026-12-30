import { Navigate, Route, Routes } from 'react-router-dom';
import PublicLayout from '../layouts/PublicLayout';
import DashboardLayout from '../layouts/DashboardLayout';
import ProtectedRoute from './ProtectedRoute';

// Public
import HomePage from '../pages/public/HomePage';
import AboutPage from '../pages/public/AboutPage';
import CareersPage from '../pages/public/CareersPage';
import JobDetailsPage from '../pages/public/JobDetailsPage';
import ApplicationFormPage from '../pages/public/ApplicationFormPage';
import ApplicationConfirmationPage from '../pages/public/ApplicationConfirmationPage';
import PrivacyPolicyPage from '../pages/public/PrivacyPolicyPage';
import ContactPage from '../pages/public/ContactPage';

// Auth
import LoginPage from '../pages/auth/LoginPage';
import RegisterPage from '../pages/auth/RegisterPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage';
import AccountSecurityPage from '../pages/auth/AccountSecurityPage';

// Candidate
import CandidateDashboardPage from '../pages/candidate/CandidateDashboardPage';
import CandidateProfilePage from '../pages/candidate/CandidateProfilePage';
import MyApplicationsPage from '../pages/candidate/MyApplicationsPage';
import ApplicationTrackingPage from '../pages/candidate/ApplicationTrackingPage';

// HR (Sprint 1)
import HRDashboardPage from '../pages/hr/HRDashboardPage';
import HRDepartmentRequestsPage from '../pages/hr/DepartmentRequestsPage';
import VacancyManagementPage from '../pages/hr/VacancyManagementPage';
import CreateVacancyPage from '../pages/hr/CreateVacancyPage';
import EditVacancyPage from '../pages/hr/EditVacancyPage';
import VacancyApprovalPage from '../pages/hr/VacancyApprovalPage';
import ApplicationManagementPage from '../pages/hr/ApplicationManagementPage';
import AIScreeningPage from '../pages/hr/AIScreeningPage';
import ScreeningResultsPage from '../pages/hr/ScreeningResultsPage';
import CandidateProfileDetailPage from '../pages/hr/CandidateProfileDetailPage';
import HRShortlistingPage from '../pages/hr/HRShortlistingPage';

// Department Lead (Sprint 1)
import DepartmentLeadDashboardPage from '../pages/dept/DepartmentLeadDashboardPage';
import DepartmentRequestsPage from '../pages/dept/DepartmentRequestsPage';
import DepartmentVacanciesPage from '../pages/dept/DepartmentVacanciesPage';
import DepartmentEditVacancyPage from '../pages/dept/DepartmentEditVacancyPage';

// System Admin (Sprint 1)
import AdminDashboardPage from '../pages/admin/AdminDashboardPage';
import UserManagementPage from '../pages/admin/UserManagementPage';
import PasswordResetRequestsPage from '../pages/admin/PasswordResetRequestsPage';

const AppRoutes = () => (
  <Routes>
    {/* Public & Auth Routes */}
    <Route element={<PublicLayout />}>
      <Route path="/" element={<HomePage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/careers" element={<CareersPage />} />
      <Route path="/careers/:id" element={<JobDetailsPage />} />
      <Route path="/apply/:vacancyId" element={<ApplicationFormPage />} />
      <Route path="/application-confirmation" element={<ApplicationConfirmationPage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/contact" element={<ContactPage />} />

      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
    </Route>

    {/* Protected Candidate Routes */}
    <Route
      element={
        <ProtectedRoute allowedRoles={['Candidate']}>
          <DashboardLayout />
        </ProtectedRoute>
      }
    >
      <Route path="/candidate/dashboard" element={<CandidateDashboardPage />} />
      <Route path="/candidate/profile" element={<CandidateProfilePage />} />
      <Route path="/candidate/applications" element={<MyApplicationsPage />} />
      <Route path="/candidate/tracking" element={<ApplicationTrackingPage />} />
    </Route>

    {/* Shared Account Security Route */}
    <Route
      element={
        <ProtectedRoute allowedRoles={['Candidate', 'HR', 'DepartmentLead', 'Admin']}>
          <DashboardLayout />
        </ProtectedRoute>
      }
    >
      <Route path="/account/security" element={<AccountSecurityPage />} />
    </Route>

    {/* Protected HR Manager Routes */}
    <Route
      element={
        <ProtectedRoute allowedRoles={['HR']}>
          <DashboardLayout />
        </ProtectedRoute>
      }
    >
      <Route path="/hr/dashboard" element={<HRDashboardPage />} />
      <Route path="/hr/requests" element={<HRDepartmentRequestsPage />} />
      <Route path="/hr/vacancies" element={<VacancyManagementPage />} />
      <Route path="/hr/vacancies/new" element={<CreateVacancyPage />} />
      <Route path="/hr/vacancies/:id/edit" element={<EditVacancyPage />} />
      <Route path="/hr/vacancies/approval" element={<VacancyApprovalPage />} />
      <Route path="/hr/applications" element={<ApplicationManagementPage />} />
      <Route path="/hr/screening" element={<AIScreeningPage />} />
      <Route path="/hr/screening-results" element={<ScreeningResultsPage />} />
      <Route path="/hr/candidates/:id" element={<CandidateProfileDetailPage />} />
      <Route path="/hr/shortlisting" element={<HRShortlistingPage />} />
    </Route>

    {/* Protected Department Lead Routes */}
    <Route
      element={
        <ProtectedRoute allowedRoles={['DepartmentLead']}>
          <DashboardLayout />
        </ProtectedRoute>
      }
    >
      <Route path="/dept/dashboard" element={<DepartmentLeadDashboardPage />} />
      <Route path="/dept/requests" element={<DepartmentRequestsPage />} />
      <Route path="/dept/vacancies" element={<DepartmentVacanciesPage />} />
      <Route path="/dept/vacancies/:id/edit" element={<DepartmentEditVacancyPage />} />
    </Route>

    {/* Protected System Admin Routes */}
    <Route
      element={
        <ProtectedRoute allowedRoles={['Admin']}>
          <DashboardLayout />
        </ProtectedRoute>
      }
    >
      <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
      <Route path="/admin/users" element={<UserManagementPage />} />
      <Route path="/admin/password-resets" element={<PasswordResetRequestsPage />} />
    </Route>

    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default AppRoutes;
