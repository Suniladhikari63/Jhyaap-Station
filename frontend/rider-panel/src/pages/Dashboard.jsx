import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Banknote, Clock3, MapPin, Package, RefreshCw, Wallet } from 'lucide-react'
import AvailabilitySwitch from '../components/AvailabilitySwitch'
import OrderCard from '../components/OrderCard'
import { getRiderCollectionDue, getRiderEarnings, getRiderOrders, getRiderTips } from '../lib/riderApi'
import { useAuthStore } from '../store/authStore'
import { getTodayRange } from '../utils/dateUtils'
import { calculateTotal, formatCurrency } from '../utils/earningsExport'

const RIDER_ORDER_STATUSES = 'pending,available,confirmed,preparing,accepted,out_for_delivery,picked_up'

export default function Dashboard() {
  const { rider, isAvailable } = useAuthStore()
  const [orders, setOrders] = useState([])
  const [earnings, setEarnings] = useState([])
  const [tips, setTips] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const refreshRef = useRef(null)

  const refresh = useCallback(async () => {
    if (!rider?.id) return
    if (refreshRef.current) return refreshRef.current
    const request = (async () => {
      setRefreshing(true)
      setError('')
      try {
        const { start, end } = getTodayRange()
        const [orderResult, earningResult, tipResult] = await Promise.all([
          getRiderOrders(rider.id, RIDER_ORDER_STATUSES),
          getRiderEarnings(rider.id, start, end),
          getRiderTips(start, end),
        ])
        setOrders(Array.isArray(orderResult) ? orderResult : orderResult.orders || [])
        setEarnings(Array.isArray(earningResult) ? earningResult : [])
        setTips(Number(tipResult.total) || 0)
      } catch (requestError) {
        setError(requestError.message || 'Could not refresh your delivery information.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    })()
    refreshRef.current = request
    try {
      return await request
    } finally {
      if (refreshRef.current === request) refreshRef.current = null
    }
  }, [rider?.id])

  useEffect(() => {
    refresh()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !refreshRef.current) refresh()
    }, 15000)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !refreshRef.current) refresh()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [refresh])

  const waitingOrders = useMemo(
    () => orders.filter((order) => ['pending', 'available', 'confirmed', 'preparing'].includes(order.status)),
    [orders],
  )
  const activeOrders = useMemo(
    () => orders.filter((order) => ['accepted', 'out_for_delivery', 'picked_up'].includes(order.status)),
    [orders],
  )
  const nextOrder = activeOrders[0] || waitingOrders[0]
  const dueToCollect = activeOrders.reduce((total, order) => total + getRiderCollectionDue(order), 0)
  const todayLabel = useMemo(
    () => new Intl.DateTimeFormat('en-NP', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date()),
    [],
  )

  return (
    <div className="rider-page pb-24 lg:pb-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="rider-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div className="min-w-0">
            <p className="text-xs font-medium text-gray-500">{todayLabel}</p>
            <h1 className="mt-1 truncate text-2xl font-bold">
              Hi{rider?.name ? `, ${rider.name.split(' ')[0]}` : ''}
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Your assigned deliveries and totals for today.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <AvailabilitySwitch />
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              className="material-icon-button text-gray-300"
              aria-label="Refresh dashboard"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">
            <span>{error}</span>
            <button type="button" onClick={refresh} className="min-h-11 rounded-xl border border-red-300/30 px-4 font-semibold hover:bg-red-400/10">
              Try again
            </button>
          </div>
        )}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Today's work summary">
          <SummaryCard icon={Package} label="Waiting for pickup" value={waitingOrders.length} />
          <SummaryCard icon={Clock3} label="Active deliveries" value={activeOrders.length} />
          <SummaryCard
            icon={Wallet}
            label="Delivery pay today"
            value={formatCurrency(calculateTotal(earnings))}
            note={`Tips: ${formatCurrency(tips)}`}
          />
          <SummaryCard icon={Banknote} label="Cash to collect" value={formatCurrency(dueToCollect)} />
        </section>

        {nextOrder && (
          <section className="rider-card flex flex-col gap-4 border-[#C9A84C]/30 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="rounded-2xl bg-[#C9A84C]/15 p-3 text-[#C9A84C]"><MapPin className="h-5 w-5" /></div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#C9A84C]">
                  {activeOrders.length ? 'Continue delivery' : 'Next assigned order'}
                </p>
                <p className="mt-1 font-bold">Order #{nextOrder.order_number || String(nextOrder.id).slice(0, 8)}</p>
                <p className="mt-1 text-sm text-gray-400">
                  {nextOrder.customer_name || 'Customer'} · {nextOrder.address?.street || nextOrder.delivery_address || 'Address unavailable'}
                </p>
              </div>
            </div>
            <Link to={`/order/${nextOrder.id}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-5 text-sm font-bold text-[#0F0B08] hover:bg-[#D9B85C]">
              Open delivery <ArrowRight className="h-4 w-4" />
            </Link>
          </section>
        )}

        <section className="min-w-0">
          <div className="min-w-0">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">Deliveries</h2>
                <p className="mt-1 text-sm text-gray-500">Orders assigned to you</p>
              </div>
              <Link to="/orders" className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-[#8A5A24] hover:bg-[#8A5A24]/10">
                All deliveries <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {loading ? (
              <div className="space-y-3" aria-label="Loading assigned orders">
                {[1, 2].map((item) => <div key={item} className="rider-card h-36 animate-pulse bg-white/[0.03]" />)}
              </div>
            ) : orders.length ? (
              <div className="space-y-3">
                {[...activeOrders, ...waitingOrders].slice(0, 4).map((order) => <OrderCard key={order.id} order={order} />)}
              </div>
            ) : (
              <div className="rider-card flex items-start gap-4 p-5 sm:p-6">
                <Package className="mt-0.5 h-5 w-5 shrink-0 text-gray-500" aria-hidden="true" />
                <div>
                  <p className="font-semibold">{isAvailable ? 'No deliveries assigned right now' : 'You’re offline'}</p>
                  <p className="mt-1 max-w-xl text-sm text-gray-500">
                    {isAvailable
                      ? 'New assignments will appear here. Your completed deliveries are in order history.'
                        : 'Contact your dispatch manager when you’re ready to receive delivery assignments.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

function SummaryCard({ icon: Icon, label, value, note }) {
  return (
    <div className="rider-card flex min-h-24 items-center justify-between gap-4 p-4">
      <div>
        <p className="text-xs font-medium text-gray-500">{label}</p>
        <p className="mt-1 text-lg font-bold">{value}</p>
        {note && <p className="mt-0.5 text-xs text-gray-500">{note}</p>}
      </div>
      <Icon className="h-4 w-4 shrink-0 text-[#8A5A24]" aria-hidden="true" />
    </div>
  )
}
