import { useState } from 'react';
import { Eye, EyeOff, ArrowLeft, ShieldCheck, Clock, MapPin } from 'lucide-react';
import { loginCustomer, requestOtp, verifyOtp, completeCustomerProfile, requestPasswordReset, resetPasswordWithOtp } from '@/lib/jhyaapAuthAPI';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';

const normalizePhone = (value) => {
  if (!value) throw new Error('Phone number is required.');
  const trimmed = value.trim().replace(/\s/g, '');
  if (trimmed.startsWith('+') && !trimmed.startsWith('+977')) {
    throw new Error('Only Nepal phone numbers with +977 are allowed.');
  }
  const digits = trimmed.replace(/\D/g, '');
  const localNumber = digits.startsWith('977') ? digits.slice(3) : digits;
  if (!/^9\d{9}$/.test(localNumber)) {
    throw new Error('Phone number must be 10 digits starting with 9 (e.g., 98XXXXXXXX).');
  }
  return `+977${localNumber}`;
};

export default function LoginPage() {
  const theme = useThemeStore((state) => state.theme);
  const isLight = theme === 'light';
  const setBackendSession = useAuthStore((state) => state.setBackendSession);
  const sessionExpired = useAuthStore((state) => state.sessionExpired);
  const clearSessionExpired = useAuthStore((state) => state.clearSessionExpired);
  const [mode, setMode] = useState('signin');
  const [phone, setPhone] = useState('+977 ');
  const [confirmPhone, setConfirmPhone] = useState('+977 ');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [step, setStep] = useState('phone');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [resetDevOtp, setResetDevOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const finish = (customer, token) => {
    setBackendSession(customer, token);
    window.location.href = '/';
  };

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setSuccessMessage('');
    clearSessionExpired();
    try {
      if (mode === 'reset') {
        const fullPhone = normalizePhone(phone);
        if (step === 'phone') {
          const result = await requestPasswordReset(fullPhone);
          if (import.meta.env.DEV && result?.debug_otp_code) setResetDevOtp(result.debug_otp_code);
          setStep('otp');
          return;
        }
        if (resetPassword.length < 8) throw new Error('Password must be at least 8 characters long.');
        if (resetPassword !== confirmResetPassword) throw new Error('The new passwords do not match.');
        await resetPasswordWithOtp(fullPhone, resetOtp, resetPassword);
        setMode('signin');
        setStep('phone');
        setResetOtp('');
        setResetPassword('');
        setConfirmResetPassword('');
        setResetDevOtp('');
        setSuccessMessage('Password reset successfully. Sign in with your new password.');
        return;
      }

      if (mode === 'signin') {
        const fullPhone = normalizePhone(phone);
        const result = await loginCustomer(fullPhone, password);
        finish(result.customer, result.access_token);
        return;
      }

      if (step === 'phone') {
        const fullPhone = normalizePhone(phone);
        const res = await requestOtp(fullPhone);
        if (import.meta.env.DEV && res?.otp_code) {
          setDevOtp(res.otp_code);
        }
        setConfirmPhone(phone);
        setStep('otp');
        return;
      }

      if (step === 'otp') {
        const fullPhone = normalizePhone(phone);
        const result = await verifyOtp(fullPhone, otp);
        setCustomerId(result.customer_id);
        setAccessToken(result.access_token);
        setStep('profile');
        return;
      }

      if (step === 'profile') {
        const fullConfirmPhone = normalizePhone(confirmPhone);
        
        if (password !== confirmPassword) {
          throw new Error('Create password and Confirm password do not match.');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters long.');
        }

        const customer = await completeCustomerProfile(customerId, accessToken, {
          name: name.trim(),
          phone_number: fullConfirmPhone,
          email: email.trim() || null,
          password,
          confirm_password: confirmPassword,
        });

        finish(customer, accessToken);
      }
    } catch (err) {
      const msg = typeof err?.message === 'string' ? err.message : String(err);
      setError(msg || 'Unable to complete authentication.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`min-h-[70vh] px-4 py-8 transition-colors duration-300 sm:py-12 ${isLight ? 'bg-gray-50' : 'bg-[#0A0A0A]'}`}>
      <div className="mx-auto grid w-full max-w-6xl items-start gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(440px,1.1fr)]">
        <aside className={`rounded-2xl border p-6 sm:p-8 lg:sticky lg:top-8 lg:p-10 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#141414]'}`}>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C9A84C]">Jhyaap Station</p>
          <h2 className={`mt-4 text-3xl font-bold leading-tight sm:text-4xl ${isLight ? 'text-gray-900' : 'text-white'}`}>
            {mode === 'reset' ? 'Get back into your account' : mode === 'signin' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className={`mt-4 text-sm leading-7 sm:text-base ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>
            See the price, see the size, order, and get a straight answer on delivery.
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {[
              { icon: ShieldCheck, title: 'Genuine bottles', text: 'We check what goes out.' },
              { icon: Clock, title: 'Honest timing', text: 'Clear delivery expectations.' },
              { icon: MapPin, title: 'ID at the door', text: '18+ only. Age verified on delivery.' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className={`flex items-start gap-3 rounded-xl border p-3 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#C9A84C]" />
                  <div>
                    <p className={`text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{item.title}</p>
                    <p className={`mt-1 text-xs leading-5 ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>{item.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        <form onSubmit={submit} className={`w-full rounded-2xl border p-6 shadow-2xl transition-colors duration-300 sm:p-8 lg:p-10 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#141414]'}`}>
        {((mode === 'signup' && step === 'profile') || (mode === 'reset' && step === 'otp')) && (
          <button
            type="button"
            onClick={() => {
              setStep('phone');
              if (mode === 'reset') setResetDevOtp('');
            }}
            className={`mb-4 flex items-center gap-2 text-sm transition-colors ${isLight ? 'text-gray-600 hover:text-gray-900' : 'text-gray-400 hover:text-white'}`}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        )}
        <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Jhyaap Station</p>
        <h1 className={`mt-2 text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>
          {mode === 'reset' ? 'Reset password' : mode === 'signin' ? 'Sign in' : step === 'profile' ? 'Complete profile' : 'Create account'}
        </h1>

        {sessionExpired && mode === 'signin' && (
          <p role="status" className={`mt-4 rounded-lg p-3 text-sm ${isLight ? 'bg-amber-50 text-amber-800' : 'bg-amber-500/10 text-amber-200'}`}>
            Your session expired. Please sign in again to continue.
          </p>
        )}

        {error && (
          <p className={`mt-4 rounded-lg p-3 text-sm ${isLight ? 'bg-red-50 text-red-700' : 'bg-red-500/10 text-red-300'}`}>
            {typeof error === 'string' ? error : JSON.stringify(error)}
          </p>
        )}
        {successMessage && (
          <p role="status" className={`mt-4 rounded-lg p-3 text-sm ${isLight ? 'bg-green-50 text-green-800' : 'bg-green-500/10 text-green-300'}`}>
            {successMessage}
          </p>
        )}

        {mode === 'signup' && step === 'profile' ? (
          <div className="mt-6 space-y-4">
            <div>
              <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Full Name</label>
              <input
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className={`w-full rounded-lg border p-3 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
              />
            </div>

            <div>
              <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Re-enter Phone Number</label>
              <input
                required
                value={confirmPhone}
                onChange={(e) => setConfirmPhone(e.target.value)}
                placeholder="+977 98XXXXXXXX"
                className={`w-full rounded-lg border p-3 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
              />
            </div>

            <div>
              <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Email (Optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address (optional)"
                className={`w-full rounded-lg border p-3 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
              />
            </div>

            <div>
              <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Create Password</label>
              <div className="relative">
                <input
                  required
                  minLength={6}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create password (min 6 characters)"
                  className={`w-full rounded-lg border p-3 pr-10 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`absolute right-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-gray-500 hover:text-gray-700' : 'text-gray-500 hover:text-gray-300'}`}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Confirm Password</label>
              <div className="relative">
                <input
                  required
                  minLength={6}
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                  className={`w-full rounded-lg border p-3 pr-10 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className={`absolute right-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-gray-500 hover:text-gray-700' : 'text-gray-500 hover:text-gray-300'}`}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <div>
              <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Phone Number</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+977 98XXXXXXXX"
                className={`w-full rounded-lg border p-3 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
              />
            </div>

            {mode === 'signin' && (
              <div>
                <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Password</label>
                <div className="relative">
                  <input
                    required
                    type={showLoginPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className={`w-full rounded-lg border p-3 pr-10 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className={`absolute right-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-gray-500 hover:text-gray-700' : 'text-gray-500 hover:text-gray-300'}`}
                  >
                    {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'reset' && step === 'phone' && (
              <p className={`text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>
                We’ll send a verification code to the phone number linked to your account.
              </p>
            )}

            {mode === 'reset' && step === 'otp' && (
              <>
                <div>
                  <label className={`block text-sm font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Verification code</label>
                  <input
                    required
                    inputMode="numeric"
                    minLength={6}
                    maxLength={6}
                    value={resetOtp}
                    onChange={(event) => setResetOtp(event.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit code"
                    className={`min-h-11 w-full rounded-lg border p-3 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
                  />
                  {import.meta.env.DEV && resetDevOtp && (
                    <p className="mt-2 rounded-lg border border-[#C9A84C]/30 bg-[#C9A84C]/10 p-3 text-sm text-[#C9A84C]">
                      Development verification code: <strong>{resetDevOtp}</strong>
                    </p>
                  )}
                </div>
                <div>
                  <label className={`block text-sm font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>New password</label>
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={resetPassword}
                    onChange={(event) => setResetPassword(event.target.value)}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    className={`min-h-11 w-full rounded-lg border p-3 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
                  />
                </div>
                <div>
                  <label className={`block text-sm font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>Confirm new password</label>
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={confirmResetPassword}
                    onChange={(event) => setConfirmResetPassword(event.target.value)}
                    autoComplete="new-password"
                    placeholder="Enter the new password again"
                    className={`min-h-11 w-full rounded-lg border p-3 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
                  />
                </div>
              </>
            )}

            {mode === 'signup' && step === 'otp' && (
              <div>
                <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>OTP Code</label>
                <input
                  required
                  minLength={6}
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit OTP"
                  className={`w-full rounded-lg border p-3 ${isLight ? 'border-gray-300 bg-gray-50 text-gray-900 placeholder:text-gray-400' : 'border-white/10 bg-black/30 text-white placeholder:text-gray-400'}`}
                />
                {import.meta.env.DEV && devOtp && (
                  <div className="mt-2 p-2.5 rounded-lg border border-[#C9A84C]/40 bg-[#C9A84C]/10 text-xs font-medium text-[#C9A84C]">
                    Development verification code: <strong className="font-bold tracking-widest text-sm ml-1 text-[#D9B85C]">{devOtp}</strong>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <button
          disabled={loading}
          className="mt-6 w-full rounded-lg bg-[#C9A84C] p-3 font-semibold text-black transition hover:bg-[#D9B85C] disabled:opacity-50"
        >
          {loading
            ? 'Please wait...'
            : mode === 'signin'
            ? 'Sign in'
            : mode === 'reset' && step === 'otp'
            ? 'Reset password'
            : step === 'phone'
            ? 'Send OTP'
            : step === 'otp'
            ? 'Verify OTP'
            : 'Create account'}
        </button>

        {mode === 'signin' && (
          <button
            type="button"
            onClick={() => {
              setMode('reset');
              setStep('phone');
              setError('');
              setSuccessMessage('');
              setResetDevOtp('');
            }}
            className="mt-4 min-h-11 w-full text-sm font-semibold text-[#C9A84C] hover:text-[#F4B63F]"
          >
            Forgot password?
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setMode(mode === 'signup' ? 'signin' : 'signup');
            setStep('phone');
            setError('');
            setSuccessMessage('');
          }}
          className="mt-4 w-full text-sm text-[#C9A84C]"
        >
          {mode === 'signup' ? 'Already have an account? Sign in' : 'Create a new account'}
        </button>
        </form>
      </div>
    </div>
  );
}
