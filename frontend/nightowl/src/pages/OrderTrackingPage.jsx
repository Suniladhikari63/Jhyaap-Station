import { ArrowLeft, CheckCircle, Clock, MapPin, Package, Phone as PhoneIcon, Sparkles, Truck } from 'lucide-react';
import { useOrdersStore } from '@/store/ordersStore';
import { useAppStore } from '@/store/appStore';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';
import LiveOrderTrackingPanel from '@/components/tracking/LiveOrderTrackingPanel';
import FloatingNotification from '@/components/FloatingNotification';
import { requestNotificationPermission, showBrowserNotification } from '@/lib/notificationUtils';
import { getBackendOrderNotifications, getBackendOrderTrackingByNumber } from '@/lib/backendAPI';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

export default function OrderTrackingPage() {
  const selectedOrderId = useOrdersStore((s) => s.selectedOrderId);
  const orders = useOrdersStore((s) => s.orders);
  const { setPage } = useAppStore();
  const { user } = useAuthStore();
  const isLight = useThemeStore((state) => state.theme === 'light');
  const primaryText = isLight ? 'text-gray-900' : 'text-[#F5ECD7]';
  const secondaryText = isLight ? 'text-gray-700' : 'text-gray-300';
  const mutedText = isLight ? 'text-gray-500' : 'text-gray-400';
  const [showNotification, setShowNotification] = useState(false);
  const [notificationData, setNotificationData] = useState({ title: '', message: '', type: 'info' });
  const [trackingRider, setTrackingRider] = useState(null);
  const [trackingError, setTrackingError] = useState('');
  const [searchParams] = useSearchParams();
  const [manualOrderNumber, setManualOrderNumber] = useState(searchParams.get('orderNumber') || '');
  const [emailAccessToken, setEmailAccessToken] = useState(searchParams.get('accessToken') || '');
  const [manualTracking, setManualTracking] = useState(null);
  const [isLookingUpOrder, setIsLookingUpOrder] = useState(false);
  const [manualTrackingError, setManualTrackingError] = useState('');

  const selectedOrder = selectedOrderId
    ? orders.find((o) => o.id === selectedOrderId)
    : orders[0];
  const order = manualTracking ? {
    id: manualTracking.order_id,
    orderNumber: manualTracking.order_number,
    status: manualTracking.current_status,
    createdAt: manualTracking.created_at,
    address: {
      label: manualTracking.delivery_address || 'Delivery address',
      area: manualTracking.delivery_address || '',
      locationUrl: manualTracking.delivery_location_url || '',
    },
    customerName: manualTracking.customer_name,
    customerPhone: manualTracking.customer_phone || user?.phone || null,
    alternativePhone: manualTracking.alternative_phone || null,
    deliveryAddress: manualTracking.delivery_address,
    deliveryFee: manualTracking.delivery_fee,
    discountAmount: manualTracking.discount_amount,
    subtotal: manualTracking.subtotal,
    tax: manualTracking.tax,
    total: manualTracking.total,
    paymentMethod: manualTracking.payment_method,
    paymentStatus: manualTracking.payment_status,
    items: manualTracking.items || [],
    accessToken: emailAccessToken,
  } : selectedOrder;

  useEffect(() => {
    const orderNumber = searchParams.get('orderNumber');
    if (!orderNumber) return;
    const token = searchParams.get('accessToken') || '';
    setManualOrderNumber(orderNumber);
    setEmailAccessToken(token);
    let active = true;
    setIsLookingUpOrder(true);
    setManualTrackingError('');
    getBackendOrderTrackingByNumber(orderNumber, token)
      .then((tracking) => {
        if (active) setManualTracking(tracking);
      })
      .catch((error) => {
        if (active) setManualTrackingError(error.message || 'Order number could not be found.');
      })
      .finally(() => {
        if (active) setIsLookingUpOrder(false);
      });
    return () => { active = false; };
  }, [searchParams]);

  const handleManualTracking = async (event) => {
    event.preventDefault();
    const orderNumber = manualOrderNumber.trim();
    if (!/^\d+$/.test(orderNumber)) {
      setManualTrackingError('Enter a valid order number.');
      return;
    }
    setIsLookingUpOrder(true);
    setManualTrackingError('');
    try {
      const tracking = await getBackendOrderTrackingByNumber(orderNumber, emailAccessToken);
      setManualTracking(tracking);
      setTrackingError('');
    } catch (error) {
      setManualTracking(null);
      setManualTrackingError(error.message || 'Order number could not be found.');
    } finally {
      setIsLookingUpOrder(false);
    }
  };

  useEffect(() => {
    if (!order?.id) return undefined;
    let active = true;
    setTrackingRider(null);
    setTrackingError('');
    let requestInFlight = false;
    const refreshTracking = async () => {
      if (!active || requestInFlight || document.visibilityState !== 'visible') return;
      requestInFlight = true;
      try {
        const tracking = await getBackendOrderTrackingByNumber(order.orderNumber);
        if (!active) return;
        const rider = tracking.rider;
        setTrackingRider(rider ? {
          id: rider.id,
          name: rider.name,
          phone: rider.phone_number,
          vehicle: rider.vehicle_type,
          lat: null,
          lng: null,
          status: 'waiting',
        } : null);
        setTrackingError('');
      } catch (error) {
        if (active) {
          console.error(`Order ${order.id} tracking details could not be loaded:`, error);
          setTrackingError(error.message || 'Unable to refresh tracking details.');
        }
      } finally {
        requestInFlight = false;
      }
    };
    refreshTracking();
    const interval = setInterval(refreshTracking, 10000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshTracking();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [order?.id, emailAccessToken]);

  // Request notification permission on mount
  useEffect(() => {
    requestNotificationPermission();
  }, []);

  // Poll for rider arrival notifications
  useEffect(() => {
    if (!order?.id || (emailAccessToken && !user)) return;

    const checkForNotifications = async () => {
      try {
        const data = await getBackendOrderNotifications(order.id);
        if (data.hasArrivalNotification && !showNotification) {
          const message = `Your rider ${data.rider_name || 'is'} is arriving at your location. Please be ready to receive your order.`;
          setNotificationData({
            title: 'Rider Arriving!',
            message: message,
            type: 'location'
          });
          setShowNotification(true);

          // Also show browser notification for when browser is inactive/minimized
          showBrowserNotification('Rider Arriving!', message, {
            onClick: () => {
              window.focus();
              setPage('order-tracking');
            }
          });
        }
      } catch (error) {
        console.error('Error checking notifications:', error);
      }
    };

    // Check every 10 seconds when order is out for delivery
    const interval = setInterval(() => {
      if (['out_for_delivery', 'picked_up'].includes(order?.status)) {
        checkForNotifications();
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [order?.id, order?.status, showNotification, emailAccessToken, user]);

  const statusTimeline = [
    { stage: 'placed', label: 'Order Placed', description: 'Order received by Admin', icon: CheckCircle },
    { stage: 'confirmed', label: 'Confirmed', description: 'Confirmed by store admin', icon: CheckCircle },
    { stage: 'preparing', label: 'Items Packed', description: 'Packed & ready at store for rider pickup', icon: Clock },
    { stage: 'out_for_delivery', label: 'Out for Delivery', description: 'Rider picked up order — Live GPS active', icon: Truck },
    { stage: 'delivered', label: 'Delivered', description: 'Order completed', icon: CheckCircle },
  ];

  if (!order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <Package className="mx-auto h-12 w-12 text-night-500" />
        <h1 className="mt-4 text-2xl font-bold">Track my order</h1>
        <p className={`mt-2 text-sm ${secondaryText}`}>Enter the order number from your confirmation email.</p>
        <form onSubmit={handleManualTracking} className="mx-auto mt-6 max-w-md">
          <label htmlFor="manual-order-number" className="sr-only">Order number</label>
          <input
            id="manual-order-number"
            inputMode="numeric"
            value={manualOrderNumber}
            onChange={(event) => setManualOrderNumber(event.target.value.replace(/\D/g, ''))}
            placeholder="Example: 123"
            className={`min-h-12 w-full rounded-xl border px-4 text-center text-lg font-bold ${isLight ? 'border-gray-300 bg-white' : 'border-white/15 bg-black/20'}`}
          />
          {manualTrackingError && <p role="alert" className="mt-3 text-sm text-red-500">{manualTrackingError}</p>}
          <button type="submit" disabled={isLookingUpOrder} className="btn-primary mt-4 w-full">
            {isLookingUpOrder ? 'Looking up...' : 'Track order'}
          </button>
        </form>
      </div>
    );
  }

  const normalizedStatus = order.status === 'pending' ? 'placed'
    : order.status === 'accepted' ? 'confirmed'
    : order.status === 'picked_up' ? 'out_for_delivery'
      : order.status;
  const currentStageIndex = statusTimeline.findIndex((s) => s.stage === normalizedStatus);
  const isLive = ['out_for_delivery', 'picked_up'].includes(order.status);

  const getStageStatus = (stage) => {
    const stageIndex = statusTimeline.findIndex((s) => s.stage === stage);
    if (stageIndex < currentStageIndex) return 'completed';
    if (stageIndex === currentStageIndex) return 'current';
    return 'pending';
  };

  return (
    <div className={`pb-16 ${isLight ? 'text-gray-900' : 'text-[#F5ECD7]'}`}>
      <div className="page-header">
        <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
          <button
            onClick={() => setPage('profile')}
            className={`mb-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm transition-colors hover:text-[#C9A84C] ${secondaryText}`}
          >
            <ArrowLeft className="h-4 w-4" />
            Back to account
          </button>
          <h1 className={`text-2xl font-bold ${primaryText}`}>Order No {order.orderNumber || 'Syncing...'}</h1>
          <p className={`mt-1 text-sm ${secondaryText}`}>Placed on {new Date(order.createdAt).toLocaleDateString()} at {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(340px,0.85fr)] lg:gap-8 lg:px-8">
        <div className="space-y-6">
          <div className={`panel rounded-2xl border p-5 sm:p-6 ${isLight ? 'border-[#C9A84C]/40 bg-[#C9A84C]/10' : 'border-[#C9A84C]/30 bg-[#C9A84C]/[0.08]'}`}>
            <p className="text-xs font-bold uppercase tracking-wider text-[#C9A84C]">Current status</p>
            <p className={`mt-2 text-2xl font-bold capitalize ${primaryText}`}>{order.status.replace(/_/g, ' ')}</p>
            {order.eta && (
              <p className={`mt-2 text-sm ${secondaryText}`}>
                ETA: {new Date(order.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
            {isLive && (
              <p className="mt-2 flex items-center gap-2 text-sm text-green-400">
                <span className="h-2 w-2 animate-pulse rounded-full bg-green-400" />
                Rider picked up order — Live GPS tracking active
              </p>
            )}
            {!isLive && order.status !== 'delivered' && order.status !== 'cancelled' && (
              <p className={`mt-2 text-sm ${secondaryText}`}>
                {order.status === 'placed' && 'Order sent to Admin. Waiting for store confirmation.'}
                {order.status === 'confirmed' && 'Confirmed by Admin. Store is packing your supply.'}
                {order.status === 'preparing' && 'Items packed! Waiting for rider to manually pick up order.'}
              </p>
            )}
          </div>

          {(manualTracking || selectedOrder) && (
            <div className="panel rounded-2xl p-5 sm:p-6">
              <h2 className={`text-lg font-bold ${primaryText}`}>Order details</h2>
              <div className="mt-4 divide-y divide-white/10">
                {(order.items || []).map((item, index) => {
                  const quantity = Number(item.quantity) || 0;
                  const unitPrice = Number(item.price) || 0;
                  return (
                    <div key={`${item.product_id || item.id || item.name}-${index}`} className="flex justify-between gap-4 py-3 text-sm">
                      <div className={secondaryText}>
                        <p className="font-medium">{item.name || 'Item'}</p>
                        <p className={`mt-1 text-xs ${mutedText}`}>Qty {quantity} · Rs {unitPrice.toLocaleString('en-NP')} each</p>
                      </div>
                      <p className={`shrink-0 font-semibold ${primaryText}`}>Rs {(unitPrice * quantity).toLocaleString('en-NP')}</p>
                    </div>
                  );
                })}
              </div>
              {order.subtotal != null && (
                <div className={`mt-2 space-y-2 border-t border-white/10 pt-4 text-sm ${secondaryText}`}>
                  <div className="flex justify-between gap-4"><span>Subtotal</span><span>Rs {Number(order.subtotal).toLocaleString('en-NP')}</span></div>
                  <div className="flex justify-between gap-4"><span>Discount</span><span>- Rs {Number(order.discountAmount || 0).toLocaleString('en-NP')}</span></div>
                  <div className="flex justify-between gap-4"><span>Delivery fee</span><span>Rs {Number(order.deliveryFee || 0).toLocaleString('en-NP')}</span></div>
                  {Number(order.tax) > 0 && <div className="flex justify-between gap-4"><span>Tax</span><span>Rs {Number(order.tax).toLocaleString('en-NP')}</span></div>}
                  <div className={`flex justify-between gap-4 border-t border-white/10 pt-3 text-base font-bold ${primaryText}`}><span>Total</span><span>Rs {Number(order.total || 0).toLocaleString('en-NP')}</span></div>
                </div>
              )}
              <div className={`mt-4 border-t border-white/10 pt-4 text-sm ${secondaryText}`}>
                <p><span className="font-semibold">Delivery address:</span> {order.deliveryAddress || order.address?.label || 'N/A'}</p>
                <p className="mt-2"><span className="font-semibold">Phone:</span> {order.customerPhone || 'N/A'}</p>
                {order.alternativePhone && <p className="mt-2"><span className="font-semibold">Alternative number:</span> {order.alternativePhone}</p>}
                <p className="mt-2"><span className="font-semibold">Payment:</span> {order.paymentMethod || 'N/A'}</p>
              </div>
            </div>
          )}

          <div className="panel p-5">
            <h2 className={`text-base font-semibold ${primaryText}`}>Customer details</h2>
            <div className="mt-4 space-y-2 text-sm">
              <p className={secondaryText}><span className="font-semibold">Name:</span> {user?.name || order.customerName || 'N/A'}</p>
              <p className={secondaryText}><span className="font-semibold">Phone:</span> {order.customerPhone || user?.phone || 'N/A'}</p>
              {order.alternativePhone && <p className={secondaryText}><span className="font-semibold">Alternative number:</span> {order.alternativePhone}</p>}
              <p className={secondaryText}><span className="font-semibold">Address:</span> {order.address?.label || 'N/A'}</p>
              {order.address?.street && <p className={secondaryText}><span className="font-semibold">Street:</span> {order.address.street}</p>}
              {order.address?.area && <p className={secondaryText}><span className="font-semibold">Area:</span> {order.address.area}</p>}
              {order.address?.locationUrl && (
                <a href={order.address.locationUrl} target="_blank" rel="noreferrer" className="inline-block text-[#C9A84C] underline">Open delivery location</a>
              )}
            </div>
          </div>

          {trackingError && <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">{trackingError}</p>}
          {trackingRider && (
            <div className="panel p-5">
              <h2 className={`text-base font-semibold ${primaryText}`}>Delivery rider</h2>
              <p className={`mt-2 text-sm ${secondaryText}`}>{trackingRider.name || 'Assigned rider'}</p>
              {trackingRider.vehicle && <p className={`mt-1 text-sm ${mutedText}`}>{trackingRider.vehicle}</p>}
              {trackingRider.phone && <a className="mt-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-[#C9A84C] underline" href={`tel:${trackingRider.phone}`}><PhoneIcon className="mr-2 h-4 w-4" />Call rider</a>}
            </div>
          )}
          <LiveOrderTrackingPanel
            order={{ ...order, deliveryRider: trackingRider || order.deliveryRider }}
            viewer="customer"
          />

          <div className="panel rounded-2xl p-5 sm:p-6">
            <h2 className={`mb-5 text-lg font-bold ${primaryText}`}>Delivery progress</h2>
            <div className="space-y-2">
              {statusTimeline.map((stage, idx) => {
                const status = getStageStatus(stage.stage);
                const Icon = stage.icon;

                return (
                  <div key={stage.stage} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-full ${
                          status === 'completed'
                            ? 'bg-green-500/15 text-green-400'
                            : status === 'current'
                              ? 'bg-[#C9A84C]/15 text-[#C9A84C]'
                            : isLight ? 'bg-gray-200 text-gray-500' : 'bg-white/10 text-gray-400'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      {idx < statusTimeline.length - 1 && (
                        <div
                          className={`my-1 h-10 w-0.5 ${
                            status === 'completed' ? 'bg-green-300' : status === 'current' ? 'bg-[#C9A84C]' : isLight ? 'bg-gray-300' : 'bg-white/15'
                          }`}
                        />
                      )}
                    </div>
                    <div className="pb-6 pt-1">
                      <p className={`text-sm font-semibold ${status === 'current' ? 'text-[#C9A84C]' : primaryText}`}>
                        {stage.label}
                      </p>
                      <p className={`mt-1 text-sm ${secondaryText}`}>{stage.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {order.pointsEarned && order.pointsEarned > 0 && order.status === 'delivered' && (
            <div className={`panel border border-green-500/20 p-5 ${isLight ? 'bg-green-50' : 'bg-green-500/5'}`}>
              <div className="flex items-center gap-3">
                <Sparkles className="h-5 w-5 text-green-400" />
                <div>
                  <p className={`font-semibold ${primaryText}`}>+{order.pointsEarned} loyalty points earned</p>
                  <p className={`text-sm ${secondaryText}`}>Added to your account after delivery</p>
                </div>
              </div>
            </div>
          )}

        </div>

        <aside className="space-y-5 lg:sticky lg:top-6 lg:self-start">
          <div className="panel p-5">
            <h2 className={`text-base font-semibold ${primaryText}`}>Order items</h2>
            <div className="mt-4 space-y-3">
              {order.items.map((item, index) => (
                <div key={item.product?.id || index} className={`flex justify-between gap-3 text-sm border-b pb-2 last:border-0 ${isLight ? 'border-gray-100' : 'border-white/10'}`}>
                  <div className="flex-1">
                    <p className={`font-medium ${primaryText}`}>{item.product?.name || item.name || 'Unknown Product'}</p>
                    <p className={`text-sm ${mutedText}`}>Qty: {item.quantity} × Rs {item.product?.price || item.price}</p>
                  </div>
                  <span className={`font-semibold ${primaryText}`}>
                    Rs {((item.product?.price || item.price) * item.quantity).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="panel p-5">
            <h2 className={`text-base font-semibold ${primaryText}`}>Payment summary</h2>
            <div className="mt-4 space-y-2 text-sm">
              <div className={`flex justify-between ${secondaryText}`}>
                <span>Subtotal</span>
                <span>Rs {order.subtotal.toLocaleString()}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-green-400">
                  <span>Discount</span>
                  <span>-Rs {order.discount.toLocaleString()}</span>
                </div>
              )}
              {order.pointsRedeemed && order.pointsRedeemed > 0 && (
                <div className="flex justify-between text-green-400">
                  <span>Loyalty points</span>
                  <span>-{order.pointsRedeemed} pts</span>
                </div>
              )}
              <div className={`flex justify-between ${secondaryText}`}>
                <span>Delivery</span>
                <span>{order.deliveryFee === 0 ? 'FREE' : `Rs ${order.deliveryFee}`}</span>
              </div>
              <div className={`flex justify-between border-t pt-3 font-bold ${isLight ? 'border-gray-300' : 'border-white/15'} ${primaryText}`}>
                <span>Total</span>
                <span>Rs {order.total.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="panel p-5">
            <h2 className={`mb-3 flex items-center gap-2 text-base font-semibold ${primaryText}`}>
              <MapPin className="h-4 w-4 text-[#C9A84C]" />
              Delivery address
            </h2>
            <p className={`font-medium ${primaryText}`}>{order.address.label}</p>
            <p className={`mt-1 text-sm ${secondaryText}`}>
              {order.address.street}, {order.address.area}
            </p>
            {order.address.landmark && <p className={`mt-1 text-sm ${mutedText}`}>{order.address.landmark}</p>}
          </div>
        </aside>
      </div>

      {/* Floating Notification */}
      <FloatingNotification
        show={showNotification}
        onClose={() => setShowNotification(false)}
        title={notificationData.title}
        message={notificationData.message}
        type={notificationData.type}
        duration={8000}
      />
    </div>
  );
}
