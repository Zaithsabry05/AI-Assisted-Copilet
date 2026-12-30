// PB01: Vacancy creation feature
// PB02: Vacancy responsibilities support
// PB03: Required and preferred skills support
// PB04: Qualifications and experience requirements
// PB05: Update existing vacancy feature
// PB14: Associate candidate application with selected vacancy
// PB15: Extract structured candidate profile information from uploaded CVs
// PB16: Anonymise configured personal identifiers in screening view
// PB17: Analyse candidate skills explicitly stated in parsed CV
// PB18: Compare candidate education and experience with vacancy requirements
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Edit2, XCircle, Globe, RotateCcw, AlertTriangle, Trash2 } from 'lucide-react';
import { vacancyAPI } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import PageHeader from '../../components/common/PageHeader';
import DataTable from '../../components/tables/DataTable';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';
import { formatDate } from '../../utils/formatters';

const VacancyManagementPage = () => {
  const [vacancies, setVacancies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [deletingVacancy, setDeletingVacancy] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const { showToast } = useToast();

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

  const handlePublish = async (id) => {
    setBusyId(id);
    try {
      await vacancyAPI.updateStatus(id, { status: 'Published' });
      showToast('Vacancy published to public Careers page');
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Unable to publish vacancy', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResubmit = async (id) => {
    setBusyId(id);
    try {
      await vacancyAPI.updateStatus(id, { status: 'Pending' });
      showToast('Vacancy resubmitted to Department Lead for approval');
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Unable to resubmit vacancy', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleClose = async (id) => {
    setBusyId(id);
    try {
      await vacancyAPI.close(id);
      showToast('Vacancy closed');
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Unable to close vacancy', 'error');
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

  const filtered = vacancies.filter(
    (v) =>
      !search ||
      (v.title || '').toLowerCase().includes(search.toLowerCase()) ||
      (v.department || '').toLowerCase().includes(search.toLowerCase())
  );

  const columns = [
    {
      key: 'title',
      header: 'Role Title',
      render: (r) => (
        <div className="space-y-1">
          <span className="font-semibold text-[#171717]">{r.title}</span>
          {r.status === 'Rejected' && r.approvalComments && (
            <p className="flex items-start gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-[#680D11]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E91D27]" />
              <span className="line-clamp-2">Rejection note: {r.approvalComments}</span>
            </p>
          )}
        </div>
      )
    },
    { key: 'department', header: 'Department' },
    { key: 'experienceYears', header: 'Min Exp', render: (r) => `${r.experienceYears || 0} yrs` },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'createdAt', header: 'Created', render: (r) => formatDate(r.createdAt) },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-2.5">
          {r.status !== 'Closed' && (
            <Link to={`/hr/vacancies/${r._id}/edit`} className="inline-flex items-center gap-1 text-xs font-semibold text-[#E91D27] hover:underline">
              <Edit2 className="h-3.5 w-3.5" /> Edit
            </Link>
          )}
          {r.status === 'Rejected' && (
            <button
              type="button"
              disabled={busyId === r._id}
              onClick={() => handleResubmit(r._id)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#171717] hover:text-[#E91D27] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Resubmit
            </button>
          )}
          {r.status === 'Approved' && (
            <button
              type="button"
              disabled={busyId === r._id}
              onClick={() => handlePublish(r._id)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Globe className="h-3.5 w-3.5" /> Publish
            </button>
          )}
          {r.status !== 'Closed' && (
            <button
              type="button"
              disabled={busyId === r._id}
              onClick={() => handleClose(r._id)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" /> Close
            </button>
          )}
          <button
            type="button"
            disabled={busyId === r._id}
            onClick={() => setDeletingVacancy(r)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E91D27] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vacancy Management"
        subtitle="Create, edit, publish approved vacancies, and manage open requisitions."
        actions={
          <Link to="/hr/vacancies/new" className="btn-primary">
            <PlusCircle className="h-4 w-4" /> New Vacancy
          </Link>
        }
      />
      <ErrorAlert message={error} />

      <div className="card p-4">
        <input
          aria-label="Search vacancies by title or department"
          className="input-field max-w-md"
          placeholder="Search vacancies by title or department..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? <LoadingSpinner /> : <DataTable columns={columns} data={filtered} emptyTitle="No vacancies found" />}

      <ConfirmDeleteModal
        open={Boolean(deletingVacancy)}
        title="Delete Vacancy Permanently"
        description="This will permanently delete this vacancy along with any linked candidate applications and uploaded CV files. If it originated from a Department Lead hiring request, the request will be unlinked so it can be re-drafted."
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

export default VacancyManagementPage;
