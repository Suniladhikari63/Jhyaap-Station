function svgToDataUrl(svg) {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export const STORE_MARKER_ICON = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
  <circle cx="24" cy="24" r="22" fill="#22c55e" stroke="#fff" stroke-width="3"/>
  <rect x="14" y="18" width="20" height="16" rx="2" fill="#14532d"/>
  <path d="M14 22h20M20 18v-4h8v4" stroke="#86efac" stroke-width="2" fill="none"/>
</svg>
`);

export const CUSTOMER_MARKER_ICON = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="44" height="52" viewBox="0 0 44 52">
  <path d="M22 2C12.06 2 4 10.06 4 20c0 14.25 18 30 18 30s18-15.75 18-30C40 10.06 31.94 2 22 2z" fill="#ef4444" stroke="#fff" stroke-width="2"/>
  <circle cx="22" cy="20" r="7" fill="#fff"/>
</svg>
`);

export const AREA_DOT_ICON = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12">
  <circle cx="6" cy="6" r="4" fill="#64748b" fill-opacity="0.9"/>
</svg>
`);

export const HIGHLIGHT_AREA_DOT_ICON = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
  <circle cx="8" cy="8" r="6" fill="#f59e0b" stroke="#fff" stroke-width="2"/>
</svg>
`);

/** Transparent delivery rider on scooter — faces east (right), 40px, for map rotation */
export const RIDER_MARKER_SIZE = 40;

/** Use rider-animated-transparent.png (processed transparent rider2) for the rider marker */
export const DELIVERY_RIDER_MARKER_ICON = '/rider-animated-transparent.png';

/** Alias for backward compatibility */
export const BIKE_RIDER_MARKER_ICON = DELIVERY_RIDER_MARKER_ICON;

export function riderStatusText(rider, destinationLabel = 'you') {
  switch (rider.status) {
    case 'picking':
      return `${rider.name.split(' ')[0]} is picking your order at Jhyaap Station`;
    case 'driving':
      return `${rider.name.split(' ')[0]} is on the way to ${destinationLabel}`;
    case 'arrived':
      return `${rider.name.split(' ')[0]} has arrived near ${destinationLabel}`;
    default:
      return `${rider.name.split(' ')[0]} is at Jhyaap Station`;
  }
}

export function createRiderMapMarker(rider, isLive) {
  const name = typeof rider?.name === 'string' ? rider.name.trim() : '';
  const firstName = name && name !== 'undefined' ? name.split(/\s+/)[0] : 'Rider';
  const pulse = isLive && (rider?.status === 'driving' || rider?.status === 'picking');
  const statusIcon = rider?.status === 'picking' ? '📦' : rider?.status === 'driving' ? '🛵' : '🏪';

  const marker = document.createElement('div');
  marker.className = 'jhyaap-rider-marker';
  Object.assign(marker.style, {
    position: 'absolute',
    transform: 'translate(-50%,-50%)',
    transition: 'left 2s linear, top 2s linear',
    pointerEvents: 'none',
    zIndex: '999',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  });

  const riderGraphic = document.createElement('div');
  Object.assign(riderGraphic.style, {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  });

  const imageContainer = document.createElement('div');
  Object.assign(imageContainer.style, {
    position: 'relative',
    zIndex: '10',
    transform: 'scaleX(1)',
  });

  const image = document.createElement('img');
  image.src = DELIVERY_RIDER_MARKER_ICON;
  image.width = 52;
  image.height = 52;
  image.alt = 'Rider';
  image.style.filter = 'drop-shadow(0 4px 8px rgba(0,0,0,0.45))';
  if (pulse) image.style.animation = 'jhyaap-bounce 1.2s ease-in-out infinite';
  imageContainer.appendChild(image);
  riderGraphic.appendChild(imageContainer);

  const label = document.createElement('div');
  label.textContent = `${statusIcon} ${firstName}`;
  Object.assign(label.style, {
    marginTop: '2px',
    transform: 'rotate(0deg)',
    background: 'rgba(15,23,42,0.92)',
    border: '1px solid rgba(56,189,248,0.4)',
    color: '#fff',
    fontSize: '10px',
    fontWeight: '700',
    padding: '2px 8px',
    borderRadius: '999px',
    whiteSpace: 'nowrap',
    textAlign: 'center',
    boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
    position: 'relative',
    zIndex: '20',
  });

  marker.append(riderGraphic, label);
  return marker;
}

export const RIDER_MARKER_STYLES = `
  @keyframes jhyaap-bounce {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-3px); }
  }
`;

