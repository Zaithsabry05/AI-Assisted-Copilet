const mongoose = require('mongoose');
const VacancyRequest = require('../models/VacancyRequest');
const Notification = require('../models/Notification');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { createNotification } = require('../services/notificationService');
const { generateVacancyDraftAI } = require('../services/ai/vacancyGenerationService');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');

const VALID_EMPLOYMENT_TYPES = ['Full-Time', 'Part-Time', 'Contract', 'Internship'];

const escapeRegExp = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normalizeDept = (dept) => String(dept || '').trim().toLowerCase();
const isSameDepartment = (deptA, deptB) => {
  const a = normalizeDept(deptA);
  const b = normalizeDept(deptB);
  return Boolean(a && b && a === b);
};
const exactDepartmentRegex = (dept) => new RegExp(`^\\s*${escapeRegExp(String(dept).trim())}\\s*$`, 'i');

const notifyActiveHR = async (request, leadUser) => {
  const hrUsers = await User.find({ role: 'HR', isActive: true }).select('_id email');
  await Promise.all(
    hrUsers.map((hr) =>
      createNotification({
        userId: hr._id,
        recipientEmail: hr.email,
        title: 'New Department Hiring Request',
        message: `${leadUser?.name || 'Department Lead'} (${request.department}) submitted a hiring request for "${request.roleTitle}" — Location: ${request.location}, Type: ${request.employmentType}, Min Exp: ${request.experienceYears}+ yrs, Salary: ${request.salaryRange}.`,
        type: 'ALERT',
        relatedEntityType: 'VacancyRequest',
        relatedEntityId: request._id.toString()
      })
    )
  );
};

// POST /api/vacancy-requests (DepartmentLead only)
const createVacancyRequest = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const leadDept = String(req.user?.department || '').trim();

  if (!leadDept) {
    return ApiResponse.error(res, 'Your account does not have an assigned department', 400);
  }

  if (body.department !== undefined && String(body.department).trim() !== '') {
    if (!isSameDepartment(body.department, leadDept)) {
      return ApiResponse.error(res, 'You can only submit hiring requests for your own department', 403);
    }
  }

  const roleTitle = typeof body.roleTitle === 'string' ? body.roleTitle.trim() : '';
  if (!roleTitle) {
    return ApiResponse.error(res, 'Role title is required', 400);
  }

  const requirementDescription =
    typeof body.requirementDescription === 'string' ? body.requirementDescription.trim() : '';
  if (requirementDescription.length < 10) {
    return ApiResponse.error(res, 'Requirement description must be at least 10 characters', 400);
  }

  if (
    body.employmentType !== undefined &&
    body.employmentType !== '' &&
    !VALID_EMPLOYMENT_TYPES.includes(body.employmentType)
  ) {
    return ApiResponse.error(
      res,
      `Invalid employmentType. Allowed: ${VALID_EMPLOYMENT_TYPES.join(', ')}`,
      400
    );
  }

  let experienceYears = 0;
  if (body.experienceYears !== undefined && body.experienceYears !== '') {
    const parsedExp = Number(body.experienceYears);
    if (!Number.isFinite(parsedExp) || parsedExp < 0) {
      return ApiResponse.error(res, 'experienceYears must be a non-negative number', 400);
    }
    experienceYears = Math.min(40, Math.round(parsedExp));
  }

  const request = await VacancyRequest.create({
    roleTitle,
    department: leadDept,
    requirementDescription,
    location:
      typeof body.location === 'string' && body.location.trim()
        ? body.location.trim()
        : 'Colombo / Hybrid',
    employmentType: body.employmentType || 'Full-Time',
    experienceYears,
    salaryRange:
      typeof body.salaryRange === 'string' && body.salaryRange.trim()
        ? body.salaryRange.trim()
        : 'Competitive',
    status: 'Submitted',
    requestedBy: req.user.id
  });

  await request.populate('requestedBy', 'name email department');

  await AuditLog.create({
    action: 'CREATE_VACANCY_REQUEST',
    entityType: 'VacancyRequest',
    entityId: request._id.toString(),
    performedBy: req.user?.email || req.user?.id || 'System',
    userRole: req.user?.role || '',
    ipAddress: req.ip,
    details: {
      roleTitle: request.roleTitle,
      department: request.department,
      location: request.location,
      employmentType: request.employmentType,
      experienceYears: request.experienceYears,
      salaryRange: request.salaryRange
    }
  });

  await notifyActiveHR(request, req.user);

  return ApiResponse.success(res, request, 'Hiring requirement request submitted to HR', 201);
});

