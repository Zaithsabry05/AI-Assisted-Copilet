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
  UserPlus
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    authAPI
      .getUsers()
      .then((res) => {
        if (!cancelled) setUsers(res.data?.data || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Failed to load user accounts.');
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
  const hrCount = users.filter((u) => u.role === 'HR').length;
  const deptLeadCount = users.filter((u) => u.role === 'DepartmentLead').length;
  const adminCount = users.filter((u) => u.role === 'Admin').length;
  const activeCount = users.filter((u) => u.isActive !== false).length;
  const candidateCount = users.filter((u) => u.role === 'Candidate').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Administrator Dashboard"
        subtitle="Provision and govern Surge Global employee accounts across HR, Department Leads, and System Administrators."
        actions={
          <Link to="/admin/users" className="btn-primary">
            <UserPlus className="h-4 w-4" /> Manage Employee Accounts
          </Link>
        }
      />

      <ErrorAlert message={error} />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          title="Total Employees"
          value={employees.length}
          subtitle="HR, Department Leads & Admins"
          icon={Users}
          accent="orange"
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
          title="System Admins"
          value={adminCount}
          subtitle="Account provisioning & access"
          icon={ShieldCheck}
          accent="rose"
        />
        <KpiCard
          title="Active Accounts"
          value={activeCount}
          subtitle={`Out of ${users.length} total accounts`}
          icon={UserCheck}
          accent="green"
        />
        <KpiCard
          title="Candidates"
          value={candidateCount}
          subtitle="Self-registered job applicants"
          icon={GraduationCap}
          accent="navy"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E4] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#000000]">Internal Staff Directory</h2>
              <p className="text-xs text-[#747474]">Latest provisioned employee accounts</p>
            </div>
            <Link
              to="/admin/users"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#E91D27] hover:text-[#000000]"
            >
              Open Console <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-[#F2F2F2]">
            {employees.slice(0, 6).map((emp) => (
              <div key={emp._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#171717]">{emp.name}</p>
                  <p className="truncate text-xs text-[#747474]">{emp.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[#E4E4E4] bg-[#FAFAFA] px-2.5 py-0.5 text-[11px] font-semibold text-[#171717]">
                    {ROLE_LABELS[emp.role] || emp.role}
                  </span>
                  {emp.department && (
                    <span className="rounded-full border border-[#E91D27]/20 bg-[#E91D27]/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-[#E91D27]">
                      {emp.department}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      emp.isActive !== false
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-[#680D11]'
                    }`}
                  >
                    {emp.isActive !== false ? 'Active' : 'Inactive'}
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
              System Administrators exclusively manage employee provisioning, department assignments, password resets, and account activation status.
            </p>
            <ul className="space-y-1.5 text-xs text-[#747474]">
              <li>• <strong className="text-[#171717]">HR Manager:</strong> Creates/publishes roles, runs AI CV screening &amp; shortlists candidates.</li>
              <li>• <strong className="text-[#171717]">Department Lead:</strong> Reviews, edits &amp; approves/rejects vacancies strictly within their assigned department.</li>
              <li>• <strong className="text-[#171717]">Candidate:</strong> Browses published roles, submits CVs &amp; tracks applications.</li>
            </ul>
          </div>

          <Link to="/admin/users" className="btn-primary mt-6 w-full">
            Go to Employee Accounts <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboardPage;
