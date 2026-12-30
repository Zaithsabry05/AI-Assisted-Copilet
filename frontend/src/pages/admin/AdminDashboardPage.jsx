import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Briefcase,
  Building2,
  ShieldCheck,
  UserCheck,
  GraduationCap,
  ArrowRight,
  UserPlus,
  KeyRound
} from 'lucide-react';
import { authAPI } from '../../services/api';
import { ROLE_LABELS } from '../../utils/constants';
import PageHeader from '../../components/common/PageHeader';
import KpiCard from '../../components/dashboard/KpiCard';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';

const EMPLOYEE_ROLES = ['HR', 'DepartmentLead', 'Admin'];

const AdminDashboardPage = () => {
  const [users, setUsers] = useState([]);
  const [resetRequests, setResetRequests] = useState([]);
  const [directoryTab, setDirectoryTab] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all([authAPI.getUsers(), authAPI.getPasswordResetRequests()])
      .then(([usersRes, resetsRes]) => {
        if (!cancelled) {
          setUsers(usersRes.data?.data || []);
          setResetRequests(resetsRes.data?.data || []);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Failed to load administrator overview.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <LoadingSpinner label="Loading System Admin overview..." />;

  const employees = users.filter((u) => EMPLOYEE_ROLES.includes(u.role));
  const candidates = users.filter((u) => u.role === 'Candidate');
  const hrCount = users.filter((u) => u.role === 'HR').length;
  const deptLeadCount = users.filter((u) => u.role === 'DepartmentLead').length;
  const activeCount = users.filter((u) => u.isActive !== false).length;
  const pendingResets = resetRequests.filter((r) => r.status === 'Pending');

  const directoryUsers =
    directoryTab === 'Staff'
      ? employees
      : directoryTab === 'Candidates'
        ? candidates
        : users;

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Administrator Dashboard"
        subtitle="Manage Staff and Candidate accounts, review forgot-password requests, and email replacement credentials."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/password-resets" className="btn-secondary">
              <KeyRound className="h-4 w-4 text-[#E91D27]" />
              Password Resets{pendingResets.length > 0 ? ` (${pendingResets.length})` : ''}
            </Link>
            <Link to="/admin/users" className="btn-primary">
              <UserPlus className="h-4 w-4" /> Manage User Accounts
            </Link>
          </div>
        }
      />

      <ErrorAlert message={error} />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Link to="/admin/password-resets" className="block transition-transform hover:-translate-y-0.5">
          <KpiCard
            title="Pending Password Resets"
            value={pendingResets.length}
            subtitle={
              pendingResets.length > 0
                ? 'Action required — click to fulfill'
                : 'All reset requests handled'
            }
            icon={KeyRound}
            accent={pendingResets.length > 0 ? 'rose' : 'green'}
          />
        </Link>
        <KpiCard
          title="Staff Accounts"
          value={employees.length}
          subtitle="HR, Department Leads & Admins"
          icon={Users}
          accent="orange"
        />
        <KpiCard
          title="Candidate Accounts"
          value={candidates.length}
          subtitle="Self-registered & Admin-managed"
          icon={GraduationCap}
          accent="navy"
        />
        <KpiCard
          title="HR Managers"
          value={hrCount}
          subtitle="Vacancy, screening & shortlisting"
          icon={Briefcase}
          accent="navy"
        />
        <KpiCard
          title="Department Leads"
          value={deptLeadCount}
          subtitle="Department-scoped role approvers"
          icon={Building2}
          accent="amber"
        />
        <KpiCard
          title="Active Accounts"
          value={activeCount}
          subtitle={`Out of ${users.length} total accounts`}
          icon={UserCheck}
          accent="green"
        />
      </div>

      {/* Pending Password Reset Requests Panel */}
      <div className="card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E4] pb-3">
          <div>
            <h2 className="text-base font-bold text-[#000000]">Pending Staff Password Reset Requests</h2>
            <p className="text-xs text-[#747474]">
              Forgot-password requests submitted by internal Staff. Candidates automatically receive a self-service reset link by email.
            </p>
          </div>
          <Link
            to="/admin/password-resets"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E91D27] hover:text-[#000000]"
          >
            Open Reset Queue <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {pendingResets.length === 0 ? (
          <p className="py-4 text-sm text-[#747474]">
            No pending password reset requests right now.
          </p>
        ) : (
          <div className="divide-y divide-[#F2F2F2]">
            {pendingResets.slice(0, 5).map((req) => (
              <div key={req._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-[#171717]">{req.userName}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        req.userRole === 'Candidate'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-[#F2F2F2] text-[#171717]'
                      }`}
                    >
                      {ROLE_LABELS[req.userRole] || req.userRole}
                    </span>
                  </div>
                  <p className="truncate text-xs text-[#747474]">{req.userEmail}</p>
                </div>
                <Link
                  to="/admin/password-resets"
                  className="inline-flex items-center gap-1 rounded-md bg-[#E91D27] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#171717]"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Review &amp; Reset
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E4] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#000000]">Account Directory</h2>
              <p className="text-xs text-[#747474]">Recent staff and candidate accounts</p>
            </div>
            <div className="flex items-center gap-2">
              {['All', 'Staff', 'Candidates'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setDirectoryTab(tab)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                    directoryTab === tab
                      ? 'border-[#171717] bg-[#171717] text-white'
                      : 'border-[#E4E4E4] bg-white text-[#747474] hover:border-[#E91D27] hover:text-[#E91D27]'
                  }`}
                >
                  {tab}
                </button>
              ))}
              <Link
                to="/admin/users"
                className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-[#E91D27] hover:text-[#000000]"
              >
                Open Console <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="divide-y divide-[#F2F2F2]">
            {directoryUsers.slice(0, 6).map((account) => (
              <div key={account._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#171717]">{account.name}</p>
                  <p className="truncate text-xs text-[#747474]">{account.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      account.role === 'Candidate'
                        ? 'border-blue-200 bg-blue-50 text-blue-700'
                        : 'border-[#E4E4E4] bg-[#FAFAFA] text-[#171717]'
                    }`}
                  >
                    {ROLE_LABELS[account.role] || account.role}
                  </span>
                  {account.department && (
                    <span className="rounded-full border border-[#E91D27]/20 bg-[#E91D27]/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-[#E91D27]">
                      {account.department}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      account.isActive !== false
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-[#680D11]'
                    }`}
                  >
                    {account.isActive !== false ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card flex flex-col justify-between p-6">
          <div className="space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E91D27]/10 text-[#E91D27]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold text-[#000000]">Role Governance Scope</h2>
            <p className="text-sm leading-relaxed text-[#747474]">
              System Administrators manage both internal staff and candidate accounts (profiles, edits, activation status) and handle forgot-password requests for internal staff. Candidates reset their own passwords immediately via emailed reset links.
            </p>
            <ul className="space-y-1.5 text-xs text-[#747474]">
              <li>• <strong className="text-[#171717]">HR Manager:</strong> Creates/publishes roles, runs AI CV screening &amp; shortlists candidates.</li>
              <li>• <strong className="text-[#171717]">Department Lead:</strong> Reviews, edits &amp; approves/rejects vacancies strictly within their assigned department.</li>
              <li>• <strong className="text-[#171717]">Candidate:</strong> Browses published roles, submits CVs &amp; tracks applications.</li>
            </ul>
          </div>

          <Link to="/admin/users" className="btn-primary mt-6 w-full">
            Go to User Accounts <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboardPage;
