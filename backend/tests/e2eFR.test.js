require('dotenv').config();
process.env.SMTP_HOST = ''; // Keep automated E2E tests in fast development-mock email mode (dotenv won't overwrite empty string)
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const connectDB = require('../config/database');
const app = require('../server');
const Vacancy = require('../models/Vacancy');
const VacancyRequest = require('../models/VacancyRequest');
const Application = require('../models/Application');
const Notification = require('../models/Notification');
const User = require('../models/User');
const PasswordResetRequest = require('../models/PasswordResetRequest');

const api = (server, method, urlPath, { token, body, isMultipart } = {}) =>
  new Promise((resolve, reject) => {
    const addr = server.address();
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload = body;
    if (body && !isMultipart) {
      payload = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    } else if (isMultipart) {
      headers['Content-Type'] = isMultipart.contentType;
      headers['Content-Length'] = payload.length;
    }

    const req = http.request({ hostname: '127.0.0.1', port: addr.port, path: urlPath, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        const text = buf.toString('utf8');
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(text), raw: buf });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, body: text, raw: buf });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });

const createTestPDFBuffer = (text) =>
  new Promise((resolve, reject) => {
    const { PDFDocument } = require('pdfkit');
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fontSize(12).text(text);
    doc.end();
  });

const buildMultipartCV = (fields, fileField, filename, fileBuf, mimeType) => {
  const boundary = '----SurgeTestBoundary' + Date.now();
  const parts = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${fileField}"; filename="${filename}"\r\nContent-Type: ${mimeType}\r\n\r\n`
    )
  );
  parts.push(fileBuf);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));
  return { payload: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
};

