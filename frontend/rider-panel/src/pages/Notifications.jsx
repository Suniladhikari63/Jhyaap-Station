import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Bell,
  Check,
  CheckCheck,
  Clock3,
  FileText,
  Megaphone,
  Package,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react'
import { deleteRiderNotification, getRiderNotifications, markAllRiderNotificationsRead, markRiderNotificationRead } from '../lib/riderApi'

const typeConfig = {
  order: { icon: Package, color: 'text-blue-400', bg: 'bg-blue-400/10' },
  order_status: { icon: Package, color: 'text-blue-400', bg: 'bg-blue-400/10' },
  success: { icon: Check, color: 'text-emerald-400', bg: 'bg-emerald-400/10' },
  payment: { icon: Wallet, color: 'text-[#C9A84C]', bg: 'bg-[#C9A84C]/10' },
  verify: { icon: ShieldCheck, color: 'text-green-400', bg: 'bg-green-400/10' },
  doc: { icon: FileText, color: 'text-amber-400', bg: 'bg-amber-400/10' },
  system: { icon: Megaphone, color: 'text-violet-400', bg: 'bg-violet-400/10' },
  rider_acceptance: { icon: Package, color: 'text-blue-400', bg: 'bg-blue-400/10' },
  delivery: { icon: Package, color: 'text-blue-400', bg: 'bg-blue-400/10' },
}

function relativeTime(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Time unavailable'
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`
  if (minutes < 10080) return `${Math.floor(minutes / 1440)}d ago`
  return date.toLocaleDateString()
}

export default function Notifications() {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [savingId, setSavingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    setRefreshing(true)
    setError('')
    try {
      const result = await getRiderNotifications()
      setNotifications(Array.isArray(result) ? result : result.notifications || [])
    } catch (requestError) {
      setError(requestError.message || 'Notifications could not be loaded.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, 45000)
    return () => window.clearInterval(interval)
  }, [refresh])

  const unreadCount = useMemo(() => notifications.filter((item) => !item.is_read).length, [notifications])

  const markRead = async (notification) => {
    if (notification.is_read || savingId) return
    setSavingId(notification.id)
    setError('')
    setNotice('')
    try {
      await markRiderNotificationRead(notification.id)
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, is_read: true } : item))
      setNotice('Notification marked as read.')
    } catch (requestError) {
      setError(requestError.message || 'Notification could not be updated.')
    } finally {
      setSavingId('')
    }
  }

  const markAllRead = async () => {
    if (!unreadCount || savingId) return
    setSavingId('all')
    setError('')
    setNotice('')
    try {
      await markAllRiderNotificationsRead()
      setNotifications((current) => current.map((item) => ({ ...item, is_read: true })))
      setNotice('All notifications marked as read.')
    } catch (requestError) {
      setError(requestError.message || 'Notifications could not be updated.')
    } finally {
      setSavingId('')
    }
  }

  const dismiss = async (notification) => {
    if (savingId) return
    if (!window.confirm('Dismiss this notification?')) return
    setSavingId(notification.id)
    setError('')
    setNotice('')
    try {
      await deleteRiderNotification(notification.id)
      setNotifications((current) => current.filter((item) => item.id !== notification.id))
      setNotice('Notification dismissed.')
    } catch (requestError) {
      setError(requestError.message || 'Notification could not be dismissed.')
    } finally {
      setSavingId('')
    }
  }

  return (
    <div className="rider-page pb-28 lg:pb-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#C9A84C]">Updates</p>
            <h1 className="mt-1 text-2xl font-extrabold">Notifications</h1>
            <p className="mt-1 text-sm text-gray-400">
              {unreadCount ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'} for your rider account` : 'You’re all caught up.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                disabled={Boolean(savingId)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs font-bold transition hover:border-[#C9A84C]/40 hover:text-[#C9A84C] disabled:opacity-50 sm:px-4 sm:text-sm"
              >
                <CheckCheck className="h-4 w-4" /> Mark all read
              </button>
            )}
            <button type="button" onClick={refresh} disabled={refreshing} className="material-icon-button" aria-label="Refresh notifications">
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">
            <span>{error}</span>
            <button type="button" onClick={refresh} className="min-h-11 rounded-xl border border-red-300/30 px-4 font-semibold">Try again</button>
          </div>
        )}
        {notice && <p className="mb-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200" role="status">{notice}</p>}

        {loading ? (
          <div className="space-y-3" aria-label="Loading notifications">
            {[1, 2, 3].map((item) => <div key={item} className="rider-card h-24 animate-pulse bg-white/[0.03]" />)}
          </div>
        ) : notifications.length ? (
          <div className="space-y-3">
            {notifications.map((notification) => {
              const config = typeConfig[notification.notification_type || notification.type] || typeConfig.system
              const Icon = config.icon
              const busy = savingId === notification.id || savingId === 'all'
              return (
                <article key={notification.id} className={`rider-card flex gap-3 p-4 sm:gap-4 sm:p-5 ${!notification.is_read ? 'border-[#C9A84C]/35' : ''}`}>
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${config.bg} ${config.color}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold">{notification.title || 'Rider update'}</h2>
                      {!notification.is_read && <span className="rounded-full bg-[#C9A84C]/15 px-2 py-0.5 text-[10px] font-bold text-[#C9A84C]">New</span>}
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-gray-400">{notification.message}</p>
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] text-gray-500">
                      <Clock3 className="h-3 w-3" />
                      <time dateTime={notification.created_at}>{relativeTime(notification.created_at)}</time>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    {!notification.is_read && (
                      <button
                        type="button"
                        onClick={() => markRead(notification)}
                        disabled={busy || Boolean(savingId)}
                        className="flex min-h-10 min-w-10 items-center justify-center rounded-xl text-gray-400 transition hover:bg-emerald-400/10 hover:text-emerald-300 disabled:opacity-50"
                        aria-label="Mark notification as read"
                        title="Mark as read"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dismiss(notification)}
                      disabled={Boolean(savingId)}
                      className="flex min-h-10 min-w-10 items-center justify-center rounded-xl text-gray-500 transition hover:bg-red-400/10 hover:text-red-300 disabled:opacity-50"
                      aria-label="Dismiss notification"
                      title="Dismiss"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <section className="rider-card flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C9A84C]/10 text-[#C9A84C]"><Bell className="h-6 w-6" /></span>
            <h2 className="mt-4 font-bold">No notifications yet</h2>
            <p className="mt-1 max-w-sm text-sm text-gray-400">New assignment and account updates will appear here.</p>
          </section>
        )}
      </div>
    </div>
  )
}
