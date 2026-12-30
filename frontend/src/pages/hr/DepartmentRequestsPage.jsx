import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Sparkles,
  Search,
  MapPin,
  Briefcase,
  Clock,
  DollarSign,
  User,
  Calendar,
  FileText,
  CheckCircle2,
  ArrowRight,
  PlusCircle,
  Trash2
} from 'lucide-react';
import { vacancyRequestAPI } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import { DEPARTMENT_SUGGESTIONS } from '../../utils/constants';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import ErrorAlert from '../../components/common/ErrorAlert';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';
import { formatDate } from '../../utils/formatters';

const STATUS_FILTERS = ['All', 'Submitted', 'DraftGenerated', 'VacancyCreated'];

const HRDepartmentRequestsPage = () => {
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [deletingReq, setDeletingReq] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const loadRequests = useCallback(() => {
    setLoading(true);
    setError('');
    vacancyRequestAPI
      .list()
      .then((res) => setRequests(res.data?.data || []))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load department hiring requests.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleConfirmDelete = async () => {
    if (!deletingReq) return;
    setDeletingBusy(true);
    try {
      await vacancyRequestAPI.delete(deletingReq._id);
      showToast(`Deleted hiring request "${deletingReq.roleTitle}"`);
      setRequests((prev) => prev.filter((r) => r._id !== deletingReq._id));
      setDeletingReq(null);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete hiring request', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const departmentOptions = useMemo(() => {
    const set = new Set(DEPARTMENT_SUGGESTIONS);
    requests.forEach((r) => {
      if (r.department) set.add(r.department);
    });
    return ['All', ...Array.from(set)];
  }, [requests]);

  const countByStatus = (status) =>
    status === 'All' ? requests.length : requests.filter((r) => r.status === status).length;

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (departmentFilter !== 'All' && r.department !== departmentFilter) return false;
      if (q) {
        const haystack = [
          r.roleTitle,
          r.department,
          r.requirementDescription,
          r.requestedBy?.name,
          r.requestedBy?.email
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [requests, statusFilter, departmentFilter, search]);

  if (loading) return <LoadingSpinner label="Loading Department Lead hiring requests..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Department Hiring Requests"
        subtitle="Review hiring requirement briefs submitted by Department Leads and use AI to generate structured vacancies for approval."
        actions={
          <Link to="/hr/vacancies/new" className="btn-secondary">
            <PlusCircle className="h-4 w-4" /> Create Ad-Hoc Vacancy
          </Link>
        }
      />

      <ErrorAlert message={error} />

      {/* Filters */}
      <div className="card space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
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

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="relative sm:col-span-1 lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#747474]" />
            <input
              type="text"
              aria-label="Search department requests"
              className="input-field pl-10"
              placeholder="Search by role title, requirement description, department, or lead..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div>
            <select
              aria-label="Filter by department"
              className="input-field"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
            >
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept === 'All' ? 'All Departments' : dept}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Request Cards */}
      {filteredRequests.length === 0 ? (
        <EmptyState
          title="No department requests match your filters"
          description="Try clearing your search or status filter, or wait for Department Leads to submit new hiring briefs."
        />
      ) : (
        <div className="space-y-4">
          {filteredRequests.map((req) => (
            <div key={req._id} className="card p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4E4] pb-4">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E91D27]/25 bg-[#E91D27]/[0.07] px-3 py-0.5 text-xs font-bold text-[#E91D27]">
                      <Building2 className="h-3.5 w-3.5" /> {req.department}
                    </span>
                    <StatusBadge status={req.status} />
                  </div>

                  <h3 className="text-xl font-bold text-[#000000] break-words">{req.roleTitle}</h3>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#747474]">
                    {req.requestedBy && (
                      <span className="inline-flex items-center gap-1.5 text-[#171717]">
                        <User className="h-3.5 w-3.5 text-[#E91D27]" />
                        <span className="font-semibold">{req.requestedBy.name || 'Department Lead'}</span>
                        {req.requestedBy.email && (
                          <span className="text-[#747474]">({req.requestedBy.email})</span>
                        )}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-[#747474]" /> {formatDate(req.createdAt)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#E91D27]" /> {req.location || 'Colombo / Hybrid'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5 text-[#E91D27]" /> {req.employmentType || 'Full-Time'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#E91D27]" /> {req.experienceYears ?? 0}+ yrs
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <DollarSign className="h-3.5 w-3.5 text-[#E91D27]" /> {req.salaryRange || 'Competitive'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] p-4">
                <p className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#171717]">
                  <FileText className="h-3.5 w-3.5 text-[#E91D27]" /> Department Lead Requirement Description
                </p>
                <p className="whitespace-pre-line break-words text-sm leading-relaxed text-[#171717]">
                  {req.requirementDescription}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1">
                {req.status === 'VacancyCreated' ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span className="font-semibold text-[#171717]">
                        Vacancy Created: {req.vacancyId?.title || req.roleTitle}
                      </span>
                      {req.vacancyId?.status && <StatusBadge status={req.vacancyId.status} />}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to="/hr/vacancies/approval" className="btn-secondary px-3.5 py-2 text-xs">
                        Approval Queue <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <Link to="/hr/vacancies" className="btn-secondary px-3.5 py-2 text-xs">
                        All Vacancies
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-[#747474]">
                      {req.status === 'DraftGenerated'
                        ? 'AI draft ready — open to review, refine, or regenerate before submitting for approval.'
                        : 'Ready for AI drafting — generates job description, responsibilities, required & preferred skills.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/hr/vacancies/new?requestId=${req._id}`}
                        state={{ request: req }}
                        className="btn-primary"
                      >
                        <Sparkles className="h-4 w-4" /> Generate Vacancy with AI
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeletingReq(req)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#E91D27] transition hover:bg-[#E91D27] hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingReq)}
        title="Delete Department Hiring Request"
        description="This will permanently delete this hiring request from the queue. This action cannot be undone."
        itemLabel={
          deletingReq ? `${deletingReq.roleTitle} — ${deletingReq.department} (${deletingReq.status})` : ''
        }
        confirmLabel="Delete Request"
        loading={deletingBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingReq(null)}
      />
    </div>
  );
};

export default HRDepartmentRequestsPage;
