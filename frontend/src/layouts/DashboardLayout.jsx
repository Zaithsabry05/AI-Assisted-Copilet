import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import * as Icons from 'lucide-react';
import SurgeLogo from '../components/common/SurgeLogo';
import { useAuth } from '../hooks/useAuth';
import { authAPI } from '../services/api';
import { DASHBOARD_NAVIGATION } from '../data/navigationConfig';
import { ROLE_LABELS } from '../utils/constants';

const DashboardLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingResetCount, setPendingResetCount] = useState(0);

  const navItems = DASHBOARD_NAVIGATION[user?.role] || [];

  useEffect(() => {
    if (user?.role !== 'Admin') {
      setPendingResetCount(0);
      return;
    }

    let cancelled = false;
    const fetchPendingCount = () => {
      authAPI
        .getPasswordResetRequests({ status: 'Pending' })
        .then((res) => {
          if (!cancelled) {
            const list = res.data?.data || [];
            setPendingResetCount(Array.isArray(list) ? list.length : 0);
          }
        })
        .catch(() => {});
    };

    fetchPendingCount();
    const interval = window.setInterval(fetchPendingCount, 20000);
    window.addEventListener('surge:password-resets-updated', fetchPendingCount);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('surge:password-resets-updated', fetchPendingCount);
    };
  }, [user?.role]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const renderIcon = (name) => {
    const IconComp = Icons[name] || Icons.Circle;
    return <IconComp className="h-4 w-4 shrink-0" />;
  };

  const initials = (user?.name || 'SG')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('');

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  const sidebarContent = (
    <div className="relative flex h-full flex-col overflow-hidden border-r border-white/10 bg-[#171717] text-white shadow-[8px_0_30px_-14px_rgba(0,0,0,0.45)]">
      <div className="pointer-events-none absolute -left-20 top-16 h-48 w-48 rounded-full bg-[#E91D27]/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-20 h-40 w-40 rounded-full bg-[#680D11]/25 blur-3xl" />

      <div className="relative flex items-center justify-between border-b border-white/10 px-5 py-4">
        <Link to="/">
          <SurgeLogo variant="light" showTagline={false} />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
          className="rounded-lg p-1 text-[#C6C6C6] hover:bg-white/10 lg:hidden"
        >
          <Icons.X className="h-5 w-5" />
        </button>
      </div>

      <div className="relative border-b border-white/10 px-5 py-3.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E91D27]/40 bg-[#E91D27]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E91D27]" />
          {ROLE_LABELS[user?.role] || user?.role}
        </span>
        {user?.role === 'DepartmentLead' && user?.department && (
          <p className="mt-2 truncate text-xs font-semibold text-[#C6C6C6]">
            {user.department} Department
          </p>
        )}
      </div>

      <nav className="relative flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/hr/vacancies'}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-all duration-300 ease-out ${
                isActive
                  ? 'translate-x-0.5 bg-[#E91D27] text-white shadow-[0_8px_20px_-6px_rgba(233,29,39,0.6)]'
                  : 'text-[#C6C6C6] hover:translate-x-0.5 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <span className="flex min-w-0 items-center gap-3">
              {renderIcon(item.icon)}
              <span className="truncate">{item.label}</span>
            </span>
            {item.path === '/admin/password-resets' && pendingResetCount > 0 && (
              <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#E91D27]">
                {pendingResetCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="relative border-t border-white/10 p-4">
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2.5 backdrop-blur-sm">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E91D27] text-xs font-extrabold text-white shadow-[0_6px_16px_-4px_rgba(233,29,39,0.55)]">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <p className="truncate text-[11px] text-[#A2A2A2]">{user?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-white transition-all duration-300 hover:border-[#E91D27] hover:bg-[#E91D27] hover:text-white"
        >
          <Icons.LogOut className="h-4 w-4" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#FAFAFA]">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          {sidebarContent}
        </div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">
            {sidebarContent}
          </div>
          <div className="flex-1 bg-black/60 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#E4E4E4] bg-white/95 px-4 py-3 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-[#E4E4E4] bg-white p-2 text-[#171717] transition hover:border-[#E91D27] hover:text-[#E91D27] lg:hidden"
              aria-label="Open sidebar"
            >
              <Icons.Menu className="h-5 w-5" />
            </button>
            <Link
              to="/careers"
              className="hidden items-center gap-1.5 rounded-full border border-[#E4E4E4] bg-[#FAFAFA] px-3.5 py-1.5 text-xs font-semibold text-[#171717] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#E91D27] hover:bg-white hover:text-[#E91D27] sm:inline-flex"
            >
              <Icons.Globe className="h-3.5 w-3.5 text-[#E91D27]" /> Public Careers Portal
            </Link>
          </div>

          <div className="flex items-center gap-3">
            {user?.role === 'Admin' && pendingResetCount > 0 && (
              <Link
                to="/admin/password-resets"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E91D27]/30 bg-[#E91D27]/[0.08] px-3 py-1.5 text-xs font-semibold text-[#E91D27] transition hover:border-[#E91D27] hover:bg-[#E91D27] hover:text-white"
              >
                <Icons.KeyRound className="h-3.5 w-3.5" />
                <span>
                  {pendingResetCount} Reset Request{pendingResetCount === 1 ? '' : 's'}
                </span>
              </Link>
            )}
            <Link
              to="/account/security"
              className="flex items-center gap-2.5 rounded-lg border border-[#E4E4E4] bg-white px-3 py-1.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#171717]"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#171717] text-[11px] font-bold text-white">
                {initials}
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-bold text-[#000000]">{user?.name}</p>
                <p className="text-[10px] font-semibold text-[#E91D27]">{ROLE_LABELS[user?.role] || user?.role}</p>
              </div>
            </Link>
          </div>
        </header>

        <main key={location.pathname} className="flex-1 animate-page-enter p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
