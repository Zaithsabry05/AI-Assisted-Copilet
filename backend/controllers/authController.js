const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Application = require('../models/Application');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const PasswordResetRequest = require('../models/PasswordResetRequest');
const generateToken = require('../utils/generateToken');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');
const { sendEmail } = require('../services/emailService');
const { createNotification } = require('../services/notificationService');

const ALLOWED_ROLES = ['Admin', 'HR', 'DepartmentLead', 'Candidate'];
const escapeRegExp = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseSkills = (skills) => {
  if (Array.isArray(skills)) {
    return skills.map((s) => String(s).trim()).filter(Boolean);
  }
  if (typeof skills === 'string') {
    return skills.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
};

const generateStrongPassword = (length = 12) => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!%*?&';
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)]
  ];
  const targetLen = Math.max(length, 8);
  while (chars.length < targetLen) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
};

const escapeHtml = (value) =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sendAdminResetPasswordEmail = async (user, plainPassword) => {
  const subject = 'Surge Global Hiring Copilot — Your New Password';
  const text = [
    `Hello ${user.name},`,
    '',
    'Your password for Surge Global AI-Assisted Hiring Copilot has been reset by the System Administrator.',
    '',
    `Account Email: ${user.email}`,
    `New Password: ${plainPassword}`,
    '',
    'Please sign in using this password and change it right away under Account Security.',
    '',
    'If you did not request this password reset, please contact the System Administrator immediately.'
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #171717; line-height: 1.5; max-width: 560px; margin: 0 auto;">
      <h2 style="color: #E91D27; margin-bottom: 12px;">Surge Global Hiring Copilot</h2>
      <p>Hello <strong>${escapeHtml(user.name)}</strong>,</p>
      <p>Your password has been reset by the System Administrator.</p>
      <div style="background: #FAFAFA; border: 1px solid #E4E4E4; border-radius: 8px; padding: 14px 16px; margin: 16px 0;">
        <p style="margin: 0 0 6px;"><strong>Account Email:</strong> ${escapeHtml(user.email)}</p>
        <p style="margin: 0;"><strong>New Password:</strong> <code style="font-size: 15px; background: #EFEFEF; padding: 2px 6px; border-radius: 4px;">${escapeHtml(plainPassword)}</code></p>
      </div>
      <p>Please sign in using this password and change it right away under <strong>Account Security</strong>.</p>
      <p style="font-size: 12px; color: #747474;">If you did not request this password reset, please contact the System Administrator immediately.</p>
    </div>
  `;

  const emailResult = await sendEmail({
    to: user.email,
    subject,
    text,
    html
  });

  const deliveryStatus =
    emailResult.mode === 'smtp'
      ? 'Sent'
      : emailResult.mode === 'development-mock'
        ? 'MockSent'
        : 'Failed';

  return { emailResult, deliveryStatus };
};

const sendCandidateResetLinkEmail = async (user, resetUrl) => {
  const subject = 'Surge Global Hiring Copilot — Reset Your Password';
  const text = [
    `Hello ${user.name},`,
    '',
    'We received a request to reset your password for Surge Global AI-Assisted Hiring Copilot.',
    '',
    'Click the link below to set your new password (this link expires in 15 minutes):',
    resetUrl,
    '',
    'If you did not request a password reset, you can safely ignore this email.'
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #171717; line-height: 1.6; max-width: 560px; margin: 0 auto;">
      <h2 style="color: #E91D27; margin-bottom: 12px;">Surge Global Hiring Copilot</h2>
      <p>Hello <strong>${escapeHtml(user.name)}</strong>,</p>
      <p>We received a request to reset your password. Click the button below to choose a new password right away:</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(resetUrl)}" style="display: inline-block; background: #E91D27; color: #FFFFFF; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 6px;">Set New Password</a>
      </p>
      <p style="font-size: 13px; color: #555555;">Or copy and paste this link into your browser:</p>
      <p style="font-size: 12px; word-break: break-all; background: #FAFAFA; border: 1px solid #E4E4E4; padding: 10px 12px; border-radius: 6px;">
        <a href="${escapeHtml(resetUrl)}" style="color: #E91D27;">${escapeHtml(resetUrl)}</a>
      </p>
      <p style="font-size: 12px; color: #747474; margin-top: 20px;">This link expires in 15 minutes. If you did not request this reset, you can safely ignore this email.</p>
    </div>
  `;

  const emailResult = await sendEmail({
    to: user.email,
    subject,
    text,
    html
  });

  const deliveryStatus =
    emailResult.mode === 'smtp'
      ? 'Sent'
      : emailResult.mode === 'development-mock'
        ? 'MockSent'
        : 'Failed';

  return { emailResult, deliveryStatus };
};

const resolveFrontendOrigin = (req) => {
  const candidates = [
    process.env.FRONTEND_URL,
    req.get('origin'),
    process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',')[0] : ''
  ];
  for (const raw of candidates) {
    const trimmed = typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
  }
  return 'http://localhost:5173';
};

