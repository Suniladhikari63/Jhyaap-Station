import { useAuthStore } from '../store/authStore'

export default function AvailabilitySwitch() {
  const isAvailable = useAuthStore((state) => state.isAvailable)
  const status = isAvailable ? 'Online for dispatch' : 'Offline'

  return (
    <span
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
      role="status"
      aria-label={`Dispatch availability: ${status.toLowerCase()}`}
      title={status}
    >
      <span
        className={`h-2.5 w-2.5 rounded-full ring-4 ${
          isAvailable ? 'bg-emerald-500 ring-emerald-500/15' : 'bg-gray-400 ring-gray-400/15'
        }`}
        aria-hidden="true"
      />
    </span>
  )
}
