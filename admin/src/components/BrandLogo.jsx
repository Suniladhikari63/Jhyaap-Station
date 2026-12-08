import { STORE_INFO } from '@/lib/storeInfo';

const sizeMap = {
  sm: { box: 'h-8 w-8', px: 32 },
  md: { box: 'h-[48px] w-[48px]', px: 48 },
  lg: { box: 'h-[72px] w-[72px]', px: 72 },
  xl: { box: 'h-[96px] w-[96px]', px: 96 },
};

/**
 * Vector mark - stays sharp at any size, unlike the detailed badge PNG.
 * Dark disc, gold ring, bottle + glass line art.
 */
export function BrandMark({ px = 48, className = '' }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={px}
      height={px}
      className={className}
      role="img"
      aria-label={STORE_INFO.name}
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="32" cy="32" r="30.5" fill="#0A0A0A" stroke="#C9A84C" strokeWidth="2" />
      <rect x="22" y="19" width="11" height="29" rx="2.5" fill="none" stroke="#F5F0E8" strokeWidth="2" />
      <path d="M25 19v-6.5h5V19" fill="none" stroke="#F5F0E8" strokeWidth="2" strokeLinejoin="round" />
      <path d="M22.5 27h10" stroke="#F5F0E8" strokeWidth="1.6" />
      <path d="M39 22h11v6.5a5.5 5.5 0 0 1-11 0z" fill="none" stroke="#C9A84C" strokeWidth="2" strokeLinejoin="round" />
      <path d="M44.5 34v11M40.5 45h8" fill="none" stroke="#C9A84C" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * @param {'sm'|'md'|'lg'|'xl'|'custom'} size
 * @param {'mark'|'badge'} variant - 'mark' is the crisp vector, 'badge' the detailed artwork
 */
export default function BrandLogo({ size = 'md', className = '', variant = 'mark' }) {
  if (variant === 'badge' || size === 'custom') {
    const px = size === 'custom' ? 512 : sizeMap[size]?.px ?? 48;
    const box = size === 'custom' ? '' : sizeMap[size]?.box ?? 'h-[48px] w-[48px]';

    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-[1.5px] border-[#C9A84C]/40 p-0.5 bg-[#0A0A0A] ${box} ${className}`}
      >
        <img
          src="/logo.png"
          alt={STORE_INFO.name}
          width={px}
          height={px}
          className="h-full w-full object-contain"
          draggable={false}
        />
      </span>
    );
  }

  return <BrandMark px={sizeMap[size]?.px ?? 48} className={`shrink-0 ${className}`} />;
}
