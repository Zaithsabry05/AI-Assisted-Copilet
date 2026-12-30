// PB12 & PB13: CV upload validation and candidate application submission
// PB14: Associate candidate application with selected vacancy
// PB15: Extract structured candidate profile information from uploaded CVs
// PB16: Anonymise configured personal identifiers in screening view
// PB17: Analyse candidate skills explicitly stated in parsed CV
// PB18: Compare candidate education and experience with vacancy requirements
// PB22-PB25: HR view ranked candidates, review evidence, and manual shortlist/reject decisions
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Application = require('../models/Application');
const Vacancy = require('../models/Vacancy');
const Notification = require('../models/Notification');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { parseCVFile, extractStructuredCVInfo } = require('../services/ai/cvParsingService');
const { anonymizeText } = require('../services/ai/anonymizationService');
const { detectPromptInjection } = require('../services/ai/promptInjectionService');
const { checkBiasIndicators } = require('../services/ai/biasDetectionService');
const { matchCVWithVacancyAI } = require('../services/ai/cvMatchingService');
const { createNotification } = require('../services/notificationService');
const { sendEmail } = require('../services/emailService');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');

const escapeRegExp = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const inFlightSubmissions = new Set();

const sanitizeApplication = (app, { hideStaffFields = false } = {}) => {
  const obj = typeof app.toObject === 'function' ? app.toObject() : { ...app };
  delete obj.rawText;
  if (hideStaffFields) {
    delete obj.anonymisedText;
    delete obj.hrNotes;
  }
  return obj;
};

const cleanupUploadedFile = (file) => {
  if (file?.path && fs.existsSync(file.path)) {
    try {
      fs.unlinkSync(file.path);
    } catch {
      // Ignore cleanup errors
    }
  }
};

const candidateOwnsApplication = (app, user) => {
  if (app.candidateId) {
    return app.candidateId.toString() === user.id;
  }
  return app.candidateEmail === String(user.email || '').toLowerCase();
};

