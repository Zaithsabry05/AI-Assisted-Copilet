import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Clock,
  CheckCircle2,
  XCircle,
  Globe,
  ClipboardCheck,
  Edit2,
  ArrowRight,
  MapPin,
  Briefcase,
  Send
} from 'lucide-react';
import { vacancyAPI, vacancyRequestAPI } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import PageHeader from '../../components/common/PageHeader';
import KpiCard from '../../components/dashboard/KpiCard';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import ErrorAlert from '../../components/common/ErrorAlert';

const DepartmentLeadDashboardPage = () => {
  const { user } = useAuth();
  const [vacancies, setVacancies] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all([vacancyAPI.list(), vacancyRequestAPI.list()])
      .then(([vRes, rRes]) => {
        if (cancelled) return;
        setVacancies(vRes.data?.data || []);
        setRequests(rRes.data?.data || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Failed to load department dashboard.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <LoadingSpinner label="Loading department requisitions..." />;

  const departmentName = user?.department || 'Assigned';
  const pendingList = vacancies.filter((v) => v.status === 'Pending');
  const approvedCount = vacancies.filter((v) => v.status === 'Approved').length;
  const rejectedCount = vacancies.filter((v) => v.status === 'Rejected').length;
  const publishedCount = vacancies.filter((v) => v.status === 'Published').length;
  const openRequests = requests.filter((r) => r.status !== 'VacancyCreated');

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center gap-2 rounded-full border border-[#E91D27]/25 bg-[#E91D27]/[0.07] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[#E91D27]">
        <Building2 className="h-3.5 w-3.5" />
        {departmentName} Department
      </div>

      <PageHeader
        title={`${departmentName} Department Dashboard`}
        subtitle={`Send hiring briefs to HR and review, edit, approve, or reject role requisitions strictly scoped to the ${departmentName} Department.`}
        actions={
          <>
            <Link to="/dept/requests" className="btn-primary">
              <Send className="h-4 w-4" /> Send Hiring Brief to HR
            </Link>
            <Link to="/dept/vacancies" className="btn-secondary">
              <ClipboardCheck className="h-4 w-4" /> Review Department Roles
            </Link>
          </>
        }
      />

      <ErrorAlert message={error} />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Pending Review"
          value={pendingList.length}
          subtitle="Awaiting your decision"
          icon={Clock}
          accent="amber"
        />
        <KpiCard
          title="Approved"
          value={approvedCount}
          subtitle="Ready for HR publishing"
          icon={CheckCircle2}
          accent="green"
        />
        <KpiCard
          title="Rejected"
          value={rejectedCount}
          subtitle="Returned to HR with feedback"
          icon={XCircle}
          accent="rose"
        />
        <KpiCard
          title="Published"
          value={publishedCount}
          subtitle="Live on public Careers"
          icon={Globe}
          accent="navy"
        />
      </div>

      {/* Open Hiring Requests Summary */}
      <div className="card flex flex-col justify-between gap-4 border-[#E91D27]/20 bg-gradient-to-r from-[#FFF5F5] via-white to-white p-5 sm:flex-row sm:items-center">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#E91D27]/10 text-[#E91D27]">
              <Send className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-[#000000]">
              Hiring Briefs Sent to HR ({openRequests.length} open / {requests.length} total)
            </h2>
          </div>
          <p className="text-xs text-[#747474]">
            {openRequests.length > 0
              ? `Latest open brief: "${openRequests[0].roleTitle}" (${openRequests[0].status}) — HR will draft this role with AI and submit it for your approval.`
              : `Need a new hire in ${departmentName}? Share your role criteria with HR so AI can draft the job description and skills.`}
          </p>
        </div>
        <Link to="/dept/requests" className="btn-primary shrink-0 px-4 py-2 text-xs">
          <Send className="h-3.5 w-3.5" /> Manage Hiring Requests
        </Link>
      </div>

      <div className="card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E4] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#000000]">Pending Roles Waiting for Your Review</h2>
            <p className="text-xs text-[#747474]">
              Approve qualified requisitions or send detailed feedback back to HR.
            </p>
          </div>
          <Link
            to="/dept/vacancies"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#E91D27] hover:text-[#000000]"
          >
            View All {departmentName} Roles <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {pendingList.length === 0 ? (
          <EmptyState
            title="No pending requisitions"
            description={`All ${departmentName} Department roles have been reviewed.`}
            action={
              <Link to="/dept/vacancies" className="btn-secondary">
                Browse All Department Roles
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {pendingList.map((v) => (
              <div
                key={v._id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] p-4 transition hover:border-[#E91D27]/40 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-bold text-[#171717]">{v.title}</h3>
                    <StatusBadge status={v.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#747474]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#E91D27]" /> {v.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5 text-[#E91D27]" /> {v.employmentType} • {v.experienceYears ?? 0}+ yrs
                    </span>
                    {v.createdBy?.name && (
                      <span>Submitted by {v.createdBy.name}</span>
                    )}
                  </div>
                  {(v.requiredSkills || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {v.requiredSkills.slice(0, 6).map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md border border-[#E4E4E4] bg-white px-2 py-0.5 text-[11px] font-medium text-[#171717]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link to={`/dept/vacancies/${v._id}/edit`} className="btn-secondary px-3.5 py-2 text-xs">
                    <Edit2 className="h-3.5 w-3.5" /> Edit Role
                  </Link>
                  <Link to="/dept/vacancies?status=Pending" className="btn-primary px-3.5 py-2 text-xs">
                    Review &amp; Decide <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default DepartmentLeadDashboardPage;
