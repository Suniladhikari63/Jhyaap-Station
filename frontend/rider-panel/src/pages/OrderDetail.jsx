import { useEffect, useRef, useState } from 'react'

import { useParams, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import { paymentStatusBadge } from '../utils/timeUtils'
import LeafletRiderMap from '../components/LeafletRiderMap'
import { ArrowLeft, Phone, MapPin } from 'lucide-react'
import { showActionFeedback } from '../../../../shared/actionFeedback.js'
import { getRiderCollectionDue } from '../lib/riderApi'
import { generateGoogleMapsDirectionsUrl, generateMapAppUrl, parseCoordinatesFromUrl } from '../lib/locationUtils'
import { BACKEND_API_URL } from '../lib/backendBaseUrl'

const nextRiderStatus = {
  accepted: 'picked_up',
  out_for_delivery: 'picked_up',
  picked_up: 'delivered',
}

export default function OrderDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { rider } = useAuthStore()
  const [order, setOrder] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [updating, setUpdating] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [paymentMode, setPaymentMode] = useState('full_cash') // 'full_cash' | 'online' | 'split'
  const [onlineProvider, setOnlineProvider] = useState('rider_qr')
  const [cashAmount, setCashAmount] = useState('')
  const [onlineAmount, setOnlineAmount] = useState('')
  const [paymentReference, setPaymentReference] = useState('')
  const [paymentEvidenceUrl, setPaymentEvidenceUrl] = useState('')
  const [paymentNotes, setPaymentNotes] = useState('')
  const [tipAmount, setTipAmount] = useState('')
  const orderRefreshRef = useRef(null)
  const fetchOrder = async () => {
    if (orderRefreshRef.current) return orderRefreshRef.current
    const refresh = (async () => {
    setLoadError('')
    try {
      const token = localStorage.getItem('jhyaap_rider_token')
      const response = await fetch(
        `${BACKEND_API_URL}/api/v1/orders/rider/${encodeURIComponent(rider?.id || '')}/order/${encodeURIComponent(id)}`,
        {
        headers: token ? { Authorization: 'Bearer ' + token } : {},
        },
      )
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.detail || 'Could not load order')
      const sourceAddress = result.address && typeof result.address === 'object' ? result.address : {}
      const locationFromUrl = parseCoordinatesFromUrl(result.delivery_location_url)
      const latitude = result.destination_latitude ?? result.delivery_latitude ?? result.latitude ?? result.destinationCoords?.lat ?? sourceAddress.latitude ?? sourceAddress.lat ?? locationFromUrl.lat
      const longitude = result.destination_longitude ?? result.delivery_longitude ?? result.longitude ?? result.destinationCoords?.lng ?? sourceAddress.longitude ?? sourceAddress.lng ?? locationFromUrl.lng
      setOrder({
        ...result,
        order_items: (result.items || []).map((item) => ({
          ...item,
          id: item.id || item.product_id,
          product: item.product || { name: item.name },
          price_per_unit: item.price_per_unit ?? item.price,
        })),
        customer_name: result.customer_name || 'Customer',
        customer: {
          ...result.customer,
          name: result.customer?.name || result.customer_name || 'Customer',
          phone_number: result.customer?.phone_number || result.customer_phone || '',
          alternative_phone: result.customer?.alternative_phone || result.alternative_phone || '',
        },
        address: {
          ...sourceAddress,
          street: result.delivery_address || sourceAddress.street || '',
          area: sourceAddress.area || result.delivery_address || '',
          latitude,
          longitude,
        },
        destinationCoords: latitude != null && longitude != null ? { lat: Number(latitude), lng: Number(longitude) } : result.destinationCoords,
        total_amount: result.total,
      })
    } catch (err) {
      console.error('Error fetching order:', err)
      setLoadError(err.message || 'Could not load this assigned order.')
    }
    })()
    orderRefreshRef.current = refresh
    try {
      return await refresh
    } finally {
      if (orderRefreshRef.current === refresh) orderRefreshRef.current = null
    }
  }

  useEffect(() => {
    fetchOrder()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !orderRefreshRef.current) fetchOrder()
    }, 15000)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !orderRefreshRef.current) fetchOrder()
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [id, rider?.id])

  const handleConfirmPaymentAndDeliver = async ({ cash, online }) => {
    setUpdating(true)
    try {
      const currentDue = getRiderCollectionDue(order)
      const cashCollected = Number(cash || 0)
      const onlineCollected = Number(online || 0)
      const totalCollected = cashCollected + onlineCollected
      const reportedTip = Number(tipAmount || 0)
      if (!Number.isFinite(reportedTip) || reportedTip < 0) {
        throw new Error('Tip amount must be a valid non-negative amount.')
      }
      if (totalCollected > currentDue + 0.01) {
        throw new Error('Reported collection cannot exceed the remaining due.')
      }
      const token = localStorage.getItem('jhyaap_rider_token')
      const riderId = rider?.id
      
      const response = await fetch(BACKEND_API_URL + '/api/v1/orders/rider/' + encodeURIComponent(riderId) + '/deliver/' + encodeURIComponent(id), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify({
          cash_amount: cashCollected,
          online_amount: onlineCollected,
          online_provider: onlineCollected > 0 ? onlineProvider : null,
          tip_amount: reportedTip,
          reference: paymentReference.trim() || null,
          evidence_url: paymentEvidenceUrl.trim() || null,
          notes: paymentNotes.trim() || null,
        }),
      })
      if (!response.ok) {
        let detail = 'Failed to mark order delivered'
        try {
          const body = await response.json()
          detail = body.detail || detail
        } catch {}
        throw new Error(detail)
      }
      if (order) {
        setOrder({
          ...order,
          status: 'delivered',
          remaining_due: Math.max(0, currentDue - totalCollected),
          payment_status: totalCollected > 0 ? 'under_review' : order.payment_status,
        })
      }
      showActionFeedback('Delivery recorded. Collection and tip reports are awaiting staff verification.')
      setShowPaymentModal(false)
      setTimeout(() => {
        navigate('/orders')
      }, 1000)
    } catch (err) {
      console.error('Error confirming payment/delivery:', err)
      showActionFeedback(err.message || 'Failed to confirm payment/delivery. Please try again.', 'error')
    } finally {
      setUpdating(false)
    }
  }


  const updateStatus = async (newStatus) => {
    setUpdating(true)
    try {
      if (newStatus === 'delivered') {
        setShowPaymentModal(true)
        return
      }

      const token = localStorage.getItem('jhyaap_rider_token')
      const riderId = rider?.id
      const action = newStatus === 'accepted' ? 'accept' : 'pickup'
      const endpoint = BACKEND_API_URL + '/api/v1/orders/rider/' + encodeURIComponent(riderId) + '/' + action + '/' + encodeURIComponent(id)
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      })
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw new Error(body.detail || 'Failed to update order status')
      }
      if (order) {
        setOrder({ ...order, status: newStatus })
      }
      showActionFeedback(newStatus === 'accepted' ? 'Delivery accepted.' : 'Order picked up and updated.')
    } catch (err) {
      console.error('Error updating order:', err)
      showActionFeedback(err.message || 'Failed to update order status. Please try again.', 'error')
    } finally {
      setUpdating(false)
    }
  }

  const handleCallCustomer = () => {
    if (order?.customer?.phone_number) {
      window.location.href = `tel:${order.customer.phone_number}`
    }
  }

  if (!order) {
    return (
      <div className="rider-page p-6 text-sm text-gray-300" role="status">
        {loadError || 'Loading order…'}
        {loadError && (
          <button onClick={fetchOrder} className="ml-3 text-[#C9A84C] underline">
            Retry
          </button>
        )}
      </div>
    )
  }

  const nextStatus = nextRiderStatus[order.status]

  const nextLabelMap = {
    picked_up: 'Confirm Pickup',
    delivered: 'Mark as Delivered',
  }
  const remainingDue = getRiderCollectionDue(order)
  const destinationLat = Number(order.destinationCoords?.lat ?? order.address?.latitude ?? order.latitude)
  const destinationLng = Number(order.destinationCoords?.lng ?? order.address?.longitude ?? order.longitude)
  const hasDestinationCoordinates =
    Number.isFinite(destinationLat) &&
    Number.isFinite(destinationLng) &&
    destinationLat >= -90 &&
    destinationLat <= 90 &&
    destinationLng >= -180 &&
    destinationLng <= 180
  const destination = hasDestinationCoordinates ? { lat: destinationLat, lng: destinationLng } : null
  const destinationAddress = [
    order.address?.street,
    order.address?.landmark,
    order.address?.area,
  ].filter(Boolean).join(', ')
  const googleMapsUrl = generateGoogleMapsDirectionsUrl(destination, destinationAddress)
  const mapAppUrl = generateMapAppUrl(destination, destinationAddress)

  return (
    <div className="rider-page rider-order-page pb-32 lg:pb-8 relative">
      <button
        onClick={() => navigate('/dashboard')}
        className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#C9A84C] transition hover:bg-[#C9A84C]/10"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to dashboard
      </button>

      <header className="rider-card mb-4 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#C9A84C]">Delivery details</p>
          <h1 className="mt-1 truncate text-xl font-extrabold tracking-tight">Order #{order.order_number || String(order.id).slice(0, 8)}</h1>
          <p className="mt-1 text-xs font-semibold capitalize text-gray-400">{order.status?.replace(/_/g, ' ')}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {order.customer?.phone_number && (
            <a
              href={`tel:${order.customer.phone_number}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold text-gray-200 transition hover:bg-white/5"
            >
              <Phone className="h-4 w-4" /> Call customer
            </a>
          )}
        </div>
      </header>

      {/* Delivery Address */}
      <section className="rider-card mb-3 p-4 sm:mb-4 sm:p-5">
        <h2 className="mb-3 text-sm font-bold">Delivery address</h2>
        <div className="space-y-1.5 sm:space-y-2">
          <p className="text-xs sm:text-sm text-gray-300 break-words">{order.address?.street}</p>
          {order.address?.landmark && (
            <p className="text-xs sm:text-sm text-gray-400">{order.address.landmark}</p>
          )}
          {order.delivery_notes && (
            <div className="mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-[#2a221c]">
              <p className="mb-1 text-xs font-semibold text-gray-500">Customer instructions</p>
              <p className="break-words text-sm text-gray-300">{order.delivery_notes}</p>
            </div>
          )}
        </div>
        
      </section>

      {/* OpenStreetMap preview and external navigation */}
      {order.status !== 'delivered' && (
        <div className="rider-card mb-3 p-4 sm:mb-4 sm:p-5">
          <div className="flex items-center justify-between mb-2 sm:mb-3 gap-2">
            <div className="flex-1 min-w-0">
              <h2 className="truncate text-sm font-bold">Route to customer</h2>
              <p className="text-xs text-gray-400">Map preview with turn-by-turn navigation in your map app</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {mapAppUrl && (
                <a
                  href={mapAppUrl}
                  className="inline-flex min-h-10 items-center rounded-xl border border-white/10 px-3 text-xs font-bold text-gray-200 transition hover:bg-white/5"
                >
                  Other map app
                </a>
              )}
              {googleMapsUrl && (
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-10 items-center rounded-xl bg-[#C9A84C] px-3 text-xs font-bold text-[#0F0B08] transition hover:bg-[#b8973b]"
                >
                  Start navigation
                </a>
              )}
            </div>
          </div>

          {hasDestinationCoordinates ? (
            <LeafletRiderMap
              orderId={id}
              orderStatus={order.status}
              destinationLat={destinationLat}
              destinationLng={destinationLng}
              destinationName={destinationAddress || 'Customer Delivery Address'}
              customerName={order.customer_name || order.customer?.name}
              customerPhone={order.customer?.phone_number}
              alternativePhone={order.customer?.alternative_phone}
              height="clamp(220px, 40vw, 320px)"
            />
          ) : (
            <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200">
              This order has no map pin. Navigation will use the saved address; add a location pin to the order for an accurate route.
            </p>
          )}
      </div>
      )}

      {/* Payment Card */}
      <div className="rider-card mb-3 p-4 sm:mb-4 sm:p-5">
        <h2 className="mb-3 text-sm font-bold">Payment & collection</h2>
        <div className="flex items-center justify-between mb-2 sm:mb-3">
          <div>
            <p className="text-xs text-gray-400">Method</p>
            <p className="text-xs sm:text-sm text-[#F5ECD7] font-semibold">{(order.payment_method || 'COD').toUpperCase()}</p>
          </div>
          <div>
            {(() => {
              const badge = paymentStatusBadge(order.payment_status || 'unpaid')
              return (
                <span className={`px-2 py-0.5 sm:px-3 sm:py-1 rounded-full text-xs sm:text-sm font-semibold ${badge.bg} ${badge.text}`}>
                  {(order.payment_status || 'unpaid').toUpperCase()}
                </span>
              )
            })()}
          </div>
        </div>

        {order.status === 'delivered' && order.payment_status === 'under_review' && (
          <p className="text-xs text-amber-300">Reported collection is awaiting staff verification.</p>
        )}
          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
            <span className="text-xs text-gray-400">Rider collection due</span>
            <span className="text-sm font-bold text-[#C9A84C]">NPR {remainingDue.toLocaleString()}</span>
          </div>
          {String(order.payment_method || '').toLowerCase() !== 'cod' && (
            <p className="text-xs text-gray-400">Website payment method — do not collect the product total from the customer.</p>
          )}
      </div>

      {/* Order Items */}
      <section className="rider-card mb-3 p-4 sm:mb-4 sm:p-5">
        <div className="flex items-center justify-between mb-2 sm:mb-3">
          <h2 className="text-sm font-bold">Order items</h2>
          <span className="text-xs text-gray-400">
            {order.order_items?.length || 0} {order.order_items?.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="space-y-1.5 sm:space-y-2 mb-2 sm:mb-3">
          {order.order_items?.map((item) => (
            <div key={item.id} className="flex justify-between text-xs sm:text-sm">
              <span className="text-gray-300 truncate pr-2 sm:pr-3">
                {item.product?.name} × {item.quantity}
              </span>
              <span className="text-gray-400 shrink-0">NPR {Number(item.price || 0).toFixed(2)}</span>
            </div>
          ))}
        </div>

        {/* Totals */}
        <div className="space-y-1 pt-2 sm:pt-3 border-t border-[#2a221c]">
          {order.subtotal && (
            <div className="flex justify-between text-xs text-gray-400">
              <span>Subtotal</span>
              <span>NPR {Number(order.subtotal).toFixed(2)}</span>
            </div>
          )}
          {order.delivery_fee && (
            <div className="flex justify-between text-xs text-gray-400">
              <span>Delivery Fee</span>
              <span>NPR {Number(order.delivery_fee).toFixed(2)}</span>
            </div>
          )}
          {order.tax && (
            <div className="flex justify-between text-xs text-gray-400">
              <span>Tax</span>
              <span>NPR {Number(order.tax).toFixed(2)}</span>
            </div>
          )}
          <div className="mt-1 flex justify-between border-t border-[#2a221c] pt-3 text-sm font-bold">
            <span className="text-gray-200">Total</span>
            <span className="text-[#C9A84C]">NPR {Number(order.total || 0).toFixed(2)}</span>
          </div>
        </div>
      </section>

      <div className="rider-order-action">
        {nextStatus && order.status !== 'delivered' ? (
          <button
            onClick={() => updateStatus(nextStatus)}
            disabled={updating}
            className="rider-btn rider-btn-primary text-[#0F0B08]"
          >
            {updating ? 'Updating delivery…' : nextLabelMap[nextStatus] || `Mark as ${nextStatus.replace(/_/g, ' ')}`}
          </button>
        ) : order.status === 'delivered' ? (
          <div className="rider-card p-4 text-center text-sm font-semibold text-emerald-400" role="status">
            This order has been completed and delivered.
          </div>
        ) : (
          <div className="rider-card p-4 text-center text-sm text-gray-400" role="status">
            {['pending', 'available', 'confirmed', 'preparing'].includes(order.status)
              ? 'Waiting for dispatch to approve this assignment.'
              : 'This order is already completed.'}
          </div>
        )}
      </div>

          {/* Payment report */}
          {showPaymentModal && (
            <div className="fixed inset-0 z-[1200] flex items-end justify-center p-0 sm:items-center sm:p-4" role="presentation">
              <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowPaymentModal(false)} />
              <div role="dialog" aria-modal="true" aria-labelledby="report-collection-title" className="rider-account-sheet relative z-50 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] sm:rounded-[28px]">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#C9A84C]">Delivery complete</p>
                    <h3 id="report-collection-title" className="mt-1 text-lg font-extrabold">Report customer collection</h3>
                  </div>
                  <button 
                    onClick={() => setShowPaymentModal(false)}
                    aria-label="Close collection form"
                    className="material-icon-button"
                  >
                    ×
                  </button>
                </div>
                
                <p className="text-xs text-gray-400 mb-2">Remaining Due: NPR {remainingDue.toFixed(2)}</p>
                <p className="text-xs text-amber-300 mb-2">This records your report only. Staff must verify payment and cash handover.</p>

                {remainingDue > 0 ? (
                  <>
                <div className="mb-3 grid grid-cols-3 gap-2" role="group" aria-label="Collection method">
                  <button
                    type="button"
                    onClick={() => setPaymentMode('full_cash')}
                    aria-pressed={paymentMode === 'full_cash'}
                    className={`min-h-11 rounded-xl px-2 text-xs font-bold transition ${paymentMode === 'full_cash' ? 'bg-[#C9A84C] text-[#0F0B08]' : 'border border-white/10 bg-white/[0.04] text-gray-300'}`}
                  >
                    Full Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('online')}
                    aria-pressed={paymentMode === 'online'}
                    className={`min-h-11 rounded-xl px-2 text-xs font-bold transition ${paymentMode === 'online' ? 'bg-[#C9A84C] text-[#0F0B08]' : 'border border-white/10 bg-white/[0.04] text-gray-300'}`}
                  >
                    Rider QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('split')}
                    aria-pressed={paymentMode === 'split'}
                    className={`min-h-11 rounded-xl px-2 text-xs font-bold transition ${paymentMode === 'split' ? 'bg-[#C9A84C] text-[#0F0B08]' : 'border border-white/10 bg-white/[0.04] text-gray-300'}`}
                  >
                    Split
                  </button>
                </div>

                {paymentMode === 'full_cash' && (
                  <div className="mb-2">
                    <p className="text-xs text-gray-400">Record the cash actually received from the customer.</p>
                  </div>
                )}

                {paymentMode === 'online' && (
                  <div className="mb-3 space-y-2">
                    <p className="text-xs text-gray-400">Select the QR/payment provider that received the customer’s money.</p>
                    <label className="block text-xs font-semibold text-gray-300">
                      Payment provider
                      <select value={onlineProvider} onChange={(event) => setOnlineProvider(event.target.value)} className="rider-input mt-1">
                        <option value="esewa">eSewa</option>
                        <option value="khalti">Khalti</option>
                        <option value="fonepay">Fonepay</option>
                        <option value="rider_qr">My rider QR</option>
                        <option value="other">Other QR / bank transfer</option>
                      </select>
                    </label>
                  </div>
                )}

                {paymentMode === 'split' && (
                  <div className="mb-3 space-y-2">
                    <div>
                      <label className="text-xs text-gray-400 mb-1 block">Cash amount</label>
                      <input type="number" min="0" max={remainingDue} step="0.01" value={cashAmount} onChange={(e) => setCashAmount(e.target.value)} className="w-full min-h-11 bg-[#0F0B08] border border-[#2a221c] rounded-lg px-3 py-2 text-sm text-gray-200" />
                    </div>
                    <div>
                      <label className="text-xs text-gray-400 mb-1 block">Rider QR amount</label>
                      <input type="number" min="0" max={remainingDue} step="0.01" value={onlineAmount} onChange={(e) => setOnlineAmount(e.target.value)} className="w-full min-h-11 bg-[#0F0B08] border border-[#2a221c] rounded-lg px-3 py-2 text-sm text-gray-200" />
                    </div>
                    {Number(onlineAmount) > 0 && (
                      <label className="block text-xs font-semibold text-gray-300">
                        QR/payment provider
                        <select value={onlineProvider} onChange={(event) => setOnlineProvider(event.target.value)} className="rider-input mt-1">
                          <option value="esewa">eSewa</option>
                          <option value="khalti">Khalti</option>
                          <option value="fonepay">Fonepay</option>
                          <option value="rider_qr">My rider QR</option>
                          <option value="other">Other QR / bank transfer</option>
                        </select>
                      </label>
                    )}
                  </div>
                )}
                  </>
                ) : (
                  <p className="mb-3 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-xs text-emerald-200">
                    No customer balance is due. Complete delivery without reporting a collection.
                  </p>
                )}

                <div className="space-y-2 border-t border-[#2a221c] pt-3">
                  <label className="block text-xs text-gray-400">Customer tip (separate from COD)
                    <input type="number" min="0" step="0.01" value={tipAmount} onChange={(event) => setTipAmount(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[#2a221c] bg-[#0F0B08] px-3 text-sm text-gray-200" placeholder="0.00" />
                  </label>
                  {paymentMode !== 'full_cash' && remainingDue > 0 && (
                    <>
                      <label className="block text-xs text-gray-400">Transfer / rider QR transaction reference
                        <input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[#2a221c] bg-[#0F0B08] px-3 text-sm text-gray-200" />
                      </label>
                      <label className="block text-xs text-gray-400">Evidence URL (optional)
                        <input type="url" value={paymentEvidenceUrl} onChange={(event) => setPaymentEvidenceUrl(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[#2a221c] bg-[#0F0B08] px-3 text-sm text-gray-200" placeholder="https://…" />
                      </label>
                    </>
                  )}
                  <label className="block text-xs text-gray-400">Collection notes
                    <input value={paymentNotes} onChange={(event) => setPaymentNotes(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[#2a221c] bg-[#0F0B08] px-3 text-sm text-gray-200" placeholder="Optional details for staff" />
                  </label>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-4">
                  <button type="button" onClick={() => setShowPaymentModal(false)} className="min-h-12 rounded-xl border border-white/10 px-3 text-sm font-semibold text-gray-300 transition hover:bg-white/5">Go back</button>
                  <button
                    type="button"
                    onClick={async () => {
                      const due = remainingDue
                      if (due === 0) {
                        await handleConfirmPaymentAndDeliver({ cash: 0, online: 0 })
                      } else if (paymentMode === 'full_cash') {
                      await handleConfirmPaymentAndDeliver({ cash: due, online: 0 })
                      } else if (paymentMode === 'online') {
                      await handleConfirmPaymentAndDeliver({ cash: 0, online: due })
                      } else {
                        const c = Number(cashAmount || 0)
                        const o = Number(onlineAmount || 0)
                      if (c + o > due) {
                        showActionFeedback('Reported collection cannot exceed the remaining due.', 'error')
                          return
                        }
                        await handleConfirmPaymentAndDeliver({ cash: c, online: o })
                      }
                    }}
                    disabled={updating}
                    className="min-h-12 rounded-xl bg-[#C9A84C] px-3 text-sm font-extrabold text-[#0F0B08] transition hover:bg-[#D9B85C] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {updating ? 'Processing...' : 'Report & Deliver'}
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      )
}