const submitApplication = asyncHandler(async (req, res) => {
  const { vacancyId, candidateName, candidateEmail, phone, coverLetter } = req.body || {};
  const normalizedEmail = String(candidateEmail).toLowerCase().trim();
  const lockKeys = [`${vacancyId}:email:${normalizedEmail}`];
  if (req.user?.id) lockKeys.push(`${vacancyId}:user:${req.user.id}`);

  if (lockKeys.some((k) => inFlightSubmissions.has(k))) {
    cleanupUploadedFile(req.file);
    return ApiResponse.error(res, 'An application submission is already in progress for this vacancy', 409);
  }
  lockKeys.forEach((k) => inFlightSubmissions.add(k));

  try {
    const vacancy = await Vacancy.findById(vacancyId);
    if (!vacancy) {
      cleanupUploadedFile(req.file);
      return ApiResponse.error(res, 'Vacancy not found', 404);
    }
    if (vacancy.status !== 'Published') {
      cleanupUploadedFile(req.file);
      return ApiResponse.error(res, 'This vacancy is not currently open for applications', 400);
    }
    if (vacancy.closingDate && new Date(vacancy.closingDate) < new Date()) {
      cleanupUploadedFile(req.file);
      return ApiResponse.error(res, 'The closing date for this vacancy has passed', 400);
    }

    const dupQuery = req.user?.id
      ? { vacancyId, $or: [{ candidateEmail: normalizedEmail }, { candidateId: req.user.id }] }
      : { vacancyId, candidateEmail: normalizedEmail };
    const existingApplication = await Application.findOne(dupQuery);
    if (existingApplication) {
      cleanupUploadedFile(req.file);
      return ApiResponse.error(res, 'An application has already been submitted for this vacancy', 409);
    }

    const rawText = await parseCVFile(req.file.path);
    const extractedInfo = extractStructuredCVInfo(rawText);
    const { promptInjectionDetected, reason: promptInjectionReason, sanitizedText } = detectPromptInjection(rawText);
    const anonymisedText = anonymizeText(sanitizedText, candidateName);

    // Preliminary bias check + AI matching (human-in-the-loop: never auto-shortlists or auto-rejects)
    const prelimBias = checkBiasIndicators(anonymisedText, 0, rawText);
    const prelimSuspicious = promptInjectionDetected || prelimBias.length > 0;
    const matchResult = await matchCVWithVacancyAI(anonymisedText, vacancy, prelimSuspicious);
    const biasFlags = checkBiasIndicators(anonymisedText, matchResult.aiScore, rawText);
    const suspiciousFlag = promptInjectionDetected || biasFlags.length > 0;

    // All screened applications remain at 'Screened' until a human HR user makes a decision
    const status = 'Screened';

    const application = await Application.create({
      vacancyId,
      candidateId: req.user?.id || null,
      candidateName: String(candidateName).trim(),
      candidateEmail: normalizedEmail,
      phone: phone || '',
      coverLetter: coverLetter || '',
      cvFileUrl: `/uploads/cvs/${req.file.filename}`,
      cvOriginalName: req.file.originalname,
      cvMimeType: req.file.mimetype,
      rawText,
      anonymisedText,
      extractedInfo,
      aiScore: matchResult.aiScore,
      aiExplanation: matchResult.aiExplanation,
      aiRecommendation: matchResult.aiRecommendation,
      aiMode: matchResult.aiMode,
      isMock: matchResult.isMock,
      matchedRequiredSkills: matchResult.matchedReq,
      missingRequiredSkills: matchResult.missingReq,
      matchedPreferredSkills: matchResult.matchedPref,
      biasFlags,
      promptInjectionDetected,
      promptInjectionReason: promptInjectionReason || '',
      suspiciousFlag,
      status
    });

    await createNotification({
      userId: req.user?.id || null,
      recipientEmail: application.candidateEmail,
      title: 'Application Received',
      message: `Your application for ${vacancy.title} has been received and processed for HR review.`,
      type: 'INFO',
      relatedEntityType: 'Application',
      relatedEntityId: application._id.toString()
    });

    await sendEmail({
      to: application.candidateEmail,
      subject: `Surge Global — Application Received: ${vacancy.title}`,
      text: `Dear ${application.candidateName},\n\nThank you for applying for ${vacancy.title} (${vacancy.department}). Your application ID is ${application._id}. Our HR team will review your profile shortly.`
    });

    if (suspiciousFlag) {
      const hrUsers = await User.find({ role: 'HR', isActive: true }).select('_id email');
      await Promise.all(
        hrUsers.map((hr) =>
          createNotification({
            userId: hr._id,
            recipientEmail: hr.email,
            title: 'Security / Bias Flag in Application',
            message: `Application for ${vacancy.title} from ${application.candidateName} triggered review flags (${promptInjectionDetected ? 'Prompt Injection' : 'Bias/Content Check'}).`,
            type: 'ALERT',
            relatedEntityType: 'Application',
            relatedEntityId: application._id.toString()
          })
        )
      );
    }

    await AuditLog.create({
      action: 'SUBMIT_APPLICATION',
      entityType: 'Application',
      entityId: application._id.toString(),
      performedBy: application.candidateEmail,
      userRole: req.user?.role || 'Candidate',
      ipAddress: req.ip,
      details: { vacancyId, aiScore: application.aiScore, aiMode: application.aiMode, suspiciousFlag }
    });

    const isCandidate = req.user?.role === 'Candidate';
    return ApiResponse.success(
      res,
      sanitizeApplication(application, { hideStaffFields: isCandidate }),
      'Application submitted and screened (awaiting HR review)',
      201
    );
  } catch (err) {
    cleanupUploadedFile(req.file);
    throw err;
  } finally {
    lockKeys.forEach((k) => inFlightSubmissions.delete(k));
  }
});

const getApplications = asyncHandler(async (req, res) => {
  const filter = {};
  if (typeof req.query.vacancyId === 'string' && req.query.vacancyId) filter.vacancyId = req.query.vacancyId;
  if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;
  if (req.query.flagged === 'true') filter.suspiciousFlag = true;
  if (typeof req.query.search === 'string' && req.query.search) {
    const regex = new RegExp(escapeRegExp(req.query.search), 'i');
    filter.$or = [{ candidateName: regex }, { candidateEmail: regex }];
  }

  const apps = await Application.find(filter)
    .select('-rawText')
    .populate('vacancyId', 'title department location')
    .sort({ aiScore: -1, createdAt: -1 });
  return ApiResponse.success(res, apps);
});

const getMyApplications = asyncHandler(async (req, res) => {
  const apps = await Application.find({
    $or: [
      { candidateId: req.user.id },
      { candidateId: null, candidateEmail: String(req.user.email).toLowerCase() }
    ]
  })
    .populate('vacancyId', 'title department location employmentType status')
    .sort({ createdAt: -1 })
    .select('-rawText -anonymisedText -hrNotes');

  return ApiResponse.success(res, apps);
});

