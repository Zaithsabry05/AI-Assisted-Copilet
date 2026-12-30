# Surge Global — AI-Assisted Hiring Copilot

An enterprise full-stack recruitment platform built on **Node.js, Express.js, MongoDB, React.js (Vite), and Tailwind CSS**. The platform streamlines end-to-end hiring across **four role-isolated portals** for **Candidate**, **HR**, **Department Lead (`DepartmentLead`)**, and **Admin**.

---

## Project Structure

```
ai_assisted_hiring_copilot/
├── backend/                  # Node.js/Express 5/MongoDB backend
│   ├── config/               # database.js, multer.js (PDF/DOCX), aiConfig.js
│   ├── controllers/          # auth, vacancy, vacancyRequest, application, screening
│   ├── logs/                 # Centralized error log output
│   ├── middleware/           # authMiddleware, roleMiddleware, uploadMiddleware, errorMiddleware
│   ├── models/               # User, Vacancy, VacancyRequest, PasswordResetRequest, Application, Notification, AuditLog
│   ├── routes/               # 5 REST API route modules (auth, vacancies, vacancy-requests, applications, screening)
│   ├── services/             # emailService (OS IPv4 SMTP resolution), notificationService
│   │   └── ai/               # cvParsing, anonymization, promptInjection, biasDetection, cvMatching, vacancyGeneration, aiClient
│   ├── tests/                # Unit, security, AI, and end-to-end verification tests
│   ├── uploads/cvs/          # Protected CV storage (never exposed statically)
│   ├── utils/                # apiResponse, asyncHandler, generateToken, seedDemoData
│   ├── validators/           # Request validation middleware
│   └── server.js             # Express 5 app with Helmet, CORS, rate limiting, and API routes
├── frontend/                 # React + Vite + Tailwind CSS application
│   ├── public/
│   └── src/
│       ├── assets/
│       ├── components/       # common (including ConfirmDeleteModal, Hero3DOrbital), dashboard, forms, tables
│       ├── context/          # AuthContext, ToastContext
│       ├── data/             # Role-based navigation config
│       ├── hooks/            # useAuth, useToast
│       ├── layouts/          # PublicLayout, DashboardLayout
│       ├── pages/            # public, auth, candidate, hr, dept
│       │   └── admin/        # AdminDashboardPage, UserManagementPage, PasswordResetRequestsPage
│       ├── routes/           # ProtectedRoute, AppRoutes
│       ├── services/         # Centralized Axios API client (api.js)
│       └── utils/            # constants, formatters
├── postman/                  # Postman v3 API collection, environment, and fixtures
│   ├── collections/
│   │   └── surge-hiring-copilot-sprint1/
│   ├── environments/
│   │   └── local.environment.yaml
│   └── fixtures/
│       └── sample_cv.pdf
└── README.md
```

---

## Core Capabilities & Workflows

| Capability | Key Implementation |
|---|---|
| **Vacancy Requests & Creation** | `DepartmentLead` submits department hiring requests (`POST /api/vacancy-requests`). All submitted details (`roleTitle`, `department`, `location`, `employmentType`, `experienceYears`, `salaryRange`, `requirementDescription`) are preserved verbatim across HR notifications, AI vacancy draft generation (`POST /api/vacancy-requests/:id/generate` or ad-hoc `POST /api/vacancies/generate-ai`), and HR's Review/Create Vacancy form. HR selects target departments via `<select>` dropdowns populated with Surge Global's departments on Create/Edit Vacancy and the AI Vacancy Generator. |
| **Vacancy Approval & Publishing** | Department-scoped `DepartmentLead` reviews, edits, and approves or rejects (`PUT /api/vacancies/:id/status`, with mandatory rejection reason) vacancies for their department. `HR` resubmits rejected vacancies, publishes approved vacancies (`Published`), and closes filled roles (`Closed`). Public `GET /api/vacancies` exposes only `Published` roles. |
| **Candidate Applications** | Authenticated `Candidate` submits applications with PDF/DOCX CVs up to 5MB (`POST /api/applications`), duplicate-application prevention, private CV storage outside static web paths, confirmation notifications, and self-service withdrawal. |
| **AI CV Screening** | Extracts PDF/DOCX text, detects & sanitizes prompt injections, anonymizes PII, checks bias indicators, and computes explainable skill matching (`gemini` / `openai`, or explicitly labelled `development-mock`). Never auto-shortlists or auto-rejects. |
| **HR Shortlisting** | `HR` reviews ranked candidates (`GET /api/screening/vacancy/:vacancyId`), triggers single/batch rescreening, downloads protected CVs (`GET /api/applications/:id/cv`), and records human shortlisting decisions (`Shortlisted`, `OnHold`, `Rejected`) with notes via `PUT /api/applications/:id/status`. |

