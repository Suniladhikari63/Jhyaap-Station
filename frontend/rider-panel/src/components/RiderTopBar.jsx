import { Bell, Bike } from 'lucide-react'
import { Link } from 'react-router-dom'
import AvailabilitySwitch from './AvailabilitySwitch'
import { useAuthStore } from '../store/authStore'

export default function RiderTopBar() {
  const { rider } = useAuthStore()

  return (
    <header className="rider-topbar sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b px-4 py-2 backdrop-blur-xl lg:hidden">
      <Link to="/dashboard" className="flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C9A84C]">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#C9A84C] text-[#11100f]">
          <Bike className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[10px] font-bold uppercase tracking-[0.12em] text-[#C9A84C]">Jhyaap Station</span>
          <span className="hidden truncate text-sm font-bold sm:block">Rider workspace</span>
        </span>
      </Link>
      <div className="flex shrink-0 items-center gap-2">
        <AvailabilitySwitch className="!min-h-10 !px-3 !text-xs" />
        <Link to="/notifications-page" className="material-icon-button relative" aria-label="Open notifications">
          <Bell className="h-4 w-4" />
        </Link>
        <Link to="/profile" className="hidden h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-sm font-extrabold text-[#C9A84C] sm:flex" aria-label={`Open ${rider?.name || 'rider'} profile`}>
          {(rider?.name || 'R')[0].toUpperCase()}
        </Link>
      </div>
    </header>
  )
}
