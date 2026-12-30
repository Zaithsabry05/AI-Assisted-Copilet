const fs = require('fs');
const mongoose = require('mongoose');
const ApiResponse = require('../utils/apiResponse');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_APPLICATION_STATUSES = ['Applied', 'Screened', 'Shortlisted', 'Rejected', 'OnHold'];

const cleanupUploadedFile = (file) => {
  if (file?.path && fs.existsSync(file.path)) {
    try {
      fs.unlinkSync(file.path);
    } catch {
      // Ignore cleanup errors
    }
  }
};

const validateApplication = (req, res, next) => {
  const { vacancyId, candidateName, candidateEmail } = req.body || {};
  const trimmedEmail = typeof candidateEmail === 'string' ? candidateEmail.trim() : '';
  if (!vacancyId || !candidateName || !String(candidateName).trim() || !trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
    cleanupUploadedFile(req.file);
    return ApiResponse.error(res, 'vacancyId, candidateName, and valid candidateEmail are required', 400);
  }
  if (!mongoose.Types.ObjectId.isValid(vacancyId)) {
    cleanupUploadedFile(req.file);
    return ApiResponse.error(res, 'Invalid vacancyId format', 400);
  }
  if (!req.file) {
    return ApiResponse.error(res, 'Candidate CV file (PDF or DOCX) is required', 400);
  }
  next();
};

const validateApplicationStatus = (req, res, next) => {
  const { status } = req.body || {};
  if (!status || !VALID_APPLICATION_STATUSES.includes(status)) {
    return ApiResponse.error(res, `Invalid application status. Allowed: ${VALID_APPLICATION_STATUSES.join(', ')}`, 400);
  }
  next();
};

module.exports = { validateApplication, validateApplicationStatus };