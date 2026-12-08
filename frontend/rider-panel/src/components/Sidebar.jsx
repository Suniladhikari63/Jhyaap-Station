import { NavLink, useNavigate } from 'react-router-dom'
import { authActions, useAuthStore } from '../store/authStore'
import {
  Bike,
  Bell,
  CircleHelp,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  UserRound,
  WalletCards,
} from 'lucide-react'
import AvailabilitySwitch from './AvailabilitySwitch'
import ThemeToggle from './ThemeToggle'

const navigationGroups = [
  {
    label: 'On the road',
    links: [
      { to: '/dashboard', label: 'Today', icon: LayoutDashboard, end: true },
      { to: '/orders', label: 'My deliveries', icon: Package },
      { to: '/earnings', label: 'Earnings & collections', icon: WalletCards },
    ],
  },
  {
    label: 'Account',
    links: [
      { to: '/profile', label: 'My profile', icon: UserRound },
      { to: '/notifications-page', label: 'Notifications', icon: Bell },
      { to: '/support', label: 'Help & support', icon: CircleHelp },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]

export default function Sidebar() {
  const navigate = useNavigate()
  const { rider, isAvailable } = useAuthStore()

  const handleLogout = async () => {
    await authActions.logout()
    navigate('/login')
  }

  return (
    <aside className="rider-sidebar fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r lg:flex">
      <NavLink to="/dashboard" className="flex items-center gap-3 border-b px-5 py-5">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#C9A84C] text-[#11100f] shadow-lg shadow-[#C9A84C]/10">
          <Bike className="h-5 w-5" />
        </span>
        <span>
          <span className="block text-base font-extrabold tracking-tight">Jhyaap Station</span>
          <span className="block text-[11px] font-semibold text-[#C9A84C]">Rider workspace</span>
        </span>
      </NavLink>

      <div className="border-b px-4 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-extrabold text-[#C9A84C]">
            {(rider?.name || 'R')[0].toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{rider?.name || 'Rider account'}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-gray-400">
              <span className={`h-1.5 w-1.5 rounded-full ${isAvailable ? 'bg-emerald-400' : 'bg-gray-500'}`} />
              {isAvailable ? 'Available for dispatch' : 'Offline'}
            </p>
          </div>
          <AvailabilitySwitch className="!min-h-9 !px-2.5 !text-[11px]" />
        </div>
      </div>

      <nav aria-label="Rider navigation" className="rider-scroll-area min-h-0 flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {navigationGroups.map((group) => (
          <section key={group.label}>
            <h2 className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-gray-500">{group.label}</h2>
            <div className="space-y-1">
              {group.links.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C9A84C] ${
                    isActive
                      ? 'border border-[#C9A84C]/25 bg-[#C9A84C]/12 text-[#C9A84C]'
                      : 'border border-transparent text-gray-300 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {label}
                </NavLink>
              ))}
            </div>
          </section>
        ))}
      </nav>

      <div className="flex items-center justify-between border-t px-4 py-4">
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-gray-300 transition hover:bg-red-500/10 hover:text-red-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-300"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
        <ThemeToggle size="sm" />
      </div>
    </aside>
  )
}
