import { Link, useNavigate } from 'react-router-dom'
import { LogOut, Palette, ShieldCheck, UserRound } from 'lucide-react'
import ThemeToggle from '../components/ThemeToggle'
import AvailabilitySwitch from '../components/AvailabilitySwitch'
import { authActions, useAuthStore } from '../store/authStore'

export default function Settings() {
  const { rider } = useAuthStore()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await authActions.logout()
    navigate('/login')
  }

  return (
    <div className="rider-page pb-24 lg:pb-8">
      <div className="mx-auto max-w-3xl">
        <header className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#C9A84C]">Preferences</p>
          <h1 className="mt-1 text-2xl font-extrabold">Settings</h1>
          <p className="mt-1 text-sm text-gray-400">Only controls supported by your rider account are shown here.</p>
        </header>

        <section className="rider-card divide-y divide-white/[0.07]">
          <Link to="/profile" className="flex min-h-16 items-center gap-3 p-4 hover:bg-white/[0.03]">
            <UserRound className="h-5 w-5 text-[#C9A84C]" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">Account details</span>
              <span className="mt-0.5 block truncate text-xs text-gray-400">{rider?.name || 'View registered rider profile'}</span>
            </span>
          </Link>
          <div className="flex min-h-16 items-center gap-3 p-4">
            <ShieldCheck className="h-5 w-5 text-[#C9A84C]" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Delivery availability</p>
              <p className="mt-0.5 text-xs text-gray-400">This changes whether dispatch sees you as available. It does not deactivate your account.</p>
            </div>
            <AvailabilitySwitch />
          </div>
          <div className="flex min-h-16 items-center gap-3 p-4">
            <Palette className="h-5 w-5 text-[#C9A84C]" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Appearance</p>
              <p className="mt-0.5 text-xs text-gray-400">Change the panel theme on this device.</p>
            </div>
            <ThemeToggle />
          </div>
        </section>

        <button type="button" onClick={handleLogout} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-400/25 bg-red-400/[0.06] text-sm font-bold text-red-200 transition hover:bg-red-400/10">
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    </div>
  )
}