### Additional Platform Workflows
- **System Administration (`Admin`)**: Dedicated portal (`/admin/dashboard`, `/admin/users`, `/admin/password-resets`) for full management of both **Staff and Candidate** accounts (create, edit, activate/deactivate, delete, Candidate `skills`/`bio`) plus the **Staff Password Reset Requests** queue with live pending count badges in the sidebar and topbar.
- **Role-Aware Password Recovery**:
  - **Candidates (Instant Self-Service)**: `POST /api/auth/forgot-password` automatically emails a 15-minute clickable **Set New Password** link (`/reset-password?token=...`) so candidates set their own new password immediately. Admins cannot view, set, or send Candidate passwords.
  - **Internal Staff (`HR`, `DepartmentLead`, `Admin`)**: `POST /api/auth/forgot-password` automatically creates a `Pending` `PasswordResetRequest` and notifies active Admins. Admins fulfill requests via `/admin/password-resets` (or directly in `/admin/users`) by setting or auto-generating a strong password and emailing it to the staff member.
- **Candidate-Facing Public UI**: Public and auth pages (`Home`, `Login`, `Forgot Password`, `Hero3DOrbital`, and public footer) use clean, candidate-friendly talent-intelligence wording without exposing internal staff portals, roles, or specification codes.

---

## Delete Capabilities & Safeguards

All destructive actions use a reusable confirmation modal (`ConfirmDeleteModal.jsx`), enforce strict RBAC, clean up orphaned notifications/files, and write entries to `AuditLog`:

| Role | Entity | Endpoint | Safeguards & Cleanup |
|---|---|---|---|
| **Admin** | User Accounts (Staff & Candidates) | `DELETE /api/auth/users/:id` | Blocks self-delete & last-active-Admin delete; deletes related reset requests, notifications, and (for Candidates) applications + CV files on disk |
| **Admin** | Staff Password Reset Requests | `DELETE /api/auth/password-reset-requests/:id` | Cleans up related notifications; available on `Completed` / `Rejected` history rows |
| **Department Lead** | Hiring Requests (own dept) | `DELETE /api/vacancy-requests/:id` | Exact department isolation (`403` cross-dept); blocked (`409`) if linked to a vacancy; cleans up notifications |
| **HR** | Department Hiring Requests | `DELETE /api/vacancy-requests/:id` | Blocked (`409`) if linked to a vacancy; cleans up notifications |
| **HR** | Vacancies (permanent delete) | `DELETE /api/vacancies/:id/permanent` | Preserves `DELETE /api/vacancies/:id` (Close); cascades applications, CV files & notifications; unlinks originating hiring request (`DraftGenerated` / `Submitted`) |
| **HR** | Candidate Applications | `DELETE /api/applications/:id` | Deletes application record, notifications, and uploaded CV file from `backend/uploads/cvs/` |
| **Candidate** | Own Application (Withdraw) | `DELETE /api/applications/:id` | Ownership check (`403` for other candidates); deletes application record, notifications, and uploaded CV file |

---

## Real-World Surge Global Departments

The platform mirrors Surge Global's real-world functional departments with fallback skill profiles for AI vacancy drafting:

- **People & Culture** (`HR`)
- **Software Engineering**
- **Data Science & AI**
- **Performance Marketing & Growth**
- **Creative Services & Design**
- **Web Development**
- **Technical Operations**
- **Project Management**
- **Quality Assurance**
- **Information Technology**
- **Finance & Operations**

---

## Security & Ethical AI Controls

