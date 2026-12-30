import { useEffect, useState } from 'react';
import {
  KeyRound,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  X,
  Eye,
  EyeOff,
  Copy,
  Sparkles,
  Mail,
  Trash2
} from 'lucide-react';
import { authAPI } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import { ROLE_LABELS } from '../../utils/constants';
import PageHeader from '../../components/common/PageHeader';
import DataTable from '../../components/tables/DataTable';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ErrorAlert from '../../components/common/ErrorAlert';
import ConfirmDeleteModal from '../../components/common/ConfirmDeleteModal';

const STATUS_TABS = ['Pending', 'Completed', 'Rejected', 'All'];
const ROLE_FILTERS = ['All', 'HR', 'DepartmentLead', 'Admin'];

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

const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
};

const deliveryBadge = (status) => {
  if (status === 'Sent') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
        <Mail className="h-3 w-3" /> Emailed
      </span>
    );
  }
  if (status === 'MockSent') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
        <Mail className="h-3 w-3" /> Dev Mock Email
      </span>
    );
  }
  if (status === 'Failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-[#680D11]">
        <Mail className="h-3 w-3" /> Email Failed
      </span>
    );
  }
  return null;
};

const PasswordResetRequestsPage = () => {
  const { showToast } = useToast();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [deliveryNotice, setDeliveryNotice] = useState(null);

  const [statusTab, setStatusTab] = useState('Pending');
  const [roleFilter, setRoleFilter] = useState('All');
  const [search, setSearch] = useState('');

  // Complete modal state
  const [selectedReq, setSelectedReq] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [adminNotes, setAdminNotes] = useState('');
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Reject modal state
  const [rejectingReq, setRejectingReq] = useState(null);
  const [rejectNotes, setRejectNotes] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [rejecting, setRejecting] = useState(false);

  // Delete modal state
  const [deletingReq, setDeletingReq] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const loadRequests = (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');
    authAPI
      .getPasswordResetRequests()
      .then((res) => setRequests(res.data?.data || []))
      .catch((err) => {
        if (!silent) {
          setError(err.response?.data?.message || 'Failed to load password reset requests.');
        }
      })
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  };

  useEffect(() => {
    loadRequests(false);
    const interval = window.setInterval(() => loadRequests(true), 20000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!selectedReq && !rejectingReq) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedReq(null);
        setRejectingReq(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedReq, rejectingReq]);

  const openCompleteModal = (req) => {
    setSelectedReq(req);
    setNewPassword('');
    setShowPassword(true);
    setAdminNotes('');
    setModalError('');
  };

  const openRejectModal = (req) => {
    setRejectingReq(req);
    setRejectNotes('');
    setRejectError('');
  };

  const handleGenerate = () => {
    const generated = generateClientPassword(12);
    setNewPassword(generated);
    setShowPassword(true);
  };

  const handleCopy = async () => {
    if (!newPassword) return;
    try {
      await navigator.clipboard.writeText(newPassword);
      showToast('Password copied to clipboard.');
    } catch {
      showToast('Could not copy automatically. Please copy manually.', 'error');
    }
  };

  const handleCompleteSubmit = async (e) => {
    e.preventDefault();
    if (!selectedReq) return;
    setModalError('');

    if (!newPassword || newPassword.length < 6) {
      setModalError('New password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authAPI.completePasswordResetRequest(selectedReq._id, {
        newPassword,
        adminNotes: adminNotes.trim()
      });
      const emailDelivery = res.data?.data?.emailDelivery;
      const targetEmail = selectedReq.userEmail || selectedReq.userId?.email;

      if (emailDelivery?.mode === 'development-mock') {
        setDeliveryNotice({
          tone: 'amber',
          title: `Password updated for ${targetEmail} (Development Mock Email Mode)`,
          body: 'SMTP is not configured on the server, so the email was logged to the backend console instead of delivered via SMTP.'
        });
      } else if (emailDelivery && !emailDelivery.sent) {
        setDeliveryNotice({
          tone: 'rose',
          title: `Password updated for ${targetEmail}, but email delivery failed`,
          body: emailDelivery.error || 'Please check SMTP settings and share the new password securely.'
        });
      } else {
        setDeliveryNotice({
          tone: 'emerald',
          title: `New password sent to ${targetEmail}`,
          body: 'The user can now sign in with the new password.'
        });
      }

      showToast(res.data?.message || `Password updated and sent to ${targetEmail}`);
      setSelectedReq(null);
      window.dispatchEvent(new Event('surge:password-resets-updated'));
      loadRequests(false);
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectingReq) return;
    setRejectError('');
    setRejecting(true);
    try {
      await authAPI.rejectPasswordResetRequest(rejectingReq._id, {
        adminNotes: rejectNotes.trim()
      });
      showToast(`Reset request rejected for ${rejectingReq.userEmail}`);
      setRejectingReq(null);
      window.dispatchEvent(new Event('surge:password-resets-updated'));
      loadRequests(false);
    } catch (err) {
      setRejectError(err.response?.data?.message || 'Failed to reject request.');
    } finally {
      setRejecting(false);
    }
  };

  const handleConfirmDeleteReq = async () => {
    if (!deletingReq) return;
    setDeletingBusy(true);
    try {
      await authAPI.deletePasswordResetRequest(deletingReq._id);
      showToast(`Deleted reset request for ${deletingReq.userEmail}`);
      window.dispatchEvent(new Event('surge:password-resets-updated'));
      setDeletingReq(null);
      loadRequests(false);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete reset request', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const counts = {
    Pending: requests.filter((r) => r.status === 'Pending').length,
    Completed: requests.filter((r) => r.status === 'Completed').length,
    Rejected: requests.filter((r) => r.status === 'Rejected').length,
    All: requests.length
  };

  const filteredRequests = requests.filter((r) => {
    const matchesStatus = statusTab === 'All' || r.status === statusTab;
    const matchesRole = roleFilter === 'All' || r.userRole === roleFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (r.userName || '').toLowerCase().includes(q) ||
      (r.userEmail || '').toLowerCase().includes(q) ||
      (r.userDepartment || '').toLowerCase().includes(q);
    return matchesStatus && matchesRole && matchesSearch;
  });

  const columns = [
    {
      key: 'user',
      header: 'User',
      render: (r) => {
        const isActive = r.userId ? r.userId.isActive !== false : true;
        return (
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#171717]">{r.userName}</span>
              {!isActive && (
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#680D11]">
                  Inactive
                </span>
              )}
            </div>
            <p className="text-xs text-[#747474]">{r.userEmail}</p>
          </div>
        );
      }
    },
    {
      key: 'role',
      header: 'Role & Department',
      render: (r) => (
        <div className="space-y-1">
          <span className="inline-flex items-center rounded-full border border-[#E4E4E4] bg-[#FAFAFA] px-2.5 py-0.5 text-xs font-semibold text-[#171717]">
            {ROLE_LABELS[r.userRole] || r.userRole}
          </span>
          {r.userDepartment && (
            <p className="text-xs text-[#747474]">{r.userDepartment}</p>
          )}
        </div>
      )
    },
    {
      key: 'details',
      header: 'Request Details',
      render: (r) => (
        <div className="max-w-xs space-y-1">
          <p className="text-xs font-medium text-[#171717]">{formatDateTime(r.createdAt)}</p>
          {r.reason ? (
            <p className="text-xs text-[#747474]">{r.reason}</p>
          ) : (
            <p className="text-xs text-[#A2A2A2]">No note provided</p>
          )}
        </div>
      )
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => {
        const cls =
          r.status === 'Pending'
            ? 'border-amber-200 bg-amber-50 text-amber-800'
            : r.status === 'Completed'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-rose-200 bg-rose-50 text-[#680D11]';
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
                {r.status}
              </span>
              {r.status === 'Completed' && deliveryBadge(r.emailDeliveryStatus)}
            </div>
            {r.handledBy?.name && (
              <p className="text-[11px] text-[#747474]">By {r.handledBy.name}</p>
            )}
          </div>
        );
      }
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) =>
        r.status === 'Pending' ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openCompleteModal(r)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#E91D27] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#171717]"
            >
              <KeyRound className="h-3.5 w-3.5" /> Set Password &amp; Email
            </button>
            <button
              type="button"
              onClick={() => openRejectModal(r)}
              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-[#680D11] transition hover:bg-rose-100"
            >
              <XCircle className="h-3.5 w-3.5" /> Reject
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 max-w-xs text-xs text-[#747474]">
            <div className="space-y-0.5">
              <p className="font-medium text-[#171717]">{formatDateTime(r.handledAt)}</p>
              {r.adminNotes && <p>{r.adminNotes}</p>}
            </div>
            <button
              type="button"
              onClick={() => setDeletingReq(r)}
              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#E91D27] transition hover:bg-[#E91D27] hover:text-white"
            >
              <Trash2 className="h-3 w-3" /> Delete
            </button>
          </div>
        )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Password Reset Requests"
        subtitle="Review forgot-password requests from internal Staff, create new passwords, and email credentials. Candidates reset their own passwords automatically via email link."
        actions={
          <button
            type="button"
            onClick={() => loadRequests(true)}
            disabled={refreshing}
            className="btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        }
      />

      <ErrorAlert message={error} />

      {deliveryNotice && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-sm ${
            deliveryNotice.tone === 'emerald'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : deliveryNotice.tone === 'amber'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-rose-200 bg-rose-50 text-[#680D11]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">{deliveryNotice.title}</p>
              <p className="mt-0.5 text-xs opacity-90">{deliveryNotice.body}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDeliveryNotice(null)}
            aria-label="Dismiss notice"
            className="rounded p-1 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Status tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => {
          const active = statusTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusTab(tab)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-[#171717] bg-[#171717] text-white'
                  : 'border-[#E4E4E4] bg-white text-[#171717] hover:border-[#E91D27] hover:text-[#E91D27]'
              }`}
            >
              <span>{tab}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  active
                    ? 'bg-white/20 text-white'
                    : tab === 'Pending' && counts.Pending > 0
                      ? 'bg-[#E91D27] text-white'
                      : 'bg-[#F2F2F2] text-[#747474]'
                }`}
              >
                {counts[tab]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#747474]" />
            <input
              aria-label="Search password reset requests"
              className="input-field pl-9"
              placeholder="Search by user name, email, or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div>
            <select
              aria-label="Filter reset requests by role"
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
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading password reset requests..." />
      ) : (
        <DataTable
          columns={columns}
          data={filteredRequests}
          emptyTitle={statusTab === 'Pending' ? 'No pending reset requests' : 'No matching reset requests'}
          emptyDescription={
            statusTab === 'Pending'
              ? 'Forgot-password requests from internal Staff will appear here automatically. Candidates reset their own passwords via email.'
              : 'Try switching status tabs or clearing your filters.'
          }
        />
      )}

      {/* Set Password & Email Modal */}
      {selectedReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="complete-reset-modal-title"
        >
          <div className="card relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E4] pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-[#E91D27]" />
                <div>
                  <h2 id="complete-reset-modal-title" className="text-lg font-bold text-[#000000]">
                    Set New Password &amp; Email
                  </h2>
                  <p className="text-xs text-[#747474]">
                    {selectedReq.userName} ({ROLE_LABELS[selectedReq.userRole] || selectedReq.userRole})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReq(null)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-[#747474] hover:bg-[#F4F4F4] hover:text-[#171717]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[#E4E4E4] bg-[#FAFAFA] p-3.5 text-xs text-[#171717]">
              <p>
                <span className="font-semibold">Recipient Email:</span>{' '}
                <span className="font-mono text-[#E91D27]">{selectedReq.userEmail}</span>
              </p>
              {selectedReq.reason && (
                <p className="mt-1.5 text-[#747474]">
                  <span className="font-semibold text-[#171717]">User Note:</span> {selectedReq.reason}
                </p>
              )}
              <p className="mt-2 text-[#747474]">
                The new password will immediately replace the user&apos;s current password and be emailed to{' '}
                <strong className="text-[#171717]">{selectedReq.userEmail}</strong>.
              </p>
            </div>

            <div className="mt-3">
              <ErrorAlert message={modalError} />
            </div>

            <form onSubmit={handleCompleteSubmit} className="mt-4 space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="reset-new-password" className="text-xs font-semibold text-[#171717]">
                    New Password (min 6 chars) *
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerate}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E91D27]/30 bg-[#E91D27]/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#E91D27] transition hover:bg-[#E91D27] hover:text-white"
                  >
                    <Sparkles className="h-3 w-3" /> Generate Strong Password
                  </button>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      id="reset-new-password"
                      type={showPassword ? 'text' : 'password'}
                      minLength={6}
                      required
                      className="input-field pr-10 font-mono"
                      placeholder="Enter or generate a new password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-2.5 text-[#747474] hover:text-[#171717]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    disabled={!newPassword}
                    title="Copy password"
                    aria-label="Copy password"
                    className="btn-secondary px-3 disabled:opacity-40"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reset-admin-notes" className="mb-1 block text-xs font-semibold text-[#171717]">
                  Admin Notes <span className="font-normal text-[#747474]">(Optional, internal record)</span>
                </label>
                <textarea
                  id="reset-admin-notes"
                  rows={2}
                  maxLength={500}
                  className="input-field resize-none"
                  placeholder="e.g., Verified identity and sent replacement password"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-[#E4E4E4] pt-4">
                <button type="button" onClick={() => setSelectedReq(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btn-primary">
                  <Mail className="h-4 w-4" />
                  {submitting ? 'Updating & Sending...' : 'Update & Email Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Request Modal */}
      {rejectingReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-reset-modal-title"
        >
          <div className="card relative w-full max-w-md p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E4] pb-3">
              <div className="flex items-center gap-2">
                <XCircle className="h-5 w-5 text-[#E91D27]" />
                <h2 id="reject-reset-modal-title" className="text-lg font-bold text-[#000000]">
                  Reject Reset Request
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRejectingReq(null)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-[#747474] hover:bg-[#F4F4F4] hover:text-[#171717]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm text-[#747474]">
              Reject password reset request for <strong className="text-[#171717]">{rejectingReq.userName}</strong> ({rejectingReq.userEmail}).
            </p>

            <div className="mt-3">
              <ErrorAlert message={rejectError} />
            </div>

            <form onSubmit={handleRejectSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="reject-admin-notes" className="mb-1 block text-xs font-semibold text-[#171717]">
                  Reason / Notes <span className="font-normal text-[#747474]">(Optional)</span>
                </label>
                <textarea
                  id="reject-admin-notes"
                  rows={3}
                  maxLength={500}
                  className="input-field resize-none"
                  placeholder="Optional reason for rejecting this request..."
                  value={rejectNotes}
                  onChange={(e) => setRejectNotes(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-[#E4E4E4] pt-4">
                <button type="button" onClick={() => setRejectingReq(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={rejecting} className="btn-primary">
                  {rejecting ? 'Rejecting...' : 'Confirm Reject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingReq)}
        title="Delete Password Reset Request"
        description="Remove this processed password reset request from the history queue. This action cannot be undone."
        itemLabel={
          deletingReq ? `${deletingReq.userName} (${deletingReq.userEmail}) — ${deletingReq.status}` : ''
        }
        confirmLabel="Delete Request"
        loading={deletingBusy}
        onConfirm={handleConfirmDeleteReq}
        onCancel={() => setDeletingReq(null)}
      />
    </div>
  );
};

export default PasswordResetRequestsPage;
