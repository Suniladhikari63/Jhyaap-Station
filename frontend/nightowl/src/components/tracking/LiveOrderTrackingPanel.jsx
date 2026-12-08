import { lazy, Suspense, useEffect, useState } from 'react';
import RiderStatusCard from '@/components/tracking/RiderStatusCard';
import { STORE_LOCATION, estimateEtaMinutes, getAreaCoordinates } from '@/lib/deliveryLocations';
import { trackingPhaseLabel } from '@/lib/riders';
import { Clock, Package } from 'lucide-react';
import { handleExpiredCustomerSession } from '@/lib/customerAuthSession';
import { BACKEND_API_URL as API_BASE } from '@/lib/backendBaseUrl';
const LiveDeliveryMap = lazy(() => import('@/components/tracking/LiveDeliveryMap'));

export default function LiveOrderTrackingPanel({
  order,
  viewer = 'customer',
  compact = false,
}) {
  const showLiveMap =
    order.deliveryRider &&
    ['accepted', 'picked_up'].includes(order.status);
  const isLive = ['accepted', 'picked_up'].includes(order.status);
  const store = order.storeCoords ?? STORE_LOCATION;
  const destination = order.destinationCoords ?? getAreaCoordinates(order.address.area);
  const areaName = order.address.area;
  const initialRider = order.deliveryRider;

  const [liveRider, setLiveRider] = useState(initialRider);
  const [arrivalNotice, setArrivalNotice] = useState(false);
  const [locationUpdatedAt, setLocationUpdatedAt] = useState(null);
  const [locationMessage, setLocationMessage] = useState('');

  // Re-sync if the static order data changes (e.g. from a hard refresh)
  useEffect(() => {
    setLiveRider((current) => initialRider && current?.id === initialRider.id
      ? { ...initialRider, lat: current.lat ?? initialRider.lat, lng: current.lng ?? initialRider.lng, status: current.status ?? initialRider.status }
      : initialRider);
  }, [initialRider]);

  // Connect to the REST API for real-time live location updates via Smart Polling
  useEffect(() => {
    if ((!isLive && order.status !== 'delivered') || !order.id) return;

    const fetchLocation = async () => {
      try {
        const token = localStorage.getItem(viewer === 'admin' ? 'nightowl_admin_token' : 'jhyaap_access_token');
        const endpoint = viewer === 'admin' ? 'location/admin' : 'location';
        const accessTokenQuery = order.accessToken
          ? `?access_token=${encodeURIComponent(order.accessToken)}`
          : '';
        const response = await fetch(`${API_BASE}/api/v1/tracking/${order.id}/${endpoint}${accessTokenQuery}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const result = await response.json().catch(() => ({}));
        if (response.status === 401 && viewer !== 'admin') {
          handleExpiredCustomerSession();
          setLocationMessage('Your session expired. Sign in again to view live tracking.');
          return;
        }
        if (!response.ok) {
          throw new Error(result.detail || `Location request failed (${response.status}).`);
        }
        
        if (result.status === 'success' && result.data) {
          setLocationUpdatedAt(result.data.updated_at || null);
          setLocationMessage('');
          setLiveRider((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              lat: result.data.lat,
              lng: result.data.lng,
              heading: result.data.heading ?? prev.heading,
              status: result.data.status ?? prev.status,
            };
          });
        } else {
          setLocationMessage(result.message || 'Waiting for the rider to share their first GPS location.');
        }
      } catch (error) {
        console.error(`Order ${order.id} live location could not be refreshed:`, error);
        setLocationMessage('Live location is temporarily unavailable. Refreshing automatically.');
      }
    };

    // Fetch immediately, then every 3 seconds
    fetchLocation();
    if (!isLive) return undefined;
    const intervalId = setInterval(fetchLocation, 3000);

    return () => clearInterval(intervalId);
  }, [order.id, order.status, isLive, viewer]);

  useEffect(() => {
    if (liveRider?.status !== 'arrived' || arrivalNotice) return;
    setArrivalNotice(true);
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Your rider is here', { body: 'Your rider has arrived at your delivery location.' });
    }
  }, [liveRider?.status, arrivalNotice]);
  if (!showLiveMap || !liveRider) return null;

  if (liveRider.lat == null || liveRider.lng == null) {
    return (
      <div className="rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-xs text-night-300" role="status">
        {locationMessage || `${liveRider.name ? `${liveRider.name} is assigned. ` : ''}Waiting for the rider's first GPS location.`}
      </div>
    );
  }

  const destinationLabel = viewer === 'admin' ? 'Customer' : 'your address';
  const etaMin =
    liveRider.status === 'driving'
      ? estimateEtaMinutes({ lat: liveRider.lat, lng: liveRider.lng }, destination)
      : null;
  const locationAgeSeconds = locationUpdatedAt
    ? Math.max(0, Math.floor((Date.now() - new Date(locationUpdatedAt).getTime()) / 1000))
    : null;
  const locationIsStale = locationAgeSeconds != null && locationAgeSeconds > 30;

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {arrivalNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-3 text-sm font-semibold text-emerald-300">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          Your rider is here at your delivery location.
        </div>
      )}
      {isLive && (
        <div className="flex items-center gap-2 rounded-xl border border-green-500/20 bg-green-500/5 px-3 py-2.5 text-xs text-green-400">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-400" />
          </span>
          {trackingPhaseLabel(liveRider.status, order.status)}
        </div>
      )}

      <div className="panel overflow-hidden p-0">
        <div className="border-b border-white/10 bg-night-950/50 px-4 py-3 md:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                {viewer === 'admin' ? 'Live delivery map' : 'Track your night delivery'}
              </h3>
              <p className="mt-0.5 text-xs text-night-400">
                Kathmandu · Lalitpur · Bhaktapur — all areas on map
              </p>
            </div>
            {isLive ? (
              <span className="rounded-full bg-green-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-night-950">
                Live
              </span>
            ) : order.status === 'delivered' ? (
              <span className="rounded-full bg-night-800 px-2.5 py-1 text-[10px] font-semibold text-night-300">
                Completed
              </span>
            ) : null}
          </div>

          {liveRider.status === 'picking' && (
            <div className="mt-2 flex items-center gap-2 text-xs text-neon-amber">
              <Package className="h-3.5 w-3.5" />
              {liveRider.name.split(' ')[0]} is picking &amp; packing at Jhyaap Station
            </div>
          )}
          {liveRider.status === 'driving' && etaMin != null && (
            <div className="mt-2 flex items-center gap-2 text-xs text-sky-400">
              <Clock className="h-3.5 w-3.5" />
              Estimated arrival ~{etaMin} min · {areaName}
            </div>
          )}
          {(locationMessage || locationUpdatedAt) && (
            <p className={`mt-2 text-xs ${locationMessage || locationIsStale ? 'text-amber-300' : 'text-emerald-300'}`}>
              {locationMessage || (locationIsStale
                ? `Last GPS update ${Math.floor(locationAgeSeconds / 60)}m ago. The rider's phone may be offline.`
                : `GPS updated ${locationAgeSeconds < 5 ? 'just now' : `${locationAgeSeconds}s ago`}.`)}
            </p>
          )}
        </div>

        <div className="p-0 border-b border-white/10 relative z-0">
          <Suspense fallback={<div className="flex h-64 items-center justify-center text-xs text-night-400">Loading map...</div>}>
            <LiveDeliveryMap
              store={store}
              destination={destination}
              rider={liveRider}
              isLive={isLive}
              showAllAreas
              destinationAreaName={areaName}
            />
          </Suspense>
        </div>

        <div className="border-t border-white/10 px-4 py-3 md:px-5">
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-night-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
              Jhyaap Station
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-base leading-none">🛵</span>
              {liveRider.name.split(' ')[0]} · {liveRider.vehicle}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              {destinationLabel} — {areaName}
            </span>
          </div>

          {viewer === 'admin' && (
            <p className="mt-2 text-xs text-night-500">
              {order.address.label} · {order.address.street}, {order.address.area}
            </p>
          )}
        </div>
      </div>

      <RiderStatusCard rider={liveRider} isLive={isLive} orderStatus={order.status} />
    </div>
  );
}
