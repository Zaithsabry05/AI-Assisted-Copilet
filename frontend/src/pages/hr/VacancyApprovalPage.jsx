import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, RotateCcw, Edit2, AlertTriangle, Clock, CheckCircle2, Building2, Trash2 } from 'lucide-react';
import { vacancyAPI } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import ErrorAlert from '../../components/common/ErrorAlert';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';

const STATUS_FILTERS = ['All', 'Pending', 'Rejected', 'Approved', 'Published', 'Closed'];

const VacancyApprovalPage = () => {
  const { showToast } = useToast();
  const [vacancies, setVacancies] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [deletingVacancy, setDeletingVacancy] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const load = () => {
    setLoading(true);
    setError('');
    vacancyAPI
      .list()
      .then((res) => setVacancies(res.data?.data || []))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load vacancies.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id, status, successMessage) => {
    setBusyId(id);
    try {
      await vacancyAPI.updateStatus(id, { status });
      showToast(successMessage || `Vacancy updated to ${status}`);
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingVacancy) return;
    setDeletingBusy(true);
    try {
      const res = await vacancyAPI.permanentDelete(deletingVacancy._id);
      const removedApps = res.data?.data?.deletedApplicationsCount || 0;
      showToast(
        removedApps > 0
          ? `Deleted vacancy and ${removedApps} linked application${removedApps === 1 ? '' : 's'}`
          : `Deleted vacancy "${deletingVacancy.title}"`
      );
      setDeletingVacancy(null);
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Unable to delete vacancy', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading approval & publishing queue..." />;

  const filtered =
    statusFilter === 'All' ? vacancies : vacancies.filter((v) => v.status === statusFilter);

  const countByStatus = (status) =>
    status === 'All' ? vacancies.length : vacancies.filter((v) => v.status === status).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Approval Status & Publishing"
        subtitle="Track Department Lead review decisions, address rejection feedback, resubmit revisions, and publish approved roles to Careers."
      />
      <ErrorAlert message={error} />

      <div className="flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((status) => {
          const active = statusFilter === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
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
          title="No vacancies in this view"
          description="Create a new vacancy or adjust the status filter above."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((v) => (
            <div key={v._id} className="card p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-lg font-bold text-[#171717]">{v.title}</h3>
                    <StatusBadge status={v.status} />
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#747474]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#171717]">
                      <Building2 className="h-3.5 w-3.5 text-[#E91D27]" /> {v.department}
                    </span>
                    <span>• {v.location}</span>
                    <span>• {v.employmentType}</span>
                    <span>• {v.experienceYears ?? 0}+ yrs</span>
                    {(v.requiredSkills || []).length > 0 && (
                      <span>• Skills: {v.requiredSkills.join(', ')}</span>
                    )}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm text-[#747474]">{v.responsibilities}</p>
                </div>
              </div>

              {v.status === 'Rejected' && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-4 text-[#680D11]"
                >
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#E91D27]" />
                    <div className="space-y-1">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#E91D27]">
                        Department Lead Rejection Reason
                        {v.approvedBy?.name ? ` — Reviewed by ${v.approvedBy.name}` : ''}
                      </p>
                      <p className="text-sm font-medium text-[#680D11]">
                        {v.approvalComments || 'No rejection reason was provided.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {v.status !== 'Rejected' && v.approvalComments && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] p-3.5 text-xs text-[#171717]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <span className="font-bold">Department Lead Note: </span>
                    <span>{v.approvalComments}</span>
                  </div>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#E4E4E4] pt-4">
                {v.status === 'Pending' && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#747474]">
                    <Clock className="h-4 w-4 text-amber-600" />
                    Awaiting review from the <strong className="text-[#171717]">{v.department}</strong> Department Lead.
                  </p>
                )}

                {v.status === 'Rejected' && (
                  <>
                    <Link to={`/hr/vacancies/${v._id}/edit`} className="btn-primary">
                      <Edit2 className="h-4 w-4" /> Edit &amp; Fix
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === v._id}
                      onClick={() =>
                        updateStatus(
                          v._id,
                          'Pending',
                          `"${v.title}" resubmitted to ${v.department} Department Lead for approval.`
                        )
                      }
                      className="btn-secondary"
                    >
                      <RotateCcw className="h-4 w-4" />
                      {busyId === v._id ? 'Resubmitting...' : 'Resubmit for Approval'}
                    </button>
                  </>
                )}

                {v.status === 'Approved' && (
                  <button
                    type="button"
                    disabled={busyId === v._id}
                    onClick={() =>
                      updateStatus(v._id, 'Published', `"${v.title}" published to the public Careers page.`)
                    }
                    className="btn-primary"
                  >
                    <Globe className="h-4 w-4" />
                    {busyId === v._id ? 'Publishing...' : 'Publish to Careers'}
                  </button>
                )}

                {v.status === 'Published' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <Globe className="h-4 w-4" /> Live on public Careers portal
                  </span>
                )}

                <button
                  type="button"
                  disabled={busyId === v._id}
                  onClick={() => setDeletingVacancy(v)}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#E91D27] transition hover:bg-[#E91D27] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingVacancy)}
        title="Delete Vacancy Permanently"
        description="This will permanently delete this vacancy along with any linked candidate applications and uploaded CV files. Any originating hiring request will be unlinked."
        itemLabel={
          deletingVacancy
            ? `${deletingVacancy.title} — ${deletingVacancy.department} (${deletingVacancy.status})`
            : ''
        }
        confirmLabel="Delete Vacancy"
        loading={deletingBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingVacancy(null)}
      />
    </div>
  );
};

export default VacancyApprovalPage;
