// PB01: Vacancy creation feature + AI Vacancy Generation from Department Lead Briefs
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Sparkles,
  RefreshCw,
  User,
  Calendar,
  FileText,
  CheckCircle2,
  Inbox,
  Wand2,
  MapPin,
  Briefcase,
  Clock,
  DollarSign
} from 'lucide-react';
import { vacancyAPI, vacancyRequestAPI } from '../../services/api';
import { DEPARTMENT_SUGGESTIONS } from '../../utils/constants';
import { useToast } from '../../hooks/useToast';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import VacancyForm from '../../components/forms/VacancyForm';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';
import { formatDate } from '../../utils/formatters';

const getAIEngineLabel = (meta) => {
  if (!meta) return '';
  if (
    meta.isMock ||
    meta.aiMode === 'development-mock' ||
    meta.aiMode === 'mock' ||
    meta.aiMode === 'rule-based'
  ) {
    return 'Development Mock';
  }
  if (meta.aiMode === 'gemini') return 'Gemini AI';
  if (meta.aiMode === 'openai') return 'OpenAI API';
  return meta.aiMode ? String(meta.aiMode) : 'Development Mock';
};

const draftToFormValues = (draft, fallbackRequest = null) => {
  const reqSalary =
    typeof fallbackRequest?.salaryRange === 'string' ? fallbackRequest.salaryRange.trim() : '';
  const hasExplicitReqSalary = reqSalary !== '' && reqSalary.toLowerCase() !== 'competitive';
  const hasExplicitReqExp =
    fallbackRequest?.experienceYears !== undefined &&
    fallbackRequest?.experienceYears !== null &&
    Number(fallbackRequest.experienceYears) > 0;

  return {
    title: draft?.title || fallbackRequest?.roleTitle || '',
    department: fallbackRequest?.department || draft?.department || '',
    location: fallbackRequest?.location || draft?.location || 'Colombo / Hybrid',
    employmentType: fallbackRequest?.employmentType || draft?.employmentType || 'Full-Time',
    salaryRange: hasExplicitReqSalary
      ? reqSalary
      : draft?.salaryRange || fallbackRequest?.salaryRange || 'Competitive',
    experienceYears: hasExplicitReqExp
      ? Number(fallbackRequest.experienceYears)
      : draft?.experienceYears ?? fallbackRequest?.experienceYears ?? 0,
    description: draft?.description || '',
    responsibilities: draft?.responsibilities || '',
    requiredSkills: Array.isArray(draft?.requiredSkills) ? draft.requiredSkills : [],
    preferredSkills: Array.isArray(draft?.preferredSkills) ? draft.preferredSkills : []
  };
};

const CreateVacancyPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const requestId = searchParams.get('requestId');

  // Linked Department Lead request state
  const [linkedRequest, setLinkedRequest] = useState(null);
  const [loadingRequest, setLoadingRequest] = useState(Boolean(requestId));
  const [generatingAI, setGeneratingAI] = useState(false);
  const [aiMeta, setAiMeta] = useState(null);

  // Ad-hoc AI generator state (when no requestId)
  const [pendingRequests, setPendingRequests] = useState([]);
  const [selectedRequestId, setSelectedRequestId] = useState('');
  const [adhocRoleTitle, setAdhocRoleTitle] = useState('');
  const [adhocDepartment, setAdhocDepartment] = useState('');
  const [adhocDescription, setAdhocDescription] = useState('');
  const [adhocError, setAdhocError] = useState('');

  // Editable VacancyForm state
  const [formValues, setFormValues] = useState({});
  const [formVersion, setFormVersion] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const applyDraft = useCallback((draft, reqContext = null) => {
    setFormValues(draftToFormValues(draft, reqContext));
    setFormVersion((v) => v + 1);
    setAiMeta({
      aiMode: draft?.aiMode,
      isMock: Boolean(draft?.isMock)
    });
  }, []);

  const triggerRequestGeneration = useCallback(
    async (reqObj, { silentToast = false } = {}) => {
      setGeneratingAI(true);
      setError('');
      try {
        const res = await vacancyRequestAPI.generate(reqObj._id);
        const payload = res.data?.data;
        const updatedReq = payload?.request || reqObj;
        const draft = payload?.draft || updatedReq?.aiDraft || payload;
        setLinkedRequest(updatedReq);
        applyDraft(draft, updatedReq);
        if (!silentToast) {
          showToast('AI vacancy draft generated! Review and edit any field below.');
        }
      } catch (err) {
        const msg = err.response?.data?.message || 'Failed to generate AI vacancy draft.';
        setError(msg);
        setFormValues(draftToFormValues(null, reqObj));
        setFormVersion((v) => v + 1);
      } finally {
        setGeneratingAI(false);
      }
    },
    [applyDraft, showToast]
  );

  // Load linked request when ?requestId= is present
  useEffect(() => {
    if (!requestId) {
      setLinkedRequest(null);
      setLoadingRequest(false);
      return;
    }

    let cancelled = false;
    setLoadingRequest(true);
    setError('');
    setAiMeta(null);

    vacancyRequestAPI
      .getById(requestId)
      .then(async (res) => {
        if (cancelled) return;
        const reqObj = res.data?.data;
        if (!reqObj) {
          setError('Department hiring request not found.');
          setLoadingRequest(false);
          return;
        }
        setLinkedRequest(reqObj);
        setLoadingRequest(false);

        if (reqObj.status === 'VacancyCreated') {
          if (reqObj.aiDraft) {
            applyDraft(reqObj.aiDraft, reqObj);
          } else {
            setFormValues(draftToFormValues(null, reqObj));
            setFormVersion((v) => v + 1);
          }
          return;
        }

        if (reqObj.aiDraft && (reqObj.aiDraft.description || reqObj.aiDraft.responsibilities)) {
          applyDraft(reqObj.aiDraft, reqObj);
          return;
        }

        // Automatically generate AI draft when none exists yet
        setGeneratingAI(true);
        try {
          const genRes = await vacancyRequestAPI.generate(reqObj._id);
          if (cancelled) return;
          const payload = genRes.data?.data;
          const updatedReq = payload?.request || reqObj;
          const draft = payload?.draft || updatedReq?.aiDraft || payload;
          setLinkedRequest(updatedReq);
          applyDraft(draft, updatedReq);
        } catch (genErr) {
          if (cancelled) return;
          setError(genErr.response?.data?.message || 'AI generation failed. You can retry or complete the form manually.');
          setFormValues(draftToFormValues(null, reqObj));
          setFormVersion((v) => v + 1);
        } finally {
          if (!cancelled) setGeneratingAI(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Failed to load department hiring request.');
          setLoadingRequest(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestId, applyDraft]);

  // Load pending requests dropdown when NOT linked to a requestId
  useEffect(() => {
    if (requestId) return;
    let cancelled = false;
    vacancyRequestAPI
      .list()
      .then((res) => {
        if (cancelled) return;
        const list = (res.data?.data || []).filter((r) => r.status !== 'VacancyCreated');
        setPendingRequests(list);
      })
      .catch(() => {
        // Non-blocking for manual vacancy creation
      });
    return () => {
      cancelled = true;
    };
  }, [requestId]);

  const handleLoadSelectedRequest = () => {
    if (!selectedRequestId) return;
    setSearchParams({ requestId: selectedRequestId });
  };

  const handleAdhocGenerate = async () => {
    setAdhocError('');
    setError('');
    if (!adhocDepartment.trim()) {
      setAdhocError('Please select or enter a department before generating with AI.');
      return;
    }
    if (adhocDescription.trim().length < 10) {
      setAdhocError('Please enter a requirement description of at least 10 characters.');
      return;
    }

    setGeneratingAI(true);
    try {
      const res = await vacancyAPI.generateWithAI({
        roleTitle: adhocRoleTitle.trim(),
        department: adhocDepartment.trim(),
        requirementDescription: adhocDescription.trim()
      });
      const draft = res.data?.data?.draft || res.data?.data;
      applyDraft(
        {
          ...draft,
          department: adhocDepartment.trim()
        },
        null
      );
      showToast('AI vacancy draft generated! Review and edit any field below.');
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to generate vacancy draft with AI.';
      setAdhocError(msg);
      showToast(msg, 'error');
    } finally {
      setGeneratingAI(false);
    }
  };

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    setError('');
    try {
      const finalPayload = {
        ...payload,
        ...(linkedRequest
          ? {
              department: linkedRequest.department,
              requestId: linkedRequest._id,
              aiGenerated: true
            }
          : aiMeta
            ? { aiGenerated: true }
            : {})
      };
      await vacancyAPI.create(finalPayload);
      showToast('Vacancy submitted for Department Lead approval!');
      navigate('/hr/vacancies/approval');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create vacancy.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingRequest) {
    return <LoadingSpinner label="Loading Department Lead requirement brief..." />;
  }

  const alreadyConverted = linkedRequest?.status === 'VacancyCreated';
  const engineLabel = getAIEngineLabel(aiMeta);

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/hr/requests"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#171717] transition hover:text-[#E91D27]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Dept. Requests
        </Link>

        {engineLabel && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E4] bg-white px-3.5 py-1 text-xs font-semibold text-[#171717]">
            <Sparkles className="h-3.5 w-3.5 text-[#E91D27]" />
            AI Engine: <span className="font-bold">{engineLabel}</span>
          </span>
        )}
      </div>

      <PageHeader
        title={linkedRequest ? 'Review AI-Drafted Vacancy' : 'Create New Vacancy'}
        subtitle={
          linkedRequest
            ? `Verify the AI-generated vacancy against the ${linkedRequest.department} Department Lead's brief, edit any fields, and submit for approval.`
            : 'Use AI to draft a vacancy from a Department Lead brief or define role skills and responsibilities manually.'
        }
      />

      <ErrorAlert message={error} />

      {/* MODE A: Linked Department Request Reference Panel */}
      {linkedRequest && (
        <div className="card space-y-4 border-[#E91D27]/25 bg-gradient-to-br from-[#FFF8F8] via-white to-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E4E4] pb-4">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E91D27]/25 bg-[#E91D27]/[0.08] px-3 py-0.5 text-xs font-bold text-[#E91D27]">
                  <Building2 className="h-3.5 w-3.5" /> {linkedRequest.department}
                </span>
                <StatusBadge status={linkedRequest.status} />
                <span className="text-xs font-semibold uppercase tracking-wider text-[#747474]">
                  Department Lead Requirement Brief
                </span>
              </div>
              <h2 className="text-lg font-bold text-[#000000] break-words">{linkedRequest.roleTitle}</h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#747474]">
                {linkedRequest.requestedBy && (
                  <span className="inline-flex items-center gap-1 text-[#171717]">
                    <User className="h-3.5 w-3.5 text-[#E91D27]" />
                    <span className="font-semibold">{linkedRequest.requestedBy.name}</span>
                    {linkedRequest.requestedBy.email ? ` (${linkedRequest.requestedBy.email})` : ''}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#747474]" /> Submitted {formatDate(linkedRequest.createdAt)}
                </span>
              </div>
            </div>

            {!alreadyConverted && (
              <button
                type="button"
                disabled={generatingAI || submitting}
                onClick={() => triggerRequestGeneration(linkedRequest)}
                className="btn-secondary shrink-0 px-3.5 py-2 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${generatingAI ? 'animate-spin' : ''}`} />
                {generatingAI ? 'Regenerating...' : 'Regenerate with AI'}
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E4E4E4] bg-white px-3.5 py-2.5">
              <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#747474]">
                <MapPin className="h-3 w-3 text-[#E91D27]" /> Location
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#171717]">
                {linkedRequest.location || 'Colombo / Hybrid'}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E4E4] bg-white px-3.5 py-2.5">
              <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#747474]">
                <Briefcase className="h-3 w-3 text-[#E91D27]" /> Employment Type
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#171717]">
                {linkedRequest.employmentType || 'Full-Time'}
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E4E4] bg-white px-3.5 py-2.5">
              <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#747474]">
                <Clock className="h-3 w-3 text-[#E91D27]" /> Min Experience
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#171717]">
                {linkedRequest.experienceYears ?? 0}+ yrs
              </p>
            </div>
            <div className="rounded-xl border border-[#E91D27]/25 bg-[#FFF5F5] px-3.5 py-2.5">
              <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#E91D27]">
                <DollarSign className="h-3 w-3 text-[#E91D27]" /> Salary Range
              </p>
              <p className="mt-0.5 text-sm font-bold text-[#171717]">
                {linkedRequest.salaryRange || 'Competitive'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E4E4] bg-white p-4">
            <p className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#171717]">
              <FileText className="h-3.5 w-3.5 text-[#E91D27]" /> Original Requirement Description
            </p>
            <p className="whitespace-pre-line break-words text-sm leading-relaxed text-[#171717]">
              {linkedRequest.requirementDescription}
            </p>
          </div>

          {alreadyConverted && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <span className="font-medium">
                  A vacancy has already been created from this hiring request
                  {linkedRequest.vacancyId?.title ? ` ("${linkedRequest.vacancyId.title}")` : ''}.
                </span>
              </div>
              <Link to="/hr/vacancies/approval" className="btn-secondary px-3.5 py-1.5 text-xs">
                View Approval Queue
              </Link>
            </div>
          )}
        </div>
      )}

      {/* MODE B: Ad-Hoc AI Vacancy Generator (when no ?requestId=) */}
      {!requestId && (
        <div className="card space-y-5 border-[#E91D27]/20 bg-gradient-to-br from-[#FFF9F9] via-white to-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E4E4] pb-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E91D27]/10 text-[#E91D27]">
                <Wand2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#000000]">AI Vacancy Generator</h2>
                <p className="text-xs text-[#747474]">
                  Load a pending Department Lead request or paste a hiring brief below to auto-fill the vacancy form.
                </p>
              </div>
            </div>
            {engineLabel && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E4] bg-white px-3 py-1 text-xs font-semibold text-[#171717]">
                <Sparkles className="h-3.5 w-3.5 text-[#E91D27]" /> {engineLabel}
              </span>
            )}
          </div>

          {/* Option 1: Pick a Pending Department Request */}
          {pendingRequests.length > 0 && (
            <div className="rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] p-4">
              <label
                htmlFor="load-dept-request-select"
                className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#171717]"
              >
                <Inbox className="h-3.5 w-3.5 text-[#E91D27]" /> Load &amp; Generate from Dept. Request
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <select
                  id="load-dept-request-select"
                  className="input-field flex-1 bg-white"
                  value={selectedRequestId}
                  onChange={(e) => setSelectedRequestId(e.target.value)}
                >
                  <option value="">Select a pending department hiring request...</option>
                  {pendingRequests.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.roleTitle} — {r.department} ({r.status})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedRequestId}
                  onClick={handleLoadSelectedRequest}
                  className="btn-secondary shrink-0"
                >
                  <Sparkles className="h-4 w-4" /> Load &amp; Generate
                </button>
              </div>
            </div>
          )}

          {/* Option 2: Paste Requirement Brief directly */}
          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#747474]">
              Or Paste a Department Lead Requirement Description
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="adhoc-role-title" className="mb-1.5 block text-xs font-semibold text-[#171717]">
                  Role Title (Optional)
                </label>
                <input
                  id="adhoc-role-title"
                  type="text"
                  className="input-field"
                  placeholder="e.g., Senior DevOps Engineer"
                  value={adhocRoleTitle}
                  onChange={(e) => setAdhocRoleTitle(e.target.value)}
                  disabled={generatingAI}
                />
              </div>

              <div>
                <label htmlFor="adhoc-department" className="mb-1.5 block text-xs font-semibold text-[#171717]">
                  Department *
                </label>
                <select
                  id="adhoc-department"
                  className="input-field"
                  value={adhocDepartment}
                  onChange={(e) => {
                    setAdhocDepartment(e.target.value);
                    if (adhocError) setAdhocError('');
                  }}
                  disabled={generatingAI}
                >
                  <option value="">Select a department...</option>
                  {DEPARTMENT_SUGGESTIONS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="adhoc-requirement-description" className="mb-1.5 block text-xs font-semibold text-[#171717]">
                Requirement Description *
              </label>
              <textarea
                id="adhoc-requirement-description"
                rows={3}
                className="input-field"
                placeholder="Paste the hiring criteria, responsibilities, required skills, and preferred skills..."
                value={adhocDescription}
                onChange={(e) => {
                  setAdhocDescription(e.target.value);
                  if (adhocError) setAdhocError('');
                }}
                disabled={generatingAI}
              />
            </div>

            {adhocError && <p className="text-xs font-semibold text-[#E91D27]">{adhocError}</p>}

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={generatingAI}
                onClick={handleAdhocGenerate}
                className="btn-primary"
              >
                <Sparkles className={`h-4 w-4 ${generatingAI ? 'animate-pulse' : ''}`} />
                {generatingAI ? 'Generating with AI...' : 'Generate with AI'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Smooth AI Generation Loading Banner */}
      {generatingAI && (
        <div
          role="status"
          className="card flex items-center gap-3 border-[#E91D27]/30 bg-[#FFF5F5] p-5 text-sm font-semibold text-[#171717]"
        >
          <Sparkles className="h-5 w-5 shrink-0 animate-pulse text-[#E91D27]" />
          <span>AI is drafting job description, required skills &amp; preferred skills...</span>
        </div>
      )}

      {/* Editable Vacancy Form */}
      {!alreadyConverted && (
        <VacancyForm
          initialValues={formValues}
          initialValuesKey={formVersion}
          onSubmit={handleSubmit}
          submitting={submitting}
          disabled={generatingAI}
          lockDepartment={Boolean(linkedRequest)}
          departmentLockNote="Department is locked to the originating Department Lead hiring request."
          submitLabel="Submit Vacancy for Approval"
        />
      )}
    </div>
  );
};

export default CreateVacancyPage;
