import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail, ArrowLeft, ShieldCheck } from 'lucide-react';
import { authAPI } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import ErrorAlert from '../../components/common/ErrorAlert';

const ForgotPasswordPage = () => {
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your registered email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await authAPI.forgotPassword({
        email: trimmedEmail
      });
      const data = res.data?.data || {};
      const msg = res.data?.message || '';

      if (data.mode === 'self-service-email' && data.emailDelivery && data.emailDelivery.sent === false) {
        setError(
          `Failed to send password reset email: ${data.emailDelivery.error || 'Please try again shortly.'}`
        );
        return;
      }

      setResult({
        email: trimmedEmail,
        mode: data.mode || 'unknown',
        message: msg,
        devResetToken: data.devResetToken || '',
        devResetUrl: data.devResetUrl || ''
      });

      if (data.mode === 'self-service-email') {
        showToast('Password reset link sent to your email address.');
      } else if (data.mode === 'admin-request') {
        showToast('Password reset request sent to the System Administrator.');
      } else {
        showToast('Password reset request processed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit password reset request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="card p-8">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#E91D27]/10 text-[#E91D27]">
          <ShieldCheck className="h-6 w-6" />
        </div>

        <h1 className="text-2xl font-bold text-[#000000]">Forgot Password</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#747474]">
          Enter your registered email address and we will send you instructions to reset your password.
        </p>

        {result ? (
          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div className="space-y-1.5">
                  <p className="font-bold text-emerald-900">
                    {result.mode === 'self-service-email'
                      ? 'Password Reset Link Sent!'
                      : result.mode === 'admin-request'
                        ? 'Request Sent to Administrator'
                        : 'Request Processed'}
                  </p>
                  <p className="text-xs leading-relaxed text-emerald-800">
                    {result.mode === 'self-service-email' ? (
                      <>
                        We&apos;ve sent a password reset link to <strong>{result.email}</strong>. Open your email and click{' '}
                        <strong>Set New Password</strong> to choose your new password. The link expires in 15 minutes.
                      </>
                    ) : result.mode === 'admin-request' ? (
                      result.message ||
                      'Your password reset request has been sent to the System Administrator. Once processed, your new password will be sent to your email address.'
                    ) : (
                      <>
                        If an account exists for <strong>{result.email}</strong>, password reset instructions have been sent to your email address.
                      </>
                    )}
                  </p>
                  <p className="pt-1 text-xs font-medium text-emerald-900">
                    Email address: <span className="font-bold">{result.email}</span>
                  </p>
                </div>
              </div>
            </div>

            {result.devResetToken && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <p className="font-bold">Development Mock Mode — Direct Reset Link:</p>
                <Link
                  to={`/reset-password?token=${encodeURIComponent(result.devResetToken)}`}
                  className="mt-1.5 inline-block break-all font-semibold text-[#E91D27] underline hover:text-[#000000]"
                >
                  Open Set New Password Form →
                </Link>
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Link to="/login" className="btn-primary flex-1">
                <ArrowLeft className="h-4 w-4" /> Back to Sign In
              </Link>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                }}
                className="btn-secondary"
              >
                Submit Another
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-4">
              <ErrorAlert message={error} />
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="forgot-email" className="mb-1.5 block text-sm font-semibold text-[#171717]">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#E91D27]" />
                  <input
                    id="forgot-email"
                    type="email"
                    autoComplete="email"
                    required
                    className="input-field pl-10"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
                {loading ? 'Sending...' : 'Send Reset Link'}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-[#747474]">
              <Link to="/login" className="font-semibold text-[#E91D27] transition hover:text-[#000000]">
                Back to Sign In
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
