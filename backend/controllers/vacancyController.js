// PB01: Vacancy creation feature
// PB02: Vacancy responsibilities support
// PB03: Required and preferred skills support
// PB04: Qualifications and experience requirements
// PB05: Update existing vacancy feature
// PB06: Review submitted vacancies awaiting approval
// PB07: Approve submitted vacancy
// PB08: Reject submitted vacancy
// PB09: Publish approved vacancy
// PB10 & PB11: Browse published vacancies and view vacancy details
// PB15: Extract structured candidate profile information from uploaded CVs
// PB16: Anonymise configured personal identifiers in screening view
// PB17: Analyse candidate skills explicitly stated in parsed CV
// PB18: Compare candidate education and experience with vacancy requirements
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Vacancy = require('../models/Vacancy');
const VacancyRequest = require('../models/VacancyRequest');
const Application = require('../models/Application');
const Notification = require('../models/Notification');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { createNotification } = require('../services/notificationService');
const { generateVacancyDraftAI } = require('../services/ai/vacancyGenerationService');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');

const escapeRegExp = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normalizeDept = (dept) => String(dept || '').trim().toLowerCase();
const isSameDepartment = (deptA, deptB) => {
  const a = normalizeDept(deptA);
  const b = normalizeDept(deptB);
  return Boolean(a && b && a === b);
};
const exactDepartmentRegex = (dept) => new RegExp(`^\\s*${escapeRegExp(String(dept).trim())}\\s*$`, 'i');

const ALLOWED_VACANCY_TRANSITIONS = {
  Pending: ['Approved', 'Rejected', 'Closed'],
  Approved: ['Published', 'Rejected', 'Closed'],
  Rejected: ['Pending', 'Closed'],
  Published: ['Closed'],
  Closed: []
};
const VALID_EMPLOYMENT_TYPES = ['Full-Time', 'Part-Time', 'Contract', 'Internship'];

const normalizeSkills = (val) => {
  if (Array.isArray(val)) return val.map((s) => String(s).trim()).filter(Boolean);
  if (typeof val === 'string') return val.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
};

const notifyDepartmentLeads = async (vacancy, { isResubmit = false } = {}) => {
  const dept = String(vacancy.department || '').trim();
  if (!dept) return;
  const leads = await User.find({
    role: 'DepartmentLead',
    isActive: true,
    department: exactDepartmentRegex(dept)
  }).select('_id email');

  await Promise.all(
    leads.map((u) =>
      createNotification({
        userId: u._id,
        recipientEmail: u.email,
        title: isResubmit ? 'Vacancy Resubmitted for Approval' : 'Vacancy Pending Approval',
        message: isResubmit
          ? `Vacancy "${vacancy.title}" (${vacancy.department}) was revised by HR and resubmitted for your approval.`
          : `New vacancy "${vacancy.title}" (${vacancy.department}) requires your department approval.`,
        type: 'ALERT',
        relatedEntityType: 'Vacancy',
        relatedEntityId: vacancy._id.toString()
      })
    )
  );
};

const generateVacancyAI = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const department = typeof body.department === 'string' ? body.department.trim() : '';
  const requirementDescription =
    typeof body.requirementDescription === 'string' ? body.requirementDescription.trim() : '';

  if (!department) {
    return ApiResponse.error(res, 'Department is required', 400);
  }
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
  if (body.experienceYears !== undefined && body.experienceYears !== '') {
    const parsedExp = Number(body.experienceYears);
    if (!Number.isFinite(parsedExp) || parsedExp < 0) {
      return ApiResponse.error(res, 'experienceYears must be a non-negative number', 400);
    }
  }

  const generated = await generateVacancyDraftAI({
    roleTitle: body.roleTitle,
    department,
    requirementDescription,
    location: body.location,
    employmentType: body.employmentType,
    experienceYears: body.experienceYears,
    salaryRange: body.salaryRange
  });

  const draft = {
    ...generated,
    generatedAt: new Date().toISOString()
  };

  await AuditLog.create({
    action: 'AI_GENERATE_VACANCY_DRAFT',
    entityType: 'Vacancy',
    entityId: '',
    performedBy: req.user?.email || req.user?.id || 'System',
    userRole: req.user?.role || '',
    ipAddress: req.ip,
    details: {
      roleTitle: draft.title,
      department: draft.department,
      aiMode: draft.aiMode,
      isMock: draft.isMock,
      adhoc: true
    }
  });

  return ApiResponse.success(res, draft, 'AI vacancy draft generated successfully');
});

