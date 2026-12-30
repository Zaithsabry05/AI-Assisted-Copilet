require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/database');
const User = require('../models/User');
const Vacancy = require('../models/Vacancy');
const VacancyRequest = require('../models/VacancyRequest');

const DEMO_USERS = [
  {
    name: 'Surge Candidate Demo',
    email: 'candidate@surgeglobal.demo',
    password: 'Password123!',
    role: 'Candidate',
    department: 'External',
    skills: ['React', 'JavaScript', 'Node.js', 'MongoDB']
  },
  {
    name: 'Tharushi Perera (HR Manager)',
    email: 'hr@surge.global',
    password: 'Password123!',
    role: 'HR',
    department: 'People & Culture'
  },
  {
    name: 'Kasun Jayawardena (Software Engineering Lead)',
    email: 'engineering.lead@surge.global',
    password: 'Password123!',
    role: 'DepartmentLead',
    department: 'Software Engineering'
  },
  {
    name: 'Amaya Fernando (Data Science & AI Lead)',
    email: 'data.ai.lead@surge.global',
    password: 'Password123!',
    role: 'DepartmentLead',
    department: 'Data Science & AI'
  },
  {
    name: 'Shenal De Silva (Performance Marketing Lead)',
    email: 'marketing.lead@surge.global',
    password: 'Password123!',
    role: 'DepartmentLead',
    department: 'Performance Marketing & Growth'
  },
  {
    name: 'Dilshan Wijesekera (Creative & Design Lead)',
    email: 'design.lead@surge.global',
    password: 'Password123!',
    role: 'DepartmentLead',
    department: 'Creative Services & Design'
  },
  {
    name: 'Dinithi Gunasekara (Web Development Lead)',
    email: 'webdev.lead@surge.global',
    password: 'Password123!',
    role: 'DepartmentLead',
    department: 'Web Development'
  },
  {
    name: 'Nuwan Bandara (Technical Operations Lead)',
    email: 'techops.lead@surge.global',
    password: 'Password123!',
    role: 'DepartmentLead',
    department: 'Technical Operations'
  },
  {
    name: 'Hashini Rodrigo (Project Management Lead)',
    email: 'pm.lead@surge.global',
    password: 'Password123!',
    role: 'DepartmentLead',
    department: 'Project Management'
  },
  {
    name: 'Chamara Senanayake (Quality Assurance Lead)',
    email: 'qa.lead@surge.global',
    password: 'Password123!',
    role: 'DepartmentLead',
    department: 'Quality Assurance'
  },
  {
    name: 'Malith Karunaratne (IT Lead)',
    email: 'it.lead@surge.global',
    password: 'Password123!',
    role: 'DepartmentLead',
    department: 'Information Technology'
  },
  {
    name: 'Sashini Ratnayake (Finance & Operations Lead)',
    email: 'finance.lead@surge.global',
    password: 'Password123!',
    role: 'DepartmentLead',
    department: 'Finance & Operations'
  },
  {
    name: 'System Admin',
    email: 'admin@surgeglobal.demo',
    password: 'Password123!',
    role: 'Admin',
    department: 'Information Technology'
  }
];

const DEMO_VACANCIES = [
  {
    title: 'Senior Full Stack Engineer',
    department: 'Software Engineering',
    location: 'Colombo / Hybrid',
    employmentType: 'Full-Time',
    salaryRange: '$3,500 - $5,000 / month',
    description: 'Lead end-to-end delivery of enterprise AI-enabled web platforms at Surge Global.',
    responsibilities: 'Architect scalable Node.js microservices, build responsive React applications, mentor engineers, and maintain high code quality.',
    requiredSkills: ['React', 'Node.js', 'MongoDB', 'JavaScript', 'REST'],
    preferredSkills: ['TypeScript', 'Docker', 'AWS', 'CI/CD'],
    experienceYears: 4,
    status: 'Published'
  },
  {
    title: 'AI & Data Solutions Specialist',
    department: 'Data Science & AI',
    location: 'Remote / Colombo',
    employmentType: 'Full-Time',
    salaryRange: '$3,200 - $4,800 / month',
    description: 'Design ethical, explainable NLP and LLM workflows for enterprise clients.',
    responsibilities: 'Develop document parsing pipelines, implement prompt-injection safeguards, evaluate model fairness, and deploy Python/Node APIs.',
    requiredSkills: ['Python', 'NLP', 'Machine Learning', 'REST', 'SQL'],
    preferredSkills: ['FastAPI', 'Docker', 'AWS', 'TypeScript'],
    experienceYears: 3,
    status: 'Published'
  },
  {
    title: 'Product UI/UX Designer',
    department: 'Creative Services & Design',
    location: 'Colombo / Hybrid',
    employmentType: 'Full-Time',
    salaryRange: '$2,400 - $3,400 / month',
    description: 'Craft clean, accessible B2B SaaS dashboards and enterprise design systems.',
    responsibilities: 'Create wireframes, interactive prototypes in Figma, conduct usability testing, and collaborate closely with frontend engineers.',
    requiredSkills: ['Figma', 'HTML', 'CSS', 'Agile'],
    preferredSkills: ['Tailwind', 'React', 'Testing'],
    experienceYears: 3,
    status: 'Pending'
  }
];

