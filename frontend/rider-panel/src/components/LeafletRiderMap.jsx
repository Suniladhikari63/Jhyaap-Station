import { DELIVERY_RIDER_MARKER_ICON } from '@/lib/mapIcons';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Phone } from 'lucide-react';
import {
  animateRiderMarker,
  createAnimatedRiderMarker,
  createRiderIcon
} from './AnimatedRiderMarker';
import { BACKEND_API_URL } from '../lib/backendBaseUrl';

const GPS_PUSH_MS = 1500;
const NEAR_CUSTOMER_M = 120;    // treat as "near customer" within 120m
const ANIMATION_DURATION = 1500;

// ---------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------
function calculateHeading(from, to) {
  if (!from || !to) return 45;
  const dy = to.lat - from.lat;
  const dx = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
  if (Math.abs(dx) < 0.000001 && Math.abs(dy) < 0.000001) return 45;
  const angle = (Math.atan2(dx, dy) * 180) / Math.PI;
  return Math.round((angle + 360) % 360);
}

function calculateDistance(from, to) {
  const R = 6371e3;
  const phi1 = (from.lat * Math.PI) / 180;
  const phi2 = (to.lat * Math.PI) / 180;
  const deltaPhi = ((to.lat - from.lat) * Math.PI) / 180;
  const deltaLambda = ((to.lng - from.lng) * Math.PI) / 180;
  const a = Math.sin(deltaPhi / 2) ** 2 +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(deltaLambda / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function decodePolyline(encoded) {
  const coordinates = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const deltaLat = (result & 1) ? ~(result >> 1) : (result >> 1);
    lat += deltaLat;
    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const deltaLng = (result & 1) ? ~(result >> 1) : (result >> 1);
    lng += deltaLng;
    coordinates.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return coordinates;
}

async function fetchRoute(from, to) {
  try {
    const response = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=polyline&steps=true&alternatives=false`
    );
    const data = await response.json();
    if (data.code === 'Ok' && data.routes.length > 0) {
      const coordinates = decodePolyline(data.routes[0].geometry);
      return {
        coordinates,
        steps: data.routes[0].legs?.[0]?.steps || [],
        distance: data.routes[0].distance,
        duration: data.routes[0].duration,
      };
    }
    return null;
  } catch (error) {
    console.error('OSRM route error:', error);
    return null;
  }
}

// ---------------------------------------------------------------
// Status helpers
// ---------------------------------------------------------------
// Only start GPS tracking when rider actually picks up order and starts delivery
const ACTIVE_STATUSES = ['accepted', 'picked_up'];

function statusLabel(orderStatus, nearCustomer, arrived) {
  if (orderStatus === 'delivered') return 'Delivered';
  if (arrived) return 'At destination — confirm delivery';
  if (orderStatus === 'accepted' || orderStatus === 'preparing') return 'Going to pickup';
  if (nearCustomer) return 'Near customer';
  if (orderStatus === 'out_for_delivery' || orderStatus === 'picked_up') return 'Out for delivery';
  return 'Order placed';
}

// ---------------------------------------------------------------
// Main component
// ---------------------------------------------------------------
export default function LeafletRiderMap({
  orderId,
  orderStatus = 'pending',
  destinationLat,
  destinationLng,
  destinationName,
  customerName,
  customerPhone,
  alternativePhone,
  height = '88vh',
}) {
  const destLat = Number(destinationLat);
  const destLng = Number(destinationLng);
  const destPoint = { lat: destLat, lng: destLng };
  const trackingActive = ACTIVE_STATUSES.includes(orderStatus);

  const [map, setMap] = useState(null);
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const riderMarkerRef = useRef(null);
  const animationCancelRef = useRef(null);
  const routePolylineRef = useRef(null);
  const destMarkerRef = useRef(null);

const [routeData, setRouteData] = useState(null);
  const [routeOrigin, setRouteOrigin] = useState(null);
  const [riderPosition, setRiderPosition] = useState(null);
  const [heading, setHeading] = useState(0);
  const [hasLiveGps, setHasLiveGps] = useState(false);
  const [nearCustomer, setNearCustomer] = useState(false);
  const [arrived, setArrived] = useState(orderStatus === 'delivered');
  const [locationError, setLocationError] = useState(null);
  const [isMapCenteredOnRider, setIsMapCenteredOnRider] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);

  const lastRiderPositionRef = useRef(null);
  const lastRiderHeadingRef = useRef(45);
  const gpsWatchIdRef = useRef(null);
  const lastPushedPositionRef = useRef(null);
  const isDeliveredRef = useRef(orderStatus === 'delivered');
  const gpsOriginRef = useRef(null);
  const locationRequestIdRef = useRef(0);

  // --------------------- Map init ---------------------
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    const map = L.map(mapRef.current, {
      center: [destLat, destLng],
      zoom: 16,
      zoomControl: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
      minZoom: 12,
    }).addTo(map);

    const destIcon = L.divIcon({
      className: 'jhyaap-leaflet-destination-icon',
      html: '<div class="jhyaap-destination-pin"></div>',
      iconSize: [26, 26],
      iconAnchor: [13, 26],
    });
    const destMarker = L.marker([destLat, destLng], { icon: destIcon }).addTo(map);
    destMarkerRef.current = destMarker;

    // Track map movement to update centered state
    map.on('moveend', () => {
      if (riderPosition && map) {
        const center = map.getCenter();
        const distance = calculateDistance(
          { lat: center.lat, lng: center.lng },
          riderPosition
        );
        setIsMapCenteredOnRider(distance < 50); // Consider centered if within 50m
      }
    });

    mapInstanceRef.current = map;
    setMap(map);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      setMap(null);
      [destMarkerRef, routePolylineRef].forEach((ref) => {
        if (ref.current) { ref.current.remove?.(); ref.current = null; }
      });
      if (riderMarkerRef.current) { riderMarkerRef.current.remove(); riderMarkerRef.current = null; }
      if (animationCancelRef.current) { animationCancelRef.current(); animationCancelRef.current = null; }
    };
  }, [destLat, destLng]);

// --------------------- Fetch OSRM route from the rider's live GPS ---------------------
  useEffect(() => {
    let cancelled = false;
    const loadRoute = async () => {
      setRouteData(null);
      if (!routeOrigin) return;
      const route = await fetchRoute(routeOrigin, destPoint);
      if (cancelled) return;
      if (route && route.coordinates.length > 0) {
        setRouteData(route);
        if (mapInstanceRef.current) {
          if (routePolylineRef.current) {
            routePolylineRef.current.remove();
            routePolylineRef.current = null;
          }
          const polyline = L.polyline(
            route.coordinates.map((c) => [c.lat, c.lng]),
            { color: '#f59e0b', weight: 3, opacity: 0.9, smoothFactor: 1, lineCap: 'round', lineJoin: 'round' }
          ).addTo(mapInstanceRef.current);
          routePolylineRef.current = polyline;
          // Fit map to route bounds but avoid zooming out too far
          try {
            mapInstanceRef.current.fitBounds(polyline.getBounds(), { padding: [70, 70], maxZoom: 16 });
          } catch (e) {
            // ignore
          }
        }
      } else {
        console.error('Failed to fetch route');
      }
    };
    loadRoute();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeOrigin, destLat, destLng]);

  // --------------------- Push location to backend (throttled) ---------------------
  const pushLocation = useCallback((position, status) => {
    if (!orderId || !trackingActive || isDeliveredRef.current) return;
    const now = Date.now();
    const last = lastPushedPositionRef.current;
    if (last && now - last.ts < GPS_PUSH_MS) return;
    lastPushedPositionRef.current = { ts: now };

    const token = localStorage.getItem('jhyaap_rider_token');
    if (!token) return;

    const body = {
      lat: position.lat,
      lng: position.lng,
      heading: lastRiderHeadingRef.current || 0,
      speed: position.speed ?? 0,
      accuracy: position.accuracy ?? 0,
      status,
    };
    fetch(`${BACKEND_API_URL}/api/v1/tracking/${encodeURIComponent(orderId)}/location`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }).then(async (response) => {
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.detail || `Location update failed (${response.status}).`);
      }
    }).catch((err) => console.warn('Unable to send rider location:', err));
  }, [orderId, trackingActive]);

  // --------------------- Get current location ---------------------
  const getCurrentLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser');
      return;
    }
    
    // Generate unique request ID to prevent race conditions
    const currentRequestId = ++locationRequestIdRef.current;
    
    setIsLocating(true);
    setLocationError(null);
    
    // Stop any existing GPS watch to prevent conflicts
    if (gpsWatchIdRef.current) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    
    // Get current position - single call with no timeout error
    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Check if this is still the current request
        if (currentRequestId !== locationRequestIdRef.current) {
          console.log('Ignoring old location request');
          return;
        }
        
        const { latitude, longitude } = position.coords;
        
        // Validate coordinates
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
            latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
          console.error('Invalid GPS coordinates:', { latitude, longitude });
          setIsLocating(false);
            setLocationError('The browser returned invalid GPS coordinates. No location was shared.');
            return;
        }
        
        const currentPos = { lat: latitude, lng: longitude };
        
        console.log('GPS Location obtained:', currentPos);
        
        // Clear error state immediately on success
        setLocationError(null);
        
        // Update state immediately
        setRiderPosition(currentPos);
        setRouteOrigin(currentPos);
        gpsOriginRef.current = currentPos;
        setHasLiveGps(true);
        setIsMapCenteredOnRider(true);
        setIsLocating(false);
        const nextHeading = Number.isFinite(position.coords.heading)
          ? position.coords.heading
          : calculateHeading(currentPos, destPoint);
        setHeading(nextHeading);
        lastRiderHeadingRef.current = nextHeading;
        
        // Center map immediately with smooth animation using coordinates directly
        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo([latitude, longitude], 17, {
            animate: true,
            duration: 1.5
          });
        }
        
        // Start watching position for live GPS tracking (like Google Maps)
        if (gpsWatchIdRef.current === null) {
          const watchId = navigator.geolocation.watchPosition(
            (watchPosition) => {
              const { latitude: watchLat, longitude: watchLng } = watchPosition.coords;
              
              // Validate watch coordinates
              if (!Number.isFinite(watchLat) || !Number.isFinite(watchLng)) return;
              
              const newPos = { lat: watchLat, lng: watchLng };
              
              // Update rider position in real-time
              setRiderPosition(newPos);
              gpsOriginRef.current = newPos;
              
              // Update heading if available
              const nextHeading = Number.isFinite(watchPosition.coords.heading)
                ? watchPosition.coords.heading
                : calculateHeading(newPos, destPoint);
              setHeading(nextHeading);
              lastRiderHeadingRef.current = nextHeading;
              
              // Calculate distance to destination
              const distToDest = calculateDistance(newPos, destPoint);
              if (distToDest <= NEAR_CUSTOMER_M) setNearCustomer(true);
              if (distToDest <= 35) {
                setArrived(true);
                pushLocation(newPos, 'arrived');
              } else {
                pushLocation(newPos, nearCustomer ? 'near_customer' : 'driving');
              }
              
            },
            (watchError) => {
              setLocationError(`GPS updates are unavailable (${watchError.message}).`);
            },
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
          );
          gpsWatchIdRef.current = watchId;
        }
      },
      (error) => {
        // Check if this is still the current request
        if (currentRequestId !== locationRequestIdRef.current) {
          console.log('Ignoring old location error');
          return;
        }
        
        setIsLocating(false);
        
        setLocationError(error.code === error.PERMISSION_DENIED
        ? 'Location access is required to share your delivery position. Allow location access in your browser settings.'
        : `Could not get your current location (${error.message}).`);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }, [destPoint, pushLocation]);

  // --------------------- Real GPS watch ---------------------
  useEffect(() => {
    // Don't start automatic watch if user is manually requesting location
    if (!orderId || !trackingActive || !navigator.geolocation || isLocating) return undefined;

    const watchId = navigator.geolocation.watchPosition(
({ coords }) => {
        setHasLiveGps(true);
        setLocationError(null);
        const position = {
          lat: coords.latitude,
          lng: coords.longitude,
          speed: coords.speed,
          accuracy: coords.accuracy,
        };

        // First live GPS fix: treat the rider's current position as the route origin
        // so the driver can test from their own location to the customer destination.
        const prevOrigin = gpsOriginRef.current;
        const movedSignificantly =
          !prevOrigin ||
          calculateDistance(prevOrigin, position) > 50; // 50m threshold to avoid re-routing on jitter
        if (movedSignificantly) {
          gpsOriginRef.current = position;
          setRouteOrigin(position);
        }

        setRiderPosition(position);
        const nextHeading = Number.isFinite(coords.heading)
          ? coords.heading
          : calculateHeading(position, destPoint);
        setHeading(nextHeading);
        lastRiderHeadingRef.current = nextHeading;
        const distToDest = calculateDistance(position, destPoint);
        if (distToDest <= NEAR_CUSTOMER_M) setNearCustomer(true);
        if (distToDest <= 35) setArrived(true);
        pushLocation(position, distToDest <= 35 ? 'arrived' : 'driving');
      },
      (error) => {
        setLocationError(`GPS updates are unavailable (${error.message}).`);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    gpsWatchIdRef.current = watchId;

    return () => {
      navigator.geolocation.clearWatch(watchId);
      gpsWatchIdRef.current = null;
    };
  }, [orderId, trackingActive, destPoint, pushLocation, isLocating]);

  // --------------------- Smooth marker animation ---------------------
  useEffect(() => {
    if (!map || !mapInstanceRef.current || !riderPosition) return;

    if (!riderMarkerRef.current) {
      riderMarkerRef.current = createAnimatedRiderMarker(mapInstanceRef.current, {
        position: riderPosition,
        heading,
        showPulse: trackingActive,
        isDriving: trackingActive,
        isSelfView: true,
      });
      lastRiderPositionRef.current = riderPosition;
      lastRiderHeadingRef.current = heading;
      return;
    }

    const previous = lastRiderPositionRef.current;
    const next = riderPosition;
    const nextHeading = heading;

    if (animationCancelRef.current) {
      animationCancelRef.current();
      animationCancelRef.current = null;
    }

    riderMarkerRef.current.setIcon(createRiderIcon(nextHeading, trackingActive, false, true));
    const routePoints = (routeData?.coordinates || []).map((c) => [c.lat, c.lng]);

    animationCancelRef.current = animateRiderMarker({
      marker: riderMarkerRef.current,
      from: previous,
      to: next,
      route: routePoints,
      duration: ANIMATION_DURATION,
      onComplete: ({ bearing }) => {
        lastRiderPositionRef.current = next;
        lastRiderHeadingRef.current = bearing;
        if (mapInstanceRef.current && !arrived) {
          mapInstanceRef.current.panTo([next.lat, next.lng], { animate: true, duration: 1 });
        }
      },
    });

    return () => {
      if (animationCancelRef.current) {
        animationCancelRef.current();
        animationCancelRef.current = null;
      }
    };
  }, [map, riderPosition, heading, routeData, trackingActive, arrived]);

  // --------------------- Clean up GPS watcher on unmount ---------------------
  useEffect(() => {
    return () => {
      if (gpsWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
    };
  }, []);

  // --------------------- Track order status changes ---------------------
  useEffect(() => {
    if (orderStatus === 'delivered') {
      isDeliveredRef.current = true;
      setArrived(true);
    } else {
      isDeliveredRef.current = false;
    }
  }, [orderStatus]);

  // --------------------- Invalidate map size on full screen toggle ---------------------
  useEffect(() => {
    if (mapInstanceRef.current) {
      setTimeout(() => {
        mapInstanceRef.current.invalidateSize();
      }, 100);
    }
  }, [isFullScreen]);

  // --------------------- Derived values ---------------------
  const remainingDistance = hasLiveGps && routeData ? routeData.distance : null;
  const remainingMinutes = hasLiveGps && routeData
    ? Math.max(1, Math.round(routeData.duration / 60))
    : null;
  const displayDistance = remainingDistance > 1000
    ? `${(remainingDistance / 1000).toFixed(1)} km`
    : remainingDistance == null ? null : `${Math.round(remainingDistance)} m`;

  const label = statusLabel(orderStatus, nearCustomer, arrived);

  return (
    <div className="relative rounded-xl overflow-hidden border border-[#2a221c] bg-[#0F0B08]">
      <div ref={mapRef} style={{ height: isFullScreen ? '100vh' : height, width: '100%' }} className="z-0" />

      {/* Full Map button - mobile only */}
      <div className="absolute top-2 right-2 z-[1000] md:hidden">
        <button
          onClick={() => setIsFullScreen(!isFullScreen)}
          className="bg-white/90 text-gray-800 text-[10px] font-bold px-2 py-1 rounded border border-gray-300 shadow-md hover:bg-white transition"
        >
          {isFullScreen ? 'Exit Full' : 'Full Map'}
        </button>
      </div>

      {/* Current Location Button - Right side (Google Maps style) */}
      <button
        onClick={getCurrentLocation}
        disabled={isLocating}
        className={`absolute bottom-24 right-2 z-[1000] w-12 h-12 rounded-full shadow-lg backdrop-blur-sm transition flex items-center justify-center ${
          isMapCenteredOnRider && hasLiveGps
            ? 'bg-blue-500 text-white border-blue-500'
            : 'bg-black/80 text-blue-400 border-blue-400/30 hover:bg-black/90'
        } ${isLocating ? 'opacity-50 cursor-not-allowed' : ''}`}
        title={isLocating ? 'Getting location...' : 'My Location'}
      >
        {isLocating ? (
          <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6">
            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
            <circle cx="12" cy="9" r="2.5" />
          </svg>
        )}
      </button>

      {/* Getting Location Message */}
      {isLocating && (
        <div className="absolute bottom-40 right-2 z-[1000]">
          <div className="bg-black/90 text-white text-[11px] px-3 py-2 rounded-lg border border-blue-400/30 shadow-lg backdrop-blur-sm">
            Getting your location...
          </div>
        </div>
      )}

      {/* Location Error Message */}
      {locationError && (
        <div className="absolute top-20 right-2 z-[1000] max-w-[200px]">
          <div className="bg-red-900/90 text-white text-[10px] p-2 rounded-lg border border-red-500/30 shadow-lg backdrop-blur-sm">
            {locationError}
            <button
              onClick={() => setLocationError(null)}
              className="ml-2 text-red-300 hover:text-white"
            >
              ✕
            </button>
          </div>
        </div>
      )}




      {/* Compact Rider info card (bottom-left) - white */}
      <div className="absolute bottom-6 left-6 z-[1000] md:bottom-6 md:left-6 bottom-28 left-2">
        <div className="rounded-xl bg-white/95 backdrop-blur-md border border-gray-200 shadow-md p-1 w-[100px] max-w-[65%] md:w-[320px] md:p-3 md:max-w-[90%]">
          <div className="flex items-center justify-between gap-1 md:gap-3">
            <div className="flex items-center gap-1 md:gap-3">
              <div className="w-4 h-4 md:w-8 md:h-8 rounded-full overflow-hidden bg-gray-100 flex-shrink-0 border border-gray-200">
                <img src={DELIVERY_RIDER_MARKER_ICON} alt="Rider" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0 hidden md:block">
                <div className="text-sm font-bold text-gray-900 leading-4">You <span className="text-[11px] text-amber-500 font-semibold">★4.8</span></div>
                <div className="text-[11px] text-gray-600 truncate">{localStorage.getItem('rider_vehicle') || 'Scooter'}</div>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[9px] md:text-sm font-bold text-amber-600">
                {displayDistance || (isLocating ? 'Locating…' : 'GPS unavailable')}
              </div>
              <div className="text-[8px] md:text-[12px] text-gray-600">
                {remainingMinutes == null ? 'No live ETA' : `~${remainingMinutes} min`}
              </div>
            </div>
          </div>
          <div className="hidden md:block mt-2 text-[11px] text-gray-500">{label}</div>
        </div>
      </div>

      {/* Customer info card (bottom-right) - smaller white card */}
      {customerName && (
        <div className="absolute bottom-6 right-6 z-[1000] md:bottom-6 md:right-6 bottom-14 right-2">
          <div className="rounded-lg bg-white/95 backdrop-blur-md border border-gray-200 shadow-md p-2 w-[200px] max-w-[80%] md:w-[220px] md:max-w-[85%]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-gray-900 leading-3">{customerName}</div>
                {customerPhone && (
                  <div className="break-all text-[9px] text-gray-600">{customerPhone}</div>
                )}
              </div>
              <div className="flex shrink-0 gap-1">
                {customerPhone && (
                  <a
                    href={`tel:${customerPhone}`}
                    className="bg-blue-500 text-white p-1 rounded-full hover:bg-blue-600 transition"
                    title="Call Customer"
                  >
                    <Phone size={10} />
                  </a>
                )}
                {alternativePhone && (
                  <a
                    href={`tel:${alternativePhone}`}
                    className="bg-emerald-500 text-white p-1 rounded-full hover:bg-emerald-600 transition"
                    title="Call Alternative Number"
                  >
                    <Phone size={10} />
                  </a>
                )}
              </div>
            </div>
            {alternativePhone && (
              <div className="mt-0.5 break-all text-[9px] text-gray-600">Alt: {alternativePhone}</div>
            )}
            {destinationName && (
              <div className="mt-1 text-[8px] text-gray-500 truncate">{destinationName}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