const getApplicationById = asyncHandler(async (req, res) => {
  const app = await Application.findById(req.params.id).select('-rawText').populate('vacancyId');
  if (!app) return ApiResponse.error(res, 'Application not found', 404);

  if (req.user.role === 'Candidate') {
    if (!candidateOwnsApplication(app, req.user)) {
      return ApiResponse.error(res, 'Not authorized to view this application', 403);
    }
    return ApiResponse.success(res, sanitizeApplication(app, { hideStaffFields: true }));
  }

  return ApiResponse.success(res, app);
});

const downloadApplicationCV = asyncHandler(async (req, res) => {
  const app = await Application.findById(req.params.id);
  if (!app) return ApiResponse.error(res, 'Application not found', 404);

  if (req.user.role === 'Candidate') {
    if (!candidateOwnsApplication(app, req.user)) {
      return ApiResponse.error(res, 'Not authorized to download this CV', 403);
    }
  }

  const safeFilename = path.basename(app.cvFileUrl || '');
  const resolvedPath = path.join(__dirname, '..', 'uploads', 'cvs', safeFilename);
  if (!safeFilename || !fs.existsSync(resolvedPath)) {
    return ApiResponse.error(res, 'CV file not found on server', 404);
  }

  await AuditLog.create({
    action: 'DOWNLOAD_CV',
    entityType: 'Application',
    entityId: app._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip
  });

  return res.download(resolvedPath, app.cvOriginalName || safeFilename);
});

const updateApplicationStatus = asyncHandler(async (req, res) => {
  const { status, hrNotes } = req.body || {};
  const existing = await Application.findById(req.params.id).select('status candidateId candidateEmail vacancyId');
  if (!existing) return ApiResponse.error(res, 'Application not found', 404);

  if (status === 'Applied' && existing.status !== 'Applied') {
    return ApiResponse.error(res, `Cannot revert application from '${existing.status}' back to 'Applied'`, 400);
  }

  const updateFields = { status };
  if (hrNotes !== undefined) updateFields.hrNotes = hrNotes;
  if (status === 'Shortlisted') {
    updateFields.shortlistedBy = req.user.id;
    updateFields.shortlistedAt = new Date();
  } else {
    updateFields.shortlistedBy = null;
    updateFields.shortlistedAt = null;
  }

  const application = await Application.findByIdAndUpdate(
    req.params.id,
    { $set: updateFields },
    { returnDocument: 'after' }
  )
    .select('-rawText')
    .populate('vacancyId', 'title department');

  if (!application) return ApiResponse.error(res, 'Application not found', 404);

  await createNotification({
    userId: application.candidateId || null,
    recipientEmail: application.candidateEmail,
    title: `Application Status Updated: ${status}`,
    message: `Your application for ${application.vacancyId?.title || 'the position'} is now ${status}.`,
    type: status === 'Shortlisted' ? 'DECISION' : 'INFO',
    relatedEntityType: 'Application',
    relatedEntityId: application._id.toString()
  });

  await AuditLog.create({
    action: 'UPDATE_APPLICATION_STATUS',
    entityType: 'Application',
    entityId: application._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip,
    details: { status, hrNotes }
  });

  return ApiResponse.success(res, application, 'Application status updated');
});

const deleteApplication = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return ApiResponse.error(res, 'Invalid application ID', 400);
  }

  const app = await Application.findById(req.params.id);
  if (!app) return ApiResponse.error(res, 'Application not found', 404);

  if (req.user.role === 'Candidate' && !candidateOwnsApplication(app, req.user)) {
    return ApiResponse.error(res, 'Not authorized to delete this application', 403);
  }

  const safeFilename = path.basename(app.cvFileUrl || '');
  if (safeFilename) {
    const resolvedPath = path.join(__dirname, '..', 'uploads', 'cvs', safeFilename);
    if (fs.existsSync(resolvedPath)) {
      try {
        fs.unlinkSync(resolvedPath);
      } catch {
        // Ignore file cleanup errors
      }
    }
  }

  await Notification.deleteMany({
    relatedEntityType: 'Application',
    relatedEntityId: app._id.toString()
  });

  await Application.findByIdAndDelete(app._id);

  await AuditLog.create({
    action: req.user.role === 'Candidate' ? 'WITHDRAW_APPLICATION' : 'DELETE_APPLICATION',
    entityType: 'Application',
    entityId: app._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip,
    details: {
      candidateEmail: app.candidateEmail,
      vacancyId: app.vacancyId?.toString(),
      status: app.status
    }
  });

  return ApiResponse.success(
    res,
    { id: app._id },
    req.user.role === 'Candidate' ? 'Application withdrawn and removed' : 'Application deleted successfully'
  );
});

module.exports = {
  submitApplication,
  getApplications,
  getMyApplications,
  getApplicationById,
  downloadApplicationCV,
  updateApplicationStatus,
  deleteApplication
};