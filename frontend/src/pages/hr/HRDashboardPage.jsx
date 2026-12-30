// HR dashboard — vacancy, AI screening & shortlisting hub
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Users, Sparkles, ListChecks, ArrowRight, Inbox } from 'lucide-react';
import { vacancyAPI, applicationAPI, vacancyRequestAPI } from '../../services/api';
import PageHeader from '../../components/common/PageHeader';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';

const HRDashboardPage = () => {
  const [vacancies, setVacancies] = useState([]);
  const [applications, setApplications] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([vacancyAPI.list(), applicationAPI.list(), vacancyRequestAPI.list()])
      .then(([vRes, aRes, rRes]) => {
        if (cancelled) return;
        setVacancies(vRes.data?.data || []);
        setApplications(aRes.data?.data || []);
        setRequests(rRes.data?.data || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Failed to load HR dashboard.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <LoadingSpinner label="Loading HR Recruitment Copilot..." />;

  const published = vacancies.filter((v) => v.status === 'Published').length;
  const shortlisted = applications.filter((a) => a.status === 'Shortlisted').length;
  const pendingRequests = requests.filter((r) => r.status !== 'VacancyCreated').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="HR Manager Dashboard"
        subtitle="Review incoming Department Lead hiring briefs, draft AI vacancies, manage approvals, and screen candidates."
        actions={
          <>
            <Link to="/hr/requests" className="btn-primary">
              <Inbox className="h-4 w-4" /> Dept. Requests {pendingRequests > 0 ? `(${pendingRequests})` : ''}
            </Link>
            <Link to="/hr/vacancies/new" className="btn-secondary">
              <Briefcase className="h-4 w-4" /> Create Vacancy
            </Link>
            <Link to="/hr/screening" className="btn-secondary">
              <Sparkles className="h-4 w-4" /> AI Screening
            </Link>
          </>
        }
      />

      <ErrorAlert message={error} />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/hr/requests" className="block transition hover:-translate-y-0.5">
          <StatCard title="Pending Dept. Requests" value={pendingRequests} icon={Inbox} highlight={pendingRequests > 0} />
        </Link>
        <StatCard title="Published Vacancies" value={published} icon={Briefcase} />
        <StatCard title="Total Applications" value={applications.length} icon={Users} />
        <StatCard title="Shortlisted" value={shortlisted} icon={ListChecks} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <QuickCard
          title="Department Requests"
          desc={
            pendingRequests > 0
              ? `${pendingRequests} incoming hiring brief${pendingRequests === 1 ? '' : 's'} waiting for AI vacancy drafting.`
              : 'Review requirement descriptions submitted by Department Leads and generate vacancies with AI.'
          }
          to="/hr/requests"
          icon={Inbox}
        />
        <QuickCard
          title="Create a Vacancy"
          desc="Generate a structured role with AI or open a new vacancy manually for Department Lead approval."
          to="/hr/vacancies/new"
          icon={Briefcase}
        />
        <QuickCard
          title="AI CV Screening"
          desc="View ranked, explained candidate matches and anonymised screening."
          to="/hr/screening"
          icon={Sparkles}
        />
        <QuickCard
          title="HR Shortlisting"
          desc="Manually shortlist or reject candidates through the hiring pipeline."
          to="/hr/shortlisting"
          icon={ListChecks}
        />
      </div>
    </div>
  );
};

const StatCard = ({ title, value, icon: Icon, highlight = false }) => (
  <div className={`card p-6 ${highlight ? 'border-[#E91D27]/40 bg-[#FFF8F8]' : ''}`}>
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[#747474] uppercase tracking-wider">{title}</p>
        <p className="mt-1 text-2xl font-bold text-[#000000]">{value}</p>
      </div>
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F4F4F4] text-[#E91D27]">
        <Icon className="h-6 w-6" />
      </div>
    </div>
  </div>
);

const QuickCard = ({ title, desc, to, icon: Icon }) => (
  <div className="card p-6 hover:border-[#E91D27]/50 transition">
    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F4F4F4] text-[#E91D27] mb-4">
      <Icon className="h-6 w-6" />
    </div>
    <h3 className="text-base font-bold text-[#000000] mb-2">{title}</h3>
    <p className="text-sm text-[#747474]">{desc}</p>
    <Link
      to={to}
      className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#E91D27] hover:text-[#000000]"
    >
      Go <ArrowRight className="h-4 w-4" />
    </Link>
  </div>
);

export default HRDashboardPage;
