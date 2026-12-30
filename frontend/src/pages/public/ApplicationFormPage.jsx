// Sprint 1: CV upload requires a logged-in candidate account (no upload before login)
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, Upload, ShieldCheck } from 'lucide-react';
import { applicationAPI, vacancyAPI } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { ROLE_DASHBOARD_MAP, ROLE_LABELS } from '../../utils/constants';
import ErrorAlert from '../../components/common/ErrorAlert';
import LoadingSpinner from '../../components/common/LoadingSpinner';

const ApplicationFormPage = () => {
  const { vacancyId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [vacancy, setVacancy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm({
    defaultValues: {
      candidateName: user?.name || '',
      candidateEmail: user?.email || '',
      phone: user?.phone || '',
      coverLetter: ''
    }
  });

  useEffect(() => {
    if (user) {
      reset((prev) => ({
        ...prev,
        candidateName: prev.candidateName || user.name || '',
        candidateEmail: prev.candidateEmail || user.email || '',
        phone: prev.phone || user.phone || ''
      }));
    }
  }, [user, reset]);

  // Require login before a candidate can access the CV upload form
  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location }, replace: true });
    }
  }, [authLoading, isAuthenticated, navigate, location]);

  useEffect(() => {
    if (authLoading || !isAuthenticated || user?.role !== 'Candidate') return;
    let cancelled = false;
    setLoading(true);
    setError('');
    vacancyAPI
      .getById(vacancyId)
      .then((res) => {
        if (!cancelled) setVacancy(res.data?.data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || 'Unable to load vacancy.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [vacancyId, authLoading, isAuthenticated, user?.role]);

  if (authLoading) {
    return <LoadingSpinner label="Verifying session..." />;
  }

  if (isAuthenticated && user?.role !== 'Candidate') {
    const portalLabel =
      user?.role === 'DepartmentLead'
        ? 'Open Department Portal'
        : user?.role === 'Admin'
          ? 'Open Admin Portal'
          : 'Manage in HR Portal';

    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="card p-10">
          <ShieldCheck className="mx-auto h-12 w-12 text-[#E91D27]" />
          <h2 className="mt-6 text-2xl font-bold text-[#000000]">Candidate account required to apply</h2>
          <p className="mt-3 text-sm text-[#747474]">
            You are signed in as{' '}
            <span className="font-semibold text-[#171717]">{ROLE_LABELS[user?.role] || user?.role}</span>. Only Candidate accounts can submit job applications and upload CVs.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to={ROLE_DASHBOARD_MAP[user?.role] || '/login'} className="btn-primary px-8 py-3">
              {portalLabel}
            </Link>
            <Link to="/careers" className="btn-secondary px-8 py-3">
              Back to Careers
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6 text-center">
        <div className="card p-10">
          <ShieldCheck className="mx-auto h-12 w-12 text-[#E91D27]" />
          <h2 className="mt-6 text-2xl font-bold text-[#000000]">Account required to apply</h2>
          <p className="mt-3 text-sm text-[#747474]">
            You must sign in or create a candidate account before you can upload a CV and apply for this position.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/login"
              state={{ from: location }}
              className="btn-primary px-8 py-3"
            >
              Sign In
            </Link>
            <Link to="/register" className="btn-secondary px-8 py-3">
              Create Candidate Account
            </Link>
          </div>
          <p className="mt-6 text-xs text-[#747474]">
            Already have an account? Sign in. New to Surge Global? Create an account to track your applications.
          </p>
        </div>
      </div>
    );
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx'].includes(ext)) {
      setError('Unsupported file format. Please upload a PDF or DOCX file.');
      setSelectedFile(null);
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('File size exceeds the 5MB limit. Please upload a smaller CV.');
      setSelectedFile(null);
      e.target.value = '';
      return;
    }
    setError('');
    setSelectedFile(file);
  };

  const onSubmit = async (values) => {
    setError('');
    if (!selectedFile) {
      setError('Please upload your CV in PDF or DOCX format (max 5MB).');
      return;
    }

    const formData = new FormData();
    formData.append('vacancyId', vacancyId);
    formData.append('candidateName', values.candidateName);
    formData.append('candidateEmail', values.candidateEmail);
    formData.append('phone', values.phone || '');
    formData.append('coverLetter', values.coverLetter || '');
    formData.append('cv', selectedFile);

    setSubmitting(true);
    try {
      const res = await applicationAPI.submit(formData);
      showToast('Application submitted successfully!');
      navigate('/application-confirmation', { state: { application: res.data?.data, vacancy } });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Preparing application form..." />;

  if (!vacancy) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <ErrorAlert message={error || 'Vacancy not found or unavailable.'} />
        <Link to="/careers" className="btn-secondary mt-4">
          <ArrowLeft className="h-4 w-4" /> Back to Open Roles
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link to={`/careers/${vacancyId}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#171717] transition-colors hover:text-[#E91D27]">
        <ArrowLeft className="h-4 w-4" /> Back to Job Details
      </Link>

      <div className="card p-8">
        <h1 className="text-2xl font-bold text-[#000000]">Apply for {vacancy?.title || 'Position'}</h1>
        <p className="mt-1 text-sm text-[#747474]">{vacancy?.department} • {vacancy?.location}</p>

        <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#E91D27]/20 bg-[#E91D27]/[0.04] p-4 text-xs text-[#171717]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#E91D27]" />
          <span>
            Your CV is securely stored and never exposed publicly. Personal identifiers are redacted during AI-assisted skill screening, and all hiring decisions are made by human reviewers.
          </span>
        </div>

        <div className="mt-5">
          <ErrorAlert message={error} />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="apply-candidate-name" className="mb-1.5 block text-sm font-semibold text-[#171717]">Full Name *</label>
              <input id="apply-candidate-name" className="input-field" {...register('candidateName', { required: 'Full name is required' })} />
              {errors.candidateName && <p className="mt-1 text-xs text-[#E91D27]">{errors.candidateName.message}</p>}
            </div>

            <div>
              <label htmlFor="apply-candidate-email" className="mb-1.5 block text-sm font-semibold text-[#171717]">Email Address *</label>
              <input
                id="apply-candidate-email"
                type="email"
                className="input-field"
                {...register('candidateEmail', { required: 'Valid email is required' })}
              />
              {errors.candidateEmail && <p className="mt-1 text-xs text-[#E91D27]">{errors.candidateEmail.message}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="apply-phone" className="mb-1.5 block text-sm font-semibold text-[#171717]">Phone Number</label>
            <input id="apply-phone" className="input-field" placeholder="+94 77 123 4567" {...register('phone')} />
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-semibold text-[#171717]">Upload CV (PDF or DOCX, max 5MB) *</span>
            <label htmlFor="apply-cv-upload" className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E4E4E4] bg-[#FAFAFA] px-6 py-8 text-center transition-all duration-300 hover:border-[#E91D27] hover:bg-[#E91D27]/[0.03]">
              <Upload className="h-7 w-7 text-[#E91D27]" />
              <span className="mt-2 text-sm font-semibold text-[#000000]">
                {selectedFile ? selectedFile.name : 'Click to select PDF or DOCX file'}
              </span>
              <span className="mt-1 text-xs text-[#747474]">Accepted formats: .pdf, .docx</span>
              <input
                id="apply-cv-upload"
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>
          </div>

          <div>
            <label htmlFor="apply-cover-letter" className="mb-1.5 block text-sm font-semibold text-[#171717]">Cover Note (Optional)</label>
            <textarea id="apply-cover-letter" rows={4} className="input-field" placeholder="Briefly highlight why you are a great fit..." {...register('coverLetter')} />
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3 text-base">
            {submitting ? 'Submitting & Screening CV...' : 'Submit Application'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ApplicationFormPage;
