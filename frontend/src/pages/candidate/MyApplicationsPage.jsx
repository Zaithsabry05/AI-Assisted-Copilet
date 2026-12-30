import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Trash2 } from 'lucide-react';
import { applicationAPI } from '../../services/api';
import PageHeader from '../../components/common/PageHeader';
import DataTable from '../../components/tables/DataTable';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';
import { formatDate } from '../../utils/formatters';
import { useToast } from '../../hooks/useToast';

const MyApplicationsPage = () => {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [error, setError] = useState('');
  const [withdrawingApp, setWithdrawingApp] = useState(null);
  const [withdrawingBusy, setWithdrawingBusy] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    let cancelled = false;
    applicationAPI
      .listMine()
      .then((res) => {
        if (!cancelled) setApps(res.data?.data || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Unable to load applications.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDownloadCV = async (app) => {
    setDownloadingId(app._id);
    try {
      const res = await applicationAPI.downloadCV(app._id);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', app.cvOriginalName || 'cv.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      showToast('Failed to download CV file', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleConfirmWithdraw = async () => {
    if (!withdrawingApp) return;
    setWithdrawingBusy(true);
    try {
      await applicationAPI.delete(withdrawingApp._id);
      showToast(`Withdrew application for ${withdrawingApp.vacancyId?.title || 'role'}`);
      setApps((prev) => prev.filter((a) => a._id !== withdrawingApp._id));
      setWithdrawingApp(null);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to withdraw application', 'error');
    } finally {
      setWithdrawingBusy(false);
    }
  };

  const columns = [
    { key: 'role', header: 'Position', render: (r) => <span className="font-semibold text-[#000000]">{r.vacancyId?.title || 'Role'}</span> },
    { key: 'department', header: 'Department', render: (r) => r.vacancyId?.department || '—' },
    { key: 'createdAt', header: 'Applied Date', render: (r) => formatDate(r.createdAt) },
    { key: 'status', header: 'Stage', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={downloadingId === r._id}
            onClick={() => handleDownloadCV(r)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#171717] transition hover:text-[#E91D27] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> {downloadingId === r._id ? 'Downloading...' : 'CV'}
          </button>
          <Link to="/candidate/tracking" state={{ selectedId: r._id }} className="text-xs font-semibold text-[#171717] hover:text-[#E91D27] hover:underline">
            Track →
          </Link>
          <button
            type="button"
            onClick={() => setWithdrawingApp(r)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E91D27] hover:underline"
          >
            <Trash2 className="h-3.5 w-3.5" /> Withdraw
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Applications"
        subtitle="View all roles you have applied for and securely access your submitted CVs."
        actions={<Link to="/careers" className="btn-primary">Apply to Another Role</Link>}
      />
      <ErrorAlert message={error} />
      {loading ? (
        <LoadingSpinner />
      ) : (
        <DataTable
          columns={columns}
          data={apps}
          emptyTitle="No applications submitted yet"
          emptyDescription="Explore open positions on the Careers page and submit your CV."
        />
      )}

      <ConfirmDeleteModal
        open={Boolean(withdrawingApp)}
        title="Withdraw Application"
        description="This will permanently withdraw your application and delete your uploaded CV for this position. You can re-apply while the position remains open."
        itemLabel={
          withdrawingApp
            ? `${withdrawingApp.vacancyId?.title || 'Role'} — ${withdrawingApp.vacancyId?.department || ''}`
            : ''
        }
        confirmLabel="Withdraw Application"
        loading={withdrawingBusy}
        onConfirm={handleConfirmWithdraw}
        onCancel={() => setWithdrawingApp(null)}
      />
    </div>
  );
};

export default MyApplicationsPage;