const sanitizeUser = (user) => ({
  id: user._id,
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  department: user.department,
  phone: user.phone,
  skills: user.skills,
  bio: user.bio,
  isActive: user.isActive,
  createdAt: user.createdAt,
  lastLoginAt: user.lastLoginAt
});

const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, department, skills, bio } = req.body;
  const normalizedEmail = String(email).toLowerCase().trim();
  const exists = await User.findOne({ email: normalizedEmail });
  if (exists) return ApiResponse.error(res, 'Email already registered', 400);

  if (role && role !== 'Candidate') {
    return ApiResponse.error(
      res,
      'Public registration creates Candidate accounts only. Internal staff roles must be provisioned by an Administrator.',
      403
    );
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password: hashedPassword,
    role: 'Candidate',
    phone: phone || '',
    department: department || '',
    skills: Array.isArray(skills) ? skills : [],
    bio: bio || ''
  });
  const token = generateToken(user);

  await AuditLog.create({
    action: 'USER_REGISTER',
    entityType: 'User',
    entityId: user._id.toString(),
    performedBy: user.email,
    userRole: user.role,
    ipAddress: req.ip
  });

  return ApiResponse.success(res, { token, user: sanitizeUser(user) }, 'User registered successfully', 201);
});

const createStaffUser = asyncHandler(async (req, res) => {
  const { name, email, password, role, department, phone, skills, bio } = req.body || {};
  const normalizedEmail = String(email).toLowerCase().trim();
  const exists = await User.findOne({ email: normalizedEmail });
  if (exists) return ApiResponse.error(res, 'Email already registered', 400);

  if (role !== undefined && !ALLOWED_ROLES.includes(role)) {
    return ApiResponse.error(res, `Invalid role specified. Allowed: ${ALLOWED_ROLES.join(', ')}`, 400);
  }
  const assignedRole = role || 'HR';
  let trimmedDepartment = typeof department === 'string' ? department.trim() : '';

  if (assignedRole === 'DepartmentLead' && !trimmedDepartment) {
    return ApiResponse.error(res, 'Department is required for DepartmentLead accounts', 400);
  }
  if (assignedRole === 'Candidate' && !trimmedDepartment) {
    trimmedDepartment = 'External';
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password: hashedPassword,
    role: assignedRole,
    department: trimmedDepartment,
    phone: typeof phone === 'string' ? phone.trim() : '',
    skills: skills !== undefined ? parseSkills(skills) : [],
    bio: typeof bio === 'string' ? bio.trim() : ''
  });

  await AuditLog.create({
    action: 'CREATE_STAFF_USER',
    entityType: 'User',
    entityId: user._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role || '',
    ipAddress: req.ip,
    details: { assignedRole, department: trimmedDepartment }
  });

  return ApiResponse.success(res, sanitizeUser(user), 'User provisioned successfully', 201);
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = String(email).toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return ApiResponse.error(res, 'Invalid email or password', 401);
  }
  if (user.isActive === false) {
    return ApiResponse.error(res, 'Account is deactivated. Contact administrator.', 403);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = generateToken(user);
  await AuditLog.create({
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user._id.toString(),
    performedBy: user.email,
    userRole: user.role,
    ipAddress: req.ip
  });

  return ApiResponse.success(res, { token, user: sanitizeUser(user) }, 'Login successful');
});

