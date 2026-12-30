# Surge Global — AI-Assisted Hiring Copilot

An enterprise full-stack recruitment platform built on **Node.js, Express.js, MongoDB, React.js (Vite), and Tailwind CSS**. This Sprint 1 release implements the five core functional requirements (`FR01`–`FR05`) with **four role-isolated portals** for **Candidate**, **HR**, **Department Lead (`DepartmentLead`)**, and **Admin**.

---

## Project Structure

```
ai_assisted_hiring_copilot/
├── backend/                  # Node.js/Express 5/MongoDB backend
│   ├── config/               # database.js, multer.js (PDF/DOCX), aiConfig.js
│   ├── controllers/          # auth, vacancy, vacancyRequest, application, screening
│   ├── logs/                 # Centralized error log output
│   ├── middleware/           # authMiddleware, roleMiddleware, uploadMiddleware, errorMiddleware
│   ├── models/               # User, Vacancy, VacancyRequest, Application, Notification, AuditLog
│   ├── routes/               # 5 REST API route modules (auth, vacancies, vacancy-requests, applications, screening)
│   ├── services/             # emailService, notificationService
│   │   └── ai/               # cvParsing, anonymization, promptInjection, biasDetection, cvMatching, vacancyGeneration, aiClient
│   ├── tests/                # Unit, security, AI, and E2E FR01-FR05 verification tests
│   ├── uploads/cvs/          # Protected CV storage (never exposed statically)
│   ├── utils/                # apiResponse, asyncHandler, generateToken, seedDemoData
│   ├── validators/           # Request validation middleware
│   └── server.js             # Express 5 app with Helmet, CORS, rate limiting, and API routes
├── frontend/                 # React + Vite + Tailwind CSS application
│   ├── public/
│   └── src/
│       ├── assets/
│       ├── components/       # common, dashboard, forms, tables
│       ├── context/          # AuthContext, ToastContext
│       ├── data/             # Role-based navigation config
│       ├── hooks/            # useAuth, useToast
│       ├── layouts/          # PublicLayout, DashboardLayout
│       ├── pages/            # public, auth, candidate, hr, dept, admin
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

## Functional Requirements Implemented

| ID | Requirement | Key Implementation |
|---|---|---|
| **FR01** | Vacancy Requests & Creation | `DepartmentLead` submits department hiring requests (`POST /api/vacancy-requests`). `HR` reviews requests, generates AI-assisted vacancy drafts (`POST /api/vacancy-requests/:id/generate` or ad-hoc `POST /api/vacancies/generate-ai`), and creates/updates vacancies in `Pending` status (`POST /api/vacancies`, `PUT /api/vacancies/:id`) with audit logging and approver notifications. |
| **FR02** | Vacancy Approval & Publishing | Department-scoped `DepartmentLead` reviews, edits, and approves or rejects (`PUT /api/vacancies/:id/status`, with mandatory rejection reason) vacancies for their department. `HR` resubmits rejected vacancies, publishes approved vacancies (`Published`), and closes filled roles (`Closed`). Public `GET /api/vacancies` exposes only `Published` roles. |
| **FR03** | Candidate Applications | Authenticated `Candidate` submits applications with PDF/DOCX CVs up to 5MB (`POST /api/applications`), duplicate-application prevention, private CV storage outside static web paths, and confirmation notifications. |
| **FR04** | AI CV Screening | Extracts PDF/DOCX text, detects & sanitizes prompt injections, anonymizes PII, checks bias indicators, and computes explainable skill matching (`gemini` / `openai`, or explicitly labelled `development-mock`). Never auto-shortlists or auto-rejects. |
| **FR05** | HR Shortlisting | `HR` reviews ranked candidates (`GET /api/screening/vacancy/:vacancyId`), triggers single/batch rescreening, downloads protected CVs (`GET /api/applications/:id/cv`), and records human shortlisting decisions (`Shortlisted`, `OnHold`, `Rejected`) with notes via `PUT /api/applications/:id/status`. |

- **System Administration (`Admin`)**: Dedicated portal (`/admin/dashboard`, `/admin/users`) and endpoints (`/api/auth/users`) for staff provisioning and user management.

---

## Security & Ethical AI Controls

- **Protected CV Storage**: `/uploads` is **not** exposed as static files; CVs are downloaded solely via `GET /api/applications/:id/cv` with JWT verification, role/ownership checks, and `AuditLog` tracking.
- **Department-Level RBAC Isolation**: `DepartmentLead` users can only access and act on vacancy requests and vacancies belonging to their assigned department.
- **HTTP & Auth Hardening**: `helmet`, `cors` (configurable via `CLIENT_URL`), `express-rate-limit` on `/api` and auth routes, `bcryptjs` password hashing, JWT RBAC (`protect` + `authorizeRoles`), and centralized error handling.
- **Untrusted CV Handling**: CV contents are sanitized for adversarial instructions (`promptInjectionService.js`), anonymized (`anonymizationService.js`), and delimited as untrusted candidate data when calling Gemini or OpenAI.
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
- `AI_MODEL_PROVIDER=rule-based-or-openai` *(options: `gemini`, `openai`, `rule-based-or-openai`, `rule-based`, `mock`)*
- `GEMINI_API_KEY=` *(or `GOOGLE_API_KEY`; optional)*
- `GEMINI_MODEL=gemini-2.0-flash` *(optional override)*
- `OPENAI_API_KEY=` *(optional; leave empty with no Gemini key for explicitly labelled development mock mode)*
- `OPENAI_MODEL=gpt-4o-mini` *(optional override)*
- `AI_MODEL=` *(optional override for the active provider model)*
- `SMTP_HOST=`, `SMTP_PORT=`, `SMTP_USER=`, `SMTP_PASS=` *(optional; logs mock emails when unconfigured)*

### Frontend (`frontend/.env`, optional)
- `VITE_API_URL=http://localhost:5000/api` (defaults to `http://localhost:5000/api`)

