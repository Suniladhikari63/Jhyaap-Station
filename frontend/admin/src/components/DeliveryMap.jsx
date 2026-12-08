import { STORE_LOCATION } from '@/lib/deliveryLocations';
import { BIKE_RIDER_MARKER_ICON } from '@/lib/mapIcons';
import { useThemeStore } from '@/store/themeStore';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Maximize2, Minimize2, Store, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap } from 'react-leaflet';

const VALLEY_CENTER = [27.7172, 85.3244];

const riderIcon = (driving = false, bearing = 0) => {
  const numericBearing = Number(bearing);
  const safeBearing = Number.isFinite(numericBearing)
    ? ((numericBearing % 360) + 360) % 360
    : 0;
  const heading = document.createElement('span');
  heading.className = 'jhyaap-rider-heading';
  heading.style.setProperty('--rider-bearing', `${safeBearing}deg`);

  const imageWrap = document.createElement('span');
  imageWrap.className = `jhyaap-rider-image-wrap${driving ? ' is-driving' : ''}`;
  const motion = document.createElement('span');
  motion.className = 'jhyaap-rider-motion';
  const image = document.createElement('img');
  image.src = BIKE_RIDER_MARKER_ICON;
  image.alt = 'Animated delivery rider';
  image.className = 'jhyaap-leaflet-rider-image';
  motion.appendChild(image);
  imageWrap.appendChild(motion);
  heading.appendChild(imageWrap);

  return L.divIcon({
    className: 'jhyaap-leaflet-rider-icon',
    html: heading,
    iconSize: [48, 48],
    iconAnchor: [24, 42],
  });
};

const storeIcon = L.divIcon({
  className: 'jhyaap-leaflet-store-icon',
  html: '<div class="jhyaap-store-pin">Jhyaap Station</div>',
  iconSize: [110, 30],
  iconAnchor: [55, 15],
});

function ResizeMap({ isFullMap }) {
  const map = useMap();
  useEffect(() => {
    const resize = () => map.invalidateSize({ animate: false });
    resize();
    const firstFrame = requestAnimationFrame(resize);
    const timer = setTimeout(resize, isFullMap ? 250 : 80);
    return () => {
      cancelAnimationFrame(firstFrame);
      clearTimeout(timer);
    };
  }, [map, isFullMap]);
  return null;
}
function FitMap({ riders }) {
  const map = useMap();
  const positions = riders.filter((rider) => rider.coordinates);
  const positionKey = positions.map((rider) => `${rider.id}:${rider.coordinates.lat}:${rider.coordinates.lng}`).join('|');
  useEffect(() => {
    const points = positions.map((rider) => [rider.coordinates.lat, rider.coordinates.lng]);
    if (points.length) map.fitBounds(points, { padding: [50, 50], maxZoom: 16 });
    else map.setView(VALLEY_CENTER, 12);
  }, [map, positionKey]);
  return null;
}

function MapController({ onMapReady }) {
  const map = useMap();
  
  useEffect(() => {
    if (onMapReady) {
      onMapReady(map);
    }
  }, [map, onMapReady]);
  
  return null;
}

export default function DeliveryMap({ riders = [], selectedRider = null, onRiderSelect = null, height = '100%' }) {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const [clickedRiderId, setClickedRiderId] = useState(null);
  const [isFullMap, setIsFullMap] = useState(false);
  const [mapInstance, setMapInstance] = useState(null);

  const activeRider = riders.find((rider) => rider.id === clickedRiderId)
    || riders.find((rider) => rider.id === selectedRider?.id)
    || riders.find((rider) => rider.coordinates)
    || null;
  const handleSelect = (rider) => {
    setClickedRiderId(rider.id);
    onRiderSelect?.(rider);
  };

  const mapClass = isFullMap ? 'fixed inset-0 z-[100] overflow-hidden bg-black' : 'relative w-full';
  const mapHeight = isFullMap ? '100vh' : height;

  return (
    <div className={mapClass} style={{ height: mapHeight }}>
      <MapContainer center={VALLEY_CENTER} zoom={13} className="h-full w-full" scrollWheelZoom zoomControl>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
          maxZoom={19}
          maxNativeZoom={19}
          updateWhenIdle
          updateWhenZooming={false}
          keepBuffer={1}
          detectRetina={false}
        />
        <ResizeMap isFullMap={isFullMap} />
          <FitMap riders={riders} />
          <MapController onMapReady={setMapInstance} />
          <Marker position={[STORE_LOCATION.lat, STORE_LOCATION.lng]} icon={storeIcon} />
          {riders.filter((rider) => rider.coordinates).map((rider) => (
            <Marker
              key={rider.id}
              position={[rider.coordinates.lat, rider.coordinates.lng]}
              icon={riderIcon(false, rider.heading || 0)}
              eventHandlers={{ click: () => handleSelect(rider) }}
            />
          ))}
        </MapContainer>

        {activeRider?.coordinates && (
          <div className="absolute bottom-16 left-1/2 z-[600] -translate-x-1/2 rounded-xl bg-white px-4 py-2 text-xs text-gray-800 shadow-lg">
            <strong>{activeRider.name}</strong> · Live GPS
            {activeRider.lastUpdate && <span className="ml-2 text-gray-500">Updated {new Date(activeRider.lastUpdate).toLocaleTimeString()}</span>}
          </div>
        )}
        {!riders.some((rider) => rider.coordinates) && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-black/80 px-4 py-3 text-center text-xs text-white shadow-lg">
            No live rider GPS is available. The map updates when an assigned rider accepts the delivery and shares location.
          </div>
        )}

        <div className="pointer-events-none absolute left-3 top-3 z-[500] flex flex-col gap-2">
          <div className="rounded-xl bg-black/80 px-3 py-2 text-xs font-bold text-white shadow-lg">
            <span className="mr-2 inline-block h-2 w-2 rounded-full bg-green-500" />
            {activeRider?.coordinates ? `${activeRider.name} live location` : 'Live rider map'}
          </div>
        </div>

        <div className="absolute bottom-3 left-3 z-[500] flex items-center gap-2 rounded-xl bg-black/80 px-3 py-2 text-xs text-white shadow-lg">
          <Store className="h-3.5 w-3.5 text-green-400" /> Hub
          <MapPin className="ml-2 h-3.5 w-3.5 text-amber-400" /> Rider GPS
      </div>

      <div className="absolute bottom-3 right-3 z-[500] flex gap-2">
        <button type="button" onClick={() => setIsFullMap((value) => !value)} className="rounded-xl bg-black/80 p-3 text-white shadow-lg hover:bg-black">
          {isFullMap ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
        <button type="button" onClick={() => mapInstance?.zoomIn()} className="rounded-xl bg-black/80 p-3 text-white shadow-lg hover:bg-black"><ZoomIn className="h-4 w-4" /></button>
        <button type="button" onClick={() => mapInstance?.zoomOut()} className="rounded-xl bg-black/80 p-3 text-white shadow-lg hover:bg-black"><ZoomOut className="h-4 w-4" /></button>
      </div>
    </div>
  );
}



















