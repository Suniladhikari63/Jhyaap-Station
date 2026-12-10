import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, Eye, EyeOff, MapPin } from 'lucide-react'
import { authActions } from '../store/authStore'

function normalizeRiderPhone(value) {
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('977')) digits = digits.slice(3)
  if (digits.startsWith('0')) digits = digits.slice(1)
  return digits.length === 10 ? `+977${digits}` : ''
}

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
      await authActions.login(normalizeRiderPhone(phone), password)
      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Login failed. Please check your phone number and password.')
    } finally {
      setLoading(false)
    }
  }

  const canSubmit = Boolean(normalizeRiderPhone(phone)) && password.length > 0 && !loading

  return (
    <main className="min-h-screen bg-[#F7F7F5] px-4 py-6 text-slate-900 sm:px-6 sm:py-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-5xl flex-col">
        <header className="flex items-center gap-3">
          <img src="/jhyaap-rider-logo.png" alt="" className="h-10 w-10 rounded-xl object-contain" />
          <span>
            <span className="block text-sm font-bold tracking-tight">Jhyaap Rider</span>
            <span className="mt-0.5 block text-xs text-slate-500">Delivery partner sign-in</span>
          </span>
        </header>

        <div className="flex flex-1 items-center justify-center py-10">
          <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_12px_36px_rgba(15,23,42,0.06)] sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8A5A24]">Rider account</p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Sign in</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Use the phone number and password issued by your manager.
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
                  maxLength={20}
                  placeholder="98XXXXXXXX or +977 98XXXXXXXX"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/[^\d+\s()-]/g, ''))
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
                className="rider-btn rider-btn-primary w-full rounded-xl bg-[#8A5A24] text-white hover:bg-[#70471C] disabled:opacity-60"
              >
                {loading ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <footer className="mt-7 border-t border-slate-200 pt-4">
              <p className="text-xs leading-5 text-slate-500">
                Need access or a password reset? Ask your store manager.
              </p>
            </footer>
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pb-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            Kathmandu Valley
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Delivery hours: 10:00 PM - 4:00 AM NST
          </span>
        </footer>
      </div>
    </main>
  )
}

