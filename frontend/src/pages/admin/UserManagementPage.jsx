import { useEffect, useState } from 'react';
import {
  UserPlus,
  Search,
  Edit2,
  X,
  ShieldCheck,
  UserCheck,
  UserX,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Sparkles,
  Mail,
  Trash2
} from 'lucide-react';
import { authAPI } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { DEPARTMENT_SUGGESTIONS, ROLE_LABELS } from '../../utils/constants';
import PageHeader from '../../components/common/PageHeader';
import DataTable from '../../components/tables/DataTable';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';

const ROLE_FILTERS = ['All', 'Candidate', 'HR', 'DepartmentLead', 'Admin'];
const STATUS_FILTERS = ['All', 'Active', 'Inactive'];
const ALL_ROLES = ['HR', 'DepartmentLead', 'Admin', 'Candidate'];
const STAFF_ROLES = ['HR', 'DepartmentLead', 'Admin'];

const EMPTY_CREATE_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'HR',
  department: '',
  phone: '',
  skills: ''
};

const generateClientPassword = (length = 12) => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!%*?&';
  const all = upper + lower + digits + symbols;

  const getIndex = (max) => {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] % max;
  };

  const chars = [
    upper[getIndex(upper.length)],
    lower[getIndex(lower.length)],
    digits[getIndex(digits.length)],
    symbols[getIndex(symbols.length)]
  ];
  while (chars.length < length) {
    chars.push(all[getIndex(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = getIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
};

const UserManagementPage = () => {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Filters
  const [accountGroup, setAccountGroup] = useState('All'); // All | Staff | Candidates
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit modal state
  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    role: 'HR',
    department: '',
    phone: '',
    skills: '',
    bio: '',
    password: '',
    sendPasswordEmail: true,
    isActive: true
  });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Dedicated Reset Password modal state
  const [resetUser, setResetUser] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(true);
  const [sendResetEmail, setSendResetEmail] = useState(true);
  const [resetNotes, setResetNotes] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetting, setResetting] = useState(false);

  // Delete modal state
  const [deletingUser, setDeletingUser] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const currentUserId = currentUser?._id || currentUser?.id;

  const load = () => {
    setLoading(true);
    setError('');
    authAPI
      .getUsers()
      .then((res) => setUsers(res.data?.data || []))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load user accounts.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!createOpen && !editingUser && !resetUser) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setCreateOpen(false);
        setEditingUser(null);
        setResetUser(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [createOpen, editingUser, resetUser]);

  const openCreateModal = () => {
    setCreateForm(EMPTY_CREATE_FORM);
    setCreateError('');
    setCreateOpen(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setEditForm({
      name: u.name || '',
      role: u.role || 'HR',
      department: u.department || '',
      phone: u.phone || '',
      skills: Array.isArray(u.skills) ? u.skills.join(', ') : '',
      bio: u.bio || '',
      password: '',
      sendPasswordEmail: true,
      isActive: u.isActive !== false
    });
    setEditError('');
  };

  const openResetModal = (u) => {
    setResetUser(u);
    setResetPasswordVal('');
    setShowResetPassword(true);
    setSendResetEmail(true);
    setResetNotes('');
    setResetError('');
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError('');

    const trimmedName = createForm.name.trim();
    const trimmedEmail = createForm.email.trim();
    const trimmedDept = createForm.department.trim();

    if (!trimmedName) {
      setCreateError('Full name is required.');
      return;
    }
    if (!trimmedEmail) {
      setCreateError('Email address is required.');
      return;
    }
    if (createForm.password.length < 6) {
      setCreateError('Password must be at least 6 characters.');
      return;
    }
    if (createForm.role === 'DepartmentLead' && !trimmedDept) {
      setCreateError('Department is required when creating a Department Lead account.');
      return;
    }

    const payload = {
      name: trimmedName,
      email: trimmedEmail,
      password: createForm.password,
      role: createForm.role,
      department: createForm.role === 'Candidate' && !trimmedDept ? 'External' : trimmedDept,
      phone: createForm.phone.trim()
    };
    if (createForm.role === 'Candidate' && createForm.skills.trim()) {
      payload.skills = createForm.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }

    setCreating(true);
    try {
      await authAPI.createUser(payload);
      showToast(`Account created for ${trimmedName}`);
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE_FORM);
      load();
    } catch (err) {
      setCreateError(err.response?.data?.message || 'Failed to create account.');
    } finally {
      setCreating(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError('');

    const isSelf = editingUser._id === currentUserId;
    const trimmedName = editForm.name.trim();
    const trimmedDept = editForm.department.trim();

    if (!trimmedName) {
      setEditError('Full name is required.');
      return;
    }
    if (editForm.role === 'DepartmentLead' && !trimmedDept) {
      setEditError('Department is required for a Department Lead account.');
      return;
    }
    if (editForm.password && editForm.password.length < 6) {
      setEditError('New password must be at least 6 characters (or leave blank to keep unchanged).');
      return;
    }
    if (isSelf && editForm.isActive === false) {
      setEditError('You cannot deactivate your own active System Administrator account.');
      return;
    }
    if (isSelf && editForm.role !== 'Admin') {
      setEditError('You cannot demote your own System Administrator role.');
      return;
    }

    const payload = {
      name: trimmedName,
      role: editForm.role,
      department: trimmedDept,
      phone: editForm.phone.trim(),
      isActive: editForm.isActive
    };
    if (editForm.role === 'Candidate') {
      payload.skills = editForm.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      payload.bio = editForm.bio.trim();
    }
    if (editForm.password) {
      payload.password = editForm.password;
      payload.sendPasswordEmail = editForm.sendPasswordEmail;
    }

    setSavingEdit(true);
    try {
      const res = await authAPI.updateUser(editingUser._id, payload);
      const emailDelivery = res.data?.data?.emailDelivery;
      if (emailDelivery?.mode === 'development-mock') {
        showToast(`Updated ${trimmedName}. New password logged (dev mock email mode).`);
      } else if (emailDelivery && !emailDelivery.sent) {
        showToast(`Updated ${trimmedName}, but email delivery failed.`, 'error');
      } else if (emailDelivery?.sent) {
        showToast(`Updated ${trimmedName} and emailed the new password.`);
      } else {
        showToast(`Updated account for ${trimmedName}`);
      }
      if (editForm.password) {
        window.dispatchEvent(new Event('surge:password-resets-updated'));
      }
      setEditingUser(null);
      load();
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update account.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!resetUser) return;
    setResetError('');

    if (!resetPasswordVal || resetPasswordVal.length < 6) {
      setResetError('New password must be at least 6 characters.');
      return;
    }

    setResetting(true);
    try {
      const res = await authAPI.resetUserPassword(resetUser._id, {
        newPassword: resetPasswordVal,
        sendEmail: sendResetEmail,
        adminNotes: resetNotes.trim()
      });
      const emailDelivery = res.data?.data?.emailDelivery;
      if (!sendResetEmail) {
        showToast(`Password updated for ${resetUser.email}`);
      } else if (emailDelivery?.mode === 'development-mock') {
        showToast(`Password updated for ${resetUser.email} (logged in dev mock email mode).`);
      } else if (emailDelivery && !emailDelivery.sent) {
        showToast(`Password updated, but email delivery failed (${emailDelivery.error || 'SMTP error'}).`, 'error');
      } else {
        showToast(`New password sent to ${resetUser.email}`);
      }
      window.dispatchEvent(new Event('surge:password-resets-updated'));
      setResetUser(null);
      load();
    } catch (err) {
      setResetError(err.response?.data?.message || 'Failed to reset password.');
    } finally {
      setResetting(false);
    }
  };

  const handleToggleActive = async (u) => {
    if (u._id === currentUserId) {
      showToast('You cannot deactivate your own active account.', 'error');
      return;
    }
    setBusyId(u._id);
    const nextActive = u.isActive === false;
    try {
      await authAPI.updateUser(u._id, { isActive: nextActive });
      showToast(`${u.name} ${nextActive ? 'reactivated' : 'deactivated'}`);
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update account status', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deletingUser) return;
    setDeletingBusy(true);
    try {
      await authAPI.deleteUser(deletingUser._id);
      showToast(`Deleted account for ${deletingUser.name}`);
      window.dispatchEvent(new Event('surge:password-resets-updated'));
      setDeletingUser(null);
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete account', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const groupCounts = {
    All: users.length,
    Staff: users.filter((u) => STAFF_ROLES.includes(u.role)).length,
    Candidates: users.filter((u) => u.role === 'Candidate').length
  };

  const filteredUsers = users.filter((u) => {
    const matchesGroup =
      accountGroup === 'All' ||
      (accountGroup === 'Staff' && STAFF_ROLES.includes(u.role)) ||
      (accountGroup === 'Candidates' && u.role === 'Candidate');
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.department || '').toLowerCase().includes(q);
    const matchesRole = roleFilter === 'All' || u.role === roleFilter;
    const isActive = u.isActive !== false;
    const matchesStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Active' && isActive) ||
      (statusFilter === 'Inactive' && !isActive);
    return matchesGroup && matchesSearch && matchesRole && matchesStatus;
  });

  const columns = [
    {
      key: 'name',
      header: 'Account',
      render: (u) => {
        const isSelf = u._id === currentUserId;
        return (
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#171717]">{u.name}</span>
              {isSelf && (
                <span className="rounded-full bg-[#171717] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  You
                </span>
              )}
            </div>
            <p className="text-xs text-[#747474]">{u.email}</p>
          </div>
        );
      }
    },
    {
      key: 'role',
      header: 'Role',
      render: (u) => (
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            u.role === 'Candidate'
              ? 'border-blue-200 bg-blue-50 text-blue-700'
              : 'border-[#E4E4E4] bg-[#FAFAFA] text-[#171717]'
          }`}
        >
          {ROLE_LABELS[u.role] || u.role}
        </span>
      )
    },
    {
      key: 'department',
      header: 'Department',
      render: (u) =>
        u.department ? (
          <span className="font-medium text-[#171717]">{u.department}</span>
        ) : (
          <span className="text-[#A2A2A2]">—</span>
        )
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (u) => u.phone || <span className="text-[#A2A2A2]">—</span>
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (u) => {
        const active = u.isActive !== false;
        return (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              active
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-rose-200 bg-rose-50 text-[#680D11]'
            }`}
          >
            {active ? 'Active' : 'Inactive'}
          </span>
        );
      }
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (u) => {
        const isSelf = u._id === currentUserId;
        const active = u.isActive !== false;
        return (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openEditModal(u)}
              className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E4] bg-white px-2.5 py-1 text-xs font-semibold text-[#171717] transition hover:border-[#171717]"
            >
              <Edit2 className="h-3.5 w-3.5" /> Edit
            </button>
            {u.role !== 'Candidate' && (
              <button
                type="button"
                onClick={() => openResetModal(u)}
                className="inline-flex items-center gap-1 rounded-md border border-[#E91D27]/30 bg-[#E91D27]/[0.06] px-2.5 py-1 text-xs font-semibold text-[#E91D27] transition hover:bg-[#E91D27] hover:text-white"
              >
                <KeyRound className="h-3.5 w-3.5" /> Reset Password
              </button>
            )}
            <button
              type="button"
              disabled={isSelf || busyId === u._id}
              onClick={() => handleToggleActive(u)}
              title={isSelf ? 'You cannot deactivate your own account' : active ? 'Deactivate account' : 'Activate account'}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                active
                  ? 'border border-rose-200 bg-rose-50 text-[#680D11] hover:bg-rose-100'
                  : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              {active ? (
                <>
                  <UserX className="h-3.5 w-3.5" /> Deactivate
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" /> Activate
                </>
              )}
            </button>
            <button
              type="button"
              disabled={isSelf}
              onClick={() => setDeletingUser(u)}
              title={isSelf ? 'You cannot delete your own account' : 'Delete account permanently'}
              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#E91D27] transition hover:bg-[#E91D27] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        );
      }
    }
  ];

  const isEditingSelf = editingUser?._id === currentUserId;

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Account Management"
        subtitle="Create, edit, reset passwords, and manage activation status for both Staff and Candidate accounts."
        actions={
          <button type="button" onClick={openCreateModal} className="btn-primary">
            <UserPlus className="h-4 w-4" /> Create Account
          </button>
        }
      />

      <ErrorAlert message={error} />

      {/* Quick account group tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'All', label: 'All Accounts' },
          { key: 'Staff', label: 'Staff' },
          { key: 'Candidates', label: 'Candidates' }
        ].map((tab) => {
          const active = accountGroup === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setAccountGroup(tab.key);
                if (tab.key === 'Candidates') setRoleFilter('All');
              }}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-[#171717] bg-[#171717] text-white'
                  : 'border-[#E4E4E4] bg-white text-[#171717] hover:border-[#E91D27] hover:text-[#E91D27]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  active ? 'bg-white/20 text-white' : 'bg-[#F2F2F2] text-[#747474]'
                }`}
              >
                {groupCounts[tab.key]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="card space-y-4 p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative md:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#747474]" />
            <input
              aria-label="Search accounts by name or email"
              className="input-field pl-9"
              placeholder="Search by name, email, or dept..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div>
            <select
              aria-label="Filter by role"
              className="input-field"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              {ROLE_FILTERS.map((role) => (
                <option key={role} value={role}>
                  {role === 'All' ? 'All Roles' : ROLE_LABELS[role] || role}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              aria-label="Filter by status"
              className="input-field"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {STATUS_FILTERS.map((status) => (
                <option key={status} value={status}>
                  {status === 'All' ? 'All Statuses' : status}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading accounts..." />
      ) : (
        <DataTable
          columns={columns}
          data={filteredUsers}
          emptyTitle="No matching accounts found"
          emptyDescription="Try adjusting your search or role/status filters."
        />
      )}

      {/* Create Account Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-account-modal-title"
        >
          <div className="card relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E4] pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[#E91D27]" />
                <h2 id="create-account-modal-title" className="text-lg font-bold text-[#000000]">
                  Create Account
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close create account modal"
                className="rounded-lg p-1 text-[#747474] hover:bg-[#F4F4F4] hover:text-[#171717]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ErrorAlert message={createError} />

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="create-emp-name" className="mb-1 block text-xs font-semibold text-[#171717]">
                  Full Name *
                </label>
                <input
                  id="create-emp-name"
                  required
                  className="input-field"
                  placeholder="e.g., Kasun Perera"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                />
              </div>

              <div>
                <label htmlFor="create-emp-email" className="mb-1 block text-xs font-semibold text-[#171717]">
                  Email Address *
                </label>
                <input
                  id="create-emp-email"
                  type="email"
                  required
                  className="input-field"
                  placeholder="e.g., user@surgeglobal.demo"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                />
              </div>

              <div>
                <label htmlFor="create-emp-password" className="mb-1 block text-xs font-semibold text-[#171717]">
                  Initial Password (min 6 chars) *
                </label>
                <input
                  id="create-emp-password"
                  type="password"
                  minLength={6}
                  required
                  className="input-field"
                  placeholder="At least 6 characters"
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="create-emp-role" className="mb-1 block text-xs font-semibold text-[#171717]">
                    Role *
                  </label>
                  <select
                    id="create-emp-role"
                    className="input-field"
                    value={createForm.role}
                    onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                  >
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="create-emp-department" className="mb-1 block text-xs font-semibold text-[#171717]">
                    Department {createForm.role === 'DepartmentLead' ? '*' : '(Optional)'}
                  </label>
                  <input
                    id="create-emp-department"
                    list="admin-dept-suggestions"
                    required={createForm.role === 'DepartmentLead'}
                    className="input-field"
                    placeholder={
                      createForm.role === 'DepartmentLead'
                        ? 'Required, e.g. Engineering'
                        : createForm.role === 'Candidate'
                          ? 'External'
                          : 'e.g. People & Talent'
                    }
                    value={createForm.department}
                    onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                  />
                  <datalist id="admin-dept-suggestions">
                    {DEPARTMENT_SUGGESTIONS.map((dept) => (
                      <option key={dept} value={dept} />
                    ))}
                  </datalist>
                </div>
              </div>

              {createForm.role === 'Candidate' && (
                <div>
                  <label htmlFor="create-cand-skills" className="mb-1 block text-xs font-semibold text-[#171717]">
                    Skills (Comma-separated, Optional)
                  </label>
                  <input
                    id="create-cand-skills"
                    className="input-field"
                    placeholder="e.g., React, Node.js, SQL"
                    value={createForm.skills}
                    onChange={(e) => setCreateForm({ ...createForm, skills: e.target.value })}
                  />
                </div>
              )}

              <div>
                <label htmlFor="create-emp-phone" className="mb-1 block text-xs font-semibold text-[#171717]">
                  Phone (Optional)
                </label>
                <input
                  id="create-emp-phone"
                  className="input-field"
                  placeholder="+94 77 000 0000"
                  value={createForm.phone}
                  onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-[#E4E4E4] pt-4">
                <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={creating} className="btn-primary">
                  {creating ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Account Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-account-modal-title"
        >
          <div className="card relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E4] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#E91D27]" />
                <div>
                  <h2 id="edit-account-modal-title" className="text-lg font-bold text-[#000000]">
                    Edit Account
                  </h2>
                  <p className="text-xs text-[#747474]">{editingUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Close edit account modal"
                className="rounded-lg p-1 text-[#747474] hover:bg-[#F4F4F4] hover:text-[#171717]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ErrorAlert message={editError} />

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="edit-emp-name" className="mb-1 block text-xs font-semibold text-[#171717]">
                  Full Name *
                </label>
                <input
                  id="edit-emp-name"
                  required
                  className="input-field"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="edit-emp-role" className="mb-1 block text-xs font-semibold text-[#171717]">
                    Role *
                  </label>
                  <select
                    id="edit-emp-role"
                    disabled={isEditingSelf}
                    className={`input-field ${isEditingSelf ? 'cursor-not-allowed bg-[#F2F2F2] text-[#747474]' : ''}`}
                    value={editForm.role}
                    onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                  >
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                  {isEditingSelf && (
                    <p className="mt-1 text-[11px] text-[#747474]">
                      You cannot demote your own Admin role.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="edit-emp-department" className="mb-1 block text-xs font-semibold text-[#171717]">
                    Department {editForm.role === 'DepartmentLead' ? '*' : '(Optional)'}
                  </label>
                  <input
                    id="edit-emp-department"
                    list="admin-edit-dept-suggestions"
                    required={editForm.role === 'DepartmentLead'}
                    className="input-field"
                    placeholder={editForm.role === 'DepartmentLead' ? 'Required for Department Lead' : 'Optional'}
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                  />
                  <datalist id="admin-edit-dept-suggestions">
                    {DEPARTMENT_SUGGESTIONS.map((dept) => (
                      <option key={dept} value={dept} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label htmlFor="edit-emp-phone" className="mb-1 block text-xs font-semibold text-[#171717]">
                  Phone
                </label>
                <input
                  id="edit-emp-phone"
                  className="input-field"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                />
              </div>

              {editForm.role === 'Candidate' && (
                <>
                  <div>
                    <label htmlFor="edit-cand-skills" className="mb-1 block text-xs font-semibold text-[#171717]">
                      Skills (Comma-separated)
                    </label>
                    <input
                      id="edit-cand-skills"
                      className="input-field"
                      placeholder="e.g., React, Node.js, MongoDB"
                      value={editForm.skills}
                      onChange={(e) => setEditForm({ ...editForm, skills: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-cand-bio" className="mb-1 block text-xs font-semibold text-[#171717]">
                      Candidate Bio
                    </label>
                    <textarea
                      id="edit-cand-bio"
                      rows={2}
                      className="input-field resize-none"
                      value={editForm.bio}
                      onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                    />
                  </div>
                </>
              )}

              {editingUser.role === 'Candidate' ? (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
                  Candidates reset their own passwords automatically via the <strong>Forgot Password</strong> email link.
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] p-3.5">
                  <label htmlFor="edit-emp-password" className="block text-xs font-semibold text-[#171717]">
                    Reset Password (Optional — leave blank to keep unchanged)
                  </label>
                  <input
                    id="edit-emp-password"
                    type="password"
                    minLength={6}
                    className="input-field"
                    placeholder="Enter new password (min 6 chars)"
                    value={editForm.password}
                    onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                  />
                  {editForm.password && (
                    <label className="flex items-center gap-2 text-xs font-medium text-[#171717]">
                      <input
                        type="checkbox"
                        checked={editForm.sendPasswordEmail}
                        onChange={(e) => setEditForm({ ...editForm, sendPasswordEmail: e.target.checked })}
                        className="h-4 w-4 accent-[#E91D27]"
                      />
                      Send new password to user&apos;s email address ({editingUser.email})
                    </label>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#171717]">Account Active</p>
                  <p className="text-xs text-[#747474]">
                    {isEditingSelf
                      ? 'You cannot deactivate your own active account.'
                      : 'Inactive accounts are immediately blocked from signing in.'}
                  </p>
                </div>
                <input
                  id="edit-emp-active"
                  aria-label="Account active status"
                  type="checkbox"
                  disabled={isEditingSelf}
                  checked={editForm.isActive}
                  onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
                  className="h-5 w-5 accent-[#E91D27] disabled:cursor-not-allowed"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-[#E4E4E4] pt-4">
                <button type="button" onClick={() => setEditingUser(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={savingEdit} className="btn-primary">
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset & Email Password Modal */}
      {resetUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-user-password-modal-title"
        >
          <div className="card relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E4] pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-[#E91D27]" />
                <div>
                  <h2 id="reset-user-password-modal-title" className="text-lg font-bold text-[#000000]">
                    Reset &amp; Email Password
                  </h2>
                  <p className="text-xs text-[#747474]">
                    {resetUser.name} ({ROLE_LABELS[resetUser.role] || resetUser.role})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetUser(null)}
                aria-label="Close reset password modal"
                className="rounded-lg p-1 text-[#747474] hover:bg-[#F4F4F4] hover:text-[#171717]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] p-3.5 text-xs text-[#171717]">
              <p>
                <span className="font-semibold">Account Email:</span>{' '}
                <span className="font-mono text-[#E91D27]">{resetUser.email}</span>
              </p>
              <p className="mt-1 text-[#747474]">
                Any pending forgot-password requests for this user will automatically be marked as completed.
              </p>
            </div>

            <div className="mt-3">
              <ErrorAlert message={resetError} />
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="mt-4 space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="direct-reset-password" className="text-xs font-semibold text-[#171717]">
                    New Password (min 6 chars) *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetPasswordVal(generateClientPassword(12));
                      setShowResetPassword(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E91D27]/30 bg-[#E91D27]/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#E91D27] transition hover:bg-[#E91D27] hover:text-white"
                  >
                    <Sparkles className="h-3 w-3" /> Generate Strong Password
                  </button>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      id="direct-reset-password"
                      type={showResetPassword ? 'text' : 'password'}
                      minLength={6}
                      required
                      className="input-field pr-10 font-mono"
                      placeholder="Enter or generate a new password"
                      value={resetPasswordVal}
                      onChange={(e) => setResetPasswordVal(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword(!showResetPassword)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-2.5 text-[#747474] hover:text-[#171717]"
                    >
                      {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!resetPasswordVal) return;
                      try {
                        await navigator.clipboard.writeText(resetPasswordVal);
                        showToast('Password copied to clipboard.');
                      } catch {
                        showToast('Could not copy automatically.', 'error');
                      }
                    }}
                    disabled={!resetPasswordVal}
                    title="Copy password"
                    aria-label="Copy password"
                    className="btn-secondary px-3 disabled:opacity-40"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] px-3.5 py-2.5 text-xs font-medium text-[#171717]">
                <input
                  type="checkbox"
                  checked={sendResetEmail}
                  onChange={(e) => setSendResetEmail(e.target.checked)}
                  className="h-4 w-4 accent-[#E91D27]"
                />
                <span>Email new password to <strong className="font-mono">{resetUser.email}</strong></span>
              </label>

              <div>
                <label htmlFor="direct-reset-notes" className="mb-1 block text-xs font-semibold text-[#171717]">
                  Admin Notes <span className="font-normal text-[#747474]">(Optional)</span>
                </label>
                <textarea
                  id="direct-reset-notes"
                  rows={2}
                  maxLength={500}
                  className="input-field resize-none"
                  placeholder="Optional internal note..."
                  value={resetNotes}
                  onChange={(e) => setResetNotes(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-[#E4E4E4] pt-4">
                <button type="button" onClick={() => setResetUser(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={resetting} className="btn-primary">
                  <Mail className="h-4 w-4" />
                  {resetting ? 'Updating...' : sendResetEmail ? 'Reset & Email Password' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingUser)}
        title="Delete User Account"
        description={
          deletingUser?.role === 'Candidate'
            ? 'This will permanently delete the candidate account along with all of their submitted applications and uploaded CV files. This action cannot be undone.'
            : 'This will permanently delete this staff account and any pending password reset requests associated with it. This action cannot be undone.'
        }
        itemLabel={
          deletingUser
            ? `${deletingUser.name} (${deletingUser.email}) — ${ROLE_LABELS[deletingUser.role] || deletingUser.role}`
            : ''
        }
        confirmLabel="Delete Account"
        loading={deletingBusy}
        onConfirm={handleConfirmDeleteUser}
        onCancel={() => setDeletingUser(null)}
      />
    </div>
  );
};

export default UserManagementPage;