- **Protected CV Storage**: `/uploads` is **not** exposed as static files; CVs are downloaded solely via `GET /api/applications/:id/cv` with JWT verification, role/ownership checks, and `AuditLog` tracking.
- **Department-Level RBAC Isolation**: `DepartmentLead` users can only access and act on vacancy requests and vacancies belonging to their assigned department.
- **HTTP & Auth Hardening**: `helmet`, `cors` (configurable via `CLIENT_URL`), `express-rate-limit` on `/api` and auth routes, `bcryptjs` password hashing, JWT RBAC (`protect` + `authorizeRoles`), and centralized error handling.
- **Password Reset Security**: Candidate reset tokens are cryptographically random, SHA-256 hashed before storage, and expire after 15 minutes. Admin-assisted Staff password resets never store plaintext passwords in `AuditLog` or in-app `Notification` records.
- **Untrusted Input Handling**: CV contents and hiring briefs are sanitized for adversarial instructions (`promptInjectionService.js`), CV PII is anonymized (`anonymizationService.js`), and untrusted inputs are delimited when calling Gemini or OpenAI.
- **Explicit Mock Fallback**: When no AI API key (`GEMINI_API_KEY` / `GOOGLE_API_KEY` / `OPENAI_API_KEY`) is configured or `AI_MODEL_PROVIDER` is set to `mock` / `rule-based`, responses explicitly return `aiMode: "development-mock"` and `isMock: true`.

---

## Environment Configuration

### Backend (`backend/.env`)
Preserve your existing `.env` credentials. Supported keys:
- `PORT=5000`
- `MONGO_URI=<your-mongodb-connection-string>`
- `JWT_SECRET=<your-jwt-secret>`
- `JWT_EXPIRE=7d`
- `NODE_ENV=development`
- `CLIENT_URL=` *(optional comma-separated allowed CORS origins)*
- `FRONTEND_URL=` *(optional base URL used to build candidate password-reset links; defaults to request origin or `http://localhost:5173`)*
- `AI_MODEL_PROVIDER=rule-based-or-openai` *(options: `gemini`, `openai`, `rule-based-or-openai`, `rule-based`, `mock`)*
- `GEMINI_API_KEY=` *(or `GOOGLE_API_KEY`; optional)*
- `GEMINI_MODEL=gemini-2.0-flash` *(optional override)*
- `OPENAI_API_KEY=` *(optional; leave empty with no Gemini key for explicitly labelled development mock mode)*
- `OPENAI_MODEL=gpt-4o-mini` *(optional override)*
- `AI_MODEL=` *(optional override for the active provider model)*
- `SMTP_HOST=`, `SMTP_PORT=`, `SMTP_USER=`, `SMTP_PASS=`, `SMTP_FROM=` *(optional; logs mock emails in development mode when unconfigured)*

> **Gmail SMTP Tip:** Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER=<your-gmail>`, and `SMTP_PASS=<16-char-google-app-password>` (regular Gmail login passwords are rejected by Google SMTP). `backend/services/emailService.js` resolves SMTP hostnames via OS IPv4 lookup (`dns.promises.lookup(..., { family: 4 })`) while preserving TLS `servername` verification to avoid Nodemailer v10 DNS timeouts on Windows.

### Frontend (`frontend/.env`, optional)
- `VITE_API_URL=http://localhost:5000/api` (defaults to `http://localhost:5000/api`)

---

## Setup & Running Locally

### 1. Backend
```bash
cd backend
npm install
npm run seed    # Seeds 13 demo role accounts (real Surge Global departments), 3 sample vacancies, and 2 sample vacancy requests
npm start       # Starts Express server on http://localhost:5000
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev     # Starts Vite dev server on http://localhost:5173
```

### Seeded Demo Accounts (`Password123!` for all)
| Role | Department | Email |
|---|---|---|
| Candidate | External | `candidate@surgeglobal.demo` |
| HR | People & Culture | `hr@surge.global` |
| DepartmentLead | Software Engineering | `engineering.lead@surge.global` |
| DepartmentLead | Data Science & AI | `data.ai.lead@surge.global` |
| DepartmentLead | Performance Marketing & Growth | `marketing.lead@surge.global` |
| DepartmentLead | Creative Services & Design | `design.lead@surge.global` |
| DepartmentLead | Web Development | `webdev.lead@surge.global` |
| DepartmentLead | Technical Operations | `techops.lead@surge.global` |
| DepartmentLead | Project Management | `pm.lead@surge.global` |
| DepartmentLead | Quality Assurance | `qa.lead@surge.global` |
| DepartmentLead | Information Technology | `it.lead@surge.global` |
| DepartmentLead | Finance & Operations | `finance.lead@surge.global` |
| Admin | Information Technology | `admin@surgeglobal.demo` |

---

## API Reference Summary