const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('-password -resetPasswordToken -resetPasswordExpires');
  if (!user) return ApiResponse.error(res, 'User not found', 404);
  return ApiResponse.success(res, user);
});

const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, department, skills, bio } = req.body || {};
  const updates = {};
  if (name !== undefined) {
    const trimmedName = String(name).trim();
    if (!trimmedName) return ApiResponse.error(res, 'Name cannot be empty', 400);
    updates.name = trimmedName;
  }
  if (phone !== undefined) updates.phone = typeof phone === 'string' ? phone.trim() : '';
  if (department !== undefined) {
    const trimmedDept = typeof department === 'string' ? department.trim() : '';
    if (
      req.user.role === 'DepartmentLead' &&
      trimmedDept.toLowerCase() !== (req.user.department || '').trim().toLowerCase()
    ) {
      return ApiResponse.error(res, 'Department Leads cannot change their assigned department', 403);
    }
    updates.department = trimmedDept;
  }
  if (skills !== undefined) updates.skills = Array.isArray(skills) ? skills : String(skills).split(',').map((s) => s.trim()).filter(Boolean);
  if (bio !== undefined) updates.bio = bio;

  const user = await User.findByIdAndUpdate(req.user.id, updates, { returnDocument: 'after' }).select(
    '-password -resetPasswordToken -resetPasswordExpires'
  );
  if (!user) return ApiResponse.error(res, 'User not found', 404);
  return ApiResponse.success(res, user, 'Profile updated');
});

const forgotPassword = asyncHandler(async (req, res) => {
  const normalizedEmail = String(req.body.email).toLowerCase().trim();
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    return ApiResponse.success(
      res,
      { sent: true, mode: 'unknown' },
      'If an account exists for that email, password reset instructions have been processed.'
    );
  }

  // Candidates get an instant self-service reset link emailed directly to them.
  if (user.role === 'Candidate') {
    if (user.isActive === false) {
      return ApiResponse.error(res, 'Account is deactivated. Please contact the administrator.', 403);
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    const frontendOrigin = resolveFrontendOrigin(req);
    const resetUrl = `${frontendOrigin}/reset-password?token=${rawToken}`;
    const { emailResult, deliveryStatus } = await sendCandidateResetLinkEmail(user, resetUrl);

    await AuditLog.create({
      action: 'CANDIDATE_PASSWORD_RESET_LINK_SENT',
      entityType: 'User',
      entityId: user._id.toString(),
      performedBy: user.email,
      userRole: user.role,
      ipAddress: req.ip,
      details: { emailDeliveryStatus: deliveryStatus }
    });

    const payload = {
      mode: 'self-service-email',
      sent: emailResult.sent,
      emailDelivery: {
        sent: emailResult.sent,
        mode: emailResult.mode,
        to: user.email,
        error: emailResult.error || null
      }
    };
    if (process.env.NODE_ENV !== 'production' && emailResult.mode === 'development-mock') {
      payload.devResetToken = rawToken;
      payload.devResetUrl = resetUrl;
    }

    return ApiResponse.success(
      res,
      payload,
      emailResult.sent
        ? 'A password reset link has been sent to your email address. Please check your inbox to set a new password.'
        : 'Unable to send password reset email right now. Please try again shortly.'
    );
  }

  // Internal Staff (HR, DepartmentLead, Admin) requests are routed to the System Administrator.
  let resetReq = await PasswordResetRequest.findOne({
    userId: user._id,
    status: 'Pending'
  });

  if (resetReq) {
    resetReq.userName = user.name;
    resetReq.userEmail = user.email;
    resetReq.userRole = user.role;
    resetReq.userDepartment = user.department || '';
    if (reason) resetReq.reason = reason;
    resetReq.updatedAt = new Date();
    await resetReq.save();
  } else {
    resetReq = await PasswordResetRequest.create({
      userId: user._id,
      userName: user.name,
      userEmail: user.email,
      userRole: user.role,
      userDepartment: user.department || '',
      reason,
      status: 'Pending'
    });
  }

  const activeAdmins = await User.find({ role: 'Admin', isActive: { $ne: false } }).select('_id email');
  for (const admin of activeAdmins) {
    await createNotification({
      userId: admin._id,
      recipientEmail: admin.email,
      title: 'Password Reset Request',
      message: `${user.name} (${user.role} — ${user.email}) requested a password reset.`,
      type: 'ALERT',
      link: '/admin/password-resets',
      relatedEntityType: 'PasswordResetRequest',
      relatedEntityId: resetReq._id.toString()
    });
  }

  await AuditLog.create({
    action: 'PASSWORD_RESET_REQUESTED',
    entityType: 'PasswordResetRequest',
    entityId: resetReq._id.toString(),
    performedBy: user.email,
    userRole: user.role,
    ipAddress: req.ip
  });

  return ApiResponse.success(
    res,
    { mode: 'admin-request', requested: true, sent: true, status: 'Pending', requestId: resetReq._id },
    'Your password reset request has been sent to the System Administrator. Once processed, your new password will be sent to your email address.'
  );
});

