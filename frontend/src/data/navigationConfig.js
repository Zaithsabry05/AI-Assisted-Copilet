export const DASHBOARD_NAVIGATION = {
  Candidate: [
    { label: 'Dashboard', path: '/candidate/dashboard', icon: 'LayoutDashboard' },
    { label: 'My Profile', path: '/candidate/profile', icon: 'User' },
    { label: 'My Applications', path: '/candidate/applications', icon: 'FileText' },
    { label: 'Application Tracking', path: '/candidate/tracking', icon: 'Activity' },
    { label: 'Account Security', path: '/account/security', icon: 'ShieldCheck' },
    { label: 'Browse Careers', path: '/careers', icon: 'Briefcase' }
  ],
  HR: [
    { label: 'Dashboard', path: '/hr/dashboard', icon: 'LayoutDashboard' },
    { label: 'Dept. Requests', path: '/hr/requests', icon: 'Inbox' },
    { label: 'Vacancy Management', path: '/hr/vacancies', icon: 'Briefcase' },
    { label: 'Create Vacancy', path: '/hr/vacancies/new', icon: 'PlusCircle' },
    { label: 'Approval & Publishing', path: '/hr/vacancies/approval', icon: 'CheckSquare' },
    { label: 'Applications', path: '/hr/applications', icon: 'Users' },
    { label: 'AI CV Screening', path: '/hr/screening', icon: 'Sparkles' },
    { label: 'Screening Results', path: '/hr/screening-results', icon: 'BarChart3' },
    { label: 'HR Shortlisting', path: '/hr/shortlisting', icon: 'ListChecks' },
    { label: 'Account Security', path: '/account/security', icon: 'ShieldCheck' }
  ],
  DepartmentLead: [
    { label: 'Department Dashboard', path: '/dept/dashboard', icon: 'LayoutDashboard' },
    { label: 'Hiring Requests', path: '/dept/requests', icon: 'Send' },
    { label: 'Department Roles & Review', path: '/dept/vacancies', icon: 'ClipboardCheck' },
    { label: 'Account Security', path: '/account/security', icon: 'ShieldCheck' }
  ],
  Admin: [
    { label: 'Admin Dashboard', path: '/admin/dashboard', icon: 'LayoutDashboard' },
    { label: 'User Accounts', path: '/admin/users', icon: 'Users' },
    { label: 'Password Resets', path: '/admin/password-resets', icon: 'KeyRound' },
    { label: 'Account Security', path: '/account/security', icon: 'ShieldCheck' }
  ]
};
