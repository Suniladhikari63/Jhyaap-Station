import { useState } from 'react';
import { useAppStore } from '@/store/appStore';
import { useCartStore } from '@/store/cartStore';
import { useThemeStore } from '@/store/themeStore';
import { ShoppingCart, Minus, Plus } from 'lucide-react';

export default function ProductCard({ product, viewMode = 'grid', variant = 'default' }) {
  const quantity = useCartStore((s) => s.getItemQuantity(product.id));
  const addItem = useCartStore((s) => s.addItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const { setPage, setSelectedProduct } = useAppStore();
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const isAvailable = product.inStock !== false;
  const [imageError, setImageError] = useState(false);

  const discount = product.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : 0;

  // Entire card navigates to detail page
  const handleCardClick = () => {
    setSelectedProduct(product.id);
    setPage('product');
  };

  // Cart controls stop propagation so they don't trigger navigation
  const handleAddToCart = (e) => {
    e.stopPropagation();
    addItem(product);
  };

  const handleDecrease = (e) => {
    e.stopPropagation();
    updateQuantity(product.id, quantity - 1);
  };

  const handleIncrease = (e) => {
    e.stopPropagation();
    updateQuantity(product.id, quantity + 1);
  };

  const handleGoToCart = (e) => {
    e.stopPropagation();
    setPage('checkout');
  };

  return (
    <article
      className={`group relative overflow-hidden rounded-xl border transition-colors duration-150 hover:border-[#C9A84C]/70 ${
        viewMode === 'list' ? 'flex h-40 w-full' : 'flex h-full w-full flex-col'
      } box-border ${
        isLight 
          ? 'bg-white border-gray-200'
          : 'bg-[#181715] border-white/[0.12]'
      }`}
    >
      {/* Image */}
      <div className={`relative flex-shrink-0 flex items-center justify-center bg-[#f5f4f0] overflow-hidden ${
        viewMode === 'list'
          ? 'h-full w-[34%]'
          : 'h-[148px] sm:h-[132px] lg:h-[172px]'
      }`}>
        {!isAvailable && (
          <span className="absolute right-2 top-2 z-10 rounded bg-gray-900/85 px-2 py-1 text-[9px] font-bold text-white">
            OUT OF STOCK
          </span>
        )}

        {discount > 0 && (
          <span className="absolute top-2 left-2 z-10 rounded-md bg-gold-primary px-2 py-1 text-[10px] font-semibold text-black">
            {discount}% OFF
          </span>
        )}

        {!imageError ? (
          <img
            src={product.image}
            alt={product.name}
            className={`object-contain transition-transform duration-200 group-hover:scale-[1.03] ${
              viewMode === 'list' ? 'h-[65%] w-[65%] sm:h-[70%] sm:w-[70%] md:h-[75%] md:w-[75%]' : 'h-[85%] w-[85%]'
            }`}
            loading="lazy"
            decoding="async"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className={`flex items-center justify-center text-gray-400 ${
            viewMode === 'list' ? 'h-[65%] w-[65%] sm:h-[70%] sm:w-[70%] md:h-[75%] md:w-[75%]' : 'h-[85%] w-[85%]'
          }`}>
            <span className="text-xs font-medium">No Image</span>
          </div>
        )}
      </div>

      {/* Info */}
      <div className={`flex min-w-0 flex-col ${
        viewMode === 'list' ? 'flex-1 justify-center items-start gap-1 px-3 py-2 text-left sm:px-4' : 'flex-1 items-start px-3 pt-3 pb-3 gap-1.5 sm:px-4'
      }`}>
        <p className={`text-[11px] font-medium truncate ${
          isLight ? 'text-gray-500' : 'text-gray-400'
        }`}>
          {product.brand}
        </p>
        <h2 className={`w-full font-semibold leading-snug line-clamp-2 min-h-[2.4em] ${
          viewMode === 'list' ? 'text-sm' : 'text-sm lg:text-[15px]'
        }`}>
          <button type="button" onClick={handleCardClick} className={`text-left hover:underline underline-offset-2 ${
            isLight ? 'text-gray-900' : 'text-white'
          }`}>
            {product.name}
          </button>
        </h2>

        {/* Price row */}
        <div className="mt-1 flex items-baseline gap-2">
          <span className={`font-black ${
            viewMode === 'list' ? 'text-base' : 'text-base lg:text-lg'
          } ${
            isLight ? 'text-gray-900' : 'text-white'
          }`}>
            Rs. {product.price.toLocaleString()}
          </span>
          {product.originalPrice && (
            <span className={`text-[9px] sm:text-[9px] line-through ${
              isLight ? 'text-gray-400' : 'text-[#555]'
            }`}>
              Rs.{product.originalPrice.toLocaleString()}
            </span>
          )}
        </div>

        {/* Cart button — stopPropagation prevents page navigation */}
        {quantity <= 0 ? (
          <button
            onClick={handleAddToCart}
            disabled={!isAvailable}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-gold-primary px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-[#e6c86a] disabled:cursor-not-allowed disabled:bg-gray-400 disabled:text-white"
          >
            {!isAvailable ? (
              'Out of stock'
            ) : (
              <>
                <ShoppingCart className={`flex-shrink-0 ${
                  viewMode === 'list' ? 'h-3 w-3' : 'h-3.5 w-3.5 sm:h-3 sm:w-3 lg:h-4 lg:w-4'
                }`} />
                Add to Cart
              </>
            )}
          </button>
        ) : (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`flex items-center justify-between rounded-[6px] border border-[#F5A623]/40 shadow-inner ${
              isLight ? 'bg-gray-100' : 'bg-[#0D0D0D]'
            } ${
              viewMode === 'list' ? 'mt-1.5 px-2 py-1 w-auto' : 'mt-3 w-full px-2 py-1.5'
            }`}
          >
            <button
              onClick={handleDecrease}
              aria-label="Decrease"
              className="flex h-[20px] w-[20px] sm:h-[20px] sm:w-[20px] lg:h-[26px] lg:w-[26px] items-center justify-center rounded-[5px] bg-white/5 hover:bg-white/10 active:bg-white/20 text-gold-primary transition-colors"
            >
              <Minus className="h-3 w-3 sm:h-3 sm:w-3 lg:h-3.5 lg:w-3.5 stroke-[3]" />
            </button>
            <button onClick={handleGoToCart} className={`text-[11px] sm:text-[11px] lg:text-[14px] font-black min-w-[20px] sm:min-w-[20px] lg:min-w-[26px] text-center ${
              isLight ? 'text-gray-900' : 'text-white'
            }`}>
              {quantity}
            </button>
            <button
              onClick={handleIncrease}
              disabled={!isAvailable}
              aria-label="Increase"
              className="flex h-[20px] w-[20px] items-center justify-center rounded-[5px] bg-white/5 text-gold-primary transition-colors hover:bg-white/10 active:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40 sm:h-[20px] sm:w-[20px] lg:h-[26px] lg:w-[26px]"
            >
              <Plus className="h-3 w-3 sm:h-3 sm:w-3 lg:h-3.5 lg:w-3.5 stroke-[3]" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