const createVacancy = asyncHandler(async (req, res) => {
  const body = req.body || {};
  let linkedRequest = null;

  if (body.requestId !== undefined && body.requestId !== null && String(body.requestId).trim() !== '') {
    const rawRequestId = String(body.requestId).trim();
    if (!mongoose.Types.ObjectId.isValid(rawRequestId)) {
      return ApiResponse.error(res, 'Invalid vacancy request ID', 400);
    }
    linkedRequest = await VacancyRequest.findById(rawRequestId);
    if (!linkedRequest) {
      return ApiResponse.error(res, 'Vacancy request not found', 404);
    }
    if (linkedRequest.status === 'VacancyCreated') {
      return ApiResponse.error(res, 'A vacancy has already been created from this request', 409);
    }
    if (!isSameDepartment(body.department, linkedRequest.department)) {
      return ApiResponse.error(
        res,
        `Vacancy department must match the linked hiring request department (${linkedRequest.department})`,
        400
      );
    }
  }

  const payload = {
    title: String(body.title).trim(),
    department: linkedRequest ? linkedRequest.department : String(body.department).trim(),
    location: body.location ? String(body.location).trim() : 'Colombo / Hybrid',
    employmentType: body.employmentType || 'Full-Time',
    salaryRange: body.salaryRange || 'Competitive',
    description: body.description || '',
    responsibilities: String(body.responsibilities).trim(),
    requiredSkills: normalizeSkills(body.requiredSkills),
    preferredSkills: normalizeSkills(body.preferredSkills),
    experienceYears: Math.max(0, Number(body.experienceYears) || 0),
    closingDate: body.closingDate || null,
    status: 'Pending',
    createdBy: req.user?.id,
    requestId: linkedRequest ? linkedRequest._id : null,
    aiGenerated:
      body.aiGenerated !== undefined ? Boolean(body.aiGenerated) : Boolean(linkedRequest?.aiDraft)
  };

  let vacancy;
  if (linkedRequest) {
    const previousStatus = linkedRequest.status;
    vacancy = new Vacancy(payload);

    const claimedRequest = await VacancyRequest.findOneAndUpdate(
      { _id: linkedRequest._id, status: { $ne: 'VacancyCreated' } },
      { $set: { status: 'VacancyCreated', vacancyId: vacancy._id } },
      { returnDocument: 'after' }
    );
    if (!claimedRequest) {
      return ApiResponse.error(res, 'A vacancy has already been created from this request', 409);
    }

    try {
      await vacancy.save();
    } catch (saveErr) {
      await VacancyRequest.findOneAndUpdate(
        { _id: linkedRequest._id, vacancyId: vacancy._id },
        { $set: { status: previousStatus, vacancyId: null } }
      ).catch(() => {});
      throw saveErr;
    }
  } else {
    vacancy = await Vacancy.create(payload);
  }

  await AuditLog.create({
    action: 'CREATE_VACANCY',
    entityType: 'Vacancy',
    entityId: vacancy._id.toString(),
    performedBy: req.user?.email || req.user?.id || 'System',
    userRole: req.user?.role || '',
    ipAddress: req.ip,
    details: {
      title: vacancy.title,
      department: vacancy.department,
      requestId: vacancy.requestId ? vacancy.requestId.toString() : null,
      aiGenerated: vacancy.aiGenerated
    }
  });

  await notifyDepartmentLeads(vacancy, { isResubmit: false });

  return ApiResponse.success(res, vacancy, 'Vacancy created and submitted for department approval', 201);
});

