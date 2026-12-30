import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  XCircle,
  Edit2,
  MapPin,
  Briefcase,
  Clock,
  DollarSign,
  User,
  MessageSquare,
  AlertCircle
} from 'lucide-react';
import { vacancyAPI } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import ErrorAlert from '../../components/common/ErrorAlert';

const STATUS_FILTERS = ['All', 'Pending', 'Approved', 'Rejected', 'Published'];

const DepartmentVacanciesPage = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = STATUS_FILTERS.includes(searchParams.get('status')) ? searchParams.get('status') : 'All';

  const [vacancies, setVacancies] = useState([]);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [comments, setComments] = useState({});
  const [commentErrors, setCommentErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const departmentName = user?.department || 'Assigned';

  const load = () => {
    setLoading(true);
    setError('');
    vacancyAPI
      .list()
      .then((res) => setVacancies(res.data?.data || []))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load department vacancies.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleFilterChange = (status) => {
    setStatusFilter(status);
    if (status === 'All') {
      setSearchParams({});
    } else {
      setSearchParams({ status });
    }
  };

  const handleCommentChange = (vacancyId, value) => {
    setComments((prev) => ({ ...prev, [vacancyId]: value }));
    if (commentErrors[vacancyId] && value.trim().length >= 5) {
      setCommentErrors((prev) => ({ ...prev, [vacancyId]: '' }));
    }
  };

  const handleDecision = async (vacancy, status) => {
    const trimmedComment = (comments[vacancy._id] || '').trim();

    if (status === 'Rejected' && trimmedComment.length < 5) {
      setCommentErrors((prev) => ({
        ...prev,
        [vacancy._id]:
          'Please provide a rejection description (at least 5 characters). This explanation will be shown to HR so they know exactly what to fix.'
      }));
      return;
    }

    setCommentErrors((prev) => ({ ...prev, [vacancy._id]: '' }));
    setBusyId(vacancy._id);
    try {
      await vacancyAPI.updateStatus(vacancy._id, {
        status,
        approvalComments: trimmedComment
      });
      showToast(
        status === 'Approved'
          ? `"${vacancy.title}" approved for HR publishing.`
          : `"${vacancy.title}" rejected and returned to HR with your feedback.`
      );
      setComments((prev) => ({ ...prev, [vacancy._id]: '' }));
      load();
    } catch (err) {
      const msg = err.response?.data?.message || 'Unable to update vacancy status.';
      if (status === 'Rejected') {
        setCommentErrors((prev) => ({ ...prev, [vacancy._id]: msg }));
      }
      showToast(msg, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filtered =
    statusFilter === 'All' ? vacancies : vacancies.filter((v) => v.status === statusFilter);

  const countByStatus = (status) =>
    status === 'All' ? vacancies.length : vacancies.filter((v) => v.status === status).length;

  if (loading) return <LoadingSpinner label={`Loading ${departmentName} Department roles...`} />;

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center gap-2 rounded-full border border-[#E91D27]/25 bg-[#E91D27]/[0.07] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[#E91D27]">
        <Building2 className="h-3.5 w-3.5" />
        {departmentName} Department
      </div>

      <PageHeader
        title="Department Roles & Review"
        subtitle={`Inspect full job details, refine role requirements, and approve or reject requisitions for the ${departmentName} Department.`}
      />

      <ErrorAlert message={error} />

      <div className="flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((status) => {
          const active = statusFilter === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => handleFilterChange(status)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-[#E91D27] bg-[#E91D27] text-white shadow-[0_6px_16px_-4px_rgba(233,29,39,0.45)]'
                  : 'border-[#E4E4E4] bg-white text-[#171717] hover:border-[#171717]'
              }`}
            >
              <span>{status}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  active ? 'bg-white/20 text-white' : 'bg-[#F4F4F4] text-[#747474]'
                }`}
              >
                {countByStatus(status)}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={`No ${statusFilter === 'All' ? '' : statusFilter.toLowerCase() + ' '}roles found`}
          description={`There are currently no matching vacancies in the ${departmentName} Department.`}
        />
      ) : (
        <div className="space-y-5">
          {filtered.map((v) => (
            <div key={v._id} className="card p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4E4] pb-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-xl font-bold text-[#000000]">{v.title}</h3>
                    <StatusBadge status={v.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-[#747474]">
                    <span className="inline-flex items-center gap-1 text-[#171717]">
                      <Building2 className="h-3.5 w-3.5 text-[#E91D27]" /> {v.department}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#E91D27]" /> {v.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5 text-[#E91D27]" /> {v.employmentType}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#E91D27]" /> {v.experienceYears ?? 0}+ yrs experience
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <DollarSign className="h-3.5 w-3.5 text-[#E91D27]" /> {v.salaryRange || 'Competitive'}
                    </span>
                  </div>
                  {v.createdBy && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-[#747474]">
                      <User className="h-3.5 w-3.5 text-[#747474]" />
                      Created by HR:{' '}
                      <span className="font-semibold text-[#171717]">
                        {v.createdBy.name || 'HR Manager'}
                      </span>
                      {v.createdBy.email ? ` (${v.createdBy.email})` : ''}
                    </p>
                  )}
                </div>

                {v.status !== 'Closed' && (
                  <Link
                    to={`/dept/vacancies/${v._id}/edit`}
                    className="btn-secondary shrink-0 px-4 py-2 text-xs"
                  >
                    <Edit2 className="h-3.5 w-3.5" /> Edit Role
                  </Link>
                )}
              </div>

              <div className="mt-4 space-y-4">
                {v.description && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#171717]">
                      Role Overview
                    </h4>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#747474]">
                      {v.description}
                    </p>
                  </div>
                )}

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#171717]">
                    Key Responsibilities
                  </h4>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[#747474]">
                    {v.responsibilities}
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#171717]">
                      Required Skills
                    </h4>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(v.requiredSkills || []).length > 0 ? (
                        v.requiredSkills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md border border-[#E91D27]/25 bg-white px-2.5 py-1 text-xs font-semibold text-[#171717]"
                          >
                            {skill}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-[#747474]">None specified</span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#171717]">
                      Preferred Skills
                    </h4>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(v.preferredSkills || []).length > 0 ? (
                        v.preferredSkills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md border border-[#E4E4E4] bg-white px-2.5 py-1 text-xs font-medium text-[#747474]"
                          >
                            {skill}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-[#747474]">None specified</span>
                      )}
                    </div>
                  </div>
                </div>

                {v.approvalComments && (
                  <div
                    className={`flex items-start gap-2.5 rounded-xl border p-4 text-sm ${
                      v.status === 'Rejected'
                        ? 'border-rose-200 bg-rose-50 text-[#680D11]'
                        : 'border-[#E4E4E4] bg-[#FAFAFA] text-[#171717]'
                    }`}
                  >
                    <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#E91D27]" />
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider">
                        {v.status === 'Rejected' ? 'Rejection Reason Sent to HR' : 'Latest Review Note'}
                      </p>
                      <p className="mt-1 text-sm">{v.approvalComments}</p>
                    </div>
                  </div>
                )}
              </div>

              {v.status === 'Pending' && (
                <div className="mt-5 space-y-3 border-t border-[#E4E4E4] pt-5">
                  <div>
                    <label
                      htmlFor={`review-comment-${v._id}`}
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#171717]"
                    >
                      Department Lead Review Comment{' '}
                      <span className="font-normal normal-case text-[#747474]">
                        (Optional for approval; required with at least 5 characters when rejecting — shown directly to HR)
                      </span>
                    </label>
                    <textarea
                      id={`review-comment-${v._id}`}
                      rows={3}
                      className={`input-field ${commentErrors[v._id] ? 'border-[#E91D27] bg-rose-50/40' : ''}`}
                      placeholder="Add approval notes or describe specifically what HR needs to revise before resubmitting..."
                      value={comments[v._id] || ''}
                      onChange={(e) => handleCommentChange(v._id, e.target.value)}
                    />
                    {commentErrors[v._id] && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-[#E91D27]"
                      >
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{commentErrors[v._id]}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busyId === v._id}
                      onClick={() => handleDecision(v, 'Approved')}
                      className="btn-success"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {busyId === v._id ? 'Submitting...' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === v._id}
                      onClick={() => handleDecision(v, 'Rejected')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      {busyId === v._id ? 'Submitting...' : 'Reject'}
                    </button>
                  </div>
                </div>
              )}

              {v.status === 'Approved' && (
                <div className="mt-4 border-t border-[#E4E4E4] pt-3 text-xs font-medium text-[#747474]">
                  Approved by Department Lead — awaiting HR Manager to publish to the public Careers portal.
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default DepartmentVacanciesPage;