- **Health**:
  - `GET /` — Backend status and active AI mode
  - `GET /api/health` — Database connection status and active AI mode
- **Auth & User Management**:
  - `POST /api/auth/register`, `POST /api/auth/login`
  - `POST /api/auth/forgot-password` — Role-aware: emails a 15-min self-service reset link for **Candidates**; creates a `Pending` Admin request & notifies active Admins for **Staff**
  - `POST /api/auth/reset-password` — Self-service password reset using emailed token
  - `GET /api/auth/profile`, `GET /api/auth/me`, `PUT /api/auth/profile`, `PUT /api/auth/change-password`
  - `GET /api/auth/users` (`Admin`), `POST /api/auth/users` (`Admin`), `PUT /api/auth/users/:id` (`Admin` — Staff & Candidate profile/status; rejects Candidate password changes), `DELETE /api/auth/users/:id` (`Admin` — blocks self-delete & last-Admin delete; cleans up Candidate applications/CVs)
  - `POST /api/auth/users/:id/reset-password` (`Admin`, **Staff only** — manual or auto-generated strong password + optional email)
  - `GET /api/auth/password-reset-requests` (`Admin`, **Staff requests only**)
  - `POST /api/auth/password-reset-requests/:id/complete` (`Admin` — sets/generates new Staff password & emails it)
  - `POST /api/auth/password-reset-requests/:id/reject` (`Admin`)
  - `DELETE /api/auth/password-reset-requests/:id` (`Admin`)
- **Vacancy Requests**:
  - `POST /api/vacancy-requests` (`DepartmentLead`)
  - `GET /api/vacancy-requests` (`DepartmentLead`, `HR`)
  - `GET /api/vacancy-requests/:id` (`DepartmentLead`, `HR`)
  - `POST /api/vacancy-requests/:id/generate` (`HR`)
  - `DELETE /api/vacancy-requests/:id` (`DepartmentLead` own-dept or `HR` — blocked if linked vacancy exists)
- **Vacancies**:
  - `POST /api/vacancies/generate-ai` (`HR`)
  - `GET /api/vacancies` (Public / Optional Auth)
  - `GET /api/vacancies/:id` (Public / Optional Auth)
  - `POST /api/vacancies` (`HR`)
  - `PUT /api/vacancies/:id` (`HR`, `DepartmentLead`)
  - `PUT /api/vacancies/:id/status` (`HR`, `DepartmentLead`)
  - `DELETE /api/vacancies/:id` (`HR` — closes vacancy)
  - `DELETE /api/vacancies/:id/permanent` (`HR` — permanently deletes vacancy, cascades applications/CVs, unlinks hiring request)
- **Applications**:
  - `POST /api/applications` (`Candidate`)
  - `GET /api/applications/my` (`Candidate`)
  - `GET /api/applications` (`HR`)
  - `GET /api/applications/:id` (`HR`, `Candidate`)
  - `GET /api/applications/:id/cv` (`HR`, `Candidate`)
  - `PUT /api/applications/:id/status` (`HR`)
  - `DELETE /api/applications/:id` (`HR` deletes or `Candidate` withdraws own application; removes CV from disk)
- **Screening**:
  - `POST /api/screening/rescreen/:applicationId` (`HR`)
  - `GET /api/screening/vacancy/:vacancyId` (`HR`)
  - `POST /api/screening/batch/:vacancyId` (`HR`)

---

## Testing & Postman Collection

### Automated Backend Tests & Frontend Build
```bash
# Backend unit & security tests (auth, vacancy, application, screening, securityAndAI)
cd backend
npm test

# End-to-end verification (uses dev-mock email mode automatically; covers 4-role RBAC,
# dept isolation, AI vacancy request detail preservation, Admin Staff & Candidate
# account management, Candidate self-service reset links, Staff Admin password resets,
# and all delete/withdraw workflows)
node tests/e2eFR.test.js

# Frontend production build check
cd ../frontend
npm run build
```

### Postman v3 API Collection
A local Postman v3 collection covering health checks, auth & RBAC, vacancy requests, vacancies, applications, and screening is included under `postman/`:
- **Collection**: `postman/collections/surge-hiring-copilot-sprint1/`
- **Environment**: `postman/environments/local.environment.yaml` (`baseUrl=http://localhost:5000`, `demoPassword=Password123!`)
- **Fixture**: `postman/fixtures/sample_cv.pdf`