const getVacancies = asyncHandler(async (req, res) => {
  const role = req.user?.role || null;
  const filter = {};

  if (role === 'HR') {
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }
    if (typeof req.query.department === 'string' && req.query.department.trim()) {
      filter.department = new RegExp(escapeRegExp(req.query.department.trim()), 'i');
    }
  } else if (role === 'DepartmentLead') {
    const leadDept = (req.user.department || '').trim();
    if (!leadDept) {
      return ApiResponse.success(res, []);
    }
    // Always enforce exact department isolation; ignore any ?department= override
    filter.department = exactDepartmentRegex(leadDept);
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }
  } else {
    // Public, Candidate, and Admin only view Published career vacancies
    filter.status = 'Published';
    if (typeof req.query.department === 'string' && req.query.department.trim()) {
      filter.department = new RegExp(escapeRegExp(req.query.department.trim()), 'i');
    }
  }

  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const regex = new RegExp(escapeRegExp(req.query.search.trim()), 'i');
    filter.$or = [{ title: regex }, { department: regex }, { responsibilities: regex }];
  }

  const vacancies = await Vacancy.find(filter)
    .populate('createdBy', 'name email')
    .populate('approvedBy', 'name email department')
    .sort({ createdAt: -1 });
  return ApiResponse.success(res, vacancies);
});

const getVacancyById = asyncHandler(async (req, res) => {
  const vacancy = await Vacancy.findById(req.params.id)
    .populate('createdBy', 'name email')
    .populate('approvedBy', 'name email department');
  if (!vacancy) return ApiResponse.error(res, 'Vacancy not found', 404);

  const role = req.user?.role || null;
  if (role === 'HR') {
    return ApiResponse.success(res, vacancy);
  }
  if (role === 'DepartmentLead') {
    if (!isSameDepartment(vacancy.department, req.user.department)) {
      return ApiResponse.error(res, 'You are only authorised to view vacancies in your assigned department', 403);
    }
    return ApiResponse.success(res, vacancy);
  }

  if (vacancy.status !== 'Published') {
    return ApiResponse.error(res, 'Vacancy not available', 404);
  }

  return ApiResponse.success(res, vacancy);
});

const updateVacancy = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const vacancy = await Vacancy.findById(req.params.id);
  if (!vacancy) return ApiResponse.error(res, 'Vacancy not found', 404);

  if (req.user.role === 'DepartmentLead') {
    if (!isSameDepartment(vacancy.department, req.user.department)) {
      return ApiResponse.error(res, 'You can only edit vacancies within your assigned department', 403);
    }
    if (body.department !== undefined && !isSameDepartment(body.department, req.user.department)) {
      return ApiResponse.error(res, 'Department Leads cannot change a vacancy to another department', 403);
    }
    if (body.resubmit === true) {
      return ApiResponse.error(res, 'Only HR can resubmit a rejected vacancy for approval', 403);
    }
  }

  if (vacancy.status === 'Closed') {
    return ApiResponse.error(res, 'Closed vacancies cannot be edited', 400);
  }

  for (const requiredField of ['title', 'department', 'responsibilities']) {
    if (body[requiredField] !== undefined && !String(body[requiredField]).trim()) {
      return ApiResponse.error(res, `${requiredField} cannot be empty`, 400);
    }
  }
  if (body.employmentType !== undefined && !VALID_EMPLOYMENT_TYPES.includes(body.employmentType)) {
    return ApiResponse.error(res, `Invalid employmentType. Allowed: ${VALID_EMPLOYMENT_TYPES.join(', ')}`, 400);
  }
  if (body.closingDate !== undefined && body.closingDate !== null && body.closingDate !== '') {
    if (Number.isNaN(new Date(body.closingDate).getTime())) {
      return ApiResponse.error(res, 'Invalid closingDate format', 400);
    }
  }

  const updatableFields = [
    'title',
    'location',
    'employmentType',
    'salaryRange',
    'description',
    'responsibilities',
    'closingDate'
  ];
  updatableFields.forEach((field) => {
    if (body[field] !== undefined) {
      vacancy[field] = ['title', 'location', 'responsibilities'].includes(field)
        ? String(body[field]).trim()
        : body[field];
    }
  });
  if (req.user.role === 'HR' && body.department !== undefined) {
    vacancy.department = String(body.department).trim();
  }
  if (body.experienceYears !== undefined) {
    const parsedExp = Number(body.experienceYears);
    if (!Number.isFinite(parsedExp) || parsedExp < 0) {
      return ApiResponse.error(res, 'experienceYears must be a non-negative number', 400);
    }
    vacancy.experienceYears = parsedExp;
  }
  if (body.requiredSkills !== undefined) vacancy.requiredSkills = normalizeSkills(body.requiredSkills);
  if (body.preferredSkills !== undefined) vacancy.preferredSkills = normalizeSkills(body.preferredSkills);

  let resubmitted = false;
  if (req.user.role === 'HR' && body.resubmit === true) {
    if (vacancy.status !== 'Rejected') {
      return ApiResponse.error(res, 'Only Rejected vacancies can be resubmitted for approval', 400);
    }
    vacancy.status = 'Pending';
    resubmitted = true;
  }

  await vacancy.save();
  await vacancy.populate('createdBy', 'name email');
  await vacancy.populate('approvedBy', 'name email department');

  await AuditLog.create({
    action: resubmitted ? 'RESUBMIT_VACANCY' : 'UPDATE_VACANCY',
    entityType: 'Vacancy',
    entityId: vacancy._id.toString(),
    performedBy: req.user?.email || req.user?.id || 'System',
    userRole: req.user?.role || '',
    ipAddress: req.ip,
    details: { department: vacancy.department, status: vacancy.status, resubmitted }
  });

  if (resubmitted) {
    await notifyDepartmentLeads(vacancy, { isResubmit: true });
  }

  return ApiResponse.success(
    res,
    vacancy,
    resubmitted ? 'Vacancy updated and resubmitted for department approval' : 'Vacancy updated'
  );
});

