import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles, RefreshCw, ShieldAlert } from 'lucide-react';
import { screeningAPI, vacancyAPI } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import ErrorAlert from '../../components/common/ErrorAlert';
import { getScoreBadgeClass } from '../../utils/formatters';

const AIScreeningPage = () => {
  const [vacancies, setVacancies] = useState([]);
  const [selectedVacancy, setSelectedVacancy] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [rescreeningId, setRescreeningId] = useState(null);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);
  const { showToast } = useToast();

  useEffect(() => {
    let cancelled = false;
    vacancyAPI
      .list()
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.data || [];
        setVacancies(list);
        if (list.length > 0) setSelectedVacancy(list[0]._id);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Failed to load vacancies.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadRanked = useCallback((vid) => {
    if (!vid) return;
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError('');
    screeningAPI
      .getRankedByVacancy(vid)
      .then((res) => {
        if (requestIdRef.current === reqId) setData(res.data?.data);
      })
      .catch((err) => {
        if (requestIdRef.current === reqId) {
          setError(err.response?.data?.message || 'Failed to load AI screening rankings.');
        }
      })
      .finally(() => {
        if (requestIdRef.current === reqId) setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (selectedVacancy) loadRanked(selectedVacancy);
    return () => {
      requestIdRef.current += 1;
    };
  }, [selectedVacancy, loadRanked]);

  const handleBatchScreen = async () => {
    if (!selectedVacancy) return;
    setBatchRunning(true);
    try {
      await screeningAPI.batchScreen(selectedVacancy);
      showToast('Batch AI CV screening completed');
      loadRanked(selectedVacancy);
    } catch (err) {
      showToast(err.response?.data?.message || 'Batch screening failed', 'error');
    } finally {
      setBatchRunning(false);
    }
  };

  const handleRescreen = async (appId) => {
    setRescreeningId(appId);
    try {
      await screeningAPI.rescreen(appId);
      showToast('Candidate re-screened');
      loadRanked(selectedVacancy);
    } catch (err) {
      showToast(err.response?.data?.message || 'Re-screen failed', 'error');
    } finally {
      setRescreeningId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI CV Screening & Ranking"
        subtitle="FR04: Anonymised, bias-checked, prompt-injection-guarded skill matching. Human HR controls all shortlisting."
        actions={
          <button onClick={handleBatchScreen} disabled={batchRunning || !selectedVacancy} className="btn-primary">
            <Sparkles className="h-4 w-4" /> {batchRunning ? 'Screening...' : 'Run Batch Re-Screen'}
          </button>
        }
      />

      <ErrorAlert message={error} />

      <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <label htmlFor="screening-vacancy-select" className="text-sm font-semibold text-[#171717]">Select Vacancy:</label>
          <select id="screening-vacancy-select" className="input-field w-full sm:w-72" value={selectedVacancy} onChange={(e) => setSelectedVacancy(e.target.value)}>
            {vacancies.map((v) => (
              <option key={v._id} value={v._id}>
                {v.title} ({v.department})
              </option>
            ))}
          </select>
        </div>
        <span className="rounded-full bg-[#F4F4F4] px-3 py-1 text-xs font-semibold text-[#171717]">
          AI Engine:{' '}
          {!data
            ? '—'
            : data.aiMode === 'gemini'
              ? 'Gemini AI'
              : data.aiMode === 'openai'
                ? 'OpenAI API'
                : 'Development Mock (Rule-Based)'}
        </span>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading AI ranking..." />
      ) : !data?.rankedCandidates?.length ? (
        <EmptyState title="No applicants for this vacancy yet" />
      ) : (
        <div className="space-y-4">
          {data.rankedCandidates.map((c, index) => (
            <div key={c._id} className="card card-3d-hover p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#171717] text-xs font-bold text-white">
                      #{index + 1}
                    </span>
                    <h3 className="text-base font-bold text-[#171717]">{c.candidateName}</h3>
                    <StatusBadge status={c.status} />
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${getScoreBadgeClass(c.aiScore ?? 0)}`}>
                      Score: {c.aiScore ?? 0}%
                    </span>
                    {c.isMock && (
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">Mock Mode</span>
                    )}
                  </div>

                  <div className="mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-[#F4F4F4]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        c.aiScore >= 75 ? 'bg-[#059669]' : c.aiScore >= 50 ? 'bg-[#E91D27]' : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, c.aiScore || 0))}%` }}
                    />
                  </div>

                  <p className="mt-2.5 text-sm text-[#171717]">{c.aiExplanation}</p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(c.matchedRequiredSkills || []).map((s) => (
                      <span key={s} className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-[#059669]">
                        ✓ {s}
                      </span>
                    ))}
                    {(c.matchedPreferredSkills || []).map((s) => (
                      <span key={`pref-${s}`} className="rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
                        + Preferred: {s}
                      </span>
                    ))}
                    {(c.missingRequiredSkills || []).map((s) => (
                      <span key={s} className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                        Missing: {s}
                      </span>
                    ))}
                  </div>

                  {c.suspiciousFlag && (
                    <div className="mt-3 flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      <ShieldAlert className="h-4 w-4" />
                      Flagged: {c.promptInjectionDetected ? 'Prompt injection detected! ' : ''}
                      {(c.biasFlags || []).join(' • ')}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={batchRunning || rescreeningId === c._id}
                  onClick={() => handleRescreen(c._id)}
                  className="btn-secondary"
                >
                  <RefreshCw className={`h-4 w-4 ${rescreeningId === c._id ? 'animate-spin' : ''}`} />
                  {rescreeningId === c._id ? 'Re-Screening...' : 'Re-Screen'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AIScreeningPage;