---

## Setup & Running Locally

### 1. Backend
```bash
cd backend
npm install
npm run seed    # Seeds 6 demo role accounts, 3 sample vacancies, and 2 sample vacancy requests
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
| HR | People & Talent | `hr@surgeglobal.demo` |
| DepartmentLead | Engineering | `eng.lead@surgeglobal.demo` |
| DepartmentLead | AI & Analytics | `ai.lead@surgeglobal.demo` |
| DepartmentLead | Design | `design.lead@surgeglobal.demo` |
| Admin | IT Security | `admin@surgeglobal.demo` |

---

## API Reference Summary

- **Health**:
  - `GET /` — Backend status and active AI mode
  - `GET /api/health` — Database connection status and active AI mode
- **Auth**:
  - `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
  - `GET /api/auth/profile`, `GET /api/auth/me`, `PUT /api/auth/profile`, `PUT /api/auth/change-password`
  - `GET /api/auth/users` (`Admin`), `POST /api/auth/users` (`Admin`), `PUT /api/auth/users/:id` (`Admin`)
- **Vacancy Requests**:
  - `POST /api/vacancy-requests` (`DepartmentLead`)
  - `GET /api/vacancy-requests` (`DepartmentLead`, `HR`)
  - `GET /api/vacancy-requests/:id` (`DepartmentLead`, `HR`)
  - `POST /api/vacancy-requests/:id/generate` (`HR`)
- **Vacancies**:
  - `POST /api/vacancies/generate-ai` (`HR`)
  - `GET /api/vacancies` (Public / Optional Auth)
  - `GET /api/vacancies/:id` (Public / Optional Auth)
  - `POST /api/vacancies` (`HR`)
  - `PUT /api/vacancies/:id` (`HR`, `DepartmentLead`)
  - `PUT /api/vacancies/:id/status` (`HR`, `DepartmentLead`)
  - `DELETE /api/vacancies/:id` (`HR`)
- **Applications**:
  - `POST /api/applications` (`Candidate`)
  - `GET /api/applications/my` (`Candidate`)
  - `GET /api/applications` (`HR`)
  - `GET /api/applications/:id` (`HR`, `Candidate`)
  - `GET /api/applications/:id/cv` (`HR`, `Candidate`)
  - `PUT /api/applications/:id/status` (`HR`)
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

# End-to-end FR01-FR05 verification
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
