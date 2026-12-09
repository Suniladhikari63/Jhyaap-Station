import { useEffect, useRef, useState } from 'react';
import BrandLogo from '@/components/BrandLogo';
import { completeCustomerEmailProfile, loginCustomerWithGoogle } from '@/lib/jhyaapAuthAPI';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

function normalizeNepalPhone(value) {
  const digits = value.replace(/\D/g, '');
  const localNumber = digits.startsWith('977') ? digits.slice(3) : digits;
  if (!/^9\d{9}$/.test(localNumber)) {
    throw new Error('Enter a valid 10-digit Nepali mobile number.');
  }
  return localNumber;
}

export default function CustomerEmailAuth() {
  const isLight = useThemeStore((state) => state.theme === 'light');
  const setBackendSession = useAuthStore((state) => state.setBackendSession);
  const sessionExpired = useAuthStore((state) => state.sessionExpired);
  const clearSessionExpired = useAuthStore((state) => state.clearSessionExpired);
  const googleButton = useRef(null);
  const googleInitialized = useRef(false);
  const googleCredentialHandler = useRef(null);
  const [step, setStep] = useState('google');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const finish = (customer, accessToken) => {
    setBackendSession(customer, accessToken, 'google');
    window.location.assign('/');
  };

  const handleGoogleCredential = async (credential) => {
    setLoading(true);
    setError('');
    setNotice('');
    clearSessionExpired();
    try {
      const result = await loginCustomerWithGoogle(credential);
      if (result.requires_profile) {
        setRegistrationToken(result.registration_token);
        setEmail(result.email || '');
        setName(result.name || '');
        setStep('profile');
        setNotice('Add your delivery phone number to finish setting up your account.');
        return;
      }
      finish(result.customer, result.access_token);
    } catch (authError) {
      setError(authError.message || 'Google sign-in could not be completed.');
    } finally {
      setLoading(false);
    }
  };

  googleCredentialHandler.current = handleGoogleCredential;

  useEffect(() => {
    if (step !== 'google' || !GOOGLE_CLIENT_ID || !googleButton.current) return undefined;
    let active = true;
    let script = document.querySelector('script[data-google-identity]');

    const renderGoogleButton = () => {
      if (!active || !googleButton.current || !window.google?.accounts?.id) return;
      if (!googleInitialized.current) {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (response.credential) {
              void googleCredentialHandler.current(response.credential);
            } else {
              setError('Google sign-in did not return a verified account.');
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        googleInitialized.current = true;
      }
      window.google.accounts.id.renderButton(googleButton.current, {
        theme: isLight ? 'outline' : 'filled_black',
        size: 'large',
        shape: 'rectangular',
        text: 'signin_with',
        logo_alignment: 'left',
        width: Math.min(360, Math.max(260, googleButton.current.clientWidth)),
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else {
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.dataset.googleIdentity = 'true';
        document.head.appendChild(script);
      }
      script.addEventListener('load', renderGoogleButton);
      script.addEventListener('error', () => {
        if (active) setError('Google sign-in could not load. Please try again later.');
      }, { once: true });
    }

    return () => {
      active = false;
      script?.removeEventListener('load', renderGoogleButton);
    };
  }, [isLight, step]);

  const submitProfile = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    clearSessionExpired();
    try {
      const result = await completeCustomerEmailProfile(registrationToken, {
        name: name.trim(),
        phone_number: `+977${normalizeNepalPhone(phone)}`,
      });
      finish(result.customer, result.access_token);
    } catch (profileError) {
      setError(profileError.message || 'Your account could not be completed.');
    } finally {
      setLoading(false);
    }
  };

  const panel = isLight ? 'border-stone-200 bg-white text-stone-900' : 'border-white/10 bg-[#181612] text-stone-100';
  const input = isLight
    ? 'border-stone-300 bg-white text-stone-900 placeholder:text-stone-400 focus:border-amber-700'
    : 'border-white/15 bg-[#100f0d] text-white placeholder:text-stone-500 focus:border-amber-400';

  return (
    <section className={`w-full rounded-xl border p-6 shadow-sm sm:p-8 ${panel}`}>
      <div className="flex items-center gap-3">
        <BrandLogo size="md" />
        <div>
          <p className="text-sm font-semibold">Jhyaap Station</p>
          <p className={`mt-1 text-xs ${isLight ? 'text-stone-500' : 'text-stone-400'}`}>
            {step === 'google' ? 'Customer account' : 'Account details'}
          </p>
        </div>
      </div>

      <h1 className="mt-7 text-2xl font-semibold tracking-tight sm:text-[28px]">
        {step === 'google' ? 'Sign in to continue' : 'Complete your account'}
      </h1>
      <p className={`mt-2 text-sm leading-6 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
        {step === 'google'
          ? 'Use your Google account to view your orders and check out.'
          : `Add a delivery phone number${email ? ` for ${email}` : ''}.`}
      </p>

      {error && (
        <p role="alert" className={`mt-5 rounded-lg border px-3 py-2.5 text-sm ${isLight ? 'border-red-200 bg-red-50 text-red-800' : 'border-red-400/20 bg-red-400/10 text-red-200'}`}>
          {error}
        </p>
      )}
      {sessionExpired && (
        <p role="status" className={`mt-5 rounded-lg border px-3 py-2.5 text-sm ${isLight ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-amber-400/20 bg-amber-400/10 text-amber-100'}`}>
          Your session expired. Please sign in again to continue.
        </p>
      )}
      {notice && (
        <p role="status" className={`mt-5 rounded-lg border px-3 py-2.5 text-sm ${isLight ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200'}`}>
          {notice}
        </p>
      )}

      {step === 'google' ? (
        <div className="mt-7">
          {GOOGLE_CLIENT_ID ? (
            <div ref={googleButton} className="flex min-h-12 justify-center" />
          ) : (
            <p className={`rounded-lg border px-3 py-3 text-center text-sm ${isLight ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-amber-400/20 bg-amber-400/10 text-amber-100'}`}>
              Google sign-in is not configured for this storefront.
            </p>
          )}
          {loading && <p role="status" className="mt-3 text-center text-sm text-stone-500">Signing you in…</p>}
        </div>
      ) : (
        <form onSubmit={submitProfile} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium" htmlFor="customer-name">Full name</label>
            <input
              id="customer-name"
              required
              minLength={2}
              maxLength={100}
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={`min-h-12 w-full rounded-lg border px-3.5 text-sm outline-none transition focus:ring-2 focus:ring-amber-500/20 ${input}`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium" htmlFor="customer-phone">Delivery phone number</label>
            <input
              id="customer-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+977 98XXXXXXXX"
              className={`min-h-12 w-full rounded-lg border px-3.5 text-sm outline-none transition focus:ring-2 focus:ring-amber-500/20 ${input}`}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="flex min-h-12 w-full items-center justify-center rounded-lg bg-[#c79a3b] px-4 text-sm font-semibold text-[#1d170c] transition hover:bg-[#d5a846] disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? 'Please wait…' : 'Save and continue'}
          </button>
        </form>
      )}

      <p className={`mt-6 border-t pt-4 text-center text-xs leading-5 ${isLight ? 'border-stone-200 text-stone-500' : 'border-white/10 text-stone-500'}`}>
        Customers must be 18 or older. Valid ID may be requested at delivery.
      </p>
    </section>
  );
}
