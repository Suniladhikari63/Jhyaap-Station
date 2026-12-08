import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authActions } from '../store/authStore'
import {
  Bell,
  ChevronRight,
  CircleHelp,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  UserRound,
  WalletCards,
  X,
} from 'lucide-react'

const primaryNav = [
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { to: '/orders', label: 'Orders', icon: Package },
  { to: '/earnings', label: 'Finance', icon: WalletCards },
]

const accountLinks = [
  { to: '/profile', label: 'My profile', detail: 'Your rider and vehicle details', icon: UserRound },
  { to: '/notifications-page', label: 'Notifications', detail: 'Delivery updates and messages', icon: Bell },
  { to: '/support', label: 'Help & support', detail: 'Guides for the delivery workflow', icon: CircleHelp },
  { to: '/settings', label: 'Settings', detail: 'Availability and appearance', icon: Settings },
]

export default function BottomNav() {
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)

  const isActive = (path) => path === '/dashboard'
    ? location.pathname.startsWith(path)
    : path === '/orders'
      ? location.pathname.startsWith(path) || location.pathname.startsWith('/order/')
      : location.pathname.startsWith(path)

  const handleLogout = async () => {
    setMenuOpen(false)
    await authActions.logout()
    navigate('/login')
  }

  return (
    <>
      <nav className="rider-bottom-nav fixed inset-x-0 bottom-0 z-[1100] px-3 pt-2 lg:hidden" aria-label="Primary navigation">
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1">
          {primaryNav.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              aria-current={isActive(to) ? 'page' : undefined}
              className={`rider-nav-item flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold transition-colors ${isActive(to) ? 'is-active' : ''}`}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            className={`rider-nav-item flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold transition-colors ${accountLinks.some((item) => isActive(item.to)) ? 'is-active' : ''}`}
          >
            <UserRound className="h-5 w-5" />
            <span>Account</span>
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-[1300] lg:hidden" role="presentation">
          <button
            type="button"
            aria-label="Close account menu"
            className="absolute inset-0 h-full w-full bg-black/65"
            onClick={() => setMenuOpen(false)}
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="rider-account-menu-title"
            className="rider-account-sheet absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[28px] border-t p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] shadow-2xl animate-slide-up"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
            <header className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 id="rider-account-menu-title" className="text-lg font-extrabold">Account & help</h2>
                <p className="mt-1 text-xs text-gray-400">Manage your rider workspace</p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="material-icon-button"
                aria-label="Close account menu"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="space-y-1">
              {accountLinks.map(({ to, label, detail, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-[60px] items-center gap-3 rounded-2xl px-3 transition hover:bg-white/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C9A84C]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C9A84C]/12 text-[#C9A84C]">
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{label}</span>
                    <span className="mt-0.5 block truncate text-xs text-gray-400">{detail}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-gray-500" />
                </Link>
              ))}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-2xl border border-red-400/20 px-3 text-sm font-bold text-red-300 transition hover:bg-red-400/10"
            >
              <LogOut className="h-[18px] w-[18px]" />
              Sign out
            </button>
          </section>
        </div>
      )}
    </>
  )
}