const getPasswordResetRequests = asyncHandler(async (req, res) => {
  const filter = {};
  if (typeof req.query.status === 'string' && req.query.status.trim() && req.query.status.trim() !== 'All') {
    filter.status = req.query.status.trim();
  }
  if (typeof req.query.role === 'string' && req.query.role.trim() && req.query.role.trim() !== 'All') {
    const requestedRole = req.query.role.trim();
    if (requestedRole === 'Candidate') {
      return ApiResponse.success(res, []);
    }
    filter.userRole = requestedRole;
  } else {
    filter.userRole = { $ne: 'Candidate' };
  }
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const regex = new RegExp(escapeRegExp(req.query.search.trim()), 'i');
    filter.$or = [{ userName: regex }, { userEmail: regex }, { userDepartment: regex }];
  }

  const requests = await PasswordResetRequest.find(filter)
    .populate('userId', 'name email role department isActive phone')
    .populate('handledBy', 'name email')
    .sort({ createdAt: -1 });

  return ApiResponse.success(res, requests);
});

const completePasswordResetRequest = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return ApiResponse.error(res, 'Invalid password reset request ID', 400);
  }

  const resetReq = await PasswordResetRequest.findById(req.params.id);
  if (!resetReq) return ApiResponse.error(res, 'Password reset request not found', 404);
  if (resetReq.status !== 'Pending') {
    return ApiResponse.error(res, 'This password reset request has already been processed', 409);
  }

  const user = await User.findById(resetReq.userId);
  if (!user) return ApiResponse.error(res, 'User account not found', 404);
  if (resetReq.userRole === 'Candidate' || user.role === 'Candidate') {
    return ApiResponse.error(res, 'Candidates reset their own passwords via the Forgot Password email link.', 400);
  }

  const suppliedPassword = req.body.newPassword !== undefined && req.body.newPassword !== null && req.body.newPassword !== ''
    ? String(req.body.newPassword)
    : req.body.password !== undefined && req.body.password !== null && req.body.password !== ''
      ? String(req.body.password)
      : '';
  const usingGenerated = !suppliedPassword && req.body.generateRandom === true;
  const plainPassword = suppliedPassword || (usingGenerated ? generateStrongPassword(12) : '');

  if (plainPassword.length < 6) {
    return ApiResponse.error(res, 'New password must be at least 6 characters', 400);
  }

  user.password = await bcrypt.hash(plainPassword, 10);
  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  await user.save();

  const { emailResult, deliveryStatus } = await sendAdminResetPasswordEmail(user, plainPassword);

  const adminNotes = typeof req.body.adminNotes === 'string' ? req.body.adminNotes.trim().slice(0, 500) : '';
  const handledAt = new Date();
  resetReq.status = 'Completed';
  resetReq.handledBy = req.user.id;
  resetReq.handledAt = handledAt;
  resetReq.adminNotes = adminNotes;
  resetReq.emailDeliveryStatus = deliveryStatus;
  await resetReq.save();

  await PasswordResetRequest.updateMany(
    { userId: user._id, status: 'Pending', _id: { $ne: resetReq._id } },
    {
      $set: {
        status: 'Completed',
        handledBy: req.user.id,
        handledAt,
        adminNotes: adminNotes || 'Resolved with another reset request',
        emailDeliveryStatus: deliveryStatus
      }
    }
  );

  await createNotification({
    userId: user._id,
    recipientEmail: user.email,
    title: 'Password Reset Completed',
    message: 'Your password has been reset by the System Administrator and sent to your registered email address.',
    type: 'INFO',
    link: '/login',
    relatedEntityType: 'PasswordResetRequest',
    relatedEntityId: resetReq._id.toString()
  });

  await AuditLog.create({
    action: 'ADMIN_COMPLETE_PASSWORD_RESET',
    entityType: 'PasswordResetRequest',
    entityId: resetReq._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip,
    details: {
      targetEmail: user.email,
      targetRole: user.role,
      emailDeliveryStatus: deliveryStatus
    }
  });

  const populated = await PasswordResetRequest.findById(resetReq._id)
    .populate('userId', 'name email role department isActive phone')
    .populate('handledBy', 'name email');

  const responseData = {
    request: populated,
    emailDelivery: {
      sent: emailResult.sent,
      mode: emailResult.mode,
      to: user.email,
      error: emailResult.error || null
    }
  };
  if (usingGenerated) {
    responseData.generatedPassword = plainPassword;
  }

  return ApiResponse.success(
    res,
    responseData,
    emailResult.sent
      ? `Password updated and sent to ${user.email}`
      : `Password updated, but email delivery failed (${emailResult.error || 'SMTP error'})`
  );
});

