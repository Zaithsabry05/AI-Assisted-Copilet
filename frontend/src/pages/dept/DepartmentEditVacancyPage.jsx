import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Building2 } from 'lucide-react';
import { vacancyAPI } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import PageHeader from '../../components/common/PageHeader';
import VacancyForm from '../../components/forms/VacancyForm';
import StatusBadge from '../../components/common/StatusBadge';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';

const DepartmentEditVacancyPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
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
        if (!cancelled) setError(err.response?.data?.message || 'Unable to load department vacancy.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleSubmit = async (payload) => {
    if (!vacancy) return;
    setSubmitting(true);
    setError('');
    try {
      await vacancyAPI.update(id, {
        ...payload,
        department: vacancy.department
      });
      showToast('Department role updated successfully.');
      navigate('/dept/vacancies');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update department vacancy.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading department vacancy..." />;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dept/vacancies"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#171717] transition hover:text-[#E91D27]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Department Roles
        </Link>
        {user?.department && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E91D27]/25 bg-[#E91D27]/[0.07] px-3.5 py-1 text-xs font-bold text-[#E91D27]">
            <Building2 className="h-3.5 w-3.5" /> {user.department} Department
          </span>
        )}
      </div>

      <PageHeader
        title="Edit Department Role"
        subtitle={vacancy ? `Updating "${vacancy.title}" in ${vacancy.department}` : 'Modify role specifications'}
        actions={vacancy?.status ? <StatusBadge status={vacancy.status} /> : null}
      />

      <ErrorAlert message={error} />

      {vacancy?.status === 'Closed' ? (
        <ErrorAlert message="Closed vacancies cannot be edited." />
      ) : (
        vacancy && (
          <VacancyForm
            initialValues={vacancy}
            onSubmit={handleSubmit}
            submitting={submitting}
            submitLabel="Save Role Changes"
            lockDepartment
          />
        )
      )}
    </div>
  );
};

export default DepartmentEditVacancyPage;
