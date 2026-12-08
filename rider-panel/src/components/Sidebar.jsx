import { NavLink, useNavigate } from 'react-router-dom'
import { authActions } from '../store/authStore'
import {
  LayoutDashboard,
  Package,
  WalletCards,
  User,
  Wallet,
  Gauge,
  Bell,
  LifeBuoy,
  Settings,
  Gift,
  LogOut,
} from 'lucide-react'

const mainNav = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/orders', label: 'Orders', icon: Package },
  { to: '/earnings', label: 'Earnings', icon: WalletCards },
  { to: '/profile', label: 'My Profile', icon: User },
  { to: '/wallet', label: 'Wallet', icon: Wallet },
  { to: '/performance', label: 'Performance', icon: Gauge },
{ to: '/notifications-page', label: 'Notifications', icon: Bell },
  { to: '/support', label: 'Support', icon: LifeBuoy },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export default function Sidebar() {
  const navigate = useNavigate()

  const handleLogout = async () => {
    await authActions.logout()
    navigate('/login')
  }

  return (
    <aside className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-64 flex-col border-r bg-white">
      {/* Brand */}
      <div className="flex items-center gap-3 border-b px-5 py-5">
        <svg viewBox="0 0 64 64" width={40} height={40} className="shrink-0" role="img" aria-label="Jhyaap Station">
          <circle cx="32" cy="32" r="30.5" fill="#0A0A0A" stroke="#C9A84C" strokeWidth="2" />
          <rect x="22" y="19" width="11" height="29" rx="2.5" fill="none" stroke="#F5F0E8" strokeWidth="2" />
          <path d="M25 19v-6.5h5V19" fill="none" stroke="#F5F0E8" strokeWidth="2" strokeLinejoin="round" />
          <path d="M22.5 27h10" stroke="#F5F0E8" strokeWidth="1.6" />
          <path d="M39 22h11v6.5a5.5 5.5 0 0 1-11 0z" fill="none" stroke="#C9A84C" strokeWidth="2" strokeLinejoin="round" />
          <path d="M44.5 34v11M40.5 45h8" fill="none" stroke="#C9A84C" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <div>
          <p className="text-base font-extrabold tracking-tight text-[#1a1512]">Jhyaap Station</p>
          <p className="text-[11px] font-medium text-[#C9A84C]">Rider Panel</p>
        </div>
      </div>

      {/* Main nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          Menu
        </p>
        <ul className="space-y-1">
          {mainNav.map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/dashboard'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-[#C9A84C] text-[#0F0B08] shadow-sm'
                        : 'text-[#4b5563] hover:bg-[#C9A84C]/10 hover:text-[#8a6410]'
                    }`
                  }
                >
                  <Icon className="h-[18px] w-[18px]" />
                  {item.label}
                </NavLink>
              </li>
            )
          })}
        </ul>

        <p className="px-3 pb-2 pt-6 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          More
        </p>
        <ul className="space-y-1">
          <li>
            <NavLink
              to="/refer"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-[#C9A84C] text-[#0F0B08] shadow-sm'
                    : 'text-[#4b5563] hover:bg-[#C9A84C]/10 hover:text-[#8a6410]'
                }`
              }
            >
              <Gift className="h-[18px] w-[18px]" />
              Refer & Earn
            </NavLink>
          </li>
        </ul>
      </nav>

      {/* Footer */}
      <div className="border-t px-3 py-4">
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#4b5563] transition hover:bg-red-50 hover:text-red-600"
        >
          <LogOut className="h-[18px] w-[18px]" />
          Logout
        </button>
      </div>
    </aside>
  )
}
