import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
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

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-[#0F0B08]">
      <div className="w-full max-w-sm rider-card p-6">
        <header className="mb-6 flex items-center gap-3">
          <svg viewBox="0 0 64 64" width={44} height={44} className="shrink-0" role="img" aria-label="Jhyaap Station">
            <circle cx="32" cy="32" r="30.5" fill="#0A0A0A" stroke="#C9A84C" strokeWidth="2" />
            <rect x="22" y="19" width="11" height="29" rx="2.5" fill="none" stroke="#F5F0E8" strokeWidth="2" />
            <path d="M25 19v-6.5h5V19" fill="none" stroke="#F5F0E8" strokeWidth="2" strokeLinejoin="round" />
            <path d="M22.5 27h10" stroke="#F5F0E8" strokeWidth="1.6" />
            <path d="M39 22h11v6.5a5.5 5.5 0 0 1-11 0z" fill="none" stroke="#C9A84C" strokeWidth="2" strokeLinejoin="round" />
            <path d="M44.5 34v11M40.5 45h8" fill="none" stroke="#C9A84C" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Jhyaap Station</h1>
            <p className="text-xs font-medium text-[#C9A84C]">Rider Panel</p>
          </div>
        </header>

        <p className="mb-6 text-sm text-gray-400">Late-night delivery, made easy</p>

        {error && (
          <div className="bg-red-900/30 border border-red-700 text-red-300 text-sm rounded-md p-3 mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs text-gray-400 mb-2">Phone Number</label>
            <input
              type="tel"
              placeholder="+977 98XXXXXXXX"
              value={phone}
              onChange={(e) => {
                // Keep only: +977 + max 10 digits
                const raw = e.target.value
                const trimmed = raw.replace(/\s+/g, '')
                const hasPrefix = trimmed.startsWith('+977')
                if (!hasPrefix) {
                  setPhone('+977')
                  return
                }
                const digits = trimmed.slice(4).replace(/\D/g, '').slice(0, 10)
                setPhone(`+977${digits}`)
              }}
              pattern="^\+977\d{10}$"
              title="Enter +977 followed by exactly 10 digits"
              onKeyDown={(e) => {
                // Prevent extra digits beyond 10 (ignores +977)
                const isDigit = /\d/.test(e.key)
                if (!isDigit) return
                const digits = phone.replace(/^\+977/, '')
                if (digits.length >= 10) e.preventDefault()
              }}
              inputMode="numeric"
              required
              className="rider-input"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-2">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="rider-input pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-300 transition"
              >
                {showPassword ? (
                  <EyeOff className="w-5 h-5" />
                ) : (
                  <Eye className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || phone.length < 13 || password.length < 1}
            className="rider-btn rider-btn-primary w-full"
          >
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <footer className="mt-8 pt-6 border-t border-[#2a221c]">
          <p className="text-xs text-gray-500 text-center">
            Contact your admin to create an account
          </p>
        </footer>
      </div>
    </div>
  )
}

