import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { Lock } from 'lucide-react';
import { DEPARTMENT_SUGGESTIONS } from '../../utils/constants';

const mapInitialValues = (values = {}) => ({
  title: values.title || '',
  department: values.department || '',
  location: values.location || 'Colombo / Hybrid',
  employmentType: values.employmentType || 'Full-Time',
  salaryRange: values.salaryRange || 'Competitive',
  experienceYears: values.experienceYears ?? 2,
  description: values.description || '',
  responsibilities: values.responsibilities || '',
  requiredSkills: Array.isArray(values.requiredSkills)
    ? values.requiredSkills.join(', ')
    : values.requiredSkills || '',
  preferredSkills: Array.isArray(values.preferredSkills)
    ? values.preferredSkills.join(', ')
    : values.preferredSkills || ''
});

const VacancyForm = ({
  initialValues = {},
  initialValuesKey,
  onSubmit,
  submitting = false,
  disabled = false,
  submitLabel = 'Save Vacancy',
  lockDepartment = false,
  departmentLockNote = 'Department is locked to your assigned department and cannot be changed.',
  secondaryAction = null
}) => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm({
    defaultValues: mapInitialValues(initialValues)
  });

  const lastResetKeyRef = useRef(initialValuesKey);

  useEffect(() => {
    if (initialValuesKey === undefined) return;
    if (lastResetKeyRef.current !== initialValuesKey) {
      lastResetKeyRef.current = initialValuesKey;
      reset(mapInitialValues(initialValues));
    }
  }, [initialValuesKey, initialValues, reset]);

  const buildPayload = (values) => ({
    ...values,
    title: String(values.title || '').trim(),
    department: String(lockDepartment ? initialValues.department || values.department : values.department || '').trim(),
    location: String(values.location || 'Colombo / Hybrid').trim(),
    salaryRange: String(values.salaryRange || 'Competitive').trim(),
    description: String(values.description || '').trim(),
    responsibilities: String(values.responsibilities || '').trim(),
    experienceYears: Math.max(0, Number(values.experienceYears) || 0),
    requiredSkills: String(values.requiredSkills || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    preferredSkills: String(values.preferredSkills || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  });

  const handleFormSubmit = (values) => {
    onSubmit(buildPayload(values));
  };

  const handleSecondaryClick = handleSubmit((values) => {
    if (secondaryAction?.onSubmit) {
      secondaryAction.onSubmit(buildPayload(values));
    }
  });

  const departmentOptions = Array.from(
    new Set([
      ...(initialValues.department && String(initialValues.department).trim()
        ? [String(initialValues.department).trim()]
        : []),
      ...DEPARTMENT_SUGGESTIONS
    ])
  );

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="card space-y-5 p-6">
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <label htmlFor="vacancy-title" className="mb-1.5 block text-sm font-semibold text-[#171717]">Job Title *</label>
          <input
            id="vacancy-title"
            className="input-field"
            placeholder="e.g., Senior Full Stack Engineer"
            disabled={disabled}
            {...register('title', {
              required: 'Job title is required',
              validate: (v) => v.trim().length > 0 || 'Job title is required'
            })}
          />
          {errors.title && <p className="mt-1 text-xs text-[#E91D27]">{errors.title.message}</p>}
        </div>

        <div>
          <label htmlFor="vacancy-department" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[#171717]">
            Department *
            {lockDepartment && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F4] px-2 py-0.5 text-[10px] font-semibold text-[#747474]">
                <Lock className="h-3 w-3" /> Locked
              </span>
            )}
          </label>
          {lockDepartment ? (
            <input
              id="vacancy-department"
              readOnly
              disabled
              className="input-field cursor-not-allowed bg-[#F2F2F2] text-[#747474]"
              {...register('department')}
            />
          ) : (
            <select
              id="vacancy-department"
              disabled={disabled}
              className="input-field"
              {...register('department', {
                required: 'Department is required',
                validate: (v) => String(v || '').trim().length > 0 || 'Department is required'
              })}
            >
              <option value="">Select a department...</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          )}
          {lockDepartment && (
            <p className="mt-1 text-xs text-[#747474]">
              {departmentLockNote}
            </p>
          )}
          {errors.department && <p className="mt-1 text-xs text-[#E91D27]">{errors.department.message}</p>}
        </div>

        <div>
          <label htmlFor="vacancy-location" className="mb-1.5 block text-sm font-semibold text-[#171717]">Location</label>
          <input id="vacancy-location" className="input-field" disabled={disabled} {...register('location')} />
        </div>

        <div>
          <label htmlFor="vacancy-employment-type" className="mb-1.5 block text-sm font-semibold text-[#171717]">Employment Type</label>
          <select id="vacancy-employment-type" className="input-field" disabled={disabled} {...register('employmentType')}>
            <option value="Full-Time">Full-Time</option>
            <option value="Part-Time">Part-Time</option>
            <option value="Contract">Contract</option>
            <option value="Internship">Internship</option>
          </select>
        </div>

        <div>
          <label htmlFor="vacancy-salary-range" className="mb-1.5 block text-sm font-semibold text-[#171717]">Salary Range</label>
          <input
            id="vacancy-salary-range"
            className="input-field"
            placeholder="e.g., $3,000 - $4,500 / month"
            disabled={disabled}
            {...register('salaryRange')}
          />
        </div>

        <div>
          <label htmlFor="vacancy-experience-years" className="mb-1.5 block text-sm font-semibold text-[#171717]">Minimum Experience (Years)</label>
          <input
            id="vacancy-experience-years"
            type="number"
            min="0"
            max="40"
            className="input-field"
            disabled={disabled}
            {...register('experienceYears', {
              min: { value: 0, message: 'Experience must be 0 or greater' }
            })}
          />
          {errors.experienceYears && <p className="mt-1 text-xs text-[#E91D27]">{errors.experienceYears.message}</p>}
        </div>
      </div>

      <div>
        <label htmlFor="vacancy-description" className="mb-1.5 block text-sm font-semibold text-[#171717]">Role Overview</label>
        <textarea
          id="vacancy-description"
          rows={4}
          className="input-field"
          placeholder="Short summary of the role..."
          disabled={disabled}
          {...register('description')}
        />
      </div>

      <div>
        <label htmlFor="vacancy-responsibilities" className="mb-1.5 block text-sm font-semibold text-[#171717]">Key Responsibilities *</label>
        <textarea
          id="vacancy-responsibilities"
          rows={5}
          className="input-field"
          placeholder="Outline core deliverables and responsibilities..."
          disabled={disabled}
          {...register('responsibilities', {
            required: 'Responsibilities are required',
            validate: (v) => v.trim().length > 0 || 'Responsibilities are required'
          })}
        />
        {errors.responsibilities && <p className="mt-1 text-xs text-[#E91D27]">{errors.responsibilities.message}</p>}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <label htmlFor="vacancy-required-skills" className="mb-1.5 block text-sm font-semibold text-[#171717]">Required Skills (comma-separated)</label>
          <input
            id="vacancy-required-skills"
            className="input-field"
            placeholder="React, Node.js, MongoDB"
            disabled={disabled}
            {...register('requiredSkills')}
          />
        </div>
        <div>
          <label htmlFor="vacancy-preferred-skills" className="mb-1.5 block text-sm font-semibold text-[#171717]">Preferred Skills (comma-separated)</label>
          <input
            id="vacancy-preferred-skills"
            className="input-field"
            placeholder="TypeScript, Docker, AWS"
            disabled={disabled}
            {...register('preferredSkills')}
          />
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        {secondaryAction ? (
          <>
            <button type="submit" disabled={submitting || disabled} className="btn-secondary">
              {submitting ? 'Saving...' : submitLabel}
            </button>
            <button
              type="button"
              disabled={submitting || disabled}
              onClick={handleSecondaryClick}
              className="btn-primary"
            >
              {submitting ? (secondaryAction.submittingLabel || 'Resubmitting...') : secondaryAction.label}
            </button>
          </>
        ) : (
          <button type="submit" disabled={submitting || disabled} className="btn-primary">
            {submitting ? 'Saving...' : submitLabel}
          </button>
        )}
      </div>
    </form>
  );
};

export default VacancyForm;
