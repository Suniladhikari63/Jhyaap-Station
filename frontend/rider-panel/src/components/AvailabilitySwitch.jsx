import { useAuthStore } from '../store/authStore'

export default function AvailabilitySwitch({ className = '' }) {
  const isAvailable = useAuthStore((state) => state.isAvailable)

  return (
    <span
      className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border bg-white px-3 py-1.5 text-xs font-semibold shadow-sm ${className} ${
        isAvailable
          ? 'border-emerald-500/60 text-emerald-600'
          : 'border-gray-300 text-gray-400'
      }`}
      aria-label={`Dispatch availability: ${isAvailable ? 'online' : 'offline'}`}
      title="Dispatch availability is set by an administrator"
    >
      <span
        className={`h-2 w-2 rounded-full ${isAvailable ? 'bg-emerald-500' : 'bg-gray-400'}`}
        aria-hidden="true"
      />
      {isAvailable ? 'Available' : 'Unavailable'}
    </span>
  )
}
