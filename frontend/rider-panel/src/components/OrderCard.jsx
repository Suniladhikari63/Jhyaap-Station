import { Link } from 'react-router-dom'
import { ArrowUpRight, MapPin } from 'lucide-react'
import { getRiderCollectionDue } from '../lib/riderApi'
import { getRelativeTime, paymentMethodBadge } from '../utils/timeUtils'

const statusStyles = {
  pending: 'border-blue-400/30 bg-blue-400/10 text-blue-200',
  available: 'border-blue-400/30 bg-blue-400/10 text-blue-200',
  confirmed: 'border-blue-400/30 bg-blue-400/10 text-blue-200',
  preparing: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  accepted: 'border-violet-400/30 bg-violet-400/10 text-violet-200',
  out_for_delivery: 'border-orange-400/30 bg-orange-400/10 text-orange-200',
  picked_up: 'border-orange-400/30 bg-orange-400/10 text-orange-200',
  delivered: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  cancelled: 'border-red-400/30 bg-red-400/10 text-red-200',
}

const statusLabels = {
  pending: 'Assigned · awaiting dispatch approval',
  available: 'Assigned · awaiting dispatch approval',
  confirmed: 'Confirmed · awaiting dispatch approval',
  preparing: 'Preparing at store',
  accepted: 'Accepted · collect from store',
  out_for_delivery: 'On the way',
  picked_up: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export default function OrderCard({ order }) {
  const method = String(order.payment_method || 'cod').toLowerCase()
  const methodBadge = paymentMethodBadge(method)
  const due = getRiderCollectionDue(order)
  const address = typeof order.address === 'string'
    ? order.address
    : order.address?.street || order.delivery_address || 'Delivery address unavailable'
  const itemCount = (order.items || order.order_items || []).reduce(
    (count, item) => count + (Number(item.quantity) || 0),
    0,
  )

  return (
    <Link
      to={`/order/${order.id}`}
      className="group block overflow-hidden rounded-2xl border border-white/10 bg-[#1b1917] shadow-[0_12px_32px_rgba(0,0,0,0.2)] transition hover:border-[#C9A84C]/40 hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C9A84C]"
    >
      <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-bold">Order #{order.order_number || String(order.id).slice(0, 8)}</p>
            <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusStyles[order.status] || 'border-white/10 bg-white/5 text-gray-300'}`}>
              {statusLabels[order.status] || String(order.status || 'unknown').replace(/_/g, ' ')}
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-400">{order.customer_name || order.customer?.name || 'Customer'}</p>
        </div>
        <ArrowUpRight className="h-5 w-5 shrink-0 text-gray-500 transition group-hover:text-[#C9A84C]" />
      </div>

      <div className="space-y-3 px-4 pb-4 sm:px-5 sm:pb-5">
        <p className="flex items-start gap-2 text-sm text-gray-300">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A84C]" />
          <span className="line-clamp-2">{address}</span>
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${methodBadge.bg} ${methodBadge.text}`}>
              <span>{methodBadge.icon}</span>
              {method.toUpperCase()}
            </span>
            <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${
              order.payment_status === 'paid'
                ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
                : 'border-white/10 bg-white/[0.03] text-gray-400'
            }`}>
              {String(order.payment_status || 'payment pending').replace(/_/g, ' ')}
            </span>
            <span className="text-xs text-gray-500">{itemCount} {itemCount === 1 ? 'item' : 'items'}</span>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-500">Order total · NPR {Number(order.total || 0).toLocaleString()}</p>
            <p className={`mt-0.5 text-sm font-bold ${due > 0 ? 'text-[#C9A84C]' : 'text-emerald-300'}`}>
              {due > 0 ? `Collect · NPR ${due.toLocaleString()}` : method === 'cod' ? 'No rider collection due' : 'Website payment · no rider collection'}
            </p>
          </div>
        </div>
        <p className="text-[11px] text-gray-500">{getRelativeTime(order.created_at || order.createdAt || order.created)}</p>
      </div>
    </Link>
  )
}
