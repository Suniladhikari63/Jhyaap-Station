import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Minus,
  Plus,
  ShoppingCart,
  Truck,
  ShieldCheck,
  Package,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { useCartStore } from '@/store/cartStore';
import { useCatalogStore } from '@/store/catalogStore';
import { useThemeStore } from '@/store/themeStore';
import ProductCard from '@/components/ProductCard';
import ProductDetailSkeleton from '@/components/ProductDetailSkeleton';

export default function ProductDetailPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  
  const { selectedProductId, setPage } = useAppStore();
  const { id } = useParams();
  const { items, addItem, updateQuantity } = useCartStore();

  const products = useCatalogStore((s) => s.products);
  const categories = useCatalogStore((s) => s.getCategories());
  const product = useCatalogStore((s) => s.getProductById(selectedProductId || id || ''));

  const cartItem = items.find((i) => i.product.id === product?.id);
  const quantity = cartItem?.quantity || 0;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [selectedProductId]);

  if (!product) {
    return (
      <div className={`mx-auto max-w-7xl px-4 py-32 text-center min-h-screen ${
        isLight ? 'bg-gray-50' : 'bg-[#0D0908]'
      }`}>
        <Package className={`mx-auto h-16 w-16 mb-6 ${isLight ? 'text-gray-300' : 'text-[#C9A84C]/40'}`} />
        <p className={`text-xl font-serif ${isLight ? 'text-gray-900' : 'text-[#F5ECD7]'}`}>Product not found</p>
        <button
          onClick={() => setPage('home')}
          className="mt-8 bg-[#C9A84C] text-black px-8 py-3 rounded-full font-bold uppercase text-xs tracking-widest hover:bg-white transition-all"
        >
          Return to Jhyaap Station
        </button>
      </div>
    );
  }

  const relatedProducts = products
    .filter((p) => p.category === product.category && p.id !== product.id)
    .slice(0, 4);

  const categoryName = categories.find((c) => c.id === product.category)?.name ?? product.category;

  const discount = product.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : 0;

  return (
    <div className={`min-h-screen pb-20 selection:bg-[#C9A84C]/30 ${
      isLight ? 'bg-gray-50' : 'bg-[#0D0908]'
    }`}>
      {/* Navigation & Header */}
      <div className="mx-auto max-w-[1440px] px-4 py-4 md:py-6">
        <button
          onClick={() => setPage('home')}
          className={`group inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider transition-colors ${
            isLight ? 'text-gray-600 hover:text-[#C9A84C]' : 'text-[#888888] hover:text-[#C9A84C]'
          }`}
        >
          <ArrowLeft className="h-4 w-4 group-hover:-translate-x-1 transition-transform" />
          Back to Jhyaap Station
        </button>
      </div>

      <div className="mx-auto max-w-[1440px] px-3 sm:px-4">
        <div className={`overflow-hidden rounded-2xl border shadow-xl md:rounded-3xl ${
          isLight 
            ? 'bg-white border-gray-200' 
            : 'bg-[#16110F] border-white/5'
        }`}>
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">

            {/* Visual Section */}
            <div className={`border-b p-3 sm:p-5 md:p-8 lg:border-b-0 lg:border-r lg:p-10 ${
              isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#F5F0E8]/[0.02]'
            }`}>
              <div className={`group relative mx-auto flex aspect-square max-h-[420px] items-center justify-center overflow-hidden rounded-2xl p-5 sm:p-8 lg:max-h-[620px] lg:rounded-3xl lg:p-12 ${
                isLight ? 'bg-gray-100' : 'bg-[#F5F0E8]'
              }`}>
                <img
                  src={product.image}
                  alt={product.name}
                  className="max-h-full max-w-full object-contain transition-transform duration-500 group-hover:scale-[1.04]"
                  loading="eager"
                  decoding="async"
                />
                {discount > 0 && (
                  <div className="absolute left-4 top-4 rounded-full bg-gold-primary px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-black shadow-lg">
                    Save {discount}%
                  </div>
                )}
              </div>
            </div>

            {/* Content Section */}
            <div className="flex flex-col p-4 sm:p-6 md:p-8 lg:p-10">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#C9A84C]/20 bg-[#C9A84C]/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wide">
                  {product.brand}
                </span>
                <span className={`text-xs font-semibold uppercase tracking-wide ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{categoryName}</span>
              </div>

              <h1 className={`mb-3 text-2xl font-bold leading-tight sm:text-3xl lg:text-4xl ${
                isLight ? 'text-gray-900' : 'text-[#F5ECD7]'
              }`}>
                {product.name}
              </h1>

              <p className={`mb-5 max-w-2xl text-sm leading-relaxed sm:text-base lg:mb-7 ${
                isLight ? 'text-gray-600' : 'text-[#888888]'
              }`}>
                {product.description || "Indulge in the premium taste of original imports. Hand-selected for the night owls who value quality and prompt delivery."}
              </p>

              {/* Specs Grid */}
              <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-3 lg:mb-7">
                {[
                  { label: 'Volume', value: product.volume || '750ml' },
                  { label: 'Alcohol', value: product.abv || '40%' },
                  { label: 'Original', value: '100% Genuine' },
                ].map((spec) => (
                  <div key={spec.label} className={`rounded-xl border p-3 text-center sm:p-4 ${
                    isLight 
                      ? 'bg-gray-100 border-gray-200' 
                      : 'bg-black/20 border-white/5'
                  }`}>
                    <p className={`mb-1 text-[10px] font-semibold uppercase tracking-wide sm:text-xs ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>{spec.label}</p>
                    <p className={`text-xs font-bold sm:text-sm ${isLight ? 'text-gray-900' : 'text-[#F5ECD7]'}`}>{spec.value}</p>
                  </div>
                ))}
              </div>

              {/* Pricing & Cart Action */}
              <div className={`mt-auto border-t pt-5 sm:pt-6 ${isLight ? 'border-gray-200' : 'border-white/5'}`}>
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
                  <div>
                    <span className={`mb-1 block text-xs font-semibold uppercase tracking-wide ${isLight ? 'text-gray-500' : 'text-[#888888]'}`}>Your Price</span>
                    <div className="flex items-center gap-2 sm:gap-3">
                      <span className="text-2xl font-bold text-[#C9A84C] sm:text-3xl">Rs. {product.price.toLocaleString()}</span>
                      {product.originalPrice && (
                        <span className={`text-sm line-through sm:text-base ${isLight ? 'text-gray-400' : 'text-[#888888]'}`}>Rs. {product.originalPrice.toLocaleString()}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-start sm:items-end">
                    <span className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wide ${product.inStock ? 'text-green-500' : 'text-red-500'}`}>
                      <span className={`h-2 w-2 rounded-full ${product.inStock ? 'bg-green-500' : 'bg-red-500'}`} />
                      {product.inStock ? 'In Stock' : 'Out of Stock'}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2 sm:gap-3">
                  {/* Quantity Logic synced with Cart */}
                  {quantity > 0 && (
                    <div className={`flex items-center rounded-xl border p-0.5 ${
                      isLight 
                        ? 'bg-gray-100 border-gray-200' 
                        : 'bg-[#0D0908] border-white/10'
                    }`}>
                      <button
                        onClick={() => updateQuantity(product.id, quantity - 1)}
                        aria-label={`Decrease ${product.name} quantity`}
                        className="min-h-11 min-w-11 md:w-10 md:h-10 flex items-center justify-center text-[#C9A84C] hover:bg-white/5 rounded-lg transition-colors"
                      >
                        <Minus size={16} />
                      </button>
                      <span className={`w-8 text-center font-bold text-sm md:text-base ${isLight ? 'text-gray-900' : 'text-[#F5ECD7]'}`}>{quantity}</span>
                      <button
                        onClick={() => addItem(product)}
                        disabled={!product.inStock}
                        aria-label={`Increase ${product.name} quantity`}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#C9A84C] transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40 md:h-10 md:w-10"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  )}

                  <button
                    onClick={() => quantity > 0 ? setPage('checkout') : addItem(product)}
                    disabled={!product.inStock}
                    className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-4 text-sm font-bold uppercase tracking-wide text-black transition-colors hover:bg-[#e6c86a] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-gray-400 disabled:text-white disabled:opacity-70 sm:min-h-14 sm:text-base"
                  >
                    {!product.inStock ? null : quantity > 0 ? <ChevronRight className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
                    {!product.inStock ? 'Out of Stock' : quantity > 0 ? 'Checkout' : 'Add to Cart'}
                  </button>
                </div>

                {/* Benefits */}
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:mt-6">
                  <div className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
                    <Truck className="h-4 w-4 flex-shrink-0 text-[#C9A84C]" />
                    <span className={`text-xs font-medium ${isLight ? 'text-gray-600' : 'text-[#DDDDDD]'}`}>Fast Valley Delivery</span>
                  </div>
                  <div className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
                    <ShieldCheck className="h-4 w-4 flex-shrink-0 text-[#C9A84C]" />
                    <span className={`text-xs font-medium ${isLight ? 'text-gray-600' : 'text-[#DDDDDD]'}`}>100% Genuine Sip</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RELATED PRODUCTS */}
        {relatedProducts.length > 0 && (
          <section className="mb-10 mt-8 md:mb-12 md:mt-12">
            <h2 className={`mb-4 text-xl font-bold md:mb-6 md:text-2xl ${isLight ? 'text-gray-900' : 'text-[#F5ECD7]'}`}>More from {categoryName}</h2>
            <div className="relative">
              {/* Desktop scroll buttons */}
              {relatedProducts.length > 2 && (
                <>
                  <button
                    onClick={() => {
                      const el = document.getElementById('related-products-scroll');
                      if (el) el.scrollBy({ left: -240, behavior: 'smooth' });
                    }}
                    className={`absolute -left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 border rounded-full flex items-center justify-center text-[#C9A84C] hover:bg-[#C9A84C] hover:text-black transition-all shadow-lg shadow-[#C9A84C]/10 hidden md:block ${
                      isLight 
                        ? 'bg-white border-gray-300' 
                        : 'bg-gradient-to-br from-[#1A1A1A] to-[#0D0D0D] border-[#C9A84C]/30'
                    }`}
                    aria-label="Scroll left"
                  >
                    <ChevronLeft size={22} />
                  </button>
                  <button
                    onClick={() => {
                      const el = document.getElementById('related-products-scroll');
                      if (el) el.scrollBy({ left: 240, behavior: 'smooth' });
                    }}
                    className={`absolute -right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 border rounded-full flex items-center justify-center text-[#C9A84C] hover:bg-[#C9A84C] hover:text-black transition-all shadow-lg shadow-[#C9A84C]/10 hidden md:block ${
                      isLight 
                        ? 'bg-white border-gray-300' 
                        : 'bg-gradient-to-br from-[#1A1A1A] to-[#0D0D0D] border-[#C9A84C]/30'
                    }`}
                    aria-label="Scroll right"
                  >
                    <ChevronRight size={22} />
                  </button>
                </>
              )}
              {/* Mobile scroll buttons */}
              {relatedProducts.length > 2 && (
                <>
                  <button
                    onClick={() => {
                      const el = document.getElementById('related-products-scroll');
                      if (el) el.scrollBy({ left: -window.innerWidth/2 + 16, behavior: 'smooth' });
                    }}
                    className={`absolute -left-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 border rounded-full flex items-center justify-center text-[#C9A84C] hover:bg-[#C9A84C] hover:text-black transition-all shadow-lg shadow-[#C9A84C]/10 md:hidden ${
                      isLight 
                        ? 'bg-white border-gray-300' 
                        : 'bg-gradient-to-br from-[#1A1A1A] to-[#0D0D0D] border-[#C9A84C]/30'
                    }`}
                    aria-label="Scroll left"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    onClick={() => {
                      const el = document.getElementById('related-products-scroll');
                      if (el) el.scrollBy({ left: window.innerWidth/2 - 16, behavior: 'smooth' });
                    }}
                    className={`absolute -right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 border rounded-full flex items-center justify-center text-[#C9A84C] hover:bg-[#C9A84C] hover:text-black transition-all shadow-lg shadow-[#C9A84C]/10 md:hidden ${
                      isLight 
                        ? 'bg-white border-gray-300' 
                        : 'bg-gradient-to-br from-[#1A1A1A] to-[#0D0D0D] border-[#C9A84C]/30'
                    }`}
                    aria-label="Scroll right"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}
              <div
                id="related-products-scroll"
                className="flex gap-[10px] md:gap-[16px] overflow-x-auto hide-scrollbar snap-x snap-mandatory pb-2 md:pb-4 scroll-smooth"
                style={{ scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch' }}
              >
                {relatedProducts.map((p) => (
                  <div key={p.id} className="flex-[0_0_calc(50%-5px)] md:flex-[0_0_220px] min-w-[calc(50%-5px)] md:min-w-[220px] snap-start box-border">
                    <ProductCard product={p} />
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
