import { useThemeStore } from '@/store/themeStore';

export default function CategoryCarousel({
  title,
  categories,
  subtitle,
  eyebrow,
  actionLabel,
  onAction,
  onSelect,
}) {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  return (
    <section className={`relative rounded-2xl border py-4 md:py-5 shadow-sm ${
      isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-white/[0.035]'
    }`}>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[#C9A84C]/35" />

      <div className="mb-3 md:mb-5 flex items-end justify-between gap-2 md:gap-4 px-3 md:px-4 sm:px-5">
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-0.5 md:mb-1 text-[9px] md:text-[11px] font-semibold uppercase tracking-wide text-[#C9A84C]">
              {eyebrow}
            </p>
          )}
          <h2 className={`font-display text-lg font-bold sm:text-xl ${isLight ? 'text-gray-900' : 'text-white'}`}>{title}</h2>
          {subtitle && <p className={`mt-0.5 max-w-xl text-xs leading-5 md:text-sm ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{subtitle}</p>}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
          {actionLabel && onAction && (
            <button
              onClick={onAction}
              className="mr-1.5 md:mr-2 hidden text-xs md:text-sm font-medium text-[#C9A84C] hover:text-[#E5B860] sm:block"
            >
              {actionLabel}
            </button>
          )}
        </div>
      </div>

      <div className="hide-scrollbar touch-pan-x overflow-x-auto px-3 sm:px-4 md:px-5">
        <div className="flex w-max gap-2.5 pb-1 sm:gap-3 md:gap-4">
          {categories.map((category) => (
            <button
              key={category.id}
              onClick={() => onSelect(category.id)}
              className={`group flex min-h-[92px] flex-[0_0_112px] items-center gap-2.5 rounded-xl border p-2 text-left transition-colors hover:border-[#C9A84C]/50 sm:flex-[0_0_132px] md:min-h-[104px] md:flex-[0_0_152px] md:gap-3 md:p-3 ${
                isLight ? 'border-gray-200 bg-gray-50 hover:bg-white' : 'border-white/10 bg-black/20 hover:bg-white/[0.06]'
              }`}
              aria-label={`Browse ${category.name}, ${category.count} products`}
            >
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full md:h-12 md:w-12 ${
                isLight ? 'bg-white' : 'bg-white/[0.08]'
              }`}>
                {category.image ? (
                  <img
                    src={category.image}
                    alt=""
                    className="h-full w-full object-contain p-1"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <span className="text-sm font-bold text-[#C9A84C]">{category.name.slice(0, 1)}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className={`truncate text-xs font-semibold md:text-sm ${isLight ? 'text-gray-900' : 'text-white'}`}>{category.name}</p>
                <p className={`mt-0.5 text-[10px] md:text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>{category.count} items</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {actionLabel && onAction && (
        <div className="mt-3 md:mt-4 px-3 md:px-4 sm:hidden">
          <button
            onClick={onAction}
            className={`min-h-11 w-full rounded-xl border px-3 md:px-4 py-2 md:py-2.5 text-xs md:text-sm font-medium transition-colors ${
              isLight ? 'border-gray-200 bg-gray-50 text-[#C9A84C] hover:bg-gray-100' : 'border-white/10 bg-white/5 text-[#C9A84C] hover:bg-white/10'
            }`}
          >
            {actionLabel}
          </button>
        </div>
      )}
    </section>
  );
}
