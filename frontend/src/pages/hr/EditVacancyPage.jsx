// PB01: Vacancy creation feature
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { vacancyAPI } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import VacancyForm from '../../components/forms/VacancyForm';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';

const EditVacancyPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [vacancy, setVacancy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    vacancyAPI
      .getById(id)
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
  }, [id]);

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    setError('');
    try {
      await vacancyAPI.update(id, payload);
      showToast('Vacancy updated successfully!');
      navigate('/hr/vacancies');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update vacancy.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAndResubmit = async (payload) => {
    setSubmitting(true);
    setError('');
    try {
      await vacancyAPI.update(id, { ...payload, resubmit: true });
      showToast('Vacancy updated and resubmitted for Department Lead approval!');
      navigate('/hr/vacancies/approval');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update and resubmit vacancy.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  const isRejected = vacancy?.status === 'Rejected';

  return (
    <div className="max-w-4xl space-y-6">
      <Link
        to="/hr/vacancies"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#171717] transition hover:text-[#E91D27]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Vacancy Management
      </Link>

      <PageHeader
        title="Edit Vacancy"
        subtitle={`Updating requisition: ${vacancy?.title || ''}`}
        actions={vacancy?.status ? <StatusBadge status={vacancy.status} /> : null}
      />

      {isRejected && vacancy?.approvalComments && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-300 bg-rose-50 p-5 text-[#680D11]"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#E91D27]" />
            <div className="space-y-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#E91D27]">
                Department Lead Rejection Feedback
                {vacancy.approvedBy?.name ? ` — ${vacancy.approvedBy.name}` : ''}
              </h2>
              <p className="text-sm font-medium text-[#680D11]">{vacancy.approvalComments}</p>
              <p className="text-xs text-[#680D11]/80">
                Address the feedback above and click &ldquo;Save &amp; Resubmit for Approval&rdquo; to send this requisition back to the {vacancy.department} Department Lead.
              </p>
            </div>
          </div>
        </div>
      )}

      <ErrorAlert message={error} />

      {vacancy?.status === 'Closed' ? (
        <ErrorAlert message="Closed vacancies cannot be edited." />
      ) : (
        vacancy && (
          <VacancyForm
            initialValues={vacancy}
            onSubmit={handleSubmit}
            submitting={submitting}
            submitLabel="Update Vacancy"
            secondaryAction={
              isRejected
                ? {
                    label: 'Save & Resubmit for Approval',
                    submittingLabel: 'Saving & Resubmitting...',
                    onSubmit: handleSaveAndResubmit
                  }
                : null
            }
          />
        )
      )}
    </div>
  );
};

export default EditVacancyPage;