(async () => {
  await connectDB();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  let createdVacancyId = null;
  let createdReqId = null;
  let createdAiVacancyId = null;
  let createdAppId = null;
  let createdStaffId = null;
  let createdCandidateId = null;
  let createdResetReqIds = [];
  let uploadedFilename = null;

  try {
    const login = async (email, password = 'Password123!') => {
      const r = await api(server, 'POST', '/api/auth/login', { body: { email, password } });
      assert.strictEqual(r.status, 200, `Login failed for ${email}: ${JSON.stringify(r.body)}`);
      return r.body.data;
    };

    const hrAuth = await login('hr@surge.global');
    const adminAuth = await login('admin@surgeglobal.demo');
    const engLeadAuth = await login('engineering.lead@surge.global');
    const designLeadAuth = await login('design.lead@surge.global');
    const candAuth = await login('candidate@surgeglobal.demo');

    const hrToken = hrAuth.token;
    const adminToken = adminAuth.token;
    const engLeadToken = engLeadAuth.token;
    const designLeadToken = designLeadAuth.token;
    const candToken = candAuth.token;

    // ------------------------------------------------------------------
    // 1. Admin User Management & Strict Scope Enforcement
    // ------------------------------------------------------------------
    // Admin CANNOT create vacancies or access HR applications/screening
    const adminVacAttempt = await api(server, 'POST', '/api/vacancies', {
      token: adminToken,
      body: { title: 'Blocked', department: 'Engineering', responsibilities: 'Should fail' }
    });
    assert.strictEqual(adminVacAttempt.status, 403);

    const adminAppsAttempt = await api(server, 'GET', '/api/applications', { token: adminToken });
    assert.strictEqual(adminAppsAttempt.status, 403);

    // Admin CANNOT deactivate or demote themselves
    const selfDeactivate = await api(server, 'PUT', `/api/auth/users/${adminAuth.user.id}`, {
      token: adminToken,
      body: { isActive: false }
    });
    assert.strictEqual(selfDeactivate.status, 400);

    const selfDemote = await api(server, 'PUT', `/api/auth/users/${adminAuth.user.id}`, {
      token: adminToken,
      body: { role: 'HR' }
    });
    assert.strictEqual(selfDemote.status, 400);

    // Creating DepartmentLead without department MUST fail (400)
    const missingDeptEmail = `e2e.nodept.${Date.now()}@surgeglobal.demo`;
    const missingDeptRes = await api(server, 'POST', '/api/auth/users', {
      token: adminToken,
      body: { name: 'No Dept Lead', email: missingDeptEmail, password: 'Password123!', role: 'DepartmentLead', department: '   ' }
    });
    assert.strictEqual(missingDeptRes.status, 400);

    // Admin creates a DepartmentLead with department
    const staffEmail = `e2e.qalead.${Date.now()}@surgeglobal.demo`;
    const staffRes = await api(server, 'POST', '/api/auth/users', {
      token: adminToken,
      body: { name: 'E2E QA Lead', email: staffEmail, password: 'Password123!', role: 'DepartmentLead', department: 'Quality Assurance', phone: '+94770001122' }
    });
    assert.strictEqual(staffRes.status, 201, JSON.stringify(staffRes.body));
    createdStaffId = staffRes.body.data._id;
    assert.strictEqual(staffRes.body.data.role, 'DepartmentLead');
    assert.strictEqual(staffRes.body.data.department, 'Quality Assurance');

    // Search & role filter on GET /api/auth/users
    const searchRes = await api(server, 'GET', `/api/auth/users?role=DepartmentLead&search=${encodeURIComponent(staffEmail)}`, {
      token: adminToken
    });
    assert.strictEqual(searchRes.status, 200);
    assert.strictEqual(searchRes.body.data.length, 1);
    assert.strictEqual(searchRes.body.data[0].email, staffEmail);

    // Updating DepartmentLead to blank department MUST fail (400)
    const blankDeptUpdate = await api(server, 'PUT', `/api/auth/users/${createdStaffId}`, {
      token: adminToken,
      body: { department: '' }
    });
    assert.strictEqual(blankDeptUpdate.status, 400);

    // Short password reset MUST fail (400)
    const shortPwdUpdate = await api(server, 'PUT', `/api/auth/users/${createdStaffId}`, {
      token: adminToken,
      body: { password: '123' }
    });
    assert.strictEqual(shortPwdUpdate.status, 400);

    // Valid update + password reset + deactivate -> login blocked -> reactivate -> login succeeds
    const validUpdate = await api(server, 'PUT', `/api/auth/users/${createdStaffId}`, {
      token: adminToken,
      body: { name: 'E2E QA Lead Updated', password: 'NewPassword123!', isActive: false }
    });
    assert.strictEqual(validUpdate.status, 200);
    assert.strictEqual(validUpdate.body.data.isActive, false);

    const blockedLogin = await api(server, 'POST', '/api/auth/login', {
      body: { email: staffEmail, password: 'NewPassword123!' }
    });
    assert.strictEqual(blockedLogin.status, 403);

    const reactivateRes = await api(server, 'PUT', `/api/auth/users/${createdStaffId}`, {
      token: adminToken,
      body: { isActive: true }
    });
    assert.strictEqual(reactivateRes.status, 200);

    const reactivatedAuth = await login(staffEmail, 'NewPassword123!');
    assert.strictEqual(reactivatedAuth.user.department, 'Quality Assurance');

    // ------------------------------------------------------------------
    // 2. FR01 + FR02: Vacancy Creation, Department Lead Isolation, Reject -> Fix & Resubmit -> Approve -> Publish
    // ------------------------------------------------------------------
    const vRes = await api(server, 'POST', '/api/vacancies', {
      token: hrToken,
      body: {
        title: 'E2E Test Cloud Architect',
        department: 'Software Engineering',
        responsibilities: 'Design resilient cloud systems',
        requiredSkills: ['AWS', 'Docker', 'Node.js'],
        preferredSkills: ['Kubernetes'],
        experienceYears: 5
      }
    });
    assert.strictEqual(vRes.status, 201);
    createdVacancyId = vRes.body.data._id;
    assert.strictEqual(vRes.body.data.status, 'Pending');

    // DepartmentLead isolation: engineering.lead sees ONLY Software Engineering even when trying ?department=Creative Services & Design
    const engList = await api(server, 'GET', '/api/vacancies?department=Creative%20Services%20%26%20Design', { token: engLeadToken });
    assert.strictEqual(engList.status, 200);
    assert.ok(engList.body.data.length > 0);
    assert.ok(engList.body.data.every((v) => v.department.trim().toLowerCase() === 'software engineering'));
    assert.ok(engList.body.data.some((v) => v._id === createdVacancyId));

    // design.lead CANNOT see Software Engineering vacancy in list or by ID, cannot edit or review it
    const designList = await api(server, 'GET', '/api/vacancies?department=Software%20Engineering', { token: designLeadToken });
    assert.strictEqual(designList.status, 200);
    assert.ok(designList.body.data.every((v) => v.department.trim().toLowerCase() === 'creative services & design'));
    assert.ok(!designList.body.data.some((v) => v._id === createdVacancyId));

    const designGetById = await api(server, 'GET', `/api/vacancies/${createdVacancyId}`, { token: designLeadToken });
    assert.strictEqual(designGetById.status, 403);

    const designEdit = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}`, {
      token: designLeadToken,
      body: { salaryRange: '$9,999' }
    });
    assert.strictEqual(designEdit.status, 403);

    const designApprove = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}/status`, {
      token: designLeadToken,
      body: { status: 'Approved' }
    });
    assert.strictEqual(designApprove.status, 403);

    // engineering.lead CANNOT change vacancy's department to Creative Services & Design
    const changeDeptAttempt = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}`, {
      token: engLeadToken,
      body: { department: 'Creative Services & Design' }
    });
    assert.strictEqual(changeDeptAttempt.status, 403);

    // HR and Admin CANNOT approve or reject
    const hrApproveAttempt = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}/status`, {
      token: hrToken,
      body: { status: 'Approved' }
    });
    assert.strictEqual(hrApproveAttempt.status, 403);

    const adminApproveAttempt = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}/status`, {
      token: adminToken,
      body: { status: 'Approved' }
    });
    assert.strictEqual(adminApproveAttempt.status, 403);

    // Reject MUST require non-empty approvalComments (>= 5 chars)
    const blankReject = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}/status`, {
      token: engLeadToken,
      body: { status: 'Rejected', approvalComments: '   ' }
    });
    assert.strictEqual(blankReject.status, 400);

    const shortReject = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}/status`, {
      token: engLeadToken,
      body: { status: 'Rejected', approvalComments: 'No' }
    });
    assert.strictEqual(shortReject.status, 400);

    // eng.lead rejects with detailed reason
    const rejectReason = 'Please include Terraform experience and specify on-call rotation expectations.';
    const rejectRes = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}/status`, {
      token: engLeadToken,
      body: { status: 'Rejected', approvalComments: rejectReason }
    });
    assert.strictEqual(rejectRes.status, 200);
    assert.strictEqual(rejectRes.body.data.status, 'Rejected');
    assert.strictEqual(rejectRes.body.data.approvalComments, rejectReason);

    // HR views rejection comment, edits vacancy and resubmits via PUT with resubmit: true
    const hrViewRejected = await api(server, 'GET', `/api/vacancies/${createdVacancyId}`, { token: hrToken });
    assert.strictEqual(hrViewRejected.status, 200);
    assert.strictEqual(hrViewRejected.body.data.approvalComments, rejectReason);

    const hrResubmitRes = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}`, {
      token: hrToken,
      body: {
        responsibilities: 'Design resilient cloud systems using Terraform and participate in on-call rotation',
        resubmit: true
      }
    });
    assert.strictEqual(hrResubmitRes.status, 200);
    assert.strictEqual(hrResubmitRes.body.data.status, 'Pending');

    // eng.lead edits a field on own-department vacancy (allowed) and approves
    const engEditRes = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}`, {
      token: engLeadToken,
      body: { salaryRange: '$4,200 - $5,600 / month' }
    });
    assert.strictEqual(engEditRes.status, 200);
    assert.strictEqual(engEditRes.body.data.salaryRange, '$4,200 - $5,600 / month');

    const approveRes = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}/status`, {
      token: engLeadToken,
      body: { status: 'Approved', approvalComments: 'Approved by Engineering Lead' }
    });
    assert.strictEqual(approveRes.status, 200);
    assert.strictEqual(approveRes.body.data.status, 'Approved');

    // eng.lead CANNOT publish or close
    const leadPublishAttempt = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}/status`, {
      token: engLeadToken,
      body: { status: 'Published' }
    });
    assert.strictEqual(leadPublishAttempt.status, 403);

    // HR publishes Approved vacancy
    const pubRes = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}/status`, {
      token: hrToken,
      body: { status: 'Published' }
    });
    assert.strictEqual(pubRes.status, 200);
    assert.strictEqual(pubRes.body.data.status, 'Published');

    // Public careers only lists Published
    const pubList = await api(server, 'GET', '/api/vacancies');
    assert.strictEqual(pubList.status, 200);
    assert.ok(pubList.body.data.every((v) => v.status === 'Published'));

    // ------------------------------------------------------------------
    // 3. FR03 + FR04 + FR05: Candidate Apply, AI Screening, HR Shortlisting
    // ------------------------------------------------------------------
    const pdfBuf = await createTestPDFBuffer(
      'E2E Candidate Profile. 6 years of experience in AWS, Docker, Node.js, and Kubernetes architecture. Built scalable cloud platforms.'
    );
    const mp = buildMultipartCV(
      {
        vacancyId: createdVacancyId,
        candidateName: 'E2E Candidate',
        candidateEmail: 'candidate@surgeglobal.demo'
      },
      'cv',
      'e2e-cv.pdf',
      pdfBuf,
      'application/pdf'
    );
    const submitRes = await api(server, 'POST', '/api/applications', {
      token: candToken,
      body: mp.payload,
      isMultipart: mp
    });
    assert.strictEqual(submitRes.status, 201, JSON.stringify(submitRes.body));
    createdAppId = submitRes.body.data._id;
    uploadedFilename = path.basename(submitRes.body.data.cvFileUrl);
    assert.strictEqual(submitRes.body.data.status, 'Screened'); // Human-in-the-loop: never auto-shortlisted
    assert.ok(submitRes.body.data.aiScore >= 85);

    // Security check: CV file is protected via authorised endpoint and NOT public /uploads
    const staticCheck = await api(server, 'GET', `/uploads/cvs/${uploadedFilename}`);
    assert.strictEqual(staticCheck.status, 404);
    const cvDownload = await api(server, 'GET', `/api/applications/${createdAppId}/cv`, { token: hrToken });
    assert.strictEqual(cvDownload.status, 200);
    const adminCvAttempt = await api(server, 'GET', `/api/applications/${createdAppId}/cv`, { token: adminToken });
    assert.strictEqual(adminCvAttempt.status, 403);
    const leadCvAttempt = await api(server, 'GET', `/api/applications/${createdAppId}/cv`, { token: engLeadToken });
    assert.strictEqual(leadCvAttempt.status, 403);

    // AI Screening ranked list: HR only
    const hrScreening = await api(server, 'GET', `/api/screening/vacancy/${createdVacancyId}`, { token: hrToken });
    assert.strictEqual(hrScreening.status, 200);
    const adminScreening = await api(server, 'GET', `/api/screening/vacancy/${createdVacancyId}`, { token: adminToken });
    assert.strictEqual(adminScreening.status, 403);

    // FR05: HR Shortlisting (manual human decision)
    const shortlistRes = await api(server, 'PUT', `/api/applications/${createdAppId}/status`, {
      token: hrToken,
      body: { status: 'Shortlisted', hrNotes: 'Strong cloud skills' }
    });
    assert.strictEqual(shortlistRes.status, 200);
    assert.strictEqual(shortlistRes.body.data.status, 'Shortlisted');

    // HR closes vacancy -> Closed cannot be edited
    const closeRes = await api(server, 'DELETE', `/api/vacancies/${createdVacancyId}`, { token: hrToken });
    assert.strictEqual(closeRes.status, 200);
    assert.strictEqual(closeRes.body.data.status, 'Closed');

    const editClosed = await api(server, 'PUT', `/api/vacancies/${createdVacancyId}`, {
      token: hrToken,
      body: { title: 'Should Fail' }
    });
    assert.strictEqual(editClosed.status, 400);

    // ------------------------------------------------------------------
    // 4. Dept Lead Hiring Request -> HR AI Draft -> HR Edit/Create -> Dept Lead Reject/Approve -> Publish
    // ------------------------------------------------------------------
    // Cross-department request submission blocked (403)
    const crossDeptReq = await api(server, 'POST', '/api/vacancy-requests', {
      token: engLeadToken,
      body: {
        roleTitle: 'Cross Dept Attempt',
        department: 'Creative Services & Design',
        requirementDescription: 'Should be rejected because Software Engineering Lead cannot request for Creative Services & Design.'
      }
    });
    assert.strictEqual(crossDeptReq.status, 403);

    // Short requirement description blocked (400)
    const shortReq = await api(server, 'POST', '/api/vacancy-requests', {
      token: engLeadToken,
      body: { roleTitle: 'Short Brief', requirementDescription: 'Too short' }
    });
    assert.strictEqual(shortReq.status, 400);

    // engineering.lead submits a realistic hiring requirement brief
    const createReqRes = await api(server, 'POST', '/api/vacancy-requests', {
      token: engLeadToken,
      body: {
        roleTitle: 'E2E Platform Security Engineer',
        requirementDescription:
          'Need an engineer to build OAuth2/JWT APIs in Node.js and TypeScript, harden MongoDB, and run automated security checks. Preferred: Docker, AWS, 4+ years experience.',
        location: 'Colombo / Hybrid',
        employmentType: 'Full-Time',
        salaryRange: '$3,600 - $4,900 / month'
      }
    });
    assert.strictEqual(createReqRes.status, 201, JSON.stringify(createReqRes.body));
    createdReqId = createReqRes.body.data._id;
    assert.strictEqual(createReqRes.body.data.department, 'Software Engineering');
    assert.strictEqual(createReqRes.body.data.status, 'Submitted');

    // Department isolation on GET /api/vacancy-requests & GET /api/vacancy-requests/:id
    const engReqs = await api(server, 'GET', '/api/vacancy-requests?department=Creative%20Services%20%26%20Design', { token: engLeadToken });
    assert.strictEqual(engReqs.status, 200);
    assert.ok(engReqs.body.data.every((r) => r.department.trim().toLowerCase() === 'software engineering'));
    assert.ok(engReqs.body.data.some((r) => r._id === createdReqId));

    const designReqs = await api(server, 'GET', '/api/vacancy-requests?department=Software%20Engineering', { token: designLeadToken });
    assert.strictEqual(designReqs.status, 200);
    assert.ok(!designReqs.body.data.some((r) => r._id === createdReqId));

    const designReqById = await api(server, 'GET', `/api/vacancy-requests/${createdReqId}`, { token: designLeadToken });
    assert.strictEqual(designReqById.status, 403);

    // DepartmentLead cannot run AI generation
    const leadGenAttempt = await api(server, 'POST', `/api/vacancy-requests/${createdReqId}/generate`, { token: engLeadToken });
    assert.strictEqual(leadGenAttempt.status, 403);

    // HR lists requests & generates AI vacancy draft from the Department Lead's brief
    const hrReqs = await api(server, 'GET', '/api/vacancy-requests?status=Submitted&search=Security', { token: hrToken });
    assert.strictEqual(hrReqs.status, 200);
    assert.ok(hrReqs.body.data.some((r) => r._id === createdReqId));

    const genRes = await api(server, 'POST', `/api/vacancy-requests/${createdReqId}/generate`, { token: hrToken });
    assert.strictEqual(genRes.status, 200, JSON.stringify(genRes.body));
    const { request: updatedReq, draft } = genRes.body.data;
    assert.strictEqual(updatedReq.status, 'DraftGenerated');
    assert.strictEqual(draft.department, 'Software Engineering');
    assert.strictEqual(draft.salaryRange, '$3,600 - $4,900 / month');
    assert.strictEqual(draft.location, 'Colombo / Hybrid');
    assert.strictEqual(draft.employmentType, 'Full-Time');
    assert.ok(draft.description && draft.description.length > 20);
    assert.ok(draft.responsibilities && draft.responsibilities.length > 20);
    assert.ok(Array.isArray(draft.requiredSkills) && draft.requiredSkills.length > 0);
    assert.ok(Array.isArray(draft.preferredSkills));
    const draftReqLower = new Set(draft.requiredSkills.map((s) => s.toLowerCase()));
    assert.ok(draft.preferredSkills.every((s) => !draftReqLower.has(s.toLowerCase())));

    // Mismatched department when linking requestId must fail (400)
    const wrongDeptLink = await api(server, 'POST', '/api/vacancies', {
      token: hrToken,
      body: {
        title: draft.title,
        department: 'Creative Services & Design',
        responsibilities: draft.responsibilities,
        requiredSkills: draft.requiredSkills,
        preferredSkills: draft.preferredSkills,
        requestId: createdReqId,
        aiGenerated: true
      }
    });
    assert.strictEqual(wrongDeptLink.status, 400);

    // HR reviews, edits AI draft, and submits linked vacancy for Department Lead approval
    const createFromAiRes = await api(server, 'POST', '/api/vacancies', {
      token: hrToken,
      body: {
        title: `${draft.title} (HR Reviewed)`,
        department: draft.department,
        location: draft.location,
        employmentType: draft.employmentType,
        salaryRange: draft.salaryRange,
        description: draft.description,
        responsibilities: draft.responsibilities,
        requiredSkills: [...draft.requiredSkills, 'OWASP'],
        preferredSkills: draft.preferredSkills,
        experienceYears: draft.experienceYears,
        requestId: createdReqId,
        aiGenerated: true
      }
    });
    assert.strictEqual(createFromAiRes.status, 201, JSON.stringify(createFromAiRes.body));
    createdAiVacancyId = createFromAiRes.body.data._id;
    assert.strictEqual(createFromAiRes.body.data.status, 'Pending');
    assert.strictEqual(createFromAiRes.body.data.aiGenerated, true);
    assert.strictEqual(createFromAiRes.body.data.requestId, createdReqId);

    // Request is now VacancyCreated & linked to vacancyId
    const reqAfterCreate = await api(server, 'GET', `/api/vacancy-requests/${createdReqId}`, { token: hrToken });
    assert.strictEqual(reqAfterCreate.status, 200);
    assert.strictEqual(reqAfterCreate.body.data.status, 'VacancyCreated');
    assert.strictEqual(reqAfterCreate.body.data.vacancyId._id, createdAiVacancyId);

    // Duplicate vacancy creation or AI regeneration on VacancyCreated request must return 409
    const dupVacAttempt = await api(server, 'POST', '/api/vacancies', {
      token: hrToken,
      body: {
        title: 'Duplicate Attempt',
        department: 'Software Engineering',
        responsibilities: 'Should fail with 409',
        requestId: createdReqId
      }
    });
    assert.strictEqual(dupVacAttempt.status, 409);

    const regenAfterCreated = await api(server, 'POST', `/api/vacancy-requests/${createdReqId}/generate`, { token: hrToken });
    assert.strictEqual(regenAfterCreated.status, 409);

    // Dept Lead reviews AI-generated vacancy -> Reject -> HR revises & resubmits -> Approve -> HR Publishes
    const aiRejectRes = await api(server, 'PUT', `/api/vacancies/${createdAiVacancyId}/status`, {
      token: engLeadToken,
      body: { status: 'Rejected', approvalComments: 'Please mention incident response drill participation.' }
    });
    assert.strictEqual(aiRejectRes.status, 200);
    assert.strictEqual(aiRejectRes.body.data.status, 'Rejected');

    const aiResubmitRes = await api(server, 'PUT', `/api/vacancies/${createdAiVacancyId}`, {
      token: hrToken,
      body: {
        responsibilities: `${draft.responsibilities}\n- Participate in quarterly security incident response drills.`,
        resubmit: true
      }
    });
    assert.strictEqual(aiResubmitRes.status, 200);
    assert.strictEqual(aiResubmitRes.body.data.status, 'Pending');

    const aiApproveRes = await api(server, 'PUT', `/api/vacancies/${createdAiVacancyId}/status`, {
      token: engLeadToken,
      body: { status: 'Approved', approvalComments: 'Looks great — approved!' }
    });
    assert.strictEqual(aiApproveRes.status, 200);
    assert.strictEqual(aiApproveRes.body.data.status, 'Approved');

    const aiPublishRes = await api(server, 'PUT', `/api/vacancies/${createdAiVacancyId}/status`, {
      token: hrToken,
      body: { status: 'Published' }
    });
    assert.strictEqual(aiPublishRes.status, 200);
    assert.strictEqual(aiPublishRes.body.data.status, 'Published');

    const publicAfterAiPub = await api(server, 'GET', '/api/vacancies');
    assert.strictEqual(publicAfterAiPub.status, 200);
    assert.ok(publicAfterAiPub.body.data.some((v) => v._id === createdAiVacancyId));

    // Ad-hoc HR AI vacancy generation endpoint
    const adhocGenRes = await api(server, 'POST', '/api/vacancies/generate-ai', {
      token: hrToken,
      body: {
        roleTitle: 'Frontend Performance Engineer',
        department: 'Software Engineering',
        requirementDescription:
          'Need a React and TypeScript specialist with 3+ years experience to optimize web vitals and accessibility. Nice to have: Next.js, Playwright.'
      }
    });
    assert.strictEqual(adhocGenRes.status, 200, JSON.stringify(adhocGenRes.body));
    assert.strictEqual(adhocGenRes.body.data.department, 'Software Engineering');
    assert.ok(adhocGenRes.body.data.requiredSkills.length > 0);

    // ------------------------------------------------------------------
    // 5. Admin Candidate Management & Admin-Assisted Forgot Password Workflow
    // ------------------------------------------------------------------
    const candEmail = `e2e.cand.${Date.now()}@surgeglobal.demo`;
    const createCandRes = await api(server, 'POST', '/api/auth/users', {
      token: adminToken,
      body: {
        name: 'E2E Managed Candidate',
        email: candEmail,
        password: 'InitialCandPass1!',
        role: 'Candidate',
        phone: '+94771112233',
        skills: ['React', 'TypeScript']
      }
    });
    assert.strictEqual(createCandRes.status, 201, JSON.stringify(createCandRes.body));
    createdCandidateId = createCandRes.body.data._id;
    assert.strictEqual(createCandRes.body.data.role, 'Candidate');
    assert.strictEqual(createCandRes.body.data.department, 'External');

    const editCandRes = await api(server, 'PUT', `/api/auth/users/${createdCandidateId}`, {
      token: adminToken,
      body: {
        name: 'E2E Managed Candidate Updated',
        skills: 'React, TypeScript, Node.js',
        bio: 'Updated by Admin'
      }
    });
    assert.strictEqual(editCandRes.status, 200);
    assert.strictEqual(editCandRes.body.data.bio, 'Updated by Admin');
    assert.ok(editCandRes.body.data.skills.includes('Node.js'));

    // Admin CANNOT set or send passwords for Candidate accounts (400)
    const adminEditCandPwd = await api(server, 'PUT', `/api/auth/users/${createdCandidateId}`, {
      token: adminToken,
      body: { password: 'ShouldBeBlocked1!' }
    });
    assert.strictEqual(adminEditCandPwd.status, 400);

    const adminResetCandDirect = await api(server, 'POST', `/api/auth/users/${createdCandidateId}/reset-password`, {
      token: adminToken,
      body: { newPassword: 'ShouldBeBlocked1!', sendEmail: true }
    });
    assert.strictEqual(adminResetCandDirect.status, 400);

    // Candidate submits forgot-password request -> automatic self-service email link (NO Admin queue)
    const candForgotRes = await api(server, 'POST', '/api/auth/forgot-password', {
      body: { email: candEmail, reason: 'Locked out before interview' }
    });
    assert.strictEqual(candForgotRes.status, 200, JSON.stringify(candForgotRes.body));
    assert.strictEqual(candForgotRes.body.data.mode, 'self-service-email');
    assert.strictEqual(candForgotRes.body.data.sent, true);
    assert.ok(candForgotRes.body.data.devResetToken, 'Expected devResetToken in mock mode');
    assert.ok(candForgotRes.body.data.devResetUrl.includes('/reset-password?token='));

    const candResetReqInAdminQueue = await PasswordResetRequest.findOne({ userId: createdCandidateId });
    assert.strictEqual(candResetReqInAdminQueue, null, 'Candidate reset must NOT create an Admin PasswordResetRequest');

    // Candidate sets their own new password via the emailed reset token
    const candSelfResetRes = await api(server, 'POST', '/api/auth/reset-password', {
      body: { token: candForgotRes.body.data.devResetToken, password: 'CandSelfReset2!' }
    });
    assert.strictEqual(candSelfResetRes.status, 200, JSON.stringify(candSelfResetRes.body));

    // Old password fails (401), new self-selected password succeeds (200)
    const oldCandLogin = await api(server, 'POST', '/api/auth/login', {
      body: { email: candEmail, password: 'InitialCandPass1!' }
    });
    assert.strictEqual(oldCandLogin.status, 401);
    await login(candEmail, 'CandSelfReset2!');

    // Staff submits forgot-password request -> routed to Admin queue
    const staffForgotRes = await api(server, 'POST', '/api/auth/forgot-password', {
      body: { email: staffEmail, reason: 'Forgot work password' }
    });
    assert.strictEqual(staffForgotRes.status, 200, JSON.stringify(staffForgotRes.body));
    assert.strictEqual(staffForgotRes.body.data.mode, 'admin-request');
    assert.strictEqual(staffForgotRes.body.data.requested, true);
    assert.strictEqual(staffForgotRes.body.data.status, 'Pending');
    const staffResetReqId = staffForgotRes.body.data.requestId;
    createdResetReqIds.push(staffResetReqId);

    // Admin sees Staff pending request and received notification (no Candidate requests)
    const pendingReqsRes = await api(server, 'GET', '/api/auth/password-reset-requests?status=Pending', {
      token: adminToken
    });
    assert.strictEqual(pendingReqsRes.status, 200);
    assert.ok(pendingReqsRes.body.data.some((r) => r._id === staffResetReqId));
    assert.ok(pendingReqsRes.body.data.every((r) => r.userRole !== 'Candidate'));

    const adminNotif = await Notification.findOne({
      userId: adminAuth.user.id,
      relatedEntityType: 'PasswordResetRequest',
      relatedEntityId: staffResetReqId
    });
    assert.ok(adminNotif, 'Expected Admin notification to be created for staff password reset request');

    // Admin completes Staff reset request with a new password
    const completeResetRes = await api(server, 'POST', `/api/auth/password-reset-requests/${staffResetReqId}/complete`, {
      token: adminToken,
      body: { newPassword: 'AdminSetStaffPass2!', adminNotes: 'Verified internally' }
    });
    assert.strictEqual(completeResetRes.status, 200, JSON.stringify(completeResetRes.body));
    assert.strictEqual(completeResetRes.body.data.request.status, 'Completed');
    assert.strictEqual(completeResetRes.body.data.emailDelivery.sent, true);
    await login(staffEmail, 'AdminSetStaffPass2!');

    // Admin directly resets Staff password with auto-generation & email
    const directResetRes = await api(server, 'POST', `/api/auth/users/${createdStaffId}/reset-password`, {
      token: adminToken,
      body: { generateRandom: true, sendEmail: true, adminNotes: 'Direct staff reset test' }
    });
    assert.strictEqual(directResetRes.status, 200, JSON.stringify(directResetRes.body));
    assert.ok(directResetRes.body.data.generatedPassword && directResetRes.body.data.generatedPassword.length >= 6);
    assert.strictEqual(directResetRes.body.data.emailDelivery.sent, true);
    await login(staffEmail, directResetRes.body.data.generatedPassword);

    // ------------------------------------------------------------------
    // 6. Delete Functionality Verification (Requests, Applications, Vacancies, Reset Requests, Users)
    // ------------------------------------------------------------------
    // Deleting a VacancyCreated hiring request must fail (409)
    const delLinkedReq = await api(server, 'DELETE', `/api/vacancy-requests/${createdReqId}`, { token: hrToken });
    assert.strictEqual(delLinkedReq.status, 409);

    // Create a disposable own-department hiring request -> cross-dept delete forbidden (403) -> own-dept delete succeeds (200)
    const tempReqRes = await api(server, 'POST', '/api/vacancy-requests', {
      token: engLeadToken,
      body: {
        roleTitle: 'E2E Disposable Request',
        requirementDescription: 'Temporary hiring request to verify delete permissions and cleanup.'
      }
    });
    assert.strictEqual(tempReqRes.status, 201);
    const tempReqId = tempReqRes.body.data._id;

    const crossDeptDelReq = await api(server, 'DELETE', `/api/vacancy-requests/${tempReqId}`, { token: designLeadToken });
    assert.strictEqual(crossDeptDelReq.status, 403);

    const ownDeptDelReq = await api(server, 'DELETE', `/api/vacancy-requests/${tempReqId}`, { token: engLeadToken });
    assert.strictEqual(ownDeptDelReq.status, 200);
    assert.strictEqual(await VacancyRequest.findById(tempReqId), null);

    // Candidate withdraws own application (CV removed from disk)
    const candWithdrawRes = await api(server, 'DELETE', `/api/applications/${createdAppId}`, { token: candToken });
    assert.strictEqual(candWithdrawRes.status, 200, JSON.stringify(candWithdrawRes.body));
    assert.strictEqual(await Application.findById(createdAppId), null);
    if (uploadedFilename) {
      const f = path.join(__dirname, '..', 'uploads', 'cvs', uploadedFilename);
      assert.strictEqual(fs.existsSync(f), false, 'Expected withdrawn CV file to be removed from disk');
      uploadedFilename = null;
    }
    createdAppId = null;

    // HR deletes a candidate application (CV removed from disk)
    const pdfBuf2 = await createTestPDFBuffer('Disposable HR delete test CV with AWS and Node.js.');
    const mp2 = buildMultipartCV(
      { vacancyId: createdAiVacancyId, candidateName: 'E2E HR Delete Cand', candidateEmail: candEmail },
      'cv',
      'e2e-hr-del.pdf',
      pdfBuf2,
      'application/pdf'
    );
    const sub2 = await api(server, 'POST', '/api/applications', {
      token: candToken,
      body: mp2.payload,
      isMultipart: mp2
    });
    assert.strictEqual(sub2.status, 201, JSON.stringify(sub2.body));
    const app2Id = sub2.body.data._id;
    const app2File = path.basename(sub2.body.data.cvFileUrl);
    const hrDelApp = await api(server, 'DELETE', `/api/applications/${app2Id}`, { token: hrToken });
    assert.strictEqual(hrDelApp.status, 200);
    assert.strictEqual(await Application.findById(app2Id), null);
    assert.strictEqual(fs.existsSync(path.join(__dirname, '..', 'uploads', 'cvs', app2File)), false);

    // HR permanently deletes AI vacancy -> removes vacancy & unlinks originating VacancyRequest
    const permDelVac = await api(server, 'DELETE', `/api/vacancies/${createdAiVacancyId}/permanent`, { token: hrToken });
    assert.strictEqual(permDelVac.status, 200, JSON.stringify(permDelVac.body));
    assert.strictEqual(await Vacancy.findById(createdAiVacancyId), null);
    createdAiVacancyId = null;
    const unlinkedReq = await VacancyRequest.findById(createdReqId);
    assert.ok(unlinkedReq && unlinkedReq.vacancyId === null && unlinkedReq.status === 'DraftGenerated');

    // Now HR can delete the unlinked hiring request
    const delUnlinkedReq = await api(server, 'DELETE', `/api/vacancy-requests/${createdReqId}`, { token: hrToken });
    assert.strictEqual(delUnlinkedReq.status, 200);
    createdReqId = null;

    // Admin cannot delete themselves (400)
    const adminSelfDel = await api(server, 'DELETE', `/api/auth/users/${adminAuth.user.id}`, { token: adminToken });
    assert.strictEqual(adminSelfDel.status, 400);

    // Admin deletes processed password reset request (200)
    const delResetRes = await api(server, 'DELETE', `/api/auth/password-reset-requests/${staffResetReqId}`, { token: adminToken });
    assert.strictEqual(delResetRes.status, 200);
    assert.strictEqual(await PasswordResetRequest.findById(staffResetReqId), null);
    createdResetReqIds = [];

    // Admin deletes test Candidate & Staff user accounts (200)
    const delCandUser = await api(server, 'DELETE', `/api/auth/users/${createdCandidateId}`, { token: adminToken });
    assert.strictEqual(delCandUser.status, 200);
    assert.strictEqual(await User.findById(createdCandidateId), null);
    createdCandidateId = null;

    const delStaffUser = await api(server, 'DELETE', `/api/auth/users/${createdStaffId}`, { token: adminToken });
    assert.strictEqual(delStaffUser.status, 200);
    assert.strictEqual(await User.findById(createdStaffId), null);
    createdStaffId = null;

    console.log('Sprint 1 E2E verification (4-role RBAC, Dept Isolation, AI Vacancy Request Workflow, Reject/Resubmit, FR01-FR05, Admin User & Candidate Mgmt, Candidate Self-Service & Staff Admin Password Reset, Delete Flows) passed!');
  } finally {
    // Cleanup E2E test records
    if (createdResetReqIds.length > 0) {
      await Notification.deleteMany({ relatedEntityId: { $in: createdResetReqIds } });
      await PasswordResetRequest.deleteMany({ _id: { $in: createdResetReqIds } });
    }
    if (createdCandidateId) {
      await Notification.deleteMany({ relatedEntityId: createdCandidateId });
      await User.findByIdAndDelete(createdCandidateId);
    }
    if (createdStaffId) {
      await User.findByIdAndDelete(createdStaffId);
    }
    if (createdAppId) {
      await Notification.deleteMany({ relatedEntityId: createdAppId });
      await Application.findByIdAndDelete(createdAppId);
    }
    if (createdAiVacancyId) {
      await Notification.deleteMany({ relatedEntityId: createdAiVacancyId });
      await Vacancy.findByIdAndDelete(createdAiVacancyId);
    }
    if (createdReqId) {
      await Notification.deleteMany({ relatedEntityId: createdReqId });
      await VacancyRequest.findByIdAndDelete(createdReqId);
    }
    if (createdVacancyId) {
      await Notification.deleteMany({ relatedEntityId: createdVacancyId });
      await Vacancy.findByIdAndDelete(createdVacancyId);
    }
    if (uploadedFilename) {
      const f = path.join(__dirname, '..', 'uploads', 'cvs', uploadedFilename);
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    server.close();
    await mongoose.disconnect();
  }
})();
