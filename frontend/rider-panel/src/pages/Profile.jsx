import { Bike, CircleHelp, ShieldCheck, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import AvailabilitySwitch from '../components/AvailabilitySwitch'
import { useAuthStore } from '../store/authStore'

export default function Profile() {
  const { rider, isAvailable } = useAuthStore()
  if (!rider) return <div className="rider-page text-sm text-gray-400">Sign in to view your rider profile.</div>

  const details = [
    { label: 'Rider ID', value: rider.id },
    { label: 'Phone number', value: rider.phone_number || rider.phone },
    { label: 'Vehicle type', value: rider.vehicle_type },
    { label: 'Vehicle registration', value: rider.vehicle_number },
    { label: 'Rating', value: rider.rating == null ? 'Not rated yet' : `${Number(rider.rating).toFixed(1)} / 5 (${rider.review_count || 0} reviews)` },
  ]

  return (
    <div className="rider-page pb-24 lg:pb-8">
      <div className="mx-auto max-w-3xl">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#C9A84C]">Rider account</p>
            <h1 className="mt-1 text-2xl font-extrabold">My profile</h1>
            <p className="mt-1 text-sm text-gray-400">Your operational details registered with Jhyaap Station.</p>
          </div>
          <AvailabilitySwitch />
        </header>

        <section className="rider-card flex flex-wrap items-center gap-4 p-5 sm:p-6">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#C9A84C] text-2xl font-black text-[#0F0B08]">
            {(rider.name || 'R')[0].toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-extrabold">{rider.name || 'Rider'}</h2>
            <p className="mt-1 text-sm text-gray-400">{rider.vehicle_type || 'Vehicle not set'}{rider.vehicle_number ? ` · ${rider.vehicle_number}` : ''}</p>
          </div>
          <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold ${isAvailable ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-gray-400/20 bg-white/5 text-gray-300'}`}>
            <span className={`h-2 w-2 rounded-full ${isAvailable ? 'bg-emerald-400' : 'bg-gray-500'}`} />
            {isAvailable ? 'Online for dispatch' : 'Offline'}
          </div>
        </section>

        <section className="rider-card mt-4 overflow-hidden">
          <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
            <UserRound className="h-5 w-5 text-[#C9A84C]" />
            <div>
              <h2 className="font-bold">Registered details</h2>
              <p className="text-xs text-gray-500">Contact admin if any of these details need correction.</p>
            </div>
          </div>
          <dl className="divide-y divide-white/[0.06]">
            {details.map(({ label, value }) => (
              <div key={label} className="flex flex-wrap justify-between gap-2 px-5 py-4">
                <dt className="text-sm text-gray-400">{label}</dt>
                <dd className="max-w-[65%] break-all text-right text-sm font-semibold text-gray-100">{value || 'Not provided'}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-4 grid gap-3 sm:grid-cols-2">
          <InfoCard icon={ShieldCheck} title={`Account ${rider.status || 'active'}`} detail="Account access is managed separately from online availability." />
          <InfoCard icon={Bike} title="Delivery profile" detail="Your assigned orders, pickup, customer contact, navigation, and collection reporting are available from My orders." />
        </section>

        <Link to="/support" className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold text-gray-300 hover:border-[#C9A84C]/40 hover:text-[#C9A84C]">
          <CircleHelp className="h-4 w-4" /> Need a profile change? Contact support
        </Link>
      </div>
    </div>
  )
}

function InfoCard({ icon: Icon, title, detail }) {
  return (
    <div className="rider-card flex gap-3 p-4">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#C9A84C]" />
      <div><h3 className="text-sm font-bold capitalize">{title}</h3><p className="mt-1 text-xs leading-relaxed text-gray-400">{detail}</p></div>
    </div>
  )
}