const rejectPasswordResetRequest = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return ApiResponse.error(res, 'Invalid password reset request ID', 400);
  }

  const resetReq = await PasswordResetRequest.findById(req.params.id);
  if (!resetReq) return ApiResponse.error(res, 'Password reset request not found', 404);
  if (resetReq.status !== 'Pending') {
    return ApiResponse.error(res, 'This password reset request has already been processed', 409);
  }

  const adminNotes = typeof req.body?.adminNotes === 'string' ? req.body.adminNotes.trim().slice(0, 500) : '';
  resetReq.status = 'Rejected';
  resetReq.handledBy = req.user.id;
  resetReq.handledAt = new Date();
  resetReq.adminNotes = adminNotes;
  await resetReq.save();

  await AuditLog.create({
    action: 'ADMIN_REJECT_PASSWORD_RESET',
    entityType: 'PasswordResetRequest',
    entityId: resetReq._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip,
    details: {
      targetEmail: resetReq.userEmail,
      targetRole: resetReq.userRole,
      adminNotes
    }
  });

  const populated = await PasswordResetRequest.findById(resetReq._id)
    .populate('userId', 'name email role department isActive phone')
    .populate('handledBy', 'name email');

  return ApiResponse.success(res, populated, 'Password reset request rejected');
});

