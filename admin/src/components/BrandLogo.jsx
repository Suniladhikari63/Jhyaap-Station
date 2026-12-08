import { STORE_INFO } from '@/lib/storeInfo';

// The official badge artwork. Smaller sizes use the 256px copy so it stays sharp
// when scaled down, larger placements use the 512px / full-size copies.
const sizeMap = {
  sm: { box: 'h-8 w-8', src: '/logo-256.png' },
  md: { box: 'h-[48px] w-[48px]', src: '/logo-256.png' },
  lg: { box: 'h-[72px] w-[72px]', src: '/logo-512.png' },
  xl: { box: 'h-[96px] w-[96px]', src: '/logo-512.png' },
  custom: { box: '', src: '/logo.png' },
};

export default function BrandLogo({ size = 'md', className = '' }) {
  const { box, src } = sizeMap[size] || sizeMap.md;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0A0A0A] ${box} ${className}`}
    >
      <img
        src={src}
        alt={STORE_INFO.name}
        className="h-full w-full object-contain"
        draggable={false}
      />
    </span>
  );
}
