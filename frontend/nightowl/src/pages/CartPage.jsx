import { useState } from 'react';
import { ArrowLeft, Minus, Plus, ShoppingBag, Tag, Trash2, ShieldCheck, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCartStore } from '@/store/cartStore';
import { useAppStore } from '@/store/appStore';
import { useThemeStore } from '@/store/themeStore';
import { useCatalogStore } from '@/store/catalogStore';

export default function CartPage() {
  const {
    items,
    updateQuantity,
    removeItem,
    clearCart,
    getTotalPrice,
    couponCode,
    couponDiscount,
    applyCoupon,
    removeCoupon,
  } = useCartStore();
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const cartSettings = useCatalogStore((state) => state.pageBuilder?.cart || {});

  // Ensure numeric values even if store doesn't expose derived fields
  const subtotal = getTotalPrice();
  const total = Math.max(0, subtotal - couponDiscount);
  const { setPage } = useAppStore();
  const [couponInput, setCouponInput] = useState('');
  const [couponMessage, setCouponMessage] = useState('');
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  const handleProceedToCheckout = () => {
    setPage('checkout');
    window.scrollTo(0, 0);
  };

  const handleApplyCoupon = async () => {
    if (isApplyingCoupon) return;
    setIsApplyingCoupon(true);
    setCouponMessage('');
    try {
      const result = await applyCoupon(couponInput);
      setCouponMessage(result.message);
      if (result.success) setCouponInput('');
    } finally {
      setIsApplyingCoupon(false);
    }
  };



  if (items.length === 0) {
    return (
      <div className={`min-h-[60vh] flex flex-col items-center justify-center p-4 ${
        isLight ? 'bg-gray-50' : 'bg-[#0F0B08]'
      }`}>
        <div className={`w-24 h-24 rounded-full flex items-center justify-center mb-6 border ${
          isLight 
            ? 'bg-gray-100 border-gray-200' 
            : 'bg-[#1A1410] border-[#2E2318]'
        }`}>
          <ShoppingBag size={40} className={`opacity-40 ${isLight ? 'text-gray-400' : 'text-[#A89070]'}`} />
        </div>
        <h1 className={`font-serif text-3xl mb-2 ${isLight ? 'text-gray-900' : 'text-[#F5ECD7]'}`}>{cartSettings.emptyTitle || 'Your Bag is Empty'}</h1>
        <p className={`mb-8 text-center max-w-md ${isLight ? 'text-gray-500' : 'text-[#A89070]'}`}>{cartSettings.emptyMessage || 'Items you add to your bag will appear here. Start exploring our premium collection.'}</p>
        <button
          onClick={() => setPage('home')}
          className="bg-[#C9A84C] text-[#0F0B08] px-10 py-4 rounded-[8px] font-black uppercase tracking-widest hover:bg-white transition-all active:scale-95"
        >
          {cartSettings.browseButtonText || 'Explore Collection'}
        </button>
      </div>
    );
  }

  return (
    <div className={`pb-[50px] md:pb-[60px] ${isLight ? 'bg-gray-50' : 'bg-[#0F0B08]'}`}>
      <div className="mx-auto max-w-[1440px] px-3 sm:px-5 lg:px-8">
        
        {/* OUTER CONTAINER */}
        <div className={`relative rounded-2xl border shadow-xl md:rounded-3xl ${
          isLight 
            ? 'bg-white border-gray-200' 
            : 'bg-[#110E0A] border-[#2E2318]'
        }`}>
          
          {/* HEADER SECTION */}
          <div className={`flex flex-col items-start justify-between gap-4 border-b p-4 sm:p-6 md:flex-row md:items-center md:gap-6 lg:p-8 ${
            isLight ? 'border-gray-200' : 'border-[#2E2318]'
          }`}>
            <div>
              <h1 className={`select-none text-2xl font-bold leading-tight sm:text-3xl lg:text-4xl ${
                isLight ? 'text-gray-900' : 'text-[#F5ECD7]'
              }`}>{cartSettings.title || 'Your Cart'}</h1>
              <p className={`mt-1 text-sm font-medium ${
                isLight ? 'text-gray-500' : 'text-[#A89070]'
              }`}>
                {items.length} item{items.length === 1 ? '' : 's'} ready for checkout
              </p>
            </div>

            {/* STEP INDICATOR */}
            {cartSettings.showSteps !== false && <div className="flex items-center gap-4">
              {[
                { n: 1, label: 'Cart' },
                { n: 2, label: 'Address' },
                { n: 3, label: 'Payment' }
              ].map((step) => (
                <div key={step.n} className="flex items-center gap-2 group">
                  <div className={`w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-bold transition-all ${
                    step.n === 1 
                      ? 'border-[#C9A84C] text-[#C9A84C] bg-[#C9A84C]/10 ring-4 ring-[#C9A84C]/5' 
                      : isLight ? 'border-gray-300 text-gray-400' : 'border-[#2E2318] text-[#A89070]/40'
                  }`}>
                    {step.n}
                  </div>}
                  <span className={`text-[10px] font-black uppercase tracking-widest ${
                    step.n === 1 ? 'text-[#C9A84C]' : isLight ? 'text-gray-400' : 'text-[#A89070]/40'
                  }`}>
                    {step.label}
                  </span>
                  {step.n < 3 && <div className={`w-4 h-[1px] ml-2 ${isLight ? 'bg-gray-300' : 'bg-[#2E2318]'}`} />}
                </div>
              ))}
            </div>
          </div>

          {/* INNER CARD (Grid) */}
          <div className={`m-3 rounded-2xl border sm:m-4 lg:m-8 ${
            isLight 
              ? 'bg-gray-50 border-gray-200' 
              : 'bg-[#1A1410] border-[#2E2318]'
          }`}>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(340px,0.85fr)]">
              
              {/* LEFT COLUMN: REVIEW SELECTION */}
              <div className={`relative border-b lg:border-b-0 lg:border-r ${
                isLight ? 'border-gray-200' : 'border-[#2E2318]'
              }`}>
                <div className={`flex items-center justify-between border-b p-4 sm:p-5 ${
                  isLight 
                    ? 'bg-gray-100 border-gray-200' 
                    : 'bg-[#1A1410] border-[#2E2318]/40'
                }`}>
                  <span className={`text-sm font-bold ${
                    isLight ? 'text-gray-600' : 'text-[#A89070]'
                  }`}>Review Selection</span>
                  <div className="rounded-full border border-[#C9A84C]/30 bg-[#C9A84C]/10 px-3 py-1">
                    <span className="text-xs font-bold text-[#C9A84C]">{items.length} items</span>
                  </div>
                </div>

                <div className={`divide-y ${isLight ? 'divide-gray-200' : 'divide-[#2E2318]/50'}`}>
                  {items.map((item) => (
                    <div 
                      key={item.product.id} 
                      className={`group flex gap-4 p-4 transition-colors sm:gap-5 sm:p-5 lg:p-6 ${
                        isLight ? 'hover:bg-gray-50' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      {/* Thumbnail */}
                      <div className={`flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-xl border p-3 sm:h-24 sm:w-24 ${
                        isLight 
                          ? 'bg-gray-100 border-gray-200' 
                          : 'bg-[#0F0B08] border-[#2E2318]'
                      }`}>
                        <img src={item.product.image} alt={item.product.name} className="max-h-full max-w-full object-contain" />
                      </div>

                      {/* Info & Actions */}
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex items-start justify-between gap-3 sm:gap-4">
                          <div className="min-w-0">
                            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#C9A84C]">
                              {item.product.brand}
                            </span>
                            <h3 className={`line-clamp-2 text-sm font-semibold leading-snug sm:text-base ${
                              isLight ? 'text-gray-900' : 'text-[#F5ECD7]'
                            }`}>
                              {item.product.name}
                            </h3>
                            <p className={`mt-1 text-xs ${
                              isLight ? 'text-gray-500' : 'text-[#A89070]'
                            }`}>
                              {item.product.volume} &middot; {item.product.abv} ABV
                            </p>
                          </div>
                          
                          <div className="text-right shrink-0">
                            {item.product.originalPrice && (
                              <p className={`mb-1 text-xs line-through opacity-60 ${
                                isLight ? 'text-gray-400' : 'text-[#A89070]'
                              }`}>
                                Rs {item.product.originalPrice.toLocaleString()}
                              </p>
                            )}
                            <p className="text-sm font-bold text-[#C9A84C] sm:text-base">
                              Rs {item.product.price.toLocaleString()}
                            </p>
                            <p className={`mt-1 text-xs ${isLight ? 'text-gray-500' : 'text-[#A89070]'}`}>
                              Rs {(item.product.price * item.quantity).toLocaleString()} total
                            </p>
                          </div>
                        </div>

                        {/* Controls Bottom Row */}
                        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                          <div className={`flex items-center overflow-hidden rounded-xl border p-0.5 ${
                            isLight 
                              ? 'bg-gray-100 border-gray-200' 
                              : 'bg-[#0F0B08] border-[#2E2318]'
                          }`}>
                            <button
                              onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                              aria-label={`Decrease ${item.product.name} quantity`}
                              className={`flex h-10 w-10 items-center justify-center transition-colors active:scale-95 ${
                                isLight ? 'text-gray-500 hover:text-gray-900' : 'text-[#A89070] hover:text-[#C9A84C]'
                              }`}
                            >
                              <Minus size={12} />
                            </button>
                            <span className={`w-8 text-center font-mono text-sm ${
                              isLight ? 'text-gray-900' : 'text-[#F5ECD7]'
                            }`}>{item.quantity}</span>
                            <button
                              onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                              disabled={item.product.inStock === false}
                              aria-label={`Increase ${item.product.name} quantity`}
                              className={`flex h-10 w-10 items-center justify-center transition-colors active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                                isLight ? 'text-gray-500 hover:text-gray-900' : 'text-[#A89070] hover:text-[#C9A84C]'
                              }`}
                            >
                              <Plus size={12} />
                            </button>
                          </div>

                          <button
                            onClick={() => removeItem(item.product.id)}
                            aria-label={`Remove ${item.product.name} from cart`}
                            className={`flex min-h-11 items-center gap-2 text-xs font-semibold uppercase tracking-wide transition-colors ${
                              isLight 
                                ? 'text-gray-400 hover:text-red-600' 
                                : 'text-[#A89070]/60 hover:text-[#8B1A1A]'
                            }`}
                          >
                            <Trash2 size={14} />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className={`flex items-center justify-between gap-4 border-t p-4 sm:p-5 ${
                  isLight 
                    ? 'bg-gray-100 border-gray-200' 
                    : 'bg-[#1A1410] border-[#2E2318]'
                }`}>
                  <button
                    onClick={clearCart}
                    className={`flex min-h-11 items-center gap-2 text-xs font-semibold uppercase tracking-wide transition-colors ${
                      isLight 
                        ? 'text-gray-500 hover:text-red-600' 
                        : 'text-[#A89070] hover:text-red-500'
                    }`}
                  >
                    <Trash2 size={15} />
                    Clear cart
                  </button>
                  <button
                    onClick={() => { setPage('home'); window.scrollTo(0,0); }}
                    className="flex min-h-11 items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#A89070] transition-colors hover:text-[#C9A84C]"
                  >
                    <ArrowLeft size={15} />
                    Continue shopping
                  </button>
                </div>
              </div>

              {/* RIGHT COLUMN: ORDER SUMMARY */}
              <div className={`flex flex-col lg:sticky lg:top-6 lg:self-start ${
                isLight ? 'bg-gray-100' : 'bg-[#141009]'
              }`}>
                
                <div className={`border-b p-4 sm:p-5 ${
                  isLight ? 'border-gray-200' : 'border-[#2E2318]'
                }`}>
                  <div className="mb-3 flex items-center gap-2">
                    <Tag size={16} className="text-[#C9A84C]" />
                    <span className={`text-sm font-bold ${
                      isLight ? 'text-gray-600' : 'text-[#A89070]'
                    }`}>Promo Code</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Enter promo code"
                      aria-label="Promo code"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      className={`min-h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm tracking-wide focus:outline-none focus:ring-2 focus:ring-[#C9A84C]/40 ${
                        isLight 
                          ? 'bg-white border-gray-300 text-gray-900' 
                          : 'bg-[#0F0B08] border-[#2E2318] text-[#F5ECD7]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      disabled={isApplyingCoupon || !couponInput.trim()}
                      className="min-h-11 rounded-lg bg-[#C9A84C] px-4 text-sm font-bold text-[#0F0B08] transition-colors hover:bg-[#e6c86a] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isApplyingCoupon ? 'Checking…' : 'Apply'}
                    </button>
                  </div>
                  {couponMessage && (
                    <p role="status" className={`mt-2 text-sm ${couponCode ? 'text-[#4A9E72]' : 'text-red-500'}`}>
                      {couponMessage}
                    </p>
                  )}
                  
                  {couponCode && (
                    <div className="mt-3 flex items-center gap-3 rounded-lg border border-[#4A9E72]/30 bg-[#4A9E72]/10 p-3 text-[#4A9E72]">
                      <div className="bg-[#4A9E72] rounded-full p-0.5">
                        <Plus className="rotate-45" size={12} color="black" />
                      </div>
                      <div className="flex-1">
                        <p className="text-xs font-bold uppercase">{couponCode} applied</p>
                        <p className="mt-1 text-xs opacity-80">Enjoy Rs {couponDiscount.toLocaleString()} off</p>
                      </div>
                      <button onClick={removeCoupon} className="text-xs font-semibold underline opacity-70 hover:opacity-100">Remove</button>
                    </div>
                  )}
                </div>

                <div className="p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <span className={`text-sm font-bold ${
                      isLight ? 'text-gray-600' : 'text-[#A89070]'
                    }`}>Order Summary</span>
                  </div>
                  
                  <div className="mb-5">
                    <span className={`mb-3 block text-xs font-semibold uppercase tracking-wide ${
                      isLight ? 'text-gray-400' : 'text-[#A89070]/40'
                    }`}>Items</span>
                    <div className="space-y-3">
                      {items.map(item => (
                        <div key={item.product.id} className="flex items-center justify-between gap-3 text-sm">
                          <span className={`min-w-0 truncate ${
                            isLight ? 'text-gray-600' : 'text-[#A89070]'
                          }`}>{item.product.name} &times; {item.quantity}</span>
                          <span className={`font-mono whitespace-nowrap ${
                            isLight ? 'text-gray-900' : 'text-[#F5ECD7]'
                          }`}>Rs {(item.product.price * item.quantity).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className={`my-4 h-px ${isLight ? 'bg-gray-200' : 'bg-[#2E2318]'}`} />

                  <div className="space-y-3">
                    <span className={`mb-3 block text-xs font-semibold uppercase tracking-wide ${
                      isLight ? 'text-gray-400' : 'text-[#A89070]/40'
                    }`}>Charges & Discounts</span>
                    <div className="flex items-center justify-between text-sm">
                      <span className={isLight ? 'text-gray-600' : 'text-[#A89070]'}>Subtotal</span>
                      <span className={`font-mono ${isLight ? 'text-gray-900' : 'text-white'}`}>Rs {subtotal.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className={isLight ? 'text-gray-600' : 'text-[#A89070]'}>Delivery fee</span>
                      <span className="text-right text-xs text-[#C9A84C]">Add an address at checkout to calculate</span>
                    </div>
                    {couponDiscount > 0 && (
                      <div className="flex items-center justify-between text-sm text-[#4A9E72]">
                        <span className="uppercase font-bold tracking-tighter">Code Discount</span>
                        <span className="font-mono">-Rs {couponDiscount.toLocaleString()}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className={`border-t p-4 sm:p-5 ${
                  isLight 
                    ? 'bg-gray-100 border-gray-200' 
                    : 'bg-[#141009] border-[#2E2318]'
                }`}>
                  <div className="mb-4">
                    <div className="flex items-end justify-between gap-3">
                      <span className={`text-sm font-semibold ${
                        isLight ? 'text-gray-900' : 'text-[#F5ECD7]'
                      }`}>Items total</span>
                      <span className="text-xl font-bold text-[#C9A84C]">Rs {total.toLocaleString()}</span>
                    </div>
                  </div>

                  <button
                    onClick={handleProceedToCheckout}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-4 py-3 font-bold text-[#0F0B08] transition-colors hover:bg-[#e6c86a] sm:min-h-14 sm:text-base"
                  >
                    <Lock size={16} />
                    <span>{cartSettings.checkoutButtonText || 'Proceed to Checkout'}</span>
                  </button>
                  
                  {cartSettings.showAssurance !== false && <div className="mt-4 flex items-center justify-center gap-2 opacity-60">
                    <ShieldCheck size={14} className="text-[#A89070]" />
                    <span className={`text-xs font-semibold ${
                      isLight ? 'text-gray-500' : 'text-[#A89070]'
                    }`}>{cartSettings.assuranceText || 'Secure checkout'}</span>
                  </div>}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