const updateVacancyStatus = asyncHandler(async (req, res) => {
  const { status, approvalComments } = req.body || {};
  const vacancy = await Vacancy.findById(req.params.id).populate('createdBy', 'email name');
  if (!vacancy) return ApiResponse.error(res, 'Vacancy not found', 404);

  if (req.user.role === 'DepartmentLead' && !isSameDepartment(vacancy.department, req.user.department)) {
    return ApiResponse.error(res, 'You can only review vacancies within your assigned department', 403);
  }

  if (['Approved', 'Rejected'].includes(status)) {
    if (req.user.role !== 'DepartmentLead') {
      return ApiResponse.error(res, 'Only the assigned Department Lead can approve or reject vacancies', 403);
    }
    if (status === 'Rejected') {
      const trimmedComments = typeof approvalComments === 'string' ? approvalComments.trim() : '';
      if (trimmedComments.length < 5) {
        return ApiResponse.error(
          res,
          'A rejection reason (at least 5 characters) is required so HR knows what to update',
          400
        );
      }
    }
  } else if (status === 'Published') {
    if (req.user.role !== 'HR') {
      return ApiResponse.error(res, 'Only HR can publish approved vacancies', 403);
    }
    if (vacancy.status !== 'Approved') {
      return ApiResponse.error(res, 'Vacancy must be approved before it can be published', 400);
    }
  } else if (status === 'Pending') {
    if (req.user.role !== 'HR') {
      return ApiResponse.error(res, 'Only HR can resubmit rejected vacancies for approval', 403);
    }
  } else if (status === 'Closed') {
    if (req.user.role !== 'HR') {
      return ApiResponse.error(res, 'Only HR can close vacancies', 403);
    }
  }

  const allowedNext = ALLOWED_VACANCY_TRANSITIONS[vacancy.status] || [];
  if (!allowedNext.includes(status)) {
    return ApiResponse.error(res, `Cannot transition vacancy from '${vacancy.status}' to '${status}'`, 400);
  }

  const updateFields = { status };
  if (status === 'Rejected') {
    updateFields.approvalComments = String(approvalComments).trim();
    updateFields.approvedBy = req.user.id;
    updateFields.approvedAt = new Date();
  } else if (status === 'Approved') {
    updateFields.approvalComments = typeof approvalComments === 'string' ? approvalComments.trim() : '';
    updateFields.approvedBy = req.user.id;
    updateFields.approvedAt = new Date();
  } else if (approvalComments !== undefined) {
    updateFields.approvalComments = String(approvalComments).trim();
  }

  const updatedVacancy = await Vacancy.findOneAndUpdate(
    { _id: req.params.id, status: vacancy.status },
    { $set: updateFields },
    { returnDocument: 'after' }
  )
    .populate('createdBy', 'email name')
    .populate('approvedBy', 'email name department');

  if (!updatedVacancy) {
    return ApiResponse.error(res, 'Vacancy status was modified concurrently; please retry', 409);
  }

  await AuditLog.create({
    action: 'UPDATE_VACANCY_STATUS',
    entityType: 'Vacancy',
    entityId: updatedVacancy._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip,
    details: { fromStatus: vacancy.status, status, approvalComments: updateFields.approvalComments }
  });

  if (status === 'Pending') {
    await notifyDepartmentLeads(updatedVacancy, { isResubmit: true });
  } else if (updatedVacancy.createdBy) {
    await createNotification({
      userId: updatedVacancy.createdBy._id,
      recipientEmail: updatedVacancy.createdBy.email,
      title: `Vacancy ${status}`,
      message: `Vacancy "${updatedVacancy.title}" status updated to ${status}.${updateFields.approvalComments ? ` Note: ${updateFields.approvalComments}` : ''}`,
      type: status === 'Rejected' ? 'ALERT' : 'INFO',
      relatedEntityType: 'Vacancy',
      relatedEntityId: updatedVacancy._id.toString()
    });
  }

  return ApiResponse.success(res, updatedVacancy, 'Vacancy status updated');
});

