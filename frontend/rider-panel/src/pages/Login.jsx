import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, Eye, EyeOff, MapPin, ShieldCheck } from 'lucide-react'
import { authActions } from '../store/authStore'

export default function Login() {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const navigate = useNavigate()

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await authActions.login(phone, password)
      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Login failed. Please check your phone number and password.')
    } finally {
      setLoading(false)
    }
  }

  const canSubmit = /^\+977\d{10}$/.test(phone) && password.length > 0 && !loading

  return (
    <main className="min-h-screen bg-[var(--jhyaap-bg)] px-4 py-6 text-[var(--jhyaap-text)] sm:px-6 sm:py-10">
      <div className="mx-auto grid min-h-[38rem] w-full max-w-6xl overflow-hidden rounded-[1.75rem] border border-[var(--jhyaap-border)] bg-[var(--jhyaap-surface)] shadow-[0_24px_72px_rgba(15,23,42,0.14)] lg:grid-cols-[1.05fr_0.95fr]">
        <section className="flex flex-col justify-between gap-12 border-b border-white/10 bg-[#15130F] p-6 text-[#F7F1E8] sm:p-10 lg:border-b-0 lg:border-r lg:p-12">
          <header className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#C9A84C]/30 bg-[#C9A84C]/10 text-[#C9A84C]">
              <MapPin className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-bold tracking-wide">Jhyaap Station</span>
              <span className="mt-0.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-stone-400">
                Rider operations
              </span>
            </span>
          </header>

          <div className="max-w-lg">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#C9A84C]">Delivery team</p>
            <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Your shift, in one place.
            </h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-stone-300">
              Sign in to review assigned deliveries, update order status, and access customer contact details.
            </p>

            <dl className="mt-8 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                <dt className="flex items-center gap-2 text-xs font-medium text-stone-400">
                  <MapPin className="h-4 w-4 text-[#C9A84C]" aria-hidden="true" />
                  Service area
                </dt>
                <dd className="mt-2 text-sm font-semibold text-stone-100">Kathmandu Valley</dd>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                <dt className="flex items-center gap-2 text-xs font-medium text-stone-400">
                  <Clock className="h-4 w-4 text-[#C9A84C]" aria-hidden="true" />
                  Delivery window
                </dt>
                <dd className="mt-2 text-sm font-semibold text-stone-100">10:00 PM - 4:00 AM NST</dd>
              </div>
            </dl>
          </div>

          <p className="flex items-center gap-2 text-xs text-stone-400">
            <ShieldCheck className="h-4 w-4 text-[#C9A84C]" aria-hidden="true" />
            Registered riders only.
          </p>
        </section>

        <section className="flex items-center justify-center p-6 sm:p-10 lg:p-12">
          <div className="w-full max-w-sm">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--brand-primary)]">Rider account</p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Rider login</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--jhyaap-muted)]">
              Use the phone number and password issued by your administrator.
            </p>

            {error && (
              <div role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-7 space-y-5">
              <div>
                <label htmlFor="rider-phone" className="mb-2 block text-sm font-semibold">Phone number</label>
                <input
                  id="rider-phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="numeric"
                  maxLength={14}
                  placeholder="+977 98XXXXXXXX"
                  value={phone}
                  onChange={(e) => {
                    const trimmed = e.target.value.replace(/\s+/g, '')
                    if (!trimmed.startsWith('+977')) {
                      setPhone('+977')
                      return
                    }
                    const digits = trimmed.slice(4).replace(/\D/g, '').slice(0, 10)
                    setPhone(`+977${digits}`)
                  }}
                  pattern="^\+977\d{10}$"
                  title="Enter +977 followed by exactly 10 digits"
                  onKeyDown={(e) => {
                    const isDigit = /\d/.test(e.key)
                    if (!isDigit) return
                    const digits = phone.replace(/^\+977/, '')
                    if (digits.length >= 10) e.preventDefault()
                  }}
                  required
                  className="rider-input"
                />
              </div>

              <div>
                <label htmlFor="rider-password" className="mb-2 block text-sm font-semibold">Password</label>
                <div className="relative">
                  <input
                    id="rider-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="rider-input pr-14"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[var(--jhyaap-muted)] transition hover:bg-black/5 hover:text-[var(--jhyaap-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C9A84C]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={!canSubmit}
                className="rider-btn rider-btn-primary w-full rounded-xl disabled:opacity-75"
              >
                {loading ? 'Logging in...' : 'Login'}
              </button>
            </form>

            <footer className="mt-8 border-t border-[var(--jhyaap-border)] pt-5">
              <p className="text-sm font-medium">Admin-managed access</p>
              <p className="mt-1 text-xs leading-5 text-[var(--jhyaap-muted)]">
                Rider accounts are registered by the store administrator. Contact them if your credentials need updating.
              </p>
            </footer>
          </div>
        </section>
      </div>
    </main>
  )
}

