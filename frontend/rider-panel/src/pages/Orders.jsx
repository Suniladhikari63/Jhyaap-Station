import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ClipboardList, History, PackageCheck, RefreshCw, Search, Truck } from 'lucide-react'
import OrderCard from '../components/OrderCard'
import { getRiderOrders } from '../lib/riderApi'
import { useAuthStore } from '../store/authStore'

const ORDER_STATUSES = 'pending,available,confirmed,preparing,accepted,out_for_delivery,picked_up,delivered,cancelled'
const tabs = [
  { id: 'assigned', label: 'Assigned', icon: ClipboardList },
  { id: 'active', label: 'In progress', icon: Truck },
  { id: 'history', label: 'History', icon: History },
]
const paymentFilters = [
  { id: 'all', label: 'All payments' },
  { id: 'cod', label: 'COD' },
  { id: 'online', label: 'Online' },
]

export default function Orders() {
  const { rider } = useAuthStore()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('assigned')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [search, setSearch] = useState('')
  const refreshRef = useRef(null)

  const fetchOrders = useCallback(async () => {
    if (!rider?.id) return
    if (refreshRef.current) return refreshRef.current
    const request = (async () => {
      setRefreshing(true)
      setError('')
      try {
        const result = await getRiderOrders(rider.id, ORDER_STATUSES)
        setOrders(Array.isArray(result) ? result : result.orders || [])
      } catch (requestError) {
        setError(requestError.message || 'Could not load assigned orders.')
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
    fetchOrders()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !refreshRef.current) fetchOrders()
    }, 15000)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !refreshRef.current) fetchOrders()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [fetchOrders])

  const tabOrders = useMemo(() => {
    if (activeTab === 'assigned') {
      return orders.filter((order) => ['pending', 'available', 'confirmed', 'preparing'].includes(order.status))
    }
    if (activeTab === 'active') {
      return orders.filter((order) => ['accepted', 'out_for_delivery', 'picked_up'].includes(order.status))
    }
    return orders.filter((order) => ['delivered', 'cancelled'].includes(order.status))
  }, [activeTab, orders])

  const visibleOrders = useMemo(() => {
    const query = search.trim().toLowerCase()
    return tabOrders.filter((order) => {
      const method = String(order.payment_method || 'cod').toLowerCase()
      if (paymentFilter === 'cod' && method !== 'cod') return false
      if (paymentFilter === 'online' && method === 'cod') return false
      if (!query) return true
      const address = typeof order.address === 'string'
        ? order.address
        : order.address?.street || order.delivery_address || ''
      return [
        order.id,
        order.order_number,
        order.customer_name,
        address,
      ].some((value) => String(value || '').toLowerCase().includes(query))
    })
  }, [paymentFilter, search, tabOrders])

  const counts = {
    assigned: orders.filter((order) => ['pending', 'available', 'confirmed', 'preparing'].includes(order.status)).length,
    active: orders.filter((order) => ['accepted', 'out_for_delivery', 'picked_up'].includes(order.status)).length,
    history: orders.filter((order) => ['delivered', 'cancelled'].includes(order.status)).length,
  }

  return (
    <div className="rider-page pb-24 lg:pb-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#C9A84C]">Delivery operations</p>
            <h1 className="mt-1 text-2xl font-extrabold">My orders</h1>
            <p className="mt-1 text-sm text-gray-400">Orders assigned to you by the dispatch team.</p>
          </div>
          <button
            type="button"
            onClick={fetchOrders}
            disabled={refreshing}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold text-gray-200 hover:border-[#C9A84C]/40"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </header>

        <div className="mb-4 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-1">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-pressed={activeTab === id}
              className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 text-xs font-bold transition sm:text-sm ${
                activeTab === id ? 'bg-[#C9A84C] text-[#0F0B08]' : 'text-gray-400 hover:bg-white/5 hover:text-gray-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
              <span className="rounded-full bg-black/10 px-2 py-0.5 text-[10px]">{counts[id]}</span>
            </button>
          ))}
        </div>

        <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter orders by payment method">
          {paymentFilters.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setPaymentFilter(id)}
              aria-pressed={paymentFilter === id}
              className={`min-h-10 shrink-0 rounded-full px-4 text-xs font-bold transition ${
                paymentFilter === id
                  ? 'bg-[#C9A84C]/15 text-[#C9A84C] ring-1 ring-inset ring-[#C9A84C]/35'
                  : 'border border-white/10 text-gray-400 hover:bg-white/5 hover:text-gray-100'
              }`}
            >
              {label}
              <span className="ml-2 text-[10px] opacity-70">
                {tabOrders.filter((order) => id === 'all' || (id === 'cod'
                  ? String(order.payment_method || 'cod').toLowerCase() === 'cod'
                  : String(order.payment_method || 'cod').toLowerCase() !== 'cod')).length}
              </span>
            </button>
          ))}
        </div>

        <label className="mb-4 flex min-h-12 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 focus-within:border-[#C9A84C]/60">
          <Search className="h-4 w-4 shrink-0 text-gray-500" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search order number, customer, or address"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-500"
          />
        </label>

        {error && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">
            <span>{error}</span>
            <button type="button" onClick={fetchOrders} className="min-h-11 rounded-xl border border-red-300/30 px-4 font-semibold">Try again</button>
          </div>
        )}

        {loading ? (
          <div className="space-y-3" aria-label="Loading orders">
            {[1, 2, 3].map((item) => <div key={item} className="rider-card h-36 animate-pulse bg-white/[0.03]" />)}
          </div>
        ) : visibleOrders.length ? (
          <div className="space-y-3">
            {visibleOrders.map((order) => <OrderCard key={order.id} order={order} />)}
          </div>
        ) : (
          <div className="rider-card flex min-h-56 flex-col items-center justify-center p-6 text-center">
            {activeTab === 'history'
              ? <PackageCheck className="mb-3 h-8 w-8 text-gray-500" />
              : <ClipboardList className="mb-3 h-8 w-8 text-gray-500" />}
            <p className="font-bold">{search ? 'No matching orders' : activeTab === 'assigned' ? 'No assigned orders' : activeTab === 'active' ? 'No active deliveries' : 'No delivery history yet'}</p>
            <p className="mt-1 max-w-sm text-sm text-gray-400">
              {search ? 'Try another order number, customer name, or address.' : 'The list refreshes automatically when dispatch updates an order.'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
