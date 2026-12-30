import { useEffect, useState } from 'react';
import {
  UserPlus,
  Search,
  Edit2,
  X,
  ShieldCheck,
  UserCheck,
  UserX
} from 'lucide-react';
import { authAPI } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { DEPARTMENT_SUGGESTIONS, ROLE_LABELS } from '../../utils/constants';
import PageHeader from '../../components/common/PageHeader';
import DataTable from '../../components/tables/DataTable';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';

const ROLE_FILTERS = ['All', 'HR', 'DepartmentLead', 'Admin', 'Candidate'];
const STATUS_FILTERS = ['All', 'Active', 'Inactive'];
const STAFF_ROLES = ['HR', 'DepartmentLead', 'Admin'];

const EMPTY_CREATE_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'HR',
  department: '',
  phone: ''
};

const UserManagementPage = () => {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Filters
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
    password: '',
    isActive: true
  });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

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
    if (!createOpen && !editingUser) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setCreateOpen(false);
        setEditingUser(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [createOpen, editingUser]);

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
      password: '',
      isActive: u.isActive !== false
    });
    setEditError('');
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

    setCreating(true);
    try {
      await authAPI.createUser({
        name: trimmedName,
        email: trimmedEmail,
        password: createForm.password,
        role: createForm.role,
        department: trimmedDept,
        phone: createForm.phone.trim()
      });
      showToast(`Employee account created for ${trimmedName}`);
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE_FORM);
      load();
    } catch (err) {
      setCreateError(err.response?.data?.message || 'Failed to create employee account.');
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
    if (editForm.password) {
      payload.password = editForm.password;
    }

    setSavingEdit(true);
    try {
      await authAPI.updateUser(editingUser._id, payload);
      showToast(`Updated account for ${trimmedName}`);
      setEditingUser(null);
      load();
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update account.');
    } finally {
      setSavingEdit(false);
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

  const filteredUsers = users.filter((u) => {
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
    return matchesSearch && matchesRole && matchesStatus;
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
        <span className="inline-flex items-center rounded-full border border-[#E4E4E4] bg-[#FAFAFA] px-2.5 py-0.5 text-xs font-semibold text-[#171717]">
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
          </div>
        );
      }
    }
  ];

  const isEditingSelf = editingUser?._id === currentUserId;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee Account Management"
        subtitle="Create, edit, assign departments, and manage activation status for Surge Global accounts."
        actions={
          <button type="button" onClick={openCreateModal} className="btn-primary">
            <UserPlus className="h-4 w-4" /> Create Employee Account
          </button>
        }
      />

      <ErrorAlert message={error} />

      <div className="card space-y-4 p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative md:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#747474]" />
            <input
              aria-label="Search accounts by name or email"
              className="input-field pl-9"
              placeholder="Search by name or email..."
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

      {/* Create Employee Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-employee-modal-title"
        >
          <div className="card relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E4] pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[#E91D27]" />
                <h2 id="create-employee-modal-title" className="text-lg font-bold text-[#000000]">
                  Create Employee Account
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close create employee modal"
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
                  Work Email *
                </label>
                <input
                  id="create-emp-email"
                  type="email"
                  required
                  className="input-field"
                  placeholder="e.g., qa.lead@surgeglobal.demo"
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
                    {STAFF_ROLES.map((r) => (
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
                    placeholder={createForm.role === 'DepartmentLead' ? 'Required, e.g. Engineering' : 'e.g. People & Talent'}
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

      {/* Edit Employee Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-employee-modal-title"
        >
          <div className="card relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E4] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#E91D27]" />
                <div>
                  <h2 id="edit-employee-modal-title" className="text-lg font-bold text-[#000000]">
                    Edit Account
                  </h2>
                  <p className="text-xs text-[#747474]">{editingUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Close edit employee modal"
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
                    {STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                    {editingUser.role === 'Candidate' && (
                      <option value="Candidate">{ROLE_LABELS.Candidate}</option>
                    )}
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

              <div>
                <label htmlFor="edit-emp-password" className="mb-1 block text-xs font-semibold text-[#171717]">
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
              </div>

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
    </div>
  );
};

export default UserManagementPage;