const deleteVacancy = asyncHandler(async (req, res) => {
  const existing = await Vacancy.findById(req.params.id);
  if (!existing) return ApiResponse.error(res, 'Vacancy not found', 404);
  if (existing.status === 'Closed') {
    return ApiResponse.success(res, existing, 'Vacancy is already closed');
  }

  const vacancy = await Vacancy.findOneAndUpdate(
    { _id: req.params.id, status: { $ne: 'Closed' } },
    { $set: { status: 'Closed' } },
    { returnDocument: 'after' }
  );
  if (!vacancy) {
    const latest = await Vacancy.findById(req.params.id);
    return ApiResponse.success(res, latest, 'Vacancy is already closed');
  }

  await AuditLog.create({
    action: 'CLOSE_VACANCY',
    entityType: 'Vacancy',
    entityId: vacancy._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip
  });

  return ApiResponse.success(res, vacancy, 'Vacancy closed');
});

const permanentDeleteVacancy = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return ApiResponse.error(res, 'Invalid vacancy ID', 400);
  }

  const vacancy = await Vacancy.findById(req.params.id);
  if (!vacancy) return ApiResponse.error(res, 'Vacancy not found', 404);

  // Unlink any originating VacancyRequest and restore its status
  const reqQuery = vacancy.requestId
    ? { $or: [{ vacancyId: vacancy._id }, { _id: vacancy.requestId }] }
    : { vacancyId: vacancy._id };
  const linkedRequests = await VacancyRequest.find(reqQuery);
  for (const reqDoc of linkedRequests) {
    reqDoc.vacancyId = null;
    reqDoc.status = reqDoc.aiDraft ? 'DraftGenerated' : 'Submitted';
    await reqDoc.save();
  }

  // Delete associated applications, CV files, and notifications
  const apps = await Application.find({ vacancyId: vacancy._id }).select('_id cvFileUrl');
  const appIds = apps.map((a) => a._id.toString());
  for (const app of apps) {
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
  }
  if (appIds.length > 0) {
    await Notification.deleteMany({
      relatedEntityType: 'Application',
      relatedEntityId: { $in: appIds }
    });
  }
  const appDel = await Application.deleteMany({ vacancyId: vacancy._id });

  await Notification.deleteMany({
    relatedEntityType: 'Vacancy',
    relatedEntityId: vacancy._id.toString()
  });

  await Vacancy.findByIdAndDelete(vacancy._id);

  await AuditLog.create({
    action: 'DELETE_VACANCY_PERMANENT',
    entityType: 'Vacancy',
    entityId: vacancy._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip,
    details: {
      title: vacancy.title,
      department: vacancy.department,
      status: vacancy.status,
      deletedApplicationsCount: appDel.deletedCount || 0
    }
  });

  return ApiResponse.success(
    res,
    { id: vacancy._id, deletedApplicationsCount: appDel.deletedCount || 0 },
    'Vacancy permanently deleted'
  );
});

module.exports = {
  generateVacancyAI,
  createVacancy,
  getVacancies,
  getVacancyById,
  updateVacancy,
  updateVacancyStatus,
  deleteVacancy,
  permanentDeleteVacancy
};