const DEMO_VACANCY_REQUESTS = [
  {
    roleTitle: 'Cloud Platform & DevOps Engineer',
    department: 'Software Engineering',
    requirementDescription:
      'We need an experienced engineer to design and maintain our AWS cloud infrastructure, automate CI/CD pipelines, containerize Node.js and React workloads using Docker, and improve observability across microservices. At least 4 years of production experience required. Preferred: Kubernetes, Terraform, and TypeScript.',
    location: 'Colombo / Hybrid',
    employmentType: 'Full-Time',
    experienceYears: 4,
    salaryRange: '$3,400 - $4,600 / month',
    status: 'Submitted',
    leadEmail: 'engineering.lead@surge.global'
  },
  {
    roleTitle: 'Applied NLP & LLM Engineer',
    department: 'Data Science & AI',
    requirementDescription:
      'Looking for an AI engineer to build ethical document-parsing pipelines, retrieval-augmented generation (RAG) workflows, and bias-evaluation harnesses in Python, FastAPI, NLP, and SQL with 3+ years experience. Nice to have: PyTorch, Docker, AWS, and TypeScript.',
    location: 'Remote / Colombo',
    employmentType: 'Full-Time',
    experienceYears: 3,
    salaryRange: '$3,200 - $4,500 / month',
    status: 'Submitted',
    leadEmail: 'data.ai.lead@surge.global'
  }
];

const seed = async () => {
  await connectDB();
  const hashedPassword = await bcrypt.hash('Password123!', 10);

  let hrUser = null;
  const leadByDept = new Map();

  for (const u of DEMO_USERS) {
    let existing = await User.findOne({ email: u.email });
    if (!existing) {
      existing = await User.create({ ...u, password: hashedPassword });
      console.log(`Seeded user: ${u.email} (${u.role}${u.department ? ` - ${u.department}` : ''})`);
    } else {
      let dirty = false;
      if (existing.role !== u.role) {
        existing.role = u.role;
        dirty = true;
      }
      if ((existing.department || '') !== (u.department || '')) {
        existing.department = u.department || '';
        dirty = true;
      }
      if (existing.isActive === false) {
        existing.isActive = true;
        dirty = true;
      }
      if (dirty) {
        await existing.save();
        console.log(`Updated demo user: ${u.email} (${u.role} - ${u.department})`);
      }
    }

    if (u.role === 'HR') hrUser = existing;
    if (u.role === 'DepartmentLead' && u.department) {
      leadByDept.set(u.department.trim().toLowerCase(), existing);
    }
  }

  for (const v of DEMO_VACANCIES) {
    const matchingLead = leadByDept.get(v.department.trim().toLowerCase()) || null;
    const existing = await Vacancy.findOne({ title: v.title });
    if (!existing) {
      await Vacancy.create({
        ...v,
        createdBy: hrUser?._id,
        approvedBy: v.status === 'Published' ? matchingLead?._id || null : null,
        approvedAt: v.status === 'Published' ? new Date() : null
      });
      console.log(`Seeded vacancy: ${v.title} (${v.status})`);
    } else if (v.status === 'Published' && matchingLead) {
      if (!existing.approvedBy || existing.approvedBy.toString() !== matchingLead._id.toString()) {
        existing.approvedBy = matchingLead._id;
        if (!existing.approvedAt) existing.approvedAt = new Date();
        await existing.save();
        console.log(`Updated approvedBy on vacancy "${v.title}" -> ${matchingLead.email}`);
      }
    }
  }

  for (const r of DEMO_VACANCY_REQUESTS) {
    const matchingLead = leadByDept.get(r.department.trim().toLowerCase()) || null;
    if (!matchingLead) continue;
    const existingReq = await VacancyRequest.findOne({
      roleTitle: r.roleTitle,
      department: r.department
    });
    if (!existingReq) {
      await VacancyRequest.create({
        roleTitle: r.roleTitle,
        department: r.department,
        requirementDescription: r.requirementDescription,
        location: r.location,
        employmentType: r.employmentType,
        experienceYears: r.experienceYears,
        salaryRange: r.salaryRange,
        status: r.status,
        requestedBy: matchingLead._id
      });
      console.log(`Seeded vacancy request: ${r.roleTitle} (${r.department} - ${r.status})`);
    }
  }

  console.log('Demo seed completed.');
  await mongoose.disconnect();
};

seed().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