const adminResetUserPassword = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return ApiResponse.error(res, 'Invalid user ID', 400);
  }

  const user = await User.findById(req.params.id);
  if (!user) return ApiResponse.error(res, 'User not found', 404);
  if (user.role === 'Candidate') {
    return ApiResponse.error(res, 'Candidates reset their own passwords via the Forgot Password email link.', 400);
  }

  const suppliedPassword = req.body.newPassword !== undefined && req.body.newPassword !== null && req.body.newPassword !== ''
    ? String(req.body.newPassword)
    : req.body.password !== undefined && req.body.password !== null && req.body.password !== ''
      ? String(req.body.password)
      : '';
  const usingGenerated = !suppliedPassword && req.body.generateRandom === true;
  const plainPassword = suppliedPassword || (usingGenerated ? generateStrongPassword(12) : '');

  if (plainPassword.length < 6) {
    return ApiResponse.error(res, 'New password must be at least 6 characters', 400);
  }

  user.password = await bcrypt.hash(plainPassword, 10);
  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  await user.save();

  const shouldEmail = req.body.sendEmail !== false;
  let emailDelivery = { sent: false, mode: 'skipped', to: user.email, error: null };
  let deliveryStatus = 'NotSent';

  if (shouldEmail) {
    const sent = await sendAdminResetPasswordEmail(user, plainPassword);
    deliveryStatus = sent.deliveryStatus;
    emailDelivery = {
      sent: sent.emailResult.sent,
      mode: sent.emailResult.mode,
      to: user.email,
      error: sent.emailResult.error || null
    };
  }

  const adminNotes = typeof req.body.adminNotes === 'string' ? req.body.adminNotes.trim().slice(0, 500) : '';
  await PasswordResetRequest.updateMany(
    { userId: user._id, status: 'Pending' },
    {
      $set: {
        status: 'Completed',
        handledBy: req.user.id,
        handledAt: new Date(),
        adminNotes: adminNotes || 'Reset directly by Administrator',
        emailDeliveryStatus: deliveryStatus
      }
    }
  );

  await createNotification({
    userId: user._id,
    recipientEmail: user.email,
    title: 'Password Reset Completed',
    message: shouldEmail
      ? 'Your password has been reset by the System Administrator and sent to your registered email address.'
      : 'Your password has been reset by the System Administrator.',
    type: 'INFO',
    link: '/login',
    relatedEntityType: 'User',
    relatedEntityId: user._id.toString()
  });

  await AuditLog.create({
    action: 'ADMIN_RESET_USER_PASSWORD',
    entityType: 'User',
    entityId: user._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip,
    details: {
      targetEmail: user.email,
      targetRole: user.role,
      emailDeliveryStatus: deliveryStatus,
      sendEmail: shouldEmail
    }
  });

  const responseData = {
    user: sanitizeUser(user),
    emailDelivery
  };
  if (usingGenerated) {
    responseData.generatedPassword = plainPassword;
  }

  const message = !shouldEmail
    ? `Password updated for ${user.email}`
    : emailDelivery.sent
      ? `Password updated and sent to ${user.email}`
      : `Password updated, but email delivery failed (${emailDelivery.error || 'SMTP error'})`;

  return ApiResponse.success(res, responseData, message);
});

const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const hashedToken = crypto.createHash('sha256').update(String(token)).digest('hex');

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: new Date() }
  });
  if (!user) return ApiResponse.error(res, 'Reset token is invalid or expired', 400);
  if (user.isActive === false) {
    return ApiResponse.error(res, 'Account is deactivated. Contact administrator.', 403);
  }

  user.password = await bcrypt.hash(password, 10);
  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  await user.save();

  await AuditLog.create({
    action: 'PASSWORD_RESET',
    entityType: 'User',
    entityId: user._id.toString(),
    performedBy: user.email,
    userRole: user.role,
    ipAddress: req.ip
  });

  return ApiResponse.success(res, null, 'Password has been reset successfully');
});

const getUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (typeof req.query.role === 'string' && req.query.role.trim()) {
    filter.role = req.query.role.trim();
  }
  if (req.query.isActive === 'true' || String(req.query.status || '').toLowerCase() === 'active') {
    filter.isActive = true;
  } else if (req.query.isActive === 'false' || String(req.query.status || '').toLowerCase() === 'inactive') {
    filter.isActive = false;
  }
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const regex = new RegExp(escapeRegExp(req.query.search.trim()), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { department: regex }];
  }

  const users = await User.find(filter)
    .select('-password -resetPasswordToken -resetPasswordExpires')
    .sort({ createdAt: -1, name: 1 });
  return ApiResponse.success(res, users);
});

const updateStaffUser = asyncHandler(async (req, res) => {
  const { name, role, department, phone, isActive, password, skills, bio, sendPasswordEmail } = req.body || {};
  const user = await User.findById(req.params.id);
  if (!user) return ApiResponse.error(res, 'User not found', 404);

  if (req.user.id === user._id.toString()) {
    if (isActive === false) {
      return ApiResponse.error(res, 'You cannot deactivate your own active account', 400);
    }
    if (role !== undefined && role !== 'Admin') {
      return ApiResponse.error(res, 'You cannot remove your own Admin role', 400);
    }
  }

  if (role !== undefined && !ALLOWED_ROLES.includes(role)) {
    return ApiResponse.error(res, `Invalid role specified. Allowed: ${ALLOWED_ROLES.join(', ')}`, 400);
  }

  if (name !== undefined) {
    const trimmedName = String(name).trim();
    if (!trimmedName) {
      return ApiResponse.error(res, 'Name cannot be empty', 400);
    }
    user.name = trimmedName;
  }

  const nextRole = role !== undefined ? role : user.role;
  const nextDepartment = department !== undefined ? String(department).trim() : (user.department || '').trim();

  if (nextRole === 'DepartmentLead' && !nextDepartment) {
    return ApiResponse.error(res, 'Department is required for DepartmentLead accounts', 400);
  }

  let passwordUpdated = false;
  if (password !== undefined && password !== null && password !== '') {
    if (user.role === 'Candidate') {
      return ApiResponse.error(
        res,
        'Admin cannot set or send passwords for Candidate accounts. Candidates reset their own passwords via Forgot Password.',
        400
      );
    }
    if (typeof password !== 'string' || password.length < 6) {
      return ApiResponse.error(res, 'Password must be at least 6 characters', 400);
    }
    user.password = await bcrypt.hash(password, 10);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    passwordUpdated = true;
  }

  user.role = nextRole;
  if (department !== undefined) user.department = nextDepartment;
  if (phone !== undefined) user.phone = typeof phone === 'string' ? phone.trim() : '';
  if (skills !== undefined) user.skills = parseSkills(skills);
  if (bio !== undefined) user.bio = typeof bio === 'string' ? bio.trim() : '';
  if (typeof isActive === 'boolean') user.isActive = isActive;

  await user.save();

  let emailDelivery = null;
  let deliveryStatus = 'NotSent';
  if (passwordUpdated && sendPasswordEmail === true) {
    const sent = await sendAdminResetPasswordEmail(user, password);
    deliveryStatus = sent.deliveryStatus;
    emailDelivery = {
      sent: sent.emailResult.sent,
      mode: sent.emailResult.mode,
      to: user.email,
      error: sent.emailResult.error || null
    };

    await PasswordResetRequest.updateMany(
      { userId: user._id, status: 'Pending' },
      {
        $set: {
          status: 'Completed',
          handledBy: req.user.id,
          handledAt: new Date(),
          adminNotes: 'Password updated by Admin from User Management',
          emailDeliveryStatus: deliveryStatus
        }
      }
    );
  }

  await AuditLog.create({
    action: 'UPDATE_STAFF_USER',
    entityType: 'User',
    entityId: user._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip,
    details: {
      role: user.role,
      department: user.department,
      isActive: user.isActive,
      passwordUpdated,
      emailDeliveryStatus: deliveryStatus
    }
  });

  const payload = sanitizeUser(user);
  if (emailDelivery) {
    payload.emailDelivery = emailDelivery;
  }

  return ApiResponse.success(res, payload, 'User updated successfully');
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || !currentPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
    return ApiResponse.error(res, 'Current password and new password (min 6 chars) are required', 400);
  }

  const user = await User.findById(req.user.id);
  if (!user) return ApiResponse.error(res, 'User not found', 404);

  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) return ApiResponse.error(res, 'Current password is incorrect', 400);

  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();

  await AuditLog.create({
    action: 'CHANGE_PASSWORD',
    entityType: 'User',
    entityId: user._id.toString(),
    performedBy: user.email,
    userRole: user.role,
    ipAddress: req.ip
  });

  return ApiResponse.success(res, null, 'Password updated successfully');
});

