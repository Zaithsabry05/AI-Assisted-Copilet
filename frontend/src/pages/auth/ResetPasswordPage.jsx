import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Eye, EyeOff, KeyRound, Info } from 'lucide-react';
import { authAPI } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import ErrorAlert from '../../components/common/ErrorAlert';

const ResetPasswordPage = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const urlToken = (params.get('token') || '').trim();
  const [token, setToken] = useState(urlToken);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tokenError, setTokenError] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setTokenError(false);

    const trimmedToken = token.trim();
    if (!trimmedToken) {
      setError('A valid password reset token is required.');
      setTokenError(true);
      return;
    }
    if (password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter the same password.');
      return;
    }

    setLoading(true);
    try {
      await authAPI.resetPassword({ token: trimmedToken, password });
      showToast('Password updated! Please sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      const msg = err.response?.data?.message || 'Reset failed. Please try again.';
      setError(msg);
      if (err.response?.status === 400) {
        setTokenError(true);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="card p-8">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#E91D27]/10 text-[#E91D27]">
          <KeyRound className="h-6 w-6" />
        </div>

        <h1 className="text-2xl font-bold text-[#000000]">Set Your New Password</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#747474]">
          {urlToken
            ? 'Choose a strong new password for your Surge Global Hiring Copilot account.'
            : 'Open the link from your password reset email, or paste your reset token below.'}
        </p>

        {!urlToken && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <p>
              Don&apos;t have a reset link yet?{' '}
              <Link to="/forgot-password" className="font-semibold underline hover:text-[#000000]">
                Request a new password reset email
              </Link>
              .
            </p>
          </div>
        )}

        <div className="mt-4">
          <ErrorAlert message={error} />
          {tokenError && (
            <p className="mt-2 text-xs text-[#747474]">
              Link expired or already used?{' '}
              <Link to="/forgot-password" className="font-semibold text-[#E91D27] underline hover:text-[#000000]">
                Request a fresh reset link →
              </Link>
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {!urlToken && (
            <div>
              <label htmlFor="reset-token" className="mb-1.5 block text-sm font-semibold text-[#171717]">
                Reset Token
              </label>
              <input
                id="reset-token"
                required
                className="input-field font-mono text-xs"
                placeholder="Paste your reset token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
            </div>
          )}

          <div>
            <label htmlFor="reset-password" className="mb-1.5 block text-sm font-semibold text-[#171717]">
              New Password (min 6 chars)
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#E91D27]" />
              <input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                required
                className="input-field pl-10 pr-10"
                placeholder="Enter your new password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label="Toggle new password visibility"
                className="absolute right-3 top-2.5 text-[#747474] transition hover:text-[#171717]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="reset-confirm-password" className="mb-1.5 block text-sm font-semibold text-[#171717]">
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#E91D27]" />
              <input
                id="reset-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                required
                className="input-field pl-10 pr-10"
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label="Toggle confirm password visibility"
                className="absolute right-3 top-2.5 text-[#747474] transition hover:text-[#171717]"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
            {loading ? 'Saving...' : 'Save New Password'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#747474]">
          <Link to="/login" className="font-semibold text-[#E91D27] transition hover:text-[#000000]">
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
};

export default ResetPasswordPage;