// GET /api/vacancy-requests (DepartmentLead, HR)
const getVacancyRequests = asyncHandler(async (req, res) => {
  const role = req.user?.role;
  const filter = {};

  if (role === 'DepartmentLead') {
    const leadDept = String(req.user?.department || '').trim();
    if (!leadDept) {
      return ApiResponse.success(res, []);
    }
    // Always enforce exact department isolation; ignore any ?department= override
    filter.department = exactDepartmentRegex(leadDept);
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      filter.status = req.query.status.trim();
    }
  } else if (role === 'HR') {
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      filter.status = req.query.status.trim();
    }
    if (typeof req.query.department === 'string' && req.query.department.trim()) {
      filter.department = new RegExp(escapeRegExp(req.query.department.trim()), 'i');
    }
  }

  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const regex = new RegExp(escapeRegExp(req.query.search.trim()), 'i');
    filter.$or = [{ roleTitle: regex }, { department: regex }, { requirementDescription: regex }];
  }

  const requests = await VacancyRequest.find(filter)
    .populate('requestedBy', 'name email department')
    .populate('vacancyId', 'title status')
    .sort({ createdAt: -1 });

  return ApiResponse.success(res, requests);
});

// GET /api/vacancy-requests/:id (DepartmentLead, HR)
const getVacancyRequestById = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return ApiResponse.error(res, 'Invalid vacancy request ID', 400);
  }

  const request = await VacancyRequest.findById(req.params.id)
    .populate('requestedBy', 'name email department')
    .populate('vacancyId', 'title status');

  if (!request) {
    return ApiResponse.error(res, 'Vacancy request not found', 404);
  }

  if (req.user.role === 'DepartmentLead' && !isSameDepartment(request.department, req.user.department)) {
    return ApiResponse.error(res, 'You are only authorised to view hiring requests in your assigned department', 403);
  }

  return ApiResponse.success(res, request);
});

// POST /api/vacancy-requests/:id/generate (HR only)
const generateDraftForRequest = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return ApiResponse.error(res, 'Invalid vacancy request ID', 400);
  }

  const request = await VacancyRequest.findById(req.params.id);
  if (!request) {
    return ApiResponse.error(res, 'Vacancy request not found', 404);
  }

  if (request.status === 'VacancyCreated') {
    return ApiResponse.error(res, 'A vacancy has already been created from this request', 409);
  }

  const generated = await generateVacancyDraftAI({
    roleTitle: request.roleTitle,
    department: request.department,
    requirementDescription: request.requirementDescription,
    location: request.location,
    employmentType: request.employmentType,
    experienceYears: request.experienceYears,
    salaryRange: request.salaryRange
  });

  const draft = {
    ...generated,
    generatedAt: new Date().toISOString()
  };

  request.aiDraft = draft;
  request.markModified('aiDraft');
  if (request.status === 'Submitted') {
    request.status = 'DraftGenerated';
  }
  await request.save();
  await request.populate('requestedBy', 'name email department');
  await request.populate('vacancyId', 'title status');

  await AuditLog.create({
    action: 'AI_GENERATE_VACANCY_DRAFT',
    entityType: 'VacancyRequest',
    entityId: request._id.toString(),
    performedBy: req.user?.email || req.user?.id || 'System',
    userRole: req.user?.role || '',
    ipAddress: req.ip,
    details: {
      roleTitle: request.roleTitle,
      department: request.department,
      aiMode: draft.aiMode,
      isMock: draft.isMock
    }
  });

  return ApiResponse.success(res, { request, draft }, 'AI vacancy draft generated successfully');
});

// DELETE /api/vacancy-requests/:id (DepartmentLead own-dept or HR)
const deleteVacancyRequest = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return ApiResponse.error(res, 'Invalid vacancy request ID', 400);
  }

  const request = await VacancyRequest.findById(req.params.id);
  if (!request) {
    return ApiResponse.error(res, 'Vacancy request not found', 404);
  }

  if (req.user.role === 'DepartmentLead' && !isSameDepartment(request.department, req.user.department)) {
    return ApiResponse.error(res, 'You are only authorised to delete hiring requests in your assigned department', 403);
  }

  if (request.status === 'VacancyCreated') {
    return ApiResponse.error(
      res,
      'Cannot delete a hiring request that already has a linked vacancy. Delete the vacancy first.',
      409
    );
  }

  await Notification.deleteMany({
    relatedEntityType: 'VacancyRequest',
    relatedEntityId: request._id.toString()
  });

  await VacancyRequest.findByIdAndDelete(request._id);

  await AuditLog.create({
    action: 'DELETE_VACANCY_REQUEST',
    entityType: 'VacancyRequest',
    entityId: request._id.toString(),
    performedBy: req.user?.email || req.user?.id || 'System',
    userRole: req.user?.role || '',
    ipAddress: req.ip,
    details: {
      roleTitle: request.roleTitle,
      department: request.department,
      status: request.status
    }
  });

  return ApiResponse.success(res, { id: request._id }, 'Hiring request deleted successfully');
});

module.exports = {
  createVacancyRequest,
  getVacancyRequests,
  getVacancyRequestById,
  generateDraftForRequest,
  deleteVacancyRequest
};