const deleteUser = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return ApiResponse.error(res, 'Invalid user ID', 400);
  }

  const user = await User.findById(req.params.id);
  if (!user) return ApiResponse.error(res, 'User not found', 404);

  if (req.user.id === user._id.toString()) {
    return ApiResponse.error(res, 'You cannot delete your own active account', 400);
  }

  if (user.role === 'Admin') {
    const otherAdmins = await User.countDocuments({
      role: 'Admin',
      isActive: { $ne: false },
      _id: { $ne: user._id }
    });
    if (otherAdmins === 0) {
      return ApiResponse.error(res, 'Cannot delete the last active System Administrator account', 400);
    }
  }

  await PasswordResetRequest.deleteMany({ userId: user._id });
  await Notification.deleteMany({ userId: user._id });

  let deletedApplicationsCount = 0;
  if (user.role === 'Candidate') {
    const apps = await Application.find({
      $or: [{ candidateId: user._id }, { candidateEmail: user.email }]
    }).select('_id cvFileUrl');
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
    const appDel = await Application.deleteMany({
      $or: [{ candidateId: user._id }, { candidateEmail: user.email }]
    });
    deletedApplicationsCount = appDel.deletedCount || 0;
  }

  await User.findByIdAndDelete(user._id);

  await AuditLog.create({
    action: 'DELETE_USER',
    entityType: 'User',
    entityId: user._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip,
    details: {
      deletedEmail: user.email,
      deletedRole: user.role,
      deletedDepartment: user.department,
      deletedApplicationsCount
    }
  });

  return ApiResponse.success(
    res,
    { id: user._id, deletedApplicationsCount },
    'User account deleted successfully'
  );
});

const deletePasswordResetRequest = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return ApiResponse.error(res, 'Invalid password reset request ID', 400);
  }

  const resetReq = await PasswordResetRequest.findById(req.params.id);
  if (!resetReq) return ApiResponse.error(res, 'Password reset request not found', 404);

  await Notification.deleteMany({
    relatedEntityType: 'PasswordResetRequest',
    relatedEntityId: resetReq._id.toString()
  });

  await PasswordResetRequest.findByIdAndDelete(resetReq._id);

  await AuditLog.create({
    action: 'DELETE_PASSWORD_RESET_REQUEST',
    entityType: 'PasswordResetRequest',
    entityId: resetReq._id.toString(),
    performedBy: req.user?.email || req.user?.id,
    userRole: req.user?.role,
    ipAddress: req.ip,
    details: {
      targetEmail: resetReq.userEmail,
      status: resetReq.status
    }
  });

  return ApiResponse.success(res, { id: resetReq._id }, 'Password reset request deleted');
});

module.exports = {
  register,
  createStaffUser,
  login,
  getProfile,
  updateProfile,
  forgotPassword,
  resetPassword,
  getPasswordResetRequests,
  completePasswordResetRequest,
  rejectPasswordResetRequest,
  deletePasswordResetRequest,
  adminResetUserPassword,
  getUsers,
  updateStaffUser,
  deleteUser,
  changePassword
};