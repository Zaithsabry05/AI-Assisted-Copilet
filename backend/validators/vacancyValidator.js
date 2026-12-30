const ApiResponse = require('../utils/apiResponse');

const VALID_STATUSES = ['Pending', 'Approved', 'Rejected', 'Published', 'Closed'];
const VALID_EMPLOYMENT_TYPES = ['Full-Time', 'Part-Time', 'Contract', 'Internship'];

const validateVacancy = (req, res, next) => {
  const { title, department, responsibilities, experienceYears, employmentType, closingDate } = req.body || {};
  if (!title || !String(title).trim() || !department || !String(department).trim() || !responsibilities || !String(responsibilities).trim()) {
    return ApiResponse.error(res, 'Title, department, and responsibilities are required', 400);
  }
  if (experienceYears !== undefined && experienceYears !== '') {
    const parsedExp = Number(experienceYears);
    if (!Number.isFinite(parsedExp) || parsedExp < 0) {
      return ApiResponse.error(res, 'experienceYears must be a non-negative number', 400);
    }
  }
  if (employmentType !== undefined && employmentType !== '' && !VALID_EMPLOYMENT_TYPES.includes(employmentType)) {
    return ApiResponse.error(res, `Invalid employmentType. Allowed: ${VALID_EMPLOYMENT_TYPES.join(', ')}`, 400);
  }
  if (closingDate !== undefined && closingDate !== null && closingDate !== '') {
    if (Number.isNaN(new Date(closingDate).getTime())) {
      return ApiResponse.error(res, 'Invalid closingDate format', 400);
    }
  }
  next();
};

const validateVacancyStatus = (req, res, next) => {
  const { status } = req.body || {};
  if (!status || !VALID_STATUSES.includes(status)) {
    return ApiResponse.error(res, `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}`, 400);
  }
  next();
};

module.exports = { validateVacancy, validateVacancyStatus };