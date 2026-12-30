import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Send,
  Lock,
  MapPin,
  Briefcase,
  Clock,
  DollarSign,
  Calendar,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  FileText,
  Trash2
} from 'lucide-react';
import { vacancyRequestAPI } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import ErrorAlert from '../../components/common/ErrorAlert';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';
import { formatDate } from '../../utils/formatters';

const STATUS_FILTERS = ['All', 'Submitted', 'DraftGenerated', 'VacancyCreated'];

const INITIAL_FORM = {
  roleTitle: '',
  requirementDescription: '',
  location: 'Colombo / Hybrid',
  employmentType: 'Full-Time',
  experienceYears: 2,
  salaryRange: 'Competitive'
};

const DepartmentRequestsPage = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const departmentName = user?.department || 'Assigned';

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [form, setForm] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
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

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.roleTitle.trim()) {
      nextErrors.roleTitle = 'Role title is required.';
    }
    if (form.requirementDescription.trim().length < 10) {
      nextErrors.requirementDescription =
        'Please provide a requirement description of at least 10 characters so HR and AI can draft an accurate vacancy.';
    }
    if (Number(form.experienceYears) < 0 || Number(form.experienceYears) > 40) {
      nextErrors.experienceYears = 'Experience must be between 0 and 40 years.';
    }
    setFormErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setError('');
    try {
      const payload = {
        roleTitle: form.roleTitle.trim(),
        ...(user?.department ? { department: user.department } : {}),
        requirementDescription: form.requirementDescription.trim(),
        location: form.location.trim() || 'Colombo / Hybrid',
        employmentType: form.employmentType || 'Full-Time',
        experienceYears: Math.max(0, Number(form.experienceYears) || 0),
        salaryRange: form.salaryRange.trim() || 'Competitive'
      };
      const res = await vacancyRequestAPI.create(payload);
      const created = res.data?.data;
      showToast('Hiring requirement brief sent to HR!');
      setForm(INITIAL_FORM);
      setFormErrors({});
      if (created?._id) {
        setRequests((prev) => [created, ...prev.filter((r) => r._id !== created._id)]);
      } else {
        loadRequests();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to submit hiring request.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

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

  const countByStatus = (status) =>
    status === 'All' ? requests.length : requests.filter((r) => r.status === status).length;

  const filteredRequests =
    statusFilter === 'All' ? requests : requests.filter((r) => r.status === statusFilter);

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center gap-2 rounded-full border border-[#E91D27]/25 bg-[#E91D27]/[0.07] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[#E91D27]">
        <Building2 className="h-3.5 w-3.5" />
        {departmentName} Department
      </div>

      <PageHeader
        title="Hiring Requests"
        subtitle={`Send role requirements to HR for the ${departmentName} Department. HR uses AI to draft the full vacancy and returns it for your final approval.`}
        actions={
          <Link to="/dept/vacancies" className="btn-secondary">
            Review Department Roles <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      <ErrorAlert message={error} />

      {/* Submit New Hiring Brief Form */}
      <form onSubmit={handleSubmit} className="card space-y-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E4E4] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#000000]">Send Hiring Requirement Brief to HR</h2>
            <p className="mt-0.5 text-xs text-[#747474]">
              Describe the role, must-have skills, preferred skills, and team context. HR will generate the structured job description with AI.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E4] bg-[#F4F4F4] px-3 py-1.5 text-xs font-semibold text-[#171717]">
            <Lock className="h-3.5 w-3.5 text-[#E91D27]" />
            <span>{departmentName}</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] px-4 py-2.5 text-xs text-[#747474]">
          <strong className="text-[#171717]">Department Scope:</strong> Requests are automatically scoped to your department (
          <span className="font-semibold text-[#171717]">{departmentName}</span>).
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="request-role-title" className="mb-1.5 block text-sm font-semibold text-[#171717]">
              Role Title *
            </label>
            <input
              id="request-role-title"
              type="text"
              className={`input-field ${formErrors.roleTitle ? 'border-[#E91D27] bg-rose-50/40' : ''}`}
              placeholder="e.g., Platform Security Engineer"
              value={form.roleTitle}
              onChange={(e) => handleFieldChange('roleTitle', e.target.value)}
              disabled={submitting}
            />
            {formErrors.roleTitle && (
              <p className="mt-1 text-xs font-medium text-[#E91D27]">{formErrors.roleTitle}</p>
            )}
          </div>

          <div>
            <label htmlFor="request-department" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[#171717]">
              Department
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F4] px-2 py-0.5 text-[10px] font-semibold text-[#747474]">
                <Lock className="h-3 w-3" /> Locked
              </span>
            </label>
            <input
              id="request-department"
              type="text"
              value={departmentName}
              readOnly
              disabled
              className="input-field cursor-not-allowed bg-[#F2F2F2] text-[#747474]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="request-requirement-description" className="mb-1.5 block text-sm font-semibold text-[#171717]">
            Requirement Description &amp; Hiring Criteria *
          </label>
          <textarea
            id="request-requirement-description"
            rows={4}
            className={`input-field ${formErrors.requirementDescription ? 'border-[#E91D27] bg-rose-50/40' : ''}`}
            placeholder="Describe core responsibilities, team context, must-have skills, preferred/nice-to-have skills, and experience expectations (e.g., Need an engineer to build OAuth2/JWT APIs in Node.js and TypeScript, harden MongoDB, and run automated security checks. Preferred: Docker, AWS, 4+ years experience.)"
            value={form.requirementDescription}
            onChange={(e) => handleFieldChange('requirementDescription', e.target.value)}
            disabled={submitting}
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
            {formErrors.requirementDescription ? (
              <p className="font-medium text-[#E91D27]">{formErrors.requirementDescription}</p>
            ) : (
              <p className="text-[#747474]">
                Minimum 10 characters. Include both required and nice-to-have skills for best AI drafting results.
              </p>
            )}
            <span className="font-medium text-[#747474]">{form.requirementDescription.trim().length} chars</span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="request-location" className="mb-1.5 block text-sm font-semibold text-[#171717]">
              Location
            </label>
            <input
              id="request-location"
              type="text"
              className="input-field"
              placeholder="Colombo / Hybrid"
              value={form.location}
              onChange={(e) => handleFieldChange('location', e.target.value)}
              disabled={submitting}
            />
          </div>

          <div>
            <label htmlFor="request-employment-type" className="mb-1.5 block text-sm font-semibold text-[#171717]">
              Employment Type
            </label>
            <select
              id="request-employment-type"
              className="input-field"
              value={form.employmentType}
              onChange={(e) => handleFieldChange('employmentType', e.target.value)}
              disabled={submitting}
            >
              <option value="Full-Time">Full-Time</option>
              <option value="Part-Time">Part-Time</option>
              <option value="Contract">Contract</option>
              <option value="Internship">Internship</option>
            </select>
          </div>

          <div>
            <label htmlFor="request-experience-years" className="mb-1.5 block text-sm font-semibold text-[#171717]">
              Min Experience (Years)
            </label>
            <input
              id="request-experience-years"
              type="number"
              min="0"
              max="40"
              className="input-field"
              value={form.experienceYears}
              onChange={(e) => handleFieldChange('experienceYears', e.target.value)}
              disabled={submitting}
            />
            {formErrors.experienceYears && (
              <p className="mt-1 text-xs font-medium text-[#E91D27]">{formErrors.experienceYears}</p>
            )}
          </div>

          <div>
            <label htmlFor="request-salary-range" className="mb-1.5 block text-sm font-semibold text-[#171717]">
              Salary Range
            </label>
            <input
              id="request-salary-range"
              type="text"
              className="input-field"
              placeholder="e.g., $3,000 - $4,500 / month"
              value={form.salaryRange}
              onChange={(e) => handleFieldChange('salaryRange', e.target.value)}
              disabled={submitting}
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-1">
          <button type="submit" disabled={submitting} className="btn-primary">
            <Send className="h-4 w-4" />
            {submitting ? 'Sending Brief to HR...' : 'Send Hiring Brief to HR'}
          </button>
        </div>
      </form>

      {/* Submitted Requests List */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#000000]">{departmentName} Department Hiring Requests</h2>
            <p className="text-xs text-[#747474]">
              Track briefs submitted to HR and monitor linked vacancies once drafted.
            </p>
          </div>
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
        </div>

        {loading ? (
          <LoadingSpinner label={`Loading ${departmentName} hiring requests...`} />
        ) : filteredRequests.length === 0 ? (
          <EmptyState
            title="No hiring requests found"
            description={
              statusFilter === 'All'
                ? `Submit your first hiring requirement brief for the ${departmentName} Department using the form above.`
                : `No ${departmentName} hiring requests currently have status "${statusFilter}".`
            }
          />
        ) : (
          <div className="space-y-4">
            {filteredRequests.map((req) => (
              <div key={req._id} className="card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E4E4] pb-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-lg font-bold text-[#000000] break-words">{req.roleTitle}</h3>
                      <StatusBadge status={req.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#747474]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#171717]">
                        <Building2 className="h-3.5 w-3.5 text-[#E91D27]" /> {req.department}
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
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#747474]" /> {formatDate(req.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] p-4">
                  <p className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#171717]">
                    <FileText className="h-3.5 w-3.5 text-[#E91D27]" /> Requirement Description
                  </p>
                  <p className="whitespace-pre-line break-words text-sm leading-relaxed text-[#171717]">
                    {req.requirementDescription}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1">
                  {req.status === 'VacancyCreated' && req.vacancyId ? (
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span className="font-semibold text-[#171717]">
                        Linked Vacancy: {req.vacancyId.title || req.roleTitle}
                      </span>
                      {req.vacancyId.status && <StatusBadge status={req.vacancyId.status} />}
                    </div>
                  ) : req.status === 'DraftGenerated' ? (
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700">
                      <Sparkles className="h-4 w-4" />
                      HR has generated an AI vacancy draft and is reviewing it before sending for your approval.
                    </p>
                  ) : (
                    <p className="text-xs font-medium text-[#747474]">
                      Sent to HR — awaiting AI vacancy drafting.
                    </p>
                  )}

                  {req.status === 'VacancyCreated' ? (
                    <Link to="/dept/vacancies" className="btn-secondary px-3.5 py-2 text-xs">
                      Review Vacancy <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDeletingReq(req)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#E91D27] transition hover:bg-[#E91D27] hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDeleteModal
        open={Boolean(deletingReq)}
        title="Delete Hiring Request"
        description="This will permanently remove this hiring requirement brief from both your department and HR's queue. This action cannot be undone."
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

export default DepartmentRequestsPage;
