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
  const isHomeVariant = variant === 'home';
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
    <div
      onClick={handleCardClick}
      className={`group relative overflow-hidden ${isHomeVariant ? 'rounded-2xl' : 'rounded-[20px]'} border cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:border-gold-primary/60 hover:shadow-[0_16px_32px_rgba(0,0,0,0.22)] ${
        viewMode === 'list' ? 'flex-row h-40 w-full' : 'flex-col h-full w-full'
      } box-border select-none ${
        isLight 
          ? 'bg-white border-gray-200 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)]' 
          : 'bg-[#151515] border-white/[0.12]'
      }`}
    >
      {/* Image */}
      <div className={`relative flex-shrink-0 flex items-center justify-center ${isLight ? 'bg-gray-50' : 'bg-[#f7f1e8]'} overflow-hidden ${
        viewMode === 'list'
          ? `h-full w-[34%] ${isHomeVariant ? 'rounded-l-2xl' : 'rounded-l-[20px]'}`
          : `h-[148px] sm:h-[132px] lg:h-[172px] ${isHomeVariant ? 'rounded-t-2xl' : 'rounded-t-[28px]'}`
      }`}>
        {!isAvailable && (
          <span className="absolute right-2 top-2 z-10 rounded bg-gray-900/85 px-2 py-1 text-[9px] font-bold text-white">
            OUT OF STOCK
          </span>
        )}

        {discount > 0 && (
          <span className="absolute top-2 left-2 z-10 rounded-[4px] bg-gold-primary px-1.5 py-0.5 text-[8px] font-bold text-black sm:text-[7px]">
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
        viewMode === 'list' ? 'flex-1 justify-center items-start gap-1 px-3 py-2 text-left sm:px-4' : 'flex-1 px-2.5 pt-2 pb-2.5 gap-1 sm:px-3 sm:pt-2.5 sm:pb-3 lg:px-4 lg:pt-3 lg:pb-4'
      }`}>
        <p className={`text-[9px] sm:text-[8px] font-semibold truncate ${
          isLight ? 'text-gray-500' : 'text-[#888]'
        }`}>
          {product.brand}
        </p>
        <h2 className={`font-semibold leading-snug line-clamp-2 min-h-[2.4em] ${
          viewMode === 'list' ? 'text-[12px] sm:text-[13px]' : 'text-[12px] sm:text-[11px] lg:text-[14px]'
        } ${
          isLight ? 'text-gray-900' : 'text-white'
        }`}>
          {product.name}
        </h2>

        {/* Price row */}
        <div className={`mt-0.5 flex items-baseline gap-1 ${viewMode === 'list' ? 'justify-start' : 'justify-center'}`}>
          <span className={`font-black ${
            viewMode === 'list' ? 'text-[14px] sm:text-[15px]' : 'text-[15px] sm:text-[13px] lg:text-[18px]'
          } ${
            isLight ? 'text-gray-900' : 'text-white'
          }`}>
            Rs.{product.price.toLocaleString()}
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
            className={`flex min-h-11 items-center justify-center gap-1 ${isHomeVariant ? 'rounded-xl bg-gold-primary text-black hover:bg-[#e6c86a] disabled:cursor-not-allowed disabled:bg-gray-400 disabled:text-white' : 'rounded-full bg-gold-primary text-black hover:bg-[#e6c86a]'} px-4 py-2 text-[10px] sm:text-[10px] font-bold transition-colors ${
              viewMode === 'list' ? 'mt-1.5 w-auto' : 'mt-2 w-full lg:mt-3 lg:text-[12px]'
            }`}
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
              viewMode === 'list' ? 'mt-1.5 px-2 py-[4px] w-auto' : 'mt-1 px-2 py-[5px] sm:mt-2 sm:px-1.5 sm:py-[6px] lg:mt-3 lg:px-2.5 lg:py-[7px]'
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
    </div>
  );
}
