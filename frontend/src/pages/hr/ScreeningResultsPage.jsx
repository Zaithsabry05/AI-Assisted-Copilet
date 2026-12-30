import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { applicationAPI } from '../../services/api';
import PageHeader from '../../components/common/PageHeader';
import DataTable from '../../components/tables/DataTable';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';
import { getScoreBadgeClass } from '../../utils/formatters';

const ScreeningResultsPage = () => {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    applicationAPI
      .list()
      .then((res) => {
        if (!cancelled) setApps(res.data?.data || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Failed to load screening results.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const columns = [
    { key: 'candidateName', header: 'Candidate', render: (r) => <span className="font-semibold text-[#171717]">{r.candidateName}</span> },
    { key: 'vacancy', header: 'Role', render: (r) => <span className="line-clamp-2 max-w-[140px]">{r.vacancyId?.title || '—'}</span> },
    {
      key: 'aiScore',
      header: 'Score',
      render: (r) => <span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-bold ${getScoreBadgeClass(r.aiScore ?? 0)}`}>{r.aiScore ?? 0}%</span>
    },
    {
      key: 'matched',
      header: 'Matched Skills',
      render: (r) => <span className="line-clamp-2 max-w-[150px] text-xs">{(r.matchedRequiredSkills || []).join(', ') || 'None'}</span>
    },
    {
      key: 'missing',
      header: 'Missing Skills',
      render: (r) => <span className="line-clamp-2 max-w-[150px] text-xs">{(r.missingRequiredSkills || []).join(', ') || 'None'}</span>
    },
    { key: 'recommendation', header: 'AI Advisory', render: (r) => <span className="line-clamp-2 max-w-[140px] text-xs text-[#747474]">{r.aiRecommendation}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'view',
      header: 'Profile',
      render: (r) => (
        <Link to={`/hr/candidates/${r._id}`} className="whitespace-nowrap text-xs font-semibold text-[#E91D27] hover:underline">
          View →
        </Link>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Screening Results" subtitle="Explainable AI skill breakdown and advisory recommendations across all applications." />
      <ErrorAlert message={error} />
      {loading ? <LoadingSpinner /> : <DataTable columns={columns} data={apps} emptyTitle="No screening results available" />}
    </div>
  );
};

export default ScreeningResultsPage;
